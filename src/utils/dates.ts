import { addDays, addMonths, endOfMonth, format, getDaysInMonth, parseISO, startOfMonth } from 'date-fns';

export const iso = (d: Date) => format(d, 'yyyy-MM-dd');
export const todayISO = () => iso(new Date());
export const nowISO = () => new Date().toISOString();
export const monthKey = (d: Date | string) => format(typeof d === 'string' ? parseISO(d) : d, 'yyyy-MM');
export const currentMonth = () => monthKey(new Date());

export function shiftMonth(month: string, delta: number): string {
  return monthKey(addMonths(parseISO(`${month}-01`), delta));
}

export function monthRange(month: string): { from: string; to: string; days: number } {
  const start = parseISO(`${month}-01`);
  return { from: iso(startOfMonth(start)), to: iso(endOfMonth(start)), days: getDaysInMonth(start) };
}

export function datesOfMonth(month: string): string[] {
  const { days } = monthRange(month);
  const start = parseISO(`${month}-01`);
  return Array.from({ length: days }, (_, i) => iso(addDays(start, i)));
}

export function inRange(date: string, from?: string, to?: string): boolean {
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
}

export function lastMonths(n: number, endMonth = currentMonth()): string[] {
  return Array.from({ length: n }, (_, i) => shiftMonth(endMonth, i - n + 1));
}

export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let d = parseISO(from);
  const end = parseISO(to);
  while (d <= end) {
    out.push(iso(d));
    d = addDays(d, 1);
  }
  return out;
}

export function hoursBetween(clockIn: string, clockOut: string): number {
  if (!clockIn || !clockOut) return 0;
  const [h1, m1] = clockIn.split(':').map(Number);
  const [h2, m2] = clockOut.split(':').map(Number);
  let mins = h2 * 60 + m2 - (h1 * 60 + m1);
  if (mins < 0) mins += 24 * 60;
  return Math.round((mins / 60) * 100) / 100;
}
