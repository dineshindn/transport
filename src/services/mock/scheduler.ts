import type { DB, Driver, Trip, Vehicle } from '@/types';
import type { Tx } from './Tx';
import { notify } from './workflows';

/** Trips that still need a driver and/or vehicle and can still be scheduled. */
export const needsAssignment = (t: Trip) => (!t.driverId || !t.vehicleId) && !['Cancelled', 'Completed', 'Invoiced', 'In Progress', 'Validation Failed'].includes(t.status);

const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0); };
/** trip window in minutes (overnight trips wrap past midnight) */
function window(t: Pick<Trip, 'startTime' | 'endTime'>): [number, number] {
  const s = toMin(t.startTime);
  let e = toMin(t.endTime || t.startTime);
  if (e <= s) e += 1440;
  return [s, e];
}
export const overlaps = (a: Pick<Trip, 'startTime' | 'endTime'>, b: Pick<Trip, 'startTime' | 'endTime'>, bufferMin = 30) => {
  const [as, ae] = window(a);
  const [bs, be] = window(b);
  return as < be + bufferMin && bs < ae + bufferMin;
};

export interface DriverAvailability { ok: boolean; reason?: string }

export function driverAvailability(db: DB, d: Driver, date: string): DriverAvailability {
  if (d.status !== 'Active') return { ok: false, reason: 'Driver inactive' };
  const leave = db.leaves.find((l) => l.personType === 'driver' && l.personId === d.id && l.status === 'Approved' && l.from <= date && l.to >= date);
  if (leave) return { ok: false, reason: `On ${leave.leaveType.toLowerCase()}` };
  const att = db.attendance.find((a) => a.personType === 'driver' && a.personId === d.id && a.date === date);
  if (att && ['Absent', 'Paid Leave', 'Unpaid Leave'].includes(att.status)) return { ok: false, reason: `Marked ${att.status.toLowerCase()}` };
  const dl = db.documents.find((x) => x.entityType === 'driver' && x.entityId === d.id && x.docType === 'Driving Licence');
  const licenceExpiry = dl?.expiryDate || d.licenceExpiryDate;
  if (licenceExpiry && licenceExpiry < date) return { ok: false, reason: 'Driving licence expired' };
  return { ok: true };
}

export function vehicleUsable(v: Vehicle): DriverAvailability {
  if (['Under Maintenance', 'Inactive', 'Out of Service', 'Documents Expired'].includes(v.status)) return { ok: false, reason: v.status };
  return { ok: true };
}

export interface ProposedAssignment { tripId: string; driverId: string; vehicleId: string; note: string }
export interface Unassignable { tripId: string; reason: string }
export interface SchedulePlan { assignments: ProposedAssignment[]; unassigned: Unassignable[] }

export const MAX_TRIPS_PER_DAY = 4;

/**
 * Greedy auto-scheduler used by the vendor "Driver Scheduling" page.
 * Rules: driver available (active, not on leave/absent, licence valid) · no overlapping trip (30 min buffer)
 * · max 4 trips/day · vehicle usable, enough seats and free in that window · prefer the driver's own vehicle
 * and a matching seat category · balance load (fewest trips that day, then that week).
 */
