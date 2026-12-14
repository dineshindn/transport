import { useParams } from 'react-router-dom';
import { Banknote, PauseCircle, Printer, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/common/PageHeader';
import { Card, CardBody } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useDialogs } from '@/components/common/DialogsProvider';
import NotFound from '@/pages/NotFound';
import { payPayslip } from '@/services/mock/payroll';
import { fmtDate, fmtMonth, inr, maskAccount } from '@/utils/formatting';
import { todayISO } from '@/utils/dates';

export default function PayslipPage() {
  const { id } = useParams();
  const { db, run } = useData();
  const { scope, role } = useScope();
  const { can } = usePermissions();
  const L = useLookups();
  const { prompt } = useDialogs();
  const p = (role === 'superadmin' ? db.payslips : scope('payslips', db.payslips)).find((x) => x.id === id);
  if (!p) return <NotFound />;
  const company = db.settings.company;
  const drv = p.personType === 'driver' ? L.drivers[p.personId] : undefined;
  const emp = p.personType === 'employee' ? L.employees[p.personId] : undefined;
  const rows = Math.max(p.earnings.length, p.deductions.length);

  const pay = async () => {
    const r = await prompt({ title: 'Pay salary', fields: [{ name: 'accountId', label: 'Account', type: 'select', required: true, options: L.options.accounts }, { name: 'date', label: 'Date', type: 'date', required: true }, { name: 'mode', label: 'Mode', type: 'select', required: true, options: db.settings.paymentModes }], defaults: { accountId: db.bankAccounts[0]?.id, date: todayISO(), mode: 'NEFT' } });
    if (!r) return;
    run((tx) => payPayslip(tx, p.id, String(r.accountId), String(r.date), String(r.mode)));
    toast.success('Salary paid');
  };
  const hold = () => { run((tx) => tx.update('payslips', p.id, { paymentStatus: p.paymentStatus === 'Held' ? 'Pending' : 'Held' }, p.paymentStatus === 'Held' ? 'Payment released' : 'Payment held')); toast.success(p.paymentStatus === 'Held' ? 'Released' : 'Payment held'); };

  return (
    <div>
      <div className="no-print">
        <PageHeader title={<span className="flex items-center gap-2">Payslip · {fmtMonth(p.month)} <StatusBadge status={p.paymentStatus} /></span>} description={L.personName(p.personType, p.personId)} icon={<Wallet />}
          actions={<>
            <Button variant="outline" onClick={() => window.print()}><Printer /> Print / PDF</Button>
            {role === 'superadmin' && p.paymentStatus !== 'Paid' && can('payroll', 'approve') && <><Button variant="outline" onClick={hold}><PauseCircle /> {p.paymentStatus === 'Held' ? 'Release' : 'Hold'}</Button>{p.paymentStatus !== 'Held' && <Button onClick={pay}><Banknote /> Pay</Button>}</>}
          </>} />
      </div>
      <Card className="mx-auto max-w-3xl">
        <CardBody className="space-y-6 p-8">
          <div className="flex items-start justify-between border-b border-gray-200 pb-4">
            <div><p className="text-xl font-bold text-brand-700">{company.name}</p><p className="text-xs text-gray-500">{company.address}, {company.city}</p></div>
            <div className="text-right"><p className="font-semibold uppercase tracking-wide text-gray-600">Payslip</p><p className="text-sm">{fmtMonth(p.month)}</p></div>
          </div>
          <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-sm">
            <p><span className="text-gray-500">Name:</span> {L.personName(p.personType, p.personId)}</p>
            <p><span className="text-gray-500">ID:</span> {drv?.driverCode ?? emp?.employeeCode}</p>
            <p><span className="text-gray-500">Designation:</span> {drv ? 'Driver' : emp ? L.positions[emp.positionId]?.name : ''}</p>
            <p><span className="text-gray-500">Salary type:</span> {p.salaryType}</p>
            <p><span className="text-gray-500">Days present:</span> {p.presentDays}</p>
            <p><span className="text-gray-500">Payable days:</span> {p.payableDays}</p>
            {drv && <p><span className="text-gray-500">Bank:</span> {drv.bankName} {maskAccount(drv.bankAccount)}</p>}
            <p><span className="text-gray-500">Paid on:</span> {p.paidOn ? fmtDate(p.paidOn) : '—'} {p.reference && <span className="text-xs text-gray-500">({p.reference})</span>}</p>
          </div>
          <table className="w-full border border-gray-200 text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500"><tr><th className="px-3 py-2">Earnings</th><th className="px-3 py-2 text-right">₹</th><th className="border-l px-3 py-2">Deductions</th><th className="px-3 py-2 text-right">₹</th></tr></thead>
            <tbody>
              {Array.from({ length: rows }).map((_, i) => (
                <tr key={i} className="border-t border-gray-100 align-top">
                  <td className="px-3 py-1.5">{p.earnings[i]?.label}{p.earnings[i]?.note && <p className="text-[11px] text-gray-500">{p.earnings[i].note}</p>}</td><td className="px-3 py-1.5 text-right">{p.earnings[i] ? inr(p.earnings[i].amount) : ''}</td>
                  <td className="border-l px-3 py-1.5">{p.deductions[i]?.label}{p.deductions[i]?.note && <p className="text-[11px] text-gray-500">{p.deductions[i].note}</p>}</td><td className="px-3 py-1.5 text-right">{p.deductions[i] ? inr(p.deductions[i].amount) : ''}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-gray-300 font-semibold"><td className="px-3 py-2">Gross earnings</td><td className="px-3 py-2 text-right">{inr(p.gross)}</td><td className="border-l px-3 py-2">Total deductions</td><td className="px-3 py-2 text-right">{inr(p.totalDeductions)}</td></tr>
            </tbody>
          </table>
          <div className="flex items-center justify-between rounded-lg bg-brand-50 p-4"><span className="font-semibold text-brand-900">Net pay</span><span className="text-2xl font-bold text-brand-800">{inr(p.net)}</span></div>
          {p.employer.length > 0 && <p className="text-xs text-gray-500">Employer contributions (not deducted): {p.employer.map((e) => `${e.label} ${inr(e.amount)}`).join(' · ')}</p>}
          <p className="border-t pt-3 text-[11px] text-gray-400">Computer-generated payslip (demo). Statutory amounts use illustrative configurable rates and must be verified before real use.</p>
        </CardBody>
      </Card>
    </div>
  );
}
