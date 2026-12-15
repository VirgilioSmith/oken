/* Öken 17 · Analítica avanzada — Corporate Intelligence
   Interfaz de lectura sobre OkenFinance (motor único). Ninguna fórmula financiera vive aquí: esta capa
   solo filtra, ordena, presenta y explica lo que devuelve el motor.
   Secciones: Consolidación · Rentabilidad y crecimiento · Mercado y posicionamiento · Informes. */
(function(){
'use strict';
const F=window.OkenFinance;if(!F)return;
const doc=document;
const esc=v=>safe(v);
const U=F.util;
const money=c=>(c<0?'−':'')+mon(Math.abs(c)/100);
const moneyShort=c=>{const a=Math.abs(c)/100,s=c<0?'−':'';if(a>=1e6)return s+'RD$ '+new Intl.NumberFormat('es-DO',{maximumFractionDigits:1}).format(a/1e6)+' M';if(a>=1e3)return s+'RD$ '+new Intl.NumberFormat('es-DO',{maximumFractionDigits:0}).format(a/1e3)+' mil';return s+'RD$ '+new Intl.NumberFormat('es-DO',{maximumFractionDigits:0}).format(a)};
const pctTxt=(v,d=1)=>v===null||v===undefined||!Number.isFinite(v)?'—':new Intl.NumberFormat('es-DO',{minimumFractionDigits:d,maximumFractionDigits:d}).format(v)+' %';
const xTxt=v=>v===null||!Number.isFinite(v)?'—':new Intl.NumberFormat('es-DO',{maximumFractionDigits:2,minimumFractionDigits:2}).format(v)+'×';
const intTxt=v=>new Intl.NumberFormat('es-DO').format(v);
const MONTHS=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const mLabel=k=>{const [y,m]=k.split('-');return MONTHS[+m-1]+' '+y.slice(2)};
const dateTxt=iso=>{if(!iso)return '—';const [y,m,d]=iso.split('-');return `${+d} ${MONTHS[+m-1]} ${y}`};
const sevOrder={alta:0,media:1,baja:2,info:3};

/* ───────── Estado de la vista ───────── */
const SECTIONS=[
 ['consolidacion','Consolidación',null],
 ['rendimiento','Rentabilidad y crecimiento',[['rentabilidad','Rentabilidad'],['crecimiento','Crecimiento']]],
 ['mercado','Mercado y posicionamiento',null],
 ['informes','Informes',[['informe','Informe corporativo'],['notas','Notas y metodología']]]
];
/* Con una sola empresa en el alcance no hay nada que consolidar: la pestaña se oculta. */
const secs=()=>(window.OkenEnterprise?.scope?.()||'group')==='company'?SECTIONS.filter(x=>x[0]!=='consolidacion'):SECTIONS;
const S={section:'consolidacion',sub:{rendimiento:'rentabilidad',informes:'informe'},
 period:'ytd',from:'',to:'',compare:'prev',selected:null,macro:'ALL',niche:'ALL',rate:12,showFilters:false};
let MODEL=null,MODEL_KEY='';

/* ───────── Datos ───────── */
const reg=()=>{try{return choraRead()}catch(_){return{companies:[],macros:[],niches:[],subs:[],products:[],intercompany:[]}}};
const lineage=(c,r)=>{const ni=r.niches.find(x=>x.id===c.nicheId),ma=ni&&r.macros.find(x=>x.id===ni.parent),sub=r.subs.find(x=>x.id===c.subId);return{macro:ma,niche:ni,sub}};
function scopeCompanies(rows,r){
 const scope=window.OkenEnterprise?.scope?.()||'group';
 let ok=rows.filter(x=>x.snap.status==='ok');
 if(scope==='company'){const a=(()=>{try{return choraActive}catch(_){return null}})();ok=ok.filter(x=>x.c.id===a?.id);return ok}
 if(S.macro!=='ALL')ok=ok.filter(x=>lineage(x.c,r).macro?.id===S.macro);
 if(S.niche!=='ALL')ok=ok.filter(x=>x.c.nicheId===S.niche);
 if(S.selected)ok=ok.filter(x=>S.selected.includes(x.c.id));
 return ok;
}
function linksOf(cos,r){
 const out=[];const ids=new Set(cos.map(x=>x.id));
 for(const co of cos)for(const cl of co.data?.clientes||[])if(cl.grupoEmpresaId&&ids.has(cl.grupoEmpresaId))out.push({seller:co.id,clienteId:cl.id,buyer:cl.grupoEmpresaId,source:'cliente'});
 for(const l of r.intercompany||[])if(!out.some(x=>x.seller===l.seller&&x.clienteId===l.clienteId))out.push({...l,source:'registro'});
 return out;
}
/* Saldos individuales y consolidados al corte para Visión global. */
function groupBalances(companies,registry,to){
 if(!companies.length)return null;
 const book=F.consolidate(companies,linksOf(companies,registry),{asOf:asOfDate()});
 const balance=entries=>F.balanceFrom(F.sums(entries,{to}));
 return {
  total:balance(book.entries),
  companies:new Map([...book.books].map(([id,company])=>[id,balance(company.entries)]))
 };
}
const asOfDate=()=>{try{return today()}catch(_){const d=new Date();return d.toISOString().slice(0,10)}};
function build(rows){
 const r=reg(),asOf=asOfDate(),sel=scopeCompanies(rows,r);
 const cos=sel.map(x=>({id:x.c.id,name:x.c.name,data:x.snap.data,participacion:Number(x.c.participacion??100),c:x.c}));
 const key=JSON.stringify([asOf,cos.map(c=>[c.id,c.data?.revision??0,(c.data?.ventas||[]).length,(c.data?.egresos||[]).length,(c.data?.finanzasCorp||[]).length,c.participacion]),S.period,S.from,S.to,S.compare,(r.intercompany||[]).length]);
 if(MODEL&&MODEL_KEY===key)return MODEL;
 const links=linksOf(cos,r);
 const book=F.consolidate(cos,links,{asOf});
 const first=book.entries[0]?.date||asOf;
 const range=F.periodRange(S.period,asOf,{from:S.from,to:S.to,first});
 const cmp=F.comparableRange(range,S.compare);
 const st=F.statements(book,cos,{from:range.start,to:range.effectiveEnd});
 const stP=cmp?F.statements(book,cos,{from:cmp.start,to:cmp.end}):null;
 const days=U.daysBetween(range.start,range.effectiveEnd)+1;
 const per=cos.map(co=>{const b=book.books.get(co.id);const sb={entries:b.entries,books:new Map([[co.id,b]]),nci:[]};const s=F.statements(sb,[co],{from:range.start,to:range.effectiveEnd});const p=cmp?F.statements(sb,[co],{from:cmp.start,to:cmp.end}):null;return{co,st:s,prev:p,m:F.metrics(s,{days}),lin:lineage(co.c,r)}});
 const histFrom=U.addMonths(asOf,-35).slice(0,8)+'01';
 const series=F.monthlySeries(book.entries,{from:histFrom,to:asOf});
 MODEL={asOf,r,cos,links,book,first,range,cmp,st,stP,days,per,series,metrics:F.metrics(st,{days}),metricsP:stP?F.metrics(stP,{days:cmp?U.daysBetween(cmp.start,cmp.end)+1:days}):null};
 MODEL_KEY=key;return MODEL;
}
/* Serie mensual consolidada a partir del libro (mismo motor). */
function monthly(M,months){
 const by=new Map(months.map(m=>[m,{}]));
 for(const x of M.series){const b=by.get(x.month);if(!b)continue;for(const k in x.s)b[k]=(b[k]||0)+x.s[k];}
 return months.map(m=>{const s=by.get(m);const i=F.incomeFrom(s);return{month:m,i,collected:s.collected||0,spent:s.spent||0,cashIn:s.cashIn||0,cashOut:s.cashOut||0}});
}
function monthlyByCompany(M,months){
 const out=new Map();for(const co of M.cos)out.set(co.id,new Map(months.map(m=>[m,{}])));
 for(const x of M.series){const c=out.get(x.company);if(!c)continue;const b=c.get(x.month);if(!b)continue;for(const k in x.s)b[k]=(b[k]||0)+x.s[k];}
 return out;
}
const lastMonths=(asOf,k)=>{const out=[];for(let i=k-1;i>=0;i--)out.push(U.addMonths(asOf,-i).slice(0,7));return out};
const completeMonths=(M,k)=>{const cur=M.asOf.slice(0,7);return lastMonths(M.asOf,k+1).filter(m=>m!==cur).slice(-k)};

/* ───────── Piezas de interfaz ───────── */
const color=i=>`var(--v${(i%8)+1})`;
const colorOf=id=>{const i=reg().companies.findIndex(c=>c.id===id);return color(i<0?0:i)};
const sec=(title,body,{aside='',lead='',id=''}={})=>`<section class="ax-sec"${id?` id="${id}"`:''}><header class="ax-sec-h"><div><h2>${esc(title)}</h2>${lead?`<p>${lead}</p>`:''}</div>${aside}</header>${body}</section>`;
const empty=t=>`<p class="ax-empty">${esc(t)}</p>`;
const note=t=>`<p class="ax-note">${t}</p>`;
function delta(cur,prev,{goodUp=true,unit='%'}={}){
 if(prev===null||prev===undefined)return '';
 if(unit==='pp'){const d=cur-prev;if(!Number.isFinite(d))return '';return `<span class="ax-d ${Math.abs(d)<0.05?'':(d>0)===goodUp?'is-good':'is-bad'}">${d>0?'▲':d<0?'▼':''} ${pctTxt(Math.abs(d)).replace(' %',' pp')}</span>`}
 const g=F.growth(cur,prev);if(g.value===null)return `<span class="ax-d">${esc(g.reason)}</span>`;
 const v=g.value;return `<span class="ax-d ${Math.abs(v)<0.05?'':(v>0)===goodUp?'is-good':'is-bad'}">${v>0?'▲':v<0?'▼':''} ${pctTxt(Math.abs(v))}</span>`;
}
function table(cols,rows,{num=[],caption='',cls='',foot=null,first=true}={}){
 if(!rows.length)return '';
 const n=i=>num.includes(i)?' class="is-num"':'';
 return `<div class="ax-tw" role="region" tabindex="0" aria-label="${esc(caption||cols[0])}"><table class="ax-t ${cls}${first?' has-sticky':''}"><caption class="ax-sr">${esc(caption||cols[0])}</caption><thead><tr>${cols.map((c,i)=>`<th scope="col"${n(i)}>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr${r._cls?` class="${r._cls}"`:''}>${r.map((v,i)=>i===0?`<th scope="row">${v}</th>`:`<td${n(i)} data-label="${esc(cols[i]||'')}">${v}</td>`).join('')}</tr>`).join('')}</tbody>${foot?`<tfoot><tr>${foot.map((v,i)=>i===0?`<th scope="row">${v}</th>`:`<td${n(i)}>${v}</td>`).join('')}</tr></tfoot>`:''}</table></div>`;
}
const tip=(t)=>` data-tip="${esc(t)}" tabindex="0"`;
/* Ancho real del panel: los gráficos se dibujan a escala 1:1 para que el texto conserve su tamaño. */
const CW=()=>{const el=doc.getElementById('view-inteligencia');const w=el?el.clientWidth-(innerWidth<761?0:8):720;return Math.max(300,Math.min(1240,Math.round(w||720)))};
/* Serie temporal: columnas (una medida) + línea (otra medida en la misma unidad, mismo eje). */
function chart(months,{bars=null,line=null,line2=null,title,height=200,proj=0,band=null}){
 const W=CW(),H=height,L=72,R=12,T=14,B=26,n=months.length;if(!n)return '';
 const vals=[...(bars?.values||[]),...(line?.values||[]),...(line2?.values||[]),...(band?[...band.lo,...band.hi]:[])].filter(Number.isFinite);
 let mx=Math.max(0,...vals),mn=Math.min(0,...vals);if(mx===mn)mx=mn+1;const pad=(mx-mn)*.08;mx+=pad;if(mn<0)mn-=pad;
 const y=v=>T+(H-T-B)*(1-(v-mn)/(mx-mn)),step=(W-L-R)/n,cx=i=>L+step*i+step/2,bw=Math.max(3,Math.min(22,step*.55));
 const ticks=[mn,mn+(mx-mn)/2,mx].map(v=>`<line x1="${L}" x2="${W-R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="ax-g"/><text x="${L-6}" y="${(y(v)+4).toFixed(1)}" class="ax-yl" text-anchor="end">${esc(moneyShort(Math.round(v)))}</text>`).join('');
 const zero=`<line x1="${L}" x2="${W-R}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" class="ax-z"/>`;
 const cols=bars?bars.values.map((v,i)=>{const top=Math.min(y(v),y(0)),h=Math.max(1,Math.abs(y(v)-y(0)));const isP=i>=n-proj;return `<rect x="${(cx(i)-bw/2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3" class="ax-bar${v<0?' is-neg':''}${isP?' is-proj':''}"${tip(mLabel(months[i])+' · '+bars.label+': '+money(Math.round(v))+(isP?' (proyectado)':''))}/>`}).join(''):'';
 const path=(vals,cls,dashFrom=n)=>{let a='',b='';vals.forEach((v,i)=>{if(!Number.isFinite(v))return;const p=`${cx(i).toFixed(1)} ${y(v).toFixed(1)}`;if(i<dashFrom)a+=(a?'L':'M')+p;if(i>=dashFrom-1)b+=(b?'L':'M')+p});return `<path d="${a}" class="${cls}"/>${dashFrom<n?`<path d="${b}" class="${cls} is-proj"/>`:''}${vals.map((v,i)=>Number.isFinite(v)?`<circle cx="${cx(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4" class="${cls}-pt"${tip(mLabel(months[i])+': '+money(Math.round(v))+(i>=dashFrom?' (proyectado)':''))}/>`:'').join('')}`};
 const bandPath=band?`<path d="M${band.hi.map((v,i)=>`${cx(i+band.offset).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}L${band.lo.map((v,i)=>`${cx(i+band.offset).toFixed(1)} ${y(v).toFixed(1)}`).reverse().join('L')}Z" class="ax-band"/>`:'';
 const every=Math.max(1,Math.ceil(n/Math.max(2,Math.floor((W-L-R)/58)))),labels=months.map((m,i)=>i%every===0||i===n-1?`<text x="${cx(i).toFixed(1)}" y="${H-8}" class="ax-xl" text-anchor="middle">${mLabel(m)}</text>`:'').join('');
 const legend=[bars&&`<span class="ax-k ax-k-bar">${esc(bars.label)}</span>`,line&&`<span class="ax-k ax-k-line">${esc(line.label)}</span>`,line2&&`<span class="ax-k ax-k-line2">${esc(line2.label)}</span>`,proj?`<span class="ax-k ax-k-proj">Proyectado</span>`:''].filter(Boolean).join('');
 const dataRows=months.map((m,i)=>[mLabel(m)+(i>=n-proj?' (proy.)':''),...[bars,line,line2].filter(Boolean).map(s=>Number.isFinite(s.values[i])?money(Math.round(s.values[i])):'—')]);
 return `<figure class="ax-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${ticks}${zero}${bandPath}${cols}${line?path(line.values,'ax-line',n-proj):''}${line2?path(line2.values,'ax-line2',n-proj):''}${labels}</svg><figcaption>${legend}</figcaption><details class="ax-data"><summary>Ver datos</summary>${table(['Mes',...[bars,line,line2].filter(Boolean).map(s=>s.label)],dataRows,{num:[1,2,3],caption:title})}</details></figure>`;
}
/* Mapa de calor: filas × meses, escala divergente (azul crece, rojo cae, gris sin cambio). */
function heatmap(rows,months,title,{fmt=pctTxt}={}){
 const all=rows.flatMap(r=>r.values).filter(Number.isFinite),m=Math.max(1,...all.map(Math.abs));
 const cell=v=>{if(!Number.isFinite(v))return `<td class="ax-hm-na">—</td>`;const k=Math.min(1,Math.abs(v)/m);return `<td style="--k:${(k*0.85+0.08).toFixed(2)}" class="${v>=0?'ax-hm-p':'ax-hm-n'}"${tip(fmt(v))}><span>${fmt(v)}</span></td>`};
 return `<div class="ax-tw" role="region" tabindex="0" aria-label="${esc(title)}"><table class="ax-hm has-sticky"><caption class="ax-sr">${esc(title)}</caption><thead><tr><th scope="col">Empresa</th>${months.map(x=>`<th scope="col">${mLabel(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr><th scope="row">${esc(r.label)}</th>${r.values.map(cell).join('')}</tr>`).join('')}</tbody></table></div>`;
}
/* ───────── Barra de filtros universal ───────── */
function filterBar(M){
 const r=M.r,scope=window.OkenEnterprise?.scope?.()||'group',a=(()=>{try{return choraActive}catch(_){return{name:''}}})();
 const all=r.companies;
 const per=F.PERIODS.map(([k,l])=>`<option value="${k}"${S.period===k?' selected':''}>${l}</option>`).join('');
 const macroOpts=`<option value="ALL">Todos los mercados</option>${r.macros.map(m=>`<option value="${esc(m.id)}"${S.macro===m.id?' selected':''}>${esc(m.name)}</option>`).join('')}`;
 const nicheOpts=`<option value="ALL">Todos los nichos</option>${r.niches.filter(x=>S.macro==='ALL'||x.parent===S.macro).map(m=>`<option value="${esc(m.id)}"${S.niche===m.id?' selected':''}>${esc(m.name)}</option>`).join('')}`;
 const rangeTxt=`${dateTxt(M.range.start)} – ${dateTxt(M.range.effectiveEnd)}${M.range.complete?'':' · en curso'}`;
 const cmpTxt=M.cmp?`frente a ${dateTxt(M.cmp.start)} – ${dateTxt(M.cmp.end)}${M.cmp.cut?' (mismo corte)':''}`:'sin comparación';
 const chips=scope==='group'?`<div class="ax-cos ax-more" role="group" aria-label="Empresas incluidas">${all.map((c,i)=>{const on=!S.selected||S.selected.includes(c.id);return `<button type="button" class="ax-chip" aria-pressed="${on}" data-ax-co="${esc(c.id)}"><i style="background:${color(i)}" aria-hidden="true"></i>${esc(c.name)}</button>`}).join('')}${S.selected?`<button type="button" class="ax-link" data-ax="all-cos">Todas</button>`:''}</div>`:'';
 return `<div class="ax-filters" role="search" aria-label="Filtros de análisis">
  <div class="ax-scope" role="group" aria-label="Alcance"><button type="button" data-ax-scope="group" aria-pressed="${scope==='group'}">Grupo</button><button type="button" data-ax-scope="company" aria-pressed="${scope==='company'}">${esc(a.name||'Empresa')}</button></div>
  <label class="ax-f"><span>Período</span><select id="ax-period">${per}</select></label>
  ${S.period==='custom'?`<label class="ax-f"><span>Desde</span><input type="date" id="ax-from" value="${esc(S.from||M.range.start)}"></label><label class="ax-f"><span>Hasta</span><input type="date" id="ax-to" value="${esc(S.to||M.range.end)}"></label>`:''}
  <label class="ax-f ax-more"><span>Comparar con</span><select id="ax-compare"><option value="prev"${S.compare==='prev'?' selected':''}>Período anterior</option><option value="yoy"${S.compare==='yoy'?' selected':''}>Mismo período del año anterior</option></select></label>
  ${scope==='group'?`<label class="ax-f ax-more"><span>Mercado</span><select id="ax-macro">${macroOpts}</select></label><label class="ax-f ax-more"><span>Nicho</span><select id="ax-niche">${nicheOpts}</select></label>`:''}
  <label class="ax-f ax-more"><span>Moneda</span><select id="ax-currency" aria-describedby="ax-cur-note"><option>RD$ (funcional)</option></select></label>
 <button type="button" class="ax-more-toggle" data-ax="filters" aria-expanded="${!!S.showFilters}">${S.showFilters?'Menos filtros':'Más filtros'}</button>
 </div>${chips}<p class="ax-range"><strong>${esc(rangeTxt)}</strong> <span>${esc(cmpTxt)}</span> · ${intTxt(M.cos.length)} ${M.cos.length===1?'empresa':'empresas'} con datos${M.links.length?` · ${intTxt(M.links.length)} vínculo${M.links.length===1?'':'s'} intragrupo`:''}<span id="ax-cur-note" class="ax-sr">Todas las empresas registran en RD$; no hay importes en otras monedas que convertir.</span></p>`;
}

/* ───────── Resumen narrativo (usado por el informe corporativo) ───────── */
function narrative(M){
 const i=M.st.income,p=M.stP?.income,cf=M.st.cashFlow,b=M.st.balance;
 const parts=[];
 const g=p?F.growth(i.netRevenue,p.netRevenue):null;
 parts.push(`Ingresos de <strong>${money(i.netRevenue)}</strong>${g?.value!=null?` (${g.value>=0?'+':'−'}${pctTxt(Math.abs(g.value))} ${S.compare==='yoy'?'interanual':'frente al período anterior'})`:''}`);
 parts.push(`beneficio neto de <strong>${money(i.netIncome)}</strong>${F.pct(i.netIncome,i.netRevenue)!=null?` (margen ${pctTxt(F.pct(i.netIncome,i.netRevenue))})`:''}`);
 parts.push(`flujo operativo de <strong>${money(cf.operating)}</strong> y efectivo al cierre de <strong>${money(b.cash)}</strong>`);
 let s=parts[0]+', '+parts[1]+' y '+parts[2]+'.';
 if(M.per.length>1){const top=M.per.slice().sort((a,b)=>b.st.income.netRevenue-a.st.income.netRevenue)[0],sh=F.share(top.st.income.netRevenue,M.per.reduce((a,x)=>a+Math.max(0,x.st.income.netRevenue),0));const best=M.per.slice().sort((a,b)=>b.st.income.netIncome-a.st.income.netIncome)[0];s+=` ${esc(top.co.name)} aporta ${pctTxt(sh)} de los ingresos${best.co.id!==top.co.id?`, pero el mayor beneficio lo genera ${esc(best.co.name)} (${money(best.st.income.netIncome)})`:''}.`;}
 if(i.netIncome>0&&cf.operating<0)s+=' El beneficio contable no se está convirtiendo en efectivo.';
 return s;
}
/* ───────── Líneas de estados (usadas por el informe corporativo y la profundización) ───────── */
function stmtRows(lines,cur,prev){
 return lines.map(([key,label,kind,sign=1])=>{
  if(kind==='head')return Object.assign([`<span class="ax-st-head">${esc(label)}</span>`,'','',''],{_cls:'is-head'});
  const v=cur[key]*sign,pv=prev?prev[key]*sign:null;
  const lab=esc(label);
  const g=pv===null?null:F.growth(Math.abs(v)===v?v:v,pv);
  return Object.assign([lab,money(v),pv===null?'—':money(pv),pv===null?'—':money(v-pv)+(g&&g.value!==null?` <small>${pctTxt(g.value)}</small>`:'')],{_cls:kind==='total'?'is-total':kind==='sub'?'is-sub':kind==='neg'?'':''});
 });
}
const INCOME_LINES=[['revenueGross','Ingresos brutos'],['shipping','Ingresos por envíos'],['discounts','Descuentos','',-1],['returns','Devoluciones','',-1],['salesTax','ITBIS incluido en el precio','',-1],['icElim','Eliminaciones intragrupo','',-1],['netRevenue','Ingresos','sub'],['cogs','Costo de ventas (FIFO)','',-1],['shrink','Mermas y ajustes de inventario','',-1],['grossProfit','Beneficio bruto','sub'],['rd','Investigación y desarrollo','',-1],['sm','Ventas y marketing','',-1],['ga','Generales y administrativos','',-1],['da','Depreciación y amortización','',-1],['ebit','Beneficio operativo','sub'],['finIncome','Ingresos financieros'],['finExpense','Gastos financieros','',-1],['other','Otros resultados'],['ebt','Beneficio antes de impuestos','sub'],['tax','Impuesto sobre la renta','',-1],['netIncome','Beneficio neto','total']];
function incomeLines(i){return INCOME_LINES.filter(([k])=>!(['shipping','icElim','rd','salesTax','shrink','finIncome','other'].includes(k))||i[k]!==0)}
function checksBlock(M){
 const c=M.st.checks;const ok=c.every(x=>x.ok);
 return sec('Conciliaciones automáticas',`<ul class="ax-checks">${c.map(x=>`<li class="${x.ok?'is-ok':'is-bad'}"><span aria-hidden="true">${x.ok?'✓':'!'}</span>${esc(x.name)} <strong>${x.ok?'RD$ 0,00':'diferencia '+money(x.diff)}</strong></li>`).join('')}</ul>`,{lead:ok?'Todos los estados cuadran entre sí al céntimo.':'Hay diferencias: revisa las incidencias de datos en Informes › Notas.'});
}
const exportBtn=k=>`<button type="button" class="ax-link" data-ax-export="${k}">Descargar CSV</button>`;

/* ───────── 3 · Consolidación ───────── */
function consolidationTable(M){
 const keys=[['Ingresos',s=>s.income.netRevenue],['Beneficio bruto',s=>s.income.grossProfit],['Beneficio operativo',s=>s.income.ebit],['Beneficio neto',s=>s.income.netIncome],['Activos totales',s=>s.balance.totalAssets],['Pasivos totales',s=>s.balance.totalLiabilities],['Patrimonio',s=>s.balance.equity],['Efectivo',s=>s.balance.cash]];
 const columns=[...M.per.map(x=>x.co.name),'Suma','Eliminaciones','Consolidado'];
 const rows=keys.map(([label,read])=>{
  const amounts=M.per.map(x=>read(x.st));
  const sum=amounts.reduce((total,value)=>total+value,0),consolidated=read(M.st);
  return [label,...amounts,sum,consolidated-sum,consolidated];
 });
 return {columns,rows};
}
function consolidacion(M){
 const {columns,rows}=consolidationTable(M);
 const sym=money(0).replace(/[\d.,\s−-]/g,'')||'RD$',bare=v=>money(v).replace(sym,'').replace(/^(−|-)\s+/,'$1').trim();
 const display=rows.map(([label,...amounts])=>[esc(label),...amounts.map((value,i)=>i===amounts.length-1?`<strong>${bare(value)}</strong>`:bare(value))]);
 const balanced=M.st.checks.every(check=>check.ok);
 return sec('De la suma de empresas al consolidado',table([`Concepto (${sym})`,...columns],display,{num:columns.map((_,i)=>i+1),caption:'Consolidación'}),{lead:'El consolidado descuenta las operaciones entre empresas del grupo. Activos, pasivos, patrimonio y efectivo se muestran al cierre del período.',aside:exportBtn('consolidacion')})+
  (balanced?'':note('Hay diferencias en las cifras. <button type="button" class="ax-link" data-ax-go="informes:notas">Ver conciliaciones</button>'));
}
/* ───────── 4 · Rentabilidad, crecimiento y eficiencia ───────── */
function productLines(M,from,to){
 const out=new Map();
 for(const co of M.cos){const d=co.data;const cat=new Map((d.catalogo||[]).map(p=>[p.id,p]));
  for(const v of d.ventas||[]){if(v.estado==='Anulada'||v.fecha<from||v.fecha>to)continue;for(const l of v.detalle||[]){const k=co.id+'|'+l.productoId;const e=out.get(k)||{key:k,company:co.id,name:cat.get(l.productoId)?.nombre||l.nombre||'Producto',category:cat.get(l.productoId)?.categoria||'Sin categoría',units:0,revenue:0,cost:0,clients:new Set()};e.units+=Number(l.cantidad)||0;e.revenue+=U.C(l.neto);e.cost+=U.C(l.costo_fifo);if(v.clienteId)e.clients.add(v.clienteId);out.set(k,e);}}}
 return [...out.values()];
}
function rentabilidad(M){
 const per=M.per.slice().sort((a,b)=>b.st.income.netRevenue-a.st.income.netRevenue);
 const rows=per.map(x=>{const i=x.st.income,m=x.m;return[`<span class="ax-dotl"><i style="background:${colorOf(x.co.id)}"></i>${esc(x.co.name)}</span>`,money(i.netRevenue),pctTxt(m.grossMargin),pctTxt(m.operatingMargin),pctTxt(m.netMargin),pctTxt(m.roa),pctTxt(m.roe),pctTxt(m.roic),m.breakEvenRevenue==null?'—':money(m.breakEvenRevenue)]});
 const g=M.metrics;
 const foot=[(window.OkenEnterprise?.scope?.()==='company'?'Total':'Grupo'),money(M.st.income.netRevenue),pctTxt(g.grossMargin),pctTxt(g.operatingMargin),pctTxt(g.netMargin),pctTxt(g.roa),pctTxt(g.roe),pctTxt(g.roic),g.breakEvenRevenue==null?'—':money(g.breakEvenRevenue)];
 return `${sec('Rentabilidad por empresa',table(['Empresa','Ingresos','Margen bruto','Margen operativo','Margen neto','Rentabilidad de activos','Rentabilidad del patrimonio','Rentabilidad del capital','Punto de equilibrio'],rows,{num:[1,2,3,4,5,6,7,8],caption:'Rentabilidad por empresa',foot}),{lead:'Los márgenes del grupo se calculan con las cifras consolidadas. La rentabilidad de activos, patrimonio y capital usa los saldos promedio del período.'})}`;
}
function crecimiento(M){
 const asOf=M.asOf,comp=completeMonths(M,24);
 const byM=new Map(monthly(M,comp).map(x=>[x.month,x]));
 const metricsList=[['Ingresos',x=>x.i.netRevenue],['Beneficio bruto',x=>x.i.grossProfit],['Beneficio operativo',x=>x.i.ebit],['Beneficio neto',x=>x.i.netIncome]];
 const last=comp[comp.length-1],prevM=comp[comp.length-2],yAgo=U.addMonths(last+'-01',-12).slice(0,7);
 const q1=comp.slice(-3),q0=comp.slice(-6,-3);
 const ttm=comp.slice(-12),ttmP=comp.slice(-24,-12);
 const ytdNow=[...comp.filter(m=>m.slice(0,4)===asOf.slice(0,4))],ytdPrev=ytdNow.map(m=>U.addMonths(m+'-01',-12).slice(0,7));
 const S_=(ms,f)=>ms.reduce((a,m)=>a+(byM.has(m)?f(byM.get(m)):0),0);
 const full=ms=>ms.length&&ms.every(m=>byM.has(m)&&m>=M.first.slice(0,7));
 const gr=(a,b,ok)=>ok?F.growth(a,b):{value:null,reason:'Historial insuficiente'};
 const rows=metricsList.map(([l,f])=>{const cells=[gr(S_([last],f),S_([prevM],f),full([prevM])),gr(S_(q1,f),S_(q0,f),full(q0)),gr(S_([last],f),S_([yAgo],f),full([yAgo])),gr(S_(ytdNow,f),S_(ytdPrev,f),full(ytdPrev)),gr(S_(ttm,f),S_(ttmP,f),full(ttmP))];return[esc(l),money(S_(ttm,f)),...cells.map(c=>c.value===null?`<span class="ax-muted" title="${esc(c.reason)}">—</span>`:`<span class="${c.value>=0?'ax-pos':'ax-neg'}">${c.value>=0?'+':'−'}${pctTxt(Math.abs(c.value))}</span>`)]});
 const hmMonths=comp.slice(-12);
 const previousYear=month=>U.addMonths(month+'-01',-12).slice(0,7);
 const byCo=monthlyByCompany(M,[...hmMonths,...hmMonths.map(previousYear)]);
 const hmRows=M.cos.map(co=>{
  const companyMonths=byCo.get(co.id);
  return {label:co.name,values:hmMonths.map(month=>{
   const current=F.incomeFrom(companyMonths.get(month)).netRevenue;
   const previous=F.incomeFrom(companyMonths.get(previousYear(month))).netRevenue;
   return F.growth(current,previous).value;
  })};
 });
 return `${sec('Crecimiento por horizonte',table(['Métrica','Últimos 12 meses','Mensual','Trimestral','Interanual','Acumulado del año','Últimos 12 meses frente a los anteriores'],rows,{num:[1,2,3,4,5,6],caption:'Crecimiento'}),{lead:`Meses completos hasta ${mLabel(last)}; el mes en curso se excluye. «—» indica base inexistente, cero o negativa.`})}
 ${sec('Crecimiento interanual por empresa',heatmap(hmRows,hmMonths,'Crecimiento interanual de ingresos por empresa'),{lead:'Cada mes se compara con el mismo mes del año anterior. Azul indica crecimiento, rojo indica caída y «—» indica que falta una base comparable.'})}`;
}
function rendimiento(M){const s=S.sub.rendimiento;return s==='crecimiento'?crecimiento(M):rentabilidad(M)}

/* ───────── Movimientos de capital y financiación ───────── */
function corpForm(asOf){
 const a=(()=>{try{return choraActive}catch(_){return{name:''}}})();
 const types=Object.entries(F.CORP_TYPES).map(([k,v])=>`<option value="${k}">${esc(v.label)}</option>`).join('');
 const loans=(typeof state!=='undefined'&&state?.finanzasCorp||[]).filter(m=>m.tipo==='prestamo').map(l=>`<option value="${esc(l.id)}">${esc(l.concepto||'Préstamo')} · ${money(U.C(l.monto))}</option>`).join('');
 const recent=(typeof state!=='undefined'&&state?.finanzasCorp||[]).slice().sort((x,y)=>x.fecha<y.fecha?1:-1).slice(0,8);
 return sec(`Movimientos de capital y financiación · ${a.name}`,`${recent.length?table(['Fecha','Tipo','Concepto','Importe'],recent.map(m=>[dateTxt(m.fecha),esc(F.CORP_TYPES[m.tipo]?.label||m.tipo),esc(m.concepto||''),money(U.C(m.monto))]),{num:[3],caption:'Movimientos recientes'}):empty('Sin movimientos de capital registrados en esta empresa.')}
 <form class="ax-form" data-ax-form="corp"><label><span>Tipo</span><select name="tipo" id="ax-corp-tipo">${types}</select></label><label><span>Fecha</span><input type="date" name="fecha" required value="${esc(asOf)}"></label><label><span>Importe (RD$)</span><input type="number" name="monto" min="0.01" step="0.01" required></label><label class="ax-wide"><span>Concepto</span><input name="concepto" maxlength="120" required></label><label hidden data-for="activo"><span>Vida útil (meses)</span><input type="number" name="vida" min="1" step="1" value="60"></label><label hidden data-for="activo"><span>Clase</span><select name="clase"><option value="ppe">Propiedades y equipos</option><option value="intangible">Intangible</option></select></label><label hidden data-for="prestamo"><span>Vencimiento</span><input type="date" name="vencimiento"></label><label hidden data-for="amortizacion"><span>Préstamo</span><select name="prestamo">${loans||'<option value="">Sin préstamos</option>'}</select></label><button type="submit" class="ax-btn is-primary">Registrar</button></form>`,{lead:'Aportes, distribuciones, préstamos, activos, intereses e impuestos: completan el balance, el flujo de efectivo y el patrimonio. Se guardan en la empresa activa.'});
}

/* ───────── Mercado y posicionamiento ───────── */
function mercado(M){
 const node=name=>({name,rev:0,gp:0,net:0,prev:0,hasPrev:false,kids:new Map()});
 const market=node('Mercado');
 const child=(parent,key,name)=>{
  if(!parent.kids.has(key))parent.kids.set(key,node(name));
  return parent.kids.get(key);
 };
 for(const x of M.per){
  const {macro,niche}=x.lin;
  const m=child(market,macro?.id,macro?.name||'Sin macronicho');
  const n=child(m,niche?.id,niche?.name||'Sin nicho');
  const company=child(n,x.co.id,x.co.name);
  const current=x.st.income,previous=x.prev?.income;
  for(const level of [market,m,n,company]){
   level.rev+=current.netRevenue;
   level.gp+=current.grossProfit;
   level.net+=current.netIncome;
   if(previous){level.prev+=previous.netRevenue;level.hasPrev=true;}
  }
 }
 const rows=[];
 function add(level,depth){
  rows.push(Object.assign([`<span class="ax-lvl ax-lvl-${depth}">${esc(level.name)}</span>`,money(level.rev),money(level.gp),pctTxt(F.pct(level.gp,level.rev)),money(level.net),level.hasPrev?pctTxt(F.growth(level.rev,level.prev).value):'—',pctTxt(F.share(level.rev,market.rev))],{_cls:depth===0?'is-sub':''}));
  for(const child of [...level.kids.values()].sort((a,b)=>b.rev-a.rev))add(child,depth+1);
 }
 add(market,0);
 return sec('Mercado › Macronicho › Nicho › Empresas',table(['Nivel','Ingresos','Beneficio bruto','Margen bruto','Beneficio neto','Crecimiento','Participación'],rows,{num:[1,2,3,4,5,6],caption:'Desempeño por mercado'}),{lead:'Los niveles suman las cifras de sus empresas antes de eliminar las operaciones del grupo. La participación se calcula sobre ese total.'});
}
/* ───────── Riesgos y proyección (usados por el informe corporativo) ───────── */
function risks(M){
 const out=[],add=(sev,area,title,evidence,impact=null)=>out.push({sev,area,title,evidence,impact});
 const per=M.per,tot=per.reduce((a,x)=>a+Math.max(0,x.st.income.netRevenue),0);
 const h=F.hhi(per.map(x=>x.st.income.netRevenue));
 if(per.length>1&&h!=null&&h>2500){const top=per.slice().sort((a,b)=>b.st.income.netRevenue-a.st.income.netRevenue)[0];add('media','Concentración',`Ingresos concentrados (HHI ${h})`,`${top.co.name} aporta ${pctTxt(F.share(top.st.income.netRevenue,tot))} de los ingresos netos.`)}
 for(const x of per){const i=x.st.income,c=x.st.cashFlow,b=x.st.balance,m=x.m;
  if(i.netIncome>0&&c.operating<0)add('alta','Liquidez',`${x.co.name}: beneficio sin efectivo`,`Beneficio neto ${money(i.netIncome)} y flujo operativo ${money(c.operating)}.`,c.operating);
  if(b.cash<0)add('alta','Liquidez',`${x.co.name}: efectivo negativo`,`Saldo de efectivo ${money(b.cash)} al ${dateTxt(M.range.effectiveEnd)}.`,b.cash);
  if(m.currentRatio!=null&&m.currentRatio<1)add('media','Liquidez',`${x.co.name}: razón corriente ${xTxt(m.currentRatio)}`,`Pasivos corrientes ${money(b.currentLiabilities)} frente a activos corrientes ${money(b.currentAssets)}.`);
  if(b.equity<0)add('alta','Solvencia',`${x.co.name}: patrimonio negativo`,`Patrimonio ${money(b.equity)}.`,b.equity);
  if(m.debtToEquity!=null&&m.debtToEquity>2)add('media','Solvencia',`${x.co.name}: endeudamiento alto`,`Deuda / patrimonio ${xTxt(m.debtToEquity)}.`);
  if(i.netIncome<0)add('media','Rentabilidad',`${x.co.name}: pérdida en el período`,`Beneficio neto ${money(i.netIncome)}.`,i.netIncome);
  if(x.prev&&x.prev.income.netRevenue>0){const g0=F.pct(x.prev.income.grossProfit,x.prev.income.netRevenue),g1=F.pct(i.grossProfit,i.netRevenue);if(g0!=null&&g1!=null&&g1-g0<=-3)add('media','Rentabilidad',`${x.co.name}: el margen bruto cayó ${pctTxt(g0-g1).replace(' %',' pp')}`,`De ${pctTxt(g0)} a ${pctTxt(g1)}.`)}
 }
 const rec=M.cos.flatMap(co=>(co.data.ventas||[]).filter(v=>v.estado!=='Anulada').map(v=>({due:U.C(v.total)-U.C(v.cobrado??v.total),age:U.daysBetween(v.fecha,M.asOf)}))).filter(x=>x.due>0);
 const old=rec.filter(x=>x.age>30).reduce((a,x)=>a+x.due,0),all=rec.reduce((a,x)=>a+x.due,0);
 if(old>0)add(old/all>.4?'alta':'media','Cobro',`${money(old)} por cobrar con más de 30 días`,`${pctTxt(F.share(old,all))} de la cartera total (${money(all)}).`,-old);
 const i=M.st.income,p=M.stP?.income;
 if(p&&p.opex>0&&p.netRevenue>0){const gr=F.growth(i.netRevenue,p.netRevenue).value,go=F.growth(i.opex,p.opex).value;if(gr!=null&&go!=null&&go>gr+5)add('media','Eficiencia','Los gastos crecen más rápido que los ingresos',`Gastos operativos ${pctTxt(go)} frente a ingresos ${pctTxt(gr)}.`)}
 const dc=M.st.balance.debtCurrent;if(dc>0&&M.st.balance.cash<dc)add('alta','Liquidez','El efectivo no cubre la deuda que vence en 12 meses',`Efectivo ${money(M.st.balance.cash)} frente a deuda corriente ${money(dc)}.`,M.st.balance.cash-dc);
 if(M.book.issues.length)add('media','Datos',`${intTxt(M.book.issues.length)} incidencias de datos`,'Registros excluidos o ajustados por el motor. Detalle en Informes › Notas.');
 return out.sort((a,b)=>sevOrder[a.sev]-sevOrder[b.sev]);
}
function forecast(M,horizon=6){
 const comp=completeMonths(M,24).filter(m=>m>=U.addMonths(M.first,1).slice(0,7));
 if(comp.length<6)return{short:true,n:comp.length};
 const ser=monthly(M,comp);
 const rev=F.regression(ser.map(x=>x.i.netRevenue)),opx=F.regression(ser.map(x=>x.i.opex));
 const dcRatio=ser.reduce((a,x)=>a+x.i.directCosts,0)/Math.max(1,ser.reduce((a,x)=>a+x.i.netRevenue,0));
 const finAvg=ser.reduce((a,x)=>a+x.i.finIncome-x.i.finExpense+x.i.other,0)/ser.length;
 const taxRate=(()=>{const e=ser.reduce((a,x)=>a+x.i.ebt,0),t=ser.reduce((a,x)=>a+x.i.tax,0);return e>0?Math.min(1,Math.max(0,t/e)):0})();
 const futures=[];for(let k=1;k<=horizon;k++)futures.push(U.addMonths(M.asOf,k).slice(0,7));
 const scen={base:[0,1,1],conservador:[-1,1,1],optimista:[1,1,1],estres:[0,.8,1.1]};
 const out={};
 for(const [name,[sd,rf,cf]] of Object.entries(scen)){out[name]=futures.map((m,k)=>{const r=Math.max(0,(rev.at(comp.length+k)+sd*rev.sd)*rf);const dc=r*dcRatio*cf,ox=Math.max(0,opx.at(comp.length+k))*(name==='estres'?1.1:1);const ebit=r-dc-ox,ebt=ebit+finAvg,net=ebt-(ebt>0?ebt*taxRate:0);return{m,r,dc,ox,ebit,net}})}
 return{comp,ser,futures,out,rev,opx,dcRatio,taxRate,finAvg};
}
/* ───────── 8 · Öken Intelligence ───────── */
function insights(M){
 const out=[],add=(q,conf,title,evidence,impact,link)=>out.push({q,conf,title,evidence,impact,link});
 const i=M.st.income,p=M.stP?.income,per=M.per;
 const periodTxt=`${dateTxt(M.range.start)} – ${dateTxt(M.range.effectiveEnd)}`;
 if(p){const d=i.netRevenue-p.netRevenue;const g=F.growth(i.netRevenue,p.netRevenue);
  add('sucedio','Alta',`Los ingresos netos ${d>=0?'subieron':'bajaron'} ${money(Math.abs(d))}${g.value!=null?` (${pctTxt(Math.abs(g.value))})`:''}`,`${money(p.netRevenue)} → ${money(i.netRevenue)}.`,d,'estados:resultados');
  const dn=i.netIncome-p.netIncome;add('sucedio','Alta',`El beneficio neto ${dn>=0?'mejoró':'empeoró'} ${money(Math.abs(dn))}`,`${money(p.netIncome)} → ${money(i.netIncome)}.`,dn,'estados:resultados');
  /* Por qué: atribución aritmética por empresa y por línea. */
  const contrib=per.filter(x=>x.prev).map(x=>({x,d:x.st.income.netRevenue-x.prev.income.netRevenue})).sort((a,b)=>Math.abs(b.d)-Math.abs(a.d));
  if(per.length>1&&contrib[0]&&d!==0)add('porque','Media',`${contrib[0].x.co.name} explica ${pctTxt(Math.abs(contrib[0].d/d*100))} de la variación de ingresos`,`Variación de la empresa ${money(contrib[0].d)} sobre ${money(d)} del grupo. Atribución aritmética, no causa verificada.`,contrib[0].d,'rendimiento:crecimiento');
  const lines=[['Costos directos',i.directCosts-p.directCosts],['Ventas y marketing',i.sm-p.sm],['Generales y administrativos',i.ga-p.ga],['Depreciación',i.da-p.da],['Impuestos',i.tax-p.tax]].sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
  if(lines[0][1]!==0)add('porque','Media',`${lines[0][0]} es la línea de costo que más cambió: ${lines[0][1]>=0?'+':'−'}${money(Math.abs(lines[0][1]))}`,'Comparación línea a línea del estado de resultados.',-lines[0][1],'estados:resultados');
  const gr=F.growth(i.netRevenue,p.netRevenue).value,go=F.growth(i.opex,p.opex).value;
  if(gr!=null&&go!=null&&go>gr)add('sucedio','Alta','Los gastos operativos crecen más rápido que los ingresos',`Gastos ${pctTxt(go)} frente a ingresos ${pctTxt(gr)}.`,null,'rendimiento:crecimiento');
  const om=F.pct(i.ebit,i.netRevenue),omp=F.pct(p.ebit,p.netRevenue);if(gr!=null&&gr>0&&om!=null&&omp!=null&&om<omp-1)add('sucedio','Alta','El margen operativo se deteriora a pesar del crecimiento',`Ingresos ${pctTxt(gr)}; margen operativo de ${pctTxt(omp)} a ${pctTxt(om)}.`,null,'rendimiento:rentabilidad');
 }
 if(per.length>1){const tr=per.reduce((a,x)=>a+Math.max(0,x.st.income.netRevenue),0),tn=per.reduce((a,x)=>a+Math.max(0,x.st.income.netIncome),0);
  for(const x of per){const sr=F.share(x.st.income.netRevenue,tr),sn=F.share(Math.max(0,x.st.income.netIncome),tn);if(sr!=null&&sr>=35&&(sn??0)<sr/2)add('sucedio','Alta',`${x.co.name} concentra ${pctTxt(sr)} de los ingresos pero solo ${pctTxt(sn??0)} del beneficio`,`Ingresos ${money(x.st.income.netRevenue)}, beneficio ${money(x.st.income.netIncome)}.`,null,'rendimiento:rentabilidad');}
  if(M.stP){const sh=xs=>{const t=xs.reduce((a,v)=>a+Math.max(0,v),0);return t?Math.max(...xs)/t*100:null};const a=sh(per.map(x=>x.st.income.netRevenue)),b=sh(per.filter(x=>x.prev).map(x=>x.prev.income.netRevenue));if(a!=null&&b!=null&&a>b+3)add('podria','Media','El grupo depende cada vez más de una sola empresa',`La mayor participación pasó de ${pctTxt(b)} a ${pctTxt(a)}.`,null,'escenarios:riesgos');}}
 const prods=productLines(M,M.range.start,M.range.effectiveEnd).filter(p=>p.revenue>0);const gm=F.pct(i.grossProfit,i.netRevenue);
 const big=prods.sort((a,b)=>b.revenue-a.revenue).slice(0,5).filter(p=>gm!=null&&(p.revenue-p.cost)/p.revenue*100<gm/2);
 for(const b of big)add('sucedio','Alta',`${b.name}: ingresos altos, margen bajo`,`Ingresos ${money(b.revenue)} con margen ${pctTxt((b.revenue-b.cost)/b.revenue*100)} (grupo ${pctTxt(gm)}).`,null,'rendimiento:rentabilidad');
 for(const x of per){if(x.st.income.netIncome>0&&x.st.cashFlow.operating<0)add('podria','Alta',`${x.co.name} gana dinero pero consume efectivo`,`Beneficio ${money(x.st.income.netIncome)}, flujo operativo ${money(x.st.cashFlow.operating)}. Si continúa, necesitará financiación.`,x.st.cashFlow.operating,'capital:liquidez');}
 const dc=M.st.balance.debtCurrent;if(dc>0&&M.st.balance.cash<dc)add('podria','Alta','El efectivo actual no cubre la deuda que vence en 12 meses',`Efectivo ${money(M.st.balance.cash)}, deuda corriente ${money(dc)}.`,M.st.balance.cash-dc,'capital:liquidez');
 const f=forecast(M);if(!f.short){const t=f.rev.b;add('podria','Baja',`Tendencia de ingresos ${t>=0?'creciente':'decreciente'}: ${t>=0?'+':'−'}${money(Math.abs(Math.round(t)))} por mes`,`Regresión lineal sobre ${f.comp.length} meses completos. Proyección, no certeza.`,null,'escenarios:proyecciones');}
 /* Qué evaluar: derivado de lo anterior, con su evidencia. */
 const neg=per.filter(x=>x.st.income.netIncome<0);if(neg.length)add('evaluar','Media',`Revisar la estructura de costos de ${neg.map(x=>x.co.name).join(', ')}`,`Pérdida conjunta ${money(neg.reduce((a,x)=>a+x.st.income.netIncome,0))} en el período.`,null,'capital:asignacion');
 const rec=risks(M).filter(r=>r.area==='Cobro');if(rec.length)add('evaluar','Alta','Priorizar la cobranza vencida',rec[0].title+'. '+rec[0].evidence,rec[0].impact,'comercial:comercial');
 const best=per.filter(x=>x.m.roic!=null&&x.m.roic>=S.rate).sort((a,b)=>b.m.roic-a.m.roic)[0];if(best)add('evaluar','Media',`Evaluar más capital para ${best.co.name}`,`ROIC ${pctTxt(best.m.roic)} supera la tasa de referencia (${pctTxt(S.rate)}).`,null,'capital:asignacion');
 return out.map(x=>({...x,period:periodTxt}));
}
/* ───────── 9 · Informes, cierres y notas ───────── */
function informe(M){
 const i=M.st.income,p=M.stP?.income,b=M.st.balance,f=M.st.cashFlow;
 const scopeName=(window.OkenEnterprise?.scope?.()==='company'||M.cos.length===1)?M.cos[0]?.name||'Empresa':'Grupo · '+M.cos.length+' empresas';
 const hl=[['Ingresos',i.netRevenue,p?.netRevenue],['Beneficio bruto',i.grossProfit,p?.grossProfit],['Beneficio operativo',i.ebit,p?.ebit],['Beneficio neto',i.netIncome,p?.netIncome],['Flujo operativo',f.operating,M.stP?.cashFlow.operating],['Flujo de caja libre',f.freeCashFlow,M.stP?.cashFlow.freeCashFlow]];
 const segs=M.per.map(x=>[esc(x.co.name),money(x.st.income.netRevenue),money(x.st.income.ebit),pctTxt(x.m.operatingMargin)]);
 const group=window.OkenEnterprise?.scope?.()!=='company';
 if(group){
  const individual=M.per.reduce((sum,x)=>({income:sum.income+x.st.income.netRevenue,profit:sum.profit+x.st.income.ebit}),{income:0,profit:0});
  segs.push(['Eliminaciones',money(i.netRevenue-individual.income),money(i.ebit-individual.profit),'—']);
 }
 const segmentFoot=group?['Consolidado',money(i.netRevenue),money(i.ebit),pctTxt(M.metrics.operatingMargin)]:null;
 const R=risks(M).slice(0,5),I=insights(M).filter(x=>x.q==='evaluar'||x.q==='podria').slice(0,5);
 const fc=forecast(M);
 const sel=`<div class="ax-report-bar"><div class="ax-actions"><button type="button" class="ax-btn" data-ax="print">Imprimir o guardar PDF</button><button type="button" class="ax-btn" data-ax-export="informe">Excel (CSV)</button><button type="button" class="ax-btn" data-ax-export="json">Datos (JSON)</button></div></div>`;
 return `${sel}<article class="ax-report" id="ax-report-doc">
 <header><p class="ax-kicker">Informe interno de gestión · No auditado</p><h2>Informe corporativo · ${esc(scopeName)}</h2><p>${dateTxt(M.range.start)} – ${dateTxt(M.range.effectiveEnd)}${M.cmp?` · comparado con ${dateTxt(M.cmp.start)} – ${dateTxt(M.cmp.end)}`:''} · Emitido el ${dateTxt(M.asOf)} · Cifras en RD$</p></header>
 <h3>1. Resumen ejecutivo</h3><p>${narrative(M)}</p>
 <h3>2. Resultados destacados</h3>${table(['Concepto','Período','Comparable','Variación'],hl.map(([l,v,pv])=>[esc(l),money(v),pv==null?'—':money(pv),pv==null?'—':delta(v,pv)]),{num:[1,2,3],caption:'Resultados destacados'})}
 <h3>3. Comparación histórica</h3>${chart(lastMonths(M.asOf,13),{bars:{label:'Ingresos',values:monthly(M,lastMonths(M.asOf,13)).map(x=>x.i.netRevenue)},line:{label:'Beneficio neto',values:monthly(M,lastMonths(M.asOf,13)).map(x=>x.i.netIncome)},title:'Evolución mensual'})}
 <h3>4. Estado de resultados</h3>${table(['Concepto','Período','Comparable','Variación'],stmtRows(incomeLines(i),i,p),{num:[1,2,3],caption:'Estado de resultados',cls:'ax-st'})}
 <h3>5. Balance general</h3>${table(['Concepto','Cierre'],[['Efectivo',b.cash],['Activos corrientes',b.currentAssets],['Activos no corrientes',b.nonCurrentAssets],['Activos totales',b.totalAssets],['Pasivos corrientes',b.currentLiabilities],['Pasivos no corrientes',b.nonCurrentLiabilities],['Pasivos totales',b.totalLiabilities],['Patrimonio',b.equity],['Pasivos + patrimonio',b.liabilitiesAndEquity]].map(([l,v])=>[esc(l),money(v)]),{num:[1],caption:'Balance'})}
 <h3>6. Flujo de efectivo</h3>${table(['Concepto','Importe'],[['Efectivo inicial',f.begin],['Operación',f.operating],['Inversión',f.investing],['Financiación',f.financing],['Efectivo final',f.end],['Flujo de caja libre',f.freeCashFlow]].map(([l,v])=>[esc(l),money(v)]),{num:[1],caption:'Flujo'})}
 <h3>7. Resultados por segmentos</h3>${table(['Empresa','Ingresos','Beneficio operativo','Margen operativo'],segs,{num:[1,2,3],caption:'Segmentos',foot:segmentFoot})||empty('Sin segmentos.')}
 <h3>8. Rentabilidad</h3>${table(['Indicador','Valor'],[['Margen bruto',pctTxt(M.metrics.grossMargin)],['Margen operativo',pctTxt(M.metrics.operatingMargin)],['Margen neto',pctTxt(M.metrics.netMargin)],['Rentabilidad de activos',pctTxt(M.metrics.roa)],['Rentabilidad del patrimonio',pctTxt(M.metrics.roe)],['Rentabilidad del capital',pctTxt(M.metrics.roic)]],{num:[1],caption:'Rentabilidad'})}
 <h3>9. Asignación de capital</h3><p>Capital aportado ${money(b.capital)}; distribuciones acumuladas ${money(b.distributions)}; inversión en activos del período ${money(f.capex)}; deuda financiera ${money(b.debt)}.</p>
 <h3>10. Riesgos y oportunidades</h3>${R.length?`<ul>${R.map(r=>`<li><strong>${esc(r.title)}.</strong> ${esc(r.evidence)}</li>`).join('')}</ul>`:'<p>Sin riesgos detectados con los umbrales actuales.</p>'}${I.length?`<ul>${I.map(x=>`<li>${esc(x.title)}: ${esc(x.evidence)}</li>`).join('')}</ul>`:''}
 <h3>11. Perspectivas</h3>${fc.short?'<p>Historial insuficiente para proyectar (mínimo 6 meses completos).</p>':`<p>Escenario base a 6 meses (estimado): ingresos ${money(Math.round(fc.out.base.reduce((a,x)=>a+x.r,0)))}, beneficio neto ${money(Math.round(fc.out.base.reduce((a,x)=>a+x.net,0)))}; rango ${money(Math.round(fc.out.conservador.reduce((a,x)=>a+x.r,0)))} – ${money(Math.round(fc.out.optimista.reduce((a,x)=>a+x.r,0)))} en ingresos. No es una garantía.</p>`}
 <h3>12. Notas y conciliaciones</h3><ul>${M.st.checks.map(c=>`<li>${esc(c.name)}: ${c.ok?'diferencia RD$ 0,00':'diferencia '+money(c.diff)}</li>`).join('')}</ul><p class="ax-note">Bases de preparación: ${F.METHOD.map(esc).join(' ')}</p>
 </article>`;
}
function cierres(asOf){
 const a=(()=>{try{return choraActive}catch(_){return{name:''}}})();
 const c=(typeof state!=='undefined'&&state?.cierres)||[];const last=c.filter(x=>!x.reabierto).sort((x,y)=>x.hasta<y.hasta?1:-1)[0];
 const months=completeMonths({asOf},12).reverse();
 const rows=months.map(m=>{const end=m+'-'+String(U.lastDay(+m.slice(0,4),+m.slice(5)-1)).padStart(2,'0');const closed=last&&end<=last.hasta;const snap=c.find(x=>x.hasta===end&&!x.reabierto);return[mLabel(m),closed?'<span class="ax-ok">Cerrado</span>':'<span class="ax-muted">Abierto</span>',snap?money(snap.cifras.netIncome):'—',snap?esc(snap.huella.slice(0,12)):'—',closed?(snap&&last.hasta===end?`<button type="button" class="ax-link" data-ax-reopen="${esc(end)}">Reabrir</button>`:''):`<button type="button" class="ax-link" data-ax-close="${esc(end)}">Cerrar hasta aquí</button>`]});
 const hist=c.slice().reverse().slice(0,12).map(x=>[dateTxt(x.hasta),x.reabierto?`Reabierto · ${esc(x.motivoReapertura||'')}`:'Cerrado',dateTxt((x.cerradoEn||'').slice(0,10)),money(x.cifras?.netIncome||0),money(x.cifras?.equity||0)]);
 return sec(`Cierres de período · ${a.name}`,table(['Mes','Estado','Beneficio neto al cerrar','Huella','Acción'],rows,{num:[2],caption:'Cierres'}),{lead:'Un período cerrado no admite cambios en sus registros: cualquier corrección se registra como ajuste con fecha posterior o requiere reabrir con un motivo, que queda en el historial. Los cierres se guardan en la empresa activa.'})+(hist.length?sec('Cómo se presentaban los resultados al cerrar',table(['Cerrado hasta','Estado','Fecha del cierre','Beneficio neto del mes','Patrimonio'],hist,{num:[3,4],caption:'Historial de cierres'})):'');
}
function notas(M){
 const dict=table(['Métrica','Definición','Fórmula','Fuente','Granularidad','Unidad','Nulos','Agregación','Versión'],F.DICTIONARY.map(d=>[esc(d.name),esc(d.definition),esc(d.formula),esc(d.source),esc(d.granularity),esc(d.unit),esc(d.nulls),esc(d.aggregation),esc(d.version)]),{caption:'Diccionario de métricas'});
 const map=table(['Categoría de gasto','Línea del estado de resultados'],Object.entries(F.CATEGORY_MAP).map(([k,v])=>[esc(k),esc(F.ACCOUNTS[v].name)]),{caption:'Mapa de categorías'});
 const iss=M.book.issues;
 return sec('Bases de preparación',`<ol class="ax-method">${F.METHOD.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>`,{lead:`Motor financiero versión ${F.version}. Informe interno de gestión: no constituye estados financieros auditados ni certifica cumplimiento normativo.`})+
  sec('Diccionario de métricas',dict)+sec('Clasificación de gastos',map,{lead:'Las categorías no listadas se presentan en Generales y administrativos.'})+
  sec('Incidencias de datos',iss.length?table(['Empresa','Tipo','Registro','Detalle'],iss.slice(0,100).map(x=>[esc(M.cos.find(c=>c.id===x.company)?.name||x.company),esc(x.type),esc(x.ref),esc(x.detail)]),{caption:'Incidencias'}):empty('Sin incidencias: todos los registros se contabilizaron.'))+checksBlock(M);
}
function informes(M){return S.sub.informes==='notas'?notas(M):informe(M)}

/* ───────── Exportación ───────── */
function download(name,text,type){const blob=new Blob([text],{type});const a=doc.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;doc.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);}
const csv=rows=>'﻿'+rows.map(r=>r.map(v=>{const s=String(v??'');return /[",;\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}).join(';')).join('\n');
const dec=c=>(c/100).toFixed(2);
function exportData(kind){
 const M=MODEL;if(!M)return;const i=M.st.income,b=M.st.balance,f=M.st.cashFlow,tag=`${M.range.start}_${M.range.effectiveEnd}`;
 const incRows=()=>[['Estado de resultados','Período','Comparable'],...INCOME_LINES.map(([k,l,,s=1])=>[l,dec(i[k]*s),M.stP?dec(M.stP.income[k]*s):''])];
 const balRows=()=>[['Balance general','Cierre'],...Object.entries({Efectivo:b.cash,'Cuentas por cobrar':b.ar,Inventarios:b.inv,'Activos corrientes':b.currentAssets,'Propiedades y equipos':b.ppe,Intangibles:b.intangibles,'Activos totales':b.totalAssets,'Cuentas por pagar':b.ap,'ITBIS por pagar':b.taxPay,'Deuda corriente':b.debtCurrent,'Pasivos corrientes':b.currentLiabilities,'Deuda no corriente':b.debtNonCurrent,'Pasivos totales':b.totalLiabilities,'Capital aportado':b.capital,'Resultados acumulados':b.retained,'Participaciones no controladoras':b.nci,Patrimonio:b.equity,'Pasivos + patrimonio':b.liabilitiesAndEquity}).map(([k,v])=>[k,dec(v)])];
 const cfRows=()=>[['Flujo de efectivo','Importe'],['Efectivo inicial',dec(f.begin)],...f.lines.op.map(x=>[x[0],dec(x[1])]),['Flujo de operación',dec(f.operating)],...f.lines.inv.map(x=>[x[0],dec(x[1])]),['Flujo de inversión',dec(f.investing)],...f.lines.fin.map(x=>[x[0],dec(x[1])]),['Flujo de financiación',dec(f.financing)],['Efectivo final',dec(f.end)],['Flujo de caja libre',dec(f.freeCashFlow)]];
 if(kind==='consolidacion'){
  const {columns,rows}=consolidationTable(M);
  return download(`Oken_consolidacion_${tag}.csv`,csv([['Concepto (RD$)',...columns],...rows.map(([label,...amounts])=>[label,...amounts.map(dec)])]),'text/csv;charset=utf-8');
 }
 if(kind==='informe')return download(`Oken_informe_${tag}.csv`,csv([['Öken · Informe interno de gestión (no auditado)'],[`${M.range.start} a ${M.range.effectiveEnd}`],[],...incRows(),[],...balRows(),[],...cfRows(),[],['Conciliación','Diferencia'],...M.st.checks.map(c=>[c.name,dec(c.diff)])]),'text/csv;charset=utf-8');
 if(kind==='json')return download(`Oken_informe_${tag}.json`,JSON.stringify({formato:'oken-corporate-report',version:F.version,noAuditado:true,periodo:M.range,comparable:M.cmp,moneda:'DOP',unidad:'centimos',empresas:M.cos.map(c=>({id:c.id,nombre:c.name,participacion:c.participacion})),resultados:(({ebitda,...results})=>results)(i),balance:(({sections,...x})=>x)(b),flujo:f,patrimonio:M.st.equity,conciliaciones:M.st.checks,metricas:(({ebitdaMargin,...metrics})=>metrics)(M.metrics),metodologia:F.METHOD},null,2),'application/json');
}

/* ───────── Render ───────── */
const RENDER={consolidacion,rendimiento,mercado,informes};
function nav(){
 const top=`<nav class="ax-nav" aria-label="Secciones de Informes"><div class="ax-tabs" role="tablist">${secs().map(([id,l])=>`<button type="button" role="tab" id="ax-tab-${id}" aria-selected="${S.section===id}" aria-controls="ax-panel" tabindex="${S.section===id?0:-1}" data-ax-sec="${id}">${esc(l)}</button>`).join('')}</div><label class="ax-f ax-nav-m"><span>Sección</span><select id="ax-sec-select">${secs().map(([id,l])=>`<option value="${id}"${S.section===id?' selected':''}>${esc(l)}</option>`).join('')}</select></label></nav>`;
 const cur=secs().find(x=>x[0]===S.section),subs=cur?.[2];
 const sub=subs?`<div class="ax-sub" role="group" aria-label="${esc(cur[1])}">${subs.map(([id,l])=>`<button type="button" aria-pressed="${S.sub[S.section]===id}" data-ax-sub="${id}">${esc(l)}</button>`).join('')}</div>`:'';
 return top+sub;
}
function render(root,rows){
 if(!root)return;
 const a=(()=>{try{return choraActive}catch(_){return{name:''}}})(),scope=window.OkenEnterprise?.scope?.()||'group';
 let body='',M=null;
 if(!secs().some(x=>x[0]===S.section))S.section=secs()[0][0];
 try{M=build(rows);body=M.cos.length?RENDER[S.section](M):empty('No hay empresas con datos en este alcance. Ajusta los filtros o registra operaciones.');}
 catch(err){console.error('Öken Analítica',err);body=`<p class="ax-empty">No se pudo calcular esta sección. Los datos no se modificaron. (${esc(err.message)})</p>`}
 const focus=doc.activeElement?.id;
 root.innerHTML=`<div class="ax-page${S.showFilters?' show-filters':''}"><header class="ax-head"><div><p class="ax-kicker">${scope==='group'?'Grupo':esc(a.name)} · Corporate Intelligence</p><h1>Informes</h1></div></header>${M?filterBar(M):''}${nav()}<div id="ax-panel" role="tabpanel" aria-labelledby="ax-tab-${S.section}">${body}</div><div class="ax-tip" role="tooltip" hidden></div></div>`;
 if(focus){const el=doc.getElementById(focus);if(el)el.focus();}
}

/* ───────── Eventos ───────── */
function financeTools(){
 const asOf=asOfDate();
 const previous=doc.querySelector('#oken-finance-tools');
 const opened=id=>previous?.querySelector('#'+id)?.open?' open':'';
 return `<div id="oken-finance-tools" class="ax-page space-top"><details id="oken-capital"${opened('oken-capital')}><summary>Movimientos de capital</summary>${corpForm(asOf)}</details><details id="oken-periods"${opened('oken-periods')}><summary>Cierres de período</summary>${cierres(asOf)}</details></div>`;
}
const rerender=()=>{try{window.OkenEnterprise?.renderIntel?.()}catch(e){console.error(e)}};
doc.addEventListener('click',async e=>{
 const t=e.target.closest('[data-ax-sec],[data-ax-sub],[data-ax-scope],[data-ax-co],[data-ax],[data-ax-go],[data-ax-export],[data-ax-close],[data-ax-reopen]');if(!t||!t.closest('#view-inteligencia, #oken-finance-tools'))return;
 const d=t.dataset;
 if(d.axSec){S.section=d.axSec;rerender();doc.getElementById('ax-tab-'+S.section)?.focus();return}
 if(d.axSub){S.sub[S.section]=d.axSub;rerender();return}
 if(d.axScope){window.OkenEnterprise?.setScope(d.axScope);MODEL=null;rerender();window.OkenNav?.render?.();return}
 if(d.axCo){const all=reg().companies.map(c=>c.id);let sel=S.selected?S.selected.slice():all.slice();sel=sel.includes(d.axCo)?sel.filter(x=>x!==d.axCo):[...sel,d.axCo];S.selected=sel.length===all.length||!sel.length?null:sel;rerender();return}
 if(d.axGo){const [s,sub]=d.axGo.split(':');S.section=s;if(sub)S.sub[s]=sub;rerender();doc.getElementById('ax-panel')?.scrollIntoView({block:'start'});return}
 if(d.axExport){exportData(d.axExport);return}
 if(d.ax==='all-cos'){S.selected=null;rerender();return}
 if(d.ax==='filters'){S.showFilters=!S.showFilters;rerender();doc.querySelector('#view-inteligencia [data-ax="filters"]')?.focus();return}
 if(d.ax==='print'){doc.body.classList.add('ax-printing');window.print();setTimeout(()=>doc.body.classList.remove('ax-printing'),300);return}
 if(d.axClose){await closePeriod(d.axClose);return}
 if(d.axReopen){const motivo=window.prompt('Motivo de la reapertura (queda en el historial):');if(!motivo||!motivo.trim())return;await change('Período reabierto','cierre',d.axReopen,()=>{const c=(state.cierres||[]).find(x=>x.hasta===d.axReopen&&!x.reabierto);if(!c)throw Error('Cierre no encontrado');c.reabierto=true;c.reabiertoEn=new Date().toISOString();c.motivoReapertura=motivo.trim()});MODEL=null;renderFinanzas();return}
});
doc.addEventListener('change',e=>{
 const t=e.target;if(!t.closest?.('#view-inteligencia, #oken-finance-tools'))return;
 const id=t.id;
 if(id==='ax-period'){S.period=t.value;if(t.value==='custom'&&!S.from){S.from=MODEL?.range.start||'';S.to=MODEL?.range.effectiveEnd||''}}
 else if(id==='ax-compare')S.compare=t.value;
 else if(id==='ax-macro'){S.macro=t.value;S.niche='ALL'}
 else if(id==='ax-niche')S.niche=t.value;
 else if(id==='ax-from')S.from=t.value;
 else if(id==='ax-to')S.to=t.value;

 else if(id==='ax-sec-select'){S.section=t.value}
 else if(id==='ax-corp-tipo'){syncCorpForm(t.form);return}
 else return;
 rerender();
});
function syncCorpForm(form){if(!form)return;const v=form.tipo.value;for(const el of form.querySelectorAll('[data-for]'))el.hidden=el.dataset.for!==v;}
doc.addEventListener('submit',async e=>{
 const form=e.target.closest('#oken-finance-tools [data-ax-form]');if(!form)return;e.preventDefault();
 try{
  if(form.dataset.axForm==='corp'){
   const tipo=form.tipo.value,fecha=form.fecha.value,monto=Number(form.monto.value),concepto=form.concepto.value.trim();
   if(!F.CORP_TYPES[tipo])throw Error('Tipo no válido');if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha))throw Error('Fecha no válida');if(!(monto>0)||!Number.isFinite(monto))throw Error('Importe mayor que cero');if(!concepto)throw Error('Indica el concepto');
   const rec={id:uid('FIN'),fecha,tipo,monto:Math.round(monto*100)/100,concepto,moneda:'DOP',registradoEn:new Date().toISOString()};
   if(tipo==='activo'){rec.vidaUtilMeses=Math.max(1,Math.round(Number(form.vida.value)||0));rec.clase=form.clase.value==='intangible'?'intangible':'ppe'}
   if(tipo==='prestamo'&&form.vencimiento.value)rec.vencimiento=form.vencimiento.value;
   if(tipo==='amortizacion'){if(!form.prestamo.value)throw Error('Selecciona el préstamo');rec.prestamoId=form.prestamo.value}
   const ok=await change(F.CORP_TYPES[tipo].label+' registrado','finanzas',rec.id,()=>{if(!Array.isArray(state.finanzasCorp))state.finanzasCorp=[];state.finanzasCorp.push(rec)});
   if(ok){MODEL=null;renderFinanzas();}
  }
 }catch(err){toast(err.message||'No se pudo guardar',true)}
});
/* Tooltip compartido (puntero y teclado). */
function showTip(el){const tipEl=doc.querySelector('#view-inteligencia .ax-tip');if(!tipEl)return;tipEl.textContent=el.dataset.tip;tipEl.hidden=false;const r=el.getBoundingClientRect(),pr=tipEl.parentElement.getBoundingClientRect();tipEl.style.left=Math.max(4,Math.min(pr.width-tipEl.offsetWidth-4,r.left-pr.left+r.width/2-tipEl.offsetWidth/2))+'px';tipEl.style.top=(r.top-pr.top-tipEl.offsetHeight-8)+'px';}
const hideTip=()=>{const t=doc.querySelector('#view-inteligencia .ax-tip');if(t)t.hidden=true};
doc.addEventListener('pointerover',e=>{const el=e.target.closest?.('#view-inteligencia [data-tip]');if(el)showTip(el);else hideTip()});
doc.addEventListener('focusin',e=>{const el=e.target.closest?.('#view-inteligencia [data-tip]');if(el)showTip(el);else hideTip()});
doc.addEventListener('keydown',e=>{if(e.key==='Escape')hideTip();const tab=e.target.closest?.('.ax-tabs [role=tab]');if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const all=[...tab.parentElement.querySelectorAll('[role=tab]')];let i=all.indexOf(tab);i=e.key==='Home'?0:e.key==='End'?all.length-1:(i+(e.key==='ArrowRight'?1:-1)+all.length)%all.length;all[i].click();});

/* ───────── Cierres de período: protección de registros cerrados ───────── */
function ledgerFingerprint(d,hasta){
 const L=F.companyLedger(d,{id:'x'},{asOf:hasta}).entries.filter(e=>e.date<=hasta).map(e=>[e.date,e.kind,e.src.type,e.src.id,e.lines]);
 const s=JSON.stringify(L);let h1=0x811c9dc5,h2=0;for(let i=0;i<s.length;i++){h1^=s.charCodeAt(i);h1=Math.imul(h1,16777619)>>>0;h2=(h2*31+s.charCodeAt(i))>>>0;}
 return h1.toString(16).padStart(8,'0')+h2.toString(16).padStart(8,'0')+'-'+L.length;
}
const closedThrough=d=>{const c=(d?.cierres||[]).filter(x=>!x.reabierto).sort((a,b)=>a.hasta<b.hasta?1:-1)[0];return c||null};
async function closePeriod(hasta){
 const last=closedThrough(state);if(last&&hasta<=last.hasta)return toast('Ese período ya está cerrado',true);
 if(!window.confirm(`¿Cerrar todos los registros hasta el ${dateTxt(hasta)}? Después solo podrán corregirse con ajustes posteriores o reabriendo con un motivo.`))return;
 const co={id:(()=>{try{return choraActive.id}catch(_){return 'base'}})(),data:state};
 const book=F.consolidate([co],[],{asOf:hasta});const from=hasta.slice(0,8)+'01';const st=F.statements(book,[co],{from,to:hasta});
 const ok=await change('Período cerrado hasta '+hasta,'cierre',hasta,()=>{if(!Array.isArray(state.cierres))state.cierres=[];state.cierres.push({id:uid('CIE'),hasta,cerradoEn:new Date().toISOString(),usuario:'Propietario',huella:ledgerFingerprint(state,hasta),version:F.version,cifras:{netRevenue:st.income.netRevenue,netIncome:st.income.netIncome,totalAssets:st.balance.totalAssets,equity:st.balance.equity,cash:st.balance.cash}})});
 if(ok){MODEL=null;renderFinanzas();}
}
/* Envuelve change(): si una operación altera asientos de un período cerrado, se revierte. */
if(typeof change==='function'){
 const base=change;
 change=function(action,kind,id,modifier){
  const guarded=function(){const c=closedThrough(state);const before=c?ledgerFingerprint(state,c.hasta):null;const r=modifier.apply(this,arguments);if(c&&kind!=='cierre'){const after=ledgerFingerprint(state,c.hasta);if(after!==before)throw Error(`Período cerrado hasta el ${dateTxt(c.hasta)}: registra la corrección como ajuste con fecha posterior o reabre el período.`)}return r};
  return base.call(this,action,kind,id,guarded);
 };
}

/* Los gráficos se redibujan al cambiar el ancho (rotación, panel lateral). */
let rzT=0,lastW=0;window.addEventListener('resize',()=>{clearTimeout(rzT);rzT=setTimeout(()=>{const w=CW();if(Math.abs(w-lastW)>40&&doc.querySelector('#view-inteligencia.active .ax-page')){lastW=w;rerender()}},200)});

window.OkenAnalytics=Object.freeze({render,financeTools,build:rows=>build(rows),groupBalances,state:S,sections:SECTIONS.map(x=>x[0]),risks,insights,forecast,ledgerFingerprint,reset(){MODEL=null}});
})();
