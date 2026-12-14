import { useState } from 'react';
import { Map as MapIcon, Route as RouteIcon } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { useLookups } from '@/hooks/useLookups';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { PageHeader } from '@/components/common/PageHeader';
import { Tabs } from '@/components/ui/tabs';
import { Sheet } from '@/components/ui/dialog';
import { Notice } from '@/components/common/Notice';
import { fmtDate } from '@/utils/formatting';
import type { PickupPoint, RouteMaster, RouteStop } from '@/types';

/** Placeholder schematic route map (no map provider integration in the prototype). */
function RouteMap({ route }: { route: RouteMaster }) {
  const pts = [{ name: route.start, type: 'Start' }, ...route.stops, { name: route.destination, type: 'End' }];
  const w = 640, h = 220, pad = 50;
  const xy = pts.map((_, i) => ({ x: pad + (i * (w - 2 * pad)) / Math.max(1, pts.length - 1), y: h / 2 + Math.sin(i * 1.3) * 50 }));
  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full rounded-lg border border-gray-200 bg-[linear-gradient(90deg,#f3f4f6_1px,transparent_1px),linear-gradient(#f3f4f6_1px,transparent_1px)] bg-[size:24px_24px]">
        <polyline points={xy.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#E2430F" strokeWidth={4} strokeLinecap="round" strokeDasharray="1 0" />
        {xy.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={i === 0 || i === pts.length - 1 ? 9 : 6} fill={i === 0 ? '#E2430F' : i === pts.length - 1 ? '#dc2626' : pts[i].type === 'Drop' ? '#f59e0b' : '#2563eb'} stroke="white" strokeWidth={2} />
            <text x={p.x} y={p.y + (i % 2 ? -16 : 24)} textAnchor="middle" fontSize={11} fill="#374151">{pts[i].name}</text>
          </g>
        ))}
      </svg>
      <p className="text-xs text-gray-500">Schematic map placeholder – {route.distanceKm} km · approx. {route.durationMin} min. GPS / map provider integration is out of scope for the prototype.</p>
    </div>
  );
}

const stopsToText = (s: RouteStop[]) => s.map((x) => `${x.name}${x.type === 'Drop' ? ' (D)' : ''}`).join(', ');
const textToStops = (t: string): RouteStop[] => t.split(',').map((x) => x.trim()).filter(Boolean).map((x) => ({ name: x.replace(/\s*\(D\)$/i, ''), type: /\(D\)$/i.test(x) ? 'Drop' : 'Pickup' }));

