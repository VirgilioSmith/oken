import { describe, expect, it } from 'vitest';
import { parseUSD } from './money';
import { changeDue, computeTotals, quickTenders, quoteRefund } from './pricing';
import type { Cart, CartLine, Transaction } from './types';

const line = (id: string, unitPrice: number, qty: number, mods: number[] = []): CartLine => ({
  id, itemId: id, name: id, unitPrice, qty, modifiers: mods.map((price, i) => ({ id: id + i, name: 'm' + i, price })),
});
const cart = (lines: CartLine[], extra: Partial<Cart> = {}): Cart => ({ lines, discount: { kind: 'none' }, tip: { kind: 'none' }, ...extra });

describe('cálculo del ticket en centavos', () => {
  it('1 · descuento porcentual y fijo antes del impuesto, nunca mayor que el subtotal', () => {
    // 3 × $4.99 + 1 × $2.50 (+ modificador $0.75) = 14.97 + 3.25 = 18.22
    const lines = [line('a', 499, 3), line('b', 250, 1, [75])];
    const pct = computeTotals(cart(lines, { discount: { kind: 'percent', bps: 1000 } }), 825);
    expect(pct.subtotal).toBe(1822);
    expect(pct.discount).toBe(182); // 10 % de 18.22 = 1.822 → 1.82
    expect(pct.taxable).toBe(1640);
    const fixed = computeTotals(cart(lines, { discount: { kind: 'fixed', amount: 5000 } }), 825);
    expect(fixed.discount).toBe(1822); // tope: el subtotal
    expect(fixed.tax).toBe(0);
    expect(fixed.total).toBe(0);
  });

  it('2 · impuesto de 8.25 % sobre el importe con descuento, redondeo half-up', () => {
    // 10 × $0.10 = $1.00; 3 × 0.10 no produce 0.30000000000000004
    expect(computeTotals(cart([line('c', 10, 3)]), 0).total).toBe(30);
    const t = computeTotals(cart([line('a', 1999, 1)], { discount: { kind: 'fixed', amount: 199 } }), 825);
    // (19.99 − 1.99) = 18.00 × 8.25 % = 1.485 → 1.49 (half-up)
    expect(t.taxable).toBe(1800);
    expect(t.tax).toBe(149);
    expect(t.total).toBe(1949);
  });

  it('3 · propina sobre el subtotal sin impuesto (15/18/20 %, personalizada, ninguna)', () => {
    const lines = [line('a', 1000, 2), line('b', 350, 1)]; // subtotal $23.50
    const base = { discount: { kind: 'percent', bps: 1000 } as const };
    const t18 = computeTotals(cart(lines, { ...base, tip: { kind: 'percent', bps: 1800 } }), 825);
    expect(t18.tip).toBe(423); // 18 % de 23.50 = 4.23 (no de 23.50 + impuesto)
    expect(t18.discount).toBe(235);
    expect(t18.tax).toBe(174); // 21.15 × 8.25 % = 1.744875 → 1.74
    expect(t18.total).toBe(2712); // 23.50 − 2.35 + 1.74 + 4.23
    expect(computeTotals(cart(lines, { tip: { kind: 'percent', bps: 1500 } }), 825).tip).toBe(353); // 3.525 → 3.53
    expect(computeTotals(cart(lines, { tip: { kind: 'custom', amount: 500 } }), 825).tip).toBe(500);
    expect(computeTotals(cart(lines, { tip: { kind: 'none' } }), 825).tip).toBe(0);
  });

  it('4 · efectivo: billetes rápidos y cambio exacto', () => {
    const total = 1737; // $17.37
    expect(quickTenders(total)).toEqual([1737, 1800, 2000, 5000, 10000]);
    expect(changeDue(total, 2000)).toEqual({ ok: true, change: 263, missing: 0 });
    expect(changeDue(total, 1700)).toEqual({ ok: false, change: 0, missing: 37 });
    expect(changeDue(total, parseUSD('$20.00')!)).toMatchObject({ change: 263 });
  });

  it('5 · reembolso parcial prorratea descuento e impuesto y suma exacta al completar', () => {
    const lines = [line('a', 333, 3), line('b', 1000, 1)]; // subtotal 19.99
    const c = cart(lines, { discount: { kind: 'percent', bps: 1500 }, tip: { kind: 'percent', bps: 2000 } });
    const totals = computeTotals(c, 825);
    const tx: Transaction = {
      id: 't', number: 1001, lines, discount: c.discount, tip: c.tip, taxRate: 825, totals,
      payment: { id: 'p', method: 'cash', status: 'paid', amount: totals.total, createdAt: '' }, refunds: [], createdAt: '',
    };
    const first = quoteRefund(tx, [{ lineId: 'a', qty: 1 }]);
    expect(first.subtotal).toBe(333);
    expect(first.discount).toBe(50); // 15 % de 3.33 = 0.4995 → 0.50
    expect(first.tax).toBe(23); // (3.33 − 0.50) × 8.25 % = 0.233 → 0.23
    expect(first.tip).toBe(0);
    expect(first.amount).toBe(306);
    // Registrar y devolver el resto: la suma debe igualar exactamente el total cobrado.
    tx.refunds.push({ id: 'r1', transactionId: 't', lines: first.lines, includesTip: false, subtotal: first.subtotal, discount: first.discount, tax: first.tax, tip: 0, amount: first.amount, reason: '', restocked: true, createdAt: '' });
    const rest = quoteRefund(tx, [{ lineId: 'a', qty: 5 }, { lineId: 'b', qty: 1 }]);
    expect(rest.lines).toEqual([{ lineId: 'a', qty: 2 }, { lineId: 'b', qty: 1 }]); // no devuelve más de lo vendido
    expect(rest.fullyRefunded).toBe(true);
    expect(rest.tip).toBe(totals.tip);
    expect(first.amount + rest.amount).toBe(totals.total);
  });
});
