import type { Incident, Settlement, SettlementAdjustment, Trip, VendorContract } from '@/types';
import { sumBy } from '@/utils/id';
import { computeVendorCommission } from './vendorCommission';

export function settlementTripStats(trips: Trip[]) {
  const assigned = trips.filter((t) => !['Draft', 'Uploaded', 'Pending Validation', 'Validation Failed'].includes(t.status));
  const accepted = assigned.filter((t) => t.acceptance === 'Accepted' && (t.status === 'Completed' || t.status === 'Invoiced'));
  const rejected = assigned.filter((t) => t.acceptance === 'Rejected');
  return { assigned, accepted, rejected };
}

export interface SettlementDraft {
  assignedTrips: number;
  acceptedTrips: number;
  rejectedTrips: number;
  tripIds: string[];
  gross: number;
  calcNote: string;
  adjustments: SettlementAdjustment[];
  net: number;
  commissionLines: { label: string; amount: number }[];
}

/**
 * Builds a vendor settlement from accepted trips (not yet settled) and APPROVED adjustments only.
 * Independent of customer invoicing and driver payroll.
 */
export function buildSettlement(contract: VendorContract, vendorTrips: Trip[], approvedIncidents: Incident[]): SettlementDraft {
  const unsettled = vendorTrips.filter((t) => !t.settlementId);
  const { assigned, accepted, rejected } = settlementTripStats(unsettled);
  const comm = computeVendorCommission(contract, accepted);
  const adjustments: SettlementAdjustment[] = approvedIncidents
    .filter((i) => i.responsibility === 'Vendor' && i.approvalStatus === 'Approved' && i.recoveryStatus === 'Pending')
    .map((i) => ({ label: `${i.type} – ${i.incidentCode}`, amount: -Math.abs(i.amount), sourceId: i.id }));
  if (contract.approvedDeductions > 0) adjustments.push({ label: 'Contract approved deductions', amount: -contract.approvedDeductions });
  const net = comm.gross + sumBy(adjustments, (a) => a.amount);
  return {
    assignedTrips: assigned.length, acceptedTrips: accepted.length, rejectedTrips: rejected.length,
    tripIds: accepted.map((t) => t.id), gross: comm.gross, calcNote: comm.note, adjustments, net, commissionLines: comm.lines,
  };
}

export const settlementPaid = (s: Settlement) => sumBy(s.payments, (p) => p.amount);
export const settlementOutstanding = (s: Settlement) => Math.max(0, s.net - settlementPaid(s));
