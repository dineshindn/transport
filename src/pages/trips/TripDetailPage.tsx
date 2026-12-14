import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, CheckCircle2, CircleDot, Clock, Flag, Gauge, MapPin, MapPinned, Navigation, Phone, Play, Receipt, Siren,
  ThumbsDown, ThumbsUp, Truck, UserCheck, UserX, Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { usePermissions } from '@/hooks/usePermissions';
import { useDialogs } from '@/components/common/DialogsProvider';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { DetailGrid } from '@/components/common/DetailGrid';
import { Notice } from '@/components/common/Notice';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/misc';
import { Switch } from '@/components/ui/input';
import { TripMap } from '@/components/maps/TripMap';
import { DataTable } from '@/components/tables/DataTable';
import NotFound from '@/pages/NotFound';
import { buildTripPlan, distanceKm, googleMapsDirections, type LatLng, type Passenger } from '@/utils/tripPlan';
import { completeTrip, reachStop, reportTripIssue, setBoarding, setBoardingMany, START_CHECKLIST, startTrip, type TripIssue } from '@/services/mock/trips';
import { useExpenseClaim } from '@/pages/expenses/expenseClaim';
import type { BoardingState } from '@/types';
import { fmtDate, fmtDateTime, inr } from '@/utils/formatting';
import { sumBy } from '@/utils/id';

const STATE_TONE: Record<BoardingState, 'gray' | 'green' | 'red' | 'blue'> = { Waiting: 'gray', Boarded: 'green', 'No-show': 'red', Dropped: 'blue' };

