# Öken 17 · Advanced Corporate Intelligence

La **Visión global** (Inicio) dice cómo estás. **Empresas** es donde construyes los negocios. **Analítica avanzada** es donde decides el futuro del grupo. Este documento describe la nueva Analítica avanzada, el motor financiero en que se apoya, las fórmulas, las pruebas y los límites reales.

## 1 · Diagnóstico de partida (Öken 16)

La Analítica anterior tenía 8 «dimensiones» (Financiera, Empresarial, Comercial, Mercado, Productos, Experiencia, Predictiva y Ejecutiva). Tenía estos problemas:

| Problema | Consecuencia |
| --- | --- |
| Cada dimensión calculaba sus cifras por su cuenta, sobre cobros y gastos pagados. | No existían estado de resultados, balance, flujo de efectivo ni patrimonio. |
| La única base era la caja, sin devengo. | Ventas a crédito, inventario, cuentas por pagar y depreciación no aparecían. |
| No había consolidación. | Las ventas entre empresas del grupo se contaban dos veces. |
| No había capital, deuda ni activos fijos. | ROE, ROIC, deuda/patrimonio y flujo de caja libre eran imposibles de calcular. |
| No existían cierres de período. | Los resultados históricos podían cambiar sin rastro. |

## 2 · Arquitectura

```
Registros operativos de cada empresa (IndexedDB, sin cambios de esquema destructivos)
 ventas · pagos · devoluciones · lotes FIFO · ajustes · gastos · proveedores
 + finanzasCorp (nuevo): aportes, distribuciones, préstamos, amortizaciones, intereses, activos, impuestos
 + cierres (nuevo): cierres de período con huella e historial de reaperturas
        │
        ▼
src/oken-finance.js · OkenFinance — motor único, puro (sin DOM), probado en Node
 1. companyLedger  → libro de partida doble por empresa (céntimos enteros)
 2. consolidate    → unión + asiento espejo intragrupo + eliminaciones + participaciones no controladoras
 3. statements     → resultados, balance, flujo directo e indirecto, patrimonio y 7 conciliaciones
 4. periodRange / comparableRange → períodos y comparables con el mismo corte
 5. metrics, growth, cagr, hhi, pareto, npv, irr, regression → indicadores
 6. DICTIONARY / METHOD → diccionario de métricas y bases de preparación
        │
        ▼
src/oken-analytics.js · OkenAnalytics — solo presenta: filtra, ordena, dibuja y explica
src/oken-analytics.css — diseño editorial, claro/oscuro/negro, escritorio y móvil
```

- `src/oken-enterprise.js` conserva el alcance (Grupo / Empresa) y la lectura de cada empresa (`groupRows`). Su función `renderIntel` delega en `OkenAnalytics.render`.
- `tools/build.cjs` inserta ambos módulos en `index.html`, que sigue siendo un único archivo que funciona sin conexión.

## 3 · Secciones (4)

| Sección | Subsecciones | Contenido |
| --- | --- | --- |
| Consolidación | — | Suma → eliminaciones → consolidado |
| Rentabilidad y crecimiento | Rentabilidad · Crecimiento · Eficiencia operativa | Márgenes, crecimiento, eficiencia |
| Mercado y posicionamiento | — | Desempeño por mercado › macronicho › nicho › empresa |
| Informes | Informe corporativo · Movimientos de capital · Cierres de período · Notas y metodología | Informe, aportes/préstamos/distribuciones, cierres, conciliaciones |

**Filtros universales**, compartidos por todas las secciones:

- alcance (Grupo o Empresa);
- combinación de empresas;
- mercado y nicho;
- período: mes, trimestre, semestre, año, YTD, TTM, histórico o personalizado;
- comparación con el período anterior o con el mismo período del año anterior, con el mismo corte;
- moneda.

