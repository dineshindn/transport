import { Check, Gift, X } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { Notice } from '@/components/common/Notice';
import { isPayrollLocked } from '@/services/mock/payroll';
import { INCENTIVE_TYPES, type Incentive } from '@/types';
import { fmtDate, fmtMonth, inr } from '@/utils/formatting';
import { currentMonth } from '@/utils/dates';
import { sumBy } from '@/utils/id';

export default function IncentivesPage() {
  const { db, run } = useData();
  const { role, scope } = useScope();
  const L = useLookups();
  const isAdmin = role === 'superadmin';

  const amountOf = (basis: string, rate: number, units: number) => (basis === 'Fixed' ? rate : basis === 'Per Unit' ? rate * units : Math.round((rate / 100) * units));

  return (
    <EntityPage
      collection="incentives"
      module="incentives"
      title={role === 'driver' ? 'My Incentives' : 'Driver Commission & Incentives'}
      singular="Incentive"
      icon={<Gift />}
      description="Per-trip, daily, attendance, monthly performance, night duty, long-distance and special-assignment incentives. Approved incentives are paid through payroll."
      beforeTable={<Notice className="mb-4">Basis: <b>Fixed</b> = rate; <b>Per Unit</b> = rate × units (trips, nights, km…); <b>Percentage</b> = rate% of units (₹ base). Approved incentives for an open payroll month are added once, then marked Paid when payroll is finalized.</Notice>}
      rows={isAdmin ? db.incentives : scope('incentives', db.incentives)}
      defaults={{ status: 'Pending', period: currentMonth() }}
      allowCreate={isAdmin}
      fields={() => [
        { name: 'driverId', label: 'Driver', type: 'select', required: true, options: db.drivers.filter((d) => !d.vendorId).map((d) => ({ value: d.id, label: d.name })), help: 'Company payroll drivers' },
        { name: 'name', label: 'Incentive name', required: true },
        { name: 'type', label: 'Type', type: 'select', required: true, options: INCENTIVE_TYPES },
        { name: 'period', label: 'Payroll month', type: 'month', required: true },
        { name: 'basis', label: 'Basis', type: 'select', required: true, options: ['Fixed', 'Per Unit', 'Percentage'] },
        { name: 'rate', label: 'Rate', type: 'number', required: true, min: 0 },
        { name: 'units', label: 'Units / base', type: 'number', min: 0, hidden: (v) => v.basis === 'Fixed' },
        { name: 'effectiveDate', label: 'Effective date', type: 'date', required: true },
      ]}
      toForm={(i) => ({ ...i })}
      fromForm={(v) => ({ driverId: String(v.driverId), name: String(v.name), type: String(v.type), period: String(v.period), basis: v.basis as Incentive['basis'], rate: Number(v.rate), units: Number(v.units) || 0, amount: amountOf(String(v.basis), Number(v.rate), Number(v.units) || 0), effectiveDate: String(v.effectiveDate) })}
      allowEdit={(i) => i.status === 'Pending'}
      allowDelete={(i) => i.status !== 'Paid'}
      initialSort={{ key: 'period', desc: true }}
      columns={[
        ...(role === 'driver' ? [] : [{ key: 'driver', header: 'Driver', value: (i: Incentive) => L.driverName(i.driverId) }]),
        { key: 'name', header: 'Incentive' },
        { key: 'type', header: 'Type' },
        { key: 'period', header: 'Month', cell: (i) => fmtMonth(i.period) },
        { key: 'calc', header: 'Calculation', value: (i) => (i.basis === 'Fixed' ? `Fixed ${inr(i.rate)}` : i.basis === 'Per Unit' ? `${inr(i.rate)} × ${i.units}` : `${i.rate}% of ${inr(i.units)}`) },
        { key: 'amount', header: 'Amount', align: 'right', cell: (i) => <b>{inr(i.amount)}</b> },
        { key: 'effectiveDate', header: 'Effective', cell: (i) => fmtDate(i.effectiveDate) },
        { key: 'status', header: 'Status', cell: (i) => <StatusBadge status={i.status} /> },
      ]}
      filters={[fieldFilter('type', 'Type', INCENTIVE_TYPES), fieldFilter('status', 'Status', ['Pending', 'Approved', 'Rejected', 'Paid']), ...(role === 'driver' ? [] : [fieldFilter('driverId', 'Driver', L.options.drivers)])]}
      stats={(rows) => [
        { label: 'Incentives', value: rows.length, icon: <Gift /> },
        { label: 'Pending approval', value: rows.filter((i) => i.status === 'Pending').length, tone: 'amber' },
        { label: 'Approved (unpaid)', value: inr(sumBy(rows.filter((i) => i.status === 'Approved'), (i) => i.amount)), tone: 'sky' },
        { label: 'Paid', value: inr(sumBy(rows.filter((i) => i.status === 'Paid'), (i) => i.amount)) },
      ]}
      actions={[
        {
          label: 'Approve', icon: <Check />, permission: 'approve', show: (i) => i.status === 'Pending', onClick: (i) => {
            if (isPayrollLocked(db, i.period)) { toast.error(`Payroll for ${fmtMonth(i.period)} is locked – change the month or use a payroll adjustment.`); return; }
            run((tx) => tx.update('incentives', i.id, { status: 'Approved' }, 'Incentive approved')); toast.success('Incentive approved');
          },
        },
        { label: 'Reject', icon: <X />, permission: 'reject', danger: true, show: (i) => i.status === 'Pending', onClick: (i) => { run((tx) => tx.update('incentives', i.id, { status: 'Rejected' }, 'Incentive rejected')); toast.success('Incentive rejected'); } },
      ]}
    />
  );
}
