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
const MONTHS=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const monthLabel=key=>{const [y,m]=key.split('-').map(Number);return MONTHS[m-1]+' '+String(y).slice(2)};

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

/* Serie mensual: columnas de ingresos y egresos + línea de neto, con tabla accesible. */
function seriesChart(rows,title){
 const W=640,H=180,P=28,max=Math.max(1,...rows.flatMap(r=>[r.collected,r.spent,Math.abs(r.net)]));
 const step=(W-P*2)/rows.length,bw=Math.max(4,Math.min(14,step/3));const y=v=>H-P-(H-P*2)*(v/max);const zero=y(0);
 const cols=rows.map((r,i)=>{const x=P+i*step+step/2;return `<rect x="${(x-bw-1).toFixed(1)}" y="${y(Math.max(0,r.collected)).toFixed(1)}" width="${bw}" height="${Math.max(0,zero-y(Math.max(0,r.collected))).toFixed(1)}" rx="2" class="ent-c-in"/><rect x="${(x+1).toFixed(1)}" y="${y(Math.max(0,r.spent)).toFixed(1)}" width="${bw}" height="${Math.max(0,zero-y(Math.max(0,r.spent))).toFixed(1)}" rx="2" class="ent-c-out"/><text x="${x.toFixed(1)}" y="${H-8}" class="ent-c-lbl">${monthLabel(r.key)}</text>`}).join('');
 const line=rows.map((r,i)=>`${i?'L':'M'}${(P+i*step+step/2).toFixed(1)} ${Math.min(H-P,Math.max(4,y(r.net))).toFixed(1)}`).join(' ');
 return `<figure class="ent-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}: ingresos, egresos y neto de los últimos ${rows.length} meses"><line x1="${P}" x2="${W-P}" y1="${zero}" y2="${zero}" class="ent-c-axis"/>${cols}<path d="${line}" class="ent-c-net"/></svg>
 <figcaption><span class="ent-key ent-key-in">Ingresos</span><span class="ent-key ent-key-out">Egresos</span><span class="ent-key ent-key-net">Neto</span></figcaption>
 <details class="ent-data"><summary>Ver datos</summary>${tableOf(['Mes','Ingresos','Egresos','Neto','Facturado'],rows.map(r=>[monthLabel(r.key),money(r.collected),money(r.spent),signedMoney(r.net),money(r.invoiced)]),{caption:title,numeric:[1,2,3,4]})}</details></figure>`;
}

