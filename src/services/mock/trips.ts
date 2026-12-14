import type { BoardingState, Trip } from '@/types';
import { findRateCard, tripCharge } from '@/utils/calculations';
import type { Tx } from './Tx';
import { notify } from './workflows';

export const START_CHECKLIST = ['Vehicle inspected (tyres, lights, brakes)', 'Fuel sufficient for the trip', 'Licence, RC & permit in the vehicle', 'First-aid kit & fire extinguisher present', 'GPS / phone charged'];

export function startTrip(tx: Tx, tripId: string, v: { odometer: number; checklist: string[] }) {
  const t = tx.get('trips', tripId);
  if (!t) throw new Error('Trip not found');
  if (!['Assigned', 'Approved'].includes(t.status)) throw new Error(`A trip in status "${t.status}" cannot be started`);
  if (!t.vehicleId || !t.driverId) throw new Error('Assign a vehicle and driver before starting the trip');
  const busy = tx.list('trips').find((x) => x.id !== t.id && x.driverId === t.driverId && x.status === 'In Progress');
  if (busy) throw new Error(`Finish ${busy.tripCode} before starting another trip`);
  tx.update('trips', t.id, { status: 'In Progress', startedAt: new Date().toISOString(), startOdometer: v.odometer, checklist: v.checklist, currentStop: 0, ...(t.vendorId && t.acceptance === 'Pending' ? { acceptance: 'Accepted' as const } : {}) }, 'Trip started');
  const veh = tx.get('vehicles', t.vehicleId);
  if (veh && (veh.status === 'Available' || veh.status === 'On Trip')) tx.update('vehicles', veh.id, { status: 'On Trip', odometer: Math.max(veh.odometer, v.odometer) }, false);
  notify(tx, { title: 'Trip started', message: `${t.tripCode}: ${t.pickup} → ${t.drop}`, type: 'info', link: `/trips/${t.id}`, audience: ['superadmin', 'vendor'], vendorId: t.vendorId ?? undefined });
}

export function setBoarding(tx: Tx, tripId: string, passengerId: string, state: BoardingState, label: string) {
  const t = tx.get('trips', tripId);
  if (!t) return;
  tx.update('trips', t.id, { boarding: { ...(t.boarding ?? {}), [passengerId]: state } }, `${label}: ${state}`);
}

export function setBoardingMany(tx: Tx, tripId: string, ids: string[], state: BoardingState) {
  const t = tx.get('trips', tripId);
  if (!t || !ids.length) return;
  const b = { ...(t.boarding ?? {}) };
  ids.forEach((id) => { b[id] = state; });
  tx.update('trips', t.id, { boarding: b }, `${ids.length} passenger(s): ${state}`);
}

export function reachStop(tx: Tx, tripId: string, index: number, name: string) {
  const t = tx.get('trips', tripId);
  if (!t || t.status !== 'In Progress') return;
  tx.update('trips', t.id, { currentStop: index }, `Reached stop ${index + 1}: ${name}`);
}

export function completeTrip(tx: Tx, tripId: string, v: { endOdometer: number; finalBoarding?: Record<string, BoardingState> }) {
  const t = tx.get('trips', tripId);
  if (!t) throw new Error('Trip not found');
  if (t.status !== 'In Progress') throw new Error('Only a trip in progress can be completed');
  if (t.startOdometer != null && v.endOdometer < t.startOdometer) throw new Error(`End odometer must be ≥ start odometer (${t.startOdometer})`);
  const driven = t.startOdometer != null ? v.endOdometer - t.startOdometer : 0;
  const distanceKm = driven > 0 && driven < 600 ? driven : t.distanceKm;
  const patch: Partial<Trip> = { status: 'Completed', completedAt: new Date().toISOString(), endOdometer: v.endOdometer, distanceKm, boarding: { ...(t.boarding ?? {}), ...(v.finalBoarding ?? {}) } };
  const card = findRateCard(tx.list('rateCards'), t.customerId, t.billingCategory, t.date);
  if (card) patch.customerRate = tripCharge({ distanceKm, startTime: t.startTime }, card).total;
  if (t.vendorId && t.acceptance === 'Pending') patch.acceptance = 'Accepted';
  tx.update('trips', t.id, patch, `Trip completed (${distanceKm} km)`);
  if (t.vehicleId) {
    const veh = tx.get('vehicles', t.vehicleId);
    if (veh) tx.update('vehicles', veh.id, { status: veh.status === 'On Trip' ? 'Available' : veh.status, odometer: Math.max(veh.odometer, v.endOdometer) }, false);
  }
  notify(tx, { title: 'Trip completed', message: `${t.tripCode}: ${distanceKm} km`, type: 'success', link: `/trips/${t.id}`, audience: ['superadmin', 'vendor'], vendorId: t.vendorId ?? undefined });
}

export type TripIssue = 'SOS' | 'Delay' | 'Breakdown' | 'Passenger issue' | 'Other';

export function reportTripIssue(tx: Tx, tripId: string, kind: TripIssue, message: string) {
  const t = tx.get('trips', tripId);
  if (!t) return;
  tx.log(`Reported ${kind}`, 'Trips', t.id, `${t.tripCode}: ${message}`);
  notify(tx, {
    title: kind === 'SOS' ? '🚨 SOS from driver' : `Trip issue: ${kind}`,
    message: `${t.tripCode} (${t.pickup} → ${t.drop}): ${message}`,
    type: kind === 'SOS' || kind === 'Breakdown' ? 'danger' : 'warning',
    link: `/trips/${t.id}`, audience: ['superadmin', 'vendor'], vendorId: t.vendorId ?? undefined,
  });
}
