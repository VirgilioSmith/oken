/* Öken 22 · Componentes visuales reutilizables (gráficos del sistema de diseño)
   Uso declarativo: <div class="q-chart" id="…" data-q-chart='{"type":"bars"|"area", …}'></div>
   Se dibujan solos al aparecer en el documento y se redibujan al cambiar el tamaño de la ventana.
     bars: {labels:[…], series:{Nombre:[céntimos…]}, active:'Nombre', hi:índice destacado, fmt:'money'|'int'}
     area: {labels:[…], values:[céntimos…], fmt:'money'}
   Barras con extremos completamente redondeados, textura diagonal y distintas intensidades del acento;
   áreas con degradado; líneas de referencia discretas; tooltip mínimo y tabla equivalente para lectores
   de pantalla. Solo dibuja los datos que recibe: no calcula ni inventa cifras. */
(function(){
'use strict';
const doc=document;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const money=c=>(c<0?'−':'')+(typeof mon==='function'?mon(Math.abs(c)/100):(Math.abs(c)/100).toFixed(2));
const intTxt=v=>new Intl.NumberFormat('es-DO').format(v);
const fmtOf=f=>f==='int'?intTxt:money;
function short(c,f){const v=f==='int'?c:c/100,a=Math.abs(v),s=v<0?'−':'';if(a>=1e6)return s+(a/1e6).toLocaleString('es-DO',{maximumFractionDigits:1})+' M';if(a>=1e3)return s+Math.round(a/1e3)+' k';return s+Math.round(a)}
/** Importe grande con los céntimos atenuados (jerarquía tipográfica). */
function bigMoney(c){const s=money(c),i=s.lastIndexOf('.');return i>0?`${esc(s.slice(0,i))}<span class="q-cents">${esc(s.slice(i))}</span>`:esc(s)}
function delta(cur,prev,goodUp=true){
 if(prev==null||!Number.isFinite(prev))return '';
 if(prev===0)return cur===0?'<span class="q-badge is-flat">0 %</span>':'';
 const p=(cur-prev)/Math.abs(prev)*100,good=(p>=0)===goodUp;
 return `<span class="q-badge ${Math.abs(p)<.05?'is-flat':good?'':'is-down'}">${p>0?'+':p<0?'−':''}${Math.abs(p).toLocaleString('es-DO',{maximumFractionDigits:1})} %</span>`;
}
function step(span){const raw=span/4||1,p=Math.pow(10,Math.floor(Math.log10(raw))),f=raw/p;return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p}
let uid=0;
function table(cfg,rows){return `<table class="sr-only"><caption>${esc(cfg.title||'Datos del gráfico')}</caption><tbody>${rows.map(([l,v])=>`<tr><th scope="row">${esc(l)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`}

function drawBars(box,cfg){
 const f=fmtOf(cfg.fmt),name=cfg.active||Object.keys(cfg.series)[0],vals=cfg.series[name]||[],L=cfg.labels||[];
 const W=Math.max(260,box.clientWidth),H=Math.max(200,box.clientHeight||240),pl=44,pr=6,pt=34,pb=26,iw=W-pl-pr,ih=H-pt-pb;
 if(!vals.length){box.innerHTML='<p class="q-sub">Sin datos en el período.</p>';return}
 let lo=Math.min(0,...vals),hi=Math.max(1,...vals);const st=step(hi-lo);lo=Math.floor(lo/st)*st;hi=Math.ceil(hi/st)*st;
 const Y=v=>pt+ih-(v-lo)/(hi-lo)*ih,slot=iw/vals.length,bw=Math.max(8,Math.min(64,slot*.62)),X=i=>pl+slot*i+slot/2;
 const id='qh'+(++uid),hiIdx=Number.isInteger(cfg.hi)?cfg.hi:vals.length-1;
 let g='';for(let v=lo;v<=hi+1e-9;v+=st)g+=`<line class="q-grid" x1="${pl}" x2="${W-pr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="q-ax" x="${pl-10}" y="${(Y(v)+4).toFixed(1)}" text-anchor="end">${short(v,cfg.fmt)}</text>`;
 const bars=vals.map((v,i)=>{const y0=Y(0),y1=Y(v),top=Math.min(y0,y1),h=Math.max(Math.abs(y1-y0),2),r=Math.min(bw/2,h/2),x=X(i)-bw/2;
  const cls='q-bar'+(v<0?' is-neg':'')+(i===hiIdx?' is-hi':'');
  return `<rect class="${cls}" x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${r.toFixed(1)}"/>${i===hiIdx?'':`<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${r.toFixed(1)}" fill="url(#${id})" pointer-events="none"/>`}`;}).join('');
 const every=Math.max(1,Math.ceil(vals.length/12));
 const xl=L.map((l,i)=>i%every===0||i===L.length-1?`<text class="q-ax" x="${X(i).toFixed(1)}" y="${H-6}" text-anchor="middle">${esc(l)}</text>`:'').join('');
 const hv=vals[hiIdx],pv=vals[hiIdx-1];let tag='';
 if(Number.isFinite(hv)){const d=pv?((hv-pv)/Math.abs(pv)*100):null;const txt=cfg.tag||(d==null?short(hv,cfg.fmt):(d>0?'+':d<0?'−':'')+Math.abs(d).toLocaleString('es-DO',{maximumFractionDigits:1})+' %');
  tag=`<span class="q-tag" style="left:${X(hiIdx).toFixed(1)}px;top:${(Math.min(Y(0),Y(hv))-10).toFixed(1)}px">${esc(txt)}</span>`;}
 const hits=vals.map((v,i)=>`<rect data-i="${i}" x="${(pl+slot*i).toFixed(1)}" y="${pt}" width="${slot.toFixed(1)}" height="${ih}" fill="#000" fill-opacity="0" pointer-events="all"/>`).join('');
 box.innerHTML=`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc((cfg.title||'')+' · '+name)}"><defs><pattern id="${id}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.4" height="9" fill="#fff" opacity=".28"/></pattern></defs>${g}${bars}${xl}<g>${hits}</g></svg>${tag}<div class="q-tip" hidden></div>${table(cfg,vals.map((v,i)=>[L[i],f(v)]))}`;
 wireTip(box,i=>({x:X(i),y:Math.min(Y(0),Y(vals[i])),html:`<b>${esc(L[i])}</b><span>${esc(name)} · ${esc(f(vals[i]))}</span>`}));
}
function drawArea(box,cfg){
 const f=fmtOf(cfg.fmt),vals=cfg.values||[],L=cfg.labels||[];
 const W=Math.max(220,box.clientWidth),H=Math.max(120,box.clientHeight||160),pt=10,pb=10,ih=H-pt-pb;
 if(vals.length<2){box.innerHTML='<p class="q-sub">Sin datos suficientes.</p>';return}
 let lo=Math.min(...vals),hi=Math.max(...vals);if(hi===lo){hi+=1;lo-=1}const padv=(hi-lo)*.12;lo-=padv;hi+=padv;
 const X=i=>i*W/(vals.length-1),Y=v=>pt+ih-(v-lo)/(hi-lo)*ih,id='qa'+(++uid);
 const pts=vals.map((v,i)=>[X(i),Y(v)]);
 let d=`M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;for(let i=1;i<pts.length;i++){const [x0,y0]=pts[i-1],[x1,y1]=pts[i],cx=(x0+x1)/2;d+=` C${cx.toFixed(1)} ${y0.toFixed(1)},${cx.toFixed(1)} ${y1.toFixed(1)},${x1.toFixed(1)} ${y1.toFixed(1)}`}
 const refs=[.25,.5,.75].map(k=>`<line class="q-grid" x1="0" x2="${W}" y1="${(pt+ih*k).toFixed(1)}" y2="${(pt+ih*k).toFixed(1)}"/>`).join('');
 const zero=lo<0&&hi>0?`<line class="q-grid" x1="0" x2="${W}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" style="stroke-dasharray:none;opacity:.9"/>`:'';
 box.innerHTML=`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(cfg.title||'Tendencia')}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--d-accent)" stop-opacity=".30"/><stop offset="1" stop-color="var(--d-accent)" stop-opacity="0"/></linearGradient></defs>${refs}${zero}<path d="${d} L${W} ${H} L0 ${H} Z" fill="url(#${id})"/><path class="q-line" d="${d}"/><circle class="q-dot" cx="${pts.at(-1)[0].toFixed(1)}" cy="${pts.at(-1)[1].toFixed(1)}" r="5"/><g>${vals.map((v,i)=>`<rect data-i="${i}" x="${(X(i)-W/(vals.length-1)/2).toFixed(1)}" y="0" width="${(W/(vals.length-1)).toFixed(1)}" height="${H}" fill="#000" fill-opacity="0" pointer-events="all"/>`).join('')}</g></svg><div class="q-tip" hidden></div>${table(cfg,vals.map((v,i)=>[L[i],f(v)]))}`;
 wireTip(box,i=>({x:X(i),y:Y(vals[i]),html:`<b>${esc(L[i])}</b><span>${esc(f(vals[i]))}</span>`}));
}
function wireTip(box,at){
 const tip=box.querySelector('.q-tip');if(!tip)return;
 box.querySelectorAll('rect[data-i]').forEach(r=>{r.addEventListener('pointerenter',()=>{const p=at(Number(r.dataset.i));tip.innerHTML=p.html;tip.hidden=false;const w=tip.offsetWidth,left=Math.max(0,Math.min(box.clientWidth-w,p.x-w/2));tip.style.left=left+'px';tip.style.top=Math.max(0,p.y-tip.offsetHeight-14)+'px'});});
 box.addEventListener('pointerleave',()=>{tip.hidden=true});
}
function draw(box){
 let cfg;try{cfg=box._qcfg||JSON.parse(box.dataset.qChart)}catch(_){return}
 box._qcfg=cfg;box.dataset.qDrawn='1';
 if(!box.clientWidth)return;
 try{(cfg.type==='area'?drawArea:drawBars)(box,cfg)}catch(e){console.error('OkenUI chart',e)}
}
function mountAll(root=doc){root.querySelectorAll('[data-q-chart]:not([data-q-drawn])').forEach(draw)}
let raf=0;new MutationObserver(()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>mountAll())}).observe(doc.documentElement,{childList:true,subtree:true});
let rt=0;window.addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>doc.querySelectorAll('[data-q-drawn]').forEach(draw),120)});
/* Selector segmentado: <div class="q-seg" role="radiogroup" data-q-for="idDelGrafico"><button role="radio" data-q-key="Ingresos">… */
doc.addEventListener('click',e=>{const b=e.target.closest('.q-seg[data-q-for] [data-q-key]');if(!b)return;const seg=b.closest('.q-seg'),box=doc.getElementById(seg.dataset.qFor);if(!box)return;
 seg.querySelectorAll('[data-q-key]').forEach(x=>x.setAttribute('aria-checked',String(x===b)));if(!box._qcfg)draw(box);if(box._qcfg){box._qcfg.active=b.dataset.qKey;draw(box);}});
const seg=(forId,keys,active)=>`<div class="q-seg" role="radiogroup" aria-label="Serie" data-q-for="${esc(forId)}">${keys.map(k=>`<button type="button" role="radio" aria-checked="${k===active}" data-q-key="${esc(k)}">${esc(k)}</button>`).join('')}</div>`;
const chart=(id,cfg,cls='')=>`<div class="q-chart ${cls}" id="${esc(id)}" data-q-chart="${esc(JSON.stringify(cfg))}"></div>`;
const arrow=(attrs,label)=>`<button type="button" class="q-arrow" ${attrs} aria-label="${esc(label)}" title="${esc(label)}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg></button>`;
window.OkenUI=Object.freeze({version:'22.0.0',chart,seg,arrow,bigMoney,money,delta,mount:mountAll,redraw:()=>doc.querySelectorAll('[data-q-drawn]').forEach(draw)});
})();
