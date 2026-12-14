import type { DB, PayrollRun, SalaryStructure } from '@/types';
import { calculatePayroll, type PayrollResult } from '@/utils/calculations';
import { monthRange, shiftMonth } from '@/utils/dates';
import { sumBy } from '@/utils/id';
import type { Tx } from './Tx';
import { notify, postBankTxn } from './workflows';

type DBLike = Pick<DB, 'attendance' | 'trips' | 'incentives' | 'driverPerformance' | 'advances' | 'payrollAdjustments' | 'incidents' | 'settings'>;

export const LOCKED_RUN_STATUSES: PayrollRun['status'][] = ['Finalized', 'Paid'];

export function isPayrollLocked(db: Pick<DB, 'payrollRuns'>, month: string) {
  return db.payrollRuns.some((r) => r.month === month && LOCKED_RUN_STATUSES.includes(r.status));
}

/** Structures processed by Karunadu payroll (vendor drivers are paid by their vendor). */
export function payrollStructures(db: Pick<DB, 'salaryStructures'>, month: string) {
  const { to } = monthRange(month);
  return db.salaryStructures.filter((s) => s.status === 'Active' && s.payrollBy === 'Company' && s.effectiveFrom <= to);
}

export function payrollFor(db: DBLike, s: SalaryStructure, month: string): PayrollResult {
  const mine = <T extends { personId?: string; driverId?: string | null }>(arr: T[], key: 'personId' | 'driverId') => arr.filter((x) => x[key] === s.personId);
  return calculatePayroll({
    structure: s, month,
    attendance: db.attendance.filter((a) => a.personType === s.personType && a.personId === s.personId && a.date.startsWith(month)),
    trips: s.personType === 'driver' ? mine(db.trips, 'driverId') : [],
    incentives: s.personType === 'driver' ? mine(db.incentives, 'driverId') : [],
    performance: s.personType === 'driver' ? mine(db.driverPerformance, 'driverId') : [],
    advances: s.personType === 'driver' ? mine(db.advances, 'driverId') : [],
    adjustments: db.payrollAdjustments.filter((a) => a.personType === s.personType && a.personId === s.personId),
    incidents: s.personType === 'driver' ? mine(db.incidents, 'driverId') : [],
    statutory: db.settings.statutory,
  });
}

export interface PreviewLine { structure: SalaryStructure; result: PayrollResult }

export function payrollPreview(db: DB, month: string): PreviewLine[] {
  return payrollStructures(db, month).map((structure) => ({ structure, result: payrollFor(db, structure, month) }));
}

export function previewTotals(lines: PreviewLine[]) {
  return {
    gross: sumBy(lines, (l) => l.result.gross), deductions: sumBy(lines, (l) => l.result.totalDeductions), net: sumBy(lines, (l) => l.result.net),
    employer: sumBy(lines, (l) => l.result.employerCost), count: lines.length,
  };
}

/** Generates (or regenerates) a DRAFT run for the month. Draft figures stay live until finalization. */
export function generateRun(tx: Tx, month: string): PayrollRun {
  const db = tx.db;
  if (isPayrollLocked(db, month)) throw new Error('Payroll for this month is finalized and locked.');
  const totals = previewTotals(payrollPreview(db, month));
  const existing = db.payrollRuns.find((r) => r.month === month);
  if (existing) return tx.update('payrollRuns', existing.id, { status: 'Draft', generatedAt: new Date().toISOString(), totals, approvedBy: undefined }, 'Payroll regenerated')!;
  return tx.create('payrollRuns', { month, status: 'Draft', generatedAt: new Date().toISOString(), totals }, 'Payroll generated');
}

export function setRunStatus(tx: Tx, runId: string, status: 'Pending Approval' | 'Approved' | 'Draft', by: string) {
  const run = tx.get('payrollRuns', runId);
  if (!run) return;
  const totals = previewTotals(payrollPreview(tx.db, run.month));
  tx.update('payrollRuns', runId, { status, totals, ...(status === 'Approved' ? { approvedBy: by } : {}) }, `Payroll ${status}`);
  if (status === 'Pending Approval') notify(tx, { title: 'Payroll awaiting approval', message: `Payroll for ${run.month} submitted for approval`, type: 'info', link: `/payroll/run/${run.month}`, audience: ['superadmin'] });
}

