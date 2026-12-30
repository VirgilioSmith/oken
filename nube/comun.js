/* öken · Sincronización: el navegador guarda una copia de trabajo y la nube es la que manda entre equipos.
   Lo usan la app (sesion.js) y la pantalla de entrada (entrar.html). */
(()=>{
const REGISTRO='oken_negocios_v1',META='oken_nube_meta',UID='oken_nube_uid';
const L=window.localStorage,poner=Storage.prototype.setItem,quitar=Storage.prototype.removeItem;
const leer=k=>L.getItem(k),escribir=(k,v)=>poner.call(L,k,v),borrar=k=>quitar.call(L,k);
const json=(k,def)=>{try{return JSON.parse(leer(k))||def;}catch(e){return def;}};
const meta=()=>json(META,{ver:{},pend:{}});
const guardarMeta=m=>escribir(META,JSON.stringify(m));
const claves=()=>[REGISTRO,...(json(REGISTRO,{}).lista||[]).map(n=>n.clave)];
const esDato=k=>k===REGISTRO||claves().includes(k);
const cliente=()=>window.__oken||(window.__oken=supabase.createClient(OKEN_NUBE.url,OKEN_NUBE.clave));

/* Última versión que este equipo y la cuenta tuvieron en común: permite unir cambios hechos a la vez. */
const BASE='oken_base:';
function guardarBase(k,v,datos){
    try{
        // Lo pequeño y lo ya comprimido se copian tal cual: guardar no debe costar tiempo.
        const d=typeof datos!=='string'||!window.Almacen?'':datos.startsWith('oken-z1:')?datos:Almacen.empaquetar(datos,3e5);
        if(!d||d.length>1.2e6)return borrar(BASE+k);
        escribir(BASE+k,v+'|'+d);
    }catch(e){borrar(BASE+k);}
}
function base(k){const t=leer(BASE+k)||'',i=t.indexOf('|');return i>0&&Number(t.slice(0,i))===Number(meta().ver[k])?t.slice(i+1):null;}

function marcar(k){const m=meta();m.pend[k]=(m.pend[k]||0)+1;guardarMeta(m);}

/* Sube lo pendiente. Cada documento lleva versión: si otro equipo escribió antes, no se pisa. */
let subiendo=null,enConflicto='';
function subir(){
    return subiendo||(subiendo=(async()=>{
        const db=cliente();
        for(const k of Object.keys(meta().pend).sort((a,b)=>(a===REGISTRO)-(b===REGISTRO))){
            const datos=leer(k),marca=meta().pend[k],v=meta().ver[k];
            if(datos===null){const m=meta();delete m.pend[k];guardarMeta(m);continue;}
            const r=v?await db.from('espacios').update({datos,version:v+1,actualizado:new Date().toISOString()}).eq('clave',k).eq('version',v).select('version')
                     :await db.from('espacios').insert({clave:k,datos,version:1}).select('version');
            if(r.error){if(r.error.code==='23505'){enConflicto=k;return 'conflicto';}throw r.error;}
            if(!r.data.length){enConflicto=k;return 'conflicto';}
            const m=meta();m.ver[k]=r.data[0].version;if(m.pend[k]===marca)delete m.pend[k];guardarMeta(m);guardarBase(k,r.data[0].version,datos);
        }
        return Object.keys(meta().pend).length?'pendiente':'ok';
    })().finally(()=>{subiendo=null;}));
}
/* Trae lo que cambió en la nube. Con `todo`, lo de la nube sustituye también lo que no se llegó a subir. */
async function bajar(todo,puedeAplicar=()=>true){
    const db=cliente();
    const v=await db.from('espacios').select('clave,version');if(v.error)throw v.error;
    const m=meta(),nuevas=v.data.filter(f=>todo||(!m.pend[f.clave]&&m.ver[f.clave]!==f.version)).map(f=>f.clave);
    if(!nuevas.length)return {cambios:false,filas:v.data.length};
    const d=await db.from('espacios').select('clave,datos,version').in('clave',nuevas);if(d.error)throw d.error;
    if(!todo&&!puedeAplicar())return {cambios:false,diferido:true,filas:v.data.length};
    const n=meta();let cambios=false;
    for(const f of d.data){
        if(!todo&&(n.pend[f.clave]||Number(n.ver[f.clave]||0)>=Number(f.version)))continue;
        escribir(f.clave,f.datos);n.ver[f.clave]=f.version;delete n.pend[f.clave];cambios=true;
    }
    if(cambios){guardarMeta(n);for(const f of d.data)if(n.ver[f.clave]===f.version&&!n.pend[f.clave])guardarBase(f.clave,f.version,f.datos);}
    return {cambios,claves:nuevas,filas:v.data.length};
}
/* Quita de este navegador la copia de la cuenta que estaba abierta. */
function olvidar(){
    const m=meta();
    for(const k of new Set([...claves(),...Object.keys(m.ver),...Object.keys(m.pend)]))borrar(k);
    for(const k of Object.keys(L))if(k.startsWith(BASE))borrar(k);
    borrar(META);borrar(UID);
}
window.Nube={REGISTRO,UID,leer,escribir,borrar,meta,guardarMeta,marcar,esDato,claves,cliente,subir,bajar,olvidar,base,guardarBase,conflictoEn:()=>enConflicto};
})();
