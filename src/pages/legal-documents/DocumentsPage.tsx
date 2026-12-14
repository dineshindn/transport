import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { Tabs } from '@/components/ui/tabs';
import { PageHeader } from '@/components/common/PageHeader';
import { ShieldCheck } from 'lucide-react';
import { DocumentsSection } from './DocumentsSection';
import { DRIVER_DOC_TYPES, VEHICLE_DOC_TYPES, VENDOR_DOC_TYPES } from '@/types';

export default function DocumentsPage() {
  const { db } = useData();
  const { scope, role } = useScope();
  const docs = scope('documents', db.documents);
  return (
    <div>
      <PageHeader title={role === 'driver' ? 'My Documents' : 'Insurance & Legal Documents'} description="RC, insurance, fitness, PUC, permits, road tax, driving licences and partner documents with expiry alerts." icon={<ShieldCheck />} />
      <Tabs tabs={[
        { key: 'all', label: 'All documents', content: <DocumentsSection rows={docs} hideHeader /> },
        { key: 'ins', label: 'Insurance policies', content: <DocumentsSection rows={docs.filter((d) => d.docType === 'Insurance')} hideHeader docTypes={['Insurance']} /> },
        { key: 'veh', label: 'Vehicle documents', content: <DocumentsSection rows={docs.filter((d) => d.entityType === 'vehicle')} hideHeader docTypes={VEHICLE_DOC_TYPES} /> },
        { key: 'drv', label: 'Driver documents', content: <DocumentsSection rows={docs.filter((d) => d.entityType === 'driver')} hideHeader docTypes={DRIVER_DOC_TYPES} /> },
        { key: 'ven', label: 'Vendor documents', hidden: role === 'driver', content: <DocumentsSection rows={docs.filter((d) => d.entityType === 'vendor')} hideHeader docTypes={VENDOR_DOC_TYPES} /> },
      ]} />
    </div>
  );
}
