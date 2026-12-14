import type { BoardingState, RouteMaster, Trip } from '@/types';

export type LatLng = [number, number];

/** Approximate coordinates for the Chennai-area places used by the mock routes (demo map only). */
const PLACES: Record<string, LatLng> = {
  'tambaram': [12.9249, 80.1], 'tambaram east': [12.922, 80.127], 'selaiyur': [12.91, 80.142], 'medavakkam': [12.917, 80.192], 'perumbakkam': [12.896, 80.205],
  'sholinganallur (omr)': [12.901, 80.2279], 'sholinganallur': [12.9005, 80.227],
  'velachery': [12.9815, 80.218], 'velachery bus stand': [12.979, 80.22], 'vijayanagar': [12.975, 80.214], 'kathipara': [13.0067, 80.204], 'guindy industrial estate': [13.013, 80.211], 'guindy': [13.0067, 80.2206],
  'porur': [13.035, 80.158], 'porur junction': [13.036, 80.157], 'ramapuram': [13.032, 80.18], 'mugalivakkam': [13.02, 80.165], 'dlf it park manapakkam': [13.018, 80.177],
  'anna nagar': [13.085, 80.21], 'anna nagar tower': [13.087, 80.214], 'thirumangalam': [13.085, 80.196], 'padi': [13.097, 80.186], 'ambattur industrial estate': [13.098, 80.165],
  't. nagar': [13.0418, 80.2341], 'pondy bazaar': [13.041, 80.239], 'saidapet': [13.021, 80.223], 'adyar depot': [13.006, 80.257], 'tidel park taramani': [12.989, 80.248],
  'chengalpattu': [12.692, 79.976], 'chengalpattu bus stand': [12.693, 79.977], 'paranur': [12.723, 79.99], 'mwc gate 1': [12.735, 80.001], 'mahindra world city': [12.74, 79.995],
  'avadi': [13.115, 80.101], 'avadi check post': [13.113, 80.105], 'thirumazhisai': [13.052, 80.062], 'chembarambakkam': [13.023, 80.056], 'sipcot gate': [12.97, 79.96], 'sriperumbudur sipcot': [12.965, 79.945],
  'adyar': [13.0012, 80.2565], 'adyar signal': [13.004, 80.255], 'thiruvanmiyur': [12.983, 80.259], 'navalur': [12.846, 80.226], 'siruseri sipcot': [12.829, 80.219],
  'chennai airport': [12.9941, 80.1709], 'airport arrivals': [12.99, 80.169], 'pallavaram': [12.9675, 80.1491], 'thoraipakkam': [12.941, 80.234], 'perungudi': [12.965, 80.246],
  'koyambedu': [13.069, 80.195], 'cmbt': [13.068, 80.205], 'kundrathur': [12.997, 80.097], 'oragadam': [12.838, 79.948], 'oragadam industrial corridor': [12.835, 79.955],
};

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Coordinates for a place name; unknown names get a stable pseudo-location around central Chennai. */
export function placeCoords(name: string): LatLng {
  const k = name.trim().toLowerCase();
  if (PLACES[k]) return PLACES[k];
  const hit = Object.keys(PLACES).find((p) => k.includes(p) || p.includes(k));
  if (hit) return PLACES[hit];
  const h = hash(k);
  return [13.04 + ((h % 1000) / 1000 - 0.5) * 0.16, 80.2 + (((h >>> 10) % 1000) / 1000 - 0.5) * 0.16];
}

export interface Passenger {
  id: string;
  name: string;
  employeeId: string;
  phone: string;
  gender: 'M' | 'F';
  stopIndex: number;
  otp: string;
  note?: string;
  state: BoardingState;
}

export interface PlanStop {
  index: number;
  name: string;
  kind: 'Start' | 'Pickup' | 'Drop' | 'Destination';
  coords: LatLng;
  eta: string;
  passengers: Passenger[];
}

export interface TripPlan {
  stops: PlanStop[];
  passengers: Passenger[];
  path: LatLng[];
  /** true when the trip collects passengers at several stops and drops them at one destination */
  pickupTrip: boolean;
}

