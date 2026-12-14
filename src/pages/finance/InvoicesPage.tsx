import { useNavigate } from 'react-router-dom';
import { Ban, Banknote, Check, Eye, FilePlus2, FileSpreadsheet, ReceiptText } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useLookups } from '@/hooks/useLookups';
import { usePermissions } from '@/hooks/usePermissions';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { useDialogs } from '@/components/common/DialogsProvider';
import { Button } from '@/components/ui/button';
import { BarChartBox, ChartCard } from '@/components/charts/Charts';
import { generateInvoice } from '@/services/mock/workflows';
import { AGEING_BUCKETS, ageingBucket, invoiceOutstanding, invoicePaid } from '@/utils/calculations';
import { fmtDate, inr } from '@/utils/formatting';
import { monthRange, shiftMonth, currentMonth } from '@/utils/dates';
import { sumBy } from '@/utils/id';
import { useInvoiceActions } from './invoiceActions';

export default function InvoicesPage() {
  const { db, run } = useData();
  const L = useLookups();
  const { can } = usePermissions();
  const nav = useNavigate();
  const { prompt } = useDialogs();
  const act = useInvoiceActions();
  const ageing = AGEING_BUCKETS.map((b) => ({ bucket: b, amount: sumBy(db.invoices.filter((i) => ageingBucket(i) === b), invoiceOutstanding) }));

  const generate = async () => {
    const last = monthRange(shiftMonth(currentMonth(), -1));
    const r = await prompt({
      title: 'Generate invoice from trips', description: 'Completed, un-invoiced trips in the period are priced with the rate card effective on each trip date.',
      fields: [{ name: 'customerId', label: 'Customer', type: 'select', required: true, options: L.options.customers }, { name: 'from', label: 'Period from', type: 'date', required: true }, { name: 'to', label: 'Period to', type: 'date', required: true }],
      defaults: { from: last.from, to: last.to }, submitLabel: 'Generate draft',
    });
    if (!r) return;
    try {
      let id = '', missing = 0;
      run((tx) => { const g = generateInvoice(tx, String(r.customerId), String(r.from), String(r.to)); id = g.invoice.id; missing = g.missing; });
      toast.success(missing ? `Draft generated – ${missing} trip(s) skipped (no rate card)` : 'Draft invoice generated');
      nav(`/invoices/${id}`);
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <EntityPage
      collection="invoices"
      module="billing"
      title="Customer Billing & Invoices"
      singular="Invoice"
      icon={<FileSpreadsheet />}
      description="Generate invoices from completed trips, approve, record receipts and credit notes, and track ageing."
      headerActions={can('billing', 'create') && <Button onClick={generate}><FilePlus2 /> Generate invoice</Button>}
      beforeTable={<div className="mb-4"><ChartCard title="Receivables ageing" height={180}><BarChartBox data={ageing} x="bucket" currency series={[{ key: 'amount', label: 'Outstanding' }]} /></ChartCard></div>}
      onRowClick={(i) => nav(`/invoices/${i.id}`)}
      initialSort={{ key: 'invoiceDate', desc: true }}
      columns={[
        { key: 'invoiceNumber', header: 'Invoice' },
        { key: 'customer', header: 'Customer', value: (i) => L.customerName(i.customerId) },
        { key: 'invoiceDate', header: 'Date', cell: (i) => fmtDate(i.invoiceDate) },
        { key: 'period', header: 'Period', value: (i) => `${fmtDate(i.periodFrom)} – ${fmtDate(i.periodTo)}` },
        { key: 'total', header: 'Total', align: 'right', cell: (i) => inr(i.total) },
        { key: 'paid', header: 'Received', align: 'right', value: invoicePaid, cell: (i) => inr(invoicePaid(i)) },
        { key: 'outstanding', header: 'Outstanding', align: 'right', value: invoiceOutstanding, cell: (i) => <b>{inr(invoiceOutstanding(i))}</b> },
        { key: 'dueDate', header: 'Due', cell: (i) => fmtDate(i.dueDate) },
        { key: 'ageing', header: 'Ageing', value: ageingBucket, cell: (i) => <StatusBadge status={ageingBucket(i)} /> },
        { key: 'status', header: 'Status', cell: (i) => <StatusBadge status={i.status} /> },
      ]}
      dateFilter={{ value: (i) => i.invoiceDate }}
      filters={[fieldFilter('customerId', 'Customer', L.options.customers), fieldFilter('status', 'Status', ['Draft', 'Approved', 'Partially Paid', 'Paid', 'Cancelled']), fieldFilter('ageing', 'Ageing', ['Settled', ...AGEING_BUCKETS], ageingBucket)]}
      stats={(rows) => [
        { label: 'Invoiced (excl. cancelled)', value: inr(sumBy(rows.filter((i) => i.status !== 'Cancelled' && i.status !== 'Draft'), (i) => i.total)), icon: <ReceiptText /> },
        { label: 'Received', value: inr(sumBy(rows, invoicePaid)), tone: 'sky' },
        { label: 'Outstanding', value: inr(sumBy(rows, invoiceOutstanding)), tone: 'amber' },
        { label: 'Overdue', value: inr(sumBy(rows.filter((i) => !['Not Due', 'Settled'].includes(ageingBucket(i))), invoiceOutstanding)), tone: 'red' },
        { label: 'Drafts', value: rows.filter((i) => i.status === 'Draft').length, tone: 'violet' },
      ]}
      actions={[
        { label: 'Open invoice', icon: <Eye />, onClick: (i) => nav(`/invoices/${i.id}`) },
        { label: 'Approve', icon: <Check />, permission: 'approve', show: (i) => i.status === 'Draft', onClick: act.approve },
        { label: 'Record receipt', icon: <Banknote />, permission: 'edit', show: (i) => invoiceOutstanding(i) > 0, onClick: act.pay },
        { label: 'Credit note', icon: <ReceiptText />, permission: 'edit', show: (i) => invoiceOutstanding(i) > 0, onClick: act.credit },
        { label: 'Cancel invoice', icon: <Ban />, permission: 'delete', danger: true, show: (i) => (i.status === 'Draft' || i.status === 'Approved') && invoicePaid(i) === 0, onClick: act.cancel },
      ]}
      allowDelete={() => false}
    />
  );
}
