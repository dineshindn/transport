import { useState, type ReactNode } from 'react';
import { Eye, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ActionKey, CollectionKey, DB, ModuleKey, RecordOf } from '@/types';
import { useData } from '@/contexts/DataContext';
import { usePermissions } from '@/hooks/usePermissions';
import { useScope } from '@/hooks/useScope';
import { DataTable, type Column, type FilterDef } from '@/components/tables/DataTable';
import { EntityForm, type FieldDef, type FormValues } from '@/components/forms/EntityForm';
import { Sheet } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { DropdownMenu, type MenuItem } from '@/components/ui/dropdown';
import { PageHeader } from './PageHeader';
import { StatCard, StatGrid, type StatCardProps } from './StatCard';
import { useDialogs } from './DialogsProvider';
import type { Tx } from '@/services/mock/Tx';
import type { NewRecord } from '@/services/mock/Tx';

export interface RowAction<T> {
  label: string;
  icon?: ReactNode;
  onClick: (row: T) => void;
  permission?: ActionKey;
  danger?: boolean;
  show?: (row: T) => boolean;
}

export interface EntityPageProps<K extends CollectionKey> {
  collection: K;
  module: ModuleKey;
  title: string;
  singular: string;
  description?: string;
  icon?: ReactNode;
  columns: Column<RecordOf<K>>[];
  filters?: FilterDef<RecordOf<K>>[];
  dateFilter?: { value: (row: RecordOf<K>) => string };
  fields?: (row?: RecordOf<K>) => FieldDef[];
  toForm?: (row: RecordOf<K>) => FormValues;
  fromForm?: (values: FormValues, row?: RecordOf<K>) => Partial<RecordOf<K>>;
  defaults?: FormValues;
  code?: { field: string; key: string; pad?: number };
  rows?: RecordOf<K>[];
  actions?: RowAction<RecordOf<K>>[];
  onRowClick?: (row: RecordOf<K>) => void;
  detail?: (row: RecordOf<K>) => ReactNode;
  stats?: (rows: RecordOf<K>[]) => StatCardProps[];
  headerActions?: ReactNode;
  allowCreate?: boolean;
  allowEdit?: (row: RecordOf<K>) => boolean;
  allowDelete?: (row: RecordOf<K>) => boolean;
  deleteGuard?: (row: RecordOf<K>, db: DB) => string | null;
  afterSave?: (tx: Tx, rec: RecordOf<K>, isNew: boolean, prev?: RecordOf<K>) => void;
  beforeTable?: ReactNode;
  exportName?: string;
  createLabel?: string;
  sheetSize?: 'md' | 'lg' | 'xl';
  initialSort?: { key: string; desc?: boolean };
  hideHeader?: boolean;
  pageSize?: number;
}

