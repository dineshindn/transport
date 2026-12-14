import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { IdCard, Pencil, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/common/PageHeader';
import { Tabs } from '@/components/ui/tabs';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/misc';
import { Sheet } from '@/components/ui/dialog';
import { DetailGrid } from '@/components/common/DetailGrid';
import { StatusBadge } from '@/components/common/StatusBadge';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { DataTable } from '@/components/tables/DataTable';
import { ActivityTimeline } from '@/components/common/ActivityTimeline';
import { useDialogs } from '@/components/common/DialogsProvider';
import { EntityForm } from '@/components/forms/EntityForm';
import NotFound from '@/pages/NotFound';
import { DocumentsSection } from '@/pages/legal-documents/DocumentsSection';
import { assignDriver } from '@/pages/vehicles/vehicleActions';
import { advanceBalance, attendancePercent, expiryState, summarizeAttendance } from '@/utils/calculations';
import { fmtDate, fmtMonth, inr, maskAccount } from '@/utils/formatting';
import { currentMonth, monthRange } from '@/utils/dates';
import { sumBy } from '@/utils/id';
import { driverFields, driverFromForm, driverToForm } from './driverFields';

export default function DriverDetailPage() {
  const { id } = useParams();
  const { db, run } = useData();
  const { scope, role, vendorId } = useScope();
  const { can } = usePermissions();
  const L = useLookups();
  const { prompt } = useDialogs();
  const [editing, setEditing] = useState(false);
  const d = scope('drivers', db.drivers).find((x) => x.id === id);
  if (!d) return <NotFound />;

  const month = currentMonth();
  const { from, to } = monthRange(month);
  const att = db.attendance.filter((a) => a.personType === 'driver' && a.personId === d.id).sort((a, b) => b.date.localeCompare(a.date));
  const monthAtt = summarizeAttendance(att.filter((a) => a.date >= from && a.date <= to));
  const trips = db.trips.filter((t) => t.driverId === d.id);
  const docs = db.documents.filter((x) => x.entityType === 'driver' && x.entityId === d.id);
  const structure = db.salaryStructures.find((s) => s.personType === 'driver' && s.personId === d.id && s.status === 'Active');
  const payslips = db.payslips.filter((p) => p.personType === 'driver' && p.personId === d.id).sort((a, b) => b.month.localeCompare(a.month));
  const advances = db.advances.filter((a) => a.driverId === d.id);
  const incentives = db.incentives.filter((i) => i.driverId === d.id);
  const perf = db.driverPerformance.filter((p) => p.driverId === d.id).sort((a, b) => b.month.localeCompare(a.month));
  const incidents = db.incidents.filter((i) => i.driverId === d.id);
  const audit = db.auditLogs.filter((a) => a.recordId === d.id);
  const canEdit = can('drivers', 'edit');

  const assign = async () => {
    const opts = db.vehicles.filter((v) => (d.vendorId ? v.vendorId === d.vendorId : !v.vendorId) && v.status !== 'Out of Service').map((v) => ({ value: v.id, label: `${v.regNumber} · ${v.name}${v.driverId && v.driverId !== d.id ? ` (driver: ${L.driverName(v.driverId)})` : ''}` }));
    const r = await prompt({ title: `Assign vehicle – ${d.name}`, fields: [{ name: 'vehicleId', label: 'Vehicle', type: 'select', required: true, options: opts }], defaults: { vehicleId: d.vehicleId ?? '' }, submitLabel: 'Assign' });
    if (!r) return;
    const v = db.vehicles.find((x) => x.id === r.vehicleId);
    run((tx) => assignDriver(tx, String(r.vehicleId), d.id, v?.driverId ?? null));
    toast.success('Vehicle assigned');
  };

  return (
    <div>
      <PageHeader
        title={<span className="flex items-center gap-3"><Avatar name={d.name} src={d.photo} />{d.name} <StatusBadge status={d.status} /></span>}
        description={`${d.driverCode} · ${L.vendorName(d.vendorId)} · ${d.salaryType}`}
        actions={canEdit && <><Button variant="outline" onClick={assign}><Truck /> Assign vehicle</Button><Button onClick={() => setEditing(true)}><Pencil /> Edit</Button></>}
      />
      <StatGrid cols={6}>
        <StatCard label="Trips (all time)" value={trips.length} icon={<IdCard />} />
        <StatCard label={`Attendance ${fmtMonth(month)}`} value={`${attendancePercent(monthAtt)}%`} tone="sky" />
        <StatCard label="OT hours (month)" value={monthAtt.overtimeHours} tone="violet" />
        <StatCard label="Advance balance" value={inr(sumBy(advances, advanceBalance))} tone="amber" />
        <StatCard label="Last net pay" value={payslips[0] ? inr(payslips[0].net) : '—'} />
        <StatCard label="Rating" value={`${d.rating.toFixed(1)} ★`} tone="amber" />
      </StatGrid>
      <Tabs tabs={[
        {
          key: 'ov', label: 'Overview', content: (
            <Card><CardBody>
              <DetailGrid items={[
                { label: 'Driver ID', value: d.driverCode }, { label: 'Mobile', value: d.mobile }, { label: 'Email', value: d.email || '—' },
                { label: 'Date of birth', value: fmtDate(d.dob) }, { label: 'Blood group', value: d.bloodGroup }, { label: 'ID document', value: maskAccount(d.idDocNumber) },
                { label: 'Licence', value: `${d.licenceNumber} (${d.licenceType})` }, { label: 'Licence validity', value: <span>{fmtDate(d.licenceIssueDate)} – {fmtDate(d.licenceExpiryDate)} <StatusBadge status={expiryState(d.licenceExpiryDate, db.settings.expiryAlertDays)} /></span> },
                { label: 'Joining date', value: fmtDate(d.joiningDate) }, { label: 'Shift', value: `${d.slotFrom || '—'} – ${d.slotTo || '—'}` },
                { label: 'Employer', value: d.vendorId ? <Link className="text-brand-700 hover:underline" to={`/vendors/${d.vendorId}`}>{L.vendorName(d.vendorId)}</Link> : 'Karunadu (Company)' },
                { label: 'Current vehicle', value: d.vehicleId ? <Link className="text-brand-700 hover:underline" to={`/vehicles/${d.vehicleId}`}>{L.vehicleReg(d.vehicleId)}</Link> : 'Not assigned' },
                { label: 'Availability', value: <StatusBadge status={d.leaveStatus} /> }, { label: 'Emergency contact', value: `${d.emergencyContactName} (${d.emergencyContactPhone})` },
                { label: 'Bank', value: `${d.bankName} ${maskAccount(d.bankAccount)} ${d.ifsc}` },
                { label: 'Present address', value: d.presentAddress, span: true }, { label: 'Permanent address', value: d.permanentAddress, span: true },
              ]} />
            </CardBody></Card>
          ),
        },
        { key: 'docs', label: `Documents (${docs.length})`, content: <DocumentsSection rows={docs} fixedEntity={{ type: 'driver', id: d.id, vendorId: d.vendorId }} hideHeader /> },
        {
          key: 'assign', label: 'Assignment History', content: (
            <DataTable data={d.assignmentHistory.map((h, i) => ({ ...h, id: String(i) }))} exportName={`${d.driverCode}-assignments`} columns={[
              { key: 'vehicle', header: 'Vehicle', value: (h) => L.vehicleReg(h.vehicleId), cell: (h) => <Link className="text-brand-700 hover:underline" to={`/vehicles/${h.vehicleId}`}>{L.vehicleReg(h.vehicleId)}</Link> },
              { key: 'from', header: 'From', cell: (h) => fmtDate(h.from) }, { key: 'to', header: 'To', cell: (h) => (h.to ? fmtDate(h.to) : <StatusBadge status="Current" />) }, { key: 'by', header: 'Assigned by' },
            ]} />
          ),
        },
        {
          key: 'att', label: 'Attendance', content: (
            <DataTable data={att} exportName={`${d.driverCode}-attendance`} dateFilter={{ value: (a) => a.date }} initialSort={{ key: 'date', desc: true }} columns={[
              { key: 'date', header: 'Date', cell: (a) => fmtDate(a.date) }, { key: 'shift', header: 'Shift' }, { key: 'clockIn', header: 'In' }, { key: 'clockOut', header: 'Out' },
              { key: 'hours', header: 'Hours', align: 'right' }, { key: 'overtimeHours', header: 'OT', align: 'right' }, { key: 'status', header: 'Status', cell: (a) => <StatusBadge status={a.status} /> },
              { key: 'approvalStatus', header: 'Approval', cell: (a) => <StatusBadge status={a.approvalStatus} /> },
            ]} />
          ),
        },
        {
          key: 'sal', label: 'Salary', content: (
            <div className="space-y-4">
              <Card>
                <CardHeader title="Salary structure" description={structure ? `Effective from ${fmtDate(structure.effectiveFrom)} · payroll by ${structure.payrollBy}` : 'No active structure'} actions={<Link to="/payroll"><Button size="sm" variant="outline">Payroll</Button></Link>} />
                {structure && <CardBody><DetailGrid cols={4} items={[
                  { label: 'Salary type', value: structure.salaryType }, { label: 'Daily rate', value: inr(structure.dailyRate) }, { label: 'Monthly salary', value: inr(structure.monthlySalary) }, { label: 'Per trip', value: inr(structure.perTripRate) },
                  { label: 'Per km', value: inr(structure.perKmRate, true) }, { label: 'Basic', value: inr(structure.basic) }, { label: 'Allowances', value: inr(structure.allowances) }, { label: 'OT rate / hr', value: inr(structure.overtimeRate) },
                  { label: 'PF / ESI / PT', value: `${structure.pfApplicable ? 'PF ' : ''}${structure.esiApplicable ? 'ESI ' : ''}${structure.ptApplicable ? 'PT' : ''}` || 'None' }, { label: 'Annual CTC', value: inr(structure.annualCtc) },
                ]} /></CardBody>}
              </Card>
              <DataTable data={payslips} exportName={`${d.driverCode}-payslips`} columns={[
                { key: 'month', header: 'Month', cell: (p) => fmtMonth(p.month) }, { key: 'presentDays', header: 'Present', align: 'right' }, { key: 'gross', header: 'Gross', align: 'right', cell: (p) => inr(p.gross) },
                { key: 'totalDeductions', header: 'Deductions', align: 'right', cell: (p) => inr(p.totalDeductions) }, { key: 'net', header: 'Net', align: 'right', cell: (p) => <b>{inr(p.net)}</b> },
                { key: 'paymentStatus', header: 'Payment', cell: (p) => <StatusBadge status={p.paymentStatus} /> }, { key: 'open', header: '', exportable: false, cell: (p) => <Link className="text-brand-700 hover:underline" to={`/payroll/payslip/${p.id}`}>View payslip</Link> },
              ]} />
            </div>
          ),
        },
        {
          key: 'inc', label: 'Commission & Incentives', content: (
            <DataTable data={incentives} exportName={`${d.driverCode}-incentives`} columns={[
              { key: 'name', header: 'Incentive' }, { key: 'type', header: 'Type' }, { key: 'period', header: 'Period', cell: (i) => fmtMonth(i.period) }, { key: 'basis', header: 'Basis' },
              { key: 'units', header: 'Units', align: 'right' }, { key: 'amount', header: 'Amount', align: 'right', cell: (i) => inr(i.amount) }, { key: 'status', header: 'Status', cell: (i) => <StatusBadge status={i.status} /> },
            ]} />
          ),
        },
        {
          key: 'adv', label: 'Advances', content: (
            <DataTable data={advances} exportName={`${d.driverCode}-advances`} columns={[
              { key: 'advanceCode', header: 'Advance' }, { key: 'requestDate', header: 'Requested', cell: (a) => fmtDate(a.requestDate) }, { key: 'approvedAmount', header: 'Approved', align: 'right', cell: (a) => inr(a.approvedAmount || a.requestedAmount) },
              { key: 'recoveryPerMonth', header: 'EMI', align: 'right', cell: (a) => inr(a.recoveryPerMonth) }, { key: 'balance', header: 'Balance', align: 'right', value: (a) => advanceBalance(a), cell: (a) => inr(advanceBalance(a)) },
              { key: 'status', header: 'Status', cell: (a) => <StatusBadge status={a.status} /> },
            ]} toolbar={<Link to="/advances"><Button size="sm" variant="outline">Advance management</Button></Link>} />
          ),
        },
        {
          key: 'perf', label: 'Performance', content: (
            <div className="space-y-4">
              <DataTable data={perf} exportName={`${d.driverCode}-performance`} columns={[
                { key: 'month', header: 'Month', cell: (p) => fmtMonth(p.month) }, { key: 'rating', header: 'Rating', align: 'right' }, { key: 'performanceBonus', header: 'Bonus', align: 'right', cell: (p) => inr(p.performanceBonus) },
                { key: 'penaltyAmount', header: 'Penalty', align: 'right', cell: (p) => inr(p.penaltyAmount) }, { key: 'penaltyReason', header: 'Penalty reason' }, { key: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
              ]} />
              <DataTable data={incidents} exportName={`${d.driverCode}-incidents`} columns={[
                { key: 'incidentCode', header: 'Incident' }, { key: 'date', header: 'Date', cell: (i) => fmtDate(i.date) }, { key: 'type', header: 'Type' }, { key: 'amount', header: 'Amount', align: 'right', cell: (i) => inr(i.amount) },
                { key: 'responsibility', header: 'Responsibility' }, { key: 'approvalStatus', header: 'Approval', cell: (i) => <StatusBadge status={i.approvalStatus} /> }, { key: 'recoveryStatus', header: 'Recovery', cell: (i) => <StatusBadge status={i.recoveryStatus} /> },
              ]} />
            </div>
          ),
        },
        { key: 'log', label: 'Activity', hidden: role === 'driver', content: <Card><CardBody><ActivityTimeline items={audit.map((a) => ({ date: a.at, title: a.action, by: a.user, details: a.recordLabel }))} /></CardBody></Card> },
      ]} />
      <Sheet open={editing} onOpenChange={setEditing} title={`Edit ${d.name}`} size="lg" footer={<><Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button><Button type="submit" form="drv-edit">Save</Button></>}>
        {editing && <EntityForm formId="drv-edit" hideActions fields={driverFields(db, role, vendorId)} defaultValues={driverToForm(d)} onSubmit={(vals) => {
          run((tx) => tx.update('drivers', d.id, { ...driverFromForm(vals), ...(role === 'vendor' ? { vendorId } : {}) }));
          toast.success('Driver updated'); setEditing(false);
        }} />}
      </Sheet>
    </div>
  );
}
