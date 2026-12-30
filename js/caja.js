/* Dinero: las ventas, gastos y compras mueven las cuentas.
   Cada registro nuevo guarda su cuenta en `caja`; los movimientos se derivan de los registros al guardar,
   así que anular o eliminar también los revierte. Los registros anteriores (sin `caja`) no se tocan. */
window.Caja=(()=>{
  const dia=f=>String(f||'').slice(0,10);
  const cuenta=id=>cuentasBal().find(c=>c.id===id);
  // La contraentrega entra al confirmar el cobro; las demás ventas, en la fecha de la venta.
  const contra=v=>!!v.mensajero||[v.metodoPago,v.tipoEntrega].some(x=>String(x||'').toLowerCase()==='contraentrega');
  const fechaCobro=v=>contra(v)?dia(state.resumenEjecutivo?.cobros?.[v.id]?.fecha):ventaPendiente(v)?'':v.is_agendada?fechaEntregaDe(v):dia(v.fecha);

  /* La misma regla que «Por cobrar» del Resumen: contraentregas sin confirmar a la fecha de corte.
     Las ya entregadas antes de que existiera la confirmación de cobros se dan por cobradas. */
  function porCobrar(corte){
    const desde=state.resumenEjecutivo?.desdeCobros||hoyISO();
    const pendiente=v=>contra(v)&&!pendienteAl(v,corte)&&dia(v.fecha)<=corte&&!(fechaCobro(v)&&fechaCobro(v)<=corte)&&
      (v.caja||v.mensajero||agendaEstado(v)!=='Entregada'||dia(v.fecha_entrega||v.fecha)>=desde);
    return [...(state.ventas||[]),...(state.ventasAnuladas||[]).filter(v=>dia(v.fecha_anulacion)>corte)].filter(pendiente);
  }
  function cobrar(id,alConfirmar){return Resumen.cobrar(id,alConfirmar);}

  /* Negocio principal: un gasto también puede salir de una tarjeta de crédito y queda como consumo en ella. */
  const tarjetas=()=>businessTemplate==='liquor'?[]:(state.balance?.pasivos||[]).filter(d=>d.tipo==='Tarjeta de crédito'&&d.moneda!=='USD');
  const enDolar=d=>(state.balance?.pasivos||[]).find(x=>x.moneda==='USD'&&x.principalTarjeta===d.id);
  const limite=d=>Number(VivePasivos.vigente(d,hoyISO())?.reglas?.limite)||0;
  const disponible=d=>Math.max(0,cents(limite(d)-saldoDeuda(d)));
  function consumos(){
    const m=new Map();
    for(const e of state.egresos||[]){
      if(!e.tarjeta||!(Number(e.monto)>0))continue;
      const d=(state.balance?.pasivos||[]).find(x=>x.id===e.tarjeta),u=d&&e.moneda==='USD'&&Number(e.monto_usd)>0?enDolar(d):null,dest=u||d,fecha=dia(e.fecha);
      if(!dest||fecha<dest.fecha)continue;
      m.set('CAJA-E-'+e.id,{cid:dest.id,mov:{id:'CAJA-E-'+e.id,tipo:'CARGO',capital:cents(e.monto),interes:0,...(u?{usd:cents(e.monto_usd),tasaCambio:Number(e.tasa_usd)}:{}),fecha,concepto:e.concepto,refTipo:'caja',refId:'E-'+e.id,creadoEn:e.creadoEn||fecha+'T12:00:00.000Z'}});
    }
    return m;
  }

  function deseados(){
    const m=new Map();
    const poner=(clave,cid,tipo,monto,fecha,concepto,creadoEn)=>{
      const c=cuenta(cid);if(!c||!fecha||fecha<c.fecha||!(Number(monto)>0))return;
      m.set('CAJA-'+clave,{cid,mov:{id:'CAJA-'+clave,tipo,monto:cents(monto),fecha,concepto,refTipo:'caja',refId:clave,creadoEn:creadoEn||fecha+'T12:00:00.000Z'}});
    };
    const venta=v=>{if(v.caja)poner('V-'+v.id,v.caja,'INGRESO',v.total,fechaCobro(v),'Venta · '+v.id,v.creadoEn);};
    (state.ventas||[]).forEach(venta);
    (state.ventasAnuladas||[]).forEach(v=>{venta(v);if(v.caja&&fechaCobro(v))poner('VA-'+v.id,v.caja,'EGRESO',v.total,dia(v.fecha_anulacion),'Devolución · venta anulada '+v.id,v.anuladaEn);});
    (state.egresos||[]).forEach(e=>{if(e.caja)poner('E-'+e.id,e.caja,'EGRESO',e.monto,dia(e.fecha),e.concepto,e.creadoEn);});
    return m;
  }
  /* Ajusta las cuentas a los registros. Devuelve cómo deshacerlo si el guardado falla. */
  function sincronizar(){
    if(!state.balance?.cuentas)return ()=>{};
    const quiero=deseados(),previas=[];
    for(const c of cuentasBal()){
      const actuales=c.movimientos||[],mias=actuales.filter(x=>x.refTipo==='caja');
      const nuevas=[...quiero.values()].filter(x=>x.cid===c.id).map(x=>{const y=mias.find(a=>a.id===x.mov.id);return y&&y.monto===x.mov.monto&&y.fecha===x.mov.fecha&&y.tipo===x.mov.tipo&&y.concepto===x.mov.concepto?y:x.mov;});
      if(nuevas.length===mias.length&&nuevas.every(x=>mias.includes(x)))continue;
      previas.push([c,c.movimientos]);
      c.movimientos=[...actuales.filter(x=>x.refTipo!=='caja'),...nuevas];
    }
    const cargos=consumos();
    for(const d of state.balance.pasivos||[]){
      const actuales=d.movimientos||[],mias=actuales.filter(x=>x.refTipo==='caja');
      const nuevas=[...cargos.values()].filter(x=>x.cid===d.id).map(x=>{const y=mias.find(a=>a.id===x.mov.id);return y&&y.capital===x.mov.capital&&y.usd===x.mov.usd&&y.fecha===x.mov.fecha&&y.concepto===x.mov.concepto?y:x.mov;});
      if(nuevas.length===mias.length&&nuevas.every(x=>mias.includes(x)))continue;
      previas.push([d,d.movimientos]);
      d.movimientos=[...actuales.filter(x=>x.refTipo!=='caja'),...nuevas];
    }
    return ()=>previas.forEach(([c,ms])=>c.movimientos=ms);
  }

  const puede=(cid,tipo,monto,fecha)=>{const c=cuenta(cid);return !!c&&cuentaMovValido(c,[{tipo,monto:cents(monto),fecha,creadoEn:new Date().toISOString()}]);};
  /* Para gastos y compras: devuelve {caja} o null (con aviso) si falta la cuenta o no alcanza. */
  function conTarjeta(id,selector,monto,fecha,detalle){
    const d=tarjetas().find(x=>x.id===id),no=t=>{showToast(t,'error');$id(selector)?.focus();return null;};
    if(!d)return no('Elige de dónde sale el dinero.');
    const esUsd=detalle?.moneda==='USD'||(selector==='iny-cuenta'&&$id('iny-moneda')?.value==='USD');
    const u=esUsd?enDolar(d):null;
    if(fecha<(u||d).fecha)return no('La tarjeta se registró después de esa fecha.');
    if(u){
      const usd=Number(detalle?.montoOriginal??$id('iny-usd')?.value)||0,debe=cents(sumBy(u.movimientos||[],m=>m.tipo==='PAGO'?-(m.usd||0):(m.usd||0)));
      if(usd>cents(u.usd.limite-debe))return no('No alcanza el disponible en dólares de esa tarjeta.');
    }else if(limite(d)&&cents(monto)>disponible(d))return no('No alcanza el disponible de esa tarjeta.');
    return {tarjeta:d.id,metodoPago:'Tarjeta de crédito'};
  }
  function pago(selector,monto,fecha,detalle){
    if(!cuentasBal().length&&!tarjetas().length)return {};
    const cid=$id(selector)?.value;
    if(cid?.startsWith('TJ:'))return conTarjeta(cid.slice(3),selector,monto,fecha,detalle);
    if(!cid){showToast('Elige de qué cuenta sale el dinero.','error');$id(selector)?.focus();return null;}
    if(!puede(cid,'EGRESO',monto,fecha)){showToast('Fondos insuficientes en esa cuenta en la fecha indicada, o la cuenta se abrió después.','error');return null;}
    return {caja:cid};
  }
  function venta(){const cid=$id('pos-cuenta')?.value;return cid?{caja:cid}:{};}
  function puedeAnular(v){return !v.caja||!fechaCobro(v)||!cuenta(v.caja)||puede(v.caja,'EGRESO',v.total,hoyISO());}
  const nombre=id=>cuenta(id)?.nombre||'';

  const guardada=k=>{try{return localStorage.getItem(k)||'';}catch(e){return '';}};
  const recordar=(k,v)=>{try{localStorage.setItem(k,v);}catch(e){}};
  const selectores=[['pos-cuenta','oken_cuenta_cobro',''],['egre-cuenta','oken_cuenta_pago','Elige la cuenta'],['iny-cuenta','oken_cuenta_pago','Elige la cuenta'],['meta-liq-cuenta','oken_cuenta_pago','Elige la cuenta']];
  function pintar(){
    const cs=cuentasBal();
    for(const [sel,clave,vacio] of selectores){
      const s=$id(sel);if(!s)continue;
      const antes=s.value||guardada(clave);
      s.innerHTML=(vacio?`<option value="">${vacio}</option>`:'')+cs.map(c=>`<option value="${esc(c.id)}">${esc(c.nombre)} · ${rd(saldoCuenta(c))}</option>`).join('');
      const tj=sel==='pos-cuenta'?[]:tarjetas();
      if(tj.length)s.insertAdjacentHTML('beforeend',`<optgroup label="Tarjetas de crédito">${tj.map(d=>`<option value="TJ:${esc(d.id)}">${esc(d.nombre)}${d.entidad?' · '+esc(d.entidad):''}${limite(d)?' · disponible '+rd(disponible(d)):''}</option>`).join('')}</optgroup>`);
      s.value=[...s.options].some(o=>o.value===antes)?antes:vacio?(cs.length===1&&!tj.length?cs[0].id:''):(cs.find(c=>/caja/i.test(c.tipo+' '+c.nombre))||cs[0])?.id||'';
      s.closest('.caja-campo').hidden=!cs.length&&!tj.length;
    }
  }
  function campo(sel,clave,texto){
    const l=document.createElement('label');l.className='caja-campo';
    l.innerHTML=`<span>${texto}</span><select id="${sel}" class="input-premium"></select>`;
    l.querySelector('select').addEventListener('change',e=>recordar(clave,e.target.value));
    return l;
  }
  function montar(){
    const pos=$id('pos-procesar');if(pos&&!$id('pos-cuenta'))pos.before(campo('pos-cuenta','oken_cuenta_cobro','El dinero entra en'));
    const fecha=$id('egre-fecha');
    if(fecha&&!$id('egre-cuenta')){
      const c=campo('egre-cuenta','oken_cuenta_pago','Sale de la cuenta');fecha.closest('.grid').after(c);
      const credito=$id('compra-credito'),tipo=$id('egre-tipo-registro');
      const ver=()=>{c.classList.toggle('caja-oculto',!!credito?.checked&&tipo.value==='INVENTARIO');};
      $id('form-egreso').addEventListener('change',ver);$id('form-egreso').addEventListener('click',()=>setTimeout(ver));
    }
    const iny=$id('iny-fecha');if(iny&&!$id('iny-cuenta'))iny.closest('.grid').append(campo('iny-cuenta','oken_cuenta_pago','Sale de la cuenta'));
    pintar();
  }
  /* No se quita un gasto de tarjeta si ese consumo ya fue pagado: la deuda quedaría en negativo. */
  function pagado(id){
    const d=(state.balance?.pasivos||[]).find(x=>(x.movimientos||[]).some(m=>m.id==='CAJA-E-'+id));
    if(!d)return false;
    const valor=m=>(d.moneda==='USD'?m.usd:m.capital)||0,mio=d.movimientos.find(m=>m.id==='CAJA-E-'+id);
    if(cents(sumBy(d.movimientos,m=>m.tipo==='PAGO'?-valor(m):valor(m))-valor(mio))>=0)return false;
    showToast('Ese consumo ya se pagó en la tarjeta; no se puede eliminar.','error');return true;
  }
  addEventListener('load',()=>{
    const quitar=eliminarRegistro;
    eliminarRegistro=function(tipo,id){if(tipo==='EGRESO'&&pagado(id))return;return quitar.apply(this,arguments);};
    // Las listas de cuentas se ponen al día al entrar, aunque los datos hayan cambiado sin un guardado.
    const ir=navigate;
    navigate=function(){const r=ir.apply(this,arguments);try{pintar();}catch(e){console.warn('Actualización visual de cuentas',e);}return r;};
    const borrar=eliminarEgreso;
    eliminarEgreso=function(id){if(pagado(id))return;return borrar.apply(this,arguments);};
  });
  return {sincronizar,pago,venta,puedeAnular,nombre,pintar,montar,porCobrar,cobrar,contra};
})();
Caja.montar();
