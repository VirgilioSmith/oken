# Öken 22.13 · Punto de venta

Página **Punto de venta** dentro de *Gestión* de cada empresa (`src/oken-pos.js`, `src/oken-pos.css`).
No cambia reglas de negocio: confirma la venta con el mismo asiento que «Registrar venta»
(`fifoAllocate`, ITBIS incluido, movimientos de stock) y usa `state.cajaSesiones` y las devoluciones del motor.

## Flujo
1. **Abrir caja**: fondo inicial y responsable. Una sola caja abierta por empresa.
2. **Vender**: búsqueda por nombre/SKU/categoría, escáner (Enter), cantidad por prefijo `3*SKU`, chips de categoría.
   Descuento por línea limitado al `descuentoMax` de cada producto (el mismo límite del formulario de venta).
3. **Cobrar** (F9): efectivo, tarjeta, transferencia u otro, con pagos mixtos. El exceso solo se devuelve en efectivo
   y **no** se registra como cobro. Con un cliente seleccionado se permite cobro parcial o a crédito (queda por cobrar).
4. **Ticket**: comprobante con total, medios, cambio, ITBIS incluido si está activo; impresión de 80 mm.
5. **Tickets del turno**: consulta y **devolución** (reutiliza el formulario existente; el reembolso queda ligado a la
   caja abierta para el arqueo).
6. **Movimiento de efectivo** (ingreso/retiro con motivo) y **cierre con arqueo**: esperado = fondo + cobros en efectivo
   − reembolsos en efectivo + ingresos − retiros; conteo por denominación opcional; observaciones obligatorias si hay diferencia.

## Öken 22.14 · más funciones
- **Tickets en espera** (F8): pausa el ticket y atiende a otro cliente; se recuperan o descartan. Se guardan en el navegador por empresa.
- **Borrador**: el ticket en curso sobrevive a una recarga de la página (sessionStorage).
- **★ Más vendidos**: unidades de los últimos 90 días de las ventas registradas (máx. 8).
- **Cobros pendientes**: saldos de ventas a crédito con filtro; cobrar un saldo lo liga a la caja abierta (entra en el
  efectivo esperado solo si se paga en efectivo). Misma validación que el formulario de cobro del motor.
- **Corte X** (F10): resumen del turno sin cerrar, con impresión.
- **Referencia de pago** (tarjeta/transferencia/otro) y **nota del ticket**; se guardan en el pago (`referencia`) y la venta (`notaPOS`).

## Öken 22.15
- **Entrega y campaña** (botón junto a la nota): agenda la entrega (Pickup, Envío o Contraentrega) con fecha, hora, dirección,
  envío facturado y repartidor; la venta aparece en la Agenda. Contraentrega permite dejar el ticket sin cobro. Atribución
  opcional a campaña y anuncio.
- **Descuento a todo el ticket**: porcentaje que se aplica a cada línea sin pasar el máximo de su producto.
- **Cliente nuevo** desde el POS (mismos campos que «Registrar cliente») y resumen de saldo pendiente y límite de crédito
  (aviso informativo, no bloquea).
- **Último ticket** (F6), **vista lista/cuadrícula** del catálogo, **sonido** opcional y Enter en el importe para cobrar.

## Atajos
`F2` buscar · `Enter` agrega · `F4` cliente · `F6` último ticket · `F8` en espera · `F9` cobrar · `F10` corte X · `Esc` limpia la búsqueda.

## Cambios en el código existente
- `src/oken-core.js`: `OkenCore.formReturn` expuesto; el reembolso y la devolución se etiquetan con la caja abierta (`cajaSesionId`).
- `src/oken-nav.js`: ruta `pos` (icono, búsqueda y menú de Gestión).
- `src/oken-nav.js` y `src/oken-bento.css` no modifican fórmulas; `tools/build.cjs` incorpora los dos archivos nuevos.

