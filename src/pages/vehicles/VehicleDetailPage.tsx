import { useParams, Link } from 'react-router-dom';
import { Truck, UserPlus, Pencil, ImagePlus } from 'lucide-react';
import { toast } from 'sonner';
import { useState } from 'react';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/common/PageHeader';
import { Tabs } from '@/components/ui/tabs';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DetailGrid } from '@/components/common/DetailGrid';
import { StatusBadge } from '@/components/common/StatusBadge';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { DataTable } from '@/components/tables/DataTable';
import { ActivityTimeline } from '@/components/common/ActivityTimeline';
import { useDialogs } from '@/components/common/DialogsProvider';
import { Sheet } from '@/components/ui/dialog';
import { EntityForm } from '@/components/forms/EntityForm';
import { FileUpload } from '@/components/forms/FileUpload';
import NotFound from '@/pages/NotFound';
import { DocumentsSection } from '@/pages/legal-documents/DocumentsSection';
import { vehicleFields, vehicleFromForm, vehicleToForm } from './vehicleFields';
import { assignDriver } from './vehicleActions';
import { expiryState, fuelEfficiency, maintenanceTotal, partsCost } from '@/utils/calculations';
import { fmtDate, inr, num } from '@/utils/formatting';
import { sumBy } from '@/utils/id';
import { VEHICLE_STATUSES, type Attachment, type VehicleStatus } from '@/types';

