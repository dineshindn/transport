let counter = 0;
export function uid(prefix = 'id'): string {
  counter = (counter + 1) % 1e6;
  return `${prefix}-${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);
export const sumBy = <T,>(arr: T[], f: (t: T) => number) => arr.reduce((a, t) => a + (f(t) || 0), 0);
export function groupBy<T>(arr: T[], key: (t: T) => string): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  for (const t of arr) (out[key(t)] ??= []).push(t);
  return out;
}
export function indexBy<T extends { id: string }>(arr: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const t of arr) out[t.id] = t;
  return out;
}
