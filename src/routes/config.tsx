import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import {
  LayoutDashboard, CheckSquare, Bell, Truck, ShieldCheck, Wrench, Package, Fuel, Receipt, AlertOctagon, ClipboardList, Route as RouteIcon,
  MapPinned, Upload, IdCard, Award, Users, CalendarCheck, CalendarDays, Wallet, HandCoins, Gift, Handshake, FileSignature, Scale, Building2,
  FileText, FileSpreadsheet, Landmark, BarChart3, UserCog, KeyRound, Database, Settings, History, Plug, CalendarRange, IndianRupee, CreditCard,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ModuleKey, Role } from '@/types';

type Page = LazyExoticComponent<ComponentType>;
const p = (loader: () => Promise<{ default: ComponentType }>): Page => lazy(loader);

export interface AppRoute {
  path: string;
  label: string;
  module: ModuleKey;
  icon?: LucideIcon;
  group?: string;
  element: Page;
  nav?: boolean;
  /** Restrict navigation entry to roles */
  roles?: Role[];
  /** Role specific nav label */
  labelFor?: Partial<Record<Role, string>>;
}

export const NAV_GROUPS = ['Overview', 'Operations', 'Fleet', 'People', 'Payroll', 'Partners', 'Customers & Billing', 'Finance', 'Analytics', 'Administration'];

