import { Link, matchPath, useLocation } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';
import { ROUTES } from '@/routes/config';
import { useData } from '@/contexts/DataContext';

/** Human label for a record id: its *Code field (TRP-00947, VEH-001…) or name, found in any collection. */
function recordLabel(db: object, id: string): string {
  for (const list of Object.values(db)) {
    if (!Array.isArray(list)) continue;
    const rec = list.find((x: { id?: string }) => x?.id === id) as Record<string, unknown> | undefined;
    if (!rec) continue;
    const codeKey = Object.keys(rec).find((k) => k.endsWith('Code') && typeof rec[k] === 'string');
    return String((codeKey && rec[codeKey]) || rec.name || id);
  }
  return id.toUpperCase();
}

export function Breadcrumbs() {
  const { pathname } = useLocation();
  const { db } = useData();
  if (pathname === '/') return null;
  const parts = pathname.split('/').filter(Boolean);
  const crumbs = parts.map((_, i) => {
    const path = '/' + parts.slice(0, i + 1).join('/');
    const route = ROUTES.find((r) => matchPath({ path: r.path, end: true }, path));
    return { path, label: route ? (route.path.includes(':') ? recordLabel(db, decodeURIComponent(parts[i])) : route.label) : null };
  }).filter((c): c is { path: string; label: string } => !!c.label);
  return (
    <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1 text-xs text-gray-500 no-print">
      <Link to="/" className="flex items-center gap-1 hover:text-brand-700"><Home className="h-3.5 w-3.5" /> Home</Link>
      {crumbs.map((c, i) => (
        <span key={c.path} className="flex items-center gap-1">
          <ChevronRight className="h-3 w-3" />
          {i === crumbs.length - 1 ? <span className="font-medium text-gray-700">{c.label}</span> : <Link to={c.path} className="hover:text-brand-700">{c.label}</Link>}
        </span>
      ))}
    </nav>
  );
}
