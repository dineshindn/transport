import type { BaseRecord, HistoryEntry, ID } from './common';

export type PayrollType = 'Monthly' | 'Daily Wage' | 'Contract';
export type EmployeeStatus = 'Active' | 'Inactive' | 'On Leave' | 'Resigned';

export interface Employee extends BaseRecord {
  employeeCode: string;
  name: string;
  payrollType: PayrollType;
  departmentId: ID;
  positionId: ID;
  branchId: ID;
  mobile: string;
  altMobile?: string;
  email: string;
  altEmail?: string;
  bloodGroup: string;
  dob: string;
  doj: string;
  slotFrom: string;
  slotTo: string;
  fatherName: string;
  motherName: string;
  presentContact: string;
  permanentContact: string;
  presentAddress: string;
  permanentAddress: string;
  presentCity: string;
  permanentCity: string;
  refName: string;
  refMobile: string;
  refAddress: string;
  refEmail: string;
  photo?: string;
  status: EmployeeStatus;
  history: HistoryEntry[];
}

export type SalaryType = 'Daily Wage' | 'Monthly Fixed' | 'Per Trip' | 'Per Kilometre' | 'Incentive Based' | 'Hybrid';
export const SALARY_TYPES: SalaryType[] = ['Daily Wage', 'Monthly Fixed', 'Per Trip', 'Per Kilometre', 'Incentive Based', 'Hybrid'];

export interface AssignmentEntry {
  vehicleId: ID;
  from: string;
  to?: string;
  by: string;
}

export interface Driver extends BaseRecord {
  driverCode: string;
  name: string;
  mobile: string;
  email: string;
  idDocNumber: string;
  licenceNumber: string;
  licenceType: string;
  licenceIssueDate: string;
  licenceExpiryDate: string;
  dob: string;
  joiningDate: string;
  slotFrom: string;
  slotTo: string;
  presentAddress: string;
  permanentAddress: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  bloodGroup: string;
  photo?: string;
  vendorId: ID | null;
  vehicleId: ID | null;
  salaryType: SalaryType;
  dailyWage: number;
  monthlySalary: number;
  perTripRate: number;
  bankName: string;
  bankAccount: string;
  ifsc: string;
  status: 'Active' | 'Inactive';
  leaveStatus: 'Available' | 'On Leave';
  rating: number;
  assignmentHistory: AssignmentEntry[];
}

export type VendorStatus =
  | 'Draft' | 'Submitted' | 'Under Review' | 'Documents Required' | 'Approved'
  | 'Rejected' | 'Active' | 'Suspended' | 'Expired';
export const VENDOR_STATUSES: VendorStatus[] = ['Draft', 'Submitted', 'Under Review', 'Documents Required', 'Approved', 'Rejected', 'Active', 'Suspended', 'Expired'];

export const ONBOARDING_STAGES = [
  'Application Submitted',
  'Document Verification',
  'Vehicle Verification',
  'Commercial Negotiation',
  'Agreement Approval',
  'Active Vendor',
] as const;

export interface StageEntry {
  stage: number;
  date: string;
  by: string;
  result: 'Completed' | 'Rejected' | 'Correction Requested' | 'Submitted';
  note?: string;
}

export interface Vendor extends BaseRecord {
  vendorCode: string;
  name: string;
  businessName: string;
  vendorType: 'Sub-Vendor Fleet' | 'Individual Owner' | 'Transport Company';
  categoryId?: ID;
  ownerName: string;
  mobile: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pan: string;
  gst: string;
  regNumber: string;
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  ifsc: string;
  onboardingDate: string;
  agreementStart: string;
  agreementEnd: string;
  commissionType: string;
  paymentCycle: 'Weekly' | 'Fortnightly' | 'Monthly';
  status: VendorStatus;
  onboardingStage: number;
  stageHistory: StageEntry[];
  remarks?: string;
}
