/**
 * Frontera de pagos. La app solo conoce esta interfaz.
 *
 * Implementaciones previstas:
 *  - SimulatedProvider (este repositorio): demo y modo práctica.
 *  - Adaptador de un SDK de pagos móviles (Tap to Pay / lector Bluetooth) o de una
 *    API de terminal: debe vivir en su propio módulo, obtener los tokens en el
 *    servidor y devolver únicamente referencias opacas.
 *
 * Reglas para cualquier implementación:
 *  - Nunca exponer ni persistir PAN, CVV, banda ni datos EMV en la app.
 *  - `cardLabel` es solo texto de recibo (marca + últimos 4) proporcionado por el procesador.
 *  - Los importes viajan en centavos enteros y moneda ISO (USD).
 */
import type { Cents, PaymentMethod } from '../domain/types';

export interface ChargeRequest {
  amount: Cents;
  currency: 'USD';
  method: Exclude<PaymentMethod, 'cash'>;
  /** Clave de idempotencia: reintentos no deben cobrar dos veces. */
  idempotencyKey: string;
  note?: string;
}

export type ChargeResult =
  | { ok: true; providerRef: string; cardLabel?: string; status: 'paid' | 'pending'; linkUrl?: string }
  | { ok: false; code: 'declined' | 'reader_unavailable' | 'cancelled' | 'network'; message: string };

export interface RefundRequest {
  providerRef: string;
  amount: Cents;
  idempotencyKey: string;
}

export type RefundResult = { ok: true; providerRef: string } | { ok: false; message: string };

export interface ReaderStatus {
  connected: boolean;
  name: string;
  battery: number; // 0–100
}

export interface PaymentProvider {
  readonly name: string;
  charge(req: ChargeRequest, signal?: AbortSignal): Promise<ChargeResult>;
  refund(req: RefundRequest): Promise<RefundResult>;
  readerStatus(): Promise<ReaderStatus>;
  /** Solo para enlaces de pago: consulta si el cliente ya pagó. */
  checkLink?(providerRef: string): Promise<'paid' | 'pending'>;
}
