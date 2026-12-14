import type { Attendance } from '@/types';
import { round2 } from '@/utils/id';

export interface AttendanceSummary {
  records: number;
  present: number;
  absent: number;
  halfDay: number;
  paidLeave: number;
  unpaidLeave: number;
  weeklyOff: number;
  holiday: number;
  onDuty: number;
  overtimeHours: number;
  totalHours: number;
  late: number;
  pending: number;
  /** Days actually worked (present + on duty + half days as 0.5) */
  workedDays: number;
  /** Days that are paid for monthly-salaried staff */
  payableDays: number;
}

export function isLate(a: Attendance, lateAfter = '09:15'): boolean {
  return (a.status === 'Present' || a.status === 'Half Day') && !!a.clockIn && a.shift !== 'Night' && a.clockIn > lateAfter;
}

/** Summarise attendance. Only approved records are used for payroll by default. */
export function summarizeAttendance(records: Attendance[], approvedOnly = true, lateAfter = '09:15'): AttendanceSummary {
  const list = approvedOnly ? records.filter((r) => r.approvalStatus === 'Approved') : records;
  const s: AttendanceSummary = {
    records: list.length, present: 0, absent: 0, halfDay: 0, paidLeave: 0, unpaidLeave: 0, weeklyOff: 0,
    holiday: 0, onDuty: 0, overtimeHours: 0, totalHours: 0, late: 0,
    pending: records.filter((r) => r.approvalStatus === 'Pending').length, workedDays: 0, payableDays: 0,
  };
  for (const r of list) {
    switch (r.status) {
      case 'Present': s.present++; break;
      case 'Absent': s.absent++; break;
      case 'Half Day': s.halfDay++; break;
      case 'Paid Leave': s.paidLeave++; break;
      case 'Unpaid Leave': s.unpaidLeave++; break;
      case 'Weekly Off': s.weeklyOff++; break;
      case 'Holiday': s.holiday++; break;
      case 'On Duty': s.onDuty++; break;
    }
    s.overtimeHours += r.overtimeHours || 0;
    s.totalHours += r.hours || 0;
    if (isLate(r, lateAfter)) s.late++;
  }
  s.overtimeHours = round2(s.overtimeHours);
  s.totalHours = round2(s.totalHours);
  s.workedDays = s.present + s.onDuty + s.halfDay * 0.5;
  s.payableDays = s.workedDays + s.paidLeave + s.weeklyOff + s.holiday;
  return s;
}

export function attendancePercent(s: AttendanceSummary): number {
  const working = s.records - s.weeklyOff - s.holiday;
  return working > 0 ? Math.round((s.workedDays / working) * 100) : 0;
}
