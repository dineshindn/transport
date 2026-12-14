/**
 * Shared frontend business workflows. Each function operates on a Tx so that all related
 * collections (vehicles, stock, bank ledger, notifications, audit log) are updated consistently.
 */
import type { Tx } from './Tx';
import type { Role, StockTxn, StoredNotification } from '@/types';
import { daysBetween, shiftMonth, todayISO, monthRange } from '@/utils/dates';
import { advanceBalance, buildInvoiceLines, buildSettlement, invoiceStatusAfterPayment, invoiceTotals, settlementPaid } from '@/utils/calculations';
import { sumBy } from '@/utils/id';

export function notify(tx: Tx, n: Omit<StoredNotification, 'id' | 'createdAt' | 'updatedAt' | 'at'>) {
  tx.create('notifications', { ...n, at: new Date().toISOString() } as StoredNotification, false);
}

export function postBankTxn(tx: Tx, t: { date: string; accountId: string; direction: 'Credit' | 'Debit'; type: string; category: string; reference: string; amount: number; paymentMode: string; partyType: 'Vendor' | 'Driver' | 'Customer' | 'Employee' | 'Other' | null; partyId: string | null; description: string; approvalStatus?: 'Pending' | 'Approved' }) {
  return tx.create('bankTxns', {
    txnCode: tx.nextCode('txn', 5), approvalStatus: 'Approved', reconciled: false, voucherType: t.direction === 'Credit' ? 'Receipt' : 'Payment', ...t,
  });
}

// ---------------- Leave ----------------
export function approveLeave(tx: Tx, leaveId: string) {
  const lv = tx.get('leaves', leaveId);
  if (!lv) return;
  tx.update('leaves', leaveId, { status: 'Approved' }, 'Approved leave');
  for (const d of daysBetween(lv.from, lv.to)) {
    const existing = tx.list('attendance').find((a) => a.personId === lv.personId && a.date === d);
    const patch = { status: lv.paid ? 'Paid Leave' as const : 'Unpaid Leave' as const, leaveType: lv.leaveType, approvalStatus: 'Approved' as const, clockIn: '', clockOut: '', hours: 0, overtimeHours: 0, remarks: 'Approved leave' };
    if (existing) tx.update('attendance', existing.id, patch, false);
    else tx.create('attendance', { personType: lv.personType, personId: lv.personId, date: d, shift: 'General', ...patch }, false);
  }
  if (lv.personType === 'driver') notify(tx, { title: 'Leave approved', message: `${lv.leaveType} ${lv.from} – ${lv.to} approved`, type: 'success', link: '/leave', audience: ['driver'], driverId: lv.personId });
}

// ---------------- Advances ----------------
export function approveAdvance(tx: Tx, id: string, approvedAmount: number, recoveryStartMonth: string, recoveryPerMonth: number) {
  const a = tx.get('advances', id);
  if (!a) return;
  tx.update('advances', id, { status: 'Approved', approvedAmount, recoveryStartMonth, recoveryPerMonth }, 'Approved advance');
  notify(tx, { title: 'Advance approved', message: `${a.advanceCode} approved for ₹${approvedAmount.toLocaleString('en-IN')}`, type: 'success', link: '/advances', audience: ['driver'], driverId: a.driverId });
}

export function disburseAdvance(tx: Tx, id: string, date: string, accountId: string, mode: string) {
  const a = tx.get('advances', id);
  if (!a || a.status !== 'Approved') return;
  const t = postBankTxn(tx, { date, accountId, direction: 'Debit', type: 'Advance Disbursement', category: 'Salary Advance', reference: a.advanceCode, amount: a.approvedAmount, paymentMode: mode, partyType: 'Driver', partyId: a.driverId, description: `Advance ${a.advanceCode} disbursed` });
  tx.update('advances', id, { status: 'Disbursed', disbursementDate: date }, `Disbursed advance (${t.txnCode})`);
  notify(tx, { title: 'Payment completed', message: `Advance ${a.advanceCode} disbursed`, type: 'success', link: '/advances', audience: ['driver'], driverId: a.driverId });
}

