import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useDialogs } from './DialogsProvider';
import type { ModuleKey } from '@/types';
import { usePermissions } from '@/hooks/usePermissions';

/** Reusable approve / reject buttons with permission checks and a rejection reason prompt. */
export function ApprovalActions({ module, onApprove, onReject, size = 'sm', label }: { module: ModuleKey; onApprove: () => void; onReject: (reason: string) => void; size?: 'sm' | 'default'; label?: string }) {
  const { can } = usePermissions();
  const { confirm, prompt } = useDialogs();
  const canApprove = can(module, 'approve');
  const canReject = can(module, 'reject');
  if (!canApprove && !canReject) return null;
  return (
    <div className="flex items-center gap-1.5">
      {canApprove && (
        <Button size={size} onClick={async () => { if (await confirm({ title: `Approve ${label ?? 'request'}?`, confirmLabel: 'Approve' })) onApprove(); }}>
          <Check /> Approve
        </Button>
      )}
      {canReject && (
        <Button size={size} variant="outline" className="text-red-600" onClick={async () => {
          const v = await prompt({ title: `Reject ${label ?? 'request'}`, fields: [{ name: 'reason', label: 'Reason for rejection', type: 'textarea', required: true }], submitLabel: 'Reject' });
          if (v) onReject(String(v.reason));
        }}>
          <X /> Reject
        </Button>
      )}
    </div>
  );
}