const FIRST = ['Arjun', 'Divya', 'Karthik', 'Priya', 'Suresh', 'Lakshmi', 'Vignesh', 'Anitha', 'Ravi', 'Deepa', 'Senthil', 'Kavya', 'Manoj', 'Revathi', 'Prakash', 'Nithya', 'Hari', 'Sneha', 'Bala', 'Janani'];
const LAST = ['R', 'S', 'K', 'M', 'Natarajan', 'Iyer', 'Pillai', 'Raman', 'Subramanian', 'V'];
const FEMALE = new Set(['Divya', 'Priya', 'Lakshmi', 'Anitha', 'Deepa', 'Kavya', 'Revathi', 'Nithya', 'Sneha', 'Janani']);

function addMinutes(time: string, mins: number): string {
  const [h, m] = time.split(':').map(Number);
  const t = (((h * 60 + m + mins) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

/**
 * Builds the stop-by-stop plan for a trip: ordered stops with coordinates & ETAs and a deterministic
 * passenger manifest (mock data – a real system would receive the roster from the customer / MoveInSync).
 * Morning "Pickup" trips collect passengers along the route and end at the office; "Drop" trips start
 * at the office and drop passengers at the route stops in reverse order.
 */
export function buildTripPlan(trip: Trip, route?: RouteMaster | null): TripPlan {
  const pickupTrip = trip.tripType !== 'Drop';
  let names: { name: string; kind: PlanStop['kind'] }[];
  if (route && route.stops.length) {
    const pts = route.stops.map((s) => s.name);
    names = pickupTrip
      ? [...pts.map((n) => ({ name: n, kind: 'Pickup' as const })), { name: route.destination, kind: 'Destination' as const }]
      : [{ name: route.destination, kind: 'Start' as const }, ...[...pts].reverse().map((n) => ({ name: n, kind: 'Drop' as const }))];
  } else {
    names = [{ name: trip.pickup, kind: pickupTrip ? 'Pickup' : 'Start' }, { name: trip.drop, kind: pickupTrip ? 'Destination' : 'Drop' }];
  }
  const serviceStops = names.map((n, i) => ({ ...n, i })).filter((n) => (pickupTrip ? n.kind === 'Pickup' : n.kind === 'Drop'));
  const totalMin = route?.durationMin ?? 45;
  const step = Math.max(5, Math.round(totalMin / Math.max(1, names.length - 1)));

  const passengers: Passenger[] = [];
  const count = Math.max(1, trip.passengers || 1);
  for (let p = 0; p < count; p++) {
    const h = hash(`${trip.id}-${p}`);
    const first = FIRST[h % FIRST.length];
    const id = `${trip.id}-p${p + 1}`;
    const stop = serviceStops[p % serviceStops.length];
    passengers.push({
      id, name: `${first} ${LAST[(h >>> 8) % LAST.length]}`, employeeId: `E${String(10000 + (h % 89999)).slice(0, 5)}`,
      phone: `9${String(h % 1000000000).padStart(9, '0').slice(0, 1)}XXXXX${String(h % 1000).padStart(3, '0')}`,
      gender: FEMALE.has(first) ? 'F' : 'M', stopIndex: stop?.i ?? 0, otp: String(1000 + (h % 9000)),
      note: h % 11 === 0 ? 'Carries laptop bag – call on arrival' : h % 13 === 0 ? 'Needs front seat (medical)' : undefined,
      state: trip.boarding?.[id] ?? (trip.status === 'Completed' || trip.status === 'Invoiced' ? (h % 17 === 0 ? 'No-show' : 'Dropped') : 'Waiting'),
    });
  }

  const stops: PlanStop[] = names.map((n, i) => ({
    index: i, name: n.name, kind: n.kind, coords: placeCoords(n.name), eta: addMinutes(trip.startTime, i * step),
    passengers: passengers.filter((p) => p.stopIndex === i),
  }));
  return { stops, passengers, path: stops.map((s) => s.coords), pickupTrip };
}

/** Straight-line distance in km (haversine) – used for the simulated GPS read-outs. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export const googleMapsDirections = (to: LatLng, from?: LatLng) =>
  `https://www.google.com/maps/dir/?api=1${from ? `&origin=${from[0]},${from[1]}` : ''}&destination=${to[0]},${to[1]}&travelmode=driving`;
