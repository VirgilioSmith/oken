// Rediseño de Resumen, Inventario, Registrar egreso, Clientes, Proveedores (PC, negocio principal).
// Solo reordena y añade lecturas; los botones y cálculos de siempre siguen iguales.
(() => {
  if (document.documentElement.classList.contains('movil') || document.body.dataset.businessTemplate === 'liquor') return;
  const $ = id => document.getElementById(id);
  document.documentElement.classList.add('rd');
  const crear = (clase, html, etiqueta = 'div') => { const e = document.createElement(etiqueta); e.className = clase; e.innerHTML = html; return e; };
  // Repinta cuando la app cambia una zona, sin reaccionar a lo que añade este archivo.
  const vigilar = (nodo, hacer) => {
    if (!nodo) return;
    let pendiente = false;
    const o = new MutationObserver(() => { if (pendiente) return; pendiente = true; requestAnimationFrame(() => { pendiente = false; o.disconnect(); try { hacer(); } catch (e) { console.warn('Rediseño', e); } escuchar(); }); });
    const escuchar = () => o.observe(nodo, { childList: true, subtree: true, characterData: true });
    try { hacer(); } catch (e) { console.warn('Rediseño', e); }
    escuchar();
  };
  const hace = fecha => {
    const d = Math.round((new Date(hoyISO() + 'T12:00') - new Date(fecha + 'T12:00')) / 864e5);
    return d <= 0 ? 'Hoy' : d === 1 ? 'Ayer' : d < 30 ? 'Hace ' + d + ' días' : d < 60 ? 'Hace 1 mes' : 'Hace ' + Math.floor(d / 30) + ' meses';
  };
  const numero = t => Number(String(t || '').replace(/[^\d.-]/g, '')) || 0;

  /* ── Resumen: acciones del día al final y lo que requiere atención primero ── */
  const resumen = $('resumen-root');
  vigilar(resumen, () => {
    if (!resumen.querySelector('.rs-metrics') || resumen.querySelector('.rd-acciones')) return;
    const b = crear('rd-acciones', '<button type="button" data-a="venta" class="principal">Nueva venta</button><button type="button" data-a="egreso">Registrar egreso</button><button type="button" data-a="compra">Comprar inventario</button><button type="button" data-a="cierre">Cierre del día</button>');
    b.onclick = e => {
      const a = e.target.dataset.a;
      if (a === 'venta') { navigate('ventas'); setTimeout(() => $('vent-producto-buscar')?.focus(), 80); }
      else if (a === 'egreso' || a === 'compra') { navigate('finanzas'); setGastoType(a === 'compra' ? 'INVENTARIO' : 'OPERATIVO'); setTimeout(() => $(a === 'compra' ? 'compra-buscar' : 'egre-monto')?.focus(), 80); }
      else if (a === 'cierre') window.CierreDia?.abrir();
    };
    resumen.append(b);
  });

  /* ── Clientes y proveedores: fila que abre la ficha, peso de cada uno y hace cuánto ── */
  function directorio(caja, columnaMonto, columnaFecha) {
    vigilar($(caja), () => {
      const tabla = $(caja)?.querySelector('table');
      if (!tabla) return;
      const titulos = [...tabla.querySelectorAll('thead th')].map(t => t.textContent.trim().toLowerCase());
      const iM = titulos.findIndex(t => columnaMonto.test(t)), iF = titulos.findIndex(t => columnaFecha.test(t));
      const filas = [...tabla.querySelectorAll('tbody tr')];
      const mayor = Math.max(0, ...filas.map(f => numero(f.cells[iM]?.firstChild?.textContent)));
      for (const f of filas) {
        if (f.dataset.rd || f.cells.length < 3) continue;
        f.dataset.rd = '1'; f.classList.add('rd-fila');
        const m = f.cells[iM], v = numero(m?.firstChild?.textContent);
        if (m && mayor) m.appendChild(crear('rd-barra', '<i style="width:' + Math.round(v / mayor * 100) + '%"></i>', 'span'));
        const c = f.cells[iF], x = c?.textContent.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
        if (x) { const iso = x[3] + '-' + x[2] + '-' + x[1], dias = (new Date(hoyISO()) - new Date(iso)) / 864e5; c.appendChild(crear('rd-hace' + (dias > 30 ? ' lejos' : ''), hace(iso), 'small')); }
      }
    });
    $(caja)?.addEventListener('click', e => {
      if (e.target.closest('button,a,input,select,label,thead')) return;
      const f = e.target.closest('tr.rd-fila');
      [...(f?.querySelectorAll('button') || [])].find(b => /ficha/i.test(b.textContent))?.click();
    });
  }
  directorio('crm-grid', /total comprado/, /última compra/);
  directorio('prov-grid', /pagado|gastado/, /último movimiento/);

  /* ── Inventario: estado del stock de un vistazo y margen de cada producto ── */
  const cuerpo = $('inventario-body');
  if (cuerpo) {
    const tarjeta = cuerpo.closest('table').parentElement;
    const chips = crear('rd-estados', '');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', 'Filtrar por estado del stock');
    tarjeta.prepend(chips); // dentro: el selector Listado/Jerarquía usa el bloque anterior a la tabla
    const ESTADOS = [['', 'Todos', () => true], ['low', 'Por reponer', (a, f, p) => a <= stockMinimo(p)], ['empty', 'Agotados', a => a <= 0], ['restricted', 'No vendibles', (a, f) => f > a]];
    chips.onclick = e => {
      const b = e.target.closest('button'), sel = $('inv-stock-status');
      if (!b || !sel) return;
      sel.value = sel.value === b.dataset.e ? '' : b.dataset.e;
      renderInventario();
    };
    vigilar(cuerpo, () => {
      // Los contadores respetan la categoría y la búsqueda, igual que la tabla.
      const textos = invNorm($('inv-search')?.value.trim() || '').split(/\s+/).filter(Boolean), dueno = window.Variantes?.vistaPC();
      const base = state.catalogo.filter(p => Comercial.prefix(Comercial.full(p), invPath) && textos.every(t => [p.nombre, p.id, p.referencia, p.sku, ruta(p)].some(v => invNorm(v).includes(t))))
        .map(p => [stockDisponible(p.id, hoyISO()), stockDe(p.id), p]);
      const actual = $('inv-stock-status')?.value || '';
      chips.hidden = !!dueno || !!document.querySelector('#jn-inv-tools [data-mode="group"][aria-pressed="true"]');
      chips.innerHTML = ESTADOS.map(([v, t, si]) => { const n = base.filter(x => si(...x)).length;
        return `<button type="button" data-e="${v}" aria-pressed="${actual === v}" class="${v && n ? 'alerta' : ''}">${t}<b>${n}</b></button>`; }).join('');
      for (const fila of cuerpo.rows) {
        if (fila.classList.contains('var-grupo') || fila.cells.length < 6 || fila.dataset.rd) continue;
        const id = /abrirKardex\('([^']+)'/.exec(fila.querySelector('[onclick*="abrirKardex"]')?.getAttribute('onclick') || '')?.[1];
        const p = id && state.catalogo.find(x => x.id === id);
        if (!p) continue;
        fila.dataset.rd = 1;
        const [prod, , stock, , precio] = fila.cells;
        const nombre = prod.querySelector('p');
        if (nombre && !fila.classList.contains('var-color')) nombre.insertAdjacentHTML('afterbegin', `<span class="rd-inicial" aria-hidden="true">${esc(p.nombre.trim().charAt(0).toUpperCase())}</span>`);
        if (dueno) continue;
        const libre = stockDisponible(p.id, hoyISO()), min = stockMinimo(p);
        const [clase, estado] = libre <= 0 ? ['mal', 'Agotado'] : libre <= min ? ['poco', 'Reponer'] : ['bien', 'Bien'];
        // El mínimo, la barra y el estado van en una sola línea.
        const nota = stock.children[1];
        if (nota) nota.remove();
        stock.insertAdjacentHTML('beforeend', `<span class="rd-stock ${clase}"><small>Mín. ${min}</small><i><em style="width:${Math.min(100, Math.round(100 * Math.max(0, libre) / Math.max(1, min * 3)))}%"></em></i>${estado}</span>`);
        const costo = costoPromedio(p.id), venta = Number(p.precio) || 0;
        if (costo > 0 && venta > 0) precio.insertAdjacentHTML('beforeend', `<small class="rd-margen ${venta < costo ? 'mal' : ''}">Margen ${Math.round(100 * (venta - costo) / venta)}%</small>`);
      }
    });
  }

  /* ── Inventario, Activos y Pasivos: el clic en la fila abre su detalle ── */
  for (const v of ['view-inventario', 'view-activos', 'view-pasivos']) $(v)?.addEventListener('click', e => {
    if (e.target.closest('button,a,input,select,label,thead,summary')) return;
    [...(e.target.closest('tbody tr')?.querySelectorAll('button') || [])].find(b => /^\s*(kardex|ver detalle)/i.test(b.textContent))?.click();
  });

  /* ── Registrar egreso: formulario a la izquierda, total y cuenta a la derecha ── */
  const form = $('form-egreso');
  if (form && $('btn-submit-egreso')) {
    const lado = crear('rd-lado', '<h4>Total a pagar</h4><strong id="rd-total"></strong><div id="rd-cuenta"></div><p id="rd-queda"></p><div id="rd-boton"></div><div id="rd-ultimos"></div>', 'aside');
    form.appendChild(lado);
    const cuenta = $('egre-cuenta')?.closest('.caja-campo');
    if (cuenta) $('rd-cuenta').appendChild(cuenta);
    $('rd-boton').appendChild($('btn-submit-egreso'));
    const pintar = () => {
      if (!$('view-finanzas').classList.contains('active')) return;
      const campo = $('egre-cuenta')?.closest('.caja-campo');
      if (campo && campo.parentElement !== $('rd-cuenta')) $('rd-cuenta').appendChild(campo);
      const compra = $('egre-tipo-registro').value === 'INVENTARIO';
      const total = compra ? totalCompras() : Number($('egre-monto').value) || 0;
      $('rd-total').textContent = rd(total);
      const id = $('egre-cuenta')?.value, c = id && cuentasBal().find(x => x.id === id), credito = compra && $('compra-credito')?.checked;
      const queda = c ? saldoCuenta(c) - total : 0;
      $('rd-queda').className = c && queda < 0 ? 'mal' : '';
      $('rd-queda').textContent = credito ? 'A crédito: quedará por pagar en Pasivos.' : id?.startsWith('TJ:') ? 'Se carga a la tarjeta.' : c ? (queda < 0 ? 'No alcanza: faltan ' + rd(-queda) : 'La cuenta quedará en ' + rd(queda)) : '';
      const orden = e => String(e.fecha).slice(0, 10) + String(e.creadoEn || '');
      const ultimos = (state.egresos || []).filter(e => String(e.fecha).slice(0, 10) <= hoyISO()).reverse().sort((a, b) => orden(b).localeCompare(orden(a))).slice(0, 5);
      $('rd-ultimos').innerHTML = ultimos.length ? '<h4>Últimos registros</h4>' + ultimos.map(e => '<div><span data-literal>' + esc(e.concepto || e.categoria_gasto || 'Egreso') + '<small>' + String(e.fecha).slice(0, 10).split('-').reverse().join('/') + '</small></span><b>' + rd(e.monto) + '</b></div>').join('') : '';
    };
    const luego = () => requestAnimationFrame(() => { try { pintar(); } catch (e) { console.warn('Rediseño', e); } });
    for (const t of ['input', 'change', 'click', 'keyup']) form.addEventListener(t, luego);
    addEventListener('oken-finanzas-actualizadas', luego);
    new MutationObserver(luego).observe($('view-finanzas'), { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(luego).observe($('lbl-total-compras'), { childList: true, characterData: true, subtree: true });
    luego();
  }
})();
