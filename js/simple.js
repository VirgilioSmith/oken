// Formularios simples: a la vista lo necesario para guardar; lo demás, en «Más opciones».
// No quita campos ni cambia cómo se guarda. No aplica al negocio de licor.
(() => {
  const $ = id => document.getElementById(id);
  const caja = id => $(id)?.closest('label') || $(id)?.parentElement;
  const FORMS = [
    { form: () => $('form-producto'), texto: 'descuento, lote y atributos',
      campos: f => [$('prod-descuento')?.parentElement, $('atributos-container')?.closest('.pd-sec'), ...f.querySelectorAll('.pd-sec .grid.grid-cols-2')] },
    { form: () => $('pas-nombre')?.form, texto: 'vencimiento, tasa y plan de pagos',
      campos: () => [caja('pas-vence'), caja('pas-tasa'), $('pas-extra')] },
    { form: () => $('act-nombre')?.form, texto: 'depreciación y activo relacionado',
      campos: () => [caja('act-principal')?.parentElement, caja('act-inicial'), caja('act-modo'), caja('act-tasa')] },
    { form: () => $('compra-factura')?.form, texto: 'factura, lote y vencimiento', dentro: () => $('bloque-gasto-inventario'),
      campos: () => [caja('compra-factura'), ...document.querySelectorAll('#compras-multiples-container label.col-span-6')] },
    { form: () => $('form-venta'), texto: 'fecha, mensajero y marketing', dentro: () => $('form-venta'),
      campos: () => [$('vent-fecha')?.parentElement, $('vent-costo-local-wrap'), $('pos-marketing-manual')] }
  ];
  // Si algo oculto ya trae un dato propio, se abre solo para que no pase inadvertido.
  const conDato = el => [...el.querySelectorAll('input:not([type=hidden]):not([type=checkbox])')]
    .some(i => i.id !== 'act-tasa' && i.value && i.value !== '0' && i.value !== i.defaultValue && !(i.type === 'date' && i.id === 'pas-proximo') && !(i.id === 'vent-fecha' && i.value === hoyISO()));
  function boton(f, texto, dentro) {
    let b = f.querySelector('.sm-mas');
    if (b) return b;
    b = document.createElement('button'); b.type = 'button'; b.className = 'sm-mas';
    const pintar = () => { const a = f.classList.contains('sm-abierto'); b.textContent = a ? 'Menos opciones' : 'Más opciones · ' + texto; b.setAttribute('aria-expanded', a); };
    b.onclick = () => { f.classList.toggle('sm-abierto'); pintar(); };
    f.addEventListener('invalid', () => { f.classList.add('sm-abierto'); pintar(); }, true);
    f.addEventListener('reset', () => { f.classList.remove('sm-abierto'); pintar(); });
    if (dentro) dentro.append(b);
    else { const enviar = f.querySelector('[type=submit]'); let hijo = enviar; while (hijo && hijo.parentElement !== f) hijo = hijo.parentElement; f.insertBefore(b, hijo); }
    b.pintar = pintar; pintar(); return b;
  }
  function aplicar() {
    if (document.body.dataset.businessTemplate === 'liquor') return;
    for (const c of FORMS) {
      const f = c.form(); if (!f) continue;
      const campos = c.campos(f).filter(Boolean); if (!campos.length) continue;
      const nuevo = !f.querySelector('.sm-mas'), b = boton(f, c.texto, c.dentro?.());
      f.classList.add('sm-form');
      campos.forEach(el => el.classList.add('sm-op'));
      if (nuevo && campos.some(conDato)) { f.classList.add('sm-abierto'); b.pintar(); }
    }
  }
  let cuadro = 0;
  const pedir = () => { if (!cuadro) cuadro = requestAnimationFrame(() => { cuadro = 0; aplicar(); }); };
  new MutationObserver(pedir).observe(document.body, { childList: true, subtree: true });
  pedir();
})();
