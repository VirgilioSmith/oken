import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { formatUSD } from '../domain/money';
import type { Cents } from '../domain/types';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-ink active:bg-brand-ink disabled:bg-[#9CA3AF] disabled:text-white',
  secondary: 'bg-card text-ink border border-line hover:bg-canvas active:bg-line disabled:text-[#6B7280]',
  ghost: 'text-ink hover:bg-line/60 active:bg-line disabled:text-[#6B7280]',
  danger: 'bg-danger text-white hover:bg-[#991B1B] disabled:bg-[#9CA3AF]',
};

export function Button({ variant = 'secondary', size = 'md', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'md' | 'lg' }) {
  return (
    <button
      type="button"
      {...p}
      className={cx(
        'inline-flex min-h-12 min-w-12 select-none items-center justify-center gap-2 rounded-xl px-4 font-semibold transition-colors disabled:cursor-not-allowed',
        size === 'lg' && 'min-h-14 text-lg',
        VARIANTS[variant],
        className,
      )}
    />
  );
}

export const Money = ({ value, className }: { value: Cents; className?: string }) => <span className={cx('num', className)}>{formatUSD(value)}</span>;

export type Tone = 'paid' | 'pending' | 'danger' | 'neutral' | 'brand';
const TONES: Record<Tone, string> = {
  paid: 'bg-paid-soft text-paid',
  pending: 'bg-pending-soft text-pending',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-line/70 text-muted',
  brand: 'bg-brand-soft text-brand-ink',
};
export const Badge = ({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) => (
  <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold', TONES[tone], className)}>{children}</span>
);

/** Control segmentado (toggle) con semántica de radiogroup. */
export function Segmented<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cx('grid rounded-xl bg-line/70 p-1', className)} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx('min-h-12 rounded-lg px-3 text-sm font-semibold transition-colors', value === o.value ? 'bg-card text-ink shadow-sm' : 'text-muted hover:text-ink')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Hoja inferior en móvil, diálogo centrado en tablet. */
export function Sheet({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 lg:items-center" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={e => e.stopPropagation()}
        className={cx('anim-up flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-card outline-none lg:rounded-3xl', wide ? 'lg:max-w-2xl' : 'lg:max-w-md')}
      >
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2">
          <h2 className="text-lg font-bold">{title}</h2>
          <Button variant="ghost" aria-label="Cerrar" onClick={onClose}><IconX /></Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {footer && <div className="pb-safe border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
export const inputCls = 'block min-h-12 w-full rounded-xl border border-line bg-card px-3 text-base text-ink placeholder:text-[#6B7280] focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30';

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left">
      <span>
        <span className="block font-semibold">{label}</span>
        {description && <span className="block text-sm text-muted">{description}</span>}
      </span>
      <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors', checked ? 'bg-brand' : 'bg-[#9CA3AF]')}>
        <span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-5.5' : 'translate-x-0.5')} />
      </span>
    </button>
  );
}

/* Iconos SVG en línea (sin dependencias). */
const I = ({ d, className = 'h-6 w-6' }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d={d} /></svg>
);
export const IconX = () => <I d="M6 6l12 12M18 6L6 18" />;
export const IconPlus = () => <I d="M12 5v14M5 12h14" />;
export const IconMinus = () => <I d="M5 12h14" />;
export const IconTrash = () => <I d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />;
export const IconSearch = () => <I d="M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3" />;
export const IconCharge = () => <I d="M3 7h18v10H3zM3 11h18M7 15h3" />;
export const IconList = () => <I d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />;
export const IconBox = () => <I d="M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8" />;
export const IconMore = () => <I d="M5 12h.01M12 12h.01M19 12h.01" className="h-6 w-6 [stroke-width:3]" />;
export const IconBack = () => <I d="M15 18l-6-6 6-6" />;
export const IconCheck = ({ className }: { className?: string }) => <I d="M5 13l4 4L19 7" className={className} />;
export const IconTap = () => <I d="M5 12a7 7 0 0114 0M8.5 12a3.5 3.5 0 017 0M12 12v.01" />;
export const IconBluetooth = () => <I d="M7 7l10 10-5 4V3l5 4L7 17" />;
export const IconCash = () => <I d="M2 7h20v10H2zM12 15a3 3 0 100-6 3 3 0 000 6zM6 12h.01M18 12h.01" />;
export const IconLink = () => <I d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" />;
export const IconBackspace = () => <I d="M21 5H9l-6 7 6 7h12zM18 9l-6 6M12 9l6 6" />;
export const IconTicket = () => <I d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />;
