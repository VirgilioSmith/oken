// «Editar pago» de una factura: método que sale en la factura y cuenta donde entró el dinero.
// No aplica al negocio de licor.
window.EditarPago = (() => {
  if (document.body.dataset.businessTemplate === 'liquor') return null;
  const $ = id => document.getElementById(id);
  const venta = id => (state.ventas || []).find(v => v.id === id);
  const fechaCobro = v => Caja.contra(v) ? String(state.resumenEjecutivo?.cobros?.[v.id]?.fecha || '').slice(0, 10)
    : ventaPendiente(v) ? '' : String(v.is_agendada ? fechaEntregaDe(v) : v.fecha).slice(0, 10);
  const metodoDe = c => c && (c.tipo === 'Cuenta bancaria' || c.tipo === 'Billetera digital' || /ahorro|corriente/i.test(c.nombre)) ? 'Transferencia' : 'Efectivo';
  const actual = v => v.metodoFactura || (v.metodoPago && v.metodoPago !== 'Efectivo' ? v.metodoPago : v.caja ? metodoDe(cuentasBal().find(c => c.id === v.caja)) : 'Efectivo');

  // volver: se abrió desde la factura, así que al guardar se regresa a ella para enviarla.
  function abrir(id, volver) {
    const v = venta(id);
    if (!v) return showToast('Esa venta ya no se puede editar.', 'error');
    // Una contraentrega sin cobrar todavía no tiene dinero en ninguna cuenta: se elige al cobrar.
    const porCobrar = Caja.contra(v) && !fechaCobro(v) && !v.caja;
    const metodos = ['Efectivo', 'Transferencia', 'Tarjeta'];
    const hoy = actual(v);
    if (!metodos.includes(hoy)) metodos.unshift(hoy);
    const cuentas = cuentasBal().filter(c => c.moneda !== 'USD');
    abrirModal('Editar pago', '<form id="pago-form" class="space-y-4">'
      + '<p class="text-sm font-bold text-slate-500" data-literal>' + esc(v.cliente || 'Consumidor final') + ' · ' + rd(v.total) + '</p>'
      + '<label class="block text-xs font-bold text-slate-500">Método de pago<select id="pago-metodo" class="input-premium mt-1">' + metodos.map(m => '<option' + (m === hoy ? ' selected' : '') + '>' + esc(m) + '</option>').join('') + '</select></label>'
      + (porCobrar || !cuentas.length
        ? '<p class="text-xs font-bold text-slate-500">' + (porCobrar ? 'La cuenta se elige al confirmar el cobro.' : '') + '</p>'
        : '<label class="block text-xs font-bold text-slate-500">El dinero entró en<select id="pago-cuenta" class="input-premium mt-1">' + (v.caja ? '' : '<option value="">Sin cuenta registrada</option>')
          + cuentas.map(c => '<option value="' + esc(c.id) + '"' + (c.id === v.caja ? ' selected' : '') + '>' + esc(c.nombre) + ' · ' + rd(saldoCuenta(c)) + '</option>').join('') + '</select></label>'
          + '<p id="pago-aviso" class="text-xs font-bold text-amber-700" role="status"></p>')
      + '<button type="submit" class="' + BTN_DARK + ' w-full !py-3">Guardar pago</button></form>', 'max-w-md');
    $('pago-cuenta')?.addEventListener('change', e => {
      const c = cuentas.find(x => x.id === e.target.value), antes = cuentas.find(x => x.id === v.caja);
      if (c) $('pago-metodo').value = metodoDe(c);
      $('pago-aviso').textContent = !c || c.id === v.caja ? '' : antes ? rd(v.total) + ' pasa de ' + antes.nombre + ' a ' + c.nombre + '.' : fechaCobro(v) ? 'Se sumará ' + rd(v.total) + ' a ' + c.nombre + '.' : '';
    });
    $('pago-form').addEventListener('submit', e => { e.preventDefault(); guardar(id, volver); });
  }

  function guardar(id, volver) {
    const v = venta(id);
    if (!v) return;
    const cid = $('pago-cuenta') ? $('pago-cuenta').value : v.caja || '';
    if (cid && cid !== v.caja) {
      const c = cuentasBal().find(x => x.id === cid), fecha = fechaCobro(v);
      if (!c) return showToast('Elige una cuenta válida.', 'error');
      if (fecha && fecha < c.fecha) return showToast('Esa cuenta se abrió después del cobro de esta venta.', 'error');
      if (v.caja && !Caja.puedeAnular(v)) return showToast('La cuenta actual no tiene saldo suficiente para mover este dinero.', 'error');
    }
    const antes = JSON.stringify(state);
    v.metodoFactura = $('pago-metodo').value;
    if (cid) v.caja = cid;
    if (!persistir()) { state = JSON.parse(antes); return; }
    cerrarModal(); renderAll();
    if ($('modal-historial-pos') && !$('modal-historial-pos').classList.contains('hidden')) renderVentas();
    showToast('Pago actualizado.');
    if (volver) FacturasEstacionales.open(id);
  }
  return { abrir };
})();
