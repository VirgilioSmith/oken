/* Öken 16 · Grupo de demostración (solo edición ?edicion=demo)
   Al abrir la demostración por primera vez se crea un grupo ficticio con varias empresas
   (gorras tácticas, teléfonos móviles, accesorios, café, suplementos…) y, para cada una,
   unos 14 meses de ventas, cobros, compras FIFO, clientes, proveedores y gastos simulados.
   Todo es inventado y está marcado como demostración; la edición real nunca se toca.
   Los registros siguen las mismas reglas que el motor (totales = líneas, cobros = pagos,
   estados según saldo, costos FIFO trazables), así que pasan los controles de integridad. */
(function(){
'use strict';
if(typeof CHORA_DEMO==='undefined'||!CHORA_DEMO)return;
const FLAG='oken.demo.group.v5',OFF='oken.demo.autoseed';
const DAY=864e5;
const pad=v=>String(v).padStart(2,'0');
const iso=t=>{const d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const r2=v=>Math.round(v*100)/100;

/* ── Grupo: mercados, nichos, especializaciones y empresas ── */
function registryDemo(){
 const macros=[['m1','Equipamiento táctico y outdoor'],['m2','Tecnología móvil'],['m3','Alimentación y bebidas'],['m4','Salud y bienestar'],['m5','Ropa y deporte']].map(([id,name])=>({id,name,description:'Mercado de demostración: '+name.toLowerCase()+' en República Dominicana',stage:'Activo'}));
 const niches=[['n1','m1','Accesorios tácticos'],['n2','m2','Teléfonos móviles'],['n3','m2','Accesorios para móviles'],['n4','m3','Café de especialidad'],['n5','m4','Suplementos nutricionales'],['n6','m5','Ropa deportiva'],['n7','m2','Gadgets de viaje']].map(([id,parent,name])=>({id,parent,name,description:'Nicho de demostración dentro del mercado: '+name.toLowerCase(),stage:'Activo'}));
 const subs=[['s1','n1','Gorras tácticas'],['s2','n1','Mochilas y equipo táctico'],['s3','n2','Smartphones'],['s4','n3','Fundas y cargadores'],['s5','n4','Café en grano y molido'],['s6','n5','Proteínas y suplementos'],['s7','n6','Ropa para correr'],['s8','n7','Cargadores portátiles']].map(([id,parent,name])=>({id,parent,name,description:'Especialización de demostración: '+name.toLowerCase(),stage:'Activo'}));
 const OWNERS=['Virgilio (director general)','Laura Peña','Marcos Díaz','Sara Gil','Tomás Rey','Inés Mora','Diego Luna','Paula Vega'];
 const companies=COMPANIES.map((c0,i)=>({...c0,evidence:c0.evidence||'Ventas de prueba y comentarios de los primeros clientes',sustain:c0.sustain||'Proveedores locales y empaques reutilizables',next:c0.next||'Medir la recompra a 60 días',promise:c0.promise||'Calidad comprobada y entrega rápida',owner:c0.owner||OWNERS[i%OWNERS.length]})).map(c=>({id:c.id,name:c.name,participacion:c.own||100,nicheId:c.niche,subId:c.sub,stage:c.stage,description:c.description,customer:c.customer||'',need:c.need||'',emotion:c.emotion||'',promise:c.promise||'',evidence:c.evidence||'',next:c.next||'',sustain:c.sustain||'',shared:c.shared||'Marketing, logística y contabilidad del grupo',owner:c.owner||''}));
 const products=COMPANIES.flatMap(c=>(c.products||[]).map((p,i)=>({id:'p-'+c.id+'-'+i,companyId:c.id,subId:c.sub,name:p[0],description:p[3]+' · '+p[4],price:p[1],targetStock:p[6]||40,stage:c.stage==='Operativa'?'En venta':'En validación'})));
  const resources=[{id:'r1',name:'Marketing compartido',area:'Marketing',companies:['base','demo-ruta'],description:'Campañas y contenidos tácticos para SSS Tactical y Ruta Táctica',stage:'En uso'},{id:'r2',name:'Logística de envíos',area:'Logística',companies:['demo-movil','demo-carga'],description:'Un solo mensajero para teléfonos y accesorios',stage:'En uso'},{id:'r3',name:'Contabilidad del grupo',area:'Finanzas',companies:COMPANIES.map(c=>c.id),description:'Cierre mensual común',stage:'Planificado'}];
 return{version:1,companies,macros,niches,subs,products,resources};
}

/* producto: [nombre, precio, costo, categoría, grupo, popularidad, lote de compra, cantidad máx. por línea] */
const COMPANIES=[
 {id:'base',name:'SSS Tactical',niche:'n1',sub:'s1',stage:'Operativa',description:'Gorras tácticas y parches',customer:'Personal de seguridad, tiradores deportivos y aficionados al outdoor',need:'Gorras resistentes que se vean profesionales',emotion:'Orgullo y pertenencia',promise:'Gorras tácticas que aguantan el trabajo de campo',evidence:'Recompra alta en clubes de tiro',next:'Lanzar línea con visera curva',sustain:'Tela ripstop de larga duración',
  corp:{capital:350000,assets:[['Máquina bordadora industrial',480000,60,'ppe',0],['Tienda en línea',180000,36,'intangible',1]],dividend:[60000,3,6],taxRate:.01},
  months:14,daily:7,growth:.6,lines:2,clientShare:.35,credit:.35,overdue:.25,
  products:[['Gorra táctica Operator','1290','520','Gorras','Gorras tácticas',5,60,3],['Gorra ripstop camuflaje','1190','470','Gorras','Gorras tácticas',4,60,3],['Gorra con panel velcro','1390','560','Gorras','Gorras tácticas',4,50,3],['Gorra snapback SSS negra','990','390','Gorras','Gorras urbanas',3,50,2],['Gorra trucker malla táctica','1090','430','Gorras','Gorras urbanas',2,40,2],['Parche PVC bandera RD','350','110','Parches','Accesorios',3,120,4],['Parche bordado SSS','290','90','Parches','Accesorios',2,120,4],['Shemagh táctico','890','360','Accesorios','Accesorios',1,30,2]],
  suppliers:[['Textiles del Este (ficticio)',12],['Bordados Santiago (ficticio)',7],['Importadora Táctica (ficticio)',20]],
  clients:[['Club de Tiro Los Pinos',1],['Armería Central',1],['Seguridad Integral del Caribe',1],['Outdoor Caribe',1],['Carlos Méndez',0],['María Pérez',0],['José Alcántara',0]],
  expenses:[['Nómina','Nómina',62000],['Alquiler del local','Operativo',26000],['Publicidad en redes','Marketing',16000],['Mensajería y envíos','Logística',8500],['Sistema y tienda en línea','Software',3500],['Electricidad y agua','Servicios Públicos',6200],['Comisiones de tarjeta','Comisiones',5200]]},
 {id:'demo-movil',name:'Móvil Express',niche:'n2',sub:'s3',stage:'Operativa',description:'Venta de teléfonos móviles y tabletas',customer:'Personas y pymes que cambian de teléfono',need:'Un buen teléfono con garantía y financiamiento',emotion:'Tranquilidad',promise:'Tu teléfono nuevo hoy mismo, con garantía local',evidence:'El 40 % de las ventas llega por recomendación',next:'Medir ventas con financiamiento',
  corp:{capital:1500000,assets:[['Vitrinas y mobiliario',650000,60,'ppe',0]],loan:[1000000,36,.011,0],dividend:[150000,3,6],taxRate:.01},
  months:14,daily:3.2,growth:.35,lines:1,clientShare:.3,credit:.3,overdue:.2,
  products:[['Teléfono Nova 5G 128 GB','14990','11200','Teléfonos','Gama media',5,8,1],['Teléfono Nova Lite 64 GB','8990','6600','Teléfonos','Gama de entrada',5,10,1],['Teléfono Atlas Pro 256 GB','32990','26500','Teléfonos','Gama alta',2,4,1],['Teléfono Atlas Mini 128 GB','21990','17400','Teléfonos','Gama alta',2,5,1],['Teléfono básico Kito','2490','1600','Teléfonos','Básicos',3,15,2],['Tableta Nova Tab 10"','15990','12100','Tabletas','Tabletas',1,4,1],['Reloj inteligente Pulse','4990','3100','Relojes','Wearables',2,8,1]],
  suppliers:[['Distribuidora Móvil del Caribe (ficticio)',10],['TecnoImport (ficticio)',21]],
  clients:[['Constructora Bahía',1],['Farmacia La Salud',1],['Ana Rodríguez',0],['Luis Peña',0],['Pedro Santana',0],['Rosa Jiménez',0]],
  expenses:[['Nómina','Nómina',175000],['Alquiler del local','Operativo',72000],['Publicidad','Marketing',55000],['Seguridad','Operativo',24000],['Electricidad e internet','Servicios Públicos',14500],['Sistema de facturación','Software',7800],['Comisiones de tarjeta y financiamiento','Comisiones',29000]]},
 {id:'demo-carga',name:'Carga Plus',niche:'n3',sub:'s4',stage:'Operativa',description:'Fundas, cargadores y audio para móviles',customer:'Usuarios de teléfonos que necesitan reponer accesorios',need:'Accesorios buenos y baratos al instante',emotion:'Practicidad',promise:'Lo que tu teléfono necesita, en un minuto',next:'Probar combos funda + protector',
  corp:{capital:300000,assets:[['Mostradores y estanterías',220000,48,'ppe',0]],taxRate:.01},
  months:12,daily:7,growth:.5,lines:2,clientShare:.15,credit:.4,overdue:.3,
  products:[['Funda antigolpes','690','210','Fundas','Protección',6,80,2],['Protector de vidrio templado','390','80','Protectores','Protección',6,120,2],['Cargador rápido 25 W','990','420','Carga','Energía',4,60,2],['Cable USB-C 1 m','350','110','Carga','Energía',4,100,3],['Batería portátil 10 000 mAh','1890','980','Carga','Energía',2,40,1],['Audífonos inalámbricos','2490','1250','Audio','Audio',2,30,1],['Soporte de auto magnético','790','310','Accesorios','Auto',1,40,1]],
  suppliers:[['Accesorios Global (ficticio)',15],['Cables y Más (ficticio)',8]],
  clients:[['Móvil Express (tienda del grupo)',1,'demo-movil'],['Colmado Esperanza',1],['Kiosco Plaza Central',1],['Daniel Ortiz',0]],
  expenses:[['Nómina','Nómina',58000],['Alquiler de módulo','Operativo',22000],['Publicidad','Marketing',9000],['Electricidad','Servicios Públicos',4200],['Comisiones de tarjeta','Comisiones',4800]]},
 {id:'demo-ruta',name:'Ruta Táctica',niche:'n1',sub:'s2',stage:'Validación',description:'Mochilas y equipo táctico',customer:'Excursionistas y personal de seguridad',need:'Equipo resistente para jornadas largas',emotion:'Preparación',promise:'Equipo que no te deja a mitad de camino',evidence:'Primeras ventas en ferias outdoor',next:'Validar precio de la mochila de 45 L',
  own:80,corp:{capital:400000,assets:[['Equipo para ferias',150000,36,'ppe',0]],loan:[250000,12,.014,1],taxRate:0},
  months:6,daily:1.6,growth:.4,lines:1,clientShare:.4,credit:.5,overdue:.45,
  products:[['Mochila táctica 45 L','4490','2300','Mochilas','Mochilas',3,15,1],['Cinturón táctico','1490','650','Accesorios','Cinturones',3,25,2],['Linterna táctica recargable','1890','900','Iluminación','Iluminación',2,20,1],['Riñonera MOLLE','1290','560','Mochilas','Bolsos',2,20,1]],
  suppliers:[['Importadora Táctica (ficticio)',20]],
  clients:[['Club de Senderismo Cordillera',1],['Seguridad Integral del Caribe',1],['Miguel Batista',0]],
  expenses:[['Nómina','Nómina',84000],['Publicidad y ferias','Marketing',52000],['Almacén','Operativo',18000],['Envíos','Logística',7500]]},
 {id:'demo-cafe',name:'Café Cumbre',niche:'n4',sub:'s5',stage:'Operativa',description:'Café de especialidad para hogares y hoteles',customer:'Hoteles, oficinas y amantes del café',need:'Café fresco y constante',emotion:'Disfrute',promise:'Café de altura tostado cada semana',evidence:'Tres hoteles compran cada mes',next:'Plan de suscripción mensual',sustain:'Compra directa a caficultores',
  corp:{capital:250000,assets:[['Tostadora de café',900000,84,'ppe',0]],loan:[700000,24,.012,0],taxRate:.01},
  months:14,daily:6,growth:.3,lines:2,clientShare:.4,credit:.45,overdue:.3,
  products:[['Café molido 454 g','690','410','Café','Café',6,80,3],['Café en grano 1 kg','1350','820','Café','Café',4,50,2],['Cápsulas x10','480','300','Café','Cápsulas',3,80,3],['Taza cerámica','450','190','Accesorios','Hogar',1,40,2],['Prensa francesa','1890','1150','Accesorios','Hogar',1,15,1]],
  suppliers:[['Tostadores del Cibao (ficticio)',7],['Distribuidora Caribe (ficticio)',14]],
  clients:[['Hotel Mirador',1],['Oficina Central',1],['Restaurante Brisa',1],['Hotel Playa Dorada',1],['Laura Gómez',0]],
  expenses:[['Nómina','Nómina',48000],['Alquiler de tostaduría','Operativo',19000],['Publicidad','Marketing',7000],['Gas y electricidad','Servicios Públicos',8800],['Reparto','Logística',6500]]},
 {id:'demo-vital',name:'VitalPro',niche:'n5',sub:'s6',stage:'Operativa',description:'Proteínas y suplementos',customer:'Personas que entrenan en gimnasio',need:'Suplementos confiables a buen precio',emotion:'Motivación',promise:'Suplementos con etiqueta clara',next:'Alianzas con gimnasios',
  own:70,corp:{capital:300000,assets:[['Registro sanitario y marca',120000,24,'intangible',0]],taxRate:.01},
  months:7,daily:4.5,growth:1.2,lines:2,clientShare:.3,credit:.3,overdue:.2,
  products:[['Proteína vegana 2 lb','3290','1900','Proteínas','Proteínas',4,30,1],['Creatina 300 g','1890','950','Rendimiento','Rendimiento',3,30,2],['Multivitamínico 60 cápsulas','990','430','Vitaminas','Bienestar',3,50,2],['Colágeno hidrolizado','2190','1100','Bienestar','Bienestar',2,30,1],['Barras de proteína x12','1490','820','Snacks','Snacks',2,40,2]],
  suppliers:[['NutriImport (ficticio)',18]],
  clients:[['Gimnasio Fuerza Total',1],['Gimnasio Zona Fit',1],['Andrés Vargas',0],['Carla Núñez',0]],
  expenses:[['Nómina','Nómina',39000],['Publicidad','Marketing',14000],['Alquiler','Operativo',12000],['Envíos','Logística',3800]]},
 {id:'demo-run',name:'Movimiento',niche:'n6',sub:'s7',stage:'Validación',description:'Ropa para correr',customer:'Personas que practican running',need:'Comodidad y rendimiento',emotion:'Confianza y motivación',next:'Entrevistar a 10 corredores',
  corp:{capital:120000,assets:[],taxRate:0},
  months:3,daily:1.8,growth:.8,lines:2,clientShare:.2,credit:.2,overdue:.2,
  products:[['Camiseta Running Alpha','1590','690','Camisetas','Running',3,30,2],['Pantalón corto Stride','1290','540','Pantalones','Running',2,30,2],['Medias técnicas x3','690','260','Accesorios','Running',2,40,2]],
  suppliers:[['Confecciones Norte (ficticio)',15]],
  clients:[['Club de Corredores Malecón',1],['Sofía Reyes',0]],
  expenses:[['Diseño y muestras','Operativo',12000],['Publicidad','Marketing',9500]]},
 {id:'demo-viaje',name:'Horizonte',niche:'n7',sub:'s8',stage:'Validación',description:'Gadgets de viaje',customer:'Viajeros frecuentes',need:'Energía portátil',emotion:'Tranquilidad y libertad',promise:'Viajar sin interrupciones',next:'Probar interés y disposición a pagar',
  corp:{capital:90000,assets:[],taxRate:0},
  months:2,daily:1.2,growth:.9,lines:2,clientShare:.3,credit:.2,overdue:.2,
  products:[['Batería de viaje 20 000 mAh','2690','1450','Energía','Energía',4,20,1],['Adaptador universal de enchufe','990','420','Adaptadores','Viaje',3,30,2],['Organizador de cables','590','220','Accesorios','Viaje',2,30,2],['Candado TSA','690','260','Accesorios','Seguridad',2,25,1]],
  suppliers:[['Viajes Import (ficticio)',10]],
  clients:[['Agencia de Viajes Sol Caribe',1],['Valeria Medina',0]],
  expenses:[['Publicidad en redes','Marketing',8000],['Muestras y empaque','Operativo',5000]]}
];

/* ── Generación de una empresa ── */
function generate(cfg,endIso){
 let seed=[...cfg.id].reduce((a,ch)=>a*31+ch.charCodeAt(0),7)%2147483647||7;
 const rnd=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646};
 const pick=list=>list[Math.floor(rnd()*list.length)];
 const short=cfg.id.replace(/^demo-/,'').slice(0,5).toUpperCase();let seq=0;const id=p=>p+'-'+short+'-'+(++seq).toString(36).toUpperCase();
 const end=new Date(endIso+'T12:00:00').getTime(),start=new Date(end);start.setMonth(start.getMonth()-cfg.months);start.setDate(1);
 const s={version:3,catalogo:[],compras:[],ventas:[],egresos:[],clientes:[],metas:[],metasGlobales:{},campanas:[],anuncios:[],ajustes:[],stockMovements:[],audit:[],proveedores:[],cajaSesiones:[],estrategias:[],
  categoriasGastos:(typeof categories!=='undefined'?categories:['Operativo','Marketing','Logística','Nómina','Servicios Públicos','Mantenimiento','Software','Comisiones','Financiero','Otros']).slice(),
  settings:{fx:62,company:cfg.name,balanceInicial:0,stockMin:5,itbis:{activo:false,tasa:18},okenLeadDays:7},createdAt:new Date(start).toISOString(),demo:true};
 s.proveedores=cfg.suppliers.map(([nombre,plazo])=>({id:id('PRV'),nombre,plazo,contacto:'Proveedor de demostración'}));
 const slug=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'.').replace(/^\.|\.$/g,'');
 const CONTACTS=['Ana','Luis','Carmen','Rafael','Patricia','Héctor','Yolanda','Ramón','Elena','Julio'];
 s.clientes=cfg.clients.map(([nombre,b2b,grupo],i)=>({id:id('CLI'),nombre,contacto:b2b?CONTACTS[(i*3+short.length)%CONTACTS.length]+' (compras)':nombre,telefono:'809-555-'+String(1000+((i*731+short.charCodeAt(0)*17)%9000)).padStart(4,'0'),email:slug(nombre)+'@ejemplo.do',limite:b2b?150000:0,credito:b2b?150000:0,b2b:!!b2b,estado:'Activo',notas:b2b?'Cuenta empresarial ficticia · paga por transferencia':'Cliente frecuente ficticio',...(grupo?{grupoEmpresaId:grupo}:{})}));
 const prods=cfg.products.map(([nombre,precio,costo,categoria,grupo,weight,lot,maxQ],i)=>({id:id('PRD'),nombre,sku:'DEMO-'+short+'-'+pad(i+1),nicho:cfg.description,grupo,categoria,precio:+precio,costo:+costo,descuentoMax:10,minStock:Math.max(2,Math.round(lot/5)),activo:true,_w:weight,_lot:lot,_max:maxQ,_sup:i%s.proveedores.length}));
 const lots=new Map(prods.map(p=>[p.id,[]]));
 const buy=(p,dayIso,progress)=>{const q=Math.round(p._lot*(.8+rnd()*.5));const c={id:id('CMP'),productoId:p.id,fecha:dayIso,cantidad:q,cantidad_restante:q,costo:r2(p.costo*(1+.06*progress)*(.97+rnd()*.06)),moneda:'DOP',proveedor:s.proveedores[p._sup].nombre};s.compras.push(c);lots.get(p.id).push(c);return c};
 const stockOf=p=>lots.get(p.id).reduce((a,c)=>a+c.cantidad_restante,0);
 const totalW=prods.reduce((a,p)=>a+p._w,0);
 const choose=()=>{let x=rnd()*totalW;for(const p of prods){x-=p._w;if(x<=0)return p}return prods[0]};
 const b2b=s.clientes.filter(c=>c.b2b),people=s.clientes.filter(c=>!c.b2b);
 const span=end-start.getTime();
 /* Campañas y anuncios: cada una cubre una ventana del historial; las ventas de esa ventana pueden atribuirse a un anuncio. */
 const CAMP=cfg.campaigns||[['Lanzamiento '+cfg.name,'Dar a conocer la marca',['Meta','Instagram']],['Temporada alta','Aumentar ventas de diciembre',['Google','Meta']],['Clientes frecuentes','Recompra de clientes actuales',['WhatsApp','Correo']]];
 const nC=CAMP.length;
 CAMP.forEach(([nombre,objetivo,plats],k)=>{const from=start.getTime()+span*k/nC,to=start.getTime()+span*(k+1)/nC;const c={id:id('MKT'),nombre,objetivo,estado:k===nC-1?'Activa':k===0?'Archivada':'Pausada',horas:20+Math.round(rnd()*60),notas:'Campaña de demostración',_from:iso(from),_to:iso(to),_ads:[]};s.campanas.push(c);plats.forEach((pl,j)=>{const a={id:id('ADS'),campanaId:c.id,nombre:nombre+' · '+pl+(j?' (variante)':''),estado:c.estado==='Activa'?'Activo':c.estado==='Pausada'?'Pausado':'Archivado',plataforma:pl,notas:'Anuncio de demostración'};s.anuncios.push(a);c._ads.push(a)})});
 const campAt=dayIso=>s.campanas.find(c=>dayIso>=c._from&&dayIso<=c._to);
 const RIDERS=['Mensajero Juan','Mensajero Pedro','Envío por agencia'];
 for(const p of prods)buy(p,iso(start.getTime()),0);
 for(let t=start.getTime();t<=end;t+=DAY){
  const dayIso=iso(t),d=new Date(t),wd=d.getDay(),progress=(t-start.getTime())/Math.max(span,1);
  const season=1+.12*Math.sin((d.getMonth()+1)/12*Math.PI*2)+(d.getMonth()===11?.35:0);
  const count=Math.round(cfg.daily*(1+cfg.growth*(progress-.5))*[.55,.9,.95,1,1.05,1.25,1.4][wd]*season*(.6+rnd()*.8));
  for(let k=0;k<count;k++){
   const lines=[],n=1+Math.floor(rnd()*rnd()*(cfg.lines+1));
   for(let j=0;j<n;j++){const p=choose();if(lines.some(l=>l.p===p))continue;lines.push({p,q:1+Math.floor(rnd()*rnd()*p._max)})}
   const det=[];
   for(const {p,q} of lines){
    if(stockOf(p)<q)buy(p,dayIso,progress);
    let need=q;const asignaciones=[];
    for(const lot of lots.get(p.id)){if(need<=0)break;const take=Math.min(lot.cantidad_restante,need);if(take<=0)continue;lot.cantidad_restante-=take;need-=take;asignaciones.push({loteId:lot.id,cantidad:take,costo:r2(take*lot.costo)})}
    const costoC=asignaciones.reduce((a,x)=>a+Math.round(x.costo*100),0);
    det.push({productoId:p.id,nombre:p.nombre,cantidad:q,precio:p.precio,neto:r2(q*p.precio),costo_fifo:costoC/100,asignaciones,precioLista:p.precio});
    if(stockOf(p)<=p.minStock&&rnd()<.7)buy(p,dayIso,progress);
   }
   if(!det.length)continue;
   const isB2B=b2b.length&&rnd()<cfg.clientShare*.6,client=isB2B?pick(b2b):(people.length&&rnd()<cfg.clientShare?pick(people):null);
   const totalC=det.reduce((a,x)=>a+Math.round(x.neto*100),0),total=totalC/100;
   const hour=wd===6?10+Math.floor(rnd()*7):8+Math.floor(rnd()*11);const ts=new Date(d.getFullYear(),d.getMonth(),d.getDate(),hour,Math.floor(rnd()*60)).toISOString();
   const vid=id('VNT');let pagos=[],metodo=rnd()<.5?'Efectivo':rnd()<.75?'Tarjeta':'Transferencia';
   if(isB2B&&rnd()<cfg.credit){
    metodo='Transferencia';
    const payDay=t+(10+Math.floor(rnd()*35))*DAY,old=end-t>60*DAY;
    if(payDay<=end&&(old?rnd()>cfg.overdue*.35:rnd()>cfg.overdue)){
     if(rnd()<.15){const half=Math.round(totalC/2);pagos.push({id:id('PAG'),fecha:iso(payDay),ts:new Date(payDay).toISOString(),monto:half/100,metodo});if(payDay+20*DAY<=end&&rnd()<.6)pagos.push({id:id('PAG'),fecha:iso(payDay+20*DAY),ts:new Date(payDay+20*DAY).toISOString(),monto:(totalC-half)/100,metodo})}
     else pagos.push({id:id('PAG'),fecha:iso(payDay),ts:new Date(payDay).toISOString(),monto:total,metodo});
    }
   }else pagos.push({id:id('PAG'),fecha:dayIso,ts,monto:total,metodo});
   const paidC=pagos.reduce((a,x)=>a+Math.round(x.monto*100),0);
   const estado=paidC>=totalC?'Pagada':paidC>0?'Parcialmente pagada':'Pendiente de cobro';
   const camp=campAt(dayIso),attr=camp&&rnd()<.22?camp:null,ad=attr?pick(attr._ads):null;
   const deliver=!!client&&rnd()<.3,dDay=t+(1+Math.floor(rnd()*3))*DAY,dIso=iso(dDay);
   const entrega=!deliver?{is_agendada:false,estado_entrega:'Entregada'}:{is_agendada:true,fecha_entrega:dIso,hora_entrega:pad(9+Math.floor(rnd()*8))+':00',repartidor:pick(RIDERS),prioridad:rnd()<.2?'Alta':'Normal',estado_entrega:dIso<endIso?'Entregada':dIso===endIso?(rnd()<.5?'En ruta':'Pendiente'):'Pendiente'};
   s.ventas.push({id:vid,fecha:dayIso,ts,clienteId:client?.id||'',cliente:client?.nombre||'',detalle:det,total,costo_fifo:det.reduce((a,x)=>a+Math.round(x.costo_fifo*100),0)/100,costoEnvio:0,cobrado:paidC/100,metodoPago:metodo,pagos,estado,campanaId:attr?.id||'',anuncioId:ad?.id||'',...entrega,demo:true});
   for(const x of det)for(const a of x.asignaciones)s.stockMovements.push({id:id('MOV'),fecha:dayIso,productoId:x.productoId,loteId:a.loteId,ventaId:vid,tipo:'Venta FIFO',cantidad:-a.cantidad,costo:a.costo});
  }
  /* Gastos: fijos el día 1 y el 15 (nómina en dos quincenas); variables a mitad de mes. */
  const dom=d.getDate();
  for(const [concepto,cat,monto] of cfg.expenses){
   const payroll=cat==='Nómina';
   if(payroll?(dom===1||dom===15):dom===(cat==='Marketing'||cat==='Comisiones'||cat==='Logística'?20:3)){
    const amount=r2((payroll?monto/2:monto)*(cat==='Marketing'||cat==='Comisiones'||cat==='Logística'?.8+rnd()*.4:1)*(1+.04*progress));
    const mc=cat==='Marketing'?campAt(dayIso):null,mad=mc?pick(mc._ads):null;
    s.egresos.push({id:id('EGR'),fecha:dayIso,concepto:payroll?concepto+(dom===1?' · 1.ª quincena':' · 2.ª quincena'):concepto,categoria_gasto:cat,monto:amount,notas:'Gasto de demostración',...(mc?{campanaId:mc.id,anuncioId:mad.id,concepto:concepto+' · '+mc.nombre}:{})});
   }
  }
  if(rnd()<.015)s.egresos.push({id:id('EGR'),fecha:dayIso,concepto:pick(['Reparación de aire acondicionado','Mantenimiento de equipos','Pintura del local']),categoria_gasto:'Mantenimiento',monto:r2(2500+rnd()*9000),notas:'Gasto de demostración'});
 }
 /* Capital, activos, préstamos, impuestos y dividendos (movimientos patrimoniales y financieros). */
 const fc=[],K=cfg.corp||{},startIso=iso(start.getTime()),mk=(fecha,tipo,monto,concepto,extra={})=>{if(fecha<=endIso)fc.push({id:id('FIN'),fecha,tipo,monto:r2(monto),concepto,moneda:'DOP',...extra})};
 const addM=(iso0,k)=>{const d0=new Date(iso0+'T12:00:00');d0.setMonth(d0.getMonth()+k);return iso(d0.getTime())};
 if(K.capital)mk(startIso,'aporte',K.capital,'Aporte inicial de los socios');
 for(const [concepto,monto,vida,clase,offset] of K.assets||[])mk(addM(startIso,offset||0).slice(0,8)+'05','activo',monto,concepto,{vidaUtilMeses:vida,clase});
 if(K.loan){const [monto,plazo,tasa,offset]=K.loan,f0=addM(startIso,offset||0).slice(0,8)+'02',loan={id:id('FIN'),fecha:f0,tipo:'prestamo',monto,concepto:'Préstamo bancario a '+plazo+' meses',vencimiento:addM(f0,plazo),moneda:'DOP'};if(f0<=endIso)fc.push(loan);let bal=monto;const cuota=r2(monto/plazo);for(let k=1;k<=plazo&&bal>0;k++){const fd=addM(f0,k).slice(0,8)+'25';const cap=k===plazo?bal:Math.min(bal,cuota);mk(fd,'interes',bal*tasa,'Intereses del préstamo');mk(fd,'amortizacion',cap,'Cuota de capital del préstamo',{prestamoId:loan.id});bal=r2(bal-cap);}}
 if(K.dividend){const [monto,every,after]=K.dividend;for(let k=after;k<=cfg.months;k+=every)mk(addM(startIso,k).slice(0,8)+'28','distribucion',monto,'Dividendo a los socios');}
 if(K.taxRate){/* Anticipo mensual del impuesto sobre la renta: % de lo cobrado el mes anterior. */const byMonth=new Map();for(const v of s.ventas)for(const p of v.pagos)byMonth.set(p.fecha.slice(0,7),(byMonth.get(p.fecha.slice(0,7))||0)+p.monto);for(const [m,v] of byMonth){const due=addM(m+'-15',1);if(v>0)mk(due,'impuesto',v*K.taxRate,'Anticipo del impuesto sobre la renta ('+m+')');}}
 s.finanzasCorp=fc.sort((a,b)=>a.fecha<b.fecha?-1:1);
 /* Bancos (Öken 21): nombres ficticios. Cobros no en efectivo → cuenta corriente; efectivo sin cuenta con
    depósitos mensuales; gastos de Marketing, Software y Comisiones → tarjeta (pagada cada mes desde la cuenta);
    movimientos de capital → cuenta corriente; ahorro y certificado se fondean con traspasos internos. */
 {
  const NAMES=['Banco Atlántico','Banco del Valle','Banca Cordillera','Banco Insular'];const i0=Math.floor(rnd()*NAMES.length);
  const num=()=>String(1000+Math.floor(rnd()*9000));
  const P=(tipo,nombre,extra={})=>({id:id('BKP'),tipo,nombre,numero:num(),saldoInicial:0,fechaInicial:startIso,limite:'',tasa:'',beneficio:'',vencimiento:'',prestamoRef:'',...extra});
  const chk=P('cuenta','Cuenta corriente'),card=P('tarjeta','Tarjeta empresarial',{beneficio:1.5}),sav=P('cuenta','Cuenta de ahorro');
  const tr=[],T=(fecha,o,d,monto,concepto)=>{if(fecha<=endIso&&monto>0)tr.push({id:id('TRF'),fecha,origenId:o,destinoId:d,monto:r2(monto),concepto})};
  const CARD=new Set(['Marketing','Software','Comisiones']),cardBy=new Map(),cashBy=new Map(),inBy=new Map();
  for(const v of s.ventas)for(const p of v.pagos||[]){const m=p.fecha.slice(0,7);if(p.metodo==='Efectivo')cashBy.set(m,(cashBy.get(m)||0)+p.monto);else{p.cuentaId=chk.id;inBy.set(m,(inBy.get(m)||0)+p.monto)}}
  for(const e of s.egresos){if(CARD.has(e.categoria_gasto)){e.cuentaId=card.id;const m=e.fecha.slice(0,7);cardBy.set(m,(cardBy.get(m)||0)+e.monto)}else e.cuentaId=chk.id}
  for(const m of s.finanzasCorp)m.cuentaId=chk.id;
  const monthsAll=[...new Set([...cashBy.keys(),...cardBy.keys(),...inBy.keys()])].sort();
  const maxCard=Math.max(0,...cardBy.values());card.limite=Math.max(50000,Math.ceil(maxCard*1.6/5000)*5000);
  for(const m of monthsAll){
   T(m+'-28','',chk.id,(cashBy.get(m)||0)*.85,'Depósito de efectivo');
   const nx=addM(m+'-10',1);T(nx,chk.id,card.id,cardBy.get(m)||0,'Pago de tarjeta '+m);
   T(m+'-20',chk.id,sav.id,Math.round((inBy.get(m)||0)*.04/100)*100,'Ahorro mensual');
  }
  const banksOut=[{id:id('BNK'),nombre:NAMES[i0],notas:'Banco de demostración',productos:[chk,card]},{id:id('BNK'),nombre:NAMES[(i0+1)%NAMES.length],notas:'Banco de demostración',productos:[sav]}];
  if(monthsAll.length>3){const f=addM(startIso,2).slice(0,8)+'05',amt=Math.round(((K.capital||200000)*.15)/1000)*1000;const cd=P('certificado','Certificado a 12 meses',{tasa:7.25,fechaInicial:f,vencimiento:addM(f,12)});T(f,chk.id,cd.id,amt,'Apertura de certificado');banksOut[1].productos.push(cd)}
  const loan=s.finanzasCorp.find(m=>m.tipo==='prestamo');
  if(loan&&K.loan)banksOut[0].productos.push(P('prestamo',loan.concepto,{prestamoRef:loan.id,tasa:K.loan[2]||'',fechaInicial:loan.fecha,vencimiento:loan.vencimiento||''}));
  s.bancos=banksOut;s.bancoTransferencias=tr.sort((a,b)=>a.fecha<b.fecha?-1:1);
 }
 /* Agenda: actividades con clientes en los últimos 45 días y los próximos 30. */
 s.agendaEventos=[];
 const ACT=[['Llamada','Llamar para confirmar el próximo pedido'],['Seguimiento','Seguimiento de cotización enviada'],['Reunión','Reunión para presentar nuevos productos'],['Cobro','Recordar factura pendiente'],['Visita','Visita al cliente para tomar pedido']];
 for(let k=-45;k<=30;k+=1+Math.floor(rnd()*3)){if(!s.clientes.length)break;const d0=end+k*DAY,c=pick(s.clientes),[tipo,titulo]=pick(ACT);s.agendaEventos.push({id:id('AGE'),tipo,fecha:iso(d0),hora:pad(9+Math.floor(rnd()*8))+':'+(rnd()<.5?'00':'30'),clienteId:c.id,contacto:c.contacto,telefono:c.telefono,titulo:titulo+' · '+c.nombre,estado:k<0?(rnd()<.85?'Completada':'Pendiente'):'Pendiente',notas:'Actividad de demostración',updatedAt:new Date(end).toISOString()});}
 if(s.clientes.length){const c=s.clientes[0];s.agendaEventos.push({id:id('AGE'),tipo:'Llamada',fecha:endIso,hora:'10:00',clienteId:c.id,contacto:c.contacto,telefono:c.telefono,titulo:'Llamada de hoy · '+c.nombre,estado:'Pendiente',notas:'Actividad de demostración',updatedAt:new Date(end).toISOString()});}
 /* Metas mensuales: objetivo cercano a lo vendido (algunos meses se cumplen y otros no), más el mes en curso y el siguiente. */
 const byM=new Map();for(const v of s.ventas){const m=v.fecha.slice(0,7),e=byM.get(m)||{t:0,u:0};e.t+=v.total;e.u+=v.detalle.reduce((a,x)=>a+x.cantidad,0);byM.set(m,e)}
 const months=[...byM.keys()].sort(),lastM=months[months.length-1];
 s.metas=months.map((m,i)=>{const e=byM.get(m),f=m===lastM?1.05:.9+rnd()*.25,prev=i?byM.get(months[i-1]):e;const base=m===lastM?prev.t:e.t;return{id:id('OBJ'),periodo:m,tipo:'global',objetivo:Math.max(1000,Math.round(base*f/1000)*1000),unidades:Math.round((m===lastM?prev.u:e.u)*f)}});
 if(lastM){const nx=addM(lastM+'-15',1).slice(0,7),e=byM.get(lastM);s.metas.push({id:id('OBJ'),periodo:nx,tipo:'global',objetivo:Math.round(e.t*1.15/1000)*1000||1000,unidades:Math.round(e.u*1.15)})}
 for(const c of s.campanas){delete c._from;delete c._to;delete c._ads}
 for(const p of prods){delete p._w;delete p._lot;delete p._max;delete p._sup}
 s.catalogo=prods;
 s.audit.unshift({id:id('AUD'),fecha:new Date().toISOString(),action:'Datos de demostración generados',type:'demo',ref:cfg.id,extra:''});
 return s;
}

/* ── Escritura en la base local de cada empresa ── */
function writeCompany(name,data){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(name);
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('database'))req.result.createObjectStore('database')};
  req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Base bloqueada'));
  req.onsuccess=()=>{const conn=req.result;
   if(!conn.objectStoreNames.contains('database')){conn.close();return reject(Error('Base sin almacén'))}
   const tx=conn.transaction('database','readwrite'),store=tx.objectStore('database'),g=store.get('main');
   g.onsuccess=()=>{store.put({...data,revision:(Number(g.result?.revision)||0)+1},'main')};
   tx.oncomplete=()=>{conn.close();resolve()};tx.onerror=tx.onabort=()=>{conn.close();reject(tx.error||Error('Escritura cancelada'))};
  };
 });
}
function overlay(){const el=document.createElement('div');el.className='oken-demo-loading';el.setAttribute('role','status');el.innerHTML='<div><strong>Preparando la demostración…</strong><span>Creando 8 empresas ficticias con ventas, compras, gastos, clientes, campañas, agenda, metas y finanzas.</span></div>';document.body.append(el);return el}

