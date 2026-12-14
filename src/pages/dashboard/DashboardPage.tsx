import { useAuth } from '@/contexts/AuthContext';
import AdminDashboard from './AdminDashboard';
import VendorDashboard from './VendorDashboard';
import DriverDashboard from './DriverDashboard';

export default function DashboardPage() {
  const { role } = useAuth();
  if (role === 'vendor') return <VendorDashboard />;
  if (role === 'driver') return <DriverDashboard />;
  return <AdminDashboard />;
}
