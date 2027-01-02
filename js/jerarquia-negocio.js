/* Consultas jerárquicas de solo lectura, sin modificar datos contables. */
(function(){
'use strict';
const $=id=>document.getElementById(id), h=v=>esc(String(v??'')), cent=v=>Math.round((Number(v)||0)*100), total=(items,fn)=>items.reduce((s,x)=>s+fn(x),0);
const known=v=>!!String(v??'').trim()&&!Comercial.isPending(v), cleanPath=p=>{const i=p.findIndex(x=>!known(x));return i<0?p.slice():p.slice(0,i);};
const macro=v=>known(v)?v:'Sin categoría', num=n=>Number(n).toLocaleString('es-DO',{maximumFractionDigits:2});
const makeGroup=(map,id,label)=>{if(!map.has(id))map.set(id,{id,label,entries:[]});return map.get(id);};
function expenseGroups(key,year){
 const groups=new Map(), add=(id,label,e,amount,detail)=>makeGroup(groups,id,label).entries.push({e,amount,detail});
 const lots=new Map();
 if(key==='STOCK')for(const l of state.compras){if(!l.egresoId)continue;if(!lots.has(l.egresoId))lots.set(l.egresoId,[]);lots.get(l.egresoId).push(l);}
 for(const e of egresosEnRango(year,key)){
  const amount=cent(e.monto);
  if(key==='STOCK'){
   const ls=lots.get(e.id)||[], vals=ls.map(l=>cent(Number(l.cantidad)*Number(l.costo)));
   // Reconciliar contra el egreso registrado; nunca contar ajustes o compras dos veces.
   if(ls.length&&total(vals,x=>x)===amount&&ls.every(l=>Number.isFinite(Number(l.cantidad))&&Number.isFinite(Number(l.costo)))){
    ls.forEach((l,i)=>{const p=prodDe(l.productoId),label=macro(Comercial.full(p)[0]);add('macro:'+label,label,e,vals[i],(p.nombre||l.productoId)+' · '+num(l.cantidad)+' unidades');});
   }else{
    add('unallocated','Sin desglose verificable',e,amount,ls.length?'Importe de lotes no conciliado':'Sin lotes vinculados');
   }
  }else if(key===CATS_GASTO[1]){
   const ad=state.anuncios.find(a=>a.id===e.anuncioId),id=e.campanaId||ad?.campanaId,c=state.campanas.find(x=>x.id===id);
   const label=c?.nombre||e.campanaNombre||(id?'Campaña histórica':'Sin campaña');
   add(id?'camp:'+id:'unassigned',label,e,amount,ad?.nombre||(e.anuncioId?'Subcampaña histórica':id?'Campaña principal':''));
  }else{
   const cat=String(e.categoria_gasto||'').trim(), generic=/^(gastos? (de )?(operativos?|logística|logísticos?)|operativos?|logística|logistica)$/i;
   const financial={abono_capital:'Abonos a capital',interes:'Intereses y cargos',activo_fijo:'Adquisición de activos'};
   const label=e.gestionKind==='rent'?'Alquileres':e.gestionKind==='payroll'?'Gastos de nómina':e.subcategoriaGasto||financial[e.tipoFinanciero]||(!generic.test(cat)&&cat?cat:e.concepto)||'Sin concepto';
   add('concept:'+label,label,e,amount,nombreProveedorEgreso(e));
  }
 }
 return [...groups.values()].map(g=>({...g,amount:total(g.entries,x=>x.amount)})).sort((a,b)=>b.amount-a.amount||a.label.localeCompare(b.label,'es'));
}
let currentExpenses=[];
function detailExpense(id,range){
 const g=currentExpenses.find(x=>x.id===id);if(!g)return;
 const entries=g.entries.filter(x=>String(x.e.fecha).startsWith(range)).sort((a,b)=>String(b.e.fecha).localeCompare(String(a.e.fecha)));
 abrirModal(g.label+' · '+egRangoLabel(range),`<div class="jn-detail-total"><span>Importe del período</span><strong>${rd(total(entries,x=>x.amount)/100)}</strong></div><div class="overflow-auto custom-scrollbar max-h-[55vh]"><table class="w-full refine-table text-left"><thead><tr><th>Fecha / referencia</th><th>Concepto</th><th>Detalle</th><th class="money">Importe (DOP)</th></tr></thead><tbody>${entries.map(x=>`<tr><td>${h(String(x.e.fecha).slice(0,10).split('-').reverse().join('/'))}<p class="text-xs text-slate-500">${h(x.e.factura||x.e.id)}</p></td><td>${h(x.e.concepto||x.e.categoria_gasto)}</td><td>${h(x.detail||'—')}</td><td class="money">${rd(x.amount/100)}</td></tr>`).join('')||'<tr><td colspan="4">Sin movimientos en este período.</td></tr>'}</tbody></table></div>`,'max-w-5xl');
}
const baseExpenses=renderEgresos;
renderEgresos=function(){
 const r=baseExpenses.apply(this,arguments);
 if(!$('gastos-resumen'))return r;
 const {key,rango,year}=egresosSeleccion, panel=$('gastos-panel'), header=panel.querySelector('.eg-panel-head'), share=$('gastos-share'), sh=share.parentElement.querySelector('h3');
 $('view-gastos').classList.toggle('jn-exp-drill',key!=='ALL');
 $('jn-exp-back')?.remove();header.querySelector('h3').textContent=typeof businessTemplate!=='undefined'&&businessTemplate!=='liquor'?'Egresos de 12 meses':'Egresos anuales';sh.textContent='Distribución por categoría';
 if(key==='ALL')return r;
 const type=TIPOS_EGRESOS_VISUALES.find(t=>t.key===key);if(!type)return r;
 const {months}=distribucionEgresos(), gs=expenseGroups(key,year);currentExpenses=gs;
 header.querySelector('h3').textContent=type.label+' · Desglose anual';
 sh.textContent=key==='STOCK'?'Distribución por macrocategoría':key===CATS_GASTO[1]?'Distribución por campaña':'Distribución por concepto';
 const back=document.createElement('button');back.type='button';back.id='jn-exp-back';back.className='secondary-action';back.textContent='← Categorías';back.onclick=()=>seleccionarEgreso('ALL',rango);header.insertBefore(back,header.firstChild);
 const groupsAt=gs.map(g=>({...g,selected:total(g.entries.filter(x=>String(x.e.fecha).startsWith(rango)),x=>x.amount)})).sort((a,b)=>b.selected-a.selected);
 const scopeTotal=total(groupsAt,g=>g.selected);
 share.innerHTML=groupsAt.filter(g=>g.selected!==0).map(g=>{
  const pct=scopeTotal?g.selected/scopeTotal*100:0;
  return `<button type="button" class="eg-share-row" data-jn-exp="${h(g.id)}" data-range="${rango}"><span>${h(g.label)} ›</span><span class="eg-share-num"><b>${rd(g.selected/100)}</b> ${pctTxt(pct)}</span><span class="eg-share-track"><span style="width:${Math.max(0,Math.min(100,pct))}%;background:${type.color}"></span></span></button>`;
 }).join('')||'<p class="eg-empty">Sin movimientos en este período.</p>';
 $('gastos-head').innerHTML='<tr><th scope="col" class="annual-sticky">'+(key==='STOCK'?'Macrocategoría':key===CATS_GASTO[1]?'Campaña':'Concepto')+'</th>'+[...months,year].map((m,i)=>`<th scope="col" class="money ${m===rango?'annual-focus':''} ${m===year?'annual-acum':''}"><button type="button" class="annual-value" data-jn-period="${m}">${i===months.length?'Acumulado':MESES[Number(m.slice(5,7))-1].slice(0,3).toUpperCase()}</button></th>`).join('')+'</tr>';
 const sums=(g,m)=>total(g.entries.filter(x=>String(x.e.fecha).startsWith(m)),x=>x.amount);
 const cells=(g)=>[...months,year].map(m=>`<td class="money ${m===rango?'annual-focus':''} ${m===year?'annual-acum font-black':''}"><button type="button" class="annual-value" data-jn-exp="${h(g.id)}" data-range="${m}" title="${rd(sums(g,m)/100)}">${formatMoney(sums(g,m)/100)}</button></td>`).join('');
 $('gastos-resumen').innerHTML=gs.map(g=>`<tr><th scope="row" class="annual-sticky"><button type="button" class="annual-link jn-exp-name" data-jn-exp="${h(g.id)}" data-range="${rango}">${h(g.label)} ›</button></th>${cells(g)}</tr>`).join('')+`<tr class="annual-total"><th scope="row" class="annual-sticky">Total</th>${[...months,year].map(m=>`<td class="money ${m===year?'annual-acum':''}">${formatMoney(total(gs,g=>sums(g,m))/100)}</td>`).join('')}</tr>`;
 [share,$('gastos-resumen')].forEach(el=>el.querySelectorAll('[data-jn-exp]').forEach(b=>b.onclick=()=>detailExpense(b.dataset.jnExp,b.dataset.range)));
 $('gastos-head').querySelectorAll('[data-jn-period]').forEach(b=>b.onclick=()=>seleccionarEgreso(key,b.dataset.jnPeriod));
 return r;
};
let invMode='list',invDepth=1,originalHead=null;
function inventoryGroups(lista,depth){
 const gs=new Map();for(const p of lista){
  const raw=Comercial.full(p), actual=cleanPath(raw),path=raw.slice(0,Math.min(depth,Math.max(1,actual.length+1)));
  const id=Comercial.encode(path),label=known(path.at(-1))?path.at(-1):actual.length?'Sin subdivisión':'Sin categoría';
  if(!gs.has(id))gs.set(id,{id,path,label,parents:cleanPath(path.slice(0,-1)),products:[],qty:0,available:0,value:0,sales:0});
  const g=gs.get(id),q=stockDe(p.id);g.products.push(p);g.qty+=q;g.available+=stockDisponible(p.id);g.value+=q*costoPromedio(p.id);g.sales+=q*Number(p.precio||0);
 }
 return [...gs.values()].sort((a,b)=>b.value-a.value||a.label.localeCompare(b.label,'es'));
}
function inventoryView(lista){
 const body=$('inventario-body');if(!body)return;
 const table=body.closest('table'),head=table.tHead,header=table.parentElement.previousElementSibling;
 if(!header)return;
 originalHead??=head.innerHTML;
 let tools=$('jn-inv-tools');if(!tools){tools=document.createElement('div');tools.id='jn-inv-tools';header.append(tools);}
 const maxDepth=Math.max(1,...state.catalogo.filter(p=>Comercial.prefix(Comercial.full(p),invPath)).map(p=>cleanPath(Comercial.full(p)).length));
 invDepth=Math.max(1,Math.min(invDepth,maxDepth));
 tools.innerHTML=`<div class="jn-segment" role="group" aria-label="Vista de inventario"><button type="button" data-mode="list" aria-pressed="${invMode==='list'}">Listado</button><button type="button" data-mode="group" aria-pressed="${invMode==='group'}">Jerarquía</button></div>`+(invMode==='group'?`<select aria-label="Nivel de agrupación" id="jn-inv-level">${Comercial.labels.slice(0,maxDepth).map((x,i)=>`<option value="${i+1}" ${invDepth===i+1?'selected':''}>${x}</option>`).join('')}</select>`:'');
 tools.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{invMode=b.dataset.mode;if(invMode==='group')invDepth=Math.max(1,invPath.length+1);renderInventario();});
 const sel=$('jn-inv-level');if(sel)sel.onchange=()=>{invDepth=Number(sel.value);renderInventario();};
 table.classList.toggle('jn-inv-group-table',invMode==='group');
 if(invMode==='list'){head.innerHTML=originalHead;return;}
 const groups=inventoryGroups(lista,invDepth);
 head.innerHTML='<tr><th class="font-black">Agrupación</th><th class="text-right font-black">Referencias</th><th class="text-right font-black">Unidades</th><th class="text-right font-black">Valor inventario</th><th class="text-right font-black">Valor venta</th><th class="text-center font-black">Detalle</th></tr>';
 body.innerHTML=groups.map(g=>`<tr><td><button type="button" class="annual-link jn-inv-drill" data-jn-path="${h(g.id)}">${h(g.label)} ›</button>${g.parents.length?`<p class="jn-path">${h(g.parents.join(' › '))}</p>`:''}</td><td class="money">${g.products.length}</td><td class="money font-black">${num(g.qty)}${g.qty!==g.available?`<p class="jn-path">Disponible: ${num(g.available)}</p>`:''}</td><td class="money font-black">${rd(g.value)}</td><td class="money">${rd(g.sales)}</td><td class="text-center"><button type="button" class="secondary-action" data-jn-path="${h(g.id)}">Ver ›</button></td></tr>`).join('')||'<tr><td colspan="6" class="text-center">Sin productos en este filtro.</td></tr>';
 body.querySelectorAll('[data-jn-path]').forEach(b=>b.onclick=()=>{
  const g=groups.find(x=>x.id===b.dataset.jnPath);if(!g)return;
  invPath=g.path.slice();const next=g.path.length+1;
  if(g.products.some(p=>cleanPath(Comercial.full(p)).length>=next)){invDepth=next;}else invMode='list';
  renderInventario();
 });
}
let assetSelection=null;
const origAssetDetail=tablaDetalleActivo,origAssetRender=renderActivos,origAssetGroup=setGrupoActivo;
setGrupoActivo=function(g){assetSelection=null;return origAssetGroup.apply(this,arguments);};
function assetGroups(items){
 const map=new Map();
 for(const x of items){const label=macro(x.keys[0]);makeGroup(map,label,label).entries.push(x);}
 return [...map.values()].sort((a,b)=>total(b.entries,x=>x.a)-total(a.entries,x=>x.a)||a.label.localeCompare(b.label,'es'));
}
tablaDetalleActivo=function(g,T){
 if(g.nombre!=='Inventario')return origAssetDetail.apply(this,arguments);
 const groups=assetGroups(g.items);if(assetSelection&&!groups.some(x=>x.id===assetSelection))assetSelection=null;
 const selected=groups.find(x=>x.id===assetSelection), items=selected?.entries||g.items;
 const head='<tr><th scope="col">'+(selected?'Producto':'Macrocategoría')+'</th><th scope="col" '+(selected?'':'class="money"')+'>'+(selected?'Categoría':'Referencias')+'</th><th scope="col" class="money">Unidades</th><th scope="col" class="money">Valor actual</th></tr>';
 const body=selected?items.map(x=>`<tr><td>${activoIdentidad(x.keys.at(-1))}</td><td class="text-xs text-slate-500">${known(x.keys[1])?h(x.keys[1]):'—'}</td><td class="money">${x.bad?'—':num(x.q)}</td><td class="money font-black">${x.bad?'—':rd(x.a)}</td></tr>`).join(''):groups.map(a=>{const bad=a.entries.some(x=>x.bad);return `<tr><td><button class="act-group-name" type="button" data-jn-asset="${h(a.id)}">${h(a.label)} ›</button></td><td class="money">${a.entries.length}</td><td class="money">${bad?'—':num(total(a.entries,x=>x.q))}</td><td class="money font-black">${bad?'—':rd(total(a.entries,x=>x.a))}</td></tr>`;}).join('');
 const bad=selected?items.some(x=>x.bad):T.bad;
 return {head,body:body||'<tr><td colspan="4" class="text-center">No hay inventario al corte.</td></tr>',foot:`<tr class="act-directory-total"><td>Total ${selected?h(selected.label):'de inventario'}</td><td class="money">${selected?'':items.length}</td><td class="money">${bad?'—':num(total(items,x=>x.q))}</td><td class="money">${selected?(bad?'—':rd(total(items,x=>x.a))):activoImporte(g.valor)}</td></tr>`};
};
renderActivos=function(){
 const r=origAssetRender.apply(this,arguments), back=$('activos-volver');
 if(!back)return r;
 back.textContent='← Grupos';back.onclick=()=>setGrupoActivo('TODOS');
 if(AP.gAct==='Inventario'){
  $('activos-body').querySelectorAll('[data-jn-asset]').forEach(b=>b.onclick=()=>{assetSelection=b.dataset.jnAsset;renderActivos();});
  if(assetSelection){$('activos-titulo').textContent='Inventario · '+assetSelection;back.textContent='← Macrocategorías';back.onclick=()=>{assetSelection=null;renderActivos();};}
 }
 return r;
};
window.JerarquiaNegocio={renderInventario:inventoryView,expenseGroups,inventoryGroups,assetGroups};
if($('inventario-body')?.innerHTML)renderInventario();
if($('gastos-resumen')?.innerHTML)renderEgresos();
if($('activos-body')?.innerHTML)renderActivos();
})();
