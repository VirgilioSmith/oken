/* Öken 22.22 · Motor de activos (OkenAssets).
   Lógica financiera centralizada de la gestión patrimonial. Pura: no toca el DOM ni guarda nada; todo en céntimos enteros.
   La usan el libro contable (OkenFinance) y la interfaz de Patrimonio.

   Datos (todo aditivo; los registros históricos no se modifican):
   · Activo = registro `finanzasCorp` con tipo 'activo'. Campos opcionales: ext, categoria, subcategoria, serie, proveedor, fechaServicio,
     gastosCap, residual, metodo, unidadesTotales, plan, tipoUso, ubicacion, estadoFisico, estadoOper, garantiaHasta, seguroHasta,
     prestamoId, liquidacion, mejoraDe (capa capitalizable de otro activo).
   · Eventos = `activosEventos` [{id, activoId, fecha, tipo, ...}] con tipo ∈ estimacion | deterioro | valoracion | uso | venta | baja |
     ubicacion | transferencia | estado | mantenimiento | reparacion | ingreso | costo | nota.

   Reglas:
   · La depreciación nunca es efectivo ni gasto de consumo de la compra; la compra es Dr activo / Cr efectivo.
   · Cambios de vida útil o residual y deterioros son PROSPECTIVOS: los meses anteriores no se recalculan.
   · Valor contable (costo − depreciación − deterioro) ≠ valor de mercado ≠ valor de liquidación ≠ costo histórico. Las valoraciones de mercado
     son memoria: no generan asientos ni ingresos.
   · Venta: efectivo recibido y ganancia/pérdida (precio − valor contable) se registran por separado.
   · Un activo extendido se deprecia por meses completos desde el mes de puesta en funcionamiento; no se deprecia después del mes de su baja. */
