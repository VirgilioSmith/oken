/* Productos: directorio con búsqueda, stock, costo y margen; margen en vivo al registrar.
   Solo cambia la presentación: los datos y las acciones son los mismos. */
(()=>{
  const wrap=$id('tabla-catalogo-wrap');if(!wrap)return;
  const V={q:'',macro:'',orden:'clasificacion'};
  const limpio=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const margen=(precio,costo)=>precio>0&&costo>0?100*(precio-costo)/precio:null;

  wrap.innerHTML=`<div class="pd-card">
    <div class="pd-tools">
      <input id="pd-q" type="search" class="input-premium" placeholder="Buscar producto, atributo o clasificación" aria-label="Buscar producto">
      <select id="pd-macro" class="input-premium" aria-label="Macrocategoría"></select>
      <select id="pd-orden" class="input-premium" aria-label="Ordenar por"><option value="clasificacion">Por clasificación</option><option value="nombre">Por nombre</option><option value="margen">Menor margen primero</option><option value="stock">Menor stock primero</option></select>
      <span id="pd-cuenta" aria-live="polite"></span>
    </div>
    <div class="pd-scroll"><table class="pd-table"><thead><tr><th>Producto</th><th>Clasificación</th><th class="pd-n">Stock</th><th class="pd-n">Costo promedio</th><th class="pd-n">PVP</th><th class="pd-n">Margen</th><th>Acciones</th></tr></thead><tbody id="catalogo-body"></tbody></table></div>
  </div>`;

  function fila({p,niveles,pendientes,stock,disponible,costo,m},color){
    const attrs=(p.atributos||[]).map(a=>esc(a.clave)+': '+esc(a.valor)).join(' · ');
    return `<tr class="${color?'var-color':''}"><td><strong>${esc(color||p.nombre)}</strong><small>${attrs}</small></td>
      <td class="pd-ruta"><span>${esc(niveles.join(' › ')||'Sin clasificar')}</span>${pendientes?`<em>${pendientes} ${pendientes===1?'nivel pendiente':'niveles pendientes'}</em>`:''}</td>
      <td class="pd-n${bajoMinimo(p)?' pd-cero':''}">${stock}<small class="${bajoMinimo(p)?'pd-cero':''}">Mín. ${stockMinimo(p)}</small>${disponible<stock?`<small class="pd-cero">Disponible: ${disponible}</small>`:''}</td>
      <td class="pd-n">${costo>0?rd(costo):'—'}</td>
      <td class="pd-n"><strong>${rd(p.precio)}</strong></td>
      <td class="pd-n${m!==null&&m<0?' pd-cero':''}">${m===null?'—':m.toFixed(1)+'%'}</td>
      <td><div class="pd-acciones mas"><button type="button" class="secondary-action" data-id="${esc(p.id)}" onclick="ProductosDirectorio.editar(this.dataset.id)">Editar</button><button type="button" class="secondary-action" data-id="${esc(p.id)}" onclick="editarClasificacionProducto(this.dataset.id)">Clasificación</button><button type="button" class="secondary-action pd-borrar" data-id="${esc(p.id)}" onclick="eliminarProducto(this.dataset.id)">Eliminar</button>${MAS}</div></td></tr>`;
  }

  renderCatalogo=function(){
    const todos=state.catalogo.map(p=>{
      const path=Comercial.full(p),niveles=path.filter(x=>x&&!Comercial.isPending(x)),costo=costoPromedio(p.id);
      return {p,niveles,pendientes:path.length-niveles.length,stock:stockDe(p.id),disponible:stockDisponible(p.id),costo,m:margen(p.precio,costo)};
    });
    const macros=[...new Set(todos.map(x=>x.niveles[0]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
    if(!macros.includes(V.macro))V.macro='';
    $id('pd-macro').innerHTML='<option value="">Todas las macrocategorías</option>'+macros.map(m=>`<option${m===V.macro?' selected':''}>${esc(m)}</option>`).join('');
    const q=limpio(V.q.trim());
    const porNombre=(a,b)=>a.p.nombre.localeCompare(b.p.nombre,'es');
    const orden={clasificacion:(a,b)=>ruta(a.p).localeCompare(ruta(b.p),'es')||porNombre(a,b),nombre:porNombre,margen:(a,b)=>(a.m??Infinity)-(b.m??Infinity)||porNombre(a,b),stock:(a,b)=>a.stock-b.stock||porNombre(a,b)}[V.orden];
    const lista=todos.filter(x=>(!V.macro||x.niveles[0]===V.macro)&&(!q||limpio([x.p.nombre,x.p.id,...x.niveles,...(x.p.atributos||[]).map(a=>a.clave+' '+a.valor)].join(' ')).includes(q))).sort(orden);
    $id('pd-cuenta').textContent=`${lista.length} de ${todos.length} productos`;
    const de=new Map(lista.map(x=>[x.p.id,x]));
    const cabecera=(boton,hijos)=>{const x=hijos.map(p=>de.get(p.id)),stock=sumBy(x,v=>v.stock),pr=hijos.map(p=>Number(p.precio)||0);return `<tr class="var-grupo"><td>${boton}</td><td class="pd-ruta"><span>${esc(x[0].niveles.join(' › ')||'Sin clasificar')}</span></td><td class="pd-n">${stock}</td><td class="pd-n">—</td><td class="pd-n"><strong>${Math.min(...pr)<Math.max(...pr)?'Desde ':''}${rd(Math.min(...pr))}</strong></td><td class="pd-n">—</td><td></td></tr>`;};
    $id('catalogo-body').innerHTML=lista.length?(window.Variantes?.agrupa()?Variantes.filas(lista.map(x=>x.p),{fila:(p,color)=>fila(de.get(p.id),color),cabecera,todo:!!q}):lista.map(x=>fila(x)).join('')):`<tr><td colspan="7" class="pd-vacio">${todos.length?'Ningún producto coincide.':'Todavía no hay productos.'}</td></tr>`;
  };

  // Editar: mismas reglas que al registrar. Las ventas y compras ya hechas guardan su propio precio y costo.
  const atributo=(a={})=>`<div class="pd-attr"><input class="input-premium" data-k placeholder="Ej: Color" aria-label="Atributo" value="${esc(a.clave||'')}"><input class="input-premium" data-v placeholder="Ej: Verde oliva" aria-label="Valor" value="${esc(a.valor||'')}"><button type="button" class="secondary-action" aria-label="Quitar atributo" onclick="this.parentElement.remove()">×</button></div>`;
  function editar(id){
    const p=prodPorId(id);if(!p)return;
    abrirModal('Editar producto',`<form id="pd-editar" class="pd-form" novalidate>
      <label>Nombre<input id="pd-e-nombre" class="input-premium" value="${esc(p.nombre)}"></label>
      <div class="pd-tres">
        <label>Precio venta (PVP)<input id="pd-e-precio" type="number" min="0" step="0.01" class="input-premium" value="${esc(p.precio)}"></label>
        <label>Costo estimado<input id="pd-e-costo" type="number" min="0" step="0.01" class="input-premium" value="${esc(p.costo||0)}"></label>
        <label>Desc. máx (%)<input id="pd-e-desc" type="number" min="0" max="100" step="0.01" class="input-premium" value="${esc(p.descuento||0)}"></label>
      </div>
      <label>Stock mínimo<input id="pd-e-min" type="number" min="0" step="1" class="input-premium" value="${stockMinimo(p)}"></label>
      <div class="pd-attrs"><span>Atributos</span><div id="pd-e-attrs">${(p.atributos||[]).map(atributo).join('')}</div><button type="button" class="secondary-action" id="pd-e-mas">+ Añadir atributo</button></div>
      <div class="pd-pie"><button type="button" class="secondary-action" onclick="cerrarModal()">Cancelar</button><button type="submit" class="${BTN_DARK}">Guardar cambios</button></div>
    </form>`,'max-w-2xl');
    $id('pd-e-mas').onclick=()=>$id('pd-e-attrs').insertAdjacentHTML('beforeend',atributo());
    $id('pd-editar').onsubmit=e=>{
      e.preventDefault();
      const nombre=$id('pd-e-nombre').value.trim(),precio=parseFloat($id('pd-e-precio').value),costo=parseFloat($id('pd-e-costo').value)||0,descuento=parseFloat($id('pd-e-desc').value)||0;
      if(!nombre)return showToast('Escribe el nombre del producto.','error');
      if(!(precio>0))return showToast('El precio de venta debe ser mayor que cero.','error');
      if(costo<0||descuento<0||descuento>100)return showToast('Revisa el costo y el descuento.','error');
      if(state.catalogo.some(x=>x.id!==p.id&&x.nombre.toLowerCase()===nombre.toLowerCase()))return showToast('Ya existe un producto con ese nombre.','error');
      const stockMin=Number($id('pd-e-min').value);
      if($id('pd-e-min').value===''||!Number.isInteger(stockMin)||stockMin<0)return showToast('El stock mínimo es un número entero, desde 0.','error');
      const atributos=[...document.querySelectorAll('#pd-e-attrs .pd-attr')].map(f=>({clave:f.querySelector('[data-k]').value.trim(),valor:f.querySelector('[data-v]').value.trim()})).filter(a=>a.clave&&a.valor);
      const antes={nombre:p.nombre,precio:p.precio,costo:p.costo,descuento:p.descuento,atributos:p.atributos,stockMin:p.stockMin};
      Object.assign(p,{nombre,precio,costo,descuento,atributos,stockMin});
      if(!persistir()){Object.assign(p,antes);return;}
      cerrarModal();renderAll();renderCatalogoSelects();showToast('Producto actualizado.');
    };
  }
  window.ProductosDirectorio={editar};

  $id('pd-q').addEventListener('input',e=>{V.q=e.target.value;renderCatalogo();});
  $id('pd-macro').addEventListener('change',e=>{V.macro=e.target.value;renderCatalogo();});
  $id('pd-orden').addEventListener('change',e=>{V.orden=e.target.value;renderCatalogo();});

  // Margen en vivo junto al precio de venta.
  const precio=$id('prod-precio-base'),costo=$id('prod-costo-ref'),form=$id('form-producto');
  /* Alta en orden: qué es, cuánto vale y con cuánto empieza; a la derecha, dónde se clasifica y sus detalles. */
  if(form&&precio&&$id('atributos-container')){
    const nodo=(clase,titulo)=>{const d=document.createElement('section');d.className=clase;if(titulo)d.innerHTML='<h4 class="pd-titulo">'+titulo+'</h4>';return d;};
    const nombre=$id('prod-nombre').parentElement,precios=precio.closest('.grid'),stock=$id('prod-cant-inicial').parentElement,clasificacion=$id('prod-clasificacion').parentElement,atributos=$id('atributos-container').parentElement,anterior=nombre.closest('.grid');
    const cuerpo=nodo('pd-alta'),izq=nodo('pd-col'),der=nodo('pd-col');
    const s1=nodo('pd-sec','Producto'),s2=nodo('pd-sec','Precio'),s3=nodo('pd-sec','Inventario inicial (opcional)'),s4=nodo('pd-sec','Clasificación'),s5=nodo('pd-sec');
    s1.append(nombre);s2.append(precios);s3.append(stock);s4.append(clasificacion);s5.append(atributos);
    nombre.querySelector('label').textContent='Nombre';stock.querySelector('label').textContent='Cantidad';
    costo.parentElement.querySelector('label').textContent='Costo estimado (RD$)';
    stock.querySelectorAll('.grid label').forEach(l=>{const t=l.firstChild;if(t&&t.nodeType===3)t.textContent=t.textContent.replace(' (opcional)','');});
    s3.querySelector('h4').textContent='Inventario';
    stock.querySelector('.grid').insertAdjacentHTML('beforeend','<label class="text-xs font-bold text-slate-500">Stock mínimo<input id="prod-min" type="number" min="0" step="1" value="'+STOCK_MINIMO+'" class="input-premium"></label>');
    stock.querySelector('.grid').style.gridTemplateColumns='repeat(3,minmax(0,1fr))';
    izq.append(s1,s2,s3);der.append(s4,s5);cuerpo.append(izq,der);form.prepend(cuerpo);anterior.remove();
  }
  if(precio&&costo&&form){
    const nota=document.createElement('p');nota.className='pd-margen';nota.setAttribute('aria-live','polite');precio.insertAdjacentElement('afterend',nota);
    const pintar=()=>{const p=parseFloat(precio.value),c=parseFloat(costo.value),m=margen(p,c);nota.textContent=m===null?'':`Margen ${m.toFixed(1)}% · ${rd(p-c)} por unidad`;nota.classList.toggle('pd-cero',m!==null&&m<0);};
    precio.addEventListener('input',pintar);costo.addEventListener('input',pintar);form.addEventListener('reset',()=>setTimeout(pintar));
  }
  renderCatalogo();
})();
