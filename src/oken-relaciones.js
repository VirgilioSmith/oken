/* Öken 22.21 · Compras, Proveedores y Clientes: lectura de relaciones.
   Añade a las pantallas existentes, sin tocar sus datos ni fórmulas:
   · Compras: «Reposición sugerida» (unidades que faltan para volver al mínimo, al último costo) y filtro por proveedor en las recepciones.
   · Proveedores: comparativo del último costo por producto entre proveedores.
   · Clientes: segmentos por actividad de compra (activos, en riesgo, inactivos, nuevos, con saldo) y acciones rápidas en la ficha. */
(function(){
  'use strict';
  if(typeof state==='undefined')return;
  const cents=x=>Math.round(n(x)*100+1e-6),D2=c=>Math.round(c)/100;
  const fold=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  const daysSince=f=>Math.max(0,Math.floor((Date.now()-new Date(String(f).slice(0,10)+'T12:00:00'))/864e5));
  const lotsOf=pid=>(state.compras||[]).filter(l=>l.productoId===pid).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));

  /* ── Compras ── */
  const R={sup:'ALL'};
  function reorder(){
    let rows=[];try{rows=invAggregate()}catch(_){}
    return rows.filter(p=>p.activo!==false).map(p=>({p,u:Math.max(0,Math.ceil(n(p.minStock)-n(p.qty))),last:lotsOf(p.id)[0]})).filter(x=>x.u>0).sort((a,b)=>b.u-a.u);
  }
  function mountCompras(){
    const root=document.getElementById('view-compras');if(!root||root.querySelector('#rel-reorder'))return;
    const grid=root.querySelector('.pg-grid');if(!grid)return;
    const list=reorder(),est=sum(list,x=>x.u*cents(x.last?.costo));
    const body=list.length?`<div class="pg-tw"><table class="pg-table"><thead><tr><th>Producto</th><th class="num">Existencia</th><th class="num">Mínimo</th><th class="num">Faltan</th><th>Proveedor habitual</th><th class="num">Último costo</th><th class="num">Inversión estimada</th></tr></thead><tbody>${list.slice(0,8).map(x=>`<tr><td><strong>${safe(x.p.nombre)}</strong><small>${safe(x.p.sku||'')}</small></td><td class="num">${n(x.p.qty)}</td><td class="num">${n(x.p.minStock)}</td><td class="num is-neg">+${x.u}</td><td>${safe(x.last?.proveedor||'—')}</td><td class="num">${x.last?mon(x.last.costo):'—'}</td><td class="num">${x.last?mon(D2(x.u*cents(x.last.costo))):'—'}</td></tr>`).join('')}</tbody></table></div><p class="rel-note">${list.length} producto${list.length===1?'':'s'} bajo el mínimo · estimado ${mon(D2(est))} con el último costo de cada uno. Es una referencia, no una orden de compra.</p>`:'';
    const card=document.createElement('section');card.id='rel-reorder';card.className='pg-card pg-span4'+(list.length?'':' rel-slim');
    card.innerHTML=`<div class="pg-card-h"><div><h2>Reposición sugerida</h2><p>${list.length?'Unidades que faltan para volver al stock mínimo':'Todo está por encima del mínimo: no hay reposición pendiente.'}</p></div>${list.length?`<span class="pg-count">${list.length}</span>`:''}</div>${body}`;
    const anchor=grid.children[3]||null;anchor?anchor.before(card):grid.append(card);
    // filtro por proveedor en las recepciones
    const table=[...root.querySelectorAll('table')].pop();if(!table)return;
    const supCol=[...table.querySelectorAll('thead th')].findIndex(th=>/Proveedor/.test(th.textContent));
    const sups=[...new Set([...table.querySelectorAll('tbody tr')].map(tr=>tr.children[supCol]?.textContent.trim()).filter(Boolean))].sort();
    if(supCol<0||sups.length<2)return;
    const chips=document.createElement('div');chips.className='rel-chips';chips.id='rel-supchips';chips.setAttribute('role','group');chips.setAttribute('aria-label','Filtrar por proveedor');
    const paint=()=>{chips.innerHTML=[['ALL','Todos'],...sups.map(s=>[s,s])].map(([k,l])=>`<button type="button" data-rel="sup" data-k="${safe(k)}" class="${R.sup===k?'active':''}" aria-pressed="${R.sup===k}">${safe(l)}</button>`).join('');table.querySelectorAll('tbody tr').forEach(tr=>{tr.hidden=!(R.sup==='ALL'||tr.children[supCol]?.textContent.trim()===R.sup)})};
    chips._paint=paint;paint();(table.closest('.pg-tw')||table).before(chips);
  }

  /* ── Proveedores ── */
  function mountProveedores(){
    const root=document.getElementById('view-proveedores');if(!root||root.querySelector('#rel-compare'))return;
    const lay=root.querySelector('.sup-layout');if(!lay)return;
    const by=new Map();
    for(const l of state.compras||[]){const s=String(l.proveedor||'').trim();if(!s||!l.productoId)continue;const k=l.productoId+'|'+s;if(!by.has(k)||String(l.fecha)>String(by.get(k).fecha))by.set(k,l)}
    const sups=[...new Set([...by.values()].map(l=>String(l.proveedor).trim()))];
    const cnt=Object.fromEntries(sups.map(s=>[s,(state.compras||[]).filter(l=>String(l.proveedor||'').trim()===s).length]));
    const cols=sups.sort((a,b)=>cnt[b]-cnt[a]).slice(0,4);
    const prods=[...new Set([...by.values()].map(l=>l.productoId))].map(id=>product(id)).filter(Boolean).sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre),'es'));
    const rows=prods.map(p=>{const cells=cols.map(s=>by.get(p.id+'|'+s)||null),costs=cells.filter(Boolean).map(l=>cents(l.costo)),min=costs.length?Math.min(...costs):null,max=costs.length?Math.max(...costs):null;return {p,cells,min,max,multi:costs.length>1}});
    const multi=rows.filter(r=>r.multi).length;
    const prevCost=r=>{const L=lotsOf(r.p.id);return L[1]?cents(L[1].costo):null};
    const html=rows.length&&!multi?`<div class="pg-tw"><table class="pg-table"><thead><tr><th>Producto</th><th>Proveedor del último lote</th><th class="num">Último costo</th><th class="num">Costo anterior</th><th class="num">Variación</th></tr></thead><tbody>${rows.map(r=>{const last=lotsOf(r.p.id)[0],prev=prevCost(r),cur=last?cents(last.costo):null,v=prev&&cur!==null?100*(cur-prev)/prev:null;return `<tr><td><strong>${safe(r.p.nombre)}</strong></td><td>${safe(last?.proveedor||'—')}</td><td class="num">${cur!==null?mon(D2(cur)):'—'}</td><td class="num">${prev?mon(D2(prev)):'—'}</td><td class="num ${v===null?'':v>0?'is-neg':'rel-good'}">${v===null?'—':(v>0?'+':'')+v.toFixed(1)+'%'}</td></tr>`}).join('')}</tbody></table></div><p class="rel-note">Cada producto se compra hoy a un solo proveedor, así que se muestra cómo cambió su costo frente al lote anterior. Cuando compres un producto a más de un proveedor, aquí verás cuál es más barato.</p>`:rows.length?`<div class="pg-tw"><table class="pg-table"><thead><tr><th>Producto</th>${cols.map(s=>`<th class="num">${safe(s)}</th>`).join('')}<th>Más barato</th><th class="num">Diferencia</th></tr></thead><tbody>${rows.map(r=>`<tr><td><strong>${safe(r.p.nombre)}</strong></td>${r.cells.map(l=>`<td class="num${l&&r.multi&&cents(l.costo)===r.min?' rel-best':''}">${l?mon(l.costo):'<span class="rel-muted">—</span>'}</td>`).join('')}<td>${r.multi?safe(cols[r.cells.findIndex(l=>l&&cents(l.costo)===r.min)]):'<span class="rel-muted">Un solo proveedor</span>'}</td><td class="num">${r.multi&&r.min?'+'+(100*(r.max-r.min)/r.min).toFixed(1)+'%':'—'}</td></tr>`).join('')}</tbody></table></div><p class="rel-note">Último costo unitario por proveedor, tomado de su lote más reciente de cada producto${multi?'':'. Todavía ningún producto se compra a más de un proveedor'}. La diferencia compara el más caro con el más barato.</p>`:'<p class="rel-none">Aún no hay compras con proveedor para comparar.</p>';
    const card=document.createElement('section');card.id='rel-compare';card.className='pg-card rel-compare';
    card.innerHTML=`<div class="pg-card-h"><div><h2>${multi?'Comparativo de costos':'Evolución del costo de compra'}</h2><p>${multi?'Último costo por producto según el proveedor':'Último lote frente al anterior, por producto'}</p></div>${multi?`<span class="pg-count">${multi} comparable${multi===1?'':'s'}</span>`:''}</div>${html}`;
    lay.after(card);
  }

  /* ── Clientes ── */
  const SEG=[['all','Todos'],['act','Activos · 30 días'],['risk','En riesgo · 31–90'],['lost','Inactivos · +90'],['new','Nuevos · 60 días'],['due','Con saldo'],['none','Sin compras']];
  const C={seg:'all'};
  function clientStats(){
    const m=new Map();
    for(const v of state.ventas||[]){
      if(v.estado==='Anulada'||!v.clienteId)continue;
      const x=m.get(v.clienteId)||{n:0,last:'',first:'',due:0};x.n++;const f=String(v.fecha).slice(0,10);if(!x.last||f>x.last)x.last=f;if(!x.first||f<x.first)x.first=f;
      x.due+=Math.max(0,cents(v.total)-cents(v.cobrado??v.total));m.set(v.clienteId,x);
    }
    const seg={};
    for(const c of state.clientes||[]){
      const x=m.get(c.id),s=new Set(['all']);
      if(!x||!x.n)s.add('none');
      else{const d=daysSince(x.last);if(d<=30)s.add('act');else if(d<=90)s.add('risk');else s.add('lost');if(daysSince(x.first)<=60)s.add('new');if(x.due>0)s.add('due')}
      seg[c.id]={s,stat:x};
    }
    return seg;
  }
  function applySeg(root,seg){
    root.querySelectorAll('#view-crm tbody tr').forEach(tr=>{const id=tr.querySelector('[data-pg="crm-pick"]')?.dataset.id;tr.hidden=!(C.seg==='all'||seg[id]?.s.has(C.seg))});
  }
  function mountCrm(){
    const root=document.getElementById('view-crm');if(!root)return;
    const seg=clientStats();
    const table=root.querySelector('table');
    if(table&&!root.querySelector('#rel-segs')){
      const bar=document.createElement('div');bar.id='rel-segs';bar.className='rel-chips';bar.setAttribute('role','group');bar.setAttribute('aria-label','Segmento de clientes');
      const counts=Object.fromEntries(SEG.map(([k])=>[k,Object.values(seg).filter(x=>x.s.has(k)).length]));
      bar.innerHTML=SEG.map(([k,l])=>`<button type="button" data-rel="seg" data-k="${k}" class="${C.seg===k?'active':''}" aria-pressed="${C.seg===k}">${l} <span>${counts[k]}</span></button>`).join('');
      (table.closest('.pg-tw')||table).before(bar);
    }
    if(table)applySeg(root,seg);
    // acciones rápidas en la ficha
    const edits=root.querySelectorAll('[data-action="edit-client"][data-id]'),edit=edits[edits.length-1];
    if(edit&&!root.querySelector('[data-rel="sale"]')){
      const id=edit.dataset.id;
      edit.insertAdjacentHTML('afterend',`<button type="button" class="btn" data-rel="sale" data-id="${safe(id)}">Registrar venta</button><button type="button" class="btn" data-rel="call" data-id="${safe(id)}">Agendar llamada</button>`);
    }
  }

  /* ── Eventos ── */
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('[data-rel]');if(!b)return;
    const a=b.dataset.rel;
    if(a==='sup'){R.sup=b.dataset.k;document.getElementById('rel-supchips')?._paint?.()}
    else if(a==='seg'){C.seg=b.dataset.k;const root=document.getElementById('view-crm');root.querySelectorAll('#rel-segs button').forEach(x=>{const on=x.dataset.k===C.seg;x.classList.toggle('active',on);x.setAttribute('aria-pressed',on)});applySeg(root,clientStats())}
    else if(a==='sale'){if(window.OkenEnterprise?.openSaleForm)OkenEnterprise.openSaleForm();else formSale();const s=document.getElementById('s-client');if(s)s.value=b.dataset.id}
    else if(a==='call'){const c=(state.clientes||[]).find(x=>x.id===b.dataset.id);eb5FormAgenda('',today(),'Llamada');const sel=document.getElementById('eb5-evt-client');if(sel)sel.value=b.dataset.id;const t=document.getElementById('eb5-evt-title');if(t&&!t.value&&c)t.value='Llamar a '+c.nombre;const ph=document.getElementById('eb5-evt-phone');if(ph&&c?.telefono&&!ph.value)ph.value=c.telefono}
  });

  function watch(id,fn){
    const el=document.getElementById(id);if(!el)return;let busy=false;
    const run=()=>{if(busy||!el.classList.contains('active'))return;busy=true;try{fn()}catch(e){console.error(e)}finally{busy=false}};
    new MutationObserver(run).observe(el,{childList:true,subtree:true});
  }
  watch('view-compras',mountCompras);watch('view-proveedores',mountProveedores);watch('view-crm',mountCrm);
  window.OkenRelaciones=Object.freeze({reorder,clientStats,state:{R,C}});
})();
