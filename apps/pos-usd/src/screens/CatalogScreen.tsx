import { useState } from 'react';
import { CATEGORIES } from '../data/mock';
import { formatUSD, parseUSD } from '../domain/money';
import type { Item } from '../domain/types';
import { uid, useStore } from '../state/store';
import { Button, Field, IconPlus, IconSearch, Money, Sheet, Toggle, cx, inputCls } from '../ui/kit';
import { StockBadge } from './ChargeScreen';

export function CatalogScreen() {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Item | 'new' | null>(null);
  const t = q.trim().toLowerCase();
  const items = state.items.filter(i => !t || i.name.toLowerCase().includes(t) || i.sku.toLowerCase().includes(t));
  const low = state.items.filter(i => i.stock !== null && i.stock <= 5).length;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2 px-4 pt-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Catálogo e inventario</h1>
            <p className="text-sm text-muted"><span className="num">{state.items.length}</span> productos · <span className="num">{low}</span> con stock bajo</p>
          </div>
          <Button variant="primary" onClick={() => setEditing('new')}><IconPlus /> <span className="hidden sm:inline">Nuevo</span><span className="sr-only sm:hidden">Nuevo producto</span></Button>
        </div>
        <label className="relative block">
          <span className="sr-only">Buscar en catálogo</span>
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"><IconSearch /></span>
          <input type="search" className={cx(inputCls, 'pl-11')} placeholder="Nombre o SKU" value={q} onChange={e => setQ(e.target.value)} />
        </label>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-4">
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
          {items.map(i => (
            <li key={i.id}>
              <button type="button" onClick={() => setEditing(i)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left hover:bg-canvas">
                <span className="h-10 w-10 shrink-0 rounded-xl" style={{ background: i.color ?? '#E5E7EB' }} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{i.name}</span>
                  <span className="block text-sm text-muted"><span className="num">{i.sku}</span> · {i.category}</span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <Money value={i.price} className="font-semibold" />
                  {i.stock === null ? <span className="text-xs text-muted">Sin control</span> : <StockBadge left={i.stock} />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {editing && <ItemEditor item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ItemEditor({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const [name, setName] = useState(item?.name ?? '');
  const [sku, setSku] = useState(item?.sku ?? '');
  const [price, setPrice] = useState(item ? (item.price / 100).toFixed(2) : '');
  const [category, setCategory] = useState(item?.category ?? CATEGORIES[0]);
  const [tracked, setTracked] = useState(item ? item.stock !== null : true);
  const [stock, setStock] = useState(String(item?.stock ?? 0));
  const cents = parseUSD(price);
  const stockN = Number(stock);
  const dupSku = sku.trim() !== '' && state.items.some(i => i.sku.toLowerCase() === sku.trim().toLowerCase() && i.id !== item?.id);
  const errors = {
    name: !name.trim() ? 'Escribe un nombre' : '',
    sku: !sku.trim() ? 'Escribe un SKU' : dupSku ? 'Ese SKU ya existe' : '',
    price: cents === null ? 'Precio no válido (ej. 4.75)' : '',
    stock: tracked && (!Number.isInteger(stockN) || stockN < 0) ? 'Entero ≥ 0' : '',
  };
  const valid = !Object.values(errors).some(Boolean);
  const save = () => {
    if (!valid) return;
    dispatch({ type: 'upsertItem', item: { ...(item ?? { id: uid('it'), color: '#CBD5E1' }), name: name.trim(), sku: sku.trim().toUpperCase(), price: cents!, category, stock: tracked ? stockN : null } });
    onClose();
  };
  const err = (k: keyof typeof errors) => errors[k] && <span role="alert" className="mt-1 block text-sm text-danger">{errors[k]}</span>;
  return (
    <Sheet open title={item ? 'Editar producto' : 'Nuevo producto'} onClose={onClose}
      footer={<Button variant="primary" size="lg" className="w-full" disabled={!valid} onClick={save}>Guardar{cents !== null ? ` · ${formatUSD(cents)}` : ''}</Button>}>
      <div className="space-y-4">
        <Field label="Nombre"><input className={inputCls} value={name} onChange={e => setName(e.target.value)} />{err('name')}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="SKU"><input className={cx(inputCls, 'num uppercase')} value={sku} onChange={e => setSku(e.target.value)} />{err('sku')}</Field>
          <Field label="Precio (USD)"><input className={cx(inputCls, 'num')} inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} placeholder="0.00" />{err('price')}</Field>
        </div>
        <Field label="Categoría">
          <select className={inputCls} value={category} onChange={e => setCategory(e.target.value)}>
            {CATEGORIES.map(c => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Toggle checked={tracked} onChange={setTracked} label="Controlar inventario" description="Se descuenta al vender y se repone en reembolsos" />
        {tracked && (
          <Field label="Stock disponible">
            <div className="flex items-center gap-2">
              <Button aria-label="Restar 1" onClick={() => setStock(s => String(Math.max(0, (Number(s) || 0) - 1)))}>−</Button>
              <input className={cx(inputCls, 'num text-center')} inputMode="numeric" value={stock} onChange={e => setStock(e.target.value.replace(/[^\d]/g, ''))} />
              <Button aria-label="Sumar 1" onClick={() => setStock(s => String((Number(s) || 0) + 1))}>+</Button>
            </div>
            {err('stock')}
          </Field>
        )}
      </div>
    </Sheet>
  );
}
