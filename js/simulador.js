/* öken · Simulador de publicidad: precio, costo, mensajes y conversión. Solo calcula; no guarda ni cambia registros. */
(()=>{
const n=id=>{const v=Number($id(id)?.value);return Number.isFinite(v)&&v>0?v:0;};
/* Costo promedio de lo que queda en inventario; si no hay lotes, el costo estimado del producto. */
function costoDe(p){
    const lotes=state.compras.filter(l=>l.productoId===p.id&&Number(l.cantidad_restante)>0);
    const unidades=lotes.reduce((t,l)=>t+Number(l.cantidad_restante),0);
    return unidades?cents(lotes.reduce((t,l)=>t+l.cantidad_restante*l.costo,0)/unidades):Number(p.costo)||0;
}
function calcular(d){
    const porMensaje=d.costoMensaje*d.tasa, inversion=d.presupuesto*d.tasa;
    const mensajes=porMensaje?inversion/porMensaje:0, ventas=mensajes*d.conversion/100;
    const margenUnidad=d.precio-d.costo-d.otros, ingresos=ventas*d.precio, ganancia=ventas*margenUnidad-inversion;
    return {mensajes,ventas,ingresos,costos:ventas*(d.costo+d.otros),inversion,ganancia,margenUnidad,
        porVenta:ventas?inversion/ventas:0,
        margen:ingresos?ganancia/ingresos*100:null,
        retorno:inversion?ganancia/inversion*100:null,
        conversionMinima:margenUnidad>0?porMensaje/margenUnidad*100:null,
        mensajeMaximo:margenUnidad>0?margenUnidad*d.conversion/100/d.tasa:null};
}
const pct=v=>v===null?'—':v.toFixed(1)+'%';
const num=v=>v.toLocaleString('en-US',{maximumFractionDigits:1});
function leer(){
    const usd=$id('sim-moneda').value==='USD';
    return {precio:n('sim-precio'),costo:n('sim-costo'),otros:n('sim-otros'),presupuesto:n('sim-presupuesto'),costoMensaje:n('sim-mensaje'),conversion:Math.min(100,n('sim-conversion')),tasa:usd?n('sim-tasa'):1,usd};
}
function pintar(){
    const d=leer(),out=$id('sim-resultado');
    $id('sim-tasa-campo').hidden=!d.usd;
    if(!d.precio||!d.presupuesto||!d.costoMensaje||!d.conversion||!d.tasa){out.innerHTML='<p class="text-sm font-bold text-slate-500 text-center py-6">Llena precio, publicidad, costo por mensaje y conversión.</p>';return;}
    const r=calcular(d),gana=r.ganancia>=0,liq=typeof businessTemplate!=='undefined'&&businessTemplate==='liquor',color=gana?(liq?'#059669':'var(--pos)'):(liq?'#dc2626':'var(--neg)');
    const cifra=(t,v,c)=>`<div class="p-3 rounded-2xl bg-slate-50 border border-slate-100"><p class="text-[11px] font-bold text-slate-500">${t}</p><p class="text-lg font-black"${c?` style="color:${c}"`:''}>${v}</p></div>`;
    /* De cada peso vendido: cuánto se va en producto y publicidad y cuánto queda. */
    const partes=r.ingresos?[['Costo',d.costo/d.precio*100,'#64748b'],...(d.otros?[['Otros',d.otros/d.precio*100,'#94a3b8']]:[]),['Publicidad',r.inversion/r.ingresos*100,liq?'#d97706':'var(--warn)'],[gana?'Ganancia':'Pérdida',Math.abs(r.margen),color]]:[];
    const total=Math.max(100,partes.reduce((t,p)=>t+(p[0]==='Pérdida'?0:p[1]),0));
    out.innerHTML=`<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">${cifra('Mensajes',num(r.mensajes))}${cifra('Ventas estimadas',num(r.ventas))}${cifra('Ingresos',rd(r.ingresos))}${cifra('Publicidad',rd(r.inversion))}
        ${cifra(gana?'Ganancia neta':'Pérdida',rd(Math.abs(r.ganancia)),color)}${cifra('Margen neto',pct(r.margen),color)}${cifra('Retorno sobre publicidad',pct(r.retorno),color)}${cifra('Publicidad por venta',rd(r.porVenta))}</div>
        <p class="text-[11px] font-bold text-slate-500 mt-3 mb-1">De cada venta</p>
        <div style="display:flex;gap:2px;height:12px;border-radius:6px;overflow:hidden">${partes.filter(p=>p[0]!=='Pérdida').map(p=>`<i style="display:block;width:${p[1]/total*100}%;background:${p[2]}"></i>`).join('')}</div>
        <p class="flex flex-wrap gap-4 mt-2 text-xs font-bold">${partes.map(p=>`<span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px;background:${p[2]}"></i>${p[0]} ${pct(p[1])}</span>`).join('')}</p>
        <p class="text-xs mt-3">${r.margenUnidad>0?`Para no perder: convierte al menos <b>${pct(r.conversionMinima)}</b> o paga como máximo <b>${d.usd?'US$ ':'RD$ '}${r.mensajeMaximo.toFixed(2)}</b> por mensaje.`:'<b style="color:'+(liq?'#dc2626':'var(--neg)')+'">Cada venta pierde dinero antes de la publicidad: sube el precio o baja el costo.</b>'}</p>`;
}
function producto(){
    const p=state.catalogo.find(x=>x.id===$id('sim-producto').value);
    if(p){$id('sim-precio').value=p.precio;$id('sim-costo').value=costoDe(p);}
    pintar();
}
function abrir(){
    if(!document.getElementById('sim-css')){const e=document.createElement('style');e.id='sim-css';e.textContent='#mg-box.sim-ancho{max-width:1000px}';document.head.appendChild(e);}
    const campo=(id,t,extra='')=>`<label class="block text-xs font-bold text-slate-500">${t}<input id="${id}" type="number" min="0" step="0.01" class="input-premium mt-1" oninput="Simulador.pintar()" ${extra}></label>`;
    abrirModal('Simulador de publicidad',`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:22px;align-items:start"><div class="space-y-3">
        <label class="block text-xs font-bold text-slate-500">Producto<select id="sim-producto" class="input-premium mt-1" onchange="Simulador.producto()"><option value="">Escribir los números</option>${state.catalogo.map(p=>`<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select></label>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:10px;align-items:end">${campo('sim-precio','Precio de venta (RD$)')}${campo('sim-costo','Costo por unidad (RD$)')}${campo('sim-otros','Otros por venta (RD$)','placeholder="Envío…"')}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:10px;align-items:end"><label class="block text-xs font-bold text-slate-500">Moneda del anuncio<select id="sim-moneda" class="input-premium mt-1" onchange="Simulador.pintar()"><option value="DOP">RD$</option><option value="USD">US$</option></select></label>${campo('sim-presupuesto','Publicidad (presupuesto)')}${campo('sim-mensaje','Costo por mensaje')}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:10px;align-items:end">${campo('sim-conversion','Conversión (% que compra)','max="100"')}<div id="sim-tasa-campo" hidden>${campo('sim-tasa','Tasa del dólar','placeholder="RD$ por US$"')}</div></div>
        </div><div id="sim-resultado" aria-live="polite"></div></div>`,'sim-ancho');
    const h=window.MktMensajes?.historial();
    if(h)for(const [id,v] of [['sim-mensaje',h.costoMensaje],['sim-conversion',h.conversion]]){
        if(v==null)continue;const campoReal=$id(id);campoReal.value=v;campoReal.before(Object.assign(document.createElement('span'),{className:'sim-real',textContent:' · tu promedio'}));
    }
    pintar();
}
window.Simulador={abrir,pintar,producto,calcular};
})();
