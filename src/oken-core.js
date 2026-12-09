/* Öken 12 · Core
   Capa unificada sobre el motor existente: precisión monetaria en céntimos, sesiones de caja,
   devoluciones parciales, proveedores, integridad de datos, copias automáticas locales,
   Öken Intelligence y Öken Estratega.
   Reglas: no renombra claves de almacenamiento, no reescribe registros históricos salvo por
   una operación explícita del usuario, y distingue siempre dato real, estimación e hipótesis. */
(function(){
'use strict';
const OK_VERSION='14.0.0';
const esc=x=>safe(x);

/* ───────────────────────── 1 · Dinero en céntimos ───────────────────────── */
const C=x=>{const v=n(x);return Math.sign(v)*Math.round(Math.abs(v)*100+1e-6)};
const D=c=>Math.round(c)/100;
const money=x=>mon(D(C(x)));
const OK=window.OkenCore={version:OK_VERSION,C,D};
const PAY_METHODS=['Efectivo','Transferencia','Tarjeta','Contraentrega','Otro'];
const DOP_DENOMINATIONS=[2000,1000,500,200,100,50,25,10,5,1];

/* ───────────────────────── 2 · Esquema y sellos ───────────────────────── */
function ensure(){
 if(!state)return;
 for(const k of ['cajaSesiones','proveedores','estrategias'])if(!Array.isArray(state[k]))state[k]=[];
 if(!state.settings.itbis||typeof state.settings.itbis!=='object')state.settings.itbis={activo:false,tasa:18};
 if(!state.settings.okenLeadDays)state.settings.okenLeadDays=7;
}
OK.ensure=ensure;
function openSession(){ensure();return state?.cajaSesiones?.find(s=>s.estado==='Abierta')||null}
function taxFor(v){
 const cfg=state.settings.itbis;if(!cfg?.activo)return null;
 const rate=Math.max(0,n(cfg.tasa)),goods=C(v.total)-C(v.costoEnvio);
 const tax=Math.round(goods*rate/(100+rate));
 return {tasa:rate,incluido:true,base:D(goods-tax),itbis:D(tax),nota:'ITBIS incluido en el precio de los productos'};
}
const previousChange=change;
change=function(action,kind,id,modifier){
 return previousChange(action,kind,id,function(){
  ensure();
  const known=new Set();for(const v of state.ventas)for(const p of v.pagos||[])known.add(p.id);
  const result=modifier.apply(this,arguments);
  const now=new Date().toISOString(),session=openSession();
  for(const v of state.ventas){
   if(kind==='venta'&&v.id===id&&String(action).startsWith('Venta confirmada')&&!v.ts){
    v.ts=now;if(session)v.cajaSesionId=session.id;
    const tax=taxFor(v);if(tax)v.impuestos=tax;
    for(const d of v.detalle||[]){const p=product(d.productoId);if(p&&n(d.precio)<round(n(p.precio)*(1-n(p.descuentoMax)/100))-.009)d.alertaDescuento=true;if(p&&!('precioLista' in d))d.precioLista=n(p.precio);}
   }
   for(const p of v.pagos||[])if(!known.has(p.id)&&!p.ts){p.ts=now;if(session&&!p.cajaSesionId)p.cajaSesionId=session.id;}
  }
  return result;
 });
};

/* ───────────────────────── 3 · Copias automáticas locales ───────────────────────── */
const SNAP_DB=DBNAME+'__oken_snapshots',SNAP_STORE='snapshots',SNAP_KEEP=14;let snapTimer=null,snapDb=null;
function openSnapDb(){
 if(snapDb)return Promise.resolve(snapDb);
 return new Promise((resolve,reject)=>{if(!('indexedDB' in window)){reject(new Error('IndexedDB no disponible'));return}const r=indexedDB.open(SNAP_DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(SNAP_STORE))r.result.createObjectStore(SNAP_STORE,{keyPath:'day'})};r.onsuccess=()=>{snapDb=r.result;snapDb.onversionchange=()=>{snapDb.close();snapDb=null};resolve(snapDb)};r.onerror=()=>reject(r.error)});
}
function snapTx(mode,fn){return openSnapDb().then(db=>new Promise((resolve,reject)=>{const tx=db.transaction(SNAP_STORE,mode),store=tx.objectStore(SNAP_STORE);let out;Promise.resolve(fn(store,v=>{out=v})).catch(reject);tx.oncomplete=()=>resolve(out);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)}))}
function listSnapshots(){return snapTx('readonly',(store,set)=>{const r=store.getAll();r.onsuccess=()=>set((r.result||[]).map(s=>({day:s.day,savedAt:s.savedAt,revision:s.revision,counts:s.counts})).sort((a,b)=>b.day.localeCompare(a.day)))})}
function getSnapshot(day){return snapTx('readonly',(store,set)=>{const r=store.get(day);r.onsuccess=()=>set(r.result)})}
async function saveSnapshot(){
 if(!state||storageMode!=='indexeddb')return false;
 const copy=deep(state),counts={productos:copy.catalogo.length,ventas:copy.ventas.length,compras:copy.compras.length,clientes:copy.clientes.length};
 await snapTx('readwrite',store=>{store.put({day:today(),savedAt:new Date().toISOString(),revision:n(copy.revision),counts,state:copy});const keys=store.getAllKeys();keys.onsuccess=()=>{const all=(keys.result||[]).sort();for(const k of all.slice(0,Math.max(0,all.length-SNAP_KEEP)))store.delete(k)}});
 try{localStorage.setItem(choraScopedKey('oken.snapshot.last'),new Date().toISOString())}catch(_){}
 return true;
}
OK.saveSnapshot=saveSnapshot;OK.listSnapshots=listSnapshots;
const previousPersist=persist;
persist=async function(){const r=await previousPersist.apply(this,arguments);clearTimeout(snapTimer);snapTimer=setTimeout(()=>saveSnapshot().catch(e=>console.warn('Öken copia automática:',e)),1500);return r};

/* ───────────────────────── 4 · Integridad de datos ───────────────────────── */
function integrity(){
 ensure();
 const checks=[];
 const add=(key,title,area,issues,help)=>checks.push({key,title,area,issues,help,ok:!issues.length});
 const ids=[];
 for(const k of ['catalogo','compras','ventas','egresos','clientes','proveedores','cajaSesiones','stockMovements']){const seen=new Set();for(const x of state[k]||[]){if(seen.has(String(x.id)))ids.push({ref:x.id,detail:k+': identificador repetido'});seen.add(String(x.id))}}
 add('ids','Identificadores únicos','Trazabilidad',ids,'Cada registro debe tener un identificador irrepetible para evitar duplicidades.');
 const totals=[],collected=[],states=[],costs=[],refs=[],negatives=[];
 const lots=new Map(state.compras.map(c=>[c.id,c])),products=new Set(state.catalogo.map(p=>p.id));
 for(const v of state.ventas){
  const det=v.detalle||[];if(v.estado==='Anulada')continue;
  if(det.length&&det.every(d=>'neto' in d)){const expected=det.reduce((a,d)=>a+C(d.neto),0)+C(v.costoEnvio);if(expected!==C(v.total))totals.push({ref:v.id,detail:`Total ${money(v.total)} · líneas + envío ${money(D(expected))} · diferencia ${money(D(C(v.total)-expected))}`})}
  if(Array.isArray(v.pagos)&&('cobrado' in v)){const paid=v.pagos.reduce((a,p)=>a+C(p.monto),0);if(paid!==C(v.cobrado))collected.push({ref:v.id,detail:`Cobrado ${money(v.cobrado)} · pagos ${money(D(paid))}`})}
  if(C(v.cobrado??v.total)>C(v.total))collected.push({ref:v.id,detail:'Cobrado mayor que el total facturado'});
  const due=C(v.total)-C(v.cobrado??v.total),expectedState=C(v.total)===0?null:due<=0?'Pagada':C(v.cobrado??v.total)>0?'Parcialmente pagada':'Pendiente de cobro';
  if(expectedState&&['Pagada','Parcialmente pagada','Pendiente de cobro'].includes(v.estado)&&v.estado!==expectedState)states.push({ref:v.id,detail:`Estado «${v.estado}», según saldo corresponde «${expectedState}»`});
  for(const d of det){
   if(Array.isArray(d.asignaciones)&&d.asignaciones.length){const q=d.asignaciones.reduce((a,x)=>a+n(x.cantidad),0),c=d.asignaciones.reduce((a,x)=>a+C(x.costo),0);if(q!==n(d.cantidad)||c!==C(d.costo_fifo))costs.push({ref:v.id,detail:`${d.nombre||d.productoId}: asignación FIFO ${q} uds / ${money(D(c))} frente a línea ${n(d.cantidad)} uds / ${money(d.costo_fifo)}`});for(const a of d.asignaciones)if(!lots.has(a.loteId))refs.push({ref:v.id,detail:'Lote inexistente '+a.loteId})}
   if(d.productoId&&!products.has(d.productoId))refs.push({ref:v.id,detail:'Producto inexistente '+(d.nombre||d.productoId)});
   if(n(d.cantidad)<0||n(d.neto)<0)negatives.push({ref:v.id,detail:'Línea con valores negativos'});
  }
  if(det.length&&C(v.costo_fifo)!==det.reduce((a,d)=>a+C(d.costo_fifo),0))costs.push({ref:v.id,detail:'Costo FIFO de la venta distinto a la suma de sus líneas'});
 }
 add('totals','Totales de venta = líneas + envío','Precisión monetaria',totals,'Garantiza que lo facturado coincide exactamente con lo vendido.');
 add('collected','Cobros = suma de pagos','Precisión monetaria',collected,'Cada importe cobrado debe estar respaldado por un pago registrado.');
 add('states','Estados de cobro coherentes','Precisión monetaria',states,'El estado de cada factura debe reflejar su saldo real.');
 add('fifo','Costos FIFO trazables','Costos y márgenes',costs,'El costo de cada venta debe coincidir con los lotes que consumió.');
 const lotIssues=[];for(const c of state.compras){if(n(c.cantidad_restante)<0)lotIssues.push({ref:c.id,detail:'Existencia negativa en lote'});if(n(c.cantidad_restante)>n(c.cantidad)+1e-9)lotIssues.push({ref:c.id,detail:'Existencia superior a la cantidad recibida'});if(n(c.costo)<0)lotIssues.push({ref:c.id,detail:'Costo negativo'});if(c.productoId&&!products.has(c.productoId))refs.push({ref:c.id,detail:'Lote asociado a producto inexistente'})}
 add('lots','Lotes de inventario válidos','Inventario',lotIssues,'Ningún lote puede quedar en negativo ni superar lo recibido.');
 add('refs','Integridad referencial','Trazabilidad',refs,'Ventas y lotes deben apuntar a productos y lotes existentes.');
 add('negatives','Importes y cantidades no negativos','Precisión monetaria',negatives.concat(state.egresos.filter(e=>n(e.monto)<0).map(e=>({ref:e.id,detail:'Egreso negativo'}))),'Los importes negativos solo se admiten como reembolsos explícitos.');
 const sess=state.cajaSesiones.filter(s=>s.estado==='Abierta');add('sessions','Una sola caja abierta','Caja',sess.length>1?sess.map(s=>({ref:s.id,detail:'Sesión abierta simultánea'})):[],'Evita dobles aperturas y arqueos ambiguos.');
 return checks;
}
OK.integrity=integrity;

/* ───────────────────────── 5 · Caja: apertura, movimientos y cierre ───────────────────────── */
function sessionSummary(s){
 const pays=[];for(const v of state.ventas)for(const p of v.pagos||[])if(p.cajaSesionId===s.id)pays.push({...p,ventaId:v.id});
 const byMethod={};for(const p of pays){const m=p.metodo||'Otro';byMethod[m]=(byMethod[m]||0)+C(p.monto)}
 const cashSales=pays.filter(p=>(p.metodo||'')==='Efectivo'&&C(p.monto)>0).reduce((a,p)=>a+C(p.monto),0);
 const cashRefunds=pays.filter(p=>(p.metodo||'')==='Efectivo'&&C(p.monto)<0).reduce((a,p)=>a+C(p.monto),0);
 const ins=(s.movimientos||[]).filter(m=>m.tipo==='Ingreso').reduce((a,m)=>a+C(m.monto),0),outs=(s.movimientos||[]).filter(m=>m.tipo==='Retiro').reduce((a,m)=>a+C(m.monto),0);
 const expected=C(s.fondo)+cashSales+cashRefunds+ins-outs;
 const tickets=new Set(state.ventas.filter(v=>v.cajaSesionId===s.id&&v.estado!=='Anulada').map(v=>v.id)).size;
 return {pays,byMethod,cashSales,cashRefunds,ins,outs,expected,tickets,total:pays.reduce((a,p)=>a+C(p.monto),0)};
}
OK.sessionSummary=sessionSummary;
function formOpenSession(){
 if(openSession()){toast('Ya hay una caja abierta',true);return}
 const last=state.cajaSesiones.filter(s=>s.estado==='Cerrada').sort((a,b)=>String(b.cierre).localeCompare(String(a.cierre)))[0];
 modal('Abrir caja',`<form data-ok-form="open-session"><p class="subnote">El fondo inicial es el efectivo disponible al empezar. Las ventas en efectivo se suman automáticamente a esta sesión.</p><div class="formgrid">${input('Fondo inicial RD$','ok-fund','number',last?D(C(last.contado)-C(last.retiroCierre||0)):0,{min:0,step:.01,required:true})}${input('Responsable','ok-operator','text',last?.operador||'',{required:true,placeholder:'Nombre de quien opera'})}</div>${textArea('Nota de apertura','ok-note','')}${footButtons('Abrir caja')}</form>`);
 setTimeout(()=>$('ok-fund')?.select(),40);
}
function formCashMove(){
 const s=openSession();if(!s){toast('Abre la caja primero',true);return}
 modal('Movimiento de efectivo',`<form data-ok-form="cash-move"><div class="formgrid">${select('Tipo','ok-move-type',['Retiro','Ingreso'],'Retiro','')}${input('Importe RD$','ok-move-amount','number','',{min:.01,step:.01,required:true})}</div>${input('Motivo','ok-move-reason','text','',{required:true,placeholder:'Ej.: depósito bancario, cambio, pago menor'})}${footButtons('Registrar movimiento')}</form>`);
}
function formCloseSession(){
 const s=openSession();if(!s){toast('No hay caja abierta',true);return}
 const sum0=sessionSummary(s);
 modal('Cerrar caja · arqueo',`<form data-ok-form="close-session"><div class="ok-close-grid"><div><p class="subnote">Cuenta el efectivo físico. Puedes usar el contador por denominación o escribir el total.</p><div class="ok-denoms">${DOP_DENOMINATIONS.map(d=>`<label><span>RD$ ${d.toLocaleString('es-DO')}</span><input class="input" type="number" min="0" step="1" inputmode="numeric" data-ok-denom="${d}" aria-label="Cantidad de ${d}"></label>`).join('')}</div></div><div class="ok-close-summary"><div class="ok-line"><span>Fondo inicial</span><b>${money(s.fondo)}</b></div><div class="ok-line"><span>Ventas en efectivo</span><b>${money(D(sum0.cashSales))}</b></div><div class="ok-line"><span>Reembolsos en efectivo</span><b>${money(D(sum0.cashRefunds))}</b></div><div class="ok-line"><span>Ingresos manuales</span><b>${money(D(sum0.ins))}</b></div><div class="ok-line"><span>Retiros</span><b>−${money(D(sum0.outs))}</b></div><div class="ok-line ok-strong"><span>Efectivo esperado</span><b id="ok-expected" data-cents="${sum0.expected}">${money(D(sum0.expected))}</b></div>${input('Efectivo contado RD$','ok-counted','number','',{min:0,step:.01,required:true})}<div class="ok-line ok-strong"><span>Diferencia</span><b id="ok-diff">—</b></div>${input('Retiro al cierre RD$ · opcional','ok-close-withdraw','number',0,{min:0,step:.01})}${textArea('Observaciones (obligatorio si hay diferencia)','ok-close-note','')}</div></div>${footButtons('Cerrar caja')}</form>`);
}
function updateCloseDiff(){
 const box=$('ok-diff');if(!box)return;
 const denoms=[...document.querySelectorAll('[data-ok-denom]')];const any=denoms.some(i=>i.value!=='');
 if(any&&document.activeElement?.dataset?.okDenom){$('ok-counted').value=D(denoms.reduce((a,i)=>a+Math.max(0,Math.floor(n(i.value)))*Number(i.dataset.okDenom)*100,0)).toFixed(2)}
 if($('ok-counted').value===''){box.textContent='—';box.className='';return}
 const diff=C(val('ok-counted'))-Number($('ok-expected').dataset.cents);
 box.textContent=(diff>0?'+':'')+money(D(diff))+(diff===0?' · cuadrada':diff>0?' · sobrante':' · faltante');box.className=diff===0?'ok-good':'ok-bad';
}
function cashPanel(){
 ensure();const s=openSession();
 const closed=state.cajaSesiones.filter(x=>x.estado==='Cerrada').sort((a,b)=>String(b.cierre).localeCompare(String(a.cierre)));
 let main;
 if(s){const m=sessionSummary(s);
  main=`<div class="ok-cash-state open"><div><span class="ok-dot"></span><div><small>CAJA ABIERTA</small><strong>${esc(s.operador||'Sin responsable')}</strong><span>Desde ${new Date(s.apertura).toLocaleString('es-DO',{dateStyle:'medium',timeStyle:'short'})}</span></div></div><div class="ok-cash-figures"><div><small>Fondo</small><b>${money(s.fondo)}</b></div><div><small>Cobros de la sesión</small><b>${money(D(m.total))}</b></div><div><small>Tickets</small><b>${m.tickets}</b></div><div><small>Efectivo esperado</small><b>${money(D(m.expected))}</b></div></div><div class="ok-cash-actions"><button type="button" class="btn soft" data-ok="cash-move">Retiro / ingreso</button><button type="button" class="btn primary" data-ok="close-session">Cerrar caja</button></div></div>${Object.keys(m.byMethod).length?`<div class="ok-method-row">${Object.entries(m.byMethod).map(([k,c])=>`<span><small>${esc(k)}</small><b>${money(D(c))}</b></span>`).join('')}</div>`:''}`;
 }else main=`<div class="ok-cash-state"><div><span class="ok-dot off"></span><div><small>CAJA CERRADA</small><strong>Abre la caja para iniciar el turno</strong><span>Las ventas siguen permitidas, pero sin sesión no entran en un arqueo.</span></div></div><div class="ok-cash-actions"><button type="button" class="btn primary" data-ok="open-session">Abrir caja</button></div></div>`;
 const hist=closed.slice(0,6).map(x=>`<tr><td>${new Date(x.apertura).toLocaleDateString('es-DO')}</td><td>${esc(x.operador||'—')}</td><td class="num">${money(x.esperado)}</td><td class="num">${money(x.contado)}</td><td class="num ${C(x.diferencia)===0?'ok-good':'ok-bad'}">${C(x.diferencia)>0?'+':''}${money(x.diferencia)}</td></tr>`).join('');
 return `<section class="ok-panel ok-cash" id="ok-cash-panel" aria-label="Sesión de caja"><header class="ok-panel-head"><div><span class="ok-kicker">TURNO DE CAJA</span><h3>Apertura, movimientos y arqueo</h3></div></header>${main}${hist?`<details class="ok-details"><summary>Últimos cierres (${closed.length})</summary><div class="tablewrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Responsable</th><th>Esperado</th><th>Contado</th><th>Diferencia</th></tr></thead><tbody>${hist}</tbody></table></div></details>`:''}</section>`;
}

