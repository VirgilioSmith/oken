/* Öken 17 · Motor financiero corporativo (OkenFinance)
   Única fuente de verdad financiera de Analítica avanzada. No toca el DOM ni guarda nada.

   1. Libro de partida doble: convierte los registros operativos de cada empresa (ventas, cobros,
      devoluciones, lotes de compra FIFO, ajustes, gastos y movimientos patrimoniales) en asientos
      con débitos = créditos. Importes siempre en céntimos enteros (sin coma flotante).
   2. Consolidación: une los libros de las empresas elegidas, genera el asiento espejo implícito del
      comprador en ventas intragrupo y elimina ingresos, costos, beneficio no realizado y saldos
      internos. Calcula participaciones no controladoras.
   3. Estados financieros: resultados, balance, flujo de efectivo (directo e indirecto) y cambios en
      el patrimonio, reconciliados entre sí por construcción y verificados al céntimo.
   4. Métricas con diccionario (definición, fórmula, fuente, nulos, agregación, versión).

   Supuestos explícitos (también en METHOD, que la interfaz muestra):
   · Moneda funcional y de presentación: RD$. Registros en otra moneda se excluyen y se informan.
   · Compras: se pagan al vencer el plazo del proveedor registrado; sin plazo, al contado.
   · Existencia «Alta inicial»: aporte de inventario de los propietarios (sin efectivo).
   · Saldo inicial de la empresa (balanceInicial): aporte de capital en efectivo.
   · Envíos cobrados al cliente: ingreso operativo por envíos.
   · Gastos: pagados en su fecha; su categoría define la línea funcional (ver CATEGORY_MAP). */
