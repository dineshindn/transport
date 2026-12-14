import { useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, LogOut, Menu, RotateCcw, UserCircle2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { useNotifications } from '@/hooks/useNotifications';
import { DropdownMenu, type MenuItem } from '@/components/ui/dropdown';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/misc';
import { useDialogs } from '@/components/common/DialogsProvider';
import { ROLE_LABELS, type AuditLog } from '@/types';
import { GlobalSearch } from './GlobalSearch';
import { fmtDateTime } from '@/utils/formatting';

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const nav = useNavigate();
  const { role, userId, loginAt, logout } = useAuth();
  const { db, actor, run, resetDemo } = useData();
  const { list, unread, markRead } = useNotifications();
  const { confirm } = useDialogs();
  const user = db.users.find((u) => u.id === userId);
  const subtitle = role === 'vendor' ? db.vendors.find((v) => v.id === user?.linkedId)?.name : role === 'driver' ? db.drivers.find((d) => d.id === user?.linkedId)?.driverCode : user?.userCode;

  const signOut = (msg = 'You have been signed out') => {
    if (user) run((tx) => { tx.create('auditLogs', { at: new Date().toISOString(), user: user.name, role: user.role, action: 'Logged out', module: 'Auth', recordId: user.id, recordLabel: `${user.userCode} · ${user.email}` } as AuditLog, false); });
    logout();
    nav('/login', { replace: true });
    toast.success(msg);
  };

  const items: (MenuItem | 'separator')[] = [
    { label: 'My account', icon: <UserCircle2 />, onClick: () => nav('/account') },
    { label: 'Switch account', icon: <Users />, onClick: () => signOut('Signed out – choose another account') },
  ];
  if (role === 'superadmin') {
    items.push('separator', { label: 'Reset demo data', icon: <RotateCcw />, danger: true, onClick: async () => { if (await confirm({ title: 'Reset all demo data?', description: 'All changes saved in this browser will be replaced with fresh mock data. You will be signed out.', danger: true, confirmLabel: 'Reset' })) { resetDemo(); logout(); nav('/login', { replace: true }); toast.success('Demo data reset'); } } });
  }
  items.push('separator', { label: 'Log out', icon: <LogOut />, danger: true, onClick: () => signOut() });

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-gray-200 bg-white/95 px-4 backdrop-blur no-print">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onMenu} aria-label="Open menu"><Menu /></Button>
      <div className="hidden flex-1 md:block"><GlobalSearch /></div>
      <div className="flex-1 md:hidden" />

      <span className="hidden rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800 sm:inline">{ROLE_LABELS[role]} portal</span>

      <DropdownMenu
        trigger={
          <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
            <Bell />
            {unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">{unread > 99 ? '99+' : unread}</span>}
          </Button>
        }
        header={<div className="flex items-center justify-between px-2 py-1.5"><span className="text-xs font-semibold text-gray-700">Notifications</span>{unread > 0 && <button type="button" className="text-xs text-brand-700 hover:underline" onClick={() => markRead(list.map((n) => n.id))}>Mark all read</button>}</div>}
        items={[
          ...list.slice(0, 6).map((n) => ({ label: `${n.read ? '' : '● '}${n.title}: ${n.message}`.slice(0, 80), onClick: () => { markRead([n.id]); nav(n.link); } })),
          'separator' as const,
          { label: 'View all notifications', onClick: () => nav('/notifications') },
        ]}
      />

      <DropdownMenu
        trigger={
          <button type="button" className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-gray-100" aria-label="User menu">
            <Avatar name={user?.name ?? actor.name} size="sm" />
            <div className="hidden text-left leading-tight lg:block">
              <p className="max-w-[160px] truncate text-xs font-semibold text-gray-900">{user?.name ?? actor.name}</p>
              <p className="max-w-[160px] truncate text-[11px] text-gray-500">{ROLE_LABELS[role]}{subtitle ? ` · ${subtitle}` : ''}</p>
            </div>
            <ChevronDown className="hidden h-4 w-4 text-gray-400 lg:block" />
          </button>
        }
        header={<div className="px-2 py-1.5"><p className="truncate text-xs font-medium text-gray-700">{user?.email}</p><p className="text-[11px] text-gray-500">Signed in {loginAt ? fmtDateTime(loginAt) : ''}</p></div>}
        items={items}
      />
    </header>
  );
}
