import { NavLink } from 'react-router-dom';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import { NAV_GROUPS, ROUTES } from '@/routes/config';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { cn } from '@/utils/cn';

export function Sidebar({ collapsed, onToggle, onNavigate }: { collapsed: boolean; onToggle?: () => void; onNavigate?: () => void }) {
  const { can, role } = usePermissions();
  const { vendorId, driverId } = useAuth();
  const { db } = useData();
  const myVehicle = db.drivers.find((d) => d.id === driverId)?.vehicleId;

  const items = ROUTES.filter((r) => r.nav && can(r.module, 'view') && (!r.roles || r.roles.includes(role))).map((r) => {
    let to = r.path;
    if (role === 'driver' && r.path === '/drivers') to = `/drivers/${driverId}`;
    if (role === 'driver' && r.path === '/vehicles' && myVehicle) to = `/vehicles/${myVehicle}`;
    if (role === 'vendor' && r.path === '/vendors') to = `/vendors/${vendorId}`;
    return { ...r, to, label: r.labelFor?.[role] ?? r.label };
  });

  return (
    <aside className={cn('flex h-full flex-col border-r border-gray-200 bg-white transition-[width] duration-200', collapsed ? 'w-[68px]' : 'w-64')}>
      <div className={cn('flex h-16 items-center border-b border-gray-100', collapsed ? 'justify-center px-2' : 'gap-2 px-4')}>
        {collapsed ? (
          <img src="/favicon.svg" alt="Karunadu Ops" className="h-9 w-9" />
        ) : (
          <>
            <img src="/karunadu-logo.png" alt="Karunadu Services Private Limited" className="h-10 w-auto max-w-[170px] object-contain" />
            <span className="ml-auto rounded-md bg-ink px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">Ops</span>
          </>
        )}
      </div>
      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {NAV_GROUPS.map((g) => {
          const groupItems = items.filter((i) => i.group === g);
          if (!groupItems.length) return null;
          return (
            <div key={g} className="mb-3">
              {!collapsed && <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-gray-400">{g}</p>}
              {groupItems.map((i) => {
                const Icon = i.icon!;
                return (
                  <NavLink
                    key={i.path}
                    to={i.to}
                    end={i.to === '/' || i.to === '/trips'}
                    onClick={onNavigate}
                    title={collapsed ? i.label : undefined}
                    className={({ isActive }) => cn('mb-0.5 flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900', collapsed && 'justify-center')}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" />
                    {!collapsed && <span className="truncate">{i.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          );
        })}
      </nav>
      {onToggle && (
        <button type="button" onClick={onToggle} className="hidden items-center justify-center gap-2 border-t border-gray-100 py-2.5 text-xs text-gray-500 hover:bg-gray-50 lg:flex" aria-label="Toggle sidebar">
          {collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" /> Collapse</>}
        </button>
      )}
    </aside>
  );
}
