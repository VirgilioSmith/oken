# Caja · POS móvil (USD)

Frontend de punto de venta para un negocio en EE. UU.
Está pensado para cobrar rápido con una mano en el teléfono (390×844) y en modo dividido en tablet (1024×768).

**Stack:** React 19 + TypeScript + Tailwind 4 (Vite), con pruebas en Vitest.
Los datos son simulados y se guardan en `localStorage`.

```bash
npm install
npm run dev        # desarrollo
npm test           # 5 pruebas de la lógica de cálculo
npm run build      # typecheck + build de producción
npm run preview &  # sirve dist/ en :4173
npm run e2e        # recorrido Playwright móvil + tablet (capturas en e2e/shots)
```

## Estructura

```
src/
├── domain/                 Lógica pura: sin React ni efectos
│   ├── types.ts            Item, Cart, CartLine, TaxRule, Payment, Refund, Transaction, Settings
│   ├── money.ts            Céntimos enteros, parse/format USD, % en puntos básicos, redondeo half-up (BigInt)
│   ├── pricing.ts          Totales, descuento, impuesto, propina, cambio, billetes rápidos, reembolsos
│   └── pricing.test.ts     Las 5 pruebas unitarias
├── payments/
│   ├── PaymentProvider.ts  Interfaz aislada (punto de conexión del SDK real)
│   └── SimulatedProvider.ts  Implementación simulada: demora, rechazo, lector, enlace, idempotencia
├── data/mock.ts            Catálogo de ejemplo (variantes, modificadores, stock) y ajustes por defecto
├── state/store.tsx         Reducer + Context + persistencia: carrito, ventas, stock, reembolsos
├── ui/kit.tsx              Button (≥48 px), Money (tabular-nums), Badge, Segmented, Sheet, Toggle, iconos
├── screens/
│   ├── ChargeScreen.tsx    Cobrar: Teclado (monto + nota) | Catálogo (búsqueda, categorías, stock)
│   ├── TicketPanel.tsx     Ticket: +/−, eliminar, variantes y modificadores, descuento, impuesto, propina
│   ├── PaymentFlow.tsx     Pago: Tap to Pay, lector BT, efectivo, enlace; confirmación y recibo
│   ├── TransactionsScreen.tsx  Historial, búsqueda, filtros y detalle con reembolso total o parcial
│   ├── CatalogScreen.tsx   Alta y edición rápida (nombre, SKU, precio, categoría, stock)
│   └── MoreScreen.tsx      Tasa de impuesto, propinas, modo práctica, lector, rechazo simulado
├── App.tsx                 Shell: pestañas y barra "Cobrar $XX.XX" en móvil; riel y split 65/35 en tablet
└── main.tsx
```

## Reglas de negocio

| Regla | Dónde |
|---|---|
| Todo el dinero en céntimos enteros; los % en puntos básicos (8.25 % = 825) | `money.ts` |
| Redondeo half-up exacto con `BigInt`, sin coma flotante | `mulDivRound` |
| Descuento antes del impuesto; un monto fijo nunca supera el subtotal | `discountAmount`, `computeTotals` |
| Propina calculada sobre el subtotal (sin impuesto ni descuento) | `tipAmount` |
| `total = (subtotal − descuento) + impuesto + propina` | `computeTotals` |
| Al completar la venta se descuenta stock y se guarda la transacción (atómico en el reducer) | `store.tsx` → `complete` |
| No se puede añadir más unidades de las que hay en stock | `store.tsx` → `add` / `qty` |
| El reembolso se añade a `tx.refunds` y la venta original no se modifica | `store.tsx` → `refund` |
| Reembolsos parciales prorrateados de forma acumulativa: la suma de todos iguala exactamente el total original | `quoteRefund` |
| La propina se devuelve una sola vez: si se pide, o al reembolsar todo | `quoteRefund` |
| Clave de idempotencia por intento de cobro | `PaymentFlow` → `SimulatedProvider` |

## Pagos y PCI

Esta app **no simula cumplimiento PCI ni guarda datos de tarjeta**.
No hay campos de número de tarjeta, CVV ni fecha de vencimiento.
De cada pago solo se guarda:
- `providerRef`, una referencia opaca;
- `cardLabel`, un texto de recibo como "Visa •••• 4242".

Toda la interacción con el procesador pasa por `PaymentProvider`:

```ts
interface PaymentProvider {
  readonly name: string;
  charge(req: ChargeRequest, signal?: AbortSignal): Promise<ChargeResult>;
  refund(req: RefundRequest): Promise<RefundResult>;
  readerStatus(): Promise<ReaderStatus>;
  checkLink?(providerRef: string): Promise<'paid' | 'pending'>;
}
```

Para producción, escribe un adaptador como `SquareMobileProvider` o `SquareTerminalProvider` que implemente esta interfaz.
Puede apoyarse en el SDK móvil (Tap to Pay o lector) o en la Terminal API, con la creación de pagos hecha en tu backend.
Después, sustitúyelo en `state/store.tsx`.
Las pantallas no necesitan cambios.
El efectivo no pasa por el proveedor y se registra localmente.

## Verificación

- **Unitarias:** 5 pruebas (descuento, impuesto, propina, efectivo con cambio, reembolso parcial).
- **E2E** (`e2e/smoke.cjs`, Playwright):
  - venta con variante y modificador;
  - descuento del 10 % y propina del 18 %, total $16.16;
  - pago en efectivo con $20 y cambio de $3.84;
  - recibo por email;
  - stock descontado;
  - Tap to Pay;
  - reembolso parcial de $3.65 con reposición de stock;
  - alta de producto;
  - persistencia tras recargar;
  - teclado;
  - tablet: split 65/35, enlace de pago pendiente y luego pagado, y rechazo simulado con el lector BT.
- En cada pantalla se mide que todos los controles visibles midan al menos 48×48 px y que no haya desbordamiento horizontal.
