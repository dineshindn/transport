import { Link, useParams } from 'react-router-dom';
import { Banknote, Check, Printer, Scale, ShieldCheck } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/common/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { DataTable } from '@/components/tables/DataTable';
import { ActivityTimeline } from '@/components/common/ActivityTimeline';
import NotFound from '@/pages/NotFound';
import { computeVendorCommission, settlementOutstanding, settlementPaid } from '@/utils/calculations';
import { fmtDate, fmtMonth, inr, maskAccount } from '@/utils/formatting';
import { sumBy } from '@/utils/id';
import { useSettlementActions } from './SettlementsPage';
import { describeContract } from './VendorContractsPage';

export default function SettlementDetailPage() {
  const { id } = useParams();
  const { db } = useData();
  const { scope, role } = useScope();
  const { can } = usePermissions();
  const L = useLookups();
  const { move, pay } = useSettlementActions();
  const s = (role === 'superadmin' ? db.settlements : scope('settlements', db.settlements)).find((x) => x.id === id);
  if (!s) return <NotFound />;
  const vendor = L.vendors[s.vendorId];
  const contract = L.contracts[s.contractId];
  const trips = db.trips.filter((t) => s.tripIds.includes(t.id));
  const lines = contract ? computeVendorCommission(contract, trips).lines : [];
  const company = db.settings.company;
  const isAdmin = role === 'superadmin';

  return (
    <div>
      <div className="no-print">
        <PageHeader
          title={<span className="flex items-center gap-2">Settlement {s.settlementCode} <StatusBadge status={s.status} /></span>}
          description={`${vendor?.name} · ${fmtMonth(s.month)}`}
          icon={<Scale />}
          actions={<>
            <Button variant="outline" onClick={() => window.print()}><Printer /> Print statement</Button>
            {isAdmin && s.status === 'Settlement Draft' && can('settlements', 'edit') && <Button onClick={() => move(s, 'Under Review')}><Check /> Submit for review</Button>}
            {isAdmin && s.status === 'Under Review' && can('settlements', 'approve') && <Button onClick={() => move(s, 'Approved')}><Check /> Approve</Button>}
            {isAdmin && (s.status === 'Approved' || s.status === 'Awaiting Customer Payment') && can('settlements', 'approve') && <Button onClick={() => move(s, 'Ready for Payment', { financeVerified: true })}><ShieldCheck /> Finance verify</Button>}
            {isAdmin && (s.status === 'Ready for Payment' || s.status === 'Partially Paid') && settlementOutstanding(s) > 0 && can('settlements', 'approve') && <Button onClick={() => pay(s)}><Banknote /> Record payment</Button>}
          </>}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2 print:shadow-none">
          <CardBody className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-100 pb-4">
              <div>
                <p className="text-lg font-bold text-brand-700">{company.name}</p>
                <p className="text-xs text-gray-500">{company.address}</p>
                <p className="text-xs text-gray-500">GSTIN {company.gst}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold uppercase tracking-wide text-gray-500">Vendor Settlement Statement</p>
                <p className="font-semibold">{s.settlementCode}</p>
                <p className="text-xs text-gray-500">Period {fmtDate(s.periodFrom)} – {fmtDate(s.periodTo)}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><p className="text-xs uppercase text-gray-500">Vendor</p><p className="font-medium">{vendor?.businessName}</p><p className="text-gray-600">{vendor?.address}, {vendor?.city}</p><p className="text-gray-600">PAN {vendor?.pan} · GST {vendor?.gst || '—'}</p></div>
              <div><p className="text-xs uppercase text-gray-500">Bank</p><p>{vendor?.bankName}</p><p className="text-gray-600">{vendor?.accountHolder} · {maskAccount(vendor?.accountNumber ?? '')} · {vendor?.ifsc}</p><p className="mt-1 text-xs text-gray-500">Contract {contract?.contractCode}: {contract ? describeContract(contract) : '—'}</p></div>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs text-gray-500">Trips assigned</p><p className="text-xl font-semibold">{s.assignedTrips}</p></div>
              <div className="rounded-lg bg-brand-50 p-3"><p className="text-xs text-gray-500">Accepted (payable)</p><p className="text-xl font-semibold text-brand-700">{s.acceptedTrips}</p></div>
              <div className="rounded-lg bg-red-50 p-3"><p className="text-xs text-gray-500">Rejected</p><p className="text-xl font-semibold text-red-600">{s.rejectedTrips}</p></div>
            </div>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-gray-100">
                {(lines.length ? lines : [{ label: s.calcNote, amount: s.gross }]).map((l, i) => <tr key={i}><td className="py-2">{l.label}</td><td className="py-2 text-right">{inr(l.amount)}</td></tr>)}
                <tr className="font-semibold"><td className="py-2">Gross commission</td><td className="py-2 text-right">{inr(s.gross)}</td></tr>
                {s.adjustments.map((a, i) => <tr key={`a${i}`}><td className="py-2 text-gray-600">{a.label}</td><td className={`py-2 text-right ${a.amount < 0 ? 'text-red-600' : ''}`}>{inr(a.amount)}</td></tr>)}
                <tr className="border-t-2 border-gray-300 text-base font-bold"><td className="py-3">Net payable</td><td className="py-3 text-right">{inr(s.net)}</td></tr>
                <tr><td className="py-1 text-gray-600">Paid to date</td><td className="py-1 text-right">{inr(settlementPaid(s))}</td></tr>
                <tr className="font-semibold"><td className="py-1">Outstanding</td><td className="py-1 text-right">{inr(settlementOutstanding(s))}</td></tr>
              </tbody>
            </table>
            <p className="text-xs text-gray-500">{s.calcNote}. Only approved adjustments are applied. This statement is independent of customer invoicing and driver payroll.</p>
          </CardBody>
        </Card>
        <div className="no-print space-y-4">
          <Card>
            <CardHeader title="Payments" description={`${s.payments.length} payment(s) · finance ${s.financeVerified ? 'verified' : 'not verified'}`} />
            <CardBody>
              {s.payments.length === 0 ? <p className="text-sm text-gray-500">No payments yet.</p> : (
                <ul className="divide-y divide-gray-100 text-sm">
                  {s.payments.map((p, i) => <li key={i} className="flex justify-between py-2"><span>{fmtDate(p.date)} · {p.mode}<br /><span className="text-xs text-gray-500">{p.reference}</span></span><b>{inr(p.amount)}</b></li>)}
                </ul>
              )}
            </CardBody>
          </Card>
          <Card><CardHeader title="History" /><CardBody><ActivityTimeline items={s.history.map((h) => ({ date: h.date, title: h.action, by: h.by }))} /></CardBody></Card>
        </div>
      </div>

      <div className="mt-5 no-print">
        <h3 className="mb-2 text-sm font-semibold text-gray-700">Accepted trips ({trips.length}) · {inr(sumBy(trips, (t) => t.vendorRate))} at trip vendor rates</h3>
        <DataTable data={trips} exportName={`${s.settlementCode}-trips`} columns={[
          { key: 'tripCode', header: 'Trip', cell: (t) => <Link className="text-brand-700 hover:underline" to={`/trips?q=${t.tripCode}`}>{t.tripCode}</Link> },
          { key: 'date', header: 'Date', cell: (t) => fmtDate(t.date) }, { key: 'vehicle', header: 'Vehicle', value: (t) => L.vehicleReg(t.vehicleId) }, { key: 'driver', header: 'Driver', value: (t) => L.driverName(t.driverId) },
          { key: 'customer', header: 'Customer', value: (t) => L.customerName(t.customerId) }, { key: 'distanceKm', header: 'Km', align: 'right' }, { key: 'vendorRate', header: 'Vendor rate', align: 'right', cell: (t) => inr(t.vendorRate) },
        ]} />
      </div>
    </div>
  );
}
