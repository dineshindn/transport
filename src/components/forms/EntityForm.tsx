import { useMemo, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Attachment } from '@/types';
import { Input, Label, Select, Textarea, type Option } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { FileUpload } from './FileUpload';
import { cn } from '@/utils/cn';

export type FieldType = 'text' | 'email' | 'tel' | 'number' | 'date' | 'time' | 'month' | 'select' | 'textarea' | 'checkbox' | 'file' | 'section';
export type FormValues = Record<string, unknown>;

export interface FieldDef {
  name: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  options?: (Option | string)[];
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  span?: 1 | 2;
  help?: string;
  pattern?: { regex: RegExp; message: string };
  hidden?: (values: FormValues) => boolean;
  disabled?: boolean;
}

const isEmpty = (v: unknown) => v === undefined || v === null || v === '' || (typeof v === 'number' && Number.isNaN(v));

/** Builds a Zod schema from field definitions (conditional "required" respects hidden fields). */
export function buildSchema(fields: FieldDef[]) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const f of fields) {
    if (f.type === 'section') continue;
    switch (f.type) {
      case 'number': {
        let n = z.number({ invalid_type_error: `${f.label} must be a number` });
        if (f.min !== undefined) n = n.min(f.min, `${f.label} must be at least ${f.min}`);
        if (f.max !== undefined) n = n.max(f.max, `${f.label} must be at most ${f.max}`);
        shape[f.name] = z.preprocess((v) => (v === '' || v === null || v === undefined ? undefined : Number(v)), n.optional());
        break;
      }
      case 'checkbox':
        shape[f.name] = z.boolean().optional();
        break;
      case 'file':
        shape[f.name] = z.any().optional();
        break;
      case 'email':
        shape[f.name] = z.string().optional().refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Enter a valid email address');
        break;
      default: {
        let s: z.ZodTypeAny = z.string().optional();
        if (f.pattern) { const p = f.pattern; s = (s as z.ZodOptional<z.ZodString>).refine((v) => !v || p.regex.test(v), p.message); }
        shape[f.name] = s;
      }
    }
  }
  return z.object(shape).passthrough().superRefine((vals, ctx) => {
    for (const f of fields) {
      if (!f.required || f.type === 'section' || f.hidden?.(vals)) continue;
      if (isEmpty(vals[f.name])) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [f.name], message: `${f.label} is required` });
    }
  });
}

interface Props {
  fields: FieldDef[];
  defaultValues?: FormValues;
  onSubmit: (values: FormValues) => void;
  onCancel?: () => void;
  submitLabel?: string;
  formId?: string;
  hideActions?: boolean;
  extra?: ReactNode;
}

export function EntityForm({ fields, defaultValues, onSubmit, onCancel, submitLabel = 'Save', formId, hideActions, extra }: Props) {
  const schema = useMemo(() => buildSchema(fields), [fields]);
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: defaultValues ?? {} });
  const values = form.watch();
  const errors = form.formState.errors;

  return (
    <form id={formId} onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        {fields.map((f) => {
          if (f.hidden?.(values)) return null;
          if (f.type === 'section') return <h4 key={f.name} className="col-span-full mt-2 border-b border-gray-100 pb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">{f.label}</h4>;
          const err = errors[f.name]?.message as string | undefined;
          const span = f.span === 2 || f.type === 'textarea' || f.type === 'file' ? 'sm:col-span-2' : '';
          return (
            <div key={f.name} className={cn('space-y-1', span)}>
              {f.type !== 'checkbox' && <Label htmlFor={f.name}>{f.label}{f.required && <span className="text-red-500"> *</span>}</Label>}
              {f.type === 'select' ? (
                <Select id={f.name} options={f.options} placeholder={f.placeholder ?? 'Select…'} disabled={f.disabled} {...form.register(f.name)} />
              ) : f.type === 'textarea' ? (
                <Textarea id={f.name} placeholder={f.placeholder} disabled={f.disabled} {...form.register(f.name)} />
              ) : f.type === 'checkbox' ? (
                <label className="mt-5 inline-flex items-center gap-2 text-sm text-gray-700">
                  <input type="checkbox" className="h-4 w-4 accent-brand-600" disabled={f.disabled} {...form.register(f.name)} /> {f.label}
                </label>
              ) : f.type === 'file' ? (
                <Controller control={form.control} name={f.name} render={({ field }) => <FileUpload value={field.value as Attachment | undefined} onChange={field.onChange} disabled={f.disabled} />} />
              ) : (
                <Input id={f.name} type={f.type ?? 'text'} placeholder={f.placeholder} step={f.step ?? (f.type === 'number' ? 'any' : undefined)} min={f.min} max={f.max} disabled={f.disabled} {...form.register(f.name)} />
              )}
              {f.help && !err && <p className="text-xs text-gray-500">{f.help}</p>}
              {err && <p className="text-xs text-red-600">{err}</p>}
            </div>
          );
        })}
      </div>
      {extra}
      {!hideActions && (
        <div className="flex justify-end gap-2 border-t border-gray-100 pt-3">
          {onCancel && <Button variant="outline" onClick={onCancel}>Cancel</Button>}
          <Button type="submit">{submitLabel}</Button>
        </div>
      )}
      {Object.keys(errors).length > 0 && <p className="text-right text-xs text-red-600">Please fix the highlighted fields.</p>}
    </form>
  );
}
