import { Link, useParams } from 'react-router-dom';
import { Database } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { PageHeader } from '@/components/common/PageHeader';
import { fieldFilter } from '@/components/tables/DataTable';
import { cn } from '@/utils/cn';
import { MASTER_KEYS, type DB, type MasterKey, type MasterRecord } from '@/types';

export const MASTER_META: Record<MasterKey, { label: string; valueLabel?: string; usedBy?: (db: DB, r: MasterRecord) => boolean }> = {
  branches: { label: 'Branches', usedBy: (db, r) => db.employees.some((e) => e.branchId === r.id) },
  departments: { label: 'Departments', usedBy: (db, r) => db.employees.some((e) => e.departmentId === r.id) },
  positions: { label: 'Positions', usedBy: (db, r) => db.employees.some((e) => e.positionId === r.id) },
  vehicleTypes: { label: 'Vehicle Types', usedBy: (db, r) => db.vehicles.some((v) => v.vehicleType === r.name) },
  vehicleCategories: { label: 'Vehicle Categories', valueLabel: 'Seats' },
  fuelTypes: { label: 'Fuel Types', usedBy: (db, r) => db.vehicles.some((v) => v.fuelType === r.name) },
  ownershipTypes: { label: 'Ownership Types' },
  cities: { label: 'Cities' },
  states: { label: 'States' },
  vendorCategories: { label: 'Vendor Categories', usedBy: (db, r) => db.vendors.some((v) => v.categoryId === r.id) },
  expenseCategories: { label: 'Expense Categories' },
  maintenanceCategories: { label: 'Maintenance Categories' },
  inventoryCategories: { label: 'Inventory Categories', usedBy: (db, r) => db.inventoryItems.some((i) => i.category === r.name) },
  salaryComponents: { label: 'Salary Components' },
  commissionTypes: { label: 'Commission Types' },
  leaveTypes: { label: 'Leave Types', valueLabel: 'Annual quota (days)' },
  financialYears: { label: 'Financial Years' },
  shifts: { label: 'Shifts / Attendance Settings' },
};

export default function MastersPage() {
  const { key } = useParams();
  const { db } = useData();
  const active = (MASTER_KEYS as readonly string[]).includes(key ?? '') ? (key as MasterKey) : 'departments';
  const meta = MASTER_META[active];

  return (
    <div>
      <PageHeader title="Master Data" description="Reference data used across modules. Records in use cannot be deleted – mark them Inactive instead." icon={<Database />} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[230px_1fr]">
        <nav className="flex gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white p-2 lg:flex-col">
          {MASTER_KEYS.map((k) => (
            <Link key={k} to={`/masters/${k}`} className={cn('flex items-center justify-between whitespace-nowrap rounded-lg px-3 py-2 text-sm', k === active ? 'bg-brand-50 font-medium text-brand-700' : 'text-gray-600 hover:bg-gray-50')}>
              {MASTER_META[k].label}<span className="ml-2 text-xs text-gray-400">{db[k].length}</span>
            </Link>
          ))}
        </nav>
        <div className="min-w-0">
          <EntityPage
            key={active}
            collection={active}
            module="masters"
            title={meta.label}
            singular={meta.label.replace(/ies$/, 'y').replace(/s$/, '')}
            hideHeader
            defaults={{ status: 'Active' }}
            fields={() => [
              { name: 'name', label: 'Name', required: true },
              { name: 'code', label: 'Code' },
              ...(meta.valueLabel ? [{ name: 'value', label: meta.valueLabel, type: 'number' as const, min: 0 }] : []),
              { name: 'description', label: 'Description', type: 'textarea', span: 2 },
              { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] },
            ]}
            toForm={(r) => ({ ...r })}
            fromForm={(v) => ({ name: String(v.name), code: String(v.code ?? ''), description: String(v.description ?? ''), status: v.status as MasterRecord['status'], ...(meta.valueLabel ? { value: Number(v.value) || 0 } : {}) })}
            columns={[
              { key: 'name', header: 'Name', cell: (r) => <span className="font-medium">{r.name}</span> },
              { key: 'code', header: 'Code' },
              ...(meta.valueLabel ? [{ key: 'value', header: meta.valueLabel, align: 'right' as const }] : []),
              { key: 'description', header: 'Description', className: 'max-w-md truncate' },
              { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
            ]}
            filters={[fieldFilter('status', 'Status', ['Active', 'Inactive'])]}
            deleteGuard={(r, d) => (meta.usedBy?.(d, r) ? `${r.name} is in use – mark it Inactive instead.` : null)}
            rows={db[active]}
            exportName={`master-${active}`}
            pageSize={15}
          />
        </div>
      </div>
    </div>
  );
}
