/* Oken: signed, read-only Meta messaging acquisition. No message content stored. */
const URL_DB=Deno.env.get("SUPABASE_URL")!;
const SERVICE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON=Deno.env.get("SUPABASE_ANON_KEY")!;
const ORIGIN="https://virgiliosmith.github.io";
const id=(x:unknown)=>typeof x==="string"&&/^\d{1,32}$/.test(x)?x:null;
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
const publicCols="connection_id,whatsapp_id,page_id,instagram_id,verified_at,last_received";
async function status(user:string,workspace:string){
 const c=(await db(connections+qs({user_id:"eq."+user,workspace:"eq."+workspace,select:publicCols})))?.[0];
 if(!c)return {ok:true,connection:null};
 const v=await rpc("oken_acq_secret",{p_id:c.connection_id});
 return {ok:true,connection:{...c,callback:URL_DB+"/functions/v1/oken-acquisition?connection="+c.connection_id,verify_token:v?.verify||""}};
}
function collect(body:any,c:any){
 const out:any[]=[];
 const push=(channel:string,asset:string,contact:unknown,stamp:unknown,mid:unknown,ad:unknown)=>{
  const ref=id(contact);if(!ref||channel==="WhatsApp"&&!/^\d{8,16}$/.test(ref))return;
  let n=Number(stamp);if(n>1e12)n/=1000;
  if(!Number.isFinite(n)||n<946684800||n>Date.now()/1000+300)return;
  const occurred_at=new Date(n*1000).toISOString();
  out.push({channel,asset_id:asset,contact_ref:ref,occurred_at,ad_id:id(ad),mid:typeof mid==="string"?mid.slice(0,250):""});
 };
 for(const e of Array.isArray(body?.entry)?body.entry:[]){
  if(body.object==="whatsapp_business_account"){
   for(const ch of Array.isArray(e.changes)?e.changes:[]){
    const v=ch.value;if(ch.field!=="messages"||!c.whatsapp_id||v?.metadata?.phone_number_id!==c.whatsapp_id)continue;
    for(const m of Array.isArray(v.messages)?v.messages:[]){
     if(!m.id||m.type==="system")continue;
     push("WhatsApp",c.whatsapp_id,m.from,m.timestamp,m.id,m.referral?.source_type==="ad"?m.referral.source_id:null);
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
    const base={user_id:c.user_id,workspace:c.workspace,channel:e.channel,asset_id:e.asset_id,contact_ref:e.contact_ref,occurred_at:e.occurred_at};
    const k=[e.channel,e.asset_id,e.contact_ref].join("|");
    const first=await digest("first|"+k);if(!rows.has(first)||rows.get(first).occurred_at>e.occurred_at)rows.set(first,{...base,event_id:first,event_kind:"first_contact",ad_id:null});
    if(e.ad_id){const key=await digest("ad|"+k+"|"+e.ad_id+"|"+e.occurred_at);rows.set(key,{...base,event_id:key,event_kind:"ad_referral",ad_id:e.ad_id})}
   }
   if(rows.size){
    await rpc("oken_acq_receive",{p_user:c.user_id,p_workspace:c.workspace,p_rows:[...rows.values()]});
    await db(connections+qs({connection_id:"eq."+connection}),{method:"PATCH",body:JSON.stringify({last_received:new Date().toISOString()})});
    // Best-effort durable reconciliation; hourly sync retries if the order has not reached Supabase yet.
    try{await rpc("oken_acq_reconcile",{p_user:c.user_id,p_workspace:c.workspace})}catch{}
   }
   return json({ok:true});
  }
  if(req.method!=="POST"||(origin&&origin!==ORIGIN))return json({error:"Solicitud no permitida"},403);
  const bearer=req.headers.get("Authorization")||"";
  if(!/^Bearer [^ ]+$/.test(bearer))return json({error:"Inicia sesión en Oken"},401);
  const a=await fetch(URL_DB+"/auth/v1/user",{headers:{apikey:ANON,Authorization:bearer},redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!a.ok)return json({error:"Sesión no válida"},401);
  const user=String((await a.json()).id),b=await req.json().catch(()=>({})),workspace=String(b.workspace||"");
  if(!uuid(user)||!/^(oken_|elbien_|empeiria_)[A-Za-z0-9_\-]{1,100}$/.test(workspace))return json({error:"Negocio no válido"},400);
  if(b.action==="status")return json(await status(user,workspace));
  if(b.action==="reconcile"){return json({ok:true,linked:await rpc("oken_acq_reconcile",{p_user:user,p_workspace:workspace})})}
  if(b.action!=="configure")return json({error:"Acción no válida"},400);
  const w=id(b.whatsapp_id),p=id(b.page_id),i=id(b.instagram_id),secret=typeof b.app_secret==="string"?b.app_secret.trim():"";
  if(!w&&!p&&!i||[b.whatsapp_id,b.page_id,b.instagram_id].some(x=>x&&!id(x))||secret&&(secret.length<16||secret.length>256))return json({error:"Indica identificadores válidos y el secreto de la app"},400);
  const old=(await status(user,workspace)).connection;
  if(!old&&!secret)return json({error:"Introduce el secreto de la app de Meta"},400);
  await rpc("oken_acq_configure",{p_user:user,p_workspace:workspace,p_whatsapp:w,p_page:p,p_instagram:i,p_secret:secret||null,p_verify:secret?crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-",""):null});
  return json(await status(user,workspace));
 }catch{return json({error:connection?"Reintentar recepción":"No se pudo consultar o guardar la conexión de mensajería"},503)}
});