/* ───────────────────────── 6 · Devoluciones parciales ───────────────────────── */
function returnable(v){return (v.detalle||[]).map((d,i)=>({i,d,max:n(d.cantidad),traceable:Array.isArray(d.asignaciones)&&d.asignaciones.length>0}))}
function formReturn(id){
 const v=state.ventas.find(x=>x.id===id);if(!v)return;
 if(v.estado==='Anulada'){toast('La venta está anulada',true);return}
 const lines=returnable(v).filter(x=>x.max>0);
 if(!lines.length){toast('No quedan unidades por devolver en esta venta',true);return}
 modal('Devolución · '+v.id.slice(0,16),`<form data-ok-form="return" data-id="${esc(v.id)}"><p class="subnote">Las unidades devueltas regresan a sus lotes FIFO originales. Si el cliente ya pagó más que el nuevo total, se registra el reembolso por el medio indicado.</p><div class="ok-return-lines">${lines.map(x=>`<label class="ok-return-line ${x.traceable?'':'disabled'}"><span><b>${esc(x.d.nombre||product(x.d.productoId)?.nombre||'Artículo')}</b><small>${x.max} vendidas · ${money(D(Math.round(C(x.d.neto)/Math.max(1,x.max))))} c/u${x.traceable?'':' · sin trazabilidad FIFO'}</small></span><input class="input" type="number" min="0" max="${x.max}" step="1" value="0" data-ok-ret="${x.i}" ${x.traceable?'':'disabled'} aria-label="Unidades a devolver"></label>`).join('')}</div><div class="formgrid">${select('Medio del reembolso','ok-ret-method',PAY_METHODS.filter(m=>m!=='Contraentrega'),v.metodoPago&&v.metodoPago!=='Contraentrega'?v.metodoPago:'Efectivo','')}${input('Motivo','ok-ret-reason','text','',{required:true,placeholder:'Defecto, cambio, error de despacho…'})}</div><div class="ok-line ok-strong"><span>Valor devuelto</span><b id="ok-ret-value">${money(0)}</b></div><div class="ok-line"><span>Reembolso estimado</span><b id="ok-ret-refund">${money(0)}</b></div>${footButtons('Registrar devolución')}</form>`);
}
function returnPlan(v,qtys){
 let value=0;const lines=[];
 for(const [i,q] of qtys){const d=v.detalle[i];if(!d)throw Error('Línea inexistente');if(!Number.isInteger(q)||q<0)throw Error('Usa unidades enteras');if(q>n(d.cantidad))throw Error('No puedes devolver más de lo vendido: '+(d.nombre||''));if(!q)continue;
  const lv=q===n(d.cantidad)?C(d.neto):Math.round(C(d.neto)*q/n(d.cantidad));value+=lv;lines.push({i,q,lv})}
 const newTotal=C(v.total)-value,paid=C(v.cobrado??v.total),refund=Math.max(0,paid-newTotal);
 return {value,lines,newTotal,refund};
}
function updateReturnPreview(){
 const form=document.querySelector('[data-ok-form="return"]');if(!form)return;const v=state.ventas.find(x=>x.id===form.dataset.id);if(!v)return;
 try{const plan=returnPlan(v,[...form.querySelectorAll('[data-ok-ret]')].map(i=>[Number(i.dataset.okRet),Math.floor(n(i.value))]));$('ok-ret-value').textContent=money(D(plan.value));$('ok-ret-refund').textContent=money(D(plan.refund))}catch(_){$('ok-ret-value').textContent='—'}
}
async function submitReturn(form){
 const id=form.dataset.id,v0=state.ventas.find(x=>x.id===id);if(!v0)throw Error('Venta no encontrada');
 const qtys=[...form.querySelectorAll('[data-ok-ret]')].map(i=>[Number(i.dataset.okRet),Number(i.value||0)]);
 const reason=val('ok-ret-reason').trim(),method=val('ok-ret-method');if(!reason)throw Error('Indica el motivo de la devolución');
 const plan0=returnPlan(v0,qtys);if(!plan0.lines.length)throw Error('Indica al menos una unidad a devolver');
 const ok=await change('Devolución registrada','venta',id,()=>{
  const v=state.ventas.find(x=>x.id===id);if(!v||v.estado==='Anulada')throw Error('La venta no está activa');
  const plan=returnPlan(v,qtys),rid=uid('DEV'),date=today(),detail=[];let costTotal=0;
  for(const {i,q,lv} of plan.lines){
   const d=v.detalle[i];if(!Array.isArray(d.asignaciones)||!d.asignaciones.length)throw Error('La línea no tiene trazabilidad FIFO: usa un ajuste de inventario');
   let left=q,lineCost=0;
   for(const a of d.asignaciones.slice().reverse()){
    if(left<=0)break;const take=Math.min(n(a.cantidad),left);if(take<=0)continue;
    const lot=state.compras.find(x=>x.id===a.loteId);if(!lot)throw Error('Lote original inexistente: no se puede reponer');
    if(n(lot.cantidad_restante)+take>n(lot.cantidad))throw Error('La reposición superaría la existencia original del lote');
    const piece=take===n(a.cantidad)?C(a.costo):Math.round(C(a.costo)*take/n(a.cantidad));
    lot.cantidad_restante=n(lot.cantidad_restante)+take;a.cantidad=n(a.cantidad)-take;a.costo=D(C(a.costo)-piece);lineCost+=piece;left-=take;
    state.stockMovements.push({id:uid('MOV'),fecha:date,productoId:d.productoId,loteId:lot.id,ventaId:id,devolucionId:rid,tipo:'Devolución de cliente',cantidad:take,costo:D(piece)});
   }
   if(left>0)throw Error('Asignación FIFO insuficiente para devolver '+(d.nombre||''));
   if(d.cantidad_original===undefined)d.cantidad_original=n(d.cantidad);
   d.cantidad=n(d.cantidad)-q;d.neto=D(C(d.neto)-lv);d.costo_fifo=D(C(d.costo_fifo)-lineCost);d.devuelto=n(d.devuelto)+q;costTotal+=lineCost;
   detail.push({productoId:d.productoId,nombre:d.nombre,cantidad:q,valor:D(lv),costo:D(lineCost)});
  }
  if(v.total_original===undefined)v.total_original=n(v.total);
  v.total=D(plan.newTotal);v.costo_fifo=D(C(v.costo_fifo)-costTotal);
  if(!Array.isArray(v.pagos)){v.pagos=[];const prior=C(v.cobrado??v.total_original);if(prior>0)v.pagos.push({id:uid('PAG'),fecha:v.fecha,ts:v.ts||v.fecha+'T12:00:00',monto:D(prior),metodo:v.metodoPago||'Otro',tipo:'Cobro histórico reconstruido',reconstruido:true})}
  if(plan.refund>0){v.pagos.push({id:uid('PAG'),fecha:date,monto:-D(plan.refund),metodo:method,tipo:'Reembolso',devolucionId:rid});}
  v.cobrado=D(C(v.cobrado??v.total_original)-plan.refund);
  const due=C(v.total)-C(v.cobrado);v.estado=C(v.total)===0?'Devuelta':due<=0?'Pagada':C(v.cobrado)>0?'Parcialmente pagada':'Pendiente de cobro';
  if(v.impuestos){const rate=n(v.impuestos.tasa),goods=C(v.total)-C(v.costoEnvio),tax=Math.round(goods*rate/(100+rate));v.impuestos={...v.impuestos,base:D(goods-tax),itbis:D(tax)}}
  if(!Array.isArray(v.devoluciones))v.devoluciones=[];
  v.devoluciones.push({id:rid,fecha:date,ts:new Date().toISOString(),lineas:detail,valor:D(plan.value),costo:D(costTotal),reembolso:D(plan.refund),metodo:method,motivo:reason,cajaSesionId:openSession()?.id||''});
 });
 if(ok)closeModal();
}

/* ───────────────────────── 7 · Proveedores ───────────────────────── */
const normKey=s=>normalizeSearch(s).replace(/\s+/g,' ');
function suppliers(){
 ensure();const map=new Map();
 for(const m of state.proveedores)map.set(normKey(m.nombre),{key:normKey(m.nombre),master:m,name:m.nombre,lots:[],spend:0,products:new Set(),last:''});
 for(const c of state.compras){const name=String(c.proveedor||'').trim();if(!name||c.origen==='Ajuste')continue;const k=normKey(name);const x=map.get(k)||{key:k,master:null,name,lots:[],spend:0,products:new Set(),last:''};x.lots.push(c);x.spend+=C(n(c.cantidad)*n(c.costo));x.products.add(c.productoId);if(String(c.fecha)>x.last)x.last=c.fecha;map.set(k,x)}
 return [...map.values()].map(x=>({...x,productCount:x.products.size,leadDays:n(x.master?.plazo)||n(state.settings.okenLeadDays)||7})).sort((a,b)=>b.spend-a.spend);
}
function costHistory(pid){return state.compras.filter(c=>c.productoId===pid&&c.origen!=='Ajuste'&&n(c.cantidad)>0).sort(byDate)}
function renderProveedores(){
 const list=suppliers(),total=list.reduce((a,x)=>a+x.spend,0),dateRange90=okDateMinus(today(),89);
 const recent=state.compras.filter(c=>c.fecha>=dateRange90&&c.origen!=='Ajuste').reduce((a,c)=>a+C(n(c.cantidad)*n(c.costo)),0);
 const noSupplier=state.compras.filter(c=>!String(c.proveedor||'').trim()&&c.origen!=='Ajuste').length;
 const rows=list.map(x=>{const share=total?100*x.spend/total:0;return `<tr><td><b>${esc(x.name)}</b>${x.master?'':' <span class="ok-chip">Sin ficha</span>'}<small class="ok-sub">${esc(x.master?.contacto||x.master?.telefono||'')}</small></td><td class="num">${x.lots.length}</td><td class="num">${x.productCount}</td><td class="num">${money(D(x.spend))}</td><td class="num">${pct(share)}</td><td>${x.last?dateText(x.last):'—'}</td><td class="num">${x.leadDays} d</td><td><div class="actions"><button type="button" class="act" data-ok="supplier-view" data-key="${esc(x.key)}">Ver</button><button type="button" class="act" data-ok="supplier-edit" data-key="${esc(x.key)}">${x.master?'Editar':'Crear ficha'}</button></div></td></tr>`}).join('');
 $('view-proveedores').innerHTML=`${okHead('ABASTECIMIENTO','Proveedores','Gasto, productos, plazos y evolución de costos por proveedor. Base para negociar con evidencia.',`<button type="button" class="btn primary" data-ok="supplier-edit">＋ Proveedor</button><button type="button" class="btn soft" data-action="open-purchase">Recibir mercancía</button>`)}
 <div class="ok-kpis">${okKpi('Proveedores activos',list.length,'Con compras o ficha')}${okKpi('Compras · 90 días',money(D(recent)),'Lotes recibidos','real')}${okKpi('Concentración',list.length&&total?pct(100*list[0].spend/total):'N/D',list[0]?esc(list[0].name):'Sin compras','real')}${okKpi('Lotes sin proveedor',noSupplier,noSupplier?'Completa el proveedor al recibir':'Todo identificado',noSupplier?'warn':'')}</div>
 <section class="ok-panel"><header class="ok-panel-head"><div><span class="ok-kicker">DIRECTORIO</span><h3>Proveedores y gasto acumulado</h3></div><input class="input ok-filter" type="search" placeholder="Filtrar proveedores" aria-label="Filtrar proveedores" data-ok-filter="#ok-supplier-table"></header><div class="tablewrap"><table class="tbl ok-table" id="ok-supplier-table"><thead><tr><th>Proveedor</th><th>Lotes</th><th>Productos</th><th>Gasto</th><th>Participación</th><th>Última compra</th><th>Plazo</th><th></th></tr></thead><tbody>${rows||tdEmpty(8,'Aún no hay proveedores. Regístralos al recibir mercancía o crea una ficha.')}</tbody></table></div></section>`;
}
function formSupplier(key){
 const x=key?suppliers().find(s=>s.key===key):null,m=x?.master||{};
 modal(x?.master?'Editar proveedor':'Ficha de proveedor',`<form data-ok-form="supplier" data-id="${esc(m.id||'')}"><div class="formgrid">${input('Nombre comercial','ok-sup-name','text',m.nombre||x?.name||'',{required:true})}${input('RNC / Identificación','ok-sup-rnc','text',m.rnc||'')}${input('Contacto','ok-sup-contact','text',m.contacto||'')}${input('Teléfono','ok-sup-phone','tel',m.telefono||'')}${input('Correo','ok-sup-mail','email',m.email||'')}${input('Plazo de entrega · días','ok-sup-lead','number',m.plazo||state.settings.okenLeadDays||7,{min:0,step:1})}${input('Condiciones de pago','ok-sup-terms','text',m.condiciones||'',{placeholder:'Contado, 15 días, 30 días…'})}</div>${textArea('Notas de negociación','ok-sup-notes',m.notas||'')}${footButtons('Guardar proveedor')}</form>`);
}
function viewSupplier(key){
 const x=suppliers().find(s=>s.key===key);if(!x)return;
 const byProduct=[...x.products].map(pid=>{const h=costHistory(pid).filter(c=>normKey(c.proveedor)===key),last=h.at(-1),prev=h.at(-2),p=product(pid);return {name:p?.nombre||pid,units:h.reduce((a,c)=>a+n(c.cantidad),0),last:last?n(last.costo):0,prev:prev?n(prev.costo):null,avg:h.length?h.reduce((a,c)=>a+n(c.cantidad)*n(c.costo),0)/Math.max(1,h.reduce((a,c)=>a+n(c.cantidad),0)):0}});
 modal('Proveedor · '+x.name,`<div class="ok-kpis">${okKpi('Gasto acumulado',money(D(x.spend)),'Lotes recibidos','real')}${okKpi('Lotes',x.lots.length,'Entradas')}${okKpi('Plazo',x.leadDays+' días',x.master?'Según ficha':'Valor por defecto')}</div><div class="tablewrap"><table class="tbl"><thead><tr><th>Producto</th><th>Unidades</th><th>Costo promedio</th><th>Último costo</th><th>Variación</th></tr></thead><tbody>${byProduct.map(r=>{const d=r.prev?100*(r.last-r.prev)/r.prev:null;return `<tr><td>${esc(r.name)}</td><td class="num">${r.units}</td><td class="num">${money(r.avg)}</td><td class="num">${money(r.last)}</td><td class="num ${d===null?'':d>0?'ok-bad':'ok-good'}">${d===null?'—':(d>0?'+':'')+pct(d)}</td></tr>`}).join('')||tdEmpty(5,'Sin productos')}</tbody></table></div>${x.master?.notas?`<p class="subnote">${esc(x.master.notas)}</p>`:''}<div class="formfoot"><button type="button" class="btn soft" data-close="1">Cerrar</button><button type="button" class="btn primary" data-ok="supplier-edit" data-key="${esc(x.key)}">${x.master?'Editar ficha':'Crear ficha'}</button></div>`);
}

