# Öken 21 · Reestructuración de escritorio (macro → micro)

Solo web de escritorio (referencia 1280, 1440 y 1920 px; `html{min-width:1024px}`).

## Mapa de navegación

```
Grupo (contexto de grupo; en la barra lateral se ve el grupo y la empresa activa)
├─ Dirección
│  ├─ Visión global ............ ingresos, egresos y resultado neto del grupo
│  └─ Empresas ................. directorio y entrada al detalle de cada empresa
├─ Estrategia
│  ├─ Arquitectura empresarial . organigrama y relaciones (recursos compartidos)
│  ├─ Mercado
│  │  └─ Macronicho › Nicho › Producto (portafolio)  · ruta de navegación en cada nivel
│  ├─ Experiencia .............. recorrido del cliente y comparación por empresa
│  └─ Validación ............... evidencias y resultados por empresa y producto
└─ Análisis
   └─ Analítica avanzada ....... alcance grupo (comparar empresas)

Empresa activa (contexto de empresa; «Grupo» vuelve al nivel macro)
├─ Resumen
├─ Gestión empresarial
│  ├─ Ventas y cobros · Inventario (Existencias | Productos) · Compras
│  ├─ Finanzas · Bancos (nuevo)
│  └─ Clientes · Proveedores · Agenda · Marketing
└─ Análisis
   └─ Analítica avanzada (alcance empresa) › Öken Intelligence · Öken Estratega
Pie: Ajustes › Integridad y respaldos · Apariencia · Demostración
Cabecera: ruta (empresa › sección), buscador global Ctrl/Cmd+K, alertas, Registrar.
```

Cambios de acceso: «Análisis detallado» deja de tener entrada propia (duplicaba Analítica avanzada; la ruta
sigue existiendo y responde a enlaces y búsqueda). Las rutas antiguas `caja`, `metas`, `sinergias`,
`filosofia` y `analitica-grupo` redirigen a su destino actual.
Empresas y Analítica avanzada vuelven a tener entrada en el grupo porque esta reestructuración lo pide
de forma explícita (antes se había retirado la página Empresas).

## Bancos

Distribución: cuatro indicadores (Ingresos, Egresos, Resultado neto, Fondo); «Mis bancos» a la izquierda;
Tarjetas, Cuentas, Préstamos y Certificados en filas compactas en el centro; «Evolución financiera» debajo
(tres series, sin marco); «Beneficios y retorno» y «Consumo por tipo» a la derecha. Filtros: 3, 6 y 12 meses,
año actual e histórico; el banco elegido y el período se aplican a todo.

Datos: `state.bancos`, `state.bancoTransferencias` y el campo opcional `cuentaId` en cobros, gastos y
movimientos de capital (se elige en los formularios existentes). Criterio:
- Ingresos = cobros asignados a cuentas del banco; Egresos = gastos asignados a cuentas o tarjetas.
- Resultado neto = Ingresos − Egresos.
- Traspasos internos y movimientos de capital no son ingresos ni egresos (solo mueven saldos).
- Cobros y gastos sin cuenta se muestran aparte («Sin cuenta asignada») y se pueden asignar.
- Reembolsos de tarjetas y rendimiento de certificados se marcan como «Estimado».

## Retirado

Barra inferior, hoja «Más», preferencias móviles, botón flotante, reglas CSS para anchos < 1024 px
y textos visibles del POS. Se conservan los registros históricos (`cajaSesiones`) y la gestión
financiera de efectivo, ingresos, egresos, saldos y movimientos.

## Roles

Öken no tiene usuarios ni roles: no se pudo validar consulta y edición «según el rol». Se validó la
consulta y edición de registros con el único perfil existente.
