// Ventanas en PC: al abrir un formulario, el cursor ya está en la primera casilla vacía.
// No aplica al negocio de licor.
(() => {
  const aplica = () => document.body.dataset.businessTemplate !== 'liquor';
  const abierta = () => { const m = document.getElementById('modal-generico'); return m && !m.classList.contains('hidden') ? m : null; };
  // Contenido nuevo o ventana recién abierta.
  const listo = () => {
    if (!aplica() || document.documentElement.classList.contains('movil') || !matchMedia('(pointer: fine)').matches) return;
    setTimeout(() => {
      const m = abierta(); if (!m || m.contains(document.activeElement) && document.activeElement.matches('input,select,textarea')) return;
      const c = [...m.querySelectorAll('#mg-body form input, #mg-body form textarea')].find(c => ['text', 'number', 'tel', 'email', 'textarea'].includes(c.type) && !c.value && !c.disabled && !c.readOnly && c.checkVisibility());
      c?.focus({ preventScroll: true });
    }, 60);
  };
  new MutationObserver(cambios => {
    for (const c of cambios) {
      const t = c.target;
      if (t.id === 'mg-body' && c.type === 'childList' || t.id === 'modal-generico' && c.type === 'attributes' && c.oldValue?.includes('hidden') && !t.classList.contains('hidden')) return listo();
      if (c.type === 'childList' && [...c.addedNodes].some(n => n.id === 'modal-generico')) return listo();
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
})();
