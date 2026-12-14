import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type ColumnDef, type PaginationState, type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, Printer, Search, X } from 'lucide-react';
import { Input, Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/common/EmptyState';
import { exportCSV } from '@/utils/csv';
import { cn } from '@/utils/cn';

export interface Column<T> {
  key: string;
  header: string;
  /** Plain value used for sorting, searching and CSV export */
  value?: (row: T) => string | number | boolean | null | undefined;
  cell?: (row: T) => ReactNode;
  sortable?: boolean;
  className?: string;
  align?: 'left' | 'right' | 'center';
  exportable?: boolean;
}

export interface FilterDef<T> {
  key: string;
  label: string;
  options: (string | { value: string; label: string })[];
  match: (row: T, value: string) => boolean;
}

export interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  filters?: FilterDef<T>[];
  dateFilter?: { label?: string; value: (row: T) => string };
  searchPlaceholder?: string;
  pageSize?: number;
  exportName?: string;
  printable?: boolean;
  onRowClick?: (row: T) => void;
  rowActions?: (row: T) => ReactNode;
  toolbar?: ReactNode;
  emptyTitle?: string;
  emptyAction?: ReactNode;
  rowClassName?: (row: T) => string;
  compact?: boolean;
  initialSort?: { key: string; desc?: boolean };
  footer?: ReactNode;
}

function valueOf<T>(c: Column<T>, row: T): string | number | boolean | null | undefined {
  if (c.value) return c.value(row);
  const v = (row as Record<string, unknown>)[c.key];
  return typeof v === 'object' ? JSON.stringify(v) : (v as string | number | boolean | null | undefined);
}

