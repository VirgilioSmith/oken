# Öken 20 · nuevo diseño visual

Capa revertible en `src/oken-v20.css`, cargada la última por `tools/build.cjs`
(`<style id="oken-v20-css">`). Solo cambia la presentación: no toca datos,
fórmulas, rutas, textos ni comportamiento. Para revertir basta con vaciar ese
archivo y volver a ejecutar `node tools/build.cjs`.

## Qué cambia

| Zona | Cambio |
| --- | --- |
| Inicio · tarjeta principal | Fondo verde profundo plano (`#0e4f35`) con texto blanco. Variaciones en píldora menta (sube) o coral claro (empeora). Barras de ingresos en menta, egresos en blanco translúcido. Separador fino entre Neto y el flujo. |
| Títulos de página | 34 px, peso 720, tracking −0.032em (28 px en móvil). |
| Barra lateral | El elemento activo lleva un indicador vertical del color de acento y su icono en acento. |
| Botones primarios | Sombra con profundidad y ligera elevación al pasar el cursor (sin movimiento si el sistema pide reducirlo). Planos en modo oscuro. |
| Tablas | Encabezados en mayúsculas pequeñas, 11.5 px, color atenuado. En «Tus empresas» los nombres de empresa conservan su estilo normal. |
| Tarjetas | Radio 20 px y anillo de 1 px en lugar de borde; sombra más difusa. |
| Empresa · cifras | Marca corta de acento en la esquina superior del bloque de cifras. |
| Barra superior | Fondo translúcido con desenfoque. |
| Vistas | Entrada suave (opacidad + 6 px) desactivada con `prefers-reduced-motion`. |
| Móvil | En la tarjeta principal las variaciones de Ingresos/Egresos pasan a texto en dos líneas para no desbordar. |

## Reglas respetadas

- Superficies planas (sin degradados), como exige la prueba de diseño Öken 13.
  Una primera versión usaba degradado en la tarjeta principal y los botones;
  la prueba `oken-core` lo detectó y se sustituyó por colores planos.
- El estado activo del menú sigue usando el color de acento elegido por el
  usuario (`navigation`: «color de acento cambia… y se aplica al estado activo»).
- Modo oscuro y negro con sus propios valores de la tarjeta principal.

Capturas: `docs/oken20/inicio-claro.png`, `docs/oken20/inicio-oscuro.png`.

## Öken 20.1 · Estrategia y Ventas y cobros

| Zona | Cambio |
| --- | --- |
| Estrategia · cifras | Seis fichas separadas con número grande; «Estrategia definida» destacada en verde. |
| Organigrama | Nodo Grupo en verde profundo. Nichos en verde suave con filete de acento (antes verde sólido). Especializaciones en blanco con punto de acento. Empresas como tarjetas con avatar verde. Leyenda actualizada. |
| Posición y propuesta | De filas densas a una cuadrícula de tarjetas por empresa: nombre, ruta y etapa arriba, «Editar» a la derecha, y Cliente objetivo / Propuesta de valor / Próxima validación separados. |
| Ventas · pestañas | Control segmentado (Registro / Por cobrar). |
| Ventas · tabla | Estado en píldora con punto (Pagada en verde, Pendiente/Parcial en ámbar, Anulada atenuada). «Ver» y «Cobrar» como botones; «Cobrar» en color de acento. Fila resaltada al pasar el cursor. |
| Ventas · buscador | Campo con fondo propio y ancho máximo de 440 px. |
| Cifras de empresa | Se quitó la marca de acento de la esquina (en la captura parecía una línea suelta). |

Objetivos táctiles: pestañas y acciones a 44 px por debajo de 1024 px (la auditoría
marcó 36 px en la primera versión y se corrigió).

Capturas: `docs/oken20/estrategia-organigrama.png`, `docs/oken20/estrategia-tarjetas.png`, `docs/oken20/ventas-oscuro.png`.

## Öken 20.2 · coherencia entre páginas de empresa

| Zona | Cambio |
| --- | --- |
| Títulos | Finanzas, Inventario, Compras, Proveedores, Clientes, Agenda, Marketing y Ajustes usaban 28 px / 650; ahora todas usan el mismo título de 34 px / 720 que Resumen, Ventas e Informes. |
| Fichas de cifras | Las tres familias de fichas (`.kpi`, `.ok-kpi`, `.eb5-kpi`) comparten anatomía: etiqueta en mayúsculas pequeñas y número de 28 px (22 px en móvil), radio 16 px. |
| Tablas | Encabezados en mayúsculas pequeñas también en Clientes, Compras, Finanzas, Proveedores y Kardex; fila resaltada al pasar el cursor. |
| Marketing | Ocupaba un ancho fijo centrado (≈1061 px) distinto del resto; ahora usa el ancho completo como las demás páginas. La cifra «Contribución después de marketing» ya no se parte en dos líneas. |

Captura: `docs/oken20/paginas-empresa.png`.