/** Config-driven CRUD page: header, KPIs, data table, side-drawer form, view drawer, delete confirmation. */
export function EntityPage<K extends CollectionKey>(p: EntityPageProps<K>) {
  const { db, run } = useData();
  const { can } = usePermissions();
  const { scope } = useScope();
  const { confirm } = useDialogs();
  const [editing, setEditing] = useState<RecordOf<K> | null | 'new'>(null);
  const [viewing, setViewing] = useState<RecordOf<K> | null>(null);

  const rows = p.rows ?? scope(p.collection, db[p.collection] as unknown as RecordOf<K>[]);
  const canCreate = (p.allowCreate ?? true) && !!p.fields && can(p.module, 'create');
  const canEdit = (r: RecordOf<K>) => !!p.fields && can(p.module, 'edit') && (p.allowEdit?.(r) ?? true);
  const canDelete = (r: RecordOf<K>) => can(p.module, 'delete') && (p.allowDelete?.(r) ?? true);

  const save = (values: FormValues) => {
    const isNew = editing === 'new';
    const prev = isNew ? undefined : (editing as RecordOf<K>);
    const data = p.fromForm ? p.fromForm(values, prev) : (values as Partial<RecordOf<K>>);
    run((tx) => {
      let rec: RecordOf<K> | undefined;
      if (isNew) {
        const payload = { ...(p.defaults ?? {}), ...data } as Record<string, unknown>;
        if (p.code && !payload[p.code.field]) payload[p.code.field] = tx.nextCode(p.code.key, p.code.pad);
        rec = tx.create(p.collection, payload as unknown as NewRecord<K>);
      } else if (prev) {
        rec = tx.update(p.collection, prev.id, data);
      }
      if (rec) p.afterSave?.(tx, rec, isNew, prev);
    });
    toast.success(`${p.singular} ${isNew ? 'created' : 'updated'} successfully`);
    setEditing(null);
  };

  const del = async (row: RecordOf<K>) => {
    const guard = p.deleteGuard?.(row, db);
    if (guard) { toast.error(guard); return; }
    if (await confirm({ title: `Delete this ${p.singular.toLowerCase()}?`, description: 'The record will be removed from the demo dataset.', danger: true, confirmLabel: 'Delete' })) {
      run((tx) => tx.remove(p.collection, row.id));
      toast.success(`${p.singular} deleted`);
    }
  };

  const rowActions = (row: RecordOf<K>) => {
    const items: MenuItem[] = [];
    if (p.detail) items.push({ label: 'View details', icon: <Eye />, onClick: () => setViewing(row) });
    if (canEdit(row)) items.push({ label: 'Edit', icon: <Pencil />, onClick: () => setEditing(row) });
    for (const a of p.actions ?? []) {
      if (a.show && !a.show(row)) continue;
      if (a.permission && !can(p.module, a.permission)) continue;
      items.push({ label: a.label, icon: a.icon, onClick: () => a.onClick(row), danger: a.danger });
    }
    if (canDelete(row)) items.push({ label: 'Delete', icon: <Trash2 />, onClick: () => void del(row), danger: true });
    if (!items.length) return null;
    return <DropdownMenu trigger={<Button variant="ghost" size="iconSm" aria-label="Row actions"><MoreHorizontal /></Button>} items={items} />;
  };

  const editingRow = editing && editing !== 'new' ? editing : undefined;
  const formDefaults = editing === 'new' ? p.defaults : editingRow ? (p.toForm ? p.toForm(editingRow) : (editingRow as unknown as FormValues)) : undefined;
  const fields = p.fields?.(editingRow) ?? [];
  const stats = p.stats?.(rows);

  return (
    <div>
      {!p.hideHeader && (
        <PageHeader
          title={p.title}
          description={p.description}
          icon={p.icon}
          actions={<>{p.headerActions}{canCreate && <Button onClick={() => setEditing('new')}><Plus /> {p.createLabel ?? `Add ${p.singular}`}</Button>}</>}
        />
      )}
      {p.hideHeader && canCreate && (
        <div className="mb-3 flex justify-end gap-2">{p.headerActions}<Button onClick={() => setEditing('new')}><Plus /> {p.createLabel ?? `Add ${p.singular}`}</Button></div>
      )}
      {stats && stats.length > 0 && (
        <StatGrid cols={stats.length >= 6 ? 6 : stats.length >= 5 ? 5 : 4}>
          {stats.map((s) => <StatCard key={s.label} {...s} />)}
        </StatGrid>
      )}
      {p.beforeTable}
      <DataTable
        data={rows}
        columns={p.columns}
        filters={p.filters}
        dateFilter={p.dateFilter}
        exportName={can(p.module, 'export') ? p.exportName ?? p.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') : undefined}
        onRowClick={p.onRowClick ?? (p.detail ? (r) => setViewing(r) : undefined)}
        rowActions={rowActions}
        initialSort={p.initialSort}
        pageSize={p.pageSize}
        emptyAction={canCreate ? <Button size="sm" onClick={() => setEditing('new')}><Plus /> {p.createLabel ?? `Add ${p.singular}`}</Button> : undefined}
      />
      <Sheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing === 'new' ? `New ${p.singular}` : `Edit ${p.singular}`}
        size={p.sheetSize}
        footer={<><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button type="submit" form="entity-form">Save {p.singular}</Button></>}
      >
        {editing !== null && <EntityForm key={editingRow?.id ?? 'new'} formId="entity-form" fields={fields} defaultValues={formDefaults} onSubmit={save} hideActions />}
      </Sheet>
      {p.detail && (
        <Sheet open={!!viewing} onOpenChange={(o) => !o && setViewing(null)} title={`${p.singular} details`} size={p.sheetSize ?? 'lg'}
          footer={viewing && canEdit(viewing) ? <Button variant="outline" onClick={() => { setEditing(viewing); setViewing(null); }}><Pencil /> Edit</Button> : undefined}>
          {viewing && p.detail((db[p.collection] as unknown as RecordOf<K>[]).find((r) => r.id === viewing.id) ?? viewing)}
        </Sheet>
      )}
    </div>
  );
}
