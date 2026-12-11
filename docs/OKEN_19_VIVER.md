# Öken 19 · viver como referencia de diseño

Referencia analizada: `VirgilioSmith/vive_la_vida` (viver 1.1), con su código (`src/vx-tokens.css` y sus capas) y capturas reales de su arnés de pruebas con datos simulados, en 1440 × 900 y 390 × 844, temas Claro y Black.

Öken no copia funcionalidades de viver. Adopta su madurez visual con identidad empresarial propia: el verde corporativo y la estructura de grupo, empresa y analítica.

## 1. Qué hace bien viver (de lo general a lo concreto)

| Nivel | viver | Öken antes |
| --- | --- | --- |
| Lienzo | Fondo tintado; la información vive en tarjetas | Fondo neutro; Inicio, Resumen y Analítica eran listas planas con separadores |
| Superficies | Una sola superficie: radio 18–24 px, sin borde, sombra muy suave | Mezcla de radios de 9–14 px, bordes de 1 px y cajas dentro de cajas |
| Títulos | Grandes y firmes (≈ 30 px, peso 700, tracking negativo) | 28 px, peso 650, con antetítulos y subtítulos explicativos |
| Controles | Píldoras; primario de marca y secundario relleno suave sin trazo | Rectángulos de 8 px con borde |
| Pestañas | Segmentadas: la activa es una píldora del color de marca | Subrayado, caja blanca o segmentos grises según el módulo |
| Texto | Mínimo: cifra, etiqueta y comparación | Leyendas explicativas en KPI, paneles, secciones y pies |
| Móvil | Barra inferior flotante translúcida y periodo en píldora | Barra pegada al borde; periodo como selector a ancho fijo |
| Oscuro | Negro auténtico con superficies oscuras, sin bordes | Gris azulado con bordes visibles |
| Movimiento | Transiciones breves y respuesta al pulsar | Sin respuesta táctil |

## 2. Qué se implementó (`src/oken-refine.css`, inyectado al final)

1. **Tokens:**
   - lienzo `#eef1ef`, superficie blanca;
   - bordes como líneas finas translúcidas;
   - radio de 18 px y sombra suave;
   - tipografía del sistema (SF en Apple, como viver);
   - oscuro `#0a0c0b` y Black `#000`.
2. **Tarjetas:** todas las familias de tarjeta heredadas (panel, kpi, eb5–eb9, ok-*, ch-*, st-*, ax-*) comparten una sola superficie sin borde. Inicio (resumen y empresas), el Resumen de empresa, las tablas de ventas y los filtros de Analítica pasan a tarjetas. Las tablas dentro de una tarjeta pierden su segunda caja.
3. **Tipografía:** títulos de página a 30 px/700 en PC y cifras a 700 con números tabulares.
4. **Controles en píldora:**
   - el primario lleva el color de marca;
   - el secundario lleva un relleno suave sin trazo;
   - los campos van rellenos y sin trazo, con foco de marca.
5. **Pestañas segmentadas unificadas** en Ventas, Analítica (secciones, subsecciones y alcance), Inventario, Agenda y Configuración.
6. **PC:** la barra lateral continúa el lienzo y el elemento activo es una tarjeta blanca con texto de marca. La barra superior es translúcida, con búsqueda y periodo en píldora.
7. **Móvil:**
   - barra inferior flotante translúcida con margen y zona segura;
   - periodo en píldora;
   - títulos de 22 px en la cabecera;
   - Analítica usa píldoras desplazables en lugar del selector «Sección» (se actualizó la prueba móvil correspondiente).
8. **Menos texto:** se retiran antetítulos («Empresa», «Grupo · Corporate Intelligence», «Trazabilidad»), subtítulos de página, leyendas de KPI, textos de ayuda de paneles y de secciones de Analítica, la nota de fórmulas de Inicio, los avisos legales de pie y la introducción del flujo de compras.
9. **Microinteracciones:** respuesta al pulsar (escala 0,97) y transiciones de color de 180 ms. Se respeta `prefers-reduced-motion`.
10. **Orden en Marketing:** el encabezado de página va primero y el resumen de campañas pasa al final.

## 3. Decisiones de diferenciación

- **Barra lateral con etiquetas en PC:** viver usa un riel de iconos porque tiene 4 destinos. Öken tiene más de 15 módulos por empresa, y los iconos solos obligarían a memorizar. El modo riel ya existe en Öken (botón «Contraer menú»).
- **Color:** se mantiene el verde corporativo de Öken; no se usa el violeta de viver.
- **Liquid Glass:** no se adopta el material óptico (desenfoques y reflejos) en las tarjetas. Solo hay translucidez en las barras de navegación. En una herramienta de datos densos se prioriza la legibilidad de tablas.
- **Animación de entrada de página:** se probó y se retiró. Desplazaba los controles por fracciones de píxel durante la medición y, a mitad de la transición, falsea el contraste.

