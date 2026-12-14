import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Handshake, MessageSquareWarning, Pencil, X } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/common/PageHeader';
import { Tabs } from '@/components/ui/tabs';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/dialog';
import { DetailGrid } from '@/components/common/DetailGrid';
import { StatusBadge } from '@/components/common/StatusBadge';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { DataTable } from '@/components/tables/DataTable';
import { WorkflowSteps } from '@/components/common/WorkflowSteps';
import { ActivityTimeline } from '@/components/common/ActivityTimeline';
import { useDialogs } from '@/components/common/DialogsProvider';
import { Notice } from '@/components/common/Notice';
import { EntityForm } from '@/components/forms/EntityForm';
import NotFound from '@/pages/NotFound';
import { DocumentsSection } from '@/pages/legal-documents/DocumentsSection';
import { notify } from '@/services/mock/workflows';
import { ONBOARDING_STAGES, type Vendor } from '@/types';
import { settlementOutstanding } from '@/utils/calculations';
import { fmtDate, fmtMonth, inr, maskAccount } from '@/utils/formatting';
import { sumBy } from '@/utils/id';
import { vendorFields, vendorFromForm } from './VendorsPage';

export default function VendorDetailPage() {
  const { id } = useParams();
  const { db, run, actor } = useData();
  const { scope, role } = useScope();
  const { can } = usePermissions();
  const L = useLookups();
  const { prompt, confirm } = useDialogs();
  const [editing, setEditing] = useState(false);
  const v = scope('vendors', db.vendors).find((x) => x.id === id) ?? (role === 'superadmin' ? db.vendors.find((x) => x.id === id) : undefined);
  if (!v) return <NotFound />;

  const vehicles = db.vehicles.filter((x) => x.vendorId === v.id);
  const drivers = db.drivers.filter((x) => x.vendorId === v.id);
  const docs = db.documents.filter((d) => d.vendorId === v.id);
  const contracts = db.vendorContracts.filter((c) => c.vendorId === v.id);
  const settlements = db.settlements.filter((s) => s.vendorId === v.id).sort((a, b) => b.month.localeCompare(a.month));
  const trips = db.trips.filter((t) => t.vendorId === v.id);
  const audit = db.auditLogs.filter((a) => a.recordId === v.id);
  const isAdmin = role === 'superadmin';
  const stage = Math.min(v.onboardingStage, ONBOARDING_STAGES.length - 1);
  const inOnboarding = !['Active', 'Rejected', 'Suspended', 'Expired'].includes(v.status);

  const entry = (result: Vendor['stageHistory'][number]['result'], note?: string) => ({ stage, date: new Date().toISOString(), by: actor.name, result, note });

  const approveStage = async () => {
    const ok = await confirm({ title: `Complete "${ONBOARDING_STAGES[stage]}"?`, description: stage >= 4 ? 'This activates the vendor for operations.' : `Moves the vendor to "${ONBOARDING_STAGES[stage + 1]}".`, confirmLabel: 'Approve stage' });
    if (!ok) return;
    run((tx) => {
      const next = stage + 1;
      const status: Vendor['status'] = next >= 5 ? 'Active' : next === 4 ? 'Approved' : 'Under Review';
      tx.update('vendors', v.id, { onboardingStage: next, status, stageHistory: [...v.stageHistory, entry('Completed')] }, `Onboarding: ${ONBOARDING_STAGES[stage]} completed`);
      notify(tx, { title: 'Vendor onboarding', message: `${v.name}: ${ONBOARDING_STAGES[stage]} completed`, type: 'success', link: `/vendors/${v.id}`, audience: ['superadmin', 'vendor'], vendorId: v.id });
    });
    toast.success('Stage approved');
  };
  const reject = async () => {
    const r = await prompt({ title: 'Reject vendor application', fields: [{ name: 'note', label: 'Reason', type: 'textarea', required: true }], submitLabel: 'Reject' });
    if (!r) return;
    run((tx) => tx.update('vendors', v.id, { status: 'Rejected', stageHistory: [...v.stageHistory, entry('Rejected', String(r.note))] }, 'Vendor rejected'));
    toast.success('Vendor rejected');
  };
  const correction = async () => {
    const r = await prompt({ title: 'Request correction / documents', fields: [{ name: 'note', label: 'What needs to be corrected?', type: 'textarea', required: true }], submitLabel: 'Send request' });
    if (!r) return;
    run((tx) => {
      tx.update('vendors', v.id, { status: 'Documents Required', stageHistory: [...v.stageHistory, entry('Correction Requested', String(r.note))] }, 'Correction requested');
      notify(tx, { title: 'Correction requested', message: String(r.note), type: 'warning', link: `/vendors/${v.id}`, audience: ['vendor'], vendorId: v.id });
    });
    toast.success('Correction requested from vendor');
  };
  const resubmit = () => {
    run((tx) => tx.update('vendors', v.id, { status: 'Under Review', stageHistory: [...v.stageHistory, entry('Submitted', 'Corrections submitted')] }, 'Vendor resubmitted'));
    toast.success('Resubmitted for review');
  };

  return (
    <div>
      <PageHeader
        title={<span className="flex items-center gap-2">{v.name} <StatusBadge status={v.status} /></span>}
        description={`${v.vendorCode} · ${v.businessName} · ${v.vendorType}`}
        icon={<Handshake />}
        actions={<>
          {isAdmin && inOnboarding && can('vendors', 'approve') && <>
            <Button variant="outline" onClick={correction}><MessageSquareWarning /> Request correction</Button>
            <Button variant="destructive" onClick={reject}><X /> Reject</Button>
            <Button onClick={approveStage}><Check /> Approve stage</Button>
          </>}
          {!isAdmin && v.status === 'Documents Required' && <Button onClick={resubmit}>Resubmit for review</Button>}
          {can('vendors', 'edit') && <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Edit</Button>}
        </>}
      />
      <StatGrid cols={5}>
        <StatCard label="Vehicles" value={vehicles.length} to={isAdmin ? undefined : '/vehicles'} />
        <StatCard label="Drivers" value={drivers.length} tone="sky" />
        <StatCard label="Trips this year" value={trips.length} tone="violet" />
        <StatCard label="Settled (paid)" value={inr(sumBy(settlements, (s) => sumBy(s.payments, (p) => p.amount)))} />
        <StatCard label="Outstanding" value={inr(sumBy(settlements, settlementOutstanding))} tone="amber" />
      </StatGrid>
      <Card className="mb-5">
        <CardHeader title="Onboarding workflow" description={v.status === 'Rejected' ? 'Application rejected' : inOnboarding ? `Current stage: ${ONBOARDING_STAGES[stage]}` : 'Onboarding complete'} />
        <CardBody>
          <WorkflowSteps steps={ONBOARDING_STAGES} current={v.status === 'Active' ? ONBOARDING_STAGES.length : stage} failed={v.status === 'Rejected'} />
          {v.status === 'Documents Required' && <Notice tone="warning" className="mt-3">{v.stageHistory.filter((h) => h.result === 'Correction Requested').pop()?.note ?? 'Corrections requested'}</Notice>}
        </CardBody>
      </Card>
      <Tabs tabs={[
        {
          key: 'ov', label: 'Business Profile', content: (
            <Card><CardBody><DetailGrid items={[
              { label: 'Owner / contact', value: v.ownerName }, { label: 'Mobile', value: v.mobile }, { label: 'Email', value: v.email },
              { label: 'Address', value: `${v.address}, ${v.city}, ${v.state}`, span: true }, { label: 'PAN', value: v.pan }, { label: 'GSTIN', value: v.gst || '—' }, { label: 'Registration no.', value: v.regNumber || '—' },
              { label: 'Bank', value: `${v.bankName} · ${v.accountHolder}` }, { label: 'Account', value: `${maskAccount(v.accountNumber)} · ${v.ifsc}` },
              { label: 'Onboarded', value: fmtDate(v.onboardingDate) }, { label: 'Agreement', value: `${fmtDate(v.agreementStart)} – ${fmtDate(v.agreementEnd)}` },
              { label: 'Commission type', value: v.commissionType }, { label: 'Payment cycle', value: v.paymentCycle }, { label: 'Remarks', value: v.remarks || '—', span: true },
            ]} /></CardBody></Card>
          ),
        },
        {
          key: 'veh', label: `Vehicles (${vehicles.length})`, content: (
            <DataTable data={vehicles} exportName={`${v.vendorCode}-vehicles`} columns={[
              { key: 'regNumber', header: 'Registration', cell: (x) => <Link className="font-medium text-brand-700 hover:underline" to={`/vehicles/${x.id}`}>{x.regNumber}</Link> },
              { key: 'name', header: 'Vehicle' }, { key: 'category', header: 'Category' }, { key: 'driver', header: 'Driver', value: (x) => L.driverName(x.driverId) },
              { key: 'verificationStatus', header: 'Verification', cell: (x) => <StatusBadge status={x.verificationStatus} /> }, { key: 'status', header: 'Status', cell: (x) => <StatusBadge status={x.status} /> },
            ]} />
          ),
        },
        {
          key: 'drv', label: `Drivers (${drivers.length})`, content: (
            <DataTable data={drivers} exportName={`${v.vendorCode}-drivers`} columns={[
              { key: 'name', header: 'Driver', cell: (x) => <Link className="font-medium text-brand-700 hover:underline" to={`/drivers/${x.id}`}>{x.name}</Link> },
              { key: 'mobile', header: 'Mobile' }, { key: 'licenceNumber', header: 'Licence' }, { key: 'vehicle', header: 'Vehicle', value: (x) => L.vehicleReg(x.vehicleId) },
              { key: 'status', header: 'Status', cell: (x) => <StatusBadge status={x.status} /> },
            ]} />
          ),
        },
        { key: 'docs', label: `Documents (${docs.length})`, content: <DocumentsSection rows={docs} fixedEntity={{ type: 'vendor', id: v.id, vendorId: v.id }} hideHeader /> },
        {
          key: 'con', label: `Contracts (${contracts.length})`, content: (
            <DataTable data={contracts} exportName={`${v.vendorCode}-contracts`} columns={[
              { key: 'contractCode', header: 'Contract' }, { key: 'model', header: 'Model' }, { key: 'rate', header: 'Rate', align: 'right', cell: (c) => (c.model === 'Percentage' || c.model === 'Revenue Sharing' ? `${c.percentage}%` : inr(c.rate)) },
              { key: 'scope', header: 'Scope', value: (c) => (c.vehicleId ? L.vehicleReg(c.vehicleId) : c.vehicleCategory ?? 'All vehicles') },
              { key: 'effectiveFrom', header: 'Effective', cell: (c) => `${fmtDate(c.effectiveFrom)} – ${fmtDate(c.effectiveTo)}` }, { key: 'status', header: 'Status', cell: (c) => <StatusBadge status={c.status} /> },
            ]} toolbar={isAdmin && <Link to="/vendor-contracts"><Button size="sm" variant="outline">Manage contracts</Button></Link>} />
          ),
        },
        {
          key: 'set', label: `Settlements (${settlements.length})`, content: (
            <DataTable data={settlements} exportName={`${v.vendorCode}-settlements`} onRowClick={undefined} columns={[
              { key: 'settlementCode', header: 'Settlement', cell: (s) => <Link className="font-medium text-brand-700 hover:underline" to={`/settlements/${s.id}`}>{s.settlementCode}</Link> },
              { key: 'month', header: 'Month', cell: (s) => fmtMonth(s.month) }, { key: 'acceptedTrips', header: 'Accepted trips', align: 'right' }, { key: 'net', header: 'Net payable', align: 'right', cell: (s) => inr(s.net) },
              { key: 'out', header: 'Outstanding', align: 'right', value: (s) => settlementOutstanding(s), cell: (s) => inr(settlementOutstanding(s)) }, { key: 'status', header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
            ]} />
          ),
        },
        { key: 'hist', label: 'Onboarding History', content: <Card><CardBody><ActivityTimeline items={[...v.stageHistory.map((h) => ({ date: h.date, title: `${ONBOARDING_STAGES[Math.min(h.stage, 5)]} – ${h.result}`, by: h.by, details: h.note })), ...audit.map((a) => ({ date: a.at, title: a.action, by: a.user }))].sort((a, b) => b.date.localeCompare(a.date))} /></CardBody></Card> },
      ]} />
      <Sheet open={editing} onOpenChange={setEditing} title={`Edit ${v.name}`} size="lg" footer={<><Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button><Button type="submit" form="ven-edit">Save</Button></>}>
        {editing && <EntityForm formId="ven-edit" hideActions fields={vendorFields(db)} defaultValues={{ ...v }} onSubmit={(vals) => {
          run((tx) => tx.update('vendors', v.id, vendorFromForm(vals)));
          toast.success('Vendor updated'); setEditing(false);
        }} />}
      </Sheet>
    </div>
  );
}
