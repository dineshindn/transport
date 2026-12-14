import { useCallback } from 'react';
import type { ActionKey, ModuleKey } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';

export function usePermissions() {
  const { role } = useAuth();
  const { db } = useData();
  const matrix = db.settings.permissions[role];
  const can = useCallback((module: ModuleKey, action: ActionKey = 'view') => !!matrix?.[module]?.includes(action), [matrix]);
  return { role, can, isAdmin: role === 'superadmin' };
}
