/** Reusable approval framework: every pending item across modules, with approve/reject handlers. */
import type { DB, ModuleKey } from '@/types';
import { ONBOARDING_STAGES } from '@/types';
import type { Tx } from './Tx';
import { approveAdvance, approveLeave, notify, setMaintenanceStatus } from './workflows';
import { currentMonth, shiftMonth } from '@/utils/dates';
import { poTotal } from '@/utils/calculations';

export const APPROVAL_TYPES = [
  'Vendor Onboarding', 'Vendor Contract', 'Vehicle Registration', 'Vehicle Requisition', 'Maintenance Requisition', 'Expense Approval',
  'Driver Advance', 'Payroll', 'Vendor Settlement', 'Commission Approval', 'Attendance Correction', 'Financial Transaction', 'Leave', 'Incident / Deduction', 'Purchase Requisition',
] as const;
export type ApprovalType = (typeof APPROVAL_TYPES)[number];

export interface ApprovalItem {
  key: string;
  type: ApprovalType;
  module: ModuleKey;
  title: string;
  subtitle: string;
  amount?: number;
  date: string;
  link: string;
  approve: (tx: Tx) => void;
  reject: (tx: Tx, reason: string) => void;
}

export function getApprovals(db: DB): ApprovalItem[] {
  const out: ApprovalItem[] = [];
  const vName = (id: string | null) => db.vendors.find((v) => v.id === id)?.name ?? 'Company';
  const dName = (id: string | null) => db.drivers.find((d) => d.id === id)?.name ?? '—';
  const pName = (type: string, id: string) => (type === 'driver' ? dName(id) : db.employees.find((e) => e.id === id)?.name ?? '—');
  const reg = (id: string | null) => db.vehicles.find((v) => v.id === id)?.regNumber ?? '—';

  for (const v of db.vendors.filter((x) => ['Submitted', 'Under Review', 'Documents Required'].includes(x.status))) {
    const stage = Math.min(v.onboardingStage, ONBOARDING_STAGES.length - 1);
    out.push({
      key: `ven-${v.id}`, type: 'Vendor Onboarding', module: 'vendors', title: v.name, subtitle: `Stage: ${ONBOARDING_STAGES[stage]} · ${v.status}`, date: v.onboardingDate, link: `/vendors/${v.id}`,
      approve: (tx) => {
        const next = v.onboardingStage + 1;
        const done = next >= ONBOARDING_STAGES.length - 1;
        tx.update('vendors', v.id, { onboardingStage: done ? ONBOARDING_STAGES.length - 1 : next, status: done ? 'Active' : 'Under Review', stageHistory: [...v.stageHistory, { stage: v.onboardingStage, date: new Date().toISOString(), by: 'Superadmin', result: 'Completed' }] }, `Onboarding stage completed: ${ONBOARDING_STAGES[stage]}`);
      },
      reject: (tx, reason) => tx.update('vendors', v.id, { status: 'Rejected', remarks: reason, stageHistory: [...v.stageHistory, { stage: v.onboardingStage, date: new Date().toISOString(), by: 'Superadmin', result: 'Rejected', note: reason }] }, 'Vendor rejected'),
    });
  }
  for (const c of db.vendorContracts.filter((x) => x.status === 'Pending Approval')) {
    out.push({ key: `vc-${c.id}`, type: 'Vendor Contract', module: 'settlements', title: `${c.contractCode} – ${vName(c.vendorId)}`, subtitle: `${c.model} · rate ${c.rate || c.percentage + '%'}`, date: c.effectiveFrom, link: '/vendor-contracts',
      approve: (tx) => tx.update('vendorContracts', c.id, { status: 'Active' }, 'Approved contract'), reject: (tx) => tx.update('vendorContracts', c.id, { status: 'Rejected' }, 'Rejected contract') });
  }
  for (const v of db.vehicles.filter((x) => x.verificationStatus === 'Pending')) {
    out.push({ key: `veh-${v.id}`, type: 'Vehicle Registration', module: 'vehicles', title: v.regNumber, subtitle: `${v.name} · ${vName(v.vendorId)}`, date: v.createdAt.slice(0, 10), link: `/vehicles/${v.id}`,
      approve: (tx) => tx.update('vehicles', v.id, { verificationStatus: 'Verified', status: 'Available' }, 'Vehicle verified'), reject: (tx) => tx.update('vehicles', v.id, { verificationStatus: 'Rejected', status: 'Inactive' }, 'Vehicle rejected') });
  }
  for (const r of db.requisitions.filter((x) => x.status === 'Pending')) {
    out.push({ key: `req-${r.id}`, type: 'Vehicle Requisition', module: 'requisitions', title: `${r.reqCode} – ${r.requisitionFor}`, subtitle: `${r.vehicleType} · ${r.from} → ${r.to} · ${r.date}`, date: r.date, link: '/requisitions',
      approve: (tx) => tx.update('requisitions', r.id, { status: 'Approved', history: [...r.history, { date: new Date().toISOString(), action: 'Approved', by: 'Superadmin' }] }, 'Approved requisition'),
      reject: (tx, reason) => tx.update('requisitions', r.id, { status: 'Rejected', history: [...r.history, { date: new Date().toISOString(), action: 'Rejected', by: 'Superadmin', details: reason }] }, 'Rejected requisition') });
  }
  for (const m of db.maintenance.filter((x) => x.status === 'Requested')) {
    out.push({ key: `mnt-${m.id}`, type: 'Maintenance Requisition', module: 'maintenance', title: `${m.requestCode} – ${reg(m.vehicleId)}`, subtitle: `${m.type} · ${m.priority} priority`, amount: m.estimatedCost, date: m.requestDate, link: '/maintenance',
      approve: (tx) => setMaintenanceStatus(tx, m.id, 'Approved'), reject: (tx, reason) => setMaintenanceStatus(tx, m.id, 'Rejected', { description: `${m.description} [Rejected: ${reason}]` }) });
  }
  for (const e of db.expenses.filter((x) => x.status === 'Pending')) {
    out.push({ key: `exp-${e.id}`, type: 'Expense Approval', module: 'expenses', title: `${e.expenseCode} – ${e.category}${e.driverId ? ` (driver claim)` : e.submittedBy === 'Vendor' ? ' (vendor claim)' : ''}`, subtitle: e.description, amount: e.amount, date: e.date, link: '/expenses',
      approve: (tx) => tx.update('expenses', e.id, { status: 'Approved' }, 'Approved expense'), reject: (tx, reason) => tx.update('expenses', e.id, { status: 'Rejected', rejectionReason: reason }, 'Rejected expense') });
  }
  for (const a of db.advances.filter((x) => x.status === 'Requested')) {
    out.push({ key: `adv-${a.id}`, type: 'Driver Advance', module: 'advances', title: `${a.advanceCode} – ${dName(a.driverId)}`, subtitle: a.reason, amount: a.requestedAmount, date: a.requestDate, link: '/advances',
      approve: (tx) => approveAdvance(tx, a.id, a.requestedAmount, shiftMonth(currentMonth(), 1), Math.ceil(a.requestedAmount / 3 / 100) * 100),
      reject: (tx, reason) => { tx.update('advances', a.id, { status: 'Rejected', reason: `${a.reason} [Rejected: ${reason}]` }, 'Rejected advance'); notify(tx, { title: 'Advance rejected', message: `${a.advanceCode}: ${reason}`, type: 'danger', link: '/advances', audience: ['driver'], driverId: a.driverId }); } });
  }
  for (const r of db.payrollRuns.filter((x) => x.status === 'Pending Approval')) {
    out.push({ key: `pr-${r.id}`, type: 'Payroll', module: 'payroll', title: `Payroll ${r.month}`, subtitle: `${r.totals.count} employees/drivers`, amount: r.totals.net, date: r.generatedAt.slice(0, 10), link: `/payroll/run/${r.month}`,
      approve: (tx) => tx.update('payrollRuns', r.id, { status: 'Approved', approvedBy: 'Superadmin' }, 'Approved payroll'), reject: (tx) => tx.update('payrollRuns', r.id, { status: 'Draft' }, 'Payroll sent back to draft') });
  }
  for (const s of db.settlements.filter((x) => x.status === 'Under Review')) {
    const dep = db.vendorContracts.find((c) => c.id === s.contractId)?.settlementDependsOnCollection;
    out.push({ key: `set-${s.id}`, type: 'Vendor Settlement', module: 'settlements', title: `${s.settlementCode} – ${vName(s.vendorId)}`, subtitle: `${s.month} · ${s.acceptedTrips} accepted trips`, amount: s.net, date: s.periodTo, link: `/settlements/${s.id}`,
      approve: (tx) => tx.update('settlements', s.id, { status: dep ? 'Awaiting Customer Payment' : 'Approved', history: [...s.history, { date: new Date().toISOString(), action: 'Approved', by: 'Superadmin' }] }, 'Approved settlement'),
      reject: (tx, reason) => tx.update('settlements', s.id, { status: 'On Hold', history: [...s.history, { date: new Date().toISOString(), action: 'Put on hold', by: 'Superadmin', details: reason }] }, 'Settlement on hold') });
  }
  for (const i of db.incentives.filter((x) => x.status === 'Pending')) {
    out.push({ key: `inc-${i.id}`, type: 'Commission Approval', module: 'incentives', title: `${i.name} – ${dName(i.driverId)}`, subtitle: `${i.type} · ${i.period}`, amount: i.amount, date: i.effectiveDate, link: '/incentives',
      approve: (tx) => tx.update('incentives', i.id, { status: 'Approved' }, 'Approved incentive'), reject: (tx) => tx.update('incentives', i.id, { status: 'Rejected' }, 'Rejected incentive') });
  }
  for (const p of db.driverPerformance.filter((x) => x.status === 'Pending')) {
    out.push({ key: `prf-${p.id}`, type: 'Commission Approval', module: 'drivers', title: `Performance adjustment – ${dName(p.driverId)}`, subtitle: `${p.month} · bonus ₹${p.performanceBonus} / penalty ₹${p.penaltyAmount}`, amount: p.performanceBonus - p.penaltyAmount, date: `${p.month}-28`, link: '/driver-performance',
      approve: (tx) => tx.update('driverPerformance', p.id, { status: 'Approved' }, 'Approved performance adjustment'), reject: (tx) => tx.update('driverPerformance', p.id, { status: 'Rejected' }, 'Rejected performance adjustment') });
  }
  for (const a of db.payrollAdjustments.filter((x) => x.status === 'Pending')) {
    out.push({ key: `padj-${a.id}`, type: 'Payroll', module: 'payroll', title: `Payroll adjustment – ${pName(a.personType, a.personId)}`, subtitle: `${a.kind} · apply in ${a.applyInMonth} · ${a.reason}`, amount: a.amount, date: `${a.applyInMonth}-01`, link: '/payroll',
      approve: (tx) => tx.update('payrollAdjustments', a.id, { status: 'Approved' }, 'Approved adjustment'), reject: (tx) => tx.update('payrollAdjustments', a.id, { status: 'Rejected' }, 'Rejected adjustment') });
  }
  for (const a of db.attendance.filter((x) => x.approvalStatus === 'Pending')) {
    out.push({ key: `att-${a.id}`, type: 'Attendance Correction', module: 'attendance', title: `${pName(a.personType, a.personId)} – ${a.date}`, subtitle: a.correction ? `Correction ${a.correction.prevStatus} → ${a.status}: ${a.correction.reason}` : `Daily attendance: ${a.status}`, date: a.date, link: '/attendance',
      approve: (tx) => tx.update('attendance', a.id, { approvalStatus: 'Approved' }, 'Approved attendance'),
      reject: (tx) => tx.update('attendance', a.id, a.correction ? { approvalStatus: 'Approved', status: a.correction.prevStatus, correction: undefined } : { approvalStatus: 'Rejected' }, 'Rejected attendance') });
  }
  for (const t of db.bankTxns.filter((x) => x.approvalStatus === 'Pending')) {
    out.push({ key: `txn-${t.id}`, type: 'Financial Transaction', module: 'finance', title: `${t.txnCode} – ${t.category}`, subtitle: t.description, amount: t.amount, date: t.date, link: '/finance',
      approve: (tx) => tx.update('bankTxns', t.id, { approvalStatus: 'Approved' }, 'Approved transaction'), reject: (tx) => tx.update('bankTxns', t.id, { approvalStatus: 'Rejected' }, 'Rejected transaction') });
  }
  for (const l of db.leaves.filter((x) => x.status === 'Pending')) {
    out.push({ key: `lv-${l.id}`, type: 'Leave', module: 'leave', title: `${pName(l.personType, l.personId)} – ${l.leaveType}`, subtitle: `${l.from} → ${l.to} (${l.days} day${l.days > 1 ? 's' : ''}) · ${l.reason}`, date: l.appliedOn, link: '/leave',
      approve: (tx) => approveLeave(tx, l.id), reject: (tx) => tx.update('leaves', l.id, { status: 'Rejected' }, 'Rejected leave') });
  }
  for (const i of db.incidents.filter((x) => x.approvalStatus === 'Pending')) {
    out.push({ key: `inc2-${i.id}`, type: 'Incident / Deduction', module: 'incidents', title: `${i.incidentCode} – ${i.type}`, subtitle: `${reg(i.vehicleId)} · responsibility: ${i.responsibility}`, amount: i.amount, date: i.date, link: '/incidents',
      approve: (tx) => tx.update('incidents', i.id, { approvalStatus: 'Approved' }, 'Approved incident'), reject: (tx) => tx.update('incidents', i.id, { approvalStatus: 'Rejected', recoveryStatus: 'Waived' }, 'Rejected incident') });
  }
  for (const po of db.purchaseOrders.filter((x) => x.status === 'Requisition')) {
    out.push({ key: `po-${po.id}`, type: 'Purchase Requisition', module: 'inventory', title: `${po.poNumber}`, subtitle: `${db.suppliers.find((s) => s.id === po.supplierId)?.name} · ${po.lines.length} item(s)`, amount: poTotal(po), date: po.date, link: '/inventory',
      approve: (tx) => tx.update('purchaseOrders', po.id, { status: 'Approved' }, 'Approved purchase requisition'), reject: (tx) => tx.update('purchaseOrders', po.id, { status: 'Rejected' }, 'Rejected purchase requisition') });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
