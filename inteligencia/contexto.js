/* öken Intelligence · motor de contexto. SOLO LECTURA: reconoce dónde está el usuario y qué tiene seleccionado,
   y reúne los datos con las mismas funciones que usan las pantallas (no recalcula cifras por su cuenta). */
(function(){
  'use strict';
  const C=window.OkenCalculo;
  const $=id=>document.getElementById(id);
  const tryv=(f,d)=>{try{const v=f();return v===undefined?d:v;}catch(e){console.warn('[Intelligence]',e);return d;}};
  const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
  const active=()=>document.querySelector('.view-section.active')?.id.replace('view-','')||'';
  const pressed=list=>list.find(([id])=>$(id)?.getAttribute('aria-pressed')==='true')?.[1];

  /* Vista, subvista y selección vigentes. */
  function where(){
    const vista=active(),ctx={vista,sub:'',foco:null,periodo,negocio:negocioActivo.nombre};
    if(vista==='dashboard'){ctx.sub=document.querySelector('[data-financial-tab][aria-pressed=true]')?.dataset.financialTab||'resultado';if(segPath.length)ctx.foco={tipo:'clasificacion',ruta:segPath.slice(),nombre:segPath.at(-1)};}
    if(vista==='inventario'){ctx.sub=document.querySelector('#view-inventario .jn-segment [aria-pressed=true]')?.dataset.mode==='group'?'jerarquia':'listado';ctx.filtro=$('inv-stock-status')?.value||'';
      if(invPath.length)ctx.foco={tipo:'clasificacion',ruta:invPath.slice(),nombre:invPath.at(-1)};}
    if(vista==='campanas'){const t=(document.querySelector('#mkt-tools .mk-chip[aria-pressed=true]')?.textContent||'').replace(/\s*\(.*$/,'').trim();ctx.filtro=t==='Todas'?'':t;}
    if(vista==='proveedores')ctx.filtro=PV.est==='ACT'?'':PV.est;
    if(vista==='territorio'){const t=tryv(()=>Territorio.seleccion(),{});ctx.filtro=(t.metric||'ingresos')+'|'+(t.delivery||'ALL');}
    if(vista==='catalogo'){ctx.sub=document.querySelector('#view-catalogo [aria-pressed=true]')?.textContent.trim().startsWith('Directorio')?'directorio':'nuevo';
      const c=$('prod-clas-0');if(ctx.sub==='nuevo'&&c?.value)ctx.filtro=c.options[c.selectedIndex].text.trim();}
    if(vista==='finanzas')ctx.sub=$('egre-tipo-registro')?.value==='INVENTARIO'?'compra':'gasto';
    if(vista==='gastos'&&egresosSeleccion.key&&egresosSeleccion.key!=='ALL')ctx.foco={tipo:'egreso',nombre:TIPOS_EGRESOS_VISUALES.find(t=>t.key===egresosSeleccion.key)?.label||egresosSeleccion.key};
    if(vista==='activos'&&AP.gAct!=='TODOS')ctx.foco={tipo:'grupo-activo',nombre:AP.gAct};
    if(vista==='pasivos'&&AP.gPas!=='GRUPOS'&&AP.gPas!=='TODOS')ctx.foco={tipo:'grupo-pasivo',nombre:AP.gPas};
    if(vista==='agenda')ctx.sub=pressed([['tab-agenda-kanban','tablero'],['tab-agenda-timeline','cronologia'],['tab-agenda-calendario','calendario']])||'tablero';
    if(vista==='metas'){ctx.sub=metaVista;if(metaVista==='dia')ctx.filtro=$('meta-fecha')?.value||'';}
    if(vista==='ventas'){const id=$('vent-producto')?.value,c=$('vent-cliente')?.value,cli=state.clientes.find(x=>x.id===c);
      if(id&&prodPorId(id))ctx.foco={tipo:'producto',id,nombre:prodPorId(id).nombre};
      if(cli)ctx.cliente={id:cli.id,nombre:cli.nombre};}
    if(vista==='operaciones'){ctx.sub=(document.querySelector('#view-operaciones .ops-tabs [aria-pressed=true]')?.getAttribute('onclick')||'').match(/setTab\('(\w+)'/)?.[1]||'resumen';ctx.filtro=$('ops-date')?.value||'';}
    return ctx;
  }

  const inScope=(p,ruta)=>!ruta||Comercial.prefix(Comercial.full(p||{}),ruta);
  /* Ventas de un tramo, línea a línea, acotadas a la clasificación seleccionada. */
  function lines(from,to,ruta){
    const out=[];
    for(const v of state.ventas){const f=String(v.fecha).slice(0,10);if(f<from||f>to)continue;
      for(const d of v.detalle||[]){const p=prodDe(d.productoId);if(!inScope(p,ruta))continue;
        out.push({fecha:f,venta:v.id,cliente:v.clienteId||'',id:d.productoId,nombre:p.nombre||d.nombre||d.productoId,cat:Comercial.full(p)[0]||'Sin categoría',
          unidades:C.num(d.cantidad),ingreso:C.num(d.cantidad)*C.num(d.precio),costo:C.num(d.costo_fifo)});}}
    return out;
  }
  /* Comparación mensual híbrida de la app (día comparable −28 o calendario). */
  function periodRange(){
    const today=hoyISO(),month=periodo==='ALL'?today.slice(0,7):periodo;
    const cmp=dashboardComparison(month,today);
    return cmp?{month,today,cmp,from:cmp.start,to:cmp.currentEnd,priorFrom:cmp.priorStart,priorTo:cmp.priorEnd,partial:month===today.slice(0,7)}:null;
  }

  function months(today,n){
    const [y,m]=today.slice(0,7).split('-').map(Number);
    const first=[...state.ventas,...egresosResultadoEstadisticos()].map(x=>String(x.fecha||'').slice(0,7)).filter(Boolean).sort()[0];
    const out=[];
    for(let i=n;i>=1;i--){const d=new Date(Date.UTC(y,m-1-i,1)).toISOString().slice(0,7);if(!first||d<first)continue;
      const r=dashboardIntervalResult(d+'-01',finMesBalance(d));if(r)out.push({month:d,...r});}
    return out;
  }

  /* Foto del negocio. Se arma una vez por combinación de datos, período y clasificación. */
  function snapshot(ctx){
    const R=periodRange();if(!R)return null;
    const ruta=ctx.foco?.tipo==='clasificacion'?ctx.foco.ruta:null,before=segPath;
    segPath=ruta||[];
    try{
      const s={...R,ctx,ruta,scope:ruta?ruta.join(' › '):'',
        now:dashboardIntervalResult(R.from,R.to),prior:dashboardIntervalResult(R.priorFrom,R.priorTo),
        lines:lines(R.from,R.to,ruta),priorLines:lines(R.priorFrom,R.priorTo,ruta),
        allLines:lines('0000-01-01',R.today,ruta)};
      s.meses=tryv(()=>months(R.today,13),[]);
      segPath=[];
      s.negocio=ruta?dashboardIntervalResult(R.from,R.to):s.now;
      s.balance=tryv(()=>balanceTotales(corteBalance()),null);
      s.balancePrior=tryv(()=>balanceTotales(R.cmp.stockDate),null);
      s.products=state.catalogo.filter(p=>inScope(p,ruta));
      s.stock=new Map(s.products.map(p=>[p.id,stockDisponible(p.id,R.today)]));
      s.compra=tryv(()=>CompraIntel.calculate(state,R.today).results.filter(r=>s.stock.has(r.id)),[]);
      s.gastos=egresosResultadoEstadisticos().filter(esEgresoResultado);
      /* Dinero pagado, agrupado igual que la pantalla de Egresos. */
      s.pagos=egresosDistribucionEstadisticos().filter(e=>!esStock(e)).map(e=>({fecha:e.fecha,monto:e.monto,categoria:categoriaEjecutiva(e)}));s.lotes=state.compras;
      s.ventasHist=state.ventas;
      s.territorio=ctx.vista==='territorio'?tryv(()=>Territorio.analisis(),null):null;
      s.porCobrar=tryv(()=>Caja.porCobrar(corteBalance()),[]);
      s.principal=businessTemplate!=='liquor';
      s.manos=tryv(()=>!window.Manos?[]:Manos.personas().map(p=>({persona:p,unidades:C.sum(state.catalogo,x=>Math.max(0,Manos.tiene(p,x.id))),
        dinero:C.sum(s.porCobrar.filter(v=>String(v.mensajero||'').toLowerCase()===p.toLowerCase()),v=>v.total)})),[]);
      s.obligaciones=tryv(()=>ObligacionesMes.rows(R.today.slice(0,7)),[]);
      s.campanas=tryv(()=>{const range=ctx.vista==='campanas'?window.OkenMeta?.rango()||null:{from:R.from,to:R.to};
        const gastos=gastosMarketing(range);
        return campanasMarketing().filter(c=>ctx.vista!=='campanas'||!ctx.filtro||c.estado===ctx.filtro).map(c=>{const ads=new Set(anunciosMarketing(c.id).map(a=>a.id));const msj=window.MktMensajes?.cuenta(gastos.filter(e=>e.campanaId===c.id||ads.has(e.anuncioId)));return {...c,m:calcularMetricasCampana(c.id,range),msj};});
      },[]);
      s.adquisicion=ctx.vista==='campanas'?tryv(()=>window.OkenAcq?.insight(window.OkenMeta?.rango()||null),null):null;
      s.pasivos=tryv(()=>(state.balance.pasivos||[]).filter(d=>d.fecha<=R.today).map(d=>({id:d.id,nombre:d.nombre,grupo:grupoPasivo(d.tipo),saldo:saldoDeuda(d,R.today),vencido:importeVencePasivo(d,R.today,R.today,false),vence30:importeVencePasivo(d,R.today,shift(R.today,30))})),[]);
      s.activos=tryv(()=>(state.balance.activos||[]).filter(a=>a.fecha<=R.today).map(a=>({id:a.id,nombre:a.nombre,grupo:grupoActivo(a.tipo),costo:C.num(a.costo),valor:valorActivo(a,R.today),dep:depAcumulada(a,R.today),depMes:depAcumulada(a,R.today)-depAcumulada(a,shift(R.today.slice(0,7)+'-01',-1))})),[]);
      s.cuentas=tryv(()=>cuentasBal().map(c=>({id:c.id,nombre:c.nombre,saldo:saldoCuenta(c,R.today)})),[]);
      s.entregas=state.ventas.filter(v=>v.fecha_entrega).map(v=>({id:v.id,fecha:String(v.fecha_entrega).slice(0,10),estado:agendaEstado(v),total:C.num(v.total),envio:C.num(v.costoEnvio),entregada:String(v.entregadaEn||v.fecha_entregada||'').slice(0,10),cliente:v.cliente}));
      s.meta=(state.metasGlobales||{})[R.month]||null;
      s.operaciones=businessModuleVisible('operaciones')?state.operaciones||null:null;
      s.contactos=state.agendaContactos||[];
      /* Cifras del grupo elegido, con el mismo corte y las mismas funciones que la pantalla. */
      if(ctx.foco?.tipo==='grupo-activo')s.grupoActivo=tryv(()=>{const corte=corteBalance(),T=balanceTotales(corte),
        g=datosDirectorioActivos(T,(state.balance.activos||[]).filter(a=>a.fecha<=corte),cuentasBal().filter(c=>c.fecha<=corte),
          annualInventory([corte.slice(0,7)],corte).filter(x=>x.q!==0||x.a!==0||x.bad)).find(x=>x.nombre===ctx.foco.nombre);
        if(!g)return null;const n=g.nombre;
        const items=n==='Efectivo y cuentas'?g.items.map(c=>[c.nombre,saldoCuenta(c,corte)]):n==='Por cobrar'?g.items.map(v=>[v.cliente||'Cliente',C.num(v.total)]):n==='Inventario'?[]:g.items.map(a=>[a.nombre,valorActivo(a,corte)]);
        return {corte,registros:g.items.length,valor:g.valor,costo:g.costo,dep:g.dep,items:items.sort((a,b)=>b[1]-a[1]).slice(0,4)};},null);
      if(ctx.foco?.tipo==='grupo-pasivo')s.grupoPasivo=tryv(()=>{const corte=corteBalance(),l=(state.balance.pasivos||[]).filter(d=>d.fecha<=corte&&grupoPasivo(d.tipo)===ctx.foco.nombre);
        return {corte,saldo:cifrasObligaciones(l,corte).saldo,deudas:l.filter(d=>saldoDeuda(d,corte)>0).map(d=>[d.nombre,saldoDeuda(d,corte)]).sort((a,b)=>b[1]-a[1]),
          vencido:C.sum(l,d=>importeVencePasivo(d,corte,corte,false)),vence30:C.sum(l,d=>importeVencePasivo(d,corte,shift(corte,30)))};},null);
      s.metasDia=state.metasDiarias||{};
      s.proveedores=state.proveedores;s.clientes=state.clientes;
      s.ops=s.operaciones?tryv(()=>{const a=LiquorOps.analisis(),dia=ctx.vista==='operaciones'&&ctx.filtro||R.today;
        return a&&{dia,checks:a.checks,recepciones:a.recepciones,tareas:a.tareas(dia),historia:Array.from({length:28},(_,i)=>a.tareas(shift(R.today,-i-1)))};},null):null;
      s.modulo=m=>businessModuleVisible(m);
      return s;
    }finally{segPath=before;}
  }

  window.OkenContexto=Object.freeze({where,snapshot,active});
})();
