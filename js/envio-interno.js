/* öken · Envío (negocio principal): cuánto le pagaste de verdad al mensajero.
   Lo cobrado al cliente ya es ingreso de la venta; lo pagado queda como gasto de logística.
   La diferencia es lo que ganas (o pones) en ese envío. Nada de esto sale en la factura.
   El gasto se quita solo si la venta se anula o la entrega se cancela. */
window.EnvioInterno=(()=>{
  const activo=()=>businessTemplate!=='liquor';
  const cents=n=>Math.round(n*100)/100;
  const CATEGORIA='Gastos de logística';
  const conEnvio=()=>!!$id('vent-has-agenda')?.checked&&$id('vent-tipo-entrega').value!=='Pickup';
  const campo=()=>$id('vent-envio-pagado');
  const local=()=>activo()&&!$id('vent-has-agenda')?.checked&&$id('vent-envio')?.value==='No';
  const campoLocal=()=>$id('vent-costo-local');
  const costoLocal=()=>campoLocal()?.value===''||!campoLocal()?0:Number(campoLocal().value);
  const valido=n=>Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER/100;
  const requiereCostoLocal=v=>activo()&&!!v?.is_agendada&&Territorio.shipment(v)===false;
  function syncLocal(){const wrap=$id('vent-costo-local-wrap'),input=campoLocal();if(!wrap||!input)return;const visible=local();wrap.hidden=!visible;input.disabled=!visible;}
  const cobrado=()=>Math.max(0,Number($id('vent-costo-envio')?.value)||0);
  /* Vacío: se le pagó lo mismo que se cobró. */
  const escrito=()=>campo()?.value===''||!campo()?cobrado():Number(campo().value);
  const problema=()=>local()&&!valido(costoLocal())?'Indica un costo de entrega válido.':activo()&&conEnvio()&&!valido(escrito())?'Indica un importe válido para el mensajero.':'';
  /* Lo pagado en una orden; las de antes guardaban solo lo puesto de más. */
  const pagado=v=>v.pagoMensajero??(v.envioAdicional>0?cents((Number(v.costoEnvio)||0)+v.envioAdicional):0);
  /* Un importe previamente registrado (incluido cero) es diferente de uno sin registrar. */
  const montoRegistrado=v=>v&&(v.pagoMensajero!=null||v.envioAdicional>0)&&Number.isFinite(Number(pagado(v)))?Number(pagado(v)):null;
  /* Cambia el importe de la misma venta; el llamador conserva el registro completo en una sola operación. */
  function aplicarPago(v,importe){
    const n=cents(Number(importe));if(!v||importe===''||importe==null||!Number.isFinite(n)||n<0||n>Number.MAX_SAFE_INTEGER/100)return false;
    const productos=sumBy(v.detalle||[],x=>x.cantidad*x.precio)-(Number(v.costo_fifo)||0);
    v.pagoMensajero=n;delete v.envioAdicional;v.ganancia=cents(productos+(Number(v.costoEnvio)||0)-n);return true;
  }
  /* Un costo interno nunca aumenta lo cobrado al cliente. En pickup agendado se confirma al entregar. */
  function venta(tipoEntrega,agendada,ganancia){
    if(!activo())return {};
    if(!agendada){if(!local())return {};const n=cents(costoLocal());return {pagoMensajero:n,ganancia:cents(ganancia-n),pagoMensajeroConfirmadoEn:new Date().toISOString()};}
    if(tipoEntrega==='Pickup')return {repartidor:''};
    const n=cents(escrito());
    return {pagoMensajero:n,ganancia:cents(ganancia+cobrado()-n)};
  }
  const resultado=(cobro,pago)=>{const d=cents(cobro-pago);return d>0?['Ganaste en el envío',d,'gana']:d<0?['Pusiste de tu parte',-d,'pone']:['Envío sin diferencia',0,''];};

  const entregada=v=>agendaEstado(v)==='Entregada';
  /* El día en que se entregó (hora local), que es cuando se le paga. */
  const cuando=v=>{const d=new Date(v.fecha_entregada_real||NaN);return isNaN(d)?String(v.fecha_entrega||v.fecha).slice(0,10):new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10);};
  /* La cuenta de la venta, y solo cuando su dinero ya entró (la contraentrega, al confirmar el cobro). */
  const cuentaDe=v=>v.caja&&(!window.Caja?.contra(v)||state.resumenEjecutivo?.cobros?.[v.id])?v.caja:'';

  /* ── Gasto de envío: uno por orden con adicional ── */
  function sincronizar(){
    if(!activo())return ()=>{};
    const antes=state.egresos||[],quiero=new Map();
    for(const v of state.ventas||[])if(pagado(v)>0&&entregada(v))quiero.set('ENV-'+v.id,v);
    const ficha=(id,v)=>({id,ventaEnvio:v.id,fecha:cuando(v),creadoEn:v.fecha_entregada_real||v.creadoEn,concepto:(Territorio.shipment(v)===false?'Costo de entrega · ':'Pago al mensajero · ')+v.id,monto:pagado(v),categoria_gasto:CATEGORIA,metodoPago:'Efectivo',proveedorId:null,proveedorNombre:'',...(cuentaDe(v)?{caja:cuentaDe(v)}:{})});
    let cambiados=false;
    const resto=antes.filter(e=>!e.ventaEnvio||quiero.has(e.id)).map(e=>{
      if(!e.ventaEnvio)return e;const n=ficha(e.id,quiero.get(e.id));
      if(e.monto===n.monto&&e.categoria_gasto===n.categoria_gasto&&e.concepto===n.concepto&&e.caja===n.caja&&e.fecha===n.fecha)return e;
      cambiados=true;const {caja,...sin}=e;return {...sin,...n};
    }),hay=new Set(resto.map(e=>e.id));
    const nuevos=[...quiero].filter(([id])=>!hay.has(id)).map(([id,v])=>ficha(id,v));
    if(!nuevos.length&&!cambiados&&resto.length===antes.length)return ()=>{};
    state.egresos=[...resto,...nuevos];
    return ()=>{state.egresos=antes;};
  }

  /* ── Formulario: repartidor, a cobrar y pagado juntos; se ocultan sin envío ── */
  function montar(){
    const panel=$id('panel-envio-costo'),rep=$id('vent-agenda-repartidor')?.parentElement,cobrar=$id('vent-costo-envio');
    if(!panel||!rep||!cobrar||campo())return;
    const rotulo=panel.querySelector('label');rotulo.textContent='Envío a cobrar (RD$)';rotulo.htmlFor='vent-costo-envio';
    const fila=document.createElement('div');fila.className='envio-montos';
    const a=document.createElement('div'),b=document.createElement('div');a.append(rotulo,cobrar);
    b.innerHTML='<label for="vent-envio-pagado" class="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Pago al mensajero</label><input type="number" id="vent-envio-pagado" min="0" step="0.01" placeholder="Igual a lo cobrado" class="input-premium !py-3 !text-sm">';
    fila.append(a,b);
    const linea=document.createElement('p');linea.id='vent-envio-pago';linea.setAttribute('aria-live','polite');
    panel.append(rep,fila,linea);
    const pintar=()=>{
      const c=cobrado(),g=Math.max(0,escrito()),[t,n,clase]=resultado(c,g);
      linea.className=clase;linea.innerHTML=`<span>${t}</span><strong>${n?rd(n):''}</strong><small>Cobras ${rd(c)} · pagas ${rd(g)}</small>`;
    };
    panel.addEventListener('input',()=>{pintar();posUpdateCheckout();});
    $id('form-venta').addEventListener('reset',()=>setTimeout(pintar));
    pintar();
    syncLocal();campoLocal()?.addEventListener('input',()=>posUpdateCheckout());
    rotularCobro();
  }

  /* Una orden agendada no cobra todavía: el botón y la cuenta dicen lo que va a pasar. */
  function rotularCobro(){
    const base=window.posUpdateCheckout;
    window.posUpdateCheckout=function(){
      base.apply(this,arguments);
      const agenda=!!$id('vent-has-agenda')?.checked,b=$id('pos-procesar'),hint=$id('pos-requisitos'),cuenta=$id('pos-cuenta')?.parentElement.querySelector('span');
      const texto=[...(b?.childNodes||[])].reverse().find(n=>n.nodeType===3&&n.textContent.trim());
      if(texto)texto.textContent=agenda?' Agendar orden':' Procesar Pago';
      if(cuenta)cuenta.textContent=agenda?'Al entregar entra en':'El dinero entra en';
      if(agenda&&hint?.classList.contains('pos-checkout-ready'))hint.textContent='Contará como ingreso al entregarla.';
    };
    $id('vent-has-agenda').addEventListener('change',()=>posUpdateCheckout());
  }

  /* ── Detalle interno de la orden: aquí se confirma lo que se pagó ── */
  let detalleListener=null;
  function detalle(id){
    if(detalleListener){$id('agenda-modal-estado')?.removeEventListener('change',detalleListener);detalleListener=null;}
    $id('agenda-modal-envio-interno')?.remove();
    const v=state.ventas.find(x=>x.id===id),base=$id('agenda-modal-rep')?.parentElement;
    if(!v||!base||!activo())return;
    const esLocal=Territorio.shipment(v)===false,esEnvio=Territorio.shipment(v)===true;if(!esLocal&&!esEnvio)return;
    const hecho=entregada(v),cobro=Number(v.costoEnvio)||0,registrado=montoRegistrado(v),[t,n,clase]=resultado(cobro,registrado??cobro),d=document.createElement('div');d.id='agenda-modal-envio-interno';
    d.innerHTML=(esEnvio?'<div class="flex justify-between"><span class="text-slate-500 font-bold">Envío cobrado:</span><span class="font-black text-slate-800">'+rd(cobro)+'</span></div>':'')+
      '<div class="envio-confirmar"><label class="text-slate-500 font-bold" for="agenda-envio-pagado">'+(esLocal?'Costo de entrega (RD$)':hecho?'Pagado al mensajero':'Pago al entregar')+':</label><input type="number" id="agenda-envio-pagado" min="0" max="90071992547409" step="0.01" inputmode="decimal" value="'+esc(registrado??(esLocal&&!hecho?'0':''))+'" placeholder="Sin registrar" class="input-premium">'+(esLocal&&!hecho?'':'<button type="button" class="secondary-action">Guardar</button>')+'</div>'+
      (esLocal?'<small class="text-slate-500">No se cobra al cliente.</small>':registrado!=null?'<p class="envio-resultado '+clase+'"><span>'+t+'</span><strong>'+(n?rd(n):'')+'</strong></p>':'');
    base.after(d);
    const btn=d.querySelector('button');if(btn)btn.onclick=()=>confirmar(id);
    if(esLocal&&!hecho){
      const sel=$id('agenda-modal-estado'),sync=()=>{d.hidden=sel.value!=='Entregada';};
      if(sel){detalleListener=sync;sel.addEventListener('change',sync);sync();}
    }
  }
  function confirmar(id){
    const v=state.ventas.find(x=>x.id===id),texto=$id('agenda-envio-pagado').value,n=cents(Number(texto));
    if(!v||texto===''||!(n>=0)||!Number.isFinite(n))return showToast('Escribe cuánto le pagaste al mensajero.','error');
    const e=state.egresos.find(x=>x.id==='ENV-'+id),c=cuentasBal().find(x=>x.id===cuentaDe(v));
    if(c&&n>0&&entregada(v)&&cuando(v)>=c.fecha&&!cuentaMovValido({...c,movimientos:(c.movimientos||[]).filter(m=>m.id!=='CAJA-E-ENV-'+id)},[{tipo:'EGRESO',monto:n,fecha:cuando(v),creadoEn:e?.creadoEn||v.fecha_entregada_real||v.creadoEn||new Date().toISOString()}]))return showToast('No alcanza en la cuenta donde entró esa venta.','error');
    const antes={...v};
    if(!aplicarPago(v,n))return showToast('Revisa el importe pagado al mensajero.','error');
    if(!persistir()){Object.keys(v).forEach(k=>delete v[k]);Object.assign(v,antes);return;}
    updateMonthFilterOptions();renderAll();detalle(id);showToast('Pago al mensajero guardado.');return true;
  }

  function bloqueado(id){
    const e=(state.egresos||[]).find(x=>x.id===id);if(!e?.ventaEnvio)return false;
    showToast('Viene de la venta '+e.ventaEnvio+'. Para quitarlo, anula esa venta.','error');return true;
  }
  addEventListener('load',()=>{
    if(!activo())return;
    montar();
    const caja=window.Caja?.sincronizar;
    if(caja)window.Caja.sincronizar=()=>{const a=sincronizar(),b=caja();return ()=>{b();a();};};
    const abrir=abrirModalAgenda;abrirModalAgenda=function(id){const r=abrir.apply(this,arguments);detalle(id);return r;};
    const borrar=eliminarEgreso;eliminarEgreso=function(id){if(bloqueado(id))return;return borrar.apply(this,arguments);};
    const quitar=eliminarRegistro;eliminarRegistro=function(tipo,id){if(tipo==='EGRESO'&&bloqueado(id))return;return quitar.apply(this,arguments);};
  });
  return Object.freeze({venta,problema,syncLocal,requiereCostoLocal,sincronizar,confirmar,montoRegistrado,aplicarPago,pagado:v=>entregada(v)?pagado(v):0});
})();