export function recordAdvanceRepayment(tx: Tx, id: string, amount: number, date: string, type: 'Manual' | 'Early Repayment', accountId: string) {
  const a = tx.get('advances', id);
  if (!a) return;
  const bal = advanceBalance(a);
  const amt = Math.min(amount, bal);
  if (amt <= 0) return;
  const t = postBankTxn(tx, { date, accountId, direction: 'Credit', type: 'Advance Recovery', category: 'Salary Advance', reference: a.advanceCode, amount: amt, paymentMode: 'Cash', partyType: 'Driver', partyId: a.driverId, description: `${type} of ${a.advanceCode}` });
  const recoveries = [...a.recoveries, { month: date.slice(0, 7), amount: amt, type, date, reference: t.txnCode }];
  tx.update('advances', id, { recoveries, status: bal - amt <= 0 ? 'Fully Repaid' : 'Repaying' }, type);
}

// ---------------- Maintenance & inventory ----------------
export function postStock(tx: Tx, s: Omit<StockTxn, 'id' | 'createdAt' | 'updatedAt' | 'txnCode' | 'unitCost' | 'by'> & { unitCost?: number; by?: string }) {
  const item = tx.get('inventoryItems', s.itemId);
  if (!item) throw new Error('Item not found');
  if (item.availableStock + s.qty < 0) throw new Error(`Insufficient stock for ${item.name} (available ${item.availableStock})`);
  tx.update('inventoryItems', item.id, { availableStock: item.availableStock + s.qty }, false);
  return tx.create('stockTxns', { txnCode: tx.nextCode('stock', 5), unitCost: s.unitCost ?? item.unitCost, by: s.by ?? 'Store', ...s }, `Stock ${s.type}`);
}

export function refreshVehicleAvailability(tx: Tx, vehicleId: string) {
  const v = tx.get('vehicles', vehicleId);
  if (!v) return;
  const open = tx.list('maintenance').some((m) => m.vehicleId === vehicleId && ['In Progress', 'Waiting for Parts'].includes(m.status));
  if (open && v.status !== 'Under Maintenance') tx.update('vehicles', vehicleId, { status: 'Under Maintenance' }, 'Vehicle unavailable – maintenance');
  if (!open && v.status === 'Under Maintenance') tx.update('vehicles', vehicleId, { status: 'Available' }, 'Vehicle available after maintenance');
}

export function setMaintenanceStatus(tx: Tx, id: string, status: 'Approved' | 'Scheduled' | 'In Progress' | 'Waiting for Parts' | 'Rejected', extra: Record<string, unknown> = {}) {
  const job = tx.get('maintenance', id);
  if (!job) return;
  tx.update('maintenance', id, { status, ...(status === 'In Progress' && !job.startDate ? { startDate: todayISO() } : {}), ...extra }, `Maintenance ${status}`);
  refreshVehicleAvailability(tx, job.vehicleId);
}

export function completeMaintenance(tx: Tx, id: string, v: { actualCost: number; completionDate: string; nextServiceDate: string; nextServiceOdometer: number; accountId: string }) {
  const job = tx.get('maintenance', id);
  if (!job) return;
  tx.update('maintenance', id, { status: 'Completed', actualCost: v.actualCost, completionDate: v.completionDate, nextServiceDate: v.nextServiceDate, nextServiceOdometer: v.nextServiceOdometer }, 'Maintenance completed');
  if (v.actualCost > 0) postBankTxn(tx, { date: v.completionDate, accountId: v.accountId, direction: 'Debit', type: 'Expense', category: 'Maintenance', reference: job.requestCode, amount: v.actualCost, paymentMode: 'NEFT', partyType: 'Other', partyId: job.workshopId, description: `Workshop labour – ${job.type}` });
  refreshVehicleAvailability(tx, job.vehicleId);
}

