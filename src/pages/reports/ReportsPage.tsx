import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, ChevronRight, Search } from 'lucide-react';
import { useScope } from '@/hooks/useScope';
import { PageHeader } from '@/components/common/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { REPORTS, REPORT_CATEGORIES } from './reportDefs';

export default function ReportsPage() {
  const { role } = useScope();
  const [q, setQ] = useState('');
  const list = REPORTS.filter((r) => r.roles.includes(role) && (!q || `${r.name} ${r.description} ${r.category}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div>
      <PageHeader title="Reports Centre" description={`${list.length} reports with filters, search, sorting, pagination, CSV export and print.`} icon={<BarChart3 />}
        actions={<div className="relative w-72"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" /><Input className="pl-8" placeholder="Find a report…" value={q} onChange={(e) => setQ(e.target.value)} /></div>} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {REPORT_CATEGORIES.map((c) => {
          const items = list.filter((r) => r.category === c);
          if (!items.length) return null;
          return (
            <Card key={c}>
              <CardHeader title={c} description={`${items.length} report(s)`} />
              <CardBody className="p-0">
                <ul className="divide-y divide-gray-100">
                  {items.map((r) => (
                    <li key={r.id}>
                      <Link to={`/reports/${r.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-gray-50">
                        <div className="min-w-0"><p className="text-sm font-medium text-gray-800">{r.name}</p><p className="truncate text-xs text-gray-500">{r.description}</p></div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