/* ───────────────────────── 8 · Öken Intelligence ───────────────────────── */
function okDateMinus(d,k){const x=new Date(d+'T12:00:00');x.setDate(x.getDate()-k);return isoDate(x.getFullYear(),x.getMonth(),x.getDate())}
function okDays(a,b){return Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/864e5)}
const NATURE={real:['Dato real','Calculado directamente de tus registros'],estimate:['Estimación','Proyección estadística sobre tus registros; puede variar'],hypothesis:['Hipótesis','Escenario supuesto; requiere validación']};
const natureTag=k=>`<span class="ok-nature ${k}" title="${esc(NATURE[k][1])}">${esc(NATURE[k][0])}</span>`;
function saleMoments(){
 const audit=new Map();for(const a of state.audit||[])if(a.type==='venta'&&String(a.action).startsWith('Venta confirmada'))audit.set(a.ref,a.fecha);
 return v=>{const t=v.ts||audit.get(v.id);if(!t)return null;const d=new Date(t);if(isNaN(d))return null;const local=isoDate(d.getFullYear(),d.getMonth(),d.getDate());return local===v.fecha?d:null};
}
function analyze(){
 ensure();
 const now=today(),d30=okDateMinus(now,29),d60=okDateMinus(now,59),d90=okDateMinus(now,89);
 const all=activeSales(),s90=all.filter(v=>v.fecha>=d90&&v.fecha<=now),s30=s90.filter(v=>v.fecha>=d30),sPrev30=s90.filter(v=>v.fecha>=d60&&v.fecha<d30);
 const rev=a=>a.reduce((t,v)=>t+C(saleRevenue(v)),0),cogs=a=>a.reduce((t,v)=>t+C(v.costo_fifo),0);
 const r30=rev(s30),rp30=rev(sPrev30),c30=cogs(s30),cp30=cogs(sPrev30);
 const m30=r30?100*(r30-c30)/r30:NaN,mp30=rp30?100*(rp30-cp30)/rp30:NaN;
 // Productos
 const P=new Map();const pget=id=>{let x=P.get(id);if(!x){const p=product(id);x={id,name:p?.nombre||'Artículo',cat:p?.categoria||'Sin categoría',price:n(p?.precio),u30:0,u90:0,up30:0,r30:0,rp30:0,r90:0,c90:0,c30:0,cp30:0,last:'',first90:'',disc:0};P.set(id,x)}return x};
 for(const v of all)for(const d of v.detalle||[]){const x=pget(d.productoId);if(v.fecha>x.last)x.last=v.fecha;if(v.fecha<d90)continue;if(!x.first90||v.fecha<x.first90)x.first90=v.fecha;const q=n(d.cantidad),r=C(d.neto??n(d.precio)*q),c=C(d.costo_fifo);x.u90+=q;x.r90+=r;x.c90+=c;if(v.fecha>=d30){x.u30+=q;x.r30+=r;x.c30+=c}else if(v.fecha>=d60){x.up30+=q;x.rp30+=r;x.cp30+=c}if(d.alertaDescuento)x.disc++}
 for(const p of state.catalogo)pget(p.id);
 const sup=suppliers(),leadOf=pid=>{const lot=costHistory(pid).at(-1);const s=lot&&sup.find(x=>x.key===normKey(lot.proveedor||''));return s?s.leadDays:n(state.settings.okenLeadDays)||7};
 const products=[...P.values()].map(x=>{const p=product(x.id),qty=p?stock(x.id):0,lotsArr=state.compras.filter(c=>c.productoId===x.id),value=lotsArr.reduce((a,c)=>a+C(n(c.cantidad_restante)*n(c.costo)),0);/* Ritmo de demanda: con existencias, últimos 30 días; agotado, ritmo del período en que sí hubo ventas (evita subestimar la demanda perdida). */const vel=qty<=0&&x.u90>0?x.u90/Math.max(7,okDays(x.first90,x.last)+1):x.u30>0?x.u30/30:x.u90/90;const hist=costHistory(x.id),lastCost=hist.at(-1)?n(hist.at(-1).costo):n(p?.costo),prevCost=hist.at(-2)?n(hist.at(-2).costo):null;return {...x,active:p?.activo!==false&&!!p,qty,value,vel,cover:vel>0?qty/vel:Infinity,profit90:x.r90-x.c90,margin90:x.r90?100*(x.r90-x.c90)/x.r90:NaN,margin30:x.r30?100*(x.r30-x.c30)/x.r30:NaN,marginP30:x.rp30?100*(x.rp30-x.cp30)/x.rp30:NaN,lastCost,prevCost,lead:leadOf(x.id),min:n(p?.minStock),supplier:hist.at(-1)?.proveedor||''}});
 // Clientes
 const custMap=new Map();for(const v of all){const k=v.clienteId||'';if(!k)continue;const c=custMap.get(k)||{id:k,name:v.cliente||state.clientes.find(x=>x.id===k)?.nombre||'Cliente',dates:[],rev:0,rev90:0};c.dates.push(v.fecha);c.rev+=C(saleRevenue(v));if(v.fecha>=d90)c.rev90+=C(saleRevenue(v));custMap.set(k,c)}
 const customers=[...custMap.values()].map(c=>{const ds=[...new Set(c.dates)].sort();const gaps=ds.slice(1).map((d,i)=>okDays(ds[i],d));const avgGap=gaps.length?gaps.reduce((a,b)=>a+b,0)/gaps.length:null;const since=okDays(ds.at(-1),now);return {...c,orders:c.dates.length,last:ds.at(-1),avgGap,since,atRisk:c.dates.length>=2&&avgGap!==null&&since>Math.max(30,2*avgGap)}});
 // Horarios
 const moment=saleMoments(),hours=Array(24).fill(0),hourCount=Array(24).fill(0),week=Array(7).fill(0);let timed=0;
 for(const v of s90){const r=C(saleRevenue(v));week[new Date(v.fecha+'T12:00:00').getDay()]+=r;const t=moment(v);if(t){timed++;hours[t.getHours()]+=r;hourCount[t.getHours()]++}}
 // Serie diaria y semanal
 const daily=new Map();for(const v of s90)daily.set(v.fecha,(daily.get(v.fecha)||0)+C(saleRevenue(v)));
 const days90=[];for(let i=89;i>=0;i--){const k=okDateMinus(now,i);days90.push({k,r:daily.get(k)||0})}
 const weeks=Array.from({length:12},(_,w)=>days90.slice(6+w*7,13+w*7).reduce((a,x)=>a+x.r,0));
 const slope=(()=>{const ys=weeks,nn=ys.length,mx=(nn-1)/2,my=ys.reduce((a,b)=>a+b,0)/nn;let num=0,den=0;ys.forEach((y,i)=>{num+=(i-mx)*(y-my);den+=(i-mx)**2});return {slope:den?num/den:0,mean:my}})();
 // Proyección de cierre de mes
 const monthStartK=now.slice(0,8)+'01',mtd=all.filter(v=>v.fecha>=monthStartK&&v.fecha<=now).reduce((a,v)=>a+C(saleRevenue(v)),0);
 const last28=days90.slice(-28).map(x=>x.r),avg28=last28.reduce((a,b)=>a+b,0)/28,sd28=Math.sqrt(last28.reduce((a,b)=>a+(b-avg28)**2,0)/27||0);
 const dNow=new Date(now+'T12:00:00'),remaining=lastDay(dNow.getFullYear(),dNow.getMonth())-dNow.getDate();
 const projection={mtd,expected:mtd+avg28*remaining,low:Math.max(mtd,mtd+avg28*remaining-1.64*sd28*Math.sqrt(remaining)),high:mtd+avg28*remaining+1.64*sd28*Math.sqrt(remaining),remaining,basis:days90.slice(-28).filter(x=>x.r>0).length};
 const goal=state.metas?.find(m=>m.periodo===monthKey(now)&&m.tipo==='global');
 const unpaid=all.map(v=>({v,due:C(v.total)-C(v.cobrado??v.total),age:okDays(v.fecha,now)})).filter(x=>x.due>0);
 const integrityChecks=integrity();
 const closedSessions=state.cajaSesiones.filter(s=>s.estado==='Cerrada'&&s.cierre>=d90+'T');
 const cancelled=state.ventas.filter(v=>v.estado==='Anulada'&&v.fecha>=d90).length;
 return {now,d30,d90,all,s90,s30,sPrev30,r30,rp30,c30,cp30,m30,mp30,products,customers,hours,hourCount,week,timed,days90,weeks,slope,projection,goal,unpaid,integrityChecks,closedSessions,cancelled};
}
OK.analyze=analyze;
function findings(A){
 const F=[],add=f=>F.push(f);
 const sold=A.products.filter(p=>p.u90>0),avgMargin=A.r30&&Number.isFinite(A.m30)?A.m30:(()=>{const r=sold.reduce((a,p)=>a+p.r90,0),c=sold.reduce((a,p)=>a+p.c90,0);return r?100*(r-c)/r:NaN})();
 // Rentabilidad
 const byProfit=sold.filter(p=>p.profit90>0).sort((a,b)=>b.profit90-a.profit90);
 if(byProfit.length){const totalProfit=sold.reduce((a,p)=>a+Math.max(0,p.profit90),0),top=byProfit.slice(0,3),share=totalProfit?100*top.reduce((a,p)=>a+p.profit90,0)/totalProfit:0;add({key:'profit-top',area:'Rentabilidad',sev:'info',nature:'real',title:`${top.length===1?'Un producto concentra':'Tres productos concentran'} el ${pct(share)} de la ganancia bruta`,text:top.map(p=>`${p.name}: ${money(D(p.profit90))} (${pct(p.margin90)} de margen)`).join(' · '),evidence:[`Ventana: últimos 90 días`,`${sold.length} productos con ventas`],route:'analitica',data:{top:top.map(p=>p.id)}})}
 const loss=sold.filter(p=>p.r90>0&&p.profit90<0);
 if(loss.length)add({key:'profit-negative',area:'Rentabilidad',sev:'alta',nature:'real',title:`${loss.length} ${loss.length===1?'producto se vende':'productos se venden'} por debajo de su costo`,text:loss.slice(0,4).map(p=>`${p.name}: pérdida de ${money(D(-p.profit90))}`).join(' · '),evidence:['Costo FIFO real de los lotes consumidos frente al precio cobrado'],route:'catalogo',data:{ids:loss.map(p=>p.id)}});
 // Margen
 if(Number.isFinite(A.m30)&&Number.isFinite(A.mp30)&&Math.abs(A.m30-A.mp30)>=2)add({key:'margin-shift',area:'Márgenes',sev:A.m30<A.mp30?'media':'info',nature:'real',title:`El margen bruto ${A.m30<A.mp30?'bajó':'subió'} ${Math.abs(A.m30-A.mp30).toFixed(1)} puntos`,text:`${pct(A.mp30)} en los 30 días previos frente a ${pct(A.m30)} en los últimos 30 días.`,evidence:[`Ventas 30 d: ${money(D(A.r30))}`,`Costo FIFO 30 d: ${money(D(A.c30))}`],route:'analitica'});
 const squeezed=sold.filter(p=>p.u30>=2&&Number.isFinite(p.margin30)&&Number.isFinite(p.marginP30)&&p.margin30<=p.marginP30-5).sort((a,b)=>(a.margin30-a.marginP30)-(b.margin30-b.marginP30));
 if(squeezed.length)add({key:'margin-product',area:'Márgenes',sev:'media',nature:'real',title:`${squeezed.length} ${squeezed.length===1?'producto perdió':'productos perdieron'} margen este mes`,text:squeezed.slice(0,4).map(p=>`${p.name}: ${pct(p.marginP30)} → ${pct(p.margin30)}`).join(' · '),evidence:['Comparación de los últimos 30 días frente a los 30 anteriores'],route:'catalogo',data:{ids:squeezed.map(p=>p.id)}});
 const costUp=A.products.filter(p=>p.prevCost&&p.lastCost>p.prevCost*1.05);
 if(costUp.length)add({key:'cost-up',area:'Márgenes',sev:'media',nature:'real',title:`El costo de compra subió en ${costUp.length} ${costUp.length===1?'producto':'productos'}`,text:costUp.slice(0,4).map(p=>`${p.name}: ${money(p.prevCost)} → ${money(p.lastCost)} (+${pct(100*(p.lastCost-p.prevCost)/p.prevCost)})`).join(' · '),evidence:['Últimos dos lotes recibidos de cada producto'],route:'proveedores',data:{ids:costUp.map(p=>p.id)}});
 // Tendencia
 if(A.rp30>0||A.r30>0){const d=A.rp30?100*(A.r30-A.rp30)/A.rp30:null;add({key:'trend',area:'Tendencias',sev:d!==null&&d<=-15?'media':'info',nature:'real',title:d===null?'Primeras ventas registradas en los últimos 30 días':`Ventas ${d>=0?'en alza':'a la baja'}: ${d>=0?'+':''}${pct(d)} frente a los 30 días previos`,text:`Últimos 30 días ${money(D(A.r30))} · previos ${money(D(A.rp30))}. Pendiente semanal (12 semanas): ${A.slope.slope>=0?'+':''}${money(D(A.slope.slope))} por semana.`,evidence:[`${A.s30.length} ventas recientes`,`${A.sPrev30.length} ventas en el período comparado`],route:'analitica'})}
 // Horarios
 if(A.timed>=8){const total=A.hours.reduce((a,b)=>a+b,0);let best=0,bh=0;for(let h=0;h<24;h++){const w=A.hours[h]+A.hours[(h+1)%24];if(w>best){best=w;bh=h}}add({key:'peak-hours',area:'Horarios',sev:'info',nature:'real',title:`Tu franja más fuerte es ${String(bh).padStart(2,'0')}:00–${String((bh+2)%24).padStart(2,'0')}:00`,text:`Concentra el ${pct(total?100*best/total:0)} de las ventas con hora registrada.`,evidence:[`${A.timed} ventas con hora registrada (${pct(100*A.timed/Math.max(1,A.s90.length))} del total de 90 días)`],route:'intelligence',data:{hour:bh}})}
 const wd=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'],wTot=A.week.reduce((a,b)=>a+b,0);
 if(A.s90.length>=10&&wTot>0){const max=A.week.indexOf(Math.max(...A.week)),min=A.week.indexOf(Math.min(...A.week));add({key:'peak-days',area:'Horarios',sev:'info',nature:'real',title:`El ${wd[max]} es tu día más fuerte; el ${wd[min]}, el más débil`,text:`${wd[max]}: ${pct(100*A.week[max]/wTot)} de la venta · ${wd[min]}: ${pct(100*A.week[min]/wTot)}.`,evidence:['Ventas de los últimos 90 días por día de la semana'],route:'intelligence',data:{best:max,worst:min}})}
 // Clientes
 const risk=A.customers.filter(c=>c.atRisk).sort((a,b)=>b.rev-a.rev);
 if(risk.length)add({key:'customers-risk',area:'Clientes',sev:'media',nature:'estimate',title:`${risk.length} ${risk.length===1?'cliente recurrente dejó':'clientes recurrentes dejaron'} de comprar a su ritmo habitual`,text:risk.slice(0,4).map(c=>`${c.name}: ${c.since} días sin comprar (habitual cada ${Math.round(c.avgGap)} d)`).join(' · '),evidence:['Intervalo medio entre compras de cada cliente'],route:'crm',data:{ids:risk.map(c=>c.id)}});
 const r90=A.s90.reduce((a,v)=>a+C(saleRevenue(v)),0),topC=A.customers.slice().sort((a,b)=>b.rev90-a.rev90)[0];
 if(topC&&r90>0&&topC.rev90/r90>=.35)add({key:'customers-concentration',area:'Clientes',sev:'media',nature:'real',title:`${topC.name} representa el ${pct(100*topC.rev90/r90)} de tus ventas`,text:'Una dependencia alta de un cliente aumenta el riesgo comercial.',evidence:['Ventas de los últimos 90 días'],route:'crm',data:{id:topC.id}});
 const recurrent=A.customers.filter(c=>c.orders>1).length;
 if(A.customers.length>=3)add({key:'customers-base',area:'Clientes',sev:'info',nature:'real',title:`${recurrent} de ${A.customers.length} clientes identificados repiten compra`,text:`Tasa de recompra ${pct(100*recurrent/A.customers.length)}. Las ventas a consumidor final no se cuentan como clientes identificados.`,evidence:['Historial completo de ventas con cliente asignado'],route:'crm'});
 // Inventario
 const slow=A.products.filter(p=>p.active&&p.qty>0&&(!p.last||okDays(p.last,A.now)>60||p.cover>120)).sort((a,b)=>b.value-a.value);
 if(slow.length){const cap=slow.reduce((a,p)=>a+p.value,0);add({key:'slow',area:'Inventario',sev:cap>0?'media':'baja',nature:'real',title:`${money(D(cap))} inmovilizados en ${slow.length} ${slow.length===1?'producto':'productos'} de baja rotación`,text:slow.slice(0,4).map(p=>`${p.name}: ${p.qty} uds · ${p.last?okDays(p.last,A.now)+' días sin venta':'nunca vendido'}`).join(' · '),evidence:['Sin ventas en 60 días o más de 120 días de cobertura'],route:'inventario',data:{ids:slow.map(p=>p.id)}})}
 const out=A.products.filter(p=>p.active&&p.qty<=0&&p.u90>0).sort((a,b)=>(b.r90-b.c90)-(a.r90-a.c90)),risky=A.products.filter(p=>p.active&&p.qty>0&&p.vel>0&&p.cover<=p.lead+7).sort((a,b)=>a.cover-b.cover);
 if(out.length)add({key:'stockout',area:'Inventario',sev:'alta',nature:'real',title:`${out.length} ${out.length===1?'producto con demanda está agotado':'productos con demanda están agotados'}`,text:out.slice(0,4).map(p=>`${p.name}: ${p.u90} uds vendidas en 90 días, sin existencias desde ${p.last?dateText(p.last):'—'}`).join(' · '),evidence:['Existencia actual en cero','Ventas en los últimos 90 días'],route:'compras',data:{ids:out.map(p=>p.id)}});
 if(risky.length)add({key:'stock-risk',area:'Inventario',sev:risky.some(p=>p.cover<=p.lead)?'alta':'media',nature:'estimate',title:`${risky.length} ${risky.length===1?'producto podría agotarse':'productos podrían agotarse'} antes de reponer`,text:risky.slice(0,4).map(p=>`${p.name}: ~${Math.max(0,Math.floor(p.cover))} días de cobertura (plazo ${p.lead} d)`).join(' · '),evidence:['Ritmo de venta de los últimos 30 días','Plazo de entrega del proveedor'],route:'compras',data:{ids:risky.map(p=>p.id)}});
 // Anomalías
 const bad=A.integrityChecks.filter(c=>!c.ok);
 if(bad.length)add({key:'integrity',area:'Anomalías',sev:'alta',nature:'real',title:`${bad.reduce((a,c)=>a+c.issues.length,0)} inconsistencias de datos detectadas`,text:bad.map(c=>`${c.title}: ${c.issues.length}`).join(' · '),evidence:['Verificación automática de integridad'],route:'integridad'});
 const active=A.days90.filter(x=>x.r>0);if(active.length>=14){const mean=active.reduce((a,x)=>a+x.r,0)/active.length,sd=Math.sqrt(active.reduce((a,x)=>a+(x.r-mean)**2,0)/(active.length-1));const spikes=active.filter(x=>sd>0&&Math.abs(x.r-mean)/sd>=2.5);if(spikes.length)add({key:'day-outlier',area:'Anomalías',sev:'baja',nature:'estimate',title:`${spikes.length} ${spikes.length===1?'día atípico':'días atípicos'} en ventas`,text:spikes.slice(0,4).map(x=>`${dateText(x.k)}: ${money(D(x.r))} (media ${money(D(mean))})`).join(' · '),evidence:['Desviación de más de 2,5 veces la variación habitual'],route:'ventas'})}
 const diffs=A.closedSessions.filter(s=>C(s.diferencia)!==0);if(diffs.length)add({key:'cash-diff',area:'Anomalías',sev:diffs.some(s=>Math.abs(C(s.diferencia))>=50000)?'alta':'media',nature:'real',title:`${diffs.length} ${diffs.length===1?'cierre de caja':'cierres de caja'} con diferencia`,text:diffs.slice(0,4).map(s=>`${new Date(s.apertura).toLocaleDateString('es-DO')} · ${esc(s.operador||'')}: ${C(s.diferencia)>0?'+':''}${money(s.diferencia)}`).join(' · '),evidence:['Arqueos de los últimos 90 días'],route:'caja'});
 const discounted=A.products.filter(p=>p.disc>0);if(discounted.length)add({key:'discount',area:'Anomalías',sev:'media',nature:'real',title:'Ventas con descuento superior al máximo permitido',text:discounted.slice(0,4).map(p=>`${p.name}: ${p.disc} ${p.disc===1?'línea':'líneas'}`).join(' · '),evidence:['Precio cobrado frente a precio de lista y descuento máximo'],route:'ventas'});
 if(A.cancelled>=3&&A.cancelled/Math.max(1,A.s90.length+A.cancelled)>=.08)add({key:'cancel-rate',area:'Anomalías',sev:'media',nature:'real',title:`Tasa de anulación elevada: ${pct(100*A.cancelled/(A.s90.length+A.cancelled))}`,text:`${A.cancelled} ventas anuladas en 90 días.`,evidence:['Ventas anuladas frente a confirmadas'],route:'ventas'});
 // Cobranza
 const old=A.unpaid.filter(x=>x.age>30);if(old.length)add({key:'receivables',area:'Finanzas',sev:'media',nature:'real',title:`${money(D(old.reduce((a,x)=>a+x.due,0)))} por cobrar con más de 30 días`,text:`${old.length} ${old.length===1?'factura':'facturas'} vencidas según la fecha de venta.`,evidence:['Saldo pendiente de cada factura'],route:'caja'});
 // Crecimiento
 const cats=new Map();for(const p of sold){const c=cats.get(p.cat)||{cat:p.cat,r30:0,rp30:0,r90:0,c90:0};c.r30+=p.r30;c.rp30+=p.rp30;c.r90+=p.r90;c.c90+=p.c90;cats.set(p.cat,c)}
 const growing=[...cats.values()].filter(c=>c.rp30>0&&c.r30>=c.rp30*1.2&&c.r90>0&&100*(c.r90-c.c90)/c.r90>=(Number.isFinite(avgMargin)?avgMargin:0));
 if(growing.length)add({key:'growth-cat',area:'Crecimiento',sev:'info',nature:'real',title:`${growing.map(c=>c.cat).slice(0,3).join(', ')} ${growing.length===1?'crece':'crecen'} con buen margen`,text:growing.slice(0,3).map(c=>`${c.cat}: +${pct(100*(c.r30-c.rp30)/c.rp30)} en 30 días, margen ${pct(100*(c.r90-c.c90)/c.r90)}`).join(' · '),evidence:['Comparación de 30 días y margen de 90 días'],route:'analitica',data:{cats:growing.map(c=>c.cat)}});
 // Proyección
 if(A.projection.basis>=7){const g=n(A.goal?.objetivo);add({key:'projection',area:'Proyecciones',sev:g&&A.projection.expected<C(g)*.95?'media':'info',nature:'estimate',title:`Cierre de mes proyectado: ${money(D(A.projection.expected))}`,text:`Rango probable ${money(D(A.projection.low))} – ${money(D(A.projection.high))}. Acumulado del mes ${money(D(A.projection.mtd))}; faltan ${A.projection.remaining} días.${g?` Meta: ${money(g)} (${pct(100*A.projection.expected/C(g))} proyectado).`:''}`,evidence:['Promedio diario de los últimos 28 días','Intervalo aproximado del 90 %'],route:'metas'})}
 const order={alta:0,media:1,baja:2,info:3};return F.sort((a,b)=>order[a.sev]-order[b.sev]);
}
OK.findings=()=>findings(analyze());