export default function TripDetailPage() {
  const { id } = useParams();
  const { db, run } = useData();
  const { role, scope } = useScope();
  const { can } = usePermissions();
  const L = useLookups();
  const { prompt, confirm } = useDialogs();
  const claimExpense = useExpenseClaim();
  const trip = scope('trips', db.trips).find((t) => t.id === id) ?? (role === 'superadmin' ? db.trips.find((t) => t.id === id) : undefined);
  const route = trip?.routeId ? db.routes.find((r) => r.id === trip.routeId) : null;
  const plan = useMemo(() => (trip ? buildTripPlan(trip, route) : null), [trip, route]);
  const [autoDrive, setAutoDrive] = useState(true);
  const [progress, setProgress] = useState(0);

  const live = trip?.status === 'In Progress';
  const reached = live ? trip?.currentStop ?? 0 : trip && ['Completed', 'Invoiced'].includes(trip.status) ? (plan?.stops.length ?? 1) - 1 : -1;
  const next = plan && live && reached + 1 < plan.stops.length ? plan.stops[reached + 1] : null;

  // simulated GPS: the vehicle creeps from the last reached stop towards the next one
  useEffect(() => { setProgress(0); }, [reached]);
  useEffect(() => {
    if (!live || !autoDrive || !next) return;
    const t = setInterval(() => setProgress((p) => Math.min(0.92, p + 0.04)), 1000);
    return () => clearInterval(t);
  }, [live, autoDrive, next]);

  if (!trip || !plan) return <NotFound />;

  const from = plan.stops[Math.max(0, reached)]?.coords;
  const vehiclePos: LatLng | null = live && from ? (next ? [from[0] + (next.coords[0] - from[0]) * progress, from[1] + (next.coords[1] - from[1]) * progress] : from) : null;
  const remainingKm = next && vehiclePos ? distanceKm(vehiclePos, next.coords) : 0;
  const isDriver = role === 'driver';
  const canOperate = isDriver || (role === 'superadmin' && can('trips', 'edit'));
  const vehicle = trip.vehicleId ? db.vehicles.find((v) => v.id === trip.vehicleId) : undefined;
  const driver = trip.driverId ? db.drivers.find((d) => d.id === trip.driverId) : undefined;
  const pax = plan.passengers;
  const boarded = pax.filter((p) => p.state === 'Boarded' || p.state === 'Dropped').length;
  const noShow = pax.filter((p) => p.state === 'No-show').length;
  const tripExpenses = db.expenses.filter((e) => e.tripId === trip.id);

  const guard = (fn: () => void, ok?: string) => { try { fn(); if (ok) toast.success(ok); } catch (e) { toast.error((e as Error).message); } };

  const onStart = async () => {
    const v = await prompt({
      title: `Start ${trip.tripCode}`,
      description: `${plan.stops[0].name} → ${plan.stops[plan.stops.length - 1].name} · ${pax.length} passenger(s). Confirm the pre-trip checklist.`,
      submitLabel: 'Start trip',
      defaults: { odometer: vehicle?.odometer ?? 0, ...Object.fromEntries(START_CHECKLIST.map((_, i) => [`c${i}`, false])) },
      fields: [
        { name: 'odometer', label: 'Start odometer (km)', type: 'number', min: 0, required: true },
        { name: 'sec', label: 'Pre-trip checklist', type: 'section' },
        ...START_CHECKLIST.map((c, i) => ({ name: `c${i}`, label: c, type: 'checkbox' as const, span: 2 as const })),
      ],
    });
    if (!v) return;
    const done = START_CHECKLIST.filter((_, i) => v[`c${i}`]);
    if (done.length < START_CHECKLIST.length && !(await confirm({ title: 'Checklist incomplete', description: `${START_CHECKLIST.length - done.length} item(s) not confirmed. Start the trip anyway? The operations team will be able to see this.`, confirmLabel: 'Start anyway' }))) return;
    guard(() => run((tx) => startTrip(tx, trip.id, { odometer: Number(v.odometer), checklist: done })), 'Trip started – drive safe!');
  };

  const onComplete = async () => {
    const waiting = pax.filter((p) => p.state === 'Waiting');
    const v = await prompt({
      title: `Complete ${trip.tripCode}`,
      description: waiting.length ? `${waiting.length} passenger(s) still marked "Waiting" will be recorded as no-show; boarded passengers will be marked dropped.` : 'All passengers are accounted for.',
      submitLabel: 'Complete trip',
      defaults: { odometer: (trip.startOdometer ?? vehicle?.odometer ?? 0) + trip.distanceKm },
      fields: [{ name: 'odometer', label: 'End odometer (km)', type: 'number', min: trip.startOdometer ?? 0, required: true, help: trip.startOdometer != null ? `Started at ${trip.startOdometer} km` : undefined }],
    });
    if (!v) return;
    const finalBoarding: Record<string, BoardingState> = {};
    pax.forEach((p) => { if (p.state === 'Waiting') finalBoarding[p.id] = 'No-show'; if (p.state === 'Boarded') finalBoarding[p.id] = 'Dropped'; });
    guard(() => run((tx) => completeTrip(tx, trip.id, { endOdometer: Number(v.odometer), finalBoarding })), 'Trip completed');
  };

  const board = async (p: Passenger) => {
    const v = await prompt({ title: `Board ${p.name}`, description: `Ask the passenger for their 4-digit trip OTP (demo OTP: ${p.otp}).`, submitLabel: 'Verify & board', fields: [{ name: 'otp', label: 'Passenger OTP', required: true, pattern: { regex: /^\d{4}$/, message: 'Enter 4 digits' } }] });
    if (!v) return;
    if (String(v.otp) !== p.otp) { toast.error('OTP does not match – passenger not boarded'); return; }
    run((tx) => setBoarding(tx, trip.id, p.id, 'Boarded', p.name));
    toast.success(`${p.name} boarded`);
  };
  const mark = (p: Passenger, s: BoardingState) => { run((tx) => setBoarding(tx, trip.id, p.id, s, p.name)); toast.success(`${p.name}: ${s}`); };
  const arrive = () => {
    if (!next) return;
    // boarded passengers leave the vehicle at their drop stop (drop trips) or at the destination (pickup trips)
    const leaving = pax.filter((p) => p.state === 'Boarded' && (next.kind === 'Destination' || (next.kind === 'Drop' && p.stopIndex === next.index)));
    run((tx) => {
      reachStop(tx, trip.id, next.index, next.name);
      setBoardingMany(tx, trip.id, leaving.map((p) => p.id), 'Dropped');
    });
    toast.success(leaving.length ? `Arrived at ${next.name} · ${leaving.length} passenger(s) dropped` : `Arrived at ${next.name}`);
  };
  const issue = async (kind: TripIssue) => {
    if (kind === 'SOS') {
      if (!(await confirm({ title: 'Send SOS alert?', description: 'Operations and your vendor are alerted immediately with this trip and the vehicle position. In a real emergency also call 112.', danger: true, confirmLabel: 'Send SOS' }))) return;
      run((tx) => reportTripIssue(tx, trip.id, 'SOS', `Emergency reported near ${plan.stops[Math.max(0, reached)].name}`));
      toast.error('SOS sent to operations');
      return;
    }
    const v = await prompt({ title: 'Report an issue', submitLabel: 'Send', defaults: { kind }, fields: [{ name: 'kind', label: 'Issue type', type: 'select', options: ['Delay', 'Breakdown', 'Passenger issue', 'Other'], required: true }, { name: 'msg', label: 'Details', type: 'textarea', required: true }] });
    if (!v) return;
    run((tx) => reportTripIssue(tx, trip.id, v.kind as TripIssue, String(v.msg)));
    toast.success('Issue reported to operations');
  };
  const accept = (ok: boolean) => { run((tx) => tx.update('trips', trip.id, { acceptance: ok ? 'Accepted' : 'Rejected' }, ok ? 'Vendor accepted trip' : 'Vendor rejected trip')); toast.success(ok ? 'Trip accepted' : 'Trip rejected'); };

  /** which boarding actions are available for a passenger right now */
  const actionsFor = (p: Passenger) => {
    if (!live || !canOperate) return null;
    if (plan.pickupTrip) {
      if (p.state === 'Waiting' && reached >= p.stopIndex) return (<><Button size="sm" onClick={() => board(p)}><UserCheck /> Board</Button><Button size="sm" variant="outline" onClick={() => mark(p, 'No-show')}><UserX /> No-show</Button></>);
      if (p.state === 'Boarded' && reached === plan.stops.length - 1) return <Button size="sm" variant="outline" onClick={() => mark(p, 'Dropped')}><Flag /> Drop</Button>;
    } else {
      if (p.state === 'Waiting' && reached === 0) return (<><Button size="sm" onClick={() => board(p)}><UserCheck /> Board</Button><Button size="sm" variant="outline" onClick={() => mark(p, 'No-show')}><UserX /> No-show</Button></>);
      if (p.state === 'Boarded' && reached >= p.stopIndex) return <Button size="sm" variant="outline" onClick={() => mark(p, 'Dropped')}><Flag /> Drop</Button>;
    }
    return null;
  };

  const passengerRow = (p: Passenger) => (
    <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-gray-800">{p.name} <span className="text-xs font-normal text-gray-400">{p.employeeId} · {p.gender}</span></p>
        <p className="flex items-center gap-1 text-xs text-gray-500"><Phone className="h-3 w-3" />{p.phone}{p.note && <span className="ml-1 text-amber-700">· {p.note}</span>}</p>
      </div>
      <Badge tone={STATE_TONE[p.state]}>{p.state}</Badge>
      <div className="flex gap-1">{actionsFor(p)}</div>
    </li>
  );

  const showRates = role === 'superadmin';
  const headerActions = (
    <>
      <Link to="/trips"><Button variant="outline"><ArrowLeft /> Trips</Button></Link>
      {role === 'vendor' && trip.acceptance === 'Pending' && !['Cancelled', 'Completed', 'Invoiced'].includes(trip.status) && <><Button variant="outline" onClick={() => accept(false)}><ThumbsDown /> Reject</Button><Button onClick={() => accept(true)}><ThumbsUp /> Accept</Button></>}
      {canOperate && ['Assigned', 'Approved'].includes(trip.status) && trip.driverId && <Button onClick={onStart}><Play /> Start trip</Button>}
      {canOperate && live && <Button onClick={onComplete}><CheckCircle2 /> Complete trip</Button>}
    </>
  );

  return (
    <div>
      <PageHeader
        title={`${trip.tripCode} · ${trip.pickup} → ${trip.drop}`}
        description={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={trip.status} /> {fmtDate(trip.date)} · {trip.startTime}–{trip.endTime} · {trip.tripType} · {L.customerName(trip.customerId)}{trip.vendorId && <> · Vendor acceptance <StatusBadge status={trip.acceptance} /></>}</span>}
        icon={<MapPinned />}
        actions={headerActions}
      />

      {!trip.driverId && <Notice tone="warning" className="mb-4">No driver is assigned yet. {role !== 'driver' && <Link className="font-medium underline" to="/schedule">Open the driver schedule</Link>}</Notice>}
      {live && (
        <div className="mb-4 rounded-xl border border-brand-200 bg-gradient-to-r from-brand-600 to-brand-500 p-4 text-white shadow-sm">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2"><span className="relative flex h-3 w-3"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" /><span className="relative inline-flex h-3 w-3 rounded-full bg-white" /></span><span className="font-semibold">Trip in progress</span></div>
            <div className="text-sm text-brand-50">{next ? <>Next stop <b className="text-white">{next.name}</b> · ETA {next.eta} · {remainingKm.toFixed(1)} km away{next.passengers.length > 0 && ` · ${next.passengers.length} passenger(s)`}</> : 'All stops reached – complete the trip'}</div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {next && <a href={googleMapsDirections(next.coords, vehiclePos ?? undefined)} target="_blank" rel="noreferrer"><Button size="sm" variant="outline" className="border-white/40 bg-white/10 text-white hover:bg-white/20"><Navigation /> Navigate</Button></a>}
              {next && canOperate && <Button size="sm" className="bg-white text-brand-700 hover:bg-brand-50" onClick={arrive}><MapPin /> Arrived at stop</Button>}
              {canOperate && <Button size="sm" variant="destructive" onClick={() => issue('SOS')}><Siren /> SOS</Button>}
            </div>
          </div>
          <div className="mt-3"><Progress value={Math.round(((Math.max(0, reached) + progress) / Math.max(1, plan.stops.length - 1)) * 100)} tone="green" /></div>
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          { icon: Clock, label: 'Reporting time', value: `${plan.stops[0].eta}`, hint: `Ends ~${trip.endTime}` },
          { icon: MapPin, label: plan.pickupTrip ? 'First pickup' : 'Start (office)', value: plan.stops[0].name, hint: `${plan.stops.length} stops` },
          { icon: Flag, label: plan.pickupTrip ? 'Drop / destination' : 'Last drop', value: plan.stops[plan.stops.length - 1].name, hint: route?.name ?? 'Ad-hoc trip' },
          { icon: Users, label: 'Passengers', value: `${boarded} / ${pax.length}`, hint: noShow ? `${noShow} no-show` : 'boarded / total' },
          { icon: Gauge, label: 'Distance', value: `${trip.distanceKm} km`, hint: trip.startOdometer != null ? `Odo ${trip.startOdometer}${trip.endOdometer ? ` → ${trip.endOdometer}` : ''}` : route ? `~${route.durationMin} min` : undefined },
          { icon: Truck, label: 'Vehicle', value: vehicle?.regNumber ?? '—', hint: vehicle ? `${vehicle.name} · ${trip.billingCategory}` : trip.billingCategory },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-gray-500"><k.icon className="h-3.5 w-3.5" />{k.label}</p>
            <p className="mt-1 truncate font-semibold text-gray-900">{k.value}</p>
            {k.hint && <p className="truncate text-xs text-gray-500">{k.hint}</p>}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader title="Route map" description="OpenStreetMap · straight segments between stops · vehicle position is simulated" actions={live ? <Switch checked={autoDrive} onChange={setAutoDrive} label="Simulate driving" /> : undefined} />
            <CardBody className="p-3"><TripMap stops={plan.stops} reached={reached} vehicle={vehiclePos} focus={next?.index ?? null} height={420} /></CardBody>
          </Card>
          <Card>
            <CardHeader title={`Passenger manifest (${pax.length})`} description={plan.pickupTrip ? 'Pick up at the listed stop, drop everyone at the destination' : 'Board everyone at the office, drop at the listed stop'} />
            <DataTable
              compact
              data={pax}
              exportName={role === 'superadmin' ? `${trip.tripCode}-manifest` : undefined}
              columns={[
                { key: 'name', header: 'Passenger', cell: (p) => <div><p className="font-medium">{p.name}</p><p className="text-xs text-gray-500">{p.employeeId}</p></div> },
                { key: 'stop', header: plan.pickupTrip ? 'Pickup at' : 'Drop at', value: (p) => plan.stops[p.stopIndex]?.name, cell: (p) => <span>{plan.stops[p.stopIndex]?.name} <span className="text-xs text-gray-400">· {plan.stops[p.stopIndex]?.eta}</span></span> },
                { key: 'phone', header: 'Phone' },
                { key: 'gender', header: 'M/F' },
                ...(role === 'superadmin' ? [{ key: 'otp', header: 'OTP' }] : []),
                { key: 'note', header: 'Notes', cell: (p) => p.note ?? '—' },
                { key: 'state', header: 'Status', cell: (p) => <Badge tone={STATE_TONE[p.state]}>{p.state}</Badge> },
              ]}
            />
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Stops" description={live ? 'Tap "Arrived at stop" when you reach each stop' : `${plan.stops.length} stops`} />
            <CardBody>
              <ol className="relative space-y-4 border-l-2 border-gray-200 pl-5">
                {plan.stops.map((s) => {
                  const done = s.index <= reached;
                  const isNext = next?.index === s.index;
                  const list = !plan.pickupTrip && s.index === 0 ? pax : s.passengers;
                  return (
                    <li key={s.index} className="relative">
                      <span className={`absolute -left-[29px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 bg-white ${done ? 'border-brand-600' : isNext ? 'border-amber-500' : 'border-gray-300'}`}>{done ? <CheckCircle2 className="h-3 w-3 text-brand-600" /> : <CircleDot className={`h-2.5 w-2.5 ${isNext ? 'text-amber-500' : 'text-gray-300'}`} />}</span>
                      <div className="flex items-start justify-between gap-2">
                        <div><p className={`text-sm font-semibold ${done ? 'text-gray-500' : 'text-gray-900'}`}>{s.name}</p><p className="text-xs text-gray-500">{s.kind} · ETA {s.eta}{list.length > 0 && ` · ${list.length} pax`}</p></div>
                        {isNext && <Badge tone="amber">Next</Badge>}
                      </div>
                      {list.length > 0 && (live || s.index <= reached) && <ul className="mt-1 divide-y divide-gray-100">{list.map(passengerRow)}</ul>}
                      {live && canOperate && plan.pickupTrip && s.kind === 'Destination' && done && pax.some((p) => p.state === 'Boarded') && <Button size="sm" className="mt-2" onClick={() => run((tx) => setBoardingMany(tx, trip.id, pax.filter((p) => p.state === 'Boarded').map((p) => p.id), 'Dropped'))}><Flag /> Drop all boarded</Button>}
                    </li>
                  );
                })}
              </ol>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Trip details" />
            <CardBody>
              <DetailGrid cols={2} items={[
                { label: 'Driver', value: driver ? <Link to={`/drivers/${driver.id}`} className="text-brand-700 hover:underline">{driver.name}</Link> : '—' },
                { label: 'Driver phone', value: driver?.mobile ?? '—' },
                { label: 'Customer', value: L.customerName(trip.customerId) },
                { label: 'Vendor', value: trip.vendorId ? L.vendorName(trip.vendorId) : 'Company fleet' },
                { label: 'Billing category', value: trip.billingCategory },
                { label: 'Source', value: trip.source },
                ...(trip.startedAt ? [{ label: 'Started', value: fmtDateTime(trip.startedAt) }] : []),
                ...(trip.completedAt ? [{ label: 'Completed', value: fmtDateTime(trip.completedAt) }] : []),
                ...(showRates ? [{ label: 'Customer rate', value: inr(trip.customerRate) }, { label: 'Vendor rate', value: trip.vendorId ? inr(trip.vendorRate) : '—' }] : []),
                ...(role === 'vendor' ? [{ label: 'Your rate', value: inr(trip.vendorRate) }] : []),
                ...(trip.driverIncentive ? [{ label: 'Driver trip incentive', value: inr(trip.driverIncentive) }] : []),
                ...(trip.checklist ? [{ label: 'Checklist', value: `${trip.checklist.length}/${START_CHECKLIST.length} confirmed`, span: true }] : []),
              ]} />
            </CardBody>
          </Card>

          {(isDriver || role === 'superadmin') && (
            <Card>
              <CardHeader title="Trip expenses" description={tripExpenses.length ? `${inr(sumBy(tripExpenses, (e) => e.amount))} claimed` : 'Tolls, parking, fuel top-ups…'} actions={trip.status !== 'Cancelled' ? <Button size="sm" variant="outline" onClick={() => claimExpense({ trip })}><Receipt /> Add</Button> : undefined} />
              <ul className="divide-y divide-gray-100">
                {tripExpenses.length === 0 && <li className="px-4 py-4 text-center text-sm text-gray-500">No expenses for this trip</li>}
                {tripExpenses.map((e) => <li key={e.id} className="flex items-center justify-between px-4 py-2 text-sm"><div><p className="font-medium">{e.category} · {inr(e.amount)}</p><p className="text-xs text-gray-500">{e.expenseCode} · {e.paymentMode}</p></div><StatusBadge status={e.reimbursementStatus === 'Paid' ? 'Reimbursed' : e.status} /></li>)}
              </ul>
            </Card>
          )}

          {canOperate && !['Cancelled', 'Completed', 'Invoiced'].includes(trip.status) && (
            <Card>
              <CardHeader title="Need help?" />
              <CardBody className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => issue('Delay')}><Clock /> Report delay</Button>
                <Button variant="outline" size="sm" onClick={() => issue('Breakdown')}><AlertTriangle /> Breakdown</Button>
                <Button variant="outline" size="sm" onClick={() => issue('Passenger issue')}><Users /> Passenger issue</Button>
                <Button variant="destructive" size="sm" onClick={() => issue('SOS')}><Siren /> SOS</Button>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