(function(root){
'use strict';
const VERSION='22.22.0';
const num=v=>{const x=Number(v);return Number.isFinite(x)?x:0};
const C=v=>Math.round(num(v)*100)||0;
const pad=v=>String(v).padStart(2,'0');
const lastDay=(y,m)=>new Date(y,m+1,0).getDate();
const parse=s=>{const [y,m,d]=String(s).slice(0,10).split('-').map(Number);return{y,m:m-1,d}};
const isoOf=(y,m,d)=>y+'-'+pad(m+1)+'-'+pad(d);
function monthEnd(iso,k=0){const p=parse(iso),t=new Date(p.y,p.m+k,1);return isoOf(t.getFullYear(),t.getMonth(),lastDay(t.getFullYear(),t.getMonth()))}
const monthKey=iso=>String(iso).slice(0,7);
const monthsBetween=(a,b)=>{const x=parse(a),y=parse(b);return (y.y-x.y)*12+(y.m-x.m)};
const today=()=>{const d=new Date();return isoOf(d.getFullYear(),d.getMonth(),d.getDate())};

/* ───────── Clasificaciones: reglas propias de valoración, depreciación y comportamiento ───────── */
const CLASSES=[
 {id:'inmueble',label:'Inmuebles',grupo:'Propiedades',cuenta:'ppe',depreciable:true,metodo:'lineal',vida:480,nota:'Construcciones y mejoras. El terreno se registra aparte y no se deprecia.'},
 {id:'terreno',label:'Terrenos',grupo:'Propiedades',cuenta:'ppe',depreciable:false,metodo:'ninguno',vida:0,nota:'No depreciable: conserva su costo y solo admite deterioro o revalorización informativa.'},
 {id:'vehiculo',label:'Vehículos',grupo:'Equipos y transporte',cuenta:'ppe',depreciable:true,metodo:'lineal',vida:60,nota:'Depreciación por tiempo o por unidades (kilómetros).'},
 {id:'tecnologico',label:'Equipos tecnológicos',grupo:'Equipos y transporte',cuenta:'ppe',depreciable:true,metodo:'acelerada',vida:36,nota:'Obsolescencia rápida: suele convenir un método acelerado.'},
 {id:'maquinaria',label:'Maquinarias',grupo:'Equipos y transporte',cuenta:'ppe',depreciable:true,metodo:'lineal',vida:120,nota:'Puede depreciarse por unidades producidas.'},
 {id:'mobiliario',label:'Mobiliario',grupo:'Equipamiento',cuenta:'ppe',depreciable:true,metodo:'lineal',vida:120,nota:''},
 {id:'electrodomestico',label:'Electrodomésticos',grupo:'Equipamiento',cuenta:'ppe',depreciable:true,metodo:'lineal',vida:84,nota:''},
 {id:'comercial',label:'Equipos comerciales',grupo:'Equipamiento',cuenta:'ppe',depreciable:true,metodo:'lineal',vida:84,nota:'Vitrinas, cajas, balanzas y similares.'},
 {id:'financiero',label:'Activos financieros',grupo:'Inversiones',cuenta:'finAsset',depreciable:false,metodo:'ninguno',vida:0,nota:'No son activos fijos: no se deprecian. Su valor se actualiza con valoraciones informativas.'},
 {id:'digital',label:'Activos digitales',grupo:'Intangibles y digitales',cuenta:'intang',depreciable:true,metodo:'lineal',vida:36,nota:'Dominios, software y licencias; se amortizan.'},
 {id:'intangible',label:'Activos intangibles',grupo:'Intangibles y digitales',cuenta:'intang',depreciable:true,metodo:'lineal',vida:60,nota:'Marcas, patentes, derechos; se amortizan.'},
 {id:'inventario',label:'Inventarios comerciales',grupo:'Inventarios',cuenta:'inv',depreciable:false,metodo:'ninguno',vida:0,virtual:true,nota:'Se leen del módulo de Inventario (valor FIFO); no se registran ni se deprecian aquí.'},
 {id:'otro',label:'Otros activos',grupo:'Otros',cuenta:'ppe',depreciable:true,metodo:'lineal',vida:60,nota:''}
];
const CLASS_BY=Object.fromEntries(CLASSES.map(c=>[c.id,c]));
const METHODS=[
 {id:'legacy',label:'Lineal (registro original)',nota:'Método de los activos registrados antes de la gestión patrimonial: cuota constante, sin valor residual.'},
 {id:'lineal',label:'Lineal',nota:'Cuota constante: (valor contable − residual) / meses restantes.'},
 {id:'acelerada',label:'Acelerada (suma de dígitos)',nota:'Cuotas mensuales decrecientes: más depreciación al inicio de la vida útil.'},
 {id:'saldo_decreciente',label:'Saldo decreciente (doble)',nota:'Cada mes depre­cia 2 / vida útil del valor contable; el último mes llega al residual.'},
 {id:'unidades',label:'Unidades de producción',nota:'Depreciación proporcional al uso registrado (kilómetros, horas, unidades) sobre el total estimado.'},
 {id:'personalizada',label:'Personalizada',nota:'Porcentaje de la base depreciable por año de vida; debe sumar 100 %.'},
 {id:'ninguno',label:'No depreciable',nota:'Terrenos, inversiones y similares.'}
];
const classOf=m=>{
 if(m.categoria&&CLASS_BY[m.categoria])return CLASS_BY[m.categoria];
 if(m.clase==='intangible')return CLASS_BY.intangible;
 if(m.clase==='financiero')return CLASS_BY.financiero;
 return CLASS_BY.otro;
};
const accountsOf=m=>{const cuenta=classOf(m).cuenta;return cuenta==='intang'?{cost:'intang',acc:'intangAm'}:cuenta==='finAsset'?{cost:'finAsset',acc:null}:{cost:'ppe',acc:'ppeDep'}};

/* ───────── Eventos y capas ───────── */
const isAsset=m=>m&&m.tipo==='activo';
const rootId=(m,byId)=>{let x=m,g=0;while(x&&x.mejoraDe&&g++<5)x=byId.get(x.mejoraDe)||null;return x?x.id:m.id};
function indexOf(records){return new Map((records||[]).filter(isAsset).map(m=>[m.id,m]))}
function eventsFor(id,events){return (events||[]).filter(e=>e.activoId===id).sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha))||String(a.id).localeCompare(String(b.id)))}
const costOf=m=>C(m.monto)+C(m.gastosCap);
function disposalOf(m,ctx){
 const byId=ctx.byId||indexOf(ctx.records),rid=rootId(m,byId);
 return (ctx.events||[]).filter(e=>e.activoId===rid&&(e.tipo==='venta'||e.tipo==='baja')).sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha)))[0]||null;
}
/* Un activo usa este motor (en lugar del cálculo original) si fue creado con él o si tiene eventos que lo alteran. */
function usesEngine(m,ctx){
 if(!isAsset(m))return false;
 if(m.ext)return true;
 const byId=ctx.byId||indexOf(ctx.records),rid=rootId(m,byId);
 return (ctx.events||[]).some(e=>(e.activoId===m.id||e.activoId===rid)&&['estimacion','deterioro','venta','baja','uso'].includes(e.tipo));
}

