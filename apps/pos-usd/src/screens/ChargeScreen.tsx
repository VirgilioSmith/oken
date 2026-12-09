import { useMemo, useState } from 'react';
import { CATEGORIES } from '../data/mock';
import { formatUSD } from '../domain/money';
import type { Item, Modifier, VariantOption } from '../domain/types';
import { qtyInCart, useStore } from '../state/store';
import { Badge, Button, IconBackspace, IconSearch, Money, Segmented, Sheet, cx, inputCls } from '../ui/kit';

type Mode = 'keypad' | 'catalog';

export function ChargeScreen() {
  const [mode, setMode] = useState<Mode>(() => (sessionStorage.getItem('pos-mode') as Mode) || 'catalog');
  const change = (m: Mode) => { setMode(m); sessionStorage.setItem('pos-mode', m); };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="px-4 pt-3 pb-2">
        <Segmented label="Modo de cobro" value={mode} onChange={change} options={[{ value: 'keypad', label: 'Teclado' }, { value: 'catalog', label: 'Catálogo' }]} />
      </div>
      {mode === 'keypad' ? <Keypad /> : <Catalog />}
    </div>
  );
}

/* ---------- Teclado: monto libre + nota ---------- */
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'del'] as const;

function Keypad() {
  const { dispatch } = useStore();
  const [cents, setCents] = useState(0);
  const [note, setNote] = useState('');
  const [flash, setFlash] = useState('');
  const press = (k: (typeof KEYS)[number]) => {
    if (k === 'del') return setCents(c => Math.floor(c / 10));
    setCents(c => {
      const next = Number(String(c) + k);
      return next > 99_999_99 ? c : next; // tope $99,999.99
    });
  };
  const add = () => {
    if (!cents) return;
    dispatch({ type: 'addCustom', amount: cents, note });
    setFlash(`${formatUSD(cents)} añadido al ticket`);
    setCents(0); setNote('');
    setTimeout(() => setFlash(''), 1800);
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col px-4 pb-3">
      <div className="flex flex-1 flex-col items-center justify-center py-2">
        <output aria-live="polite" aria-label="Monto" className={cx('num text-5xl font-bold tracking-tight sm:text-6xl', !cents && 'text-[#6B7280]')}>{formatUSD(cents)}</output>
        <p role="status" className="mt-2 h-5 text-sm font-semibold text-paid">{flash}</p>
      </div>
      <label className="mb-3 block">
        <span className="sr-only">Nota</span>
        <input className={inputCls} value={note} maxLength={60} onChange={e => setNote(e.target.value)} placeholder="Añadir nota (opcional)" />
      </label>
      <div className="grid grid-cols-3 gap-2">
        {KEYS.map(k => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            aria-label={k === 'del' ? 'Borrar' : k}
            className="num flex min-h-14 items-center justify-center rounded-xl bg-card text-2xl font-semibold border border-line active:bg-line sm:min-h-16"
          >
            {k === 'del' ? <IconBackspace /> : k}
          </button>
        ))}
      </div>
      <Button variant="primary" size="lg" className="mt-3 w-full" disabled={!cents} onClick={add}>Añadir al ticket</Button>
    </div>
  );
}

