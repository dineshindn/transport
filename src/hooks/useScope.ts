import { useMemo } from 'react';
import type { CollectionKey, RecordOf } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';

/**
 * Frontend data-scope filtering for the demo roles.
 * Vendors only ever see their own business records; drivers only their own personal records.
 */
export function useScope() {
  const { role, vendorId, driverId } = useAuth();
  const { db } = useData();

  return useMemo(() => {
    const vendorDrivers = new Set(db.drivers.filter((d) => d.vendorId === vendorId).map((d) => d.id));
    const vendorVehicles = new Set(db.vehicles.filter((v) => v.vendorId === vendorId).map((v) => v.id));
    const me = db.drivers.find((d) => d.id === driverId);
    const myVehicles = new Set(db.vehicles.filter((v) => v.driverId === driverId || v.id === me?.vehicleId).map((v) => v.id));

    function scope<K extends CollectionKey>(k: K, rows: RecordOf<K>[]): RecordOf<K>[] {
      if (role === 'superadmin') return rows;
      const r = rows as unknown as Record<string, unknown>[];
      const by = (f: (x: Record<string, unknown>) => boolean) => r.filter(f) as unknown as RecordOf<K>[];
      const isVendor = role === 'vendor';
      switch (k) {
        case 'vehicles': return by((x) => (isVendor ? x.vendorId === vendorId : myVehicles.has(x.id as string)));
        case 'drivers': return by((x) => (isVendor ? x.vendorId === vendorId : x.id === driverId));
        case 'vendors': return by((x) => isVendor && x.id === vendorId);
        case 'trips': return by((x) => (isVendor ? x.vendorId === vendorId : x.driverId === driverId));
        case 'documents': return by((x) => (isVendor ? x.vendorId === vendorId : (x.entityType === 'driver' && x.entityId === driverId) || (x.entityType === 'vehicle' && myVehicles.has(x.entityId as string))));
        case 'maintenance':
        case 'fuelLogs':
        case 'incidents':
          return by((x) => (isVendor ? vendorVehicles.has(x.vehicleId as string) : x.driverId === driverId || (k === 'maintenance' && myVehicles.has(x.vehicleId as string))));
        case 'attendance':
        case 'leaves':
        case 'salaryStructures':
        case 'payslips':
        case 'payrollAdjustments':
          return by((x) => x.personType === 'driver' && (isVendor ? vendorDrivers.has(x.personId as string) : x.personId === driverId));
        case 'advances':
        case 'incentives':
        case 'driverPerformance':
          return by((x) => (isVendor ? vendorDrivers.has(x.driverId as string) : x.driverId === driverId));
        case 'settlements':
        case 'vendorContracts':
          return by((x) => isVendor && x.vendorId === vendorId);
        case 'expenses': return by((x) => (isVendor ? x.vendorId === vendorId : x.driverId === driverId));
        default: return [];
      }
    }
    return { role, vendorId, driverId, scope, vendorDrivers, vendorVehicles, myVehicles, me };
  }, [role, vendorId, driverId, db.drivers, db.vehicles]);
}
