import { Check, X } from 'lucide-react';
import { cn } from '@/utils/cn';

/** Horizontal workflow / stepper visual */
export function WorkflowSteps({ steps, current, failed }: { steps: readonly string[]; current: number; failed?: boolean }) {
  return (
    <ol className="flex w-full flex-wrap items-center gap-y-3">
      {steps.map((s, i) => {
        const done = i < current || (i === current && current === steps.length - 1 && !failed);
        const active = i === current && !done;
        return (
          <li key={s} className="flex flex-1 items-center gap-2 min-w-[120px]">
            <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold',
              done ? 'border-brand-600 bg-brand-600 text-white' : active ? (failed ? 'border-red-500 bg-red-50 text-red-600' : 'border-brand-600 bg-white text-brand-700') : 'border-gray-300 bg-white text-gray-400')}>
              {done ? <Check className="h-4 w-4" /> : active && failed ? <X className="h-4 w-4" /> : i + 1}
            </span>
            <span className={cn('text-xs font-medium', done || active ? 'text-gray-900' : 'text-gray-400')}>{s}</span>
            {i < steps.length - 1 && <span className={cn('mx-1 hidden h-0.5 flex-1 sm:block', i < current ? 'bg-brand-500' : 'bg-gray-200')} />}
          </li>
        );
      })}
    </ol>
  );
}
