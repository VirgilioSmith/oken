import { useMemo, useState } from 'react';
import { formatUSD } from '../domain/money';
import { lineTotal, quoteRefund, refundedQty, refundedTotal } from '../domain/pricing';
import type { RefundLine, Transaction, TransactionStatus } from '../domain/types';
import { useStore } from '../state/store';
import { Badge, Button, IconMinus, IconPlus, IconSearch, Money, Sheet, Toggle, cx, inputCls, type Tone } from '../ui/kit';
import { methodLabel } from './PaymentFlow';

export const STATUS: Record<TransactionStatus, { label: string; tone: Tone }> = {
  paid: { label: 'Pagado', tone: 'paid' },
  pending: { label: 'Pendiente', tone: 'pending' },
  partially_refunded: { label: 'Reembolso parcial', tone: 'danger' },
  refunded: { label: 'Reembolsado', tone: 'danger' },
};

const fmtDate = (iso: string) => new Date(iso).toLocaleString('es-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function TransactionsScreen() {
  const { state, txStatus } = useStore();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | TransactionStatus>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase().replace(/^#/, '');
    return state.transactions.filter(tx => {
      if (filter !== 'all' && txStatus(tx) !== filter) return false;
      if (!t) return true;
      return String(tx.number).includes(t) || tx.lines.some(l => l.name.toLowerCase().includes(t)) || (tx.payment.cardLabel ?? '').toLowerCase().includes(t) || formatUSD(tx.totals.total).includes(t);
    });
  }, [state.transactions, q, filter, txStatus]);
  const open = state.transactions.find(t => t.id === openId) ?? null;
  const net = state.transactions.reduce((a, t) => a + (t.payment.status === 'paid' ? t.totals.total - refundedTotal(t) : 0), 0);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2 px-4 pt-3">
        <div className="flex items-end justify-between">
          <h1 className="text-2xl font-bold">Transacciones</h1>
          <p className="text-right text-sm text-muted">Neto cobrado<br /><Money value={net} className="text-base font-bold text-ink" /></p>
        </div>
        <label className="relative block">
          <span className="sr-only">Buscar transacción</span>
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"><IconSearch /></span>
          <input type="search" className={cx(inputCls, 'pl-11')} placeholder="Nº de venta, producto, tarjeta o monto" value={q} onChange={e => setQ(e.target.value)} />
        </label>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="tablist" aria-label="Filtrar por estado">
          {(['all', 'paid', 'pending', 'partially_refunded', 'refunded'] as const).map(f => (
            <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
              className={cx('min-h-12 shrink-0 rounded-full border px-4 text-sm font-semibold', filter === f ? 'border-ink bg-ink text-white' : 'border-line bg-card')}>
              {f === 'all' ? 'Todas' : STATUS[f].label}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-4">
        {list.length === 0 ? (
          <p className="py-16 text-center text-muted">{state.transactions.length ? 'Ninguna transacción coincide.' : 'Aún no hay ventas. Completa un cobro para verla aquí.'}</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
            {list.map(tx => {
              const st = STATUS[txStatus(tx)];
              const refunded = refundedTotal(tx);
              return (
                <li key={tx.id}>
                  <button type="button" onClick={() => setOpenId(tx.id)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-canvas">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 font-semibold"><span className="num">#{tx.number}</span><Badge tone={st.tone}>{st.label}</Badge>{tx.practice && <Badge tone="neutral">Práctica</Badge>}</span>
                      <span className="block truncate text-sm text-muted">{fmtDate(tx.createdAt)} · {methodLabel(tx.payment.method)} · {tx.lines.map(l => l.name).join(', ')}</span>
                    </span>
                    <span className="text-right">
                      <Money value={tx.totals.total} className={cx('block font-bold', refunded === tx.totals.total && 'text-muted line-through')} />
                      {refunded > 0 && <span className="num block text-sm text-danger">−{formatUSD(refunded)}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {open && <TxDetail tx={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function TxDetail({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const { txStatus } = useStore();
  const [refunding, setRefunding] = useState(false);
  const st = txStatus(tx);
  const done = refundedQty(tx);
  const T = tx.totals;
  return (
    <Sheet open title={`Venta #${tx.number}`} onClose={onClose} wide
      footer={st === 'paid' || st === 'partially_refunded'
        ? <Button variant="danger" size="lg" className="w-full" onClick={() => setRefunding(true)}>Reembolsar</Button>
        : st === 'pending' ? <p className="text-center text-sm text-muted">Los pagos pendientes no se pueden reembolsar.</p> : undefined}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={STATUS[st].tone}>{STATUS[st].label}</Badge>
        <span className="text-sm text-muted">{fmtDate(tx.createdAt)} · {methodLabel(tx.payment.method)}{tx.payment.cardLabel ? ` · ${tx.payment.cardLabel}` : ''}</span>
      </div>
      <ul className="mt-4 divide-y divide-line rounded-2xl border border-line">
        {tx.lines.map(l => (
          <li key={l.id} className="flex justify-between gap-3 px-3 py-2">
            <span>
              <span className="font-medium"><span className="num">{l.qty}×</span> {l.name}</span>
              {(l.variant || l.modifiers.length > 0) && <span className="block text-sm text-muted">{[l.variant?.name, ...l.modifiers.map(m => m.name)].filter(Boolean).join(' · ')}</span>}
              {done[l.id] ? <span className="block text-sm text-danger"><span className="num">{done[l.id]}</span> reembolsado(s)</span> : null}
            </span>
            <Money value={lineTotal(l)} />
          </li>
        ))}
      </ul>
      <dl className="mt-3 space-y-1 text-sm">
        {[['Subtotal', T.subtotal], ['Descuento', -T.discount], [`Impuesto (${(tx.taxRate / 100).toFixed(2)}%)`, T.tax], ['Propina', T.tip]].map(([k, v]) => (
          <div key={k as string} className="flex justify-between"><dt className="text-muted">{k}</dt><dd className="num">{(v as number) < 0 ? `−${formatUSD(-(v as number))}` : formatUSD(v as number)}</dd></div>
        ))}
        <div className="flex justify-between pt-1 text-base font-bold"><dt>Total</dt><dd><Money value={T.total} /></dd></div>
        {tx.payment.method === 'cash' && <div className="flex justify-between text-muted"><dt>Efectivo / cambio</dt><dd className="num">{formatUSD(tx.payment.tendered ?? 0)} / {formatUSD(tx.payment.change ?? 0)}</dd></div>}
      </dl>
      {tx.refunds.length > 0 && (
        <section className="mt-4">
          <h3 className="mb-2 font-semibold">Reembolsos</h3>
          <ul className="space-y-2">
            {tx.refunds.map(r => (
              <li key={r.id} className="rounded-xl bg-danger-soft px-3 py-2 text-sm">
                <div className="flex justify-between font-semibold text-danger"><span>{fmtDate(r.createdAt)}</span><span className="num">−{formatUSD(r.amount)}</span></div>
                <p className="text-ink">{r.reason || 'Sin motivo'}{r.restocked ? ' · repuesto al inventario' : ''}{r.tip ? ` · incluye propina ${formatUSD(r.tip)}` : ''}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {tx.receipt && <p className="mt-4 text-sm text-muted">Recibo: {tx.receipt.channel === 'none' ? 'no solicitado' : `${tx.receipt.channel.toUpperCase()} a ${tx.receipt.to}`}</p>}
      {refunding && <RefundSheet tx={tx} onClose={() => setRefunding(false)} />}
    </Sheet>
  );
}

function RefundSheet({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const { dispatch, provider } = useStore();
  const done = refundedQty(tx);
  const avail = Object.fromEntries(tx.lines.map(l => [l.id, l.qty - (done[l.id] ?? 0)]));
  const [sel, setSel] = useState<Record<string, number>>({});
  const [includeTip, setIncludeTip] = useState(false);
  const [restock, setRestock] = useState(true);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const tipPending = tx.totals.tip > 0 && !tx.refunds.some(r => r.tip > 0);
  const request: RefundLine[] = Object.entries(sel).filter(([, q]) => q > 0).map(([lineId, qty]) => ({ lineId, qty }));
  const quote = quoteRefund(tx, request, includeTip);
  const all = () => setSel(avail);
  const set = (id: string, d: number) => setSel(s => ({ ...s, [id]: Math.min(avail[id], Math.max(0, (s[id] ?? 0) + d)) }));
  const go = async () => {
    setBusy(true);
    // El efectivo se devuelve en caja; las tarjetas pasan por el proveedor.
    const r = tx.payment.method === 'cash'
      ? { ok: true as const }
      : await provider.refund({ providerRef: tx.payment.providerRef ?? tx.id, amount: quote.amount, idempotencyKey: `${tx.id}:rf:${tx.refunds.length}` });
    setBusy(false);
    if (r.ok) { dispatch({ type: 'refund', txId: tx.id, quote, reason, restock }); onClose(); }
  };
  return (
    <Sheet open title="Reembolso" onClose={onClose}
      footer={<Button variant="danger" size="lg" className="w-full" disabled={busy || quote.amount <= 0} onClick={go}>{busy ? 'Procesando…' : <>Reembolsar <Money value={quote.amount} /></>}</Button>}>
      <div className="mb-3 flex items-center justify-between">
        <p className="font-semibold">Artículos a devolver</p>
        <Button variant="ghost" className="text-brand-ink" onClick={all}>Reembolso total</Button>
      </div>
      <ul className="divide-y divide-line rounded-2xl border border-line">
        {tx.lines.map(l => (
          <li key={l.id} className="flex items-center gap-2 px-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{l.name}</span>
              <span className="num text-sm text-muted">{avail[l.id]} de {l.qty} disponibles</span>
            </span>
            <div className="flex items-center rounded-xl border border-line">
              <Button variant="ghost" aria-label={`Menos ${l.name}`} disabled={!sel[l.id]} onClick={() => set(l.id, -1)}><IconMinus /></Button>
              <span className="num w-6 text-center font-semibold">{sel[l.id] ?? 0}</span>
              <Button variant="ghost" aria-label={`Más ${l.name}`} disabled={(sel[l.id] ?? 0) >= avail[l.id]} onClick={() => set(l.id, 1)}><IconPlus /></Button>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-3 divide-y divide-line">
        {tipPending && <Toggle checked={includeTip || quote.fullyRefunded} onChange={setIncludeTip} label={`Devolver propina (${formatUSD(tx.totals.tip)})`} description={quote.fullyRefunded ? 'Se incluye automáticamente al reembolsar todo' : undefined} />}
        <Toggle checked={restock} onChange={setRestock} label="Reponer al inventario" description="Devuelve las unidades al stock" />
      </div>
      <label className="mt-3 block">
        <span className="mb-1 block text-sm font-semibold">Motivo</span>
        <input className={inputCls} value={reason} onChange={e => setReason(e.target.value)} placeholder="Ej.: producto equivocado" />
      </label>
      <dl className="mt-4 space-y-1 rounded-2xl bg-canvas p-3 text-sm">
        <div className="flex justify-between"><dt className="text-muted">Artículos</dt><dd className="num">{formatUSD(quote.subtotal)}</dd></div>
        {quote.discount > 0 && <div className="flex justify-between"><dt className="text-muted">Descuento prorrateado</dt><dd className="num">−{formatUSD(quote.discount)}</dd></div>}
        <div className="flex justify-between"><dt className="text-muted">Impuesto</dt><dd className="num">{formatUSD(quote.tax)}</dd></div>
        {quote.tip > 0 && <div className="flex justify-between"><dt className="text-muted">Propina</dt><dd className="num">{formatUSD(quote.tip)}</dd></div>}
        <div className="flex justify-between pt-1 text-base font-bold"><dt>A devolver</dt><dd><Money value={quote.amount} /></dd></div>
      </dl>
    </Sheet>
  );
}
