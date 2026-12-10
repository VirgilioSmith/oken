/* Öken 15 · Navegación unificada.
   Una sola configuración (rutas, nombres, iconos, jerarquía, contexto y acciones) y un solo
   renderizador que presenta tres vistas de la misma arquitectura:
     · Escritorio (≥1021 px): barra lateral compacta y colapsable + cabecera con búsqueda ⌘/Ctrl K.
     · Móvil y tableta: barra inferior de 5 accesos + hoja «Más» organizada por categorías.
     · Paleta de comandos: se alimenta de la misma configuración.
   Sustituye a las capas históricas de renderNav (eb6, eb7, eb9, eb10, chora, móvil 11.1, Öken 12).
   No toca lógica de negocio: solo llama a go(), a los delegados existentes y a los datos ya expuestos. */
(function(){
'use strict';
const NAV_VERSION='15.0.0';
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
 bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
 dot:'<circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none"/>'
};
const svg=(k,size=20)=>`<svg class="on-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON[k]||ICON.dot}</svg>`;

/* ───────── Configuración única de rutas ─────────
   label: nombre corto (menús) · title: título de página · icon · keys: sinónimos de búsqueda */
const ROUTES={
 dashboard:{label:'Inicio',title:'Visión global',icon:'home',keys:'resumen panel tablero'},
 ventas:{label:'Punto de venta',short:'Vender',title:'Punto de venta',icon:'pos',keys:'pos ticket cobrar venta'},
 caja:{label:'Caja',title:'Caja y cobros',icon:'cash',keys:'arqueo cobros efectivo cierre'},
 agenda:{label:'Agenda',title:'Agenda y logística',icon:'calendar',keys:'entregas citas logística'},
 crm:{label:'Clientes',title:'Clientes y CRM',icon:'users',keys:'crm cliente contactos'},
 catalogo:{label:'Catálogo',title:'Productos y catálogo',icon:'tag',keys:'productos precios sku'},
 inventario:{label:'Inventario',short:'Stock',title:'Inventario y Kardex',icon:'box',keys:'stock kardex existencias'},
 compras:{label:'Compras',title:'Compras y recepción',icon:'truck',keys:'recepción pedidos'},
 proveedores:{label:'Proveedores',title:'Proveedores',icon:'factory',keys:'suplidores'},
 analitica:{label:'Analítica',title:'Analítica avanzada',icon:'chart',keys:'reportes métricas'},
 finanzas:{label:'Finanzas',title:'Gastos y finanzas',icon:'wallet',keys:'gastos contabilidad'},
 campanas:{label:'Marketing',title:'Marketing y ROI',icon:'megaphone',keys:'campañas roi'},
 intelligence:{label:'Intelligence',title:'Öken Intelligence',icon:'spark',keys:'ia inteligencia alertas'},
 estratega:{label:'Estratega',title:'Öken Estratega',icon:'compass',keys:'estrategia plan'},
 integridad:{label:'Integridad',title:'Integridad y respaldos',icon:'shield',keys:'respaldo backup auditoría'},
 configuracion:{label:'Ajustes',title:'Datos y configuración',icon:'settings',keys:'configuración datos empresa'},
 chora:{label:'Visión global',short:'Grupo',title:'Visión global',icon:'grid',keys:'grupo ecosistema'},
 empresas:{label:'Empresas',title:'Empresas',icon:'building',keys:'portafolio compañías'},
 'analitica-grupo':{label:'Analítica',title:'Analítica avanzada del grupo',icon:'trend',keys:'consolidado'},
 arquitectura:{label:'Arquitectura',title:'Arquitectura empresarial',icon:'layers',keys:'estructura'},
 mercado:{label:'Mercado',title:'Mercado',icon:'target',keys:'nichos segmentos'},
 macronicho:{label:'Macronichos',title:'Macronicho',icon:'dot',parent:'mercado'},
 nicho:{label:'Nichos',title:'Nicho',icon:'dot',parent:'mercado'},
 producto:{label:'Productos',title:'Producto',icon:'dot',parent:'mercado'},
 experiencia:{label:'Experiencia',title:'Experiencia',icon:'heart',keys:'propuesta de valor cliente'},
 validacion:{label:'Validación',title:'Validación',icon:'check',keys:'hipótesis evidencia'}
};
/* Jerarquía por contexto. «primary» = acceso directo (barra inferior y primer bloque lateral). */
const CONTEXTS={
 company:{name:'Empresa',home:'dashboard',primary:['dashboard','ventas','caja','inventario'],
  sections:[
   {id:'inicio',label:null,items:['dashboard','ventas','caja']},
   {id:'clientes',label:'Ventas',items:['agenda','crm']},
   {id:'productos',label:'Productos',items:['catalogo','inventario','compras','proveedores']},
   {id:'negocio',label:'Negocio',items:['analitica','finanzas','campanas']},
   {id:'control',label:'Inteligencia',items:['intelligence','estratega','integridad']}
  ]},
 group:{name:'Grupo',home:'chora',primary:['chora','empresas','mercado','analitica-grupo'],
  sections:[
   {id:'inicio',label:null,items:['chora','empresas']},
   {id:'estrategia',label:'Estrategia',items:['arquitectura','mercado','experiencia','validacion']},
   {id:'analisis',label:'Análisis',items:['analitica-grupo']}
  ],
  children:{mercado:['macronicho','nicho','producto']}}
};
const GROUP_ROUTES=new Set(['chora','empresas','analitica-grupo','arquitectura','mercado','macronicho','nicho','producto','experiencia','validacion']);
/* Vistas que usan el filtro de período global */
const PERIOD_VIEWS=new Set(['dashboard','analitica','finanzas','campanas','caja','intelligence','chora','analitica-grupo']);
/* Permisos: una ruta solo se ofrece si el motor la conoce y su vista existe. */
const can=id=>!!ROUTES[id]&&!!doc.getElementById('view-'+id);

const currentView=()=>{try{return view}catch(_){return 'dashboard'}};
const contextOf=id=>GROUP_ROUTES.has(id)?'group':'company';
const sectionOf=id=>{const r=ROUTES[id];const key=r?.parent||id;const ctx=CONTEXTS[contextOf(id)];const s=ctx.sections.find(x=>x.items.includes(key));return s&&s.label?s.label:ctx.name;};
const companies=()=>{try{return choraRead().companies||[]}catch(_){return []}};
const activeCompany=()=>{try{return choraActive||companies()[0]||{name:'Öken',id:'base'}}catch(_){return {name:'Öken',id:'base'}}};
const isDesktop=()=>matchMedia('(min-width:1021px)').matches;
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
const contextSwitch=(ctx)=>`<div class="on-segment" role="group" aria-label="Contexto de trabajo"><button type="button" data-view="${CONTEXTS.company.home}" aria-pressed="${ctx==='company'}">${svg('building',16)}<span>Empresa</span></button><button type="button" data-view="${CONTEXTS.group.home}" aria-pressed="${ctx==='group'}">${svg('grid',16)}<span>Grupo</span></button></div>`;
const companyList=()=>{const active=activeCompany(),list=companies();
 return `${list.map(c=>`<button type="button" class="on-menu-row" role="menuitemradio" aria-checked="${c.id===active.id}" ${c.id===active.id?`data-view="${CONTEXTS.company.home}"`:`data-chora="company-open" data-id="${esc(c.id)}"`}><span class="on-avatar">${esc((c.name||'?').slice(0,1).toUpperCase())}</span><span class="on-menu-text">${esc(c.name)}</span>${c.id===active.id?svg('tick',16):''}</button>`).join('')}
 <div class="on-menu-sep" role="separator"></div>
 <button type="button" class="on-menu-row" role="menuitem" data-view="chora"><span class="on-avatar on-avatar-ghost">${svg('grid',14)}</span><span class="on-menu-text">Visión del grupo</span></button>
 <button type="button" class="on-menu-row" role="menuitem" data-view="empresas"><span class="on-avatar on-avatar-ghost">${svg('settings',14)}</span><span class="on-menu-text">Gestionar empresas</span></button>`;};

/* ───────── Escritorio: barra lateral ───────── */
let collapsed=store.get(OKEN_STORAGE.compactNav,'0')==='1';
let builtSig='';
function sidebarMarkup(ctx){
 const c=CONTEXTS[ctx],active=activeCompany();
 const sections=c.sections.map(s=>{const items=s.items.filter(can);if(!items.length)return '';
  return `<div class="on-section" role="group" ${s.label?`aria-labelledby="on-sec-${s.id}"`:'aria-label="Principal"'}>${s.label?`<div class="on-section-label" id="on-sec-${s.id}">${esc(s.label)}</div>`:''}${items.map(id=>itemMarkup(id)+((c.children||{})[id]?`<div class="on-children" data-on-parent="${id}">${c.children[id].filter(can).map(k=>itemMarkup(k,{cls:'on-item on-child'})).join('')}</div>`:'')).join('')}</div>`;}).join('');
 return `<div class="on-side-top">
  <div class="brand on-brand"><span class="on-mark" aria-hidden="true">Ö</span><h1>Öken</h1></div>
  <button type="button" class="on-icon-btn on-collapse" data-on="collapse" aria-label="${collapsed?'Expandir':'Contraer'} menú lateral" aria-pressed="${collapsed}" title="${collapsed?'Expandir':'Contraer'} menú ([)">${svg('panel',18)}</button>
 </div>
 <div class="on-ws">
  <button type="button" class="on-ws-btn" data-on="workspace" aria-haspopup="menu" aria-expanded="false" aria-controls="on-ws-menu" title="${esc(ctx==='group'?'Grupo':active.name)}">
   <span class="on-avatar">${ctx==='group'?svg('grid',14):esc((active.name||'Ö').slice(0,1).toUpperCase())}</span>
   <span class="on-ws-text"><strong>${esc(ctx==='group'?'Grupo':active.name)}</strong><small>${ctx==='group'?esc(companies().length+' empresas'):'Empresa activa'}</small></span>
   <span class="on-ws-chev">${svg('down',16)}</span>
  </button>
  <div class="on-menu" id="on-ws-menu" role="menu" aria-label="Cambiar contexto" hidden>${companyList()}</div>
 </div>
 <nav class="on-nav" aria-label="Navegación ${ctx==='group'?'del grupo':'de la empresa'}">${sections}</nav>
 <div class="on-side-foot">
  ${can('configuracion')?itemMarkup('configuracion'):''}
  <div class="on-pop-wrap">
   <button type="button" class="on-item" data-on="appearance" aria-haspopup="dialog" aria-expanded="false" aria-controls="on-appearance-pop"><span class="on-item-ico">${svg('contrast',18)}</span><span class="on-item-label">Apariencia</span></button>
   <div class="on-pop" id="on-appearance-pop" role="dialog" aria-label="Apariencia" hidden>${appearanceMarkup('side')}</div>
  </div>
  <div class="on-local" title="Datos guardados en este dispositivo"><i aria-hidden="true"></i><span id="local-status">Guardado local</span></div>
 </div>`;
}
function renderSidebar(ctx){
 const host=doc.getElementById('sidebar');if(!host)return;
 const sig=[ctx,collapsed,activeCompany().id,companies().map(c=>c.id+':'+c.name).join(','),[...Object.keys(ROUTES)].filter(can).length].join('|');
 if(sig!==builtSig||!host.querySelector('.on-nav')){
  const status=doc.getElementById('local-status')?.textContent;
  host.className='on-side';host.removeAttribute('data-eb7-build');
  host.setAttribute('aria-label','Menú principal');
  host.innerHTML=sidebarMarkup(ctx);builtSig=sig;
  if(status)doc.getElementById('local-status').textContent=status;
  applyAppearance();
 }
 doc.querySelector('.app')?.classList.toggle('on-collapsed',collapsed);
}

/* ───────── Móvil: barra inferior + hoja «Más» ───────── */
function renderDock(ctx){
 const host=doc.getElementById('mobile-nav');if(!host)return;
 const c=CONTEXTS[ctx];const ids=c.primary.filter(can);
 const sig=ctx+'|'+ids.join(',');
 if(host.dataset.onSig!==sig){
  host.className='on-dock';host.setAttribute('role','navigation');host.setAttribute('aria-label',ctx==='group'?'Navegación del grupo':'Navegación de la empresa');
  host.innerHTML=ids.map(id=>{const r=ROUTES[id];return `<button type="button" class="on-dock-item" data-view="${id}" data-on-route="${id}"><span class="on-dock-ico">${svg(r.icon,22)}</span><span class="on-dock-label">${esc(r.short||r.label)}</span></button>`}).join('')+
   `<button type="button" class="on-dock-item" data-on="more" aria-haspopup="dialog" aria-controls="on-more" aria-expanded="false"><span class="on-dock-ico">${svg('more',22)}</span><span class="on-dock-label">Más</span></button>`;
  host.dataset.onSig=sig;
 }
}
let moreReturn=null;
function moreMarkup(ctx){
 const c=CONTEXTS[ctx],active=activeCompany();
 const groups=c.sections.map(s=>{const ids=[];for(const id of s.items){if(!c.primary.includes(id)&&can(id))ids.push(id);for(const k of (c.children||{})[id]||[])if(can(k))ids.push(k);}
  if(!ids.length)return '';return `<section class="on-more-sec" aria-labelledby="on-more-${s.id}"><h3 id="on-more-${s.id}">${esc(s.label||c.name)}</h3><div class="on-more-grid">${ids.map(id=>itemMarkup(id,{cls:'on-tile'})).join('')}</div></section>`;}).join('');
 return `<div class="on-sheet" role="dialog" aria-modal="true" aria-labelledby="on-more-title" tabindex="-1">
  <div class="on-sheet-grip" aria-hidden="true"></div>
  <header class="on-sheet-head"><h2 id="on-more-title">Más</h2><button type="button" class="on-icon-btn" data-on="close-more" aria-label="Cerrar">${svg('close',20)}</button></header>
  <div class="on-sheet-body">
   ${contextSwitch(ctx)}
   ${ctx==='company'&&companies().length>1?`<button type="button" class="on-row" data-on="companies" aria-expanded="false" aria-controls="on-more-companies"><span class="on-avatar">${esc((active.name||'Ö').slice(0,1).toUpperCase())}</span><span class="on-row-text"><strong>${esc(active.name)}</strong><small>Cambiar empresa</small></span>${svg('down',18)}</button><div class="on-menu on-menu-inline" id="on-more-companies" role="menu" aria-label="Empresas" hidden>${companyList()}</div>`:''}
   <button type="button" class="on-search" data-on="search">${svg('search',18)}<span>Buscar en Öken</span></button>
   ${groups}
   <section class="on-more-sec" aria-labelledby="on-more-pref"><h3 id="on-more-pref">Preferencias</h3>
    ${can('configuracion')?itemMarkup('configuracion',{cls:'on-row on-row-nav'}):''}
    ${appearanceMarkup('more')}
   </section>
   <p class="on-version">Öken ${NAV_VERSION}</p>
  </div>
 </div>`;
}
function openMore(){
 const ctx=contextOf(currentView());let host=doc.getElementById('on-more');
 if(!host){host=doc.createElement('div');host.id='on-more';host.className='on-more';doc.body.append(host);}
 host.innerHTML=moreMarkup(ctx);host.hidden=false;applyAppearance();syncActive();
 moreReturn=doc.activeElement;
 requestAnimationFrame(()=>{host.classList.add('open');host.querySelector('.on-sheet')?.focus({preventScroll:true});});
 doc.querySelector('[data-on="more"]')?.setAttribute('aria-expanded','true');
 doc.body.classList.add('on-locked');
}
function closeMore(restore=true){
 const host=doc.getElementById('on-more');if(!host||host.hidden)return;
 host.classList.remove('open');host.hidden=true;host.innerHTML='';doc.body.classList.remove('on-locked');
 doc.querySelector('[data-on="more"]')?.setAttribute('aria-expanded','false');
 if(restore&&moreReturn?.isConnected)moreReturn.focus({preventScroll:true});moreReturn=null;
}

/* ───────── Cabecera única ───────── */
function buildTopbar(){
 const top=doc.querySelector('.topbar');if(!top||top.dataset.onBuilt)return;
 top.dataset.onBuilt='1';top.classList.add('on-top');
 const title=doc.getElementById('top-title'),actions=top.querySelector('.topactions');
 const head=doc.createElement('div');head.className='on-top-title';
 head.innerHTML='<span class="on-crumb" id="on-crumb"></span>';if(title)head.append(title);
 top.prepend(head);
 /* Nodos heredados que otros módulos aún consultan (#menu-open, #today-pill): se conservan ocultos. */
 top.querySelectorAll('.topbrand,#menu-open,.date-pill,.eb6-profile').forEach(el=>{el.hidden=true;el.setAttribute('aria-hidden','true');});
 const trigger=doc.getElementById('command-trigger');
 if(trigger){trigger.innerHTML=`${svg('search',16)}<span class="on-search-label">Buscar en Öken</span> <kbd>${mod}</kbd>`;trigger.setAttribute('aria-label','Buscar en Öken '+mod);trigger.title='Buscar ('+mod+')';}
 const bell=doc.getElementById('eb6-notify');if(bell){const count=bell.querySelector('#eb6-alert-count');bell.innerHTML=svg('bell',18);if(count)bell.append(count);}
 const reg=doc.getElementById('quick-register');if(reg){reg.innerHTML=`${svg('plus',18)}<span class="oken-register-label">Registrar</span>`;reg.setAttribute('aria-label','Registrar operación');}
 if(actions&&trigger)actions.prepend(trigger);
}
function syncTopbar(id){
 if(typeof markAlerts==='function')markAlerts();
 const r=ROUTES[id];const crumb=doc.getElementById('on-crumb'),title=doc.getElementById('top-title');
 if(r){if(title&&title.textContent!==r.title)title.textContent=r.title;if(crumb){const s=r.parent?ROUTES[r.parent].label:sectionOf(id);crumb.textContent=s;crumb.hidden=!s||s===r.title;}}
 doc.querySelector('.topbar .period-picker')?.toggleAttribute('hidden',!PERIOD_VIEWS.has(id));
 if(r)doc.title=(id===CONTEXTS.company.home||id===CONTEXTS.group.home?'':r.title+' · ')+(doc.title.includes('Demostración')?'Öken · Demostración':'Öken');
}

/* ───────── Estado activo compartido ───────── */
function syncActive(){
 const id=currentView(),parent=ROUTES[id]?.parent;
 for(const el of doc.querySelectorAll('[data-on-route]')){
  const r=el.dataset.onRoute,on=r===id||(!el.classList.contains('on-child')&&!el.classList.contains('on-tile')&&r===parent);
  el.classList.toggle('active',on);if(r===id)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');
 }
 for(const box of doc.querySelectorAll('.on-children'))box.hidden=!(box.dataset.onParent===id||box.dataset.onParent===parent);
 const dock=doc.getElementById('mobile-nav');
 if(dock){const ctx=CONTEXTS[contextOf(id)];const inDock=ctx.primary.includes(id)||ctx.primary.includes(parent);const more=dock.querySelector('[data-on="more"]');if(more){more.classList.toggle('active',!inDock);if(inDock)more.removeAttribute('aria-current');else more.setAttribute('aria-current','page');}}
}

/* ───────── Renderizador único ───────── */
function render(){
 const id=currentView(),ctx=contextOf(id);
 doc.body.classList.add('on-nav-ready');doc.body.dataset.onContext=ctx;doc.body.classList.toggle('chora-group',ctx==='group');doc.body.classList.add('eb8-studio');
 buildTopbar();renderSidebar(ctx);renderDock(ctx);syncTopbar(id);syncActive();
}
renderNav=function(){render()};
/* Insignia de alertas: se oculta cuando no hay alertas (texto «0»). */
function markAlerts(){const c=document.getElementById('eb6-alert-count');if(c)c.toggleAttribute('data-zero',c.textContent.trim()==='0');}
if(typeof eb6UpdateTop==='function'){const baseTop=eb6UpdateTop;eb6UpdateTop=function(){const r=baseTop.apply(this,arguments);markAlerts();return r};}


/* Navegación: «more» abre la hoja; cualquier destino cierra menús y hojas. */
const baseGo=go;
go=function(id){
 if(id==='more'){openMore();return}
 closeMore(false);closeMenus();
 const r=baseGo.apply(this,arguments);
 try{render()}catch(err){console.warn('Öken nav:',err)}
 return r;
};

/* ───────── Paleta de comandos alimentada por la misma configuración ───────── */
function syncCommands(){
 if(typeof commands==='undefined')return;
 const keep=commands.filter(x=>!x.route||!ROUTES[x.route]);
 const routes=Object.entries(ROUTES).filter(([id])=>can(id)).map(([id,r])=>({label:r.title===r.label||r.parent?r.title:r.title,desc:GROUP_ROUTES.has(id)?'Grupo':sectionOf(id),route:id,icon:'◇',keys:r.keys||''}));
 const extra=[
  {label:'Visuales de analítica',desc:'Analítica',icon:'◇',run:()=>clickProxy({eb9Action:'visuals'})},
  {label:'Datos y seguridad',desc:'Ajustes',icon:'◇',run:()=>clickProxy({eb9Config:'datos'})},
  {label:'Cambiar tema: claro, oscuro o negro',desc:'Apariencia',icon:'◇',run:()=>setTheme({light:'dark',dark:'black',black:'light',system:'light'}[theme])},
  {label:'Contraer o expandir menú lateral',desc:'Apariencia',icon:'◇',run:toggleCollapse}
 ];
 commands.length=0;commands.push(...routes,...extra,...keep);
}
function clickProxy(data){const b=doc.createElement('button');b.type='button';b.hidden=true;Object.assign(b.dataset,data);doc.body.append(b);b.click();b.remove();}
if(typeof execCommand==='function'){const baseExec=execCommand;execCommand=function(i){const x=commandResults[i];if(x&&x.run){closeCommand();x.run();return}return baseExec.apply(this,arguments)};}
syncCommands();

/* ───────── Interacción ───────── */
function toggleCollapse(){collapsed=!collapsed;store.set(OKEN_STORAGE.compactNav,collapsed?'1':'0');builtSig='';render();doc.querySelector('#sidebar [data-on="collapse"]')?.focus({preventScroll:true});}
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
 const t=e.target.closest('[data-on],[data-on-accent],[data-on-theme]');
 if(!t){if(!e.target.closest('.on-menu,.on-pop'))closeMenus();return}
 if(t.dataset.onAccent){setAccent(t.dataset.onAccent);return}
 const a=t.dataset.on;
 if(a==='collapse'){e.preventDefault();e.stopImmediatePropagation();toggleCollapse();return}
 if(a==='workspace'||a==='appearance'){e.stopPropagation();togglePop(t);return}
 if(a==='more'){e.stopImmediatePropagation();const host=doc.getElementById('on-more');host&&!host.hidden?closeMore():openMore();return}
 if(a==='close-more'){closeMore();return}
 if(a==='search'){closeMore(false);if(typeof openCommand==='function')openCommand();return}
 if(a==='companies'){const box=doc.getElementById('on-more-companies');if(box){box.hidden=!box.hidden;t.setAttribute('aria-expanded',String(!box.hidden));}return}
},true);
/* El selector de compatibilidad de Ajustes (densidad de menú) pulsa este control. */
doc.addEventListener('click',e=>{const t=e.target.closest('#sidebar [data-eb7-action="compact"]');if(t){e.preventDefault();e.stopImmediatePropagation();toggleCollapse();}},true);
doc.addEventListener('change',e=>{if(e.target.matches('.oken-appearance select'))setTheme(e.target.value)});
doc.addEventListener('click',e=>{if(e.target.id==='on-more')closeMore()});
doc.addEventListener('keydown',e=>{
 const typing=/^(input|textarea|select)$/i.test(e.target.tagName||'')||e.target.isContentEditable;
 if(e.key==='Escape'){const host=doc.getElementById('on-more');if(host&&!host.hidden){e.preventDefault();closeMore();return}
  const open=doc.querySelector('[data-on="workspace"][aria-expanded="true"],[data-on="appearance"][aria-expanded="true"]');if(open){closeMenus();open.focus();return}}
 if(!typing&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key==='['&&isDesktop()){e.preventDefault();toggleCollapse();return}
 /* Foco atrapado dentro de la hoja «Más» */
 if(e.key==='Tab'){const host=doc.getElementById('on-more');if(host&&!host.hidden){const f=[...host.querySelectorAll('button:not([hidden]),select,[tabindex="0"]')].filter(x=>x.offsetParent);if(!f.length)return;const first=f[0],last=f[f.length-1];if(e.shiftKey&&doc.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&doc.activeElement===last){e.preventDefault();first.focus()}}}
 /* Flechas dentro de menús */
 if((e.key==='ArrowDown'||e.key==='ArrowUp')&&e.target.closest('.on-menu')){e.preventDefault();const items=[...e.target.closest('.on-menu').querySelectorAll('button')];const i=items.indexOf(doc.activeElement);items[(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus();}
});
/* Rotación y redimensionado: cerrar capas que dejan de corresponder al formato. */
matchMedia('(min-width:1021px)').addEventListener('change',()=>{closeMore(false);closeMenus();render();});
/* Escritorio: el estado colapsado nunca aplica a móvil. */

window.OkenNav=Object.freeze({version:NAV_VERSION,routes:ROUTES,contexts:CONTEXTS,render,openMore,closeMore,setTheme,setAccent,icon:svg});
render();
})();