(function(root){
'use strict';
const VERSION='17.0.0';
const DAY=864e5;

/* ───────── Utilidades numéricas y de fechas ───────── */
const OA=()=>root.OkenAssets||(typeof require!=='undefined'?require('./oken-assets-engine.js'):null);
const num=v=>{const x=Number(v);return Number.isFinite(x)?x:0};
const C=v=>Math.round(num(v)*100)||0;
const neg=v=>v===0?0:-v;
const pad=v=>String(v).padStart(2,'0');
const isoOf=(y,m,d)=>y+'-'+pad(m+1)+'-'+pad(d);
const lastDay=(y,m)=>new Date(y,m+1,0).getDate();
const parse=s=>{const [y,m,d]=String(s).slice(0,10).split('-').map(Number);return{y,m:m-1,d}};
function addMonths(iso,k,{endOfMonth=false}={}){const p=parse(iso);const t=new Date(p.y,p.m+k,1);const ld=lastDay(t.getFullYear(),t.getMonth());return isoOf(t.getFullYear(),t.getMonth(),endOfMonth?ld:Math.min(p.d,ld));}
function addDays(iso,k){const p=parse(iso);const t=new Date(p.y,p.m,p.d+k);return isoOf(t.getFullYear(),t.getMonth(),t.getDate());}
const daysBetween=(a,b)=>Math.round((Date.UTC(...ymd(b))-Date.UTC(...ymd(a)))/DAY);
function ymd(iso){const p=parse(iso);return[p.y,p.m,p.d]}
const monthOf=iso=>String(iso).slice(0,7);
const isEndOfMonth=iso=>{const p=parse(iso);return p.d===lastDay(p.y,p.m)};
const normKey=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim();

/* ───────── Plan de cuentas ─────────
   type: asset | liability | equity | revenue | expense. sign natural: +1 deudora, −1 acreedora. */
const ACCOUNTS={
 cash:{code:'1000',name:'Efectivo y equivalentes',type:'asset',group:'current'},
 ar:{code:'1100',name:'Cuentas por cobrar',type:'asset',group:'current'},
 arIc:{code:'1150',name:'Cuentas por cobrar intragrupo',type:'asset',group:'current'},
 inv:{code:'1200',name:'Inventarios',type:'asset',group:'current'},
 ppe:{code:'1500',name:'Propiedades y equipos (costo)',type:'asset',group:'noncurrent'},
 ppeDep:{code:'1510',name:'Depreciación acumulada',type:'asset',group:'noncurrent'},
 finAsset:{code:'1400',name:'Activos financieros e inversiones',type:'asset',group:'noncurrent'},
 intang:{code:'1600',name:'Activos intangibles (costo)',type:'asset',group:'noncurrent'},
 intangAm:{code:'1610',name:'Amortización acumulada',type:'asset',group:'noncurrent'},
 ap:{code:'2000',name:'Cuentas por pagar a proveedores',type:'liability',group:'current'},
 apIc:{code:'2050',name:'Cuentas por pagar intragrupo',type:'liability',group:'current'},
 taxPay:{code:'2100',name:'ITBIS por pagar',type:'liability',group:'current'},
 debt:{code:'2500',name:'Obligaciones financieras',type:'liability',group:'debt'},
 capital:{code:'3000',name:'Capital aportado',type:'equity'},
 dist:{code:'3100',name:'Distribuciones a propietarios',type:'equity'},
 revGross:{code:'4000',name:'Ingresos brutos',type:'revenue'},
 disc:{code:'4010',name:'Descuentos',type:'revenue'},
 ret:{code:'4020',name:'Devoluciones',type:'revenue'},
 salesTax:{code:'4030',name:'ITBIS incluido en el precio',type:'revenue'},
 icElim:{code:'4090',name:'Eliminación de ingresos intragrupo',type:'revenue'},
 ship:{code:'4100',name:'Ingresos por envíos',type:'revenue'},
 cogs:{code:'5000',name:'Costo de ventas (FIFO)',type:'expense'},
 shrink:{code:'5010',name:'Mermas y ajustes de inventario',type:'expense'},
 rd:{code:'6100',name:'Investigación y desarrollo',type:'expense'},
 sm:{code:'6200',name:'Ventas y marketing',type:'expense'},
 ga:{code:'6300',name:'Generales y administrativos',type:'expense'},
 da:{code:'6400',name:'Depreciación y amortización',type:'expense'},
 finInc:{code:'7000',name:'Ingresos financieros',type:'revenue'},
 finExp:{code:'7100',name:'Gastos financieros',type:'expense'},
 other:{code:'7500',name:'Otros resultados',type:'expense'},
 incTax:{code:'8000',name:'Impuesto sobre la renta',type:'expense'}
};
const PNL=new Set(Object.keys(ACCOUNTS).filter(k=>['revenue','expense'].includes(ACCOUNTS[k].type)));
/* Categoría de gasto → línea funcional del estado de resultados. */
const CATEGORY_MAP={
 'Marketing':'sm','Comisiones':'sm','Logística':'sm','Publicidad':'sm','Ventas':'sm',
 'Nómina':'ga','Operativo':'ga','Servicios Públicos':'ga','Mantenimiento':'ga','Software':'ga','Otros':'ga','Administración':'ga',
 'Investigación y desarrollo':'rd','I+D':'rd','Desarrollo':'rd',
 'Financiero':'finExp','Intereses':'finExp',
 'Impuestos':'incTax','Impuesto sobre la renta':'incTax'
};
const categoryAccount=cat=>CATEGORY_MAP[cat]||CATEGORY_MAP[Object.keys(CATEGORY_MAP).find(k=>normKey(k)===normKey(cat))]||'ga';
/* Movimientos patrimoniales y financieros (state.finanzasCorp). */
const CORP_TYPES={
 aporte:{label:'Aporte de capital',cf:'fin',kind:'Aportes de capital'},
 distribucion:{label:'Distribución a propietarios',cf:'fin',kind:'Distribuciones a propietarios'},
 prestamo:{label:'Préstamo recibido',cf:'fin',kind:'Préstamos recibidos'},
 amortizacion:{label:'Pago de capital de préstamo',cf:'fin',kind:'Amortización de préstamos'},
 interes:{label:'Intereses pagados',cf:'op',kind:'Intereses pagados'},
 ingreso_financiero:{label:'Ingreso financiero cobrado',cf:'op',kind:'Ingresos financieros cobrados'},
 activo:{label:'Compra de activo (CAPEX)',cf:'inv',kind:'Inversiones en activos (CAPEX)'},
 impuesto:{label:'Impuesto sobre la renta pagado',cf:'op',kind:'Impuestos sobre la renta pagados'},
 otro_ingreso:{label:'Otro ingreso',cf:'op',kind:'Otros cobros'},
 otro_gasto:{label:'Otro gasto',cf:'op',kind:'Otros pagos'}
};
const METHOD=[
 'Importes en céntimos enteros; redondeo comercial al céntimo solo al convertir cada registro (nunca en agregados).',
 'Moneda funcional y de presentación: RD$. No se suman importes de monedas distintas: los registros en otra moneda se excluyen y se listan como incidencia.',
 'Ingresos por devengo en la fecha de la venta; cobros en la fecha de cada pago. Las ventas anuladas no se contabilizan.',
 'Costo de ventas = costo FIFO asignado a cada línea; las devoluciones lo revierten en su fecha. El redondeo residual de un lote agotado se lleva al costo de ventas.',
 'Compras: inventario al recibir; pago al vencer el plazo del proveedor registrado (al contado si no hay plazo).',
 'Gastos: pagados en su fecha; la categoría define la línea funcional (Ventas y marketing, Generales y administrativos, I+D, financieros o impuestos).',
 'Activos fijos e intangibles: depreciación lineal mensual al cierre de cada mes durante su vida útil.',
 'Consolidación: suma de libros + asiento espejo implícito del comprador + eliminación de ingresos, costo, beneficio no realizado en inventario y saldos intragrupo.',
 'Participaciones no controladoras: (100 − % de participación) del resultado y del patrimonio individuales de cada empresa.',
 'Flujo de efectivo: método directo desde los asientos que mueven efectivo, clasificados por su naturaleza; se concilia con el método indirecto.'
];

/* ───────── 1 · Libro de una empresa ───────── */
function companyLedger(d,co,{asOf}={}){
 const entries=[],issues=[];if(!d)return{entries,issues};
 asOf=asOf||'9999-12-31';
 const cid=co.id;let seq=0;
 const E=(date,kind,cf,src,lines)=>{
  if(!date)return;date=String(date).slice(0,10);
  const L=lines.filter(l=>l[1]!==0);if(!L.length)return;
  const s=L.reduce((a,l)=>a+l[1],0);
  if(s!==0){issues.push({company:cid,type:'descuadre',ref:src.id,detail:`Asiento descuadrado ${s/100}`});return}
  entries.push({n:++seq,date,kind,cf,company:cid,src,lines:L});
 };
 const foreign=x=>x&&x.moneda&&String(x.moneda).toUpperCase()!=='DOP';
 const ventas=(d.ventas||[]).filter(v=>v.estado!=='Anulada');
 const catalog=new Map((d.catalogo||[]).map(p=>[p.id,p]));
 /* Fechas */
 const dates=[...ventas.map(v=>v.fecha),...(d.compras||[]).map(c=>c.fecha),...(d.egresos||[]).map(e=>e.fecha),...(d.finanzasCorp||[]).map(m=>m.fecha)].filter(Boolean).map(x=>String(x).slice(0,10)).sort();
 const created=String(d.createdAt||'').slice(0,10);
 const openDate=[created,dates[0]].filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)).sort()[0]||null;
 /* Capital inicial en efectivo */
 const bi=C(d.settings?.balanceInicial);
 if(bi&&openDate)E(openDate,'Capital inicial','fin',{type:'settings',id:'balanceInicial'},[['cash',bi],['capital',-bi]]);
 /* Proveedores: plazo en días */
 const terms=new Map((d.proveedores||[]).map(p=>[normKey(p.nombre),Math.max(0,Math.round(num(p.plazo)))]));
 /* Asignaciones vigentes por lote (para el redondeo residual de lotes agotados) */
 const alloc=new Map(),lastUse=new Map();
 const use=(loteId,cents,date)=>{alloc.set(loteId,(alloc.get(loteId)||0)+cents);if(!lastUse.has(loteId)||lastUse.get(loteId)<date)lastUse.set(loteId,date)};
 for(const v of ventas)for(const l of v.detalle||[])for(const a of l.asignaciones||[])use(a.loteId,C(a.costo),String(v.fecha).slice(0,10));
 for(const m of d.stockMovements||[])if(m.tipo==='Ajuste negativo'&&m.loteId)use(m.loteId,C(m.costo),String(m.fecha).slice(0,10));
 /* Lotes */
 for(const c of d.compras||[]){
  if(foreign(c)){issues.push({company:cid,type:'moneda',ref:c.id,detail:`Lote en ${c.moneda} excluido`});continue}
  const total=Math.round(num(c.cantidad)*num(c.costo)*100),date=String(c.fecha).slice(0,10),src={type:'compra',id:c.id};
  const origen=String(c.origen||'');
  if(origen.startsWith('Ajuste'))E(date,'Ajuste positivo de inventario',null,src,[['inv',total],['shrink',-total]]);
  else if(origen==='Alta inicial')E(date,'Inventario inicial aportado',null,src,[['inv',total],['capital',-total]]);
  else{
   const days=terms.get(normKey(c.proveedor))||0;
   if(days>0){E(date,'Compra a crédito',null,src,[['inv',total],['ap',-total]]);const pay=addDays(date,days);if(pay<=asOf)E(pay,'Pagos a proveedores','op',{type:'compra-pago',id:c.id},[['ap',total],['cash',-total]]);}
   else E(date,'Pagos a proveedores','op',src,[['inv',total],['cash',-total]]);
  }
  if(num(c.cantidad_restante)===0&&alloc.has(c.id)){const resid=total-alloc.get(c.id);if(resid)E(lastUse.get(c.id)||date,'Redondeo FIFO de lote agotado',null,{type:'compra',id:c.id},[['cogs',resid],['inv',-resid]]);}
 }
 /* Ventas, devoluciones y cobros */
 for(const v of ventas){
  if(foreign(v)){issues.push({company:cid,type:'moneda',ref:v.id,detail:`Venta en ${v.moneda} excluida`});continue}
  const date=String(v.fecha).slice(0,10),src={type:'venta',id:v.id,cliente:v.clienteId||'',clienteNombre:v.cliente||''};
  const rets=Array.isArray(v.devoluciones)?v.devoluciones:[];
  const retVal=rets.reduce((a,r)=>a+C(r.valor),0),retCost=rets.reduce((a,r)=>a+C(r.costo),0);
  const totalNow=C(v.total),origTotal=totalNow+retVal,ship=C(v.costoEnvio);
  const det=Array.isArray(v.detalle)?v.detalle:[];const withNet=det.length&&det.every(l=>'neto' in l);
  const netLines=withNet?det.reduce((a,l)=>a+C(l.neto),0)+retVal:origTotal-ship;
  let list=withNet?det.reduce((a,l)=>a+Math.round(num(l.cantidad_original??l.cantidad)*num(l.precioLista??l.precio)*100),0):netLines;
  if(list<netLines)list=netLines;const discount=list-netLines;
  let taxOrig=0,taxNow=0;
  if(v.impuestos){const rate=num(v.impuestos.tasa);taxOrig=Math.round((origTotal-ship)*rate/(100+rate));taxNow=C(v.impuestos.itbis);}
  if(netLines+ship!==origTotal)issues.push({company:cid,type:'total',ref:v.id,detail:'Total distinto de líneas + envío: se usa el total'});
  const gross=origTotal-ship+discount; /* lo que cuadra con el total registrado */
  E(date,'Venta','none',src,[['ar',origTotal],['revGross',-gross],['disc',discount],['ship',-ship],['salesTax',taxOrig],['taxPay',-taxOrig]]);
  const cost=C(v.costo_fifo)+retCost;
  E(date,'Costo de la venta',null,src,[['cogs',cost],['inv',-cost]]);
  let taxLeft=taxOrig-taxNow;
  rets.forEach((r,i)=>{const val=C(r.valor),rc=C(r.costo),rt=i===rets.length-1?taxLeft:Math.round((taxOrig-taxNow)*(retVal?val/retVal:0));taxLeft-=rt;const rd=String(r.fecha).slice(0,10),rs={type:'devolucion',id:r.id||v.id+'-dev'+i,venta:v.id};
   E(rd,'Devolución de cliente','none',rs,[['ret',val-rt],['taxPay',rt],['ar',-val]]);
   E(rd,'Reposición por devolución',null,rs,[['inv',rc],['cogs',-rc]]);});
  for(const p of v.pagos||[]){const a=C(p.monto);E(String(p.fecha).slice(0,10),a>=0?'Cobros a clientes':'Reembolsos a clientes','op',{type:'pago',id:p.id,venta:v.id,cliente:v.clienteId||''},[['cash',a],['ar',-a]]);}
 }
 /* Ajustes negativos */
 for(const m of d.stockMovements||[])if(m.tipo==='Ajuste negativo'){const c=C(m.costo);if(!('costo' in m))issues.push({company:cid,type:'ajuste',ref:m.id,detail:'Ajuste negativo sin costo'});E(String(m.fecha).slice(0,10),'Merma o ajuste negativo',null,{type:'ajuste',id:m.id},[['shrink',c],['inv',-c]]);}
 /* Gastos */
 for(const e of d.egresos||[]){
  if(foreign(e)){issues.push({company:cid,type:'moneda',ref:e.id,detail:`Gasto en ${e.moneda} excluido`});continue}
  const acc=categoryAccount(e.categoria_gasto||e.categoria),a=C(e.monto);
  const kind=acc==='incTax'?'Impuestos sobre la renta pagados':acc==='finExp'?'Intereses pagados':'Gastos operativos pagados';
  E(String(e.fecha).slice(0,10),kind,'op',{type:'egreso',id:e.id,categoria:e.categoria_gasto||e.categoria||'',concepto:e.concepto||''},[[acc,a],['cash',-a]]);
 }
 /* Movimientos patrimoniales y financieros */
 for(const m of d.finanzasCorp||[]){
  const t=CORP_TYPES[m.tipo];if(!t){issues.push({company:cid,type:'corp',ref:m.id,detail:'Tipo desconocido '+m.tipo});continue}
  if(foreign(m)){issues.push({company:cid,type:'moneda',ref:m.id,detail:`Movimiento en ${m.moneda} excluido`});continue}
  const a=C(m.monto),date=String(m.fecha).slice(0,10),src={type:'corp',id:m.id,tipo:m.tipo,concepto:m.concepto||'',prestamo:m.prestamoId||''};
  const L={aporte:[['cash',a],['capital',-a]],distribucion:[['dist',a],['cash',-a]],prestamo:[['cash',a],['debt',-a]],amortizacion:[['debt',a],['cash',-a]],interes:[['finExp',a],['cash',-a]],ingreso_financiero:[['cash',a],['finInc',-a]],impuesto:[['incTax',a],['cash',-a]],otro_ingreso:[['cash',a],['other',-a]],otro_gasto:[['other',a],['cash',-a]]};
  if(m.tipo==='activo'&&OA()&&OA().usesEngine(m,{records:d.finanzasCorp,events:d.activosEventos})){
   /* Gestión patrimonial (22.22): activos extendidos o con eventos. Los activos sin ellos siguen la ruta original, intacta. */
   const P=OA().ledgerPlan(m,{records:d.finanzasCorp,events:d.activosEventos,asOf}),A=P.acc,acumA=A.acc||A.cost,cost=P.purchase;
   E(date,t.kind,'inv',src,[[A.cost,cost],['cash',-cost]]);
   for(const r of P.dep)E(r.date,'Depreciación y amortización',null,{type:'depreciacion',id:m.id+'#'+r.n,activo:m.id},[['da',r.amount],[acumA,-r.amount]]);
   for(const i of P.impair)E(i.date,'Deterioro de activos',null,{type:'deterioro',id:m.id+'!'+i.id,activo:m.id},[['other',i.amount],[acumA,-i.amount]]);
   if(P.disposal){const x=P.disposal,res=x.proceeds-x.book;E(x.date,x.tipo==='venta'?'Venta de activos':'Baja de activos',x.proceeds>0?'inv':null,{type:'baja',id:m.id+'$',activo:m.id,tipo:x.tipo},[['cash',x.proceeds],[acumA,x.accum+x.impair],[A.cost,-x.cost],['other',-res]])}
  }else if(m.tipo==='activo'){
   const intg=m.clase==='intangible',acc=intg?'intang':'ppe',acum=intg?'intangAm':'ppeDep';
   E(date,t.kind,'inv',src,[[acc,a],['cash',-a]]);
   const life=Math.max(0,Math.round(num(m.vidaUtilMeses)));
   if(life>0){const base=Math.floor(a/life);for(let k=0;k<life;k++){const md=addMonths(date,k,{endOfMonth:true});if(md>asOf)break;const amt=k===life-1?a-base*(life-1):base;E(md,'Depreciación y amortización',null,{type:'depreciacion',id:m.id+'#'+(k+1),activo:m.id},[['da',amt],[acum,-amt]]);}}
  }else E(date,t.kind,t.cf,src,L[m.tipo]);
 }
 return{entries,issues};
}

