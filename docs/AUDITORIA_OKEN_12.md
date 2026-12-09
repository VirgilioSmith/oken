# Öken 12 — Informe de transformación, auditoría y certificación

Fecha: 6 de diciembre de 2026 · Versión: 12.0.0 · Rama: `claude/brave-thompson-vtxfsr`

Este documento recoge qué se cambió, cómo se verificó y qué queda fuera de alcance. Todo lo marcado como «verificado» tiene una prueba automatizada que lo respalda (ver §8).

## 1. Punto de partida

- Aplicación local de un solo archivo (`index.html`, ~670 KB) con IndexedDB, PWA y una suite de 465 pruebas de interfaz en Chromium que pasaban.
- La versión anterior había cambiado la marca visible a «Oket». Este trabajo la consolida como **Öken**.
- Arquitectura en capas: 24 hojas de estilo y 9 scripts superpuestos, cada uno sobre el anterior (versiones 2.0 → 11.14).
- Brechas funcionales: sin turnos ni arqueo de caja, sin devoluciones parciales, sin maestro de proveedores, sin desglose de impuestos, sin verificación de integridad, sin copias automáticas, inteligencia limitada a analítica descriptiva.
- Dos copias completas y desactualizadas del motor (`oken_Business_Ecosistema_11_0*.html`) escribían en las mismas bases que `index.html`, con riesgo de que código antiguo sobrescribiera datos nuevos.

## 2. Referencias de diseño

Los patrones se tomaron del conocimiento general de las plataformas citadas (no se hizo un estudio web nuevo durante esta sesión) y se adaptaron sin copiar interfaces:

| Patrón | Inspiración | Aplicación en Öken |
|---|---|---|
| Turno de caja con fondo, retiros y arqueo por denominación | Square, Lightspeed, Toast | Caja → Turno de caja |
| Devoluciones por línea ligadas a la venta original | Shopify POS, Lightspeed | Comprobante → Registrar devolución |
| Insights accionables con explicación | Shopify Analytics, Dynamics 365 Copilot | Öken Intelligence |
| Recomendaciones con evidencia y seguimiento | SAP Fiori (situation handling), Oracle Redwood | Öken Estratega |
| Paleta de comandos y atajos | Odoo, ERPNext | Ctrl/⌘+K, Alt+1…8, `?` |
| Distinción explícita del origen del dato | Buenas prácticas de BI | Etiquetas Dato real / Estimación / Hipótesis |

## 3. Cambios implementados

### 3.1 Marca e identidad
- «Oket» sustituido por «Öken» en título, manifiesto, service worker, flujos de publicación, documentación, exportaciones y textos visibles. Verificado: ninguna aparición visible de «Oket» en los archivos publicados.
- Migración automática: si la empresa inicial se llama «Oket» u «Oken», pasa a «Öken». Cualquier otro nombre se respeta.
- Claves técnicas conservadas sin cambios (`elBienERP`, `elBienERP_DEMO_60`, `elbien_pos_draft_v3`, etc.).
- Un solo motor: la edición DEMO se abre con `index.html?edicion=demo` y usa su base separada de siempre. Las copias antiguas pasan a ser redirecciones (se elimina el riesgo de doble motor).

### 3.2 Precisión monetaria e integridad
- Aritmética en céntimos enteros (`OkenCore.C` / `D`) en todas las operaciones nuevas.
- Nueve controles automáticos: identificadores únicos, total = líneas + envío, cobrado = Σ pagos, estado de cobro coherente con el saldo, costo FIFO trazable a lotes, lotes válidos, integridad referencial, importes no negativos y una sola caja abierta.
- Las ventas nuevas guardan la hora exacta, la sesión de caja y el precio de lista (para detectar descuentos excesivos).
- ITBIS opcional, «incluido en el precio»: se guarda el desglose en cada venta sin alterar el total cobrado.

### 3.3 Caja, devoluciones y proveedores
- **Turno de caja**: apertura con fondo y responsable, retiros/ingresos con motivo, cierre con contador por denominación, diferencia calculada y justificación obligatoria si no cuadra. Los cobros se asignan automáticamente a la sesión abierta.
- **Devoluciones parciales**: por línea y unidad, reponen los lotes FIFO originales (primero el último consumido) y registran el reembolso como pago negativo. El total, el costo, el estado y el desglose de impuestos se recalculan. Para ventas antiguas sin pagos se documenta un «cobro histórico reconstruido», marcado como tal.
- **Proveedores**: directorio con gasto, participación, plazo de entrega, condiciones y evolución del costo por producto. La recepción de mercancía sugiere proveedores registrados.

