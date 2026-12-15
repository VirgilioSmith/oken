/* Öken 21 · Bancos (escritorio)
   Distribución fija: cuatro indicadores arriba (Ingresos, Egresos, Resultado neto, Fondo);
   «Mis bancos» a la izquierda; Tarjetas, Cuentas, Préstamos y Certificados en el centro con
   «Evolución financiera» debajo; «Beneficios y retorno» y «Consumo por tipo» a la derecha.
   Datos: state.bancos (bancos y productos), state.bancoTransferencias (traspasos internos) y el
   campo opcional cuentaId de cobros (ventas[].pagos[]), gastos (egresos[]) y movimientos de capital
   (finanzasCorp[]). Criterio, el mismo de la Visión global: ingresos = cobros, egresos = gastos,
   resultado neto = ingresos − egresos. Los traspasos internos y los movimientos de capital no son
   ingresos ni egresos: solo mueven saldos, así no se cuenta dos veces el mismo dinero. */
(function(){
'use strict';
const VERSION='21.0.0';
const doc=document;
const esc=v=>safe(v);
const C=v=>Math.round((Number(v)||0)*100);
const money=c=>(c<0?'−':'')+mon(Math.abs(c)/100);
const intTxt=v=>new Intl.NumberFormat('es-DO').format(v);
const pctTxt=v=>new Intl.NumberFormat('es-DO',{maximumFractionDigits:2}).format(v)+' %';
const pad=x=>String(x).padStart(2,'0');
const isoOf=t=>t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate());
const within=(r,d)=>!!d&&String(d).slice(0,10)>=r.start&&String(d).slice(0,10)<=r.end;
const ICO=k=>window.OkenNav?.icon?OkenNav.icon(k,16):'';
const MONTHS=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const monthLabel=k=>{const [y,m]=k.split('-');return MONTHS[Number(m)-1]+' '+y.slice(2)};
const dateTxt=d=>{try{return dateText(d)}catch(_){return d||'—'}};

const TYPES={tarjeta:{label:'Tarjetas',one:'Tarjeta'},cuenta:{label:'Cuentas',one:'Cuenta'},prestamo:{label:'Préstamos',one:'Préstamo'},certificado:{label:'Certificados',one:'Certificado'}};
const ORDER=['tarjeta','cuenta','prestamo','certificado'];
const INFLOW=new Set(['aporte','prestamo','ingreso_financiero','otro_ingreso']);
const RANGES=[['3m','3 meses'],['6m','6 meses'],['12m','12 meses'],['ytd','Año actual'],['all','Histórico']];

let bankSel='all',rangeSel='6m',drawer=null;

/* ───────── Datos ───────── */
const hasState=()=>typeof state!=='undefined'&&state;
const banks=()=>hasState()&&Array.isArray(state.bancos)?state.bancos:[];
const transfers=()=>hasState()&&Array.isArray(state.bancoTransferencias)?state.bancoTransferencias:[];
const allProducts=()=>banks().flatMap(b=>(b.productos||[]).map(p=>({...p,bancoId:b.id,banco:b.nombre})));
const productById=id=>allProducts().find(p=>p.id===id)||null;
const scopeProducts=()=>bankSel==='all'?allProducts():allProducts().filter(p=>p.bancoId===bankSel);
const validSales=()=>(hasState()&&state.ventas||[]).filter(s=>s.estado!=='Anulada');
const domestic=m=>!m.moneda||m.moneda==='DOP';
/** Todos los movimientos con su cuenta, normalizados a céntimos. Fuente única de la vista. */
function ledger(){
 const out=[];
 for(const s of validSales())for(const p of s.pagos||[])out.push({src:'cobro',id:p.id,ref:s.id,fecha:String(p.fecha).slice(0,10),cuenta:p.cuentaId||'',c:C(p.monto),concepto:'Cobro · '+(s.cliente||s.id),metodo:p.metodo||''});
 for(const e of (hasState()&&state.egresos)||[])out.push({src:'gasto',id:e.id,fecha:String(e.fecha).slice(0,10),cuenta:e.cuentaId||'',c:C(e.monto),concepto:e.concepto||'Gasto',categoria:e.categoria_gasto||'Sin categoría'});
 for(const m of (hasState()&&state.finanzasCorp)||[])if(domestic(m))out.push({src:'capital',id:m.id,tipo:m.tipo,prestamoId:m.prestamoId||'',fecha:String(m.fecha).slice(0,10),cuenta:m.cuentaId||'',c:C(m.monto),concepto:m.concepto||m.tipo,inflow:INFLOW.has(m.tipo)});
 return out;
}
/** Efecto de un movimiento sobre el saldo de un producto (en céntimos; deuda en positivo para tarjetas). */
function effect(p,x){
 if(p.tipo==='tarjeta'){
  if(x.src==='gasto'&&x.cuenta===p.id)return x.c;
  if(x.src==='cobro'&&x.cuenta===p.id)return -x.c;
  if(x.src==='traspaso'){if(x.destino===p.id)return -x.c;if(x.origen===p.id)return x.c}
  return 0;
 }
 if(p.tipo==='prestamo'){
  if(x.src==='capital'&&x.tipo==='amortizacion'&&p.prestamoRef&&x.prestamoId===p.prestamoRef)return -x.c;
  if(x.src==='traspaso'&&x.destino===p.id)return -x.c;
  return 0;
 }
 if(x.src==='traspaso'){if(x.destino===p.id)return x.c;if(x.origen===p.id)return -x.c;return 0}
 if(x.cuenta!==p.id)return 0;
 if(x.src==='cobro')return x.c;if(x.src==='gasto')return -x.c;
 if(x.src==='capital')return x.inflow?x.c:-x.c;
 return 0;
}
const transferRows=()=>transfers().map(t=>({src:'traspaso',id:t.id,fecha:String(t.fecha).slice(0,10),origen:t.origenId||'',destino:t.destinoId||'',c:C(t.monto),concepto:t.concepto||'Traspaso interno'}));
function opening(p){
 if(p.tipo==='prestamo'&&p.prestamoRef){const l=(hasState()&&state.finanzasCorp||[]).find(m=>m.id===p.prestamoRef);if(l)return{c:C(l.monto),from:String(l.fecha).slice(0,10)}}
 return{c:C(p.saldoInicial),from:p.fechaInicial||'0000-00-00'};
}
/** Saldo (o deuda) de un producto al cierre de asOf. */
function balance(p,asOf,rows){
 const o=opening(p);let c=o.c;
 for(const x of rows)if(x.fecha>=o.from&&x.fecha<=asOf)c+=effect(p,x);
 return c;
}
function rangeOf(k,rows){
 const end=today();const [y,m]=end.split('-').map(Number);
 if(k==='ytd')return{start:y+'-01-01',end};
 if(k==='all'){const ids=new Set(scopeProducts().map(p=>p.id));let first=end;
  for(const x of rows){if((ids.has(x.cuenta)||ids.has(x.origen)||ids.has(x.destino))&&x.fecha&&x.fecha<first)first=x.fecha}
  for(const p of scopeProducts()){const f=opening(p).from;if(f&&f!=='0000-00-00'&&f<first)first=f}
  return{start:first.slice(0,7)+'-01',end};}
 const n={'3m':3,'6m':6,'12m':12}[k]||6;return{start:isoOf(new Date(y,m-n,1)),end};
}
function monthKeysOf(r){const out=[];let [y,m]=r.start.split('-').map(Number);const [ey,em]=r.end.split('-').map(Number);while(y<ey||(y===ey&&m<=em)){out.push(y+'-'+pad(m));m++;if(m>12){m=1;y++}}return out}

/** Cifras de la vista para el banco y el período elegidos. */
function compute(){
 const base=ledger(),tr=transferRows(),rows=base.concat(tr);
 const r=rangeOf(rangeSel,rows),prods=scopeProducts(),ids=new Set(prods.map(p=>p.id));
 const opIn=base.filter(x=>x.src==='cobro'&&ids.has(x.cuenta)&&within(r,x.fecha));
 const opOut=base.filter(x=>x.src==='gasto'&&ids.has(x.cuenta)&&within(r,x.fecha));
 const ingresos=opIn.reduce((a,x)=>a+x.c,0),egresos=opOut.reduce((a,x)=>a+x.c,0);
 const fund=prods.filter(p=>p.tipo==='cuenta'||p.tipo==='certificado').reduce((a,p)=>a+balance(p,r.end,rows),0);
 const internal=tr.filter(x=>within(r,x.fecha)&&(ids.has(x.origen)||ids.has(x.destino)));
 const keys=monthKeysOf(r);const map=new Map(keys.map(k=>[k,{key:k,ingresos:0,egresos:0}]));
 for(const x of opIn){const b=map.get(x.fecha.slice(0,7));if(b)b.ingresos+=x.c}
 for(const x of opOut){const b=map.get(x.fecha.slice(0,7));if(b)b.egresos+=x.c}
 const series=keys.map(k=>{const b=map.get(k);return{...b,neto:b.ingresos-b.egresos}});
 const cats=new Map();for(const x of opOut)cats.set(x.categoria,(cats.get(x.categoria)||0)+x.c);
 const consumo=[...cats].map(([k,c])=>({k,c})).sort((a,b)=>b.c-a.c);
 /* Beneficios y retorno */
 const capIn=base.filter(x=>x.src==='capital'&&ids.has(x.cuenta)&&within(r,x.fecha));
 const interestEarned=capIn.filter(x=>x.tipo==='ingreso_financiero').reduce((a,x)=>a+x.c,0);
 const interestPaid=capIn.filter(x=>x.tipo==='interes').reduce((a,x)=>a+x.c,0);
 let cashback=0;for(const p of prods.filter(p=>p.tipo==='tarjeta'&&Number(p.beneficio)>0)){const charged=opOut.filter(x=>x.cuenta===p.id).reduce((a,x)=>a+x.c,0);cashback+=Math.round(charged*Number(p.beneficio)/100)}
 let yieldEst=0;const day=d=>new Date(d+'T00:00:00').getTime();
 for(const p of prods.filter(p=>p.tipo==='certificado'&&Number(p.tasa)>0)){
  const from=[r.start,opening(p).from].sort().pop(),to=[r.end,p.vencimiento||r.end].sort()[0];if(to<from)continue;
  /* saldo × días, tramo a tramo, para que los aportes y retiros cuenten desde su fecha */
  const dd=(a,b)=>Math.max(0,Math.round((day(b)-day(a))/864e5));let cur=balance(p,from,rows),t0=from,acc=0;
  for(const x of rows.filter(x=>x.fecha>from&&x.fecha<=to).sort((a,b)=>a.fecha.localeCompare(b.fecha))){const ef=effect(p,x);if(!ef)continue;acc+=cur*dd(t0,x.fecha);cur+=ef;t0=x.fecha}
  acc+=cur*dd(t0,to);yieldEst+=Math.round(acc*Number(p.tasa)/100/365);
 }
 const unassigned={cobros:base.filter(x=>x.src==='cobro'&&!x.cuenta&&within(r,x.fecha)),gastos:base.filter(x=>x.src==='gasto'&&!x.cuenta&&within(r,x.fecha))};
 return{r,rows,prods,ids,ingresos,egresos,neto:ingresos-egresos,fund,internal,series,consumo,benefits:{interestEarned,interestPaid,cashback,yieldEst},unassigned,opIn,opOut};
}

/* ───────── Vista ───────── */
const btn=(label,attrs,cls='')=>`<button type="button" class="gx-btn ${cls}" ${attrs}>${label}</button>`;
function kpis(M){
 const scopeName=bankSel==='all'?'Todos los bancos':(banks().find(b=>b.id===bankSel)?.nombre||'');
 const tile=(k,c,foot,tone='')=>`<div class="bk-kpi ${tone}"><dt>${k}</dt><dd>${money(c)}</dd><dd class="bk-kfoot">${foot}</dd></div>`;
 return `<dl class="bk-kpis" aria-label="Indicadores · ${esc(scopeName)} · ${esc(RANGES.find(x=>x[0]===rangeSel)[1])}">
  ${tile('Ingresos',M.ingresos,intTxt(M.opIn.length)+' cobros')}
  ${tile('Egresos',M.egresos,intTxt(M.opOut.length)+' gastos')}
  ${tile('Resultado neto',M.neto,'Ingresos − egresos',M.neto<0?'is-negative':'')}
  ${tile('Fondo',M.fund,'Saldo de cuentas y certificados')}
 </dl>`;
}
function bankList(M){
 const rows=M.rows;const fundOf=b=>(b.productos||[]).filter(p=>p.tipo==='cuenta'||p.tipo==='certificado').reduce((a,p)=>a+balance(p,M.r.end,rows),0);
 const total=allProducts().filter(p=>p.tipo==='cuenta'||p.tipo==='certificado').reduce((a,p)=>a+balance(p,M.r.end,rows),0);
 const item=(id,name,sub,val)=>`<li><button type="button" class="bk-bank" data-bk-bank="${esc(id)}" aria-pressed="${bankSel===id}"><span class="bk-bank-name">${esc(name)}</span><span class="bk-bank-val">${money(val)}</span><span class="bk-bank-sub">${esc(sub)} · fondo</span></button></li>`;
 const ua=M.unassigned.cobros.length+M.unassigned.gastos.length;
 return `<section class="bk-col bk-banks" aria-labelledby="bk-banks-h"><div class="gx-sh"><h2 id="bk-banks-h">Mis bancos</h2>${btn(ICO('plus')+'<span>Banco</span>','data-bk="bank-new" aria-label="Añadir banco"')}</div>
  <ul class="bk-bank-list">${item('all','Todos los bancos',intTxt(banks().length)+' bancos',total)}${banks().map(b=>item(b.id,b.nombre,intTxt((b.productos||[]).length)+' productos',fundOf(b))).join('')}</ul>
  ${bankSel!=='all'?`<button type="button" class="bk-linkbtn" data-bk="bank-edit" data-id="${esc(bankSel)}">Editar banco</button>`:''}
  <div class="bk-note"><strong>Sin cuenta asignada</strong><span>${intTxt(M.unassigned.cobros.length)} cobros y ${intTxt(M.unassigned.gastos.length)} gastos del período (efectivo u otros medios). No entran en Bancos.</span>${ua?`<button type="button" class="bk-linkbtn" data-bk="unassigned">Revisar y asignar</button>`:''}</div>
 </section>`;
}
function productRows(M){
 const rows=M.rows,r=M.r,showBank=bankSel==='all';
 const flow=(p,src)=>M.rows.filter(x=>x.src===src&&x.cuenta===p.id&&within(r,x.fecha)).reduce((a,x)=>a+x.c,0);
 const line=(p,cells)=>`<li class="bk-row"><button type="button" class="bk-row-main" data-bk="open" data-id="${esc(p.id)}" title="Ver movimientos"><span class="bk-pname">${esc(p.nombre)}</span><span class="bk-psub">${esc([showBank?p.banco:'',p.numero?'•••• '+String(p.numero).slice(-4):''].filter(Boolean).join(' · '))}</span></button>${cells.map(([k,v,cls])=>`<span class="bk-cell ${cls||''}"><small>${k}</small><b>${v}</b></span>`).join('')}</li>`;
 const groups=ORDER.map(t=>{
  const list=M.prods.filter(p=>p.tipo===t);
  const body=list.length?list.map(p=>{
   const bal=balance(p,r.end,rows);
   if(t==='tarjeta'){const lim=C(p.limite);return line(p,[['Deuda',money(bal),bal>0?'is-due':''],['Disponible',lim?money(lim-bal):'—'],['Consumo del período',money(flow(p,'gasto'))]])}
   if(t==='cuenta')return line(p,[['Saldo',money(bal),bal<0?'is-negative':''],['Cobros del período',money(flow(p,'cobro'))],['Gastos del período',money(flow(p,'gasto'))]]);
   if(t==='prestamo'){const o=opening(p).c;return line(p,[['Pendiente',money(bal)],['Pagado',money(o-bal)],['Tasa',p.tasa?pctTxt(Number(p.tasa)):'—']])}
   return line(p,[['Monto',money(bal)],['Tasa',p.tasa?pctTxt(Number(p.tasa)):'—'],['Vence',p.vencimiento?esc(dateTxt(p.vencimiento)):'—']]);
  }).join(''):`<li class="bk-row is-empty"><span>Sin ${TYPES[t].label.toLowerCase()} registradas${bankSel==='all'?'':' en este banco'}.</span></li>`;
  return `<div class="bk-group" role="group" aria-labelledby="bk-g-${t}"><h3 id="bk-g-${t}">${TYPES[t].label}<span>${intTxt(list.length)}</span></h3><ul class="bk-rows">${body}</ul></div>`;
 }).join('');
 return `<section class="bk-products" aria-labelledby="bk-prod-h"><div class="gx-sh"><h2 id="bk-prod-h">Productos</h2><div class="gx-tools">${btn(ICO('swap')+'<span>Traspaso interno</span>','data-bk="transfer-new"')}${btn(ICO('plus')+'<span>Producto</span>','data-bk="product-new"','is-primary')}</div></div>${groups}</section>`;
}
function rangeFilter(){
 return `<div class="bk-range" role="radiogroup" aria-label="Período">${RANGES.map(([k,l])=>`<button type="button" role="radio" aria-checked="${rangeSel===k}" data-bk-range="${k}">${l}</button>`).join('')}</div>`;
}
const SERIES=[['ingresos','Ingresos','s1'],['egresos','Egresos','s2'],['neto','Resultado neto','s3']];
function chartBlock(M){
 const totalsTxt={ingresos:money(M.ingresos),egresos:money(M.egresos),neto:money(M.neto)};
 const legend=`<ul class="bk-legend">${SERIES.map(([k,l,s])=>`<li><i class="bk-sw ${s}" aria-hidden="true"></i>${l}<b>${totalsTxt[k]}</b></li>`).join('')}</ul>`;
 const table=`<table class="sr-only"><caption>Evolución financiera mensual</caption><thead><tr><th scope="col">Mes</th>${SERIES.map(([,l])=>`<th scope="col">${l}</th>`).join('')}</tr></thead><tbody>${M.series.map(x=>`<tr><th scope="row">${monthLabel(x.key)}</th>${SERIES.map(([k])=>`<td>${money(x[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
 return `<section class="bk-evo" aria-labelledby="bk-evo-h"><div class="gx-sh"><h2 id="bk-evo-h">Evolución financiera</h2>${legend}</div><div class="bk-chart" id="bk-chart" data-n="${M.series.length}"></div>${table}<p class="bk-cap">Cobros y gastos asignados a ${bankSel==='all'?'cuentas y tarjetas de todos los bancos':'cuentas y tarjetas de este banco'}. Excluye ${intTxt(M.internal.length)} traspasos internos y los movimientos de capital.</p></section>`;
}
function sidePanels(M){
 const b=M.benefits,net=b.interestEarned+b.cashback+b.yieldEst-b.interestPaid;
 const row=(k,c,kind,sign='')=>`<li><span>${k}<small>${kind}</small></span><b>${sign}${money(c)}</b></li>`;
 const max=M.consumo[0]?.c||0,tot=M.consumo.reduce((a,x)=>a+x.c,0);
 const cons=M.consumo.length?`<ul class="bk-bars">${M.consumo.slice(0,8).map(x=>`<li><span class="bk-bar-k">${esc(x.k)}</span><span class="bk-bar-v">${money(x.c)}<small>${tot?Math.round(100*x.c/tot):0} %</small></span><span class="bk-bar-t" aria-hidden="true"><i style="width:${max?Math.max(2,100*x.c/max):0}%"></i></span></li>`).join('')}</ul>${M.consumo.length>8?`<p class="bk-cap">Y ${intTxt(M.consumo.length-8)} categorías más.</p>`:''}`:'<p class="bk-cap">Sin gastos asignados en el período.</p>';
 return `<aside class="bk-col bk-side" aria-label="Beneficios y consumo">
  <section aria-labelledby="bk-ben-h"><h2 id="bk-ben-h">Beneficios y retorno</h2><ul class="bk-ben">
   ${row('Intereses cobrados',b.interestEarned,'Registrado')}
   ${row('Reembolsos de tarjetas',b.cashback,'Estimado · % de beneficio × consumo')}
   ${row('Rendimiento de certificados',b.yieldEst,'Estimado · tasa anual × días')}
   ${row('Intereses pagados',b.interestPaid,'Registrado','−')}
  </ul><div class="bk-ben-total"><span>Retorno neto</span><b class="${net<0?'is-negative':''}">${money(net)}</b></div></section>
  <section aria-labelledby="bk-con-h"><h2 id="bk-con-h">Consumo por tipo</h2>${cons}</section>
 </aside>`;
}
function renderBanks(){
 const root=doc.getElementById('view-bancos');if(!root||!hasState())return;
 if(bankSel!=='all'&&!banks().some(b=>b.id===bankSel))bankSel='all';
 const M=compute();
 const company=(()=>{try{return choraActive?.name||''}catch(_){return''}})();
 root.innerHTML=`<div class="ent-page bk-page"><header class="ent-head bk-head"><div><h1>Bancos</h1><p>${company?esc(company)+' · ':''}Saldos, tarjetas, préstamos y certificados. El período filtra ingresos, egresos y consumo.</p></div><div class="ent-actions">${rangeFilter()}</div></header>
  ${kpis(M)}
  <div class="bk-grid">${bankList(M)}<div class="bk-center">${productRows(M)}${chartBlock(M)}</div>${sidePanels(M)}</div>
 </div>`;
 drawChart(M);
 if(drawer)openDrawer(drawer.kind,drawer.id,true);
}

/* ───────── Gráfico (SVG en línea, sin marco) ───────── */
let lastM=null;
function niceStep(span){const raw=span/4,p=Math.pow(10,Math.floor(Math.log10(raw||1))),f=raw/p;return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p}
function shortMoney(c){const v=c/100,a=Math.abs(v),s=v<0?'−':'';if(a>=1e6)return s+'RD$'+(a/1e6).toFixed(a>=1e7?0:1).replace('.',',')+' M';if(a>=1e3)return s+'RD$'+Math.round(a/1e3)+' k';return s+'RD$'+Math.round(a)}
function drawChart(M){
 lastM=M;const box=doc.getElementById('bk-chart');if(!box)return;
 const W=Math.max(320,Math.floor(box.clientWidth||640)),H=260,pl=72,pr=16,pt=12,pb=28;
 const S=M.series;if(!S.length){box.innerHTML='<p class="bk-cap">Sin datos en el período.</p>';return}
 let lo=Math.min(0,...S.map(x=>Math.min(x.ingresos,x.egresos,x.neto))),hi=Math.max(1,...S.map(x=>Math.max(x.ingresos,x.egresos,x.neto)));
 const step=niceStep(hi-lo);lo=Math.floor(lo/step)*step;hi=Math.ceil(hi/step)*step;
 const iw=W-pl-pr,ih=H-pt-pb,X=i=>pl+(S.length===1?iw/2:i*iw/(S.length-1)),Y=v=>pt+ih-(v-lo)/(hi-lo)*ih;
 let grid='';for(let v=lo;v<=hi+1;v+=step){grid+=`<line class="bk-gl${v===0?' is-zero':''}" x1="${pl}" x2="${W-pr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="bk-ax" x="${pl-8}" y="${(Y(v)+4).toFixed(1)}" text-anchor="end">${shortMoney(v)}</text>`}
 const every=Math.max(1,Math.ceil(S.length/12));
 const xl=S.map((x,i)=>i%every===0||i===S.length-1?`<text class="bk-ax" x="${X(i).toFixed(1)}" y="${H-8}" text-anchor="middle">${monthLabel(x.key)}</text>`:'').join('');
 const path=k=>S.map((x,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(x[k]).toFixed(1)).join(' ');
 const lines=SERIES.map(([k,,s])=>`<path class="bk-line ${s}" d="${path(k)}"/>`).join('');
 const ends=SERIES.map(([k,,s])=>`<circle class="bk-dot ${s}" cx="${X(S.length-1).toFixed(1)}" cy="${Y(S[S.length-1][k]).toFixed(1)}" r="4"/>`).join('');
 box.innerHTML=`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Ingresos, egresos y resultado neto por mes, ${S.length} meses">${grid}${xl}${lines}${ends}<line class="bk-cross" x1="0" x2="0" y1="${pt}" y2="${pt+ih}" visibility="hidden"/><g class="bk-hov"></g><rect class="bk-hit" x="${pl}" y="${pt}" width="${iw}" height="${ih}" fill="#000" fill-opacity="0" pointer-events="all"/></svg><div class="bk-tip" role="status" hidden></div>`;
 const svg=box.querySelector('svg'),cross=svg.querySelector('.bk-cross'),hov=svg.querySelector('.bk-hov'),tip=box.querySelector('.bk-tip');
 const show=i=>{const x=S[i],cx=X(i);cross.setAttribute('x1',cx);cross.setAttribute('x2',cx);cross.setAttribute('visibility','visible');
  hov.innerHTML=SERIES.map(([k,,s])=>`<circle class="bk-dot ${s}" cx="${cx}" cy="${Y(x[k])}" r="5"/>`).join('');
  tip.innerHTML=`<b>${monthLabel(x.key)}</b>${SERIES.map(([k,l,s])=>`<span><i class="bk-sw ${s}"></i>${l}<em>${money(x[k])}</em></span>`).join('')}`;tip.hidden=false;
  const left=Math.min(W-200,Math.max(0,cx+12>W-210?cx-212:cx+12));tip.style.left=left+'px';};
 const hide=()=>{cross.setAttribute('visibility','hidden');hov.innerHTML='';tip.hidden=true};
 const hit=svg.querySelector('.bk-hit');
 hit.addEventListener('pointermove',e=>{const rc=svg.getBoundingClientRect(),px=e.clientX-rc.left;const i=S.length===1?0:Math.round((px-pl)/iw*(S.length-1));show(Math.max(0,Math.min(S.length-1,i)))});
 hit.addEventListener('pointerleave',hide);
}
let resizeT=0;window.addEventListener('resize',()=>{clearTimeout(resizeT);resizeT=setTimeout(()=>{if(typeof view!=='undefined'&&view==='bancos'&&lastM)drawChart(lastM)},120)});

/* ───────── Panel lateral de detalle ───────── */
function closeDrawer(){drawer=null;doc.getElementById('bk-drawer')?.remove()}
function openDrawer(kind,id,silent){
 const M=lastM||compute();drawer={kind,id};let title='',body='';
 const kindTxt={cobro:'Cobro',gasto:'Gasto',capital:'Capital',traspaso:'Traspaso'};
 if(kind==='product'){
  const p=productById(id);if(!p){closeDrawer();return}
  const movs=M.rows.filter(x=>within(M.r,x.fecha)&&effect(p,x)!==0).sort((a,b)=>b.fecha.localeCompare(a.fecha));
  const debt=p.tipo==='tarjeta'||p.tipo==='prestamo';const fmt=x=>{const e=debt?-effect(p,x):effect(p,x);return(e>0?'+':'−')+mon(Math.abs(e)/100)};
  title=p.nombre;
  body=`<p class="bk-cap">${esc(TYPES[p.tipo].one)} · ${esc(p.banco)}${p.numero?' · •••• '+esc(String(p.numero).slice(-4)):''}</p>
   <dl class="bk-dl"><div><dt>${p.tipo==='tarjeta'?'Deuda':p.tipo==='prestamo'?'Pendiente':'Saldo'} al ${esc(dateTxt(M.r.end))}</dt><dd>${money(balance(p,M.r.end,M.rows))}</dd></div><div><dt>Saldo inicial</dt><dd>${money(opening(p).c)} · ${esc(dateTxt(opening(p).from))}</dd></div>${p.limite?`<div><dt>Límite</dt><dd>${money(C(p.limite))}</dd></div>`:''}${p.tasa?`<div><dt>Tasa anual</dt><dd>${pctTxt(Number(p.tasa))}</dd></div>`:''}${p.beneficio?`<div><dt>Beneficio</dt><dd>${pctTxt(Number(p.beneficio))} del consumo</dd></div>`:''}</dl>
   <div class="gx-acts">${btn('Editar producto',`data-bk="product-edit" data-id="${esc(p.id)}"`)}</div>
   <h3>Movimientos del período · ${intTxt(movs.length)}</h3>
   ${movs.length?`<div class="bk-dtable"><table class="gx-table"><thead><tr><th scope="col">Fecha</th><th scope="col">Concepto</th><th scope="col">Tipo</th><th scope="col" class="num">${p.tipo==='tarjeta'?'Cargo / abono':p.tipo==='prestamo'?'Pago':'Entrada / salida'}</th></tr></thead><tbody>${movs.slice(0,200).map(x=>`<tr><td class="bk-nw">${esc(dateTxt(x.fecha))}</td><td>${esc(x.concepto)}</td><td>${kindTxt[x.src]}</td><td class="num">${fmt(x)}</td></tr>`).join('')}</tbody></table></div>${movs.length>200?`<p class="bk-cap">Se muestran los 200 más recientes.</p>`:''}`:'<p class="bk-cap">Sin movimientos en el período.</p>'}`;
 }else if(kind==='unassigned'){
  const accs=allProducts().filter(p=>p.tipo==='cuenta'||p.tipo==='tarjeta');
  const list=[...M.unassigned.cobros,...M.unassigned.gastos].sort((a,b)=>b.fecha.localeCompare(a.fecha));
  const opts=src=>accs.filter(p=>src==='gasto'||p.tipo==='cuenta').map(p=>`<option value="${esc(p.id)}">${esc(p.banco+' · '+p.nombre)}</option>`).join('');
  title='Movimientos sin cuenta';
  body=`<p class="bk-cap">Cobros y gastos del período sin cuenta bancaria. Asignar una cuenta no cambia importes ni fechas: solo indica por dónde pasó el dinero.</p>
   ${list.length?`<div class="bk-dtable"><table class="gx-table"><thead><tr><th scope="col">Fecha</th><th scope="col">Concepto</th><th scope="col" class="num">Importe</th><th scope="col">Cuenta</th></tr></thead><tbody>${list.slice(0,150).map(x=>`<tr><td class="bk-nw">${esc(dateTxt(x.fecha))}</td><td>${esc(x.concepto)}${x.metodo?`<span class="gx-sub">${esc(x.metodo)}</span>`:''}</td><td class="num">${x.src==='gasto'?'−':'+'}${mon(x.c/100)}</td><td><select class="input bk-assign" data-bk-assign="${x.src}" data-id="${esc(x.id)}" aria-label="Cuenta para ${esc(x.concepto)}"><option value="">Sin cuenta</option>${opts(x.src)}</select></td></tr>`).join('')}</tbody></table></div>`:'<p class="bk-cap">No hay movimientos pendientes de asignar.</p>'}`;
 }
 let el=doc.getElementById('bk-drawer');
 if(!el){el=doc.createElement('aside');el.id='bk-drawer';el.className='bk-drawer';el.setAttribute('role','complementary');doc.body.append(el)}
 el.setAttribute('aria-label',title);
 el.innerHTML=`<header><h2>${esc(title)}</h2><button type="button" class="bk-x" data-bk="drawer-close" aria-label="Cerrar panel">×</button></header><div class="bk-dbody">${body}</div>`;
 if(!silent)el.querySelector('.bk-x')?.focus();
}

/* ───────── Formularios ───────── */
const field=(label,html)=>`<label><span class="field">${label}</span>${html}</label>`;
function formBank(id){
 const b=banks().find(x=>x.id===id);window.bkEditing=id||null;
 modal(b?'Editar banco':'Añadir banco',`<div class="formgrid">${input('Nombre del banco','bk-name','text',b?.nombre||'',{required:true})}${input('Notas','bk-notes','text',b?.notas||'')}</div>${footButtons(b?'Guardar banco':'Añadir banco')}`,'bk-bank');
}
function formProduct(id){
 const p=productById(id);window.bkEditing=id||null;
 if(!banks().length){toast('Añade primero un banco',true);formBank();return}
 const loans=(state.finanzasCorp||[]).filter(m=>m.tipo==='prestamo').map(l=>({value:l.id,label:(l.concepto||'Préstamo')+' · '+mon(Number(l.monto))}));
 modal(p?'Editar producto':'Añadir producto',`<div class="formgrid">
  ${select('Banco','bk-p-bank',banks().map(b=>({value:b.id,label:b.nombre})),p?.bancoId||(bankSel!=='all'?bankSel:banks()[0].id),'')}
  ${select('Tipo','bk-p-type',ORDER.map(t=>({value:t,label:TYPES[t].one})),p?.tipo||'cuenta','',p?'disabled':'')}
  ${input('Nombre','bk-p-name','text',p?.nombre||'',{required:true,placeholder:'Cuenta corriente, Visa empresarial…'})}
  ${input('Últimos dígitos','bk-p-number','text',p?.numero||'',{extra:'maxlength="4" inputmode="numeric" pattern="[0-9]{0,4}"'})}
  ${input('Saldo inicial RD$ (deuda en tarjetas y préstamos)','bk-p-opening','number',p?.saldoInicial??0,{min:0,step:.01})}
  ${input('Fecha del saldo inicial','bk-p-from','date',p?.fechaInicial||today(),{required:true})}
  ${input('Límite RD$ · tarjetas','bk-p-limit','number',p?.limite??'',{min:0,step:.01})}
  ${input('Tasa anual % · préstamos y certificados','bk-p-rate','number',p?.tasa??'',{min:0,step:.01})}
  ${input('Beneficio % del consumo · tarjetas','bk-p-benefit','number',p?.beneficio??'',{min:0,step:.01})}
  ${input('Vencimiento','bk-p-due','date',p?.vencimiento||'')}
  ${select('Préstamo registrado en Finanzas','bk-p-loan',loans,p?.prestamoRef||'','Ninguno')}
 </div><p class="subnote">Un préstamo vinculado toma su importe y fecha del registro de Finanzas y descuenta sus pagos de capital.</p>${footButtons(p?'Guardar producto':'Añadir producto')}`,'bk-product');
}
function formTransfer(){
 const prods=allProducts();if(prods.length<1){toast('Añade primero una cuenta',true);return}
 const opts=prods.map(p=>({value:p.id,label:p.banco+' · '+p.nombre}));
 modal('Traspaso interno',`<p class="subnote">Mueve dinero entre productos de la empresa (depósito de efectivo, pago de tarjeta, apertura de certificado). No es ingreso ni egreso.</p><div class="formgrid">
  ${input('Fecha','bk-t-date','date',today(),{required:true})}
  ${input('Importe RD$','bk-t-amount','number','',{min:.01,step:.01,required:true})}
  ${select('Desde','bk-t-from',opts,'','Efectivo de la empresa')}
  ${select('Hacia','bk-t-to',opts,'','Efectivo de la empresa')}
  ${input('Concepto','bk-t-concept','text','Traspaso interno')}
 </div>${footButtons('Registrar traspaso')}`,'bk-transfer');
}
const ensureArrays=()=>{if(!Array.isArray(state.bancos))state.bancos=[];if(!Array.isArray(state.bancoTransferencias))state.bancoTransferencias=[]};
async function submit(form){
 if(form==='bk-bank'){
  const name=val('bk-name').trim();if(!name)throw Error('Escribe el nombre del banco');
  const id=window.bkEditing||uid('BNK');
  const ok=await change(window.bkEditing?'Banco actualizado':'Banco añadido','banco',id,()=>{ensureArrays();if(state.bancos.some(b=>b.id!==id&&b.nombre.trim().toLowerCase()===name.toLowerCase()))throw Error('Ese banco ya existe');const prev=state.bancos.find(b=>b.id===id);if(prev){prev.nombre=name;prev.notas=val('bk-notes')}else state.bancos.push({id,nombre:name,notas:val('bk-notes'),productos:[]})});
  if(ok){closeModal();bankSel=id;renderBanks()}return;
 }
 if(form==='bk-product'){
  const name=val('bk-p-name').trim();if(!name)throw Error('Escribe el nombre del producto');
  const num=v=>{if(v===''||v==null)return'';const x=Number(v);if(!Number.isFinite(x)||x<0)throw Error('Revisa los importes y porcentajes');return Math.round(x*100)/100};
  const id=window.bkEditing||uid('BKP'),prev=productById(id),tipo=prev?.tipo||val('bk-p-type');if(!TYPES[tipo])throw Error('Tipo no válido');
  const fecha=val('bk-p-from');if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha))throw Error('Fecha no válida');
  const rec={id,tipo,nombre:name,numero:val('bk-p-number').replace(/\D/g,'').slice(-4),saldoInicial:num(val('bk-p-opening'))||0,fechaInicial:fecha,limite:num(val('bk-p-limit')),tasa:num(val('bk-p-rate')),beneficio:num(val('bk-p-benefit')),vencimiento:val('bk-p-due'),prestamoRef:tipo==='prestamo'?val('bk-p-loan'):''};
  const bankId=val('bk-p-bank');
  const ok=await change(prev?'Producto bancario actualizado':'Producto bancario añadido','banco',id,()=>{ensureArrays();const bank=state.bancos.find(b=>b.id===bankId);if(!bank)throw Error('Selecciona un banco');
   for(const b of state.bancos){const i=(b.productos||[]).findIndex(p=>p.id===id);if(i>=0){const old=b.productos[i];b.productos.splice(i,1);Object.assign(rec,{...old,...rec})}}
   bank.productos=bank.productos||[];bank.productos.push(rec)});
  if(ok){closeModal();renderBanks()}return;
 }
 if(form==='bk-transfer'){
  const amount=Number(val('bk-t-amount')),from=val('bk-t-from'),to=val('bk-t-to'),fecha=val('bk-t-date');
  if(!(amount>0))throw Error('Importe mayor que cero');if(from===to)throw Error('Origen y destino deben ser distintos');if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha))throw Error('Fecha no válida');
  const id=uid('TRF');
  const ok=await change('Traspaso interno registrado','banco',id,()=>{ensureArrays();state.bancoTransferencias.push({id,fecha,origenId:from,destinoId:to,monto:Math.round(amount*100)/100,concepto:val('bk-t-concept').trim()||'Traspaso interno'})});
  if(ok){closeModal();renderBanks()}return;
 }
}
doc.addEventListener('submit',async e=>{
 const form=e.target.closest('form[data-form^="bk-"]');if(!form)return;
 e.preventDefault();e.stopImmediatePropagation();
 try{await submit(form.dataset.form)}catch(err){console.error(err);toast(err.message||'Revisa los campos',true)}
},true);

