/* Öken 16 · Navegación unificada de Enterprise Intelligence.
   Una sola configuración (rutas, nombres, iconos, jerarquía, contexto y acciones) y un solo
   renderizador que presenta la misma arquitectura (Grupo → Empresa) en cada formato:
     · Escritorio (≥1021 px): barra lateral compacta y colapsable por contexto + búsqueda ⌘/Ctrl K.
     · Móvil y tableta: cuatro accesos (Inicio, Empresas, Estrategia, Analítica) + submenú contextual.
     · Paleta de comandos: rutas del contexto actual primero, empresas y acciones.
   Sustituye a las capas históricas de renderNav (eb6, eb7, eb9, eb10, chora, móvil 11.1, Öken 12).
   No toca lógica de negocio: solo llama a go(), a los delegados existentes y a los datos ya expuestos. */
(function(){
'use strict';
const NAV_VERSION='16.0.0';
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
 chora:{label:'Inicio',short:'Inicio',title:'Inicio',icon:'home',keys:'grupo inicio resumen ingresos egresos neto'},
 empresas:{label:'Empresas',title:'Empresas',icon:'building',keys:'portafolio compañías negocios'},
 arquitectura:{label:'Arquitectura',title:'Arquitectura empresarial',icon:'layers',keys:'estructura organización'},
 mercado:{label:'Mercado',title:'Mercado',icon:'target',keys:'mercados segmentos'},
 macronicho:{label:'Macronicho',title:'Macronicho',icon:'grid',keys:'macronichos'},
 nicho:{label:'Nicho',title:'Nicho',icon:'compass',keys:'nichos especialización'},
 producto:{label:'Producto',title:'Producto',icon:'box',keys:'productos portafolio'},
 experiencia:{label:'Experiencia',title:'Experiencia',icon:'heart',keys:'propuesta de valor cliente emoción'},
 inteligencia:{label:'Analítica avanzada',short:'Analítica',title:'Analítica avanzada',icon:'trend',keys:'inteligencia financiera comercial mercado predictiva ejecutiva reportes'},
 dashboard:{label:'Resumen',title:'Resumen',icon:'building',keys:'empresa resumen'},
 ventas:{label:'Ventas y cobros',title:'Ventas y cobros',icon:'receipt',keys:'ventas facturas cobros cartera por cobrar'},
 finanzas:{label:'Finanzas',title:'Gastos y finanzas',icon:'wallet',keys:'gastos egresos contabilidad'},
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
   {id:'direccion',label:'Dirección',items:['chora','empresas','arquitectura']},
   {id:'estrategia',label:'Estrategia',items:['mercado','macronicho','nicho']},
   {id:'desarrollo',label:'Desarrollo de negocio',items:['producto','experiencia']},
   {id:'inteligencia',label:'Inteligencia',items:['inteligencia']}
  ]},
 company:{name:'Empresa',home:'dashboard',
  sections:[
   {id:'empresa',label:null,items:['dashboard']},
   {id:'finanzas',label:'Finanzas',items:['ventas','finanzas']},
   {id:'operacion',label:'Operación',items:['inventario','compras','proveedores','crm','agenda','campanas']},
   {id:'inteligencia',label:'Inteligencia',items:['inteligencia']}
  ],
  children:{inteligencia:['analitica','intelligence','estratega']}}
};
/* Móvil: cuatro accesos. Cada uno agrupa los módulos de su contexto (submenú contextual bajo la cabecera). */
const TABS=[
 {id:'inicio',label:'Inicio',icon:'home',route:'chora',group:['chora'],company:[]},
 {id:'empresas',label:'Empresas',icon:'building',route:'empresas',group:['empresas','arquitectura'],company:['dashboard','ventas','finanzas','inventario','compras','proveedores','crm','agenda','campanas','configuracion','integridad']},
 {id:'estrategia',label:'Estrategia',icon:'target',route:'mercado',group:['mercado','macronicho','nicho','producto','experiencia'],company:[]},
 {id:'analitica',label:'Analítica',icon:'trend',route:'inteligencia',group:['inteligencia'],company:['inteligencia','analitica','intelligence','estratega']}
];
const GROUP_ROUTES=new Set(['chora','empresas','arquitectura','mercado','macronicho','nicho','producto','experiencia']);
/* Vistas que usan el filtro de período global */
const PERIOD_VIEWS=new Set(['chora','dashboard','ventas','finanzas','campanas','analitica','intelligence','inteligencia']);
/* Permisos: una ruta solo se ofrece si el motor la conoce y su vista existe. */
const can=id=>!!ROUTES[id]&&!!doc.getElementById('view-'+id);

