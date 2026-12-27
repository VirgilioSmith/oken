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
    if(!a){a=document.createElement('div');a.id='nube-aviso';a.setAttribute('role','status');a.style.cssText='position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:400;display:flex;gap:12px;align-items:center;padding:10px 16px;border-radius:14px;background:#13151C;color:#fff;font:600 13px/1.4 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.3)';document.body.appendChild(a);}
    a.textContent=texto;
    for(const [t,f] of botones||[]){const b=document.createElement('button');b.type='button';b.textContent=t;b.style.cssText='padding:6px 12px;border-radius:9px;background:#fff;color:#13151C;font-weight:800';b.onclick=f;a.appendChild(b);}
}
function conflicto(){
    detenido=true;
    aviso('Estos datos cambiaron en otro equipo o pestaña. Lo último que hiciste aquí no se ha subido.',[['Descargar mi copia',descargar],['Cargar lo más reciente',async()=>{window.conservarCarrito?.();await Nube.bajar(true);location.reload();}]]);
}
function descargar(){
    const copia=Object.fromEntries(Object.keys(Nube.meta().pend).map(k=>[k,Almacen.abrir(Nube.leer(k))]));
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(copia)],{type:'application/json'}));a.download='oken-sin-subir.json';a.click();
}
async function sincronizar(){
    if(detenido)return 'conflicto';
    try{
        const r=await Nube.subir();
        if(r==='conflicto')conflicto();else{aviso('');if(r==='pendiente')programar(700);}
        return r;
    }catch(e){
        if(e?.code==='PGRST301'||/JWT/i.test(e?.message||'')){const {data}=await Nube.cliente().auth.getSession();if(!data.session){location.replace('entrar.html');return 'sin-sesion';}}
        aviso('Sin conexión con tu cuenta. Los cambios quedan en este equipo y se suben al volver.');programar(8000);return 'error';
    }
}
/* Al abrir o volver a la pestaña: primero sube lo propio, luego mira si otro equipo cambió algo. */
async function ponerAlDia(){
    if(detenido)return;
    if(await sincronizar()!=='ok')return;
    try{
        if(document.querySelector('#modal-generico:not(.hidden),#modal-agenda:not(.opacity-0),dialog[open],#tutorial,#bienvenida'))return;
        if((await Nube.bajar()).cambios){window.conservarCarrito?.();location.reload();return 'recargando';}
    }catch(e){}
}
window.addEventListener('load',async()=>{
    const {data}=await Nube.cliente().auth.getSession().catch(()=>({data:{}}));
    if(data&&data.session===null&&navigator.onLine){location.replace('entrar.html');return;}
    if(await ponerAlDia()!=='recargando')window.dispatchEvent(new Event('nube-lista'));
});
window.addEventListener('online',()=>programar(0));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')ponerAlDia();else sincronizar();});
window.addEventListener('beforeunload',e=>{if(Object.keys(Nube.meta().pend).length){sincronizar();e.preventDefault();e.returnValue='';}});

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
