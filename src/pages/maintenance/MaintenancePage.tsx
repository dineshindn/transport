import { Check, CheckCircle2, CalendarClock, PackageMinus, Play, Timer, Wrench, X } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { PageHeader } from '@/components/common/PageHeader';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter, DataTable } from '@/components/tables/DataTable';
import { useDialogs } from '@/components/common/DialogsProvider';
import { DetailGrid } from '@/components/common/DetailGrid';
import { Tabs } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { completeMaintenance, issuePart, setMaintenanceStatus } from '@/services/mock/workflows';
import { MAINTENANCE_STATUSES, type MaintenanceJob, type Workshop } from '@/types';
import { maintenanceTotal, partsCost } from '@/utils/calculations';
import { daysUntil, fmtDate, inr, num } from '@/utils/formatting';
import { todayISO } from '@/utils/dates';
import { sumBy } from '@/utils/id';

export default function MaintenancePage() {
  const { db, run, actor } = useData();
  const { role, scope } = useScope();
  const L = useLookups();
  const { prompt } = useDialogs();
  const isAdmin = role === 'superadmin';
  const rows = isAdmin ? db.maintenance : scope('maintenance', db.maintenance);
  const vehicles = isAdmin ? db.vehicles : scope('vehicles', db.vehicles);
  const threshold = db.settings.approvalThresholds.maintenanceAutoLimit;

  const guard = (fn: () => void, msg: string) => { try { fn(); toast.success(msg); } catch (e) { toast.error((e as Error).message); } };
  const move = (j: MaintenanceJob, status: 'Approved' | 'Scheduled' | 'In Progress' | 'Waiting for Parts' | 'Rejected', extra: Record<string, unknown> = {}) =>
    guard(() => run((tx) => setMaintenanceStatus(tx, j.id, status, extra)), `${j.requestCode}: ${status}${status === 'In Progress' ? ' – vehicle marked Under Maintenance' : ''}`);

  const schedule = async (j: MaintenanceJob) => {
    const r = await prompt({ title: `Schedule ${j.requestCode}`, fields: [{ name: 'workshopId', label: 'Workshop', type: 'select', required: true, options: L.options.workshops }, { name: 'startDate', label: 'Scheduled date', type: 'date', required: true }, { name: 'estimatedCost', label: 'Estimated labour cost (₹)', type: 'number', min: 0 }], defaults: { workshopId: j.workshopId ?? '', startDate: todayISO(), estimatedCost: j.estimatedCost } });
    if (r) move(j, 'Scheduled', { workshopId: String(r.workshopId), startDate: String(r.startDate), estimatedCost: Number(r.estimatedCost) || 0 });
  };
  const issue = async (j: MaintenanceJob) => {
    const r = await prompt({ title: `Issue parts – ${j.requestCode}`, description: 'Stock is reduced and the cost is added to this job.', fields: [{ name: 'itemId', label: 'Part', type: 'select', required: true, options: db.inventoryItems.filter((i) => i.status === 'Active').map((i) => ({ value: i.id, label: `${i.name} · ${i.availableStock} ${i.unit} @ ${inr(i.unitCost)}` })) }, { name: 'qty', label: 'Quantity', type: 'number', required: true, min: 1 }], defaults: { qty: 1 } });
    if (!r) return;
    try { run((tx) => issuePart(tx, j.id, String(r.itemId), Number(r.qty), todayISO())); toast.success('Part issued from inventory'); } catch (e) { toast.error((e as Error).message); }
  };
  const complete = async (j: MaintenanceJob) => {
    const v = L.vehicles[j.vehicleId];
    const r = await prompt({
      title: `Complete ${j.requestCode}`, description: `Parts issued: ${inr(partsCost(j))}`,
      fields: [
        { name: 'actualCost', label: 'Labour / workshop cost (₹)', type: 'number', required: true, min: 0 }, { name: 'completionDate', label: 'Completion date', type: 'date', required: true },
        { name: 'nextServiceDate', label: 'Next service date', type: 'date' }, { name: 'nextServiceOdometer', label: 'Next service odometer', type: 'number', min: 0 },
        { name: 'accountId', label: 'Pay workshop from', type: 'select', required: true, options: L.options.accounts }, { name: 'invoice', label: 'Workshop invoice', type: 'file', span: 2 },
      ],
      defaults: { actualCost: j.estimatedCost, completionDate: todayISO(), nextServiceOdometer: (v?.odometer ?? j.odometer) + 10000, accountId: db.bankAccounts[0]?.id },
    });
    if (!r) return;
    run((tx) => {
      completeMaintenance(tx, j.id, { actualCost: Number(r.actualCost) || 0, completionDate: String(r.completionDate), nextServiceDate: String(r.nextServiceDate ?? ''), nextServiceOdometer: Number(r.nextServiceOdometer) || 0, accountId: String(r.accountId) });
      if (r.invoice) tx.update('maintenance', j.id, { invoice: r.invoice as MaintenanceJob['invoice'] }, false);
    });
    toast.success('Maintenance completed – vehicle available again');
  };

  const jobs = (
    <EntityPage
      collection="maintenance"
      module="maintenance"
      title="Maintenance requests"
      singular="Maintenance request"
      hideHeader
      rows={rows}
      code={{ field: 'requestCode', key: 'maintenance', pad: 4 }}
      defaults={{ status: 'Requested', parts: [], actualCost: 0, startDate: '', completionDate: '', nextServiceDate: '', nextServiceOdometer: 0, requestedBy: actor.name, requestDate: todayISO(), workshopId: null }}
      fields={() => [
        { name: 'vehicleId', label: 'Vehicle', type: 'select', required: true, options: vehicles.map((v) => ({ value: v.id, label: `${v.regNumber} · ${v.name}` })) },
        { name: 'type', label: 'Maintenance type', type: 'select', required: true, options: db.maintenanceCategories.map((c) => c.name) },
        { name: 'priority', label: 'Priority', type: 'select', required: true, options: ['Low', 'Medium', 'High', 'Critical'] },
        { name: 'requestDate', label: 'Request date', type: 'date', required: true },
        { name: 'odometer', label: 'Odometer (km)', type: 'number', min: 0 },
        { name: 'estimatedCost', label: 'Estimated cost (₹)', type: 'number', min: 0, help: `Auto-approved up to ${inr(threshold)}` },
        ...(isAdmin ? [{ name: 'workshopId', label: 'Workshop', type: 'select' as const, options: [{ value: '', label: 'Not assigned' }, ...L.options.workshops] }] : []),
        { name: 'description', label: 'Problem description', type: 'textarea', required: true, span: 2 },
      ]}
      toForm={(j) => ({ ...j, workshopId: j.workshopId ?? '' })}
      fromForm={(v) => {
        const veh = L.vehicles[String(v.vehicleId)];
        return { vehicleId: String(v.vehicleId), driverId: veh?.driverId ?? null, vendorId: veh?.vendorId ?? null, type: String(v.type), priority: v.priority as MaintenanceJob['priority'], requestDate: String(v.requestDate), odometer: Number(v.odometer) || veh?.odometer || 0, estimatedCost: Number(v.estimatedCost) || 0, workshopId: v.workshopId ? String(v.workshopId) : null, description: String(v.description) };
      }}
      afterSave={(tx, rec, isNew) => { if (isNew && rec.estimatedCost > 0 && rec.estimatedCost <= threshold && isAdmin) setMaintenanceStatus(tx, rec.id, 'Approved'); }}
      allowEdit={(j) => ['Requested', 'Approved', 'Scheduled'].includes(j.status)}
      allowDelete={(j) => j.status === 'Requested' || j.status === 'Rejected'}
      initialSort={{ key: 'requestDate', desc: true }}
      dateFilter={{ value: (j) => j.requestDate }}
      columns={[
        { key: 'requestCode', header: 'Request' },
        { key: 'vehicle', header: 'Vehicle', value: (j) => L.vehicleReg(j.vehicleId) },
        { key: 'type', header: 'Type' },
        { key: 'priority', header: 'Priority', cell: (j) => <Badge tone={j.priority === 'Critical' ? 'red' : j.priority === 'High' ? 'orange' : j.priority === 'Medium' ? 'amber' : 'gray'}>{j.priority}</Badge> },
        { key: 'requestDate', header: 'Requested', cell: (j) => fmtDate(j.requestDate) },
        { key: 'workshop', header: 'Workshop', value: (j) => (j.workshopId ? L.workshops[j.workshopId]?.name : '—') },
        { key: 'estimatedCost', header: 'Estimate', align: 'right', cell: (j) => inr(j.estimatedCost) },
        { key: 'total', header: 'Actual (labour+parts)', align: 'right', value: maintenanceTotal, cell: (j) => (j.status === 'Completed' || j.parts.length ? inr(maintenanceTotal(j)) : '—') },
        { key: 'status', header: 'Status', cell: (j) => <StatusBadge status={j.status} /> },
      ]}
      filters={[fieldFilter('status', 'Status', MAINTENANCE_STATUSES), fieldFilter('type', 'Type', db.maintenanceCategories.map((c) => c.name)), fieldFilter('priority', 'Priority', ['Low', 'Medium', 'High', 'Critical']), fieldFilter('vehicleId', 'Vehicle', vehicles.map((v) => ({ value: v.id, label: v.regNumber })))]}
      stats={(r) => [
        { label: 'Requests', value: r.length, icon: <Wrench /> },
        { label: 'Awaiting approval', value: r.filter((j) => j.status === 'Requested').length, tone: 'amber' },
        { label: 'In workshop', value: r.filter((j) => ['In Progress', 'Waiting for Parts'].includes(j.status)).length, tone: 'sky' },
        { label: 'Completed', value: r.filter((j) => j.status === 'Completed').length },
        { label: 'Cost (completed)', value: inr(sumBy(r.filter((j) => j.status === 'Completed'), maintenanceTotal)), tone: 'violet' },
      ]}
      detail={(j) => (
        <div className="space-y-4">
          <DetailGrid cols={2} items={[
            { label: 'Vehicle', value: `${L.vehicleReg(j.vehicleId)} (${num(j.odometer)} km)` }, { label: 'Driver', value: L.driverName(j.driverId) }, { label: 'Requested by', value: `${j.requestedBy} on ${fmtDate(j.requestDate)}` },
            { label: 'Workshop', value: j.workshopId ? L.workshops[j.workshopId]?.name : '—' }, { label: 'Start / completion', value: `${fmtDate(j.startDate)} – ${fmtDate(j.completionDate)}` },
            { label: 'Next service', value: j.nextServiceDate ? `${fmtDate(j.nextServiceDate)} / ${num(j.nextServiceOdometer)} km` : '—' }, { label: 'Description', value: j.description, span: true },
            { label: 'Labour cost', value: inr(j.actualCost) }, { label: 'Parts cost', value: inr(partsCost(j)) }, { label: 'Invoice', value: j.invoice?.name ?? '—' },
          ]} />
          <div><h4 className="mb-1 text-sm font-semibold">Parts issued</h4>
            {j.parts.length ? <ul className="divide-y divide-gray-100 text-sm">{j.parts.map((p, i) => <li key={i} className="flex justify-between py-1.5"><span>{L.items[p.itemId]?.name} × {p.qty}</span><span>{inr(p.qty * p.unitCost)}</span></li>)}</ul> : <p className="text-sm text-gray-500">No parts issued.</p>}
          </div>
        </div>
      )}
      actions={[
        { label: 'Approve', icon: <Check />, permission: 'approve', show: (j) => j.status === 'Requested', onClick: (j) => move(j, 'Approved') },
        { label: 'Reject', icon: <X />, permission: 'reject', danger: true, show: (j) => j.status === 'Requested', onClick: (j) => move(j, 'Rejected') },
        { label: 'Schedule', icon: <CalendarClock />, permission: 'edit', show: (j) => j.status === 'Approved', onClick: schedule },
        { label: 'Start work', icon: <Play />, permission: 'edit', show: (j) => j.status === 'Scheduled' || j.status === 'Approved' || j.status === 'Waiting for Parts', onClick: (j) => move(j, 'In Progress') },
        { label: 'Waiting for parts', icon: <Timer />, permission: 'edit', show: (j) => j.status === 'In Progress', onClick: (j) => move(j, 'Waiting for Parts') },
        { label: 'Issue parts', icon: <PackageMinus />, permission: 'edit', show: (j) => ['In Progress', 'Waiting for Parts', 'Scheduled'].includes(j.status) && isAdmin, onClick: issue },
        { label: 'Complete', icon: <CheckCircle2 />, permission: 'approve', show: (j) => j.status === 'In Progress', onClick: complete },
      ]}
      sheetSize="lg"
    />
  );

  const upcoming = db.maintenance.filter((m) => m.status === 'Completed' && m.nextServiceDate && vehicles.some((v) => v.id === m.vehicleId))
    .sort((a, b) => b.completionDate.localeCompare(a.completionDate))
    .filter((m, i, arr) => arr.findIndex((x) => x.vehicleId === m.vehicleId) === i)
    .sort((a, b) => a.nextServiceDate.localeCompare(b.nextServiceDate));

  const workshops = (
    <EntityPage
      collection="workshops"
      module="maintenance"
      title="Workshops"
      singular="Workshop"
      hideHeader
      defaults={{ status: 'Active' }}
      fields={() => [{ name: 'name', label: 'Name', required: true }, { name: 'contactPerson', label: 'Contact person' }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'city', label: 'City', type: 'select', options: db.cities.map((c) => c.name) }, { name: 'specialization', label: 'Specialization' }, { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] }]}
      toForm={(w) => ({ ...w })}
      fromForm={(v) => ({ name: String(v.name), contactPerson: String(v.contactPerson ?? ''), phone: String(v.phone ?? ''), city: String(v.city ?? ''), specialization: String(v.specialization ?? ''), status: v.status as Workshop['status'] })}
      columns={[{ key: 'name', header: 'Workshop' }, { key: 'contactPerson', header: 'Contact' }, { key: 'phone', header: 'Phone' }, { key: 'city', header: 'City' }, { key: 'specialization', header: 'Specialization' }, { key: 'jobs', header: 'Jobs', align: 'right', value: (w) => db.maintenance.filter((m) => m.workshopId === w.id).length }, { key: 'status', header: 'Status', cell: (w) => <StatusBadge status={w.status} /> }]}
      rows={db.workshops}
    />
  );

  return (
    <div>
      <PageHeader title="Vehicle Maintenance" description="Request → approval → schedule → workshop → parts issue → completion. Vehicles are unavailable while work is in progress." icon={<Wrench />} />
      <Tabs tabs={[
        { key: 'jobs', label: 'Requests & jobs', content: jobs },
        {
          key: 'sched', label: 'Service schedule', content: (
            <DataTable data={upcoming} exportName="service-schedule" columns={[
              { key: 'vehicle', header: 'Vehicle', value: (m) => L.vehicleReg(m.vehicleId) }, { key: 'last', header: 'Last service', value: (m) => m.completionDate, cell: (m) => `${fmtDate(m.completionDate)} · ${m.type}` },
              { key: 'nextServiceDate', header: 'Next service', cell: (m) => fmtDate(m.nextServiceDate) }, { key: 'nextServiceOdometer', header: 'Due at km', align: 'right', cell: (m) => num(m.nextServiceOdometer) },
              { key: 'odo', header: 'Current km', align: 'right', value: (m) => L.vehicles[m.vehicleId]?.odometer ?? 0, cell: (m) => num(L.vehicles[m.vehicleId]?.odometer ?? 0) },
              { key: 'due', header: 'Due status', value: (m) => daysUntil(m.nextServiceDate), cell: (m) => { const d = daysUntil(m.nextServiceDate); const kmOver = (L.vehicles[m.vehicleId]?.odometer ?? 0) >= m.nextServiceOdometer && m.nextServiceOdometer > 0; return <StatusBadge status={d < 0 || kmOver ? 'Overdue' : d <= 15 ? 'Due Soon' : 'Scheduled'} />; } },
            ]} />
          ),
        },
        { key: 'ws', label: 'Workshops', hidden: !isAdmin, content: workshops },
      ]} />
    </div>
  );
}