/* ───────── Cuenta bancaria en cobros, gastos y capital ───────── */
function accountOptions(kind){
 return allProducts().filter(p=>p.tipo==='cuenta'||(kind==='gasto'&&p.tipo==='tarjeta')).map(p=>({value:p.id,label:p.banco+' · '+p.nombre}));
}
function bankField(kind){
 const o=accountOptions(kind);if(!o.length)return'';
 return select('Cuenta bancaria','bk-account',o,'',kind==='gasto'?'Efectivo / sin cuenta':'Efectivo / sin cuenta');
}
function injectInto(sel,kind){const all=doc.querySelectorAll(sel),grid=all[all.length-1];if(!grid||doc.getElementById('bk-account'))return;const html=bankField(kind);if(html)grid.insertAdjacentHTML('beforeend',html)}
for(const [fn,sel,kind] of [['formExpense','#modal-content form[data-form="expense"] .formgrid','gasto'],['formPayment','#modal-content form[data-form="payment"] .formgrid','cobro'],['formSale','#modal-content form[data-form="sale"] .formgrid','cobro']]){
 if(typeof window[fn]!=='function')continue;const prev=window[fn];
 window[fn]=function(){const r=prev.apply(this,arguments);try{injectInto(sel,kind)}catch(e){console.error(e)}return r};
}
/* Formulario de capital (Analítica avanzada › Capital): se añade la cuenta al aparecer. */
new MutationObserver(()=>{const f=doc.querySelector('form[data-ax-form="corp"]:not([data-bk])');if(!f)return;f.dataset.bk='1';const o=accountOptions('capital');if(!o.length)return;
 const wide=f.querySelector('.ax-wide');const lab=doc.createElement('label');lab.innerHTML=`<span>Cuenta bancaria</span><select id="bk-account" name="cuentaBancaria"><option value="">Sin cuenta</option>${o.map(x=>`<option value="${esc(x.value)}">${esc(x.label)}</option>`).join('')}</select>`;(wide||f.lastElementChild).before(lab);
}).observe(doc.body,{childList:true,subtree:true});
/* Al guardar, los registros nuevos reciben la cuenta elegida; importes y fechas no cambian. */
if(typeof change==='function'){
 const prevChange=change;
 change=function(action,kind,id,modifier){
  const sel=doc.getElementById('bk-account'),cuenta=sel?sel.value:'';
  if(!cuenta||typeof modifier!=='function')return prevChange.apply(this,arguments);
  const wrapped=function(){
   const seen=new Set([...(state.egresos||[]).map(x=>x.id),...(state.finanzasCorp||[]).map(x=>x.id),...(state.ventas||[]).flatMap(v=>(v.pagos||[]).map(p=>p.id))]);
   const r=modifier.apply(this,arguments);
   const p=productById(cuenta);if(!p)return r;
   for(const x of state.egresos||[])if(!seen.has(x.id))x.cuentaId=cuenta;
   if(p.tipo==='cuenta'){for(const x of state.finanzasCorp||[])if(!seen.has(x.id))x.cuentaId=cuenta;for(const v of state.ventas||[])for(const x of v.pagos||[])if(!seen.has(x.id))x.cuentaId=cuenta}
   return r;
  };
  return prevChange.call(this,action,kind,id,wrapped);
 };
}

