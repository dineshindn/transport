import type { Invoice, InvoiceLine, RateCard, Trip } from '@/types';
import { daysUntil } from '@/utils/formatting';
import { sumBy } from '@/utils/id';

/** Pick the rate card effective on the given date (latest effectiveFrom wins). */
export function findRateCard(cards: RateCard[], customerId: string, category: string, date: string): RateCard | undefined {
  return cards
    .filter((c) => c.status === 'Active' && c.customerId === customerId && c.category === category && c.effectiveFrom <= date && (!c.effectiveTo || date <= c.effectiveTo))
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
}

export function isNightTrip(startTime: string): boolean {
  const h = Number((startTime || '00:00').split(':')[0]);
  return h >= 22 || h < 6;
}

export interface TripCharge {
  base: number;
  extraKm: number;
  extraKmAmount: number;
  night: number;
  total: number;
}

export function tripCharge(trip: Pick<Trip, 'distanceKm' | 'startTime'>, card: RateCard): TripCharge {
  const extraKm = Math.max(0, trip.distanceKm - card.includedKm);
  const extraKmAmount = Math.round(extraKm * card.extraKmRate);
  const night = isNightTrip(trip.startTime) ? card.nightCharge : 0;
  return { base: card.baseRate, extraKm, extraKmAmount, night, total: card.baseRate + extraKmAmount + night };
}

export interface InvoiceBuild {
  lines: InvoiceLine[];
  tripIds: string[];
  missingRate: Trip[];
}

/**
 * Builds invoice lines from trips. Each trip is priced with the rate card effective on the TRIP date,
 * so a mid-month rate change produces separate lines with their own rates.
 */
export function buildInvoiceLines(trips: Trip[], cards: RateCard[]): InvoiceBuild {
  const groups = new Map<string, { card: RateCard; trips: Trip[]; extraKm: number; extraAmt: number; nightCount: number }>();
  const missingRate: Trip[] = [];
  for (const t of trips) {
    const card = findRateCard(cards, t.customerId, t.billingCategory, t.date);
    if (!card) { missingRate.push(t); continue; }
    const c = tripCharge(t, card);
    const g = groups.get(card.id) ?? { card, trips: [], extraKm: 0, extraAmt: 0, nightCount: 0 };
    g.trips.push(t);
    g.extraKm += c.extraKm;
    g.extraAmt += c.extraKmAmount;
    if (c.night) g.nightCount++;
    groups.set(card.id, g);
  }
  const lines: InvoiceLine[] = [];
  for (const g of [...groups.values()].sort((a, b) => a.card.category.localeCompare(b.card.category) || a.card.effectiveFrom.localeCompare(b.card.effectiveFrom))) {
    const dates = g.trips.map((t) => t.date).sort();
    const span = `${dates[0]} to ${dates[dates.length - 1]}`;
    lines.push({ description: `${g.card.category} trips (${span}) – rate effective ${g.card.effectiveFrom}`, category: g.card.category, qty: g.trips.length, rate: g.card.baseRate, amount: g.trips.length * g.card.baseRate, rateCardId: g.card.id });
    if (g.extraKm > 0) lines.push({ description: `${g.card.category} extra kilometres`, category: g.card.category, qty: g.extraKm, rate: g.card.extraKmRate, amount: g.extraAmt, rateCardId: g.card.id });
    if (g.nightCount > 0) lines.push({ description: `${g.card.category} night charges`, category: g.card.category, qty: g.nightCount, rate: g.card.nightCharge, amount: g.nightCount * g.card.nightCharge, rateCardId: g.card.id });
  }
  return { lines, tripIds: [...groups.values()].flatMap((g) => g.trips.map((t) => t.id)), missingRate };
}

export function invoiceTotals(lines: InvoiceLine[], taxRate: number) {
  const subtotal = sumBy(lines, (l) => l.amount);
  const tax = Math.round((subtotal * taxRate) / 100);
  return { subtotal, tax, total: subtotal + tax };
}

export const invoicePaid = (inv: Invoice) => sumBy(inv.payments, (p) => p.amount);
export const invoiceCredited = (inv: Invoice) => sumBy(inv.credits, (c) => c.amount);
export const invoiceOutstanding = (inv: Invoice) =>
  inv.status === 'Cancelled' || inv.status === 'Draft' ? 0 : Math.max(0, inv.total - invoicePaid(inv) - invoiceCredited(inv));

export function invoiceStatusAfterPayment(inv: Invoice): Invoice['status'] {
  const due = inv.total - invoicePaid(inv) - invoiceCredited(inv);
  if (due <= 0) return 'Paid';
  if (invoicePaid(inv) > 0 || invoiceCredited(inv) > 0) return 'Partially Paid';
  return 'Approved';
}

export function ageingBucket(inv: Invoice): string {
  if (invoiceOutstanding(inv) <= 0) return 'Settled';
  const overdue = -daysUntil(inv.dueDate);
  if (overdue <= 0) return 'Not Due';
  if (overdue <= 30) return '1-30 days';
  if (overdue <= 60) return '31-60 days';
  if (overdue <= 90) return '61-90 days';
  return '90+ days';
}
export const AGEING_BUCKETS = ['Not Due', '1-30 days', '31-60 days', '61-90 days', '90+ days'];
