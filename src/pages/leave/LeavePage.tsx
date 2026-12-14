import { useState } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { usePermissions } from '@/hooks/usePermissions';
import { useLookups } from '@/hooks/useLookups';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable, fieldFilter, type Column } from '@/components/tables/DataTable';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ApprovalActions } from '@/components/common/ApprovalActions';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/dialog';
import { EntityForm, type FieldDef, type FormValues } from '@/components/forms/EntityForm';
import { Tabs } from '@/components/ui/tabs';
import { Card, CardHeader } from '@/components/ui/card';
import { approveLeave } from '@/services/mock/workflows';
import { leaveBalances } from './leaveUtils';
import { fmtDate, fmtMonth } from '@/utils/formatting';
import { currentMonth, lastMonths, todayISO } from '@/utils/dates';
import { groupBy, sumBy } from '@/utils/id';
import type { Leave, PersonType } from '@/types';
import { Select } from '@/components/ui/input';

export default function LeavePage() {
  const { db, run } = useData();
  const { scope, role, driverId } = useScope();
  const { can } = usePermissions();
  const L = useLookups();
  const [open, setOpen] = useState(false);
  const rows = role === 'superadmin' ? db.leaves : scope('leaves', db.leaves);
  const [balPerson, setBalPerson] = useState(role === 'driver' ? `driver|${driverId}` : 'driver|drv-1');

  const personOptions = role === 'driver'
    ? [{ value: `driver|${driverId}`, label: L.driverName(driverId) }]
    : [...db.drivers.map((d) => ({ value: `driver|${d.id}`, label: `${d.name} (Driver)` })), ...db.employees.map((e) => ({ value: `employee|${e.id}`, label: `${e.name} (Employee)` }))];

  const fields: FieldDef[] = [
    { name: 'person', label: 'Employee / Driver', type: 'select', required: true, options: personOptions, disabled: role === 'driver' },
    { name: 'leaveType', label: 'Leave type', type: 'select', required: true, options: db.leaveTypes.filter((t) => t.status === 'Active').map((t) => t.name) },
    { name: 'from', label: 'From', type: 'date', required: true },
    { name: 'to', label: 'To', type: 'date', required: true },
    { name: 'reason', label: 'Reason', type: 'textarea', required: true },
  ];

  const submit = (v: FormValues) => {
    const [personType, personId] = String(v.person).split('|') as [PersonType, string];
    const from = String(v.from), to = String(v.to);
    if (to < from) { toast.error('"To" date must be on or after "From" date'); return; }
    const days = differenceInCalendarDays(parseISO(to), parseISO(from)) + 1;
    const lt = String(v.leaveType);
    run((tx) => tx.create('leaves', { personType, personId, leaveType: lt, from, to, days, reason: String(v.reason), status: 'Pending', appliedOn: todayISO(), paid: lt !== 'Unpaid Leave' }, 'Applied leave'));
    toast.success('Leave application submitted for approval');
    setOpen(false);
  };

  const columns: Column<Leave>[] = [
    { key: 'person', header: 'Employee / Driver', value: (r) => L.personName(r.personType, r.personId), cell: (r) => <div><p className="font-medium text-gray-900">{L.personName(r.personType, r.personId)}</p><p className="text-xs capitalize text-gray-500">{r.personType}</p></div> },
    { key: 'leaveType', header: 'Leave type' },
    { key: 'from', header: 'From', cell: (r) => fmtDate(r.from) },
    { key: 'to', header: 'To', cell: (r) => fmtDate(r.to) },
    { key: 'days', header: 'Days', align: 'right' },
    { key: 'paid', header: 'Payroll treatment', value: (r) => (r.paid ? 'Paid' : 'Unpaid (loss of pay)') },
    { key: 'reason', header: 'Reason', className: 'max-w-[220px] truncate' },
    { key: 'appliedOn', header: 'Applied', cell: (r) => fmtDate(r.appliedOn) },
    { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
  ];

  const [bt, bid] = balPerson.split('|') as [PersonType, string];
  const balances = leaveBalances(db, bt, bid);
  const months = lastMonths(4);
  const monthly = months.map((m) => {
    const list = rows.filter((l) => l.status === 'Approved' && l.from.startsWith(m));
    return { month: m, count: list.length, days: sumBy(list, (l) => l.days), paid: sumBy(list.filter((l) => l.paid), (l) => l.days), unpaid: sumBy(list.filter((l) => !l.paid), (l) => l.days), byType: groupBy(list, (l) => l.leaveType) };
  });

  return (
    <div>
      <PageHeader title="Leave Management" description="Leave applications, approvals, balances and payroll treatment (paid leave counts as a paid day; unpaid leave is loss of pay)." icon={<CalendarDays />}
        actions={can('leave', 'create') && <Button onClick={() => setOpen(true)}><Plus /> Apply leave</Button>} />
      <Tabs tabs={[
        {
          key: 'list', label: 'Applications', content: (
            <DataTable data={[...rows].sort((a, b) => b.appliedOn.localeCompare(a.appliedOn))} columns={columns} exportName={can('leave', 'export') ? 'leave-applications' : undefined}
              filters={[fieldFilter('status', 'Status', ['Pending', 'Approved', 'Rejected', 'Cancelled']), fieldFilter('leaveType', 'Leave type', db.leaveTypes.map((t) => t.name)), fieldFilter('personType', 'Type', ['driver', 'employee'])]}
              dateFilter={{ value: (r) => r.from }}
              rowActions={(r) => r.status === 'Pending' ? (
                <div className="flex justify-end gap-1">
                  <ApprovalActions module="leave" label="leave" onApprove={() => { run((tx) => approveLeave(tx, r.id)); toast.success('Leave approved – attendance updated'); }} onReject={() => { run((tx) => tx.update('leaves', r.id, { status: 'Rejected' }, 'Rejected leave')); toast.success('Leave rejected'); }} />
                  {(role === 'driver' || can('leave', 'edit')) && <Button size="sm" variant="ghost" onClick={() => { run((tx) => tx.update('leaves', r.id, { status: 'Cancelled' }, 'Cancelled leave')); toast.success('Leave cancelled'); }}>Cancel</Button>}
                </div>
              ) : null}
            />
          ),
        },
        {
          key: 'balance', label: 'Leave Balance', content: (
            <Card>
              <CardHeader title="Leave balance (current year)" actions={<Select className="w-64" value={balPerson} onChange={(e) => setBalPerson(e.target.value)} options={personOptions} aria-label="Person" />} />
              <div className="grid grid-cols-2 gap-3 p-4 md:grid-cols-3 lg:grid-cols-6">
                {balances.map((b) => (
                  <div key={b.leaveType} className="rounded-lg border border-gray-200 p-3">
                    <p className="text-xs text-gray-500">{b.leaveType}</p>
                    <p className="mt-1 text-xl font-semibold">{b.quota ? b.balance : '—'}</p>
                    <p className="text-xs text-gray-500">{b.quota ? `of ${b.quota} · used ${b.used}` : `used ${b.used} (no quota)`}{b.pending ? ` · ${b.pending} pending` : ''}</p>
                  </div>
                ))}
              </div>
            </Card>
          ),
        },
        {
          key: 'history', label: 'Monthly Report', content: (
            <DataTable data={monthly.map((m) => ({ ...m, id: m.month }))} exportName="monthly-leave-report" columns={[
              { key: 'month', header: 'Month', cell: (r) => fmtMonth(r.month) },
              { key: 'count', header: 'Applications', align: 'right' },
              { key: 'days', header: 'Total days', align: 'right' },
              { key: 'paid', header: 'Paid days', align: 'right' },
              { key: 'unpaid', header: 'Unpaid days (LOP)', align: 'right' },
              { key: 'types', header: 'By type', value: (r) => Object.entries(r.byType).map(([k, v]) => `${k}: ${v.length}`).join(', ') },
            ]} initialSort={{ key: 'month', desc: true }} />
          ),
        },
      ]} />
      <Sheet open={open} onOpenChange={setOpen} title="Apply for leave" footer={<><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" form="leave-form">Submit</Button></>}>
        {open && <EntityForm formId="leave-form" fields={fields} defaultValues={{ person: role === 'driver' ? `driver|${driverId}` : '', from: todayISO(), to: todayISO() }} onSubmit={submit} hideActions />}
        <p className="mt-4 text-xs text-gray-500">Current month: {fmtMonth(currentMonth())}. Approved leave automatically updates attendance (Paid / Unpaid Leave).</p>
      </Sheet>
    </div>
  );
}
