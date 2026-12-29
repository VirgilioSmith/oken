/* öken · Cierre del día (tienda general): lo vendido, lo que entró y salió de cada cuenta, lo del
   mensajero y lo que quedó pendiente. Solo lee los registros; no cambia ningún saldo. */
window.CierreDia=(()=>{
const dia=f=>String(f||'').slice(0,10);
let elegido='';const contado={};
const fechaVenta=v=>ventaPendiente(v)?'':v.is_agendada?fechaEntregaDe(v):dia(v.fecha);
const cobro=v=>dia(state.resumenEjecutivo?.cobros?.[v.id]?.fecha);
function modelo(d){
    const ventas=(state.ventas||[]).filter(v=>fechaVenta(v)===d);
    const cuentas=cuentasBal().filter(c=>c.fecha<=d).map(c=>{
        const hoy=(c.movimientos||[]).filter(m=>m.fecha===d).map(ctaFirmado);
        return {id:c.id,nombre:c.nombre,efectivo:!/banc/i.test(c.tipo||''),entro:cents(sumBy(hoy.filter(x=>x>0),x=>x)),salio:cents(-sumBy(hoy.filter(x=>x<0),x=>x)),saldo:saldoCuenta(c,d)};
    });
    const entregado=(state.ventas||[]).filter(v=>v.mensajero&&cobro(v)===d);
    const porCobrar=window.Caja?Caja.porCobrar(d):[];
    const egresos=(state.egresos||[]).filter(e=>dia(e.fecha)===d);
    const retiros=(window.Retiros?.lista()||[]).filter(r=>r.fecha===d);
    return {d,ventas,total:cents(sumBy(ventas,v=>v.total)),unidades:sumBy(ventas,v=>sumBy(v.detalle||[],x=>x.cantidad)),cuentas,
        entregado:cents(sumBy(entregado,v=>v.total)),falta:cents(sumBy(porCobrar.filter(v=>v.mensajero),v=>v.total)),
        clientes:cents(sumBy(porCobrar.filter(v=>!v.mensajero),v=>v.total)),egresos,gastado:cents(sumBy(egresos,e=>e.monto)),retiros,retirado:cents(sumBy(retiros,r=>r.monto)),
        pendientes:(state.ventas||[]).filter(v=>v.is_agendada&&ventaPendiente(v)&&dia(v.fecha_entrega)&&dia(v.fecha_entrega)<=d).length};
}
const linea=(t,v,extra='')=>`<div class="cd-linea ${extra}"><span>${t}</span><b>${v}</b></div>`;
function diferencia(c){
    const n=Number(contado[c.id]);if(contado[c.id]===undefined||contado[c.id]===''||!Number.isFinite(n))return '';
    const x=cents(n-c.saldo);return x===0?'<small class="cd-ok">Cuadra</small>':`<small class="cd-mal">${x>0?'Sobran':'Faltan'} ${rd(Math.abs(x))}</small>`;
}
function cuerpo(){
    const m=modelo(elegido),mensajeros=window.Manos?.personas().length||m.entregado||m.falta;
    return `<label class="cd-fecha">Día<input type="date" id="cd-dia" class="input-premium" value="${m.d}" max="${hoyISO()}"></label>
    <div class="cd-total"><small>Vendido</small><strong>${rd(m.total)}</strong><span>${m.ventas.length} ${m.ventas.length===1?'venta':'ventas'} · ${m.unidades} uds.</span></div>
    <section><h4>Cuentas</h4>${m.cuentas.map(c=>`<div class="cd-cuenta"><strong>${esc(c.nombre)}</strong>${linea('Entró',rd(c.entro))}${linea('Salió',rd(c.salio))}${linea('Debe haber',rd(c.saldo),'cd-fuerte')}
        ${c.efectivo&&m.d===hoyISO()?`<label class="cd-contar">Conté<input type="number" inputmode="decimal" min="0" step="0.01" class="input-premium" data-contar="${esc(c.id)}" value="${esc(contado[c.id]??'')}" placeholder="0.00"></label><p data-dif="${esc(c.id)}">${diferencia(c)}</p>`:''}</div>`).join('')||'<p>No hay cuentas.</p>'}</section>
    ${mensajeros?`<section><h4>Mensajero</h4>${linea('Te entregó',rd(m.entregado))}${linea('Te falta recibir',rd(m.falta),m.falta?'cd-fuerte':'')}</section>`:''}
    <section><h4>Egresos del día</h4>${m.egresos.map(e=>linea(esc(e.concepto||e.categoria_gasto),rd(e.monto))).join('')}${linea('Total',rd(m.gastado),'cd-fuerte')}</section>
    ${m.retiros.length?`<section><h4>Retiros del propietario</h4>${m.retiros.map(r=>linea(`<i data-literal>${esc(r.observacion||r.cuenta)}</i>`,rd(r.monto))).join('')}${linea('Total',rd(m.retirado),'cd-fuerte')}<small>Ya están en «Salió»; no son egresos.</small></section>`:''}
    <section><h4>Pendiente</h4>${linea('Clientes por pagar',rd(m.clientes))}${linea('Entregas sin hacer',m.pendientes)}</section>`;
}
const iniciar=()=>{elegido=hoyISO();for(const k in contado)delete contado[k];};
/* Escribir lo contado solo actualiza su diferencia; cambiar el día vuelve a pintar. */
document.addEventListener('input',e=>{
    const t=e.target.closest?.('.cd [data-contar]');if(!t)return;contado[t.dataset.contar]=t.value;
    const c=modelo(elegido).cuentas.find(c=>c.id===t.dataset.contar);if(c)t.closest('.cd').querySelector(`[data-dif="${CSS.escape(c.id)}"]`).innerHTML=diferencia(c);
});
document.addEventListener('change',e=>{if(e.target.id!=='cd-dia'||!e.target.value)return;elegido=e.target.value;e.target.closest('.cd').innerHTML=cuerpo();});
const html=()=>{iniciar();return `<div class="cd">${cuerpo()}</div>`;};
function abrir(){abrirModal('Cierre del día',html(),'max-w-lg');}
if(businessTemplate!=='liquor'){
    const boton='<button type="button" class="secondary-action" data-cierre><i data-lucide="clipboard-check" class="w-4 h-4"></i> Cierre del día</button>';
    $id('view-resumen')?.insertAdjacentHTML('beforeend',`<div class="desk-dock cd-dock"><div class="desk-dock-group">${boton}</div></div>`);
    document.querySelector('button[onclick="abrirHistorialPOS()"]')?.insertAdjacentHTML('beforebegin',boton);
    document.addEventListener('click',e=>{if(e.target.closest('[data-cierre]'))abrir();});
    window.lucide?.createIcons();
}
return {modelo,html,abrir};
})();
