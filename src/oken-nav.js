/* Öken 22 · Navegación de escritorio: cabecera en cápsula y barra lateral de iconos (antes Öken 16).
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
 arquitectura:{label:'Arquitectura empresarial',short:'Arquitectura',title:'Arquitectura empresarial',icon:'layers',keys:'estructura organigrama organización relaciones'},
 mercado:{label:'Mercado',title:'Mercado',icon:'target',keys:'mercado mercados segmentos estrategia'},
 macronicho:{label:'Macronicho',title:'Macronicho',icon:'grid',keys:'macronichos',parent:'mercado'},
 nicho:{label:'Nicho',title:'Nicho',icon:'compass',keys:'nichos especialización',parent:'mercado'},
 producto:{label:'Producto',title:'Producto',icon:'box',keys:'productos portafolio',parent:'mercado'},
 experiencia:{label:'Experiencia',title:'Experiencia',icon:'heart',keys:'recorrido del cliente propuesta de valor emoción'},
 validacion:{label:'Validación',title:'Validación',icon:'check',keys:'evidencias resultados aprendizajes'},
 inteligencia:{label:'Analítica avanzada',short:'Analítica',title:'Analítica avanzada',icon:'trend',keys:'analítica avanzada informes inteligencia financiera comercial comparar explorar reportes'},
 dashboard:{label:'Resumen',title:'Resumen',icon:'building',keys:'empresa resumen'},
 ventas:{label:'Ventas y cobros',title:'Ventas y cobros',icon:'receipt',keys:'ventas facturas cobros cartera por cobrar'},
 finanzas:{label:'Finanzas',title:'Gastos y finanzas',icon:'wallet',keys:'gastos egresos contabilidad'},
 bancos:{label:'Bancos',title:'Bancos',icon:'cash',keys:'bancos cuentas tarjetas préstamos certificados fondo'},
 inventario:{label:'Inventario',title:'Inventario y Kardex',icon:'box',keys:'stock kardex existencias catálogo catalogo productos'},
 catalogo:{label:'Productos',title:'Productos',icon:'tag',keys:'catálogo catalogo productos precios sku',parent:'inventario'},
 compras:{label:'Compras',title:'Compras y recepción',icon:'truck',keys:'recepción pedidos'},
 proveedores:{label:'Proveedores',title:'Proveedores',icon:'factory',keys:'suplidores'},
 crm:{label:'Clientes',title:'Clientes',icon:'users',keys:'crm cliente contactos'},
 agenda:{label:'Agenda',title:'Agenda y logística',icon:'calendar',keys:'entregas citas logística'},
 campanas:{label:'Marketing',title:'Marketing y ROI',icon:'megaphone',keys:'campañas roi'},
 analitica:{label:'Análisis detallado',title:'Análisis detallado',icon:'chart',keys:'perspectivas explorador',parent:'inteligencia'},
 intelligence:{label:'Öken Intelligence',short:'Intelligence',title:'Öken Intelligence',icon:'spark',keys:'ia alertas hallazgos',parent:'inteligencia'},
 estratega:{label:'Öken Estratega',short:'Estratega',title:'Öken Estratega',icon:'compass',keys:'estrategia plan',parent:'inteligencia'},
 configuracion:{label:'Ajustes',title:'Datos y configuración',icon:'settings',keys:'configuración datos empresa ajustes'},
 integridad:{label:'Integridad y respaldos',short:'Integridad',title:'Integridad y respaldos',icon:'shield',keys:'respaldo backup auditoría',parent:'configuracion'}
};
/* Öken 22 · Arquitectura macro → micro en módulos («hubs»). La barra lateral muestra los módulos como
   iconos en tres cápsulas (Grupo, Empresa activa, Ajustes); la cápsula central de la cabecera muestra
   las páginas del módulo activo. Cada ruta pertenece a un solo módulo: no hay accesos duplicados. */