### 3.4 Öken Intelligence
Hallazgos sobre ventanas fijas de 30 y 90 días, cada uno con área, gravedad, naturaleza del dato y evidencia:
rentabilidad por producto, ventas por debajo del costo, variación de márgenes (global y por producto), alzas de costo de compra, tendencia y pendiente semanal, franja horaria y día más fuerte, clientes recurrentes en riesgo, concentración de clientes, recompra, baja rotación y capital inmovilizado, productos agotados con demanda, riesgo de agotamiento según el plazo del proveedor, días atípicos, diferencias de caja, descuentos fuera de política, tasa de anulación, cartera vencida, categorías en crecimiento y proyección de cierre de mes con rango aproximado del 90 %.

Para estimar la demanda de un producto agotado se usa el ritmo del período en que sí tuvo existencias, no el de los días sin stock (que la subestimaría).

### 3.5 Öken Estratega
Convierte los hallazgos en estrategias con los nueve campos pedidos: situación, oportunidad, evidencia, acción, impacto (con su naturaleza), prioridad, momento, alternativas y seguimiento. Incluye reposición preventiva, negociación con proveedores, optimización y corrección de precios, liquidación de inventario lento, retención de clientes, diversificación, horarios comerciales, cobranza, expansión de surtido y control interno.
- **Adoptar** guarda el valor del indicador en ese momento y lo compara con el valor real actual; la revisión se programa a 30 días.
- **Simulador «¿Qué pasaría si…?»**: precio, unidades y costo como supuestos explícitos, con punto de equilibrio. Siempre etiquetado como Hipótesis.
- Las tres prioridades principales aparecen en Visión global.

### 3.6 Arquitectura híbrida y recuperación
- Copia automática diaria en una base IndexedDB separada (se conservan 14 días), con vista previa antes de restaurar y descarga en JSON. La restauración reutiliza el flujo existente, que descarga primero un respaldo de la base actual.
- Botón para solicitar almacenamiento persistente al navegador (protege contra la limpieza automática).
- Avisos de pérdida y recuperación de conexión. Verificado: con el service worker activo, la aplicación abre y guarda sin internet y conserva los datos al recargar.

### 3.7 Experiencia de usuario
- **POS de escritorio**: el área de trabajo pasa de y≈710 px a y≈225 px en 1440×900. Se ocultan en escritorio bloques redundantes (barra de contexto duplicada, guía instructiva y accesos que repetían botones del ticket); los indicadores pasan a una franja compacta y el ticket queda fijo al desplazarse. El chip «Caja lista», que no reflejaba nada, ahora muestra el estado real del turno y permite abrirlo.
- Navegación: nuevo grupo INTELIGENCIA y Proveedores en MERCANCÍA, con iconografía coherente. En la búsqueda: nuevos módulos, «Abrir o cerrar caja» y «Atajos de teclado».
- Atajos Alt+5…8 y panel de ayuda con `?`.
- Móvil: tarjetas en lugar de tablas, botones de al menos 44 px, nada se desborda horizontalmente en 16 tamaños de 320 a 2560 px.
- Tema oscuro y negro: se corrigieron la barra lateral y la barra de contexto (seguían blancas), el logotipo y cifras ilegibles en «Lo que importa». Esto ya fallaba antes de esta versión.
- Etiqueta engañosa corregida: «Efectivo registrado» sumaba también tarjeta y transferencia; ahora dice «Cobros registrados · todos los medios».

### 3.8 Accesibilidad
- Cero infracciones WCAG 2.2 AA (axe-core) en 14 módulos con datos, en 1440×900 y 390×844 y en tema claro. Se corrigieron más de 40 problemas de contraste heredados, los objetivos táctiles del menú (19 px → 26 px) y los nombres accesibles que no incluían el texto visible.

