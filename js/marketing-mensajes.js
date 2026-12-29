/* öken · Marketing (negocio principal): tipo de campaña, mensajes y costo por mensaje, y ventanas propias
   para crear subcampañas y registrar gastos. */
window.MktMensajes=(()=>{
  const principal=()=>businessTemplate!=='liquor';
  const campana=id=>state.campanas.find(c=>c.id===id);
  const actual=()=>campana($id('anuncio-campana-id').value);
  const porMensajes=c=>principal()&&c?.tipo==='mensajes';
  const rotulo='block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5 ml-1';
  function gastos(id){
    const ads=new Set(anunciosMarketing(id).map(a=>a.id));
    return gastosMarketing().filter(e=>e.campanaId===id||ads.has(e.anuncioId));
  }
  /* Solo entran los gastos que tienen mensajes anotados: así uno sin contar no encarece el promedio. */
  function cuenta(lista){
    const con=lista.filter(e=>Number.isInteger(e.mensajes)),mensajes=sumBy(con,e=>e.mensajes),costo=sumBy(con,costoCampana);
    const costoUSD=sumBy(con,e=>e.moneda==='USD'?e.monto_original??e.monto_usd:0);
    return {mensajes,costo,costoUSD,porMensajeUSD:mensajes>0?costoUSD/mensajes:null,porMensaje:mensajes>0?costo/mensajes:null,sinContar:lista.length-con.length};
  }
  const precio=x=>x.porMensaje==null?'—':formatoMarketing(x.porMensaje,x.porMensajeUSD);
  /* De cada 100 mensajes, cuántos terminaron en pedido. */
  const conversion=(pedidos,mensajes)=>mensajes>0?pctTxt(100*pedidos/mensajes):'—';
  // Tasas agregadas del período: las unidades no son personas y pueden superar 100 por cada 100 mensajes.
  const numero=n=>Number(n||0).toLocaleString('es-DO');
  function resumenConversion(lista,m){
    const x=cuenta(lista),known=lista.length>x.sinContar,complete=known&&!x.sinContar;
    return {mensajes:known?(x.sinContar?'≥ ':'')+numero(x.mensajes):'—',costo:precio(x),
      pedidos:numero(m.pedidos),unidades:numero(m.items),
      tasaPedidos:complete?conversion(m.pedidos,x.mensajes):'—',
      tasaUnidades:complete?conversion(m.items,x.mensajes):'—'};
  }
  function tarjetaConversion(label,value,rate,labelRate){
    return `<div class="mkt-conv-card"><span>${esc(label)}</span><div class="mkt-conv-value"><strong>${esc(value)}</strong>${rate!=null?`<span class="mkt-conv-rate" title="${esc(labelRate)}">${esc(rate)}</span>`:''}</div>${labelRate?`<small>${esc(labelRate)}</small>`:''}</div>`;
  }
  function bloqueConversion(lista,m,titulo='Mensajes y conversión',nota=true){
    const v=resumenConversion(lista,m);
    return `<section class="mkt-conv-panel" aria-label="${esc(titulo)}"><h4>${esc(titulo)}</h4><div class="mkt-conv-grid">${tarjetaConversion('Mensajes',v.mensajes)}${tarjetaConversion('Costo por mensaje',v.costo)}${tarjetaConversion('Pedidos',v.pedidos,v.tasaPedidos,'Pedidos por 100 mensajes')}${tarjetaConversion('Unidades',v.unidades,v.tasaUnidades,'Unidades por 100 mensajes')}</div>${nota?'<p class="mkt-conv-note">Ventas confirmadas atribuidas por cada 100 mensajes del período; no es una conversión individual verificada. Las unidades pueden superar el 100%.</p>':''}</section>`;
  }
  function globalConversion(campanas){
    const cs=campanas.filter(porMensajes);if(!cs.length)return '';
    const ids=new Set(cs.map(c=>c.id)),ads=new Set(cs.flatMap(c=>anunciosMarketing(c.id).map(a=>a.id)));
    const lista=gastosMarketing().filter(e=>ids.has(e.campanaId)||ads.has(e.anuncioId));
    const m=cs.reduce((a,c)=>{const x=calcularMetricasCampana(c.id);return {pedidos:a.pedidos+x.pedidos,items:a.items+x.items};},{pedidos:0,items:0});
    return bloqueConversion(lista,m,cs.length===campanas.length?'Mensajes y conversión':'Conversión · campañas de mensajes');
  }
  /* La subcampaña con el mensaje más barato, solo si hay con qué compararla. */
  function masBarata(c){
    const xs=anunciosAnaliticos(c.id).map(a=>({id:a.id,v:cuenta(gastos(c.id).filter(e=>e.anuncioId===a.id)).porMensaje})).filter(x=>x.v!=null).sort((a,b)=>a.v-b.v);
    return xs.length>1&&xs[0].v<xs[1].v?xs[0].id:null;
  }

  /* Tu costo por mensaje y conversión reales, para que el simulador no arranque en blanco. */
  function historial(){
    if(!principal())return null;
    const propias=campanasMarketing().filter(porMensajes);
    const x=cuenta(propias.flatMap(c=>gastos(c.id)));
    if(!(x.porMensaje>0))return null;
    const pedidos=sumBy(propias,c=>calcularMetricasCampana(c.id).pedidos);
    return {costoMensaje:Math.round(x.porMensaje*100)/100,conversion:pedidos?Math.min(100,Math.round(1000*pedidos/x.mensajes)/10):null};
  }

  /* ── Formulario de campaña: tipo ── */
  function preparar(c){
    if(!principal())return;
    if(!$id('campana-tipo')){
      const d=document.createElement('div');
      d.innerHTML=`<label class="${rotulo}" for="campana-tipo">Tipo de campaña</label><select id="campana-tipo" class="input-premium !py-3.5 !text-sm"><option value="general">General (solo gasto)</option><option value="mensajes">Mensajes (costo por mensaje)</option></select>`;
      $id('campana-objetivo').parentElement.after(d);d.className='col-span-1 md:col-span-2';
    }
    $id('campana-tipo').value=c?.tipo==='mensajes'?'mensajes':'general';
    ordenar(c);
  }
  /* El formulario entero a la vista: nombres cortos, sin el aviso largo y con el cursor en el nombre. */
  function ordenar(c){
    const form=$id('campana-id').form;form.classList.add('mkt-form');
    $id('campana-modal-title').textContent=c?'Editar campaña':'Nueva campaña';
    for(const [id,texto] of [['campana-nombre','Nombre'],['campana-objetivo','Objetivo'],['campana-estado','Estado'],['campana-horas','Horas de trabajo'],['campana-notas','Notas']]){
      const l=$id(id).parentElement.querySelector('label');if(l){l.textContent=texto;l.htmlFor=id;}
    }
    form.querySelector('button[type=submit]').lastChild.textContent=c?' Guardar cambios':' Crear campaña';
    $id('campana-notas').rows=2;
    setTimeout(()=>$id('campana-nombre').focus({preventScroll:true}),20);
  }
  function aplicar(obj){if(principal()&&$id('campana-tipo'))obj.tipo=$id('campana-tipo').value;return true;}

  /* ── Gasto: campo de mensajes ── */
  function leer(){
    if(window.OkenMeta?.metaLinked(actual())||!porMensajes(actual()))return {};
    const v=$id('iny-mensajes').value,n=Number(v);
    if(v===''||!Number.isInteger(n)||n<0){showToast('Escribe cuántos mensajes llegaron (puede ser 0).','error');return null;}
    return {mensajes:n};
  }
  function costoEscrito(){
    const monto=Number($id('iny-usd').value)||0,usd=$id('iny-moneda').value==='USD';
    const tasa=usd?(Number($id('iny-tasa').value)||window.Tasa?.actual()?.valor||0):1;
    return monto*tasa;
  }
  function calcular(){
    const caja=$id('iny-por-mensaje');if(!caja)return;
    const n=Number($id('iny-mensajes').value),total=costoEscrito();
    caja.textContent=n>0&&total>0?rd(total/n):'—';
  }

  /* ── Ventanas propias (en vez de desplegar dentro de la lista) ── */
  function ventana(id,titulo,form){
    const v=document.createElement('div');v.id=id;v.className='mkt-ventana';v.hidden=true;
    v.innerHTML=`<div class="mkt-ventana-caja rf-sub-form" role="dialog" aria-modal="true" aria-label="${titulo}"><div class="mkt-ventana-titulo"><h4>${titulo}</h4><button type="button" class="secondary-action" data-cerrar aria-label="Cerrar">×</button></div></div>`;
    v.firstElementChild.appendChild(form);
    v.addEventListener('click',e=>{if(e.target===v||e.target.closest('[data-cerrar]'))v.hidden=true;});
    $id('modal-anuncios').appendChild(v);
  }
  let editando=null;
  const cents=n=>Math.round(n*100)/100;
  function modoSubcampana(a){
    editando=a?.id||null;
    const v=$id('mkt-nueva'),titulo=a?'Editar subcampaña':'Nueva subcampaña';
    v.querySelector('h4').textContent=titulo;v.querySelector('[role=dialog]').setAttribute('aria-label',titulo);
    $id('anuncio-nombre').value=a?.nombre||'';$id('anuncio-estado').value=a?.estado||'Activa';
    v.querySelector('button[type=submit]').textContent=a?'Guardar cambios':'Crear subcampaña';
  }
  function guardarSubcampana(){if(window.OkenMeta?.automatico())return;
    const a=state.anuncios.find(x=>x.id===editando),nombre=$id('anuncio-nombre').value.trim();
    if(!a||!nombre)return showToast('Escribe el nombre de la subcampaña.','error');
    const antes={nombre:a.nombre,estado:a.estado};a.nombre=nombre;a.estado=$id('anuncio-estado').value;
    if(!persistir()){Object.assign(a,antes);return;}
    cerrar();renderAnunciosCampana(a.campanaId);renderCampanas();renderCampanasSelects();showToast('Subcampaña actualizada.');
  }
  function abrir(id,sub){if(window.OkenMeta?.automatico())return;
    const v=$id(id);if(!v)return;
    if(id==='mkt-nueva')modoSubcampana(state.anuncios.find(a=>a.id===sub));
    if(id==='mkt-gasto'){
      if(sub)$id('iny-anuncio').value=sub;
      const c=actual(),msj=porMensajes(c)&&!window.OkenMeta?.metaLinked(c);
      $id('iny-bloque-mensajes').hidden=!msj;$id('iny-mensajes').required=msj;calcular();
      if($id('iny-moneda').value==='USD'&&!$id('iny-tasa').value)syncMonedaGasto();
    }
    v.hidden=false;
    setTimeout(()=>v.querySelector(id==='mkt-gasto'?'#iny-usd':'input')?.focus(),30);
  }
  const cerrar=()=>document.querySelectorAll('.mkt-ventana').forEach(v=>v.hidden=true);
  function montar(){
    const modal=$id('modal-anuncios'),cuerpo=modal.querySelector('.overflow-y-auto');
    if($id('mkt-gasto'))return;
    const nueva=cuerpo.querySelector('form[onsubmit="handleCrearAnuncio(event)"]'),gasto=cuerpo.querySelector('form[onsubmit="handleInyeccionMarketing(event)"]');
    if(!nueva||!gasto)return;
    const plegados=[nueva.closest('details'),gasto.closest('details')];
    ventana('mkt-nueva','Nueva subcampaña',nueva);ventana('mkt-gasto','Registrar gasto',gasto);
    plegados.forEach(d=>d?.remove());
    nueva.querySelector('h4')?.parentElement.remove();gasto.querySelector(':scope>h4')?.remove();
    const bloque=document.createElement('div');bloque.id='iny-bloque-mensajes';bloque.className='mkt-mensajes';
    bloque.innerHTML=`<div><label class="${rotulo}" for="iny-mensajes">Mensajes recibidos</label><input type="number" id="iny-mensajes" min="0" step="1" placeholder="Ej: 40" class="input-premium !py-3 !text-sm"></div><div><span class="${rotulo}">Costo por mensaje</span><output id="iny-por-mensaje">—</output></div>`;
    gasto.firstElementChild.after(bloque);
    gasto.addEventListener('input',calcular);gasto.addEventListener('change',()=>setTimeout(calcular));
    const barra=document.createElement('div');barra.className='mkt-acciones';barra.hidden=!!window.OkenMeta?.automatico();
    barra.innerHTML='<button type="button" class="secondary-action" onclick="MktMensajes.abrir(\'mkt-nueva\')">+ Subcampaña</button><button type="button" class="rs-primary" onclick="MktMensajes.abrir(\'mkt-gasto\')">+ Registrar gasto</button>';
    modal.querySelector('h3').parentElement.querySelector('button').before(barra);
    ordenarGasto(gasto);ventanaEditar();
  }
  /* El concepto lo pone la campaña: aquí solo se elige dónde, cuánto, cuándo y de dónde sale. */
  function ordenarGasto(gasto){
    const etiqueta=id=>$id(id).closest('label'),rejilla=document.createElement('div');rejilla.className='mkt-gasto-orden';
    const bloqueDe=(clase,texto,control)=>{const d=document.createElement('label');d.className=clase;d.innerHTML=`<span>${texto}</span>`;d.appendChild(control);return d;};
    const concepto=$id('iny-concepto');concepto.required=false;concepto.type='hidden';gasto.appendChild(concepto);
    const sobra=[...gasto.querySelectorAll(':scope>div')].filter(d=>d.contains($id('iny-anuncio'))||d.contains($id('iny-fecha')));
    const fecha=etiqueta('iny-fecha'),caja=etiqueta('iny-cuenta'),proveedor=$id('iny-proveedor').closest('.flex').parentElement;
    rejilla.append(bloqueDe('mkt-ancho','Campaña / subcampaña',$id('iny-anuncio')),bloqueDe('','Moneda',$id('iny-moneda')),bloqueDe('','Monto',$id('iny-usd')),bloqueDe('mkt-tasa','Tasa del dólar',$id('iny-tasa')),fecha);
    if(caja)rejilla.append(caja);
    const mensajes=$id('iny-bloque-mensajes');mensajes.classList.add('mkt-ancho');proveedor.classList.add('mkt-ancho');
    rejilla.append(mensajes,proveedor);
    sobra.forEach(d=>d.remove());gasto.querySelector(':scope>p')?.remove();
    gasto.prepend(rejilla);
  }

  /* ── Historial: el lápiz corrige el monto y la tasa del dólar ── */
  let corrigiendo=null;
  function ventanaEditar(){
    const f=document.createElement('form');
    f.innerHTML=`<p id="mke-que"></p><div class="mkt-gasto-orden"><label><span id="mke-rotulo">Monto</span><input type="number" id="mke-monto" required min="0.01" step="0.01" class="input-premium !py-3"></label><label class="mke-usd"><span>Tasa del dólar</span><input type="number" id="mke-tasa" min="1" step="0.01" placeholder="Automática" class="input-premium !py-3"></label></div><p id="mke-total"></p><p id="mke-cierre"></p><button type="submit" class="rs-primary">Guardar cambios</button>`;
    f.addEventListener('input',totalEditado);f.onsubmit=e=>{e.preventDefault();guardarGasto();};
    ventana('mkt-editar','Corregir gasto',f);
  }
  const tasaEscrita=()=>Number($id('mke-tasa').value)||window.Tasa?.actual()?.valor||0;
  function totalEditado(){
    const e=corrigiendo;if(!e)return;
    const n=Number($id('mke-monto').value)||0,usd=e.moneda==='USD'&&e.monto_usd>0;
    $id('mke-total').textContent=usd&&n>0?'= '+rd(n*tasaEscrita()):'';
  }
  function editarGasto(id){if(window.OkenMeta?.automatico())return;
    const e=state.egresos.find(x=>x.id===id);if(!e)return;corrigiendo=e;
    const usd=e.monto_usd>0,v=$id('mkt-editar'),camp=actual();
    $id('mke-que').textContent=e.fecha.slice(0,10).split('-').reverse().join('/')+' · '+e.concepto;
    $id('mke-rotulo').textContent=usd?'Monto en US$':'Monto en RD$';
    $id('mke-monto').value=usd?e.monto_usd:e.monto;$id('mke-tasa').value=usd?e.tasa_usd||cents(e.monto/e.monto_usd):'';
    v.querySelector('.mke-usd').hidden=!usd;
    const cierre=camp?.cierres?.find(x=>x.gastos.includes(e.id))||camp?.cierre;
    $id('mke-cierre').textContent=usd&&cierre?'Campaña cerrada: en sus resultados cuenta el dólar de cierre, '+rd(cierre.tasa)+'.':'';
    totalEditado();v.hidden=false;setTimeout(()=>$id('mke-monto').select(),30);
  }
  /* La cuenta o la tarjeta deben aguantar el monto nuevo. */
  function alcanza(e,dop,usd){
    if(e.caja){
      const c=cuentasBal().find(x=>x.id===e.caja);
      if(c&&e.fecha>=c.fecha&&!cuentaMovValido({...c,movimientos:(c.movimientos||[]).filter(m=>m.id!=='CAJA-E-'+e.id)},[{tipo:'EGRESO',monto:dop,fecha:e.fecha.slice(0,10),creadoEn:e.creadoEn||new Date().toISOString()}]))return 'Fondos insuficientes en la cuenta de la que salió.';
    }
    if(e.tarjeta){
      const d=(state.balance.pasivos||[]).find(x=>(x.movimientos||[]).some(m=>m.id==='CAJA-E-'+e.id));
      if(d){
        const enUS=d.moneda==='USD',valor=m=>(enUS?m.usd:m.capital)||0,mio=d.movimientos.find(m=>m.id==='CAJA-E-'+e.id),nuevo=enUS?usd:dop;
        const debe=sumBy(d.movimientos,m=>m.tipo==='PAGO'?-valor(m):valor(m)),queda=cents(debe-valor(mio)+nuevo),limite=enUS?d.usd.limite:Number(VivePasivos.vigente(d,hoyISO())?.reglas?.limite)||0;
        if(queda<0)return 'Ya se pagó más que eso en la tarjeta.';
        if(limite&&nuevo>valor(mio)&&queda>limite)return 'No alcanza el disponible de la tarjeta.';
      }
    }
    return '';
  }
  function guardarGasto(){
    const e=corrigiendo,n=Number($id('mke-monto').value);if(!e)return;
    const usd=e.monto_usd>0,tasa=usd?tasaEscrita():1,dop=cents(n*tasa);
    if(!(n>0)||!(tasa>0)||!(dop>0))return showToast('Escribe el monto y la tasa.','error');
    const problema=alcanza(e,dop,usd?cents(n):0);if(problema)return showToast(problema,'error');
    const antes={...e};
    e.monto=dop;e.monto_original=cents(n);if(usd){e.monto_usd=cents(n);e.tasa_usd=cents(tasa);}
    if(!persistir()){Object.assign(e,antes);return;}
    cerrar();updateMonthFilterOptions();renderAll();renderAnunciosCampana($id('anuncio-campana-id').value);showToast('Gasto actualizado: '+rd(dop));
  }
  function borrarGasto(id){if(window.OkenMeta?.automatico())return;
    const antes=state.egresos.length;eliminarEgreso(id);
    if(state.egresos.length<antes){const camp=$id('anuncio-campana-id').value;renderCampanas();renderAnunciosCampana(camp);}
  }
  /* Historial: sin la columna «Concepto» (repetía la campaña) y con el lápiz al final. */
  function ordenarHistorial(){
    const t=$id('campana-gastos-historial').querySelector('table');if(!t)return;
    const cab=t.tHead.rows[0],vacia=t.tBodies[0].rows[0]?.cells.length===1;
    cab.cells[2].remove();cab.appendChild(document.createElement('th'));
    if(vacia){t.tBodies[0].rows[0].cells[0].colSpan=cab.cells.length;return;}
    const registros=new Map(gastosMarketing().map(e=>[e.id,e]));
    for(const tr of [...t.tBodies[0].rows]){
      const id=tr.cells[0].querySelector('p')?.textContent,e=registros.get(id);
      /* Lo borrado ya no se lista; queda guardado aparte como anulado y no suma. */
      if(!e){tr.remove();continue;}
      tr.cells[2].remove();
      if(e?.monto_usd>0){const n=e.metaSincronizado?(e.metaMontoLiquidado?(e.metaMontoPendiente?'Tasa mixta (pagada/estimada)':'Tasa pagada'):'Tasa estimada'):'a';tr.cells[2].insertAdjacentHTML('beforeend',`<p class="mkt-tasa-nota">${n} ${formatMoney(e.tasa_usd||cents(e.monto/e.monto_usd))}</p>`);}
      const td=document.createElement('td');td.className='money';
      if(e.metaSincronizado){td.textContent='Meta';}else{const b=document.createElement('button');b.type='button';b.className='secondary-action mkt-lapiz';b.innerHTML='<i data-lucide="pencil" class="w-4 h-4"></i>';b.title='Corregir monto y tasa';b.setAttribute('aria-label','Corregir gasto del '+e.fecha.slice(0,10));b.onclick=()=>editarGasto(e.id);td.appendChild(b);
        const z=document.createElement('button');z.type='button';z.className='secondary-action mkt-zafacon';z.innerHTML='<i data-lucide="trash-2" class="w-4 h-4"></i>';z.title='Borrar gasto';z.setAttribute('aria-label','Borrar gasto del '+e.fecha.slice(0,10));z.onclick=()=>borrarGasto(e.id);td.appendChild(z);}
      tr.appendChild(td);
    }
    if(!t.tBodies[0].rows.length)t.tBodies[0].innerHTML=`<tr><td colspan="${cab.cells.length}" class="text-center">Sin gastos registrados.</td></tr>`;
    window.lucide?.createIcons();
  }

  /* ── Lo que se ve en el gestor ── */
  function celda(tr,texto,antes){const td=document.createElement('td');td.className='money';td.dataset.msj='1';td.textContent=texto;tr.insertBefore(td,antes);}
  function pintar(id){
    const c=campana(id),msj=porMensajes(c),lista=gastos(id);
    /* subcampañas */
    const tabla=$id('anuncios-body').closest('table'),cab=tabla.querySelector('thead tr');
    cab.querySelectorAll('[data-msj]').forEach(x=>x.remove());
    if(msj)for(const t of ['Mensajes','Costo/mensaje','Pedidos · %','Unidades · %']){const th=document.createElement('th');th.className='money';th.dataset.msj='1';th.textContent=t;cab.insertBefore(th,cab.lastElementChild);}
    const subs=anunciosAnaliticos(id).slice().reverse(),barata=msj?masBarata(c):null;
    [...$id('anuncios-body').rows].forEach((tr,i)=>{
      if(tr.cells.length===1){tr.cells[0].colSpan=cab.cells.length;return;}
      const a=subs[i];if(!a)return;
      const acciones=tr.lastElementChild;
      if(a.id===barata){const s=document.createElement('span');s.className='mkt-barata';s.textContent='Mensaje más barato';tr.cells[0].appendChild(s);}
      if(msj){const v=resumenConversion(lista.filter(e=>e.anuncioId===a.id),calcularMetricasAnuncio(a.id));for(const x of [v.mensajes,v.costo,v.pedidos+' · '+v.tasaPedidos,v.unidades+' · '+v.tasaUnidades])celda(tr,x,acciones);}
      if(window.OkenMeta?.automatico())return;
      const b=document.createElement('button');b.type='button';b.className='secondary-action mkt-gasto-sub';b.textContent='+ Gasto';
      b.setAttribute('aria-label','Registrar gasto en '+a.nombre);b.onclick=()=>abrir('mkt-gasto',a.id);
      const ed=document.createElement('button');ed.type='button';ed.className='secondary-action mkt-editar-sub';ed.textContent='Editar';
      ed.setAttribute('aria-label','Editar '+a.nombre);ed.onclick=()=>abrir('mkt-nueva',a.id);
      (acciones.firstElementChild?.tagName==='DIV'?acciones.firstElementChild:acciones).prepend(b,ed);
    });
    /* totales */
    $id('mkt-msj-kpis')?.remove();
    if(msj){
      const d=document.createElement('div');d.id='mkt-msj-kpis';d.className='mkt-conv-host';
      d.innerHTML=bloqueConversion(lista,calcularMetricasCampana(id));
      const arriba=$id('rf-sub-kpis');arriba?arriba.after(d):$id('modal-anuncios').querySelector('.overflow-y-auto').prepend(d);
    }
    /* historial: los mensajes se pueden anotar o corregir después */
    const hist=$id('campana-gastos-historial').querySelector('table');if(!hist||!msj)return;
    const th=document.createElement('th');th.className='money';th.textContent='Mensajes';hist.tHead.rows[0].appendChild(th);
    for(const tr of hist.tBodies[0].rows){
      if(tr.cells.length===1)continue;
      const ref=tr.cells[0].querySelector('p')?.textContent,e=lista.find(x=>x.id===ref),td=document.createElement('td');td.className='money';
      if(e?.metaSincronizado){td.textContent=String(e.mensajes??0);}else if(e){const inp=document.createElement('input');inp.type='number';inp.min='0';inp.step='1';inp.className='mkt-msj-campo';inp.value=e.mensajes??'';inp.setAttribute('aria-label','Mensajes de '+e.concepto);inp.onchange=()=>anotar(e.id,inp.value,id);td.appendChild(inp);}
      tr.appendChild(td);
    }
  }
  function anotar(gasto,valor,id){if(window.OkenMeta?.automatico())return;
    const e=state.egresos.find(x=>x.id===gasto),n=Number(valor);if(!e)return;
    if(valor!==''&&(!Number.isInteger(n)||n<0)){showToast('Los mensajes deben ser un número entero.','error');return renderAnunciosCampana(id);}
    const antes=e.mensajes;if(valor==='')delete e.mensajes;else e.mensajes=n;
    if(!persistir()){if(antes===undefined)delete e.mensajes;else e.mensajes=antes;return;}
    renderAnunciosCampana(id);renderCampanas();
  }
  function linea(c,m){
    if(!porMensajes(c))return '';
    const v=resumenConversion(gastos(c.id),m||calcularMetricasCampana(c.id));
    return `<p class="mkt-msj-linea">${v.mensajes} mensajes · ${v.costo} c/u</p><p class="mkt-msj-linea">${v.pedidos} pedidos (${v.tasaPedidos}) · ${v.unidades} unidades (${v.tasaUnidades})</p>`;
  }

  /* Reporte: mensajes, conversión y dólar de cierre. */
  function reporte(id){
    const c=campana(id),panel=$id('rf-report-layout');if(!c||!panel)return;
    const seccion=panel.querySelector('.rf-panel');if(!seccion)return;
    seccion.insertAdjacentHTML('beforebegin',window.CierreCampana?.resumen(c)||'');
    if(!porMensajes(c))return;
    const lista=gastos(id),m=calcularMetricasCampana(id);
    seccion.insertAdjacentHTML('beforebegin',bloqueConversion(lista,m));
    const tabla=[...panel.querySelectorAll('table')].pop();if(!tabla)return;
    for(const t of ['Mensajes','Costo/mensaje','Pedidos · %','Unidades · %']){const th=document.createElement('th');th.className='money';th.textContent=t;tabla.tHead.rows[0].appendChild(th);}
    const subs=anunciosAnaliticos(id);
    [...tabla.tBodies[0].rows].forEach((tr,i)=>{
      if(tr.cells.length===1){tr.cells[0].colSpan=tabla.tHead.rows[0].cells.length;return;}
      const a=subs[i];if(!a)return;
      const v=resumenConversion(lista.filter(e=>e.anuncioId===a.id),calcularMetricasAnuncio(a.id));
      for(const [value,rate] of [[v.mensajes],[v.costo],[v.pedidos,v.tasaPedidos],[v.unidades,v.tasaUnidades]]){const td=document.createElement('td');td.className='money mkt-conv-cell';td.textContent=value;if(rate!=null){const span=document.createElement('small');span.textContent=rate;td.appendChild(span);}tr.appendChild(td);}
      [...tr.cells].forEach((td,j)=>td.dataset.label=tabla.tHead.rows[0].cells[j].textContent);
    });
  }

  /* En el negocio principal, a las subcampañas se les llama «anuncios». Solo cambia lo que se lee. */
  const FRASES=[[/\b(N|n)ueva subcampaña/g,'$1uevo anuncio'],[/\bLa subcampaña/g,'El anuncio'],[/\bla subcampaña/g,'el anuncio'],[/\buna subcampaña válida/g,'un anuncio válido'],
    [/Subcampaña histórica/g,'Anuncio histórico'],[/Subcampaña (actualizad|cread)a/g,'Anuncio $1o'],[/Subcampaña/g,'Anuncio'],[/subcampaña/g,'anuncio'],[/SUBCAMPAÑA/g,'ANUNCIO']];
  const decir=t=>FRASES.reduce((x,[de,a])=>x.replace(de,a),t),tiene=t=>/subcampaña/i.test(t||'');
  const ATRIBUTOS=['placeholder','aria-label','title','data-label'];
  function renombrar(nodo){
    if(nodo.nodeType===3){if(tiene(nodo.nodeValue))nodo.nodeValue=decir(nodo.nodeValue);return;}
    if(nodo.nodeType!==1||/^(SCRIPT|STYLE|TEXTAREA)$/.test(nodo.tagName))return;
    for(const a of ATRIBUTOS){const v=nodo.getAttribute(a);if(tiene(v))nodo.setAttribute(a,decir(v));}
    for(const hijo of nodo.childNodes)renombrar(hijo);
  }
  function llamarAnuncios(){
    renombrar(document.body);
    new MutationObserver(cambios=>{for(const c of cambios){if(c.type==='childList')c.addedNodes.forEach(renombrar);else renombrar(c.target);}})
      .observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATRIBUTOS});
  }

  addEventListener('load',()=>{
    if(!principal())return;
    llamarAnuncios();
    const pintarBase=renderAnunciosCampana;
    renderAnunciosCampana=function(id){const r=pintarBase.apply(this,arguments);montar();pintar(id);ordenarHistorial();return r;};
    const gastar=handleInyeccionMarketing;
    handleInyeccionMarketing=function(e){const n=state.egresos.length;gastar.apply(this,arguments);if(state.egresos.length>n){$id('iny-mensajes').value='';cerrar();}};
    const verReporte=abrirModalReporteCampana;
    abrirModalReporteCampana=function(id){const r=verReporte.apply(this,arguments);reporte(id);return r;};
    const crear=handleCrearAnuncio;
    handleCrearAnuncio=function(e){if(window.OkenMeta?.automatico()){e.preventDefault();return;}if(editando){e.preventDefault();return guardarSubcampana();}const n=state.anuncios.length;crear.apply(this,arguments);if(state.anuncios.length>n)cerrar();};
    const cerrarGestor=cerrarModalAnuncios;
    cerrarModalAnuncios=function(){cerrar();return cerrarGestor.apply(this,arguments);};
    /* Escape cierra primero la ventanita, no todo el gestor. */
    addEventListener('keydown',e=>{if(e.key==='Escape'&&document.querySelector('.mkt-ventana:not([hidden])')){e.stopImmediatePropagation();e.preventDefault();cerrar();}},true);
  });
  return Object.freeze({preparar,aplicar,leer,linea,abrir,cuenta,historial,porMensajes,resumenConversion,bloqueConversion,globalConversion,gastos});
})();
