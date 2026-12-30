// Compra de inventario rápida (PC): producto + Enter, cantidad + Enter, costo + Enter, y el siguiente.
// No aplica al negocio de licor ni al teléfono.
(() => {
  if (document.documentElement.classList.contains('movil') || document.body.dataset.businessTemplate === 'liquor') return;
  const $ = id => document.getElementById(id);
  const caja = $('compras-multiples-container');
  if (!caja) return;
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const lotes = id => (state.compras || []).filter(l => l.productoId === id);
  const ultimoLote = id => lotes(id).reduce((u, l) => !u || String(l.fecha) + (l.creadoEn || '') > String(u.fecha) + (u.creadoEn || '') ? l : u, null);
  const ultimoCosto = id => Number(ultimoLote(id)?.costo) || Number(state.catalogo.find(p => p.id === id)?.costo) || 0;
  const lineas = () => [...caja.children].filter(f => f.querySelector('select'));
  const campo = (i, n) => lineas()[i]?.querySelectorAll('input[type=number]')[n];
  const enfocar = c => { if (c) { c.focus(); c.select?.(); c.scrollIntoView({ block: 'nearest' }); } };

  const barra = document.createElement('div');
  barra.id = 'compra-rapida';
  barra.innerHTML = '<input type="search" id="compra-buscar" class="input-premium" placeholder="Escribe un producto y pulsa Enter" aria-label="Añadir producto a la compra" autocomplete="off"><button type="button" id="compra-repetir" hidden></button><div id="compra-sugerencias" hidden></div>';
  caja.before(barra);
  const buscar = $('compra-buscar'), lista = $('compra-sugerencias'), repetir = $('compra-repetir');
  let hay = [], sel = 0;

  const cerrar = () => { lista.hidden = true; hay = []; };
  const marcar = i => { sel = (i + hay.length) % (hay.length || 1); lista.querySelectorAll('button').forEach((b, n) => b.classList.toggle('activa', n === sel)); lista.children[sel]?.scrollIntoView({ block: 'nearest' }); };
  const sugerir = () => {
    const q = norm(buscar.value.trim()).split(/\s+/).filter(Boolean);
    if (!q.length) return cerrar();
    hay = state.catalogo.filter(p => p.activo !== false && q.every(x => norm(p.nombre + ' ' + p.id).includes(x)))
      .sort((a, b) => Number(!norm(a.nombre).startsWith(q[0])) - Number(!norm(b.nombre).startsWith(q[0])) || String(a.nombre).localeCompare(String(b.nombre), 'es')).slice(0, 8);
    lista.innerHTML = hay.map((p, i) => '<button type="button" tabindex="-1" data-i="' + i + '"><span data-literal>' + esc(p.nombre) + '</span><small>' + stockDisponible(p.id, hoyISO()) + ' en stock · costo ' + rd(ultimoCosto(p.id)) + '</small></button>').join('') || '<p>Sin coincidencias.</p>';
    lista.hidden = false; marcar(0);
  };
  const agregar = p => {
    if (!p) return;
    const items = state.formComprasItems;
    let i = items.findIndex(x => x.productoId === p.id);
    if (i < 0) {
      i = items.findIndex(x => !x.productoId);
      if (i < 0) i = items.push({ productoId: '', cantidad: 1, costo: 0 }) - 1;
      Object.assign(items[i], { productoId: p.id, costo: ultimoCosto(p.id) });
      renderFormComprasItems();
    }
    buscar.value = ''; cerrar(); enfocar(campo(i, 0));
  };
  buscar.addEventListener('input', sugerir);
  buscar.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!lista.hidden) { e.preventDefault(); marcar(sel + (e.key === 'ArrowDown' ? 1 : -1)); } }
    else if (e.key === 'Enter') { e.preventDefault(); agregar(hay[sel]); }
    else if (e.key === 'Escape' && !lista.hidden) { e.preventDefault(); e.stopPropagation(); cerrar(); }
  });
  buscar.addEventListener('blur', () => setTimeout(cerrar, 150));
  lista.addEventListener('mousedown', e => e.preventDefault());
  lista.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) agregar(hay[Number(b.dataset.i)]); });
  // En las casillas de la línea, Enter avanza; no registra la compra antes de tiempo.
  caja.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault();
    const i = lineas().indexOf(e.target.closest('#compras-multiples-container>div'));
    if (e.target === campo(i, 0)) enfocar(campo(i, 1)); else buscar.focus();
  });

  // Subtotal de cada línea y cuánto cambió el costo frente a la compra anterior.
  const detalle = i => {
    const it = state.formComprasItems[i], fila = lineas()[i];
    if (!it || !fila) return;
    let d = fila.querySelector('.compra-detalle');
    if (!d) { d = document.createElement('div'); d.className = 'compra-detalle col-span-12'; fila.appendChild(d); }
    const antes = it.productoId ? Number(ultimoLote(it.productoId)?.costo) || 0 : 0, costo = Number(it.costo) || 0;
    const cambio = antes && costo && Math.abs(costo - antes) >= 0.005 ? Math.round((costo - antes) / antes * 1000) / 10 : 0;
    d.hidden = !it.productoId;
    d.innerHTML = '<span>' + (antes ? 'Compra anterior ' + rd(antes) + (cambio ? ' <b class="' + (cambio > 0 ? 'sube' : 'baja') + '">' + (cambio > 0 ? '+' : '') + cambio + '%</b>' : '') : 'Primera compra') + '</span><strong>' + rd((Number(it.cantidad) || 0) * costo) + '</strong>';
  };
  const pintarLineas = renderFormComprasItems;
  renderFormComprasItems = function () {
    const r = pintarLineas.apply(this, arguments);
    barra.hidden = !state.catalogo.length;
    lineas().forEach((f, i) => detalle(i));
    proveedor();
    return r;
  };
  const poner = setCompraItem;
  setCompraItem = function (i, k) { const r = poner.apply(this, arguments); if (k !== 'productoId') detalle(i); return r; };

  // Repetir la última compra de un proveedor, con sus cantidades y costos.
  const anterior = () => {
    const id = $('compra-proveedor')?.value;
    if (!id) return null;
    const compra = (state.egresos || []).filter(x => x.proveedorId === id && esStock(x)).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.creadoEn || '').localeCompare(String(a.creadoEn || '')))[0];
    if (!compra) return null;
    const items = (state.compras || []).filter(l => l.egresoId === compra.id && state.catalogo.some(p => p.id === l.productoId && p.activo !== false));
    return items.length ? { compra, items } : null;
  };
  function proveedor() {
    const a = anterior();
    repetir.hidden = !a;
    if (a) repetir.textContent = 'Repetir la del ' + String(a.compra.fecha).slice(0, 10).split('-').reverse().join('/') + ' · ' + a.items.length + (a.items.length === 1 ? ' producto' : ' productos');
  }
  repetir.addEventListener('click', () => {
    const a = anterior();
    if (!a || state.formComprasItems.some(x => x.productoId) && !confirm('¿Reemplazar las líneas que ya escribiste por la compra anterior?')) return;
    state.formComprasItems = a.items.map(l => ({ productoId: l.productoId, cantidad: Number(l.cantidad) || 1, costo: Number(l.costo) || 0 }));
    renderFormComprasItems(); enfocar(campo(0, 0));
  });
  $('compra-proveedor')?.addEventListener('change', proveedor);
  renderFormComprasItems();
})();
