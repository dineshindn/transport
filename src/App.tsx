import { RouterProvider } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/contexts/AuthContext';
import { DataProvider } from '@/contexts/DataContext';
import { DialogsProvider } from '@/components/common/DialogsProvider';
import { router } from '@/routes/AppRouter';

export default function App() {
  return (
    <AuthProvider>
      <DataProvider>
        <DialogsProvider>
          <RouterProvider router={router} />
          <Toaster position="top-right" richColors closeButton />
        </DialogsProvider>
      </DataProvider>
    </AuthProvider>
  );
}
