// Buscador general de la PC: Ctrl+K (o «/») abre acciones, pantallas, clientes, productos, proveedores y facturas.
// No aplica al negocio de licor ni al teléfono.
(() => {
  if (document.documentElement.classList.contains('movil') || document.body.dataset.businessTemplate === 'liquor') return;
  const $ = id => document.getElementById(id);
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const ir = v => () => navigate(v);
  const gasto = tipo => () => { navigate('finanzas'); setGastoType(tipo); setTimeout(() => $(tipo === 'INVENTARIO' ? 'egre-proveedor' : 'egre-monto')?.focus(), 80); };
  const vender = () => { navigate('ventas'); setTimeout(() => $('vent-producto-buscar')?.focus(), 80); };
  // [nombre, palabras con las que también se encuentra, qué hace]
  const ACCIONES = [
    ['Nueva venta', 'vender cobrar factura pos', vender],
    ['Registrar egreso', 'gasto pago', gasto('OPERATIVO')],
    ['Registrar compra de inventario', 'mercancia stock entrada', gasto('INVENTARIO')],
    ['Registrar cliente', 'nuevo cliente', () => { navigate('crm'); abrirModalCRM(); }],
    ['Registrar proveedor', 'nuevo proveedor suplidor', () => abrirFormularioProveedor('', 'directorio')],
    ['Retirar dinero', 'retiro efectivo propietario', () => window.Retiros?.abrir()],
    ['Cierre del día', 'cuadre caja', () => window.CierreDia?.abrir()],
    ['Registrar deuda', 'prestamo tarjeta pasivo', () => { navigate('pasivos'); abrirPasivo(); }],
    ['Registrar activo', 'equipo bien inversion', () => { navigate('activos'); abrirActivo(); }],
    ['Nueva cuenta o caja', 'banco ahorro corriente', () => { navigate('activos'); abrirCuenta(); }],
    ['Historial de facturación', 'facturas anteriores ventas', () => { navigate('ventas'); abrirHistorialPOS(); }]
  ];
  const PANTALLAS = [['Resumen', 'inicio', 'resumen'], ['Vender', 'terminal pos', 'ventas'], ['Agenda', 'entregas pedidos', 'agenda'], ['Clientes', 'crm', 'crm'], ['Proveedores', 'suplidores', 'proveedores'], ['Inventario', 'existencias stock', 'inventario'], ['Ingresos', 'ventas del mes', 'ingresos'], ['Egresos', 'gastos', 'gastos'], ['Inteligencia Financiera', 'ganancia neto resultado', 'dashboard'], ['Activos', 'patrimonio cuentas', 'activos'], ['Pasivos', 'deudas', 'pasivos'], ['Metas', 'objetivos', 'metas'], ['Marketing y ROI', 'campanas anuncios', 'campanas'], ['Inteligencia territorial', 'mapa provincias', 'territorio']];

  function todo(q) {
    const palabras = norm(q).split(/\s+/).filter(Boolean);
    const coincide = t => palabras.every(p => t.includes(p));
    const grupo = (titulo, lista, max) => {
      const hay = [];
      for (const x of lista) { const n = norm(x.nombre); if (coincide(n + ' ' + norm(x.extra))) hay.push([palabras.length && n.startsWith(palabras[0]) ? 0 : coincide(n) ? 1 : 2, x]); }
      return hay.sort((a, b) => a[0] - b[0]).slice(0, max).map(h => ({ ...h[1], grupo: titulo }));
    };
    const acciones = grupo('Acciones', ACCIONES.map(([nombre, extra, hacer]) => ({ nombre, extra, hacer })), q ? 5 : 7);
    const pantallas = grupo('Ir a', PANTALLAS.map(([nombre, extra, v]) => ({ nombre, extra, hacer: ir(v) })), q ? 4 : 14);
    if (!q) return [...acciones, ...pantallas];
    const clientes = grupo('Clientes', (state.clientes || []).map(c => ({ nombre: c.nombre, extra: c.telefono, detalle: c.telefono, hacer: () => { navigate('crm'); ClientesFicha.ver(c.id); } })), 5);
    const productos = grupo('Productos', (state.catalogo || []).filter(p => p.activo !== false).map(p => ({ nombre: p.nombre, extra: p.id, detalle: rd(p.precio), hacer: () => { navigate('inventario'); abrirKardex(p.id); } })), 6);
    const proveedores = grupo('Proveedores', (state.proveedores || []).filter(p => p.activo !== false).map(p => ({ nombre: p.nombre, extra: p.telefono, hacer: () => { navigate('proveedores'); ProveedoresFicha.ver(p.id); } })), 4);
    const facturas = grupo('Facturas', [...(state.ventas || [])].reverse().filter(v => v.facturaDiseno !== null).map(v => ({ nombre: v.id + ' · ' + (v.cliente || 'Consumidor final'), extra: '', detalle: rd(v.total), hacer: () => FacturasEstacionales.open(v.id) })), 4);
    // Si se escribe el nombre exacto de una pantalla, esa va primero.
    const inicio = pantallas[0] && norm(pantallas[0].nombre) === norm(q) ? [...pantallas, ...acciones] : [...acciones, ...pantallas];
    return [...inicio, ...clientes, ...productos, ...proveedores, ...facturas];
  }

  const d = document.createElement('dialog');
  d.id = 'buscador'; d.setAttribute('aria-label', 'Buscar en öken');
  d.innerHTML = '<input type="search" id="buscador-texto" placeholder="Escribe: vender, egreso, un cliente, un producto…" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="buscador-lista"><div id="buscador-lista" role="listbox"></div><p>↑ ↓ para moverte · Enter para abrir · Esc para salir</p>';
  document.body.appendChild(d);
  const caja = d.querySelector('input'), lista = $('buscador-lista');
  let items = [], sel = 0;
  const marcar = i => {
    sel = (i + items.length) % (items.length || 1);
    lista.querySelectorAll('[role=option]').forEach((b, n) => b.setAttribute('aria-selected', String(n === sel)));
    const b = $('buscador-' + sel); caja.setAttribute('aria-activedescendant', b?.id || ''); b?.scrollIntoView({ block: 'nearest' });
  };
  const pintar = () => {
    items = todo(caja.value.trim());
    let antes = '';
    lista.innerHTML = items.map((x, i) => {
      const t = x.grupo !== antes ? '<h4>' + esc(antes = x.grupo) + '</h4>' : '';
      return t + '<button type="button" role="option" tabindex="-1" id="buscador-' + i + '" data-i="' + i + '"><span data-literal>' + esc(x.nombre) + '</span>' + (x.detalle ? '<small>' + esc(x.detalle) + '</small>' : '') + '</button>';
    }).join('') || '<div class="buscador-nada">No hay coincidencias.</div>';
    lista.scrollTop = 0; marcar(0);
  };
  const usar = i => {
    const x = items[i]; if (!x) return;
    d.close();
    try { cerrarModal(); cerrarHistorialPOS(); x.hacer(); } catch (e) { console.warn('Buscador', e); showToast('No se pudo abrir. Intenta desde el menú.', 'error'); }
  };
  const abrir = () => { if (d.open || !$('buscar-abrir')?.checkVisibility()) return; caja.value = ''; pintar(); d.showModal(); caja.focus(); };
  caja.addEventListener('input', pintar);
  lista.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) usar(Number(b.dataset.i)); });
  lista.addEventListener('mousemove', e => { const b = e.target.closest('[data-i]'); if (b && Number(b.dataset.i) !== sel) marcar(Number(b.dataset.i)); });
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); marcar(sel + (e.key === 'ArrowDown' ? 1 : -1)); }
    else if (e.key === 'Enter') { e.preventDefault(); usar(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); d.close(); }
  });
  document.addEventListener('keydown', e => {
    const escribiendo = e.target.closest?.('input,textarea,select,[contenteditable="true"]');
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k' || e.key === '/' && !escribiendo && !e.ctrlKey && !e.metaKey) { e.preventDefault(); abrir(); }
  });

  const mes = $('demo-environment');
  if (mes) {
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'buscar-abrir'; b.title = 'Buscar (Ctrl+K)'; b.setAttribute('aria-label', 'Buscar');
    b.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span>Buscar</span><kbd>' + (/Mac/.test(navigator.platform) ? '⌘K' : 'Ctrl K') + '</kbd>';
    b.onclick = abrir; mes.before(b);
  }
})();
