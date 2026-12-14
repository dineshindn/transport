import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Ban, Check, CheckCircle2, Map as MapIcon, MapPinned, Play, ThumbsDown, ThumbsUp, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { usePermissions } from '@/hooks/usePermissions';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/common/Notice';
import { DetailGrid } from '@/components/common/DetailGrid';
import { BILLING_CATEGORIES, TRIP_STATUSES, type Trip, type TripStatus } from '@/types';
import { findRateCard, tripCharge } from '@/utils/calculations';
import { fmtDate, inr } from '@/utils/formatting';
import { todayISO } from '@/utils/dates';
import { sumBy } from '@/utils/id';
import { vendorRateFor } from '@/pages/requisitions/RequisitionsPage';
import DriverTripsPage from './DriverTripsPage';

export default function TripsPage() {
  const { role } = useScope();
  return role === 'driver' ? <DriverTripsPage /> : <TripsTable />;
}

function TripsTable() {
  const { db, run } = useData();
  const { role, scope } = useScope();
  const { can } = usePermissions();
  const L = useLookups();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const q = params.get('q')?.toLowerCase() ?? '';
  const isAdmin = role === 'superadmin', isVendor = role === 'vendor';
  const scoped = scope('trips', db.trips);
  const rows = q ? scoped.filter((t) => [t.tripCode, t.pickup, t.drop, L.vehicleReg(t.vehicleId), L.driverName(t.driverId)].some((x) => x.toLowerCase().includes(q))) : scoped;

  const setStatus = (t: Trip, status: TripStatus, extra: Partial<Trip> = {}) => {
    run((tx) => {
      tx.update('trips', t.id, { status, ...extra }, `Trip ${status}`);
      if (t.vehicleId && (status === 'In Progress' || status === 'Completed' || status === 'Cancelled')) {
        const v = tx.get('vehicles', t.vehicleId);
        if (v && (v.status === 'Available' || v.status === 'On Trip')) tx.update('vehicles', v.id, { status: status === 'In Progress' ? 'On Trip' : 'Available' }, false);
      }
    });
    toast.success(`${t.tripCode}: ${status}`);
  };
  const accept = (t: Trip, ok: boolean) => { run((tx) => tx.update('trips', t.id, { acceptance: ok ? 'Accepted' : 'Rejected' }, ok ? 'Vendor accepted trip' : 'Vendor rejected trip')); toast.success(ok ? 'Trip accepted' : 'Trip rejected'); };

  return (
    <EntityPage
      collection="trips"
      module="trips"
      title={role === 'driver' ? 'My Trips' : isVendor ? 'Assigned Trips' : 'Trip Management'}
      singular="Trip"
      icon={<MapPinned />}
      description={isVendor ? 'Accept or reject trips assigned to your vehicles. Only accepted, completed trips are settled.' : 'Trips with vehicle, driver, vendor, customer, route, billing category and status lifecycle.'}
      headerActions={isAdmin && <Link to="/trips/upload"><Button variant="outline"><Upload /> Upload trip sheet</Button></Link>}
      beforeTable={q ? <Notice className="mb-4">Showing trips matching “{q}”. <button className="font-medium underline" onClick={() => nav('/trips')}>Clear</button></Notice> : undefined}
      rows={rows}
      code={{ field: 'tripCode', key: 'trip', pad: 5 }}
      defaults={{ status: 'Assigned', validationStatus: 'Valid', acceptance: 'Pending', invoiceId: null, settlementId: null, source: 'Manual', driverIncentive: 0, tripType: 'Pickup', date: todayISO() }}
      allowCreate={isAdmin}
      allowEdit={(t) => isAdmin && !t.invoiceId && !t.settlementId}
      allowDelete={(t) => isAdmin && !t.invoiceId && !t.settlementId && ['Draft', 'Uploaded', 'Validation Failed', 'Cancelled', 'Assigned'].includes(t.status)}
      fields={() => [
        { name: 'date', label: 'Trip date', type: 'date', required: true },
        { name: 'customerId', label: 'Customer', type: 'select', required: true, options: L.options.customers },
        { name: 'routeId', label: 'Route', type: 'select', options: [{ value: '', label: 'Ad-hoc' }, ...L.options.routes] },
        { name: 'tripType', label: 'Trip type', type: 'select', required: true, options: ['Pickup', 'Drop', 'Ad-hoc', 'Outstation'] },
        { name: 'vehicleId', label: 'Vehicle', type: 'select', required: true, options: db.vehicles.filter((v) => v.status !== 'Out of Service').map((v) => ({ value: v.id, label: `${v.regNumber} · ${v.category} · ${L.vendorName(v.vendorId)}` })) },
        { name: 'driverId', label: 'Driver', type: 'select', required: true, options: db.drivers.filter((d) => d.status === 'Active').map((d) => ({ value: d.id, label: d.name })) },
        { name: 'billingCategory', label: 'Billing category', type: 'select', required: true, options: BILLING_CATEGORIES },
        { name: 'pickup', label: 'Pickup', required: true },
        { name: 'drop', label: 'Drop', required: true },
        { name: 'startTime', label: 'Start time', type: 'time', required: true },
        { name: 'endTime', label: 'End time', type: 'time', required: true },
        { name: 'passengers', label: 'Passengers', type: 'number', min: 1 },
        { name: 'distanceKm', label: 'Distance (km)', type: 'number', required: true, min: 0 },
        { name: 'driverIncentive', label: 'Driver incentive (info, ₹)', type: 'number', min: 0, help: 'Paid via Driver Incentives, not added automatically' },
        { name: 'status', label: 'Status', type: 'select', options: TRIP_STATUSES.filter((s) => s !== 'Invoiced') },
      ]}
      toForm={(t) => ({ ...t, routeId: t.routeId ?? '' })}
      fromForm={(v): Partial<Trip> => {
        const vehicle = L.vehicles[String(v.vehicleId)];
        const date = String(v.date);
        const card = findRateCard(db.rateCards, String(v.customerId), String(v.billingCategory), date);
        const charge = card ? tripCharge({ distanceKm: Number(v.distanceKm), startTime: String(v.startTime) }, card).total : 0;
        return {
          date, customerId: String(v.customerId), routeId: v.routeId ? String(v.routeId) : null, tripType: v.tripType as Trip['tripType'], vehicleId: String(v.vehicleId), driverId: String(v.driverId),
          vendorId: vehicle?.vendorId ?? null, billingCategory: v.billingCategory as Trip['billingCategory'], pickup: String(v.pickup), drop: String(v.drop), startTime: String(v.startTime), endTime: String(v.endTime),
          passengers: Number(v.passengers) || 1, distanceKm: Number(v.distanceKm), driverIncentive: Number(v.driverIncentive) || 0, status: (v.status || 'Assigned') as TripStatus,
          contractId: card?.contractId ?? null, customerRate: charge, vendorRate: vendorRateFor(db, vehicle?.vendorId ?? null, date),
          validationStatus: card ? 'Valid' : 'Invalid', validationErrors: card ? [] : ['No rate card effective on trip date'], acceptance: vehicle?.vendorId ? 'Pending' : 'Accepted',
        };
      }}
      initialSort={{ key: 'date', desc: true }}
      dateFilter={{ value: (t) => t.date }}
      columns={[
        { key: 'tripCode', header: 'Trip', cell: (t) => <div><Link to={`/trips/${t.id}`} className="font-medium text-brand-700 hover:underline" onClick={(e) => e.stopPropagation()}>{t.tripCode}</Link><p className="text-xs text-gray-500">{t.source}</p></div> },
        { key: 'date', header: 'Date', cell: (t) => <div><p>{fmtDate(t.date)}</p><p className="text-xs text-gray-500">{t.startTime}–{t.endTime}</p></div> },
        ...(role !== 'driver' ? [{ key: 'customer', header: 'Customer', value: (t: Trip) => L.customerName(t.customerId) }] : []),
        { key: 'route', header: 'Pickup → Drop', value: (t) => `${t.pickup} → ${t.drop}` },
        { key: 'vehicle', header: 'Vehicle', value: (t) => L.vehicleReg(t.vehicleId) },
        ...(role !== 'driver' ? [{ key: 'driver', header: 'Driver', value: (t: Trip) => L.driverName(t.driverId) }] : []),
        ...(isAdmin ? [{ key: 'vendor', header: 'Vendor', value: (t: Trip) => (t.vendorId ? L.vendorName(t.vendorId) : 'Company') }] : []),
        { key: 'billingCategory', header: 'Cat.' },
        { key: 'distanceKm', header: 'Km', align: 'right' },
        ...(isAdmin ? [{ key: 'customerRate', header: 'Billing', align: 'right' as const, cell: (t: Trip) => inr(t.customerRate) }] : []),
        ...(isAdmin || isVendor ? [{ key: 'vendorRate', header: 'Vendor rate', align: 'right' as const, cell: (t: Trip) => (t.vendorId ? inr(t.vendorRate) : '—') }] : []),
        ...(isAdmin || isVendor ? [{ key: 'acceptance', header: 'Acceptance', cell: (t: Trip) => (t.vendorId ? <StatusBadge status={t.acceptance} /> : '—') }] : []),
        { key: 'status', header: 'Status', cell: (t) => <StatusBadge status={t.status} /> },
      ]}
      filters={[
        fieldFilter('status', 'Status', TRIP_STATUSES),
        fieldFilter('billingCategory', 'Category', BILLING_CATEGORIES),
        ...(isAdmin ? [fieldFilter('customerId', 'Customer', L.options.customers), fieldFilter('vendorId', 'Vendor', [{ value: 'null', label: 'Company' }, ...L.options.vendors]), fieldFilter('source', 'Source', ['Manual', 'Upload', 'Requisition'])] : []),
        ...(isAdmin || isVendor ? [fieldFilter('acceptance', 'Acceptance', ['Accepted', 'Rejected', 'Pending'])] : []),
      ]}
      stats={(r) => [
        { label: 'Trips', value: r.length, icon: <MapPinned /> },
        { label: 'Completed', value: r.filter((t) => t.status === 'Completed' || t.status === 'Invoiced').length },
        { label: 'In progress / assigned', value: r.filter((t) => t.status === 'In Progress' || t.status === 'Assigned').length, tone: 'sky' },
        isAdmin ? { label: 'Billing value', value: inr(sumBy(r.filter((t) => t.status === 'Completed' || t.status === 'Invoiced'), (t) => t.customerRate)), tone: 'violet' } : { label: 'Total km', value: sumBy(r, (t) => t.distanceKm).toLocaleString('en-IN'), tone: 'violet' },
        { label: 'Validation failed', value: r.filter((t) => t.status === 'Validation Failed' || t.validationStatus === 'Invalid').length, tone: 'red' },
      ]}
      detail={(t) => (
        <DetailGrid cols={2} items={[
          { label: 'Trip', value: `${t.tripCode} · ${t.tripType}` }, { label: 'Date', value: `${fmtDate(t.date)} ${t.startTime}–${t.endTime}` }, { label: 'Customer', value: L.customerName(t.customerId) },
          { label: 'Route', value: t.routeId ? L.routes[t.routeId]?.name : 'Ad-hoc' }, { label: 'Pickup → drop', value: `${t.pickup} → ${t.drop}`, span: true },
          { label: 'Vehicle', value: L.vehicleReg(t.vehicleId) }, { label: 'Driver', value: L.driverName(t.driverId) }, { label: 'Vendor', value: t.vendorId ? L.vendorName(t.vendorId) : 'Company' },
          { label: 'Passengers', value: t.passengers }, { label: 'Distance', value: `${t.distanceKm} km` }, { label: 'Billing category', value: t.billingCategory },
          ...(isAdmin ? [{ label: 'Customer rate', value: inr(t.customerRate) }] : []), ...(isAdmin || isVendor ? [{ label: 'Vendor rate', value: inr(t.vendorRate) }, { label: 'Acceptance', value: <StatusBadge status={t.acceptance} /> }] : []),
          { label: 'Driver incentive (info)', value: inr(t.driverIncentive) }, { label: 'Status', value: <StatusBadge status={t.status} /> },
          { label: 'Invoice', value: t.invoiceId ? <Link className="text-brand-700 hover:underline" to={`/invoices/${t.invoiceId}`}>{db.invoices.find((i) => i.id === t.invoiceId)?.invoiceNumber}</Link> : '—' },
          { label: 'Settlement', value: t.settlementId ? db.settlements.find((s) => s.id === t.settlementId)?.settlementCode : '—' },
          ...(t.validationErrors?.length ? [{ label: 'Validation errors', value: <span className="text-red-600">{t.validationErrors.join('; ')}</span>, span: true }] : []),
        ]} />
      )}
      actions={[
        { label: 'Approve', icon: <Check />, permission: 'approve', show: (t) => isAdmin && ['Uploaded', 'Pending Validation', 'Draft'].includes(t.status) && t.validationStatus === 'Valid', onClick: (t) => setStatus(t, 'Approved') },
        { label: 'Mark assigned', icon: <Check />, permission: 'edit', show: (t) => isAdmin && t.status === 'Approved', onClick: (t) => setStatus(t, 'Assigned') },
        { label: 'Accept trip', icon: <ThumbsUp />, show: (t) => isVendor && can('trips', 'approve') && t.acceptance === 'Pending', onClick: (t) => accept(t, true) },
        { label: 'Reject trip', icon: <ThumbsDown />, danger: true, show: (t) => isVendor && can('trips', 'reject') && t.acceptance === 'Pending', onClick: (t) => accept(t, false) },
        { label: 'Open trip & map', icon: <MapIcon />, onClick: (t) => nav(`/trips/${t.id}`) },
        { label: 'Start trip', icon: <Play />, show: (t) => !isVendor && t.status === 'Assigned' && !!t.driverId && can('trips', 'edit'), onClick: (t) => nav(`/trips/${t.id}`) },
        { label: 'Complete trip', icon: <CheckCircle2 />, show: (t) => !isVendor && t.status === 'In Progress' && can('trips', 'edit'), onClick: (t) => nav(`/trips/${t.id}`) },
        { label: 'Cancel trip', icon: <Ban />, permission: 'edit', danger: true, show: (t) => isAdmin && ['Draft', 'Uploaded', 'Approved', 'Assigned'].includes(t.status), onClick: (t) => setStatus(t, 'Cancelled') },
        { label: 'Mark validation failed', icon: <X />, permission: 'reject', danger: true, show: (t) => isAdmin && t.status === 'Pending Validation', onClick: (t) => setStatus(t, 'Validation Failed') },
      ]}
      sheetSize="lg"
      pageSize={15}
    />
  );
}
