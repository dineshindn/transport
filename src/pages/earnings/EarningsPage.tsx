import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, CheckCircle2, Gauge, HandCoins, IndianRupee, Printer, Truck, Wallet } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Notice } from '@/components/common/Notice';
import { DataTable } from '@/components/tables/DataTable';
import { ChartCard, BarChartBox, LineChartBox } from '@/components/charts/Charts';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { advanceBalance } from '@/utils/calculations';
import { currentMonth, datesOfMonth, lastMonths } from '@/utils/dates';
import { fmtDate, fmtMonth, inr } from '@/utils/formatting';
import { groupBy, sumBy } from '@/utils/id';
import { DONE_TRIP, driverMonth, type TripEarning } from '@/utils/driverEarnings';
import type { Attendance } from '@/types';

const DAY_TONE: Record<string, string> = {
  Present: 'bg-brand-500 text-white', 'On Duty': 'bg-brand-400 text-white', 'Half Day': 'bg-amber-300', Absent: 'bg-red-400 text-white',
  'Paid Leave': 'bg-sky-300', 'Unpaid Leave': 'bg-orange-300', 'Weekly Off': 'bg-gray-200', Holiday: 'bg-violet-200',
};

export default function EarningsPage() {
  const { db } = useData();
  const { role, scope, driverId: myId } = useScope();
  const L = useLookups();
  const drivers = scope('drivers', db.drivers);
  const [driverId, setDriverId] = useState(role === 'driver' ? myId : drivers[0]?.id ?? '');
  const months = lastMonths(6).reverse();
  const [month, setMonth] = useState(currentMonth());
  const driver = db.drivers.find((d) => d.id === driverId && drivers.some((x) => x.id === d.id));

  const dm = useMemo(() => (driver ? driverMonth(db, driver.id, month) : null), [db, driver, month]);
  const trend = useMemo(() => (driver ? lastMonths(6).map((m) => { const x = driverMonth(db, driver.id, m); return { month: fmtMonth(m), Gross: x.gross, Net: x.net, Trips: x.completed.length, Km: x.km, Days: x.attendance.workedDays }; }) : []), [db, driver]);

  if (!driver || !dm) return <div><PageHeader title="Earnings" icon={<IndianRupee />} /><Notice tone="warning">No driver available.</Notice></div>;

  const allTrips = db.trips.filter((t) => t.driverId === driver.id && DONE_TRIP(t));
  const vehicles = Object.entries(groupBy(allTrips, (t) => t.vehicleId ?? '—')).map(([vid, ts]) => {
    const sorted = [...ts].sort((a, b) => a.date.localeCompare(b.date));
    const v = db.vehicles.find((x) => x.id === vid);
    return { id: vid, reg: v?.regNumber ?? '—', model: v?.name ?? '', category: v?.category ?? '', owner: v?.vendorId ? L.vendorName(v.vendorId) : 'Company', trips: ts.length, km: sumBy(ts, (t) => t.distanceKm), monthTrips: ts.filter((t) => t.date.startsWith(month)).length, first: sorted[0].date, last: sorted[sorted.length - 1].date, current: v?.driverId === driver.id || driver.vehicleId === vid };
  }).sort((a, b) => b.last.localeCompare(a.last));
  const payslips = db.payslips.filter((p) => p.personType === 'driver' && p.personId === driver.id).sort((a, b) => b.month.localeCompare(a.month));
  const advances = db.advances.filter((a) => a.driverId === driver.id);
  const paidOut = sumBy(payslips.filter((p) => p.paymentStatus === 'Paid'), (p) => p.net);
  const att = dm.attendance;
  const attByDate: Record<string, Attendance> = Object.fromEntries(db.attendance.filter((a) => a.personType === 'driver' && a.personId === driver.id && a.date.startsWith(month)).map((a) => [a.date, a]));
  const days = datesOfMonth(month);
  const firstDow = (new Date(`${days[0]}T00:00:00`).getDay() + 6) % 7;
  const vendorPaid = !!driver.vendorId && dm.structure?.payrollBy !== 'Company';

  return (
    <div>
      <PageHeader
        title={role === 'driver' ? 'My Earnings' : `Earnings · ${driver.name}`}
        description="Trip-wise earnings, salary, attendance, payouts and vehicles driven"
        icon={<IndianRupee />}
        actions={<>
          {role !== 'driver' && <div className="w-56"><Select aria-label="Driver" value={driverId} onChange={(e) => setDriverId(e.target.value)} options={drivers.map((d) => ({ value: d.id, label: `${d.name} (${d.driverCode})` }))} /></div>}
          <div className="w-40"><Select aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)} options={months.map((m) => ({ value: m, label: fmtMonth(m) }))} /></div>
          <Button variant="outline" onClick={() => window.print()}><Printer /> Statement</Button>
        </>}
      />
      <div className="print-only mb-3 text-sm">{db.settings.company.name} · Earnings statement · {driver.name} ({driver.driverCode}) · {fmtMonth(month)}</div>

      {vendorPaid && <Notice className="mb-4">{driver.name} is a {L.vendorName(driver.vendorId)} driver – salary is paid by the vendor. Figures below are estimates from the salary structure on record.</Notice>}

      <StatGrid cols={6}>
        <StatCard label={dm.source === 'Payslip' ? 'Gross pay' : 'Estimated gross'} value={inr(dm.gross)} hint={dm.source === 'Payslip' ? 'Final (payslip)' : dm.source === 'Estimate' ? 'Live estimate – month open' : 'No salary structure'} icon={<IndianRupee />} />
        <StatCard label={dm.source === 'Payslip' ? 'Net pay' : 'Estimated net'} value={inr(dm.net)} hint={dm.payslip ? dm.payslip.paymentStatus : 'After deductions'} icon={<Wallet />} tone="blue" />
        <StatCard label="Trips completed" value={dm.completed.length} hint={`${dm.trips.filter((t) => t.status === 'Cancelled').length} cancelled`} icon={<CheckCircle2 />} tone="sky" />
        <StatCard label="Km driven" value={dm.km.toLocaleString('en-IN')} hint={dm.completed.length ? `${Math.round(dm.km / dm.completed.length)} km / trip` : undefined} icon={<Gauge />} tone="violet" />
        <StatCard label="Days present" value={att.workedDays} hint={att.pending ? `${att.pending} awaiting approval (paid once approved) · ${att.absent} absent` : `${att.absent} absent · ${att.paidLeave + att.unpaidLeave} leave · ${att.overtimeHours} OT hrs`} icon={<CalendarCheck />} />
        <StatCard label="Advance balance" value={inr(sumBy(advances, advanceBalance))} hint={`Paid out to date ${inr(paidOut)}`} icon={<HandCoins />} tone="amber" to="/advances" />
      </StatGrid>

      <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-1">
          <CardHeader title={`Pay breakdown · ${fmtMonth(month)}`} actions={<Badge tone={dm.source === 'Payslip' ? 'green' : 'amber'}>{dm.source === 'Payslip' ? 'Final' : dm.source === 'Estimate' ? 'Estimate' : '—'}</Badge>} />
          <CardBody className="space-y-3 text-sm">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Earnings</p>
              {dm.earnings.length === 0 && <p className="text-gray-500">—</p>}
              {dm.earnings.map((l) => <div key={l.label} className="flex justify-between py-0.5"><span className="text-gray-700">{l.label}{l.note && <span className="block text-xs text-gray-400">{l.note}</span>}</span><span className="font-medium">{inr(l.amount)}</span></div>)}
              <div className="mt-1 flex justify-between border-t border-gray-100 pt-1 font-semibold"><span>Gross</span><span>{inr(dm.gross)}</span></div>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Deductions</p>
              {dm.deductions.length === 0 && <p className="text-gray-500">None</p>}
              {dm.deductions.map((l) => <div key={l.label} className="flex justify-between py-0.5"><span className="text-gray-700">{l.label}{l.note && <span className="block text-xs text-gray-400">{l.note}</span>}</span><span className="font-medium text-red-600">−{inr(l.amount)}</span></div>)}
            </div>
            <div className="flex justify-between rounded-lg bg-brand-50 px-3 py-2 text-base font-semibold text-brand-800"><span>Net pay</span><span>{inr(dm.net)}</span></div>
            {dm.payslip && <Link to={`/payroll/payslip/${dm.payslip.id}`} className="block text-center text-sm font-medium text-brand-700 hover:underline">Open payslip</Link>}
          </CardBody>
        </Card>
        <ChartCard title="Earnings trend" description="Gross vs net – last 6 months">
          <BarChartBox data={trend} x="month" series={[{ key: 'Gross', label: 'Gross' }, { key: 'Net', label: 'Net', color: '#2563eb' }]} currency />
        </ChartCard>
        <ChartCard title="Work trend" description="Trips completed and days present">
          <LineChartBox data={trend} x="month" series={[{ key: 'Trips', label: 'Trips' }, { key: 'Days', label: 'Days present', color: '#f59e0b' }]} />
        </ChartCard>
      </div>

      <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title={`Trip-wise earnings · ${fmtMonth(month)}`} description="Pay attributed per trip from the salary structure + trip incentives (night trips etc.)" />
          <DataTable<TripEarning>
            compact
            data={dm.tripEarnings}
            exportName={`earnings-${driver.driverCode}-${month}`}
            pageSize={10}
            initialSort={{ key: 'date', desc: true }}
            columns={[
              { key: 'date', header: 'Date', value: (r) => r.trip.date, cell: (r) => <div><p>{fmtDate(r.trip.date)}</p><p className="text-xs text-gray-500">{r.trip.startTime}</p></div> },
              { key: 'trip', header: 'Trip', value: (r) => r.trip.tripCode, cell: (r) => <Link to={`/trips/${r.trip.id}`} className="font-medium text-brand-700 hover:underline">{r.trip.tripCode}</Link> },
              { key: 'route', header: 'Pickup → drop', value: (r) => `${r.trip.pickup} → ${r.trip.drop}` },
              { key: 'vehicle', header: 'Vehicle', value: (r) => L.vehicleReg(r.trip.vehicleId) },
              { key: 'km', header: 'Km', align: 'right', value: (r) => r.trip.distanceKm },
              { key: 'pay', header: 'Trip pay', align: 'right', value: (r) => r.pay, cell: (r) => <span title={r.basis}>{inr(r.pay)}</span> },
              { key: 'incentive', header: 'Incentive', align: 'right', value: (r) => r.incentive, cell: (r) => (r.incentive ? inr(r.incentive) : '—') },
              { key: 'total', header: 'Total', align: 'right', value: (r) => r.pay + r.incentive, cell: (r) => <b>{inr(r.pay + r.incentive)}</b> },
            ]}
            footer={dm.tripEarnings.length ? <div className="flex flex-wrap justify-end gap-6 px-4 py-2 text-sm"><span>{dm.tripEarnings.length} trips · {dm.km} km</span><span>Trip pay <b>{inr(sumBy(dm.tripEarnings, (r) => r.pay))}</b></span><span>Incentives <b>{inr(dm.tripIncentives)}</b></span></div> : undefined}
          />
        </Card>

        <Card>
          <CardHeader title={`Attendance · ${fmtMonth(month)}`} description={`${att.present} present · ${att.halfDay} half · ${att.absent} absent · ${att.paidLeave} paid leave · ${att.overtimeHours} OT hrs`} />
          <CardBody>
            <div className="grid grid-cols-7 gap-1 text-center text-[11px]">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <div key={i} className="font-semibold text-gray-400">{d}</div>)}
              {Array.from({ length: firstDow }, (_, i) => <div key={`b${i}`} />)}
              {days.map((d) => { const a = attByDate[d]; return <div key={d} title={a ? `${fmtDate(d)}: ${a.status}${a.overtimeHours ? ` · OT ${a.overtimeHours}h` : ''}` : `${fmtDate(d)}: not marked`} className={`flex h-8 items-center justify-center rounded ${a ? DAY_TONE[a.status] ?? 'bg-gray-100' : 'bg-gray-50 text-gray-300'}`}>{Number(d.slice(8))}</div>; })}
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-gray-600">{Object.entries(DAY_TONE).map(([k, c]) => <span key={k} className="flex items-center gap-1"><i className={`inline-block h-2.5 w-2.5 rounded ${c}`} />{k}</span>)}</div>
            <Link to="/attendance" className="mt-3 block text-sm font-medium text-brand-700 hover:underline">Attendance details</Link>
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Vehicles driven" description={`${vehicles.length} vehicle(s) across ${allTrips.length} completed trips`} />
          <DataTable
            compact
            data={vehicles}
            exportName={`vehicles-driven-${driver.driverCode}`}
            columns={[
              { key: 'reg', header: 'Vehicle', cell: (v) => <div><Link to={`/vehicles/${v.id}`} className="font-medium text-brand-700 hover:underline">{v.reg}</Link>{v.current && <Badge tone="green" className="ml-1">Current</Badge>}<p className="text-xs text-gray-500">{v.model} · {v.category}</p></div> },
              { key: 'owner', header: 'Owner' },
              { key: 'monthTrips', header: `Trips (${fmtMonth(month).split(' ')[0]})`, align: 'right' },
              { key: 'trips', header: 'Total trips', align: 'right' },
              { key: 'km', header: 'Total km', align: 'right', cell: (v) => v.km.toLocaleString('en-IN') },
              { key: 'last', header: 'Last driven', cell: (v) => fmtDate(v.last) },
            ]}
          />
        </Card>
        <Card>
          <CardHeader title="Payout history" description="Salary payments credited to your bank account" actions={<Link to="/payments" className="text-xs font-medium text-brand-700 hover:underline">All payments</Link>} />
          <DataTable
            compact
            data={payslips}
            exportName={`payouts-${driver.driverCode}`}
            emptyTitle={vendorPaid ? 'Salary is paid by your vendor' : 'No payslips yet'}
            columns={[
              { key: 'month', header: 'Month', cell: (p) => <Link to={`/payroll/payslip/${p.id}`} className="font-medium text-brand-700 hover:underline">{fmtMonth(p.month)}</Link> },
              { key: 'presentDays', header: 'Days', align: 'right' },
              { key: 'gross', header: 'Gross', align: 'right', cell: (p) => inr(p.gross) },
              { key: 'totalDeductions', header: 'Deductions', align: 'right', cell: (p) => inr(p.totalDeductions) },
              { key: 'net', header: 'Net', align: 'right', cell: (p) => <b>{inr(p.net)}</b> },
              { key: 'paymentStatus', header: 'Status', cell: (p) => <div><StatusBadge status={p.paymentStatus} />{p.paidOn && <p className="text-xs text-gray-500">{fmtDate(p.paidOn)}</p>}</div> },
            ]}
          />
        </Card>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-gray-500"><Truck className="h-3.5 w-3.5" />Trip pay is an attribution of your salary structure to individual trips for transparency; the payslip remains the official figure.</p>
    </div>
  );
}
