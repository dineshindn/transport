import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarRange, ChevronLeft, ChevronRight, IdCard, Printer, Sparkles, UserPlus, Users, Wand2, AlertTriangle, CalendarClock, Phone } from 'lucide-react';
import { toast } from 'sonner';
import { addDays, format, parseISO, startOfWeek } from 'date-fns';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { useDialogs } from '@/components/common/DialogsProvider';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Notice } from '@/components/common/Notice';
import { DataTable } from '@/components/tables/DataTable';
import { Tabs } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Checkbox, Input, Label, Select } from '@/components/ui/input';
import { applyAssignments, autoSchedule, driverAvailability, needsAssignment, overlaps, vehicleUsable, type SchedulePlan } from '@/services/mock/scheduler';
import { buildTripPlan } from '@/utils/tripPlan';
import { expiryState } from '@/utils/calculations';
import type { Trip } from '@/types';
import { iso, todayISO } from '@/utils/dates';
import { fmtDate } from '@/utils/formatting';

const CHIP: Record<string, string> = {
  Completed: 'bg-brand-50 text-brand-800 border-brand-200', Invoiced: 'bg-brand-50 text-brand-800 border-brand-200', 'In Progress': 'bg-blue-50 text-blue-800 border-blue-200',
  Assigned: 'bg-sky-50 text-sky-800 border-sky-200', Approved: 'bg-amber-50 text-amber-800 border-amber-200', Cancelled: 'bg-gray-50 text-gray-400 border-gray-200 line-through',
};

