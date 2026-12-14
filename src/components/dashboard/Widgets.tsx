import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Card, CardHeader } from '@/components/ui/card';

export interface WidgetRow {
  key: string;
  primary: ReactNode;
  secondary?: ReactNode;
  right?: ReactNode;
  to?: string;
}

export function ListWidget({ title, rows, link, empty = 'Nothing pending', description }: { title: string; rows: WidgetRow[]; link?: string; empty?: string; description?: string }) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader title={title} description={description} actions={link ? <Link to={link} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">View all <ArrowRight className="h-3 w-3" /></Link> : undefined} />
      <ul className="flex-1 divide-y divide-gray-100">
        {rows.length === 0 && <li className="px-4 py-6 text-center text-sm text-gray-500">{empty}</li>}
        {rows.map((r) => {
          const inner = (
            <div className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-gray-800">{r.primary}</div>
                {r.secondary && <div className="truncate text-xs text-gray-500">{r.secondary}</div>}
              </div>
              {r.right && <div className="shrink-0 text-right text-sm">{r.right}</div>}
            </div>
          );
          return <li key={r.key}>{r.to ? <Link to={r.to} className="block hover:bg-gray-50">{inner}</Link> : inner}</li>;
        })}
      </ul>
    </Card>
  );
}
