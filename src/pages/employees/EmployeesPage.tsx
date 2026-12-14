import { useNavigate } from 'react-router-dom';
import { Eye, Users, UserCheck, UserMinus } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useLookups } from '@/hooks/useLookups';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { Avatar } from '@/components/ui/misc';
import { BarChartBox, ChartCard } from '@/components/charts/Charts';
import { fmtDate, nowStamp } from './empUtils';
import { employeeFields, employeeFromForm, employeeToForm } from './employeeFields';
import type { Employee } from '@/types';

export default function EmployeesPage() {
  const { db, run, actor } = useData();
  const L = useLookups();
  const nav = useNavigate();
  const byDept = db.departments.map((d) => ({ name: d.name, Active: db.employees.filter((e) => e.departmentId === d.id && e.status === 'Active').length, Other: db.employees.filter((e) => e.departmentId === d.id && e.status !== 'Active').length }));

  const setStatus = (r: Employee, status: Employee['status']) => {
    run((tx) => tx.update('employees', r.id, { status, history: [...r.history, { date: nowStamp(), action: `Status → ${status}`, by: actor.name }] }, `Status changed to ${status}`));
    toast.success(`${r.name} marked ${status}`);
  };

  return (
    <EntityPage
      collection="employees"
      module="employees"
      title="Employee Management"
      singular="Employee"
      icon={<Users />}
      description="Office and operations staff with department, position, branch, contacts and employment history."
      code={{ field: 'employeeCode', key: 'employee', pad: 3 }}
      defaults={{ status: 'Active', payrollType: 'Monthly', history: [] }}
      fields={() => employeeFields(db)}
      toForm={employeeToForm}
      fromForm={employeeFromForm}
      afterSave={(tx, rec, isNew) => {
        if (isNew) tx.update('employees', rec.id, { history: [{ date: nowStamp(), action: 'Employee created', by: actor.name }] }, false);
      }}
      onRowClick={(r) => nav(`/employees/${r.id}`)}
      beforeTable={<div className="mb-4"><ChartCard title="Department-wise headcount" height={200}><BarChartBox data={byDept} x="name" stacked series={[{ key: 'Active', label: 'Active' }, { key: 'Other', label: 'Inactive / leave' }]} /></ChartCard></div>}
      columns={[
        { key: 'name', header: 'Employee', cell: (r) => <div className="flex items-center gap-2"><Avatar name={r.name} src={r.photo} size="sm" /><div><p className="font-medium text-gray-900">{r.name}</p><p className="text-xs text-gray-500">{r.employeeCode}</p></div></div> },
        { key: 'department', header: 'Department', value: (r) => L.departments[r.departmentId]?.name ?? '—' },
        { key: 'position', header: 'Position', value: (r) => L.positions[r.positionId]?.name ?? '—' },
        { key: 'branch', header: 'Branch', value: (r) => L.branches[r.branchId]?.name ?? '—' },
        { key: 'mobile', header: 'Mobile' },
        { key: 'email', header: 'Email' },
        { key: 'payrollType', header: 'Payroll' },
        { key: 'doj', header: 'Joined', cell: (r) => fmtDate(r.doj) },
        { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
      ]}
      filters={[
        fieldFilter('status', 'Status', ['Active', 'Inactive', 'On Leave', 'Resigned']),
        fieldFilter('departmentId', 'Department', L.options.departments),
        fieldFilter('branchId', 'Branch', L.options.branches),
        fieldFilter('payrollType', 'Payroll type', ['Monthly', 'Daily Wage', 'Contract']),
      ]}
      stats={(rows) => [
        { label: 'Employees', value: rows.length, icon: <Users /> },
        { label: 'Active', value: rows.filter((r) => r.status === 'Active').length, icon: <UserCheck /> },
        { label: 'On leave', value: rows.filter((r) => r.status === 'On Leave').length, tone: 'amber' },
        { label: 'Inactive / resigned', value: rows.filter((r) => r.status === 'Inactive' || r.status === 'Resigned').length, tone: 'red', icon: <UserMinus /> },
      ]}
      actions={[
        { label: 'Open profile', icon: <Eye />, onClick: (r) => nav(`/employees/${r.id}`) },
        { label: 'Activate', icon: <UserCheck />, permission: 'edit', show: (r) => r.status !== 'Active', onClick: (r) => setStatus(r, 'Active') },
        { label: 'Deactivate', icon: <UserMinus />, permission: 'edit', show: (r) => r.status === 'Active', onClick: (r) => setStatus(r, 'Inactive') },
      ]}
      sheetSize="lg"
    />
  );
}
