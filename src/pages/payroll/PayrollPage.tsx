import { Link, useNavigate } from 'react-router-dom';
import { Check, Eye, PlayCircle, Wallet, X } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/common/PageHeader';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { DataTable, fieldFilter } from '@/components/tables/DataTable';
import { Tabs } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { StatutoryNotice } from '@/components/common/Notice';
import { EntityForm } from '@/components/forms/EntityForm';
import { useDialogs } from '@/components/common/DialogsProvider';
import { isPayrollLocked } from '@/services/mock/payroll';
import { SALARY_TYPES, type PayrollAdjustment, type SalaryStructure, type StatutoryConfig } from '@/types';
import { fmtDate, fmtMonth, inr } from '@/utils/formatting';
import { currentMonth, lastMonths } from '@/utils/dates';
import { sumBy } from '@/utils/id';

export default function PayrollPage() {
  const { db, run, updateSettings } = useData();
  const { role, scope } = useScope();
  const { can } = usePermissions();
  const L = useLookups();
  const nav = useNavigate();
  const { prompt } = useDialogs();
  const isAdmin = role === 'superadmin';
  const payslips = isAdmin ? db.payslips : scope('payslips', db.payslips);
  const person = (t: string, id: string) => L.personName(t, id);
  const peopleOpts = [...L.options.drivers.map((o) => ({ value: `driver:${o.value}`, label: `Driver · ${o.label}` })), ...L.options.employees.map((o) => ({ value: `employee:${o.value}`, label: `Employee · ${o.label}` }))];

  const payslipTable = (
    <DataTable data={payslips} exportName="payslips" initialSort={{ key: 'month', desc: true }} onRowClick={(p) => nav(`/payroll/payslip/${p.id}`)} columns={[
      { key: 'month', header: 'Month', cell: (p) => fmtMonth(p.month) },
      ...(role !== 'driver' ? [{ key: 'person', header: 'Employee / driver', value: (p: (typeof payslips)[number]) => person(p.personType, p.personId) }, { key: 'personType', header: 'Type' }] : []),
      { key: 'salaryType', header: 'Salary type' }, { key: 'presentDays', header: 'Present', align: 'right' },
      { key: 'gross', header: 'Gross', align: 'right', cell: (p) => inr(p.gross) }, { key: 'totalDeductions', header: 'Deductions', align: 'right', cell: (p) => inr(p.totalDeductions) },
      { key: 'net', header: 'Net pay', align: 'right', cell: (p) => <b>{inr(p.net)}</b> }, { key: 'paymentStatus', header: 'Payment', cell: (p) => <StatusBadge status={p.paymentStatus} /> },
      { key: 'view', header: '', exportable: false, cell: (p) => <Link className="text-brand-700 hover:underline" to={`/payroll/payslip/${p.id}`}><Eye className="h-4 w-4" /></Link> },
    ]} filters={[fieldFilter('month', 'Month', [...new Set(payslips.map((p) => p.month))].sort().reverse().map((m) => ({ value: m, label: fmtMonth(m) }))), fieldFilter('paymentStatus', 'Payment', ['Pending', 'Paid', 'Held', 'Failed'])]} />
  );

  if (!isAdmin) {
    const structure = scope('salaryStructures', db.salaryStructures);
    return (
      <div>
        <PageHeader title={role === 'driver' ? 'Salary & Payslips' : 'Driver Payroll'} description="Payslips are published after payroll is finalized." icon={<Wallet />} />
        <StatGrid>
          <StatCard label="Payslips" value={payslips.length} />
          <StatCard label="Last net pay" value={payslips.length ? inr([...payslips].sort((a, b) => b.month.localeCompare(a.month))[0].net) : '—'} tone="sky" />
          <StatCard label="Salary type" value={structure[0]?.salaryType ?? '—'} tone="violet" />
          <StatCard label="Paid this year" value={inr(sumBy(payslips.filter((p) => p.paymentStatus === 'Paid'), (p) => p.net))} />
        </StatGrid>
        {payslipTable}
      </div>
    );
  }

  const months = lastMonths(6, currentMonth()).reverse();
  const runs = months.map((m) => ({ id: m, month: m, run: db.payrollRuns.find((r) => r.month === m) }));

  const structures = (
    <EntityPage
      collection="salaryStructures"
      module="payroll"
      title="Salary structures"
      singular="Salary structure"
      hideHeader
      defaults={{ status: 'Active', payrollBy: 'Company', pfApplicable: true, ptApplicable: true, esiApplicable: false, overtimeRate: 150 }}
      fields={() => [
        { name: 'person', label: 'Employee / driver', type: 'select', required: true, options: peopleOpts, span: 2 },
        { name: 'salaryType', label: 'Salary type', type: 'select', required: true, options: SALARY_TYPES },
        { name: 'payrollBy', label: 'Payroll processed by', type: 'select', required: true, options: ['Company', 'Vendor'] },
        { name: 'dailyRate', label: 'Daily rate (₹)', type: 'number', min: 0, hidden: (v) => !['Daily Wage', 'Hybrid'].includes(String(v.salaryType)) },
        { name: 'monthlySalary', label: 'Monthly salary (₹)', type: 'number', min: 0, hidden: (v) => !['Monthly Fixed', 'Hybrid', 'Incentive Based'].includes(String(v.salaryType)) },
        { name: 'perTripRate', label: 'Per trip rate (₹)', type: 'number', min: 0, hidden: (v) => !['Per Trip', 'Hybrid', 'Incentive Based'].includes(String(v.salaryType)) },
        { name: 'perKmRate', label: 'Per km rate (₹)', type: 'number', min: 0, step: 0.5, hidden: (v) => !['Per Kilometre', 'Hybrid'].includes(String(v.salaryType)) },
        { name: 'basic', label: 'Basic (₹/month, for PF)', type: 'number', min: 0 },
        { name: 'allowances', label: 'Fixed allowances (₹/month)', type: 'number', min: 0 },
        { name: 'overtimeRate', label: 'Overtime rate (₹/hour)', type: 'number', min: 0 },
        { name: 'performanceIncentive', label: 'Target incentive (₹/month)', type: 'number', min: 0 },
        { name: 'annualCtc', label: 'Annual CTC (₹)', type: 'number', min: 0 },
        { name: 'effectiveFrom', label: 'Effective from', type: 'date', required: true },
        { name: 'pfApplicable', label: 'PF applicable', type: 'checkbox' },
        { name: 'esiApplicable', label: 'ESI applicable', type: 'checkbox' },
        { name: 'ptApplicable', label: 'Professional tax applicable', type: 'checkbox' },
        { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] },
      ]}
      toForm={(s) => ({ ...s, person: `${s.personType}:${s.personId}` })}
      fromForm={(v) => {
        const [personType, personId] = String(v.person).split(':');
        const n = (k: string) => Number(v[k]) || 0;
        return {
          personType: personType as SalaryStructure['personType'], personId, salaryType: v.salaryType as SalaryStructure['salaryType'], payrollBy: v.payrollBy as SalaryStructure['payrollBy'],
          dailyRate: n('dailyRate'), monthlySalary: n('monthlySalary'), perTripRate: n('perTripRate'), perKmRate: n('perKmRate'), basic: n('basic'), allowances: n('allowances'), overtimeRate: n('overtimeRate'),
          performanceIncentive: n('performanceIncentive'), annualCtc: n('annualCtc'), effectiveFrom: String(v.effectiveFrom), pfApplicable: !!v.pfApplicable, esiApplicable: !!v.esiApplicable, ptApplicable: !!v.ptApplicable,
          status: v.status as SalaryStructure['status'],
        };
      }}
      afterSave={(tx, rec, isNew) => {
        if (isNew && rec.status === 'Active') for (const s of tx.list('salaryStructures').filter((x) => x.id !== rec.id && x.personId === rec.personId && x.status === 'Active')) tx.update('salaryStructures', s.id, { status: 'Inactive' }, 'Superseded by new structure');
      }}
      columns={[
        { key: 'person', header: 'Person', value: (s) => person(s.personType, s.personId), cell: (s) => <div><p className="font-medium">{person(s.personType, s.personId)}</p><p className="text-xs capitalize text-gray-500">{s.personType}</p></div> },
        { key: 'salaryType', header: 'Salary type' },
        { key: 'rate', header: 'Rate', value: (s) => s.monthlySalary || s.dailyRate || s.perTripRate || s.perKmRate, cell: (s) => [s.monthlySalary && `${inr(s.monthlySalary)}/m`, s.dailyRate && `${inr(s.dailyRate)}/day`, s.perTripRate && `${inr(s.perTripRate)}/trip`, s.perKmRate && `${inr(s.perKmRate, true)}/km`].filter(Boolean).join(' + ') },
        { key: 'allowances', header: 'Allowances', align: 'right', cell: (s) => inr(s.allowances) },
        { key: 'overtimeRate', header: 'OT/hr', align: 'right', cell: (s) => inr(s.overtimeRate) },
        { key: 'stat', header: 'Statutory', value: (s) => [s.pfApplicable && 'PF', s.esiApplicable && 'ESI', s.ptApplicable && 'PT'].filter(Boolean).join(', ') || '—' },
        { key: 'payrollBy', header: 'Payroll by' },
        { key: 'effectiveFrom', header: 'Effective', cell: (s) => fmtDate(s.effectiveFrom) },
        { key: 'status', header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
      ]}
      filters={[fieldFilter('salaryType', 'Salary type', SALARY_TYPES), fieldFilter('personType', 'Type', ['driver', 'employee']), fieldFilter('payrollBy', 'Payroll by', ['Company', 'Vendor']), fieldFilter('status', 'Status', ['Active', 'Inactive'])]}
      rows={db.salaryStructures}
    />
  );

  const adjustments = (
    <EntityPage
      collection="payrollAdjustments"
      module="payroll"
      title="Payroll adjustments"
      singular="Adjustment"
      hideHeader
      beforeTable={<p className="mb-3 text-sm text-gray-600">Finalized payroll is locked. Corrections for a locked month are posted as adjustments and applied in a later open month.</p>}
      defaults={{ status: 'Pending' }}
      fields={() => [
        { name: 'person', label: 'Employee / driver', type: 'select', required: true, options: peopleOpts, span: 2 },
        { name: 'sourceMonth', label: 'Relates to month', type: 'month', required: true },
        { name: 'applyInMonth', label: 'Apply in payroll month', type: 'month', required: true },
        { name: 'kind', label: 'Kind', type: 'select', required: true, options: ['Earning', 'Deduction'] },
        { name: 'amount', label: 'Amount (₹)', type: 'number', required: true, min: 1 },
        { name: 'reason', label: 'Reason', type: 'textarea', required: true, span: 2 },
      ]}
      toForm={(a) => ({ ...a, person: `${a.personType}:${a.personId}` })}
      fromForm={(v) => { const [personType, personId] = String(v.person).split(':'); return { personType: personType as PayrollAdjustment['personType'], personId, sourceMonth: String(v.sourceMonth), applyInMonth: String(v.applyInMonth), kind: v.kind as PayrollAdjustment['kind'], amount: Number(v.amount), reason: String(v.reason) }; }}
      allowEdit={(a) => a.status === 'Pending'}
      allowDelete={(a) => a.status !== 'Applied'}
      columns={[
        { key: 'person', header: 'Person', value: (a) => person(a.personType, a.personId) },
        { key: 'sourceMonth', header: 'For month', cell: (a) => fmtMonth(a.sourceMonth) },
        { key: 'applyInMonth', header: 'Apply in', cell: (a) => <span>{fmtMonth(a.applyInMonth)} {isPayrollLocked(db, a.applyInMonth) && a.status !== 'Applied' && <span className="text-xs text-red-600">(locked)</span>}</span> },
        { key: 'kind', header: 'Kind' },
        { key: 'amount', header: 'Amount', align: 'right', cell: (a) => <span className={a.kind === 'Deduction' ? 'text-red-600' : ''}>{inr(a.amount)}</span> },
        { key: 'reason', header: 'Reason' },
        { key: 'status', header: 'Status', cell: (a) => <StatusBadge status={a.status} /> },
      ]}
      actions={[
        { label: 'Approve', icon: <Check />, permission: 'approve', show: (a) => a.status === 'Pending', onClick: (a) => { run((tx) => tx.update('payrollAdjustments', a.id, { status: 'Approved' }, 'Adjustment approved')); toast.success('Adjustment approved'); } },
        { label: 'Reject', icon: <X />, permission: 'reject', danger: true, show: (a) => a.status === 'Pending', onClick: (a) => { run((tx) => tx.update('payrollAdjustments', a.id, { status: 'Rejected' }, 'Adjustment rejected')); toast.success('Adjustment rejected'); } },
      ]}
      rows={db.payrollAdjustments}
    />
  );

  const st = db.settings.statutory;
  const statutory = (
    <div className="space-y-4">
      <StatutoryNotice />
      <Card>
        <CardHeader title="Statutory configuration" description={`Effective from ${fmtDate(st.effectiveFrom)}. Changes apply to draft payroll immediately; finalized months are not recalculated.`} />
        <CardBody>
          <EntityForm
            submitLabel="Save statutory settings"
            defaultValues={{ ...st, ptSlabsText: st.ptSlabs.map((s) => `${s.upTo ?? ''}:${s.amount}`).join(', ') }}
            fields={[
              { name: 'effectiveFrom', label: 'Effective from', type: 'date', required: true },
              { name: 'sp', label: 'Provident Fund', type: 'section' },
              { name: 'pfEnabled', label: 'PF enabled', type: 'checkbox' },
              { name: 'pfBasis', label: 'PF basis', type: 'select', options: ['Basic', 'Gross'] },
              { name: 'pfEmployeeRate', label: 'Employee rate (%)', type: 'number', step: 0.01 },
              { name: 'pfEmployerRate', label: 'Employer rate (%)', type: 'number', step: 0.01 },
              { name: 'pfWageCeiling', label: 'Wage ceiling (₹)', type: 'number' },
              { name: 'se', label: 'ESI', type: 'section' },
              { name: 'esiEnabled', label: 'ESI enabled', type: 'checkbox' },
              { name: 'esiEmployeeRate', label: 'Employee rate (%)', type: 'number', step: 0.01 },
              { name: 'esiEmployerRate', label: 'Employer rate (%)', type: 'number', step: 0.01 },
              { name: 'esiGrossThreshold', label: 'Gross threshold (₹)', type: 'number' },
              { name: 'spt', label: 'Professional tax', type: 'section' },
              { name: 'ptEnabled', label: 'PT enabled', type: 'checkbox' },
              { name: 'ptSlabsText', label: 'PT slabs (gross up to : amount, blank = above)', placeholder: '7500:0, 10000:100, :200', span: 2 },
              { name: 'so', label: 'Other deduction', type: 'section' },
              { name: 'otherEnabled', label: 'Enabled', type: 'checkbox' },
              { name: 'otherLabel', label: 'Label' },
              { name: 'otherEmployeeRate', label: 'Employee rate (%)', type: 'number', step: 0.01 },
            ]}
            onSubmit={(v) => {
              const n = (k: string) => Number(v[k]) || 0;
              const ptSlabs = String(v.ptSlabsText ?? '').split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const [u, a] = x.split(':'); return { upTo: u ? Number(u) : null, amount: Number(a) || 0 }; });
              const next: StatutoryConfig = {
                effectiveFrom: String(v.effectiveFrom), pfEnabled: !!v.pfEnabled, pfBasis: v.pfBasis as StatutoryConfig['pfBasis'], pfEmployeeRate: n('pfEmployeeRate'), pfEmployerRate: n('pfEmployerRate'), pfWageCeiling: n('pfWageCeiling'),
                esiEnabled: !!v.esiEnabled, esiEmployeeRate: n('esiEmployeeRate'), esiEmployerRate: n('esiEmployerRate'), esiGrossThreshold: n('esiGrossThreshold'),
                ptEnabled: !!v.ptEnabled, ptSlabs, otherEnabled: !!v.otherEnabled, otherLabel: String(v.otherLabel ?? ''), otherEmployeeRate: n('otherEmployeeRate'),
              };
              updateSettings({ statutory: next }, 'Statutory configuration updated');
              toast.success('Statutory settings saved');
            }}
          />
        </CardBody>
      </Card>
    </div>
  );

  const startRun = async () => {
    const r = await prompt({ title: 'Run payroll', fields: [{ name: 'month', label: 'Payroll month', type: 'select', required: true, options: months.map((m) => ({ value: m, label: `${fmtMonth(m)}${isPayrollLocked(db, m) ? ' (locked)' : ''}` })) }], defaults: { month: months[1] }, submitLabel: 'Open' });
    if (r) nav(`/payroll/run/${r.month}`);
  };

  return (
    <div>
      <PageHeader title="Payroll Management" description="Salary structures, monthly payroll workflow with approval and lock, payslips, adjustments and statutory settings." icon={<Wallet />}
        actions={can('payroll', 'create') && <Button onClick={startRun}><PlayCircle /> Run payroll</Button>} />
      <StatGrid>
        <StatCard label="Company payroll heads" value={db.salaryStructures.filter((s) => s.status === 'Active' && s.payrollBy === 'Company').length} icon={<Wallet />} />
        <StatCard label="Last paid run (net)" value={inr([...db.payrollRuns].filter((r) => r.status === 'Paid').sort((a, b) => b.month.localeCompare(a.month))[0]?.totals.net ?? 0)} tone="sky" />
        <StatCard label="Payslips pending payment" value={db.payslips.filter((p) => p.paymentStatus !== 'Paid').length} tone="amber" />
        <StatCard label="Pending adjustments" value={db.payrollAdjustments.filter((a) => a.status === 'Pending').length} tone="violet" />
      </StatGrid>
      <Tabs tabs={[
        {
          key: 'runs', label: 'Payroll runs', content: (
            <DataTable data={runs} columns={[
              { key: 'month', header: 'Month', cell: (r) => <b>{fmtMonth(r.month)}</b> },
              { key: 'status', header: 'Status', value: (r) => r.run?.status ?? 'Not generated', cell: (r) => <StatusBadge status={r.run?.status ?? 'Not generated'} /> },
              { key: 'count', header: 'Heads', align: 'right', value: (r) => r.run?.totals.count ?? 0 },
              { key: 'gross', header: 'Gross', align: 'right', value: (r) => r.run?.totals.gross ?? 0, cell: (r) => (r.run ? inr(r.run.totals.gross) : '—') },
              { key: 'deductions', header: 'Deductions', align: 'right', value: (r) => r.run?.totals.deductions ?? 0, cell: (r) => (r.run ? inr(r.run.totals.deductions) : '—') },
              { key: 'net', header: 'Net', align: 'right', value: (r) => r.run?.totals.net ?? 0, cell: (r) => (r.run ? <b>{inr(r.run.totals.net)}</b> : '—') },
              { key: 'employer', header: 'Employer cost', align: 'right', value: (r) => r.run?.totals.employer ?? 0, cell: (r) => (r.run ? inr(r.run.totals.employer) : '—') },
              { key: 'lock', header: 'Lock', value: (r) => (isPayrollLocked(db, r.month) ? 'Locked' : 'Open'), cell: (r) => <StatusBadge status={isPayrollLocked(db, r.month) ? 'Locked' : 'Open'} /> },
              { key: 'open', header: '', exportable: false, cell: (r) => <Link className="text-sm font-medium text-brand-700 hover:underline" to={`/payroll/run/${r.month}`}>{r.run ? 'Open' : 'Start'}</Link> },
            ]} onRowClick={(r) => nav(`/payroll/run/${r.month}`)} exportName="payroll-runs" />
          ),
        },
        { key: 'slips', label: 'Payslips', content: payslipTable },
        { key: 'struct', label: 'Salary structures', content: structures },
        { key: 'adj', label: `Adjustments (${db.payrollAdjustments.filter((a) => a.status === 'Pending').length})`, content: adjustments },
        { key: 'stat', label: 'Statutory settings', content: statutory },
      ]} />
    </div>
  );
}
