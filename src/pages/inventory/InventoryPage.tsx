import { ArrowLeftRight, Check, ClipboardCheck, Package, PackageMinus, PackagePlus, Send, SlidersHorizontal, Undo2, X } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useLookups } from '@/hooks/useLookups';
import { PageHeader } from '@/components/common/PageHeader';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { DataTable, fieldFilter } from '@/components/tables/DataTable';
import { useDialogs } from '@/components/common/DialogsProvider';
import { Tabs } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DonutChartBox, ChartCard } from '@/components/charts/Charts';
import { postStock, receivePurchaseOrder } from '@/services/mock/workflows';
import { inventoryValuation, isLowStock, isOutOfStock, poTotal, stockValue } from '@/utils/calculations';
import { fmtDate, inr } from '@/utils/formatting';
import { todayISO } from '@/utils/dates';
import { groupBy, sumBy } from '@/utils/id';
import type { InventoryItem, PurchaseOrder, StockTxnType, Supplier } from '@/types';

const WAREHOUSES = ['Main Store – Guindy', 'Yard – Perungudi', 'Workshop Store – Ambattur'];

export default function InventoryPage() {
  const { db, run, actor } = useData();
  const L = useLookups();
  const { prompt } = useDialogs();
  const items = db.inventoryItems;

  const stockMove = async (type: StockTxnType, item?: InventoryItem) => {
    const titles: Record<StockTxnType, string> = { In: 'Stock in', Out: 'Stock out / issue', Transfer: 'Stock transfer', Return: 'Stock return', Adjustment: 'Stock adjustment' };
    const r = await prompt({
      title: titles[type], description: type === 'Adjustment' ? 'Use a negative quantity to reduce stock (e.g. damage, audit difference).' : undefined,
      fields: [
        { name: 'itemId', label: 'Item', type: 'select', required: true, options: items.map((i) => ({ value: i.id, label: `${i.name} (${i.availableStock} ${i.unit})` })) },
        { name: 'qty', label: 'Quantity', type: 'number', required: true, ...(type === 'Adjustment' ? {} : { min: 1 }) },
        ...(type === 'In' ? [{ name: 'unitCost', label: 'Unit cost (₹)', type: 'number' as const, min: 0 }] : []),
        ...(type === 'Transfer' ? [{ name: 'fromWarehouse', label: 'From', type: 'select' as const, required: true, options: WAREHOUSES }, { name: 'toWarehouse', label: 'To', type: 'select' as const, required: true, options: WAREHOUSES }] : []),
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'reference', label: 'Reference', required: type !== 'Transfer' },
        { name: 'remarks', label: 'Remarks', type: 'textarea', span: 2 },
      ],
      defaults: { itemId: item?.id ?? '', date: todayISO(), qty: 1, unitCost: item?.unitCost },
    });
    if (!r) return;
    const q = Number(r.qty);
    const signed = type === 'Out' ? -Math.abs(q) : type === 'Transfer' ? 0 : type === 'Adjustment' ? q : Math.abs(q);
    try {
      run((tx) => {
        postStock(tx, { date: String(r.date), itemId: String(r.itemId), type, qty: signed, unitCost: r.unitCost ? Number(r.unitCost) : undefined, reference: String(r.reference ?? (type === 'Transfer' ? `Transfer ${q}` : '')), fromWarehouse: r.fromWarehouse ? String(r.fromWarehouse) : undefined, toWarehouse: r.toWarehouse ? String(r.toWarehouse) : undefined, remarks: String(r.remarks ?? '') + (type === 'Transfer' ? ` (${q} units moved)` : ''), by: actor.name });
        if (type === 'Transfer') tx.update('inventoryItems', String(r.itemId), { warehouse: String(r.toWarehouse) }, false);
      });
      toast.success(`${titles[type]} posted`);
    } catch (e) { toast.error((e as Error).message); }
  };

  const itemsTab = (
    <EntityPage
      collection="inventoryItems"
      module="inventory"
      title="Items"
      singular="Inventory item"
      hideHeader
      headerActions={undefined}
      beforeTable={<div className="mb-3 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => stockMove('In')}><PackagePlus /> Stock in</Button>
        <Button size="sm" variant="outline" onClick={() => stockMove('Out')}><PackageMinus /> Stock out</Button>
        <Button size="sm" variant="outline" onClick={() => stockMove('Transfer')}><ArrowLeftRight /> Transfer</Button>
        <Button size="sm" variant="outline" onClick={() => stockMove('Return')}><Undo2 /> Return</Button>
        <Button size="sm" variant="outline" onClick={() => stockMove('Adjustment')}><SlidersHorizontal /> Adjustment</Button>
      </div>}
      defaults={{ status: 'Active', availableStock: 0 }}
      fields={(row) => [
        { name: 'sku', label: 'Item code / SKU', required: true },
        { name: 'name', label: 'Item name', required: true },
        { name: 'category', label: 'Category', type: 'select', required: true, options: db.inventoryCategories.map((c) => c.name) },
        { name: 'unit', label: 'Unit', type: 'select', required: true, options: ['Nos', 'Litre', 'Set', 'Kg', 'Pair', 'Box'] },
        { name: 'openingStock', label: 'Opening stock', type: 'number', min: 0, disabled: !!row },
        { name: 'minStock', label: 'Minimum stock', type: 'number', min: 0 },
        { name: 'reorderLevel', label: 'Reorder level', type: 'number', min: 0 },
        { name: 'unitCost', label: 'Unit cost (₹)', type: 'number', required: true, min: 0 },
        { name: 'supplierId', label: 'Preferred supplier', type: 'select', options: [{ value: '', label: '—' }, ...L.options.suppliers] },
        { name: 'warehouse', label: 'Warehouse / location', type: 'select', required: true, options: WAREHOUSES },
        { name: 'description', label: 'Description', type: 'textarea', span: 2 },
        { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] },
      ]}
      toForm={(i) => ({ ...i, supplierId: i.supplierId ?? '' })}
      fromForm={(v, prev) => ({
        sku: String(v.sku), name: String(v.name), category: String(v.category), unit: String(v.unit), minStock: Number(v.minStock) || 0, reorderLevel: Number(v.reorderLevel) || 0, unitCost: Number(v.unitCost),
        supplierId: v.supplierId ? String(v.supplierId) : null, warehouse: String(v.warehouse), description: String(v.description ?? ''), status: v.status as InventoryItem['status'],
        ...(prev ? {} : { openingStock: Number(v.openingStock) || 0, availableStock: Number(v.openingStock) || 0 }),
      })}
      columns={[
        { key: 'name', header: 'Item', cell: (i) => <div><p className="font-medium">{i.name}</p><p className="text-xs text-gray-500">{i.sku} · {i.category}</p></div> },
        { key: 'warehouse', header: 'Location' },
        { key: 'availableStock', header: 'Available', align: 'right', cell: (i) => <span className={isOutOfStock(i) ? 'font-semibold text-red-600' : isLowStock(i) ? 'font-semibold text-amber-600' : ''}>{i.availableStock} {i.unit}</span> },
        { key: 'reorderLevel', header: 'Reorder at', align: 'right' },
        { key: 'unitCost', header: 'Unit cost', align: 'right', cell: (i) => inr(i.unitCost) },
        { key: 'value', header: 'Stock value', align: 'right', value: stockValue, cell: (i) => inr(stockValue(i)) },
        { key: 'supplier', header: 'Supplier', value: (i) => (i.supplierId ? L.suppliers[i.supplierId]?.name : '—') },
        { key: 'state', header: 'Stock status', value: (i) => (isOutOfStock(i) ? 'Out of Stock' : isLowStock(i) ? 'Low Stock' : 'In Stock'), cell: (i) => <StatusBadge status={isOutOfStock(i) ? 'Out of Stock' : isLowStock(i) ? 'Low Stock' : 'In Stock'} /> },
      ]}
      filters={[fieldFilter('category', 'Category', db.inventoryCategories.map((c) => c.name)), fieldFilter('warehouse', 'Location', WAREHOUSES), fieldFilter('stock', 'Stock status', ['In Stock', 'Low Stock', 'Out of Stock'], (i: InventoryItem) => (isOutOfStock(i) ? 'Out of Stock' : isLowStock(i) ? 'Low Stock' : 'In Stock'))]}
      actions={[
        { label: 'Stock in', icon: <PackagePlus />, permission: 'edit', onClick: (i) => stockMove('In', i) },
        { label: 'Issue / stock out', icon: <PackageMinus />, permission: 'edit', onClick: (i) => stockMove('Out', i) },
      ]}
      deleteGuard={(i, d) => (d.stockTxns.some((t) => t.itemId === i.id) ? 'Item has stock movements – mark Inactive instead.' : null)}
      rows={items}
      pageSize={15}
    />
  );

  const txns = (
    <DataTable data={db.stockTxns} exportName="stock-movements" initialSort={{ key: 'date', desc: true }} dateFilter={{ value: (t) => t.date }} pageSize={15} columns={[
      { key: 'txnCode', header: 'Txn' }, { key: 'date', header: 'Date', cell: (t) => fmtDate(t.date) }, { key: 'item', header: 'Item', value: (t) => L.items[t.itemId]?.name },
      { key: 'type', header: 'Type', cell: (t) => <Badge tone={t.type === 'In' || t.type === 'Return' ? 'green' : t.type === 'Out' ? 'red' : 'blue'}>{t.type}</Badge> },
      { key: 'qty', header: 'Qty', align: 'right', cell: (t) => (t.qty > 0 ? `+${t.qty}` : t.qty) }, { key: 'unitCost', header: 'Unit cost', align: 'right', cell: (t) => inr(t.unitCost) },
      { key: 'reference', header: 'Reference' }, { key: 'loc', header: 'Location', value: (t) => (t.fromWarehouse ? `${t.fromWarehouse} → ${t.toWarehouse}` : '') }, { key: 'remarks', header: 'Remarks', className: 'max-w-xs truncate' }, { key: 'by', header: 'By' },
    ]} filters={[fieldFilter('type', 'Type', ['In', 'Out', 'Transfer', 'Return', 'Adjustment']), fieldFilter('itemId', 'Item', L.options.items)]} />
  );

  const poStatus = (po: PurchaseOrder, status: PurchaseOrder['status'], msg: string) => { run((tx) => tx.update('purchaseOrders', po.id, { status }, msg)); toast.success(msg); };
  const pos = (
    <EntityPage
      collection="purchaseOrders"
      module="inventory"
      title="Purchase requisitions & orders"
      singular="Purchase requisition"
      hideHeader
      beforeTable={<p className="mb-3 text-sm text-gray-600">Flow: Purchase requisition → Approval → Purchase order (Ordered) → Goods receipt (GRN posts stock in).</p>}
      code={{ field: 'poNumber', key: 'po', pad: 4 }}
      defaults={{ status: 'Requisition', date: todayISO() }}
      fields={() => [
        { name: 'supplierId', label: 'Supplier', type: 'select', required: true, options: L.options.suppliers },
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'linesText', label: 'Lines (SKU × qty @ cost)', type: 'textarea', required: true, span: 2, placeholder: 'TYR-001 x 4 @ 6500\nOIL-002 x 10', help: 'One per line. Cost defaults to item unit cost.' },
        { name: 'remarks', label: 'Remarks', type: 'textarea', span: 2 },
      ]}
      toForm={(po) => ({ ...po, linesText: po.lines.map((l) => `${L.items[l.itemId]?.sku} x ${l.qty} @ ${l.unitCost}`).join('\n') })}
      fromForm={(v) => ({
        supplierId: String(v.supplierId), date: String(v.date), remarks: String(v.remarks ?? ''),
        lines: String(v.linesText).split('\n').map((s) => s.trim()).filter(Boolean).map((s) => {
          const m = s.match(/^(\S+)\s*[x×]\s*(\d+)(?:\s*@\s*([\d.]+))?/i);
          const item = m ? items.find((i) => i.sku.toLowerCase() === m[1].toLowerCase()) : undefined;
          return item && m ? { itemId: item.id, qty: Number(m[2]), unitCost: m[3] ? Number(m[3]) : item.unitCost } : null;
        }).filter((x): x is { itemId: string; qty: number; unitCost: number } => !!x),
      })}
      allowEdit={(po) => po.status === 'Requisition'}
      allowDelete={(po) => po.status === 'Requisition' || po.status === 'Rejected'}
      initialSort={{ key: 'date', desc: true }}
      columns={[
        { key: 'poNumber', header: 'Number' }, { key: 'date', header: 'Date', cell: (p) => fmtDate(p.date) }, { key: 'supplier', header: 'Supplier', value: (p) => L.suppliers[p.supplierId]?.name },
        { key: 'lines', header: 'Items', value: (p) => p.lines.map((l) => `${L.items[l.itemId]?.name} ×${l.qty}`).join(', '), className: 'max-w-sm truncate' },
        { key: 'total', header: 'Total', align: 'right', value: poTotal, cell: (p) => inr(poTotal(p)) }, { key: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
      ]}
      filters={[fieldFilter('status', 'Status', ['Requisition', 'Approved', 'Ordered', 'Received', 'Rejected'])]}
      actions={[
        { label: 'Approve requisition', icon: <Check />, permission: 'approve', show: (p) => p.status === 'Requisition', onClick: (p) => poStatus(p, 'Approved', 'Purchase requisition approved') },
        { label: 'Reject', icon: <X />, permission: 'reject', danger: true, show: (p) => p.status === 'Requisition', onClick: (p) => poStatus(p, 'Rejected', 'Purchase requisition rejected') },
        { label: 'Raise purchase order', icon: <Send />, permission: 'edit', show: (p) => p.status === 'Approved', onClick: (p) => poStatus(p, 'Ordered', 'Purchase order issued to supplier') },
        { label: 'Goods receipt (GRN)', icon: <ClipboardCheck />, permission: 'edit', show: (p) => p.status === 'Ordered', onClick: (p) => { run((tx) => receivePurchaseOrder(tx, p.id, todayISO())); toast.success('Goods received – stock updated'); } },
      ]}
      rows={db.purchaseOrders}
    />
  );

  const suppliers = (
    <EntityPage
      collection="suppliers"
      module="inventory"
      title="Suppliers"
      singular="Supplier"
      hideHeader
      defaults={{ status: 'Active' }}
      fields={() => [{ name: 'name', label: 'Supplier name', required: true }, { name: 'contactPerson', label: 'Contact person' }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'gst', label: 'GSTIN' }, { name: 'city', label: 'City', type: 'select', options: db.cities.map((c) => c.name) }, { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] }]}
      toForm={(s) => ({ ...s })}
      fromForm={(v) => ({ name: String(v.name), contactPerson: String(v.contactPerson ?? ''), phone: String(v.phone ?? ''), email: String(v.email ?? ''), gst: String(v.gst ?? ''), city: String(v.city ?? ''), status: v.status as Supplier['status'] })}
      columns={[{ key: 'name', header: 'Supplier' }, { key: 'contactPerson', header: 'Contact' }, { key: 'phone', header: 'Phone' }, { key: 'email', header: 'Email' }, { key: 'gst', header: 'GSTIN' }, { key: 'city', header: 'City' }, { key: 'status', header: 'Status', cell: (s) => <StatusBadge status={s.status} /> }]}
      rows={db.suppliers}
    />
  );

  const byCat = Object.entries(groupBy(items, (i) => i.category)).map(([name, list]) => ({ name, value: inventoryValuation(list) }));
  const valuation = (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <ChartCard title="Valuation by category"><DonutChartBox data={byCat} currency /></ChartCard>
      <div className="lg:col-span-2">
        <DataTable data={byCat.map((c) => ({ ...c, id: c.name, items: items.filter((i) => i.category === c.name).length }))} exportName="inventory-valuation" columns={[
          { key: 'name', header: 'Category' }, { key: 'items', header: 'Items', align: 'right' }, { key: 'value', header: 'Value', align: 'right', cell: (c) => inr(c.value) },
        ]} footer={<div className="flex justify-between px-4 py-2 text-sm font-semibold"><span>Total</span><span>{inr(inventoryValuation(items))}</span></div>} />
      </div>
    </div>
  );

  return (
    <div>
      <PageHeader title="Inventory & Spare Parts" description="Items, stock movements, purchase requisitions → orders → goods receipt, suppliers and valuation." icon={<Package />} />
      <StatGrid>
        <StatCard label="Items" value={items.length} icon={<Package />} />
        <StatCard label="Stock value" value={inr(inventoryValuation(items))} tone="sky" />
        <StatCard label="Low stock" value={items.filter((i) => isLowStock(i) && !isOutOfStock(i)).length} tone="amber" />
        <StatCard label="Out of stock" value={items.filter(isOutOfStock).length} tone="red" />
      </StatGrid>
      <Tabs tabs={[
        { key: 'items', label: 'Items', content: itemsTab },
        { key: 'txn', label: `Stock movements (${db.stockTxns.length})`, content: txns },
        { key: 'po', label: `Purchasing (${db.purchaseOrders.filter((p) => p.status !== 'Received' && p.status !== 'Rejected').length} open)`, content: pos },
        { key: 'sup', label: 'Suppliers', content: suppliers },
        { key: 'val', label: 'Valuation', content: valuation },
      ]} />
      <p className="mt-3 text-xs text-gray-400">Total parts issued to maintenance: {inr(sumBy(db.stockTxns.filter((t) => t.type === 'Out' && t.maintenanceId), (t) => -t.qty * t.unitCost))}</p>
    </div>
  );
}
