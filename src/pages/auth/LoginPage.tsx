import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { BarChart3, Eye, EyeOff, Handshake, IdCard, Loader2, LogIn, MapPinned, ShieldCheck, Truck, UserCog, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { Button } from '@/components/ui/button';
import { Checkbox, Input, Label } from '@/components/ui/input';
import { authenticate, MAX_FAILED_LOGINS, passwordOf, sessionFor } from '@/services/mock/auth';
import { DEMO_PASSWORD } from '@/data/mock/seed';
import type { AppUser, AuditLog } from '@/types';
import { ROLE_LABELS } from '@/types';

const FEATURES = [
  { icon: MapPinned, title: 'Live trip operations', text: 'Requisitions, rosters, pickup & drop maps' },
  { icon: Wallet, title: 'Payroll & settlements', text: 'Driver salaries, vendor payouts, advances' },
  { icon: Truck, title: 'Fleet compliance', text: 'Documents, maintenance, fuel & expenses' },
  { icon: BarChart3, title: 'Reports & dashboards', text: '50+ reports with role-based access' },
];

export default function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const { db, run } = useData();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (isAuthenticated) return <Navigate to={params.get('next') || '/'} replace />;

  const audit = (u: AppUser, action: string) => run((tx) => {
    tx.create('auditLogs', { at: new Date().toISOString(), user: u.name, role: u.role, action, module: 'Auth', recordId: u.id, recordLabel: `${u.userCode} · ${u.email}` } as AuditLog, false);
  });

  const doLogin = (loginId: string, password: string) => {
    setError('');
    setBusy(true);
    // small delay so the button state is visible (simulated network round trip)
    setTimeout(() => {
      const res = authenticate(db, loginId, password);
      setBusy(false);
      if (!res.ok) {
        setError(res.error);
        if (res.user && res.error === 'Incorrect password.') {
          const u = res.user;
          const failed = (u.failedLogins ?? 0) + 1;
          const lock = failed >= MAX_FAILED_LOGINS;
          run((tx) => tx.update('users', u.id, { failedLogins: failed, status: lock ? 'Locked' : u.status }, false));
          audit(u, lock ? 'Account locked (failed logins)' : 'Failed login');
          setError(lock ? 'Too many failed attempts – the account is now locked. Ask a superadmin to unlock it.' : `Incorrect password. ${MAX_FAILED_LOGINS - failed} attempt(s) left before the account is locked.`);
        }
        return;
      }
      const u = res.user;
      run((tx) => tx.update('users', u.id, { lastLogin: new Date().toISOString(), failedLogins: 0 }, false));
      audit(u, 'Logged in');
      login(sessionFor(u), remember);
      toast.success(`Welcome, ${u.name}`);
      nav(params.get('next') || '/', { replace: true });
    }, 350);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!id.trim() || !pw) { setError('Enter your email / user ID and password.'); return; }
    doLogin(id, pw);
  };

  const demo = [
    { label: ROLE_LABELS.superadmin, icon: UserCog, user: db.users.find((u) => u.id === 'usr-0'), text: 'Full access – operations, HR, finance' },
    { label: ROLE_LABELS.vendor, icon: Handshake, user: db.users.find((u) => u.role === 'vendor' && u.linkedId === 'ven-1'), text: 'ABC Travels vendor portal' },
    { label: ROLE_LABELS.driver, icon: IdCard, user: db.users.find((u) => u.role === 'driver' && u.linkedId === 'drv-1'), text: 'Ramesh Kumar – driver app' },
  ];

  return (
    <div className="flex min-h-screen bg-gray-50">
      <aside className="relative hidden w-[46%] overflow-hidden bg-gradient-to-br from-brand-500 via-brand-700 to-ink p-10 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-white/5" />
        <div className="relative flex items-center gap-3">
          <div className="rounded-xl bg-white px-3 py-2 shadow-lg"><img src="/karunadu-logo.png" alt="Karunadu Services Private Limited" className="h-10 w-auto" /></div>
          <div><p className="text-xl font-bold leading-tight">Karunadu Ops</p><p className="text-sm text-brand-100">Fleet & Operations Management</p></div>
        </div>
        <div className="mt-auto max-w-md">
          <h1 className="text-3xl font-semibold leading-tight">Run every trip, driver and payout from one place.</h1>
          <p className="mt-3 text-brand-100">One portal for the operations team, partner vendors and drivers – each sees exactly what they need.</p>
          <ul className="mt-8 space-y-4">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex items-start gap-3">
                <div className="rounded-lg bg-white/15 p-2"><f.icon className="h-5 w-5" /></div>
                <div><p className="font-medium">{f.title}</p><p className="text-sm text-brand-100">{f.text}</p></div>
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-10 text-xs text-brand-100/80">Frontend prototype · mock data stored in this browser</p>
      </aside>

      <main className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-3 lg:hidden"><img src="/karunadu-logo.png" alt="Karunadu Services Private Limited" className="h-9 w-auto" /><span className="rounded-md bg-ink px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">Ops</span></div>
          <h2 className="text-2xl font-semibold text-gray-900">Sign in</h2>
          <p className="mt-1 text-sm text-gray-500">Use your username, work email, mobile number or user ID.</p>

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <div>
              <Label htmlFor="login-id">Username / email / mobile</Label>
              <Input id="login-id" autoComplete="username" autoFocus value={id} onChange={(e) => setId(e.target.value)} placeholder="e.g. dinesh" />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="login-pw">Password</Label>
                <button type="button" className="text-xs font-medium text-brand-700 hover:underline" onClick={() => toast.info('Demo only – in production a reset link would be sent to your registered email.')}>Forgot password?</button>
              </div>
              <div className="relative">
                <Input id="login-pw" type={show ? 'text' : 'password'} autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} className="pr-10" />
                <button type="button" className="absolute right-2 top-2 text-gray-400 hover:text-gray-600" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
              </div>
            </div>
            <Checkbox checked={remember} onChange={setRemember} label="Keep me signed in on this device" />
            {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <Button type="submit" className="w-full" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <LogIn />} Sign in</Button>
          </form>

          <div className="mt-8">
            <div className="flex items-center gap-3 text-xs text-gray-400"><span className="h-px flex-1 bg-gray-200" />Demo accounts<span className="h-px flex-1 bg-gray-200" /></div>
            <div className="mt-3 grid gap-2">
              {demo.map((d) => d.user && (
                <button key={d.label} type="button" disabled={busy} onClick={() => { const u = d.user!; const login = u.username ?? u.email; setId(login); setPw(passwordOf(u)); doLogin(login, passwordOf(u)); }}
                  className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-3 text-left transition hover:border-brand-300 hover:shadow-sm disabled:opacity-60">
                  <div className="rounded-lg bg-brand-50 p-2 text-brand-700"><d.icon className="h-5 w-5" /></div>
                  <div className="min-w-0 flex-1"><p className="text-sm font-medium text-gray-900">{d.label} · {d.user.name}</p><p className="truncate text-xs text-gray-500">{d.text} · {d.user.username ?? d.user.email}</p></div>
                  <LogIn className="h-4 w-4 text-gray-400" />
                </button>
              ))}
            </div>
            <p className="mt-3 flex items-start gap-1.5 text-xs text-gray-500"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />Superadmin: <code className="rounded bg-gray-100 px-1">dinesh</code> / <code className="rounded bg-gray-100 px-1">Test@123</code>. All other seeded accounts (vendors, drivers) use <code className="rounded bg-gray-100 px-1">{DEMO_PASSWORD}</code>. {MAX_FAILED_LOGINS} wrong attempts lock an account.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
