/* öken · Recorrido guiado. Sale solo una vez por cuenta (queda anotado en el índice de negocios,
   que viaja con la cuenta) y se puede repetir desde Ajustes. En la tienda general corre sobre datos
   simulados (simulacion.js). No crea ni cambia ningún registro tuyo. */
(()=>{
const rail=v=>'#nav-'+v;
/* [pantalla, qué se ilumina, título, texto] */
const PASOS=[
    ['resumen',null,'Te damos la bienvenida a öken','Un recorrido corto por cada parte. Avanza con «Siguiente» o con las flechas del teclado.'],
    ['resumen',rail('resumen'),'Resumen','Cómo va el mes: ingresos, costos y gastos, neto y lo que tienes pendiente.'],
    ['resumen','#ng-pasos','Para empezar','Tus tres primeros pasos: crear un producto, vender y registrar un gasto.'],
    ['resumen','#rs-period','El período','Cambia el mes que estás mirando.'],
    ['inventario',rail('inventario'),'Inventario','Existencias, costo y movimientos de cada producto.'],
    ['inventario','#view-inventario [onclick="navigate(\'catalogo\')"]','Productos','Aquí creas y editas lo que vendes. Es lo primero que conviene llenar.'],
    ['ventas',rail('ventas'),'Terminal POS','Cobra tus ventas. Descuenta el inventario y suma el dinero a la cuenta que elijas.'],
    ['agenda',rail('agenda'),'Agenda y logística','Entregas, citas y lo que está por salir.'],
    ['crm',rail('crm'),'Clientes','Quién te compra, cuánto y qué te debe.'],
    ['proveedores',rail('proveedores'),'Proveedores','A quién le compras y cuánto gastas con cada uno.'],
    ['operaciones',rail('operaciones'),'Operaciones','El día a día del local.'],
    ['gastos',rail('gastos'),'Egresos','El dinero que sale: compras de mercancía y gastos del negocio.'],
    ['activos',rail('activos'),'Activos','Lo que tienes: cuentas, inventario y bienes. Los bancos se crean con «Bancos».'],
    ['pasivos',rail('pasivos'),'Pasivos','Lo que debes: tarjetas, préstamos y otras deudas, con sus cortes y pagos.'],
    ['metas',rail('metas'),'Metas','Pon tu meta del mes y mira el avance día por día.'],
    ['dashboard',rail('dashboard'),'Inteligencia financiera','La evolución de tu negocio, comparada con el mes anterior.'],
    ['territorio',rail('territorio'),'Inteligencia territorial','En qué zonas vendes.'],
    ['campanas',rail('campanas'),'Marketing y ROI','Tus campañas y lo que te devuelven.'],
    ['resumen','#business-templates-toggle','Ajustes','Tu negocio, los módulos, tu sesión y este recorrido, cuando quieras repetirlo.'],
    ['resumen','#theme-toggle','Claro u oscuro','Elige cómo prefieres ver la pantalla.'],
    ['resumen',null,'Listo','Ya conoces öken. Empieza por tu primer producto.']
];
const visible=e=>{if(!e)return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden';};
let caja=null,pasos=[],i=0,turno=0;
const simulado=()=>!!window.OkenSimulacion?.activa;

function estilos(){
    if(document.getElementById('tutorial-css'))return;
    const s=document.createElement('style');s.id='tutorial-css';
    s.textContent=`#tutorial{position:fixed;inset:0;z-index:500;font-family:'Open Sans',system-ui,sans-serif}
#tutorial .tu-luz{position:fixed;border-radius:16px;box-shadow:0 0 0 3px #fff,0 0 0 9999px rgba(10,11,16,.68);transition:left .3s,top .3s,width .3s,height .3s;pointer-events:none}
#tutorial .tu-card{position:fixed;width:360px;padding:22px 24px;border-radius:22px;background:#fff;color:#13151C;box-shadow:0 24px 60px rgba(0,0,0,.35);transition:left .3s,top .3s}
html[data-theme=dark] #tutorial .tu-card{background:#151515;color:#f5f5f5;border:1px solid #303030}
#tutorial small{font-size:11px;font-weight:800;opacity:.55}#tutorial h2{font-size:19px;font-weight:800;margin:4px 0 6px}#tutorial p{font-size:13px;line-height:1.55;opacity:.8}
#tutorial .tu-barra{height:4px;border-radius:4px;background:rgba(127,130,145,.25);margin:16px 0 14px}#tutorial .tu-barra i{display:block;height:100%;border-radius:4px;background:currentColor;transition:width .3s}
#tutorial .tu-botones{display:flex;gap:8px;align-items:center;justify-content:flex-end}#tutorial button{white-space:nowrap;font:800 12px 'Open Sans',system-ui,sans-serif;padding:9px 14px;border-radius:11px;cursor:pointer;border:0;background:none;color:inherit}
#tutorial .tu-libre{border:1px solid rgba(127,130,145,.4)}
#tutorial .tu-saltar{margin-right:auto;padding-left:0;opacity:.6}#tutorial .tu-atras{border:1px solid rgba(127,130,145,.4)}#tutorial .tu-sigue{background:#13151C;color:#fff}
html[data-theme=dark] #tutorial .tu-sigue{background:#f5f5f5;color:#000000}
@media (prefers-reduced-motion:reduce){#tutorial *{transition:none!important}}`;
    document.head.appendChild(s);
}
function colocar(){
    if(!caja)return;
    const luz=caja.querySelector('.tu-luz'),card=caja.querySelector('.tu-card'),sel=pasos[i][1];
    const el=sel&&document.querySelector(sel);
    const W=innerWidth,H=innerHeight,cw=card.offsetWidth,ch=card.offsetHeight;
    const entre=(v,max)=>Math.max(16,Math.min(v,max-16));
    if(!visible(el)){
        Object.assign(luz.style,{left:W/2+'px',top:H/2+'px',width:'0px',height:'0px'});
        Object.assign(card.style,{left:(W-cw)/2+'px',top:(H-ch)/2+'px'});return;
    }
    el.scrollIntoView({block:'nearest'});
    const r=el.getBoundingClientRect();
    Object.assign(luz.style,{left:r.left-6+'px',top:r.top-6+'px',width:r.width+12+'px',height:r.height+12+'px'});
    let x,y;
    if(r.right+cw+40<W&&r.width<200){x=r.right+22;y=r.top+r.height/2-ch/2;}       // al lado (menú)
    else{x=r.left+r.width/2-cw/2;y=r.bottom+ch+40<H?r.bottom+20:r.top-ch-20;}       // debajo o encima
    Object.assign(card.style,{left:entre(x,W-cw)+'px',top:entre(y,H-ch)+'px'});
}
function pintar(){
    const [vista,,titulo,texto]=pasos[i],n=++turno,ultimo=i===pasos.length-1;
    try{navigate(vista);}catch(e){}
    const card=caja.querySelector('.tu-card');
    card.querySelector('small').textContent=(i+1)+' de '+pasos.length;
    card.querySelector('h2').textContent=titulo;
    card.querySelector('p').textContent=texto;
    card.querySelector('.tu-barra i').style.width=((i+1)/pasos.length*100)+'%';
    card.querySelector('.tu-atras').hidden=!i;
    card.querySelector('.tu-saltar').style.visibility=ultimo?'hidden':'visible';
    card.querySelector('.tu-sigue').textContent=ultimo?(!simulado()&&sinProductos()?'Crear mi primer producto':'Terminar'):i?'Siguiente':'Empezar';
    card.querySelector('.tu-libre').hidden=!(ultimo&&simulado());
    card.querySelector('.tu-saltar').style.display=ultimo&&simulado()?'none':'';
    if(simulado()&&!i)card.querySelector('p').textContent='Un recorrido corto por cada parte, con un negocio de ejemplo ya lleno. Nada de esto toca tus registros.';
    if(simulado()&&ultimo)card.querySelector('p').textContent='¿Quieres finalizar el recorrido o explorar libre con los datos simulados?';
    colocar();setTimeout(()=>{if(n===turno)colocar();},320);
    card.querySelector('.tu-sigue').focus({preventScroll:true});
}
const sinProductos=()=>!state.catalogo.length;
function mover(d){
    if(i+d<0)return;
    if(i+d>=pasos.length){
        if(simulado())return terminar();
        const crear=sinProductos();cerrar();if(crear)navigate('catalogo');return;
    }
    i+=d;pintar();
}
function cerrar(){
    caja?.remove();caja=null;turno++;
    removeEventListener('resize',colocar);document.removeEventListener('keydown',teclas,true);
    try{navigate('resumen');}catch(e){}
}
/* Terminar o saltar: con datos simulados se vuelve a lo tuyo, salvo que ya estuvieras explorando. */
function terminar(){const s=window.OkenSimulacion;cerrar();if(s?.activa)s.salir();}
function teclas(e){
    if(!caja)return;
    if(e.key==='Tab'){const b=[...caja.querySelectorAll('button')].filter(visible),k=b.indexOf(document.activeElement);b[(k+(e.shiftKey?-1:1)+b.length)%b.length]?.focus();}
    else if(e.key==='Escape')terminar();
    else if(e.key==='ArrowRight')mover(1);
    else if(e.key==='ArrowLeft')mover(-1);
    else if(e.key==='Enter'||e.key===' ')return;
    e.preventDefault();e.stopPropagation();
}
function empezar(){
    if(caja||window.OkenMovil?.activa)return;   // el recorrido enseña la versión de PC
    /* Se anota al abrirlo: así sale una sola vez aunque se cierre a medias. */
    Negocios.cambiar(r=>r.tutorial=1);
    /* En la tienda general el recorrido se hace sobre un negocio de ejemplo, aparte de lo tuyo. */
    if(!simulado()&&businessTemplate!=='liquor'&&window.OkenSimulacion){
        window.conservarCarrito?.();
        const nuevo=sinProductos();
        Promise.resolve(window.NubeSesion?.sincronizar()).finally(()=>window.OkenSimulacion.entrar(nuevo));
        return;
    }
    estilos();
    try{navigate('resumen');}catch(e){}
    /* Fuera los módulos que este negocio tiene ocultos. */
    pasos=PASOS.filter(([,sel])=>!sel||!sel.startsWith('#nav-')||visible(document.querySelector(sel)));
    const ocultos=new Set(PASOS.filter(p=>!pasos.includes(p)).map(p=>p[0]));
    pasos=pasos.filter(p=>!ocultos.has(p[0]));
    if(simulado())pasos=pasos.filter(p=>p[1]!=='#ng-pasos'||visible(document.querySelector(p[1])));
    if(!pasos.length)return;
    i=0;
    caja=document.createElement('div');caja.id='tutorial';
    caja.innerHTML='<div class="tu-luz"></div><div class="tu-card" role="dialog" aria-modal="true" aria-labelledby="tu-titulo" aria-live="polite"><small></small><h2 id="tu-titulo"></h2><p></p><div class="tu-barra"><i></i></div><div class="tu-botones"><button type="button" class="tu-saltar">Saltar</button><button type="button" class="tu-atras">Atrás</button><button type="button" class="tu-libre" hidden>Explorar libre</button><button type="button" class="tu-sigue"></button></div></div>';
    document.body.appendChild(caja);
    caja.querySelector('.tu-saltar').onclick=terminar;
    caja.querySelector('.tu-libre').onclick=()=>{window.OkenSimulacion.explorar();cerrar();};
    caja.querySelector('.tu-atras').onclick=()=>mover(-1);
    caja.querySelector('.tu-sigue').onclick=()=>mover(1);
    addEventListener('resize',colocar);document.addEventListener('keydown',teclas,true);
    pintar();
}
window.Recorrido={empezar};

/* Primera vez: cuando la cuenta ya está al día. */
window.addEventListener('nube-lista',()=>{
    if(window.Bienvenida?.abrir())return;
    if(window.OkenMovil?.telefono)return;   // en el teléfono no se abre solo: es un recorrido de PC
    let visto=true;try{visto=!!JSON.parse(localStorage.getItem('oken_negocios_v1')).tutorial;}catch(e){}
    if(!visto&&!document.querySelector('#modal-generico:not(.hidden)'))empezar();
},{once:true});

/* Al volver de los datos simulados sin productos propios, se abre donde se crean. */
window.addEventListener('load',()=>{const v=window.OkenSimulacion?.destino;if(v)setTimeout(()=>navigate(v),300);});

/* Repetirlo: dentro de Ajustes. */
window.addEventListener('DOMContentLoaded',()=>{
    const base=abrirModal;
    abrirModal=function(titulo,...resto){
        base(titulo,...resto);
        if(titulo!=='Ajustes de negocios')return;
        const b=document.createElement('button');b.type='button';b.className='secondary-action';b.id='ver-recorrido';b.textContent='Ver el recorrido de nuevo';
        b.onclick=()=>{cerrarModal();empezar();};
        const fila=document.querySelector('#mg-body .nube-cuenta div');
        if(fila)fila.prepend(b);else document.getElementById('mg-body').appendChild(b);
    };
});
})();
