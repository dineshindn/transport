import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';

export function EmptyState({ title = 'No records found', description, action, icon }: { title?: string; description?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
      <div className="mb-3 rounded-full bg-gray-100 p-3 text-gray-400 [&_svg]:h-6 [&_svg]:w-6">{icon ?? <Inbox />}</div>
      <p className="text-sm font-medium text-gray-800">{title}</p>
      {description && <p className="mt-1 max-w-sm text-xs text-gray-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
