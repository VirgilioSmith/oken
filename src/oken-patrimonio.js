/* Öken 22.22 · Activos y patrimonio.
   Interfaz de gestión patrimonial de la empresa. No calcula nada por su cuenta: todas las cifras salen de OkenAssets
   (cartera, depreciación, evolución, rentabilidad, alertas, simulador) y del libro de OkenFinance, que son los mismos
   que usan los estados financieros. Persistencia: state.finanzasCorp (activos, capas de mejora, préstamos),
   state.activosEventos (historial), state.activosDocs (fotos y documentos) y state.egresos (mantenimiento, ligado por activoId). */
(function(){
  'use strict';
  const OA=window.OkenAssets,P=window.OkenPages;
  if(!OA||!P||typeof change!=='function'||typeof modal!=='function')return;
  const {pgHead,pgCard,pgTile,pgLedger,pgEmpty,pgBars,pgHbars,pgLegend}=P;
  const $=id=>document.getElementById(id);
  const esc=s=>safe(String(s??''));
  const U=OA.util,C=OA.C;
  const S={tab:'resumen',cur:'DOP',cls:'',asOf:'',hor:'1y',closed:new Set(),sim:'comprar',simAsset:'',simVals:{}};
  const TABS=[['resumen','Resumen'],['activos','Mis activos'],['evolucion','Evolución patrimonial'],['depreciacion','Depreciación'],['rentabilidad','Rentabilidad'],['mantenimiento','Mantenimiento'],['financiamiento','Financiamiento'],['inteligencia','Inteligencia patrimonial']];
  const HOR=[['3m','3 meses',3],['6m','6 meses',6],['1y','1 año',12],['3y','3 años',36],['5y','5 años',60],['10y','10 años',120],['all','Historial completo',0]];
  const STAGES=['Adquisición','Puesta en funcionamiento','Operación','Mantenimiento','Deterioro','Sustitución','Venta / retiro'];
  const OPER=['Pendiente de puesta en servicio','En operación','En mantenimiento','Deteriorado','En sustitución','Fuera de servicio'];
  const FIS=['Nuevo','Bueno','Regular','Deficiente'];
  const USO={consumo:'Consumo',productivo:'Productivo',inversion:'Inversión'};
  const asOf=()=>S.asOf||today();
  const fm=(c,cur=S.cur)=>mon(c/100,cur);
  const recs=()=>state.finanzasCorp||[];
  const rec=id=>recs().find(m=>m.id===id);
  const money0=v=>Math.max(0,Number(v)||0);
  const fold=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  const sel=(id,items,cur,extra='')=>`<select id="${id}" class="input" ${extra}>${items.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(cur)?'selected':''}>${esc(l)}</option>`).join('')}</select>`;
  const fld=(label,html,cls='')=>`<label class="${cls}"><span class="field">${label}</span>${html}</label>`;

  /* ── Datos ── */
  let D=null;
  function compute(){
    const all=OA.portfolio(state,asOf()).filter(r=>r.moneda===S.cur);
    const rows=all.filter(r=>!S.cls||r.categoria===S.cls);
    const live=rows.filter(r=>!r.disposed);
    const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
    const valued=live.filter(r=>r.market!==null);
    const fin=live.filter(r=>r.loan&&r.loan.outstandingShare>0);
    const prod=live.filter(r=>r.uso==='productivo'||r.uso==='inversion');
    const pr=live.map(r=>({r,p:OA.profitability(r,asOf())}));
    const prodP=pr.filter(x=>x.r.uso==='productivo'&&(x.r.ingresos>0||x.r.costos>0));
    const annNet=sum(prodP,x=>x.p.net/x.p.months*12),prodCost=sum(prodP,x=>x.r.cost);
    D={all,rows,live,valued,fin,prod,pr,
      cost:sum(live,r=>r.cost),book:sum(live,r=>r.book),accum:sum(live,r=>r.accum),impair:sum(live,r=>r.impair),
      market:sum(valued,r=>r.market),marketBook:sum(valued,r=>r.book),reval:sum(valued,r=>r.market-r.book),
      pending:sum(fin,r=>r.loan.outstandingShare),finValue:sum(fin,r=>r.market!==null?r.market:r.book),
      mant:sum(rows,r=>r.mantenimiento),roi:prodCost>0?annNet/prodCost:null,prodN:prodP.length};
    D.equity=sum(fin,r=>(r.market!==null?r.market:r.book)-r.loan.outstandingShare);
    return D;
  }
  const currencies=()=>{const s=new Set(['DOP']);for(const m of recs())if(m.tipo==='activo'&&m.moneda)s.add(String(m.moneda).toUpperCase());return [...s]};
  const classesIn=()=>OA.CLASSES.filter(c=>!c.virtual);
  const loans=()=>recs().filter(m=>m.tipo==='prestamo');
  const events=()=>state.activosEventos||[];
  const docs=id=>(state.activosDocs||[]).filter(d=>d.activoId===id);
  const nameOf=id=>{const m=rec(id);return m?m.concepto||m.id:id};

  /* ── Estructura de la página ── */
  function filters(){
    const cur=currencies();
    return `<div class="pt-bar" role="group" aria-label="Filtros del patrimonio">
 ${fld('Corte al',`<input id="pt-asof" class="input" type="date" value="${asOf()}" max="${today()}">`)}
 ${fld('Moneda',sel('pt-cur',cur.map(c=>[c,c==='DOP'?'RD$ · pesos':c]),S.cur))}
 ${fld('Clasificación',sel('pt-cls',[['','Todas'],...classesIn().map(c=>[c.id,c.label]),['inventario','Inventarios comerciales']],S.cls))}
 ${S.asOf&&S.asOf!==today()?`<button type="button" class="btn soft" data-pt="today">Volver a hoy</button>`:''}
</div>`;
  }
  function tabs(){return `<nav class="pt-tabs" role="tablist" aria-label="Vistas de activos">${TABS.map(([k,l])=>`<button type="button" role="tab" class="${k===S.tab?'is-on':''}" aria-selected="${k===S.tab}" data-pt-tab="${k}">${l}</button>`).join('')}</nav>`}
  function paint(){
    const root=$('view-activos');if(!root)return;
    compute();
    const body={resumen:vResumen,activos:vActivos,evolucion:vEvolucion,depreciacion:vDepreciacion,rentabilidad:vRentabilidad,mantenimiento:vMantenimiento,financiamiento:vFinanciamiento,inteligencia:vInteligencia}[S.tab]();
    const keep=root.querySelector('details.pt-keep[open]');void keep;
    root.innerHTML=`<div class="pg pg-assets pt">${pgHead('Activos y patrimonio','Lo que el negocio posee, cuánto vale, cuánto rinde y cuánto debe por ello. Cifras del mismo libro contable que los estados financieros.',`<button type="button" class="btn primary" data-pg="asset-new">＋ Registrar activo</button>`)}${filters()}${tabs()}<div class="pt-body" role="tabpanel">${body}</div></div>`;
  }
  const cap=(t,c)=>`<p class="pt-cap">${t}${c?` <b>${c}</b>`:''}</p>`;

  /* ═════ 1 · Resumen ═════ */
  function vResumen(){
    const d=D,n=d.live.length,cov=d.valued.length;
    const byCls=OA.CLASSES.filter(c=>!c.virtual).map(c=>({name:c.label,value:d.live.filter(r=>r.categoria===c.id).reduce((a,r)=>a+Math.max(0,r.book),0)/100})).filter(x=>x.value>0).sort((a,b)=>b.value-a.value);
    const inv=S.cur==='DOP'&&(!S.cls||S.cls==='inventario')?OA.inventoryValue(state):0;
    const al=OA.alerts(d.live.length?OA.portfolio(state,asOf()).filter(r=>r.moneda===S.cur):[],asOf(),rules()).slice(0,3);
    const ev=OA.evolution(state,{from:U.monthEnd(asOf(),-11),to:asOf(),asOf:asOf(),currency:S.cur});
    return `<div class="pg-grid">
 <div class="pg-card pg-feature pg-span2"><span>Valor contable actual</span><strong>${fm(d.book)}</strong><div class="pg-feature-foot"><span><b>${n}</b> activo${n===1?'':'s'}</span><span><b>${fm(d.cost)}</b> costo de adquisición</span><span><b>${d.cost?pct(100*d.book/d.cost):'—'}</b> del costo</span></div></div>
 ${pgTile('Depreciación acumulada',fm(d.accum),d.cost?`${pct(100*d.accum/d.cost)} del costo${d.impair?` · deterioro ${fm(d.impair)}`:''}`:'Sin activos registrados')}
 ${pgTile('Valor de mercado estimado',cov?fm(d.market):'Sin valoración',cov?`${cov} de ${n} activo${n===1?'':'s'} valorado${cov===1?'':'s'} por ti · el resto no se estima`:'Registra una valoración en el expediente de cada activo')}
 ${pgTile('Revalorización acumulada',cov?fm(d.reval):'—',cov?'Mercado menos contable en los valorados · no realizada: no es ingreso':'Se calcula con tus valoraciones')}
 ${pgTile('Activos financiados',String(d.fin.length),d.fin.length?`Capital pendiente ${fm(d.pending)}`:'Ningún activo con deuda pendiente')}
 ${pgTile('Patrimonio neto asociado',d.fin.length?fm(d.equity):'—',d.fin.length?'Valor de los activos financiados menos su deuda · la deuda no se resta del valor del activo':'Aplica a activos con financiamiento')}
 ${pgTile('Gasto de mantenimiento',fm(d.mant),d.cost?`${pct(100*d.mant/d.cost)} del costo de los activos`:'Sin gastos ligados a activos')}
 ${pgTile('Rendimiento de activos productivos',d.roi===null?'—':pct(100*d.roi),d.roi===null?'Marca activos como productivos y registra sus ingresos':`Anualizado sobre el costo · ${d.prodN} activo${d.prodN===1?'':'s'} con datos`)}
 ${pgCard('','Composición','Valor contable por clasificación',pgHbars(byCls,'Sin activos','Registra un activo para ver su composición.'))}
 ${pgCard(al.length?'pg-span2':'pg-span2','Lo que conviene revisar','Las tres alertas más importantes; el detalle y las alternativas están en Inteligencia patrimonial',al.length?`<ul class="pt-mini">${al.map(a=>`<li class="sev-${a.sev}"><b>${esc(a.titulo)}</b><span>${esc(a.que)}</span></li>`).join('')}</ul>`:pgEmpty('Sin alertas','Ningún activo cumple las condiciones de riesgo configuradas.'))}
 ${pgCard('pg-span4','Valor en los últimos 12 meses','Costo y valor contable al cierre de cada mes, con la depreciación real de cada período',lineChart(ev,{series:[['cost','Costo',1],['book','Valor contable',2]]},'Valor de los activos'))}
 ${inv?pgCard('pg-span2','Inventarios comerciales','Se leen del Inventario (costo FIFO de las existencias); no se deprecian ni se suman a los activos fijos',`<p class="pt-big">${fm(inv)}</p><p class="pt-cap">Para ver el detalle por producto abre <button type="button" class="btn soft" data-kx-go>Kardex</button></p>`):''}
