import type { DB, PersonType } from '@/types';
import { sumBy } from '@/utils/id';

export interface LeaveBalance {
  leaveType: string;
  quota: number;
  used: number;
  pending: number;
  balance: number;
}

/** Leave balance for the current calendar year using leave-type quotas from master data. */
export function leaveBalances(db: DB, personType: PersonType, personId: string): LeaveBalance[] {
  const year = String(new Date().getFullYear());
  return db.leaveTypes.filter((t) => t.status === 'Active').map((t) => {
    const mine = db.leaves.filter((l) => l.personType === personType && l.personId === personId && l.leaveType === t.name && l.from.startsWith(year));
    const used = sumBy(mine.filter((l) => l.status === 'Approved'), (l) => l.days);
    const pending = sumBy(mine.filter((l) => l.status === 'Pending'), (l) => l.days);
    const quota = t.value ?? 0;
    return { leaveType: t.name, quota, used, pending, balance: quota ? Math.max(0, quota - used) : 0 };
  });
}
