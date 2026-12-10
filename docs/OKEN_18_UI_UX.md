# Öken 18 · Transformación de UI/UX — informe de certificación

Fecha: 10 dic 2026 · Rama de trabajo: `claude/brave-thompson-vtxfsr` · Datos de prueba: edición demo (`?edicion=demo`, 8 empresas).

Este informe recoge solo pruebas **ejecutadas**. Lo no ejecutado se indica como tal.

## 1. Alcance de la auditoría

| Elemento | Cobertura |
| --- | --- |
| Rutas | 24 rutas registradas en `OkenNav` (grupo y empresa) |
| Resoluciones | 320, 375, 390, 430, 768, 1024, 1280, 1440, 1920, 2560 px → 240 combinaciones |
| Accesibilidad (axe-core, WCAG 2.0/2.1/2.2 A y AA) | 24 rutas × 390 y 1440 px × tema claro y oscuro → 96 ejecuciones |
| Ventanas y formularios | 12 formularios × 390 y 1440 px |
| Comprobaciones por combinación | desbordamiento horizontal, errores de consola/página, objetivos táctiles < 40 px (≤1020 px), exactamente un `h1` |

Herramientas: Playwright + Chromium preinstalado, axe-core del proyecto.

## 2. Matriz de calidad (antes → después)

| Criterio | Antes | Después |
| --- | --- | --- |
| Hallazgos totales de la auditoría de rutas | 138 | 5 (aceptados, ver §4) |
| Combinaciones con desbordamiento horizontal | 7 / 240 | 0 / 240 |
| Combinaciones con errores de consola | 0 / 240 | 0 / 240 |
| Combinaciones con objetivos táctiles < 40 px | 120 / 240 | 5 / 240 |
| Combinaciones sin exactamente un `h1` | 30 / 240 | 0 / 240 |
| Ejecuciones axe con violaciones | 12 / 96 (16 reglas) | 0 / 96 |
| Ventanas: botones < 44 px o campos < 16 px en móvil | todas | 0 de las 10 que abren |
| Desplazamiento de diseño al arrancar (CLS, mediana de 3) | 0,498 escritorio · 0,454 móvil | 0 escritorio · 0 móvil |

Suites automatizadas sobre el código final (todas ejecutadas):

| Suite | Resultado |
| --- | --- |
| finance-engine | 25/25 |
| analytics-ui | 21/21 |
| enterprise-intel | 33/33 |
| navigation | 29/29 |
| oken-core | 37/37 |
| enterprise-ui | 536/536 |
| `node tools/build.cjs --check` | correcto |

Las suites incluyen la coherencia financiera (conciliaciones del motor, Ingresos/Egresos/Neto de Inicio frente a los registros). El rediseño **no modifica** reglas de negocio, fórmulas ni registros.

## 3. Rendimiento

**Lighthouse no se ejecutó.** No está instalado en el entorno y su instalación fue denegada por el control de permisos. No se declara ninguna puntuación Lighthouse.

Sustituto medido con Playwright (Performance API, archivo local, mediana de 3 cargas):

| Métrica | Escritorio 1440 | Móvil 390 con CPU ×4 |
| --- | --- | --- |
| First Contentful Paint | ~0,13 s | ~1,09 s |
| Largest Contentful Paint | ~0,25 s | ~1,09 s |
| Cumulative Layout Shift | 0 | 0 |
| Bloqueo (suma de tareas largas > 50 ms) | 0 ms | ~440 ms |
| Abrir Analítica avanzada | ~0,26 s | ~0,98 s |

Tamaño de `index.html`: ~1,01 MB (≈ 275 KB con gzip).

Estas cifras no equivalen a una puntuación Lighthouse: no simulan red y se miden sobre `file://`.

## 4. Cambios realizados

- **Capa final del sistema de diseño** (`src/oken-system.css`, se inyecta la última):
  - títulos de página unificados;
  - anillo de foco visible;
  - ventanas con una sola cabecera y un botón de cierre de 36 px;
  - en móvil, ventanas a pantalla completa con pie fijo y zona segura;
  - objetivos táctiles de 44 px y campos de 16 px en móvil (evita el zoom de iOS);
  - movimiento reducido respetado;
  - contraste corregido en Inicio oscuro, Finanzas, Agenda y Marketing;
  - la clase `.sr-only` pasa a ser global.
- **Botones principales:** volvían a verse blancos en las páginas heredadas por un problema de especificidad (`#quick-register` dentro de `:not()`). Corregido en `src/oken-design.css`.
- **Encabezados:** Finanzas, Productos y Clientes ahora tienen `h1`. En móvil, el `h1` de página queda solo para lectores de pantalla, porque el título ya aparece en la barra superior; se conserva el nombre visible de la empresa en su Resumen.
- **Agenda:** los días ya no tienen un `aria-label` que contradecía el texto visible; el resumen va en texto solo para lectores de pantalla.
- **Analítica avanzada en móvil:** los filtros secundarios se agrupan tras «Más filtros».
- **Arranque sin saltos:** los estilos de `src/` se insertan al final del documento, así que el navegador pintaba la barra lateral heredada a ancho completo y empujaba el contenido 900 px hacia abajo. Se añadió un estilo crítico `#oken-boot-css` en el `<head>`:
  - la barra heredada no ocupa espacio;
  - el armazón no se muestra hasta `on-nav-ready`;
  - si algo falla, se muestra a los 2 s de todos modos.
- **Código muerto eliminado** (verificado inalcanzable): la profundización de Analítica (`drill()`, `ACC_DRILL`, su diálogo, su exportación CSV y su CSS). Ningún botón la invocaba desde que se retiraron los estados financieros.

Capturas antes/después en `docs/oken18/`.

## 5. Pendiente, limitaciones y decisiones

- **Casilla ITBIS (Integridad):** 5 hallazgos aceptados. La casilla mide 24 px, que cumple WCAG 2.2 AA 2.5.8 (mínimo 24×24); su etiqueta completa es un área táctil de 44 px.
- **Lighthouse:** no ejecutado (ver §3).
- **Primer pintado en móvil:** retrasar la visibilidad hasta `on-nav-ready` eliminó el CLS, pero el FCP en móvil lento pasa de ~0,15 s a ~1,09 s. La solución de fondo es simplificar la secuencia de arranque heredada (capas eb5–eb10). No se hizo en esta entrega.
- **Guion de ventanas:** «proveedor» (`formSupplier` no es global) y «entrega» (no abre ventana modal) no se pudieron auditar con el guion. Son límites del guion, no errores de la aplicación.
- **Arquitectura de navegación:** la especificación lista Mercado → Macronicho → Nicho → Producto → Experiencia → Validación como pasos separados. Por petición previa, estos pasos se unificaron en una sola página «Estrategia» y Validación se retiró. Se mantiene así: no se reincorporan módulos eliminados.
- **Rutas heredadas por empresa** («Análisis detallado», «Öken Intelligence», «Öken Estratega»): se conservan. Tienen pruebas propias y retirarlas podría perder funcionalidad sin confirmación.
- **Lectores de pantalla:** solo validación automatizada (axe). No hubo pruebas manuales con VoiceOver ni con TalkBack.