/* ───────── 2 · Consolidación ─────────
   companies: [{id,name,data,participacion}] · links: [{seller,clienteId,buyer}] */
function consolidate(companies,links=[],{asOf}={}){
 const ids=new Set(companies.map(c=>c.id));
 const all=[],issues=[],elims=[],nciRows=[];
 const books=new Map();
 for(const co of companies){const b=companyLedger(co.data,co,{asOf});books.set(co.id,b);all.push(...b.entries);issues.push(...b.issues);}
 /* Ventas intragrupo entre empresas del alcance */
 const active=[];
 const linkedClients=new Map();
 for(const link of links){
  if(!ids.has(link.seller)||!ids.has(link.buyer)||link.seller===link.buyer)continue;
  const clients=linkedClients.get(link.seller)||new Map();
  linkedClients.set(link.seller,clients);
  if(clients.has(link.clienteId))continue;
  clients.set(link.clienteId,link);
  active.push(link);
 }
 let seq=0;
 for(const [seller,clients] of linkedClients){
  const sales=new Map();
  for(const entry of books.get(seller).entries){
   const {type,id,venta,cliente}=entry.src;
   if(type==='venta'&&entry.kind==='Venta'&&clients.has(cliente))sales.set(id,{entry,cost:0,events:[],link:clients.get(cliente)});
  }
  for(const entry of books.get(seller).entries){
   const {type,id,venta}=entry.src;
   if(type==='venta'&&entry.kind==='Costo de la venta'){
    const sale=sales.get(id);
    if(sale)sale.cost=sums([entry]).cogs;
   }else if(venta&&sales.has(venta)){
    sales.get(venta).events.push(entry);
   }
  }
  for(const [id,sale] of sales){
   const {entry,cost,link,events}=sale,{buyer}=link,date=entry.date;
   if(asOf&&date>asOf)continue;
   const posted=sums([entry]),revenue=-posted.revGross-posted.disc-posted.salesTax;
   const src={type:'intragrupo',id,seller,buyer};
   const push=(d,kind,cf,company,lines)=>{
    const L=lines.filter(x=>x[1]!==0);
    if(L.length)all.push({n:1e9+(++seq),date:d,kind,cf,company,src,lines:L,elimination:true});
   };
   const offset=(d,amount,itemCost)=>{
    push(d,'Espejo intragrupo: compra',null,buyer,[['inv',amount],['apIc',-amount]]);
    push(d,'Eliminación de venta intragrupo',null,'elim',[['icElim',amount],['cogs',-itemCost],['inv',-(amount-itemCost)]]);
    push(d,'Eliminación de saldos recíprocos',null,'elim',[['apIc',amount],['ar',-amount]]);
   };
   offset(date,revenue,cost);
   let paid=0,returned=0;
   for(const event of events){
    if(asOf&&event.date>asOf)continue;
    const amounts=sums([event]);
    if(event.src.type==='devolucion'){
     offset(event.date,-amounts.ret,amounts.cogs);
     returned-=amounts.ar;
    }else if(event.src.type==='pago'){
     const amount=amounts.cash;
     paid+=amount;
     push(event.date,'Eliminación de cobros intragrupo','op',buyer,[['apIc',amount],['cash',-amount]]);
     push(event.date,'Eliminación de saldos recíprocos',null,'elim',[['ar',amount],['apIc',-amount]]);
    }
   }
   if(posted.salesTax||posted.ship)issues.push({company:seller,type:'intragrupo',ref:id,detail:'Venta intragrupo con ITBIS o envío: solo se eliminan los bienes'});
   elims.push({sale:id,seller,buyer,date,revenue,cost,unrealized:revenue-cost,paid,outstanding:posted.ar-returned-paid});
  }
 }
 for(const co of companies){const p=Math.min(100,Math.max(0,num(co.participacion??100)));if(p<100)nciRows.push({id:co.id,name:co.name,own:p});}
 all.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.n-b.n);
 return{entries:all,issues,eliminations:elims,nci:nciRows,books,links:active};
}