## Pruebas
`tests/desktop-flows.cjs` cubre: abrir caja, venta con descuento y cobro mixto con cambio, costo FIFO = asignaciones,
stock, devolución, arqueo cuadrado y cierre. `tests/enterprise-ui.cjs` revisa accesibilidad de la ruta.

## Öken 22.16 · Kardex y robustez
- **Kardex de inventario** (`src/oken-kardex.js`, ruta `kardex` en Gestión y botón en Inventario): libro auxiliar por producto con
  entradas, salidas, saldo en unidades y valor FIFO. Arma el libro con los lotes de compra y los movimientos de stock; si un lote no
  tiene su «Entrada compra» registrada, toma la entrada del propio lote (sin duplicar). **Concilia cada producto contra sus lotes** y
  muestra la diferencia si la hay. Filtros por fechas, tipo y búsqueda; exporta CSV. Solo lectura.
- **POS**: bloqueo de doble cobro, revalidación de stock al cobrar, precios vigentes al recuperar tickets en espera o el borrador,
  aviso de caja abierta de otro día, el ticket en curso pasa a «en espera» al cerrar caja, autocomprobación de cada venta
  (`OkenPOS.verify`) y confirmación si se supera el límite de crédito del cliente.
- Búsqueda global: las coincidencias al inicio del nombre aparecen primero.

## Öken 22.17–22.18 · nuevas interfaces
- **Cuentas por cobrar** (`src/oken-cxc.js`, ruta `cxc`): saldos pendientes (total − cobrado de las ventas no anuladas) por antigüedad
  (0–30, 31–60, 61–90, +90 días desde la fecha de la venta), mayor exposición, saldos por cliente con límite de crédito y cobro con el
  formulario existente. Exporta CSV. Solo lectura.
- **Pulso del negocio** (`src/oken-pulso.js`, en el Resumen de empresa): cobros y gastos de 6 meses (`OkenEnterprise.monthly`), por cobrar,
  stock bajo el mínimo, más vendidos de 30 días y próximas entregas/citas.
- **Catálogo en bento** (`src/oken-catalogo.js`): cuadrícula o lista, filtros por categoría y estado, orden, existencia y margen de referencia;
  mismas acciones de editar y ocultar/activar.
- Búsquedas nuevas insensibles a acentos y mayúsculas («cafe» encuentra «Café»).
- Barra lateral: tamaños por tramo de altura para los 13 accesos y pie anclado.

## Öken 22.19 · más pantallas
- **Metas de ventas** (`src/oken-metas.js`, ruta `metas`, hija de Ventas): avance de la meta mensual (`state.metas`), ritmo frente a lo esperado a la fecha,
  proyección lineal al cierre, lo que falta por día, unidades, gráfico de 6 meses con la marca de la meta e historial. «Nueva meta» propone el primer mes
  libre. Reutiliza el formulario «Objetivo comercial» del motor. Se reactivó la ruta `metas`, que el código antiguo redirigía al inicio.
- **Estratega**: tarjetas de decisión con prioridad, acción destacada y detalle plegable (solo la primera abierta).
- **Inventario**: los filtros inician plegados (se abren solos si hay alguno activo).
- **Datos del comercio** (`src/oken-comercio.js`, Configuración → Ajustes): RNC, teléfono, dirección y mensaje al pie, que salen en el ticket del POS.
- **Menú lateral**: Kardex cuelga de Inventario, Cuentas por cobrar de Clientes y Metas de Ventas (como Intelligence/Estratega bajo Informes); tamaños por
  altura para que todo quepa de 768 a 1080 px.

## Öken 22.20 · Ventas y Analítica avanzada
- **Ventas y cobros** (`src/oken-enterprise.js`): el Registro tiene filtros rápidos con conteo (Todas, Pagadas, Con saldo, Entrega pendiente, Con devolución),
  filtro por medio de pago, columna «Medio», insignia POS y un resumen del filtro (ventas, facturado, cobrado, por cobrar). «Por cobrar» tiene tramos de
  antigüedad con su monto y enlace a Cuentas por cobrar. Se conservan todos los ids y atributos que usan las pruebas.