/* ───────────────────────── 9 · Öken Estratega ───────────────────────── */
function strategies(A,F){
 const S=[],byKey=Object.fromEntries(F.map(f=>[f.key,f])),pid=id=>A.products.find(p=>p.id===id),wd=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
 const push=s=>S.push({...s,score:{Alta:3,Media:2,Baja:1}[s.priority]*1e12+Math.max(0,s.impactValue||0)});
 if(byKey.stockout||byKey['stock-risk']){const ids=[...(byKey.stockout?.data.ids||[]),...(byKey['stock-risk']?.data.ids||[])].slice(0,5);const items=ids.map(pid).filter(Boolean);const lost=items.reduce((a,p)=>a+Math.max(0,p.vel*Math.max(0,p.lead-Math.max(0,p.cover)))*(p.u30?(p.r30-p.c30)/p.u30:p.u90?(p.r90-p.c90)/p.u90:0),0);
  push({key:'restock:'+ids.join(','),type:'Reposición preventiva',title:'Reponer antes de quedarte sin existencias',priority:byKey.stockout?'Alta':'Media',situation:(byKey.stockout||byKey['stock-risk']).title,opportunity:'Evitar ventas perdidas en productos con demanda comprobada.',evidence:items.map(p=>`${p.name}: ${p.qty} uds, vende ${p.vel.toFixed(1)}/día, plazo ${p.lead} d`),action:'Emitir hoy una orden de compra por: '+items.map(p=>`${p.name} ${Math.max(1,Math.ceil(p.vel*(p.lead+14)-p.qty))} uds`).join('; ')+'.',impact:`Margen protegido estimado: ${money(D(lost))} durante el plazo de reposición.`,impactValue:lost,impactNature:'estimate',timing:'Inmediato: antes de que la cobertura sea menor que el plazo de entrega.',alternatives:['Comprar a un proveedor alterno con menor plazo','Limitar unidades por cliente mientras llega el lote','Ofrecer un sustituto con existencias'],tracking:{metric:'stock:'+ids[0],label:'Existencias de '+(items[0]?.name||'producto'),target:'Cobertura ≥ plazo + 14 días'},route:'compras'})}
 if(byKey['cost-up']){const items=byKey['cost-up'].data.ids.map(pid).filter(Boolean),spend=items.reduce((a,p)=>a+p.u90*p.lastCost*100*4,0);const bySup={};for(const p of items)if(p.supplier)bySup[p.supplier]=(bySup[p.supplier]||0)+1;const sup=Object.keys(bySup)[0]||'tu proveedor';
  push({key:'negotiate:'+items.map(p=>p.id).join(','),type:'Negociación con proveedores',title:`Negociar costos con ${sup}`,priority:'Media',situation:byKey['cost-up'].title,opportunity:'Recuperar margen negociando precio o volumen antes del próximo pedido.',evidence:byKey['cost-up'].text.split(' · '),action:`Solicitar a ${sup} un precio por volumen o condiciones de pago con el histórico de compras como respaldo; comparar con al menos una cotización alterna.`,impact:`Cada 3 % de descuento equivale a ~${money(D(spend*.03))} al año, si se mantiene el volumen actual.`,impactValue:spend*.03,impactNature:'hypothesis',timing:'Antes de la próxima orden de compra.',alternatives:['Trasladar parte del aumento al precio de venta','Consolidar pedidos para obtener descuento por volumen','Buscar un proveedor alterno'],tracking:{metric:'cost:'+items[0].id,label:'Último costo de '+items[0].name,target:'Volver al costo anterior: '+money(items[0].prevCost)},route:'proveedores'})}
 const lowMarginHigh=A.products.filter(p=>p.u30>=5&&Number.isFinite(p.margin30)&&Number.isFinite(A.m30)&&p.margin30<A.m30-8&&p.margin30>=0).sort((a,b)=>b.u30-a.u30)[0];
 if(lowMarginHigh){const gain=lowMarginHigh.r30*.03*12;push({key:'price:'+lowMarginHigh.id,type:'Optimización de precios',title:`Probar un ajuste de precio en ${lowMarginHigh.name}`,priority:'Media',situation:`${lowMarginHigh.name} vende ${lowMarginHigh.u30} uds/mes con margen ${pct(lowMarginHigh.margin30)}, por debajo de tu promedio (${pct(A.m30)}).`,opportunity:'Un producto de alta rotación y bajo margen suele tolerar ajustes pequeños de precio.',evidence:[`Ventas 30 d: ${money(D(lowMarginHigh.r30))}`,`Costo FIFO 30 d: ${money(D(lowMarginHigh.c30))}`],action:`Subir el precio un 3 % (de ${money(lowMarginHigh.price)} a ${money(round(lowMarginHigh.price*1.03))}) durante 4 semanas y medir unidades vendidas.`,impact:`Si la demanda se mantiene, +${money(D(gain))} de margen al año.`,impactValue:gain,impactNature:'hypothesis',timing:'Inicio de semana, fuera de promociones activas.',alternatives:['Reducir costo con el proveedor','Venderlo en paquete con un producto de mayor margen','Mantener el precio y usarlo como producto gancho de forma consciente'],tracking:{metric:'units:'+lowMarginHigh.id,label:'Unidades vendidas en 30 días',target:'Mantener ≥ '+Math.round(lowMarginHigh.u30*.95)+' uds'},route:'catalogo'})}
 if(byKey['profit-negative']){const items=byKey['profit-negative'].data.ids.map(pid).filter(Boolean),loss=items.reduce((a,p)=>a-p.profit90,0)*4;push({key:'loss:'+items.map(p=>p.id).join(','),type:'Optimización de precios',title:'Corregir precios por debajo del costo',priority:'Alta',situation:byKey['profit-negative'].title,opportunity:'Eliminar pérdidas directas en cada unidad vendida.',evidence:byKey['profit-negative'].text.split(' · '),action:'Actualizar precio de venta al menos al costo del último lote más tu margen objetivo, o suspender temporalmente el producto.',impact:`Pérdida anualizada evitada: ${money(D(loss))}.`,impactValue:loss,impactNature:'estimate',timing:'Inmediato.',alternatives:['Negociar costo con el proveedor','Liquidar existencias y descontinuar'],tracking:{metric:'margin:'+items[0].id,label:'Margen de '+items[0].name,target:'Margen positivo'},route:'catalogo'})}
 if(byKey.slow){const items=byKey.slow.data.ids.map(pid).filter(Boolean).slice(0,5),cap=items.reduce((a,p)=>a+p.value,0);push({key:'liquidate:'+items.map(p=>p.id).join(','),type:'Promociones',title:'Liberar capital de inventario lento',priority:cap>A.r30*.2?'Media':'Baja',situation:byKey.slow.title,opportunity:'Convertir inventario detenido en efectivo para financiar productos que sí rotan.',evidence:items.map(p=>`${p.name}: ${p.qty} uds · ${money(D(p.value))}`),action:'Crear una promoción de paquete con productos de alta rotación o un descuento escalonado (10 % → 20 %) durante 3 semanas.',impact:`Hasta ${money(D(cap))} en capital recuperable al costo.`,impactValue:cap*.3,impactNature:'estimate',timing:A.week.some(x=>x>0)?`Activar en el día de mayor tráfico (${wd[A.week.indexOf(Math.max(...A.week))]}).`:'Próxima semana.',alternatives:['Devolución o cambio con el proveedor','Venta a mayoristas','Reubicar en otra unidad del grupo con demanda'],tracking:{metric:'stockvalue:'+items.map(p=>p.id).join(','),label:'Valor inmovilizado',target:'Reducir 50 % en 30 días'},route:'inventario'})}
 if(byKey['customers-risk']){const ids=byKey['customers-risk'].data.ids.slice(0,6),cs=A.customers.filter(c=>ids.includes(c.id)),monthly=cs.reduce((a,c)=>a+(c.avgGap?c.rev/c.orders*(30/c.avgGap):0),0);push({key:'retain:'+ids.join(','),type:'Seguimiento comercial',title:'Recuperar clientes recurrentes inactivos',priority:'Media',situation:byKey['customers-risk'].title,opportunity:'Recuperar ventas recurrentes con un contacto oportuno.',evidence:cs.map(c=>`${c.name}: ${c.orders} compras, última hace ${c.since} d`),action:'Contactar esta semana a cada cliente con una oferta personalizada basada en su última compra.',impact:`Venta recurrente en juego: ~${money(D(monthly))} al mes.`,impactValue:monthly*3,impactNature:'estimate',timing:'Esta semana.',alternatives:['Programa de puntos o recompra','Mensaje automático tras X días sin compra'],tracking:{metric:'customer:'+ids[0],label:'Días sin comprar · '+(cs[0]?.name||''),target:'Nueva compra en 30 días'},route:'crm'})}
 if(byKey['customers-concentration'])push({key:'diversify:'+byKey['customers-concentration'].data.id,type:'Expansión',title:'Reducir la dependencia de un solo cliente',priority:'Baja',situation:byKey['customers-concentration'].title,opportunity:'Diversificar la base comercial reduce el riesgo de caída brusca de ingresos.',evidence:byKey['customers-concentration'].evidence,action:'Fijar una meta de captación de 3 cuentas nuevas en el segmento del cliente principal.',impact:'Riesgo comercial menor; impacto monetario no cuantificable con los datos actuales.',impactValue:0,impactNature:'hypothesis',timing:'Este trimestre.',alternatives:['Contrato o acuerdo de volumen con el cliente principal'],tracking:{metric:'concentration',label:'Participación del cliente principal',target:'< 35 %'},route:'crm'});
 if(byKey['peak-hours']||byKey['peak-days']){const h=byKey['peak-hours']?.data?.hour,dd=byKey['peak-days']?.data;push({key:'hours',type:'Horarios comerciales',title:'Ajustar personal y promociones al ritmo real',priority:'Baja',situation:[byKey['peak-hours']?.title,byKey['peak-days']?.title].filter(Boolean).join('. '),opportunity:'Atender mejor los picos y estimular las horas valle.',evidence:[byKey['peak-hours']?.evidence[0],byKey['peak-days']?.text].filter(Boolean),action:`${h!==undefined?`Reforzar caja entre ${String(h).padStart(2,'0')}:00 y ${String((h+2)%24).padStart(2,'0')}:00. `:''}${dd?`Lanzar una promoción exclusiva los ${wd[dd.worst]}.`:''}`,impact:'Mayor conversión en picos y tráfico adicional en valles (por validar).',impactValue:0,impactNature:'hypothesis',timing:'Próximas 4 semanas.',alternatives:['Ampliar horario en el día más fuerte','Cerrar antes en la franja con menos ventas'],tracking:{metric:'weekday:'+(dd?.worst??0),label:'Venta del día más débil (90 d)',target:'+15 %'},route:'intelligence'})}
 if(byKey.receivables){const amount=A.unpaid.filter(x=>x.age>30).reduce((a,x)=>a+x.due,0);push({key:'collect',type:'Conciliación y cobranza',title:'Recuperar cuentas por cobrar vencidas',priority:'Alta',situation:byKey.receivables.title,opportunity:'Convertir saldos vencidos en liquidez.',evidence:A.unpaid.filter(x=>x.age>30).slice(0,4).map(x=>`${x.v.cliente||x.v.id.slice(0,12)}: ${money(D(x.due))}, ${x.age} días`),action:'Contactar a cada cliente con su estado de cuenta y acordar fecha de pago; suspender crédito nuevo a saldos de más de 60 días.',impact:`${money(D(amount))} de liquidez recuperable.`,impactValue:amount,impactNature:'real',timing:'Esta semana.',alternatives:['Ofrecer descuento por pronto pago','Acuerdo de pagos parciales'],tracking:{metric:'receivables',label:'Cuentas por cobrar > 30 días',target:'Reducir a cero'},route:'caja'})}
 if(byKey['growth-cat']){const cats=byKey['growth-cat'].data.cats;push({key:'expand:'+cats.join(','),type:'Expansión',title:`Ampliar surtido en ${cats[0]}`,priority:'Media',situation:byKey['growth-cat'].title,opportunity:'Capitalizar una categoría con demanda creciente y buen margen.',evidence:byKey['growth-cat'].text.split(' · '),action:`Incorporar 2–3 referencias complementarias en ${cats[0]} y asegurar existencias de los productos líderes.`,impact:'Crecimiento adicional de la categoría (por medir tras 30 días).',impactValue:0,impactNature:'hypothesis',timing:'Mientras la tendencia se mantenga.',alternatives:['Aumentar visibilidad de la categoría en el POS y campañas'],tracking:{metric:'category:'+cats[0],label:'Ventas 30 d · '+cats[0],target:'+20 %'},route:'catalogo'})}
 if(byKey.integrity)push({key:'integrity',type:'Control interno',title:'Resolver inconsistencias de datos',priority:'Alta',situation:byKey.integrity.title,opportunity:'Decidir sobre cifras exactas.',evidence:byKey.integrity.text.split(' · '),action:'Revisar cada hallazgo en Integridad y corregirlo con un ajuste documentado.',impact:'Cero diferencias monetarias injustificadas.',impactValue:0,impactNature:'real',timing:'Inmediato.',alternatives:['Restaurar una copia automática anterior al error'],tracking:{metric:'integrity',label:'Inconsistencias abiertas',target:'0'},route:'integridad'});
 return S.sort((a,b)=>b.score-a.score);
}
function metricValue(A,key){
 const [k,arg]=String(key).split(/:(.*)/s);const p=id=>A.products.find(x=>x.id===id);
 switch(k){
  case 'stock':return {v:p(arg)?.qty??0,f:x=>x+' uds'};
  case 'cost':return {v:p(arg)?.lastCost??0,f:x=>money(x)};
  case 'units':return {v:p(arg)?.u30??0,f:x=>x+' uds'};
  case 'margin':return {v:p(arg)?.margin30,f:x=>pct(x)};
  case 'stockvalue':return {v:D(arg.split(',').reduce((a,id)=>a+(p(id)?.value||0),0)),f:x=>money(x)};
  case 'customer':{const c=A.customers.find(x=>x.id===arg);return {v:c?.since??null,f:x=>x===null?'—':x+' días'}}
  case 'concentration':{const r=A.s90.reduce((a,v)=>a+C(saleRevenue(v)),0),t=A.customers.slice().sort((a,b)=>b.rev90-a.rev90)[0];return {v:r&&t?100*t.rev90/r:0,f:x=>pct(x)}}
  case 'weekday':return {v:D(A.week[Number(arg)]||0),f:x=>money(x)};
  case 'receivables':return {v:D(A.unpaid.filter(x=>x.age>30).reduce((a,x)=>a+x.due,0)),f:x=>money(x)};
  case 'category':return {v:D(A.products.filter(x=>x.cat===arg).reduce((a,x)=>a+x.r30,0)),f:x=>money(x)};
  case 'integrity':return {v:A.integrityChecks.reduce((a,c)=>a+c.issues.length,0),f:x=>String(x)};
  default:return {v:null,f:()=>'—'};
 }
}
OK.strategies=()=>{const A=analyze();return strategies(A,findings(A))};