## 4. Verificación

Resultados sobre la versión final (todas las pruebas ejecutadas):

- Auditoría: 24 rutas × 10 anchos (320–2560 px) = 240 combinaciones. Desbordamiento 0, errores de consola 0, `h1` incorrecto 0, axe WCAG 2.2 AA con violaciones 0/96 (claro y oscuro a 390 y 1440). Objetivos < 40 px: 5, la casilla ITBIS ya aceptada en Öken 18 (24 px, cumple 2.5.8; etiqueta de 44 px).
- Ventanas: 20/20 combinaciones auditables sin hallazgos (proveedor y entrega no son auditables con el guion, igual que en Öken 18).

- Suites: finance-engine 25/25, analytics-ui 21/21, enterprise-intel 33/33, navigation 29/29, oken-core 37/37, enterprise-ui 536/536.
- Durante la fase, las pruebas detectaron cuatro regresiones de contraste o de estado, todas corregidas:
  - contador de pestaña activa a 4,06:1;
  - leyenda `.ok-nature` a 4,48:1;
  - `.eb8-action` sin contraste;
  - el elemento activo de la barra lateral perdía el color de acento.
- **WebKit (Safari) no verificado:** el navegador WebKit no está instalado en este entorno. Las reglas de viver exigen validar en Chromium y WebKit; aquí solo se validó Chromium.

## 5. Capturas

- `docs/oken18/viver-oken-movil.png`: viver (Matriz Jobs) · Öken antes · Öken después, a 390 px.
- `docs/oken18/viver-oken-pc.png`: viver (Resumen) · Öken después, a 1440 px.

## 6. Öken 19.1 · pendientes cerrados

- **Segunda pasada de texto:** se midió todo texto visible de 55 caracteres o más en las 24 rutas. Se retiran:
  - la guía «Cómo funciona Öken» y su botón;
  - la nota del catálogo en Estrategia;
  - las notas de Kardex, lotes y valor comercial en Inventario;
  - la aclaración de intervalos en Agenda;
  - las notas de atribución en Marketing;
  - la nota de costo en Análisis detallado;
  - las ayudas del simulador de Estratega.

  Se conserva lo que es dato o protección: rutas de clasificación, descripciones de mercado, hallazgos con su evidencia, avisos de que los datos viven solo en este navegador y la regla fiscal del ITBIS.
- **Interruptor ITBIS:** pasa a interruptor tipo viver de 52 × 44 px. La pista tiene contraste ≥ 3:1 (WCAG 1.4.11) en claro y oscuro y el foco es visible. Desaparece la única excepción táctil que quedaba: la auditoría final da 0 hallazgos en 240 combinaciones (desbordes 0, errores 0, objetivos < 40 px 0, `h1` 0, axe 0/96) y las seis suites pasan.
- **Ventanas «Proveedor» y «Entrega»:** el guion ya las abre por su vía real (botón «Nuevo proveedor»; entrega de una venta existente). 0 hallazgos a 390 y 1440 px, así que las 12 ventanas quedan auditadas.
- **Arranque en móvil:** medido con perfil de CPU (×4). La navegación queda lista a los ~984 ms, antes de `DOMContentLoaded`; el tiempo se va en analizar y compilar el archivo único de ~1 MB (~955 ms de «program»). No hay una espera artificial que eliminar. Bajarlo exige retirar código heredado y reducir el archivo, y queda como trabajo aparte.

## 7. Öken 19.2 · Web PC

- **Ancho útil:** el contenido deja de quedar en una columna estrecha. Se retiran los topes de 1180, 1280 y 1500 px de Inicio, de las páginas de empresa, de Analítica y de Estrategia; la sección llega a 1680 px. A 1920 px se usan los ~1630 px disponibles.
- **Inicio como tablero (≥ 1280 px), como el Resumen de viver:** la tarjeta de resultado y «Requiere atención» quedan lado a lado, a la misma altura, y «Tus empresas» ocupa todo el ancho.
- **Tendencia de 6 meses en Inicio**, como el gráfico «Ingresos y egresos» de viver:
  - usa los mismos datos y la misma regla que el resultado (cobros y gastos registrados), sin cálculos nuevos;
  - verificado: el mes en curso coincide al céntimo con la tarjeta (RD$ 1,597,245.00 / RD$ 507,032.39);
  - barras finas con extremo redondeado, un solo eje, leyenda, valor al pasar el cursor y tabla equivalente para lectores de pantalla.
