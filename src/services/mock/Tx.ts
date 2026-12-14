import type { AuditLog, CollectionKey, DB, RecordOf, Role, Settings } from '@/types';
import { uid } from '@/utils/id';

export type NewRecord<K extends CollectionKey> = Omit<RecordOf<K>, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

export interface Actor {
  name: string;
  role: Role;
}

const MODULE_OF: Partial<Record<CollectionKey, string>> = {
  employees: 'Employees', drivers: 'Drivers', vendors: 'Vendors', vehicles: 'Vehicles', documents: 'Documents', routes: 'Routes',
  pickupPoints: 'Routes', customers: 'Customers', customerContracts: 'Contracts', rateCards: 'Rate Cards', requisitions: 'Requisitions',
  trips: 'Trips', tripUploads: 'Trips', attendance: 'Attendance', leaves: 'Leave', salaryStructures: 'Payroll', payrollRuns: 'Payroll',
  payslips: 'Payroll', payrollAdjustments: 'Payroll', advances: 'Advances', incentives: 'Incentives', driverPerformance: 'Drivers',
  vendorContracts: 'Vendor Contracts', settlements: 'Settlements', invoices: 'Billing', maintenance: 'Maintenance', workshops: 'Maintenance',
  inventoryItems: 'Inventory', stockTxns: 'Inventory', suppliers: 'Inventory', purchaseOrders: 'Inventory', fuelLogs: 'Fuel', expenses: 'Expenses',
  incidents: 'Incidents', bankAccounts: 'Finance', bankTxns: 'Finance', users: 'Users', notifications: 'Notifications',
};

export function recordLabel(r: unknown): string {
  const o = r as Record<string, unknown>;
  const keys = ['tripCode', 'invoiceNumber', 'settlementCode', 'requestCode', 'advanceCode', 'reqCode', 'regNumber', 'contractCode', 'contractNumber', 'poNumber', 'txnCode', 'incidentCode', 'expenseCode', 'companyName', 'businessName', 'name', 'docNumber', 'month', 'sku'];
  for (const k of keys) if (typeof o?.[k] === 'string' && o[k]) return String(o[k]);
  return String(o?.id ?? '');
}

function brief(v: unknown): string {
  if (v === undefined) return '';
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s.length > 120 ? `${s.slice(0, 117)}…` : s;
}

/**
 * Copy-on-write transaction over the in-memory database.
 * All writes of one user action go through one Tx so related collections stay consistent,
 * and every write produces an audit-log entry.
 */
export class Tx {
  db: DB;
  private touched = new Set<string>();
  constructor(base: DB, private actor: Actor) {
    this.db = { ...base };
  }

  private col<K extends CollectionKey>(k: K): RecordOf<K>[] {
    if (!this.touched.has(k)) {
      (this.db as unknown as Record<string, unknown[]>)[k] = [...(this.db[k] as unknown[])];
      this.touched.add(k);
    }
    return this.db[k] as unknown as RecordOf<K>[];
  }

  list<K extends CollectionKey>(k: K): RecordOf<K>[] {
    return this.db[k] as unknown as RecordOf<K>[];
  }

  get<K extends CollectionKey>(k: K, id: string | null | undefined): RecordOf<K> | undefined {
    if (!id) return undefined;
    return this.list(k).find((r) => r.id === id);
  }

  log(action: string, module: string, recordId: string, label: string, prev?: unknown, next?: unknown) {
    const now = new Date().toISOString();
    const entry: AuditLog = {
      id: uid('aud'), createdAt: now, updatedAt: now, at: now, user: this.actor.name, role: this.actor.role,
      action, module, recordId, recordLabel: label, prev: prev === undefined ? undefined : brief(prev), next: next === undefined ? undefined : brief(next),
    };
    const logs = this.col('auditLogs');
    logs.unshift(entry);
    if (logs.length > 1500) logs.length = 1500;
  }

  create<K extends CollectionKey>(k: K, data: NewRecord<K>, audit: string | false = 'Created'): RecordOf<K> {
    const now = new Date().toISOString();
    const rec = { ...data, id: data.id ?? uid(k.slice(0, 3)), createdAt: now, updatedAt: now } as unknown as RecordOf<K>;
    this.col(k).unshift(rec);
    if (audit && k !== 'auditLogs') this.log(audit, MODULE_OF[k] ?? k, rec.id, recordLabel(rec));
    return rec;
  }

  update<K extends CollectionKey>(k: K, id: string, patch: Partial<RecordOf<K>>, audit: string | false = 'Updated'): RecordOf<K> | undefined {
    const arr = this.col(k);
    const idx = arr.findIndex((r) => r.id === id);
    if (idx < 0) return undefined;
    const prev = arr[idx];
    const next = { ...prev, ...patch, updatedAt: new Date().toISOString() } as RecordOf<K>;
    arr[idx] = next;
    if (audit) {
      const changed = Object.keys(patch).filter((key) => key !== 'updatedAt' && JSON.stringify((prev as unknown as Record<string, unknown>)[key]) !== JSON.stringify((patch as Record<string, unknown>)[key]));
      const p: Record<string, unknown> = {}, n: Record<string, unknown> = {};
      for (const key of changed.slice(0, 6)) { p[key] = (prev as unknown as Record<string, unknown>)[key]; n[key] = (patch as Record<string, unknown>)[key]; }
      this.log(audit, MODULE_OF[k] ?? k, id, recordLabel(next), changed.length ? p : undefined, changed.length ? n : undefined);
    }
    return next;
  }

  remove<K extends CollectionKey>(k: K, id: string, audit: string | false = 'Deleted') {
    const arr = this.col(k);
    const idx = arr.findIndex((r) => r.id === id);
    if (idx < 0) return;
    const [rec] = arr.splice(idx, 1);
    if (audit) this.log(audit, MODULE_OF[k] ?? k, id, recordLabel(rec), recordLabel(rec), undefined);
  }

  setSettings(patch: Partial<Settings>, audit: string | false = 'Updated settings') {
    this.db.settings = { ...this.db.settings, ...patch };
    if (audit) this.log(audit, 'Settings', 'settings', Object.keys(patch).join(', '));
  }

  /** Generate the next document number from the numbering configuration */
  nextCode(key: string, pad = 4): string {
    const numbering = { ...this.db.settings.numbering };
    const cfg = numbering[key] ?? { prefix: `${key.toUpperCase().slice(0, 3)}-`, next: 1 };
    numbering[key] = { ...cfg, next: cfg.next + 1 };
    this.db.settings = { ...this.db.settings, numbering };
    return `${cfg.prefix}${String(cfg.next).padStart(pad, '0')}`;
  }
}
