/* Öken 16 · Navegación unificada de Enterprise Intelligence.
   Una sola configuración (rutas, nombres, iconos, jerarquía, contexto y acciones) y un solo
   renderizador para escritorio (Öken 21: solo web de escritorio):
     · Barra lateral contraíble por niveles: Dirección › Estrategia › Análisis en el grupo;
       Gestión empresarial › Análisis en cada empresa.
     · Cabecera compacta con ruta, buscador global ⌘/Ctrl K y acciones.
     · Paleta de comandos: rutas del contexto actual primero, empresas y acciones.
   Sustituye a las capas históricas de renderNav (eb6, eb7, eb9, eb10, chora, móvil 11.1, Öken 12).
   No toca lógica de negocio: solo llama a go(), a los delegados existentes y a los datos ya expuestos. */
(function(){
'use strict';
const NAV_VERSION='22.0.0';
const doc=document,root=doc.documentElement;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const store={get(k,d){try{const v=localStorage.getItem(k);return v===null?d:v}catch(_){return d}},set(k,v){try{localStorage.setItem(k,v)}catch(_){}}};

/* ───────── Iconografía única (24×24, trazo 1.75) ───────── */
const ICON={
 home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9v11h5v-6h4v6h5V9"/>',
 pos:'<path d="M5 7h14l-1.2 12.2a1.6 1.6 0 0 1-1.6 1.4H7.8a1.6 1.6 0 0 1-1.6-1.4Z"/><path d="M9 7V5.5a3 3 0 0 1 6 0V7"/>',
 cash:'<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 12h.01M18 12h.01"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
 users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.6a6 6 0 0 1 3.5 5.4"/>',
 tag:'<path d="M3 12V4.5A1.5 1.5 0 0 1 4.5 3H12l9 9-9 9Z"/><circle cx="7.5" cy="7.5" r="1.4"/>',
 box:'<path d="m21 8-9-5-9 5v8l9 5 9-5Z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
 truck:'<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
 factory:'<path d="M3 21V10l6 4v-4l6 4V6l6 3v12Z"/><path d="M7 18h2M12 18h2M17 18h1"/>',
 chart:'<path d="M4 20V11M10 20V5M16 20v-6M2 20h20"/>',
 wallet:'<path d="M19 9V6a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V7"/><path d="M16.5 14.5h.01"/>',
 megaphone:'<path d="M3 10.5v3a1 1 0 0 0 1 1h3l7 4.5v-14L7 9.5H4a1 1 0 0 0-1 1Z"/><path d="M18 9a4.2 4.2 0 0 1 0 6"/>',
 spark:'<path d="m12 3 2 6.9L21 12l-7 2.1L12 21l-2-6.9L3 12l7-2.1Z"/>',
 compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5Z"/>',
 shield:'<path d="M12 3 4.5 6v6c0 4.3 3.2 8 7.5 9 4.3-1 7.5-4.7 7.5-9V6Z"/><path d="m9 12 2 2 4-4"/>',
 settings:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
 grid:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
 building:'<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3"/>',
 book:'<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3Z"/><path d="M5 17a3 3 0 0 1 3-3h11M9 8h6"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 register:'<rect x="4" y="11" width="16" height="9" rx="1.5"/><path d="M7 11V5h10v6M8 15h2M12 15h2M16 15h.01"/>',
 layers:'<path d="m12 3 9 5-9 5-9-5Z"/><path d="m3 13 9 5 9-5"/>',
 target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
 heart:'<path d="M12 20s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 5.8-8 11-8 11Z"/>',
 check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 trend:'<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
 more:'<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 down:'<path d="m6 9 6 6 6-6"/>',
 right:'<path d="m9 6 6 6-6 6"/>',
 panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
 close:'<path d="M6 6l12 12M18 6 6 18"/>',
 tick:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
 contrast:'<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18Z" fill="currentColor" stroke="none"/>',
 swap:'<path d="M7 7h13l-3.5-3.5M17 17H4l3.5 3.5"/>',
 receipt:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2Z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
 back:'<path d="M15 6l-6 6 6 6"/>',
 bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
 dot:'<circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none"/>'
};
const svg=(k,size=20)=>`<svg class="on-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON[k]||ICON.dot}</svg>`;

/* ───────── Configuración única de rutas ─────────
   label: nombre en menús · short: etiqueta de la barra inferior · title: título de página · icon · keys: sinónimos
   parent: módulo al que pertenece (submenú contextual) */
const ROUTES={
 chora:{label:'Visión global',title:'Visión global',icon:'home',keys:'grupo inicio resumen ingresos egresos neto visión global'},
 empresas:{label:'Empresas',title:'Empresas',icon:'building',keys:'directorio empresas abrir'},
 arquitectura:{label:'Arquitectura empresarial',title:'Arquitectura empresarial',icon:'layers',keys:'estructura organigrama organización relaciones mercado mercados segmentos experiencia recorrido del cliente propuesta de valor'},
 macronicho:{label:'Macronicho',title:'Macronicho',icon:'grid',keys:'macronichos macro-categorías macrocategoría categorías',parent:'arquitectura'},
 nicho:{label:'Nicho',title:'Nicho',icon:'compass',keys:'nichos subnichos especialización',parent:'arquitectura'},
 producto:{label:'Producto',title:'Producto',icon:'box',keys:'productos portafolio',parent:'arquitectura'},
 inteligencia:{label:'Analítica avanzada',title:'Analítica avanzada',icon:'trend',keys:'analítica avanzada informes inteligencia financiera comercial comparar explorar reportes'},
 dashboard:{label:'Resumen',title:'Resumen',icon:'building',keys:'empresa resumen'},
 ventas:{label:'Ventas y cobros',title:'Ventas y cobros',icon:'receipt',keys:'ventas facturas cobros cartera por cobrar'},
 finanzas:{label:'Finanzas',title:'Gastos y finanzas',icon:'wallet',keys:'gastos egresos contabilidad'},
 bancos:{label:'Bancos',title:'Bancos',icon:'cash',keys:'bancos cuentas tarjetas préstamos certificados fondo',parent:'finanzas'},
 metas:{label:'Metas de ventas',title:'Metas de ventas',icon:'target',keys:'metas objetivos meta mensual cumplimiento ritmo proyección facturación',parent:'ventas'},
 cxc:{label:'Cuentas por cobrar',title:'Cuentas por cobrar',icon:'clock',keys:'cobrar cxc cartera antigüedad saldos clientes deuda morosidad vencido facturas pendientes',parent:'ventas'},
 kardex:{label:'Kardex de inventario',title:'Kardex de inventario',icon:'book',keys:'kardex libro auxiliar inventario movimientos entradas salidas saldo existencias lotes fifo',parent:'inventario'},
 pos:{label:'Punto de venta',title:'Punto de venta',icon:'register',keys:'pos caja cobrar vender mostrador turno arqueo devolución ticket efectivo'},
 activos:{label:'Activos y patrimonio',title:'Activos y patrimonio',icon:'layers',keys:'activos fijos patrimonio valor contable mercado rentabilidad mantenimiento financiamiento simulador depreciación amortización equipos vehículos mobiliario intangibles capex'},
 inventario:{label:'Inventario',title:'Inventario y Kardex',icon:'box',keys:'stock kardex existencias catálogo catalogo productos'},
 catalogo:{label:'Productos',title:'Productos',icon:'tag',keys:'catálogo catalogo productos precios sku',parent:'inventario'},
 compras:{label:'Compras',title:'Compras y recepción',icon:'truck',keys:'recepción pedidos'},
 proveedores:{label:'Proveedores',title:'Proveedores',icon:'factory',keys:'suplidores'},
 crm:{label:'Clientes',title:'Clientes',icon:'users',keys:'crm cliente contactos'},
 agenda:{label:'Agenda',title:'Agenda y logística',icon:'calendar',keys:'entregas citas logística'},
 campanas:{label:'Marketing',title:'Marketing y ROI',icon:'megaphone',keys:'campañas roi'},
 analitica:{label:'Análisis detallado',title:'Análisis detallado',icon:'chart',keys:'perspectivas explorador',parent:'inteligencia'},
 intelligence:{label:'Öken Intelligence',title:'Öken Intelligence',icon:'spark',keys:'ia alertas hallazgos',parent:'inteligencia'},
 estratega:{label:'Öken Estratega',title:'Öken Estratega',icon:'compass',keys:'estrategia plan',parent:'inteligencia'},
 configuracion:{label:'Ajustes',title:'Datos y configuración',icon:'settings',keys:'configuración datos empresa'},
 integridad:{label:'Integridad y respaldos',title:'Integridad y respaldos',icon:'shield',keys:'respaldo backup auditoría',parent:'configuracion'}
};
/* Arquitectura empresarial: del grupo (macro) a cada empresa (micro). */
const CONTEXTS={
 group:{name:'Grupo',home:'chora',
  sections:[
   {id:'direccion',label:'Dirección',items:['chora','empresas']},
   {id:'estrategia',label:'Estrategia',items:['arquitectura']},
   {id:'analisis',label:'Análisis',items:['inteligencia']}
  ]},
 company:{name:'Empresa',home:'dashboard',
  sections:[
   {id:'empresa',label:null,items:['dashboard']},
   {id:'gestion',label:'Gestión empresarial',items:['pos','ventas','inventario','compras','finanzas','activos','crm','proveedores','agenda','campanas']},
   {id:'analisis',label:'Análisis',items:['inteligencia']}
  ],
  children:{inteligencia:['intelligence','estratega'],ventas:['cxc','metas'],finanzas:['bancos']}}
};
const GROUP_ROUTES=new Set(['chora','empresas','arquitectura','macronicho','nicho','producto']);
/* Vistas que usan el filtro de período global */
const PERIOD_VIEWS=new Set(['chora','empresas','dashboard','ventas','finanzas','campanas','analitica','intelligence']);
/* Permisos: una ruta solo se ofrece si el motor la conoce y su vista existe. */
const can=id=>!!ROUTES[id]&&!!doc.getElementById('view-'+id);

const currentView=()=>{try{return view}catch(_){return 'dashboard'}};
const contextOf=id=>id==='inteligencia'?(window.OkenEnterprise?.scope?.()==='company'?'company':'group'):GROUP_ROUTES.has(id)?'group':'company';
const sectionOf=id=>{const r=ROUTES[id];const key=r?.parent||id;const ctx=CONTEXTS[contextOf(id)];const s=ctx.sections.find(x=>x.items.includes(key));return s&&s.label?s.label:ctx.name;};
const companies=()=>{try{return choraRead().companies||[]}catch(_){return []}};
const activeCompany=()=>{try{return choraActive||companies()[0]||{name:'Öken',id:'base'}}catch(_){return {name:'Öken',id:'base'}}};
const mod=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent)?'⌘K':'Ctrl K';

/* ───────── Apariencia: tema + color de acento ───────── */
const THEME_KEY=OKEN_STORAGE.appearance,ACCENT_KEY='oken.ui.accent.v1';
const ACCENTS=[['verde','Verde Öken','#0f6a47'],['azul','Azul','#1f5fd6'],['violeta','Violeta','#6941c6'],['coral','Coral','#c2410c'],['grafito','Grafito','#1f2937']];
const themeMedia=matchMedia('(prefers-color-scheme: dark)');
let theme=store.get(THEME_KEY,'light');if(!['light','dark','black','system'].includes(theme))theme='light';
let accent=store.get(ACCENT_KEY,'verde');if(!ACCENTS.some(a=>a[0]===accent))accent='verde';
function applyAppearance(){
 const resolved=theme==='system'?(themeMedia.matches?'dark':'light'):theme;
 root.dataset.okenTheme=resolved;root.dataset.okenAccent=accent;
 const meta=doc.querySelector('meta[name="theme-color"]');
 if(meta)meta.content=resolved==='black'?'#000000':resolved==='dark'?'#0e1013':'#f3f4f1';
 doc.querySelectorAll('.oken-appearance select').forEach(el=>{el.value=theme});
 doc.querySelectorAll('[data-on-theme]').forEach(el=>el.setAttribute('aria-checked',String(el.dataset.onTheme===theme)));
 doc.querySelectorAll('[data-on-accent]').forEach(el=>el.setAttribute('aria-checked',String(el.dataset.onAccent===accent)));
}
function setTheme(v){theme=v;store.set(THEME_KEY,v);applyAppearance()}
function setAccent(v){accent=v;store.set(ACCENT_KEY,v);applyAppearance()}
themeMedia.addEventListener('change',applyAppearance);
applyAppearance();
const appearanceMarkup=(prefix)=>`<div class="on-appearance">
 <label class="oken-appearance"><span>Tema</span><select aria-label="Apariencia de Öken"><option value="light">Claro</option><option value="dark">Oscuro</option><option value="black">Negro real</option><option value="system">Sistema</option></select></label>
 <div class="on-accents" role="radiogroup" aria-label="Color de acento">${ACCENTS.map(([id,name,hex])=>`<button type="button" role="radio" class="on-swatch" data-on-accent="${id}" aria-checked="${id===accent}" aria-label="${esc(name)}" title="${esc(name)}" style="--sw:${hex}" id="${prefix}-acc-${id}"><span></span></button>`).join('')}</div>
</div>`;

/* ───────── Piezas comunes ───────── */
const itemMarkup=(id,{cls='on-item',compactLabel=false}={})=>{const r=ROUTES[id];const label=compactLabel?(r.short||r.label):r.label;
 return `<button type="button" class="${cls}" data-view="${id}" data-on-route="${id}" aria-label="${esc(label)}" data-q-tip="${esc(label)}"><span class="on-item-ico">${svg(r.icon,20)}</span><span class="on-item-label" aria-hidden="true">${esc(label)}</span></button>`;};
const companyList=()=>{const active=activeCompany(),list=companies();
 return `${list.map(c=>`<button type="button" class="on-menu-row" role="menuitemradio" aria-checked="${c.id===active.id}" ${c.id===active.id?`data-view="${CONTEXTS.company.home}"`:`data-chora="company-open" data-id="${esc(c.id)}"`}><span class="on-avatar">${esc((c.name||'?').slice(0,1).toUpperCase())}</span><span class="on-menu-text">${esc(c.name)}</span>${c.id===active.id?svg('tick',16):''}</button>`).join('')}
 <div class="on-menu-sep" role="separator"></div>
 <button type="button" class="on-menu-row" role="menuitem" data-view="chora"><span class="on-avatar on-avatar-ghost">${svg('grid',14)}</span><span class="on-menu-text">Visión del grupo</span></button>
 <button type="button" class="on-menu-row" role="menuitem" data-view="empresas"><span class="on-avatar on-avatar-ghost">${svg('settings',14)}</span><span class="on-menu-text">Gestionar empresas</span></button>`;};

/* ───────── Escritorio: carril de iconos (Öken 22) ─────────
   Solo iconos, agrupados en cápsulas: contexto (grupo/empresa), una cápsula por sección operativa
   y, separada al pie, la de configuración. Los nombres se muestran como tooltips discretos. */
let builtSig='';
function sidebarMarkup(ctx){
 const c=CONTEXTS[ctx],active=activeCompany();
 const sections=c.sections.map(s=>{const items=s.items.filter(can);if(!items.length)return '';
  return `<div class="on-section" role="group" ${s.label?`aria-labelledby="on-sec-${s.id}"`:'aria-label="Principal"'}>${s.label?`<div class="on-section-label" id="on-sec-${s.id}">${esc(s.label)}</div>`:''}${items.map(id=>itemMarkup(id)+((c.children||{})[id]?`<div class="on-children" data-on-parent="${id}">${c.children[id].filter(can).map(k=>itemMarkup(k,{cls:'on-item on-child'})).join('')}</div>`:'')).join('')}</div>`;}).join('');
 const wsName=ctx==='group'?'Grupo':active.name;
 const wsSub=ctx==='group'?companies().length+' empresas · activa: '+(active.name||'—'):'Grupo · '+companies().length+' empresas';
 return `<div class="brand on-brand sr-only"><h1>Öken</h1></div>
 <div class="on-ws">
  <button type="button" class="on-ws-btn" data-on="workspace" aria-haspopup="menu" aria-expanded="false" aria-controls="on-ws-menu" data-q-tip="${esc(wsName+' · '+wsSub)}">
   <span class="on-avatar">${ctx==='group'?svg('grid',18):esc((active.name||'Ö').slice(0,1).toUpperCase())}</span>
   <span class="on-ws-text"><strong>${esc(wsName)}</strong><small>${esc(wsSub)}</small></span>
  </button>
  <div class="on-menu" id="on-ws-menu" role="menu" aria-label="Cambiar contexto" hidden>${companyList()}</div>
  ${ctx==='company'?`<button type="button" class="on-item on-back" data-view="chora" aria-label="Volver al grupo" data-q-tip="Volver al grupo"><span class="on-item-ico">${svg('back',20)}</span><span class="on-item-label" aria-hidden="true">Grupo</span></button>`:''}
 </div>
 <nav class="on-nav" aria-label="Navegación ${ctx==='group'?'del grupo':'de la empresa'}">${sections}</nav>
 <div class="on-side-foot" role="group" aria-label="Configuración">
  ${can('configuracion')?itemMarkup('configuracion')+`<div class="on-children" data-on-parent="configuracion">${can('integridad')?itemMarkup('integridad',{cls:'on-item on-child'}):''}</div>`:''}
  <div class="on-pop-wrap">
   <button type="button" class="on-item" data-on="appearance" aria-haspopup="dialog" aria-expanded="false" aria-controls="on-appearance-pop" aria-label="Apariencia" data-q-tip="Apariencia"><span class="on-item-ico">${svg('contrast',20)}</span><span class="on-item-label" aria-hidden="true">Apariencia</span></button>
   <div class="on-pop" id="on-appearance-pop" role="dialog" aria-label="Apariencia" hidden>${appearanceMarkup('side')}</div>
  </div>
  <a class="on-item on-demo" href="${demoHref()}" data-on-demo aria-label="${demoLabel()}" data-q-tip="${demoLabel()}"><span class="on-item-ico">${svg('layers',20)}</span><span class="on-item-label" aria-hidden="true">${demoLabel()}</span></a>
  <div class="on-local" data-q-tip="Datos guardados en este dispositivo" tabindex="0"><i aria-hidden="true"></i><span id="local-status" class="sr-only">Guardado local</span></div>
 </div>`;
}
/* Acceso permanente a la demostración (8 empresas ficticias) o de vuelta a los datos reales. */
const isDemo=()=>{try{return !!CHORA_DEMO}catch(_){return /[?&]edicion=demo\b/.test(location.search)}};
const demoHref=()=>isDemo()?location.pathname:location.pathname+'?edicion=demo';
const demoLabel=()=>isDemo()?'Volver a mis datos reales':'Ver datos de demostración';
function renderSidebar(ctx){
 const host=doc.getElementById('sidebar');if(!host)return;
 const sig=[ctx,activeCompany().id,companies().map(c=>c.id+':'+c.name).join(','),[...Object.keys(ROUTES)].filter(can).length].join('|');
 if(sig!==builtSig||!host.querySelector('.on-nav')){
  const status=doc.getElementById('local-status')?.textContent;
  host.className='on-side';host.removeAttribute('data-eb7-build');
  host.setAttribute('aria-label','Menú principal');
  host.innerHTML=sidebarMarkup(ctx);builtSig=sig;
  if(status)doc.getElementById('local-status').textContent=status;
  applyAppearance();
 }
 doc.querySelector('.app')?.classList.remove('on-collapsed');
}

/* ───────── Cabecera única ───────── */
function buildTopbar(){
 const top=doc.querySelector('.topbar');if(!top||top.dataset.onBuilt)return;
 top.dataset.onBuilt='1';top.classList.add('on-top');
 const title=doc.getElementById('top-title'),actions=top.querySelector('.topactions');
 const head=doc.createElement('div');head.className='on-top-title';
 head.innerHTML='<span class="on-crumb" id="on-crumb"></span>';if(title)head.append(title);
 top.prepend(head);
 /* Öken 22 · cabecera en cápsula: marca a la izquierda, secciones centradas en una cápsula secundaria. */
 const brand=doc.createElement('button');brand.type='button';brand.className='q-brand';brand.dataset.qHome='1';brand.dataset.qTip='Inicio';
 brand.innerHTML='<span class="q-mark" aria-hidden="true">Ö</span><span class="q-word">Öken</span>';
 const tabs=doc.createElement('nav');tabs.className='q-tabs';tabs.id='q-tabs';tabs.setAttribute('aria-label','Secciones');
 top.prepend(brand);brand.after(tabs);
 /* Nodos heredados que otros módulos aún consultan (#today-pill): se conservan ocultos. */
 top.querySelectorAll('.topbrand,.date-pill,.eb6-profile').forEach(el=>{el.hidden=true;el.setAttribute('aria-hidden','true');});
 const trigger=doc.getElementById('command-trigger');
 if(trigger){trigger.innerHTML=`${svg('search',20)}<span class="on-search-label sr-only">Buscar en Öken</span> <kbd class="sr-only">${mod}</kbd>`;trigger.dataset.qTip='Buscar · '+mod;trigger.setAttribute('aria-label','Buscar en Öken '+mod);trigger.title='Buscar ('+mod+')';}
 const bell=doc.getElementById('eb6-notify');if(bell){const count=bell.querySelector('#eb6-alert-count');bell.innerHTML=svg('bell',20);if(count)bell.append(count);bell.dataset.qTip='Alertas';}
 const reg=doc.getElementById('quick-register');if(reg){reg.innerHTML=`${svg('plus',18)}<span class="oken-register-label">Registrar</span>`;reg.setAttribute('aria-label','Registrar operación');}
 if(actions&&trigger)actions.prepend(trigger);
 /* Período y Registrar a la derecha, después de buscar y alertas (como el selector de fechas de la referencia). */
 const pp=top.querySelector('.period-picker');if(actions&&pp&&bell)bell.after(pp);if(actions&&reg)actions.append(reg);

}
/* Cápsula de secciones del contexto actual: cada píldora abre la primera vista de su sección. */
const TAB_LABEL={empresa:'Resumen',gestion:'Gestión'};
function renderTabs(id){
 const host=doc.getElementById('q-tabs');if(!host)return;
 const ctx=contextOf(id),c=CONTEXTS[ctx],key=ROUTES[id]?.parent||id;
 const secs=c.sections.map(s=>({s,first:s.items.find(can)})).filter(x=>x.first);
 const sig=ctx+'|'+secs.map(x=>x.s.id).join(',');
 if(host.dataset.sig!==sig){host.dataset.sig=sig;host.innerHTML=secs.map(({s,first})=>`<button type="button" class="q-tab" data-view="${first}" data-q-sec="${s.id}">${esc(TAB_LABEL[s.id]||s.label||c.name)}</button>`).join('');}
 const cur=c.sections.find(s=>s.items.includes(key))?.id;
 for(const b of host.querySelectorAll('.q-tab')){const on=b.dataset.qSec===cur;b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');}
 const brand=doc.querySelector('.q-brand');if(brand)brand.dataset.view=c.home;
}
function syncTopbar(id){
 if(typeof markAlerts==='function')markAlerts();
 renderTabs(id);
 const r=ROUTES[id];const crumb=doc.getElementById('on-crumb'),title=doc.getElementById('top-title');
 if(r){if(title&&title.textContent!==r.title)title.textContent=r.title;if(crumb){const ctx=contextOf(id);const s=ctx==='company'?activeCompany().name+(r.parent?' · '+ROUTES[r.parent].label:''):(r.parent?ROUTES[r.parent].label:sectionOf(id));crumb.textContent=s;crumb.hidden=!s||s===r.title;}}
 doc.querySelector('.topbar .period-picker')?.toggleAttribute('hidden',!PERIOD_VIEWS.has(id));
 if(r)doc.title=(id===CONTEXTS.group.home?'':r.title+' · ')+(doc.title.includes('Demostración')?'Öken · Demostración':'Öken');
}

/* ───────── Estado activo compartido ───────── */
function syncActive(){
 const id=currentView(),parent=ROUTES[id]?.parent;
 for(const el of doc.querySelectorAll('[data-on-route]')){
  const r=el.dataset.onRoute,on=r===id||(!el.classList.contains('on-child')&&!el.classList.contains('on-tile')&&r===parent);
  el.classList.toggle('active',on);if(r===id)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');
 }
 for(const box of doc.querySelectorAll('.on-children'))box.hidden=!(box.dataset.onParent===id||box.dataset.onParent===parent);
}

/* ───────── Renderizador único ───────── */
function render(){
 const id=currentView(),ctx=contextOf(id);
 doc.body.classList.add('on-nav-ready');doc.body.dataset.onContext=ctx;doc.body.classList.toggle('chora-group',ctx==='group');doc.body.classList.add('eb8-studio');
 buildTopbar();renderSidebar(ctx);syncTopbar(id);syncActive();
}
renderNav=function(){render()};
/* Insignia de alertas: se oculta cuando no hay alertas (texto «0»). */
function markAlerts(){const c=document.getElementById('eb6-alert-count');if(c)c.toggleAttribute('data-zero',c.textContent.trim()==='0');}
if(typeof eb6UpdateTop==='function'){const baseTop=eb6UpdateTop;eb6UpdateTop=function(){const r=baseTop.apply(this,arguments);markAlerts();return r};}


/* Inventario único: «Existencias» (stock, Kardex) y «Productos» (maestro del catálogo) son dos pestañas de la misma sección. */
const INV_TABS=[['inventario','Existencias'],['catalogo','Productos']];
function invTabs(id){
 const root=doc.getElementById('view-'+id);if(!root)return;
 root.querySelector(':scope>.on-invtabs')?.remove();
 const bar=doc.createElement('div');bar.className='on-invtabs';bar.setAttribute('role','tablist');bar.setAttribute('aria-label','Inventario');
 bar.innerHTML=INV_TABS.map(([k,l])=>`<button type="button" role="tab" class="on-invtab${k===id?' active':''}" aria-selected="${k===id}" data-view="${k}">${l}</button>`).join('');
 root.prepend(bar);
}
for(const [k] of INV_TABS){const fn='render'+(k==='inventario'?'Inventario':'Catalogo');if(typeof window[fn]==='function'){const base=window[fn];window[fn]=function(){const r=base.apply(this,arguments);try{invTabs(k)}catch(_){}return r};}}

/* Navegación: cualquier destino cierra los menús abiertos. */
const baseGo=go;
let fromHistory=false,historyReady=false,userNavigated=false;
go=function(id){
 closeMenus();
 if(!fromHistory)userNavigated=true;
 const prev=currentView();
 const r=baseGo.apply(this,arguments);
 try{render();syncCommands()}catch(err){console.warn('Öken nav:',err)}
 /* Öken 22.2 · experiencia: la vista nueva empieza arriba al instante (sin animar desde el final de la anterior). */
 const now=currentView();
 if(now!==prev){
  try{window.scrollTo({top:0,behavior:'instant'})}catch(_){window.scrollTo(0,0)}
  announce(now);
  /* Historial del navegador: «Atrás»/«Adelante» recorren las vistas y la URL enlaza a la vista actual. */
  if(historyReady&&!fromHistory&&ROUTES[now]){try{history.pushState({okenView:now},'',hashUrl(now))}catch(_){}}
 }
 return r;
};

/* ───────── Öken 22.2 · experiencia de navegación (sin cambios de diseño) ───────── */
const hashUrl=id=>location.pathname+location.search+'#/'+id;
const hashRoute=()=>{const m=/^#\/([a-z-]+)$/.exec(location.hash||'');if(!m)return null;const id=m[1];return ['mercado','experiencia','validacion'].includes(id)?'arquitectura':ROUTES[id]?id:null;};
/* Lectores de pantalla: anuncia la página al cambiar de vista. */
let liveEl=null;
function announce(id){
 const r=ROUTES[id];if(!r)return;
 if(!liveEl){liveEl=doc.createElement('div');liveEl.className='sr-only';liveEl.setAttribute('aria-live','polite');liveEl.setAttribute('aria-atomic','true');liveEl.id='on-route-live';doc.body.append(liveEl);}
 liveEl.textContent='';setTimeout(()=>{if(liveEl)liveEl.textContent='Página: '+r.title;},60);
}
addEventListener('popstate',e=>{
 const id=e.state?.okenView||hashRoute();
 if(!id||id===currentView())return;
 fromHistory=true;try{go(id)}finally{fromHistory=false}
});
/* Al cargar: abre la vista enlazada en la URL (o la recarga deja al usuario donde estaba).
   No se aplica si el arranque ya trae una ruta propia (cambio de empresa) ni si el usuario navegó antes. */
(function restoreFromUrl(){
 const target=hashRoute();
 let sessionRoute=false;try{sessionRoute=choraInitialRoute!=='chora'}catch(_){}
 historyReady=true;
 if(!target||sessionRoute||target===currentView()){try{history.replaceState({okenView:currentView()},'',hashUrl(currentView()))}catch(_){}return}
 /* Cualquier interacción previa cancela la restauración: nunca se cambia la vista bajo el usuario. */
 const cancel=()=>{userNavigated=true};doc.addEventListener('pointerdown',cancel,{once:true,capture:true});doc.addEventListener('keydown',cancel,{once:true,capture:true});
 let tries=0;
 const ready=()=>{try{return !!state&&!!doc.querySelector('.section.active')}catch(_){return false}};
 const tick=()=>{
  if(userNavigated)return;
  if(!ready()&&tries++<300){setTimeout(tick,20);return}
  if(target!==currentView()){fromHistory=true;try{go(target)}finally{fromHistory=false}}
  try{history.replaceState({okenView:currentView()},'',hashUrl(currentView()))}catch(_){}
 };
 tick();
})();

/* Tablas: los encabezados de columnas numéricas se alinean con sus cifras (a la derecha). */
const NUM_RE=/^[−\-–+]?\s*(?:RD\$|US\$|\$|€)?\s*[−\-]?[\d.,]+\s*(?:%|k|K|M|uds?\.?)?$/;
function alignNumericHeaders(scope){
 for(const t of (scope||doc).querySelectorAll('.section.active table')){
  const head=t.tHead?.rows[0];if(!head||!t.tBodies[0])continue;
  const rows=[...t.tBodies[0].rows].slice(0,25);if(!rows.length)continue;
  [...head.cells].forEach((th,i)=>{
   if(th.dataset.onAlign)return;
   const cells=rows.map(r=>r.cells[i]).filter(Boolean);
   const vals=cells.map(c=>c.textContent.trim()).filter(v=>v&&v!=='—');
   const right=el=>el.style.setProperty('text-align','right','important');
   if(vals.length&&vals.filter(v=>NUM_RE.test(v)).length/vals.length>=.6){
    right(th);th.dataset.onAlign='num';
    for(const r of t.tBodies[0].rows){const c=r.cells[i];if(c&&getComputedStyle(c).textAlign!=='right')right(c);}
   }else if(cells.length&&cells.every(c=>{const b=[...c.querySelectorAll('button,a')].pop();if(!b||c.textContent.trim().length>24)return false;return c.getBoundingClientRect().right-b.getBoundingClientRect().right<28;})){right(th);th.dataset.onAlign='act';}
  });
 }
}
let alignTimer=0;
new MutationObserver(()=>{clearTimeout(alignTimer);alignTimer=setTimeout(()=>alignNumericHeaders(),120);}).observe(doc.querySelector('.workspace')||doc.body,{childList:true,subtree:true});
/* Texto recortado con «…»: al pasar el cursor se ve completo. */
doc.addEventListener('pointerover',e=>{
 const el=e.target;if(!(el instanceof HTMLElement)||el.title||el.closest('[data-q-tip]')||el.children.length>2)return;
 if(el.scrollWidth>el.clientWidth+1&&getComputedStyle(el).textOverflow==='ellipsis')el.title=el.textContent.trim();
});

/* ───────── Paleta de comandos alimentada por la misma configuración ───────── */
function syncCommands(){
 if(typeof commands==='undefined')return;
 const keep=commands.filter(x=>!x.route||!ROUTES[x.route]).filter(x=>!x.ent);
 const ctx=contextOf(currentView()),co=activeCompany();
 const routes=Object.entries(ROUTES).filter(([id])=>can(id)).map(([id,r])=>{const c=id==='inteligencia'?ctx:GROUP_ROUTES.has(id)?'group':'company';return{label:r.title,desc:c==='group'?'Grupo · '+sectionOf(id):co.name+' · '+(r.parent?ROUTES[r.parent].label:sectionOf(id)),route:id,icon:'◇',keys:r.keys||'',ent:true,rank:c===ctx?0:1}}).sort((a,b)=>a.rank-b.rank);
 const firms=companies().filter(c=>c.id!==co.id).map(c=>({label:c.name,desc:'Abrir empresa',icon:'◇',keys:'empresa abrir cambiar',ent:true,run:()=>clickProxy({chora:'company-open',id:c.id,route:'dashboard'})}));
 const extra=[
  {label:'Registrar venta',desc:co.name+' · Ventas',icon:'◇',keys:'nueva venta factura',ent:true,run:()=>window.OkenEnterprise?.openSaleForm()},
  {label:'Datos y seguridad',desc:'Ajustes',icon:'◇',ent:true,run:()=>clickProxy({eb9Config:'datos'})},
  {label:'Cambiar tema: claro, oscuro o negro',desc:'Apariencia',icon:'◇',ent:true,run:()=>setTheme({light:'dark',dark:'black',black:'light',system:'light'}[theme])},
  {label:isDemo()?'Volver a mis datos reales':'Ver datos de demostración (8 empresas ficticias)',desc:'Demostración',icon:'◇',ent:true,run:()=>{location.href=demoHref()}}
 ];
 commands.length=0;commands.push(...routes,...firms,...extra,...keep);
}
function clickProxy(data){const b=doc.createElement('button');b.type='button';b.hidden=true;Object.assign(b.dataset,data);doc.body.append(b);b.click();b.remove();}
if(typeof execCommand==='function'){const baseExec=execCommand;execCommand=function(i){const x=commandResults[i];if(x&&x.run){closeCommand();x.run();return}return baseExec.apply(this,arguments)};}
syncCommands();

/* ───────── Interacción ───────── */
function closeMenus(except){
 for(const btn of doc.querySelectorAll('[data-on="workspace"][aria-expanded="true"],[data-on="appearance"][aria-expanded="true"]')){
  const pop=doc.getElementById(btn.getAttribute('aria-controls'));if(pop===except)continue;btn.setAttribute('aria-expanded','false');if(pop)pop.hidden=true;
 }
}
/* Los menús del carril se abren a su derecha (posición fija: el carril puede desplazarse). */
function placePop(btn,pop){
 const r=btn.getBoundingClientRect();pop.classList.add('q-floating');
 pop.style.left=Math.round(r.right+12)+'px';
 const h=pop.offsetHeight,top=Math.min(r.top,innerHeight-h-12);pop.style.top=Math.max(12,Math.round(top))+'px';
}
function togglePop(btn){
 const pop=doc.getElementById(btn.getAttribute('aria-controls'));if(!pop)return;
 const open=pop.hidden;closeMenus(pop);pop.hidden=!open;btn.setAttribute('aria-expanded',String(open));
 if(open&&btn.closest('#sidebar'))placePop(btn,pop);hideTip();
 if(open)(pop.querySelector('[aria-checked="true"],button,select')||pop).focus({preventScroll:true});
}
doc.addEventListener('click',e=>{
 const t=e.target.closest('[data-on],[data-on-accent],[data-on-theme]');
 if(!t){if(!e.target.closest('.on-menu,.on-pop'))closeMenus();return}
 if(t.dataset.onAccent){setAccent(t.dataset.onAccent);return}
 const a=t.dataset.on;
 if(a==='workspace'||a==='appearance'){e.stopPropagation();togglePop(t);return}
 if(a==='search'){if(typeof openCommand==='function')openCommand();return}
},true);
doc.addEventListener('change',e=>{if(e.target.matches('.oken-appearance select'))setTheme(e.target.value)});
doc.addEventListener('keydown',e=>{
 const typing=/^(input|textarea|select)$/i.test(e.target.tagName||'')||e.target.isContentEditable;
 if(e.key==='Escape'){const open=doc.querySelector('[data-on="workspace"][aria-expanded="true"],[data-on="appearance"][aria-expanded="true"]');if(open){closeMenus();open.focus();return}}
 /* Flechas dentro de menús */
 if((e.key==='ArrowDown'||e.key==='ArrowUp')&&e.target.closest('.on-menu')){e.preventDefault();const items=[...e.target.closest('.on-menu').querySelectorAll('button')];const i=items.indexOf(doc.activeElement);items[(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus();}
});

/* Öken 22 · tooltips discretos para el carril de iconos y las acciones de la cabecera. */
let tipEl=null,tipFor=null;
function hideTip(){if(tipEl){tipEl.hidden=true;tipFor=null;}}
function showTip(el){
 const text=el.dataset.qTip;if(!text)return;
 if(el.getAttribute('aria-expanded')==='true')return;
 if(!tipEl){tipEl=doc.createElement('div');tipEl.className='q-tip';tipEl.setAttribute('role','tooltip');tipEl.id='q-tip';tipEl.hidden=true;doc.body.append(tipEl);}
 tipEl.textContent=text;tipEl.hidden=false;tipFor=el;
 const r=el.getBoundingClientRect(),side=!!el.closest('#sidebar');
 tipEl.dataset.side=side?'right':'bottom';
 if(side){tipEl.style.left=Math.round(r.right+12)+'px';tipEl.style.top=Math.round(r.top+r.height/2-tipEl.offsetHeight/2)+'px';}
 else{const w=tipEl.offsetWidth;tipEl.style.left=Math.round(Math.min(innerWidth-w-8,Math.max(8,r.left+r.width/2-w/2)))+'px';tipEl.style.top=Math.round(r.bottom+10)+'px';}
}
doc.addEventListener('pointerover',e=>{const t=e.target.closest?.('[data-q-tip]');if(t&&t!==tipFor)showTip(t);else if(!t&&tipFor)hideTip();});
doc.addEventListener('focusin',e=>{const t=e.target.closest?.('[data-q-tip]');if(t&&t.matches(':focus-visible'))showTip(t);else hideTip();});
doc.addEventListener('focusout',hideTip);
doc.addEventListener('scroll',e=>{hideTip();if(!e.target.closest?.('.on-menu,.on-pop'))closeMenus();},true);
addEventListener('resize',()=>{hideTip();closeMenus();});
doc.addEventListener('click',hideTip);

/* Öken 21 · escritorio únicamente: sin barra inferior ni hojas móviles. */

window.OkenNav=Object.freeze({version:NAV_VERSION,routes:ROUTES,contexts:CONTEXTS,contextOf,render,setTheme,setAccent,icon:svg});
render();
/* La base local puede abrir antes de que todos los módulos terminen de cargar; esa primera pintura usa renderizadores
   provisionales (p. ej. el Resumen de empresa aún vacío). Una única repintada con los definitivos lo evita. */
try{const app=globalThis.render;if(typeof app==='function'&&typeof state!=='undefined'&&state)app()}catch(e){console.error(e)}
})();