async function seedGroup(){
 const el=overlay();
 try{
  const endIso=(typeof today==='function'?today():iso(Date.now()));
  for(const c of COMPANIES){if(!c.products)continue;await writeCompany(choraDatabaseName(c.id),generate(c,endIso));await new Promise(r=>setTimeout(r,0))}
  localStorage.setItem(CHORA_KEY,JSON.stringify(registryDemo()));
  try{sessionStorage.setItem(CHORA_SESSION,'base')}catch(_){}
  localStorage.setItem(FLAG,endIso);
  location.reload();
 }catch(err){console.error('Demostración',err);el.remove();try{toast('No se pudo preparar la demostración: '+(err.message||err),true)}catch(_){}}
}
function boot(){
 try{if(localStorage.getItem(FLAG)||localStorage.getItem(OFF)==='off')return}catch(_){return}
 if(!('indexedDB' in window))return;
 /* Espera a que el motor termine de abrir su base para no competir con su primera escritura. */
 let tries=0;const wait=()=>{if((typeof state!=='undefined'&&state)||++tries>100)seedGroup();else setTimeout(wait,100)};wait();
}
window.OkenDemo={registry:registryDemo,generate,companies:COMPANIES.map(c=>c.id),reset(){localStorage.removeItem(FLAG);location.reload()}};
boot();
})();
