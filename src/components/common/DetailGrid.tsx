import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export function DetailGrid({ items, cols = 3 }: { items: { label: string; value: ReactNode; span?: boolean }[]; cols?: 2 | 3 | 4 }) {
  const c = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' }[cols];
  return (
    <dl className={cn('grid grid-cols-1 gap-x-6 gap-y-3', c)}>
      {items.map((it) => (
        <div key={it.label} className={cn('min-w-0', it.span && 'sm:col-span-full')}>
          <dt className="text-xs font-medium text-gray-500">{it.label}</dt>
          <dd className="mt-0.5 break-words text-sm text-gray-900">{it.value === '' || it.value === null || it.value === undefined ? '—' : it.value}</dd>
        </div>
      ))}
    </dl>
  );
}
