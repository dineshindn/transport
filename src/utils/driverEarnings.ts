import type { DB, PayLine, Payslip, SalaryStructure, Trip } from '@/types';
import { payrollFor } from '@/services/mock/payroll';
import { summarizeAttendance, type AttendanceSummary } from '@/utils/calculations';
import { groupBy, sumBy } from '@/utils/id';

export const DONE_TRIP = (t: Trip) => t.status === 'Completed' || t.status === 'Invoiced';

export interface TripEarning { trip: Trip; pay: number; incentive: number; basis: string }

export interface DriverMonth {
  structure?: SalaryStructure;
  payslip?: Payslip;
  /** Payslip = final, locked figures; Estimate = live payroll calculation for an open month */
  source: 'Payslip' | 'Estimate' | 'None';
  earnings: PayLine[];
  deductions: PayLine[];
  gross: number;
  net: number;
  trips: Trip[];
  completed: Trip[];
  km: number;
  attendance: AttendanceSummary;
  tripEarnings: TripEarning[];
  tripIncentives: number;
}

/** Attributes the driver's pay to individual trips so a driver can see "what did this trip earn me". */
export function tripEarnings(completed: Trip[], s?: SalaryStructure): TripEarning[] {
  const perDay = groupBy(completed, (t) => t.date);
  return completed.map((t) => {
    const sameDay = perDay[t.date]?.length || 1;
    let pay = 0;
    let basis = 'No salary structure';
    if (s) {
      switch (s.salaryType) {
        case 'Per Trip': pay = s.perTripRate; basis = `₹${s.perTripRate}/trip`; break;
        case 'Per Kilometre': pay = Math.round(t.distanceKm * s.perKmRate); basis = `${t.distanceKm} km × ₹${s.perKmRate}`; break;
        case 'Daily Wage': pay = Math.round(s.dailyRate / sameDay); basis = sameDay > 1 ? `Day rate ₹${s.dailyRate} ÷ ${sameDay} trips` : `Day rate ₹${s.dailyRate}`; break;
        case 'Hybrid': pay = Math.round(s.perTripRate + t.distanceKm * s.perKmRate + (s.dailyRate ? s.dailyRate / sameDay : 0)); basis = 'Hybrid (trip + km + day share)'; break;
        default: pay = Math.round((s.monthlySalary || s.dailyRate * 26) / 26 / sameDay); basis = 'Monthly salary share'; break;
      }
    }
    return { trip: t, pay, incentive: t.driverIncentive || 0, basis };
  });
}

export function driverMonth(db: DB, driverId: string, month: string): DriverMonth {
  const structure = db.salaryStructures.find((s) => s.personType === 'driver' && s.personId === driverId && s.status === 'Active');
  const payslip = db.payslips.find((p) => p.personType === 'driver' && p.personId === driverId && p.month === month);
  const trips = db.trips.filter((t) => t.driverId === driverId && t.date.startsWith(month));
  const completed = trips.filter(DONE_TRIP);
  const attendance = summarizeAttendance(db.attendance.filter((a) => a.personType === 'driver' && a.personId === driverId && a.date.startsWith(month)), false);
  const te = tripEarnings(completed, structure);
  const base = { structure, payslip, trips, completed, km: sumBy(completed, (t) => t.distanceKm), attendance, tripEarnings: te, tripIncentives: sumBy(te, (x) => x.incentive) };
  if (payslip) return { ...base, source: 'Payslip', earnings: payslip.earnings, deductions: payslip.deductions, gross: payslip.gross, net: payslip.net };
  if (structure) {
    const r = payrollFor(db, structure, month);
    return { ...base, source: 'Estimate', earnings: r.earnings, deductions: r.deductions, gross: r.gross, net: r.net };
  }
  return { ...base, source: 'None', earnings: [], deductions: [], gross: sumBy(te, (x) => x.pay + x.incentive), net: sumBy(te, (x) => x.pay + x.incentive) };
}
