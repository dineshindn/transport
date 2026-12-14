import { Building2, Eye } from 'lucide-react';
import { useState } from 'react';
import { useData } from '@/contexts/DataContext';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { Sheet } from '@/components/ui/dialog';
import { DetailGrid } from '@/components/common/DetailGrid';
import { DataTable } from '@/components/tables/DataTable';
import { invoiceOutstanding } from '@/utils/calculations';
import { fmtDate, inr } from '@/utils/formatting';
import { sumBy } from '@/utils/id';
import type { Customer } from '@/types';

export default function CustomersPage() {
  const { db } = useData();
  const [view, setView] = useState<Customer | null>(null);
  const outstanding = (c: Customer) => sumBy(db.invoices.filter((i) => i.customerId === c.id), invoiceOutstanding);

  return (
    <>
      <EntityPage
        collection="customers"
        module="customers"
        title="Customer Management"
        singular="Customer"
        icon={<Building2 />}
        description="Corporate customers with billing details, payment terms and contract period."
        code={{ field: 'customerCode', key: 'customer', pad: 3 }}
        defaults={{ status: 'Active', paymentTermsDays: 30 }}
        fields={() => [
          { name: 'companyName', label: 'Company name', required: true },
          { name: 'contactPerson', label: 'Contact person', required: true },
          { name: 'email', label: 'Email', type: 'email', required: true },
          { name: 'phone', label: 'Phone', type: 'tel', required: true },
          { name: 'gst', label: 'GSTIN', pattern: { regex: /^$|^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/i, message: 'Invalid GSTIN format' } },
          { name: 'paymentTermsDays', label: 'Payment terms (days)', type: 'number', required: true, min: 0, max: 180 },
          { name: 'address', label: 'Address', type: 'textarea', span: 2 },
          { name: 'billingAddress', label: 'Billing address', type: 'textarea', span: 2 },
          { name: 'contractStart', label: 'Contract start', type: 'date', required: true },
          { name: 'contractEnd', label: 'Contract end', type: 'date', required: true },
          { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] },
        ]}
        toForm={(c) => ({ ...c })}
        fromForm={(v) => ({
          companyName: String(v.companyName), contactPerson: String(v.contactPerson), email: String(v.email), phone: String(v.phone), gst: String(v.gst ?? '').toUpperCase(),
          paymentTermsDays: Number(v.paymentTermsDays), address: String(v.address ?? ''), billingAddress: String(v.billingAddress ?? ''), contractStart: String(v.contractStart), contractEnd: String(v.contractEnd), status: v.status as Customer['status'],
        })}
        onRowClick={setView}
        columns={[
          { key: 'companyName', header: 'Customer', cell: (c) => <div><p className="font-medium text-gray-900">{c.companyName}</p><p className="text-xs text-gray-500">{c.customerCode}</p></div> },
          { key: 'contactPerson', header: 'Contact', cell: (c) => <div><p>{c.contactPerson}</p><p className="text-xs text-gray-500">{c.phone}</p></div> },
          { key: 'gst', header: 'GSTIN' },
          { key: 'paymentTermsDays', header: 'Terms', align: 'right', cell: (c) => `${c.paymentTermsDays} days` },
          { key: 'contract', header: 'Contract', value: (c) => c.contractEnd, cell: (c) => `${fmtDate(c.contractStart)} – ${fmtDate(c.contractEnd)}` },
          { key: 'trips', header: 'Trips', align: 'right', value: (c) => db.trips.filter((t) => t.customerId === c.id).length },
          { key: 'outstanding', header: 'Outstanding', align: 'right', value: outstanding, cell: (c) => inr(outstanding(c)) },
          { key: 'status', header: 'Status', cell: (c) => <StatusBadge status={c.status} /> },
        ]}
        filters={[fieldFilter('status', 'Status', ['Active', 'Inactive'])]}
        stats={(rows) => [
          { label: 'Customers', value: rows.length, icon: <Building2 /> },
          { label: 'Active', value: rows.filter((r) => r.status === 'Active').length },
          { label: 'Total outstanding', value: inr(sumBy(rows, outstanding)), tone: 'amber' },
        ]}
        actions={[{ label: 'View summary', icon: <Eye />, onClick: setView }]}
        deleteGuard={(c, d) => (d.trips.some((t) => t.customerId === c.id) ? 'Customer has trips – mark Inactive instead.' : null)}
      />
      <Sheet open={!!view} onOpenChange={(o) => !o && setView(null)} title={view?.companyName ?? ''} size="lg">
        {view && (
          <div className="space-y-5">
            <DetailGrid cols={2} items={[
              { label: 'Contact', value: `${view.contactPerson} · ${view.phone}` }, { label: 'Email', value: view.email }, { label: 'GSTIN', value: view.gst },
              { label: 'Payment terms', value: `${view.paymentTermsDays} days` }, { label: 'Billing address', value: view.billingAddress, span: true },
            ]} />
            <div>
              <h4 className="mb-2 text-sm font-semibold">Rate cards</h4>
              <DataTable compact data={db.rateCards.filter((r) => r.customerId === view.id)} pageSize={8} columns={[
                { key: 'category', header: 'Category' }, { key: 'baseRate', header: 'Base', align: 'right', cell: (r) => inr(r.baseRate) },
                { key: 'effectiveFrom', header: 'Effective', cell: (r) => `${fmtDate(r.effectiveFrom)} – ${r.effectiveTo ? fmtDate(r.effectiveTo) : 'open'}` },
              ]} />
            </div>
            <div>
              <h4 className="mb-2 text-sm font-semibold">Invoices</h4>
              <DataTable compact data={db.invoices.filter((i) => i.customerId === view.id)} pageSize={8} columns={[
                { key: 'invoiceNumber', header: 'Invoice' }, { key: 'invoiceDate', header: 'Date', cell: (i) => fmtDate(i.invoiceDate) }, { key: 'total', header: 'Total', align: 'right', cell: (i) => inr(i.total) },
                { key: 'status', header: 'Status', cell: (i) => <StatusBadge status={i.status} /> },
              ]} />
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}
