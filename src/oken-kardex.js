/* Öken 22.16 · Kardex de inventario.
   Libro auxiliar por producto: entradas, salidas y saldo (unidades y valor a costo FIFO).
   Solo lectura: arma el libro con los lotes de compra (entradas) y los movimientos de stock (ventas, devoluciones,
   ajustes). Si un lote no tiene su «Entrada compra» registrada, la entrada se toma del propio lote (sin duplicar).
   Cada producto se concilia contra sus existencias reales y cualquier diferencia se muestra, no se oculta. */
(function(){
  'use strict';
  const fold=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(typeof state==='undefined'||typeof stock!=='function'||typeof product!=='function')return;

  const K={pid:'ALL',q:'',from:'',to:'',kind:'ALL',desc:true,limit:40};
  const IN_TYPES=['Entrada compra','Stock inicial','Ajuste positivo'];
  const LABEL={'Entrada compra':'Compra','Stock inicial':'Stock inicial','Ajuste positivo':'Ajuste +','Ajuste negativo':'Ajuste −','Venta FIFO':'Venta','Devolución de cliente':'Devolución','Venta sin detalle':'Venta sin detalle'};
  const GROUPS=[['ALL','Todos'],['in','Entradas'],['sale','Ventas'],['ret','Devoluciones'],['adj','Ajustes']];
  const kindOf=t=>t==='Entrada compra'||t==='Stock inicial'?'in':t==='Venta FIFO'||t==='Venta sin detalle'?'sale':t==='Devolución de cliente'?'ret':'adj';
  const cents=x=>Math.round(n(x)*100+1e-6),D2=c=>Math.round(c)/100;
  const fmtQ=q=>(q>0?'+':q<0?'−':'')+Math.abs(q).toLocaleString('es-DO');
  const dText=s=>s?new Date(String(s).slice(0,10)+'T12:00:00').toLocaleDateString('es-DO',{day:'2-digit',month:'short',year:'numeric'}):'—';

  /* ── Libro: eventos por producto con saldo acumulado ── */
  function build(){
    const moves=state.stockMovements||[],lots=state.compras||[];
    const lotById=new Map(lots.map(l=>[l.id,l]));
    const hasEntry=new Set(moves.filter(m=>IN_TYPES.includes(m.tipo)&&m.loteId).map(m=>m.loteId));
    const by=new Map(),push=(pid,e)=>{if(!by.has(pid))by.set(pid,[]);by.get(pid).push(e)};
    for(const l of lots){
      if(hasEntry.has(l.id)||!l.productoId)continue;
      push(l.productoId,{fecha:String(l.fecha||'').slice(0,10),src:0,idx:-1,tipo:'Entrada compra',qty:n(l.cantidad),unitC:cents(l.costo),amountC:Math.round(n(l.cantidad)*cents(l.costo)),doc:l.id,detail:l.proveedor||'',derived:true});
    }
    moves.forEach((m,i)=>{
      if(!m?.productoId)return;
      const qty=n(m.cantidad),lot=lotById.get(m.loteId),has=m.costo!==undefined&&m.costo!==null&&m.costo!==''&&Number.isFinite(Number(m.costo));
      let unitC=0,amountC=0;
      if(m.tipo==='Entrada compra'){unitC=has?cents(m.costo):cents(lot?.costo);amountC=Math.round(Math.abs(qty)*unitC)}
      else if(m.tipo==='Stock inicial'||m.tipo==='Ajuste positivo'){unitC=cents(lot?.costo);amountC=Math.round(Math.abs(qty)*unitC)}
      else if(has){amountC=Math.abs(cents(m.costo));unitC=Math.abs(qty)>0?Math.round(amountC/Math.abs(qty)):0}
      else{unitC=cents(lot?.costo);amountC=Math.round(Math.abs(qty)*unitC)}
      push(m.productoId,{fecha:String(m.fecha||'').slice(0,10),src:1,idx:i,tipo:m.tipo||'Movimiento',qty,unitC,amountC,doc:m.ventaId||m.devolucionId||m.loteId||m.id||'',detail:m.motivo||'',derived:false});
    });
    const rows=[],diag=new Map();
    const ids=new Set([...(state.catalogo||[]).map(p=>p.id),...by.keys()]);
    for(const pid of ids){
      const ev=(by.get(pid)||[]).sort((a,b)=>a.fecha.localeCompare(b.fecha)||a.src-b.src||a.idx-b.idx);
      let q=0,vC=0,inQ=0,outQ=0;
      for(const e of ev){
        q=Math.round((q+e.qty)*1000)/1000;vC+=e.qty>0?e.amountC:-e.amountC;
        if(e.qty>0)inQ+=e.qty;else outQ+=-e.qty;
        rows.push({...e,pid,balQ:q,balC:vC});
      }
      const realQ=stock(pid),realC=Math.round(sum(lots.filter(l=>l.productoId===pid),l=>n(l.cantidad_restante)*cents(l.costo)));
      diag.set(pid,{calcQ:q,calcC:vC,realQ,realC,diffQ:Math.round((q-realQ)*1000)/1000,diffC:vC-realC,events:ev.length,derived:ev.filter(e=>e.derived).length});
    }
    return {rows,diag,ids:[...ids]};
  }

  const products=()=>{
    const {diag}=build();
    return [...diag.keys()].map(id=>({id,p:product(id),d:diag.get(id)})).filter(x=>x.p||x.d.events).sort((a,b)=>String(a.p?.nombre||'~').localeCompare(String(b.p?.nombre||'~'),'es'));
  };

  /* ── Vista de un producto (o de todos) con filtros ── */
  function viewData(){
    const L=build(),pids=K.pid==='ALL'?null:K.pid;
    let all=L.rows.filter(r=>!pids||r.pid===pids);
    const from=K.from,to=K.to;
    const before=from?all.filter(r=>r.fecha<from):[];
    let rows=all;
    if(from)rows=rows.filter(r=>r.fecha>=from);
    if(to)rows=rows.filter(r=>r.fecha<=to);
    if(K.kind!=='ALL')rows=rows.filter(r=>kindOf(r.tipo)===K.kind);
    const q=fold(K.q.trim());
    if(q)rows=rows.filter(r=>[product(r.pid)?.nombre,product(r.pid)?.sku,r.doc,r.detail,LABEL[r.tipo]||r.tipo].some(x=>fold(x).includes(q)));
    let openQ=0,openC=0;
    if(pids&&from){const last=before[before.length-1];openQ=last?last.balQ:0;openC=last?last.balC:0}
    const inQ=sum(rows.filter(r=>r.qty>0),r=>r.qty),outQ=sum(rows.filter(r=>r.qty<0),r=>-r.qty);
    const inC=sum(rows.filter(r=>r.qty>0),r=>r.amountC),outC=sum(rows.filter(r=>r.qty<0),r=>r.amountC);
    return {rows,openQ,openC,inQ,outQ,inC,outC,diag:L.diag,all};
  }

  /* ── Pantalla ── */
  const head=(sub,acts='')=>`<header class="pg-head"><div><h1>Kardex de inventario</h1><p>${sub}</p></div>${acts?`<div class="pg-acts">${acts}</div>`:''}</header>`;

  function paint(){
    const root=document.getElementById('view-kardex');if(!root||!state)return;
    const list=products(),V=viewData(),d=K.pid==='ALL'?null:V.diag.get(K.pid),p=K.pid==='ALL'?null:product(K.pid);
    const totalQ=sum(list,x=>x.d.realQ),totalC=sum(list,x=>x.d.realC);
    const bad=list.filter(x=>Math.abs(x.d.diffQ)>0.001||Math.abs(x.d.diffC)>1).length;
    root.innerHTML=`<div class="pg pg-kx">${head('Libro auxiliar por producto: entradas, salidas y saldo valorizado a costo FIFO. Solo lectura.',`<button class="btn" data-kx="csv">↓ Exportar CSV</button><button class="btn" data-kx-go="inventario">Existencias</button>`)}
<div class="kx-layout">
 <aside class="pg-card kx-prods" aria-label="Productos">
  <div class="kx-psearch"><input type="search" id="kx-psearch" placeholder="Buscar producto o SKU" aria-label="Buscar producto o SKU" autocomplete="off"></div>
  <div class="kx-plist" id="kx-plist">${plist(list)}</div>
 </aside>
 <div class="kx-main">
  <div class="pg-grid kx-tiles">
   <div class="pg-card pg-feature pg-span2"><span>${p?safe(p.nombre):'Todos los productos'}</span><strong>${d?`${d.realQ.toLocaleString('es-DO')} <small>uds.</small>`:`${totalQ.toLocaleString('es-DO')} <small>uds.</small>`}</strong><div class="pg-feature-foot"><span>Valor FIFO <b>${mon(D2(d?d.realC:totalC))}</b></span>${p?`<span>${safe(p.sku||'')} · ${safe(p.categoria||'')}</span>`:`<span><b>${list.length}</b> productos</span>`}</div></div>
   <div class="pg-card pg-tile"><span>Entradas del período</span><strong>${fmtQ(V.inQ)}</strong><small>${mon(D2(V.inC))} a costo</small></div>
   <div class="pg-card pg-tile"><span>Salidas del período</span><strong>${fmtQ(-V.outQ)}</strong><small>${mon(D2(V.outC))} a costo</small></div>
  </div>
  <div class="kx-recon ${K.pid==='ALL'?(bad?'is-bad':'is-ok'):(d&&(Math.abs(d.diffQ)>0.001||Math.abs(d.diffC)>1)?'is-bad':'is-ok')}" role="status">${recon(d,bad,list.length)}</div>
  <section class="pg-card kx-book">
   <div class="kx-filters">
    <label><span>Desde</span><input type="date" id="kx-from" value="${safe(K.from)}"></label>
    <label><span>Hasta</span><input type="date" id="kx-to" value="${safe(K.to)}"></label>
    <div class="kx-kinds" role="group" aria-label="Tipo de movimiento">${GROUPS.map(([k,l])=>`<button type="button" data-kx="kind" data-k="${k}" class="${K.kind===k?'active':''}" aria-pressed="${K.kind===k}">${l}</button>`).join('')}</div>
    <label class="kx-q"><span class="sr-only">Buscar en los movimientos</span><input type="search" id="kx-q" placeholder="Buscar documento, motivo o producto" value="${safe(K.q)}" autocomplete="off"></label>
    <button type="button" class="kx-link" data-kx="order">${K.desc?'Más recientes primero':'Más antiguos primero'} ⇅</button>
   </div>
   <div id="kx-table">${table(V)}</div>
  </section>
 </div>
</div></div>`;
  }

  function plist(list){
    const q=fold((document.getElementById('kx-psearch')?.value||'').trim());
    const f=list.filter(x=>!q||[x.p?.nombre,x.p?.sku,x.p?.categoria].some(s=>fold(s).includes(q)));
    const all=`<button type="button" class="kx-p ${K.pid==='ALL'?'active':''}" data-kx="pick" data-id="ALL"><span><strong>Todos los productos</strong><small>${list.length} referencias</small></span><b>${sum(list,x=>x.d.realQ).toLocaleString('es-DO')}</b></button>`;
    return all+f.map(x=>{const bad=Math.abs(x.d.diffQ)>0.001||Math.abs(x.d.diffC)>1;return `<button type="button" class="kx-p ${K.pid===x.id?'active':''}" data-kx="pick" data-id="${safe(x.id)}"><span><strong>${safe(x.p?.nombre||'Producto sin ficha')}</strong><small>${safe(x.p?.sku||x.id)}${x.p&&x.p.activo===false?' · inactivo':''}${bad?' · <em class="kx-warn">no concilia</em>':''}</small></span><b>${x.d.realQ.toLocaleString('es-DO')}</b></button>`}).join('')||`<p class="kx-none">Ningún producto coincide.</p>`;
  }

  function recon(d,bad,n0){
    if(!d)return bad?`<strong>${bad} de ${n0} productos no concilian</strong> con sus lotes. Elige uno para ver la diferencia.`:`<strong>Conciliado</strong>: el saldo del libro coincide con las existencias y el valor de los lotes de los ${n0} productos.`;
    const extra=d.derived?` ${d.derived} entrada${d.derived===1?'':'s'} se toma${d.derived===1?'':'n'} directamente del lote de compra.`:'';
    if(Math.abs(d.diffQ)>0.001||Math.abs(d.diffC)>1)return `<strong>No concilia</strong>: el libro suma ${d.calcQ.toLocaleString('es-DO')} uds. (${mon(D2(d.calcC))}) y los lotes tienen ${d.realQ.toLocaleString('es-DO')} uds. (${mon(D2(d.realC))}). Diferencia ${fmtQ(d.diffQ)} uds. / ${mon(D2(d.diffC))}. Revisa ajustes o datos importados.`;
    return `<strong>Conciliado</strong>: saldo del libro = existencias de los lotes (${d.realQ.toLocaleString('es-DO')} uds. · ${mon(D2(d.realC))}).${extra}`;
  }

  function table(V){
    const single=K.pid!=='ALL';
    let rows=V.rows.slice();if(K.desc)rows.reverse();
    const shown=rows.slice(0,K.limit);
    if(!rows.length)return `<p class="kx-none">${(state.compras||[]).length||(state.stockMovements||[]).length?'No hay movimientos con estos filtros.':'Aún no hay movimientos: el Kardex se llena al recibir mercancía, vender o ajustar existencias.'}</p>`;
    const open=single&&K.from?`<tr class="kx-open"><td>${dText(K.from)}</td><td colspan="${single?3:4}">Saldo inicial del período</td><td class="num"></td><td class="num"></td><td class="num"><b>${V.openQ.toLocaleString('es-DO')}</b></td><td class="num"></td><td class="num"></td><td class="num"><b>${mon(D2(V.openC))}</b></td></tr>`:'';
    const body=shown.map(r=>{
      const out=r.qty<0,pr=product(r.pid);
      return `<tr><td>${dText(r.fecha)}</td><td><span class="kx-tag is-${kindOf(r.tipo)}">${safe(LABEL[r.tipo]||r.tipo)}</span></td>${single?'':`<td><strong>${safe(pr?.nombre||'Producto sin ficha')}</strong><small>${safe(pr?.sku||'')}</small></td>`}<td class="kx-doc" title="${safe(r.doc)}">${safe(String(r.doc).slice(-10))}${r.detail?`<small>${safe(r.detail)}</small>`:''}</td><td class="num is-in">${r.qty>0?fmtQ(r.qty):''}</td><td class="num is-out">${out?fmtQ(r.qty):''}</td><td class="num"><b>${r.balQ.toLocaleString('es-DO')}</b></td><td class="num kx-cost">${mon(D2(r.unitC))}</td><td class="num ${out?'is-out':'is-in'}">${out?'−':'+'}${mon(D2(r.amountC))}</td><td class="num"><b>${mon(D2(r.balC))}</b></td></tr>`}).join('');
    return `<div class="pg-tw"><table class="pg-table kx-table"><thead><tr><th>Fecha</th><th>Movimiento</th>${single?'':'<th>Producto</th>'}<th>Documento</th><th class="num">Entrada</th><th class="num">Salida</th><th class="num">Saldo</th><th class="num kx-cost">Costo unit.</th><th class="num">Valor mov.</th><th class="num">Valor saldo</th></tr></thead><tbody>${K.desc?'':open}${body}${K.desc?open:''}</tbody></table></div>
<p class="kx-foot">${shown.length} de ${rows.length} movimientos${single?'':' · el saldo es el del producto después de cada movimiento'}.${rows.length>shown.length?` <button type="button" class="kx-link" data-kx="more">Mostrar 60 más</button>`:''}</p>`;
  }

  function csv(){
    const V=viewData(),single=K.pid!=='ALL';
    const head=['Fecha','Movimiento','Producto','SKU','Documento','Detalle','Entrada','Salida','Saldo (uds.)','Costo unitario','Valor movimiento','Valor saldo'];
    const q=s=>'"'+String(s??'').replace(/"/g,'""')+'"';
    const lines=[head.map(q).join(',')];
    for(const r of V.rows){const p=product(r.pid);lines.push([r.fecha,LABEL[r.tipo]||r.tipo,p?.nombre||'',p?.sku||'',r.doc,r.detail,r.qty>0?r.qty:'',r.qty<0?-r.qty:'',r.balQ,D2(r.unitC).toFixed(2),(r.qty<0?-1:1)*D2(r.amountC),D2(r.balC).toFixed(2)].map(q).join(','))}
    const blob=new Blob(['﻿'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='kardex-'+(single?(product(K.pid)?.sku||K.pid):'todos')+'-'+today()+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }

  /* ── Eventos ── */
  document.addEventListener('click',ev=>{
    const g=ev.target.closest('[data-kx-go]');if(g){go(g.dataset.kxGo);return}
    const b=ev.target.closest('#view-kardex [data-kx]');if(!b)return;
    const a=b.dataset.kx;
    if(a==='pick'){K.pid=b.dataset.id;K.limit=40;paint()}
    else if(a==='kind'){K.kind=b.dataset.k;K.limit=40;paint()}
    else if(a==='order'){K.desc=!K.desc;paintTable()}
    else if(a==='more'){K.limit+=60;paintTable()}
    else if(a==='csv')csv();
  });
  function paintTable(){const t=document.getElementById('kx-table');if(t)t.innerHTML=table(viewData());document.querySelector('#view-kardex .kx-link[data-kx="order"]')&&(document.querySelector('#view-kardex .kx-link[data-kx="order"]').textContent=(K.desc?'Más recientes primero':'Más antiguos primero')+' ⇅')}
  document.addEventListener('input',ev=>{
    const t=ev.target;if(!t.closest?.('#view-kardex'))return;
    if(t.id==='kx-psearch'){const l=document.getElementById('kx-plist');if(l)l.innerHTML=plist(products())}
    else if(t.id==='kx-q'){K.q=t.value;K.limit=40;paintTable()}
  });
  document.addEventListener('change',ev=>{
    const t=ev.target;if(!t.closest?.('#view-kardex'))return;
    if(t.id==='kx-from'){K.from=t.value;K.limit=40;paint()}
    else if(t.id==='kx-to'){K.to=t.value;K.limit=40;paint()}
  });

  /* ── Integración ── */
  if(!document.getElementById('view-kardex')){const el=document.createElement('div');el.id='view-kardex';el.className='section';document.querySelector('main.workspace')?.append(el)}
  if(typeof navTitle==='object')navTitle.kardex='Kardex de inventario';
  try{OkenEnterprise.companyRoutes.add('kardex')}catch(_){}
  try{if(view==='kardex')document.querySelectorAll('.section').forEach(el=>el.classList.toggle('active',el.id==='view-kardex'))}catch(_){}
  const prevRender=globalThis.render;
  globalThis.render=function(){const r=prevRender.apply(this,arguments);try{if(typeof view!=='undefined'&&view==='kardex')paint()}catch(e){console.error(e)}return r};

  /* La ficha de un producto (clic en Inventario) incluye su Kardex: últimos movimientos y acceso al libro completo. */
  const prevView=globalThis.viewProduct;
  if(typeof prevView==='function'){
    globalThis.viewProduct=function(id){
      const r=prevView.apply(this,arguments);
      try{
        const box=document.getElementById('modal-content');if(!box||!box.querySelector('.eb5-product-sheet,.kpi'))return r;
        const L=build().rows.filter(x=>x.pid===id),last=L.slice(-8).reverse();
        const html=`<hr class="divider"><div class="kx-card"><div class="kx-card-h"><h3>Kardex del producto</h3>${L.length?`<button type="button" class="btn soft" data-kx-open="${safe(id)}">Abrir Kardex completo</button>`:''}</div>${last.length?`<div class="tablewrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Movimiento</th><th>Documento</th><th class="num">Cant.</th><th class="num">Saldo</th></tr></thead><tbody>${last.map(x=>`<tr><td>${dateText(x.fecha)}</td><td>${safe(LABEL[x.tipo]||x.tipo)}</td><td>${safe(String(x.doc||'').slice(0,18))}</td><td class="num">${x.qty>0?'+':''}${x.qty}</td><td class="num">${x.balQ}</td></tr>`).join('')}</tbody></table></div>`:'<p class="subnote">Sin movimientos registrados.</p>'}</div>`;
        const anchor=[...box.querySelectorAll('h3')].find(h=>/Desglose FIFO/.test(h.textContent));if(anchor)anchor.insertAdjacentHTML('beforebegin',html);else box.insertAdjacentHTML('beforeend',html);
      }catch(e){console.error(e)}
      return r;
    };
  }
  document.addEventListener('click',ev=>{const b=ev.target.closest?.('[data-kx-open]');if(!b)return;K.pid=b.dataset.kxOpen;K.limit=40;closeModal();go('kardex')});
  window.OkenKardex=Object.freeze({build,view:viewData,state:K,products,select:id=>{K.pid=id;if(document.getElementById('view-kardex'))paint()}});
})();