/* ───────── 3 · Saldos ───────── */
function sums(entries,{from=null,to=null,company=null,accounts=null}={}){
 const s={};for(const k in ACCOUNTS)s[k]=0;
 for(const e of entries){if(to&&e.date>to)continue;if(from&&e.date<from)continue;if(company&&e.company!==company)continue;for(const [a,v] of e.lines)if(!accounts||accounts.has(a))s[a]+=v;}
 return s;
}
const dayBefore=iso=>addDays(iso,-1);

/* Estado de resultados a partir de movimientos del período (débito +). Función pura reutilizable. */
function incomeFrom(m){
 const revenueGross=-(m.revGross||0),shipping=-(m.ship||0),discounts=m.disc||0,returns=m.ret||0,salesTax=m.salesTax||0,icElim=m.icElim||0;
 const netRevenue=revenueGross+shipping-discounts-returns-salesTax-icElim;
 const cogs=m.cogs||0,shrink=m.shrink||0,directCosts=cogs+shrink;
 const grossProfit=netRevenue-directCosts;
 const rd=m.rd||0,sm=m.sm||0,ga=m.ga||0,da=m.da||0,opex=rd+sm+ga+da;
 const ebit=grossProfit-opex;
 const daInEbit=m.daInEbit??da;
 const ebitda=ebit+daInEbit;
 const finIncome=-(m.finInc||0),finExpense=m.finExp||0,other=-(m.other||0);
 const ebt=ebit+finIncome-finExpense+other;
 const tax=m.incTax||0,netIncome=ebt-tax;
 return{revenueGross,shipping,discounts,returns,salesTax,icElim,netRevenue,cogs,shrink,directCosts,grossProfit,rd,sm,ga,da,opex,ebit,ebitda,finIncome,finExpense,other,ebt,tax,netIncome};
}
/* Totales de balance a partir de secciones de líneas [nombre, importe]. Función pura (la usan el balance de Öken y las pruebas de referencia). */
function balanceSummary(sec){
 const t=k=>(sec[k]||[]).reduce((a,l)=>a+l[1],0);
 const currentAssets=t('currentAssets'),nonCurrentAssets=t('nonCurrentAssets'),currentLiabilities=t('currentLiabilities'),nonCurrentLiabilities=t('nonCurrentLiabilities'),equity=t('equity');
 const totalAssets=currentAssets+nonCurrentAssets,totalLiabilities=currentLiabilities+nonCurrentLiabilities;
 return{currentAssets,nonCurrentAssets,totalAssets,currentLiabilities,nonCurrentLiabilities,totalLiabilities,equity,liabilitiesAndEquity:totalLiabilities+equity,difference:totalAssets-(totalLiabilities+equity)};
}
/* Resumen del flujo de efectivo. Función pura. */
function cashFlowSummary({begin=0,operating=0,investing=0,financing=0,fx=0,capex=0}){const change=operating+investing+financing+fx;return{begin,operating,investing,financing,fx,change,end:begin+change,capex,freeCashFlow:operating-capex};}
/* Balance a una fecha a partir de saldos acumulados. */
function balanceFrom(b,{debtCurrent=0,nci=0}={}){
 const cash=b.cash,ar=b.ar+b.arIc,inv=b.inv;
 const finAssets=b.finAsset||0,ppe=b.ppe+b.ppeDep,intangibles=b.intang+b.intangAm;
 const ap=neg(b.ap+b.apIc),taxPay=neg(b.taxPay),debt=neg(b.debt),dc=Math.min(Math.max(0,debtCurrent),Math.max(0,debt));
 const capital=neg(b.capital),distributions=b.dist;
 let pnl=0;for(const k of PNL)pnl+=b[k]||0;const cumulativeIncome=neg(pnl);
 const retained=cumulativeIncome-distributions;
 const sections={currentAssets:[['cash',cash],['ar',ar],['inv',inv]],nonCurrentAssets:[['ppe',ppe],['intangibles',intangibles],...(finAssets?[['finAssets',finAssets]]:[])],currentLiabilities:[['ap',ap],['taxPay',taxPay],['debtCurrent',dc]],nonCurrentLiabilities:[['debtNonCurrent',debt-dc]],equity:[['capital',capital],['retained',retained]]};
 const S=balanceSummary(sections);
 return{cash,ar,inv,ppe,intangibles,ap,taxPay,debtCurrent:dc,debtNonCurrent:debt-dc,debt,capital,distributions,cumulativeIncome,retained,nci,...S,equityOwners:S.equity-nci,sections};
}
/* Flujo de efectivo directo por naturaleza del asiento. */
const CF_ORDER={op:['Cobros a clientes','Reembolsos a clientes','Pagos a proveedores','Gastos operativos pagados','Intereses pagados','Ingresos financieros cobrados','Impuestos sobre la renta pagados','Otros cobros','Otros pagos','Eliminación de cobros intragrupo'],inv:['Inversiones en activos (CAPEX)','Venta de activos'],fin:['Capital inicial','Aportes de capital','Distribuciones a propietarios','Préstamos recibidos','Amortización de préstamos']};
function cashFlowFrom(entries,from,to){
 const begin=sums(entries,{to:dayBefore(from),accounts:new Set(['cash'])}).cash;
 const by={op:new Map(),inv:new Map(),fin:new Map()},unclassified=[];
 for(const e of entries){if(e.date<from||e.date>to)continue;const c=e.lines.filter(l=>l[0]==='cash').reduce((a,l)=>a+l[1],0);if(!c)continue;const k=e.cf in by?e.cf:null;if(!k){unclassified.push(e);continue}by[k].set(e.kind,(by[k].get(e.kind)||0)+c);}
 const list=k=>[...by[k]].sort((a,b)=>{const o=CF_ORDER[k];return (o.indexOf(a[0])+99)%99-(o.indexOf(b[0])+99)%99});
 const tot=k=>[...by[k].values()].reduce((a,b)=>a+b,0);
 const capex=-(by.inv.get('Inversiones en activos (CAPEX)')||0);
 return{...cashFlowSummary({begin,operating:tot('op'),investing:tot('inv'),financing:tot('fin'),fx:0,capex}),lines:{op:list('op'),inv:list('inv'),fin:list('fin')},unclassified:unclassified.length};
}
/* Método indirecto: resultado neto + partidas sin efectivo + variación de capital de trabajo. */
function indirectFrom(entries,from,to,inc){
 const s0=sums(entries,{to:dayBefore(from)}),s1=sums(entries,{to});
 const d=k=>(s1[k]||0)-(s0[k]||0);
 let inKind=0;for(const e of entries){if(e.date<from||e.date>to||e.lines.some(l=>l[0]==='cash'))continue;for(const [a,v] of e.lines)if(a==='capital'||a==='dist')inKind-=v;}
 const rows=[['Resultado neto',inc.netIncome],['Depreciación y amortización',inc.da],['Aportes no monetarios (inventario aportado)',inKind],['Variación de cuentas por cobrar',-(d('ar')+d('arIc'))],['Variación de inventarios',-d('inv')],['Variación de cuentas por pagar',-(d('ap')+d('apIc'))],['Variación de ITBIS por pagar',-d('taxPay')]];
 return{rows,total:rows.reduce((a,r)=>a+r[1],0)};
}
/* Cambios en el patrimonio del período. */
function equityChangesFrom(entries,from,to,inc,{nciOpen=0,nciClose=0}={}){
 const b0=balanceFrom(sums(entries,{to:dayBefore(from)})),m=sums(entries,{from,to});
 const contributions=-m.capital,distributions=m.dist;
 return{openCapital:b0.capital,openRetained:b0.retained,open:b0.equity,contributions,distributions,netIncome:inc.netIncome,close:b0.equity+contributions-distributions+inc.netIncome,nciOpen,nciClose};
}
/* Deuda corriente a una fecha: saldos de préstamos con vencimiento en los 12 meses siguientes. */
function debtCurrentAt(companies,asOf){
 let cur=0;const horizon=addDays(asOf,365);
 for(const co of companies){const corp=co.data?.finanzasCorp||[];for(const l of corp.filter(m=>m.tipo==='prestamo'&&String(m.fecha).slice(0,10)<=asOf)){const paid=corp.filter(m=>m.tipo==='amortizacion'&&m.prestamoId===l.id&&String(m.fecha).slice(0,10)<=asOf).reduce((a,m)=>a+C(m.monto),0);const bal=C(l.monto)-paid;if(bal>0&&l.vencimiento&&String(l.vencimiento).slice(0,10)<=horizon)cur+=bal;}}
 return cur;
}

