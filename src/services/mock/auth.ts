import type { AppUser, DB } from '@/types';
import type { Session } from '@/contexts/AuthContext';
import { DEMO_PASSWORD } from '@/data/mock/seed';

export const MAX_FAILED_LOGINS = 5;

export type AuthResult = { ok: true; user: AppUser } | { ok: false; error: string; user?: AppUser };

export const passwordOf = (u: AppUser) => u.password ?? DEMO_PASSWORD;

/** Demo credential check against the mock users collection (no server, no hashing – prototype only). */
export function authenticate(db: DB, login: string, password: string): AuthResult {
  const key = login.trim().toLowerCase();
  const digits = key.replace(/\D/g, '');
  const user = db.users.find((u) => u.username?.toLowerCase() === key || u.email.toLowerCase() === key || u.userCode.toLowerCase() === key || (digits.length >= 10 && u.mobile.replace(/\D/g, '') === digits));
  if (!user) return { ok: false, error: 'No account found for this username / email / user ID.' };
  if (user.status === 'Locked') return { ok: false, error: 'This account is locked. Ask a superadmin to unlock it.', user };
  if (user.status === 'Inactive') return { ok: false, error: 'This account is inactive.', user };
  if (passwordOf(user) !== password) return { ok: false, error: 'Incorrect password.', user };
  if (user.role === 'vendor') {
    const v = db.vendors.find((x) => x.id === user.linkedId);
    if (!v) return { ok: false, error: 'This vendor account is not linked to a vendor record.', user };
    if (v.status === 'Suspended' || v.status === 'Rejected') return { ok: false, error: `Vendor "${v.name}" is ${v.status.toLowerCase()} – portal access is disabled.`, user };
  }
  if (user.role === 'driver' && !db.drivers.some((d) => d.id === user.linkedId)) return { ok: false, error: 'This driver account is not linked to a driver record.', user };
  return { ok: true, user };
}

export function sessionFor(user: AppUser): Omit<Session, 'loginAt'> {
  return {
    userId: user.id,
    role: user.role,
    vendorId: user.role === 'vendor' ? user.linkedId ?? '' : '',
    driverId: user.role === 'driver' ? user.linkedId ?? '' : '',
  };
}
