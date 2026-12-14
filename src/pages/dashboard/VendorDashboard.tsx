import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Truck, IdCard, CircleCheck, ClipboardList, CheckCircle2, Hourglass, IndianRupee, BadgeCheck, AlertCircle, Wrench, FileWarning, Sparkles, UserPlus, CreditCard, Receipt, ThumbsUp, UserCheck } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { StatusBadge } from '@/components/common/StatusBadge';
import { pctChange } from '@/components/common/StatCard';
import { ListWidget } from '@/components/dashboard/Widgets';
import { DashboardHero, DashboardShell, type KpiDef, type WidgetDef } from '@/components/dashboard/DashboardShell';
import { ChartCard, BarChartBox } from '@/components/charts/Charts';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/tabs';
import { driverAvailability, needsAssignment } from '@/services/mock/scheduler';
import { expiryState, settlementOutstanding, settlementPaid } from '@/utils/calculations';
import { currentMonth, lastMonths, shiftMonth, todayISO } from '@/utils/dates';
import { fmtDate, fmtMonth, inr, inrCompact } from '@/utils/formatting';
import { sumBy } from '@/utils/id';
import type { Trip } from '@/types';

const done = (t: Trip) => t.status === 'Completed' || t.status === 'Invoiced';

export default function VendorDashboard() {
  const { db } = useData();
  const { scope, vendorId } = useScope();
  const L = useLookups();
  const T = todayISO();
  const [period, setPeriod] = useState<'this' | 'last'>('this');
  const M = period === 'this' ? currentMonth() : shiftMonth(currentMonth(), -1);
  const MP = shiftMonth(M, -1);
  const vendor = db.vendors.find((v) => v.id === vendorId);

  const d = useMemo(() => {
    const byTime = (a: { date: string; startTime: string }, b: { date: string; startTime: string }) => (a.date + a.startTime).localeCompare(b.date + b.startTime);
    const vehicles = scope('vehicles', db.vehicles);
    const drivers = scope('drivers', db.drivers);
    const trips = scope('trips', db.trips);
    const settlements = scope('settlements', db.settlements).sort((a, b) => b.month.localeCompare(a.month));
    const docs = scope('documents', db.documents).filter((x) => x.expiryDate && ['Expired', 'Expiring Soon'].includes(expiryState(x.expiryDate, db.settings.expiryAlertDays)));
    const maint = scope('maintenance', db.maintenance);
    const expenses = scope('expenses', db.expenses);
    return { vehicles, drivers, trips, settlements, docs, maint, expenses, cur: trips.filter((t) => t.date.startsWith(M)), prev: trips.filter((t) => t.date.startsWith(MP)), today: trips.filter((t) => t.date === T), awaiting: trips.filter((t) => t.date >= T && needsAssignment(t)).sort(byTime), pendingAccept: trips.filter((t) => t.acceptance === 'Pending' && t.date >= T && t.status !== 'Cancelled').sort(byTime) };
  }, [db, scope, M, MP, T]);

  const months = lastMonths(6, M);
  const accepted = d.cur.filter((t) => t.acceptance === 'Accepted').length;
  const decided = d.cur.filter((t) => t.acceptance !== 'Pending').length;
  const outstanding = sumBy(d.settlements, settlementOutstanding);
  const availableToday = d.drivers.filter((x) => x.status === 'Active' && driverAvailability(db, x, T).ok).length;

  const kpis: KpiDef[] = [
    { id: 'veh', label: 'My Vehicles', value: d.vehicles.length, hint: `${d.vehicles.filter((v) => v.status === 'Available').length} available`, icon: <Truck />, to: '/vehicles' },
    { id: 'drv', label: 'My Drivers', value: d.drivers.length, hint: `${availableToday} available today`, icon: <IdCard />, tone: 'blue', to: '/drivers' },
    { id: 'trips', label: 'Trips Assigned', value: d.cur.length, delta: pctChange(d.cur.length, d.prev.length), hint: fmtMonth(M), spark: months.map((m) => d.trips.filter((t) => t.date.startsWith(m)).length), icon: <ClipboardList />, tone: 'sky', to: '/trips' },
    { id: 'done', label: 'Trips Completed', value: d.cur.filter(done).length, hint: fmtMonth(M), icon: <CheckCircle2 />, to: '/trips' },
    { id: 'accept', label: 'Acceptance Rate', value: decided ? `${Math.round((accepted / decided) * 100)}%` : '—', hint: `${d.pendingAccept.length} waiting for you`, icon: <ThumbsUp />, tone: 'violet', to: '/trips' },
    { id: 'awaiting', label: 'Awaiting Driver', value: d.awaiting.length, icon: <Hourglass />, tone: d.awaiting.length ? 'amber' : 'green', to: '/schedule' },
    { id: 'earned', label: 'Total Earnings', value: inrCompact(sumBy(d.settlements, (s) => s.net)), spark: [...d.settlements].reverse().slice(-6).map((s) => s.net), icon: <IndianRupee />, to: '/payments' },
    { id: 'paid', label: 'Received', value: inrCompact(sumBy(d.settlements, settlementPaid)), icon: <BadgeCheck />, tone: 'blue', to: '/payments' },
    { id: 'out', label: 'Outstanding', value: inrCompact(outstanding), icon: <AlertCircle />, tone: 'amber', to: '/payments' },
    { id: 'docs', label: 'Document Alerts', value: d.docs.length, icon: <FileWarning />, tone: 'red', to: '/documents' },
    { id: 'maint', label: 'Open Maintenance', value: d.maint.filter((m) => m.status !== 'Completed' && m.status !== 'Rejected').length, icon: <Wrench />, tone: 'amber', to: '/maintenance', defaultHidden: true },
    { id: 'avail', label: 'Available Vehicles', value: d.vehicles.filter((v) => v.status === 'Available').length, icon: <CircleCheck />, to: '/vehicles', defaultHidden: true },
  ];

  const workload = d.drivers.map((x) => ({ name: x.name.split(' ')[0], Trips: d.cur.filter((t) => t.driverId === x.id && t.status !== 'Cancelled').length }));
  const widgets: WidgetDef[] = [
    { id: 'today', title: "Today's trips", size: 'lg', render: () => <ListWidget title={`Today's trips (${d.today.length})`} link="/trips" empty="No trips today" rows={d.today.sort((a, b) => a.startTime.localeCompare(b.startTime)).map((t) => ({ key: t.id, primary: `${t.startTime} · ${t.pickup} → ${t.drop}`, secondary: `${t.tripCode} · ${t.driverId ? L.driverName(t.driverId) : 'No driver'} · ${L.vehicleReg(t.vehicleId)} · ${t.passengers} pax`, right: <StatusBadge status={t.driverId ? t.status : 'Unassigned'} />, to: `/trips/${t.id}` }))} /> },
    { id: 'awaiting', title: 'Trips awaiting a driver', size: 'sm', render: () => <ListWidget title={`Awaiting driver (${d.awaiting.length})`} link="/schedule" empty="All upcoming trips have drivers" rows={d.awaiting.slice(0, 6).map((t) => ({ key: t.id, primary: `${fmtDate(t.date)} ${t.startTime}`, secondary: `${t.pickup} → ${t.drop}`, to: '/schedule' }))} /> },
    { id: 'tripsChart', title: 'Trips per month', size: 'md', render: () => <ChartCard title="Trips per month"><BarChartBox data={months.map((m) => ({ month: fmtMonth(m), Accepted: d.trips.filter((t) => t.date.startsWith(m) && t.acceptance === 'Accepted' && t.status !== 'Cancelled').length, Rejected: d.trips.filter((t) => t.date.startsWith(m) && t.acceptance === 'Rejected').length }))} x="month" series={[{ key: 'Accepted', label: 'Accepted' }, { key: 'Rejected', label: 'Rejected', color: '#2b2b2b' }]} stacked /></ChartCard> },
    { id: 'earnChart', title: 'Earned vs received', size: 'md', render: () => <ChartCard title="Earned vs received" description="By settlement month"><BarChartBox data={[...d.settlements].reverse().slice(-6).map((s) => ({ month: fmtMonth(s.month), Earned: s.net, Received: settlementPaid(s) }))} x="month" series={[{ key: 'Earned', label: 'Earned' }, { key: 'Received', label: 'Received', color: '#2563eb' }]} currency /></ChartCard> },
    { id: 'workload', title: 'Driver workload', size: 'md', render: () => <ChartCard title="Driver workload" description={`Trips per driver – ${fmtMonth(M)}`}><BarChartBox data={workload} x="name" series={[{ key: 'Trips', label: 'Trips' }]} /></ChartCard> },
    { id: 'pendingAccept', title: 'Trips waiting for acceptance', size: 'md', render: () => <ListWidget title={`Waiting for your acceptance (${d.pendingAccept.length})`} link="/trips" empty="Nothing to accept" rows={d.pendingAccept.slice(0, 6).map((t) => ({ key: t.id, primary: `${fmtDate(t.date)} ${t.startTime} · ${t.tripCode}`, secondary: `${t.pickup} → ${t.drop} · ${inr(t.vendorRate)}`, to: `/trips/${t.id}` }))} /> },
    { id: 'settlements', title: 'Settlements', size: 'md', render: () => <ListWidget title="Settlements" link="/payments" empty="No settlements yet" rows={d.settlements.slice(0, 6).map((s) => ({ key: s.id, primary: `${s.settlementCode} · ${fmtMonth(s.month)}`, secondary: `${s.acceptedTrips} accepted trips · outstanding ${inr(settlementOutstanding(s))}`, right: <div><p className="font-medium">{inr(s.net)}</p><StatusBadge status={s.status} /></div>, to: `/settlements/${s.id}` }))} /> },
    { id: 'drivers', title: 'Driver availability today', size: 'sm', render: () => <ListWidget title="Driver availability today" link="/schedule" rows={d.drivers.map((x) => { const av = driverAvailability(db, x, T); return { key: x.id, primary: x.name, secondary: `${L.vehicleReg(x.vehicleId)} · ${d.today.filter((t) => t.driverId === x.id).length} trips today`, right: <StatusBadge status={av.ok ? 'Available' : 'On Leave'} />, to: `/drivers/${x.id}` }; })} /> },
    { id: 'docs', title: 'Document expirations', size: 'sm', render: () => <ListWidget title="Document expirations" link="/documents" empty="All documents valid" rows={d.docs.slice(0, 6).map((x) => ({ key: x.id, primary: `${x.docType} – ${x.entityType === 'vehicle' ? L.vehicleReg(x.entityId) : x.entityType === 'driver' ? L.driverName(x.entityId) : L.vendorName(x.entityId)}`, secondary: fmtDate(x.expiryDate), right: <StatusBadge status={expiryState(x.expiryDate)} /> }))} /> },
    { id: 'expenses', title: 'Expense claims', size: 'sm', render: () => <ListWidget title="Expense claims" link="/expenses" empty="No claims" rows={d.expenses.slice(0, 5).map((e) => ({ key: e.id, primary: `${e.category} · ${inr(e.amount)}`, secondary: `${e.expenseCode} · ${fmtDate(e.date)}`, right: <StatusBadge status={e.status} /> }))} /> },
    { id: 'vehicles', title: 'My vehicles', size: 'sm', defaultHidden: true, render: () => <ListWidget title="My vehicles" link="/vehicles" rows={d.vehicles.map((v) => ({ key: v.id, primary: v.regNumber, secondary: `${v.name} · ${L.driverName(v.driverId)}`, right: <StatusBadge status={v.status} />, to: `/vehicles/${v.id}` }))} /> },
    { id: 'maint', title: 'Maintenance requests', size: 'sm', defaultHidden: true, render: () => <ListWidget title="Maintenance requests" link="/maintenance" rows={d.maint.slice(0, 5).map((m) => ({ key: m.id, primary: `${m.requestCode} · ${L.vehicleReg(m.vehicleId)}`, secondary: `${m.type} · ${fmtDate(m.requestDate)}`, right: <StatusBadge status={m.status} /> }))} /> },
  ];

  return (
    <DashboardShell
      dashKey="vendor"
      kpiCols={5}
      hero={<DashboardHero
        title={vendor?.ownerName ?? 'Vendor'}
        subtitle={`${vendor?.businessName ?? ''} · vendor portal · ${fmtDate(new Date())}`}
        actions={<>
          <Link to="/schedule"><Button variant="outline" size="sm"><Sparkles /> Schedule drivers</Button></Link>
          <Link to="/drivers"><Button variant="outline" size="sm"><UserPlus /> Drivers</Button></Link>
          <Link to="/payments"><Button variant="outline" size="sm"><CreditCard /> Payments</Button></Link>
          <Link to="/expenses"><Button variant="outline" size="sm"><Receipt /> Expenses</Button></Link>
        </>}
        highlights={[
          { label: "Today's trips", value: d.today.length },
          { label: 'Awaiting driver', value: d.awaiting.length, tone: d.awaiting.length ? 'warn' : 'ok' },
          { label: 'Drivers available', value: <span className="inline-flex items-center gap-1"><UserCheck className="h-4 w-4" />{availableToday}/{d.drivers.length}</span> },
          { label: 'Outstanding payout', value: inrCompact(outstanding), tone: outstanding ? 'warn' : 'ok' },
        ]}
      />}
      toolbar={<Segmented value={period} onChange={setPeriod} options={[{ value: 'this', label: 'This month' }, { value: 'last', label: 'Last month' }]} />}
      kpis={kpis}
      widgets={widgets}
    />
  );
}