const HUBS={
 group:[
  {id:'g-vision',label:'Visión global y empresas',icon:'grid',items:['chora','empresas']},
  {id:'g-estrategia',label:'Estrategia',icon:'layers',items:['arquitectura','mercado','experiencia','validacion']},
  {id:'g-analitica',label:'Analítica del grupo',icon:'trend',items:['inteligencia'],scope:'group'}
 ],
 company:[
  {id:'c-resumen',label:'Resumen de la empresa',icon:'home',items:['dashboard']},
  {id:'c-operacion',label:'Operación',icon:'receipt',items:['ventas','inventario','compras','proveedores']},
  {id:'c-finanzas',label:'Finanzas y bancos',icon:'wallet',items:['finanzas','bancos']},
  {id:'c-clientes',label:'Clientes y marketing',icon:'users',items:['crm','agenda','campanas']},
  {id:'c-analisis',label:'Análisis de la empresa',icon:'chart',items:['inteligencia','intelligence','estratega'],scope:'company'}
 ],
 settings:[{id:'s-ajustes',label:'Ajustes',icon:'settings',items:['configuracion','integridad']}]
};
const CONTEXTS={
 group:{name:'Grupo',home:'chora',sections:HUBS.group.map(h=>({id:h.id,label:h.label,items:h.items})),children:{mercado:['macronicho','nicho','producto']}},
 company:{name:'Empresa',home:'dashboard',sections:HUBS.company.map(h=>({id:h.id,label:h.label,items:h.items})),children:{inventario:['catalogo']}}
};
const GROUP_ROUTES=new Set(['chora','empresas','arquitectura','mercado','macronicho','nicho','producto','experiencia','validacion']);
/* Vistas que usan el filtro de período global */
const PERIOD_VIEWS=new Set(['chora','empresas','validacion','dashboard','ventas','finanzas','campanas','analitica','intelligence']);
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
 return `<button type="button" class="${cls}" data-view="${id}" data-on-route="${id}" title="${esc(r.title)}"><span class="on-item-ico">${svg(r.icon,18)}</span><span class="on-item-label">${esc(label)}</span></button>`;};
const companyList=()=>{const active=activeCompany(),list=companies();
 return `${list.map(c=>`<button type="button" class="on-menu-row" role="menuitemradio" aria-checked="${c.id===active.id}" ${c.id===active.id?`data-view="${CONTEXTS.company.home}"`:`data-chora="company-open" data-id="${esc(c.id)}"`}><span class="on-avatar">${esc((c.name||'?').slice(0,1).toUpperCase())}</span><span class="on-menu-text">${esc(c.name)}</span>${c.id===active.id?svg('tick',16):''}</button>`).join('')}
 <div class="on-menu-sep" role="separator"></div>
 <button type="button" class="on-menu-row" role="menuitem" data-view="chora"><span class="on-avatar on-avatar-ghost">${svg('grid',14)}</span><span class="on-menu-text">Visión del grupo</span></button>
 <button type="button" class="on-menu-row" role="menuitem" data-view="empresas"><span class="on-avatar on-avatar-ghost">${svg('settings',14)}</span><span class="on-menu-text">Gestionar empresas</span></button>`;};

/* ───────── Módulo (hub) de cada ruta ───────── */
const PARENT_OF={macronicho:'mercado',nicho:'mercado',producto:'mercado',catalogo:'inventario',analitica:'inteligencia'};
function hubOf(id,ctx){
 const key=PARENT_OF[id]||id;
 if(key==='configuracion'||key==='integridad')return HUBS.settings[0];
 if(key==='inteligencia')return (ctx||contextOf(id))==='company'?HUBS.company[4]:HUBS.group[2];
 return [...HUBS.group,...HUBS.company].find(h=>h.items.includes(key))||null;
}
const lastInHub={};
const hubBtn=h=>`<button type="button" class="q-hub" data-on-hub="${h.id}" aria-label="${esc(h.label)}" data-tip="${esc(h.label)}">${svg(h.icon,21)}</button>`;

/* ───────── Barra lateral: iconos en cápsulas ───────── */
let builtSig='';
function sidebarMarkup(){
 const active=activeCompany();
 const hubs=list=>list.filter(h=>h.items.some(can));
 return `<nav class="q-cap" aria-label="Grupo">${hubs(HUBS.group).map(hubBtn).join('')}</nav>
 <nav class="q-cap" aria-label="Empresa activa: ${esc(active.name)}">${hubs(HUBS.company).map(hubBtn).join('')}</nav>
 <div class="q-cap q-foot" role="group" aria-label="Configuración">
  ${hubs(HUBS.settings).map(hubBtn).join('')}
  <div class="on-pop-wrap">
   <button type="button" class="q-hub" data-on="appearance" aria-haspopup="dialog" aria-expanded="false" aria-controls="on-appearance-pop" aria-label="Apariencia" data-tip="Apariencia">${svg('contrast',21)}</button>
   <div class="on-pop" id="on-appearance-pop" role="dialog" aria-label="Apariencia" hidden>${appearanceMarkup('side')}</div>
  </div>
  <a class="q-hub" href="${demoHref()}" data-on-demo aria-label="${demoLabel()}" data-tip="${demoLabel()}">${svg('swap',21)}</a>
  <span class="sr-only" id="local-status">Guardado local</span>
 </div>`;
}
/* Acceso permanente a la demostración (8 empresas ficticias) o de vuelta a los datos reales. */
const isDemo=()=>{try{return !!CHORA_DEMO}catch(_){return /[?&]edicion=demo\b/.test(location.search)}};
const demoHref=()=>isDemo()?location.pathname:location.pathname+'?edicion=demo';
const demoLabel=()=>isDemo()?'Volver a mis datos reales':'Ver datos de demostración';
function renderSidebar(){
 const host=doc.getElementById('sidebar');if(!host)return;
 const sig=[activeCompany().id,activeCompany().name,[...Object.keys(ROUTES)].filter(can).length].join('|');
 if(sig!==builtSig||!host.querySelector('.q-cap')){
  const status=doc.getElementById('local-status')?.textContent;
  host.className='on-side q-side';host.removeAttribute('data-eb7-build');
  host.setAttribute('aria-label','Menú principal');
  host.innerHTML=sidebarMarkup();builtSig=sig;
  if(status)doc.getElementById('local-status').textContent=status;
  applyAppearance();
 }
}

