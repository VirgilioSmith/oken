/* öken · Activos relacionados: un principal con mejoras, relacionados y gastos (un solo nivel), y su venta.
   Cada mejora o relacionado es un activo normal con `principalId`; el principal nunca incluye su valor,
   así que los totales patrimoniales no cuentan nada dos veces. Los gastos son egresos con `activoRelacionadoId`. */
(()=>{
const lista=()=>state.balance?.activos||[];
const buscar=id=>lista().find(a=>a.id===id);
const principalDe=a=>a?.principalId?buscar(a.principalId):null;
const hijosDe=id=>lista().filter(a=>a.principalId===id);
const gastosDe=id=>(state.egresos||[]).filter(e=>e.activoRelacionadoId===id);
const vendido=(a,corte=hoyISO())=>!!a?.venta&&a.venta.fecha<=corte;
const enlazable=a=>a&&!a.gestionDeposit&&!a.principalId&&!a.venta;

/* Una tasación del principal reemplaza las mejoras anteriores a ella. */
function incluidaDesde(a,corte){
    if(a?.relacion!=='mejora')return null;
    const v=(principalDe(a)?.valoraciones||[]).filter(x=>x.fecha>=a.fecha&&x.fecha<=corte).map(x=>x.fecha).sort()[0];
    return v||null;
}
const cambiosBase=cambiosValor;
/* Desde la venta el activo deja de depreciarse y de valer. */
cambiosValor=function(a,corte){const hasta=incluidaDesde(a,corte)||corte;return cambiosBase(a,a.venta&&a.venta.fecha<hasta?a.venta.fecha:hasta);};
const valorBase=valorActivo;
valorActivo=function(a,corte=hoyISO()){return vendido(a,corte)||incluidaDesde(a,corte)?0:valorBase(a,corte);};

/* ── Registro ── */
let pendiente=null;
const abrirBase=abrirActivo;
abrirActivo=function(principalId='',relacion='relacionado'){
    abrirBase();
    const opciones=lista().filter(enlazable);
    if(!opciones.length)return;
    $id('act-nombre').closest('label').insertAdjacentHTML('afterend',
        `<div class="grid grid-cols-2 gap-3"><label class="text-xs font-bold text-slate-500">Parte de<select id="act-principal" class="input-premium" onchange="ActivosRel.sync()"><option value="">Ninguno · activo principal</option>${opciones.map(a=>`<option value="${esc(a.id)}">${esc(a.nombre)}</option>`).join('')}</select></label><label class="text-xs font-bold text-slate-500">Relación<select id="act-relacion" class="input-premium" onchange="ActivosRel.sync()"><option value="relacionado">Relacionado · tiene vida propia</option><option value="mejora">Mejora · ya es parte de él</option></select></label></div>`);
    $id('act-principal').value=typeof principalId==='string'?principalId:'';
    $id('act-relacion').value=relacion;
    sync();
};
function sync(){
    const p=buscar($id('act-principal')?.value),rel=$id('act-relacion');
    if(!rel)return;
    rel.disabled=!p;
    if(p&&rel.value==='mejora'&&$id('act-modo')){
        const c=condicionValor(p);
        $id('act-modo').value=c.modo;$id('act-tasa').value=c.tasa;syncModoActivo('act');
    }
}
const guardarBase=guardarActivo;
guardarActivo=function(e){
    const p=buscar($id('act-principal')?.value),relacion=$id('act-relacion')?.value==='mejora'?'mejora':'relacionado';
    if(p&&relacion==='mejora'&&$id('act-fecha').value<p.fecha){e.preventDefault();return showToast('La mejora no puede ser anterior al activo principal.','error');}
    const antes=new Set(lista().map(a=>a.id));
    guardarBase(e);
    const nuevo=lista().find(a=>!antes.has(a.id));
    if(!nuevo||!p)return;
    nuevo.principalId=p.id;nuevo.relacion=relacion;
    if(!persistir()){delete nuevo.principalId;delete nuevo.relacion;return;}
    renderAll();renderActivos();ver(p.id);
};

/* ── Enlaces ── */
function vincular(principalId){
    const a=buscar($id('rel-vincular')?.value),p=buscar(principalId);
    if(!enlazable(a)||!enlazable(p)||a===p||hijosDe(a.id).length)return showToast('Elige un activo sin relaciones.','error');
    a.principalId=p.id;a.relacion='relacionado';
    if(!persistir()){delete a.principalId;delete a.relacion;return;}
    renderAll();renderActivos();ver(p.id);
}
function desvincular(id){
    const a=buscar(id);if(!a?.principalId)return;
    const {principalId,relacion}=a;
    delete a.principalId;delete a.relacion;
    if(!persistir()){Object.assign(a,{principalId,relacion});return;}
    renderAll();renderActivos();ver(principalId);
}

/* ── Gastos que solo mantienen el activo ── */
function abrirGasto(id){
    const p=buscar(id);if(!p)return;
    const cuentas=cuentasBal().map(c=>`<option value="${esc(c.id)}">${esc(c.nombre)} · disponible ${rd(saldoCuenta(c))}</option>`).join('');
    abrirModal('Gasto · '+p.nombre,`<form onsubmit="ActivosRel.guardarGasto(event,this.dataset.id)" data-id="${esc(id)}" class="ar narrow">${volver(id)}<p class="ar-sub">Lo que mantiene o repara el activo. Queda como gasto operativo y no aumenta su valor.</p><div class="ar-fields"><label class="field wide">Concepto<input id="rel-concepto" required maxlength="150" placeholder="Ej.: pintura, reparación, protector" class="input-premium"></label><label class="field">Monto (DOP)<input id="rel-monto" type="number" min="0.01" step="0.01" required class="input-premium"></label><label class="field">Fecha<input id="rel-fecha" type="date" required min="${esc(p.fecha)}" max="${hoyISO()}" value="${hoyISO()}" class="input-premium"></label><label class="field wide">Pagar desde<select id="rel-cuenta" class="input-premium"><option value="">Solo registrar el egreso (no descontar de una cuenta)</option>${cuentas}</select></label></div><button type="submit" class="ar-primary">Guardar gasto</button></form>`,'max-w-xl');
}
function guardarGasto(e,id){const respaldoOperacion=JSON.stringify(state);
    e.preventDefault();
    const p=buscar(id),concepto=$id('rel-concepto').value.trim(),monto=cents(Number($id('rel-monto').value)),fecha=$id('rel-fecha').value,cid=$id('rel-cuenta').value;
    if(!p||!concepto||!(monto>0)||!fechaBalanceValida(fecha)||fecha<p.fecha)return showToast('Indica concepto, monto y una fecha desde que tienes el activo.','error');
    const eid=uid('EGR-');let cta=null;
    if(cid){
        cta=cuentasBal().find(c=>c.id===cid);
        const mov={id:uid('CTA-MOV-'),tipo:'EGRESO',monto,fecha,concepto:concepto+' · '+p.nombre,refTipo:'gasto de activo',refId:eid,creadoEn:new Date().toISOString()};
        if(!cta||!cuentaMovValido(cta,[mov]))return showToast('Fondos insuficientes en la cuenta en esa fecha (o la fecha es anterior a su apertura).','error');
        cta.movimientos.push(mov);
    }
    state.egresos.push({id:eid,fecha,concepto:concepto+' · '+p.nombre,monto,categoria_gasto:'Gastos operativos',subcategoriaGasto:'Mantenimiento de activos',clasificacionComercial:Comercial.object([]),metodoPago:cta?cta.tipo:'Efectivo',cuentaId:cta?cta.id:null,activoRelacionadoId:p.id});
    if(!persistir()){state.egresos.pop();if(cta)cta.movimientos.pop();return;}
    updateMonthFilterOptions();renderAll();renderActivos();ver(p.id);showToast('Gasto registrado.');
}
const eliminarBase=eliminarEgreso;
eliminarEgreso=function(id){
    const g=(state.egresos||[]).find(e=>e.id===id);
    eliminarBase(id);
    if(!g?.activoRelacionadoId||!g.cuentaId||state.egresos.some(e=>e.id===id))return;
    const c=cuentasBal().find(x=>x.id===g.cuentaId);if(!c)return;
    c.movimientos=(c.movimientos||[]).filter(m=>m.refId!==id);
    if(!persistir()){state=JSON.parse(respaldoOperacion);return false;}renderAll();
};

/* ── Venta (baja en cuentas, modelo del costo) ──
   Resultado = precio − gastos de venta − lo que costó. El valor con depreciación es solo información.
   El dinero recibido es entrada de efectivo, no ingreso por ventas. */
const libros=(a,fecha)=>cents(Number(a.costo)-depAcumulada(a,fecha));
const incluidos=(a,fecha,marcados)=>hijosDe(a.id).filter(h=>!h.venta&&h.fecha<=fecha&&(h.relacion==='mejora'||marcados.includes(h.id)));
const marcadosForm=()=>[...document.querySelectorAll('[data-rel-incluir]:checked')].map(x=>x.value);
const textoResultado=n=>n>0?'Ganancia en venta de activos':n<0?'Pérdida en venta de activos':'Sin ganancia ni pérdida';

function abrirVenta(id){
    const a=buscar(id);if(!a||a.venta||a.gestionDeposit||a.relacion==='mejora')return;
    const hijos=hijosDe(id).filter(h=>!h.venta),sueltos=hijos.filter(h=>h.relacion!=='mejora'),mejoras=hijos.filter(h=>h.relacion==='mejora');
    const cuentas=cuentasBal().map(c=>`<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('');
    const deuda=a.deudaId?(state.balance.pasivos||[]).find(d=>d.id===a.deudaId):null;
    const marcables=sueltos.length?`<div><h4>¿Qué relacionados se van en esta venta?</h4>${sueltos.map(h=>`<label class="ar-check"><input type="checkbox" data-rel-incluir value="${esc(h.id)}"><span>${esc(h.nombre)}</span><span>${rd(valorActivo(h,hoyISO()))}</span></label>`).join('')}<p class="ar-note">Los que no marques quedan como activos independientes.</p></div>`:'';
    abrirModal('Vender · '+a.nombre,`<form onsubmit="ActivosRel.guardarVenta(event,this.dataset.id)" data-id="${esc(id)}" oninput="ActivosRel.resumenVenta(this.dataset.id)" class="ar">${volver(a.principalId||id)}<div class="ar-cols"><div class="ar-panel" style="display:flex;flex-direction:column;gap:14px"><label class="field">¿En cuánto lo vendiste? (DOP)<input id="ven-precio" type="number" min="0" step="0.01" required placeholder="0.00" class="input-premium"></label><div class="ar-fields"><label class="field">Gastos de la venta<input id="ven-gastos" type="number" min="0" step="0.01" required value="0" class="input-premium"></label><label class="field">Fecha de la venta<input id="ven-fecha" type="date" required min="${esc(a.fecha)}" max="${hoyISO()}" value="${hoyISO()}" class="input-premium"></label><label class="field">El dinero entró a<select id="ven-cuenta" class="input-premium">${cuentas}<option value="">No registrar en ninguna cuenta</option></select></label><label class="field">Comprador (opcional)<input id="ven-comprador" maxlength="150" class="input-premium"></label></div>${marcables}${mejoras.length?`<p class="ar-note">Las mejoras se van con él: ${esc(mejoras.map(h=>h.nombre).join(', '))}.</p>`:''}${deuda&&saldoDeuda(deuda)>0?`<p class="ar-note ar-warn">Se financió con ${esc(deuda.nombre)}, que aún debe ${rd(saldoDeuda(deuda))}. La venta no paga la deuda; registra el pago en Pasivos.</p>`:''}</div><aside class="ar-panel ar-result"><div id="ven-resumen" aria-live="polite"></div><button type="submit" id="ven-guardar" class="ar-primary" style="width:100%;margin-top:14px" disabled>Registrar venta</button></aside></div></form>`,'max-w-4xl');
    resumenVenta(id);
}
function calculo(id){
    const a=buscar(id),fecha=$id('ven-fecha').value||hoyISO(),precio=cents(Number($id('ven-precio').value)),gastos=cents(Number($id('ven-gastos').value));
    const grupo=[a,...incluidos(a,fecha,marcadosForm())],valorLibros=cents(sumBy(grupo,x=>libros(x,fecha))),neto=cents(precio-gastos);
    const costo=cents(sumBy(grupo,x=>x.costo));
    return {a,fecha,precio,gastos,neto,grupo,valorLibros,costo,resultado:cents(neto-costo)};
}
function resumenVenta(id){
    const c=calculo(id),sin=$id('ven-precio').value==='',excede=c.gastos>c.precio&&!sin;
    const linea=(l,v)=>`<div class="ar-line"><span>${l}</span><strong>${v}</strong></div>`;
    const clase=sin||!c.resultado?'':c.resultado>0?'ar-gain':'ar-loss';
    $id('ven-resumen').innerHTML=`<small class="ar-sub ${clase}">${sin?'Escribe el precio para ver el resultado':textoResultado(c.resultado)}</small><div class="ar-figure ${clase}">${sin?'—':rd(Math.abs(c.resultado))}</div>`
        +linea('Precio de venta',sin?'—':rd(c.precio))+linea('− Gastos de la venta',rd(c.gastos))+linea('Dinero que recibes',sin?'—':rd(c.neto))+linea('Lo que te costó',rd(c.costo))+linea('Valor hoy con depreciación (informativo)',rd(c.valorLibros))
        +(excede?'<p class="ar-note ar-warn" role="alert">Los gastos no pueden ser mayores que el precio.</p>':`<p class="ar-note">Al registrar: ${c.grupo.length===1?'el activo sale':c.grupo.length+' activos salen'} de tu patrimonio${$id('ven-cuenta').value?' y el dinero entra a la cuenta elegida':''}. Puedes anularlo después.</p>`);
    $id('ven-guardar').disabled=sin||excede;
}
function guardarVenta(e,id){
    e.preventDefault();
    const c=calculo(id),{a,fecha,precio,gastos,neto,grupo,resultado,valorLibros}=c;
    if(!a||a.venta)return;
    if($id('ven-precio').value===''||!(precio>=0)||!(gastos>=0)||gastos>precio||precio>1e12||!fechaBalanceValida(fecha)||grupo.some(x=>fecha<x.fecha))return showToast('Revisa el precio, los gastos (no mayores que el precio) y la fecha.','error');
    if((state.egresos||[]).some(g=>grupo.some(x=>x.id===g.activoRelacionadoId)&&g.fecha>fecha))return showToast('Hay gastos de este activo posteriores a la fecha de venta.','error');
    const antes=JSON.stringify(state),cid=$id('ven-cuenta').value;
    let cta=null;
    if(cid&&neto>0){
        cta=cuentasBal().find(x=>x.id===cid);
        const mov={id:uid('CTA-MOV-'),tipo:'INGRESO',monto:neto,fecha,concepto:'Venta de activo · '+a.nombre,refTipo:'venta de activo',refId:a.id,creadoEn:new Date().toISOString()};
        if(!cta||!cuentaMovValido(cta,[mov]))return showToast('La fecha es anterior a la apertura de la cuenta.','error');
        cta.movimientos.push(mov);
    }
    const ids=grupo.map(x=>x.id),quedan=hijosDe(a.id).filter(h=>!h.venta&&!ids.includes(h.id));
    a.venta={fecha,precio,gastos,neto,valorLibros,resultado,comprador:$id('ven-comprador').value.trim(),cuentaId:cta?cta.id:null,incluidos:ids.slice(1),liberados:quedan.map(h=>({id:h.id,relacion:h.relacion}))};
    for(const h of grupo.slice(1))h.venta={fecha,precio:0,gastos:0,neto:0,valorLibros:libros(h,fecha),resultado:0,incluidoEn:a.id};
    for(const h of quedan){delete h.principalId;delete h.relacion;}
    if(!persistir()){state=JSON.parse(antes);return;}
    cerrarModal();updateMonthFilterOptions();renderAll();renderActivos();showToast('Venta registrada · '+textoResultado(resultado)+(resultado?' '+rd(Math.abs(resultado)):'')+'.');
}
function anularVenta(id){
    const a=buscar(id);if(!a?.venta||a.venta.incluidoEn)return;
    const antes=JSON.stringify(state),v=a.venta;
    if(v.cuentaId){
        const c=cuentasBal().find(x=>x.id===v.cuentaId);
        if(c){
            c.movimientos=c.movimientos.filter(m=>!(m.refId===a.id&&m.refTipo==='venta de activo'));
            if(!cuentaMovValido(c,[])){state=JSON.parse(antes);return showToast('Ese dinero ya se usó en '+c.nombre+'; la cuenta quedaría en negativo.','error');}
        }
    }
    for(const x of [a,...(v.incluidos||[]).map(buscar).filter(Boolean)])delete x.venta;
    for(const l of v.liberados||[]){const h=buscar(l.id);if(h&&!h.principalId&&!h.venta){h.principalId=a.id;h.relacion=l.relacion;}}
    if(!persistir()){state=JSON.parse(antes);return;}
    updateMonthFilterOptions();renderAll();renderActivos();verVendidos();showToast('Venta anulada.','info');
}
/* Los vendidos salen del directorio y de los totales a partir de su fecha de venta. */
const directorioBase=datosDirectorioActivos;
datosDirectorioActivos=function(T,ls,ctas,productos){return directorioBase(T,ls.filter(a=>!vendido(a,T.corte)),ctas,productos);};
const totalesBase=balanceTotales;
balanceTotales=function(corte){
    const T=totalesBase(corte),fuera=lista().filter(a=>a.fecha<=corte&&vendido(a,corte));
    if(fuera.length){T.costo=cents(T.costo-sumBy(fuera,a=>a.costo));T.dep=cents(T.dep-sumBy(fuera,a=>depAcumulada(a,corte)));}
    return T;
};

/* ── Vistas ── */
const conjunto=(p,corte)=>cents([p,...hijosDe(p.id).filter(h=>h.fecha<=corte)].reduce((s,a)=>s+valorActivo(a,corte),0));
const etiqueta=(a,corte)=>a.relacion!=='mejora'?'Relacionado':incluidaDesde(a,corte)?'Mejora · incluida en la tasación':'Mejora';
const boton=(texto,fn,id,cl='secondary-action')=>`<button type="button" class="${cl}" data-id="${esc(id)}" onclick="ActivosRel.${fn}(this.dataset.id)">${texto}</button>`;
const volver=id=>`<div class="ar-top">${boton('← Volver a la ficha','ver',id)}</div>`;
const fechaTxt=f=>String(f).split('-').reverse().join('/');
const kpi=(l,v,cl='',id='')=>`<div class="ar-kpi ${cl}"><small>${l}</small><strong${id?` id="${id}"`:''}>${v}</strong></div>`;

function historial(p,hijos,gastos,corte){
    const ev=[{f:p.fecha,t:'Adquisición',d:(p.origen==='existente'?'Activo existente':p.origen==='financiado'?'Financiado':'Comprado al contado')+({nuevo:' · nuevo',sellado:' · nuevo sin abrir',usado:' · usado'}[p.estadoCompra]||'')+(p.moneda==='USD'?' · '+notaDolarActivo(p):''),m:rd(p.costo)}];
    if(p.depInicial>0)ev.push({f:p.fecha,t:'Depreciación de inicio',d:p.depInicial+'% al estrenarlo',m:'−'+rd(cents(p.costo*p.depInicial/100))});
    for(const h of hijos)ev.push({f:h.fecha,t:h.relacion==='mejora'?'Mejora':'Relacionado',d:h.nombre,m:rd(h.costo)});
    for(const v of (p.valoraciones||[]).filter(v=>v.fecha<=corte))ev.push({f:v.fecha,t:'Tasación',d:'Nuevo valor de mercado',m:rd(v.valor)});
    for(const c of (p.condicionesValor||[]).filter(c=>c.desde<=corte))ev.push({f:c.desde,t:'Comportamiento',d:MODOS_VALOR[c.modo]+(c.tasa?' · '+c.tasa+'% anual':''),m:''});
    for(const g of gastos)ev.push({f:g.fecha,t:'Gasto',d:g.concepto.replace(' · '+p.nombre,''),m:rd(g.monto),gasto:true});
    return `<ol class="ar-time">${ev.sort((a,b)=>b.f.localeCompare(a.f)).map(e=>`<li class="${e.gasto?'money-out':''}"><i aria-hidden="true"></i><span><b>${e.t}</b><br><span class="ar-sub">${fechaTxt(e.f)} · ${esc(e.d)}</span></span><span class="ar-value">${e.m}</span></li>`).join('')}</ol>`;
}
function ver(id){
    const p=buscar(id);if(!p)return;
    const corte=corteBalance(),hijos=hijosDe(p.id).filter(h=>h.fecha<=corte&&!vendido(h,corte)),gastos=gastosDe(p.id).filter(g=>g.fecha<=corte),grupo=[p,...hijos];
    const libres=lista().filter(a=>enlazable(a)&&a.id!==p.id&&!hijosDe(a.id).length),total=conjunto(p,corte);
    const item=a=>{
        const hijo=a!==p,valor=valorActivo(a,corte),parte=total>0?Math.round(valor/total*100):0,absorbida=!!incluidaDesde(a,corte);
        const acciones=[absorbida?'':boton('Valorar','valorar',a.id),hijo&&a.relacion!=='mejora'?boton('Vender','abrirVenta',a.id):'',hijo?boton('Separar','desvincular',a.id):''].join('');
        return `<div class="ar-item ${hijo?'child':''}"><div><b>${esc(a.nombre)}</b><div class="ar-top ar-tag"><span class="ar-chip ${hijo?'':'strong'}">${hijo?etiqueta(a,corte):'Principal'}</span><span class="ar-sub">${esc(a.tipo)} · desde ${fechaTxt(a.fecha)}</span></div></div><div class="ar-value">${rd(valor)}<br><span class="ar-sub">${parte}% del conjunto</span></div><div class="ar-bar" aria-hidden="true"><i style="width:${parte}%"></i></div>${acciones?`<div class="ar-actions">${acciones}</div>`:''}</div>`;
    };
    const vinculo=libres.length?`<div class="ar-top" style="margin-top:14px;align-items:flex-end"><label class="field" style="flex:1">Vincular un activo ya registrado<select id="rel-vincular" class="input-premium">${libres.map(a=>`<option value="${esc(a.id)}">${esc(a.nombre)}</option>`).join('')}</select></label>${boton('Vincular','vincular',id)}</div>`:'';
    abrirModal('Ficha · '+p.nombre,`<div class="ar"><div class="ar-top"><span class="ar-chip">${esc(p.tipo)}</span><span class="ar-sub">Adquirido el ${fechaTxt(p.fecha)} · cifras al ${fechaTxt(corte)}${p.moneda==='USD'?' · comprado en '+notaDolarActivo(p):''}</span></div><div class="ar-kpis">${kpi('Valor del conjunto',rd(total),'main','rel-total')}${kpi('Valor propio del principal',rd(valorActivo(p,corte)))}${kpi('Invertido (costo)',rd(sumBy(grupo,a=>a.costo)))}${kpi('Depreciación acumulada',rd(sumBy(grupo,a=>depAcumulada(a,corte))))}${kpi('Gastado en mantenerlo',rd(sumBy(gastos,g=>g.monto)))}</div><div class="ar-dock"><button type="button" class="secondary-action" data-id="${esc(id)}" onclick="abrirActivo(this.dataset.id,'mejora')">+ Mejora</button><button type="button" class="secondary-action" data-id="${esc(id)}" onclick="abrirActivo(this.dataset.id,'relacionado')">+ Relacionado</button>${boton('+ Gasto','abrirGasto',id)}${boton('Todos los activos','verTodos','')}${boton('Vender activo','abrirVenta',id,'ar-primary ar-push')}</div><div class="ar-cols"><section class="ar-panel"><h4>Composición · ${hijos.length?hijos.length+(hijos.length===1?' relacionado':' relacionados'):'sin relacionados todavía'}</h4>${grupo.map(item).join('')}${vinculo}</section><section class="ar-panel"><h4>Historial</h4>${historial(p,hijos,gastos,corte)}</section></div></div>`,'max-w-5xl');
}
const pestañas=activa=>`<div class="ar-tabs">${[['verTodos','En uso'],['verVendidos','Vendidos']].map(([f,t])=>`<button type="button" class="secondary-action" aria-pressed="${f===activa}" onclick="ActivosRel.${f}()">${t}</button>`).join('')}</div>`;
function filtrar(texto){
    const q=texto.trim().toLocaleLowerCase('es');
    for(const t of document.querySelectorAll('#ar-tabla tbody'))t.hidden=!!q&&!t.textContent.toLocaleLowerCase('es').includes(q);
}
const buscador='<input type="search" class="input-premium ar-push" style="max-width:280px" placeholder="Buscar activo" aria-label="Buscar activo" oninput="ActivosRel.filtrar(this.value)">';
function verTodos(){
    const corte=corteBalance(),visibles=lista().filter(a=>a.fecha<=corte&&!vendido(a,corte));
    // Un relacionado cuyo principal aún no existe al corte se muestra suelto, para no omitirlo.
    const raices=visibles.filter(a=>!a.principalId||!visibles.some(p=>p.id===a.principalId));
    const total=cents(visibles.reduce((s,a)=>s+valorActivo(a,corte),0));
    const fila=(a,hijo)=>`<tr><td style="${hijo?'padding-left:34px':''}">${hijo?'↳ ':''}<b>${esc(a.nombre)}</b></td><td><span class="ar-chip">${hijo?etiqueta(a,corte):esc(a.tipo)}</span></td><td class="money">${rd(a.costo)}</td><td class="money"><b>${rd(valorActivo(a,corte))}</b></td><td class="money">${hijo||a.gestionDeposit?'':boton('Abrir ficha','ver',a.id)}</td></tr>`;
    const cuerpos=raices.map(p=>`<tbody>${fila(p)}${visibles.filter(h=>h.principalId===p.id).map(h=>fila(h,true)).join('')}</tbody>`).join('')||'<tbody><tr><td colspan="5" class="ar-empty">No hay activos al corte.</td></tr></tbody>';
    abrirModal('Todos los activos',`<div class="ar"><div class="ar-top">${pestañas('verTodos')}${buscador}</div><div class="ar-kpis three">${kpi('Valor actual total',rd(total),'main','rel-total')}${kpi('Activos principales',raices.length)}${kpi('Relacionados y mejoras',visibles.length-raices.length)}</div><div class="ar-scroll"><table id="ar-tabla" class="refine-table text-left"><thead><tr><th>Activo</th><th>Tipo</th><th class="money">Costo</th><th class="money">Valor actual</th><th></th></tr></thead>${cuerpos}</table></div></div>`,'max-w-4xl');
}
function verVendidos(){
    const ventas=lista().filter(a=>a.venta&&!a.venta.incluidoEn).sort((a,b)=>b.venta.fecha.localeCompare(a.venta.fecha));
    const neto=cents(sumBy(ventas,a=>a.venta.neto)),res=cents(sumBy(ventas,resultadoVenta));
    const cuerpos=ventas.map(a=>{const v=a.venta,r=resultadoVenta(a),n=(v.incluidos||[]).length;return `<tbody><tr><td><b>${esc(a.nombre)}</b><p class="ar-sub">${esc([fechaTxt(v.fecha),v.comprador,n?'+ '+n+' incluido(s)':''].filter(Boolean).join(' · '))}</p></td><td class="money">${rd(v.neto)}</td><td class="money">${rd(costoVenta(a))}</td><td class="money ${r<0?'ar-loss':'ar-gain'}"><b>${r<0?'− ':''}${rd(Math.abs(r))}</b></td><td class="money"><button type="button" class="secondary-action" data-id="${esc(a.id)}" onclick="ActivosRel.pedirAnular(this)">Anular venta</button></td></tr></tbody>`;}).join('')||'<tbody><tr><td colspan="5" class="ar-empty">Aún no has vendido activos.</td></tr></tbody>';
    abrirModal('Activos vendidos',`<div class="ar"><div class="ar-top">${pestañas('verVendidos')}${buscador}</div><div class="ar-kpis three">${kpi('Dinero recibido',rd(neto),'main')}${kpi('Ventas',ventas.length)}${kpi(res<0?'Pérdida acumulada':'Ganancia acumulada',`<span class="${res<0?'ar-loss':res>0?'ar-gain':''}">${rd(Math.abs(res))}</span>`)}</div><div class="ar-scroll"><table id="ar-tabla" class="refine-table text-left"><thead><tr><th>Activo</th><th class="money">Recibido</th><th class="money">Te costó</th><th class="money">Ganancia / pérdida</th><th></th></tr></thead>${cuerpos}</table></div></div>`,'max-w-4xl');
}
/* Anular pide una segunda pulsación en el mismo botón. */
function pedirAnular(b){
    if(b.dataset.listo)return anularVenta(b.dataset.id);
    b.dataset.listo='1';b.textContent='Confirmar anulación';
    b.addEventListener('blur',()=>{delete b.dataset.listo;b.textContent='Anular venta';},{once:true});
}
function valorar(id){abrirCondicionActivo(id);}

/* ── Directorio ── */
const detalleBase=tablaDetalleActivo;
tablaDetalleActivo=function(g,T){
    const r=detalleBase.apply(this,arguments);
    if(g.nombre==='Inventario'||g.nombre==='Efectivo y cuentas')return r;
    const t=document.createElement('tbody');t.innerHTML=r.body;
    for(const tr of t.querySelectorAll('tr[data-foco]')){
        const a=buscar(tr.dataset.foco);if(!a||a.gestionDeposit)continue;
        const p=principalDe(a),n=hijosDe(a.id).length;
        const nota=p?(a.relacion==='mejora'?'Mejora de ':'Relacionado con ')+p.nombre:n?n+(n===1?' relacionado':' relacionados'):'';
        if(nota)(tr.cells[0].firstElementChild?.lastElementChild||tr.cells[0]).insertAdjacentHTML('beforeend',`<span class="ar-chip ar-tag">${esc(nota)}</span>`);
        const valor=tr.querySelector('td:nth-child(5)'),marca=valor?.querySelector('p');
        if(incluidaDesde(a,T.corte)){
            if(marca){marca.className='text-xs';marca.textContent='Incluida en la tasación';}
        }
        // La plusvalía del principal no incluye lo que ya se invirtió en las mejoras que la tasación absorbió.
        const absorbido=sumBy(hijosDe(a.id).filter(h=>h.fecha<=T.corte&&incluidaDesde(h,T.corte)),h=>cents(h.costo-depAcumulada(h,T.corte)));
        if(absorbido&&marca){
            const plus=cents(valorActivo(a,T.corte)-(a.costo-depAcumulada(a,T.corte))-absorbido);
            marca.className='text-xs '+(plus>=0?'text-emerald-700':'text-rose-600');
            marca.textContent=(plus>=0?'Plusvalía ':'Minusvalía ')+rd(Math.abs(plus));
        }
        // Una sola línea de acciones; valorar, componer y anotar gastos viven en la ficha.
        tr.cells[tr.cells.length-1].innerHTML=`<div class="ar-row">${boton('Abrir ficha','ver',p?p.id:a.id)}${a.relacion==='mejora'||a.venta?'':boton('Vender','abrirVenta',a.id)}</div>`;
    }
    return {...r,body:t.innerHTML};
};
const renderBase=renderActivos;
renderActivos=function(){
    const r=renderBase.apply(this,arguments),titulo=$id('activos-titulo');
    if(titulo&&!$id('rel-todos'))titulo.insertAdjacentHTML('afterend','<button id="rel-todos" type="button" class="secondary-action" onclick="ActivosRel.verTodos()">Ver todos los activos</button><button type="button" class="secondary-action" onclick="ActivosRel.verVendidos()">Vendidos</button>');
    return r;
};

window.ActivosRel={filtrar,pedirAnular,valorar,abrirVenta,resumenVenta,guardarVenta,anularVenta,verVendidos,sync,ver,verTodos,vincular,desvincular,abrirGasto,guardarGasto};
})();
