import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { CollectionKey, DB, RecordOf, Settings } from '@/types';
import { generateSeed, SEED_VERSION } from '@/data/mock/seed';
import { validateSeed } from '@/data/mock/validate';
import { Tx, type Actor, type NewRecord } from '@/services/mock/Tx';
import { useAuth } from './AuthContext';
import { defaultSettings } from '@/data/mock/defaults';

const STORAGE_KEY = `mjt-db-v${SEED_VERSION}`;

function loadDB(): DB {
  try {
    // drop data saved by older seed versions
    Object.keys(localStorage).filter((k) => k.startsWith('mjt-db-v') && k !== STORAGE_KEY).forEach((k) => localStorage.removeItem(k));
    localStorage.removeItem('mjt-session'); // pre-login demo role switcher
  } catch { /* storage unavailable */ }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DB;
      // merge settings defaults so new settings keys survive upgrades
      parsed.settings = { ...defaultSettings(), ...parsed.settings };
      return parsed;
    }
  } catch { /* fall through to fresh seed */ }
  const db = generateSeed();
  if (import.meta.env.DEV) {
    const problems = validateSeed(db);
    if (problems.length) console.warn('[mock data] integrity issues', problems);
  }
  return db;
}

interface DataValue {
  db: DB;
  /** Run several writes atomically (one state update, consistent across modules) */
  run: <T>(fn: (tx: Tx) => T) => T;
  create: <K extends CollectionKey>(k: K, data: NewRecord<K>, audit?: string | false) => RecordOf<K>;
  update: <K extends CollectionKey>(k: K, id: string, patch: Partial<RecordOf<K>>, audit?: string | false) => void;
  remove: <K extends CollectionKey>(k: K, id: string) => void;
  updateSettings: (patch: Partial<Settings>, audit?: string) => void;
  resetDemo: () => void;
  actor: Actor;
}

const Ctx = createContext<DataValue | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<DB>(loadDB);
  const dbRef = useRef(db);
  const { role, vendorId, driverId, userId } = useAuth();

  const actor: Actor = useMemo(() => {
    const user = userId ? db.users.find((u) => u.id === userId) : undefined;
    if (user && role === 'superadmin') return { name: user.name, role };
    if (role === 'vendor') {
      const v = db.vendors.find((x) => x.id === vendorId);
      return { name: v ? `${v.ownerName} (${v.name})` : 'Vendor user', role };
    }
    if (role === 'driver') {
      const d = db.drivers.find((x) => x.id === driverId);
      return { name: d ? d.name : 'Driver user', role };
    }
    return { name: 'Dinesh', role };
  }, [role, vendorId, driverId, userId, db.users, db.vendors, db.drivers]);
  const actorRef = useRef(actor);
  actorRef.current = actor;

  // Persist to localStorage (debounced)
  const warned = useRef(false);
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
      } catch {
        if (!warned.current) {
          warned.current = true;
          toast.error('Browser storage is full – changes will last only for this session.');
        }
      }
    }, 400);
    return () => clearTimeout(t);
  }, [db]);

  const run = useCallback(<T,>(fn: (tx: Tx) => T): T => {
    const tx = new Tx(dbRef.current, actorRef.current);
    const result = fn(tx);
    dbRef.current = tx.db;
    setDb(tx.db);
    return result;
  }, []);

  const value: DataValue = useMemo(() => ({
    db,
    run,
    actor,
    create: (k, data, audit) => run((tx) => tx.create(k, data, audit)),
    update: (k, id, patch, audit) => { run((tx) => tx.update(k, id, patch, audit)); },
    remove: (k, id) => run((tx) => tx.remove(k, id)),
    updateSettings: (patch, audit) => run((tx) => tx.setSettings(patch, audit ?? 'Updated settings')),
    resetDemo: () => {
      const fresh = generateSeed();
      dbRef.current = fresh;
      setDb(fresh);
    },
  }), [db, run, actor]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useData must be used inside DataProvider');
  return v;
}
