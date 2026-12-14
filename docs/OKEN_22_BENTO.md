# Öken 22 · sistema de diseño oficial (bento)

Reestructuración integral de la interfaz de escritorio (1280, 1440 y 1920 px) con un lenguaje
modular tipo *bento*: cabecera en cápsula, carril de iconos y cuadrícula asimétrica de tarjetas
blancas sobre gris claro. Solo cambia la presentación y la navegación visual: los datos, los
cálculos, las rutas, las integraciones y las reglas de negocio son los mismos.

## Archivos

| Archivo | Cambio |
| --- | --- |
| `src/oken-bento.css` | **Nuevo.** Tokens y componentes oficiales. Última capa de `tools/build.cjs` (`<style id="oken-bento-css">`). |
| `src/oken-nav.js` | Cabecera en cápsula (marca, cápsula de secciones, acciones), carril de iconos agrupado en cápsulas, tooltips y menús flotantes. Se retira «contraer menú» (el carril ya es compacto). |
| `index.html` (Inicio del grupo) | `overview()` genera la cuadrícula bento; nuevo `homeCharts()` (barras y línea del neto). |
| `src/oken-v20.css` | Se retiran las reglas de barra lateral y de tarjeta principal que sustituye Öken 22. |
| `tests/navigation.cjs`, `tests/oken-core.cjs` | Comprobaciones actualizadas al carril de iconos (antes: menú de ancho completo y contraíble). |

## Tokens (`src/oken-bento.css` § 1)

- Espaciado: `--q-pad` 24 px (margen exterior), `--q-gap` 20 px (entre tarjetas; 24 px ≥ 1800 px).
- Geometría: `--q-r` 26 px (tarjeta), `--q-r-md` 20 px, `--q-r-sm` 14 px, `--q-pill`.
- Estructura: `--q-top` 76 px (cabecera), `--q-rail` 64 px (carril). Se compactan por debajo de 860/980 px de alto.
- Color: lienzo `--d-canvas` gris claro, tarjetas `--d-surface` blancas, sin bordes ni sombras (`--d-shadow:none`).
- Acento: siempre `--d-accent` (Apariencia). Intensidades `--q-acc-90/55/45/30/12` y textura `--q-hatch`.
- Tipografía: Segoe UI Variable Display / SF Pro Display; títulos 34 px peso 600, tracking −0.035 em.

## Componentes

- **Cabecera:** cápsula fija; marca a la izquierda; secciones del contexto centradas en una cápsula
  secundaria con píldora activa (Grupo: Dirección · Estrategia · Análisis; Empresa: Resumen · Gestión ·
  Análisis); a la derecha, buscar (Ctrl/⌘ K), alertas, período y Registrar.
- **Carril:** solo iconos, en cápsulas independientes: contexto (grupo o empresa y volver al grupo),
  una por sección y, al pie, configuración (Ajustes, Apariencia, Demostración, guardado local).
  Activo = círculo del color de acento. Tooltips discretos al pasar el cursor o con el foco del teclado.
- **Tarjetas:** blancas, radio 26 px, sin borde ni sombra. Fichas de cifras con etiqueta en tipo oración.
- **Selectores segmentados** (`ent-tabs`, `eb5-segment`, `pilltabs`, `ax-tabs`, `bk-range`, …):
  cápsula gris con la opción activa en el acento.
- **Tablas:** sin bordes, filas alternas sutiles con extremos redondeados, encabezados en tipo oración.
- **Estados:** punto de color + texto (acento = correcto, ámbar = pendiente, rojo = crítico).
- **Gráficos:** barras con extremos redondeados y textura diagonal; mes en curso en acento pleno;
  líneas con área degradada (SVG); series de Bancos en intensidades del acento.

## Inicio del grupo (cuadrícula de tres columnas)

| Izquierda | Centro | Derecha |
| --- | --- | --- |
| Neto (tarjeta en acento), Ingresos, Egresos | Ingresos y egresos · 6 meses | Neto mensual (línea con área) y acciones rápidas |
| Tus empresas (ocupa izquierda + centro) | | Requiere atención |

Las cifras salen de los mismos cálculos de antes (`OkenEnterprise.totals` y `monthly`).
«Neto mensual» muestra ingresos − egresos de cada mes y su acumulado de los 6 meses.

## Capturas

`docs/oken22/`: Inicio a 1280 y 1920 px, modo oscuro, Bancos con acento azul, Ventas y Analítica.

## Revertir

Vaciar `src/oken-bento.css` y ejecutar `node tools/build.cjs` devuelve el aspecto anterior de los
componentes; el carril y la cabecera nuevos dependen además de `src/oken-nav.js`.