export function issuePart(tx: Tx, jobId: string, itemId: string, qty: number, date: string) {
  const job = tx.get('maintenance', jobId);
  const item = tx.get('inventoryItems', itemId);
  if (!job || !item) return;
  const vehicle = tx.get('vehicles', job.vehicleId);
  postStock(tx, { date, itemId, type: 'Out', qty: -qty, reference: job.requestCode, maintenanceId: jobId, remarks: `Issued to ${vehicle?.regNumber ?? ''}` });
  tx.update('maintenance', jobId, { parts: [...job.parts, { itemId, qty, unitCost: item.unitCost, issuedOn: date }] }, `Issued ${qty} × ${item.name}`);
}

export function receivePurchaseOrder(tx: Tx, poId: string, date: string) {
  const po = tx.get('purchaseOrders', poId);
  if (!po || po.status !== 'Ordered') return;
  for (const l of po.lines) postStock(tx, { date, itemId: l.itemId, type: 'In', qty: l.qty, unitCost: l.unitCost, reference: `GRN against ${po.poNumber}`, poId });
  tx.update('purchaseOrders', poId, { status: 'Received' }, 'Goods received');
}

// ---------------- Billing ----------------
export function generateInvoice(tx: Tx, customerId: string, from: string, to: string) {
  const trips = tx.list('trips').filter((t) => t.customerId === customerId && t.date >= from && t.date <= to && t.status === 'Completed' && !t.invoiceId);
  if (!trips.length) throw new Error('No completed, un-invoiced trips for the selected customer and period.');
  const build = buildInvoiceLines(trips, tx.list('rateCards'));
  if (!build.lines.length) throw new Error('No applicable rate cards found for these trips.');
  const contract = tx.list('customerContracts').find((c) => c.customerId === customerId && c.status === 'Active');
  const customer = tx.get('customers', customerId)!;
  const taxRate = contract?.gstRate ?? 5;
  const tot = invoiceTotals(build.lines, taxRate);
  const invoiceDate = todayISO();
  const due = new Date(invoiceDate);
  due.setDate(due.getDate() + customer.paymentTermsDays);
  const inv = tx.create('invoices', {
    invoiceNumber: tx.nextCode('invoice'), customerId, contractId: contract?.id ?? null, periodFrom: from, periodTo: to, invoiceDate, dueDate: due.toISOString().slice(0, 10),
    lines: build.lines, subtotal: tot.subtotal, taxRate, tax: tot.tax, total: tot.total, status: 'Draft', payments: [], credits: [],
    notes: build.missingRate.length ? `${build.missingRate.length} trip(s) excluded – no rate card` : '',
  }, 'Generated invoice');
  for (const id of build.tripIds) tx.update('trips', id, { invoiceId: inv.id }, false);
  return { invoice: inv, missing: build.missingRate.length };
}

export function approveInvoice(tx: Tx, id: string) {
  const inv = tx.get('invoices', id);
  if (!inv) return;
  tx.update('invoices', id, { status: 'Approved' }, 'Approved invoice');
  for (const t of tx.list('trips').filter((x) => x.invoiceId === id)) tx.update('trips', t.id, { status: 'Invoiced' }, false);
}

export function cancelInvoice(tx: Tx, id: string) {
  tx.update('invoices', id, { status: 'Cancelled' }, 'Cancelled invoice');
  for (const t of tx.list('trips').filter((x) => x.invoiceId === id)) tx.update('trips', t.id, { invoiceId: null, status: 'Completed' }, false);
}

export function recordInvoicePayment(tx: Tx, id: string, p: { amount: number; date: string; mode: string; accountId: string; reference?: string }) {
  const inv = tx.get('invoices', id);
  if (!inv) return;
  const customer = tx.get('customers', inv.customerId);
  const t = postBankTxn(tx, { date: p.date, accountId: p.accountId, direction: 'Credit', type: 'Customer Collection', category: 'Trip Revenue', reference: inv.invoiceNumber, amount: p.amount, paymentMode: p.mode, partyType: 'Customer', partyId: inv.customerId, description: `Collection against ${inv.invoiceNumber} – ${customer?.companyName}` });
  const next = { ...inv, payments: [...inv.payments, { date: p.date, amount: p.amount, mode: p.mode, reference: p.reference || t.txnCode, bankTxnId: t.id }] };
  tx.update('invoices', id, { payments: next.payments, status: invoiceStatusAfterPayment(next) }, 'Recorded customer payment');
}

