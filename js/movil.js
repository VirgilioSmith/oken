/* öken · Vista de teléfono: lo que se hace fuera del escritorio (resumen, vender, agenda, inventario y
   gastos). No calcula por su cuenta: rellena los mismos formularios de la app y lee sus mismas cifras,
   así el teléfono y la PC cuadran siempre. Solo para la tienda general. */
(()=>{
const M=window.OkenMovil;if(!M?.activa)return;
const PESTANAS=[['resumen','home','Resumen'],['agenda','calendar-clock','Agenda'],['vender','shopping-cart','Vender'],['inventario','warehouse','Inventario'],['gasto','wallet','Gasto']];
let caja=null,tab='resumen',busca='',hoja=null;
let agendaModo='entregas';
window.addEventListener('oken-ver-seguimiento',()=>{if(businessTemplate!=='liquor'&&document.documentElement.classList.contains('movil'))ir('contactos',true);});
const busquedas={vender:'',inventario:''},scrollVistas={vender:0,inventario:0};
const PAGINA_PRODUCTOS=36;let limiteVenta=PAGINA_PRODUCTOS,limiteInv=PAGINA_PRODUCTOS;
const expandidosInv=new Set();let ventaActiva=false,ventaScroll=0,selectorClientes=null,clienteBusca='',clienteLimite=25,clientesRecientes=new Map();
const gasto={monto:'',cat:'',cuenta:'',concepto:''},venta={};
let grupo='',quien='',bajo=false;
let invRuta=[],invAbierto=false,invDetalle=false,invEstado='',historial=null,histBusca='',histMes='',histLimite=25;
const $=s=>caja.querySelector(s);
const waIcono=()=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.1a9.9 9.9 0 0 0-8.6 14.8L2 22l5.2-1.4A9.9 9.9 0 1 0 12 2.1zm0 2a7.9 7.9 0 1 1-4.1 14.7l-.4-.2-2.8.7.7-2.7-.2-.4A7.9 7.9 0 0 1 12 4.1zm-3.6 3.6c-.3 0-.6.1-.9.4-.4.4-.8 1.1-.8 2.1 0 1.7 1.2 3.4 2.6 4.7 1.6 1.4 3.9 2.4 5.4 2 .9-.2 1.7-.9 1.9-1.5.2-.5.1-.8-.2-1l-2.1-1c-.3-.2-.6-.1-.8.2l-.7.9c-.2.2-.4.2-.7.1a7.3 7.3 0 0 1-3.1-2.8c-.2-.3-.2-.5 0-.7l.6-.7c.2-.2.2-.5.1-.7l-.9-2.2c-.1-.3-.3-.4-.7-.4z"/></svg>`;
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
const total=()=>posSubTotal();
const unidades=()=>sumBy(carritoPOS,l=>l.cantidad);

/* Las cifras siguen saliendo del resumen financiero existente. */
function datosAgenda(m=Resumen.model()){
    const entregas=(state.ventas||[]).filter(v=>v.is_agendada&&agendaEstado(v)==='Planificada'&&!v.anulada&&!v.fecha_anulacion).sort((a,b)=>String((a.fecha_entrega||'9999')+(a.hora_entrega||'99:99')).localeCompare(String((b.fecha_entrega||'9999')+(b.hora_entrega||'99:99'))));
    return {entregas,cobrables:m.unpaid,contactos:m.contacts||[]};
}
function tarjetasFinancieras(f){
    return [['Neto','neto',false],['Ingresos','ing',false],['Costos y gastos','egr',true]].map(([label,key,reverse],i)=>{const abre=key!=='neto'&&businessTemplate!=='liquor';return `<${abre?'button type="button" data-flujo="'+key+'"':'div'} class="mv-card mv-stat ${i===0?'mv-stat-net':abre?'mv-stat-flujo':''}"><small>${label}${abre?icono('chevron-right'):''}</small><div class="mv-cifra">${rd(f.cur?.[key]||0)}</div><div class="mv-var">${dashboardVariation(f.cur?.[key],f.prev?.[key],f.cmp?.flowLabel,reverse)}</div></${abre?'button':'div'}>`;}).join('')+tarjetasBalance();
}
/* Activos y pasivos del mes elegido, con la misma cuenta y comparación que la PC. */
const corteMovil=()=>[finMesBalance(Resumen.periodoActual()),hoyISO()].sort()[0];
function tarjetasBalance(){
    const T=balanceTotales(corteMovil()),cmp=dashboardComparison(Resumen.periodoActual(),hoyISO()),prev=cmp?.stockDate?balanceTotales(cmp.stockDate):null;
    return [['Activos','activos',false],['Pasivos','pasivos',true]].map(([label,key,reverse])=>{const mal=key==='activos'&&T.bad;
        return `<button type="button" class="mv-card mv-stat mv-stat-balance" data-balance="${key}"><small>${label}${icono('chevron-right')}</small><div class="mv-cifra">${mal?'—':rd(T[key])}</div><div class="mv-var">${dashboardVariation(mal?NaN:T[key],prev&&!prev.bad?prev[key]:NaN,cmp?.stockLabel,reverse)}</div></button>`;}).join('');
}
/* Ingresos o egresos del mes elegido: de dónde salen y cómo venían en los últimos 12 meses. */
function hojaFlujo(key){
    const ing=key==='ing',mes=Resumen.periodoActual(),todas=ing?Ingresos.filas():null;
    const total=m=>ing?Ingresos.suma(todas,m):datosEgresosPeriodo(m).total;
    const egresos=ing?null:datosEgresosPeriodo(mes);
    const partes=ing?[['Productos','productos'],['Envíos','envios'],['Otros ingresos','otros']].map(([t,k])=>[t,Ingresos.suma(todas,mes,k),Ingresos.grupos(k,mes)]):egresos.filas.map((f,i)=>[['Inventario','Marketing','Logística','Operativos'][i]||f.label,f.m,desgloseEgresos(egresos.lista.filter(f.matches))]);
    const linea=(t,v,extra='')=>`<div class="mv-bal-linea ${extra}"><span>${t}</span><b>${v}</b></div>`;
    const fin=[mes,hoyISO().slice(0,7)].sort()[0].split('-').map(Number);
    const meses=Array.from({length:12},(_,i)=>new Date(Date.UTC(fin[0],fin[1]-1-i,1)).toISOString().slice(0,7));
    cerrarHoja();hoja=document.createElement('div');hoja.id='mv-hoja';caja.appendChild(hoja);
    hoja.innerHTML=`<div class="mv-linea"><h3>${ing?'Ingresos':'Egresos'}</h3><button type="button" class="mv-x" data-cerrar aria-label="Cerrar">${icono('x')}</button></div>
    <div class="mv-card">${linea(mesLabel(mes),rd(total(mes)),'mv-bal-total')}${partes.map(([t,v,sub])=>linea(esc(t),rd(v),'mv-bal-grupo')+(v?sub.map(g=>linea(esc(g.nombre),rd(g.monto),'mv-bal-sub')).join(''):'')).join('')}</div>
    <small class="mv-rot">Últimos 12 meses</small><div class="mv-card">${meses.map(m=>linea(mesLabel(m),rd(total(m)))).join('')}</div>`;
    iconos();
}
function hojaBalance(tipo){
    const corte=corteMovil(),T=balanceTotales(corte),activos=tipo==='activos';
    const linea=(t,v,extra='')=>`<div class="mv-bal-linea ${extra}"><span>${t}</span><b>${v}</b></div>`;
    const filas=activos?[['Efectivo y cuentas',T.efectivo],['Por cobrar',T.porCobrar],['Inventario',T.bad?null:T.inv],['Bienes y propiedades',T.bienes],['Equipos tecnológicos',T.equipos],['Inversiones',T.inversiones]]
        :(state.balance.pasivos||[]).filter(d=>d.fecha<=corte).map(d=>[d.nombre||d.acreedor||d.tipo||'Obligación',saldoDeuda(d,corte)]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
    cerrarHoja();hoja=document.createElement('div');hoja.id='mv-hoja';caja.appendChild(hoja);
    hoja.innerHTML=`<div class="mv-linea"><h3>${activos?'Activos':'Pasivos'}</h3><button type="button" class="mv-x" data-cerrar aria-label="Cerrar">${icono('x')}</button></div>
    <div class="mv-card mv-bal"><small>Al ${esc(fecha(corte))}</small><strong>${activos&&T.bad?'—':rd(T[tipo])}</strong>${filas.map(([t,v])=>linea(esc(t),v==null?'—':rd(v),v===0?'cero':'')).join('')||vacio(activos?'Sin activos.':'No debes nada.')}</div>
    <div class="mv-card mv-bal">${linea('Activos',T.bad?'—':rd(T.activos))}${linea('Pasivos',rd(T.pasivos))}${linea('Patrimonio neto',T.bad?'—':rd(T.patrimonio),'total')}</div>`;
    iconos();
}
function resumen(){
    navigate('resumen');
    const m=Resumen.model(),{entregas,cobrables,contactos}=datosAgenda(m);
    const fila=(t,n,ir,ic)=>`<button type="button" class="mv-fila" data-ir="${ir}"${n?'':' data-cero'}><span>${icono(ic)}<strong>${t}</strong></span><b>${n}${icono('chevron-right')}</b></button>`;
    return `<div class="mv-stat-grid">${tarjetasFinancieras(m.financial)}</div><div class="mv-card mv-pendientes"><small>Pendientes</small>${fila('Entregas',entregas.length,'agenda','calendar-clock')}${fila('Por cobrar',cobrables.length,'cobros','banknote')}${fila('Por contactar',contactos.length,'contactos','phone-call')}${fila('Stock prioritario',m.stock.length,'bajo','warehouse')}</div>${businessTemplate!=='liquor'?`<button type="button" class="mv-hist-link" data-ir="territorio">${icono('map-pin')} Inteligencia territorial ${icono('chevron-right')}</button>`:''}<button type="button" class="mv-ancho mv-cierre" data-cierre-dia>${icono('clipboard-check')}Cierre del día</button>`;
}
/* Un mismo acceso a la factura, incluso para ventas anteriores. */
function abrirFacturaMovil(id){
    const v=(state.ventas||[]).find(x=>x.id===id)||(state.ventasAnuladas||[]).find(x=>x.id===id);
    if(!v)return showToast('La venta ya no está disponible.','error');
    if(v.facturaDiseno!==null)return FacturasEstacionales.open(id);
    // No inventar una factura digital cuando el registro no la tiene: consultar la venta real.
    abrirModal('Detalle de venta',`<div class="mv-venta-detalle"><strong>${esc(v.cliente||'Consumidor final')}</strong><small>${esc(window.numeroFactura?.(v.id)||v.id)} · ${esc(fecha(v.fecha))}</small>${(v.detalle||[]).map(d=>`<div><span>${esc(d.cantidad)} × ${esc(d.nombre)}</span><b>${rd(d.cantidad*d.precio)}</b></div>`).join('')}${Number(v.costoEnvio)>0?`<div><span>Envío</span><b>${rd(v.costoEnvio)}</b></div>`:''}<div class="mv-venta-detalle-total"><span>Total</span><b>${rd(v.total)}</b></div><small>Sin factura digital</small></div>`);
}
const telefonoLimpio=n=>String(n||'').replace(/[^\d+]/g,'');
const whatsappNumero=n=>{const d=String(n||'').replace(/\D/g,'');return d.length===10?'1'+d:d.length>=11&&d.length<=15?d:'';};
/* WhatsApp del cliente: la factura con su diseño o un mensaje sobre el pedido. */
function hojaWhatsApp(id){
    const v=state.ventas.find(v=>v.id===id);if(!v)return;
    if(hoja)return;
    hoja=document.createElement('div');hoja.id='mv-hoja';caja.appendChild(hoja);
    const f=v.facturaDiseno!==null?FacturasEstacionales.datos(id):null,numero=FacturaWhatsApp.telefono(v);
    hoja.innerHTML=`<div class="mv-menu"><div class="mv-linea"><h3>${esc(v.cliente||'Consumidor final')}</h3><button type="button" class="mv-x" data-cerrar aria-label="Cerrar">${icono('x')}</button></div>
    ${f?`<button type="button" data-factura="${esc(v.id)}" disabled>${icono('receipt')}<span>Preparando factura…</span></button>`:''}${numero?`<button type="button" data-mensaje="${esc(v.id)}">${waIcono()}Enviar mensaje</button>`:'<p class="mv-vacio">El cliente no tiene un teléfono válido registrado.</p>'}</div>`;
    iconos();factura=null;
    if(!f)return;
    const boton=hoja.querySelector('[data-factura]');
    Promise.resolve().then(()=>FacturaWhatsApp.imagen(f.sale,f.d,f.html)).catch(()=>null).then(archivo=>{
        if(!boton.isConnected)return;factura={...f,archivo};boton.disabled=false;boton.querySelector('span').textContent='Enviar factura';
    });
}
let factura=null;
function chat(v,texto){const tel=FacturaWhatsApp.telefono(v);if(!tel)return showToast('El cliente no tiene un teléfono válido.','error');window.open('https://wa.me/'+tel+'?text='+encodeURIComponent(texto),'_blank','noopener');}
function mensaje(v){
    const nombre=v.cliente&&v.cliente!=='Consumidor Final'?' '+v.cliente.split(' ')[0]:'';
    return `Hola${nombre}, le escribimos de ${Negocios.marca()||Negocios.activo().nombre} sobre su pedido (${Variantes.resumir(v.detalle)}). Total: ${rd(v.total)}.`;
}
function agenda(){
    const {entregas,cobrables,contactos}=datosAgenda(),hoy=hoyISO();
    const cliente=v=>(state.clientes||[]).find(c=>c.id===v.clienteId);
    const unidades=v=>sumBy((v.detalle||[]),l=>Number(l.cantidad)||0);
    const contar=v=>`${unidades(v)} ${unidades(v)===1?'artículo':'artículos'}`;
    const hora=valor=>{const [h,min]=String(valor||'').split(':').map(Number);return Number.isInteger(h)&&h>=0&&h<24&&Number.isInteger(min)&&min>=0&&min<60?`${h%12||12}:${String(min).padStart(2,'0')} ${h<12?'a. m.':'p. m.'}`:'Sin hora';};
    const fechaTitulo=d=>{
        if(!d)return 'Sin fecha';
        const f=new Date(d+'T12:00');if(!Number.isFinite(f.getTime()))return 'Sin fecha';const dif=Math.round((f-new Date(hoy+'T12:00'))/864e5);
        const rot=f.toLocaleDateString('es-DO',{weekday:'short',day:'numeric',month:'short'});
        return (dif===0?'Hoy · ':dif===1?'Mañana · ':dif<0?'Pendiente · ':'')+rot;
    };
    const factura=(v,sub)=>`<button type="button" class="mv-order-open" data-ver="${esc(v.id)}" aria-label="Ver detalle de ${esc(v.cliente||'Consumidor final')}"><span><strong>${esc(v.cliente||'Consumidor final')}</strong><small>${esc(contar(v))}${sub?' · '+esc(sub):''}</small></span><span class="mv-order-price"><b>${rd(v.total)}</b>${icono('chevron-right')}</span></button>`;
    const tarjeta=v=>{
        const tel=telefonoLimpio(cliente(v)?.telefono),lugar=Territorio.label(Territorio.saleLocation(v)),envio=Territorio.shipment(v)===true;
        return `<div class="mv-time-row"><div class="mv-time">${esc(hora(v.hora_entrega))}</div><article class="mv-order">${factura(v,envio?'Con envío':'Sin envío')}
        ${envio&&lugar?`<small class="mv-location">${icono('map-pin')}${esc(lugar)}</small>`:''}
        ${envio||agendaMensajeroNombre(v)!=='Sin asignar'?`<small class="mv-location mv-messenger">${icono('bike')}${esc(agendaMensajeroNombre(v))}</small>`:''}
        <div class="mv-quick-actions" role="group" aria-label="Acciones de entrega">
        ${tel?`<a href="tel:${tel}" aria-label="Llamar" title="Llamar">${icono('phone')}</a>`:''}
        <button type="button" class="mv-quick-wa" data-wsp="${esc(v.id)}" aria-label="WhatsApp" title="WhatsApp">${waIcono()}</button>
        <button type="button" data-cambiar="${esc(v.id)}" aria-label="Cambiar entrega" title="Cambiar entrega">${icono('calendar-clock')}</button>
        ${envio&&lugar?`<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lugar)}" target="_blank" rel="noopener" aria-label="Ver ruta" title="Ver ruta">${icono('map-pin')}</a>`:''}
        <button type="button" class="mv-quick-done" data-entregar="${esc(v.id)}" aria-label="Marcar entregada" title="Marcar entregada">${icono('check')}</button>
        </div>
        </article></div>`;
    };
    const grupos=new Map();
    for(const v of entregas){const d=String(v.fecha_entrega||'').slice(0,10);if(!grupos.has(d))grupos.set(d,[]);grupos.get(d).push(v);}
    const solicitudes=[...grupos].map(([d,vs])=>`<section class="mv-day"><div class="mv-day-title"><strong>${esc(fechaTitulo(d))}</strong><small>${vs.length} ${vs.length===1?'entrega':'entregas'}</small></div>${vs.map(tarjeta).join('')}</section>`).join('');
    const cobros=cobrables.map(v=>`<article class="mv-order mv-cobro">${factura(v,'Venta del '+fecha(v.fecha))}
    <div class="mv-cobro-line"><small>${v.mensajero||v.repartidor&&v.repartidor!=='Por Asignar'?'Mensajero: '+esc(v.mensajero||v.repartidor):'Pendiente de cobro'}</small><span>Por confirmar</span></div>
    <div class="mv-cobro-direct"><button type="button" class="mv-cobro-wa" data-wsp="${esc(v.id)}" aria-label="WhatsApp" title="WhatsApp">${waIcono()}</button><button type="button" class="mv-cobro-confirmar" data-cobrar="${esc(v.id)}">${icono('banknote')}Confirmar cobro</button></div></article>`).join('');
    const grupoSeg=c=>c.fecha<hoy?'Atrasados':c.fecha===hoy?'Hoy':'Próximos';
    const seguimiento=contactos.map((c,i)=>{
        const g=grupoSeg(c),titulo=businessTemplate!=='liquor'&&(!i||g!==grupoSeg(contactos[i-1]))?`<div class="mv-day-title ${g==='Atrasados'?'mv-tarde':''}"><strong>${g}</strong><small>${contactos.filter(x=>grupoSeg(x)===g).length}</small></div>`:'';
        const tel=telefonoLimpio(agendaContactoTelefono(c)),wa=whatsappNumero(tel);
        return titulo+`<article class="mv-order mv-contact"><button type="button" class="mv-order-open" data-contacto="${esc(c.id)}"><span><strong>${esc(agendaContactoNombre(c))}</strong><small class="${c.fecha<hoy?'mv-tarde':''}">${esc(fechaTitulo(c.fecha))}${c.hora?' · '+esc(hora(c.hora)):''}</small></span>${icono('chevron-right')}</button>${c.nota?`<p>${esc(c.nota)}</p>`:''}<div class="mv-contact-actions">${tel?`<a href="tel:${esc(tel)}" aria-label="Llamar">${icono('phone')}</a>`:''}${wa?`<a class="mv-quick-wa" href="https://wa.me/${wa}" target="_blank" rel="noopener" aria-label="WhatsApp">${waIcono()}</a>`:''}${businessTemplate!=='liquor'?botonBorrarContacto(c.id):''}<button type="button" data-contacto="${esc(c.id)}">${icono('check')} Seguimiento</button></div></article>`;
    }).join('');
    const segment=`<div class="mv-seg ${businessTemplate!=='liquor'?'mv-seg-agenda':''}"><button type="button" data-agenda-modo="entregas" aria-pressed="${agendaModo==='entregas'}">${businessTemplate!=='liquor'?icono('truck'):''}Entregas <b>${entregas.length}</b></button><button type="button" data-agenda-modo="cobros" aria-pressed="${agendaModo==='cobros'}">${businessTemplate!=='liquor'?icono('banknote'):''}Por cobrar <b>${cobrables.length}</b></button>${window.OkenMeta?.automatico()&&window.OkenAcq?`<button type="button" data-agenda-modo="nuevos" aria-pressed="${agendaModo==='nuevos'}">${businessTemplate!=='liquor'?icono('user-plus'):''}Nuevos <b>${OkenAcq.temporales().length}</b></button>`:''}${businessTemplate!=='liquor'?`<button type="button" data-agenda-modo="contactos" aria-pressed="${agendaModo==='contactos'}">${businessTemplate!=='liquor'?icono('phone-call'):''}Por contactar <b>${contactos.length}</b></button>`:''}</div>`;
    const cuerpo=agendaModo==='nuevos'?`${businessTemplate!=='liquor'?window.OkenAcq?.buscador()||'':''}<div class="acq-temporales">${window.OkenAcq?.temporalesHTML()||vacio('Sin contactos nuevos por WhatsApp.')}</div>${businessTemplate==='liquor'?`<button type="button" class="mv-hist-link" data-agenda-modo="contactos" style="margin-top:12px">${icono('phone-call')} Pendientes por contactar · ${contactos.length}</button>`:''}`:agendaModo==='cobros'?(cobrables.length?`<div class="mv-cobro-total"><small>Pendiente de recibir</small><strong>${rd(sumBy(cobrables,v=>v.total))}</strong></div>${cobros}`:vacio('No hay cobros pendientes.')):agendaModo==='contactos'?`<button type="button" class="mv-hist-link" data-nuevo-contacto>${icono('user-plus')} Nuevo seguimiento</button>${seguimiento||vacio('No hay contactos pendientes.')}`:(solicitudes||vacio('No hay entregas pendientes.'));
    return agendaModo==='contactos'&&businessTemplate==='liquor'?`<button type="button" class="mv-hist-link" data-agenda-modo="entregas">${icono('arrow-left')} Volver a entregas</button>`+cuerpo:segment+cuerpo;
}

function productos(incluirInactivos=false){
    const q=invNorm(busca.trim()).split(/\s+/).filter(Boolean);
    return (state.catalogo||[]).filter(p=>(incluirInactivos||p.activo!==false)&&q.every(t=>[p.nombre,p.id,p.referencia,p.sku,ruta(p)].some(v=>invNorm(v).includes(t)))).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
}
const enCarrito=id=>sumBy(carritoPOS.filter(l=>l.productoId===id),l=>l.cantidad);
const tarjetaProducto=p=>{const en=enCarrito(p.id),n=Math.max(0,libre(p.id));return `<button type="button" class="mv-prod ${en?'mv-selected':''}" data-sumar="${esc(p.id)}" ${n>0||en?'':'disabled'} aria-pressed="${!!en}"><strong>${esc(p.nombre)}</strong><span>${rd(p.precio)}</span><small>${n?n+' disponibles':en?'Sin más disponibles':'Agotado'}</small>${en?`<em aria-label="${en} en la orden">${en}</em>`:''}</button>`;};
const existencia=p=>quien?Variantes.cantidad(p,quien):stockDe(p.id);
const disponible=p=>quien?Math.max(0,existencia(p)):stockDisponible(p.id,hoyISO());
const precios=hijos=>{const v=hijos.map(h=>Number(h.p.precio)||0),a=Math.min(...v);return (a<Math.max(...v)?'Desde ':'')+rd(a);};
const tarjetaGrupo=g=>{const n=sumBy(g.hijos,h=>Math.max(0,libre(h.p.id))),en=sumBy(carritoPOS.filter(l=>g.hijos.some(h=>h.p.id===l.productoId)),l=>l.cantidad);return `<button type="button" class="mv-prod" data-grupo="${esc(g.base)}"><strong>${esc(g.base)}</strong><span>${precios(g.hijos)}</span><small>${g.hijos.length} colores · ${n} uds.</small>${en?`<em>${en}</em>`:''}</button>`;};
/* Lo que se puede vender va primero; lo agotado queda al final. */
/* Una tarjeta no cambia de lugar al añadir su última unidad al carrito. */
const hay=g=>(g.p?[g.p]:g.hijos.map(h=>h.p)).some(p=>libre(p.id)+enCarrito(p.id)>0)?0:1;
/* Como en la PC: se sugieren los 4 que más salieron en 28 días; el resto se busca o se despliega. */
let verTodos=false;
const sugeridos=()=>{
    const desde=sumarDias(hoyISO(),-27),vendidas=new Map();
    for(const v of state.ventas||[]){const f=String(v.fecha||'').slice(0,10);if(f<desde||f>hoyISO()||v.anulada||v.fecha_anulacion)continue;for(const i of v.detalle||[])vendidas.set(i.productoId,(vendidas.get(i.productoId)||0)+(Number(i.cantidad)||0));}
    return productos().filter(p=>libre(p.id)+enCarrito(p.id)>0).sort((a,b)=>(vendidas.get(b.id)||0)-(vendidas.get(a.id)||0)||a.nombre.localeCompare(b.nombre,'es')).slice(0,4);
};
const listaVender=()=>{
    const total=productos().length;
    if(!busca.trim()&&!verTodos&&total>4){
        const top=sugeridos();
        if(top.length)return '<small class="mv-sugeridos">Los que más salen</small>'+top.map(tarjetaProducto).join('')+`<button class="mv-more" type="button" data-venta-todos="1">Ver todos los productos ${icono('chevron-down')}</button>`;
    }
    const grupos=Variantes.agrupar(productos()).map(g=>({g,rank:hay(g)})).sort((a,b)=>a.rank-b.rank).map(x=>x.g),visibles=grupos.slice(0,limiteVenta);
    return (visibles.map(g=>g.p?tarjetaProducto(g.p):tarjetaGrupo(g)).join('')||sinProductos())+(grupos.length>limiteVenta?`<button class="mv-more" type="button" data-venta-mas>Ver más productos ${icono('chevron-down')}</button>`:'')+(verTodos&&!busca.trim()?`<button class="mv-more" type="button" data-venta-todos="">Ver solo los sugeridos ${icono('chevron-up')}</button>`:'');
};
function actualizarCatalogoVenta(){const lista=$('#mv-lista');if(lista)lista.innerHTML=listaVender();$('#mv-barra').innerHTML=barra();if(tab==='vender')$('header small').textContent=VISTAS.vender[1]();iconos();}
const claseStock=p=>disponible(p)<=0?'neg':disponible(p)<=stockMinimo(p)?'warn':'';
const quienTiene=ids=>{const t=quien?'':Variantes.reparto(ids);return t?`<small class="mv-mano">${esc(t)}</small>`:'';};
const filaStock=(p,nombre,extra='')=>`<div class="mv-linea mv-item ${extra}"${businessTemplate==='liquor'?'':` data-producto="${esc(p.id)}" role="button" tabindex="0" aria-label="Ver ${esc(p.nombre)}"`}><span><strong>${esc(nombre)}</strong><small>${rd(p.precio)}${p.activo===false?' · Inactivo':''}</small>${quienTiene([p.id])}</span><span class="mv-stock-qty"><b class="${claseStock(p)}">${existencia(p)} uds.</b>${disponible(p)!==existencia(p)?`<small>${disponible(p)} disponibles</small>`:''}${!quien&&disponible(p)<=stockMinimo(p)?`<small class="${claseStock(p)}">Mín. ${stockMinimo(p)}</small>`:''}</span></div>`;
/* «Stock bajo» desde el Resumen: solo lo que hay que reponer, con la misma cuenta que allí. */
const porReponer=()=>new Set(bajo?Resumen.model().stock.map(r=>r.id):[]);
function inventarioProductos(){
    const reponer=porReponer();
    return productos(true).filter(p=>Comercial.prefix(Comercial.full(p),invRuta)&&(!quien||existencia(p)>0)&&(!bajo||reponer.has(p.id))&&(!invEstado||(invEstado==='available'&&disponible(p)>0)||(invEstado==='low'&&disponible(p)<=stockMinimo(p))||(invEstado==='empty'&&disponible(p)<=0)||(invEstado==='restricted'&&existencia(p)>disponible(p))));
}
function invKpis(lista){
    const {unidades,inversion,potencial}=metricasInventario(lista,quien);
    const datos=[[quien==='tu'?'Unidades contigo':quien==='men'?'Unidades mensajero':'Stock físico total',unidades.toLocaleString('es-DO')],['Inversión real',rd(inversion)],['Costo promedio (CPP)',rd(unidades?inversion/unidades:0)],['Proyección de ventas',rd(potencial)]];
    /* La misma variación de la PC. No hay historial de lo que tenía cada persona: con ese filtro no se compara. */
    if(!quien)variacionesInventario(lista,unidades,inversion,potencial);
    return datos.map(([t,v],i)=>{const variacion=quien?'':$id('inv-var-'+['prods','costo','cpp','potencial'][i])?.innerHTML||'';return `<div class="mv-inv-kpi"><small>${t}</small><strong>${v}</strong>${variacion?`<div class="mv-var">${variacion}</div>`:''}</div>`;}).join('')+(quien?'':notaApartado())+`<button type="button" class="mv-inv-mas" data-inv-detalle aria-expanded="${invDetalle}"><span>${unidades.toLocaleString('es-DO')} ${unidades===1?'unidad':'unidades'}${quien==='tu'?' contigo':quien==='men'?' con mensajero':' en stock'}</span><span>${invDetalle?'Ocultar':'Ver detalle'} ${icono(invDetalle?'chevron-up':'chevron-down')}</span></button>`;
}
/* Lo agendado sin entregar ya no está disponible, pero sigue siendo tuyo: por eso Activos lo suma. */
function notaApartado(){
    if(businessTemplate==='liquor')return '';
    const lineas=(state.ventas||[]).filter(v=>ventaPendiente(v)&&agendaEstado(v)!=='Cancelada').flatMap(v=>v.detalle||[]),u=sumBy(lineas,d=>d.cantidad);
    return u?`<p class="mv-inv-nota"><b>${u} uds. en órdenes agendadas</b> · ${rd(sumBy(lineas,d=>d.costo_fifo))} al costo. Activos las cuenta hasta entregarlas.</p>`:'';
}
function filtrosInventario(){
    const catalogo=state.catalogo||[];
    while(invRuta.length&&!catalogo.some(p=>Comercial.prefix(Comercial.full(p),invRuta)))invRuta.pop();
    const campos=Comercial.labels.map((nombre,i)=>{
        if(i>invRuta.length)return '';
        const padre=invRuta.slice(0,i),opciones=[...new Set(catalogo.filter(p=>Comercial.prefix(Comercial.full(p),padre)).map(p=>Comercial.full(p)[i]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
        if(!opciones.length)return '';
        return `<label>${esc(nombre)}<select class="mv-campo" data-inv-nivel="${i}"><option value="">Todas</option>${opciones.map(o=>`<option value="${esc(o)}" ${invRuta[i]===o?'selected':''}>${esc(o)}</option>`).join('')}</select></label>`;
    }).join('');
    return `<div class="mv-inv-filters" ${invAbierto?'':'hidden'}>${Variantes.hayMensajeros()?`<div class="mv-inv-quien"><small>Quién la tiene</small><div class="mv-chips">${Variantes.botones(quien)}</div></div>`:''}<label>Estado de inventario<select class="mv-campo" data-inv-estado>${[['','Todos'],['available','Disponible'],['low','Stock bajo'],['empty','Agotado'],['restricted','Con stock no disponible']].map(([v,t])=>`<option value="${v}" ${v===invEstado?'selected':''}>${t}</option>`).join('')}</select></label>${campos}<button type="button" class="mv-inv-clear" data-inv-limpiar>${icono('x')} Limpiar filtros</button></div>`;
}
/* Negocio sin catálogo: en vez de un aviso sin salida, el botón para agregar el primero. */
function sinProductos(){
    if(businessTemplate==='liquor'||state.catalogo.length)return vacio('No hay productos.');
    return `<div class="mv-primero">${vacio('Aún no tienes productos.')}<button type="button" class="mv-ancho" data-mercancia>Agregar mi primer producto</button></div>`;
}
function inventarioVista(){
    if(!Variantes.hayMensajeros())quien='';
    const filtros=filtrosInventario(),lista=inventarioProductos(),puestos=invRuta.length+Number(!!invEstado)+Number(!!quien);
    const agregar=businessTemplate==='liquor'?'':`<button type="button" class="mv-inv-accion" data-mercancia>${icono('plus')} Agregar mercancía</button>`;
    const entregar=businessTemplate==='liquor'||!state.catalogo.length?'':`<button type="button" class="mv-inv-accion" data-mensajeros>${icono('bike')} Al mensajero</button>`;
    return `<div class="mv-inv-kpis${invDetalle?' abierto':''}" id="mv-inv-kpis">${invKpis(lista)}</div>`+
    (bajo?`<button type="button" class="mv-quitar" data-ir="inventario">Solo stock prioritario ${icono('x')}</button>`:'')+
    (agregar||entregar?`<div class="mv-inv-acciones">${agregar}${entregar}</div>`:'')+
    `<div class="mv-inv-toolbar">${buscador()}<button type="button" class="mv-filter-toggle" data-inv-filtros aria-expanded="${invAbierto}">${icono('sliders-horizontal')} Filtros${puestos?' · '+puestos:''}</button></div>`+
    filtros+(invRuta.length?`<small class="mv-inv-path">${esc(invRuta.join(' › '))}</small>`:'')+
    `<small id="mv-inv-count" class="mv-inv-count">${lista.length} ${lista.length===1?'producto':'productos'}</small><div class="mv-card" id="mv-lista">${listaInventario(lista)}</div>`;
}
function actualizarInventario(){
    const lista=inventarioProductos();
    $('#mv-lista').innerHTML=listaInventario(lista);
    $('#mv-inv-kpis').innerHTML=invKpis(lista);
    $('#mv-inv-count').textContent=`${lista.length} ${lista.length===1?'producto':'productos'}`;
    iconos();
}
function listaInventario(lista=inventarioProductos()){
    const grupos=Variantes.agrupar(lista);
    return (grupos.slice(0,limiteInv).map(g=>{
        if(g.p)return filaStock(g.p,g.p.nombre);
        const n=sumBy(g.hijos,h=>existencia(h.p)),disp=sumBy(g.hijos,h=>disponible(h.p)),ids=g.hijos.map(h=>h.p.id);
        return `<details class="mv-stock-group" data-stock-grupo="${esc(g.base)}" ${expandidosInv.has(g.base)?'open':''}><summary class="mv-linea mv-item"><span><strong>${esc(g.base)}</strong><small>${g.hijos.length} variantes</small>${quienTiene(ids)}</span><span class="mv-stock-qty"><b class="mv-stock-count ${disp<=0?'neg':''}">${n} uds. ${icono('chevron-down')}</b>${disp!==n?`<small>${disp} disponibles</small>`:''}</span></summary><div class="mv-stock-children">${g.hijos.map(h=>filaStock(h.p,h.color,'mv-color')).join('')}</div></details>`;
    }).join('')||(state.catalogo.length?vacio('No hay productos.'):sinProductos()))+(grupos.length>limiteInv?`<button class="mv-more" type="button" data-inv-mas>Ver más productos ${icono('chevron-down')}</button>`:'');
}
/* Los colores de un producto: se tocan y se van sumando sin salir de la hoja. */
function abrirColores(base){grupo=base;hoja=document.createElement('div');hoja.id='mv-hoja';caja.appendChild(hoja);pintarColores();}
function pintarColores(){
    const g=Variantes.agrupar(productos()).find(x=>x.base===grupo)||Variantes.agrupar((state.catalogo||[]).filter(p=>p.activo!==false)).find(x=>x.base===grupo);
    if(!g)return cerrarHoja();
    hoja.innerHTML=`<div class="mv-linea"><h3>${esc(g.base)}</h3><button type="button" class="mv-x" data-cerrar aria-label="Cerrar">${icono('x')}</button></div>
    <div class="mv-grid">${g.hijos.map(h=>{const en=sumBy(carritoPOS.filter(l=>l.productoId===h.p.id),l=>l.cantidad);return `<button type="button" class="mv-prod ${en?'mv-selected':''}" aria-pressed="${!!en}" data-sumar="${esc(h.p.id)}" ${libre(h.p.id)>0||en?'':'disabled'}><strong>${esc(h.color)}</strong><span>${rd(h.p.precio)}</span><small>${Math.max(0,libre(h.p.id))} uds.</small>${en?`<em>${en}</em>`:''}</button>`;}).join('')}</div>
    <div class="mv-color-actions"><button type="button" class="mv-sec" data-cerrar>Listo</button>${carritoPOS.length?`<button type="button" class="mv-ancho" data-color-cobrar>Cobrar · ${rd(total())}</button>`:''}</div>`;
    iconos();
}
const barra=()=>carritoPOS.length?`<div class="mv-cobrar"><span>${unidades()} ${unidades()===1?'artículo':'artículos'}<strong>${rd(total())}</strong></span><button type="button" data-hoja>Cobrar</button></div>`:'';
const buscador=()=>`<input type="search" class="mv-campo" id="mv-busca" placeholder="Buscar producto" aria-label="Buscar por producto, código o categoría" value="${esc(busca)}" autocomplete="off">`;
/* Preferencia de este teléfono: la última cuenta de la que salió un gasto. */
const recordada=()=>{try{return localStorage.getItem('oken_mv_cuenta')||''}catch(e){return ''}};
const retiro={monto:'',cuenta:'',fecha:'',obs:''};
let egresoModo='egreso';
function formGasto(){
    const modos=`<div class="mv-seg"><button type="button" data-egreso-modo="egreso" aria-pressed="${egresoModo==='egreso'}">Egreso</button><button type="button" data-egreso-modo="retiro" aria-pressed="${egresoModo==='retiro'}">Retirar efectivo</button></div>`;
    if(egresoModo==='retiro')return modos+Retiros.movil(retiro);
    Caja.pintar();
    if(!CATS_GASTO.includes(gasto.cat))gasto.cat=CATS_GASTO.find(c=>/log/i.test(c))||CATS_GASTO[0];
    const cuentas=$id('egre-cuenta')?.options.length>1;
    if(cuentas){const hayCuentas=[...$id('egre-cuenta').options].map(o=>o.value).filter(Boolean),ultima=recordada();
        if(!hayCuentas.includes(gasto.cuenta))gasto.cuenta=hayCuentas.includes(ultima)?ultima:hayCuentas.length===1?hayCuentas[0]:'';}
    return modos+`<form id="mv-gasto"><label>Monto (RD$)<input class="mv-campo mv-monto" id="mv-monto" type="number" inputmode="decimal" min="0.01" step="0.01" value="${esc(gasto.monto)}" placeholder="0.00" required></label>
    <small class="mv-rot">Tipo</small><div class="mv-chips">${CATS_GASTO.map(c=>`<button type="button" data-cat="${esc(c)}" aria-pressed="${c===gasto.cat}">${esc(c.replace(/^Gastos (de )?/,'').replace(/^./,x=>x.toUpperCase()))}</button>`).join('')}</div>
    ${cuentas?`<label>Sale de<select class="mv-campo" id="mv-cuenta" required>${opciones('egre-cuenta',gasto.cuenta)}</select></label>`:''}
    ${gasto.cat===CATS_GASTO[0]?`<label>Concepto<select class="mv-campo" id="mv-concepto" required><option value="">Elige el concepto</option>${GastoForm.CONCEPTOS.map(c=>`<option ${c===gasto.concepto?'selected':''}>${esc(c)}</option>`).join('')}</select></label>`:''}
    <button type="submit" class="mv-ancho">Guardar gasto</button></form><div class="mv-gasto-links"><button type="button" class="mv-hist-link" data-gasto-distribucion>${icono('pie-chart')} Distribución del mes ${icono('chevron-right')}</button><button type="button" class="mv-hist-link" data-gasto-marketing>${icono('megaphone')} Marketing y ROI ${icono('chevron-right')}</button></div>`;
}
/* Distribución mensual: mismos egresos pagados y categorías de la vista PC. */
let gastoMes='',gastoDetalle='',gastoDetalleLimite=12;
function modeloDistribucionMovil(mes){
    const datos=datosEgresosPeriodo(mes),total=Number(datos.total)||0;
    const filas=datos.filas.map(f=>({...f,m:Number(f.m)||0,registros:datos.lista.filter(f.matches).sort((a,b)=>String(b.fecha||'').localeCompare(String(a.fecha||''))||String(b.creadoEn||'').localeCompare(String(a.creadoEn||'')))}))
      .sort((a,b)=>b.m-a.m);
    return {total,filas,n:datos.lista.length};
}
function desplazarMesGasto(mes,direccion){
    const [y,m]=mes.split('-').map(Number),d=new Date(y,m-1+direccion,1);
    const nuevo=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
    return nuevo>hoyISO().slice(0,7)?hoyISO().slice(0,7):nuevo;
}
/* Comparación híbrida de la app, igual que en Egresos de la PC. */
function variacionEgresos(mes){
    const cmp=dashboardComparison(mes,hoyISO());if(!cmp)return '';
    const suma=(a,z)=>sumBy(egresosPagados().filter(e=>{const d=String(e.fecha||'').slice(0,10);return d>=a&&d<=z&&TIPOS_EGRESOS_VISUALES.some(t=>t.matches(e));}),e=>e.monto);
    return dashboardVariation(suma(cmp.start,cmp.currentEnd),suma(cmp.priorStart,cmp.priorEnd),cmp.flowLabel,true,'vs mes anterior');
}
/* Un concepto que cita una venta muestra su número corto, como la factura. */
const conceptoCorto=t=>String(t).replace(/VNT-[\w-]+/g,id=>window.numeroFactura?numeroFactura(id):id);
function abrirDistribucionGasto(){
    if(hoja)return;
    gastoMes=hoyISO().slice(0,7);gastoDetalle='';gastoDetalleLimite=12;
    hoja=document.createElement('section');hoja.id='mv-hoja';hoja.setAttribute('role','dialog');hoja.setAttribute('aria-modal','true');hoja.setAttribute('aria-labelledby','mv-egresos-titulo');
    caja.appendChild(hoja);pintarDistribucionGasto();
}
function pintarDistribucionGasto(){
    if(!hoja)return;
    const {total,filas,n}=modeloDistribucionMovil(gastoMes),scroll=hoja.scrollTop;
    const fmtPct=new Intl.NumberFormat('es-DO',{minimumFractionDigits:1,maximumFractionDigits:1});
    const distribucion=filas.map(f=>{
        const pct=total>0?100*f.m/total:0,ancho=Math.max(0,Math.min(100,pct)),nombre=f.label.replace(/^Gastos (de )?/i,'').replace(/^./,x=>x.toUpperCase()),abierta=gastoDetalle===f.key;
        const detalle=abierta?'<div class="mv-eg-detalle">'+f.registros.slice(0,gastoDetalleLimite).map(e=>{
            const concepto=String(e.concepto||e.proveedorNombre||f.label).trim(),fecha=String(e.fecha||'').slice(0,10).split('-').reverse().join('/');
            return `<div class="mv-eg-registro"><span><strong>${esc(conceptoCorto(concepto))}</strong><small>${esc(fecha)}${e.proveedorNombre&&e.proveedorNombre!==concepto?' · '+esc(e.proveedorNombre):''}</small></span><b>${rd(e.monto)}</b></div>`;
        }).join('')+(f.registros.length>gastoDetalleLimite?`<button type="button" class="mv-more" data-gasto-detalle-mas>Ver más egresos ${icono('chevron-down')}</button>`:'')+'</div>':'';
        return `<div class="mv-eg-categoria">
        <button type="button" class="mv-eg-categoria-boton" data-gasto-categoria="${esc(f.key)}" aria-expanded="${abierta}" ${f.registros.length?'':'disabled'}>
            <span class="mv-eg-categoria-top"><strong>${esc(nombre)}</strong><b>${rd(f.m)}</b></span>
            <span class="mv-eg-categoria-inferior"><span class="mv-eg-track" aria-hidden="true"><span style="width:${ancho}%;background:${f.color}"></span></span><span class="mv-eg-pct">${fmtPct.format(pct)}%</span>${f.registros.length?icono(abierta?'chevron-up':'chevron-down'):''}</span>
        </button>${detalle}</div>`;
    }).join('');
    hoja.innerHTML=`<div class="mv-hist-head mv-eg-head"><div class="mv-linea"><h3 id="mv-egresos-titulo">Egresos del mes</h3><button type="button" class="mv-x" data-cerrar aria-label="Volver a registrar gasto">${icono('x')}</button></div></div>
      <div class="mv-eg-mes"><button type="button" data-gasto-mes="-1" aria-label="Mes anterior">${icono('chevron-left')}</button><strong aria-live="polite">${esc(mesLabel(gastoMes))}</strong><button type="button" data-gasto-mes="1" aria-label="Mes siguiente" ${gastoMes>=hoyISO().slice(0,7)?'disabled':''}>${icono('chevron-right')}</button></div>
      <div class="mv-card mv-eg-total"><small>Egresos del mes</small><strong>${rd(total)}</strong><div class="mv-var">${variacionEgresos(gastoMes)}</div><small>${n} ${n===1?'registro':'registros'}</small></div>
      ${n?`<div class="mv-card mv-eg-distribucion">${distribucion}</div>`:`<div class="mv-card mv-eg-vacio">${icono('pie-chart')}<strong>Sin egresos registrados</strong><small>No hay egresos en este mes.</small></div>`}`;
    hoja.scrollTop=scroll;iconos();
}
function abrirHistorialMovil(){
    if(businessTemplate!=='liquor'){histMes=hoyISO().slice(0,7);histLimite=25;}
    if(historial)return;
    histLimite=25;
    historial=document.createElement('section');historial.id='mv-historial';historial.setAttribute('role','dialog');historial.setAttribute('aria-modal','true');historial.setAttribute('aria-labelledby','mv-hist-titulo');caja.appendChild(historial);
    historial.innerHTML=`<div class="mv-hist-head"><div class="mv-linea"><h3 id="mv-hist-titulo">Historial de facturación</h3><button type="button" class="mv-x" data-hist-cerrar aria-label="Cerrar historial">${icono('x')}</button></div>
    <input type="search" class="mv-campo" id="mv-hist-busca" placeholder="Ticket, cliente o producto" aria-label="Buscar factura" value="${esc(histBusca)}" autocomplete="off">
    <div class="mv-hist-filters"><select class="mv-campo" id="mv-hist-mes" aria-label="Mes"><option value="">Todos los meses</option>${mesesHistorial().map(m=>`<option value="${m}" ${m===histMes?'selected':''}>${esc(mesLabel(m))}</option>`).join('')}</select><button type="button" data-hist-limpiar ${histBusca||histMes?'':'hidden'}>${icono('x')} Limpiar</button></div></div><div id="mv-hist-lista"></div>`;
    pintarHistorialMovil();
}
const mesesHistorial=()=>[...new Set([hoyISO().slice(0,7),...(state.ventas||[]),...(state.ventasAnuladas||[])].map(v=>String(v.fecha||'').slice(0,7)))].filter(m=>/^\d{4}-\d{2}$/.test(m)).sort().reverse();
function datosHistorial(){
    const q=invNorm(histBusca.trim()).split(/\s+/).filter(Boolean),clientes=new Map((state.clientes||[]).map(c=>[c.id,c]));
    return [...(state.ventas||[]),...(state.ventasAnuladas||[]).map(v=>({...v,anulada:true}))].filter(v=>{
        const numero=window.numeroFactura?.(v.id)||v.id,c=clientes.get(v.clienteId);
        return (!histMes||String(v.fecha).startsWith(histMes))&&q.every(token=>[numero,v.id,v.cliente,c?.telefono,v.mensajero,...(v.detalle||[]).map(d=>d.nombre)].some(s=>invNorm(s).includes(token)));
    }).sort((a,b)=>String(b.fecha||'').localeCompare(String(a.fecha||''))||String(b.creadoEn||'').localeCompare(String(a.creadoEn||''))||String(b.id).localeCompare(String(a.id)));
}
function historialFila(v){
    const n=sumBy(v.detalle||[],d=>Number(d.cantidad)||0),num=window.numeroFactura?.(v.id)||v.id,fecha=String(v.fecha||'').slice(0,10).split('-').reverse().join('/');
    const estado=v.anulada?'Anulada':v.is_agendada?agendaEstado(v):'Venta directa',clase=v.anulada?'neg':estado==='Planificada'?'warn':'';
    const interior=`<span class="mv-hist-info"><strong>${esc(v.cliente||'Consumidor final')}</strong><small>${esc(num)} · ${esc(fecha)}</small><small>${n} ${n===1?'artículo':'artículos'} · <span class="${clase}">${esc(estado)}</span>${v.facturaDiseno===null?' · Sin factura digital':''}</small>${!v.anulada&&!ventaPendiente(v)&&window.EnvioInterno?.montoRegistrado(v)>0?`<small>Pago al mensajero: ${rd(EnvioInterno.montoRegistrado(v))}</small>`:''}</span><span class="mv-hist-price"><b>${rd(v.total)}</b>${icono('chevron-right')}</span>`;
    return `<button type="button" class="mv-hist-row" data-hist-factura="${esc(v.id)}" aria-label="Ver detalle de ${esc(num)}">${interior}</button>`;
}
function pintarHistorialMovil(){
    if(!historial)return;
    const lista=datosHistorial(),visibles=lista.slice(0,histLimite);
    historial.querySelector('[data-hist-limpiar]').hidden=!histBusca&&!histMes;
    historial.querySelector('#mv-hist-lista').innerHTML=`<small class="mv-hist-count">${lista.length?`Mostrando ${visibles.length} de ${lista.length} registros`:'0 resultados'}</small>`+(visibles.length?`<div class="mv-card mv-hist-card">${visibles.map(historialFila).join('')}</div>`:vacio('No hay facturas para estos filtros.'))+(lista.length>histLimite?`<button type="button" class="mv-ancho" data-hist-mas>Ver más facturas</button>`:'');
    iconos();
}
function cerrarHistorialMovil(){historial?.remove();historial=null;}
const VISTAS={
    resumen:['Resumen',()=>mesLabel(Resumen.periodoActual()),resumen],
    territorio:['Inteligencia territorial',()=>mesLabel(Resumen.periodoActual()),()=>`<button type="button" class="ter-mv-volver" data-ir="resumen">${icono('arrow-left')} Resumen</button><div id="mv-territorio"></div>`],
    agenda:['Agenda',()=>businessTemplate==='liquor'?'Entregas, cobros y seguimientos':'',agenda],
    vender:['Vender',()=>carritoPOS.length?unidades()+' en la orden':businessTemplate==='liquor'?'Selecciona los productos':'',()=>`<button type="button" class="mv-hist-link" data-historial>${icono('history')} Historial de facturación ${icono('chevron-right')}</button>`+saleDe()+buscador()+`<div class="mv-grid" id="mv-lista">${listaVender()}</div>`],
    inventario:['Inventario',()=>businessTemplate==='liquor'?'Consulta de existencias':'',inventarioVista],
    gasto:[()=>egresoModo==='retiro'?'Retirar efectivo':'Registrar gasto',()=>new Date(hoyISO()+'T12:00').toLocaleDateString('es-DO',{day:'numeric',month:'short'}),formGasto]
};
function pintarPeriodoResumen(){
    const host=$('header small');if(!host)return;
    const options=Resumen.periodOptions(Resumen.periodoActual()),actual=$('#mv-resumen-periodo');
    if(!actual){host.innerHTML='<select id="mv-resumen-periodo" aria-label="Mes de los resultados financieros" style="font:inherit;color:inherit;border:0;background:transparent;max-width:100%;padding:0;cursor:pointer">'+options+'</select>';}
    else if(actual.innerHTML!==options){actual.innerHTML=options;actual.value=Resumen.periodoActual();}
    ajustarMes($('#mv-resumen-periodo'));
}
/* El selector mide por la opción más larga: se ajusta al mes elegido para que la flecha quede a su lado. */
function ajustarMes(s){
    const texto=s?.selectedOptions[0]?.textContent;if(!texto)return;
    const c=document.createElement('canvas').getContext('2d'),e=getComputedStyle(s);c.font=`${e.fontWeight} ${e.fontSize} ${e.fontFamily}`;
    s.style.setProperty('width',Math.ceil(c.measureText(texto).width)+30+'px','important');
}
let finFrame=0;
function refrescarFinanzasMovil(){
    if(!caja||finFrame)return;
    finFrame=requestAnimationFrame(()=>{
        finFrame=0;
        if(tab==='resumen'){
            const grid=$('.mv-stat-grid');
            if(grid){grid.innerHTML=tarjetasFinancieras(Resumen.financial());pintarPeriodoResumen();}
        }
        if(tab==='territorio'){pintarPeriodoResumen();Territorio.renderMovil($('#mv-territorio'),Resumen.periodoActual());}
        if(hoja?.querySelector('#mv-egresos-titulo')){const s=hoja.scrollTop;pintarDistribucionGasto();hoja.scrollTop=s;}
    });
}
function pintar(){
    const scroll=$('main')?.scrollTop||0;
    const [titulo,sub,cuerpo]=VISTAS[tab],html=cuerpo();
    $('header h3').textContent=typeof titulo==='function'?titulo():titulo;$('header small').textContent=sub();
    if(tab==='resumen'||tab==='territorio')pintarPeriodoResumen();
    /* La cabecera va dentro de lo que se desplaza: el contenido pasa por detrás de la isla, sin franja fija. */
    const cab=caja.querySelector('.mv-cab');$('main').innerHTML=html;if(caja.classList.contains('mv-rueda'))$('main').prepend(cab);if(tab==='territorio')Territorio.renderMovil($('#mv-territorio'),Resumen.periodoActual());if(scroll)$('main').scrollTop=scroll;
    $('#mv-barra').innerHTML=tab==='vender'?barra():'';
    caja.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',String(b.dataset.tab===tab||(tab==='territorio'&&b.dataset.tab==='resumen'))));
    iconos();
}
function ir(t,desdeNav=false){
    const anterior=tab;
    if(Object.prototype.hasOwnProperty.call(busquedas,tab)){busquedas[tab]=busca;scrollVistas[tab]=$('main').scrollTop;}
    if(t==='cobros'||t==='contactos'||t==='agenda'){agendaModo=t==='agenda'?'entregas':t;t='agenda';}
    if(t==='bajo'){bajo=true;t='inventario';quien='';invRuta=[];invEstado='';invAbierto=false;limiteInv=PAGINA_PRODUCTOS;busquedas.inventario='';scrollVistas.inventario=0;}
    else if(t==='inventario'&&!desdeNav)bajo=false;
    if(!Object.prototype.hasOwnProperty.call(VISTAS,t))return;
    tab=t;busca=busquedas[t]||'';pintar();
    $('main').scrollTop=desdeNav&&anterior!==t?(scrollVistas[t]||0):0;
}
/* ── Cobrar: la misma venta del Terminal POS ── */
const envioVenta=()=>['Envio','Contraentrega'].includes(venta.modalidad);
const ubicacion=()=>['vent-provincia','vent-ciudad-select','vent-ciudad','vent-sector'].map($id).filter(e=>e&&!e.hidden&&!e.closest('label')?.hidden);
const rotulosUbic={'vent-provincia':'Provincia','vent-ciudad-select':'Municipio','vent-ciudad':'Municipio','vent-sector':'Sector'};
const modalidadOpciones=()=>[['Pickup','Punto de entrega'],['Envio','Envío pagado'],['Contraentrega','Contraentrega']].map(([v,t])=>`<option value="${v}" ${venta.modalidad===v?'selected':''}>${t}</option>`).join('');
/* El pedido aún no registrado permanece solo en memoria: volver a productos no borra sus datos. */
function reiniciarVenta(){ventaActiva=false;ventaScroll=0;for(const k of Object.keys(venta))delete venta[k];}
function capturarBorrador(){
    if(!hoja?.querySelector('#mv-venta'))return;
    for(const t of hoja.querySelectorAll('[data-v]'))venta[t.dataset.v]=t.value;
    const marketing=hoja.querySelector('[data-marketing]');if(marketing)venta.marketing=marketing.checked;
    if(venta.nuevo)for(const t of hoja.querySelectorAll('[data-nc]'))venta.nuevo[t.dataset.nc]=t.value;
    const campos=[...hoja.querySelectorAll('[data-ubic]')];
    if(campos.length){
        for(const t of campos){const o=$id(t.dataset.ubic);if(o&&!t.disabled)o.value=t.value;}
        venta.ubicacion=Territorio.read('vent');
        const chk=hoja.querySelector('[data-guardar-ubic]');venta.guardarUbicacion=chk?chk.checked:null;
    }
}
function abrirHoja(){
    if(hoja||!carritoPOS.length)return;
    renderVentasSelect();Caja.pintar();window.Manos?.pintarOrigen();
    if(!ventaActiva){
        Object.assign(venta,{nuevo:null,cliente:(state.clientes||[]).some(c=>c.id===venta.previo)?venta.previo:'',previo:'',marketing:false,acqModo:modoDemo?'manual':'auto',campana:'',anuncio:'',despues:false,modalidad:'Pickup',fecha:hoyISO(),hora:'',envio:'',pago:'',costoLocal:'',repartidor:origen()||'Por Asignar',cuenta:$id('pos-cuenta')?.value||'',punto:$id('vent-punto-entrega')?.value||'',ubicacion:null,guardarUbicacion:null});
        ventaActiva=true;
    }
    $id('vent-cliente').value=venta.cliente;posSelectClient();
    prepararFormulario();
    hoja=document.createElement('div');hoja.id='mv-hoja';caja.appendChild(hoja);pintarHoja();hoja.scrollTop=ventaScroll;
}
/* Los importes y el estado son los mismos que los del POS de escritorio. */
const montoVenta=()=>cents(total()+(envioVenta()?Number(venta.envio)||0:0));
const totalVisible=v=>posErrorPrecios()?'—':rd(v);
const rotulo=()=>(venta.despues?'Agendar orden':'Registrar venta')+' · '+totalVisible(montoVenta());
function actualizarTotalHoja(){
    const b=$('#mv-venta .mv-ancho'),sub=$('#mv-venta .mv-checkout-title b'),env=$('#mv-venta [data-pos-envio-total]'),tot=$('#mv-venta [data-pos-total]'),err=$('#mv-venta [data-pos-error]');
    const error=posErrorPrecios();
    if(b){b.textContent=rotulo();b.disabled=!!error;}
    if(sub)sub.textContent=totalVisible(total());
    if(env)env.textContent=rd(Number(venta.envio)||0);
    if(tot)tot.textContent=totalVisible(montoVenta());
    if(err){err.hidden=!error;err.textContent=error;}
}
function cerrarHoja(){
    if(hoja?.querySelector('#mv-venta')){if(carritoPOS.length){capturarBorrador();ventaScroll=hoja.scrollTop;}else reiniciarVenta();}
    cerrarSelectorClientes(false);hoja?.remove();hoja=null;grupo='';pintar();
}
function origenManualMovil(){return modoDemo||venta.acqModo==='manual';}
function camposOrigenMovil(){
    const manual=origenManualMovil(),on=!!venta.marketing;
    const select=(label,name,items,value,placeholder)=>'<label>'+label+'<select class="mv-campo" data-v="'+name+'"><option value="">'+placeholder+'</option>'+items.map(x=>'<option value="'+esc(x.id)+'" '+(String(x.id)===String(value)?'selected':'')+'>'+esc(x.nombre)+'</option>').join('')+'</select></label>';
    return (on&&!modoDemo?'<div class="acq-mode-switch" role="group" aria-label="Identificar origen"><button type="button" data-modo-origen="auto" aria-pressed="'+(!manual)+'">Automática</button><button type="button" data-modo-origen="manual" aria-pressed="'+manual+'">Manual</button></div>':'')+
      (manual&&on?'<div class="acq-mode-fields">'+select('Campaña','campana',campanasParaOrigen(),venta.campana,'Seleccionar campaña')+select('Anuncio','anuncio',venta.campana?[{id:'DIRECTO',nombre:'Campaña directa'},...anunciosParaOrigen(venta.campana)]:[],venta.anuncio,venta.campana?'Seleccionar anuncio':'Primero elige campaña')+'</div>':!manual&&(on||venta.cliente)?(window.OkenAcq?.origenPOS(venta.cliente,hoyISO(),on)||''):'');
}
function pintarOrigenMovil(){const host=hoja?.querySelector('[data-marketing-preview]');if(!host)return;host.hidden=!(venta.marketing||venta.cliente);if(host.hidden)return;const html=camposOrigenMovil();if(host.innerHTML!==html)host.innerHTML=html;}
function pintarHoja(){
    if(!hoja)return;
    if(!carritoPOS.length){reiniciarVenta();return cerrarHoja();}
    const envio=envioVenta(),campos=envio?ubicacion().map(e=>{
        const obligatorio=e.id==='vent-provincia'||e.id==='vent-sector'||e.id==='vent-ciudad-select'&&!e.disabled&&$id('vent-provincia').value==='Santo Domingo';
        return `<label>${rotulosUbic[e.id]}${e.tagName==='SELECT'?`<select class="mv-campo" data-ubic="${e.id}" ${obligatorio?'required':''} ${e.disabled?'disabled':''}>${opciones(e.id)}</select>`:`<input class="mv-campo" data-ubic="${e.id}" value="${esc(e.value)}" maxlength="100" ${obligatorio?'required':''}>`}</label>`;
    }).join(''):'';
    const puntos=!envio&&!posAllowsCounterSale()?`<label>Punto de entrega<select class="mv-campo" data-v="punto" required>${puntoEntregaOpciones(venta.punto)}</select></label>`:'';
    const guardarUbi=envio&&venta.cliente&&$id('vent-save-location')?`<label class="mv-check"><input type="checkbox" data-guardar-ubic ${$id('vent-save-location').checked?'checked':''}> Guardar ubicación en el perfil del cliente</label>`:'';
    hoja.innerHTML=`<form id="mv-venta"><div class="mv-linea mv-checkout-head"><h3>${venta.despues?'Agendar orden':'Cobrar'}</h3><div class="mv-hist-quick"><button type="button" class="mv-hist-checkout" data-historial aria-label="Historial de facturación" title="Historial de facturación">${icono('history')} Historial</button><button type="button" class="mv-x" data-cerrar aria-label="Cerrar">${icono('x')}</button></div></div>
    ${saleDe()}
    <section class="mv-checkout-card"><div class="mv-linea mv-checkout-title"><strong>${unidades()} ${unidades()===1?'artículo':'artículos'}</strong><div class="mv-checkout-total"><b>${totalVisible(total())}</b><button type="button" class="mv-vaciar" data-vaciar aria-label="Vaciar orden" title="Vaciar orden">${icono('trash-2')}</button></div></div>
    ${carritoPOS.map((l,i)=>`<div class="mv-linea mv-item"><span><strong>${esc(l.nombre)}</strong><input type="number" inputmode="decimal" min="0.01" step="0.01" value="${esc(posPrecioBorrador(l))}" aria-invalid="${posPrecioPendiente(l)}" data-precio="${i}" aria-label="Precio de ${esc(l.nombre)}" required></span><span class="mv-cant"><button type="button" data-menos="${i}" aria-label="Quitar una unidad">−</button><b>${l.cantidad}</b><button type="button" data-mas="${i}" ${libre(l.productoId)<1?'disabled':''} aria-label="Añadir una unidad">+</button></span></div>`).join('')}<p class="mv-pos-error" data-pos-error role="alert" ${posErrorPrecios()?'':'hidden'}>${esc(posErrorPrecios())}</p></section>
    <section class="mv-checkout-card"><div class="mv-chips mv-modalidad"><button type="button" data-despues="" aria-pressed="${!venta.despues}">Registrar ahora</button><button type="button" data-despues="1" aria-pressed="${venta.despues}">Entregar después</button></div>
    ${venta.despues?`<label>Modalidad<select class="mv-campo" data-v="modalidad">${modalidadOpciones()}</select></label><div class="mv-dos"><label>Fecha<input type="date" class="mv-campo" data-v="fecha" min="${hoyISO()}" value="${esc(venta.fecha)}" required></label><label>Hora<input type="time" class="mv-campo" data-v="hora" value="${esc(venta.hora)}" required></label></div>`: `<div class="mv-chips" role="group" aria-label="Modalidad de envío"><button type="button" data-envio-inmediato="Pickup" aria-pressed="${!envio}">Sin envío</button><button type="button" data-envio-inmediato="Envio" aria-pressed="${envio}">Con envío</button></div>`}
     ${envio?campos+guardarUbi:''}${envio&&venta.despues?`<label>Repartidor<select class="mv-campo" data-v="repartidor">${opciones('vent-agenda-repartidor',venta.repartidor)}</select></label>`:''}${envio?`<div class="mv-dos mv-envio-montos"><label>Envío a cobrar (RD$)<input type="number" inputmode="decimal" min="0" step="0.01" class="mv-campo" data-v="envio" value="${esc(venta.envio)}" placeholder="0.00"></label><label>Pago al mensajero (RD$)<input type="number" inputmode="decimal" min="0" step="0.01" class="mv-campo" data-v="pago" value="${esc(venta.pago)}" placeholder="Igual al envío"></label></div>`:''}${puntos}${!venta.despues&&!envio&&businessTemplate!=='liquor'?`<label>Pago al mensajero (RD$)<input type="number" inputmode="decimal" min="0" max="90071992547409" step="0.01" class="mv-campo" data-v="costoLocal" value="${esc(venta.costoLocal??'')}" placeholder="0.00"><small>No se suma a la factura.</small></label>`:''}</section>
    <section class="mv-checkout-card"><label for="mv-cliente-toggle">Cliente</label><button type="button" class="mv-cliente-toggle mv-campo" id="mv-cliente-toggle" data-clientes-abrir aria-haspopup="dialog"><span>${esc((state.clientes||[]).find(c=>c.id===venta.cliente)?.nombre||'Consumidor final')}</span>${icono('chevron-down')}</button>
    ${venta.nuevo?`<div class="mv-nuevo"><label>Nombre<input class="mv-campo" data-nc="nombre" value="${esc(venta.nuevo.nombre)}" maxlength="80" autocomplete="off"></label><label>Teléfono (WhatsApp)<input class="mv-campo" type="tel" inputmode="tel" data-nc="tel" value="${esc(venta.nuevo.tel)}" maxlength="20" autocomplete="off"></label><p class="acq-tel-aviso" data-acq-aviso role="status" hidden></p><div class="acq-contactos" data-acq-contactos hidden></div><div class="acq-etiqueta" data-acq-etiqueta hidden></div><div class="mv-chips"><button type="button" data-nc-no>Cancelar</button><button type="button" data-nc-si aria-pressed="true">Guardar cliente</button></div></div>`:`<button type="button" class="mv-enlace" data-nc-abrir>${icono('user-plus')}Cliente nuevo</button>`}
    ${$id('pos-cuenta')?.options.length?`<label>${venta.despues?'Cuenta al cobrar':'El dinero entra en'}<select class="mv-campo" data-v="cuenta">${opciones('pos-cuenta',venta.cuenta)}</select></label>`:''}${origenMarketingDisponible()?`<label class="mv-check"><input type="checkbox" data-marketing ${venta.marketing?'checked':''}> Venta originada por marketing</label><div data-marketing-preview aria-live="polite" ${venta.marketing||venta.cliente?'':'hidden'}>${camposOrigenMovil()}</div>`:''}</section>
    <div class="mv-submit"><div class="mv-pos-totales">${envio?`<div><span>Envío a cobrar</span><b data-pos-envio-total>${rd(Number(venta.envio)||0)}</b></div>`:''}<div><strong>${venta.despues?'Total de la orden':'Total a cobrar'}</strong><strong data-pos-total>${totalVisible(montoVenta())}</strong></div></div><button type="submit" class="mv-ancho" ${posErrorPrecios()?'disabled':''}>${rotulo()}</button></div></form>`;
    iconos();
}
/* La vista móvil rellena el mismo formulario; no usa otra lógica de ventas. */
function prepararFormulario(){
    if(origenMarketingDisponible()&&$id('vent-has-campana')){$id('vent-has-campana').checked=!!venta.marketing;$id('vent-origen-modo').value=origenManualMovil()?'manual':'auto';syncOrigenVenta();if(venta.marketing&&origenManualMovil()){renderCampanasSelects();$id('vent-campana-select').value=venta.campana||'';actualizarAnunciosVenta();$id('vent-anuncio-select').value=venta.anuncio||'';}}
    const e=$id('vent-has-agenda');if(e&&e.checked!==venta.despues){e.checked=venta.despues;e.dispatchEvent(new Event('change',{bubbles:true}));}
    $id('vent-tipo-entrega').value=envioVenta()?(venta.despues?venta.modalidad:'Envio'):'Pickup';
    Territorio.fromModalidad();
    const punto=$id('vent-punto-entrega');
    if(!envioVenta()&&punto){if(venta.punto&&puntoEntregaValido(venta.punto))punto.value=venta.punto;venta.punto=punto.value;Territorio.pickupChanged();}
    $id('vent-costo-envio').value=envioVenta()?venta.envio:'';
    if($id('vent-envio-pagado'))$id('vent-envio-pagado').value=envioVenta()?venta.pago:'';
    if($id('vent-costo-local'))$id('vent-costo-local').value=!venta.despues?venta.costoLocal??'':'';
    if($id('vent-agenda-repartidor'))$id('vent-agenda-repartidor').value=envioVenta()?venta.repartidor:'Por Asignar';
    if(envioVenta()&&venta.ubicacion){
        Territorio.configure('vent',venta.ubicacion);Territorio.edited('vent');
        if($id('vent-save-location')&&venta.guardarUbicacion!=null)$id('vent-save-location').checked=venta.guardarUbicacion;
    }
}
/* Selector compacto: buscar nombre o teléfono y elegir; aprovecha el mismo cliente del POS. */
function clientesCoincidentes(){
    const q=invNorm(clienteBusca.trim()),digitos=clienteBusca.replace(/\D/g,''),soloTel=/^[+\d\s().-]+$/.test(clienteBusca)&&digitos.length>=3;
    return (state.clientes||[]).filter(c=>posClientMatches(c,q)||(soloTel&&String(c.telefono||'').replace(/\D/g,'').includes(digitos))).sort((a,b)=>String(clientesRecientes.get(b.id)||'').localeCompare(String(clientesRecientes.get(a.id)||''))||String(a.nombre||'').localeCompare(String(b.nombre||''),'es'));
}
/* Lo buscado que aún no es cliente se crea de ahí mismo, con el número o el nombre ya puesto. */
function crearDesdeBusqueda(lista){
    const q=clienteBusca.trim(),digitos=q.replace(/\D/g,''),esTel=/^[+\d\s().-]+$/.test(q)&&digitos.length>=3;if(!q)return '';
    const fila=(tel,nombre,titulo,detalle)=>`<button type="button" class="mv-cliente-row" data-cliente-crear data-tel="${esc(tel)}" data-nombre="${esc(nombre)}"><span><strong>${esc(titulo)}</strong><small>${esc(detalle)}</small></span>${icono('user-plus')}</button>`;
    const filas=esTel?(window.OkenAcq?.coinciden(digitos)||[]).map(c=>fila(c.tel,'',c.tel,'WhatsApp · '+c.detalle)):[];
    if(!filas.length&&!lista.length)filas.push(fila(esTel?q:'',esTel?'':q,'Crear «'+q+'»','Cliente nuevo'));
    return filas.length?`<div class="mv-card mv-clientes-card">${filas.join('')}</div>`:'';
}
function pintarSelectorClientes(){
    if(!selectorClientes)return;
    const lista=clientesCoincidentes(),visibles=lista.slice(0,clienteLimite);
    const fila=(id,nombre,tel='')=>`<button type="button" class="mv-cliente-row" data-cliente-elegir="${esc(id)}" aria-pressed="${venta.cliente===id}"><span><strong>${esc(nombre)}</strong>${tel?`<small>${esc(tel)}</small>`:''}</span>${venta.cliente===id?icono('check'):icono('chevron-right')}</button>`;
    selectorClientes.querySelector('#mv-clientes-lista').innerHTML=`<div class="mv-card mv-clientes-card">${!clienteBusca.trim()?fila('','Consumidor final'):''}${visibles.map(c=>fila(c.id,c.nombre,c.telefono||'')).join('')}${lista.length===0&&clienteBusca.trim()?vacio('No hay clientes que coincidan.'):''}</div>`+crearDesdeBusqueda(lista)+(lista.length>clienteLimite?`<button class="mv-more" type="button" data-cliente-mas>Ver más clientes ${icono('chevron-down')}</button>`:'');
    iconos();
}
function abrirSelectorClientes(){
    if(selectorClientes||!hoja?.querySelector('#mv-venta'))return;
    if(venta.nuevo)return showToast('Guarda el cliente nuevo o toca Cancelar.','error');
    capturarBorrador();clienteBusca='';clienteLimite=25;clientesRecientes=new Map();
    for(const v of state.ventas||[]){if(!v.clienteId)continue;const f=String(v.creadoEn||v.fecha||'');if(f>(clientesRecientes.get(v.clienteId)||''))clientesRecientes.set(v.clienteId,f);}
    selectorClientes=document.createElement('section');selectorClientes.id='mv-clientes';selectorClientes.setAttribute('role','dialog');selectorClientes.setAttribute('aria-modal','true');selectorClientes.setAttribute('aria-labelledby','mv-clientes-titulo');caja.appendChild(selectorClientes);
    selectorClientes.innerHTML=`<div class="mv-hist-head"><div class="mv-linea"><h3 id="mv-clientes-titulo">Seleccionar cliente</h3><button type="button" class="mv-x" data-clientes-cerrar aria-label="Cerrar selector">${icono('x')}</button></div><input class="mv-campo" type="search" id="mv-cliente-busca" placeholder="Nombre o teléfono" autocomplete="off" aria-label="Buscar cliente"></div><div id="mv-clientes-lista"></div>`;
    pintarSelectorClientes();if((state.clientes||[]).length>10)selectorClientes.querySelector('#mv-cliente-busca').focus({preventScroll:true});
}
function cerrarSelectorClientes(enfocar=true){if(!selectorClientes)return;selectorClientes.remove();selectorClientes=null;if(enfocar)requestAnimationFrame(()=>hoja?.querySelector('#mv-cliente-toggle')?.focus({preventScroll:true}));}
function elegirCliente(id){
    if(id&&!(state.clientes||[]).some(c=>c.id===id))return showToast('El cliente no está disponible.','error');
    if(venta.cliente!==id){venta.cliente=id;venta.ubicacion=null;venta.guardarUbicacion=null;$id('vent-cliente').value=id;posSelectClient();}
    cerrarSelectorClientes(false);pintarHoja();
}
function abrirNuevo(datos){
    capturarBorrador();venta.nuevo=datos;pintarHoja();window.OkenAcq?.contactos();
    hoja.querySelector(datos.nombre?'[data-nc=tel]':'[data-nc=nombre]').focus({preventScroll:true});hoja.querySelector('.mv-nuevo').scrollIntoView({block:'start'});
}
/* El cliente se guarda con la misma ficha de la app (sus validaciones incluidas) y queda elegido. */
function guardarNuevo(){
    const nombre=venta.nuevo.nombre.trim();if(!nombre)return showToast('Escribe el nombre del cliente.','error');
    abrirModalCRM();if(venta.ubicacion?.provincia)Territorio.configure('crm',venta.ubicacion);$id('crm-nombre').value=nombre;$id('crm-telefono').value=venta.nuevo.tel.trim();
    const etiqueta=hoja.querySelector('[data-nc-etiqueta]')?.value;if(etiqueta){window.OkenAcq?.contactos();const campo=$id('crm-telefono').form.querySelector('[data-nc-etiqueta]');if(campo)campo.value=etiqueta;}
    const idsAntes=new Set(state.clientes.map(c=>c.id)),antes=state.clientes.length;guardarCliente({preventDefault(){}});
    if(state.clientes.length===antes){const m=$id('modal-generico');if(m)m.dataset.dirty='0';return cerrarModal();}
    const id=state.clientes.find(c=>!idsAntes.has(c.id))?.id||'';venta.nuevo=null;
    renderVentasSelect();elegirCliente(id);
}
function registrar(){
    if(venta.nuevo)return showToast('Guarda el cliente nuevo o toca Cancelar.','error');
    capturarBorrador();
    if(!carritoPOS.length)return;
    if(!envioVenta()&&!posAllowsCounterSale()&&!puntoEntregaValido(venta.punto))return showToast('Selecciona el punto de entrega.','error');
    const submit=hoja.querySelector('button[type=submit]'),guardarUbi=hoja.querySelector('[data-guardar-ubic]')?.checked;if(submit.disabled)return;submit.disabled=true;
    try{
        $id('vent-fecha').value=hoyISO();
        if($id('vent-cliente').value!==venta.cliente){$id('vent-cliente').value=venta.cliente;posSelectClient();}
        prepararFormulario();
        if(venta.despues){$id('vent-agenda-fecha').value=venta.fecha;$id('vent-agenda-hora').value=venta.hora;}
        if(envioVenta())for(const t of hoja.querySelectorAll('[data-ubic]')){const o=$id(t.dataset.ubic);if(o&&!t.disabled)o.value=t.value;}
        if($id('vent-save-location'))$id('vent-save-location').checked=envioVenta()&&!!guardarUbi;
        if($id('pos-cuenta'))$id('pos-cuenta').value=venta.cuenta;
        renderCartPOS();
        const antes=state.ventas.length;
        handleVentaSubmit({preventDefault(){}});
        if(state.ventas.length>antes){reiniciarVenta();hoja.remove();hoja=null;busca='';busquedas.vender='';limiteVenta=PAGINA_PRODUCTOS;verTodos=false;histBusca='';histMes='';histLimite=25;ir('vender');scrollVistas.vender=0;}
    }finally{if(submit.isConnected)submit.disabled=false;}
}
function registrarGasto(){
    const submit=$('#mv-gasto button[type=submit]');if(!submit||submit.disabled)return;submit.disabled=true;
    const antes=state.egresos.length;
    try{
    setGastoType('OPERATIVO');renderSelectCategoriasGastos();Caja.pintar();
    $id('egre-fecha').value=hoyISO();$id('egre-monto').value=gasto.monto;$id('egre-categoria').value=gasto.cat;$id('egre-concepto').value=gasto.concepto.trim();
    $id('egre-proveedor').value='';if($id('egre-clasificacion'))$id('egre-clasificacion').value='';
    if($id('egre-cuenta')&&gasto.cuenta)$id('egre-cuenta').value=gasto.cuenta;
    handleEgresoSubmit({preventDefault(){}});
    if(state.egresos.length>antes){Object.assign(gasto,{monto:'',concepto:''});ir('resumen');}
    }finally{if(submit.isConnected)submit.disabled=false;}
}
const requierePagoEntrega=v=>businessTemplate!=='liquor'&&!!window.EnvioInterno&&(EnvioInterno.requiereCostoLocal(v)||Territorio.shipment(v)===true||!!v.mensajero||EnvioInterno.montoRegistrado(v)!==null);
/* Una sola escritura: entregar, confirmar importe real y mantener el único gasto ENV de la venta. */
function guardarEntregaMovil(id,pago){
    const v=state.ventas.find(v=>v.id===id);if(!v||!v.is_agendada||v.anulada||v.fecha_anulacion||agendaEstado(v)!=='Planificada')return false;
    const usaPago=requierePagoEntrega(v),antes={...v},comprasAntes=state.compras,ahora=new Date().toISOString();
    if(usaPago&&(pago==null||pago===''||!Number.isFinite(Number(pago))||Number(pago)<0||Number(pago)>Number.MAX_SAFE_INTEGER/100||!EnvioInterno.aplicarPago(v,pago)))return false;
    const problema=actualizarInventarioAgenda(v,'Entregada');
    if(problema){Object.keys(v).forEach(k=>delete v[k]);Object.assign(v,antes);state.compras=comprasAntes;return problema;}
    window.OkenAcq?.capturar(v);
    if(usaPago)v.pagoMensajeroConfirmadoEn=ahora;
    v.estado_entrega='Entregada';v.fecha_entregada_real=ahora;
    v.historial_estados=[...(v.historial_estados||[]),{estado:'Entregada',fecha:ahora,nota:'Entrega confirmada'+(usaPago?' · Pago al mensajero confirmado':'')}];
    try{if(persistir('VENTA',v))return true;}catch(e){console.warn('No se guardó la entrega',e);}
    Object.keys(v).forEach(k=>delete v[k]);Object.assign(v,antes);state.compras=comprasAntes;return false;
}
function entregar(id){
    const v=state.ventas.find(v=>v.id===id);if(!v||agendaEstado(v)!=='Planificada'||document.getElementById('rs-cobro-dialog'))return;
    const incluye=requierePagoEntrega(v),esLocal=!!window.EnvioInterno?.requiereCostoLocal(v),previo=incluye?EnvioInterno.montoRegistrado(v):null;
    const dialog=document.createElement('dialog');dialog.id='rs-cobro-dialog';dialog.setAttribute('aria-labelledby','rs-cobro-titulo');
    dialog.innerHTML=`<form class="rs-cobro-form">
        <h3 id="rs-cobro-titulo" tabindex="-1" autofocus>Confirmar entrega</h3>
        <div class="rs-cobro-total"><small>${esc(v.cliente||'Consumidor final')}</small><strong>${rd(v.total)}</strong></div>
        ${incluye?`<label class="rs-cobro-pago" for="rs-cobro-pago">¿Cuánto le pagaste al mensajero?<span class="rs-cobro-importe"><span>RD$</span><input id="rs-cobro-pago" class="input-premium" type="number" inputmode="decimal" step="0.01" min="0" max="90071992547409" value="${esc(previo??(esLocal?0:''))}" placeholder="0.00" required></span></label>`:''}
        <p class="rs-cobro-error" role="alert" hidden></p>
        <div class="rs-cobro-buttons"><button type="button" class="secondary-action" data-cobro-cancelar>Cancelar</button><button type="submit" class="rs-cobro-confirmar">Confirmar</button></div>
    </form>`;
    document.body.appendChild(dialog);
    const cerrar=()=>{if(typeof dialog.close==='function'&&dialog.open)dialog.close();else dialog.remove();};
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.querySelector('[data-cobro-cancelar]').addEventListener('click',cerrar);
    dialog.querySelector('form').addEventListener('submit',e=>{
        e.preventDefault();const input=dialog.querySelector('#rs-cobro-pago'),btn=dialog.querySelector('button[type=submit]'),error=dialog.querySelector('.rs-cobro-error');
        if(input&&!input.checkValidity()){input.reportValidity();return;}
        if(btn.disabled)return;btn.disabled=true;error.hidden=true;
        const guardado=guardarEntregaMovil(id,input?input.value:null);if(guardado!==true){error.textContent=typeof guardado==='string'?guardado:'No se pudo confirmar la entrega. Revisa el importe e inténtalo de nuevo.';error.hidden=false;btn.disabled=false;return;}
        cerrar();renderAll();pintar();showToast('Orden entregada.');
    });
    if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
}
/* Al guardar el cambio de un pedido (reprogramado o cancelado) la agenda se actualiza sola. */
function seguirAgenda(){
    const base=guardarEstadoAgenda;guardarEstadoAgenda=function(...a){const r=base.apply(this,a);if(tab==='agenda'&&!hoja)pintar();return r;};
    const refrescar=()=>{if(tab==='agenda'&&!hoja&&!historial)requestAnimationFrame(()=>{if(tab==='agenda'&&!hoja&&!historial)pintar();});};
    const contacto=guardarContactoAgenda;guardarContactoAgenda=function(...a){const r=contacto.apply(this,a);refrescar();return r;};
    /* Contactos nuevos de WhatsApp: se repinta solo cuando cambia la lista. */
    let vistos='';const nuevos=()=>{const v=OkenAcq.temporales().map(c=>c.p+c.ad).join();if(v!==vistos){vistos=v;refrescar();}};
    window.addEventListener('oken-acq-origin',nuevos);window.addEventListener('oken-temporales',()=>{vistos='';nuevos();refrescar();});
    window.addEventListener('oken-compro',e=>{venta.previo=e.detail;if(ventaActiva)venta.cliente=e.detail;ir('vender');showToast('Cliente guardado. Elige lo que compró.');});
    const cerrar= cerrarModalAgenda;cerrarModalAgenda=function(...a){const r=cerrar.apply(this,a);refrescar();return r;};
    const cerrarGeneral=cerrarModal;cerrarModal=function(...a){const r=cerrarGeneral.apply(this,a);refrescar();return r;};
}
function menu(){
    hoja=document.createElement('div');hoja.id='mv-hoja';caja.appendChild(hoja);
    hoja.innerHTML=`<div class="mv-menu"><div class="mv-linea"><h3>${esc(Negocios.activo().nombre)}</h3><button type="button" class="mv-x" data-cerrar aria-label="Cerrar">${icono('x')}</button></div>
    ${window.Tema?.botones()||''}<button type="button" data-m="tema">${icono('moon')}Claro u oscuro</button><button type="button" data-m="pc">${icono('monitor')}Ver la versión completa</button>${window.OkenSimulacion&&!OkenSimulacion.activa&&businessTemplate!=='liquor'?Object.entries(OkenSimulacion.NOMBRES).map(([k,n])=>`<button type="button" data-ver-plantilla="${k}">${icono('eye')}Ver ejemplo: ${n}</button>`).join(''):''}${window.NubeSesion?`<button type="button" data-m="salir">${icono('log-out')}Cerrar sesión</button>`:''}</div>`;
    iconos();
}
/* El borrador de la pestaña se conserva únicamente durante una recarga de la aplicación.
   No crea ventas, pagos ni egresos y no escribe en la cuenta. */
function capturarMovil(){
    if(!caja)return null;
    capturarBorrador();
    const checkout=!!hoja?.querySelector('#mv-venta');
    const camposPC=[];
    if(ventaActiva&&carritoPOS.length){
        camposPC.push(['vent-cliente',venta.cliente||''],['vent-has-agenda','on',!!venta.despues],['vent-has-campana','on',!!venta.marketing],['vent-origen-modo',venta.acqModo||'auto'],['vent-campana-select',venta.campana||''],['vent-anuncio-select',venta.anuncio||''],['vent-tipo-entrega',venta.modalidad||'Pickup'],['vent-agenda-fecha',venta.fecha||''],['vent-agenda-hora',venta.hora||''],['vent-costo-envio',venta.envio||''],['vent-envio-pagado',venta.pago||''],['vent-costo-local',venta.costoLocal||''],['vent-agenda-repartidor',venta.repartidor||'Por Asignar'],['pos-cuenta',venta.cuenta||''],['vent-punto-entrega',venta.punto||''],['vent-save-location','on',!!venta.guardarUbicacion],['pos-origen',origen()]);
        if(venta.ubicacion){camposPC.push(['vent-provincia',venta.ubicacion.provincia||''],['vent-ciudad-select',venta.ubicacion.ciudad||''],['vent-ciudad',venta.ubicacion.ciudad||''],['vent-sector',venta.ubicacion.sector||'']);}
    }
    if(tab==='gasto'&&(gasto.monto||gasto.concepto)){camposPC.push(['egre-tipo-registro','OPERATIVO'],['egre-monto',gasto.monto],['egre-categoria',gasto.cat],['egre-concepto',gasto.concepto],['egre-cuenta',gasto.cuenta]);}
    return {tab,agendaModo,busquedas:{...busquedas,[tab]:busca},scroll:$('main').scrollTop,scrollVistas:{...scrollVistas},origen:origen(),
        ventaActiva:ventaActiva&&!!carritoPOS.length,venta:ventaActiva&&carritoPOS.length?{...venta}:null,ventaScroll:checkout?hoja.scrollTop:ventaScroll,checkout,
        gasto:{...gasto},invRuta:[...invRuta],invEstado,invAbierto,bajo,quien,camposPC};
}
function restaurarMovil(g){
    if(!caja)return;
    if(g&&typeof g==='object'){
        const restaurarVista=Object.prototype.hasOwnProperty.call(VISTAS,g.tab)?g.tab:'resumen';
        if(['entregas','cobros','contactos','nuevos'].includes(g.agendaModo))agendaModo=g.agendaModo;
        for(const t of ['vender','inventario']){busquedas[t]=String(g.busquedas?.[t]||'');scrollVistas[t]=Math.max(0,Number(g.scrollVistas?.[t])||0);}
        if(g.gasto)for(const k of Object.keys(gasto))gasto[k]=String(g.gasto[k]??'');
        invRuta=Array.isArray(g.invRuta)?g.invRuta.filter(x=>typeof x==='string').slice(0,5):[];
        invEstado=['available','low','empty','restricted'].includes(g.invEstado)?g.invEstado:'';
        invAbierto=!!g.invAbierto;bajo=!!g.bajo;quien=['tu','men'].includes(g.quien)?g.quien:'';
        if(g.ventaActiva&&carritoPOS.length&&g.venta){
            Object.assign(venta,g.venta);ventaActiva=true;ventaScroll=Math.max(0,Number(g.ventaScroll)||0);
            if(venta.cliente&&!state.clientes.some(c=>c.id===venta.cliente)){venta.cliente='';venta.ubicacion=null;venta.guardarUbicacion=null;showToast('El cliente del borrador ya no está disponible. Selecciónalo de nuevo.','error');}
        }
        if($id('pos-origen')){window.Manos?.pintarOrigen();const sel=$id('pos-origen');if([...sel.options].some(o=>o.value===g.origen))sel.value=g.origen;}
        tab=restaurarVista;busca=busquedas[tab]||'';renderCartPOS();pintar();$('main').scrollTop=Math.max(0,Number(g.scroll)||0);
        if(g.checkout&&ventaActiva&&carritoPOS.length&&tab==='vender')abrirHoja();
    }else if(carritoPOS.length){
        const f=id=>$id(id)?.value||'';
        if($id('vent-has-agenda')?.checked||f('vent-envio')==='Si'||f('vent-cliente')||f('pos-cuenta')){
            Object.assign(venta,{nuevo:null,cliente:f('vent-cliente'),marketing:!!$id('vent-has-campana')?.checked,acqModo:f('vent-origen-modo')||'auto',campana:f('vent-campana-select'),anuncio:f('vent-anuncio-select'),despues:!!$id('vent-has-agenda')?.checked,modalidad:f('vent-tipo-entrega')||'Pickup',fecha:f('vent-agenda-fecha')||hoyISO(),hora:f('vent-agenda-hora'),envio:f('vent-costo-envio'),pago:f('vent-envio-pagado'),costoLocal:f('vent-costo-local'),repartidor:f('vent-agenda-repartidor')||'Por Asignar',cuenta:f('pos-cuenta'),punto:f('vent-punto-entrega'),ubicacion:Territorio.read('vent'),guardarUbicacion:!!$id('vent-save-location')?.checked});ventaActiva=true;
        }
        tab='vender';pintar();
    }
}
window.OkenBorradorMovil={capturar:capturarMovil,restaurar:restaurarMovil};
/* iPhone/Android: el área visible se adapta al teclado sin mover la interfaz fuera de él. */
function ajustarTeclado(){
    const vv=window.visualViewport;if(!vv)return;
    /* El campo activo queda a la vista: ni bajo el teclado ni bajo la barra de cobro. */
    const mostrarCampo=campo=>{const r=campo.getBoundingClientRect(),pie=campo.closest('#mv-hoja')?120:12;if(r.bottom>vv.offsetTop+vv.height-pie||r.top<vv.offsetTop+110)campo.scrollIntoView({block:'center'});};
    let visto=null,frame=0,altoNormal=vv.height,anchoNormal=vv.width;
    const medir=()=>{
        frame=0;if(!caja||!caja.isConnected||Math.abs(vv.scale-1)>.02)return;
        const activo=document.activeElement,editando=!!activo&&(caja.contains(activo)||!!activo.closest?.('#modal-generico,#modal-agenda,#rs-cobro-dialog'))&&activo.matches('input:not([type=checkbox]):not([type=radio]),textarea,[contenteditable=true]');
        if(Math.abs(vv.width-anchoNormal)>80){altoNormal=vv.height;anchoNormal=vv.width;}
        if(!editando)altoNormal=Math.max(altoNormal,vv.height);
        const teclado=editando&&Math.max(window.innerHeight,altoNormal)-vv.height>120;
        const root=document.documentElement;caja.dataset.teclado=String(teclado);root.dataset.mvTeclado=String(teclado);
        if(teclado){const h=vv.height+'px',t=vv.offsetTop+'px';caja.style.setProperty('--mv-altura-teclado',h);caja.style.setProperty('--mv-top-teclado',t);root.style.setProperty('--mv-viewport-height',h);root.style.setProperty('--mv-viewport-top',t);if(activo!==visto){visto=activo;requestAnimationFrame(()=>mostrarCampo(activo));}}
        else{visto=null;caja.style.removeProperty('--mv-altura-teclado');caja.style.removeProperty('--mv-top-teclado');root.style.removeProperty('--mv-viewport-height');root.style.removeProperty('--mv-viewport-top');}
    };
    const solicitar=()=>{if(!frame)frame=requestAnimationFrame(medir);};
    vv.addEventListener('resize',solicitar);vv.addEventListener('scroll',solicitar);document.addEventListener('focusin',solicitar);document.addEventListener('focusout',solicitar);window.addEventListener('orientationchange',()=>{altoNormal=vv.height;anchoNormal=vv.width;solicitar();});solicitar();
}
function montar(){
    caja=document.createElement('div');caja.id='movil';
    caja.innerHTML=`<header class="mv-cab"><div><h3></h3><small></small></div><button type="button" data-menu aria-label="Menú"><img src="img/logo-oken${document.documentElement.dataset.theme==='dark'?'':'-negro'}.svg" alt=""></button></header><main></main><div id="mv-barra"></div><nav>${PESTANAS.map(([k,i,t])=>`<button type="button" data-tab="${k}" aria-label="${t}" title="${t}">${icono(i)}</button>`).join('')}</nav>`;
    document.body.appendChild(caja);
    caja.classList.toggle('mv-rueda',businessTemplate!=='liquor');
    /* Franja fija detrás de la isla con color liso: el iPhone toma de aquí el color, no de los degradados. */
    if(businessTemplate!=='liquor')caja.insertAdjacentHTML('beforeend','<div id="mv-isla" aria-hidden="true"></div>');
    const sincronizarCapas=()=>{
        const capas=[...caja.querySelectorAll(':scope > #mv-hoja,:scope > #mv-historial,:scope > #mv-clientes')];
        const encima=capas.at(-1);
        for(const e of caja.children)e.inert=!!encima&&e!==encima;
        if(encima&&!encima.hasAttribute('role')){encima.setAttribute('role','dialog');encima.setAttribute('aria-modal','true');encima.setAttribute('aria-label',encima.querySelector('h3')?.textContent||'Detalle');}
    };
    new MutationObserver(sincronizarCapas).observe(caja,{childList:true});
    const sincronizarLogo=()=>{const img=caja.querySelector('header img');if(img)img.src='img/logo-oken-negro.svg';};
    new MutationObserver(sincronizarLogo).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    caja.addEventListener('click',e=>{
        const fila=e.target.closest('[data-producto]');if(fila&&caja.contains(fila)&&!e.target.closest('button'))return Mercancia.ficha(fila.dataset.producto);
        const b=e.target.closest('button');if(!b||!caja.contains(b))return;const d=b.dataset;
        if(d.modoOrigen){venta.acqModo=d.modoOrigen;const mode=$id('vent-origen-modo');if(mode)mode.value=venta.acqModo;pintarOrigenMovil();if(venta.acqModo==='auto'&&venta.cliente)window.OkenAcq?.lookupClient(venta.cliente);return;}
        if('clientesAbrir' in d)return abrirSelectorClientes();
        if('clientesCerrar' in d)return cerrarSelectorClientes();
        if('clienteCrear' in d){const nuevo={nombre:d.nombre,tel:d.tel};cerrarSelectorClientes(false);return abrirNuevo(nuevo);}
        if('clienteElegir' in d)return elegirCliente(d.clienteElegir);
        if('clienteMas' in d){clienteLimite+=25;return pintarSelectorClientes();}
        if(d.egresoModo){egresoModo=d.egresoModo;$('main').scrollTop=0;return pintar();}
        if(d.anularRetiro){Retiros.anular(d.cuenta,d.anularRetiro);return pintar();}
        if('gastoDistribucion' in d)return abrirDistribucionGasto();
        if('gastoMarketing' in d)return window.OkenMeta?.movil();
        if(d.gastoMes){gastoMes=desplazarMesGasto(gastoMes,Number(d.gastoMes));gastoDetalle='';gastoDetalleLimite=12;pintarDistribucionGasto();hoja.scrollTop=0;return;}
        if(d.gastoCategoria){gastoDetalle=gastoDetalle===d.gastoCategoria?'':d.gastoCategoria;gastoDetalleLimite=12;return pintarDistribucionGasto();}
        if('gastoDetalleMas' in d){gastoDetalleLimite+=12;return pintarDistribucionGasto();}
        if('historial' in d){capturarBorrador();return abrirHistorialMovil();}
        if('mercancia' in d)return Mercancia.abrir('');
        if('mensajeros' in d)return Manos.personas().length?Manos.ver():Manos.entregar('');
        if('histCerrar' in d)return cerrarHistorialMovil();
        if('histLimpiar' in d){histBusca='';histMes='';histLimite=25;$('#mv-hist-busca').value='';$('#mv-hist-mes').value='';return pintarHistorialMovil();}
        if('histMas' in d){histLimite+=25;return pintarHistorialMovil();}
        if(d.histFactura)return abrirFacturaMovil(d.histFactura);
        if('invFiltros' in d){invAbierto=!invAbierto;return pintar();}
        if('invDetalle' in d){invDetalle=!invDetalle;return pintar();}
        if('invLimpiar' in d){invRuta=[];invEstado='';quien='';bajo=false;limiteInv=PAGINA_PRODUCTOS;return pintar();}
        if('ventaTodos' in d){verTodos=!!d.ventaTodos;return actualizarCatalogoVenta();}
        if('ventaMas' in d){limiteVenta+=PAGINA_PRODUCTOS;return actualizarCatalogoVenta();}
        if('invMas' in d){limiteInv+=PAGINA_PRODUCTOS;$('#mv-lista').innerHTML=listaInventario();iconos();return;}
        // Desde la barra, Gasto abre siempre en «Egreso» para no anotar un gasto como retiro.
        if(d.tab==='gasto')egresoModo='egreso';
        if(d.tab)return ir(d.tab==='agenda'&&agendaModo==='cobros'?'cobros':d.tab,true);
        if(d.agendaModo){agendaModo=d.agendaModo;pintar();$('main').scrollTop=0;return;}
        if(d.ir)return ir(d.ir);
        if('menu' in d)return menu();
        if(d.verPlantilla)return OkenSimulacion.ver(d.verPlantilla);
        if('cerrar' in d)return cerrarHoja();
        if(d.grupo)return abrirColores(d.grupo);
        if(d.wsp)return hojaWhatsApp(d.wsp);
        if(d.ver)return abrirFacturaMovil(d.ver);
        if(d.contacto)return abrirContactoAgenda(d.contacto);
        if('nuevoContacto' in d){abrirContactoAgenda();if($id('ag-contact-fecha'))$id('ag-contact-fecha').value=hoyISO();return;}
        if(d.factura){const f=factura;cerrarHoja();return f&&FacturaWhatsApp.enviar(f.sale,f.d,f.archivo);}
        if(d.mensaje){const v=state.ventas.find(v=>v.id===d.mensaje);cerrarHoja();return v&&chat(v,mensaje(v));}
        if(d.quien!==undefined){quien=d.quien;limiteInv=PAGINA_PRODUCTOS;if(quien&&invEstado==='restricted')invEstado='';return pintar();}
        if(d.origen!==undefined){capturarBorrador();const s=$id('pos-origen');Manos.pintarOrigen();s.value=d.origen;s.dispatchEvent(new Event('change',{bubbles:true}));if(ventaActiva)venta.repartidor=d.origen||'Por Asignar';if(hoja&&!grupo){pintarHoja();return;}return pintar();}
        if(d.sumar){
            const p=prodPorId(d.sumar);if(!p)return;
            // Segundo toque: fuera de la orden. La cantidad se ajusta con − y + en «Cobrar».
            if(carritoPOS.some(l=>l.productoId===p.id)){for(let i=carritoPOS.length-1;i>=0;i--)if(carritoPOS[i].productoId===p.id)carritoPOS.splice(i,1);renderCartPOS();if(grupo)pintarColores();actualizarCatalogoVenta();return;}
            if(p.activo===false||libre(p.id)<1)return;
            if(!(Number(p.precio)>0))return showToast('Ese producto no tiene precio de venta.','error');
            carritoPOS.push({productoId:p.id,nombre:p.nombre,cantidad:1,precio:Number(p.precio)});
            renderCartPOS();if(grupo)pintarColores();actualizarCatalogoVenta();return;
        }
        if('colorCobrar' in d){hoja?.remove();hoja=null;grupo='';return abrirHoja();}
        if('hoja' in d)return abrirHoja();
        if('vaciar' in d){if(!confirm('¿Vaciar esta orden sin registrar?'))return;carritoPOS.length=0;reiniciarVenta();renderCartPOS();return cerrarHoja();}
        if('cierreDia' in d){hoja=document.createElement('div');hoja.id='mv-hoja';caja.appendChild(hoja);hoja.innerHTML=`<div class="mv-linea"><h3>Cierre del día</h3><button type="button" class="mv-x" data-cerrar aria-label="Cerrar">${icono('x')}</button></div>${CierreDia.html()}`;return iconos();}
        if('ncAbrir' in d)return abrirNuevo({nombre:'',tel:''});
        if('ncNo' in d){capturarBorrador();venta.nuevo=null;return pintarHoja();}
        if('ncSi' in d){capturarBorrador();return guardarNuevo();}
        if(d.cambiar){
            abrirModalAgenda(d.cambiar);
            // El check de la tarjeta es la única confirmación de entrega en móvil.
            const selector=$id('agenda-modal-estado');if(selector){const opcion=[...selector.options].find(o=>o.value==='Entregada');if(opcion)opcion.disabled=true;}
            return;
        }
        if(d.mas!==undefined){capturarBorrador();const l=carritoPOS[d.mas];if(!l||libre(l.productoId)<1)return showToast('No queda más de ese producto.','error');l.cantidad++;renderCartPOS();return pintarHoja();}
        if(d.menos!==undefined){capturarBorrador();const l=carritoPOS[d.menos];if(!l)return;if(--l.cantidad<1)carritoPOS.splice(d.menos,1);renderCartPOS();return pintarHoja();}
        if(d.despues!==undefined){capturarBorrador();venta.despues=!!d.despues;if(!venta.despues&&venta.modalidad==='Contraentrega')venta.modalidad='Envio';prepararFormulario();return pintarHoja();}
        if(d.envioInmediato!==undefined){capturarBorrador();venta.modalidad=d.envioInmediato==='Envio'?'Envio':'Pickup';prepararFormulario();return pintarHoja();}
        if(d.cat){gasto.cat=d.cat;return pintar();}
        if(d.entregar)return entregar(d.entregar);
        if(d.cobrar)return Resumen.cobrar(d.cobrar,()=>{if(tab==='agenda'||tab==='resumen')pintar();});
        if(d.balance)return hojaBalance(d.balance);
        if(d.flujo)return hojaFlujo(d.flujo);
        if(d.m==='tema'){hoja.remove();hoja=null;document.getElementById('theme-toggle')?.click();
            return;}
        if(d.m==='pc')return M.verPC();
        if(d.m==='salir')return window.NubeSesion.salir();
    });
    caja.addEventListener('input',e=>{
        const t=e.target;
        if(t.id==='mv-cliente-busca'){clienteBusca=t.value;clienteLimite=25;return pintarSelectorClientes();}
        if(t.id==='mv-hist-busca'){histBusca=t.value;histLimite=25;return pintarHistorialMovil();}
        if(t.id==='mv-busca'){busca=t.value;if(Object.prototype.hasOwnProperty.call(busquedas,tab))busquedas[tab]=busca;if(tab==='vender'){limiteVenta=PAGINA_PRODUCTOS;actualizarCatalogoVenta();}else{limiteInv=PAGINA_PRODUCTOS;actualizarInventario();}return;}
        if(t.id==='mv-monto')gasto.monto=t.value;
        if(t.id==='mv-concepto')gasto.concepto=t.value;
        if(/^ret-/.test(t.id))retiro[t.id.slice(4)]=t.value;
        if(t.dataset.nc&&venta.nuevo)venta.nuevo[t.dataset.nc]=t.value;
        if(t.dataset.v==='envio'||t.dataset.v==='pago'){venta[t.dataset.v]=t.value;if(t.dataset.v==='envio')actualizarTotalHoja();}
        if(t.dataset.ubic&&t.tagName==='INPUT'){const o=$id(t.dataset.ubic);if(o)o.value=t.value;}
        if(t.dataset.guardarUbic!==undefined)$id('vent-save-location').checked=t.checked;
        if(t.dataset.marketing!==undefined){venta.marketing=t.checked;if(!t.checked&&!modoDemo)venta.acqModo='auto';pintarOrigenMovil();if(t.checked&&!origenManualMovil()){if(venta.cliente)window.OkenAcq?.lookupClient(venta.cliente);else window.OkenAcq?.refresh();}}
        if(t.dataset.precio!==undefined){const l=carritoPOS[t.dataset.precio];if(l){posEditarPrecio(l,t);actualizarTotalHoja();}}
    });
    caja.addEventListener('change',e=>{
        const t=e.target;
        if(t.dataset.v==='campana'){venta.campana=t.value;venta.anuncio='';pintarOrigenMovil();return;}
        if(t.dataset.v==='anuncio'){venta.anuncio=t.value;return;}
        if(t.id==='mv-resumen-periodo'){Resumen.setPeriod(t.value);return refrescarFinanzasMovil();}
        if(t.id==='mv-hist-mes'){histMes=t.value;histLimite=25;return pintarHistorialMovil();}
        if(t.dataset.invEstado!==undefined){invEstado=t.value;limiteInv=PAGINA_PRODUCTOS;return pintar();}
        if(t.dataset.invNivel!==undefined){const i=Number(t.dataset.invNivel);invRuta=invRuta.slice(0,i);if(t.value)invRuta.push(t.value);limiteInv=PAGINA_PRODUCTOS;return pintar();}
        if(t.id==='ret-cuenta'){retiro.cuenta=t.value;return pintar();}
        if(t.id==='mv-cuenta'){gasto.cuenta=t.value;try{localStorage.setItem('oken_mv_cuenta',t.value)}catch(e){}}
        if(t.dataset.precio!==undefined){const l=carritoPOS[t.dataset.precio];if(!l)return;if(posEditarPrecio(l,t))t.value=l.precio;renderCartPOS();actualizarTotalHoja();return;}
        if(t.dataset.ubic){const o=$id(t.dataset.ubic);if(!o)return;o.value=t.value;o.dispatchEvent(new Event('change',{bubbles:true}));venta.ubicacion=Territorio.read('vent');if(t.dataset.ubic==='vent-provincia'||t.dataset.ubic==='vent-ciudad-select'){venta.guardarUbicacion=hoja?.querySelector('[data-guardar-ubic]')?.checked??null;return pintarHoja();}Territorio.edited('vent');return;}
        if(t.dataset.v){
            if(t.dataset.v==='modalidad'||t.dataset.v==='punto'){capturarBorrador();prepararFormulario();if(t.dataset.v==='modalidad')pintarHoja();}
            else venta[t.dataset.v]=t.value;
        }
    });
    caja.addEventListener('toggle',e=>{const t=e.target;if(t.matches?.('details[data-stock-grupo]')){if(t.open)expandidosInv.add(t.dataset.stockGrupo);else expandidosInv.delete(t.dataset.stockGrupo);}},true);
    caja.addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='mv-venta')registrar();if(e.target.id==='mv-gasto')registrarGasto();if(e.target.id==='ret-form'&&Retiros.guardar(e)){Object.assign(retiro,{monto:'',fecha:'',obs:''});pintar();}});
    // Escape cierra la capa superior, no abandona la venta.
    document.addEventListener('keydown',e=>{if(e.key!=='Escape'||$id('modal-generico')&&!$id('modal-generico').classList.contains('hidden')||$id('rs-cobro-dialog')?.open||$id('modal-agenda')?.classList.contains('opacity-100'))return;if(selectorClientes)cerrarSelectorClientes();else if(historial)cerrarHistorialMovil();else if(hoja)cerrarHoja();},true);
    ajustarTeclado();
    seguirAgenda();
    pintar();
}
window.addEventListener('oken-finanzas-actualizadas',refrescarFinanzasMovil);
window.addEventListener('oken-finanzas-actualizadas',pintarOrigenMovil);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refrescarFinanzasMovil();});
window.addEventListener('oken-acq-origin',pintarOrigenMovil);
window.addEventListener('oken-acq-origin',()=>{if(tab==='territorio')refrescarFinanzasMovil();});
M.redibujar=()=>{if(caja&&!hoja&&!historial){const m=$('main'),y=m.scrollTop;pintar();if(y&&m.scrollTop!==y)m.scrollTop=y;}else pintarHistorialMovil();};
window.addEventListener('load',()=>setTimeout(montar,80));
})();
