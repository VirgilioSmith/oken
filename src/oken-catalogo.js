/* Öken 22.18 · Catálogo de productos en bento.
   Misma información y mismas acciones que el catálogo anterior (editar, ocultar/activar, nuevo producto); agrega
   cuadrícula o lista, filtros por categoría y estado, existencia y margen de referencia (precio − costo referencial). */
(function(){
  'use strict';
  const fold=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(typeof renderCatalogo!=='function'||typeof stock!=='function')return;
  const V={q:'',cat:'ALL',est:'ALL',mode:localStorage.getItem('oken.cat.view')==='list'?'list':'grid',sort:'name'};
  const margin=p=>n(p.precio)>0?100*(n(p.precio)-n(p.costo))/n(p.precio):null;
  const pctTxt=x=>x===null?'—':x.toFixed(1)+'%';

  function list(){
    const q=fold(V.q.trim());
    let rows=(state.catalogo||[]).filter(p=>(V.cat==='ALL'||p.categoria===V.cat)&&(V.est==='ALL'||(V.est==='on')===(p.activo!==false))&&(!q||[p.nombre,p.sku,p.nicho,p.grupo,p.categoria,p.marca].some(x=>fold(x).includes(q))));
    const by={name:(a,b)=>String(a.nombre).localeCompare(String(b.nombre),'es'),price:(a,b)=>n(b.precio)-n(a.precio),margin:(a,b)=>(margin(b)??-1e9)-(margin(a)??-1e9),stock:(a,b)=>stock(a.id)-stock(b.id)};
    return rows.sort(by[V.sort]||by.name);
  }
  const act=p=>`<button type="button" data-action="edit-product" data-id="${safe(p.id)}">Editar</button><button type="button" data-action="toggle-product" data-id="${safe(p.id)}">${p.activo!==false?'Ocultar':'Activar'}</button>`;
  const stockTxt=p=>{const s=stock(p.id);return s<=0?'<em class="cat-out">Agotado</em>':s<=n(p.minStock)?`<em class="cat-low">Quedan ${s}</em>`:`${s} en stock`};

  function cards(rows){
    return `<div class="cat-grid">${rows.map(p=>`<article class="pg-card cat-card${p.activo===false?' is-off':''}"><div class="cat-top"><span class="pg-chip">${safe(p.categoria||'General')}</span>${p.activo===false?'<span class="cat-state">Oculto</span>':''}</div><h3>${safe(p.nombre)}</h3><small class="cat-sku">${safe(p.sku||'Sin SKU')} · ${safe(p.grupo||p.nicho||'')}</small><div class="cat-price"><b>${mon(p.precio)}</b><span>Costo ref. ${mon(p.costo)}</span></div><dl class="cat-facts"><div><dt>Margen ref.</dt><dd>${pctTxt(margin(p))}</dd></div><div><dt>Desc. máx.</dt><dd>${n(p.descuentoMax)}%</dd></div><div><dt>Existencia</dt><dd>${stockTxt(p)}</dd></div></dl><div class="pg-row-acts cat-acts">${act(p)}</div></article>`).join('')}</div>`;
  }
  function tbl(rows){
    return `<div class="pg-tw"><table class="pg-table"><thead><tr><th>Producto / SKU</th><th>Jerarquía</th><th class="num">Precio</th><th class="num">Costo ref.</th><th class="num">Margen ref.</th><th class="num">Desc. máx.</th><th>Existencia</th><th>Estado</th><th><span class="sr-only">Acciones</span></th></tr></thead><tbody>${rows.map(p=>`<tr><td><strong>${safe(p.nombre)}</strong><small>${safe(p.sku||'Sin SKU')}</small></td><td>${safe([p.nicho,p.grupo,p.categoria].filter(Boolean).join(' / '))}</td><td class="num">${mon(p.precio)}</td><td class="num">${mon(p.costo)}</td><td class="num">${pctTxt(margin(p))}</td><td class="num">${n(p.descuentoMax)}%</td><td>${stockTxt(p)}</td><td><span class="pg-chip">${p.activo!==false?'Activo':'Oculto'}</span></td><td><div class="pg-row-acts">${act(p)}</div></td></tr>`).join('')}</tbody></table></div>`;
  }
  function body(){
    const rows=list();
    return rows.length?(V.mode==='grid'?cards(rows):tbl(rows)):`<p class="cat-none">${(state.catalogo||[]).length?'Ningún producto coincide con los filtros.':'Registra tu primer producto para activar el inventario y las ventas.'}</p>`;
  }
  function render(){
    const root=document.getElementById('view-catalogo');if(!root||!state)return;
    const all=state.catalogo||[],cats=[...new Set(all.map(p=>p.categoria).filter(Boolean))].sort(),act0=all.filter(p=>p.activo!==false);
    const ms=act0.map(margin).filter(x=>x!==null),avg=ms.length?ms.reduce((a,b)=>a+b,0)/ms.length:null;
    const out=act0.filter(p=>stock(p.id)<=0).length;
    root.innerHTML=`<div class="pg pg-cat"><header class="pg-head"><div><h1>Catálogo de productos</h1><p>Maestro de referencias con precio, costo de referencia y estado. La venta usa el costo real de cada lote.</p></div><div class="pg-acts"><button type="button" class="btn primary" data-action="open-product">＋ Nuevo producto</button></div></header>
<div class="pg-grid">
 <div class="pg-card pg-tile"><span>Productos</span><strong>${all.length}</strong><small>Referencias registradas</small></div>
 <div class="pg-card pg-tile"><span>Activos</span><strong>${act0.length}</strong><small>${all.length-act0.length} oculto${all.length-act0.length===1?'':'s'}</small></div>
 <div class="pg-card pg-tile"><span>Margen de referencia</span><strong>${pctTxt(avg)}</strong><small>Promedio de activos (precio − costo ref.)</small></div>
 <div class="pg-card pg-tile${out?' is-neg':''}"><span>Agotados</span><strong>${out}</strong><small>${out?'Productos activos sin existencia':'Todo con existencia'}</small></div>
</div>
<section class="pg-card cat-book"><div class="cat-bar"><input type="search" id="cat-q" placeholder="Buscar por nombre, SKU, categoría o marca" aria-label="Buscar producto" value="${safe(V.q)}" autocomplete="off">
 <div class="cat-chips" role="group" aria-label="Categoría"><button type="button" data-cat="cat" data-k="ALL" class="${V.cat==='ALL'?'active':''}" aria-pressed="${V.cat==='ALL'}">Todas</button>${cats.map(c=>`<button type="button" data-cat="cat" data-k="${safe(c)}" class="${V.cat===c?'active':''}" aria-pressed="${V.cat===c}">${safe(c)}</button>`).join('')}</div>
 <div class="cat-ctl"><div class="cat-seg" role="group" aria-label="Estado">${[['ALL','Todos'],['on','Activos'],['off','Ocultos']].map(([k,l])=>`<button type="button" data-cat="est" data-k="${k}" class="${V.est===k?'active':''}" aria-pressed="${V.est===k}">${l}</button>`).join('')}</div>
 <label class="cat-sort"><span class="sr-only">Ordenar por</span><select id="cat-sort" aria-label="Ordenar por">${[['name','Nombre'],['price','Mayor precio'],['margin','Mayor margen'],['stock','Menor existencia']].map(([k,l])=>`<option value="${k}" ${V.sort===k?'selected':''}>${l}</option>`).join('')}</select></label>
 <div class="cat-seg" role="group" aria-label="Vista"><button type="button" data-cat="mode" data-k="grid" class="${V.mode==='grid'?'active':''}" aria-pressed="${V.mode==='grid'}" title="Cuadrícula">▦</button><button type="button" data-cat="mode" data-k="list" class="${V.mode==='list'?'active':''}" aria-pressed="${V.mode==='list'}" title="Lista">☰</button></div></div></div>
 <div id="cat-body">${body()}</div></section></div>`;
  }
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('#view-catalogo [data-cat]');if(!b)return;
    const a=b.dataset.cat,k=b.dataset.k;
    if(a==='cat')V.cat=k;else if(a==='est')V.est=k;else if(a==='mode'){V.mode=k;localStorage.setItem('oken.cat.view',k)}
    render();
  });
  document.addEventListener('input',ev=>{if(ev.target.id==='cat-q'){V.q=ev.target.value;const t=document.getElementById('cat-body');if(t)t.innerHTML=body()}});
  document.addEventListener('change',ev=>{if(ev.target.id==='cat-sort'){V.sort=ev.target.value;const t=document.getElementById('cat-body');if(t)t.innerHTML=body()}});
  renderCatalogo=render;
  window.OkenCatalogo=Object.freeze({list,state:V});
})();
