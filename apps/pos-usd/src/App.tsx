import { useEffect, useState, type ReactNode } from 'react';
import { CatalogScreen } from './screens/CatalogScreen';
import { ChargeScreen } from './screens/ChargeScreen';
import { MoreScreen } from './screens/MoreScreen';
import { PaymentFlow } from './screens/PaymentFlow';
import { TicketPanel } from './screens/TicketPanel';
import { TransactionsScreen } from './screens/TransactionsScreen';
import { useStore } from './state/store';
import { Button, IconBox, IconCharge, IconList, IconMore, Money, cx } from './ui/kit';

type Tab = 'charge' | 'transactions' | 'catalog' | 'more';
const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'charge', label: 'Cobrar', icon: <IconCharge /> },
  { id: 'transactions', label: 'Transacciones', icon: <IconList /> },
  { id: 'catalog', label: 'Catálogo', icon: <IconBox /> },
  { id: 'more', label: 'Más', icon: <IconMore /> },
];

/** Tablet (≥1024px): split 65/35. Móvil: pestañas inferiores + barra fija "Cobrar $XX.XX". */
function useIsTablet() {
  const q = '(min-width: 1024px)';
  const [m, setM] = useState(() => matchMedia(q).matches);
  useEffect(() => { const mq = matchMedia(q); const f = () => setM(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, []);
  return m;
}

export function App() {
  const { state, totals } = useStore();
  const [tab, setTab] = useState<Tab>('charge');
  const [ticketOpen, setTicketOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const tablet = useIsTablet();
  const startPay = () => { setTicketOpen(false); setPaying(true); };
  const hasItems = state.cart.lines.length > 0;

  return (
    <div className="flex h-dvh flex-col lg:flex-row">
      {/* Riel lateral en tablet */}
      <nav aria-label="Principal" className="hidden w-24 shrink-0 flex-col items-center gap-1 border-r border-line bg-card py-3 lg:flex">
        <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-ink text-lg font-black text-white" aria-label="Öken">Ö</span>
        {TABS.map(t => (
          <button key={t.id} type="button" aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}
            className={cx('flex min-h-16 w-20 flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold', tab === t.id ? 'bg-brand-soft text-brand-ink' : 'text-muted hover:bg-canvas')}>
            {t.icon}{t.label}
          </button>
        ))}
      </nav>

      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        {state.settings.practiceMode && (
          <p className="bg-pending-soft px-4 py-1 text-center text-xs font-semibold text-pending">Modo práctica activo</p>
        )}
        <div className="flex min-h-0 flex-1">
          <div className={cx('min-h-0 min-w-0', tab === 'charge' && tablet ? 'basis-[65%] grow-0 shrink-0' : 'flex-1')}>
            {tab === 'charge' && <ChargeScreen />}
            {tab === 'transactions' && <TransactionsScreen />}
            {tab === 'catalog' && <CatalogScreen />}
            {tab === 'more' && <MoreScreen />}
          </div>
          {tab === 'charge' && tablet && (
            <aside className="min-h-0 min-w-0 basis-[35%] shrink-0 grow-0 border-l border-line">
              <TicketPanel onCharge={startPay} />
            </aside>
          )}
        </div>

        {/* Móvil: barra fija de cobro (sólo en la pestaña Cobrar) */}
        {!tablet && tab === 'charge' && (
          <div className="border-t border-line bg-card px-4 py-2">
            <Button variant="primary" size="lg" className="w-full justify-between" disabled={!hasItems} onClick={() => setTicketOpen(true)} aria-label={`Ver ticket y cobrar, ${totals.itemCount} artículos`}>
              <span className="num rounded-lg bg-white/20 px-2 py-0.5 text-base">{totals.itemCount} {totals.itemCount === 1 ? 'artículo' : 'artículos'}</span>
              <span>Cobrar <Money value={totals.total} /></span>
            </Button>
          </div>
        )}

        <nav aria-label="Principal" className="pb-safe grid grid-cols-4 border-t border-line bg-card lg:hidden">
          {TABS.map(t => (
            <button key={t.id} type="button" aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}
              className={cx('flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold', tab === t.id ? 'text-brand-ink' : 'text-muted')}>
              {t.icon}{t.label}
            </button>
          ))}
        </nav>
      </main>

      {!tablet && ticketOpen && (
        <div className="anim-up fixed inset-0 z-30 flex flex-col bg-card" role="dialog" aria-modal="true" aria-label="Ticket">
          <TicketPanel onCharge={startPay} onClose={() => setTicketOpen(false)} />
        </div>
      )}
      {paying && <PaymentFlow onClose={() => setPaying(false)} />}
    </div>
  );
}
