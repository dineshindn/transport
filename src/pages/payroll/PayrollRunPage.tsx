import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, Banknote, Check, Lock, RefreshCw, Send, Undo2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useLookups } from '@/hooks/useLookups';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/common/PageHeader';
import { WorkflowSteps } from '@/components/common/WorkflowSteps';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { DataTable } from '@/components/tables/DataTable';
import { Notice, StatutoryNotice } from '@/components/common/Notice';
import { Sheet } from '@/components/ui/dialog';
import { useDialogs } from '@/components/common/DialogsProvider';
import { finalizeRun, generateRun, isPayrollLocked, payRun, payrollPreview, previewTotals, setRunStatus, type PreviewLine } from '@/services/mock/payroll';
import { summarizeAttendance } from '@/utils/calculations';
import { fmtDateTime, fmtMonth, inr } from '@/utils/formatting';
import { todayISO } from '@/utils/dates';
import { sumBy } from '@/utils/id';
import type { PayLine } from '@/types';

const STEPS = ['Select Month', 'Attendance Review', 'Generate Payroll', 'Validate', 'Deductions', 'Approval', 'Finalize & Lock', 'Payment', 'Payslips'] as const;

function Lines({ title, lines }: { title: string; lines: PayLine[] }) {
  return (
    <div>
      <h4 className="mb-1 text-xs font-semibold uppercase text-gray-500">{title}</h4>
      <table className="w-full text-sm"><tbody className="divide-y divide-gray-100">
        {lines.map((l, i) => <tr key={i}><td className="py-1.5">{l.label}{l.note && <p className="text-xs text-gray-500">{l.note}</p>}</td><td className="py-1.5 text-right">{inr(l.amount)}</td></tr>)}
        {!lines.length && <tr><td className="py-1.5 text-gray-400">None</td></tr>}
      </tbody></table>
    </div>
  );
}

