// Venta en PC: se escribe, Enter y queda en la orden. No aplica al negocio de licor ni al teléfono.
(() => {
  const $ = id => document.getElementById(id);
  const aplica = () => document.body.dataset.businessTemplate !== 'liquor' && !document.documentElement.classList.contains('movil');
  const buscar = $('vent-producto-buscar'), vista = $('view-ventas');
  if (!buscar || !vista) return;
  // Enter agrega la primera coincidencia; el cursor vuelve al buscador para la siguiente.
  buscar.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !aplica() || !buscar.value.trim()) return;
    const uno = $('pos-product-results')?.querySelector('button:not(:disabled)');
    if (!uno || $('pos-product-results').hidden) return;
    e.preventDefault(); e.stopPropagation(); uno.click(); buscar.focus();
  });
  // Al entrar a vender, el cursor ya está en el buscador.
  let activa = vista.classList.contains('active');
  new MutationObserver(() => {
    const ahora = vista.classList.contains('active');
    if (ahora && !activa && aplica()) setTimeout(() => {
      const a = document.activeElement;
      if (!a || a === document.body || a.closest('#sidebar') || a.id === 'stage') buscar.focus({ preventScroll: true });
    }, 250);
    activa = ahora;
  }).observe(vista, { attributes: true, attributeFilter: ['class'] });
})();
