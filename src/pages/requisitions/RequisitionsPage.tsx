import { CalendarCheck2, Check, CheckCircle2, ClipboardList, IdCard, Truck, X, Ban } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useLookups } from '@/hooks/useLookups';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { useDialogs } from '@/components/common/DialogsProvider';
import { WorkflowSteps } from '@/components/common/WorkflowSteps';
import { DetailGrid } from '@/components/common/DetailGrid';
import { ActivityTimeline } from '@/components/common/ActivityTimeline';
import { BILLING_CATEGORIES, REQUISITION_FLOW, type DB, type Requisition, type RequisitionStatus } from '@/types';
import { findRateCard, tripCharge } from '@/utils/calculations';
import { fmtDate } from '@/utils/formatting';
import type { Tx } from '@/services/mock/Tx';

/** Vendor rate for a trip from the vendor's active contract (fixed per trip models), else 0. */
export function vendorRateFor(db: Pick<DB, 'vendorContracts'>, vendorId: string | null, date: string) {
  if (!vendorId) return 0;
  const c = db.vendorContracts.find((x) => x.vendorId === vendorId && x.status === 'Active' && x.effectiveFrom <= date && x.effectiveTo >= date);
  return c && (c.model === 'Fixed Per Trip' || c.model === 'Slab Based') ? (c.model === 'Slab Based' ? c.slabs[0]?.rate ?? 0 : c.rate) : 0;
}

