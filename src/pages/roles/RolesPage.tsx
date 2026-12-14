import { useState } from 'react';
import { KeyRound, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/common/PageHeader';
import { Card, CardBody } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/input';
import { Notice } from '@/components/common/Notice';
import { useDialogs } from '@/components/common/DialogsProvider';
import { defaultPermissions } from '@/data/mock/defaults';
import { ACTIONS, MODULES, MODULE_LABELS, ROLE_LABELS, ROLES, type ActionKey, type ModuleKey, type PermissionMatrix, type Role } from '@/types';

export default function RolesPage() {
  const { db, updateSettings } = useData();
  const { can } = usePermissions();
  const { confirm } = useDialogs();
  const [role, setRole] = useState<Role>('vendor');
  const [matrix, setMatrix] = useState<PermissionMatrix>(db.settings.permissions);
  const dirty = JSON.stringify(matrix) !== JSON.stringify(db.settings.permissions);
  const editable = can('roles', 'edit') && role !== 'superadmin';

  const toggle = (m: ModuleKey, a: ActionKey) => {
    const cur = matrix[role][m] ?? [];
    let next = cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a];
    if (a === 'view' && cur.includes('view')) next = []; // removing view removes everything
    if (a !== 'view' && !cur.includes(a)) next = [...new Set([...next, 'view' as ActionKey])];
    setMatrix({ ...matrix, [role]: { ...matrix[role], [m]: next } });
  };
  const toggleRow = (m: ModuleKey) => setMatrix({ ...matrix, [role]: { ...matrix[role], [m]: (matrix[role][m] ?? []).length === ACTIONS.length ? [] : [...ACTIONS] } });

  return (
    <div>
      <PageHeader title="Roles & Permissions" description="Module × action permission matrix. Navigation, routes, buttons and data access all follow this matrix." icon={<KeyRound />}
        actions={editable && <>
          <Button variant="outline" onClick={async () => { if (await confirm({ title: 'Restore default permissions?', confirmLabel: 'Restore' })) { setMatrix(defaultPermissions()); toast.info('Defaults loaded – save to apply'); } }}><RotateCcw /> Defaults</Button>
          <Button disabled={!dirty} onClick={() => { updateSettings({ permissions: matrix }, `Permissions updated for ${ROLE_LABELS[role]}`); toast.success('Permissions saved and applied'); }}><Save /> Save changes</Button>
        </>} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={role} onChange={setRole} options={ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} />
        {role === 'superadmin' && <Notice>Superadmin always has full access (locked to prevent lock-out).</Notice>}
        {dirty && <span className="text-sm font-medium text-amber-600">Unsaved changes</span>}
      </div>
      <Card>
        <CardBody className="overflow-x-auto p-0">
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 bg-gray-50 text-xs uppercase text-gray-500">
              <tr><th className="px-4 py-3 text-left">Module</th>{ACTIONS.map((a) => <th key={a} className="px-3 py-3 text-center capitalize">{a}</th>)}<th className="px-3 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {MODULES.map((m) => (
                <tr key={m} className="hover:bg-gray-50/60">
                  <td className="px-4 py-2 font-medium text-gray-800">{MODULE_LABELS[m]}</td>
                  {ACTIONS.map((a) => (
                    <td key={a} className="px-3 py-2 text-center">
                      <Checkbox checked={(matrix[role][m] ?? []).includes(a)} disabled={!editable} onChange={() => toggle(m, a)} />
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right">{editable && <button className="text-xs text-brand-700 hover:underline" onClick={() => toggleRow(m)}>{(matrix[role][m] ?? []).length === ACTIONS.length ? 'None' : 'All'}</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>
    </div>
  );
}
