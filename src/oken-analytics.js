/* Öken 17 · Analítica avanzada — Corporate Intelligence
   Interfaz de lectura sobre OkenFinance (motor único). Ninguna fórmula financiera vive aquí: esta capa
   solo filtra, ordena, presenta y explica lo que devuelve el motor.
   Secciones: Panorama · Estados financieros · Consolidación · Rentabilidad y crecimiento ·
   Efectivo y capital · Comercial y mercado · Riesgos y escenarios · Inteligencia · Informes. */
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
const dTxt=v=>v===null||!Number.isFinite(v)?'—':new Intl.NumberFormat('es-DO',{maximumFractionDigits:0}).format(v)+' días';
const intTxt=v=>new Intl.NumberFormat('es-DO').format(v);
const MONTHS=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const mLabel=k=>{const [y,m]=k.split('-');return MONTHS[+m-1]+' '+y.slice(2)};
const dateTxt=iso=>{if(!iso)return '—';const [y,m,d]=iso.split('-');return `${+d} ${MONTHS[+m-1]} ${y}`};
const sevOrder={alta:0,media:1,baja:2,info:3};

/* ───────── Estado de la vista ───────── */
const SECTIONS=[
 ['panorama','Panorama',null],
 ['estados','Estados financieros',[['resultados','Resultados'],['balance','Situación patrimonial'],['flujo','Flujo de efectivo'],['patrimonio','Cambios en el patrimonio']]],
 ['consolidacion','Consolidación',null],
 ['rendimiento','Rentabilidad y crecimiento',[['rentabilidad','Rentabilidad'],['crecimiento','Crecimiento'],['eficiencia','Eficiencia operativa']]],
 ['capital','Efectivo y capital',[['liquidez','Liquidez y efectivo'],['asignacion','Asignación de capital']]],
 ['comercial','Comercial y mercado',[['comercial','Inteligencia comercial'],['mercado','Mercado y posicionamiento']]],
 ['escenarios','Riesgos y escenarios',[['riesgos','Riesgos'],['proyecciones','Proyecciones y escenarios']]],
 ['inteligencia','Inteligencia',null],
 ['informes','Informes',[['informe','Informe corporativo'],['cierres','Cierres de período'],['notas','Notas y metodología']]]
];
const S={section:'panorama',sub:{estados:'resultados',rendimiento:'rentabilidad',capital:'liquidez',comercial:'comercial',escenarios:'riesgos',informes:'informe'},
 period:'ytd',from:'',to:'',compare:'prev',selected:null,macro:'ALL',niche:'ALL',rate:12,report:'consolidado',showFilters:false};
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
function hbars(items,{fmt=moneyShort,max=null,label='Valor'}={}){
 if(!items.length)return '';const m=max??Math.max(1,...items.map(x=>Math.abs(x.value)));
 return `<ul class="ax-hb" aria-label="${esc(label)}">${items.map(x=>`<li><span class="ax-hb-l">${x.dot?`<i style="background:${x.dot}" aria-hidden="true"></i>`:''}${esc(x.label)}</span><span class="ax-hb-bar"><b class="${x.value<0?'is-neg':''}" style="width:${Math.max(1,Math.round(100*Math.abs(x.value)/m))}%;${x.dot&&x.value>=0?`background:${x.dot}`:''}"${tip(x.label+': '+fmt(x.value))}></b></span><span class="ax-hb-v">${fmt(x.value)}${x.extra?` <small>${x.extra}</small>`:''}</span></li>`).join('')}</ul>`;
}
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
/* Cascada: del ingreso neto al beneficio neto. */
function waterfall(steps,title){
 const W=CW(),H=230,L=12,R=12,T=16,B=46,n=steps.length;let run=0;const bars=[];
 for(const s of steps){if(s.total){bars.push({...s,from:0,to:s.value});run=s.value}else{bars.push({...s,from:run,to:run+s.value});run+=s.value}}
 let mx=Math.max(0,...bars.flatMap(b=>[b.from,b.to])),mn=Math.min(0,...bars.flatMap(b=>[b.from,b.to]));if(mx===mn)mx=1;
 const y=v=>T+(H-T-B)*(1-(v-mn)/(mx-mn)),step=(W-L-R)/n,bw=Math.min(54,step*.62);
 return `<figure class="ax-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}"><line x1="${L}" x2="${W-R}" y1="${y(0)}" y2="${y(0)}" class="ax-z"/>${bars.map((b,i)=>{const x=L+step*i+(step-bw)/2,top=Math.min(y(b.from),y(b.to)),h=Math.max(1,Math.abs(y(b.from)-y(b.to)));return `<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3" class="ax-wf ${b.total?'is-total':b.value<0?'is-down':'is-up'}"${tip(b.label+': '+money(b.value))}/>${step>=72||b.total?`<text x="${(x+bw/2).toFixed(1)}" y="${(top-4).toFixed(1)}" class="ax-wf-v" text-anchor="middle">${esc(moneyShort(b.value))}</text>`:''}<text x="${(x+bw/2).toFixed(1)}" y="${H-28+(step<72&&i%2?14:0)}" class="ax-xl" text-anchor="middle">${esc(b.short||b.label)}</text>`}).join('')}</svg><details class="ax-data"><summary>Ver datos</summary>${table(['Concepto','Importe'],steps.map(s=>[esc(s.label),money(s.value)]),{num:[1],caption:title})}</details></figure>`;
}
/* Treemap (franjas por orden de tamaño): composición de un total positivo. */
function treemap(items,title){
 const pos=items.filter(x=>x.value>0).sort((a,b)=>b.value-a.value),t=pos.reduce((a,x)=>a+x.value,0);if(!t)return empty('Sin valores positivos para componer.');
 /* Algoritmo de franjas alternas: divide el área restante en horizontal/vertical. */
 let x=0,y=0,w=100,h=100,left=t;const cells=[];
 pos.forEach((it,i)=>{const share=it.value/left;if(i===pos.length-1){cells.push({...it,x,y,w,h});return}if(w>=h){const cw=w*share;cells.push({...it,x,y,w:cw,h});x+=cw;w-=cw}else{const ch=h*share;cells.push({...it,x,y,w,h:ch});y+=ch;h-=ch}left-=it.value;});
 return `<figure class="ax-chart"><div class="ax-tm" role="img" aria-label="${esc(title)}">${cells.map(c=>`<div class="ax-tm-c" style="left:${c.x}%;top:${c.y}%;width:${c.w}%;height:${c.h}%;background:${c.dot||'var(--v1)'}"${tip(c.label+': '+money(c.value)+' · '+pctTxt(c.value/t*100))}>${c.w*c.h>(innerWidth<761?600:220)?`<span>${esc(c.label)}<i class="ax-tm-p">${pctTxt(c.value/t*100,0)}</i></span>`:''}</div>`).join('')}</div><details class="ax-data"><summary>Ver datos</summary>${table(['Elemento','Importe','Participación'],pos.map(c=>[esc(c.label),money(c.value),pctTxt(c.value/t*100)]),{num:[1,2],caption:title})}</details></figure>`;
}
/* Matriz crecimiento × margen (dispersión). Máximo tres colores por regla del sistema: aquí la identidad va en la etiqueta. */
function matrix(points,title,{xLabel,yLabel}){
 const P=points.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));if(!P.length)return empty('Sin empresas con crecimiento y margen calculables en el período.');
 const W=CW(),H=W<600?260:300,L=56,R=16,T=16,B=40;let xs=P.map(p=>p.x),ys=P.map(p=>p.y);let x0=Math.min(0,...xs),x1=Math.max(0,...xs),y0=Math.min(0,...ys),y1=Math.max(0,...ys);if(x0===x1)x1+=1;if(y0===y1)y1+=1;
 const px=v=>L+(W-L-R)*(v-x0)/(x1-x0),py=v=>T+(H-T-B)*(1-(v-y0)/(y1-y0));
 return `<figure class="ax-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}"><line x1="${px(0)}" x2="${px(0)}" y1="${T}" y2="${H-B}" class="ax-z"/><line x1="${L}" x2="${W-R}" y1="${py(0)}" y2="${py(0)}" class="ax-z"/><text x="${W-R}" y="${H-10}" class="ax-xl" text-anchor="end">${esc(xLabel)} →</text><text x="${L+4}" y="${T+10}" class="ax-xl">↑ ${esc(yLabel)}</text>${P.map(p=>`<circle cx="${px(p.x).toFixed(1)}" cy="${py(p.y).toFixed(1)}" r="${Math.max(5,Math.min(18,p.r||6)).toFixed(1)}" class="ax-dot" style="fill:${p.dot}"${tip(p.label+' · '+xLabel+': '+pctTxt(p.x)+' · '+yLabel+': '+pctTxt(p.y))}/><text x="${(px(p.x)+10).toFixed(1)}" y="${(py(p.y)+4).toFixed(1)}" class="ax-dl">${esc(p.label)}</text>`).join('')}</svg><details class="ax-data"><summary>Ver datos</summary>${table(['Empresa',xLabel,yLabel],P.map(p=>[esc(p.label),pctTxt(p.x),pctTxt(p.y)]),{num:[1,2],caption:title})}</details></figure>`;
}
/* Mapa de calor: filas × meses, escala divergente (azul crece, rojo cae, gris sin cambio). */
function heatmap(rows,months,title,{fmt=pctTxt}={}){
 const all=rows.flatMap(r=>r.values).filter(Number.isFinite),m=Math.max(1,...all.map(Math.abs));
 const cell=v=>{if(!Number.isFinite(v))return `<td class="ax-hm-na">—</td>`;const k=Math.min(1,Math.abs(v)/m);return `<td style="--k:${(k*0.85+0.08).toFixed(2)}" class="${v>=0?'ax-hm-p':'ax-hm-n'}"${tip(fmt(v))}><span>${fmt(v)}</span></td>`};
 return `<div class="ax-tw" role="region" tabindex="0" aria-label="${esc(title)}"><table class="ax-hm has-sticky"><caption class="ax-sr">${esc(title)}</caption><thead><tr><th scope="col">Empresa</th>${months.map(x=>`<th scope="col">${mLabel(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr><th scope="row">${esc(r.label)}</th>${r.values.map(cell).join('')}</tr>`).join('')}</tbody></table></div>`;
}
/* Pareto: participación individual (barras) y acumulada (línea), ambas en %. */
function paretoChart(items,title){
 const P=F.pareto(items).slice(0,20);if(!P.length)return empty('Sin valores.');
 const W=CW(),H=220,L=40,R=12,T=12,B=30,n=P.length,step=(W-L-R)/n,bw=Math.max(4,step*.6),y=v=>T+(H-T-B)*(1-v/100);
 return `<figure class="ax-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}"><line x1="${L}" x2="${W-R}" y1="${y(80)}" y2="${y(80)}" class="ax-g80"/><text x="${L-4}" y="${y(80)+4}" class="ax-yl" text-anchor="end">80 %</text>${P.map((p,i)=>`<rect x="${(L+step*i+(step-bw)/2).toFixed(1)}" y="${y(p.share).toFixed(1)}" width="${bw.toFixed(1)}" height="${(y(0)-y(p.share)).toFixed(1)}" rx="3" class="ax-bar"${tip(p.label+': '+pctTxt(p.share)+' · acumulado '+pctTxt(p.cumulative))}/>`).join('')}<path d="${P.map((p,i)=>`${i?'L':'M'}${(L+step*i+step/2).toFixed(1)} ${y(p.cumulative).toFixed(1)}`).join('')}" class="ax-line"/></svg><figcaption><span class="ax-k ax-k-bar">Participación</span><span class="ax-k ax-k-line">Acumulado</span></figcaption><details class="ax-data"><summary>Ver datos</summary>${table(['Elemento','Importe','Participación','Acumulado'],P.map(p=>[esc(p.label),money(p.value),pctTxt(p.share),pctTxt(p.cumulative)]),{num:[1,2,3],caption:title})}</details></figure>`;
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
 const chips=scope==='group'?`<div class="ax-cos" role="group" aria-label="Empresas incluidas">${all.map((c,i)=>{const on=!S.selected||S.selected.includes(c.id);return `<button type="button" class="ax-chip" aria-pressed="${on}" data-ax-co="${esc(c.id)}"><i style="background:${color(i)}" aria-hidden="true"></i>${esc(c.name)}</button>`}).join('')}${S.selected?`<button type="button" class="ax-link" data-ax="all-cos">Todas</button>`:''}</div>`:'';
 return `<div class="ax-filters" role="search" aria-label="Filtros de análisis">
  <div class="ax-scope" role="group" aria-label="Alcance"><button type="button" data-ax-scope="group" aria-pressed="${scope==='group'}">Grupo</button><button type="button" data-ax-scope="company" aria-pressed="${scope==='company'}">${esc(a.name||'Empresa')}</button></div>
  <label class="ax-f"><span>Período</span><select id="ax-period">${per}</select></label>
  ${S.period==='custom'?`<label class="ax-f"><span>Desde</span><input type="date" id="ax-from" value="${esc(S.from||M.range.start)}"></label><label class="ax-f"><span>Hasta</span><input type="date" id="ax-to" value="${esc(S.to||M.range.end)}"></label>`:''}
  <label class="ax-f"><span>Comparar con</span><select id="ax-compare"><option value="prev"${S.compare==='prev'?' selected':''}>Período anterior</option><option value="yoy"${S.compare==='yoy'?' selected':''}>Mismo período del año anterior</option></select></label>
  ${scope==='group'?`<label class="ax-f"><span>Mercado</span><select id="ax-macro">${macroOpts}</select></label><label class="ax-f"><span>Nicho</span><select id="ax-niche">${nicheOpts}</select></label>`:''}
  <label class="ax-f"><span>Moneda</span><select id="ax-currency" aria-describedby="ax-cur-note"><option>RD$ · moneda funcional</option></select></label>
 </div>${chips}<p class="ax-range"><strong>${esc(rangeTxt)}</strong> <span>${esc(cmpTxt)}</span> · ${intTxt(M.cos.length)} ${M.cos.length===1?'empresa':'empresas'} con datos${M.links.length?` · ${intTxt(M.links.length)} vínculo${M.links.length===1?'':'s'} intragrupo`:''}<span id="ax-cur-note" class="ax-sr">Todas las empresas registran en RD$; no hay importes en otras monedas que convertir.</span></p>`;
}

/* ───────── 1 · Panorama ───────── */
function narrative(M){
 const i=M.st.income,p=M.stP?.income,cf=M.st.cashFlow,b=M.st.balance;
 const parts=[];
 const g=p?F.growth(i.netRevenue,p.netRevenue):null;
 parts.push(`Ingresos netos de <strong>${money(i.netRevenue)}</strong>${g?.value!=null?` (${g.value>=0?'+':'−'}${pctTxt(Math.abs(g.value))} ${S.compare==='yoy'?'interanual':'frente al período anterior'})`:''}`);
 parts.push(`beneficio neto de <strong>${money(i.netIncome)}</strong>${F.pct(i.netIncome,i.netRevenue)!=null?` (margen ${pctTxt(F.pct(i.netIncome,i.netRevenue))})`:''}`);
 parts.push(`flujo operativo de <strong>${money(cf.operating)}</strong> y efectivo al cierre de <strong>${money(b.cash)}</strong>`);
 let s=parts[0]+', '+parts[1]+' y '+parts[2]+'.';
 if(M.per.length>1){const top=M.per.slice().sort((a,b)=>b.st.income.netRevenue-a.st.income.netRevenue)[0],sh=F.share(top.st.income.netRevenue,M.per.reduce((a,x)=>a+Math.max(0,x.st.income.netRevenue),0));const best=M.per.slice().sort((a,b)=>b.st.income.netIncome-a.st.income.netIncome)[0];s+=` ${esc(top.co.name)} aporta ${pctTxt(sh)} de los ingresos${best.co.id!==top.co.id?`, pero el mayor beneficio lo genera ${esc(best.co.name)} (${money(best.st.income.netIncome)})`:''}.`;}
 if(i.netIncome>0&&cf.operating<0)s+=' El beneficio contable no se está convirtiendo en efectivo.';
 return s;
}
function headline(M){
 const i=M.st.income,p=M.stP?.income,cf=M.st.cashFlow,pc=M.stP?.cashFlow;
 const f=(l,v,pv,o={})=>`<div class="ax-fig"><span>${l}</span><strong class="${v<0?'is-neg':''}">${money(v)}</strong>${pv!==undefined?delta(v,pv,o):''}</div>`;
 return `<div class="ax-figs">${f('Ingresos netos',i.netRevenue,p?.netRevenue)}${f('Beneficio neto',i.netIncome,p?.netIncome)}${f('Flujo operativo',cf.operating,pc?.operating)}${f('Efectivo al cierre',M.st.balance.cash,M.stP?.balance.cash)}</div>`;
}
function wfSteps(i){return[{label:'Ingresos netos',short:'Ingresos',value:i.netRevenue,total:true},{label:'Costos directos',short:'Costos',value:-i.directCosts},{label:'Ventas y marketing',short:'V. y mkt',value:-i.sm},{label:'Generales y administrativos',short:'Generales',value:-i.ga},...(i.rd?[{label:'Investigación y desarrollo',short:'I+D',value:-i.rd}]:[]),{label:'Depreciación y amortización',short:'D&A',value:-i.da},{label:'Resultado financiero y otros',short:'Financ.',value:i.finIncome-i.finExpense+i.other},{label:'Impuesto sobre la renta',short:'Impuestos',value:-i.tax},{label:'Beneficio neto',short:'Beneficio',value:i.netIncome,total:true}];}
function panorama(M){
 const months=lastMonths(M.asOf,13),ser=monthly(M,months);
 const per=M.per.slice().sort((a,b)=>b.st.income.netRevenue-a.st.income.netRevenue);
 const totRev=per.reduce((a,x)=>a+Math.max(0,x.st.income.netRevenue),0);
 const conc=F.hhi(per.map(x=>x.st.income.netRevenue));
 const contrib=M.cos.length>1?sec('Contribución por empresa',`<div class="ax-two"><div><h3 class="ax-h3">Ingresos netos</h3>${hbars(per.map(x=>({label:x.co.name,value:x.st.income.netRevenue,dot:colorOf(x.co.id),extra:pctTxt(F.share(x.st.income.netRevenue,totRev))})),{label:'Ingresos netos por empresa'})}</div><div><h3 class="ax-h3">Beneficio neto</h3>${hbars(per.slice().sort((a,b)=>b.st.income.netIncome-a.st.income.netIncome).map(x=>({label:x.co.name,value:x.st.income.netIncome,dot:colorOf(x.co.id)})),{label:'Beneficio neto por empresa'})}</div></div>`,{lead:`Concentración de ingresos (HHI): <strong>${conc??'—'}</strong>${conc!=null?` · ${conc>2500?'alta':conc>1500?'moderada':'baja'}`:''}. Haz clic en una empresa del filtro superior para aislarla.`,aside:`<button type="button" class="ax-link" data-ax-go="consolidacion">Ver consolidación</button>`}):'';
 const comp=M.cos.length>1?sec('Composición del grupo',treemap(per.map(x=>({label:x.co.name,value:x.st.income.netRevenue,dot:colorOf(x.co.id)})),'Composición de ingresos netos por empresa'),{lead:'Peso de cada empresa en los ingresos netos del período.'}):'';
 const inicio=M.st.cashFlow.lines.op.find(x=>x[0]==='Cobros a clientes')?.[1]||0;
 return `<p class="ax-lede">${narrative(M)}</p>${headline(M)}
 ${sec('Evolución de 13 meses',chart(months,{bars:{label:'Ingresos netos',values:ser.map(x=>x.i.netRevenue)},line:{label:'Beneficio neto',values:ser.map(x=>x.i.netIncome)},title:'Ingresos netos y beneficio neto por mes'}),{lead:'Devengado: ventas en su fecha, gastos en su fecha. El mes en curso está incompleto.'})}
 <div class="ax-cols">${sec('Del ingreso al beneficio',waterfall(wfSteps(M.st.income),'Cascada del estado de resultados'),{aside:`<button type="button" class="ax-link" data-ax-go="estados:resultados">Ver estado de resultados</button>`})}</div>
 ${contrib}${comp}
 ${note(`Inicio muestra <strong>cobros</strong> (efectivo recibido) y gastos pagados; aquí se analiza por <strong>devengo</strong>. Conciliación: cobros a clientes del flujo de efectivo = ${money(inicio)}${M.links.length?' (sin cobros intragrupo, que se eliminan)':''}.`)}`;
}

/* ───────── 2 · Estados financieros ───────── */
const ACC_DRILL={revenueGross:['revGross'],shipping:['ship'],discounts:['disc'],returns:['ret'],salesTax:['salesTax'],icElim:['icElim'],cogs:['cogs'],shrink:['shrink'],rd:['rd'],sm:['sm'],ga:['ga'],da:['da'],finIncome:['finInc'],finExpense:['finExp'],other:['other'],tax:['incTax'],
 cash:['cash'],ar:['ar','arIc'],inv:['inv'],ppe:['ppe','ppeDep'],intangibles:['intang','intangAm'],ap:['ap','apIc'],taxPay:['taxPay'],debt:['debt'],capital:['capital'],distributions:['dist']};
function stmtRows(lines,cur,prev,{drill=true,balance=false}={}){
 return lines.map(([key,label,kind,sign=1])=>{
  if(kind==='head')return Object.assign([`<span class="ax-st-head">${esc(label)}</span>`,'','',''],{_cls:'is-head'});
  const v=cur[key]*sign,pv=prev?prev[key]*sign:null;
  const lab=drill&&ACC_DRILL[key]?`<button type="button" class="ax-drill" data-ax-drill="${key}" data-ax-bal="${balance?1:0}">${esc(label)}</button>`:esc(label);
  const g=pv===null?null:F.growth(Math.abs(v)===v?v:v,pv);
  return Object.assign([lab,money(v),pv===null?'—':money(pv),pv===null?'—':money(v-pv)+(g&&g.value!==null?` <small>${pctTxt(g.value)}</small>`:'')],{_cls:kind==='total'?'is-total':kind==='sub'?'is-sub':kind==='neg'?'':''});
 });
}
const INCOME_LINES=[['revenueGross','Ingresos brutos'],['shipping','Ingresos por envíos'],['discounts','Descuentos','',-1],['returns','Devoluciones','',-1],['salesTax','ITBIS incluido en el precio','',-1],['icElim','Eliminaciones intragrupo','',-1],['netRevenue','Ingresos netos','sub'],['cogs','Costo de ventas (FIFO)','',-1],['shrink','Mermas y ajustes de inventario','',-1],['grossProfit','Beneficio bruto','sub'],['rd','Investigación y desarrollo','',-1],['sm','Ventas y marketing','',-1],['ga','Generales y administrativos','',-1],['ebitda','EBITDA','sub'],['da','Depreciación y amortización','',-1],['ebit','Resultado operativo (EBIT)','sub'],['finIncome','Ingresos financieros'],['finExpense','Gastos financieros','',-1],['other','Otros resultados'],['ebt','Beneficio antes de impuestos','sub'],['tax','Impuesto sobre la renta','',-1],['netIncome','Beneficio neto','total']];
function incomeLines(i){return INCOME_LINES.filter(([k])=>!(['shipping','icElim','rd','salesTax','shrink','finIncome','other'].includes(k))||i[k]!==0)}
function statementIncome(M){
 const i=M.st.income,p=M.stP?.income;
 const lines=incomeLines(i).concat(i.nciIncome?[['nciIncome','Atribuible a participaciones no controladoras'],['netIncomeOwners','Atribuible a los propietarios','total']]:[]);
 const m=M.metrics,mp=M.metricsP;
 const ratios=table(['Indicador','Actual','Comparable','Variación'],[['Margen bruto',m.grossMargin,mp?.grossMargin],['Margen EBITDA',m.ebitdaMargin,mp?.ebitdaMargin],['Margen operativo',m.operatingMargin,mp?.operatingMargin],['Margen neto',m.netMargin,mp?.netMargin]].map(([l,a,b])=>[l,pctTxt(a),pctTxt(b),a!=null&&b!=null?delta(a,b,{unit:'pp'}):'—']),{num:[1,2,3],caption:'Márgenes'});
 return sec('Estado de resultados',table(['Concepto',M.range.complete?'Período':'Período (en curso)','Comparable','Variación'],stmtRows(lines,i,p),{num:[1,2,3],caption:'Estado de resultados',cls:'ax-st'}),{lead:'Haz clic en una línea para ver los registros que la originan.',aside:exportBtn('resultados')})+sec('Márgenes',ratios)+checksBlock(M);
}
function statementBalance(M){
 const b=M.st.balance,bp=M.stP?.balance;
 const L=[['','Activos','head'],['cash','Efectivo y equivalentes'],['ar','Cuentas por cobrar'],['inv','Inventarios'],['currentAssets','Activos corrientes','sub'],['ppe','Propiedades y equipos (neto)'],['intangibles','Activos intangibles (neto)'],['nonCurrentAssets','Activos no corrientes','sub'],['totalAssets','Activos totales','total'],['','Pasivos','head'],['ap','Cuentas por pagar'],['taxPay','ITBIS por pagar'],['debtCurrent','Obligaciones financieras corrientes'],['currentLiabilities','Pasivos corrientes','sub'],['debtNonCurrent','Obligaciones financieras no corrientes'],['nonCurrentLiabilities','Pasivos no corrientes','sub'],['totalLiabilities','Pasivos totales','total'],['','Patrimonio','head'],['capital','Capital aportado'],['retained','Resultados acumulados'],...(b.nci?[['equityOwners','Patrimonio atribuible a los propietarios','sub'],['nci','Participaciones no controladoras']]:[]),['equity','Patrimonio','sub'],['liabilitiesAndEquity','Pasivos + Patrimonio','total']];
 const m=M.metrics;
 const ratios=table(['Indicador','Valor','Lectura'],[['Capital de trabajo',money(m.workingCapital),m.workingCapital<0?'Negativo: los pasivos corrientes superan a los activos corrientes':'Positivo'],['Razón corriente',xTxt(m.currentRatio),m.currentRatio==null?'Sin pasivos corrientes':m.currentRatio<1?'Por debajo de 1':'Cubre los pasivos corrientes'],['Prueba ácida',xTxt(m.quickRatio),'Sin contar inventarios'],['Deuda / patrimonio',xTxt(m.debtToEquity),'Apalancamiento financiero'],['Patrimonio / activos',pctTxt(m.equityRatio),'Autonomía financiera']].map(r=>[r[0],r[1],esc(r[2])]),{num:[1],caption:'Indicadores de balance'});
 return sec(`Situación patrimonial al ${dateTxt(M.range.effectiveEnd)}`,table(['Concepto','Cierre','Comparable','Variación'],stmtRows(L.map(x=>x[0]?x:['_','',x[2]].map((v,i)=>i===1?x[1]:v)),b,bp,{balance:true}),{num:[1,2,3],caption:'Balance general',cls:'ax-st'}),{lead:`Activos ${money(b.totalAssets)} = Pasivos ${money(b.totalLiabilities)} + Patrimonio ${money(b.equity)} · diferencia ${money(b.difference)}.`,aside:exportBtn('balance')})+sec('Indicadores de balance',ratios);
}
function statementCash(M){
 const f=M.st.cashFlow,fp=M.stP?.cashFlow;
 const row=(l,v,pv,cls='')=>Object.assign([esc(l),money(v),pv==null?'—':money(pv),pv==null?'—':money(v-pv)],{_cls:cls});
 const sub=(k,label)=>{const pm=new Map(fp?.lines[k]||[]);const keys=[...new Set([...f.lines[k].map(x=>x[0]),...(fp?.lines[k]||[]).map(x=>x[0])])];return keys.map(x=>row(x,(f.lines[k].find(y=>y[0]===x)||[0,0])[1],fp?(pm.get(x)||0):null))};
 const rows=[row('Efectivo al inicio',f.begin,fp?.begin,'is-sub'),Object.assign(['<span class="ax-st-head">Actividades de operación</span>','','',''],{_cls:'is-head'}),...sub('op'),row('Flujo de operación',f.operating,fp?.operating,'is-sub'),Object.assign(['<span class="ax-st-head">Actividades de inversión</span>','','',''],{_cls:'is-head'}),...sub('inv'),row('Flujo de inversión',f.investing,fp?.investing,'is-sub'),Object.assign(['<span class="ax-st-head">Actividades de financiación</span>','','',''],{_cls:'is-head'}),...sub('fin'),row('Flujo de financiación',f.financing,fp?.financing,'is-sub'),row('Efecto cambiario',f.fx,fp?.fx),row('Variación del efectivo',f.change,fp?.change,'is-sub'),row('Efectivo al cierre',f.end,fp?.end,'is-total'),row('CAPEX',f.capex,fp?.capex),row('Flujo de caja libre (operación − CAPEX)',f.freeCashFlow,fp?.freeCashFlow,'is-total')];
 const ind=M.st.indirect;
 return sec('Estado de flujo de efectivo',table(['Concepto','Período','Comparable','Variación'],rows,{num:[1,2,3],caption:'Flujo de efectivo (método directo)',cls:'ax-st'}),{lead:'Método directo a partir de los movimientos de efectivo registrados. Efecto cambiario: 0, todas las operaciones están en RD$.',aside:exportBtn('flujo')})+
  sec('Conciliación con el resultado (método indirecto)',table(['Partida','Importe'],[...ind.rows.map(r=>[esc(r[0]),money(r[1])]),Object.assign(['Flujo de operación',money(ind.total)],{_cls:'is-total'})],{num:[1],caption:'Método indirecto'}),{lead:'Beneficio no es efectivo: esta tabla explica la diferencia.'});
}
function statementEquity(M){
 const q=M.st.equity;
 const rows=[['Patrimonio al inicio',q.open],['Aportes de capital',q.contributions],['Distribuciones a propietarios',-q.distributions],['Beneficio neto del período',q.netIncome],['Patrimonio al cierre',q.close]].map(([l,v],i,a)=>Object.assign([esc(l),money(v)],{_cls:i===a.length-1?'is-total':i===0?'is-sub':''}));
 const nci=M.st.balance.nci?sec('Participaciones no controladoras',table(['Concepto','Importe'],[['Al inicio',money(q.nciOpen)],['Al cierre',money(q.nciClose)],['Resultado atribuido en el período',money(M.st.income.nciIncome)]],{num:[1],caption:'Participaciones no controladoras'})):'';
 return sec('Estado de cambios en el patrimonio',table(['Movimiento','Importe'],rows,{num:[1],caption:'Cambios en el patrimonio'}),{lead:`Capital aportado al cierre ${money(M.st.balance.capital)} · resultados acumulados ${money(M.st.balance.retained)}.`})+nci;
}
function checksBlock(M){
 const c=M.st.checks;const ok=c.every(x=>x.ok);
 return sec('Conciliaciones automáticas',`<ul class="ax-checks">${c.map(x=>`<li class="${x.ok?'is-ok':'is-bad'}"><span aria-hidden="true">${x.ok?'✓':'!'}</span>${esc(x.name)} <strong>${x.ok?'RD$ 0,00':'diferencia '+money(x.diff)}</strong></li>`).join('')}</ul>`,{lead:ok?'Todos los estados cuadran entre sí al céntimo.':'Hay diferencias: revisa las incidencias de datos en Informes › Notas.'});
}
const exportBtn=k=>`<button type="button" class="ax-link" data-ax-export="${k}">Descargar CSV</button>`;
function estados(M){const s=S.sub.estados;return s==='balance'?statementBalance(M):s==='flujo'?statementCash(M):s==='patrimonio'?statementEquity(M):statementIncome(M)}

/* ───────── 3 · Consolidación ───────── */
function consolidacion(M){
 const scope=window.OkenEnterprise?.scope?.()||'group';
 if(scope==='company'||M.cos.length<2)return empty('La consolidación necesita al menos dos empresas en el alcance. Cambia a «Grupo».')+participationEditor(M);
 const per=M.per;
 const sumOf=f=>per.reduce((a,x)=>a+f(x.st),0);
 const keys=[['Ingresos netos',s=>s.income.netRevenue],['Beneficio bruto',s=>s.income.grossProfit],['EBIT',s=>s.income.ebit],['Beneficio neto',s=>s.income.netIncome],['Activos totales',s=>s.balance.totalAssets],['Pasivos totales',s=>s.balance.totalLiabilities],['Patrimonio',s=>s.balance.equity],['Efectivo',s=>s.balance.cash]];
 const cols=['Concepto',...per.map(x=>x.co.name),'Suma','Eliminaciones','Consolidado'];
 const rows=keys.map(([l,f])=>{const sum=sumOf(f),cons=f(M.st);return[esc(l),...per.map(x=>money(f(x.st))),money(sum),money(cons-sum),`<strong>${money(cons)}</strong>`]});
 const el=M.book.eliminations;
 const elTot=el.reduce((a,x)=>({r:a.r+x.revenue,c:a.c+x.cost,u:a.u+x.unrealized}),{r:0,c:0,u:0});
 const nameOf=id=>M.cos.find(c=>c.id===id)?.name||id;
 const inRange=el.filter(x=>x.date>=M.range.start&&x.date<=M.range.effectiveEnd);
 const elims=inRange.length?table(['Venta','Fecha','Vendedor → comprador','Ingreso eliminado','Costo','Beneficio no realizado'],inRange.slice(0,50).map(x=>[esc(x.sale),dateTxt(x.date),esc(nameOf(x.seller)+' → '+nameOf(x.buyer)),money(x.revenue),money(x.cost),money(x.unrealized)]),{num:[3,4,5],caption:'Operaciones intragrupo eliminadas'}):empty('No hay ventas intragrupo en el período.');
 return `<p class="ax-lede">El grupo no es la suma de sus empresas: se eliminan las ventas, costos, saldos y cobros entre ellas, y el beneficio que todavía no se ha realizado fuera del grupo.</p>
 ${sec('De la suma de empresas al consolidado',table(cols,rows,{num:cols.map((_,i)=>i).slice(1),caption:'Consolidación'}),{lead:'Columnas individuales antes de eliminaciones. Eliminaciones = consolidado − suma.',aside:exportBtn('consolidacion')})}
 ${sec('Operaciones intragrupo',elims,{lead:`Desde el inicio: ingresos eliminados ${money(elTot.r)}, costo ${money(elTot.c)}, beneficio no realizado ${money(elTot.u)}. Cuando el comprador no registró la compra, Öken genera su asiento espejo (inventario a precio intragrupo y cuenta por pagar) para no duplicar ni perder saldos.`})}
 ${linkEditor(M)}${participationEditor(M)}
 ${note('Gastos corporativos compartidos: Öken no los reparte automáticamente; regístralos en la empresa que los paga. Monedas: todas las empresas operan en RD$, sin conversión.')}`;
}
function linkEditor(M){
 const r=M.r,opts=M.cos.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
 const current=M.links.map(l=>{const s=M.cos.find(c=>c.id===l.seller),cl=(s?.data?.clientes||[]).find(x=>x.id===l.clienteId);return[esc(s?.name||l.seller),esc(cl?.nombre||l.clienteId),esc(M.cos.find(c=>c.id===l.buyer)?.name||l.buyer),l.source==='registro'?`<button type="button" class="ax-link" data-ax-unlink="${esc(l.seller+'|'+l.clienteId)}">Quitar</button>`:'Definido en el cliente']});
 const clientOpts=M.cos.flatMap(c=>(c.data?.clientes||[]).map(cl=>`<option value="${esc(c.id+'|'+cl.id)}">${esc(c.name)} · ${esc(cl.nombre)}</option>`)).join('');
 return sec('Vínculos intragrupo',`${current.length?table(['Vendedor','Cliente','Es la empresa'],current.map(r=>r.slice(0,3).concat([r[3]])),{caption:'Vínculos intragrupo'}).replace('<th scope="col">Es la empresa</th>','<th scope="col">Es la empresa</th><th scope="col">Acción</th>'):empty('No hay clientes vinculados a empresas del grupo.')}
  <form class="ax-form" data-ax-form="link"><label><span>Cliente de una empresa</span><select name="client" required>${clientOpts}</select></label><label><span>Corresponde a la empresa</span><select name="buyer" required>${opts}</select></label><button type="submit" class="ax-btn">Vincular</button></form>`,{lead:'Un cliente que es otra empresa del grupo convierte sus compras en operaciones intragrupo.'});
}
function participationEditor(M){
 const r=M.r;
 return sec('Participación del grupo en cada empresa',`<form class="ax-form ax-own" data-ax-form="own">${r.companies.map(c=>`<label><span>${esc(c.name)}</span><span class="ax-pct"><input type="number" name="${esc(c.id)}" min="1" max="100" step="0.01" value="${esc(c.participacion??100)}" aria-label="Participación en ${esc(c.name)} (%)"> %</span></label>`).join('')}<button type="submit" class="ax-btn">Guardar participaciones</button></form>`,{lead:'Con menos del 100 %, la parte de los otros socios se presenta como participación no controladora en resultados y patrimonio.'});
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
 const rows=per.map(x=>{const i=x.st.income,m=x.m;return[`<span class="ax-dotl"><i style="background:${colorOf(x.co.id)}"></i>${esc(x.co.name)}</span>`,money(i.netRevenue),pctTxt(m.grossMargin),pctTxt(m.operatingMargin),pctTxt(m.netMargin),pctTxt(m.ebitdaMargin),pctTxt(m.roa),pctTxt(m.roe),pctTxt(m.roic),m.breakEvenRevenue==null?'—':money(m.breakEvenRevenue)]});
 const g=M.metrics;
 const foot=['Grupo',money(M.st.income.netRevenue),pctTxt(g.grossMargin),pctTxt(g.operatingMargin),pctTxt(g.netMargin),pctTxt(g.ebitdaMargin),pctTxt(g.roa),pctTxt(g.roe),pctTxt(g.roic),g.breakEvenRevenue==null?'—':money(g.breakEvenRevenue)];
 const pts=per.map(x=>({label:x.co.name,x:x.prev?F.growth(x.st.income.netRevenue,x.prev.income.netRevenue).value:null,y:x.m.operatingMargin,dot:colorOf(x.co.id),r:4+Math.sqrt(Math.max(0,x.st.income.netRevenue)/Math.max(1,M.st.income.netRevenue))*14}));
 const lines=productLines(M,M.range.start,M.range.effectiveEnd).map(p=>({...p,gp:p.revenue-p.cost,mg:p.revenue?100*(p.revenue-p.cost)/p.revenue:null}));
 const topRev=lines.slice().sort((a,b)=>b.revenue-a.revenue).slice(0,10);
 const nm=n=>M.cos.find(c=>c.id===n)?.name||'';
 const prodTbl=table(['Producto','Empresa','Ingresos','Beneficio bruto','Margen'],topRev.map(p=>[esc(p.name),esc(nm(p.company)),money(p.revenue),money(p.gp),pctTxt(p.mg)]),{num:[2,3,4],caption:'Productos por ingresos'});
 const lowM=lines.filter(p=>p.revenue>0).sort((a,b)=>a.mg-b.mg).slice(0,5);
 /* Rentabilidad por cliente y por centro de costos (categoría de gasto). */
 const cli=new Map();for(const co of M.cos)for(const v of co.data.ventas||[]){if(v.estado==='Anulada'||!v.clienteId||v.fecha<M.range.start||v.fecha>M.range.effectiveEnd)continue;const k=co.id+'|'+v.clienteId;const e=cli.get(k)||{name:v.cliente||'Cliente',co:co.id,rev:0,gp:0,n:0};e.rev+=U.C(v.total)-U.C(v.costoEnvio);e.gp+=U.C(v.total)-U.C(v.costoEnvio)-U.C(v.costo_fifo);e.n++;cli.set(k,e);}
 const cliRows=[...cli.values()].sort((a,b)=>b.gp-a.gp).slice(0,8).map(c=>[esc(c.name),esc(nm(c.co)),intTxt(c.n),money(c.rev),money(c.gp)]);
 const centers=new Map();for(const e of M.book.entries){if(e.src.type!=='egreso'||e.date<M.range.start||e.date>M.range.effectiveEnd)continue;const k=e.src.categoria||'Sin categoría';centers.set(k,(centers.get(k)||0)-e.lines.find(l=>l[0]==='cash')[1]);}
 return `${sec('Rentabilidad por empresa',table(['Empresa','Ingresos netos','Margen bruto','Margen operativo','Margen neto','Margen EBITDA','ROA','ROE','ROIC','Punto de equilibrio'],rows,{num:[1,2,3,4,5,6,7,8,9],caption:'Rentabilidad por empresa',foot}),{lead:'Márgenes del grupo = cocientes de las sumas consolidadas, nunca promedios de porcentajes. ROA, ROE y ROIC usan saldos promedio (inicio y cierre del período).'})}
 ${M.cos.length>1?sec('Matriz de crecimiento y rentabilidad',matrix(pts,'Crecimiento de ingresos frente a margen operativo',{xLabel:'Crecimiento de ingresos',yLabel:'Margen operativo'}),{lead:'Arriba a la derecha: crecen y ganan. Abajo a la derecha: crecen sin rentabilidad. El tamaño del punto refleja los ingresos.'}):''}
 <div class="ax-cols">${sec('Productos con más ingresos',prodTbl||empty('Sin ventas en el período.'))}${sec('Menor margen',lowM.length?hbars(lowM.map(p=>({label:p.name,value:Math.round(p.mg*100),extra:money(p.revenue)})),{fmt:v=>pctTxt(v/100),label:'Margen bruto de los productos con menor margen'}):empty('Sin ventas.'),{lead:'Muchos ingresos no siempre significan beneficio.'})}</div>
 <div class="ax-cols">${sec('Clientes por beneficio bruto',cliRows.length?table(['Cliente','Empresa','Ventas','Ingresos','Beneficio bruto'],cliRows,{num:[2,3,4],caption:'Clientes por beneficio'}):empty('Sin ventas a clientes identificados.'))}${sec('Centros de costo',hbars([...centers].sort((a,b)=>b[1]-a[1]).map(([k,v])=>({label:k,value:v})),{label:'Gasto por categoría'})||empty('Sin gastos en el período.'),{lead:'Gasto pagado por categoría.'})}</div>
 ${note('Canal comercial: las ventas no registran canal, por eso no se calcula rentabilidad por canal.')}`;
}
function crecimiento(M){
 const asOf=M.asOf,comp=completeMonths(M,24),cur=asOf.slice(0,7);
 const ser=monthly(M,[...comp,cur]);const byM=new Map(ser.map(x=>[x.month,x]));
 const sumRange=(a,b,f)=>ser.filter(x=>x.month>=a&&x.month<=b).reduce((s,x)=>s+f(x),0);
 const metricsList=[['Ingresos netos',x=>x.i.netRevenue],['Beneficio bruto',x=>x.i.grossProfit],['EBIT',x=>x.i.ebit],['Beneficio neto',x=>x.i.netIncome]];
 const last=comp[comp.length-1],prevM=comp[comp.length-2],yAgo=U.addMonths(last+'-01',-12).slice(0,7);
 const q1=comp.slice(-3),q0=comp.slice(-6,-3),qy=comp.slice(-15,-12);
 const ttm=comp.slice(-12),ttmP=comp.slice(-24,-12);
 const ytdNow=[...comp.filter(m=>m.slice(0,4)===asOf.slice(0,4))],ytdPrev=ytdNow.map(m=>U.addMonths(m+'-01',-12).slice(0,7));
 const S_=(ms,f)=>ms.reduce((a,m)=>a+(byM.has(m)?f(byM.get(m)):0),0);
 const full=ms=>ms.length&&ms.every(m=>byM.has(m)&&m>=M.first.slice(0,7));
 const gr=(a,b,ok)=>ok?F.growth(a,b):{value:null,reason:'Historial insuficiente'};
 const rows=metricsList.map(([l,f])=>{const cells=[gr(S_([last],f),S_([prevM],f),full([prevM])),gr(S_(q1,f),S_(q0,f),full(q0)),gr(S_([last],f),S_([yAgo],f),full([yAgo])),gr(S_(ytdNow,f),S_(ytdPrev,f),full(ytdPrev)),gr(S_(ttm,f),S_(ttmP,f),full(ttmP))];return[esc(l),money(S_(ttm,f)),...cells.map(c=>c.value===null?`<span class="ax-muted" title="${esc(c.reason)}">—</span>`:`<span class="${c.value>=0?'ax-pos':'ax-neg'}">${c.value>=0?'+':'−'}${pctTxt(Math.abs(c.value))}</span>`)]});
 /* CAGR: años completos del historial. */
 const years=[...new Set(ser.map(x=>x.month.slice(0,4)))].filter(y=>comp.filter(m=>m.startsWith(y)).length===12&&y+'-01'>=M.first.slice(0,7));
 const yRev=years.map(y=>sumRange(y+'-01',y+'-12',x=>x.i.netRevenue));
 const cg=years.length>=2?F.cagr(yRev[0],yRev[yRev.length-1],years.length-1):null;
 const valid=comp.filter(m=>m>=M.first.slice(0,7));
 const revs=valid.map(m=>byM.get(m).i.netRevenue);
 const hi=valid.length?valid[revs.indexOf(Math.max(...revs))]:null,lo=valid.length?valid[revs.indexOf(Math.min(...revs))]:null;
 const acc=q1.length===3&&full(q0)&&full(comp.slice(-9,-6))?[F.growth(S_(q1,x=>x.i.netRevenue),S_(q0,x=>x.i.netRevenue)).value,F.growth(S_(q0,x=>x.i.netRevenue),S_(comp.slice(-9,-6),x=>x.i.netRevenue)).value]:null;
 /* Estacionalidad: requiere 24 meses completos. */
 const season=valid.length>=24?MONTHS.map((n,mi)=>{const vs=valid.filter(m=>+m.slice(5)===mi+1).map(m=>byM.get(m).i.netRevenue);const avg=revs.reduce((a,b)=>a+b,0)/revs.length;return{n,idx:vs.length&&avg?vs.reduce((a,b)=>a+b,0)/vs.length/avg*100:null}}):null;
 /* Mapa de calor: crecimiento interanual por empresa y mes (si hay 13+ meses), si no, mensual. */
 const hmMonths=comp.slice(-12),byCo=monthlyByCompany(M,[...new Set([...hmMonths,...hmMonths.map(m=>U.addMonths(m+'-01',-12).slice(0,7)),...hmMonths.map(m=>U.addMonths(m+'-01',-1).slice(0,7))])]);
 const useYoY=valid.length>=13;
 const hmRows=M.cos.map(co=>({label:co.name,values:hmMonths.map(m=>{const ref=useYoY?U.addMonths(m+'-01',-12).slice(0,7):U.addMonths(m+'-01',-1).slice(0,7);const a=F.incomeFrom(byCo.get(co.id).get(m)||{}).netRevenue,b=F.incomeFrom(byCo.get(co.id).get(ref)||{}).netRevenue;return F.growth(a,b).value})}));
 /* Descomposición precio / volumen / composición (empresas existentes vs nuevas). */
 const dec=M.cmp?decomposition(M):null;
 return `${sec('Crecimiento por horizonte',table(['Métrica','Últimos 12 meses','Mensual (MoM)','Trimestral (QoQ)','Interanual (YoY)','Acumulado del año (YTD)','TTM vs TTM anterior'],rows,{num:[1,2,3,4,5,6],caption:'Crecimiento'}),{lead:`Meses completos hasta ${mLabel(last)}; el mes en curso se excluye. «—» indica base inexistente, cero o negativa.`})}
 <div class="ax-figs ax-figs-3"><div class="ax-fig"><span>CAGR de ingresos</span><strong>${cg==null?'—':pctTxt(cg)}</strong><span class="ax-d">${years.length>=2?esc(years[0]+'–'+years[years.length-1]):'Requiere 2 años completos'}</span></div><div class="ax-fig"><span>Máximo histórico mensual</span><strong>${hi?money(byM.get(hi).i.netRevenue):'—'}</strong><span class="ax-d">${hi?mLabel(hi):''}</span></div><div class="ax-fig"><span>Mínimo histórico mensual</span><strong>${lo?money(byM.get(lo).i.netRevenue):'—'}</strong><span class="ax-d">${lo?mLabel(lo):''}</span></div></div>
 ${acc?note(`Ritmo trimestral: ${pctTxt(acc[0])} en el último trimestre frente a ${pctTxt(acc[1])} en el anterior → <strong>${acc[0]>acc[1]?'aceleración':'desaceleración'}</strong>.`):''}
 ${M.cos.length?sec(useYoY?'Crecimiento interanual por empresa':'Crecimiento mensual por empresa',heatmap(hmRows,hmMonths,'Mapa de calor de crecimiento'),{lead:'Azul: crece. Rojo: cae. «—»: sin base comparable.'}):''}
 ${dec?sec('Qué explica la variación de ingresos',dec,{lead:'Frente al período comparable. Efecto precio = (precio actual − precio anterior) × unidades actuales; efecto volumen = (unidades actuales − anteriores) × precio anterior; productos nuevos o retirados aparte. Sin efecto cambiario: una sola moneda.'}):''}
 ${season?sec('Estacionalidad',hbars(season.filter(s=>s.idx!=null).map(s=>({label:s.n,value:Math.round(s.idx*100)})),{fmt:v=>pctTxt(v/100,0),label:'Índice estacional'}),{lead:'Índice = promedio del mes / promedio mensual × 100.'}):note('Estacionalidad: requiere al menos 24 meses completos de historial.')}`;
}
function decomposition(M){
 const cur=productLines(M,M.range.start,M.range.effectiveEnd),prev=productLines(M,M.cmp.start,M.cmp.end);
 const pm=new Map(prev.map(p=>[p.key,p]));let price=0,vol=0,news=0,gone=0;
 for(const c of cur){const p=pm.get(c.key);if(!p||!p.units){news+=c.revenue;continue}const p0=p.revenue/p.units,p1=c.units?c.revenue/c.units:0;price+=(p1-p0)*c.units;vol+=(c.units-p.units)*p0;}
 for(const p of prev)if(!cur.some(c=>c.key===p.key))gone-=p.revenue;
 const tot=cur.reduce((a,x)=>a+x.revenue,0)-prev.reduce((a,x)=>a+x.revenue,0);
 const newCo=M.per.filter(x=>x.prev&&x.prev.income.netRevenue===0&&x.st.income.netRevenue>0);
 const rows=[['Efecto precio',Math.round(price)],['Efecto volumen',Math.round(vol)],['Productos nuevos',news],['Productos sin ventas ahora',gone]];
 const resid=tot-rows.reduce((a,r)=>a+r[1],0);
 return table(['Factor','Importe'],[...rows,['Redondeo',resid]].filter(r=>r[1]!==0||r[0]!=='Redondeo').map(r=>[esc(r[0]),money(r[1])]),{num:[1],caption:'Descomposición de la variación',foot:['Variación de ventas de productos',money(tot)]})+(newCo.length?note(`Empresas nuevas en el período (crecimiento no orgánico del grupo): ${newCo.map(x=>esc(x.co.name)).join(', ')}.`):note('Todo el crecimiento proviene de empresas que ya vendían en el período comparable (orgánico).'));
}
function eficiencia(M){
 const i=M.st.income,ip=M.stP?.income,m=M.metrics;
 const r=(a,b)=>F.pct(a,b);
 const rows=[['Costos directos / ingresos',r(i.directCosts,i.netRevenue),ip&&r(ip.directCosts,ip.netRevenue)],['Ventas y marketing / ingresos',r(i.sm,i.netRevenue),ip&&r(ip.sm,ip.netRevenue)],['Generales y administrativos / ingresos',r(i.ga,i.netRevenue),ip&&r(ip.ga,ip.netRevenue)],['Gastos operativos / ingresos',r(i.opex,i.netRevenue),ip&&r(ip.opex,ip.netRevenue)]].map(([l,a,b])=>[esc(l),pctTxt(a),pctTxt(b),a!=null&&b!=null?delta(a,b,{unit:'pp',goodUp:false}):'—']);
 const gRev=ip?F.growth(i.netRevenue,ip.netRevenue).value:null,gOp=ip?F.growth(i.opex,ip.opex).value:null;
 const per=M.per.map(x=>[esc(x.co.name),pctTxt(F.pct(x.st.income.opex,x.st.income.netRevenue)),x.st.income.opex?xTxt(x.st.income.netRevenue/x.st.income.opex):'—',dTxt(x.m.dso),dTxt(x.m.dio),dTxt(x.m.dpo),dTxt(x.m.ccc)]);
 return `${sec('Estructura de costos',table(['Proporción','Actual','Comparable','Variación'],rows,{num:[1,2,3],caption:'Estructura de costos'}),{lead:gRev!=null&&gOp!=null?`Ingresos ${gRev>=0?'+':'−'}${pctTxt(Math.abs(gRev))} y gastos operativos ${gOp>=0?'+':'−'}${pctTxt(Math.abs(gOp))}: ${gOp>gRev?'<strong>los gastos crecen más rápido que los ingresos</strong>.':'los ingresos crecen más rápido que los gastos.'}`:''})}
 ${sec('Ciclo operativo',`<div class="ax-figs"><div class="ax-fig"><span>Días de cobro (DSO)</span><strong>${dTxt(m.dso)}</strong></div><div class="ax-fig"><span>Días de inventario (DIO)</span><strong>${dTxt(m.dio)}</strong></div><div class="ax-fig"><span>Días de pago (DPO)</span><strong>${dTxt(m.dpo)}</strong></div><div class="ax-fig"><span>Ciclo de conversión de efectivo</span><strong>${dTxt(m.ccc)}</strong></div></div>`,{lead:`Base: ${intTxt(M.days)} días del período, saldos promedio.`})}
 ${sec('Eficiencia por empresa',table(['Empresa','Gastos operativos / ingresos','Ingresos por peso de gasto','DSO','DIO','DPO','Ciclo de efectivo'],per,{num:[1,2,3,4,5,6],caption:'Eficiencia por empresa'}))}`;
}
function rendimiento(M){const s=S.sub.rendimiento;return s==='crecimiento'?crecimiento(M):s==='eficiencia'?eficiencia(M):rentabilidad(M)}

/* ───────── 5 · Efectivo y capital ───────── */
function liquidez(M){
 const m=M.metrics,f=M.st.cashFlow,b=M.st.balance;
 const comp=completeMonths(M,6),ser=monthly(M,comp);
 const netCash=ser.map(x=>x.cashIn-x.cashOut),avg=netCash.length?netCash.reduce((a,b)=>a+b,0)/netCash.length:0,outAvg=ser.length?ser.reduce((a,x)=>a+x.cashOut,0)/ser.length:0;
 const autonomy=outAvg>0?b.cash/outAvg:null;
 const proj=[1,2,3].map(k=>b.cash+Math.round(avg*k));
 const per=M.per.map(x=>{const i=x.st.income,c=x.st.cashFlow,bb=x.st.balance;const flag=i.netIncome>0&&c.operating<0?'Beneficio sin efectivo':bb.cash<0?'Efectivo negativo':x.m.currentRatio!=null&&x.m.currentRatio<1?'Liquidez ajustada':'';return Object.assign([esc(x.co.name),money(bb.cash),money(i.netIncome),money(c.operating),money(c.freeCashFlow),xTxt(x.m.currentRatio),x.m.cashConversion==null?'—':xTxt(x.m.cashConversion),flag?`<span class="ax-flag">${esc(flag)}</span>`:'<span class="ax-muted">Sin alerta</span>'],{_cls:flag?'is-warn':''})});
 return `${sec('Efectivo del período',chart(comp,{bars:{label:'Flujo neto de efectivo',values:netCash},title:'Flujo neto de efectivo mensual (meses completos)'}),{lead:'Entradas menos salidas de efectivo de cada mes.'})}
 <div class="ax-figs"><div class="ax-fig"><span>Flujo operativo</span><strong class="${f.operating<0?'is-neg':''}">${money(f.operating)}</strong></div><div class="ax-fig"><span>Flujo de caja libre</span><strong class="${f.freeCashFlow<0?'is-neg':''}">${money(f.freeCashFlow)}</strong></div><div class="ax-fig"><span>Conversión beneficio → efectivo</span><strong>${xTxt(m.cashConversion)}</strong></div><div class="ax-fig"><span>Autonomía</span><strong>${autonomy==null?'—':new Intl.NumberFormat('es-DO',{maximumFractionDigits:1}).format(autonomy)+' meses'}</strong><span class="ax-d">efectivo / salidas promedio</span></div></div>
 ${sec('Beneficio, efectivo y liquidez por empresa',table(['Empresa','Efectivo','Beneficio neto','Flujo operativo','Flujo libre','Razón corriente','Conversión','Señal'],per,{num:[1,2,3,4,5,6],caption:'Liquidez por empresa'}),{lead:'Detecta empresas con beneficio contable pero sin generación de efectivo.'})}
 ${sec('Proyección de liquidez (estimada)',table(['Mes','Efectivo estimado'],proj.map((v,k)=>[mLabel(U.addMonths(M.asOf,k+1).slice(0,7)),`<span class="ax-est">${money(v)}</span>`]),{num:[1],caption:'Proyección de liquidez'}),{lead:`Supuesto: efectivo actual + flujo neto promedio de los últimos ${comp.length} meses completos (${money(Math.round(avg))} por mes). Es una estimación, no un resultado.`})}
 ${corpForm(M)}`;
}
function asignacion(M){
 const rate=S.rate/100;
 const rows=M.per.map(x=>{const b=x.st.balance,c=x.st.cashFlow,i=x.st.income,m=x.m;
  const data=x.co.data,corp=data.finanzasCorp||[];
  const aportes=corp.filter(k=>k.tipo==='aporte'&&k.fecha<=M.range.effectiveEnd).reduce((a,k)=>a+U.C(k.monto),0)+U.C(data.settings?.balanceInicial);
  const dist=corp.filter(k=>k.tipo==='distribucion'&&k.fecha<=M.range.effectiveEnd).reduce((a,k)=>a+U.C(k.monto),0);
  const flows=[...corp.filter(k=>k.tipo==='aporte'&&k.fecha<=M.asOf).map(k=>({date:k.fecha,amount:-U.C(k.monto)})),...corp.filter(k=>k.tipo==='distribucion'&&k.fecha<=M.asOf).map(k=>({date:k.fecha,amount:U.C(k.monto)}))];
  if(flows.length)flows.push({date:M.asOf,amount:M.per.find(p=>p.co.id===x.co.id)?F.statements({entries:M.book.books.get(x.co.id).entries,books:new Map(),nci:[]},[x.co],{from:M.first,to:M.asOf}).balance.equity:0});
  flows.sort((a,b)=>a.date<b.date?-1:1);
  const tir=F.irr(flows),van=flows.length?F.npv(rate,flows):null;
  const ext=b.debt+b.equity>0?b.debt/(b.debt+b.equity)*100:null;
  const annualOp=c.operating*365/Math.max(1,M.days);
  const payback=annualOp>0&&aportes>0?(aportes-dist)/annualOp:null;
  const growth=x.prev?F.growth(i.netRevenue,x.prev.income.netRevenue).value:null;
  const roic=m.roic;
  const cls=roic==null?'Sin datos suficientes':roic>=S.rate&&(growth??0)>=0?'Candidata a expansión':roic>0?'Optimización':c.operating<0?'Reestructuración':'Revisión estratégica';
  return{x,aportes,dist,ext,payback,tir,van,cls,roic,intensity:i.netRevenue>0?b.nonCurrentAssets/i.netRevenue*100:null,reinvest:c.operating>0?c.capex/c.operating*100:null};});
 const tbl=table(['Empresa','Capital aportado','Distribuido','Capital invertido','ROIC','Intensidad de capital','Reinversión','Financiación externa','Recuperación','TIR de los socios','VAN','Lectura'],rows.map(r=>[esc(r.x.co.name),money(r.aportes),money(r.dist),money(r.x.m.investedCapital),pctTxt(r.roic),pctTxt(r.intensity),pctTxt(r.reinvest),pctTxt(r.ext),r.payback==null?'—':new Intl.NumberFormat('es-DO',{maximumFractionDigits:1}).format(r.payback)+' años',r.tir==null?'—':`<span class="ax-est">${pctTxt(r.tir)}</span>`,r.van==null?'—':`<span class="ax-est">${money(Math.round(r.van))}</span>`,`<strong>${esc(r.cls)}</strong>`]),{num:[1,2,3,4,5,6,7,8,9,10],caption:'Asignación de capital'});
 return `${sec('Dónde está el capital y qué devuelve',tbl,{lead:`Lectura: expansión si ROIC ≥ tasa de referencia y crece; optimización si ROIC positivo pero menor; reestructuración si además el flujo operativo es negativo. TIR y VAN de los socios: aportes (−), distribuciones (+) y patrimonio contable al ${dateTxt(M.asOf)} como valor terminal (supuesto).`,aside:`<label class="ax-f ax-f-inline"><span>Tasa de referencia</span><input type="number" id="ax-rate" min="0" max="100" step="0.5" value="${S.rate}" aria-label="Tasa de referencia anual (%)"> %</label>`})}
 ${sec('Capital invertido por empresa',hbars(rows.map(r=>({label:r.x.co.name,value:r.x.m.investedCapital,dot:colorOf(r.x.co.id),extra:'ROIC '+pctTxt(r.roic)})),{label:'Capital invertido'}),{lead:'Capital invertido = deuda + patrimonio − efectivo.'})}
 ${note('Costo de oportunidad: la tasa de referencia es un supuesto editable, no un dato del mercado.')}`;
}
function capitalSec(M){return S.sub.capital==='asignacion'?asignacion(M):liquidez(M)}
function corpForm(M){
 const a=(()=>{try{return choraActive}catch(_){return{name:''}}})();
 const types=Object.entries(F.CORP_TYPES).map(([k,v])=>`<option value="${k}">${esc(v.label)}</option>`).join('');
 const loans=(typeof state!=='undefined'&&state?.finanzasCorp||[]).filter(m=>m.tipo==='prestamo').map(l=>`<option value="${esc(l.id)}">${esc(l.concepto||'Préstamo')} · ${money(U.C(l.monto))}</option>`).join('');
 const recent=(typeof state!=='undefined'&&state?.finanzasCorp||[]).slice().sort((x,y)=>x.fecha<y.fecha?1:-1).slice(0,8);
 return sec(`Movimientos de capital y financiación · ${a.name}`,`${recent.length?table(['Fecha','Tipo','Concepto','Importe'],recent.map(m=>[dateTxt(m.fecha),esc(F.CORP_TYPES[m.tipo]?.label||m.tipo),esc(m.concepto||''),money(U.C(m.monto))]),{num:[3],caption:'Movimientos recientes'}):empty('Sin movimientos de capital registrados en esta empresa.')}
 <form class="ax-form" data-ax-form="corp"><label><span>Tipo</span><select name="tipo" id="ax-corp-tipo">${types}</select></label><label><span>Fecha</span><input type="date" name="fecha" required value="${esc(M.asOf)}"></label><label><span>Importe (RD$)</span><input type="number" name="monto" min="0.01" step="0.01" required></label><label class="ax-wide"><span>Concepto</span><input name="concepto" maxlength="120" required></label><label data-for="activo"><span>Vida útil (meses)</span><input type="number" name="vida" min="1" step="1" value="60"></label><label data-for="activo"><span>Clase</span><select name="clase"><option value="ppe">Propiedades y equipos</option><option value="intangible">Intangible</option></select></label><label data-for="prestamo"><span>Vencimiento</span><input type="date" name="vencimiento"></label><label data-for="amortizacion"><span>Préstamo</span><select name="prestamo">${loans||'<option value="">Sin préstamos</option>'}</select></label><button type="submit" class="ax-btn is-primary">Registrar</button></form>`,{lead:'Aportes, distribuciones, préstamos, activos, intereses e impuestos: completan el balance, el flujo de efectivo y el patrimonio. Se guardan en la empresa activa.'});
}

/* ───────── 6 · Comercial y mercado ───────── */
function comercial(M){
 const from=M.range.start,to=M.range.effectiveEnd;
 const sales=M.cos.flatMap(co=>(co.data.ventas||[]).filter(v=>v.estado!=='Anulada').map(v=>({v,co})));
 const cur=sales.filter(x=>x.v.fecha>=from&&x.v.fecha<=to);
 const rev=cur.reduce((a,x)=>a+U.C(x.v.total)-U.C(x.v.costoEnvio),0);
 const units=cur.reduce((a,x)=>a+(x.v.detalle||[]).reduce((s,l)=>s+(Number(l.cantidad)||0),0),0);
 const key=x=>x.co.id+'|'+x.v.clienteId;
 const firstBuy=new Map();for(const x of sales){if(!x.v.clienteId)continue;const k=key(x);if(!firstBuy.has(k)||firstBuy.get(k)>x.v.fecha)firstBuy.set(k,x.v.fecha);}
 const active=new Set(cur.filter(x=>x.v.clienteId).map(key)),news=[...active].filter(k=>firstBuy.get(k)>=from);
 let retention=null,prevSet=null;
 if(M.cmp){prevSet=new Set(sales.filter(x=>x.v.clienteId&&x.v.fecha>=M.cmp.start&&x.v.fecha<=M.cmp.end).map(key));if(prevSet.size)retention=[...prevSet].filter(k=>active.has(k)).length/prevSet.size*100;}
 const recurring=cur.filter(x=>x.v.clienteId&&firstBuy.get(key(x))<from).reduce((a,x)=>a+U.C(x.v.total)-U.C(x.v.costoEnvio),0);
 const mkt=M.st.income.sm;
 const cac=news.length&&mkt>0?Math.round(mkt/news.length):null;
 /* LTV observado: beneficio bruto promedio por cliente identificado en el período × (vida media observada / duración del período). Estimación. */
 const byClient=new Map();for(const x of sales){if(!x.v.clienteId)continue;const k=key(x);const e=byClient.get(k)||{gp:0,first:x.v.fecha,last:x.v.fecha};e.gp+=U.C(x.v.total)-U.C(x.v.costoEnvio)-U.C(x.v.costo_fifo);if(x.v.fecha<e.first)e.first=x.v.fecha;if(x.v.fecha>e.last)e.last=x.v.fecha;byClient.set(k,e);}
 const ltv=byClient.size?Math.round([...byClient.values()].reduce((a,e)=>a+e.gp,0)/byClient.size):null;
 const top=new Map();for(const x of cur){const k=x.v.clienteId?key(x):'—';const e=top.get(k)||{label:x.v.clienteId?(x.v.cliente||'Cliente'):'Consumidor sin identificar',value:0};e.value+=U.C(x.v.total)-U.C(x.v.costoEnvio);top.set(k,e);}
 const ident=[...top.entries()].filter(([k])=>k!=='—').map(([,v])=>v);
 const top5=ident.sort((a,b)=>b.value-a.value).slice(0,5).reduce((a,x)=>a+x.value,0);
 const prods=productLines(M,from,to);
 const f=(l,v,h='')=>`<div class="ax-fig"><span>${l}</span><strong>${v}</strong>${h?`<span class="ax-d">${h}</span>`:''}</div>`;
 return `<div class="ax-figs">${f('Ventas',intTxt(cur.length))}${f('Ticket promedio',cur.length?money(Math.round(rev/cur.length)):'—')}${f('Precio promedio por unidad',units?money(Math.round(rev/units)):'—')}${f('Clientes activos',intTxt(active.size),'identificados')}</div>
 <div class="ax-figs">${f('Clientes nuevos',intTxt(news.length))}${f('Retención',pctTxt(retention),retention==null?'Sin clientes en el comparable':'del período comparable')}${f('Ingresos recurrentes',pctTxt(F.share(recurring,rev)),'clientes que ya compraban')}${f('Concentración: 5 mayores clientes',pctTxt(F.share(top5,rev)))}</div>
 <div class="ax-figs">${f('CAC',cac==null?'—':`<span class="ax-est">${money(cac)}</span>`,'ventas y marketing / clientes nuevos')}${f('LTV observado',ltv==null?'—':`<span class="ax-est">${money(ltv)}</span>`,'beneficio bruto histórico por cliente')}${f('LTV / CAC',cac&&ltv!=null?`<span class="ax-est">${xTxt(ltv/cac)}</span>`:'—')}${f('Cancelaciones',pctTxt(retention==null?null:100-retention),'clientes del comparable que no volvieron')}</div>
 ${sec('Concentración por producto (Pareto)',paretoChart(prods.map(p=>({label:p.name,value:p.revenue})),'Pareto de ingresos por producto'),{lead:'Qué pocos productos explican la mayor parte de los ingresos.'})}
 ${note('CAC y LTV son estimaciones: solo cuentan clientes identificados en las ventas, y el CAC atribuye todo el gasto de ventas y marketing a la captación. Penetración y potencial de mercado requieren el tamaño del mercado, que Öken no registra: no se estiman.')}`;
}
function mercado(M){
 const r=M.r,tree=new Map();
 const prevOf=x=>x.prev?.income||null;
 for(const x of M.per){const l=x.lin;const mk=l.macro?.name||'Sin mercado',nk=l.niche?.name||'Sin nicho',sk=l.sub?.name||'Sin especialización';
  const node=(m,k)=>{if(!m.has(k))m.set(k,{rev:0,gp:0,net:0,prev:0,hasPrev:false,cos:[],kids:new Map()});return m.get(k)};
  const a=node(tree,mk),b=node(a.kids,nk),c=node(b.kids,sk);
  for(const n of [a,b,c]){n.rev+=x.st.income.netRevenue;n.gp+=x.st.income.grossProfit;n.net+=x.st.income.netIncome;if(prevOf(x)){n.prev+=prevOf(x).netRevenue;n.hasPrev=true}}
  c.cos.push(x);}
 const tot=M.st.income.netRevenue+M.st.income.icElim;
 const rows=[];
 const add=(name,n,lvl)=>rows.push(Object.assign([`<span class="ax-lvl ax-lvl-${lvl}">${esc(name)}</span>`,money(n.rev),money(n.gp),pctTxt(F.pct(n.gp,n.rev)),money(n.net),n.hasPrev?pctTxt(F.growth(n.rev,n.prev).value):'—',pctTxt(F.share(n.rev,tot))],{_cls:lvl===0?'is-sub':''}));
 for(const [mk,a] of [...tree].sort((x,y)=>y[1].rev-x[1].rev)){add(mk,a,0);for(const [nk,b] of [...a.kids].sort((x,y)=>y[1].rev-x[1].rev)){add(nk,b,1);for(const [sk,c] of b.kids){add(sk,c,2);for(const x of c.cos)add(x.co.name,{rev:x.st.income.netRevenue,gp:x.st.income.grossProfit,net:x.st.income.netIncome,prev:x.prev?.income.netRevenue||0,hasPrev:!!x.prev},3);}}}
 const prods=productLines(M,M.range.start,M.range.effectiveEnd);
 return `${sec('Mercado › macronicho › nicho › empresa',table(['Nivel','Ingresos netos','Beneficio bruto','Margen bruto','Beneficio neto','Crecimiento','Participación'],rows,{num:[1,2,3,4,5,6],caption:'Desempeño por mercado'}),{lead:'Cada nivel suma a su superior. Las ventas intragrupo se presentan en la empresa vendedora; la participación usa los ingresos antes de eliminaciones.'})}
 ${sec('Composición por mercado',treemap([...tree].map(([k,v],i)=>({label:k,value:v.rev,dot:color(i)})),'Ingresos por mercado'))}
 ${sec('Productos y servicios',table(['Producto','Categoría','Unidades','Ingresos','Margen bruto','Clientes'],prods.sort((a,b)=>b.revenue-a.revenue).slice(0,15).map(p=>[esc(p.name),esc(p.category),intTxt(p.units),money(p.revenue),pctTxt(F.pct(p.revenue-p.cost,p.revenue)),intTxt(p.clients.size)]),{num:[2,3,4,5],caption:'Productos'})||empty('Sin ventas.'),{aside:`<button type="button" class="ax-link" data-view="mercado">Editar arquitectura de mercado</button>`})}`;
}
function comercialSec(M){return S.sub.comercial==='mercado'?mercado(M):comercial(M)}

/* ───────── 7 · Riesgos y escenarios ───────── */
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
function riesgos(M){
 const R=risks(M);
 return sec('Mapa de riesgos',R.length?`<ol class="ax-risks">${R.map(r=>`<li data-sev="${r.sev}"><span class="ax-sev">${r.sev==='alta'?'Alto':r.sev==='media'?'Medio':'Bajo'}</span><div><small>${esc(r.area)}</small><strong>${esc(r.title)}</strong><p>${esc(r.evidence)}</p></div>${r.impact!=null?`<b class="ax-imp">${money(r.impact)}</b>`:''}</li>`).join('')}</ol>`:empty('No se detectan riesgos con los datos y umbrales actuales.'),{lead:'Umbrales: HHI > 2 500, razón corriente < 1, deuda/patrimonio > 2, caída de margen ≥ 3 pp, cartera vencida > 30 días, gastos que crecen 5 pp más que los ingresos.'});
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
function proyecciones(M){
 const f=forecast(M);
 if(f.short)return empty(`Las proyecciones necesitan al menos 6 meses completos de historial (hay ${f.n}). Öken no proyecta sin historial suficiente.`);
 const months=[...f.comp.slice(-12),...f.futures],real=f.ser.slice(-12).map(x=>x.i.netRevenue),base=f.out.base.map(x=>x.r);
 const line={label:'Ingresos netos',values:[...real,...base]};
 const band={offset:12,lo:f.out.conservador.map(x=>x.r),hi:f.out.optimista.map(x=>x.r)};
 const tot=k=>Object.fromEntries(Object.entries(f.out).map(([n,a])=>[n,a.reduce((s,x)=>s+x[k],0)]));
 const R=tot('r'),E=tot('ebit'),N=tot('net');
 const names={base:'Base',conservador:'Conservador',optimista:'Optimista',estres:'Estrés financiero'};
 const scenTbl=table(['Escenario','Supuestos','Ingresos 6 meses','EBIT 6 meses','Beneficio neto 6 meses'],Object.keys(names).map(k=>[names[k],esc({base:'Tendencia lineal de 6–24 meses completos',conservador:'Tendencia − 1 desviación estándar',optimista:'Tendencia + 1 desviación estándar',estres:'Ingresos −20 %, costos directos +10 %, gastos +10 %'}[k]),`<span class="ax-est">${money(Math.round(R[k]))}</span>`,`<span class="ax-est">${money(Math.round(E[k]))}</span>`,`<span class="ax-est">${money(Math.round(N[k]))}</span>`]),{num:[2,3,4],caption:'Escenarios'});
 /* Sensibilidad sobre los últimos 12 meses completos reales. */
 const last=f.ser.slice(-12),rv=last.reduce((a,x)=>a+x.i.netRevenue,0),dc=last.reduce((a,x)=>a+x.i.directCosts,0),ox=last.reduce((a,x)=>a+x.i.opex,0),ebit=last.reduce((a,x)=>a+x.i.ebit,0);
 const sens=[['Precio',v=>rv*v],['Volumen',v=>(rv-dc)*v],['Costos directos',v=>-dc*v],['Gastos operativos',v=>-ox*v]];
 const sensTbl=table(['Variable','−10 %','−5 %','+5 %','+10 %'],sens.map(([l,fn])=>[esc(l),...[-.1,-.05,.05,.1].map(v=>`<span class="${fn(v)>=0?'ax-pos':'ax-neg'}">${money(Math.round(fn(v)))}</span>`)]),{num:[1,2,3,4],caption:'Sensibilidad del EBIT'});
 return `${sec('Ingresos: real y proyectado',chart(months,{line,band,proj:f.futures.length,title:'Ingresos netos reales y proyectados'}),{lead:'Línea continua: real. Discontinua: proyección base. Banda: entre conservador y optimista.'})}
 ${sec('Escenarios a 6 meses',scenTbl,{lead:`Costos directos al ${pctTxt(f.dcRatio*100)} de los ingresos (promedio histórico); gastos operativos por su tendencia; tasa efectiva de impuesto ${pctTxt(f.taxRate*100)}. Todo lo marcado es estimado.`})}
 ${sec('Sensibilidad del EBIT (últimos 12 meses reales)',sensTbl,{lead:`Cambio del EBIT anual (${money(ebit)}) ante variaciones aisladas. Precio: cambia ingresos sin cambiar costos. Volumen: cambia ingresos y costos directos. Tipo de cambio: sin exposición registrada (todo en RD$).`})}
 ${note('Las proyecciones extrapolan la tendencia registrada; no son predicciones garantizadas ni incorporan eventos futuros.')}`;
}
function escenarios(M){return S.sub.escenarios==='proyecciones'?proyecciones(M):riesgos(M)}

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
  if(gr!=null&&go!=null&&go>gr)add('sucedio','Alta','Los gastos operativos crecen más rápido que los ingresos',`Gastos ${pctTxt(go)} frente a ingresos ${pctTxt(gr)}.`,null,'rendimiento:eficiencia');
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
function inteligencia(M){
 const I=insights(M),Q=[['sucedio','¿Qué sucedió?'],['porque','¿Por qué sucedió?'],['podria','¿Qué podría suceder?'],['evaluar','¿Qué debería evaluar la dirección?']];
 return `<p class="ax-lede">Lecturas generadas a partir de los registros del período, con su evidencia y nivel de confianza. Alta: cálculo directo. Media: atribución o regla. Baja: proyección.</p>`+Q.map(([k,t])=>{const xs=I.filter(x=>x.q===k);return sec(t,xs.length?`<ul class="ax-ins">${xs.map(x=>`<li><div><strong>${esc(x.title)}</strong><p>${esc(x.evidence)}</p><small>${esc(x.period)} · Fuente: libro contable de Öken · Confianza ${esc(x.conf)}${x.impact!=null?` · Impacto ${money(x.impact)}`:''}</small></div>${x.link?`<button type="button" class="ax-link" data-ax-go="${esc(x.link)}">Ver detalle</button>`:''}</li>`).join('')}</ul>`:empty('Sin lecturas para esta pregunta con los datos disponibles.'))}).join('');
}

/* ───────── 9 · Informes, cierres y notas ───────── */
const REPORTS=[['mensual','Informe mensual','month'],['trimestral','Informe trimestral','quarter'],['semestral','Informe semestral','semester'],['anual','Informe anual','year'],['consolidado','Informe consolidado del grupo',null],['individual','Informe individual por empresa',null],['segmento','Informe por segmento (mercado)',null],['estrategico','Informe estratégico',null],['integral','Informe financiero integral',null]];
function informe(M){
 const t=REPORTS.find(x=>x[0]===S.report)||REPORTS[4];
 const i=M.st.income,p=M.stP?.income,b=M.st.balance,f=M.st.cashFlow;
 const scopeName=(window.OkenEnterprise?.scope?.()==='company'||M.cos.length===1)?M.cos[0]?.name||'Empresa':'Grupo · '+M.cos.length+' empresas';
 const hl=[['Ingresos netos',i.netRevenue,p?.netRevenue],['Beneficio bruto',i.grossProfit,p?.grossProfit],['EBIT',i.ebit,p?.ebit],['Beneficio neto',i.netIncome,p?.netIncome],['Flujo operativo',f.operating,M.stP?.cashFlow.operating],['Flujo de caja libre',f.freeCashFlow,M.stP?.cashFlow.freeCashFlow]];
 const segs=M.per.map(x=>[esc(x.co.name),money(x.st.income.netRevenue),money(x.st.income.ebit),pctTxt(x.m.operatingMargin)]);
 const R=risks(M).slice(0,5),I=insights(M).filter(x=>x.q==='evaluar'||x.q==='podria').slice(0,5);
 const fc=forecast(M);
 const sel=`<div class="ax-report-bar"><label class="ax-f"><span>Tipo de informe</span><select id="ax-report">${REPORTS.map(r=>`<option value="${r[0]}"${S.report===r[0]?' selected':''}>${r[1]}</option>`).join('')}</select></label><div class="ax-actions"><button type="button" class="ax-btn" data-ax="print">Imprimir o guardar PDF</button><button type="button" class="ax-btn" data-ax-export="informe">Excel (CSV)</button><button type="button" class="ax-btn" data-ax-export="json">Datos (JSON)</button></div></div>`;
 return `${sel}<article class="ax-report" id="ax-report-doc">
 <header><p class="ax-kicker">Informe interno de gestión · No auditado</p><h2>${esc(t[1])} · ${esc(scopeName)}</h2><p>${dateTxt(M.range.start)} – ${dateTxt(M.range.effectiveEnd)}${M.cmp?` · comparado con ${dateTxt(M.cmp.start)} – ${dateTxt(M.cmp.end)}`:''} · Emitido el ${dateTxt(M.asOf)} · Cifras en RD$</p></header>
 <h3>1. Resumen ejecutivo</h3><p>${narrative(M)}</p>
 <h3>2. Resultados destacados</h3>${table(['Concepto','Período','Comparable','Variación'],hl.map(([l,v,pv])=>[esc(l),money(v),pv==null?'—':money(pv),pv==null?'—':delta(v,pv)]),{num:[1,2,3],caption:'Resultados destacados'})}
 <h3>3. Comparación histórica</h3>${chart(lastMonths(M.asOf,13),{bars:{label:'Ingresos netos',values:monthly(M,lastMonths(M.asOf,13)).map(x=>x.i.netRevenue)},line:{label:'Beneficio neto',values:monthly(M,lastMonths(M.asOf,13)).map(x=>x.i.netIncome)},title:'Evolución mensual'})}
 <h3>4. Estado de resultados</h3>${table(['Concepto','Período','Comparable','Variación'],stmtRows(incomeLines(i),i,p,{drill:false}),{num:[1,2,3],caption:'Estado de resultados',cls:'ax-st'})}
 <h3>5. Balance general</h3>${table(['Concepto','Cierre'],[['Activos corrientes',b.currentAssets],['Activos no corrientes',b.nonCurrentAssets],['Activos totales',b.totalAssets],['Pasivos corrientes',b.currentLiabilities],['Pasivos no corrientes',b.nonCurrentLiabilities],['Patrimonio',b.equity],['Pasivos + patrimonio',b.liabilitiesAndEquity]].map(([l,v])=>[esc(l),money(v)]),{num:[1],caption:'Balance'})}
 <h3>6. Flujo de efectivo</h3>${table(['Concepto','Importe'],[['Efectivo inicial',f.begin],['Operación',f.operating],['Inversión',f.investing],['Financiación',f.financing],['Efectivo final',f.end],['Flujo de caja libre',f.freeCashFlow]].map(([l,v])=>[esc(l),money(v)]),{num:[1],caption:'Flujo'})}
 <h3>7. Resultados por segmentos</h3>${table(['Empresa','Ingresos netos','EBIT','Margen operativo'],segs,{num:[1,2,3],caption:'Segmentos'})||empty('Sin segmentos.')}
 <h3>8. Rentabilidad</h3>${table(['Indicador','Valor'],[['Margen bruto',pctTxt(M.metrics.grossMargin)],['Margen operativo',pctTxt(M.metrics.operatingMargin)],['Margen neto',pctTxt(M.metrics.netMargin)],['ROA',pctTxt(M.metrics.roa)],['ROE',pctTxt(M.metrics.roe)],['ROIC',pctTxt(M.metrics.roic)]],{num:[1],caption:'Rentabilidad'})}
 <h3>9. Asignación de capital</h3><p>Capital aportado ${money(b.capital)}; distribuciones acumuladas ${money(b.distributions)}; CAPEX del período ${money(f.capex)}; deuda financiera ${money(b.debt)}.</p>
 <h3>10. Riesgos y oportunidades</h3>${R.length?`<ul>${R.map(r=>`<li><strong>${esc(r.title)}.</strong> ${esc(r.evidence)}</li>`).join('')}</ul>`:'<p>Sin riesgos detectados con los umbrales actuales.</p>'}${I.length?`<ul>${I.map(x=>`<li>${esc(x.title)}: ${esc(x.evidence)}</li>`).join('')}</ul>`:''}
 <h3>11. Perspectivas</h3>${fc.short?'<p>Historial insuficiente para proyectar (mínimo 6 meses completos).</p>':`<p>Escenario base a 6 meses (estimado): ingresos ${money(Math.round(fc.out.base.reduce((a,x)=>a+x.r,0)))}, beneficio neto ${money(Math.round(fc.out.base.reduce((a,x)=>a+x.net,0)))}; rango ${money(Math.round(fc.out.conservador.reduce((a,x)=>a+x.r,0)))} – ${money(Math.round(fc.out.optimista.reduce((a,x)=>a+x.r,0)))} en ingresos. No es una garantía.</p>`}
 <h3>12. Notas y conciliaciones</h3><ul>${M.st.checks.map(c=>`<li>${esc(c.name)}: ${c.ok?'diferencia RD$ 0,00':'diferencia '+money(c.diff)}</li>`).join('')}</ul><p class="ax-note">Bases de preparación: ${F.METHOD.map(esc).join(' ')}</p>
 </article>`;
}
function cierres(M){
 const a=(()=>{try{return choraActive}catch(_){return{name:''}}})();
 const c=(typeof state!=='undefined'&&state?.cierres)||[];const last=c.filter(x=>!x.reabierto).sort((x,y)=>x.hasta<y.hasta?1:-1)[0];
 const months=completeMonths(M,12).reverse();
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
function informes(M){const s=S.sub.informes;return s==='cierres'?cierres(M):s==='notas'?notas(M):informe(M)}

/* ───────── Profundización: registros que originan una línea ───────── */
function drill(key,isBal){
 const M=MODEL;if(!M)return;const accs=ACC_DRILL[key];if(!accs)return;
 const from=isBal?'0000-01-01':M.range.start,to=M.range.effectiveEnd;
 const rows=[];let total=0;
 for(const e of M.book.entries){if(e.date<from||e.date>to)continue;const v=e.lines.filter(l=>accs.includes(l[0])).reduce((a,l)=>a+l[1],0);if(!v)continue;total+=v;rows.push({e,v});}
 const sign=['asset','expense'].includes(F.ACCOUNTS[accs[0]].type)?1:-1;
 const label=[...INCOME_LINES,['cash','Efectivo'],['ar','Cuentas por cobrar'],['inv','Inventarios'],['ppe','Propiedades y equipos'],['intangibles','Intangibles'],['ap','Cuentas por pagar'],['taxPay','ITBIS por pagar'],['debt','Obligaciones financieras'],['capital','Capital aportado'],['distributions','Distribuciones']].find(x=>x[0]===key)?.[1]||key;
 const nm=id=>M.cos.find(c=>c.id===id)?.name||(id==='elim'?'Eliminación':id);
 const list=rows.slice(-300).reverse();
 const dlg=doc.createElement('dialog');dlg.className='ax-dialog';dlg.setAttribute('aria-labelledby','ax-dlg-h');
 dlg.innerHTML=`<header><div><p class="ax-kicker">${isBal?'Saldo al '+dateTxt(to):dateTxt(from)+' – '+dateTxt(to)}</p><h2 id="ax-dlg-h">${esc(label)}</h2><p>${intTxt(rows.length)} asientos · total ${money(total*sign)}${rows.length>300?' · se muestran los 300 más recientes':''}</p></div><button type="button" class="ax-btn" data-ax="close-dlg">Cerrar</button></header>${table(['Fecha','Empresa','Origen','Registro','Detalle','Importe'],list.map(({e,v})=>[dateTxt(e.date),esc(nm(e.company)),esc(e.kind),esc(e.src.type+' · '+e.src.id),esc(e.src.concepto||e.src.clienteNombre||e.src.categoria||''),money(v*sign)]),{num:[5],caption:'Asientos'})}<footer><button type="button" class="ax-btn" data-ax-export="drill" data-key="${esc(key)}" data-bal="${isBal?1:0}">Descargar CSV</button></footer>`;
 doc.body.append(dlg);dlg.addEventListener('close',()=>dlg.remove());dlg.showModal();
}

/* ───────── Exportación ───────── */
function download(name,text,type){const blob=new Blob([text],{type});const a=doc.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;doc.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);}
const csv=rows=>'﻿'+rows.map(r=>r.map(v=>{const s=String(v??'');return /[",;\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}).join(';')).join('\n');
const dec=c=>(c/100).toFixed(2);
function exportData(kind,el){
 const M=MODEL;if(!M)return;const i=M.st.income,b=M.st.balance,f=M.st.cashFlow,tag=`${M.range.start}_${M.range.effectiveEnd}`;
 const incRows=()=>[['Estado de resultados','Período','Comparable'],...INCOME_LINES.map(([k,l,,s=1])=>[l,dec(i[k]*s),M.stP?dec(M.stP.income[k]*s):''])];
 const balRows=()=>[['Balance general','Cierre'],...Object.entries({Efectivo:b.cash,'Cuentas por cobrar':b.ar,Inventarios:b.inv,'Activos corrientes':b.currentAssets,'Propiedades y equipos':b.ppe,Intangibles:b.intangibles,'Activos totales':b.totalAssets,'Cuentas por pagar':b.ap,'ITBIS por pagar':b.taxPay,'Deuda corriente':b.debtCurrent,'Pasivos corrientes':b.currentLiabilities,'Deuda no corriente':b.debtNonCurrent,'Pasivos totales':b.totalLiabilities,'Capital aportado':b.capital,'Resultados acumulados':b.retained,'Participaciones no controladoras':b.nci,Patrimonio:b.equity,'Pasivos + patrimonio':b.liabilitiesAndEquity}).map(([k,v])=>[k,dec(v)])];
 const cfRows=()=>[['Flujo de efectivo','Importe'],['Efectivo inicial',dec(f.begin)],...f.lines.op.map(x=>[x[0],dec(x[1])]),['Flujo de operación',dec(f.operating)],...f.lines.inv.map(x=>[x[0],dec(x[1])]),['Flujo de inversión',dec(f.investing)],...f.lines.fin.map(x=>[x[0],dec(x[1])]),['Flujo de financiación',dec(f.financing)],['Efectivo final',dec(f.end)],['Flujo de caja libre',dec(f.freeCashFlow)]];
 if(kind==='resultados')return download(`Oken_resultados_${tag}.csv`,csv(incRows()),'text/csv;charset=utf-8');
 if(kind==='balance')return download(`Oken_balance_${tag}.csv`,csv(balRows()),'text/csv;charset=utf-8');
 if(kind==='flujo')return download(`Oken_flujo_${tag}.csv`,csv(cfRows()),'text/csv;charset=utf-8');
 if(kind==='consolidacion')return download(`Oken_consolidacion_${tag}.csv`,csv([['Empresa','Ingresos netos','EBIT','Beneficio neto','Activos','Patrimonio'],...M.per.map(x=>[x.co.name,dec(x.st.income.netRevenue),dec(x.st.income.ebit),dec(x.st.income.netIncome),dec(x.st.balance.totalAssets),dec(x.st.balance.equity)]),['Consolidado',dec(i.netRevenue),dec(i.ebit),dec(i.netIncome),dec(b.totalAssets),dec(b.equity)]]),'text/csv;charset=utf-8');
 if(kind==='informe')return download(`Oken_informe_${tag}.csv`,csv([['Öken · Informe interno de gestión (no auditado)'],[`${M.range.start} a ${M.range.effectiveEnd}`],[],...incRows(),[],...balRows(),[],...cfRows(),[],['Conciliación','Diferencia'],...M.st.checks.map(c=>[c.name,dec(c.diff)])]),'text/csv;charset=utf-8');
 if(kind==='json')return download(`Oken_informe_${tag}.json`,JSON.stringify({formato:'oken-corporate-report',version:F.version,noAuditado:true,periodo:M.range,comparable:M.cmp,moneda:'DOP',unidad:'centimos',empresas:M.cos.map(c=>({id:c.id,nombre:c.name,participacion:c.participacion})),resultados:i,balance:(({sections,...x})=>x)(b),flujo:f,patrimonio:M.st.equity,conciliaciones:M.st.checks,metricas:M.metrics,metodologia:F.METHOD},null,2),'application/json');
 if(kind==='drill'){const key=el.dataset.key,bal=el.dataset.bal==='1',accs=ACC_DRILL[key],from=bal?'0000-01-01':M.range.start;const rows=[['Fecha','Empresa','Origen','Tipo','Registro','Importe (débito +)']];for(const e of M.book.entries){if(e.date<from||e.date>M.range.effectiveEnd)continue;const v=e.lines.filter(l=>accs.includes(l[0])).reduce((a,l)=>a+l[1],0);if(v)rows.push([e.date,e.company,e.kind,e.src.type,e.src.id,dec(v)]);}return download(`Oken_detalle_${key}_${tag}.csv`,csv(rows),'text/csv;charset=utf-8');}
}

/* ───────── Render ───────── */
const RENDER={panorama,estados,consolidacion,rendimiento,capital:capitalSec,comercial:comercialSec,escenarios,inteligencia,informes};
function nav(){
 const top=`<nav class="ax-nav" aria-label="Secciones de Analítica avanzada"><div class="ax-tabs" role="tablist">${SECTIONS.map(([id,l])=>`<button type="button" role="tab" id="ax-tab-${id}" aria-selected="${S.section===id}" aria-controls="ax-panel" tabindex="${S.section===id?0:-1}" data-ax-sec="${id}">${esc(l)}</button>`).join('')}</div><label class="ax-f ax-nav-m"><span>Sección</span><select id="ax-sec-select">${SECTIONS.map(([id,l])=>`<option value="${id}"${S.section===id?' selected':''}>${esc(l)}</option>`).join('')}</select></label></nav>`;
 const cur=SECTIONS.find(x=>x[0]===S.section),subs=cur?.[2];
 const sub=subs?`<div class="ax-sub" role="group" aria-label="${esc(cur[1])}">${subs.map(([id,l])=>`<button type="button" aria-pressed="${S.sub[S.section]===id}" data-ax-sub="${id}">${esc(l)}</button>`).join('')}</div>`:'';
 return top+sub;
}
function render(root,rows){
 if(!root)return;
 const a=(()=>{try{return choraActive}catch(_){return{name:''}}})(),scope=window.OkenEnterprise?.scope?.()||'group';
 let body='',M=null;
 try{M=build(rows);body=M.cos.length?RENDER[S.section](M):empty('No hay empresas con datos en este alcance. Ajusta los filtros o registra operaciones.');}
 catch(err){console.error('Öken Analítica',err);body=`<p class="ax-empty">No se pudo calcular esta sección. Los datos no se modificaron. (${esc(err.message)})</p>`}
 const focus=doc.activeElement?.id;
 root.innerHTML=`<div class="ax-page"><header class="ax-head"><div><p class="ax-kicker">${scope==='group'?'Grupo':esc(a.name)} · Corporate Intelligence</p><h1>Analítica avanzada</h1></div></header>${M?filterBar(M):''}${nav()}<div id="ax-panel" role="tabpanel" aria-labelledby="ax-tab-${S.section}">${body}</div><div class="ax-tip" role="tooltip" hidden></div></div>`;
 if(focus){const el=doc.getElementById(focus);if(el)el.focus();}
}

/* ───────── Eventos ───────── */
const rerender=()=>{try{window.OkenEnterprise?.renderIntel?.()}catch(e){console.error(e)}};
const choraSave=fn=>{const r=reg();fn(r);if(typeof choraWrite==='function'&&!choraWrite(r))throw Error('No se pudo guardar el registro del grupo');MODEL=null;};
doc.addEventListener('click',async e=>{
 const t=e.target.closest('[data-ax-sec],[data-ax-sub],[data-ax-scope],[data-ax-co],[data-ax],[data-ax-go],[data-ax-drill],[data-ax-export],[data-ax-unlink],[data-ax-close],[data-ax-reopen]');if(!t||!t.closest('#view-inteligencia,.ax-dialog'))return;
 const d=t.dataset;
 if(d.axSec){S.section=d.axSec;rerender();doc.getElementById('ax-tab-'+S.section)?.focus();return}
 if(d.axSub){S.sub[S.section]=d.axSub;rerender();return}
 if(d.axScope){window.OkenEnterprise?.setScope(d.axScope);MODEL=null;rerender();window.OkenNav?.render?.();return}
 if(d.axCo){const all=reg().companies.map(c=>c.id);let sel=S.selected?S.selected.slice():all.slice();sel=sel.includes(d.axCo)?sel.filter(x=>x!==d.axCo):[...sel,d.axCo];S.selected=sel.length===all.length||!sel.length?null:sel;rerender();return}
 if(d.axGo){const [s,sub]=d.axGo.split(':');S.section=s;if(sub)S.sub[s]=sub;rerender();doc.getElementById('ax-panel')?.scrollIntoView({block:'start'});return}
 if(d.axDrill){drill(d.axDrill,d.axBal==='1');return}
 if(d.axExport){exportData(d.axExport,t);return}
 if(d.ax==='all-cos'){S.selected=null;rerender();return}
 if(d.ax==='print'){doc.body.classList.add('ax-printing');window.print();setTimeout(()=>doc.body.classList.remove('ax-printing'),300);return}
 if(d.ax==='close-dlg'){t.closest('dialog')?.close();return}
 if(d.axUnlink){const [seller,clienteId]=d.axUnlink.split('|');try{choraSave(r=>{r.intercompany=(r.intercompany||[]).filter(l=>!(l.seller===seller&&l.clienteId===clienteId))});toast('Vínculo intragrupo eliminado');rerender()}catch(err){toast(err.message,true)}return}
 if(d.axClose){await closePeriod(d.axClose);return}
 if(d.axReopen){const motivo=window.prompt('Motivo de la reapertura (queda en el historial):');if(!motivo||!motivo.trim())return;await change('Período reabierto','cierre',d.axReopen,()=>{const c=(state.cierres||[]).find(x=>x.hasta===d.axReopen&&!x.reabierto);if(!c)throw Error('Cierre no encontrado');c.reabierto=true;c.reabiertoEn=new Date().toISOString();c.motivoReapertura=motivo.trim()});MODEL=null;rerender();return}
});
doc.addEventListener('change',e=>{
 const t=e.target;if(!t.closest?.('#view-inteligencia'))return;
 const id=t.id;
 if(id==='ax-period'){S.period=t.value;if(t.value==='custom'&&!S.from){S.from=MODEL?.range.start||'';S.to=MODEL?.range.effectiveEnd||''}}
 else if(id==='ax-compare')S.compare=t.value;
 else if(id==='ax-macro'){S.macro=t.value;S.niche='ALL'}
 else if(id==='ax-niche')S.niche=t.value;
 else if(id==='ax-from')S.from=t.value;
 else if(id==='ax-to')S.to=t.value;
 else if(id==='ax-rate'){S.rate=Math.max(0,Math.min(100,Number(t.value)||0))}
 else if(id==='ax-report'){S.report=t.value;const k=REPORTS.find(x=>x[0]===t.value);if(k?.[2])S.period=k[2];if(t.value==='individual')window.OkenEnterprise?.setScope('company');if(['consolidado','segmento','estrategico','integral'].includes(t.value))window.OkenEnterprise?.setScope('group');MODEL=null}
 else if(id==='ax-sec-select'){S.section=t.value}
 else if(id==='ax-corp-tipo'){syncCorpForm(t.form);return}
 else return;
 rerender();
});
function syncCorpForm(form){if(!form)return;const v=form.tipo.value;for(const el of form.querySelectorAll('[data-for]'))el.hidden=el.dataset.for!==v;}
doc.addEventListener('submit',async e=>{
 const form=e.target.closest('[data-ax-form]');if(!form)return;e.preventDefault();
 try{
  if(form.dataset.axForm==='link'){const [seller,clienteId]=form.client.value.split('|'),buyer=form.buyer.value;if(seller===buyer)throw Error('Una empresa no puede venderse a sí misma');choraSave(r=>{r.intercompany=(r.intercompany||[]).filter(l=>!(l.seller===seller&&l.clienteId===clienteId));r.intercompany.push({seller,clienteId,buyer})});toast('Vínculo intragrupo guardado');rerender();}
  if(form.dataset.axForm==='own'){choraSave(r=>{for(const c of r.companies){const v=Number(form.elements[c.id]?.value);if(!(v>0&&v<=100))throw Error('Participación entre 0 y 100 % para '+c.name);c.participacion=Math.round(v*100)/100}});toast('Participaciones guardadas');rerender();}
  if(form.dataset.axForm==='corp'){
   const tipo=form.tipo.value,fecha=form.fecha.value,monto=Number(form.monto.value),concepto=form.concepto.value.trim();
   if(!F.CORP_TYPES[tipo])throw Error('Tipo no válido');if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha))throw Error('Fecha no válida');if(!(monto>0)||!Number.isFinite(monto))throw Error('Importe mayor que cero');if(!concepto)throw Error('Indica el concepto');
   const rec={id:uid('FIN'),fecha,tipo,monto:Math.round(monto*100)/100,concepto,moneda:'DOP',registradoEn:new Date().toISOString()};
   if(tipo==='activo'){rec.vidaUtilMeses=Math.max(1,Math.round(Number(form.vida.value)||0));rec.clase=form.clase.value==='intangible'?'intangible':'ppe'}
   if(tipo==='prestamo'&&form.vencimiento.value)rec.vencimiento=form.vencimiento.value;
   if(tipo==='amortizacion'){if(!form.prestamo.value)throw Error('Selecciona el préstamo');rec.prestamoId=form.prestamo.value}
   const ok=await change(F.CORP_TYPES[tipo].label+' registrado','finanzas',rec.id,()=>{if(!Array.isArray(state.finanzasCorp))state.finanzasCorp=[];state.finanzasCorp.push(rec)});
   if(ok){MODEL=null;rerender()}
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
 if(ok){MODEL=null;rerender()}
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

window.OkenAnalytics=Object.freeze({render,build:rows=>build(rows),state:S,sections:SECTIONS.map(x=>x[0]),risks,insights,forecast,ledgerFingerprint,reset(){MODEL=null}});
})();
