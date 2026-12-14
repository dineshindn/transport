import type { ReactNode } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Card, CardHeader } from '@/components/ui/card';
import { inrCompact } from '@/utils/formatting';

export const PALETTE = ['#F15A24', '#2b2b2b', '#059669', '#2563eb', '#f59e0b', '#8b5cf6', '#0ea5e9', '#64748b'];

type Row = Record<string, string | number>;
interface Series { key: string; label: string; color?: string }

export function ChartCard({ title, description, children, actions, height = 260 }: { title: string; description?: string; children: ReactNode; actions?: ReactNode; height?: number }) {
  return (
    <Card className="h-full">
      <CardHeader title={title} description={description} actions={actions} />
      <div className="p-3" style={{ height }}>{children}</div>
    </Card>
  );
}

const money = (v: number) => inrCompact(v);
const tooltipStyle = { fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' };

export function BarChartBox({ data, x, series, currency, stacked, horizontal }: { data: Row[]; x: string; series: Series[]; currency?: boolean; stacked?: boolean; horizontal?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ left: horizontal ? 20 : 0, right: 8, top: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
        {horizontal ? (
          <>
            <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={currency ? money : undefined} />
            <YAxis type="category" dataKey={x} tick={{ fontSize: 11 }} width={110} />
          </>
        ) : (
          <>
            <XAxis dataKey={x} tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={currency ? money : undefined} width={60} />
          </>
        )}
        <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => (currency ? inrCompact(v) : v)} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color ?? PALETTE[i]} radius={stacked ? 0 : [4, 4, 0, 0]} stackId={stacked ? 'a' : undefined} maxBarSize={36} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function LineChartBox({ data, x, series, currency, area }: { data: Row[]; x: string; series: Series[]; currency?: boolean; area?: boolean }) {
  const Chart = area ? AreaChart : LineChart;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <Chart data={data} margin={{ right: 8, top: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
        <XAxis dataKey={x} tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} tickFormatter={currency ? money : undefined} width={60} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => (currency ? inrCompact(v) : v)} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, i) => area
          ? <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color ?? PALETTE[i]} fill={s.color ?? PALETTE[i]} fillOpacity={0.15} strokeWidth={2} />
          : <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color ?? PALETTE[i]} strokeWidth={2} dot={{ r: 3 }} />)}
      </Chart>
    </ResponsiveContainer>
  );
}

export function DonutChartBox({ data, currency }: { data: { name: string; value: number }[]; currency?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="80%" paddingAngle={2}>
          {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => (currency ? inrCompact(v) : v)} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}
