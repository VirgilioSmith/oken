/* Oken acquisition: only explicit Meta referrals and unambiguous contact identity. */
window.OkenAcq=(()=>{
 'use strict';
 const EVENTO='event_id,channel,asset_id,contact_ref,occurred_at,ad_id,event_kind,contact_user_id,contact_username';
 const DAYS=7, D=86400000, dimensions={overview:'Resumen ejecutivo',campaign:'Campañas',adset:'Conjuntos de anuncios',ad:'Anuncios',channel:'Ventas por WhatsApp',platform:'Conversión por plataforma',placement:'Ubicación publicitaria',demographic:'Edad y género',age:'Rango de edad',gender:'Género',country:'País (Meta)',region:'Región (Meta)',device:'Dispositivo',territory:'Provincia de venta',commercial:'Macrocategoría',category:'Categoría',macroniche:'Macronicho',niche:'Nicho',subniche:'Subnicho',recurrence:'Recurrencia',client:'Clientes',trace:'Trazabilidad de ventas'};
 const agg=new Set(['platform','placement','demographic','age','gender','country','region','device']);
 const dimensionKey=v=>v==='platform'?'placement':['age','gender'].includes(v)?'demographic':v;
 let scope='',events=[],links=new Map(),byPhone=new Map(),searchedPhones=new Set(),lookupBusy=new Map(),loaded=false,busy=null,last=0,data=[],coverage=[],statuses=[],error='',view='overview',campaign='',ad='',range=null,period='',cfg=null,cfgChecked=false,connection=null,connectionChecked=false,diagnostic=null,conversion=null,loading=false,version=0,datasets=new Map(),datasetErrors=new Map(),waFilter='relevant';
 const n=x=>Number(x)||0, sum=(xs,f)=>xs.reduce((a,x)=>a+n(f(x)),0), escx=x=>esc(String(x??'')), money=x=>rd(x), date=x=>String(x||'').slice(0,10);
 const eligible=()=>!!window.OkenMeta?.automatico()&&!!window.NubeSesion&&!!window.Nube;
 function phone(x){const raw=String(x||'').trim();if(!raw||! /^[+0-9() .\-]+$/.test(raw))return '';let digits=raw.replace(/\D/g,'');if(/^(809|829|849)\d{7}$/.test(digits))digits='1'+digits;return /^\d{11,15}$/.test(digits)?digits:''}
 const dayAt=x=>{try{return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santo_Domingo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x))}catch{return ''}};
 function choose(v,clients,ads,ev){
   if(!v||!v.clienteId||!v.creadoEn||!Number.isFinite(Date.parse(v.creadoEn))||date(v.fecha)!==dayAt(v.creadoEn))return null;
   const client=clients.find(c=>c.id===v.clienteId),p=phone(client?.telefono);
   if(!p||clients.filter(c=>phone(c.telefono)===p).length!==1||(v.acqPhone&&v.acqPhone!==p))return null;
   const t=Date.parse(v.creadoEn),selected=ev.filter(e=>e.channel==='WhatsApp'&&e.event_kind==='ad_referral'&&phone(e.contact_ref)===p&&Date.parse(e.occurred_at)<=t&&Date.parse(e.occurred_at)>=t-DAYS*D).sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at));
   const e=selected[0];if(!e||selected.some(x=>Date.parse(x.occurred_at)===Date.parse(e.occurred_at)&&x.ad_id!==e.ad_id))return null;
   const matches=ads.filter(a=>String(a.metaId)===String(e.ad_id));if(matches.length!==1)return null;
   const a=matches[0];if(v.campanaId&&v.campanaId!==a.campanaId||v.anuncioId&&v.anuncioId!==a.id)return null;
   const first=ev.filter(x=>x.channel==='WhatsApp'&&x.asset_id===e.asset_id&&phone(x.contact_ref)===p&&Date.parse(x.occurred_at)<=Date.parse(e.occurred_at)).sort((a,b)=>Date.parse(a.occurred_at)-Date.parse(b.occurred_at))[0];
   return {tipo:'verificada',eventoId:e.event_id,canal:'WhatsApp',fechaInteraccion:e.occurred_at,primeraInteraccion:first?.occurred_at||e.occurred_at,metaAd:String(a.metaId),campanaId:a.campanaId,anuncioId:a.id,clienteId:v.clienteId};
 }
 const original=v=>(state.ventas||[]).find(x=>x.id===v.id)||v;
 // La declaración es independiente de la evidencia publicitaria; no inventa ni borra atribuciones.
 function declarada(v){return !!v&&(v.adquisicion?.tipo==='verificada'||v.marketingOrigen===true||(v.marketingOrigen!==false&&!!(v.campanaId||v.anuncioId||v.adquisicion?.tipo==='registrada')));}
 function verificada(v){return resolver(v)?.tipo==='verificada';}
 function marcar(v,enabled){if(!v)return;v.marketingOrigen=!!enabled;if(enabled&&v.adquisicion?.tipo==='sin_atribuir')delete v.adquisicion;}
 function resolver(v,ads=OkenMeta.anuncios(),clients=state.clientes||[]){
   if(!eligible())return null;
   const o=original(v),p=o.adquisicion;
   if(o.acqModo==='manual'){
     if(o.marketingOrigen===false||p?.tipo==='sin_atribuir')return null;
     const c=OkenMeta.campanas().find(c=>c.id===o.campanaId),ad=ads.find(ad=>ad.id===o.anuncioId&&ad.campanaId===c?.id);
     return c&&(!o.anuncioId||ad)?{tipo:'registrada',campanaId:c.id,anuncioId:ad?.id||null,clienteId:o.clienteId||null}:null;
   }
   if(p?.tipo==='sin_atribuir')return null;
   
   const own=scope===String(Nube.leer(Nube.UID))+'|'+LS_KEY;
   const link=own?links.get(o.id):null;
   if(link&&link.client_id===o.clienteId&&Date.parse(link.order_at)===Date.parse(o.creadoEn)){
     const a=ads.find(a=>String(a.metaId)===String(link.meta_ad_id)&&(!o.campanaId||o.campanaId===a.campanaId)&&(!o.anuncioId||o.anuncioId===a.id));
     if(a)return {tipo:'verificada',eventoId:link.event_id,canal:'WhatsApp',fechaInteraccion:link.referred_at,primeraInteraccion:link.first_contact_at,metaAd:String(a.metaId),campanaId:a.campanaId,anuncioId:a.id,clienteId:o.clienteId};
   }
   if(p?.tipo==='verificada'&&p.clienteId===o.clienteId&&p.campanaId===o.campanaId&&p.anuncioId===o.anuncioId&&ads.some(a=>a.id===p.anuncioId&&a.campanaId===p.campanaId&&String(a.metaId)===p.metaAd))return p;
   const candidate=own&&!link?choose(o,clients,ads,byPhone.get(phone(clients.find(c=>c.id===o.clienteId)?.telefono))||[]):null;
   if(candidate)return candidate;
   const a=ads.find(a=>a.id===o.anuncioId&&(!o.campanaId||a.campanaId===o.campanaId));
   const c=OkenMeta.campanas().find(c=>c.id===(a?.campanaId||o.campanaId));
   if(!c)return inboxAttribution(o,clients,ads);
   return c?{tipo:'registrada',...(p?.fuente==='meta_business_suite_inbox'&&p.clienteId===o.clienteId&&p.anuncioId===a?.id?{fuente:p.fuente,metaAd:p.metaAd}:{}),campanaId:c.id,anuncioId:a?.id||null,clienteId:o.clienteId||null}:null;
 }
 // Vista previa de origen: solo lectura, con las mismas referencias y el mismo criterio de la venta.
 function datosOrigen(v,preview=false){
   let a=null,status='Pendiente de identificación';
   const clients=state.clientes||[];
   const cliente=clients.find(c=>c.id===v?.clienteId),p=phone(cliente?.telefono);
   const canLink=!!(eligible()&&v?.marketingOrigen===true&&p&&clients.filter(c=>phone(c.telefono)===p).length===1);
   try{
     if(!v?.clienteId)status='Selecciona el cliente';
     else if(!p)status='Cliente sin teléfono válido';
     else if(clients.filter(c=>phone(c.telefono)===p).length!==1)status='Teléfono compartido · por identificar';
     else if(preview){const own=eligible()&&scope===String(Nube.leer(Nube.UID))+'|'+LS_KEY;if(own)a=choose(v,clients,OkenMeta.anuncios(),byPhone.get(p)||[]);if(!a&&eligible())a=inboxAttribution(v,clients);}
     else a=resolver(v);
     if(a?.tipo==='verificada')status='Identificado automáticamente';
     else if(a?.tipo==='registrada')status=a.fuente==='meta_business_suite_inbox'?'Identificado por etiqueta de Meta':'Origen registrado';
     else if(v?.clienteId&&p&&clients.filter(c=>phone(c.telefono)===p).length===1){if(connectionChecked&&!connection?.verified)status='Conecta WhatsApp para identificar el anuncio';else if(lookupBusy.has(p)||!loaded&&!searchedPhones.has(p)&&eligible())status='Consultando referencias';else if(diagnostic?.state==='messages_unsubscribed')status='Meta: falta activar messages';else if(diagnostic?.state==='callback_mismatch')status='Meta: revisar URL del webhook';else if(diagnostic?.state==='permission_missing')status='Meta: falta el permiso de mensajería';else if(connectionChecked&&connection?.verified&&!connection.lastReceived&&!events.some(e=>e.channel==='WhatsApp'))status='WhatsApp aún no ha enviado mensajes a Oken';else status='Sin etiqueta de anuncio recibida';}
   }catch{/* La consulta nunca bloquea la venta. */}
   // Contact history remains available without asserting that this particular order is a conversion.
   // Only an exact unique phone and an actual Meta ad reference or verified Inbox label are used.
   if(!a&&p&&clients.filter(c=>phone(c.telefono)===p).length===1&&(!v?.acqPhone||v.acqPhone===p)&&v?.adquisicion?.tipo!=='sin_atribuir'){
     const time=Date.parse(v?.creadoEn),own=eligible()&&scope===String(Nube.leer(Nube.UID))+'|'+LS_KEY;
     const references=own&&Number.isFinite(time)?(byPhone.get(p)||[]).filter(e=>e.channel==='WhatsApp'&&e.event_kind==='ad_referral'&&e.ad_id&&phone(e.contact_ref)===p&&Date.parse(e.occurred_at)<=time).sort((x,y)=>Date.parse(y.occurred_at)-Date.parse(x.occurred_at)):[];
     const evidence=cliente?.metaInbox;
     let ids=[],fromWebhook=false;
     if(references.length){fromWebhook=true;ids=[...new Set(references.filter(e=>Date.parse(e.occurred_at)===Date.parse(references[0].occurred_at)).map(e=>String(e.ad_id)))];}
     else if(evidence?.source==='meta_business_suite_inbox'&&phone(evidence.phone)===p&&Array.isArray(evidence.adIds))ids=[...new Set(evidence.adIds.map(String).filter(x=>/^\d{1,32}$/.test(x)))];
     if(ids.length){
       const ads=OkenMeta.anuncios(),campaigns=OkenMeta.campanas(),matches=ids.map(id=>{const found=ads.filter(ad=>String(ad.metaId)===id);const ad=found.length===1?found[0]:null;return {id,ad,c:campaigns.find(c=>c.id===ad?.campanaId)};});
       const names=[...new Set(matches.map(m=>m.c?.nombre||'Por identificar'))];
       return {campana:names.join(' · '),anuncio:matches.map(m=>m.ad?.nombre||'ID '+m.id).join(' · '),status:fromWebhook?'Última referencia del contacto · venta no verificada':ids.length===1?'Etiqueta de Meta · se asigna al registrar origen Marketing':'Varias etiquetas del contacto · venta no verificada',verificada:false,contactOnly:true,linkClient:canLink?v.clienteId:null};
     }
   }
   const c=OkenMeta.campanas().find(x=>x.id===a?.campanaId),ad=OkenMeta.anuncios().find(x=>x.id===a?.anuncioId);
   return {campana:c?.nombre||(c?.metaId?'ID '+c.metaId:'Por identificar'),anuncio:ad?.nombre||(a?.metaAd?'ID '+a.metaAd:'Por identificar'),status,verificada:a?.tipo==='verificada',linkClient:canLink&&!a?v.clienteId:null};
 }
 function renderOrigen(d){
   const campo=(label,value)=>'<div class="acq-origin-field"><span>'+escx(label)+'</span><strong>'+escx(value)+'</strong></div>';
   return '<div class="acq-origin-readout"><div class="acq-origin-status'+(d.verificada?' is-verified':'')+'"><span>'+(d.contactOnly?'Origen del contacto':'Identificación automática')+'</span><small>'+escx(d.status)+'</small></div><div class="acq-origin-fields">'+campo('Campaña',d.campana)+campo('Anuncio',d.anuncio)+'</div>'+(d.linkClient?'<button type="button" class="acq-link acq-link-label" data-client="'+escx(d.linkClient)+'" data-sale="'+escx(d.linkSale||'')+'" onclick="OkenAcq.linkLabel(this.dataset.client,this.dataset.sale)">Vincular etiqueta de Meta</button>':'')+'</div>';
 }
 function origenPOS(clienteId,fecha,marketing=false){return renderOrigen(datosOrigen({clienteId,fecha:fecha||hoyISO(),creadoEn:new Date().toISOString(),marketingOrigen:!!marketing,acqModo:'auto'},true))}
 function origenOrden(v,marketing=v?.marketingOrigen===true){const d=datosOrigen({...v,marketingOrigen:!!marketing});return renderOrigen({...d,linkSale:d.linkClient&&v?.id&&!v.campanaId&&!v.anuncioId?v.id:''})}
 function inboxAttribution(v,clients=state.clientes||[],ads=OkenMeta.anuncios()){
   // La etiqueta se consultó por nombre en Meta Business Suite y quedó vinculada al ID de cliente.
   // No equivale a una conversión verificada; solo se asigna si el usuario declara origen de marketing.
   if(!v?.clienteId||v.marketingOrigen!==true||v.acqModo==='manual'||v.adquisicion?.tipo==='sin_atribuir'||v.campanaId||v.anuncioId)return null;
   const client=clients.find(c=>c.id===v.clienteId),e=client?.metaInbox,p=phone(client?.telefono);
   if(!p||clients.filter(c=>phone(c.telefono)===p).length!==1||e?.source!=='meta_business_suite_inbox'||phone(e.phone)!==p||(v.acqPhone&&v.acqPhone!==p)||!Array.isArray(e.adIds))return null;
   const verifiedAt=Date.parse(e.checkedAt),orderAt=Date.parse(v.creadoEn);if(!Number.isFinite(verifiedAt)||!Number.isFinite(orderAt)||verifiedAt>orderAt||date(v.fecha)!==dayAt(v.creadoEn))return null;
   const ids=[...new Set(e.adIds.map(String).filter(x=>/^\d{1,32}$/.test(x)))];if(ids.length!==1)return null;
   const matches=ads.filter(ad=>String(ad.metaId)===ids[0]);if(matches.length!==1)return null;
   const ad=matches[0],campaign=OkenMeta.campanas().find(c=>c.id===ad.campanaId);if(!campaign)return null;
   return {tipo:'registrada',fuente:'meta_business_suite_inbox',metaAd:ids[0],campanaId:campaign.id,anuncioId:ad.id,clienteId:v.clienteId};
 }
 function labelMatch(input,ads=OkenMeta.anuncios(),campaigns=OkenMeta.campanas()){
   const raw=String(input||'').trim(),match=raw.match(/^(?:ad_id[.:\s]+)?(\d{1,32})$/i);
   if(!match)return null;
   const found=ads.filter(ad=>String(ad.metaId)===match[1]);
   if(found.length!==1)return null;
   const ad=found[0],campaign=campaigns.find(c=>c.id===ad.campanaId);
   return campaign?{metaAd:match[1],ad,campaign}:null;
 }
 function linkLabel(clientId,saleId=''){
   if(!eligible())return;
   const clients=state.clientes||[],client=clients.find(c=>c.id===clientId),p=phone(client?.telefono);
   if(!client||!p||clients.filter(c=>phone(c.telefono)===p).length!==1)return showToast('Verifica que el cliente tenga un teléfono único.','error');
   const sale=saleId?(state.ventas||[]).find(v=>String(v.id)===String(saleId)&&v.clienteId===clientId):null;
   if(saleId&&(!sale||verificada(sale)||sale.campanaId||sale.anuncioId))return showToast('Esta factura ya tiene un origen.','error');
   const prior=client.metaInbox,ids=prior?.source==='meta_business_suite_inbox'&&phone(prior.phone)===p&&Array.isArray(prior.adIds)?[...new Set(prior.adIds.map(String).filter(x=>/^\d{1,32}$/.test(x)))]:[];
   const fromInvoice=!!sale&&$id('acq-sale-origin')?.dataset.sale===String(sale.id);
   const back=()=>fromInvoice?saleDetail(sale.id):cerrarModal();
   abrirModal('Vincular etiqueta de Meta','<div class="acq-root acq-setup"><div class="acq-panel"><h4>'+escx(client.nombre||'Cliente')+'</h4><p class="acq-note">+'+escx(p)+'</p><p>Busca este contacto en WhatsApp de Meta Business Suite y copia su etiqueta <strong>ad_id.</strong> Oken encontrará la campaña y el anuncio por ese identificador.</p><form id="acq-label-form" class="acq-config"><label>Etiqueta del anuncio<input id="acq-label-id" class="input-premium" placeholder="ad_id.…" autocomplete="off" required value="'+(ids.length===1?'ad_id.'+escx(ids[0]):'')+'"></label><div id="acq-label-preview" class="acq-note" aria-live="polite"></div>'+(sale?'<label class="acq-marketing-origin"><input type="checkbox" required> Confirmo que esta etiqueta corresponde a esta venta.</label>':'<p class="acq-note">Se reutilizará cuando registres una venta de marketing de este cliente. No modifica las facturas anteriores.</p>')+'<button type="submit" class="secondary-action acq-primary">Guardar vínculo</button><button type="button" id="acq-label-cancel" class="secondary-action">Volver</button></form></div></div>','max-w-md');
   const form=$id('acq-label-form'),input=$id('acq-label-id'),preview=$id('acq-label-preview');
   const paint=()=>{const m=labelMatch(input.value);preview.textContent=m?m.campaign.nombre+' · '+m.ad.nombre:input.value.trim()?'Anuncio no encontrado en las campañas sincronizadas.':'';return m};
   input.addEventListener('input',paint);paint();$id('acq-label-cancel').onclick=back;
   form.onsubmit=async e=>{
     e.preventDefault();const button=form.querySelector('button[type="submit"]');button.disabled=true;
     let m=paint();if(!m&&OkenMeta.refresh){try{await OkenMeta.refresh(true);m=paint()}catch{}}
     if($id('acq-label-form')!==form)return;
     if(!m){button.disabled=false;return showToast('No se encontró ese anuncio en Meta. Comprueba la etiqueta.','error')}
     const live=(state.clientes||[]).find(c=>c.id===clientId);if(!live||phone(live.telefono)!==p||(state.clientes||[]).filter(c=>phone(c.telefono)===p).length!==1){button.disabled=false;return showToast('El cliente cambió. Vuelve a abrirlo.','error')}
     const old=live.metaInbox,previous=old?.source==='meta_business_suite_inbox'&&phone(old.phone)===p&&Array.isArray(old.adIds)?old.adIds.map(String):[];
     const unique=[...new Set([...previous.filter(x=>/^\d{1,32}$/.test(x)),m.metaAd])];
     if(!sale&&unique.length!==1){button.disabled=false;return showToast('El contacto tiene varios anuncios. Selecciona campaña y anuncio en Manual para esta venta.','error')}
     const target=sale?(state.ventas||[]).find(v=>String(v.id)===String(sale.id)&&v.clienteId===clientId):null;
     if(sale&&(!target||verificada(target)||target.campanaId||target.anuncioId)){button.disabled=false;return showToast('El origen de la factura cambió.','error')}
     const before=target?{...target}:null;
     live.metaInbox={...(old||{}),source:'meta_business_suite_inbox',phone:p,adIds:unique,checkedAt:unique.length===1&&previous.includes(m.metaAd)&&Number.isFinite(Date.parse(old?.checkedAt))?old.checkedAt:new Date().toISOString()};
     if(target){marcar(target,true);target.acqModo='auto';target.campanaId=m.campaign.id;target.anuncioId=m.ad.id;target.adquisicion={tipo:'registrada',fuente:'meta_business_suite_inbox',metaAd:m.metaAd,campanaId:m.campaign.id,anuncioId:m.ad.id,clienteId:clientId};}
     if(!persistir()){if(old===undefined)delete live.metaInbox;else live.metaInbox=old;if(target){Object.keys(target).forEach(k=>delete target[k]);Object.assign(target,before)}button.disabled=false;return showToast('No se pudo guardar el vínculo.','error')}
     window.OkenIntel?.invalidar();window.dispatchEvent(new Event('oken-acq-origin'));if($id('view-campanas')?.classList.contains('active'))renderCampanas();showToast('Campaña y anuncio identificados.');back();
   };
 }
 function capturar(v){
   if(!eligible())return v;
   if(v.acqModo==='manual'){const ref=resolver(v);if(ref)v.adquisicion=ref;return v;}
   try{if(!(state.ventas||[]).some(x=>x.id===v.id)){const p=phone((state.clientes||[]).find(c=>c.id===v.clienteId)?.telefono);if(p&&(state.clientes||[]).filter(c=>phone(c.telefono)===p).length===1)v.acqPhone=p;}
   const a=resolver(v)||inboxAttribution(v);if(a){v.adquisicion=a;v.campanaId=a.campanaId;v.anuncioId=a.anuncioId}}catch{/* No evidence: never interrupt the sale. */}
   return v;
 }
 function atribuirVista(v){try{const a=resolver(v);return a?{...v,campanaId:a.campanaId,anuncioId:a.anuncioId,adquisicion:a}:v}catch{return v}}
 const db=()=>Nube.cliente();
 async function identity(){const {data,error}=await db().auth.getSession();if(error||!data?.session?.user?.id)throw Error('Inicia sesión en Oken.');return {key:data.session.user.id+'|'+LS_KEY,session:data.session}}
 async function identidadVigente(){const ident=await identity();if(scope!==ident.key)reset(ident.key)}
 function reset(key){scope=key;version++;events=[];links=new Map();byPhone=new Map();searchedPhones=new Set();lookupBusy=new Map();loaded=false;last=0;data=[];coverage=[];statuses=[];cfg=null;cfgChecked=false;connection=null;connectionChecked=false;diagnostic=null;conversion=null;datasets.clear();datasetErrors.clear();error=''}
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
      if(force||!connectionChecked||!connection?.lastReceived)await getConfig().catch(()=>{});
      if(force)try{await api('reconcile')}catch{/* background retry remains active */}
      const [rows,durable]=await Promise.all([list('oken_acq_events',EVENTO,['occurred_at','event_id']),list('oken_acq_sale_links','sale_id,client_id,event_id,meta_ad_id,meta_campaign_id,order_at,referred_at,first_contact_at',['sale_id'])]);
      if(scope!==ident.key||scope!==(await identity()).key)return;
      const index=new Map();
      for(const e of rows){if(e.channel!=='WhatsApp')continue;const p=clave(e);if(!p)continue;if(!index.has(p))index.set(p,[]);index.get(p).push(e)}
      const changed=!loaded||rows.length!==events.length||rows.at(-1)?.event_id!==events.at(-1)?.event_id||durable.length!==links.size||durable.some(l=>links.get(l.sale_id)?.event_id!==l.event_id);
      events=rows;links=new Map(durable.map(l=>[l.sale_id,l]));byPhone=index;loaded=true;last=Date.now();error='';
      if(changed){window.OkenIntel?.invalidar();if($id('view-campanas')?.classList.contains('active'))renderCampanas();if($id('meta-mobile-content')&&!$id('modal-generico')?.classList.contains('hidden'))OkenMeta.pintarMovil();if(active()&&!loading)paint();}
    }catch(e){error=e.message||'No se pudo actualizar la atribución.'}
   })();try{await busy}finally{busy=null;window.dispatchEvent(new Event('oken-acq-origin'));}
 }
 async function lookupClient(clientId){
   if(!eligible())return;
   const clients=state.clientes||[],p=phone(clients.find(c=>c.id===clientId)?.telefono);
   if(!p||clients.filter(c=>phone(c.telefono)===p).length!==1)return;
   let ident;try{ident=await identity();if(scope!==ident.key)reset(ident.key)}catch{return}
   if(lookupBusy.has(p))return lookupBusy.get(p);
   const aliases=[p];if(/^1(809|829|849)\d{7}$/.test(p))aliases.push(p.slice(1));
   const job=(async()=>{try{
     const [rows]=await Promise.all([list('oken_acq_events',EVENTO,['occurred_at','event_id'],q=>q.eq('channel','WhatsApp').in('contact_ref',aliases)),!connectionChecked?getConfig().catch(()=>{}):Promise.resolve()]);
     if(scope!==ident.key||scope!==(await identity()).key)return;
     byPhone.set(p,rows);searchedPhones.add(p);
   }catch{/* Keep existing evidence on connection failure. */}finally{if(scope===ident.key){lookupBusy.delete(p);window.dispatchEvent(new Event('oken-acq-origin'));}}})();
   lookupBusy.set(p,job);window.dispatchEvent(new Event('oken-acq-origin'));return job;
 }
 // Cliente nuevo: quién escribió por WhatsApp en los últimos 7 días y aún no está registrado; al escribir el número, los que coinciden de cualquier fecha.
 // Un toque llena el teléfono; no crea ni enlaza nada por sí solo.
 // Quien usa nombre de usuario puede llegar sin teléfono: entonces su clave es el identificador que da Meta.
 const clave=e=>phone(e.contact_ref)||(e.contact_user_id&&e.contact_user_id===e.contact_ref?e.contact_ref:'');
 const claves=(p,ev)=>[p,...new Set(ev.map(e=>e.contact_user_id).filter(Boolean))];
 const claveCliente=c=>[phone(telefonoLimpio(c.telefono)),c.waUserId].filter(Boolean);
 const nombreContacto=c=>[/^\d+$/.test(c.p)?telefonoTexto(c.p):'',c.usuario?'@'+c.usuario:''].filter(Boolean).join(' · ')||'Contacto sin teléfono';
 const origenContacto=c=>(c.llamo?'Llamó':c.ad||'Sin anuncio');
 function contactosNuevos(digitos='',max=5,sinTelefono=false){
   if(!eligible()||scope!==String(Nube.leer(Nube.UID))+'|'+LS_KEY)return [];
   const known=new Set((state.clientes||[]).flatMap(claveCliente)),min=digitos?0:Date.now()-DAYS*D;
   return [...byPhone].filter(([p,ev])=>(sinTelefono||/^\d+$/.test(p))&&!claves(p,ev).some(k=>known.has(k))&&p.includes(digitos)&&(digitos||!descartado(p,ev))).map(([p,ev])=>{
     const recent=ev.filter(e=>Date.parse(e.occurred_at)>=min).sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at)),ref=recent.find(e=>e.event_kind==='ad_referral'&&e.ad_id);
     return recent.length?{p,usuario:[...ev].sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at)).find(e=>e.contact_username)?.contact_username||'',t:Date.parse((ref||recent[0]).occurred_at),ad:ref?OkenMeta.anuncios().find(a=>String(a.metaId)===String(ref.ad_id))?.nombre||'ID '+ref.ad_id:'',llamo:!ref&&recent[0].event_kind==='call'}:null;
   }).filter(Boolean).sort((a,b)=>!!b.ad-!!a.ad||b.t-a.t).slice(0,max);
 }
 const telefonoTexto=p=>/^1\d{10}$/.test(p)?p.slice(1,4)+'-'+p.slice(4,7)+'-'+p.slice(7):'+'+p;
 const cuando=t=>new Intl.DateTimeFormat('es-DO',{timeZone:'America/Santo_Domingo',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(t);
 // Último mensaje guardado de un teléfono; si alguno trajo anuncio, ese es el que cuenta.
 function origenTelefono(p){
   if(!p||!eligible()||scope!==String(Nube.leer(Nube.UID))+'|'+LS_KEY)return '';
   const ev=[...(byPhone.get(p)||[])].sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at)),ref=ev.find(e=>e.event_kind==='ad_referral'&&e.ad_id),e=ref||ev[0];if(!e)return '';
   return (e.event_kind==='call'?'Llamó':'Escribió')+' por WhatsApp el '+cuando(Date.parse(e.occurred_at))+(e.event_kind==='call'?'':ref?' desde el anuncio «'+(OkenMeta.anuncios().find(a=>String(a.metaId)===String(ref.ad_id))?.nombre||'ID '+ref.ad_id)+'»':' · sin anuncio');
 }
 // Aviso bajo el teléfono del cliente: repetido, mal escrito o reconocido. Solo informa; no impide guardar.
 // Con coincidencias a la vista no se avisa: el texto movería la lista bajo el dedo y se perdería el toque.
 function avisoTelefono(input,terminado){
   const aviso=input.closest('form,.mv-nuevo')?.querySelector('[data-acq-aviso]');if(!aviso)return;
   const raw=telefonoLimpio(input.value),p=phone(raw),id=input.id==='crm-telefono'?$id('crm-id')?.value:'';
   const otro=p&&(state.clientes||[]).find(c=>c.id!==id&&phone(c.telefono)===p);
   const texto=!eligible()||!raw?'':otro?'Este número ya es de '+otro.nombre+'. Si se repite, no se podrá identificar el anuncio.':p?origenTelefono(p):terminado&&!contactosNuevos(raw.replace(/\D/g,'')).length?'Revisa el número: 10 dígitos, o con código de país si no es dominicano.':'';
   aviso.textContent=texto;aviso.hidden=!texto;aviso.classList.toggle('is-alerta',!!texto&&(!!otro||!p));
 }
 const conAnuncio=p=>(byPhone.get(p)||[]).some(e=>e.event_kind==='ad_referral'&&e.ad_id);
 const etiquetas=(c,p)=>c?.metaInbox?.source==='meta_business_suite_inbox'&&phone(c.metaInbox.phone)===p&&Array.isArray(c.metaInbox.adIds)?[...new Set(c.metaInbox.adIds.map(String).filter(x=>/^\d{1,32}$/.test(x)))]:[];
 // Meta etiqueta el contacto en su bandeja aunque el mensaje llegue sin anuncio: aquí se pega esa etiqueta.
 function campoEtiqueta(input){
   const host=input.closest('form,.mv-nuevo')?.querySelector('[data-acq-etiqueta]');if(!host)return;
   const p=phone(telefonoLimpio(input.value)),ver=eligible()&&!!p&&!conAnuncio(p);host.hidden=!ver;if(!ver||host.firstChild)return;
   const ids=input.id==='crm-telefono'?etiquetas((state.clientes||[]).find(c=>c.id===$id('crm-id')?.value),p):[];
   host.innerHTML='<label>Etiqueta de Meta (opcional)<input class="input-premium mv-campo" data-nc-etiqueta placeholder="ad_id.…" autocomplete="off" value="'+(ids.length===1?'ad_id.'+ids[0]:'')+'"></label><p class="acq-tel-aviso" role="status"></p>';avisoEtiqueta(host);
 }
 function avisoEtiqueta(host){const x=host.querySelector('input').value,m=labelMatch(x);host.querySelector('p').textContent=m?m.campaign.nombre+' · '+m.ad.nombre:x.trim()?'No encuentro ese anuncio en tus campañas.':'Cópiala de la conversación en Meta Business Suite.'}
 document.addEventListener('input',e=>{const h=e.target.matches?.('[data-nc-etiqueta]')&&e.target.closest('[data-acq-etiqueta]');if(h)avisoEtiqueta(h)});
 // Devuelve lo que se guarda en el cliente; null si la etiqueta escrita no corresponde a un anuncio.
 function etiquetaCliente(texto,telefono,cliente){
   const p=phone(telefono);if(!String(texto||'').trim()||!p||!eligible())return {};
   const m=labelMatch(texto);if(!m)return null;
   const previas=etiquetas(cliente,p);if(previas.includes(m.metaAd))return {};
   return {metaInbox:{source:'meta_business_suite_inbox',phone:p,adIds:previas.length>1?[...previas,m.metaAd]:[m.metaAd],checkedAt:new Date().toISOString()}};
 }
 for(const n of ['input','change'])document.addEventListener(n,e=>{if(e.target.matches?.('#crm-telefono,[data-nc="tel"]')){avisoTelefono(e.target,n==='change');if(n==='input')pintarContactos();campoEtiqueta(e.target)}});
 function pintarContactos(){
   document.querySelectorAll('[data-acq-cliente]').forEach(h=>{const c=(state.clientes||[]).find(c=>c.id===h.dataset.acqCliente),p=phone(c?.telefono),ids=conAnuncio(p)?[]:etiquetas(c,p),t=[origenTelefono(p),ids.length&&eligible()?'Etiqueta de Meta: '+ids.map(i=>labelMatch(i)?.ad.nombre||'ID '+i).join(' · '):''].filter(Boolean).join(' · ');h.textContent=t;h.hidden=!t});
   document.querySelectorAll('#crm-telefono,[data-nc="tel"]').forEach(x=>{avisoTelefono(x,document.activeElement!==x);campoEtiqueta(x)});
   document.querySelectorAll('[data-acq-temporales]').forEach(h=>{const t=temporalesHTML();if(h.innerHTML!==t)h.innerHTML=t;h.hidden=!t});
   const hosts=document.querySelectorAll('[data-acq-contactos]');if(!hosts.length)return;
   hosts.forEach(h=>{
     const escrito=h.closest('form,.mv-nuevo')?.querySelector('#crm-telefono,[data-nc="tel"]')?.value||'',digitos=escrito.replace(/\D/g,''),list=contactosNuevos(digitos);
     const html=list.length?'<p>'+(digitos?'Números que coinciden':'Te contactaron por WhatsApp')+'</p>'+list.map(c=>'<button type="button" data-acq-tel="'+c.p+'" aria-pressed="'+(phone(telefonoLimpio(escrito))===c.p)+'"><strong>'+telefonoTexto(c.p)+'</strong><small>'+escx((c.usuario?'@'+c.usuario+' · ':'')+cuando(c.t))+' · '+escx(origenContacto(c))+'</small></button>').join(''):'';
     if(h.innerHTML!==html)h.innerHTML=html;h.hidden=!list.length;
   });
 }
 /* Agenda · contactos temporales: quien escribe y aún no es cliente aparece solo. «Compró» lo hace cliente, «Pendiente» lo pasa a
    seguimiento y el resto desaparece al descartarlo o a los 7 días. Descartar solo lo oculta; si vuelve por un anuncio, reaparece. */
 const ultimo=ev=>Math.max(...ev.map(e=>Date.parse(e.occurred_at)));
 function descartado(p,ev){return claves(p,ev).some(k=>Number(state.waDescartados?.[k]||0)>=ultimo(ev))}
 function temporales(){
   if(!eligible())return [];
   const enAgenda=new Map();for(const c of state.agendaContactos||[])for(const p of claveCliente(c)){enAgenda.set(p,c.estado!=='Contactado'?Infinity:Math.max(enAgenda.get(p)||0,Date.parse(c.contactadoEn||c.creadoEn)||0))}
   return contactosNuevos('',Infinity,true).filter(c=>{const ev=byPhone.get(c.p);return !claves(c.p,ev).some(k=>enAgenda.get(k)>=ultimo(ev))}).sort((a,b)=>b.t-a.t);
 }
 /* Buscador de Nuevos: filtra por número, nombre o anuncio sin volver a dibujar, para no perder el teclado. */
 let buscado='';
 const llano=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const coincide=c=>{const q=llano(buscado).trim();if(!q)return true;const digitos=q.replace(/\D/g,'');return llano(nombreContacto(c)+' '+(c.usuario||'')+' '+origenContacto(c)).includes(q)||(!!digitos&&!/[a-z]/.test(q)&&c.p.includes(digitos));};
 const buscador=()=>{const n=temporales().length;if(!n){buscado='';return '';}
   return '<div class="acq-barra"><input type="search" class="acq-buscar" data-acq-buscar value="'+escx(buscado)+'" placeholder="Buscar" aria-label="Buscar en Nuevos por número o anuncio" autocomplete="off">'+(n>1?'<button type="button" class="acq-limpiar" data-acq-decidir="todos">'+trazo(ICONO.descartar)+'Limpiar todos</button>':'')+'</div>';};
 document.addEventListener('input',e=>{if(!e.target.matches?.('[data-acq-buscar]'))return;buscado=e.target.value;const lista=temporales();
   document.querySelectorAll('[data-acq-temporales],.acq-temporales').forEach(h=>{let n=0;h.querySelectorAll('.acq-temp').forEach(a=>{const c=lista.find(x=>x.p===a.dataset.tel),ok=!!c&&coincide(c);a.hidden=!ok;if(ok)n++;});const vacio=h.querySelector('.acq-sin');if(vacio)vacio.hidden=n>0;});});
 /* Negocio principal: una línea por contacto, con iconos. */
 const trazo=d=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+d.map(x=>'<path d="'+x+'"></path>').join('')+'</svg>';
 const ICONO={compro:['M2 2h2l2.7 12.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 1.9-1.6L22 7H5.1','M8 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z','M19 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z'],pendiente:['M21 11.500a8.500 8.500 0 0 1-12.600 7.400L3 21l2.100-5.400A8.500 8.500 0 1 1 21 11.500Z'],descartar:['M3 6h18','M8 6V4h8v2','M19 6l-1 14H6L5 6','M10 11v5','M14 11v5']};
 const boton=(accion,texto)=>'<button type="button" data-acq-decidir="'+accion+'" aria-label="'+texto+'" title="'+texto+'">'+trazo(ICONO[accion])+'</button>';
 const temporalesSimples=list=>list.map(c=>'<article class="acq-temp acq-simple" data-tel="'+c.p+'"'+(coincide(c)?'':' hidden=""')+'><div class="acq-temp-quien">'+(/^\d+$/.test(c.p)?'<a href="https://wa.me/'+c.p+'" target="_blank" rel="noopener" title="Abrir chat de WhatsApp"><strong>'+escx(nombreContacto(c))+'</strong></a>':'<strong>'+escx(nombreContacto(c))+'</strong>')+'<small title="'+escx(origenContacto(c))+'">'+escx(cuando(c.t))+' · '+escx(origenContacto(c))+'</small></div><div class="acq-temp-acciones">'+boton('compro','Compró')+boton('pendiente','Dejar pendiente')+boton('descartar','Descartar')+'</div></article>').join('')+'<p class="acq-sin"'+(list.some(coincide)?' hidden=""':'')+'>Sin coincidencias.</p>';
 function temporalesHTML(){
   const list=temporales();if(!list.length)return '';
   if(businessTemplate!=='liquor')return temporalesSimples(list);
   return '<div class="acq-temp-head"><strong>Nuevos de WhatsApp · '+list.length+'</strong>'+(list.length>1?'<button type="button" class="acq-link" data-acq-decidir="todos">Descartar todos</button>':'')+'</div><p class="acq-note">Se quitan solos a los 7 días.</p>'+list.map(c=>'<article class="acq-temp" data-tel="'+c.p+'"><div class="acq-temp-quien"><div><strong>'+escx(nombreContacto(c))+'</strong><small>'+escx(cuando(c.t))+' · '+escx(origenContacto(c))+(/^\d+$/.test(c.p)?'':' · Sin teléfono: respóndele desde WhatsApp')+'</small></div>'+(/^\d+$/.test(c.p)?'<a href="https://wa.me/'+c.p+'" target="_blank" rel="noopener">Abrir chat</a>':'')+'</div><div class="acq-temp-acciones"><button type="button" class="is-main" data-acq-decidir="compro">Compró</button><button type="button" data-acq-decidir="pendiente">Pendiente</button><button type="button" data-acq-decidir="descartar">Descartar</button></div></article>').join('');
 }
 let compra='';
 function avisarTemporales(){pintarContactos();renderAgenda();window.dispatchEvent(new Event('oken-temporales'))}
 /* Negocio principal: antes de pasarlo a «Por contactar» se elige el día en que se le va a escribir. */
 function programar(p){
   const c=temporales().find(x=>x.p===p);if(!c)return avisarTemporales();
   const tel=/^\d+$/.test(p),hoy=hoyISO(),manana=sumarDias(hoy,1),dias=[['Hoy',hoy],['Mañana',manana],['En 3 días',sumarDias(hoy,3)],['En 1 semana',sumarDias(hoy,7)]];
   abrirModal('¿Cuándo le escribes?',`<form id="acq-programar" class="space-y-3"><label class="block text-xs font-bold text-slate-500">Nombre<input id="acq-p-nombre" class="input-premium" maxlength="150" required value="${escx(tel?'WhatsApp '+telefonoTexto(p):nombreContacto(c))}"></label><div class="acq-dias" role="group" aria-label="Día">${dias.map(([t,f])=>`<button type="button" data-acq-dia="${f}" aria-pressed="${f===manana}">${t}</button>`).join('')}</div><div class="grid grid-cols-2 gap-3"><label class="text-xs font-bold text-slate-500">Día<input id="acq-p-fecha" type="date" class="input-premium" required min="${hoy}" value="${manana}"></label><label class="text-xs font-bold text-slate-500">Hora (opcional)<input id="acq-p-hora" type="time" class="input-premium"></label></div><label class="block text-xs font-bold text-slate-500">Nota<input id="acq-p-nota" class="input-premium" maxlength="300" value="${escx(c.ad?'Anuncio: '+c.ad:c.llamo?'Llamó por WhatsApp':'Escribió por WhatsApp')}"></label><button type="submit" class="w-full bg-slate-900 text-white py-3 rounded-2xl font-black">Guardar en Por contactar</button></form>`);
   const form=$id('acq-programar'),fecha=$id('acq-p-fecha'),marcar=()=>form.querySelectorAll('[data-acq-dia]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.acqDia===fecha.value));
   form.addEventListener('click',e=>{const b=e.target.closest('[data-acq-dia]');if(b){fecha.value=b.dataset.acqDia;marcar();}});fecha.addEventListener('input',marcar);
   form.addEventListener('submit',e=>{e.preventDefault();pasarAPendientes(p,c,{nombre:$id('acq-p-nombre').value.trim(),fecha:fecha.value,hora:$id('acq-p-hora').value,nota:$id('acq-p-nota').value.trim()});});
 }
 function pasarAPendientes(p,c,datos){
   if(!datos.nombre||!datos.fecha)return showToast('Falta el nombre o el día.','error');
   const antes=state.agendaContactos,ahora=new Date().toISOString(),tel=/^\d+$/.test(p),id=uid('SEG-');
   state.agendaContactos=[...agendaContactos(),{id,clienteId:null,...datos,telefono:tel?telefonoTexto(p):'',...(tel?{}:{waUserId:p}),estado:'Por contactar',resultado:'En seguimiento',creadoEn:ahora,contactadoEn:null,contactadoFecha:null,historial:[{estado:'Por contactar',fecha:ahora}]}];
   if(!persistir()){state.agendaContactos=antes;return showToast('No se pudo guardar. Inténtalo de nuevo.','error')}
   cerrarModal();avisarTemporales();window.dispatchEvent(new CustomEvent('oken-ver-seguimiento',{detail:id}));
   showToast('Quedó en Por contactar para '+(datos.fecha===hoyISO()?'hoy':datos.fecha===sumarDias(hoyISO(),1)?'mañana':'el '+datos.fecha.split('-').reverse().join('/'))+'.');
 }
 function olvidar(c){const t=Date.now();state.waDescartados={...(state.waDescartados||{}),...Object.fromEntries(claveCliente(c).map(k=>[k,t]))};}
 function decidir(accion,p){
   if(!eligible())return;
   if(accion==='pendiente'&&businessTemplate!=='liquor')return programar(p);
   if(accion==='compro'){const c=temporales().find(x=>x.p===p),tel=/^\d+$/.test(p);compra=p;abrirModalCRM();if(tel)$id('crm-telefono').value=telefonoTexto(p);else $id('crm-telefono').dataset.waUserId=p;if(c?.usuario)$id('crm-telefono').dataset.waUsername=c.usuario;contactos();$id('crm-nombre').focus();return}
   const actual=temporales(),c=actual.find(x=>x.p===p);if(accion!=='todos'&&!c)return avisarTemporales();
   if(accion==='todos'&&!confirm('¿Descartar los '+actual.length+' contactos nuevos? Los pendientes y los clientes no se tocan.'))return;
   const antesD=state.waDescartados,antesA=state.agendaContactos;
   if(accion==='pendiente'){
     const ahora=new Date().toISOString();
     state.agendaContactos=[...agendaContactos(),{id:uid('SEG-'),clienteId:null,nombre:/^\d+$/.test(p)?'WhatsApp '+telefonoTexto(p):nombreContacto(c),telefono:/^\d+$/.test(p)?telefonoTexto(p):'',...(/^\d+$/.test(p)?{}:{waUserId:p}),fecha:hoyISO(),hora:'',nota:c.ad?'Anuncio: '+c.ad:c.llamo?'Llamó por WhatsApp':'Escribió por WhatsApp',estado:'Por contactar',resultado:'En seguimiento',creadoEn:ahora,contactadoEn:null,contactadoFecha:null,historial:[{estado:'Por contactar',fecha:ahora}]}];
   }else{
     const min=Date.now()-(DAYS+1)*D,quitar=accion==='todos'?actual.map(x=>x.p):[p];
     state.waDescartados={...Object.fromEntries(Object.entries(antesD||{}).filter(([,t])=>t>min)),...Object.fromEntries(quitar.map(x=>[x,Date.now()]))};
   }
   if(!persistir()){state.waDescartados=antesD;state.agendaContactos=antesA;return showToast('No se pudo guardar. Inténtalo de nuevo.','error')}
   avisarTemporales();showToast(accion==='pendiente'?'Pasó a tus pendientes.':accion==='todos'?'Contactos descartados.':'Contacto descartado.');
 }
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-acq-decidir]');if(b)decidir(b.dataset.acqDecidir,b.closest('.acq-temp')?.dataset.tel||'')});
 // Identificador y usuario de WhatsApp del contacto que se está registrando con «Compró».
 const datosWhatsapp=input=>({...(input?.dataset.waUserId?{waUserId:input.dataset.waUserId}:{}),...(input?.dataset.waUsername?{waUsername:input.dataset.waUsername}:{})});
 // Al guardar un cliente, su seguimiento pendiente queda a su nombre; si venía de «Compró», se pasa a vender con él elegido.
 function vincularSeguimiento(c){const suyas=claveCliente(c);for(const s of state.agendaContactos||[])if(!s.clienteId&&claveCliente(s).some(k=>suyas.includes(k))){s.clienteId=c.id;s.nombre=c.nombre}}
 function clienteGuardado(c){const ir=!!compra&&claveCliente(c).includes(compra);compra='';if(ir)window.dispatchEvent(new CustomEvent('oken-compro',{detail:c.id}));window.dispatchEvent(new Event('oken-temporales'))}
 window.addEventListener('oken-compro',e=>{if(!patrimonioEscritorio()||document.documentElement.classList.contains('movil'))return;navigate('ventas');renderPosClienteSelect();$id('vent-cliente').value=e.detail;posSelectClient()});
 const coinciden=digitos=>contactosNuevos(digitos).map(c=>({tel:telefonoTexto(c.p),detalle:(c.usuario?'@'+c.usuario+' · ':'')+cuando(c.t)+' · '+origenContacto(c)}));
 function contactos(){pintarContactos();refresh();}
 for(const n of ['oken-acq-origin','oken-finanzas-actualizadas'])window.addEventListener(n,pintarContactos);
 document.addEventListener('click',e=>{
   const b=e.target.closest?.('[data-acq-tel]'),input=b?.closest('form,.mv-nuevo')?.querySelector('#crm-telefono,[data-nc="tel"]');if(!input)return;
   const nombre=b.closest('form,.mv-nuevo').querySelector('#crm-nombre,[data-nc="nombre"]');
   input.value=telefonoTexto(b.dataset.acqTel);input.dispatchEvent(new Event('input',{bubbles:true}));
   if(nombre&&!nombre.value.trim())nombre.focus();
 });
 const inPeriod=(x,r)=>!r||date(x)>=r.from&&date(x)<=r.to;
 function confirmed(r){return ventasContables().filter(v=>inPeriod(v.fecha,r)).map(v=>({v,a:resolver(v)}))}
 function contactMetrics(r){const matching=events.filter(e=>e.event_kind!=='call'&&inPeriod(dayAt(e.occurred_at),r)),groups=new Map(),unique=new Map(),clients=state.clientes||[];
   for(const e of matching){const key=e.channel+'|'+e.asset_id+'|'+e.contact_ref;if(!unique.has(key))unique.set(key,e);if(e.event_kind!=='ad_referral')continue;if(!groups.has(e.channel))groups.set(e.channel,new Set());groups.get(e.channel).add(key)}
   const matched=[...unique.values()].filter(e=>e.channel==='WhatsApp'&&phone(e.contact_ref)&&clients.filter(c=>phone(c.telefono)===phone(e.contact_ref)).length===1).length;
   return {contacts:unique.size,matched,adContacts:[...groups.values()].reduce((a,s)=>a+s.size,0),groups};
 }
 function facts(r=OkenMeta.rango(),filter=true){
   const all=confirmed(r),selected=filter?all.filter(x=>(!campaign||x.a?.campanaId===campaign)&&(!ad||x.a?.anuncioId===ad)):all;
   const verified=selected.filter(x=>x.a?.tipo==='verificada'),registered=selected.filter(x=>x.a?.tipo==='registrada'),unattributed=selected.filter(x=>!x.a),pendingMarketing=unattributed.filter(x=>declarada(x.v));
   const gastos=OkenMeta.datos(r).filter(x=>!filter||(!campaign||x.campanaId===campaign)&&(!ad||x.anuncioId===ad));
   const income=xs=>sum(xs,x=>ventaIngreso(x.v));
   return {all:selected,verified,registered,unattributed,pendingMarketing,gastos,ingresos:income(selected),verifiedIncome:income(verified),registeredIncome:income(registered),unattributedIncome:income(unattributed),spend:sum(gastos,costoCampana),messages:sum(gastos,x=>x.mensajes),...contactMetrics(r)};
 }
 function advice(f){
   if(!loaded)return 'Esperando la lectura de referencias de mensajería.';
   if(f.verified.length<5){const a=f.verified.length+f.registered.length;return (f.messages?f.messages+' conversaciones publicitarias registradas por Meta. ':'')+(a?a+' ventas con origen registrado o verificado. ':'')+(!events.length?'La identificación automática espera referencias de mensajería. ':'')+'Con '+f.verified.length+' ventas verificadas'+(f.unattributed.length?' y '+f.unattributed.length+' sin atribución':'')+', aún no hay evidencia suficiente para comparar conversiones ni recomendar cambios de presupuesto.';}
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
 const api=(accion,body)=>OkenMeta.pedir('oken-acquisition',accion,body);
 function active(){return !!$id('acq-root')&&!$id('modal-generico')?.classList.contains('hidden')}
 function effectiveRange(){return range||{from:cfg?.start_date||'0001-01-01',to:hoyISO()}}
 async function queryDimension(current,r){
   const [d,c,s]=await Promise.all([list('oken_acq_dimensions','day,ad_id,dimension,bucket,label,spend,messages',['day','ad_id','bucket'],q=>q.eq('dimension',current).gte('day',r.from).lte('day',r.to)),list('oken_acq_coverage','day',['day'],q=>q.eq('dimension',current).gte('day',r.from).lte('day',r.to)),list('oken_acq_status','dimension,status,last_attempt,detail',['dimension'],q=>q.eq('dimension',current))]);
   return {data:d,coverage:c,statuses:s};
 }
 async function loadDimension(force=false){
   if(view!=='overview'&&!agg.has(view))return;
   const wanted=view==='overview'||enMovil()&&view==='demographic'?['placement','demographic']:[dimensionKey(view)],run=++version,r=effectiveRange(),cacheKey=k=>k+'|'+r.from+'|'+r.to;
   const missing=wanted.filter(k=>force||!datasets.has(cacheKey(k)));
   if(force)for(const k of wanted){datasets.delete(cacheKey(k));datasetErrors.delete(cacheKey(k))}
   loading=missing.length>0;
   if(view!=='overview'){const previous=datasets.get(cacheKey(wanted[0]));data=previous?.data||[];coverage=previous?.coverage||[];statuses=previous?.statuses||[]}
   paint();
   await Promise.all(missing.map(async k=>{
     try{const result=await queryDimension(k,r);if(run!==version)return;datasets.set(cacheKey(k),result);datasetErrors.delete(cacheKey(k))}
     catch(e){if(run===version)datasetErrors.set(cacheKey(k),e.message||'Desglose no disponible')}
   }));
   if(run!==version)return;
   if(view!=='overview'){const result=datasets.get(cacheKey(wanted[0]));data=result?.data||[];coverage=result?.coverage||[];statuses=result?.statuses||[]}
   loading=false;paint();
 }
 function dataset(k){const r=effectiveRange(),id=k+'|'+r.from+'|'+r.to;return datasets.get(id)||{data:[],coverage:[],statuses:[],error:datasetErrors.get(id)||'',missing:true}}
 function periodRange(p){if(p==='ALL')return null;if(!/^\d{4}-\d{2}$/.test(p)||p>hoyISO().slice(0,7))return range;const [y,m]=p.split('-').map(Number);if(m<1||m>12)return range;const last=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);return {from:p+'-01',to:[last,hoyISO()].sort()[0]}}
 function months(){const list=new Set([hoyISO().slice(0,7),...(OkenMeta.datos(null)||[]).map(x=>date(x.fecha).slice(0,7)),...ventasContables().map(x=>date(x.fecha).slice(0,7))]);if(period&&period!=='ALL')list.add(period);return [...list].filter(x=>/^\d{4}-\d{2}$/.test(x)&&x<=hoyISO().slice(0,7)).sort().reverse()}
 function monthName(m){try{return new Intl.DateTimeFormat('es-DO',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T12:00:00Z')).replace(/^./,x=>x.toUpperCase())}catch{return m}}
 function setPeriod(p){if(p!=='ALL'&&!months().includes(p))return;period=p;range=periodRange(p);campaign='';ad='';version++;loading=false;if(view==='overview'||agg.has(view))loadDimension();else paint()}
 function coverageInfo(){const r=effectiveRange(),c=OkenMeta.liquidacionContexto?.(),all=c?.covered?[...c.covered].filter(d=>d>=r.from&&d<=r.to):[];return {known:all.length>0,days:all.length,ready:!!c?.ready}}
 function knownNum(n){return new Intl.NumberFormat('es-DO').format(n)}
 function pct(n,total){return total>0?(n/total*100).toFixed(2)+'%':'—'}
 function nativeMoney(v){return (cfg?.currency==='USD'?'US$ ':cfg?.currency==='DOP'?'RD$ ':'')+formatMoney(v)}
 function groupDimension(rows,mode){
   const ids=new Set(OkenMeta.anuncios().filter(a=>(!campaign||a.campanaId===campaign)&&(!ad||a.id===ad)).map(a=>String(a.metaId))),groups=new Map();
   for(const x of rows){if((campaign||ad)&&!ids.has(String(x.ad_id)))continue;const parts=String(x.bucket||'unknown').split('|'),key=mode==='platform'||mode==='age'?parts[0]:mode==='gender'?parts[1]||'unknown':parts.join('|'),g=groups.get(key)||{key,label:key.split('|').map(label).join(' · '),spend:0,messages:0,known:0,missing:0};g.spend+=n(x.spend);if(x.messages==null)g.missing++;else{g.messages+=n(x.messages);g.known++}groups.set(key,g)}
   return [...groups.values()].sort((a,b)=>b.spend-a.spend);
 }
 const reported=g=>g.known?(g.missing?'≥ ':'')+knownNum(g.messages):'—';
 function coverageNote(ds){const r=effectiveRange(),from=cfg?.start_date&&cfg.start_date>r.from?cfg.start_date:r.from,days=Math.max(0,Math.round((Date.parse(r.to)-Date.parse(from))/D)+1);return ds.coverage.length+(days<100000?' de '+days:'')+' días sincronizados'+(ds.statuses[0]?.status==='error'?' · Último intento con error':'')}
 function cohort(){
   const ids=new Set(OkenMeta.anuncios().filter(a=>(!campaign||a.campanaId===campaign)&&(!ad||a.id===ad)).map(a=>String(a.metaId))),es=events.filter(e=>e.channel==='WhatsApp'&&e.event_kind==='ad_referral'&&inPeriod(dayAt(e.occurred_at),range)&&((!campaign&&!ad)||ids.has(String(e.ad_id))));
   const key=e=>e.asset_id+'|'+e.contact_ref,contacts=new Set(es.map(key)),evidence=new Set(confirmed(null).filter(x=>x.a?.tipo==='verificada'&&(!campaign||x.a.campanaId===campaign)&&(!ad||x.a.anuncioId===ad)).map(x=>x.a.eventoId));
   return {contacts:contacts.size,buyers:new Set(es.filter(e=>evidence.has(e.event_id)).map(key)).size};
 }
 const opt=(xs,current)=>xs.map(([k,v])=>'<option value="'+escx(k)+'" '+(current===k?'selected':'')+'>'+escx(v)+'</option>').join('');
 function choices(){
   const used=confirmed(range).map(x=>x.a).filter(Boolean),spend=OkenMeta.datos(range),pending=(state.ventas||[]).filter(ventaPendiente).map(v=>resolver(v)).filter(Boolean);const cs=new Set([...used.map(x=>x.campanaId),...pending.map(x=>x.campanaId),...spend.filter(x=>n(x.monto_original)>0||n(x.mensajes)>0).map(x=>x.campanaId)]),aa=new Set([...used.map(x=>x.anuncioId),...pending.map(x=>x.anuncioId),...spend.filter(x=>n(x.monto_original)>0||n(x.mensajes)>0).map(x=>x.anuncioId)]);const camps=OkenMeta.campanas().filter(c=>cs.has(c.id)||c.id===campaign),as=OkenMeta.anuncios(campaign||undefined).filter(a=>aa.has(a.id)||a.id===ad);
   return '<div class="acq-filters"><label>Dimensión<select class="input-premium" onchange="OkenAcq.change(this.value)">'+opt(Object.entries(dimensions),view)+'</select></label><label>Campaña<select class="input-premium" onchange="OkenAcq.campaign(this.value)">'+opt([['','Todas'],...camps.map(c=>[c.id,c.nombre])],campaign)+'</select></label><label>Anuncio<select class="input-premium" onchange="OkenAcq.ad(this.value)">'+opt([['','Todos'],...as.map(a=>[a.id,a.nombre])],ad)+'</select></label></div>';
 }
 const kpi=(name,value,sub='')=>'<div class="acq-kpi"><small>'+escx(name)+'</small><strong>'+escx(value)+'</strong>'+(sub?'<span>'+escx(sub)+'</span>':'')+'</div>';
 const label=x=>({facebook:'Facebook',instagram:'Instagram',messenger:'Messenger',audience_network:'Audience Network',threads:'Threads',whatsapp:'WhatsApp',unknown:'Sin informar',male:'Hombres',female:'Mujeres',mobile_app:'App móvil',mobile_web:'Web móvil',desktop:'PC'}[x]||x.replaceAll('_',' '));
 function table(cols,rows,empty){return rows.length?'<div class="acq-table"><table><thead><tr>'+cols.map(c=>'<th>'+escx(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((x,i)=>'<td data-label="'+escx(cols[i])+'">'+escx(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p class="acq-note">'+escx(empty)+'</p>'}
 /* Asociación por ID de anuncio: no confirma plataforma individual. 
    Se exige cobertura completa y reconciliación de importes diarios con Meta. */
 function platformAssociation(ds,f,directory,baseCovered,r,startDate,ready){
   const from=startDate&&startDate>r.from?startDate:r.from,to=r.to;
   const start=Date.parse(from),end=Date.parse(to),days=(end-start)/D+1;
   const covered=new Set(ds.coverage.map(x=>typeof x==='string'?x:x.day));
   let complete=!!startDate&&!!ready&&!!baseCovered&&!ds.error&&!ds.missing&&Number.isInteger(days)&&days>0&&days<=1100;
   if(complete)for(let t=start;t<=end;t+=D){const d=new Date(t).toISOString().slice(0,10);if(!covered.has(d)||!baseCovered.has(d)){complete=false;break}}
   const eligiblePlatforms=new Set(['facebook','instagram','messenger','audience_network','threads','whatsapp']);
   const byLocal=new Map(directory.map(a=>[a.id,a])),idCount=new Map(),byMeta=new Map();
   for(const a of directory){const id=String(a.metaId||'');if(!id)continue;idCount.set(id,(idCount.get(id)||0)+1);byMeta.set(id,a)}
   const unmatchedPlatforms=new Set(),entries=new Map(),entry=id=>{if(!entries.has(id))entries.set(id,{platforms:new Set(),base:new Map(),split:new Map(),activity:false});return entries.get(id)};
   const selected=new Set(f.gastos.map(g=>String(byLocal.get(g.anuncioId)?.metaId||'')).filter(Boolean));
   for(const x of f.gastos){
     const id=String(byLocal.get(x.anuncioId)?.metaId||''),d=date(x.fecha);if(!id||d<from||d>to)continue;
     const e=entry(id),total=e.base.get(d)||{spend:0,messages:0};
     total.spend+=n(x.monto_original);total.messages+=n(x.mensajes);e.base.set(d,total);
     if(n(x.monto_original)>0||n(x.mensajes)>0)e.activity=true;
   }
   for(const x of ds.data){
     const id=String(x.ad_id),d=date(x.day),p=String(x.bucket||'unknown').split('|')[0];if(d<from||d>to)continue;
     if(!byMeta.has(id)||!selected.has(id)){unmatchedPlatforms.add(p);continue;}
     const e=entry(id);
     e.platforms.add(p);
     const total=e.split.get(d)||{spend:0,messages:0,missing:false};
     total.spend+=n(x.spend);if(x.messages==null)total.missing=true;else total.messages+=n(x.messages);e.split.set(d,total);
   }
   const exclusive=new Map(),ambiguous=new Set(unmatchedPlatforms);
   if(complete)for(const [id,e] of entries){
     const p=[...e.platforms][0],allDays=new Set([...e.base.keys(),...e.split.keys()]);
     const aligned=[...allDays].every(d=>{const a=e.base.get(d)||{spend:0,messages:0},b=e.split.get(d)||{spend:0,messages:0,missing:false};return Math.abs(a.spend-b.spend)<=0.010001&&(b.missing||a.messages===b.messages)&&(!(a.spend>0||a.messages>0)||e.split.has(d))});
     if(idCount.get(id)===1&&e.activity&&e.platforms.size===1&&eligiblePlatforms.has(p)&&aligned)exclusive.set(id,p);
     else for(const q of e.platforms)if(eligiblePlatforms.has(q))ambiguous.add(q);
   }
   const counts=new Map();let unresolved=(f.pendingMarketing?.length||0)+f.registered.length,associated=0;
   for(const x of f.verified){
     const a=x.a,meta=String(byLocal.get(a?.anuncioId)?.metaId||''),p=exclusive.get(meta);
     const ref=a?.tipo==='verificada'?dayAt(a.fechaInteraccion):null;
     if(!p||date(x.v.fecha)<from||date(x.v.fecha)>to||(a?.tipo==='verificada'&&(String(a.metaAd)!==meta||!ref||ref<from||ref>to))){unresolved++;continue}
     counts.set(p,(counts.get(p)||0)+1);associated++;
   }
   return {counts,unresolved,associated,complete,ambiguous};
 }
 function platformTable(ds,f=facts(range)){
   const rows=groupDimension(ds.data,'platform');
   const directory=OkenMeta.anuncios(),ids=new Set(directory.filter(x=>(!campaign||x.campanaId===campaign)&&(!ad||x.id===ad)).map(x=>String(x.metaId))),scoped=campaign||ad?{...ds,data:ds.data.filter(x=>ids.has(String(x.ad_id)))}:ds;
   const a=platformAssociation(scoped,f,directory,OkenMeta.liquidacionContexto?.()?.covered,effectiveRange(),cfg?.start_date,loaded);
   const result=rows.map(x=>[x.label,nativeMoney(x.spend),reported(x),a.complete?knownNum(a.counts.get(x.key)||0):'—',a.complete&&!a.unresolved&&!a.ambiguous.has(x.key)&&x.known&&!x.missing?pct(a.counts.get(x.key)||0,x.messages):'—']);
   if(a.unresolved)result.push(['Sin plataforma determinada','—','—',knownNum(a.unresolved),'—']);
   return '<div class="acq-panel-title"><h4>Conversión por plataforma publicitaria</h4><button type="button" class="acq-link" onclick="OkenAcq.change(&quot;placement&quot;)">Ver ubicaciones</button></div>'+
    (ds.error?'<p class="acq-note" role="status">'+escx(ds.error)+'</p>':ds.missing&&loading?'<p class="acq-note">Consultando Meta…</p>':
    table(['Plataforma','Inversión '+(cfg?.currency||''),'Conversaciones Meta','Ventas vinculadas a anuncio de plataforma única','Ventas / conversaciones'],result,ds.coverage.length?'Sin actividad en este período.':'Pendiente de datos de Meta.')+
    '<p class="acq-note">'+escx(coverageNote(ds))+' · '+(a.complete?knownNum(a.associated)+' ventas verificadas vinculadas a anuncios de plataforma única · '+knownNum(a.unresolved)+' sin plataforma determinada.':'Cobertura insuficiente para asociar plataformas.')+' Solo se vinculan ventas confirmadas con una referencia de anuncio verificada y una única plataforma observada durante el corte. No confirma la plataforma individual del comprador; las demás ventas quedan sin plataforma determinada. ≥ indica mensajes incompletos; no se calcula una tasa sin cobertura suficiente.</p>');
 }
 function aggregate(f){
   const ds=dataset(dimensionKey(view));
   if(view==='platform')return '<section class="acq-panel">'+platformTable(ds,f)+'</section>';
   if(ds.error)return '<p class="acq-note" role="status">'+escx(ds.error)+'</p>';
   if(ds.missing&&loading)return '<p class="acq-note">Consultando histórico de Meta…</p>';
   const rows=groupDimension(ds.data,view);
   return '<section class="acq-panel"><div class="acq-panel-title"><h4>'+escx(dimensions[view])+'</h4></div><p class="acq-note">Datos publicitarios agregados · '+escx(coverageNote(ds))+' · No identifican atributos individuales de compradores. ≥ significa que Meta informó solo parte de los valores.</p>'+table(['Segmento','Inversión '+(cfg?.currency||''),'Conversaciones Meta'],rows.map(x=>[x.label,nativeMoney(x.spend),reported(x)]),ds.coverage.length?'Sin actividad de Meta en este corte.':'Aún no hay desglose sincronizado.')+'</section>';
 }
 function barRows(rows,mode){
   const value=x=>mode==='messages'?x.messages:x.spend,total=sum(rows,value),max=Math.max(0,...rows.map(value));
   if(!rows.length||max<=0)return '<p class="acq-note">Sin valores informados para este segmento.</p>';
   return '<div class="acq-bars">'+rows.map(x=>'<div class="acq-bar-row"><span>'+escx(x.label)+'</span><div class="acq-bar-track" aria-hidden="true"><i style="width:'+Math.max(0,Math.min(100,value(x)/max*100)).toFixed(2)+'%"></i></div><strong>'+escx(mode==='messages'?reported(x):nativeMoney(x.spend))+'</strong><small>'+escx(pct(value(x),total))+'</small></div>').join('')+'</div>';
 }
 function demographicPanel(ds){
   if(ds.error)return '<section class="acq-panel"><h4>Composición demográfica</h4><p class="acq-note">'+escx(ds.error)+'</p></section>';
   if(ds.missing&&loading)return '<section class="acq-panel"><h4>Composición demográfica</h4><p class="acq-note">Consultando Meta…</p></section>';
   const age=groupDimension(ds.data,'age').sort((a,b)=>a.key.localeCompare(b.key,'es',{numeric:true})),gender=groupDimension(ds.data,'gender'),hasMessages=age.some(x=>x.known>0&&x.messages>0),metric=hasMessages?'messages':'spend',ageRows=hasMessages?age.filter(x=>x.known):age,genderRows=hasMessages?gender.filter(x=>x.known):gender;
   return '<section class="acq-panel"><div class="acq-panel-title"><h4>Composición demográfica</h4><button class="acq-link" type="button" onclick="OkenAcq.change(\'demographic\')">Ver detalle</button></div>'+
    '<p class="acq-note">'+(hasMessages?'Conversaciones informadas por Meta · participación sobre el total informado.':'Inversión publicitaria por segmento · conversaciones no disponibles para este corte.')+'</p>'+
    '<div class="acq-chart-label">Rango de edad</div>'+barRows(ageRows,metric)+'<div class="acq-chart-label">Género</div>'+barRows(genderRows,metric)+
    '<p class="acq-note">Estadísticas agregadas; no representan la edad ni el género de cada comprador.</p></section>';
 }
 function participation(f){
   const pendingIncome=sum(f.pendingMarketing,x=>ventaIngreso(x.v)),rows=[{label:'Verificadas automáticamente',n:f.verified.length,m:f.verifiedIncome,cls:'verified'},{label:'Origen registrado',n:f.registered.length,m:f.registeredIncome,cls:'registered'},...(f.pendingMarketing.length?[{label:'Marketing · por identificar',n:f.pendingMarketing.length,m:pendingIncome,cls:'pending'}]:[]),{label:'Sin atribución',n:f.unattributed.length-f.pendingMarketing.length,m:f.unattributedIncome-pendingIncome,cls:'unattributed'}],total=f.all.length;
   return '<section class="acq-panel"><div class="acq-panel-title"><h4>Participación en las ventas</h4><button class="acq-link" onclick="OkenAcq.change(\'trace\')" type="button">Trazabilidad</button></div><div class="acq-part-total"><strong>'+knownNum(total)+'</strong><span>ventas confirmadas · '+escx(money(f.ingresos))+'</span></div>'+
    '<div class="acq-share-track" role="img" aria-label="Distribución por evidencia">'+rows.filter(x=>x.n).map(x=>'<i class="acq-share-'+x.cls+'" style="width:'+(total?x.n/total*100:0).toFixed(4)+'%"></i>').join('')+'</div>'+
    '<div class="acq-legend">'+rows.map(x=>'<div><i class="acq-share-'+x.cls+'"></i><span>'+escx(x.label)+'<small>'+escx(money(x.m))+'</small></span><strong>'+knownNum(x.n)+'</strong><b>'+escx(pct(x.n,total))+'</b></div>').join('')+'</div><p class="acq-note">El origen publicitario se identifica por la referencia del anuncio recibida de Meta.</p></section>';
 }
 function overview(f){return '<section class="acq-panel"><div class="acq-panel-title"><h4>Rendimiento por campaña</h4><button class="acq-link" type="button" onclick="OkenAcq.change(&quot;ad&quot;)">Ver anuncios</button></div>'+commercial(f,'campaign')+'</section><section class="acq-panel">'+platformTable(dataset('placement'),f)+'</section><div class="acq-insight-grid">'+participation(f)+demographicPanel(dataset('demographic'))+'</div>'}
 function ejecutivo(f){
   const cov=coverageInfo(),count=f.verified.length+f.registered.length,c=cohort(),covered=OkenMeta.liquidacionContexto?.()?.covered,cubierto=[...f.verified,...f.registered].every(x=>covered?.has(date(x.v.fecha)));
   return {cov,count,c,cubierto,cpa:cov.known&&count>0&&cubierto?money(f.spend/count):'—',cv:c.contacts?pct(c.buyers,c.contacts):'—',ratio:!c.contacts&&f.messages>0&&count>0&&cov.known&&cubierto?pct(count,f.messages):'—'};
 }
 function executiveKpis(f){
   const {cov,count,c,cubierto,cpa,cv,ratio}=ejecutivo(f);
   return '<div class="acq-kpis">'+
    kpi('Inversión',cov.known?money(f.spend):'—',cov.known?cov.days+' días de Meta':'Sin datos para el corte')+
    kpi('Conversaciones',cov.known?knownNum(f.messages):'—','Meta · agregado')+
    kpi('Ventas atribuidas',knownNum(count),f.verified.length+' verificadas · '+f.registered.length+' registradas'+(f.pendingMarketing.length?' · '+f.pendingMarketing.length+' por identificar':''))+
    kpi(c.contacts?'Conversión observada':'Ventas / conversaciones',c.contacts?cv:ratio,c.contacts?c.buyers+' de '+c.contacts+' contactos WhatsApp':ratio==='—'?'Sin cohorte vinculable':'Relación orientativa · no verificada')+
    kpi('Costo por venta',cpa,count&&!cubierto?'Cobertura insuficiente':'Inversión / ventas atribuidas')+
    kpi('Ingresos atribuidos',money(f.verifiedIncome+f.registeredIncome),'Solo ventas confirmadas')+'</div>';
 }
 /* ── Teléfono: cuatro vistas, sin configuración; los filtros finos quedan en la PC. ── */
 const enMovil=()=>document.documentElement.classList.contains('movil');
 const VISTAS_MOVIL=[['overview','Resumen'],['channel','Ventas'],['ad','Anuncios'],['demographic','Público']];
 function movilHTML(f){
   const cuerpo={channel:movilVentas,ad:movilAnuncios,demographic:movilPublico}[view]||movilResumen,falla=conexiones().find(x=>x.nivel==='error'&&!x.opcional);
   return '<div class="mm-barra"><button type="button" class="mm-volver" onclick="OkenMeta.movil()"><i data-lucide="chevron-left" aria-hidden="true"></i>Marketing</button><select class="mm-periodo" aria-label="Período" onchange="OkenAcq.period(this.value)">'+opt([['ALL','Histórico'],...months().map(m=>[m,monthName(m)])],period)+'</select></div>'+
    '<div class="mm-seg" role="group" aria-label="Vista">'+VISTAS_MOVIL.map(([k,t])=>'<button type="button" aria-pressed="'+(view===k)+'" onclick="OkenAcq.change(\''+k+'\')">'+t+'</button>').join('')+'</div>'+
    (error||falla?'<p class="mm-aviso" role="status">'+escx(error||falla.nombre+': requiere atención. Revísalo desde la PC.')+'</p>':'')+cuerpo(f);
 }
 const filaMovil=(a,sub,b,sub2='',tag='div',extra='')=>'<'+tag+' class="mm-fila" '+extra+'><span>'+escx(a)+(sub?'<small>'+escx(sub)+'</small>':'')+'</span><span><b>'+escx(b)+'</b>'+(sub2?'<small>'+escx(sub2)+'</small>':'')+'</span></'+tag+'>';
 function movilResumen(f){
   const x=ejecutivo(f);
   return '<section class="mm-card mm-hero"><small>Ingresos atribuidos</small><strong>'+escx(money(f.verifiedIncome+f.registeredIncome))+'</strong><span>'+knownNum(x.count)+(x.count===1?' venta':' ventas')+' de tus anuncios</span></section>'+
    '<div class="mm-dos"><section class="mm-card"><small>Costo por venta</small><strong>'+escx(x.cpa)+'</strong></section><section class="mm-card"><small>Conversión</small><strong>'+escx(x.c.contacts?x.cv:x.ratio)+'</strong></section></div>'+
    '<section class="mm-card mm-intel"><small>Oken Intelligence</small><p>'+escx(advice(f))+'</p></section>'+participation(f);
 }
 function movilVentas(f){
   const rows=waRows(f),con=rows.filter(x=>x.kind!=='unknown'),todas=waFilter==='all',lista=todas?rows:con,camps=new Map(OkenMeta.campanas().map(c=>[c.id,c.nombre])),clients=new Map((state.clientes||[]).map(c=>[c.id,c.nombre]));
   return '<div class="mm-chips" role="group" aria-label="Mostrar"><button type="button" aria-pressed="'+!todas+'" onclick="OkenAcq.waSelect(\'relevant\')">Con marketing '+con.length+'</button><button type="button" aria-pressed="'+todas+'" onclick="OkenAcq.waSelect(\'all\')">Todas '+rows.length+'</button></div>'+
    (lista.length?'<section class="mm-card mm-lista">'+lista.map(({v,a,kind})=>filaMovil(clients.get(v.clienteId)||v.cliente||'Sin cliente',date(v.fecha).split('-').reverse().join('/')+(camps.get(a?.campanaId)?' · '+camps.get(a.campanaId):''),money(ventaIngreso(v)),waLabels[kind],'button','type="button" data-sale="'+escx(v.id)+'" onclick="OkenAcq.saleDetail(this.dataset.sale)"')).join('')+'</section>':'<p class="mm-nota">Sin ventas en este período.</p>');
 }
 function movilAnuncios(f){
   const {out,names}=agrupar(f,'ad'),rows=out.filter(x=>x.k!=='__none').sort((a,b)=>b.g.spend-a.g.spend);
   return rows.length?'<section class="mm-card mm-lista">'+rows.map(x=>filaMovil(names.get(x.k)||'Sin identificar',money(x.g.spend)+' · '+knownNum(x.g.messages)+' mensajes',x.g.sales.length+(x.g.sales.length===1?' venta':' ventas'),x.g.spend>0?'ROI '+((x.margin-x.g.spend)/x.g.spend*100).toFixed(1)+'%':'')).join('')+'</section>':'<p class="mm-nota">Sin actividad en este período.</p>';
 }
 function movilPublico(){
   const ds=dataset('placement');
   return '<section class="acq-panel"><h4>Inversión por plataforma</h4>'+(ds.error?'<p class="mm-nota">'+escx(ds.error)+'</p>':ds.missing&&loading?'<p class="mm-nota">Cargando…</p>':barRows(groupDimension(ds.data,'platform'),'spend'))+'</section>'+demographicPanel(dataset('demographic'));
 }
 function saleGroup(x,all){
   const v=x.v,a=x.a;
   if(view==='channel')return a?.tipo==='verificada'?a.canal:'Sin canal verificado';
   if(view==='client')return v.clienteId||'__none';
   if(view==='territory'){try{return Territorio.saleLocation(v)?.provincia||'Sin provincia'}catch{return v.provincia||'Sin provincia'}}
   if(['commercial','category','macroniche','niche','subniche'].includes(view)){const level=['commercial','category','macroniche','niche','subniche'].indexOf(view);const cats=new Set((v.detalle||[]).map(d=>{const p=(state.catalogo||[]).find(p=>p.id===d.productoId);try{return (Comercial.pathOf(d).length>level?Comercial.pathOf(d):Comercial.pathOf(p||{})).slice(0,level+1).join(' › ')||'Sin clasificación'}catch{return 'Sin clasificación'}}));return cats.size===1?[...cats][0]:cats.size?'Mixta':'Sin clasificación'}
   if(view==='recurrence'){if(!v.clienteId)return 'Sin cliente identificado';const t=date(v.fecha);return all.some(y=>y.id!==v.id&&y.clienteId===v.clienteId&&date(y.fecha)<t)?'Recurrente':'Primera fecha de compra registrada'}
   return '';
 }
 function agrupar(f,mode){
   const groups=new Map(),historic=ventasContables(),add=(key,v)=>{if(!groups.has(key))groups.set(key,{sales:[],spend:0,messages:0,known:false});if(v)groups.get(key).sales.push(v);return groups.get(key)};
   const campaignView=['campaign','adset','ad'].includes(mode);
   const directories=OkenMeta.anuncios(),adsetFor=id=>directories.find(x=>x.id===id)?.metaAdsetId||'__none';
   const names=new Map(mode==='adset'?directories.filter(x=>x.metaAdsetId).map(x=>[x.metaAdsetId,x.metaAdsetName||'ID '+x.metaAdsetId]):(mode==='campaign'?OkenMeta.campanas():mode==='client'?(state.clientes||[]):directories).map(x=>[x.id,x.nombre]));
   for(const x of f.all){const key=campaignView?(mode==='campaign'?x.a?.campanaId:mode==='adset'?adsetFor(x.a?.anuncioId):x.a?.anuncioId)||'__none':saleGroup(x,historic);add(key,x)}
   if(campaignView)for(const g of f.gastos){const key=mode==='campaign'?g.campanaId:mode==='adset'?adsetFor(g.anuncioId):g.anuncioId;if(!key)continue;const o=add(key);o.spend+=costoCampana(g);o.messages+=n(g.mensajes);o.known=true}
   const out=[...groups].map(([k,g])=>{const income=sum(g.sales,x=>ventaIngreso(x.v)),margin=sum(g.sales,x=>ventaIngreso(x.v)-n(x.v.costo_fifo)-n(window.EnvioInterno?.pagado(x.v))),ver=g.sales.filter(x=>x.a?.tipo==='verificada').length,reg=g.sales.filter(x=>x.a?.tipo==='registrada').length;return {k,g,income,margin,ver,reg}}).sort((a,b)=>b.income-a.income||b.g.spend-a.g.spend);
   return {out,names,campaignView};
 }
 function commercial(f,mode=view){
   const {out,names,campaignView}=agrupar(f,mode);
   const base=x=>[campaignView?(names.get(x.k)||(x.k==='__none'?'Sin atribución':'Sin identificar')):mode==='client'?(names.get(x.k)||'Sin cliente identificado'):x.k,x.g.sales.length,x.ver,x.reg,money(x.income)];
   return campaignView?table([mode==='campaign'?'Campaña':mode==='adset'?'Conjunto de anuncios':'Anuncio','Ventas','Verificadas','Registradas','Ingresos','Conversaciones Meta','Inversión','Ganancia neta atribuida','ROI atribuido'],out.map(x=>[...base(x),x.g.known?x.g.messages:'—',x.g.known?money(x.g.spend):'—',x.g.known&&x.k!=='__none'?money(x.margin-x.g.spend):'—',x.g.spend>0?((x.margin-x.g.spend)/x.g.spend*100).toFixed(1)+'%':'—']),'Sin actividad dentro del corte.'):table([dimensions[mode],'Ventas','Verificadas','Registradas','Ingresos','Margen antes de publicidad'],out.map(x=>[...base(x),money(x.margin)]),'Sin ventas confirmadas.');
 }
 function waContact(v){
   if(!loaded||scope!==String(Nube.leer(Nube.UID))+'|'+LS_KEY)return null;
   const o=original(v),t=Date.parse(o.creadoEn),clients=state.clientes||[],p=phone(clients.find(c=>c.id===o.clienteId)?.telefono);
   if(!p||!Number.isFinite(t)||clients.filter(c=>phone(c.telefono)===p).length!==1||(o.acqPhone&&o.acqPhone!==p))return null;
   return (byPhone.get(p)||[]).filter(e=>e.channel==='WhatsApp'&&Date.parse(e.occurred_at)<=t&&Date.parse(e.occurred_at)>=t-DAYS*D).sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at))[0]||null;
 }
 function waRows(f){
   return f.all.map(x=>{const contact=waContact(x.v),verified=x.a?.tipo==='verificada'&&x.a.canal==='WhatsApp';return {...x,contact,kind:verified?'verified':x.a?.tipo==='registrada'?'registered':declarada(x.v)?'pending':contact?'contact':'unknown'}}).sort((a,b)=>String(b.v.fecha).localeCompare(String(a.v.fecha))||String(b.v.id).localeCompare(String(a.v.id)));
 }
 const waLabels={verified:'Verificada',contact:'Contacto identificado',registered:'Origen registrado',pending:'Marketing · por identificar',unknown:'Sin evidencia'};
 const DIAGNOSTICO={not_configured:'WhatsApp sin conectar.',account_unknown:'Completa la cuenta y aplicación de WhatsApp.',token_missing:'Falta el token de Meta Marketing.',webhook_unverified:'Webhook pendiente de validar.',number_mismatch:'El número no pertenece a esta cuenta.',app_unsubscribed:'La app no está suscrita a la cuenta de WhatsApp.',app_mismatch:'La aplicación no coincide con el secreto guardado.',messages_unsubscribed:'Falta suscribir el evento messages de WhatsApp en la app existente.',webhook_inactive:'El webhook de WhatsApp está inactivo en Meta.',callback_mismatch:'La URL general del webhook no coincide con Oken. Comprueba la URL de esta cuenta en Meta.',permission_missing:'Falta el permiso de Meta whatsapp_business_messaging. Renueva el token de Marketing con este permiso y conserva ads_read y whatsapp_business_management.',management_missing:'Falta el permiso whatsapp_business_management.',received:'Recepción real confirmada.',waiting:'Permisos y suscripción confirmados. Esperando un mensaje real.',unconfirmed:'No se pudieron confirmar todos los permisos; revisa el token de Meta.'};
 const DIAG_OK=['received','waiting'];
 /* Filas de «Conexiones»: WhatsApp, recepción y conversiones. */
 function conexiones(){
   if(!eligible())return [['whatsapp','WhatsApp'],['webhook','Recepción de mensajes'],['conversiones','Conversiones de Meta']].map(([id,nombre],i)=>({id,nombre,opcional:i===2,nivel:'off',texto:'Disponible en tu negocio personal con sesión iniciada.'}));
   const c=connection,cv=conversion,falla=diagnostic&&!DIAG_OK.includes(diagnostic.state)?diagnostic.state:'',fecha=x=>new Date(x).toLocaleString('es-DO',{dateStyle:'short',timeStyle:'short'});
   const webhookFalla=['webhook_unverified','messages_unsubscribed','webhook_inactive','callback_mismatch'].includes(falla);
   const wa=!connectionChecked?['wait','Consultando…']:!c?.whatsappId?['off','Sin conectar.']:falla&&!webhookFalla?[falla==='unconfirmed'||falla==='account_unknown'?'warn':'error',DIAGNOSTICO[falla]]:!c.wabaId||!c.appId?['warn','Número guardado. Falta vincular la cuenta de WhatsApp.']:['ok','Número y cuenta vinculados.'];
   const wh=!connectionChecked?['wait','Consultando…']:!c?.whatsappId?['off','Primero conecta WhatsApp.']:webhookFalla?['error',DIAGNOSTICO[falla]]:!c.verified?['warn','Falta validar el webhook en Meta.']:c.lastReceived?['ok','Último contacto: '+fecha(c.lastReceived)]:['warn','Webhook validado. Esperando el primer mensaje.'];
   const co=!connectionChecked?['wait','Consultando…']:!cv?['off','Sin activar. Tus reportes funcionan sin esto.']:!cv.enabled?['warn','En pausa.']:cv.failed?['error',knownNum(cv.failed)+' con error'+(cv.last_error?' · '+cv.last_error:'')]:['ok',knownNum(cv.sent||0)+' recibidas por Meta · '+knownNum(cv.pending||0)+' pendientes'];
   return [['whatsapp','WhatsApp',wa],['webhook','Recepción de mensajes',wh],['conversiones','Conversiones de Meta',co]].map(([id,nombre,[nivel,texto]])=>({id,nombre,opcional:id==='conversiones',nivel,texto}));
 }
 async function consultar(){try{await identidadVigente();await getConfig()}catch{/* la fila conserva «Consultando…» o el último dato */}}
 /* Devuelve el aviso a mostrar, o vacío si la comprobación terminó. */
 async function diagnosticar(){
   try{await identidadVigente();await getConfig(true);if(!connection?.whatsappId)return '';const r=await api('whatsapp_diagnose');if(!r.diagnostic?.state)throw Error('No se recibió el resultado de la comprobación. Inténtalo de nuevo.');diagnostic=r.diagnostic;return ''}
   catch(e){return e.message}
 }
 function waStatus(){
   if(!connectionChecked)return 'Consultando WhatsApp…';
   if(!connection?.whatsappId)return 'WhatsApp sin conectar';
   if(!connection.verified)return 'Pendiente de validar';
   if(diagnostic?.state==='permission_missing')return 'Meta: falta permiso de mensajería';
   const received=connection.lastReceived||events.some(e=>e.channel==='WhatsApp'&&e.asset_id===connection.whatsappId);
   if(!received)return 'Webhook validado · esperando mensajes';
   return events.some(e=>e.channel==='WhatsApp'&&e.asset_id===connection.whatsappId&&e.event_kind==='ad_referral')?'WhatsApp conectado · referencias recibidas':loaded?'WhatsApp conectado · sin referencias publicitarias recibidas':'WhatsApp conectado · consultando referencias';
 }
 function waSelect(v){if(!['relevant','verified','contact','registered','pending','unknown','all'].includes(v))return;waFilter=v;if(active())paint()}
 function whatsappView(f){
   const rows=waRows(f),verified=rows.filter(x=>x.kind==='verified'),contact=rows.filter(x=>x.kind==='contact'),registered=rows.filter(x=>x.kind==='registered'),pending=rows.filter(x=>x.kind==='pending'),unknown=rows.filter(x=>x.kind==='unknown'),camps=new Map(OkenMeta.campanas().map(c=>[c.id,c.nombre])),clients=new Map((state.clientes||[]).map(c=>[c.id,c.nombre]));
   const options=[['relevant','Adquisición ('+(verified.length+contact.length+registered.length+pending.length)+')'],['verified','Verificadas ('+verified.length+')'],['contact','Contacto identificado ('+contact.length+')'],['registered','Origen registrado ('+registered.length+')'],['pending','Marketing por identificar ('+pending.length+')'],['unknown','Sin evidencia ('+unknown.length+')'],['all','Todas las ventas ('+rows.length+')']];
   const selected=rows.filter(x=>waFilter==='all'||(waFilter==='relevant'?x.kind!=='unknown':x.kind===waFilter));
   return '<section class="acq-panel acq-wa-panel"><div class="acq-panel-title"><div><h4>Ventas por WhatsApp</h4><p class="acq-note">'+escx(waStatus())+'</p></div><button type="button" class="secondary-action" onclick="OkenAcq.settings()">'+(connection?.whatsappId?'Configurar WhatsApp':'Conectar WhatsApp')+'</button></div>'+
    (!connection?.whatsappId||!connection.verified?'<p class="acq-wa-callout">Conecta WhatsApp para identificar automáticamente las ventas por el teléfono del cliente y la referencia del anuncio.</p>':'')+
    '<div class="acq-wa-kpis">'+kpi('Ventas verificadas',knownNum(verified.length),money(sum(verified,x=>ventaIngreso(x.v))))+kpi('Origen registrado',knownNum(registered.length),'Con campaña previa')+kpi('Marketing por identificar',knownNum(pending.length),'Pendiente de referencia')+'</div>'+
    '<label class="acq-wa-filter">Mostrar<select class="input-premium" onchange="OkenAcq.waSelect(this.value)">'+opt(options,waFilter)+'</select></label>'+
    (selected.length?'<div class="acq-table acq-wa-table"><table><thead><tr><th>Cliente / factura</th><th>Estado de atribución</th><th>Campaña / anuncio</th><th>Ingreso</th><th>Detalle</th></tr></thead><tbody>'+selected.map(x=>{
     const {v,a,kind}=x;return '<tr><td data-label="Cliente / factura"><strong>'+escx(clients.get(v.clienteId)||v.cliente||'Sin cliente')+'</strong><small class="acq-sale-ref">'+escx(date(v.fecha).split('-').reverse().join('/'))+' · '+escx(v.id)+'</small></td><td data-label="Estado de atribución"><span class="acq-sale-status '+(kind==='verified'?'is-verified':'')+'">'+escx(waLabels[kind])+'</span></td><td data-label="Campaña / anuncio">'+escx(camps.get(a?.campanaId)||'—')+(a?.anuncioId?'<small class="acq-sale-ref">'+escx(OkenMeta.anuncios().find(ad=>ad.id===a.anuncioId)?.nombre||'—')+'</small>':'')+'</td><td data-label="Ingreso">'+escx(money(ventaIngreso(v)))+'</td><td data-label="Detalle"><button type="button" class="acq-link" data-sale="'+escx(v.id)+'" onclick="OkenAcq.saleDetail(this.dataset.sale)">Ver factura</button></td></tr>';
    }).join('')+'</tbody></table></div>':'<p class="acq-note">No hay ventas en este filtro.</p>')+
    '<p class="acq-note">Solo ventas confirmadas. El contacto reconocido no demuestra que la compra provenga del anuncio. Las ventas con origen registrado no se cuentan como WhatsApp verificadas hasta recibir evidencia.</p></section>';
 }

 function manualOptions(v,cid,aid){
   const camps=[...campanasParaOrigen()];const old=OkenMeta.campanas().find(c=>c.id===v.campanaId);
   if(old&&!camps.some(c=>c.id===old.id))camps.push(old);
   const ads=cid?[...anunciosParaOrigen(cid)]:[];const prior=OkenMeta.anuncios().find(a=>a.id===v.anuncioId&&a.campanaId===cid);
   if(prior&&!ads.some(a=>a.id===prior.id))ads.push(prior);
   const option=(id,label,sel)=>'<option value="'+escx(id)+'" '+(id===sel?'selected':'')+'>'+escx(label)+'</option>';
   return {c:option('','Selecciona campaña',cid)+camps.map(c=>option(c.id,c.nombre,cid)).join(''),a:option('','Selecciona anuncio',aid)+option('DIRECTO','Campaña directa',aid)+ads.map(a=>option(a.id,a.nombre,aid)).join('')};
 }
 function editorOrigenFactura(v,kind){
   const checked=declarada(v)||kind==='verified';
   if(kind==='verified')return '<p class="acq-note">Origen verificado automáticamente por WhatsApp.</p>';
   const mode=v.acqModo==='manual'||(!v.acqModo&&v.campanaId)?'manual':'auto',o=manualOptions(v,v.campanaId||'',v.anuncioId||(v.campanaId?'DIRECTO':''));
   return '<form id="acq-sale-origin" data-sale="'+escx(v.id)+'" data-mode="'+mode+'" onsubmit="event.preventDefault();OkenAcq.saveSaleOrigin()"><label class="acq-marketing-origin"><input type="checkbox" id="acq-sale-enabled" '+(checked?'checked':'')+' onchange="OkenAcq.saleMode()"> Venta originada por marketing</label><div id="acq-sale-modes" class="acq-mode-switch" '+(!checked?'hidden':'')+'><button type="button" data-mode="auto" aria-pressed="'+(mode==='auto')+'" onclick="OkenAcq.saleMode(this.dataset.mode)">Automática · WhatsApp</button><button type="button" data-mode="manual" aria-pressed="'+(mode==='manual')+'" onclick="OkenAcq.saleMode(this.dataset.mode)">Manual</button></div><div id="acq-sale-fields" class="acq-detail-grid" '+(!checked||mode!=='manual'?'hidden':'')+'><label>Campaña<select id="acq-sale-campaign" class="input-premium" onchange="OkenAcq.saleCampaign()">'+o.c+'</select></label><label>Anuncio<select id="acq-sale-ad" class="input-premium">'+o.a+'</select></label></div><div id="acq-sale-auto" '+(!checked||mode!=='auto'?'hidden':'')+'>'+(v.clienteId&&!v.campanaId&&!v.anuncioId?'<button type="button" class="acq-link acq-link-label" data-client="'+escx(v.clienteId)+'" data-sale="'+escx(v.id)+'" onclick="OkenAcq.linkLabel(this.dataset.client,this.dataset.sale)">Vincular etiqueta de Meta</button>':'<p class="acq-note">Se conserva el origen existente hasta recibir una referencia válida.</p>')+'</div><button type="submit" class="secondary-action" style="margin-top:10px">Guardar origen</button></form>';
 }
 function saleMode(mode){
   const form=$id('acq-sale-origin');if(!form)return;if(['auto','manual'].includes(mode))form.dataset.mode=mode;
   const on=$id('acq-sale-enabled').checked;$id('acq-sale-modes').hidden=!on;$id('acq-sale-fields').hidden=!on||form.dataset.mode!=='manual';$id('acq-sale-auto').hidden=!on||form.dataset.mode!=='auto';
   for(const b of $id('acq-sale-modes').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.mode===form.dataset.mode));
 }
 function saleCampaign(){const v=(state.ventas||[]).find(v=>String(v.id)===$id('acq-sale-origin')?.dataset.sale);if(v)$id('acq-sale-ad').innerHTML=manualOptions(v,$id('acq-sale-campaign').value,'').a;}
 async function saveSaleOrigin(){
   const form=$id('acq-sale-origin');if(!form||!eligible())return;
   const id=form.dataset.sale,v=(state.ventas||[]).find(x=>String(x.id)===id);if(!v||!ventasContables().some(x=>String(x.id)===id)||verificada(v))return;
   const on=$id('acq-sale-enabled').checked,manual=form.dataset.mode==='manual',before={...v};
   if(on&&manual){
     const cid=$id('acq-sale-campaign').value,aid=$id('acq-sale-ad').value;
     const allowed=campanasParaOrigen().some(c=>c.id===cid)||v.campanaId===cid;
     if(!cid||!allowed||!aid||(aid!=='DIRECTO'&&!anunciosParaOrigen(cid).some(a=>a.id===aid)&&!(v.anuncioId===aid&&v.campanaId===cid)))return showToast('Selecciona una campaña y un anuncio válido.','error');
     v.acqModo='manual';v.marketingOrigen=true;v.campanaId=cid;v.anuncioId=aid==='DIRECTO'?null:aid;v.adquisicion={tipo:'registrada',campanaId:cid,anuncioId:v.anuncioId,clienteId:v.clienteId||null};
   }else{
     if(!on){v.campanaId=null;v.anuncioId=null;delete v.adquisicion;}
     v.acqModo=on?'auto':form.dataset.mode;marcar(v,on);if(on)capturar(v);else v.adquisicion={tipo:'sin_atribuir'};
   }
   if(!persistir()){Object.keys(v).forEach(k=>delete v[k]);Object.assign(v,before);showToast('No se pudo guardar el origen.','error');return;}
   window.OkenIntel?.invalidar();if($id('view-campanas')?.classList.contains('active'))renderCampanas();
   showToast(on&&manual?'Campaña y anuncio guardados.':on?(resolver(v)?'Origen guardado.':'Identificación pendiente de referencia.'): 'Origen de marketing actualizado.');saleDetail(id);
   if(on&&!manual){await refresh(true);if($id('acq-sale-origin')?.dataset.sale===id)saleDetail(id);}
 }
 function saleDetail(id){
   const row=waRows(facts(range)).find(x=>String(x.v.id)===String(id));if(!row)return;
   const {v,a,kind}=row,client=(state.clientes||[]).find(c=>c.id===v.clienteId),camp=OkenMeta.campanas().find(c=>c.id===a?.campanaId),ad=OkenMeta.anuncios().find(ad=>ad.id===a?.anuncioId);
   abrirModal('Factura · '+String(v.id),'<div class="acq-root"><div class="acq-panel"><div class="acq-panel-title"><h4>'+escx(client?.nombre||v.cliente||'Sin cliente')+'</h4><span class="acq-sale-status '+(kind==='verified'?'is-verified':'')+'">'+escx(waLabels[kind])+'</span></div><p class="acq-note">'+escx(date(v.fecha).split('-').reverse().join('/'))+' · Confirmada</p><div class="acq-wa-total">'+escx(money(ventaIngreso(v)))+'</div>'+table(['Artículo','Unidades'],(v.detalle||[]).map(d=>[d.nombre||'Artículo',d.cantidad??'—']),'Sin detalle de artículos.')+'<div class="acq-detail-grid"><label>Campaña<strong>'+escx(camp?.nombre||'—')+'</strong></label><label>Anuncio<strong>'+escx(ad?.nombre||'—')+'</strong></label></div>' + editorOrigenFactura(v,kind) + '</div><button type="button" class="secondary-action" onclick="OkenAcq.back()">Volver a ventas</button></div>','max-w-xl');
   resetScroll();
 }
  async function marcarVenta(id,enabled){
   if(!eligible())return;const v=(state.ventas||[]).find(x=>x.id===id);if(!v||!ventasContables().some(x=>x.id===id))return;
   if(resolver(v)?.tipo==='verificada')return;
   const before={...v};marcar(v,enabled);if(enabled)capturar(v);
   if(!persistir()){Object.keys(v).forEach(k=>delete v[k]);Object.assign(v,before);showToast('No se pudo guardar el origen.','error');saleDetail(id);return;}
   window.OkenIntel?.invalidar();if($id('view-campanas')?.classList.contains('active'))renderCampanas();saleDetail(id);
   showToast(enabled?'Origen de marketing guardado. Oken buscará la referencia automáticamente.':'Declaración de marketing actualizada.');
   if(enabled){await refresh(true);if(document.querySelector('.acq-marketing-origin input')?.dataset.sale===id)saleDetail(id);}
 }
 function trace(f){
   const camps=new Map(OkenMeta.campanas().map(c=>[c.id,c.nombre])),ads=new Map(OkenMeta.anuncios().map(a=>[a.id,a])),clients=new Map((state.clientes||[]).map(c=>[c.id,c.nombre])), dt=x=>x?new Date(x).toLocaleString('es-DO',{dateStyle:'short',timeStyle:'short',timeZone:'America/Santo_Domingo'}):'—';
   const pending=(state.ventas||[]).filter(v=>ventaPendiente(v)&&inPeriod(v.fecha,range)).map(v=>({v,a:resolver(v)})).filter(x=>(!campaign||x.a?.campanaId===campaign)&&(!ad||x.a?.anuncioId===ad));
   const rows=[...f.all.map(x=>({...x,confirmed:true})),...pending.map(x=>({...x,confirmed:false}))].sort((a,b)=>String(b.v.creadoEn||b.v.fecha).localeCompare(String(a.v.creadoEn||a.v.fecha))).map(({v,a,confirmed})=>[v.id,clients.get(v.clienteId)||v.cliente||'Sin cliente',a?.tipo==='verificada'?'Verificada':a?.tipo==='registrada'?'Registrada':declarada(v)?'Marketing · por identificar':'Sin atribución',a?.canal||'—',dt(a?.primeraInteraccion),dt(a?.fechaInteraccion),camps.get(a?.campanaId)||'—',ads.get(a?.anuncioId)?.metaAdsetName||(ads.get(a?.anuncioId)?.metaAdsetId?'ID '+ads.get(a?.anuncioId).metaAdsetId:'—'),ads.get(a?.anuncioId)?.nombre||'—',confirmed?'Confirmada · '+date(v.fecha):'Agendada · '+date(v.fecha_entrega||v.fecha),confirmed?money(ventaIngreso(v)):'—']);
   return '<h4>Histórico de órdenes y evidencia</h4><p class="acq-note">'+pending.length+' pendientes del corte · no generan ventas ni ingresos. Solo se muestran referencias efectivamente recibidas; la primera interacción es la primera registrada por Oken.</p>'+table(['Orden','Cliente','Atribución','Canal','Primera interacción','Referencia publicitaria','Campaña','Conjunto de anuncios','Anuncio','Estado','Ingreso confirmado'],rows,'Sin órdenes en este corte.');
 }
 function toolbar(){
   const adState=cfg?.last_sync?(cfg.last_error?'Meta · último intento con error':cfg.enabled?'Meta conectado':'Meta pausado'):cfg?'Meta pendiente de sincronización':cfgChecked?'Meta sin conectar':'Consultando Meta…';
   const msgState=waStatus();
   return '<div class="acq-toolbar"><label class="acq-period">Período<select class="input-premium" onchange="OkenAcq.period(this.value)">'+opt([['ALL','Histórico'],...months().map(m=>[m,monthName(m)])],period)+'</select></label><div class="acq-statuses"><span class="acq-status '+(cfg?.last_sync&&cfg.enabled&&!cfg.last_error?'is-ok':'')+'">'+escx(adState)+'</span><span class="acq-status '+(connection?.whatsappId&&connection.verified?'is-ok':'')+'">'+escx(msgState)+'</span></div><div class="acq-toolbar-actions"><button class="secondary-action acq-wa-nav" type="button" aria-pressed="'+(view==='channel')+'" onclick="OkenAcq.change(\'channel\')">WhatsApp · ventas</button><button class="secondary-action" type="button" onclick="OkenAcq.reload()" aria-label="Actualizar vista">Actualizar</button><button class="secondary-action" type="button" onclick="OkenGuia.abrir()">Documentación</button></div></div>';
 }
 function paint(){
   if(!active())return;const root=$id('acq-root'),f=facts(range),r=effectiveRange(),cov=coverageInfo();
   if(enMovil()){root.innerHTML=movilHTML(f);window.lucide?.createIcons();return;}
   root.innerHTML=toolbar()+choices()+
    (error?'<p role="status" class="acq-note">'+escx(error)+'</p>':'')+
    (view==='channel'?whatsappView(f):'<div class="acq-intel"><strong>Oken Intelligence</strong><p>'+escx(advice(f))+'</p></div>'+
    executiveKpis(f)+
    (view==='overview'?overview(f):agg.has(view)?aggregate(f):view==='trace'?trace(f):commercial(f)))+
    '<p class="acq-note">Meta disponible desde '+escx(cfg?.start_date?cfg.start_date.split('-').reverse().join('/'):'la primera sincronización')+' · '+(cov.known?cov.days+' días en el corte. ':'Sin días sincronizados en este corte. ')+'Solo ventas confirmadas; última referencia explícita anterior a la orden, hasta 7 días. Las ventas registradas manualmente se distinguen de las verificadas.</p>';
 }
 function leerConexion(r){connectionChecked=true;conversion=r.conversion||null;const c=r.connection;connection=c?{whatsappId:c.whatsapp_id||null,verified:!!c.verified_at,lastReceived:c.last_received||null,wabaId:c.waba_id||null,appId:c.meta_app_id||null}:null}
 async function getConfig(estricto=false){
   const [r,c]=await Promise.all([db().from('oken_meta_config').select('start_date,currency,last_sync,last_error,enabled').eq('workspace',LS_KEY).maybeSingle(),api('status').catch(e=>{if(estricto)throw e;return null})]);
   if(!r.error){cfg=r.data;cfgChecked=true;}
   if(c)leerConexion(c);
 }
 function resetScroll(){const body=$id('mg-body');if(body)body.scrollTop=0;}
 function showDashboard(){abrirModal('Inteligencia de adquisición','<div id="acq-root" class="acq-root acq-dashboard"><p>Cargando…</p></div>','max-w-6xl');resetScroll();paint();}
 async function back(){showDashboard();try{await getConfig();await refresh();}catch(e){error=e.message}if(active())paint();if(active()&&(view==='overview'||agg.has(view)))await loadDimension();}
 async function abrir(){
   if(!eligible())return abrirModal('Inteligencia de adquisición','<p>Disponible en el negocio personal con sesión iniciada.</p>','max-w-md');
   const inherited=OkenMeta.rango();period=inherited?.from?.slice(0,7)||'ALL';range=inherited||null;view='overview';campaign='';ad='';waFilter='relevant';version++;loading=true;datasets.clear();datasetErrors.clear();showDashboard();
   try{await refresh(true);await getConfig();}catch(e){error=e.message}
   if(active()){if(view==='overview'||agg.has(view))await loadDimension();else paint();}
 }
 async function reload(){try{await Promise.all([refresh(true),OkenMeta.refresh?.(true)]);await getConfig()}catch(e){error=e.message}if(view==='overview'||agg.has(view))await loadDimension(true);else paint()}
 function change(v){if(!(v in dimensions))return;view=v;version++;loading=false;if(v==='channel')waFilter='relevant';resetScroll();if(v==='overview'||agg.has(v))loadDimension();else paint()}
 function setCampaign(v){if(v&&!OkenMeta.campanas().some(c=>c.id===v))return;campaign=v;ad='';paint()}
 function setAd(v){if(v&&!OkenMeta.anuncios(campaign||undefined).some(a=>a.id===v))return;ad=v;paint()}
 async function settings(){
   abrirModal('Conectar WhatsApp','<div id="acq-settings" class="acq-root acq-setup"><p>Consultando conexión…</p></div>','max-w-lg');resetScroll();
   const root=$id('acq-settings');
   try{const result=await api('status');if($id('acq-settings')!==root)return;const c=result.connection,configured=!!c?.whatsapp_id,cv=result.conversion;
    leerConexion(result);
    root.innerHTML='<div class="acq-setup-head"><h4>'+ (configured?'WhatsApp conectado':'Identifica tus ventas automáticamente')+'</h4><p class="acq-note">Identifica la campaña y el anuncio del cliente mediante referencias de WhatsApp y etiquetas de Meta verificadas.</p></div>'+
      (configured?'<details class="acq-setup-help"><summary>Datos de conexión existentes</summary>':'')+'<form class="acq-config" id="acq-config"><label>ID del número de WhatsApp<input class="input-premium" name="whatsapp_id" inputmode="numeric" pattern="[0-9]{1,32}" required autocomplete="off" placeholder="ID del número en Meta" value="'+escx(c?.whatsapp_id||'')+'"></label>'+
      '<label>Secreto de la app de Meta<input class="input-premium" name="app_secret" type="password" autocomplete="new-password" '+(c?'placeholder="Conservar secreto actual"':'required placeholder="Secreto de la app"')+'></label>'+
      '<a class="acq-link" href="https://developers.facebook.com/apps/" target="_blank" rel="noopener noreferrer">Abrir Meta para obtener los datos</a>'+
      '<button class="secondary-action acq-primary" type="submit">'+(configured?'Guardar cambios':'Guardar y continuar')+'</button></form>'+(configured?'</details>':'')+
      (configured?'<section class="acq-panel acq-setup-step"><h4>Recepción de WhatsApp</h4><p class="acq-note">'+(c.last_received?'Último contacto recibido: '+escx(new Date(c.last_received).toLocaleString('es-DO')):c.verified_at?'Webhook verificado · aún sin mensajes recibidos.':'Pendiente de validar en Meta.')+'</p><div id="acq-wa-diagnostic" role="status" class="acq-note">Comprobando permisos y suscripción…</div><button class="secondary-action" type="button" id="acq-wa-check">Comprobar conexión</button>'+(!c.waba_id||!c.meta_app_id?'<details class="acq-setup-help"><summary>Vincular cuenta de WhatsApp</summary><form class="acq-config" id="acq-wa-pair"><label>ID de cuenta WhatsApp Business<input class="input-premium" name="waba_id" inputmode="numeric" pattern="[0-9]{1,32}" required></label><label>ID de aplicación Meta<input class="input-premium" name="meta_app_id" inputmode="numeric" pattern="[0-9]{1,32}" required></label><button class="secondary-action" type="submit">Validar cuenta</button></form></details>':'')+'</section><details class="acq-setup-help"><summary>Configuración del webhook</summary><div class="acq-config">'+
      '<label>URL de devolución de llamada<div class="acq-copy"><input class="input-premium" id="acq-callback" readonly value="'+escx(c.callback)+'"><button class="secondary-action" type="button" data-copy="acq-callback">Copiar</button></div></label>'+
      '<label>Token de verificación<div class="acq-copy"><input class="input-premium" id="acq-verify" readonly value="'+escx(c.verify_token)+'"><button class="secondary-action" type="button" data-copy="acq-verify">Copiar</button></div></label><p class="acq-note">En Meta, verifica la URL y suscribe el evento <strong>messages</strong> de WhatsApp. Si recibes llamadas, suscribe también <strong>calls</strong>. Tu número debe estar conectado a WhatsApp Business Platform.</p>'+
      '</div></details>':'')+
      '<details class="acq-setup-help"><summary>Conversiones de Meta (opcional)</summary><section class="acq-panel acq-setup-step"><div class="acq-panel-title"><h4>Conversiones de Meta</h4><small>'+escx(cv?.enabled?'Activadas':cv?'Pausadas':'Pendiente')+'</small></div>'+
      '<p class="acq-note">Envía solo ventas confirmadas con clic publicitario de WhatsApp. No se envían textos de mensajes, teléfonos ni ventas sin referencia.</p>'+
      (cv?'<p class="acq-note">'+knownNum(cv.sent||0)+' recibidas por Meta · '+knownNum(cv.pending||0)+' pendientes · '+knownNum(cv.failed||0)+' con error'+(cv.last_error?' · '+escx(cv.last_error):'')+'</p>':'')+
      (c?.verified_at?'<details class="acq-setup-help" '+''+'><summary>'+(cv?.enabled?'Renovar token':'Activar conversiones')+'</summary><form class="acq-config" id="acq-capi"><label>ID de la cuenta de WhatsApp Business (WABA)<input class="input-premium" name="waba_id" inputmode="numeric" pattern="[0-9]{1,32}" required autocomplete="off" value="'+escx(cv?.waba_id||'')+'" placeholder="ID de la cuenta, no del número"></label><label>Token de conversiones<input class="input-premium" name="token" type="password" required autocomplete="new-password" placeholder="Token con permisos de eventos"></label><p class="acq-note">El token necesita whatsapp_business_management y whatsapp_business_manage_events. Al activar, se vincula el dataset de Meta y se comparten las nuevas compras confirmadas, utilizando el ID del clic y el importe en RD$.</p><button class="secondary-action acq-primary" type="submit">'+(cv?.enabled?'Renovar conexión':'Activar envío automático')+'</button></form></details>':'<p class="acq-note">Primero guarda y valida la conexión de WhatsApp.</p>')+
      (cv?.enabled?'<button class="secondary-action" type="button" id="acq-capi-pause">Pausar conversiones</button>':'')+'</section></details>'+
      '<button type="button" class="acq-link" onclick="OkenGuia.abrir(\'whatsapp\')">Ver los pasos para conectar</button>'+
      '<button type="button" class="secondary-action" onclick="OkenAcq.back()">Volver a ventas</button>';
    if(configured){
      const check=async(fields={})=>{const target=$id('acq-wa-diagnostic'),button=$id('acq-wa-check');if(!target||!button)return;button.disabled=true;target.textContent='Comprobando conexión con Meta…';try{const result=await api('whatsapp_diagnose',fields);if($id('acq-settings')!==root)return;if(!result.diagnostic?.state)throw Error('No se recibió el resultado de la comprobación. Inténtalo de nuevo.');diagnostic=result.diagnostic;const d=diagnostic;const mark=(v)=>v===true?'Confirmado':v===false?'Pendiente':'No comprobado';target.innerHTML='<strong>'+escx(DIAGNOSTICO[d.state]||'Pendiente de comprobación')+'</strong><p>Número: '+mark(d.phone_match)+' · aplicación: '+mark(d.app_subscribed)+' · mensajes: '+mark(d.messages_subscribed)+' · webhook: '+mark(d.callback_matches)+' · permiso: '+mark(d.messaging_permission)+'</p>'+((d.state==='permission_missing'||d.state==='management_missing'||d.state==='token_missing')?'<button class="secondary-action" type="button" onclick="OkenMeta.ajustes()">Renovar token de Meta</button>':'')+(DIAG_OK.includes(d.state)?'':'<button class="acq-link" type="button" onclick="OkenGuia.abrir(\'problemas\')">Cómo resolverlo</button>');if(fields.waba_id&&d.phone_match&&d.app_subscribed){showToast('Cuenta de WhatsApp vinculada.');settings()}window.dispatchEvent(new Event('oken-acq-origin'));}catch(e){if($id('acq-settings')===root)target.textContent=e.message;}finally{button.disabled=false;}};
      $id('acq-wa-check').onclick=()=>check();if($id('acq-wa-pair'))$id('acq-wa-pair').onsubmit=e=>{e.preventDefault();check(Object.fromEntries(new FormData(e.target)))};check();
    }
    root.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',async()=>{const input=$id(b.dataset.copy);if(!input)return;try{await navigator.clipboard.writeText(input.value);b.textContent='Copiado'}catch{input.focus();input.select();showToast('Copia el valor seleccionado.')}}));
    $id('acq-config').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button'),fields=Object.fromEntries(new FormData(e.target));fields.whatsapp_id=String(fields.whatsapp_id||'').trim();if(!/^[0-9]{1,32}$/.test(fields.whatsapp_id)){showToast('Indica el ID del número de WhatsApp.','error');return;}if(c?.page_id)fields.page_id=c.page_id;if(c?.instagram_id)fields.instagram_id=c.instagram_id;b.disabled=true;try{await api('configure',fields);showToast('Conexión guardada. Valida el webhook en Meta.');settings()}catch(err){showToast(err.message,'error');b.disabled=false}};
    if($id('acq-capi'))$id('acq-capi').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button'),fields=Object.fromEntries(new FormData(e.target));b.disabled=true;try{await api('capi_configure',fields);e.target.reset();showToast('Conversiones conectadas. Esperando ventas con clic verificable.');settings()}catch(err){showToast(err.message,'error');b.disabled=false}};
    if($id('acq-capi-pause'))$id('acq-capi-pause').onclick=async e=>{e.currentTarget.disabled=true;try{await api('capi_pause');showToast('Envío de conversiones pausado.');settings()}catch(err){showToast(err.message,'error');if($id('acq-capi-pause'))$id('acq-capi-pause').disabled=false}};
   }catch(e){if($id('acq-settings')===root)root.innerHTML='<p class="acq-note">'+escx(e.message)+'</p><button class="secondary-action" onclick="OkenAcq.back()">Volver</button>'}
 }
 
 addEventListener('oken-finanzas-actualizadas',()=>window.dispatchEvent(new Event('oken-acq-origin')));addEventListener('nube-lista',()=>refresh());addEventListener('load',()=>setTimeout(()=>refresh(),4000));addEventListener('online',()=>refresh());document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});setInterval(()=>{if(!document.hidden)refresh()},120000);
 return Object.freeze({buscador,olvidar,conexiones,consultar,diagnosticar,abrir,refresh,contactos,temporales,temporalesHTML,datosWhatsapp,vincularSeguimiento,clienteGuardado,coinciden,etiquetaCliente,lookupClient,linkLabel,reload,change,period:setPeriod,campaign:setCampaign,ad:setAd,settings,back,waSelect,saleDetail,saleMode,saleCampaign,saveSaleOrigin,marcarVenta,marcar,declarada,verificada,origenPOS,origenOrden,capturar,atribuirVista,insight});
})();
