import type { BankAccount, BankTxn, DB, FuelLog } from '@/types';
import { sumBy } from '@/utils/id';
import { maintenanceTotal } from './inventory';
import { invoiceOutstanding } from './billing';
import { settlementOutstanding } from './settlement';
import { advanceBalance } from './advances';

export function accountBalance(acc: BankAccount, txns: BankTxn[]): number {
  const list = txns.filter((t) => t.accountId === acc.id && t.approvalStatus === 'Approved');
  return acc.openingBalance + sumBy(list, (t) => (t.direction === 'Credit' ? t.amount : -t.amount));
}

/** Fuel efficiency (km per litre) using odometer progression between fills. */
export function fuelEfficiency(logs: FuelLog[]): number | null {
  const sorted = [...logs].sort((a, b) => a.odometer - b.odometer);
  if (sorted.length < 2) return null;
  const km = sorted[sorted.length - 1].odometer - sorted[0].odometer;
  const litres = sumBy(sorted.slice(1), (l) => l.quantity);
  return litres > 0 && km > 0 ? Math.round((km / litres) * 100) / 100 : null;
}

export interface MonthFinance {
  month: string;
  revenue: number;
  fuel: number;
  maintenance: number;
  otherExpenses: number;
  payroll: number;
  vendorPayable: number;
  expenses: number;
  profit: number;
}

/** Monthly operating summary used by dashboards and profitability reports. */
export function monthFinance(db: DB, month: string): MonthFinance {
  const revenue = sumBy(db.trips.filter((t) => t.date.startsWith(month) && (t.status === 'Completed' || t.status === 'Invoiced')), (t) => t.customerRate);
  const fuel = sumBy(db.fuelLogs.filter((f) => f.date.startsWith(month)), (f) => f.amount);
  const maintenance = sumBy(db.maintenance.filter((m) => m.status === 'Completed' && (m.completionDate || m.requestDate).startsWith(month)), maintenanceTotal);
  const otherExpenses = sumBy(db.expenses.filter((e) => e.status === 'Approved' && e.date.startsWith(month)), (e) => e.amount);
  const payroll = sumBy(db.payslips.filter((p) => p.month === month), (p) => p.gross + p.employerCost);
  const vendorPayable = sumBy(db.settlements.filter((s) => s.month === month), (s) => s.net);
  const expenses = fuel + maintenance + otherExpenses + payroll + vendorPayable;
  return { month, revenue, fuel, maintenance, otherExpenses, payroll, vendorPayable, expenses, profit: revenue - expenses };
}

export function financeTotals(db: DB) {
  return {
    receivables: sumBy(db.invoices, invoiceOutstanding),
    vendorPayables: sumBy(db.settlements.filter((s) => s.status !== 'Settlement Draft'), settlementOutstanding),
    advancesOutstanding: sumBy(db.advances, advanceBalance),
    bankBalance: sumBy(db.bankAccounts.filter((a) => a.accountType !== 'Cash'), (a) => accountBalance(a, db.bankTxns)),
    cashBalance: sumBy(db.bankAccounts.filter((a) => a.accountType === 'Cash'), (a) => accountBalance(a, db.bankTxns)),
  };
}
