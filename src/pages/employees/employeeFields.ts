import type { FieldDef, FormValues } from '@/components/forms/EntityForm';
import type { DB, Employee } from '@/types';

const opts = (arr: { id: string; name: string; status: string }[]) => arr.filter((x) => x.status === 'Active').map((x) => ({ value: x.id, label: x.name }));

export function employeeFields(db: DB): FieldDef[] {
  const cities = db.cities.map((c) => c.name);
  const phone = { regex: /^$|^[6-9]\d{9}$/, message: 'Enter a valid 10-digit mobile number' };
  return [
    { name: 's1', label: 'Employment', type: 'section' },
    { name: 'name', label: 'Employee name', required: true },
    { name: 'payrollType', label: 'Payroll type', type: 'select', required: true, options: ['Monthly', 'Daily Wage', 'Contract'] },
    { name: 'departmentId', label: 'Department', type: 'select', required: true, options: opts(db.departments) },
    { name: 'positionId', label: 'Position', type: 'select', required: true, options: opts(db.positions) },
    { name: 'branchId', label: 'Branch', type: 'select', required: true, options: opts(db.branches) },
    { name: 'doj', label: 'Date of joining', type: 'date', required: true },
    { name: 'slotFrom', label: 'Working slot from', type: 'time' },
    { name: 'slotTo', label: 'Working slot to', type: 'time' },
    { name: 'status', label: 'Status', type: 'select', required: true, options: ['Active', 'Inactive', 'On Leave', 'Resigned'] },
    { name: 's2', label: 'Contact', type: 'section' },
    { name: 'mobile', label: 'Mobile', type: 'tel', required: true, pattern: phone },
    { name: 'altMobile', label: 'Alternate mobile', type: 'tel', pattern: phone },
    { name: 'email', label: 'Email', type: 'email', required: true },
    { name: 'altEmail', label: 'Alternate email', type: 'email' },
    { name: 'dob', label: 'Date of birth', type: 'date', required: true },
    { name: 'bloodGroup', label: 'Blood group', type: 'select', options: ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'] },
    { name: 's3', label: 'Family & address', type: 'section' },
    { name: 'fatherName', label: "Father's name" },
    { name: 'motherName', label: "Mother's name" },
    { name: 'presentContact', label: 'Present contact no.', type: 'tel' },
    { name: 'permanentContact', label: 'Permanent contact no.', type: 'tel' },
    { name: 'presentAddress', label: 'Present address', type: 'textarea' },
    { name: 'permanentAddress', label: 'Permanent address', type: 'textarea' },
    { name: 'presentCity', label: 'Present city', type: 'select', options: cities },
    { name: 'permanentCity', label: 'Permanent city', type: 'select', options: cities },
    { name: 's4', label: 'Reference', type: 'section' },
    { name: 'refName', label: 'Reference name' },
    { name: 'refMobile', label: 'Reference mobile', type: 'tel', pattern: phone },
    { name: 'refEmail', label: 'Reference email', type: 'email' },
    { name: 'refAddress', label: 'Reference address' },
    { name: 'photoFile', label: 'Profile photo', type: 'file', span: 2 },
  ];
}

export const employeeToForm = (e: Employee): FormValues => ({ ...e, photoFile: null });

export function employeeFromForm(v: FormValues, prev?: Employee): Partial<Employee> {
  const s = (k: string) => String(v[k] ?? '');
  const file = v.photoFile as { dataUrl?: string } | null;
  return {
    name: s('name'), payrollType: v.payrollType as Employee['payrollType'], departmentId: s('departmentId'), positionId: s('positionId'), branchId: s('branchId'),
    doj: s('doj'), slotFrom: s('slotFrom'), slotTo: s('slotTo'), status: v.status as Employee['status'], mobile: s('mobile'), altMobile: s('altMobile'), email: s('email'), altEmail: s('altEmail'),
    dob: s('dob'), bloodGroup: s('bloodGroup'), fatherName: s('fatherName'), motherName: s('motherName'), presentContact: s('presentContact'), permanentContact: s('permanentContact'),
    presentAddress: s('presentAddress'), permanentAddress: s('permanentAddress'), presentCity: s('presentCity'), permanentCity: s('permanentCity'),
    refName: s('refName'), refMobile: s('refMobile'), refEmail: s('refEmail'), refAddress: s('refAddress'),
    photo: file?.dataUrl ?? prev?.photo,
  };
}
