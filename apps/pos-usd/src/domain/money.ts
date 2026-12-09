import type { BasisPoints, Cents } from './types';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** 1234 → "$12.34" */
export const formatUSD = (c: Cents): string => usd.format(c / 100);

/**
 * Convierte texto a centavos sin pasar por flotantes: "12.3" → 1230, "$1,005.07" → 100507.
 * Devuelve null si no es un importe válido.
 */
export function parseUSD(text: string): Cents | null {
  const clean = text.replace(/[$,\s]/g, '');
  const m = /^(\d+)(?:\.(\d{0,2}))?$/.exec(clean);
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || '0');
  return Number.isSafeInteger(cents) ? cents : null;
}

/** "8.25" → 825 bps, sin flotantes. */
export function parsePercent(text: string): BasisPoints | null {
  const m = /^(\d{1,3})(?:\.(\d{0,2}))?$/.exec(text.trim().replace('%', ''));
  if (!m) return null;
  const bps = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || '0');
  return bps <= 10000 ? bps : null;
}

export const formatPercent = (bps: BasisPoints): string =>
  `${Math.trunc(bps / 100)}${bps % 100 ? '.' + String(bps % 100).padStart(2, '0').replace(/0$/, '') : ''}%`;

/**
 * a × num ÷ den con redondeo "half-up" exacto en enteros (sin flotantes).
 * Se usa para porcentajes (den = 10 000) y prorrateos.
 */
export function mulDivRound(a: number, num: number, den: number): number {
  if (den === 0) return 0;
  const n = BigInt(a) * BigInt(num);
  const d = BigInt(den);
  const neg = n < 0n !== d < 0n;
  const an = n < 0n ? -n : n;
  const ad = d < 0n ? -d : d;
  const q = (an * 2n + ad) / (ad * 2n); // floor(x + 0.5)
  return Number(neg ? -q : q);
}

/** Aplica un porcentaje en bps a un importe: half-up. */
export const percentOf = (amount: Cents, bps: BasisPoints): Cents => mulDivRound(amount, bps, 10000);
