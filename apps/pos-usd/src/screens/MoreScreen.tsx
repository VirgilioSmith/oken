import { useState, type ReactNode } from 'react';
import { formatPercent, parsePercent } from '../domain/money';
import { useStore } from '../state/store';
import { Badge, Button, Field, Toggle, cx, inputCls } from '../ui/kit';

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="rounded-2xl border border-line bg-card px-4 py-3">
    <h2 className="mb-1 text-sm font-bold tracking-wide text-muted uppercase">{title}</h2>
    {children}
  </section>
);

export function MoreScreen() {
  const { state, dispatch, provider } = useStore();
  const s = state.settings;
  const set = (patch: Partial<typeof s>) => dispatch({ type: 'settings', patch });
  const [rate, setRate] = useState((s.tax.rate / 100).toFixed(2));
  const parsedRate = parsePercent(rate);
  const rateOk = parsedRate !== null && parsedRate <= 2000;
  const [tips, setTips] = useState(s.tipPresets.map(b => String(b / 100)));
  const tipBps = tips.map(t => parsePercent(t));
  const tipsOk = tipBps.every(b => b !== null && b > 0 && b <= 10000);
  const [checking, setChecking] = useState(false);

  return (
    <div className="h-full overflow-y-auto px-4 pt-3 pb-6">
      <h1 className="mb-3 text-2xl font-bold">Más</h1>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Impuesto sobre ventas">
          <Toggle checked={s.tax.enabled} onChange={v => set({ tax: { ...s.tax, enabled: v } })} label="Cobrar sales tax" description="Se aplica después del descuento" />
          <div className="flex items-end gap-2 pb-2">
            <Field label="Tasa (%)" hint="Ej.: 8.25 para Texas (estatal + local)">
              <input className={cx(inputCls, 'num')} inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} disabled={!s.tax.enabled} />
            </Field>
            <Button variant="primary" className="mb-5" disabled={!rateOk || !s.tax.enabled || parsedRate === s.tax.rate} onClick={() => set({ tax: { ...s.tax, rate: parsedRate! } })}>Guardar</Button>
          </div>
          {!rateOk && <p role="alert" className="pb-2 text-sm text-danger">Usa un porcentaje entre 0 y 20 con hasta 3 decimales.</p>}
          <p className="pb-2 text-sm">Tasa actual: <span className="num font-semibold">{formatPercent(s.tax.rate)}</span></p>
        </Card>

        <Card title="Propinas">
          <Toggle checked={s.tipsEnabled} onChange={v => set({ tipsEnabled: v })} label="Pedir propina" description="Se calcula sobre el subtotal, sin impuestos" />
          <div className="grid grid-cols-3 gap-2 pb-2">
            {tips.map((t, i) => (
              <label key={i}>
                <span className="mb-1 block text-sm font-semibold">Opción {i + 1} (%)</span>
                <input className={cx(inputCls, 'num')} inputMode="decimal" value={t} disabled={!s.tipsEnabled} onChange={e => setTips(ts => ts.map((x, j) => (j === i ? e.target.value : x)))} />
              </label>
            ))}
          </div>
          <Button className="mb-2 w-full" disabled={!tipsOk || !s.tipsEnabled} onClick={() => set({ tipPresets: tipBps.map(b => b!).sort((a, b) => a - b) })}>Guardar porcentajes</Button>
        </Card>

        <Card title="Lector de tarjetas (simulado)">
          <div className="flex items-center justify-between py-2">
            <div>
              <p className="font-semibold">{s.reader.name}</p>
              <p className="text-sm text-muted">Batería <span className="num">{s.reader.battery}%</span></p>
            </div>
            <Badge tone={s.reader.connected ? 'paid' : 'danger'}>{s.reader.connected ? 'Conectado' : 'Desconectado'}</Badge>
          </div>
          <div className="grid grid-cols-2 gap-2 pb-2">
            <Button onClick={() => set({ reader: { ...s.reader, connected: !s.reader.connected } })}>{s.reader.connected ? 'Desconectar' : 'Conectar'}</Button>
            <Button disabled={checking} onClick={async () => { setChecking(true); await provider.readerStatus(); set({ reader: { ...s.reader, battery: Math.max(5, s.reader.battery - 1) } }); setChecking(false); }}>
              {checking ? 'Comprobando…' : 'Comprobar estado'}
            </Button>
          </div>
        </Card>

        <Card title="Modo práctica y pruebas">
          <Toggle checked={s.practiceMode} onChange={v => set({ practiceMode: v })} label="Modo práctica / demo" description="Muestra un aviso y marca las ventas como práctica" />
          <Toggle checked={s.simulateDecline} onChange={v => set({ simulateDecline: v })} label="Simular tarjeta rechazada" description="Los cobros con tarjeta fallarán" />
          <div className="py-2">
            <Button variant="secondary" className="w-full text-danger" onClick={() => { if (confirm('¿Borrar ventas, ticket y ajustes de esta demo?')) dispatch({ type: 'reset' }); }}>Restablecer datos de demo</Button>
          </div>
        </Card>

        <Card title="Proveedor de pagos">
          <p className="py-2 text-sm">
            Conectado a: <strong>{provider.name}</strong>. Esta app no lee, guarda ni transmite datos de tarjeta. Para producción se sustituye por un adaptador de
            <code className="mx-1 rounded bg-canvas px-1">PaymentProvider</code> sobre un SDK certificado del procesador (cobro en el dispositivo o terminal).
          </p>
        </Card>
      </div>
    </div>
  );
}
