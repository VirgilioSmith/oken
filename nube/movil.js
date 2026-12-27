/* öken · ¿Teléfono? La tienda general abre su vista de teléfono; el resto, la versión completa de siempre. */
(()=>{
const PC='oken_vista_pc';
const leer=k=>{try{return localStorage.getItem(k);}catch(e){return null;}};
let plantilla='principal';
try{const r=JSON.parse(leer('oken_negocios_v1'));plantilla=(r.lista.find(n=>n.id===r.activo)||r.lista[0]).plantilla;}catch(e){}
const telefono=Math.min(screen.width,screen.height)<=500&&matchMedia('(pointer:coarse)').matches&&plantilla!=='liquor';
const activa=telefono&&!leer(PC);
if(!activa){document.querySelector('meta[name=viewport]').content='width=1280';const status=document.querySelector('meta[name=apple-mobile-web-app-status-bar-style]');if(status)status.content='default';}
const vista=v=>{try{window.conservarCarrito?.();v?localStorage.setItem(PC,'1'):localStorage.removeItem(PC);}catch(e){}location.reload();};
window.OkenMovil={activa,telefono,verPC:()=>vista(true),verMovil:()=>vista(false)};
if(activa){
    document.documentElement.classList.add('movil');
    document.querySelector('meta[name=viewport]').content='width=device-width,initial-scale=1,viewport-fit=cover';
    const oscuro=document.documentElement.dataset.theme==='dark';
    document.querySelector('meta[name=theme-color]').content=oscuro?'#000000':'#f4f6fb';
    const status=document.querySelector('meta[name=apple-mobile-web-app-status-bar-style]');if(status)status.content=oscuro?'black-translucent':'default';
}else if(telefono)window.addEventListener('load',()=>{
    const b=document.createElement('button');b.type='button';b.id='mv-volver';b.textContent='Vista de teléfono';b.onclick=()=>vista(false);document.body.appendChild(b);
});
})();
