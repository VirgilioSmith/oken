/* Unir cambios de dos equipos: el resultado debe ser el mismo que si todo se hubiera hecho en uno solo. */
const fs=require('fs'),path=require('path'),assert=require('assert');
global.window={};eval(fs.readFileSync(path.join(__dirname,'../nube/unir.js'),'utf8'));
const {unir}=window.OkenUnir,copia=x=>JSON.parse(JSON.stringify(x));
let semilla=7;const azar=n=>(semilla=(semilla*48271)%2147483647)%n;
const base=()=>({catalogo:[{id:'P1',nombre:'Gorra',precio:500},{id:'P2',nombre:'Bota',precio:900}],
 compras:[{id:'L1',productoId:'P1',cantidad:60,cantidad_restante:60,costo:100},{id:'L2',productoId:'P2',cantidad:60,cantidad_restante:60,costo:300}],
 ventas:[],egresos:[],clientes:[{id:'C1',nombre:'Ana',telefono:'1'}],campanas:[],anuncios:[],ajustesInventario:[],ventasAnuladas:[],categoriasGastos:['Operativos'],
 balance:{activos:[],pasivos:[{id:'D1',nombre:'Banco',movimientos:[]}],cuentas:[{id:'K1',nombre:'Caja',saldoInicial:100000,fecha:'2026-01-01',movimientos:[]}]},resumenEjecutivo:{version:1,cobros:{}},metasGlobales:{}});
let n=0;const lote=(d,p)=>d.compras.find(l=>l.productoId===p);
const vender=(d,p,c,extra={})=>{const l=lote(d,p),id='V'+(++n);l.cantidad_restante-=c;d.ventas.push({id,cliente:'Ana',total:c*500,detalle:[{productoId:p,cantidad:c,asignaciones:[{loteId:l.id,cantidad:c}]}],...extra});return id;};
const cancelar=(d,id)=>{const v=d.ventas.find(x=>x.id===id);if(!v)return;for(const a of v.detalle[0].asignaciones)d.compras.find(l=>l.id===a.loteId).cantidad_restante+=a.cantidad;d.ventas=d.ventas.filter(x=>x!==v);};
const baja=(d,c)=>{d.compras[0].cantidad_restante-=c;d.ajustesInventario.push({id:'J'+(++n),tipo:'SALIDA',loteId:'L1',cantidad:c});};
const gasto=(d,m)=>d.egresos.push({id:'E'+(++n),concepto:'Luz',monto:m});
const retiro=(d,m)=>d.balance.cuentas[0].movimientos.push({id:'M'+(++n),tipo:'EGRESO',monto:m,fecha:'2026-02-01',refTipo:'retiro'});
const orden=x=>{const f=v=>Array.isArray(v)?(v.every(y=>y&&y.id)?[...v].sort((a,b)=>a.id<b.id?-1:1):v).map(f):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,f(v[k])])):v;return JSON.stringify(f(x));};

