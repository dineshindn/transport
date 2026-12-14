export type ID = string;

export interface BaseRecord {
  id: ID;
  createdAt: string;
  updatedAt: string;
}

export type ActiveStatus = 'Active' | 'Inactive';

export interface Attachment {
  name: string;
  type: string;
  size: number;
  dataUrl?: string;
}

export interface HistoryEntry {
  date: string;
  action: string;
  by: string;
  details?: string;
}

/** Generic master-data record (departments, fuel types, leave types, ...) */
export interface MasterRecord extends BaseRecord {
  name: string;
  code?: string;
  description?: string;
  /** Optional numeric attribute, e.g. annual quota for leave types */
  value?: number;
  status: ActiveStatus;
}
