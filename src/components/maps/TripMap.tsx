import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { WifiOff } from 'lucide-react';
import type { LatLng, PlanStop } from '@/utils/tripPlan';
import { cn } from '@/utils/cn';

export interface TripMapProps {
  stops: PlanStop[];
  /** index of the last stop reached (-1 = not started) */
  reached?: number;
  /** simulated live vehicle position */
  vehicle?: LatLng | null;
  /** highlight one stop (e.g. the next stop) */
  focus?: number | null;
  className?: string;
  height?: number;
  onStopClick?: (index: number) => void;
}

const COLORS = { Start: '#64748b', Pickup: '#E2430F', Drop: '#2563eb', Destination: '#dc2626' } as const;

function stopIcon(stop: PlanStop, done: boolean, focused: boolean) {
  const color = done ? '#9ca3af' : COLORS[stop.kind];
  const size = focused ? 34 : 28;
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};color:#fff;display:flex;align-items:center;justify-content:center;font:600 12px system-ui;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)${focused ? ';outline:3px solid rgba(5,150,105,.35)' : ''}">${stop.kind === 'Destination' ? '★' : stop.kind === 'Start' ? 'S' : stop.index + (stop.kind === 'Drop' ? 0 : 1)}</div>`,
  });
}

const vehicleIcon = L.divIcon({
  className: '',
  iconSize: [36, 36],
  iconAnchor: [18, 18],
  html: '<div style="width:36px;height:36px;border-radius:12px;background:#111827;color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;border:3px solid #10b981;box-shadow:0 2px 6px rgba(0,0,0,.4)">🚐</div>',
});

/**
 * Trip map on OpenStreetMap tiles (Leaflet). Stops are numbered markers, the path is drawn as straight
 * segments between stops (no routing service in this prototype) and the vehicle marker is a simulated GPS position.
 */
export function TripMap({ stops, reached = -1, vehicle, focus = null, className, height = 380, onStopClick }: TripMapProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const fitted = useRef('');
  const bounds = useRef<L.LatLngBounds | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false });
    const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap contributors' });
    let errors = 0;
    tiles.on('tileerror', () => { errors += 1; if (errors > 3) setOffline(true); });
    tiles.on('tileload', () => setOffline(false));
    tiles.addTo(m);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    m.setView([13.04, 80.2], 11);
    // Leaflet measures its container once; re-measure when the layout settles or the card resizes
    const ro = new ResizeObserver(() => {
      m.invalidateSize();
      if (bounds.current) m.fitBounds(bounds.current, { padding: [36, 36], maxZoom: 14 });
    });
    ro.observe(el.current);
    return () => { ro.disconnect(); m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const path = stops.map((s) => s.coords);
    if (path.length > 1) {
      L.polyline(path, { color: '#94a3b8', weight: 5, opacity: 0.7, dashArray: '8 8' }).addTo(g);
      const donePath = reached >= 0 ? [...path.slice(0, reached + 1), ...(vehicle ? [vehicle] : [])] : [];
      if (donePath.length > 1) L.polyline(donePath, { color: '#E2430F', weight: 6, opacity: 0.9 }).addTo(g);
    }
    stops.forEach((s) => {
      const mk = L.marker(s.coords, { icon: stopIcon(s, s.index <= reached && s.index !== focus, s.index === focus), zIndexOffset: s.index === focus ? 500 : 0 }).addTo(g);
      const pax = s.passengers.length ? `<br/>${s.passengers.length} passenger(s): ${s.passengers.map((p) => p.name).join(', ')}` : '';
      mk.bindTooltip(`<b>${s.kind}: ${s.name}</b><br/>ETA ${s.eta}${pax}`, { direction: 'top', offset: [0, -12] });
      if (onStopClick) mk.on('click', () => onStopClick(s.index));
    });
    if (vehicle) L.marker(vehicle, { icon: vehicleIcon, zIndexOffset: 1000 }).bindTooltip('Vehicle (simulated GPS)').addTo(g);
    const key = path.map((p) => p.join(',')).join('|');
    if (key && fitted.current !== key) {
      fitted.current = key;
      bounds.current = L.latLngBounds(path);
      m.invalidateSize();
      m.fitBounds(bounds.current, { padding: [36, 36], maxZoom: 14 });
    }
  }, [stops, reached, vehicle, focus, onStopClick]);

  return (
    <div className={cn('relative isolate overflow-hidden rounded-xl border border-gray-200 bg-slate-100', className)} style={{ height }}>
      <div ref={el} className="h-full w-full" />
      {offline && (
        <div className="pointer-events-none absolute left-2 top-2 z-[500] flex items-center gap-1.5 rounded-md bg-white/90 px-2 py-1 text-xs text-gray-600 shadow">
          <WifiOff className="h-3.5 w-3.5" /> Map tiles unavailable offline – stops and route still shown
        </div>
      )}
      <div className="pointer-events-none absolute bottom-2 left-2 z-[500] flex flex-wrap gap-2 rounded-md bg-white/90 px-2 py-1 text-[11px] text-gray-600 shadow">
        <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full bg-brand-600" />Pickup</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full bg-blue-600" />Drop</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full bg-red-600" />Destination</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full bg-gray-400" />Done</span>
      </div>
    </div>
  );
}