const currentView=()=>{try{return view}catch(_){return 'dashboard'}};
const contextOf=id=>id==='inteligencia'?(window.OkenEnterprise?.scope?.()==='company'?'company':'group'):GROUP_ROUTES.has(id)?'group':'company';
const tabOf=(id,ctx=contextOf(id))=>TABS.find(t=>t[ctx].includes(id))||TABS.find(t=>t[ctx].includes(ROUTES[id]?.parent))||TABS.find(t=>t.group.includes(id)||t.company.includes(id))||TABS[0];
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
 ${ctx==='company'?`<button type="button" class="on-item on-back" data-view="chora"><span class="on-item-ico">${svg('back',18)}</span><span class="on-item-label">Grupo</span></button>`:''}
 <nav class="on-nav" aria-label="Navegación ${ctx==='group'?'del grupo':'de la empresa'}">${sections}</nav>
 <div class="on-side-foot">
  ${can('configuracion')?itemMarkup('configuracion')+`<div class="on-children" data-on-parent="configuracion">${can('integridad')?itemMarkup('integridad',{cls:'on-item on-child'}):''}</div>`:''}
  <div class="on-pop-wrap">
   <button type="button" class="on-item" data-on="appearance" aria-haspopup="dialog" aria-expanded="false" aria-controls="on-appearance-pop"><span class="on-item-ico">${svg('contrast',18)}</span><span class="on-item-label">Apariencia</span></button>
   <div class="on-pop" id="on-appearance-pop" role="dialog" aria-label="Apariencia" hidden>${appearanceMarkup('side')}</div>
  </div>
  <a class="on-item on-demo" href="${demoHref()}" data-on-demo><span class="on-item-ico">${svg('layers',18)}</span><span class="on-item-label">${demoLabel()}</span></a>
  <div class="on-local" title="Datos guardados en este dispositivo"><i aria-hidden="true"></i><span id="local-status">Guardado local</span></div>
 </div>`;
}
/* Acceso permanente a la demostración (8 empresas ficticias) o de vuelta a los datos reales. */
const isDemo=()=>{try{return !!CHORA_DEMO}catch(_){return /[?&]edicion=demo\b/.test(location.search)}};
const demoHref=()=>isDemo()?location.pathname:location.pathname+'?edicion=demo';
const demoLabel=()=>isDemo()?'Volver a mis datos reales':'Ver datos de demostración';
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

/* ───────── Móvil: barra inferior de cuatro accesos + submenú contextual ───────── */
function renderDock(){
 const host=doc.getElementById('mobile-nav');if(!host)return;
 const sig='tabs4';
 if(host.dataset.onSig!==sig){
  host.className='on-dock';host.setAttribute('role','navigation');host.setAttribute('aria-label','Navegación principal');
  host.innerHTML=TABS.map(t=>`<button type="button" class="on-dock-item" data-view="${t.route}" data-on-tab="${t.id}"><span class="on-dock-ico">${svg(t.icon,22)}</span><span class="on-dock-label">${esc(t.label)}</span></button>`).join('');
  host.dataset.onSig=sig;
 }
}
/* Submenú contextual (solo móvil y tableta): los módulos del acceso activo, sin listas largas. */
function renderSubnav(id){
 const top=doc.querySelector('.topbar');if(!top)return;
 let host=doc.getElementById('on-subnav');
 if(!host){host=doc.createElement('nav');host.id='on-subnav';host.className='on-subnav';top.after(host);}
 const ctx=contextOf(id),tab=tabOf(id,ctx),ids=(tab[ctx]||[]).filter(can);
 const show=ids.length>1;host.hidden=!show;
 host.setAttribute('aria-label',(ctx==='company'?activeCompany().name:tab.label)+' · secciones');
 const sig=ctx+'|'+tab.id+'|'+ids.join(',')+'|'+activeCompany().id;
 if(show&&host.dataset.sig!==sig){
  host.innerHTML=`<div class="on-subnav-track">${ctx==='company'&&tab.id==='empresas'?`<span class="on-subnav-co">${esc(activeCompany().name)}</span>`:''}${ids.map(k=>`<button type="button" class="on-subnav-item" data-view="${k}" data-on-route="${k}">${esc(ROUTES[k].short&&k!=='inteligencia'?ROUTES[k].short:(k==='inteligencia'?'Dimensiones':k==='dashboard'?'Resumen':ROUTES[k].label))}</button>`).join('')}</div>`;
  host.dataset.sig=sig;
 }
 const cur=host.querySelector(`[data-on-route="${id}"]`);if(cur&&show)requestAnimationFrame(()=>cur.scrollIntoView({block:'nearest',inline:'nearest'}));
}
let moreReturn=null;
function moreMarkup(ctx){
 const active=activeCompany();
 return `<div class="on-sheet" role="dialog" aria-modal="true" aria-labelledby="on-more-title" tabindex="-1">
  <div class="on-sheet-grip" aria-hidden="true"></div>
  <header class="on-sheet-head"><h2 id="on-more-title">Cuenta y preferencias</h2><button type="button" class="on-icon-btn" data-on="close-more" aria-label="Cerrar">${svg('close',20)}</button></header>
  <div class="on-sheet-body">
   <section class="on-more-sec" aria-labelledby="on-more-co"><h3 id="on-more-co">Empresa activa</h3>
    <div class="on-menu on-menu-inline" role="menu" aria-label="Empresas">${companyList()}</div>
   </section>
   <button type="button" class="on-search" data-on="search">${svg('search',18)}<span>Buscar en Öken</span></button>
   <section class="on-more-sec" aria-labelledby="on-more-pref"><h3 id="on-more-pref">Preferencias</h3>
    ${can('configuracion')?itemMarkup('configuracion',{cls:'on-row on-row-nav'}):''}
    ${can('integridad')?itemMarkup('integridad',{cls:'on-row on-row-nav'}):''}
    ${appearanceMarkup('more')}
   </section>
   <a class="on-row on-row-nav on-demo" href="${demoHref()}" data-on-demo>${svg('layers',18)}<span>${demoLabel()}</span></a>
   <p class="on-version">Öken ${NAV_VERSION} · ${esc(ctx==='group'?'Grupo':active.name)}</p>
  </div>
 </div>`;
}
function openMore(){
 const ctx=contextOf(currentView());let host=doc.getElementById('on-more');
 if(!host){host=doc.createElement('div');host.id='on-more';host.className='on-more';doc.body.append(host);}
 host.innerHTML=moreMarkup(ctx);host.hidden=false;applyAppearance();syncActive();
 moreReturn=doc.activeElement;
 requestAnimationFrame(()=>{host.classList.add('open');host.querySelector('.on-sheet')?.focus({preventScroll:true});});
 doc.querySelectorAll('[data-on="more"]').forEach(b=>b.setAttribute('aria-expanded','true'));
 doc.body.classList.add('on-locked');
}
function closeMore(restore=true){
 const host=doc.getElementById('on-more');if(!host||host.hidden)return;
 host.classList.remove('open');host.hidden=true;host.innerHTML='';doc.body.classList.remove('on-locked');
 doc.querySelectorAll('[data-on="more"]').forEach(b=>b.setAttribute('aria-expanded','false'));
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
 if(actions&&!doc.getElementById('on-prefs')){const b=doc.createElement('button');b.type='button';b.id='on-prefs';b.className='on-icon-btn on-prefs';b.dataset.on='more';b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-controls','on-more');b.setAttribute('aria-expanded','false');b.setAttribute('aria-label','Cuenta y preferencias');b.title='Cuenta y preferencias';b.innerHTML=`<span class="on-avatar">${esc((activeCompany().name||'Ö').slice(0,1).toUpperCase())}</span>`;actions.append(b);}
}
function syncTopbar(id){
 if(typeof markAlerts==='function')markAlerts();
 const r=ROUTES[id];const crumb=doc.getElementById('on-crumb'),title=doc.getElementById('top-title');
 if(r){if(title&&title.textContent!==r.title)title.textContent=r.title;if(crumb){const ctx=contextOf(id);const s=ctx==='company'?activeCompany().name+(r.parent?' · '+ROUTES[r.parent].label:''):(r.parent?ROUTES[r.parent].label:sectionOf(id));crumb.textContent=s;crumb.hidden=!s||s===r.title;}}
 const av=doc.querySelector('#on-prefs .on-avatar');if(av)av.textContent=(activeCompany().name||'Ö').slice(0,1).toUpperCase();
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
 const tab=tabOf(id);
 for(const el of doc.querySelectorAll('#mobile-nav [data-on-tab]')){const on=el.dataset.onTab===tab.id;el.classList.toggle('active',on);if(on)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');}
}

/* ───────── Renderizador único ───────── */
function render(){
 const id=currentView(),ctx=contextOf(id);
 doc.body.classList.add('on-nav-ready');doc.body.dataset.onContext=ctx;doc.body.classList.toggle('chora-group',ctx==='group');doc.body.classList.add('eb8-studio');
 buildTopbar();renderSidebar(ctx);renderDock();renderSubnav(id);syncTopbar(id);syncActive();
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

/* Navegación: «more» abre la hoja; cualquier destino cierra menús y hojas. */
const baseGo=go;
go=function(id){
 if(id==='more'){openMore();return}
 closeMore(false);closeMenus();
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
  {label:'Contraer o expandir menú lateral',desc:'Apariencia',icon:'◇',ent:true,run:toggleCollapse},
  {label:isDemo()?'Volver a mis datos reales':'Ver datos de demostración (8 empresas ficticias)',desc:'Demostración',icon:'◇',ent:true,run:()=>{location.href=demoHref()}}
 ];
 commands.length=0;commands.push(...routes,...firms,...extra,...keep);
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

window.OkenNav=Object.freeze({version:NAV_VERSION,routes:ROUTES,contexts:CONTEXTS,tabs:TABS,contextOf,render,openMore,closeMore,setTheme,setAccent,icon:svg});
render();
})();