/** Generic enterprise data table: search, faceted filters, date range, sorting, pagination, CSV export & print. */
export function DataTable<T>({
  data, columns, filters = [], dateFilter, searchPlaceholder = 'Search…', pageSize = 10, exportName, printable,
  onRowClick, rowActions, toolbar, emptyTitle, emptyAction, rowClassName, compact, initialSort, footer,
}: DataTableProps<T>) {
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sorting, setSorting] = useState<SortingState>(initialSort ? [{ id: initialSort.key, desc: !!initialSort.desc }] : []);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((row) => {
      for (const f of filters) {
        const v = filterValues[f.key];
        if (v && !f.match(row, v)) return false;
      }
      if (dateFilter && (from || to)) {
        const d = dateFilter.value(row) ?? '';
        if (from && d < from) return false;
        if (to && d > to) return false;
      }
      if (!q) return true;
      return columns.some((c) => String(valueOf(c, row) ?? '').toLowerCase().includes(q));
    });
  }, [data, filters, filterValues, search, columns, dateFilter, from, to]);

  const colDefs = useMemo<ColumnDef<T>[]>(() => {
    const defs: ColumnDef<T>[] = columns.map((c) => ({
      id: c.key,
      header: c.header,
      accessorFn: (row: T) => {
        const v = valueOf(c, row);
        return typeof v === 'boolean' ? String(v) : v ?? '';
      },
      enableSorting: c.sortable !== false,
      cell: (info) => (c.cell ? c.cell(info.row.original) : String(info.getValue() ?? '') || '—'),
      sortingFn: 'alphanumeric',
      meta: c,
    }));
    if (rowActions) defs.push({ id: '__actions', header: '', enableSorting: false, cell: (info) => rowActions(info.row.original) });
    return defs;
  }, [columns, rowActions]);

  const table = useReactTable({
    data: filtered,
    columns: colDefs,
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    // Callers usually pass a fresh `data` array on every render. TanStack's auto-reset would then
    // reset the page on every render, which re-renders again – an endless loop that froze the app.
    // Pagination is owned here instead and only reset when the user changes search / filters.
    autoResetPageIndex: false,
  });

  useEffect(() => { setPagination((p) => (p.pageIndex === 0 ? p : { ...p, pageIndex: 0 })); }, [search, filterValues, from, to]);
  const lastPage = Math.max(0, Math.ceil(filtered.length / pagination.pageSize) - 1);
  useEffect(() => { setPagination((p) => (p.pageIndex > lastPage ? { ...p, pageIndex: lastPage } : p)); }, [lastPage]);

  const doExport = () => {
    const cols = columns.filter((c) => c.exportable !== false);
    const rows = table.getSortedRowModel().rows.map((r) => cols.map((c) => {
      const v = valueOf(c, r.original);
      return typeof v === 'boolean' ? (v ? 'Yes' : 'No') : v;
    }));
    exportCSV(`${exportName}-${new Date().toISOString().slice(0, 10)}`, cols.map((c) => c.header), rows);
  };

  const activeFilters = Object.values(filterValues).filter(Boolean).length + (from || to ? 1 : 0) + (search ? 1 : 0);
  const { pageIndex, pageSize: ps } = table.getState().pagination;
  const total = filtered.length;

  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 p-3 no-print">
        <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={searchPlaceholder} className="pl-8" aria-label="Search table" />
        </div>
        {filters.map((f) => (
          <Select key={f.key} aria-label={f.label} className="w-auto min-w-[130px]" value={filterValues[f.key] ?? ''} onChange={(e) => setFilterValues((s) => ({ ...s, [f.key]: e.target.value }))} placeholder={`All ${f.label}`} options={f.options} />
        ))}
        {dateFilter && (
          <div className="flex items-center gap-1">
            <Input type="date" aria-label="From date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-[140px]" />
            <span className="text-xs text-gray-400">to</span>
            <Input type="date" aria-label="To date" value={to} onChange={(e) => setTo(e.target.value)} className="w-[140px]" />
          </div>
        )}
        {activeFilters > 0 && (
          <Button variant="ghost" size="sm" onClick={() => { setSearch(''); setFilterValues({}); setFrom(''); setTo(''); }}><X /> Clear</Button>
        )}
        <div className="ml-auto flex items-center gap-2">
          {toolbar}
          {printable && <Button variant="outline" size="sm" onClick={() => window.print()}><Printer /> Print</Button>}
          {exportName && <Button variant="outline" size="sm" onClick={doExport} disabled={!total}><Download /> CSV</Button>}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => {
                  const meta = h.column.columnDef.meta as Column<T> | undefined;
                  const sorted = h.column.getIsSorted();
                  return (
                    <th key={h.id} className={cn('whitespace-nowrap px-3 py-2.5', meta?.align === 'right' && 'text-right', meta?.className)}>
                      {h.column.getCanSort() ? (
                        <button type="button" className={cn('inline-flex items-center gap-1 uppercase hover:text-gray-800', meta?.align === 'right' && 'flex-row-reverse')} onClick={h.column.getToggleSortingHandler()}>
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {sorted === 'asc' ? <ArrowUp className="h-3 w-3" /> : sorted === 'desc' ? <ArrowDown className="h-3 w-3" /> : <ArrowUpDown className="h-3 w-3 opacity-40" />}
                        </button>
                      ) : flexRender(h.column.columnDef.header, h.getContext())}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-gray-100">
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} onClick={onRowClick ? () => onRowClick(row.original) : undefined} className={cn('hover:bg-gray-50/70', onRowClick && 'cursor-pointer', rowClassName?.(row.original))}>
                {row.getVisibleCells().map((cell) => {
                  const meta = cell.column.columnDef.meta as Column<T> | undefined;
                  return (
                    <td key={cell.id} className={cn('px-3 text-gray-700', compact ? 'py-1.5' : 'py-2.5', meta?.align === 'right' && 'text-right tabular-nums', cell.column.id === '__actions' && 'w-px whitespace-nowrap text-right', meta?.className)} onClick={cell.column.id === '__actions' ? (e) => e.stopPropagation() : undefined}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          {footer && <tfoot className="border-t border-gray-200 bg-gray-50 font-medium"><tr><td colSpan={columns.length + (rowActions ? 1 : 0)} className="p-0">{footer}</td></tr></tfoot>}
        </table>
        {!total && <EmptyState title={emptyTitle ?? (data.length ? 'No records match your filters' : 'No records yet')} action={emptyAction} />}
      </div>
      {total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-3 py-2 text-xs text-gray-500 no-print">
          <span>Showing {pageIndex * ps + 1}–{Math.min(total, (pageIndex + 1) * ps)} of {total}</span>
          <div className="flex items-center gap-2">
            <Select aria-label="Rows per page" className="h-8 w-auto text-xs" value={ps} onChange={(e) => table.setPageSize(Number(e.target.value))} options={[10, 25, 50, 100].map((n) => ({ value: String(n), label: `${n} / page` }))} />
            <Button variant="outline" size="iconSm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="Previous page"><ChevronLeft /></Button>
            <span>Page {pageIndex + 1} of {Math.max(1, table.getPageCount())}</span>
            <Button variant="outline" size="iconSm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="Next page"><ChevronRight /></Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Helper to build a filter from a field with a fixed list of options */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function fieldFilter(key: string, label: string, options: FilterDef<unknown>['options'], get?: (row: any) => unknown): FilterDef<any> {
  return { key, label, options, match: (row, v) => String(get ? get(row) : (row as Record<string, unknown>)[key]) === v };
}