- **Analítica avanzada**: los textos de los gráficos dejaban de escalarse a 7–9 px; ahora ≥12 px. Los indicadores muestran el importe completo
  (antes «RD$ 344.6K»; `moneyKpi` usa el formato completo por debajo de mil millones).

## Öken 22.21 · Compras, Proveedores y Clientes
`src/oken-relaciones.js` (lectura; no cambia datos ni fórmulas):
- **Compras**: «Reposición sugerida» con las unidades que faltan para volver al mínimo (mismo criterio que Inventario) y su inversión estimada
  al último costo del producto; filtro por proveedor en las recepciones.
- **Proveedores**: comparativo del último costo por producto entre proveedores (resalta el más barato); si cada producto tiene un solo proveedor,
  muestra la variación del último lote frente al anterior.
- **Clientes**: segmentos por actividad (activos 30 días, en riesgo 31–90, inactivos +90, nuevos 60 días, con saldo, sin compras) con conteo y filtro;
  acciones rápidas en la ficha: registrar venta (con el cliente elegido) y agendar llamada.

## 22.22 · Activos y patrimonio

**Arquitectura.** Motor puro `src/oken-assets-engine.js` (`OkenAssets`, céntimos enteros, probado en Node con `tests/assets-engine.cjs`), integrado al libro de `OkenFinance` solo para activos extendidos (`ext:true`) o con eventos que alteran el cálculo (estimación, deterioro, venta/baja, uso). Los activos registrados antes siguen la ruta contable original, sin cambios (verificado por `tests/finance-engine.cjs`). La interfaz (`src/oken-patrimonio.js/.css`) reemplaza la página Activos fijos en la ruta `activos` y solo lee del motor.

**Datos (aditivos).** `state.finanzasCorp` (activos, capas de mejora `mejoraDe`, préstamos), `state.activosEventos` (historial), `state.activosDocs` (fotos/PDF comprimidos, máx. 12 por activo), `state.egresos` con `activoId` (mantenimiento, sin duplicados).

**Reglas contables.** Compra = activo contra efectivo (no gasto). Depreciación = no monetaria. Deterioro = pérdida contra depreciación acumulada. Venta: efectivo cobrado y ganancia/pérdida (precio − valor contable) por separado, y se detiene la depreciación. Valoraciones de mercado/liquidación: solo memoria informativa, nunca ingreso. Cambios de vida útil o residual: prospectivos. Activos financieros: cuenta propia 1400, sin depreciación. Inventarios comerciales: fila de solo lectura (valor FIFO), sin duplicar. Moneda: cada moneda por separado; los activos en US$ no entran al libro en RD$.

**Límites conocidos.** No hay integración con Bancos; las transferencias solo dejan constancia; si se vende un activo financiado, la deuda sigue en el préstamo hasta que se amortice; el valor de mercado existe solo si lo registra el usuario.

## 22.32 · Cierre de la primera fase: reorganización del menú

- **Bancos** pasa a colgar de **Finanzas** (botón «Bancos» en la cabecera de Finanzas y submenú al estar en Finanzas). Deja de ser un acceso propio en Gestión empresarial.
- **Cuentas por cobrar** pasa a colgar de **Ventas y cobros** (submenú junto a Metas de ventas).
- **Kardex** vive dentro de **Inventario**: al hacer clic en un producto, su ficha incluye la tarjeta «Kardex del producto» (últimos 8 movimientos con saldo) y el botón «Abrir Kardex completo». Ya no aparece como entrada de menú.
- Las rutas (`bancos`, `cxc`, `kardex`) y sus datos no cambian; solo su ubicación en la navegación.
- Pendiente para la siguiente fase (lluvia de ideas del usuario): decidir qué añadir y qué quitar.
