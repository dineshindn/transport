import { daysUntil } from '@/utils/formatting';

export type ExpiryState = 'Valid' | 'Expiring Soon' | 'Expired' | 'No Expiry';

export function expiryState(expiryDate: string | null | undefined, alertDays = 30): ExpiryState {
  if (!expiryDate) return 'No Expiry';
  const d = daysUntil(expiryDate);
  if (d < 0) return 'Expired';
  if (d <= alertDays) return 'Expiring Soon';
  return 'Valid';
}
