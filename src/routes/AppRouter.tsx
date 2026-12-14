import { createElement, lazy, Suspense } from 'react';
import { createBrowserRouter, Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { ROUTES } from './config';
import { usePermissions } from '@/hooks/usePermissions';
import type { ModuleKey, Role } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { EmptyState } from '@/components/common/EmptyState';
import { Button } from '@/components/ui/button';
import NotFound from '@/pages/NotFound';

const LoginPage = lazy(() => import('@/pages/auth/LoginPage'));

/** Frontend route guard (demo): checks the role's "view" permission for the module. */
function Guard({ module, roles, children }: { module: ModuleKey; roles?: Role[]; children: React.ReactNode }) {
  const { can } = usePermissions();
  const { role } = useAuth();
  if (!can(module, 'view') || (roles && !roles.includes(role))) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white">
        <EmptyState icon={<ShieldAlert />} title="Access restricted" description="Your current demo role does not have permission to view this module. Sign in with a different account or ask a superadmin to update the permission matrix." action={<Link to="/"><Button>Go to dashboard</Button></Link>} />
      </div>
    );
  }
  return <>{children}</>;
}

export const router = createBrowserRouter([
  { path: '/login', element: <Suspense fallback={null}><LoginPage /></Suspense> },
  {
    path: '/',
    element: <AppLayout />,
    children: [
      ...ROUTES.map((r) => ({
        path: r.path === '/' ? undefined : r.path.slice(1),
        index: r.path === '/' ? true : undefined,
        element: <Guard module={r.module} roles={r.roles}>{createElement(r.element)}</Guard>,
      })),
      { path: '*', element: <NotFound /> },
    ],
  },
]);
