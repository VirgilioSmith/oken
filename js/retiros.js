// Retiros de propietario: dinero que sale del negocio para uso personal.
// Cada retiro es un movimiento de la cuenta (refTipo 'retiro'), nunca un egreso: baja la liquidez
// y el patrimonio, pero no toca ingresos, ganancia, margen ni rentabilidad. No aplica al licor.
(() => {
  const principal = () => document.body.dataset.businessTemplate !== 'liquor';
  const esUSD = c => c?.moneda === 'USD';
  const usd = v => 'US$ ' + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const saldoUSD = (c, f) => c.fecha > f ? 0 : cents(Number(c.usdInicial || 0) + sumBy((c.movimientos || []).filter(m => m.fecha <= f), m => CTA_ENTRADAS.includes(m.tipo) ? Number(m.usd || 0) : -Number(m.usd || 0)));
  const dia = f => f.split('-').reverse().join('/');
  const nombreMes = m => new Date(m + '-15T12:00').toLocaleDateString('es-DO', { month: 'long', year: 'numeric' }).replace(/^./, x => x.toUpperCase());

  const lista = () => cuentasBal().flatMap(c => (c.movimientos || []).filter(m => m.refTipo === 'retiro').map(m => ({ ...m, cuentaId: c.id, cuenta: c.nombre })))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || String(b.creadoEn).localeCompare(String(a.creadoEn)));
  const retirado = filtro => sumBy(lista().filter(r => r.fecha.startsWith(filtro)), r => r.monto);
  function ganancia(mes) {
    const hoy = hoyISO();
    if (mes > hoy.slice(0, 7)) return 0;
    return cents(dashboardIntervalResult(mes + '-01', [finMesBalance(mes), hoy].sort()[0])?.neto || 0);
  }
  // Sin ganancia no hay porcentaje que calcular.
  function resumen(neto, sale) {
    const pct = neto > 0 ? sale / neto * 100 : null;
    return { neto, sale, queda: cents(neto - sale), pct, retenido: pct === null ? null : 100 - pct };
  }
  const porciento = v => v === null ? '—' : v.toFixed(1) + '%';

  function guardar(e) {
    e.preventDefault();
    const form = e.target;
    if (form.dataset.hecho) return; // un doble toque no registra dos retiros
    const c = cuentasBal().find(x => x.id === $id('ret-cuenta').value);
    const monto = cents($id('ret-monto').value), fecha = $id('ret-fecha').value, obs = $id('ret-obs').value.trim();
    if (!c) return showToast('Elige la cuenta de donde sale el dinero.', 'error');
    if (!(monto > 0) || !fechaBalanceValida(fecha) || fecha < c.fecha) return showToast('Indica un monto mayor que cero y una fecha válida (no anterior a la apertura de la cuenta).', 'error');
    const m = { id: uid('CTA-MOV-'), tipo: 'EGRESO', monto, fecha, concepto: 'Retiro del propietario' + (obs ? ' · ' + obs : ''), refTipo: 'retiro', observacion: obs, creadoEn: new Date().toISOString() };
    if (esUSD(c)) {
      const hay = saldoUSD(c, fecha);
      if (monto > hay) return showToast('No tienes esos dólares en la cuenta a esa fecha.', 'error');
      const libro = monto === hay ? saldoCuenta(c, fecha) : cents(saldoCuenta(c, fecha) * monto / hay);
      Object.assign(m, { monto: libro, usd: monto, tasaCambio: cents(libro / monto) });
    }
    if (!cuentaMovValido(c, [m])) return showToast('La cuenta no tiene saldo suficiente para ese retiro (en esa fecha o después).', 'error');
    const respaldo = JSON.stringify(state);
    (c.movimientos ||= []).push(m);
    if (!persistir()) { state = JSON.parse(respaldo); return; }
    form.dataset.hecho = '1';
    cerrarModal(); updateMonthFilterOptions(); renderAll(); pintar(); showToast('Retiro registrado.'); return true;
  }
  /* Teléfono: misma forma que «Registrar egreso», dentro de su pestaña. */
  const opcionesCuenta = elegida => cuentasBal().map(c => `<option value="${esc(c.id)}" ${c.id === elegida ? 'selected' : ''}>${esc(c.nombre)} · ${esUSD(c) ? usd(saldoUSD(c, hoyISO())) : rd(saldoCuenta(c))}</option>`).join('');
  function movil(b) {
    const cuentas = cuentasBal(), mes = hoyISO().slice(0, 7), l = lista().filter(x => x.fecha.startsWith(mes));
    if (!cuentas.length) return '<p class="mv-vacio">Primero registra una cuenta o tu caja en la PC.</p>';
    if (!cuentas.some(c => c.id === b.cuenta)) b.cuenta = cuentas[0].id;
    return `<form id="ret-form" novalidate><label>Monto (${esUSD(cuentas.find(c => c.id === b.cuenta)) ? 'US$' : 'RD$'})<input id="ret-monto" class="mv-campo mv-monto" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0.00" value="${esc(b.monto)}"></label>
      <label>Sale de<select id="ret-cuenta" class="mv-campo">${opcionesCuenta(b.cuenta)}</select></label>
      <div class="ret-dos"><label>Fecha<input id="ret-fecha" class="mv-campo" type="date" max="${hoyISO()}" value="${esc(b.fecha || hoyISO())}"></label>
      <label>Nota (opcional)<input id="ret-obs" class="mv-campo" maxlength="150" value="${esc(b.obs)}"></label></div>
      <button type="submit" class="mv-ancho">Retirar efectivo</button><p class="ret-nota">No cuenta como egreso: tu ganancia no cambia.</p></form>
      <section class="mv-card ret-mov"><h4>Retirado este mes <b>${rd(retirado(mes))}</b></h4>${l.slice(0, 10).map(x => `<div><span>${dia(x.fecha)} · ${esc(x.cuenta)}${x.observacion ? `<small data-literal>${esc(x.observacion)}</small>` : ''}</span><b>${rd(x.monto)}</b><button type="button" data-cuenta="${esc(x.cuentaId)}" data-anular-retiro="${esc(x.id)}">Anular</button></div>`).join('') || '<p>Todavía no hay retiros.</p>'}</section>`;
  }
  function abrir() {
    const cuentas = cuentasBal();
    if (!cuentas.length) return showToast('Primero registra una cuenta o tu caja en Activos.', 'error');
    abrirModal('Retirar dinero', `<form id="ret-form" class="space-y-4" novalidate>
      <label data-con-usd class="block text-xs font-bold text-slate-500">Cuenta de origen<select id="ret-cuenta" class="input-premium !py-3 mt-1">${opcionesCuenta('')}</select></label>
      <div class="grid sm:grid-cols-2 gap-3"><label class="block text-xs font-bold text-slate-500"><span id="ret-moneda">Monto (RD$)</span><input id="ret-monto" type="number" min="0.01" step="0.01" class="input-premium !py-3 mt-1"></label>
      <label class="block text-xs font-bold text-slate-500">Fecha<input id="ret-fecha" type="date" max="${hoyISO()}" value="${hoyISO()}" class="input-premium !py-3 mt-1"></label></div>
      <label class="block text-xs font-bold text-slate-500">Observación (opcional)<input id="ret-obs" maxlength="150" class="input-premium !py-3 mt-1"></label>
      <p class="text-xs text-slate-500">No cuenta como egreso: tu ganancia no cambia.</p>
      <button type="submit" class="primary-action ret-boton">Registrar retiro</button></form>`);
    const moneda = () => { $id('ret-moneda').textContent = esUSD(cuentas.find(c => c.id === $id('ret-cuenta').value)) ? 'Monto (US$)' : 'Monto (RD$)'; };
    $id('ret-cuenta').onchange = moneda; moneda();
    $id('ret-form').onsubmit = guardar;
  }
  // Para corregir un error: quitar el retiro devuelve el dinero a la cuenta.
  function anular(cuentaId, id) {
    const c = cuentasBal().find(x => x.id === cuentaId), m = c?.movimientos.find(x => x.id === id && x.refTipo === 'retiro');
    if (!m || !confirm('¿Anular este retiro de ' + rd(m.monto) + '? El dinero vuelve a «' + c.nombre + '».')) return;
    const respaldo = JSON.stringify(state);
    c.movimientos = c.movimientos.filter(x => x !== m);
    if (!persistir()) { state = JSON.parse(respaldo); return; }
    renderAll(); pintar(); showToast('Retiro anulado.', 'info');
  }

  function pintar() {
    const panel = $id('retiros-panel');
    if (!panel || !principal() || $id('view-dashboard').dataset.financialView !== 'retiros') return;
    const hoy = hoyISO(), mes = periodo === 'ALL' ? hoy.slice(0, 7) : periodo, anio = mes.slice(0, 4);
    const meses = Array.from({ length: 12 }, (_, i) => anio + '-' + String(i + 1).padStart(2, '0')).filter(m => m <= hoy.slice(0, 7));
    const filas = meses.map(m => ({ m, ...resumen(ganancia(m), retirado(m)) })).filter(f => f.neto || f.sale || f.m === mes);
    const delAnio = resumen(cents(sumBy(filas, f => f.neto)), retirado(anio));
    const delMes = resumen(ganancia(mes), retirado(mes));
    const historial = lista().filter(r => r.fecha.startsWith(anio));
    const porCuenta = [...historial.reduce((t, r) => t.set(r.cuenta, cents((t.get(r.cuenta) || 0) + r.monto)), new Map())];
    const tarjeta = (t, v, d) => `<article><span>${t}</span><strong>${v}</strong><small>${d}</small></article>`;
    const celdas = f => `<td>${rd(f.neto)}</td><td>${rd(f.sale)}</td><td class="${f.queda < 0 ? 'ret-menos' : ''}">${rd(f.queda)}</td><td>${porciento(f.pct)}</td><td>${porciento(f.retenido)}</td>`;
    panel.innerHTML = `<header class="ret-cab"><div><h3>Retiros de propietario</h3><small>${nombreMes(mes)}</small></div><button type="button" class="primary-action ret-boton" id="ret-nuevo">Retirar dinero</button></header>
      <div class="ret-kpis">${tarjeta('Ganancia neta', rd(delMes.neto), 'del mes')}${tarjeta('Dinero retirado', rd(delMes.sale), porciento(delMes.pct) + ' de la ganancia')}${tarjeta('No retirado', rd(delMes.queda), porciento(delMes.retenido) + ' se queda en el negocio')}</div>
      <h4>Reporte ${anio}</h4>
      <div class="ret-tabla"><table><thead><tr><th>Mes</th><th>Ganancia neta</th><th>Retirado</th><th>No retirado</th><th>% retirado</th><th>% retenido</th></tr></thead>
      <tbody>${filas.map(f => `<tr><td>${nombreMes(f.m)}</td>${celdas(f)}</tr>`).join('')}</tbody><tfoot><tr><td>Año ${anio}</td>${celdas(delAnio)}</tr></tfoot></table></div>
      <h4>Historial ${anio}</h4>
      ${porCuenta.length ? `<p class="ret-cuentas">${porCuenta.map(([n, v]) => `<span>${esc(n)} <b>${rd(v)}</b></span>`).join('')}</p>
      <div class="ret-tabla ret-hist"><table><thead><tr><th>Fecha</th><th>Cuenta de origen</th><th>Observación</th><th>Monto</th><th></th></tr></thead>
      <tbody>${historial.map(r => `<tr><td>${dia(r.fecha)}</td><td>${esc(r.cuenta)}</td><td data-literal>${esc(r.observacion || '—')}</td><td>${rd(r.monto)}${r.usd ? `<small>${usd(r.usd)}</small>` : ''}</td><td><button type="button" class="secondary-action" data-cuenta="${esc(r.cuentaId)}" data-anular="${esc(r.id)}">Anular</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="ret-vacio">Todavía no hay retiros este año.</p>'}`;
    $id('ret-nuevo').onclick = abrir;
    panel.querySelectorAll('[data-anular]').forEach(b => b.onclick = () => anular(b.dataset.cuenta, b.dataset.anular));
  }

  function montar() {
    const nav = $id('financial-views'), vista = $id('view-dashboard');
    if (!nav || !vista || !principal() || $id('retiros-panel')) return;
    const tab = document.createElement('button');
    tab.type = 'button'; tab.className = 'secondary-action'; tab.textContent = 'Retiros';
    tab.dataset.financialTab = 'retiros'; tab.setAttribute('aria-pressed', 'false'); tab.setAttribute('aria-controls', 'retiros-panel');
    tab.onclick = () => window.setFinancialView('retiros');
    nav.append(tab);
    const panel = document.createElement('section'); panel.id = 'retiros-panel';
    nav.before(panel);
  }
  const cambiarVista = window.setFinancialView, dibujar = window.renderDashboard;
  window.setFinancialView = view => {
    if (view !== 'retiros') return cambiarVista(view);
    const vista = $id('view-dashboard'); vista.dataset.financialView = view;
    vista.querySelectorAll('[data-financial-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.financialTab === view)));
    pintar();
  };
  window.renderDashboard = (...a) => { dibujar(...a); montar(); pintar(); };
  window.Retiros = { lista, abrir, movil, guardar, anular };
  montar();
})();
