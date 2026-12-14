import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useLookups } from '@/hooks/useLookups';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/common/PageHeader';
import { Tabs } from '@/components/ui/tabs';
import { Card, CardBody } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/misc';
import { Sheet } from '@/components/ui/dialog';
import { DetailGrid } from '@/components/common/DetailGrid';
import { StatusBadge } from '@/components/common/StatusBadge';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { DataTable } from '@/components/tables/DataTable';
import { ActivityTimeline } from '@/components/common/ActivityTimeline';
import { EntityForm } from '@/components/forms/EntityForm';
import NotFound from '@/pages/NotFound';
import { attendancePercent, summarizeAttendance } from '@/utils/calculations';
import { fmtDate, fmtMonth, inr } from '@/utils/formatting';
import { currentMonth, monthRange } from '@/utils/dates';
import { employeeFields, employeeFromForm, employeeToForm } from './employeeFields';
import { nowStamp } from './empUtils';

export default function EmployeeDetailPage() {
  const { id } = useParams();
  const { db, run, actor } = useData();
  const { can } = usePermissions();
  const L = useLookups();
  const [editing, setEditing] = useState(false);
  const e = db.employees.find((x) => x.id === id);
  if (!e) return <NotFound />;

  const att = db.attendance.filter((a) => a.personType === 'employee' && a.personId === e.id).sort((a, b) => b.date.localeCompare(a.date));
  const { from, to } = monthRange(currentMonth());
  const sm = summarizeAttendance(att.filter((a) => a.date >= from && a.date <= to));
  const leaves = db.leaves.filter((l) => l.personType === 'employee' && l.personId === e.id);
  const payslips = db.payslips.filter((p) => p.personType === 'employee' && p.personId === e.id).sort((a, b) => b.month.localeCompare(a.month));
  const structure = db.salaryStructures.find((s) => s.personType === 'employee' && s.personId === e.id && s.status === 'Active');
  const user = db.users.find((u) => u.linkedType === 'employee' && u.linkedId === e.id);
  const audit = db.auditLogs.filter((a) => a.recordId === e.id);

  return (
    <div>
      <PageHeader
        title={<span className="flex items-center gap-3"><Avatar name={e.name} src={e.photo} />{e.name} <StatusBadge status={e.status} /></span>}
        description={`${e.employeeCode} · ${L.positions[e.positionId]?.name ?? ''} · ${L.departments[e.departmentId]?.name ?? ''}`}
        actions={can('employees', 'edit') && <Button onClick={() => setEditing(true)}><Pencil /> Edit</Button>}
      />
      <StatGrid>
        <StatCard label="Attendance this month" value={`${attendancePercent(sm)}%`} tone="sky" />
        <StatCard label="Leaves taken" value={leaves.filter((l) => l.status === 'Approved').reduce((s, l) => s + l.days, 0)} tone="amber" />
        <StatCard label="Monthly CTC" value={structure ? inr(structure.annualCtc / 12) : '—'} />
        <StatCard label="System user" value={user ? user.userCode : 'None'} tone="violet" />
      </StatGrid>
      <Tabs tabs={[
        {
          key: 'ov', label: 'Profile', content: (
            <Card><CardBody><DetailGrid items={[
              { label: 'Employee ID', value: e.employeeCode }, { label: 'Payroll type', value: e.payrollType }, { label: 'Branch', value: L.branches[e.branchId]?.name },
              { label: 'Date of joining', value: fmtDate(e.doj) }, { label: 'Working slot', value: `${e.slotFrom} – ${e.slotTo}` }, { label: 'Date of birth', value: fmtDate(e.dob) },
              { label: 'Mobile', value: `${e.mobile}${e.altMobile ? ` / ${e.altMobile}` : ''}` }, { label: 'Email', value: `${e.email}${e.altEmail ? ` / ${e.altEmail}` : ''}` }, { label: 'Blood group', value: e.bloodGroup },
              { label: "Father's name", value: e.fatherName }, { label: "Mother's name", value: e.motherName }, { label: 'Contacts', value: `${e.presentContact} / ${e.permanentContact}` },
              { label: 'Present address', value: `${e.presentAddress}, ${e.presentCity}`, span: true }, { label: 'Permanent address', value: `${e.permanentAddress}, ${e.permanentCity}`, span: true },
              { label: 'Reference', value: `${e.refName} · ${e.refMobile} · ${e.refEmail}`, span: true }, { label: 'Reference address', value: e.refAddress },
            ]} /></CardBody></Card>
          ),
        },
        {
          key: 'att', label: 'Attendance', content: (
            <DataTable data={att} exportName={`${e.employeeCode}-attendance`} dateFilter={{ value: (a) => a.date }} columns={[
              { key: 'date', header: 'Date', cell: (a) => fmtDate(a.date) }, { key: 'clockIn', header: 'In' }, { key: 'clockOut', header: 'Out' }, { key: 'hours', header: 'Hours', align: 'right' },
              { key: 'overtimeHours', header: 'OT', align: 'right' }, { key: 'status', header: 'Status', cell: (a) => <StatusBadge status={a.status} /> },
            ]} />
          ),
        },
        {
          key: 'leave', label: 'Leave', content: (
            <DataTable data={leaves} exportName={`${e.employeeCode}-leaves`} columns={[
              { key: 'leaveType', header: 'Type' }, { key: 'from', header: 'From', cell: (l) => fmtDate(l.from) }, { key: 'to', header: 'To', cell: (l) => fmtDate(l.to) }, { key: 'days', header: 'Days', align: 'right' },
              { key: 'reason', header: 'Reason' }, { key: 'status', header: 'Status', cell: (l) => <StatusBadge status={l.status} /> },
            ]} />
          ),
        },
        {
          key: 'pay', label: 'Payslips', content: (
            <DataTable data={payslips} exportName={`${e.employeeCode}-payslips`} columns={[
              { key: 'month', header: 'Month', cell: (p) => fmtMonth(p.month) }, { key: 'gross', header: 'Gross', align: 'right', cell: (p) => inr(p.gross) }, { key: 'totalDeductions', header: 'Deductions', align: 'right', cell: (p) => inr(p.totalDeductions) },
              { key: 'net', header: 'Net', align: 'right', cell: (p) => inr(p.net) }, { key: 'paymentStatus', header: 'Payment', cell: (p) => <StatusBadge status={p.paymentStatus} /> },
              { key: 'open', header: '', exportable: false, cell: (p) => <Link className="text-brand-700 hover:underline" to={`/payroll/payslip/${p.id}`}>View</Link> },
            ]} />
          ),
        },
        { key: 'hist', label: 'Employment History', content: <Card><CardBody><ActivityTimeline items={[...e.history.map((h) => ({ date: h.date, title: h.action, by: h.by, details: h.details })), ...audit.map((a) => ({ date: a.at, title: a.action, by: a.user }))].sort((a, b) => b.date.localeCompare(a.date))} /></CardBody></Card> },
      ]} />
      <Sheet open={editing} onOpenChange={setEditing} title={`Edit ${e.name}`} size="lg" footer={<><Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button><Button type="submit" form="emp-edit">Save</Button></>}>
        {editing && <EntityForm formId="emp-edit" hideActions fields={employeeFields(db)} defaultValues={employeeToForm(e)} onSubmit={(vals) => {
          const patch = employeeFromForm(vals, e);
          const changes = (['departmentId', 'positionId', 'branchId', 'status'] as const).filter((k) => patch[k] !== e[k]);
          run((tx) => tx.update('employees', e.id, { ...patch, history: changes.length ? [...e.history, { date: nowStamp(), action: `Updated ${changes.join(', ')}`, by: actor.name }] : e.history }));
          toast.success('Employee updated'); setEditing(false);
        }} />}
      </Sheet>
    </div>
  );
}
