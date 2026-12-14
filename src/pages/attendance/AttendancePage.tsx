import { useMemo, useState } from 'react';
import { CalendarCheck, CheckCheck, Save } from 'lucide-react';
import { toast } from 'sonner';
import { getDay, parseISO } from 'date-fns';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { usePermissions } from '@/hooks/usePermissions';
import { useLookups } from '@/hooks/useLookups';
import { PageHeader } from '@/components/common/PageHeader';
import { Tabs } from '@/components/ui/tabs';
import { Card, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ApprovalActions } from '@/components/common/ApprovalActions';
import { useDialogs } from '@/components/common/DialogsProvider';
import { Notice } from '@/components/common/Notice';
import { ATTENDANCE_STATUSES, type Attendance, type AttendanceStatus, type PersonType } from '@/types';
import { attendancePercent, isLate, summarizeAttendance } from '@/utils/calculations';
import { currentMonth, datesOfMonth, hoursBetween, lastMonths, todayISO } from '@/utils/dates';
import { fmtDate, fmtMonth } from '@/utils/formatting';
import { cn } from '@/utils/cn';

const STATUS_COLORS: Record<AttendanceStatus, string> = {
  Present: 'bg-brand-100 text-brand-800', Absent: 'bg-red-100 text-red-700', 'Half Day': 'bg-amber-100 text-amber-800', 'Paid Leave': 'bg-sky-100 text-sky-800',
  'Unpaid Leave': 'bg-orange-100 text-orange-800', 'Weekly Off': 'bg-gray-100 text-gray-500', Holiday: 'bg-violet-100 text-violet-700', 'On Duty': 'bg-blue-100 text-blue-800',
};
const SHORT: Record<AttendanceStatus, string> = { Present: 'P', Absent: 'A', 'Half Day': 'HD', 'Paid Leave': 'PL', 'Unpaid Leave': 'UL', 'Weekly Off': 'WO', Holiday: 'H', 'On Duty': 'OD' };

interface Person { type: PersonType; id: string; name: string; code: string }

