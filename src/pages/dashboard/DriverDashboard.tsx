import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, CalendarX, CalendarDays, Truck, ClipboardList, CheckCircle2, IndianRupee, HandCoins, Wallet, FileWarning, Plane, Gauge, Navigation, Play, Receipt, Wrench, Users, Clock } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { StatusBadge } from '@/components/common/StatusBadge';
import { paceChange } from '@/components/common/StatCard';
import { ListWidget } from '@/components/dashboard/Widgets';
import { DashboardHero, DashboardShell, type KpiDef, type WidgetDef } from '@/components/dashboard/DashboardShell';
import { ChartCard, BarChartBox } from '@/components/charts/Charts';
import { Notice } from '@/components/common/Notice';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { TripMap } from '@/components/maps/TripMap';
import { useExpenseClaim } from '@/pages/expenses/expenseClaim';
import { advanceBalance, expiryState } from '@/utils/calculations';
import { buildTripPlan } from '@/utils/tripPlan';
import { driverMonth } from '@/utils/driverEarnings';
import { currentMonth, lastMonths, shiftMonth, todayISO } from '@/utils/dates';
import { fmtDate, fmtMonth, inr } from '@/utils/formatting';
import { sumBy } from '@/utils/id';
import { leaveBalances } from '@/pages/leave/leaveUtils';

