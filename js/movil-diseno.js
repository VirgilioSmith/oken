// Acabado visual del teléfono: ventas de hoy, fichas de pendientes e inicial de cada producto.
// Solo añade lecturas sobre lo que pinta movil.js; no cambia botones ni cálculos.
(() => {
  if (!document.documentElement.classList.contains('movil') || document.body.dataset.businessTemplate === 'liquor') return;
  const DIAS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
  const tono = t => [...t].reduce((n, c) => n + c.charCodeAt(0), 0) % 5;
  const inicial = nombre => `<i class="md-ini md-t${tono(nombre)}" aria-hidden="true">${esc(nombre.trim().charAt(0).toUpperCase())}</i>`;

  function hoy(main) {
    const grid = main.querySelector('.mv-stat-grid');
    if (!grid || !main.querySelector('.mv-pendientes') || main.querySelector('.md-hoy')) return;
    const ventas = ventasContables(), base = new Date(hoyISO() + 'T12:00');
    const dias = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base); d.setDate(d.getDate() - 6 + i);
      const iso = fechaLocal(d), de = ventas.filter(v => String(v.fecha).slice(0, 10) === iso);
      return { d, n: de.length, t: sumBy(de, v => v.total) };
    });
    const max = Math.max(1, ...dias.map(x => x.t)), h = dias[6];
    const card = document.createElement('div');
    card.className = 'mv-card md-hoy';
    card.innerHTML = `<div><small>Vendido hoy</small><strong>${rd(h.t)}</strong><small>${h.n} ${h.n === 1 ? 'venta' : 'ventas'}</small></div>`
      + `<div class="md-barras" role="img" aria-label="Ventas de los últimos 7 días: ${esc(dias.map(x => x.d.getDate() + ': ' + rd(x.t)).join(', '))}">`
      + dias.map((x, i) => `<span${i === 6 ? ' class="hoy"' : ''}><i style="height:${x.t ? Math.max(8, Math.round(100 * x.t / max)) : 3}%"></i>${DIAS[x.d.getDay()]}</span>`).join('') + '</div>';
    grid.after(card);
  }

  function productos(raiz) {
    raiz.querySelectorAll('.mv-prod:not([data-md])').forEach(b => {
      b.dataset.md = 1;
      const nombre = b.querySelector('strong');
      if (nombre) b.insertAdjacentHTML('afterbegin', inicial(nombre.textContent));
      const stock = b.querySelector('small'), n = /^(\d+) disponibles/.exec(stock?.textContent || '');
      if (n && +n[1] <= 5) { stock.classList.add('md-poco'); stock.textContent = +n[1] === 1 ? 'Queda 1' : 'Quedan ' + n[1]; }
    });
    raiz.querySelectorAll('#mv-lista .mv-item:not([data-md])').forEach(f => {
      f.dataset.md = 1;
      const nombre = f.querySelector('strong');
      if (nombre && !f.closest('.mv-stock-children')) { f.classList.add('md-fila'); f.insertAdjacentHTML('afterbegin', inicial(nombre.textContent)); }
    });
  }

  function agenda(raiz) {
    // Inicial del cliente en cada orden y en el selector de clientes.
    raiz.querySelectorAll('.mv-order-open:not([data-md]), #mv-clientes-lista button:not([data-md])').forEach(b => {
      b.dataset.md = 1;
      const nombre = b.querySelector('strong');
      if (!nombre) return;
      b.classList.add('md-orden');
      b.insertAdjacentHTML('afterbegin', inicial(nombre.textContent));
    });
  }

  const dibujo = n => `<i data-lucide="${n}" aria-hidden="true"></i>`;
  // Muestra las opciones de una lista como tarjetas; la lista sigue siendo la que guarda el valor.
  function tarjetas(select, pinta) {
    if (!select || select.dataset.md) return;
    const opciones = [...select.options].filter(o => o.value);
    if (!opciones.length || opciones.length > 12) return;
    select.dataset.md = 1;
    const etiqueta = select.closest('label') || select, caja = document.createElement('div');
    caja.className = 'md-opciones';
    caja.setAttribute('role', 'group');
    caja.setAttribute('aria-label', (etiqueta.firstChild?.textContent || '').trim() || 'Opciones');
    opciones.forEach(o => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.opcion = o.value;
      b.setAttribute('aria-pressed', String(select.value === o.value));
      b.innerHTML = pinta(o);
      b.onclick = () => {
        select.value = o.value;
        caja.classList.remove('falta');
        caja.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
      };
      caja.appendChild(b);
    });
    select.addEventListener('invalid', () => { caja.classList.add('falta'); caja.scrollIntoView({ block: 'center' }); });
    select.classList.add('md-oculto');
    etiqueta.classList.add('md-rotulo');
    etiqueta.after(caja);
  }
  function cuenta(o) {
    const c = cuentasBal().find(x => x.id === o.value);
    if (!c) {
      const partes = o.textContent.split(' · ');
      return `${dibujo('credit-card')}<span><strong>${esc(partes[0])}</strong>${partes.length > 1 ? `<small>${esc(partes[partes.length - 1].replace(/^./, x => x.toUpperCase()))}</small>` : ''}</span>`;
    }
    const usd = typeof esUSD === 'function' && esUSD(c), saldo = saldoCuenta(c);
    return `${dibujo(/caja|efectivo/i.test(c.nombre) ? 'banknote' : 'landmark')}<span><strong>${esc(c.nombre)}</strong><small>${usd ? 'US$ ' + saldo.toLocaleString('en-US', { minimumFractionDigits: 2 }) : rd(saldo)}</small></span>`;
  }

  function egreso(main) {
    main.querySelectorAll('.mv-monto:not([data-md])').forEach(monto => {
      monto.dataset.md = 1;
      const tarjeta = monto.closest('label');
      tarjeta.classList.add('md-monto');
      if (monto.id === 'mv-monto' && typeof datosEgresosPeriodo === 'function') {
        const mes = datosEgresosPeriodo(hoyISO().slice(0, 7));
        const mercancia = mes.filas?.find(f => f.key === 'STOCK')?.m || 0;
        const parte = businessTemplate !== 'liquor' && mercancia > 0 ? ` · ${rd(mercancia)} en mercancía` : '';
        tarjeta.insertAdjacentHTML('beforeend', `<small>Este mes llevas ${rd(mes.total || 0)} en egresos${parte}</small>`);
        const boton = main.querySelector('#mv-gasto button[type=submit]');
        const rotular = () => { boton.textContent = Number(monto.value) > 0 ? 'Guardar egreso · ' + rd(Number(monto.value)) : 'Guardar egreso'; };
        monto.addEventListener('input', rotular); rotular();
      }
    });
    main.querySelectorAll('#mv-gasto [data-cat]:not([data-md])').forEach(b => {
      b.dataset.md = 1;
      const t = b.dataset.cat.toLowerCase();
      b.insertAdjacentHTML('afterbegin', dibujo(/market/.test(t) ? 'megaphone' : /log/.test(t) ? 'truck' : 'building-2'));
      b.parentElement.classList.add('md-tipos');
    });
    tarjetas(main.querySelector('#mv-cuenta'), cuenta);
    tarjetas(main.querySelector('#ret-cuenta'), cuenta);
    tarjetas(main.querySelector('#mv-concepto'), o => `<strong>${esc(o.textContent)}</strong>`);
    main.querySelector('#mv-concepto')?.closest('label').nextElementSibling?.classList.add('md-conceptos');
  }

  function cobro(raiz) {
    const forma = raiz.querySelector('#mv-venta');
    if (!forma) return;
    forma.querySelectorAll('.mv-checkout-card .mv-item:not([data-md])').forEach(f => {
      f.dataset.md = 1;
      const nombre = f.querySelector('strong'), precio = f.querySelector('[data-precio]');
      f.insertAdjacentHTML('afterbegin', inicial(nombre.textContent));
      const marco = document.createElement('span');
      marco.className = 'md-precio'; marco.textContent = 'RD$';
      precio.before(marco); marco.appendChild(precio);
    });
    const iconos = { '[data-despues=""]': 'zap', '[data-despues="1"]': 'calendar-clock', '[data-envio-inmediato="Pickup"]': 'store', '[data-envio-inmediato="Envio"]': 'truck' };
    for (const [sel, icono] of Object.entries(iconos)) {
      const b = forma.querySelector(sel + ':not([data-md])');
      if (b) { b.dataset.md = 1; b.insertAdjacentHTML('afterbegin', dibujo(icono)); }
    }
    forma.querySelectorAll('[data-despues],[data-envio-inmediato],[data-origen]').forEach(b => b.parentElement.classList.add('md-segmento'));
    const cliente = forma.querySelector('.mv-cliente-toggle:not([data-md])');
    if (cliente) {
      cliente.dataset.md = 1;
      const nombre = cliente.querySelector('span').textContent;
      cliente.insertAdjacentHTML('afterbegin', inicial(nombre));
    }
    tarjetas(forma.querySelector('select[data-v="cuenta"]'), cuenta);
  }

  function entregas(main) {
    const dias = main.querySelectorAll('.mv-day');
    if (dias.length && !main.querySelector('.md-ruta')) {
      const ordenes = [...main.querySelectorAll('.mv-day .mv-order-price b')];
      const total = sumBy(ordenes, b => Number(b.textContent.replace(/[^0-9.]/g, '')) || 0);
      const hoyDia = [...dias].find(d => /^Hoy/.test(d.querySelector('.mv-day-title strong').textContent));
      const n = hoyDia ? hoyDia.querySelectorAll('.mv-order').length : 0;
      const tarjeta = document.createElement('div');
      tarjeta.className = 'md-ruta';
      tarjeta.innerHTML = `<div><small>Por entregar</small><strong>${rd(total)}</strong></div><div><b>${n}</b><small>para hoy</small></div><div><b>${ordenes.length}</b><small>en total</small></div>`;
      dias[0].before(tarjeta);
    }
  }

  function existencias(main) {
    const lista = main.querySelector('#mv-lista'), estado = main.querySelector('[data-inv-estado]');
    if (!lista || !estado || main.querySelector('.md-estados')) return;
    const chips = document.createElement('div');
    chips.className = 'md-estados'; chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Estado de inventario');
    [['', 'Todos'], ['low', 'Stock bajo'], ['empty', 'Agotados']].forEach(([v, t]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.estado = v; b.textContent = t;
      b.setAttribute('aria-pressed', String(estado.value === v));
      b.onclick = () => { estado.value = v; estado.dispatchEvent(new Event('change', { bubbles: true })); };
      chips.appendChild(b);
    });
    main.querySelector('#mv-inv-count').before(chips);
  }

  function montar() {
    const caja = document.getElementById('movil');
    if (!caja) return false;
    let pendiente = false, titulo = '';
    const o = new MutationObserver(() => { if (pendiente) return; pendiente = true; requestAnimationFrame(pintar); });
    const escuchar = () => o.observe(caja, { childList: true, subtree: true });
    function pintar() {
      pendiente = false;
      o.disconnect();
      try {
        const main = caja.querySelector('main'), t = caja.querySelector('header h3')?.textContent || '';
        if (main) { hoy(main); productos(caja); agenda(caja); egreso(main); cobro(caja); entregas(main); existencias(main); window.lucide?.createIcons(); }
        // La entrada suave solo al cambiar de pantalla, no en cada repintado.
        if (main && t !== titulo) { titulo = t; main.classList.remove('md-entra'); void main.offsetWidth; main.classList.add('md-entra'); }
      } catch (e) { console.warn('Diseño móvil', e); }
      escuchar();
    }
    pintar();
    return true;
  }
  if (!montar()) {
    const espera = new MutationObserver(() => { if (montar()) espera.disconnect(); });
    espera.observe(document.body, { childList: true });
  }
})();
