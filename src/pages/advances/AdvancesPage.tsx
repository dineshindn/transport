import { Banknote, Check, HandCoins, Undo2, X } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { useDialogs } from '@/components/common/DialogsProvider';
import { DetailGrid } from '@/components/common/DetailGrid';
import { Progress } from '@/components/ui/misc';
import { approveAdvance, disburseAdvance, recordAdvanceRepayment } from '@/services/mock/workflows';
import { advanceBalance, advanceRecovered, recoverySchedule } from '@/utils/calculations';
import { fmtDate, fmtMonth, inr } from '@/utils/formatting';
import { currentMonth, shiftMonth, todayISO } from '@/utils/dates';
import { sumBy } from '@/utils/id';
import type { Advance } from '@/types';

const STATUSES: Advance['status'][] = ['Requested', 'Approved', 'Rejected', 'Disbursed', 'Repaying', 'Fully Repaid'];

export default function AdvancesPage() {
  const { db, run } = useData();
  const { role, driverId, scope } = useScope();
  const L = useLookups();
  const { prompt } = useDialogs();
  const isDriver = role === 'driver';
  const months = Array.from({ length: 4 }, (_, i) => shiftMonth(currentMonth(), i)).map((m) => ({ value: m, label: fmtMonth(m) }));

  const approve = async (a: Advance) => {
    const r = await prompt({
      title: `Approve ${a.advanceCode} – ${L.driverName(a.driverId)}`, description: `Requested ${inr(a.requestedAmount)}: ${a.reason}`,
      fields: [
        { name: 'approvedAmount', label: 'Approved amount (₹)', type: 'number', required: true, min: 1, max: a.requestedAmount },
        { name: 'recoveryStartMonth', label: 'Recovery starts', type: 'select', required: true, options: months },
        { name: 'recoveryPerMonth', label: 'Recovery per month (₹)', type: 'number', required: true, min: 1 },
      ],
      defaults: { approvedAmount: a.requestedAmount, recoveryStartMonth: months[1].value, recoveryPerMonth: Math.ceil(a.requestedAmount / 5 / 100) * 100 }, submitLabel: 'Approve',
    });
    if (!r) return;
    run((tx) => approveAdvance(tx, a.id, Number(r.approvedAmount), String(r.recoveryStartMonth), Number(r.recoveryPerMonth)));
    toast.success('Advance approved');
  };
  const reject = async (a: Advance) => {
    const r = await prompt({ title: `Reject ${a.advanceCode}`, fields: [{ name: 'reason', label: 'Reason', type: 'textarea', required: true }] });
    if (!r) return;
    run((tx) => tx.update('advances', a.id, { status: 'Rejected', reason: `${a.reason} · Rejected: ${r.reason}` }, 'Advance rejected'));
    toast.success('Advance rejected');
  };
  const disburse = async (a: Advance) => {
    const r = await prompt({ title: `Disburse ${inr(a.approvedAmount)}`, fields: [{ name: 'date', label: 'Date', type: 'date', required: true }, { name: 'accountId', label: 'From account', type: 'select', required: true, options: L.options.accounts }, { name: 'mode', label: 'Mode', type: 'select', required: true, options: db.settings.paymentModes }], defaults: { date: todayISO(), accountId: db.bankAccounts[0]?.id, mode: 'IMPS' } });
    if (!r) return;
    run((tx) => disburseAdvance(tx, a.id, String(r.date), String(r.accountId), String(r.mode)));
    toast.success('Advance disbursed – bank transaction posted');
  };
  const repay = async (a: Advance) => {
    const bal = advanceBalance(a);
    const r = await prompt({ title: `Record repayment – balance ${inr(bal)}`, fields: [{ name: 'amount', label: 'Amount (₹)', type: 'number', required: true, min: 1, max: bal }, { name: 'type', label: 'Type', type: 'select', required: true, options: ['Manual', 'Early Repayment'] }, { name: 'date', label: 'Date', type: 'date', required: true }, { name: 'accountId', label: 'Received into', type: 'select', required: true, options: L.options.accounts }], defaults: { amount: bal, type: 'Early Repayment', date: todayISO(), accountId: db.bankAccounts[2]?.id ?? db.bankAccounts[0]?.id } });
    if (!r) return;
    run((tx) => recordAdvanceRepayment(tx, a.id, Number(r.amount), String(r.date), r.type as 'Manual', String(r.accountId)));
    toast.success('Repayment recorded – future payroll recovery reduced');
  };

  return (
    <EntityPage
      collection="advances"
      module="advances"
      title={isDriver ? 'My Advances' : 'Driver Advance Management'}
      singular="Advance request"
      icon={<HandCoins />}
      description="Request → approval → disbursement → monthly payroll recovery, with early / partial repayment and statement."
      rows={role === 'superadmin' ? db.advances : scope('advances', db.advances)}
      code={{ field: 'advanceCode', key: 'advance', pad: 4 }}
      createLabel={isDriver ? 'Request advance' : 'New advance'}
      defaults={{ status: 'Requested', approvedAmount: 0, disbursementDate: '', recoveryStartMonth: '', recoveryPerMonth: 0, recoveries: [], requestDate: todayISO(), ...(isDriver ? { driverId } : {}) }}
      fields={() => [
        ...(isDriver ? [] : [{ name: 'driverId', label: 'Driver', type: 'select' as const, required: true, options: (role === 'vendor' ? scope('drivers', db.drivers) : db.drivers).map((d) => ({ value: d.id, label: d.name })) }]),
        { name: 'requestedAmount', label: 'Amount requested (₹)', type: 'number', required: true, min: 500, max: 100000 },
        { name: 'reason', label: 'Reason', type: 'textarea', required: true, span: 2 },
      ]}
      toForm={(a) => ({ ...a })}
      fromForm={(v) => ({ ...(isDriver ? { driverId } : { driverId: String(v.driverId) }), requestedAmount: Number(v.requestedAmount), reason: String(v.reason) })}
      allowEdit={(a) => a.status === 'Requested'}
      allowDelete={(a) => a.status === 'Requested' || a.status === 'Rejected'}
      afterSave={(tx, rec, isNew) => { if (isNew) tx.create('notifications', { at: new Date().toISOString(), title: 'Advance request', message: `${L.driverName(rec.driverId)} requested ${inr(rec.requestedAmount)}`, type: 'info', link: '/advances', audience: ['superadmin'] }, false); }}
      initialSort={{ key: 'requestDate', desc: true }}
      columns={[
        { key: 'advanceCode', header: 'Advance' },
        ...(isDriver ? [] : [{ key: 'driver', header: 'Driver', value: (a: Advance) => L.driverName(a.driverId) }]),
        { key: 'requestDate', header: 'Requested', cell: (a) => fmtDate(a.requestDate) },
        { key: 'requestedAmount', header: 'Requested', align: 'right', cell: (a) => inr(a.requestedAmount) },
        { key: 'approvedAmount', header: 'Approved', align: 'right', cell: (a) => (a.approvedAmount ? inr(a.approvedAmount) : '—') },
        { key: 'recoveryPerMonth', header: 'EMI', align: 'right', cell: (a) => (a.recoveryPerMonth ? `${inr(a.recoveryPerMonth)} from ${fmtMonth(a.recoveryStartMonth)}` : '—') },
        { key: 'recovered', header: 'Recovered', align: 'right', value: advanceRecovered, cell: (a) => inr(advanceRecovered(a)) },
        { key: 'balance', header: 'Balance', align: 'right', value: advanceBalance, cell: (a) => <div className="w-28 text-right"><b>{inr(advanceBalance(a))}</b>{a.approvedAmount > 0 && <Progress value={(advanceRecovered(a) / a.approvedAmount) * 100} />}</div> },
        { key: 'status', header: 'Status', cell: (a) => <StatusBadge status={a.status} /> },
      ]}
      filters={[fieldFilter('status', 'Status', STATUSES), ...(isDriver ? [] : [fieldFilter('driverId', 'Driver', L.options.drivers)])]}
      stats={(rows) => [
        { label: 'Advances', value: rows.length, icon: <HandCoins /> },
        { label: 'Pending approval', value: rows.filter((a) => a.status === 'Requested').length, tone: 'amber' },
        { label: 'Disbursed', value: inr(sumBy(rows.filter((a) => a.disbursementDate), (a) => a.approvedAmount)), tone: 'sky' },
        { label: 'Recovered', value: inr(sumBy(rows, advanceRecovered)) },
        { label: 'Outstanding', value: inr(sumBy(rows, advanceBalance)), tone: 'red' },
      ]}
      detail={(a) => (
        <div className="space-y-5">
          <DetailGrid cols={2} items={[
            { label: 'Driver', value: L.driverName(a.driverId) }, { label: 'Status', value: <StatusBadge status={a.status} /> }, { label: 'Reason', value: a.reason, span: true },
            { label: 'Requested', value: `${inr(a.requestedAmount)} on ${fmtDate(a.requestDate)}` }, { label: 'Approved', value: a.approvedAmount ? inr(a.approvedAmount) : '—' },
            { label: 'Disbursed on', value: fmtDate(a.disbursementDate) }, { label: 'Balance', value: inr(advanceBalance(a)) },
          ]} />
          <div>
            <h4 className="mb-2 text-sm font-semibold">Recovery schedule & statement</h4>
            <table className="w-full text-sm"><thead className="text-left text-xs uppercase text-gray-500"><tr><th className="py-1">Month</th><th>Type</th><th className="text-right">Amount</th><th className="text-right">Status</th></tr></thead>
              <tbody className="divide-y divide-gray-100">{recoverySchedule(a).map((r, i) => <tr key={i}><td className="py-1.5">{fmtMonth(r.month)}</td><td>{r.type ?? 'Payroll'}</td><td className="text-right">{inr(r.amount)}</td><td className="text-right"><StatusBadge status={r.status} /></td></tr>)}</tbody>
            </table>
            {!recoverySchedule(a).length && <p className="text-sm text-gray-500">No schedule yet.</p>}
          </div>
        </div>
      )}
      actions={[
        { label: 'Approve', icon: <Check />, permission: 'approve', show: (a) => a.status === 'Requested', onClick: approve },
        { label: 'Reject', icon: <X />, permission: 'reject', danger: true, show: (a) => a.status === 'Requested', onClick: reject },
        { label: 'Disburse', icon: <Banknote />, permission: 'approve', show: (a) => a.status === 'Approved', onClick: disburse },
        { label: 'Record repayment', icon: <Undo2 />, permission: 'edit', show: (a) => (a.status === 'Disbursed' || a.status === 'Repaying') && advanceBalance(a) > 0, onClick: repay },
      ]}
    />
  );
}