/* ───────── Calendario de depreciación ───────── */
function schedule(m,ctx){
 const asOf=ctx.asOf||today(),own=eventsFor(m.id,ctx.events);
 const disp=disposalOf(m,ctx),D=disp?String(disp.fecha).slice(0,10):null;
 const cost=costOf(m),method=m.metodo||'legacy',cls=classOf(m);
 const start=String(m.fechaServicio||m.fecha).slice(0,10);
 const life0=Math.max(0,Math.round(num(m.vidaUtilMeses)));
 let res=Math.min(C(m.residual),cost),life=life0,remaining=life0,book=cost,accum=0,impairTot=0;
 const rows=[],impairs=[];
 const est=own.filter(e=>e.tipo==='estimacion'),imp=own.filter(e=>e.tipo==='deterioro'),uso=own.filter(e=>e.tipo==='uso');
 let ei=0,ii=0,legacyOff=false;
 const toLinear=k=>{if(method==='legacy'&&!legacyOff){legacyOff=true;remaining=Math.max(0,life0-k)}};
 const noDep=method==='ninguno'||(!cls.depreciable&&method==='legacy'&&!m.ext);
 const timeBased=method!=='unidades';
 const maxK=timeBased?Math.max(life0,0)+est.reduce((a,e)=>a+Math.max(0,num(e.vidaUtilMeses)),0)+12:Math.max(0,monthsBetween(start,asOf)+1);
 const legacyBase=life0>0?Math.floor(cost/life0):0;
 const plan=Array.isArray(m.plan)?m.plan.map(num):null,planBase=Math.max(0,cost-res);
 const unitsTotal=num(m.unidadesTotales);
 let usedMonths=0;
 for(let k=0;k<=maxK;k++){
  const me=monthEnd(start,k);
  if(me>asOf)break;
  if(D&&me>D)break;
  /* Eventos que modifican la base a partir de este mes (prospectivo) */
  while(ei<est.length&&String(est[ei].fecha).slice(0,10)<=me){const e=est[ei++];toLinear(k);if(e.vidaUtilMeses!==undefined&&e.vidaUtilMeses!==''&&e.vidaUtilMeses!==null){life=Math.max(1,Math.round(num(e.vidaUtilMeses)));remaining=life}if(e.residual!==undefined&&e.residual!==''&&e.residual!==null)res=Math.min(C(e.residual),book)}
  while(ii<imp.length&&String(imp[ii].fecha).slice(0,10)<=me){const e=imp[ii++];toLinear(k);const amt=Math.min(Math.max(0,C(e.monto)),Math.max(0,book-res));if(amt>0){book-=amt;impairTot+=amt;impairs.push({date:String(e.fecha).slice(0,10),amount:amt,id:e.id})}}
  if(noDep)break;
  let dep=0;
  if(method==='legacy'&&!legacyOff){if(k>=life0)break;dep=k===life0-1?cost-legacyBase*(life0-1):legacyBase;dep=Math.min(dep,book)}
  else if(method==='unidades'){
   const ym=monthKey(me),u=uso.filter(e=>monthKey(e.fecha)===ym).reduce((a,e)=>a+num(e.unidades),0);
   dep=unitsTotal>0?Math.floor((cost-C(m.residual))*u/unitsTotal):0;dep=Math.min(dep,Math.max(0,book-res));usedMonths++;
  }else{
   if(remaining<=0)break;
   const base=Math.max(0,book-res);
   if(remaining<=1)dep=base;
   else if(method==='lineal'||method==='legacy')dep=Math.floor(base/remaining);
   else if(method==='acelerada')dep=Math.floor(2*base/(remaining+1));
   else if(method==='saldo_decreciente')dep=Math.min(base,Math.floor(book*2/Math.max(1,life)));
   else if(method==='personalizada'&&plan){const y=Math.floor(k/12);dep=Math.min(base,Math.floor(planBase*num(plan[y]||0)/100/12))}
   else dep=Math.floor(base/remaining);
   dep=Math.min(Math.max(0,dep),base);
   remaining--;
  }
  book-=dep;accum+=dep;
  rows.push({date:me,month:monthKey(me),dep,accum,book});
 }
 return {rows,impairs,cost,res:C(m.residual),accum,impair:impairTot,book,method,disposal:disp,disposalDate:D,fullyDepreciated:rows.length>0&&book<=Math.min(res,book)&&remaining<=0};
}

/* Estado del activo a una fecha: costo, depreciación acumulada, deterioro, valor contable (o salida). */
function stateAt(m,ctx,date){
 const rid=rootId(m,ctx.byId||indexOf(ctx.records));
 if(String(m.fecha).slice(0,10)>date)return null;
 const disp=disposalOf(m,ctx),D=disp?String(disp.fecha).slice(0,10):null;
 const sch=usesEngine(m,ctx)?schedule(m,{...ctx,asOf:date}):legacySchedule(m,date);
 const out=D&&D<=date;
 const cost=costOf(m);
 const impAt=(sch.impairs||[]).filter(i=>i.date<=date).reduce((a,i)=>a+i.amount,0);
 return {id:m.id,rootId:rid,cost,accum:sch.accum,impair:impAt,book:out?0:cost-sch.accum-impAt,disposed:!!out,disposalDate:D,sale:out&&disp.tipo==='venta'?C(disp.precio):0,bookAtDisposal:out?cost-sch.accum-impAt:null,rows:sch.rows};
}
function legacySchedule(m,asOf){
 const a=C(m.monto),life=Math.max(0,Math.round(num(m.vidaUtilMeses))),rows=[];let accum=0;
 if(life>0){const base=Math.floor(a/life);for(let k=0;k<life;k++){const me=monthEnd(String(m.fecha).slice(0,10),k);if(me>asOf)break;const amt=k===life-1?a-base*(life-1):base;accum+=amt;rows.push({date:me,month:monthKey(me),dep:amt,accum,book:a-accum})}}
 return {rows,impairs:[],accum};
}

/* ───────── Plan para el libro contable (lo consume OkenFinance) ───────── */
function ledgerPlan(m,ctx){
 const asOf=ctx.asOf||'9999-12-31',sch=schedule(m,{...ctx,asOf});
 const disp=sch.disposal,D=sch.disposalDate,cost=costOf(m),a=accountsOf(m);
 const out={purchase:cost,dep:sch.rows.map((r,i)=>({date:r.date,amount:r.dep,n:i+1})).filter(r=>r.amount>0),impair:sch.impairs.filter(i=>i.date<=asOf),disposal:null,acc:a};
 if(disp&&D&&D<=asOf){
  const isLayer=!!m.mejoraDe,proceeds=disp.tipo==='venta'&&!isLayer?Math.max(0,C(disp.precio)):0;
  out.disposal={date:D,tipo:disp.tipo,cost,accum:sch.accum,impair:sch.impair,proceeds,book:cost-sch.accum-sch.impair,gain:proceeds-(cost-sch.accum-sch.impair)};
 }
 return out;
}

