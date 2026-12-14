import { Check, FileSignature, X } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useLookups } from '@/hooks/useLookups';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { useDialogs } from '@/components/common/DialogsProvider';
import { Notice } from '@/components/common/Notice';
import { COMMISSION_MODELS, SEAT_CATEGORIES, type Slab, type VendorContract } from '@/types';
import { fmtDate, inr } from '@/utils/formatting';

export const slabsToText = (s: Slab[]) => s.map((x) => `${x.from}-${x.to ?? ''}:${x.rate}`).join(', ');
export function textToSlabs(t: string): Slab[] {
  return t.split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
    const [range, rate] = p.split(':');
    const [from, to] = range.split('-');
    return { from: Number(from) || 0, to: to?.trim() ? Number(to) : null, rate: Number(rate) || 0 };
  });
}

export function describeContract(c: VendorContract) {
  switch (c.model) {
    case 'Percentage': case 'Revenue Sharing': return `${c.percentage}% of customer billing`;
    case 'Slab Based': return `Slabs: ${slabsToText(c.slabs)}`;
    case 'Per Kilometre': return `${inr(c.rate, true)} / km`;
    case 'Per Day': return `${inr(c.rate)} / working day`;
    case 'Monthly Rental': return `${inr(c.rate)} / month`;
    case 'Customized': return `${inr(c.rate)} fixed + extras`;
    default: return `${inr(c.rate)} / trip`;
  }
}