/* ---------- Catálogo: búsqueda, categorías, rejilla ---------- */
function Catalog() {
  const { state, dispatch } = useStore();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('Todo');
  const [picking, setPicking] = useState<Item | null>(null);
  const items = useMemo(() => {
    const t = q.trim().toLowerCase();
    return state.items.filter(i => (cat === 'Todo' || i.category === cat) && (!t || i.name.toLowerCase().includes(t) || i.sku.toLowerCase().includes(t)));
  }, [state.items, q, cat]);
  const tap = (i: Item) => {
    if (i.variants?.length || i.modifiers?.length) setPicking(i);
    else dispatch({ type: 'add', item: i });
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 px-4">
        <label className="relative block">
          <span className="sr-only">Buscar producto</span>
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"><IconSearch /></span>
          <input type="search" className={cx(inputCls, 'pl-11')} placeholder="Buscar por nombre o SKU" value={q} onChange={e => setQ(e.target.value)} />
        </label>
        <div role="tablist" aria-label="Categorías" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {['Todo', ...CATEGORIES].map(c => (
            <button key={c} type="button" role="tab" aria-selected={cat === c} onClick={() => setCat(c)}
              className={cx('min-h-12 shrink-0 rounded-full border px-4 text-sm font-semibold', cat === c ? 'border-ink bg-ink text-white' : 'border-line bg-card text-ink')}>
              {c}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-4">
        {items.length === 0 ? (
          <p className="py-16 text-center text-muted">Sin resultados para “{q}”.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4">
            {items.map(i => {
              const inCart = qtyInCart(state.cart, i.id);
              const left = i.stock === null ? null : i.stock - inCart;
              const out = left !== null && left <= 0;
              return (
                <li key={i.id}>
                  <button type="button" disabled={out} onClick={() => tap(i)} aria-label={`${i.name}, ${formatUSD(i.price)}${i.stock === null ? '' : `, ${left} en stock`}`}
                    className={cx('relative flex h-full min-h-32 w-full flex-col overflow-hidden rounded-2xl border border-line bg-card text-left transition active:scale-[.98] disabled:opacity-60', inCart > 0 && 'ring-2 ring-brand')}>
                    <span className="h-14 w-full" style={{ background: i.color ?? '#E5E7EB' }} aria-hidden="true" />
                    <span className="flex flex-1 flex-col gap-1 p-3">
                      <span className="line-clamp-2 font-semibold leading-tight">{i.name}</span>
                      <span className="mt-auto flex items-center justify-between gap-1">
                        <Money value={i.price} className="font-semibold" />
                        <StockBadge left={left} />
                      </span>
                    </span>
                    {inCart > 0 && <span className="num absolute right-2 top-2 flex h-7 min-w-7 items-center justify-center rounded-full bg-brand px-2 text-sm font-bold text-white">{inCart}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {picking && <ItemOptions item={picking} onClose={() => setPicking(null)} />}
    </div>
  );
}

export function StockBadge({ left }: { left: number | null }) {
  if (left === null) return null;
  if (left <= 0) return <Badge tone="danger">Agotado</Badge>;
  if (left <= 5) return <Badge tone="pending"><span className="num">{left}</span>&nbsp;quedan</Badge>;
  return <Badge tone="neutral"><span className="num">{left}</span>&nbsp;en stock</Badge>;
}

/* ---------- Variantes y modificadores ---------- */
function ItemOptions({ item, onClose }: { item: Item; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const [variant, setVariant] = useState<VariantOption | undefined>(item.variants?.[0]);
  const [mods, setMods] = useState<Modifier[]>([]);
  const [qty, setQty] = useState(1);
  const unit = item.price + (variant?.priceDelta ?? 0) + mods.reduce((a, m) => a + m.price, 0);
  const max = item.stock === null ? 99 : item.stock - qtyInCart(state.cart, item.id);
  const toggle = (m: Modifier) => setMods(ms => (ms.some(x => x.id === m.id) ? ms.filter(x => x.id !== m.id) : [...ms, m]));
  const add = () => { dispatch({ type: 'add', item, variant, modifiers: mods, qty }); onClose(); };
  return (
    <Sheet open title={item.name} onClose={onClose}
      footer={
        <div className="flex items-center gap-3">
          <div className="flex items-center rounded-xl border border-line">
            <Button variant="ghost" aria-label="Menos" disabled={qty <= 1} onClick={() => setQty(q => q - 1)}>−</Button>
            <span className="num w-8 text-center text-lg font-semibold" aria-live="polite">{qty}</span>
            <Button variant="ghost" aria-label="Más" disabled={qty >= max} onClick={() => setQty(q => q + 1)}>+</Button>
          </div>
          <Button variant="primary" size="lg" className="flex-1" onClick={add}>Añadir · <Money value={unit * qty} /></Button>
        </div>
      }>
      {item.variants?.length ? (
        <fieldset className="mb-5">
          <legend className="mb-2 font-semibold">Tamaño</legend>
          <div className="grid grid-cols-3 gap-2">
            {item.variants.map(v => (
              <button key={v.id} type="button" role="radio" aria-checked={variant?.id === v.id} onClick={() => setVariant(v)}
                className={cx('flex min-h-14 flex-col items-center justify-center rounded-xl border-2 px-2 text-sm font-semibold', variant?.id === v.id ? 'border-brand bg-brand-soft' : 'border-line')}>
                {v.name}
                <span className="num text-xs font-normal text-muted">{v.priceDelta ? `+${formatUSD(v.priceDelta)}` : 'incl.'}</span>
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}
      {item.modifiers?.length ? (
        <fieldset>
          <legend className="mb-2 font-semibold">Modificadores</legend>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {item.modifiers.map(m => {
              const on = mods.some(x => x.id === m.id);
              return (
                <li key={m.id}>
                  <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(m)} className="flex min-h-14 w-full items-center gap-3 px-3 text-left">
                    <span className={cx('flex h-6 w-6 items-center justify-center rounded-md border-2', on ? 'border-brand bg-brand text-white' : 'border-[#9CA3AF]')}>{on && '✓'}</span>
                    <span className="flex-1 font-medium">{m.name}</span>
                    <span className="num text-muted">+{formatUSD(m.price)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </fieldset>
      ) : null}
    </Sheet>
  );
}
