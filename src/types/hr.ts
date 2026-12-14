import type { BaseRecord, ID } from './common';
import type { SalaryType } from './people';

export type PersonType = 'driver' | 'employee';

export type AttendanceStatus = 'Present' | 'Absent' | 'Half Day' | 'Paid Leave' | 'Unpaid Leave' | 'Weekly Off' | 'Holiday' | 'On Duty';
export const ATTENDANCE_STATUSES: AttendanceStatus[] = ['Present', 'Absent', 'Half Day', 'Paid Leave', 'Unpaid Leave', 'Weekly Off', 'Holiday', 'On Duty'];

export interface Attendance extends BaseRecord {
  personType: PersonType;
  personId: ID;
  date: string;
  shift: string;
  clockIn: string;
  clockOut: string;
  hours: number;
  status: AttendanceStatus;
  overtimeHours: number;
  leaveType?: string;
  remarks?: string;
  approvalStatus: 'Approved' | 'Pending' | 'Rejected';
  correction?: { prevStatus: AttendanceStatus; reason: string; requestedBy: string };
}

export const LEAVE_TYPES = ['Casual Leave', 'Sick Leave', 'Earned Leave', 'Paid Leave', 'Unpaid Leave', 'Emergency Leave'];

export interface Leave extends BaseRecord {
  personType: PersonType;
  personId: ID;
  leaveType: string;
  from: string;
  to: string;
  days: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';
  appliedOn: string;
  paid: boolean;
}

export interface SalaryStructure extends BaseRecord {
  personType: PersonType;
  personId: ID;
  salaryType: SalaryType;
  dailyRate: number;
  monthlySalary: number;
  perTripRate: number;
  perKmRate: number;
  basic: number;
  allowances: number;
  overtimeRate: number;
  performanceIncentive: number;
  pfApplicable: boolean;
  esiApplicable: boolean;
  ptApplicable: boolean;
  annualCtc: number;
  effectiveFrom: string;
  payrollBy: 'Company' | 'Vendor';
  status: 'Active' | 'Inactive';
}

export interface PayLine {
  label: string;
  amount: number;
  note?: string;
}

export type PayrollRunStatus = 'Draft' | 'Pending Approval' | 'Approved' | 'Finalized' | 'Paid';
export interface PayrollRun extends BaseRecord {
  month: string;
  status: PayrollRunStatus;
  generatedAt: string;
  approvedBy?: string;
  finalizedAt?: string;
  paidAt?: string;
  totals: { gross: number; deductions: number; net: number; employer: number; count: number };
}

export interface Payslip extends BaseRecord {
  runId: ID;
  month: string;
  personType: PersonType;
  personId: ID;
  salaryType: SalaryType;
  earnings: PayLine[];
  deductions: PayLine[];
  employer: PayLine[];
  gross: number;
  totalDeductions: number;
  net: number;
  employerCost: number;
  presentDays: number;
  payableDays: number;
  paymentStatus: 'Pending' | 'Paid' | 'Held' | 'Failed';
  paidOn?: string;
  reference?: string;
}

export interface PayrollAdjustment extends BaseRecord {
  personType: PersonType;
  personId: ID;
  sourceMonth: string;
  applyInMonth: string;
  kind: 'Earning' | 'Deduction';
  amount: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Applied';
}

export type AdvanceStatus = 'Requested' | 'Approved' | 'Rejected' | 'Disbursed' | 'Repaying' | 'Fully Repaid';
export interface AdvanceRecovery {
  month: string;
  amount: number;
  type: 'Payroll' | 'Manual' | 'Early Repayment';
  date: string;
  reference: string;
}
export interface Advance extends BaseRecord {
  advanceCode: string;
  driverId: ID;
  requestDate: string;
  requestedAmount: number;
  approvedAmount: number;
  reason: string;
  status: AdvanceStatus;
  disbursementDate: string;
  recoveryStartMonth: string;
  recoveryPerMonth: number;
  recoveries: AdvanceRecovery[];
}

export const INCENTIVE_TYPES = ['Per Trip', 'Daily', 'Attendance', 'Monthly Performance', 'Night Duty', 'Long Distance', 'Special Assignment'];
export interface Incentive extends BaseRecord {
  name: string;
  driverId: ID;
  period: string;
  type: string;
  basis: 'Fixed' | 'Per Unit' | 'Percentage';
  rate: number;
  units: number;
  amount: number;
  effectiveDate: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Paid';
}

export interface DriverPerformance extends BaseRecord {
  driverId: ID;
  month: string;
  overtimeStatus: 'None' | 'Regular' | 'High';
  salaryStatus: 'Pending' | 'Processed' | 'Paid';
  overtimePayment: number;
  performanceBonus: number;
  penaltyAmount: number;
  penaltyReason: string;
  penaltyDate: string;
  rating: number;
  remarks: string;
  status: 'Pending' | 'Approved' | 'Rejected';
}
