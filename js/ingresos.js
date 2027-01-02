/* öken · Ingresos (negocio principal): la misma vista de Egresos, para lo que entra.
   Productos y envíos salen de las ventas vigentes; «Otros» es la ganancia al vender un activo. */
window.Ingresos=(function(){
  if(businessTemplate==='liquor')return null;
  const TIPOS=[{key:'productos',label:'Productos',color:'var(--c-verde,#059669)'},{key:'envios',label:'Envíos',color:'var(--c-azul,#2563eb)'},{key:'otros',label:'Otros ingresos',color:'var(--c-ambar,#d97706)'}];
  const sel={key:'ALL',rango:'',periodo:null};
  const dia=x=>String(x.fecha||'').slice(0,10);
  const cobroEnvio=v=>Math.max(0,Number(v.costoEnvio)||0);
  /* Una fila por tipo e ingreso: la venta se parte en productos y envío. */
  function filas(){
    const out=[];
    for(const v of ventasContables()){
      const total=ventaIngreso(v),envio=Math.min(total,cobroEnvio(v)),resto=cents(total-envio);
      if(resto)out.push({key:'productos',fecha:dia(v),monto:resto});
      if(envio)out.push({key:'envios',fecha:dia(v),monto:envio});
    }
    for(const g of ventasActivosResultado(hoyISO(),1))out.push({key:'otros',fecha:dia(g),monto:g.monto});
    return out.filter(x=>x.fecha<=hoyISO());
  }
  const suma=(lista,rango,key='ALL')=>cents(sumBy(lista.filter(x=>x.fecha.startsWith(rango)&&(key==='ALL'||x.key===key)),x=>x.monto));
  const etiqueta=r=>r.length===7?mesLabel(r):'Acumulado '+r;
  const corto=m=>MESES[Number(m.slice(5,7))-1].slice(0,3);
  const compacto=n=>Intl.NumberFormat('es-DO',{notation:'compact',maximumFractionDigits:1}).format(n);

  /* La misma comparación de Egresos: híbrida contra el mes anterior, o contra el año anterior. */
  function variacion(lista,rango,key){
    const hoy=hoyISO();let c,rotulo='vs mes anterior';
    if(rango.length===7)c=dashboardComparison(rango,hoy);
    else{const y=Number(rango),fin=rango===hoy.slice(0,4)?hoy:rango+'-12-31',p=String(y-1),mes=fin.slice(5,7),d=Math.min(Number(fin.slice(8,10)),Number(finMesBalance(p+'-'+mes).slice(8,10)));
      c={start:rango+'-01-01',currentEnd:fin,priorStart:p+'-01-01',priorEnd:p+'-'+mes+'-'+String(d).padStart(2,'0'),flowLabel:'Acumulado comparable '+rango+' vs '+p};rotulo='vs año anterior';}
    if(!c)return '';
    const entre=(a,z)=>sumBy(lista.filter(x=>x.fecha>=a&&x.fecha<=z&&(key==='ALL'||x.key===key)),x=>x.monto);
    return `<span class="rf-eg-var mkt-ing-var">${dashboardVariation(entre(c.start,c.currentEnd),entre(c.priorStart,c.priorEnd),c.flowLabel,false,rotulo)}</span>`;
  }

  /* Lo que queda del envío tras pagar al mensajero (solo órdenes con pago registrado). */
  function envioNeto(rango){
    const con=ventasContables().filter(v=>dia(v).startsWith(rango)&&cobroEnvio(v)>0&&(v.pagoMensajero!=null||v.envioAdicional>0));
    if(!con.length)return null;
    const cobrado=sumBy(con,v=>Number(v.costoEnvio)||0),pagado=sumBy(con,v=>window.EnvioInterno?.pagado(v)||0);
    return {pagado:cents(pagado),neto:cents(cobrado-pagado)};
  }

  const barra=p=>`<span class="eg-share-track" aria-hidden="true"><span style="width:${Math.max(0,Math.min(100,p))}%;background:var(--pos)"></span></span>`;
  /* De dónde sale cada categoría: productos, repartidores o activos vendidos. */
  function grupos(key,rango){
    const grupos=new Map(),poner=(nombre,monto,n)=>{const g=grupos.get(nombre)||{nombre,monto:0,n:0};g.monto+=monto;g.n+=n;grupos.set(nombre,g);};
    const ventas=ventasContables().filter(v=>dia(v).startsWith(rango)&&dia(v)<=hoyISO());
    if(key==='productos')for(const v of ventas)for(const d of v.detalle||[])poner(d.nombre||state.catalogo.find(p=>p.id===d.productoId)?.nombre||'Producto',(Number(d.cantidad)||0)*(Number(d.precio)||0),Number(d.cantidad)||0);
    if(key==='envios')for(const v of ventas)if(cobroEnvio(v)>0)poner(v.repartidor||'Sin repartidor',cobroEnvio(v),1);
    if(key==='otros')for(const g of ventasActivosResultado(hoyISO(),1))if(dia(g).startsWith(rango))poner(g.concepto,g.monto,1);
    const orden=[...grupos.values()].sort((a,b)=>b.monto-a.monto),top=orden.slice(0,5),resto=orden.slice(5);
    if(resto.length)top.push({nombre:'Los demás ('+resto.length+')',monto:sumBy(resto,x=>x.monto),n:sumBy(resto,x=>x.n)});
    return top;
  }
  function detalle(key,rango,total){
    const top=grupos(key,rango);
    const unidad=n=>key==='productos'?n+(n===1?' ud.':' uds.'):key==='envios'?n+(n===1?' envío':' envíos'):'';
    return top.map(g=>{const p=total>0?100*g.monto/total:0;return `<div class="eg-share-row in-detalle"><span>${esc(g.nombre)} <small>${unidad(g.n)}</small></span><span class="eg-share-num"><b>${rd(g.monto)}</b> ${pctTxt(p)}</span>${barra(p)}</div>`;}).join('')||'<p class="eg-empty">Sin ingresos en este período.</p>';
  }

  function render(){
    if(!$id('ingresos-resumen'))return;
    const lista=filas(),hoy=hoyISO(),year=periodo!=='ALL'?String(periodo).slice(0,4):hoy.slice(0,4),months=annualMonths(year,hoy);
    if(sel.periodo!==periodo)Object.assign(sel,{periodo,key:'ALL',rango:months.includes(periodo)?periodo:year});
    if(sel.rango!==year&&!months.includes(sel.rango)&&!ventanaMeses(hoy).includes(sel.rango))sel.rango=year;
    const ventana=ventanaMeses(hoy);
    const {key,rango}=sel,total=suma(lista,rango),envio=envioNeto(rango);
    const pendientes=(state.ventas||[]).filter(v=>ventaPendiente(v)&&agendaEstado(v)!=='Cancelada'),porEntregar={n:pendientes.length,monto:cents(sumBy(pendientes,v=>v.total))};
    $id('ingresos-periodo').textContent=etiqueta(rango);
    $id('ingresos-periodo').nextElementSibling.textContent=porEntregar.n?`Por entregar ${rd(porEntregar.monto)} · ${porEntregar.n} ${porEntregar.n===1?'pedido':'pedidos'}`:'Ingresos registrados';
    $id('ingresos-kpis').innerHTML=[{key:'ALL',label:'Total ingresos'},...TIPOS].map(t=>`<button type="button" class="eg-kpi" aria-pressed="${t.key===key}" data-key="${t.key}"><span class="eg-kpi-label">${t.label}</span><strong class="eg-kpi-value">${rd(suma(lista,rango,t.key))}</strong>${variacion(lista,rango,t.key)}${t.key==='envios'&&envio?`<small class="in-envio ${envio.neto<0?'pone':''}">Pagado ${rd(envio.pagado)} · ${envio.neto<0?'pusiste':'ganaste'} ${rd(Math.abs(envio.neto))}</small>`:''}</button>`).join('');

    const tipo=TIPOS.find(t=>t.key===key),serie=ventana.map(m=>({m,v:suma(lista,m,key)})),tot=cents(sumBy(serie,x=>x.v)),max=Math.max(0,...serie.map(x=>x.v)),paso=max>0?Math.pow(10,Math.floor(Math.log10(max))):1,tope=Math.max(1,Math.ceil(max/paso)*paso),elegido=serie.find(x=>x.m===rango);
    $id('ingresos-evolucion-title').textContent=(tipo?.label||'Ingresos')+' por mes';
    $id('ingresos-evolucion-sub').textContent=(tipo?.label||'Ingresos registrados')+' · '+rotuloVentana(ventana);
    $id('ingresos-evolucion-stats').innerHTML=`<strong>${rd(elegido?elegido.v:tot)}</strong><span>${elegido?mesLabel(elegido.m):'Total 12 meses'}</span><span>Promedio mensual: <b>${mesesConHistoria(serie)?rd(tot/mesesConHistoria(serie)):'—'}</b></span>`;
    $id('ingresos-evolucion').innerHTML=serie.length?`<div class="eg-trend-axis" aria-hidden="true"><span>${compacto(tope)}</span><span>${compacto(tope/2)}</span><span>0</span></div><div class="eg-trend-bars">${serie.map((x,i)=>{const info=mesLabel(x.m)+': '+rd(x.v);return `<button type="button" aria-pressed="${rango===x.m}" aria-label="${esc(info)}" title="${esc(info)}" data-period="${x.m}"><span class="eg-trend-track" aria-hidden="true"><span class="eg-trend-bar" style="height:${Math.max(0,x.v/tope*100)}%"></span></span><span class="eg-trend-tick">${marcaMes(x.m,i)}</span></button>`;}).join('')}</div>`:'<p class="eg-empty">Sin meses disponibles.</p>';

    $id('ingresos-share-period').textContent=etiqueta(rango);
    $id('ingresos-share-title').textContent=tipo?{productos:'Productos que más ingresan',envios:'Envíos por repartidor',otros:'Origen de otros ingresos'}[key]:'Distribución por categoría';
    $id('ingresos-share-volver').hidden=!tipo;
    $id('ingresos-share').innerHTML=tipo?detalle(key,rango,suma(lista,rango,key)):TIPOS.map(t=>({...t,m:suma(lista,rango,t.key)})).sort((a,b)=>b.m-a.m).map(t=>{const p=total>0?100*t.m/total:0;return `<button type="button" class="eg-share-row" data-key="${t.key}" aria-pressed="${key===t.key}"><span>${t.label}</span><span class="eg-share-num"><b>${rd(t.m)}</b> ${pctTxt(p)}</span><span class="eg-share-track" aria-hidden="true"><span style="width:${Math.max(0,Math.min(100,p))}%;background:${t.color}"></span></span></button>`;}).join('');

    const doce=businessTemplate!=='liquor',meses=doce?ventana:months,rot=m=>corto(m).toUpperCase()+(doce?' '+m.slice(2,4):'');
    if(doce)$id('ingresos-year').previousElementSibling.textContent='Ingresos de 12 meses';
    $id('ingresos-year').textContent=(doce?rotuloVentana(ventana):year)+' · Cifras en RD$';
    $id('ingresos-head').innerHTML='<tr><th scope="col" class="annual-sticky">Categoría</th>'+meses.map(m=>`<th scope="col" class="money ${rango===m?'annual-focus':''}"><button type="button" class="annual-value" data-key="ALL" data-period="${m}">${rot(m)}</button></th>`).join('')+(doce?'<th scope="col" class="money annual-acum">12 meses</th></tr>':`<th scope="col" class="money annual-acum"><button type="button" class="annual-value" data-key="ALL" data-period="${year}">Acumulado</button></th></tr>`);
    const celdas=k=>[...meses,year].map((m,i)=>{const total12=doce&&i===meses.length,v=total12?cents(sumBy(meses,x=>suma(lista,x,k))):suma(lista,m,k);if(total12)return `<td class="money annual-acum font-black" title="${rd(v)}">${formatMoney(v)}</td>`;return `<td class="money ${(i===meses.length?'annual-acum font-black':'')+' '+(key===k&&rango===m?'annual-focus':'')}"><button type="button" class="annual-value" data-key="${k}" data-period="${m}" title="${rd(v)}">${formatMoney(v)}</button></td>`;}).join('');
    $id('ingresos-resumen').innerHTML=TIPOS.map(t=>`<tr><th scope="row" class="annual-sticky ${key===t.key?'annual-focus':''}"><button type="button" class="annual-link" data-key="${t.key}">${t.label} <span aria-hidden="true">›</span></button></th>${celdas(t.key)}</tr>`).join('')+`<tr class="annual-total"><th scope="row" class="annual-sticky">Total ingresos</th>${celdas('ALL')}</tr>`;
  }

  const vista=$id('view-ingresos');
  vista.addEventListener('click',e=>{
    const b=e.target.closest('[data-key],[data-period]');if(!b)return;
    if(b.dataset.key)sel.key=b.dataset.key;
    if(b.dataset.period)sel.rango=b.dataset.period;
    render();
  });
  window.addEventListener('load',()=>{
    const nav=navigate;navigate=function(v){const r=nav.apply(this,arguments);if(v==='ingresos'&&$id('view-ingresos').classList.contains('active')){
      $id('page-title').textContent='Ingresos';const i=$id('header-icon');if(i){i.innerHTML='<i data-lucide="trending-up" class="w-6 h-6"></i>';window.lucide?.createIcons();}
      document.title='Ingresos · öken';render();}return r;};
    const todo=renderAll;renderAll=function(){const r=todo.apply(this,arguments);if($id('view-ingresos').classList.contains('active'))render();return r;};
  });
  return Object.freeze({render,filas,suma,grupos,reiniciar:()=>{sel.periodo=null;}});
})();
