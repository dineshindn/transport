import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Check, CheckCheck, Landmark, Wallet, X } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useLookups } from '@/hooks/useLookups';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/common/PageHeader';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { DataTable, fieldFilter } from '@/components/tables/DataTable';
import { Tabs, Segmented } from '@/components/ui/tabs';
import { Select } from '@/components/ui/input';
import { Card, CardBody } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { BarChartBox, ChartCard } from '@/components/charts/Charts';
import { accountBalance, financeTotals, monthFinance } from '@/utils/calculations';
import { fmtDate, fmtMonth, inr, maskAccount } from '@/utils/formatting';
import { currentMonth, lastMonths } from '@/utils/dates';
import { TXN_TYPES, type BankAccount, type BankTxn } from '@/types';

export default function FinancePage() {
  const { db, run } = useData();
  const L = useLookups();
  const { can } = usePermissions();
  const totals = financeTotals(db);
  const [ledgerAcc, setLedgerAcc] = useState(db.bankAccounts[0]?.id ?? '');
  const [recon, setRecon] = useState<'all' | 'unreconciled' | 'reconciled'>('unreconciled');
  const trend = lastMonths(6, currentMonth()).map((m) => { const f = monthFinance(db, m); return { month: fmtMonth(m), Revenue: f.revenue, Expenses: f.expenses, Profit: f.profit }; });

  const ledger = useMemo(() => {
    const acc = db.bankAccounts.find((a) => a.id === ledgerAcc);
    if (!acc) return [];
    const rows = db.bankTxns.filter((t) => t.accountId === acc.id && t.approvalStatus === 'Approved').sort((a, b) => a.date.localeCompare(b.date) || a.txnCode.localeCompare(b.txnCode));
    let bal = acc.openingBalance;
    return rows.map((t) => { bal += t.direction === 'Credit' ? t.amount : -t.amount; return { ...t, balance: bal }; }).reverse();
  }, [db.bankAccounts, db.bankTxns, ledgerAcc]);

  const decide = (t: BankTxn, ok: boolean) => { run((tx) => tx.update('bankTxns', t.id, { approvalStatus: ok ? 'Approved' : 'Rejected' }, ok ? 'Voucher approved' : 'Voucher rejected')); toast.success(ok ? 'Voucher approved – balance updated' : 'Voucher rejected'); };
  const toggleRecon = (t: BankTxn) => run((tx) => tx.update('bankTxns', t.id, { reconciled: !t.reconciled }, t.reconciled ? 'Marked unreconciled' : 'Marked reconciled'));

  const accounts = (
    <EntityPage
      collection="bankAccounts"
      module="finance"
      title="Bank & cash accounts"
      singular="Account"
      hideHeader
      defaults={{ status: 'Active', openingBalance: 0 }}
      fields={() => [
        { name: 'bankName', label: 'Bank / cash book', required: true },
        { name: 'accountName', label: 'Account name', required: true },
        { name: 'accountNumber', label: 'Account number' },
        { name: 'ifsc', label: 'IFSC' },
        { name: 'accountType', label: 'Type', type: 'select', required: true, options: ['Current', 'Savings', 'Cash', 'Overdraft'] },
        { name: 'openingBalance', label: 'Opening balance (₹)', type: 'number', required: true },
        { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] },
      ]}
      toForm={(a) => ({ ...a })}
      fromForm={(v) => ({ bankName: String(v.bankName), accountName: String(v.accountName), accountNumber: String(v.accountNumber ?? ''), ifsc: String(v.ifsc ?? ''), accountType: v.accountType as BankAccount['accountType'], openingBalance: Number(v.openingBalance) || 0, status: v.status as BankAccount['status'] })}
      columns={[
        { key: 'bankName', header: 'Bank', cell: (a) => <div><p className="font-medium">{a.bankName}</p><p className="text-xs text-gray-500">{a.accountName}</p></div> },
        { key: 'accountNumber', header: 'Account', cell: (a) => maskAccount(a.accountNumber) },
        { key: 'ifsc', header: 'IFSC' },
        { key: 'accountType', header: 'Type' },
        { key: 'openingBalance', header: 'Opening', align: 'right', cell: (a) => inr(a.openingBalance) },
        { key: 'balance', header: 'Current balance', align: 'right', value: (a) => accountBalance(a, db.bankTxns), cell: (a) => <b>{inr(accountBalance(a, db.bankTxns))}</b> },
        { key: 'status', header: 'Status', cell: (a) => <StatusBadge status={a.status} /> },
      ]}
      deleteGuard={(a, d) => (d.bankTxns.some((t) => t.accountId === a.id) ? 'Account has transactions.' : null)}
    />
  );

  const transactions = (
    <EntityPage
      collection="bankTxns"
      module="finance"
      title="Transactions & vouchers"
      singular="Voucher"
      hideHeader
      code={{ field: 'txnCode', key: 'txn', pad: 5 }}
      defaults={{ approvalStatus: 'Pending', reconciled: false, partyType: null, partyId: null }}
      fields={() => [
        { name: 'voucherType', label: 'Voucher type', type: 'select', required: true, options: ['Payment', 'Receipt', 'Contra', 'Journal'] },
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'accountId', label: 'Account', type: 'select', required: true, options: L.options.accounts },
        { name: 'direction', label: 'Direction', type: 'select', required: true, options: [{ value: 'Credit', label: 'Credit (money in)' }, { value: 'Debit', label: 'Debit (money out)' }] },
        { name: 'type', label: 'Transaction type', type: 'select', required: true, options: TXN_TYPES },
        { name: 'category', label: 'Category', required: true },
        { name: 'amount', label: 'Amount (₹)', type: 'number', required: true, min: 1 },
        { name: 'paymentMode', label: 'Payment mode', type: 'select', required: true, options: db.settings.paymentModes },
        { name: 'reference', label: 'Reference' },
        { name: 'description', label: 'Narration', type: 'textarea', span: 2 },
      ]}
      toForm={(t) => ({ ...t })}
      fromForm={(v) => ({ voucherType: v.voucherType as BankTxn['voucherType'], date: String(v.date), accountId: String(v.accountId), direction: v.direction as BankTxn['direction'], type: String(v.type), category: String(v.category), amount: Number(v.amount), paymentMode: String(v.paymentMode), reference: String(v.reference ?? ''), description: String(v.description ?? '') })}
      allowEdit={(t) => t.approvalStatus === 'Pending'}
      allowDelete={(t) => t.approvalStatus !== 'Approved'}
      initialSort={{ key: 'date', desc: true }}
      dateFilter={{ value: (t) => t.date }}
      columns={[
        { key: 'txnCode', header: 'Txn' },
        { key: 'date', header: 'Date', cell: (t) => fmtDate(t.date) },
        { key: 'voucherType', header: 'Voucher' },
        { key: 'account', header: 'Account', value: (t) => L.accounts[t.accountId]?.bankName },
        { key: 'type', header: 'Type' },
        { key: 'description', header: 'Narration', className: 'max-w-xs truncate' },
        { key: 'amount', header: 'Amount', align: 'right', cell: (t) => <span className={t.direction === 'Credit' ? 'text-brand-700' : 'text-red-600'}>{t.direction === 'Credit' ? '+' : '−'}{inr(t.amount)}</span> },
        { key: 'paymentMode', header: 'Mode' },
        { key: 'approvalStatus', header: 'Approval', cell: (t) => <StatusBadge status={t.approvalStatus} /> },
      ]}
      filters={[fieldFilter('type', 'Type', TXN_TYPES), fieldFilter('accountId', 'Account', L.options.accounts), fieldFilter('direction', 'Direction', ['Credit', 'Debit']), fieldFilter('approvalStatus', 'Approval', ['Pending', 'Approved', 'Rejected'])]}
      actions={[
        { label: 'Approve', icon: <Check />, permission: 'approve', show: (t) => t.approvalStatus === 'Pending', onClick: (t) => decide(t, true) },
        { label: 'Reject', icon: <X />, permission: 'reject', danger: true, show: (t) => t.approvalStatus === 'Pending', onClick: (t) => decide(t, false) },
      ]}
      rows={db.bankTxns}
    />
  );

  const reconRows = db.bankTxns.filter((t) => t.approvalStatus === 'Approved' && (recon === 'all' || (recon === 'reconciled') === t.reconciled));

  return (
    <div>
      <PageHeader title="Bank & Finance" description="Accounts, vouchers, bank and cash ledgers, reconciliation and monthly profitability." icon={<Landmark />} />
      <StatGrid cols={5}>
        <StatCard label="Bank balance" value={inr(totals.bankBalance)} icon={<Landmark />} />
        <StatCard label="Cash in hand" value={inr(totals.cashBalance)} icon={<Wallet />} tone="sky" />
        <StatCard label="Receivables" value={inr(totals.receivables)} icon={<ArrowDownLeft />} tone="violet" to="/invoices" />
        <StatCard label="Vendor payables" value={inr(totals.vendorPayables)} icon={<ArrowUpRight />} tone="amber" to="/settlements" />
        <StatCard label="Advances outstanding" value={inr(totals.advancesOutstanding)} tone="red" to="/advances" />
      </StatGrid>
      <Tabs tabs={[
        { key: 'sum', label: 'Overview', content: <ChartCard title="Revenue vs expenses (6 months)" description="Expenses include fuel, maintenance, approved expenses, payroll cost and vendor settlements"><BarChartBox data={trend} x="month" currency series={[{ key: 'Revenue', label: 'Revenue' }, { key: 'Expenses', label: 'Expenses' }, { key: 'Profit', label: 'Profit' }]} /></ChartCard> },
        { key: 'acc', label: 'Accounts', content: accounts },
        { key: 'txn', label: `Transactions (${db.bankTxns.filter((t) => t.approvalStatus === 'Pending').length} pending)`, content: transactions },
        {
          key: 'ledger', label: 'Bank / cash ledger', content: (
            <div className="space-y-3">
              <div className="flex items-center gap-2"><span className="text-sm text-gray-600">Account</span><Select className="w-72" value={ledgerAcc} onChange={(e) => setLedgerAcc(e.target.value)} options={L.options.accounts} /></div>
              <DataTable data={ledger} exportName="ledger" dateFilter={{ value: (t) => t.date }} pageSize={15} columns={[
                { key: 'date', header: 'Date', cell: (t) => fmtDate(t.date) }, { key: 'txnCode', header: 'Txn' }, { key: 'description', header: 'Particulars', className: 'max-w-sm truncate' },
                { key: 'credit', header: 'Credit', align: 'right', value: (t) => (t.direction === 'Credit' ? t.amount : 0), cell: (t) => (t.direction === 'Credit' ? inr(t.amount) : '') },
                { key: 'debit', header: 'Debit', align: 'right', value: (t) => (t.direction === 'Debit' ? t.amount : 0), cell: (t) => (t.direction === 'Debit' ? inr(t.amount) : '') },
                { key: 'balance', header: 'Balance', align: 'right', cell: (t) => <b>{inr(t.balance)}</b> },
              ]} />
            </div>
          ),
        },
        {
          key: 'recon', label: 'Reconciliation', content: (
            <Card><CardBody className="space-y-3">
              <div className="flex items-center justify-between">
                <Segmented value={recon} onChange={setRecon} options={[{ value: 'unreconciled', label: 'Unreconciled' }, { value: 'reconciled', label: 'Reconciled' }, { value: 'all', label: 'All' }]} />
                <Badge tone="amber">{db.bankTxns.filter((t) => t.approvalStatus === 'Approved' && !t.reconciled).length} unreconciled</Badge>
              </div>
              <DataTable data={reconRows} exportName="reconciliation" pageSize={15} columns={[
                { key: 'date', header: 'Date', cell: (t) => fmtDate(t.date) }, { key: 'txnCode', header: 'Txn' }, { key: 'account', header: 'Account', value: (t) => L.accounts[t.accountId]?.bankName },
                { key: 'reference', header: 'Reference' }, { key: 'amount', header: 'Amount', align: 'right', cell: (t) => `${t.direction === 'Credit' ? '+' : '−'}${inr(t.amount)}` },
                { key: 'reconciled', header: 'Status', cell: (t) => <StatusBadge status={t.reconciled ? 'Reconciled' : 'Pending'} /> },
              ]} rowActions={can('finance', 'edit') ? (t) => <button className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline" onClick={() => toggleRecon(t)}><CheckCheck className="h-3.5 w-3.5" />{t.reconciled ? 'Undo' : 'Match'}</button> : undefined} />
            </CardBody></Card>
          ),
        },
      ]} />
    </div>
  );
}
