/* öken · Recorrido con datos simulados. Mientras está abierto, el almacenamiento de esta pestaña vive
   solo en memoria: no se lee ni se escribe nada tuyo y no se sube nada a la cuenta. Va antes que
   cualquier otro script para que ninguno llegue a tocar lo real. */
(()=>{
const BANDERA='oken_simulacion',DESPUES='oken_despues';
const P=Storage.prototype,base={get:P.getItem,set:P.setItem,quitar:P.removeItem,limpiar:P.clear,clave:P.key};
let fase=null,destino=null;
try{fase=sessionStorage.getItem(BANDERA);destino=sessionStorage.getItem(DESPUES);if(destino)sessionStorage.removeItem(DESPUES);}catch(e){}
const real={fijar:v=>base.set.call(sessionStorage,BANDERA,v),quitar:k=>base.quitar.call(sessionStorage,k)};
/* Entrar: se anota y se recarga; así todo arranca ya aislado. */
function entrar(sinProductos){try{real.fijar(sinProductos?'nuevo':'recorrido');}catch(e){return false;}location.reload();return true;}
/* «Ver» una plantilla: el mismo aislamiento, sin recorrido, para usarla como si fuera tuya. */
const NOMBRES={principal:'Tienda general',liquor:'Liquor store'};
const vista=fase?.startsWith('ver:')&&NOMBRES[fase.slice(4)]?fase.slice(4):'';
function ver(plantilla){
    if(!NOMBRES[plantilla])return;
    window.conservarCarrito?.();
    Promise.resolve(window.NubeSesion?.sincronizar()).finally(()=>{try{real.fijar('ver:'+plantilla);}catch(e){return;}location.reload();});
}
window.OkenSimulacion={activa:!!fase,entrar,ver,vista,NOMBRES,destino};
if(!fase)return;

const memoria=new Map(),sesion=new Map();
/* El tema claro u oscuro es una preferencia de pantalla, no un registro: ese sí pasa. */
const pasa=k=>k==='elbien_theme';
const de=s=>s===window.sessionStorage?sesion:memoria;
/* Al ver una plantilla se respetan tu color y tu vista de teléfono o PC: solo se leen. */
const prestadas=k=>vista&&(k==='oken_color'||k==='oken_vista_pc');
P.getItem=function(k){k=String(k);if(pasa(k))return base.get.call(this,k);const m=de(this);return m.has(k)?m.get(k):prestadas(k)&&this===window.localStorage?base.get.call(this,k):null;};
P.setItem=function(k,v){k=String(k);if(pasa(k))return base.set.call(this,k,v);de(this).set(k,String(v));};
P.removeItem=function(k){k=String(k);if(pasa(k))return base.quitar.call(this,k);de(this).delete(k);};
P.clear=function(){de(this).clear();};
P.key=function(i){return [...de(this).keys()][i]??null;};
Object.defineProperty(P,'length',{configurable:true,get(){return de(this).size;}});
memoria.set('oken_negocios_v1',JSON.stringify({multi:false,activo:'principal',tutorial:1,bienvenida:1,
    lista:[{id:vista||'principal',nombre:vista?'Ejemplo · '+NOMBRES[vista]:'Negocio de ejemplo',plantilla:vista||'principal',clave:'oken_simulacion_v1',demo:true}]}));

function salir(){
    try{if(window.OkenSimulacion.nuevo)base.set.call(sessionStorage,DESPUES,'catalogo');real.quitar(BANDERA);}catch(e){}
    location.reload();
}
function aviso(){
    if(document.getElementById('sim-aviso'))return;
    const a=document.createElement('div');a.id='sim-aviso';a.setAttribute('role','status');
    a.style.cssText="position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:420;display:flex;gap:14px;align-items:center;white-space:nowrap;padding:8px 8px 8px 16px;border-radius:14px;background:#13151C;color:#fff;font:700 12px 'Open Sans',system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.3)";
    if(document.documentElement.classList.contains('movil'))a.style.bottom='calc(env(safe-area-inset-bottom) + 104px)';
    a.innerHTML='<span>'+(vista?'Ejemplo de '+NOMBRES[vista]:'Datos simulados')+' · nada se guarda</span><button type="button" style="border:0;border-radius:9px;padding:7px 12px;background:#fff;color:#13151C;font:800 12px \'Open Sans\',system-ui,sans-serif;cursor:pointer">Salir</button>';
    a.querySelector('button').onclick=salir;
    document.body.appendChild(a);
    /* En un teléfono que muestra la versión de PC, el aviso se agranda para leerse y tocarse. */
    const chico=Math.min(screen.width,screen.height)<=500&&!document.documentElement.classList.contains('movil');
    if(chico){const e=innerWidth/Math.min(screen.width,screen.height);if(e>1.5)a.style.zoom=Math.min(e,3.3);}
}
Object.assign(window.OkenSimulacion,{salir,nuevo:fase==='nuevo',
    libre:fase==='libre'||!!vista,
    explorar(){try{real.fijar('libre');}catch(e){}window.OkenSimulacion.libre=true;}});
window.addEventListener('load',()=>{aviso();if(fase!=='libre'&&!vista)setTimeout(()=>window.Recorrido?.empezar(),60);});
})();
