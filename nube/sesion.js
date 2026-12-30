/* öken · Puerta de la app: sin sesión no se abre; con sesión, cada cambio se sube a la cuenta.
   Va antes que cualquier otro script para que ninguno escriba sin estar vigilado. */
(()=>{
const local=['app.local','localhost','127.0.0.1',''].includes(location.hostname);
if(window.OkenSimulacion?.activa)return;   // datos simulados: sin cuenta ni nube
if(local&&!localStorage.getItem('oken_nube_prueba'))return;
const fuera=()=>{window.stop();location.replace('entrar.html');};
let usuario=null;
try{usuario=JSON.parse(localStorage.getItem('sb-'+OKEN_NUBE.ref+'-auth-token'))?.user||null;}catch(e){}
if(!usuario||Nube.leer(Nube.UID)!==usuario.id||!Nube.leer(Nube.REGISTRO))return fuera();

let espera=null,detenido=false;
/* Antes de que la app escriba: lo que ya está subido es la versión común con la cuenta. */
{const m=Nube.meta();for(const k of Nube.claves())if(m.ver[k]&&!m.pend[k]&&!Nube.base(k))Nube.guardarBase(k,m.ver[k],Nube.leer(k));}
const set=Storage.prototype.setItem;
Storage.prototype.setItem=function(k,v){
    if(this!==window.localStorage)return set.call(this,k,v);
    const antes=this.getItem(k);
    set.call(this,k,v);
    if(antes!==String(v)&&Nube.esDato(k)){Nube.marcar(k);programar(700);}
};
function programar(ms){clearTimeout(espera);espera=setTimeout(sincronizar,ms);}
function aviso(texto,botones){
    let a=document.getElementById('nube-aviso');
    if(!texto){a?.remove();return;}
    if(!a){a=document.createElement('div');a.id='nube-aviso';a.setAttribute('role','status');}
    /* En el teléfono, lo informativo va bajo el título sin tapar nada; lo que pide decidir queda encima. */
    const titulo=!botones&&document.querySelector('#movil>header');
    if(titulo){a.style.cssText='';if(a.previousElementSibling!==titulo)titulo.after(a);a.textContent='Sin conexión · se guarda aquí y se sube solo';return;}
    a.style.cssText='position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 16px);transform:translateX(-50%);z-index:400;box-sizing:border-box;width:max-content;max-width:calc(100vw - 28px);display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center;padding:12px 16px;border-radius:16px;background:#13151C;color:#fff;font:600 13px/1.4 system-ui,sans-serif;box-shadow:0 0 0 1px #ffffff2e,0 10px 30px rgba(0,0,0,.3)';
    if(a.parentNode!==document.body)document.body.appendChild(a);
    const t=document.createElement('span');t.textContent=texto;t.style.cssText='flex:1 1 260px';a.replaceChildren(t);
    for(const [t,f] of botones||[]){const b=document.createElement('button');b.type='button';b.textContent=t;b.style.cssText='flex:1 0 auto;min-height:44px;padding:6px 12px;border-radius:11px;background:#fff;color:#13151C;font-weight:800;white-space:nowrap';b.onclick=f;a.appendChild(b);}
}
const cargarReciente=async()=>{window.conservarCarrito?.();await Nube.bajar(true);recargando=true;location.reload();};
function conflicto(motivo=''){
    detenido=true;
    aviso((motivo||'Estos datos cambiaron en otro equipo o pestaña.')+' Lo último que hiciste aquí no se ha subido.',[['Descargar mi copia',descargar],['Cargar lo más reciente',cargarReciente]]);
    return 'conflicto';
}
/* Otro equipo guardó antes: se unen los dos trabajos sobre la última versión común y se vuelve a abrir. */
async function unirCambios(prefiere=''){
    const k=Nube.conflictoEn(),anterior=Nube.base(k);
    if(!anterior||!window.OkenUnir)return conflicto();
    if(!prefiere&&!puedeActualizar()){programar(4000);return 'espera';}
    const r=await Nube.cliente().from('espacios').select('datos,version').eq('clave',k).maybeSingle();
    if(r.error)throw r.error;if(!r.data)return conflicto();
    if(!prefiere&&!puedeActualizar()){programar(4000);return 'espera';}
    const registro=k===Nube.REGISTRO,abrir=t=>JSON.parse(Almacen.abrir(t));let u,texto;
    try{
        u=OkenUnir.unir(abrir(anterior),abrir(Nube.leer(k)),abrir(r.data.datos),{prefiere,registro});
        texto=JSON.stringify(u.datos);if(!registro&&(JSON.parse(Nube.leer(Nube.REGISTRO)).lista||[]).find(n=>n.clave===k)?.plantilla!=='liquor')texto=Almacen.empaquetar(texto);
    }catch(e){console.warn('[Unir]',e);return conflicto();}
    if(u.duro)return conflicto(u.duro);
    if(u.choques.length){
        detenido=true;const quedar=cual=>async()=>{detenido=false;try{await unirCambios(cual);}catch(e){aviso('Sin conexión con tu cuenta.');programar(8000);}};
        aviso('Cambiaste lo mismo en los dos equipos: '+u.choques.slice(0,3).join(', ')+(u.choques.length>3?' y '+(u.choques.length-3)+' más':'')+'. ¿Cuál se queda? Todo lo demás se une solo.',[['Lo de este equipo',quedar('local')],['Lo del otro',quedar('nube')]]);
        return 'conflicto';
    }
    try{Nube.escribir(k,texto);}catch(e){return conflicto('No queda espacio en este equipo para unir los cambios.');}
    const m=Nube.meta();m.ver[k]=r.data.version;m.pend[k]=(m.pend[k]||0)+1;Nube.guardarMeta(m);Nube.guardarBase(k,r.data.version,r.data.datos);
    aviso('');programar(50);
    const listo=mostrar([k]);if(listo==='ok')showToast('Se unieron los cambios de tus equipos.');
    return listo==='ok'?'unido':listo;
}
function descargar(){
    const copia=Object.fromEntries(Object.keys(Nube.meta().pend).map(k=>[k,Almacen.abrir(Nube.leer(k))]));
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(copia)],{type:'application/json'}));a.download='oken-sin-subir.json';a.click();
}
async function sincronizar(){
    if(recargando)return 'recargando';
    if(detenido)return 'conflicto';
    try{
        const r=await Nube.subir();
        if(r==='conflicto')return await unirCambios();
        aviso('');if(r==='pendiente')programar(700);
        return r;
    }catch(e){
        if(e?.code==='PGRST301'||/JWT/i.test(e?.message||'')){const {data}=await Nube.cliente().auth.getSession();if(!data.session){location.replace('entrar.html');return 'sin-sesion';}}
        aviso('Sin conexión con tu cuenta. Los cambios quedan en este equipo y se suben al volver.');programar(8000);return 'error';
    }
}
/* Una sola lectura por pestaña: primero sube lo propio, luego consulta la versión de la nube. */
let alDia=null,recargando=false;
let ultimaInteraccion=0;
for(const nombre of ['pointerdown','keydown','input'])document.addEventListener(nombre,()=>{ultimaInteraccion=Date.now();},{capture:true,passive:true});
function puedeActualizar(){
    if(detenido||recargando||document.hidden||Date.now()-ultimaInteraccion<1800)return false;
    if(document.querySelector('#modal-generico:not(.hidden):not(:has(#meta-mobile-content)),#modal-agenda:not(.opacity-0),#modal-form-campana:not(.opacity-0),#modal-anuncios:not(.opacity-0),#modal-reporte-campana:not(.opacity-0),#modal-historial-pos:not(.hidden),dialog[open],#mv-hoja,#mv-clientes,#tutorial,#bienvenida'))return false;
    const el=document.activeElement;
    return !el?.matches('input:not([type=button]):not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable=true]');
}
/* Vuelve a abrir en la misma pantalla, con el carrito y lo escrito a medias. */
function recargar(){
    recargando=true;
    window.conservarCarrito?.();
    try{sessionStorage.setItem('oken_nube_vista',JSON.stringify({negocio:LS_KEY,vista:document.querySelector('.view-section.active')?.id?.slice(5),periodo:document.getElementById('month-filter')?.value,marketingMovil:!!document.querySelector('#modal-generico:not(.hidden) #meta-mobile-content'),marketingScroll:document.getElementById('mg-body')?.scrollTop||0}));}catch(e){}
    location.reload();return 'recargando';
}
/* Muestra lo que llegó. Solo se recarga si cambió la lista de negocios o si no se pudo redibujar. */
function mostrar(claves){
    if(claves.includes(Nube.REGISTRO))return recargar();
    if(!claves.includes(LS_KEY))return 'ok';
    try{if(recibirCambios())return 'ok';}catch(e){console.warn('[Actualizar]',e);}
    return recargar();
}
function ponerAlDia(){
    if(detenido||recargando||document.readyState==='loading')return Promise.resolve();
    if(alDia)return alDia;
    alDia=(async()=>{
        const estado=await sincronizar();if(estado!=='ok')return estado;
        if(!puedeActualizar())return;
        try{
            const r=await Nube.bajar(false,puedeActualizar);
            if(r.cambios)return mostrar(r.claves);
        }catch(e){/* La versión local se conserva; se reintenta en el siguiente ciclo. */}
    })().finally(()=>{alDia=null});
    return alDia;
}
window.addEventListener('load',async()=>{
    const {data}=await Nube.cliente().auth.getSession().catch(()=>({data:{}}));
    if(data&&data.session===null&&navigator.onLine){location.replace('entrar.html');return;}
    if(await ponerAlDia()!=='recargando'){
        try{const raw=sessionStorage.getItem('oken_nube_vista');sessionStorage.removeItem('oken_nube_vista');if(raw){const g=JSON.parse(raw);if(g.negocio===LS_KEY){const select=document.getElementById('month-filter');if(select&&[...select.options].some(o=>o.value===g.periodo)){select.value=g.periodo;handleMonthChange();}if(g.vista&&document.getElementById('view-'+g.vista))navigate(g.vista);if(g.marketingMovil&&document.documentElement.classList.contains('movil')&&window.OkenMeta){OkenMeta.movil();OkenMeta.refresh().then(()=>{const body=document.getElementById('mg-body');if(body&&document.getElementById('meta-mobile-content'))body.scrollTop=g.marketingScroll||0;});}}}}catch(e){}
        window.dispatchEvent(new Event('nube-lista'));
    }
});
window.addEventListener('online',()=>ponerAlDia());
window.addEventListener('focus',()=>ponerAlDia());
setInterval(()=>{if(!document.hidden&&navigator.onLine)ponerAlDia();},30000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')ponerAlDia();else sincronizar();});
window.addEventListener('beforeunload',e=>{if(!recargando&&Object.keys(Nube.meta().pend).length){sincronizar();e.preventDefault();e.returnValue='';}});

async function salir(){
    if(await sincronizar()!=='ok')return showToast('Hay cambios sin subir. Conéctate antes de cerrar sesión.','error');
    await Nube.cliente().auth.signOut();
    detenido=true;Nube.olvidar();location.replace('entrar.html');
}
async function borrarTodo(){
    if(prompt('Se borrarán todos tus negocios y registros, sin vuelta atrás. Escribe BORRAR para confirmar.')!=='BORRAR')return;
    const r=await Nube.cliente().from('espacios').delete().eq('user_id',usuario.id);
    if(r.error)return showToast('No se pudo borrar. Revisa tu conexión.','error');
    detenido=true;Nube.olvidar();location.replace('entrar.html');
}
function cambiarClave(){
    cerrarModal();
    abrirModal('Cambiar contraseña','<form class="space-y-4" id="nube-clave"><label class="block text-xs font-bold text-slate-500">Contraseña nueva<input type="password" class="input-premium mt-1" minlength="8" required autocomplete="new-password"></label><label class="block text-xs font-bold text-slate-500">Repítela<input type="password" class="input-premium mt-1" minlength="8" required autocomplete="new-password"></label><button class="secondary-action">Guardar contraseña</button></form>');
    document.getElementById('nube-clave').onsubmit=async e=>{
        e.preventDefault();
        const [una,otra]=e.target.querySelectorAll('input');
        if(una.value!==otra.value)return showToast('Las dos contraseñas no coinciden.','error');
        const boton=e.target.querySelector('button');boton.disabled=true;
        const r=await Nube.cliente().auth.updateUser({password:una.value}).catch(error=>({error}));
        boton.disabled=false;
        if(r.error)return showToast(/different/i.test(r.error.message)?'Usa una contraseña distinta a la actual.':'No se pudo cambiar. Cierra sesión, vuelve a entrar e inténtalo.','error');
        una.value=otra.value='';cerrarModal();showToast('Contraseña cambiada.');
    };
}
window.NubeSesion={salir,borrarTodo,sincronizar,correo:usuario.email};
/* La cuenta vive dentro de «Ajustes». */
window.addEventListener('DOMContentLoaded',()=>{
    const base=abrirModal;
    abrirModal=function(titulo,...resto){
        base(titulo,...resto);
        if(titulo!=='Ajustes de negocios')return;
        const caja=document.createElement('div');caja.className='nube-cuenta';
        caja.innerHTML='<p class="text-xs font-bold text-slate-500"></p><div class="flex flex-wrap gap-2 mt-2"><button type="button" class="secondary-action">Cambiar contraseña</button><button type="button" class="secondary-action">Cerrar sesión</button><button type="button" class="secondary-action" style="color:#dc2626">Borrar todos mis datos</button></div>';
        caja.style.cssText='margin-top:18px;padding-top:14px;border-top:1px solid var(--line)';
        caja.querySelector('p').textContent='Sesión de '+(usuario.email||'');
        const [c,a,b]=caja.querySelectorAll('button');c.onclick=cambiarClave;a.onclick=salir;b.onclick=borrarTodo;
        document.getElementById('mg-body').appendChild(caja);
    };
});
})();
