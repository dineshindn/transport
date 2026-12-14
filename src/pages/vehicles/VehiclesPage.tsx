import { useNavigate } from 'react-router-dom';
import { Truck, Eye, UserPlus, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { useDialogs } from '@/components/common/DialogsProvider';
import { Badge } from '@/components/ui/badge';
import { OWNERSHIP_TYPES, SEAT_CATEGORIES, VEHICLE_STATUSES } from '@/types';
import { num } from '@/utils/formatting';
import { todayISO } from '@/utils/dates';
import { vehicleFields, vehicleFromForm, vehicleToForm } from './vehicleFields';
import { assignDriver } from './vehicleActions';

export default function VehiclesPage() {
  const { db, run } = useData();
  const { role, vendorId } = useScope();
  const L = useLookups();
  const nav = useNavigate();
  const { prompt } = useDialogs();
  const isVendor = role === 'vendor';

  return (
    <EntityPage
      collection="vehicles"
      module="vehicles"
      title={isVendor ? 'My Vehicles' : 'Vehicle Management'}
      singular="Vehicle"
      icon={<Truck />}
      description={isVendor ? 'Register your vehicles – new registrations are verified by Karunadu before use.' : 'Company-owned, vendor-owned, leased and rented fleet with ownership, assignment and status tracking.'}
      code={{ field: 'vehicleCode', key: 'vehicle', pad: 3 }}
      defaults={{ status: 'Available', transmission: 'Manual', vendorId: isVendor ? vendorId : '', ownershipType: isVendor ? 'Vendor Owned' : 'Company Owned', verificationStatus: isVendor ? 'Pending' : 'Verified', photos: [] }}
      fields={() => vehicleFields(db, role, vendorId)}
      toForm={vehicleToForm}
      fromForm={(v, prev) => ({ ...vehicleFromForm(v, prev), ...(isVendor ? { vendorId } : {}), ...(!prev ? { verificationStatus: isVendor ? 'Pending' as const : 'Verified' as const, status: isVendor ? 'Inactive' as const : vehicleFromForm(v).status } : {}) })}
      afterSave={(tx, rec, isNew, prev) => {
        if (rec.driverId !== (prev?.driverId ?? null) && rec.driverId) assignDriver(tx, rec.id, rec.driverId, prev?.driverId ?? null);
        if (isNew && isVendor) tx.create('notifications', { at: new Date().toISOString(), title: 'Vehicle registration', message: `${rec.regNumber} submitted for verification`, type: 'info', link: `/vehicles/${rec.id}`, audience: ['superadmin'] }, false);
      }}
      onRowClick={(r) => nav(`/vehicles/${r.id}`)}
      columns={[
        { key: 'regNumber', header: 'Registration', cell: (r) => <div><p className="font-semibold text-gray-900">{r.regNumber}</p><p className="text-xs text-gray-500">{r.vehicleCode}</p></div> },
        { key: 'name', header: 'Vehicle', cell: (r) => <div><p>{r.name}</p><p className="text-xs text-gray-500">{r.vehicleType} · {r.fuelType} · {r.year}</p></div> },
        { key: 'category', header: 'Category', cell: (r) => <div className="flex gap-1"><Badge tone="blue">{r.category}</Badge>{r.premium && <Badge tone="violet">Premium</Badge>}{r.luxury && <Badge tone="amber">Luxury</Badge>}</div> },
        { key: 'ownershipType', header: 'Ownership' },
        { key: 'vendor', header: 'Vendor / Owner', value: (r) => L.vendorName(r.vendorId) },
        { key: 'driver', header: 'Driver', value: (r) => L.driverName(r.driverId) },
        { key: 'odometer', header: 'Odometer', align: 'right', cell: (r) => `${num(r.odometer)} km` },
        { key: 'verificationStatus', header: 'Verification', cell: (r) => <StatusBadge status={r.verificationStatus} /> },
        { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
      ]}
      filters={[
        fieldFilter('status', 'Status', VEHICLE_STATUSES),
        fieldFilter('ownershipType', 'Ownership', OWNERSHIP_TYPES),
        fieldFilter('category', 'Category', SEAT_CATEGORIES),
        ...(isVendor ? [] : [fieldFilter('vendorId', 'Vendor', [{ value: 'null', label: 'Company fleet' }, ...L.options.vendors])]),
      ]}
      stats={(rows) => [
        { label: 'Vehicles', value: rows.length, icon: <Truck /> },
        { label: 'Available', value: rows.filter((r) => r.status === 'Available').length, tone: 'green' },
        { label: 'On trip', value: rows.filter((r) => r.status === 'On Trip').length, tone: 'sky' },
        { label: 'Under maintenance', value: rows.filter((r) => r.status === 'Under Maintenance').length, tone: 'amber' },
        { label: 'Pending verification', value: rows.filter((r) => r.verificationStatus === 'Pending').length, tone: 'violet' },
        { label: 'Docs expired / OOS', value: rows.filter((r) => r.status === 'Documents Expired' || r.status === 'Out of Service').length, tone: 'red' },
      ]}
      actions={[
        { label: 'Open details', icon: <Eye />, onClick: (r) => nav(`/vehicles/${r.id}`) },
        {
          label: 'Assign / reassign driver', icon: <UserPlus />, permission: 'edit', onClick: async (r) => {
            const opts = db.drivers.filter((d) => d.status === 'Active' && (r.vendorId ? d.vendorId === r.vendorId : !d.vendorId)).map((d) => ({ value: d.id, label: `${d.name}${d.vehicleId && d.vehicleId !== r.id ? ` (on ${L.vehicleReg(d.vehicleId)})` : ''}` }));
            const v = await prompt({ title: `Assign driver – ${r.regNumber}`, fields: [{ name: 'driverId', label: 'Driver', type: 'select', required: true, options: opts }], defaults: { driverId: r.driverId ?? '' }, submitLabel: 'Assign' });
            if (!v) return;
            run((tx) => assignDriver(tx, r.id, String(v.driverId), r.driverId));
            toast.success('Driver assignment updated');
          },
        },
        {
          label: 'Raise maintenance request', icon: <Wrench />, onClick: async (r) => {
            const v = await prompt({ title: `Maintenance request – ${r.regNumber}`, fields: [{ name: 'type', label: 'Type', type: 'select', required: true, options: db.maintenanceCategories.map((c) => c.name) }, { name: 'priority', label: 'Priority', type: 'select', required: true, options: ['Low', 'Medium', 'High', 'Critical'] }, { name: 'description', label: 'Problem description', type: 'textarea', required: true }] });
            if (!v) return;
            run((tx) => tx.create('maintenance', { requestCode: tx.nextCode('maintenance'), vehicleId: r.id, driverId: r.driverId, vendorId: r.vendorId, requestDate: todayISO(), type: String(v.type), description: String(v.description), priority: v.priority as 'Low', odometer: r.odometer, workshopId: null, estimatedCost: 0, actualCost: 0, startDate: '', completionDate: '', nextServiceDate: '', nextServiceOdometer: 0, status: 'Requested', requestedBy: 'User', parts: [] }, 'Maintenance requested'));
            toast.success('Maintenance request raised');
          },
        },
      ]}
      deleteGuard={(r, d) => (d.trips.some((t) => t.vehicleId === r.id) ? 'Vehicle has trip history – mark it Inactive instead of deleting.' : null)}
      sheetSize="lg"
    />
  );
}
