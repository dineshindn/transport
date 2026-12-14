import { Suspense, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { Breadcrumbs } from '@/components/layout/Breadcrumbs';
import { Skeleton } from '@/components/ui/misc';
import { useEffect } from 'react';

function PageLoading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-64" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div>
      <Skeleton className="h-72" />
    </div>
  );
}

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('mjt-sidebar') === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname, search } = useLocation();
  const { isAuthenticated, userId, logout } = useAuth();
  const { db } = useData();
  const user = db.users.find((u) => u.id === userId);
  // session points to a user that no longer exists / was locked → sign out
  useEffect(() => { if (isAuthenticated && (!user || user.status !== 'Active')) logout(); }, [isAuthenticated, user, logout]);
  useEffect(() => { try { localStorage.setItem('mjt-sidebar', collapsed ? '1' : '0'); } catch { /* ignore */ } }, [collapsed]);
  useEffect(() => { setMobileOpen(false); window.scrollTo(0, 0); }, [pathname]);

  if (!isAuthenticated) return <Navigate to={`/login${pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + search)}`}`} replace />;

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <div className="hidden lg:block no-print"><Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} /></div>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden no-print">
          <div className="absolute inset-0 bg-gray-900/40" onClick={() => setMobileOpen(false)} />
          <div className="relative h-full"><Sidebar collapsed={false} onNavigate={() => setMobileOpen(false)} /></div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Topbar onMenu={() => setMobileOpen(true)} />
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[1600px] p-4 sm:p-6">
            <Breadcrumbs />
            <Suspense fallback={<PageLoading />}><Outlet /></Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
