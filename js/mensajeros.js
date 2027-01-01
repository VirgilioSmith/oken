/* öken · Mercancía en manos de mensajeros. Sigue siendo tuya: aquí solo se anota quién la tiene.
   Lo que cada uno tiene = entregado − devuelto − vendido por él. Sus ventas quedan por cobrar
   hasta que confirmas que te entregó el dinero. */
window.Manos=(()=>{
  // Solo en el negocio principal; en el de licor no aparece nada de esto.
  const activo=businessTemplate!=='liquor';
  const movs=()=>activo&&state.manos?.movimientos||[];
  const ventas=()=>activo?(state.ventas||[]).filter(v=>v.mensajero):[];
  const igual=(a,b)=>String(a).trim().toLowerCase()===String(b).trim().toLowerCase();
  const personas=()=>[...movs(),...ventas().map(v=>({persona:v.mensajero}))].map(x=>x.persona).filter((p,i,l)=>l.findIndex(q=>igual(p,q))===i).sort((a,b)=>a.localeCompare(b));
  const unidades=lineas=>sumBy(lineas,l=>l.cantidad);
  const entregado=(p,pid,tipo='entrega')=>unidades(movs().filter(m=>igual(m.persona,p)&&m.productoId===pid&&m.tipo===tipo));
  const vendido=(p,pid)=>unidades(ventas().filter(v=>!ventaPendiente(v)&&igual(v.mensajero,p)).flatMap(v=>v.detalle||[]).filter(d=>d.productoId===pid));
  const tiene=(p,pid)=>entregado(p,pid)-entregado(p,pid,'devolucion')-vendido(p,pid);
  const enLaCalle=pid=>sumBy(personas(),p=>Math.max(0,tiene(p,pid)));
  const conmigo=(pid,fecha)=>Math.max(0,stockDisponible(pid,fecha)-enLaCalle(pid));
  const productos=p=>state.catalogo.filter(x=>movs().some(m=>igual(m.persona,p)&&m.productoId===x.id)||vendido(p,x.id));
  const porEntregarme=p=>(window.Caja?Caja.porCobrar(hoyISO()):[]).filter(v=>v.mensajero&&igual(v.mensajero,p));
  const nombre=id=>prodPorId(id)?.nombre||'Producto eliminado';
  const fechaTxt=f=>String(f).slice(0,10).split('-').reverse().join('/');

  function guardar(lista){
    const antes=state.manos;state.manos={...(antes||{}),movimientos:lista};
    if(!persistir()){state.manos=antes;showToast('No se pudo guardar.','error');return false;}
    renderAll();return true;
  }

  /* ── Venta ── */
  const origen=()=>$id('pos-origen')?.value||'';
  const venta=()=>origen()?{mensajero:origen()}:{};
  function revisar(carrito,p=origen(),fecha=$id('vent-fecha')?.value||hoyISO()){
    if(!p&&!movs().length)return '';
    for(const id of new Set(carrito.map(i=>i.productoId))){
      const pide=unidades(carrito.filter(i=>i.productoId===id));
      if(p&&pide>Math.max(0,tiene(p,id)))return p+' tiene '+Math.max(0,tiene(p,id))+' de '+nombre(id)+'.';
      if(!p&&pide>conmigo(id,fecha))return 'Tú tienes '+conmigo(id,fecha)+' de '+nombre(id)+'; el resto lo tienen tus mensajeros.';
    }
    return '';
  }
  function pintarOrigen(){
    const s=$id('pos-origen');if(!s)return;
    const antes=s.value,l=personas();
    s.innerHTML='<option value="">Mi inventario</option>'+l.map(p=>`<option value="${esc(p)}">${esc(p)}</option>`).join('');
    s.value=l.includes(antes)?antes:'';
    s.closest('.caja-campo').hidden=!l.length;
    pintarRepartidores(l);
  }
  /* En «Agendar orden» los mensajeros salen por su nombre. */
  function pintarRepartidores(l){
    const r=$id('vent-agenda-repartidor');if(!r)return;
    const antes=r.value;r.querySelectorAll('[data-mano]').forEach(o=>o.remove());
    for(const p of l){const o=new Option(p,p);o.dataset.mano='1';r.add(o);}
    r.value=antes||'Por Asignar';
  }
  function cambiarOrigen(){
    const p=origen(),r=$id('vent-agenda-repartidor');
    if(r)r.value=p||'Por Asignar';
    renderPosProductoSelect();posUpdateProduct();posUpdateCheckout();
  }

  /* ── Vistas ── */
  const boton=(texto,fn,persona,cl='secondary-action')=>`<button type="button" class="${cl}" data-p="${esc(persona)}" onclick="Manos.${fn}(this.dataset.p)">${texto}</button>`;
  const vacio=t=>`<p class="text-sm font-bold text-slate-500 py-6 text-center">${t}</p>`;
  function ver(){
    const filas=personas().map(p=>{
      const n=sumBy(productos(p),x=>Math.max(0,tiene(p,x.id))),debe=sumBy(porEntregarme(p),v=>v.total);
      return `<li class="flex items-center gap-4 py-3 border-b border-slate-100"><div class="flex-1 min-w-0"><p class="font-black">${esc(p)}</p><p class="text-xs font-bold text-slate-500">Tiene ${n} ${n===1?'unidad':'unidades'}${debe?' · te debe '+rd(debe):''}</p></div>${boton('Ver ficha','ficha',p)}</li>`;
    }).join('');
    abrirModal('Mensajeros',`${filas?`<ul>${filas}</ul>`:vacio('Aún no has entregado mercancía.')}<div class="flex justify-end pt-4">${boton('Entregar mercancía','entregar','',BTN_DARK)}</div>`,'max-w-2xl');
  }
  function ficha(p){
    const filas=productos(p).map(x=>`<tr class="border-b border-slate-100"><td class="py-2 font-bold">${esc(x.nombre)}</td><td class="text-right">${entregado(p,x.id)}</td><td class="text-right">${vendido(p,x.id)}</td><td class="text-right">${entregado(p,x.id,'devolucion')}</td><td class="text-right font-black">${tiene(p,x.id)}</td></tr>`).join('');
    const debe=porEntregarme(p);
    const historial=movs().filter(m=>igual(m.persona,p)).slice().reverse().map(m=>`<li class="flex items-center gap-3 py-1.5 text-xs border-b border-slate-100"><span class="flex-1">${fechaTxt(m.fecha)} · ${m.tipo==='entrega'?'Le entregaste':'Te devolvió'} ${m.cantidad} de ${esc(nombre(m.productoId))}</span><button type="button" class="secondary-action" data-id="${esc(m.id)}" onclick="Manos.quitar(this.dataset.id)">Quitar</button></li>`).join('');
    abrirModal(p,`<div class="mn-acciones flex gap-2 justify-end mb-3">${boton('← Mensajeros','ver','')}${boton('Registrar devolución','devolver',p)}${boton('Entregar mercancía','entregar',p,BTN_DARK)}</div>
      <table class="mn-resumen w-full text-sm"><thead><tr class="text-[11px] text-slate-500 border-b border-slate-200"><th class="text-left py-2">Producto</th><th class="text-right">Entregado</th><th class="text-right">Vendido</th><th class="text-right">Devuelto</th><th class="text-right">Tiene</th></tr></thead><tbody>${filas}</tbody></table>
      <h4 class="font-black text-sm mt-6 mb-1">Dinero por entregarte: ${rd(sumBy(debe,v=>v.total))}</h4>
      ${debe.length?`<ul>${debe.map(v=>`<li class="flex items-center gap-3 py-2 border-b border-slate-100 text-sm"><span class="flex-1">${fechaTxt(v.fecha)} · ${esc(v.cliente||'Consumidor final')}</span><strong>${rd(v.total)}</strong><button type="button" class="secondary-action" data-id="${esc(v.id)}" onclick="Manos.recibi(this.dataset.id)">Recibí el dinero</button></li>`).join('')}</ul>`:'<p class="text-xs font-bold text-slate-500">No te debe nada.</p>'}
      ${historial?`<details class="mt-5"><summary class="text-xs font-black cursor-pointer">Entregas y devoluciones</summary><ul class="mt-2">${historial}</ul></details>`:''}`,'max-w-3xl');
  }
  let tipo='entrega',persona='';
  const disponibles=()=>state.catalogo.map(x=>({x,n:tipo==='entrega'?conmigo(x.id):Math.max(0,tiene(persona,x.id))})).filter(o=>o.n>0).sort((a,b)=>a.x.nombre.localeCompare(b.x.nombre,'es'));
  function formulario(){
    const lista=disponibles();
    if(!lista.length){showToast(tipo==='entrega'?'No tienes mercancía disponible para entregar.':persona+' no tiene mercancía que devolver.','info');return;}
    const filas=lista.map(({x,n})=>`<tr class="border-b border-slate-100"><td class="py-2 font-bold"><label for="mn-${esc(x.id)}">${esc(x.nombre)}</label></td><td class="text-right text-slate-500">${n}</td><td class="text-right pl-4"><input id="mn-${esc(x.id)}" data-id="${esc(x.id)}" type="number" min="0" max="${n}" step="1" placeholder="0" class="input-premium !w-24 !py-2 text-right"></td></tr>`).join('');
    abrirModal(tipo==='entrega'?'Entregar mercancía':'Devolución de '+persona,`<form id="mn-form" novalidate><div class="grid grid-cols-2 gap-4 mb-3">
      <label class="text-xs font-bold text-slate-500">Mensajero<input id="mn-persona" class="input-premium mt-1" list="mn-personas" maxlength="60" autocomplete="off" value="${esc(persona)}" ${tipo==='devolucion'?'readonly':''} placeholder="Nombre"><datalist id="mn-personas">${personas().map(p=>`<option value="${esc(p)}">`).join('')}</datalist></label>
      <label class="text-xs font-bold text-slate-500">Fecha<input id="mn-fecha" type="date" class="input-premium mt-1" max="${hoyISO()}" value="${hoyISO()}"></label></div>
      ${lista.length>6?'<input id="mn-buscar" type="search" class="input-premium mb-2" placeholder="Buscar producto" aria-label="Buscar producto" autocomplete="off">':''}
      <table class="w-full text-sm"><thead><tr class="text-[11px] text-slate-500 border-b border-slate-200"><th class="text-left py-2">Producto</th><th class="text-right">${tipo==='entrega'?'Tú tienes':'Tiene'}</th><th class="text-right">${tipo==='entrega'?'Le entregas':'Devuelve'}</th></tr></thead><tbody>${filas}</tbody></table>
      <div class="flex justify-end pt-4"><button type="submit" class="${BTN_DARK}">${tipo==='entrega'?'Registrar entrega':'Registrar devolución'}</button></div></form>`,'max-w-2xl');
    $id('mn-form').onsubmit=registrar;
    const buscar=$id('mn-buscar');
    if(buscar){
      buscar.addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault();});
      buscar.addEventListener('input',()=>{const q=buscar.value.trim().toLowerCase();$id('mn-form').querySelectorAll('tbody tr').forEach(tr=>tr.hidden=!tr.cells[0].textContent.toLowerCase().includes(q));});
    }
  }
  function registrar(e){
    e.preventDefault();
    let quien=$id('mn-persona').value.trim();const fecha=$id('mn-fecha').value;
    if(!quien)return showToast('Escribe el nombre del mensajero.','error');
    quien=personas().find(p=>igual(p,quien))||quien;
    if(!fecha||fecha>hoyISO())return showToast('Indica una fecha válida.','error');
    const nuevos=[];
    for(const i of e.target.querySelectorAll('input[data-id]')){
      if(i.value===''||i.value==='0')continue;
      const n=Number(i.value);
      if(!Number.isInteger(n)||n<0||n>Number(i.max))return showToast('Revisa la cantidad de '+nombre(i.dataset.id)+': máximo '+i.max+'.','error');
      nuevos.push({id:uid('MAN-'),persona:quien,productoId:i.dataset.id,cantidad:n,fecha,tipo,creadoEn:new Date().toISOString()});
    }
    if(!nuevos.length)return showToast('Indica al menos una cantidad.','error');
    if(!guardar([...movs(),...nuevos]))return;
    showToast(tipo==='entrega'?'Entrega registrada.':'Devolución registrada.');ficha(quien);
  }
  function entregar(p){tipo='entrega';persona=p||'';formulario();}
  function devolver(p){tipo='devolucion';persona=p;formulario();}
  function quitar(id){
    const m=movs().find(x=>x.id===id);if(!m)return;
    const n=tiene(m.persona,m.productoId);
    if(m.tipo==='entrega'&&n<m.cantidad)return showToast('No se puede quitar: parte de esa entrega ya se vendió o se devolvió.','error');
    if(!confirm('¿Quitar este registro?'))return;
    if(guardar(movs().filter(x=>x.id!==id)))ficha(m.persona);
  }
  function recibi(id){const v=state.ventas.find(x=>x.id===id);if(!v)return;Caja.cobrar(id,()=>ficha(v.mensajero));}

  function montar(){
    if(!activo){$id('inv-mensajeros')?.remove();return;}
    const pos=$id('pos-procesar');
    if(pos&&!$id('pos-origen')){
      const l=document.createElement('label');l.className='caja-campo';l.innerHTML='<span>Sale de</span><select id="pos-origen" class="input-premium"></select>';
      ($id('pos-cuenta')?.closest('.caja-campo')||pos).before(l);
      l.querySelector('select').addEventListener('change',cambiarOrigen);
    }
    pintarOrigen();
  }
  /* El carrito no se puede cobrar con más de lo que tiene quien entrega. */
  const base=posCheckoutIssue;
  posCheckoutIssue=function(){return base()||revisar(carritoPOS);};
  /* Lo que el POS ofrece es lo que tiene quien entrega. */
  const quedan=posRestante;
  posRestante=function(pid,...resto){
    const total=quedan(pid,...resto);if(!movs().length)return total;
    const p=origen(),enCarrito=sumBy(carritoPOS.filter(i=>i.productoId===pid),i=>i.cantidad);
    const suyo=p?Math.max(0,tiene(p,pid)):conmigo(pid,$id('vent-fecha').value||hoyISO());
    return Math.max(0,Math.min(total,suyo-enCarrito));
  };
  /* Un ajuste de salida no puede sacar lo que está en manos de otro. */
  const ajuste=guardarAjuste;
  guardarAjuste=function(e,tipo){
    const pid=$id('aj-producto').value,n=Number($id('aj-cant').value);
    if(tipo==='SALIDA'&&enLaCalle(pid)&&n>Math.max(0,stockDe(pid)-enLaCalle(pid))){e.preventDefault();return showToast('Tú tienes '+Math.max(0,stockDe(pid)-enLaCalle(pid))+' de '+nombre(pid)+'. Para sacar más, registra antes la devolución del mensajero.','error');}
    return ajuste.call(this,e,tipo);
  };
  /* Cada venta nueva vuelve a salir de lo mío: el origen no se queda puesto sin que se note. */
  const vender=handleVentaSubmit;
  handleVentaSubmit=function(...a){
    const antes=state.ventas.length,r=vender.apply(this,a),s=$id('pos-origen');
    if(s?.value&&state.ventas.length>antes){s.value='';cambiarOrigen();}
    return r;
  };
  const todo=renderAll;
  renderAll=function(...a){const r=todo.apply(this,a);pintarOrigen();return r;};
  montar();
  return {tiene,enLaCalle,conmigo,personas,venta,revisar,revisarOrden:(v,fecha)=>revisar(v.detalle||[],v.mensajero||'',fecha),ver,ficha,entregar,devolver,quitar,recibi,pintarOrigen};
})();
