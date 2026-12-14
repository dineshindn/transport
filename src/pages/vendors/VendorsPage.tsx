import { Navigate, useNavigate } from 'react-router-dom';
import { Eye, Handshake, PauseCircle, PlayCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { Progress } from '@/components/ui/misc';
import { ONBOARDING_STAGES, VENDOR_STATUSES, type Vendor } from '@/types';
import { fmtDate } from '@/utils/formatting';
import { todayISO } from '@/utils/dates';
import type { FieldDef, FormValues } from '@/components/forms/EntityForm';
import type { DB } from '@/types';

export function vendorFields(db: DB): FieldDef[] {
  return [
    { name: 's1', label: 'Business details', type: 'section' },
    { name: 'name', label: 'Vendor (display) name', required: true },
    { name: 'businessName', label: 'Registered business name', required: true },
    { name: 'vendorType', label: 'Vendor type', type: 'select', required: true, options: ['Sub-Vendor Fleet', 'Individual Owner', 'Transport Company'] },
    { name: 'categoryId', label: 'Vendor category', type: 'select', options: db.vendorCategories.map((c) => ({ value: c.id, label: c.name })) },
    { name: 'ownerName', label: 'Owner / contact person', required: true },
    { name: 'mobile', label: 'Mobile', type: 'tel', required: true, pattern: { regex: /^[6-9]\d{9}$/, message: 'Enter a valid 10-digit mobile number' } },
    { name: 'email', label: 'Email', type: 'email', required: true },
    { name: 'address', label: 'Address', type: 'textarea', span: 2 },
    { name: 'city', label: 'City', type: 'select', options: db.cities.map((c) => c.name) },
    { name: 'state', label: 'State', type: 'select', options: db.states.map((c) => c.name) },
    { name: 's2', label: 'Statutory', type: 'section' },
    { name: 'pan', label: 'PAN', required: true, pattern: { regex: /^[A-Z]{5}\d{4}[A-Z]$/i, message: 'Invalid PAN format' } },
    { name: 'gst', label: 'GSTIN', pattern: { regex: /^$|^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/i, message: 'Invalid GSTIN format' } },
    { name: 'regNumber', label: 'Business registration no.' },
    { name: 's3', label: 'Bank details', type: 'section' },
    { name: 'bankName', label: 'Bank', required: true },
    { name: 'accountHolder', label: 'Account holder', required: true },
    { name: 'accountNumber', label: 'Account number', required: true },
    { name: 'ifsc', label: 'IFSC', required: true, pattern: { regex: /^[A-Z]{4}0[A-Z0-9]{6}$/i, message: 'Invalid IFSC' } },
    { name: 's4', label: 'Agreement', type: 'section' },
    { name: 'agreementStart', label: 'Agreement start', type: 'date' },
    { name: 'agreementEnd', label: 'Agreement end', type: 'date' },
    { name: 'commissionType', label: 'Commission type', type: 'select', options: db.commissionTypes.map((c) => c.name) },
    { name: 'paymentCycle', label: 'Payment cycle', type: 'select', required: true, options: ['Weekly', 'Fortnightly', 'Monthly'] },
    { name: 'remarks', label: 'Remarks', type: 'textarea', span: 2 },
  ];
}

export function vendorFromForm(v: FormValues): Partial<Vendor> {
  const s = (k: string) => String(v[k] ?? '');
  return {
    name: s('name'), businessName: s('businessName'), vendorType: v.vendorType as Vendor['vendorType'], categoryId: s('categoryId') || undefined, ownerName: s('ownerName'),
    mobile: s('mobile'), email: s('email'), address: s('address'), city: s('city'), state: s('state'), pan: s('pan').toUpperCase(), gst: s('gst').toUpperCase(), regNumber: s('regNumber'),
    bankName: s('bankName'), accountHolder: s('accountHolder'), accountNumber: s('accountNumber'), ifsc: s('ifsc').toUpperCase(),
    agreementStart: s('agreementStart'), agreementEnd: s('agreementEnd'), commissionType: s('commissionType'), paymentCycle: v.paymentCycle as Vendor['paymentCycle'], remarks: s('remarks'),
  };
}

export default function VendorsPage() {
  const { db, run } = useData();
  const { role, vendorId } = useScope();
  const nav = useNavigate();
  if (role === 'vendor') return <Navigate to={`/vendors/${vendorId}`} replace />;

  const setStatus = (r: Vendor, status: Vendor['status']) => {
    run((tx) => tx.update('vendors', r.id, { status }, `Vendor ${status === 'Suspended' ? 'suspended' : 'reactivated'}`));
    toast.success(`${r.name} is now ${status}`);
  };

  return (
    <EntityPage
      collection="vendors"
      module="vendors"
      title="Vendor Management"
      singular="Vendor"
      icon={<Handshake />}
      description="Sub-vendor fleet partners, onboarding workflow, agreements and commercial terms."
      code={{ field: 'vendorCode', key: 'vendor', pad: 3 }}
      createLabel="Onboard vendor"
      defaults={{ status: 'Submitted', onboardingStage: 1, onboardingDate: todayISO(), paymentCycle: 'Monthly', stageHistory: [{ stage: 0, date: new Date().toISOString(), by: 'Superadmin', result: 'Submitted' }] }}
      fields={() => vendorFields(db)}
      toForm={(r) => ({ ...r })}
      fromForm={vendorFromForm}
      onRowClick={(r) => nav(`/vendors/${r.id}`)}
      columns={[
        { key: 'name', header: 'Vendor', cell: (r) => <div><p className="font-medium text-gray-900">{r.name}</p><p className="text-xs text-gray-500">{r.vendorCode} · {r.vendorType}</p></div> },
        { key: 'ownerName', header: 'Contact', cell: (r) => <div><p>{r.ownerName}</p><p className="text-xs text-gray-500">{r.mobile}</p></div> },
        { key: 'city', header: 'City' },
        { key: 'vehicles', header: 'Vehicles', align: 'right', value: (r) => db.vehicles.filter((v) => v.vendorId === r.id).length },
        { key: 'drivers', header: 'Drivers', align: 'right', value: (r) => db.drivers.filter((v) => v.vendorId === r.id).length },
        { key: 'commissionType', header: 'Commission' },
        { key: 'agreementEnd', header: 'Agreement till', cell: (r) => fmtDate(r.agreementEnd) },
        { key: 'stage', header: 'Onboarding', value: (r) => r.onboardingStage, cell: (r) => <div className="w-28"><Progress value={(Math.min(r.onboardingStage, 5) / 5) * 100} /><p className="mt-0.5 text-[11px] text-gray-500">{ONBOARDING_STAGES[Math.min(r.onboardingStage, 5)]}</p></div> },
        { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
      ]}
      filters={[fieldFilter('status', 'Status', VENDOR_STATUSES), fieldFilter('vendorType', 'Type', ['Sub-Vendor Fleet', 'Individual Owner', 'Transport Company'])]}
      stats={(rows) => [
        { label: 'Vendors', value: rows.length, icon: <Handshake /> },
        { label: 'Active', value: rows.filter((r) => r.status === 'Active').length },
        { label: 'In onboarding', value: rows.filter((r) => ['Submitted', 'Under Review', 'Documents Required', 'Approved'].includes(r.status)).length, tone: 'amber' },
        { label: 'Suspended / expired', value: rows.filter((r) => r.status === 'Suspended' || r.status === 'Expired').length, tone: 'red' },
      ]}
      actions={[
        { label: 'Open details', icon: <Eye />, onClick: (r) => nav(`/vendors/${r.id}`) },
        { label: 'Suspend', icon: <PauseCircle />, permission: 'edit', danger: true, show: (r) => r.status === 'Active', onClick: (r) => setStatus(r, 'Suspended') },
        { label: 'Reactivate', icon: <PlayCircle />, permission: 'edit', show: (r) => r.status === 'Suspended', onClick: (r) => setStatus(r, 'Active') },
      ]}
      deleteGuard={(r, d) => (d.vehicles.some((v) => v.vendorId === r.id) || d.trips.some((t) => t.vendorId === r.id) ? 'Vendor has vehicles or trips – suspend instead of deleting.' : null)}
      sheetSize="lg"
    />
  );
}
