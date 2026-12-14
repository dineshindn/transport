import { Link } from 'react-router-dom';
import { Banknote, Check, Paperclip, Plus, Receipt, X } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { useDialogs } from '@/components/common/DialogsProvider';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { DonutChartBox, ChartCard } from '@/components/charts/Charts';
import { Button } from '@/components/ui/button';
import { notify, postBankTxn } from '@/services/mock/workflows';
import { EXPENSE_TYPES, DRIVER_EXPENSE_CATEGORIES, type Expense } from '@/types';
import { fmtDate, inr } from '@/utils/formatting';
import { todayISO } from '@/utils/dates';
import { groupBy, sumBy } from '@/utils/id';
import { useExpenseClaim } from './expenseClaim';

export default function ExpensesPage() {
  const { db, run } = useData();
  const { role, scope } = useScope();
  const L = useLookups();
  const { prompt } = useDialogs();
  const claim = useExpenseClaim();
  const isAdmin = role === 'superadmin';
  const rows = isAdmin ? db.expenses : scope('expenses', db.expenses);
  const vehicles = isAdmin ? db.vehicles : scope('vehicles', db.vehicles);
  const limit = db.settings.approvalThresholds.expenseAutoLimit;
  const byCat = Object.entries(groupBy(rows.filter((e) => e.status === 'Approved'), (e) => e.category)).map(([name, l]) => ({ name, value: sumBy(l, (e) => e.amount) }));
  const categories = [...new Set([...EXPENSE_TYPES, ...DRIVER_EXPENSE_CATEGORIES, ...db.expenseCategories.map((c) => c.name)])];
  const cashAcc = db.bankAccounts.find((a) => a.accountType === 'Cash')?.id ?? db.bankAccounts[0].id;
  const claimant = (e: Expense) => (e.driverId ? L.driverName(e.driverId) : e.submittedBy === 'Vendor' && e.vendorId ? L.vendorName(e.vendorId) : 'Company');

  const decide = async (e: Expense, ok: boolean) => {
    let reason = '';
    if (!ok) {
      const v = await prompt({ title: `Reject ${e.expenseCode}`, submitLabel: 'Reject', fields: [{ name: 'reason', label: 'Reason (shown to the claimant)', type: 'textarea', required: true }] });
      if (!v) return;
      reason = String(v.reason);
    }
    run((tx) => {
      tx.update('expenses', e.id, ok ? { status: 'Approved' } : { status: 'Rejected', rejectionReason: reason, reimbursementStatus: e.reimbursable ? 'Not applicable' : e.reimbursementStatus }, ok ? 'Expense approved' : 'Expense rejected');
      // company-paid (card / FASTag / cash book) expenses hit the books on approval; out-of-pocket claims on reimbursement; vendor-borne ones never
      if (ok && !e.reimbursable && e.submittedBy !== 'Vendor' && !(e.vendorId && !e.driverId)) {
        postBankTxn(tx, { date: e.date, accountId: e.paymentMode === 'Cash' ? cashAcc : db.bankAccounts[0].id, direction: 'Debit', type: 'Expense', category: e.category, reference: e.expenseCode, amount: e.amount, paymentMode: e.paymentMode, partyType: 'Other', partyId: null, description: `${e.category} – ${L.vehicleReg(e.vehicleId)} ${e.description}` });
      }
      if (e.driverId || e.submittedBy === 'Vendor') notify(tx, { title: ok ? 'Expense claim approved' : 'Expense claim rejected', message: `${e.expenseCode}: ${e.category} ${inr(e.amount)}${ok ? (e.reimbursable ? ' – reimbursement will follow' : '') : ` – ${reason}`}`, type: ok ? 'success' : 'danger', link: '/expenses', audience: e.driverId ? ['driver'] : ['vendor'], driverId: e.driverId ?? undefined, vendorId: e.driverId ? undefined : e.vendorId });
    });
    toast.success(ok ? 'Expense approved' : 'Expense rejected');
  };

  const reimburse = async (e: Expense) => {
    const v = await prompt({
      title: `Reimburse ${e.expenseCode}`, description: `${claimant(e)} · ${e.category} · ${inr(e.amount)}`, submitLabel: 'Record reimbursement',
      defaults: { date: todayISO(), accountId: db.bankAccounts[0].id, mode: 'UPI' },
      fields: [
        { name: 'accountId', label: 'Pay from', type: 'select', required: true, options: db.bankAccounts.map((a) => ({ value: a.id, label: `${a.bankName} · ${a.accountName}` })) },
        { name: 'mode', label: 'Mode', type: 'select', required: true, options: db.settings.paymentModes },
        { name: 'date', label: 'Date', type: 'date', required: true },
      ],
    });
    if (!v) return;
    run((tx) => {
      const txn = postBankTxn(tx, { date: String(v.date), accountId: String(v.accountId), direction: 'Debit', type: 'Reimbursement', category: e.category, reference: e.expenseCode, amount: e.amount, paymentMode: String(v.mode), partyType: e.driverId ? 'Driver' : 'Other', partyId: e.driverId ?? null, description: `Reimbursement ${e.expenseCode} – ${claimant(e)}` });
      tx.update('expenses', e.id, { reimbursementStatus: 'Paid', reimbursedOn: String(v.date), bankTxnId: txn.id }, 'Expense reimbursed');
      if (e.driverId) notify(tx, { title: 'Reimbursement paid', message: `${e.expenseCode}: ${inr(e.amount)} credited (${v.mode})`, type: 'success', link: '/payments', audience: ['driver'], driverId: e.driverId });
    });
    toast.success('Reimbursement recorded');
  };

  return (
    <EntityPage
      collection="expenses"
      module="expenses"
      title={role === 'driver' ? 'My Expenses' : role === 'vendor' ? 'Expenses' : 'Expenses & Claims'}
      singular="Expense"
      icon={<Receipt />}
      description={isAdmin
        ? `Vehicle expenses and claims from drivers & vendors. Company expenses up to ${inr(limit)} are auto-approved; out-of-pocket claims are reimbursed after approval.`
        : role === 'driver' ? 'Submit tolls, parking, fuel top-ups and other trip expenses with a receipt. Approved out-of-pocket claims are reimbursed to your bank account.'
          : 'Expenses for your vehicles and drivers. Submit claims to Karunadu for review.'}
      rows={rows}
      code={{ field: 'expenseCode', key: 'expense', pad: 4 }}
      allowCreate={isAdmin}
      headerActions={!isAdmin && <Button onClick={() => claim()}><Plus /> New expense claim</Button>}
      defaults={{ status: 'Pending', date: todayISO(), vendorId: null, submittedBy: 'Company', reimbursementStatus: 'Not applicable', reimbursable: false }}
      beforeTable={byCat.length ? <div className="mb-4"><ChartCard title="Approved expenses by category" height={200}><DonutChartBox data={byCat} currency /></ChartCard></div> : undefined}
      fields={() => [
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'vehicleId', label: 'Vehicle', type: 'select', options: [{ value: '', label: 'General (no vehicle)' }, ...vehicles.map((v) => ({ value: v.id, label: v.regNumber }))] },
        { name: 'category', label: 'Expense type', type: 'select', required: true, options: categories },
        { name: 'amount', label: 'Amount (₹)', type: 'number', required: true, min: 1 },
        { name: 'paymentMode', label: 'Payment mode', type: 'select', required: true, options: db.settings.paymentModes },
        { name: 'reference', label: 'Reference / receipt no.' },
        { name: 'description', label: 'Description', type: 'textarea', required: true, span: 2 },
        { name: 'receipt', label: 'Receipt', type: 'file' },
      ]}
      toForm={(e) => ({ ...e, vehicleId: e.vehicleId ?? '' })}
      fromForm={(v) => { const veh = v.vehicleId ? L.vehicles[String(v.vehicleId)] : undefined; return { date: String(v.date), vehicleId: veh?.id ?? null, vendorId: veh?.vendorId ?? null, category: String(v.category), amount: Number(v.amount), paymentMode: String(v.paymentMode), reference: String(v.reference ?? ''), description: String(v.description), receipt: v.receipt as Expense['receipt'] }; }}
      afterSave={(tx, rec, isNew) => {
        if (isNew && isAdmin && !rec.vendorId && rec.amount <= limit) {
          tx.update('expenses', rec.id, { status: 'Approved' }, 'Auto-approved (within limit)');
          postBankTxn(tx, { date: rec.date, accountId: rec.paymentMode === 'Cash' ? cashAcc : db.bankAccounts[0].id, direction: 'Debit', type: 'Expense', category: rec.category, reference: rec.expenseCode, amount: rec.amount, paymentMode: rec.paymentMode, partyType: 'Other', partyId: null, description: rec.description });
        }
      }}
      allowEdit={(e) => isAdmin && e.status === 'Pending'}
      allowDelete={(e) => e.status === 'Pending' || (isAdmin && e.status === 'Rejected')}
      initialSort={{ key: 'date', desc: true }}
      dateFilter={{ value: (e) => e.date }}
      columns={[
        { key: 'expenseCode', header: 'Expense', cell: (e) => <div><p className="font-medium">{e.expenseCode}</p>{e.tripId && <Link to={`/trips/${e.tripId}`} className="text-xs text-brand-700 hover:underline">{db.trips.find((t) => t.id === e.tripId)?.tripCode}</Link>}</div> },
        { key: 'date', header: 'Date', cell: (e) => fmtDate(e.date) },
        ...(role !== 'driver' ? [{ key: 'claimant', header: 'Claimed by', value: claimant }] : []),
        { key: 'vehicle', header: 'Vehicle', value: (e) => L.vehicleReg(e.vehicleId) },
        { key: 'category', header: 'Type' },
        { key: 'description', header: 'Description', className: 'max-w-xs truncate', cell: (e) => <span title={e.rejectionReason ? `Rejected: ${e.rejectionReason}` : e.description}>{e.description}{e.rejectionReason && <span className="block text-xs text-red-600">Rejected: {e.rejectionReason}</span>}</span> },
        { key: 'amount', header: 'Amount', align: 'right', cell: (e) => <b>{inr(e.amount)}</b> },
        { key: 'paymentMode', header: 'Paid by' },
        { key: 'receipt', header: 'Receipt', value: (e) => (e.receipt ? e.receipt.name : ''), cell: (e) => (e.receipt?.dataUrl ? <a href={e.receipt.dataUrl} download={e.receipt.name} className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline" onClick={(ev) => ev.stopPropagation()}><Paperclip className="h-3 w-3" />View</a> : '—') },
        { key: 'status', header: 'Status', cell: (e) => <StatusBadge status={e.status} /> },
        { key: 'reimbursementStatus', header: 'Reimbursement', value: (e) => e.reimbursementStatus ?? 'Not applicable', cell: (e) => (e.reimbursable ? <div><StatusBadge status={e.reimbursementStatus === 'Paid' ? 'Reimbursed' : e.status === 'Rejected' ? 'Not applicable' : 'Pending'} />{e.reimbursedOn && <p className="text-xs text-gray-500">{fmtDate(e.reimbursedOn)}</p>}</div> : <span className="text-xs text-gray-400">—</span>) },
      ]}
      filters={[
        fieldFilter('category', 'Type', categories), fieldFilter('status', 'Status', ['Pending', 'Approved', 'Rejected']),
        ...(isAdmin ? [fieldFilter('submittedBy', 'Source', ['Company', 'Driver', 'Vendor'], (e: Expense) => e.submittedBy ?? 'Company')] : []),
        fieldFilter('vehicleId', 'Vehicle', vehicles.map((v) => ({ value: v.id, label: v.regNumber }))),
      ]}
      stats={(r) => [
        { label: 'Expenses', value: r.length, icon: <Receipt /> },
        { label: 'Approved', value: inr(sumBy(r.filter((e) => e.status === 'Approved'), (e) => e.amount)) },
        { label: 'Pending approval', value: `${r.filter((e) => e.status === 'Pending').length} · ${inr(sumBy(r.filter((e) => e.status === 'Pending'), (e) => e.amount))}`, tone: 'amber' },
        { label: 'To reimburse', value: inr(sumBy(r.filter((e) => e.reimbursable && e.status === 'Approved' && e.reimbursementStatus !== 'Paid'), (e) => e.amount)), tone: 'violet' },
        { label: 'Rejected', value: r.filter((e) => e.status === 'Rejected').length, tone: 'red' },
      ]}
      actions={[
        { label: 'Approve', icon: <Check />, permission: 'approve', show: (e) => isAdmin && e.status === 'Pending', onClick: (e) => decide(e, true) },
        { label: 'Reject', icon: <X />, permission: 'reject', danger: true, show: (e) => isAdmin && e.status === 'Pending', onClick: (e) => decide(e, false) },
        { label: 'Reimburse', icon: <Banknote />, permission: 'approve', show: (e) => isAdmin && e.status === 'Approved' && !!e.reimbursable && e.reimbursementStatus !== 'Paid', onClick: reimburse },
      ]}
    />
  );
}
