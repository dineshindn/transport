import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface BaseProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function Dialog({ open, onOpenChange, title, description, children, footer, className }: BaseProps) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-gray-900/40 backdrop-blur-[1px] animate-in" />
        <D.Content className={cn('fixed left-1/2 top-1/2 z-50 flex max-h-[90vh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl bg-white shadow-xl focus:outline-none', className)}>
          <div className="flex items-start justify-between border-b border-gray-100 px-5 py-4">
            <div>
              <D.Title className="text-base font-semibold text-gray-900">{title}</D.Title>
              {description ? <D.Description className="mt-1 text-sm text-gray-500">{description}</D.Description> : <D.Description className="sr-only">Dialog</D.Description>}
            </div>
            <D.Close className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Close"><X className="h-4 w-4" /></D.Close>
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-gray-100 px-5 py-3">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Right-hand side drawer used for complex data entry and detail views */
export function Sheet({ open, onOpenChange, title, description, children, footer, className, size = 'md' }: BaseProps & { size?: 'md' | 'lg' | 'xl' }) {
  const width = size === 'xl' ? 'max-w-5xl' : size === 'lg' ? 'max-w-3xl' : 'max-w-xl';
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-gray-900/30" />
        <D.Content className={cn('fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-white shadow-2xl focus:outline-none', width, className)}>
          <div className="flex items-start justify-between border-b border-gray-200 px-5 py-4">
            <div>
              <D.Title className="text-base font-semibold text-gray-900">{title}</D.Title>
              {description ? <D.Description className="mt-1 text-sm text-gray-500">{description}</D.Description> : <D.Description className="sr-only">Panel</D.Description>}
            </div>
            <D.Close className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Close"><X className="h-5 w-5" /></D.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-gray-200 bg-gray-50 px-5 py-3">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
