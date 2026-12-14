import { Link } from 'react-router-dom';
import { MapPinOff } from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="rounded-xl border border-gray-200 bg-white">
      <EmptyState icon={<MapPinOff />} title="Page not found" description="The page you are looking for does not exist or the record was removed." action={<Link to="/"><Button>Back to dashboard</Button></Link>} />
    </div>
  );
}
