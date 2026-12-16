/* Öken 22.19 · Metas de ventas.
   Cumplimiento de la meta mensual de facturación (state.metas, tipo global): avance, ritmo esperado a la fecha,
   proyección al cierre del mes, cuánto falta por día e historial de seis meses. Solo lectura sobre las ventas; las metas se
   crean y editan con el formulario «Objetivo comercial» del motor (formGoal). La proyección es lineal y se rotula como tal. */
(function(){
  'use strict';
  if(typeof state==='undefined'||typeof formGoal!=='function')return;
  const cents=x=>Math.round(n(x)*100+1e-6),D2=c=>Math.round(c)/100;
  const MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const mName=k=>MESES[Number(k.slice(5))-1]+' '+k.slice(0,4);
  const mShort=k=>MESES[Number(k.slice(5))-1].slice(0,3);
  const shift=(k,d)=>{const [y,m]=k.split('-').map(Number),t=new Date(y,m-1+d,1);return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')};
  const goalOf=k=>(state.metas||[]).find(m=>m.periodo===k&&m.tipo==='global');
  function month(k){
    let tot=0,units=0,tickets=0;
    for(const v of state.ventas||[]){if(v.estado==='Anulada'||String(v.fecha).slice(0,7)!==k)continue;tot+=cents(v.total);units+=sum(v.detalle||[],d=>d.cantidad);tickets++}
    return {k,tot,units,tickets,goal:goalOf(k)};
  }
  function current(){
    const k=today().slice(0,7),[y,m]=k.split('-').map(Number),days=new Date(y,m,0).getDate(),el=Number(today().slice(8));
    const a=month(k),goalC=a.goal?cents(a.goal.objetivo):0,left=days-el;
    const expC=goalC?Math.round(goalC*el/days):0,proj=el?Math.round(a.tot/el*days):0;
    return {...a,days,el,left,goalC,expC,proj,pct:goalC?100*a.tot/goalC:null,pace:expC?100*(a.tot-expC)/expC:null,missing:Math.max(0,goalC-a.tot),perDay:left>0&&goalC>a.tot?Math.round((goalC-a.tot)/left):0};
  }
  function best6(){return Math.max(0,...Array.from({length:6},(_,i)=>month(shift(today().slice(0,7),-i-1)).tot))}

  function paint(){
    const root=document.getElementById('view-metas');if(!root||!state)return;
    const c=current(),k=c.k;
    const hist=[...new Set([...Array.from({length:6},(_,i)=>shift(k,-i)),...(state.metas||[]).filter(m=>m.tipo==='global').map(m=>m.periodo)])].sort().reverse().slice(0,12).map(month);
    const six=Array.from({length:6},(_,i)=>month(shift(k,i-5))),max=Math.max(1,...six.flatMap(x=>[x.tot,x.goal?cents(x.goal.objetivo):0]));
    const suggestion=best6();
    const feature=c.goal?`<div class="pg-card pg-feature pg-span2"><span>Facturado en ${mName(k)}</span><strong>${mon(D2(c.tot))}</strong><div class="mt-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100,Math.round(c.pct))}" aria-label="Avance de la meta"><i style="width:${Math.min(100,c.pct)}%"></i><em style="left:${Math.min(100,100*c.el/c.days)}%" title="Ritmo esperado a hoy"></em></div><div class="pg-feature-foot"><span><b>${c.pct.toFixed(1)}%</b> de ${mon(c.goal.objetivo)}</span><span>${c.missing?`Faltan <b>${mon(D2(c.missing))}</b>`:'<b>Meta cumplida</b>'}</span><span><b>${c.left}</b> día${c.left===1?'':'s'} restante${c.left===1?'':'s'}</span></div></div>`
      :`<div class="pg-card pg-feature pg-span2"><span>Meta de ${mName(k)}</span><strong>Sin meta</strong><div class="pg-feature-foot"><span>Facturado hasta hoy <b>${mon(D2(c.tot))}</b></span>${suggestion?`<span>Mejor mes reciente <b>${mon(D2(suggestion))}</b></span>`:''}</div></div>`;
    const paceTile=c.goal?`<div class="pg-card pg-tile${c.pace<0?' is-neg':''}"><span>Ritmo frente a lo esperado hoy</span><strong>${c.pace>=0?'+':'−'}${Math.abs(c.pace).toFixed(1)}%</strong><small>Esperado a hoy ${mon(D2(c.expC))}</small></div>`:`<div class="pg-card pg-tile"><span>Ventas del mes</span><strong>${c.tickets}</strong><small>${c.units} unidades</small></div>`;
    const projTile=c.goal?`<div class="pg-card pg-tile${c.proj<c.goalC?' is-neg':''}"><span>Proyección al cierre (lineal)</span><strong>${mon(D2(c.proj))}</strong><small>${(100*c.proj/c.goalC).toFixed(0)}% de la meta${c.perDay?` · necesitas ${mon(D2(c.perDay))} por día`:''}</small></div>`:`<div class="pg-card pg-tile"><span>Proyección al cierre (lineal)</span><strong>${mon(D2(c.el?Math.round(c.tot/c.el*c.days):0))}</strong><small>Al ritmo de lo que va del mes</small></div>`;
    root.innerHTML=`<div class="pg pg-metas"><header class="pg-head"><div><h1>Metas de ventas</h1><p>Avance de la meta mensual de facturación, ritmo y proyección. La facturación suma el total de las ventas no anuladas, envío incluido.</p></div><div class="pg-acts"><button class="btn primary" data-mt="new">＋ ${c.goal?'Nueva meta':'Definir meta de '+mShort(k)}</button>${c.goal?`<button class="btn" data-mt="edit" data-id="${safe(c.goal.id)}">Editar meta actual</button>`:''}</div></header>
<div class="pg-grid">${feature}${paceTile}${projTile}
 <section class="pg-card pg-span2"><div class="pg-card-h"><div><h2>Facturado frente a la meta</h2><p>Últimos 6 meses · la marca indica la meta</p></div></div><div class="mt-chart" role="img" aria-label="Facturado y meta de los últimos seis meses">${six.map(x=>{const g=x.goal?cents(x.goal.objetivo):0;return `<div class="mt-col" title="${mName(x.k)}: ${mon(D2(x.tot))}${g?' · meta '+mon(D2(g)):' · sin meta'}"><div class="mt-plot"><i class="mt-bar-i${g&&x.tot>=g?' is-hit':''}" style="height:${Math.max(2,100*x.tot/max)}%"></i>${g?`<u class="mt-goal" style="bottom:${100*g/max}%"></u>`:''}</div><span>${mShort(x.k)}</span></div>`}).join('')}</div></section>
 <section class="pg-card pg-span2"><div class="pg-card-h"><div><h2>Unidades del mes</h2><p>${c.goal&&n(c.goal.unidades)>0?'Frente al objetivo de unidades':'Sin objetivo de unidades definido'}</p></div></div><div class="mt-units"><strong>${c.units.toLocaleString('es-DO')}</strong><span>unidades vendidas en ${c.tickets} venta${c.tickets===1?'':'s'}</span>${c.goal&&n(c.goal.unidades)>0?`<div class="mt-bar"><i style="width:${Math.min(100,100*c.units/n(c.goal.unidades))}%"></i></div><small>${(100*c.units/n(c.goal.unidades)).toFixed(1)}% de ${Number(c.goal.unidades).toLocaleString('es-DO')} unidades</small>`:'<small>Puedes agregar un objetivo de unidades al editar la meta.</small>'}</div></section>
 <section class="pg-card pg-span4"><div class="pg-card-h"><div><h2>Historial</h2><p>Meses con meta y los últimos seis</p></div></div><div class="pg-tw"><table class="pg-table"><thead><tr><th>Mes</th><th class="num">Meta</th><th class="num">Facturado</th><th class="num">Cumplimiento</th><th class="num">Unidades</th><th>Estado</th><th><span class="sr-only">Acciones</span></th></tr></thead><tbody>${hist.map(x=>{const g=x.goal?cents(x.goal.objetivo):0,p=g?100*x.tot/g:null,open=x.k===k;return `<tr><td><strong>${mName(x.k)}</strong></td><td class="num">${g?mon(D2(g)):'—'}</td><td class="num">${mon(D2(x.tot))}</td><td class="num">${p===null?'—':p.toFixed(1)+'%'}</td><td class="num">${x.units.toLocaleString('es-DO')}</td><td>${!g?'<span class="pg-chip">Sin meta</span>':open?'<span class="pg-chip">En curso</span>':x.k>k?'<span class="pg-chip">Próxima</span>':x.tot>=g?'<span class="pg-chip mt-ok">Cumplida</span>':'<span class="pg-chip mt-miss">No alcanzada</span>'}</td><td><div class="pg-row-acts">${x.goal?`<button data-mt="edit" data-id="${safe(x.goal.id)}">Editar</button>`:`<button data-mt="new" data-month="${x.k}">Definir meta</button>`}</div></td></tr>`}).join('')}</tbody></table></div></section>
</div></div>`;
  }
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('#view-metas [data-mt]');if(!b)return;
    if(b.dataset.mt==='edit')formGoal(b.dataset.id);
    else{formGoal();let m=b.dataset.month;if(!m){m=today().slice(0,7);for(let i=0;i<24&&goalOf(m);i++)m=shift(m,1)}const i=document.getElementById('g-month');if(m&&i)i.value=m;const t=document.getElementById('g-target');if(t&&!t.value){const s=best6();if(s)t.placeholder='Ej. '+D2(s).toFixed(2)+' (mejor mes reciente)'}}
  });
  /* Acceso desde Ventas y cobros (la pantalla cuelga de Ventas en el menú lateral). */
  const prevR=globalThis.render;
  globalThis.render=function(){const r=prevR.apply(this,arguments);try{if(typeof view!=='undefined'&&view==='ventas'){const a=document.querySelector('#view-ventas .ent-actions');if(a&&!a.querySelector('[data-mt-go]'))a.insertAdjacentHTML('afterbegin','<button type="button" class="btn" data-mt-go>Metas</button>')}}catch(e){console.error(e)}return r};
  document.addEventListener('click',ev=>{if(ev.target.closest('[data-mt-go]'))go('metas')});
  renderMetas=paint;
  try{OkenEnterprise.companyRoutes.add('metas')}catch(_){}
  if(typeof navTitle==='object')navTitle.metas='Metas de ventas';
  window.OkenMetas=Object.freeze({current,month,best6});
})();