/* ───────── Cabecera cápsula ───────── */
function profileMarkup(){
 const a=activeCompany(),n=companies().length;
 return `<button type="button" data-on="workspace" aria-haspopup="menu" aria-expanded="false" aria-controls="on-ws-menu" title="Cambiar de empresa o ir al grupo">
  <span class="q-ava" aria-hidden="true">${esc((a.name||'Ö').slice(0,1).toUpperCase())}</span>
  <span class="q-who"><strong>${esc(a.name)}</strong><small>Grupo · ${esc(n+' empresas')}</small></span>${svg('down',16)}</button>
  <div class="on-menu" id="on-ws-menu" role="menu" aria-label="Cambiar contexto" hidden>${companyList()}</div>`;
}
function buildTopbar(){
 const top=doc.querySelector('.topbar');if(!top)return;
 if(!top.dataset.onBuilt){
  top.dataset.onBuilt='1';top.classList.add('on-top');
  const title=doc.getElementById('top-title'),actions=top.querySelector('.topactions');
  const head=doc.createElement('div');head.className='on-top-title';if(title)head.append(title);
  const brand=doc.createElement('div');brand.className='q-brand';
  brand.innerHTML=`<span class="q-mark" aria-hidden="true">Ö</span><span>Öken</span>${isDemo()?'<span class="q-demo">DEMO</span>':''}`;
  const nav=doc.createElement('nav');nav.className='q-nav';nav.id='on-capsule';nav.setAttribute('aria-label','Páginas del módulo');
  top.prepend(brand,nav,head);
  /* Nodos heredados que otros módulos aún consultan (#menu-open, #today-pill): se conservan ocultos. */
  top.querySelectorAll('.topbrand,#menu-open,.date-pill,.eb6-profile').forEach(el=>{el.hidden=true;el.setAttribute('aria-hidden','true');});
  const trigger=doc.getElementById('command-trigger');
  if(trigger){trigger.innerHTML=`${svg('search',20)}<span class="on-search-label sr-only">Buscar en Öken</span>`;trigger.setAttribute('aria-label','Buscar en Öken ('+mod+')');trigger.dataset.tip='';trigger.title='Buscar ('+mod+')';}
  const bell=doc.getElementById('eb6-notify');if(bell){const count=bell.querySelector('#eb6-alert-count');bell.innerHTML=svg('bell',20);if(count)bell.append(count);}
  const reg=doc.getElementById('quick-register');if(reg){reg.innerHTML=`${svg('plus',18)}<span class="oken-register-label">Registrar</span>`;reg.setAttribute('aria-label','Registrar operación');}
  if(actions&&trigger)actions.prepend(trigger);
  const prof=doc.createElement('div');prof.className='q-profile';prof.id='q-profile';if(actions)actions.append(prof);
 }
 const prof=doc.getElementById('q-profile'),sig=activeCompany().id+'|'+activeCompany().name+'|'+companies().length;
 if(prof&&prof.dataset.sig!==sig){prof.innerHTML=profileMarkup();prof.dataset.sig=sig;}
}
function syncTopbar(id){
 if(typeof markAlerts==='function')markAlerts();
 const r=ROUTES[id],title=doc.getElementById('top-title');
 if(r&&title&&title.textContent!==r.title)title.textContent=r.title;
 const nav=doc.getElementById('on-capsule'),hub=hubOf(id);
 if(nav&&hub){
  const sig=hub.id+'|'+hub.items.filter(can).join(',');
  if(nav.dataset.sig!==sig){nav.innerHTML=hub.items.filter(can).map(k=>`<button type="button" data-view="${k}" data-on-route="${k}">${esc(ROUTES[k].short||ROUTES[k].label)}</button>`).join('');nav.dataset.sig=sig;nav.setAttribute('aria-label',hub.label);}
 }
 doc.querySelector('.topbar .period-picker')?.toggleAttribute('hidden',!PERIOD_VIEWS.has(id));
 if(r)doc.title=(id===CONTEXTS.group.home?'':r.title+' · ')+(doc.title.includes('Demostración')?'Öken · Demostración':'Öken');
}

