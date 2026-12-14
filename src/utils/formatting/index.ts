import { format, parseISO, isValid, differenceInCalendarDays } from 'date-fns';

const inrFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 0 });
const inrFmt2 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const numFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

/** ₹1,10,000 style Indian currency formatting */
export function inr(value: number | null | undefined, decimals = false): string {
  const v = Number(value ?? 0);
  const sign = v < 0 ? '-' : '';
  return `${sign}₹${(decimals ? inrFmt2 : inrFmt).format(Math.abs(v))}`;
}

/** Compact Indian notation: ₹1.2 L, ₹3.4 Cr */
export function inrCompact(value: number): string {
  const v = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (v >= 1e7) return `${sign}₹${(v / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `${sign}₹${(v / 1e5).toFixed(2)} L`;
  if (v >= 1e3) return `${sign}₹${(v / 1e3).toFixed(1)} K`;
  return inr(value);
}

export function num(value: number | null | undefined): string {
  return numFmt.format(Number(value ?? 0));
}

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const d = typeof value === 'string' ? parseISO(value) : value;
  return isValid(d) ? d : null;
}

/** 08 Dec 2026 */
export function fmtDate(value: string | Date | null | undefined): string {
  const d = toDate(value);
  return d ? format(d, 'dd MMM yyyy') : '—';
}

export function fmtDateTime(value: string | Date | null | undefined): string {
  const d = toDate(value);
  return d ? format(d, 'dd MMM yyyy, hh:mm a') : '—';
}

/** '2026-11' -> 'Nov 2026' */
export function fmtMonth(month: string | null | undefined): string {
  if (!month) return '—';
  const d = toDate(`${month}-01`);
  return d ? format(d, 'MMM yyyy') : month;
}

export function daysUntil(value: string): number {
  const d = toDate(value);
  return d ? differenceInCalendarDays(d, new Date()) : 0;
}

export function maskAccount(acc: string | null | undefined): string {
  if (!acc) return '—';
  const clean = acc.replace(/\s/g, '');
  return `XXXX XXXX ${clean.slice(-4)}`;
}

export function initials(name: string): string {
  return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
}

export function titleCase(s: string): string {
  return s.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()).trim();
}
