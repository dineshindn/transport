import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, ShieldCheck, UserCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { PageHeader } from '@/components/common/PageHeader';
import { DetailGrid } from '@/components/common/DetailGrid';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Avatar } from '@/components/ui/misc';
import { passwordOf } from '@/services/mock/auth';
import { ROLE_LABELS } from '@/types';
import { fmtDateTime } from '@/utils/formatting';

export default function AccountPage() {
  const { userId, loginAt } = useAuth();
  const { db, run } = useData();
  const user = db.users.find((u) => u.id === userId);
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [err, setErr] = useState('');
  if (!user) return null;

  const linked = user.linkedType === 'vendor' ? { label: 'Vendor', name: db.vendors.find((v) => v.id === user.linkedId)?.name, to: `/vendors/${user.linkedId}` }
    : user.linkedType === 'driver' ? { label: 'Driver profile', name: db.drivers.find((d) => d.id === user.linkedId)?.name, to: `/drivers/${user.linkedId}` }
    : user.linkedType === 'employee' ? { label: 'Employee profile', name: db.employees.find((e) => e.id === user.linkedId)?.name, to: `/employees/${user.linkedId}` } : null;
  const activity = db.auditLogs.filter((a) => a.module === 'Auth' && a.recordId === user.id).slice(0, 10);

  const change = (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    if (f.current !== passwordOf(user)) return setErr('Current password is incorrect.');
    if (f.next.length < 8 || !/\d/.test(f.next) || !/[A-Za-z]/.test(f.next)) return setErr('New password must be at least 8 characters and contain letters and numbers.');
    if (f.next !== f.confirm) return setErr('New password and confirmation do not match.');
    if (f.next === f.current) return setErr('New password must be different from the current one.');
    run((tx) => tx.update('users', user.id, { password: f.next }, 'Changed password'));
    setF({ current: '', next: '', confirm: '' });
    toast.success('Password updated');
  };

  return (
    <div>
      <PageHeader title="My account" description="Profile, password and sign-in activity" icon={<UserCircle2 />} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Profile" />
          <CardBody>
            <div className="mb-4 flex items-center gap-3">
              <Avatar name={user.name} size="lg" />
              <div><p className="text-lg font-semibold text-gray-900">{user.name}</p><p className="text-sm text-gray-500">{ROLE_LABELS[user.role]} · {user.userCode}</p></div>
              <div className="ml-auto"><StatusBadge status={user.status} /></div>
            </div>
            <DetailGrid items={[
              { label: 'Email (login)', value: user.email },
              { label: 'Mobile', value: user.mobile },
              { label: 'Role', value: ROLE_LABELS[user.role] },
              { label: linked?.label ?? 'Linked record', value: linked ? <Link className="text-brand-700 hover:underline" to={linked.to}>{linked.name}</Link> : '—' },
              { label: 'This session started', value: loginAt ? fmtDateTime(loginAt) : '—' },
              { label: 'Last login', value: user.lastLogin ? fmtDateTime(user.lastLogin) : '—' },
            ]} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Change password" description="At least 8 characters with letters and numbers" />
          <CardBody>
            <form onSubmit={change} className="space-y-3">
              <div><Label htmlFor="pw-cur">Current password</Label><Input id="pw-cur" type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></div>
              <div><Label htmlFor="pw-new">New password</Label><Input id="pw-new" type="password" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></div>
              <div><Label htmlFor="pw-conf">Confirm new password</Label><Input id="pw-conf" type="password" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></div>
              {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
              <Button type="submit" className="w-full"><KeyRound /> Update password</Button>
              <p className="flex items-start gap-1.5 text-xs text-gray-500"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />Prototype only – passwords are kept in this browser's local storage, not on a server.</p>
            </form>
          </CardBody>
        </Card>
        <Card className="xl:col-span-3">
          <CardHeader title="Sign-in activity" />
          <ul className="divide-y divide-gray-100">
            {activity.length === 0 && <li className="px-4 py-6 text-center text-sm text-gray-500">No sign-in activity recorded yet</li>}
            {activity.map((a) => <li key={a.id} className="flex justify-between px-4 py-2.5 text-sm"><span className="font-medium text-gray-800">{a.action}</span><span className="text-gray-500">{fmtDateTime(a.at)}</span></li>)}
          </ul>
        </Card>
      </div>
    </div>
  );
}
