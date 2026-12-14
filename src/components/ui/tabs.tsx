import { useState, type ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface TabDef {
  key: string;
  label: ReactNode;
  content: ReactNode;
  hidden?: boolean;
}

export function Tabs({ tabs, initial, onChange, className }: { tabs: TabDef[]; initial?: string; onChange?: (k: string) => void; className?: string }) {
  const visible = tabs.filter((t) => !t.hidden);
  const [active, setActive] = useState(initial ?? visible[0]?.key);
  const current = visible.find((t) => t.key === active) ?? visible[0];
  return (
    <div className={className}>
      <div className="-mx-1 mb-4 flex gap-1 overflow-x-auto border-b border-gray-200 px-1">
        {visible.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => { setActive(t.key); onChange?.(t.key); }}
            className={cn('whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors', current?.key === t.key ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500 hover:text-gray-800')}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div>{current?.content}</div>
    </div>
  );
}

/** Small segmented control */
export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)} className={cn('rounded-md px-3 py-1 text-xs font-medium', value === o.value ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
