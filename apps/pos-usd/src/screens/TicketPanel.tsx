import { useState } from 'react';
import { formatPercent, formatUSD, parsePercent, parseUSD } from '../domain/money';
import { lineTotal, tipAmount, subtotalOf } from '../domain/pricing';
import type { Discount, Tip } from '../domain/types';
import { useStore } from '../state/store';
import { Button, IconMinus, IconPlus, IconTicket, IconTrash, Money, Segmented, Sheet, cx, inputCls } from '../ui/kit';

/** Ticket activo. En tablet vive en la columna derecha; en móvil, en una hoja completa. */
export function TicketPanel({ onCharge, onClose }: { onCharge: () => void; onClose?: () => void }) {
  const { state, dispatch, totals, taxRate } = useStore();
  const { cart, settings } = state;
  const [discountOpen, setDiscountOpen] = useState(false);
  const [customTip, setCustomTip] = useState(false);
  const empty = cart.lines.length === 0;

  return (
    <section aria-label="Ticket" className="flex h-full min-h-0 flex-col bg-card">
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2">
        <div className="flex items-center gap-2">
          {onClose && <Button variant="ghost" aria-label="Volver al catálogo" onClick={onClose}>←</Button>}
          <h2 className="text-lg font-bold">Ticket <span className="num font-medium text-muted">· {totals.itemCount} {totals.itemCount === 1 ? 'artículo' : 'artículos'}</span></h2>
        </div>
        {!empty && <Button variant="ghost" className="text-danger" onClick={() => dispatch({ type: 'clear' })}>Vaciar</Button>}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {empty ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center text-muted">
            <IconTicket />
            <p className="font-semibold text-ink">El ticket está vacío</p>
            <p className="text-sm">Toca un producto o usa el teclado para añadir un monto.</p>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-line">
              {cart.lines.map(l => (
                <li key={l.id} className="px-4 py-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="min-w-0 font-semibold leading-tight">{l.name}</p>
                    <Money value={lineTotal(l)} className="shrink-0 font-semibold" />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 text-sm text-muted">
                      {[l.variant?.name, ...l.modifiers.map(m => `+ ${m.name}`)].filter(Boolean).join(' · ')}
                      {(l.variant || l.modifiers.length > 0) && <br />}
                      <span className="num">{formatUSD(lineTotal(l) / l.qty)} c/u</span>
                    </p>
                    <div className="flex shrink-0 items-center">
                      <div className="flex items-center rounded-xl border border-line">
                        <Button variant="ghost" aria-label={`Quitar uno de ${l.name}`} onClick={() => dispatch({ type: 'qty', lineId: l.id, delta: -1 })}><IconMinus /></Button>
                        <span className="num w-7 text-center font-semibold" aria-label={`Cantidad ${l.qty}`}>{l.qty}</span>
                        <Button variant="ghost" aria-label={`Añadir uno de ${l.name}`} onClick={() => dispatch({ type: 'qty', lineId: l.id, delta: 1 })}><IconPlus /></Button>
                      </div>
                      <Button variant="ghost" className="text-danger" aria-label={`Eliminar ${l.name}`} onClick={() => dispatch({ type: 'remove', lineId: l.id })}><IconTrash /></Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {settings.tipsEnabled && (
              <div className="border-t border-line px-4 py-3">
                <p className="mb-2 text-sm font-semibold">Propina <span className="font-normal text-muted">(sobre subtotal)</span></p>
                <TipPicker presets={settings.tipPresets} tip={cart.tip} subtotal={subtotalOf(cart.lines)} custom={customTip} setCustom={setCustomTip} onChange={t => dispatch({ type: 'tip', tip: t })} />
              </div>
            )}
          </>
        )}
      </div>

      <footer className="pb-safe border-t border-line px-4 pt-3 pb-3">
        <dl className="space-y-1 text-sm">
          <Row label="Subtotal" value={totals.subtotal} />
          <div className="flex min-h-12 items-center justify-between">
            <dt>
              <button type="button" disabled={empty} onClick={() => setDiscountOpen(true)} className="min-h-12 font-semibold text-brand-ink underline-offset-2 hover:underline disabled:text-muted">
                {cart.discount.kind === 'none' ? '+ Añadir descuento' : `Descuento${cart.discount.kind === 'percent' ? ` (${formatPercent(cart.discount.bps)})` : ''}`}
              </button>
            </dt>
            <dd className="num">{totals.discount ? `−${formatUSD(totals.discount)}` : '—'}</dd>
          </div>
          <Row label={`${settings.tax.name} ${taxRate ? formatPercent(taxRate) : '(desactivado)'}`} value={totals.tax} />
          {totals.tip > 0 && <Row label="Propina" value={totals.tip} />}
          <div className="flex items-center justify-between pt-1 text-lg font-bold">
            <dt>Total</dt>
            <dd><Money value={totals.total} /></dd>
          </div>
        </dl>
        <Button variant="primary" size="lg" className="mt-3 w-full" disabled={empty || totals.total <= 0} onClick={onCharge}>
          Cobrar <Money value={totals.total} />
        </Button>
      </footer>

      <DiscountSheet open={discountOpen} onClose={() => setDiscountOpen(false)} current={cart.discount} onApply={d => { dispatch({ type: 'discount', discount: d }); setDiscountOpen(false); }} />
    </section>
  );
}

const Row = ({ label, value }: { label: string; value: number }) => (
  <div className="flex items-center justify-between">
    <dt className="text-muted">{label}</dt>
    <dd><Money value={value} /></dd>
  </div>
);

function TipPicker({ presets, tip, subtotal, custom, setCustom, onChange }: { presets: number[]; tip: Tip; subtotal: number; custom: boolean; setCustom: (v: boolean) => void; onChange: (t: Tip) => void }) {
  const [text, setText] = useState(tip.kind === 'custom' ? (tip.amount / 100).toFixed(2) : '');
  const isSel = (bps: number) => !custom && tip.kind === 'percent' && tip.bps === bps;
  const opt = 'flex min-h-14 flex-col items-center justify-center rounded-xl border-2 px-1 text-sm font-semibold';
  return (
    <div>
      <div role="radiogroup" aria-label="Propina sugerida" className="grid grid-cols-5 gap-2">
        {presets.map(bps => (
          <button key={bps} type="button" role="radio" aria-checked={isSel(bps)} onClick={() => { setCustom(false); onChange({ kind: 'percent', bps }); }}
            className={cx(opt, isSel(bps) ? 'border-brand bg-brand-soft' : 'border-line')}>
            {formatPercent(bps)}
            <span className="num text-xs font-normal text-muted">{formatUSD(tipAmount(subtotal, { kind: 'percent', bps }))}</span>
          </button>
        ))}
        <button type="button" role="radio" aria-checked={custom} onClick={() => setCustom(true)} className={cx(opt, custom ? 'border-brand bg-brand-soft' : 'border-line')}>Otra</button>
        <button type="button" role="radio" aria-label="Sin propina" aria-checked={!custom && tip.kind === 'none'} onClick={() => { setCustom(false); onChange({ kind: 'none' }); }}
          className={cx(opt, 'text-xs leading-tight', !custom && tip.kind === 'none' ? 'border-brand bg-brand-soft' : 'border-line')}>Sin<br />propina</button>
      </div>
      {custom && (
        <label className="mt-2 flex items-center gap-2">
          <span className="sr-only">Propina personalizada en dólares</span>
          <span className="text-lg font-semibold">$</span>
          <input autoFocus inputMode="decimal" className={inputCls} placeholder="0.00" value={text}
            onChange={e => { setText(e.target.value); const c = parseUSD(e.target.value); onChange(c && c > 0 ? { kind: 'custom', amount: c } : { kind: 'none' }); }} />
        </label>
      )}
    </div>
  );
}

function DiscountSheet({ open, onClose, current, onApply }: { open: boolean; onClose: () => void; current: Discount; onApply: (d: Discount) => void }) {
  const [kind, setKind] = useState<'percent' | 'fixed'>(current.kind === 'fixed' ? 'fixed' : 'percent');
  const [text, setText] = useState('');
  const parsed = kind === 'percent' ? parsePercent(text) : parseUSD(text);
  const valid = parsed !== null && parsed > 0 && (kind === 'fixed' || parsed <= 10000);
  const quick = kind === 'percent' ? ['5', '10', '15', '20'] : ['1.00', '2.00', '5.00', '10.00'];
  return (
    <Sheet open={open} onClose={onClose} title="Descuento"
      footer={
        <div className="flex gap-2">
          {current.kind !== 'none' && <Button variant="secondary" className="text-danger" onClick={() => onApply({ kind: 'none' })}>Quitar</Button>}
          <Button variant="primary" size="lg" className="flex-1" disabled={!valid}
            onClick={() => onApply(kind === 'percent' ? { kind: 'percent', bps: parsed! } : { kind: 'fixed', amount: parsed! })}>Aplicar descuento</Button>
        </div>
      }>
      <Segmented label="Tipo de descuento" value={kind} onChange={k => { setKind(k); setText(''); }} options={[{ value: 'percent', label: 'Porcentaje %' }, { value: 'fixed', label: 'Monto fijo $' }]} />
      <label className="mt-4 block">
        <span className="mb-1 block text-sm font-semibold">{kind === 'percent' ? 'Porcentaje' : 'Monto en USD'}</span>
        <input inputMode="decimal" className={cx(inputCls, 'num text-2xl')} placeholder={kind === 'percent' ? '10' : '5.00'} value={text} onChange={e => setText(e.target.value)} />
      </label>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {quick.map(q => <Button key={q} onClick={() => setText(q)}><span className="num">{kind === 'percent' ? `${q}%` : `$${q}`}</span></Button>)}
      </div>
      <p className="mt-3 text-sm text-muted">El descuento se aplica antes del impuesto. Un monto fijo nunca supera el subtotal.</p>
    </Sheet>
  );
}
