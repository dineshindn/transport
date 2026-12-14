import { AlertOctagon, Check, HandHeart, X } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { fieldFilter } from '@/components/tables/DataTable';
import { Notice } from '@/components/common/Notice';
import { DetailGrid } from '@/components/common/DetailGrid';
import { INCIDENT_TYPES, type Attachment, type Incident } from '@/types';
import { fmtDate, inr } from '@/utils/formatting';
import { todayISO } from '@/utils/dates';
import { sumBy } from '@/utils/id';

export default function IncidentsPage() {
  const { db, run } = useData();
  const { role, scope } = useScope();
  const L = useLookups();
  const isAdmin = role === 'superadmin';
  const rows = isAdmin ? db.incidents : scope('incidents', db.incidents);
  const vehicles = isAdmin ? db.vehicles : scope('vehicles', db.vehicles);

  const decide = (i: Incident, ok: boolean) => {
    const recoverable = i.responsibility === 'Driver' || i.responsibility === 'Vendor';
    run((tx) => tx.update('incidents', i.id, { approvalStatus: ok ? 'Approved' : 'Rejected', recoveryStatus: ok && recoverable ? 'Pending' : 'Not Applicable' }, ok ? 'Incident approved' : 'Incident rejected'));
    toast.success(ok ? (recoverable ? `Approved – will be deducted in ${i.responsibility === 'Driver' ? 'payroll' : 'vendor settlement'}` : 'Approved') : 'Rejected');
  };

  return (
    <EntityPage
      collection="incidents"
      module="incidents"
      title="Challans, Accidents & Incidents"
      singular="Incident"
      icon={<AlertOctagon />}
      description="Traffic challans, accidents, damage, penalties and insurance claims with responsibility and recovery tracking."
      beforeTable={<Notice className="mb-4">Recoveries are applied <b>only after approval</b>: driver-responsible amounts are deducted in the next open payroll, vendor-responsible amounts in the vendor settlement.</Notice>}
      rows={rows}
      code={{ field: 'incidentCode', key: 'incident', pad: 4 }}
      defaults={{ approvalStatus: 'Pending', recoveryStatus: 'Pending', documents: [], date: todayISO() }}
      fields={() => [
        { name: 'vehicleId', label: 'Vehicle', type: 'select', required: true, options: vehicles.map((v) => ({ value: v.id, label: v.regNumber })) },
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'type', label: 'Type', type: 'select', required: true, options: INCIDENT_TYPES },
        { name: 'amount', label: 'Amount (₹)', type: 'number', required: true, min: 0 },
        { name: 'responsibility', label: 'Responsibility', type: 'select', required: true, options: ['Company', 'Driver', 'Vendor', 'Third Party', 'Insurance'] },
        { name: 'description', label: 'Description', type: 'textarea', required: true, span: 2 },
        { name: 'doc', label: 'Supporting document', type: 'file', span: 2 },
      ]}
      toForm={(i) => ({ ...i, doc: null })}
      fromForm={(v, prev) => {
        const veh = L.vehicles[String(v.vehicleId)];
        return { vehicleId: String(v.vehicleId), driverId: veh?.driverId ?? null, vendorId: veh?.vendorId ?? null, date: String(v.date), type: String(v.type), amount: Number(v.amount), responsibility: v.responsibility as Incident['responsibility'], description: String(v.description), documents: [...(prev?.documents ?? []), ...(v.doc ? [v.doc as Attachment] : [])] };
      }}
      allowEdit={(i) => i.approvalStatus === 'Pending'}
      allowDelete={(i) => i.approvalStatus !== 'Approved'}
      initialSort={{ key: 'date', desc: true }}
      dateFilter={{ value: (i) => i.date }}
      columns={[
        { key: 'incidentCode', header: 'Incident' },
        { key: 'date', header: 'Date', cell: (i) => fmtDate(i.date) },
        { key: 'type', header: 'Type' },
        { key: 'vehicle', header: 'Vehicle', value: (i) => L.vehicleReg(i.vehicleId) },
        { key: 'driver', header: 'Driver', value: (i) => L.driverName(i.driverId) },
        { key: 'amount', header: 'Amount', align: 'right', cell: (i) => <b>{inr(i.amount)}</b> },
        { key: 'responsibility', header: 'Responsibility' },
        { key: 'approvalStatus', header: 'Approval', cell: (i) => <StatusBadge status={i.approvalStatus} /> },
        { key: 'recoveryStatus', header: 'Recovery', cell: (i) => <span><StatusBadge status={i.recoveryStatus} />{i.recoveredIn && <span className="ml-1 text-xs text-gray-500">{i.recoveredIn}</span>}</span> },
      ]}
      filters={[fieldFilter('type', 'Type', INCIDENT_TYPES), fieldFilter('responsibility', 'Responsibility', ['Company', 'Driver', 'Vendor', 'Third Party', 'Insurance']), fieldFilter('approvalStatus', 'Approval', ['Pending', 'Approved', 'Rejected']), fieldFilter('recoveryStatus', 'Recovery', ['Not Applicable', 'Pending', 'Recovered', 'Waived'])]}
      stats={(r) => [
        { label: 'Incidents', value: r.length, icon: <AlertOctagon /> },
        { label: 'Pending approval', value: r.filter((i) => i.approvalStatus === 'Pending').length, tone: 'amber' },
        { label: 'Total amount', value: inr(sumBy(r, (i) => i.amount)), tone: 'red' },
        { label: 'Pending recovery', value: inr(sumBy(r.filter((i) => i.approvalStatus === 'Approved' && i.recoveryStatus === 'Pending'), (i) => i.amount)), tone: 'violet' },
        { label: 'Recovered', value: inr(sumBy(r.filter((i) => i.recoveryStatus === 'Recovered'), (i) => i.amount)) },
      ]}
      detail={(i) => (
        <DetailGrid cols={2} items={[
          { label: 'Type', value: i.type }, { label: 'Date', value: fmtDate(i.date) }, { label: 'Vehicle', value: L.vehicleReg(i.vehicleId) }, { label: 'Driver', value: L.driverName(i.driverId) },
          { label: 'Vendor', value: i.vendorId ? L.vendorName(i.vendorId) : 'Company fleet' }, { label: 'Amount', value: inr(i.amount) }, { label: 'Responsibility', value: i.responsibility },
          { label: 'Recovery', value: `${i.recoveryStatus}${i.recoveredIn ? ` (${i.recoveredIn})` : ''}` }, { label: 'Description', value: i.description, span: true },
          { label: 'Documents', value: i.documents.length ? i.documents.map((d) => d.name).join(', ') : 'None', span: true },
        ]} />
      )}
      actions={[
        { label: 'Approve', icon: <Check />, permission: 'approve', show: (i) => i.approvalStatus === 'Pending', onClick: (i) => decide(i, true) },
        { label: 'Reject', icon: <X />, permission: 'reject', danger: true, show: (i) => i.approvalStatus === 'Pending', onClick: (i) => decide(i, false) },
        { label: 'Waive recovery', icon: <HandHeart />, permission: 'approve', show: (i) => i.approvalStatus === 'Approved' && i.recoveryStatus === 'Pending', onClick: (i) => { run((tx) => tx.update('incidents', i.id, { recoveryStatus: 'Waived' }, 'Recovery waived')); toast.success('Recovery waived'); } },
      ]}
    />
  );
}
