/* öken — ubicación comercial y analítica territorial. No modifica los registros históricos. */
const Territorio = (() => {
  const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLocaleLowerCase('es');
  const names = territoryShapes.map(f=>f.name).sort((a,b)=>a.localeCompare(b,'es'));
  const province = s => names.find(n=>norm(n)===norm(s)) || (norm(s)==='baoruco'?'Bahoruco':'');
  const cities = ['Santo Domingo Este','Santo Domingo Norte','Santo Domingo Oeste','Boca Chica','Los Alcarrizos','Pedro Brand','San Antonio de Guerra'];
  const detailed = p => ['Santo Domingo','Distrito Nacional'].includes(p);
  // Municipios por provincia (La Altagracia incluye además sus destinos comerciales).
  const municipios={'Azua':'Azua de Compostela,Estebanía,Guayabal,Las Charcas,Las Yayas de Viajama,Padre Las Casas,Peralta,Pueblo Viejo,Sabana Yegua,Tábara Arriba','Bahoruco':'Neiba,Galván,Los Ríos,Tamayo,Villa Jaragua','Barahona':'Barahona,Cabral,El Peñón,Enriquillo,Fundación,Jaquimeyes,La Ciénaga,Las Salinas,Paraíso,Polo,Vicente Noble','Dajabón':'Dajabón,El Pino,Loma de Cabrera,Partido,Restauración','Duarte':'San Francisco de Macorís,Arenoso,Castillo,Eugenio María de Hostos,Las Guáranas,Pimentel,Villa Riva','Elías Piña':'Comendador,Bánica,El Llano,Hondo Valle,Juan Santiago,Pedro Santana','El Seibo':'Santa Cruz del Seibo,Miches','Espaillat':'Moca,Cayetano Germosén,Gaspar Hernández,Jamao al Norte,San Víctor','Hato Mayor':'Hato Mayor del Rey,El Valle,Sabana de la Mar','Hermanas Mirabal':'Salcedo,Tenares,Villa Tapia','Independencia':'Jimaní,Cristóbal,Duvergé,La Descubierta,Mella,Postrer Río','La Altagracia':'Higüey,San Rafael del Yuma,Punta Cana,Bávaro,Verón,Cap Cana,Bayahíbe','La Romana':'La Romana,Guaymate,Villa Hermosa','La Vega':'La Vega,Constanza,Jarabacoa,Jima Abajo','María Trinidad Sánchez':'Nagua,Cabrera,El Factor,Río San Juan','Monseñor Nouel':'Bonao,Maimón,Piedra Blanca','Monte Cristi':'Monte Cristi,Castañuelas,Guayubín,Las Matas de Santa Cruz,Pepillo Salcedo,Villa Vásquez','Monte Plata':'Monte Plata,Bayaguana,Peralvillo,Sabana Grande de Boyá,Yamasá','Pedernales':'Pedernales,Oviedo','Peravia':'Baní,Matanzas,Nizao','Puerto Plata':'Puerto Plata,Altamira,Guananico,Imbert,Los Hidalgos,Luperón,Sosúa,Villa Isabela,Villa Montellano','Samaná':'Samaná,Las Terrenas,Sánchez','San Cristóbal':'San Cristóbal,Bajos de Haina,Cambita Garabitos,Los Cacaos,Sabana Grande de Palenque,San Gregorio de Nigua,Villa Altagracia,Yaguate','San José de Ocoa':'San José de Ocoa,Rancho Arriba,Sabana Larga','San Juan':'San Juan de la Maguana,Bohechío,El Cercado,Juan de Herrera,Las Matas de Farfán,Vallejuelo','San Pedro de Macorís':'San Pedro de Macorís,Consuelo,Guayacanes,Quisqueya,Ramón Santana,San José de Los Llanos','Sánchez Ramírez':'Cotuí,Cevicos,Fantino,La Mata','Santiago':'Santiago de los Caballeros,Baitoa,Bisonó (Navarrete),Jánico,Licey al Medio,Puñal,Sabana Iglesia,San José de las Matas,Tamboril,Villa González','Santiago Rodríguez':'San Ignacio de Sabaneta,Los Almácigos,Monción','Valverde':'Mao,Esperanza,Laguna Salada'};
  const municipiosDe = p => p==='Santo Domingo'?cities:p==='Distrito Nacional'?['Distrito Nacional']:(municipios[p]?.split(',')||[]);
  const clean = s => String(s ?? '').trim().replace(/\s+/g,' ').slice(0,100);
  function location(o={}){
    let p=province(o.provincia), c=clean(o.ciudad), s=clean(o.sector);
    if(p==='Santo Domingo' && norm(c)==='distrito nacional')p='Distrito Nacional';
    if(p==='Distrito Nacional')c='Distrito Nacional';
    if(p==='Santo Domingo') c=cities.find(x=>norm(x)===norm(c))||'';
    if(!detailed(p)){s='';c=p?municipiosDe(p).find(x=>norm(x)===norm(c))||c:'';}
    return {provincia:p,ciudad:c,sector:s};
  }
  // Puntos físicos de entrega. La ubicación se registra en la orden, nunca en el perfil.
  // Galería 360: gosantodomingo.travel/shopping-malls/ (Arroyo Hondo).
  // Megacentro: camaraprovinciasantodomingo.do/contacto/ (Los Mina Norte).
  // Sirena original: sb.gob.do/media/djlnsg3f/31-de-diciembre-2024.pdf (Urb. Italia, zona comercial San Isidro).
  // Olé: hiperole.com.do/registra-tus-puntos-xtra-ole-bases-de-la-promocion/ (Las Américas, zona Ciudad Juan Bosch).
  const pickupLocations=Object.freeze({
    'Galería 360':Object.freeze({provincia:'Distrito Nacional',ciudad:'Distrito Nacional',sector:'Arroyo Hondo'}),
    'Megacentro':Object.freeze({provincia:'Santo Domingo',ciudad:'Santo Domingo Este',sector:'Los Mina Norte'}),
    'Sirena San Isidro':Object.freeze({provincia:'Santo Domingo',ciudad:'Santo Domingo Este',sector:'San Isidro'}),
    'Olé de Ciudad Juan Bosch':Object.freeze({provincia:'Santo Domingo',ciudad:'Santo Domingo Este',sector:'Ciudad Juan Bosch'})
  });
  function pickupLocation(point){
    const propio=typeof puntosEntrega==='function'?puntosEntrega().find(p=>p.nombre===point):null;
    if(propio?.provincia)return location(propio);
    return Object.hasOwn(pickupLocations,point)?location(pickupLocations[point]):null;
  }
  const pickupPrevious={vent:null,'ter-sale':null};
  function currentPickup(prefix){
    if(prefix==='vent'&&($id('vent-envio')?.value!=='No'||$id('vent-punto-entrega')?.disabled))return null;
    return pickupLocation($id(prefix==='vent'?'vent-punto-entrega':'ter-sale-punto')?.value);
  }
  function lockPickupFields(prefix,locked){
    for(const name of ['provincia','ciudad-select','ciudad','sector']){
      const el=$id(prefix+'-'+name);if(el)el.disabled=locked||(name==='ciudad-select'&&$id(prefix+'-provincia')?.value==='Distrito Nacional');
    }
  }
  function pickupChanged(prefix='vent'){
    if(!$id(prefix+'-provincia'))return;
    const loc=currentPickup(prefix);
    if(loc){
      if(!pickupPrevious[prefix])pickupPrevious[prefix]=read(prefix);
      configure(prefix,loc);lockPickupFields(prefix,true);
    }else{
      if(pickupPrevious[prefix]){configure(prefix,pickupPrevious[prefix]);pickupPrevious[prefix]=null;}
      lockPickupFields(prefix,false);
    }
    if(prefix==='vent')updatePosStatus();
  }
  function saleLocation(v){
    if(Object.prototype.hasOwnProperty.call(v,'provincia'))return location(v);
    // Solo coincidencias exactas con antiguos destinos; no propagar el perfil actual hacia el pasado.
    const old=norm(v.lugarEnvio), p=province(old), c=cities.find(x=>norm(x)===old);
    if(p)return location({provincia:p});
    if(c)return location({provincia:'Santo Domingo',ciudad:c});
    if(old==='punta cana')return location({provincia:'La Altagracia',ciudad:'Punta Cana'});
    return location();
  }
  const label = loc => [loc.provincia,loc.ciudad!==loc.provincia?loc.ciudad:'',loc.sector].filter(Boolean).join(' · ')||'Sin ubicación';
  const complete = l => !!l.provincia && (!detailed(l.provincia)||!!(l.ciudad&&l.sector));
  function shipment(v){
    if(v.envio===true||v.envio==='Si'||v.envio==='Sí')return true;
    if(v.envio===false||v.envio==='No')return false;
    if(['Envio','Contraentrega'].includes(v.tipoEntrega))return true;
    if(['Pickup','Local'].includes(v.tipoEntrega))return false;
    return null;
  }
  function fields(prefix, data={}){
    const l=location(data), opts=names.map(n=>'<option '+(n===l.provincia?'selected ':'')+'value="'+esc(n)+'">'+esc(n)+'</option>').join('');
    return '<div class="ter-fields" data-ter-fields="'+prefix+'"><label>Provincia<select id="'+prefix+'-provincia" class="input-premium" onchange="Territorio.change(\''+prefix+'\')"><option value="">Sin informar</option>'+opts+'</select></label><label id="'+prefix+'-city-wrap">Municipio<select id="'+prefix+'-ciudad-select" class="input-premium" onchange="Territorio.edited(\''+prefix+'\')"></select><input id="'+prefix+'-ciudad" maxlength="100" class="input-premium" placeholder="Ej. Punta Cana" oninput="Territorio.edited(\''+prefix+'\')"></label><label id="'+prefix+'-sector-wrap">Sector<input id="'+prefix+'-sector" maxlength="100" class="input-premium" placeholder="Ej. San Isidro" value="'+esc(l.sector)+'" oninput="Territorio.edited(\''+prefix+'\')"></label></div>';
  }
  function read(prefix){
    const p=$id(prefix+'-provincia')?.value||'';
    return location({provincia:p,ciudad:$id(prefix+'-ciudad-select')?.value,sector:$id(prefix+'-sector')?.value});
  }
  function configure(prefix, l={}){
    const p=$id(prefix+'-provincia');if(!p)return;
    const v=location(l), sel=$id(prefix+'-ciudad-select'), inp=$id(prefix+'-ciudad'), sector=$id(prefix+'-sector');
    p.value=v.provincia;
    $id(prefix+'-city-wrap').hidden=!v.provincia;
    $id(prefix+'-sector-wrap').hidden=!detailed(v.provincia);
    sel.hidden=false;inp.hidden=true;
    const base=municipiosDe(v.provincia),options=v.ciudad&&!base.includes(v.ciudad)?[...base,v.ciudad]:base;
    sel.innerHTML='<option value="">Selecciona municipio</option>'+options.map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join('');
    sel.value=v.ciudad; inp.value='';sector.value=v.sector;
    sel.disabled=v.provincia==='Distrito Nacional';
  }
  function change(prefix){configure(prefix,{provincia:$id(prefix+'-provincia').value});edited(prefix);}
  // Lo que se eligió a mano en la venta se respeta si el cliente no tiene ubicación guardada.
  let aMano=false;
  function edited(prefix){if(prefix==='vent'){aMano=true;updatePosStatus();}}
  function selectedClient(){const id=$id('vent-cliente')?.value;return state.clientes.find(c=>c.id===id);}
  function updatePosStatus(){
    const c=selectedClient(), l=read('vent'), profile=location(c||{}), saved=complete(profile), same=JSON.stringify(l)===JSON.stringify(profile);
    const note=$id('vent-ter-note'), wrap=$id('vent-save-location-wrap');
    if(currentPickup('vent')){
      if(note)note.textContent='Ubicación del punto de entrega.';
      if(wrap)wrap.hidden=true;
      if($id('vent-save-location'))$id('vent-save-location').checked=false;
      return;
    }
    if(note)note.textContent=c?(saved&&same?'Ubicación del cliente registrada.':saved?'Ubicación de esta orden; el perfil no cambia.':'Completa la ubicación que falta en el perfil.'):'Ubicación de esta orden.';
    if(wrap){wrap.hidden=!c||same; if(!wrap.hidden&&saved)$id('vent-save-location').checked=false;}
  }
  function posClient(){
    const c=selectedClient();pickupPrevious.vent=null;
    const conserva=aMano&&businessTemplate!=='liquor'&&!location(c||{}).provincia&&read('vent').provincia;
    if(!conserva){configure('vent',c||{});aMano=false;}
    const chk=$id('vent-save-location');if(chk)chk.checked=!!c&&!complete(location(c));
    pickupChanged('vent');
  }
  function fromEnvio(){
    const yes=$id('vent-envio').value==='Si', t=$id('vent-tipo-entrega');
    if(t){if(!yes)t.value='Pickup';else if(t.value==='Pickup')t.value='Envio';}
    toggleEnvio();
  }
  function fromModalidad(){
    $id('vent-envio').value=$id('vent-tipo-entrega').value==='Pickup'?'No':'Si';
    toggleEnvio();
  }
  function resetPos(){aMano=false;if($id('vent-provincia'))$id('vent-provincia').value='';if($id('vent-envio'))$id('vent-envio').value='No';fromEnvio();posClient();}
  function validate(l, required){
    if(required&&!l.provincia)return 'Selecciona la provincia.';
    if(l.provincia==='Santo Domingo'&&!l.ciudad)return 'Selecciona la ciudad de Santo Domingo.';
    if(required&&detailed(l.provincia)&&!l.sector)return 'Indica el sector.';
    return '';
  }
  const num=n=>Number.isFinite(Number(n))?Number(n):0;
  const desktopMetrics={ingresos:'Ingresos',ganancia:'Ganancia territorial',cantidad:'Unidades',ventas:'Ventas',clientes:'Clientes'};
  // Identidad de cliente compartida por la analítica territorial y el resultado financiero.
  function clientKey(v){
    if(v.clienteId)return v.clienteId;
    if(v.cliente&&norm(v.cliente)!=='consumidor final'){
      const match=state.clientes.find(c=>norm(c.nombre)===norm(v.cliente));
      return match?.id||'legacy:'+norm(v.cliente);
    }
    return null;
  }
  // Costos territoriales de solo lectura: repartir por campaña y mes de venta confirmada.
  const cents=n=>Math.round(num(n)*100), date=x=>String(x.fecha||'').slice(0,10), month=x=>date(x).slice(0,7);
  function asignarCostos(records,entries,campaignOf,deliveryOf,categoryOf){
    const costs=new Map(records.map(v=>[v.id,{entrega:0,marketing:0}]));
    const linked=new Set(), cohorts=new Map(), budgets=new Map(), unassigned=[];
    const key=(v,c)=>JSON.stringify([month(v),c]);
    for(const v of records){
      const c=campaignOf(v,true);if(!c)continue;
      const k=key(v,c);if(!cohorts.has(k))cohorts.set(k,[]);cohorts.get(k).push(v);
    }
    for(const e of entries){
      const amount=cents(e.monto),category=categoryOf(e);
      if(category==='entrega'){
        if(e.ventaEnvio&&costs.has(e.ventaEnvio)){costs.get(e.ventaEnvio).entrega+=amount;linked.add(e.ventaEnvio);}
        else if(amount)unassigned.push({fecha:date(e),entrega:amount,marketing:0});
      }else if(category==='marketing'&&amount){
        const c=campaignOf(e,false),k=c?key(e,c):null;
        if(k&&cohorts.has(k))budgets.set(k,(budgets.get(k)||0)+amount);
        else unassigned.push({fecha:date(e),entrega:0,marketing:amount});
      }
    }
    for(const v of records)if(!linked.has(v.id))costs.get(v.id).entrega=cents(deliveryOf(v));
    for(const [k,total] of budgets){
      const vs=cohorts.get(k).slice().sort((a,b)=>String(a.id).localeCompare(String(b.id)));
      const base=Math.trunc(total/vs.length),rest=total-base*vs.length;
      vs.forEach((v,i)=>{costs.get(v.id).marketing+=base+(i<Math.abs(rest)?Math.sign(rest):0);});
    }
    return {costs,unassigned};
  }
  function modeloCostos(){
    const today=hoyISO(),records=(typeof ventasContables==='function'?ventasContables():state.ventas).filter(v=>!v.anulada&&date(v)&&date(v)<=today&&(!v.is_agendada||v.estado_entrega==='Entregada'));
    const entries=(typeof egresosResultadoEstadisticos==='function'?egresosResultadoEstadisticos():state.egresos||[]).filter(e=>!e.anulado&&date(e)&&date(e)<=today&&(typeof esEgresoResultado!=='function'||esEgresoResultado(e)));
    const camp=new Map(),ads=new Map();
    for(const c of state.campanas||[]){const id=String(c.id);camp.set(id,id);if(c.metaId)camp.set(String(c.metaId),id);}
    const campId=c=>c==null||c===''?null:camp.get(String(c))||String(c);
    for(const a of state.anuncios||[]){const c=campId(a.campanaId);if(c){ads.set(String(a.id),c);if(a.metaId)ads.set(String(a.metaId),c);}}
    const campaignOf=(x,isSale)=>{
      const v=isSale?(window.OkenAcq?.atribuirVista(x)||x):x;
      return ads.get(String(v.anuncioId||''))||campId(v.campanaId||v.metaCampana||v.metaLiquidacion?.campanaMeta);
    };
    const categoryOf=e=>{const c=categoriaEjecutiva(e);return e.ventaEnvio||c==='Gastos de logística'?'entrega':c==='Gastos de marketing'?'marketing':'';};
    return {records,...asignarCostos(records,entries,campaignOf,v=>window.EnvioInterno?.pagado(v)||0,categoryOf)};
  }
  function aggregate(records,costs=new Map()){
    const r={ingresos:0,ganancia:0,cantidad:0,clientes:0,costo:0,entrega:0,marketing:0,producto:0,envios:0,noEnvio:0,sinEnvio:0,ventas:0,anonimas:0,clientesSet:new Set()};
    let ingresos=0,costo=0,entrega=0,marketing=0,producto=0;
    for(const v of records){
      const total=cents(typeof ventaIngreso==='function'?ventaIngreso(v):v.total), fifo=cents(v.costo_fifo), item=costs.get(v.id);
      ingresos+=total;costo+=fifo;producto+=total-cents(v.costoEnvio);entrega+=item?.entrega??cents(window.EnvioInterno?.pagado(v));marketing+=item?.marketing??0;
      r.cantidad+=(v.detalle||[]).reduce((a,d)=>a+num(d.cantidad),0);r.ventas++;
      const e=shipment(v);if(e===true)r.envios++;else if(e===false)r.noEnvio++;else r.sinEnvio++;
      const customer=clientKey(v);if(customer!==null)r.clientesSet.add(customer);else r.anonimas++;
    }
    Object.assign(r,{ingresos:ingresos/100,costo:costo/100,entrega:entrega/100,marketing:marketing/100,producto:producto/100,ganancia:(ingresos-costo-entrega-marketing)/100});
    r.clientes=r.clientesSet.size;return r;
  }
  let metric='ingresos', selected='', delivery='ALL', localCity='', splitDelivery=false, showEmpty=false;
  const format=(m,n)=>['ingresos','ganancia','costo'].includes(m)?rd(n):new Intl.NumberFormat('es-DO',{maximumFractionDigits:0}).format(n);
  const pct=(a,b)=>b?new Intl.NumberFormat('es-DO',{style:'percent',maximumFractionDigits:1}).format(a/b):'—';
  const deliveryModes=[{v:true,key:'yes',label:'Con envío'},{v:false,key:'no',label:'Sin envío'},{v:null,key:'unknown',label:'Sin informar'}];
  const deliveryGroups=(records,costs)=>deliveryModes.map(m=>({...m,r:aggregate(records.filter(v=>shipment(v)===m.v),costs)}));
  const choose=p=>{if(selected!==p)localCity='';selected=p;render();};
  // A linear intensity scale computed only from observations in the active filter.
  const shades=['var(--obs-map-1,#e0e7ff)','var(--obs-map-2,#a5b4fc)','var(--obs-map-3,#818cf8)','var(--obs-map-4,#4f46e5)','var(--obs-map-5,#312e81)'];
  const losses=['#ffe4e6','#fda4af','#fb7185','#e11d48','#9f1239'];
  const band=(v,max)=>Math.max(0,Math.min(4,Math.ceil(5*Math.abs(v)/max)-1));
  function concentration(records,m){
    return {max:Math.max(0,...records.filter(x=>x.r.ventas).map(x=>x.r[m])),lossMax:Math.max(0,...records.filter(x=>x.r.ventas).map(x=>-x.r[m]))};
  }
  function paint(v,count,scale){
    if(!count)return 'var(--ter-no-sales)';
    if(v===0)return 'var(--ter-zero)';
    return v<0?losses[band(v,scale.lossMax||Math.abs(v))]:shades[band(v,scale.max||v)];
  }
  function intensity(v,scale){const max=v<0?scale.lossMax:scale.max;return max?Math.min(100,100*Math.abs(v)/max):0;}
  function localBreakdown(records,p,costs=new Map()){
    const cs=new Map();
    const addCity=(key,name)=>{if(!cs.has(key))cs.set(key,{key,n:name,records:[],groups:new Map()});return cs.get(key);};
    (p==='Distrito Nacional'?['Distrito Nacional']:cities).forEach(n=>addCity(norm(n),n));
    for(const v of records){
      const l=saleLocation(v), c=addCity(l.ciudad?norm(l.ciudad):'__unknown_city',l.ciudad||'Ciudad sin informar');
      c.records.push(v);const key=l.sector?norm(l.sector):'__unknown_sector';
      if(!c.groups.has(key))c.groups.set(key,{key,n:l.sector||'Sector sin informar',records:[]});
      c.groups.get(key).records.push(v);
    }
    return [...cs.values()].map(c=>({...c,r:aggregate(c.records,costs),sectors:[...c.groups.values()].map(v=>({...v,r:aggregate(v.records,costs)}))}));
  }

  // Solo nuevas demostraciones: ubicaciones sintéticas reproducibles, sin tocar datos personales ni demos guardadas.
  function seedDemo(){
    const demoLocs=[
      {provincia:'Santo Domingo',ciudad:'Santo Domingo Este',sector:'San Isidro'},
      {provincia:'Santo Domingo',ciudad:'Santo Domingo Este',sector:'Ciudad Juan Bosch'},
      {provincia:'Santo Domingo',ciudad:'Santo Domingo Norte',sector:'Villa Mella'},
      {provincia:'Distrito Nacional',sector:'Kennedy'},
      {provincia:'Distrito Nacional',sector:'Luperón'},
      {provincia:'Puerto Plata'}, {provincia:'Pedernales'}, {provincia:'Santiago'},
      {provincia:'La Altagracia',ciudad:'Punta Cana'}, {provincia:'San Pedro de Macorís'},
      ...names.filter(n=>!detailed(n)).map(provincia=>({provincia}))
    ];
    state.clientes.forEach((c,i)=>Object.assign(c,location(demoLocs[i%demoLocs.length])));
    state.ventas.forEach((v,i)=>{
      const client=state.clientes.find(c=>c.id===v.clienteId);
      const l=client?location(client):i%13===0?location():location(demoLocs[(i*7+3)%demoLocs.length]);
      Object.assign(v,l,{envio:shipment(v),lugarEnvio:l.provincia?label(l):''});
    });
  }
  function analisis(period=periodo,shipping=delivery){
    const {records,costs,unassigned}=modeloCostos();
    const inPeriod=x=>period==='ALL'||month(x)===period;
    const national=records.filter(inPeriod),rows=national.filter(v=>shipping==='ALL'||shipment(v)===(shipping==='Si'?true:shipping==='No'?false:null));
    const outside=unassigned.filter(inPeriod).reduce((r,e)=>({entrega:r.entrega+e.entrega,marketing:r.marketing+e.marketing}),{entrega:0,marketing:0});
    return {rows,costs,national:aggregate(national,costs),outside:{entrega:outside.entrega/100,marketing:outside.marketing/100}};
  }
  function render(){
    const host=$id('territorio-content');if(!host)return;
    const desktop=true, metrics=desktopMetrics;
    if(!Object.hasOwn(metrics,metric))metric='ingresos';
    const {rows,costs,national,outside}=analisis();const agregar=records=>aggregate(records,costs);
    const buckets=new Map(names.map(n=>[n,[]]));const unknown=[];
    rows.forEach(v=>{const p=saleLocation(v).provincia;(buckets.get(p)||unknown).push(v);});
    const all=agregar(rows), by=names.map(n=>({n,r:agregar(buckets.get(n))})), missing=agregar(unknown);
    const mapped=by.reduce((a,b)=>a+b.r.ventas,0), scale=concentration(by,metric);
    const allProvinces=by.slice().sort((a,b)=>Number(b.r.ventas>0)-Number(a.r.ventas>0)||b.r[metric]-a.r[metric]||a.n.localeCompare(b.n,'es'));
    const scoped=selected?(selected==='__unknown'?unknown:buckets.get(selected)||[]):rows;
    const local=selected&&detailed(selected)?localBreakdown(scoped,selected,costs):null;
    const selectedCity=local?.find(c=>c.key===localCity), detailScope=selectedCity?selectedCity.records:scoped, focus=agregar(detailScope);
    const kpiMetrics={ingresos:metrics.ingresos,ganancia:metrics.ganancia,cantidad:metrics.cantidad,ventas:desktop?'Ventas':'Pedidos',clientes:metrics.clientes};
    const gainClass=n=>n<0?'ter-negative':n>0?'ter-positive':'';
    const leaders=Object.keys(kpiMetrics).map(m=>'<div class="ter-kpi '+(m==='ganancia'?'ter-kpi-gain':'')+'"><span>'+kpiMetrics[m]+'</span><strong class="'+(m==='ganancia'?gainClass(focus[m]):'')+'">'+format(m,focus[m])+'</strong>'+(m==='ganancia'?'<small>Margen · '+pct(focus.ganancia,focus.ingresos)+'</small>':'')+'</div>').join('');
    const map=territoryShapes.map(f=>{const b=by.find(x=>x.n===f.name), r=b.r, text=f.name+' · '+metrics[metric]+': '+format(metric,r[metric]);return '<path d="'+f.path+'" fill="'+paint(r[metric],r.ventas,scale)+'" fill-rule="evenodd" data-prov="'+esc(f.name)+'" role="button" tabindex="0" aria-label="'+esc(text)+'" aria-pressed="'+(selected===f.name)+'" class="ter-province '+(selected===f.name?'is-selected':'')+'"><title>'+esc(text)+'</title></path>';}).join('');
    const cityRows=local?(selectedCity?selectedCity.sectors:local).slice().sort((a,b)=>Number(b.r.ventas>0)-Number(a.r.ventas>0)||b.r[metric]-a.r[metric]||a.n.localeCompare(b.n,'es')):[];
    const summaryModes=deliveryGroups(detailScope,costs).filter(m=>m.v!==null||m.r.ventas);
    const summaryRows=summaryModes.map(m=>'<div class="ter-delivery-row" data-shipping="'+m.key+'"><div><strong>'+m.label+'</strong><b>'+format('ingresos',m.r.ingresos)+'</b></div><span class="ter-delivery-track" aria-hidden="true"><i style="width:'+Math.max(0,Math.min(100,focus.ingresos?100*m.r.ingresos/focus.ingresos:0))+'%"></i></span><div><small>'+pct(m.r.ingresos,focus.ingresos)+' de ingresos</small><small>'+format('ventas',m.r.ventas)+(desktop?(m.r.ventas===1&&typeof businessTemplate!=='undefined'&&businessTemplate!=='liquor'?' venta · ':' ventas · '):' pedidos · ')+pct(m.r.ventas,focus.ventas)+'</small></div><div class="ter-mode-profit"><small>Ganancia</small><strong class="'+gainClass(m.r.ganancia)+'">'+rd(m.r.ganancia)+'</strong></div></div>').join('');
    const financialCells=r=>'<td>'+rd(r.ingresos)+'</td><td>'+rd(r.costo)+'</td><td>'+rd(r.entrega)+'</td><td>'+rd(r.marketing)+'</td><td class="ter-benefit '+gainClass(r.ganancia)+'">'+rd(r.ganancia)+'</td>';
    const rowCells=(r,base)=>financialCells(r)+'<td>'+format('cantidad',r.cantidad)+'</td><td>'+format('clientes',r.clientes)+'</td><td>'+pct(r.ganancia,r.ingresos)+'</td>'+((!desktop||splitDelivery)?'<td>'+(splitDelivery&&!base?'—':pct(r.ingresos,base))+'</td>':'');
    const detailRows=(name,records,r)=>splitDelivery?deliveryGroups(records,costs).filter(m=>m.v!==null||m.r.ventas).map((m,i)=>{
      return '<tr class="'+(i===0?'ter-split-start':'')+'"><td>'+name+'</td><td class="ter-mode-tag">'+(m.key==='yes'?'Sí':m.key==='no'?'No':m.label)+'</td>'+rowCells(m.r,r.ingresos)+'<td>'+format('cantidad',m.r.ventas)+'</td><td>'+(r.ventas?pct(m.r.ventas,r.ventas):'—')+'</td></tr>';
    }).join(''):'<tr><td>'+name+'</td>'+rowCells(r,local?focus.ingresos:all.ingresos)+(desktop?'<td>'+r.ventas+'</td><td>'+r.envios+'</td>':'<td>'+r.envios+' / '+r.ventas+'</td>')+'</tr>';
    const itemRow=(n,r)=>detailRows('<button type="button" class="ter-link" data-prov="'+esc(n)+'">'+esc(n==='__unknown'?'Sin ubicación':n)+'</button>',n==='__unknown'?unknown:buckets.get(n),r);
    const localRows=cityRows.filter(x=>showEmpty||x.r.ventas).map(x=>detailRows(selectedCity?esc(x.n):'<button type="button" class="ter-link" data-city="'+esc(x.key)+'">'+esc(x.n)+' ›</button>',x.records,x.r)).join('')||'<tr><td colspan="'+(splitDelivery?13:11)+'">Sin ventas para esta selección.</td></tr>';
    const detailGroups=new Map();
    if(selected&&selected!=='__unknown'&&!detailed(selected)&&scoped.some(v=>saleLocation(v).ciudad))scoped.forEach(v=>{const l=saleLocation(v), key=l.ciudad||'Destino sin informar';if(!detailGroups.has(key))detailGroups.set(key,[]);detailGroups.get(key).push(v);});
    const filtroEnvio=`<label>Envío <select id="ter-delivery" class="input-premium"><option value="ALL">Todos</option><option value="Si">Sí</option><option value="No">No</option><option value="unknown">Sin informar</option></select></label>`,vistaNacional=`<button type="button" class="secondary-action" id="ter-clear" ${selected?'':'disabled'}>Vista nacional</button>`,corregirUbicacion=`<button type="button" id="ter-fix" class="secondary-action" ${missing.ventas?'':'disabled'}>Corregir ubicación (${missing.ventas})</button>`;
    const scopeName=selected?(selected==='__unknown'?'Sin ubicación':selected)+(selectedCity?' › '+selectedCity.n:''):'República Dominicana';
    const hasInactive=local?cityRows.some(x=>!x.r.ventas):!selected&&allProvinces.some(x=>!x.r.ventas);
    const visibleProvinces=selected?[{n:selected,r:focus}]:allProvinces.filter(b=>showEmpty||b.r.ventas);
    const provinceRows=visibleProvinces.map(b=>itemRow(b.n,b.r)).join('')+(!selected&&missing.ventas?itemRow('__unknown',missing):'');
    const balanceScope=focus;
    const nacionalCompleto=!selected&&delivery==='ALL';
    const totalComercial=(cents(national.ganancia)-cents(outside.entrega)-cents(outside.marketing))/100;
    const reconciliation=`<div class="ter-reconciliation"><div><span>Costo FIFO</span><strong>${rd(balanceScope.costo)}</strong></div><div><span>Gastos de entrega</span><strong>${rd(balanceScope.entrega)}</strong></div><div><span>Marketing asignado</span><strong>${rd(balanceScope.marketing)}</strong></div></div>
    ${nacionalCompleto&&(outside.entrega||outside.marketing)?`<div class="ter-reconciliation-extra"><span>Entrega sin asignar <b>${rd(outside.entrega)}</b></span><span>Marketing sin asignar <b>${rd(outside.marketing)}</b></span><span>Ganancia comercial nacional <b>${rd(totalComercial)}</b></span></div>`:''}`;
    host.innerHTML=`<div class="ter-top ter-scope"><div><h2>${esc(scopeName)}</h2><p>${esc(periodo==='ALL'?'Histórico global':mesLabel(periodo))} · ${mapped} de ${rows.length} ${rows.length===1?'venta ubicada':'ventas ubicadas'}</p></div><div class="ter-controls">${filtroEnvio}${selected?vistaNacional:''}</div></div>
      <div class="ter-kpis">${leaders}</div>${reconciliation}
      <section class="ter-main"><div class="ter-map-panel"><div class="ter-panel-head"><h3>Distribución provincial</h3><div class="ter-metrics" aria-label="Métrica del mapa">${Object.entries(metrics).map(([k,l])=>'<button type="button" data-metric="'+k+'" aria-pressed="'+(metric===k)+'">'+l+'</button>').join('')}</div></div>
      <div class="ter-map" aria-label="Mapa interactivo de las 31 provincias y el Distrito Nacional"><svg viewBox="0 0 924 ${territoryMapHeight}" role="group" aria-label="Selecciona una provincia para ver sus resultados">${map}</svg></div>
      <div class="ter-map-foot"><span id="ter-map-hint" aria-live="polite">${selected&&selected!=='__unknown'?esc(selected)+(selectedCity?' › '+esc(selectedCity.n):'')+' · '+format(metric,focus[metric]):desktop&&selected==='__unknown'?'Sin ubicación · '+format(metric,focus[metric]):'Selecciona una provincia'}</span><span class="ter-scale" title="Cinco bandas de 20% del máximo de la métrica."><i></i> Menor a mayor · Máx. ${format(metric,scale.max)} · <b>Sin ventas</b>${scale.lossMax?'<span class="ter-loss-key">Pérdidas</span>':''}</span></div><a class="ter-credit" href="https://www.amcharts.com/svg-maps/dominican-republic/" target="_blank" rel="noopener noreferrer">Cartografía: amCharts</a></div>
      <aside class="ter-delivery-panel"><div class="ter-panel-head"><h3>Resultados por modalidad</h3></div><div class="ter-delivery-summary">${summaryRows}</div>${missing.ventas?`<button type="button" class="ter-unassigned" data-prov="__unknown"><span>Sin ubicación · ${missing.ventas} ventas</span><b>${format('ingresos',missing.ingresos)}</b></button>${corregirUbicacion}`:''}</aside></section>
      ${detailGroups.size?'<section class="ter-table-panel"><h3>'+ (detailed(selected)?'Ciudad y sector':selected==='La Altagracia'?'Destino comercial':'Municipio')+'</h3><div class="ter-table-scroll"><table><thead><tr><th>Ubicación</th><th>Ingresos</th><th>Costo FIFO</th><th>Entrega</th><th>Marketing</th><th>Ganancia</th><th>'+metrics.cantidad+'</th><th>Clientes</th><th>Envíos</th></tr></thead><tbody>'+[...detailGroups].sort((a,b)=>agregar(b[1]).ingresos-agregar(a[1]).ingresos).map(([k,arr])=>{const r=agregar(arr);return '<tr><td>'+esc(k)+'</td>'+financialCells(r)+'<td>'+r.cantidad+'</td><td>'+r.clientes+'</td><td>'+r.envios+'</td></tr>'}).join('')+'</tbody></table></div></section>':''}
      <section id="ter-prov-detail" class="ter-table-panel"><div class="ter-panel-head"><h3>${local?(selectedCity?'Sectores':'Ciudades'):selected?'Detalle de '+esc(scopeName):'Resultados por provincia'}</h3><div class="ter-detail-actions">${hasInactive?`<button type="button" class="secondary-action" id="ter-empty" aria-pressed="${showEmpty}">${showEmpty?'Ocultar sin ventas':'Mostrar sin ventas'}</button>`:''}<button type="button" class="secondary-action" id="ter-split" aria-pressed="${splitDelivery}">Desglosar por envío</button>${local?'<button type="button" class="secondary-action" id="ter-back-zone">'+(selectedCity?'Volver a ciudades':'Ver provincias')+'</button>':''}</div></div><div class="ter-table-scroll"><table><thead><tr><th>${local?(selectedCity?'Sector / barrio':'Ciudad'):'Provincia'}</th>${splitDelivery?'<th>Envío</th>':''}<th>Ingresos</th><th>Costo FIFO</th><th title="Pago al mensajero vinculado a la venta">Entrega</th><th title="Inversión de campaña distribuida entre ventas confirmadas del mes">Marketing</th><th>Ganancia</th><th>${metrics.cantidad}</th><th>Clientes</th><th>Margen</th>${splitDelivery?'<th title="Parte de los ingresos de este lugar que fue con envío o sin envío">% de ingresos del lugar</th><th>'+(desktop?'Ventas':'Pedidos')+'</th><th title="Parte de las ventas de este lugar que fue con envío o sin envío">% de '+(desktop?'ventas':'pedidos')+' del lugar</th>':(desktop?'<th>Ventas</th><th>Envíos</th>':'<th>Participación</th><th>Envíos / pedidos</th>')}</tr></thead><tbody>${local?localRows:provinceRows||'<tr><td colspan="'+(splitDelivery?13:11)+'">Sin ventas para esta selección.</td></tr>'}</tbody></table></div><details class="ter-method"><summary>Metodología de rentabilidad</summary><p class="ter-muted">Ganancia territorial = ingresos (incluye envío cobrado) − FIFO − gastos de entrega − marketing asignado. Marketing se reparte por igual entre ventas confirmadas de su campaña y mes; no se redistribuye al filtrar. Sin ventas vinculadas, queda sin asignar en el resumen nacional. Margen sobre ingresos. No incluye otros gastos operativos. ${splitDelivery?'Los porcentajes reparten cada lugar entre con envío (Sí) y sin envío (No): juntos suman 100%. Una raya indica que el lugar no tiene ventas.':desktop?'':'Participación sobre ingresos totales del filtro.'} ${desktop?'Clientes identificados, sin duplicados; pueden comprar en varias provincias.':'Clientes únicos identificados; pueden comprar en varias provincias.'}</p></details></section>`;
    const empty=$id('ter-empty');if(empty)empty.onclick=()=>{showEmpty=!showEmpty;render();$id('ter-empty')?.focus({preventScroll:true});};
    const fix=$id('ter-fix');if(fix)fix.onclick=()=>listMissing(unknown);
    $id('ter-delivery').value=delivery;
    $id('ter-delivery').onchange=e=>{delivery=e.target.value;render();};
    const clear=$id('ter-clear');if(clear)clear.onclick=()=>{selected='';localCity='';render();};
    $id('ter-split').onclick=()=>{splitDelivery=!splitDelivery;render();$id('ter-split')?.focus({preventScroll:true});};
    const detail=$id('ter-back-zone');if(detail)detail.onclick=()=>{if(localCity)localCity='';else selected='';render();$id('ter-prov-detail')?.scrollIntoView({block:'nearest'});};
    host.querySelectorAll('[data-city]').forEach(e=>e.onclick=()=>{localCity=e.dataset.city;render();$id('ter-prov-detail')?.scrollIntoView({block:'nearest'});});
    host.querySelectorAll('[data-metric]').forEach(e=>e.onclick=()=>{metric=e.dataset.metric;render();});
    host.querySelectorAll('[data-prov]').forEach(e=>{
      e.onclick=()=>{const p=e.dataset.prov;choose(p);if(e.tagName.toLowerCase()!=='path')$id('ter-prov-detail')?.scrollIntoView({block:'nearest'});};
      if(e.tagName.toLowerCase()==='path'){
        const hint=()=>{const b=by.find(x=>x.n===e.dataset.prov);$id('ter-map-hint').textContent=b.n+' · '+metrics[metric]+': '+format(metric,b.r[metric]);};
        e.onpointerenter=hint;e.onfocus=hint;e.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();const p=e.dataset.prov;choose(p);host.querySelector('path[data-prov="'+CSS.escape(p)+'"]')?.focus();}};
      }
    });
  }
  // Consulta móvil: comparte el mismo modelo de ventas, costos y prorrateo que la PC.
  const mv={province:'',city:'',shipping:'ALL',sort:'ingresos'};
  function renderMovil(host,period){
    if(!host)return;
    const {rows,costs,national,outside}=analisis(period,mv.shipping);
    const agregar=records=>aggregate(records,costs);
    const groups=new Map();
    for(const v of rows){const p=saleLocation(v).provincia||'__unknown';if(!groups.has(p))groups.set(p,[]);groups.get(p).push(v);}
    const scoped=mv.province?(groups.get(mv.province)||[]):rows;
    const cities=mv.province&&detailed(mv.province)?localBreakdown(scoped,mv.province,costs).filter(c=>c.r.ventas):[];
    const city=cities.find(c=>c.key===mv.city);if(mv.city&&!city)mv.city='';
    const focus=agregar(city?city.records:scoped);
    const scopeName=mv.province?(mv.province==='__unknown'?'Sin ubicación':mv.province)+(city?' › '+city.n:''):'República Dominicana';
    const profitClass=n=>n<0?'ter-negative':n>0?'ter-positive':'';
    const monetary=(label,n,cls='')=>'<div><span>'+label+'</span><strong class="'+cls+'">'+rd(n)+'</strong></div>';
    const counts=r=>r.ventas+' '+(r.ventas===1?'venta':'ventas')+' · '+r.cantidad+' '+(r.cantidad===1?'unidad':'unidades')+' · '+r.clientes+' '+(r.clientes===1?'cliente':'clientes');
    const costDetail=r=>'<div class="ter-mv-costs">'+monetary('Costo FIFO',r.costo)+monetary('Entrega',r.entrega)+monetary('Marketing asignado',r.marketing)+'</div>';
    const areaRows=city?city.sectors.map(c=>({...c,action:''})):mv.province?(cities.length?cities.map(c=>({...c,action:'data-ter-city="'+esc(c.key)+'"'})):mv.province!=='__unknown'&&scoped.some(v=>saleLocation(v).ciudad)?Array.from(scoped.reduce((m,v)=>{const k=saleLocation(v).ciudad||'Destino sin informar';if(!m.has(k))m.set(k,[]);m.get(k).push(v);return m;},new Map()),([n,rs])=>({n,r:agregar(rs),action:''})):[]):[...groups].map(([p,rs])=>({n:p==='__unknown'?'Sin ubicación':p,r:agregar(rs),action:'data-ter-province="'+esc(p)+'"'}));
    areaRows.sort((a,b)=>b.r[mv.sort]-a.r[mv.sort]||a.n.localeCompare(b.n,'es'));
    const areaRow=({n,r,action})=>'<article class="ter-mv-area"><button type="button" class="ter-mv-area-head" '+(action||'data-ter-expand aria-expanded="false"')+'><span><strong>'+esc(n)+'</strong><small>'+counts(r)+'</small></span><span><strong class="'+(mv.sort==='ganancia'?profitClass(r.ganancia):'')+'">'+format(mv.sort,r[mv.sort])+'</strong><small>Margen '+pct(r.ganancia,r.ingresos)+'</small></span><span aria-hidden="true" class="ter-mv-chevron">›</span></button><div class="ter-mv-area-detail" hidden>'+monetary('Ingresos',r.ingresos)+costDetail(r)+monetary('Ganancia',r.ganancia,profitClass(r.ganancia))+'</div></article>';
    const modes=deliveryGroups(city?city.records:scoped,costs).filter(m=>m.r.ventas);
    const outsideTotal=cents(outside.entrega)+cents(outside.marketing);
    const nationalGain=(cents(national.ganancia)-outsideTotal)/100;
    const MEDIDAS=[['ingresos','Ingresos'],['ganancia','Ganancia'],['ventas','Ventas'],['cantidad','Unidades']];
    const porProvincia=names.map(n=>({n,r:agregar(groups.get(n)||[])})),escala=concentration(porProvincia,mv.sort);
    const mapa='<svg viewBox="0 0 924 '+territoryMapHeight+'" role="group" aria-label="Mapa de ventas por provincia">'+territoryShapes.map(f=>{const x=porProvincia.find(y=>y.n===f.name),r=x?x.r:agregar([]),v=r[mv.sort],fuerza=r.ventas?Math.round(22+.78*intensity(v,escala)):0;
      return '<path d="'+f.path+'" fill-rule="evenodd" data-mapa="'+esc(f.name)+'" class="'+(mv.province===f.name?'on':'')+(v<0?' neg':'')+'" style="--f:'+fuerza+'%" aria-label="'+esc(f.name+': '+format(mv.sort,v))+'"/>';}).join('')+'</svg>';
    const total=areaRows.reduce((t,x)=>t+Math.max(0,x.r[mv.sort]),0),mayor=Math.max(1,...areaRows.map(x=>x.r[mv.sort]));
    const top=!mv.province?areaRows.filter(x=>x.n!=='Sin ubicación').slice(0,3).reduce((t,x)=>t+Math.max(0,x.r[mv.sort]),0):0;
    const fila=(x,i)=>{const parte=total?Math.max(0,x.r[mv.sort])/total:0;return areaRow(x).replace('<span><strong>','<i class="ter-mv-n">'+(i+1)+'</i><span><strong>').replace('</button>','<span class="ter-mv-bar" aria-hidden="true"><i style="width:'+Math.round(100*Math.max(0,x.r[mv.sort])/mayor)+'%"></i></span><em>'+pct(parte,1)+'</em></button>');};
    const chips=(nombre,lista,actual)=>'<div class="ter-mv-chips" role="group" aria-label="'+nombre+'">'+lista.map(([v,t])=>'<button type="button" data-ter-'+(nombre==='Medida'?'medida':'envio')+'="'+v+'" aria-pressed="'+(actual===v)+'">'+t+'</button>').join('')+'</div>';
    host.innerHTML='<section class="ter-mv-hero"><div class="ter-mv-scope"><strong>'+esc(scopeName)+'</strong>'+(mv.province?'<button type="button" data-ter-back>‹ '+(city?'Ciudades':'Provincias')+'</button>':'')+'</div>'+
        '<small>Ganancia territorial</small><b class="'+profitClass(focus.ganancia)+'">'+rd(focus.ganancia)+'</b>'+
        '<div class="ter-mv-finance"><div><span>Ingresos</span><strong>'+rd(focus.ingresos)+'</strong></div><div><span>Margen</span><strong>'+pct(focus.ganancia,focus.ingresos)+'</strong></div><div><span>Ventas</span><strong>'+focus.ventas+'</strong></div></div>'+
        '<div class="ter-mv-counts"><span>'+focus.cantidad+(focus.cantidad===1?' unidad':' unidades')+'</span><span>'+focus.clientes+(focus.clientes===1?' cliente':' clientes')+'</span></div></section>'+
      chips('Medida',MEDIDAS,mv.sort)+
      '<figure class="ter-mv-map">'+mapa+'<figcaption>Toca una provincia</figcaption></figure>'+
      chips('Envío',[['ALL','Todos'],['Si','Con envío'],['No','Sin envío'],['unknown','Sin informar']],mv.shipping)+
      (areaRows.length?'<section class="ter-mv-zones"><h3>'+(city?'Sectores':mv.province?(mv.province==='La Altagracia'?'Destinos':detailed(mv.province)?'Ciudades':'Municipios'):'Provincias con ventas')+'</h3>'+(top&&total&&areaRows.length>3?'<p class="ter-mv-insight">Las 3 primeras suman <strong>'+pct(top,total)+'</strong> de '+MEDIDAS.find(m=>m[0]===mv.sort)[1].toLowerCase()+'.</p>':'')+areaRows.map(fila).join('')+'</section>':(!focus.ventas?'<p class="ter-muted">Sin ventas confirmadas para esta selección.</p>':''))+
      '<details class="ter-mv-panel"><summary>Desglose de costos</summary>'+costDetail(focus)+'</details>'+
      (!mv.province&&mv.shipping==='ALL'&&outsideTotal!==0?'<details class="ter-mv-panel"><summary>Costos sin asignar</summary>'+monetary('Entrega',outside.entrega)+monetary('Marketing',outside.marketing)+monetary('Ganancia comercial nacional',nationalGain,profitClass(nationalGain))+'</details>':'')+
      '<details class="ter-mv-panel"><summary>Resultados por modalidad</summary>'+(modes.length?modes.map(m=>'<div class="ter-mv-mode"><strong>'+m.label+' · '+m.r.ventas+' ventas</strong>'+monetary('Ingresos',m.r.ingresos)+monetary('Ganancia',m.r.ganancia,profitClass(m.r.ganancia))+'</div>').join(''):'<p class="ter-muted">Sin ventas.</p>')+'</details>'+
      '<details class="ter-mv-method"><summary>Metodología</summary><p class="ter-muted">Ingresos menos FIFO, entrega y marketing asignado. El marketing se distribuye entre las ventas confirmadas de la misma campaña y mes, sin cambiar al filtrar. No incluye otros gastos operativos.</p></details>';
    const redraw=()=>{const m=host.closest('main'),y=m?.scrollTop;renderMovil(host,period);if(m)m.scrollTop=y;},arriba=()=>{const m=host.closest('main');if(m)m.scrollTop=0;};
    host.querySelectorAll('[data-ter-medida]').forEach(e=>e.onclick=()=>{mv.sort=e.dataset.terMedida;redraw();});
    host.querySelectorAll('[data-ter-envio]').forEach(e=>e.onclick=()=>{mv.shipping=e.dataset.terEnvio;redraw();});
    host.querySelector('[data-ter-back]')?.addEventListener('click',()=>{if(mv.city)mv.city='';else mv.province='';redraw();});
    host.querySelectorAll('[data-mapa]').forEach(e=>e.onclick=()=>{const n=e.dataset.mapa;mv.province=mv.province===n?'':n;mv.city='';redraw();});
    host.querySelectorAll('[data-ter-province]').forEach(e=>e.onclick=()=>{mv.province=e.dataset.terProvince;mv.city='';redraw();arriba();});
    host.querySelectorAll('[data-ter-city]').forEach(e=>e.onclick=()=>{mv.city=e.dataset.terCity;redraw();arriba();});
    host.querySelectorAll('[data-ter-expand]').forEach(e=>e.onclick=()=>{const detail=e.nextElementSibling;detail.hidden=!detail.hidden;e.setAttribute('aria-expanded',String(!detail.hidden));});
  }
  function listMissing(rows){
    const sorted=[...rows].sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
    abrirModal('Ventas sin provincia · '+sorted.length,`<p class="text-sm text-slate-500 mb-3">Corrige la ubicación de cada orden utilizando solo datos confirmados. No modifica los importes ni la ubicación del cliente.</p><div class="overflow-auto max-h-[60vh]"><table class="w-full refine-table text-left"><thead><tr><th>Fecha / orden</th><th>Cliente</th><th>Ingreso</th><th>Acción</th></tr></thead><tbody>${sorted.map(v=>`<tr><td>${esc(String(v.fecha).slice(0,10).split('-').reverse().join('/'))}<br><small>${esc(v.id)}</small></td><td>${esc(v.cliente||'Consumidor final')}</td><td>${format('ingresos',v.total)}</td><td><button type="button" class="secondary-action" data-id="${esc(v.id)}" onclick="Territorio.editSale(this.dataset.id)">Editar</button></td></tr>`).join('')}</tbody></table></div>`,'max-w-3xl');
  }
  function editSale(id){
    const v=state.ventas.find(x=>x.id===id);if(!v)return;
    const pickup=typeof patrimonioEscritorio==='function'&&patrimonioEscritorio()&&shipment(v)===false&&typeof puntoEntregaOpciones==='function';
    const punto=pickup?`<label class="block text-xs font-bold text-slate-500">Punto de entrega<select id="ter-sale-punto" class="input-premium" onchange="Territorio.pickupChanged('ter-sale')" ${puntoEntregaValido(v.puntoEntrega)?'required':''}>${puntoEntregaOpciones(v.puntoEntrega||'','Sin informar')}</select></label>`:'';
    abrirModal('Ubicación de la orden', '<form class="space-y-4" onsubmit="Territorio.saveSale(event)"><input id="ter-sale-id" type="hidden" value="'+esc(id)+'">'+punto+fields('ter-sale',saleLocation(v))+'<p class="ter-muted">Solo actualiza la ubicación de esta orden. No modifica el cliente, el inventario ni los importes.</p><button class="'+BTN_DARK+' w-full" type="submit">Guardar ubicación</button></form>','max-w-xl');
    pickupPrevious['ter-sale']=null;configure('ter-sale',saleLocation(v));
    pickupChanged('ter-sale');
  }
  function saveSale(e){const respaldoOperacion=JSON.stringify(state);
    e.preventDefault();const v=state.ventas.find(x=>x.id===$id('ter-sale-id').value);if(!v)return;
    const punto=$id('ter-sale-punto')?.value;if(punto&&((punto!==v.puntoEntrega&&!puntoEntregaValido(punto))||shipment(v)!==false))return showToast('Selecciona un punto de entrega válido.','error');
    const l=(punto&&pickupLocation(punto))||read('ter-sale'), error=validate(l,false);if(error)return showToast(error,'error');
    Object.assign(v,l);if(punto)v.puntoEntrega=punto;if(!persistir()){state=JSON.parse(respaldoOperacion);return false;}cerrarModal();renderAll();showToast('Ubicación de orden actualizada.');
  }
  window.addEventListener('oken-finanzas-actualizadas',()=>{if($id('view-territorio')?.classList.contains('active'))render();});
  window.addEventListener('oken-acq-origin',()=>{if($id('view-territorio')?.classList.contains('active'))render();});
  return {analisis,asignarCostos,renderMovil,seleccion:()=>({metric,delivery,selected}),names,concentration,paint,intensity,localBreakdown,seedDemo,location,pickupLocation,pickupChanged,saleLocation,label,complete,shipment,fields,configure,read,change,edited,selectedClient,posClient,fromEnvio,fromModalidad,resetPos,validate,render,aggregate,clientKey,editSale,saveSale};
})();
function renderTerritorio(){Territorio.render();}
