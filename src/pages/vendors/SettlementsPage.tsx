import { useNavigate } from 'react-router-dom';
import { Banknote, Calculator, Check, Eye, PauseCircle, Scale, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { usePermissions } from '@/hooks/usePermissions';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { useDialogs } from '@/components/common/DialogsProvider';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/common/Notice';
import { generateSettlement, recordSettlementPayment } from '@/services/mock/workflows';
import { SETTLEMENT_STATUSES, type DB, type Settlement, type SettlementStatus } from '@/types';
import { settlementOutstanding, settlementPaid } from '@/utils/calculations';
import { fmtMonth, inr } from '@/utils/formatting';
import { currentMonth, lastMonths, monthRange, todayISO } from '@/utils/dates';
import { sumBy } from '@/utils/id';
import type { Tx } from '@/services/mock/Tx';

export function activeContractFor(db: DB, vendorId: string, month: string) {
  const { from, to } = monthRange(month);
  return db.vendorContracts.find((c) => c.vendorId === vendorId && c.status !== 'Rejected' && c.status !== 'Draft' && c.effectiveFrom <= to && c.effectiveTo >= from && !c.vehicleId);
}

export function setSettlementStatus(tx: Tx, s: Settlement, status: SettlementStatus, by: string, extra: Partial<Settlement> = {}) {
  tx.update('settlements', s.id, { status, ...extra, history: [...s.history, { date: new Date().toISOString(), action: `Status → ${status}`, by }] }, `Settlement ${status}`);
}

export function useSettlementActions() {
  const { db, run, actor } = useData();
  const { prompt } = useDialogs();
  const L = useLookups();
  const move = (s: Settlement, status: SettlementStatus, extra: Partial<Settlement> = {}) => { run((tx) => setSettlementStatus(tx, s, status, actor.name, extra)); toast.success(`Settlement ${s.settlementCode}: ${status}`); };
  const pay = async (s: Settlement) => {
    const out = settlementOutstanding(s);
    const r = await prompt({
      title: `Record payment – ${s.settlementCode}`, description: `Outstanding ${inr(out)}. A payment record is separate from the settlement statement.`,
      fields: [
        { name: 'amount', label: 'Amount (₹)', type: 'number', required: true, min: 1, max: out },
        { name: 'date', label: 'Payment date', type: 'date', required: true },
        { name: 'mode', label: 'Mode', type: 'select', required: true, options: db.settings.paymentModes },
        { name: 'accountId', label: 'Paid from', type: 'select', required: true, options: L.options.accounts },
      ], defaults: { amount: out, date: todayISO(), mode: 'NEFT', accountId: db.bankAccounts[0]?.id }, submitLabel: 'Record payment',
    });
    if (!r) return;
    run((tx) => recordSettlementPayment(tx, s.id, { amount: Number(r.amount), date: String(r.date), mode: String(r.mode), accountId: String(r.accountId) }));
    toast.success('Payment recorded and bank transaction posted');
  };
  return { move, pay };
}

export default function SettlementsPage() {
  const { db, run } = useData();
  const { role } = useScope();
  const { can } = usePermissions();
  const L = useLookups();
  const nav = useNavigate();
  const { prompt, confirm } = useDialogs();
  const { move, pay } = useSettlementActions();
  const isAdmin = role === 'superadmin';

  const generate = async () => {
    const months = lastMonths(6, currentMonth()).map((m) => ({ value: m, label: fmtMonth(m) }));
    const r = await prompt({
      title: 'Generate vendor settlement', description: 'Accepted, completed trips not yet settled × active contract, less APPROVED deductions only.',
      fields: [{ name: 'vendorId', label: 'Vendor', type: 'select', required: true, options: L.options.activeVendors }, { name: 'month', label: 'Settlement month', type: 'select', required: true, options: months }],
      defaults: { month: months[months.length - 2]?.value }, submitLabel: 'Generate',
    });
    if (!r) return;
    const contract = activeContractFor(db, String(r.vendorId), String(r.month));
    if (!contract) { toast.error('No active vendor contract covers that month.'); return; }
    try {
      let id = '';
      run((tx) => { id = generateSettlement(tx, String(r.vendorId), contract.id, String(r.month)).id; });
      toast.success('Settlement draft generated');
      nav(`/settlements/${id}`);
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <EntityPage
      collection="settlements"
      module="settlements"
      title={isAdmin ? 'Vendor Settlements' : 'My Settlements'}
      singular="Settlement"
      icon={<Scale />}
      description="Monthly vendor statements: trips assigned / accepted / rejected, contract commission, approved adjustments and payments."
      headerActions={isAdmin && can('settlements', 'create') && <Button onClick={generate}><Calculator /> Generate settlement</Button>}
      beforeTable={<Notice className="mb-4">Settlement status (statement) and payment status are tracked separately: a settlement can be Approved but Awaiting Customer Payment, Partially Paid, or On Hold.</Notice>}
      onRowClick={(s) => nav(`/settlements/${s.id}`)}
      initialSort={{ key: 'month', desc: true }}
      columns={[
        { key: 'settlementCode', header: 'Settlement' },
        { key: 'vendor', header: 'Vendor', value: (s) => L.vendorName(s.vendorId) },
        { key: 'month', header: 'Month', cell: (s) => fmtMonth(s.month) },
        { key: 'trips', header: 'Assigned / Accepted / Rejected', value: (s) => `${s.assignedTrips} / ${s.acceptedTrips} / ${s.rejectedTrips}` },
        { key: 'gross', header: 'Gross', align: 'right', cell: (s) => inr(s.gross) },
        { key: 'adj', header: 'Adjustments', align: 'right', value: (s) => sumBy(s.adjustments, (a) => a.amount), cell: (s) => inr(sumBy(s.adjustments, (a) => a.amount)) },
        { key: 'net', header: 'Net payable', align: 'right', cell: (s) => <b>{inr(s.net)}</b> },
        { key: 'paid', header: 'Paid', align: 'right', value: (s) => settlementPaid(s), cell: (s) => inr(settlementPaid(s)) },
        { key: 'financeVerified', header: 'Finance', cell: (s) => (s.financeVerified ? <StatusBadge status="Verified" /> : <StatusBadge status="Pending" />) },
        { key: 'status', header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
      ]}
      filters={[fieldFilter('status', 'Status', SETTLEMENT_STATUSES), ...(isAdmin ? [fieldFilter('vendorId', 'Vendor', L.options.vendors)] : [])]}
      stats={(rows) => [
        { label: 'Settlements', value: rows.length, icon: <Scale /> },
        { label: 'Net payable', value: inr(sumBy(rows, (s) => s.net)) },
        { label: 'Paid', value: inr(sumBy(rows, settlementPaid)), tone: 'sky' },
        { label: 'Outstanding', value: inr(sumBy(rows, settlementOutstanding)), tone: 'amber' },
        { label: 'Awaiting approval', value: rows.filter((s) => s.status === 'Settlement Draft' || s.status === 'Under Review').length, tone: 'violet' },
      ]}
      actions={[
        { label: 'Open statement', icon: <Eye />, onClick: (s) => nav(`/settlements/${s.id}`) },
        { label: 'Submit for review', icon: <Check />, permission: 'edit', show: (s) => s.status === 'Settlement Draft', onClick: (s) => move(s, 'Under Review') },
        { label: 'Approve', icon: <Check />, permission: 'approve', show: (s) => s.status === 'Under Review', onClick: (s) => move(s, 'Approved') },
        { label: 'Finance verify → Ready for payment', icon: <ShieldCheck />, permission: 'approve', show: (s) => s.status === 'Approved' || s.status === 'Awaiting Customer Payment', onClick: (s) => move(s, 'Ready for Payment', { financeVerified: true }) },
        { label: 'Mark awaiting customer payment', icon: <PauseCircle />, permission: 'edit', show: (s) => s.status === 'Approved', onClick: (s) => move(s, 'Awaiting Customer Payment') },
        { label: 'Put on hold', icon: <PauseCircle />, permission: 'edit', danger: true, show: (s) => !['Paid', 'On Hold'].includes(s.status), onClick: (s) => move(s, 'On Hold') },
        { label: 'Release hold', icon: <Check />, permission: 'edit', show: (s) => s.status === 'On Hold', onClick: (s) => move(s, s.financeVerified ? 'Ready for Payment' : 'Under Review') },
        {
          label: 'Discard draft', icon: <Trash2 />, permission: 'delete', danger: true, show: (s) => s.status === 'Settlement Draft', onClick: async (s) => {
            if (!(await confirm({ title: `Discard ${s.settlementCode}?`, description: 'Trips and deductions are released so the settlement can be regenerated.', danger: true, confirmLabel: 'Discard' }))) return;
            run((tx) => { releaseSettlementTrips(tx, s); tx.remove('settlements', s.id, 'Discarded settlement draft'); });
            toast.success('Draft discarded');
          },
        },
        { label: 'Record payment', icon: <Banknote />, permission: 'approve', show: (s) => (s.status === 'Ready for Payment' || s.status === 'Partially Paid') && settlementOutstanding(s) > 0, onClick: pay },
      ]}
      allowDelete={() => false}
      rows={isAdmin ? db.settlements : undefined}
    />
  );
}

export const releaseSettlementTrips = (tx: Tx, s: Settlement) => {
  for (const id of s.tripIds) tx.update('trips', id, { settlementId: null }, false);
  for (const a of s.adjustments) if (a.sourceId) tx.update('incidents', a.sourceId, { recoveryStatus: 'Pending', recoveredIn: undefined }, false);
};
