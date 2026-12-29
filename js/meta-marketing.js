
/* öken · Marketing Meta: publicidad en servidor; ventas y pagos siguen en Oken. */
window.OkenMeta=(()=>{
  'use strict';
  let cfg=null,snapshot=null,stamp='',busy=null,err='',mktPeriod='ALL',poll=null,histId='',histPeriod='',histLimit=60,monedaVista='DOP';
  const viewKey=()=> 'oken_meta_vista:'+LS_KEY;
  try{const saved=JSON.parse(sessionStorage.getItem(viewKey())||'null');if(saved&&/^(ALL|\d{4}-\d{2})$/.test(saved.periodo))mktPeriod=saved.periodo;if(saved?.moneda==='USD')monedaVista='USD';}catch(e){}
  function saveView(){try{sessionStorage.setItem(viewKey(),JSON.stringify({periodo:mktPeriod,moneda:monedaVista}));}catch(e){}}
  const automatico=()=>businessTemplate!=='liquor'&&!modoDemo;
  const eligible=()=>automatico()&&!!window.NubeSesion&&!!window.Nube;
  const db=()=>Nube.cliente();
  const norm=s=>String(s||'').normalize('NFKC').trim().toLowerCase();
  const money=n=>Math.round((Number(n)||0)*100)/100;
  const ids=(list,key)=>new Map(list.filter(x=>x[key]).map(x=>[String(x[key]),x]));
  const metaState=(s,old)=>s==='ACTIVE'?'Activa':['ARCHIVED','DELETED'].includes(s)?'Finalizada':s?'Pausada':old||'Finalizada';
  const metaLinked=x=>!!x?.metaId&&(!cfg||String(x.metaAccount)===String(cfg.account_id));
  const campanas=()=>!automatico()?(state.campanas||[]):(!snapshot||!cfg?[]:(state.campanas||[]).filter(c=>metaLinked(c)&&snapshot.campaigns.some(x=>String(x.meta_id)===String(c.metaId))));
  const anuncios=(id)=>!automatico()?(state.anuncios||[]).filter(a=>id==null||a.campanaId===id):(!snapshot||!cfg?[]:(state.anuncios||[]).filter(a=>(id==null||a.campanaId===id)&&metaLinked(a)&&snapshot.ads.some(x=>String(x.meta_id)===String(a.metaId))&&campanas().some(c=>c.id===a.campanaId)));
  const same=(x,r)=>String(x.metaId)===String(r.meta_id)&&String(x.metaAccount)===String(cfg?.account_id);
  const rango=()=>mktPeriod==='ALL'?null:{from:mktPeriod+'-01',to:[finMesBalance(mktPeriod),hoyISO()].sort()[0]};
  const inRange=(x,r)=>!r||(String(x.fecha||'').slice(0,10)>=r.from&&String(x.fecha||'').slice(0,10)<=r.to);
  let brutoCache=null,valorCache=null;
  function datosBrutos(r=null){
    if(!automatico())return (state.egresos||[]).filter(x=>inRange(x,r));
    if(!snapshot||!cfg)return [];
    if(brutoCache?.snapshot===snapshot&&brutoCache.account===cfg.account_id&&brutoCache.camps===state.campanas&&brutoCache.ads===state.anuncios)return r?brutoCache.rows.filter(x=>inRange(x,r)):brutoCache.rows;
    const camps=ids(campanas(),'metaId'),ads=ids(anuncios(),'metaId'),covered=snapshot.covered;
    // Marketing solo consulta Meta; los movimientos de caja permanecen intactos.
    const meta=[];
    for(const x of snapshot.daily){
      const c=camps.get(String(x.campaign_id)),a=ads.get(String(x.ad_id));if(!c||!a||!covered.has(x.day))continue;
      const spend=Number(x.spend),rate=Number(x.rate),messages=Number(x.messages);
      if(!Number.isFinite(spend)||spend<0||!Number.isFinite(rate)||rate<=0||!Number.isSafeInteger(messages)||messages<0)continue;
      meta.push({id:'META-EGR-'+x.ad_id+'-'+x.day,metaSincronizado:true,metaCuenta:String(cfg.account_id),metaCampana:String(x.campaign_id),fecha:x.day,concepto:'Meta · '+a.nombre,categoria_gasto:'Marketing',campanaId:c.id,anuncioId:a.id,clasificacionComercial:c.clasificacionComercial,moneda:x.currency,monto_original:spend,monto:money(spend*rate),...(x.currency==='USD'?{monto_usd:spend,tasa_usd:rate}:{}),mensajes:messages,metodoPago:'Devengado'});
    }
    brutoCache={snapshot,account:cfg.account_id,camps:state.campanas,ads:state.anuncios,rows:meta};
    return r?meta.filter(x=>inRange(x,r)):meta;
  }
  function datos(r=null){
    if(!automatico())return datosBrutos(r);
    const base=datosBrutos(null);if(!base.length||!window.OkenLiquidaciones)return r?base.filter(x=>inRange(x,r)):base;
    const pagos=(state.egresos||[]).filter(e=>e.metaLiquidacion),key=JSON.stringify(pagos.map(e=>[e.id,e.monto,e.anulado,e.metaLiquidacion]));
    if(valorCache?.base!==base||valorCache.key!==key)valorCache={base,key,rows:window.OkenLiquidaciones.valorar(base,pagos)};
    return r?valorCache.rows.filter(x=>inRange(x,r)):valorCache.rows;
  }
  const gastos=(r=rango())=>datos(r);
  // Directorio operativo completo; el filtro de consumo se aplica solo al análisis.
  const anunciosAnaliticos=(id,r=rango())=>{const list=anuncios(id);if(!automatico())return list;const ids=new Set([...gastos(r).filter(e=>e.monto_original>0),...ventas(r)].map(x=>x.anuncioId));return list.filter(a=>ids.has(a.id));};
  const campanasAnaliticas=(r=rango())=>!automatico()?campanas():campanas().filter(c=>gastos(r).some(e=>e.campanaId===c.id&&e.monto_original>0));
  const usaUSD=()=>automatico()&&cfg?.currency==='USD'&&monedaVista==='USD';
  const formato=(dop,usd)=>usaUSD()?'US$ '+formatMoney(usd||0):rd(dop);
  const switchMoneda=()=>automatico()&&cfg?.currency==='USD'?'<div class="meta-currency" role="group" aria-label="Moneda de la inversión"><button type="button" class="mk-chip" aria-pressed="'+(!usaUSD())+'" onclick="OkenMeta.moneda(\'DOP\')">RD$</button><button type="button" class="mk-chip" aria-pressed="'+usaUSD()+'" onclick="OkenMeta.moneda(\'USD\')">US$</button></div>':'';
  function moneda(m){if(!['DOP','USD'].includes(m)||m==='USD'&&cfg?.currency!=='USD')return;monedaVista=m;saveView();redraw();}
  // Proyección exclusivamente estadística: sustituye la parte de un pago ya
  // representada por consumos diarios. El registro de caja nunca se modifica.
  function liquidacionRepresentada(e){const p=e.metaLiquidacion;return automatico()&&!!snapshot&&!!cfg&&String(p?.cuentaMeta)===String(cfg.account_id)&&!!window.OkenLiquidaciones?.integridad(e)&&p.dias.every(d=>snapshot.covered.has(d.fecha));}
  function egresosEstadisticos(entries=state.egresos||[]){
    if(!automatico()||!snapshot||!cfg)return entries;
    const rows=datos(null).filter(e=>e.monto_original>0),paid=new Map(),key=(c,d,m)=>JSON.stringify([String(c),d,m]);
    for(const row of rows){const k=key(row.metaCampana,row.fecha,row.moneda);paid.set(k,(paid.get(k)||0)+Math.round((row.metaDopLiquidado||0)*100))}
    const applied=new Map(),groups=new Map();
    for(const e of state.egresos||[]){
      const p=e.metaLiquidacion;
      if(e.anulado||String(p?.cuentaMeta)!==String(cfg.account_id)||!window.OkenLiquidaciones?.integridad(e))continue;
      for(const d of p.dias){const k=key(p.campanaMeta,d.fecha,p.moneda);if(!groups.has(k))groups.set(k,[]);groups.get(k).push({id:e.id,cents:d.dopCentavos})}
    }
    for(const [k,parts] of groups){
      const total=parts.reduce((a,x)=>a+x.cents,0),n=Math.min(total,paid.get(k)||0);
      if(!n)continue;
      const amounts=window.OkenLiquidaciones.repartir(n,parts.map(x=>x.cents));
      parts.forEach((x,i)=>applied.set(x.id,(applied.get(x.id)||0)+amounts[i]));
    }
    const retained=entries.flatMap(e=>{const n=applied.get(e.id)||0;if(!n)return [e];const remaining=Math.max(0,Math.round(Number(e.monto)*100)-n);return remaining?[{...e,monto:remaining/100}]:[]});
    return retained.concat(rows);
  }
  function ventas(r=rango()){const vs=ventasContables().filter(v=>inRange(v,r));if(!automatico())return vs;if(!snapshot||!cfg)return [];const cs=new Set(campanas().map(c=>c.id)),as=new Set(anuncios().map(a=>a.id));return vs.map(v=>window.OkenAcq?.atribuirVista(v)||v).filter(v=>cs.has(v.campanaId)||as.has(v.anuncioId))}
  function refs(id,kind){
    const arrays=[state.ventas,state.ventasAnuladas,state.egresos,state.egresosAnulados].filter(Array.isArray);
    return arrays.some(arr=>arr.some(x=>kind==='campana'?x.campanaId===id:x.anuncioId===id));
  }
  function mergeDirectory(snap){
    if(storageBlocked||!cfg||!eligible())return false;
    const beforeC=state.campanas,beforeA=state.anuncios,camps=beforeC.map(c=>({...c})),ads=beforeA.map(a=>({...a}));
    const remCount=new Map();for(const c of snap.campaigns)remCount.set(norm(c.name),(remCount.get(norm(c.name))||0)+1);
    const msgC=new Set(snap.daily.filter(x=>Number(x.messages)>0).map(x=>String(x.campaign_id)));
    for(const remote of snap.campaigns){
      let c=camps.find(x=>same(x,remote));
      if(!c){
        const candidates=camps.filter(x=>!x.metaId&&norm(x.nombre)===norm(remote.name));
        if(candidates.length===1&&remCount.get(norm(remote.name))===1)c=candidates[0];
      }
      if(!c){c={id:'META-C-'+remote.meta_id,nombre:remote.name,objetivo:'',presupuesto:0,horas:0,notas:'',clasificacionComercial:Comercial.object([]),metaOnly:true,tipo:'mensajes'};camps.push(c)}
      Object.assign(c,{metaId:String(remote.meta_id),metaAccount:String(cfg.account_id),metaObjective:remote.objective||c.metaObjective||'',metaLegacyManual:false,nombre:remote.name===remote.meta_id&&c.nombre?c.nombre:remote.name,estado:metaState(remote.status,c.estado)});
      if(!c.tipo||msgC.has(String(remote.meta_id)))c.tipo='mensajes';
    }
    const cMap=ids(camps.filter(metaLinked),'metaId'),counts=new Map();
    for(const a of snap.ads){const k=a.campaign_id+'|'+norm(a.name);counts.set(k,(counts.get(k)||0)+1)}
    for(const remote of snap.ads){
      const c=cMap.get(String(remote.campaign_id));if(!c)continue;
      let a=ads.find(x=>same(x,remote));
      if(!a){const candidates=ads.filter(x=>!x.metaId&&x.campanaId===c.id&&norm(x.nombre)===norm(remote.name));if(candidates.length===1&&counts.get(remote.campaign_id+'|'+norm(remote.name))===1)a=candidates[0]}
      if(!a){a={id:'META-A-'+remote.meta_id,campanaId:c.id,nombre:remote.name,metaOnly:true};ads.push(a)}
      Object.assign(a,{campanaId:c.id,metaId:String(remote.meta_id),metaAccount:String(cfg.account_id),metaLegacyManual:false,metaAdsetId:remote.adset_id||null,metaAdsetName:remote.adset_name||null,nombre:remote.name===remote.meta_id&&a.nombre?a.nombre:remote.name,estado:metaState(remote.status,a.estado)});
    }
    if(JSON.stringify(beforeC)===JSON.stringify(camps)&&JSON.stringify(beforeA)===JSON.stringify(ads))return true;
    state.campanas=camps;state.anuncios=ads;
    if(!persistir()){state.campanas=beforeC;state.anuncios=beforeA;return false}
    return true;
  }
  async function list(table,cols,order){
    const all=[];for(let i=0;i<500;i++){
      let q=db().from(table).select(cols).eq('workspace',LS_KEY);
      for(const key of order)q=q.order(key,{ascending:true});
      const r=await q.range(i*1000,i*1000+999);if(r.error)throw Error('No se pudo consultar el histórico de Meta.');
      all.push(...(r.data||[]));if((r.data||[]).length<1000)return all;
    }
    throw Error('El histórico supera el límite de lectura. No se cargó un resultado parcial.');
  }
  const columns='account_id,account_name,currency,timezone,start_date,next_date,enabled,last_sync,last_attempt,last_error,lease_until,updated_at';
  async function getConfig(){const r=await db().from('oken_meta_config').select(columns).eq('workspace',LS_KEY).maybeSingle();if(r.error)throw Error('No se pudo consultar el estado de Meta.');return r.data}
  const working=()=>!!cfg?.lease_until&&new Date(cfg.lease_until)>new Date();
  function liquidacionContexto(){return snapshot&&cfg&&automatico()?{account:String(cfg.account_id),currency:cfg.currency,covered:new Set(snapshot.covered),ready:eligible()&&!storageBlocked&&!err&&!cfg.last_error&&!working()&&!!cfg.last_sync&&stamp===cfg.updated_at}:null}
  function status(){
    if(!eligible())return 'Disponible en tu negocio personal con sesión iniciada.';
    if(err)return err+(snapshot?' · Se conserva la última lectura.':' · Sin datos sincronizados disponibles.');
    if(!cfg)return 'Meta sin conectar';
    if(working())return 'Sincronizando…';
    if(cfg.last_error)return cfg.last_error;
    if(!cfg.enabled)return 'Sincronización pausada';
    if(!cfg.last_sync)return 'Pendiente de primera sincronización';
    if(!snapshot)return 'Cargando histórico de Meta…';
    const last=new Date(cfg.last_sync).toLocaleString('es-DO',{dateStyle:'short',timeStyle:'short'});
    return (Date.now()-new Date(cfg.last_sync)>=108e5?'Meta sin actualizar desde ':'Meta · ')+last+(cfg.next_date<=hoyISO()?' · Histórico en proceso':'');
  }
  /* Estado resumido para «Conexiones»: distingue error, pausa y datos sin actualizar. */
  function conexion(){
    if(!eligible())return {nivel:'off',texto:'Disponible en tu negocio personal con sesión iniciada.'};
    if(err||cfg?.last_error)return {nivel:'error',texto:err||cfg.last_error};
    if(!cfg)return {nivel:'off',texto:'Sin conectar.'};
    if(!cfg.enabled)return {nivel:'warn',texto:'En pausa. El histórico se conserva.'};
    if(!cfg.last_sync)return {nivel:'warn',texto:'Esperando la primera sincronización.'};
    const horas=Math.floor((Date.now()-new Date(cfg.last_sync))/36e5),cuando=new Date(cfg.last_sync).toLocaleString('es-DO',{dateStyle:'short',timeStyle:'short'});
    if(horas>=3)return {nivel:'warn',texto:'Sin actualizar desde '+cuando+'. Pulsa «Actualizar» en Marketing.'};
    return {nivel:'ok',texto:'Al día · '+cuando+(cfg.next_date<=hoyISO()?' · completando histórico':'')};
  }
  function paintStatus(){
    document.querySelectorAll('[data-meta-status]').forEach(x=>x.textContent=status());
    document.querySelectorAll('[data-meta-sync]').forEach(b=>{b.hidden=!cfg?.enabled;b.disabled=working()});
    document.querySelectorAll('[data-meta-link]').forEach(b=>b.hidden=!snapshot||!cfg);
  }
  function timer(delay=65000){clearTimeout(poll);if(eligible())poll=setTimeout(()=>{if(!document.hidden)refresh();else timer()},delay)}
  function redraw(actualizaFinanzas=false){
    const camp=$id('vent-campana-select')?.value,ad=$id('vent-anuncio-select')?.value;
    try{renderCampanas();renderCampanasSelects();if(camp&&[...($id('vent-campana-select')?.options||[])].some(o=>o.value===camp)){$id('vent-campana-select').value=camp;actualizarAnunciosVenta();if(ad&&[...$id('vent-anuncio-select').options].some(o=>o.value===ad))$id('vent-anuncio-select').value=ad}
      if($id('modal-reporte-campana')?.classList.contains('opacity-100')&&reportId&&campanas().some(c=>c.id===reportId))abrirModalReporteCampana(reportId);
      if($id('modal-anuncios')?.classList.contains('opacity-100')&&$id('anuncio-campana-id')?.value)renderAnunciosCampana($id('anuncio-campana-id').value);
      if($id('meta-mobile-content'))pintarMovil();window.OkenIntel?.invalidar();
    }catch(e){console.warn('Oken Meta: refresco visual pendiente',e)}
    if(actualizaFinanzas){
      for(const f of [()=>updateMonthFilterOptions(),()=>{if($id('view-dashboard')?.classList.contains('active')){renderDashboard();renderCharts()}},()=>{if($id('view-gastos')?.classList.contains('active'))renderEgresos()},()=>window.Resumen?.render?.()])try{f()}catch(e){console.warn('Meta: vista pendiente',e)}
      // La copia móvil no es el DOM de escritorio: actualizar tras instalar el nuevo snapshot.
      window.dispatchEvent(new Event('oken-finanzas-actualizadas'));
    }
    paintStatus();
  }
  async function refresh(force=false){
    if(!eligible())return;
    if(busy)return busy;
    busy=(async()=>{
      try{
        const c=await getConfig();cfg=c;err='';paintStatus();
        if(!c){snapshot=null;stamp='';redraw(true);return}
        if(working()){timer(7000);return}
        if(force||!snapshot||stamp!==c.updated_at){
          const [campaigns,ads,daily,days]=await Promise.all([
            list('oken_meta_campaigns','meta_id,name,status,objective',['meta_id']),
            list('oken_meta_ads','meta_id,campaign_id,name,status,adset_id,adset_name',['meta_id']),
            list('oken_meta_daily','ad_id,campaign_id,day,spend,messages,rate,currency',['day','ad_id']),
            list('oken_meta_days','day',['day'])]);
          const end=await getConfig();
          if(end?.updated_at!==c.updated_at||end?.lease_until!==c.lease_until){cfg=end;timer(7000);return}
          const next={campaigns,ads,daily,covered:new Set(days.map(d=>d.day))};
          if(!mergeDirectory(next))return;
          snapshot=next;stamp=c.updated_at;redraw(true);
        }else{
          const prevC=state.campanas,prevA=state.anuncios;
          if(mergeDirectory(snapshot)&&(state.campanas!==prevC||state.anuncios!==prevA))redraw(true);
        }
      }catch(e){err=e.message||'Meta no disponible; se conserva la última lectura.'}
      finally{busy=null;paintStatus();if(!working())timer()}
    })();return busy;
  }
  /* Única salida hacia las funciones de Marketing: con límite de espera y errores entendibles. */
  async function pedir(funcion,action,body={}){
    const {data}=await db().auth.getSession();const token=data?.session?.access_token;if(!token)throw Error('Inicia sesión en Oken.');
    const corte=new AbortController(),espera=setTimeout(()=>corte.abort(),60000);
    try{
      const r=await fetch(OKEN_NUBE.url+'/functions/v1/'+funcion,{method:'POST',headers:{'Content-Type':'application/json',apikey:OKEN_NUBE.clave,Authorization:'Bearer '+token},body:JSON.stringify({action,workspace:LS_KEY,...body}),cache:'no-store',signal:corte.signal});
      const result=await r.json().catch(()=>({}));if(!r.ok||!result.ok)throw Error(result.error||'El servicio no respondió bien. Inténtalo en unos minutos.');
      return result;
    }catch(e){
      if(corte.signal.aborted)throw Error('La respuesta tardó demasiado. Revisa el estado antes de repetir.');
      if(e instanceof TypeError)throw Error(navigator.onLine===false?'No hay conexión a internet.':'No se pudo contactar el servidor. Inténtalo de nuevo.');
      throw e;
    }finally{clearTimeout(espera)}
  }
  const action=(accion,body)=>pedir('oken-meta-marketing',accion,body);
  function fechaTxt(s){return s?String(s).split('-').reverse().join('/'):'—'}
  function inputDateMin(){const d=new Date();d.setMonth(d.getMonth()-36);return fechaLocal(d)}
  function ajustes(){
    if(!eligible())return abrirModal('Meta Marketing','<p>La conexión está disponible en un negocio personal, no en la demostración.</p>','max-w-md');
    const c=cfg,fecha=c?.start_date||hoyISO();const opt=c?'':'required';
    abrirModal('Meta Marketing',`<div class="meta-settings"><div class="meta-status-line"><p data-meta-status>${esc(status())}</p></div>
      <form id="meta-config-form" class="space-y-3"><label class="meta-field">Cuenta publicitaria de Meta<input id="meta-account" class="input-premium" type="text" inputmode="numeric" autocomplete="off" maxlength="36" placeholder="ID de la cuenta" value="${esc(c?.account_id||'')}" ${c?'readonly':''} required></label>
      <label class="meta-field">Sincronizar desde<input id="meta-start" class="input-premium" type="date" min="${esc(inputDateMin())}" max="${hoyISO()}" value="${esc(fecha)}" required></label>
      <label class="meta-field">${c?'Renovar token (opcional)':'Token de acceso de Meta'}<input id="meta-token" class="input-premium" type="password" autocomplete="new-password" spellcheck="false" placeholder="${c?'Dejar vacío para conservarlo':'Token con permiso ads_read'}" maxlength="5000" ${opt}></label>
      <p class="meta-note">Solo lectura · sincronización cada hora. Se puede elegir una fecha de hasta 36 meses atrás. Los costos y mensajes se consultan en Meta; los pagos y ventas se conservan en Oken. El histórico previo no se elimina.</p>
      <p id="meta-form-error" class="meta-error" role="alert" hidden></p>
      <div class="meta-actions"><button type="submit" class="rs-primary">${c?'Guardar y sincronizar':'Conectar y sincronizar'}</button>${c?.enabled?'<button type="button" class="secondary-action" id="meta-pause">Pausar</button>':''}</div></form>
      ${c?'<button class="secondary-action" type="button" data-meta-sync onclick="OkenMeta.sync()">Actualizar ahora</button>':''}
      <p class="meta-note">Usa un token de usuario del sistema con acceso a esa cuenta publicitaria y permiso ads_read, sin ads_management. No se guarda en el navegador.</p>
      <button type="button" class="acq-link" onclick="OkenGuia.abrir('meta')">Ver los pasos para conectar</button>
      </div>`,'max-w-md');
    const form=$id('meta-config-form');if(!form)return;
    form.onsubmit=async e=>{e.preventDefault();const btn=form.querySelector('button[type=submit]'),error=$id('meta-form-error'),token=$id('meta-token');btn.disabled=true;error.hidden=true;try{
      await action('configure',{account:$id('meta-account').value.trim(),start_date:$id('meta-start').value,token:token.value});token.value='';showToast('Meta: sincronización solicitada.');await refresh(true);timer(5000);ajustes()
    }catch(e){error.textContent=e.message;error.hidden=false}finally{btn.disabled=false;token.value=''}};
    const pause=$id('meta-pause');if(pause)pause.onclick=async()=>{pause.disabled=true;try{await action('pause');await refresh(true);ajustes();showToast('Sincronización pausada. El histórico se conserva.')}catch(e){showToast(e.message,'error');pause.disabled=false}};
    paintStatus();
  }
  async function sync(){if(!cfg?.enabled||working())return;try{await action('sync');showToast('Sincronización solicitada.');timer(3500);await refresh()}catch(e){showToast(e.message,'error')}}
  function months(){return [...new Set([...datos(null).map(e=>String(e.fecha||'').slice(0,7)),...ventas(null).map(e=>String(e.fecha||'').slice(0,7)),...(automatico()&&snapshot?Array.from(snapshot.covered,d=>d.slice(0,7)):[])].filter(s=>/^\d{4}-\d{2}$/.test(s)))].sort().reverse()}
  function controls(){return `<div class="meta-controls"><span data-meta-status role="status">${esc(status())}</span><label class="meta-period">Período<select class="input-premium" onchange="OkenMeta.periodo(this.value)"><option value="ALL">Histórico</option>${months().map(m=>`<option value="${m}" ${m===mktPeriod?'selected':''}>${esc(mesLabel(m))}</option>`).join('')}</select></label>${switchMoneda()}<button type="button" class="secondary-action" data-meta-sync onclick="OkenMeta.sync()" ${!cfg?.enabled?'hidden':''}><i data-lucide="refresh-cw" aria-hidden="true"></i> Actualizar</button><button type="button" class="secondary-action" onclick="OkenAcq.abrir()"><i data-lucide="chart-no-axes-combined" aria-hidden="true"></i> Inteligencia de adquisición</button><button type="button" class="secondary-action" onclick="OkenMeta.ajustes()"><i data-lucide="plug" aria-hidden="true"></i> Conexión</button><button type="button" class="secondary-action" onclick="OkenGuia.abrir()"><i data-lucide="book-open" aria-hidden="true"></i> Documentación</button></div>`}
  function pintarControles(){const slot=$id('meta-marketing-controls');if(!slot)return;slot.hidden=!automatico();if(!automatico())return;slot.innerHTML=controls();window.lucide?.createIcons();paintStatus()}
  function periodo(p){if(p!=='ALL'&&!months().includes(p))return;mktPeriod=p;saveView();histLimit=60;redraw()}
  function historialLimite(id){if(histId!==id||histPeriod!==mktPeriod){histId=id;histPeriod=mktPeriod;histLimit=60}return histLimit}
  function masHistorial(id){historialLimite(id);histLimit+=60;renderAnunciosCampana(id)}
  function editCamp(id){
    const c=state.campanas.find(c=>c.id===id);
    for(const key of ['campana-nombre','campana-estado']){const el=$id(key);if(el){el.disabled=metaLinked(c);el.title=metaLinked(c)?'Sincronizado desde Meta':''}}
    if(metaLinked(c))$id('campana-cierre')?.classList.add('hidden');
  }
  function protectList(){
    const create=$id('mkt-crear-campana');if(create){create.hidden=automatico();create.style.display=automatico()?'none':''}
    if(!automatico())return;
    for(const b of $id('campanas-grid')?.querySelectorAll('button')||[]){if(/eliminarRegistro|abrirModalFormCampana/.test(b.getAttribute('onclick')||'')||b.dataset.ciclo){b.hidden=true;b.style.display='none'}}
  }
  function protectAds(id){
    if(!automatico())return;
    const modal=$id('modal-anuncios');
    const box=modal?.querySelector('.overflow-y-auto');if(box&&window.OkenLiquidaciones){let p=$id('meta-liq-ad-actions');if(!p){p=document.createElement('div');p.id='meta-liq-ad-actions';p.className='meta-liq-action';const summary=$id('rf-sub-kpis');summary?summary.after(p):box.prepend(p)}p.innerHTML=window.OkenLiquidaciones.corto(id)+window.OkenLiquidaciones.boton(id);window.lucide?.createIcons()}
    for(const x of modal?.querySelectorAll('.mkt-acciones,.rf-sub-form,.mkt-ventana,form[onsubmit="handleCrearAnuncio(event)"],form[onsubmit="handleInyeccionMarketing(event)"],.mkt-gasto-sub,.mkt-editar-sub,button[onclick*="eliminarRegistro"]')||[]){x.hidden=true;x.style.display='none'}
    const filas=[...($id('anuncios-body')?.rows||[])];$id('anuncios-body')?.closest('table')?.classList.toggle('meta-sin-acciones',filas.length>0&&filas.every(f=>f.cells.length>1&&![...f.lastElementChild.querySelectorAll('button,a')].some(b=>!b.hidden)));
  }
  function vinculos(){
    if(!snapshot||!cfg)return;
    const cOptions=state.campanas.filter(c=>metaLinked(c)&&c.metaOnly),local=state.campanas.filter(c=>!c.metaId);
    const aOptions=state.anuncios.filter(a=>metaLinked(a)&&a.metaOnly),localA=state.anuncios.filter(a=>!a.metaId);
    const option=(xs)=>xs.map(x=>`<option value="${esc(x.id)}">${esc(x.nombre)}${x.campanaId?' · '+esc(state.campanas.find(c=>c.id===x.campanaId)?.nombre||''):''}</option>`).join('');
    abrirModal('Vincular históricos',`<div class="meta-settings"><p class="meta-note">Si una campaña o anuncio ya existía con otro nombre, vincúlalo con su registro de Meta. Se conserva el identificador de Oken y sus ventas y egresos históricos.</p>
      <form id="meta-link-c" class="space-y-2"><label class="meta-field">Campaña sincronizada<select class="input-premium" id="meta-c-src" required><option value="">Elegir</option>${option(cOptions)}</select></label><label class="meta-field">Campaña existente<select class="input-premium" id="meta-c-dst" required><option value="">Elegir</option>${option(local)}</select></label><button class="secondary-action" type="submit" ${(!cOptions.length||!local.length)?'disabled':''}>Vincular campaña</button></form>
      <form id="meta-link-a" class="space-y-2"><label class="meta-field">Anuncio sincronizado<select class="input-premium" id="meta-a-src" required><option value="">Elegir</option>${option(aOptions)}</select></label><label class="meta-field">Anuncio existente<select class="input-premium" id="meta-a-dst" required><option value="">Elegir</option>${option(localA)}</select></label><button class="secondary-action" type="submit" ${(!aOptions.length||!localA.length)?'disabled':''}>Vincular anuncio</button></form><button class="secondary-action" onclick="OkenMeta.ajustes()">Volver</button></div>`,'max-w-md');
    $id('meta-link-c').onsubmit=e=>{e.preventDefault();link('campana',$id('meta-c-src').value,$id('meta-c-dst').value)};
    $id('meta-link-a').onsubmit=e=>{e.preventDefault();link('anuncio',$id('meta-a-src').value,$id('meta-a-dst').value)};
  }
  function link(kind,source,dest){
    const camps=state.campanas,ads=state.anuncios,arr=kind==='campana'?camps:ads,src=arr.find(x=>x.id===source),dst=arr.find(x=>x.id===dest);
    if(!src||!dst||!metaLinked(src)||!src.metaOnly||dst.metaId)return showToast('Selecciona dos registros compatibles.','error');
    if(kind==='anuncio'&&src.campanaId!==dst.campanaId)return showToast('Los anuncios deben pertenecer a la misma campaña de Oken.','error');
    if(refs(src.id,kind))return showToast('Esta ficha sincronizada ya tiene movimientos vinculados. No se fusionará automáticamente.','error');
    if(!confirm('¿Vincular '+src.nombre+' con '+dst.nombre+' conservando el histórico de Oken?'))return;
    const {metaId,metaAccount,metaObjective}=src,merged={...dst,metaId,metaAccount,metaObjective,nombre:src.nombre,estado:src.estado,...(kind==='campana'?{tipo:dst.tipo||src.tipo}:{})};
    if(kind==='campana'){state.campanas=camps.filter(c=>c.id!==src.id).map(c=>c.id===dst.id?merged:c);state.anuncios=ads.map(a=>a.campanaId===src.id?{...a,campanaId:dst.id}:a)}
    else state.anuncios=ads.filter(a=>a.id!==src.id).map(a=>a.id===dst.id?merged:a);
    if(!persistir()){state.campanas=camps;state.anuncios=ads;return}
    if(snapshot)mergeDirectory(snapshot);redraw();showToast('Histórico vinculado.');vinculos();
  }
  function analisis(){
    const all=campanas().map(c=>({c,m:calcularMetricasCampana(c.id)}));
    const rows=automatico()?all.filter(({m})=>m.inversion>0||m.pedidos>0):all;
    const included=all.filter(({c})=>sumaEnMarketing(c));
    const g=included.reduce((a,{m})=>({inv:a.inv+m.inversion,usd:a.usd+m.inversionUSD,ing:a.ing+m.ingresos,cp:a.cp+m.costosProd,ped:a.ped+m.pedidos,net:a.net+m.gananciaNeta}),{inv:0,usd:0,ing:0,cp:0,ped:0,net:0});
    return {all,rows,included,g};
  }
  function pintarMovil(){
    const root=$id('meta-mobile-content');if(!root)return;
    const opened=new Set([...root.querySelectorAll('details[open][data-meta-campaign]')].map(x=>x.dataset.metaCampaign));
    const {included:all,rows:visible,g:t}=analisis();
    const rows=visible.slice().sort((a,b)=>b.m.inversion-a.m.inversion),tono=n=>n<0?'is-neg':n>0?'is-pos':'',roi=m=>m.inversion?`<b class="${tono(m.roi)}">${m.roi.toFixed(1)}%</b>`:'<b>—</b>';
    const M=window.MktMensajes,conv=(ids,m)=>M?.resumenConversion(gastos().filter(e=>ids.has(e.campanaId)),m),porMensaje=all.filter(({c})=>M?.porMensajes(c));
    const v=conv(new Set(porMensaje.map(x=>x.c.id)),{pedidos:t.ped,items:0});
    const fila=(a,b,c='')=>`<div class="mm-fila"><span>${a}</span><span><b>${b}</b>${c?`<small>${c}</small>`:''}</span></div>`;
    const flecha='<i data-lucide="chevron-right" aria-hidden="true"></i>';
    root.innerHTML=`<div class="mm-barra"><select class="mm-periodo" aria-label="Período" onchange="OkenMeta.periodo(this.value)"><option value="ALL">Histórico</option>${months().map(m=>`<option value="${m}" ${m===mktPeriod?'selected':''}>${esc(mesLabel(m))}</option>`).join('')}</select>${switchMoneda()}</div>
      <section class="mm-card mm-hero"><small>Ganancia neta</small><strong class="${tono(t.net)}">${rd(t.net)}</strong><span>ROI ${t.inv?(t.net/t.inv*100).toFixed(1)+'%':'—'}</span></section>
      <div class="mm-dos"><section class="mm-card"><small>Invertido</small><strong>${formato(t.inv,t.usd)}</strong></section><section class="mm-card"><small>Ingresos</small><strong>${rd(t.ing)}</strong></section></div>
      <section class="mm-card mm-lista">${porMensaje.length?fila('Mensajes',v.mensajes,v.costo+' c/u'):''}${fila('Pedidos',t.ped,t.ped?rd(t.inv/t.ped)+' c/u':'')}</section>
      <button type="button" class="mm-card mm-enlace" onclick="OkenAcq.abrir()"><i data-lucide="chart-no-axes-combined" aria-hidden="true"></i><span>Inteligencia de adquisición</span>${flecha}</button>
      <h4>Campañas</h4>${rows.length?`<section class="mm-card mm-lista">${rows.map(({c,m})=>{const x=M?.porMensajes(c)?conv(new Set([c.id]),m):null;return `<details data-meta-campaign="${esc(c.id)}" ${opened.has(c.id)?'open':''}><summary><span><strong>${esc(c.nombre)}</strong><small>${esc(c.estado)} · ${formato(m.inversion,m.inversionUSD)}</small></span>${roi(m)}${flecha}</summary>
        ${fila('Ingresos',rd(m.ingresos))}${fila('Ganancia neta',`<b class="${tono(m.gananciaNeta)}">${rd(m.gananciaNeta)}</b>`)}${x?fila('Mensajes',x.mensajes,x.costo+' c/u'):''}${fila('Pedidos',m.pedidos,m.pedidos?rd(m.inversion/m.pedidos)+' c/u':'')}
        ${window.OkenLiquidaciones?`<div class="meta-liq-action">${window.OkenLiquidaciones.corto(c.id)}${window.OkenLiquidaciones.boton(c.id,true)}</div>`:''}
        ${anunciosAnaliticos(c.id).map(a=>{const y=calcularMetricasAnuncio(a.id),z=M?.resumenConversion(gastos().filter(e=>e.anuncioId===a.id),y);return `<div class="mm-fila mm-ad"><span>${esc(a.nombre)}<small>${formato(y.inversion,y.inversionUSD)}${z?' · '+z.mensajes+' mensajes':''}</small></span>${roi(y)}</div>`}).join('')}</details>`}).join('')}</section>`:'<p class="mm-nota">'+(snapshot?'Sin inversión en este período.':'Esperando información de Meta.')+'</p>'}
      <p class="mm-nota mm-estado"><span data-meta-status role="status"></span><button type="button" data-meta-sync onclick="OkenMeta.sync()">Actualizar</button></p>`;
    paintStatus();window.lucide?.createIcons();
  }
  function movil(){abrirModal('Marketing y ROI','<div id="meta-mobile-content"></div>','max-w-md');pintarMovil();refresh()}
  addEventListener('DOMContentLoaded',()=>{
    const base=abrirModal;abrirModal=function(t,...args){const r=base.apply(this,arguments);if(t==='Ajustes de negocios'&&businessTemplate!=='liquor'){
      const box=$id('mg-body'),d=document.createElement('div');d.className='meta-settings-entry';d.innerHTML='<div><strong>Meta Marketing</strong><p data-meta-status></p></div><button type="button" class="secondary-action" onclick="OkenGuia.abrir()">Documentación</button><button type="button" class="secondary-action" onclick="OkenMeta.ajustes()">Configurar</button>';box?.insertBefore(d,box.querySelector('.nube-cuenta')||null);paintStatus();
    }return r};
  });
  let reportId=null;
  addEventListener('load',()=>{
    const report=abrirModalReporteCampana;abrirModalReporteCampana=function(id){reportId=id;return report.apply(this,arguments)};
    const r=renderCampanas;renderCampanas=function(){const x=r.apply(this,arguments);pintarControles();protectList();return x};
    const a=renderAnunciosCampana;renderAnunciosCampana=function(id){const x=a.apply(this,arguments);protectAds(id);return x};
    const c=abrirModalFormCampana;abrirModalFormCampana=function(id){if(automatico())return showToast('Las campañas se gestionan en Meta.','error');const x=c.apply(this,arguments);editCamp(id);return x};
    const del=eliminarRegistro;eliminarRegistro=function(tipo,id){if((tipo==='CAMPANA'&&metaLinked(state.campanas.find(c=>c.id===id)))||(tipo==='ANUNCIO'&&metaLinked(state.anuncios.find(a=>a.id===id))))return showToast('El registro está sincronizado desde Meta. Su histórico se conserva.','error');return del.apply(this,arguments)};
    pintarControles();protectList();timer(7000);
  });
  addEventListener('nube-lista',()=>refresh());addEventListener('online',()=>refresh());document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
  return Object.freeze({disponible:eligible,conexion,pedir,automatico,campanas,anuncios,campanasAnaliticas,anunciosAnaliticos,usaUSD,formato,switchMoneda,moneda,egresosEstadisticos,liquidacionRepresentada,gastos,datos,datosBrutos,liquidacionContexto,ventas,rango,periodo,ajustes,sync,movil,refresh,metaLinked,status,historialLimite,masHistorial,analisis,pintarMovil});
})();
