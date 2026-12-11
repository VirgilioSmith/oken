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
