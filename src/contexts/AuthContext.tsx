import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Role } from '@/types';

export interface Session {
  /** Logged-in user (null = signed out) */
  userId: string | null;
  role: Role;
  vendorId: string;
  driverId: string;
  loginAt: string;
}

interface AuthValue extends Session {
  isAuthenticated: boolean;
  /** remember=false keeps the session only for this browser tab (sessionStorage) */
  login: (s: Omit<Session, 'loginAt'>, remember?: boolean) => void;
  logout: () => void;
}

const KEY = 'mjt-session-v2';
const SIGNED_OUT: Session = { userId: null, role: 'superadmin', vendorId: '', driverId: '', loginAt: '' };
const Ctx = createContext<AuthValue | null>(null);

function load(): Session {
  try {
    const raw = localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY);
    return raw ? { ...SIGNED_OUT, ...(JSON.parse(raw) as Partial<Session>) } : SIGNED_OUT;
  } catch {
    return SIGNED_OUT;
  }
}

/**
 * Demo authentication (frontend only). Credentials are checked against the mock `users`
 * collection on the login page; the session is kept in localStorage until logout.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(load);
  const [remember, setRemember] = useState(() => !!localStorage.getItem(KEY));
  useEffect(() => {
    try {
      localStorage.removeItem(KEY);
      sessionStorage.removeItem(KEY);
      if (session.userId) (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(session));
    } catch { /* ignore */ }
  }, [session, remember]);

  const login = useCallback((s: Omit<Session, 'loginAt'>, keep = true) => { setRemember(keep); setSession({ ...s, loginAt: new Date().toISOString() }); }, []);
  const logout = useCallback(() => setSession(SIGNED_OUT), []);

  return <Ctx.Provider value={{ ...session, isAuthenticated: !!session.userId, login, logout }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