/* ───────── 4 · Estados completos de un alcance ───────── */
function statements(book,companies,{from,to}){
 const E=book.entries;
 const inc=incomeFrom(sums(E,{from,to}));
 /* Participaciones no controladoras: sobre los libros individuales (antes de eliminaciones). */
 let nciIncome=0,nciEquity=0,nciEquityOpen=0;
 for(const r of book.nci){const b=book.books.get(r.id);if(!b)continue;const share=(100-r.own)/100;nciIncome+=Math.round(incomeFrom(sums(b.entries,{from,to})).netIncome*share);nciEquity+=Math.round(balanceFrom(sums(b.entries,{to})).equity*share);nciEquityOpen+=Math.round(balanceFrom(sums(b.entries,{to:dayBefore(from)})).equity*share);}
 inc.nciIncome=nciIncome;inc.netIncomeOwners=inc.netIncome-nciIncome;
 const bal=balanceFrom(sums(E,{to}),{debtCurrent:debtCurrentAt(companies,to),nci:nciEquity});
 const balOpen=balanceFrom(sums(E,{to:dayBefore(from)}),{debtCurrent:debtCurrentAt(companies,dayBefore(from)),nci:nciEquityOpen});
 const cf=cashFlowFrom(E,from,to),ind=indirectFrom(E,from,to,inc),eq=equityChangesFrom(E,from,to,inc,{nciOpen:nciEquityOpen,nciClose:nciEquity});
 const checks=[
  ['Activos = Pasivos + Patrimonio',bal.totalAssets,bal.liabilitiesAndEquity],
  ['Efectivo final del flujo = efectivo del balance',cf.end,bal.cash],
  ['Efectivo inicial del flujo = efectivo del balance de apertura',cf.begin,balOpen.cash],
  ['Flujo operativo directo = indirecto',cf.operating,ind.total],
  ['Patrimonio final del estado de cambios = balance',eq.close,bal.equity],
  ['Beneficio operativo = beneficio bruto − gastos operativos',inc.grossProfit-inc.opex,inc.ebit],
  ['Beneficio neto = antes de impuestos − impuestos',inc.ebt-inc.tax,inc.netIncome]
 ].map(([name,a,b])=>({name,a,b,diff:a-b,ok:a===b}));
 return{income:inc,balance:bal,balanceOpen:balOpen,cashFlow:cf,indirect:ind,equity:eq,checks};
}

