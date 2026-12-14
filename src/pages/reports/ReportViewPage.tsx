import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BarChart3, RotateCcw } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable } from '@/components/tables/DataTable';
import { Card, CardBody } from '@/components/ui/card';
import { Input, Label, Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import NotFound from '@/pages/NotFound';
import type { CollectionKey, DB } from '@/types';
import { fmtMonth, num } from '@/utils/formatting';
import { currentMonth, lastMonths } from '@/utils/dates';
import { sumBy } from '@/utils/id';
import { REPORTS, type ReportCtx, type Row } from './reportDefs';

const SCOPED: CollectionKey[] = ['vehicles', 'drivers', 'vendors', 'trips', 'documents', 'maintenance', 'fuelLogs', 'incidents', 'attendance', 'leaves', 'salaryStructures', 'payslips', 'payrollAdjustments', 'advances', 'incentives', 'driverPerformance', 'settlements', 'vendorContracts', 'expenses'];
/** date field per collection used to pre-filter source data by the selected period */
const DATE_FIELDS: Partial<Record<CollectionKey, string>> = { trips: 'date', fuelLogs: 'date', expenses: 'date', incidents: 'date', attendance: 'date', maintenance: 'requestDate', bankTxns: 'date', stockTxns: 'date', invoices: 'invoiceDate', leaves: 'from', advances: 'requestDate', requisitions: 'date', purchaseOrders: 'date' };

export default function ReportViewPage() {
  const { id } = useParams();
  const { db } = useData();
  const { role, scope } = useScope();
  const { can } = usePermissions();
  const L = useLookups();
  const def = REPORTS.find((r) => r.id === id && r.roles.includes(role));
  const [f, setF] = useState({ from: '', to: '', month: '', vendor: '', vehicle: '', driver: '', customer: '', department: '' });
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  const rows = useMemo(() => {
    if (!def) return [] as Row[];
    let sdb: DB = role === 'superadmin' ? db : { ...db, ...Object.fromEntries(SCOPED.map((k) => [k, scope(k, db[k] as never)])) } as DB;
    if (def.filters.includes('date') && (f.from || f.to)) {
      const patch: Record<string, unknown> = {};
      for (const [k, field] of Object.entries(DATE_FIELDS)) patch[k] = (sdb[k as CollectionKey] as unknown as Record<string, string>[]).filter((r) => (!f.from || (r[field] ?? '').slice(0, 10) >= f.from) && (!f.to || (r[field] ?? '').slice(0, 10) <= f.to));
      sdb = { ...sdb, ...patch } as DB;
    }
    const ctx: ReportCtx = { db: sdb, role, name: { vendor: L.vendorName, vehicle: L.vehicleReg, driver: L.driverName, customer: L.customerName, person: L.personName, dept: (d) => (d ? L.departments[d]?.name ?? '—' : '—') } };
    return def.rows(ctx).filter((r) => {
      if (f.from && typeof r.date === 'string' && r.date.slice(0, 10) < f.from) return false;
      if (f.to && typeof r.date === 'string' && r.date.slice(0, 10) > f.to) return false;
      if (f.month && r.month !== f.month) return false;
      if (f.vendor && (f.vendor === 'company' ? r.vendorId : r.vendorId !== f.vendor)) return false;
      if (f.vehicle && r.vehicleId !== f.vehicle) return false;
      if (f.driver && r.driverId !== f.driver) return false;
      if (f.customer && r.customerId !== f.customer) return false;
      if (f.department && r.departmentId !== f.department) return false;
      return true;
    });
  }, [def, db, role, scope, L, f]);

  if (!def) return <NotFound />;
  const has = (k: string) => def.filters.includes(k as never);
  const vehicles = role === 'superadmin' ? db.vehicles : scope('vehicles', db.vehicles);
  const drivers = role === 'superadmin' ? db.drivers : scope('drivers', db.drivers);
  const totalsCol = def.totals ?? [];

  return (
    <div>
      <PageHeader title={def.name} description={`${def.category} · ${def.description}`} icon={<BarChart3 />} actions={<Link to="/reports"><Button variant="outline"><ArrowLeft /> All reports</Button></Link>} />
      {def.filters.length > 0 && (
        <Card className="no-print mb-4"><CardBody className="flex flex-wrap items-end gap-3">
          {has('date') && <><div><Label>From</Label><Input type="date" value={f.from} onChange={(e) => set('from', e.target.value)} /></div><div><Label>To</Label><Input type="date" value={f.to} onChange={(e) => set('to', e.target.value)} /></div></>}
          {has('month') && <div className="w-44"><Label>Month</Label><Select value={f.month} onChange={(e) => set('month', e.target.value)} placeholder="All months" options={lastMonths(6, currentMonth()).reverse().map((m) => ({ value: m, label: fmtMonth(m) }))} /></div>}
          {has('vendor') && role === 'superadmin' && <div className="w-52"><Label>Vendor</Label><Select value={f.vendor} onChange={(e) => set('vendor', e.target.value)} placeholder="All vendors" options={[{ value: 'company', label: 'Company fleet' }, ...L.options.vendors]} /></div>}
          {has('vehicle') && <div className="w-48"><Label>Vehicle</Label><Select value={f.vehicle} onChange={(e) => set('vehicle', e.target.value)} placeholder="All vehicles" options={vehicles.map((v) => ({ value: v.id, label: v.regNumber }))} /></div>}
          {has('driver') && role !== 'driver' && <div className="w-48"><Label>Driver</Label><Select value={f.driver} onChange={(e) => set('driver', e.target.value)} placeholder="All drivers" options={drivers.map((d) => ({ value: d.id, label: d.name }))} /></div>}
          {has('customer') && role === 'superadmin' && <div className="w-52"><Label>Customer</Label><Select value={f.customer} onChange={(e) => set('customer', e.target.value)} placeholder="All customers" options={L.options.customers} /></div>}
          {has('department') && <div className="w-48"><Label>Department</Label><Select value={f.department} onChange={(e) => set('department', e.target.value)} placeholder="All departments" options={L.options.departments} /></div>}
          <Button variant="ghost" onClick={() => setF({ from: '', to: '', month: '', vendor: '', vehicle: '', driver: '', customer: '', department: '' })}><RotateCcw /> Reset</Button>
        </CardBody></Card>
      )}
      <div className="print-only mb-3 text-sm">{db.settings.company.name} · {def.name} · generated {new Date().toLocaleString('en-IN')}</div>
      <DataTable
        data={rows}
        columns={def.columns}
        exportName={can('reports', 'export') ? def.id : undefined}
        printable
        pageSize={15}
        footer={totalsCol.length > 0 && rows.length > 0 ? (
          <div className="flex flex-wrap gap-x-6 gap-y-1 px-4 py-2 text-sm">
            <span className="font-semibold">Totals ({rows.length} rows):</span>
            {totalsCol.map((k) => { const c = def.columns.find((x) => x.key === k); const t = sumBy(rows, (r) => Number(r[k]) || 0); return <span key={k}>{c?.header}: <b>{c?.cell ? c.cell({ id: 'total', [k]: t }) : num(t)}</b></span>; })}
          </div>
        ) : undefined}
      />
    </div>
  );
}
