import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Mail, MailOpen, AlertTriangle, Info, CheckCircle2, XCircle } from 'lucide-react';
import { useNotifications } from '@/hooks/useNotifications';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Segmented } from '@/components/ui/tabs';
import { Select } from '@/components/ui/input';
import { EmptyState } from '@/components/common/EmptyState';
import { fmtDate } from '@/utils/formatting';
import { cn } from '@/utils/cn';

const ICON = { info: <Info className="text-sky-600" />, warning: <AlertTriangle className="text-amber-600" />, danger: <XCircle className="text-red-600" />, success: <CheckCircle2 className="text-brand-600" /> };

export default function NotificationsPage() {
  const { list, unread, markRead, markUnread } = useNotifications();
  const nav = useNavigate();
  const [view, setView] = useState<'all' | 'unread' | 'read'>('all');
  const [cat, setCat] = useState('');
  const cats = [...new Set(list.map((n) => n.category))];
  const shown = list.filter((n) => (view === 'all' || (view === 'unread' ? !n.read : n.read)) && (!cat || n.category === cat));

  return (
    <div>
      <PageHeader title="Notifications" description={`${unread} unread · generated from expiry rules, stock levels, pending work and payment events (mock – no SMS / email / WhatsApp is sent)`} icon={<Bell />}
        actions={unread > 0 && <Button onClick={() => markRead(list.map((n) => n.id))}><CheckCheck /> Mark all as read</Button>} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented value={view} onChange={setView} options={[{ value: 'all', label: `All (${list.length})` }, { value: 'unread', label: `Unread (${unread})` }, { value: 'read', label: 'Read' }]} />
        <Select className="w-60" value={cat} onChange={(e) => setCat(e.target.value)} placeholder="All categories" options={cats} aria-label="Category" />
      </div>
      <Card>
        {shown.length === 0 ? <EmptyState title="No notifications" /> : (
          <ul className="divide-y divide-gray-100">
            {shown.map((n) => (
              <li key={n.id} className={cn('flex items-start gap-3 px-4 py-3', !n.read && 'bg-brand-50/40')}>
                <div className="mt-0.5 [&_svg]:h-5 [&_svg]:w-5">{ICON[n.type]}</div>
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { markRead([n.id]); nav(n.link); }}>
                  <p className={cn('text-sm', n.read ? 'text-gray-700' : 'font-semibold text-gray-900')}>{n.title}</p>
                  <p className="text-sm text-gray-600">{n.message}</p>
                  <p className="mt-0.5 text-xs text-gray-400">{n.category} · {fmtDate(n.at)}</p>
                </button>
                <Button variant="ghost" size="iconSm" aria-label={n.read ? 'Mark unread' : 'Mark read'} title={n.read ? 'Mark unread' : 'Mark read'} onClick={() => (n.read ? markUnread(n.id) : markRead([n.id]))}>{n.read ? <Mail /> : <MailOpen />}</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
