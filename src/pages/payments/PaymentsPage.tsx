import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, Banknote, CalendarClock, CreditCard, HandCoins, Hourglass, Landmark, Receipt, Scale, Wallet } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Notice } from '@/components/common/Notice';
import { DataTable, fieldFilter } from '@/components/tables/DataTable';
import { ChartCard, BarChartBox } from '@/components/charts/Charts';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { DetailGrid } from '@/components/common/DetailGrid';
import { advanceBalance, settlementOutstanding, settlementPaid } from '@/utils/calculations';
import { currentMonth, lastMonths } from '@/utils/dates';
import { fmtDate, fmtMonth, inr, inrCompact } from '@/utils/formatting';
import { sumBy } from '@/utils/id';
import type { DB } from '@/types';

export type PaymentKind = 'Salary' | 'Vendor settlement' | 'Reimbursement' | 'Advance' | 'Advance recovery';

export interface PaymentRow {
  id: string;
  date: string;
  kind: PaymentKind;
  party: string;
  partyType: 'Driver' | 'Employee' | 'Vendor';
  partyId: string;
  description: string;
  reference: string;
  mode: string;
  amount: number;
  /** money to the party (+) or recovered from the party (−) */
  direction: 'Paid' | 'Recovered';
  link: string;
}

const KIND_TONE: Record<PaymentKind, 'green' | 'blue' | 'violet' | 'amber' | 'red'> = { Salary: 'green', 'Vendor settlement': 'blue', Reimbursement: 'violet', Advance: 'amber', 'Advance recovery': 'red' };