export const ROUTES: AppRoute[] = [
  { path: '/', label: 'Dashboard', module: 'dashboard', icon: LayoutDashboard, group: 'Overview', nav: true, element: p(() => import('@/pages/dashboard/DashboardPage')) },
  { path: '/approvals', label: 'Approvals', module: 'approvals', icon: CheckSquare, group: 'Overview', nav: true, element: p(() => import('@/pages/approvals/ApprovalsPage')) },
  { path: '/notifications', label: 'Notifications', module: 'notifications', icon: Bell, group: 'Overview', nav: true, element: p(() => import('@/pages/notifications/NotificationsPage')) },

  { path: '/requisitions', label: 'Requisitions', module: 'requisitions', icon: ClipboardList, group: 'Operations', nav: true, element: p(() => import('@/pages/requisitions/RequisitionsPage')) },
  { path: '/trips', label: 'Trips', module: 'trips', icon: MapPinned, group: 'Operations', nav: true, labelFor: { driver: 'My Trips', vendor: 'Assigned Trips' }, element: p(() => import('@/pages/trips/TripsPage')) },
  { path: '/trips/:id', label: 'Trip', module: 'trips', element: p(() => import('@/pages/trips/TripDetailPage')) },
  { path: '/schedule', label: 'Driver Schedule', module: 'trips', icon: CalendarRange, group: 'Operations', nav: true, roles: ['superadmin', 'vendor'], labelFor: { vendor: 'Driver Scheduling' }, element: p(() => import('@/pages/schedule/SchedulePage')) },
  { path: '/trips/upload', label: 'Trip Upload', module: 'trips', icon: Upload, group: 'Operations', nav: true, roles: ['superadmin'], element: p(() => import('@/pages/trips/TripUploadPage')) },
  { path: '/routes', label: 'Routes', module: 'routes', icon: RouteIcon, group: 'Operations', nav: true, element: p(() => import('@/pages/routes/RoutesPage')) },

  { path: '/vehicles', label: 'Vehicles', module: 'vehicles', icon: Truck, group: 'Fleet', nav: true, labelFor: { driver: 'My Vehicle', vendor: 'My Vehicles' }, element: p(() => import('@/pages/vehicles/VehiclesPage')) },
  { path: '/vehicles/:id', label: 'Vehicle Details', module: 'vehicles', element: p(() => import('@/pages/vehicles/VehicleDetailPage')) },
  { path: '/documents', label: 'Insurance & Documents', module: 'documents', icon: ShieldCheck, group: 'Fleet', nav: true, labelFor: { driver: 'My Documents' }, element: p(() => import('@/pages/legal-documents/DocumentsPage')) },
  { path: '/maintenance', label: 'Maintenance', module: 'maintenance', icon: Wrench, group: 'Fleet', nav: true, element: p(() => import('@/pages/maintenance/MaintenancePage')) },
  { path: '/inventory', label: 'Inventory & Parts', module: 'inventory', icon: Package, group: 'Fleet', nav: true, element: p(() => import('@/pages/inventory/InventoryPage')) },
  { path: '/fuel', label: 'Fuel', module: 'fuel', icon: Fuel, group: 'Fleet', nav: true, element: p(() => import('@/pages/fuel/FuelPage')) },
  { path: '/expenses', label: 'Expenses & Claims', module: 'expenses', icon: Receipt, group: 'Fleet', nav: true, labelFor: { driver: 'My Expenses', vendor: 'Expenses' }, element: p(() => import('@/pages/expenses/ExpensesPage')) },
  { path: '/incidents', label: 'Challans & Incidents', module: 'incidents', icon: AlertOctagon, group: 'Fleet', nav: true, element: p(() => import('@/pages/expenses/IncidentsPage')) },

  { path: '/drivers', label: 'Drivers', module: 'drivers', icon: IdCard, group: 'People', nav: true, labelFor: { driver: 'My Profile', vendor: 'My Drivers' }, element: p(() => import('@/pages/drivers/DriversPage')) },
  { path: '/drivers/:id', label: 'Driver Profile', module: 'drivers', element: p(() => import('@/pages/drivers/DriverDetailPage')) },
  { path: '/driver-performance', label: 'Driver Performance', module: 'drivers', icon: Award, group: 'People', nav: true, roles: ['superadmin'], element: p(() => import('@/pages/drivers/DriverPerformancePage')) },
  { path: '/employees', label: 'Employees', module: 'employees', icon: Users, group: 'People', nav: true, element: p(() => import('@/pages/employees/EmployeesPage')) },
  { path: '/employees/:id', label: 'Employee Profile', module: 'employees', element: p(() => import('@/pages/employees/EmployeeDetailPage')) },
  { path: '/attendance', label: 'Attendance', module: 'attendance', icon: CalendarCheck, group: 'People', nav: true, element: p(() => import('@/pages/attendance/AttendancePage')) },
  { path: '/leave', label: 'Leave', module: 'leave', icon: CalendarDays, group: 'People', nav: true, element: p(() => import('@/pages/leave/LeavePage')) },

  { path: '/payroll', label: 'Payroll', module: 'payroll', icon: Wallet, group: 'Payroll', nav: true, labelFor: { driver: 'Salary & Payslips', vendor: 'Driver Payroll' }, element: p(() => import('@/pages/payroll/PayrollPage')) },
  { path: '/payroll/run/:month', label: 'Payroll Run', module: 'payroll', element: p(() => import('@/pages/payroll/PayrollRunPage')) },
  { path: '/payroll/payslip/:id', label: 'Payslip', module: 'payroll', element: p(() => import('@/pages/payroll/PayslipPage')) },
  { path: '/earnings', label: 'Driver Earnings', module: 'payroll', icon: IndianRupee, group: 'Payroll', nav: true, labelFor: { driver: 'My Earnings' }, element: p(() => import('@/pages/earnings/EarningsPage')) },
  { path: '/payments', label: 'Payments', module: 'payroll', icon: CreditCard, group: 'Payroll', nav: true, labelFor: { driver: 'My Payments', vendor: 'Payments' }, element: p(() => import('@/pages/payments/PaymentsPage')) },
  { path: '/advances', label: 'Advances', module: 'advances', icon: HandCoins, group: 'Payroll', nav: true, labelFor: { driver: 'My Advances' }, element: p(() => import('@/pages/advances/AdvancesPage')) },
  { path: '/incentives', label: 'Driver Incentives', module: 'incentives', icon: Gift, group: 'Payroll', nav: true, labelFor: { driver: 'My Incentives' }, element: p(() => import('@/pages/commissions/IncentivesPage')) },

  { path: '/vendors', label: 'Vendors', module: 'vendors', icon: Handshake, group: 'Partners', nav: true, labelFor: { vendor: 'Business Profile' }, element: p(() => import('@/pages/vendors/VendorsPage')) },
  { path: '/vendors/:id', label: 'Vendor Details', module: 'vendors', element: p(() => import('@/pages/vendors/VendorDetailPage')) },
  { path: '/vendor-contracts', label: 'Vendor Contracts', module: 'settlements', icon: FileSignature, group: 'Partners', nav: true, roles: ['superadmin', 'vendor'], labelFor: { vendor: 'My Contracts' }, element: p(() => import('@/pages/vendors/VendorContractsPage')) },
  { path: '/settlements', label: 'Vendor Settlements', module: 'settlements', icon: Scale, group: 'Partners', nav: true, labelFor: { vendor: 'Settlements & Payments' }, element: p(() => import('@/pages/vendors/SettlementsPage')) },
  { path: '/settlements/:id', label: 'Settlement Statement', module: 'settlements', element: p(() => import('@/pages/vendors/SettlementDetailPage')) },

  { path: '/customers', label: 'Customers', module: 'customers', icon: Building2, group: 'Customers & Billing', nav: true, element: p(() => import('@/pages/customers/CustomersPage')) },
  { path: '/customer-contracts', label: 'Contracts & Rate Cards', module: 'customers', icon: FileText, group: 'Customers & Billing', nav: true, element: p(() => import('@/pages/contracts/CustomerContractsPage')) },
  { path: '/invoices', label: 'Invoices', module: 'billing', icon: FileSpreadsheet, group: 'Customers & Billing', nav: true, element: p(() => import('@/pages/finance/InvoicesPage')) },
  { path: '/invoices/:id', label: 'Invoice', module: 'billing', element: p(() => import('@/pages/finance/InvoiceDetailPage')) },

  { path: '/finance', label: 'Bank & Finance', module: 'finance', icon: Landmark, group: 'Finance', nav: true, element: p(() => import('@/pages/finance/FinancePage')) },

  { path: '/reports', label: 'Reports', module: 'reports', icon: BarChart3, group: 'Analytics', nav: true, element: p(() => import('@/pages/reports/ReportsPage')) },
  { path: '/reports/:id', label: 'Report', module: 'reports', element: p(() => import('@/pages/reports/ReportViewPage')) },

  { path: '/users', label: 'Users', module: 'users', icon: UserCog, group: 'Administration', nav: true, element: p(() => import('@/pages/users/UsersPage')) },
  { path: '/roles', label: 'Roles & Permissions', module: 'roles', icon: KeyRound, group: 'Administration', nav: true, element: p(() => import('@/pages/roles/RolesPage')) },
  { path: '/masters', label: 'Master Data', module: 'masters', icon: Database, group: 'Administration', nav: true, element: p(() => import('@/pages/settings/MastersPage')) },
  { path: '/masters/:key', label: 'Master Data', module: 'masters', element: p(() => import('@/pages/settings/MastersPage')) },
  { path: '/settings', label: 'Company & Settings', module: 'settings', icon: Settings, group: 'Administration', nav: true, element: p(() => import('@/pages/settings/SettingsPage')) },
  { path: '/audit', label: 'Audit Log', module: 'audit', icon: History, group: 'Administration', nav: true, element: p(() => import('@/pages/settings/AuditLogPage')) },
  { path: '/account', label: 'My Account', module: 'dashboard', element: p(() => import('@/pages/auth/AccountPage')) },
  { path: '/integrations', label: 'Integrations', module: 'settings', icon: Plug, group: 'Administration', nav: false, element: p(() => import('@/pages/settings/IntegrationsPage')) },
];