/* ───────── Proyección ───────── */
function projection(m,ctx,months){
 const asOf=ctx.asOf||today(),far=monthEnd(asOf,months);
 const base=usesEngine(m,ctx)?schedule(m,{...ctx,asOf:far}):{rows:legacySchedule(m,far).rows};
 return base.rows.filter(r=>r.date>asOf);
}

/* ───────── Valoraciones (memoria: no generan asientos) ───────── */
function valuationAt(m,events,date){
 const v=eventsFor(m.id,events).filter(e=>e.tipo==='valoracion'&&String(e.fecha).slice(0,10)<=date);
 const last=v[v.length-1];
 return last?{market:last.mercado===''||last.mercado===undefined?null:C(last.mercado),liquidation:last.liquidacion===''||last.liquidacion===undefined?(m.liquidacion?C(m.liquidacion):null):C(last.liquidacion),date:String(last.fecha).slice(0,10)}:{market:null,liquidation:m.liquidacion?C(m.liquidacion):null,date:null};
}

/* ───────── Financiamiento (la deuda se mantiene separada del activo) ───────── */
function loanInfo(m,records,asOf){
 if(!m.prestamoId)return null;
 const loan=(records||[]).find(r=>r.id===m.prestamoId&&r.tipo==='prestamo');if(!loan)return null;
 const within=r=>String(r.fecha).slice(0,10)<=asOf;
 const pays=(records||[]).filter(r=>r.prestamoId===loan.id&&within(r));
 const principal=C(loan.monto),paid=pays.filter(r=>r.tipo==='amortizacion').reduce((a,r)=>a+C(r.monto),0);
 const interest=pays.filter(r=>r.tipo==='interes').reduce((a,r)=>a+C(r.monto),0);
 const fees=pays.filter(r=>r.tipo==='otro_gasto'&&['comision','seguro'].includes(r.subtipo)).reduce((a,r)=>a+C(r.monto),0);
 const sharing=(records||[]).filter(r=>isAsset(r)&&r.prestamoId===loan.id&&!r.mejoraDe&&within({fecha:r.fecha}));
 const totalCost=sharing.reduce((a,r)=>a+costOf(r),0)||1,share=costOf(m)/totalCost;
 return {loan,principal,paid,outstanding:Math.max(0,principal-paid),interest,fees,share,outstandingShare:Math.round(Math.max(0,principal-paid)*share),interestShare:Math.round(interest*share),feesShare:Math.round(fees*share),financeCost:Math.round((interest+fees)*share)};
}

/* ───────── Cartera: una fila por activo (con sus capas) a una fecha ───────── */
const KIND={
 consumo:'Consumo',productivo:'Productivo',inversion:'Inversión'
};
function portfolio(data,asOf){
 const records=data.finanzasCorp||[],events=data.activosEventos||[],egresos=data.egresos||[];
 const byId=indexOf(records),ctx={records,events,byId,asOf};
 const roots=records.filter(r=>isAsset(r)&&!r.mejoraDe&&String(r.fecha).slice(0,10)<=asOf);
 const rows=roots.map(m=>{
  const layers=records.filter(r=>isAsset(r)&&r.mejoraDe===m.id&&String(r.fecha).slice(0,10)<=asOf);
  const parts=[m,...layers].map(x=>stateAt(x,ctx,asOf));
  const cost=parts.reduce((a,x)=>a+x.cost,0),accum=parts.reduce((a,x)=>a+x.accum,0),impair=parts.reduce((a,x)=>a+x.impair,0);
  const disposed=parts[0].disposed,book=disposed?0:cost-accum-impair;
  const val=valuationAt(m,events,asOf),cls=classOf(m);
  const own=eventsFor(m.id,events).filter(e=>String(e.fecha).slice(0,10)<=asOf);
  const mant=egresos.filter(e=>e.activoId===m.id&&String(e.fecha).slice(0,10)<=asOf).reduce((a,e)=>a+C(e.monto),0);
  const ingresos=own.filter(e=>e.tipo==='ingreso').reduce((a,e)=>a+C(e.monto),0),opcost=own.filter(e=>e.tipo==='costo').reduce((a,e)=>a+C(e.monto),0);
  const loan=loanInfo(m,records,asOf);
  const sch=usesEngine(m,ctx)?schedule(m,{...ctx,asOf}):null;
  const life=Math.max(0,Math.round(num(m.vidaUtilMeses)));
  const startIso=String(m.fechaServicio||m.fecha).slice(0,10),age=Math.max(0,monthsBetween(startIso,asOf));
  const ls=eventsFor(m.id,events),lastEst=ls.filter(e=>e.tipo==='estimacion').pop();
  const lifeNow=lastEst&&lastEst.vidaUtilMeses?Math.round(num(lastEst.vidaUtilMeses))+Math.max(0,monthsBetween(startIso,String(lastEst.fecha).slice(0,10))):life;
  const remaining=cls.depreciable&&m.metodo!=='ninguno'&&!disposed?Math.max(0,(lifeNow||life)-age):null;
  return {m,id:m.id,nombre:m.concepto||m.id,cls,categoria:cls.id,cost,accum,impair,book,disposed,disposal:disposalOf(m,ctx),market:disposed?null:val.market,liquidation:disposed?null:val.liquidation,valDate:val.date,
   uso:m.tipoUso||'consumo',mantenimiento:mant,ingresos,costos:opcost,loan,age,remaining,layers,method:m.metodo||'legacy',moneda:m.moneda||'DOP',start:startIso,
   insuranceUntil:m.seguroHasta||'',warrantyUntil:m.garantiaHasta||'',estadoOper:m.estadoOper||'En operación',estadoFisico:m.estadoFisico||'',ubicacion:m.ubicacion||''};
 });
 return rows;
}

