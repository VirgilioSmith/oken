const fs=require('fs'),vm=require('vm'),assert=require('assert');
const el={};
const ctx={matchMedia:()=>({matches:false,addEventListener(){}}),window:{addEventListener(){},EnvioInterno:{pagado:v=>Number(v.costoEnvio||0)}},console,Intl,state:{clientes:[{id:'C1',nombre:'Ana',provincia:'Santo Domingo',ciudad:'Santo Domingo Este',sector:'San Isidro'}],ventas:[]},$id:id=>el[id],esc:s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),rd:n=>'RD$ '+n,hoyISO:()=> '2026-12-19',getFilteredData:a=>a,periodo:'ALL',mesLabel:x=>x,toggleEnvio:()=>{},CSS:{escape:s=>s}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('js/territorio-mapa.js','utf8')+'\n'+fs.readFileSync('js/territorio.js','utf8')+'\nthis.T=Territorio; this.shapes=territoryShapes;',ctx);
const T=ctx.T;assert.equal(T.names.length,32);assert.equal(new Set(ctx.shapes.map(x=>x.id)).size,32);assert(ctx.shapes.every(x=>x.path.startsWith('M')));
const obj=x=>JSON.parse(JSON.stringify(x));
assert.deepEqual(obj(T.location({provincia:'Santo Domingo',ciudad:'Distrito Nacional',sector:'Kennedy'})),{provincia:'Distrito Nacional',ciudad:'Distrito Nacional',sector:'Kennedy'});
assert.deepEqual(obj(T.location({provincia:'La Altagracia',ciudad:'Punta Cana',sector:'ignored'})),{provincia:'La Altagracia',ciudad:'Punta Cana',sector:''});
assert.equal(T.saleLocation({lugarEnvio:'Calle incierta'}).provincia,'');
assert.equal(T.saleLocation({lugarEnvio:'Santo Domingo Este'}).provincia,'Santo Domingo');
assert.equal(T.saleLocation({provincia:'',lugarEnvio:'Santo Domingo Este'}).provincia,'');
assert(T.validate(T.location({provincia:'Santo Domingo',ciudad:'Santo Domingo Este'}),true));
assert(!T.validate(T.location({provincia:'Puerto Plata'}),true));
assert.equal(T.shipment({tipoEntrega:'Contraentrega'}),true);
assert.equal(T.shipment({tipoEntrega:'Pickup'}),false);
assert.equal(T.shipment({}),null);
for(const id of ['vent-provincia','vent-ciudad-select','vent-ciudad','vent-sector','vent-city-wrap','vent-sector-wrap','vent-cliente','vent-save-location','vent-save-location-wrap','vent-ter-note','vent-envio','vent-tipo-entrega'])el[id]={value:'',checked:false,hidden:false};
el['vent-cliente'].value='C1';T.posClient();assert.deepEqual(obj(T.read('vent')),{provincia:'Santo Domingo',ciudad:'Santo Domingo Este',sector:'San Isidro'});
el['vent-envio'].value='Si';el['vent-tipo-entrega'].value='Pickup';T.fromEnvio();assert.equal(el['vent-tipo-entrega'].value,'Envio');
el['vent-tipo-entrega'].value='Pickup';T.fromModalidad();assert.equal(el['vent-envio'].value,'No');
ctx.state.ventas=[{clienteId:'C1',fecha:'2026-12-13',provincia:'Santo Domingo',ciudad:'Santo Domingo Este',sector:'San Isidro',total:100,costo_fifo:60,costoEnvio:10,envio:true,detalle:[{cantidad:2}]},{clienteId:'C1',fecha:'2026-12-13',provincia:'Santo Domingo',total:50,costo_fifo:10,envio:false,detalle:[{cantidad:1}]},{cliente:'Consumidor Final',fecha:'2026-12-13',total:10,costo_fifo:5,detalle:[{cantidad:1}]}];
const r=T.aggregate(ctx.state.ventas);assert.equal(r.ingresos,160);assert.equal(r.ganancia,75);assert.equal(r.clientes,1);assert.equal(r.cantidad,4);assert.equal(r.envios,1);assert.equal(r.anonimas,1);
el['territorio-content']={innerHTML:'',querySelectorAll:()=>[]};el['ter-delivery']={};el['ter-clear']={};el['ter-fix']={};el['ter-split']={};
T.render();assert.equal((el['territorio-content'].innerHTML.match(/class="ter-province /g)||[]).length,32);assert(el['territorio-content'].innerHTML.includes('Sin ubicación · 1 ventas'));assert(el['territorio-content'].innerHTML.includes('Santo Domingo'));assert(el['territorio-content'].innerHTML.includes('Resultados por modalidad'));assert(el['territorio-content'].innerHTML.includes('Resultados por provincia'));assert(el['territorio-content'].innerHTML.includes('Corregir ubicación (1)'));
console.log('PASS: 32 provincias, normalización DN, Punta Cana, historial sin inferencia, validación, autocompletado, envío, agregación, renderizado HTML de mapa y ranking.');
// Concentration: five positive bands, losses independent, zero distinct from no records.
const sc=T.concentration([{r:{ventas:1,ganancia:100}},{r:{ventas:2,ganancia:-40}},{r:{ventas:0,ganancia:999}}],'ganancia');
assert.equal(sc.max,100);assert.equal(sc.lossMax,40);
assert.equal(new Set([10,30,50,70,90].map(v=>T.paint(v,1,sc))).size,5);
assert.equal(T.intensity(100,sc),100);assert.equal(T.intensity(-40,sc),100);
assert.notEqual(T.paint(0,1,sc),T.paint(0,0,sc));assert.notEqual(T.paint(-40,1,sc),T.paint(100,1,sc));
const fixtures=[
 {provincia:'Santo Domingo',ciudad:'Santo Domingo Este',sector:'San Isidro',total:100,costo_fifo:40,fecha:'2026-12-19',envio:true,clienteId:'C1',detalle:[{cantidad:2}]},
 {provincia:'Santo Domingo',ciudad:'Santo Domingo Este',sector:'san isídro',total:200,costo_fifo:80,fecha:'2026-12-19',envio:false,clienteId:'C1',detalle:[{cantidad:3}]},
 {provincia:'Santo Domingo',ciudad:'Santo Domingo Norte',sector:'Villa Mella',total:70,costo_fifo:90,fecha:'2026-12-19',envio:true,clienteId:'C2',detalle:[{cantidad:1}]},
 {provincia:'Santo Domingo',ciudad:'Santo Domingo Este',sector:'',total:20,costo_fifo:10,fecha:'2026-12-19',detalle:[{cantidad:1}]},
 {provincia:'Santo Domingo',ciudad:'',sector:'',total:10,costo_fifo:5,fecha:'2026-12-19',detalle:[{cantidad:1}]}
];
const groups=T.localBreakdown(fixtures,'Santo Domingo');
assert.equal(groups.length,8);const east=groups.find(c=>c.n==='Santo Domingo Este');assert.equal(east.r.ingresos,320);assert.equal(east.r.clientes,1);assert.equal(east.sectors.length,2);assert.equal(east.sectors.find(x=>x.key==='san isidro').r.ingresos,300);
assert.equal(groups.reduce((x,c)=>x+c.r.ingresos,0),400);assert.equal(groups.find(c=>c.key==='__unknown_city').r.ingresos,10);
const dn=T.localBreakdown([{...fixtures[0],provincia:'Distrito Nacional',ciudad:'Distrito Nacional',sector:'Kennedy'}],'Distrito Nacional');
assert.equal(dn.length,1);assert.equal(dn[0].sectors[0].n,'Kennedy');
ctx.state.ventas=fixtures;T.render();
const host=el['territorio-content'];
assert.equal((host.innerHTML.match(/class="ter-province /g)||[]).length,32);
/* La tabla muestra solo las provincias con ventas; «Mostrar sin ventas» enseña las 32. */
const filas=()=>(host.innerHTML.match(/class="ter-link" data-prov=/g)||[]).length;
assert.equal(filas(),1);el['ter-empty']={focus(){}};T.render();el['ter-empty'].onclick();assert.equal(filas(),32);el['ter-empty'].onclick();assert.equal(filas(),1);
const node={dataset:{prov:'Santo Domingo'},tagName:'BUTTON'};
const cityNode={dataset:{city:'santo domingo este'},tagName:'BUTTON'};
host.querySelectorAll=q=>q==='[data-prov]'?[node]:q==='[data-city]'?[cityNode]:[];
host.querySelector=()=>null;T.render();node.onclick();
assert(host.innerHTML.includes('<h2>Santo Domingo</h2>'));assert(host.innerHTML.includes('<h3>Ciudades</h3>'));assert(host.innerHTML.includes('Ciudad sin informar'));
cityNode.onclick();assert(host.innerHTML.includes('Santo Domingo › Santo Domingo Este'));assert(host.innerHTML.includes('San Isidro'));assert(host.innerHTML.includes('Sector sin informar'));
ctx.state.ventas=[{...fixtures[0],provincia:'Distrito Nacional',ciudad:'Distrito Nacional',sector:'Kennedy'}];node.dataset.prov='Distrito Nacional';node.onclick();cityNode.dataset.city='distrito nacional';cityNode.onclick();assert(host.innerHTML.includes('Kennedy'));
console.log('PASS: cinco bandas, pérdidas, cero y sin ventas, 32 demarcaciones, detalle de ciudad y sector en la tabla original y Distrito Nacional.');