export default function VehicleDetailPage() {
  const { id } = useParams();
  const { db, run } = useData();
  const { scope, role, vendorId } = useScope();
  const { can } = usePermissions();
  const L = useLookups();
  const { prompt } = useDialogs();
  const [editing, setEditing] = useState(false);
  const v = scope('vehicles', db.vehicles).find((x) => x.id === id);
  if (!v) return <NotFound />;

  const trips = db.trips.filter((t) => t.vehicleId === v.id).sort((a, b) => b.date.localeCompare(a.date));
  const jobs = db.maintenance.filter((m) => m.vehicleId === v.id).sort((a, b) => b.requestDate.localeCompare(a.requestDate));
  const fuel = db.fuelLogs.filter((f) => f.vehicleId === v.id).sort((a, b) => b.date.localeCompare(a.date));
  const expenses = db.expenses.filter((e) => e.vehicleId === v.id);
  const docs = db.documents.filter((d) => d.entityType === 'vehicle' && d.entityId === v.id);
  const insurance = docs.filter((d) => d.docType === 'Insurance');
  const incidents = db.incidents.filter((i) => i.vehicleId === v.id);
  const audit = db.auditLogs.filter((a) => a.recordId === v.id || a.recordLabel.includes(v.regNumber));
  const assignments = db.drivers.flatMap((d) => d.assignmentHistory.filter((h) => h.vehicleId === v.id).map((h) => ({ ...h, driver: d.name, driverId: d.id })));
  const eff = fuelEfficiency(db.fuelLogs.filter((f) => f.vehicleId === v.id));
  const revenue = sumBy(trips.filter((t) => t.status === 'Completed' || t.status === 'Invoiced'), (t) => t.customerRate);
  const costFuel = sumBy(fuel, (f) => f.amount), costMaint = sumBy(jobs.filter((j) => j.status === 'Completed'), maintenanceTotal), costExp = sumBy(expenses.filter((e) => e.status === 'Approved'), (e) => e.amount);
  const costIns = sumBy(insurance, (d) => d.chargePaid);
  const canEdit = can('vehicles', 'edit');

  const changeStatus = async () => {
    const r = await prompt({ title: `Change status – ${v.regNumber}`, fields: [{ name: 'status', label: 'Status', type: 'select', required: true, options: VEHICLE_STATUSES }, { name: 'reason', label: 'Reason', type: 'textarea' }], defaults: { status: v.status } });
    if (!r) return;
    run((tx) => tx.update('vehicles', v.id, { status: r.status as VehicleStatus }, `Status changed${r.reason ? `: ${r.reason}` : ''}`));
    toast.success('Vehicle status updated');
  };
  const doAssign = async () => {
    const opts = db.drivers.filter((d) => d.status === 'Active' && (v.vendorId ? d.vendorId === v.vendorId : !d.vendorId)).map((d) => ({ value: d.id, label: d.name }));
    const r = await prompt({ title: 'Assign / reassign driver', fields: [{ name: 'driverId', label: 'Driver', type: 'select', required: true, options: opts }], defaults: { driverId: v.driverId ?? '' } });
    if (!r) return;
    run((tx) => assignDriver(tx, v.id, String(r.driverId), v.driverId));
    toast.success('Driver assigned');
  };
  const addPhoto = (a: Attachment | null) => {
    if (!a) return;
    run((tx) => tx.update('vehicles', v.id, { photos: [...v.photos, a] }, 'Uploaded photograph'));
    toast.success('Photograph added (stored locally)');
  };

  const overview = (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <Card className="xl:col-span-2">
        <CardHeader title="Vehicle information" />
        <CardBody>
          <DetailGrid items={[
            { label: 'Vehicle ID', value: v.vehicleCode }, { label: 'Registration', value: v.regNumber }, { label: 'Name', value: v.name },
            { label: 'Brand / Model', value: `${v.brand} ${v.model}` }, { label: 'Manufacturing year', value: v.year }, { label: 'Vehicle type', value: v.vehicleType },
            { label: 'Category', value: <div className="flex gap-1"><Badge tone="blue">{v.category}</Badge>{v.premium && <Badge tone="violet">Premium</Badge>}{v.luxury && <Badge tone="amber">Luxury</Badge>}</div> },
            { label: 'Seating capacity', value: v.seats }, { label: 'Fuel / Transmission', value: `${v.fuelType} · ${v.transmission}` },
            { label: 'Department', value: v.departmentId ? L.departments[v.departmentId]?.name : '—' }, { label: 'RTA / RTO', value: v.rtoOffice }, { label: 'Registration date', value: fmtDate(v.registrationDate) },
            { label: 'Ownership', value: v.ownershipType }, { label: 'Owner', value: v.ownerName }, { label: 'Vendor', value: v.vendorId ? <Link className="text-brand-700 hover:underline" to={`/vendors/${v.vendorId}`}>{L.vendorName(v.vendorId)}</Link> : 'Company fleet' },
            { label: 'Driver', value: v.driverId ? <Link className="text-brand-700 hover:underline" to={`/drivers/${v.driverId}`}>{L.driverName(v.driverId)}</Link> : 'Not assigned' },
            { label: 'Alert contact', value: v.alertContact }, { label: 'Engine number', value: v.engineNumber }, { label: 'Chassis number', value: v.chassisNumber },
            { label: 'Colour', value: v.colour }, { label: 'Odometer', value: `${num(v.odometer)} km` },
            { label: 'Insurance reference', value: insurance[0] ? `${insurance[0].docNumber} (${fmtDate(insurance[0].expiryDate)})` : '—' },
            { label: 'Fitness certificate', value: docs.find((d) => d.docType === 'Fitness Certificate')?.docNumber ?? '—' },
            { label: 'Verification', value: <StatusBadge status={v.verificationStatus} /> },
          ]} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Photographs" actions={canEdit && <span className="text-xs text-gray-500">{v.photos.length} photo(s)</span>} />
        <CardBody className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {v.photos.filter((p) => p.dataUrl).map((p, i) => <img key={i} src={p.dataUrl} alt={p.name} className="h-28 w-full rounded-lg object-cover" />)}
            {!v.photos.some((p) => p.dataUrl) && <div className="col-span-2 flex h-28 items-center justify-center rounded-lg bg-gray-100 text-gray-400"><Truck className="h-10 w-10" /></div>}
          </div>
          {canEdit && <div><p className="mb-1 flex items-center gap-1 text-xs text-gray-500"><ImagePlus className="h-3 w-3" /> Upload photograph</p><FileUpload onChange={addPhoto} accept="image/*" /></div>}
          <h4 className="pt-2 text-sm font-semibold">Compliance</h4>
          <ul className="space-y-1 text-sm">
            {docs.map((d) => <li key={d.id} className="flex items-center justify-between"><span>{d.docType}</span><StatusBadge status={expiryState(d.expiryDate, db.settings.expiryAlertDays)} /></li>)}
          </ul>
        </CardBody>
      </Card>
    </div>
  );

  return (
    <div>
      <PageHeader
        title={<span className="flex items-center gap-2">{v.regNumber} <StatusBadge status={v.status} /></span>}
        description={`${v.name} · ${v.ownershipType} · ${L.vendorName(v.vendorId)}`}
        icon={<Truck />}
        actions={canEdit && <>
          <Button variant="outline" onClick={doAssign}><UserPlus /> Assign driver</Button>
          <Button variant="outline" onClick={changeStatus}>Change status</Button>
          <Button onClick={() => setEditing(true)}><Pencil /> Edit</Button>
        </>}
      />
      <StatGrid cols={6}>
        <StatCard label="Trips" value={trips.length} />
        <StatCard label="Revenue" value={inr(revenue)} />
        <StatCard label="Fuel cost" value={inr(costFuel)} tone="amber" />
        <StatCard label="Maintenance cost" value={inr(costMaint)} tone="amber" />
        <StatCard label="Fuel efficiency" value={eff ? `${eff} km/${v.fuelType === 'CNG' ? 'kg' : 'l'}` : '—'} tone="sky" />
        <StatCard label="Open jobs" value={jobs.filter((j) => !['Completed', 'Rejected'].includes(j.status)).length} tone="red" />
      </StatGrid>
      <Tabs tabs={[
        { key: 'overview', label: 'Overview', content: overview },
        { key: 'docs', label: `Documents (${docs.length})`, content: <DocumentsSection rows={docs} fixedEntity={{ type: 'vehicle', id: v.id, vendorId: v.vendorId }} hideHeader /> },
        {
          key: 'assign', label: 'Driver Assignment', content: (
            <DataTable data={assignments.map((a, i) => ({ ...a, id: String(i) }))} exportName={`${v.regNumber}-assignments`} columns={[
              { key: 'driver', header: 'Driver', cell: (a) => <Link className="text-brand-700 hover:underline" to={`/drivers/${a.driverId}`}>{a.driver}</Link> },
              { key: 'from', header: 'From', cell: (a) => fmtDate(a.from) }, { key: 'to', header: 'To', cell: (a) => (a.to ? fmtDate(a.to) : <Badge tone="green">Current</Badge>) }, { key: 'by', header: 'Assigned by' },
            ]} toolbar={canEdit && <Button size="sm" onClick={doAssign}><UserPlus /> Reassign</Button>} />
          ),
        },
        {
          key: 'trips', label: `Trip History (${trips.length})`, content: (
            <DataTable data={trips} exportName={`${v.regNumber}-trips`} dateFilter={{ value: (t) => t.date }} columns={[
              { key: 'tripCode', header: 'Trip' }, { key: 'date', header: 'Date', cell: (t) => fmtDate(t.date) }, { key: 'time', header: 'Time', value: (t) => `${t.startTime}–${t.endTime}` },
              { key: 'customer', header: 'Customer', value: (t) => L.customerName(t.customerId) }, { key: 'driver', header: 'Driver', value: (t) => L.driverName(t.driverId) },
              { key: 'route', header: 'Route', value: (t) => `${t.pickup} → ${t.drop}` }, { key: 'distanceKm', header: 'Km', align: 'right' },
              ...(role === 'superadmin' ? [{ key: 'customerRate', header: 'Revenue', align: 'right' as const, cell: (t: (typeof trips)[number]) => inr(t.customerRate) }] : []),
              { key: 'status', header: 'Status', cell: (t) => <StatusBadge status={t.status} /> },
            ]} />
          ),
        },
        {
          key: 'maint', label: `Maintenance (${jobs.length})`, content: (
            <DataTable data={jobs} exportName={`${v.regNumber}-maintenance`} columns={[
              { key: 'requestCode', header: 'Request' }, { key: 'requestDate', header: 'Date', cell: (j) => fmtDate(j.requestDate) }, { key: 'type', header: 'Type' },
              { key: 'description', header: 'Description', className: 'max-w-xs truncate' }, { key: 'workshop', header: 'Workshop', value: (j) => (j.workshopId ? L.workshops[j.workshopId]?.name : '—') },
              { key: 'parts', header: 'Parts', align: 'right', value: (j) => partsCost(j), cell: (j) => inr(partsCost(j)) }, { key: 'total', header: 'Total cost', align: 'right', value: (j) => maintenanceTotal(j), cell: (j) => inr(maintenanceTotal(j)) },
              { key: 'nextServiceDate', header: 'Next service', cell: (j) => fmtDate(j.nextServiceDate) }, { key: 'status', header: 'Status', cell: (j) => <StatusBadge status={j.status} /> },
            ]} toolbar={<Link to="/maintenance"><Button size="sm" variant="outline">Open maintenance</Button></Link>} />
          ),
        },
        {
          key: 'fuel', label: 'Fuel & Expenses', content: (
            <div className="space-y-4">
              <DataTable data={fuel} exportName={`${v.regNumber}-fuel`} columns={[
                { key: 'date', header: 'Date', cell: (f) => fmtDate(f.date) }, { key: 'station', header: 'Station' }, { key: 'quantity', header: 'Qty', align: 'right' },
                { key: 'rate', header: 'Rate', align: 'right', cell: (f) => inr(f.rate, true) }, { key: 'amount', header: 'Amount', align: 'right', cell: (f) => inr(f.amount) }, { key: 'odometer', header: 'Odometer', align: 'right', cell: (f) => num(f.odometer) },
                { key: 'driver', header: 'Driver', value: (f) => L.driverName(f.driverId) }, { key: 'paymentMode', header: 'Payment' },
              ]} />
              <DataTable data={expenses} exportName={`${v.regNumber}-expenses`} columns={[
                { key: 'expenseCode', header: 'Expense' }, { key: 'date', header: 'Date', cell: (e) => fmtDate(e.date) }, { key: 'category', header: 'Category' },
                { key: 'description', header: 'Description' }, { key: 'amount', header: 'Amount', align: 'right', cell: (e) => inr(e.amount) }, { key: 'status', header: 'Status', cell: (e) => <StatusBadge status={e.status} /> },
              ]} />
            </div>
          ),
        },
        { key: 'ins', label: 'Insurance', content: <DocumentsSection rows={insurance} fixedEntity={{ type: 'vehicle', id: v.id, vendorId: v.vendorId }} hideHeader docTypes={['Insurance']} /> },
        {
          key: 'fin', label: 'Financial History', hidden: role === 'driver', content: (
            <Card>
              <CardHeader title="Vehicle P&L (demo)" description="Revenue from completed trips vs direct vehicle costs" />
              <CardBody>
                <DetailGrid cols={4} items={[
                  { label: 'Trip revenue', value: inr(revenue) }, { label: 'Fuel', value: inr(costFuel) }, { label: 'Maintenance', value: inr(costMaint) }, { label: 'Other expenses', value: inr(costExp) },
                  { label: 'Insurance paid', value: inr(costIns) }, { label: 'Incidents', value: inr(sumBy(incidents.filter((i) => i.approvalStatus === 'Approved'), (i) => i.amount)) },
                  { label: 'Vendor payable (contracted)', value: v.vendorId ? inr(sumBy(trips.filter((t) => t.acceptance === 'Accepted' && (t.status === 'Completed' || t.status === 'Invoiced')), (t) => t.vendorRate)) : 'n/a' },
                  { label: 'Contribution', value: <span className="font-semibold">{inr(revenue - costFuel - costMaint - costExp - costIns)}</span> },
                ]} />
              </CardBody>
            </Card>
          ),
        },
        { key: 'log', label: 'Activity Log', content: <Card><CardBody><ActivityTimeline items={audit.map((a) => ({ date: a.at, title: a.action, by: a.user, details: a.next ? `${a.prev ?? ''} → ${a.next}` : a.recordLabel }))} empty="No activity recorded yet for this vehicle" /></CardBody></Card> },
      ]} />
      <Sheet open={editing} onOpenChange={setEditing} title={`Edit ${v.regNumber}`} size="lg" footer={<><Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button><Button type="submit" form="veh-edit">Save</Button></>}>
        {editing && <EntityForm formId="veh-edit" hideActions fields={vehicleFields(db, role, vendorId)} defaultValues={vehicleToForm(v)} onSubmit={(vals) => {
          const patch = vehicleFromForm(vals, v);
          run((tx) => { tx.update('vehicles', v.id, patch); if (patch.driverId && patch.driverId !== v.driverId) assignDriver(tx, v.id, patch.driverId, v.driverId); });
          toast.success('Vehicle updated'); setEditing(false);
        }} />}
      </Sheet>
    </div>
  );
}
