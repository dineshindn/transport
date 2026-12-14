import type { Attachment, BaseRecord, ID, ActiveStatus } from './common';

export type VehicleStatus = 'Available' | 'On Trip' | 'Reserved' | 'Under Maintenance' | 'Inactive' | 'Documents Expired' | 'Out of Service';
export const VEHICLE_STATUSES: VehicleStatus[] = ['Available', 'On Trip', 'Reserved', 'Under Maintenance', 'Inactive', 'Documents Expired', 'Out of Service'];

export type OwnershipType = 'Company Owned' | 'Vendor Owned' | 'Individual Owner' | 'Leased' | 'Rented' | 'Third Party Financed';
export const OWNERSHIP_TYPES: OwnershipType[] = ['Company Owned', 'Vendor Owned', 'Individual Owner', 'Leased', 'Rented', 'Third Party Financed'];

export type SeatCategory = '4S' | '6S' | '8S' | '12S' | '18S';
export const SEAT_CATEGORIES: SeatCategory[] = ['4S', '6S', '8S', '12S', '18S'];
export type BillingCategory = SeatCategory | 'Premium' | 'Luxury';
export const BILLING_CATEGORIES: BillingCategory[] = ['4S', '6S', '8S', '12S', '18S', 'Premium', 'Luxury'];

export interface Vehicle extends BaseRecord {
  vehicleCode: string;
  name: string;
  regNumber: string;
  brand: string;
  model: string;
  year: number;
  vehicleType: string;
  category: SeatCategory;
  seats: number;
  premium: boolean;
  luxury: boolean;
  fuelType: string;
  transmission: 'Manual' | 'Automatic';
  departmentId?: ID;
  rtoOffice: string;
  registrationDate: string;
  ownershipType: OwnershipType;
  ownerName: string;
  vendorId: ID | null;
  driverId: ID | null;
  alertContact: string;
  engineNumber: string;
  chassisNumber: string;
  colour: string;
  odometer: number;
  status: VehicleStatus;
  verificationStatus: 'Verified' | 'Pending' | 'Rejected';
  photos: Attachment[];
}

export type DocEntity = 'vehicle' | 'driver' | 'employee' | 'vendor';
export const VEHICLE_DOC_TYPES = ['RC Book', 'Insurance', 'Fitness Certificate', 'Pollution Certificate (PUC)', 'National / State Permit', 'Road Tax', 'Registration Documents', 'Other Legal Document'];
export const DRIVER_DOC_TYPES = ['Driving Licence', 'Identity Proof', 'Address Proof', 'Medical Fitness Certificate', 'Other Document'];
export const VENDOR_DOC_TYPES = ['PAN Card', 'GST Certificate', 'Business Registration', 'Cancelled Cheque', 'Agreement Copy'];

export interface RenewalEntry {
  docNumber: string;
  issueDate: string;
  expiryDate: string;
  amount: number;
  renewedOn: string;
}

export interface ComplianceDocument extends BaseRecord {
  docType: string;
  docNumber: string;
  entityType: DocEntity;
  entityId: ID;
  vendorId: ID | null;
  issuingAuthority: string;
  issueDate: string;
  expiryDate: string;
  amount: number;
  chargePaid: number;
  insurer?: string;
  coverageType?: string;
  attachment?: Attachment;
  renewalHistory: RenewalEntry[];
  verification: 'Verified' | 'Pending' | 'Rejected';
  remarks?: string;
}

export interface RouteStop {
  name: string;
  type: 'Pickup' | 'Drop';
}

export interface RouteMaster extends BaseRecord {
  routeCode: string;
  name: string;
  start: string;
  destination: string;
  description: string;
  distanceKm: number;
  durationMin: number;
  stops: RouteStop[];
  status: ActiveStatus;
}

export interface PickupPoint extends BaseRecord {
  routeId: ID;
  startPoint: string;
  endPoint: string;
  requisitionFor: string;
  requestType: 'Pickup' | 'Drop' | 'Both';
  type: 'Regular' | 'Ad-hoc' | 'Shift Based';
  effectiveDate: string;
  status: ActiveStatus;
}

export type MaintenanceStatus = 'Requested' | 'Approved' | 'Scheduled' | 'In Progress' | 'Waiting for Parts' | 'Completed' | 'Rejected';
export const MAINTENANCE_STATUSES: MaintenanceStatus[] = ['Requested', 'Approved', 'Scheduled', 'In Progress', 'Waiting for Parts', 'Completed', 'Rejected'];
export const MAINTENANCE_TYPES = ['Preventive Maintenance', 'Scheduled Service', 'Engine Repair', 'Tyre Replacement', 'Battery Replacement', 'Brake Service', 'Oil Change', 'Accident Repair', 'General Repair', 'Breakdown Maintenance'];

