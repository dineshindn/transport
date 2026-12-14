import type { Attachment, BaseRecord, HistoryEntry, ID, ActiveStatus } from './common';
import type { BillingCategory } from './fleet';

export interface Customer extends BaseRecord {
  customerCode: string;
  companyName: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  gst: string;
  billingAddress: string;
  paymentTermsDays: number;
  contractStart: string;
  contractEnd: string;
  status: ActiveStatus;
}

export interface CustomerContract extends BaseRecord {
  contractNumber: string;
  customerId: ID;
  startDate: string;
  endDate: string;
  serviceType: string;
  vehicleCategories: string;
  nightCharge: number;
  waitingChargePerHour: number;
  additionalCharges: string;
  paymentTermsDays: number;
  gstRate: number;
  attachment?: Attachment;
  status: 'Draft' | 'Active' | 'Expired';
}

export interface RateCard extends BaseRecord {
  customerId: ID;
  contractId: ID;
  category: BillingCategory;
  baseRate: number;
  includedKm: number;
  extraKmRate: number;
  extraHourRate: number;
  nightCharge: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  customPricing?: string;
  status: ActiveStatus;
}

export type RequisitionStatus = 'Pending' | 'Approved' | 'Rejected' | 'Vehicle Allocated' | 'Driver Allocated' | 'Scheduled' | 'Completed' | 'Cancelled';
export const REQUISITION_FLOW: RequisitionStatus[] = ['Pending', 'Approved', 'Vehicle Allocated', 'Driver Allocated', 'Scheduled', 'Completed'];

export interface Requisition extends BaseRecord {
  reqCode: string;
  requisitionFor: string;
  customerId: ID | null;
  routeId: ID | null;
  vehicleType: BillingCategory;
  from: string;
  to: string;
  pickupPoint: string;
  date: string;
  timeFrom: string;
  timeTo: string;
  toleranceMin: number;
  passengers: number;
  drivenBy: 'Company Driver' | 'Vendor Driver' | 'Self Driven';
  purpose: string;
  details: string;
  requestedBy: string;
  status: RequisitionStatus;
  vehicleId: ID | null;
  driverId: ID | null;
  tripId: ID | null;
  history: HistoryEntry[];
}

export type TripStatus = 'Draft' | 'Uploaded' | 'Pending Validation' | 'Validation Failed' | 'Approved' | 'Assigned' | 'In Progress' | 'Completed' | 'Cancelled' | 'Invoiced';
export const TRIP_STATUSES: TripStatus[] = ['Draft', 'Uploaded', 'Pending Validation', 'Validation Failed', 'Approved', 'Assigned', 'In Progress', 'Completed', 'Cancelled', 'Invoiced'];

export interface Trip extends BaseRecord {
  tripCode: string;
  date: string;
  customerId: ID;
  contractId: ID | null;
  routeId: ID | null;
  vehicleId: ID | null;
  driverId: ID | null;
  vendorId: ID | null;
  pickup: string;
  drop: string;
  startTime: string;
  endTime: string;
  passengers: number;
  distanceKm: number;
  tripType: 'Pickup' | 'Drop' | 'Ad-hoc' | 'Outstation';
  billingCategory: BillingCategory;
  customerRate: number;
  vendorRate: number;
  driverIncentive: number;
  status: TripStatus;
  validationStatus: 'Valid' | 'Invalid' | 'Pending';
  /** Vendor acceptance of the assigned trip (used for settlements) */
  acceptance: 'Accepted' | 'Rejected' | 'Pending';
  invoiceId: ID | null;
  settlementId: ID | null;
  source: 'Manual' | 'Upload' | 'Requisition';
  uploadId?: ID;
  validationErrors?: string[];
  /** Driver app: passenger boarding state keyed by manifest passenger id */
  boarding?: Record<string, BoardingState>;
  startedAt?: string;
  completedAt?: string;
  startOdometer?: number;
  endOdometer?: number;
  /** Index of the stop the vehicle last reached (driver app, simulated GPS) */
  currentStop?: number;
  checklist?: string[];
}

export type BoardingState = 'Waiting' | 'Boarded' | 'No-show' | 'Dropped';

export interface TripUpload extends BaseRecord {
  fileName: string;
  customerId: ID;
  uploadedAt: string;
  uploadedBy: string;
  total: number;
  valid: number;
  invalid: number;
  duplicates: number;
  missing: number;
  imported: number;
}