/** Every completed payout recorded in the system, normalised to one ledger. */
export function paymentLedger(db: DB, name: { driver: (id: string) => string; vendor: (id: string) => string; person: (t: 'driver' | 'employee', id: string) => string }): PaymentRow[] {
  const rows: PaymentRow[] = [];
  for (const p of db.payslips.filter((x) => x.paymentStatus === 'Paid')) {
    rows.push({ id: `ps-${p.id}`, date: p.paidOn ?? `${p.month}-28`, kind: 'Salary', party: name.person(p.personType, p.personId), partyType: p.personType === 'driver' ? 'Driver' : 'Employee', partyId: p.personId, description: `Salary ${fmtMonth(p.month)}`, reference: p.reference ?? '', mode: 'Bank transfer', amount: p.net, direction: 'Paid', link: `/payroll/payslip/${p.id}` });
  }
  for (const s of db.settlements) {
    s.payments.forEach((pay, i) => rows.push({ id: `sp-${s.id}-${i}`, date: pay.date, kind: 'Vendor settlement', party: name.vendor(s.vendorId), partyType: 'Vendor', partyId: s.vendorId, description: `${s.settlementCode} · ${fmtMonth(s.month)}`, reference: pay.reference, mode: pay.mode, amount: pay.amount, direction: 'Paid', link: `/settlements/${s.id}` }));
  }
  for (const e of db.expenses.filter((x) => x.reimbursementStatus === 'Paid')) {
    rows.push({ id: `ex-${e.id}`, date: e.reimbursedOn ?? e.date, kind: 'Reimbursement', party: e.driverId ? name.driver(e.driverId) : e.vendorId ? name.vendor(e.vendorId) : 'Company', partyType: e.driverId ? 'Driver' : 'Vendor', partyId: e.driverId ?? e.vendorId ?? '', description: `${e.expenseCode} · ${e.category}`, reference: e.reference, mode: 'Bank / UPI', amount: e.amount, direction: 'Paid', link: '/expenses' });
  }
  for (const a of db.advances.filter((x) => x.disbursementDate)) {
    rows.push({ id: `ad-${a.id}`, date: a.disbursementDate, kind: 'Advance', party: name.driver(a.driverId), partyType: 'Driver', partyId: a.driverId, description: `${a.advanceCode} · ${a.reason}`, reference: a.advanceCode, mode: 'Bank transfer', amount: a.approvedAmount, direction: 'Paid', link: '/advances' });
    a.recoveries.forEach((r, i) => rows.push({ id: `ar-${a.id}-${i}`, date: r.date, kind: 'Advance recovery', party: name.driver(a.driverId), partyType: 'Driver', partyId: a.driverId, description: `${a.advanceCode} · ${r.type} recovery${r.month ? ` (${fmtMonth(r.month)})` : ''}`, reference: r.reference, mode: r.type === 'Payroll' ? 'Salary deduction' : 'Repayment', amount: r.amount, direction: 'Recovered', link: '/advances' }));
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

const mask = (acct?: string) => (acct ? `XXXX ${acct.slice(-4)}` : '—');

export default function PaymentsPage() {
  const { db } = useData();
  const { role, driverId, vendorId } = useScope();
  const L = useLookups();
  const all = useMemo(() => paymentLedger(db, { driver: L.driverName, vendor: L.vendorName, person: L.personName }), [db, L]);
  const months = lastMonths(6);
  const M0 = currentMonth();

  const ledgerTable = (rows: PaymentRow[], party = true) => (
    <DataTable
      data={rows}
      exportName="payments"
      printable
      initialSort={{ key: 'date', desc: true }}
      dateFilter={{ value: (r) => r.date }}
      filters={[fieldFilter('kind', 'Type', [...new Set(rows.map((r) => r.kind))]), ...(party && role === 'superadmin' ? [fieldFilter('partyType', 'Party', ['Driver', 'Employee', 'Vendor'])] : [])]}
      columns={[
        { key: 'date', header: 'Date', cell: (r) => fmtDate(r.date) },
        { key: 'kind', header: 'Type', cell: (r) => <Badge tone={KIND_TONE[r.kind]}>{r.kind}</Badge> },
        ...(party ? [{ key: 'party', header: 'Paid to' }] : []),
        { key: 'description', header: 'Description', cell: (r) => <Link to={r.link} className="text-brand-700 hover:underline">{r.description}</Link> },
        { key: 'mode', header: 'Mode' },
        { key: 'reference', header: 'Reference' },
        { key: 'amount', header: 'Amount', align: 'right', value: (r) => (r.direction === 'Paid' ? r.amount : -r.amount), cell: (r) => <b className={r.direction === 'Paid' ? 'text-brand-700' : 'text-red-600'}>{r.direction === 'Paid' ? '+' : '−'}{inr(r.amount)}</b> },
      ]}
    />
  );

  if (role === 'driver') {
    const me = db.drivers.find((d) => d.id === driverId);
    const mine = all.filter((r) => r.partyType === 'Driver' && r.partyId === driverId);
    const payslips = db.payslips.filter((p) => p.personType === 'driver' && p.personId === driverId).sort((a, b) => b.month.localeCompare(a.month));
    const claims = db.expenses.filter((e) => e.driverId === driverId && e.reimbursable);
    const advances = db.advances.filter((a) => a.driverId === driverId);
    const fyStart = `${Number(M0.slice(0, 4)) - (Number(M0.slice(5)) >= 4 ? 0 : 1)}-04-01`;
    const fy = mine.filter((r) => r.direction === 'Paid' && r.date >= fyStart);
    const pendingSalary = payslips.filter((p) => p.paymentStatus !== 'Paid');
    return (
      <div>
        <PageHeader title="My Payments" description="Salary credits, reimbursements, advances and recoveries" icon={<CreditCard />} />
        <StatGrid cols={5}>
          <StatCard label="Received this FY" value={inr(sumBy(fy, (r) => r.amount))} icon={<Wallet />} />
          <StatCard label="Last salary" value={payslips.find((p) => p.paymentStatus === 'Paid') ? inr(payslips.find((p) => p.paymentStatus === 'Paid')!.net) : '—'} hint={payslips.find((p) => p.paymentStatus === 'Paid')?.paidOn ? `Paid ${fmtDate(payslips.find((p) => p.paymentStatus === 'Paid')!.paidOn)}` : undefined} icon={<Banknote />} tone="blue" />
          <StatCard label="Salary pending" value={inr(sumBy(pendingSalary, (p) => p.net))} hint={pendingSalary.length ? pendingSalary.map((p) => fmtMonth(p.month)).join(', ') : 'Nothing pending'} icon={<Hourglass />} tone="amber" />
          <StatCard label="Claims to be reimbursed" value={inr(sumBy(claims.filter((e) => e.status !== 'Rejected' && e.reimbursementStatus !== 'Paid'), (e) => e.amount))} hint={`${claims.filter((e) => e.status === 'Pending').length} awaiting approval`} icon={<Receipt />} tone="violet" to="/expenses" />
          <StatCard label="Advance balance" value={inr(sumBy(advances, advanceBalance))} icon={<HandCoins />} tone="red" to="/advances" />
        </StatGrid>
        <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
          <ChartCard title="Money received" description="Last 6 months">
            <BarChartBox data={months.map((m) => ({ month: fmtMonth(m), Salary: sumBy(mine.filter((r) => r.kind === 'Salary' && r.date.startsWith(m)), (r) => r.amount), Other: sumBy(mine.filter((r) => r.kind !== 'Salary' && r.direction === 'Paid' && r.date.startsWith(m)), (r) => r.amount) }))} x="month" series={[{ key: 'Salary', label: 'Salary' }, { key: 'Other', label: 'Reimbursements & advances', color: '#8b5cf6' }]} currency stacked />
          </ChartCard>
          <Card className="xl:col-span-2">
            <CardHeader title="Bank account on file" description="Salary and reimbursements are credited here. Contact operations to change it." />
            <CardBody><DetailGrid items={[{ label: 'Bank', value: me?.bankName || '—' }, { label: 'Account', value: mask(me?.bankAccount) }, { label: 'IFSC', value: me?.ifsc || '—' }, { label: 'Paid by', value: me?.vendorId ? `${L.vendorName(me.vendorId)} (vendor)` : 'Karunadu payroll' }]} /></CardBody>
          </Card>
        </div>
        <Tabs tabs={[
          { key: 'all', label: `All transactions (${mine.length})`, content: ledgerTable(mine, false) },
          { key: 'salary', label: 'Salary', content: <DataTable data={payslips} exportName="my-salary" columns={[
            { key: 'month', header: 'Month', cell: (p) => <Link to={`/payroll/payslip/${p.id}`} className="font-medium text-brand-700 hover:underline">{fmtMonth(p.month)}</Link> },
            { key: 'gross', header: 'Gross', align: 'right', cell: (p) => inr(p.gross) }, { key: 'totalDeductions', header: 'Deductions', align: 'right', cell: (p) => inr(p.totalDeductions) },
            { key: 'net', header: 'Net', align: 'right', cell: (p) => <b>{inr(p.net)}</b> },
            { key: 'paymentStatus', header: 'Status', cell: (p) => <StatusBadge status={p.paymentStatus} /> }, { key: 'paidOn', header: 'Paid on', cell: (p) => (p.paidOn ? fmtDate(p.paidOn) : '—') }, { key: 'reference', header: 'Reference', cell: (p) => p.reference || '—' },
          ]} /> },
          { key: 'claims', label: 'Reimbursements', content: <DataTable data={claims} exportName="my-claims" columns={[
            { key: 'expenseCode', header: 'Claim' }, { key: 'date', header: 'Date', cell: (e) => fmtDate(e.date) }, { key: 'category', header: 'Type' }, { key: 'amount', header: 'Amount', align: 'right', cell: (e) => inr(e.amount) },
            { key: 'status', header: 'Approval', cell: (e) => <StatusBadge status={e.status} /> },
            { key: 'reimbursementStatus', header: 'Reimbursement', cell: (e) => <StatusBadge status={e.reimbursementStatus === 'Paid' ? 'Reimbursed' : e.status === 'Rejected' ? 'Not applicable' : 'Pending'} /> },
            { key: 'reimbursedOn', header: 'Credited on', cell: (e) => (e.reimbursedOn ? fmtDate(e.reimbursedOn) : '—') },
          ]} /> },
        ]} />
      </div>
    );
  }

  if (role === 'vendor') {
    const v = db.vendors.find((x) => x.id === vendorId);
    const settlements = db.settlements.filter((s) => s.vendorId === vendorId).sort((a, b) => b.month.localeCompare(a.month));
    const mine = all.filter((r) => r.partyType === 'Vendor' && r.partyId === vendorId);
    const outstanding = settlements.filter((s) => settlementOutstanding(s) > 0);
    const next = [...outstanding].sort((a, b) => a.month.localeCompare(b.month))[0];
    return (
      <div>
        <PageHeader title="Payments" description="Settlement payouts, outstanding amounts and payment history" icon={<CreditCard />} />
        <StatGrid cols={5}>
          <StatCard label="Total earned" value={inrCompact(sumBy(settlements, (s) => s.net))} hint={`${settlements.length} settlements`} icon={<Scale />} />
          <StatCard label="Received" value={inrCompact(sumBy(settlements, settlementPaid))} icon={<ArrowDownLeft />} tone="blue" />
          <StatCard label="Outstanding" value={inrCompact(sumBy(settlements, settlementOutstanding))} hint={`${outstanding.length} settlement(s)`} icon={<Hourglass />} tone="amber" />
          <StatCard label="Next expected" value={next ? inr(settlementOutstanding(next)) : '—'} hint={next ? `${fmtMonth(next.month)} · ${next.status}` : 'All settled'} icon={<CalendarClock />} tone="violet" to={next ? `/settlements/${next.id}` : undefined} />
          <StatCard label="Payment cycle" value={v?.paymentCycle ?? '—'} hint={`${v?.bankName ?? ''} ${mask(v?.accountNumber)}`} icon={<Landmark />} tone="sky" />
        </StatGrid>
        <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
          <ChartCard title="Earned vs received" description="By settlement month">
            <BarChartBox data={[...settlements].reverse().slice(-6).map((s) => ({ month: fmtMonth(s.month), Earned: s.net, Received: settlementPaid(s) }))} x="month" series={[{ key: 'Earned', label: 'Earned (net)' }, { key: 'Received', label: 'Received', color: '#2563eb' }]} currency />
          </ChartCard>
          <Card>
            <CardHeader title="Payout account" description="Payments are made to this account as per your agreement" />
            <CardBody>
              <DetailGrid cols={2} items={[{ label: 'Account holder', value: v?.accountHolder || '—' }, { label: 'Bank', value: v?.bankName || '—' }, { label: 'Account', value: mask(v?.accountNumber) }, { label: 'IFSC', value: v?.ifsc || '—' }, { label: 'Payment cycle', value: v?.paymentCycle ?? '—' }, { label: 'GSTIN', value: v?.gst ?? '—' }]} />
              {outstanding.some((s) => s.status === 'On Hold') && <Notice tone="warning" className="mt-3">One or more settlements are on hold – contact Karunadu finance.</Notice>}
            </CardBody>
          </Card>
        </div>
        <Tabs tabs={[
          { key: 'set', label: 'Settlements', content: <DataTable data={settlements} exportName="settlements" columns={[
            { key: 'settlementCode', header: 'Settlement', cell: (s) => <Link to={`/settlements/${s.id}`} className="font-medium text-brand-700 hover:underline">{s.settlementCode}</Link> },
            { key: 'month', header: 'Month', cell: (s) => fmtMonth(s.month) }, { key: 'acceptedTrips', header: 'Trips', align: 'right' },
            { key: 'net', header: 'Net payable', align: 'right', cell: (s) => inr(s.net) }, { key: 'paid', header: 'Received', align: 'right', value: settlementPaid, cell: (s) => inr(settlementPaid(s)) },
            { key: 'out', header: 'Outstanding', align: 'right', value: settlementOutstanding, cell: (s) => <b>{inr(settlementOutstanding(s))}</b> }, { key: 'status', header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
          ]} /> },
          { key: 'pay', label: `Payment history (${mine.length})`, content: ledgerTable(mine, false) },
        ]} />
      </div>
    );
  }

  // superadmin – company-wide payments register
  const pendingSalary = db.payslips.filter((p) => p.paymentStatus === 'Pending');
  const pendingVendor = db.settlements.filter((s) => settlementOutstanding(s) > 0 && ['Approved', 'Ready for Payment', 'Partially Paid', 'Awaiting Customer Payment'].includes(s.status));
  const pendingReimb = db.expenses.filter((e) => e.reimbursable && e.status === 'Approved' && e.reimbursementStatus !== 'Paid');
  const thisMonth = all.filter((r) => r.date.startsWith(M0) && r.direction === 'Paid');
  return (
    <div>
      <PageHeader title="Payments" description="Every payout to drivers, employees and vendors in one register" icon={<CreditCard />} />
      <StatGrid cols={5}>
        <StatCard label="Paid this month" value={inrCompact(sumBy(thisMonth, (r) => r.amount))} hint={`${thisMonth.length} payments`} icon={<Wallet />} />
        <StatCard label="Salaries pending" value={inrCompact(sumBy(pendingSalary, (p) => p.net))} hint={`${pendingSalary.length} payslips`} icon={<Banknote />} tone="amber" to="/payroll" />
        <StatCard label="Vendor payouts due" value={inrCompact(sumBy(pendingVendor, settlementOutstanding))} hint={`${pendingVendor.length} settlements`} icon={<Scale />} tone="blue" to="/settlements" />
        <StatCard label="Reimbursements due" value={inr(sumBy(pendingReimb, (e) => e.amount))} hint={`${pendingReimb.length} claims`} icon={<Receipt />} tone="violet" to="/expenses" />
        <StatCard label="Advances outstanding" value={inrCompact(sumBy(db.advances, advanceBalance))} icon={<HandCoins />} tone="red" to="/advances" />
      </StatGrid>
      <div className="mb-4">
        <ChartCard title="Payouts by type" description="Last 6 months">
          <BarChartBox data={months.map((m) => ({ month: fmtMonth(m), Salary: sumBy(all.filter((r) => r.kind === 'Salary' && r.date.startsWith(m)), (r) => r.amount), Vendors: sumBy(all.filter((r) => r.kind === 'Vendor settlement' && r.date.startsWith(m)), (r) => r.amount), Other: sumBy(all.filter((r) => (r.kind === 'Reimbursement' || r.kind === 'Advance') && r.date.startsWith(m)), (r) => r.amount) }))} x="month" series={[{ key: 'Salary', label: 'Salaries' }, { key: 'Vendors', label: 'Vendor settlements', color: '#2563eb' }, { key: 'Other', label: 'Reimbursements & advances', color: '#8b5cf6' }]} currency stacked />
        </ChartCard>
      </div>
      <Tabs tabs={[
        { key: 'all', label: `Payments register (${all.length})`, content: ledgerTable(all) },
        { key: 'due', label: `Due for payment (${pendingSalary.length + pendingVendor.length + pendingReimb.length})`, content: <DataTable
          data={[
            ...pendingSalary.map((p) => ({ id: p.id, kind: 'Salary', party: L.personName(p.personType, p.personId), description: `Salary ${fmtMonth(p.month)}`, amount: p.net, link: `/payroll/payslip/${p.id}` })),
            ...pendingVendor.map((s) => ({ id: s.id, kind: 'Vendor settlement', party: L.vendorName(s.vendorId), description: `${s.settlementCode} · ${fmtMonth(s.month)} · ${s.status}`, amount: settlementOutstanding(s), link: `/settlements/${s.id}` })),
            ...pendingReimb.map((e) => ({ id: e.id, kind: 'Reimbursement', party: e.driverId ? L.driverName(e.driverId) : 'Vendor', description: `${e.expenseCode} · ${e.category}`, amount: e.amount, link: '/expenses' })),
          ]}
          exportName="payments-due"
          filters={[fieldFilter('kind', 'Type', ['Salary', 'Vendor settlement', 'Reimbursement'])]}
          columns={[
            { key: 'kind', header: 'Type', cell: (r) => <Badge tone={KIND_TONE[r.kind as PaymentKind]}>{r.kind}</Badge> }, { key: 'party', header: 'Payee' },
            { key: 'description', header: 'For', cell: (r) => <Link to={r.link} className="text-brand-700 hover:underline">{r.description}</Link> },
            { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <b>{inr(r.amount)}</b> },
          ]}
        /> },
      ]} />
    </div>
  );
}
