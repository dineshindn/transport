import { fmtDateTime, fmtDate } from '@/utils/formatting';

export interface TimelineItem {
  date: string;
  title: string;
  by?: string;
  details?: string;
}

export function ActivityTimeline({ items, empty = 'No activity yet' }: { items: TimelineItem[]; empty?: string }) {
  if (!items.length) return <p className="py-4 text-sm text-gray-500">{empty}</p>;
  return (
    <ol className="relative space-y-4 border-l border-gray-200 pl-5">
      {items.map((it, i) => (
        <li key={i} className="relative">
          <span className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-500 ring-1 ring-brand-200" />
          <p className="text-sm font-medium text-gray-900">{it.title}</p>
          <p className="text-xs text-gray-500">{it.date.length > 10 ? fmtDateTime(it.date) : fmtDate(it.date)}{it.by ? ` · ${it.by}` : ''}</p>
          {it.details && <p className="mt-0.5 text-xs text-gray-600">{it.details}</p>}
        </li>
      ))}
    </ol>
  );
}