export default function AttendancePage() {
  const { db, run } = useData();
  const { scope, role, driverId } = useScope();
  const { can } = usePermissions();
  const L = useLookups();
  const { prompt } = useDialogs();
  const isAdmin = role === 'superadmin';

  const persons: Person[] = useMemo(() => {
    const drivers = (isAdmin ? db.drivers : scope('drivers', db.drivers)).map((d) => ({ type: 'driver' as const, id: d.id, name: d.name, code: d.driverCode }));
    const emps = isAdmin ? db.employees.map((e) => ({ type: 'employee' as const, id: e.id, name: e.name, code: e.employeeCode })) : [];
    return [...drivers, ...emps];
  }, [db.drivers, db.employees, isAdmin, scope]);

  const records = isAdmin ? db.attendance : scope('attendance', db.attendance);
  const [date, setDate] = useState(todayISO());
  const [month, setMonth] = useState(currentMonth());
  const [calPerson, setCalPerson] = useState(role === 'driver' ? driverId : persons[0]?.id ?? '');
  const [personFilter, setPersonFilter] = useState<'all' | PersonType>('all');
  const [drafts, setDrafts] = useState<Record<string, Partial<Attendance>>>({});

  const byKey = useMemo(() => {
    const m = new Map<string, Attendance>();
    for (const a of records) m.set(`${a.personId}|${a.date}`, a);
    return m;
  }, [records]);

  // ---------- daily ----------
  const dailyPersons = persons.filter((p) => personFilter === 'all' || p.type === personFilter);
  const dailyRow = (p: Person) => {
    const rec = byKey.get(`${p.id}|${date}`);
    const draft = drafts[p.id] ?? {};
    return { person: p, rec, status: (draft.status ?? rec?.status ?? '') as AttendanceStatus | '', clockIn: draft.clockIn ?? rec?.clockIn ?? '', clockOut: draft.clockOut ?? rec?.clockOut ?? '', ot: draft.overtimeHours ?? rec?.overtimeHours ?? 0, dirty: !!drafts[p.id] };
  };
  const setDraft = (id: string, patch: Partial<Attendance>) => setDrafts((d) => ({ ...d, [id]: { ...d[id], ...patch } }));

  const saveDaily = () => {
    const ids = Object.keys(drafts);
    if (!ids.length) { toast.info('No changes to save'); return; }
    run((tx) => {
      for (const id of ids) {
        const p = persons.find((x) => x.id === id)!;
        const row = dailyRow(p);
        if (!row.status) continue;
        const hours = hoursBetween(row.clockIn, row.clockOut);
        const data = { status: row.status, clockIn: row.clockIn, clockOut: row.clockOut, hours, overtimeHours: Number(row.ot) || 0 };
        if (row.rec) {
          const correction = row.rec.approvalStatus === 'Approved' && row.rec.status !== row.status ? { prevStatus: row.rec.status, reason: 'Manual correction', requestedBy: 'Superadmin' } : row.rec.correction;
          tx.update('attendance', row.rec.id, { ...data, approvalStatus: db.settings.attendance.requireApproval ? 'Pending' : 'Approved', correction }, correction ? 'Attendance correction' : 'Updated attendance');
        } else {
          tx.create('attendance', { personType: p.type, personId: p.id, date, shift: 'General', ...data, approvalStatus: db.settings.attendance.requireApproval ? 'Pending' : 'Approved', remarks: '' }, 'Marked attendance');
        }
      }
    });
    setDrafts({});
    toast.success(`Attendance saved${db.settings.attendance.requireApproval ? ' – pending approval' : ''}`);
  };

  const bulkPresent = () => {
    const weekend = getDay(parseISO(date)) === 0;
    for (const p of dailyPersons) {
      const r = dailyRow(p);
      if (!r.rec || r.rec.approvalStatus !== 'Approved') setDraft(p.id, { status: weekend ? 'Weekly Off' : 'Present', clockIn: weekend ? '' : '09:00', clockOut: weekend ? '' : '18:00' });
    }
    toast.info('Bulk entry filled for unmarked records – review and save');
  };

  const pending = records.filter((a) => a.approvalStatus === 'Pending');
  const approveAll = () => {
    run((tx) => pending.forEach((a) => tx.update('attendance', a.id, { approvalStatus: 'Approved' }, 'Approved attendance')));
    toast.success(`${pending.length} attendance record(s) approved`);
  };

  const daily = (
    <Card>
      <CardHeader title="Daily attendance" description="Bulk entry, manual correction and shift timings"
        actions={can('attendance', 'create') && <><Button variant="outline" size="sm" onClick={bulkPresent}><CheckCheck /> Mark all present</Button><Button size="sm" onClick={saveDaily} disabled={!Object.keys(drafts).length}><Save /> Save ({Object.keys(drafts).length})</Button></>} />
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 p-3">
        <Input type="date" className="w-44" value={date} onChange={(e) => { setDate(e.target.value); setDrafts({}); }} aria-label="Attendance date" />
        {isAdmin && <Select className="w-40" value={personFilter} onChange={(e) => setPersonFilter(e.target.value as 'all' | PersonType)} options={[{ value: 'all', label: 'All staff' }, { value: 'driver', label: 'Drivers' }, { value: 'employee', label: 'Employees' }]} aria-label="Person type" />}
        <span className="text-xs text-gray-500">{fmtDate(date)}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr><th className="px-3 py-2">Name</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Clock in</th><th className="px-3 py-2">Clock out</th><th className="px-3 py-2">Hours</th><th className="px-3 py-2">OT hrs</th><th className="px-3 py-2">Approval</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {dailyPersons.map((p) => {
              const r = dailyRow(p);
              const editable = can('attendance', 'create') || can('attendance', 'edit');
              return (
                <tr key={p.id} className={cn(r.dirty && 'bg-amber-50/60')}>
                  <td className="px-3 py-1.5"><p className="font-medium text-gray-900">{p.name}</p><p className="text-xs text-gray-500">{p.code} · {p.type}</p></td>
                  <td className="px-3 py-1.5"><Select className="h-8 w-36 text-xs" disabled={!editable} value={r.status} placeholder="Not marked" options={ATTENDANCE_STATUSES} onChange={(e) => setDraft(p.id, { status: e.target.value as AttendanceStatus })} aria-label={`Status for ${p.name}`} /></td>
                  <td className="px-3 py-1.5"><Input type="time" className="h-8 w-28 text-xs" disabled={!editable} value={r.clockIn} onChange={(e) => setDraft(p.id, { clockIn: e.target.value })} aria-label="Clock in" /></td>
                  <td className="px-3 py-1.5"><Input type="time" className="h-8 w-28 text-xs" disabled={!editable} value={r.clockOut} onChange={(e) => setDraft(p.id, { clockOut: e.target.value })} aria-label="Clock out" /></td>
                  <td className="px-3 py-1.5 tabular-nums">{hoursBetween(r.clockIn, r.clockOut) || '—'}</td>
                  <td className="px-3 py-1.5"><Input type="number" min={0} step={0.5} className="h-8 w-20 text-xs" disabled={!editable} value={r.ot} onChange={(e) => setDraft(p.id, { overtimeHours: Number(e.target.value) })} aria-label="Overtime hours" /></td>
                  <td className="px-3 py-1.5">{r.rec ? <StatusBadge status={r.rec.approvalStatus} /> : <span className="text-xs text-gray-400">—</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );

  // ---------- calendar ----------
  const calP = persons.find((p) => p.id === calPerson) ?? persons[0];
  const days = datesOfMonth(month);
  const firstDow = getDay(parseISO(days[0]));
  const calRecords = records.filter((a) => a.personId === calP?.id && a.date.startsWith(month));
  const calSummary = summarizeAttendance(calRecords, false);
  const correct = async (d: string) => {
    if (!calP || !(can('attendance', 'edit') || can('attendance', 'create'))) return;
    const rec = byKey.get(`${calP.id}|${d}`);
    const v = await prompt({
      title: `Attendance – ${calP.name}, ${fmtDate(d)}`, description: rec ? `Current: ${rec.status} (${rec.approvalStatus})` : 'Not marked',
      fields: [{ name: 'status', label: 'Status', type: 'select', required: true, options: ATTENDANCE_STATUSES }, { name: 'clockIn', label: 'Clock in', type: 'time' }, { name: 'clockOut', label: 'Clock out', type: 'time' }, { name: 'overtimeHours', label: 'OT hours', type: 'number', min: 0 }, { name: 'reason', label: 'Correction reason', type: 'textarea', required: true }],
      defaults: { status: rec?.status ?? 'Present', clockIn: rec?.clockIn ?? '09:00', clockOut: rec?.clockOut ?? '18:00', overtimeHours: rec?.overtimeHours ?? 0 }, submitLabel: 'Submit correction',
    });
    if (!v) return;
    const data = { status: v.status as AttendanceStatus, clockIn: String(v.clockIn ?? ''), clockOut: String(v.clockOut ?? ''), hours: hoursBetween(String(v.clockIn ?? ''), String(v.clockOut ?? '')), overtimeHours: Number(v.overtimeHours) || 0, approvalStatus: 'Pending' as const, remarks: String(v.reason) };
    run((tx) => {
      if (rec) tx.update('attendance', rec.id, { ...data, correction: { prevStatus: rec.status, reason: String(v.reason), requestedBy: 'Superadmin' } }, 'Attendance correction');
      else tx.create('attendance', { personType: calP.type, personId: calP.id, date: d, shift: 'General', ...data }, 'Marked attendance');
    });
    toast.success('Correction submitted for approval – draft payroll will use it once approved');
  };

  const calendar = (
    <Card>
      <CardHeader title="Monthly attendance calendar" description="Click a day to correct attendance (sent for approval)"
        actions={<>
          {role !== 'driver' && <Select className="w-56" value={calP?.id} onChange={(e) => setCalPerson(e.target.value)} options={persons.map((p) => ({ value: p.id, label: `${p.name} (${p.type})` }))} aria-label="Person" />}
          <Input type="month" className="w-40" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" />
        </>} />
      <div className="p-4">
        <div className="mb-4 flex flex-wrap gap-2 text-xs">
          {(['Present', 'Absent', 'Half Day', 'Paid Leave', 'Unpaid Leave', 'Weekly Off', 'Holiday', 'On Duty'] as AttendanceStatus[]).map((s) => (
            <span key={s} className={cn('rounded px-2 py-0.5', STATUS_COLORS[s])}>{SHORT[s]} = {s}: {calRecords.filter((r) => r.status === s).length}</span>
          ))}
          <span className="rounded bg-gray-900 px-2 py-0.5 text-white">OT: {calSummary.overtimeHours} hrs · Late: {calSummary.late}</span>
        </div>
        <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="py-1 font-semibold text-gray-500">{d}</div>)}
          {Array.from({ length: firstDow }, (_, i) => <div key={`e${i}`} />)}
          {days.map((d) => {
            const rec = calP ? byKey.get(`${calP.id}|${d}`) : undefined;
            return (
              <button key={d} type="button" onClick={() => void correct(d)} className={cn('flex h-16 flex-col items-center justify-center rounded-lg border text-xs transition hover:ring-2 hover:ring-brand-300', rec ? STATUS_COLORS[rec.status] : 'border-dashed border-gray-200 bg-white text-gray-400', rec?.approvalStatus === 'Pending' && 'ring-2 ring-amber-400')}>
                <span className="font-semibold">{Number(d.slice(8))}</span>
                <span>{rec ? SHORT[rec.status] : '—'}</span>
                {rec?.overtimeHours ? <span className="text-[10px]">+{rec.overtimeHours}h</span> : null}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-gray-500">Amber ring = pending approval. Payroll only uses approved records.</p>
      </div>
    </Card>
  );

  // ---------- summary ----------
  const summaryRows = persons.map((p) => {
    const s = summarizeAttendance(records.filter((a) => a.personId === p.id && a.date.startsWith(month)), true);
    return { id: p.id, name: p.name, type: p.type, code: p.code, ...s, pct: attendancePercent(s) };
  });
  type SRow = (typeof summaryRows)[number];
  const summaryCols: Column<SRow>[] = [
    { key: 'name', header: 'Name', cell: (r) => <div><p className="font-medium">{r.name}</p><p className="text-xs text-gray-500">{r.code}</p></div> },
    { key: 'type', header: 'Type' },
    { key: 'present', header: 'Present', align: 'right' }, { key: 'absent', header: 'Absent', align: 'right' }, { key: 'halfDay', header: 'Half day', align: 'right' },
    { key: 'paidLeave', header: 'Paid leave', align: 'right' }, { key: 'unpaidLeave', header: 'Unpaid', align: 'right' }, { key: 'weeklyOff', header: 'W/Off', align: 'right' },
    { key: 'overtimeHours', header: 'OT hrs', align: 'right' }, { key: 'late', header: 'Late', align: 'right' }, { key: 'payableDays', header: 'Payable days', align: 'right' },
    { key: 'pct', header: 'Attendance %', align: 'right', cell: (r) => `${r.pct}%` }, { key: 'pending', header: 'Pending', align: 'right' },
  ];

  const lateRows = records.filter((a) => a.date.startsWith(month) && isLate(a)).map((a) => ({ ...a, name: L.personName(a.personType, a.personId) }));

  return (
    <div>
      <PageHeader title="Attendance Management" description="Daily attendance, monthly calendar, approvals, overtime and late arrival tracking. Salary calculations use approved attendance only." icon={<CalendarCheck />}
        actions={<><Input type="month" className="w-40" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Summary month" /></>} />
      {pending.length > 0 && can('attendance', 'approve') && (
        <Notice tone="warning" className="mb-4">
          <div className="flex flex-wrap items-center gap-3">{pending.length} attendance record(s) are pending approval and are excluded from payroll. <Button size="sm" onClick={approveAll}><CheckCheck /> Approve all</Button></div>
        </Notice>
      )}
      <Tabs tabs={[
        { key: 'daily', label: 'Daily Attendance', content: daily, hidden: role === 'driver' },
        { key: 'calendar', label: 'Monthly Calendar', content: calendar },
        { key: 'summary', label: `Summary – ${fmtMonth(month)}`, content: <DataTable data={summaryRows} columns={summaryCols} exportName={can('attendance', 'export') ? `attendance-summary-${month}` : undefined} printable /> },
        {
          key: 'approvals', label: `Approvals (${pending.length})`, hidden: !can('attendance', 'approve'), content: (
            <DataTable data={pending} exportName="pending-attendance" columns={[
              { key: 'name', header: 'Name', value: (r) => L.personName(r.personType, r.personId) },
              { key: 'date', header: 'Date', cell: (r) => fmtDate(r.date) },
              { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
              { key: 'correction', header: 'Correction', value: (r) => (r.correction ? `${r.correction.prevStatus} → ${r.status}: ${r.correction.reason}` : 'New entry') },
              { key: 'time', header: 'Time', value: (r) => (r.clockIn ? `${r.clockIn} – ${r.clockOut || '…'}` : '—') },
            ]} rowActions={(r) => (
              <ApprovalActions module="attendance" label="attendance" onApprove={() => run((tx) => tx.update('attendance', r.id, { approvalStatus: 'Approved' }, 'Approved attendance'))}
                onReject={() => run((tx) => tx.update('attendance', r.id, r.correction ? { approvalStatus: 'Approved', status: r.correction.prevStatus, correction: undefined } : { approvalStatus: 'Rejected' }, 'Rejected attendance'))} />
            )} />
          ),
        },
        {
          key: 'late', label: 'Late Arrivals & OT', content: (
            <div className="space-y-4">
              <DataTable data={lateRows} exportName={`late-arrivals-${month}`} columns={[
                { key: 'name', header: 'Name' }, { key: 'date', header: 'Date', cell: (r) => fmtDate(r.date) }, { key: 'clockIn', header: 'Clock in' }, { key: 'shift', header: 'Shift' },
              ]} emptyTitle="No late arrivals this month" />
              <DataTable data={records.filter((a) => a.date.startsWith(month) && a.overtimeHours > 0).map((a) => ({ ...a, name: L.personName(a.personType, a.personId) }))} exportName={`overtime-${month}`} columns={[
                { key: 'name', header: 'Name' }, { key: 'date', header: 'Date', cell: (r) => fmtDate(r.date) }, { key: 'hours', header: 'Hours worked', align: 'right' }, { key: 'overtimeHours', header: 'OT hours', align: 'right' }, { key: 'approvalStatus', header: 'Approval', cell: (r) => <StatusBadge status={r.approvalStatus} /> },
              ]} emptyTitle="No overtime recorded" />
            </div>
          ),
        },
      ]} />
      <p className="mt-3 text-xs text-gray-400">Months with data: {lastMonths(4).map(fmtMonth).join(', ')}</p>
    </div>
  );
}