</div>
<p class="pg-foot">Valor contable = costo − depreciación − deterioro. El valor de mercado y el de liquidación son estimaciones que tú registras; Öken no inventa valores y no los reconoce como ingreso.</p>`;
  }

  /* ═════ 2 · Mis activos ═════ */
  function vActivos(){
    const d=D,groups=new Map();
    for(const c of OA.CLASSES){if(c.virtual)continue;const rs=d.rows.filter(r=>r.categoria===c.id);if(!rs.length)continue;if(!groups.has(c.grupo))groups.set(c.grupo,new Map());groups.get(c.grupo).set(c,rs)}
    const inv=S.cur==='DOP'&&(!S.cls||S.cls==='inventario')?OA.inventoryValue(state):0;
    const row=r=>`<tr class="${r.disposed?'is-gone':''}"><td><button type="button" class="co-pick" data-pg="asset-open" data-id="${esc(r.id)}"><b>${esc(r.nombre)}</b><small class="ok-sub">${esc([r.m.subcategoria,r.m.serie&&('S/N '+r.m.serie),r.ubicacion].filter(Boolean).join(' · ')||('Alta '+dateText(r.m.fecha)))}</small></button></td>
 <td class="num">${fm(r.cost)}</td><td class="num">${r.disposed?'—':fm(r.book)}</td><td class="num">${r.disposed?'—':r.market===null?'<span class="ok-sub">Sin valoración</span>':fm(r.market)}</td><td><span class="pg-chip ${r.disposed?'':'is-on'}">${r.disposed?(r.disposal.tipo==='venta'?'Vendido':'Dado de baja'):esc(r.estadoOper)}</span></td></tr>`;
    const tree=[...groups].map(([g,cm])=>{
      const all=[...cm.values()].flat(),live=all.filter(r=>!r.disposed),tot=live.reduce((a,r)=>a+r.book,0);
      return `<details class="pt-group" data-pt-g="${esc(g)}" ${S.closed.has(g)?'':'open'}><summary><b>${esc(g)}</b><span>${all.length} activo${all.length===1?'':'s'}</span><strong>${fm(tot)}</strong></summary>
 ${[...cm].map(([c,rs])=>`<div class="pt-class"><h3>${esc(c.label)}<small>${esc(c.depreciable?OA.METHODS.find(x=>x.id===c.metodo)?.label||'':'No depreciable')}</small></h3><div class="pg-tw"><table class="pg-table as-table"><thead><tr><th>Activo</th><th class="num">Costo histórico</th><th class="num">Valor contable</th><th class="num">Mercado</th><th>Estado</th></tr></thead><tbody>${rs.map(row).join('')}</tbody></table></div></div>`).join('')}</details>`}).join('');
    return `${cap('Patrimonio → tipo → clasificación → activo individual. Abre un activo para ver su expediente completo.')}
${tree||pgEmpty(S.cls==='inventario'?'Los inventarios no se registran aquí':'Sin activos en esta vista','Registra el primer activo o cambia los filtros.')}
${inv?`<details class="pt-group" open><summary><b>Inventarios</b><span>Solo lectura</span><strong>${fm(inv)}</strong></summary><div class="pt-class"><h3>Inventarios comerciales<small>No depreciable</small></h3><p class="pt-cap">Valor FIFO de las existencias vigentes, leído del módulo de Inventario. No se duplica como activo fijo. <button type="button" class="btn soft" data-kx-go>Ver Kardex</button></p></div></details>`:''}`;
  }

  /* ═════ 3 · Evolución patrimonial ═════ */
  function range(){
    const h=HOR.find(x=>x[0]===S.hor)||HOR[2],a=asOf();
    const first=recs().filter(m=>m.tipo==='activo').map(m=>String(m.fecha).slice(0,10)).sort()[0]||a;
    let from=h[2]?U.monthEnd(a,-h[2]):first;if(first>from)from=first;
    return {from:U.monthEnd(from,0),months:h[2]||Math.max(12,U.monthsBetween(first,a)),proj:Math.min(120,h[2]||12)};
  }
  function bookAt(date){return OA.portfolio(state,date).filter(r=>r.moneda===S.cur&&!r.disposed).reduce((a,r)=>a+r.book,0)}
  function vEvolucion(){
    const r=range(),a=asOf();
    const hist=OA.evolution(state,{from:r.from,to:a,asOf:a,currency:S.cur});
    const full=OA.evolution(state,{from:r.from,to:a,asOf:a,projectMonths:r.proj,currency:S.cur});
    const proj=full.filter(x=>x.projected);
    const mom=bookAt(a)-bookAt(U.monthEnd(a,-1)),prevM=bookAt(U.monthEnd(a,-1)),prevY=bookAt(U.monthEnd(a,-12)),now=D.live.reduce((s,x)=>s+x.book,0);
    const avgAge=D.live.length?D.live.reduce((s,x)=>s+x.age,0)/D.live.length:null;
    const shares=D.live.map(x=>Math.max(0,x.book)),tot=shares.reduce((s,x)=>s+x,0);
    const hhi=tot?shares.reduce((s,x)=>s+Math.pow(x/tot,2),0):null;
    const barsAcq=hist.map(x=>({label:x.month.slice(2),acq:x.acqAmt/100,sale:x.salesAmt/100}));
    const barsDep=full.map(x=>({label:x.month.slice(2),dep:x.dep/100,cls:x.projected?'is-future':''}));
    const vals=events().filter(e=>e.tipo==='valoracion'||e.tipo==='deterioro').filter(e=>{const m=rec(e.activoId);return m&&(m.moneda||'DOP')===S.cur}).sort((x,y)=>String(y.fecha).localeCompare(String(x.fecha))).slice(0,8);
    const byCls=OA.CLASSES.filter(c=>!c.virtual).map(c=>({name:c.label,value:D.live.filter(x=>x.categoria===c.id).reduce((s,x)=>s+Math.max(0,x.book),0)/100})).filter(x=>x.value>0).sort((x,y)=>y.value-x.value);
    const hasMkt=hist.some(x=>x.marketCover>0);
    const last=hist[hist.length-1];
    return `<div class="pt-hor" role="group" aria-label="Horizonte">${HOR.map(([k,l])=>`<button type="button" class="pg-chip ${k===S.hor?'is-on':''}" data-pt-hor="${k}" aria-pressed="${k===S.hor}">${l}</button>`).join('')}</div>
<div class="pg-grid">
 ${pgTile('Crecimiento mensual',prevM?pct(100*(now-prevM)/prevM):'—',`${fm(mom)} frente al cierre del mes anterior`)}
 ${pgTile('Crecimiento anual',prevY?pct(100*(now-prevY)/prevY):'—',prevY?'Frente al mismo corte de hace 12 meses':'Aún no hay 12 meses de historia')}
 ${pgTile('Edad promedio',avgAge===null?'—':(avgAge/12).toFixed(1)+' años',`${D.live.length} activo${D.live.length===1?'':'s'} vigente${D.live.length===1?'':'s'}`)}
 ${pgTile('Proyección del valor contable',proj.length?fm(proj[proj.length-1].book):'—',proj.length?`En ${r.proj} mes${r.proj===1?'':'es'}, sin nuevas compras ni ventas`:'Sin activos que proyectar')}
 ${pgCard('pg-span4','Valor de los activos','Costo, valor contable'+(hasMkt?' y mercado':'')+'. Cada mes usa el valor que realmente tenía en ese cierre; la línea punteada es proyección.',lineChart(full,{series:[['cost','Costo histórico',1],['book','Valor contable',2],...(hasMkt?[['market','Mercado (tus valoraciones)',3]]:[])],proj:true},'Valor de los activos')+(last&&hasMkt?`<p class="pt-cap">El mercado se grafica solo con los activos valorados (${last.marketCover} de ${last.count} al cierre).</p>`:''))}
 ${pgCard('pg-span2','Adquisiciones y ventas','Monto adquirido y precio cobrado por ventas, por mes',`${pgLegend([{cls:'is-a',name:'Adquisiciones'},{cls:'is-b',name:'Ventas'}])}${pgBars(barsAcq,[{key:'acq',cls:'is-a',name:'Adquisiciones'},{key:'sale',cls:'is-b',name:'Ventas'}],'Adquisiciones y ventas por mes',barsAcq.length-1)}`)}
 ${pgCard('pg-span2','Depreciación mensual','Registrada y proyectada',`${pgLegend([{cls:'is-a',name:'Registrada'},{cls:'is-b',name:'Proyectada'}])}${pgBars(barsDep,[{key:'dep',cls:'is-a',name:'Depreciación'}],'Depreciación mensual',hist.length-1)}`)}
 ${pgCard('pg-span2','Valoraciones y deterioros','Últimos registros (memoria informativa; no son ingresos)',vals.length?`<ul class="pt-mini">${vals.map(e=>`<li><b>${esc(nameOf(e.activoId))}</b><span>${dateText(e.fecha)} · ${e.tipo==='deterioro'?`Deterioro ${fm(C(e.monto))}`:`Mercado ${e.mercado===''||e.mercado===undefined?'—':fm(C(e.mercado))}`}</span></li>`).join('')}</ul>`:pgEmpty('Sin valoraciones ni deterioros','Se registran desde el expediente de cada activo.'))}
 ${pgCard('','Concentración','Valor contable por clasificación'+(hhi!==null?` · índice HHI ${(hhi*10000).toFixed(0)}`:''),pgHbars(byCls,'Sin activos','Nada que concentrar.'))}