**Cambio posterior (a petición del usuario).** Se retiraron de la interfaz las secciones Panorama, Estados financieros, Efectivo y capital, Riesgos y escenarios e Inteligencia, la subsección Inteligencia comercial y la tabla «Operaciones intragrupo» de Consolidación. El registro de aportes, préstamos y distribuciones pasó a Informes › Movimientos de capital. También se retiraron los editores de vínculos intragrupo y de participación: los valores guardados (`registry.intercompany`, `company.participacion` y `cliente.grupoEmpresaId`) se conservan y el motor los sigue aplicando. El motor sigue calculando los cuatro estados y las eliminaciones: el consolidado ya las descuenta, las 7 conciliaciones siguen visibles en Informes › Notas y metodología, y el informe corporativo conserva el estado de resultados y el balance.

## 4 · Fórmulas certificadas

Todas se calculan en céntimos enteros. Los márgenes y ratios del grupo son cocientes de sumas consolidadas, nunca promedios de porcentajes. Las definiciones completas, con fuente, granularidad, nulos y versión, están en **Informes › Notas y metodología** (`OkenFinance.DICTIONARY`, 23 métricas).

### Estado de resultados

| Línea | Fórmula |
| --- | --- |
| Ingresos netos | Ingresos brutos + envíos − descuentos − devoluciones − ITBIS incluido − ingresos intragrupo |
| Beneficio bruto | Ingresos netos − costo FIFO − mermas |
| EBITDA | Beneficio bruto − I+D − ventas y marketing − generales y administrativos |
| EBIT | EBITDA − D&A |
| Beneficio neto | EBIT ± resultado financiero y otros − impuesto sobre la renta |

### Balance y flujo de efectivo

- **Balance.** Activos = Pasivos + Patrimonio. La deuda corriente es la que vence en 365 días o menos.
- **Flujo directo.** Movimientos de efectivo agrupados por naturaleza.
- **Flujo indirecto.** Beneficio + D&A ± variación del capital de trabajo ± partidas no monetarias.
- **Flujo de caja libre.** Flujo operativo − CAPEX.

### Indicadores

| Indicador | Fórmula |
| --- | --- |
| ROA | Beneficio neto / activos promedio |
| ROE | Beneficio neto / patrimonio promedio |
| ROIC | NOPAT / capital invertido promedio, con NOPAT = EBIT × (1 − tasa efectiva) y capital invertido = deuda + patrimonio − efectivo |
| Punto de equilibrio | Costos fijos / margen de contribución, con costos fijos = gastos operativos + D&A |
| Ciclo de conversión de efectivo | DSO + DIO − DPO, con saldos promedio |
| Crecimiento | (Actual − anterior) / \|anterior\|. No se calcula con base nula, cero o negativa, y lo dice |
| CAGR | (final / inicial)^(1/años) − 1, solo con años completos |
| HHI | Σ (participación %)² |
| VAN y TIR | Flujos fechados de los socios (aportes −, distribuciones +). El patrimonio contable se usa como valor terminal; es un supuesto y se declara |

### Conciliaciones automáticas (7)

Se muestran en Resultados y en Notas, y deben dar RD$ 0,00:

1. Activos = Pasivos + Patrimonio.
2. Efectivo final del flujo = efectivo del balance.
3. Efectivo inicial del flujo = balance de apertura.
4. Flujo directo = flujo indirecto.
5. Patrimonio final del estado de cambios = patrimonio del balance.
6. EBITDA − D&A = EBIT.
7. Beneficio neto = antes de impuestos − impuestos.

## 5 · Datos y migraciones

Todas las migraciones son aditivas y reversibles: no se borra ni se reescribe ningún registro existente.

