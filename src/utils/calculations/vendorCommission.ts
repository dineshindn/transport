import type { Slab, Trip, VendorContract } from '@/types';
import { sumBy } from '@/utils/id';

export interface CommissionResult {
  gross: number;
  lines: { label: string; amount: number }[];
  note: string;
}

const fmt = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export function slabAmount(count: number, slabs: Slab[]): { amount: number; parts: string[] } {
  let amount = 0;
  const parts: string[] = [];
  for (const sl of [...slabs].sort((a, b) => a.from - b.from)) {
    const upper = sl.to ?? Infinity;
    const n = Math.max(0, Math.min(count, upper) - sl.from + 1);
    if (n > 0) {
      amount += n * sl.rate;
      parts.push(`${n} × ${fmt(sl.rate)} (slab ${sl.from}-${sl.to ?? '∞'})`);
    }
  }
  return { amount, parts };
}

/** Vendor payable is ALWAYS calculated from the vendor contract – never from driver salary. */
export function computeVendorCommission(contract: VendorContract, acceptedTrips: Trip[]): CommissionResult {
  const n = acceptedTrips.length;
  const lines: { label: string; amount: number }[] = [];
  let note = '';
  switch (contract.model) {
    case 'Fixed Per Trip':
      lines.push({ label: `${n} accepted trips × ${fmt(contract.rate)}`, amount: n * contract.rate });
      note = `Fixed ${fmt(contract.rate)} per accepted trip`;
      break;
    case 'Percentage':
    case 'Revenue Sharing': {
      const revenue = sumBy(acceptedTrips, (t) => t.customerRate);
      lines.push({ label: `${contract.percentage}% of trip revenue ${fmt(revenue)}`, amount: Math.round((revenue * contract.percentage) / 100) });
      note = `${contract.model} at ${contract.percentage}%`;
      break;
    }
    case 'Monthly Rental': {
      const vehicles = contract.vehicleId ? 1 : new Set(acceptedTrips.map((t) => t.vehicleId)).size || 1;
      lines.push({ label: `${vehicles} vehicle(s) × monthly rental ${fmt(contract.rate)}`, amount: vehicles * contract.rate });
      note = 'Fixed monthly rental per vehicle';
      break;
    }
    case 'Per Kilometre': {
      const km = sumBy(acceptedTrips, (t) => t.distanceKm);
      lines.push({ label: `${km} km × ${fmt(contract.rate)}`, amount: Math.round(km * contract.rate) });
      note = `${fmt(contract.rate)} per km`;
      break;
    }
    case 'Per Day': {
      const days = new Set(acceptedTrips.map((t) => `${t.vehicleId}|${t.date}`)).size;
      lines.push({ label: `${days} vehicle-days × ${fmt(contract.rate)}`, amount: days * contract.rate });
      note = `${fmt(contract.rate)} per vehicle per working day`;
      break;
    }
    case 'Slab Based': {
      const s = slabAmount(n, contract.slabs);
      lines.push({ label: s.parts.join(' + ') || 'No trips', amount: s.amount });
      note = 'Slab-based per-trip rates';
      break;
    }
    case 'Customized':
      lines.push({ label: 'Customized agreement amount', amount: contract.rate });
      note = 'Customized agreement';
      break;
  }
  if (contract.additionalCharges > 0) lines.push({ label: 'Contracted additional charges', amount: contract.additionalCharges });
  if (contract.minTrips > 0 && n < contract.minTrips) note += ` · Minimum commitment ${contract.minTrips} trips not met (${n})`;
  return { gross: sumBy(lines, (l) => l.amount), lines, note };
}
