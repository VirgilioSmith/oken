
/* Oken: Meta Marketing read-only incremental synchronization. No token in browser storage or logs. */
const URL_DB=Deno.env.get("SUPABASE_URL")!;
const SERVICE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON=Deno.env.get("SUPABASE_ANON_KEY")!;
const VERSION="v27.0";
const ORIGINS=new Set(["https://virgiliosmith.github.io"]);
const DAY=/^\d{4}-\d{2}-\d{2}$/;
class SafeError extends Error {}
const fail=(m:string):never=>{throw new SafeError(m)};
const safe=(e:unknown)=>e instanceof SafeError?e.message:"No se pudo completar la sincronización. Inténtalo nuevamente.";
const add=(d:string,n:number)=>{const v=new Date(d+"T12:00:00Z");v.setUTCDate(v.getUTCDate()+n);return v.toISOString().slice(0,10)};
function today(zone="America/Santo_Domingo"){try{const parts=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());return ["year","month","day"].map(k=>parts.find(p=>p.type===k)!.value).join("-")}catch{return new Date().toISOString().slice(0,10)}}
function validDate(d:unknown):d is string{if(typeof d!=="string"||!DAY.test(d))return false;const v=new Date(d+"T12:00:00Z");return Number.isFinite(v.getTime())&&v.toISOString().slice(0,10)===d}
function validId(x:unknown):x is string{return typeof x==="string"&&/^\d{1,32}$/.test(x)}
function str(x:unknown,max=500){return typeof x==="string"?x.slice(0,max):""}
const min=(a:string,b:string)=>a<b?a:b, max=(a:string,b:string)=>a>b?a:b;
const qs=(p:Record<string,string>)=>new URLSearchParams(p).toString();
async function db(path:string,opts:RequestInit={},key=SERVICE){
  const r=await fetch(URL_DB+path,{...opts,redirect:"error",signal:AbortSignal.timeout(18000),headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",...(opts.headers||{})}});
  if(!r.ok)throw new SafeError("No se pudo guardar o consultar la configuración de Meta.");
  if(r.status===204)return null;const body=await r.text();return body?JSON.parse(body):null;
}
const rpc=(name:string,params:Record<string,unknown>)=>db("/rest/v1/rpc/"+name,{method:"POST",body:JSON.stringify(params)});
const configQuery=(user:string,workspace:string)=>qs({user_id:"eq."+user,workspace:"eq."+workspace,select:"*"});
async function config(user:string,workspace:string){return (await db("/rest/v1/oken_meta_config?"+configQuery(user,workspace)))?.[0]||null}
async function auth(req:Request){
  const bearer=req.headers.get("Authorization")||"";
  if(!/^Bearer [^ ]+$/.test(bearer))fail("Inicia sesión en Oken.");
  const r=await fetch(URL_DB+"/auth/v1/user",{headers:{apikey:ANON,Authorization:bearer},redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!r.ok)fail("Tu sesión expiró. Vuelve a entrar en Oken.");
  const u=await r.json();if(!u.id)fail("Tu sesión no es válida.");return String(u.id);
}
async function graph(token:string,path:string,params:Record<string,string>={}){
  const r=await fetch("https://graph.facebook.com/"+VERSION+"/"+path+"?"+qs(params),{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(20000)});
  const d=await r.json().catch(()=>({}));
  if(!r.ok||d.error){
    const code=Number(d.error?.code);
    if(code===190)fail("El token de Meta venció o fue revocado. Renueva la conexión en Ajustes.");
    if([4,17,32,613,80004].includes(code)||r.status===429)fail("Meta limitó temporalmente la consulta. Se reintentará automáticamente.");
    if([10,200,294].includes(code)||r.status===401||r.status===403)fail("Meta no concedió acceso de lectura a esta cuenta publicitaria. Revisa ads_read.");
    fail("Meta rechazó "+(path.endsWith("/campaigns")?"el directorio de campañas":path.endsWith("/ads")?"el directorio de anuncios":path.endsWith("/insights")?"los resultados publicitarios":"la consulta")+" (código "+(Number.isFinite(code)?code:r.status)+(Number.isFinite(Number(d.error?.error_subcode))?", subcódigo "+Number(d.error.error_subcode):"")+").");
  }
  return d;
}
async function pages(token:string,path:string,params:Record<string,string>){
  const result:any[]=[];let after="",seen=new Set<string>();
  for(let i=0;i<250;i++){
    const d=await graph(token,path,{...params,limit:"200",...(after?{after}:{})});
    if(!Array.isArray(d.data))fail("Meta devolvió una respuesta incompleta.");
    result.push(...d.data);
    if(!d.paging?.next)return result;
    after=d.paging?.cursors?.after;
    if(!after||seen.has(after))fail("Meta devolvió una paginación incompleta.");seen.add(after);
  }
  fail("La consulta de Meta superó el límite seguro de páginas; se conserva el historial anterior.");
}
async function validate(token:string,account:string){
  const act=await graph(token,"act_"+account,{fields:"id,name,currency,timezone_name"});
  if(String(act.id)!=="act_"+account&&String(act.id)!==account)fail("La cuenta publicitaria no coincide.");
  if(!["DOP","USD"].includes(act.currency))fail("Oken admite cuentas publicitarias en DOP o USD.");
  // Read-only integration: no Meta writes are implemented. Reject ads_management if permissions can be inspected.
  let permissions:any=null;try{permissions=await graph(token,"me/permissions",{fields:"permission,status"})}catch(e){if(e instanceof SafeError&&e.message.includes("venció"))throw e}
  if(Array.isArray(permissions?.data)){
    const granted=permissions.data.filter((p:any)=>p.status==="granted").map((p:any)=>p.permission);
    if(granted.includes("ads_management"))fail("Usa un token con permiso ads_read, sin ads_management.");
    if(granted.length&&!granted.includes("ads_read"))fail("El token debe incluir ads_read.");
  }
  await graph(token,"act_"+account+"/insights",{fields:"spend",level:"account",date_preset:"today",limit:"1"});
  return {name:str(act.name)||"Cuenta "+account,currency:act.currency,timezone:str(act.timezone_name,100)||"America/Santo_Domingo"};
}
async function directory(token:string,account:string){
  const campaign=new Map<string,any>(),ad=new Map<string,any>();
  const root="act_"+account;
  const cf="id,name,effective_status,objective",af="id,name,campaign_id,adset_id,adset{name},effective_status";
  // The account directory rejects DELETED; historical deleted ads are retained by existing upserts and Insights stubs.
  for(const archived of [false,true]){
    const filter=archived?{effective_status:JSON.stringify(["ARCHIVED"])}:{};
    const [cs,as]=await Promise.all([pages(token,root+"/campaigns",{fields:cf,...filter}),pages(token,root+"/ads",{fields:af,...filter})]);
    for(const c of cs)if(validId(c.id))campaign.set(c.id,{meta_id:c.id,name:str(c.name)||c.id,status:str(c.effective_status,80)||null,objective:str(c.objective,80)||null});
    for(const a of as)if(validId(a.id)&&validId(a.campaign_id))ad.set(a.id,{meta_id:a.id,campaign_id:a.campaign_id,name:str(a.name)||a.id,status:str(a.effective_status,80)||null,adset_id:validId(a.adset_id)?a.adset_id:null,adset_name:validId(a.adset_id)?str(a.adset?.name)||null:null});
  }
  return {campaign,ad};
}
async function rates(currency:string,from:string,to:string){
  if(currency==="DOP")return (_:string)=>1;
  const url="https://api.frankfurter.dev/v2/rates?"+qs({base:"USD",quotes:"DOP",from:add(from,-10),to});
  const r=await fetch(url,{headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)});
  if(!r.ok)fail("No se pudo obtener la tasa histórica USD/DOP. No se alteraron esos días.");
  const rows=await r.json();
  if(!Array.isArray(rows))fail("No se pudo verificar la tasa histórica USD/DOP.");
  const history=rows.filter((x:any)=>validDate(x.date)&&Number.isFinite(Number(x.rate))&&Number(x.rate)>30&&Number(x.rate)<150).sort((a:any,b:any)=>String(a.date).localeCompare(b.date));
  return (d:string)=>{const x=history.filter((a:any)=>a.date<=d&&a.date>=add(d,-10)).at(-1);if(!x)fail("Falta la tasa USD/DOP del "+d+". Se conserva el histórico anterior.");return Number(x.rate)};
}
async function batch(c:any,token:string,lease:string,from:string,to:string,dir:{campaign:Map<string,any>,ad:Map<string,any>},advance:boolean){
  const raw=await pages(token,"act_"+c.account_id+"/insights",{fields:"campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,date_start,date_stop,spend,actions",level:"ad",time_increment:"1",time_range:JSON.stringify({since:from,until:to}),action_report_time:"impression"});
  const rate=raw.length?await rates(c.currency,from,to):(_:string)=>1;
  const rows=new Map<string,any>();
  for(const r of raw){
    if(!validId(r.campaign_id)||!validId(r.ad_id)||!validDate(r.date_start)||r.date_start!==r.date_stop||r.date_start<from||r.date_start>to)fail("Meta devolvió fechas o identificadores inconsistentes.");
    const spend=Number(r.spend);if(!Number.isFinite(spend)||spend<0)fail("Meta devolvió una inversión no válida.");
    const msgs=(Array.isArray(r.actions)?r.actions:[]).filter((a:any)=>a.action_type==="onsite_conversion.messaging_conversation_started_7d");
    if(msgs.length>1)fail("Meta devolvió mensajes duplicados para un anuncio.");
    const messages=msgs.length?Number(msgs[0].value):0;if(!Number.isSafeInteger(messages)||messages<0)fail("Meta devolvió un conteo de mensajes no válido.");
    if(!dir.campaign.has(r.campaign_id))dir.campaign.set(r.campaign_id,{meta_id:r.campaign_id,name:str(r.campaign_name)||r.campaign_id,status:null,objective:null});
    if(!dir.ad.has(r.ad_id))dir.ad.set(r.ad_id,{meta_id:r.ad_id,campaign_id:r.campaign_id,name:str(r.ad_name)||r.ad_id,status:null});
     const entry=dir.ad.get(r.ad_id);if(validId(r.adset_id)&&(!entry.adset_id||entry.adset_id===r.adset_id)){entry.adset_id=r.adset_id;if(!entry.adset_name)entry.adset_name=str(r.adset_name)||null;}
    const key=r.ad_id+":"+r.date_start;
    if(rows.has(key))fail("Meta devolvió más de una fila por anuncio y día.");
    rows.set(key,{ad_id:r.ad_id,campaign_id:r.campaign_id,day:r.date_start,spend,messages,rate:spend===0?1:rate(r.date_start)});
  }
  // Historical ads with zero spend may appear only in the directory; ensure parent exists.
  for(const a of dir.ad.values())if(!dir.campaign.has(a.campaign_id))dir.campaign.set(a.campaign_id,{meta_id:a.campaign_id,name:a.campaign_id,status:null,objective:null});
  await rpc("oken_meta_apply",{p_user:c.user_id,p_workspace:c.workspace,p_lease:lease,p_from:from,p_to:to,p_campaigns:[...dir.campaign.values()],p_ads:[...dir.ad.values()],p_rows:[...rows.values()],p_advance:advance});
}

/* Separate dimension datasets: never join demographics/placement to individual clients. */
const breakdowns:Record<string,string[]>={
 placement:["publisher_platform","platform_position"],demographic:["age","gender"],country:["country"],region:["region"],device:["impression_device"]
};
async function syncDimensions(c:any,token:string,lease:string,from:string,to:string){
 const range=(dimension:string)=>qs({user_id:"eq."+c.user_id,workspace:"eq."+c.workspace,dimension:"eq."+dimension});
 const update=(dimension:string,status:string,detail:string|null)=>db("/rest/v1/oken_acq_status?on_conflict=user_id,workspace,dimension",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({user_id:c.user_id,workspace:c.workspace,dimension,status,detail,last_attempt:new Date().toISOString()})});
 async function run(d:string,keys:string[],a:string,b:string){
   const raw=await pages(token,"act_"+c.account_id+"/insights",{fields:"ad_id,date_start,date_stop,spend,actions",level:"ad",time_increment:"1",time_range:JSON.stringify({since:a,until:b}),action_report_time:"impression",breakdowns:keys.join(",")});
   const rows=new Map();
   for(const r of raw){
     if(!validId(r.ad_id)||!validDate(r.date_start)||r.date_start!==r.date_stop||r.date_start<a||r.date_start>b)fail("Fechas o anuncios de desglose inconsistentes.");
     const spend=Number(r.spend);if(!Number.isFinite(spend)||spend<0)fail("Inversión de desglose inválida.");
     const parts=keys.map(k=>str(r[k],100)||"unknown"),bucket=parts.join("|"),key=r.ad_id+"|"+r.date_start+"|"+bucket;
     const msgs=(Array.isArray(r.actions)?r.actions:[]).filter((x:any)=>x.action_type==="onsite_conversion.messaging_conversation_started_7d");
     const messages=msgs.length===1?Number(msgs[0].value):null;
     if(msgs.length>1||messages!==null&&(!Number.isSafeInteger(messages)||messages<0)||rows.has(key))fail("Desglose duplicado o incompleto.");
     rows.set(key,{day:r.date_start,ad_id:r.ad_id,bucket,label:parts.join(" · "),spend,messages});
   }
   await rpc("oken_acq_apply",{p_user:c.user_id,p_workspace:c.workspace,p_lease:lease,p_dimension:d,p_from:a,p_to:b,p_rows:[...rows.values()]});
 }
 await Promise.all(Object.entries(breakdowns).map(async([d,keys])=>{
   try{
     await run(d,keys,from,to);
     // One bounded historical chunk per cycle; retain existing daily history if Meta rejects a query.
     if(c.start_date<from){
       const seen=new Set<string>();let complete=false;
       for(let i=0;i<20;i++){
         const covered=await db("/rest/v1/oken_acq_coverage?"+range(d)+"&select=day&day=lt."+from+"&order=day&offset="+(i*1000)+"&limit=1000");
         for(const x of covered||[])seen.add(x.day);
         if((covered||[]).length<1000){complete=true;break}
       }
       let start=c.start_date;while(start<from&&seen.has(start))start=add(start,1);
       if(complete&&start<from)await run(d,keys,start,min(add(start,6),add(from,-1)));
     }
     await update(d,"ok",null);
   }catch(e){try{await update(d,"error",safe(e))}catch{}}
 }));
}

async function sync(user:string,workspace:string){
  const lease=crypto.randomUUID();
  const c=(await rpc("oken_meta_claim",{p_user:user,p_workspace:workspace,p_lease:lease}))?.[0];
  if(!c)return;
  let error:string|null=null;
  try{
    const token=await rpc("oken_meta_token",{p_id:c.secret_id});if(!token)fail("No se encontró el token. Configura Meta de nuevo.");
    const current=today(c.timezone),recent=max(c.start_date,add(current,-7));
    try{
      const dir=await directory(token,c.account_id);
      // Update recent days first, then advance the initial daily history in chunks.
      await batch(c,token,lease,recent,current,dir,c.next_date>=recent);
      if(c.next_date<recent){const end=min(add(c.next_date,20),add(recent,-1));await batch(c,token,lease,c.next_date,end,dir,true)}
    }catch(e){error=safe(e)}
    // Acquisition breakdowns may remain available if the directory or consolidated endpoint fails.
    try{await syncDimensions(c,token,lease,recent,current)}catch{/* Existing Marketing sync is independent. */}
  }catch(e){error=safe(e)}
  finally{
    try{await rpc("oken_acq_reconcile",{p_user:user,p_workspace:workspace})}catch{/* No financial state is modified. */}
    try{await rpc("oken_meta_finish",{p_user:user,p_workspace:workspace,p_lease:lease,p_error:error})}catch{}
  }
}
function bg(p:Promise<unknown>){const rt=(globalThis as any).EdgeRuntime;if(rt?.waitUntil)rt.waitUntil(p.catch(()=>{}));else p.catch(()=>{})}
Deno.serve(async req=>{
  const origin=req.headers.get("Origin")||"";
  const headers:Record<string,string>={"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
  if(ORIGINS.has(origin)){headers["Access-Control-Allow-Origin"]=origin;headers["Access-Control-Allow-Headers"]="authorization, apikey, content-type, x-client-info";headers["Access-Control-Allow-Methods"]="POST, OPTIONS"}
  const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if(req.method==="OPTIONS")return ORIGINS.has(origin)?new Response(null,{status:204,headers}):response({error:"Origen no permitido."},403);
  if(req.method!=="POST"||(origin&&!ORIGINS.has(origin)))return response({error:"Solicitud no permitida."},403);
  try{
    const cron=req.headers.get("x-oken-cron-key");
    if(cron){
      if(cron.length!==64||!(await rpc("oken_meta_cron_valid",{p_key:cron})))return response({error:"No autorizado."},401);
      const configs=await db("/rest/v1/oken_meta_config?select=user_id,workspace&enabled=eq.true&order=last_attempt.asc.nullsfirst&limit=10");
      bg(Promise.all(configs.map((c:any)=>sync(c.user_id,c.workspace))));
      // Separate work from the Marketing insights lease, so conversion errors cannot block it.
      bg(Promise.all(configs.map(async(c:any)=>{try{await fetch(URL_DB+"/functions/v1/oken-acquisition",{method:"POST",headers:{Authorization:"Bearer "+SERVICE,apikey:SERVICE,"Content-Type":"application/json"},body:JSON.stringify({action:"dispatch",user_id:c.user_id,workspace:c.workspace}),redirect:"error",signal:AbortSignal.timeout(85000)})}catch{}})));
      return response({ok:true,scheduled:configs.length},202);
    }
    const user=await auth(req),body=await req.json().catch(()=>({})),workspace=str(body.workspace,110);
    if(!/^(oken_|elbien_|empeiria_)[A-Za-z0-9_\-]{1,100}$/.test(workspace))return response({error:"Negocio no válido."},400);
    const c=await config(user,workspace);
    if(body.action==="configure"){
      const account=str(body.account,40).replace(/^act_/,""),start=body.start_date;
      if(!validId(account)||!validDate(start)||start>today())return response({error:"Indica una cuenta publicitaria y fecha de inicio válidas."},400);
      if(c&&c.account_id!==account)return response({error:"La cuenta vinculada conserva su histórico. Usa otro negocio para otra cuenta de Meta."},409);
      if(c?.lease_until&&new Date(c.lease_until)>new Date())return response({error:"Hay una sincronización en curso. Intenta guardar cuando termine."},409);
      const supplied=typeof body.token==="string"?body.token.trim():"";
      if(supplied.length>5000)return response({error:"Token no válido."},400);
      const token=supplied||(c?await rpc("oken_meta_token",{p_id:c.secret_id}):null);
      if(!token)return response({error:"Introduce un token de Meta con ads_read."},400);
      const info=await validate(token,account);
      await rpc("oken_meta_configure",{p_user:user,p_workspace:workspace,p_account:account,p_name:info.name,p_currency:info.currency,p_timezone:info.timezone,p_start:start,p_token:supplied||null,p_enabled:true});
      bg(sync(user,workspace));return response({ok:true,queued:true},202);
    }
    if(!c)return response({error:"Primero vincula Meta en Ajustes."},400);
    if(body.action==="sync"){
      if(!c.enabled)return response({error:"La integración está pausada."},409);
      bg(sync(user,workspace));return response({ok:true,queued:true},202);
    }
    if(body.action==="pause"){
      await db("/rest/v1/oken_meta_config?"+qs({user_id:"eq."+user,workspace:"eq."+workspace}),{method:"PATCH",body:JSON.stringify({enabled:false,updated_at:new Date().toISOString()})});
      return response({ok:true});
    }
    return response({error:"Acción no válida."},400);
  }catch(e){return response({error:safe(e)},e instanceof SafeError?400:500)}
});