/* ───────── Evolución: valores históricos reales de cada mes (no el valor actual aplicado hacia atrás) ───────── */
function evolution(data,{from,to,projectMonths=0,asOf,currency='DOP'}){
 const records=data.finanzasCorp||[],events=data.activosEventos||[],byId=indexOf(records);
 const assets=records.filter(r=>isAsset(r)&&!r.mejoraDe&&(r.moneda||'DOP')===currency);
 const out=[];let k=0;
 const end=monthEnd(to||asOf,projectMonths);
 for(let me=monthEnd(from,0);me<=end;me=monthEnd(from,++k)){
  const isProj=me>asOf,date=isProj?me:(me>asOf?asOf:me);
  const ctx={records,events,byId,asOf:me};
  let cost=0,accum=0,impair=0,book=0,market=0,marketCover=0,count=0,acq=0,acqAmt=0,sales=0,salesAmt=0,gain=0,dep=0,reval=0;
  for(const m of assets){
   const layers=records.filter(r=>isAsset(r)&&r.mejoraDe===m.id);
   const members=[m,...layers];
   const started=String(m.fecha).slice(0,10);
   if(started>me)continue;
   const states=members.map(x=>stateAt(x,ctx,me)).filter(Boolean);
   const dsp=disposalOf(m,ctx),D=dsp?String(dsp.fecha).slice(0,10):null;
   if(monthKey(started)===monthKey(me)){acq++;acqAmt+=states[0].cost}
   for(const l of layers)if(monthKey(l.fecha)===monthKey(me)){acqAmt+=costOf(l)}
   if(D&&monthKey(D)===monthKey(me)){sales++;salesAmt+=dsp.tipo==='venta'?C(dsp.precio):0;gain+=(dsp.tipo==='venta'?C(dsp.precio):0)-states.reduce((a,x)=>a+(x.bookAtDisposal||0),0)}
   if(D&&D<=me)continue;
   count++;
   const c=states.reduce((a,x)=>a+x.cost,0),ac=states.reduce((a,x)=>a+x.accum,0),im=states.reduce((a,x)=>a+x.impair,0);
   cost+=c;accum+=ac;impair+=im;book+=c-ac-im;
   const pm=monthEnd(from,k-1),prev=k>0?states.map(x=>x.rows.filter(r=>r.date<=pm).pop()?.accum||0).reduce((a,b)=>a+b,0):0;
   dep+=Math.max(0,ac-prev);
   const v=valuationAt(m,events,me);if(v.market!==null){market+=v.market;marketCover++}
  }
  out.push({month:monthKey(me),date:me,projected:isProj,count,cost,accum,impair,book,market,marketCover,acq,acqAmt,sales,salesAmt,gain,dep});
 }
 return out;
}

/* ───────── Rentabilidad y costo total de propiedad ───────── */
function profitability(row,asOf){
 const start=row.start,months=Math.max(1,monthsBetween(start,asOf)),finance=row.loan?row.loan.financeCost:0;
 const net=row.ingresos-row.costos-row.mantenimiento-finance;
 const invested=row.cost,roi=invested>0?net/invested:null;
 const perMonth=net/months,payback=net>0?Math.ceil(invested/perMonth):null;
 const annual=invested>0?(net/months*12)/invested:null;
 const tco=invested+row.costos+row.mantenimiento+finance;
 return {ingresos:row.ingresos,costos:row.costos,mantenimiento:row.mantenimiento,finance,net,roi,payback,annual,tco,months};
}