- **Barra lateral:** se mantienen las etiquetas por defecto. El riel de iconos de viver está a un clic (botón «Contraer menú») y se recuerda.
- **Verificación:**
  - La auditoría completa (240 combinaciones) encontró un único fallo: a 320 px, la tabla accesible de la tendencia desbordaba, porque una `<table>` no respeta el ancho de `.sr-only`. Se corrigió envolviéndola en un contenedor.
  - Tras el arreglo se repitieron todas las rutas a 320 y 390 px: 0 hallazgos y axe 0/48. Las seis suites pasan.

## 8. Öken 19.3 · Estrategia como organigrama

- El «Mapa de mercado» (tarjetas con etiquetas en mayúsculas en cada nivel) pasa a ser un **organigrama**: Grupo › Macronicho › Nicho › Especialización › Empresa.
- Los productos previstos no aparecen en el organigrama, a petición del usuario; siguen en su propio apartado de la página.
- Una leyenda única sustituye las etiquetas repetidas («MACRONICHO», «NICHO», «ESPECIALIZACIONES»). Cada nivel tiene su forma propia:

  | Nivel | Forma |
  | --- | --- |
  | Grupo | píldora oscura |
  | Macronicho | tarjeta |
  | Nicho | bloque de acento |
  | Especialización | píldora con contorno |
  | Empresa | ficha con inicial |

  Para lectores de pantalla, cada nodo anuncia su nivel con texto oculto.
- **PC:** todos los macronichos van en una sola fila bajo el grupo, unidos por líneas como un organigrama. Si no caben (p. ej. a 1280 px con el menú desplegado), el organigrama se desplaza horizontalmente en lugar de partirse en filas sin conexión.
- **Móvil:** los macronichos se apilan unidos por una línea vertical. Dentro de cada uno, el árbol va sangrado con conectores redondeados.
- **Acciones:** se mantienen las mismas.
  - Nicho y especialización abren su edición.
  - La empresa abre la empresa.
  - El macronicho conserva «Editar».
  - Las empresas sin nicho aparecen en una columna «Sin clasificar».
  - No cambia ningún dato ni regla.

## 9. Öken 19.4 · Analítica: se retiran bloques de Rentabilidad y crecimiento

A petición del usuario:
- Se quita la pestaña **«Eficiencia operativa»**: estructura de costos, ciclo operativo y eficiencia por empresa.
- En **Rentabilidad** solo queda la tabla «Rentabilidad por empresa». Se quitan:
  - la matriz de crecimiento y rentabilidad;
  - «Productos con más ingresos» y «Menor margen»;
  - «Clientes por beneficio bruto» y «Centros de costo»;
  - la nota sobre el canal comercial.
- **Código sin uso, eliminado:** `eficiencia()`, `matrix()`, `dTxt` y los estilos `.ax-dl` y `.ax-dot`.
- La lectura «Los gastos operativos crecen más rápido que los ingresos» ahora enlaza a Crecimiento.
- No cambia ninguna fórmula ni dato. El motor financiero sigue calculando las mismas métricas.
- **Verificación:** 6/6 suites en verde y auditoría completa con 0 hallazgos.

## 10. Öken 19.5 · Inicio: «Tus empresas» como tabla por columnas

- A petición del usuario, «Tus empresas» sigue el formato de «De la suma de empresas al consolidado»:
  - una columna por empresa, ordenadas por ingresos;
  - las filas son los conceptos: Estado, Ingresos, Egresos, Neto (en negrita) y Participación;
  - una última columna, «Total del grupo».
- El encabezado de cada empresa (inicial y nombre) abre la empresa; el mercado aparece al pasar el cursor.
- Con muchas empresas la tabla se desplaza en horizontal. La columna «Concepto» queda fija a la izquierda y, en PC, «Total del grupo» queda fija a la derecha.
- El total usa la misma cifra que la tarjeta de resultado: RD$ 1,597,245.00 / RD$ 507,032.39 / RD$ 1,090,212.61 en la demo, igual a la suma de las columnas.
- Sin cambios en datos ni fórmulas.
- **Verificación:** 6/6 suites y auditoría completa con 0 hallazgos. Se actualizó el selector de espera de `enterprise-intel`, porque la lista pasó a ser una tabla.

## 11. Öken 19.6 · Grupo: Inicio, Estrategia e Informes

A petición del usuario, la navegación del grupo queda en tres accesos:
- **Inicio**
- **Estrategia**
- **Informes** (antes «Analítica avanzada»)

