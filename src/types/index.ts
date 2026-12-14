export * from './common';
export * from './people';
export * from './fleet';
export * from './operations';
export * from './hr';
export * from './finance';
export * from './system';

import type { MasterRecord } from './common';
import type { Employee, Driver, Vendor } from './people';
import type {
  Vehicle, ComplianceDocument, RouteMaster, PickupPoint, MaintenanceJob, Workshop, InventoryItem,
  StockTxn, Supplier, PurchaseOrder, FuelLog, Expense, Incident,
} from './fleet';
import type { Customer, CustomerContract, RateCard, Requisition, Trip, TripUpload } from './operations';
import type {
  Attendance, Leave, SalaryStructure, PayrollRun, Payslip, PayrollAdjustment, Advance, Incentive, DriverPerformance,
} from './hr';
import type { VendorContract, Settlement, Invoice, BankAccount, BankTxn } from './finance';
import type { AppUser, AuditLog, StoredNotification, Settings } from './system';

export const MASTER_KEYS = [
  'branches', 'departments', 'positions', 'vehicleTypes', 'vehicleCategories', 'fuelTypes', 'ownershipTypes',
  'cities', 'states', 'vendorCategories', 'expenseCategories', 'maintenanceCategories', 'inventoryCategories',
  'salaryComponents', 'commissionTypes', 'leaveTypes', 'financialYears', 'shifts',
] as const;
export type MasterKey = (typeof MASTER_KEYS)[number];

export type MasterCollections = { [K in MasterKey]: MasterRecord[] };

export interface DB extends MasterCollections {
  employees: Employee[];
  drivers: Driver[];
  vendors: Vendor[];
  vehicles: Vehicle[];
  documents: ComplianceDocument[];
  routes: RouteMaster[];
  pickupPoints: PickupPoint[];
  customers: Customer[];
  customerContracts: CustomerContract[];
  rateCards: RateCard[];
  requisitions: Requisition[];
  trips: Trip[];
  tripUploads: TripUpload[];
  attendance: Attendance[];
  leaves: Leave[];
  salaryStructures: SalaryStructure[];
  payrollRuns: PayrollRun[];
  payslips: Payslip[];
  payrollAdjustments: PayrollAdjustment[];
  advances: Advance[];
  incentives: Incentive[];
  driverPerformance: DriverPerformance[];
  vendorContracts: VendorContract[];
  settlements: Settlement[];
  invoices: Invoice[];
  maintenance: MaintenanceJob[];
  workshops: Workshop[];
  inventoryItems: InventoryItem[];
  stockTxns: StockTxn[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  fuelLogs: FuelLog[];
  expenses: Expense[];
  incidents: Incident[];
  bankAccounts: BankAccount[];
  bankTxns: BankTxn[];
  users: AppUser[];
  notifications: StoredNotification[];
  auditLogs: AuditLog[];
  settings: Settings;
}

export type CollectionKey = Exclude<keyof DB, 'settings'>;
export type RecordOf<K extends CollectionKey> = DB[K][number];
