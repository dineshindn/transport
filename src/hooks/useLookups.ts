import { useMemo } from 'react';
import { useData } from '@/contexts/DataContext';
import { indexBy } from '@/utils/id';

/** Fast id → record lookups and display-name helpers shared by every page. */
export function useLookups() {
  const { db } = useData();
  return useMemo(() => {
    const vendors = indexBy(db.vendors), vehicles = indexBy(db.vehicles), drivers = indexBy(db.drivers), employees = indexBy(db.employees);
    const customers = indexBy(db.customers), routes = indexBy(db.routes), departments = indexBy(db.departments), positions = indexBy(db.positions);
    const items = indexBy(db.inventoryItems), suppliers = indexBy(db.suppliers), workshops = indexBy(db.workshops), accounts = indexBy(db.bankAccounts);
    const contracts = indexBy(db.vendorContracts), customerContracts = indexBy(db.customerContracts), branches = indexBy(db.branches);
    const vendorName = (id?: string | null) => (id ? vendors[id]?.name ?? '—' : 'Karunadu (Company)');
    const vehicleReg = (id?: string | null) => (id ? vehicles[id]?.regNumber ?? '—' : '—');
    const driverName = (id?: string | null) => (id ? drivers[id]?.name ?? '—' : '—');
    const customerName = (id?: string | null) => (id ? customers[id]?.companyName ?? '—' : '—');
    const personName = (type: string, id: string) => (type === 'driver' ? drivers[id]?.name : employees[id]?.name) ?? '—';
    const opt = <T extends { id: string }>(arr: T[], label: (t: T) => string) => arr.map((t) => ({ value: t.id, label: label(t) }));
    return {
      vendors, vehicles, drivers, employees, customers, routes, departments, positions, items, suppliers, workshops, accounts, contracts, customerContracts, branches,
      vendorName, vehicleReg, driverName, customerName, personName,
      options: {
        vendors: opt(db.vendors, (v) => v.name),
        activeVendors: opt(db.vendors.filter((v) => v.status === 'Active'), (v) => v.name),
        vehicles: opt(db.vehicles, (v) => `${v.regNumber} · ${v.name}`),
        drivers: opt(db.drivers, (d) => `${d.name} (${d.driverCode})`),
        employees: opt(db.employees, (e) => `${e.name} (${e.employeeCode})`),
        customers: opt(db.customers, (c) => c.companyName),
        routes: opt(db.routes, (r) => r.name),
        departments: opt(db.departments, (d) => d.name),
        positions: opt(db.positions, (p) => p.name),
        branches: opt(db.branches, (p) => p.name),
        items: opt(db.inventoryItems, (i) => `${i.name} (${i.sku})`),
        suppliers: opt(db.suppliers, (s) => s.name),
        workshops: opt(db.workshops, (w) => w.name),
        accounts: opt(db.bankAccounts, (a) => `${a.bankName} – ${a.accountName}`),
        names: (arr: { name: string; status?: string }[]) => arr.filter((x) => x.status !== 'Inactive').map((x) => ({ value: x.name, label: x.name })),
      },
    };
  }, [db]);
}
