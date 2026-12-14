import type { FieldDef, FormValues } from '@/components/forms/EntityForm';
import { SALARY_TYPES, type DB, type Driver, type Role } from '@/types';

export function driverFields(db: DB, role: Role, vendorId: string): FieldDef[] {
  const isVendor = role === 'vendor';
  const vendors = [{ value: '', label: 'Karunadu (Company driver)' }, ...db.vendors.map((v) => ({ value: v.id, label: v.name }))];
  return [
    { name: 's1', label: 'Personal details', type: 'section' },
    { name: 'name', label: 'Full name', required: true },
    { name: 'mobile', label: 'Mobile', type: 'tel', required: true, pattern: { regex: /^[6-9]\d{9}$/, message: 'Enter a valid 10-digit mobile number' } },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'dob', label: 'Date of birth', type: 'date', required: true },
    { name: 'bloodGroup', label: 'Blood group', type: 'select', options: ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'] },
    { name: 'idDocNumber', label: 'Identity document no. (Aadhaar)', required: true },
    { name: 'presentAddress', label: 'Present address', type: 'textarea', span: 2 },
    { name: 'permanentAddress', label: 'Permanent address', type: 'textarea', span: 2 },
    { name: 'emergencyContactName', label: 'Emergency contact name', required: true },
    { name: 'emergencyContactPhone', label: 'Emergency contact phone', type: 'tel', required: true },
    { name: 's2', label: 'Licence', type: 'section' },
    { name: 'licenceNumber', label: 'Driving licence number', required: true },
    { name: 'licenceType', label: 'Licence type', type: 'select', required: true, options: ['LMV', 'LMV-TR', 'HMV', 'HPMV', 'Transport'] },
    { name: 'licenceIssueDate', label: 'Issue date', type: 'date', required: true },
    { name: 'licenceExpiryDate', label: 'Expiry date', type: 'date', required: true },
    { name: 's3', label: 'Employment', type: 'section' },
    ...(isVendor ? [] : [{ name: 'vendorId', label: 'Employer / vendor', type: 'select' as const, options: vendors }]),
    { name: 'joiningDate', label: 'Joining date', type: 'date', required: true },
    { name: 'slotFrom', label: 'Shift from', type: 'time' },
    { name: 'slotTo', label: 'Shift to', type: 'time' },
    { name: 'status', label: 'Status', type: 'select', required: true, options: ['Active', 'Inactive'] },
    { name: 's4', label: 'Salary', type: 'section' },
    { name: 'salaryType', label: 'Salary type', type: 'select', required: true, options: SALARY_TYPES },
    { name: 'dailyWage', label: 'Daily wage (₹)', type: 'number', min: 0, hidden: (v) => !['Daily Wage', 'Hybrid'].includes(String(v.salaryType)) },
    { name: 'monthlySalary', label: 'Monthly salary (₹)', type: 'number', min: 0, hidden: (v) => !['Monthly Fixed', 'Hybrid', 'Incentive Based'].includes(String(v.salaryType)) },
    { name: 'perTripRate', label: 'Per trip rate (₹)', type: 'number', min: 0, hidden: (v) => !['Per Trip', 'Hybrid'].includes(String(v.salaryType)) },
    { name: 'bankName', label: 'Bank name' },
    { name: 'bankAccount', label: 'Account number' },
    { name: 'ifsc', label: 'IFSC', pattern: { regex: /^$|^[A-Z]{4}0[A-Z0-9]{6}$/i, message: 'Invalid IFSC' } },
    ...(isVendor ? [{ name: 'vendorNote', label: `Driver will be registered under ${db.vendors.find((v) => v.id === vendorId)?.name ?? 'your company'}`, type: 'section' as const }] : []),
  ];
}

export const driverToForm = (d: Driver): FormValues => ({ ...d, vendorId: d.vendorId ?? '' });

export function driverFromForm(v: FormValues): Partial<Driver> {
  return {
    name: String(v.name), mobile: String(v.mobile), email: String(v.email ?? ''), dob: String(v.dob), bloodGroup: String(v.bloodGroup ?? ''),
    idDocNumber: String(v.idDocNumber), presentAddress: String(v.presentAddress ?? ''), permanentAddress: String(v.permanentAddress ?? ''),
    emergencyContactName: String(v.emergencyContactName), emergencyContactPhone: String(v.emergencyContactPhone),
    licenceNumber: String(v.licenceNumber), licenceType: String(v.licenceType), licenceIssueDate: String(v.licenceIssueDate), licenceExpiryDate: String(v.licenceExpiryDate),
    vendorId: v.vendorId ? String(v.vendorId) : null, joiningDate: String(v.joiningDate), slotFrom: String(v.slotFrom ?? ''), slotTo: String(v.slotTo ?? ''),
    status: v.status as Driver['status'], salaryType: v.salaryType as Driver['salaryType'],
    dailyWage: Number(v.dailyWage ?? 0) || 0, monthlySalary: Number(v.monthlySalary ?? 0) || 0, perTripRate: Number(v.perTripRate ?? 0) || 0,
    bankName: String(v.bankName ?? ''), bankAccount: String(v.bankAccount ?? ''), ifsc: String(v.ifsc ?? '').toUpperCase(),
  };
}