/** Finalize: snapshot payslips, post advance recoveries, mark incidents / incentives / adjustments consumed, lock the period. */
export function finalizeRun(tx: Tx, runId: string) {
  const run = tx.get('payrollRuns', runId);
  if (!run || run.status !== 'Approved') throw new Error('Only approved payroll can be finalized.');
  const lines = payrollPreview(tx.db, run.month);
  const payDate = `${shiftMonth(run.month, 1)}-01`;
  for (const { structure: s, result: res } of lines) {
    for (const r of res.refs.advanceRecoveries) {
      const a = tx.get('advances', r.advanceId);
      if (!a || a.recoveries.some((x) => x.month === run.month && x.type === 'Payroll')) continue;
      const recoveries = [...a.recoveries, { month: run.month, amount: r.amount, type: 'Payroll' as const, date: payDate, reference: `Payroll ${run.month}` }];
      tx.update('advances', a.id, { recoveries, status: sumBy(recoveries, (x) => x.amount) >= a.approvedAmount ? 'Fully Repaid' : 'Repaying' }, 'Recovered through payroll');
    }
    for (const id of res.refs.incidentIds) tx.update('incidents', id, { recoveryStatus: 'Recovered', recoveredIn: run.month }, false);
    for (const id of res.refs.incentiveIds) tx.update('incentives', id, { status: 'Paid' }, false);
    for (const id of res.refs.adjustmentIds) tx.update('payrollAdjustments', id, { status: 'Applied' }, false);
    for (const id of res.refs.performanceIds) tx.update('driverPerformance', id, { salaryStatus: 'Processed' }, false);
    tx.create('payslips', {
      runId, month: run.month, personType: s.personType, personId: s.personId, salaryType: s.salaryType, earnings: res.earnings, deductions: res.deductions, employer: res.employer,
      gross: res.gross, totalDeductions: res.totalDeductions, net: res.net, employerCost: res.employerCost, presentDays: res.presentDays, payableDays: res.payableDays, paymentStatus: 'Pending',
    }, false);
  }
  tx.update('payrollRuns', runId, { status: 'Finalized', finalizedAt: new Date().toISOString(), totals: previewTotals(lines) }, 'Payroll finalized & locked');
}

/** Pays all pending payslips in a finalized run (one bank debit per person). */
export function payRun(tx: Tx, runId: string, accountId: string, date: string, mode: string) {
  const run = tx.get('payrollRuns', runId);
  if (!run || run.status !== 'Finalized') throw new Error('Run must be finalized before payment.');
  const slips = tx.list('payslips').filter((p) => p.runId === runId && p.paymentStatus !== 'Paid');
  for (const p of slips) {
    if (p.paymentStatus === 'Held') continue;
    const ref = `SAL-${run.month}-${p.personId}`;
    postBankTxn(tx, { date, accountId, direction: 'Debit', type: 'Driver Salary Payment', category: p.personType === 'driver' ? 'Driver Salary' : 'Staff Salary', reference: ref, amount: p.net, paymentMode: mode, partyType: p.personType === 'driver' ? 'Driver' : 'Employee', partyId: p.personId, description: `Salary ${run.month}` });
    tx.update('payslips', p.id, { paymentStatus: 'Paid', paidOn: date, reference: ref }, false);
    for (const perf of tx.list('driverPerformance').filter((x) => x.driverId === p.personId && x.month === run.month)) tx.update('driverPerformance', perf.id, { salaryStatus: 'Paid' }, false);
  }
  const pending = tx.list('payslips').some((p) => p.runId === runId && p.paymentStatus !== 'Paid');
  if (!pending) tx.update('payrollRuns', runId, { status: 'Paid', paidAt: new Date().toISOString() }, 'Payroll paid');
  else tx.log('Payroll partially paid (held payslips remain)', 'Payroll', runId, run.month);
  notify(tx, { title: 'Salary processed', message: `Salary for ${run.month} has been paid`, type: 'success', link: '/payroll', audience: ['superadmin', 'driver'] });
}

export function payPayslip(tx: Tx, payslipId: string, accountId: string, date: string, mode: string) {
  const p = tx.get('payslips', payslipId);
  if (!p || p.paymentStatus === 'Paid') return;
  const ref = `SAL-${p.month}-${p.personId}`;
  postBankTxn(tx, { date, accountId, direction: 'Debit', type: 'Driver Salary Payment', category: p.personType === 'driver' ? 'Driver Salary' : 'Staff Salary', reference: ref, amount: p.net, paymentMode: mode, partyType: p.personType === 'driver' ? 'Driver' : 'Employee', partyId: p.personId, description: `Salary ${p.month}` });
  tx.update('payslips', p.id, { paymentStatus: 'Paid', paidOn: date, reference: ref }, 'Salary paid');
  const run = tx.get('payrollRuns', p.runId);
  if (run && !tx.list('payslips').some((x) => x.runId === run.id && x.paymentStatus !== 'Paid')) tx.update('payrollRuns', run.id, { status: 'Paid', paidAt: new Date().toISOString() }, 'Payroll paid');
}
