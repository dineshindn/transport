import type { Advance } from '@/types';
import { shiftMonth } from '@/utils/dates';
import { sumBy } from '@/utils/id';

export const ADVANCE_OPEN_STATUSES = ['Disbursed', 'Repaying'] as const;

export function advanceRecovered(a: Advance): number {
  return sumBy(a.recoveries, (r) => r.amount);
}

export function advanceBalance(a: Advance): number {
  if (!['Disbursed', 'Repaying', 'Fully Repaid'].includes(a.status)) return 0;
  return Math.max(0, a.approvedAmount - advanceRecovered(a));
}

/**
 * Amount to recover through payroll in a month.
 * Returns 0 if a recovery for that month was already recorded (prevents duplicate recovery).
 */
export function recoveryDueFor(a: Advance, month: string): number {
  if (!(ADVANCE_OPEN_STATUSES as readonly string[]).includes(a.status)) return 0;
  if (!a.recoveryStartMonth || month < a.recoveryStartMonth) return 0;
  if (a.recoveries.some((r) => r.month === month && r.type === 'Payroll')) return 0;
  return Math.min(a.recoveryPerMonth, advanceBalance(a));
}

export interface ScheduleRow {
  month: string;
  amount: number;
  status: 'Recovered' | 'Scheduled';
  type?: string;
}

/** Past recoveries + projected future schedule */
export function recoverySchedule(a: Advance): ScheduleRow[] {
  const rows: ScheduleRow[] = a.recoveries.map((r) => ({ month: r.month, amount: r.amount, status: 'Recovered', type: r.type }));
  let balance = advanceBalance(a);
  if (!a.recoveryStartMonth || a.recoveryPerMonth <= 0 || !(ADVANCE_OPEN_STATUSES as readonly string[]).includes(a.status)) return rows;
  const lastRecovered = a.recoveries.filter((r) => r.type === 'Payroll').map((r) => r.month).sort().pop();
  let m = lastRecovered && lastRecovered >= a.recoveryStartMonth ? shiftMonth(lastRecovered, 1) : a.recoveryStartMonth;
  let guard = 0;
  while (balance > 0 && guard++ < 60) {
    const amt = Math.min(a.recoveryPerMonth, balance);
    rows.push({ month: m, amount: amt, status: 'Scheduled' });
    balance -= amt;
    m = shiftMonth(m, 1);
  }
  return rows;
}
