/* öken — ubicación comercial y analítica territorial. No modifica los registros históricos. */
const Territorio = (() => {
  const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLocaleLowerCase('es');
  const names = territoryShapes.map(f=>f.name).sort((a,b)=>a.localeCompare(b,'es'));
  const province = s => names.find(n=>norm(n)===norm(s)) || (norm(s)==='baoruco'?'Bahoruco':'');
  const cities = ['Santo Domingo Este','Santo Domingo Norte','Santo Domingo Oeste','Boca Chica','Los Alcarrizos','Pedro Brand','San Antonio de Guerra'];
  const detailed = p => ['Santo Domingo','Distrito Nacional'].includes(p);
  const clean = s => String(s ?? '').trim().replace(/\s+/g,' ').slice(0,100);
  function location(o={}){
    let p=province(o.provincia), c=clean(o.ciudad), s=clean(o.sector);
    if(p==='Santo Domingo' && norm(c)==='distrito nacional')p='Distrito Nacional';
    if(p==='Distrito Nacional')c='Distrito Nacional';
    if(p==='Santo Domingo') c=cities.find(x=>norm(x)===norm(c))||'';
    if(!detailed(p)){s='';c=p==='La Altagracia'?clean(c):'';}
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
    return '<div class="ter-fields" data-ter-fields="'+prefix+'"><label>Provincia<select id="'+prefix+'-provincia" class="input-premium" onchange="Territorio.change(\''+prefix+'\')"><option value="">Sin informar</option>'+opts+'</select></label><label id="'+prefix+'-city-wrap">Ciudad<select id="'+prefix+'-ciudad-select" class="input-premium" onchange="Territorio.edited(\''+prefix+'\')"></select><input id="'+prefix+'-ciudad" maxlength="100" class="input-premium" placeholder="Ej. Punta Cana" oninput="Territorio.edited(\''+prefix+'\')"></label><label id="'+prefix+'-sector-wrap">Sector<input id="'+prefix+'-sector" maxlength="100" class="input-premium" placeholder="Ej. San Isidro" value="'+esc(l.sector)+'" oninput="Territorio.edited(\''+prefix+'\')"></label></div>';
  }
  function read(prefix){
    const p=$id(prefix+'-provincia')?.value||'';
    return location({provincia:p,ciudad:detailed(p)?$id(prefix+'-ciudad-select')?.value:$id(prefix+'-ciudad')?.value,sector:$id(prefix+'-sector')?.value});
  }
  function configure(prefix, l={}){
    const p=$id(prefix+'-provincia');if(!p)return;
    const v=location(l), sel=$id(prefix+'-ciudad-select'), inp=$id(prefix+'-ciudad'), sector=$id(prefix+'-sector');
    p.value=v.provincia;
    $id(prefix+'-city-wrap').hidden=!(detailed(v.provincia)||v.provincia==='La Altagracia');
    $id(prefix+'-sector-wrap').hidden=!detailed(v.provincia);
    sel.hidden=!detailed(v.provincia);inp.hidden=v.provincia!=='La Altagracia';
    const options=v.provincia==='Distrito Nacional'?['Distrito Nacional']:cities;
    sel.innerHTML='<option value="">Selecciona ciudad</option>'+options.map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join('');
    sel.value=v.ciudad; inp.value=v.provincia==='La Altagracia'?v.ciudad:'';sector.value=v.sector;
    sel.disabled=v.provincia==='Distrito Nacional';
  }
  function change(prefix){configure(prefix,{provincia:$id(prefix+'-provincia').value});edited(prefix);}
  function edited(prefix){if(prefix==='vent')updatePosStatus();}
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
    const c=selectedClient();pickupPrevious.vent=null;configure('vent',c||{});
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
  function resetPos(){if($id('vent-envio'))$id('vent-envio').value='No';fromEnvio();posClient();}
  function validate(l, required){
    if(required&&!l.provincia)return 'Selecciona la provincia.';
    if(l.provincia==='Santo Domingo'&&!l.ciudad)return 'Selecciona la ciudad de Santo Domingo.';
    if(required&&detailed(l.provincia)&&!l.sector)return 'Indica el sector.';
    return '';
  }
  const num=n=>Number.isFinite(Number(n))?Number(n):0;
  const mobileMetrics={ingresos:'Ingresos',ganancia:'Ganancia territorial',cantidad:'Cantidad',clientes:'Clientes únicos'};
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
  let metric='ingresos', selected='', delivery='ALL', localCity='', splitDelivery=false;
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
  function analisis(){
    const {records,costs,unassigned}=modeloCostos();
    const inPeriod=x=>periodo==='ALL'||month(x)===periodo;
    const national=records.filter(inPeriod),rows=national.filter(v=>delivery==='ALL'||shipment(v)===(delivery==='Si'?true:delivery==='No'?false:null));
    const outside=unassigned.filter(inPeriod).reduce((r,e)=>({entrega:r.entrega+e.entrega,marketing:r.marketing+e.marketing}),{entrega:0,marketing:0});
    return {rows,costs,national:aggregate(national,costs),outside:{entrega:outside.entrega/100,marketing:outside.marketing/100}};
  }
  function render(){
    const host=$id('territorio-content');if(!host)return;
    const desktop=matchMedia('(min-width:1px)').matches, metrics=desktop?desktopMetrics:mobileMetrics;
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
    const leaders=Object.keys(kpiMetrics).map(m=>{
      const candidate=by.filter(b=>b.r.ventas&&(m!=='clientes'||b.r.clientes>0)).sort((a,b)=>b.r[m]-a.r[m]||a.n.localeCompare(b.n,'es'))[0];
      const tied=candidate&&by.filter(b=>b.r.ventas&&(m!=='clientes'||b.r.clientes>0)&&b.r[m]===candidate.r[m]).length;
      return '<div class="ter-kpi"><span>'+kpiMetrics[m]+'</span><strong>'+format(m,focus[m])+'</strong><small>'+(!candidate?'Sin líder provincial':'Líder nacional: '+esc(candidate.n)+(tied>1?' · '+tied+' empatadas':'')+' · '+format(m,candidate.r[m]))+'</small></div>';
    }).join('');
    const map=territoryShapes.map(f=>{const b=by.find(x=>x.n===f.name), r=b.r, text=f.name+' · '+metrics[metric]+': '+format(metric,r[metric]);return '<path d="'+f.path+'" fill="'+paint(r[metric],r.ventas,scale)+'" fill-rule="evenodd" data-prov="'+esc(f.name)+'" role="button" tabindex="0" aria-label="'+esc(text)+'" aria-pressed="'+(selected===f.name)+'" class="ter-province '+(selected===f.name?'is-selected':'')+'"><title>'+esc(text)+'</title></path>';}).join('');
    const cityRows=local?(selectedCity?selectedCity.sectors:local).slice().sort((a,b)=>Number(b.r.ventas>0)-Number(a.r.ventas>0)||b.r[metric]-a.r[metric]||a.n.localeCompare(b.n,'es')):[];
    const summaryModes=deliveryGroups(detailScope,costs).filter(m=>m.v!==null||m.r.ventas);
    const summaryRows=summaryModes.map(m=>'<div class="ter-delivery-row" data-shipping="'+m.key+'"><div><strong>'+m.label+'</strong><b>'+format('ingresos',m.r.ingresos)+'</b></div><span class="ter-delivery-track" aria-hidden="true"><i style="width:'+Math.max(0,Math.min(100,focus.ingresos?100*m.r.ingresos/focus.ingresos:0))+'%"></i></span><div><small>'+pct(m.r.ingresos,focus.ingresos)+' de ingresos</small><small>'+format('ventas',m.r.ventas)+(desktop?(m.r.ventas===1&&typeof businessTemplate!=='undefined'&&businessTemplate!=='liquor'?' venta · ':' ventas · '):' pedidos · ')+pct(m.r.ventas,focus.ventas)+'</small></div></div>').join('');
    const financialCells=r=>'<td>'+rd(r.ingresos)+'</td><td>'+rd(r.costo)+'</td><td>'+rd(r.entrega)+'</td><td>'+rd(r.marketing)+'</td><td class="ter-benefit">'+rd(r.ganancia)+'</td>';
    const rowCells=(r,base)=>financialCells(r)+'<td>'+format('cantidad',r.cantidad)+'</td><td>'+format('clientes',r.clientes)+'</td><td>'+pct(r.ganancia,r.ingresos)+'</td>'+((!desktop||splitDelivery)?'<td>'+(splitDelivery&&!base?'—':pct(r.ingresos,base))+'</td>':'');
    const detailRows=(name,records,r)=>splitDelivery?deliveryGroups(records,costs).filter(m=>m.v!==null||m.r.ventas).map((m,i)=>{
      return '<tr class="'+(i===0?'ter-split-start':'')+'"><td>'+name+'</td><td class="ter-mode-tag">'+(m.key==='yes'?'Sí':m.key==='no'?'No':m.label)+'</td>'+rowCells(m.r,r.ingresos)+'<td>'+format('cantidad',m.r.ventas)+'</td><td>'+(r.ventas?pct(m.r.ventas,r.ventas):'—')+'</td></tr>';
    }).join(''):'<tr><td>'+name+'</td>'+rowCells(r,local?focus.ingresos:all.ingresos)+(desktop?'<td>'+r.ventas+'</td><td>'+r.envios+'</td>':'<td>'+r.envios+' / '+r.ventas+'</td>')+'</tr>';
    const itemRow=(n,r)=>detailRows('<button type="button" class="ter-link" data-prov="'+esc(n)+'">'+esc(n==='__unknown'?'Sin ubicación':n)+'</button>',n==='__unknown'?unknown:buckets.get(n),r);
    const localRows=cityRows.map(x=>detailRows(selectedCity?esc(x.n):'<button type="button" class="ter-link" data-city="'+esc(x.key)+'">'+esc(x.n)+' ›</button>',x.records,x.r)).join('')||'<tr><td colspan="'+(splitDelivery?13:11)+'">Sin ventas para esta selección.</td></tr>';
    const detailGroups=new Map();
    if(selected==='La Altagracia')scoped.forEach(v=>{const l=saleLocation(v), key=l.ciudad||'Destino sin informar';if(!detailGroups.has(key))detailGroups.set(key,[]);detailGroups.get(key).push(v);});
    const filtroEnvio=`<label>Envío <select id="ter-delivery" class="input-premium"><option value="ALL">Todos</option><option value="Si">Sí</option><option value="No">No</option><option value="unknown">Sin informar</option></select></label>`,vistaNacional=`<button type="button" class="secondary-action" id="ter-clear" ${selected?'':'disabled'}>Vista nacional</button>`,corregirUbicacion=`<button type="button" id="ter-fix" class="secondary-action" ${missing.ventas?'':'disabled'}>Corregir ubicación (${missing.ventas})</button>`;
    const cabeceraMovil=desktop?'':`<div class="ter-top"><div><h2>${selected?esc(selected==='__unknown'?'Sin ubicación':selected):'República Dominicana'}</h2><p>${esc(periodo==='ALL'?'Histórico global':mesLabel(periodo))} · ${selected?'Selección provincial':'Alcance nacional'} · ${rows.length} ventas del filtro</p></div><div class="ter-controls">${filtroEnvio}${vistaNacional}</div></div>
      <div class="ter-coverage" aria-label="Cobertura territorial"><div><small>Ventas con provincia · ${mapped} de ${rows.length}</small><strong>${pct(mapped,rows.length)} asignadas</strong><div class="ter-coverage-track"><i style="width:${rows.length?100*mapped/rows.length:0}%"></i></div></div><div><small>Ingresos con provincia · ${format('ingresos',all.ingresos-missing.ingresos)}</small><strong>${pct(all.ingresos-missing.ingresos,all.ingresos)} de ingresos</strong><div class="ter-coverage-track"><i style="width:${all.ingresos?Math.max(0,Math.min(100,100*(all.ingresos-missing.ingresos)/all.ingresos)):0}%"></i></div></div>${corregirUbicacion}<p class="ter-muted">${missing.ventas} ventas sin provincia · ${format('ingresos',missing.ingresos)} sin asignar. Los líderes nacionales comparan únicamente las ventas ubicadas, dentro del período y filtro de envío.</p></div>`;
    const balanceScope=focus;
    const nacionalCompleto=!selected&&delivery==='ALL';
    const totalComercial=(cents(national.ganancia)-cents(outside.entrega)-cents(outside.marketing))/100;
    const reconciliation=`<div class="ter-reconciliation"><div><span>Costo FIFO</span><strong>${rd(balanceScope.costo)}</strong></div><div><span>Gastos de entrega</span><strong>${rd(balanceScope.entrega)}</strong></div><div><span>Marketing asignado</span><strong>${rd(balanceScope.marketing)}</strong></div></div>
    ${nacionalCompleto?`<div class="ter-reconciliation-extra"><span>Entrega sin asignar <b>${rd(outside.entrega)}</b></span><span>Marketing sin asignar <b>${rd(outside.marketing)}</b></span><span>Ganancia comercial nacional <b>${rd(totalComercial)}</b></span></div>`:''}`;
    host.innerHTML=`${cabeceraMovil}
      <div class="ter-kpis">${leaders}</div>${reconciliation}
      <section class="ter-main"><div class="ter-map-panel"><div class="ter-panel-head"><h3>Distribución provincial</h3><div class="ter-metrics" aria-label="Métrica del mapa">${Object.entries(metrics).map(([k,l])=>'<button type="button" data-metric="'+k+'" aria-pressed="'+(metric===k)+'">'+l+'</button>').join('')}</div></div>
      <div class="ter-map" aria-label="Mapa interactivo de las 31 provincias y el Distrito Nacional"><svg viewBox="0 0 924 ${territoryMapHeight}" role="group" aria-label="Selecciona una provincia para ver sus resultados">${map}</svg></div>
      <div class="ter-map-foot"><span id="ter-map-hint" aria-live="polite">${selected&&selected!=='__unknown'?esc(selected)+(selectedCity?' › '+esc(selectedCity.n):'')+' · '+format(metric,focus[metric]):desktop&&selected==='__unknown'?'Sin ubicación · '+format(metric,focus[metric]):'Selecciona una provincia'}</span>${desktop&&selected?vistaNacional:''}<span class="ter-scale" title="Cinco bandas de 20% del máximo de la métrica."><i></i> Menor a mayor · Máx. ${format(metric,scale.max)} · <b>Sin ventas</b>${scale.lossMax?'<span class="ter-loss-key">Pérdidas</span>':''}</span></div><a class="ter-credit" href="https://www.amcharts.com/svg-maps/dominican-republic/" target="_blank" rel="noopener noreferrer">Cartografía: amCharts</a></div>
      <aside class="ter-delivery-panel"><div class="ter-panel-head"><h3>Distribución de ingresos por envío</h3>${desktop?`<div class="ter-controls">${filtroEnvio}</div>`:''}</div><div class="ter-delivery-summary">${summaryRows}</div><button type="button" class="ter-unassigned" data-prov="__unknown"><span>Sin ubicación · ${missing.ventas} ${missing.ventas===1&&typeof businessTemplate!=='undefined'&&businessTemplate!=='liquor'?'venta':'ventas'}</span><b>${format('ingresos',missing.ingresos)}</b></button>${desktop&&missing.ventas?corregirUbicacion:''}</aside></section>
      ${detailGroups.size?'<section class="ter-table-panel"><h3>'+ (selected==='La Altagracia'?'Destino comercial':'Ciudad y sector')+'</h3><div class="ter-table-scroll"><table><thead><tr><th>Ubicación</th><th>Ingresos</th><th>Costo FIFO</th><th>Entrega</th><th>Marketing</th><th>Ganancia</th><th>'+metrics.cantidad+'</th><th>Clientes</th><th>Envíos</th></tr></thead><tbody>'+[...detailGroups].sort((a,b)=>agregar(b[1]).ingresos-agregar(a[1]).ingresos).map(([k,arr])=>{const r=agregar(arr);return '<tr><td>'+esc(k)+'</td>'+financialCells(r)+'<td>'+r.cantidad+'</td><td>'+r.clientes+'</td><td>'+r.envios+'</td></tr>'}).join('')+'</tbody></table></div></section>':''}
      <section id="ter-prov-detail" class="ter-table-panel"><div class="ter-panel-head"><h3>Detalle provincial${local?' · '+esc(selected)+(selectedCity?' › '+esc(selectedCity.n):''):''}</h3><div class="ter-detail-actions"><button type="button" class="secondary-action" id="ter-split" aria-pressed="${splitDelivery}">Desglosar por envío</button>${local?'<button type="button" class="secondary-action" id="ter-back-zone">'+(selectedCity?'Volver a ciudades':'Ver provincias')+'</button>':''}</div></div><div class="ter-table-scroll"><table><thead><tr><th>${local?(selectedCity?'Sector / barrio':'Ciudad'):'Provincia'}</th>${splitDelivery?'<th>Envío</th>':''}<th>Ingresos</th><th>Costo FIFO</th><th title="Pago al mensajero vinculado a la venta">Entrega</th><th title="Inversión de campaña distribuida entre ventas confirmadas del mes">Marketing</th><th>Ganancia</th><th>${metrics.cantidad}</th><th>Clientes</th><th>Margen</th>${splitDelivery?'<th title="Parte de los ingresos de este lugar que fue con envío o sin envío">% de ingresos del lugar</th><th>'+(desktop?'Ventas':'Pedidos')+'</th><th title="Parte de las ventas de este lugar que fue con envío o sin envío">% de '+(desktop?'ventas':'pedidos')+' del lugar</th>':(desktop?'<th>Ventas</th><th>Envíos</th>':'<th>Participación</th><th>Envíos / pedidos</th>')}</tr></thead><tbody>${local?localRows:allProvinces.map(b=>itemRow(b.n,b.r)).join('')+(missing.ventas?itemRow('__unknown',missing):'')}</tbody></table></div><p class="ter-muted">Ganancia territorial = ingresos (incluye envío cobrado) − FIFO − gastos de entrega − marketing asignado. Marketing se reparte por igual entre ventas confirmadas de su campaña y mes; no se redistribuye al filtrar. Sin ventas vinculadas, queda sin asignar en el resumen nacional. Margen sobre ingresos. No incluye otros gastos operativos. ${splitDelivery?'Los porcentajes reparten cada lugar entre con envío (Sí) y sin envío (No): juntos suman 100%. Una raya indica que el lugar no tiene ventas.':desktop?'':'Participación sobre ingresos totales del filtro.'} ${desktop?'Clientes identificados, sin duplicados; pueden comprar en varias provincias.':'Clientes únicos identificados; pueden comprar en varias provincias.'}</p></section>`;
    const fix=$id('ter-fix');if(fix)fix.onclick=()=>listMissing(unknown);
    $id('ter-delivery').value=delivery;
    $id('ter-delivery').onchange=e=>{delivery=e.target.value;render();};
    const clear=$id('ter-clear');if(clear)clear.onclick=()=>{selected='';localCity='';render();};
    $id('ter-split').onclick=()=>{splitDelivery=!splitDelivery;render();$id('ter-split')?.focus({preventScroll:true});};
    const detail=$id('ter-back-zone');if(detail)detail.onclick=()=>{if(localCity)localCity='';else selected='';render();$id('ter-prov-detail')?.scrollIntoView({block:'nearest'});};
    host.querySelectorAll('[data-city]').forEach(e=>e.onclick=()=>{localCity=e.dataset.city;render();$id('ter-prov-detail')?.scrollIntoView({block:'nearest'});});
    host.querySelectorAll('[data-metric]').forEach(e=>e.onclick=()=>{metric=e.dataset.metric;render();});
    host.querySelectorAll('[data-prov]').forEach(e=>{
      e.onclick=()=>{choose(e.dataset.prov);if(detailed(e.dataset.prov))$id('ter-prov-detail')?.scrollIntoView({block:'nearest'});};
      if(e.tagName.toLowerCase()==='path'){
        const hint=()=>{const b=by.find(x=>x.n===e.dataset.prov);$id('ter-map-hint').textContent=b.n+' · '+metrics[metric]+': '+format(metric,b.r[metric]);};
        e.onpointerenter=hint;e.onfocus=hint;e.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();const p=e.dataset.prov;choose(p);host.querySelector('path[data-prov="'+CSS.escape(p)+'"]')?.focus();}};
      }
    });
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
  return {analisis,asignarCostos,seleccion:()=>({metric,delivery,selected}),names,concentration,paint,intensity,localBreakdown,seedDemo,location,pickupLocation,pickupChanged,saleLocation,label,complete,shipment,fields,configure,read,change,edited,selectedClient,posClient,fromEnvio,fromModalidad,resetPos,validate,render,aggregate,clientKey,editSale,saveSale};
})();
function renderTerritorio(){Territorio.render();}
