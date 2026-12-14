import { FileText, CalendarClock } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useLookups } from '@/hooks/useLookups';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { PageHeader } from '@/components/common/PageHeader';
import { Tabs } from '@/components/ui/tabs';
import { Notice } from '@/components/common/Notice';
import { useDialogs } from '@/components/common/DialogsProvider';
import { BILLING_CATEGORIES, type CustomerContract, type RateCard } from '@/types';
import { fmtDate, inr } from '@/utils/formatting';
import { iso } from '@/utils/dates';

export default function CustomerContractsPage() {
  const { db, run } = useData();
  const L = useLookups();
  const { prompt } = useDialogs();

  /** Effective-dated rate revision: closes the current card the day before and opens a new one. */
  const revise = async (r: RateCard) => {
    const v = await prompt({
      title: `Revise ${r.category} rate – ${L.customerName(r.customerId)}`,
      description: 'Trips before the effective date keep the old rate; trips on/after it use the new rate (mid-month changes are split on the invoice).',
      fields: [
        { name: 'effectiveFrom', label: 'New rate effective from', type: 'date', required: true },
        { name: 'baseRate', label: 'Base rate (₹/trip)', type: 'number', required: true, min: 0 },
        { name: 'extraKmRate', label: 'Extra km rate', type: 'number', min: 0, step: 0.5 },
        { name: 'extraHourRate', label: 'Extra hour rate', type: 'number', min: 0 },
        { name: 'nightCharge', label: 'Night charge', type: 'number', min: 0 },
      ],
      defaults: { baseRate: r.baseRate, extraKmRate: r.extraKmRate, extraHourRate: r.extraHourRate, nightCharge: r.nightCharge },
      submitLabel: 'Create revision',
    });
    if (!v) return;
    const eff = String(v.effectiveFrom);
    if (eff <= r.effectiveFrom) { toast.error('Effective date must be after the current rate start date.'); return; }
    const prevDay = new Date(eff); prevDay.setDate(prevDay.getDate() - 1);
    run((tx) => {
      tx.update('rateCards', r.id, { effectiveTo: iso(prevDay) }, 'Rate card closed for revision');
      tx.create('rateCards', { customerId: r.customerId, contractId: r.contractId, category: r.category, includedKm: r.includedKm, customPricing: r.customPricing, status: 'Active', effectiveFrom: eff, effectiveTo: r.effectiveTo, baseRate: Number(v.baseRate), extraKmRate: Number(v.extraKmRate) || 0, extraHourRate: Number(v.extraHourRate) || 0, nightCharge: Number(v.nightCharge) || 0 }, 'Rate revision created');
    });
    toast.success('Rate revision created');
  };

  const contracts = (
    <EntityPage
      collection="customerContracts"
      module="customers"
      title="Customer Contracts"
      singular="Contract"
      hideHeader
      code={{ field: 'contractNumber', key: 'customerContract', pad: 3 }}
      defaults={{ status: 'Active', gstRate: 5, paymentTermsDays: 30 }}
      fields={() => [
        { name: 'customerId', label: 'Customer', type: 'select', required: true, options: L.options.customers },
        { name: 'serviceType', label: 'Service type', type: 'select', required: true, options: ['Employee Transport', 'Corporate Car Rental', 'Airport Transfers', 'Outstation', 'Event Transport'] },
        { name: 'startDate', label: 'Start date', type: 'date', required: true },
        { name: 'endDate', label: 'End date', type: 'date', required: true },
        { name: 'vehicleCategories', label: 'Vehicle categories covered', placeholder: '4S, 6S, 12S', span: 2 },
        { name: 'nightCharge', label: 'Night charge (₹)', type: 'number', min: 0 },
        { name: 'waitingChargePerHour', label: 'Waiting charge / hour (₹)', type: 'number', min: 0 },
        { name: 'paymentTermsDays', label: 'Payment terms (days)', type: 'number', min: 0 },
        { name: 'gstRate', label: 'GST rate (%)', type: 'select', options: ['0', '5', '12', '18'] },
        { name: 'additionalCharges', label: 'Additional charges / notes', type: 'textarea', span: 2 },
        { name: 'status', label: 'Status', type: 'select', options: ['Draft', 'Active', 'Expired'] },
        { name: 'attachment', label: 'Contract document', type: 'file', span: 2 },
      ]}
      toForm={(c) => ({ ...c, gstRate: String(c.gstRate) })}
      fromForm={(v) => ({
        customerId: String(v.customerId), serviceType: String(v.serviceType), startDate: String(v.startDate), endDate: String(v.endDate), vehicleCategories: String(v.vehicleCategories ?? ''),
        nightCharge: Number(v.nightCharge) || 0, waitingChargePerHour: Number(v.waitingChargePerHour) || 0, paymentTermsDays: Number(v.paymentTermsDays) || 0, gstRate: Number(v.gstRate) || 0,
        additionalCharges: String(v.additionalCharges ?? ''), status: v.status as CustomerContract['status'], attachment: (v.attachment as CustomerContract['attachment']) ?? undefined,
      })}
      columns={[
        { key: 'contractNumber', header: 'Contract' },
        { key: 'customer', header: 'Customer', value: (c) => L.customerName(c.customerId) },
        { key: 'serviceType', header: 'Service' },
        { key: 'period', header: 'Period', value: (c) => c.startDate, cell: (c) => `${fmtDate(c.startDate)} – ${fmtDate(c.endDate)}` },
        { key: 'vehicleCategories', header: 'Categories' },
        { key: 'gstRate', header: 'GST', align: 'right', cell: (c) => `${c.gstRate}%` },
        { key: 'paymentTermsDays', header: 'Terms', align: 'right', cell: (c) => `${c.paymentTermsDays}d` },
        { key: 'doc', header: 'Document', value: (c) => c.attachment?.name ?? '—' },
        { key: 'status', header: 'Status', cell: (c) => <StatusBadge status={c.status} /> },
      ]}
      filters={[fieldFilter('customerId', 'Customer', L.options.customers), fieldFilter('status', 'Status', ['Draft', 'Active', 'Expired'])]}
      rows={db.customerContracts}
    />
  );

  const rateCards = (
    <EntityPage
      collection="rateCards"
      module="customers"
      title="Rate Cards"
      singular="Rate card"
      hideHeader
      beforeTable={<Notice className="mb-4">Rates are effective-dated. Use <b>Revise rate</b> to change a rate from a given date – invoices automatically split trips before/after the change.</Notice>}
      defaults={{ status: 'Active', includedKm: 40 }}
      fields={() => [
        { name: 'customerId', label: 'Customer', type: 'select', required: true, options: L.options.customers },
        { name: 'contractId', label: 'Contract', type: 'select', required: true, options: db.customerContracts.map((c) => ({ value: c.id, label: `${c.contractNumber} – ${L.customerName(c.customerId)}` })) },
        { name: 'category', label: 'Vehicle / billing category', type: 'select', required: true, options: BILLING_CATEGORIES },
        { name: 'baseRate', label: 'Base rate per trip (₹)', type: 'number', required: true, min: 0 },
        { name: 'includedKm', label: 'Included km per trip', type: 'number', min: 0 },
        { name: 'extraKmRate', label: 'Extra km rate (₹)', type: 'number', min: 0, step: 0.5 },
        { name: 'extraHourRate', label: 'Extra hour rate (₹)', type: 'number', min: 0 },
        { name: 'nightCharge', label: 'Night charge (₹)', type: 'number', min: 0 },
        { name: 'effectiveFrom', label: 'Effective from', type: 'date', required: true },
        { name: 'effectiveTo', label: 'Effective to (blank = open)', type: 'date' },
        { name: 'customPricing', label: 'Custom pricing notes', type: 'textarea', span: 2 },
        { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] },
      ]}
      toForm={(r) => ({ ...r, effectiveTo: r.effectiveTo ?? '' })}
      fromForm={(v) => ({
        customerId: String(v.customerId), contractId: String(v.contractId), category: v.category as RateCard['category'], baseRate: Number(v.baseRate), includedKm: Number(v.includedKm) || 0,
        extraKmRate: Number(v.extraKmRate) || 0, extraHourRate: Number(v.extraHourRate) || 0, nightCharge: Number(v.nightCharge) || 0, effectiveFrom: String(v.effectiveFrom),
        effectiveTo: v.effectiveTo ? String(v.effectiveTo) : null, customPricing: String(v.customPricing ?? ''), status: v.status as RateCard['status'],
      })}
      columns={[
        { key: 'customer', header: 'Customer', value: (r) => L.customerName(r.customerId) },
        { key: 'category', header: 'Category' },
        { key: 'baseRate', header: 'Base', align: 'right', cell: (r) => inr(r.baseRate) },
        { key: 'includedKm', header: 'Incl. km', align: 'right' },
        { key: 'extraKmRate', header: 'Extra km', align: 'right', cell: (r) => inr(r.extraKmRate, true) },
        { key: 'extraHourRate', header: 'Extra hr', align: 'right', cell: (r) => inr(r.extraHourRate) },
        { key: 'nightCharge', header: 'Night', align: 'right', cell: (r) => inr(r.nightCharge) },
        { key: 'effectiveFrom', header: 'Effective', cell: (r) => `${fmtDate(r.effectiveFrom)} – ${r.effectiveTo ? fmtDate(r.effectiveTo) : 'open'}` },
        { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
      ]}
      filters={[fieldFilter('customerId', 'Customer', L.options.customers), fieldFilter('category', 'Category', BILLING_CATEGORIES), fieldFilter('status', 'Status', ['Active', 'Inactive'])]}
      actions={[{ label: 'Revise rate (effective date)', icon: <CalendarClock />, permission: 'edit', show: (r) => r.status === 'Active' && !r.effectiveTo, onClick: revise }]}
      rows={db.rateCards}
      initialSort={{ key: 'customer' }}
      pageSize={15}
    />
  );

  return (
    <div>
      <PageHeader title="Contracts & Rate Cards" description="Customer contracts, effective-dated rate cards for 4S–18S, premium and luxury categories, night, extra hour and extra km charges." icon={<FileText />} />
      <Tabs tabs={[{ key: 'rc', label: 'Rate cards', content: rateCards }, { key: 'c', label: 'Contracts', content: contracts }]} />
    </div>
  );
}
