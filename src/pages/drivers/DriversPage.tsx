import { Navigate, useNavigate } from 'react-router-dom';
import { Eye, IdCard, UserCheck, UserX } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { Avatar } from '@/components/ui/misc';
import { SALARY_TYPES } from '@/types';
import { expiryState } from '@/utils/calculations';
import { fmtDate } from '@/utils/formatting';
import { driverFields, driverFromForm, driverToForm } from './driverFields';

export default function DriversPage() {
  const { db } = useData();
  const { role, vendorId, driverId } = useScope();
  const L = useLookups();
  const nav = useNavigate();
  const isVendor = role === 'vendor';
  const alertDays = db.settings.expiryAlertDays;
  if (role === 'driver') return <Navigate to={`/drivers/${driverId}`} replace />;

  return (
    <EntityPage
      collection="drivers"
      module="drivers"
      title={isVendor ? 'My Drivers' : 'Driver Management'}
      singular="Driver"
      icon={<IdCard />}
      description="Driver profiles, licences, vehicle assignment, salary type and status."
      code={{ field: 'driverCode', key: 'driver', pad: 3 }}
      defaults={{ status: 'Active', leaveStatus: 'Available', rating: 4, vehicleId: null, assignmentHistory: [], salaryType: 'Daily Wage', vendorId: isVendor ? vendorId : '' }}
      fields={() => driverFields(db, role, vendorId)}
      toForm={driverToForm}
      fromForm={(v) => ({ ...driverFromForm(v), ...(isVendor ? { vendorId } : {}) })}
      afterSave={(tx, rec, isNew) => {
        if (isNew) tx.create('salaryStructures', {
          personType: 'driver', personId: rec.id, salaryType: rec.salaryType, dailyRate: rec.dailyWage, monthlySalary: rec.monthlySalary, perTripRate: rec.perTripRate, perKmRate: 0,
          basic: rec.monthlySalary ? Math.round(rec.monthlySalary * 0.5) : 0, allowances: 0, overtimeRate: 150, performanceIncentive: 0,
          pfApplicable: !rec.vendorId, esiApplicable: false, ptApplicable: !rec.vendorId, annualCtc: (rec.monthlySalary || rec.dailyWage * 26) * 12,
          effectiveFrom: rec.joiningDate, payrollBy: rec.vendorId ? 'Vendor' : 'Company', status: 'Active',
        }, 'Default salary structure created');
      }}
      onRowClick={(r) => nav(`/drivers/${r.id}`)}
      columns={[
        { key: 'name', header: 'Driver', cell: (r) => <div className="flex items-center gap-2"><Avatar name={r.name} src={r.photo} size="sm" /><div><p className="font-medium text-gray-900">{r.name}</p><p className="text-xs text-gray-500">{r.driverCode} · {r.mobile}</p></div></div> },
        { key: 'vendor', header: 'Employer', value: (r) => L.vendorName(r.vendorId) },
        { key: 'vehicle', header: 'Vehicle', value: (r) => L.vehicleReg(r.vehicleId) },
        { key: 'licenceNumber', header: 'Licence', cell: (r) => <div><p>{r.licenceNumber}</p><p className="text-xs text-gray-500">exp {fmtDate(r.licenceExpiryDate)}</p></div> },
        { key: 'licence', header: 'Licence status', value: (r) => expiryState(r.licenceExpiryDate, alertDays), cell: (r) => <StatusBadge status={expiryState(r.licenceExpiryDate, alertDays)} /> },
        { key: 'salaryType', header: 'Salary type' },
        { key: 'leaveStatus', header: 'Availability', cell: (r) => <StatusBadge status={r.leaveStatus} /> },
        { key: 'rating', header: 'Rating', align: 'right', cell: (r) => `${r.rating.toFixed(1)} ★` },
        { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
      ]}
      filters={[
        fieldFilter('status', 'Status', ['Active', 'Inactive']),
        fieldFilter('salaryType', 'Salary type', SALARY_TYPES),
        ...(isVendor ? [] : [fieldFilter('vendorId', 'Employer', [{ value: 'null', label: 'Company drivers' }, ...L.options.vendors])]),
      ]}
      stats={(rows) => [
        { label: 'Drivers', value: rows.length, icon: <IdCard /> },
        { label: 'Active', value: rows.filter((r) => r.status === 'Active').length, icon: <UserCheck /> },
        { label: 'On leave', value: rows.filter((r) => r.leaveStatus === 'On Leave').length, tone: 'amber' },
        { label: 'Unassigned', value: rows.filter((r) => r.status === 'Active' && !r.vehicleId).length, tone: 'sky' },
        { label: 'Licence expiring/expired', value: rows.filter((r) => expiryState(r.licenceExpiryDate, alertDays) !== 'Valid').length, tone: 'red', icon: <UserX /> },
      ]}
      actions={[{ label: 'Open profile', icon: <Eye />, onClick: (r) => nav(`/drivers/${r.id}`) }]}
      deleteGuard={(r, d) => (d.trips.some((t) => t.driverId === r.id) ? 'Driver has trip history – mark as Inactive instead.' : null)}
      sheetSize="lg"
    />
  );
}
