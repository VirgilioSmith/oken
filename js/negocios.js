/* Multinegocio: selector a la derecha, Resumen general y Ajustes.
   El Resumen general usa las mismas funciones de cada negocio, sin fórmulas propias. */
(()=>{
  const sesion={get:k=>{try{return sessionStorage.getItem(k);}catch(e){return null;}},set:(k,v)=>{try{v===null?sessionStorage.removeItem(k):sessionStorage.setItem(k,v);}catch(e){}}};
  const general=()=>Negocios.todos();
  const varios=()=>Negocios.multi()&&Negocios.vivos().length>1;
  const PANTALLAS=[['resumen','Resumen'],['dashboard','Inteligencia financiera'],['catalogo','Productos'],['finanzas','Registrar egreso'],...Negocios.MODULOS];
  const pantallasDe=n=>PANTALLAS.filter(([k])=>{const o=Negocios.ocultos(n);return k==='catalogo'?!o.includes('inventario'):k==='finanzas'?!o.includes('gastos'):k==='operaciones'?n.plantilla==='liquor'&&!o.includes(k):!o.includes(k);});
  const nombreDe=k=>PANTALLAS.find(p=>p[0]===k)?.[1]||'';
  const vistaActual=()=>document.querySelector('.view-section.active')?.id.slice(5)||'resumen';
  const enGeneral=()=>!!$id('view-general')?.classList.contains('active');
  const vacio=()=>({catalogo:[],compras:[],ventas:[],egresos:[],formAtributos:[],categoriasGastos:[],clientes:[],metasGlobales:{},formComprasItems:[],proveedores:[],campanas:[],anuncios:[],balance:{activos:[],pasivos:[],cuentas:[]}});

  function datosDe(n){
    if(n.id===Negocios.activo().id)return state;
    let raw=null;try{raw=localStorage.getItem(n.clave);}catch(e){}
    if(raw===null)return null;
    try{const s={...vacio(),...JSON.parse(Almacen.abrir(raw))};normalizarTelefonosClientes(s);s.balance={...vacio().balance,...s.balance};return s;}catch(e){return undefined;}
  }
  /* Presta los datos de otro negocio a los cálculos y los devuelve siempre. No guarda nada. */
  function con(s,fn){
    const antes=state,nivel=segPath;state=s;segPath=[];
    try{return fn();}finally{state=antes;segPath=nivel;}
  }
  function primerMes(){
    return [...state.ventas,...state.egresos].map(x=>String(x.fecha||'').slice(0,7)).filter(Boolean).sort()[0];
  }
  function cifras(){
    const hoy=hoyISO(),todo=periodo==='ALL';
    const fin=todo?hoy:[finMesBalance(periodo),hoy].sort()[0];
    const flujo=dashboardIntervalResult(todo?'1900-01-01':periodo+'-01',fin)||{ing:0,egr:0,neto:0};
    const T=balanceTotales(corteBalance()),c=dashboardComparison(periodo,hoy);
    const actual=c&&dashboardIntervalResult(c.start,c.currentEnd),previo=c&&dashboardIntervalResult(c.priorStart,c.priorEnd),P=c&&balanceTotales(c.stockDate);
    return {flujo,T,c,actual,previo,P};
  }
  const COLS=[['Ingresos',x=>x.flujo.ing,x=>x.actual?.ing,x=>x.previo?.ing],['Costos y gastos',x=>x.flujo.egr,x=>x.actual?.egr,x=>x.previo?.egr,true],['Neto',x=>x.flujo.neto,x=>x.actual?.neto,x=>x.previo?.neto],
    ['Activos',x=>x.T.activos,x=>x.T.activos,x=>x.P?.activos],['Pasivos',x=>x.T.pasivos,x=>x.T.pasivos,x=>x.P?.pasivos,true],['Patrimonio neto',x=>x.T.patrimonio,x=>x.T.patrimonio,x=>x.P?.patrimonio]];

  function filas(){
    return Negocios.vivos().map(n=>{
      const s=datosDe(n);
      if(!s)return {n,aviso:s===null?'Sin abrir todavía':'No se pudieron leer sus datos'};
      try{return {n,x:con(s,cifras)};}catch(e){console.warn(e);return {n,aviso:'No se pudieron calcular sus cifras'};}
    });
  }
  const margen=(neto,ing)=>ing?`<small class="ng-margen">Margen ${pctTxt(neto/ing*100)}</small>`:'';
  function pintarGeneral(){
    const root=$id('view-general');if(!root)return;
    const F=filas(),ok=F.filter(f=>f.x),suma=fn=>cents(sumBy(ok,f=>fn(f.x)||0)),c=ok[0]?.x.c;
    const kpis=COLS.map(([label,valor,act,pre,inverso],i)=>`<article class="ng-kpi"><p>${label}</p><strong>${rd(suma(valor))}</strong><small class="home-variation">${c?dashboardVariation(suma(act),suma(pre),i<3?c.flowLabel:c.stockLabel,inverso):''}</small></article>`).join('');
    const body=F.map(f=>`<tr><th scope="row"><span class="ng-nombre"><i data-lucide="${Negocios.PLANTILLAS[f.n.plantilla].icon}"></i><span>${esc(f.n.nombre)}<small>${esc(Negocios.PLANTILLAS[f.n.plantilla].name)}</small></span></span></th>${f.x?COLS.map((col,i)=>`<td class="money">${rd(col[1](f.x))}${i===2?margen(f.x.flujo.neto,f.x.flujo.ing):''}</td>`).join(''):`<td colspan="6" class="ng-aviso">${f.aviso}</td>`}<td><button type="button" class="secondary-action" data-id="${esc(f.n.id)}" onclick="Multinegocio.entrar(this.dataset.id)">Entrar ›</button></td></tr>`).join('');
    root.innerHTML=`<div class="ng-kpis">${kpis}</div><div class="ng-tabla"><table><thead><tr><th scope="col">Negocio</th>${COLS.map(x=>`<th scope="col" class="money">${x[0]}</th>`).join('')}<th></th></tr></thead><tbody>${body}</tbody><tfoot><tr><th scope="row">Total</th>${COLS.map((col,i)=>`<td class="money">${rd(suma(col[1]))}${i===2?margen(suma(col[1]),suma(COLS[0][1])):''}</td>`).join('')}<td></td></tr></tfoot></table></div>`;
    if(window.lucide)lucide.createIcons();
  }
  /* El Resumen general ofrece los meses de todos los negocios. */
  function mesesGenerales(){
    const sel=$id('month-filter'),hoy=hoyISO().slice(0,7);let desde=hoy;
    for(const n of Negocios.vivos()){const s=datosDe(n);if(s)desde=[desde,con(s,primerMes)||hoy].sort()[0];}
    const meses=[];for(let [y,m]=desde.split('-').map(Number);`${y}-${String(m).padStart(2,'0')}`<=hoy&&meses.length<240;m===12?(y++,m=1):m++)meses.push(`${y}-${String(m).padStart(2,'0')}`);
    sel.innerHTML='<option value="ALL">Histórico Global</option>'+meses.reverse().map(m=>`<option value="${m}">${mesLabel(m)}</option>`).join('');
    if(periodo!=='ALL'&&!meses.includes(periodo))periodo=hoy;
    sel.value=periodo;
  }

  function ordenPendiente(){return (typeof carritoPOS!=='undefined'&&carritoPOS.length)||$id('vent-has-agenda')?.checked||$id('vent-has-campana')?.checked;}
  function recargar(id){
    if(ordenPendiente())return showToast('Termina o limpia la orden actual antes de cambiar de negocio.','error'),false;
    if(!guardarLocal())return showToast('No se pudo guardar. No se cambió de negocio.','error'),false;
    if(!Negocios.cambiar(r=>r.activo=id))return showToast('No se pudo cambiar de negocio.','error'),false;
    sesion.set('oken_vista','negocio');sesion.set('oken_salto','1');location.reload();return true;
  }
  function entrar(id){
    if(!id){navigate('general');return;}
    if(id!==Negocios.activo().id){if(!recargar(id))pintarSelector();return;}
    cerrarModal();sesion.set('oken_vista','negocio');navigate('resumen');
  }

  function pintarSelector(){
    const caja=$id('ng-selector');if(!caja)return;
    caja.querySelector('.ng-selector').hidden=!varios();
    caja.querySelector('select').innerHTML=(general()?'<option value="">Todos los negocios</option>':'')+Negocios.vivos().map(n=>`<option value="${esc(n.id)}">${esc(n.nombre)}</option>`).join('');
    caja.querySelector('select').value=enGeneral()?'':Negocios.activo().id;
    const marca=$id('ng-marca');if(marca)marca.textContent=varios()?(enGeneral()?'Todos los negocios':Negocios.activo().nombre):'';
  }

  /* ── Primeros pasos de un negocio propio; desaparece al completarlos ── */
  const PASOS=[['catalogo','inventario','Crear un producto',()=>state.catalogo.length],
    ['ventas','ventas','Hacer una venta',()=>state.ventas.length],
    ['finanzas','gastos','Registrar un gasto',()=>state.egresos.length]];
  function pintarPasos(){
    const vista=$id('view-resumen');if(!vista)return;
    let caja=$id('ng-pasos');
    const pasos=PASOS.filter(p=>!Negocios.ocultos().includes(p[1]));
    if(modoDemo||!pasos.length||pasos.every(p=>p[3]())){caja?.remove();return;}
    if(!caja){caja=document.createElement('section');caja.id='ng-pasos';caja.setAttribute('aria-label','Para empezar');vista.prepend(caja);}
    const sigue=pasos.find(p=>!p[3]());
    caja.innerHTML='<strong>Para empezar</strong>'+pasos.map((p,i)=>{const hecho=!!p[3]();return `<button type="button" class="ng-paso${hecho?' hecho':p===sigue?' sigue':''}" onclick="Multinegocio.paso('${p[0]}')"><span>${hecho?'✓':i+1}</span>${p[2]}</button>`;}).join('');
  }
  function paso(v){navigate(v);if(v==='finanzas')setGastoType('OPERATIVO');}

  /* ── Fijar la pantalla de entrada ── */
  function estaFijada(){
    const i=Negocios.inicio();if(!i)return false;
    return enGeneral()?i.negocio==='':i.negocio===Negocios.activo().id&&i.vista===vistaActual();
  }
  function pintarFijar(){
    const b=$id('ng-fijar');if(!b)return;
    const si=estaFijada(),texto=si?'Se abre siempre aquí. Pulsa para quitarlo.':'Abrir siempre aquí';
    b.hidden=!varios()||(!enGeneral()&&!nombreDe(vistaActual()));
    b.setAttribute('aria-pressed',String(si));b.setAttribute('aria-label',texto);b.title=texto;
  }
  function fijar(){
    const si=estaFijada(),i=si?null:enGeneral()?{negocio:''}:{negocio:Negocios.activo().id,vista:vistaActual()};
    if(!aplicar(r=>i?r.inicio=i:delete r.inicio))return;
    showToast(si?'Ya no hay pantalla fijada.':'Se abrirá siempre en '+(enGeneral()?'Todos los negocios':Negocios.activo().nombre+' · '+nombreDe(vistaActual()))+'.');
  }
  function inicioNegocio(v){
    aplicar(r=>{if(v==='auto')delete r.inicio;else r.inicio={negocio:v==='todos'?'':v,...(v==='todos'?{}:{vista:'resumen'})};});ajustes();
  }
  function inicioVista(v){aplicar(r=>{if(r.inicio)r.inicio.vista=v;});}
  function ajusteInicio(){
    const i=Negocios.inicio(),n=i&&i.negocio?Negocios.vivos().find(x=>x.id===i.negocio):null;
    const lista=Negocios.vivos();
    const op=(v,t,s)=>`<option value="${esc(v)}" ${s?'selected':''}>${esc(t)}</option>`;
    return `<div class="ng-negocio ng-fila"><label>Al entrar, abrir en<select class="input-premium" onchange="Multinegocio.inicioNegocio(this.value)">${op('auto','Automático',!i)}${general()?op('todos','Todos los negocios',i&&i.negocio===''):''}${lista.map(x=>op(x.id,x.nombre,n&&n.id===x.id)).join('')}</select></label>
      <label>Pantalla<select class="input-premium" ${n?'':'disabled'} onchange="Multinegocio.inicioVista(this.value)">${n?pantallasDe(n).map(([k,t])=>op(k,t,i.vista===k)).join(''):op('','—',true)}</select></label></div>`;
  }
  function verTodos(si){
    if(!aplicar(r=>r.todos=si))return;
    if(!si&&enGeneral())entrar(Negocios.activo().id);
    ajustes();
  }
  function preguntarTodos(){
    abrirModal('Todos los negocios',`<p class="ng-pregunta">¿Quieres ver la opción «Todos los negocios», con las cifras de todos sumadas?</p><div class="ng-acciones"><button type="button" class="secondary-action" onclick="Multinegocio.verTodos(false)">No, así no</button><button type="button" class="secondary-action" onclick="Multinegocio.verTodos(true)">Sí, verla</button></div>`,'max-w-md');
  }

  /* ── Ajustes ── */
  const opciones=sel=>Object.entries(Negocios.PLANTILLAS).map(([k,t])=>`<option value="${k}" ${k===sel?'selected':''}>${esc(t.name)}</option>`).join('');
  const abiertos=new Set();   // filas desplegadas; se conservan al repintar Ajustes
  function plegar(el){el.open?abiertos.add(el.dataset.id):abiertos.delete(el.dataset.id);}
  const cuenta=n=>{const o=Negocios.ocultos(n),m=Negocios.MODULOS.filter(([k])=>k!=='operaciones'||n.plantilla==='liquor');return [m.filter(([k])=>!o.includes(k)).length,m.length];};
  function tarjeta(n){
    const activo=n.id===Negocios.activo().id,ocultos=Negocios.ocultos(n),t=Negocios.PLANTILLAS[n.plantilla];
    const mods=Negocios.MODULOS.filter(([k])=>k!=='operaciones'||n.plantilla==='liquor');
    return `<details class="ng-negocio" data-id="${esc(n.id)}" ${abiertos.has(n.id)||!varios()?'open':''} ontoggle="Multinegocio.plegar(this)">
      <summary><i data-lucide="${t.icon}"></i><span class="ng-titulo">${esc(n.nombre)}<small>${esc(t.name)}</small></span>
      ${activo?'<span class="ng-activo">Abierto</span>':`<button type="button" class="secondary-action" onclick="event.preventDefault();Multinegocio.entrar('${esc(n.id)}')">Entrar</button>`}<span class="ng-editar">Editar</span></summary>
      <div class="ng-fila"><label>Nombre<input class="input-premium" maxlength="40" value="${esc(n.nombre)}" onchange="Multinegocio.renombrar('${esc(n.id)}',this.value)"></label>
      <label>Plantilla<select class="input-premium" onchange="Multinegocio.plantilla('${esc(n.id)}',this.value)">${opciones(n.plantilla)}</select></label></div>
      <p class="ng-subtitulo">Módulos <span class="ng-cuenta">${cuenta(n).join(' de ')}</span></p>
      <div class="ng-modulos">${mods.map(([k,m])=>`<label><input type="checkbox" ${ocultos.includes(k)?'':'checked'} onchange="Multinegocio.modulo('${esc(n.id)}','${k}',this.checked)"> ${m}</label>`).join('')}</div>
      ${n.plantilla==='liquor'?`<div class="ng-acciones"><button type="button" class="secondary-action" onclick="Multinegocio.copia('${esc(n.id)}')">Descargar copia</button>
      ${activo?'':`<button type="button" class="secondary-action" onclick="Multinegocio.archivar('${esc(n.id)}',true)">Archivar</button>`}</div>`:activo?'':`<div class="ng-acciones"><button type="button" class="secondary-action" onclick="Multinegocio.archivar('${esc(n.id)}',true)">Archivar</button></div>`}</details>`;
  }
  function ajustes(){
    const arch=Negocios.archivados();
    abrirModal('Ajustes de negocios',`<div class="ng-ajustes">
      ${window.Tema?.botones()?`<div><p class="text-xs font-black text-slate-500" style="margin-bottom:6px">Tema</p>${Tema.botones()}</div>`:''}
      <label class="ng-switch"><input type="checkbox" ${Negocios.multi()?'checked':''} onchange="Multinegocio.modo(this.checked)"> Usar varios negocios</label>
      ${varios()?`<label class="ng-switch"><input type="checkbox" ${general()?'checked':''} onchange="Multinegocio.verTodos(this.checked)"> Ver «Todos los negocios»</label>`:''}
      ${varios()?ajusteInicio():''}
      ${(Negocios.multi()?Negocios.vivos():[Negocios.activo()]).map(tarjeta).join('')}
      ${Negocios.multi()?`<details class="ng-alta"><summary>+ Añadir negocio</summary><form class="ng-nuevo" onsubmit="Multinegocio.crear(event)"><label>Nuevo negocio<input id="ng-nombre" class="input-premium" maxlength="40" required placeholder="Nombre"></label><label>Plantilla<select id="ng-plantilla" class="input-premium">${opciones('principal')}</select></label><label>Efectivo en caja hoy (RD$)<input id="ng-caja" type="number" min="0" step="0.01" class="input-premium" value="0"></label>
      <div class="ng-acciones">${Negocios.activo().plantilla==='liquor'?'<label class="secondary-action ng-archivo">Restaurar desde copia<input type="file" accept=".json,application/json" onchange="Multinegocio.restaurar(this)"></label>':''}<button class="secondary-action">Crear</button></div></form></details>`:''}
      ${Negocios.multi()&&arch.length?`<details><summary>Archivados (${arch.length})</summary>${arch.map(n=>`<div class="ng-archivado">${esc(n.nombre)}<button type="button" class="secondary-action" onclick="Multinegocio.archivar('${esc(n.id)}',false)">Recuperar</button></div>`).join('')}</details>`:''}
    </div>`,'max-w-2xl');
    if(window.lucide)lucide.createIcons();
  }
  function aplicar(fn){
    if(!Negocios.cambiar(fn))return showToast('No se pudo guardar el ajuste.','error'),false;
    pintarSelector();pintarFijar();if(enGeneral())pintarGeneral();return true;
  }
  function renombrar(id,valor){
    const nombre=valor.trim();
    if(!nombre||Negocios.vivos().some(n=>n.id!==id&&n.nombre.toLowerCase()===nombre.toLowerCase())){showToast('Escribe un nombre que no esté en uso.','error');return ajustes();}
    aplicar(r=>Negocios.buscar(r,id).nombre=nombre);
  }
  function plantilla(id,key){
    const abierto=id===Negocios.activo().id;
    if(abierto&&ordenPendiente()){showToast('Termina o limpia la orden actual antes de cambiar la plantilla.','error');return ajustes();}
    if(!aplicar(r=>{const n=Negocios.buscar(r,id);n.plantilla=key;delete n.ocultos;}))return;
    if(abierto&&guardarLocal()){sesion.set('oken_vista','negocio');sesion.set('oken_salto','1');sesion.set('oken_ajustes','1');location.reload();}else ajustes();
  }
  function modulo(id,key,visible){
    if(!aplicar(r=>{const n=Negocios.buscar(r,id),o=new Set(Negocios.ocultos(n));visible?o.delete(key):o.add(key);n.ocultos=[...o];}))return;
    if(id===Negocios.activo().id)applyBusinessTemplate();
    const c=document.querySelector(`.ng-negocio[data-id="${CSS.escape(id)}"] .ng-cuenta`);
    if(c)c.textContent=cuenta(Negocios.vivos().find(n=>n.id===id)).join(' de ');
  }
  function modo(multi){
    if(!aplicar(r=>r.multi=multi))return;
    if(!multi&&enGeneral())entrar(Negocios.activo().id);
    ajustes();
  }
  const enUso=nombre=>Negocios.vivos().some(n=>n.nombre.toLowerCase()===nombre.toLowerCase());
  /* Alta siempre en una clave nueva: nunca escribe sobre los datos de otro negocio. */
  function alta(nombre,key,s){
    let id,clave;do{id=uid('neg-');clave='oken_negocio_'+id+'_v1';}while(localStorage.getItem(clave)!==null);
    try{localStorage.setItem(clave,key==='liquor'?JSON.stringify(s):Almacen.empaquetar(JSON.stringify(s)));}catch(err){return showToast('No queda espacio en este navegador para otro negocio.','error');}
    const preguntar=Negocios.vivos().length===1||!Negocios.todosElegido();
    if(aplicar(r=>r.lista.push({id,nombre,plantilla:key,clave}))){showToast('Negocio «'+nombre+'» añadido.');preguntar?preguntarTodos():ajustes();}
  }
  function crear(e){
    e.preventDefault();
    const nombre=$id('ng-nombre').value.trim(),key=$id('ng-plantilla').value,saldo=Number($id('ng-caja').value||0);
    if(!nombre||enUso(nombre))return showToast('Escribe un nombre que no esté en uso.','error');
    if(!Number.isFinite(saldo)||saldo<0)return showToast('El efectivo en caja no puede ser negativo.','error');
    // Sin productos ni cifras de ejemplo: las categorías de la plantilla y la caja donde entra el dinero.
    const s=vacio();Negocios.categorias(key).forEach(c=>Comercial.ensurePath(s,c));
    s.balance.cuentas.push({id:uid('CTA-'),nombre:'Caja',tipo:CUENTA_TIPOS[0],entidad:'',fecha:hoyISO(),saldoInicial:cents(saldo),movimientos:[]});
    alta(nombre,key,s);
  }
  const registros=a=>Array.isArray(a)&&a.every(x=>x&&typeof x==='object'&&!Array.isArray(x));
  /* Los identificadores los crea la app: si traen comillas o etiquetas, el archivo fue manipulado. */
  const idSanos=o=>!o||typeof o!=='object'||Object.entries(o).every(([k,v])=>typeof v==='string'&&/^id$|Id$|_id$/.test(k)?!/[<>"'`\\]/.test(v):idSanos(v));
  function esCopia(s){
    if(!s||typeof s!=='object'||!['catalogo','compras','ventas','egresos','clientes','campanas','anuncios'].every(k=>registros(s[k])))return false;
    if(['proveedores','ventasAnuladas','ajustesInventario','egresosAnulados'].some(k=>s[k]!=null&&!registros(s[k])))return false;
    if(!idSanos(s))return false;
    const b=s.balance;return b==null||(typeof b==='object'&&!Array.isArray(b)&&['activos','pasivos','cuentas'].every(k=>b[k]==null||registros(b[k])));
  }
  async function restaurar(input){
    const archivo=input.files?.[0];input.value='';if(!archivo)return;
    let s=null;try{s=JSON.parse(await archivo.text());}catch(e){}
    if(!esCopia(s))return showToast('Ese archivo no es una copia de un negocio.','error');
    const base=(($id('ng-nombre')?.value||'').trim()||archivo.name.replace(/\.json$/i,'').replace(/^oken-/,'').replace(/(-respaldo)?-\d{4}-\d{2}-\d{2}.*$/,'').replace(/-/g,' ').trim()||'Negocio restaurado').slice(0,34);
    let nombre=base;for(let i=2;enUso(nombre);i++)nombre=base+' ('+i+')';
    const key=s.demoInfo?.plantilla==='liquor'?'liquor':$id('ng-plantilla')?.value||'principal';
    delete s.demoInfo;   // ya no es una demostración: no se vuelve a sembrar
    // Restaurar añade un negocio aparte: para poder verlo hay que usar varios.
    if(!Negocios.multi()&&!aplicar(r=>r.multi=true))return;
    alta(nombre,key,s);
  }
  function archivar(id,si){
    if(si&&!confirm('¿Archivar este negocio? Sus datos se conservan y puedes recuperarlo.'))return;
    if(aplicar(r=>Negocios.buscar(r,id).archivado=si))ajustes();
  }
  function copia(id){
    const n=Negocios.vivos().find(x=>x.id===id);let raw=null;try{raw=localStorage.getItem(n.clave);}catch(e){}
    if(raw===null)return showToast('Este negocio todavía no tiene datos guardados.','info');
    try{raw=Almacen.abrir(raw);}catch(e){}
    const url=URL.createObjectURL(new Blob([raw],{type:'application/json'})),a=document.createElement('a');
    a.href=url;a.download='oken-'+n.nombre.replace(/[^\p{L}\p{N}]+/gu,'-')+'-'+hoyISO()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  function montar(){
    const stage=$id('stage'),mes=$id('month-filter'),nav=document.querySelector('#sidebar nav');
    if(!stage||!mes||!nav)return;
    const vista=document.createElement('div');vista.id='view-general';vista.className='view-section';stage.appendChild(vista);
    mes.parentElement.insertAdjacentHTML('afterend','<div id="ng-selector" class="ng-barra"><div class="ng-selector" hidden><i data-lucide="building-2"></i><select aria-label="Negocio" onchange="Multinegocio.entrar(this.value)"></select></div><button type="button" id="ng-fijar" class="ng-fijar" onclick="Multinegocio.fijar()"><i data-lucide="pin"></i></button></div>');
    nav.insertAdjacentHTML('afterbegin','<button type="button" id="nav-general" onclick="navigate(\'general\')" class="ng-nav" aria-label="Resumen general"><i data-lucide="building-2" class="w-5 h-5"></i><span>Resumen general</span></button>');
    document.querySelector('#sidebar span.tracking-tight')?.insertAdjacentHTML('afterend','<span id="ng-marca" class="ng-marca"></span>');
    const boton=$id('business-templates-toggle');
    if(boton){boton.setAttribute('onclick','Multinegocio.ajustes()');boton.setAttribute('aria-label','Ajustes de negocios');boton.innerHTML='<i data-lucide="settings" class="w-[18px] h-[18px]"></i>';}

    const navegar=window.navigate;
    window.navigate=function(v){
      const salia=enGeneral();
      if(v==='general'&&!general())v='resumen';
      navegar.call(this,v);
      const g=v==='general';document.body.classList.toggle('vista-general',g);
      if(g){
        sesion.set('oken_vista',null);$id('page-title').textContent='Resumen general';const ic=$id('header-icon');if(ic){ic.innerHTML='<i data-lucide="building-2" class="w-6 h-6"></i>';if(window.lucide)lucide.createIcons();}document.title='Resumen general · öken';
        mesesGenerales();pintarGeneral();
      }else if(salia){sesion.set('oken_vista','negocio');updateMonthFilterOptions();renderAll();}
      pintarSelector();pintarFijar();if(v==='resumen')pintarPasos();
    };
    const pintarTodo=window.renderAll;
    window.renderAll=function(){pintarTodo.apply(this,arguments);if(enGeneral())pintarGeneral();pintarPasos();};

    pintarSelector();pintarFijar();pintarPasos();
    const salto=sesion.get('oken_salto');sesion.set('oken_salto',null);
    if(storageBlocked)return;
    const i=!salto&&Negocios.inicio();
    if(i&&i.negocio==='')navigate('general');
    else if(i&&i.negocio===Negocios.activo().id){sesion.set('oken_vista','negocio');navigate(pantallasDe(Negocios.activo()).some(p=>p[0]===i.vista)?i.vista:'resumen');}
    else if(!salto&&general()&&sesion.get('oken_vista')!=='negocio')navigate('general');
    if(sesion.get('oken_ajustes')){sesion.set('oken_ajustes',null);ajustes();}
    if(window.lucide)lucide.createIcons();
  }
  window.Multinegocio={datos:filas,paso,plegar,restaurar,fijar,inicioNegocio,inicioVista,verTodos,entrar,ajustes,renombrar,plantilla,modulo,modo,crear,archivar,copia,pintarGeneral};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',montar);else montar();
})();