export default function RequisitionsPage() {
  const { db, run, actor } = useData();
  const L = useLookups();
  const { prompt } = useDialogs();

  const step = (tx: Tx, r: Requisition, status: RequisitionStatus, patch: Partial<Requisition> = {}, note?: string) =>
    tx.update('requisitions', r.id, { status, ...patch, history: [...r.history, { date: new Date().toISOString(), action: status, by: actor.name, details: note }] }, `Requisition ${status}`);

  const simple = (r: Requisition, status: RequisitionStatus) => { run((tx) => step(tx, r, status)); toast.success(`Requisition ${r.reqCode}: ${status}`); };
  const reject = async (r: Requisition, status: 'Rejected' | 'Cancelled') => {
    const v = await prompt({ title: `${status === 'Rejected' ? 'Reject' : 'Cancel'} ${r.reqCode}`, fields: [{ name: 'reason', label: 'Reason', type: 'textarea', required: true }] });
    if (!v) return;
    run((tx) => {
      step(tx, r, status, {}, String(v.reason));
      if (r.tripId) tx.update('trips', r.tripId, { status: 'Cancelled' }, 'Trip cancelled with requisition');
    });
    toast.success(`Requisition ${status.toLowerCase()}`);
  };
  const allocateVehicle = async (r: Requisition) => {
    const opts = db.vehicles.filter((v) => v.status === 'Available' && v.verificationStatus === 'Verified' && (v.category === r.vehicleType || (r.vehicleType === 'Premium' && v.premium) || (r.vehicleType === 'Luxury' && v.luxury)) && (r.drivenBy !== 'Vendor Driver' || v.vendorId) && (r.drivenBy !== 'Company Driver' || !v.vendorId))
      .map((v) => ({ value: v.id, label: `${v.regNumber} · ${v.name} · ${L.vendorName(v.vendorId)}` }));
    if (!opts.length) { toast.error(`No available verified ${r.vehicleType} vehicle matches this requisition.`); return; }
    const v = await prompt({ title: `Allocate vehicle – ${r.reqCode}`, description: `Needs ${r.vehicleType} for ${r.passengers} passenger(s) on ${fmtDate(r.date)}`, fields: [{ name: 'vehicleId', label: 'Available vehicle', type: 'select', required: true, options: opts }], submitLabel: 'Allocate' });
    if (!v) return;
    const veh = L.vehicles[String(v.vehicleId)];
    run((tx) => step(tx, r, 'Vehicle Allocated', { vehicleId: veh.id, driverId: veh.driverId ?? r.driverId }, veh.regNumber));
    toast.success(`Vehicle ${veh.regNumber} allocated`);
  };
  const allocateDriver = async (r: Requisition) => {
    const veh = r.vehicleId ? L.vehicles[r.vehicleId] : undefined;
    const opts = db.drivers.filter((d) => d.status === 'Active' && d.leaveStatus === 'Available' && (veh?.vendorId ? d.vendorId === veh.vendorId : !d.vendorId)).map((d) => ({ value: d.id, label: `${d.name}${d.vehicleId === r.vehicleId ? ' (assigned to vehicle)' : ''}` }));
    const v = await prompt({ title: `Allocate driver – ${r.reqCode}`, fields: [{ name: 'driverId', label: 'Driver', type: 'select', required: true, options: opts }], defaults: { driverId: r.driverId ?? veh?.driverId ?? '' }, submitLabel: 'Allocate' });
    if (!v) return;
    run((tx) => step(tx, r, 'Driver Allocated', { driverId: String(v.driverId) }, L.driverName(String(v.driverId))));
    toast.success('Driver allocated');
  };
  const schedule = (r: Requisition) => {
    const veh = r.vehicleId ? L.vehicles[r.vehicleId] : undefined;
    if (!veh || !r.driverId) { toast.error('Allocate a vehicle and driver first.'); return; }
    const route = r.routeId ? L.routes[r.routeId] : undefined;
    const card = r.customerId ? findRateCard(db.rateCards, r.customerId, r.vehicleType, r.date) : undefined;
    const km = route?.distanceKm ?? 30;
    run((tx) => {
      const trip = tx.create('trips', {
        tripCode: tx.nextCode('trip', 5), date: r.date, customerId: r.customerId ?? '', contractId: card?.contractId ?? null, routeId: r.routeId, vehicleId: veh.id, driverId: r.driverId, vendorId: veh.vendorId,
        pickup: r.pickupPoint || r.from, drop: r.to, startTime: r.timeFrom, endTime: r.timeTo, passengers: r.passengers, distanceKm: km, tripType: 'Ad-hoc', billingCategory: r.vehicleType,
        customerRate: card ? tripCharge({ distanceKm: km, startTime: r.timeFrom }, card).total : 0, vendorRate: vendorRateFor(db, veh.vendorId, r.date), driverIncentive: 0,
        status: 'Assigned', validationStatus: card ? 'Valid' : 'Invalid', acceptance: veh.vendorId ? 'Pending' : 'Accepted', invoiceId: null, settlementId: null, source: 'Requisition',
        validationErrors: card ? [] : ['No rate card for customer/category on trip date'],
      }, `Trip created from ${r.reqCode}`);
      step(tx, r, 'Scheduled', { tripId: trip.id }, trip.tripCode);
    });
    toast.success('Trip scheduled');
  };
  const complete = (r: Requisition) => {
    run((tx) => {
      step(tx, r, 'Completed');
      if (r.tripId) tx.update('trips', r.tripId, { status: 'Completed', acceptance: 'Accepted' }, 'Trip completed');
    });
    toast.success('Requisition completed');
  };

  return (
    <EntityPage
      collection="requisitions"
      module="requisitions"
      title="Requisition Management"
      singular="Requisition"
      icon={<ClipboardList />}
      description="Request → approval → vehicle allocation → driver allocation → schedule (creates trip) → completion."
      code={{ field: 'reqCode', key: 'requisition', pad: 4 }}
      defaults={{ status: 'Pending', vehicleId: null, driverId: null, tripId: null, history: [], toleranceMin: 15, requestedBy: actor.name }}
      fields={() => [
        { name: 'requisitionFor', label: 'Requisition for', required: true, placeholder: 'Department / shift / guest' },
        { name: 'customerId', label: 'Customer (billing)', type: 'select', options: [{ value: '', label: 'Internal' }, ...L.options.customers] },
        { name: 'routeId', label: 'Route', type: 'select', options: [{ value: '', label: 'Ad-hoc (no route)' }, ...L.options.routes] },
        { name: 'vehicleType', label: 'Vehicle type', type: 'select', required: true, options: BILLING_CATEGORIES },
        { name: 'from', label: 'From', required: true },
        { name: 'to', label: 'To', required: true },
        { name: 'pickupPoint', label: 'Pickup point' },
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'timeFrom', label: 'Time from', type: 'time', required: true },
        { name: 'timeTo', label: 'Time to', type: 'time', required: true },
        { name: 'toleranceMin', label: 'Tolerance (min)', type: 'number', min: 0 },
        { name: 'passengers', label: 'Passengers', type: 'number', required: true, min: 1 },
        { name: 'drivenBy', label: 'Driven by', type: 'select', required: true, options: ['Company Driver', 'Vendor Driver', 'Self Driven'] },
        { name: 'purpose', label: 'Purpose', required: true },
        { name: 'details', label: 'Details', type: 'textarea', span: 2 },
      ]}
      toForm={(r) => ({ ...r, customerId: r.customerId ?? '', routeId: r.routeId ?? '' })}
      fromForm={(v) => ({
        requisitionFor: String(v.requisitionFor), customerId: v.customerId ? String(v.customerId) : null, routeId: v.routeId ? String(v.routeId) : null, vehicleType: v.vehicleType as Requisition['vehicleType'],
        from: String(v.from), to: String(v.to), pickupPoint: String(v.pickupPoint ?? ''), date: String(v.date), timeFrom: String(v.timeFrom), timeTo: String(v.timeTo), toleranceMin: Number(v.toleranceMin) || 0,
        passengers: Number(v.passengers), drivenBy: v.drivenBy as Requisition['drivenBy'], purpose: String(v.purpose), details: String(v.details ?? ''),
      })}
      allowEdit={(r) => r.status === 'Pending'}
      allowDelete={(r) => r.status === 'Pending' || r.status === 'Rejected'}
      initialSort={{ key: 'date', desc: true }}
      dateFilter={{ value: (r) => r.date }}
      columns={[
        { key: 'reqCode', header: 'Req #' },
        { key: 'requisitionFor', header: 'For', cell: (r) => <div><p>{r.requisitionFor}</p><p className="text-xs text-gray-500">{r.customerId ? L.customerName(r.customerId) : 'Internal'}</p></div> },
        { key: 'date', header: 'Date / time', cell: (r) => <div><p>{fmtDate(r.date)}</p><p className="text-xs text-gray-500">{r.timeFrom}–{r.timeTo} (±{r.toleranceMin}m)</p></div> },
        { key: 'route', header: 'From → To', value: (r) => `${r.from} → ${r.to}` },
        { key: 'vehicleType', header: 'Type' },
        { key: 'passengers', header: 'Pax', align: 'right' },
        { key: 'vehicle', header: 'Vehicle / driver', value: (r) => `${L.vehicleReg(r.vehicleId)} ${L.driverName(r.driverId)}`, cell: (r) => <div><p>{L.vehicleReg(r.vehicleId)}</p><p className="text-xs text-gray-500">{L.driverName(r.driverId)}</p></div> },
        { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
      ]}
      filters={[fieldFilter('status', 'Status', [...REQUISITION_FLOW, 'Rejected', 'Cancelled']), fieldFilter('vehicleType', 'Vehicle type', BILLING_CATEGORIES)]}
      stats={(rows) => [
        { label: 'Requisitions', value: rows.length, icon: <ClipboardList /> },
        { label: 'Pending approval', value: rows.filter((r) => r.status === 'Pending').length, tone: 'amber' },
        { label: 'Awaiting allocation', value: rows.filter((r) => ['Approved', 'Vehicle Allocated'].includes(r.status)).length, tone: 'violet' },
        { label: 'Scheduled', value: rows.filter((r) => r.status === 'Scheduled').length, tone: 'sky' },
        { label: 'Completed', value: rows.filter((r) => r.status === 'Completed').length },
      ]}
      detail={(r) => (
        <div className="space-y-5">
          <WorkflowSteps steps={REQUISITION_FLOW} current={['Rejected', 'Cancelled'].includes(r.status) ? REQUISITION_FLOW.indexOf('Pending') : r.status === 'Completed' ? REQUISITION_FLOW.length : REQUISITION_FLOW.indexOf(r.status)} failed={['Rejected', 'Cancelled'].includes(r.status)} />
          <DetailGrid cols={2} items={[
            { label: 'Requested by', value: r.requestedBy }, { label: 'Purpose', value: r.purpose }, { label: 'Pickup point', value: r.pickupPoint || '—' },
            { label: 'Route', value: r.routeId ? L.routes[r.routeId]?.name : 'Ad-hoc' }, { label: 'Driven by', value: r.drivenBy }, { label: 'Trip', value: r.tripId ? db.trips.find((t) => t.id === r.tripId)?.tripCode : '—' },
            { label: 'Details', value: r.details || '—', span: true },
          ]} />
          <ActivityTimeline items={r.history.map((h) => ({ date: h.date, title: h.action, by: h.by, details: h.details }))} />
        </div>
      )}
      actions={[
        { label: 'Approve', icon: <Check />, permission: 'approve', show: (r) => r.status === 'Pending', onClick: (r) => simple(r, 'Approved') },
        { label: 'Reject', icon: <X />, permission: 'reject', danger: true, show: (r) => r.status === 'Pending', onClick: (r) => reject(r, 'Rejected') },
        { label: 'Allocate vehicle', icon: <Truck />, permission: 'edit', show: (r) => r.status === 'Approved', onClick: allocateVehicle },
        { label: 'Allocate driver', icon: <IdCard />, permission: 'edit', show: (r) => r.status === 'Vehicle Allocated', onClick: allocateDriver },
        { label: 'Schedule trip', icon: <CalendarCheck2 />, permission: 'edit', show: (r) => r.status === 'Driver Allocated', onClick: schedule },
        { label: 'Mark completed', icon: <CheckCircle2 />, permission: 'edit', show: (r) => r.status === 'Scheduled', onClick: complete },
        { label: 'Cancel', icon: <Ban />, permission: 'edit', danger: true, show: (r) => !['Completed', 'Cancelled', 'Rejected', 'Pending'].includes(r.status), onClick: (r) => reject(r, 'Cancelled') },
      ]}
      rows={db.requisitions}
      sheetSize="lg"
    />
  );
}