export default function VendorContractsPage() {
  const { db, run } = useData();
  const L = useLookups();
  const { prompt } = useDialogs();

  const decide = async (c: VendorContract, ok: boolean) => {
    if (!ok) {
      const r = await prompt({ title: 'Reject contract', fields: [{ name: 'reason', label: 'Reason', type: 'textarea', required: true }] });
      if (!r) return;
    }
    run((tx) => tx.update('vendorContracts', c.id, { status: ok ? 'Active' : 'Rejected' }, ok ? 'Contract approved' : 'Contract rejected'));
    toast.success(ok ? 'Contract approved and active' : 'Contract rejected');
  };

  return (
    <EntityPage
      collection="vendorContracts"
      module="settlements"
      title="Vendor Contracts & Commission"
      singular="Vendor contract"
      icon={<FileSignature />}
      description="Commission models per vendor, vehicle or category with effective dates. Settlements use the active contract for the period."
      beforeTable={<Notice className="mb-4">Supported models: fixed per trip, percentage of billing, monthly rental, per km, per day, revenue sharing, slab based and customised. Slabs format: <code>0-100:1000, 101-:900</code> (trip-count ranges → rate per trip).</Notice>}
      code={{ field: 'contractCode', key: 'vendorContract', pad: 3 }}
      defaults={{ status: 'Pending Approval', slabs: [], approvedDeductions: 0, additionalCharges: 0, minTrips: 0 }}
      fields={() => [
        { name: 'vendorId', label: 'Vendor', type: 'select', required: true, options: L.options.vendors },
        { name: 'model', label: 'Commission model', type: 'select', required: true, options: COMMISSION_MODELS },
        { name: 'rate', label: 'Rate / amount (₹)', type: 'number', min: 0, hidden: (v) => ['Percentage', 'Revenue Sharing', 'Slab Based'].includes(String(v.model)) },
        { name: 'percentage', label: 'Percentage (%)', type: 'number', min: 0, max: 100, step: 0.5, hidden: (v) => !['Percentage', 'Revenue Sharing'].includes(String(v.model)), required: true },
        { name: 'slabsText', label: 'Slabs', placeholder: '0-100:1000, 101-:900', span: 2, hidden: (v) => v.model !== 'Slab Based', required: true },
        { name: 'vehicleCategory', label: 'Vehicle category (optional)', type: 'select', options: [{ value: '', label: 'All categories' }, ...SEAT_CATEGORIES.map((c) => ({ value: c, label: c }))] },
        { name: 'vehicleId', label: 'Specific vehicle (optional)', type: 'select', options: [{ value: '', label: 'Any vehicle' }, ...L.options.vehicles] },
        { name: 'customerId', label: 'Customer (optional)', type: 'select', options: [{ value: '', label: 'Any customer' }, ...L.options.customers] },
        { name: 'effectiveFrom', label: 'Effective from', type: 'date', required: true },
        { name: 'effectiveTo', label: 'Effective to', type: 'date', required: true },
        { name: 'minTrips', label: 'Minimum trips commitment', type: 'number', min: 0 },
        { name: 'paymentFrequency', label: 'Payment frequency', type: 'select', required: true, options: ['Weekly', 'Fortnightly', 'Monthly'] },
        { name: 'additionalCharges', label: 'Additional charges (₹/month)', type: 'number', min: 0 },
        { name: 'approvedDeductions', label: 'Approved deductions (₹/month)', type: 'number', min: 0 },
        { name: 'settlementDependsOnCollection', label: 'Pay vendor only after customer collection', type: 'checkbox' },
        { name: 'attachment', label: 'Agreement copy', type: 'file', span: 2 },
      ]}
      toForm={(c) => ({ ...c, slabsText: slabsToText(c.slabs), vehicleCategory: c.vehicleCategory ?? '', vehicleId: c.vehicleId ?? '', customerId: c.customerId ?? '' })}
      fromForm={(v) => ({
        vendorId: String(v.vendorId), model: v.model as VendorContract['model'], rate: Number(v.rate) || 0, percentage: Number(v.percentage) || 0,
        slabs: v.model === 'Slab Based' ? textToSlabs(String(v.slabsText ?? '')) : [], vehicleCategory: v.vehicleCategory ? String(v.vehicleCategory) : null,
        vehicleId: v.vehicleId ? String(v.vehicleId) : null, customerId: v.customerId ? String(v.customerId) : null, effectiveFrom: String(v.effectiveFrom), effectiveTo: String(v.effectiveTo),
        minTrips: Number(v.minTrips) || 0, paymentFrequency: v.paymentFrequency as VendorContract['paymentFrequency'], additionalCharges: Number(v.additionalCharges) || 0,
        approvedDeductions: Number(v.approvedDeductions) || 0, settlementDependsOnCollection: !!v.settlementDependsOnCollection,
        attachment: (v.attachment as VendorContract['attachment']) ?? undefined,
      })}
      columns={[
        { key: 'contractCode', header: 'Contract' },
        { key: 'vendor', header: 'Vendor', value: (c) => L.vendorName(c.vendorId) },
        { key: 'model', header: 'Model' },
        { key: 'terms', header: 'Terms', value: describeContract },
        { key: 'scope', header: 'Applies to', value: (c) => [c.vehicleId ? L.vehicleReg(c.vehicleId) : null, c.vehicleCategory, c.customerId ? L.customerName(c.customerId) : null].filter(Boolean).join(' · ') || 'All' },
        { key: 'period', header: 'Effective', value: (c) => c.effectiveFrom, cell: (c) => `${fmtDate(c.effectiveFrom)} – ${fmtDate(c.effectiveTo)}` },
        { key: 'paymentFrequency', header: 'Payment' },
        { key: 'status', header: 'Status', cell: (c) => <StatusBadge status={c.status} /> },
      ]}
      filters={[fieldFilter('vendorId', 'Vendor', L.options.vendors), fieldFilter('model', 'Model', COMMISSION_MODELS), fieldFilter('status', 'Status', ['Draft', 'Pending Approval', 'Active', 'Expired', 'Rejected'])]}
      stats={(rows) => [
        { label: 'Contracts', value: rows.length, icon: <FileSignature /> },
        { label: 'Active', value: rows.filter((r) => r.status === 'Active').length },
        { label: 'Pending approval', value: rows.filter((r) => r.status === 'Pending Approval').length, tone: 'amber' },
        { label: 'Expired', value: rows.filter((r) => r.status === 'Expired').length, tone: 'red' },
      ]}
      actions={[
        { label: 'Approve', icon: <Check />, permission: 'approve', show: (c) => c.status === 'Pending Approval' || c.status === 'Draft', onClick: (c) => decide(c, true) },
        { label: 'Reject', icon: <X />, permission: 'reject', danger: true, show: (c) => c.status === 'Pending Approval', onClick: (c) => decide(c, false) },
      ]}
      rows={db.vendorContracts}
      deleteGuard={(c, d) => (d.settlements.some((s) => s.contractId === c.id) ? 'Contract is referenced by settlements.' : null)}
      sheetSize="lg"
    />
  );
}