/* ───────── Eventos ───────── */
doc.addEventListener('click',e=>{
 const t=e.target.closest('[data-bk],[data-bk-bank],[data-bk-range]');if(!t)return;
 if(t.dataset.bkBank){bankSel=t.dataset.bkBank;renderBanks();doc.querySelector(`[data-bk-bank="${CSS.escape(bankSel)}"]`)?.focus();return}
 if(t.dataset.bkRange){rangeSel=t.dataset.bkRange;renderBanks();doc.querySelector(`[data-bk-range="${rangeSel}"]`)?.focus();return}
 const a=t.dataset.bk,id=t.dataset.id;
 if(a==='bank-new')formBank();else if(a==='bank-edit')formBank(id);
 else if(a==='product-new')formProduct();else if(a==='product-edit')formProduct(id);
 else if(a==='transfer-new')formTransfer();
 else if(a==='open')openDrawer('product',id);
 else if(a==='unassigned')openDrawer('unassigned');
 else if(a==='drawer-close')closeDrawer();
});
doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&drawer&&!doc.querySelector('#modal-back.open')){closeDrawer()}
 const r=e.target.closest?.('.bk-range [role=radio]');if(r&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const i=RANGES.findIndex(x=>x[0]===rangeSel),j=(i+(e.key==='ArrowRight'?1:-1)+RANGES.length)%RANGES.length;rangeSel=RANGES[j][0];renderBanks();doc.querySelector(`[data-bk-range="${rangeSel}"]`)?.focus()}});
