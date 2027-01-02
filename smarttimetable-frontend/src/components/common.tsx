/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarX, Loader2 } from 'lucide-react';
import type { ZodTypeAny } from 'zod';
import { Button, Card, Dialog, Input, Select } from './ui';

export const PageHeader = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
    <h1 className="text-2xl font-bold">{title}</h1>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);

export const EmptyState = ({ message, action }: { message: string; action?: ReactNode }) => (
  <div className="flex flex-col items-center gap-3 py-12 text-center text-muted">
    <CalendarX size={48} strokeWidth={1.2} aria-hidden />
    <p>{message}</p>
    {action}
  </div>
);

export const Kpi = ({ label, value }: { label: string; value: ReactNode }) => (
  <Card><p className="text-sm text-muted">{label}</p><p className="mt-1 text-2xl font-bold">{value}</p></Card>
);

/** Bouton avec confirmation obligatoire, pour les actions destructrices. */
export function Confirm({ trigger, title, description, onConfirm }: {
  trigger: (open: () => void) => ReactNode; title: string; description?: string; onConfirm: () => unknown;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {trigger(() => setOpen(true))}
      <Dialog open={open} onOpenChange={setOpen} title={title} description={description}>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>Annuler</Button>
          <Button variant="danger" onClick={() => { setOpen(false); onConfirm(); }}>Confirmer</Button>
        </div>
      </Dialog>
    </>
  );
}

export interface Field {
  name: string; label: string;
  type?: 'text' | 'email' | 'password' | 'number' | 'date' | 'time' | 'checkbox' | 'select' | 'multi';
  options?: { value: string | number; label: string }[];
}

/** Formulaire React Hook Form + Zod décrit par une liste de champs. */
export function Form({ fields, schema, defaults, onSubmit, submitLabel = 'Enregistrer' }: {
  fields: Field[]; schema: ZodTypeAny; defaults?: Record<string, any>;
  onSubmit: (values: any) => Promise<unknown>; submitLabel?: string;
}) {
  const initial = Object.fromEntries(fields.map((f) => [f.name, defaults?.[f.name] ?? (f.type === 'checkbox' ? false : f.type === 'multi' ? [] : '')]));
  const { register, handleSubmit, control, formState: { errors, isSubmitting } } = useForm<any>({ resolver: zodResolver(schema), defaultValues: { ...defaults, ...initial } });
  return (
    <form noValidate className="space-y-3" onSubmit={handleSubmit(async (v) => { try { await onSubmit(v); } catch { /* toast déjà affiché */ } })}>
      {fields.map((f) => {
        const id = `f-${f.name}`;
        const error = errors[f.name]?.message as string | undefined;
        return (
          <div key={f.name}>
            <label htmlFor={id} className="mb-1 block text-sm font-medium">{f.label}</label>
            {f.type === 'select' ? (
              <Controller control={control} name={f.name} render={({ field }) => (
                <Select id={id} label={f.label} className="w-full" value={field.value} onChange={field.onChange} options={f.options ?? []} />
              )} />
            ) : f.type === 'multi' ? (
              <Controller control={control} name={f.name} render={({ field }) => (
                <div id={id} className="flex max-h-40 flex-wrap gap-3 overflow-y-auto">
                  {f.options?.map((o) => (
                    <label key={o.value} className="flex items-center gap-1.5 text-sm">
                      <input type="checkbox" checked={field.value.includes(o.value)}
                        onChange={(e) => field.onChange(e.target.checked ? [...field.value, o.value] : field.value.filter((x: unknown) => x !== o.value))} />
                      {o.label}
                    </label>
                  ))}
                </div>
              )} />
            ) : f.type === 'checkbox' ? (
              <input id={id} type="checkbox" className="h-4 w-4" {...register(f.name)} />
            ) : (
              <Input id={id} type={f.type ?? 'text'} aria-invalid={!!error} {...register(f.name)} />
            )}
            {error && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
          </div>
        );
      })}
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting && <Loader2 size={16} className="animate-spin" />}{submitLabel}
      </Button>
    </form>
  );
}
