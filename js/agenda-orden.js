/* öken · Agenda (negocio principal): reagendar y cancelar desde la misma orden.
   «Cancelar orden» no altera existencias mientras la orden siga pendiente de confirmación. */
(function(){
  if(businessTemplate==='liquor')return;
  const orden=()=>state.ventas.find(x=>x.id===$id('agenda-orden-id').value);
  function montar(){
    const selector=$id('agenda-modal-estado'),bloque=selector.parentElement,guardar=document.querySelector('#modal-agenda button[onclick="guardarEstadoAgenda()"]');
    const fecha=document.createElement('div');fecha.id='agenda-reagendar';
    fecha.innerHTML='<div><label for="agenda-nueva-fecha">Fecha de entrega</label><input type="date" id="agenda-nueva-fecha" class="input-premium"></div><div><label for="agenda-nueva-hora">Hora</label><input type="time" id="agenda-nueva-hora" class="input-premium"></div>';
    bloque.before(fecha);
    const cuenta=document.createElement('div');cuenta.id='agenda-cuenta-cobro';
    cuenta.innerHTML='<label for="agenda-nueva-cuenta">Método de pago · Cuenta de cobro</label><select id="agenda-nueva-cuenta" class="input-premium"></select>';
    bloque.before(cuenta);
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
    s.value=actual;
  }
  /* La cuenta del POS (v.caja) se puede rectificar mientras la orden está pendiente.
     No se altera Contraentrega, el método operativo, los productos ni los importes. */
  function leerCambios(){
    const v=orden();if(!v||agendaEstado(v)!=='Planificada')return null;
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
    const pago=$id('agenda-envio-pagado'),pagoCambio=!!pago&&pago.value!==''&&pago.value!==pago.defaultValue;
    const pagoNuevo=pagoCambio?Number(pago.value):null;
    if(pagoCambio&&(!Number.isFinite(pagoNuevo)||pagoNuevo<0||pagoNuevo>Number.MAX_SAFE_INTEGER/100))return error('Indica un importe válido para el mensajero.');
    return {v,fecha,hora,nueva,actual,fechaCambio,cuentaCambio,entregada,pagoCambio,pagoNuevo};
  }
  function actualizarOrden(c){
    if(!c||!c.fechaCambio&&!c.cuentaCambio&&!c.pagoCambio)return false;
    const {v,fecha,hora,nueva,actual,fechaCambio,cuentaCambio,entregada,pagoCambio,pagoNuevo}=c;
    const antes={...v},comprasAntes=state.compras,notas=[];
    if(pagoCambio){if(!window.EnvioInterno?.aplicarPago(v,pagoNuevo)){showToast('Revisa el importe pagado al mensajero.','error');return true;}notas.push('Pago al mensajero actualizado');}
    if(fechaCambio){v.fecha_entrega=fecha;v.hora_entrega=hora;v.estado_entrega='Reprogramada';notas.push('Reagendada para '+fecha+(hora?' '+hora:''));}
    if(cuentaCambio){
      const nombre=id=>cuentasBal().find(x=>String(x.id)===id)?.nombre||(id?'Cuenta anterior':'Sin asignar');
      v.caja=nueva;notas.push('Cuenta de cobro: '+nombre(actual)+' → '+nombre(nueva));
    }
    if(entregada){
      const error=actualizarInventarioAgenda(v,'Entregada');
      if(error){Object.keys(v).forEach(k=>delete v[k]);Object.assign(v,antes);state.compras=comprasAntes;showToast(error,'error');return true;}
      v.estado_entrega='Entregada';v.fecha_entregada_real=new Date().toISOString();
    }
    v.historial_estados=[...(v.historial_estados||[]),{estado:v.estado_entrega,fecha:new Date().toISOString(),nota:notas.join(' · ')}];
    if(!persistir()){Object.keys(v).forEach(k=>delete v[k]);Object.assign(v,antes);state.compras=comprasAntes;return true;}
    renderAll();renderAgenda();cerrarModalAgenda();
    showToast(entregada?'Orden entregada.':fechaCambio?(cuentaCambio?'Orden reagendada y cuenta de cobro actualizada.':'Orden reagendada para el '+fecha.split('-').reverse().join('/')+'.'):cuentaCambio?'Cuenta de cobro actualizada.':'Pago al mensajero actualizado.');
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
