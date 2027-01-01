/* öken · Agregar mercancía desde el teléfono (negocio principal): producto nuevo o compra de uno que ya existe.
   No tiene reglas propias: llena los mismos formularios de la PC, así que el dinero y el inventario se registran igual. */
window.Mercancia=(()=>{
  const YA='YA';
  const activo=()=>businessTemplate!=='liquor';
  const valor=id=>$id(id)?.value.trim()||'';
  const nuevo=()=>!valor('mm-producto');

  function cuentas(){
    setGastoType('INVENTARIO');window.Caja?.pintar();
    const s=$id('egre-cuenta');
    const opciones=s&&cuentasBal().length?s.innerHTML:'';
    setGastoType('OPERATIVO');
    return opciones;
  }
  function abrir(elegido){
    if(!activo())return;
    const pagos=cuentas(),productos=[...state.catalogo].filter(p=>p.activo!==false).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
    abrirModal('Agregar mercancía',`<form id="mm-form" novalidate class="mm-form">
      ${productos.length?`<label>Producto<select id="mm-producto" class="input-premium"><option value="">Producto nuevo</option>${productos.map(p=>`<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select></label>`:''}
      <div class="mm-nuevo"><label>Nombre<input id="mm-nombre" class="input-premium" maxlength="80" autocomplete="off" placeholder="Ej: Gorra negra"></label>
      <label>Precio de venta (RD$)<input id="mm-precio" class="input-premium" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0.00"></label></div>
      <div class="mm-dos"><label>Cantidad<input id="mm-cantidad" class="input-premium" type="number" inputmode="numeric" min="1" step="1" placeholder="0"></label>
      <label>Costo de cada una<input id="mm-costo" class="input-premium" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0.00"></label></div>
      <label>¿Cómo la pagaste?<select id="mm-cuenta" class="input-premium">${pagos||'<option value="">Con dinero del negocio</option>'}<option value="${YA}" class="mm-ya">Ya la tenía (no sale dinero)</option></select></label>
      <p class="mm-total" aria-live="polite">Total: <b id="mm-total">${rd(0)}</b></p>
      <button type="submit" class="${BTN_DARK}">Guardar</button></form>`,'max-w-lg');
    const form=$id('mm-form');
    const pintar=()=>{
      const es=nuevo(),cta=$id('mm-cuenta');
      form.querySelector('.mm-nuevo').hidden=!es;
      /* «Ya la tenía» solo vale al crear el producto: una compra de uno existente siempre se paga. */
      const ya=cta.querySelector('.mm-ya');ya.hidden=ya.disabled=!es;if(!es&&cta.value===YA)cta.selectedIndex=0;
      $id('mm-total').textContent=rd((Number(valor('mm-cantidad'))||0)*(Number(valor('mm-costo'))||0));
      if(!es){const p=prodPorId(valor('mm-producto'));if(p&&!valor('mm-costo')&&Number(p.costo)>0){$id('mm-costo').value=p.costo;pintar();}}
    };
    form.addEventListener('input',pintar);form.addEventListener('change',pintar);
    form.addEventListener('submit',guardar);
    if(elegido&&$id('mm-producto'))$id('mm-producto').value=elegido;
    pintar();
  }

  /* Al tocar un producto: lo que hay, lo que cuesta y lo que deja, y sus datos para cambiarlos.
     El formulario es el mismo de Productos en la PC, con sus mismas validaciones. */
  function ficha(id){
    const p=prodPorId(id);if(!activo()||!p)return;
    ProductosDirectorio.editar(id);
    const form=$id('pd-editar');if(!form)return;
    const lotes=state.compras.filter(l=>l.productoId===id&&l.cantidad_restante>0),hay=sumBy(lotes,l=>l.cantidad_restante),costo=hay?sumBy(lotes,l=>l.cantidad_restante*l.costo)/hay:0;
    form.insertAdjacentHTML('afterbegin',`<div class="mm-datos"><p><small>Quedan</small><b>${stockDe(id)}</b></p><p><small>Te costó</small><b>${hay?rd(costo):'—'}</b></p><p><small>Ganas por unidad</small><b>${hay?rd(p.precio-costo):'—'}</b></p></div>
      <button type="button" class="secondary-action mm-comprar">Agregar mercancía de este producto</button>`);
    form.querySelector('.mm-comprar').addEventListener('click',()=>abrir(id));
    form.addEventListener('submit',()=>window.OkenMovil?.redibujar?.());
  }

  /* El producto se crea con el formulario de Productos; lo que no se clasifica queda en «Varios». */
  function crearProducto(nombre,precio,costo,inicial){
    renderCatalogoSelects();$id('form-producto').reset();syncClasificacion('prod',0,[]);completarClasificacion('prod');
    $id('prod-nombre').value=nombre;$id('prod-precio-base').value=precio;$id('prod-costo-ref').value=costo;$id('prod-cant-inicial').value=inicial||'';
    if($id('prod-colores'))$id('prod-colores').value='';
    const antes=new Set(state.catalogo.map(p=>p.id));
    handleCrearProducto({preventDefault(){}});
    return state.catalogo.find(p=>!antes.has(p.id))?.id||'';
  }
  function comprar(productoId,cantidad,costo,cuenta){
    const antes=state.egresos.length;
    setGastoType('INVENTARIO');window.Caja?.pintar();
    $id('egre-fecha').value=hoyISO();$id('compra-proveedor').value='';$id('compra-factura').value='';
    const credito=$id('compra-credito');if(credito)credito.checked=false;
    if($id('egre-cuenta')&&cuenta)$id('egre-cuenta').value=cuenta;
    state.formComprasItems=[{productoId,cantidad,costo}];
    handleEgresoSubmit({preventDefault(){}});
    setGastoType('OPERATIVO');
    return state.egresos.length>antes;
  }
  function guardar(e){
    e.preventDefault();
    const es=nuevo(),nombre=valor('mm-nombre'),precio=Number(valor('mm-precio')),cantidad=Number(valor('mm-cantidad')),costo=Number(valor('mm-costo')),cuenta=valor('mm-cuenta');
    if(es&&!nombre)return showToast('Escribe el nombre del producto.','error');
    if(es&&!(precio>0))return showToast('Indica el precio de venta.','error');
    if(!Number.isSafeInteger(cantidad)||cantidad<1)return showToast('La cantidad es un número entero, desde 1.','error');
    if(!(costo>0))return showToast('Indica cuánto te costó cada una.','error');
    if(cuentasBal().length&&!cuenta)return showToast('Elige cómo la pagaste.','error');
    const respaldo=JSON.stringify(state);
    let id=valor('mm-producto'),listo=false;
    if(es){id=crearProducto(nombre,precio,costo,cuenta===YA?cantidad:0);if(!id)return;}
    listo=cuenta===YA||comprar(id,cantidad,costo,cuenta);
    /* Si la compra no pasó (fondos, fecha), el producto nuevo no se queda a medias. */
    if(!listo){if(es){state=JSON.parse(respaldo);persistir();renderAll();}return;}
    cerrarModal();renderAll();window.OkenMovil?.redibujar?.();
    showToast(cantidad+(cantidad===1?' unidad agregada.':' unidades agregadas.'));
  }
  return Object.freeze({abrir,ficha});
})();
