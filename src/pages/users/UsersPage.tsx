import { KeyRound, Lock, Unlock, UserCog } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useLookups } from '@/hooks/useLookups';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { Badge } from '@/components/ui/badge';
import { Notice } from '@/components/common/Notice';
import { ROLES, ROLE_LABELS, type AppUser, type Role } from '@/types';
import { fmtDateTime } from '@/utils/formatting';

export default function UsersPage() {
  const { db, run } = useData();
  const L = useLookups();
  const linkName = (u: AppUser) => (!u.linkedId ? '—' : u.linkedType === 'driver' ? L.driverName(u.linkedId) : u.linkedType === 'vendor' ? L.vendorName(u.linkedId) : L.employees[u.linkedId]?.name ?? '—');
  const linkOpts = [
    ...db.employees.map((e) => ({ value: `employee:${e.id}`, label: `Employee · ${e.name}` })),
    ...db.drivers.map((d) => ({ value: `driver:${d.id}`, label: `Driver · ${d.name}` })),
    ...db.vendors.map((v) => ({ value: `vendor:${v.id}`, label: `Vendor · ${v.name}` })),
  ];

  return (
    <EntityPage
      collection="users"
      module="users"
      title="User Management"
      singular="User"
      icon={<UserCog />}
      description="System users linked to employees, drivers or vendors, with a role that controls module and action permissions."
      beforeTable={<Notice className="mb-4">Authentication is simulated in this prototype – use the role switcher in the top bar to experience each role. Passwords are never stored.</Notice>}
      code={{ field: 'userCode', key: 'user', pad: 3 }}
      defaults={{ status: 'Active', lastLogin: '' }}
      fields={() => [
        { name: 'name', label: 'Full name', required: true },
        { name: 'email', label: 'Email (login)', type: 'email', required: true },
        { name: 'mobile', label: 'Mobile', type: 'tel', required: true },
        { name: 'role', label: 'Role', type: 'select', required: true, options: ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] })) },
        { name: 'link', label: 'Linked record', type: 'select', options: [{ value: '', label: 'None' }, ...linkOpts], span: 2, help: 'Vendor users must link to a vendor; driver users to a driver.' },
        { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive', 'Locked'] },
      ]}
      toForm={(u) => ({ ...u, link: u.linkedId ? `${u.linkedType}:${u.linkedId}` : '' })}
      fromForm={(v) => {
        const [t, id] = String(v.link ?? '').split(':');
        return { name: String(v.name), email: String(v.email), mobile: String(v.mobile), role: v.role as Role, linkedType: (t || null) as AppUser['linkedType'], linkedId: id || null, status: v.status as AppUser['status'] };
      }}
      columns={[
        { key: 'name', header: 'User', cell: (u) => <div><p className="font-medium">{u.name}</p><p className="text-xs text-gray-500">{u.userCode} · {u.email}</p></div> },
        { key: 'mobile', header: 'Mobile' },
        { key: 'role', header: 'Role', cell: (u) => <Badge tone={u.role === 'superadmin' ? 'violet' : u.role === 'vendor' ? 'blue' : 'green'}>{ROLE_LABELS[u.role]}</Badge> },
        { key: 'link', header: 'Linked to', value: linkName, cell: (u) => <span>{linkName(u)} <span className="text-xs capitalize text-gray-500">{u.linkedType}</span></span> },
        { key: 'lastLogin', header: 'Last login', cell: (u) => (u.lastLogin ? fmtDateTime(u.lastLogin) : 'Never') },
        { key: 'status', header: 'Status', cell: (u) => <StatusBadge status={u.status} /> },
      ]}
      filters={[fieldFilter('role', 'Role', ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))), fieldFilter('status', 'Status', ['Active', 'Inactive', 'Locked'])]}
      stats={(r) => [
        { label: 'Users', value: r.length, icon: <UserCog /> },
        ...ROLES.map((role) => ({ label: ROLE_LABELS[role], value: r.filter((u) => u.role === role).length, tone: 'sky' as const })),
      ]}
      actions={[
        { label: 'Lock account', icon: <Lock />, permission: 'edit', danger: true, show: (u) => u.status === 'Active', onClick: (u) => { run((tx) => tx.update('users', u.id, { status: 'Locked' }, 'User locked')); toast.success('User locked'); } },
        { label: 'Unlock / activate', icon: <Unlock />, permission: 'edit', show: (u) => u.status !== 'Active', onClick: (u) => { run((tx) => tx.update('users', u.id, { status: 'Active', failedLogins: 0 }, 'User activated')); toast.success('User activated'); } },
        { label: 'Reset to demo password', icon: <KeyRound />, permission: 'edit', onClick: (u) => { run((tx) => tx.update('users', u.id, { password: undefined, failedLogins: 0 }, 'Password reset to demo default')); toast.success(`${u.name}: password reset to the demo default`); } },
      ]}
      rows={db.users}
    />
  );
}
