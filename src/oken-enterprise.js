/* Öken 16 · Enterprise Intelligence
   Una sola fuente de cifras y tres vistas que se apoyan en ella:
     · OkenEnterprise.totals(): ingresos (cobros), egresos, neto, facturado y costo FIFO en céntimos.
       También la usa la Visión global del grupo, así que todas las pantallas cuadran al centavo.
     · Ventas y cobros (ruta «ventas»): registro de ventas, cartera por cobrar y formulario de venta.
       Sustituye al punto de venta y a Caja.
     · Resumen de empresa (ruta «dashboard») y Analítica avanzada (ruta «inteligencia») por dimensiones.
   Reglas: solo lee los registros existentes; no inventa datos, proyecciones ni indicadores. Toda
   cifra derivada indica su fuente y su método. Las altas de ventas usan el motor existente (FIFO). */
(function(){
'use strict';
const VERSION='16.0.0';
const doc=document;
const esc=v=>safe(v);
const sumC=(rows,get)=>rows.reduce((a,x)=>a+Math.round(n(get(x))*100),0);
const money=c=>mon(c/100);
const signedMoney=c=>(c<0?'−':'')+mon(Math.abs(c)/100);
const pctTxt=(v,d=1)=>Number.isFinite(v)?new Intl.NumberFormat('es-DO',{maximumFractionDigits:d,minimumFractionDigits:d}).format(v)+' %':'—';
const intTxt=v=>new Intl.NumberFormat('es-DO').format(v);
const within=(r,d)=>!!d&&d>=r.start&&d<=r.end;
const pad=x=>String(x).padStart(2,'0');
const isoOf=(y,m,d)=>`${y}-${pad(m+1)}-${pad(d)}`;
const lastDayOf=(y,m)=>new Date(y,m+1,0).getDate();

/* ───────── 1 · Cifras únicas ───────── */
function minusMonths(iso,k,keepEnd){const [y,m,d]=iso.split('-').map(Number);const t=new Date(y,m-1-k,1);const ld=lastDayOf(t.getFullYear(),t.getMonth());return isoOf(t.getFullYear(),t.getMonth(),keepEnd?ld:Math.min(d,ld));}
function previousRange(p=period){
 if(p==='all')return null;const r=dateRange(p);const k={month:1,prev:1,quarter:3,year:12}[p]||1;
 const [ey,em,ed]=r.end.split('-').map(Number);const endIsLast=ed===lastDayOf(ey,em-1);
 return{start:minusMonths(r.start,k,false),end:minusMonths(r.end,k,endIsLast)};
}
const validSales=d=>(d?.ventas||[]).filter(s=>s.estado!=='Anulada');
/** Totales de un conjunto de datos de empresa en un rango. Mismo criterio que la Visión global:
    ingresos = cobros registrados en el rango (incluye reembolsos negativos), egresos = gastos del rango. */
function totals(d,r){
 const sales=validSales(d),inRange=sales.filter(s=>within(r,s.fecha));
 const pays=sales.flatMap(s=>s.pagos||[]).filter(p=>within(r,p.fecha));
 const collected=sumC(pays,p=>p.monto),spent=sumC((d?.egresos||[]).filter(x=>within(r,x.fecha)),x=>x.monto);
 const invoiced=sumC(inRange,s=>s.total),cogs=sumC(inRange,s=>s.costo_fifo),shipping=sumC(inRange,s=>s.costoEnvio);
 return{collected,spent,net:collected-spent,invoiced,cogs,gross:invoiced-shipping-cogs,goods:invoiced-shipping,count:inRange.length};
}
function receivables(d,asOf=today()){
 const t=new Date(asOf+'T00:00:00').getTime();
 return validSales(d).map(s=>({s,due:Math.round(n(s.total)*100)-Math.round(n(s.cobrado??s.total)*100),age:Math.max(0,Math.floor((t-new Date(s.fecha+'T00:00:00').getTime())/864e5))})).filter(x=>x.due>0);
}
function monthKeys(count=12,end=today()){const [y,m]=end.split('-').map(Number);const out=[];for(let i=count-1;i>=0;i--){const t=new Date(y,m-1-i,1);out.push(t.getFullYear()+'-'+pad(t.getMonth()+1));}return out;}
function monthly(datasets,keys){
 const row=()=>({collected:0,spent:0,invoiced:0,cogs:0});const map=new Map(keys.map(k=>[k,row()]));
 for(const d of datasets){
  const sales=validSales(d);
  for(const s of sales){const b=map.get(String(s.fecha).slice(0,7));if(b){b.invoiced+=Math.round(n(s.total)*100);b.cogs+=Math.round(n(s.costo_fifo)*100);}for(const p of s.pagos||[]){const c=map.get(String(p.fecha).slice(0,7));if(c)c.collected+=Math.round(n(p.monto)*100);}}
  for(const e of d.egresos||[]){const b=map.get(String(e.fecha).slice(0,7));if(b)b.spent+=Math.round(n(e.monto)*100);}
 }
 return keys.map(k=>({key:k,...map.get(k),net:map.get(k).collected-map.get(k).spent}));
}
const change=(a,b)=>b===0?(a===0?0:NaN):100*(a-b)/Math.abs(b);

/* ───────── 2 · Datos del grupo (lectura de solo lectura de cada empresa) ───────── */
const registry=()=>{try{return choraRead()}catch(_){return{companies:[],macros:[],niches:[],subs:[],products:[]}}};
const active=()=>{try{return choraActive}catch(_){return{id:'base',name:'Öken'}}};
function readSnap(c){
 if(c.id===active().id&&state)return Promise.resolve({status:'ok',data:state});
 return new Promise(resolve=>{let done=false;const end=x=>{if(!done){done=true;resolve(x)}};
  if(!('indexedDB' in window))return end({status:'error'});
  let req,missing=false;try{req=indexedDB.open(choraDatabaseName(c.id))}catch(_){return end({status:'error'})}
  req.onupgradeneeded=()=>{missing=true;try{req.transaction.abort()}catch(_){}};
  req.onerror=()=>end({status:missing?'empty':'error'});req.onblocked=()=>end({status:'error'});
  req.onsuccess=()=>{const conn=req.result;if(done){conn.close();return}
   try{if(!conn.objectStoreNames.contains('database')){conn.close();return end({status:'empty'})}
    const g=conn.transaction('database','readonly').objectStore('database').get('main');
    g.onsuccess=()=>{conn.close();end(g.result?{status:'ok',data:g.result}:{status:'empty'})};g.onerror=()=>{conn.close();end({status:'error'})};
   }catch(_){conn.close();end({status:'error'})}};
  setTimeout(()=>end({status:'error'}),2500);
 });
}
let groupCache=null,groupLoading=null;
function loadGroup(force=false){
 if(groupLoading)return groupLoading;
 if(groupCache&&!force)return Promise.resolve(groupCache);
 const list=registry().companies;
 groupLoading=Promise.all(list.map(async c=>({c,snap:await readSnap(c)}))).then(rows=>{groupCache=rows;groupLoading=null;return rows});
 return groupLoading;
}
/* Los datos de la empresa activa cambian al guardar: se toman siempre de «state». */
const groupRows=()=>(groupCache||[]).map(x=>x.c.id===active().id&&state?{c:x.c,snap:{status:'ok',data:state}}:x);

/* ───────── 3 · Piezas de interfaz ───────── */
const ICO=k=>window.OkenNav?.icon?OkenNav.icon(k,16):'';
function delta(cur,prev,goodUp=true){
 if(prev===null||prev===undefined)return '';const v=change(cur,prev);
 if(!Number.isFinite(v))return `<span class="ent-delta">Sin base comparable</span>`;
 const up=v>0,flat=Math.abs(v)<0.05;const good=flat?null:(up===goodUp);
 return `<span class="ent-delta ${good===null?'':good?'is-good':'is-bad'}">${flat?'Sin cambio':(up?'▲ ':'▼ ')+pctTxt(Math.abs(v))} <span class="ent-delta-ref">vs. período anterior</span></span>`;
}
function figure(label,c,{prev=null,goodUp=true,neg=false}={}){
 return `<div class="ent-figure${neg&&c<0?' is-negative':''}"><span class="ent-figure-label">${esc(label)}</span><strong>${signedMoney(c)}</strong>${prev===null?'':delta(c,prev,goodUp)}</div>`;
}
const pageHead=(title,{kicker='',actions='',sub=''}={})=>`<header class="ent-head"><div>${kicker?`<span class="ent-kicker">${esc(kicker)}</span>`:''}<h1>${esc(title)}</h1>${sub?`<p class="ent-sub">${sub}</p>`:''}</div>${actions?`<div class="ent-actions">${actions}</div>`:''}</header>`;
const btn=(label,attrs,primary=false)=>`<button type="button" class="ent-btn${primary?' is-primary':''}" ${attrs}>${label}</button>`;
const section=(title,body,{aside='',id=''}={})=>`<section class="ent-section"${id?` id="${id}"`:''}><div class="ent-section-head"><h2>${esc(title)}</h2>${aside}</div>${body}</section>`;
const empty=t=>`<p class="ent-empty">${esc(t)}</p>`;
function tableOf(cols,rows,{caption='',numeric=[],cls=''}={}){
 if(!rows.length)return '';
 const numCls=i=>numeric.includes(i)?' class="is-num"':'';
 return `<div class="ent-table-wrap" role="region" tabindex="0" aria-label="${esc(caption||cols[0])}"><table class="ent-table${cls?' '+cls:''}" role="table">${caption?`<caption class="ent-sr">${esc(caption)}</caption>`:''}<thead role="rowgroup"><tr role="row">${cols.map((c,i)=>`<th scope="col" role="columnheader"${numCls(i)}>${esc(c)}</th>`).join('')}</tr></thead><tbody role="rowgroup">${rows.map(r=>`<tr role="row">${r.map((v,i)=>`<td role="cell" data-label="${esc(cols[i]||'')}"${numCls(i)}>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const periodName=()=>{try{return doc.querySelector('#period-select')?.selectedOptions[0]?.textContent||''}catch(_){return ''}};
const bar=(v,max)=>`<span class="ent-bar" aria-hidden="true"><i style="width:${max>0?Math.max(2,Math.round(100*Math.max(0,v)/max)):0}%"></i></span>`;

/* ───────── 4 · Ventas y cobros (sustituye al punto de venta y a Caja) ───────── */
let salesTab='registro',salesQuery='',salesLimit=50;
function renderSales(){
 const root=doc.getElementById('view-ventas');if(!root||!state)return;
 const r=dateRange(),t=totals(state,r),pending=receivables(state).sort((a,b)=>b.age-a.age),pendingC=pending.reduce((a,x)=>a+x.due,0);
 const q=normalizeSearch(salesQuery);
 const list=state.ventas.filter(v=>within(r,v.fecha)).filter(v=>!q||normalizeSearch([v.id,v.cliente,v.estado,v.metodoPago].join(' ')).includes(q)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha))||String(b.ts||'').localeCompare(String(a.ts||'')));
 const tabs=[['registro','Registro'],['cobros','Por cobrar']];
 const body=salesTab==='cobros'
  ?(pending.length?tableOf(['Fecha','Documento','Cliente','Antigüedad','Saldo',''],pending.map(({s,due,age})=>[dateText(s.fecha),`<strong>${esc(s.id.slice(0,15))}</strong>`,esc(s.cliente||'Consumidor final'),`${intTxt(age)} días${age>30?' <span class="ent-flag">Vencida</span>':''}`,money(due),`<button type="button" class="ent-link" data-action="open-payment" data-id="${esc(s.id)}">Registrar cobro</button>`]),{caption:'Cartera por cobrar',numeric:[4]}):empty('No hay facturas con saldo pendiente.'))
  :`<label class="ent-search"><span class="ent-sr">Buscar ventas</span>${ICO('search')}<input type="search" id="ent-sales-q" placeholder="Buscar por cliente, documento o estado" value="${esc(salesQuery)}" autocomplete="off"></label>
   ${list.length?tableOf(['Fecha','Documento','Cliente','Total','Cobrado','Estado',''],list.slice(0,salesLimit).map(v=>[dateText(v.fecha),`<strong>${esc(v.id.slice(0,15))}</strong>`,esc(v.cliente||'Consumidor final'),mon(v.total),mon(v.cobrado??v.total),`<span class="ent-status" data-s="${esc(v.estado)}">${esc(v.estado)}</span>`,`<span class="ent-acts"><button type="button" class="ent-link" data-action="sale-detail" data-id="${esc(v.id)}">Ver</button>${v.estado!=='Anulada'&&n(v.total)>n(v.cobrado??v.total)?`<button type="button" class="ent-link" data-action="open-payment" data-id="${esc(v.id)}">Cobrar</button>`:''}</span>`]),{caption:'Ventas del período',numeric:[3,4],cls:'ent-table--sales'}):empty(q?'Ninguna venta coincide con la búsqueda.':'No hay ventas registradas en este período.')}
   ${list.length>salesLimit?`<div class="ent-more"><span>${intTxt(Math.min(salesLimit,list.length))} de ${intTxt(list.length)} ventas</span><button type="button" class="ent-btn" data-ent="sales-more">Mostrar ${intTxt(Math.min(50,list.length-salesLimit))} más</button></div>`:''}`;
 root.innerHTML=`<div class="ent-page">${pageHead('Ventas y cobros',{actions:btn('Exportar CSV','data-action="export-sales"')+btn(ICO('plus')+'<span>Registrar venta</span>','data-ent="new-sale"',true)})}
  <div class="ent-figures ent-figures-3">${figure('Facturado',t.invoiced)}${figure('Cobrado',t.collected)}${figure('Por cobrar · total',pendingC)}</div>
  <div class="ent-tabs" role="tablist" aria-label="Ventas">${tabs.map(([id,l])=>`<button type="button" role="tab" id="ent-st-${id}" aria-selected="${salesTab===id}" aria-controls="ent-sales-panel" data-ent-sales-tab="${id}">${l}${id==='cobros'&&pending.length?` <span class="ent-count">${pending.length}</span>`:''}</button>`).join('')}</div>
  <div id="ent-sales-panel" role="tabpanel" aria-labelledby="ent-st-${salesTab}">${body}</div></div>`;
}
/* Formulario de venta empresarial: el mismo motor de ventas (FIFO, cobro y atribución) sin terminal POS. */
function openSaleForm(){
 if(typeof formSale!=='function')return;formSale();
 const title=doc.getElementById('modal-title');if(title)title.textContent='Registrar venta';
 const submit=doc.querySelector('#modal-content form[data-form="sale"] [type=submit]');if(submit)submit.textContent='Registrar venta';
}

/* ───────── 5 · Resumen de empresa ───────── */
function lineageOf(c,reg){const ni=reg.niches.find(x=>x.id===c.nicheId),ma=ni&&reg.macros.find(x=>x.id===ni.parent),sub=reg.subs.find(x=>x.id===c.subId);return{macro:ma,niche:ni,sub}}
function renderCompanyHome(){
 /* Öken 22 · Resumen en bento: resultado a la izquierda, flujo mensual al centro, cartera y acciones a la derecha,
    ventas recientes y operación abajo. Cifras: totals() y monthly() sin cambios de cálculo. */
 const root=doc.getElementById('view-dashboard');if(!root||!state)return;
 const U=window.OkenUI,reg=registry(),c=reg.companies.find(x=>x.id===active().id)||active(),r=dateRange(),pr=previousRange(),t=totals(state,r),p=pr?totals(state,pr):null;
 const lin=lineageOf(c,reg),rec=receivables(state),pending=rec.reduce((a,x)=>a+x.due,0),overdue=rec.filter(x=>x.age>30);
 const productsActive=(state.catalogo||[]).filter(x=>x.activo!==false);
 let low=0;try{low=invAggregate().filter(x=>x.activo!==false&&x.qty<=n(x.minStock)).length}catch(_){}
 const path=[lin.macro&&['macronicho',lin.macro.name],lin.niche&&['nicho',lin.niche.name],lin.sub&&['nicho',lin.sub.name]].filter(Boolean);
 const strategic=[['Cliente objetivo',c.customer],['Necesidad',c.need],['Propuesta de valor',c.promise],['Próxima validación',c.next]];
 const ops=[['ventas','Ventas y cobros',pending>0?money(pending)+' por cobrar':'Sin saldos pendientes'],['inventario','Inventario',intTxt(productsActive.length)+' productos activos · '+(low?intTxt(low)+' bajo el mínimo':'sin alertas de stock')],['compras','Compras',intTxt((state.compras||[]).length)+' recepciones'],['crm','Clientes',intTxt((state.clientes||[]).length)+' cuentas'],['finanzas','Finanzas',intTxt((state.egresos||[]).filter(x=>within(r,x.fecha)).length)+' gastos en el período']].filter(([id])=>doc.getElementById('view-'+id));
 const per=esc(periodName()),dl=(a,b,g=true)=>U&&p?U.delta(a,b,g):'',big=c=>U?U.bigMoney(c):esc(signedMoney(c));
 const arrow=(attrs,l)=>U?U.arrow(attrs,l):'';
 const stat=(label,v,prev,goodUp)=>`<article class="q-card" data-q-fig="${label}"><div class="q-statline"><div><small>${label}</small><b class="q-val">${signedMoney(v)}</b></div>${dl(v,prev,goodUp)}</div></article>`;
 const left=`<div class="q-col"><article class="q-card"><div class="q-card-head"><div><h2>Resultado neto</h2><p class="q-sub">${esc(c.name||'Empresa')} · ${per}</p></div>${arrow('data-view="inteligencia"','Abrir informes de la empresa')}</div>
  <div class="q-feature${t.net<0?' is-negative':''}" data-q-fig="Neto"><small>Ingresos − egresos</small><div class="q-num q-val">${t.net<0?'−':''}${big(Math.abs(t.net))}</div><div class="q-meta"><span>Cobrado menos gastado</span>${dl(t.net,p?.net)}</div></div></article>
  ${stat('Ingresos',t.collected,p?.collected,true)}${stat('Egresos',t.spent,p?.spent,false)}</div>`;
 const keys=monthKeys(12),m=monthly([state],keys);
 const lab=k=>{const [y,mm]=k.split('-').map(Number);return new Date(y,mm-1,1).toLocaleDateString('es-DO',{month:'short'}).replace('.','').toUpperCase()};
 const hasMonthly=m.some(x=>x.collected||x.spent);
 const center=`<article class="q-card q-main"><div class="q-card-head"><div style="display:flex;align-items:center;gap:12px"><span class="q-icowrap" aria-hidden="true">${ICO('trend')}</span><h2>Flujo mensual</h2></div>${U&&hasMonthly?`<div style="display:flex;gap:8px;align-items:center">${U.seg('q-co-bars',['Ingresos','Egresos','Neto'],'Ingresos')}${arrow('data-view="inteligencia"','Ver informes')}</div>`:''}</div>
  ${U&&hasMonthly?U.chart('q-co-bars',{type:'bars',title:'Últimos 12 meses de '+(c.name||'la empresa'),labels:keys.map(lab),series:{Ingresos:m.map(x=>x.collected),Egresos:m.map(x=>x.spent),Neto:m.map(x=>x.collected-x.spent)},active:'Ingresos',fmt:'money'},'q-chart-lg')+'<p class="q-sub">Cobros y gastos de los últimos 12 meses · el mes en curso se destaca con su variación frente al anterior.</p>':`<p class="q-sub">Aún no hay cobros ni gastos para graficar.</p>`}</article>`;
 const right=`<div class="q-col"><article class="q-card" data-q-fig="Por cobrar"><div class="q-card-head"><div><h2>Por cobrar</h2><p class="q-sub">Saldo total pendiente</p></div>${arrow('data-view="ventas"','Abrir ventas y cobros')}</div>
  <div class="q-num q-val">${big(pending)}</div>
  <ul class="q-list"><li><span><span class="q-status ${rec.length?'is-warn':'is-ok'}">Facturas con saldo</span></span><b>${intTxt(rec.length)}</b></li><li><span><span class="q-status ${overdue.length?'is-bad':'is-ok'}">Vencidas +30 días</span></span><b>${intTxt(overdue.length)}</b></li></ul></article>
  <article class="q-card"><h2>Acciones rápidas</h2><div class="q-actions"><button type="button" class="q-pillbtn is-primary" data-ent="new-sale">${ICO('plus')}<span>Venta</span></button><button type="button" class="q-pillbtn" data-action="open-expense">Gasto</button>${doc.getElementById('view-bancos')?'<button type="button" class="q-pillbtn" data-view="bancos">Bancos</button>':''}<button type="button" class="q-pillbtn" data-view="inteligencia">Informes</button></div></article></div>`;
 const recent=validSales(state).slice().sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha))||String(b.ts||'').localeCompare(String(a.ts||''))).slice(0,6);
 const dot=v=>{const due=n(v.total)-n(v.cobrado??v.total);return due>0.004?`<span class="q-status is-warn">${esc(v.estado||'Pendiente')}</span>`:`<span class="q-status is-ok">${esc(v.estado||'Pagada')}</span>`};
 const sales=`<article class="q-card q-span2"><div class="q-card-head"><div><h2>Ventas recientes</h2><p class="q-sub">Últimas ${intTxt(recent.length)} ventas registradas</p></div>${arrow('data-view="ventas"','Abrir el registro de ventas')}</div>
  ${recent.length?`<div class="ent-table-wrap q-flat"><table class="q-table co-sales-table"><thead><tr><th scope="col">Cliente</th><th scope="col">Fecha</th><th scope="col">Estado</th><th scope="col" class="num">Total</th><th scope="col" class="num">Cobrado</th><th scope="col"><span class="sr-only">Detalle</span></th></tr></thead><tbody>${recent.map(v=>`<tr><td><span class="q-name"><span class="q-ava" aria-hidden="true">${esc((v.cliente||'C').slice(0,1).toUpperCase())}</span><span>${esc(v.cliente||'Consumidor final')}<small>${esc(String(v.id).slice(0,15))}</small></span></span></td><td>${esc(dateText(v.fecha))}</td><td>${dot(v)}</td><td class="num">${mon(v.total)}</td><td class="num">${mon(v.cobrado??v.total)}</td><td class="num"><button type="button" class="q-pillbtn q-pillbtn-sm" data-action="sale-detail" data-id="${esc(v.id)}" aria-label="Ver venta de ${esc(v.cliente||'Consumidor final')}">Ver</button></td></tr>`).join('')}</tbody></table></div>`:`<p class="q-sub">No hay ventas registradas.</p>`}</article>`;
 const opCard=`<article class="q-card"><div class="q-card-head"><div><h2>Operación</h2><p class="q-sub">Gestión empresarial</p></div></div><div class="q-list q-links">${ops.map(([id,l,d])=>`<button type="button" class="q-link" data-view="${id}"><span>${esc(l)}<small>${esc(d)}</small></span>${ICO('right')}</button>`).join('')}</div></article>`;
 const strat=`<article class="q-card q-span3 q-strategy"><div class="q-card-head"><div><h2>Estrategia</h2><p class="q-sub">Definición de la empresa en el mercado</p></div><div class="q-actions">${[['mercado','Mercado'],['producto','Productos'],['experiencia','Experiencia']].map(([id,l])=>`<button type="button" class="q-pillbtn" data-view="${id}">${l}</button>`).join('')}</div></div><dl class="q-dl">${strategic.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${v?esc(v):'<span class="ent-muted">Por definir</span>'}</dd></div>`).join('')}</dl></article>`;
 const crumbs=path.length?path.map(([route,name])=>`<button type="button" class="ent-crumb" data-view="${route}">${esc(name)}</button>`).join('<span aria-hidden="true"> / </span>'):'<button type="button" class="ent-crumb" data-view="empresas">Sin clasificar en el mercado</button>';
 root.innerHTML=`<div class="q-page co-home"><header class="q-hello"><div><h1>${esc(c.name||'Empresa')}</h1><p class="q-crumbs">${crumbs}</p></div><div class="q-hello-actions"><span class="q-chip">${esc(c.stage||'Sin etapa')}</span><button type="button" class="q-pillbtn" data-view="inteligencia">${ICO('trend')}<span>Informes</span></button></div></header>
  <div class="q-bento" aria-label="Resultado del período · ${per}">${left}${center}${right}${sales}${opCard}${strat}</div></div>`;
}

/* ───────── 6 · Analítica avanzada ─────────
   Öken 17: la analítica vive en src/oken-analytics.js sobre el motor único src/oken-finance.js.
   Este módulo solo aporta el alcance (grupo/empresa) y los datos leídos de cada empresa. */
let scope='group';
const setScope=s=>{scope=s==='company'?'company':'group'};
function renderIntel(){
 const root=doc.getElementById('view-inteligencia');if(!root)return;
 if(!groupCache){root.innerHTML=`<div class="ent-page"><p class="ent-loading" role="status">Leyendo los datos de ${intTxt(registry().companies.length)} empresas…</p></div>`;loadGroup().then(()=>{if(view==='inteligencia')renderIntel()});return}
 if(!window.OkenAnalytics){root.innerHTML=`<div class="ent-page">${empty('El módulo de Informes no está disponible.')}</div>`;return}
 window.OkenAnalytics.render(root,groupRows());
}

/* ───────── 7 · Integración con el motor ───────── */
function ensureView(id,label){if(!doc.getElementById('view-'+id)){const el=doc.createElement('div');el.id='view-'+id;el.className='section';doc.querySelector('main.workspace')?.append(el);}if(typeof navTitle==='object')navTitle[id]=label;}
ensureView('inteligencia','Informes');
if(typeof navTitle==='object'){navTitle.ventas='Ventas y cobros';navTitle.dashboard='Resumen';delete navTitle.caja;}
renderVentas=renderSales;renderDashboard=renderCompanyHome;
const COMPANY_ROUTES=new Set(['dashboard','ventas','finanzas','catalogo','inventario','compras','proveedores','crm','agenda','campanas','analitica','intelligence','estratega','integridad','configuracion']);
const prevRender=render;
render=function(){const r=prevRender.apply(this,arguments);if(view==='inteligencia'){try{renderIntel()}catch(e){console.error(e)}}return r};
const prevGo=go;
go=function(id,...rest){
 if(id==='caja'){salesTab='cobros';id='ventas';}
 if(id==='analitica-grupo'){scope='group';id='inteligencia';}
 else if(id==='inteligencia'&&view!=='inteligencia')scope=COMPANY_ROUTES.has(view)?'company':'group';
 return prevGo.call(this,id,...rest);
};
/* Al guardar cualquier operación, la analítica del grupo vuelve a leer la empresa activa desde «state». */
doc.addEventListener('click',e=>{
 const t=e.target.closest('[data-ent],[data-ent-sales-tab],[data-ent-scope],[data-ent-open],[data-ent-go]');if(!t)return;
 if(t.dataset.ent==='new-sale'){openSaleForm();return}
 if(t.dataset.ent==='sales-more'){salesLimit+=50;renderSales();return}
 if(t.dataset.entSalesTab){salesTab=t.dataset.entSalesTab;salesLimit=50;renderSales();doc.getElementById('ent-st-'+salesTab)?.focus();return}
  if(t.dataset.entScope){scope=t.dataset.entScope;renderIntel();if(window.OkenNav)OkenNav.render();return}
 if(t.dataset.entOpen){openCompanyAt(t.dataset.entOpen,'inteligencia');return}
 if(t.dataset.entGo){const g=t.dataset.entGo;if(g.startsWith('view:'))go(g.slice(5));else if(g.startsWith('open:'))openCompanyAt(g.slice(5),'dashboard');else if(g.startsWith('inteligencia-')){renderIntel();}}
});
function openCompanyAt(id,route){
 if(id===active().id){if(route==='inteligencia')scope='company';go(route);return}
 const b=doc.createElement('button');b.type='button';b.hidden=true;b.dataset.chora='company-open';b.dataset.id=id;b.dataset.route=route;doc.body.append(b);b.click();b.remove();
}
/* Teclado en pestañas: flechas izquierda/derecha */
doc.addEventListener('keydown',e=>{const tab=e.target.closest?.('.ent-tabs [role=tab]');if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const all=[...tab.parentElement.querySelectorAll('[role=tab]')];let i=all.indexOf(tab);i=e.key==='Home'?0:e.key==='End'?all.length-1:(i+(e.key==='ArrowRight'?1:-1)+all.length)%all.length;all[i].click();});
doc.addEventListener('input',e=>{if(e.target.id==='ent-sales-q'){salesQuery=e.target.value;salesLimit=50;const pos=e.target.selectionStart;renderSales();const q=doc.getElementById('ent-sales-q');if(q){q.focus();q.setSelectionRange(pos,pos)}}});
/* Cambiar el período vuelve a dibujar la analítica (los datos de otras empresas ya están en memoria). */
doc.addEventListener('change',e=>{if(e.target.id==='period-select'&&view==='inteligencia')setTimeout(renderIntel,0)});
/* Registrar operación: la venta abre el formulario empresarial. */
if(typeof registerChoices!=='undefined'){const i=registerChoices.findIndex(x=>x[3]==='ventas');if(i>=0)registerChoices[i]=['▤','Registrar venta','Factura, cobro y costo FIFO','','ent-new-sale'];}
doc.addEventListener('click',e=>{const t=e.target.closest('[data-action="ent-new-sale"]');if(t){e.preventDefault();e.stopImmediatePropagation();try{closeRegister()}catch(_){}openSaleForm();}},true);
/* Arranque directo en la analítica de una empresa (al abrirla desde el grupo). */
try{if(view==='inteligencia'){scope='company';doc.querySelectorAll('.section').forEach(el=>el.classList.toggle('active',el.id==='view-inteligencia'));}}catch(_){}
window.addEventListener('focus',()=>{if(view==='inteligencia'&&scope==='group')loadGroup(true).then(()=>{if(view==='inteligencia')renderIntel()})});

window.OkenEnterprise=Object.freeze({version:VERSION,totals,receivables,previousRange,monthly,monthKeys,loadGroup,renderIntel,renderSales,renderCompanyHome,openSaleForm,setScope,scope:()=>scope,companyRoutes:COMPANY_ROUTES,groupRows});
})();
