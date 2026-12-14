import { History } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable, fieldFilter } from '@/components/tables/DataTable';
import { Badge } from '@/components/ui/badge';
import { ROLE_LABELS } from '@/types';
import { fmtDateTime } from '@/utils/formatting';

export default function AuditLogPage() {
  const { db } = useData();
  const modules = [...new Set(db.auditLogs.map((a) => a.module))].sort();
  const users = [...new Set(db.auditLogs.map((a) => a.user))].sort();
  return (
    <div>
      <PageHeader title="Audit Log" description="Every create, update, delete, approval, rejection, payment and settings change made in the demo, with previous and new values." icon={<History />} />
      <DataTable
        data={db.auditLogs}
        exportName="audit-log"
        pageSize={20}
        printable
        initialSort={{ key: 'at', desc: true }}
        dateFilter={{ value: (a) => a.at.slice(0, 10) }}
        searchPlaceholder="Search action, record, user…"
        columns={[
          { key: 'at', header: 'Date & time', cell: (a) => <span className="whitespace-nowrap">{fmtDateTime(a.at)}</span> },
          { key: 'user', header: 'User', cell: (a) => <div><p>{a.user}</p><p className="text-xs text-gray-500">{ROLE_LABELS[a.role]}</p></div> },
          { key: 'module', header: 'Module', cell: (a) => <Badge tone="blue">{a.module}</Badge> },
          { key: 'action', header: 'Action' },
          { key: 'recordLabel', header: 'Record', className: 'max-w-[220px] truncate' },
          { key: 'prev', header: 'Previous value', className: 'max-w-[220px] truncate text-xs text-gray-500' },
          { key: 'next', header: 'New value', className: 'max-w-[220px] truncate text-xs text-gray-700' },
        ]}
        filters={[fieldFilter('module', 'Module', modules), fieldFilter('user', 'User', users), fieldFilter('role', 'Role', Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label })))]}
      />
    </div>
  );
}
