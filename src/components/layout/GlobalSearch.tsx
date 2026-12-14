import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { usePermissions } from '@/hooks/usePermissions';

/** Global quick search across vehicles, drivers, vendors, customers, trips and invoices (scoped by role). */
export function GlobalSearch() {
  const { db } = useData();
  const { scope } = useScope();
  const { can } = usePermissions();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    const out: { label: string; sub: string; to: string }[] = [];
    if (can('vehicles')) scope('vehicles', db.vehicles).filter((v) => `${v.regNumber} ${v.name}`.toLowerCase().includes(s)).slice(0, 4).forEach((v) => out.push({ label: v.regNumber, sub: `Vehicle · ${v.name}`, to: `/vehicles/${v.id}` }));
    if (can('drivers')) scope('drivers', db.drivers).filter((d) => `${d.name} ${d.driverCode} ${d.mobile}`.toLowerCase().includes(s)).slice(0, 4).forEach((d) => out.push({ label: d.name, sub: `Driver · ${d.driverCode}`, to: `/drivers/${d.id}` }));
    if (can('vendors')) scope('vendors', db.vendors).filter((v) => `${v.name} ${v.vendorCode}`.toLowerCase().includes(s)).slice(0, 3).forEach((v) => out.push({ label: v.name, sub: `Vendor · ${v.vendorCode}`, to: `/vendors/${v.id}` }));
    if (can('employees')) db.employees.filter((e) => `${e.name} ${e.employeeCode}`.toLowerCase().includes(s)).slice(0, 3).forEach((e) => out.push({ label: e.name, sub: `Employee · ${e.employeeCode}`, to: `/employees/${e.id}` }));
    if (can('customers')) db.customers.filter((c) => c.companyName.toLowerCase().includes(s)).slice(0, 3).forEach((c) => out.push({ label: c.companyName, sub: 'Customer', to: '/customers' }));
    if (can('billing')) db.invoices.filter((i) => i.invoiceNumber.toLowerCase().includes(s)).slice(0, 3).forEach((i) => out.push({ label: i.invoiceNumber, sub: 'Invoice', to: `/invoices/${i.id}` }));
    if (can('trips')) scope('trips', db.trips).filter((t) => t.tripCode.toLowerCase().includes(s)).slice(0, 3).forEach((t) => out.push({ label: t.tripCode, sub: `Trip · ${t.date}`, to: `/trips?q=${t.tripCode}` }));
    return out;
  }, [q, db, scope, can]);

  return (
    <div className="relative w-full max-w-sm">
      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
      <input
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search vehicles, drivers, vendors, invoices…"
        aria-label="Global search"
        className="h-9 w-full rounded-lg border border-gray-200 bg-gray-50 pl-8 pr-3 text-sm focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
      />
      {open && q.trim().length >= 2 && (
        <div className="absolute left-0 right-0 top-11 z-40 max-h-80 overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
          {results.length ? results.map((r, i) => (
            <button key={i} type="button" onMouseDown={() => { nav(r.to); setQ(''); setOpen(false); }} className="block w-full px-3 py-2 text-left hover:bg-gray-50">
              <p className="text-sm font-medium text-gray-900">{r.label}</p>
              <p className="text-xs text-gray-500">{r.sub}</p>
            </button>
          )) : <p className="px-3 py-3 text-sm text-gray-500">No matches</p>}
        </div>
      )}
    </div>
  );
}