/* ───────── 4 · Ventas y cobros (sustituye al punto de venta y a Caja) ───────── */
let salesTab='registro',salesQuery='';
function renderSales(){
 const root=doc.getElementById('view-ventas');if(!root||!state)return;
 const r=dateRange(),t=totals(state,r),pending=receivables(state).sort((a,b)=>b.age-a.age),pendingC=pending.reduce((a,x)=>a+x.due,0);
 const q=normalizeSearch(salesQuery);
 const list=state.ventas.filter(v=>within(r,v.fecha)).filter(v=>!q||normalizeSearch([v.id,v.cliente,v.estado,v.metodoPago].join(' ')).includes(q)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha))||String(b.ts||'').localeCompare(String(a.ts||'')));
 const tabs=[['registro','Registro'],['cobros','Por cobrar']];
 const body=salesTab==='cobros'
  ?(pending.length?tableOf(['Fecha','Documento','Cliente','Antigüedad','Saldo',''],pending.map(({s,due,age})=>[dateText(s.fecha),`<strong>${esc(s.id.slice(0,15))}</strong>`,esc(s.cliente||'Consumidor final'),`${intTxt(age)} días${age>30?' <span class="ent-flag">Vencida</span>':''}`,money(due),`<button type="button" class="ent-link" data-action="open-payment" data-id="${esc(s.id)}">Registrar cobro</button>`]),{caption:'Cartera por cobrar',numeric:[4]}):empty('No hay facturas con saldo pendiente.'))
  :`<label class="ent-search"><span class="ent-sr">Buscar ventas</span>${ICO('search')}<input type="search" id="ent-sales-q" placeholder="Buscar por cliente, documento o estado" value="${esc(salesQuery)}" autocomplete="off"></label>
   ${list.length?tableOf(['Fecha','Documento','Cliente','Total','Cobrado','Estado',''],list.slice(0,200).map(v=>[dateText(v.fecha),`<strong>${esc(v.id.slice(0,15))}</strong>`,esc(v.cliente||'Consumidor final'),mon(v.total),mon(v.cobrado??v.total),`<span class="ent-status" data-s="${esc(v.estado)}">${esc(v.estado)}</span>`,`<button type="button" class="ent-link" data-action="sale-detail" data-id="${esc(v.id)}">Ver</button>${v.estado!=='Anulada'&&n(v.total)>n(v.cobrado??v.total)?` <button type="button" class="ent-link" data-action="open-payment" data-id="${esc(v.id)}">Cobrar</button>`:''}`]),{caption:'Ventas del período',numeric:[3,4],cls:'ent-table--sales'}):empty(q?'Ninguna venta coincide con la búsqueda.':'No hay ventas registradas en este período.')}
   ${list.length>200?`<p class="ent-note">Se muestran las 200 más recientes. Exporta el CSV para ver todas.</p>`:''}`;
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
 const root=doc.getElementById('view-dashboard');if(!root||!state)return;
 const reg=registry(),c=reg.companies.find(x=>x.id===active().id)||active(),r=dateRange(),pr=previousRange(),t=totals(state,r),p=pr?totals(state,pr):null;
 const lin=lineageOf(c,reg),pending=receivables(state).reduce((a,x)=>a+x.due,0);
 const productsActive=(state.catalogo||[]).filter(x=>x.activo!==false);
 let low=0;try{low=invAggregate().filter(x=>x.activo!==false&&x.qty<=n(x.minStock)).length}catch(_){}
 const path=[lin.macro&&['macronicho',lin.macro.name],lin.niche&&['nicho',lin.niche.name],lin.sub&&['nicho',lin.sub.name]].filter(Boolean);
 const strategic=[['Cliente objetivo',c.customer],['Necesidad',c.need],['Propuesta de valor',c.promise],['Próxima validación',c.next]];
 const ops=[['ventas','Ventas y cobros',pending>0?money(pending)+' por cobrar':'Sin saldos pendientes'],['catalogo','Catálogo',intTxt(productsActive.length)+' productos activos'],['inventario','Inventario',low?intTxt(low)+' bajo el mínimo':'Sin alertas de stock'],['compras','Compras',intTxt((state.compras||[]).length)+' recepciones'],['crm','Clientes',intTxt((state.clientes||[]).length)+' cuentas'],['finanzas','Finanzas',intTxt((state.egresos||[]).filter(x=>within(r,x.fecha)).length)+' gastos en el período']].filter(([id])=>doc.getElementById('view-'+id));
 root.innerHTML=`<div class="ent-page">${pageHead(c.name||'Empresa',{kicker:'Empresa',sub:path.length?path.map(([route,name])=>`<button type="button" class="ent-crumb" data-view="${route}">${esc(name)}</button>`).join('<span aria-hidden="true"> / </span>'):'<button type="button" class="ent-crumb" data-view="empresas">Sin clasificar en el mercado</button>',actions:`<span class="ent-stage">${esc(c.stage||'Sin etapa')}</span>`+btn(ICO('trend')+'<span>Analítica</span>','data-view="inteligencia"')})}
  <div class="ent-figures ent-figures-3" aria-label="Resultado del período · ${esc(periodName())}">${figure('Ingresos',t.collected,{prev:p?.collected})}${figure('Egresos',t.spent,{prev:p?.spent,goodUp:false})}${figure('Neto',t.net,{prev:p?.net,neg:true})}</div>
  <div class="ent-split">
   ${section('Estrategia',`<dl class="ent-dl">${strategic.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${v?esc(v):'<span class="ent-muted">Por definir</span>'}</dd></div>`).join('')}</dl><div class="ent-chips">${[['mercado','Mercado'],['producto','Productos'],['experiencia','Experiencia'],['validacion','Validación']].map(([id,l])=>`<button type="button" class="ent-chip" data-view="${id}">${l}</button>`).join('')}</div>`)}
   ${section('Operación',`<div class="ent-rows">${ops.map(([id,l,d])=>`<button type="button" class="ent-row" data-view="${id}"><span>${esc(l)}</span><small>${esc(d)}</small>${ICO('right')}</button>`).join('')}</div>`)}
  </div></div>`;
}

/* ───────── 6 · Analítica avanzada ───────── */
const DIMENSIONS=[['financiera','Financiera'],['empresarial','Empresarial'],['comercial','Comercial'],['mercado','Mercado'],['productos','Productos'],['experiencia','Experiencia'],['predictiva','Predictiva'],['ejecutiva','Ejecutiva']];
let dim='financiera',scope='group';
const setScope=s=>{scope=s};
function scopeRows(){
 const rows=groupRows().filter(x=>x.snap.status==='ok');
 return scope==='group'?rows:rows.filter(x=>x.c.id===active().id);
}
function dimFinanciera(rows,r,pr){
 const t=agg(rows,r),p=pr?agg(rows,pr):null,keys=monthKeys(12),series=monthly(rows.map(x=>x.snap.data),keys);
 const gm=t.goods?100*t.gross/t.goods:NaN,pgm=p&&p.goods?100*p.gross/p.goods:NaN;
 return `<div class="ent-figures ent-figures-3">${figure('Ingresos cobrados',t.collected,{prev:p?.collected})}${figure('Egresos',t.spent,{prev:p?.spent,goodUp:false})}${figure('Neto',t.net,{prev:p?.net,neg:true})}</div>
 <div class="ent-figures ent-figures-3 is-secondary">${figure('Facturado',t.invoiced,{prev:p?.invoiced})}${figure('Costo de ventas (FIFO)',t.cogs,{prev:p?.cogs,goodUp:false})}<div class="ent-figure"><span class="ent-figure-label">Margen bruto</span><strong>${pctTxt(gm)}</strong>${p?`<span class="ent-delta">${Number.isFinite(pgm)?'Anterior: '+pctTxt(pgm):'Sin base comparable'}</span>`:''}</div></div>
 ${section('Evolución de 12 meses',seriesChart(series,'Evolución financiera'))}
 <p class="ent-note">Ingresos = cobros registrados (los reembolsos restan). Egresos = gastos registrados. Facturado y costo FIFO se toman de las ventas confirmadas. Las compras de mercancía no son egresos en este cálculo.</p>`;
}
function agg(rows,r){const z={collected:0,spent:0,net:0,invoiced:0,cogs:0,gross:0,goods:0,count:0};for(const x of rows){const t=totals(x.snap.data,r);for(const k in z)z[k]+=t[k];}return z;}
function dimEmpresarial(rows,r,pr){
 const all=groupRows().filter(x=>x.snap.status==='ok');
 const data=all.map(x=>({c:x.c,t:totals(x.snap.data,r),p:pr?totals(x.snap.data,pr):null}));
 const totIn=data.reduce((a,x)=>a+x.t.collected,0),totNet=data.reduce((a,x)=>a+x.t.net,0),maxIn=Math.max(0,...data.map(x=>x.t.collected));
 const unread=groupRows().filter(x=>x.snap.status!=='ok');
 const rowsHtml=data.sort((a,b)=>b.t.collected-a.t.collected).map(x=>[`<button type="button" class="ent-link" data-ent-open="${esc(x.c.id)}">${esc(x.c.name)}</button>${x.c.id===active().id?' <span class="ent-muted">· activa</span>':''}`,`${money(x.t.collected)} ${bar(x.t.collected,maxIn)}`,money(x.t.spent),signedMoney(x.t.net),totIn?pctTxt(100*x.t.collected/totIn):'—',totNet&&totNet>0?pctTxt(100*x.t.net/totNet):'—',x.p?pctTxt(change(x.t.collected,x.p.collected)).replace('NaN','—'):'—',esc(x.c.stage||'—')]);
 return `${scope==='company'?`<p class="ent-note">Posición de ${esc(active().name)} dentro del grupo.</p>`:''}
 ${section('Participación y contribución',tableOf(['Empresa','Ingresos','Egresos','Neto','Participación','Contribución al neto','Crecimiento','Etapa'],rowsHtml,{caption:'Empresas del grupo',numeric:[2,3,4,5,6]})||empty('No hay empresas con datos.'))}
 ${unread.length?`<p class="ent-note">Sin datos legibles: ${unread.map(x=>esc(x.c.name)).join(', ')}. Abre cada empresa al menos una vez para crear su base.</p>`:''}
 <p class="ent-note">Participación = ingresos de la empresa / ingresos del grupo. La contribución al neto solo se calcula si el neto del grupo es positivo. Crecimiento = variación de ingresos frente al período anterior equivalente.</p>`;
}
function dimComercial(rows,r){
 const sales=rows.flatMap(x=>validSales(x.snap.data).filter(s=>within(r,s.fecha)).map(s=>({s,c:x.c})));
 const inv=sales.reduce((a,x)=>a+Math.round(n(x.s.total)*100),0),count=sales.length;
 const clients=new Map();for(const x of rows)for(const s of validSales(x.snap.data)){if(!s.clienteId||s.fecha>r.end)continue;const k=x.c.id+'|'+s.clienteId;const e=clients.get(k)||{name:s.cliente||'Cliente',company:x.c.name,orders:0,inRange:0,amount:0};e.orders++;if(within(r,s.fecha)){e.inRange++;e.amount+=Math.round(n(s.total)*100)}clients.set(k,e);}
 const buyers=[...clients.values()],repeat=buyers.filter(x=>x.orders>=2).length;
 const rec=rows.flatMap(x=>receivables(x.snap.data)),recAll=rec.reduce((a,x)=>a+x.due,0),rec30=rec.filter(x=>x.age>30).reduce((a,x)=>a+x.due,0);
 const methods=new Map();for(const x of rows)for(const s of validSales(x.snap.data))for(const p of s.pagos||[])if(within(r,p.fecha)&&n(p.monto)>0){const k=p.metodo||'Otro';methods.set(k,(methods.get(k)||0)+Math.round(n(p.monto)*100));}
 const mTot=[...methods.values()].reduce((a,b)=>a+b,0),top=buyers.filter(x=>x.inRange).sort((a,b)=>b.amount-a.amount).slice(0,10);
 return `<div class="ent-figures ent-figures-4">${stat('Ventas',intTxt(count))}${stat('Ticket promedio',count?money(Math.round(inv/count)):'—')}${stat('Clientes con compras',intTxt(buyers.filter(x=>x.inRange).length))}${stat('Recompra',buyers.length?pctTxt(100*repeat/buyers.length):'—','Clientes con 2 o más compras')}</div>
 <div class="ent-figures ent-figures-2 is-secondary">${figure('Por cobrar · total',recAll)}${figure('Vencido · más de 30 días',rec30)}</div>
 <div class="ent-split">${section('Clientes principales',tableOf(['Cliente','Empresa','Ventas','Facturado'],top.map(x=>[esc(x.name),esc(x.company),intTxt(x.inRange),money(x.amount)]),{caption:'Clientes principales',numeric:[2,3]})||empty('Sin ventas a clientes identificados en el período.'))}
 ${section('Medios de cobro',mTot?`<div class="ent-rank">${[...methods].sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div><span>${esc(k)}</span>${bar(v,mTot)}<strong>${pctTxt(100*v/mTot)}</strong></div>`).join('')}</div>`:empty('Sin cobros en el período.'))}</div>`;
}
const stat=(label,value,hint='')=>`<div class="ent-figure"><span class="ent-figure-label">${esc(label)}</span><strong>${value}</strong>${hint?`<span class="ent-delta">${esc(hint)}</span>`:''}</div>`;
function dimMercado(rows,r){
 const reg=registry();
 if(scope==='group'){
  const by=new Map();for(const x of rows){const l=lineageOf(x.c,reg),key=l.macro?.name||'Sin macronicho',nk=l.niche?.name||'Sin nicho';const t=totals(x.snap.data,r);const m=by.get(key)||{in:0,net:0,companies:0,niches:new Map()};m.in+=t.collected;m.net+=t.net;m.companies++;const nn=m.niches.get(nk)||{in:0,net:0,companies:0};nn.in+=t.collected;nn.net+=t.net;nn.companies++;m.niches.set(nk,nn);by.set(key,m);}
  const tot=[...by.values()].reduce((a,x)=>a+x.in,0);
  const out=[...by].sort((a,b)=>b[1].in-a[1].in).flatMap(([k,m])=>[[`<strong>${esc(k)}</strong>`,intTxt(m.companies),money(m.in),signedMoney(m.net),tot?pctTxt(100*m.in/tot):'—'],...[...m.niches].sort((a,b)=>b[1].in-a[1].in).map(([nk,nn])=>[`<span class="ent-indent">${esc(nk)}</span>`,intTxt(nn.companies),money(nn.in),signedMoney(nn.net),tot?pctTxt(100*nn.in/tot):'—'])]);
  return section('Ingresos por macronicho y nicho',tableOf(['Mercado','Empresas','Ingresos','Neto','Participación'],out,{caption:'Mercado',numeric:[1,2,3,4]})||empty('Sin datos.'))+`<p class="ent-note">Cada empresa se asigna a su nicho en Arquitectura empresarial. <button type="button" class="ent-link" data-view="mercado">Ver mercado</button></p>`;
 }
 const lines=rows.flatMap(x=>validSales(x.snap.data).filter(s=>within(r,s.fecha)).flatMap(s=>s.detalle||[]));
 const seg=(key)=>{const m=new Map();for(const d of lines){const k=d.segment?.[key]||'Sin clasificar';const e=m.get(k)||{v:0,c:0};e.v+=Math.round(n(d.neto??n(d.cantidad)*n(d.precio))*100);e.c+=Math.round(n(d.costo_fifo)*100);m.set(k,e);}return [...m].sort((a,b)=>b[1].v-a[1].v);};
 const tbl=(title,key)=>{const s=seg(key),tot=s.reduce((a,[,e])=>a+e.v,0);return section(title,tableOf([title.split(' ').pop(),'Facturado','Margen','Participación'],s.map(([k,e])=>[esc(k),money(e.v),e.v?pctTxt(100*(e.v-e.c)/e.v):'—',tot?pctTxt(100*e.v/tot):'—']),{caption:title,numeric:[1,2,3]})||empty('Sin ventas en el período.'))};
 return `<div class="ent-split">${tbl('Ventas por nicho','nicho')}${tbl('Ventas por categoría','categoria')}</div><p class="ent-note">Segmentos según la ficha de cada producto en el momento de la venta.</p>`;
}
function dimProductos(rows,r){
 const m=new Map();for(const x of rows){const cat=new Map((x.snap.data.catalogo||[]).map(p=>[p.id,p]));for(const s of validSales(x.snap.data).filter(s=>within(r,s.fecha)))for(const d of s.detalle||[]){const k=x.c.id+'|'+d.productoId;const e=m.get(k)||{name:cat.get(d.productoId)?.nombre||d.nombre||'Producto',company:x.c.name,u:0,v:0,c:0};e.u+=n(d.cantidad);e.v+=Math.round(n(d.neto??n(d.cantidad)*n(d.precio))*100);e.c+=Math.round(n(d.costo_fifo)*100);m.set(k,e);}}
 const list=[...m.values()].sort((a,b)=>b.v-a.v),neg=list.filter(x=>x.v-x.c<0),max=list[0]?.v||0;
 const reg=registry(),strat=reg.products.filter(p=>scope==='group'||p.companyId===active().id),stages=new Map();for(const p of strat)stages.set(p.stage||'Sin etapa',(stages.get(p.stage||'Sin etapa')||0)+1);
 return `${section('Productos con mayor facturación',tableOf(['Producto',...(scope==='group'?['Empresa']:[]),'Unidades','Facturado','Margen','Margen %'],list.slice(0,12).map(x=>[esc(x.name),...(scope==='group'?[esc(x.company)]:[]),intTxt(x.u),`${money(x.v)} ${bar(x.v,max)}`,signedMoney(x.v-x.c),x.v?pctTxt(100*(x.v-x.c)/x.v):'—']),{caption:'Productos',numeric:scope==='group'?[2,3,4,5]:[1,2,3,4]})||empty('Sin ventas de productos en el período.'))}
 <div class="ent-split">${section('Margen negativo',neg.length?tableOf(['Producto','Margen'],neg.map(x=>[esc(x.name),signedMoney(x.v-x.c)]),{caption:'Productos con margen negativo',numeric:[1]}):empty('Ningún producto vendió por debajo de su costo FIFO.'))}
 ${section('Portafolio estratégico',strat.length?`<div class="ent-rank">${[...stages].map(([k,v])=>`<div><span>${esc(k)}</span>${bar(v,strat.length)}<strong>${intTxt(v)}</strong></div>`).join('')}</div><p class="ent-note"><button type="button" class="ent-link" data-view="producto">Ver productos estratégicos</button></p>`:empty('No hay productos registrados en la arquitectura.'))}</div>`;
}
function dimExperiencia(rows,r){
 const reg=registry(),fields=[['customer','Cliente'],['need','Necesidad'],['emotion','Emoción'],['promise','Propuesta'],['sustain','Sostenibilidad']];
 const comps=reg.companies.filter(c=>scope==='group'||c.id===active().id);
 const prof=tableOf(['Empresa','Perfil definido','Etapa','Próxima validación'],comps.map(c=>{const k=fields.filter(([f])=>String(c[f]||'').trim()).length;return[`<button type="button" class="ent-link" data-view="experiencia">${esc(c.name)}</button>`,`${k}/5 ${bar(k,5)}`,esc(c.stage||'—'),c.next?esc(c.next):'<span class="ent-muted">Por definir</span>']}),{caption:'Perfil de experiencia',numeric:[]});
 const t=today();let agenda=0,delivered=0,late=0,refunds=0,refundC=0;
 for(const x of rows)for(const s of validSales(x.snap.data)){if(s.is_agendada&&within(r,s.fecha)){agenda++;if(s.estado_entrega==='Entregada')delivered++;else if(s.estado_entrega!=='Cancelada'&&s.fecha_entrega&&s.fecha_entrega<t)late++;}for(const d of s.devoluciones||[])if(within(r,d.fecha)){refunds++;refundC+=Math.round(n(d.valor)*100);}}
 return `${section('Propuesta de experiencia',prof||empty('Sin empresas.'))}
 <div class="ent-figures ent-figures-4">${stat('Entregas agendadas',intTxt(agenda))}${stat('Entregadas',intTxt(delivered))}${stat('Con fecha vencida',intTxt(late))}${stat('Devoluciones',intTxt(refunds),refunds?'Valor: '+money(refundC):'')}</div>
 <p class="ent-note">Señales de experiencia basadas en registros: entregas, plazos y devoluciones. No incluye encuestas de satisfacción porque Öken no las registra.</p>`;
}
/* Regresión lineal simple sobre meses cerrados con actividad. */
function regression(ys){const k=ys.length,mx=(k-1)/2,my=ys.reduce((a,b)=>a+b,0)/k;let sxy=0,sxx=0;ys.forEach((v,i)=>{sxy+=(i-mx)*(v-my);sxx+=(i-mx)**2});const b=sxx?sxy/sxx:0,a=my-b*mx;const res=ys.map((v,i)=>v-(a+b*i));const sd=k>2?Math.sqrt(res.reduce((s,e)=>s+e*e,0)/(k-2)):0;return{a,b,sd,at:i=>a+b*i};}
function forecastOf(rows){
 const keys=monthKeys(13).slice(0,12),series=monthly(rows.map(x=>x.snap.data),keys);let start=series.findIndex(x=>x.collected||x.spent);
 if(start<0)return null;
 /* Un primer mes que empieza a mitad de mes no es comparable: se excluye salvo que el primer registro sea del día 1. */
 const first=rows.flatMap(x=>[...(x.snap.data.ventas||[]).filter(v=>v.estado!=='Anulada').flatMap(v=>(v.pagos||[]).map(p=>String(p.fecha||''))),...(x.snap.data.egresos||[]).map(e=>String(e.fecha||''))]).filter(d=>d.startsWith(series[start].key)).sort()[0];
 if(first&&Number(first.slice(8,10))>1)start++;
 const hist=series.slice(start);if(hist.length<3)return{hist,short:true};
 const fIn=regression(hist.map(x=>x.collected)),fOut=regression(hist.map(x=>x.spent)),fNet=regression(hist.map(x=>x.net)),k=hist.length;
 const [y,m]=keys[keys.length-1].split('-').map(Number);
 const next=[1,2,3].map(i=>{const d=new Date(y,m-1+i,1);const inc=Math.max(0,fIn.at(k-1+i)),out=Math.max(0,fOut.at(k-1+i)),net=inc-out;return{key:d.getFullYear()+'-'+pad(d.getMonth()+1),in:inc,out,net,low:Math.max(-out,net-fNet.sd),high:net+fNet.sd}});
 return{hist,next,slope:fIn.b-fOut.b,sd:fNet.sd};
}
function dimPredictiva(rows){
 const f=forecastOf(rows);
 if(!f||f.short)return empty(`La proyección necesita al menos 3 meses completos y cerrados con actividad${f?` (hay ${f.hist.length})`:''}. Öken no proyecta sin historial suficiente.`);
 const sc=x=>Math.round(x);
 return `${section('Proyección de los próximos 3 meses',tableOf(['Mes','Ingresos (base)','Egresos (base)','Neto conservador','Neto base','Neto favorable'],f.next.map(x=>[monthLabel(x.key),money(sc(x.in)),money(sc(x.out)),signedMoney(sc(x.low)),signedMoney(sc(x.net)),signedMoney(sc(x.high))]),{caption:'Escenarios',numeric:[1,2,3,4,5]}))}
 <div class="ent-figures ent-figures-2">${stat('Tendencia mensual del neto',signedMoney(sc(f.slope)),f.slope>=0?'Crece por mes':'Disminuye por mes')}${stat('Dispersión (±1 desviación)',money(sc(f.sd)),'Amplitud de los escenarios')}</div>
 <p class="ent-note">Método: regresión lineal de ingresos y egresos sobre ${f.hist.length} meses completos (desde ${monthLabel(f.hist[0].key)}); ninguno se proyecta por debajo de cero y el neto base es su diferencia. Los escenarios suman o restan una desviación estándar de los residuos del neto. Es una extrapolación de la tendencia, no una predicción garantizada.</p>`;
}
function dimEjecutiva(rows,r,pr){
 const out=[];const add=(sev,title,why,decision,link)=>out.push({sev,title,why,decision,link});
 const t=agg(rows,r),p=pr?agg(rows,pr):null;
 if(p){const dn=t.net-p.net,di=t.collected-p.collected,de=t.spent-p.spent;if(dn!==0){const driver=Math.abs(di)>=Math.abs(de)?(di>=0?'subieron los ingresos':'bajaron los ingresos')+' '+money(Math.abs(di)):(de>=0?'subieron los egresos':'bajaron los egresos')+' '+money(Math.abs(de));add(dn<0?'alta':'info',`El neto ${dn<0?'bajó':'subió'} ${money(Math.abs(dn))} frente al período anterior`,`Principalmente porque ${driver}.`,dn<0?'Revisar los egresos que más crecieron y la evolución de cobros.':'Identificar qué lo impulsó para sostenerlo.',['inteligencia-financiera','Ver evolución'])}}
 if(scope==='group'){
  const per=rows.map(x=>({c:x.c,t:totals(x.snap.data,r)}));
  for(const x of per.filter(x=>x.t.net<0))add('alta',`${x.c.name} tiene neto negativo: ${signedMoney(x.t.net)}`,`Egresos de ${money(x.t.spent)} frente a ingresos de ${money(x.t.collected)}.`,'Revisar su estructura de gastos o su ritmo de cobro.',['open:'+x.c.id,'Abrir empresa']);
  const tot=per.reduce((a,x)=>a+x.t.collected,0),lead=per.sort((a,b)=>b.t.collected-a.t.collected)[0];
  if(per.length>1&&tot>0&&lead&&lead.t.collected/tot>0.6)add('media',`${lead.c.name} concentra ${pctTxt(100*lead.t.collected/tot)} de los ingresos`,'El resultado del grupo depende de una sola empresa.','Evaluar el desarrollo de las demás empresas.',['inteligencia-empresarial','Ver participación']);
 }
 const rec=rows.flatMap(x=>receivables(x.snap.data)).filter(x=>x.age>30),recC=rec.reduce((a,x)=>a+x.due,0);
 if(recC>0)add('media',`${money(recC)} por cobrar con más de 30 días`,`${intTxt(rec.length)} facturas vencidas.`,'Priorizar la gestión de cobro.',scope==='company'?['view:ventas','Ver cartera']:['inteligencia-comercial','Ver comercial']);
 if(p&&t.goods&&p.goods){const g=100*t.gross/t.goods,pg=100*p.gross/p.goods;if(g-pg<=-3)add('media',`El margen bruto cayó ${pctTxt(pg-g)} puntos`,`Pasó de ${pctTxt(pg)} a ${pctTxt(g)}.`,'Revisar precios y costos de los productos más vendidos.',['inteligencia-productos','Ver productos'])}
 if(scope==='company'){try{const low=invAggregate().filter(x=>x.activo!==false&&x.qty<=n(x.minStock));if(low.length)add('media',`${intTxt(low.length)} productos en o bajo el stock mínimo`,low.slice(0,3).map(x=>x.nombre).join(', ')+(low.length>3?'…':''),'Planificar la reposición.',['view:inventario','Ver inventario'])}catch(_){}}
 const f=forecastOf(rows);if(f&&!f.short&&f.slope<0&&f.hist.length>=4)add('media','La tendencia del neto es descendente',`Cae ${money(Math.abs(Math.round(f.slope)))} por mes de media en ${f.hist.length} meses.`,'Analizar las causas antes de que se refleje en el período siguiente.',['inteligencia-predictiva','Ver proyección']);
 const head=`<div class="ent-figures ent-figures-3">${figure('Ingresos',t.collected,{prev:p?.collected})}${figure('Egresos',t.spent,{prev:p?.spent,goodUp:false})}${figure('Neto',t.net,{prev:p?.net,neg:true})}</div>`;
 const order={alta:0,media:1,info:2};
 return head+section('Lectura ejecutiva',out.length?`<ol class="ent-findings">${out.sort((a,b)=>order[a.sev]-order[b.sev]).map(x=>`<li class="ent-finding" data-sev="${x.sev}"><div><strong>${esc(x.title)}</strong><p><span class="ent-why">Por qué:</span> ${esc(x.why)}</p><p><span class="ent-why">Posible decisión:</span> ${esc(x.decision)}</p></div>${x.link?`<button type="button" class="ent-link" data-ent-go="${esc(x.link[0])}">${esc(x.link[1])}</button>`:''}</li>`).join('')}</ol>`:empty('No se detectan riesgos ni cambios relevantes con los datos disponibles.'))+`<p class="ent-note">Cada lectura se calcula a partir de registros reales del período seleccionado. Las decisiones son sugerencias para evaluar, no acciones automáticas.</p>`;
}
const DIM_RENDER={financiera:dimFinanciera,empresarial:dimEmpresarial,comercial:dimComercial,mercado:dimMercado,productos:dimProductos,experiencia:dimExperiencia,predictiva:dimPredictiva,ejecutiva:dimEjecutiva};
function renderIntel(){
 const root=doc.getElementById('view-inteligencia');if(!root)return;
 const a=active(),scopeSel=`<div class="ent-scope" role="group" aria-label="Alcance del análisis"><button type="button" data-ent-scope="group" aria-pressed="${scope==='group'}">Grupo</button><button type="button" data-ent-scope="company" aria-pressed="${scope==='company'}">${esc(a.name)}</button></div>`;
 const tabs=`<div class="ent-tabs ent-dims" role="tablist" aria-label="Dimensiones de inteligencia">${DIMENSIONS.map(([id,l])=>`<button type="button" role="tab" id="ent-dim-${id}" aria-selected="${dim===id}" aria-controls="ent-dim-panel" data-ent-dim="${id}" tabindex="${dim===id?0:-1}">${l}</button>`).join('')}</div>`;
 const extra=scope==='company'?`<div class="ent-chips">${[['analitica','Análisis detallado'],['intelligence','Öken Intelligence'],['estratega','Öken Estratega']].filter(([id])=>doc.getElementById('view-'+id)).map(([id,l])=>`<button type="button" class="ent-chip" data-view="${id}">${l}</button>`).join('')}</div>`:'';
 let body;
 if(!groupCache){body=`<p class="ent-loading" role="status">Leyendo los datos de ${intTxt(registry().companies.length)} empresas…</p>`;loadGroup().then(()=>{if(view==='inteligencia')renderIntel()});}
 else{const rows=scopeRows();try{body=rows.length?DIM_RENDER[dim](rows,dateRange(),previousRange()):empty('No hay datos legibles para este alcance.')}catch(err){console.error('Öken analítica',err);body=`<p class="ent-empty">No se pudo calcular esta dimensión. Los datos no se modificaron.</p>`}}
 root.innerHTML=`<div class="ent-page">${pageHead('Analítica avanzada',{kicker:scope==='group'?'Grupo':a.name,actions:scopeSel,sub:esc(periodName())})}${tabs}${extra}<div id="ent-dim-panel" role="tabpanel" aria-labelledby="ent-dim-${dim}">${body}</div></div>`;
}

