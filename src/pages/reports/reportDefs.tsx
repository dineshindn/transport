import type { Column } from '@/components/tables/DataTable';
import { StatusBadge } from '@/components/common/StatusBadge';
import type { DB, Role } from '@/types';
import {
  advanceBalance, advanceRecovered, ageingBucket, attendancePercent, expiryState, fuelEfficiency, invoiceOutstanding, invoicePaid,
  isLowStock, maintenanceTotal, monthFinance, partsCost, settlementOutstanding, settlementPaid, stockValue, summarizeAttendance, accountBalance, poTotal,
} from '@/utils/calculations';
import { daysUntil, fmtDate, fmtMonth, inr, num } from '@/utils/formatting';
import { currentMonth, lastMonths } from '@/utils/dates';
import { groupBy, sumBy } from '@/utils/id';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any> & { id: string };
export type FilterKey = 'date' | 'month' | 'vendor' | 'vehicle' | 'driver' | 'customer' | 'department';

export interface ReportCtx {
  db: DB;
  role: Role;
  name: { vendor: (id?: string | null) => string; vehicle: (id?: string | null) => string; driver: (id?: string | null) => string; customer: (id?: string | null) => string; person: (t: string, id: string) => string; dept: (id?: string) => string };
}

export interface ReportDef {
  id: string;
  name: string;
  category: string;
  description: string;
  roles: Role[];
  filters: FilterKey[];
  columns: Column<Row>[];
  rows: (c: ReportCtx) => Row[];
  totals?: string[];
}

type Kind = 'text' | 'inr' | 'date' | 'month' | 'num' | 'status' | 'pct';
const col = (key: string, header: string, kind: Kind = 'text'): Column<Row> => ({
  key, header,
  align: kind === 'inr' || kind === 'num' || kind === 'pct' ? 'right' : undefined,
  value: (r) => r[key],
  cell: kind === 'text' ? undefined : (r) => {
    const v = r[key];
    if (v === null || v === undefined || v === '') return '—';
    switch (kind) {
      case 'inr': return inr(Number(v));
      case 'date': return fmtDate(String(v));
      case 'month': return fmtMonth(String(v));
      case 'num': return num(Number(v));
      case 'pct': return `${v}%`;
      case 'status': return <StatusBadge status={String(v)} />;
      default: return String(v);
    }
  },
});

const ALL: Role[] = ['superadmin', 'vendor', 'driver'];
const AV: Role[] = ['superadmin', 'vendor'];
const A: Role[] = ['superadmin'];
const done = (s: string) => s === 'Completed' || s === 'Invoiced';