/* ───────────────────────── 10 · Presentación ───────────────────────── */
function okHead(kicker,title,subtitle,actions=''){return `<header class="ok-head"><div><span class="ok-kicker">${esc(kicker)}</span><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>${actions?`<div class="ok-head-actions">${actions}</div>`:''}</header>`}
function okKpi(label,value,foot='',tone=''){return `<article class="ok-kpi ${tone==='warn'?'warn':''}"><div class="ok-kpi-top"><span>${esc(label)}</span>${tone==='real'||tone==='estimate'||tone==='hypothesis'?natureTag(tone):''}</div><strong>${value}</strong><small>${foot}</small></article>`}
const AREAS=['Todas','Rentabilidad','Márgenes','Tendencias','Horarios','Clientes','Inventario','Anomalías','Finanzas','Crecimiento','Proyecciones'];let intelArea='Todas';
const sevLabel={alta:'Prioridad alta',media:'Prioridad media',baja:'Prioridad baja',info:'Informativo'};
function bars(values,labels,fmt,highlight=-1){const max=Math.max(1,...values);return `<div class="ok-bars" role="img" aria-label="${esc(labels.map((l,i)=>l+': '+fmt(values[i])).join(', '))}">${values.map((v,i)=>`<div class="ok-bar ${i===highlight?'hi':''}" title="${esc(labels[i]+': '+fmt(v))}"><i style="height:${Math.max(v>0?4:0,Math.round(100*v/max))}%"></i><span>${esc(labels[i])}</span></div>`).join('')}</div>`}
function spark(values){const w=280,h=60,max=Math.max(1,...values),step=w/Math.max(1,values.length-1);const pts=values.map((v,i)=>`${(i*step).toFixed(1)},${(h-4-(h-8)*v/max).toFixed(1)}`).join(' ');return `<svg class="ok-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/></svg>`}
function emptyIntel(){return `<section class="ok-panel ok-empty"><h3>Todavía no hay suficiente historial</h3><p>Öken Intelligence analiza ventas, compras, inventario, clientes y caja. Registra ventas durante algunos días para obtener hallazgos confiables. Nada se inventa: cada indicador muestra su fuente.</p><div class="ok-head-actions"><button type="button" class="btn primary" data-view="ventas">Ir al POS</button><button type="button" class="btn soft" data-action="open-purchase">Recibir mercancía</button>${CHORA_DEMO?'<button type="button" class="btn soft" data-ok="demo-seed">Generar datos de demostración</button>':''}</div></section>`}
function renderIntelligence(){
 const A=analyze(),F=findings(A);
 const root=$('view-intelligence');
 const legend=`<div class="ok-legend">${natureTag('real')}${natureTag('estimate')}${natureTag('hypothesis')}<span class="ok-coverage">${A.s90.length} ventas en 90 días · ${A.timed} con hora registrada</span></div>`;
 if(!A.all.length&&!state.compras.length){root.innerHTML=okHead('ÖKEN INTELLIGENCE','Entiende tu negocio','Hallazgos automáticos sobre rentabilidad, demanda, inventario, clientes y riesgos.')+legend+emptyIntel();return}
 const dRev=A.rp30?100*(A.r30-A.rp30)/A.rp30:null,risk=F.filter(f=>['stockout','stock-risk'].includes(f.key)).reduce((a,f)=>a+(f.data?.ids?.length||0),0),slow=F.find(f=>f.key==='slow');
 const kpis=`<div class="ok-kpis">${okKpi('Ventas · 30 días',money(D(A.r30)),dRev===null?'Sin base comparable':`<b class="${dRev>=0?'ok-good':'ok-bad'}">${dRev>=0?'↑':'↓'} ${pct(Math.abs(dRev))}</b> vs 30 días previos`,'real')}${okKpi('Margen bruto · 30 días',Number.isFinite(A.m30)?pct(A.m30):'N/D',Number.isFinite(A.mp30)&&Number.isFinite(A.m30)?`${A.m30>=A.mp30?'+':''}${(A.m30-A.mp30).toFixed(1)} pts`:'Sin base comparable','real')}${okKpi('Cierre de mes proyectado',A.projection.basis>=7?money(D(A.projection.expected)):'N/D',A.projection.basis>=7?`${money(D(A.projection.low))} – ${money(D(A.projection.high))}`:'Se requieren 7 días con ventas','estimate')}${okKpi('Riesgo de agotamiento',risk,risk?'Productos a reponer':'Sin riesgos detectados',risk?'warn':'')}${okKpi('Capital inmovilizado',slow?money(D(A.products.filter(p=>slow.data.ids.includes(p.id)).reduce((a,p)=>a+p.value,0))):money(0),'Baja rotación','real')}</div>`;
 const counts=Object.fromEntries(AREAS.map(a=>[a,a==='Todas'?F.length:F.filter(f=>f.area===a).length]));
 const chips=`<div class="ok-chips" role="group" aria-label="Filtrar hallazgos por área">${AREAS.filter(a=>counts[a]).map(a=>`<button type="button" class="ok-chipbtn ${a===intelArea?'on':''}" aria-pressed="${a===intelArea}" data-ok="intel-area" data-area="${esc(a)}">${esc(a)} <small>${counts[a]}</small></button>`).join('')}</div>`;
 const shown=F.filter(f=>intelArea==='Todas'||f.area===intelArea);
 const cards=shown.map(f=>`<article class="ok-finding sev-${f.sev}"><header><span class="ok-area">${esc(f.area)}</span>${natureTag(f.nature)}<span class="ok-sev">${esc(sevLabel[f.sev])}</span></header><h3>${esc(f.title)}</h3><p>${esc(f.text)}</p><footer><span>${f.evidence.map(esc).join(' · ')}</span>${f.route&&f.route!=='intelligence'?`<button type="button" class="act" data-view="${esc(f.route)}">Abrir ${esc(navTitle[f.route]||'módulo')}</button>`:''}</footer></article>`).join('')||'<div class="ok-panel ok-empty"><p>Sin hallazgos en esta área.</p></div>';
 const hourLabels=Array.from({length:24},(_,h)=>String(h).padStart(2,'0'));
 const wdL=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'],wdOrder=[1,2,3,4,5,6,0];
 const visuals=`<div class="ok-visuals"><section class="ok-panel"><header class="ok-panel-head"><div><span class="ok-kicker">TENDENCIA</span><h3>Ventas por semana · 12 semanas</h3></div>${natureTag('real')}</header>${spark(A.weeks)}<div class="ok-spark-foot"><span>${money(D(A.weeks[0]))}</span><span>${money(D(A.weeks.at(-1)))}</span></div></section><section class="ok-panel"><header class="ok-panel-head"><div><span class="ok-kicker">ACTIVIDAD</span><h3>Venta por día de la semana</h3></div>${natureTag('real')}</header>${bars(wdOrder.map(i=>D(A.week[i])),wdOrder.map(i=>wdL[i]),x=>money(x),wdOrder.indexOf(A.week.indexOf(Math.max(...A.week))))}</section><section class="ok-panel"><header class="ok-panel-head"><div><span class="ok-kicker">ACTIVIDAD</span><h3>Venta por hora</h3></div>${natureTag('real')}</header>${A.timed?bars(A.hours.map(D),hourLabels,x=>money(x),A.hours.indexOf(Math.max(...A.hours))):'<p class="subnote">Las ventas registradas desde esta versión guardan la hora. Las anteriores solo tienen fecha.</p>'}</section></div>`;
 const top=A.products.filter(p=>p.u90>0).sort((a,b)=>b.profit90-a.profit90).slice(0,8);
 const table=`<section class="ok-panel"><header class="ok-panel-head"><div><span class="ok-kicker">RENTABILIDAD · 90 DÍAS</span><h3>Productos que más aportan</h3></div>${natureTag('real')}</header><div class="tablewrap"><table class="tbl ok-table"><thead><tr><th>Producto</th><th>Unidades</th><th>Ventas</th><th>Ganancia bruta</th><th>Margen</th><th>Existencia</th><th>Cobertura</th></tr></thead><tbody>${top.map(p=>`<tr><td>${esc(p.name)}<small class="ok-sub">${esc(p.cat)}</small></td><td class="num">${p.u90}</td><td class="num">${money(D(p.r90))}</td><td class="num">${money(D(p.profit90))}</td><td class="num ${p.margin90<0?'ok-bad':''}">${pct(p.margin90)}</td><td class="num">${p.qty}</td><td class="num">${Number.isFinite(p.cover)?Math.floor(p.cover)+' d':'—'}</td></tr>`).join('')||tdEmpty(7,'Sin ventas en 90 días')}</tbody></table></div></section>`;
 root.innerHTML=okHead('ÖKEN INTELLIGENCE','Entiende tu negocio','Hallazgos automáticos sobre rentabilidad, demanda, inventario, clientes y riesgos. Ventanas fijas de 30 y 90 días, independientes del filtro de período.',`<button type="button" class="btn primary" data-view="estratega">Ver estrategias</button>`)+legend+kpis+chips+`<div class="ok-findings">${cards}</div>`+visuals+table;
}
let simProduct='';
function renderEstratega(){
 const A=analyze(),F=findings(A),S=strategies(A,F),root=$('view-estratega');ensure();
 const tracked=state.estrategias.filter(e=>e.estado==='En curso'),dismissed=new Set(state.estrategias.filter(e=>e.estado==='Descartada'&&e.hasta>=today()).map(e=>e.key));
 const adoptedKeys=new Set(state.estrategias.filter(e=>e.estado==='En curso').map(e=>e.key));
 const open=S.filter(s=>!dismissed.has(s.key)&&!adoptedKeys.has(s.key));
 const field=(label,body)=>`<div class="ok-field"><dt>${esc(label)}</dt><dd>${body}</dd></div>`;
 const cards=open.map((s,i)=>`<article class="ok-strategy pri-${s.priority.toLowerCase()}"><details ${i<2?'open':''}><summary><span class="ok-pri">${esc(s.priority)}</span><span class="ok-type">${esc(s.type)}</span><h3>${esc(s.title)}</h3><span class="ok-impact-pill">${natureTag(s.impactNature)}</span></summary><dl class="ok-fields">${field('Situación detectada',esc(s.situation))}${field('Oportunidad',esc(s.opportunity))}${field('Evidencia',`<ul>${s.evidence.map(e=>`<li>${esc(e)}</li>`).join('')}</ul>`)}${field('Acción recomendada',`<b>${esc(s.action)}</b>`)}${field('Impacto potencial',`${esc(s.impact)} ${natureTag(s.impactNature)}`)}${field('Prioridad',esc(s.priority))}${field('Momento oportuno',esc(s.timing))}${field('Alternativas',`<ul>${s.alternatives.map(e=>`<li>${esc(e)}</li>`).join('')}</ul>`)}${field('Seguimiento',`${esc(s.tracking.label)} · objetivo: ${esc(s.tracking.target)} · hoy: <b>${esc(metricValue(A,s.tracking.metric).f(metricValue(A,s.tracking.metric).v))}</b>`)}</dl><div class="ok-strategy-actions"><button type="button" class="btn primary" data-ok="adopt" data-key="${esc(s.key)}">Adoptar y dar seguimiento</button><button type="button" class="btn soft" data-view="${esc(s.route)}">Ir a ${esc(navTitle[s.route]||'módulo')}</button><button type="button" class="btn soft" data-ok="dismiss" data-key="${esc(s.key)}">Descartar 30 días</button></div></details></article>`).join('');
 const trackRows=tracked.map(e=>{const m=metricValue(A,e.metrica),now=m.v,base=e.base;const delta=Number.isFinite(now)&&Number.isFinite(base)?now-base:null;return `<tr><td><b>${esc(e.titulo)}</b><small class="ok-sub">${esc(e.tipo)} · adoptada ${dateText(e.adoptadaEn.slice(0,10))}</small></td><td>${esc(e.etiqueta)}</td><td class="num">${esc(m.f(base))}</td><td class="num">${esc(m.f(now))}</td><td class="num">${delta===null?'—':(delta>0?'+':'')+(Math.abs(delta)<1e-9?'0':Number(delta.toFixed(2)).toLocaleString('es-DO'))}</td><td>${esc(e.objetivo)}</td><td>${e.revisarEn<=today()?'<span class="ok-chip warn">Revisar</span>':dateText(e.revisarEn)}</td><td><div class="actions"><button type="button" class="act" data-ok="complete" data-id="${esc(e.id)}">Completar</button></div></td></tr>`}).join('');
 const sold=A.products.filter(p=>p.u30>0||p.u90>0);if(!sold.some(p=>p.id===simProduct))simProduct=sold[0]?.id||'';
 const sim=sold.length?`<section class="ok-panel ok-sim"><header class="ok-panel-head"><div><span class="ok-kicker">SIMULADOR</span><h3>¿Qué pasaría si…?</h3></div>${natureTag('hypothesis')}</header><p class="subnote">Escenario hipotético sobre los últimos 30 días reales del producto. Tú defines los supuestos; Öken no presume la reacción de la demanda.</p><div class="formgrid">${select('Producto','ok-sim-product',sold.map(p=>({value:p.id,label:p.name})),simProduct,'')}${input('Cambio de precio %','ok-sim-price','number',0,{step:.5})}${input('Cambio de unidades % (supuesto)','ok-sim-units','number',0,{step:1})}${input('Cambio de costo %','ok-sim-cost','number',0,{step:.5})}</div><div id="ok-sim-out"></div></section>`:'';
 root.innerHTML=okHead('ÖKEN ESTRATEGA','Decide con evidencia','Estrategias accionables derivadas de Öken Intelligence. Cada una incluye evidencia, impacto, prioridad, momento, alternativas y seguimiento.',`<button type="button" class="btn soft" data-view="intelligence">Ver hallazgos</button>`)+`<div class="ok-legend">${natureTag('real')}${natureTag('estimate')}${natureTag('hypothesis')}<span class="ok-coverage">${open.length} estrategias sugeridas · ${tracked.length} en seguimiento</span></div>`+(open.length?`<div class="ok-strategies">${cards}</div>`:(A.all.length?'<section class="ok-panel ok-empty"><h3>Sin estrategias pendientes</h3><p>No se detectan oportunidades nuevas con los datos actuales, o ya están en seguimiento.</p></section>':emptyIntel()))+(tracked.length?`<section class="ok-panel"><header class="ok-panel-head"><div><span class="ok-kicker">SEGUIMIENTO DE RESULTADOS</span><h3>Estrategias en curso</h3></div>${natureTag('real')}</header><div class="tablewrap"><table class="tbl ok-table"><thead><tr><th>Estrategia</th><th>Indicador</th><th>Al adoptar</th><th>Hoy</th><th>Variación</th><th>Objetivo</th><th>Revisión</th><th></th></tr></thead><tbody>${trackRows}</tbody></table></div></section>`:'')+sim;
 updateSim();
}
function updateSim(){
 const out=$('ok-sim-out');if(!out)return;const A=analyze(),p=A.products.find(x=>x.id===val('ok-sim-product'));if(!p){out.innerHTML='';return}simProduct=p.id;
 const units=p.u30||Math.round(p.u90/3),rev=p.u30?p.r30:p.r90/3,cost=p.u30?p.c30:p.c90/3,unitPrice=units?rev/units:0,unitCost=units?cost/units:0;
 const dp=n(val('ok-sim-price'))/100,du=n(val('ok-sim-units'))/100,dc=n(val('ok-sim-cost'))/100,u2=Math.max(0,units*(1+du)),r2=u2*unitPrice*(1+dp),c2=u2*unitCost*(1+dc);
 const row=(l,a,b,f)=>`<tr><td>${l}</td><td class="num">${f(a)}</td><td class="num">${f(b)}</td><td class="num ${b-a>=0?'ok-good':'ok-bad'}">${b-a>=0?'+':''}${f(b-a)}</td></tr>`;
 out.innerHTML=`<div class="tablewrap"><table class="tbl"><thead><tr><th>30 días</th><th>Base real ${natureTag('real')}</th><th>Escenario ${natureTag('hypothesis')}</th><th>Diferencia</th></tr></thead><tbody>${row('Unidades',units,u2,x=>Number(x.toFixed(1)).toLocaleString('es-DO'))}${row('Ventas',rev,r2,x=>money(D(x)))}${row('Ganancia bruta',rev-cost,r2-c2,x=>money(D(x)))}</tbody></table></div>${dp||dc?`<p class="subnote">Punto de equilibrio: con estos cambios de precio y costo, las unidades pueden variar hasta ${unitPrice*(1+dp)-unitCost*(1+dc)>0?pct(100*((unitPrice-unitCost)/(unitPrice*(1+dp)-unitCost*(1+dc))-1)):'— (margen unitario negativo)'} sin reducir la ganancia bruta.</p>`:'<p class="subnote">Modifica precio, unidades o costo para comparar el escenario con la base real.</p>'}`;
}
async function adopt(key){
 const A=analyze(),s=strategies(A,findings(A)).find(x=>x.key===key);if(!s)throw Error('La estrategia ya no está vigente');
 const m=metricValue(A,s.tracking.metric),review=okDateMinus(today(),-30);
 await change('Estrategia adoptada','estrategia',key,()=>{ensure();state.estrategias.push({id:uid('EST'),key,titulo:s.title,tipo:s.type,accion:s.action,metrica:s.tracking.metric,etiqueta:s.tracking.label,objetivo:s.tracking.target,base:m.v,adoptadaEn:new Date().toISOString(),revisarEn:review,estado:'En curso'})});
}