/* ───────── Inteligencia patrimonial ───────── */
const RULES={finVidaMeses:6,mantRatio:0.25,improductivoMeses:6,concentracion:0.40,vencimientoDias:60,valoracionVencidaMeses:12,ventaPlusvaliaPct:0.20};
function alerts(rows,asOf,rules=RULES){
 const R={...RULES,...rules},out=[],live=rows.filter(r=>!r.disposed&&r.moneda==='DOP');
 const add=(sev,id,titulo,que,porque,alt,refs)=>out.push({sev,id,titulo,que,porque,alt,refs});
 const daysTo=d=>d?Math.round((new Date(d+'T12:00:00')-new Date(asOf+'T12:00:00'))/864e5):null;
 const fmt=c=>'RD$ '+(c/100).toLocaleString('es-DO',{minimumFractionDigits:2,maximumFractionDigits:2});
 for(const r of live){
  if(r.remaining!==null&&r.remaining<=R.finVidaMeses&&r.estadoOper!=='Fuera de servicio')add(r.remaining<=0?'alta':'media','vida-'+r.id,`${r.nombre} está al final de su vida útil`,`Le quedan ${r.remaining} mes${r.remaining===1?'':'es'} de vida útil estimada (valor contable ${fmt(r.book)}).`,'Al terminar la vida útil deja de depreciarse y puede requerir sustitución o mayores gastos de mantenimiento.',['Planificar la sustitución y estimar su costo.','Revisar la estimación de vida útil si el activo sigue en buen estado (cambio prospectivo).','Evaluar su venta mientras conserve valor de mercado.'],[r.id]);
  if(r.cost>0&&r.mantenimiento/r.cost>R.mantRatio)add('media','mant-'+r.id,`${r.nombre} acumula mantenimiento elevado`,`El mantenimiento acumulado (${fmt(r.mantenimiento)}) es ${(100*r.mantenimiento/r.cost).toFixed(0)} % de su costo (umbral ${(R.mantRatio*100).toFixed(0)} %).`,'Cuando reparar cuesta cada vez más, el activo puede estar drenando más de lo que aporta.',['Comparar reparar frente a reemplazar en el simulador.','Programar mantenimiento preventivo.','Venderlo si aún tiene valor de mercado.'],[r.id]);
  if(r.uso==='productivo'&&r.ingresos===0&&r.age>=R.improductivoMeses)add('media','improd-'+r.id,`${r.nombre} no registra ingresos`,`Está marcado como productivo y lleva ${r.age} meses sin ingresos atribuidos.`,'Un activo productivo sin ingresos solo genera depreciación y costos.',['Registrar los ingresos que genera si existen.','Reasignarlo a un uso productivo.','Evaluar su venta o baja.'],[r.id]);
  if(r.loan&&r.loan.outstandingShare>0){const ref=r.market!==null?r.market:r.book;if(ref<r.loan.outstandingShare)add('alta','deuda-'+r.id,`${r.nombre} vale menos que su deuda`,`${r.market!==null?'Valor de mercado':'Valor contable'} ${fmt(ref)} frente a capital pendiente ${fmt(r.loan.outstandingShare)}.`,'El patrimonio neto asociado es negativo: vender el activo no cubriría la obligación.',['Abonar capital para reducir la exposición.','Renegociar plazo o tasa.','Mantener solo si genera ingresos que cubran la cuota.'],[r.id])}
  const wd=daysTo(r.warrantyUntil);if(r.warrantyUntil&&wd!==null&&wd<=R.vencimientoDias)add(wd<0?'media':'baja','gar-'+r.id,`Garantía de ${r.nombre} ${wd<0?'vencida':'por vencer'}`,wd<0?`Venció hace ${-wd} días.`:`Vence en ${wd} días (${r.warrantyUntil}).`,'Después del vencimiento, las reparaciones corren por cuenta del negocio.',['Hacer revisiones antes del vencimiento.','Evaluar extensión de garantía.'],[r.id]);
  const sd=daysTo(r.insuranceUntil);if(r.insuranceUntil&&sd!==null&&sd<=R.vencimientoDias)add(sd<0?'alta':'media','seg-'+r.id,`Seguro de ${r.nombre} ${sd<0?'vencido':'por vencer'}`,sd<0?`Venció hace ${-sd} días.`:`Vence en ${sd} días (${r.insuranceUntil}).`,'Un activo sin cobertura expone el patrimonio a pérdidas por siniestro.',['Renovar la póliza.','Comparar cotizaciones.'],[r.id]);
  if(!r.insuranceUntil&&r.cost>=500000&&r.cls.depreciable&&r.cls.id!=='intangible'&&r.cls.id!=='digital')add('baja','sinseg-'+r.id,`${r.nombre} no tiene seguro registrado`,`Valor contable ${fmt(r.book)} sin fecha de seguro.`,'Sin registro no se puede vigilar el vencimiento ni medir la exposición.',['Registrar la póliza o confirmar que no está asegurado.'],[r.id]);
  const monthsOld=r.valDate?monthsBetween(r.valDate,asOf):null;
  if(r.market!==null&&monthsOld!==null&&monthsOld>R.valoracionVencidaMeses)add('baja','val-'+r.id,`Valoración de ${r.nombre} desactualizada`,`La última valoración de mercado es de hace ${monthsOld} meses.`,'Un valor de mercado antiguo puede distorsionar el patrimonio estimado.',['Registrar una valoración nueva.'],[r.id]);
  if(r.market!==null&&r.book>0&&r.market>r.book*(1+R.ventaPlusvaliaPct)&&(r.remaining!==null&&r.remaining<=12||r.uso==='consumo'))add('baja','venta-'+r.id,`Oportunidad de venta: ${r.nombre}`,`Mercado ${fmt(r.market)} frente a valor contable ${fmt(r.book)} (ganancia potencial ${fmt(r.market-r.book)}).`,'Vender cerca del valor de mercado realiza una ganancia hoy no reconocida y libera efectivo.',['Simular la venta.','Mantenerlo si aporta valor operativo.'],[r.id]);
 }
 const total=live.reduce((a,r)=>a+Math.max(0,r.book),0);
 if(total>0){
  const byCls={};for(const r of live)byCls[r.cls.label]=(byCls[r.cls.label]||0)+Math.max(0,r.book);
  for(const [k,v] of Object.entries(byCls))if(v/total>R.concentracion&&Object.keys(byCls).length>1)add('media','conc-'+k,`Concentración patrimonial en ${k}`,`${(100*v/total).toFixed(0)} % del valor contable (${fmt(v)}) está en una sola clasificación (umbral ${(R.concentracion*100).toFixed(0)} %).`,'Una concentración alta aumenta la exposición a un único riesgo (obsolescencia, mercado, siniestro).',['Diversificar nuevas inversiones.','Evaluar cobertura de seguros para esa clase.'],[]);
  for(const r of live)if(Math.max(0,r.book)/total>R.concentracion&&live.length>2)add('media','concA-'+r.id,`${r.nombre} concentra gran parte del patrimonio`,`${(100*r.book/total).toFixed(0)} % del valor contable en un solo activo.`,'La pérdida o avería de este activo afectaría de forma desproporcionada al patrimonio.',['Asegurarlo adecuadamente.','Considerar activos de respaldo.'],[r.id]);
 }
 const soon=live.filter(r=>r.remaining!==null&&r.remaining>0&&r.remaining<=12);
 if(soon.length)add('baja','reemp','Sustituciones previstas en 12 meses',`${soon.length} activo${soon.length===1?'':'s'} termina${soon.length===1?'':'n'} su vida útil en el próximo año; costo histórico de referencia ${fmt(soon.reduce((a,r)=>a+r.cost,0))}.`,'Anticipar el desembolso evita presiones de caja.',['Presupuestar el reemplazo.','Evaluar financiamiento.'],soon.map(r=>r.id));
 const order={alta:0,media:1,baja:2};
 return out.sort((a,b)=>order[a.sev]-order[b.sev]);
}

