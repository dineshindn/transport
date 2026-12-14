import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { EntityForm, type FieldDef, type FormValues } from '@/components/forms/EntityForm';

interface ConfirmOpts {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}
interface PromptOpts {
  title: string;
  description?: ReactNode;
  fields: FieldDef[];
  defaults?: FormValues;
  submitLabel?: string;
}

interface Ctx {
  confirm: (o: ConfirmOpts) => Promise<boolean>;
  prompt: (o: PromptOpts) => Promise<FormValues | null>;
}

const DialogsCtx = createContext<Ctx | null>(null);

/** Imperative confirmation & small-form dialogs (used for destructive actions, approvals, payments). */
export function DialogsProvider({ children }: { children: ReactNode }) {
  const [confirmState, setConfirm] = useState<ConfirmOpts | null>(null);
  const [promptState, setPrompt] = useState<PromptOpts | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);
  const promptResolver = useRef<((v: FormValues | null) => void) | null>(null);

  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((res) => { resolver.current = res; setConfirm(o); }), []);
  const prompt = useCallback((o: PromptOpts) => new Promise<FormValues | null>((res) => { promptResolver.current = res; setPrompt(o); }), []);

  const closeConfirm = (v: boolean) => { resolver.current?.(v); resolver.current = null; setConfirm(null); };
  const closePrompt = (v: FormValues | null) => { promptResolver.current?.(v); promptResolver.current = null; setPrompt(null); };

  return (
    <DialogsCtx.Provider value={{ confirm, prompt }}>
      {children}
      <Dialog
        open={!!confirmState}
        onOpenChange={(o) => !o && closeConfirm(false)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description}
        footer={
          <>
            <Button variant="outline" onClick={() => closeConfirm(false)}>Cancel</Button>
            <Button variant={confirmState?.danger ? 'destructive' : 'default'} onClick={() => closeConfirm(true)}>{confirmState?.confirmLabel ?? 'Confirm'}</Button>
          </>
        }
      >
        <p className="text-sm text-gray-600">{confirmState?.danger ? 'This action cannot be undone in the demo.' : 'Please confirm to continue.'}</p>
      </Dialog>
      <Dialog open={!!promptState} onOpenChange={(o) => !o && closePrompt(null)} title={promptState?.title ?? ''} description={promptState?.description} className="max-w-xl">
        {promptState && <EntityForm fields={promptState.fields} defaultValues={promptState.defaults} submitLabel={promptState.submitLabel ?? 'Submit'} onSubmit={(v) => closePrompt(v)} onCancel={() => closePrompt(null)} />}
      </Dialog>
    </DialogsCtx.Provider>
  );
}

export function useDialogs() {
  const v = useContext(DialogsCtx);
  if (!v) throw new Error('useDialogs must be used inside DialogsProvider');
  return v;
}
