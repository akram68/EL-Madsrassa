// Composants au style shadcn/ui (Radix + Tailwind), regroupés ici.
import * as React from 'react';
import * as D from '@radix-ui/react-dialog';
import * as M from '@radix-ui/react-dropdown-menu';
import * as S from '@radix-ui/react-select';
import * as T from '@radix-ui/react-tabs';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Check, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { DayPicker, type DayPickerSingleProps } from 'react-day-picker';
import { fr } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import type { Tone } from '@/lib/constants';

const buttonCva = cva('inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition disabled:pointer-events-none disabled:opacity-50', {
  variants: {
    variant: {
      default: 'bg-primary text-white hover:opacity-90',
      outline: 'border bg-card hover:bg-subtle',
      ghost: 'hover:bg-subtle',
      danger: 'bg-red-600 text-white hover:bg-red-700',
    },
    size: { default: 'h-9 px-4', sm: 'h-8 px-3', icon: 'h-8 w-8' },
  },
  defaultVariants: { variant: 'default', size: 'default' },
});
type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonCva> & { asChild?: boolean };
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, ...p }, ref) => {
  const C = asChild ? Slot : 'button';
  return <C ref={ref} type={asChild ? undefined : p.type ?? 'button'} className={cn(buttonCva({ variant, size }), className)} {...p} />;
});

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn('h-9 w-full rounded-md border bg-card px-3 text-sm disabled:opacity-50', className)} {...p} />
));

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('rounded-xl border bg-card p-4 shadow-sm', className)} {...p} />
);

const tones: Record<Tone, string> = {
  gray: 'bg-slate-500/15 text-slate-600 dark:text-slate-300', blue: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  green: 'bg-green-500/15 text-green-700 dark:text-green-300', amber: 'bg-amber-500/20 text-amber-800 dark:text-amber-300',
  red: 'bg-red-500/15 text-red-700 dark:text-red-300', violet: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
};
export const Badge = ({ tone = 'gray', children }: { tone?: Tone; children: React.ReactNode }) => (
  <span className={cn('inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', tones[tone])}>{children}</span>
);

export const Skeleton = ({ className }: { className?: string }) => <div className={cn('animate-pulse rounded-md bg-subtle', className)} />;
export const Avatar = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">{children}</span>
);

export const Table = ({ className, ...p }: React.TableHTMLAttributes<HTMLTableElement>) => (
  <div className="overflow-x-auto"><table className={cn('w-full text-left text-sm [&_td]:border-t [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_th]:font-medium [&_th]:text-muted', className)} {...p} /></div>
);

function Panel({ open, onOpenChange, title, description, children, className }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: React.ReactNode; className: string;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <D.Content className={cn('fixed z-50 overflow-y-auto border bg-card p-6 shadow-xl', className)}>
          <D.Title className="mb-1 pr-8 text-lg font-semibold">{title}</D.Title>
          <D.Description className={description ? 'mb-4 text-sm text-muted' : 'sr-only'}>{description ?? title}</D.Description>
          {children}
          <D.Close className="absolute right-4 top-4" aria-label="Fermer"><X size={18} /></D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
type PanelProps = Omit<React.ComponentProps<typeof Panel>, 'className'>;
export const Dialog = (p: PanelProps) => <Panel {...p} className="left-1/2 top-1/2 max-h-[90vh] w-[min(32rem,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-xl" />;
export const Sheet = (p: PanelProps) => <Panel {...p} className="inset-y-0 right-0 w-[min(28rem,94vw)]" />;

export function Menu({ trigger, items }: { trigger: React.ReactNode; items: { label: string; onSelect: () => void; danger?: boolean }[] }) {
  return (
    <M.Root>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content align="end" className="z-50 min-w-44 rounded-lg border bg-card p-1 shadow-lg">
          {items.map((i) => (
            <M.Item key={i.label} onSelect={i.onSelect} className={cn('cursor-pointer rounded px-3 py-1.5 text-sm outline-none data-[highlighted]:bg-subtle', i.danger && 'text-red-600')}>{i.label}</M.Item>
          ))}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}

export function Select({ value, onChange, options, placeholder = 'Choisir…', label, className, id }: {
  value: string | number | null | undefined; onChange: (v: string) => void;
  options: { value: string | number; label: string }[]; placeholder?: string; label?: string; className?: string; id?: string;
}) {
  return (
    <S.Root value={value == null || value === '' ? '' : String(value)} onValueChange={onChange}>
      <S.Trigger id={id} aria-label={label ?? placeholder} className={cn('inline-flex h-9 items-center justify-between gap-2 rounded-md border bg-card px-3 text-sm', className)}>
        <S.Value placeholder={placeholder} /><S.Icon><ChevronDown size={14} /></S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content position="popper" className="z-[60] max-h-64 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border bg-card shadow-lg">
          <S.Viewport className="p-1">
            {options.map((o) => (
              <S.Item key={o.value} value={String(o.value)} className="flex cursor-pointer items-center justify-between gap-3 rounded px-3 py-1.5 text-sm outline-none data-[highlighted]:bg-subtle">
                <S.ItemText>{o.label}</S.ItemText><S.ItemIndicator><Check size={14} /></S.ItemIndicator>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}

export function Tabs({ value, onChange, tabs }: { value: string; onChange: (v: string) => void; tabs: { value: string; label: string }[] }) {
  return (
    <T.Root value={value} onValueChange={onChange}>
      <T.List className="mb-4 flex flex-wrap gap-1 rounded-lg bg-subtle p-1">
        {tabs.map((t) => <T.Trigger key={t.value} value={t.value} className="rounded-md px-3 py-1.5 text-sm data-[state=active]:bg-card data-[state=active]:font-medium data-[state=active]:shadow-sm">{t.label}</T.Trigger>)}
      </T.List>
      {tabs.map((t) => <T.Content key={t.value} value={t.value} className="sr-only">{t.label}</T.Content>)}
    </T.Root>
  );
}

export function Calendar(props: Omit<DayPickerSingleProps, 'mode'>) {
  return (
    <DayPicker mode="single" locale={fr} weekStartsOn={0} {...props}
      components={{ IconLeft: () => <ChevronLeft size={16} />, IconRight: () => <ChevronRight size={16} /> }}
      classNames={{
        months: 'text-sm', caption: 'flex items-center justify-between px-1 pb-2 font-medium capitalize', nav: 'flex gap-1',
        nav_button: 'rounded border p-1', table: 'border-collapse', head_cell: 'w-8 text-xs font-normal text-muted',
        day: 'h-8 w-8 rounded-md hover:bg-subtle', day_selected: '!bg-primary text-white', day_today: 'font-bold underline', day_outside: 'text-muted/50',
      }} />
  );
}