export default function SchedulePage() {
  const { db, run } = useData();
  const { role, vendorId: myVendor } = useScope();
  const L = useLookups();
  const { prompt, confirm } = useDialogs();
  const isVendor = role === 'vendor';
  const [owner, setOwner] = useState<string>(isVendor ? myVendor : 'ven-1');
  const vendorId = owner === 'company' ? null : owner;
  const [weekStart, setWeekStart] = useState(() => iso(startOfWeek(new Date(), { weekStartsOn: 1 })));
  const [plan, setPlan] = useState<SchedulePlan | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [sheetDate, setSheetDate] = useState(todayISO());

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => iso(addDays(parseISO(weekStart), i))), [weekStart]);
  const weekEnd = days[6];
  const drivers = db.drivers.filter((d) => (vendorId ? d.vendorId === vendorId : !d.vendorId) && d.status === 'Active');
  const vehicles = db.vehicles.filter((v) => (vendorId ? v.vendorId === vendorId : !v.vendorId));
  const ownTrips = db.trips.filter((t) => (vendorId ? t.vendorId === vendorId : !t.vendorId));
  const weekTrips = ownTrips.filter((t) => t.date >= weekStart && t.date <= weekEnd);
  const T = todayISO();
  const pending = ownTrips.filter((t) => t.date >= T && needsAssignment(t)).sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));

  const runAuto = (list: Trip[]) => {
    if (!list.length) { toast.info('Nothing to schedule – every upcoming trip has a driver'); return; }
    const p = autoSchedule(db, { vendorId }, list);
    setPlan(p);
    setPicked(new Set(p.assignments.map((a) => a.tripId)));
  };
  const apply = () => {
    if (!plan) return;
    const chosen = plan.assignments.filter((a) => picked.has(a.tripId));
    run((tx) => applyAssignments(tx, chosen, isVendor));
    toast.success(`${chosen.length} trip(s) scheduled · drivers notified`);
    setPlan(null);
  };

  const manualAssign = async (t: Trip) => {
    const opts = drivers.map((d) => { const av = driverAvailability(db, d, t.date); const clash = db.trips.some((x) => x.id !== t.id && x.driverId === d.id && x.date === t.date && x.status !== 'Cancelled' && overlaps(x, t)); return { value: d.id, label: `${d.name}${!av.ok ? ` – ${av.reason}` : clash ? ' – overlapping trip' : ''}` }; });
    const v = await prompt({
      title: `Assign ${t.tripCode}`, description: `${fmtDate(t.date)} ${t.startTime}–${t.endTime} · ${t.pickup} → ${t.drop} · ${t.passengers} pax · ${t.billingCategory}`, submitLabel: 'Assign',
      defaults: { driverId: t.driverId ?? '', vehicleId: t.vehicleId ?? '' },
      fields: [
        { name: 'driverId', label: 'Driver', type: 'select', required: true, options: opts },
        { name: 'vehicleId', label: 'Vehicle', type: 'select', required: true, options: vehicles.map((x) => ({ value: x.id, label: `${x.regNumber} · ${x.category} · ${x.seats} seats${!vehicleUsable(x).ok ? ` – ${x.status}` : ''}` })) },
      ],
    });
    if (!v) return;
    const d = drivers.find((x) => x.id === v.driverId)!;
    const veh = vehicles.find((x) => x.id === v.vehicleId)!;
    const problems = [
      !driverAvailability(db, d, t.date).ok && `${d.name}: ${driverAvailability(db, d, t.date).reason}`,
      db.trips.some((x) => x.id !== t.id && x.driverId === d.id && x.date === t.date && x.status !== 'Cancelled' && overlaps(x, t)) && `${d.name} has an overlapping trip`,
      !vehicleUsable(veh).ok && `${veh.regNumber} is ${veh.status}`,
      veh.seats < t.passengers && `${veh.regNumber} has only ${veh.seats} seats for ${t.passengers} passengers`,
      db.trips.some((x) => x.id !== t.id && x.vehicleId === veh.id && x.date === t.date && x.status !== 'Cancelled' && overlaps(x, t)) && `${veh.regNumber} is booked in that window`,
    ].filter(Boolean) as string[];
    if (problems.length && !(await confirm({ title: 'Assign anyway?', description: problems.join(' · '), danger: true, confirmLabel: 'Assign anyway' }))) return;
    run((tx) => applyAssignments(tx, [{ tripId: t.id, driverId: d.id, vehicleId: veh.id, note: 'Manual' }], isVendor));
    toast.success(`${t.tripCode} → ${d.name} / ${veh.regNumber}`);
  };

  const sheetTrips = ownTrips.filter((t) => t.date === sheetDate && t.status !== 'Cancelled' && t.driverId).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const sheetDrivers = drivers.filter((d) => sheetTrips.some((t) => t.driverId === d.id));

  const roster = (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <th className="w-48 px-3 py-2">Driver</th>
              {days.map((d) => <th key={d} className={`px-2 py-2 ${d === T ? 'bg-brand-50 text-brand-800' : ''}`}>{format(parseISO(d), 'EEE dd MMM')}</th>)}
            </tr>
          </thead>
          <tbody>
            {drivers.map((d) => (
              <tr key={d.id} className="border-b border-gray-100 align-top">
                <td className="px-3 py-2">
                  <Link to={`/drivers/${d.id}`} className="font-medium text-gray-900 hover:text-brand-700">{d.name}</Link>
                  <p className="text-xs text-gray-500">{L.vehicleReg(d.vehicleId)} · {weekTrips.filter((t) => t.driverId === d.id && t.status !== 'Cancelled').length} trips</p>
                </td>
                {days.map((day) => {
                  const av = driverAvailability(db, d, day);
                  const list = weekTrips.filter((t) => t.driverId === d.id && t.date === day).sort((a, b) => a.startTime.localeCompare(b.startTime));
                  return (
                    <td key={day} className={`px-1.5 py-1.5 ${day === T ? 'bg-brand-50/40' : ''}`}>
                      {!av.ok && <div className="mb-1 rounded border border-dashed border-red-200 bg-red-50 px-1.5 py-0.5 text-[11px] text-red-700">{av.reason}</div>}
                      <div className="space-y-1">{list.map((t) => (
                        <Link key={t.id} to={`/trips/${t.id}`} title={`${t.tripCode} · ${t.pickup} → ${t.drop} · ${t.status}`} className={`block truncate rounded border px-1.5 py-0.5 text-[11px] ${CHIP[t.status] ?? 'bg-white border-gray-200'}`}>
                          <b>{t.startTime}</b> {t.tripType === 'Drop' ? '↓' : '↑'} {t.tripType === 'Drop' ? t.drop : t.pickup}
                        </Link>
                      ))}</div>
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr className="bg-amber-50/50 align-top">
              <td className="px-3 py-2 font-medium text-amber-800">Unassigned</td>
              {days.map((day) => {
                const list = weekTrips.filter((t) => t.date === day && needsAssignment(t));
                return <td key={day} className="px-1.5 py-1.5"><div className="space-y-1">{list.map((t) => <button key={t.id} type="button" onClick={() => manualAssign(t)} className="block w-full truncate rounded border border-amber-300 bg-white px-1.5 py-0.5 text-left text-[11px] text-amber-800 hover:bg-amber-100" title="Click to assign"><b>{t.startTime}</b> {t.tripCode}</button>)}</div></td>;
              })}
            </tr>
          </tbody>
        </table>
      </div>
      {drivers.length === 0 && <CardBody><Notice tone="warning">No active drivers registered for this {vendorId ? 'vendor' : 'fleet'}.</Notice></CardBody>}
    </Card>
  );

  const unassignedTab = (
    <DataTable
      data={pending}
      exportName="unassigned-trips"
      toolbar={<Button onClick={() => runAuto(pending)}><Wand2 /> Auto-schedule all ({pending.length})</Button>}
      emptyTitle="Every upcoming trip has a driver"
      columns={[
        { key: 'tripCode', header: 'Trip', cell: (t) => <Link to={`/trips/${t.id}`} className="font-medium text-brand-700 hover:underline">{t.tripCode}</Link> },
        { key: 'date', header: 'When', cell: (t) => <div><p>{fmtDate(t.date)}</p><p className="text-xs text-gray-500">{t.startTime}–{t.endTime}</p></div> },
        { key: 'route', header: 'Pickup → drop', value: (t) => `${t.pickup} → ${t.drop}`, cell: (t) => <div><p>{t.pickup} → {t.drop}</p><p className="text-xs text-gray-500">{t.tripType} · {L.customerName(t.customerId)}</p></div> },
        { key: 'passengers', header: 'Pax', align: 'right' },
        { key: 'billingCategory', header: 'Cat.' },
        { key: 'missing', header: 'Needs', value: (t) => [!t.driverId && 'Driver', !t.vehicleId && 'Vehicle'].filter(Boolean).join(' + ') },
        { key: 'acceptance', header: 'Acceptance', cell: (t) => <StatusBadge status={t.acceptance} /> },
      ]}
      rowActions={(t) => <Button size="sm" variant="outline" onClick={() => manualAssign(t)}><UserPlus /> Assign</Button>}
    />
  );

  const sheet = (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-end gap-3">
        <div><Label htmlFor="sheet-date">Date</Label><Input id="sheet-date" type="date" value={sheetDate} onChange={(e) => setSheetDate(e.target.value)} /></div>
        <Button variant="outline" onClick={() => window.print()}><Printer /> Print pickup sheet</Button>
        <p className="text-sm text-gray-500">{sheetTrips.length} trips · {sheetDrivers.length} drivers · {sheetTrips.reduce((n, t) => n + t.passengers, 0)} passengers</p>
      </div>
      <div className="print-only mb-2 text-sm font-semibold">Pickup & drop sheet · {vendorId ? L.vendorName(vendorId) : db.settings.company.name} · {fmtDate(sheetDate)}</div>
      {sheetDrivers.length === 0 && <Notice>No assigned trips on {fmtDate(sheetDate)}.</Notice>}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {sheetDrivers.map((d) => (
          <Card key={d.id} className="break-inside-avoid">
            <CardHeader title={d.name} description={<span className="flex items-center gap-2"><Phone className="h-3 w-3" />{d.mobile} · {d.driverCode}</span>} />
            <CardBody className="space-y-4">
              {sheetTrips.filter((t) => t.driverId === d.id).map((t) => {
                const p = buildTripPlan(t, t.routeId ? db.routes.find((r) => r.id === t.routeId) : null);
                return (
                  <div key={t.id} className="rounded-lg border border-gray-200">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 bg-gray-50 px-3 py-2 text-sm">
                      <span><b>{t.startTime}</b> · <Link to={`/trips/${t.id}`} className="text-brand-700 hover:underline">{t.tripCode}</Link> · {t.tripType} · {L.vehicleReg(t.vehicleId)}</span>
                      <StatusBadge status={t.status} />
                    </div>
                    <ol className="divide-y divide-gray-100 text-sm">
                      {p.stops.map((s) => (
                        <li key={s.index} className="flex gap-3 px-3 py-1.5">
                          <span className="w-12 shrink-0 tabular-nums text-gray-500">{s.eta}</span>
                          <div className="min-w-0"><p className="font-medium">{s.name} <span className="text-xs font-normal text-gray-400">{s.kind}</span></p>{s.passengers.length > 0 && <p className="text-xs text-gray-600">{s.passengers.map((x) => `${x.name} (${x.phone})`).join(' · ')}</p>}</div>
                        </li>
                      ))}
                    </ol>
                  </div>
                );
              })}
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );

  const driversTab = (
    <DataTable
      data={db.drivers.filter((d) => (vendorId ? d.vendorId === vendorId : !d.vendorId))}
      exportName="drivers-availability"
      toolbar={<Link to="/drivers"><Button variant="outline"><IdCard /> Manage drivers</Button></Link>}
      columns={[
        { key: 'name', header: 'Driver', cell: (d) => <div><Link to={`/drivers/${d.id}`} className="font-medium text-brand-700 hover:underline">{d.name}</Link><p className="text-xs text-gray-500">{d.driverCode} · {d.mobile}</p></div> },
        { key: 'vehicle', header: 'Assigned vehicle', value: (d) => L.vehicleReg(d.vehicleId) },
        { key: 'today', header: 'Today', value: (d) => { const av = driverAvailability(db, d, T); return av.ok ? 'Available' : av.reason; }, cell: (d) => { const av = driverAvailability(db, d, T); return av.ok ? <Badge tone="green">Available</Badge> : <Badge tone="red">{av.reason}</Badge>; } },
        { key: 'trips', header: 'Trips this week', align: 'right', value: (d) => weekTrips.filter((t) => t.driverId === d.id && t.status !== 'Cancelled').length },
        { key: 'licence', header: 'Licence expiry', value: (d) => d.licenceExpiryDate, cell: (d) => <div><p>{fmtDate(d.licenceExpiryDate)}</p><StatusBadge status={expiryState(d.licenceExpiryDate, db.settings.expiryAlertDays)} /></div> },
        { key: 'status', header: 'Status', cell: (d) => <StatusBadge status={d.status} /> },
      ]}
    />
  );

  const todayAvail = drivers.filter((d) => driverAvailability(db, d, T).ok).length;
  const ownerOptions = [...db.vendors.filter((v) => v.status === 'Active').map((v) => ({ value: v.id, label: v.name })), { value: 'company', label: 'Company fleet' }];

  return (
    <div>
      <PageHeader
        title={isVendor ? 'Driver Scheduling' : 'Driver Schedule'}
        description="Weekly driver roster, auto-scheduling of pickups & drops, and printable pickup sheets"
        icon={<CalendarRange />}
        actions={<>
          {!isVendor && <div className="w-52"><Select aria-label="Fleet" value={owner} onChange={(e) => setOwner(e.target.value)} options={ownerOptions} /></div>}
          <Button onClick={() => runAuto(pending)}><Sparkles /> Auto-schedule</Button>
        </>}
      />
      <StatGrid cols={4}>
        <StatCard label="Trips this week" value={weekTrips.filter((t) => t.status !== 'Cancelled').length} icon={<CalendarClock />} tone="sky" />
        <StatCard label="Awaiting driver" value={pending.length} hint="Upcoming trips" icon={<AlertTriangle />} tone={pending.length ? 'amber' : 'green'} />
        <StatCard label="Drivers available today" value={`${todayAvail} / ${drivers.length}`} icon={<Users />} />
        <StatCard label="Vehicles usable" value={`${vehicles.filter((v) => vehicleUsable(v).ok).length} / ${vehicles.length}`} icon={<IdCard />} tone="violet" />
      </StatGrid>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Previous week" onClick={() => setWeekStart(iso(addDays(parseISO(weekStart), -7)))}><ChevronLeft /></Button>
        <span className="text-sm font-medium text-gray-700">{fmtDate(weekStart)} – {fmtDate(weekEnd)}</span>
        <Button variant="outline" size="icon" aria-label="Next week" onClick={() => setWeekStart(iso(addDays(parseISO(weekStart), 7)))}><ChevronRight /></Button>
        <Button variant="ghost" size="sm" onClick={() => setWeekStart(iso(startOfWeek(new Date(), { weekStartsOn: 1 })))}>This week</Button>
        {weekTrips.some(needsAssignment) && <Button variant="outline" size="sm" className="ml-auto" onClick={() => runAuto(weekTrips.filter((t) => t.date >= T && needsAssignment(t)))}><Wand2 /> Auto-schedule this week</Button>}
      </div>

      <Tabs tabs={[
        { key: 'roster', label: 'Weekly roster', content: roster },
        { key: 'pending', label: `Awaiting driver (${pending.length})`, content: unassignedTab },
        { key: 'sheet', label: 'Pickup & drop sheet', content: sheet },
        { key: 'drivers', label: `Drivers (${drivers.length})`, content: driversTab },
      ]} />

      <Dialog
        open={!!plan}
        onOpenChange={(o) => !o && setPlan(null)}
        className="max-w-4xl"
        title="Auto-schedule proposal"
        description={plan ? `${plan.assignments.length} trip(s) can be scheduled${plan.unassigned.length ? `, ${plan.unassigned.length} cannot` : ''}. Review and apply.` : ''}
        footer={<><Button variant="outline" onClick={() => setPlan(null)}>Cancel</Button><Button disabled={!picked.size} onClick={apply}><Wand2 /> Apply {picked.size} assignment(s)</Button></>}
      >
        {plan && (
          <div className="space-y-4">
            <p className="text-xs text-gray-500">Rules: driver active and not on leave/absent, licence valid, no overlapping trip (30-min buffer), max 4 trips a day, vehicle free and not under maintenance with enough seats, own vehicle preferred, load balanced across drivers.</p>
            {plan.assignments.length > 0 && (
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs uppercase text-gray-500"><th className="py-1.5" /><th>Trip</th><th>When</th><th>Pickup → drop</th><th>Driver</th><th>Vehicle</th><th>Why</th></tr></thead>
                <tbody className="divide-y divide-gray-100">
                  {plan.assignments.map((a) => { const t = db.trips.find((x) => x.id === a.tripId)!; return (
                    <tr key={a.tripId}>
                      <td className="py-1.5 pr-2"><Checkbox checked={picked.has(a.tripId)} onChange={(v) => setPicked((s) => { const n = new Set(s); if (v) n.add(a.tripId); else n.delete(a.tripId); return n; })} /></td>
                      <td className="font-medium">{t.tripCode}</td><td className="whitespace-nowrap">{fmtDate(t.date)} {t.startTime}</td><td>{t.pickup} → {t.drop}</td>
                      <td>{L.driverName(a.driverId)}</td><td>{L.vehicleReg(a.vehicleId)}</td><td className="text-xs text-gray-500">{a.note}</td>
                    </tr>
                  ); })}
                </tbody>
              </table>
            )}
            {plan.unassigned.length > 0 && (
              <Notice tone="warning">
                <p className="mb-1 font-medium">Could not schedule:</p>
                <ul className="list-disc space-y-0.5 pl-5">{plan.unassigned.map((u) => { const t = db.trips.find((x) => x.id === u.tripId)!; return <li key={u.tripId}><b>{t.tripCode}</b> ({fmtDate(t.date)} {t.startTime}) – {u.reason}</li>; })}</ul>
              </Notice>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}