/* ───────────────────────── 11 · Integridad y respaldos ───────────────────────── */
let snapCache=null,storageInfo=null;
function refreshTrustAsync(){
 Promise.all([listSnapshots().catch(()=>[]),navigator.storage?.estimate?.().catch(()=>null),navigator.storage?.persisted?.().catch(()=>null)]).then(([snaps,est,persisted])=>{snapCache=snaps;storageInfo={est,persisted};if(view==='integridad'){renderIntegridad(true);labelTables($('view-integridad'))}});
}
function renderIntegridad(fromAsync){
 if(!fromAsync)refreshTrustAsync();
 const checks=integrity(),bad=checks.filter(c=>!c.ok),issues=bad.reduce((a,c)=>a+c.issues.length,0);
 const totalSales=activeSales().reduce((a,v)=>a+C(v.total),0),collected=activeSales().reduce((a,v)=>a+C(v.cobrado??v.total),0),stockValue=state.compras.reduce((a,c)=>a+C(n(c.cantidad_restante)*n(c.costo)),0);
 const list=checks.map(c=>`<details class="ok-check ${c.ok?'pass':'fail'}" ${c.ok?'':'open'}><summary><span class="ok-check-icon" aria-hidden="true">${c.ok?'✓':'!'}</span><span><b>${esc(c.title)}</b><small>${esc(c.area)} · ${esc(c.help)}</small></span><span class="ok-check-count">${c.ok?'Correcto':c.issues.length+' hallazgos'}</span></summary>${c.issues.length?`<ul>${c.issues.slice(0,20).map(i=>`<li><code>${esc(String(i.ref).slice(0,22))}</code> ${esc(i.detail)}</li>`).join('')}</ul>`:''}</details>`).join('');
 const snaps=snapCache===null?'<p class="subnote">Leyendo copias…</p>':snapCache.length?`<div class="tablewrap"><table class="tbl"><thead><tr><th>Día</th><th>Guardada</th><th>Ventas</th><th>Productos</th><th></th></tr></thead><tbody>${snapCache.map(s=>`<tr><td>${dateText(s.day)}</td><td>${new Date(s.savedAt).toLocaleTimeString('es-DO',{timeStyle:'short'})}</td><td class="num">${s.counts?.ventas??'—'}</td><td class="num">${s.counts?.productos??'—'}</td><td><div class="actions"><button type="button" class="act" data-ok="snap-restore" data-day="${esc(s.day)}">Revisar y restaurar</button><button type="button" class="act" data-ok="snap-download" data-day="${esc(s.day)}">Descargar</button></div></td></tr>`).join('')}</tbody></table></div>`:'<p class="subnote">Aún no hay copias automáticas. Se crean tras cada cambio confirmado (una por día, se conservan 14).</p>';
 const est=storageInfo?.est,persisted=storageInfo?.persisted,tax=state.settings.itbis||{};
 $('view-integridad').innerHTML=okHead('CONFIANZA DE DATOS','Integridad y respaldos','Verificación automática de precisión monetaria, inventario y trazabilidad; copias diarias locales y protección del almacenamiento.',`<button type="button" class="btn soft" data-ok="snap-now">Crear copia ahora</button><button type="button" class="btn primary" data-action="export-backup">Descargar respaldo</button>`)+
 `<div class="ok-kpis">${okKpi('Estado',issues?issues+' hallazgos':'Sin diferencias',issues?'Revisa los controles marcados':'Todos los controles superados',issues?'warn':'')}${okKpi('Facturado activo',money(D(totalSales)),'Suma exacta en céntimos','real')}${okKpi('Cobrado',money(D(collected)),'Pendiente '+money(D(totalSales-collected)),'real')}${okKpi('Inventario al costo',money(D(stockValue)),'Lotes FIFO vigentes','real')}</div>`+
 `<div class="ok-two"><section class="ok-panel"><header class="ok-panel-head"><div><span class="ok-kicker">CONTROLES</span><h3>${checks.length-bad.length} de ${checks.length} controles correctos</h3></div></header><div class="ok-checks">${list}</div></section><div class="ok-stack"><section class="ok-panel"><header class="ok-panel-head"><div><span class="ok-kicker">COPIAS AUTOMÁTICAS</span><h3>Historial local de 14 días</h3></div></header>${snaps}</section><section class="ok-panel"><header class="ok-panel-head"><div><span class="ok-kicker">ALMACENAMIENTO</span><h3>Continuidad sin conexión</h3></div></header><div class="ok-line"><span>Conexión</span><b>${navigator.onLine?'En línea':'Sin conexión · operación local activa'}</b></div><div class="ok-line"><span>Base de datos</span><b>${storageMode==='indexeddb'?'IndexedDB disponible':'No disponible'}</b></div><div class="ok-line"><span>Uso del navegador</span><b>${est?((est.usage||0)/1048576).toFixed(1)+' MB de '+((est.quota||0)/1048576).toFixed(0)+' MB':'—'}</b></div><div class="ok-line"><span>Almacenamiento persistente</span><b>${persisted===true?'Protegido':persisted===false?'No protegido':'—'}</b></div>${persisted===true?'':'<button type="button" class="btn soft ok-block" data-ok="persist">Proteger datos contra limpieza automática</button>'}<p class="subnote">Modo conectado (nube, acceso remoto y multiusuario): no configurado en esta instalación. Las operaciones esenciales funcionan sin internet.</p></section><section class="ok-panel"><header class="ok-panel-head"><div><span class="ok-kicker">FISCAL</span><h3>ITBIS en comprobantes</h3></div></header><form data-ok-form="tax" class="ok-tax"><label class="ok-switch"><input type="checkbox" id="ok-tax-on" ${tax.activo?'checked':''}> <span>Desglosar ITBIS incluido en precios</span></label>${input('Tasa %','ok-tax-rate','number',tax.tasa??18,{min:0,max:100,step:.01})}<p class="subnote">Los precios se consideran con ITBIS incluido: los totales cobrados no cambian. Se guarda el desglose en cada venta nueva. Consulta a tu contador para la declaración oficial.</p><button type="submit" class="btn primary">Guardar</button></form></section></div></div>`;
}

