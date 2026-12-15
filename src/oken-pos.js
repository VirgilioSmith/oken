/* Öken 22.13 · Punto de venta de escritorio.
   Mostrador rápido con caja (apertura, movimientos de efectivo, arqueo y cierre), búsqueda/escáner, descuentos
   dentro del máximo autorizado de cada producto, cobro mixto, cambio, ticket e historial del turno con devoluciones.
   No define reglas nuevas: confirma la venta con el mismo asiento que «Registrar venta» (FIFO, ITBIS incluido,
   movimientos de stock) y usa las sesiones de caja (state.cajaSesiones) y las devoluciones del motor existente. */
(function(){
  'use strict';
  if(typeof fifoAllocate!=='function'||typeof change!=='function'||!window.OkenCore?.sessionSummary||typeof modal!=='function')return;

  const OKC=window.OkenCore;
  const cents=x=>Math.round(n(x)*100+1e-6);
  const D2=c=>Math.round(c)/100;
  const METHODS=['Efectivo','Tarjeta','Transferencia','Otro'];
  const DENOMS=[2000,1000,500,200,100,50,25,10,5,1];
  const P={q:'',cat:'ALL',cart:[],client:'',pay:[],tab:'sell',note:'',dueQ:''};

  const openSess=()=>(state?.cajaSesiones||[]).find(s=>s.estado==='Abierta')||null;
  const timeOf=iso=>iso?new Date(iso).toLocaleTimeString('es-DO',{hour:'2-digit',minute:'2-digit'}):'—';
  const stamp=iso=>iso?new Date(iso).toLocaleString('es-DO',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'—';
  const taxRate=()=>{const c=state?.settings?.itbis;return c?.activo?Math.max(0,n(c.tasa)):0};
  const productName=id=>product(id)?.nombre||'Producto';
  const coId=()=>(typeof choraActive!=='undefined'&&choraActive?.id)||'x';
  const HK=()=>'oken.pos.holds.'+coId(),DK=()=>'oken.pos.draft.'+coId();
  const readJson=(st,k)=>{try{return JSON.parse(st.getItem(k)||'null')}catch(_){return null}};
  const writeJson=(st,k,v)=>{try{v===null?st.removeItem(k):st.setItem(k,JSON.stringify(v))}catch(_){}};
  const holds=()=>readJson(localStorage,HK())||[];
  const saveHolds=h=>writeJson(localStorage,HK(),h.length?h:null);
  /* Borrador: el ticket en curso sobrevive a una recarga de la página. */
  const saveDraft=()=>writeJson(sessionStorage,DK(),P.cart.length||P.note?{cart:P.cart,pay:P.pay,client:P.client,note:P.note}:null);
  function restoreDraft(){
    if(P.restored)return;P.restored=true;
    const d=readJson(sessionStorage,DK());if(!d||!Array.isArray(d.cart)||P.cart.length)return;
    P.cart=d.cart.filter(l=>product(l.pid)&&stock(l.pid)>0).map(l=>({...l,qty:Math.min(l.qty,stock(l.pid))}));
    P.pay=Array.isArray(d.pay)?d.pay:[];P.client=d.client||'';P.note=d.note||'';
  }
  /* «Más vendidos»: unidades de los últimos 90 días de las ventas registradas. */
  function topIds(){
    const since=new Date(Date.now()-90*864e5).toISOString().slice(0,10),u={};
    for(const v of state.ventas||[]){if(v.estado==='Anulada'||String(v.fecha)<since)continue;for(const d of v.detalle||[])u[d.productoId]=(u[d.productoId]||0)+n(d.cantidad)}
    return Object.entries(u).sort((a,b)=>b[1]-a[1]).map(x=>x[0]).filter(id=>{const p=product(id);return p&&p.activo!==false}).slice(0,8);
  }

  /* ── Cálculo del ticket (en céntimos para evitar errores de redondeo) ── */
  function totals(){
    const listC=sum(P.cart,l=>l.qty*cents(l.list)),totC=sum(P.cart,l=>l.qty*cents(l.price));
    const r=taxRate(),taxC=r?Math.round(totC*r/(100+r)):0;
    return {listC,totC,discC:listC-totC,taxC,units:sum(P.cart,l=>l.qty)};
  }
  const paidC=()=>sum(P.pay,r=>cents(r.a));

  /* ── Pantallas ── */
  function head(sub,acts=''){return `<header class="pg-head"><div><h1>Punto de venta</h1><p>${sub}</p></div>${acts?`<div class="pg-acts">${acts}</div>`:''}</header>`}

  function closedScreen(){
    const past=(state.cajaSesiones||[]).filter(s=>s.estado==='Cerrada').sort((a,b)=>String(b.cierre).localeCompare(String(a.cierre))).slice(0,6);
    const lastOp=(state.cajaSesiones||[]).slice(-1)[0]?.operador||'';
    return `<div class="pg pg-pos">${head('La caja está cerrada. Ábrela con el fondo inicial para empezar a vender.')}
<div class="pos-closed">
 <section class="pg-card pos-open-card"><div class="pg-card-h"><div><h2>Abrir caja</h2><p>Cada venta del mostrador queda ligada a este turno.</p></div></div>
  <form data-pos-form="open" class="pos-form">
   ${input('Fondo inicial · RD$','pos-fund','number','',{min:0,step:.01,required:true,placeholder:'0.00'})}
   ${input('Responsable de caja','pos-op','text',lastOp,{required:true})}
   ${textArea('Nota de apertura · opcional','pos-note','')}
   <button type="submit" class="btn primary pos-big">Abrir caja y empezar a vender</button>
  </form></section>
 <section class="pg-card"><div class="pg-card-h"><div><h2>Turnos anteriores</h2><p>Últimos cierres con su arqueo</p></div></div>
  ${past.length?`<div class="pg-tw"><table class="pg-table"><thead><tr><th>Cierre</th><th>Responsable</th><th class="num">Tickets</th><th class="num">Esperado</th><th class="num">Contado</th><th class="num">Diferencia</th></tr></thead><tbody>${past.map(s=>`<tr><td>${stamp(s.cierre)}</td><td>${safe(s.operador||'—')}</td><td class="num">${s.resumen?.tickets??'—'}</td><td class="num">${mon(s.esperado||0)}</td><td class="num">${mon(s.contado||0)}</td><td class="num ${n(s.diferencia)!==0?'is-neg':''}">${n(s.diferencia)===0?'Cuadrada':mon(s.diferencia)}</td></tr>`).join('')}</tbody></table></div>`:`<p class="pos-empty">Aún no hay turnos cerrados.</p>`}
 </section></div></div>`;
  }

  function sessionSales(s){return (state.ventas||[]).filter(v=>v.cajaSesionId===s.id).sort((a,b)=>String(b.ts||b.fecha).localeCompare(String(a.ts||a.fecha)))}

  function openScreen(s){
    const m=OKC.sessionSummary(s),sales=sessionSales(s).filter(v=>v.estado!=='Anulada');
    const cats=[...new Set(activeProducts().map(p=>p.categoria).filter(Boolean))].sort();
    return `<div class="pg pg-pos is-open${P.tab==='sell'?' is-sell':''}">${head(`Turno de ${safe(s.operador||'—')} · abierto a las ${timeOf(s.apertura)}`,`<button class="btn" data-pos="xcut">Corte X</button><button class="btn" data-pos="move">Movimiento de efectivo</button><button class="btn" data-pos="close">Cerrar caja</button>`)}
<div class="pos-bar"><div class="pos-seg" role="group" aria-label="Vista"><button type="button" aria-pressed="${P.tab==='sell'}" class="${P.tab==='sell'?'active':''}" data-pos="tab" data-tab="sell">Vender</button><button type="button" aria-pressed="${P.tab==='tickets'}" class="${P.tab==='tickets'?'active':''}" data-pos="tab" data-tab="tickets">Tickets del turno <span class="pos-n">${sales.length}</span></button><button type="button" aria-pressed="${P.tab==='due'}" class="${P.tab==='due'?'active':''}" data-pos="tab" data-tab="due">Cobros pendientes <span class="pos-n">${dueSales().length}</span></button></div>
<dl class="pos-stats"><div><dt>Ventas del turno</dt><dd>${mon(D2(m.total))}</dd></div><div><dt>Tickets</dt><dd>${m.tickets}</dd></div><div><dt>Fondo inicial</dt><dd>${mon(s.fondo||0)}</dd></div><div class="is-main"><dt>Efectivo esperado</dt><dd>${mon(D2(m.expected))}</dd></div></dl></div>
${P.tab==='sell'?`<div class="pos-main">
 <section class="pos-cat" aria-label="Catálogo">
  <div class="pos-search"><input id="pos-q" type="search" autocomplete="off" spellcheck="false" placeholder="Buscar producto, SKU o escanear código (F2)" aria-label="Buscar producto o escanear código" value="${safe(P.q)}"><kbd>F2</kbd></div>
  <div class="pos-chips" id="pos-chips">${chips(cats)}</div>
  <div class="pos-grid" id="pos-grid">${grid()}</div>
 </section>
 <aside class="pos-ticket" id="pos-ticket" aria-label="Ticket">${ticket()}</aside>
</div>
<p class="pos-keys"><span><kbd>F2</kbd> Buscar</span><span><kbd>Enter</kbd> Agrega</span><span><kbd>3*SKU</kbd> Cantidad</span><span><kbd>F4</kbd> Cliente</span><span><kbd>F8</kbd> En espera</span><span><kbd>F9</kbd> Cobrar</span><span><kbd>F10</kbd> Corte X</span><span><kbd>Esc</kbd> Limpia</span></p>`:P.tab==='due'?dueTab():ticketsTab(s,sales)}
</div>`;
  }

  function chips(cats){
    const all=activeProducts(),top=topIds();
    return [['ALL','Todo',all.length],...(top.length?[['TOP','★ Más vendidos',top.length]]:[]),...cats.map(c=>[c,c,all.filter(p=>p.categoria===c).length])].map(([k,l,c])=>`<button type="button" data-pos="cat" data-cat="${safe(k)}" class="${P.cat===k?'active':''}" aria-pressed="${P.cat===k}">${safe(l)} <span>${c}</span></button>`).join('');
  }

  function visibleProducts(){
    const q=P.q.trim().toLowerCase().replace(/^\d+\s*[*x]\s*/,'');
    const top=P.cat==='TOP'?topIds():null;
    if(top)return top.map(id=>product(id)).filter(p=>!q||[p.nombre,p.sku].some(x=>String(x||'').toLowerCase().includes(q)));
    return activeProducts().filter(p=>(P.cat==='ALL'||p.categoria===P.cat)&&(!q||[p.nombre,p.sku,p.categoria,p.grupo].some(x=>String(x||'').toLowerCase().includes(q)))).sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre),'es'));
  }

  function grid(){
    const list=visibleProducts();
    if(!list.length)return `<p class="pos-empty">No hay productos que coincidan con la búsqueda.</p>`;
    return list.map(p=>{
      const st=stock(p.id),inCart=sum(P.cart.filter(l=>l.pid===p.id),l=>l.qty),out=st<=0,low=!out&&st<=n(p.minStock);
      return `<button type="button" class="pos-item${out?' is-out':''}" data-pos="add" data-id="${safe(p.id)}" ${out?'disabled':''} aria-label="Agregar ${safe(p.nombre)}">
 ${inCart?`<i class="pos-item-n">${inCart}</i>`:''}<span class="pos-item-cat">${safe(p.categoria||'General')}</span><strong>${safe(p.nombre)}</strong><small>${safe(p.sku||'')}</small>
 <span class="pos-item-foot"><b>${mon(p.precio)}</b><em class="${out?'is-out':low?'is-low':''}">${out?'Agotado':low?'Quedan '+st:st+' en stock'}</em></span></button>`}).join('');
  }

  function lineHtml(l,i){
    const p=product(l.pid),max=n(p?.descuentoMax),st=stock(l.pid);
    return `<li class="pos-line"><div class="pos-line-main"><strong>${safe(l.name)}</strong><small>${mon(l.price)}${l.disc?` <s>${mon(l.list)}</s> −${l.disc}%`:''}</small></div>
 <div class="pos-qty" role="group" aria-label="Cantidad de ${safe(l.name)}"><button type="button" data-pos="dec" data-i="${i}" aria-label="Menos">−</button><input type="number" min="1" max="${st}" step="1" value="${l.qty}" data-pos-qty="${i}" aria-label="Cantidad"><button type="button" data-pos="inc" data-i="${i}" aria-label="Más" ${l.qty>=st?'disabled':''}>＋</button></div>
 ${max>0?`<label class="pos-disc"><span>Desc.</span><input type="number" min="0" max="${max}" step="1" value="${l.disc||0}" data-pos-disc="${i}" aria-label="Descuento de ${safe(l.name)} (máx. ${max}%)"><em>%</em></label>`:'<span class="pos-disc is-none">Sin desc.</span>'}
 <b class="pos-line-total">${mon(D2(l.qty*cents(l.price)))}</b><button type="button" class="pos-x" data-pos="del" data-i="${i}" aria-label="Quitar ${safe(l.name)}">×</button></li>`;
  }

  function ticket(){
    const t=totals(),rate=taxRate();
    return `<header class="pos-t-head"><h2>Ticket</h2><div class="pos-t-acts"><button type="button" class="pos-chipbtn" data-pos="holds" title="Tickets en espera (F8)">En espera${holds().length?` <span class="pos-n">${holds().length}</span>`:''}</button>${P.cart.length?`<button type="button" class="pos-chipbtn" data-pos="hold" title="Poner este ticket en espera (F8)">Pausar</button><button type="button" class="pos-link" data-pos="clear">Vaciar</button>`:''}</div></header>
<label class="pos-client"><span>Cliente</span><select id="pos-client" aria-label="Cliente"><option value="">Consumidor final</option>${(state.clientes||[]).map(c=>`<option value="${safe(c.id)}" ${P.client===c.id?'selected':''}>${safe(c.nombre)}</option>`).join('')}</select></label>
<div class="pos-lines-wrap" id="pos-lines">${linesBlock()}</div>
<input class="pos-note" id="pos-note" type="text" maxlength="140" placeholder="Nota del ticket · opcional" aria-label="Nota del ticket" value="${safe(P.note)}">
<dl class="pos-sum" id="pos-sum">${sumBlock(t,rate)}</dl>
<div class="pos-pay" id="pos-pay">${payBlock()}</div>
<div class="pos-foot"><div class="pos-bal" id="pos-bal" aria-live="polite">${balBlock()}</div>
<button type="button" class="pos-charge" id="pos-charge" data-pos="charge" ${P.cart.length?'':'disabled'}>${chargeLabel()}</button></div>`;
  }
  const linesBlock=()=>P.cart.length?`<ul class="pos-lines">${P.cart.map(lineHtml).join('')}</ul>`:`<div class="pos-empty-t"><strong>Ticket vacío</strong><span>Toca un producto o escanea un código.</span></div>`;
  const sumBlock=(t,rate)=>`<div><dt>${t.units} unidad${t.units===1?'':'es'}</dt><dd>${mon(D2(t.listC))}</dd></div>${t.discC?`<div><dt>Descuentos</dt><dd class="is-disc">−${mon(D2(t.discC))}</dd></div>`:''}${rate?`<div><dt>ITBIS incluido (${rate}%)</dt><dd>${mon(D2(t.taxC))}</dd></div>`:''}<div class="is-total"><dt>Total</dt><dd>${mon(D2(t.totC))}</dd></div>`;

  function payBlock(){
    const t=totals();if(!P.cart.length)return '';
    const rows=P.pay.map((r,i)=>`<div class="pos-pay-row"><span>${r.m}</span><input type="number" min="0" step="0.01" inputmode="decimal" value="${safe(r.a)}" data-pos-pay="${i}" aria-label="Importe en ${r.m}"><button type="button" class="pos-x" data-pos="paydel" data-i="${i}" aria-label="Quitar pago en ${r.m}">×</button>${r.m!=='Efectivo'?`<input class="pos-ref" type="text" maxlength="40" placeholder="Referencia / autorización · opcional" value="${safe(r.ref||'')}" data-pos-ref="${i}" aria-label="Referencia del pago en ${r.m}">`:''}</div>`).join('');
    return `<div class="pos-pay-h">Cobro</div><div class="pos-pay-quick">${METHODS.map(m=>`<button type="button" data-pos="paym" data-m="${m}">${m}</button>`).join('')}</div>
${P.pay.some(r=>r.m==='Efectivo')?`<div class="pos-tender"><span>Recibido</span>${[100,500,1000,2000,5000].map(v=>`<button type="button" data-pos="tender" data-v="${v}">${v.toLocaleString('es-DO')}</button>`).join('')}</div>`:''}
<div class="pos-pay-rows">${rows}</div>`;
  }

  function balParts(){
    const t=totals(),paid=paidC(),left=t.totC-paid;
    return {t,paid,left};
  }
  function balBlock(){
    if(!P.cart.length)return '';
    const {paid,left}=balParts();
    if(!P.pay.length||paid===0)return `<span>Selecciona cómo paga el cliente</span>`;
    if(left>0)return `<span>${P.client?'Quedará por cobrar':'Falta'}</span><b class="is-due">${mon(D2(left))}</b>`;
    if(left<0)return `<span>Cambio a devolver</span><b class="is-change">${mon(D2(-left))}</b>`;
    return `<span>Cobro exacto</span><b class="is-ok">${mon(0)}</b>`;
  }
  function chargeLabel(){
    const {t,paid,left}=balParts();
    if(!P.cart.length)return 'Cobrar';
    const credit=left>0&&P.client;
    return `${credit?(paid>0?'Cobrar parcial':'Registrar a crédito'):'Cobrar'} <b>${mon(D2(credit&&paid>0?paid:t.totC))}</b><kbd>F9</kbd>`;
  }
  function canCharge(){
    if(!P.cart.length)return false;
    const {left,paid}=balParts();
    if(left<=0)return paid>0||totals().totC===0;
    return !!P.client;
  }

  function ticketsTab(s,sales){
    return `<section class="pg-card pos-tickets"><div class="pg-card-h"><div><h2>Tickets del turno</h2><p>Ventas hechas desde esta caja. Las devoluciones salen de aquí.</p></div></div>
${sales.length?`<div class="pg-tw"><table class="pg-table"><thead><tr><th>Hora</th><th>Ticket</th><th>Cliente</th><th>Cobro</th><th class="num">Total</th><th>Estado</th><th><span class="sr-only">Acciones</span></th></tr></thead><tbody>${sales.map(v=>`<tr><td>${timeOf(v.ts)}</td><td><strong>${safe(String(v.id).slice(-8))}</strong></td><td>${safe(v.cliente||'Consumidor final')}</td><td>${safe([...new Set((v.pagos||[]).filter(p=>n(p.monto)>0).map(p=>p.metodo))].join(' + ')||'—')}</td><td class="num">${mon(v.total)}</td><td><span class="pg-chip">${safe(v.estado)}</span></td><td><div class="pg-row-acts"><button data-pos="view" data-id="${safe(v.id)}">Ver</button><button data-pos="return" data-id="${safe(v.id)}">Devolver</button></div></td></tr>`).join('')}</tbody></table></div>`:`<p class="pos-empty">Todavía no hay ventas en este turno.</p>`}</section>`;
  }

  /* ── Cobros pendientes (saldos de ventas a crédito) ── */
  const dueOf=v=>round(n(v.total)-n(v.cobrado??v.total));
  function dueSales(){return (state.ventas||[]).filter(v=>v.estado!=='Anulada'&&dueOf(v)>0.004).sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha)))}
  function dueRows(){
    const q=P.dueQ.trim().toLowerCase(),list=dueSales().filter(v=>!q||String(v.cliente||'Consumidor final').toLowerCase().includes(q)||String(v.id).toLowerCase().includes(q));
    if(!list.length)return `<p class="pos-empty">${q?'Ningún saldo coincide con la búsqueda.':'No hay saldos pendientes de cobro.'}</p>`;
    const now=Date.now();
    return `<div class="pg-tw"><table class="pg-table"><thead><tr><th>Fecha</th><th>Cliente</th><th>Ticket</th><th class="num">Total</th><th class="num">Pendiente</th><th class="num">Antigüedad</th><th><span class="sr-only">Acción</span></th></tr></thead><tbody>${list.slice(0,200).map(v=>{const days=Math.max(0,Math.floor((now-new Date(v.fecha+'T12:00:00'))/864e5));return `<tr><td>${dateText(v.fecha)}</td><td><strong>${safe(v.cliente||'Consumidor final')}</strong></td><td>${safe(String(v.id).slice(-8))}</td><td class="num">${mon(v.total)}</td><td class="num is-neg">${mon(dueOf(v))}</td><td class="num">${days} d</td><td><div class="pg-row-acts"><button data-pos="collect" data-id="${safe(v.id)}">Cobrar</button></div></td></tr>`}).join('')}</tbody></table></div>${list.length>200?`<p class="pos-empty">Se muestran los 200 más antiguos. Filtra por cliente para ver el resto.</p>`:''}`;
  }
  function dueTab(){
    const list=dueSales(),total=sum(list,dueOf);
    return `<section class="pg-card pos-tickets"><div class="pg-card-h"><div><h2>Cobros pendientes</h2><p>${list.length} saldo${list.length===1?'':'s'} por ${mon(total)}. El cobro entra en el efectivo esperado de esta caja si se paga en efectivo.</p></div><input id="pos-due-q" class="pos-dueq" type="search" placeholder="Filtrar por cliente o ticket" aria-label="Filtrar saldos" value="${safe(P.dueQ)}"></div><div id="pos-due-list">${dueRows()}</div></section>`;
  }
  function collectForm(id){
    const v=(state.ventas||[]).find(x=>x.id===id);if(!v)return;
    modal('Cobrar saldo',`<form data-pos-form="collect" data-id="${safe(id)}" class="pos-form"><dl class="pg-ledger"><div><dt>Cliente</dt><dd>${safe(v.cliente||'Consumidor final')}</dd></div><div><dt>Ticket</dt><dd>${safe(String(v.id).slice(-8))} · ${dateText(v.fecha)}</dd></div><div><dt>Total</dt><dd>${mon(v.total)}</dd></div><div class="is-total"><dt>Saldo pendiente</dt><dd>${mon(dueOf(v))}</dd></div></dl>
${input('Importe a cobrar · RD$','pos-c-amount','number',dueOf(v),{min:0,step:.01,required:true})}${select('Medio de pago','pos-c-method',METHODS,'Efectivo','')}${input('Referencia · opcional','pos-c-ref','text','')}${footButtons('Registrar cobro')}</form>`);
  }
  async function saveCollect(f){
    const id=f.dataset.id,s=openSess();if(!s)throw Error('Abre la caja para cobrar');
    const v0=(state.ventas||[]).find(x=>x.id===id);if(!v0||v0.estado==='Anulada')throw Error('Factura no activa');
    const amount=n($('pos-c-amount').value),due=dueOf(v0),method=$('pos-c-method').value,ref=$('pos-c-ref').value.trim();
    if(!(amount>0))throw Error('Indica un importe mayor que cero');
    if(amount>due+0.004)throw Error('El pago excede el saldo pendiente');
    const ok=await change('Cobro asociado a factura','cobro',id,()=>{const v=state.ventas.find(x=>x.id===id);v.cobrado=round(n(v.cobrado??v.total)+amount);v.pagos=v.pagos||[];v.pagos.push({id:uid('PAG'),fecha:today(),metodo:method,referencia:ref,monto:round(amount),cajaSesionId:s.id});v.estado=round(v.cobrado)>=round(v.total)?'Pagada':'Parcialmente pagada'});
    if(ok){closeModal();toast('Cobro registrado en la caja');}
    return ok;
  }

  /* ── Tickets en espera ── */
  function holdCurrent(silent=false){
    if(!P.cart.length){if(!silent)toast('El ticket está vacío',true);return false}
    const h=holds();h.unshift({id:uid('ESP'),ts:new Date().toISOString(),client:P.client,note:P.note,cart:P.cart,pay:[],});
    saveHolds(h);P.cart=[];P.pay=[];P.client='';P.note='';saveDraft();paintTicketFull();if(!silent)toast('Ticket en espera');return true;
  }
  function holdTotal(h){return D2(sum(h.cart,l=>l.qty*cents(l.price)))}
  function holdsModal(){
    const h=holds();
    modal('Tickets en espera',h.length?`<div class="pos-holds">${h.map(x=>`<div class="pos-hold"><div><strong>${safe((state.clientes||[]).find(c=>c.id===x.client)?.nombre||'Consumidor final')}</strong><small>${timeOf(x.ts)} · ${sum(x.cart,l=>l.qty)} unidades · ${x.cart.slice(0,2).map(l=>safe(l.name)).join(', ')}${x.cart.length>2?'…':''}</small></div><b>${mon(holdTotal(x))}</b><div class="pg-row-acts"><button data-pos="recall" data-id="${safe(x.id)}">Recuperar</button><button data-pos="dropHold" data-id="${safe(x.id)}">Descartar</button></div></div>`).join('')}</div>`:`<p class="pos-empty">No hay tickets en espera.</p>`);
  }
  function recall(id){
    const h=holds(),x=h.find(y=>y.id===id);if(!x)return;
    if(P.cart.length)holdCurrent(true);
    const rest=holds().filter(y=>y.id!==id);saveHolds(rest);
    const cart=x.cart.filter(l=>product(l.pid)&&stock(l.pid)>0).map(l=>({...l,qty:Math.min(l.qty,stock(l.pid))}));
    if(cart.length<x.cart.length||cart.some((l,i)=>l.qty<x.cart[i]?.qty))toast('Algunos productos ya no tienen el stock del ticket: se ajustaron las cantidades',true);
    P.cart=cart;P.client=x.client||'';P.note=x.note||'';P.pay=[];saveDraft();closeModal();paintTicketFull();
  }
  function paintTicketFull(){const t=$('pos-ticket');if(t){t.innerHTML=ticket()}paintGrid();const b=$('view-pos')?.querySelector('.pos-seg');}

  /* ── Corte X: resumen parcial sin cerrar ── */
  function xCut(){
    const s=openSess();if(!s)return;const m=OKC.sessionSummary(s);
    const devs=(state.ventas||[]).flatMap(v=>(v.devoluciones||[]).filter(d=>d.cajaSesionId===s.id));
    const co=(typeof choraActive!=='undefined'&&choraActive?.name)||'Öken';
    const methods=Object.entries(m.byMethod).map(([k,c])=>`<div><span>${safe(k)}</span><b>${c<0?'−':''}${mon(D2(Math.abs(c)))}</b></div>`).join('');
    modal('Corte X · turno en curso',`<div class="pos-receipt" id="pos-receipt"><header><strong>${safe(co)}</strong><span>Corte X · ${stamp(new Date().toISOString())}</span><span>Caja de ${safe(s.operador||'—')} · abierta ${stamp(s.apertura)}</span></header>
<div class="pos-r-sum"><div><span>Tickets</span><b>${m.tickets}</b></div><div><span>Fondo inicial</span><b>${mon(s.fondo||0)}</b></div>${methods||'<div><span>Sin cobros</span><b>—</b></div>'}<div><span>Devoluciones</span><b>${devs.length} · ${mon(sum(devs,d=>d.valor))}</b></div>${m.ins?`<div><span>Ingresos de efectivo</span><b>${mon(D2(m.ins))}</b></div>`:''}${m.outs?`<div><span>Retiros</span><b>−${mon(D2(m.outs))}</b></div>`:''}<div class="is-total"><span>Efectivo esperado</span><b>${mon(D2(m.expected))}</b></div></div><footer>El corte X no cierra la caja</footer></div>
<div class="formfoot"><button type="button" class="btn soft" data-pos="print">Imprimir</button><button type="button" class="btn primary" data-close="1">Cerrar</button></div>`);
  }

  /* ── Pintado ── */
  function paintAll(){
    const root=$('view-pos');if(!root||!state)return;
    const hadFocus=document.activeElement?.id==='pos-q';
    const s=openSess();
    if(s)restoreDraft();
    root.innerHTML=s?openScreen(s):closedScreen();
    if(hadFocus)$('pos-q')?.focus();
  }
  const toCounter=()=>{};
  function paintGrid(){const g=$('pos-grid');if(g)g.innerHTML=grid();const c=$('pos-chips');if(c)c.innerHTML=chips([...new Set(activeProducts().map(p=>p.categoria).filter(Boolean))].sort())}
  let hadItems=false;
  function paintLines(){const has=P.cart.length>0;if(has&&!hadItems)setTimeout(toCounter,30);hadItems=has;const l=$('pos-lines');if(l)l.innerHTML=linesBlock();paintSum();paintPay();paintGrid()}
  function paintSum(){const t=totals();const el=$('pos-sum');if(el)el.innerHTML=sumBlock(t,taxRate());paintBal()}
  function paintPay(){const el=$('pos-pay');if(el)el.innerHTML=payBlock();paintBal()}
  function paintBal(){saveDraft();const b=$('pos-bal');if(b)b.innerHTML=balBlock();const c=$('pos-charge');if(c){c.innerHTML=chargeLabel();c.disabled=!P.cart.length}}
  function paintKpis(){}

  /* ── Acciones del ticket ── */
  function addProduct(pid,qty=1){
    const p=product(pid);if(!p)return false;
    const st=stock(pid),line=P.cart.find(l=>l.pid===pid);
    const want=(line?.qty||0)+qty;
    if(want>st){toast(st<=0?`${p.nombre} está agotado`:`Stock insuficiente: quedan ${st} de ${p.nombre}`,true);return false}
    if(line)line.qty=want;else P.cart.push({pid,name:p.nombre,qty,list:round(p.precio),price:round(p.precio),disc:0});
    autoPay();paintLines();return true;
  }
  /* Con un solo medio elegido, el importe sigue al total mientras se arma el ticket. */
  function autoPay(){
    if(P.pay.length===1&&P.pay[0].auto){P.pay[0].a=String(totals().totC/100)}
  }
  function setQty(i,q){
    const l=P.cart[i];if(!l)return;
    q=Math.floor(n(q));if(q<=0){P.cart.splice(i,1);autoPay();paintLines();return}
    const st=stock(l.pid);if(q>st){toast(`Stock insuficiente: quedan ${st}`,true);q=st}
    l.qty=q;autoPay();paintLines();
  }
  function setDisc(i,d){
    const l=P.cart[i];if(!l)return;const p=product(l.pid),max=n(p?.descuentoMax);
    d=Math.max(0,Math.min(max,Math.round(n(d))));
    l.disc=d;l.price=round(l.list*(1-d/100));
    autoPay();paintSum();paintPay();
    const li=$('pos-lines')?.querySelectorAll('.pos-line')[i];if(li){li.querySelector('.pos-line-total').textContent=mon(D2(l.qty*cents(l.price)));li.querySelector('.pos-line-main small').innerHTML=`${mon(l.price)}${l.disc?` <s>${mon(l.list)}</s> −${l.disc}%`:''}`}
  }
  function payMethod(m){
    const t=totals().totC,others=sum(P.pay.filter(r=>r.m!==m),r=>cents(r.a)),rest=Math.max(0,t-others);
    const row=P.pay.find(r=>r.m===m);
    if(row){row.a=String(rest/100);row.auto=false}else P.pay.push({m,a:String(rest/100),auto:P.pay.length===0});
    paintPay();
  }
  function tender(v){
    let row=P.pay.find(r=>r.m==='Efectivo');if(!row){row={m:'Efectivo',a:'',auto:false};P.pay.unshift(row)}
    const others=sum(P.pay.filter(r=>r!==row),r=>cents(r.a));
    row.a=String(Math.max(v,0));row.auto=false;
    paintPay();
  }

  /* ── Confirmar venta (mismo asiento que «Registrar venta» + sesión de caja) ── */
  async function checkout(){
    const s=openSess();if(!s){toast('Abre la caja para vender',true);return}
    if(!P.cart.length){toast('El ticket está vacío',true);return}
    const t=totals(),totC=t.totC;
    let rows=P.pay.map(r=>({m:r.m,c:cents(r.a),ref:(r.ref||'').trim()})).filter(r=>r.c>0);
    const paid=sum(rows,r=>r.c);let changeC=0;
    if(paid>totC){
      let extra=paid-totC;changeC=extra;
      const cash=sum(rows.filter(r=>r.m==='Efectivo'),r=>r.c);
      if(extra>cash){toast('El exceso solo se puede devolver en efectivo: ajusta los importes',true);return}
      for(let i=rows.length-1;i>=0&&extra>0;i--)if(rows[i].m==='Efectivo'){const cut=Math.min(extra,rows[i].c);rows[i].c-=cut;extra-=cut}
      rows=rows.filter(r=>r.c>0);
    }
    const chargedC=sum(rows,r=>r.c);
    if(chargedC<totC&&!P.client){toast('Sin cliente, el ticket debe cobrarse completo',true);return}
    if(chargedC===0&&totC>0&&!P.client){toast('Indica cómo paga el cliente',true);return}
    const date=today(),saleId=uid('VNT');
    const work=P.cart.map(l=>({productoId:l.pid,nombre:l.name,cantidad:l.qty,precio:round(l.price),precioLista:round(l.list),descuentoPct:l.disc||0}));
    const total=D2(totC),charged=D2(chargedC);
    const main=[...rows].sort((a,b)=>b.c-a.c)[0]?.m||'Efectivo';
    let ok=false;
    try{
      ok=await change('Venta confirmada con FIFO','venta',saleId,()=>{
        const allocate=fifoAllocate(work);
        const det=work.map((it,i)=>({...it,neto:round(it.cantidad*it.precio),costo_fifo:round(sum(allocate.allocations[i],x=>x.costo)),asignaciones:allocate.allocations[i],segment:{nicho:product(it.productoId)?.nicho,grupo:product(it.productoId)?.grupo,categoria:product(it.productoId)?.categoria}}));
        state.compras=allocate.copied;
        const cli=(state.clientes||[]).find(c=>c.id===P.client);
        const sale={id:saleId,fecha:date,clienteId:P.client,cliente:cli?.nombre||'',detalle:det,total,costo_fifo:round(sum(det,x=>x.costo_fifo)),costoEnvio:0,cobrado:charged,metodoPago:main,
          pagos:rows.map(r=>({id:uid('PAG'),fecha:date,monto:D2(r.c),metodo:r.m,...(r.ref?{referencia:r.ref}:{}),cajaSesionId:s.id})),
          estado:chargedC>=totC?'Pagada':chargedC>0?'Parcialmente pagada':'Pendiente de cobro',campanaId:'',anuncioId:'',is_agendada:false,tipoEntrega:'Local',lugarEnvio:'',fecha_entrega:'',hora_entrega:'',repartidor:'',prioridad:'',notas_agenda:'',estado_entrega:'Entregada',historial_estados:[],
          cajaSesionId:s.id,origen:'pos',...(P.note.trim()?{notaPOS:P.note.trim()}:{})};
        state.ventas.push(sale);
        for(const d of det)for(const a of d.asignaciones)state.stockMovements.push({id:uid('MOV'),fecha:date,productoId:d.productoId,loteId:a.loteId,ventaId:saleId,tipo:'Venta FIFO',cantidad:-a.cantidad,costo:a.costo});
      });
    }catch(e){console.error(e);toast(e.message||'No se pudo registrar la venta',true);return}
    if(!ok)return;
    const snapshot={id:saleId,changeC,tenderC:paid};
    P.cart=[];P.pay=[];P.client='';P.q='';P.note='';saveDraft();
    paintAll();
    receipt(saleId,snapshot);
  }

  /* ── Ticket impreso / consulta ── */
  function receipt(id,extra=null){
    const v=(state.ventas||[]).find(x=>x.id===id);if(!v)return;
    const co=(typeof choraActive!=='undefined'&&choraActive?.name)||'Öken';
    const lines=(v.detalle||[]).map(d=>`<tr><td>${safe(d.nombre)}<small>${d.cantidad} × ${mon(d.precio)}${d.descuentoPct?` · −${d.descuentoPct}%`:''}</small></td><td class="num">${mon(d.neto)}</td></tr>`).join('');
    const pays=(v.pagos||[]).filter(p=>n(p.monto)!==0).map(p=>`<div><span>${safe(p.metodo)}${p.referencia?' · '+safe(p.referencia):''}${n(p.monto)<0?' (reembolso)':''}</span><b>${mon(p.monto)}</b></div>`).join('');
    const tax=v.impuestos?`<div><span>ITBIS incluido (${v.impuestos.tasa}%)</span><b>${mon(v.impuestos.itbis)}</b></div>`:'';
    const due=D2(cents(v.total)-cents(v.cobrado));
    modal(extra?'Venta registrada':'Ticket '+String(v.id).slice(-8),`<div class="pos-receipt" id="pos-receipt">
 <header><strong>${safe(co)}</strong><span>Ticket ${safe(String(v.id).slice(-8))} · ${stamp(v.ts||v.fecha)}</span>${v.cliente?`<span>Cliente: ${safe(v.cliente)}</span>`:''}${v.notaPOS?`<span>Nota: ${safe(v.notaPOS)}</span>`:''}</header>
 <table><tbody>${lines}</tbody></table>
 <div class="pos-r-sum">${tax}<div class="is-total"><span>Total</span><b>${mon(v.total)}</b></div>${pays}${extra&&extra.changeC?`<div><span>Cambio</span><b>${mon(D2(extra.changeC))}</b></div>`:''}${due>0?`<div class="is-due"><span>Por cobrar</span><b>${mon(due)}</b></div>`:''}</div>
 <footer>Gracias por su compra</footer></div>
 <div class="formfoot"><button type="button" class="btn soft" data-pos="print">Imprimir ticket</button>${extra?'':`<button type="button" class="btn soft" data-pos="return" data-id="${safe(v.id)}">Devolver</button>`}<button type="button" class="btn primary" data-pos="newsale">${extra?'Nueva venta':'Cerrar'}</button></div>`);
  }

  /* ── Caja: abrir, movimientos y cierre ── */
  async function openCash(){
    const fund=n($('pos-fund')?.value),op=($('pos-op')?.value||'').trim();
    if(!(fund>=0)||$('pos-fund')?.value==='')throw Error('Indica el fondo inicial (puede ser 0)');
    if(!op)throw Error('Indica el responsable de caja');
    const id=uid('CAJ');
    await change('Caja abierta','caja',id,()=>{if((state.cajaSesiones||[]).some(x=>x.estado==='Abierta'))throw Error('Ya hay una caja abierta');state.cajaSesiones.push({id,estado:'Abierta',apertura:new Date().toISOString(),fondo:D2(cents(fund)),operador:op,notaApertura:($('pos-note')?.value||'').trim(),movimientos:[]})});
  }
  function moveForm(){
    modal('Movimiento de efectivo',`<form data-pos-form="move" class="pos-form"><p class="subnote">Registra dinero que entra o sale de la caja fuera de una venta (cambio extra, retiro a bóveda, pago de un gasto menor).</p>
${select('Tipo','pos-move-type',['Ingreso','Retiro'],'Ingreso','')}${input('Importe · RD$','pos-move-amount','number','',{min:0,step:.01,required:true})}${input('Motivo','pos-move-reason','text','',{required:true})}${footButtons('Registrar movimiento')}</form>`);
  }
  async function saveMove(){
    const s=openSess();if(!s)throw Error('No hay caja abierta');
    const amount=n($('pos-move-amount').value),type=$('pos-move-type').value,reason=$('pos-move-reason').value.trim();
    if(!(amount>0))throw Error('Indica un importe mayor que cero');if(!reason)throw Error('Indica el motivo');
    if(type==='Retiro'&&cents(amount)>OKC.sessionSummary(s).expected)throw Error('El retiro supera el efectivo esperado en caja');
    return change('Movimiento de efectivo','caja',s.id,()=>{const x=state.cajaSesiones.find(y=>y.id===s.id);x.movimientos=x.movimientos||[];x.movimientos.push({id:uid('MCJ'),tipo:type,monto:D2(cents(amount)),motivo:reason,ts:new Date().toISOString()})});
  }
  function closeForm(){
    const s=openSess();if(!s)return;const m=OKC.sessionSummary(s);
    modal('Cerrar caja y arqueo',`<form data-pos-form="close" class="pos-form pos-close">
<dl class="pg-ledger">
<div><dt>Fondo inicial</dt><dd>${mon(s.fondo||0)}</dd></div>
<div><dt>Ventas en efectivo</dt><dd>${mon(D2(m.cashSales))}</dd></div>
${m.cashRefunds?`<div><dt>Reembolsos en efectivo</dt><dd>−${mon(D2(Math.abs(m.cashRefunds)))}</dd></div>`:''}
${m.ins?`<div><dt>Ingresos de efectivo</dt><dd>${mon(D2(m.ins))}</dd></div>`:''}${m.outs?`<div><dt>Retiros</dt><dd>−${mon(D2(m.outs))}</dd></div>`:''}
<div class="is-total"><dt>Efectivo esperado</dt><dd>${mon(D2(m.expected))}</dd></div></dl>
<p class="subnote">Otros medios del turno: ${Object.entries(m.byMethod).filter(([k])=>k!=='Efectivo').map(([k,c])=>`${safe(k)} ${mon(D2(c))}`).join(' · ')||'ninguno'} · ${m.tickets} ticket${m.tickets===1?'':'s'}.</p>
<h4>Conteo por denominación · opcional</h4>
<div class="pos-denoms">${DENOMS.map(d=>`<label><span>${d.toLocaleString('es-DO')}</span><input type="number" min="0" step="1" data-pos-denom="${d}" aria-label="Billetes o monedas de ${d}"></label>`).join('')}</div>
<div class="formgrid">${input('Efectivo contado · RD$','pos-counted','number','',{min:0,step:.01,required:true})}${input('Retiro al cierre · RD$','pos-close-withdraw','number',0,{min:0,step:.01})}</div>
<div class="pos-diff" id="pos-diff" aria-live="polite">Cuenta el efectivo para ver la diferencia.</div>
${textArea('Observaciones · obligatorias si hay diferencia','pos-close-note','')}
${footButtons('Cerrar caja')}</form>`);
  }
  function updateDiff(){
    const s=openSess();if(!s)return;const m=OKC.sessionSummary(s),el=$('pos-diff'),c=$('pos-counted');if(!el||!c||c.value==='')return;
    const diff=cents(c.value)-m.expected;
    el.className='pos-diff '+(diff===0?'is-ok':'is-bad');
    el.textContent=diff===0?'La caja cuadra exactamente.':(diff>0?'Sobrante de ':'Faltante de ')+mon(D2(Math.abs(diff)));
  }
  async function closeCash(){
    const s=openSess();if(!s)throw Error('No hay caja abierta');
    const counted=n($('pos-counted').value),withdraw=n($('pos-close-withdraw').value||0),note=$('pos-close-note').value.trim();
    if($('pos-counted').value===''||counted<0)throw Error('Indica el efectivo contado');
    const m=OKC.sessionSummary(s),diff=cents(counted)-m.expected;
    if(diff!==0&&!note)throw Error('Explica la diferencia en observaciones');
    if(cents(withdraw)>cents(counted))throw Error('El retiro no puede superar lo contado');
    const denoms={};document.querySelectorAll('[data-pos-denom]').forEach(i=>{if(n(i.value)>0)denoms[i.dataset.posDenom]=Math.floor(n(i.value))});
    const ok=await change('Caja cerrada','caja',s.id,()=>{const x=state.cajaSesiones.find(y=>y.id===s.id);Object.assign(x,{estado:'Cerrada',cierre:new Date().toISOString(),esperado:D2(m.expected),contado:D2(cents(counted)),diferencia:D2(diff),retiroCierre:D2(cents(withdraw)),notaCierre:note,denominaciones:denoms,resumen:{porMetodo:Object.fromEntries(Object.entries(m.byMethod).map(([k,c])=>[k,D2(c)])),tickets:m.tickets,ventasEfectivo:D2(m.cashSales),reembolsosEfectivo:D2(m.cashRefunds)}})});
    if(ok){closeModal();P.cart=[];P.pay=[];P.client='';P.q='';P.tab='sell';paintAll();toast(diff===0?'Caja cerrada y cuadrada':'Caja cerrada con diferencia de '+mon(D2(diff)),diff!==0)}
    return ok;
  }

  /* ── Eventos ── */
  const modalOpen=()=>$('modal-back')?.classList.contains('open');
  const inView=()=>typeof view!=='undefined'&&view==='pos';

  document.addEventListener('click',async ev=>{
    const b=ev.target.closest('[data-pos]');if(!b||(!b.closest('#view-pos')&&!b.closest('#modal-content')))return;
    const a=b.dataset.pos,i=Number(b.dataset.i);
    try{
      if(a==='add'){addProduct(b.dataset.id);$('pos-q')?.focus()}
      else if(a==='cat'){P.cat=b.dataset.cat;paintGrid()}
      else if(a==='inc')setQty(i,P.cart[i].qty+1);
      else if(a==='dec')setQty(i,P.cart[i].qty-1);
      else if(a==='del')setQty(i,0);
      else if(a==='clear'){P.cart=[];P.pay=[];paintLines();paintPay()}
      else if(a==='paym')payMethod(b.dataset.m);
      else if(a==='paydel'){P.pay.splice(i,1);paintPay()}
      else if(a==='tender')tender(Number(b.dataset.v));
      else if(a==='charge')await checkout();
      else if(a==='tab'){P.tab=b.dataset.tab;paintAll();if(P.tab==='sell')$('pos-q')?.focus();toCounter()}
      else if(a==='move')moveForm();
      else if(a==='xcut')xCut();
      else if(a==='hold')holdCurrent();
      else if(a==='holds')holdsModal();
      else if(a==='recall')recall(b.dataset.id);
      else if(a==='dropHold'){saveHolds(holds().filter(x=>x.id!==b.dataset.id));holdsModal();paintTicketFull()}
      else if(a==='collect')collectForm(b.dataset.id);
      else if(a==='close')closeForm();
      else if(a==='view')receipt(b.dataset.id);
      else if(a==='return'){closeModal();OKC.formReturn(b.dataset.id)}
      else if(a==='print'){document.body.classList.add('pos-printing');window.print();setTimeout(()=>document.body.classList.remove('pos-printing'),400)}
      else if(a==='newsale'){closeModal();setTimeout(()=>$('pos-q')?.focus(),30)}
    }catch(e){console.error(e);toast(e.message||'No se pudo completar la acción',true)}
  });

  document.addEventListener('input',ev=>{
    const t=ev.target;
    if(t.id==='pos-q'){P.q=t.value;paintGrid();return}
    if(t.id==='pos-note'){P.note=t.value;saveDraft();return}
    if(t.id==='pos-due-q'){P.dueQ=t.value;const l=$('pos-due-list');if(l)l.innerHTML=dueRows();return}
    if(t.dataset?.posRef!==undefined){const r=P.pay[Number(t.dataset.posRef)];if(r){r.ref=t.value;saveDraft()}return}
    if(t.dataset?.posPay!==undefined){const r=P.pay[Number(t.dataset.posPay)];if(r){r.a=t.value;r.auto=false;paintBal()}return}
    if(t.dataset?.posDisc!==undefined){setDisc(Number(t.dataset.posDisc),t.value);return}
    if(t.dataset?.posDenom!==undefined){const c=$('pos-counted');if(c){c.value=String(sum([...document.querySelectorAll('[data-pos-denom]')],i=>n(i.value)*Number(i.dataset.posDenom)));updateDiff()}return}
    if(t.id==='pos-counted')updateDiff();
  });
  document.addEventListener('change',ev=>{
    const t=ev.target;
    if(t.id==='pos-client'){P.client=t.value;paintBal();return}
    if(t.dataset?.posQty!==undefined){setQty(Number(t.dataset.posQty),t.value);return}
  });

  /* Escáner y teclado: Enter agrega; «3*SKU» pone la cantidad; F2 busca; F9 cobra. */
  document.addEventListener('keydown',ev=>{
    if(!inView())return;
    if(ev.target.id==='pos-q'){
      if(ev.key==='Enter'){
        ev.preventDefault();
        const raw=P.q.trim();if(!raw)return;
        const m=raw.match(/^(\d+)\s*[*x]\s*(.+)$/i),qty=m?Math.max(1,Number(m[1])):1,code=(m?m[2]:raw).trim().toLowerCase();
        const exact=activeProducts().find(p=>String(p.sku||'').toLowerCase()===code),list=visibleProducts();
        const pick=exact||(list.length===1?list[0]:null);
        if(pick){if(addProduct(pick.id,qty)){P.q='';ev.target.value='';paintGrid()}}
        else toast(list.length?'Hay varias coincidencias: elige un producto del catálogo':'No se encontró ningún producto con ese código',true);
        return;
      }
      if(ev.key==='Escape'){P.q='';ev.target.value='';paintGrid();return}
    }
    if(modalOpen())return;
    if(ev.key==='F2'){ev.preventDefault();P.tab='sell';if(!$('pos-q'))paintAll();$('pos-q')?.focus();$('pos-q')?.select()}
    else if(ev.key==='F4'){ev.preventDefault();P.tab='sell';if(!$('pos-client'))paintAll();$('pos-client')?.focus()}
    else if(ev.key==='F8'){ev.preventDefault();holdCurrent()}
    else if(ev.key==='F10'){ev.preventDefault();xCut()}
    else if(ev.key==='F9'){ev.preventDefault();if(canCharge())checkout();else toast(P.cart.length?'Falta cobrar el total o elegir un cliente para dejar saldo':'El ticket está vacío',true)}
  });

  document.addEventListener('submit',async ev=>{
    const f=ev.target.closest('form[data-pos-form]');if(!f)return;
    ev.preventDefault();ev.stopImmediatePropagation();
    try{
      const k=f.dataset.posForm;
      if(k==='open'){await openCash();P.tab='sell';paintAll();toCounter();setTimeout(()=>$('pos-q')?.focus(),40)}
      else if(k==='move'){if(await saveMove()){closeModal();paintAll()}}
      else if(k==='close')await closeCash();
      else if(k==='collect'){if(await saveCollect(f))paintAll()}
    }catch(e){console.error(e);toast(e.message||'Revisa los campos',true)}
  },true);

  /* ── Integración: vista propia dentro de «Gestión empresarial» ── */
  if(!document.getElementById('view-pos')){const el=document.createElement('div');el.id='view-pos';el.className='section';document.querySelector('main.workspace')?.append(el)}
  if(typeof navTitle==='object')navTitle.pos='Punto de venta';
  try{OkenEnterprise.companyRoutes.add('pos')}catch(_){}
  try{if(view==='pos')document.querySelectorAll('.section').forEach(el=>el.classList.toggle('active',el.id==='view-pos'))}catch(_){}
  {const prev=render;render=function(){const r=prev.apply(this,arguments);try{if(typeof view!=='undefined'&&view==='pos')paintAll()}catch(e){console.error(e)}return r}}
  window.OkenPOS=Object.freeze({cart:()=>P.cart.map(l=>({...l})),totals,openSession:openSess,add:addProduct,state:P});
})();