/* ───────── 5 · Series mensuales (resultados y caja) por empresa ───────── */
function monthlySeries(entries,{from,to}){
 const map=new Map();
 const get=(m,c)=>{const k=m+'|'+c;if(!map.has(k)){const s={};for(const a in ACCOUNTS)s[a]=0;s.cashIn=0;s.cashOut=0;s.collected=0;s.spent=0;map.set(k,{month:m,company:c,s})}return map.get(k).s};
 for(const e of entries){if(e.date<from||e.date>to)continue;const s=get(monthOf(e.date),e.company);for(const [a,v] of e.lines){if(PNL.has(a))s[a]+=v;if(a==='cash'){if(v>0)s.cashIn+=v;else s.cashOut-=v;}}
  if(e.kind==='Cobros a clientes'||e.kind==='Reembolsos a clientes')s.collected+=e.lines.find(l=>l[0]==='cash')[1];
  if(e.src.type==='egreso')s.spent+=-e.lines.find(l=>l[0]==='cash')[1];}
 return [...map.values()];
}
function monthsBetween(from,to){const out=[];let m=monthOf(from);const end=monthOf(to);while(m<=end){out.push(m);const [y,mm]=m.split('-').map(Number);const t=new Date(y,mm,1);m=t.getFullYear()+'-'+pad(t.getMonth()+1);}return out;}

/* ───────── 6 · Períodos ───────── */
const PERIODS=[['month','Mes actual'],['quarter','Trimestre'],['semester','Semestre'],['year','Año'],['ytd','Acumulado del año (YTD)'],['ttm','Últimos 12 meses (TTM)'],['all','Histórico'],['custom','Personalizado']];
function periodRange(kind,asOf,{from,to,first}={}){
 const p=parse(asOf),y=p.y,m=p.m;let start,end,months;
 if(kind==='month'){start=isoOf(y,m,1);end=isoOf(y,m,lastDay(y,m));months=1}
 else if(kind==='quarter'){const q=Math.floor(m/3)*3;start=isoOf(y,q,1);end=isoOf(y,q+2,lastDay(y,q+2));months=3}
 else if(kind==='semester'){const s=m<6?0:6;start=isoOf(y,s,1);end=isoOf(y,s+5,lastDay(y,s+5));months=6}
 else if(kind==='year'){start=isoOf(y,0,1);end=isoOf(y,11,31);months=12}
 else if(kind==='ytd'){start=isoOf(y,0,1);end=asOf;months=12}
 else if(kind==='ttm'){start=addDays(addMonths(asOf,-12),1);end=asOf;months=12}
 else if(kind==='custom'&&from&&to){start=from<to?from:to;end=from<to?to:from;months=null}
 else{start=first||addMonths(asOf,-12);end=asOf;months=null;kind='all'}
 const effectiveEnd=end>asOf?asOf:end;
 return{kind,start,end,effectiveEnd,complete:end<=asOf,months};
}
/* Período comparable: anterior equivalente o mismo período del año anterior, con el mismo corte si el actual está incompleto. */
function comparableRange(r,mode='prev'){
 if(r.kind==='all')return null;
 if(r.kind==='custom'||!r.months){const len=daysBetween(r.start,r.effectiveEnd);if(mode==='yoy')return{start:addMonths(r.start,-12),end:addMonths(r.effectiveEnd,-12),cut:true};const end=dayBefore(r.start);return{start:addDays(end,-len),end,cut:true};}
 const k=mode==='yoy'?12:(['ytd','ttm'].includes(r.kind)?12:r.months);
 const start=addMonths(r.start,-k),end=r.complete?addMonths(r.end,-k,{endOfMonth:isEndOfMonth(r.end)}):addMonths(r.effectiveEnd,-k,{endOfMonth:isEndOfMonth(r.effectiveEnd)&&r.effectiveEnd===r.end});
 return{start,end,cut:!r.complete||r.kind==='ytd'};
}

