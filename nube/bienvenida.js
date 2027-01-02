/* öken · Bienvenida: al entrar por primera vez, con el negocio todavía vacío, se elige la plantilla,
   el nombre y el efectivo en caja. Después viene el recorrido. */
(()=>{
const OPCIONES=[
    ['principal','store','Tienda general',['Productos, inventario y punto de venta','Entregas, clientes y marketing','Egresos, activos y pasivos']],
    ['liquor','wine','Liquor store',['Venta rápida de mostrador','Operaciones del local, inventario y finanzas','Categorías de bebidas ya creadas']]
];
const vacio=()=>['catalogo','compras','ventas','egresos','clientes'].every(k=>!(state[k]||[]).length)&&!state.balance.activos.length&&!state.balance.pasivos.length;
const pendiente=()=>{try{const r=JSON.parse(localStorage.getItem('oken_negocios_v1'));return !r.bienvenida&&r.lista.length===1&&vacio();}catch(e){return false;}};
const caja0=()=>state.balance.cuentas.find(c=>c.nombre==='Caja'&&!(c.movimientos||[]).length);

function estilos(){
    const s=document.createElement('style');
    s.textContent=`#bienvenida{position:fixed;inset:0;z-index:450;overflow:auto;display:flex;background:var(--bg-bienvenida,#F5F5F5);color:#13151C;font-family:'Open Sans',system-ui,sans-serif}
#bienvenida form{margin:auto;width:760px;padding:32px 0}#bienvenida h2{font-size:30px;font-weight:800;letter-spacing:-.02em}#bienvenida>form>p{font-size:14px;opacity:.65;margin:4px 0 22px}
#bienvenida fieldset{border:0;padding:0;margin:0;display:grid;grid-template-columns:1fr 1fr;gap:16px}
#bienvenida .bv-op{position:relative;display:block;padding:24px;border-radius:24px;background:#fff;border:2px solid #e3e4e8;cursor:pointer}
#bienvenida .bv-op input{position:absolute;opacity:0}#bienvenida .bv-op:has(input:checked){border-color:#13151C;box-shadow:0 14px 34px rgba(19,21,28,.12)}#bienvenida .bv-op:has(input:focus-visible){outline:3px solid #6366f1}
#bienvenida .bv-op svg{width:30px;height:30px}#bienvenida .bv-op strong{display:block;font-size:19px;font-weight:800;margin:12px 0 8px}#bienvenida ul{list-style:none;padding:0;font-size:13px;line-height:2;opacity:.75}
#bienvenida .bv-campos{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:20px}#bienvenida .bv-campos label{font-size:12px;font-weight:700;opacity:.8}
#bienvenida .bv-campos input{display:block;width:100%;margin-top:6px;padding:12px 14px;border-radius:13px;border:1px solid #e3e4e8;background:#fff;color:inherit;font:400 14px 'Open Sans',system-ui,sans-serif}
#bienvenida button{width:100%;margin-top:22px;padding:15px;border:0;border-radius:14px;background:#13151C;color:#fff;font:800 14px 'Open Sans',system-ui,sans-serif;cursor:pointer}#bienvenida button:disabled{opacity:.55}#bienvenida .bv-op .bv-ver{margin-top:14px;padding:11px;background:transparent;color:inherit;border:1px solid currentColor;font-size:13px}
@media(max-width:600px){#bienvenida form{width:100%;padding:calc(env(safe-area-inset-top) + 24px) 16px 32px}#bienvenida fieldset,#bienvenida .bv-campos{grid-template-columns:1fr}}
html[data-theme=dark] #bienvenida{background:#000000;color:#f5f5f5}html[data-theme=dark] #bienvenida .bv-op,html[data-theme=dark] #bienvenida .bv-campos input{background:#151515;border-color:#303030}
html[data-theme=dark] #bienvenida .bv-op:has(input:checked){border-color:#f5f5f5}html[data-theme=dark] #bienvenida button{background:#f5f5f5;color:#000000}html[data-theme=dark] #bienvenida .bv-op .bv-ver{background:transparent;color:inherit}`;
    document.head.appendChild(s);
}
/* Devuelve true si mostró la bienvenida. */
function abrir(){
    if(!pendiente()||document.getElementById('bienvenida'))return false;
    estilos();
    const n=Negocios.activo(),d=document.createElement('div');
    d.id='bienvenida';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','bv-titulo');
    d.innerHTML='<form><h2 id="bv-titulo">Te damos la bienvenida a öken</h2><p>¿Qué tipo de negocio tienes? Se elige una sola vez; para otro tipo, creas otro negocio.</p><fieldset aria-label="Plantilla">'
        +OPCIONES.map(([k,icono,titulo,lineas])=>`<label class="bv-op"><input type="radio" name="bv-plantilla" value="${k}" ${k===n.plantilla?'checked':''}><i data-lucide="${icono}" aria-hidden="true"></i><strong>${titulo}</strong><ul>${lineas.map(l=>'<li>'+l+'</li>').join('')}</ul>${window.OkenSimulacion?`<button type="button" class="bv-ver" data-ver="${k}">Ver con un ejemplo</button>`:''}</label>`).join('')
        +'</fieldset><div class="bv-campos"><label>Nombre de tu negocio<input id="bv-nombre" maxlength="34" required></label><label>Efectivo en caja hoy (RD$)<input id="bv-caja" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00"></label></div><button>Continuar</button></form>';
    document.body.appendChild(d);
    d.querySelectorAll('[data-ver]').forEach(b=>b.addEventListener('click',e=>{e.preventDefault();window.OkenSimulacion.ver(b.dataset.ver);}));
    if(window.lucide)lucide.createIcons();
    d.querySelector('#bv-nombre').value=n.nombre;
    d.querySelector('input:checked').focus();
    d.querySelector('form').onsubmit=async e=>{
        e.preventDefault();
        const nombre=d.querySelector('#bv-nombre').value.trim(),key=d.querySelector('input[name="bv-plantilla"]:checked').value,saldo=Number(d.querySelector('#bv-caja').value||0);
        if(!nombre)return d.querySelector('#bv-nombre').focus();
        if(!Number.isFinite(saldo)||saldo<0)return showToast('El efectivo en caja no puede ser negativo.','error');
        d.querySelector('button').disabled=true;
        Negocios.categorias(key).forEach(c=>Comercial.ensurePath(state,c));
        const c=caja0();if(c)c.saldoInicial=cents(saldo);
        if(!guardarLocal()||!Negocios.cambiar(r=>{const x=r.lista[0];x.nombre=nombre;x.plantilla=key;delete x.ocultos;r.bienvenida=1;})){d.querySelector('button').disabled=false;return showToast('No se pudo guardar. Inténtalo de nuevo.','error');}
        await window.NubeSesion?.sincronizar();
        location.reload();   // la plantilla se aplica al abrir
    };
    return true;
}
window.Bienvenida={abrir};
})();
