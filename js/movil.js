/* öken · Vista de teléfono: lo que se hace fuera del escritorio (resumen, vender, agenda, inventario y
   gastos). No calcula por su cuenta: rellena los mismos formularios de la app y lee sus mismas cifras,
   así el teléfono y la PC cuadran siempre. Solo para la tienda general. */
(()=>{
const M=window.OkenMovil;if(!M?.activa)return;
const PESTANAS=[['resumen','home','Resumen'],['agenda','calendar-clock','Agenda'],['vender','shopping-cart','Vender'],['inventario','warehouse','Inventario'],['gasto','wallet','Gasto']];
let caja=null,tab='resumen',busca='',hoja=null;
let agendaModo='entregas';
const gasto={monto:'',cat:'',cuenta:'',concepto:''},venta={};
let grupo='',quien='',bajo=false;
let invRuta=[],invAbierto=false,historial=null,histBusca='',histMes='',histLimite=25;
const $=s=>caja.querySelector(s);
const icono=n=>`<i data-lucide="${n}"></i>`;
const iconos=()=>window.lucide?.createIcons({root:caja});
const fecha=f=>String(f||'').slice(0,10).split('-').reverse().slice(0,2).join('/');
const vacio=t=>`<p class="mv-vacio">${t}</p>`;
/* Copia las opciones de un selector de la app. */
const opciones=(id,valor)=>[...($id(id)?.options||[])].map(o=>`<option value="${esc(o.value)}" ${o.value===(valor??$id(id).value)?'selected':''}>${esc(o.textContent)}</option>`).join('');
/* Lo que se puede vender es lo que tiene quien entrega: el POS ya lo sabe (js/mensajeros.js). */
const libre=id=>posRestante(id,hoyISO());
const origen=()=>$id('pos-origen')?.value||'';
function saleDe(){
    const personas=window.Manos?.personas()||[];if(!personas.length)return '';
    const aviso=carritoPOS.length?Manos.revisar(carritoPOS):'';
    return `<small class="mv-rot">El inventario sale de</small><div class="mv-chips">${['',...personas].map(p=>`<button type="button" data-origen="${esc(p)}" aria-pressed="${p===origen()}">${esc(p?(personas.length>1?p:'Mensajero'):'Tú')}</button>`).join('')}</div>`+(aviso?`<small class="mv-aviso" role="alert">${esc(aviso)}</small>`:'');
}
const total=()=>cents(sumBy(carritoPOS,l=>l.cantidad*l.precio));
const unidades=()=>sumBy(carritoPOS,l=>l.cantidad);

function resumen(){
    navigate('resumen');Resumen.render();
    const m=Resumen.model();
    const kpis=[...document.querySelectorAll('#resumen-root .rs-metric')].map(k=>`<div class="mv-card"><small>${esc(k.querySelector(':scope>span').textContent.trim())}</small><div class="mv-cifra">${k.querySelector('strong').innerHTML}</div><div class="mv-var">${k.querySelector('.rs-var')?.innerHTML||''}</div></div>`).join('');
    const fila=(t,n,ir)=>`<button type="button" class="mv-fila" data-ir="${ir}"><strong>${t}</strong><b>${n}${icono('chevron-right')}</b></button>`;
    return kpis+`<div class="mv-card"><small>Pendiente hoy</small>${fila('Entregas',m.deliveries.length,'agenda')}${fila('Por cobrar',m.unpaid.length,'cobros')}${fila('Stock bajo',m.stock.length,'bajo')}</div><button type="button" class="mv-ancho mv-cierre" data-cierre-dia>${icono('clipboard-check')}Cierre del día</button>`;
}
/* El nombre abre su factura. */
const nombreFactura=(v,nombre)=>`<button type="button" class="mv-nombre" data-ver="${esc(v.id)}"><strong>${esc(nombre||'Consumidor final')}</strong>${icono('chevron-right')}</button>`;
/* «Hoy · 3:00 p. m.» se lee antes que «27/12 15:00»; lo atrasado, en rojo. */
function cuando(v){
    const dia=String(v.fecha_entrega||'').slice(0,10),dist=Math.round((new Date(dia+'T12:00')-new Date(hoyISO()+'T12:00'))/864e5);
    const nombre=dist===0?'Hoy':dist===1?'Mañana':dist===-1?'Ayer':new Date(dia+'T12:00').toLocaleDateString('es-DO',{weekday:'short'}).replace('.','')+' '+fecha(dia);
    const [h,m]=String(v.hora_entrega||'').split(':').map(Number),hora=Number.isFinite(m)?` · ${h%12||12}:${String(m).padStart(2,'0')} ${h<12?'a. m.':'p. m.'}`:'';
    return `<span class="${dist<0?'mv-tarde':''}">${nombre.charAt(0).toUpperCase()+nombre.slice(1)}${hora}</span>`;
}
const botonWa=v=>`<button type="button" data-wsp="${esc(v.id)}">${icono('message-circle')}WhatsApp</button>`;
/* WhatsApp del cliente: la factura con su diseño o un mensaje sobre el pedido. */
function hojaWhatsApp(id){
    const v=state.ventas.find(v=>v.id===id);if(!v)return;
    hoja=document.createElement('div');hoja.id='mv-hoja';caja.appendChild(hoja);
    hoja.innerHTML=`<div class="mv-menu"><div class="mv-linea"><h3>${esc(v.cliente||'Consumidor final')}</h3><button type="button" class="mv-x" data-cerrar aria-label="Cerrar">${icono('x')}</button></div>
    <button type="button" data-factura="${esc(v.id)}" disabled>${icono('receipt')}<span>Preparando factura…</span></button><button type="button" data-mensaje="${esc(v.id)}">${icono('message-circle')}Enviar mensaje</button></div>`;
    iconos();
    /* La imagen se prepara al abrir: el teléfono solo deja adjuntar en el mismo toque. */
    factura=null;const f=FacturasEstacionales.datos(id),boton=hoja.querySelector('[data-factura]');
    FacturaWhatsApp.imagen(f.sale,f.d,f.html).catch(()=>null).then(archivo=>{
        if(!boton.isConnected)return;factura={...f,archivo};boton.disabled=false;boton.querySelector('span').textContent='Enviar factura';
    });
}
let factura=null;
function chat(v,texto){window.open('https://wa.me/'+(window.FacturaWhatsApp?.telefono(v)||'')+'?text='+encodeURIComponent(texto),'_blank','noopener');}
function mensaje(v){
    const nombre=v.cliente&&v.cliente!=='Consumidor Final'?' '+v.cliente.split(' ')[0]:'';
    return `Hola${nombre}, le escribimos de ${Negocios.marca()||Negocios.activo().nombre} sobre su pedido (${Variantes.resumir(v.detalle)}). Total: ${rd(v.total)}.`;
}
function agenda(){
    const m=Resumen.model(),hoy=hoyISO();
    const entregas=(state.ventas||[]).filter(v=>v.is_agendada&&agendaEstado(v)==='Planificada'&&!v.anulada).sort((a,b)=>String((a.fecha_entrega||'9999')+(a.hora_entrega||'99:99')).localeCompare(String((b.fecha_entrega||'9999')+(b.hora_entrega||'99:99'))));
    const cobrables=m.unpaid.filter(v=>agendaEstado(v)==='Entregada');
    const cliente=v=>(state.clientes||[]).find(c=>c.id===v.clienteId);
    const unidades=v=>sumBy((v.detalle||[]),l=>Number(l.cantidad)||0);
    const contar=v=>`${unidades(v)} ${unidades(v)===1?'artículo':'artículos'}`;
    const hora=v=>{const [h,min]=String(v.hora_entrega||'').split(':').map(Number);return Number.isFinite(h)&&Number.isFinite(min)?`${h%12||12}:${String(min).padStart(2,'0')} ${h<12?'a. m.':'p. m.'}`:'Sin hora';};
    const fechaTitulo=d=>{
        if(!d)return 'Sin fecha';
        const f=new Date(d+'T12:00');if(!Number.isFinite(f.getTime()))return 'Sin fecha';const dif=Math.round((f-new Date(hoy+'T12:00'))/864e5);
        const rot=f.toLocaleDateString('es-DO',{weekday:'short',day:'numeric',month:'short'});
        return (dif===0?'Hoy · ':dif===1?'Mañana · ':dif<0?'Pendiente · ':'')+rot;
    };
    const factura=(v,sub)=>`<button type="button" class="mv-order-open" data-ver="${esc(v.id)}" aria-label="Ver factura de ${esc(v.cliente||'Consumidor final')}"><span><strong>${esc(v.cliente||'Consumidor final')}</strong><small>${esc(contar(v))}${sub?' · '+esc(sub):''}</small></span><span class="mv-order-price"><b>${rd(v.total)}</b>${icono('chevron-right')}</span></button>`;
    const tarjeta=v=>{
        const tel=String(cliente(v)?.telefono||'').replace(/[^\d+]/g,''),lugar=Territorio.label(Territorio.saleLocation(v)),envio=Territorio.shipment(v)===true;
        return `<div class="mv-time-row"><div class="mv-time">${esc(hora(v))}</div><article class="mv-order">${factura(v,envio?'Con envío':'Sin envío')}
        ${envio&&lugar?`<small class="mv-location">${icono('map-pin')}${esc(lugar)}</small>`:''}
        <div class="mv-quick-actions" role="group" aria-label="Acciones de entrega">
        ${tel?`<a href="tel:${tel}" aria-label="Llamar" title="Llamar">${icono('phone')}</a>`:''}
        <button type="button" class="mv-quick-wa" data-wsp="${esc(v.id)}" aria-label="WhatsApp" title="WhatsApp">${icono('message-circle')}</button>
        <button type="button" data-cambiar="${esc(v.id)}" aria-label="Cambiar entrega" title="Cambiar entrega">${icono('calendar-clock')}</button>
        ${envio&&lugar?`<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lugar)}" target="_blank" rel="noopener" aria-label="Ver ruta" title="Ver ruta">${icono('map-pin')}</a>`:''}
        <button type="button" class="mv-quick-done" data-entregar="${esc(v.id)}" aria-label="Marcar entregada" title="Marcar entregada">${icono('check')}</button>
        </div>
        ${envio?`<div class="mv-pay-panel"><label class="mv-pago">Pago real al mensajero (RD$)<input type="number" inputmode="decimal" min="0" step="0.01" class="mv-campo" data-pago="${esc(v.id)}" value="${v.pagoMensajero!=null?esc(v.pagoMensajero):v.envioAdicional>0?esc(cents((Number(v.costoEnvio)||0)+Number(v.envioAdicional))):''}" placeholder="${Number(v.costoEnvio)||0}"></label></div>`:''}</article></div>`;
    };
    const grupos=new Map();
    for(const v of entregas){const d=String(v.fecha_entrega||'').slice(0,10);if(!grupos.has(d))grupos.set(d,[]);grupos.get(d).push(v);}
    const solicitudes=[...grupos].map(([d,vs])=>`<section class="mv-day"><div class="mv-day-title"><strong>${esc(fechaTitulo(d))}</strong><small>${vs.length} ${vs.length===1?'entrega':'entregas'}</small></div>${vs.map(tarjeta).join('')}</section>`).join('');
    const cobros=cobrables.map(v=>`<article class="mv-order mv-cobro">${factura(v,'Venta del '+fecha(v.fecha))}
    <div class="mv-cobro-line"><small>${v.mensajero?'Mensajero: '+esc(v.mensajero):'Pendiente de cobro'}</small><span>Por confirmar</span></div>
    <div class="mv-cobro-direct"><button type="button" class="mv-cobro-wa" data-wsp="${esc(v.id)}" aria-label="WhatsApp" title="WhatsApp">${icono('message-circle')}</button><button type="button" class="mv-cobro-confirmar" data-cobrar="${esc(v.id)}">${icono('banknote')}Confirmar cobro</button></div></article>`).join('');
    return `<div class="mv-seg"><button type="button" data-agenda-modo="entregas" aria-pressed="${agendaModo==='entregas'}">Entregas <b>${entregas.length}</b></button><button type="button" data-agenda-modo="cobros" aria-pressed="${agendaModo==='cobros'}">Por cobrar <b>${cobrables.length}</b></button></div>`+
    (agendaModo==='cobros'?(cobrables.length?`<div class="mv-cobro-total"><small>Pendiente de recibir</small><strong>${rd(sumBy(cobrables,v=>v.total))}</strong></div>${cobros}`:vacio('No hay cobros pendientes.')):(solicitudes||vacio('No hay entregas pendientes.')));
}

function productos(){
    const q=busca.trim().toLowerCase();
    return (state.catalogo||[]).filter(p=>p.activo!==false&&(!q||String(p.nombre+' '+(p.referencia||p.sku||'')).toLowerCase().includes(q))).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
}
const tarjetaProducto=p=>`<button type="button" class="mv-prod" data-sumar="${esc(p.id)}" ${libre(p.id)>0?'':'disabled'}><strong>${esc(p.nombre)}</strong><span>${rd(p.precio)}</span><small>${Math.max(0,libre(p.id))} uds.</small></button>`;
const existencia=p=>quien?Variantes.cantidad(p,quien):stockDisponible(p.id,hoyISO());
const precios=hijos=>{const v=hijos.map(h=>Number(h.p.precio)||0),a=Math.min(...v);return (a<Math.max(...v)?'Desde ':'')+rd(a);};
const tarjetaGrupo=g=>{const n=sumBy(g.hijos,h=>Math.max(0,libre(h.p.id))),en=sumBy(carritoPOS.filter(l=>g.hijos.some(h=>h.p.id===l.productoId)),l=>l.cantidad);return `<button type="button" class="mv-prod" data-grupo="${esc(g.base)}"><strong>${esc(g.base)}</strong><span>${precios(g.hijos)}</span><small>${g.hijos.length} colores · ${n} uds.</small>${en?`<em>${en}</em>`:''}</button>`;};
/* Lo que se puede vender va primero; lo agotado queda al final. */
const hay=g=>(g.p?[g.p]:g.hijos.map(h=>h.p)).some(p=>libre(p.id)>0)?0:1;
const listaVender=()=>Variantes.agrupar(productos()).sort((a,b)=>hay(a)-hay(b)).map(g=>g.p?tarjetaProducto(g.p):tarjetaGrupo(g)).join('')||vacio('No hay productos.');
const claseStock=p=>existencia(p)<=0?'neg':existencia(p)<=stockMinimo(p)?'warn':'';
const quienTiene=ids=>{const t=quien?'':Variantes.reparto(ids);return t?`<small class="mv-mano">${esc(t)}</small>`:'';};
const filaStock=(p,nombre,extra='')=>`<div class="mv-linea mv-item ${extra}"><span><strong>${esc(nombre)}</strong><small>${rd(p.precio)}</small>${quienTiene([p.id])}</span><b class="${claseStock(p)}">${existencia(p)} uds.</b></div>`;
/* «Stock bajo» desde el Resumen: solo lo que hay que reponer, con la misma cuenta que allí. */
const porReponer=()=>new Set(bajo?Resumen.model().stock.map(r=>r.id):[]);
function inventarioProductos(){
    const reponer=porReponer();
    return productos().filter(p=>Comercial.prefix(Comercial.full(p),invRuta)&&(!quien||existencia(p)>0)&&(!bajo||reponer.has(p.id)));
}
function invKpis(lista){
    const cantidad=p=>quien?Math.max(0,existencia(p)):stockDe(p.id);
    const unidades=sumBy(lista,cantidad),inversion=sumBy(lista,p=>cantidad(p)*costoPromedio(p.id)),potencial=sumBy(lista,p=>cantidad(p)*(Number(p.precio)||0));
    const datos=[[quien==='tu'?'Unidades contigo':quien==='men'?'Unidades mensajero':'Stock físico total',unidades.toLocaleString('es-DO')],['Inversión real',rd(inversion)],['Costo promedio (CPP)',rd(unidades?inversion/unidades:0)],['Proyección de ventas',rd(potencial)]];
    return datos.map(([t,v])=>`<div class="mv-inv-kpi"><small>${t}</small><strong>${v}</strong></div>`).join('');
}
function filtrosInventario(){
    const catalogo=(state.catalogo||[]).filter(p=>p.activo!==false);
    while(invRuta.length&&!catalogo.some(p=>Comercial.prefix(Comercial.full(p),invRuta)))invRuta.pop();
    const campos=Comercial.labels.map((nombre,i)=>{
        if(i>invRuta.length)return '';
        const padre=invRuta.slice(0,i),opciones=[...new Set(catalogo.filter(p=>Comercial.prefix(Comercial.full(p),padre)).map(p=>Comercial.full(p)[i]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
        if(!opciones.length)return '';
        return `<label>${esc(nombre)}<select class="mv-campo" data-inv-nivel="${i}"><option value="">Todas</option>${opciones.map(o=>`<option value="${esc(o)}" ${invRuta[i]===o?'selected':''}>${esc(o)}</option>`).join('')}</select></label>`;
    }).join('');
    return `<div class="mv-inv-filters" ${invAbierto?'':'hidden'}>${campos}<button type="button" class="mv-inv-clear" data-inv-limpiar>${icono('x')} Limpiar filtros</button></div>`;
}
function inventarioVista(){
    if(!Variantes.hayMensajeros())quien='';
    const filtros=filtrosInventario(),lista=inventarioProductos();
    return `<div class="mv-inv-kpis" id="mv-inv-kpis">${invKpis(lista)}</div>`+
    (bajo?`<button type="button" class="mv-quitar" data-ir="inventario">Solo stock bajo ${icono('x')}</button>`:'')+
    (Variantes.hayMensajeros()?`<div class="mv-chips">${Variantes.botones(quien)}</div>`:'')+
    `<div class="mv-inv-toolbar">${buscador()}<button type="button" class="mv-filter-toggle" data-inv-filtros aria-expanded="${invAbierto}">${icono('sliders-horizontal')} Filtros${invRuta.length?' · '+invRuta.length:''}</button></div>`+
    filtros+(invRuta.length?`<small class="mv-inv-path">${esc(invRuta.join(' › '))}</small>`:'')+
    `<small id="mv-inv-count" class="mv-inv-count">${lista.length} ${lista.length===1?'producto':'productos'} · ${quien?'Existencias':'Stock disponible'}</small><div class="mv-card" id="mv-lista">${listaInventario(lista)}</div>`;
}
function actualizarInventario(){
    const lista=inventarioProductos();
    $('#mv-lista').innerHTML=listaInventario(lista);
    $('#mv-inv-kpis').innerHTML=invKpis(lista);
    $('#mv-inv-count').textContent=`${lista.length} ${lista.length===1?'producto':'productos'} · ${quien?'Existencias':'Stock disponible'}`;
    iconos();
}
function listaInventario(lista=inventarioProductos()){
    const grupos=Variantes.agrupar(lista);
    return grupos.map(g=>{
        if(g.p)return filaStock(g.p,g.p.nombre);
        const n=sumBy(g.hijos,h=>existencia(h.p)),ids=g.hijos.map(h=>h.p.id);
        return `<details class="mv-stock-group"><summary class="mv-linea mv-item"><span><strong>${esc(g.base)}</strong><small>${g.hijos.length} variantes</small>${quienTiene(ids)}</span><b class="mv-stock-count ${n<=0?'neg':''}">${n} uds. ${icono('chevron-down')}</b></summary><div class="mv-stock-children">${g.hijos.map(h=>filaStock(h.p,h.color,'mv-color')).join('')}</div></details>`;
    }).join('')||vacio('No hay productos.');
}
/* Los colores de un producto: se tocan y se van sumando sin salir de la hoja. */
function abrirColores(base){grupo=base;hoja=document.createElement('div');hoja.id='mv-hoja';caja.appendChild(hoja);pintarColores();}
function pintarColores(){
    const g=Variantes.agrupar(productos()).find(x=>x.base===grupo)||Variantes.agrupar((state.catalogo||[]).filter(p=>p.activo!==false)).find(x=>x.base===grupo);
    if(!g)return cerrarHoja();
    hoja.innerHTML=`<div class="mv-linea"><h3>${esc(g.base)}</h3><button type="button" class="mv-x" data-cerrar aria-label="Cerrar">${icono('x')}</button></div>
    <div class="mv-grid">${g.hijos.map(h=>{const en=sumBy(carritoPOS.filter(l=>l.productoId===h.p.id),l=>l.cantidad);return `<button type="button" class="mv-prod" data-sumar="${esc(h.p.id)}" ${libre(h.p.id)>0?'':'disabled'}><strong>${esc(h.color)}</strong><span>${rd(h.p.precio)}</span><small>${Math.max(0,libre(h.p.id))} uds.</small>${en?`<em>${en}</em>`:''}</button>`;}).join('')}</div>
    <button type="button" class="mv-ancho" data-cerrar>Listo</button>`;
    iconos();
}
const barra=()=>carritoPOS.length?`<div class="mv-cobrar"><span>${unidades()} ${unidades()===1?'artículo':'artículos'}<strong>${rd(total())}</strong></span><button type="button" data-hoja>Cobrar</button></div>`:'';
const buscador=()=>`<input type="search" class="mv-campo" id="mv-busca" placeholder="Buscar producto" value="${esc(busca)}" autocomplete="off">`;
/* Preferencia de este teléfono: la última cuenta de la que salió un gasto. */
const recordada=()=>{try{return localStorage.getItem('oken_mv_cuenta')||''}catch(e){return ''}};
function formGasto(){
    Caja.pintar();
    if(!CATS_GASTO.includes(gasto.cat))gasto.cat=CATS_GASTO.find(c=>/log/i.test(c))||CATS_GASTO[0];
    const cuentas=$id('egre-cuenta')?.options.length>1;
    if(cuentas){const hayCuentas=[...$id('egre-cuenta').options].map(o=>o.value).filter(Boolean),ultima=recordada();
        if(!hayCuentas.includes(gasto.cuenta))gasto.cuenta=hayCuentas.includes(ultima)?ultima:hayCuentas.length===1?hayCuentas[0]:'';}
    return `<form id="mv-gasto"><label>Monto (RD$)<input class="mv-campo mv-monto" id="mv-monto" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(gasto.monto)}" placeholder="0.00" required></label>
    <small class="mv-rot">Tipo</small><div class="mv-chips">${CATS_GASTO.map(c=>`<button type="button" data-cat="${esc(c)}" aria-pressed="${c===gasto.cat}">${esc(c.replace(/^Gastos (de )?/,'').replace(/^./,x=>x.toUpperCase()))}</button>`).join('')}</div>
    ${cuentas?`<label>Sale de<select class="mv-campo" id="mv-cuenta" required>${opciones('egre-cuenta',gasto.cuenta)}</select></label>`:''}
    ${gasto.cat===CATS_GASTO[0]?`<label>Concepto<select class="mv-campo" id="mv-concepto" required><option value="">Elige el concepto</option>${GastoForm.CONCEPTOS.map(c=>`<option ${c===gasto.concepto?'selected':''}>${esc(c)}</option>`).join('')}</select></label>`:''}
    <button type="submit" class="mv-ancho">Guardar gasto</button></form><p class="mv-vacio">Las compras de mercancía se registran en la PC.</p>`;
}
function abrirHistorialMovil(){
    if(historial)return;
    histBusca='';histMes='';histLimite=25;
    historial=document.createElement('section');historial.id='mv-historial';historial.setAttribute('role','dialog');historial.setAttribute('aria-modal','true');historial.setAttribute('aria-labelledby','mv-hist-titulo');caja.appendChild(historial);
    historial.innerHTML=`<div class="mv-hist-head"><div class="mv-linea"><h3 id="mv-hist-titulo">Historial de facturación</h3><button type="button" class="mv-x" data-hist-cerrar aria-label="Cerrar historial">${icono('x')}</button></div>
    <input type="search" class="mv-campo" id="mv-hist-busca" placeholder="Ticket, cliente o producto" aria-label="Buscar factura" autocomplete="off">
    <div class="mv-hist-filters"><label>Mes<input type="month" class="mv-campo" id="mv-hist-mes"></label><button type="button" data-hist-limpiar>${icono('x')} Limpiar</button></div></div><div id="mv-hist-lista"></div>`;
    pintarHistorialMovil();
}
function datosHistorial(){
    const q=invNorm(histBusca);
    return [...(state.ventas||[]),...(state.ventasAnuladas||[]).map(v=>({...v,anulada:true}))].filter(v=>{
        const numero=window.numeroFactura?.(v.id)||v.id;
        return (!histMes||String(v.fecha).startsWith(histMes))&&(!q||[numero,v.id,v.cliente,v.mensajero,...(v.detalle||[]).map(d=>d.nombre)].some(s=>invNorm(s).includes(q)));
    }).sort((a,b)=>String(b.fecha||'').localeCompare(String(a.fecha||''))||String(b.id).localeCompare(String(a.id)));
}
function historialFila(v){
    const n=sumBy(v.detalle||[],d=>Number(d.cantidad)||0),num=window.numeroFactura?.(v.id)||v.id,fecha=String(v.fecha||'').slice(0,10).split('-').reverse().join('/');
    const estado=v.anulada?'Anulada':v.is_agendada?agendaEstado(v):'Venta directa',clase=v.anulada?'neg':estado==='Planificada'?'warn':'';
    const interior=`<span class="mv-hist-info"><strong>${esc(v.cliente||'Consumidor final')}</strong><small>${esc(num)} · ${esc(fecha)}</small><small>${n} ${n===1?'artículo':'artículos'} · <span class="${clase}">${esc(estado)}</span>${v.facturaDiseno===null?' · Sin factura digital':''}</small></span><span class="mv-hist-price"><b>${rd(v.total)}</b>${v.facturaDiseno===null?'':icono('chevron-right')}</span>`;
    return v.facturaDiseno===null?`<div class="mv-hist-row">${interior}</div>`:`<button type="button" class="mv-hist-row" data-hist-factura="${esc(v.id)}" aria-label="Ver factura ${esc(num)}">${interior}</button>`;
}
function pintarHistorialMovil(){
    if(!historial)return;
    const lista=datosHistorial(),visibles=lista.slice(0,histLimite);
    historial.querySelector('#mv-hist-lista').innerHTML=`<small class="mv-hist-count">${lista.length?`Mostrando ${visibles.length} de ${lista.length} registros`:'0 resultados'}</small>`+(visibles.length?`<div class="mv-card mv-hist-card">${visibles.map(historialFila).join('')}</div>`:vacio('No hay facturas para estos filtros.'))+(lista.length>histLimite?`<button type="button" class="mv-ancho" data-hist-mas>Ver más facturas</button>`:'');
    iconos();
}
function cerrarHistorialMovil(){historial?.remove();historial=null;}
const VISTAS={
    resumen:['Resumen',()=>mesLabel(hoyISO().slice(0,7)),resumen],
    agenda:['Agenda',()=>'Cronología de entregas y cobros',agenda],
    vender:['Vender',()=>'Toca un producto para añadirlo',()=>`<button type="button" class="mv-hist-link" data-historial>${icono('history')} Historial de facturación ${icono('chevron-right')}</button>`+saleDe()+buscador()+`<div class="mv-grid" id="mv-lista">${listaVender()}</div>`],
    inventario:['Inventario',()=>'Existencias y precios',inventarioVista],
    gasto:['Registrar gasto',()=>'Anótalo al momento',formGasto]
};
function pintar(){
    const [titulo,sub,cuerpo]=VISTAS[tab],html=cuerpo();
    $('header h3').textContent=titulo;$('header small').textContent=sub();
    $('main').innerHTML=html;
    $('#mv-barra').innerHTML=tab==='vender'?barra():'';
    caja.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',String(b.dataset.tab===tab)));
    iconos();
}
function ir(t){if(t==='cobros'){agendaModo='cobros';t='agenda';}else if(t==='agenda')agendaModo='entregas';bajo=t==='bajo';if(bajo){t='inventario';quien='';invRuta=[];invAbierto=false;}tab=t;busca='';pintar();$('main').scrollTop=0;}

/* ── Cobrar: la misma venta del Terminal POS ── */
const ubicacion=()=>[...document.querySelectorAll('#vent-ter-pos select, #vent-ter-pos input')].filter(e=>e.id&&!['vent-envio','vent-punto-entrega','vent-save-location'].includes(e.id)&&e.type!=='hidden'&&!e.closest('[hidden],.hidden'));
function abrirHoja(){
    renderVentasSelect();Caja.pintar();window.Manos?.pintarOrigen();
    Object.assign(venta,{nuevo:null,cliente:'',despues:false,modalidad:'Pickup',fecha:hoyISO(),hora:'',envio:'',cuenta:$id('pos-cuenta')?.value||''});
    hoja=document.createElement('div');hoja.id='mv-hoja';caja.appendChild(hoja);pintarHoja();
}
/* Al escribir un importe solo cambia el rótulo: repintar la hoja se comería el toque en el botón. */
const rotulo=()=>'Registrar venta · '+rd(cents(total()+(venta.despues&&venta.modalidad!=='Pickup'?Number(venta.envio)||0:0)));
function cerrarHoja(){hoja?.remove();hoja=null;grupo='';pintar();}
function pintarHoja(){
    if(!hoja)return;
    if(!carritoPOS.length)return cerrarHoja();
    const envio=venta.despues&&venta.modalidad!=='Pickup';
    const campos=envio?ubicacion().map(e=>`<label>${esc(e.closest('label')?.firstChild?.textContent.trim()||e.getAttribute('aria-label')||e.placeholder||'Ubicación')}${e.tagName==='SELECT'?`<select class="mv-campo" data-ubic="${e.id}">${opciones(e.id)}</select>`:`<input class="mv-campo" data-ubic="${e.id}" value="${esc(e.value)}">`}</label>`).join(''):'';
    hoja.innerHTML=`<form id="mv-venta"><div class="mv-linea"><h3>Cobrar</h3><div class="mv-hist-quick"><button type="button" class="mv-hist-checkout" data-historial aria-label="Historial de facturación" title="Historial de facturación">${icono('history')} Historial</button><button type="button" class="mv-x" data-cerrar aria-label="Cerrar">${icono('x')}</button></div></div>
    ${saleDe()}
    ${carritoPOS.map((l,i)=>`<div class="mv-linea mv-item"><span><strong>${esc(l.nombre)}</strong><input type="number" inputmode="decimal" min="0.01" step="0.01" value="${l.precio}" data-precio="${i}" aria-label="Precio de ${esc(l.nombre)}"></span><span class="mv-cant"><button type="button" data-menos="${i}">−</button><b>${l.cantidad}</b><button type="button" data-mas="${i}">+</button></span></div>`).join('')}
    <label>Cliente<select class="mv-campo" data-v="cliente">${opciones('vent-cliente',venta.cliente)}</select></label>
    ${venta.nuevo?`<div class="mv-nuevo"><label>Nombre<input class="mv-campo" data-nc="nombre" value="${esc(venta.nuevo.nombre)}" maxlength="80" autocomplete="off"></label><label>Teléfono (WhatsApp)<input class="mv-campo" type="tel" inputmode="tel" data-nc="tel" value="${esc(venta.nuevo.tel)}" maxlength="20" autocomplete="off"></label><div class="mv-chips"><button type="button" data-nc-no>Cancelar</button><button type="button" data-nc-si aria-pressed="true">Guardar cliente</button></div></div>`:`<button type="button" class="mv-enlace" data-nc-abrir>${icono('user-plus')}Cliente nuevo</button>`}
    ${$id('pos-cuenta')?.options.length?`<label>El dinero entra en<select class="mv-campo" data-v="cuenta">${opciones('pos-cuenta',venta.cuenta)}</select></label>`:''}
    <div class="mv-chips"><button type="button" data-despues="" aria-pressed="${!venta.despues}">Se lo lleva ahora</button><button type="button" data-despues="1" aria-pressed="${venta.despues}">Entregar después</button></div>
    ${venta.despues?`<label>Modalidad<select class="mv-campo" data-v="modalidad">${opciones('vent-tipo-entrega',venta.modalidad)}</select></label><div class="mv-dos"><label>Fecha<input type="date" class="mv-campo" data-v="fecha" min="${hoyISO()}" value="${venta.fecha}" required></label><label>Hora<input type="time" class="mv-campo" data-v="hora" value="${venta.hora}" required></label></div>
    ${envio?campos+`<label>Cobro de envío (RD$)<input type="number" inputmode="decimal" min="0" step="0.01" class="mv-campo" data-v="envio" value="${esc(venta.envio)}"></label>`:''}`:''}
    <button type="submit" class="mv-ancho">${rotulo()}</button></form>`;
    iconos();
}
/* Lo que ubica el envío se escribe en los campos de la app y ella misma actualiza las listas. */
function prepararFormulario(){
    const marcar=(id,v)=>{const e=$id(id);if(e&&e.checked!==v){e.checked=v;e.dispatchEvent(new Event('change',{bubbles:true}));}};
    marcar('vent-has-agenda',venta.despues);
    if(venta.despues){$id('vent-tipo-entrega').value=venta.modalidad;Territorio.fromModalidad();}
}
/* El cliente se guarda con la misma ficha de la app (sus validaciones incluidas) y queda elegido. */
function guardarNuevo(){
    const nombre=venta.nuevo.nombre.trim();if(!nombre)return showToast('Escribe el nombre del cliente.','error');
    abrirModalCRM();$id('crm-nombre').value=nombre;$id('crm-telefono').value=venta.nuevo.tel.trim();
    const antes=state.clientes.length;guardarCliente({preventDefault(){}});
    if(state.clientes.length===antes){const m=$id('modal-generico');if(m)m.dataset.dirty='0';return cerrarModal();}
    venta.cliente=state.clientes.find(c=>c.nombre===nombre)?.id||'';venta.nuevo=null;
    renderVentasSelect();$id('vent-cliente').value=venta.cliente;posSelectClient();pintarHoja();
}
function registrar(){
    if(venta.nuevo?.nombre.trim())return showToast('Guarda el cliente nuevo o toca Cancelar.','error');
    $id('vent-fecha').value=hoyISO();
    if($id('vent-cliente').value!==venta.cliente){$id('vent-cliente').value=venta.cliente;posSelectClient();}
    prepararFormulario();
    if(venta.despues){$id('vent-agenda-fecha').value=venta.fecha;$id('vent-agenda-hora').value=venta.hora;$id('vent-costo-envio').value=venta.envio;}
    if($id('pos-cuenta')&&venta.cuenta)$id('pos-cuenta').value=venta.cuenta;
    renderCartPOS();
    const antes=state.ventas.length;
    handleVentaSubmit({preventDefault(){}});
    if(state.ventas.length>antes){hoja.remove();hoja=null;ir('vender');}
}
function registrarGasto(){
    const antes=state.egresos.length;
    setGastoType('OPERATIVO');renderSelectCategoriasGastos();Caja.pintar();
    $id('egre-fecha').value=hoyISO();$id('egre-monto').value=gasto.monto;$id('egre-categoria').value=gasto.cat;$id('egre-concepto').value=gasto.concepto.trim();
    $id('egre-proveedor').value='';if($id('egre-clasificacion'))$id('egre-clasificacion').value='';
    if($id('egre-cuenta')&&gasto.cuenta)$id('egre-cuenta').value=gasto.cuenta;
    handleEgresoSubmit({preventDefault(){}});
    if(state.egresos.length>antes){Object.assign(gasto,{monto:'',concepto:''});ir('resumen');}
}
function entregar(id){
    const v=state.ventas.find(v=>v.id===id);if(!v||!confirm('¿Entregada la orden de '+(v.cliente||'consumidor final')+' por '+rd(v.total)+'?'))return;
    const pago=caja.querySelector('[data-pago="'+CSS.escape(id)+'"]')?.value;
    abrirModalAgenda(id);$id('agenda-modal-estado').value='Entregada';
    if(pago&&$id('agenda-envio-pagado'))$id('agenda-envio-pagado').value=pago;
    guardarEstadoAgenda();
    pintar();
}
/* Al guardar el cambio de un pedido (reprogramado o cancelado) la agenda se actualiza sola. */
function seguirAgenda(){const base=guardarEstadoAgenda;guardarEstadoAgenda=function(...a){const r=base.apply(this,a);if(tab==='agenda'&&!hoja)pintar();return r;};}
function menu(){
    hoja=document.createElement('div');hoja.id='mv-hoja';caja.appendChild(hoja);
    hoja.innerHTML=`<div class="mv-menu"><div class="mv-linea"><h3>${esc(Negocios.activo().nombre)}</h3><button type="button" class="mv-x" data-cerrar aria-label="Cerrar">${icono('x')}</button></div>
    <button type="button" data-m="tema">${icono('moon')}Claro u oscuro</button><button type="button" data-m="pc">${icono('monitor')}Ver la versión completa</button>${window.NubeSesion?`<button type="button" data-m="salir">${icono('log-out')}Cerrar sesión</button>`:''}</div>`;
    iconos();
}
function montar(){
    caja=document.createElement('div');caja.id='movil';
    caja.innerHTML=`<header><div><h3></h3><small></small></div><button type="button" data-menu aria-label="Menú"><img src="img/logo-oken${document.documentElement.dataset.theme==='dark'?'':'-negro'}.svg" alt=""></button></header><main></main><div id="mv-barra"></div><nav>${PESTANAS.map(([k,i,t])=>`<button type="button" data-tab="${k}" aria-label="${t}">${icono(i)}</button>`).join('')}</nav>`;
    document.body.appendChild(caja);
    caja.addEventListener('click',e=>{
        const b=e.target.closest('button');if(!b||!caja.contains(b))return;const d=b.dataset;
        if('historial' in d)return abrirHistorialMovil();
        if('histCerrar' in d)return cerrarHistorialMovil();
        if('histLimpiar' in d){histBusca='';histMes='';histLimite=25;$('#mv-hist-busca').value='';$('#mv-hist-mes').value='';return pintarHistorialMovil();}
        if('histMas' in d){histLimite+=25;return pintarHistorialMovil();}
        if(d.histFactura)return FacturasEstacionales.open(d.histFactura);
        if('invFiltros' in d){invAbierto=!invAbierto;return pintar();}
        if('invLimpiar' in d){invRuta=[];return pintar();}
        if(d.tab)return ir(d.tab);
        if(d.agendaModo){agendaModo=d.agendaModo;return pintar();}
        if(d.ir)return ir(d.ir);
        if('menu' in d)return menu();
        if('cerrar' in d)return cerrarHoja();
        if(d.grupo)return abrirColores(d.grupo);
        if(d.wsp)return hojaWhatsApp(d.wsp);
        if(d.ver){const v=state.ventas.find(v=>v.id===d.ver);return v?.facturaDiseno?FacturasEstacionales.open(v.id):showToast('Esta venta no tiene factura digital.','error');}
        if(d.factura){const f=factura;cerrarHoja();return f&&FacturaWhatsApp.enviar(f.sale,f.d,f.archivo);}
        if(d.mensaje){const v=state.ventas.find(v=>v.id===d.mensaje);cerrarHoja();return v&&chat(v,mensaje(v));}
        if(d.quien!==undefined){quien=d.quien;return pintar();}
        if(d.origen!==undefined){const s=$id('pos-origen');Manos.pintarOrigen();s.value=d.origen;s.dispatchEvent(new Event('change',{bubbles:true}));if(hoja&&!grupo){pintarHoja();return;}return pintar();}
        if(d.sumar){
            const p=prodPorId(d.sumar);if(!p||libre(p.id)<1)return;
            if(!(Number(p.precio)>0))return showToast('Ese producto no tiene precio de venta.','error');
            const l=carritoPOS.find(l=>l.productoId===p.id);if(l)l.cantidad++;else carritoPOS.push({productoId:p.id,nombre:p.nombre,cantidad:1,precio:Number(p.precio)});
            renderCartPOS();if(grupo)pintarColores();$('#mv-lista').innerHTML=listaVender();$('#mv-barra').innerHTML=barra();return;
        }
        if('hoja' in d)return abrirHoja();
        if('cierreDia' in d){hoja=document.createElement('div');hoja.id='mv-hoja';caja.appendChild(hoja);hoja.innerHTML=`<div class="mv-linea"><h3>Cierre del día</h3><button type="button" class="mv-x" data-cerrar aria-label="Cerrar">${icono('x')}</button></div>${CierreDia.html()}`;return iconos();}
        if('ncAbrir' in d){venta.nuevo={nombre:'',tel:''};pintarHoja();return hoja.querySelector('[data-nc=nombre]').focus();}
        if('ncNo' in d){venta.nuevo=null;return pintarHoja();}
        if('ncSi' in d)return guardarNuevo();
        if(d.cambiar)return abrirModalAgenda(d.cambiar);
        if(d.mas){const l=carritoPOS[d.mas];if(libre(l.productoId)<1)return showToast('No queda más de ese producto.','error');l.cantidad++;renderCartPOS();return pintarHoja();}
        if(d.menos){const l=carritoPOS[d.menos];if(--l.cantidad<1)carritoPOS.splice(d.menos,1);renderCartPOS();return pintarHoja();}
        if(d.despues!==undefined){venta.despues=!!d.despues;prepararFormulario();return pintarHoja();}
        if(d.cat){gasto.cat=d.cat;return pintar();}
        if(d.entregar)return entregar(d.entregar);
        if(d.cobrar)return Resumen.cobrar(d.cobrar,()=>{if(tab==='agenda'||tab==='resumen')pintar();});
        if(d.m==='tema'){hoja.remove();hoja=null;document.getElementById('theme-toggle')?.click();caja.querySelector('header img').src='img/logo-oken'+(document.documentElement.dataset.theme==='dark'?'':'-negro')+'.svg';return;}
        if(d.m==='pc')return M.verPC();
        if(d.m==='salir')return window.NubeSesion.salir();
    });
    caja.addEventListener('input',e=>{
        const t=e.target;
        if(t.id==='mv-hist-busca'){histBusca=t.value;histLimite=25;return pintarHistorialMovil();}
        if(t.id==='mv-busca'){busca=t.value;if(tab==='vender'){$('#mv-lista').innerHTML=listaVender();iconos();}else actualizarInventario();return;}
        if(t.id==='mv-monto')gasto.monto=t.value;
        if(t.id==='mv-concepto')gasto.concepto=t.value;
        if(t.dataset.nc)venta.nuevo[t.dataset.nc]=t.value;
        if(t.dataset.v==='envio'){venta.envio=t.value;$('#mv-venta .mv-ancho').textContent=rotulo();}
        if(t.dataset.precio!==undefined){const v=cents(Number(t.value));if(v>0){carritoPOS[t.dataset.precio].precio=v;$('#mv-venta .mv-ancho').textContent=rotulo();}}
    });
    caja.addEventListener('change',e=>{
        const t=e.target;
        if(t.id==='mv-hist-mes'){histMes=t.value;histLimite=25;return pintarHistorialMovil();}
        if(t.dataset.invNivel!==undefined){const i=Number(t.dataset.invNivel);invRuta=invRuta.slice(0,i);if(t.value)invRuta.push(t.value);return pintar();}
        if(t.id==='mv-cuenta'){gasto.cuenta=t.value;try{localStorage.setItem('oken_mv_cuenta',t.value)}catch(e){}}
        if(t.dataset.precio!==undefined){const v=cents(Number(t.value));if(v>0)carritoPOS[t.dataset.precio].precio=v;else t.value=carritoPOS[t.dataset.precio].precio;renderCartPOS();$('#mv-venta .mv-ancho').textContent=rotulo();return;}
        if(t.dataset.ubic){const o=$id(t.dataset.ubic);o.value=t.value;o.dispatchEvent(new Event('change',{bubbles:true}));return pintarHoja();}
        if(t.dataset.v){
            venta[t.dataset.v]=t.value;
            if(t.dataset.v==='cliente'){$id('vent-cliente').value=t.value;posSelectClient();}
            if(t.dataset.v==='modalidad')prepararFormulario();
            if(['cliente','modalidad'].includes(t.dataset.v))pintarHoja();
        }
    });
    caja.addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='mv-venta')registrar();if(e.target.id==='mv-gasto')registrarGasto();});
    seguirAgenda();
    pintar();
}
window.addEventListener('load',()=>setTimeout(montar,80));
})();