/* ───────── Estado activo compartido ───────── */
function syncActive(){
 const id=currentView(),key=PARENT_OF[id]||id,hub=hubOf(id);
 if(hub)lastInHub[hub.id]=id;
 for(const el of doc.querySelectorAll('[data-on-route]')){
  const r=el.dataset.onRoute,on=r===key;
  el.classList.toggle('active',on);if(on)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');
 }
 for(const el of doc.querySelectorAll('[data-on-hub]')){
  const on=!!hub&&el.dataset.onHub===hub.id;el.classList.toggle('active',on);
  if(on)el.setAttribute('aria-current','true');else el.removeAttribute('aria-current');
 }
}
function goHub(id){
 const h=[...HUBS.group,...HUBS.company,...HUBS.settings].find(x=>x.id===id);if(!h)return;
 const target=(lastInHub[h.id]&&can(lastInHub[h.id]))?lastInHub[h.id]:h.items.find(can);if(!target)return;
 if(target==='inteligencia'||PARENT_OF[target]==='inteligencia'){
  go(target);
  if(h.scope&&window.OkenEnterprise&&OkenEnterprise.scope()!==h.scope){OkenEnterprise.setScope(h.scope);try{window.render()}catch(_){}}
  render();return;
 }
 go(target);
}

/* ───────── Renderizador único ───────── */
function render(){
 const id=currentView(),ctx=contextOf(id);
 doc.body.classList.add('on-nav-ready');doc.body.dataset.onContext=ctx;doc.body.classList.toggle('chora-group',ctx==='group');doc.body.classList.add('eb8-studio');
 buildTopbar();renderSidebar();syncTopbar(id);syncActive();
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
go=function(id){
 closeMenus();
 const r=baseGo.apply(this,arguments);
 try{render();syncCommands()}catch(err){console.warn('Öken nav:',err)}
 return r;
};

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
function togglePop(btn){
 const pop=doc.getElementById(btn.getAttribute('aria-controls'));if(!pop)return;
 const open=pop.hidden;closeMenus(pop);pop.hidden=!open;btn.setAttribute('aria-expanded',String(open));
 if(open)(pop.querySelector('[aria-checked="true"],button,select')||pop).focus({preventScroll:true});
}
doc.addEventListener('click',e=>{
 const hb=e.target.closest('[data-on-hub]');if(hb){e.preventDefault();e.stopImmediatePropagation();closeMenus();goHub(hb.dataset.onHub);return}
 const t=e.target.closest('[data-on],[data-on-accent],[data-on-theme]');
 if(!t){if(!e.target.closest('.on-menu,.on-pop'))closeMenus();return}
 if(t.dataset.onAccent){setAccent(t.dataset.onAccent);return}
 const a=t.dataset.on;
 if(a==='workspace'||a==='appearance'){e.stopPropagation();togglePop(t);return}
 if(a==='search'){if(typeof openCommand==='function')openCommand();return}
},true);
/* El selector de compatibilidad de Ajustes (densidad de menú) pulsa este control. */
doc.addEventListener('change',e=>{if(e.target.matches('.oken-appearance select'))setTheme(e.target.value)});
doc.addEventListener('keydown',e=>{
 const typing=/^(input|textarea|select)$/i.test(e.target.tagName||'')||e.target.isContentEditable;
 if(e.key==='Escape'){const open=doc.querySelector('[data-on="workspace"][aria-expanded="true"],[data-on="appearance"][aria-expanded="true"]');if(open){closeMenus();open.focus();return}}
 /* Flechas dentro de menús */
 if((e.key==='ArrowDown'||e.key==='ArrowUp')&&e.target.closest('.on-menu')){e.preventDefault();const items=[...e.target.closest('.on-menu').querySelectorAll('button')];const i=items.indexOf(doc.activeElement);items[(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus();}
});

/* Öken 21 · escritorio únicamente: sin barra inferior ni hojas móviles. */

window.OkenNav=Object.freeze({version:NAV_VERSION,routes:ROUTES,contexts:CONTEXTS,hubs:HUBS,hubOf,goHub,contextOf,render,setTheme,setAccent,icon:svg});
render();
})();
