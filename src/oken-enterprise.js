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
let salesTab='panel',salesQuery='',salesLimit=50,salesFilter='all',salesMethod='all',dueBucket='all';
function salesPanel(r,t){
 const sales=validSales(state),inRange=sales.filter(v=>within(r,v.fecha));
 const payments=sales.flatMap(v=>(v.pagos||[]).filter(p=>within(r,p.fecha)).map(p=>({
  date:p.fecha,method:p.metodo||v.metodoPago||'Sin medio',value:Math.round(n(p.monto)*100)
 })));
 const firstSale=new Map();
 for(const v of sales){
  if(v.clienteId&&v.fecha&&(!firstSale.has(v.clienteId)||v.fecha<firstSale.get(v.clienteId)))firstSale.set(v.clienteId,v.fecha);
 }
 const buyers=new Set(inRange.map(v=>v.clienteId).filter(Boolean));
 const fresh=[...buyers].filter(id=>within(r,firstSale.get(id))).length;
 const returning=buyers.size-fresh,anonymous=inRange.filter(v=>!v.clienteId).length;
 const methods=new Map();
 for(const p of payments)methods.set(p.method,(methods.get(p.method)||0)+p.value);
 const methodRows=[...methods].sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
 const max=Math.max(1,...methodRows.map(([,value])=>Math.abs(value)));
 const products=new Map(),catalog=new Map((state.catalogo||[]).map(p=>[p.id,p]));
 for(const sale of inRange){
  for(const line of sale.detalle||[]){
   const key=line.productoId||line.nombre||'Sin producto',product=catalog.get(line.productoId);
   const row=products.get(key)||{name:product?.nombre||line.nombre||'Sin nombre',category:product?.categoria||line.categoria||'—',units:0,amount:0};
   row.units+=n(line.cantidad);
   row.amount+=Math.round(n(line.neto??n(line.cantidad)*n(line.precio))*100);
   products.set(key,row);
  }
 }
 const top=[...products.values()].filter(p=>p.units||p.amount).sort((a,b)=>b.amount-a.amount||b.units-a.units).slice(0,8);
 const ticket=t.count?signedMoney(Math.round(t.invoiced/t.count)):'—';
 const channels=methodRows.length?`<ul class="ent-sales-methods">${methodRows.map(([label,value])=>`<li><div><span>${esc(label)}</span><strong>${signedMoney(value)}</strong></div><div class="ent-sales-track" aria-hidden="true"><i class="${value<0?'is-negative':''}" style="width:${100*Math.abs(value)/max}%"></i></div></li>`).join('')}</ul>`:empty('Sin cobros registrados en el período.');
 const share=t.invoiced?Math.round(100*t.collected/t.invoiced):null;
 const total=top.reduce((a,p)=>a+p.amount,0)||1,topMax=Math.max(1,...top.map(p=>p.amount));
 const ranking=top.length?`<ol class="ent-sales-rank">${top.map((p,i)=>`<li><span class="ent-rank-n">${i+1}</span><div class="ent-rank-main"><strong>${esc(p.name)}</strong><small>${esc(p.category)} · ${intTxt(p.units)} ${p.units===1?'unidad':'unidades'}</small><div class="ent-sales-track" aria-hidden="true"><i style="width:${Math.max(2,100*p.amount/topMax)}%"></i></div></div><div class="ent-rank-val"><strong>${signedMoney(p.amount)}</strong><small>${Math.round(100*p.amount/total)} %</small></div></li>`).join('')}</ol>`:'';
 const buyersTxt=`${intTxt(fresh)} ${fresh===1?'nuevo':'nuevos'} · ${intTxt(returning)} ${returning===1?'recurrente':'recurrentes'}${anonymous?` · ${intTxt(anonymous)} sin identificar`:''}`;
 return `<div class="ent-sales-dashboard ent-sales-bento">
  <div class="ent-sales-kpis">
   <div class="ent-sales-card ent-sales-kpi is-feature"><span>Facturado</span><strong>${signedMoney(t.invoiced)}</strong><div class="ent-sales-pills"><span>${esc(periodName())}</span></div></div>
   <div class="ent-sales-card ent-sales-kpi"><span>Cobrado</span><strong>${signedMoney(t.collected)}</strong><small>${share===null?'Sin facturación en el período':share+' % de lo facturado'}</small></div>
   <div class="ent-sales-card ent-sales-kpi"><span>Ventas</span><strong>${intTxt(t.count)}</strong><small>Ticket promedio ${ticket}</small></div>
   <div class="ent-sales-card ent-sales-kpi"><span>Clientes</span><strong>${intTxt(buyers.size)}</strong><small>${buyersTxt}</small></div>
  </div>
  <div class="ent-sales-grid">
   ${section('Evolución de ventas',salesTrend(r,inRange,payments),{id:'ent-sales-trend'})}
   ${section('Cobros por medio',channels,{id:'ent-sales-payments'})}
   ${section('Productos más vendidos',ranking||empty('Sin productos vendidos en el período.'),{id:'ent-sales-products',aside:top.length?'<span class="ent-muted">Por importe · top '+top.length+'</span>':''})}
  </div>
 </div>`;
}
function salesTrend(r,sales,payments){
 if(!sales.length&&!payments.length)return empty('Sin movimientos en el período.');
 const byDate=new Map();
 const point=date=>{
  if(!byDate.has(date))byDate.set(date,{invoiced:0,collected:0});
  return byDate.get(date);
 };
 for(const sale of sales)point(sale.fecha).invoiced+=Math.round(n(sale.total)*100);
 for(const payment of payments)point(payment.date).collected+=payment.value;
 const dates=[...byDate.keys()].sort(),historical=r.start==='0000-01-01';
 const parse=date=>new Date(date.slice(0,10)+'T00:00:00Z');
 const start=parse(historical?dates[0]:r.start),end=parse(historical?dates[dates.length-1]:r.end);
 const monthSpan=(end.getUTCFullYear()-start.getUTCFullYear())*12+end.getUTCMonth()-start.getUTCMonth();
 const field=monthSpan>23?4:end-start>31*864e5?7:10;
 const key=d=>d.toISOString().slice(0,field);
 if(field===4)start.setUTCMonth(0,1);
 if(field===7)start.setUTCDate(1);
 const buckets=new Map();
 for(let date=new Date(start);date<=end;){
  buckets.set(key(date),{invoiced:0,collected:0});
  if(field===4)date.setUTCFullYear(date.getUTCFullYear()+1);
  else if(field===7)date.setUTCMonth(date.getUTCMonth()+1);
  else date.setUTCDate(date.getUTCDate()+1);
 }
 for(const [date,amounts] of byDate){
  const bucket=buckets.get(date.slice(0,field));
  if(bucket){bucket.invoiced+=amounts.invoiced;bucket.collected+=amounts.collected;}
 }
 const fmt=new Intl.DateTimeFormat('es-DO',field===10?{day:'numeric',month:'short',timeZone:'UTC'}:{month:'short',year:'2-digit',timeZone:'UTC'});
 const rows=[...buckets].map(([date,amounts])=>({label:field===4?date:fmt.format(parse(field===7?date+'-01':date)),...amounts}));
 const values=rows.flatMap(row=>[row.invoiced,row.collected]);
 const high=Math.max(1,...values),low=Math.min(0,...values);
 const w=720,h=232,l=82,right=32,top=14,bottom=30;
 const x=i=>rows.length===1?(l+w-right)/2:l+i*(w-l-right)/(rows.length-1);
 const y=value=>top+(high-value)*(h-top-bottom)/(high-low);
 const compact=new Intl.NumberFormat('es-DO',{notation:'compact',maximumFractionDigits:1});
 const ticks=Array.from({length:5},(_,i)=>low+(high-low)*i/4);
 const guides=ticks.map(value=>`<line x1="${l}" x2="${w-right}" y1="${y(value)}" y2="${y(value)}"/><text x="${l-8}" y="${y(value)+4}" text-anchor="end">${compact.format(value/100)}</text>`).join('');
 const labels=rows.map((row,i)=>i===0||i===rows.length-1||i%Math.ceil(rows.length/5)===0&&i<rows.length-2?`<text x="${x(i)}" y="${h-7}" text-anchor="middle">${esc(row.label)}</text>`:'').join('');
 const series=[['invoiced','Facturado'],['collected','Cobrado']];
 const lines=series.map(([key,name])=>{
  const path=rows.map((row,i)=>`${i?'L':'M'}${x(i)} ${y(row[key])}`).join(' ');
  return `<g class="sales-series-${key}"><path class="sales-area" d="${path} L${x(rows.length-1)} ${y(0)} L${x(0)} ${y(0)} Z"/><path class="sales-line" d="${path}"/>${rows.map((row,i)=>`<circle cx="${x(i)}" cy="${y(row[key])}" r="${rows.length===1?4:3}"><title>${esc(row.label)} · ${name} · ${signedMoney(row[key])}</title></circle>`).join('')}</g>`;
 }).join('');
 const data=tableOf(['Período','Facturado','Cobrado'],rows.map(row=>[esc(row.label),signedMoney(row.invoiced),signedMoney(row.collected)]),{caption:'Evolución de ventas en RD$',numeric:[1,2]});
 return `<div class="ent-sales-legend"><span class="sales-series-invoiced">Facturado</span><span class="sales-series-collected">Cobrado</span><small>RD$</small></div>
 <svg class="ent-sales-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Facturado y cobrado por período">${guides}${labels}${lines}</svg>
 <details class="ent-sales-data"><summary>Ver datos del gráfico</summary>${data}</details>`;
}
function renderSales(){
 const root=doc.getElementById('view-ventas');if(!root||!state)return;
 const r=dateRange(),t=totals(state,r),pending=receivables(state).sort((a,b)=>b.age-a.age),pendingC=pending.reduce((a,x)=>a+x.due,0);
 const q=normalizeSearch(salesQuery);
 const baseList=state.ventas.filter(v=>within(r,v.fecha)).filter(v=>!q||normalizeSearch([v.id,v.cliente,v.estado,v.metodoPago].join(' ')).includes(q)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha))||String(b.ts||'').localeCompare(String(a.ts||'')));
 const dueOf=v=>v.estado==='Anulada'?0:Math.round(n(v.total)*100)-Math.round(n(v.cobrado??v.total)*100);
 const methodsOf=v=>[...new Set((v.pagos||[]).filter(p=>n(p.monto)>0).map(p=>p.metodo).filter(Boolean))];
 const SF=[['all','Todas',()=>true],['paid','Pagadas',v=>v.estado==='Pagada'],['due','Con saldo',v=>dueOf(v)>0],['del','Entrega pendiente',v=>v.is_agendada&&v.estado!=='Anulada'&&!['Entregada','Cancelada'].includes(v.estado_entrega)],['ret','Con devolución',v=>(v.devoluciones||[]).length>0||v.estado==='Devuelta']];
 const sfFn=(SF.find(x=>x[0]===salesFilter)||SF[0])[2];
 const methodList=[...new Set(baseList.flatMap(methodsOf))].sort();
 if(salesMethod!=='all'&&!methodList.includes(salesMethod))salesMethod='all';
 const list=baseList.filter(sfFn).filter(v=>salesMethod==='all'||methodsOf(v).includes(salesMethod));
 const sumC=list.reduce((a,v)=>a+Math.round(n(v.total)*100),0),collC=list.reduce((a,v)=>a+Math.round(n(v.cobrado??v.total)*100),0);
 const BK=[['all','Todos',0,1e9],['b0','Hasta 30 días',0,30],['b1','31 a 60 días',31,60],['b2','61 a 90 días',61,90],['b3','Más de 90 días',91,1e9]];
 const bk=BK.find(x=>x[0]===dueBucket)||BK[0];
 const pendingView=pending.filter(x=>x.age>=bk[2]&&x.age<=bk[3]);
 const tabs=[['panel','Panel de ventas'],['registro','Registro'],['cobros','Por cobrar']];
 const body=salesTab==='panel'?salesPanel(r,t):salesTab==='cobros'
  ?(pending.length?`<div class="ent-chips" role="group" aria-label="Antigüedad del saldo">${BK.map(([k,l,a,b])=>{const c=pending.filter(x=>x.age>=a&&x.age<=b),amt=c.reduce((t,x)=>t+x.due,0);return `<button type="button" class="ent-chip${dueBucket===k?' is-on':''}" aria-pressed="${dueBucket===k}" data-ent-due="${k}">${l} <span>${k==='all'?intTxt(c.length):money(amt)}</span></button>`}).join('')}<button type="button" class="ent-chip ent-chip-link" data-ent-go="view:cxc">Ver por cliente →</button></div>
   <p class="ent-sumline">${intTxt(pendingView.length)} factura${pendingView.length===1?'':'s'} · saldo <b>${money(pendingView.reduce((a,x)=>a+x.due,0))}</b></p>`+(pendingView.length?tableOf(['Fecha','Documento','Cliente','Antigüedad','Saldo',''],pendingView.map(({s,due,age})=>[dateText(s.fecha),`<strong>${esc(s.id.slice(0,15))}</strong>`,esc(s.cliente||'Consumidor final'),`${intTxt(age)} días${age>30?' <span class="ent-flag">Vencida</span>':''}`,money(due),`<button type="button" class="ent-link" data-action="open-payment" data-id="${esc(s.id)}">Registrar cobro</button>`]),{caption:'Cartera por cobrar',numeric:[4]}):empty('No hay saldos en este tramo.')):empty('No hay facturas con saldo pendiente.'))
  :`<label class="ent-search"><span class="ent-sr">Buscar ventas</span>${ICO('search')}<input type="search" id="ent-sales-q" placeholder="Buscar por cliente, documento o estado" value="${esc(salesQuery)}" autocomplete="off"></label>
   <div class="ent-chips" role="group" aria-label="Filtrar ventas">${SF.map(([k,l,f])=>`<button type="button" class="ent-chip${salesFilter===k?' is-on':''}" aria-pressed="${salesFilter===k}" data-ent-sfilter="${k}">${l} <span>${intTxt(baseList.filter(f).length)}</span></button>`).join('')}${methodList.length>1?`<label class="ent-method"><span class="ent-sr">Medio de pago</span><select id="ent-sales-method" aria-label="Medio de pago"><option value="all">Todos los medios</option>${methodList.map(m=>`<option value="${esc(m)}"${salesMethod===m?' selected':''}>${esc(m)}</option>`).join('')}</select></label>`:''}</div>
   <p class="ent-sumline">${intTxt(list.length)} venta${list.length===1?'':'s'} · facturado <b>${money(sumC)}</b> · cobrado <b>${money(collC)}</b>${sumC>collC?` · por cobrar <b>${money(sumC-collC)}</b>`:''}</p>
   ${list.length?tableOf(['Fecha','Documento','Cliente','Medio','Total','Cobrado','Estado',''],list.slice(0,salesLimit).map(v=>[dateText(v.fecha),`<strong>${esc(v.id.slice(0,15))}</strong>${v.origen==='pos'?' <span class="ent-pos">POS</span>':''}`,esc(v.cliente||'Consumidor final'),esc(methodsOf(v).join(' + ')||v.metodoPago||'—'),mon(v.total),mon(v.cobrado??v.total),`<span class="ent-status" data-s="${esc(v.estado)}">${esc(v.estado)}</span>`,`<span class="ent-acts"><button type="button" class="ent-link" data-action="sale-detail" data-id="${esc(v.id)}">Ver</button>${v.estado!=='Anulada'&&n(v.total)>n(v.cobrado??v.total)?`<button type="button" class="ent-link" data-action="open-payment" data-id="${esc(v.id)}">Cobrar</button>`:''}</span>`]),{caption:'Ventas del período',numeric:[4,5],cls:'ent-table--sales'}):empty(q||salesFilter!=='all'||salesMethod!=='all'?'Ninguna venta coincide con los filtros.':'No hay ventas registradas en este período.')}
   ${list.length>salesLimit?`<div class="ent-more"><span>${intTxt(Math.min(salesLimit,list.length))} de ${intTxt(list.length)} ventas</span><button type="button" class="ent-btn" data-ent="sales-more">Mostrar ${intTxt(Math.min(50,list.length-salesLimit))} más</button></div>`:''}`;
 root.innerHTML=`<div class="ent-page">${pageHead('Ventas y cobros',{actions:btn('Exportar CSV','data-action="export-sales"')+btn(ICO('plus')+'<span>Registrar venta</span>','data-ent="new-sale"',true)})}
  ${salesTab==='panel'?'':`<div class="ent-figures ent-figures-3">${figure('Facturado',t.invoiced)}${figure('Cobrado',t.collected)}${figure('Por cobrar · total',pendingC)}</div>`}
  <div class="ent-tabs" role="tablist" aria-label="Ventas">${tabs.map(([id,l])=>`<button type="button" role="tab" id="ent-st-${id}" aria-selected="${salesTab===id}" tabindex="${salesTab===id?0:-1}" aria-controls="ent-sales-panel" data-ent-sales-tab="${id}">${l}${id==='cobros'&&pending.length?` <span class="ent-count">${pending.length}</span>`:''}</button>`).join('')}</div>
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
const oceans=[['blue','Océano azul'],['red','Océano rojo']];
const quadrants=[['eliminate','Eliminar'],['reduce','Reducir'],['raise','Incrementar'],['create','Crear']];
function strategyOf(c){
 if(c.strategy)return c.strategy;
 if(CHORA_DEMO&&c.id==='base'&&c.name==='SSS Tactical')return {
  ocean:'red',position:'Las gorras tácticas ya compiten por precio y variedad. La oportunidad es diferenciarse con resistencia y personalización para equipos.',
  eliminate:'Modelos que duplican la misma función.',
  reduce:'Variantes con baja demanda.',
  raise:'Resistencia y claridad sobre materiales y ajustes.',
  create:'Pedidos personalizados para equipos y clubes.'
 };
 return {};
}
function companyStrategy(c){
 const s=strategyOf(c);
 const value=text=>text?esc(text):'<span class="ent-muted">Por definir</span>';
 const ocean=oceans.find(([key])=>key===s.ocean)?.[1];
 return section('Estrategia',`<dl class="ent-dl">
  <div><dt>Posición competitiva</dt><dd>${value(ocean)}</dd></div>
  <div><dt>Espacio de mercado y diferenciación</dt><dd>${value(s.position)}</dd></div>
  <div><dt>Propuesta de valor</dt><dd>${value(c.promise)}</dd></div>
 </dl>${CHORA_DEMO&&!c.strategy&&s.ocean?'<p class="ent-muted">Ejemplo de demostración</p>':''}
 <h3 class="ent-matrix-title">Matriz de Océano Azul</h3>
 <dl class="ent-matrix">${quadrants.map(([key,label])=>`<div><dt>${label}</dt><dd>${value(s[key])}</dd></div>`).join('')}</dl>`,
  {aside:btn('Editar estrategia',`data-chora="strategy-edit" data-id="${esc(c.id)}"`)});
}
function renderCompanyHome(){
 const root=doc.getElementById('view-dashboard');if(!root||!state)return;
 const reg=registry(),c=reg.companies.find(x=>x.id===active().id)||active(),r=dateRange(),pr=previousRange(),t=totals(state,r),p=pr?totals(state,pr):null;
 const lin=lineageOf(c,reg),pending=receivables(state).reduce((a,x)=>a+x.due,0);
 const productsActive=(state.catalogo||[]).filter(x=>x.activo!==false);
 let low=0;try{low=invAggregate().filter(x=>x.activo!==false&&x.qty<=n(x.minStock)).length}catch(_){}
 const path=[lin.macro&&['macro',lin.macro,lin.macro.name],lin.niche&&['niche',lin.niche,lin.niche.name],lin.sub&&lin.niche&&['portfolio',lin.niche,lin.sub.name]].filter(Boolean);
 const ops=[['ventas','Ventas y cobros',pending>0?money(pending)+' por cobrar':'Sin saldos pendientes'],['inventario','Inventario',intTxt(productsActive.length)+' productos activos · '+(low?intTxt(low)+' bajo el mínimo':'sin alertas de stock')],['compras','Compras',intTxt((state.compras||[]).length)+' recepciones'],['crm','Clientes',intTxt((state.clientes||[]).length)+' cuentas'],['finanzas','Finanzas',intTxt((state.egresos||[]).filter(x=>within(r,x.fecha)).length)+' gastos en el período']].filter(([id])=>doc.getElementById('view-'+id));
 root.innerHTML=`<div class="ent-page">${pageHead(c.name||'Empresa',{kicker:'Empresa',sub:path.length?path.map(([level,node,name])=>`<button type="button" class="ent-crumb" data-chora="drill" data-level="${level}" data-id="${esc(node.id)}">${esc(name)}</button>`).join('<span aria-hidden="true"> / </span>'):'<button type="button" class="ent-crumb" data-view="empresas">Sin clasificar en el mercado</button>',actions:`<span class="ent-stage">${esc(c.stage||'Sin etapa')}</span>`+btn(ICO('trend')+'<span>Informes</span>','data-view="inteligencia"')})}
  <div class="ent-figures ent-figures-3" aria-label="Resultado del período · ${esc(periodName())}">${figure('Ingresos',t.collected,{prev:p?.collected})}${figure('Egresos',t.spent,{prev:p?.spent,goodUp:false})}${figure('Neto',t.net,{prev:p?.net,neg:true})}</div>
  <div class="ent-split">
   ${companyStrategy(c)}
   ${section('Operación',`<div class="ent-rows">${ops.map(([id,l,d])=>`<button type="button" class="ent-row" data-view="${id}"><span>${esc(l)}</span><small>${esc(d)}</small>${ICO('right')}</button>`).join('')}</div>`)}
  </div></div>`;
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
 const t=e.target.closest('[data-ent],[data-ent-sales-tab],[data-ent-scope],[data-ent-open],[data-ent-go],[data-ent-sfilter],[data-ent-due]');if(!t)return;
 if(t.dataset.entSfilter){salesFilter=t.dataset.entSfilter;salesLimit=50;renderSales();return}
 if(t.dataset.entDue){dueBucket=t.dataset.entDue;renderSales();return}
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
doc.addEventListener('change',e=>{if(e.target.id==='period-select'&&view==='inteligencia')setTimeout(renderIntel,0);if(e.target.id==='ent-sales-method'){salesMethod=e.target.value;salesLimit=50;renderSales()}});
/* Registrar operación: la venta abre el formulario empresarial. */
if(typeof registerChoices!=='undefined'){const i=registerChoices.findIndex(x=>x[3]==='ventas');if(i>=0)registerChoices[i]=['▤','Registrar venta','Factura, cobro y costo FIFO','','ent-new-sale'];}
doc.addEventListener('click',e=>{const t=e.target.closest('[data-action="ent-new-sale"]');if(t){e.preventDefault();e.stopImmediatePropagation();try{closeRegister()}catch(_){}openSaleForm();}},true);
/* Arranque directo en la analítica de una empresa (al abrirla desde el grupo). */
try{if(view==='inteligencia'){scope='company';doc.querySelectorAll('.section').forEach(el=>el.classList.toggle('active',el.id==='view-inteligencia'));}}catch(_){}
window.addEventListener('focus',()=>{if(view==='inteligencia'&&scope==='group')loadGroup(true).then(()=>{if(view==='inteligencia')renderIntel()})});

window.OkenEnterprise=Object.freeze({version:VERSION,totals,receivables,previousRange,monthly,monthKeys,loadGroup,renderIntel,renderSales,renderCompanyHome,openSaleForm,strategyOf,oceans,quadrants,setScope,scope:()=>scope,companyRoutes:COMPANY_ROUTES,groupRows});
})();
