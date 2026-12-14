import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from '@/utils/cn';

const tones = {
  brand: 'bg-brand-50 text-brand-700',
  green: 'bg-emerald-50 text-emerald-700', blue: 'bg-blue-50 text-blue-700', amber: 'bg-amber-50 text-amber-700',
  red: 'bg-red-50 text-red-700', violet: 'bg-violet-50 text-violet-700', gray: 'bg-gray-100 text-gray-700', sky: 'bg-sky-50 text-sky-700',
};
const strokes = { brand: '#F15A24', green: '#059669', blue: '#2563eb', amber: '#d97706', red: '#dc2626', violet: '#7c3aed', gray: '#6b7280', sky: '#0284c7' };
export type StatTone = keyof typeof tones;

export interface StatCardProps {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  tone?: StatTone;
  hint?: ReactNode;
  to?: string;
  /** % change vs previous period */
  delta?: number | null;
  /** true when a falling number is good (costs, pending items) */
  invertDelta?: boolean;
  /** small trend line (oldest → newest) */
  spark?: number[];
}

function Sparkline({ data, color }: { data: number[]; color: string }) {
  if (data.length < 2) return null;
  const w = 84, h = 26;
  const min = Math.min(...data), max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - 2 - ((v - min) / span) * (h - 4)}`).join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className="overflow-visible">
      <polyline points={`0,${h} ${pts} ${w},${h}`} fill={color} opacity={0.08} stroke="none" />
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function StatCard({ label, value, icon, tone = 'brand', hint, to, delta, invertDelta, spark }: StatCardProps) {
  const good = delta != null && (invertDelta ? delta <= 0 : delta >= 0);
  const body = (
    <div className={cn('flex h-full flex-col justify-between gap-2 rounded-xl border border-gray-200 bg-white p-4 shadow-sm', to && 'transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium uppercase tracking-wide text-gray-500">{label}</p>
          <p className="mt-1.5 truncate text-xl font-semibold tabular-nums text-gray-900">{value}</p>
        </div>
        {icon && <div className={cn('rounded-lg p-2 [&_svg]:h-5 [&_svg]:w-5', tones[tone])}>{icon}</div>}
      </div>
      {(hint || delta != null || spark) && (
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0 text-xs text-gray-500">
            {delta != null && Number.isFinite(delta) && (
              <span className={cn('mr-1.5 inline-flex items-center gap-0.5 rounded px-1 py-0.5 font-medium', good ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')}>
                {delta >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}{Math.abs(delta).toFixed(0)}%
              </span>
            )}
            {hint && <span className="truncate">{hint}</span>}
          </div>
          {spark && <Sparkline data={spark} color={strokes[tone]} />}
        </div>
      )}
    </div>
  );
  return to ? <Link to={to} className="block h-full">{body}</Link> : body;
}

export function StatGrid({ children, cols = 4 }: { children: ReactNode; cols?: 3 | 4 | 5 | 6 }) {
  const c = { 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-6' }[cols];
  return <div className={cn('mb-5 grid grid-cols-2 gap-3 md:grid-cols-3', c)}>{children}</div>;
}

/** % change helper for KPI deltas (null when there is no baseline). */
export const pctChange = (now: number, prev: number) => (prev ? ((now - prev) / Math.abs(prev)) * 100 : null);

/**
 * % change vs the previous month. While `month` is still running, the previous month is
 * scaled to the same number of elapsed days, so a half-finished month isn't shown as a drop.
 */
export function paceChange(now: number, prev: number, month: string, today = new Date()): number | null {
  const [y, m] = month.split('-').map(Number);
  const isOpen = today.getFullYear() === y && today.getMonth() + 1 === m;
  if (!isOpen) return pctChange(now, prev);
  const prevDays = new Date(y, m - 1, 0).getDate(); // days in previous month
  return pctChange(now, prev * Math.min(1, today.getDate() / prevDays));
}
