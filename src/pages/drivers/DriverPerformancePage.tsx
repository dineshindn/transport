import { Award, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useLookups } from '@/hooks/useLookups';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { useDialogs } from '@/components/common/DialogsProvider';
import { Notice } from '@/components/common/Notice';
import { fmtDate, fmtMonth, inr } from '@/utils/formatting';
import { currentMonth } from '@/utils/dates';
import { sumBy } from '@/utils/id';
import type { DriverPerformance } from '@/types';

export default function DriverPerformancePage() {
  const { db, run } = useData();
  const L = useLookups();
  const { prompt } = useDialogs();

  const decide = async (r: DriverPerformance, approve: boolean) => {
    if (!approve) {
      const v = await prompt({ title: 'Reject performance entry', fields: [{ name: 'reason', label: 'Reason', type: 'textarea', required: true }], submitLabel: 'Reject' });
      if (!v) return;
      run((tx) => tx.update('driverPerformance', r.id, { status: 'Rejected', remarks: `${r.remarks ? `${r.remarks} · ` : ''}Rejected: ${v.reason}` }, 'Rejected'));
      toast.success('Entry rejected');
      return;
    }
    run((tx) => {
      tx.update('driverPerformance', r.id, { status: 'Approved' }, 'Approved');
      tx.update('drivers', r.driverId, { rating: r.rating }, false);
    });
    toast.success('Approved – bonus/penalty will flow into payroll for the month');
  };

  return (
    <EntityPage
      collection="driverPerformance"
      module="drivers"
      title="Driver Performance"
      singular="Performance entry"
      icon={<Award />}
      description="Monthly rating, performance bonus and penalties. Approved bonus/penalty amounts are picked up by payroll."
      beforeTable={<Notice className="mb-4">Overtime payment shown here is informational – overtime is paid from approved attendance hours to avoid double counting.</Notice>}
      defaults={{ status: 'Pending', salaryStatus: 'Pending', overtimeStatus: 'None', overtimePayment: 0 }}
      fields={() => [
        { name: 'driverId', label: 'Driver', type: 'select', required: true, options: L.options.drivers },
        { name: 'month', label: 'Month', type: 'month', required: true },
        { name: 'rating', label: 'Rating (1–5)', type: 'number', required: true, min: 1, max: 5, step: 0.1 },
        { name: 'overtimeStatus', label: 'Overtime status', type: 'select', options: ['None', 'Regular', 'High'] },
        { name: 'performanceBonus', label: 'Performance bonus (₹)', type: 'number', min: 0 },
        { name: 'penaltyAmount', label: 'Penalty (₹)', type: 'number', min: 0 },
        { name: 'penaltyReason', label: 'Penalty reason', hidden: (v) => !Number(v.penaltyAmount) },
        { name: 'penaltyDate', label: 'Penalty date', type: 'date', hidden: (v) => !Number(v.penaltyAmount) },
        { name: 'remarks', label: 'Remarks', type: 'textarea', span: 2 },
      ]}
      toForm={(r) => ({ ...r })}
      fromForm={(v) => ({
        driverId: String(v.driverId), month: String(v.month || currentMonth()), rating: Number(v.rating), overtimeStatus: v.overtimeStatus as DriverPerformance['overtimeStatus'],
        performanceBonus: Number(v.performanceBonus) || 0, penaltyAmount: Number(v.penaltyAmount) || 0, penaltyReason: String(v.penaltyReason ?? ''), penaltyDate: String(v.penaltyDate ?? ''), remarks: String(v.remarks ?? ''),
      })}
      allowEdit={(r) => r.status === 'Pending'}
      columns={[
        { key: 'driver', header: 'Driver', value: (r) => L.driverName(r.driverId) },
        { key: 'month', header: 'Month', cell: (r) => fmtMonth(r.month) },
        { key: 'rating', header: 'Rating', align: 'right', cell: (r) => `${r.rating} ★` },
        { key: 'overtimeStatus', header: 'Overtime' },
        { key: 'performanceBonus', header: 'Bonus', align: 'right', cell: (r) => inr(r.performanceBonus) },
        { key: 'penaltyAmount', header: 'Penalty', align: 'right', cell: (r) => (r.penaltyAmount ? <span className="text-red-600">{inr(r.penaltyAmount)}</span> : '—') },
        { key: 'penaltyReason', header: 'Penalty reason', cell: (r) => (r.penaltyReason ? `${r.penaltyReason} (${fmtDate(r.penaltyDate)})` : '—') },
        { key: 'salaryStatus', header: 'Salary', cell: (r) => <StatusBadge status={r.salaryStatus} /> },
        { key: 'status', header: 'Approval', cell: (r) => <StatusBadge status={r.status} /> },
      ]}
      filters={[fieldFilter('status', 'Approval', ['Pending', 'Approved', 'Rejected']), fieldFilter('driverId', 'Driver', L.options.drivers)]}
      stats={(rows) => [
        { label: 'Entries', value: rows.length, icon: <Award /> },
        { label: 'Pending approval', value: rows.filter((r) => r.status === 'Pending').length, tone: 'amber' },
        { label: 'Bonus approved', value: inr(sumBy(rows.filter((r) => r.status === 'Approved'), (r) => r.performanceBonus)) },
        { label: 'Penalties approved', value: inr(sumBy(rows.filter((r) => r.status === 'Approved'), (r) => r.penaltyAmount)), tone: 'red' },
        { label: 'Avg rating', value: rows.length ? (sumBy(rows, (r) => r.rating) / rows.length).toFixed(2) : '—', tone: 'violet' },
      ]}
      actions={[
        { label: 'Approve', icon: <Check />, permission: 'approve', show: (r) => r.status === 'Pending', onClick: (r) => decide(r, true) },
        { label: 'Reject', icon: <X />, permission: 'reject', danger: true, show: (r) => r.status === 'Pending', onClick: (r) => decide(r, false) },
      ]}
      rows={db.driverPerformance}
      initialSort={{ key: 'month', desc: true }}
    />
  );
}