/* ───────────────────────── 12 · Datos de demostración (solo edición DEMO) ───────────────────────── */
async function demoSeed(){
 if(!CHORA_DEMO)throw Error('Solo disponible en la edición de demostración');
 if(state.ventas.length||state.compras.length)throw Error('La base de demostración ya contiene registros');
 await change('Datos de demostración generados','demo','seed',()=>{
  let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646};
  const cats=[['Café de especialidad','Bebidas',[['Café molido 454 g',690,410],['Café en grano 1 kg',1350,820],['Cápsulas x10',480,300]]],['Panadería','Alimentos',[['Pan de masa madre',260,120],['Croissant',95,38],['Galletas artesanales',180,70]]],['Accesorios','Hogar',[['Taza cerámica',450,190],['Prensa francesa',1890,1150],['Filtro reutilizable',380,260]]]];
  const providers=['Distribuidora Caribe','Tostadores del Cibao','Importadora Norte'];
  state.proveedores.push(...providers.map((p,i)=>({id:uid('PRV'),nombre:p,plazo:[5,7,14][i],contacto:'Ejemplo ficticio'})));
  const now=new Date(today()+'T12:00:00');
  cats.forEach(([cat,grupo,items],ci)=>items.forEach(([name,price,cost],ii)=>{
   const id=uid('PRD');state.catalogo.push({id,nombre:name,sku:'DEMO-'+ci+ii,nicho:'Cafetería',grupo,categoria:cat,precio:price,costo:cost,descuentoMax:10,minStock:6,activo:true});
   [120,60,25].forEach((ago,k)=>{const d=new Date(now);d.setDate(d.getDate()-ago);const q=ii===2&&ci===2?40:Math.round(25+rnd()*40);state.compras.push({id:uid('CMP'),productoId:id,fecha:isoDate(d.getFullYear(),d.getMonth(),d.getDate()),cantidad:q,cantidad_restante:q,costo:round(cost*(1+(k===2&&ci===0?.08:0))),moneda:'DOP',proveedor:providers[ci]})});
  }));
  const clients=['Hotel Mirador','Oficina Central','Colmado Esperanza','Restaurante Brisa','Ana Rodríguez','Luis Peña'].map(name=>({id:uid('CLI'),nombre:name,contacto:'Ejemplo ficticio',limite:0}));state.clientes.push(...clients);
  const prods=state.catalogo;
  for(let ago=89;ago>=0;ago--){const d=new Date(now);d.setDate(d.getDate()-ago);const date=isoDate(d.getFullYear(),d.getMonth(),d.getDate()),wd=d.getDay(),count=Math.round((wd===6?9:wd===0?3:6)*(1+(89-ago)/180)*(.7+rnd()*.6));
   for(let s=0;s<count;s++){const lines=[];const k=1+Math.floor(rnd()*3);for(let j=0;j<k;j++){const p=prods[Math.floor(rnd()*rnd()*prods.length)];if(lines.some(l=>l.productoId===p.id))continue;const q=1+Math.floor(rnd()*3);if(stock(p.id)-q<0)continue;lines.push({productoId:p.id,nombre:p.nombre,cantidad:q,precio:p.precio})}
    if(!lines.length)continue;const al=fifoAllocate(lines);state.compras=al.copied;const det=lines.map((it,i)=>({...it,neto:round(it.cantidad*it.precio),costo_fifo:round(sum(al.allocations[i],x=>x.costo)),asignaciones:al.allocations[i],precioLista:it.precio}));const total=round(sum(det,x=>x.neto));const hour=wd===6?10+Math.floor(rnd()*6):7+Math.floor(rnd()*rnd()*12);const t=new Date(d);t.setHours(hour,Math.floor(rnd()*60),0,0);const client=rnd()<.45?clients[Math.floor(rnd()*(ago<35?4:clients.length))]:null;const credit=client&&rnd()<.15;const id=uid('VNT');const ts=t.toISOString();
    state.ventas.push({id,fecha:date,ts,clienteId:client?.id||'',cliente:client?.nombre||'',detalle:det,total,costo_fifo:round(sum(det,x=>x.costo_fifo)),costoEnvio:0,cobrado:credit?0:total,metodoPago:rnd()<.55?'Efectivo':'Tarjeta',pagos:credit?[]:[{id:uid('PAG'),fecha:date,ts,monto:total,metodo:rnd()<.55?'Efectivo':'Tarjeta'}],estado:credit?'Pendiente de cobro':'Pagada',campanaId:'',anuncioId:'',is_agendada:false,estado_entrega:'Entregada'});
    for(const dd of det)for(const a of dd.asignaciones)state.stockMovements.push({id:uid('MOV'),fecha:date,productoId:dd.productoId,loteId:a.loteId,ventaId:id,tipo:'Venta FIFO',cantidad:-a.cantidad,costo:a.costo});
   }}
  for(const v of state.ventas)v.pagos.forEach(p=>{if(p.metodo!==v.metodoPago)p.metodo=v.metodoPago});
 });
}

/* ───────────────────────── 13 · Navegación, vistas y eventos ───────────────────────── */
const VIEWS={intelligence:renderIntelligence,estratega:renderEstratega,proveedores:renderProveedores,integridad:renderIntegridad};
const container=$('view-configuracion')?.parentElement;
for(const id of Object.keys(VIEWS))if(!$('view-'+id)){const el=document.createElement('div');el.id='view-'+id;el.className='section';container?.appendChild(el)}
navGroups.splice(1,0,{title:'INTELIGENCIA',items:[['intelligence','✦','Öken Intelligence'],['estratega','◆','Öken Estratega'],['integridad','✓','Integridad y respaldos']]});
const supplyGroup=navGroups.find(g=>g.items.some(i=>i[0]==='compras'));supplyGroup?.items.splice(supplyGroup.items.findIndex(i=>i[0]==='compras')+1,0,['proveedores','⇄','Proveedores']);
Object.assign(navTitle,{intelligence:'Öken Intelligence',estratega:'Öken Estratega',proveedores:'Proveedores',integridad:'Integridad y respaldos'});
try{Object.assign(ebViewLabels,{intelligence:'Inteligencia del negocio',estratega:'Estrategia accionable',proveedores:'Abastecimiento',integridad:'Confianza de datos'});Object.assign(ebViewHints,{intelligence:'Hallazgos verificables a partir de tus registros.',estratega:'Qué decidir, cuándo y cómo medirlo.',proveedores:'Gasto, plazos y costos por proveedor.',integridad:'Controles, copias y continuidad offline.'})}catch(_){}
commands.push({label:'Öken Intelligence',desc:'Inteligencia',route:'intelligence',icon:'✦'},{label:'Öken Estratega',desc:'Inteligencia',route:'estratega',icon:'◆'},{label:'Proveedores',desc:'Mercancía',route:'proveedores',icon:'⇄'},{label:'Integridad y respaldos',desc:'Inteligencia',route:'integridad',icon:'✓'},{label:'Abrir o cerrar caja',desc:'Caja',route:'caja',icon:'▣'},{label:'Atajos de teclado',desc:'Ayuda',action:'oken-shortcuts',icon:'⌨'});
const ICONS={intelligence:'<path d="m12 2 2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2L12 2Z"/>',estratega:'<path d="M4 20 10 4l4 9 6-5"/><circle cx="20" cy="8" r="1.5"/>',proveedores:'<path d="M3 7h13l-3-3M21 17H8l3 3"/>',integridad:'<path d="m12 22 8-4V6l-8-4-8 4v12l8 4Z"/><path d="m9 12 2 2 4-4"/>'};
const svgIcon=k=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;
const previousNav=renderNav;
renderNav=function(){const r=previousNav.apply(this,arguments);for(const btn of document.querySelectorAll('#sidebar [data-view], #sidetray [data-view]')){const k=btn.dataset.view;if(ICONS[k]){const box=btn.querySelector('.eb7-nav-icon,.navico');if(box&&!box.dataset.ok){box.innerHTML=svgIcon(k);box.dataset.ok='1'}}}return r};
/* Nombre accesible = texto visible + contexto (WCAG 2.5.3). */
function a11yNames(){const ct=document.getElementById('command-trigger');if(ct){const kb=ct.querySelector('kbd');if(kb&&!(kb.previousSibling?.nodeType===3&&kb.previousSibling.nodeValue===' '))kb.before(' ');if(ct.getAttribute('aria-label')!=='Buscar en Öken Ctrl K')ct.setAttribute('aria-label','Buscar en Öken Ctrl K')}const cf=document.getElementById('ch-company-filter');if(cf&&!cf.getAttribute('aria-label')&&!cf.labels?.length)cf.setAttribute('aria-label','Filtrar empresas');for(const el of document.querySelectorAll('#eb6-notify,.eb-density-button,.eb8-product-hit,.pos-product[aria-label]')){const visible=(el.textContent||'').replace(/\s+/g,' ').trim();const label=el.getAttribute('aria-label')||'';if(visible&&!normalizeSearch(label).includes(normalizeSearch(visible))){const extra=label&&!normalizeSearch(visible).includes(normalizeSearch(label))?' · '+label:'';el.setAttribute('aria-label',visible+extra)}}}
OK.a11yNames=a11yNames;
/* Las vistas heredadas se dibujan de forma diferida: reaplica nombres accesibles y la ruta tras cada cambio del DOM (agrupado por fotograma). */
let a11yFrame=0;new MutationObserver(()=>{if(a11yFrame)return;a11yFrame=requestAnimationFrame(()=>{a11yFrame=0;try{a11yNames();crumb();sentenceCase()}catch(_){}})}).observe(document.body,{childList:true,subtree:true});
const previousGo=go;go=function(){const r=previousGo.apply(this,arguments);try{a11yNames()}catch(_){}return r};
const previousRender=render;
render=function(){
 const r=previousRender.apply(this,arguments);
 document.body.dataset.okView=view;
 try{
  ensure();
  if(VIEWS[view]){VIEWS[view]();labelTables($('view-'+view))}
  else if(view==='caja'){const root=$('view-caja');const head=root?.querySelector('.os-page-head,.eb6-page-head,header');if(root&&!$('ok-cash-panel')){if(head)head.insertAdjacentHTML('afterend',cashPanel());else root.insertAdjacentHTML('afterbegin',cashPanel())}}
  else if(view==='ventas'){const chip=document.querySelector('#view-ventas .os-head-actions .live-chip');if(chip){const s=openSession();chip.outerHTML=`<button type="button" class="live-chip ok-session-chip ${s?'open':'closed'}" data-ok="${s?'go-caja':'open-session'}" title="${s?'Ver turno de caja':'Abrir caja'}"><span class="ok-dot ${s?'':'off'}"></span> ${s?'Caja abierta · '+esc(s.operador||''):'Caja cerrada · Abrir'}</button>`}}
  if(view==='dashboard')scheduleHomeIntel();
  if(view==='ventas'){const root=$('view-ventas');if(root&&!$('ok-pos-session')){const s=openSession();const html=`<div class="ok-pos-session ${s?'open':''}" id="ok-pos-session" role="status"><span class="ok-dot ${s?'':'off'}"></span><span>${s?`Caja abierta · ${esc(s.operador||'')} · esperado ${money(D(sessionSummary(s).expected))}`:'Caja cerrada · las ventas no entrarán en un arqueo'}</span><button type="button" class="act" data-ok="${s?'go-caja':'open-session'}">${s?'Ver turno':'Abrir caja'}</button></div>`;const anchor=root.querySelector('.pos-workspace');if(anchor)anchor.insertAdjacentHTML('beforebegin',html);else root.insertAdjacentHTML('afterbegin',html)}}
 }catch(e){console.error('Öken 12 render',view,e);const el=$('view-'+view);if(el&&VIEWS[view])el.innerHTML=`<div class="panel glass"><h3>Error de visualización</h3><p>La vista no se pudo dibujar. La base permanece intacta.</p><code>${esc(e.message)}</code></div>`}
 try{a11yNames()}catch(_){}
 try{crumb()}catch(_){}
 return r;
};
/* Ruta en la barra superior: sección del menú › página (Öken 13). */
function crumb(){const eb=document.querySelector('.topbar .topbrand .eyebrow');if(!eb)return;const item=document.querySelector('#sidebar :is(.eb7-navitem,.ch-navitem).active');const head=item?.closest('.eb7-navgroup')?.querySelector('.eb7-navgroup-head span')?.textContent?.trim();const group=head?head.charAt(0)+head.slice(1).toLowerCase():(['chora','empresas','mercado','experiencia','sinergias','filosofia'].includes(view)?'Grupo':'Öken');if(eb.textContent!==group)eb.textContent=group}
OK.crumb=crumb;
/* Rótulos escritos en MAYÚSCULAS en las vistas heredadas → minúscula normal, conservando siglas (Öken 14). */
const KEEP_UPPER=new Set(['FIFO','SKU','POS','B2B','RD$','ITBIS','CSV','JSON','ROI','CRM','KPI','PVP','NCF','ID','IVA','USD','DOP','OPEX','CAPEX','PDF','IA','UX','BI','DEMO','ABC','IDB','URL','API','RNC','EOQ','MOM','YOY','YTD','PIB']);
const LABEL_SEL='.overline,.eb5-tiny-label,.ok-kicker,.eb8-eyebrow,.exec-panel-title,.exec-overline,.exec-inverted-overline,.eb9-stat-kicker,.eb-overline,.field,.ok-area,[class*="-label"],[class*="kicker"],[class*="eyebrow"],.pos-status span,.pos-manual-caption,.ticket-subhead,.eb6-card-top span,.eb5-card-head span,th,small,.eb6-ticket-badge,label>span:first-child';
function sentenceCase(root=document){
 for(const el of root.querySelectorAll(`:is(.section,#modal-content) :is(${LABEL_SEL},span,div,p,b,strong,h4,h5,label)`)){
  if(el.children.length&&!el.matches(LABEL_SEL))continue;
  if(el.dataset.okCase)continue;const t=el.textContent;
  if(!t||t.length<4||/\d{3}/.test(t)||t!==t.toUpperCase()||!/[A-ZÁÉÍÓÚÑ]{3}/.test(t)){continue}
  let first=true;
  for(const node of [...el.childNodes].filter(n=>n.nodeType===3)){
   let v=node.nodeValue.replace(/^\s*\d{2}\s*\/\s*/,'');
   v=v.replace(/[A-Za-zÁÉÍÓÚÜÑÖáéíóúüñö$][A-Za-zÁÉÍÓÚÜÑÖáéíóúüñö$0-9]*/g,w=>{if(KEEP_UPPER.has(w))return w;if(w==='ÖKEN')return 'Öken';const lw=w.toLocaleLowerCase('es');if(first){first=false;return lw.charAt(0).toLocaleUpperCase('es')+lw.slice(1)}return lw});
   if(v!==node.nodeValue)node.nodeValue=v;
  }
  el.dataset.okCase='1';
 }
}
OK.sentenceCase=sentenceCase;
let homeTimer=0;
function scheduleHomeIntel(tries=0){clearTimeout(homeTimer);homeTimer=setTimeout(()=>{if(view!=='dashboard')return;const home=document.querySelector('#view-dashboard .oken-home');if(!home){if(tries<20)scheduleHomeIntel(tries+1);return}if($('ok-home-intel'))return;const F=findings(analyze()).filter(f=>f.sev!=='info').slice(0,3);if(!F.length)return;const html=`<section class="ok-panel ok-home-intel" id="ok-home-intel" aria-label="Prioridades de Öken Intelligence"><header class="ok-panel-head"><div><span class="ok-kicker">ÖKEN INTELLIGENCE</span><h2>Lo que requiere tu atención</h2></div><button type="button" class="btn soft" data-view="estratega">Ver estrategias</button></header><ul class="ok-home-list">${F.map(f=>`<li class="sev-${f.sev}"><span class="ok-area">${esc(f.area)}</span><b>${esc(f.title)}</b>${natureTag(f.nature)}<button type="button" class="act" data-view="${esc(f.route)}">Abrir</button></li>`).join('')}</ul></section>`;const details=home.querySelector(':scope > .oken-home-details');if(details)details.insertAdjacentHTML('beforebegin',html);else home.insertAdjacentHTML('beforeend',html)},60)}
function labelTables(root){for(const t of root?.querySelectorAll('.ok-table')||[]){const heads=[...t.querySelectorAll('thead th')].map(th=>th.textContent.trim());for(const tr of t.querySelectorAll('tbody tr'))[...tr.children].forEach((td,i)=>{if(heads[i]&&i>0)td.dataset.label=heads[i]})}}
const previousViewSale=viewSale;
viewSale=function(id){
 previousViewSale.apply(this,arguments);const v=state.ventas.find(x=>x.id===id);const box=$('modal-content');if(!v||!box)return;
 const parts=[];
 if(v.impuestos)parts.push(`<div class="ok-line"><span>Base imponible</span><b>${money(v.impuestos.base)}</b></div><div class="ok-line"><span>ITBIS ${esc(v.impuestos.tasa)} % incluido</span><b>${money(v.impuestos.itbis)}</b></div>`);
 if(v.devoluciones?.length)parts.push(`<div class="ok-subtitle">Devoluciones</div>${v.devoluciones.map(r=>`<div class="ok-line"><span>${dateText(r.fecha)} · ${esc(r.motivo)} · ${r.lineas.map(l=>esc(l.nombre)+' ×'+l.cantidad).join(', ')}</span><b>−${money(r.valor)}${r.reembolso?` · reembolso ${money(r.reembolso)}`:''}</b></div>`).join('')}`);
 if(v.ts)parts.push(`<p class="subnote">Registrada ${new Date(v.ts).toLocaleString('es-DO')}${v.cajaSesionId?' · en turno de caja':''}</p>`);
 const canReturn=v.estado!=='Anulada'&&(v.detalle||[]).some(d=>n(d.cantidad)>0&&d.asignaciones?.length);
 box.insertAdjacentHTML('beforeend',`<section class="ok-sale-extra">${parts.join('')}${canReturn?`<div class="formfoot"><button type="button" class="btn soft" data-ok="return" data-id="${esc(v.id)}">Registrar devolución</button></div>`:''}</section>`);
};
if(typeof formPurchase==='function'){const previousPurchase=formPurchase;formPurchase=function(){previousPurchase.apply(this,arguments);const input=$('buy-provider');if(input){ensure();const list=document.createElement('datalist');list.id='ok-supplier-list';list.innerHTML=suppliers().map(s=>`<option value="${esc(s.name)}">`).join('');input.setAttribute('list','ok-supplier-list');input.after(list)}}}

