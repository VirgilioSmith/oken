# Öken 15 · Sistema de navegación unificado

> **Nota (Öken 16):** este documento describe la navegación de Öken 15. La arquitectura vigente (Grupo → Empresa, cuatro pestañas móviles y Caja retirada) está en [ENTERPRISE_OKEN_16.md](ENTERPRISE_OKEN_16.md).

Se rediseñó la navegación de Öken para web en PC, web móvil y PWA. Square POS fue la referencia principal. También se tomaron patrones de Shopify POS, Linear, Stripe Dashboard, Apple HIG y Material 3.
Lo que guió cada decisión: **menos navegación, menos fricción, mayor productividad.**

## 1 · Auditoría del sistema anterior

| Hallazgo | Detalle | Decisión |
|---|---|---|
| 8 capas de `renderNav` | base, eb6, eb7, eb8, eb9, eb10, chora y móvil 11.1. Cada capa reescribía el DOM de la anterior | Se sustituyeron por un único módulo, `src/oken-nav.js` |
| 4 docks móviles | eb6, eb7, `ae-dock-item` y móvil 11.1, con etiquetas que no coincidían («POS», «Explorar», «Kardex») | Queda un solo dock con 4 destinos más «Más» |
| «Más» abría la barra lateral entera | Una lista larga con su propio buscador | Ahora es una hoja modal por categorías, en mosaico |
| Duplicados | «Visión global» y «Abrir operación» estaban dos veces en el menú de grupo. Había un botón de perfil «O» igual a Ajustes, hamburguesa y «Más» a la vez, una píldora de fecha sin acción, «Datos» y «Ajustes» como pestañas separadas y «Visuales de analítica» como ruta | Se eliminaron. «Visuales» y «Datos y seguridad» pasan a la búsqueda global (Ctrl/Cmd+K) |
| Nombres distintos para la misma ruta | `navTitle`, eb6, eb7, chora y el dock usaban textos diferentes | `ROUTES` es la única fuente: etiqueta, etiqueta corta, título, icono y palabras clave |
| Rutas huérfanas | `metas`, `sinergias` y `filosofia` ya se redirigían a `chora` | Se mantiene la redirección y no aparecen en el menú |
| CSS muerto | Unas 110 reglas de docks y cajones antiguos | Se eliminaron con un depurador de CSS que conserva los selectores aún vivos de cada regla |

## 2 · Arquitectura (`src/oken-nav.js` y `src/oken-nav.css`)

- **`ROUTES`**: cada pantalla aparece una sola vez, con `label`, `short`, `title`, `icon`, `keys` y `parent`.
- **`CONTEXTS`**: hay dos contextos, *Empresa* y *Grupo*. Cada uno define:
  - `primary`: los 4 destinos directos del dock;
  - `sections`: la jerarquía de la barra lateral y de «Más»;
  - `children`: los submenús contextuales, por ejemplo Mercado → Macronichos / Nichos / Productos.
- **`can(id)`**: el punto de control de permisos. Una ruta solo se muestra si existe su vista. Los permisos y la lógica de negocio no se tocaron.
- **Un solo renderizador** (`render()`) genera la barra lateral, la cabecera, el dock, la hoja «Más», el estado activo, `aria-current` y la búsqueda global. Todo sale de la misma configuración, así que PC y móvil no pueden quedar desincronizados.
- La API heredada se mantiene: `go()`, `renderNav()`, `view`, `commands`, `#local-status`, `#menu-open` y `#today-pill`. Con eso, el resto de módulos funciona sin cambios.

### Acceso directo y acceso secundario

| Contexto | Dock móvil (directo) | En «Más» y en la barra lateral |
|---|---|---|
| Empresa | Inicio · Vender · Caja · Stock | Ventas (Agenda, Clientes) · Productos (Catálogo, Compras, Proveedores) · Negocio (Analítica, Finanzas, Marketing) · Inteligencia (Intelligence, Estratega, Integridad) · Ajustes |
| Grupo | Grupo · Empresas · Mercado · Analítica | Estrategia (Arquitectura, Macronichos, Nichos, Productos, Experiencia, Validación) · Ajustes |

## 3 · Escritorio (≥ 1021 px)

- **Barra lateral compacta**, de 244 px. Se puede contraer a un riel de 64 px con el botón o con la tecla `[`, y el estado se guarda.
- **Selector de espacio de trabajo** con las empresas, «Visión del grupo» y «Gestionar empresas». Se navega con las flechas y se cierra con Escape.
- **Cabecera única**: ruta (sección / página), búsqueda global con Ctrl/Cmd+K, alertas (sin contador cuando están en 0) y «Registrar» como acción principal.
- Ajustes y Apariencia (tema y color de acento) están en el pie de la barra lateral.
- El selector de período se muestra solo en las pantallas que lo usan.

## 4 · Móvil, tablet y PWA (≤ 1020 px)

- **Dock de 5 elementos**: iconos uniformes de 24 px y etiquetas de 11 px. El estado activo es una píldora con el color de acento.
  - Respeta `safe-area-inset-*`.
  - En tablet ocupa todo el ancho y centra los iconos.
  - Se oculta cuando el teclado virtual está abierto.
- **«Más»** es una hoja inferior modal. En tablet se convierte en un diálogo centrado. Contiene:
  - cambio Empresa/Grupo;
  - lista de empresas;
  - «Buscar en Öken»;
  - mosaicos por categoría (sin listas largas);
  - Preferencias.
- La hoja atrapa el foco, se cierra con Escape o con un toque fuera y devuelve el foco a «Más».
- «Más» queda marcado como activo cuando la pantalla actual no está en el dock.
- No hay elementos flotantes extra. El atajo del ticket del POS se oculta mientras «Más» está abierto.

## 5 · Sistema visual

- Tema claro, oscuro, **negro real** (#000) y modo sistema.
- **Color de acento dinámico**: Verde Öken, Azul, Violeta, Coral y Grafito. Cada uno tiene valores calibrados para claro y para oscuro/negro. Se guarda en `oken.ui.accent.v1`.
- Animaciones sutiles de 150 a 200 ms, desactivadas con `prefers-reduced-motion`.

## 6 · Verificación

| Suite | Resultado |
|---|---|
| `tests/enterprise-ui.cjs`: 16 tamaños de 320×568 a 2560×1440, rutas, POS, formularios y persistencia | 577 / 577 |
| `tests/oken-core.cjs`: lógica financiera, integridad y axe WCAG 2.2 AA en 3 temas × 26 rutas | 38 / 38 |
| `tests/navigation.cjs` (nueva) | 26 / 26 |
| axe con los 5 acentos × 3 temas × PC y móvil | 0 infracciones |

`tests/navigation.cjs` comprueba lo siguiente:
- cada ruta es accesible desde la barra lateral y desde el dock o «Más», y coinciden títulos y `aria-current`;
- Ctrl+K;
- el estado contraído persiste;
- `[`;
- el acento persiste;
- el foco atrapado en «Más»;
- objetivos táctiles de 44 px o más;
- rotación y cambio de tamaño;
- 10 tamaños sin desbordes, con una sola navegación visible.

Ejecución:

```
node tools/build.cjs
node tests/navigation.cjs
node tests/enterprise-ui.cjs
node tests/oken-core.cjs
```

Las capturas están en `docs/nav15/`.