</div>
<details class="pt-data"><summary>Ver datos mes a mes</summary><div class="pg-tw"><table class="pg-table"><thead><tr><th>Cierre</th><th class="num">Activos</th><th class="num">Costo</th><th class="num">Valor contable</th><th class="num">Mercado</th><th class="num">Depreciación del mes</th></tr></thead><tbody>${full.map(x=>`<tr class="${x.projected?'is-future':''}"><td>${x.month}${x.projected?' · proyectado':''}</td><td class="num">${x.count}</td><td class="num">${fm(x.cost)}</td><td class="num">${fm(x.book)}</td><td class="num">${x.marketCover?fm(x.market):'—'}</td><td class="num">${fm(x.dep)}</td></tr>`).join('')}</tbody></table></div></details>`;
  }

  /* Línea de valor: SVG con título, serie proyectada punteada y datos por mes en <title>. */
  function lineChart(rows,{series,proj},label){
    if(!rows.length||!rows.some(x=>series.some(s=>x[s[0]]>0)))return pgEmpty('Sin datos para graficar','Registra un activo para ver su evolución.');
    const W=1000,H=300,L=70,R=16,T=14,B=34,pw=W-L-R,ph=H-T-B;
    const vals=rows.flatMap(x=>series.map(s=>x[s[0]]||0)),max=Math.max(1,...vals),mag=10**Math.floor(Math.log10(max)),step=[1,2,2.5,5,10].map(m=>m*mag/4).find(st=>st*4>=max)||max/4,top=step*4;
    const X=i=>L+(rows.length===1?pw/2:pw*i/(rows.length-1)),Y=v=>T+ph-ph*v/top;
    const firstProj=rows.findIndex(x=>x.projected);
    const path=(key,from,to)=>rows.slice(from,to).map((x,i)=>(i?'L':'M')+X(from+i).toFixed(1)+' '+Y(x[key]||0).toFixed(1)).join(' ');
    const cls=['','is-c1','is-c2','is-c3'];
    const lines=series.map(([k,nm,i])=>{
      if(k==='market'){const pts=rows.map((x,j)=>x.marketCover?`<circle cx="${X(j).toFixed(1)}" cy="${Y(x.market).toFixed(1)}" r="3" class="pt-ln ${cls[i]}"/>`:'').join('');return pts}
      const cut=proj&&firstProj>0?firstProj:rows.length;
      return `<path d="${path(k,0,cut)}" class="pt-ln ${cls[i]}" fill="none"/>${proj&&firstProj>0?`<path d="${path(k,firstProj-1,rows.length)}" class="pt-ln pt-proj ${cls[i]}" fill="none"/>`:''}`}).join('');
    const ticks=[0,1,2,3,4].map(i=>i*step);
    const nx=Math.min(6,rows.length),xs=Array.from({length:nx},(_,i)=>Math.round(i*(rows.length-1)/Math.max(1,nx-1)));
    const hit=rows.map((x,i)=>`<rect x="${(X(i)-pw/rows.length/2).toFixed(1)}" y="${T}" width="${(pw/rows.length).toFixed(1)}" height="${ph}" fill="transparent"><title>${x.month}${x.projected?' (proyección)':''}: ${series.map(s=>s[1]+' '+fm(x[s[0]]||0)).join(' · ')}</title></rect>`).join('');
    return `${pgLegend(series.map(s=>({cls:'pt-key '+cls[s[2]],name:s[1]})))}<figure class="pt-fig"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}" preserveAspectRatio="xMidYMid meet"><title>${esc(label)}</title>
 ${ticks.map(t=>`<line x1="${L}" x2="${W-R}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" class="pt-grid"/><text x="${L-8}" y="${(Y(t)+4).toFixed(1)}" text-anchor="end" class="pt-tick">${compact(t/100)}</text>`).join('')}
 ${xs.map(i=>`<text x="${X(i).toFixed(1)}" y="${H-10}" text-anchor="middle" class="pt-tick">${rows[i].month}</text>`).join('')}
 ${lines}${hit}</svg></figure>`;
  }

  /* ═════ 4 · Depreciación ═════ */
  function vDepreciacion(){
    const a=asOf(),yr=a.slice(0,4),d=D,mk=a.slice(0,7);
    const ctx={records:recs(),events:events()};
    const data=d.live.map(r=>{
      const dep=OA.usesEngine(r.m,ctx)?OA.schedule(r.m,{...ctx,asOf:'9999-12-31'}).rows:OA.legacySchedule(r.m,'9999-12-31').rows;
      const layers=r.layers.flatMap(l=>OA.schedule(l,{...ctx,asOf:'9999-12-31'}).rows);
      const all=[...dep,...layers];
      return {r,month:all.filter(x=>x.month===mk).reduce((s,x)=>s+x.dep,0),year:all.filter(x=>x.month.slice(0,4)===yr&&x.date<=a).reduce((s,x)=>s+x.dep,0),next:all.filter(x=>x.date>a).slice(0,1).reduce((s,x)=>s+x.dep,0)};
    });
    const totM=data.reduce((s,x)=>s+x.month,0),totY=data.reduce((s,x)=>s+x.year,0);
    const full=OA.evolution(state,{from:U.monthEnd(a,-11),to:a,asOf:a,projectMonths:12,currency:S.cur});
    const bars=full.map(x=>({label:x.month.slice(2),dep:x.dep/100,cls:x.projected?'is-future':''}));
    const mkt=d.valued.length?fm(d.market):'Sin valoración',liq=d.live.filter(r=>r.liquidation!==null);
    return `<div class="pg-grid">
 ${pgTile('Depreciación del mes',fm(totM),'Gasto no monetario: no sale efectivo')}
 ${pgTile(`Depreciación de ${yr}`,fm(totY),'Acumulado del año al corte')}
 ${pgTile('Depreciación acumulada',fm(d.accum),d.cost?`${pct(100*d.accum/d.cost)} del costo`:'')}
 ${pgTile('Deterioro acumulado',fm(d.impair),'Pérdida de valor registrada aparte')}
 ${pgCard('pg-span4','Cuatro valores que no se mezclan','Cada uno responde una pregunta distinta',`<dl class="pg-ledger pt-vals"><div><dt>Costo histórico</dt><dd>${fm(d.cost)}</dd></div><div><dt>Valor contable</dt><dd>${fm(d.book)}</dd></div><div><dt>Valor de mercado estimado</dt><dd>${mkt}</dd></div><div><dt>Valor de liquidación estimado</dt><dd>${liq.length?fm(liq.reduce((s,r)=>s+r.liquidation,0)):'Sin valoración'}</dd></div></dl>`)}
 ${pgCard('pg-span4','Depreciación por mes','Últimos 12 meses registrados y próximos 12 proyectados',`${pgLegend([{cls:'is-a',name:'Registrada'},{cls:'is-b',name:'Proyectada'}])}${pgBars(bars,[{key:'dep',cls:'is-a',name:'Depreciación'}],'Depreciación por mes',11)}`)}
 ${pgCard('pg-span4','Depreciación por activo','Método, cuota y vida restante. Los cambios de vida útil o residual aplican hacia adelante.',data.length?`<div class="pg-tw"><table class="pg-table"><thead><tr><th>Activo</th><th>Método</th><th class="num">Cuota del mes</th><th class="num">Del año</th><th class="num">Acumulada</th><th class="num">Valor contable</th><th class="num">Vida restante</th><th></th></tr></thead><tbody>${data.map(({r,month,year})=>`<tr><td><button type="button" class="co-pick" data-pg="asset-open" data-id="${esc(r.id)}"><b>${esc(r.nombre)}</b><small class="ok-sub">${esc(r.cls.label)}</small></button></td><td>${esc(r.cls.depreciable||r.method!=='legacy'?(OA.METHODS.find(x=>x.id===r.method)?.label||r.method):'No depreciable')}</td><td class="num">${fm(month)}</td><td class="num">${fm(year)}</td><td class="num">${fm(r.accum)}</td><td class="num">${fm(r.book)}</td><td class="num">${r.remaining===null?'—':r.remaining+' m'}</td><td class="pg-row-acts">${r.cls.depreciable?`<button type="button" class="btn soft" data-pt-ev="estimacion" data-id="${esc(r.id)}">Cambiar vida útil</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:pgEmpty('Sin activos depreciables','Registra un activo para ver su calendario.'))}
</div>
<details class="pt-data"><summary>Cómo se calcula cada método</summary><dl class="pt-methods">${OA.METHODS.map(m=>`<div><dt>${esc(m.label)}</dt><dd>${esc(m.nota)}</dd></div>`).join('')}</dl></details>`;
  }

  /* ═════ 5 · Rentabilidad ═════ */
  function vRentabilidad(){
    const d=D,tot=d.pr.reduce((a,x)=>({i:a.i+x.p.ingresos,c:a.c+x.p.costos,m:a.m+x.p.mantenimiento,f:a.f+x.p.finance,n:a.n+x.p.net}),{i:0,c:0,m:0,f:0,n:0});
    const verdict=(r,p)=>r.uso==='consumo'?['Consumo','is-muted','Activo de consumo: no se mide por rentabilidad']:p.ingresos===0&&p.costos===0&&p.mantenimiento===0?['Sin datos','is-muted','Registra ingresos y costos para evaluarlo']:p.net>=0?['Genera valor','is-good','Beneficio neto positivo']:['Es una carga','is-bad','Sus costos superan sus ingresos'];
    return `<div class="pg-grid">
 ${pgTile('Ingresos atribuidos',fm(tot.i),'Registrados por activo (no son ventas del negocio)')}
 ${pgTile('Costos y mantenimiento',fm(tot.c+tot.m),`Operativos ${fm(tot.c)} · mantenimiento ${fm(tot.m)}`)}
 ${pgTile('Costo financiero',fm(tot.f),'Intereses y comisiones de la deuda ligada')}
 ${pgTile('Beneficio neto',fm(tot.n),'Ingresos − costos − mantenimiento − costo financiero')}
 ${pgCard('pg-span4','Rentabilidad por activo','Beneficio neto = ingresos − costo operativo − mantenimiento − costo financiero. ROI = beneficio ÷ costo. TCO = costo + operación + mantenimiento + financiamiento.',d.pr.length?`<div class="pg-tw"><table class="pg-table"><thead><tr><th>Activo</th><th>Uso</th><th class="num">Ingresos</th><th class="num">Costos y mant.</th><th class="num">Neto</th><th class="num">ROI (anual)</th><th class="num">Recuperación</th><th class="num">TCO</th><th>Lectura</th><th></th></tr></thead><tbody>${d.pr.map(({r,p})=>{const v=verdict(r,p);return `<tr><td><button type="button" class="co-pick" data-pg="asset-open" data-id="${esc(r.id)}"><b>${esc(r.nombre)}</b></button></td><td>${USO[r.uso]||'Consumo'}</td><td class="num">${fm(p.ingresos)}</td><td class="num">${fm(p.costos+p.mantenimiento)}</td><td class="num">${fm(p.net)}</td><td class="num">${p.roi===null?'—':pct(100*p.roi)}<small class="ok-sub">${p.annual===null?'':pct(100*p.annual)+' / año'}</small></td><td class="num">${p.payback===null?'—':p.payback+' m'}</td><td class="num">${fm(p.tco)}</td><td><span class="pg-chip ${v[1]}" title="${esc(v[2])}">${v[0]}</span></td><td class="pg-row-acts"><button type="button" class="btn soft" data-pt-ev="ingreso" data-id="${esc(r.id)}" title="Registrar ingreso atribuido">＋ Ingreso</button><button type="button" class="btn soft" data-pt-ev="costo" data-id="${esc(r.id)}" title="Registrar costo operativo">＋ Costo</button></td></tr>`}).join('')}</tbody></table></div>`:pgEmpty('Sin activos vigentes','Registra un activo para medir su rentabilidad.'))}
</div>
<p class="pg-foot">Tipo de uso: <b>consumo</b> (no genera ingresos propios), <b>productivo</b> (genera ingresos) o <b>inversión</b> (busca valorizarse). Se cambia en el expediente. Los ingresos aquí son atribuciones tuyas por activo y no se suman a las ventas.</p>`;
  }

  /* ═════ 6 · Mantenimiento ═════ */
  function vMantenimiento(){
    const ids=new Set(D.rows.map(r=>r.id));
    const list=events().filter(e=>['mantenimiento','mejora'].includes(e.tipo)&&ids.has(e.activoId)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
    const mant=list.filter(e=>e.tipo==='mantenimiento'),rep=mant.filter(e=>e.subtipo==='reparacion'),mej=list.filter(e=>e.tipo==='mejora');
    const sum=a=>a.reduce((s,e)=>s+C(e.monto),0);
    const by=D.rows.map(r=>({name:r.nombre,value:r.mantenimiento/100})).filter(x=>x.value>0).sort((a,b)=>b.value-a.value);
    return `<div class="pg-grid">
 ${pgTile('Gasto de mantenimiento',fm(D.mant),D.cost?`${pct(100*D.mant/D.cost)} del costo · gasto del período, no capitalizado`:'')}
 ${pgTile('Intervenciones',String(mant.length),`${mant.length-rep.length} mantenimiento${mant.length-rep.length===1?'':'s'} · ${rep.length} reparación${rep.length===1?'':'es'}`)}
 ${pgTile('Mejoras capitalizadas',fm(sum(mej)),`${mej.length} mejora${mej.length===1?'':'s'} que aumentan el costo del activo y se deprecian`)}
 ${pgTile('Activos con más gasto',by[0]?esc(by[0].name):'—',by[0]?mon(by[0].value,S.cur):'Sin gastos registrados')}
 ${pgCard('pg-span2','Gasto por activo','Mantenimiento y reparaciones acumulados',pgHbars(by,'Sin gasto de mantenimiento','Registra un mantenimiento desde el activo.'))}
 ${pgCard('pg-span2','Registrar','Elige el activo y qué se hizo',`<div class="pt-form1">${fld('Activo',sel('pt-m-asset',D.live.map(r=>[r.id,r.nombre]),'',D.live.length?'':'disabled'))}<div class="pt-btns"><button type="button" class="btn primary" data-pt-mnt="mantenimiento" ${D.live.length?'':'disabled'}>Mantenimiento o reparación</button><button type="button" class="btn soft" data-pt-mnt="mejora" ${D.live.length?'':'disabled'}>Mejora capitalizable</button></div></div><p class="pt-cap">El mantenimiento crea un gasto real en Egresos (sin duplicados) ligado al activo. Una mejora se capitaliza y se deprecia desde su fecha.</p>`)}
 ${pgCard('pg-span4','Historial','Del más reciente al más antiguo',list.length?`<div class="pg-tw"><table class="pg-table"><thead><tr><th>Fecha</th><th>Activo</th><th>Tipo</th><th>Detalle</th><th class="num">Monto</th></tr></thead><tbody>${list.map(e=>`<tr><td>${dateText(e.fecha)}</td><td><button type="button" class="co-pick" data-pg="asset-open" data-id="${esc(e.activoId)}"><b>${esc(nameOf(e.activoId))}</b></button></td><td>${e.tipo==='mejora'?'Mejora capitalizada':e.subtipo==='reparacion'?'Reparación':'Mantenimiento'}</td><td>${esc(e.concepto||e.notas||'')}</td><td class="num">${fm(C(e.monto))}</td></tr>`).join('')}</tbody></table></div>`:pgEmpty('Sin intervenciones registradas','Cada mantenimiento queda ligado al activo y a los egresos.'))}
</div>`;
  }

  /* ═════ 7 · Financiamiento ═════ */
  function vFinanciamiento(){
    const d=D,fin=d.live.filter(r=>r.loan);
    const linked=new Set(fin.map(r=>r.loan.loan.id)),free=loans().filter(l=>!linked.has(l.id)&&(l.moneda||'DOP')===S.cur);
    const sum=f=>fin.reduce((s,r)=>s+f(r),0);
    return `<div class="pg-grid">
 ${pgTile('Valor de los activos financiados',fm(sum(r=>r.market!==null?r.market:r.book)),'Mercado cuando existe; si no, valor contable')}
 ${pgTile('Capital pendiente',fm(sum(r=>r.loan.outstandingShare)),'Deuda: se muestra aparte, nunca restada del valor del activo')}
 ${pgTile('Costo financiero acumulado',fm(sum(r=>r.loan.financeCost)),`Intereses ${fm(sum(r=>r.loan.interestShare))} · comisiones y seguro ${fm(sum(r=>r.loan.feesShare))}`)}
 ${pgTile('Patrimonio neto',fm(sum(r=>(r.market!==null?r.market:r.book)-r.loan.outstandingShare)),'Valor de los activos menos la deuda ligada')}
 ${pgCard('pg-span4','Activos con financiamiento','Capital pendiente = préstamo − amortizaciones. Los intereses y comisiones salen de los movimientos ligados al préstamo.',fin.length?`<div class="pg-tw"><table class="pg-table"><thead><tr><th>Activo</th><th>Préstamo</th><th class="num">Valor</th><th class="num">Capital pendiente</th><th class="num">Intereses pagados</th><th class="num">Comisiones y seguro</th><th class="num">Costo financiero</th><th class="num">Patrimonio neto</th></tr></thead><tbody>${fin.map(r=>{const v=r.market!==null?r.market:r.book,l=r.loan;return `<tr class="${l.outstandingShare>v?'is-warn':''}"><td><button type="button" class="co-pick" data-pg="asset-open" data-id="${esc(r.id)}"><b>${esc(r.nombre)}</b><small class="ok-sub">${r.market!==null?'Valor de mercado':'Valor contable'}</small></button></td><td>${esc(l.loan.concepto||l.loan.id)}</td><td class="num">${fm(v)}</td><td class="num">${fm(l.outstandingShare)}</td><td class="num">${fm(l.interestShare)}</td><td class="num">${fm(l.feesShare)}</td><td class="num">${fm(l.financeCost)}</td><td class="num">${fm(v-l.outstandingShare)}</td></tr>`}).join('')}</tbody></table></div>`:pgEmpty('Ningún activo está ligado a un préstamo','Al registrar un activo puedes financiarlo, o ligar un préstamo existente desde su expediente.'))}
 ${free.length?pgCard('pg-span4','Préstamos sin activo ligado','Ábrelos desde el expediente de un activo para ligarlos',`<ul class="pt-mini">${free.map(l=>`<li><b>${esc(l.concepto||'Préstamo')}</b><span>${dateText(l.fecha)} · ${fm(C(l.monto))}</span></li>`).join('')}</ul>`):''}
</div>
<p class="pg-foot">Recibir un préstamo no es ingreso y amortizar capital no es gasto; los intereses y comisiones sí son gastos financieros. Todo se registra en Finanzas con sus asientos propios, y el activo conserva su valor independiente de la deuda.</p>`;
  }

  /* ═════ 8 · Inteligencia patrimonial ═════ */
  const rules=()=>({...OA.RULES,...(state.settings?.activosReglas||{})});
  const SIM={
    comprar:{t:'Comprar un activo',f:[['costo','Costo',0],['financiado','Parte financiada',0],['tasa','Tasa anual %',12],['meses','Plazo en meses',12],['vida','Vida útil en meses',60],['residual','Valor residual',0]]},
    vender:{t:'Vender un activo',f:[['valorContable','Valor contable',0],['precio','Precio de venta',0],['deuda','Deuda que se cancela con la venta',0]]},
    financiar:{t:'Financiar una compra',f:[['costo','Costo',0],['financiado','Parte financiada',0],['tasa','Tasa anual %',12],['meses','Plazo en meses',24]]},
    sustituir:{t:'Sustituir un activo',f:[['precioVenta','Precio de venta del actual',0],['valorContable','Valor contable del actual',0],['costoNuevo','Costo del nuevo',0]]},
    reparar:{t:'Reparar o reemplazar',f:[['costoReparacion','Costo de reparar',0],['mesesExtra','Meses de servicio que da la reparación',12],['costoNuevo','Costo del nuevo',0],['vidaNuevo','Vida del nuevo en meses',60],['precioVenta','Lo que se recupera vendiendo el actual',0]]},
    vida:{t:'Cambiar la vida útil',f:[['costo','Costo',0],['fecha','Fecha de compra',today()],['vidaActual','Vida útil actual en meses',60],['restanteActual','Meses restantes hoy',36],['vidaNueva','Nueva vida restante en meses',48],['residual','Valor residual',0],['valorContable','Valor contable hoy',0]]},
    proyectar:{t:'Proyectar la depreciación',f:[['costo','Costo',0],['residual','Valor residual',0],['vida','Vida útil en meses',60]]},
    liquidar:{t:'Liquidar una obligación',f:[['deuda','Saldo de la deuda',0],['efectivo','Efectivo que se usa',0],['tasa','Tasa anual %',12],['mesesRestantes','Meses que quedaban',12]]}
  };
  function simPrefill(id){
    const r=D.live.find(x=>x.id===id);if(!r)return {};
    const c=x=>Math.round(x)/100,life=Math.round(Number(r.m.vidaUtilMeses)||0);
    return {valorContable:c(r.book),costo:c(r.cost),precio:r.market!==null?c(r.market):c(r.book),deuda:r.loan?c(r.loan.outstandingShare):0,vidaActual:life,restanteActual:r.remaining??0,residual:Number(r.m.residual)||0,vida:life||60,fecha:r.start,precioVenta:r.market!==null?c(r.market):c(r.book),costoNuevo:c(r.cost)};
  }
  function vInteligencia(){
    const rows=OA.portfolio(state,asOf()).filter(r=>r.moneda===S.cur&&(!S.cls||r.categoria===S.cls));
    const al=OA.alerts(rows,asOf(),rules()),R=rules();
    const def=SIM[S.sim],pre=simPrefill(S.simAsset);
    const val=(k,d)=>S.simVals[S.sim+'.'+k]!==undefined?S.simVals[S.sim+'.'+k]:pre[k]!==undefined?pre[k]:d;
    return `<div class="pg-grid">
 ${pgCard('pg-span4',`Alertas patrimoniales · ${al.length}`,'Cada alerta explica qué ocurre, por qué importa y qué puedes hacer. Los umbrales son tuyos.',al.length?`<div class="pt-alerts">${al.map(a=>`<details class="pt-alert sev-${a.sev}"><summary><span class="pg-chip">${a.sev==='alta'?'Alta':a.sev==='media'?'Media':'Baja'}</span><b>${esc(a.titulo)}</b></summary><dl><div><dt>Qué ocurre</dt><dd>${esc(a.que)}</dd></div><div><dt>Por qué importa</dt><dd>${esc(a.porque)}</dd></div><div><dt>Alternativas</dt><dd><ul>${a.alt.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></dd></div></dl>${a.refs.length?`<p class="pt-row-acts">${a.refs.slice(0,3).map(id=>`<button type="button" class="btn soft" data-pg="asset-open" data-id="${esc(id)}">Abrir ${esc(nameOf(id))}</button>`).join('')}</p>`:''}</details>`).join('')}</div>`:pgEmpty('Sin alertas','Ningún activo cumple las condiciones de riesgo configuradas.'),
      `<details class="pt-thr"><summary>Umbrales</summary><form data-form="pt-rules" class="formgrid">${[['finVidaMeses','Meses de vida restante para avisar'],['mantRatio','Mantenimiento / costo (0–1)'],['improductivoMeses','Meses sin ingresos (productivos)'],['concentracion','Concentración máxima (0–1)'],['vencimientoDias','Días de aviso de garantía y seguro'],['valoracionVencidaMeses','Meses para considerar vieja una valoración'],['ventaPlusvaliaPct','Plusvalía para sugerir venta (0–1)']].map(([k,l])=>fld(l,`<input class="input" id="pr-${k}" type="number" step="any" min="0" value="${R[k]}">`)).join('')}${footButtons('Guardar umbrales')}</form></details>`)}
 ${pgCard('pg-span4','Simulador','Calcula el impacto antes de decidir. No guarda nada ni toca tus registros.',`<div class="pt-sim"><div class="pt-simf">${fld('Escenario',sel('pt-sim',Object.entries(SIM).map(([k,v])=>[k,v.t]),S.sim))}${fld('Partir de un activo',sel('pt-sim-asset',[['','Ninguno (valores manuales)'],...D.live.map(r=>[r.id,r.nombre])],S.simAsset))}</div><form id="pt-sim-form" class="formgrid">${def.f.map(([k,l,d])=>fld(l,`<input class="input" id="sm-${k}" type="${k==='fecha'?'date':'number'}" step="any" ${k==='fecha'?'':'min="0"'} value="${esc(val(k,d))}">`)).join('')}<div class="formfoot"><button type="submit" class="btn primary">Calcular</button></div></form><div id="pt-sim-out" aria-live="polite">${S.simOut||''}</div></div>`)}
</div>`;
  }
  function runSim(){
    const def=SIM[S.sim],p={};
    for(const [k,,d] of def.f){const el=$('sm-'+k);const v=el?el.value:'';S.simVals[S.sim+'.'+k]=v;p[k]=k==='fecha'?v:Number(v)||0}
    if(S.sim==='comprar'||S.sim==='financiar'){if(p.financiado>p.costo)return toast('La parte financiada no puede superar el costo',true)}
    const r=OA.simulate(S.sim,p,null),e=r.effects,sg=c=>(c>0?'+':'')+fm(c);
    const eff=[['Efectivo',e.cash],['Activos',e.assets],['Pasivos',e.liabilities],['Resultado en 12 meses',e.income12],['Patrimonio',e.equity]];
    S.simOut=`<div class="pt-res"><h3>Resultado del escenario</h3><dl class="pg-ledger">${r.lines.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${sg(v)}</dd></div>`).join('')}</dl>${S.sim==='proyectar'?'':`<h3>Impacto</h3><div class="pg-tw"><table class="pg-table"><thead><tr>${eff.map(x=>`<th class="num">${x[0]}</th>`).join('')}</tr></thead><tbody><tr>${eff.map(x=>`<td class="num">${sg(x[1])}</td>`).join('')}</tr></tbody></table></div>`}${r.notes.map(t=>`<p class="pt-cap">${esc(t)}</p>`).join('')}<p class="pt-cap"><b>Simulación:</b> no se guardó nada.</p></div>`;
    const o=$('pt-sim-out');if(o)o.innerHTML=S.simOut;
  }

  /* ═════ Expediente ═════ */
  const EVL={valoracion:'Valoración',estimacion:'Cambio de estimación',deterioro:'Deterioro',mantenimiento:'Mantenimiento',mejora:'Mejora capitalizable',ubicacion:'Cambio de ubicación',transferencia:'Transferencia',ingreso:'Ingreso atribuido',costo:'Costo operativo',uso:'Uso registrado',estado:'Cambio de estado',venta:'Venta',baja:'Baja definitiva'};
  function stageOf(r){
    if(r.disposed)return 6;
    const e=r.estadoOper;
    if(e==='Pendiente de puesta en servicio')return 0;
    if(e==='En mantenimiento')return 3;if(e==='Deteriorado'||e==='Fuera de servicio')return 4;if(e==='En sustitución')return 5;
    return r.age<=1?1:2;
  }
  function openAsset(id){
    compute();
    const all=OA.portfolio(state,asOf()),r=all.find(x=>x.id===id);if(!r)return;
    const m=r.m,a=asOf(),ctx={records:recs(),events:events()};
    const sch=OA.usesEngine(m,ctx)?OA.schedule(m,{...ctx,asOf:'9999-12-31'}):{rows:OA.legacySchedule(m,'9999-12-31').rows,impairs:[]};
    const layerRows=r.layers.map(l=>({l,rows:OA.schedule(l,{...ctx,asOf:'9999-12-31'}).rows}));
    const merged=new Map();for(const x of [...sch.rows,...layerRows.flatMap(z=>z.rows)])merged.set(x.month,(merged.get(x.month)||0)+x.dep);
    const months=[...merged.keys()].sort();let run=0;const totalCost=r.cost;
    const sched=months.map((k,i)=>{const dep=merged.get(k);run+=dep;const date=U.monthEnd(k+'-01',0);return `<tr class="${date<=a?'':'is-future'}"><td>${i+1}</td><td>${dateText(date)}</td><td class="num">${fm(dep,r.moneda)}</td><td class="num">${fm(run,r.moneda)}</td><td class="num">${fm(totalCost-run,r.moneda)}</td><td>${date<=a?'Registrada':'Programada'}</td></tr>`}).join('');
    const f=c=>fm(c,r.moneda);
    const stage=stageOf(r),loan=r.loan;
    const tl=[{d:String(m.fecha).slice(0,10),t:'Adquisición',x:`${f(C(m.monto))}${m.gastosCap?` + ${f(C(m.gastosCap))} de gastos capitalizables`:''}${m.proveedor?` · ${esc(m.proveedor)}`:''}`},
      ...(m.fechaServicio&&m.fechaServicio!==m.fecha?[{d:m.fechaServicio,t:'Puesta en funcionamiento',x:'Comienza la depreciación'}]:[]),
      ...OA.eventsFor(id,events()).map(e=>({d:String(e.fecha).slice(0,10),t:EVL[e.tipo]||e.tipo,x:evText(e,r)}))].sort((x,y)=>x.d.localeCompare(y.d));
    const dd=docs(id);
    const sec=(h,body)=>`<section class="pt-sec"><h3>${h}</h3>${body}</section>`;
    const html=`<div class="pt-exp">
 <ol class="pt-stages" aria-label="Ciclo de vida">${STAGES.map((s,i)=>`<li class="${i<stage?'is-done':''} ${i===stage?'is-now':''}" ${i===stage?'aria-current="step"':''}>${s}</li>`).join('')}</ol>
 ${sec('Identificación',pgLedger([['Código',esc(m.id)],['Clasificación',esc(r.cls.label)+(m.subcategoria?' · '+esc(m.subcategoria):'')],['Número de serie',esc(m.serie||'—')],['Proveedor',esc(m.proveedor||'—')],['Tipo de uso',USO[r.uso]||'Consumo'],['Empresa propietaria',esc(state.settings?.comercio?.nombre||'Esta empresa')]]))}
 ${sec('Fechas y costo',pgLedger([['Fecha de adquisición',dateText(m.fecha)],['Puesta en funcionamiento',dateText(m.fechaServicio||m.fecha)],['Costo de adquisición',f(C(m.monto))],['Gastos capitalizables',f(C(m.gastosCap))],['Mejoras capitalizadas',f(r.layers.reduce((s,l)=>s+OA.costOf(l),0))],['Costo total',`<b>${f(r.cost)}</b>`]]))}
 ${sec('Valoración',pgLedger([['Método de depreciación',esc(m.metodo?OA.METHODS.find(x=>x.id===m.metodo)?.label||m.metodo:OA.METHODS[0].label)],['Vida útil',(Number(m.vidaUtilMeses)||0)+' meses'],['Valor residual',f(C(m.residual))],['Depreciación acumulada al '+dateText(a),f(r.accum)],['Deterioro acumulado',f(r.impair)],['Valor contable',`<b>${r.disposed?'Dado de baja':f(r.book)}</b>`],['Valor de mercado',r.market===null?'Sin valoración':f(r.market)+(r.valDate?` · ${dateText(r.valDate)}`:'')],['Valor de liquidación',r.liquidation===null?'Sin valoración':f(r.liquidation)]]))}
 ${sec('Situación',pgLedger([['Ubicación',esc(r.ubicacion||'—')],['Estado físico',esc(r.estadoFisico||'—')],['Estado operativo',esc(r.estadoOper)],['Garantía hasta',m.garantiaHasta?dateText(m.garantiaHasta):'—'],['Seguro hasta',m.seguroHasta?dateText(m.seguroHasta):'—'],['Financiamiento',loan?`${esc(loan.loan.concepto||'Préstamo')} · capital pendiente ${f(loan.outstandingShare)}`:'Sin financiamiento ligado']]))}
 ${sec('Acciones',`<div class="pt-btns">${r.disposed?'':['valoracion','estimacion','deterioro','mantenimiento','mejora','ubicacion','estado','ingreso','costo',...(m.metodo==='unidades'?['uso']:[]),'transferencia'].map(k=>`<button type="button" class="btn soft" data-pt-ev="${k}" data-id="${esc(id)}">${EVL[k]}</button>`).join('')}<button type="button" class="btn soft" data-pt="edit" data-id="${esc(id)}">Editar datos</button>${r.disposed||loan?'':`<button type="button" class="btn soft" data-pt="link" data-id="${esc(id)}">Ligar préstamo</button>`}${r.disposed?'':`<button type="button" class="btn danger" data-pt-ev="venta" data-id="${esc(id)}">Vender</button><button type="button" class="btn danger" data-pt-ev="baja" data-id="${esc(id)}">Dar de baja</button>`}</div>`)}
 ${sec('Fotos y documentos',`<div class="pt-docs">${dd.map(x=>`<figure>${x.mime.startsWith('image/')?`<img src="${x.data}" alt="${esc(x.nombre)}">`:`<a href="${x.data}" download="${esc(x.nombre)}" class="pt-file">Descargar</a>`}<figcaption>${esc(x.nombre)}<button type="button" class="pt-x" data-pt-deldoc="${esc(x.id)}" aria-label="Quitar ${esc(x.nombre)}">×</button></figcaption></figure>`).join('')||'<p class="pt-cap">Sin archivos.</p>'}</div><label class="btn soft pt-up">＋ Agregar foto o documento<input type="file" id="pt-file" data-id="${esc(id)}" accept="image/*,.pdf" hidden></label>`)}
 ${sec('Historial cronológico',`<ol class="pt-tl">${tl.map(x=>`<li><time>${dateText(x.d)}</time><b>${esc(x.t)}</b><span>${x.x||''}</span></li>`).join('')}</ol>`)}
 ${sec('Calendario de depreciación',`<div class="tablewrap as-sched"><table class="tbl"><thead><tr><th>#</th><th>Cierre de mes</th><th class="num">Cuota</th><th class="num">Acumulada</th><th class="num">Valor en libros</th><th>Estado</th></tr></thead><tbody>${sched||'<tr><td colspan="6">Este activo no se deprecia.</td></tr>'}</tbody></table></div>`)}
</div>`;
    modal(r.nombre,html);
  }
  function evText(e,r){
    const f=c=>fm(c,r.moneda);
    switch(e.tipo){
      case 'valoracion':return `Mercado ${e.mercado===''||e.mercado===undefined?'—':f(C(e.mercado))}${e.liquidacion!==''&&e.liquidacion!==undefined?` · liquidación ${f(C(e.liquidacion))}`:''} (informativo)`;
      case 'estimacion':return [e.vidaUtilMeses?`Vida útil ${e.vidaUtilMeses} meses desde esta fecha`:'',e.residual!==undefined&&e.residual!==''?`residual ${f(C(e.residual))}`:''].filter(Boolean).join(' · ');
      case 'deterioro':case 'mantenimiento':case 'mejora':case 'ingreso':case 'costo':return `${f(C(e.monto))}${e.subtipo==='reparacion'?' · reparación':''}${e.concepto?' · '+esc(e.concepto):''}`;
      case 'ubicacion':return `${esc(e.desde||'—')} → ${esc(e.ubicacion||'—')}`;
      case 'transferencia':return esc(e.destino||'')+(e.notas?' · '+esc(e.notas):'');
      case 'uso':return `${e.unidades} unidades`;
      case 'estado':return esc([e.estadoFisico,e.estadoOper].filter(Boolean).join(' · '));
      case 'venta':return `Precio ${f(C(e.precio))}`;
      case 'baja':return esc(e.motivo||'Retiro definitivo');
      default:return '';
    }
  }

  /* ── Formularios de eventos ── */
  const EF={
    valoracion:{help:'Dato informativo: no genera asientos ni se reconoce como ingreso.',f:[['fecha','Fecha','date'],['mercado','Valor de mercado','number'],['liquidacion','Valor de liquidación (opcional)','number'],['notas','Fuente o notas','text']]},
    estimacion:{help:'Se aplica desde el mes de esta fecha en adelante; los meses ya depreciados no cambian.',f:[['fecha','Fecha de la nueva estimación','date'],['vidaUtilMeses','Nueva vida útil restante (meses)','number'],['residual','Nuevo valor residual','number'],['notas','Motivo','text']]},
    deterioro:{help:'Reduce el valor contable (pérdida por deterioro). No sale efectivo.',f:[['fecha','Fecha','date'],['monto','Pérdida de valor','number'],['notas','Motivo','text']]},
    mantenimiento:{help:'Crea un gasto real en Egresos, ligado al activo. No se capitaliza.',f:[['fecha','Fecha','date'],['subtipo','Tipo','select:mantenimiento|Mantenimiento;reparacion|Reparación'],['monto','Monto','number'],['concepto','Detalle','text'],['proveedor','Proveedor (opcional)','text']]},
    mejora:{help:'Se capitaliza: suma costo al activo y se deprecia desde su fecha. El efectivo sale en esta fecha.',f:[['fecha','Fecha','date'],['monto','Monto','number'],['vidaUtilMeses','Vida útil de la mejora (meses)','number'],['concepto','Detalle','text']]},
    ubicacion:{help:'Registra el cambio de lugar; no afecta valores.',f:[['fecha','Fecha','date'],['ubicacion','Nueva ubicación','text']]},
    transferencia:{help:'Deja constancia de una transferencia interna. No mueve el costo entre libros contables.',f:[['fecha','Fecha','date'],['destino','Destino o responsable','text'],['notas','Notas','text']]},
    estado:{help:'Actualiza el estado físico y operativo del activo.',f:[['fecha','Fecha','date'],['estadoFisico','Estado físico','select:'+FIS.map(x=>x+'|'+x).join(';')],['estadoOper','Estado operativo','select:'+OPER.map(x=>x+'|'+x).join(';')],['notas','Notas','text']]},
    ingreso:{help:'Ingreso atribuido a este activo para medir su rentabilidad. No crea una venta.',f:[['fecha','Fecha','date'],['monto','Monto','number'],['concepto','Detalle','text']]},
    costo:{help:'Costo operativo atribuido a este activo para medir su rentabilidad.',f:[['fecha','Fecha','date'],['monto','Monto','number'],['concepto','Detalle','text']]},
    uso:{help:'Unidades usadas (km, horas, piezas) para depreciar por unidades de producción.',f:[['fecha','Fecha','date'],['unidades','Unidades','number']]},
    venta:{help:'El efectivo cobrado y la ganancia o pérdida se registran por separado. Detiene la depreciación.',f:[['fecha','Fecha de venta','date'],['precio','Precio cobrado','number'],['notas','Comprador o notas','text']]},
    baja:{help:'Retiro sin cobro: la pérdida es igual al valor contable. Detiene la depreciación.',f:[['fecha','Fecha','date'],['motivo','Motivo','text']]}
  };
  function evForm(tipo,id){
    const def=EF[tipo],m=rec(id);if(!def||!m)return;
    const body=`<p class="subnote">${def.help}</p><div class="formgrid"><input type="hidden" id="pe-tipo" value="${tipo}"><input type="hidden" id="pe-activo" value="${esc(id)}">${def.f.map(([k,l,t])=>{
      if(t.startsWith('select:'))return fld(l,`<select id="pe-${k}" class="input">${t.slice(7).split(';').map(x=>x.split('|')).map(([v,n])=>`<option value="${esc(v)}" ${(k==='estadoFisico'&&v===m.estadoFisico)||(k==='estadoOper'&&v===(m.estadoOper||'En operación'))?'selected':''}>${esc(n)}</option>`).join('')}</select>`);
      const v=k==='fecha'?today():k==='ubicacion'?(m.ubicacion||''):'';
      return fld(l,`<input id="pe-${k}" class="input" type="${t}" ${t==='number'?'step="any" min="0"':''} value="${esc(v)}" ${k==='fecha'?`max="${today()}" min="${String(m.fecha).slice(0,10)}" required`:''}>`)}).join('')}</div>${footButtons('Guardar')}`;
    modal(EVL[tipo]+' · '+(m.concepto||id),body,'pt-event');
  }
  async function saveEvent(){
    const tipo=val('pe-tipo'),aid=val('pe-activo'),m=rec(aid),def=EF[tipo];if(!m||!def)throw Error('Activo no encontrado');
    const fecha=val('pe-fecha');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha))throw Error('Fecha no válida');
    if(fecha<String(m.fecha).slice(0,10))throw Error('La fecha no puede ser anterior a la adquisición');
    if(fecha>today())throw Error('La fecha no puede ser futura');
    const byId=OA.indexOf(recs()),dsp=OA.disposalOf(m,{records:recs(),events:events(),byId});
    if(dsp)throw Error('Este activo ya fue dado de baja; su historial no se modifica');
    const num=k=>{const v=val('pe-'+k);return v===''?null:Number(v)};
    const need=k=>{const v=num(k);if(v===null||!Number.isFinite(v)||v<=0)throw Error('Indica un monto mayor que cero');return Math.round(v*100)/100};
    const ev={id:uid('AEV'),activoId:aid,fecha,tipo,registradoEn:new Date().toISOString()};
    let after=null;
    switch(tipo){
      case 'valoracion':{const mk=num('mercado');if(mk===null||mk<0)throw Error('Indica el valor de mercado');ev.mercado=Math.round(mk*100)/100;const lq=num('liquidacion');ev.liquidacion=lq===null?'':Math.round(lq*100)/100;ev.notas=val('pe-notas').trim();break}
      case 'estimacion':{const vu=num('vidaUtilMeses'),rs=num('residual');if(vu===null&&rs===null)throw Error('Indica vida útil o valor residual');if(vu!==null){if(!(vu>=1))throw Error('La vida útil debe ser de al menos 1 mes');ev.vidaUtilMeses=Math.round(vu)}if(rs!==null){if(rs<0||rs>Number(m.monto)+Number(m.gastosCap||0))throw Error('El residual debe estar entre 0 y el costo');ev.residual=Math.round(rs*100)/100}ev.notas=val('pe-notas').trim();break}
      case 'deterioro':{ev.monto=need('monto');const row=OA.portfolio(state,fecha).find(x=>x.id===aid);if(row&&C(ev.monto)>row.book)throw Error('El deterioro no puede superar el valor contable ('+fm(row.book,row.moneda)+')');ev.notas=val('pe-notas').trim();break}
      case 'mantenimiento':{ev.monto=need('monto');ev.subtipo=val('pe-subtipo')==='reparacion'?'reparacion':'mantenimiento';ev.concepto=val('pe-concepto').trim()||(ev.subtipo==='reparacion'?'Reparación':'Mantenimiento');ev.proveedor=val('pe-proveedor').trim();ev.egresoId=uid('EGR');after=()=>state.egresos.push({id:ev.egresoId,fecha,concepto:ev.concepto+' · '+(m.concepto||aid),categoria_gasto:'Mantenimiento',monto:ev.monto,notas:ev.proveedor?'Proveedor: '+ev.proveedor:'',activoId:aid});break}
      case 'mejora':{ev.monto=need('monto');const vu=num('vidaUtilMeses');if(vu===null||!(vu>=1))throw Error('Indica la vida útil de la mejora');ev.concepto=val('pe-concepto').trim()||'Mejora';ev.capaId=uid('FIN');after=()=>recs().push({id:ev.capaId,fecha,tipo:'activo',ext:true,mejoraDe:aid,categoria:m.categoria||(m.clase==='intangible'?'intangible':'otro'),clase:m.clase||'ppe',concepto:'Mejora · '+(m.concepto||aid)+(ev.concepto&&ev.concepto!=='Mejora'?' · '+ev.concepto:''),monto:ev.monto,gastosCap:0,residual:0,vidaUtilMeses:Math.round(vu),metodo:'lineal',moneda:m.moneda||'DOP',registradoEn:ev.registradoEn});break}
      case 'ubicacion':{const u=val('pe-ubicacion').trim();if(!u)throw Error('Indica la ubicación');ev.desde=m.ubicacion||'';ev.ubicacion=u;after=()=>{m.ubicacion=u};break}
      case 'transferencia':{ev.destino=val('pe-destino').trim();if(!ev.destino)throw Error('Indica el destino');ev.notas=val('pe-notas').trim();break}
      case 'estado':{ev.estadoFisico=val('pe-estadoFisico');ev.estadoOper=val('pe-estadoOper');ev.notas=val('pe-notas').trim();after=()=>{m.estadoFisico=ev.estadoFisico;m.estadoOper=ev.estadoOper};break}
      case 'ingreso':case 'costo':{ev.monto=need('monto');ev.concepto=val('pe-concepto').trim();break}
      case 'uso':{if(m.metodo!=='unidades')throw Error('Este activo no se deprecia por unidades');const u=num('unidades');if(u===null||!(u>0))throw Error('Indica las unidades');ev.unidades=u;break}
      case 'venta':{const p=num('precio');if(p===null||p<0)throw Error('Indica el precio cobrado (puede ser 0)');ev.precio=Math.round(p*100)/100;ev.notas=val('pe-notas').trim();break}
      case 'baja':{ev.motivo=val('pe-motivo').trim();break}
    }
    const ok=await change(EVL[tipo]+' registrada · '+(m.concepto||aid),'finanzas',aid,()=>{if(!Array.isArray(state.activosEventos))state.activosEventos=[];state.activosEventos.push(ev);if(after)after()});
    if(ok){openAsset(aid);paint()}
  }

  /* ── Registro de activos ── */
  function loanOpts(){return [['','— ninguno —'],...loans().map(l=>[l.id,`${l.concepto||'Préstamo'} · ${mon(Number(l.monto),l.moneda||'DOP')}`])]}
  function assetForm(){
    const c0=OA.CLASS_BY.mobiliario;
    const body=`<p class="subnote">Se guarda como compra de activo (CAPEX): sale del efectivo, no es un gasto, y se deprecia según su clasificación. Con varias unidades se crea un registro por unidad para conservar su trazabilidad.</p>
<div class="formgrid"><h4 class="pt-fh">Identificación</h4>
${input('Descripción','as-name','text','',{required:true,placeholder:'Vehículo de reparto, laptop, licencia…'})}
${fld('Clasificación',sel('as-class',classesIn().map(c=>[c.id,c.label]),'mobiliario'))}
${input('Subcategoría (opcional)','as-sub','text','',{placeholder:'Ej.: Camioneta, Laptop'})}
${input('Fecha de adquisición','as-date','date',today(),{required:true})}
${input('Puesta en funcionamiento','as-service','date','')}
${input('Proveedor (opcional)','as-prov','text','')}
<h4 class="pt-fh">Costo y depreciación</h4>
${input('Costo de adquisición (por unidad)','as-cost','number','',{required:true,step:'0.01',min:'0.01'})}
${input('Gastos capitalizables (por unidad)','as-cap','number','',{step:'0.01',min:'0'})}
${input('Valor residual (por unidad)','as-res','number','',{step:'0.01',min:'0'})}
${input('Vida útil (meses)','as-life','number',String(c0.vida||''),{step:'1',min:'0'})}
${fld('Método de depreciación',sel('as-method',OA.METHODS.filter(x=>x.id!=='legacy').map(x=>[x.id,x.label]),c0.metodo))}
${input('Unidades totales estimadas (solo por unidades)','as-units','number','',{step:'any',min:'0'})}
<h4 class="pt-fh">Unidades</h4>
${input('Cantidad de unidades','as-qty','number','1',{step:'1',min:'1'})}
<label class="pt-wide"><span class="field">Números de serie (uno por línea, opcional)</span><textarea id="as-series" class="input" rows="2"></textarea></label>
<h4 class="pt-fh">Situación</h4>
${fld('Moneda',sel('as-cur',[['DOP','RD$ · pesos (entra al libro)'],['USD','US$ (se lleva aparte, fuera del libro en RD$)']],'DOP'))}
${fld('Tipo de uso',sel('as-uso',Object.entries(USO),'consumo'))}
${input('Ubicación','as-loc','text','')}
${fld('Estado físico',sel('as-fis',FIS.map(x=>[x,x]),'Nuevo'))}
${fld('Estado operativo',sel('as-oper',OPER.map(x=>[x,x]),'En operación'))}
${input('Garantía hasta','as-gar','date','')}
${input('Seguro hasta','as-seg','date','')}
<h4 class="pt-fh">Valoración y financiamiento</h4>
${input('Valor de mercado inicial (opcional)','as-mkt','number','',{step:'0.01',min:'0'})}
${fld('Financiamiento',sel('as-fin',[['none','Sin financiamiento'],['new','Financiar con un préstamo nuevo'],['link','Ligar a un préstamo existente']],'none'))}
${input('Capital financiado (total)','as-loanamt','number','',{step:'0.01',min:'0'})}
${fld('Préstamo existente',sel('as-loan',loanOpts(),''))}</div>
<p class="pt-cap" id="as-hint">${esc(c0.nota)}</p>${footButtons('Registrar')}`;
    modal('Registrar activo',body,'pt-asset');
  }
  async function saveAsset(){
    const concepto=val('as-name').trim(),fecha=val('as-date'),service=val('as-service')||'',cls=OA.CLASS_BY[val('as-class')]||OA.CLASS_BY.otro;
    const unit=Number(val('as-cost')),cap=Number(val('as-cap')||0),res=Number(val('as-res')||0),life=Math.round(Number(val('as-life')||0)),method=val('as-method'),qty=Math.round(Number(val('as-qty')||1));
    if(!concepto)throw Error('Indica la descripción');if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha))throw Error('Fecha no válida');
    if(service&&service<fecha)throw Error('La puesta en funcionamiento no puede ser anterior a la adquisición');
    if(!(unit>0)||!Number.isFinite(unit))throw Error('Costo mayor que cero');if(cap<0||res<0)throw Error('Los importes no pueden ser negativos');if(res>unit+cap)throw Error('El residual no puede superar el costo');
    const dep=cls.depreciable&&method!=='ninguno';
    if(dep&&method!=='unidades'&&!(life>=1))throw Error('Indica la vida útil (al menos 1 mes) o elige «No depreciable»');
    if(method==='unidades'&&!(Number(val('as-units'))>0))throw Error('Indica las unidades totales estimadas');
    if(!(qty>=1)||qty>200)throw Error('Cantidad entre 1 y 200');
    const mon_=val('as-cur')==='USD'?'USD':'DOP',fin=val('as-fin'),total=Math.round((unit+cap)*qty*100)/100;
    let loanId='';const out=[];const loanRec=[];
    if(fin==='new'){const a=Number(val('as-loanamt'));if(!(a>0)||a>total)throw Error('El capital financiado debe ser mayor que cero y no superar el costo total ('+mon(total,mon_)+')');loanId=uid('FIN');loanRec.push({id:loanId,fecha,tipo:'prestamo',monto:Math.round(a*100)/100,concepto:'Financiamiento · '+concepto,moneda:mon_,registradoEn:new Date().toISOString()})}
    else if(fin==='link'){loanId=val('as-loan');if(!loanId)throw Error('Elige el préstamo');}
    const series=val('as-series').split('\n').map(s=>s.trim()).filter(Boolean);
    if(series.length&&series.length>qty)throw Error('Hay más números de serie que unidades');
    const batch=qty>1?uid('ADQ'):'';
    const evs=[];
    for(let i=0;i<qty;i++){
      const id=uid('FIN');
      const r={id,fecha,tipo:'activo',monto:Math.round(unit*100)/100,concepto:qty>1?`${concepto} #${i+1}`:concepto,moneda:mon_,registradoEn:new Date().toISOString(),vidaUtilMeses:dep&&method!=='unidades'?life:(method==='unidades'&&life>0?life:0),clase:cls.cuenta==='intang'?'intangible':cls.cuenta==='finAsset'?'financiero':'ppe',
        ext:true,categoria:cls.id,subcategoria:val('as-sub').trim(),proveedor:val('as-prov').trim(),serie:series[i]||'',fechaServicio:service,gastosCap:Math.round(cap*100)/100,residual:Math.round(res*100)/100,metodo:dep?method:'ninguno',
        unidadesTotales:method==='unidades'?Number(val('as-units')):0,tipoUso:val('as-uso'),ubicacion:val('as-loc').trim(),estadoFisico:val('as-fis'),estadoOper:val('as-oper'),garantiaHasta:val('as-gar'),seguroHasta:val('as-seg'),prestamoId:loanId,lote:batch,unidad:qty>1?i+1:0};
      out.push(r);
      if(val('as-mkt')!=='')evs.push({id:uid('AEV'),activoId:id,fecha,tipo:'valoracion',mercado:Math.round(Number(val('as-mkt'))*100)/100,liquidacion:'',notas:'Valoración inicial',registradoEn:r.registradoEn});
    }
    const ok=await change('Compra de activo (CAPEX) registrado','finanzas',out[0].id,()=>{if(!Array.isArray(state.finanzasCorp))state.finanzasCorp=[];state.finanzasCorp.push(...loanRec,...out);if(evs.length){if(!Array.isArray(state.activosEventos))state.activosEventos=[];state.activosEventos.push(...evs)}});
    if(ok){closeModal();S.tab='activos';paint();toast(qty>1?`${qty} unidades registradas`:'Activo registrado')}
  }

  function editForm(id){
    const m=rec(id);if(!m)return;
    modal('Editar datos · '+(m.concepto||id),`<p class="subnote">Solo datos descriptivos: el costo, las fechas y el historial contable no se modifican.</p><div class="formgrid"><input type="hidden" id="ae-id" value="${esc(id)}">${input('Descripción','ae-name','text',m.concepto||'',{required:true})}${input('Subcategoría','ae-sub','text',m.subcategoria||'')}${input('Número de serie','ae-serie','text',m.serie||'')}${input('Proveedor','ae-prov','text',m.proveedor||'')}${input('Ubicación','ae-loc','text',m.ubicacion||'')}${fld('Tipo de uso',sel('ae-uso',Object.entries(USO),m.tipoUso||'consumo'))}${fld('Estado físico',sel('ae-fis',[['','—'],...FIS.map(x=>[x,x])],m.estadoFisico||''))}${fld('Estado operativo',sel('ae-oper',OPER.map(x=>[x,x]),m.estadoOper||'En operación'))}${input('Garantía hasta','ae-gar','date',m.garantiaHasta||'')}${input('Seguro hasta','ae-seg','date',m.seguroHasta||'')}</div>${footButtons('Guardar')}`,'pt-edit');
  }
  async function saveEdit(){
    const id=val('ae-id'),m=rec(id);if(!m)throw Error('Activo no encontrado');const name=val('ae-name').trim();if(!name)throw Error('Indica la descripción');
    const loc=val('ae-loc').trim(),oldLoc=m.ubicacion||'',oper=val('ae-oper');
    const ok=await change('Datos del activo actualizados · '+name,'finanzas',id,()=>{
      Object.assign(m,{concepto:name,subcategoria:val('ae-sub').trim(),serie:val('ae-serie').trim(),proveedor:val('ae-prov').trim(),ubicacion:loc,tipoUso:val('ae-uso'),estadoFisico:val('ae-fis'),estadoOper:oper,garantiaHasta:val('ae-gar'),seguroHasta:val('ae-seg')});
      if(loc!==oldLoc&&loc){if(!Array.isArray(state.activosEventos))state.activosEventos=[];state.activosEventos.push({id:uid('AEV'),activoId:id,fecha:today(),tipo:'ubicacion',desde:oldLoc,ubicacion:loc,registradoEn:new Date().toISOString()})}
    });
    if(ok){openAsset(id);paint()}
  }
  function linkForm(id){
    const m=rec(id);if(!m)return;
    modal('Ligar préstamo · '+(m.concepto||id),`<p class="subnote">El préstamo y el activo siguen siendo registros separados; esto solo los relaciona para ver capital pendiente, intereses y patrimonio neto.</p><div class="formgrid"><input type="hidden" id="al-id" value="${esc(id)}">${fld('Préstamo',sel('al-loan',loanOpts(),''))}</div>${footButtons('Ligar')}`,'pt-link');
  }
  async function saveLink(){
    const id=val('al-id'),lid=val('al-loan'),m=rec(id);if(!m||!lid)throw Error('Elige el préstamo');
    const ok=await change('Préstamo ligado a un activo','finanzas',id,()=>{m.prestamoId=lid});
    if(ok){openAsset(id);paint()}
  }

  /* ── Documentos y fotos ── */
  function shrink(file){return new Promise((res,rej)=>{const fr=new FileReader();fr.onerror=()=>rej(Error('No se pudo leer el archivo'));fr.onload=()=>{if(!file.type.startsWith('image/'))return res(fr.result);const img=new Image();img.onerror=()=>res(fr.result);img.onload=()=>{const k=Math.min(1,1280/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',.8))};img.src=fr.result};fr.readAsDataURL(file)})}
  async function addDoc(id,file){
    if(!file)return;
    if(!(file.type.startsWith('image/')||file.type==='application/pdf'))return toast('Solo imágenes o PDF',true);
    if(file.size>6e6)return toast('El archivo supera 6 MB',true);
    if(docs(id).length>=12)return toast('Máximo 12 archivos por activo',true);
    const data=await shrink(file);if(data.length>2.2e6)return toast('El archivo es demasiado grande tras comprimirlo',true);
    const d={id:uid('ADOC'),activoId:id,nombre:file.name,mime:file.type.startsWith('image/')?'image/jpeg':file.type,tipo:file.type.startsWith('image/')?'foto':'documento',fecha:today(),data};
    const ok=await change('Archivo agregado al activo','finanzas',id,()=>{if(!Array.isArray(state.activosDocs))state.activosDocs=[];state.activosDocs.push(d)});
    if(ok)openAsset(id);
  }

  /* ── Eventos de interfaz ── */
  const nextTab=dir=>{const i=TABS.findIndex(t=>t[0]===S.tab);S.tab=TABS[(i+dir+TABS.length)%TABS.length][0];paint();document.querySelector('.pt-tabs .is-on')?.focus()};
  document.addEventListener('click',ev=>{
    const t=ev.target;
    const inMod=t.closest?.('#modal-content .pt-exp');
    const open=t.closest?.('[data-pg="asset-open"]');
    if(open&&(t.closest('#view-activos')||inMod)){openAsset(open.dataset.id);return}
    if(!t.closest?.('#view-activos')&&!inMod)return;
    let b;
    if(b=t.closest('[data-pg="asset-new"]')){assetForm();return}
    if(b=t.closest('[data-pt-tab]')){S.tab=b.dataset.ptTab;paint();return}
    if(b=t.closest('[data-pt-hor]')){S.hor=b.dataset.ptHor;paint();return}
    if(b=t.closest('[data-pt="today"]')){S.asOf='';paint();return}
    if(b=t.closest('[data-pt-ev]')){evForm(b.dataset.ptEv,b.dataset.id);return}
    if(b=t.closest('[data-pt-mnt]')){const id=$('pt-m-asset')?.value;if(id)evForm(b.dataset.ptMnt,id);return}
    if(b=t.closest('[data-pt="edit"]')){editForm(b.dataset.id);return}
    if(b=t.closest('[data-pt="link"]')){linkForm(b.dataset.id);return}
    if(b=t.closest('[data-pt-deldoc]')){const id=b.dataset.ptDeldoc,d=(state.activosDocs||[]).find(x=>x.id===id);if(d&&confirm('¿Quitar el archivo «'+d.nombre+'»?'))change('Archivo quitado del activo','finanzas',d.activoId,()=>{state.activosDocs=state.activosDocs.filter(x=>x.id!==id)}).then(ok=>ok&&openAsset(d.activoId));return}
    if(b=t.closest('[data-kx-go]')){return}
  });
  document.addEventListener('keydown',ev=>{const t=ev.target;if(t.closest?.('.pt-tabs')&&(ev.key==='ArrowRight'||ev.key==='ArrowLeft')){ev.preventDefault();nextTab(ev.key==='ArrowRight'?1:-1)}});
  document.addEventListener('toggle',ev=>{const d=ev.target;if(d.matches?.('details.pt-group')){const g=d.dataset.ptG;d.open?S.closed.delete(g):S.closed.add(g)}},true);
  document.addEventListener('change',ev=>{
    const t=ev.target;
    if(t.id==='pt-file'){addDoc(t.dataset.id,t.files[0]);t.value='';return}
    if(t.id==='as-class'){const c=OA.CLASS_BY[t.value];if(c){$('as-life').value=c.vida||'';$('as-method').value=c.metodo;const h=$('as-hint');if(h)h.textContent=c.nota||''}return}
    if(!t.closest?.('#view-activos'))return;
    if(t.id==='pt-asof'){S.asOf=t.value&&t.value<today()?t.value:'';paint()}
    else if(t.id==='pt-cur'){S.cur=t.value;paint()}
    else if(t.id==='pt-cls'){S.cls=t.value;paint()}
    else if(t.id==='pt-sim'){S.sim=t.value;S.simOut='';paint()}
    else if(t.id==='pt-sim-asset'){S.simAsset=t.value;S.simVals={};S.simOut='';paint()}
  });
  document.addEventListener('submit',async ev=>{
    const f=ev.target.closest?.('form[data-form^="pt-"],#pt-sim-form');if(!f)return;
    ev.preventDefault();ev.stopImmediatePropagation();
    try{
      const k=f.dataset.form;
      if(f.id==='pt-sim-form')runSim();
      else if(k==='pt-asset')await saveAsset();
      else if(k==='pt-event')await saveEvent();
      else if(k==='pt-edit')await saveEdit();
      else if(k==='pt-link')await saveLink();
      else if(k==='pt-rules'){
        const o={};for(const x of Object.keys(OA.RULES)){const v=Number($('pr-'+x).value);if(!Number.isFinite(v)||v<0)throw Error('Revisa los umbrales');o[x]=v}
        const ok=await change('Umbrales de alertas de activos guardados','config','activosReglas',()=>{state.settings.activosReglas=o});if(ok)paint();
      }
    }catch(err){console.error(err);toast(err.message||'Revisa los campos',true)}
  },true);

  /* ── Integración ── */
  if(!document.getElementById('view-activos')){const el=document.createElement('div');el.id='view-activos';el.className='section';document.querySelector('main.workspace')?.append(el)}
  if(typeof navTitle==='object')navTitle.activos='Activos y patrimonio';
  try{OkenEnterprise.companyRoutes.add('activos')}catch(_){}
  const prevRender=globalThis.render;
  globalThis.render=function(){const r=prevRender.apply(this,arguments);try{if(typeof view!=='undefined'&&view==='activos')paint()}catch(e){console.error(e);const el=$('view-activos');if(el)el.innerHTML='<div class="pg"><p>No se pudo mostrar la página de activos.</p></div>'}return r};
  window.OkenPatrimonio=Object.freeze({state:S,paint,open:openAsset,data:()=>D||compute(),assetForm});
})();
