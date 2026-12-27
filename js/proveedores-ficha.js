/* öken · Ficha del proveedor: solo lo gastado en él (por mes, por tipo y en qué productos).
   Sale de los egresos y lotes registrados; las facturas siguen disponibles aparte. */
(()=>{
const fechaTxt=f=>f?String(f).slice(0,10).split('-').reverse().join('/'):'—';
const kpi=(l,v,cl='',id='')=>`<div class="ar-kpi ${cl}"><small>${l}</small><strong${id?` id="${id}"`:''}>${v}</strong></div>`;
const facturas=historialProveedor;
const fila=(nombre,nota,monto,parte)=>`<div class="ar-item"><div><b>${esc(nombre)}</b><br><span class="ar-sub">${nota}</span></div><div class="ar-value">${rd(monto)}</div><div class="ar-bar" aria-hidden="true"><i style="width:${parte}%"></i></div></div>`;
const pct=(a,b)=>b?Math.max(0,Math.min(100,Math.round(a/b*100))):0;
function ver(id){
    const p=state.proveedores.find(x=>x.id===id);if(!p)return;
    const hoy=hoyISO(),gastos=state.egresos.filter(e=>e.proveedorId===id&&String(e.fecha||'').slice(0,10)<=hoy);
    const total=sumBy(gastos,e=>e.monto),enPeriodo=periodo==='ALL'?gastos:gastos.filter(e=>String(e.fecha).startsWith(periodo));
    const corte=corteBalance(),deuda=cents(sumBy((state.balance?.pasivos||[]).filter(d=>d.proveedorId===id),d=>Math.max(0,saldoDeuda(d,corte))));
    const ultimo=gastos.map(e=>String(e.fecha).slice(0,10)).sort().pop();
    const [anio,mes]=hoy.split('-').map(Number);
    const meses=Array.from({length:12},(_,i)=>fechaLocal(new Date(anio,mes-12+i,1)).slice(0,7));
    const porMes=meses.map(m=>sumBy(gastos.filter(e=>String(e.fecha).startsWith(m)),e=>e.monto)),tope=Math.max(...porMes,0);
    const barras=meses.map((m,i)=>{const n=MESES[Number(m.slice(5))-1].slice(0,3);return `<div class="cf-col" title="${esc(n+' '+m.slice(0,4)+': '+rd(porMes[i]))}"><div class="cf-bar"><i style="height:${tope?pct(porMes[i],tope):0}%"></i></div><span>${esc(n)}</span><span class="sr-only">${rd(porMes[i])}</span></div>`;}).join('');
    const tipos=new Map();
    for(const e of gastos){const k=esStock(e)?'Gastos de inventario':categoriaEjecutiva(e);tipos.set(k,cents((tipos.get(k)||0)+Number(e.monto||0)));}
    const filasTipo=[...tipos].sort((a,b)=>b[1]-a[1]).map(([k,m])=>fila(k,pct(m,total)+'% de lo gastado',m,pct(m,total))).join('')||'<p class="ar-empty">Sin gastos registrados.</p>';
    const propios=new Set(gastos.map(e=>e.id)),productos=new Map();
    for(const l of state.compras){if(!propios.has(l.egresoId))continue;const x=productos.get(l.productoId)||{nombre:prodPorId(l.productoId)?.nombre||l.productoId,u:0,m:0};x.u+=Number(l.cantidad)||0;x.m=cents(x.m+(Number(l.cantidad)||0)*(Number(l.costo)||0));productos.set(l.productoId,x);}
    const top=[...productos.values()].sort((a,b)=>b.m-a.m).slice(0,6);
    const filasProd=top.map(x=>fila(x.nombre,x.u+' unidades',x.m,pct(x.m,top[0].m))).join('');
    const boton=(t,fn)=>`<button type="button" class="secondary-action" data-id="${esc(id)}" onclick="${fn}">${t}</button>`;
    abrirModal('Ficha · '+p.nombre,`<div class="ar"><div class="ar-top"><span class="ar-chip">${p.activo===false?'Inactivo':'Activo'}</span><span class="ar-sub">${esc((p.tipos||[]).join(' · ')||'Sin tipo de gasto')}${ultimo?' · último gasto el '+fechaTxt(ultimo):''}</span><span class="ar-push">${boton('Editar datos','abrirFormularioProveedor(this.dataset.id)')}</span></div><div class="ar-kpis">${kpi('Gastado en total',rd(total),'main','vf-total')}${kpi(periodo==='ALL'?'Gastado · histórico':'Gastado · '+esc(mesLabel(periodo)),rd(sumBy(enPeriodo,e=>e.monto)))}${kpi('Gasto promedio',gastos.length?rd(cents(total/gastos.length)):'—')}${kpi('Del gasto en proveedores',pct(total,sumBy(state.egresos.filter(e=>e.proveedorId&&String(e.fecha||'').slice(0,10)<=hoy),e=>e.monto))+'%')}${kpi('Saldo pendiente',rd(deuda))}</div><section class="ar-panel"><h4>Gasto por mes · últimos 12 meses</h4><div class="cf-chart">${barras}</div></section><div class="ar-dock">${gastos.length?boton('Ver gastos de '+anio,'ProveedoresFicha.gastos(this.dataset.id)'):''}${comprasProveedor(id).length?boton('Ver facturas de inventario','ProveedoresFicha.facturas(this.dataset.id)'):''}</div><div class="ar-cols"><section class="ar-panel"><h4>En qué se gasta</h4>${filasTipo}</section>${filasProd?`<section class="ar-panel"><h4>Productos que le compras</h4>${filasProd}</section>`:''}</div></div>`,'max-w-5xl');
}
const volver=id=>`<div class="ar-top" style="margin-bottom:12px"><button type="button" class="secondary-action" data-id="${esc(id)}" onclick="historialProveedor(this.dataset.id)">← Volver a la ficha</button></div>`;
/* Las pantallas de detalle conservan su contenido; su único "atrás" pasa a ser la ficha. */
const conVuelta=id=>{$id('mg-body').querySelector(':scope>button')?.remove();$id('mg-body').insertAdjacentHTML('afterbegin',volver(id));};
historialProveedor=ver;
const renderBase=renderProveedores;
renderProveedores=function(){
    const r=renderBase.apply(this,arguments);
    for(const b of document.querySelectorAll('#prov-grid button[onclick*="historialProveedor"]')){
        b.textContent='Abrir ficha';
        for(const otro of b.parentElement.querySelectorAll('button[onclick*="detalleGastosProveedor"]'))otro.remove();
    }
    // Acciones reconocibles sin perder sus etiquetas accesibles.
    const iconos=[['historialProveedor','folder-open'],['abrirFormularioProveedor','pencil'],['cambiarEstadoProveedor','power']];
    for(const [fn,ico] of iconos)for(const b of document.querySelectorAll('#prov-grid button[onclick*="'+fn+'"]')){
      if(!b.querySelector('svg,i[data-lucide]'))b.insertAdjacentHTML('afterbegin','<i data-lucide="'+ico+'" class="w-4 h-4 inline-block mr-1" aria-hidden="true"></i>');
    }
    window.lucide?.createIcons();return r;
};
window.ProveedoresFicha={ver,
    facturas(id){facturas(id);conVuelta(id);},
    gastos(id){proveedorGastoRango=String(new Date(hoyISO()+'T12:00:00').getFullYear());detalleGastosProveedor(id);conVuelta(id);}
};
})();
