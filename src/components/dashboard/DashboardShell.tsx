import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, LayoutGrid, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { StatCard, type StatCardProps } from '@/components/common/StatCard';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/dialog';
import { Segmented } from '@/components/ui/tabs';
import { cn } from '@/utils/cn';

export type WidgetSize = 'sm' | 'md' | 'lg' | 'full';
export interface KpiDef extends StatCardProps { id: string; defaultHidden?: boolean }
export interface WidgetDef { id: string; title: string; size?: WidgetSize; defaultHidden?: boolean; render: () => ReactNode }

interface Layout { kpiOrder: string[]; kpiHidden: string[]; wOrder: string[]; wHidden: string[]; sizes: Record<string, WidgetSize>; kpiCols: 4 | 5 | 6; density: 'comfortable' | 'compact' }

const SIZE_CLASS: Record<WidgetSize, string> = { sm: 'xl:col-span-4', md: 'xl:col-span-6', lg: 'xl:col-span-8', full: 'xl:col-span-12' };
const SIZE_LABEL: Record<WidgetSize, string> = { sm: '⅓', md: '½', lg: '⅔', full: 'Full' };
const COLS = { 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-6' } as const;

function defaults(kpis: KpiDef[], widgets: WidgetDef[], kpiCols: 4 | 5 | 6): Layout {
  return {
    kpiOrder: kpis.map((k) => k.id), kpiHidden: kpis.filter((k) => k.defaultHidden).map((k) => k.id),
    wOrder: widgets.map((w) => w.id), wHidden: widgets.filter((w) => w.defaultHidden).map((w) => w.id),
    sizes: Object.fromEntries(widgets.map((w) => [w.id, w.size ?? 'md'])), kpiCols, density: 'comfortable',
  };
}

/** keeps saved order but adds new / drops removed items */
function reconcile(saved: string[], current: string[]) {
  return [...saved.filter((id) => current.includes(id)), ...current.filter((id) => !saved.includes(id))];
}

/**
 * Customisable dashboard: KPI cards and widgets can be shown/hidden, reordered and resized.
 * The layout is saved per user and dashboard in localStorage.
 */
export function DashboardShell({ dashKey, hero, toolbar, kpis, widgets, kpiCols = 6 }: { dashKey: string; hero?: ReactNode; toolbar?: ReactNode; kpis: KpiDef[]; widgets: WidgetDef[]; kpiCols?: 4 | 5 | 6 }) {
  const { userId } = useAuth();
  const storageKey = `mjt-dash-${userId ?? 'anon'}-${dashKey}`;
  const base = useMemo(() => defaults(kpis, widgets, kpiCols), [kpis, widgets, kpiCols]);
  const [layout, setLayout] = useState<Layout>(() => {
    try { const raw = localStorage.getItem(storageKey); if (raw) return { ...base, ...(JSON.parse(raw) as Partial<Layout>) }; } catch { /* ignore */ }
    return base;
  });
  const [open, setOpen] = useState(false);
  useEffect(() => { try { localStorage.setItem(storageKey, JSON.stringify(layout)); } catch { /* ignore */ } }, [layout, storageKey]);

  const kpiIds = reconcile(layout.kpiOrder, kpis.map((k) => k.id));
  const wIds = reconcile(layout.wOrder, widgets.map((w) => w.id));
  const kpiMap = Object.fromEntries(kpis.map((k) => [k.id, k]));
  const wMap = Object.fromEntries(widgets.map((w) => [w.id, w]));
  const shownKpis = kpiIds.filter((id) => !layout.kpiHidden.includes(id));
  const shownW = wIds.filter((id) => !layout.wHidden.includes(id));
  const gap = layout.density === 'compact' ? 'gap-2' : 'gap-4';

  const move = (list: 'kpiOrder' | 'wOrder', ids: string[], id: string, dir: -1 | 1) => {
    const i = ids.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    const next = [...ids];
    [next[i], next[j]] = [next[j], next[i]];
    setLayout((l) => ({ ...l, [list]: next }));
  };
  const toggle = (list: 'kpiHidden' | 'wHidden', id: string) => setLayout((l) => ({ ...l, [list]: l[list].includes(id) ? l[list].filter((x) => x !== id) : [...l[list], id] }));

  return (
    <div>
      {hero}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {toolbar}
        <Button variant="outline" size="sm" className="ml-auto" onClick={() => setOpen(true)}><SlidersHorizontal /> Customize</Button>
      </div>
      {shownKpis.length > 0 && (
        <div className={cn('mb-5 grid grid-cols-2 md:grid-cols-3', COLS[layout.kpiCols], layout.density === 'compact' ? 'gap-2' : 'gap-3')}>
          {shownKpis.map((id) => { const { id: _id, defaultHidden: _d, ...k } = kpiMap[id]; return <StatCard key={id} {...k} />; })}
        </div>
      )}
      <div className={cn('grid grid-cols-1 xl:grid-cols-12', gap)}>
        {shownW.map((id) => <div key={id} className={cn('min-w-0', SIZE_CLASS[layout.sizes[id] ?? wMap[id].size ?? 'md'])}>{wMap[id].render()}</div>)}
      </div>
      {shownKpis.length === 0 && shownW.length === 0 && <p className="rounded-xl border border-dashed border-gray-300 p-10 text-center text-sm text-gray-500">Everything is hidden. Use <b>Customize</b> to add cards and widgets.</p>}

      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="Customize dashboard"
        description="Show, hide, reorder and resize. Saved for your account on this device."
        footer={<><Button variant="outline" onClick={() => setLayout(base)}><RotateCcw /> Reset to default</Button><Button onClick={() => setOpen(false)}>Done</Button></>}
      >
        <div className="space-y-6">
          <section className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Layout</h4>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="text-gray-600">KPI cards per row</span>
              <Segmented value={String(layout.kpiCols) as '4' | '5' | '6'} onChange={(v) => setLayout((l) => ({ ...l, kpiCols: Number(v) as 4 | 5 | 6 }))} options={[{ value: '4', label: '4' }, { value: '5', label: '5' }, { value: '6', label: '6' }]} />
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="text-gray-600">Density</span>
              <Segmented value={layout.density} onChange={(v) => setLayout((l) => ({ ...l, density: v }))} options={[{ value: 'comfortable', label: 'Comfortable' }, { value: 'compact', label: 'Compact' }]} />
            </div>
          </section>
          <section>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">KPI cards ({shownKpis.length}/{kpiIds.length})</h4>
            <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
              {kpiIds.map((id, i) => { const hidden = layout.kpiHidden.includes(id); return (
                <li key={id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                  <button type="button" onClick={() => toggle('kpiHidden', id)} className={hidden ? 'text-gray-300' : 'text-brand-600'} aria-label={hidden ? `Show ${kpiMap[id].label}` : `Hide ${kpiMap[id].label}`}>{hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                  <span className={cn('flex-1 truncate', hidden && 'text-gray-400 line-through')}>{kpiMap[id].label}</span>
                  <button type="button" disabled={i === 0} onClick={() => move('kpiOrder', kpiIds, id, -1)} className="rounded p-1 text-gray-400 hover:bg-gray-100 disabled:opacity-30" aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></button>
                  <button type="button" disabled={i === kpiIds.length - 1} onClick={() => move('kpiOrder', kpiIds, id, 1)} className="rounded p-1 text-gray-400 hover:bg-gray-100 disabled:opacity-30" aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></button>
                </li>
              ); })}
            </ul>
          </section>
          <section>
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500"><LayoutGrid className="h-3.5 w-3.5" />Widgets ({shownW.length}/{wIds.length})</h4>
            <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
              {wIds.map((id, i) => { const hidden = layout.wHidden.includes(id); const size = layout.sizes[id] ?? wMap[id].size ?? 'md'; return (
                <li key={id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                  <button type="button" onClick={() => toggle('wHidden', id)} className={hidden ? 'text-gray-300' : 'text-brand-600'} aria-label={hidden ? `Show ${wMap[id].title}` : `Hide ${wMap[id].title}`}>{hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                  <span className={cn('flex-1 truncate', hidden && 'text-gray-400 line-through')}>{wMap[id].title}</span>
                  <select aria-label={`Width of ${wMap[id].title}`} value={size} onChange={(e) => setLayout((l) => ({ ...l, sizes: { ...l.sizes, [id]: e.target.value as WidgetSize } }))} className="rounded border border-gray-200 px-1 py-0.5 text-xs">
                    {(Object.keys(SIZE_LABEL) as WidgetSize[]).map((s) => <option key={s} value={s}>{SIZE_LABEL[s]}</option>)}
                  </select>
                  <button type="button" disabled={i === 0} onClick={() => move('wOrder', wIds, id, -1)} className="rounded p-1 text-gray-400 hover:bg-gray-100 disabled:opacity-30" aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></button>
                  <button type="button" disabled={i === wIds.length - 1} onClick={() => move('wOrder', wIds, id, 1)} className="rounded p-1 text-gray-400 hover:bg-gray-100 disabled:opacity-30" aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></button>
                </li>
              ); })}
            </ul>
          </section>
        </div>
      </Sheet>
    </div>
  );
}

/** Gradient welcome banner used at the top of every dashboard. */
export function DashboardHero({ greeting, title, subtitle, actions, highlights }: { greeting?: string; title: string; subtitle?: ReactNode; actions?: ReactNode; highlights?: { label: string; value: ReactNode; tone?: 'ok' | 'warn' | 'bad' }[] }) {
  const h = new Date().getHours();
  const hello = greeting ?? (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');
  return (
    <div className="relative mb-5 overflow-hidden rounded-2xl bg-gradient-to-br from-brand-500 via-brand-700 to-ink p-5 text-white shadow-sm">
      <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10" />
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-brand-100">{hello},</p>
          <h1 className="text-2xl font-semibold">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-brand-50/90">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2 [&_button]:border-white/30 [&_button]:bg-white/10 [&_button]:text-white [&_button:hover]:bg-white/20">{actions}</div>}
      </div>
      {highlights && highlights.length > 0 && (
        <div className="relative mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {highlights.map((x) => (
            <div key={x.label} className="rounded-xl bg-white/10 px-3 py-2 backdrop-blur-sm">
              <p className="text-[11px] uppercase tracking-wide text-brand-100">{x.label}</p>
              <p className={cn('text-lg font-semibold', x.tone === 'bad' ? 'text-red-100' : x.tone === 'warn' ? 'text-amber-100' : 'text-white')}>{x.value}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
