/**
 * Modelo de dominio del POS. Todos los importes son centavos enteros (USD).
 * Ningún tipo contiene datos de tarjeta: el proveedor de pagos devuelve solo
 * referencias opacas (id, marca y últimos 4 dígitos como texto de recibo).
 */

/** Centavos enteros. Nunca fracciones. */
export type Cents = number;
/** Puntos básicos: 1 % = 100 bps; 8.25 % = 825 bps. */
export type BasisPoints = number;

export interface VariantOption {
  id: string;
  name: string; // p. ej. "Grande"
  priceDelta: Cents; // se suma al precio base
}

export interface Modifier {
  id: string;
  name: string; // p. ej. "Leche de avena"
  price: Cents;
}

export interface Item {
  id: string;
  name: string;
  sku: string;
  price: Cents;
  category: string;
  /** null = sin control de inventario */
  stock: number | null;
  variants?: VariantOption[];
  modifiers?: Modifier[];
  color?: string; // marcador visual de la tarjeta
}

export interface CartLine {
  id: string;
  itemId: string | null; // null = monto libre del teclado
  name: string;
  unitPrice: Cents; // precio base (+ variante) sin modificadores
  qty: number;
  variant?: VariantOption;
  modifiers: Modifier[];
  note?: string;
}

export type Discount =
  | { kind: 'none' }
  | { kind: 'percent'; bps: BasisPoints }
  | { kind: 'fixed'; amount: Cents };

export type Tip =
  | { kind: 'none' }
  | { kind: 'percent'; bps: BasisPoints }
  | { kind: 'custom'; amount: Cents };

export interface TaxRule {
  id: string;
  name: string; // "Sales tax"
  rate: BasisPoints; // 825 = 8.25 %
  enabled: boolean;
}

export interface Cart {
  lines: CartLine[];
  discount: Discount;
  tip: Tip;
}

export interface CartTotals {
  subtotal: Cents;
  discount: Cents;
  taxable: Cents;
  tax: Cents;
  tip: Cents;
  total: Cents;
  itemCount: number;
}

export type PaymentMethod = 'tap_to_pay' | 'bluetooth_reader' | 'cash' | 'payment_link';

export type PaymentStatus = 'paid' | 'pending' | 'failed';

export interface Payment {
  id: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amount: Cents; // importe cobrado (total de la venta)
  tendered?: Cents; // efectivo entregado
  change?: Cents; // cambio devuelto
  /** Referencia opaca del proveedor (nunca el número de tarjeta). */
  providerRef?: string;
  cardLabel?: string; // "Visa •••• 4242" (texto de recibo simulado)
  linkUrl?: string;
  createdAt: string;
}

export interface RefundLine {
  lineId: string;
  qty: number;
}

export interface Refund {
  id: string;
  transactionId: string;
  lines: RefundLine[];
  includesTip: boolean;
  subtotal: Cents;
  discount: Cents;
  tax: Cents;
  tip: Cents;
  amount: Cents; // total devuelto
  reason: string;
  restocked: boolean;
  createdAt: string;
}

export type TransactionStatus = 'paid' | 'pending' | 'partially_refunded' | 'refunded';

export interface Transaction {
  id: string;
  number: number; // correlativo visible (#1001)
  lines: CartLine[];
  discount: Discount;
  tip: Tip;
  taxRate: BasisPoints;
  totals: CartTotals;
  payment: Payment;
  refunds: Refund[];
  receipt?: { channel: 'sms' | 'email' | 'none'; to?: string };
  /** Venta hecha en modo práctica (no cuenta en reportes reales). */
  practice?: boolean;
  createdAt: string;
}

export interface Settings {
  tax: TaxRule;
  tipPresets: BasisPoints[]; // [1500, 1800, 2000]
  tipsEnabled: boolean;
  practiceMode: boolean;
  reader: { connected: boolean; battery: number; name: string };
  simulateDecline: boolean;
}