| Campo | Dónde | Qué guarda |
| --- | --- | --- |
| `state.finanzasCorp[]` | cada empresa | `{id, fecha, tipo, monto, concepto, moneda, vidaUtilMeses?, clase?, prestamoId?, vencimiento?, registradoEn}` |
| `state.cierres[]` | cada empresa | `{id, hasta, cerradoEn, usuario, huella, version, cifras, reabierto?, reabiertoEn?, motivoReapertura?}` |
| `company.participacion` | registro del grupo | porcentaje del grupo en la empresa (por defecto 100) |
| `registry.intercompany[]` | registro del grupo | vínculos manuales cliente → empresa; además se leen los `cliente.grupoEmpresaId` |

Sin estos campos, Öken funciona igual que antes: el capital inicial sale de `settings.balanceInicial` y del inventario dado de alta.

### Cierres de período

- Al cerrar, se guarda la huella del libro hasta esa fecha.
- Cualquier operación (`change`) que altere asientos con fecha cerrada se revierte, con un mensaje que explica cómo registrar la corrección.
- Reabrir exige un motivo, que queda en el historial junto con las cifras que se presentaban al cerrar.
- Nada se borra.

## 6 · Pruebas

| Suite | Qué certifica |
| --- | --- |
| `tests/finance-engine.cjs` (Node) | Partida doble; resultados, balance y flujo de una empresa calculados a mano; devoluciones con ITBIS; consolidación con eliminación de beneficio no realizado; participaciones no controladoras; períodos y comparables; crecimiento con bases nulas o negativas; CAGR, HHI, Pareto, VAN y TIR; exclusión de monedas; reproducción de los subtotales, márgenes, flujo de caja libre, conciliación de efectivo y balances publicados por Apple (FY26) y Alphabet (2025) |
| `tests/analytics-ui.cjs` (Playwright) | Grupo demo de 8 empresas: 7 conciliaciones en 0 por empresa, grupo y comparable en todos los períodos; ingresos frente a un cálculo independiente; consolidación visible; participaciones no controladoras; filtros; comparación interanual; aporte de capital al céntimo; validación; cierre que bloquea y reapertura con motivo; exportación JSON/CSV; 9 informes con 12 apartados; Inteligencia con evidencia; WCAG 2.2 AA en claro y oscuro; móvil sin desbordes y con objetivos táctiles |
| `tests/enterprise-intel.cjs` | Coherencia de Inicio, Resumen y Ventas. La Analítica (devengo) concilia con Inicio (caja): cobros + reembolsos del flujo = ingresos cobrados. Las 9 secciones en grupo y empresa; profundización = línea; proyecciones; accesibilidad |
| `tests/oken-core.cjs`, `tests/navigation.cjs`, `tests/enterprise-ui.cjs` | Regresión del núcleo, la navegación y la interfaz |

## 7 · Límites conocidos (no ocultos)

- **Moneda.** Solo RD$. Los registros en otra moneda se excluyen y se informan; no hay conversión ni tipos de cambio históricos.
- **Canal comercial.** No se registra, así que no hay rentabilidad por canal.
- **Tamaño de mercado.** Öken no lo conoce. No hay penetración, cuota ni potencial.
- **CAC y LTV.** Son estimaciones (todo el gasto de ventas y marketing se atribuye a la captación; LTV observado) y se marcan «est.».
- **Ventas intragrupo con ITBIS o envío.** Solo se eliminan los bienes, y se informa como incidencia. El asiento espejo supone que el comprador conserva la mercancía hasta venderla.
- **Gastos corporativos compartidos.** No se reparten automáticamente.
- **Impuestos.** Se registra lo pagado como gasto. No hay impuesto diferido ni cálculo fiscal.
- **Proyecciones.** Tendencia lineal de los meses completos (mínimo 6) con bandas de ±1 desviación estándar. No son predicciones garantizadas.
- **Seguridad.** Öken es una aplicación sin servidor: los datos viven en el dispositivo (IndexedDB). No hay control de acceso por fila ni usuarios múltiples. El «usuario» de un cierre es el propietario del dispositivo.
- **Estados no auditados.** Los informes son internos y no certifican cumplimiento NIIF ni fiscal.
