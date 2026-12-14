import type { InventoryItem, MaintenanceJob, PurchaseOrder } from '@/types';
import { sumBy } from '@/utils/id';

export const stockValue = (i: InventoryItem) => i.availableStock * i.unitCost;
export const isLowStock = (i: InventoryItem) => i.status === 'Active' && i.availableStock <= i.reorderLevel;
export const isOutOfStock = (i: InventoryItem) => i.availableStock <= 0;
export const inventoryValuation = (items: InventoryItem[]) => sumBy(items, stockValue);
export const poTotal = (po: PurchaseOrder) => sumBy(po.lines, (l) => l.qty * l.unitCost);
export const partsCost = (job: MaintenanceJob) => sumBy(job.parts, (p) => p.qty * p.unitCost);
export const maintenanceTotal = (job: MaintenanceJob) => (job.actualCost || 0) + partsCost(job);
