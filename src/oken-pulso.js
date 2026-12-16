/* Öken 22.18 · Pulso del negocio (Resumen de empresa).
   Bloque de lectura rápida bajo las cifras del período: tendencia de 6 meses, por cobrar, stock bajo el mínimo,
   más vendidos de 30 días y próximas entregas/citas. Solo lectura: reutiliza OkenEnterprise.monthly/receivables y los
   datos de la empresa; no define cálculos nuevos más allá de agrupar. */
(function(){
  'use strict';
  const E=window.OkenEnterprise;
  if(typeof state==='undefined'||!E?.monthly||!E?.receivables)return;
  const cents=x=>Math.round(n(x)*100+1e-6),D2=c=>Math.round(c)/100;
  const short=c=>{const v=Math.abs(c)/100;return (c<0?'−':'')+(v>=1e6?(v/1e6).toFixed(1).replace(/\.0$/,'')+' M':v>=1e3?(v/1e3).toFixed(1).replace(/\.0$/,'')+' K':v.toFixed(0))};
  const MES=['ene','feb','mar','abr','may','jun','jul','ago','sept','oct','nov','dic'];

  function series(){
    const keys=E.monthKeys(6),rows=E.monthly([state],keys);
    return rows.map((r,i)=>({key:keys[i],label:MES[Number(keys[i].slice(5))-1],in:r.collected,out:r.spent}));
  }
  function low(){
    let list=[];try{list=invAggregate().filter(x=>x.activo!==false&&x.qty<=n(x.minStock))}catch(_){}
    return list.sort((a,b)=>(a.qty-n(a.minStock))-(b.qty-n(b.minStock)));
  }
  function top30(){
    const since=new Date(Date.now()-30*864e5).toISOString().slice(0,10),u=new Map();
    for(const v of state.ventas||[]){
      if(v.estado==='Anulada'||String(v.fecha)<since)continue;
      for(const d of v.detalle||[]){const x=u.get(d.productoId)||{name:d.nombre,units:0,amountC:0};x.units+=n(d.cantidad);x.amountC+=cents(d.neto);u.set(d.productoId,x)}
    }
    return [...u.entries()].map(([id,x])=>({id,...x})).sort((a,b)=>b.amountC-a.amountC).slice(0,5);
  }
  function upcoming(){
    if(typeof eb5AgendaItems!=='function')return [];
    const t=today();
    return eb5AgendaItems().filter(x=>!x.done&&x.date>=t).slice(0,5);
  }

  function html(){
    const s=series(),max=Math.max(1,...s.flatMap(x=>[x.in,x.out]));
    const rec=E.receivables(state),pend=rec.reduce((a,x)=>a+x.due,0),old=rec.filter(x=>x.age>30).reduce((a,x)=>a+x.due,0);
    const lows=low(),tops=top30(),ups=upcoming(),maxTop=Math.max(1,...tops.map(x=>x.amountC));
    const bars=s.map(x=>`<div class="pulso-col" title="${x.label}: cobrado ${mon(D2(x.in))} · gastado ${mon(D2(x.out))}"><div class="pulso-pair"><i class="is-in" style="height:${Math.max(2,100*x.in/max)}%"></i><i class="is-out" style="height:${Math.max(2,100*x.out/max)}%"></i></div><span>${x.label}</span></div>`).join('');
    const tin=sum(s,x=>x.in),tout=sum(s,x=>x.out);
    return `<div class="pg-grid pulso" id="pulso" aria-label="Pulso del negocio">
 <section class="pg-card pg-span2"><div class="pg-card-h"><div><h2>Cobros y gastos · 6 meses</h2><p>Cobrado ${mon(D2(tin))} · gastado ${mon(D2(tout))}</p></div><div class="pg-legend"><span><i class="is-in"></i>Cobros</span><span><i class="is-out"></i>Gastos</span></div></div><div class="pulso-bars" role="img" aria-label="Cobros y gastos por mes de los últimos 6 meses">${bars}</div></section>
 <button type="button" class="pg-card pg-tile pulso-link${old?' is-neg':''}" data-pulso-go="cxc"><span>Por cobrar</span><strong>${mon(D2(pend))}</strong><small>${pend?`${mon(D2(old))} con más de 30 días`:'Sin saldos pendientes'}</small></button>
 <button type="button" class="pg-card pg-tile pulso-link${lows.length?' is-neg':''}" data-pulso-go="inventario"><span>Bajo el mínimo</span><strong>${lows.length} <small class="pg-unit">ref.</small></strong><small>${lows.length?safe(lows.slice(0,2).map(x=>x.nombre).join(', ')+(lows.length>2?'…':'')):'Todo por encima del mínimo'}</small></button>
 <section class="pg-card pg-span2"><div class="pg-card-h"><div><h2>Más vendidos · 30 días</h2><p>Por importe vendido</p></div><button type="button" class="pulso-more" data-pulso-go="ventas">Ver ventas</button></div>${tops.length?`<ul class="pg-hbars">${tops.map(x=>`<li><span title="${safe(x.name)}">${safe(x.name)}</span><b>${mon(D2(x.amountC))}</b><div><i style="width:${Math.max(2,100*x.amountC/maxTop)}%"></i></div><small>${x.units} u.</small></li>`).join('')}</ul>`:'<p class="pulso-none">Aún no hay ventas en los últimos 30 días.</p>'}</section>
 <section class="pg-card pg-span2"><div class="pg-card-h"><div><h2>Próximas entregas y citas</h2><p>Lo que sigue en la agenda</p></div><button type="button" class="pulso-more" data-pulso-go="agenda">Abrir agenda</button></div>${ups.length?`<ul class="pulso-agenda">${ups.map(x=>`<li><span class="pulso-date">${dateText(x.date).replace(/ de \d{4}$/,'')}${x.hour?`<small>${safe(x.hour)}</small>`:''}</span><span><strong>${safe(x.name||x.label)}</strong><small>${safe(x.type)}</small></span></li>`).join('')}</ul>`:'<p class="pulso-none">No hay entregas ni citas pendientes.</p>'}</section>
</div>`;
  }

  function mount(){
    const root=document.getElementById('view-dashboard');if(!root||!state)return;
    root.querySelector('#pulso')?.remove();
    const anchor=root.querySelector('.ent-figures');if(!anchor)return;
    anchor.insertAdjacentHTML('afterend',html());
  }
  document.addEventListener('click',ev=>{const b=ev.target.closest('[data-pulso-go]');if(b)go(b.dataset.pulsoGo)});

  const prev=globalThis.render;
  globalThis.render=function(){const r=prev.apply(this,arguments);try{if(typeof view!=='undefined'&&view==='dashboard')mount()}catch(e){console.error(e)}return r};
  window.OkenPulso=Object.freeze({series,low,top30,upcoming,mount});
})();
