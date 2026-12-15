/* Öken 22.3 · Marketing, Agenda y Finanzas en lenguaje bento.
   Solo presentación: reutiliza las funciones de cálculo existentes (stats, eb6MarketScope, eb5FinSeries,
   eb6AgendaSections…) y las mismas acciones (data-action / data-eb-action). No cambia fórmulas ni datos. */
(function(){
  'use strict';
  if(typeof renderFinanzas!=='function'||typeof eb6MarketScope!=='function'||typeof eb6AgendaSections!=='function')return;

  const fin=v=>Number.isFinite(v);
  const money=v=>fin(v)?mon(v):'N/D';

  /* ── Piezas comunes ── */
  const pgHead=(title,sub,acts='')=>`<header class="pg-head"><div><h1>${title}</h1><p>${sub}</p></div>${acts?`<div class="pg-acts">${acts}</div>`:''}</header>`;
  const pgCard=(cls,title,sub,body,side='')=>`<section class="pg-card ${cls}"><div class="pg-card-h"><div><h2>${title}</h2>${sub?`<p>${sub}</p>`:''}</div>${side}</div>${body}</section>`;
  const pgTile=(label,value,foot,cls='')=>`<div class="pg-card pg-tile ${cls}"><span>${label}</span><strong>${value}</strong>${foot?`<small>${foot}</small>`:''}</div>`;
  const pgLedger=rows=>`<dl class="pg-ledger">${rows.map(([k,v,cls])=>`<div class="${cls||''}"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const pgEmpty=(t,s)=>`<div class="pg-empty"><strong>${t}</strong><span>${s}</span></div>`;

  /* Barras agrupadas por mes: un eje, marcas finas con extremo redondeado, detalle al pasar el cursor. */
  function pgBars(rows,series,label){
    if(!rows.length||!rows.some(r=>series.some(s=>n(r[s.key])>0)))return pgEmpty('Sin movimientos en los últimos 12 meses','El gráfico aparece al registrar operaciones.');
    const raw=Math.max(1,...rows.flatMap(r=>series.map(s=>n(r[s.key])))),mag=10**Math.floor(Math.log10(raw)),step=[1,2,2.5,5,10].map(m=>m*mag/4).find(st=>st*4>=raw)||raw/4,top=step*4;
    const ticks=[0,1,2,3,4].map(i=>i*step);
    return `<figure class="pg-plot" role="img" aria-label="${safe(label)}"><div class="pg-y">${ticks.map(t=>`<span style="bottom:${100*t/top}%">${compact(t)}</span>`).join('')}</div><div class="pg-cols">${ticks.slice(1).map(t=>`<i class="pg-gl" style="bottom:${100*t/top}%"></i>`).join('')}${rows.map((r,i)=>`<div class="pg-col${i===rows.length-1?' is-current':''}">${series.map(s=>`<span class="pg-bar ${s.cls}" style="height:${Math.max(n(r[s.key])>0?2:0,100*n(r[s.key])/top)}%"></span>`).join('')}<div class="pg-pop"><b>${safe(r.label)}</b>${series.map(s=>`<span>${s.name}: ${mon(r[s.key])}</span>`).join('')}</div></div>`).join('')}</div><div class="pg-x">${rows.map(r=>`<span>${safe(r.label).replace('.','')}</span>`).join('')}</div></figure>`;
  }
  const pgLegend=series=>`<div class="pg-legend">${series.map(s=>`<span><i class="${s.cls}"></i>${s.name}</span>`).join('')}</div>`;

  /* Barras horizontales (categorías de gasto) */
  function pgHbars(rows,et='Sin gastos en el período',es='Registra un gasto para ver su distribución.'){
    if(!rows.length)return pgEmpty(et,es);
    const max=Math.max(1,...rows.map(r=>r.value)),total=rows.reduce((a,r)=>a+r.value,0)||1;
    return `<ul class="pg-hbars">${rows.slice(0,7).map(r=>`<li><span title="${safe(r.name)}">${safe(r.name)}</span><b>${mon(r.value)}</b><div><i style="width:${Math.max(2,100*r.value/max)}%"></i></div><small>${pct(100*r.value/total)}</small></li>`).join('')}</ul>`;
  }

  /* ═════════ Marketing ═════════ */
  function pgMarketing(){
    const root=$('view-campanas');if(!root)return;
    const campaigns=state.campanas||[],sales=activeSales().filter(x=>eligible(x.fecha)&&x.campanaId),spent=sum(state.egresos.filter(x=>x.categoria_gasto==='Marketing'&&eligible(x.fecha)),x=>x.monto),rev=sum(sales,saleRevenue),fifo=sum(sales,x=>x.costo_fifo),roas=spent>0?rev/spent:null,roi=spent>0?100*(rev-fifo-spent)/spent:null;
    const rows=campaigns.map(c=>{const all=activeSales().filter(v=>v.campanaId===c.id);return {...c,...eb6MarketScope(c.id),ads:state.anuncios.filter(a=>a.campanaId===c.id).length,histBilled:sum(all,v=>n(v.total)-n(v.costoEnvio)),histSpend:sum(state.egresos.filter(e=>e.campanaId===c.id&&e.categoria_gasto==='Marketing'),e=>n(e.monto)),histOrders:all.length}}).sort((a,b)=>b.revenue-a.revenue||b.spend-a.spend);
    const series=eb5FinSeries('12m').map(x=>({...x,mkt:0,mktRevenue:0})),map=new Map(series.map(x=>[x.key,x]));
    for(const e of state.egresos){if(e.categoria_gasto==='Marketing'){const b=map.get(monthKey(e.fecha));if(b)b.mkt+=n(e.monto)}}
    for(const s of activeSales().filter(x=>x.campanaId)){const b=map.get(monthKey(s.fecha));if(b)b.mktRevenue+=saleRevenue(s)}
    const ads=(state.anuncios||[]).map(a=>{const c=campaigns.find(x=>x.id===a.campanaId),s=sales.filter(x=>x.anuncioId===a.id),sp=state.egresos.filter(x=>x.categoria_gasto==='Marketing'&&x.anuncioId===a.id&&eligible(x.fecha));return {a,c,revenue:sum(s,saleRevenue),orders:s.length,spend:sum(sp,x=>x.monto)}});
    const untracked=sum(state.egresos.filter(x=>x.categoria_gasto==='Marketing'&&!x.campanaId&&eligible(x.fecha)),x=>x.monto);
    const active=campaigns.filter(x=>x.estado==='Activa').length,contrib=rev-fifo-spent;
    const mktSeries=[{key:'mktRevenue',name:'Ventas atribuidas',cls:'is-a'},{key:'mkt',name:'Inversión',cls:'is-b'}];
    const campTable=rows.length?`<div class="pg-tw"><table class="pg-table"><thead><tr><th>Campaña</th><th>Estado</th><th class="num">Pedidos</th><th class="num">Ventas</th><th class="num">Invertido</th><th class="num">ROAS</th><th class="num">ROI</th><th class="num">Histórico</th><th><span class="sr-only">Acciones</span></th></tr></thead><tbody>${rows.map(c=>`<tr><td><strong>${safe(c.nombre)}</strong><small>${safe(c.objetivo||'Sin objetivo')} · ${c.ads} anuncio${c.ads===1?'':'s'}</small></td><td><span class="eb6-campaign-status ${c.estado==='Activa'?'active':''}">${safe(c.estado||'Activa')}</span></td><td class="num">${c.orders}</td><td class="num">${mon(c.revenue)}</td><td class="num">${mon(c.spend)}</td><td class="num">${eb6Ratio(c.roas)}</td><td class="num ${c.roi!==null&&c.roi<0?'is-neg':''}">${eb6Perc(c.roi)}</td><td class="num"><span title="Desde el inicio: ${c.histOrders} ventas, inversión ${mon(c.histSpend)}">${mon(c.histBilled)}</span><small>${c.histSpend>0?(c.histBilled/c.histSpend).toFixed(2)+'× ROAS':'Sin inversión'}</small></td><td><div class="pg-row-acts"><button data-action="campaign-detail" data-id="${safe(c.id)}">Anuncios</button><button data-action="spend-campaign" data-id="${safe(c.id)}">＋ Inversión</button><button data-action="edit-campaign" data-id="${safe(c.id)}">Editar</button></div></td></tr>`).join('')}</tbody></table></div>`:pgEmpty('Aún no hay campañas','Crea una campaña y vincúlala al registrar ventas.');
    const adTable=ads.length?`<div class="pg-tw"><table class="pg-table"><thead><tr><th>Anuncio</th><th>Campaña</th><th>Plataforma</th><th class="num">Pedidos</th><th class="num">Facturado</th><th class="num">Invertido</th><th class="num">ROAS</th></tr></thead><tbody>${ads.map(({a,c,revenue,orders,spend})=>`<tr><td><strong>${safe(a.nombre)}</strong></td><td>${safe(c?.nombre||'Sin campaña')}</td><td>${safe(a.plataforma||'—')}</td><td class="num">${orders}</td><td class="num">${mon(revenue)}</td><td class="num">${mon(spend)}</td><td class="num">${spend?eb6Ratio(revenue/spend):'Sin base'}</td></tr>`).join('')}</tbody></table></div>`:pgEmpty('Sin anuncios','Agrega anuncios desde el detalle de una campaña.');
    root.innerHTML=`<div class="pg pg-mkt">${pgHead('Marketing','Inversión, ventas atribuidas y retorno por campaña · '+safe(rangeTitle())+'.',`<button class="btn" data-view="ventas">Vincular desde ventas</button><button type="button" class="btn primary" data-eb6-action="new-marketing-campaign">＋ Nueva campaña</button>`)}
<div class="pg-grid">
 <div class="pg-card pg-feature pg-span2"><span>Ventas atribuidas</span><strong>${mon(rev)}</strong><div class="pg-feature-foot"><span><b>${sales.length}</b> pedido${sales.length===1?'':'s'} vinculado${sales.length===1?'':'s'}</span><span><b>${active}</b> de ${campaigns.length} campañas activas</span></div></div>
 ${pgTile('ROAS',eb6Ratio(roas),'Ventas atribuidas / inversión')}
 ${pgTile('ROI de contribución',eb6Perc(roi),'(Ventas − FIFO − inversión) / inversión',roi!==null&&roi<0?'is-neg':'')}
 ${pgCard('pg-span3','Ventas atribuidas e inversión','Últimos 12 meses',pgBars(series,mktSeries,'Ventas atribuidas e inversión de marketing por mes, últimos 12 meses'),pgLegend(mktSeries))}
 ${pgCard('','De la inversión al resultado','Período seleccionado',pgLedger([['Ventas atribuidas',mon(rev)],['− Costo FIFO',mon(fifo)],['− Inversión publicitaria',mon(spent)],['Contribución',mon(contrib),'is-total']])+`<div class="pg-note-row"><span>Gasto sin campaña</span><b>${mon(untracked)}</b></div>`)}
 ${pgCard('pg-span4','Campañas','Período seleccionado e histórico desde el inicio',campTable,`<span class="pg-count">${rows.length}</span>`)}
 ${pgCard('pg-span4','Anuncios','Resultados por anuncio en el período',adTable,`<span class="pg-count">${ads.length}</span>`)}
</div>
<p class="pg-foot">La atribución es manual: una venta cuenta para una campaña solo si se vinculó al registrarla. ROAS y ROI no prueban causalidad ni incluyen gastos generales.</p></div>`;
  }

  /* ═════════ Finanzas ═════════ */
  function pgFinanzas(){
    const root=$('view-finanzas');if(!root)return;
    const e=state.egresos.filter(x=>eligible(x.fecha)),opex=e.filter(x=>x.categoria_gasto!=='Inventario'),purchases=state.compras.filter(x=>eligible(x.fecha)),s=stats();
    const groups=Object.entries(Object.groupBy(opex,x=>x.categoria_gasto||'Otros')).map(([name,rows])=>({name,value:sum(rows,x=>x.monto)})).sort((a,b)=>b.value-a.value);
    const mkt=sum(opex.filter(x=>x.categoria_gasto==='Marketing'),x=>x.monto),stock=sum(purchases,x=>x.cantidad*x.costo);
    const series=eb5FinSeries('12m'),fs=[{key:'egresos',name:'Egresos',cls:'is-a'},{key:'compras',name:'Compras de stock',cls:'is-b'}];
    const rows=e.slice().sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
    const book=rows.length?`<div class="pg-tw"><table class="pg-table"><thead><tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th>Campaña</th><th class="num">Importe</th><th><span class="sr-only">Acción</span></th></tr></thead><tbody>${rows.map(x=>`<tr><td>${dateText(x.fecha)}</td><td><strong>${safe(x.concepto||x.descripcion||'Gasto')}</strong></td><td>${safe(x.categoria_gasto)}</td><td>${safe(state.campanas.find(c=>c.id===x.campanaId)?.nombre||'—')}</td><td class="num">${mon(x.monto)}</td><td><div class="pg-row-acts"><button data-action="expense-detail" data-id="${safe(x.id)}">Ver</button></div></td></tr>`).join('')}</tbody></table></div>`:pgEmpty('Todavía no hay egresos','Registra un gasto o una compra de stock.');
    root.innerHTML=`<div class="pg pg-fin">${pgHead('Finanzas','Gastos, marketing y compras de stock · '+safe(rangeTitle())+'. Las compras se vuelven costo al venderse.',`${actionButton('＋ Gasto','open-expense')}${actionButton('＋ Comprar stock','open-purchase','primary')}`)}
<div class="pg-grid">
 <div class="pg-card pg-feature pg-span2${fin(s.profit)&&s.profit<0?' is-neg':''}"><span>Resultado operativo registrado</span><strong>${money(s.profit)}</strong><div class="pg-feature-foot"><span>Margen neto <b>${fin(s.netMargin)&&fin(s.profit)?pct(s.netMargin):'N/D'}</b></span><span><b>${e.length}</b> egreso${e.length===1?'':'s'} · <b>${purchases.length}</b> compra${purchases.length===1?'':'s'}</span></div></div>
 ${pgTile('Marketing',mon(mkt),'Parte de los gastos operativos')}
 ${pgTile('Inversión en stock',mon(stock),'Capital en mercancía, fuera del P&L')}
 ${pgCard('pg-span2','Egresos y compras de stock','Últimos 12 meses',pgBars(series,fs,'Egresos y compras de stock por mes, últimos 12 meses'),pgLegend(fs))}
 ${pgCard('','Gasto por categoría','Sin inventario',pgHbars(groups))}
 ${pgCard('','Del ingreso al resultado','Período seleccionado',pgLedger([['Ventas netas',money(s.rev)],['− Costo FIFO',money(s.cogs)],['− Gastos operativos',money(s.opex)],['Resultado',money(s.profit),'is-total']]))}
 ${pgCard('pg-span4 pg-book','Libro de egresos','Todos los egresos del período',book,`<span class="pg-count">${rows.length}</span>`)}
</div></div>`+(window.OkenAnalytics?.financeTools()||'');
  }

  /* ═════════ Agenda ═════════ */
  function pgAgenda(){
    const root=$('view-agenda');if(!root)return;
    const data=eb6AgendaSections(),all=data.all,pending=all.filter(x=>!x.done),late=pending.filter(x=>x.date<today()),visible=all.filter(eb5AgendaMatches),modes=[['month','Mes'],['week','Semana'],['list','Lista'],['kanban','Despachos']];
    const date=eb5AgendaDay,day=eb5Weekday(date),when=date===today()?'Hoy':date<today()?'Día pasado':'Próximo';
    const next=all.filter(x=>!x.done&&x.kind==='task'&&['Llamada','Seguimiento','Cobro'].includes(x.type)&&x.date<=eb5ShiftDay(today(),7)&&x.date!==date).sort((a,b)=>String(a.date).localeCompare(String(b.date))||eb6TimeVal(a)-eb6TimeVal(b)),nextShown=next.slice(0,6);
    const openDel=pending.filter(x=>x.kind==='delivery').length,dayOpen=data.onDay.filter(x=>!x.done).length;
    const main=['month','week'].includes(eb5AgendaMode)?eb5AgendaCalendar(visible):eb5AgendaMode==='list'?eb5AgendaList(visible):eb5AgendaKanban(visible);
    root.innerHTML=`<div class="pg pg-ag eb6-agenda-shell">${pgHead('Agenda','Llamadas, entregas y compromisos en una sola vista.',`${eb5Btn('＋ Llamada','agenda-create','outline','data-type="Llamada"')}${eb5Btn('＋ Nueva actividad','agenda-create','primary')}`)}
<div class="pg-card pg-agbar"><div class="eb5-segment" role="group" aria-label="Vista">${modes.map(([k,t])=>`<button data-eb-action="agenda-mode" data-mode="${k}" class="${eb5AgendaMode===k?'active':''}" aria-pressed="${eb5AgendaMode===k}">${t}</button>`).join('')}</div><div class="pg-agnav"><button class="pg-round" data-eb-action="agenda-prev" aria-label="Anterior">‹</button><h2>${safe(eb5AgendaMode==='week'?day:eb5MonthLabel(eb5AgendaMonth))}</h2><button class="pg-round" data-eb-action="agenda-next" aria-label="Siguiente">›</button><button class="btn" data-eb-action="agenda-today">Hoy</button></div><div class="pg-agfilters"><select id="eb5-ag-filter" class="eb5-select" aria-label="Filtrar agenda"><option value="all" ${eb5AgendaFilter==='all'?'selected':''}>Todo</option><option value="calls" ${eb5AgendaFilter==='calls'?'selected':''}>Llamadas</option><option value="deliveries" ${eb5AgendaFilter==='deliveries'?'selected':''}>Entregas</option><option value="pending" ${eb5AgendaFilter==='pending'?'selected':''}>Pendientes</option></select><input class="eb5-input eb5-ag-search" id="eb5-ag-search" value="${safe(eb5AgendaSearch)}" placeholder="Buscar cliente" aria-label="Buscar contacto"></div></div>
<div class="pg-aggrid">
 <section class="pg-card pg-cal eb5-ag-main">${main}<div class="eb5-ag-legend"><span><i class="call"></i>Llamadas</span><span><i class="delivery"></i>Entregas</span><span><i class="meeting"></i>Reuniones</span><span><i class="payment"></i>Cobros</span></div></section>
 <div class="pg-agside">
  <section class="pg-card pg-day"><div class="pg-card-h"><div><p>${safe(when)}</p><h2>${safe(day)}</h2></div>${eb5Btn('＋','agenda-create','ghost pg-round',`data-date="${date}" aria-label="Agendar ese día" title="Agendar ese día"`)}</div><div class="pg-chips"><span><b>${data.calls.length}</b> llamadas</span><span><b>${data.deliveries.length}</b> entregas</span><span class="${dayOpen?'is-open':''}"><b>${dayOpen}</b> por completar</span></div><div class="eb6-timeline-list">${data.onDay.length?data.onDay.map(x=>eb6AgendaLine(x)).join(''):pgEmpty('Día despejado','Selecciona otra fecha o crea una actividad.')}</div>${data.onDay.length?`<details class="pg-hours"><summary>Ritmo del día por hora</summary>${eb6AgendaMinimap(data.onDay)}${eb6AgendaGaps(data.onDay)}</details>`:''}</section>
  <section class="pg-card pg-next"><div class="pg-card-h"><div><h2>Próximos 7 días</h2><p>Llamadas y seguimientos pendientes fuera del día seleccionado, incluidos los vencidos</p></div><span class="pg-count">${next.length}</span></div><div class="eb6-compact-list">${nextShown.length?nextShown.map(x=>`<div class="pg-qitem"><small class="${x.date<today()?'is-late':''}">${x.date<today()?'Vencido · ':''}${safe(eb5Weekday(x.date))}</small>${eb6AgendaLine(x,'compact')}</div>`).join(''):pgEmpty('Sin llamadas pendientes','No hay otros seguimientos en los próximos 7 días.')}${next.length>nextShown.length?`<button class="pg-more" data-eb-action="agenda-mode" data-mode="list">Ver los ${next.length} en la lista</button>`:''}</div><div class="pg-next-foot"><span class="${late.length?'is-late':''}"><b>${late.length}</b> vencido${late.length===1?'':'s'}</span><span><b>${openDel}</b> entrega${openDel===1?'':'s'} pendiente${openDel===1?'':'s'}</span><button class="btn" data-view="ventas">Ver ventas</button></div></section>
 </div>
</div>
<p class="pg-foot">Actividades y entregas provienen de los registros. Los horarios son planificados; no se calculan duraciones ni tiempos de traslado.</p></div>`;
  }


  /* ═════════ Inventario ═════════ */
  function pgInventario(){
    const root=$('view-inventario');if(!root)return;
    const scope=eb5InvScope(),{all,selected,intermediate}=scope,qty=sum(all,p=>p.qty),cost=sum(all,p=>p.value),retail=sum(all,p=>p.qty*n(p.precio)),gross=retail-cost,critical=all.filter(p=>p.activo!==false&&p.qty<=n(p.minStock)),empty=all.filter(x=>x.qty===0).length;
    const nichos=[...new Set(all.map(x=>x.nicho).filter(Boolean))].sort(),grupos=[...new Set(all.filter(x=>eb5InvFilter.nicho==='ALL'||x.nicho===eb5InvFilter.nicho).map(x=>x.grupo).filter(Boolean))].sort(),cats=[...new Set(intermediate.map(x=>x.categoria).filter(Boolean))].sort();
    const filteredBase=all.filter(x=>(eb5InvFilter.nicho==='ALL'||x.nicho===eb5InvFilter.nicho)&&(eb5InvFilter.grupo==='ALL'||x.grupo===eb5InvFilter.grupo));
    const filtersOpen=$('oken-inventory-filters')?.open??true;
    const activeFilters=[eb5InvFilter.nicho,eb5InvFilter.grupo,eb5InvFilter.categoria,eb5InvFilter.estado].filter(v=>v!=='ALL').length,filtering=activeFilters||String(eb5InvFilter.q||'').trim();
    const short=all.filter(p=>p.activo!==false).map(p=>({p,u:Math.max(0,Math.ceil(n(p.minStock)-n(p.qty)))})).filter(x=>x.u>0),shortU=short.reduce((a,x)=>a+x.u,0),shortC=short.reduce((a,x)=>a+x.u*n(x.p.costo),0);
    const detail=eb5InvDetail(scope);
    const reorder=short.length?pgCard('pg-reorder','Para reponer',`${eb5Num(shortU)} uds. para volver al mínimo · costo de referencia ${mon(shortC)}. No es una orden de compra.`,`<ul class="pg-restock">${short.sort((a,b)=>b.u-a.u).slice(0,7).map(({p,u})=>`<li><div><strong>${safe(p.nombre)}</strong><small>${safe(p.categoria||'General')} · ${eb5Num(p.qty)} disponibles / mínimo ${eb5Num(p.minStock)}</small></div><b>+${eb5Num(u)}</b><button type="button" data-eb8-action="stock-detail" data-id="${safe(p.id)}">Kardex</button></li>`).join('')}</ul>`,`<button type="button" class="btn" data-action="open-purchase">Registrar recepción</button>`):'';
    root.innerHTML=`<div class="pg pg-inv eb5-inv-shell">${pgHead('Inventario','Existencias, costo FIFO, precio de venta y movimientos de cada producto.',`${eb5Btn('↓ Inventario CSV','inv-export','outline')}${eb5Btn('＋ Recibir mercancía','inv-purchase','primary')}`)}
<div class="pg-grid">
 <div class="pg-card pg-feature pg-span2"><span>Valor del inventario · costo FIFO</span><strong>${mon(cost)}</strong><div class="pg-feature-foot"><span><b>${eb5Num(qty)}</b> unidades disponibles</span><span><b>${all.length}</b> referencias</span></div></div>
 ${pgTile('Venta potencial a precio actual',mon(retail),`Margen potencial ${mon(gross)} · ${retail?pct(100*gross/retail):'—'}`)}
 ${pgTile('Bajo el mínimo',`${critical.length} <small class="pg-unit">ref.</small>`,shortU?`Reponer ${eb5Num(shortU)} uds. · costo ref. ${mon(shortC)}`:(empty?`${empty} sin existencia`:'Todo por encima del mínimo'),critical.length?'is-neg':'')}
</div>
<section class="pg-card pg-invfilter eb5-filter-panel"><div class="pg-invfilter-row"><label class="oken-inventory-search"><span class="sr-only">Buscar artículo</span><input id="eb5-inv-search" type="search" autocomplete="off" class="eb5-input" value="${safe(eb5InvFilter.q)}" placeholder="Buscar por nombre, SKU o marca" aria-label="Buscar artículo"></label><div class="eb5-segment" role="group" aria-label="Vista de inventario">${[['stock','Existencias'],['kardex','Kardex'],['lotes','Lotes FIFO']].map(([id,name])=>`<button type="button" aria-pressed="${invTab===id}" data-eb-action="inv-tab" data-tab="${id}" class="${invTab===id?'active':''}">${name}</button>`).join('')}</div></div><details id="oken-inventory-filters" ${filtersOpen||activeFilters?'open':''}><summary>Filtros${activeFilters?' · '+activeFilters+' activo'+(activeFilters===1?'':'s'):''}</summary><div class="eb5-inv-filters"><label><span>Nicho</span><select id="eb5-inv-nicho" class="eb5-select">${eb5InvOptions(nichos,eb5InvFilter.nicho,'Todos los nichos')}</select></label><label><span>Grupo</span><select id="eb5-inv-grupo" class="eb5-select">${eb5InvOptions(grupos,eb5InvFilter.grupo,'Todos los grupos')}</select></label><label><span>Categoría</span><select id="eb5-inv-cat" class="eb5-select">${eb5InvOptions(cats,eb5InvFilter.categoria,'Todas las categorías')}</select></label><label><span>Disponibilidad</span><select id="eb5-inv-state" class="eb5-select"><option value="ALL">Todos</option><option value="available" ${eb5InvFilter.estado==='available'?'selected':''}>Con existencia</option><option value="critical" ${eb5InvFilter.estado==='critical'?'selected':''}>Stock crítico</option><option value="empty" ${eb5InvFilter.estado==='empty'?'selected':''}>Agotados</option></select></label>${eb5Btn('Restablecer filtros','inv-reset','ghost')}</div></details>${filtering?`<div class="eb5-selected-summary pg-chips"><span><b>${selected.length}</b> de ${all.length} referencias</span><span><b>${eb5Num(sum(selected,p=>p.qty))}</b> uds.</span><span>FIFO <b>${mon(sum(selected,p=>p.value))}</b></span><span>PVP <b>${mon(sum(selected,p=>p.qty*n(p.precio)))}</b></span></div>`:''}</section>
${detail}
<div class="pg-inv-bottom${shortU?'':' is-single'}">${reorder}${eb5InvCategories(filteredBase,selected)}</div>
<p class="pg-foot">El valor FIFO usa el costo de los lotes que quedan; la venta potencial multiplica existencias por el precio actual, sin descuentos, impuestos ni demanda futura.</p></div>`;
  }

  /* ═════════ Compras ═════════ */
  function pgCompras(){
    const root=$('view-compras');if(!root)return;
    const rows=state.compras.slice().sort(byDate).reverse().filter(x=>eligible(x.fecha)),unique=new Set(rows.map(x=>x.productoId)).size,units=sum(rows,x=>n(x.cantidad)),invested=sum(rows,x=>n(x.cantidad)*n(x.costo)),remaining=sum(rows,x=>n(x.cantidad_restante)*n(x.costo));
    const bySup=Object.entries(Object.groupBy(rows,x=>String(x.proveedor||'').trim()||'Sin proveedor')).map(([name,r])=>({name,value:sum(r,x=>n(x.cantidad)*n(x.costo))})).sort((a,b)=>b.value-a.value);
    const series=eb5FinSeries('12m'),cs=[{key:'compras',name:'Compras de stock',cls:'is-a'}];
    const table=rows.length?`<div class="pg-tw"><table class="pg-table"><thead><tr><th>Recepción</th><th>Artículo</th><th>Proveedor</th><th class="num">Unidades</th><th>Queda en lote</th><th class="num">Costo unitario</th><th class="num">Inversión</th></tr></thead><tbody>${rows.map(x=>{const q=n(x.cantidad),r=n(x.cantidad_restante),w=q>0?Math.max(0,Math.min(100,100*r/q)):0;return `<tr><td>${dateText(x.fecha)}<small>${safe(x.id.slice(0,16))}</small></td><td><strong>${safe(product(x.productoId)?.nombre||'Producto histórico')}</strong></td><td>${safe(x.proveedor||'No especificado')}</td><td class="num">${eb5Num(q)}</td><td><div class="pg-lot"><div class="pg-lot-bar" role="img" aria-label="${eb5Num(r)} de ${eb5Num(q)} unidades siguen en el lote"><i style="width:${w}%"></i></div><span>${eb5Num(r)} de ${eb5Num(q)}</span></div></td><td class="num">${mon(x.costo)}</td><td class="num"><strong>${mon(n(x.costo)*q)}</strong></td></tr>`}).join('')}</tbody></table></div>`:pgEmpty('No hay compras en este período','Registra una recepción para crear lotes FIFO.');
    root.innerHTML=`<div class="pg pg-buy">${pgHead('Compras','Recepciones de mercancía por lote · '+safe(rangeTitle())+'. Cada compra crea un lote FIFO y actualiza stock y Kardex.',`${actionButton('Ver inventario','nav-inventory')}${actionButton('＋ Recibir compra','open-purchase','primary')}`)}
<div class="pg-grid">
 <div class="pg-card pg-feature pg-span2"><span>Invertido en mercancía</span><strong>${mon(invested)}</strong><div class="pg-feature-foot"><span><b>${rows.length}</b> recepcion${rows.length===1?'':'es'}</span><span><b>${eb5Num(units)}</b> unidades</span><span><b>${unique}</b> producto${unique===1?'':'s'}</span></div></div>
 ${pgTile('Aún en lotes',mon(remaining),invested?`${pct(100*remaining/invested)} de lo comprado en el período sigue en stock`:'Sin compras en el período')}
 ${pgTile('Proveedor principal',bySup.length?safe(bySup[0].name):'—',bySup.length&&invested?`${pct(100*bySup[0].value/invested)} de lo invertido en el período`:'Sin compras en el período','is-name')}
 ${pgCard('pg-span3','Compras de stock por mes','Últimos 12 meses · costo de las recepciones',pgBars(series,cs,'Compras de stock por mes, últimos 12 meses'))}
 ${pgCard('','Por proveedor','Período seleccionado',pgHbars(bySup,'Sin compras en el período','Las recepciones aparecerán aquí por proveedor.'))}
 ${pgCard('pg-span4','Recepciones','Lotes recibidos en el período, del más reciente al más antiguo',table,`<span class="pg-count">${rows.length}</span>`)}
</div>
<p class="pg-foot">Las recepciones no son gastos del estado de resultados: su costo pasa a costo de ventas cuando una venta consume el lote. El pago al proveedor no se registra aquí.</p></div>`;
  }
  /* «Ver» en el libro de egresos: ficha de solo lectura del registro (antes el botón no tenía acción). */
  function pgExpenseDetail(id){
    const x=(state.egresos||[]).find(r=>r.id===id);if(!x||typeof modal!=='function')return;
    const camp=(state.campanas||[]).find(c=>c.id===x.campanaId),ad=(state.anuncios||[]).find(a=>a.id===x.anuncioId);
    const rows=[['Fecha',dateText(x.fecha)],['Concepto',safe(x.concepto||x.descripcion||'Gasto')],['Categoría',safe(x.categoria_gasto||'—')],['Importe',mon(x.monto)],['Campaña',safe(camp?.nombre||'—')],['Anuncio',safe(ad?.nombre||'—')],...(x.monedaOriginal&&x.monedaOriginal!=='DOP'?[['Monto original',safe(x.monedaOriginal)+' '+fmt(x.montoOriginal)+' · tasa '+fmt(x.tasaOriginal)]]:[]),['Notas',safe(x.notas||'—')],['Referencia',safe(x.id)]];
    modal('Egreso registrado',`<dl class="pg-ledger pg-detail">${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl><p class="pg-foot">Vista de solo lectura del registro.</p>`);
  }
  document.addEventListener('click',ev=>{const b=ev.target.closest('#view-finanzas [data-action="expense-detail"]');if(!b)return;ev.preventDefault();pgExpenseDetail(b.dataset.id);});

  if(typeof eb5InvScope==='function'&&typeof eb5InvCategories==='function'&&typeof eb5InvDetail==='function'&&typeof invAggregate==='function')renderInventario=pgInventario;
  if(typeof renderCompras==='function'&&typeof product==='function')renderCompras=pgCompras;
  renderCampanas=pgMarketing;
  renderFinanzas=pgFinanzas;
  renderAgenda=pgAgenda;
  window.OkenPages={renderCompras:pgCompras,renderInventario:pgInventario,renderMarketing:pgMarketing,renderFinanzas:pgFinanzas,renderAgenda:pgAgenda};
})();
