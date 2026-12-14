import type { BaseRecord, ID } from './common';

export type Role = 'superadmin' | 'vendor' | 'driver';
export const ROLES: Role[] = ['superadmin', 'vendor', 'driver'];
export const ROLE_LABELS: Record<Role, string> = { superadmin: 'Superadmin', vendor: 'Vendor', driver: 'Driver' };

export type ActionKey = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'reject' | 'export' | 'download';
export const ACTIONS: ActionKey[] = ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'export', 'download'];

export const MODULES = [
  'dashboard', 'masters', 'employees', 'drivers', 'vendors', 'vehicles', 'documents', 'routes',
  'requisitions', 'trips', 'customers', 'billing', 'attendance', 'leave', 'payroll', 'advances',
  'incentives', 'settlements', 'maintenance', 'inventory', 'fuel', 'expenses', 'incidents',
  'finance', 'reports', 'users', 'roles', 'approvals', 'notifications', 'audit', 'settings',
] as const;
export type ModuleKey = (typeof MODULES)[number];

export const MODULE_LABELS: Record<ModuleKey, string> = {
  dashboard: 'Dashboard', masters: 'Master Data', employees: 'Employees', drivers: 'Drivers',
  vendors: 'Vendors', vehicles: 'Vehicles', documents: 'Insurance & Documents', routes: 'Routes',
  requisitions: 'Requisitions', trips: 'Trips', customers: 'Customers & Contracts', billing: 'Billing & Invoices',
  attendance: 'Attendance', leave: 'Leave', payroll: 'Payroll', advances: 'Advances',
  incentives: 'Driver Incentives', settlements: 'Vendor Settlements', maintenance: 'Maintenance',
  inventory: 'Inventory', fuel: 'Fuel', expenses: 'Expenses', incidents: 'Challans & Incidents',
  finance: 'Bank & Finance', reports: 'Reports', users: 'Users', roles: 'Roles & Permissions',
  approvals: 'Approvals', notifications: 'Notifications', audit: 'Audit Log', settings: 'Settings',
};

export type PermissionMatrix = Record<Role, Record<ModuleKey, ActionKey[]>>;

export interface AppUser extends BaseRecord {
  userCode: string;
  /** Optional short sign-in name (e.g. "dinesh") */
  username?: string;
  name: string;
  email: string;
  mobile: string;
  role: Role;
  linkedType: 'employee' | 'driver' | 'vendor' | null;
  linkedId: ID | null;
  status: 'Active' | 'Inactive' | 'Locked';
  lastLogin: string;
  /** Demo-only: plain password for locally created/changed accounts (seed users use DEMO_PASSWORD) */
  password?: string;
  failedLogins?: number;
}

export interface AuditLog extends BaseRecord {
  at: string;
  user: string;
  role: Role;
  action: string;
  module: string;
  recordId: string;
  recordLabel: string;
  prev?: string;
  next?: string;
}

/** Stored event notifications (rule-based ones are derived live) */
export interface StoredNotification extends BaseRecord {
  at: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'danger';
  link: string;
  audience: Role[];
  vendorId?: ID | null;
  driverId?: ID | null;
}

export interface StatutoryConfig {
  effectiveFrom: string;
  pfEnabled: boolean;
  pfEmployeeRate: number;
  pfEmployerRate: number;
  pfWageCeiling: number;
  pfBasis: 'Basic' | 'Gross';
  esiEnabled: boolean;
  esiEmployeeRate: number;
  esiEmployerRate: number;
  esiGrossThreshold: number;
  ptEnabled: boolean;
  ptSlabs: { upTo: number | null; amount: number }[];
  otherEnabled: boolean;
  otherLabel: string;
  otherEmployeeRate: number;
}

export interface CompanyProfile {
  name: string;
  legalName: string;
  gst: string;
  pan: string;
  cin: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  website: string;
  logo?: string;
}

export interface Settings {
  company: CompanyProfile;
  statutory: StatutoryConfig;
  attendance: { workingHoursPerDay: number; halfDayHours: number; graceMinutes: number; weeklyOff: string; overtimeAfterHours: number; requireApproval: boolean };
  numbering: Record<string, { prefix: string; next: number }>;
  approvalThresholds: { advanceAutoLimit: number; expenseAutoLimit: number; maintenanceAutoLimit: number; paymentDualApprovalAbove: number };
  notificationPrefs: Record<string, boolean>;
  paymentModes: string[];
  expiryAlertDays: number;
  financialYear: string;
  readNotifications: string[];
  permissions: PermissionMatrix;
}
