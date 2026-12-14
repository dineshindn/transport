import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Ban, Banknote, Check, FileSpreadsheet, Pencil, Printer, ReceiptText, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useLookups } from '@/hooks/useLookups';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/common/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StatusBadge } from '@/components/common/StatusBadge';
import { DataTable } from '@/components/tables/DataTable';
import NotFound from '@/pages/NotFound';
import { invoiceCredited, invoiceOutstanding, invoicePaid, invoiceTotals } from '@/utils/calculations';
import { fmtDate, inr } from '@/utils/formatting';
import type { InvoiceLine } from '@/types';
import { useInvoiceActions } from './invoiceActions';

/** Simple Indian-numbering amount in words for the printable invoice. */
function inWords(n: number): string {
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x: number) => (x < 20 ? a[x] : `${b[Math.floor(x / 10)]}${x % 10 ? ` ${a[x % 10]}` : ''}`);
  const three = (x: number) => (x >= 100 ? `${a[Math.floor(x / 100)]} Hundred${x % 100 ? ` ${two(x % 100)}` : ''}` : two(x));
  n = Math.round(n);
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7), lakh = Math.floor((n % 1e7) / 1e5), thousand = Math.floor((n % 1e5) / 1e3), rest = n % 1e3;
  if (crore) parts.push(`${three(crore)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (thousand) parts.push(`${two(thousand)} Thousand`);
  if (rest) parts.push(three(rest));
  return parts.join(' ');
}

export default function InvoiceDetailPage() {
  const { id } = useParams();
  const { db, run } = useData();
  const L = useLookups();
  const { can } = usePermissions();
  const act = useInvoiceActions();
  const inv = db.invoices.find((i) => i.id === id);
  const [draft, setDraft] = useState<InvoiceLine[] | null>(null);
  if (!inv) return <NotFound />;
  const customer = L.customers[inv.customerId];
  const company = db.settings.company;
  const trips = db.trips.filter((t) => t.invoiceId === inv.id);
  const lines = draft ?? inv.lines;
  const totals = invoiceTotals(lines, inv.taxRate);

  const saveDraft = () => {
    if (!draft) return;
    run((tx) => tx.update('invoices', inv.id, { lines: draft, ...invoiceTotals(draft, inv.taxRate) }, 'Draft invoice edited'));
    setDraft(null);
    toast.success('Draft saved');
  };
  const setLine = (i: number, patch: Partial<InvoiceLine>) => setDraft(lines.map((l, j) => (j === i ? { ...l, ...patch, amount: Math.round((patch.qty ?? l.qty) * (patch.rate ?? l.rate)) } : l)));

  return (
    <div>
      <div className="no-print">
        <PageHeader
          title={<span className="flex items-center gap-2">{inv.invoiceNumber} <StatusBadge status={inv.status} /></span>}
          description={`${customer?.companyName} · ${fmtDate(inv.periodFrom)} – ${fmtDate(inv.periodTo)}`}
          icon={<FileSpreadsheet />}
          actions={<>
            <Button variant="outline" onClick={() => window.print()}><Printer /> Print / PDF</Button>
            {inv.status === 'Draft' && can('billing', 'edit') && !draft && <Button variant="outline" onClick={() => setDraft(inv.lines)}><Pencil /> Edit lines</Button>}
            {draft && <Button onClick={saveDraft}><Save /> Save draft</Button>}
            {inv.status === 'Draft' && !draft && can('billing', 'approve') && <Button onClick={() => act.approve(inv)}><Check /> Approve</Button>}
            {invoiceOutstanding(inv) > 0 && can('billing', 'edit') && <><Button variant="outline" onClick={() => act.credit(inv)}><ReceiptText /> Credit note</Button><Button onClick={() => act.pay(inv)}><Banknote /> Record receipt</Button></>}
            {(inv.status === 'Draft' || inv.status === 'Approved') && invoicePaid(inv) === 0 && can('billing', 'delete') && <Button variant="destructive" onClick={() => act.cancel(inv)}><Ban /> Cancel</Button>}
          </>}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardBody className="space-y-6 p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-2xl font-bold text-brand-700">{company.name}</p>
                <p className="text-xs text-gray-500">{company.legalName}</p>
                <p className="text-xs text-gray-500">{company.address}, {company.city}, {company.state}</p>
                <p className="text-xs text-gray-500">GSTIN {company.gst} · PAN {company.pan}</p>
              </div>
              <div className="text-right">
                <p className="text-xl font-semibold uppercase tracking-wide text-gray-700">{inv.status === 'Draft' ? 'Draft Invoice' : 'Tax Invoice'}</p>
                <p className="font-medium">{inv.invoiceNumber}</p>
                <p className="text-xs text-gray-500">Date {fmtDate(inv.invoiceDate)} · Due {fmtDate(inv.dueDate)}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 rounded-lg bg-gray-50 p-4 text-sm">
              <div><p className="text-xs uppercase text-gray-500">Bill to</p><p className="font-semibold">{customer?.companyName}</p><p className="text-gray-600">{customer?.billingAddress}</p><p className="text-gray-600">GSTIN {customer?.gst}</p></div>
              <div><p className="text-xs uppercase text-gray-500">Service period</p><p>{fmtDate(inv.periodFrom)} – {fmtDate(inv.periodTo)}</p><p className="mt-1 text-xs uppercase text-gray-500">Contract</p><p>{inv.contractId ? L.customerContracts[inv.contractId]?.contractNumber : '—'}</p></div>
            </div>
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500"><th className="py-2">#</th><th className="py-2">Description</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Rate</th><th className="py-2 text-right">Amount</th>{draft && <th />}</tr></thead>
              <tbody className="divide-y divide-gray-100">
                {lines.map((l, i) => (
                  <tr key={i}>
                    <td className="py-2 text-gray-500">{i + 1}</td>
                    <td className="py-2">{draft ? <Input value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} /> : l.description}</td>
                    <td className="py-2 text-right">{draft ? <Input className="w-20 text-right" type="number" value={l.qty} onChange={(e) => setLine(i, { qty: Number(e.target.value) })} /> : l.qty}</td>
                    <td className="py-2 text-right">{draft ? <Input className="w-24 text-right" type="number" value={l.rate} onChange={(e) => setLine(i, { rate: Number(e.target.value) })} /> : inr(l.rate, true)}</td>
                    <td className="py-2 text-right">{inr(l.amount)}</td>
                    {draft && <td className="pl-2"><Button size="iconSm" variant="ghost" onClick={() => setDraft(lines.filter((_, j) => j !== i))}><Trash2 /></Button></td>}
                  </tr>
                ))}
                {draft && <tr><td colSpan={6} className="py-2"><Button size="sm" variant="outline" onClick={() => setDraft([...lines, { description: 'Additional charge', category: 'Other', qty: 1, rate: 0, amount: 0 }])}>Add line</Button></td></tr>}
              </tbody>
            </table>
            <div className="ml-auto w-full max-w-xs space-y-1 text-sm">
              <div className="flex justify-between"><span>Subtotal</span><span>{inr(totals.subtotal)}</span></div>
              <div className="flex justify-between"><span>GST @ {inv.taxRate}%</span><span>{inr(totals.tax)}</span></div>
              <div className="flex justify-between border-t border-gray-300 pt-1 text-base font-bold"><span>Total</span><span>{inr(totals.total)}</span></div>
              {invoicePaid(inv) > 0 && <div className="flex justify-between text-gray-600"><span>Received</span><span>-{inr(invoicePaid(inv))}</span></div>}
              {invoiceCredited(inv) > 0 && <div className="flex justify-between text-gray-600"><span>Credit notes</span><span>-{inr(invoiceCredited(inv))}</span></div>}
              {inv.status !== 'Draft' && <div className="flex justify-between font-semibold"><span>Balance due</span><span>{inr(invoiceOutstanding(inv))}</span></div>}
            </div>
            <p className="text-xs text-gray-600">Amount in words: <b>Rupees {inWords(totals.total)} Only</b></p>
            {inv.notes && <p className="text-xs text-amber-700">{inv.notes}</p>}
            <p className="border-t border-gray-100 pt-3 text-xs text-gray-500">This is a system-generated demo invoice. Payment terms: {customer?.paymentTermsDays} days. Bank details as per contract.</p>
          </CardBody>
        </Card>
        <div className="no-print space-y-4">
          <Card>
            <CardHeader title="Receipts" />
            <CardBody>{inv.payments.length ? <ul className="divide-y divide-gray-100 text-sm">{inv.payments.map((p, i) => <li key={i} className="flex justify-between py-2"><span>{fmtDate(p.date)} · {p.mode}<br /><span className="text-xs text-gray-500">{p.reference}</span></span><b>{inr(p.amount)}</b></li>)}</ul> : <p className="text-sm text-gray-500">No receipts yet.</p>}</CardBody>
          </Card>
          <Card>
            <CardHeader title="Credit notes" />
            <CardBody>{inv.credits.length ? <ul className="divide-y divide-gray-100 text-sm">{inv.credits.map((c, i) => <li key={i} className="flex justify-between py-2"><span>{c.number} · {fmtDate(c.date)}<br /><span className="text-xs text-gray-500">{c.reason}</span></span><b>{inr(c.amount)}</b></li>)}</ul> : <p className="text-sm text-gray-500">None.</p>}</CardBody>
          </Card>
        </div>
      </div>
      <div className="no-print mt-5">
        <h3 className="mb-2 text-sm font-semibold text-gray-700">Trips on this invoice ({trips.length})</h3>
        <DataTable data={trips} exportName={`${inv.invoiceNumber}-trips`} columns={[
          { key: 'tripCode', header: 'Trip' }, { key: 'date', header: 'Date', cell: (t) => fmtDate(t.date) }, { key: 'billingCategory', header: 'Category' },
          { key: 'vehicle', header: 'Vehicle', value: (t) => L.vehicleReg(t.vehicleId) }, { key: 'route', header: 'Route', value: (t) => `${t.pickup} → ${t.drop}` },
          { key: 'startTime', header: 'Start' }, { key: 'distanceKm', header: 'Km', align: 'right' }, { key: 'customerRate', header: 'Trip value', align: 'right', cell: (t) => inr(t.customerRate) },
        ]} />
      </div>
    </div>
  );
}
