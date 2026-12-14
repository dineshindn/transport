import type {
  Advance, Attendance, DriverPerformance, Incentive, Incident, PayLine, PayrollAdjustment,
  SalaryStructure, StatutoryConfig, Trip,
} from '@/types';
import { monthRange } from '@/utils/dates';
import { sumBy } from '@/utils/id';
import { summarizeAttendance } from './attendance';
import { recoveryDueFor } from './advances';
import { computeStatutory } from './statutory';

export interface PayrollInput {
  structure: SalaryStructure;
  month: string;
  attendance: Attendance[];
  trips: Trip[];
  incentives: Incentive[];
  performance: DriverPerformance[];
  advances: Advance[];
  adjustments: PayrollAdjustment[];
  incidents: Incident[];
  statutory: StatutoryConfig;
}

export interface PayrollResult {
  earnings: PayLine[];
  deductions: PayLine[];
  employer: PayLine[];
  gross: number;
  totalDeductions: number;
  net: number;
  employerCost: number;
  presentDays: number;
  payableDays: number;
  basicEarned: number;
  refs: {
    advanceRecoveries: { advanceId: string; amount: number }[];
    incidentIds: string[];
    incentiveIds: string[];
    adjustmentIds: string[];
    performanceIds: string[];
  };
  warnings: string[];
}

const r = (n: number) => Math.round(n);
const fmt = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** Central salary calculation used by payroll, payslips, previews and reports. */
export function calculatePayroll(input: PayrollInput): PayrollResult {
  const { structure: s, month } = input;
  const { to: monthEnd, days: daysInMonth } = monthRange(month);
  const att = summarizeAttendance(input.attendance.filter((a) => a.date.startsWith(month)));
  const completedTrips = input.trips.filter((t) => t.date.startsWith(month) && (t.status === 'Completed' || t.status === 'Invoiced'));
  const tripCount = completedTrips.length;
  const km = sumBy(completedTrips, (t) => t.distanceKm);
  const earnings: PayLine[] = [];
  const deductions: PayLine[] = [];
  const warnings: string[] = [];
  const paidDays = att.workedDays + att.paidLeave;
  const prorated = (amount: number) => r((amount * Math.min(att.payableDays, daysInMonth)) / daysInMonth);

  let basicEarned = 0;
  switch (s.salaryType) {
    case 'Daily Wage':
      basicEarned = r(paidDays * s.dailyRate);
      earnings.push({ label: 'Daily wage earnings', amount: basicEarned, note: `${paidDays} days × ${fmt(s.dailyRate)}` });
      break;
    case 'Monthly Fixed':
    case 'Incentive Based':
      basicEarned = prorated(s.monthlySalary);
      earnings.push({ label: 'Monthly salary', amount: basicEarned, note: `${fmt(s.monthlySalary)} × ${att.payableDays}/${daysInMonth} payable days` });
      break;
    case 'Per Trip':
      basicEarned = r(tripCount * s.perTripRate);
      earnings.push({ label: 'Trip earnings', amount: basicEarned, note: `${tripCount} trips × ${fmt(s.perTripRate)}` });
      break;
    case 'Per Kilometre':
      basicEarned = r(km * s.perKmRate);
      earnings.push({ label: 'Kilometre earnings', amount: basicEarned, note: `${km} km × ${fmt(s.perKmRate)}` });
      break;
    case 'Hybrid': {
      basicEarned = prorated(s.monthlySalary);
      earnings.push({ label: 'Fixed component', amount: basicEarned, note: `${fmt(s.monthlySalary)} × ${att.payableDays}/${daysInMonth}` });
      const tripPart = r(tripCount * s.perTripRate);
      if (tripPart) earnings.push({ label: 'Trip component', amount: tripPart, note: `${tripCount} trips × ${fmt(s.perTripRate)}` });
      break;
    }
  }

  if (att.overtimeHours > 0 && s.overtimeRate > 0) {
    earnings.push({ label: 'Overtime', amount: r(att.overtimeHours * s.overtimeRate), note: `${att.overtimeHours} hrs × ${fmt(s.overtimeRate)}` });
  }
  if (s.allowances > 0 && (att.payableDays > 0 || paidDays > 0)) {
    earnings.push({ label: 'Allowances', amount: r(s.allowances), note: 'Fixed monthly allowance' });
  }
  if (s.performanceIncentive > 0) {
    earnings.push({ label: 'Performance incentive (structure)', amount: r(s.performanceIncentive) });
  }

  const perf = input.performance.filter((p) => p.month === month && p.status === 'Approved');
  for (const p of perf) {
    if (p.performanceBonus > 0) earnings.push({ label: 'Performance bonus', amount: r(p.performanceBonus), note: `Rating ${p.rating}/5` });
  }
  const inc = input.incentives.filter((i) => i.period === month && i.status === 'Approved');
  for (const i of inc) earnings.push({ label: `Incentive – ${i.name}`, amount: r(i.amount), note: i.type });

  const adj = input.adjustments.filter((a) => a.applyInMonth === month && a.status === 'Approved');
  for (const a of adj) {
    (a.kind === 'Earning' ? earnings : deductions).push({ label: `Adjustment (${a.sourceMonth})`, amount: r(a.amount), note: a.reason });
  }

  const gross = sumBy(earnings, (e) => e.amount);

  // Deductions
  const advanceRecoveries: { advanceId: string; amount: number }[] = [];
  for (const a of input.advances) {
    const due = recoveryDueFor(a, month);
    if (due > 0) {
      advanceRecoveries.push({ advanceId: a.id, amount: due });
      deductions.push({ label: 'Advance recovery', amount: due, note: a.advanceCode });
    }
  }
  for (const p of perf) {
    if (p.penaltyAmount > 0) deductions.push({ label: 'Penalty', amount: r(p.penaltyAmount), note: p.penaltyReason });
  }
  const incidents = input.incidents.filter((x) => x.responsibility === 'Driver' && x.approvalStatus === 'Approved' && x.recoveryStatus === 'Pending' && x.date <= monthEnd);
  for (const x of incidents) deductions.push({ label: `Approved deduction – ${x.type}`, amount: r(x.amount), note: x.incidentCode });

  const stat = computeStatutory(input.statutory, s, basicEarned, gross);
  deductions.push(...stat.employee);

  const totalDeductions = sumBy(deductions, (d) => d.amount);
  const net = gross - totalDeductions;
  if (net < 0) warnings.push('Deductions exceed gross earnings – review before approval.');
  if (att.pending > 0) warnings.push(`${att.pending} attendance record(s) pending approval are excluded.`);
  if (att.records === 0 && ['Daily Wage', 'Monthly Fixed', 'Hybrid', 'Incentive Based'].includes(s.salaryType)) warnings.push('No approved attendance for this month.');

  const employerCost = sumBy(stat.employer, (e) => e.amount);
  return {
    earnings, deductions, employer: stat.employer, gross, totalDeductions, net, employerCost,
    presentDays: att.present, payableDays: s.salaryType === 'Daily Wage' ? paidDays : att.payableDays, basicEarned,
    refs: {
      advanceRecoveries, incidentIds: incidents.map((x) => x.id), incentiveIds: inc.map((i) => i.id),
      adjustmentIds: adj.map((a) => a.id), performanceIds: perf.map((p) => p.id),
    },
    warnings,
  };
}
