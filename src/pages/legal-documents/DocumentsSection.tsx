import { RefreshCw, Download } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { EntityPage } from '@/components/common/EntityPage';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useDialogs } from '@/components/common/DialogsProvider';
import { fieldFilter } from '@/components/tables/DataTable';
import { DetailGrid } from '@/components/common/DetailGrid';
import type { FieldDef } from '@/components/forms/EntityForm';
import { DRIVER_DOC_TYPES, VEHICLE_DOC_TYPES, VENDOR_DOC_TYPES, type Attachment, type ComplianceDocument, type DocEntity } from '@/types';
import { expiryState } from '@/utils/calculations';
import { daysUntil, fmtDate, inr } from '@/utils/formatting';
import { ActivityTimeline } from '@/components/common/ActivityTimeline';

interface Props {
  rows: ComplianceDocument[];
  fixedEntity?: { type: DocEntity; id: string; vendorId: string | null };
  title?: string;
  hideHeader?: boolean;
  docTypes?: string[];
}

/** Compliance document register (vehicle, driver and vendor documents) with expiry status, renewals & uploads. */
export function DocumentsSection({ rows, fixedEntity, title = 'Insurance & Legal Documents', hideHeader, docTypes }: Props) {
  const { db, run } = useData();
  const { role, scope } = useScope();
  const L = useLookups();
  const { prompt } = useDialogs();
  const alertDays = db.settings.expiryAlertDays;

  const entityLabel = (d: ComplianceDocument) => d.entityType === 'vehicle' ? L.vehicleReg(d.entityId) : d.entityType === 'driver' ? L.driverName(d.entityId) : d.entityType === 'vendor' ? L.vendorName(d.entityId) : L.employees[d.entityId]?.name ?? '—';
  const typeOptions = docTypes ?? (fixedEntity?.type === 'driver' ? DRIVER_DOC_TYPES : fixedEntity?.type === 'vendor' ? VENDOR_DOC_TYPES : fixedEntity?.type === 'vehicle' ? VEHICLE_DOC_TYPES : [...VEHICLE_DOC_TYPES, ...DRIVER_DOC_TYPES, ...VENDOR_DOC_TYPES]);
  const vehicleOpts = scope('vehicles', db.vehicles).map((v) => ({ value: `vehicle|${v.id}`, label: `Vehicle · ${v.regNumber}` }));
  const driverOpts = scope('drivers', db.drivers).map((d) => ({ value: `driver|${d.id}`, label: `Driver · ${d.name}` }));
  const vendorOpts = db.vendors.map((v) => ({ value: `vendor|${v.id}`, label: `Vendor · ${v.name}` }));

  const fields = (): FieldDef[] => [
    ...(fixedEntity ? [] : [{ name: 'entity', label: 'Vehicle / Driver / Vendor', type: 'select' as const, required: true, options: [...vehicleOpts, ...driverOpts, ...(role === 'superadmin' ? vendorOpts : [])] }]),
    { name: 'docType', label: 'Document type', type: 'select', required: true, options: typeOptions },
    { name: 'docNumber', label: 'Document number', required: true },
    { name: 'issuingAuthority', label: 'Issuing authority / insurer', required: true },
    { name: 'coverageType', label: 'Coverage type', type: 'select', options: ['Comprehensive', 'Comprehensive + Zero Dep', 'Third Party'], hidden: (v) => v.docType !== 'Insurance' },
    { name: 'issueDate', label: 'Issue date', type: 'date', required: true },
    { name: 'expiryDate', label: 'Expiry date', type: 'date', help: 'Leave blank for documents without expiry' },
    { name: 'amount', label: 'Premium / amount (₹)', type: 'number', min: 0 },
    { name: 'chargePaid', label: 'Charge paid (₹)', type: 'number', min: 0 },
    { name: 'attachment', label: 'Document attachment', type: 'file' },
    { name: 'remarks', label: 'Remarks', type: 'textarea' },
  ];

  const resolveEntity = (v: Record<string, unknown>) => {
    if (fixedEntity) return fixedEntity;
    const [type, id] = String(v.entity).split('|') as [DocEntity, string];
    const vendorId = type === 'vehicle' ? L.vehicles[id]?.vendorId ?? null : type === 'driver' ? L.drivers[id]?.vendorId ?? null : type === 'vendor' ? id : null;
    return { type, id, vendorId };
  };

  return (
    <EntityPage
      collection="documents"
      module="documents"
      title={title}
      singular="Document"
      hideHeader={hideHeader}
      description="Vehicle and driver compliance documents – expiry alerts, renewal history and revised uploads (stored locally only)."
      rows={rows}
      fields={fields}
      defaults={{ amount: 0, chargePaid: 0 }}
      toForm={(d) => ({ ...d, entity: `${d.entityType}|${d.entityId}` })}
      fromForm={(v, prev) => {
        const e = resolveEntity(v);
        return {
          entityType: e.type, entityId: e.id, vendorId: e.vendorId, docType: String(v.docType), docNumber: String(v.docNumber), issuingAuthority: String(v.issuingAuthority),
          insurer: v.docType === 'Insurance' ? String(v.issuingAuthority) : undefined, coverageType: v.coverageType ? String(v.coverageType) : undefined,
          issueDate: String(v.issueDate), expiryDate: String(v.expiryDate ?? ''), amount: Number(v.amount) || 0, chargePaid: Number(v.chargePaid) || 0,
          attachment: (v.attachment as Attachment | null) ?? undefined, remarks: String(v.remarks ?? ''), renewalHistory: prev?.renewalHistory ?? [],
          verification: prev?.verification ?? (role === 'superadmin' ? 'Verified' : 'Pending'),
        };
      }}
      columns={[
        { key: 'docType', header: 'Document', cell: (d) => <div><p className="font-medium text-gray-900">{d.docType}</p><p className="text-xs text-gray-500">{d.docNumber}</p></div>, value: (d) => `${d.docType} ${d.docNumber}` },
        ...(fixedEntity ? [] : [{ key: 'entity', header: 'Vehicle / Driver', value: (d: ComplianceDocument) => entityLabel(d), cell: (d: ComplianceDocument) => <div><p>{entityLabel(d)}</p><p className="text-xs capitalize text-gray-500">{d.entityType}</p></div> }]),
        ...(fixedEntity ? [] : [{ key: 'vendor', header: 'Vendor', value: (d: ComplianceDocument) => (d.vendorId ? L.vendorName(d.vendorId) : 'Company') }]),
        { key: 'issuingAuthority', header: 'Authority / Insurer' },
        { key: 'issueDate', header: 'Issued', cell: (d) => fmtDate(d.issueDate) },
        { key: 'expiryDate', header: 'Expiry', cell: (d) => d.expiryDate ? <div><p>{fmtDate(d.expiryDate)}</p><p className="text-xs text-gray-500">{daysUntil(d.expiryDate) < 0 ? `${-daysUntil(d.expiryDate)} days ago` : `in ${daysUntil(d.expiryDate)} days`}</p></div> : '—' },
        { key: 'amount', header: 'Premium / Amount', align: 'right', cell: (d) => (d.amount ? inr(d.amount) : '—') },
        { key: 'state', header: 'Expiry status', value: (d) => expiryState(d.expiryDate, alertDays), cell: (d) => <StatusBadge status={expiryState(d.expiryDate, alertDays)} /> },
        { key: 'verification', header: 'Verification', cell: (d) => <StatusBadge status={d.verification} /> },
      ]}
      filters={[
        fieldFilter('state', 'Expiry status', ['Valid', 'Expiring Soon', 'Expired', 'No Expiry'], (d) => expiryState(d.expiryDate, alertDays)),
        fieldFilter('docType', 'Document type', typeOptions),
        ...(fixedEntity ? [] : [fieldFilter('entityType', 'Entity', ['vehicle', 'driver', 'vendor']), fieldFilter('vendorId', 'Vendor', [{ value: 'null', label: 'Company' }, ...L.options.vendors])]),
        { key: 'period', label: 'Expiry period', options: ['Next 15 days', 'Next 30 days', 'Next 60 days', 'Next 90 days'], match: (d, v) => !!d.expiryDate && daysUntil(d.expiryDate) >= 0 && daysUntil(d.expiryDate) <= Number(v.split(' ')[1]) },
      ]}
      stats={hideHeader ? undefined : (r) => [
        { label: 'Documents', value: r.length },
        { label: 'Expired', value: r.filter((d) => expiryState(d.expiryDate, alertDays) === 'Expired').length, tone: 'red' },
        { label: `Expiring ≤ ${alertDays} days`, value: r.filter((d) => expiryState(d.expiryDate, alertDays) === 'Expiring Soon').length, tone: 'amber' },
        { label: 'Pending verification', value: r.filter((d) => d.verification === 'Pending').length, tone: 'violet' },
      ]}
      actions={[
        {
          label: 'Renew / upload revised', icon: <RefreshCw />, permission: 'edit', onClick: async (d) => {
            const v = await prompt({
              title: `Renew ${d.docType}`, description: `${entityLabel(d)} · current expiry ${fmtDate(d.expiryDate)}`,
              fields: [{ name: 'docNumber', label: 'New document number', required: true }, { name: 'issueDate', label: 'Issue date', type: 'date', required: true }, { name: 'expiryDate', label: 'New expiry date', type: 'date', required: true }, { name: 'amount', label: 'Premium / amount', type: 'number', min: 0 }, { name: 'attachment', label: 'Revised document', type: 'file' }],
              defaults: { docNumber: d.docNumber, amount: d.amount }, submitLabel: 'Renew',
            });
            if (!v) return;
            run((tx) => tx.update('documents', d.id, {
              docNumber: String(v.docNumber), issueDate: String(v.issueDate), expiryDate: String(v.expiryDate), amount: Number(v.amount) || 0, chargePaid: Number(v.amount) || 0,
              attachment: (v.attachment as Attachment | null) ?? d.attachment, renewalHistory: [{ docNumber: d.docNumber, issueDate: d.issueDate, expiryDate: d.expiryDate, amount: d.amount, renewedOn: new Date().toISOString().slice(0, 10) }, ...d.renewalHistory],
              verification: role === 'superadmin' ? 'Verified' : 'Pending',
            }, 'Renewed document'));
            toast.success('Document renewed – previous term moved to renewal history');
          },
        },
        { label: 'Verify document', permission: 'approve', show: (d) => d.verification === 'Pending', onClick: (d) => { run((tx) => tx.update('documents', d.id, { verification: 'Verified' }, 'Verified document')); toast.success('Document verified'); } },
        { label: 'Download attachment', icon: <Download />, show: (d) => !!d.attachment?.dataUrl, onClick: (d) => { const a = document.createElement('a'); a.href = d.attachment!.dataUrl!; a.download = d.attachment!.name; a.click(); } },
      ]}
      detail={(d) => (
        <div className="space-y-5">
          <DetailGrid items={[
            { label: 'Document type', value: d.docType }, { label: 'Number', value: d.docNumber }, { label: 'Linked to', value: `${entityLabel(d)} (${d.entityType})` },
            { label: 'Vendor', value: d.vendorId ? L.vendorName(d.vendorId) : 'Company' }, { label: 'Issuing authority', value: d.issuingAuthority }, { label: 'Coverage', value: d.coverageType },
            { label: 'Issue date', value: fmtDate(d.issueDate) }, { label: 'Expiry date', value: fmtDate(d.expiryDate) }, { label: 'Status', value: <StatusBadge status={expiryState(d.expiryDate, alertDays)} /> },
            { label: 'Premium / amount', value: inr(d.amount) }, { label: 'Charge paid', value: inr(d.chargePaid) }, { label: 'Attachment', value: d.attachment ? (d.attachment.dataUrl ? <a className="text-brand-700 underline" href={d.attachment.dataUrl} download={d.attachment.name}>{d.attachment.name}</a> : d.attachment.name) : 'Not uploaded' },
          ]} />
          {d.attachment?.dataUrl && d.attachment.type.startsWith('image/') && <img src={d.attachment.dataUrl} alt="Document preview" className="max-h-64 rounded border" />}
          <div>
            <h4 className="mb-2 text-sm font-semibold">Renewal history</h4>
            <ActivityTimeline items={d.renewalHistory.map((h) => ({ date: h.renewedOn, title: `${h.docNumber} · ${fmtDate(h.issueDate)} – ${fmtDate(h.expiryDate)}`, details: `Amount ${inr(h.amount)}` }))} empty="No previous terms" />
          </div>
        </div>
      )}
      initialSort={{ key: 'expiryDate' }}
      exportName="compliance-documents"
    />
  );
}
