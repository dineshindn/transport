import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Truck, Building, Handshake, CircleCheck, Navigation, Wrench, IdCard, UserCheck, Users, Store, CalendarClock, CalendarRange,
  IndianRupee, TrendingDown, Receipt, Scale, Wallet, CheckSquare, Upload, AlertTriangle, Car, ClipboardList, PlayCircle, CheckCircle2, XCircle,
  FileText, HandCoins, Landmark, PiggyBank, Sparkles, FileSpreadsheet, Siren, CreditCard,
} from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import { useLookups } from '@/hooks/useLookups';
import { StatusBadge } from '@/components/common/StatusBadge';
import { paceChange } from '@/components/common/StatCard';
import { Tabs, Segmented } from '@/components/ui/tabs';
import { ChartCard, BarChartBox, LineChartBox, DonutChartBox } from '@/components/charts/Charts';
import { ListWidget } from '@/components/dashboard/Widgets';
import { DashboardHero, DashboardShell, type KpiDef, type WidgetDef } from '@/components/dashboard/DashboardShell';
import { ActivityTimeline } from '@/components/common/ActivityTimeline';
import { Card, CardHeader, CardBody } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/misc';
import { getApprovals } from '@/services/mock/approvals';
import { needsAssignment } from '@/services/mock/scheduler';
import {
  accountBalance, expiryState, financeTotals, invoiceOutstanding, invoicePaid, isLowStock, maintenanceTotal, monthFinance,
  settlementOutstanding, settlementPaid, summarizeAttendance, attendancePercent,
} from '@/utils/calculations';
import { currentMonth, lastMonths, shiftMonth, todayISO } from '@/utils/dates';
import { daysUntil, fmtDate, fmtDateTime, fmtMonth, inr, inrCompact } from '@/utils/formatting';
import { groupBy, sumBy } from '@/utils/id';
import type { ComplianceDocument, Trip, Vehicle } from '@/types';

const done = (t: Trip) => t.status === 'Completed' || t.status === 'Invoiced';

