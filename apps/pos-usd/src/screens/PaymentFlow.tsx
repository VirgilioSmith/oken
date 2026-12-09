import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatUSD, parseUSD } from '../domain/money';
import { changeDue, quickTenders } from '../domain/pricing';
import type { Payment, PaymentMethod, Transaction } from '../domain/types';
import type { ChargeResult } from '../payments/PaymentProvider';
import { uid, useStore } from '../state/store';
import { Badge, Button, IconBack, IconBluetooth, IconCash, IconCheck, IconLink, IconTap, IconX, Money, Segmented, cx, inputCls } from '../ui/kit';

type Step =
  | { name: 'choose' }
  | { name: 'card'; method: 'tap_to_pay' | 'bluetooth_reader' }
  | { name: 'cash' }
  | { name: 'link' }
  | { name: 'done'; tx: Transaction };

const METHOD_LABEL: Record<PaymentMethod, string> = {
  tap_to_pay: 'Tap to Pay',
  bluetooth_reader: 'Lector Bluetooth',
  cash: 'Efectivo',
  payment_link: 'Enlace de pago',
};
export const methodLabel = (m: PaymentMethod) => METHOD_LABEL[m];

/** Flujo de pago a pantalla completa. No toca datos de tarjeta: todo pasa por PaymentProvider. */
export function PaymentFlow({ onClose }: { onClose: () => void }) {
  const { state, totals, dispatch, buildTransaction } = useStore();
  const [step, setStep] = useState<Step>({ name: 'choose' });
  const idem = useRef(uid('idem')); // una clave por intento de venta: reintentos no duplican cobros

  const finish = (payment: Payment) => {
    const tx = buildTransaction(payment);
    dispatch({ type: 'complete', tx });
    setStep({ name: 'done', tx });
  };

  const back = step.name !== 'choose' && step.name !== 'done' ? () => setStep({ name: 'choose' }) : undefined;

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-canvas lg:items-center lg:justify-center lg:bg-ink/40" role="dialog" aria-modal="true" aria-label="Pago">
      <div className="anim-up flex h-full w-full flex-col bg-canvas lg:h-auto lg:max-h-[92dvh] lg:max-w-xl lg:rounded-3xl lg:shadow-2xl">
        <header className="flex items-center justify-between border-b border-line bg-card px-2 py-1 lg:rounded-t-3xl">
          {back ? <Button variant="ghost" aria-label="Elegir otro método" onClick={back}><IconBack /></Button> : <span className="w-12" />}
          <h2 className="text-base font-bold">{step.name === 'done' ? 'Venta completada' : 'Pago'}</h2>
          {step.name === 'done' ? <span className="w-12" /> : <Button variant="ghost" aria-label="Cancelar pago" onClick={onClose}><IconX /></Button>}
        </header>
        {state.settings.practiceMode && step.name !== 'done' && (
          <p className="bg-pending-soft px-4 py-2 text-center text-sm font-semibold text-pending">Modo práctica · no se procesa dinero real</p>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {step.name === 'choose' && <Choose total={totals.total} onPick={m => setStep(m === 'cash' ? { name: 'cash' } : m === 'payment_link' ? { name: 'link' } : { name: 'card', method: m })} />}
          {step.name === 'card' && <CardCharge method={step.method} total={totals.total} idem={idem.current} onPaid={finish} />}
          {step.name === 'cash' && <CashCharge total={totals.total} onPaid={finish} />}
          {step.name === 'link' && <LinkCharge total={totals.total} idem={idem.current} onSent={finish} />}
          {step.name === 'done' && <Done tx={step.tx} onNew={onClose} />}
        </div>
      </div>
    </div>
  );
}

function Total({ total, caption = 'Total a cobrar' }: { total: number; caption?: string }) {
  return (
    <div className="px-4 pt-6 pb-4 text-center">
      <p className="text-sm font-semibold text-muted">{caption}</p>
      <p className="num text-5xl font-bold tracking-tight">{formatUSD(total)}</p>
    </div>
  );
}

function Choose({ total, onPick }: { total: number; onPick: (m: PaymentMethod) => void }) {
  const { state } = useStore();
  const reader = state.settings.reader;
  const opts: { m: PaymentMethod; icon: ReactNode; sub: ReactNode; primary?: boolean }[] = [
    { m: 'tap_to_pay', icon: <IconTap />, sub: 'Tarjeta o billetera en este teléfono', primary: true },
    { m: 'bluetooth_reader', icon: <IconBluetooth />, sub: reader.connected ? <span className="text-paid">Conectado · <span className="num">{reader.battery}%</span></span> : <span className="text-danger">Desconectado</span> },
    { m: 'cash', icon: <IconCash />, sub: 'Billetes rápidos y cálculo de cambio' },
    { m: 'payment_link', icon: <IconLink />, sub: 'Enviar enlace; queda pendiente' },
  ];
  return (
    <div className="pb-6">
      <Total total={total} />
      <ul className="space-y-3 px-4">
        {opts.map(o => (
          <li key={o.m}>
            <button type="button" onClick={() => onPick(o.m)}
              className={cx('flex min-h-18 w-full items-center gap-4 rounded-2xl px-4 py-3 text-left transition active:scale-[.99]', o.primary ? 'bg-brand text-white' : 'border border-line bg-card')}>
              <span className={cx('flex h-11 w-11 items-center justify-center rounded-full', o.primary ? 'bg-white/20' : 'bg-brand-soft text-brand-ink')}>{o.icon}</span>
              <span className="flex-1">
                <span className="block text-lg font-bold">{METHOD_LABEL[o.m]}</span>
                <span className={cx('block text-sm', o.primary ? 'text-white/90' : 'text-muted')}>{o.sub}</span>
              </span>
              <span aria-hidden="true" className="text-2xl">›</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CardCharge({ method, total, idem, onPaid }: { method: 'tap_to_pay' | 'bluetooth_reader'; total: number; idem: string; onPaid: (p: Payment) => void }) {
  const { provider } = useStore();
  const [phase, setPhase] = useState<'waiting' | 'error'>('waiting');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    setPhase('waiting');
    provider.charge({ amount: total, currency: 'USD', method, idempotencyKey: `${idem}:${method}:${attempt}` }, ctrl.signal).then((r: ChargeResult) => {
      if (ctrl.signal.aborted) return;
      if (r.ok) onPaid({ id: uid('pay'), method, status: 'paid', amount: total, providerRef: r.providerRef, cardLabel: r.cardLabel, createdAt: new Date().toISOString() });
      else { setError(r.message); setPhase('error'); }
    });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  return (
    <div className="flex flex-col items-center px-6 pb-8">
      <Total total={total} />
      {phase === 'waiting' ? (
        <>
          <div className="relative my-6 flex h-36 w-36 items-center justify-center">
            <span className="ring-pulse absolute inset-0 rounded-full" aria-hidden="true" />
            <span className="relative flex h-28 w-28 items-center justify-center rounded-full bg-brand text-white [&_svg]:h-12 [&_svg]:w-12">{method === 'tap_to_pay' ? <IconTap /> : <IconBluetooth />}</span>
          </div>
          <p role="status" className="text-center text-lg font-semibold">{method === 'tap_to_pay' ? 'Acerca la tarjeta o el teléfono a la parte trasera del dispositivo' : 'Inserta, desliza o acerca la tarjeta al lector'}</p>
          <p className="mt-1 text-sm text-muted">Procesando con el proveedor {provider.name.toLowerCase()}…</p>
        </>
      ) : (
        <div role="alert" className="my-6 w-full rounded-2xl border border-danger/30 bg-danger-soft p-4 text-center">
          <p className="text-lg font-bold text-danger">No se pudo cobrar</p>
          <p className="text-danger">{error}</p>
          <Button variant="primary" size="lg" className="mt-4 w-full" onClick={() => setAttempt(a => a + 1)}>Reintentar</Button>
        </div>
      )}
    </div>
  );
}

function CashCharge({ total, onPaid }: { total: number; onPaid: (p: Payment) => void }) {
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const tendered = picked ?? parseUSD(text) ?? 0;
  const { ok, change, missing } = changeDue(total, tendered);
  return (
    <div className="px-4 pb-6">
      <Total total={total} />
      <p className="mb-2 text-sm font-semibold">Efectivo recibido</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {quickTenders(total).map((c, i) => (
          <Button key={c} size="lg" variant={picked === c ? 'primary' : 'secondary'} aria-pressed={picked === c} onClick={() => { setPicked(c); setText(''); }}>
            <span className="num">{i === 0 ? `Exacto ${formatUSD(c)}` : formatUSD(c)}</span>
          </Button>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-2">
        <span className="sr-only">Otro monto recibido</span>
        <span className="text-lg font-semibold">$</span>
        <input inputMode="decimal" className={cx(inputCls, 'num text-xl')} placeholder="Otro monto" value={text} onChange={e => { setText(e.target.value); setPicked(null); }} />
      </label>
      <div aria-live="polite" className={cx('mt-4 rounded-2xl p-4 text-center', !tendered ? 'bg-line/60' : ok ? 'bg-paid-soft' : 'bg-pending-soft')}>
        {!tendered ? <p className="text-muted">Elige o escribe el monto entregado</p> : ok ? (
          <><p className="text-sm font-semibold text-paid">Cambio a devolver</p><p className="num text-4xl font-bold text-paid">{formatUSD(change)}</p></>
        ) : (
          <><p className="text-sm font-semibold text-pending">Faltan</p><p className="num text-3xl font-bold text-pending">{formatUSD(missing)}</p></>
        )}
      </div>
      <Button variant="primary" size="lg" className="mt-4 w-full" disabled={!ok}
        onClick={() => onPaid({ id: uid('pay'), method: 'cash', status: 'paid', amount: total, tendered, change, createdAt: new Date().toISOString() })}>
        Confirmar efectivo
      </Button>
    </div>
  );
}

function LinkCharge({ total, idem, onSent }: { total: number; idem: string; onSent: (p: Payment) => void }) {
  const { provider } = useStore();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const send = async () => {
    setBusy(true); setErr('');
    const r = await provider.charge({ amount: total, currency: 'USD', method: 'payment_link', idempotencyKey: `${idem}:link` });
    setBusy(false);
    if (r.ok) onSent({ id: uid('pay'), method: 'payment_link', status: r.status, amount: total, providerRef: r.providerRef, linkUrl: r.linkUrl, createdAt: new Date().toISOString() });
    else setErr(r.message);
  };
  return (
    <div className="px-4 pb-6">
      <Total total={total} />
      <div className="rounded-2xl border border-line bg-card p-4">
        <p className="font-semibold">Generar enlace de pago</p>
        <p className="mt-1 text-sm text-muted">El cliente paga desde su teléfono. La venta queda <Badge tone="pending">Pendiente</Badge> hasta que se confirme el pago.</p>
      </div>
      {err && <p role="alert" className="mt-3 text-danger">{err}</p>}
      <Button variant="primary" size="lg" className="mt-4 w-full" disabled={busy} onClick={send}>{busy ? 'Generando…' : 'Crear enlace'}</Button>
    </div>
  );
}

function Done({ tx, onNew }: { tx: Transaction; onNew: () => void }) {
  const { dispatch, provider } = useStore();
  const [channel, setChannel] = useState<'sms' | 'email' | 'none'>('none');
  const [to, setTo] = useState('');
  const [sent, setSent] = useState(false);
  const [linkPaid, setLinkPaid] = useState(false);
  const p = tx.payment;
  const pending = p.status === 'pending' && !linkPaid;
  const validTo = channel === 'none' || (channel === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) : to.replace(/\D/g, '').length >= 10);
  const newSale = () => {
    dispatch({ type: 'receipt', txId: tx.id, receipt: { channel, to: channel === 'none' ? undefined : to } });
    onNew();
  };
  return (
    <div className="px-4 pt-6 pb-6">
      <div className="flex flex-col items-center text-center">
        <span className={cx('flex h-20 w-20 items-center justify-center rounded-full', pending ? 'bg-pending-soft text-pending' : 'bg-paid-soft text-paid')}>
          {pending ? <IconLink /> : <IconCheck className="h-10 w-10" />}
        </span>
        <p className="num mt-3 text-4xl font-bold">{formatUSD(p.amount)}</p>
        <p className="mt-1 text-muted">
          Venta <span className="num">#{tx.number}</span> · {METHOD_LABEL[p.method]}{p.cardLabel ? ` · ${p.cardLabel}` : ''}
        </p>
        <Badge tone={pending ? 'pending' : 'paid'} className="mt-2">{pending ? 'Pendiente de pago' : 'Pagado'}</Badge>
      </div>

      {p.method === 'cash' && (
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-card p-4 text-center border border-line">
          <div><p className="text-sm text-muted">Recibido</p><Money value={p.tendered ?? 0} className="text-xl font-semibold" /></div>
          <div><p className="text-sm font-semibold text-paid">Cambio</p><Money value={p.change ?? 0} className="text-2xl font-bold text-paid" /></div>
        </div>
      )}

      {p.method === 'payment_link' && p.linkUrl && (
        <div className="mt-5 rounded-2xl border border-line bg-card p-4">
          <p className="text-sm font-semibold">Enlace de pago</p>
          <p className="num mt-1 break-all text-brand-ink">{p.linkUrl}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button onClick={() => navigator.clipboard?.writeText(p.linkUrl!)}>Copiar enlace</Button>
            <Button disabled={linkPaid} onClick={() => { provider.markLinkPaid(p.providerRef!); dispatch({ type: 'linkPaid', txId: tx.id }); setLinkPaid(true); }}>
              {linkPaid ? 'Pagado ✓' : 'Simular pago'}
            </Button>
          </div>
        </div>
      )}

      <fieldset className="mt-6">
        <legend className="mb-2 font-semibold">¿Recibo?</legend>
        <Segmented label="Canal del recibo" value={channel} onChange={c => { setChannel(c); setSent(false); setTo(''); }}
          options={[{ value: 'sms', label: 'SMS' }, { value: 'email', label: 'Email' }, { value: 'none', label: 'Sin recibo' }]} />
        {channel !== 'none' && (
          <div className="mt-3 flex gap-2">
            <label className="flex-1">
              <span className="sr-only">{channel === 'sms' ? 'Teléfono' : 'Correo electrónico'}</span>
              <input className={inputCls} type={channel === 'sms' ? 'tel' : 'email'} inputMode={channel === 'sms' ? 'tel' : 'email'} autoComplete="off"
                placeholder={channel === 'sms' ? '(555) 123-4567' : 'cliente@ejemplo.com'} value={to} onChange={e => { setTo(e.target.value); setSent(false); }} />
            </label>
            <Button variant="secondary" disabled={!validTo || sent} onClick={() => setSent(true)}>{sent ? 'Enviado ✓' : 'Enviar'}</Button>
          </div>
        )}
      </fieldset>

      <Button variant="primary" size="lg" className="mt-6 w-full" disabled={channel !== 'none' && !sent} onClick={newSale}>Nueva venta</Button>
    </div>
  );
}