Cambios:
- **Página «Empresas»:** se elimina. Su función se reparte entre Inicio y Estrategia:
  - el organigrama y la tabla de Inicio abren cada empresa;
  - el botón «+ Empresa» de Estrategia crea empresas;
  - la sección «Posición y propuesta por empresa» las edita;
  - «Gestionar» en Inicio y «Gestionar empresas» en el selector llevan a esa sección.

  La ruta antigua `empresas` redirige allí. Se borran `companies()`, `companyCard()` y su filtro.
- **Renombre de «Analítica avanzada» a «Informes»:** en la barra lateral, el título, la barra móvil y el submenú. Para no repetir el nombre, la pestaña interna «Informes» pasa a llamarse «Informe y cierres».
- **Móvil:** en el grupo, la barra tiene Inicio, Estrategia e Informes. Dentro de una empresa se añade «Empresa», con sus módulos: ventas, finanzas, inventario, etc.
- Sin cambios en datos ni fórmulas.
- **Verificación:**
  - 6/6 suites en verde y auditoría completa con 0 hallazgos.
  - `enterprise-ui` pasa de 536 a 520 comprobaciones porque deja de visitar la ruta retirada `empresas`.
  - `navigation` comprueba la nueva barra móvil.

## 12. Öken 19.7 · «Tus empresas» más limpia

A petición del usuario:
- **Fila «Estado»:** se quita.
- **Encabezados de empresa:** se quitan los enlaces, las iniciales y la marca «Activa». Cada encabezado muestra solo el nombre, y el mercado aparece al pasar el cursor.
- **Abrir una empresa:** se hace desde el organigrama de Estrategia o desde el selector del grupo.

Para cumplir WCAG, la tabla desplazable recibe `tabindex="0"`, `role="region"` y una etiqueta. Al quitar los enlaces ya no quedaba ningún elemento enfocable para desplazarla con teclado; axe lo detectó y se corrigió.

**Verificación:** 6/6 suites y auditoría completa con 0 hallazgos.

## 13. Öken 19.8 · Pulido general

- **Inicio · Requiere atención:** cada alerta se muestra en tres niveles (empresa, cifra destacada y motivo corto, p. ej. «Vencido +30 días · 38 facturas»), con una acción discreta.
- **Inicio · Tus empresas:** la moneda se indica una sola vez («Cifras en RD$»), en lugar de repetir «RD$» en cada celda; la barra de participación es más corta. A 1440 px caben las 8 empresas y el total, sin desplazamiento.
- **Informes:**
  - **Filtros:** van en una sola fila en PC; la moneda se muestra como «RD$ (funcional)».
  - **Período:** el selector «Este mes» de la barra superior se oculta aquí, porque Informes tiene su propio período y mostrar los dos confundía.
  - **Tabla de consolidado:** muestra la moneda en el encabezado («Concepto (RD$)») y solo cifras en las celdas. Las 8 empresas caben a 1440 px. La moneda se toma del formato activo, así que funciona también con USD.
- **Resumen de empresa:**
  - el botón «Analítica» pasa a «Informes»;
  - en móvil, las filas de «Operación» ya no se solapan (antes «Inventario» chocaba con su descripción).
- **Barra móvil:** se adapta al número de accesos (3 en el grupo, 4 en una empresa) y queda centrada.
- **Verificación:**
  - 6/6 suites en verde y auditoría completa con 0 hallazgos.
  - En `enterprise-intel`, la comprobación de Ventas ahora abre Ventas antes de elegir el período, porque el selector ya no se muestra en Informes.

## 14. Öken 19.9 · Inventario y Ventas

- **Inventario · Detalle de inventario:** pasa de 10 a 7 columnas. Se quitan:
  - «Costo prom.» y «PVP unit.» como columnas: pasan a ser un dato secundario («c/u») bajo «Valor FIFO» y «Venta potencial»;
  - el nicho repetido bajo la categoría;
  - el botón «Detalle ↗», porque el nombre del producto ya abre el mismo detalle.

  Las cifras ya no se parten en dos líneas («RD$» arriba y el número abajo).
- **Inventario en móvil:** las tarjetas tenían una altura fija de 42 px por campo y el dato secundario se montaba sobre la etiqueta siguiente; ahora cada campo crece con su contenido.
- **Ventas · Registro:** muestra 50 ventas y un botón «Mostrar 50 más», con el contador «50 de 126 ventas». Antes dibujaba hasta 200 filas: la página medía ~5 900 px a 1440 y ahora ~2 800. La búsqueda y el cambio de pestaña vuelven a 50.
- **Ventas · acciones:** «Ver» y «Cobrar» quedan separados; antes se leían como «Ver Cobrar».
- Sin cambios en datos ni cálculos.
- **Verificación:** 6/6 suites y auditoría completa con 0 hallazgos.
