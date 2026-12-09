import type { ChargeRequest, ChargeResult, PaymentProvider, ReaderStatus, RefundRequest, RefundResult } from './PaymentProvider';

/** Proveedor simulado: sin red, sin datos de tarjeta. Útil para demo y pruebas. */
export interface SimOptions {
  delayMs: number;
  decline: () => boolean;
  reader: () => ReaderStatus;
}

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('cancelled', 'AbortError')); }, { once: true });
  });

const ref = (p: string) => `${p}_${Math.random().toString(36).slice(2, 10)}`;
const LABELS = ['Visa •••• 4242', 'Mastercard •••• 4444', 'Amex •••• 0005', 'Discover •••• 1117'];

export class SimulatedProvider implements PaymentProvider {
  readonly name = 'Simulado';
  private seen = new Map<string, ChargeResult>();
  private paidLinks = new Set<string>();
  constructor(private opts: SimOptions) {}

  async charge(req: ChargeRequest, signal?: AbortSignal): Promise<ChargeResult> {
    const prior = this.seen.get(req.idempotencyKey);
    if (prior) return prior; // idempotencia
    try { await wait(this.opts.delayMs, signal); } catch { return { ok: false, code: 'cancelled', message: 'Cobro cancelado' }; }
    let result: ChargeResult;
    if (req.method === 'bluetooth_reader' && !this.opts.reader().connected) {
      result = { ok: false, code: 'reader_unavailable', message: 'El lector no está conectado' };
    } else if (this.opts.decline()) {
      result = { ok: false, code: 'declined', message: 'Tarjeta rechazada (simulación)' };
    } else if (req.method === 'payment_link') {
      const id = ref('lnk');
      result = { ok: true, providerRef: id, status: 'pending', linkUrl: `https://pay.example.com/${id}` };
    } else {
      result = { ok: true, providerRef: ref('pay'), status: 'paid', cardLabel: LABELS[Math.floor(Math.random() * LABELS.length)] };
    }
    if (result.ok) this.seen.set(req.idempotencyKey, result);
    return result;
  }

  async refund(_req: RefundRequest): Promise<RefundResult> {
    await wait(Math.min(400, this.opts.delayMs));
    return { ok: true, providerRef: ref('ref') };
  }

  async readerStatus(): Promise<ReaderStatus> { return this.opts.reader(); }

  /** Demo: marca un enlace como pagado (en producción lo informaría un webhook). */
  markLinkPaid(providerRef: string) { this.paidLinks.add(providerRef); }
  async checkLink(providerRef: string): Promise<'paid' | 'pending'> { return this.paidLinks.has(providerRef) ? 'paid' : 'pending'; }
}
