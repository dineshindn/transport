import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CheckSquare, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { DataTable, fieldFilter } from '@/components/tables/DataTable';
import { ApprovalActions } from '@/components/common/ApprovalActions';
import { Badge } from '@/components/ui/badge';
import { APPROVAL_TYPES, getApprovals, type ApprovalItem } from '@/services/mock/approvals';
import { fmtDate, inr } from '@/utils/formatting';
import { groupBy } from '@/utils/id';

export default function ApprovalsPage() {
  const { db, run } = useData();
  const { can } = usePermissions();
  const items = useMemo(() => getApprovals(db).filter((a) => can(a.module, 'approve') || can(a.module, 'reject')), [db, can]);
  const byType = groupBy(items, (i) => i.type);
  const top = Object.entries(byType).sort((a, b) => b[1].length - a[1].length).slice(0, 5);

  const act = (item: ApprovalItem, approve: boolean, reason = '') => {
    run((tx) => (approve ? item.approve(tx) : item.reject(tx, reason)));
    toast.success(`${item.type} ${approve ? 'approved' : 'rejected'}: ${item.title}`);
  };

  return (
    <div>
      <PageHeader title="Approval Centre" description="One reusable approval framework for onboarding, contracts, requisitions, maintenance, expenses, advances, payroll, settlements, commissions, attendance, leave and financial transactions." icon={<CheckSquare />} />
      <StatGrid cols={6}>
        <StatCard label="Total pending" value={items.length} icon={<CheckSquare />} tone="red" />
        {top.map(([type, list]) => <StatCard key={type} label={type} value={list.length} tone="amber" />)}
      </StatGrid>
      <DataTable<ApprovalItem>
        data={items}
        pageSize={25}
        exportName="pending-approvals"
        filters={[fieldFilter('type', 'Approval type', APPROVAL_TYPES.filter((t) => byType[t]).map((t) => t))]}
        columns={[
          { key: 'type', header: 'Type', cell: (r) => <Badge tone="violet">{r.type}</Badge> },
          { key: 'title', header: 'Request', cell: (r) => <div><p className="font-medium text-gray-900">{r.title}</p><p className="max-w-md truncate text-xs text-gray-500">{r.subtitle}</p></div>, value: (r) => `${r.title} ${r.subtitle}` },
          { key: 'amount', header: 'Amount', align: 'right', value: (r) => r.amount ?? '', cell: (r) => (r.amount !== undefined ? inr(r.amount) : '—') },
          { key: 'date', header: 'Date', cell: (r) => fmtDate(r.date) },
          { key: 'link', header: '', sortable: false, exportable: false, cell: (r) => <Link to={r.link} className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline">Open <ExternalLink className="h-3 w-3" /></Link> },
        ]}
        rowActions={(r) => <ApprovalActions module={r.module} label={r.type.toLowerCase()} onApprove={() => act(r, true)} onReject={(reason) => act(r, false, reason)} />}
        emptyTitle="All caught up – no pending approvals"
      />
    </div>
  );
}
