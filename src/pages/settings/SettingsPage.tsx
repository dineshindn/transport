import { RotateCcw, Settings as SettingsIcon } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/common/PageHeader';
import { Tabs } from '@/components/ui/tabs';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/input';
import { EntityForm } from '@/components/forms/EntityForm';
import { Notice } from '@/components/common/Notice';
import { useDialogs } from '@/components/common/DialogsProvider';
import type { CompanyProfile, Settings } from '@/types';

export default function SettingsPage() {
  const { db, updateSettings, resetDemo } = useData();
  const { can } = usePermissions();
  const { confirm } = useDialogs();
  const s = db.settings;
  const ro = !can('settings', 'edit');
  const save = (patch: Partial<Settings>, label: string) => { updateSettings(patch, `${label} updated`); toast.success(`${label} saved`); };

  const company = (
    <Card><CardHeader title="Company profile" description="Shown on invoices, payslips and settlement statements." /><CardBody>
      <EntityForm submitLabel="Save company profile" defaultValues={{ ...s.company, logoFile: null }} fields={[
        { name: 'name', label: 'Display name', required: true }, { name: 'legalName', label: 'Legal name', required: true },
        { name: 'gst', label: 'GSTIN', required: true }, { name: 'pan', label: 'PAN', required: true }, { name: 'cin', label: 'CIN' },
        { name: 'email', label: 'Email', type: 'email', required: true }, { name: 'phone', label: 'Phone', required: true }, { name: 'website', label: 'Website' },
        { name: 'address', label: 'Address', type: 'textarea', span: 2, required: true }, { name: 'city', label: 'City', required: true }, { name: 'state', label: 'State', required: true },
        { name: 'logoFile', label: 'Logo', type: 'file', span: 2, disabled: ro },
      ]} onSubmit={(v) => {
        if (ro) return;
        const logo = (v.logoFile as { dataUrl?: string } | null)?.dataUrl ?? s.company.logo;
        const { logoFile: _ignored, ...rest } = v;
        void _ignored;
        save({ company: { ...(rest as unknown as CompanyProfile), logo } }, 'Company profile');
      }} />
    </CardBody></Card>
  );

  const ops = (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Card><CardHeader title="Attendance rules" /><CardBody>
        <EntityForm submitLabel="Save attendance rules" defaultValues={{ ...s.attendance }} fields={[
          { name: 'workingHoursPerDay', label: 'Working hours / day', type: 'number', step: 0.5 }, { name: 'halfDayHours', label: 'Half-day hours', type: 'number', step: 0.5 },
          { name: 'graceMinutes', label: 'Late grace (minutes)', type: 'number' }, { name: 'overtimeAfterHours', label: 'Overtime after (hours)', type: 'number', step: 0.5 },
          { name: 'weeklyOff', label: 'Weekly off', type: 'select', options: ['Sunday', 'Saturday', 'Monday', 'Rotational'] }, { name: 'requireApproval', label: 'Attendance corrections need approval', type: 'checkbox' },
        ]} onSubmit={(v) => !ro && save({ attendance: { workingHoursPerDay: Number(v.workingHoursPerDay), halfDayHours: Number(v.halfDayHours), graceMinutes: Number(v.graceMinutes), overtimeAfterHours: Number(v.overtimeAfterHours), weeklyOff: String(v.weeklyOff), requireApproval: !!v.requireApproval } }, 'Attendance rules')} />
      </CardBody></Card>
      <Card><CardHeader title="Approval thresholds" description="0 = always requires approval" /><CardBody>
        <EntityForm submitLabel="Save thresholds" defaultValues={{ ...s.approvalThresholds, expiryAlertDays: s.expiryAlertDays, financialYear: s.financialYear }} fields={[
          { name: 'advanceAutoLimit', label: 'Advance auto-approve up to (₹)', type: 'number', min: 0 }, { name: 'expenseAutoLimit', label: 'Expense auto-approve up to (₹)', type: 'number', min: 0 },
          { name: 'maintenanceAutoLimit', label: 'Maintenance auto-approve up to (₹)', type: 'number', min: 0 }, { name: 'paymentDualApprovalAbove', label: 'Dual approval for payments above (₹)', type: 'number', min: 0 },
          { name: 'expiryAlertDays', label: 'Expiry alert window (days)', type: 'number', min: 1, max: 120 }, { name: 'financialYear', label: 'Current financial year', type: 'select', options: db.financialYears.map((f) => f.name) },
        ]} onSubmit={(v) => !ro && save({ approvalThresholds: { advanceAutoLimit: Number(v.advanceAutoLimit), expenseAutoLimit: Number(v.expenseAutoLimit), maintenanceAutoLimit: Number(v.maintenanceAutoLimit), paymentDualApprovalAbove: Number(v.paymentDualApprovalAbove) }, expiryAlertDays: Number(v.expiryAlertDays), financialYear: String(v.financialYear) }, 'Thresholds')} />
      </CardBody></Card>
      <Card><CardHeader title="Payment modes" /><CardBody>
        <EntityForm submitLabel="Save payment modes" defaultValues={{ modes: s.paymentModes.join(', ') }} fields={[{ name: 'modes', label: 'Comma-separated payment modes', span: 2, required: true }]} onSubmit={(v) => !ro && save({ paymentModes: String(v.modes).split(',').map((x) => x.trim()).filter(Boolean) }, 'Payment modes')} />
      </CardBody></Card>
    </div>
  );

  const numbering = (
    <Card><CardHeader title="Document numbering" description="Prefix and next running number for generated documents." /><CardBody>
      <EntityForm submitLabel="Save numbering" defaultValues={Object.fromEntries(Object.entries(s.numbering).flatMap(([k, v]) => [[`${k}__p`, v.prefix], [`${k}__n`, v.next]]))}
        fields={Object.keys(s.numbering).flatMap((k) => [{ name: `${k}__p`, label: `${k} prefix`, required: true }, { name: `${k}__n`, label: `${k} next no.`, type: 'number' as const, min: 1, required: true }])}
        onSubmit={(v) => !ro && save({ numbering: Object.fromEntries(Object.keys(s.numbering).map((k) => [k, { prefix: String(v[`${k}__p`]), next: Number(v[`${k}__n`]) }])) }, 'Numbering')} />
    </CardBody></Card>
  );

  const notifications = (
    <Card><CardHeader title="Notification preferences" description="Disabled categories are hidden from the notification centre and dashboards." /><CardBody className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {Object.entries(s.notificationPrefs).map(([k, on]) => (
        <div key={k} className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2">
          <span className="text-sm">{k}</span>
          <Switch checked={on} disabled={ro} onChange={(val) => save({ notificationPrefs: { ...s.notificationPrefs, [k]: val } }, 'Notification preference')} />
        </div>
      ))}
    </CardBody></Card>
  );

  const demo = (
    <Card><CardHeader title="Demo data" /><CardBody className="space-y-3">
      <Notice tone="warning">All data lives in this browser (localStorage). Resetting restores the original mock dataset and discards every change, including audit history.</Notice>
      <Button variant="destructive" disabled={ro} onClick={async () => { if (await confirm({ title: 'Reset all demo data?', danger: true, confirmLabel: 'Reset data' })) { resetDemo(); toast.success('Demo data restored'); } }}><RotateCcw /> Reset demo data</Button>
    </CardBody></Card>
  );

  return (
    <div>
      <PageHeader title="Company & Settings" description="Company profile, attendance rules, numbering, approval thresholds, notification preferences and demo data." icon={<SettingsIcon />} />
      {ro && <Notice className="mb-4">You have view-only access to settings.</Notice>}
      <Tabs tabs={[
        { key: 'co', label: 'Company', content: company },
        { key: 'ops', label: 'Rules & thresholds', content: ops },
        { key: 'num', label: 'Numbering', content: numbering },
        { key: 'notif', label: 'Notifications', content: notifications },
        { key: 'demo', label: 'Demo data', content: demo },
      ]} />
    </div>
  );
}
