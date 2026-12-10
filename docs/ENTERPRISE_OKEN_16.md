# Öken 16 · Enterprise Intelligence

Öken deja de ser un punto de venta. Ahora es una plataforma de dirección estratégica e inteligencia empresarial, organizada del grupo a cada empresa. Se conservan todos los registros, cálculos y funciones de negocio. Lo que cambia es la organización, la navegación y la presentación.

## 1 · Qué se retiró y cómo se validó

| Retirado | Por qué era seguro | Qué lo sustituye |
| --- | --- | --- |
| Módulo **Caja**: ruta, vista `#view-caja`, panel de turno, formularios de apertura, movimientos y arqueo, comando «Abrir o cerrar caja», atajo Alt+4 | Las ventas nunca exigieron una caja abierta. Ningún cálculo financiero depende del turno. | Las ventas nuevas ya no se asocian a un turno. Los turnos históricos (`state.cajaSesiones`) se conservan, se exportan en los respaldos y siguen verificados en Integridad. `OkenCore.sessionSummary` los resume. |
| **Terminal POS**: catálogo táctil, ticket, cobro rápido, escáner F2, tickets en espera F6/F7, favoritos, etapas móviles del ticket, botón flotante «Ticket actual», recibo posterior a la venta, borrador del carrito | Nada fuera del POS usaba esas funciones. Se localizaron por AST (`typescript`) y se contaron las referencias antes de cada borrado. | **Ventas y cobros** (ruta `ventas`): registro, cartera por cobrar y el formulario **Registrar venta**. El formulario usa la misma confirmación `form==='sale'`, así que el FIFO, los cobros, el ITBIS y la auditoría no cambian. |
| `analitica-grupo` (análisis aparte del grupo) | Lo cubre la nueva Analítica avanzada con alcance Grupo. | `inteligencia` con alcance Grupo. |
| Paneles heredados de Resumen (`renderDashboard` y sus envoltorios eb6/eb8, `okenHomeLayout`, `scheduleHomeIntel`) | La pantalla se dibuja de nuevo desde cero. | **Resumen de empresa** (`renderCompanyHome`). |
| 582 selectores CSS exclusivos del POS y la caja (552 reglas completas) | Una clase se consideró muerta solo si ya no aparecía en ningún script ni en el HTML. Dentro de las listas `:is()` y `:where()` se quitó solo la parte muerta. | — |

Los enlaces antiguos siguen funcionando: `go('caja')` abre **Ventas y cobros › Por cobrar** y `go('analitica-grupo')` abre **Analítica avanzada** del grupo.

Los tickets en espera que haya guardado una versión anterior permanecen en el almacenamiento local, sin tocar. Eran ventas sin confirmar, no registros contables.

La aplicación independiente `apps/pos-usd` se conserva aparte, fuera de la navegación de Öken.

## 2 · Arquitectura

```
Grupo
├─ Dirección empresarial ── Inicio · Empresas · Arquitectura empresarial
├─ Estrategia ───────────── Mercado · Macronicho · Nicho
├─ Desarrollo de negocio ── Producto · Experiencia
└─ Inteligencia ─────────── Analítica avanzada (alcance Grupo)

Empresa (contexto propio)
├─ Resumen ──────────────── Ingresos · Egresos · Neto, estrategia y operación
├─ Finanzas ─────────────── Ventas y cobros · Gastos y finanzas
├─ Operación ────────────── Catálogo · Inventario · Compras · Proveedores · Clientes · Agenda · Marketing
└─ Inteligencia ─────────── Analítica avanzada (alcance Empresa)
                             └ Análisis detallado · Öken Intelligence · Öken Estratega
```

PC y móvil comparten exactamente la misma configuración (`OkenNav.routes`, `OkenNav.contexts`, `OkenNav.tabs` en `src/oken-nav.js`).

