const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const extract=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const state={egresos:[
{id:'1',fecha:'2026-12-01',monto:100,categoria_gasto:'Inventario',concepto:'Compra'},
{id:'2',fecha:'2026-12-03',monto:40,categoria_gasto:'Gastos de marketing',concepto:'Publicidad'},
{id:'3',fecha:'2026-12-03',monto:11.25,categoria_gasto:'Gastos de logística',concepto:'Envío'},
{id:'4',fecha:'2026-12-19',monto:23.50,categoria_gasto:'Gastos operativos',concepto:'Luz'},
{id:'5',fecha:'2026-11-01',monto:400,categoria_gasto:'Gastos operativos'},
{id:'6',fecha:'2026-12-21',monto:999,categoria_gasto:'Gastos operativos'},
{id:'7',fecha:'2024-02-29',monto:50,categoria_gasto:'Inventario'}],
ventas:[{id:'V1',fecha:'2026-12-03',total:130,cliente:'Ana'},{id:'V2',fecha:'2026-12-03',total:30.5},{id:'V3',fecha:'2026-12-20',total:1000}],
ventasAnuladas:[{id:'X',fecha:'2026-12-03',total:10000}],proveedores:[],clientes:[]};
const els={};
const ctx={window:{},state,ventaIngreso:v=>v.total,ventasContables:()=>state.ventas,periodo:'2026-12',CATS_GASTO:['Gastos operativos','Gastos de marketing','Gastos de logística'],MESES:['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'],hoyISO:()=> '2026-12-19',mesLabel:m=>m,rd:n=>'RD$ '+n.toFixed(2),formatMoney:n=>n.toFixed(2),pctTxt:n=>n.toFixed(1)+'%',sumBy:(a,f=x=>x)=>a.reduce((s,x)=>s+(Number(f(x))||0),0),cents:n=>Math.round(n*100)/100,esStock:e=>e.categoria_gasto==='Inventario',categoriaEjecutiva:e=>e.categoria_gasto,esc:x=>String(x),$id:id=>id==='hist-egresos-body'?null:els[id]??={dataset:{},setAttribute(k,v){this[k]=v},querySelector(){return null}},console,Intl,Date};
vm.createContext(ctx);vm.runInContext(extract('function egresosDistribucionEstadisticos','\n')+extract('function annualMonths','function annualEntries')+extract('const TIPOS_EGRESOS_VISUALES','let proveedorGastoRango'),ctx);
const run=s=>vm.runInContext(s,ctx);
const historyCalls=[];ctx.abrirHistorialEgresos=(...args)=>historyCalls.push(args);
assert.equal(run("datosEgresosPeriodo('2026-12').total"),174.75);
assert.equal(run("distribucionEgresos().total"),574.75);
const series=run("serieEgreso('2026-12','ALL','egresos')");
assert.equal(series.length,19);assert.equal(series[2].v,51.25);assert.equal(series[1].v,0);assert.equal(series.at(-1).v,23.5);assert.equal(series.reduce((n,x)=>n+x.v,0),174.75);
assert.equal(run("serieEgreso('2026-12','Gastos de marketing','egresos')[2].v"),40);
assert.equal(run("serieEgreso('2026-12','ALL','ingresos')[2].v"),160.5);
assert.equal(run("serieEgreso('2026-12','ALL','ingresos').reduce((n,x)=>n+x.v,0)"),160.5);
assert.equal(run("serieEgreso('2024-02','ALL','egresos').length"),29);
assert.equal(run("serieEgreso('2024-02','ALL','egresos').at(-1).v"),50);
assert.equal(run("serieEgreso('2026-12','ALL','egresos','2026-12-02').length"),2);
assert.equal(run("serieEgreso('2026','ALL','egresos')[10].v"),400);
run('renderEgresos()');assert(els['gastos-kpis'].innerHTML.includes('RD$ 174.75'));assert(!els['gastos-kpis'].innerHTML.includes('RD$ 574.75'));assert(els['gastos-resumen'].innerHTML.includes('574.75'));
assert(els['gastos-evolucion'].innerHTML.includes('data-period="2026-11"')&&!els['gastos-evolucion'].innerHTML.includes('data-period="2026-12-'));
run("seleccionarPuntoEgreso('2026-12')");assert(els['gastos-evolucion-stats'].innerHTML.includes('RD$ 174.75'));
assert.equal(historyCalls.length,0);assert(!els['gastos-detalle-body']);
run('abrirHistorialDistribucion()');assert.deepEqual(historyCalls.pop(),['ALL','2026-12']);
run("seleccionarEgreso('Gastos de marketing','2026-12')");assert(els['gastos-evolucion-stats'].innerHTML.includes('RD$ 40.00'));
assert.equal(historyCalls.length,0);run('abrirHistorialDistribucion()');assert.deepEqual(historyCalls.pop(),['Gastos de marketing','2026-12']);
const view=extract('<div id="view-gastos"','<div id="view-activos"');
assert(!view.includes('eg-trend-ingresos'));assert(!view.includes('setEgresoTrend'));assert(!view.includes('gastos-detalle-panel'));assert(!view.includes('gastos-detalle-body'));assert(view.indexOf('id="gastos-acciones"')>view.indexOf('id="gastos-panel"'));
assert.equal((view.match(/onclick="abrirHistorialDistribucion\(\)"/g)||[]).length,1);
run("seleccionarEgreso('ALL','2026')");assert(els['gastos-kpis'].innerHTML.includes('RD$ 574.75'));assert(els['gastos-evolucion-title'].textContent.includes('por mes'));run("seleccionarPuntoEgreso('2026-11')");assert(els['gastos-kpis'].innerHTML.includes('RD$ 400.00'));assert(els['gastos-evolucion-title'].textContent.includes('por mes'));
ctx.periodo='ALL';run('renderEgresos()');assert.equal(run('egresosSeleccion.rango'),'2026');assert(els['gastos-kpis'].innerHTML.includes('RD$ 574.75'));
console.log('PASS: KPIs por alcance, conciliación mensual/anual, categorías, ingresos vigentes, días sin ventas, futuro excluido, bisiesto, selección y navegación.');
