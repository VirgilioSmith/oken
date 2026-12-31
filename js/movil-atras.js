// Gesto de atrás en el teléfono (deslizar desde el borde izquierdo y botón atrás de Android).
// Cierra lo que esté encima y, si no hay nada abierto, vuelve a la pantalla anterior.
(() => {
  if (!document.documentElement.classList.contains('movil')) return;
  const visible = e => e && e.isConnected && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  const caja = () => document.getElementById('movil');
  const actual = () => caja()?.querySelector('nav [aria-current="true"]')?.dataset.tab || 'resumen';
  const enTerritorio = () => !!caja()?.querySelector('#mv-territorio');
  let pila = [];

  // Devuelve la acción que corresponde a «atrás», o nada si ya estamos en el inicio.
  function paso() {
    const c = caja();
    if (!visible(c)) return null;
    const dialogo = document.querySelector('dialog[open]');
    if (dialogo) return () => dialogo.close();
    const modal = document.getElementById('modal-generico');
    if (visible(modal)) return () => { const x = modal.querySelector('#mg-box>div:first-child>button'); x ? x.click() : cerrarModal(); };
    const agenda = document.getElementById('modal-agenda');
    if (agenda && !agenda.classList.contains('pointer-events-none')) return () => cerrarModalAgenda();
    for (const [capa, boton] of [['#mv-clientes', '[data-clientes-cerrar]'], ['#mv-historial', '[data-hist-cerrar]'], ['#mv-hoja', '[data-cerrar]']]) {
      const b = visible(c.querySelector(capa)) && c.querySelector(capa + ' ' + boton);
      if (b) return () => b.click();
    }
    if (enTerritorio()) {
      const sube = c.querySelector('#mv-territorio [data-ter-back]');
      return () => (sube || c.querySelector('[data-ir="resumen"]'))?.click();
    }
    if (actual() !== 'resumen') return () => {
      const destino = pila.pop() || 'resumen';
      volviendo = true;
      c.querySelector('nav [data-tab="' + destino + '"]')?.click();
    };
    return null;
  }

  // Recorrido entre las pestañas.
  let ultima = 'resumen', volviendo = false;
  function anotar() {
    const t = actual();
    if (t === ultima) return;
    if (t === 'resumen') pila = [];
    else if (!volviendo) pila = [...pila.filter(x => x !== ultima && x !== t), ultima];
    ultima = t; volviendo = false;
  }

  // Una sola entrada de historial mientras haya a dónde volver.
  let puesta = false, avisos = 0;
  function preparar() {
    anotar();
    if (!puesta && paso()) { history.pushState({ oken: 'atras' }, ''); puesta = true; }
  }
  function atras() { const f = paso(); if (f) f(); setTimeout(preparar, 60); }
  addEventListener('popstate', () => { avisos++; puesta = false; atras(); });
  new MutationObserver(() => requestAnimationFrame(preparar))
    .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'open', 'aria-current', 'hidden'] });

  // Instalada en la pantalla de inicio, iOS no siempre ofrece el gesto: se detecta aquí.
  const instalada = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  if (!instalada) return;
  const flecha = document.createElement('div');
  flecha.id = 'md-atras'; flecha.textContent = '‹'; flecha.setAttribute('aria-hidden', 'true');
  document.body.appendChild(flecha);
  let inicio = null;
  const soltar = () => { inicio = null; flecha.style.translate = '-100% 0'; flecha.style.opacity = 0; };
  addEventListener('touchstart', e => {
    const t = e.touches[0];
    inicio = e.touches.length === 1 && t.clientX <= 28 && paso() ? { x: t.clientX, y: t.clientY, dx: 0, avisos } : null;
  }, { passive: true });
  addEventListener('touchmove', e => {
    if (!inicio) return;
    const t = e.touches[0], dx = t.clientX - inicio.x, dy = Math.abs(t.clientY - inicio.y);
    if (dy > 40 && dy > dx) return soltar();
    inicio.dx = dx;
    const p = Math.max(0, Math.min(1, dx / 80));
    flecha.style.translate = (p - 1) * 100 + '% 0'; flecha.style.opacity = p;
  }, { passive: true });
  addEventListener('touchend', () => {
    const g = inicio; soltar();
    if (!g || g.dx < 70) return;
    // Si el sistema ya hizo «atrás» con este mismo gesto, no se repite.
    setTimeout(() => { if (avisos === g.avisos) puesta ? history.back() : atras(); }, 250);
  });
  addEventListener('touchcancel', soltar);
})();
