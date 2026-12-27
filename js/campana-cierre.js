/* öken · Cierre de campaña en dólares (negocio principal). Al finalizar una campaña queda guardado el dólar
   con el que se cerró, y con él se calculan lo invertido, la ganancia y el ROI de la campaña.
   No cambia lo ya pagado: cada gasto conserva la tasa de su día en las finanzas. */
window.CierreCampana=(()=>{
  const principal=()=>businessTemplate!=='liquor';
  const dia=f=>f?f.split('-').reverse().join('/'):'';
  const cents=n=>Math.round(n*100)/100;
  function enDolares(id){
    const ads=new Set(state.anuncios.filter(a=>a.campanaId===id).map(a=>a.id));
    return gastosMarketing(null).filter(e=>(e.campanaId===id||ads.has(e.anuncioId))&&Number(e.monto_usd)>0);
  }
  const suma=g=>({usd:cents(sumBy(g,e=>Number(e.monto_usd))),dop:cents(sumBy(g,e=>Number(e.monto)))});
  const dolares=id=>suma(enDolares(id));
  /* Gastos que ningún cierre anterior ha fijado todavía. */
  function abiertos(c){const fijos=new Set((c.cierres||[]).flatMap(x=>x.gastos));return enDolares(c.id).filter(e=>!fijos.has(e.id));}
  function costo(e){
    const pagado=Number(e.monto)||0,usd=Number(e.monto_usd);
    if(e.metaSincronizado||!principal()||!(usd>0))return pagado;
    const id=e.campanaId||state.anuncios.find(a=>a.id===e.anuncioId)?.campanaId,camp=state.campanas.find(c=>c.id===id);
    /* Lo que ya se cerró conserva su dólar aunque la campaña se retome y se vuelva a cerrar. */
    const actual=e.metaSincronizado&&camp?.cierre?.fecha&&String(e.fecha)>camp.cierre.fecha?null:camp?.cierre?.tasa;
    const tasa=camp?.cierres?.find(x=>x.gastos.includes(e.id))?.tasa??actual;
    return tasa>0?cents(usd*tasa):pagado;
  }
  function campos(){
    let caja=$id('campana-cierre');if(caja)return caja;
    caja=document.createElement('div');caja.id='campana-cierre';caja.className='grid grid-cols-2 gap-4 hidden';
    const rotulo='block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5 ml-1';
    caja.innerHTML=`<div><label class="${rotulo}" for="campana-cierre-tasa">Dólar de cierre (RD$)</label><input type="number" id="campana-cierre-tasa" min="1" step="0.01" placeholder="Automático" class="input-premium !py-3.5 !text-sm"></div><div><label class="${rotulo}" for="campana-cierre-fecha">Fecha de cierre</label><input type="date" id="campana-cierre-fecha" class="input-premium !py-3.5 !text-sm"></div>`;
    $id('campana-horas').parentElement.before(caja);
    $id('campana-estado').addEventListener('change',mostrar);
    return caja;
  }
  function mostrar(){
    const caja=campos(),cerrar=$id('campana-estado').value==='Finalizada';
    caja.classList.toggle('hidden',!cerrar);if(!cerrar)return;
    const tasa=$id('campana-cierre-tasa'),fecha=$id('campana-cierre-fecha');
    fecha.max=hoyISO();fecha.value||=hoyISO();
    // Se propone la tasa automática; puedes escribir la que te aplicó el banco.
    if(!tasa.value){const t=Tasa.actual();if(t)tasa.value=t.valor.toFixed(2);else Tasa.actualizar(false);}
  }
  function preparar(c){
    if(!principal())return;
    campos();
    $id('campana-cierre-tasa').value=c?.cierre?.tasa??'';$id('campana-cierre-fecha').value=c?.cierre?.fecha??'';
    mostrar();
  }
  /* Antes de guardar la campaña: fija o retira el cierre según el estado. */
  function aplicar(obj){
    if(!principal())return true;
    if(obj.estado==='Activa'||obj.estado==='Pausada'){
      if(obj.cierre){if(!confirm(aviso(obj)))return false;archivar(obj);}
      return true;
    }
    if(obj.estado!=='Finalizada')return true;
    const escrita=$id('campana-cierre-tasa')?.value||'',fecha=$id('campana-cierre-fecha')?.value||hoyISO();
    // Sin tasa escrita se usa la automática. Si luego pones la tuya, aunque ya esté cerrada, vale la tuya.
    const tasa=escrita?Number(escrita):Tasa.actual()?.valor||0;
    if(fecha>hoyISO()){showToast('La fecha de cierre no puede ser futura.','error');return false;}
    if(tasa>0&&Number.isFinite(tasa)){const automatica=!escrita||(obj.cierre?.automatica&&cents(tasa)===obj.cierre.tasa);obj.cierre={fecha,tasa:cents(tasa),...(automatica?{automatica:true}:{})};return true;}
    if(dolares(obj.id).usd>0){showToast('Indica el dólar con el que cierras la campaña.','error');return false;}
    delete obj.cierre;return true;
  }
  const aviso=c=>'Vas a activar «'+c.nombre+'» otra vez.\n\nSu historial se queda: lo gastado'+(c.cierre?' y el cierre del '+dia(c.cierre.fecha)+' a US$1 = '+rd(c.cierre.tasa):'')+' no cambian.';
  /* El cierre pasa al historial junto con los gastos que cubrió. */
  function archivar(obj){
    if(!obj.cierre)return;
    obj.cierres=[...(obj.cierres||[]),{...obj.cierre,reabierta:hoyISO(),gastos:abiertos(obj).map(e=>e.id)}];
    delete obj.cierre;
  }
  function retomar(id){
    const i=state.campanas.findIndex(c=>c.id===id),antes=state.campanas[i];
    if(!antes||!confirm(aviso(antes)))return;
    const obj={...antes,estado:'Activa'};archivar(obj);state.campanas[i]=obj;
    if(!persistir('GUARDAR_CAMPANA',obj)){state.campanas[i]=antes;return;}
    renderCampanas();renderCampanasSelects();
    if($id('anuncio-campana-id').value===id&&!$id('modal-anuncios').classList.contains('opacity-0'))renderAnunciosCampana(id);
    showToast('Campaña activa de nuevo. El historial se conserva.');
  }
  /* Cerrar desde la lista: abre la campaña ya en «Finalizada», con el dólar listo para escribir. */
  function cerrar(id){
    abrirModalFormCampana(id);
    $id('campana-estado').value='Finalizada';$id('campana-estado').dispatchEvent(new Event('change'));
    setTimeout(()=>$id('campana-cierre-tasa').select(),80);
  }
  const marca=t=>`<p class="text-[10px] font-bold text-slate-500 mt-1 whitespace-nowrap">${t}</p>`;
  const etiqueta=c=>!principal()?'':c.cierre?marca('Cierre US$ '+c.cierre.tasa.toFixed(2)):c.cierres?.length?marca('Retomada '+dia(c.cierres.at(-1).reabierta)):'';
  function resumen(c){
    if(!principal()||!c||window.OkenMeta?.automatico()||!(c.cierre||c.cierres?.length))return '';
    const dato=(t,v)=>`<div><p class="text-[10px] font-black text-slate-500 uppercase">${t}</p><p class="font-black">${v}</p></div>`;
    const fila=(cierre,gastos,extra)=>{
      const {usd,dop}=suma(gastos),al=cents(usd*cierre.tasa),dif=cents(al-dop);
      return `<div style="display:flex;flex-wrap:wrap;gap:10px 36px">${dato('Cerrada el '+dia(cierre.fecha),'US$1 = '+rd(cierre.tasa)+(cierre.automatica?' · automática':''))}${usd?dato('Gastado en dólares','US$ '+formatMoney(usd))+dato(gastos.some(e=>e.metaSincronizado)?'Convertido a DOP':'Pagado',rd(dop))+dato('Al dólar de cierre',rd(al))+dato('Diferencia',(dif>0?'+':dif<0?'−':'')+rd(Math.abs(dif))):''}${extra}</div>`;
    };
    const todos=enDolares(c.id);
    const pasados=(c.cierres||[]).map(x=>fila(x,todos.filter(e=>x.gastos.includes(e.id)),dato('Retomada',dia(x.reabierta))));
    const actual=c.cierre?[fila(c.cierre,abiertos(c),'')]:[];
    return `<div id="campana-cierre-resumen" style="display:flex;flex-direction:column;gap:12px;flex:none;padding:12px 16px;border:1px solid var(--line);border-radius:14px">${[...pasados,...actual].join('')}</div>`;
  }
  /* El cierre se ve arriba del gestor de la campaña. */
  addEventListener('load',()=>{
    /* En la lista: «Cerrar» la que corre y «Retomar» la cerrada. */
    const lista=renderCampanas;
    renderCampanas=function(){
      const r=lista.apply(this,arguments);
      if(principal())for(const b of $id('campanas-grid')?.querySelectorAll('tbody button[data-id]')||[]){
        if(b.textContent.trim()!=='Editar'||b.previousElementSibling?.dataset.ciclo)continue;
        const camp=state.campanas.find(x=>x.id===b.dataset.id),cerrada=camp?.estado==='Finalizada';
        if(!camp||window.OkenMeta?.metaLinked(camp)||!(cerrada||camp.estado==='Activa'||camp.estado==='Pausada'))continue;
        const n=document.createElement('button');n.type='button';n.className='secondary-action';n.dataset.ciclo='1';n.textContent=cerrada?'Retomar':'Cerrar';
        n.onclick=()=>cerrada?retomar(camp.id):cerrar(camp.id);
        b.before(n);
      }
      return r;
    };
    const base=renderAnunciosCampana;
    renderAnunciosCampana=function(id){
      const r=base.apply(this,arguments);
      $id('campana-cierre-resumen')?.remove();
      const html=resumen(state.campanas.find(c=>c.id===id)),arriba=$id('rf-sub-kpis');
      if(html)arriba?arriba.insertAdjacentHTML('afterend',html):$id('modal-anuncios').querySelector('.overflow-y-auto').insertAdjacentHTML('afterbegin',html);
      return r;
    };
  });
  return Object.freeze({preparar,aplicar,etiqueta,resumen,dolares,costo,retomar,cerrar});
})();
