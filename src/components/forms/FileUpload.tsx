import { useRef } from 'react';
import { FileText, Paperclip, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Attachment } from '@/types';
import { readFileAsDataURL } from '@/utils/csv';
import { Button } from '@/components/ui/button';

const MAX_INLINE = 600 * 1024;

/** Local-only file picker with preview. Small files are kept as data URLs; larger ones as metadata only. */
export function FileUpload({ value, onChange, accept, disabled }: { value?: Attachment | null; onChange: (a: Attachment | null) => void; accept?: string; disabled?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  async function handle(file?: File) {
    if (!file) return;
    let dataUrl: string | undefined;
    if (file.size <= MAX_INLINE) dataUrl = await readFileAsDataURL(file);
    else toast.info('Large file: only file details are stored in this demo (no upload to any server).');
    onChange({ name: file.name, type: file.type, size: file.size, dataUrl });
  }
  const isImage = value?.type.startsWith('image/') && value.dataUrl;
  return (
    <div className="rounded-md border border-dashed border-gray-300 bg-gray-50 p-3">
      <input ref={ref} type="file" className="hidden" accept={accept} onChange={(e) => { void handle(e.target.files?.[0]); e.target.value = ''; }} />
      {value ? (
        <div className="flex items-center gap-3">
          {isImage ? <img src={value.dataUrl} alt={value.name} className="h-12 w-12 rounded object-cover" /> : <FileText className="h-8 w-8 text-gray-400" />}
          <div className="min-w-0 flex-1">
            {value.dataUrl ? <a href={value.dataUrl} download={value.name} className="block truncate text-sm font-medium text-brand-700 hover:underline">{value.name}</a> : <p className="truncate text-sm font-medium text-gray-800">{value.name}</p>}
            <p className="text-xs text-gray-500">{(value.size / 1024).toFixed(1)} KB · stored locally</p>
          </div>
          {!disabled && <Button variant="ghost" size="iconSm" onClick={() => onChange(null)} aria-label="Remove file"><Trash2 className="text-red-500" /></Button>}
        </div>
      ) : (
        <button type="button" disabled={disabled} onClick={() => ref.current?.click()} className="flex w-full items-center justify-center gap-2 py-2 text-sm text-gray-600 hover:text-brand-700 disabled:opacity-50">
          <Paperclip className="h-4 w-4" /> Choose file (preview only, never uploaded)
        </button>
      )}
    </div>
  );
}
