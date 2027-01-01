/* öken · Certificación financiera (negocio principal). Solo lee.
   Rehace las cuentas desde los registros, sin usar las fórmulas de cada pantalla, y las compara con ellas.
   Se carga en la app ya abierta y devuelve window.certificarFinanzas(). */
window.certificarFinanzas = () => {
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const suma = (l, f) => r2(l.reduce((t, x) => t + (Number(f(x)) || 0), 0));
  const dia = x => String(x || '').slice(0, 10);
  const igual = (a, b) => Math.abs(a - b) < 0.011;
  const hoy = hoyISO();
  const res = [];
  const check = (area, nombre, casos, fallos) => res.push({ area, nombre, casos, fallos: fallos.length, ejemplos: fallos.slice(0, 5) });

  const ventas = state.ventas || [], compras = state.compras || [], egresos = state.egresos || [];
  const bal = state.balance || {}, cuentas = bal.cuentas || [], pasivos = bal.pasivos || [], activos = bal.activos || [];
  const hechas = ventas.filter(v => !ventaPendiente(v));
  const fechaVenta = v => dia(v.is_agendada ? fechaEntregaDe(v) : v.fecha);
  const prodsDe = v => suma(v.detalle || [], d => d.cantidad * d.precio);

  /* 1. Cada venta */
  check('Ventas', 'Total = productos + envío', ventas.length,
    ventas.filter(v => (v.detalle || []).length && !igual(v.total, prodsDe(v) + (Number(v.costoEnvio) || 0))).map(v => [v.id, v.total, prodsDe(v), v.costoEnvio]));
  check('Ventas', 'Costo = suma de sus líneas', ventas.length,
    ventas.filter(v => (v.detalle || []).length && !igual(v.costo_fifo, suma(v.detalle, d => d.costo_fifo))).map(v => [v.id, v.costo_fifo]));
  check('Ventas', 'Costo de cada línea = los lotes que usó', hechas.length,
    hechas.flatMap(v => (v.detalle || []).filter(d => (d.asignaciones || []).length && (!igual(d.costo_fifo, suma(d.asignaciones, a => a.cantidad * a.costo)) || suma(d.asignaciones, a => a.cantidad) !== Number(d.cantidad))).map(d => [v.id, d.nombre])));
  check('Ventas', 'Ganancia = productos − costo (y envío − mensajero si se registró)', ventas.length,
    ventas.filter(v => (v.detalle || []).length && v.ganancia != null).filter(v => {
      const base = prodsDe(v) - v.costo_fifo;
      const esperado = v.pagoMensajero != null ? base + (Number(v.costoEnvio) || 0) - v.pagoMensajero : v.envioAdicional > 0 ? base - v.envioAdicional : base;
      return !igual(v.ganancia, esperado);
    }).map(v => [v.id, v.ganancia, prodsDe(v), v.costo_fifo, v.costoEnvio, v.pagoMensajero]));

  /* 2. Inventario */
  const usado = new Map(), sumarUso = (id, n) => usado.set(id, (usado.get(id) || 0) + n);
  /* Sale del lote: lo entregado y, en órdenes antiguas, lo que ya se apartó al agendarlas. */
  const apartadas = ventas.filter(v => ventaPendiente(v) && agendaEstado(v) !== 'Cancelada' && v.inventarioAplicado !== false);
  [...hechas, ...apartadas].forEach(v => (v.detalle || []).forEach(d => (d.asignaciones || []).forEach(a => sumarUso(a.loteId, a.cantidad))));
  (state.ajustesInventario || []).filter(a => a.tipo === 'SALIDA').forEach(a => (a.asignaciones || a.detalle || []).forEach(x => x.loteId && sumarUso(x.loteId, x.cantidad)));
  check('Inventario', 'Ningún lote en negativo ni por encima de lo comprado', compras.length,
    compras.filter(l => l.cantidad_restante < 0 || l.cantidad_restante > l.cantidad).map(l => [l.id, l.cantidad, l.cantidad_restante]));
  check('Inventario', 'Comprado − vendido − ajustes = lo que queda (por lote)', compras.length,
    compras.filter(l => l.cantidad - (usado.get(l.id) || 0) !== l.cantidad_restante).map(l => [l.id, l.productoId, l.cantidad, usado.get(l.id) || 0, l.cantidad_restante]));

  /* 3. Resultado de cada mes */
  const ganActivos = [...ventasActivosResultado(hoy, 1)];
  const esStockPropio = e => e.categoria_gasto === 'Inventario' || (typeof esStock === 'function' && esStock(e));
  const resultado = egresosResultadoEstadisticos().filter(e => !esStockPropio(e) && !['activo_fijo', 'abono_capital'].includes(e.tipoFinanciero));
  const perdidas = perdidasOperacionalesResultado(hoy);
  const meses = [...new Set([...hechas.map(fechaVenta), ...egresos.map(e => dia(e.fecha)), ...compras.map(l => dia(l.fecha))].filter(f => f && f <= hoy).map(f => f.slice(0, 7)))].sort();
  const fin = m => [new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).toISOString().slice(0, 10), hoy].sort()[0];
  const en = (f, m) => dia(f).slice(0, 7) === m && dia(f) <= hoy;
  const filas = [], fInicio = [], fVista = [], fEgr = [], fTipos = [];
  for (const m of meses) {
    const vs = hechas.filter(v => en(fechaVenta(v), m));
    const ingresos = r2(suma(vs, v => v.total) + suma(ganActivos.filter(g => en(g.fecha, m)), g => g.monto));
    const costo = suma(vs, v => v.costo_fifo);
    const gastos = r2(suma(resultado.filter(e => en(e.fecha, m)), e => e.monto) + suma(perdidas.filter(e => en(e.fecha, m)), e => e.monto));
    const neto = r2(ingresos - costo - gastos);
    filas.push({ mes: m, ventas: vs.length, ingresos, costo, gastos, neto });
    const app = dashboardIntervalResult(m + '-01', fin(m));
    if (!app || !igual(app.ing, ingresos) || !igual(app.egr, costo + gastos) || !igual(app.neto, neto)) fInicio.push([m, ingresos, costo + gastos, neto, app]);
    if (window.Ingresos) { const t = Ingresos.suma(Ingresos.filas(), m); if (!igual(t, ingresos)) fVista.push([m, ingresos, t]); }
    const pagado = suma(egresosDistribucionEstadisticos().filter(e => en(e.fecha, m)), e => e.monto), d = datosEgresosPeriodo(m);
    if (!igual(d.total, pagado)) fEgr.push([m, pagado, d.total]);
    if (!igual(suma(d.filas, x => x.m), d.total)) fTipos.push([m, d.total, suma(d.filas, x => x.m)]);
  }
  check('Resultado', 'Ingresos, costos y neto de cada mes = Resumen e Inteligencia financiera', meses.length, fInicio);
  check('Resultado', 'Ingresos de cada mes = pantalla Ingresos', meses.length, fVista);
  check('Resultado', 'Egresos de cada mes = pantalla Egresos', meses.length, fEgr);
  check('Resultado', 'Las categorías de egreso suman el total', meses.length, fTipos);

  /* 4. Dinero */
  const entra = ['INGRESO', 'AJUSTE_IN', 'TRANSF_IN'];
  const saldo = c => r2(Number(c.saldoInicial || 0) + suma((c.movimientos || []).filter(m => m.fecha <= hoy), m => entra.includes(m.tipo) ? m.monto : -m.monto));
  check('Dinero', 'Saldo de cada cuenta = inicial + entradas − salidas, y nunca negativo', cuentas.length,
    cuentas.filter(c => !igual(saldo(c), saldoCuenta(c, hoy)) || saldo(c) < 0).map(c => [c.nombre, saldo(c), saldoCuenta(c, hoy)]));
  const movs = cuentas.flatMap(c => (c.movimientos || []).map(m => ({ ...m, cuenta: c.id })));
  const conCaja = [...egresos.filter(e => e.caja && cuentas.some(c => c.id === e.caja && dia(e.fecha) >= c.fecha) && e.monto > 0).map(e => ['E-' + e.id, e.caja, e.monto, 'egreso']),
    ...hechas.filter(v => v.caja && cuentas.some(c => c.id === v.caja && fechaVenta(v) >= c.fecha) && v.total > 0 && !(window.Caja && Caja.porCobrar(hoy).some(x => x.id === v.id))).map(v => ['V-' + v.id, v.caja, v.total, 'venta'])];
  check('Dinero', 'Cada venta cobrada y cada gasto con cuenta tiene su movimiento por el mismo importe', conCaja.length,
    conCaja.filter(([clave, cta, monto]) => { const m = movs.filter(x => x.id === 'CAJA-' + clave); return m.length !== 1 || m[0].cuenta !== cta || !igual(m[0].monto, monto); }).map(x => [...x, movs.filter(y => y.id === 'CAJA-' + x[0]).map(y => y.monto)]));
  check('Dinero', 'Ningún movimiento de caja sin su venta o gasto', movs.filter(m => /^CAJA-[EV]-/.test(m.id)).length,
    movs.filter(m => /^CAJA-E-/.test(m.id) && !egresos.some(e => 'CAJA-E-' + e.id === m.id) || /^CAJA-V-/.test(m.id) && !ventas.some(v => 'CAJA-V-' + v.id === m.id)).map(m => [m.id, m.monto]));

  /* 5. Deudas y balance */
  const deuda = d => suma((d.movimientos || []).filter(m => m.fecha <= hoy), m => m.tipo === 'PAGO' ? -m.capital : m.capital);
  check('Deudas', 'Saldo de cada deuda = cargos − abonos, y nunca negativo', pasivos.length,
    pasivos.filter(d => !igual(deuda(d), saldoDeuda(d, hoy)) || deuda(d) < 0).map(d => [d.nombre, deuda(d), saldoDeuda(d, hoy)]));
  const T = balanceTotales(hoy);
  const apartado = suma(apartadas.filter(v => dia(v.fecha) <= hoy).flatMap(v => v.detalle || []).filter(d => (d.asignaciones || []).length), d => d.costo_fifo);
  const inventario = r2(suma(compras.filter(l => l.fecha <= hoy), l => l.cantidad_restante * l.costo) + apartado);
  const efectivo = suma(cuentas.filter(c => c.fecha <= hoy), saldo), debo = suma(pasivos.filter(d => d.fecha <= hoy), deuda);
  const otros = suma(activos.filter(a => a.fecha <= hoy), a => valorActivo(a, hoy));
  const cobrar = suma(window.Caja ? Caja.porCobrar(hoy) : [], v => v.total);
  const total = r2(inventario + efectivo + otros + cobrar);
  const partes = [['inventario al costo', inventario, T.inv], ['efectivo y cuentas', efectivo, T.efectivo], ['por cobrar', cobrar, T.porCobrar], ['activos', total, T.activos], ['pasivos', debo, T.pasivos], ['patrimonio', r2(total - debo), T.patrimonio]];
  check('Balance', 'Inventario, efectivo, por cobrar, activos, pasivos y patrimonio', partes.length, partes.filter(([, a, b]) => !igual(a, b)));

  return { hoy, controles: res, meses: filas, balance: { inventario, efectivo, porCobrar: cobrar, otrosActivos: otros, activos: total, pasivos: debo, patrimonio: r2(total - debo) }, conteo: { ventas: ventas.length, compras: compras.length, egresos: egresos.length, cuentas: cuentas.length, deudas: pasivos.length } };
};