export default function DriverDashboard() {
  const { db } = useData();
  const { scope, me } = useScope();
  const L = useLookups();
  const claim = useExpenseClaim();
  const M0 = currentMonth();
  const T = todayISO();
  const now = new Date().toTimeString().slice(0, 5);

  const data = useMemo(() => {
    if (!me) return null;
    const trips = scope('trips', db.trips);
    const active = trips.find((t) => t.status === 'In Progress');
    const upcoming = trips.filter((t) => (t.date > T || (t.date === T && t.startTime >= now)) && ['Assigned', 'Approved'].includes(t.status)).sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
    const next = active ?? upcoming[0] ?? trips.filter((t) => t.date === T && ['Assigned', 'Approved'].includes(t.status))[0];
    const month = driverMonth(db, me.id, M0);
    const prev = driverMonth(db, me.id, shiftMonth(M0, -1));
    const trend = lastMonths(6).map((m) => { const x = driverMonth(db, me.id, m); return { month: fmtMonth(m), Net: x.net, Trips: x.completed.length }; });
    return { trips, active, upcoming, next, month, prev, trend };
  }, [db, me, scope, M0, T, now]);

  if (!me || !data) return <Notice tone="warning">No driver profile is linked to this account.</Notice>;

  const { trips, next, month, prev, trend } = data;
  const slips = scope('payslips', db.payslips).sort((a, b) => b.month.localeCompare(a.month));
  const advances = scope('advances', db.advances);
  const docs = scope('documents', db.documents).filter((x) => x.expiryDate && expiryState(x.expiryDate, db.settings.expiryAlertDays) !== 'Valid');
  const vehicle = me.vehicleId ? L.vehicles[me.vehicleId] : undefined;
  const balances = leaveBalances(db, 'driver', me.id);
  const today = trips.filter((t) => t.date === T).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const claims = scope('expenses', db.expenses);
  const att = month.attendance;
  const nextPlan = next ? buildTripPlan(next, next.routeId ? db.routes.find((r) => r.id === next.routeId) : null) : null;

  const kpis: KpiDef[] = [
    { id: 'earn', label: month.source === 'Payslip' ? 'Net pay this month' : 'Est. earnings this month', value: inr(month.net), delta: paceChange(month.net, prev.net, M0), spark: trend.map((x) => x.Net), hint: `Gross ${inr(month.gross)}`, icon: <IndianRupee />, to: '/earnings' },
    { id: 'trips', label: 'Trips completed', value: month.completed.length, delta: paceChange(month.completed.length, prev.completed.length, M0), spark: trend.map((x) => x.Trips), hint: fmtMonth(M0), icon: <CheckCircle2 />, tone: 'sky', to: '/trips' },
    { id: 'km', label: 'Km driven', value: month.km.toLocaleString('en-IN'), hint: fmtMonth(M0), icon: <Gauge />, tone: 'violet', to: '/earnings' },
    { id: 'present', label: 'Days present', value: att.workedDays, hint: att.pending ? `${att.pending} awaiting approval · ${att.overtimeHours} OT hrs` : `${att.overtimeHours} OT hrs`, icon: <CalendarCheck />, tone: 'blue', to: '/attendance' },
    { id: 'absent', label: 'Absent days', value: att.absent, icon: <CalendarX />, tone: 'red', to: '/attendance' },
    { id: 'leave', label: 'Leave balance', value: `${sumBy(balances.filter((b) => b.quota > 0), (b) => b.balance)} days`, icon: <CalendarDays />, tone: 'sky', to: '/leave' },
    { id: 'vehicle', label: 'Assigned vehicle', value: vehicle?.regNumber ?? '—', hint: vehicle?.name, icon: <Truck />, tone: 'violet', to: vehicle ? `/vehicles/${vehicle.id}` : undefined },
    { id: 'salary', label: 'Last salary', value: slips[0] ? inr(slips[0].net) : '—', hint: slips[0] ? `${fmtMonth(slips[0].month)} · ${slips[0].paymentStatus}` : undefined, icon: <Wallet />, to: '/payments' },
    { id: 'incentive', label: 'Trip incentives', value: inr(month.tripIncentives), hint: 'Night trips etc. this month', icon: <IndianRupee />, tone: 'green', to: '/earnings', defaultHidden: true },
    { id: 'advance', label: 'Advance balance', value: inr(sumBy(advances, advanceBalance)), icon: <HandCoins />, tone: 'amber', to: '/advances' },
    { id: 'claims', label: 'Claims pending', value: inr(sumBy(claims.filter((e) => e.status !== 'Rejected' && e.reimbursementStatus !== 'Paid'), (e) => e.amount)), hint: `${claims.filter((e) => e.status === 'Pending').length} awaiting approval`, icon: <Receipt />, tone: 'violet', to: '/expenses' },
    { id: 'docs', label: 'Document alerts', value: docs.length, icon: <FileWarning />, tone: 'red', to: '/documents', defaultHidden: docs.length === 0 },
  ];

  const widgets: WidgetDef[] = [
    {
      id: 'next', title: 'Next trip (map)', size: 'lg', render: () => (
        <Card className="h-full">
          <CardHeader title={next ? (next.status === 'In Progress' ? 'Trip in progress' : 'Next trip') : 'Next trip'} description={next ? `${next.tripCode} · ${next.date === T ? 'Today' : fmtDate(next.date)} ${next.startTime}–${next.endTime} · ${L.customerName(next.customerId)}` : 'No upcoming trips'}
            actions={next ? <Link to={`/trips/${next.id}`}><Button size="sm">{next.status === 'In Progress' ? <><Navigation /> Resume</> : <><Play /> Open & start</>}</Button></Link> : undefined} />
          {next && nextPlan ? (
            <CardBody className="grid grid-cols-1 gap-3 p-3 lg:grid-cols-5">
              <div className="lg:col-span-3"><TripMap stops={nextPlan.stops} reached={next.status === 'In Progress' ? next.currentStop ?? 0 : -1} height={260} /></div>
              <ol className="space-y-2 text-sm lg:col-span-2">
                {nextPlan.stops.map((s) => (
                  <li key={s.index} className="flex gap-2">
                    <span className="w-11 shrink-0 tabular-nums text-gray-500">{s.eta}</span>
                    <div className="min-w-0"><p className="truncate font-medium text-gray-800">{s.name}</p><p className="text-xs text-gray-500">{s.kind}{s.passengers.length ? ` · ${s.passengers.map((p) => p.name.split(' ')[0]).join(', ')}` : ''}</p></div>
                  </li>
                ))}
                <li className="flex gap-3 border-t border-gray-100 pt-2 text-xs text-gray-500"><span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{nextPlan.passengers.length} pax</span><span className="flex items-center gap-1"><Gauge className="h-3.5 w-3.5" />{next.distanceKm} km</span><span className="flex items-center gap-1"><Truck className="h-3.5 w-3.5" />{L.vehicleReg(next.vehicleId)}</span></li>
              </ol>
            </CardBody>
          ) : <CardBody><p className="py-8 text-center text-sm text-gray-500">You have no upcoming trips. New assignments will appear here.</p></CardBody>}
        </Card>
      ),
    },
    { id: 'today', title: "Today's schedule", size: 'sm', render: () => <ListWidget title={`Today's schedule (${today.length})`} link="/trips" empty="No trips today" rows={today.map((t) => ({ key: t.id, primary: <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-gray-400" />{t.startTime} · {t.tripType}</span>, secondary: `${t.pickup} → ${t.drop} · ${t.passengers} pax`, right: <StatusBadge status={t.status} />, to: `/trips/${t.id}` }))} /> },
    { id: 'earnTrend', title: 'Earnings trend', size: 'md', render: () => <ChartCard title="Earnings trend" description="Net pay – last 6 months (current month estimated)"><BarChartBox data={trend} x="month" series={[{ key: 'Net', label: 'Net pay' }]} currency /></ChartCard> },
    { id: 'upcoming', title: 'Upcoming trips', size: 'md', render: () => <ListWidget title="Upcoming trips" link="/trips" empty="No upcoming trips" rows={data.upcoming.slice(0, 6).map((t) => ({ key: t.id, primary: `${fmtDate(t.date)} ${t.startTime} · ${t.pickup} → ${t.drop}`, secondary: `${t.tripCode} · ${t.passengers} pax`, right: <StatusBadge status={t.status} />, to: `/trips/${t.id}` }))} /> },
    { id: 'payslips', title: 'Recent payslips', size: 'md', render: () => <ListWidget title="Recent payslips" link="/payments" empty={me.vendorId ? 'Your salary is paid by your vendor' : 'No payslips yet'} rows={slips.slice(0, 4).map((s) => ({ key: s.id, primary: fmtMonth(s.month), secondary: `Gross ${inr(s.gross)} · Deductions ${inr(s.totalDeductions)}`, right: <div><p className="font-semibold">{inr(s.net)}</p><StatusBadge status={s.paymentStatus} /></div>, to: `/payroll/payslip/${s.id}` }))} /> },
    { id: 'claims', title: 'My expense claims', size: 'md', render: () => <ListWidget title="My expense claims" link="/expenses" empty="No claims yet" rows={claims.slice(0, 5).map((e) => ({ key: e.id, primary: `${e.category} · ${inr(e.amount)}`, secondary: `${e.expenseCode} · ${fmtDate(e.date)}`, right: <StatusBadge status={e.reimbursementStatus === 'Paid' ? 'Reimbursed' : e.status} /> }))} /> },
    { id: 'notices', title: 'Notices', size: 'md', render: () => <ListWidget title="Notices" link="/notifications" empty="No notices" rows={db.notifications.filter((n) => n.audience.includes('driver') && (!n.driverId || n.driverId === me.id)).slice(0, 5).map((n) => ({ key: n.id, primary: n.title, secondary: n.message, to: n.link }))} /> },
  ];

  return (
    <div>
      {docs.length > 0 && <Notice tone="warning" className="mb-4">You have {docs.length} document(s) expired or expiring soon: {docs.map((x) => `${x.docType} (${fmtDate(x.expiryDate)})`).join(', ')}</Notice>}
      <DashboardShell
        dashKey="driver"
        kpiCols={4}
        hero={<DashboardHero
          title={me.name}
          subtitle={`${me.driverCode} · ${me.vendorId ? L.vendorName(me.vendorId) : 'Karunadu'} driver · ${vehicle ? `${vehicle.regNumber} (${vehicle.name})` : 'no vehicle assigned'}`}
          actions={<>
            <Link to="/trips"><Button variant="outline" size="sm"><ClipboardList /> My trips</Button></Link>
            <Button variant="outline" size="sm" onClick={() => claim()}><Receipt /> Add expense</Button>
            <Link to="/leave"><Button variant="outline" size="sm"><Plane /> Apply leave</Button></Link>
            <Link to="/maintenance"><Button variant="outline" size="sm"><Wrench /> Report vehicle issue</Button></Link>
          </>}
          highlights={[
            { label: "Today's trips", value: today.filter((t) => t.status !== 'Cancelled').length },
            { label: 'Next pickup', value: next ? (next.date === T ? next.startTime : `${fmtDate(next.date).slice(0, 6)} ${next.startTime}`) : '—' },
            { label: 'This month (est.)', value: inr(month.net) },
            { label: 'Days present', value: att.workedDays },
          ]}
        />}
        kpis={kpis}
        widgets={widgets}
      />
    </div>
  );
}