export function addCreditNote(tx: Tx, id: string, amount: number, reason: string, date: string) {
  const inv = tx.get('invoices', id);
  if (!inv) return;
  const next = { ...inv, credits: [...inv.credits, { date, amount, reason, number: tx.nextCode('creditNote') }] };
  tx.update('invoices', id, { credits: next.credits, status: invoiceStatusAfterPayment(next) }, 'Credit note issued');
}

// ---------------- Vendor settlement ----------------
export function generateSettlement(tx: Tx, vendorId: string, contractId: string, month: string) {
  const contract = tx.get('vendorContracts', contractId);
  if (!contract) throw new Error('Contract not found');
  if (tx.list('settlements').some((s) => s.vendorId === vendorId && s.month === month)) throw new Error('A settlement already exists for this vendor and month.');
  const { from, to } = monthRange(month);
  const vTrips = tx.list('trips').filter((t) => t.vendorId === vendorId && t.date >= from && t.date <= to);
  const incidents = tx.list('incidents').filter((i) => i.vendorId === vendorId && i.date <= to);
  const draft = buildSettlement(contract, vTrips, incidents);
  const s = tx.create('settlements', {
    settlementCode: tx.nextCode('settlement'), vendorId, contractId, month, periodFrom: from, periodTo: to,
    assignedTrips: draft.assignedTrips, acceptedTrips: draft.acceptedTrips, rejectedTrips: draft.rejectedTrips, tripIds: draft.tripIds,
    gross: draft.gross, calcNote: draft.calcNote, adjustments: draft.adjustments, net: draft.net, status: 'Settlement Draft', financeVerified: false,
    payments: [], history: [{ date: new Date().toISOString(), action: 'Settlement generated', by: 'Finance' }],
  }, 'Generated settlement');
  for (const id of draft.tripIds) tx.update('trips', id, { settlementId: s.id }, false);
  for (const a of draft.adjustments) if (a.sourceId) tx.update('incidents', a.sourceId, { recoveryStatus: 'Recovered', recoveredIn: s.settlementCode }, false);
  return s;
}

export function recordSettlementPayment(tx: Tx, id: string, p: { amount: number; date: string; mode: string; accountId: string }) {
  const s = tx.get('settlements', id);
  if (!s) return;
  const t = postBankTxn(tx, { date: p.date, accountId: p.accountId, direction: 'Debit', type: 'Vendor Payment', category: 'Vendor Settlement', reference: s.settlementCode, amount: p.amount, paymentMode: p.mode, partyType: 'Vendor', partyId: s.vendorId, description: `Settlement ${s.month}` });
  const payments = [...s.payments, { date: p.date, amount: p.amount, mode: p.mode, reference: t.txnCode, bankTxnId: t.id }];
  const paid = sumBy(payments, (x) => x.amount);
  tx.update('settlements', id, { payments, status: paid >= s.net ? 'Paid' : 'Partially Paid', history: [...s.history, { date: new Date().toISOString(), action: `Payment ₹${p.amount.toLocaleString('en-IN')} recorded`, by: 'Finance' }] }, 'Recorded vendor payment');
  notify(tx, { title: 'Payment completed', message: `₹${p.amount.toLocaleString('en-IN')} paid against ${s.settlementCode}`, type: 'success', link: `/settlements/${id}`, audience: ['superadmin', 'vendor'], vendorId: s.vendorId });
  return settlementPaid({ ...s, payments });
}

export function nextMonthOf(month: string) {
  return shiftMonth(month, 1);
}

export const ROLE_AUDIENCE: Record<Role, Role[]> = { superadmin: ['superadmin'], vendor: ['vendor'], driver: ['driver'] };
