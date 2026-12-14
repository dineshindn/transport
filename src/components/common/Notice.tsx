import type { ReactNode } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { cn } from '@/utils/cn';

export function Notice({ children, tone = 'info', className }: { children: ReactNode; tone?: 'info' | 'warning' | 'danger' | 'success'; className?: string }) {
  const styles = {
    info: 'border-sky-200 bg-sky-50 text-sky-800', warning: 'border-amber-200 bg-amber-50 text-amber-900',
    danger: 'border-red-200 bg-red-50 text-red-800', success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  }[tone];
  return (
    <div className={cn('flex items-start gap-2 rounded-lg border px-3 py-2 text-sm', styles, className)}>
      {tone === 'info' || tone === 'success' ? <Info className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
      <div>{children}</div>
    </div>
  );
}

export function StatutoryNotice() {
  return (
    <Notice tone="warning">
      PF, ESI, Professional Tax and other statutory figures use <b>illustrative, configurable demo settings</b>. They are not legally verified and must be validated by a payroll professional before real payroll use.
    </Notice>
  );
}