export default function AdminDashboard() {
  const { db } = useData();
  const { userId } = useAuth();
  const L = useLookups();
  const T = todayISO();
  const [period, setPeriod] = useState<'this' | 'last'>('this');
  const M = period === 'this' ? currentMonth() : shiftMonth(currentMonth(), -1);
  const MP = shiftMonth(M, -1);
  const me = db.users.find((u) => u.id === userId);

  const d = useMemo(() => {
    const months = lastMonths(6, M);
    const vehicles = db.vehicles;
    const approvals = getApprovals(db);
    const fin = financeTotals(db);
    const mf = months.map((m) => monthFinance(db, m));
    const todayTrips = db.trips.filter((t) => t.date === T);
    const monthTrips = (m: string) => db.trips.filter((t) => t.date.startsWith(m) && t.status !== 'Cancelled');
    const lastRun = [...db.payrollRuns].sort((a, b) => b.month.localeCompare(a.month))[0];
    const exp = (type: string) => db.documents.filter((x) => x.docType === type && x.expiryDate && expiryState(x.expiryDate, 45) !== 'Valid').sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
    const util = vehicles.map((v) => ({ name: v.regNumber, utilization: Math.min(100, Math.round((new Set(db.trips.filter((t) => t.vehicleId === v.id && t.date.startsWith(MP) && t.status !== 'Cancelled').map((t) => t.date)).size / 26) * 100)) })).sort((a, b) => b.utilization - a.utilization).slice(0, 10);
    const own = Object.entries(groupBy(vehicles, (v) => v.ownershipType)).map(([name, arr]) => ({ name, value: arr.length }));
    const attendanceTrend = months.map((m) => ({ month: fmtMonth(m), present: attendancePercent(summarizeAttendance(db.attendance.filter((a) => a.personType === 'driver' && a.date.startsWith(m)), false)) }));
    const vendorPerf = db.vendors.filter((v) => v.status === 'Active').map((v) => {
      const trips = db.trips.filter((t) => t.vendorId === v.id && t.date.startsWith(MP));
      return { name: v.name, accepted: trips.filter((t) => t.acceptance === 'Accepted' && t.status !== 'Cancelled').length, rejected: trips.filter((t) => t.acceptance === 'Rejected').length };
    }).filter((x) => x.accepted + x.rejected > 0);
    const revenueByCustomer = db.customers.map((c) => ({ name: c.companyName.split(' ').slice(0, 2).join(' '), value: sumBy(db.trips.filter((t) => t.customerId === c.id && t.date.startsWith(M) && done(t)), (t) => t.customerRate) })).filter((x) => x.value > 0);
    const topDrivers = db.drivers.map((dr) => { const ts = db.trips.filter((t) => t.driverId === dr.id && t.date.startsWith(M) && done(t)); return { id: dr.id, name: dr.name, trips: ts.length, km: sumBy(ts, (t) => t.distanceKm) }; }).filter((x) => x.trips > 0).sort((a, b) => b.trips - a.trips || b.km - a.km).slice(0, 6);
    const alerts = db.notifications.filter((n) => n.audience.includes('superadmin') && (n.type === 'danger' || n.type === 'warning') && n.link.startsWith('/trips/')).slice(0, 6);
    const unassigned = db.trips.filter((t) => t.date >= T && needsAssignment(t)).sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
    const claims = db.expenses.filter((e) => e.status === 'Pending' && (e.driverId || e.submittedBy === 'Vendor'));
    return { months, vehicles, approvals, fin, mf, todayTrips, cur: monthTrips(M), prev: monthTrips(MP), lastRun, exp, util, own, attendanceTrend, vendorPerf, revenueByCustomer, topDrivers, alerts, unassigned, claims };
  }, [db, T, M, MP]);

  const curFin = d.mf[d.mf.length - 1];
  const prevFin = d.mf[d.mf.length - 2];
  const sparkRev = d.mf.map((m) => m.revenue);
  const sparkExp = d.mf.map((m) => m.expenses);
  const sparkTrips = d.months.map((m) => db.trips.filter((t) => t.date.startsWith(m) && done(t)).length);
  const count = (f: (v: Vehicle) => boolean) => d.vehicles.filter(f).length;
  const docRow = (x: ComplianceDocument) => ({ key: x.id, primary: x.entityType === 'vehicle' ? L.vehicleReg(x.entityId) : L.driverName(x.entityId), secondary: `${x.docType} · ${fmtDate(x.expiryDate)}`, right: <StatusBadge status={daysUntil(x.expiryDate) < 0 ? 'Expired' : 'Expiring Soon'} />, to: '/documents' });
  const live = db.trips.filter((t) => t.status === 'In Progress');
  const periodLabel = fmtMonth(M);
  const vsLabel = period === 'this' ? `vs ${fmtMonth(MP)}, same no. of days` : `vs ${fmtMonth(MP)}`;

  const toolbar = <Segmented value={period} onChange={setPeriod} options={[{ value: 'this', label: `This month (${fmtMonth(currentMonth())})` }, { value: 'last', label: 'Last month' }]} />;

  // ---------------- Management ----------------
  const mgmtKpis: KpiDef[] = [
    { id: 'veh', label: 'Total Vehicles', value: d.vehicles.length, hint: `${count((v) => !v.vendorId)} company · ${count((v) => !!v.vendorId)} vendor`, icon: <Truck />, to: '/vehicles' },
    { id: 'avail', label: 'Available', value: count((v) => v.status === 'Available'), icon: <CircleCheck />, to: '/vehicles' },
    { id: 'ontrip', label: 'On Trip', value: count((v) => v.status === 'On Trip'), icon: <Navigation />, tone: 'sky', to: '/trips' },
    { id: 'maint', label: 'Under Maintenance', value: count((v) => v.status === 'Under Maintenance'), icon: <Wrench />, tone: 'amber', to: '/maintenance' },
    { id: 'trips', label: 'Trips Completed', value: d.cur.filter(done).length, delta: paceChange(d.cur.filter(done).length, d.prev.filter(done).length, M), hint: periodLabel, spark: sparkTrips, icon: <CalendarRange />, tone: 'blue', to: '/trips' },
    { id: 'rev', label: 'Revenue', value: inrCompact(curFin.revenue), delta: paceChange(curFin.revenue, prevFin?.revenue ?? 0, M), hint: vsLabel, spark: sparkRev, icon: <IndianRupee /> },
    { id: 'exp', label: 'Expenses', value: inrCompact(curFin.expenses), delta: paceChange(curFin.expenses, prevFin?.expenses ?? 0, M), invertDelta: true, hint: vsLabel, spark: sparkExp, icon: <TrendingDown />, tone: 'red' },
    { id: 'profit', label: 'Operating Result', value: inrCompact(curFin.profit), delta: paceChange(curFin.profit, prevFin?.profit ?? 0, M), spark: d.mf.map((m) => m.profit), icon: <PiggyBank />, tone: curFin.profit >= 0 ? 'green' : 'red' },
    { id: 'recv', label: 'Receivables', value: inrCompact(d.fin.receivables), icon: <Receipt />, tone: 'amber', to: '/invoices' },
    { id: 'vpay', label: 'Vendor Payables', value: inrCompact(d.fin.vendorPayables), icon: <Scale />, tone: 'amber', to: '/settlements' },
    { id: 'payroll', label: 'Last Payroll (net)', value: inrCompact(d.lastRun?.totals.net ?? 0), hint: d.lastRun ? fmtMonth(d.lastRun.month) : '—', icon: <Wallet />, tone: 'blue', to: '/payroll' },
    { id: 'appr', label: 'Pending Approvals', value: d.approvals.length, icon: <CheckSquare />, tone: 'red', to: '/approvals' },
    { id: 'drivers', label: 'Active Drivers', value: `${db.drivers.filter((x) => x.status === 'Active').length} / ${db.drivers.length}`, icon: <IdCard />, tone: 'blue', to: '/drivers', defaultHidden: true },
    { id: 'emps', label: 'Employees', value: db.employees.length, icon: <Users />, tone: 'gray', to: '/employees', defaultHidden: true },
    { id: 'vendors', label: 'Vendors', value: db.vendors.length, hint: `${db.vendors.filter((v) => v.status === 'Active').length} active`, icon: <Store />, tone: 'violet', to: '/vendors', defaultHidden: true },
    { id: 'company', label: 'Company-Owned', value: count((v) => !v.vendorId), icon: <Building />, tone: 'blue', to: '/vehicles', defaultHidden: true },
    { id: 'vendorOwned', label: 'Vendor-Owned', value: count((v) => !!v.vendorId), icon: <Handshake />, tone: 'violet', to: '/vehicles', defaultHidden: true },
  ];
  const mgmtWidgets: WidgetDef[] = [
    { id: 'revexp', title: 'Revenue vs Expenses', size: 'lg', render: () => <ChartCard title="Revenue vs Expenses" description="Operating view – last 6 months"><BarChartBox data={d.mf.map((m) => ({ month: fmtMonth(m.month), Revenue: m.revenue, Expenses: m.expenses }))} x="month" series={[{ key: 'Revenue', label: 'Revenue' }, { key: 'Expenses', label: 'Expenses', color: '#2b2b2b' }]} currency /></ChartCard> },
    { id: 'custrev', title: 'Revenue by Customer', size: 'sm', render: () => <ChartCard title="Revenue by Customer" description={periodLabel}><DonutChartBox data={d.revenueByCustomer} currency /></ChartCard> },
    { id: 'alerts', title: 'Trip alerts (SOS, delays, breakdowns)', size: 'sm', render: () => <ListWidget title="Trip alerts" description="SOS, delays and breakdowns reported by drivers" empty="No trip alerts" rows={d.alerts.map((n) => ({ key: n.id, primary: <span className={n.type === 'danger' ? 'text-red-700' : 'text-amber-700'}>{n.title}</span>, secondary: `${n.message} · ${fmtDateTime(n.at)}`, to: n.link }))} /> },
    { id: 'live', title: 'Live trips', size: 'sm', render: () => <ListWidget title={`Live trips (${live.length})`} link="/trips" empty="No trips running right now" rows={live.slice(0, 6).map((t) => ({ key: t.id, primary: `${L.vehicleReg(t.vehicleId)} · ${L.driverName(t.driverId)}`, secondary: <span className="block"><span className="block truncate">{t.pickup} → {t.drop}</span><Progress value={Math.min(100, Math.round(((t.currentStop ?? 0) + 1) / 5 * 100))} /></span>, to: `/trips/${t.id}` }))} /> },
    { id: 'unassigned', title: 'Trips awaiting a driver', size: 'sm', render: () => <ListWidget title={`Awaiting driver (${d.unassigned.length})`} link="/schedule" empty="Every upcoming trip has a driver" rows={d.unassigned.slice(0, 6).map((t) => ({ key: t.id, primary: `${fmtDate(t.date)} ${t.startTime} · ${t.tripCode}`, secondary: `${t.pickup} → ${t.drop} · ${t.vendorId ? L.vendorName(t.vendorId) : 'Company'}`, right: <StatusBadge status="Unassigned" />, to: `/trips/${t.id}` }))} /> },
    { id: 'util', title: 'Vehicle Utilization', size: 'md', render: () => <ChartCard title="Vehicle Utilization" description={`Active days / 26 – ${fmtMonth(MP)}`}><BarChartBox data={d.util} x="name" series={[{ key: 'utilization', label: 'Utilization %' }]} horizontal /></ChartCard> },
    { id: 'tripsTrend', title: 'Trips by Month', size: 'md', render: () => <ChartCard title="Trips by Month"><LineChartBox data={d.months.map((m) => ({ month: fmtMonth(m), Completed: db.trips.filter((t) => t.date.startsWith(m) && done(t)).length, Cancelled: db.trips.filter((t) => t.date.startsWith(m) && t.status === 'Cancelled').length }))} x="month" series={[{ key: 'Completed', label: 'Completed' }, { key: 'Cancelled', label: 'Cancelled', color: '#2b2b2b' }]} area /></ChartCard> },
    { id: 'topDrivers', title: 'Top drivers', size: 'sm', render: () => <ListWidget title="Top drivers" description={periodLabel} link="/earnings" empty="No completed trips yet" rows={d.topDrivers.map((x, i) => ({ key: x.id, primary: `${i + 1}. ${x.name}`, secondary: `${x.km.toLocaleString('en-IN')} km`, right: <b>{x.trips} trips</b>, to: `/drivers/${x.id}` }))} /> },
    { id: 'claims', title: 'Expense claims to review', size: 'sm', render: () => <ListWidget title={`Expense claims (${d.claims.length})`} link="/expenses" empty="No claims waiting" rows={d.claims.slice(0, 6).map((e) => ({ key: e.id, primary: `${e.category} · ${inr(e.amount)}`, secondary: `${e.driverId ? L.driverName(e.driverId) : L.vendorName(e.vendorId)} · ${fmtDate(e.date)}`, to: '/expenses' }))} /> },
    { id: 'owner', title: 'Vehicle Ownership', size: 'sm', render: () => <ChartCard title="Vehicle Ownership"><DonutChartBox data={d.own} /></ChartCard> },
    { id: 'att', title: 'Driver Attendance', size: 'md', render: () => <ChartCard title="Driver Attendance" description="Attendance % of working days"><LineChartBox data={d.attendanceTrend} x="month" series={[{ key: 'present', label: 'Attendance %' }]} /></ChartCard> },
    { id: 'maintCost', title: 'Maintenance Cost Trend', size: 'md', render: () => <ChartCard title="Maintenance Cost Trend"><BarChartBox data={d.months.map((m) => ({ month: fmtMonth(m), cost: sumBy(db.maintenance.filter((x) => x.status === 'Completed' && x.completionDate.startsWith(m)), maintenanceTotal) }))} x="month" series={[{ key: 'cost', label: 'Maintenance cost', color: '#f59e0b' }]} currency /></ChartCard> },
    { id: 'vendorPerf', title: 'Vendor Performance', size: 'md', render: () => <ChartCard title="Vendor Performance" description={`Accepted vs rejected – ${fmtMonth(MP)}`}><BarChartBox data={d.vendorPerf} x="name" series={[{ key: 'accepted', label: 'Accepted' }, { key: 'rejected', label: 'Rejected', color: '#2b2b2b' }]} stacked /></ChartCard> },
    { id: 'insExp', title: 'Insurance expirations', size: 'sm', render: () => <ListWidget title="Insurance expirations" link="/documents" rows={d.exp('Insurance').slice(0, 5).map(docRow)} /> },
    { id: 'fcExp', title: 'Fitness certificate expirations', size: 'sm', render: () => <ListWidget title="Fitness certificate expirations" link="/documents" rows={d.exp('Fitness Certificate').slice(0, 5).map(docRow)} /> },
    { id: 'dlExp', title: 'Driving licence expirations', size: 'sm', render: () => <ListWidget title="Driving licence expirations" link="/documents" rows={d.exp('Driving Licence').slice(0, 5).map(docRow)} /> },
    { id: 'reqs', title: 'Pending requisitions', size: 'sm', defaultHidden: true, render: () => <ListWidget title="Pending requisitions" link="/requisitions" rows={db.requisitions.filter((r) => ['Pending', 'Approved', 'Vehicle Allocated', 'Driver Allocated'].includes(r.status)).slice(0, 5).map((r) => ({ key: r.id, primary: `${r.reqCode} · ${r.requisitionFor}`, secondary: `${r.vehicleType} · ${fmtDate(r.date)}`, right: <StatusBadge status={r.status} />, to: '/requisitions' }))} /> },
    { id: 'vendorAppr', title: 'Pending vendor approvals', size: 'sm', defaultHidden: true, render: () => <ListWidget title="Pending vendor approvals" link="/vendors" rows={db.vendors.filter((v) => ['Submitted', 'Under Review', 'Documents Required'].includes(v.status)).map((v) => ({ key: v.id, primary: v.name, secondary: v.vendorType, right: <StatusBadge status={v.status} />, to: `/vendors/${v.id}` }))} /> },
    { id: 'services', title: 'Upcoming vehicle services', size: 'sm', defaultHidden: true, render: () => <ListWidget title="Upcoming vehicle services" link="/maintenance" rows={db.maintenance.filter((m) => m.status === 'Completed' && m.nextServiceDate && daysUntil(m.nextServiceDate) <= 30 && daysUntil(m.nextServiceDate) >= -7).sort((a, b) => a.nextServiceDate.localeCompare(b.nextServiceDate)).slice(0, 5).map((m) => ({ key: m.id, primary: L.vehicleReg(m.vehicleId), secondary: `Next service ${fmtDate(m.nextServiceDate)}`, right: <span className="text-xs text-gray-500">{daysUntil(m.nextServiceDate)} days</span>, to: '/maintenance' }))} /> },
    { id: 'stock', title: 'Low stock alerts', size: 'sm', defaultHidden: true, render: () => <ListWidget title="Low stock alerts" link="/inventory" rows={db.inventoryItems.filter(isLowStock).map((i) => ({ key: i.id, primary: i.name, secondary: `Reorder level ${i.reorderLevel} ${i.unit}`, right: <span className="font-semibold text-red-600">{i.availableStock} {i.unit}</span>, to: '/inventory' }))} /> },
    { id: 'activity', title: 'Recent activity', size: 'full', render: () => <Card><CardHeader title="Recent activity" description="From the audit log" /><CardBody><ActivityTimeline items={db.auditLogs.slice(0, 8).map((a) => ({ date: a.at, title: `${a.action} – ${a.module}`, by: a.user, details: a.recordLabel }))} /></CardBody></Card> },
  ];

  // ---------------- Operations ----------------
  const opsKpis: KpiDef[] = [
    { id: 'today', label: "Today's Trips", value: d.todayTrips.length, hint: `${d.todayTrips.filter(done).length} done`, icon: <CalendarClock />, tone: 'blue', to: '/trips' },
    { id: 'ongoing', label: 'Ongoing Trips', value: live.length, icon: <PlayCircle />, tone: 'sky', to: '/trips' },
    { id: 'unassigned', label: 'Awaiting Driver', value: d.unassigned.length, icon: <AlertTriangle />, tone: d.unassigned.length ? 'amber' : 'green', to: '/schedule' },
    { id: 'completed', label: 'Completed', value: d.cur.filter(done).length, hint: periodLabel, delta: paceChange(d.cur.filter(done).length, d.prev.filter(done).length, M), icon: <CheckCircle2 />, to: '/trips' },
    { id: 'cancelled', label: 'Cancelled', value: db.trips.filter((t) => t.date.startsWith(M) && t.status === 'Cancelled').length, hint: periodLabel, icon: <XCircle />, tone: 'red', to: '/trips' },
    { id: 'valerr', label: 'Validation Errors', value: db.trips.filter((t) => t.status === 'Validation Failed').length, icon: <AlertTriangle />, tone: 'red', to: '/trips' },
    { id: 'vehAvail', label: 'Vehicles Available', value: `${count((v) => v.status === 'Available')} / ${d.vehicles.length}`, icon: <Car />, to: '/vehicles' },
    { id: 'drvAvail', label: 'Drivers Present Today', value: db.drivers.filter((x) => db.attendance.some((a) => a.personId === x.id && a.date === T && (a.status === 'Present' || a.status === 'On Duty'))).length, icon: <UserCheck />, to: '/attendance' },
    { id: 'alloc', label: 'Pending Allocations', value: db.requisitions.filter((r) => ['Approved', 'Vehicle Allocated', 'Driver Allocated'].includes(r.status)).length, icon: <ClipboardList />, tone: 'amber', to: '/requisitions' },
    { id: 'uploads', label: 'Trips Uploaded', value: db.trips.filter((t) => t.source === 'Upload' && t.date.startsWith(M)).length, hint: periodLabel, icon: <Upload />, tone: 'sky', to: '/trips/upload', defaultHidden: true },
  ];
  const opsWidgets: WidgetDef[] = [
    { id: 'schedule', title: "Today's schedule", size: 'lg', render: () => <ListWidget title="Today's schedule" link="/trips" empty="No trips scheduled today" rows={d.todayTrips.sort((a, b) => a.startTime.localeCompare(b.startTime)).slice(0, 10).map((t) => ({ key: t.id, primary: `${t.startTime} · ${L.vehicleReg(t.vehicleId)} · ${L.driverName(t.driverId)}`, secondary: `${t.tripCode} · ${t.pickup} → ${t.drop} · ${L.customerName(t.customerId)}`, right: <StatusBadge status={t.status} />, to: `/trips/${t.id}` }))} /> },
    { id: 'fleet', title: 'Fleet status', size: 'sm', render: () => <ChartCard title="Fleet status" height={300}><DonutChartBox data={Object.entries(groupBy(d.vehicles, (v) => v.status)).map(([name, arr]) => ({ name, value: arr.length }))} /></ChartCard> },
    { id: 'live', title: 'Live trips', size: 'md', render: mgmtWidgets.find((w) => w.id === 'live')!.render },
    { id: 'unassigned', title: 'Trips awaiting a driver', size: 'md', render: mgmtWidgets.find((w) => w.id === 'unassigned')!.render },
    { id: 'alerts', title: 'Trip alerts', size: 'md', render: mgmtWidgets.find((w) => w.id === 'alerts')!.render },
    { id: 'byHour', title: 'Trips by start hour', size: 'md', render: () => <ChartCard title="Trips by start hour" description={periodLabel}><BarChartBox data={Object.entries(groupBy(d.cur, (t) => t.startTime.slice(0, 2))).sort(([a], [b]) => a.localeCompare(b)).map(([h, ts]) => ({ hour: `${h}:00`, trips: ts.length }))} x="hour" series={[{ key: 'trips', label: 'Trips' }]} /></ChartCard> },
  ];

  // ---------------- Finance ----------------
  const pendingReimb = db.expenses.filter((e) => e.reimbursable && e.status === 'Approved' && e.reimbursementStatus !== 'Paid');
  const finKpis: KpiDef[] = [
    { id: 'rev', label: 'Revenue (6 months)', value: inrCompact(sumBy(d.mf, (m) => m.revenue)), spark: sparkRev, icon: <IndianRupee /> },
    { id: 'exp', label: 'Expenses (6 months)', value: inrCompact(sumBy(d.mf, (m) => m.expenses)), spark: sparkExp, icon: <TrendingDown />, tone: 'red' },
    { id: 'inv', label: 'Invoiced', value: inrCompact(sumBy(db.invoices.filter((i) => i.status !== 'Cancelled'), (i) => i.total)), hint: `${db.invoices.length} invoices`, icon: <FileText />, tone: 'blue', to: '/invoices' },
    { id: 'coll', label: 'Collections', value: inrCompact(sumBy(db.invoices, invoicePaid)), icon: <Receipt />, to: '/invoices' },
    { id: 'vpay', label: 'Vendor Payables', value: inrCompact(d.fin.vendorPayables), icon: <Scale />, tone: 'amber', to: '/settlements' },
    { id: 'vpaid', label: 'Vendor Payments', value: inrCompact(sumBy(db.settlements, settlementPaid)), icon: <Handshake />, tone: 'violet', to: '/payments' },
    { id: 'reimb', label: 'Reimbursements Due', value: inr(sumBy(pendingReimb, (e) => e.amount)), hint: `${pendingReimb.length} claims`, icon: <CreditCard />, tone: 'violet', to: '/expenses' },
    { id: 'adv', label: 'Outstanding Advances', value: inrCompact(d.fin.advancesOutstanding), icon: <HandCoins />, tone: 'amber', to: '/advances' },
    { id: 'bank', label: 'Bank Balance', value: inrCompact(d.fin.bankBalance), hint: `Cash ${inr(d.fin.cashBalance)}`, icon: <Landmark />, tone: 'sky', to: '/finance' },
    { id: 'drvPay', label: 'Driver Payroll (net, all runs)', value: inrCompact(sumBy(db.payslips.filter((p) => p.personType === 'driver'), (p) => p.net)), icon: <Wallet />, tone: 'blue', to: '/payroll', defaultHidden: true },
    { id: 'maint', label: 'Maintenance Spend', value: inrCompact(sumBy(db.maintenance.filter((m) => m.status === 'Completed'), maintenanceTotal)), icon: <Wrench />, tone: 'amber', to: '/maintenance', defaultHidden: true },
  ];
  const finWidgets: WidgetDef[] = [
    { id: 'mix', title: 'Expense mix by month', size: 'lg', render: () => <ChartCard title="Expense mix by month"><BarChartBox data={d.mf.map((m) => ({ month: fmtMonth(m.month), Fuel: m.fuel, Maintenance: m.maintenance, Payroll: m.payroll, Vendors: m.vendorPayable, Other: m.otherExpenses }))} x="month" series={['Fuel', 'Maintenance', 'Payroll', 'Vendors', 'Other'].map((k) => ({ key: k, label: k }))} currency stacked /></ChartCard> },
    { id: 'banks', title: 'Bank accounts', size: 'sm', render: () => <ListWidget title="Bank accounts" link="/finance" rows={db.bankAccounts.map((a) => ({ key: a.id, primary: a.bankName, secondary: a.accountName, right: <span className="font-semibold">{inr(accountBalance(a, db.bankTxns))}</span> }))} /> },
    { id: 'topInv', title: 'Top outstanding invoices', size: 'md', render: () => <ListWidget title="Top outstanding invoices" link="/invoices" rows={db.invoices.filter((i) => invoiceOutstanding(i) > 0).sort((a, b) => invoiceOutstanding(b) - invoiceOutstanding(a)).slice(0, 5).map((i) => ({ key: i.id, primary: i.invoiceNumber, secondary: `${L.customerName(i.customerId)} · due ${fmtDate(i.dueDate)}`, right: inr(invoiceOutstanding(i)), to: `/invoices/${i.id}` }))} /> },
    { id: 'setOut', title: 'Vendor settlements outstanding', size: 'md', render: () => <ListWidget title="Vendor settlements outstanding" link="/settlements" rows={db.settlements.filter((s) => settlementOutstanding(s) > 0).slice(0, 5).map((s) => ({ key: s.id, primary: `${s.settlementCode} · ${L.vendorName(s.vendorId)}`, secondary: fmtMonth(s.month), right: <div><p>{inr(settlementOutstanding(s))}</p><StatusBadge status={s.status} /></div>, to: `/settlements/${s.id}` }))} /> },
    { id: 'recent', title: 'Recent transactions', size: 'md', render: () => <ListWidget title="Recent transactions" link="/finance" rows={[...db.bankTxns].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6).map((t) => ({ key: t.id, primary: t.description, secondary: `${t.txnCode} · ${fmtDate(t.date)}`, right: <span className={t.direction === 'Credit' ? 'font-medium text-brand-700' : 'font-medium text-red-600'}>{t.direction === 'Credit' ? '+' : '−'}{inr(t.amount)}</span> }))} /> },
    { id: 'claims', title: 'Expense claims to review', size: 'md', render: mgmtWidgets.find((w) => w.id === 'claims')!.render },
  ];

  const sos = d.alerts.filter((n) => n.type === 'danger').length;
  const hero = (
    <DashboardHero
      title={me?.name ?? 'Superadmin'}
      subtitle={`Karunadu operations overview · ${fmtDate(new Date())}`}
      actions={<>
        <Link to="/schedule"><Button variant="outline" size="sm"><Sparkles /> Schedule drivers</Button></Link>
        <Link to="/trips/upload"><Button variant="outline" size="sm"><Upload /> Upload trips</Button></Link>
        <Link to="/invoices"><Button variant="outline" size="sm"><FileSpreadsheet /> Invoices</Button></Link>
        <Link to="/approvals"><Button variant="outline" size="sm"><CheckSquare /> Approvals ({d.approvals.length})</Button></Link>
      </>}
      highlights={[
        { label: 'Live trips', value: live.length },
        { label: 'Awaiting driver', value: d.unassigned.length, tone: d.unassigned.length ? 'warn' : 'ok' },
        { label: 'Pending approvals', value: d.approvals.length, tone: d.approvals.length > 10 ? 'warn' : 'ok' },
        { label: 'SOS / breakdown alerts', value: <span className="inline-flex items-center gap-1">{sos > 0 && <Siren className="h-4 w-4" />}{sos}</span>, tone: sos ? 'bad' : 'ok' },
      ]}
    />
  );

  return (
    <div>
      {hero}
      <Tabs tabs={[
        { key: 'mgmt', label: 'Management', content: <DashboardShell dashKey="admin-mgmt" toolbar={toolbar} kpis={mgmtKpis} widgets={mgmtWidgets} /> },
        { key: 'ops', label: 'Operations', content: <DashboardShell dashKey="admin-ops" toolbar={toolbar} kpis={opsKpis} widgets={opsWidgets} kpiCols={5} /> },
        { key: 'fin', label: 'Finance', content: <DashboardShell dashKey="admin-fin" toolbar={toolbar} kpis={finKpis} widgets={finWidgets} kpiCols={5} /> },
      ]} />
    </div>
  );
}