## 4. Arquitectura del código
- `src/oken-core.js` y `src/oken-core.css` contienen el núcleo 12. `tools/build.cjs` los incrusta en `index.html`, que sigue siendo un único archivo que funciona sin conexión, desde `file://` y en GitHub Pages. `--check` falla si `index.html` no coincide con `src/`.
- El núcleo extiende el motor existente mediante envoltorios (`change`, `persist`, `render`, `renderNav`, `viewSale`, `formPurchase`, `go`). No se reescribieron transacciones heredadas.
- Esquema: se añaden `cajaSesiones`, `proveedores`, `estrategias` y `settings.itbis`, y en las ventas los campos opcionales `ts`, `cajaSesionId`, `impuestos`, `devoluciones`, `precioLista`, `total_original` y `cantidad_original`. Todo es aditivo y compatible con respaldos anteriores.

## 5. Pruebas y resultados (Chromium, en este entorno)

| Suite | Alcance | Resultado |
|---|---|---|
| `tests/enterprise-ui.cjs` | 23 rutas × 16 tamaños, temas, POS, redimensionado, menú móvil, persistencia | **529 / 529** |
| `tests/oken-core.cjs` | Ver detalle (ampliada en Öken 13) | **38 / 38** |

Detalle de `oken-core.cjs`:
- **Financieras**: venta de 7 unidades a RD$ 199.99 sobre dos lotes (100.10 y 120.33): total 1,399.93 y costo FIFO 741.16 exactos. Devolución de 3: valor 599.97, costo devuelto 340.76 y reposición en el lote correcto. Esperado en caja: 1000 + 1399.93 − 599.97 − 200 = 1,599.96. Contado 1,599.90: se exige justificación; contado 1,599.96: cuadrada. 3 × 0.10 = 0.30 exacto. ITBIS 18 % sobre 118: base 100 y ITBIS 18.
- **Integridad**: todos los controles en verde tras el flujo completo; una alteración de 1 céntimo se detecta.
- **Recuperación**: se crea la copia diaria y su restauración muestra la vista previa; los datos persisten al recargar.
- **Migración**: una base histórica (empresa «Oket», venta sin hora ni pagos) se abre sin pérdidas, la marca pasa a «Öken» y una devolución sobre esa venta deja la integridad en verde.
- **Inteligencia**: 7 áreas obligatorias presentes, todos los hallazgos con naturaleza y evidencia, filtros por área, nueve campos por estrategia, adopción, seguimiento y simulador, en escritorio y móvil.
- **Sin conexión**: abrir, crear y recargar sin internet con el service worker real.
- **Accesibilidad**: cero infracciones WCAG 2.2 AA en las 23 rutas × 2 tamaños × 3 temas (claro, oscuro y negro).
- **Diseño**: barra de contexto oculta, ruta «sección / página» correcta, ningún bloque con degradado y menú lateral fijo a toda altura en escritorio.
- **Regresión**: atajos de teclado, sin desbordes, sin errores de JavaScript.

## 6. Limitaciones y requisitos no completados (por qué)

1. **Nube, acceso remoto y sincronización multiusuario**: necesitan un servidor, autenticación y un modelo de resolución de conflictos que esta aplicación estática no tiene. No se simularon. Lo preparado: hora y sesión en cada venta, identificadores UUID y copias diarias, que sirven de base para un futuro registro de cambios sincronizable. Decisión pendiente del propietario: proveedor de nube (por ejemplo, Supabase) y modelo de cuentas.
2. **Empleados, roles y permisos**: no se implementaron. Sin servidor, cualquier control en el navegador puede saltarse y daría una falsa sensación de seguridad. El turno de caja registra al responsable como dato operativo, no como control de acceso.
3. **Sucursales**: siguen modeladas como empresas con bases separadas (pestaña Grupo). No se implementó la redistribución de inventario entre ellas porque requiere leer y escribir varias bases a la vez de forma transaccional.
4. **Firefox, WebKit y Edge**: no están instalados en este contenedor. El workflow de CI ya ejecuta ambas suites en los cuatro navegadores al publicar en `main` o abrir un pull request.
5. **Accesibilidad en temas oscuro y negro**: resuelto en Öken 13; la auditoría axe estricta cubre los tres temas.
6. **Consolidación del CSS heredado**: Öken 13 impone un único sistema de diseño (`src/oken-design.css`) por encima de las 24 capas heredadas, que siguen en `index.html`. Eliminarlas físicamente (≈320 KB) es el siguiente paso técnico; no se hizo para no arriesgar comportamientos que dependen de ellas (paneles móviles, etapas del POS, bandeja de menú).
7. **Impuestos**: el desglose de ITBIS es informativo, con precios con impuesto incluido. No genera e-CF/NCF ni sustituye la contabilidad fiscal.
8. **Devoluciones**: ajustan la venta original, por lo que el ingreso se descuenta en el período de esa venta (coherente con el comportamiento de anulación existente). La factura y la fecha de la devolución quedan registradas para auditoría.
9. **Horarios comerciales**: el análisis por hora solo usa ventas registradas desde esta versión o con hora deducible de la bitácora, y lo indica en pantalla.