// 1. Mil jornadas al azar: teléfono y PC trabajan a la vez y nada se pierde ni se duplica.
for(let i=0;i<1000;i++){
  const b=base();const previas=[vender(b,'P1',2),vender(b,'P2',1),vender(b,'P1',3),vender(b,'P2',2)];
  const l=copia(b),r=copia(b),junto=copia(b);
  const hacer=(d,lado,cancelables)=>{const pasos=1+azar(6);for(let k=0;k<pasos;k++){const o=azar(6),q=1+azar(3),p=azar(2)?'P1':'P2',m=100+azar(900),antes=n;let ids;
    const op=x=>{n=antes;if(o<2)vender(x,p,q);else if(o===2)gasto(x,m);else if(o===3)retiro(x,m);else if(o===4)baja(x,q);else if(ids===undefined){ids=cancelables.pop()||'';if(ids)cancelar(x,ids);}else if(ids)cancelar(x,ids);};
    op(d);op(junto);}};
  hacer(l,'l',previas.slice(0,2));hacer(r,'r',previas.slice(2));
  const u=unir(b,l,r);assert.equal(u.duro,'');assert.deepEqual(u.choques,[]);assert.equal(orden(u.datos),orden(junto),'jornada '+i);
  const v=unir(b,r,l);assert.equal(orden(v.datos),orden(junto));
  // Repetir la unión no suma dos veces.
  const w=unir(b,l,copia(u.datos));assert.equal(orden(w.datos),orden(junto),'repetida '+i);
}
// 2. Los dos venden 1 de lo mismo: quedan dos menos, no una.
{const b=base(),l=copia(b),r=copia(b);vender(l,'P1',1);vender(r,'P1',1);assert.equal(unir(b,l,r).datos.compras[0].cantidad_restante,58);}
// 3. No alcanza para las dos ventas: no se inventa existencia.
{const b=base();b.compras[0].cantidad=b.compras[0].cantidad_restante=1;const l=copia(b),r=copia(b);vender(l,'P1',1);vender(r,'P1',1);assert.match(unir(b,l,r).duro,/no alcanza/);}
// 4. La cuenta no puede quedar en negativo por sumar dos salidas.
{const b=base(),l=copia(b),r=copia(b);retiro(l,60000);retiro(r,60000);assert.match(unir(b,l,r).duro,/Caja/);}
// 5. El mismo registro cambiado en los dos: pregunta, y respeta la elección sin perder lo demás.
{const b=base();gasto(b,100);const l=copia(b),r=copia(b);l.egresos[0].monto=150;r.egresos[0].monto=200;gasto(r,7);vender(l,'P1',1);
 assert.deepEqual(unir(b,l,r).choques,['Egreso «Luz»']);
 for(const [q,m] of [['local',150],['nube',200]]){const u=unir(b,l,r,{prefiere:q});assert.equal(u.datos.egresos[0].monto,m);assert.equal(u.datos.egresos.length,2);assert.equal(u.datos.ventas.length,1);assert.deepEqual(u.choques,[]);}}
// 6. Campos distintos del mismo cliente o producto se unen sin preguntar.
{const b=base(),l=copia(b),r=copia(b);l.clientes[0].telefono='2';r.clientes[0].nombre='Ana María';l.catalogo[0].precio=550;r.catalogo[0].nombre='Gorra negra';const u=unir(b,l,r);assert.deepEqual(u.choques,[]);assert.deepEqual(u.datos.clientes[0],{id:'C1',nombre:'Ana María',telefono:'2'});assert.equal(u.datos.catalogo[0].precio,550);assert.equal(u.datos.catalogo[0].nombre,'Gorra negra');}
// 7. Borrado en un equipo y editado o usado en el otro.
{const b=base();gasto(b,100);let l=copia(b),r=copia(b);l.egresos=[];r.egresos[0].monto=5;assert.equal(unir(b,l,r).choques.length,1);assert.equal(unir(b,l,r,{prefiere:'local'}).datos.egresos.length,0);
 l=copia(b);r=copia(b);l.clientes=[];vender(r,'P1',1,{clienteId:'C1'});assert.match(unir(b,l,r).duro,/eliminó/);
 l=copia(b);r=copia(b);l.compras.shift();vender(r,'P1',1);assert.notEqual(unir(b,l,r).duro,'');}
// 8. Dos abonos simultáneos a la misma deuda no se suman a ciegas.
{const b=base(),l=copia(b),r=copia(b);l.balance.pasivos[0].movimientos.push({id:'a',tipo:'PAGO',capital:5});r.balance.pasivos[0].movimientos.push({id:'b',tipo:'PAGO',capital:5});assert.match(unir(b,l,r).duro,/Banco/);}
// 9. Una existencia que no cuadra con sus ventas no se toca.
{const b=base(),l=copia(b),r=copia(b);l.compras[0].cantidad_restante-=4;vender(r,'P1',1);assert.match(unir(b,l,r).duro,/comprobar/);}
// 10. Lista de negocios: cada equipo sigue en el suyo.
{const b={activo:'a',lista:[{id:'a',nombre:'A'}]},l=copia(b),r=copia(b);l.activo='b';r.activo='c';r.lista.push({id:'c',nombre:'C'});const u=unir(b,l,r,{registro:true});assert.equal(u.datos.activo,'b');assert.equal(u.datos.lista.length,2);assert.deepEqual(u.choques,[]);}
console.log('PASS unir: 1000 jornadas al azar y 9 casos límite');
