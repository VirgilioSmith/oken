/* öken · Agenda (negocio principal): reagendar y cancelar desde la misma orden.
   «Cancelar orden» no altera existencias mientras la orden siga pendiente de confirmación. */
(function(){
  if(businessTemplate==='liquor')return;
  const orden=()=>state.ventas.find(x=>x.id===$id('agenda-orden-id').value);
  const origenActual=v=>({campana:String(v?.campanaId||''),anuncio:v?.anuncioId?String(v.anuncioId):'DIRECTO'});
  const opcion=(id,nombre)=>'<option value="'+esc(id)+'">'+esc(nombre)+'</option>';
  const modoOrden=v=>(modoDemo||v?.acqModo==='manual'||(!v?.acqModo&&v?.campanaId&&!window.OkenAcq?.verificada(v)))?'manual':'auto';
  const modoElegido=()=>modoDemo||$id('agenda-origen-modo')?.value==='manual';
  function pintarOrigen(v,reset=false){
    const wrap=$id('agenda-origen-comercial');if(wrap)wrap.hidden=!origenMarketingDisponible();
    const check=$id('agenda-origen-marketing'),c=$id('agenda-origen-campana'),a=$id('agenda-origen-anuncio');if(!origenMarketingDisponible()||!check||!v)return;
    const mode=$id('agenda-origen-modo'),modes=$id('agenda-origen-modos'),verified=!!window.OkenAcq?.verificada(v);if(reset)mode.value=modoOrden(v);if(verified)mode.value='auto';if(reset)check.checked=window.OkenAcq?.declarada(v)??!!(v.marketingOrigen||v.campanaId);modes.hidden=modoDemo||verified||!check.checked;for(const btn of modes.querySelectorAll('button'))btn.setAttribute('aria-pressed',String(btn.dataset.mode===mode.value));
    if(!modoElegido()){const verificada=verified;check.disabled=verificada;if(reset||verificada)check.checked=verificada||(window.OkenAcq?.declarada(v)??!!(v.marketingOrigen||v.campanaId||v.anuncioId));$id('agenda-origen-campos').hidden=true;const host=$id('agenda-origen-auto');if(host){host.hidden=!check.checked&&!v.clienteId;if(!host.hidden){const html=window.OkenAcq?.origenOrden(v,check.checked)||'';if(host.innerHTML!==html)host.innerHTML=html;}}return;}check.disabled=false;const auto=$id('agenda-origen-auto');if(auto)auto.hidden=true;
    const actual=origenActual(v),prev=reset?actual.campana:c.value,ad=reset?actual.anuncio:a.value;
    if(reset)check.checked=window.OkenAcq?.declarada(v)??!!actual.campana;
    const cs=campanasParaOrigen(),prevActual=actual.campana&&!cs.some(x=>x.id===actual.campana);
    c.innerHTML='<option value="">Seleccionar campaña</option>'+cs.map(x=>opcion(x.id,x.nombre)).join('')+(prevActual?opcion(actual.campana,(campanasMarketing().find(x=>x.id===actual.campana)?.nombre||'Origen anterior')+' · actual'):'');
    c.value=Array.from(c.options).some(x=>x.value===prev)?prev:'';
    pintarAnuncios(v,ad);
    $id('agenda-origen-campos').hidden=!check.checked;
  }
  function pintarAnuncios(v,prev=''){
    const c=$id('agenda-origen-campana'),a=$id('agenda-origen-anuncio'),actual=origenActual(v),ads=anunciosParaOrigen(c.value);
    const extra=c.value===actual.campana&&actual.anuncio!=='DIRECTO'&&!ads.some(x=>x.id===actual.anuncio);
    a.innerHTML='<option value="">Seleccionar anuncio</option><option value="DIRECTO">Campaña directa</option>'+ads.map(x=>opcion(x.id,x.nombre)).join('')+(extra?opcion(actual.anuncio,(anunciosMarketing(c.value).find(x=>x.id===actual.anuncio)?.nombre||'Anuncio anterior')+' · actual'):'');
    a.disabled=!c.value;a.value=[...a.options].some(x=>x.value===prev)?prev:(c.value?'DIRECTO':'');
  }
  function leerOrigen(v){
    if(!origenMarketingDisponible()||!$id('agenda-origen-marketing'))return {cambio:false};
    if($id('agenda-origen-marketing').disabled)return {cambio:false};
    if(!modoElegido()){const marcada=$id('agenda-origen-marketing').checked,antes=window.OkenAcq?.declarada(v)??!!(v.marketingOrigen||v.campanaId||v.anuncioId);return {auto:true,marcada,cambio:marcada!==antes||modoOrden(v)==='manual',cambiarModo:modoOrden(v)==='manual'};}
    const actual=origenActual(v),enabled=$id('agenda-origen-marketing').checked;
    if(!enabled)return {campana:null,anuncio:null,cambio:!!(v.campanaId||v.anuncioId||v.marketingOrigen)||modoOrden(v)!=='manual'};
    const c=$id('agenda-origen-campana').value,a=$id('agenda-origen-anuncio').value;
    const sinCambios=c===actual.campana&&a===actual.anuncio;
    if(!c||!a||!sinCambios&&(!campanasParaOrigen().some(x=>x.id===c)||a!=='DIRECTO'&&!anunciosParaOrigen(c).some(x=>x.id===a))){showToast('Selecciona una campaña y un anuncio del período, o campaña directa.','error');return false;}
    return {campana:c,anuncio:a==='DIRECTO'?null:a,cambio:!sinCambios||modoOrden(v)!=='manual'};
  }
  window.AgendaOrigen={refrescar(){if($id('modal-agenda')?.classList.contains('opacity-100')&&$id('agenda-origen-marketing'))pintarOrigen(orden());}};
  window.addEventListener('oken-acq-origin',()=>window.AgendaOrigen?.refrescar());
  function montar(){
    const selector=$id('agenda-modal-estado'),bloque=selector.parentElement,guardar=document.querySelector('#modal-agenda button[onclick="guardarEstadoAgenda()"]');
    const fecha=document.createElement('div');fecha.id='agenda-reagendar';
    fecha.innerHTML='<div><label for="agenda-nueva-fecha">Fecha de entrega</label><input type="date" id="agenda-nueva-fecha" class="input-premium"></div><div><label for="agenda-nueva-hora">Hora</label><input type="time" id="agenda-nueva-hora" class="input-premium"></div>';
    bloque.before(fecha);
    const cuenta=document.createElement('div');cuenta.id='agenda-cuenta-cobro';
    cuenta.innerHTML='<label for="agenda-nueva-cuenta">Método de pago · Cuenta de cobro</label><select id="agenda-nueva-cuenta" class="input-premium"></select>';
    bloque.before(cuenta);
    const origen=document.createElement('div');origen.id='agenda-origen-comercial';origen.hidden=!origenMarketingDisponible();
    origen.innerHTML='<label class="agenda-origen-label"><input id="agenda-origen-marketing" type="checkbox"><span>Venta originada por marketing</span></label><select id="agenda-origen-modo" hidden aria-label="Modo de atribución"><option value="auto">Automática</option><option value="manual">Manual</option></select><div class="acq-mode-switch" id="agenda-origen-modos" role="group" aria-label="Identificar origen"><button type="button" data-mode="auto">Automática</button><button type="button" data-mode="manual">Manual</button></div><div id="agenda-origen-auto" hidden aria-live="polite"></div><div id="agenda-origen-campos" hidden><label>Campaña<select id="agenda-origen-campana" class="input-premium"></select></label><label>Anuncio<select id="agenda-origen-anuncio" class="input-premium"></select></label></div>';
    bloque.before(origen);
    $id('agenda-origen-modos').addEventListener('click',e=>{const m=e.target.closest('button')?.dataset.mode;if(!['auto','manual'].includes(m))return;$id('agenda-origen-modo').value=m;pintarOrigen(orden());if(m==='auto'&&orden()?.clienteId)window.OkenAcq?.lookupClient(orden().clienteId);});
    $id('agenda-origen-marketing').addEventListener('change',()=>{const check=$id('agenda-origen-marketing');$id('agenda-origen-modos').hidden=modoDemo||!check.checked;if(modoElegido()){$id('agenda-origen-campos').hidden=!$id('agenda-origen-marketing').checked;}else{pintarOrigen(orden());if($id('agenda-origen-marketing').checked){const id=orden()?.clienteId;if(id)window.OkenAcq?.lookupClient(id);else window.OkenAcq?.refresh();}}});
    $id('agenda-origen-campana').addEventListener('change',()=>{if(modoElegido())pintarAnuncios(orden());});
    const cobro=document.createElement('p');cobro.id='agenda-modal-total';$id('agenda-modal-orden').after(cobro);
    const cancelar=document.createElement('button');cancelar.type='button';cancelar.id='agenda-cancelar-orden';cancelar.textContent='Cancelar orden';
    cancelar.onclick=()=>{const id=orden()?.id;if(!id)return;anularVenta(id);if(!state.ventas.some(x=>x.id===id))cerrarModalAgenda();};
    guardar.after(cancelar);
  }
  function pintar(){
    const v=orden();if(!v)return;
    $id('agenda-modal-orden').textContent='ORDEN: '+(window.numeroFactura?.(v.id)||v.id);
    const abierta=agendaEstado(v)==='Planificada',selector=$id('agenda-modal-estado');
    const lleva=(v.detalle||[]).map(d=>d.cantidad+'× '+d.nombre).join(', ');
    $id('agenda-modal-total').innerHTML=`<strong>${abierta?'Total ':''}${rd(v.total)}</strong><span title="${esc(lleva)}">${esc(lleva)}</span>`;
    /* La fecha nueva ya es el reagendado, y cancelar tiene su botón. */
    for(const o of [...selector.options])if(o.value==='Reprogramada'||(o.value==='Cancelada'&&agendaEstado(v)!=='Cancelada'))o.remove();
    $id('agenda-reagendar').hidden=!abierta;$id('agenda-cancelar-orden').hidden=!abierta;
    $id('agenda-modal-fecha').parentElement.hidden=abierta;
    $id('agenda-nueva-fecha').value=String(v.fecha_entrega||'').slice(0,10);
    $id('agenda-nueva-hora').value=v.hora_entrega||'';
    const cs=cuentasBal(),s=$id('agenda-nueva-cuenta'),actual=String(v.caja||'');
    $id('agenda-cuenta-cobro').hidden=!abierta||!cs.length;
    s.innerHTML=(actual&&!cs.some(c=>String(c.id)===actual)?'<option value="'+esc(actual)+'">Cuenta anterior no disponible</option>':'')+
      (!actual?'<option value="">Sin cuenta asignada</option>':'')+
      cs.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.nombre)+' · '+esc(rd(saldoCuenta(c)))+'</option>').join('');
    s.value=actual;pintarOrigen(v,true);if(!modoElegido()&&v?.clienteId)window.OkenAcq?.lookupClient(v.clienteId);
  }
  /* La cuenta del POS (v.caja) se puede rectificar mientras la orden está pendiente.
     No se altera Contraentrega, el método operativo, los productos ni los importes. */
  function leerCambios(){
    const v=orden();if(!v)return null;const origen=leerOrigen(v);if(origen===false)return false;
    const abierta=agendaEstado(v)==='Planificada';if(!abierta){
      if(!origen.cambio)return null;
      const pago=$id('agenda-envio-pagado');if(pago&&pago.value!==''&&pago.value!==pago.defaultValue){showToast('Guarda primero el cambio del pago al mensajero y después el origen comercial.','error');return false;}
      const estado=$id('agenda-modal-estado').value;
      return {v,origen,fechaCambio:false,cuentaCambio:false,pagoCambio:false,entregada:false,estadoCambio:estado!==agendaEstado(v)?estado:null};
    }
    const fecha=$id('agenda-nueva-fecha').value,hora=$id('agenda-nueva-hora').value;
    const nueva=String($id('agenda-nueva-cuenta').value||''),actual=String(v.caja||'');
    const fechaCambio=fecha!==String(v.fecha_entrega||'').slice(0,10)||hora!==(v.hora_entrega||'');
    const cuentaCambio=nueva!==actual,entregada=$id('agenda-modal-estado').value==='Entregada';
    const error=t=>{showToast(t,'error');return false;};
    if(fechaCambio&&(!fecha||!hora))return error('Elige la nueva fecha y hora de entrega.');
    if(fechaCambio&&fecha<String(v.fecha).slice(0,10))return error('La entrega no puede ser antes de la venta.');
    if(cuentaCambio){
      const c=cuentasBal().find(x=>String(x.id)===nueva);
      if(!c)return error('Elige una cuenta de cobro disponible.');
      const cobro=entregada?hoyISO():[fecha,hoyISO()].sort().at(-1);
      if(c.fecha&&String(c.fecha).slice(0,10)>cobro)return error('La cuenta se abrió después de la fecha prevista de cobro.');
    }
    const pago=$id('agenda-envio-pagado'),confirmarLocal=entregada&&!!window.EnvioInterno?.requiereCostoLocal(v);
    if(confirmarLocal&&(!pago||pago.value===''))return error('Indica el pago al mensajero; si no hubo pago, escribe 0.');
    const pagoCambio=!!pago&&pago.value!==''&&(confirmarLocal||pago.value!==pago.defaultValue);
    const pagoNuevo=pagoCambio?Number(pago.value):null;
    if(pagoCambio&&(!Number.isFinite(pagoNuevo)||pagoNuevo<0||pagoNuevo>Number.MAX_SAFE_INTEGER/100))return error('Indica un importe válido para el mensajero.');
    return {v,fecha,hora,nueva,actual,fechaCambio,cuentaCambio,entregada,pagoCambio,pagoNuevo,origen};
  }
  function actualizarOrden(c){
    if(!c||!c.fechaCambio&&!c.cuentaCambio&&!c.pagoCambio&&!c.origen?.cambio)return false;
    const {v,fecha,hora,nueva,actual,fechaCambio,cuentaCambio,entregada,pagoCambio,pagoNuevo,origen,estadoCambio}=c;
    const antes={...v},comprasAntes=state.compras,notas=[];
    if(pagoCambio){if(!window.EnvioInterno?.aplicarPago(v,pagoNuevo)){showToast('Revisa el importe pagado al mensajero.','error');return true;}notas.push('Pago al mensajero actualizado');}
    if(fechaCambio){v.fecha_entrega=fecha;v.hora_entrega=hora;v.estado_entrega='Reprogramada';notas.push('Reagendada para '+fecha+(hora?' '+hora:''));}
    if(cuentaCambio){
      const nombre=id=>cuentasBal().find(x=>String(x.id)===id)?.nombre||(id?'Cuenta anterior':'Sin asignar');
      v.caja=nueva;notas.push('Cuenta de cobro: '+nombre(actual)+' → '+nombre(nueva));
    }
    if(origen?.cambio){if(origen.auto){v.acqModo='auto';if(!origen.marcada){v.campanaId=null;v.anuncioId=null;v.adquisicion={tipo:'sin_atribuir'};}if(window.OkenAcq)OkenAcq.marcar(v,origen.marcada);else v.marketingOrigen=origen.marcada;if(origen.marcada)window.OkenAcq?.capturar(v);}else{v.acqModo='manual';v.marketingOrigen=!!origen.campana;v.campanaId=origen.campana;v.anuncioId=origen.anuncio;v.adquisicion={tipo:origen.campana?'registrada':'sin_atribuir',campanaId:origen.campana||null,anuncioId:origen.anuncio||null,clienteId:v.clienteId||null};}notas.push('Origen comercial actualizado');}
    if(entregada){
      window.OkenAcq?.capturar(v);
      const error=actualizarInventarioAgenda(v,'Entregada');
      if(error){Object.keys(v).forEach(k=>delete v[k]);Object.assign(v,antes);state.compras=comprasAntes;showToast(error,'error');return true;}
      v.estado_entrega='Entregada';v.fecha_entregada_real=new Date().toISOString();if(pagoCambio)v.pagoMensajeroConfirmadoEn=v.fecha_entregada_real;
    }
    if(estadoCambio){const error=actualizarInventarioAgenda(v,estadoCambio);if(error){Object.keys(v).forEach(k=>delete v[k]);Object.assign(v,antes);state.compras=comprasAntes;showToast(error,'error');return true;}v.estado_entrega=estadoCambio;if(estadoCambio==='Entregada')v.fecha_entregada_real=new Date().toISOString();else delete v.fecha_entregada_real;}
    v.historial_estados=[...(v.historial_estados||[]),{estado:v.estado_entrega,fecha:new Date().toISOString(),nota:notas.join(' · ')}];
    if(!persistir()){Object.keys(v).forEach(k=>delete v[k]);Object.assign(v,antes);state.compras=comprasAntes;return true;}
    renderAll();renderAgenda();cerrarModalAgenda();
    showToast(entregada?'Orden entregada.':fechaCambio?(cuentaCambio?'Orden reagendada y cuenta de cobro actualizada.':'Orden reagendada para el '+fecha.split('-').reverse().join('/')+'.'):cuentaCambio?'Cuenta de cobro actualizada.':origen?.cambio?'Origen comercial actualizado.':'Pago al mensajero actualizado.');
    return true;
  }
  window.addEventListener('load',()=>{
    montar();
    const abrir=abrirModalAgenda;abrirModalAgenda=function(id){const r=abrir.apply(this,arguments);pintar();return r;};
    /* La Cronología abre en lo que falta por entregar, no en el día 1. */
    const vista=setAgendaView;setAgendaView=function(tipo){
      const r=vista.apply(this,arguments);
      if(tipo==='TIMELINE')requestAnimationFrame(()=>{
        const caja=$id('agenda-view-timeline'),marca=caja.querySelector('.agenda-card-tag.plan')?.closest('.agenda-desk-card');if(!marca)return;
        let s=marca.parentElement;while(s&&s!==caja&&s.scrollHeight<=s.clientHeight+2)s=s.parentElement;
        if(s)s.scrollTop+=marca.getBoundingClientRect().top-s.getBoundingClientRect().top-8;
      });
      return r;
    };
    const guardar=guardarEstadoAgenda;guardarEstadoAgenda=function(){
      const cambios=leerCambios();if(cambios===false)return;
      /* Validar fecha/cuenta antes de conservar el pago de mensajería. */
      const pago=$id('agenda-envio-pagado');
      if(!cambios&&pago&&pago.value!==''&&pago.value!==pago.defaultValue&&!window.EnvioInterno?.confirmar(orden()?.id))return;
      return actualizarOrden(cambios)?undefined:guardar.apply(this,arguments);
    };
  });
})();