export function autoSchedule(db: DB, owner: { vendorId: string | null }, trips: Trip[]): SchedulePlan {
  const drivers = db.drivers.filter((d) => (owner.vendorId ? d.vendorId === owner.vendorId : !d.vendorId));
  const vehicles = db.vehicles.filter((v) => (owner.vendorId ? v.vendorId === owner.vendorId : !v.vendorId));
  // working copy of every trip that already holds a driver / vehicle, so new picks respect earlier picks
  const booked: Pick<Trip, 'id' | 'date' | 'startTime' | 'endTime' | 'driverId' | 'vehicleId'>[] = db.trips
    .filter((t) => !['Cancelled'].includes(t.status) && (t.driverId || t.vehicleId))
    .map((t) => ({ id: t.id, date: t.date, startTime: t.startTime, endTime: t.endTime, driverId: t.driverId, vehicleId: t.vehicleId }));
  const assignments: ProposedAssignment[] = [];
  const unassigned: Unassignable[] = [];
  const order = [...trips].sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));

  for (const t of order) {
    const sameDay = booked.filter((b) => b.date === t.date && b.id !== t.id);
    const reasons = new Set<string>();
    const candidates = drivers.flatMap((d) => {
      if (t.driverId && t.driverId !== d.id) return [];
      const av = driverAvailability(db, d, t.date);
      if (!av.ok) { reasons.add(`${d.name}: ${av.reason}`); return []; }
      const mine = sameDay.filter((b) => b.driverId === d.id);
      if (mine.length >= MAX_TRIPS_PER_DAY) { reasons.add(`${d.name}: already ${MAX_TRIPS_PER_DAY} trips`); return []; }
      if (mine.some((b) => overlaps(b, t))) { reasons.add(`${d.name}: overlapping trip`); return []; }
      // vehicle choice: keep an already-set vehicle, else own vehicle, else any free vehicle with enough seats
      const pool = t.vehicleId ? vehicles.filter((v) => v.id === t.vehicleId) : vehicles;
      const free = pool.filter((v) => vehicleUsable(v).ok && (t.vehicleId ? true : v.seats >= t.passengers) && !sameDay.some((b) => b.vehicleId === v.id && overlaps(b, t)));
      if (!free.length) { reasons.add(`${d.name}: no free vehicle with ${t.passengers}+ seats`); return []; }
      const ranked = free.map((v) => ({ v, score: (v.driverId === d.id || d.vehicleId === v.id ? 0 : 10) + (v.category === t.billingCategory ? 0 : 3) + Math.max(0, v.seats - t.passengers) * 0.1 })).sort((a, b) => a.score - b.score);
      const weekLoad = booked.filter((b) => b.driverId === d.id && Math.abs(new Date(b.date).getTime() - new Date(t.date).getTime()) <= 3.5 * 864e5).length;
      return [{ d, v: ranked[0].v, score: mine.length * 100 + weekLoad * 5 + ranked[0].score }];
    }).sort((a, b) => a.score - b.score);

    const best = candidates[0];
    if (!best) {
      unassigned.push({ tripId: t.id, reason: reasons.size ? [...reasons].slice(0, 3).join(' · ') : drivers.length ? 'No eligible driver' : 'No drivers registered' });
      continue;
    }
    const own = best.v.driverId === best.d.id || best.d.vehicleId === best.v.id;
    const dayCount = sameDay.filter((b) => b.driverId === best.d.id).length + 1;
    assignments.push({ tripId: t.id, driverId: best.d.id, vehicleId: best.v.id, note: `${own ? 'Own vehicle' : 'Pool vehicle'} · trip ${dayCount} of the day${best.v.category !== t.billingCategory ? ` · category ${best.v.category} for ${t.billingCategory}` : ''}` });
    const existing = booked.find((b) => b.id === t.id);
    if (existing) { existing.driverId = best.d.id; existing.vehicleId = best.v.id; } else booked.push({ id: t.id, date: t.date, startTime: t.startTime, endTime: t.endTime, driverId: best.d.id, vehicleId: best.v.id });
  }
  return { assignments, unassigned };
}

export function applyAssignments(tx: Tx, list: ProposedAssignment[], byVendor: boolean) {
  for (const a of list) {
    const t = tx.get('trips', a.tripId);
    if (!t) continue;
    const v = tx.get('vehicles', a.vehicleId);
    tx.update('trips', t.id, {
      driverId: a.driverId, vehicleId: a.vehicleId, vendorId: v?.vendorId ?? t.vendorId,
      status: ['Draft', 'Uploaded', 'Pending Validation', 'Approved', 'Assigned'].includes(t.status) ? 'Assigned' : t.status,
      ...(byVendor && t.acceptance === 'Pending' ? { acceptance: 'Accepted' as const } : {}),
    }, `Scheduled: ${tx.get('drivers', a.driverId)?.name ?? a.driverId} / ${v?.regNumber ?? a.vehicleId}`);
    notify(tx, { title: 'New trip assigned', message: `${t.tripCode}: ${t.date} ${t.startTime} · ${t.pickup} → ${t.drop}`, type: 'info', link: `/trips/${t.id}`, audience: ['driver'], driverId: a.driverId });
  }
}
