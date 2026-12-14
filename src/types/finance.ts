import type { Attachment, BaseRecord, HistoryEntry, ID, ActiveStatus } from './common';

export type CommissionModel =
  | 'Fixed Per Trip' | 'Percentage' | 'Monthly Rental' | 'Per Kilometre'
  | 'Per Day' | 'Revenue Sharing' | 'Slab Based' | 'Customized';
export const COMMISSION_MODELS: CommissionModel[] = ['Fixed Per Trip', 'Percentage', 'Monthly Rental', 'Per Kilometre', 'Per Day', 'Revenue Sharing', 'Slab Based', 'Customized'];

export interface Slab {
  from: number;
  to: number | null;
  rate: number;
}

export interface VendorContract extends BaseRecord {
  contractCode: string;
  vendorId: ID;
  model: CommissionModel;
  /** Rate per trip / per km / per day / monthly rental / fixed amount depending on model */
  rate: number;
  /** Percentage for Percentage & Revenue Sharing models */
  percentage: number;
  slabs: Slab[];
  effectiveFrom: string;
  effectiveTo: string;
  vehicleId: ID | null;
  vehicleCategory: string | null;
  customerId: ID | null;
  minTrips: number;
  paymentFrequency: 'Weekly' | 'Fortnightly' | 'Monthly';
  additionalCharges: number;
  approvedDeductions: number;
  settlementDependsOnCollection: boolean;
  attachment?: Attachment;
  status: 'Draft' | 'Pending Approval' | 'Active' | 'Expired' | 'Rejected';
}

export type SettlementStatus = 'Settlement Draft' | 'Under Review' | 'Approved' | 'Awaiting Customer Payment' | 'Ready for Payment' | 'Partially Paid' | 'Paid' | 'On Hold';
export const SETTLEMENT_STATUSES: SettlementStatus[] = ['Settlement Draft', 'Under Review', 'Approved', 'Awaiting Customer Payment', 'Ready for Payment', 'Partially Paid', 'Paid', 'On Hold'];

export interface SettlementAdjustment {
  label: string;
  /** positive = addition, negative = deduction */
  amount: number;
  sourceId?: ID;
}

export interface PaymentEntry {
  date: string;
  amount: number;
  mode: string;
  reference: string;
  bankTxnId?: ID;
}

export interface Settlement extends BaseRecord {
  settlementCode: string;
  vendorId: ID;
  contractId: ID;
  month: string;
  periodFrom: string;
  periodTo: string;
  assignedTrips: number;
  acceptedTrips: number;
  rejectedTrips: number;
  tripIds: ID[];
  gross: number;
  calcNote: string;
  adjustments: SettlementAdjustment[];
  net: number;
  status: SettlementStatus;
  financeVerified: boolean;
  payments: PaymentEntry[];
  history: HistoryEntry[];
}

export interface InvoiceLine {
  tripId?: ID;
  description: string;
  category: string;
  qty: number;
  rate: number;
  amount: number;
  rateCardId?: ID;
}

export type InvoiceStatus = 'Draft' | 'Approved' | 'Partially Paid' | 'Paid' | 'Cancelled';
export interface CreditNote {
  date: string;
  amount: number;
  reason: string;
  number: string;
}
export interface Invoice extends BaseRecord {
  invoiceNumber: string;
  customerId: ID;
  contractId: ID | null;
  periodFrom: string;
  periodTo: string;
  invoiceDate: string;
  dueDate: string;
  lines: InvoiceLine[];
  subtotal: number;
  taxRate: number;
  tax: number;
  total: number;
  status: InvoiceStatus;
  payments: PaymentEntry[];
  credits: CreditNote[];
  notes?: string;
}

export interface BankAccount extends BaseRecord {
  bankName: string;
  accountName: string;
  accountNumber: string;
  ifsc: string;
  accountType: 'Current' | 'Savings' | 'Cash' | 'Overdraft';
  openingBalance: number;
  status: ActiveStatus;
}

export const TXN_TYPES = ['Income', 'Expense', 'Vendor Payment', 'Driver Salary Payment', 'Advance Disbursement', 'Advance Recovery', 'Customer Collection', 'Internal Transfer', 'Cash Transaction'];
export interface BankTxn extends BaseRecord {
  txnCode: string;
  date: string;
  accountId: ID;
  direction: 'Credit' | 'Debit';
  type: string;
  category: string;
  reference: string;
  amount: number;
  paymentMode: string;
  partyType: 'Vendor' | 'Driver' | 'Customer' | 'Employee' | 'Other' | null;
  partyId: ID | null;
  description: string;
  approvalStatus: 'Pending' | 'Approved' | 'Rejected';
  reconciled: boolean;
  voucherType: 'Payment' | 'Receipt' | 'Contra' | 'Journal';
}
