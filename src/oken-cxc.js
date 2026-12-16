/* Öken 22.17 · Cuentas por cobrar.
   Antigüedad de los saldos pendientes de las ventas (total − cobrado) por cliente. Solo lectura: no cambia ventas ni
   cobros; el cobro usa el formulario «Registrar cobro» del motor (formPayment). La antigüedad cuenta desde la fecha de la venta. */
(function(){
  'use strict';
  const fold=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(typeof state==='undefined'||typeof formPayment!=='function')return;

  const C={q:'',sort:'due'};
  const BUCKETS=[['b0','Hasta 30 días',0,30],['b1','31 a 60 días',31,60],['b2','61 a 90 días',61,90],['b3','Más de 90 días',91,1e9]];
  const cents=x=>Math.round(n(x)*100+1e-6),D2=c=>Math.round(c)/100;
  const dayMs=864e5;
  const daysOld=f=>Math.max(0,Math.floor((Date.now()-new Date(String(f).slice(0,10)+'T12:00:00'))/dayMs));
  const dueC=v=>cents(v.total)-cents(v.cobrado??v.total);
  const bucketOf=d=>BUCKETS.find(b=>d>=b[2]&&d<=b[3])[0];

  /* ── Datos ── */
  function data(){
    const inv=[];
    for(const v of state.ventas||[]){
      if(v.estado==='Anulada')continue;const d=dueC(v);if(d<=0)continue;
      inv.push({id:v.id,fecha:String(v.fecha).slice(0,10),cid:v.clienteId||'',cliente:v.cliente||'Consumidor final',total:cents(v.total),due:d,days:daysOld(v.fecha)});
    }
    const by=new Map();
    for(const x of inv){
      const key=x.cid||'~'+x.cliente;
      if(!by.has(key))by.set(key,{key,cid:x.cid,name:x.cliente,inv:[],due:0,oldest:0});
      const c=by.get(key);c.inv.push(x);c.due+=x.due;c.oldest=Math.max(c.oldest,x.days);
    }
    const clients=[...by.values()].map(c=>({...c,limit:cents((state.clientes||[]).find(k=>k.id===c.cid)?.credito)}));
    const buckets=BUCKETS.map(([k,l])=>({k,l,due:sum(inv.filter(x=>bucketOf(x.days)===k),x=>x.due),n:inv.filter(x=>bucketOf(x.days)===k).length}));
    const total=sum(inv,x=>x.due),over30=sum(inv.filter(x=>x.days>30),x=>x.due);
    const avgDays=total?Math.round(sum(inv,x=>x.due*x.days)/total):0;
    return {inv,clients,buckets,total,over30,avgDays};
  }

  /* ── Pantalla ── */
  const bars=(rows,total)=>{
    const max=Math.max(1,...rows.map(r=>r.due));
    return `<ul class="pg-hbars">${rows.map(r=>`<li><span title="${safe(r.l)}">${safe(r.l)}</span><b>${mon(D2(r.due))}</b><div><i style="width:${r.due?Math.max(2,100*r.due/max):0}%"></i></div><small>${total?(100*r.due/total).toFixed(1)+'%':'—'}</small></li>`).join('')}</ul>`;
  };
  function paint(){
    const root=document.getElementById('view-cxc');if(!root||!state)return;
    const D=data();
    const q=fold(C.q.trim());
    let rows=D.clients.filter(c=>!q||fold(c.name).includes(q));
    rows.sort(C.sort==='old'?(a,b)=>b.oldest-a.oldest||b.due-a.due:C.sort==='name'?(a,b)=>a.name.localeCompare(b.name,'es'):(a,b)=>b.due-a.due);
    const top=D.clients.slice().sort((a,b)=>b.due-a.due).slice(0,5).map(c=>({l:c.name,due:c.due}));
    root.innerHTML=`<div class="pg pg-cxc"><header class="pg-head"><div><h1>Cuentas por cobrar</h1><p>Saldos pendientes de clientes por antigüedad, contados desde la fecha de cada venta.</p></div><div class="pg-acts"><button class="btn" data-cxc="csv">↓ Exportar CSV</button><button class="btn" data-cxc-go="crm">Clientes</button></div></header>
<div class="pg-grid">
 <div class="pg-card pg-feature pg-span2${D.over30?'':''}"><span>Por cobrar</span><strong>${mon(D2(D.total))}</strong><div class="pg-feature-foot"><span><b>${D.inv.length}</b> factura${D.inv.length===1?'':'s'}</span><span><b>${D.clients.length}</b> cliente${D.clients.length===1?'':'s'}</span></div></div>
 <div class="pg-card pg-tile${D.over30?' is-neg':''}"><span>Vencido a más de 30 días</span><strong>${mon(D2(D.over30))}</strong><small>${D.total?(100*D.over30/D.total).toFixed(1)+'% del total por cobrar':'Nada pendiente'}</small></div>
 <div class="pg-card pg-tile"><span>Antigüedad promedio</span><strong>${D.avgDays} <small class="pg-unit">días</small></strong><small>Ponderada por el saldo de cada factura</small></div>
 <section class="pg-card pg-span2"><div class="pg-card-h"><div><h2>Antigüedad de saldos</h2><p>Cuánto se debe según los días desde la venta</p></div></div>${D.total?bars(D.buckets,D.total):'<p class="cxc-none">No hay saldos pendientes.</p>'}</section>
 <section class="pg-card pg-span2"><div class="pg-card-h"><div><h2>Mayor exposición</h2><p>Los cinco clientes con más saldo</p></div></div>${top.length?bars(top,D.total):'<p class="cxc-none">No hay clientes con saldo.</p>'}</section>
 <section class="pg-card pg-span4"><div class="pg-card-h"><div><h2>Saldos por cliente</h2><p>Abre un cliente para ver sus facturas y registrar el cobro</p></div><div class="cxc-tools"><input type="search" id="cxc-q" placeholder="Filtrar clientes" aria-label="Filtrar clientes" value="${safe(C.q)}"><div class="cxc-seg" role="group" aria-label="Orden">${[['due','Mayor saldo'],['old','Más antiguo'],['name','Nombre']].map(([k,l])=>`<button type="button" data-cxc="sort" data-k="${k}" class="${C.sort===k?'active':''}" aria-pressed="${C.sort===k}">${l}</button>`).join('')}</div></div></div>
  <div id="cxc-table">${table(rows)}</div></section>
</div></div>`;
  }

  function table(rows){
    if(!rows.length)return '<p class="cxc-none">Ningún cliente coincide con el filtro.</p>';
    return `<div class="pg-tw"><table class="pg-table cxc-table"><thead><tr><th>Cliente</th><th class="num">Facturas</th><th class="num">Más antigua</th><th class="num">Saldo</th><th class="num">Límite de crédito</th><th>Uso del límite</th><th><span class="sr-only">Acciones</span></th></tr></thead><tbody>${rows.map(c=>{const use=c.limit>0?Math.min(999,Math.round(100*c.due/c.limit)):null;return `<tr><td><strong>${safe(c.name)}</strong></td><td class="num">${c.inv.length}</td><td class="num ${c.oldest>60?'is-neg':''}">${c.oldest} d</td><td class="num"><b>${mon(D2(c.due))}</b></td><td class="num">${c.limit?mon(D2(c.limit)):'—'}</td><td>${use===null?'<span class="cxc-muted">Sin límite</span>':`<span class="cxc-use${use>100?' is-over':''}"><i style="width:${Math.min(100,use)}%"></i></span><em>${use}%</em>`}</td><td><div class="pg-row-acts"><button data-cxc="open" data-key="${safe(c.key)}">Ver facturas</button></div></td></tr>`}).join('')}</tbody></table></div>`;
  }

  function openClient(key){
    const c=data().clients.find(x=>x.key===key);if(!c)return;
    const list=c.inv.slice().sort((a,b)=>b.days-a.days);
    modal('Facturas pendientes · '+c.name,`<p class="subnote">Saldo total <strong>${mon(D2(c.due))}</strong> en ${list.length} factura${list.length===1?'':'s'}.</p><div class="pg-tw"><table class="pg-table"><thead><tr><th>Fecha</th><th>Ticket</th><th class="num">Total</th><th class="num">Pendiente</th><th class="num">Días</th><th><span class="sr-only">Cobrar</span></th></tr></thead><tbody>${list.map(x=>`<tr><td>${dateText(x.fecha)}</td><td>${safe(String(x.id).slice(-8))}</td><td class="num">${mon(D2(x.total))}</td><td class="num"><b>${mon(D2(x.due))}</b></td><td class="num ${x.days>60?'is-neg':''}">${x.days}</td><td><div class="pg-row-acts"><button data-cxc="pay" data-id="${safe(x.id)}">Cobrar</button></div></td></tr>`).join('')}</tbody></table></div>`);
  }

  function csv(){
    const D=data(),q=s=>'"'+String(s??'').replace(/"/g,'""')+'"';
    const lines=[['Cliente','Ticket','Fecha','Días','Total','Pendiente','Tramo'].map(q).join(',')];
    for(const x of D.inv.slice().sort((a,b)=>b.days-a.days))lines.push([x.cliente,x.id,x.fecha,x.days,D2(x.total).toFixed(2),D2(x.due).toFixed(2),BUCKETS.find(b=>b[0]===bucketOf(x.days))[1]].map(q).join(','));
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download='cuentas-por-cobrar-'+today()+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }

  document.addEventListener('click',ev=>{
    const g=ev.target.closest('[data-cxc-go]');if(g){go(g.dataset.cxcGo);return}
    const b=ev.target.closest('[data-cxc]');if(!b)return;
    const a=b.dataset.cxc;
    if(a==='sort'){C.sort=b.dataset.k;paint()}
    else if(a==='open')openClient(b.dataset.key);
    else if(a==='pay')formPayment(b.dataset.id);
    else if(a==='csv')csv();
  });
  document.addEventListener('input',ev=>{
    if(ev.target.id!=='cxc-q')return;C.q=ev.target.value;
    const t=document.getElementById('cxc-table');if(!t)return;
    const q=fold(C.q.trim());let rows=data().clients.filter(c=>!q||fold(c.name).includes(q));
    rows.sort(C.sort==='old'?(a,b)=>b.oldest-a.oldest||b.due-a.due:C.sort==='name'?(a,b)=>a.name.localeCompare(b.name,'es'):(a,b)=>b.due-a.due);
    t.innerHTML=table(rows);
  });

  /* ── Integración ── */
  if(!document.getElementById('view-cxc')){const el=document.createElement('div');el.id='view-cxc';el.className='section';document.querySelector('main.workspace')?.append(el)}
  if(typeof navTitle==='object')navTitle.cxc='Cuentas por cobrar';
  try{OkenEnterprise.companyRoutes.add('cxc')}catch(_){}
  try{if(view==='cxc')document.querySelectorAll('.section').forEach(el=>el.classList.toggle('active',el.id==='view-cxc'))}catch(_){}
  const prevRender=globalThis.render;
  globalThis.render=function(){const r=prevRender.apply(this,arguments);try{if(typeof view!=='undefined'&&view==='cxc')paint()}catch(e){console.error(e)}return r};
  window.OkenCxC=Object.freeze({data,state:C});
})();
