import { createContext, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, SEED_ITEMS } from '../data/mock';
import { computeTotals, statusAfterRefunds, type RefundQuote } from '../domain/pricing';
import type { Cart, CartLine, Cents, Discount, Item, Modifier, Payment, Settings, Tip, Transaction, VariantOption } from '../domain/types';
import { SimulatedProvider } from '../payments/SimulatedProvider';
import type { PaymentProvider } from '../payments/PaymentProvider';

const STORAGE_KEY = 'pos-usd/v1';

export interface State {
  items: Item[];
  settings: Settings;
  cart: Cart;
  transactions: Transaction[];
  nextNumber: number;
}

const emptyCart = (): Cart => ({ lines: [], discount: { kind: 'none' }, tip: { kind: 'none' } });
const initial = (): State => ({ items: SEED_ITEMS, settings: DEFAULT_SETTINGS, cart: emptyCart(), transactions: [], nextNumber: 1001 });
export const uid = (p: string) => `${p}_${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;

type Action =
  | { type: 'add'; item: Item; variant?: VariantOption; modifiers?: Modifier[]; qty?: number }
  | { type: 'addCustom'; amount: Cents; note: string }
  | { type: 'qty'; lineId: string; delta: number }
  | { type: 'remove'; lineId: string }
  | { type: 'discount'; discount: Discount }
  | { type: 'tip'; tip: Tip }
  | { type: 'clear' }
  | { type: 'complete'; tx: Transaction }
  | { type: 'linkPaid'; txId: string }
  | { type: 'refund'; txId: string; quote: RefundQuote; reason: string; restock: boolean }
  | { type: 'receipt'; txId: string; receipt: Transaction['receipt'] }
  | { type: 'upsertItem'; item: Item }
  | { type: 'settings'; patch: Partial<Settings> }
  | { type: 'reset' };

const sameMods = (a: Modifier[], b: Modifier[]) => a.length === b.length && a.every(m => b.some(n => n.id === m.id));

/** Unidades de un producto ya en el ticket (todas sus variantes). */
export const qtyInCart = (cart: Cart, itemId: string) => cart.lines.filter(l => l.itemId === itemId).reduce((a, l) => a + l.qty, 0);

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'add': {
      const qty = a.qty ?? 1;
      if (a.item.stock !== null && qtyInCart(s.cart, a.item.id) + qty > a.item.stock) return s;
      const mods = a.modifiers ?? [];
      const unit = a.item.price + (a.variant?.priceDelta ?? 0);
      const found = s.cart.lines.find(l => l.itemId === a.item.id && l.variant?.id === a.variant?.id && sameMods(l.modifiers, mods));
      const lines = found
        ? s.cart.lines.map(l => (l === found ? { ...l, qty: l.qty + qty } : l))
        : [...s.cart.lines, { id: uid('ln'), itemId: a.item.id, name: a.item.name, unitPrice: unit, qty, variant: a.variant, modifiers: mods }];
      return { ...s, cart: { ...s.cart, lines } };
    }
    case 'addCustom': {
      if (a.amount <= 0) return s;
      const line: CartLine = { id: uid('ln'), itemId: null, name: a.note.trim() || 'Monto personalizado', unitPrice: a.amount, qty: 1, modifiers: [], note: a.note.trim() || undefined };
      return { ...s, cart: { ...s.cart, lines: [...s.cart.lines, line] } };
    }
    case 'qty': {
      const line = s.cart.lines.find(l => l.id === a.lineId);
      if (!line) return s;
      const item = line.itemId ? s.items.find(i => i.id === line.itemId) : undefined;
      if (a.delta > 0 && item && item.stock !== null && qtyInCart(s.cart, item.id) + a.delta > item.stock) return s;
      const lines = s.cart.lines.map(l => (l.id === a.lineId ? { ...l, qty: l.qty + a.delta } : l)).filter(l => l.qty > 0);
      return { ...s, cart: { ...s.cart, lines } };
    }
    case 'remove':
      return { ...s, cart: { ...s.cart, lines: s.cart.lines.filter(l => l.id !== a.lineId) } };
    case 'discount':
      return { ...s, cart: { ...s.cart, discount: a.discount } };
    case 'tip':
      return { ...s, cart: { ...s.cart, tip: a.tip } };
    case 'clear':
      return { ...s, cart: emptyCart() };
    case 'complete': {
      // Descontar stock de forma atómica con el registro de la venta.
      const sold = new Map<string, number>();
      for (const l of a.tx.lines) if (l.itemId) sold.set(l.itemId, (sold.get(l.itemId) ?? 0) + l.qty);
      const items = s.items.map(i => (i.stock !== null && sold.has(i.id) ? { ...i, stock: Math.max(0, i.stock - sold.get(i.id)!) } : i));
      return { ...s, items, transactions: [a.tx, ...s.transactions], nextNumber: s.nextNumber + 1, cart: emptyCart() };
    }
    case 'linkPaid':
      return { ...s, transactions: s.transactions.map(t => (t.id === a.txId ? { ...t, payment: { ...t.payment, status: 'paid' } } : t)) };
    case 'receipt':
      return { ...s, transactions: s.transactions.map(t => (t.id === a.txId ? { ...t, receipt: a.receipt } : t)) };
    case 'refund': {
      const tx = s.transactions.find(t => t.id === a.txId);
      if (!tx || !a.quote.lines.length && !a.quote.tip) return s;
      const refund = {
        id: uid('rf'), transactionId: tx.id, lines: a.quote.lines, includesTip: a.quote.tip > 0, subtotal: a.quote.subtotal,
        discount: a.quote.discount, tax: a.quote.tax, tip: a.quote.tip, amount: a.quote.amount, reason: a.reason, restocked: a.restock, createdAt: new Date().toISOString(),
      };
      // La venta original no se modifica: el reembolso se añade a su historial.
      const updated = { ...tx, refunds: [...tx.refunds, refund] };
      let items = s.items;
      if (a.restock) {
        const back = new Map<string, number>();
        for (const r of a.quote.lines) { const l = tx.lines.find(x => x.id === r.lineId); if (l?.itemId) back.set(l.itemId, (back.get(l.itemId) ?? 0) + r.qty); }
        items = items.map(i => (i.stock !== null && back.has(i.id) ? { ...i, stock: i.stock + back.get(i.id)! } : i));
      }
      return { ...s, items, transactions: s.transactions.map(t => (t.id === tx.id ? updated : t)) };
    }
    case 'upsertItem': {
      const exists = s.items.some(i => i.id === a.item.id);
      return { ...s, items: exists ? s.items.map(i => (i.id === a.item.id ? a.item : i)) : [...s.items, a.item] };
    }
    case 'settings':
      return { ...s, settings: { ...s.settings, ...a.patch } };
    case 'reset':
      return initial();
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...initial(), ...JSON.parse(raw) };
  } catch { /* datos corruptos: se inicia limpio */ }
  return initial();
}

interface Ctx {
  state: State;
  dispatch: (a: Action) => void;
  totals: ReturnType<typeof computeTotals>;
  taxRate: number;
  provider: SimulatedProvider & PaymentProvider;
  txStatus: (t: Transaction) => 'paid' | 'pending' | 'partially_refunded' | 'refunded';
  buildTransaction: (payment: Payment) => Transaction;
}

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  const ref = useRef(state);
  ref.current = state;
  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }, [state]);
  const provider = useMemo(() => new SimulatedProvider({
    delayMs: 1400,
    decline: () => ref.current.settings.simulateDecline,
    reader: () => ref.current.settings.reader,
  }), []);
  const taxRate = state.settings.tax.enabled ? state.settings.tax.rate : 0;
  const totals = useMemo(() => computeTotals(state.cart, taxRate), [state.cart, taxRate]);
  const value = useMemo<Ctx>(() => ({
    state, dispatch, totals, taxRate, provider,
    txStatus: t => (t.payment.status === 'pending' ? 'pending' : statusAfterRefunds(t)),
    buildTransaction: payment => ({
      id: uid('tx'), number: state.nextNumber, lines: state.cart.lines, discount: state.cart.discount, tip: state.cart.tip,
      taxRate, totals, payment, refunds: [], practice: state.settings.practiceMode || undefined, createdAt: new Date().toISOString(),
    }),
  }), [state, totals, taxRate, provider]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('useStore fuera de StoreProvider');
  return c;
}
