/* Oken acquisition: only explicit Meta referrals and unambiguous contact identity. */
window.OkenAcq=(()=>{
 'use strict';
 const DAYS=7, D=86400000, dimensions={campaign:'Campañas',ad:'Anuncios',channel:'Canal de contacto',platform:'Plataforma publicitaria',placement:'Ubicación publicitaria',demographic:'Edad y género',country:'País (Meta)',region:'Región (Meta)',device:'Dispositivo',territory:'Provincia de venta',commercial:'Macrocategoría',category:'Categoría',macroniche:'Macronicho',niche:'Nicho',subniche:'Subnicho',recurrence:'Recurrencia'};
 const agg=new Set(['platform','placement','demographic','country','region','device']);
 let scope='',events=[],byPhone=new Map(),loaded=false,busy=null,last=0,data=[],coverage=[],statuses=[],error='',view='campaign',campaign='',ad='',range=null,cfg=null,loading=false,version=0;
 const n=x=>Number(x)||0, sum=(xs,f)=>xs.reduce((a,x)=>a+n(f(x)),0), escx=x=>esc(String(x??'')), money=x=>rd(x), date=x=>String(x||'').slice(0,10);
 const eligible=()=>!!window.OkenMeta?.automatico()&&!!window.NubeSesion&&!!window.Nube;
 function phone(x){const raw=String(x||'').trim();if(!raw||! /^[+0-9() .\-]+$/.test(raw))return '';let digits=raw.replace(/\D/g,'');if(/^(809|829|849)\d{7}$/.test(digits))digits='1'+digits;return /^\d{11,15}$/.test(digits)?digits:''}
 const dayAt=x=>{try{return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santo_Domingo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x))}catch{return ''}};
 function choose(v,clients,ads,ev){
   if(!v||!v.clienteId||!v.creadoEn||!Number.isFinite(Date.parse(v.creadoEn))||date(v.fecha)!==dayAt(v.creadoEn))return null;
   const client=clients.find(c=>c.id===v.clienteId),p=phone(client?.telefono);
   if(!p||clients.filter(c=>phone(c.telefono)===p).length!==1)return null;
   const t=Date.parse(v.creadoEn),selected=ev.filter(e=>e.channel==='WhatsApp'&&e.event_kind==='ad_referral'&&phone(e.contact_ref)===p&&Date.parse(e.occurred_at)<=t&&Date.parse(e.occurred_at)>=t-DAYS*D).sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at));
   const e=selected[0];if(!e||selected.some(x=>Date.parse(x.occurred_at)===Date.parse(e.occurred_at)&&x.ad_id!==e.ad_id))return null;
   const matches=ads.filter(a=>String(a.metaId)===String(e.ad_id));if(matches.length!==1)return null;
   const a=matches[0];if(v.campanaId&&v.campanaId!==a.campanaId||v.anuncioId&&v.anuncioId!==a.id)return null;
   return {tipo:'verificada',eventoId:e.event_id,canal:'WhatsApp',fechaInteraccion:e.occurred_at,metaAd:String(a.metaId),campanaId:a.campanaId,anuncioId:a.id,clienteId:v.clienteId};
 }
 const original=v=>(state.ventas||[]).find(x=>x.id===v.id)||v;
 function resolver(v,ads=OkenMeta.anuncios(),clients=state.clientes||[]){
   if(!eligible())return null;
   const o=original(v),p=o.adquisicion;
   if(p?.tipo==='sin_atribuir')return null;
   if(p?.tipo==='verificada'&&p.clienteId===o.clienteId&&p.campanaId===o.campanaId&&p.anuncioId===o.anuncioId&&ads.some(a=>a.id===p.anuncioId&&a.campanaId===p.campanaId&&String(a.metaId)===p.metaAd))return p;
   const own=scope===String(Nube.leer(Nube.UID))+'|'+LS_KEY; const candidate=own?choose(o,clients,ads,byPhone.get(phone(clients.find(c=>c.id===o.clienteId)?.telefono))||[]):null;
   if(candidate)return candidate;
   const a=ads.find(a=>a.id===o.anuncioId&&(!o.campanaId||a.campanaId===o.campanaId));
   const c=OkenMeta.campanas().find(c=>c.id===(a?.campanaId||o.campanaId));
   return c?{tipo:'registrada',campanaId:c.id,anuncioId:a?.id||null,clienteId:o.clienteId||null}:null;
 }
 function capturar(v){
   if(!eligible())return v;
   try{const a=resolver(v);if(a){v.adquisicion=a;v.campanaId=a.campanaId;v.anuncioId=a.anuncioId}}catch{/* No evidence: never interrupt the sale. */}
   return v;
 }
 function atribuirVista(v){try{const a=resolver(v);return a?{...v,campanaId:a.campanaId,anuncioId:a.anuncioId,adquisicion:a}:v}catch{return v}}
 const db=()=>Nube.cliente();
 async function identity(){const {data,error}=await db().auth.getSession();if(error||!data?.session?.user?.id)throw Error('Inicia sesión en Oken.');return {key:data.session.user.id+'|'+LS_KEY,session:data.session}}
 function reset(key){scope=key;version++;events=[];byPhone=new Map();loaded=false;last=0;data=[];coverage=[];statuses=[];cfg=null;error=''}
 async function list(table,cols,orders,filter=q=>q){
   const rows=[];
   for(let i=0;i<200;i++){
     let q=filter(db().from(table).select(cols).eq('workspace',LS_KEY));
     for(const k of orders)q=q.order(k,{ascending:true});
     const r=await q.range(i*1000,i*1000+999);if(r.error)throw Error('No se pudo cargar el histórico de adquisición.');
     rows.push(...(r.data||[]));if((r.data||[]).length<1000)return rows;
   }
   throw Error('Histórico demasiado amplio. Selecciona un período menor.');
 }
 async function refresh(force=false){
   if(!eligible())return;
   if(busy)return busy;
   busy=(async()=>{
    try{
      const ident=await identity();if(scope!==ident.key)reset(ident.key);
      if(!force&&loaded&&Date.now()-last<90000)return;
      const v=version,rows=await list('oken_acq_events','event_id,channel,asset_id,contact_ref,occurred_at,ad_id,event_kind',['occurred_at','event_id']);
      if(v!==version||scope!==(await identity()).key)return;
      const index=new Map();
      for(const e of rows){if(e.channel!=='WhatsApp')continue;const p=phone(e.contact_ref);if(!p)continue;if(!index.has(p))index.set(p,[]);index.get(p).push(e)}
      const changed=!loaded||rows.length!==events.length||rows.at(-1)?.event_id!==events.at(-1)?.event_id;
      events=rows;byPhone=index;loaded=true;last=Date.now();error='';
      if(changed){window.OkenIntel?.invalidar();if($id('view-campanas')?.classList.contains('active'))renderCampanas();}
    }catch(e){error=e.message||'No se pudo actualizar la atribución.'}
   })();try{await busy}finally{busy=null}
 }
 const inPeriod=(x,r)=>!r||date(x)>=r.from&&date(x)<=r.to;
 function confirmed(r){return ventasContables().filter(v=>inPeriod(v.fecha,r)).map(v=>({v,a:resolver(v)}))}
 function contactMetrics(r){const matching=events.filter(e=>inPeriod(dayAt(e.occurred_at),r)),groups=new Map(),unique=new Map(),clients=state.clientes||[];
   for(const e of matching){const key=e.channel+'|'+e.asset_id+'|'+e.contact_ref;if(!unique.has(key))unique.set(key,e);if(e.event_kind!=='ad_referral')continue;if(!groups.has(e.channel))groups.set(e.channel,new Set());groups.get(e.channel).add(key)}
   const matched=[...unique.values()].filter(e=>e.channel==='WhatsApp'&&phone(e.contact_ref)&&clients.filter(c=>phone(c.telefono)===phone(e.contact_ref)).length===1).length;
   return {contacts:unique.size,matched,adContacts:[...groups.values()].reduce((a,s)=>a+s.size,0),groups};
 }
 function facts(r=OkenMeta.rango(),filter=true){
   const all=confirmed(r),selected=filter?all.filter(x=>(!campaign||x.a?.campanaId===campaign)&&(!ad||x.a?.anuncioId===ad)):all;
   const verified=selected.filter(x=>x.a?.tipo==='verificada'),registered=selected.filter(x=>x.a?.tipo==='registrada'),unattributed=selected.filter(x=>!x.a);
   const gastos=OkenMeta.datos(r).filter(x=>!filter||(!campaign||x.campanaId===campaign)&&(!ad||x.anuncioId===ad));
   const income=xs=>sum(xs,x=>ventaIngreso(x.v));
   return {all:selected,verified,registered,unattributed,gastos,ingresos:income(selected),verifiedIncome:income(verified),registeredIncome:income(registered),unattributedIncome:income(unattributed),spend:sum(gastos,costoCampana),messages:sum(gastos,x=>x.mensajes),...contactMetrics(r)};
 }
 function advice(f){
   if(!loaded)return 'Esperando la lectura de referencias de mensajería.';
   if(!f.all.length)return 'No hay ventas confirmadas dentro del período.';
   if(f.verified.length<5)return 'Evidencia insuficiente para recomendar cambios de presupuesto: '+f.verified.length+' ventas verificadas. '+f.unattributed.length+' ventas aún no atribuidas.';
   const xs=new Map();
   for(const x of f.verified){const k=x.a.campanaId;if(!xs.has(k))xs.set(k,[]);xs.get(k).push(x)}
   const rows=[...xs].map(([k,vs])=>({c:OkenMeta.campanas().find(c=>c.id===k),count:vs.length,income:sum(vs,x=>ventaIngreso(x.v)),spend:sum(f.gastos.filter(g=>g.campanaId===k),costoCampana),margin:sum(vs,x=>ventaIngreso(x.v)-n(x.v.costo_fifo)-n(window.EnvioInterno?.pagado(x.v)))})).filter(x=>x.c&&x.count>=5&&x.spend>0&&x.margin>x.spend).sort((a,b)=>(b.margin-b.spend)/b.spend-(a.margin-a.spend)/a.spend);
   const best=rows[0],gap=f.gastos.reduce((m,g)=>{m.set(g.campanaId,(m.get(g.campanaId)||0)+n(g.mensajes));return m},new Map());
   const noSales=[...gap].filter(([id,msg])=>msg>=10&&!f.all.some(x=>x.a?.campanaId===id)).sort((a,b)=>b[1]-a[1])[0];
   let msg=best?best.c.nombre+' presenta rentabilidad positiva sobre ventas verificadas ('+best.count+'). Revisar su evolución antes de aumentar presupuesto.':'No hay campañas con muestra suficiente y rentabilidad verificada positiva.';
   if(noSales)msg+=' '+(OkenMeta.campanas().find(c=>c.id===noSales[0])?.nombre||'Una campaña')+' registra '+noSales[1]+' conversaciones en Meta sin ventas vinculadas; revisar cobertura y proceso comercial.';
   return msg;
 }
 function insight(r){if(!eligible())return null;const f=facts(r,false);return {text:advice(f),verified:f.verified.length,registered:f.registered.length,unattributed:f.unattributed.length,loaded}}
 async function api(action,body={}){const {session}=await identity();const r=await fetch(OKEN_NUBE.url+'/functions/v1/oken-acquisition',{method:'POST',headers:{'Content-Type':'application/json',apikey:OKEN_NUBE.clave,Authorization:'Bearer '+session.access_token},body:JSON.stringify({action,workspace:LS_KEY,...body}),cache:'no-store'});const result=await r.json().catch(()=>({}));if(!r.ok||!result.ok)throw Error(result.error||'No se pudo conectar mensajería.');return result}
 function active(){return !!$id('acq-root')&&!$id('modal-generico')?.classList.contains('hidden')}
 function effectiveRange(){return range||{from:cfg?.start_date||'0001-01-01',to:hoyISO()}}
 async function loadDimension(){
   if(!agg.has(view))return;
   const current=view==='platform'?'placement':view,run=++version,r=effectiveRange();loading=true;data=[];coverage=[];statuses=[];paint();
   try{
    const [d,c,s]=await Promise.all([list('oken_acq_dimensions','day,ad_id,dimension,bucket,label,spend,messages',['day','ad_id','bucket'],q=>q.eq('dimension',current).gte('day',r.from).lte('day',r.to)),list('oken_acq_coverage','day',['day'],q=>q.eq('dimension',current).gte('day',r.from).lte('day',r.to)),list('oken_acq_status','dimension,status,last_attempt,detail',['dimension'],q=>q.eq('dimension',current))]);
    if(run!==version)return;data=d;coverage=c;statuses=s;error='';
   }catch(e){if(run===version)error=e.message}
   finally{if(run===version){loading=false;paint()}}
 }
 const opt=(xs,current)=>xs.map(([k,v])=>'<option value="'+escx(k)+'" '+(current===k?'selected':'')+'>'+escx(v)+'</option>').join('');
 function choices(){
   const camps=OkenMeta.campanas(),as=OkenMeta.anuncios(campaign||undefined);
   return '<div class="acq-filters"><label>Dimensión<select class="input-premium" onchange="OkenAcq.change(this.value)">'+opt(Object.entries(dimensions),view)+'</select></label><label>Campaña<select class="input-premium" onchange="OkenAcq.campaign(this.value)">'+opt([['','Todas'],...camps.map(c=>[c.id,c.nombre])],campaign)+'</select></label><label>Anuncio<select class="input-premium" onchange="OkenAcq.ad(this.value)">'+opt([['','Todos'],...as.map(a=>[a.id,a.nombre])],ad)+'</select></label></div>';
 }
 const kpi=(name,value,sub='')=>'<div class="acq-kpi"><small>'+escx(name)+'</small><strong>'+escx(value)+'</strong>'+(sub?'<span>'+escx(sub)+'</span>':'')+'</div>';
 const label=x=>({facebook:'Facebook',instagram:'Instagram',messenger:'Messenger',audience_network:'Audience Network',threads:'Threads',whatsapp:'WhatsApp',unknown:'Sin informar',male:'Hombres',female:'Mujeres',mobile_app:'App móvil',mobile_web:'Web móvil',desktop:'PC'}[x]||x.replaceAll('_',' '));
 function table(cols,rows,empty){return rows.length?'<div class="acq-table"><table><thead><tr>'+cols.map(c=>'<th>'+escx(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((x,i)=>'<td data-label="'+escx(cols[i])+'">'+escx(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p class="acq-note">'+escx(empty)+'</p>'}
 function aggregate(){
   if(loading)return '<p class="acq-note">Consultando histórico de Meta…</p>';
   const r=effectiveRange(),as=OkenMeta.anuncios(),ids=new Set(as.filter(a=>(!campaign||a.campanaId===campaign)&&(!ad||a.id===ad)).map(a=>String(a.metaId)));
   const rows=new Map();
   for(const x of data){if((campaign||ad)&&!ids.has(String(x.ad_id)))continue;const key=view==='platform'?String(x.bucket).split('|')[0]:x.bucket,group=rows.get(key)||{label:key.split('|').map(label).join(' · '),spend:0,messages:0,known:true};group.spend+=n(x.spend);if(x.messages==null)group.known=false;else group.messages+=n(x.messages);rows.set(key,group)}
   const requested=Math.max(0,Math.round((Date.parse(r.to)-Date.parse(r.from))/D)+1),st=statuses[0],currency=cfg?.currency||'';
   return '<div class="acq-note">Datos publicitarios agregados · '+coverage.length+(requested<100000?' / '+requested:'')+' días sincronizados. No identifican la edad, dispositivo ni ubicación publicitaria de un comprador.'+(st?.status==='error'?' Último intento: '+escx(st.detail||'No disponible')+'. Se conserva el histórico.':'')+'</div>'+table(['Segmento','Inversión '+currency,'Conversaciones Meta'],[...rows.values()].sort((a,b)=>b.spend-a.spend).map(x=>[x.label,(currency==='USD'?'US$ ':currency==='DOP'?'RD$ ':'')+formatMoney(x.spend),x.known?x.messages:'—']),coverage.length?'Sin actividad de Meta en este corte.':'Aún no hay desglose sincronizado. Se actualizará automáticamente.');
 }
 function saleGroup(x,all){
   const v=x.v,a=x.a;
   if(view==='channel')return a?.tipo==='verificada'?a.canal:'Sin canal verificado';
   if(view==='territory'){try{return Territorio.saleLocation(v)?.provincia||'Sin provincia'}catch{return v.provincia||'Sin provincia'}}
   if(['commercial','category','macroniche','niche','subniche'].includes(view)){const level=['commercial','category','macroniche','niche','subniche'].indexOf(view);const cats=new Set((v.detalle||[]).map(d=>{const p=(state.catalogo||[]).find(p=>p.id===d.productoId);try{return (Comercial.pathOf(d).length>level?Comercial.pathOf(d):Comercial.pathOf(p||{})).slice(0,level+1).join(' › ')||'Sin clasificación'}catch{return 'Sin clasificación'}}));return cats.size===1?[...cats][0]:cats.size?'Mixta':'Sin clasificación'}
   if(view==='recurrence'){if(!v.clienteId)return 'Sin cliente identificado';const t=date(v.fecha);return all.some(y=>y.id!==v.id&&y.clienteId===v.clienteId&&date(y.fecha)<t)?'Recurrente':'Primera fecha de compra registrada'}
   return '';
 }
 function commercial(f){
   const groups=new Map(),historic=ventasContables(),add=(key,v)=>{if(!groups.has(key))groups.set(key,{sales:[],spend:0,messages:0,known:false});if(v)groups.get(key).sales.push(v);return groups.get(key)};
   const campaignView=view==='campaign'||view==='ad';
   const names=new Map((view==='campaign'?OkenMeta.campanas():OkenMeta.anuncios()).map(x=>[x.id,x.nombre]));
   for(const x of f.all){const key=campaignView?(view==='campaign'?x.a?.campanaId:x.a?.anuncioId)||'__none':saleGroup(x,historic);add(key,x)}
   if(campaignView)for(const g of f.gastos){const key=view==='campaign'?g.campanaId:g.anuncioId;if(!key)continue;const o=add(key);o.spend+=costoCampana(g);o.messages+=n(g.mensajes);o.known=true}
   const out=[...groups].map(([k,g])=>{const income=sum(g.sales,x=>ventaIngreso(x.v)),margin=sum(g.sales,x=>ventaIngreso(x.v)-n(x.v.costo_fifo)-n(window.EnvioInterno?.pagado(x.v))),ver=g.sales.filter(x=>x.a?.tipo==='verificada').length,reg=g.sales.filter(x=>x.a?.tipo==='registrada').length;return {k,g,income,margin,ver,reg}}).sort((a,b)=>b.income-a.income||b.g.spend-a.g.spend);
   const base=x=>[campaignView?(names.get(x.k)||(x.k==='__none'?'Sin atribución':'Sin identificar')):x.k,x.g.sales.length,x.ver,x.reg,money(x.income)];
   return campaignView?table([view==='campaign'?'Campaña':'Anuncio','Ventas','Verificadas','Registradas','Ingresos','Conversaciones Meta','Inversión','Ganancia neta atribuida','ROI atribuido'],out.map(x=>[...base(x),x.g.known?x.g.messages:'—',x.g.known?money(x.g.spend):'—',x.g.known&&x.k!=='__none'?money(x.margin-x.g.spend):'—',x.g.spend>0?((x.margin-x.g.spend)/x.g.spend*100).toFixed(1)+'%':'—']),'Sin actividad dentro del corte.'):table([dimensions[view],'Ventas','Verificadas','Registradas','Ingresos','Margen antes de publicidad'],out.map(x=>[...base(x),money(x.margin)]),'Sin ventas confirmadas.');
 }
 function contactTable(){const rows=['WhatsApp','Messenger','Instagram'].map(c=>[c,contactMetrics(range).groups.get(c)?.size||0,confirmed(range).filter(x=>x.a?.tipo==='verificada'&&x.a.canal===c&&(!campaign||x.a.campanaId===campaign)&&(!ad||x.a.anuncioId===ad)).length]);return '<h4>Referencias de contacto por canal</h4>'+table(['Canal','Contactos con referencia de anuncio (período completo)','Ventas verificadas (filtro)'],rows,'Sin referencias recibidas.')+'<p class="acq-note">Los identificadores de Messenger e Instagram están limitados a su plataforma; no se equiparan al teléfono de WhatsApp. Los contactos no equivalen a conversaciones agregadas de Meta.</p>'}
 function paint(){
   if(!active())return;const root=$id('acq-root'),f=facts(range),r=effectiveRange();
   root.innerHTML='<div class="acq-toolbar"><span>'+escx(range?r.from+' – '+r.to:'Histórico sincronizado')+'</span><button class="secondary-action" onclick="OkenAcq.settings()">Conectar mensajería</button><button class="secondary-action" onclick="OkenAcq.reload()">Actualizar vista</button></div>'+choices()+
    '<div class="acq-kpis">'+kpi('Ventas confirmadas',f.all.length,money(f.ingresos))+kpi('Verificadas',f.verified.length,money(f.verifiedIncome))+kpi('Atribución registrada',f.registered.length,money(f.registeredIncome))+kpi('Sin atribución',f.unattributed.length,money(f.unattributedIncome))+'</div>'+
    '<div class="acq-intel"><strong>Oken Intelligence</strong><p>'+escx(advice(f))+'</p></div>'+
    (error?'<p role="status" class="acq-note">'+escx(error)+'</p>':'')+
    (agg.has(view)?aggregate():commercial(f))+
    (view==='channel'?contactTable():'')+
    '<p class="acq-note">Solo ventas efectivamente confirmadas. Última referencia publicitaria explícita de WhatsApp anterior al registro de la orden (hasta 7 días); sin coincidencia única o evidencia suficiente, no se asigna. Las ventas registradas manualmente se muestran por separado; el ROI atribuido no prueba causalidad. Los períodos de inversión y conversión pueden diferir.</p>';
 }
 async function abrir(){
   if(!eligible())return abrirModal('Inteligencia de adquisición','<p>Disponible en el negocio personal con sesión iniciada.</p>','max-w-md');
   range=OkenMeta.rango();view='campaign';campaign='';ad='';abrirModal('Inteligencia de adquisición','<div id="acq-root" class="acq-root"><p>Cargando…</p></div>','max-w-6xl');paint();
   try{await refresh(true);const r=await db().from('oken_meta_config').select('start_date,currency').eq('workspace',LS_KEY).maybeSingle();if(!r.error)cfg=r.data;}catch(e){error=e.message}paint();
 }
 async function reload(){await refresh(true);if(agg.has(view))await loadDimension();else paint()}
 function change(v){if(!(v in dimensions))return;view=v;version++;loading=false;paint();if(agg.has(v))loadDimension()}
 function setCampaign(v){if(v&&!OkenMeta.campanas().some(c=>c.id===v))return;campaign=v;ad='';paint()}
 function setAd(v){if(v&&!OkenMeta.anuncios(campaign||undefined).some(a=>a.id===v))return;ad=v;paint()}
 async function settings(){
   abrirModal('Conexión de mensajería Meta','<div id="acq-settings" class="acq-root"><p>Consultando conexión…</p></div>','max-w-xl');
   const root=$id('acq-settings');
   try{const result=await api('status');if($id('acq-settings')!==root)return;const c=result.connection;
    root.innerHTML='<p class="acq-note">Conecta el webhook de la app de Meta que recibe tus conversaciones. No se guardan textos ni historiales privados. Solo referencias, identificadores y fechas.</p><form class="acq-config" id="acq-config">'+
      [['whatsapp_id','ID del número de WhatsApp (no el teléfono)'],['page_id','ID de página de Facebook (Messenger)'],['instagram_id','ID profesional de Instagram']].map(([key,name])=>'<label>'+escx(name)+'<input class="input-premium" name="'+key+'" inputmode="numeric" autocomplete="off" value="'+escx(c?.[key]||'')+'"></label>').join('')+
      '<label>Secreto de la app de Meta<input class="input-premium" name="app_secret" type="password" autocomplete="new-password" '+(c?'placeholder="Conservar secreto actual"':'required')+'></label><button class="secondary-action" type="submit">Guardar conexión</button></form>'+
      (c?'<div class="acq-note">'+(c.verified_at?'Webhook verificado':'Pendiente de verificación en Meta')+' · '+(c.last_received?'Último evento: '+escx(new Date(c.last_received).toLocaleString('es-DO')):'Sin eventos recibidos')+'</div><label>URL de devolución de llamada<input class="input-premium" id="acq-callback" readonly value="'+escx(c.callback)+'"></label><label>Token de verificación<input class="input-premium" readonly value="'+escx(c.verify_token)+'"></label><p class="acq-note">Copia ambos en Meta Developers → Webhooks. Suscribe WhatsApp a messages; Facebook/Instagram a los eventos de mensajes y referencias disponibles. Asocia los activos a la app. Los eventos anteriores a la conexión no se pueden recuperar a través del webhook.</p>':'')+'<button class="secondary-action" onclick="OkenAcq.abrir()">Volver a adquisición</button>';
    $id('acq-config').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button'),fields=Object.fromEntries(new FormData(e.target));b.disabled=true;try{await api('configure',fields);showToast('Conexión guardada. Verifica el webhook en Meta.');settings()}catch(err){showToast(err.message,'error');b.disabled=false}};
   }catch(e){root.innerHTML='<p class="acq-note">'+escx(e.message)+'</p><button class="secondary-action" onclick="OkenAcq.abrir()">Volver</button>'}
 }
 addEventListener('nube-lista',()=>refresh());addEventListener('load',()=>setTimeout(()=>refresh(),4000));addEventListener('online',()=>refresh());document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});setInterval(()=>{if(!document.hidden)refresh()},120000);
 return Object.freeze({abrir,refresh,reload,change,campaign:setCampaign,ad:setAd,settings,capturar,atribuirVista,insight});
})();