- **PC.**
  - Barra lateral compacta y plegable, que sigue a la empresa seleccionada y tiene el acceso «Grupo» para volver.
  - Ruta en la cabecera: nombre de la empresa › página.
  - Ctrl/⌘+K es contextual. Muestra primero las rutas del contexto actual, después las demás empresas, «Registrar venta», «Datos y seguridad» y las preferencias.
- **Móvil.**
  - Cuatro pestañas: **Inicio, Empresas, Estrategia, Analítica**.
  - Los módulos secundarios aparecen en un submenú contextual bajo la cabecera, sin listas largas.
  - La cuenta y las preferencias (empresa activa, búsqueda, ajustes, integridad, tema y color) se abren desde el avatar de la cabecera.
  - Todos los objetivos táctiles miden 44 px o más.
  - En horizontal, solo la cabecera queda fija.

## 3 · Inicio (grupo)

Inicio es la primera pantalla y responde a tres preguntas, en este orden:

1. **¿Cómo va el grupo?**
   - El Neto en grande, con Ingresos y Egresos al lado y una barra que compara ambos.
   - La variación de cada cifra frente al período anterior equivalente. En Egresos, subir se marca como negativo.
   - Una línea que define cada término.
2. **¿Cómo va cada empresa?** «Tus empresas» lista cada empresa con:
   - su mercado (macronicho › nicho › especialización) y su etapa;
   - sus propios Ingresos, Egresos y Neto;
   - su participación en los ingresos del grupo.
   - Toda la fila es un botón que entra a esa empresa. Las empresas sin registros lo dicen y no muestran cifras inventadas.
3. **¿Dónde enfocarme?** «Requiere atención» reúne, ordenado por gravedad:
   - neto negativo;
   - cobros con más de 30 días;
   - estrategia incompleta (falta el cliente objetivo o la propuesta de valor).
   - Cada punto lleva al lugar donde se resuelve.

Además, «Cómo funciona Öken» explica el recorrido Grupo → Estrategia → Empresa → Analítica en cuatro pasos. Se puede ocultar y volver a mostrar con «Cómo funciona».

Todas las cifras salen de `OkenEnterprise.totals`, la misma función que usan Resumen y Analítica.

## 4 · Reglas financieras (centralizadas en `OkenEnterprise.totals`)

Todo se calcula en céntimos enteros.

| Indicador | Definición |
| --- | --- |
| Ingresos | Cobros (`pagos`) de las ventas no anuladas, por fecha de cobro. Los reembolsos son pagos negativos y restan. |
| Egresos | Gastos registrados (`egresos`) por fecha. Las compras de mercancía son inversión en inventario, no egresos. |
| Neto | Ingresos − Egresos. |
| Facturado | Total de las ventas no anuladas, por fecha de venta. |
| Costo de ventas | Costo FIFO de esas ventas. El margen bruto es (Facturado − Costo FIFO) / Facturado. |
| Por cobrar | Total − cobrado de cada venta no anulada, con antigüedad desde la fecha de venta. |

Inicio, Resumen de empresa, Ventas y cobros y Analítica usan esta misma función. La prueba `tests/enterprise-intel.cjs` lo verifica:

- compara las cifras mostradas con un cálculo independiente hecho desde `state`, al céntimo;
- recorre los cinco períodos (este mes, mes anterior, trimestre, año e histórico);
- lo hace en PC y en móvil.

## 5 · Analítica avanzada: 8 dimensiones

Cada dimensión funciona con alcance **Grupo** o **Empresa**. El alcance se elige solo según el lugar desde el que se abre, y se puede cambiar.