export default function RoutesPage() {
  const { db } = useData();
  const L = useLookups();
  const [map, setMap] = useState<RouteMaster | null>(null);

  const routes = (
    <EntityPage
      collection="routes"
      module="routes"
      title="Routes"
      singular="Route"
      hideHeader
      code={{ field: 'routeCode', key: 'route', pad: 3 }}
      defaults={{ status: 'Active', stops: [] }}
      fields={() => [
        { name: 'name', label: 'Route name', required: true },
        { name: 'start', label: 'Start location', required: true },
        { name: 'destination', label: 'Destination', required: true },
        { name: 'distanceKm', label: 'Distance (km)', type: 'number', required: true, min: 1 },
        { name: 'durationMin', label: 'Estimated duration (min)', type: 'number', required: true, min: 1 },
        { name: 'stopsText', label: 'Stops (comma separated, add (D) for drop points)', span: 2, placeholder: 'Guindy, Velachery, Tidel Park (D)' },
        { name: 'description', label: 'Description', type: 'textarea', span: 2 },
        { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] },
      ]}
      toForm={(r) => ({ ...r, stopsText: stopsToText(r.stops) })}
      fromForm={(v) => ({ name: String(v.name), start: String(v.start), destination: String(v.destination), distanceKm: Number(v.distanceKm), durationMin: Number(v.durationMin), stops: textToStops(String(v.stopsText ?? '')), description: String(v.description ?? ''), status: v.status as RouteMaster['status'] })}
      onRowClick={setMap}
      columns={[
        { key: 'routeCode', header: 'Code' },
        { key: 'name', header: 'Route' },
        { key: 'path', header: 'From → To', value: (r) => `${r.start} → ${r.destination}` },
        { key: 'stops', header: 'Stops', value: (r) => r.stops.length, cell: (r) => <span title={stopsToText(r.stops)}>{r.stops.length} stops</span> },
        { key: 'distanceKm', header: 'Km', align: 'right' },
        { key: 'durationMin', header: 'Duration', align: 'right', cell: (r) => `${r.durationMin} min` },
        { key: 'trips', header: 'Trips', align: 'right', value: (r) => db.trips.filter((t) => t.routeId === r.id).length },
        { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
      ]}
      filters={[fieldFilter('status', 'Status', ['Active', 'Inactive'])]}
      actions={[{ label: 'View route map', icon: <MapIcon />, onClick: setMap }]}
      deleteGuard={(r, d) => (d.trips.some((t) => t.routeId === r.id) ? 'Route is used by trips – mark Inactive instead.' : null)}
      rows={db.routes}
    />
  );

  const pickups = (
    <EntityPage
      collection="pickupPoints"
      module="routes"
      title="Pickup & drop points"
      singular="Pickup / drop point"
      hideHeader
      defaults={{ status: 'Active' }}
      fields={() => [
        { name: 'routeId', label: 'Route', type: 'select', required: true, options: L.options.routes },
        { name: 'startPoint', label: 'Start point', required: true },
        { name: 'endPoint', label: 'End point', required: true },
        { name: 'requisitionFor', label: 'Requisition for', required: true, placeholder: 'Customer / shift' },
        { name: 'requestType', label: 'Request type', type: 'select', required: true, options: ['Pickup', 'Drop', 'Both'] },
        { name: 'type', label: 'Type', type: 'select', required: true, options: ['Regular', 'Ad-hoc', 'Shift Based'] },
        { name: 'effectiveDate', label: 'Effective date', type: 'date', required: true },
        { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] },
      ]}
      toForm={(p) => ({ ...p })}
      fromForm={(v) => ({ routeId: String(v.routeId), startPoint: String(v.startPoint), endPoint: String(v.endPoint), requisitionFor: String(v.requisitionFor), requestType: v.requestType as PickupPoint['requestType'], type: v.type as PickupPoint['type'], effectiveDate: String(v.effectiveDate), status: v.status as PickupPoint['status'] })}
      columns={[
        { key: 'route', header: 'Route', value: (p) => L.routes[p.routeId]?.name },
        { key: 'startPoint', header: 'Start' },
        { key: 'endPoint', header: 'End' },
        { key: 'requisitionFor', header: 'For' },
        { key: 'requestType', header: 'Request' },
        { key: 'type', header: 'Type' },
        { key: 'effectiveDate', header: 'Effective', cell: (p) => fmtDate(p.effectiveDate) },
        { key: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
      ]}
      filters={[fieldFilter('routeId', 'Route', L.options.routes), fieldFilter('requestType', 'Request', ['Pickup', 'Drop', 'Both']), fieldFilter('type', 'Type', ['Regular', 'Ad-hoc', 'Shift Based'])]}
      rows={db.pickupPoints}
    />
  );

  return (
    <div>
      <PageHeader title="Route Management" description="Routes with stops, distance and duration, plus pickup / drop points per requisition." icon={<RouteIcon />} />
      <Notice className="mb-4">Click a route to view its schematic map. Live GPS tracking is a placeholder integration (see Integrations).</Notice>
      <Tabs tabs={[{ key: 'r', label: `Routes (${db.routes.length})`, content: routes }, { key: 'p', label: `Pickup / drop points (${db.pickupPoints.length})`, content: pickups }]} />
      <Sheet open={!!map} onOpenChange={(o) => !o && setMap(null)} title={map ? `${map.name} (${map.routeCode})` : ''} description={map ? `${map.start} → ${map.destination}` : ''} size="lg">
        {map && <RouteMap route={map} />}
      </Sheet>
    </div>
  );
}
