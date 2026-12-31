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
        if (main) { hoy(main); productos(caja); agenda(caja); }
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