export default function PayrollRunPage() {
  const { month = '' } = useParams();
  const { db, run: exec, actor } = useData();
  const L = useLookups();
  const { can } = usePermissions();
  const { confirm, prompt } = useDialogs();
  const [detail, setDetail] = useState<PreviewLine | null>(null);
  const run = db.payrollRuns.find((r) => r.month === month);
  const locked = isPayrollLocked(db, month);
  const preview = useMemo(() => (locked ? [] : payrollPreview(db, month)), [db, month, locked]);
  const totals = locked && run ? run.totals : previewTotals(preview);
  const slips = db.payslips.filter((p) => p.month === month);
  const warnings = preview.flatMap((l) => l.result.warnings.map((w) => ({ who: L.personName(l.structure.personType, l.structure.personId), w })));
  const pendingAtt = db.attendance.filter((a) => a.date.startsWith(month) && a.approvalStatus === 'Pending');
  const pendingLeaves = db.leaves.filter((l) => l.from.startsWith(month) && l.status === 'Pending');

  const current = !run ? 1 : run.status === 'Draft' ? 4 : run.status === 'Pending Approval' ? 5 : run.status === 'Approved' ? 6 : run.status === 'Finalized' ? 7 : 9;
  const name = (l: PreviewLine) => L.personName(l.structure.personType, l.structure.personId);
  const totalOf = (l: PreviewLine, label: RegExp) => sumBy(l.result.deductions.filter((d) => label.test(d.label)), (d) => d.amount);

  const act = (fn: () => void, msg: string) => { try { fn(); toast.success(msg); } catch (e) { toast.error((e as Error).message); } };
  const generate = () => act(() => exec((tx) => generateRun(tx, month)), run ? 'Payroll regenerated with latest data' : 'Draft payroll generated');
  const submit = () => run && act(() => exec((tx) => setRunStatus(tx, run.id, 'Pending Approval', actor.name)), 'Submitted for approval');
  const approve = () => run && act(() => exec((tx) => setRunStatus(tx, run.id, 'Approved', actor.name)), 'Payroll approved');
  const sendBack = () => run && act(() => exec((tx) => setRunStatus(tx, run.id, 'Draft', actor.name)), 'Returned to draft');
  const finalize = async () => {
    if (!run) return;
    if (!(await confirm({ title: `Finalize payroll for ${fmtMonth(month)}?`, description: 'Payslips are generated, advance recoveries / challan deductions / incentives are posted and the period is LOCKED. Later corrections must be made as adjustments.', confirmLabel: 'Finalize & lock' }))) return;
    act(() => exec((tx) => finalizeRun(tx, run.id)), 'Payroll finalized and locked');
  };
  const pay = async () => {
    if (!run) return;
    const r = await prompt({ title: 'Process salary payment', description: `${slips.filter((s) => s.paymentStatus === 'Pending').length} payslip(s) · ${inr(sumBy(slips.filter((s) => s.paymentStatus === 'Pending'), (s) => s.net))}. Held payslips are skipped.`,
      fields: [{ name: 'accountId', label: 'Pay from account', type: 'select', required: true, options: L.options.accounts }, { name: 'date', label: 'Payment date', type: 'date', required: true }, { name: 'mode', label: 'Mode', type: 'select', required: true, options: db.settings.paymentModes }],
      defaults: { accountId: db.bankAccounts[0]?.id, date: todayISO(), mode: 'NEFT' }, submitLabel: 'Pay salaries' });
    if (!r) return;
    act(() => exec((tx) => payRun(tx, run.id, String(r.accountId), String(r.date), String(r.mode))), 'Salaries paid – bank transactions posted');
  };

  return (
    <div>
      <PageHeader
        title={<span className="flex items-center gap-2">Payroll · {fmtMonth(month)} <StatusBadge status={run?.status ?? 'Not generated'} />{locked && <Badge tone="red"><Lock className="mr-1 h-3 w-3" />Locked</Badge>}</span>}
        description={run ? `Generated ${fmtDateTime(run.generatedAt)}${run.approvedBy ? ` · approved by ${run.approvedBy}` : ''}${run.finalizedAt ? ` · finalized ${fmtDateTime(run.finalizedAt)}` : ''}` : 'Review attendance, then generate the draft payroll.'}
        icon={<Wallet />}
        actions={<>
          {!locked && can('payroll', 'create') && (!run || run.status === 'Draft') && <Button variant={run ? 'outline' : 'default'} onClick={generate}><RefreshCw /> {run ? 'Regenerate' : 'Generate payroll'}</Button>}
          {run?.status === 'Draft' && can('payroll', 'edit') && <Button onClick={submit}><Send /> Submit for approval</Button>}
          {run?.status === 'Pending Approval' && can('payroll', 'approve') && <><Button variant="outline" onClick={sendBack}><Undo2 /> Send back</Button><Button onClick={approve}><Check /> Approve</Button></>}
          {run?.status === 'Approved' && can('payroll', 'approve') && <><Button variant="outline" onClick={sendBack}><Undo2 /> Reopen</Button><Button onClick={finalize}><Lock /> Finalize & lock</Button></>}
          {run?.status === 'Finalized' && can('payroll', 'approve') && <Button onClick={pay}><Banknote /> Process payment</Button>}
        </>}
      />
      <Card className="mb-5"><CardBody><WorkflowSteps steps={STEPS} current={current} /></CardBody></Card>
      <StatutoryNotice />
      <div className="h-4" />
      <StatGrid cols={5}>
        <StatCard label="Heads" value={totals.count} />
        <StatCard label="Gross earnings" value={inr(totals.gross)} tone="sky" />
        <StatCard label="Deductions" value={inr(totals.deductions)} tone="red" />
        <StatCard label="Net pay" value={inr(totals.net)} />
        <StatCard label="Employer contributions" value={inr(totals.employer)} tone="violet" />
      </StatGrid>

      {!locked && (
        <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Attendance review" description="Draft payroll is recalculated live from approved attendance." />
            <CardBody className="space-y-2 text-sm">
              {pendingAtt.length ? <Notice tone="warning">{pendingAtt.length} attendance record(s) / correction(s) pending approval – they are excluded until approved. <Link className="font-medium underline" to="/attendance">Review attendance</Link></Notice> : <Notice tone="success">All attendance for the month is approved.</Notice>}
              {pendingLeaves.length > 0 && <Notice tone="warning">{pendingLeaves.length} leave request(s) pending. <Link className="font-medium underline" to="/leave">Review leave</Link></Notice>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={`Validation (${warnings.length})`} description="Checks for missing attendance, negative net pay and recoveries capped by available pay." />
            <CardBody className="max-h-48 space-y-1 overflow-y-auto text-sm">
              {warnings.length ? warnings.map((w, i) => <p key={i} className="flex gap-2 text-amber-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span><b>{w.who}:</b> {w.w}</span></p>) : <p className="text-brand-700">No validation warnings.</p>}
            </CardBody>
          </Card>
        </div>
      )}

      {locked ? (
        <DataTable data={slips} exportName={`payslips-${month}`} columns={[
          { key: 'person', header: 'Employee / driver', value: (p) => L.personName(p.personType, p.personId) }, { key: 'salaryType', header: 'Salary type' },
          { key: 'presentDays', header: 'Present', align: 'right' }, { key: 'gross', header: 'Gross', align: 'right', cell: (p) => inr(p.gross) },
          { key: 'totalDeductions', header: 'Deductions', align: 'right', cell: (p) => inr(p.totalDeductions) }, { key: 'net', header: 'Net', align: 'right', cell: (p) => <b>{inr(p.net)}</b> },
          { key: 'paymentStatus', header: 'Payment', cell: (p) => <StatusBadge status={p.paymentStatus} /> },
          { key: 'v', header: '', exportable: false, cell: (p) => <Link className="text-brand-700 hover:underline" to={`/payroll/payslip/${p.id}`}>Payslip</Link> },
        ]} />
      ) : (
        <DataTable data={preview.map((l) => ({ ...l, id: l.structure.id }))} exportName={`payroll-preview-${month}`} onRowClick={setDetail} pageSize={15} columns={[
          { key: 'name', header: 'Employee / driver', value: name, cell: (l) => <div><p className="font-medium">{name(l)}</p><p className="text-xs capitalize text-gray-500">{l.structure.personType} · {l.structure.salaryType}</p></div> },
          { key: 'att', header: 'Present / payable', value: (l) => l.result.presentDays, cell: (l) => `${l.result.presentDays} / ${l.result.payableDays}` },
          { key: 'ot', header: 'OT hrs', align: 'right', value: (l) => summarizeAttendance(db.attendance.filter((a) => a.personId === l.structure.personId && a.date.startsWith(month))).overtimeHours },
          { key: 'gross', header: 'Gross', align: 'right', value: (l) => l.result.gross, cell: (l) => inr(l.result.gross) },
          { key: 'adv', header: 'Advance', align: 'right', value: (l) => totalOf(l, /advance/i), cell: (l) => inr(totalOf(l, /advance/i)) },
          { key: 'stat', header: 'PF/ESI/PT', align: 'right', value: (l) => totalOf(l, /PF|ESI|Professional|PT/), cell: (l) => inr(totalOf(l, /PF|ESI|Professional|PT/)) },
          { key: 'other', header: 'Other ded.', align: 'right', value: (l) => l.result.totalDeductions - totalOf(l, /advance/i) - totalOf(l, /PF|ESI|Professional|PT/), cell: (l) => inr(l.result.totalDeductions - totalOf(l, /advance/i) - totalOf(l, /PF|ESI|Professional|PT/)) },
          { key: 'net', header: 'Net pay', align: 'right', value: (l) => l.result.net, cell: (l) => <b>{inr(l.result.net)}</b> },
          { key: 'warn', header: '', value: (l) => l.result.warnings.length, cell: (l) => (l.result.warnings.length ? <AlertTriangle className="h-4 w-4 text-amber-500" /> : null) },
        ]} />
      )}

      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)} title={detail ? `${name(detail)} – ${fmtMonth(month)}` : ''} description={detail ? `${detail.structure.salaryType} · present ${detail.result.presentDays} · payable ${detail.result.payableDays} days` : ''} size="md">
        {detail && (
          <div className="space-y-5">
            <Lines title="Earnings" lines={detail.result.earnings} />
            <div className="flex justify-between border-t pt-2 font-semibold"><span>Gross</span><span>{inr(detail.result.gross)}</span></div>
            <Lines title="Deductions" lines={detail.result.deductions} />
            <div className="flex justify-between border-t pt-2 font-semibold"><span>Total deductions</span><span>{inr(detail.result.totalDeductions)}</span></div>
            <div className="flex justify-between rounded-lg bg-brand-50 p-3 text-lg font-bold text-brand-800"><span>Net pay</span><span>{inr(detail.result.net)}</span></div>
            <Lines title="Employer contributions (not deducted)" lines={detail.result.employer} />
            {detail.result.warnings.map((w) => <Notice key={w} tone="warning">{w}</Notice>)}
          </div>
        )}
      </Sheet>
    </div>
  );
}
