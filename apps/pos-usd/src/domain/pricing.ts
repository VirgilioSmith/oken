/**
 * Lógica pura de cálculo. Sin React, sin almacenamiento, sin flotantes en importes.
 *
 * Reglas:
 *  1. Subtotal = Σ (precio unitario + modificadores) × cantidad.
 *  2. El descuento se aplica antes del impuesto y nunca supera el subtotal.
 *  3. Impuesto = tasa × (subtotal − descuento), redondeo half-up al centavo.
 *  4. La propina se calcula sobre el subtotal, sin impuesto.
 *  5. Total = subtotal − descuento + impuesto + propina.
 */
import { mulDivRound, percentOf } from './money';
import type { BasisPoints, Cart, CartLine, CartTotals, Cents, Discount, RefundLine, Tip, Transaction, TransactionStatus } from './types';

export const lineUnit = (l: CartLine): Cents => l.unitPrice + l.modifiers.reduce((a, m) => a + m.price, 0);
export const lineTotal = (l: CartLine): Cents => lineUnit(l) * l.qty;
export const subtotalOf = (lines: CartLine[]): Cents => lines.reduce((a, l) => a + lineTotal(l), 0);

export function discountAmount(subtotal: Cents, d: Discount): Cents {
  if (d.kind === 'percent') return Math.min(subtotal, percentOf(subtotal, Math.max(0, Math.min(10000, d.bps))));
  if (d.kind === 'fixed') return Math.min(subtotal, Math.max(0, d.amount));
  return 0;
}

export const taxAmount = (taxable: Cents, rate: BasisPoints): Cents => percentOf(Math.max(0, taxable), rate);

export function tipAmount(subtotal: Cents, t: Tip): Cents {
  if (t.kind === 'percent') return percentOf(subtotal, t.bps);
  if (t.kind === 'custom') return Math.max(0, t.amount);
  return 0;
}

export function computeTotals(cart: Cart, taxRate: BasisPoints): CartTotals {
  const subtotal = subtotalOf(cart.lines);
  const discount = discountAmount(subtotal, cart.discount);
  const taxable = subtotal - discount;
  const tax = taxAmount(taxable, taxRate);
  const tip = tipAmount(subtotal, cart.tip);
  return { subtotal, discount, taxable, tax, tip, total: taxable + tax + tip, itemCount: cart.lines.reduce((a, l) => a + l.qty, 0) };
}

/* ───────── Efectivo ───────── */

export function changeDue(total: Cents, tendered: Cents): { ok: boolean; change: Cents; missing: Cents } {
  return tendered >= total ? { ok: true, change: tendered - total, missing: 0 } : { ok: false, change: 0, missing: total - tendered };
}

/** Botones de billetes rápidos: exacto, siguiente dólar y billetes que cubren el total (máx. 5). */
export function quickTenders(total: Cents): Cents[] {
  const out = new Set<Cents>([total]);
  out.add(Math.ceil(total / 100) * 100);
  for (const bill of [500, 1000, 2000, 5000, 10000]) out.add(Math.ceil(total / bill) * bill);
  return [...out].filter(v => v >= total && v > 0).sort((a, b) => a - b).slice(0, 5);
}

/* ───────── Reembolsos ───────── */

/** Unidades ya devueltas por línea. */
export function refundedQty(tx: Transaction): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of tx.refunds) for (const l of r.lines) out[l.lineId] = (out[l.lineId] ?? 0) + l.qty;
  return out;
}

export const refundedTotal = (tx: Transaction): Cents => tx.refunds.reduce((a, r) => a + r.amount, 0);

/**
 * Importe acumulado correspondiente a un conjunto de unidades devueltas.
 * Con todas las unidades coincide exactamente con la venta original, de modo que
 * la suma de reembolsos parciales nunca supera lo cobrado.
 */
function cumulative(tx: Transaction, qty: Record<string, number>) {
  const gross = tx.lines.reduce((a, l) => a + lineUnit(l) * Math.min(l.qty, qty[l.id] ?? 0), 0);
  const { subtotal, discount } = tx.totals;
  const disc = gross === subtotal ? discount : mulDivRound(discount, gross, subtotal);
  const tax = taxAmount(gross - disc, tx.taxRate);
  return { subtotal: gross, discount: disc, tax };
}

export interface RefundQuote {
  lines: RefundLine[];
  subtotal: Cents;
  discount: Cents;
  tax: Cents;
  tip: Cents;
  amount: Cents;
  fullyRefunded: boolean;
}

/**
 * Calcula un reembolso parcial o total por unidades.
 * El descuento y el impuesto se prorratean; la propina se devuelve si se pide
 * o cuando el reembolso deja la venta completamente devuelta.
 */
export function quoteRefund(tx: Transaction, request: RefundLine[], includeTip = false): RefundQuote {
  const before = refundedQty(tx);
  const after: Record<string, number> = { ...before };
  const lines: RefundLine[] = [];
  for (const r of request) {
    const line = tx.lines.find(l => l.id === r.lineId);
    if (!line || r.qty <= 0) continue;
    const available = line.qty - (before[line.id] ?? 0);
    const qty = Math.min(Math.trunc(r.qty), available);
    if (qty <= 0) continue;
    after[line.id] = (after[line.id] ?? 0) + qty;
    lines.push({ lineId: line.id, qty });
  }
  const a = cumulative(tx, before);
  const b = cumulative(tx, after);
  const fullyRefunded = tx.lines.every(l => (after[l.id] ?? 0) >= l.qty);
  const tipAlready = tx.refunds.some(r => r.includesTip);
  const tip = !tipAlready && (includeTip || fullyRefunded) ? tx.totals.tip : 0;
  const subtotal = b.subtotal - a.subtotal;
  const discount = b.discount - a.discount;
  const tax = b.tax - a.tax;
  return { lines, subtotal, discount, tax, tip, amount: subtotal - discount + tax + tip, fullyRefunded };
}

export function statusAfterRefunds(tx: Transaction): Exclude<TransactionStatus, 'pending'> {
  const qty = refundedQty(tx);
  if (!tx.refunds.length) return 'paid';
  return tx.lines.every(l => (qty[l.id] ?? 0) >= l.qty) ? 'refunded' : 'partially_refunded';
}