/* ───────── 7 · Métricas ───────── */
const ratio=(a,b)=>(b===0||b===null||b===undefined||!Number.isFinite(a)||!Number.isFinite(b))?null:a/b;
const pct=(a,b)=>{const r=ratio(a,b);return r===null?null:r*100};
/* Crecimiento: base válida = anterior distinta de cero y positiva (una base negativa invierte el signo y no se interpreta). */
function growth(cur,prev){if(prev===null||prev===undefined)return{value:null,reason:'Sin período comparable'};if(prev===0)return{value:null,reason:cur===0?'Sin cambio (base cero)':'Base anterior cero'};if(prev<0)return{value:null,reason:'Base anterior negativa'};return{value:(cur-prev)/prev*100,reason:''};}
function cagr(first,last,years){if(!(first>0)||!(last>0)||!(years>0))return null;return(Math.pow(last/first,1/years)-1)*100;}
const share=(x,total)=>total>0?x/total*100:null;
const avg=(a,b)=>(a+b)/2;
function metrics(st,{days}={}){
 const i=st.income,b=st.balance,b0=st.balanceOpen,cf=st.cashFlow;
 const avgAssets=avg(b.totalAssets,b0.totalAssets),avgEquityOwners=avg(b.equityOwners,b0.equityOwners);
 const effTax=i.ebt>0&&i.tax>=0?Math.min(1,i.tax/i.ebt):0,nopat=i.ebit*(1-effTax);
 const invested=e=>e.debt+e.equity-e.cash,avgInvested=avg(invested(b),invested(b0));
 const contribution=i.netRevenue-i.directCosts,cmRatio=ratio(contribution,i.netRevenue),fixed=i.opex;
 const D=days||365;
 const avgAR=avg(b.ar,b0.ar),avgInv=avg(b.inv,b0.inv),avgAP=avg(b.ap,b0.ap);
 const dso=i.netRevenue>0?avgAR/i.netRevenue*D:null,dio=i.directCosts>0?avgInv/i.directCosts*D:null,dpo=i.directCosts>0?avgAP/i.directCosts*D:null;
 return{
  grossMargin:pct(i.grossProfit,i.netRevenue),operatingMargin:pct(i.ebit,i.netRevenue),netMargin:pct(i.netIncome,i.netRevenue),ebitdaMargin:pct(i.ebitda,i.netRevenue),contributionMargin:pct(contribution,i.netRevenue),
  roa:avgAssets>0?pct(i.netIncome,avgAssets):null,roe:avgEquityOwners>0?pct(i.netIncomeOwners,avgEquityOwners):null,roic:avgInvested>0?pct(nopat,avgInvested):null,nopat,effectiveTaxRate:effTax*100,investedCapital:invested(b),
  breakEvenRevenue:cmRatio>0?Math.round(fixed/cmRatio):null,
  workingCapital:b.currentAssets-b.currentLiabilities,currentRatio:ratio(b.currentAssets,b.currentLiabilities),quickRatio:ratio(b.currentAssets-b.inv,b.currentLiabilities),cashRatio:ratio(b.cash,b.currentLiabilities),
  cashConversion:i.netIncome>0?ratio(cf.operating,i.netIncome):null,freeCashFlow:cf.freeCashFlow,
  dso,dio,dpo,ccc:dso!==null&&dio!==null&&dpo!==null?dso+dio-dpo:null,
  debtToEquity:b.equity>0?ratio(b.debt,b.equity):null,equityRatio:b.totalAssets>0?pct(b.equity,b.totalAssets):null,
  selfFinancing:(cf.capex+Math.max(0,-(st.cashFlow.lines.fin.find(x=>x[0]==='Amortización de préstamos')?.[1]||0)))>0?ratio(cf.operating,cf.capex+Math.max(0,-(st.cashFlow.lines.fin.find(x=>x[0]==='Amortización de préstamos')?.[1]||0))):null
 };
}
/* VAN y TIR de flujos fechados (montos en céntimos, signo según el inversionista). */
function npv(rate,flows){if(!flows.length)return null;const t0=flows[0].date;return flows.reduce((a,f)=>a+f.amount/Math.pow(1+rate,daysBetween(t0,f.date)/365),0);}
function irr(flows){if(flows.length<2||!flows.some(f=>f.amount<0)||!flows.some(f=>f.amount>0))return null;let lo=-0.99,hi=10;const f=r=>npv(r,flows);let flo=f(lo),fhi=f(hi);if(flo*fhi>0)return null;for(let k=0;k<200;k++){const mid=(lo+hi)/2,fm=f(mid);if(Math.abs(fm)<0.5)return mid*100;if(flo*fm<0){hi=mid;fhi=fm}else{lo=mid;flo=fm}}return(lo+hi)/2*100;}
/* Concentración: índice Herfindahl-Hirschman (0–10 000) y Pareto. */
function hhi(values){const pos=values.filter(v=>v>0),t=pos.reduce((a,b)=>a+b,0);if(!t)return null;return Math.round(pos.reduce((a,v)=>a+Math.pow(v/t*100,2),0));}
function pareto(items){const sorted=items.filter(x=>x.value>0).sort((a,b)=>b.value-a.value),t=sorted.reduce((a,x)=>a+x.value,0);let acc=0;return sorted.map(x=>{acc+=x.value;return{...x,share:t?x.value/t*100:0,cumulative:t?acc/t*100:0}});}
/* Regresión lineal de una serie. */
function regression(ys){const k=ys.length;if(k<2)return null;const mx=(k-1)/2,my=ys.reduce((a,b)=>a+b,0)/k;let sxy=0,sxx=0;ys.forEach((v,i)=>{sxy+=(i-mx)*(v-my);sxx+=(i-mx)**2});const b=sxx?sxy/sxx:0,a=my-b*mx;const res=ys.map((v,i)=>v-(a+b*i));const sd=k>2?Math.sqrt(res.reduce((s,e)=>s+e*e,0)/(k-2)):0;return{a,b,sd,at:i=>a+b*i,n:k};}