/* ───────── Simulador: solo cálculo, nunca escribe datos ───────── */
function annuityPayment(principalC,annualRatePct,months){
 if(months<=0)return principalC;
 const r=annualRatePct/100/12;
 return r===0?Math.round(principalC/months):Math.round(principalC*r/(1-Math.pow(1+r,-months)));
}
function simulate(kind,p,base){
 const out={kind,lines:[],notes:[],effects:{cash:0,assets:0,liabilities:0,income12:0,equity:0}};
 const e=out.effects,C2=x=>Math.round(x);
 if(kind==='comprar'){
  const cost=C(p.costo),loan=Math.min(cost,C(p.financiado)),down=cost-loan,months=Math.round(num(p.meses)),pay=annuityPayment(loan,num(p.tasa),months),interest=Math.max(0,pay*months-loan);
  const dep12=p.depreciable===false?0:(()=>{const m={tipo:'activo',fecha:'2000-01-31',monto:cost/100,vidaUtilMeses:p.vida,residual:(C(p.residual))/100,metodo:p.metodo||'lineal',ext:true};return schedule(m,{events:[],asOf:monthEnd('2000-01-31',11)}).rows.reduce((a,r)=>a+r.dep,0)})();
  const int12=months>0&&loan>0?Math.round(interest*Math.min(12,months)/months):0;
  e.cash=-down;e.assets=cost;e.liabilities=loan;e.income12=-(dep12+int12);e.equity=0;
  out.lines=[['Efectivo desembolsado hoy',-down],['Activo reconocido (costo)',cost],['Obligación asumida',loan],['Cuota mensual',-pay],['Intereses totales estimados',-interest],['Depreciación en los primeros 12 meses',-dep12],['Efecto estimado en resultados (12 m)',-(dep12+int12)]];
  out.notes=['La compra no es gasto: cambia efectivo y deuda por activo. El patrimonio no cambia el día de la compra.','La depreciación no es salida de efectivo; los intereses sí.'];
 }else if(kind==='vender'){
  const book=C(p.valorContable),price=C(p.precio),debt=Math.min(C(p.deuda),price),gain=price-book;
  e.cash=price-debt;e.assets=-book;e.liabilities=-debt;e.income12=gain;e.equity=gain;
  out.lines=[['Efectivo recibido',price],['Pago de deuda asociada',-debt],['Efectivo neto',price-debt],['Valor contable que sale',-book],['Ganancia (pérdida) de la venta',gain]];
  out.notes=['El efectivo recibido y la ganancia son conceptos distintos: la ganancia es precio menos valor contable.'];
 }else if(kind==='financiar'){
  const cost=C(p.costo),loan=Math.min(cost,C(p.financiado)),months=Math.round(num(p.meses)),pay=annuityPayment(loan,num(p.tasa),months),interest=Math.max(0,pay*months-loan);
  e.cash=-(cost-loan);e.liabilities=loan;e.income12=-Math.round(months>0?interest*Math.min(12,months)/months:0);
  out.lines=[['Pago inicial',-(cost-loan)],['Capital financiado',loan],['Cuota mensual',-pay],['Costo financiero total',-interest],['Costo total de adquisición',cost+interest]];
  out.notes=['Al contado no hay costo financiero; financiar libera efectivo hoy a cambio de intereses.'];
 }else if(kind==='sustituir'){
  const sale=C(p.precioVenta),book=C(p.valorContable),cost=C(p.costoNuevo);
  e.cash=sale-cost;e.assets=cost-book;e.income12=sale-book;e.equity=sale-book;
  out.lines=[['Efectivo por venta del equipo actual',sale],['Costo del equipo nuevo',-cost],['Efecto neto en efectivo',sale-cost],['Ganancia (pérdida) por salida del actual',sale-book],['Cambio neto en activos',cost-book]];
 }else if(kind==='reparar'){
  const rep=C(p.costoReparacion),ext=Math.max(1,Math.round(num(p.mesesExtra))),neu=C(p.costoNuevo),life=Math.max(1,Math.round(num(p.vidaNuevo))),sale=C(p.precioVenta);
  const perRep=rep/ext,perNew=(neu-sale)/life;
  e.cash=-Math.min(rep,neu-sale);
  out.lines=[['Reparar: costo por mes de servicio adicional',-Math.round(perRep)],['Reemplazar: costo neto por mes de servicio',-Math.round(perNew)],['Diferencia mensual (reparar − reemplazar)',Math.round(perNew-perRep)]];
  out.notes=[perRep<perNew?'Reparar cuesta menos por cada mes de servicio.':'Reemplazar cuesta menos por cada mes de servicio.','Compara solo costos; no incluye productividad ni riesgo de averías.'];
 }else if(kind==='vida'){
  const m={tipo:'activo',fecha:p.fecha,monto:C(p.costo)/100,vidaUtilMeses:p.vidaActual,residual:C(p.residual)/100,metodo:'lineal',ext:true};
  const bookNow=C(p.valorContable),remNew=Math.max(1,Math.round(num(p.vidaNueva))),res=C(p.residual);
  const oldPerMonth=Math.floor(Math.max(0,bookNow-res)/Math.max(1,Math.round(num(p.restanteActual)))),newPerMonth=Math.floor(Math.max(0,bookNow-res)/remNew);
  e.income12=(oldPerMonth-newPerMonth)*12;
  out.lines=[['Depreciación mensual actual',-oldPerMonth],['Depreciación mensual con la nueva estimación',-newPerMonth],['Cambio mensual en resultados',oldPerMonth-newPerMonth],['Efecto estimado en 12 meses',(oldPerMonth-newPerMonth)*12]];
  out.notes=['El cambio es prospectivo: los períodos ya depreciados no se modifican y el efectivo no cambia.'];void m;
 }else if(kind==='proyectar'){
  const cost=C(p.costo),life=Math.max(1,Math.round(num(p.vida))),m={tipo:'activo',fecha:'2000-01-31',monto:cost/100,vidaUtilMeses:life,residual:num(p.residual),metodo:p.metodo||'lineal',unidadesTotales:p.unidades,ext:true};
  const rows=schedule(m,{events:[],asOf:monthEnd('2000-01-31',life+1)}).rows;
  const years=Math.min(10,Math.ceil(life/12));
  for(let y=0;y<years;y++){const part=rows.filter(r=>r.date>=monthEnd('2000-01-31',y*12)&&r.date<=monthEnd('2000-01-31',y*12+11));out.lines.push(['Año '+(y+1),-part.reduce((a,r)=>a+r.dep,0)])}
  const tot=rows.reduce((a,r)=>a+r.dep,0);out.lines.push(['Depreciación total en la vida útil',-tot],['Valor contable al final',cost-tot]);
  e.income12=-rows.slice(0,12).reduce((a,r)=>a+r.dep,0);
  out.notes=['Es una proyección: no se guarda ningún activo ni asiento. La depreciación no mueve efectivo.'];
 }else if(kind==='liquidar'){
  const debt=C(p.deuda),cash=Math.min(debt,C(p.efectivo)),rate=num(p.tasa),months=Math.round(num(p.mesesRestantes)),saved=Math.round(debt*rate/100/12*months*0.5);
  e.cash=-cash;e.liabilities=-cash;e.income12=Math.round(debt*rate/100*Math.min(12,months)/12*0.5);
  out.lines=[['Efectivo usado',-cash],['Obligación reducida',-cash],['Interés evitado (estimación)',saved]];
  out.notes=['La amortización de capital no es gasto: reduce efectivo y deuda a la vez. El ahorro de intereses es una estimación con la tasa indicada y saldo decreciente promedio.'];
 }
 void C2;void base;
 return out;
}

/* ───────── Valor de inventarios comerciales (lectura del módulo de Inventario) ───────── */
function inventoryValue(data){
 return (data.compras||[]).reduce((a,l)=>a+Math.round(num(l.cantidad_restante)*C(l.costo)),0);
}

const api={version:VERSION,CLASSES,CLASS_BY,METHODS,RULES,C,classOf,accountsOf,costOf,isAsset,rootId,indexOf,eventsFor,disposalOf,usesEngine,schedule,stateAt,legacySchedule,ledgerPlan,projection,valuationAt,loanInfo,portfolio,evolution,profitability,alerts,simulate,annuityPayment,inventoryValue,util:{monthEnd,monthsBetween,monthKey}};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.OkenAssets=Object.freeze(api);
})(typeof window!=='undefined'?window:globalThis);