/* ───────── 7 · Integración con el motor ───────── */
function ensureView(id,label){if(!doc.getElementById('view-'+id)){const el=doc.createElement('div');el.id='view-'+id;el.className='section';doc.querySelector('main.workspace')?.append(el);}if(typeof navTitle==='object')navTitle[id]=label;}
ensureView('inteligencia','Analítica avanzada');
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
 const t=e.target.closest('[data-ent],[data-ent-sales-tab],[data-ent-dim],[data-ent-scope],[data-ent-open],[data-ent-go]');if(!t)return;
 if(t.dataset.ent==='new-sale'){openSaleForm();return}
 if(t.dataset.entSalesTab){salesTab=t.dataset.entSalesTab;renderSales();doc.getElementById('ent-st-'+salesTab)?.focus();return}
 if(t.dataset.entDim){dim=t.dataset.entDim;renderIntel();doc.getElementById('ent-dim-'+dim)?.focus();return}
 if(t.dataset.entScope){scope=t.dataset.entScope;renderIntel();if(window.OkenNav)OkenNav.render();return}
 if(t.dataset.entOpen){openCompanyAt(t.dataset.entOpen,'inteligencia');return}
 if(t.dataset.entGo){const g=t.dataset.entGo;if(g.startsWith('view:'))go(g.slice(5));else if(g.startsWith('open:'))openCompanyAt(g.slice(5),'dashboard');else if(g.startsWith('inteligencia-')){dim=g.slice(13);renderIntel();}}
});
function openCompanyAt(id,route){
 if(id===active().id){if(route==='inteligencia')scope='company';go(route);return}
 const b=doc.createElement('button');b.type='button';b.hidden=true;b.dataset.chora='company-open';b.dataset.id=id;b.dataset.route=route;doc.body.append(b);b.click();b.remove();
}
/* Teclado en pestañas: flechas izquierda/derecha */
doc.addEventListener('keydown',e=>{const tab=e.target.closest?.('.ent-tabs [role=tab]');if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const all=[...tab.parentElement.querySelectorAll('[role=tab]')];let i=all.indexOf(tab);i=e.key==='Home'?0:e.key==='End'?all.length-1:(i+(e.key==='ArrowRight'?1:-1)+all.length)%all.length;all[i].click();});
doc.addEventListener('input',e=>{if(e.target.id==='ent-sales-q'){salesQuery=e.target.value;const pos=e.target.selectionStart;renderSales();const q=doc.getElementById('ent-sales-q');if(q){q.focus();q.setSelectionRange(pos,pos)}}});
/* Cambiar el período vuelve a dibujar la analítica (los datos de otras empresas ya están en memoria). */
doc.addEventListener('change',e=>{if(e.target.id==='period-select'&&view==='inteligencia')setTimeout(renderIntel,0)});
/* Registrar operación: la venta abre el formulario empresarial. */
if(typeof registerChoices!=='undefined'){const i=registerChoices.findIndex(x=>x[3]==='ventas');if(i>=0)registerChoices[i]=['▤','Registrar venta','Factura, cobro y costo FIFO','','ent-new-sale'];}
doc.addEventListener('click',e=>{const t=e.target.closest('[data-action="ent-new-sale"]');if(t){e.preventDefault();e.stopImmediatePropagation();try{closeRegister()}catch(_){}openSaleForm();}},true);
/* Arranque directo en la analítica de una empresa (al abrirla desde el grupo). */
try{if(view==='inteligencia'){scope='company';doc.querySelectorAll('.section').forEach(el=>el.classList.toggle('active',el.id==='view-inteligencia'));}}catch(_){}
window.addEventListener('focus',()=>{if(view==='inteligencia'&&scope==='group')loadGroup(true).then(()=>{if(view==='inteligencia')renderIntel()})});

window.OkenEnterprise=Object.freeze({version:VERSION,totals,receivables,previousRange,monthly,monthKeys,loadGroup,renderIntel,renderSales,renderCompanyHome,openSaleForm,setScope,scope:()=>scope,companyRoutes:COMPANY_ROUTES,dimensions:DIMENSIONS.map(x=>x[0])});
})();