/* ───────── 8 · Diccionario de métricas ───────── */
const DICTIONARY=[
 ['netRevenue','Ingresos netos','Ventas devengadas después de descuentos, devoluciones, ITBIS incluido y eliminaciones intragrupo.','Ingresos brutos + envíos − descuentos − devoluciones − ITBIS − eliminaciones','Ventas confirmadas y devoluciones','Asiento','RD$','Sin ventas = 0','Suma'],
 ['grossProfit','Beneficio bruto','Ingresos netos menos costos directos.','Ingresos netos − (costo FIFO + mermas)','Ventas, lotes FIFO y ajustes','Asiento','RD$','—','Suma'],
 ['grossMargin','Margen bruto','Proporción de ingresos que queda tras los costos directos.','Beneficio bruto / Ingresos netos × 100','Estado de resultados','Período','%','Ingresos netos = 0 → no calculable','Cociente de sumas (nunca promedio de porcentajes)'],
 ['ebit','Beneficio operativo','Beneficio bruto menos gastos operativos (incluye D&A).','Beneficio bruto − (I+D + ventas y marketing + generales + D&A)','Gastos por categoría y activos','Período','RD$','—','Suma'],
 ['netIncome','Beneficio neto','Resultado después de financieros, otros e impuesto sobre la renta.','Resultado antes de impuestos − impuestos','Estado de resultados','Período','RD$','—','Suma'],
 ['netMargin','Margen neto','Beneficio neto por cada peso de ingreso neto.','Beneficio neto / Ingresos netos × 100','Estado de resultados','Período','%','Ingresos netos = 0 → no calculable','Cociente de sumas'],
 ['operatingMargin','Margen operativo','Beneficio operativo por cada peso de ingresos.','Beneficio operativo / Ingresos × 100','Estado de resultados','Período','%','Ingresos netos = 0 → no calculable','Cociente de sumas'],
 ['contributionMargin','Margen de contribución','Ingreso que queda tras costos variables (costos directos).','(Ingresos netos − costos directos) / Ingresos netos × 100','Estado de resultados','Período','%','Ingresos netos = 0 → no calculable','Cociente de sumas'],
 ['roa','ROA','Rentabilidad sobre activos promedio.','Beneficio neto / ((Activos inicio + Activos cierre)/2) × 100','Resultados y balance','Período','%','Activos promedio ≤ 0 → no calculable','Cociente de sumas'],
 ['roe','ROE','Rentabilidad sobre el patrimonio de los propietarios.','Beneficio atribuible / Patrimonio atribuible promedio × 100','Resultados y balance','Período','%','Patrimonio promedio ≤ 0 → no calculable','Cociente de sumas'],
 ['roic','ROIC','Rentabilidad sobre el capital invertido.','Beneficio operativo después de impuestos / Capital invertido promedio × 100. Capital invertido = deuda + patrimonio − efectivo','Resultados y balance','Período','%','Capital invertido ≤ 0 → no calculable','Cociente de sumas'],
 ['breakEven','Punto de equilibrio','Ingresos necesarios para cubrir los gastos operativos con el margen de contribución actual.','Gastos operativos / Margen de contribución (proporción)','Estado de resultados','Período','RD$','Margen de contribución ≤ 0 → no calculable','—'],
 ['freeCashFlow','Flujo de caja libre','Efectivo operativo menos inversiones en activos.','Flujo operativo − CAPEX','Flujo de efectivo','Período','RD$','—','Suma'],
 ['workingCapital','Capital de trabajo','Recursos corrientes netos.','Activos corrientes − Pasivos corrientes','Balance','Fecha de cierre','RD$','—','Saldo (no se suma entre períodos)'],
 ['currentRatio','Razón corriente','Cobertura de pasivos corrientes.','Activos corrientes / Pasivos corrientes','Balance','Fecha de cierre','veces','Pasivos corrientes = 0 → no calculable','Cociente de saldos'],
 ['quickRatio','Prueba ácida','Cobertura sin inventarios.','(Activos corrientes − Inventarios) / Pasivos corrientes','Balance','Fecha de cierre','veces','Pasivos corrientes = 0 → no calculable','Cociente de saldos'],
 ['cashConversion','Conversión de beneficio en efectivo','Cuánto del beneficio se convierte en efectivo operativo.','Flujo operativo / Beneficio neto','Flujo y resultados','Período','veces','Beneficio ≤ 0 → no calculable','Cociente de sumas'],
 ['ccc','Ciclo de conversión de efectivo','Días entre pagar inventario y cobrar ventas.','DSO + DIO − DPO; DSO = CxC promedio / ingresos netos × días; DIO = inventario promedio / costos directos × días; DPO = CxP promedio / costos directos × días','Balance y resultados','Período','días','Denominador 0 → no calculable','—'],
 ['growth','Crecimiento porcentual','Variación relativa frente a un período comparable.','(Actual − Anterior) / Anterior × 100','Cualquier métrica en RD$','Período','%','Anterior = 0 o negativo → no calculable','—'],
 ['cagr','CAGR','Crecimiento anual compuesto.','(Final / Inicial)^(1/años) − 1','Series anuales','Año','%','Inicial o final ≤ 0 → no calculable','—'],
 ['share','Participación','Peso de un elemento en un total comparable.','Valor / Total × 100','Cualquier suma','Período','%','Total ≤ 0 → no calculable','—'],
 ['hhi','Concentración (HHI)','Índice Herfindahl-Hirschman de la distribución.','Σ (participación %)²','Ingresos por empresa o cliente','Período','0–10 000','Total 0 → no calculable','—']
].map(([id,name,definition,formula,source,granularity,unit,nulls,aggregation])=>({id,name,definition,formula,source,granularity,unit,nulls,aggregation,version:VERSION}));

const api={version:VERSION,ACCOUNTS,CATEGORY_MAP,CORP_TYPES,METHOD,DICTIONARY,PERIODS,
 companyLedger,consolidate,sums,incomeFrom,balanceFrom,balanceSummary,cashFlowSummary,cashFlowFrom,indirectFrom,statements,monthlySeries,monthsBetween,
 periodRange,comparableRange,growth,cagr,share,ratio,pct,metrics,npv,irr,hhi,pareto,regression,categoryAccount,
 util:{C,addMonths,addDays,daysBetween,monthOf,dayBefore,normKey,isoOf,lastDay}};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.OkenFinance=Object.freeze(api);
})(typeof window!=='undefined'?window:globalThis);
