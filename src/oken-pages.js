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
  function pgBars(rows,series,label,cur=rows.length-1){
    if(!rows.length||!rows.some(r=>series.some(s=>n(r[s.key])>0)))return pgEmpty('Sin movimientos en los últimos 12 meses','El gráfico aparece al registrar operaciones.');
    const raw=Math.max(1,...rows.flatMap(r=>series.map(s=>n(r[s.key])))),mag=10**Math.floor(Math.log10(raw)),step=[1,2,2.5,5,10].map(m=>m*mag/4).find(st=>st*4>=raw)||raw/4,top=step*4;
    const ticks=[0,1,2,3,4].map(i=>i*step);
    return `<figure class="pg-plot" role="img" aria-label="${safe(label)}"><div class="pg-y">${ticks.map(t=>`<span style="bottom:${100*t/top}%">${compact(t)}</span>`).join('')}</div><div class="pg-cols">${ticks.slice(1).map(t=>`<i class="pg-gl" style="bottom:${100*t/top}%"></i>`).join('')}${rows.map((r,i)=>`<div class="pg-col${i===cur?' is-current':''}${r.cls?' '+r.cls:''}">${series.map(s=>`<span class="pg-bar ${s.cls}" style="height:${Math.max(n(r[s.key])>0?2:0,100*n(r[s.key])/top)}%"></span>`).join('')}<div class="pg-pop"><b>${safe(r.label)}</b>${series.map(s=>`<span>${s.name}: ${mon(r[s.key])}</span>`).join('')}</div></div>`).join('')}</div><div class="pg-x">${rows.map(r=>`<span>${safe(r.label).replace('.','')}</span>`).join('')}</div></figure>`;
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
    const campTable=rows.length?`<div class="pg-tw"><table class="pg-table"><thead><tr><th>Campaña</th><th>Estado</th><th class="num">Pedidos</th><th class="num">Ventas</th><th class="num">Invertido</th><th class="num">ROAS</th><th class="num">ROI</th><th class="num">Histórico</th><th><span class="sr-only">Acciones</span></th></tr></thead><tbody>${rows.map(c=>`<tr><td><strong>${safe(c.nombre)}</strong><small>${safe(c.objetivo||'Sin objetivo')} · ${c.ads} anuncio${c.ads===1?'':'s'}</small></td><td><span class="eb6-campaign-status ${c.estado==='Activa'?'active':''}">${safe(c.estado||'Activa')}</span></td><td class="num">${c.orders}</td><td class="num">${mon(c.revenue)}<small class="mkt-orders">${c.orders} pedido${c.orders===1?'':'s'}</small></td><td class="num">${mon(c.spend)}</td><td class="num">${eb6Ratio(c.roas)}</td><td class="num ${c.roi!==null&&c.roi<0?'is-neg':''}">${eb6Perc(c.roi)}</td><td class="num"><span title="Desde el inicio: ${c.histOrders} ventas, inversión ${mon(c.histSpend)}">${mon(c.histBilled)}</span><small>${c.histSpend>0?(c.histBilled/c.histSpend).toFixed(2)+'× ROAS':'Sin inversión'}</small></td><td><div class="pg-row-acts"><button data-action="campaign-detail" data-id="${safe(c.id)}">Anuncios</button><button data-action="spend-campaign" data-id="${safe(c.id)}">＋ Inversión</button><button data-action="edit-campaign" data-id="${safe(c.id)}">Editar</button></div></td></tr>`).join('')}</tbody></table></div>`:pgEmpty('Aún no hay campañas','Crea una campaña y vincúlala al registrar ventas.');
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
    const book=rows.length?`<div class="pg-tw"><table class="pg-table"><thead><tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th>Campaña</th><th class="num">Importe</th><th><span class="sr-only">Acción</span></th></tr></thead><tbody>${rows.map(x=>`<tr><td>${dateText(x.fecha)}</td><td><strong>${safe(x.concepto||x.descripcion||'Gasto')}</strong></td><td><span class="pg-chip">${safe(x.categoria_gasto||'Otros')}</span></td><td>${safe(state.campanas.find(c=>c.id===x.campanaId)?.nombre||'—')}</td><td class="num">${mon(x.monto)}</td><td><div class="pg-row-acts"><button data-action="expense-detail" data-id="${safe(x.id)}">Ver</button></div></td></tr>`).join('')}</tbody><tfoot><tr><td colspan="4">Total de los ${rows.length} egreso${rows.length===1?'':'s'} listados</td><td class="num">${mon(sum(rows,x=>x.monto))}</td><td></td></tr></tfoot></table></div>`:pgEmpty('Todavía no hay egresos','Registra un gasto o una compra de stock.');
    root.innerHTML=`<div class="pg pg-fin">${pgHead('Finanzas','Gastos, marketing y compras de stock · '+safe(rangeTitle())+'. Las compras se vuelven costo al venderse.',`<button type="button" class="btn" data-kx-go="bancos">Bancos</button>${actionButton('＋ Gasto','open-expense')}${actionButton('＋ Comprar stock','open-purchase','primary')}`)}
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
<div class="pg-grid pg-agkpi">
 ${pgTile('Por hacer hoy',String(all.filter(x=>x.date===today()&&!x.done).length),'Llamadas, entregas y compromisos de hoy')}
 ${pgTile('Vencidos',String(late.length),late.length?'Pendientes con fecha anterior a hoy':'Nada atrasado',late.length?'is-neg':'')}
 ${pgTile('Entregas pendientes',String(openDel),'Pedidos agendados sin entregar')}
 ${pgTile('Próximos 7 días',String(pending.filter(x=>x.date>=today()&&x.date<=eb5ShiftDay(today(),7)).length),'Todas las actividades abiertas')}
</div>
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
    const filtersOpen=$('oken-inventory-filters')?.open??false;
    const activeFilters=[eb5InvFilter.nicho,eb5InvFilter.grupo,eb5InvFilter.categoria,eb5InvFilter.estado].filter(v=>v!=='ALL').length,filtering=activeFilters||String(eb5InvFilter.q||'').trim();
    const short=all.filter(p=>p.activo!==false).map(p=>({p,u:Math.max(0,Math.ceil(n(p.minStock)-n(p.qty)))})).filter(x=>x.u>0),shortU=short.reduce((a,x)=>a+x.u,0),shortC=short.reduce((a,x)=>a+x.u*n(x.p.costo),0);
    const detail=eb5InvDetail(scope);
    const reorder=short.length?pgCard('pg-reorder','Para reponer',`${eb5Num(shortU)} uds. para volver al mínimo · costo de referencia ${mon(shortC)}. No es una orden de compra.`,`<ul class="pg-restock">${short.sort((a,b)=>b.u-a.u).slice(0,7).map(({p,u})=>`<li><div><strong>${safe(p.nombre)}</strong><small>${safe(p.categoria||'General')} · ${eb5Num(p.qty)} disponibles / mínimo ${eb5Num(p.minStock)}</small></div><b>+${eb5Num(u)}</b><button type="button" data-eb8-action="stock-detail" data-id="${safe(p.id)}">Kardex</button></li>`).join('')}</ul>`,`<button type="button" class="btn" data-action="open-purchase">Registrar recepción</button>`):'';
    root.innerHTML=`<div class="pg pg-inv eb5-inv-shell">${pgHead('Inventario','Existencias, costo FIFO, precio de venta y movimientos de cada producto.',`<button type="button" class="btn" data-kx-go="kardex">Kardex</button>${eb5Btn('↓ Inventario CSV','inv-export','outline')}${eb5Btn('＋ Recibir mercancía','inv-purchase','primary')}`)}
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
  /* ═════════ Clientes ═════════
     Directorio + ficha contextual. Usa custAggregate/activeSales/saleRevenue y el mismo cálculo de saldo
     pendiente que Ventas (total − cobrado). Sin datos nuevos ni reglas nuevas. */
  let crmSel='';
  const MES=['ene','feb','mar','abr','may','jun','jul','ago','sept','oct','nov','dic'];
  const monthLabel=k=>{const [y,m]=String(k).split('-');return MES[+m-1]+' '+String(y).slice(2)};
  const cents=v=>Math.round(n(v)*100);
  function crmData(){
    const sales=activeSales(),ag=custAggregate(sales),byId=new Map(ag.map(x=>[x.id,x]));
    const due=new Map(),open=new Map();
    for(const v of sales){const d=cents(v.total)-cents(v.cobrado??v.total);if(d>0&&v.clienteId){due.set(v.clienteId,(due.get(v.clienteId)||0)+d);open.set(v.clienteId,(open.get(v.clienteId)||0)+1)}}
    const rows=(state.clientes||[]).map(c=>{const a=byId.get(c.id)||{};return {c,orders:a.orders||0,revenue:a.revenue||0,last:a.last||'',dates:(a.dates||[]).slice().sort(),due:(due.get(c.id)||0)/100,open:open.get(c.id)||0}}).sort((a,b)=>b.revenue-a.revenue||String(a.c.nombre).localeCompare(String(b.c.nombre)));
    const anon=sales.filter(v=>!v.clienteId);
    return {sales,rows,anon};
  }
  function crmCard(r,total){
    if(!r)return `<aside class="pg-card co-ctx sup-ctx"><div class="pg-empty"><strong>Sin clientes registrados</strong><span>Crea un cliente y vincúlalo a sus ventas.</span></div></aside>`;
    const c=r.c,share=total?100*r.revenue/total:0,ticket=r.orders?r.revenue/r.orders:null,credit=n(c.credito);
    const span=r.dates.length>1?Math.round((new Date(r.dates.at(-1)+'T12:00:00')-new Date(r.dates[0]+'T12:00:00'))/864e5/(r.dates.length-1)):null;
    const since=r.last?Math.max(0,Math.round((new Date(today()+'T12:00:00')-new Date(r.last+'T12:00:00'))/864e5)):null;
    const sales=activeSales().filter(v=>v.clienteId===c.id),recent=sales.slice().sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha))).slice(0,4);
    const prod=new Map();for(const v of sales)for(const d of v.detalle||[]){const k=d.productoId;if(!k)continue;const x=prod.get(k)||{units:0,value:0};x.units+=n(d.cantidad);x.value+=n(d.neto??n(d.cantidad)*n(d.precio));prod.set(k,x)}
    const top=[...prod.entries()].sort((a,b)=>b[1].value-a[1].value).slice(0,4);
    const keys=(()=>{const [y,m]=today().split('-').map(Number),o=[];for(let i=11;i>=0;i--){const t=new Date(y,m-1-i,1);o.push(t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0'))}return o})(),mv=new Map(keys.map(k=>[k,0]));for(const v of sales){const k=String(v.fecha).slice(0,7);if(mv.has(k))mv.set(k,mv.get(k)+saleRevenue(v))}
    const mmax=Math.max(1,...mv.values()),contact=[c.contacto,c.telefono,c.email].filter(Boolean).map(safe).join(' · ');
    const use=credit>0?100*r.due/credit:null;
    return `<aside class="pg-card co-ctx sup-ctx" aria-label="Ficha de ${safe(c.nombre)}">
  <div class="sup-top"><span class="sup-av" aria-hidden="true">${safe(String(c.nombre||'?').trim().charAt(0).toUpperCase())}</span><div><h2>${safe(c.nombre)}</h2><p>${contact||'Sin datos de contacto'}</p></div><button type="button" class="pg-round" data-action="edit-client" data-id="${safe(c.id)}" aria-label="Editar ${safe(c.nombre)}" title="Editar cliente">✎</button></div>
  <dl class="sup-figs"><div><dt>Ventas históricas</dt><dd>${mon(r.revenue)}<small>${pct(share)} de los clientes registrados</small></dd></div><div><dt>Ticket promedio</dt><dd>${ticket===null?'—':mon(ticket)}<small>${r.orders} pedido${r.orders===1?'':'s'}</small></dd></div><div><dt>Última compra</dt><dd>${r.last?dateText(r.last):'—'}<small>${since===null?'Sin compras':since===0?'Hoy':'Hace '+since+' día'+(since===1?'':'s')}</small></dd></div><div><dt>Frecuencia</dt><dd>${span===null?'—':'Cada '+span+' d'}<small>${span===null?'Necesita 2 compras o más':'Promedio entre compras'}</small></dd></div></dl>
  <div class="sup-block"><h3>Crédito y saldo</h3><div class="crm-credit${use!==null&&use>100?' is-over':''}"><div><span>Por cobrar</span><b>${mon(r.due)}</b></div><div><span>Límite</span><b>${credit>0?mon(credit):'Sin crédito'}</b></div>${use!==null?`<div class="crm-meter" role="img" aria-label="Uso del crédito ${pct(use)}"><i style="width:${Math.min(100,Math.max(use>0?2:0,use))}%"></i></div><small>${use>100?'Supera el límite de crédito':pct(use)+' del límite en uso'}${r.open?' · '+r.open+' factura'+(r.open===1?'':'s')+' abierta'+(r.open===1?'':'s'):''}</small>`:`<small>${r.open?r.open+' factura'+(r.open===1?'':'s')+' con saldo':'Sin facturas pendientes'}</small>`}</div></div>
  <div class="sup-block"><h3>Compras por mes · 12 meses</h3><div class="crm-spark" role="img" aria-label="Compras por mes de ${safe(c.nombre)}">${[...mv.entries()].map(([k,v])=>`<i title="${k}: ${mon(v)}" style="height:${v>0?Math.max(4,100*v/mmax):0}%"></i>`).join('')}</div>${keys.length?`<div class="crm-spark-x" aria-hidden="true"><span>${monthLabel(keys[0])}</span><span>${monthLabel(keys.at(-1))}</span></div>`:''}</div>
  <div class="sup-block"><h3>Lo que más compra</h3>${top.length?`<ul class="sup-costs">${top.map(([pid,x])=>`<li><span>${safe(product(pid)?.nombre||'Producto histórico')}</span><b>${mon(x.value)}</b><em>${eb5Num(x.units)} u</em></li>`).join('')}</ul>`:'<p class="ok-sub">Sin ventas vinculadas.</p>'}</div>
  <div class="sup-block"><h3>Últimas ventas</h3>${recent.length?`<ul class="sup-lots">${recent.map(v=>{const d=cents(v.total)-cents(v.cobrado??v.total);return `<li><span>${dateText(v.fecha)}</span><span>${d>0?'Saldo '+mon(d/100):'Cobrada'}</span><b>${mon(v.total)}</b></li>`}).join('')}</ul>`:'<p class="ok-sub">Sin ventas vinculadas.</p>'}</div>
  ${c.notas?`<p class="sup-terms"><b>Notas</b> ${safe(c.notas)}</p>`:''}
  <div class="sup-acts"><button type="button" class="btn primary" data-action="edit-client" data-id="${safe(c.id)}">Editar cliente</button><button type="button" class="btn" data-action="open-sale">Ver ventas</button></div>
 </aside>`;
  }
  function pgCRM(){
    const root=$('view-crm');if(!root)return;
    const {rows,anon,sales}=crmData(),total=rows.reduce((a,r)=>a+r.revenue,0),buyers=rows.filter(r=>r.orders>0).length;
    if(!rows.some(r=>r.c.id===crmSel))crmSel=rows[0]?.c.id||'';
    const sel=rows.find(r=>r.c.id===crmSel),max=Math.max(1,...rows.map(r=>r.revenue)),due=rows.reduce((a,r)=>a+r.due,0),dueN=rows.reduce((a,r)=>a+r.open,0);
    const top3=total?100*rows.slice(0,3).reduce((a,r)=>a+r.revenue,0)/total:null;
    const d90=(()=>{const x=new Date(today()+'T12:00:00');x.setDate(x.getDate()-89);return x.toISOString().slice(0,10)})(),inactive=rows.filter(r=>r.orders>0&&r.last<d90).length;
    const list=rows.map(r=>{const share=total?100*r.revenue/total:0,on=r.c.id===crmSel;return `<tr class="${on?'is-sel':''}"><td><button type="button" class="co-pick" data-pg="crm-pick" data-id="${safe(r.c.id)}" aria-pressed="${on}"><b>${safe(r.c.nombre)}</b><small class="ok-sub">${safe(r.c.contacto||r.c.telefono||'Sin contacto')}${r.c.estado==='Inactivo'?' · Inactivo':''}</small></button></td><td class="num">${r.orders}</td><td class="num">${mon(r.revenue)}</td><td><div class="sup-share"><div aria-hidden="true"><i style="width:${Math.max(r.revenue>0?2:0,100*r.revenue/max)}%"></i></div><span>${pct(share)}</span></div></td><td class="num${r.due>0?' crm-due':''}">${r.due>0?mon(r.due):'—'}</td><td>${r.last?dateText(r.last):'—'}</td></tr>`}).join('');
    root.innerHTML=`<div class="pg pg-sup pg-crm">${pgHead('Clientes','Cartera de clientes registrados: compras, saldo pendiente y crédito.',`<button type="button" class="btn" data-cxc-go="cxc">Cuentas por cobrar</button>${actionButton('＋ Nuevo cliente','open-client','primary')}`)}
<div class="pg-grid">
 <div class="pg-card pg-feature pg-span2"><span>Ventas a clientes registrados</span><strong>${mon(total)}</strong><div class="pg-feature-foot"><span><b>${rows.length}</b> cliente${rows.length===1?'':'s'}</span><span><b>${buyers}</b> con compras</span><span><b>${inactive}</b> sin comprar en 90 días</span></div></div>
 ${pgTile('Por cobrar',mon(due),dueN?`${dueN} factura${dueN===1?'':'s'} con saldo pendiente`:'Sin saldos pendientes')}
 ${pgTile('Concentración top 3',top3===null?'N/D':pct(top3),'De las ventas a clientes registrados')}
</div>
<div class="co-layout sup-layout"><section class="pg-card"><div class="pg-card-h"><div><h2>Directorio</h2><p>Toda la historia · selecciona un cliente para ver su ficha</p></div><input class="input ok-filter sup-filter" type="search" placeholder="Filtrar clientes" aria-label="Filtrar clientes" data-ok-filter="#pg-crm-table"></div><div class="pg-tw"><table class="pg-table" id="pg-crm-table"><thead><tr><th>Cliente</th><th class="num">Pedidos</th><th class="num">Ventas</th><th>Participación</th><th class="num">Por cobrar</th><th>Última compra</th></tr></thead><tbody>${list||`<tr><td colspan="6">${pgEmpty('Aún no hay clientes','Registra una cuenta y vincúlala a las ventas.')}</td></tr>`}</tbody></table></div></section>${crmCard(sel,total)}</div>
<p class="pg-foot">${anon.length?`${anon.length} de ${sales.length} ventas no tienen cliente asignado (consumidor final) y no aparecen en este directorio. `:''}Información local: no se comparte con ningún servicio.</p></div>`;
  }
  document.addEventListener('click',ev=>{const b=ev.target.closest('#view-crm [data-pg="crm-pick"]');if(!b)return;crmSel=b.dataset.id||'';pgCRM();document.querySelector(`#view-crm [data-pg="crm-pick"][data-id="${CSS.escape(crmSel)}"]`)?.focus();});

  /* ═════════ Activos fijos (Öken 22.8) ═════════
     Registro de activos y su depreciación. Fuente única: los registros «Compra de activo (CAPEX)»
     (state.finanzasCorp, tipo 'activo') y los asientos de depreciación que genera OkenFinance.companyLedger
     (línea recta mensual, sin valor residual, desde el cierre del mes de compra). Esta página no calcula una
     depreciación propia: lee la del libro, la misma que usan el estado de resultados y el balance. */
  let asSel='';
  const MES2=['ene','feb','mar','abr','may','jun','jul','ago','sept','oct','nov','dic'];
  const mLabel=k=>{const [y,m]=String(k).split('-');return MES2[+m-1]+' '+String(y).slice(2)};
  const addMonthKey=(k,d)=>{const [y,m]=k.split('-').map(Number),t=new Date(y,m-1+d,1);return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')};
  const CLASE={ppe:'Propiedades y equipos',intangible:'Intangible'};
  function asData(){
    const F=window.OkenFinance,list=(state.finanzasCorp||[]).filter(m=>m.tipo==='activo');
    const book=F?F.companyLedger(state,{id:'activos'},{asOf:'9999-12-31'}):{entries:[]};
    const dep=new Map();for(const e of book.entries){if(e.src?.type!=='depreciacion')continue;const a=e.src.activo,amt=(e.lines.find(l=>l[0]==='da')||[0,0])[1];if(!dep.has(a))dep.set(a,[]);dep.get(a).push({date:e.date,c:amt})}
    const t=today(),mk=t.slice(0,7);
    const rows=list.map(m=>{const foreign=!!(m.moneda&&String(m.moneda).toUpperCase()!=='DOP'),sch=(dep.get(m.id)||[]).sort((a,b)=>a.date.localeCompare(b.date)),cost=Math.round(n(m.monto)*100);
      const acc=sch.filter(x=>x.date<=t).reduce((a,x)=>a+x.c,0),life=Math.max(0,Math.round(n(m.vidaUtilMeses))),monthly=sch.find(x=>x.date.slice(0,7)>=mk)?.c||0,end=sch.at(-1)?.date||'';
      return {m,foreign,cost,acc,book:cost-acc,life,sch,monthly,end,clase:m.clase==='intangible'?'intangible':'ppe',done:sch.length>0&&end<=t}}).sort((a,b)=>String(b.m.fecha).localeCompare(String(a.m.fecha)));
    return {rows,local:rows.filter(r=>!r.foreign),mk};
  }
  const cMon=c=>mon(c/100);
  function pgActivos(){
    const root=$('view-activos');if(!root||window.OkenPatrimonio)return;
    const {rows,local,mk}=asData();
    const cost=local.reduce((a,r)=>a+r.cost,0),acc=local.reduce((a,r)=>a+r.acc,0),book=cost-acc;
    const thisM=local.reduce((a,r)=>a+r.sch.filter(x=>x.date.slice(0,7)===mk).reduce((s,x)=>s+x.c,0),0),nextK=addMonthKey(mk,1),nextM=local.reduce((a,r)=>a+r.sch.filter(x=>x.date.slice(0,7)===nextK).reduce((s,x)=>s+x.c,0),0);
    const active=local.filter(r=>!r.done&&r.life>0).length,finished=local.filter(r=>r.done).length;
    const keys=Array.from({length:24},(_,i)=>addMonthKey(mk,i-11));
    const series=keys.map(k=>({label:mLabel(k),v:local.reduce((a,r)=>a+r.sch.filter(x=>x.date.slice(0,7)===k).reduce((s,x)=>s+x.c,0),0)/100,cls:k>mk?'is-future':''}));
    const byClass=['ppe','intangible'].map(k=>({name:CLASE[k],value:local.filter(r=>r.clase===k).reduce((a,r)=>a+r.book,0)/100})).filter(x=>x.value>0);
    if(!local.some(r=>r.m.id===asSel))asSel='';
    const tr=local.map(r=>{const p=r.cost?100*r.acc/r.cost:0;return `<tr class="${r.m.id===asSel?'is-sel':''}"><td><button type="button" class="co-pick" data-pg="asset-open" data-id="${safe(r.m.id)}"><b>${safe(r.m.concepto||'Activo')}</b><small class="ok-sub">${CLASE[r.clase]} · alta ${dateText(r.m.fecha)}</small></button></td><td class="num">${cMon(r.cost)}</td><td class="num">${r.life?r.life+' meses':'—'}</td><td class="num">${r.life?cMon(r.monthly||0):'—'}</td><td class="num">${cMon(r.acc)}</td><td class="num"><b>${cMon(r.book)}</b></td><td><div class="as-prog"><div aria-hidden="true"><i style="width:${Math.min(100,Math.max(r.acc>0?2:0,p))}%"></i></div><span>${r.life?(r.done?'Depreciado':pct(p)+' · termina '+mLabel(r.end.slice(0,7))):'Sin vida útil'}</span></div></td></tr>`}).join('');
    const foreign=rows.filter(r=>r.foreign);
    root.innerHTML=`<div class="pg pg-assets">${pgHead('Activos fijos','Propiedades, equipos e intangibles con su depreciación mensual en línea recta, la misma que usan los estados financieros.',`<button type="button" class="btn primary" data-pg="asset-new">＋ Registrar activo</button>`)}
<div class="pg-grid">
 <div class="pg-card pg-feature pg-span2"><span>Valor en libros</span><strong>${cMon(book)}</strong><div class="pg-feature-foot"><span><b>${local.length}</b> activo${local.length===1?'':'s'}</span><span><b>${cMon(cost)}</b> costo</span><span><b>${cost?pct(100*acc/cost):'0%'}</b> depreciado</span></div></div>
 ${pgTile('Depreciación acumulada',cMon(acc),cost?`${pct(100*acc/cost)} del costo · ${finished} totalmente depreciado${finished===1?'':'s'}`:'Sin activos registrados')}
 ${pgTile('Depreciación de este mes',cMon(thisM),`Gasto del mes en resultados · próximo mes ${cMon(nextM)} · ${active} en depreciación`)}
 ${pgCard('pg-span3','Depreciación por mes','Últimos 12 meses registrados y próximos 12 programados',`${pgLegend([{cls:'is-a',name:'Registrada'},{cls:'is-b',name:'Programada'}])}${pgBars(series,[{key:'v',cls:'is-a',name:'Depreciación'}],'Depreciación por mes',11)}`)}
 ${pgCard('','Valor en libros por tipo','Costo menos depreciación acumulada',pgHbars(byClass,'Sin activos','Registra un activo para verlo aquí.'))}
 ${pgCard('pg-span4','Registro de activos','Abre un activo para ver su calendario de depreciación completo',local.length?`<div class="pg-tw"><table class="pg-table as-table"><thead><tr><th>Activo</th><th class="num">Costo</th><th class="num">Vida útil</th><th class="num">Cuota mensual</th><th class="num">Acumulada</th><th class="num">Valor en libros</th><th>Avance</th></tr></thead><tbody>${tr}</tbody></table></div>`:pgEmpty('Aún no hay activos','Registra un equipo, vehículo, mobiliario o software con su costo y vida útil.'),`<span class="pg-count">${local.length}</span>`)}
</div>
<p class="pg-foot">Método: línea recta mensual sin valor residual, desde el cierre del mes de compra; el último mes ajusta el redondeo. La compra se registra como inversión (CAPEX) y cada cuota como gasto de «Depreciación y amortización».${foreign.length?` ${foreign.length} activo${foreign.length===1?'':'s'} en otra moneda no se deprecia${foreign.length===1?'':'n'} (el motor financiero los excluye).`:''}</p></div>`;
  }
  function pgAssetDetail(id){
    const r=asData().local.find(x=>x.m.id===id);if(!r||typeof modal!=='function')return;asSel=id;
    const t=today();let run=0;
    const body=r.sch.map((x,i)=>{run+=x.c;const past=x.date<=t;return `<tr class="${past?'':'is-future'}"><td>${i+1}</td><td>${dateText(x.date)}</td><td class="num">${cMon(x.c)}</td><td class="num">${cMon(run)}</td><td class="num">${cMon(r.cost-run)}</td><td>${past?'Registrada':'Programada'}</td></tr>`}).join('');
    modal(r.m.concepto||'Activo',`<dl class="pg-ledger pg-detail"><div><dt>Tipo</dt><dd>${CLASE[r.clase]}</dd></div><div><dt>Fecha de compra</dt><dd>${dateText(r.m.fecha)}</dd></div><div><dt>Costo</dt><dd>${cMon(r.cost)}</dd></div><div><dt>Vida útil</dt><dd>${r.life} meses</dd></div><div><dt>Depreciación acumulada al ${dateText(t)}</dt><dd>${cMon(r.acc)}</dd></div><div class="is-total"><dt>Valor en libros</dt><dd>${cMon(r.book)}</dd></div></dl>
<h3 class="as-h3">Calendario de depreciación</h3><div class="tablewrap as-sched"><table class="tbl"><thead><tr><th>#</th><th>Cierre de mes</th><th class="num">Cuota</th><th class="num">Acumulada</th><th class="num">Valor en libros</th><th>Estado</th></tr></thead><tbody>${body||tdEmpty(6,'Sin vida útil: no se deprecia')}</tbody></table></div><p class="pg-foot">Registro de solo lectura. Para corregir un activo, consulta el historial de movimientos de capital en Finanzas.</p>`);
    pgActivos();
  }
  function pgAssetForm(){
    if(typeof modal!=='function')return;
    modal('Registrar activo fijo',`<p class="subnote">Se guarda como «Compra de activo (CAPEX)» en los movimientos de capital: sale del efectivo y se deprecia cada mes durante su vida útil.</p><div class="formgrid">${input('Descripción','as-name','text','',{required:true,placeholder:'Vehículo de reparto, laptop, licencia…'})}${input('Fecha de compra','as-date','date',today(),{required:true})}${input('Costo RD$','as-cost','number','',{min:.01,step:.01,required:true})}${input('Vida útil · meses','as-life','number',36,{min:1,step:1,required:true})}${select('Tipo','as-class',[{value:'ppe',label:'Propiedades y equipos'},{value:'intangible',label:'Intangible (software, licencias, marcas)'}],'ppe','')}</div>${footButtons('Registrar activo')}`,'as-asset');
  }
  document.addEventListener('submit',async e=>{
    const f=e.target.closest('form[data-form="as-asset"]');if(!f||window.OkenPatrimonio)return;e.preventDefault();e.stopImmediatePropagation();
    try{
      const concepto=val('as-name').trim(),fecha=val('as-date'),monto=Number(val('as-cost')),vida=Math.round(Number(val('as-life'))),clase=val('as-class')==='intangible'?'intangible':'ppe';
      if(!concepto)throw Error('Indica la descripción');if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha))throw Error('Fecha no válida');if(!(monto>0)||!Number.isFinite(monto))throw Error('Costo mayor que cero');if(!(vida>=1))throw Error('Vida útil de al menos 1 mes');
      const rec={id:uid('FIN'),fecha,tipo:'activo',monto:Math.round(monto*100)/100,concepto,moneda:'DOP',registradoEn:new Date().toISOString(),vidaUtilMeses:vida,clase};
      const ok=await change('Compra de activo (CAPEX) registrado','finanzas',rec.id,()=>{if(!Array.isArray(state.finanzasCorp))state.finanzasCorp=[];state.finanzasCorp.push(rec)});
      if(ok){closeModal();asSel=rec.id;pgActivos()}
    }catch(err){console.error(err);toast(err.message||'Revisa los campos',true)}
  },true);
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('#view-activos [data-pg]');if(!b||window.OkenPatrimonio)return;
    if(b.dataset.pg==='asset-new')pgAssetForm();
    else if(b.dataset.pg==='asset-open')pgAssetDetail(b.dataset.id);
  });
  /* Integración: vista propia dentro de «Gestión empresarial». */
  if(!document.getElementById('view-activos')){const el=document.createElement('div');el.id='view-activos';el.className='section';document.querySelector('main.workspace')?.append(el)}
  if(typeof navTitle==='object')navTitle.activos='Activos fijos';
  try{OkenEnterprise.companyRoutes.add('activos')}catch(_){}
  try{if(view==='activos'){document.querySelectorAll('.section').forEach(el=>el.classList.toggle('active',el.id==='view-activos'))}}catch(_){}
  {const prev=render;render=function(){const r=prev.apply(this,arguments);try{if(typeof view!=='undefined'&&view==='activos')pgActivos()}catch(e){console.error(e)}return r}}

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
  if(typeof renderCRM==='function'&&typeof custAggregate==='function')renderCRM=pgCRM;
  renderCampanas=pgMarketing;
  renderFinanzas=pgFinanzas;
  renderAgenda=pgAgenda;
  window.OkenPages={pgHead,pgCard,pgTile,pgLedger,pgEmpty,pgBars,pgHbars,pgLegend,renderActivos:pgActivos,renderCRM:pgCRM,renderCompras:pgCompras,renderInventario:pgInventario,renderMarketing:pgMarketing,renderFinanzas:pgFinanzas,renderAgenda:pgAgenda};
})();
