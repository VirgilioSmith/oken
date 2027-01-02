/* Inventario en PC (negocio principal): un solo botón «Filtros» reúne el estado del stock y la jerarquía comercial. */
(()=>{
  if(typeof businessTemplate==='undefined'||businessTemplate==='liquor')return;
  const caja=document.querySelector('#view-inventario .inv-quick-filters'),sel=document.getElementById('inv-stock-status');
  if(!caja||!sel)return;
  const grupo=document.createElement('div');grupo.className='inv-filtro';
  grupo.innerHTML='<button type="button" id="inv-filtro-btn" class="secondary-action" aria-expanded="false" aria-controls="inv-filtro-panel"><i data-lucide="sliders-horizontal" class="w-4 h-4" aria-hidden="true"></i> <span>Filtros</span></button><div id="inv-filtro-panel" role="group" aria-label="Filtros de inventario" hidden><label class="inv-campo"><span>Stock</span></label><div id="inv-niveles"></div><button type="button" id="inv-filtro-limpiar" class="secondary-action">Quitar filtros</button></div>';
  const etiqueta=sel.closest('label');
  etiqueta.before(grupo);
  grupo.querySelector('.inv-campo').append(sel);
  etiqueta.remove();
  const boton=grupo.querySelector('#inv-filtro-btn'),panel=grupo.querySelector('#inv-filtro-panel'),niveles=grupo.querySelector('#inv-niveles');
  const abrir=v=>{panel.hidden=!v;boton.setAttribute('aria-expanded',String(v));};
  function pintar(){
    const foco=document.activeElement?.dataset?.nivel;
    niveles.innerHTML=Comercial.labels.map((nombre,i)=>{
      if(invPath.length<i)return '';
      const padre=invPath.slice(0,i),vals=[...new Set(state.catalogo.filter(p=>Comercial.prefix(Comercial.full(p),padre)).map(p=>Comercial.full(p)[i]))].filter(Boolean);
      if(!vals.length)return '';
      return `<label class="inv-campo"><span>${esc(nombre)}</span><select class="input-premium" data-nivel="${i}"><option value="">Todos</option>${vals.map((v,j)=>`<option value="${j}" data-valor="${esc(v)}"${invPath[i]===v?' selected':''}>${esc(v)}</option>`).join('')}</select></label>`;
    }).join('');
    if(foco!==undefined)niveles.querySelector(`[data-nivel="${foco}"]`)?.focus();
    const n=Number(!!sel.value)+Number(!!invPath.length),texto=invPath.length?invPath.at(-1):'Filtros';
    boton.querySelector('span').textContent=texto+(n>1?' · '+n:'');
    boton.classList.toggle('activo',n>0);
  }
  niveles.addEventListener('change',e=>{
    const s=e.target.closest('select[data-nivel]');if(!s)return;
    const i=Number(s.dataset.nivel),valor=s.selectedOptions[0]?.dataset.valor;
    setInvPath(Comercial.encode(valor===undefined?invPath.slice(0,i):[...invPath.slice(0,i),valor]));
  });
  boton.onclick=()=>abrir(panel.hidden);
  grupo.querySelector('#inv-filtro-limpiar').onclick=()=>{sel.value='';setInvPath(Comercial.encode([]));abrir(false);};
  document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!grupo.contains(e.target))abrir(false);});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){abrir(false);boton.focus();}});
  const dibujar=window.renderInventario;
  window.renderInventario=function(){const r=dibujar.apply(this,arguments);pintar();return r;};
  pintar();window.lucide?.createIcons();
  // Sin rótulo ni explicación: los estados y Listado/Jerarquía comparten la línea de arriba de la tabla.
  const tabla=document.getElementById('inventario-body').closest('table').parentElement,estados=tabla.parentElement.querySelector('.rd-estados'),cabecera=tabla.previousElementSibling;
  if(estados&&cabecera&&cabecera!==estados){cabecera.classList.add('inv-cabecera');cabecera.prepend(estados);}
})();
