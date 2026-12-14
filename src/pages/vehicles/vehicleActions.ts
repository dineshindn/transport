import type { Tx } from '@/services/mock/Tx';
import { todayISO } from '@/utils/dates';

/** Assign a driver to a vehicle keeping both sides and the assignment history consistent. */
export function assignDriver(tx: Tx, vehicleId: string, driverId: string, previousDriverId: string | null) {
  const today = todayISO();
  const driver = tx.get('drivers', driverId);
  if (!driver) return;
  // release previous driver of this vehicle
  if (previousDriverId && previousDriverId !== driverId) {
    const prev = tx.get('drivers', previousDriverId);
    if (prev) tx.update('drivers', prev.id, { vehicleId: null, assignmentHistory: prev.assignmentHistory.map((h) => (h.vehicleId === vehicleId && !h.to ? { ...h, to: today } : h)) }, 'Released from vehicle');
  }
  // release driver's old vehicle
  if (driver.vehicleId && driver.vehicleId !== vehicleId) {
    const oldV = tx.get('vehicles', driver.vehicleId);
    if (oldV && oldV.driverId === driverId) tx.update('vehicles', oldV.id, { driverId: null }, 'Driver reassigned away');
  }
  const history = driver.assignmentHistory.map((h) => (!h.to && h.vehicleId !== vehicleId ? { ...h, to: today } : h));
  if (!history.some((h) => h.vehicleId === vehicleId && !h.to)) history.push({ vehicleId, from: today, by: 'Superadmin' });
  tx.update('drivers', driverId, { vehicleId, assignmentHistory: history }, 'Assigned vehicle');
  const v = tx.get('vehicles', vehicleId);
  if (v && v.driverId !== driverId) tx.update('vehicles', vehicleId, { driverId }, 'Assigned driver');
}
