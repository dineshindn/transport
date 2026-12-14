import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import { useDialogs } from '@/components/common/DialogsProvider';
import { DRIVER_EXPENSE_CATEGORIES, type Attachment, type Expense, type Trip } from '@/types';
import { todayISO } from '@/utils/dates';
import { notify } from '@/services/mock/workflows';

export const PAID_BY = ['Paid by me (cash / UPI)', 'Company fuel card', 'FASTag (company)', 'Vendor account'];

/** Expense claim dialog shared by the driver trip screen, driver/vendor expense pages. */
export function useExpenseClaim() {
  const { db, run } = useData();
  const { role, driverId, vendorId } = useAuth();
  const { prompt } = useDialogs();

  return async (ctx: { trip?: Trip; vehicleId?: string | null } = {}) => {
    const trip = ctx.trip;
    const me = role === 'driver' ? db.drivers.find((d) => d.id === driverId) : undefined;
    const vehicleOptions = (role === 'vendor' ? db.vehicles.filter((v) => v.vendorId === vendorId) : role === 'driver' ? db.vehicles.filter((v) => v.driverId === driverId || v.id === me?.vehicleId) : db.vehicles).map((v) => ({ value: v.id, label: v.regNumber }));
    const v = await prompt({
      title: trip ? `Add expense – ${trip.tripCode}` : 'New expense claim',
      description: role === 'superadmin' ? undefined : 'Claims are reviewed by Karunadu. Out-of-pocket amounts are reimbursed after approval.',
      submitLabel: 'Submit claim',
      defaults: { date: trip?.date ?? todayISO(), category: 'Toll', paidBy: role === 'vendor' ? PAID_BY[3] : PAID_BY[0], vehicleId: trip?.vehicleId ?? ctx.vehicleId ?? me?.vehicleId ?? vehicleOptions[0]?.value ?? '' },
      fields: [
        { name: 'category', label: 'Expense type', type: 'select', options: DRIVER_EXPENSE_CATEGORIES, required: true },
        { name: 'amount', label: 'Amount (₹)', type: 'number', min: 1, required: true },
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'vehicleId', label: 'Vehicle', type: 'select', options: vehicleOptions, disabled: !!trip },
        { name: 'paidBy', label: 'Paid by', type: 'select', options: PAID_BY, required: true },
        { name: 'reference', label: 'Bill / receipt no.' },
        { name: 'description', label: 'Description', type: 'textarea', required: true, placeholder: trip ? `e.g. Toll at Perungalathur for ${trip.tripCode}` : '' },
        { name: 'receipt', label: 'Receipt photo / PDF', type: 'file' },
      ],
    });
    if (!v) return;
    const reimbursable = String(v.paidBy) === PAID_BY[0];
    run((tx) => {
      const veh = (v.vehicleId as string) || trip?.vehicleId || null;
      const vehicle = veh ? tx.get('vehicles', veh) : undefined;
      const rec = tx.create('expenses', {
        expenseCode: tx.nextCode('expense', 4), date: String(v.date), vehicleId: veh, vendorId: role === 'vendor' ? vendorId : trip?.vendorId ?? vehicle?.vendorId ?? null,
        category: String(v.category), amount: Number(v.amount), paymentMode: String(v.paidBy), reference: String(v.reference ?? ''), description: String(v.description),
        status: 'Pending', driverId: role === 'driver' ? driverId : trip?.driverId ?? null, tripId: trip?.id ?? null,
        submittedBy: role === 'driver' ? 'Driver' : role === 'vendor' ? 'Vendor' : 'Company', receipt: v.receipt as Attachment | undefined,
        reimbursable, reimbursementStatus: reimbursable ? 'Pending' : 'Not applicable',
      } as Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>, 'Expense claim submitted');
      if (role !== 'superadmin') notify(tx, { title: 'New expense claim', message: `${rec.expenseCode}: ${rec.category} ₹${rec.amount}${trip ? ` (${trip.tripCode})` : ''}`, type: 'info', link: '/expenses', audience: ['superadmin'] });
    });
    toast.success('Expense claim submitted for approval');
  };
}