doc.addEventListener('change',async e=>{
 const s=e.target.closest('[data-bk-assign]');if(!s||!s.value)return;
 const src=s.dataset.bkAssign,id=s.dataset.id,cuenta=s.value;
 await change('Cuenta asignada','banco',id,()=>{
  if(src==='gasto'){const x=(state.egresos||[]).find(r=>r.id===id);if(x)x.cuentaId=cuenta}
  else for(const v of state.ventas||[])for(const p of v.pagos||[])if(p.id===id)p.cuentaId=cuenta;
 });
 if(typeof view!=='undefined'&&view==='bancos')renderBanks();
});

/* ───────── Integración ───────── */
if(!doc.getElementById('view-bancos')){const el=doc.createElement('div');el.id='view-bancos';el.className='section';doc.querySelector('main.workspace')?.append(el)}
if(typeof navTitle==='object')navTitle.bancos='Bancos';
try{OkenEnterprise.companyRoutes.add('bancos')}catch(_){}
/* Arranque directo en Bancos (al abrir una empresa desde el grupo). */
try{if(view==='bancos'){doc.querySelectorAll('.section').forEach(el=>el.classList.toggle('active',el.id==='view-bancos'));if(typeof navTitle==='object'&&doc.getElementById('top-title'))doc.getElementById('top-title').textContent=navTitle.bancos;}}catch(_){}
const prevRender=render;
render=function(){const r=prevRender.apply(this,arguments);if(typeof view!=='undefined'){if(view==='bancos'){try{renderBanks()}catch(e){console.error(e)}}else if(drawer)closeDrawer()}return r};
window.OkenBanks=Object.freeze({version:VERSION,compute,render:renderBanks,balance:(id,asOf=today())=>{const p=productById(id);if(!p)return null;return balance(p,asOf,ledger().concat(transferRows()))},state:()=>({bank:bankSel,range:rangeSel}),setBank:id=>{bankSel=id;renderBanks()},setRange:k=>{rangeSel=k;renderBanks()}});
})();