export interface PartUsage {
  itemId: ID;
  qty: number;
  unitCost: number;
  issuedOn: string;
}

export interface MaintenanceJob extends BaseRecord {
  requestCode: string;
  vehicleId: ID;
  driverId: ID | null;
  vendorId: ID | null;
  requestDate: string;
  type: string;
  description: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  odometer: number;
  workshopId: ID | null;
  estimatedCost: number;
  actualCost: number;
  startDate: string;
  completionDate: string;
  nextServiceDate: string;
  nextServiceOdometer: number;
  invoice?: Attachment;
  status: MaintenanceStatus;
  requestedBy: string;
  parts: PartUsage[];
}

export interface Workshop extends BaseRecord {
  name: string;
  contactPerson: string;
  phone: string;
  city: string;
  specialization: string;
  status: ActiveStatus;
}

export interface InventoryItem extends BaseRecord {
  sku: string;
  name: string;
  category: string;
  description: string;
  unit: string;
  openingStock: number;
  availableStock: number;
  minStock: number;
  reorderLevel: number;
  unitCost: number;
  supplierId: ID | null;
  warehouse: string;
  status: ActiveStatus;
}

export type StockTxnType = 'In' | 'Out' | 'Transfer' | 'Return' | 'Adjustment';
export interface StockTxn extends BaseRecord {
  txnCode: string;
  date: string;
  itemId: ID;
  type: StockTxnType;
  /** Signed effect on available stock (+ in, - out, 0 for transfer) */
  qty: number;
  unitCost: number;
  fromWarehouse?: string;
  toWarehouse?: string;
  reference: string;
  maintenanceId?: ID;
  poId?: ID;
  remarks?: string;
  by: string;
}

export interface Supplier extends BaseRecord {
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  gst: string;
  city: string;
  status: ActiveStatus;
}

export interface POLine {
  itemId: ID;
  qty: number;
  unitCost: number;
}

export type POStatus = 'Requisition' | 'Approved' | 'Ordered' | 'Received' | 'Rejected';
export interface PurchaseOrder extends BaseRecord {
  poNumber: string;
  supplierId: ID;
  date: string;
  lines: POLine[];
  status: POStatus;
  remarks?: string;
}

export interface FuelLog extends BaseRecord {
  vehicleId: ID;
  driverId: ID | null;
  fuelType: string;
  date: string;
  quantity: number;
  rate: number;
  amount: number;
  odometer: number;
  station: string;
  paymentMode: string;
  receipt?: Attachment;
}

export const EXPENSE_TYPES = ['Fuel', 'Toll', 'Parking', 'Maintenance', 'Insurance', 'Taxes', 'Permits', 'Other'];
export interface Expense extends BaseRecord {
  expenseCode: string;
  date: string;
  vehicleId: ID | null;
  vendorId: ID | null;
  category: string;
  amount: number;
  paymentMode: string;
  reference: string;
  description: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  /** Expense claims raised from the driver / vendor portals */
  driverId?: ID | null;
  tripId?: ID | null;
  submittedBy?: 'Company' | 'Driver' | 'Vendor';
  receipt?: Attachment;
  /** true when someone paid out of pocket and must be reimbursed */
  reimbursable?: boolean;
  reimbursementStatus?: 'Not applicable' | 'Pending' | 'Paid';
  reimbursedOn?: string;
  bankTxnId?: ID;
  rejectionReason?: string;
}

export const DRIVER_EXPENSE_CATEGORIES = ['Toll', 'Parking', 'Fuel top-up', 'Food allowance', 'Vehicle wash', 'Minor repair', 'Permit / entry fee', 'Other'];

export const INCIDENT_TYPES = ['Traffic Challan', 'Accident', 'Vehicle Damage', 'Driver Penalty', 'Repair Cost', 'Insurance Claim'];
export interface Incident extends BaseRecord {
  incidentCode: string;
  vehicleId: ID;
  driverId: ID | null;
  vendorId: ID | null;
  date: string;
  type: string;
  description: string;
  amount: number;
  responsibility: 'Company' | 'Driver' | 'Vendor' | 'Third Party' | 'Insurance';
  documents: Attachment[];
  approvalStatus: 'Pending' | 'Approved' | 'Rejected';
  recoveryStatus: 'Not Applicable' | 'Pending' | 'Recovered' | 'Waived';
  recoveredIn?: string;
}