| Dimensión | Contenido | Fuente |
| --- | --- | --- |
| Financiera | Ingresos, egresos, neto, facturado, costo FIFO y margen frente al período anterior equivalente, más la evolución de 12 meses con la tabla «Ver datos». | Cobros, gastos y ventas |
| Empresarial | Participación y contribución de cada empresa, crecimiento y etapa. Permite bajar a cada empresa. | Base de cada empresa (solo lectura) |
| Comercial | Ventas, ticket promedio, clientes, recompra, cartera vencida, clientes principales y medios de cobro. | Ventas y pagos |
| Mercado | Ventas, margen y participación por nicho y categoría. | Ficha del producto al vender |
| Productos | Productos más facturados, margen negativo y portafolio estratégico. | Detalle de las ventas y arquitectura |
| Experiencia | Propuesta definida, entregas, plazos y devoluciones. | Agenda y devoluciones |
| Predictiva | Proyección de 3 meses con escenarios de ±1 desviación. | Regresión lineal de ingresos y egresos sobre meses **completos y cerrados** |
| Ejecutiva | Hallazgos con «Por qué» y «Posible decisión», cada uno enlazado a su detalle. | Las dimensiones anteriores |

En la dimensión Predictiva:

- Hacen falta al menos 3 meses completos. El primer mes se excluye si empieza a mitad de mes y el mes en curso nunca cuenta.
- Ni los ingresos ni los egresos se proyectan por debajo de cero, y el neto es su diferencia.
- Si no hay historial suficiente, lo dice y no proyecta.

Öken no muestra encuestas de satisfacción, cuotas de mercado externas ni ninguna cifra que no salga de los registros.

## 6 · Pruebas

```bash
node tools/build.cjs
node tests/navigation.cjs        # 29 comprobaciones: PC, móvil de 4 pestañas, submenú, contexto, Caja retirada, Ctrl+K, 10 tamaños
node tests/oken-core.cjs         # 37: flujo financiero real con el formulario de venta, FIFO, devolución, ITBIS, integridad, copias y WCAG en 3 temas
node tests/enterprise-ui.cjs     # 552: 16 tamaños de 320 a 2560 px, rutas, formulario de venta, persistencia, temas y dock
node tests/enterprise-intel.cjs  # 30: coherencia al céntimo, filtros, 8 dimensiones, predictiva, profundización y WCAG en 3 temas
```

## 7 · Capturas

Las capturas están en `docs/ent16/`, a 2×: `pc-*.png` (1440×900, con `pc-inicio.png`) y `movil-*.png` (390×844). Se tomaron en la edición de demostración, con datos ficticios.

## Grupo de demostración (`src/oken-demo.js`)

Solo en `?edicion=demo`. La primera vez que se abre crea 8 empresas ficticias y escribe en la base de cada una ventas, pagos, lotes de compra con asignación FIFO, movimientos de inventario, clientes, proveedores y gastos (nómina quincenal, alquiler, publicidad, comisiones…), con un generador determinista:

| Empresa | Mercado › Nicho | Etapa | Historial |
|---|---|---|---|
| SSS Tactical | Equipamiento táctico › Gorras tácticas | Operativa | 14 meses |
| Móvil Express | Tecnología móvil › Teléfonos móviles | Operativa | 14 meses |
| Carga Plus | Tecnología móvil › Accesorios para móviles | Operativa | 12 meses |
| Ruta Táctica | Equipamiento táctico › Mochilas | Validación | 6 meses (con pérdidas) |
| Café Cumbre | Alimentación › Café de especialidad | Operativa | 14 meses |
| VitalPro | Salud › Suplementos | Operativa | 7 meses |
| Movimiento | Ropa y deporte › Running | Validación | 3 meses |
| Horizonte | Tecnología móvil › Gadgets de viaje | Idea | sin registros |

Los registros cumplen las reglas del motor (totales = líneas, cobros = pagos, estados según saldo, FIFO trazable) y la prueba `tests/enterprise-intel.cjs` verifica la integridad de cada empresa y que Inicio sume el grupo al céntimo. Hay facturas a crédito vencidas para que «Requiere atención» muestre casos reales de la demostración. La edición real nunca se modifica. `OkenDemo.reset()` vuelve a generar el grupo.

La ruta «Validación» se retiró del menú (Desarrollo de negocio queda con Producto y Experiencia).