export const REPORTS: ReportDef[] = [
  // ---------------- Fleet ----------------
  { id: 'vehicle-register', name: 'Vehicle register', category: 'Fleet', description: 'All vehicles with ownership, category, driver and status.', roles: AV, filters: ['vendor'],
    columns: [col('regNumber', 'Registration'), col('name', 'Vehicle'), col('category', 'Category'), col('ownershipType', 'Ownership'), col('vendor', 'Vendor'), col('driver', 'Driver'), col('odometer', 'Odometer', 'num'), col('status', 'Status', 'status')],
    rows: ({ db, name }) => db.vehicles.map((v) => ({ ...v, vendor: name.vendor(v.vendorId), driver: name.driver(v.driverId), vehicleId: v.id })) },
  { id: 'vehicle-utilization', name: 'Vehicle utilization', category: 'Fleet', description: 'Trips, km and working days per vehicle in the period.', roles: AV, filters: ['date', 'vendor'],
    columns: [col('reg', 'Vehicle'), col('vendor', 'Vendor'), col('trips', 'Trips', 'num'), col('km', 'Km', 'num'), col('days', 'Active days', 'num'), col('util', 'Utilization', 'pct')],
    rows: ({ db, name }) => db.vehicles.map((v) => { const t = db.trips.filter((x) => x.vehicleId === v.id && done(x.status)); const days = new Set(t.map((x) => x.date)).size; return { id: v.id, vehicleId: v.id, vendorId: v.vendorId, reg: v.regNumber, vendor: name.vendor(v.vendorId), trips: t.length, km: sumBy(t, (x) => x.distanceKm), days, util: Math.min(100, Math.round((days / 78) * 100)), _dates: t.map((x) => x.date) }; }) },
  { id: 'vehicle-status', name: 'Vehicle status summary', category: 'Fleet', description: 'Count of vehicles by status and ownership.', roles: AV, filters: ['vendor'],
    columns: [col('status', 'Status', 'status'), col('ownership', 'Ownership'), col('count', 'Vehicles', 'num')],
    rows: ({ db }) => Object.entries(groupBy(db.vehicles, (v) => `${v.status}|${v.ownershipType}`)).map(([k, l]) => ({ id: k, status: k.split('|')[0], ownership: k.split('|')[1], count: l.length })) },
  { id: 'document-expiry', name: 'Document expiry report', category: 'Fleet', description: 'Expired and expiring vehicle, driver and vendor documents.', roles: ALL, filters: ['vendor'],
    columns: [col('docType', 'Document'), col('entity', 'Vehicle / driver / vendor'), col('docNumber', 'Number'), col('expiryDate', 'Expiry', 'date'), col('days', 'Days left', 'num'), col('state', 'State', 'status')],
    rows: ({ db, name }) => db.documents.map((d) => ({ ...d, entity: d.entityType === 'vehicle' ? name.vehicle(d.entityId) : d.entityType === 'driver' ? name.driver(d.entityId) : name.vendor(d.entityId), days: daysUntil(d.expiryDate), state: expiryState(d.expiryDate, db.settings.expiryAlertDays) })).sort((a, b) => a.days - b.days) },
  { id: 'insurance-register', name: 'Insurance register', category: 'Fleet', description: 'Policies, insurers, premium and validity.', roles: AV, filters: ['vendor'],
    columns: [col('vehicle', 'Vehicle'), col('docNumber', 'Policy no.'), col('issuer', 'Insurer'), col('issueDate', 'From', 'date'), col('expiryDate', 'To', 'date'), col('chargePaid', 'Premium', 'inr'), col('state', 'Status', 'status')],
    rows: ({ db, name }) => db.documents.filter((d) => d.docType === 'Insurance').map((d) => ({ ...d, vehicle: name.vehicle(d.entityId), vehicleId: d.entityId, state: expiryState(d.expiryDate, db.settings.expiryAlertDays) })) },
  { id: 'fuel-consumption', name: 'Fuel consumption & efficiency', category: 'Fleet', description: 'Fuel quantity, spend and km per unit by vehicle.', roles: AV, filters: ['date', 'vendor', 'vehicle'],
    columns: [col('reg', 'Vehicle'), col('fuelType', 'Fuel'), col('fills', 'Fills', 'num'), col('qty', 'Quantity', 'num'), col('amount', 'Spend', 'inr'), col('eff', 'km / unit', 'num')],
    rows: ({ db }) => db.vehicles.map((v) => { const l = db.fuelLogs.filter((f) => f.vehicleId === v.id); return { id: v.id, vehicleId: v.id, vendorId: v.vendorId, reg: v.regNumber, fuelType: v.fuelType, fills: l.length, qty: Math.round(sumBy(l, (f) => f.quantity)), amount: sumBy(l, (f) => f.amount), eff: fuelEfficiency(l) ?? 0, _dates: l.map((f) => f.date) }; }).filter((r) => r.fills) },
  { id: 'fuel-log', name: 'Fuel transactions', category: 'Fleet', description: 'Every fuel fill with station and payment mode.', roles: ALL, filters: ['date', 'vehicle', 'driver'],
    columns: [col('date', 'Date', 'date'), col('vehicle', 'Vehicle'), col('driver', 'Driver'), col('quantity', 'Qty', 'num'), col('rate', 'Rate', 'inr'), col('amount', 'Amount', 'inr'), col('odometer', 'Odometer', 'num'), col('station', 'Station'), col('paymentMode', 'Mode')],
    rows: ({ db, name }) => db.fuelLogs.map((f) => ({ ...f, vehicle: name.vehicle(f.vehicleId), driver: name.driver(f.driverId) })), totals: ['amount', 'quantity'] },
  { id: 'vehicle-pnl', name: 'Vehicle profitability', category: 'Fleet', description: 'Revenue vs fuel, maintenance and expenses per vehicle.', roles: A, filters: ['date', 'vendor'],
    columns: [col('reg', 'Vehicle'), col('revenue', 'Revenue', 'inr'), col('fuel', 'Fuel', 'inr'), col('maint', 'Maintenance', 'inr'), col('exp', 'Expenses', 'inr'), col('vendorCost', 'Vendor cost', 'inr'), col('profit', 'Contribution', 'inr')],
    rows: ({ db }) => db.vehicles.map((v) => { const revenue = sumBy(db.trips.filter((t) => t.vehicleId === v.id && done(t.status)), (t) => t.customerRate); const vendorCost = sumBy(db.trips.filter((t) => t.vehicleId === v.id && done(t.status) && t.acceptance === 'Accepted' && t.vendorId), (t) => t.vendorRate); const fuel = sumBy(db.fuelLogs.filter((f) => f.vehicleId === v.id), (f) => f.amount); const maint = sumBy(db.maintenance.filter((m) => m.vehicleId === v.id && m.status === 'Completed'), maintenanceTotal); const exp = sumBy(db.expenses.filter((e) => e.vehicleId === v.id && e.status === 'Approved'), (e) => e.amount); return { id: v.id, vehicleId: v.id, vendorId: v.vendorId, reg: v.regNumber, revenue, fuel, maint, exp, vendorCost, profit: revenue - fuel - maint - exp - vendorCost }; }), totals: ['revenue', 'fuel', 'maint', 'exp', 'vendorCost', 'profit'] },

  // ---------------- Drivers ----------------
  { id: 'driver-register', name: 'Driver register', category: 'Drivers', description: 'Drivers with licence, employer, vehicle and salary type.', roles: AV, filters: ['vendor'],
    columns: [col('driverCode', 'Code'), col('name', 'Driver'), col('mobile', 'Mobile'), col('employer', 'Employer'), col('vehicle', 'Vehicle'), col('licenceNumber', 'Licence'), col('licenceExpiryDate', 'Licence expiry', 'date'), col('salaryType', 'Salary type'), col('status', 'Status', 'status')],
    rows: ({ db, name }) => db.drivers.map((d) => ({ ...d, driverId: d.id, employer: name.vendor(d.vendorId), vehicle: name.vehicle(d.vehicleId) })) },
  { id: 'driver-trips', name: 'Driver trip summary', category: 'Drivers', description: 'Trips, km, night trips and incentives per driver.', roles: ALL, filters: ['date', 'vendor', 'driver'],
    columns: [col('name', 'Driver'), col('trips', 'Trips', 'num'), col('km', 'Km', 'num'), col('night', 'Night trips', 'num'), col('incentive', 'Trip incentive (info)', 'inr')],
    rows: ({ db }) => db.drivers.map((d) => { const t = db.trips.filter((x) => x.driverId === d.id && done(x.status)); return { id: d.id, driverId: d.id, vendorId: d.vendorId, name: d.name, trips: t.length, km: sumBy(t, (x) => x.distanceKm), night: t.filter((x) => x.startTime >= '22:00' || x.startTime < '06:00').length, incentive: sumBy(t, (x) => x.driverIncentive), _dates: t.map((x) => x.date) }; }) },
  { id: 'driver-attendance', name: 'Driver attendance summary', category: 'Drivers', description: 'Present, absent, leave, OT and attendance % per driver for a month.', roles: ALL, filters: ['month', 'vendor', 'driver'],
    columns: [col('name', 'Driver'), col('month', 'Month', 'month'), col('present', 'Present', 'num'), col('absent', 'Absent', 'num'), col('halfDay', 'Half day', 'num'), col('leave', 'Leave', 'num'), col('ot', 'OT hrs', 'num'), col('late', 'Late', 'num'), col('pct', 'Attendance', 'pct')],
    rows: ({ db }) => lastMonths(4, currentMonth()).flatMap((m) => db.drivers.map((d) => { const s = summarizeAttendance(db.attendance.filter((a) => a.personType === 'driver' && a.personId === d.id && a.date.startsWith(m))); return { id: `${d.id}-${m}`, driverId: d.id, vendorId: d.vendorId, month: m, name: d.name, present: s.present, absent: s.absent, halfDay: s.halfDay, leave: s.paidLeave + s.unpaidLeave, ot: s.overtimeHours, late: s.late, pct: attendancePercent(s) }; })) },
  { id: 'driver-performance', name: 'Driver performance', category: 'Drivers', description: 'Ratings, bonus and penalties by month.', roles: ALL, filters: ['month', 'driver'],
    columns: [col('driver', 'Driver'), col('month', 'Month', 'month'), col('rating', 'Rating', 'num'), col('performanceBonus', 'Bonus', 'inr'), col('penaltyAmount', 'Penalty', 'inr'), col('penaltyReason', 'Reason'), col('status', 'Status', 'status')],
    rows: ({ db, name }) => db.driverPerformance.map((p) => ({ ...p, driver: name.driver(p.driverId) })) },
  { id: 'driver-incentives', name: 'Driver incentives', category: 'Drivers', description: 'Incentives by type and status.', roles: ALL, filters: ['month', 'driver'],
    columns: [col('driver', 'Driver'), col('name', 'Incentive'), col('type', 'Type'), col('month', 'Month', 'month'), col('amount', 'Amount', 'inr'), col('status', 'Status', 'status')],
    rows: ({ db, name }) => db.incentives.map((i) => ({ ...i, month: i.period, driver: name.driver(i.driverId) })), totals: ['amount'] },
  { id: 'licence-expiry', name: 'Driving licence expiry', category: 'Drivers', description: 'Licence validity for all drivers.', roles: AV, filters: ['vendor'],
    columns: [col('name', 'Driver'), col('employer', 'Employer'), col('licenceNumber', 'Licence'), col('licenceType', 'Type'), col('licenceExpiryDate', 'Expiry', 'date'), col('days', 'Days left', 'num'), col('state', 'State', 'status')],
    rows: ({ db, name }) => db.drivers.map((d) => ({ ...d, driverId: d.id, employer: name.vendor(d.vendorId), days: daysUntil(d.licenceExpiryDate), state: expiryState(d.licenceExpiryDate, db.settings.expiryAlertDays) })).sort((a, b) => a.days - b.days) },

  // ---------------- Vendors ----------------
  { id: 'vendor-register', name: 'Vendor register', category: 'Vendors', description: 'Vendors with fleet size, agreement and status.', roles: A, filters: [],
    columns: [col('vendorCode', 'Code'), col('name', 'Vendor'), col('vendorType', 'Type'), col('vehicles', 'Vehicles', 'num'), col('drivers', 'Drivers', 'num'), col('commissionType', 'Commission'), col('agreementEnd', 'Agreement till', 'date'), col('status', 'Status', 'status')],
    rows: ({ db }) => db.vendors.map((v) => ({ ...v, vendorId: v.id, vehicles: db.vehicles.filter((x) => x.vendorId === v.id).length, drivers: db.drivers.filter((x) => x.vendorId === v.id).length })) },
  { id: 'vendor-trips', name: 'Vendor trip acceptance', category: 'Vendors', description: 'Assigned, accepted and rejected trips per vendor and month.', roles: AV, filters: ['month', 'vendor'],
    columns: [col('vendor', 'Vendor'), col('month', 'Month', 'month'), col('assigned', 'Assigned', 'num'), col('accepted', 'Accepted', 'num'), col('rejected', 'Rejected', 'num'), col('rate', 'Acceptance', 'pct'), col('value', 'Vendor value', 'inr')],
    rows: ({ db, name }) => lastMonths(4, currentMonth()).flatMap((m) => db.vendors.map((v) => { const t = db.trips.filter((x) => x.vendorId === v.id && x.date.startsWith(m)); const acc = t.filter((x) => x.acceptance === 'Accepted'); return { id: `${v.id}-${m}`, vendorId: v.id, month: m, vendor: name.vendor(v.id), assigned: t.length, accepted: acc.length, rejected: t.filter((x) => x.acceptance === 'Rejected').length, rate: t.length ? Math.round((acc.length / t.length) * 100) : 0, value: sumBy(acc, (x) => x.vendorRate) }; }).filter((r) => r.assigned)) },
  { id: 'vendor-settlements', name: 'Vendor settlement report', category: 'Vendors', description: 'Settlements with gross, adjustments, net, paid and outstanding.', roles: AV, filters: ['month', 'vendor'],
    columns: [col('settlementCode', 'Settlement'), col('vendor', 'Vendor'), col('month', 'Month', 'month'), col('acceptedTrips', 'Trips', 'num'), col('gross', 'Gross', 'inr'), col('adj', 'Adjustments', 'inr'), col('net', 'Net', 'inr'), col('paid', 'Paid', 'inr'), col('outstanding', 'Outstanding', 'inr'), col('status', 'Status', 'status')],
    rows: ({ db, name }) => db.settlements.map((s) => ({ ...s, vendor: name.vendor(s.vendorId), adj: sumBy(s.adjustments, (a) => a.amount), paid: settlementPaid(s), outstanding: settlementOutstanding(s) })), totals: ['gross', 'net', 'paid', 'outstanding'] },
  { id: 'vendor-payables', name: 'Vendor payables (outstanding)', category: 'Vendors', description: 'Outstanding amounts per vendor.', roles: A, filters: ['vendor'],
    columns: [col('vendor', 'Vendor'), col('settlements', 'Open settlements', 'num'), col('outstanding', 'Outstanding', 'inr')],
    rows: ({ db, name }) => db.vendors.map((v) => { const l = db.settlements.filter((s) => s.vendorId === v.id && settlementOutstanding(s) > 0 && s.status !== 'Settlement Draft'); return { id: v.id, vendorId: v.id, vendor: name.vendor(v.id), settlements: l.length, outstanding: sumBy(l, settlementOutstanding) }; }).filter((r) => r.outstanding > 0), totals: ['outstanding'] },
  { id: 'vendor-deductions', name: 'Vendor deductions', category: 'Vendors', description: 'Approved vendor-responsible incidents and their recovery.', roles: AV, filters: ['date', 'vendor'],
    columns: [col('incidentCode', 'Incident'), col('date', 'Date', 'date'), col('vendor', 'Vendor'), col('vehicle', 'Vehicle'), col('type', 'Type'), col('amount', 'Amount', 'inr'), col('recoveryStatus', 'Recovery', 'status'), col('recoveredIn', 'Recovered in')],
    rows: ({ db, name }) => db.incidents.filter((i) => i.responsibility === 'Vendor').map((i) => ({ ...i, vendor: name.vendor(i.vendorId), vehicle: name.vehicle(i.vehicleId) })), totals: ['amount'] },
  { id: 'vendor-contracts', name: 'Vendor contracts', category: 'Vendors', description: 'Commission models and validity.', roles: AV, filters: ['vendor'],
    columns: [col('contractCode', 'Contract'), col('vendor', 'Vendor'), col('model', 'Model'), col('rate', 'Rate', 'inr'), col('percentage', '%', 'num'), col('effectiveFrom', 'From', 'date'), col('effectiveTo', 'To', 'date'), col('status', 'Status', 'status')],
    rows: ({ db, name }) => db.vendorContracts.map((c) => ({ ...c, vendor: name.vendor(c.vendorId) })) },

  // ---------------- Operations ----------------
  { id: 'trip-register', name: 'Trip register', category: 'Operations', description: 'All trips with vehicle, driver, customer and status.', roles: ALL, filters: ['date', 'vendor', 'vehicle', 'driver', 'customer'],
    columns: [col('tripCode', 'Trip'), col('date', 'Date', 'date'), col('customer', 'Customer'), col('vehicle', 'Vehicle'), col('driver', 'Driver'), col('vendor', 'Vendor'), col('pickup', 'Pickup'), col('drop', 'Drop'), col('distanceKm', 'Km', 'num'), col('billingCategory', 'Cat.'), col('status', 'Status', 'status')],
    rows: ({ db, name }) => db.trips.map((t) => ({ ...t, customer: name.customer(t.customerId), vehicle: name.vehicle(t.vehicleId), driver: name.driver(t.driverId), vendor: t.vendorId ? name.vendor(t.vendorId) : 'Company' })) },
  { id: 'trips-daily', name: 'Daily trip summary', category: 'Operations', description: 'Trips and km per day.', roles: ALL, filters: ['date', 'vendor', 'customer'],
    columns: [col('date', 'Date', 'date'), col('trips', 'Trips', 'num'), col('completed', 'Completed', 'num'), col('cancelled', 'Cancelled', 'num'), col('km', 'Km', 'num')],
    rows: ({ db }) => Object.entries(groupBy(db.trips, (t) => t.date)).map(([d, l]) => ({ id: d, date: d, trips: l.length, completed: l.filter((t) => done(t.status)).length, cancelled: l.filter((t) => t.status === 'Cancelled').length, km: sumBy(l, (t) => t.distanceKm) })).sort((a, b) => b.date.localeCompare(a.date)), totals: ['trips', 'completed', 'km'] },
  { id: 'trips-customer', name: 'Customer-wise trips', category: 'Operations', description: 'Trips and billing value by customer & category.', roles: A, filters: ['date', 'customer'],
    columns: [col('customer', 'Customer'), col('category', 'Category'), col('trips', 'Trips', 'num'), col('km', 'Km', 'num'), col('value', 'Billing value', 'inr')],
    rows: ({ db, name }) => Object.entries(groupBy(db.trips.filter((t) => done(t.status)), (t) => `${t.customerId}|${t.billingCategory}`)).map(([k, l]) => ({ id: k, customerId: k.split('|')[0], customer: name.customer(k.split('|')[0]), category: k.split('|')[1], trips: l.length, km: sumBy(l, (t) => t.distanceKm), value: sumBy(l, (t) => t.customerRate), _dates: l.map((t) => t.date) })), totals: ['trips', 'value'] },
  { id: 'trip-validation', name: 'Trip validation exceptions', category: 'Operations', description: 'Trips with validation errors or pending validation.', roles: A, filters: ['date', 'customer'],
    columns: [col('tripCode', 'Trip'), col('date', 'Date', 'date'), col('customer', 'Customer'), col('vehicle', 'Vehicle'), col('status', 'Status', 'status'), col('errors', 'Errors')],
    rows: ({ db, name }) => db.trips.filter((t) => t.validationStatus !== 'Valid' || ['Pending Validation', 'Validation Failed'].includes(t.status)).map((t) => ({ ...t, customer: name.customer(t.customerId), vehicle: name.vehicle(t.vehicleId), errors: (t.validationErrors ?? []).join('; ') })) },
  { id: 'trip-uploads', name: 'Trip upload history', category: 'Operations', description: 'CSV imports with validation results.', roles: A, filters: ['customer'],
    columns: [col('uploadedAt', 'Uploaded', 'date'), col('fileName', 'File'), col('customer', 'Customer'), col('total', 'Rows', 'num'), col('valid', 'Valid', 'num'), col('invalid', 'Invalid', 'num'), col('duplicates', 'Duplicates', 'num'), col('imported', 'Imported', 'num'), col('uploadedBy', 'By')],
    rows: ({ db, name }) => db.tripUploads.map((u) => ({ ...u, customer: name.customer(u.customerId) })) },
  { id: 'requisitions', name: 'Requisition status', category: 'Operations', description: 'Requisitions by status and allocation.', roles: A, filters: ['date'],
    columns: [col('reqCode', 'Req'), col('date', 'Date', 'date'), col('requisitionFor', 'For'), col('vehicleType', 'Type'), col('vehicle', 'Vehicle'), col('driver', 'Driver'), col('status', 'Status', 'status')],
    rows: ({ db, name }) => db.requisitions.map((r) => ({ ...r, vehicle: name.vehicle(r.vehicleId), driver: name.driver(r.driverId) })) },
  { id: 'route-usage', name: 'Route usage', category: 'Operations', description: 'Trips per route.', roles: A, filters: ['date'],
    columns: [col('routeCode', 'Code'), col('name', 'Route'), col('distanceKm', 'Route km', 'num'), col('trips', 'Trips', 'num')],
    rows: ({ db }) => db.routes.map((r) => { const l = db.trips.filter((t) => t.routeId === r.id); return { ...r, trips: l.length, _dates: l.map((t) => t.date) }; }) },
  { id: 'incidents', name: 'Challans & incidents', category: 'Operations', description: 'All incidents with responsibility and recovery.', roles: ALL, filters: ['date', 'vehicle', 'driver', 'vendor'],
    columns: [col('incidentCode', 'Incident'), col('date', 'Date', 'date'), col('type', 'Type'), col('vehicle', 'Vehicle'), col('driver', 'Driver'), col('amount', 'Amount', 'inr'), col('responsibility', 'Responsibility'), col('approvalStatus', 'Approval', 'status'), col('recoveryStatus', 'Recovery', 'status')],
    rows: ({ db, name }) => db.incidents.map((i) => ({ ...i, vehicle: name.vehicle(i.vehicleId), driver: name.driver(i.driverId) })), totals: ['amount'] },

  // ---------------- Billing ----------------
  { id: 'invoice-register', name: 'Invoice register', category: 'Billing', description: 'Invoices with totals, receipts and status.', roles: A, filters: ['date', 'customer'],
    columns: [col('invoiceNumber', 'Invoice'), col('date', 'Date', 'date'), col('customer', 'Customer'), col('subtotal', 'Subtotal', 'inr'), col('tax', 'GST', 'inr'), col('total', 'Total', 'inr'), col('paid', 'Received', 'inr'), col('outstanding', 'Outstanding', 'inr'), col('status', 'Status', 'status')],
    rows: ({ db, name }) => db.invoices.map((i) => ({ ...i, date: i.invoiceDate, customer: name.customer(i.customerId), paid: invoicePaid(i), outstanding: invoiceOutstanding(i) })), totals: ['subtotal', 'tax', 'total', 'paid', 'outstanding'] },
  { id: 'receivables-ageing', name: 'Receivables ageing', category: 'Billing', description: 'Outstanding by customer and ageing bucket.', roles: A, filters: ['customer'],
    columns: [col('customer', 'Customer'), col('notDue', 'Not due', 'inr'), col('b30', '1-30', 'inr'), col('b60', '31-60', 'inr'), col('b90', '61-90', 'inr'), col('b90p', '90+', 'inr'), col('total', 'Total', 'inr')],
    rows: ({ db, name }) => db.customers.map((c) => { const l = db.invoices.filter((i) => i.customerId === c.id); const b = (k: string) => sumBy(l.filter((i) => ageingBucket(i) === k), invoiceOutstanding); return { id: c.id, customerId: c.id, customer: name.customer(c.id), notDue: b('Not Due'), b30: b('1-30 days'), b60: b('31-60 days'), b90: b('61-90 days'), b90p: b('90+ days'), total: sumBy(l, invoiceOutstanding) }; }).filter((r) => r.total > 0), totals: ['notDue', 'b30', 'b60', 'b90', 'b90p', 'total'] },
  { id: 'collections', name: 'Customer collections', category: 'Billing', description: 'Receipts against invoices.', roles: A, filters: ['date', 'customer'],
    columns: [col('date', 'Date', 'date'), col('invoice', 'Invoice'), col('customer', 'Customer'), col('mode', 'Mode'), col('reference', 'Reference'), col('amount', 'Amount', 'inr')],
    rows: ({ db, name }) => db.invoices.flatMap((i) => i.payments.map((p, k) => ({ id: `${i.id}-${k}`, ...p, invoice: i.invoiceNumber, customerId: i.customerId, customer: name.customer(i.customerId) }))), totals: ['amount'] },
  { id: 'credit-notes', name: 'Credit notes', category: 'Billing', description: 'Credit notes issued.', roles: A, filters: ['date', 'customer'],
    columns: [col('number', 'Credit note'), col('date', 'Date', 'date'), col('invoice', 'Invoice'), col('customer', 'Customer'), col('reason', 'Reason'), col('amount', 'Amount', 'inr')],
    rows: ({ db, name }) => db.invoices.flatMap((i) => i.credits.map((c, k) => ({ id: `${i.id}-c${k}`, ...c, invoice: i.invoiceNumber, customerId: i.customerId, customer: name.customer(i.customerId) }))), totals: ['amount'] },
  { id: 'rate-cards', name: 'Rate card history', category: 'Billing', description: 'Effective-dated rates per customer and category.', roles: A, filters: ['customer'],
    columns: [col('customer', 'Customer'), col('category', 'Category'), col('baseRate', 'Base', 'inr'), col('extraKmRate', 'Extra km', 'inr'), col('nightCharge', 'Night', 'inr'), col('effectiveFrom', 'From', 'date'), col('effectiveTo', 'To', 'date'), col('status', 'Status', 'status')],
    rows: ({ db, name }) => db.rateCards.map((r) => ({ ...r, customer: name.customer(r.customerId) })) },
  { id: 'unbilled-trips', name: 'Unbilled completed trips', category: 'Billing', description: 'Completed trips not yet on an invoice.', roles: A, filters: ['date', 'customer'],
    columns: [col('tripCode', 'Trip'), col('date', 'Date', 'date'), col('customer', 'Customer'), col('billingCategory', 'Cat.'), col('customerRate', 'Value', 'inr')],
    rows: ({ db, name }) => db.trips.filter((t) => t.status === 'Completed' && !t.invoiceId).map((t) => ({ ...t, customer: name.customer(t.customerId) })), totals: ['customerRate'] },

  // ---------------- HR & Payroll ----------------
  { id: 'employee-register', name: 'Employee register', category: 'HR & Payroll', description: 'Employees by department, position and status.', roles: A, filters: ['department'],
    columns: [col('employeeCode', 'Code'), col('name', 'Employee'), col('department', 'Department'), col('mobile', 'Mobile'), col('doj', 'Joined', 'date'), col('payrollType', 'Payroll'), col('status', 'Status', 'status')],
    rows: ({ db, name }) => db.employees.map((e) => ({ ...e, department: name.dept(e.departmentId) })) },
  { id: 'department-headcount', name: 'Department headcount', category: 'HR & Payroll', description: 'Active and inactive employees per department.', roles: A, filters: [],
    columns: [col('department', 'Department'), col('active', 'Active', 'num'), col('inactive', 'Inactive / leave', 'num'), col('total', 'Total', 'num')],
    rows: ({ db }) => db.departments.map((d) => { const l = db.employees.filter((e) => e.departmentId === d.id); return { id: d.id, departmentId: d.id, department: d.name, active: l.filter((e) => e.status === 'Active').length, inactive: l.filter((e) => e.status !== 'Active').length, total: l.length }; }), totals: ['active', 'inactive', 'total'] },
  { id: 'attendance-register', name: 'Attendance register', category: 'HR & Payroll', description: 'Daily attendance records with hours and OT.', roles: ALL, filters: ['date', 'driver'],
    columns: [col('date', 'Date', 'date'), col('person', 'Person'), col('personType', 'Type'), col('clockIn', 'In'), col('clockOut', 'Out'), col('hours', 'Hours', 'num'), col('overtimeHours', 'OT', 'num'), col('status', 'Status', 'status'), col('approvalStatus', 'Approval', 'status')],
    rows: ({ db, name }) => db.attendance.map((a) => ({ ...a, person: name.person(a.personType, a.personId), driverId: a.personType === 'driver' ? a.personId : undefined })) },
  { id: 'leave-register', name: 'Leave register', category: 'HR & Payroll', description: 'Leave applications and status.', roles: ALL, filters: ['date', 'driver'],
    columns: [col('person', 'Person'), col('leaveType', 'Type'), col('date', 'From', 'date'), col('to', 'To', 'date'), col('days', 'Days', 'num'), col('status', 'Status', 'status')],
    rows: ({ db, name }) => db.leaves.map((l) => ({ ...l, date: l.from, person: name.person(l.personType, l.personId), driverId: l.personType === 'driver' ? l.personId : undefined })) },
  { id: 'payroll-register', name: 'Payroll register', category: 'HR & Payroll', description: 'Payslips with gross, deductions and net per month.', roles: ALL, filters: ['month', 'driver'],
    columns: [col('person', 'Person'), col('personType', 'Type'), col('month', 'Month', 'month'), col('salaryType', 'Salary type'), col('gross', 'Gross', 'inr'), col('totalDeductions', 'Deductions', 'inr'), col('net', 'Net', 'inr'), col('employerCost', 'Employer cost', 'inr'), col('paymentStatus', 'Payment', 'status')],
    rows: ({ db, name }) => db.payslips.map((p) => ({ ...p, person: name.person(p.personType, p.personId), driverId: p.personType === 'driver' ? p.personId : undefined })), totals: ['gross', 'totalDeductions', 'net', 'employerCost'] },
  { id: 'statutory-summary', name: 'Statutory deductions summary', category: 'HR & Payroll', description: 'PF, ESI and PT deducted per month (illustrative rates).', roles: A, filters: ['month'],
    columns: [col('month', 'Month', 'month'), col('pf', 'PF (employee)', 'inr'), col('esi', 'ESI (employee)', 'inr'), col('pt', 'Professional tax', 'inr'), col('employer', 'Employer contributions', 'inr')],
    rows: ({ db }) => Object.entries(groupBy(db.payslips, (p) => p.month)).map(([m, l]) => { const d = (re: RegExp) => sumBy(l, (p) => sumBy(p.deductions.filter((x) => re.test(x.label)), (x) => x.amount)); return { id: m, month: m, pf: d(/PF/), esi: d(/ESI/), pt: d(/Professional|PT/), employer: sumBy(l, (p) => p.employerCost) }; }), totals: ['pf', 'esi', 'pt', 'employer'] },
  { id: 'advances', name: 'Advance & recovery statement', category: 'HR & Payroll', description: 'Advances with recovered amount and balance.', roles: ALL, filters: ['date', 'driver'],
    columns: [col('advanceCode', 'Advance'), col('driver', 'Driver'), col('date', 'Requested', 'date'), col('approvedAmount', 'Approved', 'inr'), col('recoveryPerMonth', 'EMI', 'inr'), col('recovered', 'Recovered', 'inr'), col('balance', 'Balance', 'inr'), col('status', 'Status', 'status')],
    rows: ({ db, name }) => db.advances.map((a) => ({ ...a, date: a.requestDate, driver: name.driver(a.driverId), recovered: advanceRecovered(a), balance: advanceBalance(a) })), totals: ['approvedAmount', 'recovered', 'balance'] },
  { id: 'overtime', name: 'Overtime report', category: 'HR & Payroll', description: 'Overtime hours by person and month.', roles: ALL, filters: ['month', 'driver'],
    columns: [col('person', 'Person'), col('month', 'Month', 'month'), col('days', 'OT days', 'num'), col('hours', 'OT hours', 'num')],
    rows: ({ db, name }) => Object.entries(groupBy(db.attendance.filter((a) => a.overtimeHours > 0 && a.approvalStatus === 'Approved'), (a) => `${a.personType}|${a.personId}|${a.date.slice(0, 7)}`)).map(([k, l]) => { const [t, id, m] = k.split('|'); return { id: k, person: name.person(t, id), driverId: t === 'driver' ? id : undefined, month: m, days: l.length, hours: sumBy(l, (a) => a.overtimeHours) }; }), totals: ['hours'] },

  // ---------------- Finance ----------------
  { id: 'monthly-pnl', name: 'Monthly profit & loss', category: 'Finance', description: 'Revenue vs fuel, maintenance, expenses, payroll and vendor cost.', roles: A, filters: [],
    columns: [col('month', 'Month', 'month'), col('revenue', 'Revenue', 'inr'), col('fuel', 'Fuel', 'inr'), col('maintenance', 'Maintenance', 'inr'), col('otherExpenses', 'Expenses', 'inr'), col('payroll', 'Payroll', 'inr'), col('vendorPayable', 'Vendor cost', 'inr'), col('profit', 'Profit', 'inr')],
    rows: ({ db }) => lastMonths(6, currentMonth()).map((m) => ({ id: m, ...monthFinance(db, m) })), totals: ['revenue', 'fuel', 'maintenance', 'otherExpenses', 'payroll', 'vendorPayable', 'profit'] },
  { id: 'bank-balances', name: 'Bank & cash balances', category: 'Finance', description: 'Opening and current balances per account.', roles: A, filters: [],
    columns: [col('bankName', 'Bank'), col('accountName', 'Account'), col('accountType', 'Type'), col('openingBalance', 'Opening', 'inr'), col('balance', 'Current', 'inr')],
    rows: ({ db }) => db.bankAccounts.map((a) => ({ ...a, balance: accountBalance(a, db.bankTxns) })), totals: ['balance'] },
  { id: 'transactions', name: 'Transaction register', category: 'Finance', description: 'All bank and cash vouchers.', roles: A, filters: ['date'],
    columns: [col('txnCode', 'Txn'), col('date', 'Date', 'date'), col('voucherType', 'Voucher'), col('type', 'Type'), col('category', 'Category'), col('description', 'Narration'), col('credit', 'Credit', 'inr'), col('debit', 'Debit', 'inr'), col('approvalStatus', 'Approval', 'status')],
    rows: ({ db }) => db.bankTxns.map((t) => ({ ...t, credit: t.direction === 'Credit' ? t.amount : 0, debit: t.direction === 'Debit' ? t.amount : 0 })), totals: ['credit', 'debit'] },
  { id: 'expense-summary', name: 'Expense summary by category', category: 'Finance', description: 'Approved vehicle expenses by category.', roles: AV, filters: ['date', 'vehicle'],
    columns: [col('category', 'Category'), col('count', 'Entries', 'num'), col('amount', 'Amount', 'inr')],
    rows: ({ db }) => Object.entries(groupBy(db.expenses.filter((e) => e.status === 'Approved'), (e) => e.category)).map(([k, l]) => ({ id: k, category: k, count: l.length, amount: sumBy(l, (e) => e.amount), _dates: l.map((e) => e.date) })), totals: ['amount'] },
  { id: 'expense-register', name: 'Expense register', category: 'Finance', description: 'All expense entries.', roles: AV, filters: ['date', 'vehicle', 'vendor'],
    columns: [col('expenseCode', 'Expense'), col('date', 'Date', 'date'), col('vehicle', 'Vehicle'), col('category', 'Category'), col('description', 'Description'), col('amount', 'Amount', 'inr'), col('status', 'Status', 'status')],
    rows: ({ db, name }) => db.expenses.map((e) => ({ ...e, vehicle: name.vehicle(e.vehicleId) })), totals: ['amount'] },
  { id: 'salary-payments', name: 'Salary payments', category: 'Finance', description: 'Salary debits posted to bank.', roles: A, filters: ['date'],
    columns: [col('date', 'Date', 'date'), col('reference', 'Reference'), col('category', 'Category'), col('paymentMode', 'Mode'), col('amount', 'Amount', 'inr')],
    rows: ({ db }) => db.bankTxns.filter((t) => t.type === 'Driver Salary Payment'), totals: ['amount'] },

  // ---------------- Maintenance & Inventory ----------------
  { id: 'maintenance-history', name: 'Maintenance history', category: 'Maintenance & Inventory', description: 'Jobs with labour and parts cost.', roles: AV, filters: ['date', 'vehicle', 'vendor'],
    columns: [col('requestCode', 'Request'), col('date', 'Date', 'date'), col('vehicle', 'Vehicle'), col('type', 'Type'), col('workshop', 'Workshop'), col('labour', 'Labour', 'inr'), col('parts', 'Parts', 'inr'), col('total', 'Total', 'inr'), col('status', 'Status', 'status')],
    rows: ({ db, name }) => db.maintenance.map((m) => ({ ...m, date: m.requestDate, vehicle: name.vehicle(m.vehicleId), workshop: db.workshops.find((w) => w.id === m.workshopId)?.name ?? '—', labour: m.actualCost, parts: partsCost(m), total: maintenanceTotal(m) })), totals: ['labour', 'parts', 'total'] },
  { id: 'maintenance-cost', name: 'Maintenance cost by vehicle', category: 'Maintenance & Inventory', description: 'Completed maintenance cost per vehicle.', roles: AV, filters: ['vendor'],
    columns: [col('reg', 'Vehicle'), col('jobs', 'Jobs', 'num'), col('cost', 'Cost', 'inr')],
    rows: ({ db }) => db.vehicles.map((v) => { const l = db.maintenance.filter((m) => m.vehicleId === v.id && m.status === 'Completed'); return { id: v.id, vehicleId: v.id, vendorId: v.vendorId, reg: v.regNumber, jobs: l.length, cost: sumBy(l, maintenanceTotal) }; }).filter((r) => r.jobs), totals: ['cost'] },
  { id: 'stock-summary', name: 'Stock summary & valuation', category: 'Maintenance & Inventory', description: 'Items with stock, reorder level and value.', roles: A, filters: [],
    columns: [col('sku', 'SKU'), col('name', 'Item'), col('category', 'Category'), col('availableStock', 'Available', 'num'), col('reorderLevel', 'Reorder at', 'num'), col('unitCost', 'Unit cost', 'inr'), col('value', 'Value', 'inr'), col('state', 'Status', 'status')],
    rows: ({ db }) => db.inventoryItems.map((i) => ({ ...i, value: stockValue(i), state: i.availableStock <= 0 ? 'Out of Stock' : isLowStock(i) ? 'Low Stock' : 'In Stock' })), totals: ['value'] },
  { id: 'stock-movements', name: 'Stock movement register', category: 'Maintenance & Inventory', description: 'Stock in / out / transfer / adjustment.', roles: A, filters: ['date'],
    columns: [col('txnCode', 'Txn'), col('date', 'Date', 'date'), col('item', 'Item'), col('type', 'Type'), col('qty', 'Qty', 'num'), col('reference', 'Reference')],
    rows: ({ db }) => db.stockTxns.map((t) => ({ ...t, item: db.inventoryItems.find((i) => i.id === t.itemId)?.name ?? '—' })) },
  { id: 'purchase-orders', name: 'Purchase orders', category: 'Maintenance & Inventory', description: 'Requisitions and purchase orders by status.', roles: A, filters: ['date'],
    columns: [col('poNumber', 'Number'), col('date', 'Date', 'date'), col('supplier', 'Supplier'), col('total', 'Total', 'inr'), col('status', 'Status', 'status')],
    rows: ({ db }) => db.purchaseOrders.map((p) => ({ ...p, supplier: db.suppliers.find((s) => s.id === p.supplierId)?.name ?? '—', total: poTotal(p) })), totals: ['total'] },
];

export const REPORT_CATEGORIES = [...new Set(REPORTS.map((r) => r.category))];
