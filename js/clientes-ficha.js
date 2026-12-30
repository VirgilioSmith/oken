/* öken · Ficha del cliente: cifras, compras por mes, productos y compras recientes.
   Todo sale de sus ventas registradas; no estima ni inventa datos. */
(()=>{
const principal=()=>typeof businessTemplate==='undefined'||businessTemplate!=='liquor';
const fechaTxt=f=>f?String(f).slice(0,10).split('-').reverse().join('/'):'—';
const dias=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000);
const kpi=(l,v,cl='',id='')=>`<div class="ar-kpi ${cl}"><small>${l}</small><strong${id?` id="${id}"`:''}>${v}</strong></div>`;
const tablaCompleta=historialCliente;
function ver(id){
    const c=state.clientes.find(x=>x.id===id);if(!c)return;
    const hoy=hoyISO(),vs=ventasCliente(c).slice().sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
    const porEntregar=state.ventas.filter(v=>(v.clienteId===c.id||(!v.clienteId&&v.cliente===c.nombre))&&ventaPendiente(v)&&agendaEstado(v)!=='Cancelada');
    const total=sumBy(vs,v=>v.total),fechas=[...new Set(vs.map(v=>String(v.fecha).slice(0,10)))].sort();
    const ultima=fechas.at(-1),hace=ultima?Math.max(0,dias(ultima,hoy)):null;
    const cada=fechas.length>1?Math.max(1,Math.round(dias(fechas[0],ultima)/(fechas.length-1))):null;
    const [anio,mes]=hoy.split('-').map(Number);
    const meses=Array.from({length:12},(_,i)=>fechaLocal(new Date(anio,mes-12+i,1)).slice(0,7));
    const porMes=meses.map(m=>sumBy(vs.filter(v=>String(v.fecha).startsWith(m)),v=>v.total)),tope=Math.max(...porMes,0);
    const barras=meses.map((m,i)=>{const nombre=MESES[Number(m.slice(5))-1].slice(0,3);return `<div class="cf-col" title="${esc(nombre+' '+m.slice(0,4)+': '+rd(porMes[i]))}"><div class="cf-bar"><i style="height:${tope?Math.round(porMes[i]/tope*100):0}%"></i></div><span>${esc(nombre)}</span><span class="sr-only">${rd(porMes[i])}</span></div>`;}).join('');
    const productos=new Map();
    for(const v of vs)for(const d of v.detalle||[]){const k=d.productoId||d.nombre,p=productos.get(k)||{nombre:d.nombre,unidades:0,importe:0};p.unidades+=Number(d.cantidad)||0;p.importe+=(Number(d.cantidad)||0)*(Number(d.precio)||0);productos.set(k,p);}
    const top=[...productos.values()].sort((a,b)=>b.importe-a.importe).slice(0,5),mayor=top[0]?.importe||0;
    const filasTop=top.map(p=>`<div class="ar-item"><div><b>${esc(p.nombre)}</b><br><span class="ar-sub">${p.unidades} ${p.unidades===1&&principal()?'unidad':'unidades'}</span></div><div class="ar-value">${rd(p.importe)}</div><div class="ar-bar" aria-hidden="true"><i style="width:${mayor?Math.round(p.importe/mayor*100):0}%"></i></div></div>`).join('')||'<p class="ar-empty">Sin productos todavía.</p>';
    const pendientes=new Set((window.Caja?Caja.porCobrar(hoyISO()):[]).map(v=>v.id));
    const recientes=vs.slice(0,12).map(v=>`<li><i aria-hidden="true"></i><span><b>${fechaTxt(v.fecha)}</b><br><span class="ar-sub">${esc((v.detalle||[]).map(d=>d.nombre+' × '+d.cantidad).join(', '))}${v.metodoFactura||v.metodoPago?' · '+esc(v.metodoFactura||v.metodoPago):''}${principal()&&window.Caja&&pendientes.has(v.id)?' · <b class="text-amber-700">Por cobrar</b>':''}</span></span><span class="ar-value">${rd(v.total)}</span></li>`).join('');
    const lugar=Territorio.label(Territorio.location(c));
    abrirModal('Ficha · '+c.nombre,`<div class="ar"><div class="ar-top"><span class="ar-sub">${esc([c.telefono||'Sin teléfono',c.email,lugar].filter(Boolean).join(' · '))}${c.fechaRegistro?' · cliente registrado el '+fechaTxt(c.fechaRegistro):''}${porEntregar.length?` · <b>Por entregar ${rd(sumBy(porEntregar,v=>v.total))}</b>`:''}<span data-acq-cliente="${esc(id)}" class="acq-cliente" hidden></span></span><button type="button" class="secondary-action ar-push" data-id="${esc(id)}" onclick="abrirModalCRM(this.dataset.id)">Editar datos</button>${businessTemplate!=='liquor'&&window.FacturaWhatsApp?.telefono({clienteId:id})?`<a class="secondary-action" target="_blank" rel="noopener" href="https://wa.me/${FacturaWhatsApp.telefono({clienteId:id})}">WhatsApp</a>`:''}</div><div class="ar-kpis">${kpi('Total comprado',rd(total),'main','cf-total')}${kpi('Compras',vs.length)}${kpi('Compra promedio',vs.length?rd(cents(total/vs.length)):'—')}${kpi('Última compra',ultima?`${fechaTxt(ultima)}<br><span class="ar-sub">${hace===0?'hoy':'hace '+hace+(hace===1?' día':' días')}</span>`:'—')}${kpi('Frecuencia',cada?`Cada ${cada} ${cada===1?'día':'días'}<br><span class="ar-sub">en promedio</span>`:'—')}</div><section class="ar-panel"><h4>Compras por mes · últimos 12 meses</h4><div class="cf-chart">${barras}</div></section><div class="ar-cols"><section class="ar-panel"><div class="ar-top" style="margin-bottom:6px"><h4 style="margin:0">Compras recientes</h4>${vs.length?`<button type="button" class="secondary-action ar-push" data-id="${esc(id)}" onclick="ClientesFicha.todas(this.dataset.id)">${vs.length===1&&principal()?'Ver la compra':'Ver las '+vs.length}</button>`:''}</div>${recientes?`<ol class="ar-time">${recientes}</ol>`:'<p class="ar-empty">Sin compras registradas.</p>'}</section><section class="ar-panel"><h4>Lo que más compra</h4>${filasTop}</section></div></div>`,'max-w-5xl');window.OkenAcq?.contactos();
}
historialCliente=ver;
window.ClientesFicha={ver,todas(id){tablaCompleta(id);$id('mg-body').insertAdjacentHTML('afterbegin',`<div class="ar-top" style="margin-bottom:12px"><button type="button" class="secondary-action" data-id="${esc(id)}" onclick="historialCliente(this.dataset.id)">← Volver a la ficha</button></div>`);}};
})();
