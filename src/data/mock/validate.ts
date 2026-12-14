import type { DB } from '@/types';

/** Dev-time referential integrity check of the mock dataset. Returns a list of problems. */
export function validateSeed(db: DB): string[] {
  const errors: string[] = [];
  const ids = (arr: { id: string }[]) => new Set(arr.map((x) => x.id));
  const vendors = ids(db.vendors), vehicles = ids(db.vehicles), drivers = ids(db.drivers), customers = ids(db.customers);
  const persons = new Set([...drivers, ...ids(db.employees)]);
  db.vehicles.forEach((v) => { if (v.vendorId && !vendors.has(v.vendorId)) errors.push(`Vehicle ${v.vehicleCode} → missing vendor`); if (v.driverId && !drivers.has(v.driverId)) errors.push(`Vehicle ${v.vehicleCode} → missing driver`); });
  db.drivers.forEach((d) => { if (d.vehicleId && !vehicles.has(d.vehicleId)) errors.push(`Driver ${d.driverCode} → missing vehicle`); });
  db.trips.forEach((t) => { if (!customers.has(t.customerId)) errors.push(`Trip ${t.tripCode} → missing customer`); if (t.vehicleId && !vehicles.has(t.vehicleId)) errors.push(`Trip ${t.tripCode} → missing vehicle`); });
  db.payslips.forEach((p) => { if (!persons.has(p.personId)) errors.push(`Payslip ${p.id} → missing person`); });
  db.maintenance.forEach((m) => { if (!vehicles.has(m.vehicleId)) errors.push(`Maintenance ${m.requestCode} → missing vehicle`); });
  const jobs = ids(db.maintenance);
  db.stockTxns.forEach((s) => { if (s.maintenanceId && !jobs.has(s.maintenanceId)) errors.push(`Stock txn ${s.txnCode} → missing maintenance job`); });
  const tripIds = ids(db.trips);
  db.settlements.forEach((s) => s.tripIds.forEach((t) => { if (!tripIds.has(t)) errors.push(`Settlement ${s.settlementCode} → missing trip`); }));
  db.invoices.forEach((i) => { if (!customers.has(i.customerId)) errors.push(`Invoice ${i.invoiceNumber} → missing customer`); });
  db.inventoryItems.forEach((i) => { if (i.availableStock < 0) errors.push(`Item ${i.sku} negative stock`); });
  return errors;
}
