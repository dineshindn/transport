import { Banknote, CreditCard, MapPin, MessageSquare, Plug, Route, ShieldCheck, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/PageHeader';
import { Card, CardBody } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/common/Notice';

const INTEGRATIONS = [
  { name: 'GPS / Telematics', icon: MapPin, desc: 'Live vehicle location, geofencing, over-speed and idle alerts, odometer sync.', uses: 'Trips, Vehicles, Fuel' },
  { name: 'Vahan / Sarathi (RC & DL verification)', icon: ShieldCheck, desc: 'Verify registration certificates and driving licences against government records.', uses: 'Vehicles, Drivers, Documents' },
  { name: 'MoveInSync / ETS trip feed', icon: Route, desc: 'Automatic import of employee-transport rosters and trip sheets instead of CSV upload.', uses: 'Trip Upload, Billing' },
  { name: 'SMS gateway', icon: Smartphone, desc: 'Trip assignment, OTP and expiry alerts to drivers and vendors.', uses: 'Notifications' },
  { name: 'WhatsApp Business', icon: MessageSquare, desc: 'Payslips, settlement statements and invoice reminders via WhatsApp.', uses: 'Payroll, Settlements, Billing' },
  { name: 'Bank statement / payouts API', icon: Banknote, desc: 'Bulk salary & vendor payouts and automatic bank reconciliation.', uses: 'Finance, Payroll, Settlements' },
  { name: 'Payment gateway', icon: CreditCard, desc: 'Customer online invoice payments with auto receipt posting.', uses: 'Billing' },
  { name: 'Accounting export (Tally / Zoho Books)', icon: Plug, desc: 'Export vouchers, invoices and payroll journals.', uses: 'Finance' },
];

export default function IntegrationsPage() {
  return (
    <div>
      <PageHeader title="Integrations" description="Placeholders for future third-party integrations. Nothing on this page connects to a real service." icon={<Plug />} />
      <Notice tone="warning" className="mb-5">This is a frontend-only prototype: integrations are <b>not implemented</b>. Buttons below are disabled placeholders to illustrate the planned architecture.</Notice>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {INTEGRATIONS.map((i) => (
          <Card key={i.name}>
            <CardBody className="flex h-full flex-col gap-3">
              <div className="flex items-start justify-between">
                <div className="rounded-lg bg-gray-100 p-2 text-gray-600"><i.icon className="h-5 w-5" /></div>
                <Badge tone="gray">Not connected</Badge>
              </div>
              <div className="flex-1">
                <p className="font-semibold text-gray-900">{i.name}</p>
                <p className="mt-1 text-sm text-gray-600">{i.desc}</p>
                <p className="mt-2 text-xs text-gray-500">Used by: {i.uses}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => toast.info('Integration placeholder – not available in the prototype')}>Configure (placeholder)</Button>
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}