function shortcuts(){modal('Atajos de teclado',`<div class="ok-keys">${[['Ctrl / ⌘ + K','Buscar en Öken'],['F2','Buscar o escanear en el POS'],['F6','Guardar ticket en espera'],['Alt + 1','Visión global'],['Alt + 2','Terminal POS'],['Alt + 3','Inventario'],['Alt + 4','Caja'],['Alt + 5','Öken Intelligence'],['Alt + 6','Öken Estratega'],['Alt + 7','Proveedores'],['Alt + 8','Integridad y respaldos'],['?','Mostrar esta ayuda'],['Esc','Cerrar ventana o panel']].map(([k,d])=>`<div><kbd>${esc(k)}</kbd><span>${esc(d)}</span></div>`).join('')}</div><div class="formfoot"><button type="button" class="btn primary" data-close="1">Entendido</button></div>`)}
OK.shortcuts=shortcuts;
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.repeat)return;
 const el=document.activeElement,editing=['INPUT','SELECT','TEXTAREA'].includes(el?.tagName)||el?.isContentEditable;
 if(e.altKey&&!e.shiftKey){const next={'5':'intelligence','6':'estratega','7':'proveedores','8':'integridad'}[e.key];if(next){e.preventDefault();go(next);return}}
 if(e.key==='?'&&!editing&&!document.querySelector('.modalback.open')){e.preventDefault();shortcuts()}
});
document.addEventListener('click',async e=>{
 const cmd=e.target.closest('[data-action="oken-shortcuts"]');if(cmd){e.preventDefault();e.stopImmediatePropagation();shortcuts();return}
 const b=e.target.closest('[data-ok]');if(!b)return;
 e.preventDefault();
 try{
  switch(b.dataset.ok){
   case 'open-session':formOpenSession();break;
   case 'close-session':formCloseSession();break;
   case 'cash-move':formCashMove();break;
   case 'go-caja':go('caja');break;
   case 'return':formReturn(b.dataset.id);break;
   case 'supplier-edit':formSupplier(b.dataset.key);break;
   case 'supplier-view':viewSupplier(b.dataset.key);break;
   case 'intel-area':intelArea=b.dataset.area;renderIntelligence();break;
   case 'adopt':await adopt(b.dataset.key);break;
   case 'dismiss':await change('Estrategia descartada temporalmente','estrategia',b.dataset.key,()=>{ensure();state.estrategias.push({id:uid('EST'),key:b.dataset.key,estado:'Descartada',hasta:okDateMinus(today(),-30),adoptadaEn:new Date().toISOString()})});break;
   case 'complete':await change('Estrategia completada','estrategia',b.dataset.id,()=>{const x=state.estrategias.find(s=>s.id===b.dataset.id);if(x){x.estado='Completada';x.completadaEn=new Date().toISOString();x.final=metricValue(analyze(),x.metrica).v}});break;
   case 'snap-now':await saveSnapshot();snapCache=null;toast('Copia local creada');renderIntegridad();break;
   case 'snap-restore':{const s=await getSnapshot(b.dataset.day);if(!s)throw Error('Copia no encontrada');previewImport({data:s.state},'copia automática del '+dateText(s.day));break}
   case 'snap-download':{const s=await getSnapshot(b.dataset.day);if(!s)throw Error('Copia no encontrada');downloadBlob(`Oken_copia_${s.day}.json`,JSON.stringify({format:OKEN_STORAGE.backupFormat,schema:3,exportedAt:s.savedAt,data:s.state},null,2),'application/json;charset=utf-8');break}
   case 'persist':{const ok=await navigator.storage?.persist?.();toast(ok?'Datos protegidos contra limpieza automática':'El navegador no concedió la protección',!ok);refreshTrustAsync();break}
   case 'demo-seed':await demoSeed();break;
  }
 }catch(err){console.error(err);toast(err.message||'Acción no disponible',true)}
},true);
document.addEventListener('submit',async e=>{
 const form=e.target.closest('[data-ok-form]');if(!form)return;e.preventDefault();e.stopImmediatePropagation();
 try{
  switch(form.dataset.okForm){
   case 'open-session':{const fondo=validateFinitePositive(val('ok-fund'),'Fondo inicial',true),op=val('ok-operator').trim();if(!op)throw Error('Indica el responsable');const id=uid('CAJ');if(await change('Caja abierta','caja',id,()=>{ensure();if(openSession())throw Error('Ya hay una caja abierta');state.cajaSesiones.push({id,estado:'Abierta',apertura:new Date().toISOString(),fondo:D(C(fondo)),operador:op,notaApertura:val('ok-note').trim(),movimientos:[]})}))closeModal();break}
   case 'cash-move':{const amount=validateFinitePositive(val('ok-move-amount'),'Importe'),reason=val('ok-move-reason').trim(),type=val('ok-move-type');if(!reason)throw Error('Indica el motivo');const s=openSession();if(!s)throw Error('No hay caja abierta');if(type==='Retiro'&&C(amount)>sessionSummary(s).expected)throw Error('El retiro supera el efectivo esperado en caja');if(await change('Movimiento de efectivo','caja',s.id,()=>{const x=state.cajaSesiones.find(y=>y.id===s.id);x.movimientos=x.movimientos||[];x.movimientos.push({id:uid('MCJ'),tipo:type,monto:D(C(amount)),motivo:reason,ts:new Date().toISOString()})}))closeModal();break}
   case 'close-session':{const s=openSession();if(!s)throw Error('No hay caja abierta');const counted=validateFinitePositive(val('ok-counted'),'Efectivo contado',true),withdraw=validateFinitePositive(val('ok-close-withdraw')||0,'Retiro',true),note=val('ok-close-note').trim();const m=sessionSummary(s),diff=C(counted)-m.expected;if(diff!==0&&!note)throw Error('Explica la diferencia en observaciones');if(C(withdraw)>C(counted))throw Error('El retiro no puede superar lo contado');const denoms={};document.querySelectorAll('[data-ok-denom]').forEach(i=>{if(n(i.value)>0)denoms[i.dataset.okDenom]=Math.floor(n(i.value))});if(await change('Caja cerrada','caja',s.id,()=>{const x=state.cajaSesiones.find(y=>y.id===s.id);Object.assign(x,{estado:'Cerrada',cierre:new Date().toISOString(),esperado:D(m.expected),contado:D(C(counted)),diferencia:D(diff),retiroCierre:D(C(withdraw)),notaCierre:note,denominaciones:denoms,resumen:{porMetodo:Object.fromEntries(Object.entries(m.byMethod).map(([k,c])=>[k,D(c)])),tickets:m.tickets,ventasEfectivo:D(m.cashSales),reembolsosEfectivo:D(m.cashRefunds)}})})){closeModal();toast(diff===0?'Caja cerrada y cuadrada':'Caja cerrada con diferencia de '+money(D(diff)),diff!==0)}break}
   case 'return':await submitReturn(form);break;
   case 'supplier':{const name=val('ok-sup-name').trim();if(!name)throw Error('Indica el nombre');const lead=validateFinitePositive(val('ok-sup-lead')||0,'Plazo',true);const id=form.dataset.id||uid('PRV');const dup=state.proveedores.find(p=>p.id!==id&&normKey(p.nombre)===normKey(name));if(dup)throw Error('Ya existe un proveedor con ese nombre');const obj={id,nombre:name,rnc:val('ok-sup-rnc').trim(),contacto:val('ok-sup-contact').trim(),telefono:val('ok-sup-phone').trim(),email:val('ok-sup-mail').trim(),plazo:Math.round(lead),condiciones:val('ok-sup-terms').trim(),notas:val('ok-sup-notes').trim()};if(await change('Proveedor guardado','proveedor',id,()=>{ensure();const i=state.proveedores.findIndex(p=>p.id===id);if(i>=0)state.proveedores[i]={...state.proveedores[i],...obj};else state.proveedores.push(obj)}))closeModal();break}
   case 'tax':{const rate=validateFinitePositive(val('ok-tax-rate'),'Tasa',true);if(rate>100)throw Error('Tasa no válida');await change('Configuración fiscal guardada','config','itbis',()=>{ensure();state.settings.itbis={activo:$('ok-tax-on').checked,tasa:rate}});break}
  }
 }catch(err){console.error(err);toast(err.message||'Revisa los campos',true)}
},true);
document.addEventListener('input',e=>{
 if(e.target.matches?.('[data-ok-denom],#ok-counted'))updateCloseDiff();
 if(e.target.matches?.('[data-ok-ret]'))updateReturnPreview();
 if(e.target.matches?.('#ok-sim-price,#ok-sim-units,#ok-sim-cost'))updateSim();
 if(e.target.matches?.('[data-ok-filter]')){const q=normalizeSearch(e.target.value);document.querySelectorAll(e.target.dataset.okFilter+' tbody tr').forEach(tr=>{tr.hidden=!!q&&!normalizeSearch(tr.textContent).includes(q)})}
});
document.addEventListener('change',e=>{if(e.target.id==='ok-sim-product')updateSim()});
window.addEventListener('online',()=>{toast('Conexión restablecida');if(view==='integridad')renderIntegridad()});
window.addEventListener('offline',()=>{toast('Sin conexión: Öken sigue operando y guardando en este dispositivo')});
if(CHORA_DEMO){document.title='Öken · Demostración';document.documentElement.dataset.okenEdition='demo'}
document.querySelector('meta[name="oken-version"]')?.setAttribute('content',OK_VERSION);
requestAnimationFrame(()=>{try{if(state){renderNav();render()}}catch(err){console.warn('Öken 12 init:',err)}});
})();
