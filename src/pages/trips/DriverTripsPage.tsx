import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock, CheckCircle2, Clock, Gauge, MapPinned, Navigation, Play, Search, Truck, Users } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { EmptyState } from '@/components/common/EmptyState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import type { Trip } from '@/types';
import { currentMonth, todayISO } from '@/utils/dates';
import { fmtDate } from '@/utils/formatting';
import { sumBy } from '@/utils/id';

type View = 'today' | 'upcoming' | 'completed' | 'all';
const DONE = ['Completed', 'Invoiced'];

export default function DriverTripsPage() {
  const { db } = useData();
  const { scope } = useScope();
  const L = useLookups();
  const T = todayISO();
  const [view, setView] = useState<View>('today');
  const [q, setQ] = useState('');
  const trips = useMemo(() => scope('trips', db.trips), [scope, db.trips]);
  const active = trips.find((t) => t.status === 'In Progress');

  const list = trips
    .filter((t) => (view === 'today' ? t.date === T : view === 'upcoming' ? t.date > T && !['Cancelled', ...DONE].includes(t.status) : view === 'completed' ? DONE.includes(t.status) : true))
    .filter((t) => !q || `${t.tripCode} ${t.pickup} ${t.drop} ${L.customerName(t.customerId)}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (view === 'completed' || view === 'all' ? (b.date + b.startTime).localeCompare(a.date + a.startTime) : (a.date + a.startTime).localeCompare(b.date + b.startTime)))
    .slice(0, 60);

  const M0 = currentMonth();
  const month = trips.filter((t) => t.date.startsWith(M0));

  return (
    <div>
      <PageHeader title="My Trips" description="Your schedule, pickup & drop points and passengers. Open a trip to see the map and start it." icon={<MapPinned />} />

      {active && (
        <Link to={`/trips/${active.id}`} className="mb-4 flex items-center gap-4 rounded-xl bg-gradient-to-r from-brand-600 to-brand-500 p-4 text-white shadow-sm transition hover:shadow-md">
          <span className="relative flex h-3 w-3"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" /><span className="relative inline-flex h-3 w-3 rounded-full bg-white" /></span>
          <div className="min-w-0 flex-1"><p className="font-semibold">Trip in progress · {active.tripCode}</p><p className="truncate text-sm text-brand-50">{active.pickup} → {active.drop} · {active.passengers} passengers</p></div>
          <span className="flex items-center gap-1 text-sm font-medium">Resume <ArrowRight className="h-4 w-4" /></span>
        </Link>
      )}

      <StatGrid cols={4}>
        <StatCard label="Today" value={`${trips.filter((t) => t.date === T && t.status !== 'Cancelled').length} trip(s)`} icon={<CalendarClock />} tone="sky" />
        <StatCard label="Upcoming" value={trips.filter((t) => t.date > T && !['Cancelled', ...DONE].includes(t.status)).length} icon={<Clock />} tone="blue" />
        <StatCard label="Completed this month" value={month.filter((t) => DONE.includes(t.status)).length} icon={<CheckCircle2 />} />
        <StatCard label="Km this month" value={sumBy(month.filter((t) => DONE.includes(t.status)), (t) => t.distanceKm).toLocaleString('en-IN')} icon={<Gauge />} tone="violet" to="/earnings" />
      </StatGrid>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented value={view} onChange={setView} options={[{ value: 'today', label: 'Today' }, { value: 'upcoming', label: 'Upcoming' }, { value: 'completed', label: 'Completed' }, { value: 'all', label: 'All' }]} />
        <div className="relative ml-auto w-full sm:w-72"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" /><Input className="pl-8" placeholder="Search trip, place, customer…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>

      {list.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white"><EmptyState icon={<MapPinned />} title={view === 'today' ? 'No trips today' : 'No trips here'} description="New assignments appear here and in your notifications." /></div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">{list.map((t) => <TripCard key={t.id} t={t} vehicle={L.vehicleReg(t.vehicleId)} customer={L.customerName(t.customerId)} today={t.date === T} />)}</div>
      )}
    </div>
  );
}

function TripCard({ t, vehicle, customer, today }: { t: Trip; vehicle: string; customer: string; today: boolean }) {
  const startable = ['Assigned', 'Approved'].includes(t.status);
  return (
    <div className="flex flex-col rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition hover:border-brand-300">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-2xl font-semibold tabular-nums text-gray-900">{t.startTime}<span className="ml-1 text-sm font-normal text-gray-400">– {t.endTime}</span></p>
          <p className="text-xs text-gray-500">{today ? 'Today' : fmtDate(t.date)} · {t.tripCode}</p>
        </div>
        <div className="flex flex-col items-end gap-1"><StatusBadge status={t.status} /><Badge tone={t.tripType === 'Drop' ? 'blue' : 'green'}>{t.tripType}</Badge></div>
      </div>
      <div className="mt-3 space-y-1.5 text-sm">
        <p className="flex items-start gap-2"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600" /><span><span className="text-gray-500">From</span> <b className="text-gray-800">{t.pickup}</b></span></p>
        <p className="flex items-start gap-2"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-red-600" /><span><span className="text-gray-500">To</span> <b className="text-gray-800">{t.drop}</b></span></p>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
        <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{t.passengers} pax</span>
        <span className="flex items-center gap-1"><Truck className="h-3.5 w-3.5" />{vehicle}</span>
        <span className="flex items-center gap-1"><Gauge className="h-3.5 w-3.5" />{t.distanceKm} km</span>
        <span className="truncate">{customer}</span>
      </div>
      <div className="mt-4 flex gap-2 pt-1">
        <Link to={`/trips/${t.id}`} className="flex-1"><Button variant="outline" className="w-full"><Navigation /> Map & passengers</Button></Link>
        {startable && today && <Link to={`/trips/${t.id}`}><Button><Play /> Start</Button></Link>}
        {t.status === 'In Progress' && <Link to={`/trips/${t.id}`}><Button>Resume</Button></Link>}
      </div>
    </div>
  );
}