## 7. Öken 13 — Nuevo diseño (9 de diciembre de 2026)

**Diagnóstico.** Cada pantalla apilaba tres cabeceras (barra superior, barra «WORKSPACE» que repetía los mismos cuatro indicadores en todas las vistas y un titular gigante con punto decorativo), con más de 300 px de cromo antes del contenido. Convivían estilos de diez generaciones (V3 a 12): tarjetas flotantes, degradados verdes, círculos decorativos, tipografías y radios distintos por módulo, y textos con colores fijos que perdían contraste en el tema oscuro.

**Sistema aplicado** (`src/oken-design.css`, incrustado por `tools/build.cjs`):
- **Tokens únicos** de color, tipografía, radio y sombra para claro, oscuro y negro; los tokens heredados (`--oken-*`, `--ok-*`, `--ink`, `--ch-*`…) apuntan a ellos.
- **Armazón**: menú lateral fijo de 240 px, plano y a toda altura, con selección por acento suave; barra superior de 56 px con la ruta «sección / página», buscador, período, alertas y «Registrar».
- **Una sola cabecera por pantalla**: título de 22 px, descripción y acciones a la derecha; se eliminan rótulos repetidos y la barra de contexto duplicada.
- **Superficies planas**: tarjetas blancas con borde fino; los bloques con degradado (resultado del negocio, caja, ecosistema, analítica, compras, inventario) pasan a superficies neutras.
- **Componentes**: botones de 34 px (uno principal por zona), campos de 36 px con foco visible, tablas densas con encabezado fijo en gris, pestañas segmentadas, chips y estados semánticos (positivo, alerta, negativo, información).
- **Móvil**: una cabecera (la barra superior ya muestra la página), POS que empieza en el catálogo, sin duplicar estado de caja ni lector de códigos, y barra inferior plana.
- **Movimiento**: solo transform y opacidad; los colores cambian al instante y se respeta «reducir movimiento».

**Técnica.** Las reglas se emiten con un prefijo de alta especificidad para prevalecer sobre las 24 capas heredadas sin modificar la lógica. Un observador del DOM reaplica nombres accesibles y la ruta cuando las vistas heredadas se dibujan de forma diferida.

**Verificación.** `enterprise-ui.cjs` 529/529 (23 rutas × 16 tamaños), `oken-core.cjs` 38/38, incluida la auditoría axe en tres temas sin infracciones.

## 8. Öken 14 — Identidad visual (9 de diciembre de 2026)

Öken 13 resolvió el desorden, pero el resultado era neutro y sin carácter. Öken 14 añade identidad sobre el mismo sistema:
- **Menú lateral en tinta verde de marca** (`#0d1a14`) con selección en verde menta; la marca y la empresa activa destacan sobre fondo oscuro.
- **Un bloque protagonista por pantalla** en la misma tinta: el «Neto» del inicio, el total de Caja y el resultado del negocio.
- **Lienzo cálido** (`#f3f4f1`), tarjetas con radio de 14 px y relieve suave en lugar de solo bordes.
- **Titulares con jerarquía**: 28 px en escritorio y cifras clave de 24–26 px con interletrado ajustado.
- **Rótulos en minúscula normal**: los textos escritos en mayúsculas en las vistas heredadas se convierten (`sentenceCase` en `src/oken-core.js`) conservando siglas como FIFO, SKU, POS, ITBIS o RD$, y se eliminan prefijos de numeración («01 /»).
- **POS**: tarjetas de producto más limpias con botón de añadir en acento, sin ayudas repetidas en escritorio; en móvil, cabecera en dos filas (título y acciones; búsqueda y período) y catálogo directo.
- El nombre accesible del buscador coincide con su texto visible.

Verificación: `enterprise-ui.cjs` 529/529 y `oken-core.cjs` 38/38, con axe sin infracciones en tres temas y dos tamaños.
