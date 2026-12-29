/* Oken: signed WhatsApp acquisition and explicitly enabled verified purchase reporting. No message or call content stored; only the public username and the business-scoped user ID identify a contact without phone. */
const URL_DB=Deno.env.get("SUPABASE_URL")!;
const SERVICE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON=Deno.env.get("SUPABASE_ANON_KEY")!;
const ORIGIN="https://virgiliosmith.github.io";
const id=(x:unknown)=>typeof x==="string"&&/^\d{1,32}$/.test(x)?x:null;
// Business-scoped user ID: Meta sends it instead of the phone when a person adopts a username.
const bsuid=(x:unknown)=>typeof x==="string"&&/^[A-Z]{2}\.[A-Za-z0-9.]{1,128}$/.test(x)?x:null;
const alias=(x:unknown)=>typeof x==="string"&&/^@?[\p{L}\p{N}._]{1,64}$/u.test(x)?x.replace(/^@/,""):null;
const uuid=(x:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const qs=(x:Record<string,string>)=>new URLSearchParams(x).toString();
const enc=new TextEncoder();
const hex=(x:ArrayBuffer)=>Array.from(new Uint8Array(x),n=>n.toString(16).padStart(2,"0")).join("");
const digest=async(x:string)=>hex(await crypto.subtle.digest("SHA-256",enc.encode(x)));
function equal(a:string,b:string){if(a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0}
async function signature(secret:string,raw:ArrayBuffer,sig:string){
 if(!/^sha256=[0-9a-f]{64}$/i.test(sig))return false;
 const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return equal("sha256="+hex(await crypto.subtle.sign("HMAC",key,raw)),sig.toLowerCase());
}
async function db(path:string,opts:RequestInit={}){
 const r=await fetch(URL_DB+path,{...opts,redirect:"error",signal:AbortSignal.timeout(15000),headers:{apikey:SERVICE,Authorization:"Bearer "+SERVICE,"Content-Type":"application/json",...(opts.headers||{})}});
 if(!r.ok)throw Error("database");const t=await r.text();return t?JSON.parse(t):null;
}
const rpc=(name:string,body:any)=>db("/rest/v1/rpc/"+name,{method:"POST",body:JSON.stringify(body)});
const connections="/rest/v1/oken_acq_connections?";
const publicCols="connection_id,whatsapp_id,page_id,instagram_id,verified_at,last_received,waba_id,meta_app_id";
async function status(user:string,workspace:string){
 const c=(await db(connections+qs({user_id:"eq."+user,workspace:"eq."+workspace,select:publicCols})))?.[0];
 if(!c)return {ok:true,connection:null,conversion:null};
 const v=await rpc("oken_acq_secret",{p_id:c.connection_id});
 return {ok:true,connection:{...c,callback:URL_DB+"/functions/v1/oken-acquisition?connection="+c.connection_id,verify_token:v?.verify||""},conversion:await rpc("oken_acq_capi_status",{p_user:user,p_workspace:workspace})};
}
function collect(body:any,c:any){
 const out:any[]=[];
 const push=(channel:string,asset:string,contact:unknown,stamp:unknown,mid:unknown,ad:unknown,click:unknown=null,waba:unknown=null,who:any={},call:unknown=null)=>{
  const user=channel==="WhatsApp"?bsuid(who.user_id):null;
  let ref=id(contact);if(channel==="WhatsApp"&&!/^\d{8,16}$/.test(ref||""))ref=user;if(!ref)return;
  if(channel==="WhatsApp"&&/^(809|829|849)\d{7}$/.test(ref))ref="1"+ref;
  let n=Number(stamp);if(n>1e12)n/=1000;
  if(!Number.isFinite(n)||n<946684800||n>Date.now()/1000+300)return;
  const occurred_at=new Date(n*1000).toISOString();
  const clickId=typeof click==="string"&&click.length>=1&&click.length<=2048&&!/[\s\x00-\x1f\x7f]/.test(click)?click:null;
  out.push({channel,asset_id:asset,contact_ref:ref,occurred_at,ad_id:id(ad),click_id:clickId,waba_id:id(waba),contact_user_id:user,contact_username:alias(who.username),mid:typeof mid==="string"?mid.slice(0,250):"",call:typeof call==="string"&&call?call.slice(0,250):null});
 };
 for(const e of Array.isArray(body?.entry)?body.entry:[]){
  if(body.object==="whatsapp_business_account"){
   for(const ch of Array.isArray(e.changes)?e.changes:[]){
    const v=ch.value;if(!["messages","calls"].includes(ch.field)||!c.whatsapp_id||String(v?.metadata?.phone_number_id||"")!==c.whatsapp_id||c.waba_id&&String(e.id)!==String(c.waba_id))continue;
    const people=Array.isArray(v.contacts)?v.contacts:[];
    // Calls: only who called and when. Calls placed by the business are ignored.
    if(ch.field==="calls"){
     for(const k of Array.isArray(v.calls)?v.calls:[]){
      if(!k?.id||/business/i.test(String(k.direction||""))||k.from&&String(k.from).replace(/\D/g,"")===String(v.metadata?.display_phone_number||"").replace(/\D/g,""))continue;
      const person=people.find((x:any)=>k.from_user_id&&x.user_id===k.from_user_id||k.from&&x.wa_id===k.from)||(v.calls.length===1&&people.length===1?people[0]:null);
      push("WhatsApp",c.whatsapp_id,k.from||person?.wa_id,k.timestamp,null,null,null,e.id,{user_id:k.from_user_id||person?.user_id,username:person?.profile?.username},k.id);
     }
     continue;
    }
    for(const m of Array.isArray(v.messages)?v.messages:[]){
     if(!m.id||m.type==="system")continue;
     const ref=m.referral;
     const type=String(ref?.source_type||"").toLowerCase(),source=id(ref?.source_id),explicit=id(ref?.ad_id);
     // Only an explicit ad reference is evidence. Post references and contradictory IDs are never attributed.
     const ad=(type==="ad"||(!type&&explicit))&&!(source&&explicit&&source!==explicit)?(type==="ad"?source||explicit:explicit):null;
     const sender=m.from||(v.messages.length===1&&v.contacts?.length===1?v.contacts[0].wa_id:null);
     const person=people.find((x:any)=>m.from_user_id&&x.user_id===m.from_user_id||m.from&&x.wa_id===m.from)||(v.messages.length===1&&people.length===1?people[0]:null);
     push("WhatsApp",c.whatsapp_id,sender,m.timestamp,m.id,ad,ad?ref?.ctwa_clid:null,e.id,{user_id:m.from_user_id||person?.user_id,username:person?.profile?.username});
    }
   }
  }else if(body.object==="page"||body.object==="instagram"){
   const channel=body.object==="page"?"Messenger":"Instagram",asset=channel==="Messenger"?c.page_id:c.instagram_id;
   if(!asset||String(e.id)!==asset)continue;
   const items=[...(Array.isArray(e.messaging)?e.messaging:[]),...(Array.isArray(e.changes)?e.changes.filter((x:any)=>["messages","messaging_referrals","messaging_postbacks"].includes(x.field)).map((x:any)=>x.value):[])];
   for(const m of items){
    if(!m||m.message?.is_echo||m.sender?.id===asset||String(m.recipient?.id)!==asset)continue;
    const ref=m.referral||m.postback?.referral||m.message?.referral;
    if(!m.message&&!m.postback&&!ref)continue;
    push(channel,asset,m.sender?.id,m.timestamp||e.time,m.message?.mid||m.postback?.mid,(ref?.source==="ADS"||ref?.source==="AD")?ref.ad_id:null);
   }
  }
 }
 return out;
}
class MetaError extends Error{constructor(message:string,public retry=false){super(message)}}
async function graph(token:string,path:string,method="GET",params:Record<string,string>={},payload?:any){
 const r=await fetch("https://graph.facebook.com/v27.0/"+path+(Object.keys(params).length?"?"+qs(params):""),{method,headers:{Authorization:"Bearer "+token,Accept:"application/json","Content-Type":"application/json"},redirect:"error",signal:AbortSignal.timeout(15000),...(payload?{body:JSON.stringify(payload)}:{})});
 const d=await r.json().catch(()=>({}));if(!r.ok||d.error){
  const code=Number(d.error?.code)||r.status,retry=r.status===429||r.status>=500||[4,17,32,613,80004].includes(code);
  throw new MetaError(code===190?"Token de Meta vencido o revocado.":[10,200,294,401,403].includes(code)?"Permisos insuficientes en Meta. Revisa whatsapp_business_management y whatsapp_business_manage_events.":"Meta rechazó la solicitud (código "+code+").",retry);
 }return d;
}
// Only check the existing app and webhook; no number registration or credential replacement.
async function messageSubscription(c:any,app:string){
 const result={messages_subscribed:null as boolean|null,callback_matches:null as boolean|null,webhook_active:null as boolean|null};
 try{
   const secret=await rpc("oken_acq_secret",{p_id:c.connection_id});
   if(!secret?.secret)return result;
   const d=await graph(app+"|"+secret.secret,app+"/subscriptions");
   if(!Array.isArray(d.data))return result;
   const rows=d.data.filter((r:any)=>r.object==="whatsapp_business_account");
   if(!rows.length)return {messages_subscribed:false,callback_matches:false,webhook_active:false};
   const wanted=new URL(URL_DB+"/functions/v1/oken-acquisition?connection="+c.connection_id);
   const same=(x:any)=>{try{const u=new URL(x);return u.origin===wanted.origin&&u.pathname===wanted.pathname&&u.searchParams.get("connection")===wanted.searchParams.get("connection")}catch{return false}};
   const row=rows.find((r:any)=>same(r.callback_url))||rows[0];
   return {messages_subscribed:Array.isArray(row.fields)?row.fields.some((f:any)=>(typeof f==="string"?f:f?.name)==="messages"):null,callback_matches:same(row.callback_url),webhook_active:typeof row.active==="boolean"?row.active:null};
 }catch{return result}
}
// A diagnostic is read-only; it reuses the protected marketing credential for the same workspace.
async function whatsappDiagnostic(user:string,workspace:string,requestedWaba=null as string|null,requestedApp=null as string|null){
 const filter={user_id:"eq."+user,workspace:"eq."+workspace};
 const c=(await db(connections+qs({...filter,select:publicCols})))?.[0];
 const base={verified:!!c?.verified_at,received:!!c?.last_received,last_received:c?.last_received||null,phone_match:null as boolean|null,app_subscribed:null as boolean|null,messaging_permission:null as boolean|null,management_permission:null as boolean|null};
 if(!c?.whatsapp_id)return {...base,state:"not_configured"};
 const waba=requestedWaba||id(c.waba_id),app=requestedApp||id(c.meta_app_id);
 if(!waba||!app)return {...base,state:"account_unknown"};
 if(requestedWaba&&requestedApp){
  try{const secrets=await rpc("oken_acq_secret",{p_id:c.connection_id});
   const info=await graph(app+"|"+secrets.secret,app,"GET",{fields:"id"});
   if(String(info.id)!==app)return {...base,state:"app_mismatch"};
  }catch{return {...base,state:"app_mismatch"}}
 }
 const cfg=(await db("/rest/v1/oken_meta_config?"+qs({...filter,select:"secret_id"})))?.[0];
 if(!cfg?.secret_id)return {...base,state:"token_missing"};
 const token=await rpc("oken_meta_token",{p_id:cfg.secret_id});
 if(typeof token!=="string"||!token)return {...base,state:"token_missing"};
 async function has(path:string,test:(x:any)=>boolean,params:Record<string,string>={}):Promise<boolean|null>{
  try{let after="";for(let i=0;i<10;i++){
   const page=await graph(token,path,"GET",{...params,limit:"100",...(after?{after}:{})});
   if(!Array.isArray(page.data))return null;
   if(page.data.some(test))return true;
   const next=page.paging?.next&&page.paging?.cursors?.after;
   if(!next)return false;if(next===after)return null;after=String(next);
  }}catch{}return null;
 }
 const [perms,phoneMatch,appSubscribed,subscription]=await Promise.all([
  graph(token,"me/permissions").catch(()=>null),
  has(waba+"/phone_numbers",x=>String(x.id)===c.whatsapp_id,{fields:"id"}),
  has(waba+"/subscribed_apps",x=>String(x.whatsapp_business_api_data?.id||x.id)===app),
  messageSubscription(c,app)
 ]);
 const granted=(p:string)=>Array.isArray(perms?.data)?perms.data.some((x:any)=>x.permission===p&&x.status==="granted"):null;
 const messaging=granted("whatsapp_business_messaging"),management=granted("whatsapp_business_management");
 if(requestedWaba&&requestedApp&&phoneMatch===true&&appSubscribed===true)await db(connections+qs({...filter,connection_id:"eq."+c.connection_id,whatsapp_id:"eq."+c.whatsapp_id}),{method:"PATCH",body:JSON.stringify({waba_id:waba,meta_app_id:app})});
 const state=!base.verified?"webhook_unverified":phoneMatch===false?"number_mismatch":appSubscribed===false?"app_unsubscribed":subscription.messages_subscribed===false?"messages_unsubscribed":subscription.webhook_active===false?"webhook_inactive":subscription.callback_matches===false?"callback_mismatch":messaging===false?"permission_missing":management===false?"management_missing":base.received?"received":phoneMatch===true&&appSubscribed===true&&subscription.messages_subscribed===true&&subscription.callback_matches===true&&subscription.webhook_active!==false&&messaging===true&&management===true?"waiting":"unconfirmed";
 return {...base,...subscription,state,phone_match:phoneMatch,app_subscribed:appSubscribed,messaging_permission:messaging,management_permission:management};
}
async function setupConversions(user:string,workspace:string,waba:string,token:string){
 const c=(await db(connections+qs({user_id:"eq."+user,workspace:"eq."+workspace,select:"whatsapp_id,verified_at"})))?.[0];
 if(!c?.verified_at||!c.whatsapp_id)throw new MetaError("Primero valida el webhook de WhatsApp.");
 // Require the actual connected WhatsApp number to belong to this WABA.
 let after="",found=false;for(let i=0;i<20&&!found;i++){
  const page=await graph(token,waba+"/phone_numbers","GET",{fields:"id",limit:"100",...(after?{after}:{})});
  found=(Array.isArray(page.data)?page.data:[]).some((x:any)=>String(x.id)===c.whatsapp_id);
  const next=page.paging?.next&&page.paging?.cursors?.after;if(!next||next===after)break;after=String(next);
 }
 if(!found)throw new MetaError("La cuenta de WhatsApp no contiene el número conectado.");
 // Read the permissions when this token type supports the permissions endpoint.
 let permissions:any=null;try{permissions=await graph(token,"me/permissions")}catch{/* system user tokens need not expose this edge */}
 if(Array.isArray(permissions?.data)&&!["whatsapp_business_management","whatsapp_business_manage_events"].every(p=>permissions.data.some((x:any)=>x.permission===p&&x.status==="granted")))throw new MetaError("El token requiere whatsapp_business_management y whatsapp_business_manage_events.");
 let dataset=await graph(token,waba+"/dataset");
 let datasetId=id(String(dataset.id||""));
 if(!datasetId){dataset=await graph(token,waba+"/dataset","POST",{},{});datasetId=id(String(dataset.id||""))}
 if(!datasetId)throw new MetaError("Meta no devolvió un dataset válido.");
 await rpc("oken_acq_capi_save",{p_user:user,p_workspace:workspace,p_whatsapp:c.whatsapp_id,p_waba:waba,p_dataset:datasetId,p_token:token});
}
async function dispatchConversions(user:string,workspace:string){
 const args={p_user:user,p_workspace:workspace};
 const cfg=await rpc("oken_acq_capi_credentials",args);if(!cfg?.token||!id(cfg.waba_id)||!id(cfg.dataset_id))return {sent:0,failed:0};
 await rpc("oken_acq_reconcile",args);
 const rows=await rpc("oken_acq_capi_claim",args);let sent=0,failed=0;
 for(const row of Array.isArray(rows)?rows:[]){
  let ok=false,retry=false,message="";
  try{
   const current=await rpc("oken_acq_capi_credentials",args);
   if(!current?.token||current.dataset_id!==cfg.dataset_id||current.waba_id!==cfg.waba_id)throw new MetaError("Envío pausado",true);
   const value=Number(row.value),t=Number(row.event_time);
   if(!Number.isFinite(value)||value<=0||!Number.isSafeInteger(t)||t>Math.floor(Date.now()/1000)||t<Math.floor(Date.now()/1000)-604800||typeof row.click_id!=="string"||!uuid(row.event_id))throw new MetaError("Referencia o venta inválida.");
   const d=await graph(current.token,cfg.dataset_id+"/events","POST",{},{
    data:[{event_name:"Purchase",event_time:t,event_id:row.event_id,action_source:"business_messaging",messaging_channel:"whatsapp",user_data:{whatsapp_business_account_id:cfg.waba_id,ctwa_clid:row.click_id},custom_data:{currency:"DOP",value}}]
   });
   if(Number(d.events_received)!==1)throw new MetaError("Meta no confirmó la recepción del evento.",true);
   ok=true;sent++;
  }catch(e){message=e instanceof MetaError?e.message:"No se pudo comunicar con Meta.";retry=e instanceof MetaError?e.retry:true;failed++}
  try{await rpc("oken_acq_capi_finish",{...args,p_sale:row.sale_id,p_lease:row.lease_id,p_ok:ok,p_retry:retry,p_error:message})}catch{/* Lease expires; retry uses the same event ID. */}
 }
 return {sent,failed};
}
Deno.serve(async(req:Request)=>{
 const u=new URL(req.url),connection=u.searchParams.get("connection"),origin=req.headers.get("Origin")||"";
 const headers:Record<string,string>={"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
 if(origin===ORIGIN)Object.assign(headers,{"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"});
 const json=(x:any,s=200)=>new Response(JSON.stringify(x),{status:s,headers});
 if(req.method==="OPTIONS")return new Response(null,{status:origin===ORIGIN?204:403,headers});
 try{
  if(connection){
   if(!uuid(connection)||!["GET","POST"].includes(req.method))return json({error:"No autorizado"},403);
   const c=(await db(connections+qs({connection_id:"eq."+connection,select:"user_id,workspace,"+publicCols})))?.[0];
   if(!c)return json({error:"No autorizado"},403);
   const v=await rpc("oken_acq_secret",{p_id:connection});if(!v?.secret||!v?.verify)return json({error:"No autorizado"},403);
   if(req.method==="GET"){
    const challenge=u.searchParams.get("hub.challenge")||"";
    if(u.searchParams.get("hub.mode")!=="subscribe"||!equal(u.searchParams.get("hub.verify_token")||"",v.verify)||!/^\d{1,100}$/.test(challenge))return json({error:"No autorizado"},403);
    await db(connections+qs({connection_id:"eq."+connection}),{method:"PATCH",body:JSON.stringify({verified_at:new Date().toISOString()})});
    return new Response(challenge,{headers:{"Content-Type":"text/plain","Cache-Control":"no-store"}});
   }
   const sig=req.headers.get("X-Hub-Signature-256")||"";
   if(!/^sha256=[0-9a-f]{64}$/i.test(sig))return json({error:"Firma inválida"},403);
   if(Number(req.headers.get("content-length"))>1048576)return json({error:"Solicitud demasiado grande"},413);
   const raw=await req.arrayBuffer();if(raw.byteLength>1048576)return json({error:"Solicitud demasiado grande"},413);
   if(!await signature(v.secret,raw,sig))return json({error:"Firma inválida"},403);
   let body;try{body=JSON.parse(new TextDecoder().decode(raw))}catch{return json({error:"JSON inválido"},400)}
   const rows=new Map();
   for(const e of collect(body,c)){
    const base={user_id:c.user_id,workspace:c.workspace,channel:e.channel,asset_id:e.asset_id,contact_ref:e.contact_ref,occurred_at:e.occurred_at,contact_user_id:e.contact_user_id,contact_username:e.contact_username};
    const k=[e.channel,e.asset_id,e.contact_ref].join("|");
    if(e.call){const key=await digest("call|"+k+"|"+e.call);if(!rows.has(key)||rows.get(key).occurred_at>e.occurred_at)rows.set(key,{...base,event_id:key,event_kind:"call",ad_id:null});continue;}
    const first=await digest("first|"+k);if(!rows.has(first)||rows.get(first).occurred_at>e.occurred_at)rows.set(first,{...base,event_id:first,event_kind:"first_contact",ad_id:null});
    if(e.ad_id){const key=await digest("ad|"+k+"|"+e.ad_id+"|"+e.occurred_at),previous=rows.get(key);
     const click=previous?.click_id||e.click_id, waba=previous?.waba_id||e.waba_id;
     rows.set(key,{...base,event_id:key,event_kind:"ad_referral",ad_id:e.ad_id,click_id:click,waba_id:waba,ambiguous:!!previous?.ambiguous||!!(previous?.click_id&&e.click_id&&(previous.click_id!==e.click_id||previous.waba_id!==e.waba_id))})}
   }
   if(rows.size){
    await rpc("oken_acq_receive",{p_user:c.user_id,p_workspace:c.workspace,p_rows:[...rows.values()]});
    await db(connections+qs({connection_id:"eq."+connection}),{method:"PATCH",body:JSON.stringify({last_received:new Date().toISOString()})});
    // Best-effort durable reconciliation; hourly sync retries if the order has not reached Supabase yet.
    try{await rpc("oken_acq_reconcile",{p_user:c.user_id,p_workspace:c.workspace})}catch{}
   }
   // Field names only, never values: shows which WhatsApp notices carry no usable contact.
   else for(const e of Array.isArray(body?.entry)?body.entry:[])for(const ch of Array.isArray(e?.changes)?e.changes:[])if(!ch?.value?.statuses){
    const m=ch?.value?.messages?.[0];console.log("sin contacto",JSON.stringify({field:ch?.field,value:Object.keys(ch?.value||{}),message:Object.keys(m||{}),type:m?.type,call:Object.keys(ch?.value?.calls?.[0]||{}),direction:ch?.value?.calls?.[0]?.direction,contact:Object.keys(ch?.value?.contacts?.[0]||{})}).slice(0,600));
   }
   return json({ok:true});
  }
  if(req.method!=="POST"||(origin&&origin!==ORIGIN))return json({error:"Solicitud no permitida"},403);
  const bearer=req.headers.get("Authorization")||"";
  if(!/^Bearer [^ ]+$/.test(bearer))return json({error:"Inicia sesión en Oken"},401);
  if(equal(bearer,"Bearer "+SERVICE)){
   const b=await req.json().catch(()=>({})),user=String(b.user_id||""),workspace=String(b.workspace||"");
   if(b.action!=="dispatch"||!uuid(user)||!/^(oken_|elbien_|empeiria_)[A-Za-z0-9_\-]{1,100}$/.test(workspace))return json({error:"Acción interna no válida"},400);
   return json({ok:true,...await dispatchConversions(user,workspace)});
  }
  const a=await fetch(URL_DB+"/auth/v1/user",{headers:{apikey:ANON,Authorization:bearer},redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!a.ok)return json({error:"Sesión no válida"},401);
  const user=String((await a.json()).id),b=await req.json().catch(()=>({})),workspace=String(b.workspace||"");
  if(!uuid(user)||!/^(oken_|elbien_|empeiria_)[A-Za-z0-9_\-]{1,100}$/.test(workspace))return json({error:"Negocio no válido"},400);
  if(b.action==="status")return json(await status(user,workspace));
  if(b.action==="whatsapp_diagnose"){const w=id(b.waba_id),a=id(b.meta_app_id);if((b.waba_id||b.meta_app_id)&&(!w||!a))return json({error:"Indica los dos identificadores de Meta válidos."},400);return json({ok:true,diagnostic:await whatsappDiagnostic(user,workspace,w,a)});}
  if(b.action==="reconcile"){return json({ok:true,linked:await rpc("oken_acq_reconcile",{p_user:user,p_workspace:workspace})})}
  if(b.action==="capi_configure"){
   const waba=id(b.waba_id),token=typeof b.token==="string"?b.token.trim():"";
   if(!waba||token.length<20||token.length>4096||/[\s\x00-\x1f\x7f]/.test(token))return json({error:"Indica el ID de la cuenta de WhatsApp y un token válido."},400);
   try{await setupConversions(user,workspace,waba,token);return json(await status(user,workspace))}
   catch(e){return json({error:e instanceof MetaError?e.message:"No se pudo conectar la API de conversiones. Verifica que el dataset y el número coincidan."},400)}
  }
  if(b.action==="capi_pause"){await rpc("oken_acq_capi_pause",{p_user:user,p_workspace:workspace});return json(await status(user,workspace))}
  if(b.action!=="configure")return json({error:"Acción no válida"},400);
  const w=id(b.whatsapp_id),p=id(b.page_id),i=id(b.instagram_id),secret=typeof b.app_secret==="string"?b.app_secret.trim():"";
  if(!w&&!p&&!i||[b.whatsapp_id,b.page_id,b.instagram_id].some(x=>x&&!id(x))||secret&&(secret.length<16||secret.length>256))return json({error:"Indica identificadores válidos y el secreto de la app"},400);
  const old=(await status(user,workspace)).connection;
  if(!old&&!secret)return json({error:"Introduce el secreto de la app de Meta"},400);
  await rpc("oken_acq_configure",{p_user:user,p_workspace:workspace,p_whatsapp:w,p_page:p,p_instagram:i,p_secret:secret||null,p_verify:secret?crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-",""):null});
  if(old&&(old.whatsapp_id!==w||secret))await db(connections+qs({user_id:"eq."+user,workspace:"eq."+workspace}),{method:"PATCH",body:JSON.stringify({waba_id:null,meta_app_id:null})});
  return json(await status(user,workspace));
 }catch{return json({error:connection?"Reintentar recepción":"No se pudo consultar o guardar la conexión de mensajería"},503)}
});
