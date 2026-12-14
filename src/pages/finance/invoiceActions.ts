import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useLookups } from '@/hooks/useLookups';
import { useDialogs } from '@/components/common/DialogsProvider';
import { addCreditNote, approveInvoice, cancelInvoice, recordInvoicePayment } from '@/services/mock/workflows';
import { invoiceOutstanding } from '@/utils/calculations';
import { inr } from '@/utils/formatting';
import { todayISO } from '@/utils/dates';
import type { Invoice } from '@/types';

export function useInvoiceActions() {
  const { db, run } = useData();
  const L = useLookups();
  const { prompt, confirm } = useDialogs();

  const approve = (inv: Invoice) => { run((tx) => approveInvoice(tx, inv.id)); toast.success(`${inv.invoiceNumber} approved – trips marked Invoiced`); };
  const cancel = async (inv: Invoice) => {
    if (!(await confirm({ title: `Cancel ${inv.invoiceNumber}?`, description: 'Trips are released and can be invoiced again.', danger: true, confirmLabel: 'Cancel invoice' }))) return;
    run((tx) => cancelInvoice(tx, inv.id));
    toast.success('Invoice cancelled');
  };
  const pay = async (inv: Invoice) => {
    const out = invoiceOutstanding(inv);
    const r = await prompt({
      title: `Record receipt – ${inv.invoiceNumber}`, description: `Outstanding ${inr(out)}`,
      fields: [
        { name: 'amount', label: 'Amount received (₹)', type: 'number', required: true, min: 1, max: out },
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'mode', label: 'Mode', type: 'select', required: true, options: db.settings.paymentModes },
        { name: 'accountId', label: 'Deposited to', type: 'select', required: true, options: L.options.accounts },
        { name: 'reference', label: 'Reference / UTR' },
      ],
      defaults: { amount: out, date: todayISO(), mode: 'NEFT', accountId: db.bankAccounts[0]?.id }, submitLabel: 'Record receipt',
    });
    if (!r) return;
    run((tx) => recordInvoicePayment(tx, inv.id, { amount: Number(r.amount), date: String(r.date), mode: String(r.mode), accountId: String(r.accountId), reference: String(r.reference ?? '') }));
    toast.success('Payment recorded');
  };
  const credit = async (inv: Invoice) => {
    const r = await prompt({
      title: `Credit note – ${inv.invoiceNumber}`,
      fields: [{ name: 'amount', label: 'Amount (₹)', type: 'number', required: true, min: 1, max: invoiceOutstanding(inv) }, { name: 'reason', label: 'Reason', type: 'textarea', required: true }, { name: 'date', label: 'Date', type: 'date', required: true }],
      defaults: { date: todayISO() }, submitLabel: 'Issue credit note',
    });
    if (!r) return;
    run((tx) => addCreditNote(tx, inv.id, Number(r.amount), String(r.reason), String(r.date)));
    toast.success('Credit note issued');
  };
  return { approve, cancel, pay, credit };
}
