/* öken Intelligence · reglas de negocio, detección de patrones y redacción de observaciones.
   Cada regla recibe la foto del negocio (solo lectura) y devuelve hallazgos con evidencia. Si no hay
   evidencia suficiente, no devuelve nada. Las coincidencias se describen como tales, nunca como causas. */
(function(root){
  'use strict';
  const C=typeof require==='function'&&typeof module==='object'?require('./calculo.js'):root.OkenCalculo;
  const DAY=864e5,ms=d=>Date.parse(d+'T00:00:00Z'),shift=(d,n)=>new Date(ms(d)+n*DAY).toISOString().slice(0,10),diff=(a,b)=>Math.round((ms(a)-ms(b))/DAY);
  const pct=v=>Math.abs(v).toFixed(1)+'%';
  const day=f=>f.slice(8,10)+'/'+f.slice(5,7);
  const uds=n=>Math.round(n).toLocaleString('es-DO')+(Math.round(n)===1?' unidad':' unidades');
  const pl=(n,a,b)=>n+' '+(n===1?a:b);
  const R=[];
  /* dominios: dónde es pertinente; el primero es su módulo propio. */
  const rule=(id,dominios,run)=>R.push({id,dominios,run});

  /* Umbrales del propio negocio: cuánto suele moverse una cifra de un mes a otro. Con menos de 4
     variaciones se usa un umbral general. Se exige el doble de lo habitual, entre un mínimo y un máximo. */
  const habitual=(serie,general,min,max,puntos)=>{
    const c=[];for(let i=1;i<serie.length;i++){const a=serie[i-1],b=serie[i];if(a==null||b==null)continue;if(puntos)c.push(Math.abs(b-a));else if(Math.abs(a)>.005)c.push(100*Math.abs(b-a)/Math.abs(a));}
    if(c.length<4)return {umbral:general,normal:null};
    const normal=C.median(c);return {umbral:Math.min(max,Math.max(min,2*normal)),normal};
  };
  const previos=s=>s.meses.filter(m=>!s.month||m.month<s.month);
  /* Pocos datos detrás de una cifra bajan su confianza. */
  const segun=(n,media,alta)=>n>=alta?'alta':n>=media?'media':'baja';

  /* ───── Resultados: inicio, inteligencia financiera e ingresos ───── */
  rule('res.neto',['finanzas','inicio'],(s,f)=>{
    const {now,prior}=s;if(!now||!prior||(!now.ing&&!now.egr))return;
    const d=now.neto-prior.neto,ch=C.change(now.neto,prior.neto);
    const partes=[['ingresos',now.ing-prior.ing],['costos y gastos',-(now.egr-prior.egr)]].sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
    const out=[];
    if(now.neto<0)out.push({key:'negativo',tipo:'Preventiva',prio:'critico',impacto:-now.neto,
      titulo:`El período cierra en pérdida de ${f.rd(-now.neto)}`,
      porque:`Ingresos ${f.rd(now.ing)} frente a costos y gastos de ${f.rd(now.egr)}.`,
      efecto:'El resultado reduce el patrimonio si se mantiene.',accion:'Revisar las categorías de costo y gasto que más pesan.',
      ev:[['Ingresos',f.rd(now.ing)],['Costos y gastos',f.rd(now.egr)]],ir:'gastos'});
    const h=habitual(previos(s).map(m=>m.neto),10,8,35);
    if(ch!==null&&Math.abs(ch)>=h.umbral&&Math.abs(d)>=.01*Math.max(now.ing,prior.ing))out.push({key:'cambio',tipo:'Diagnóstica',prio:d<0?'atencion':'positivo',impacto:Math.abs(d),
      titulo:`El neto ${d<0?'cayó':'subió'} ${pct(ch)} (${d<0?'−':'+'}${f.rd(Math.abs(d))})`,
      porque:`Lo que más pesó fue ${partes[0][0]}: ${partes[0][1]<0?'restó':'sumó'} ${f.rd(Math.abs(partes[0][1]))}; ${partes[1][0]} ${partes[1][1]<0?'restó':'sumó'} ${f.rd(Math.abs(partes[1][1]))}.`+(h.normal===null?'':` Tu neto suele variar cerca de ${h.normal.toFixed(0)}% de un mes a otro.`),
      efecto:`Neto de ${f.rd(now.neto)} frente a ${f.rd(prior.neto)}.`,accion:d<0?'Revisar primero '+partes[0][0]+'.':'Identificar qué conviene repetir.',
      ev:[['Neto actual',f.rd(now.neto)],['Neto comparable',f.rd(prior.neto)]],ir:'dashboard'});
    return out;
  });
  rule('ing.contribucion',['finanzas','inicio','comercial'],(s,f)=>{
    if(!s.lines.length||!s.priorLines.length)return;
    const total=C.sum(s.lines,l=>l.ingreso)-C.sum(s.priorLines,l=>l.ingreso);
    if(Math.abs(total)<.05*C.sum(s.priorLines,l=>l.ingreso))return;
    const porProducto=s.ruta&&s.ruta.length>=2;
    const key=porProducto?l=>l.nombre:l=>l.cat;
    const list=C.contributions(C.by(s.lines,key,l=>l.ingreso),C.by(s.priorLines,key,l=>l.ingreso)).filter(x=>Math.sign(x.delta)===Math.sign(total));
    const top=list[0];if(!top)return;
    return {tipo:'Diagnóstica',prio:total<0?'atencion':'info',impacto:Math.abs(top.delta),
      titulo:Math.abs(top.delta)<=Math.abs(total)?`${top.k} explica ${Math.abs(100*top.delta/total).toFixed(0)}% de la ${total<0?'baja':'subida'} en ventas`:`La ${total<0?'baja':'subida'} en ventas se concentra en ${top.k} (${total<0?'−':'+'}${f.rd(Math.abs(top.delta))})`,
      porque:`Pasó de ${f.rd(top.before)} a ${f.rd(top.now)}. Las ventas totales cambiaron ${total<0?'−':'+'}${f.rd(Math.abs(total))}.`,
      efecto:'Es la mayor contribución al cambio de ingresos.',accion:total<0?'Revisar existencias, precio y demanda de '+top.k+'.':'Asegurar existencias de '+top.k+'.',
      ev:list.slice(0,3).map(x=>[x.k,(x.delta<0?'−':'+')+f.rd(Math.abs(x.delta))]),ir:'dashboard'};
  });
  rule('ing.margen',['finanzas','inicio','comercial'],(s,f)=>{
    const m=l=>{const i=C.sum(l,x=>x.ingreso);return i?100*(i-C.sum(l,x=>x.costo))/i:null;};
    const a=m(s.lines),b=m(s.priorLines);if(a===null||b===null)return;
    const porMes=new Map();for(const l of s.allLines||[]){const k=l.fecha.slice(0,7),g=porMes.get(k);if(g)g.push(l);else porMes.set(k,[l]);}
    const h=habitual(previos(s).map(x=>m(porMes.get(x.month)||[])),2,1.5,6,true);if(Math.abs(a-b)<h.umbral)return;
    const i=C.sum(s.lines,x=>x.ingreso);
    const gan=l=>C.by(l,x=>x.cat,x=>x.ingreso-x.costo),ven=l=>C.by(l,x=>x.cat,x=>x.ingreso);
    const peor=[...ven(s.lines)].map(([k,v])=>({k,m:100*(gan(s.lines).get(k)||0)/v,v})).filter(x=>x.v>=.1*i).sort((x,y)=>a<b?x.m-y.m:y.m-x.m)[0];
    return {tipo:'Comparativa',prio:a<b?'atencion':'positivo',impacto:Math.abs(a-b)/100*i,
      titulo:`El margen bruto ${a<b?'bajó':'subió'} ${Math.abs(a-b).toFixed(1)} puntos, a ${a.toFixed(1)}%`,
      porque:peor?`${peor.k} tiene ${a<b?'el margen más bajo':'el margen más alto'} entre las categorías relevantes (${peor.m.toFixed(1)}%). Puede influir la mezcla de productos, el precio o el costo de compra.`:'Puede influir la mezcla de productos, el precio o el costo de compra.',
      efecto:`Sobre las ventas del período equivale a ${f.rd(Math.abs(a-b)/100*i)}.`,accion:'Comparar precios y costos de los productos con más volumen.',
      ev:[['Margen actual',a.toFixed(1)+'%'],['Margen comparable',b.toFixed(1)+'%']],ir:'dashboard'};
  });
  rule('ing.concentracion',['finanzas','comercial','inicio'],(s,f)=>{
    const total=C.sum(s.lines,l=>l.ingreso);if(total<=0)return;
    const prods=[...C.by(s.lines,l=>l.nombre,l=>l.ingreso)].sort((a,b)=>b[1]-a[1]);
    if(prods.length<6)return;
    const top=C.sum(prods.slice(0,3),x=>x[1]),p=C.share(top,total);if(p<40)return;
    return {tipo:'Estratégica',prio:'info',impacto:top,titulo:`Tres productos concentran ${p.toFixed(0)}% de las ventas`,
      porque:prods.slice(0,3).map(x=>x[0]).join(', ')+'.',efecto:'Una ruptura de stock en ellos afectaría gran parte del ingreso.',
      accion:'Mantenerlos con cobertura suficiente y buscar un cuarto y quinto fuerte.',ev:prods.slice(0,3).map(x=>[x[0],f.rd(x[1])]),ir:'inventario'};
  });
  rule('his.tendencia',['finanzas','inicio','comercial'],(s,f)=>{
    if(s.ruta||s.meses.length<8)return;
    const serie=s.meses.map(m=>m.ing),mk=C.mannKendall(serie);if(!mk||mk.p>.05)return;
    const slope=C.sen(serie),rel=C.share(Math.abs(slope),C.median(serie));if(rel<2)return;
    return {tipo:'Histórica',prio:slope<0?'atencion':'positivo',impacto:Math.abs(slope)*3,naturaleza:'Interpretación',
      titulo:`Las ventas muestran tendencia ${slope<0?'a la baja':'al alza'}: ${slope<0?'−':'+'}${f.rd(Math.abs(slope))} por mes`,
      porque:`Calculado sobre ${serie.length} meses completos; es una tendencia estadística, no explica su causa.`,
      efecto:`Equivale a ${rel.toFixed(1)}% de un mes típico.`,accion:slope<0?'Revisar qué categorías pierden volumen.':'Planificar compras acordes al crecimiento.',
      ev:[['Mes típico',f.rd(C.median(serie))],['Meses analizados',String(serie.length)]],ir:'dashboard'};
  });
  rule('his.estacional',['finanzas','inicio','metas','comercial'],(s,f)=>{
    if(s.ruta)return;
    const prox=new Date(Date.UTC(+s.today.slice(0,4),+s.today.slice(5,7),1)).toISOString().slice(0,7);
    const antes=(+prox.slice(0,4)-1)+prox.slice(4),i=s.meses.findIndex(m=>m.month===antes);
    if(i<1||s.meses.length<4)return;
    const m=s.meses[i],base=C.median(s.meses.map(x=>x.ing)),ch=C.change(m.ing,base);if(ch===null||Math.abs(ch)<15)return;
    return {tipo:'Histórica',prio:'info',impacto:Math.abs(m.ing-base),naturaleza:'Interpretación',confianza:'baja',
      titulo:`El mes que viene fue ${pct(ch)} ${ch>0?'más fuerte':'más débil'} que lo habitual el año pasado`,
      porque:`Ese mes vendió ${f.rd(m.ing)} frente a un mes típico de ${f.rd(base)}. Con un solo año no puede confirmarse estacionalidad.`,
      efecto:'Puede afectar la demanda y el inventario necesario.',accion:ch>0?'Revisar la cobertura antes de que empiece.':'Ajustar compras para no acumular.',
      ev:[['Mismo mes del año pasado',f.rd(m.ing)],['Mes típico',f.rd(base)]],ir:'inventario'};
  });
  rule('pre.cierre',['finanzas','inicio','metas'],(s,f)=>{
    if(s.ruta||!s.partial)return;
    const d=+s.to.slice(8,10);if(d<7||d>=new Date(ms(s.month+'-01')).getUTCDate()+27)return;
    const shares=s.meses.slice(-6).map(m=>{const tot=C.sum(s.allLines.filter(l=>l.fecha.startsWith(m.month)),l=>l.ingreso);
      return tot?C.sum(s.allLines.filter(l=>l.fecha>=m.month+'-01'&&l.fecha<=m.month+'-'+s.to.slice(8,10)),l=>l.ingreso)/tot:0;}).filter(x=>x>0);
    const actual=C.sum(s.lines,l=>l.ingreso);if(shares.length<3||!actual)return;
    const est=actual/C.median(shares),lo=actual/Math.max(...shares),hi=actual/Math.min(...shares),base=s.meses.at(-1)?.ing||0,ch=C.change(est,base);
    return {tipo:'Predictiva',prio:ch!==null&&ch<=-10?'atencion':'info',impacto:Math.abs(est-base),naturaleza:'Proyección',confianza:shares.length>=6?'media':'baja',
      titulo:`Las ventas del mes cerrarían cerca de ${f.rd(est)}`,
      porque:`Con ${f.rd(actual)} al día ${d}, según qué parte del mes se había vendido a esta altura en los últimos ${shares.length} meses.`,
      efecto:ch===null?'Aún no hay mes anterior para comparar.':`${pct(ch)} ${ch<0?'por debajo':'por encima'} del mes anterior (${f.rd(base)}).`,
      accion:ch!==null&&ch<=-10?'Evaluar una acción comercial antes del cierre.':'Verificar existencias para el resto del mes.',
      ev:[['Rango estimado',f.rd(lo)+' – '+f.rd(hi)],['Vendido a la fecha',f.rd(actual)]],ir:'ventas'};
  });

  /* ───── Egresos ───── */
  const enTramo=(list,a,b)=>list.filter(e=>{const f=String(e.fecha).slice(0,10);return f>=a&&f<=b;});
  rule('egr.foco',['egresos'],(s,f)=>{
    const foco=s.ctx?.foco;if(foco?.tipo!=='egreso'||!s.pagos)return;
    const de=(a,b)=>enTramo(s.pagos,a,b).filter(e=>e.categoria===foco.nombre),l=de(s.from,s.to),antes=C.sum(de(s.priorFrom,s.priorTo),e=>e.monto),total=C.sum(l,e=>e.monto);
    if(!total&&!antes)return;
    const ch=C.change(total,antes),peso=C.share(total,C.sum(enTramo(s.pagos,s.from,s.to),e=>e.monto));
    return {tipo:'Comparativa',prio:ch!==null&&ch>=20?'atencion':'info',impacto:total,principal:true,
      titulo:`${foco.nombre}: ${f.rd(total)}${ch===null?'':`, ${ch<0?'−':'+'}${pct(ch)}`}${peso?` (${peso.toFixed(0)}% de lo pagado)`:''}`,
      porque:ch===null?'No hay pagos comparables en el tramo anterior.':`Frente a ${f.rd(antes)} en el mismo tramo de días.`,efecto:`${pl(l.length,'pago','pagos')} en el período.`,
      accion:ch!==null&&ch>=20?'Revisar los pagos de mayor importe.':'',ev:[...l].sort((a,b)=>b.monto-a.monto).slice(0,4).map(e=>[day(e.fecha),f.rd(e.monto)]),ir:'gastos'};
  });
  rule('egr.desviacion',['egresos','finanzas','inicio'],(s,f)=>{
    if(s.ruta)return;
    const k=e=>e.categoria||e.categoria_gasto||'Sin categoría';
    const now=C.by(enTramo(s.pagos||s.gastos,s.from,s.to),k,e=>e.monto),before=C.by(enTramo(s.pagos||s.gastos,s.priorFrom,s.priorTo),k,e=>e.monto);
    const min=Math.max(.01*(s.now?.ing||0),1);
    const meses=previos(s).map(m=>m.month),mensual=C.by(s.pagos||s.gastos,e=>String(e.fecha).slice(0,7)+'|'+k(e),e=>e.monto),historia=cat=>meses.map(m=>mensual.get(m+'|'+cat)||0);
    return C.contributions(now,before).filter(x=>x.before>0&&x.delta>min).map(x=>({...x,h:habitual(historia(x.k),20,12,60)})).filter(x=>C.change(x.now,x.before)>=x.h.umbral).slice(0,2).map(x=>({key:x.k,tipo:'Comparativa',prio:'atencion',impacto:x.delta,
      titulo:`${x.k} subió ${pct(C.change(x.now,x.before))} (+${f.rd(x.delta)})`,porque:`De ${f.rd(x.before)} a ${f.rd(x.now)} en el mismo tramo de días.`+(x.h.normal===null?'':` Esta categoría suele variar cerca de ${x.h.normal.toFixed(0)}% de un mes a otro.`),
      efecto:'Reduce el neto del período en esa diferencia.',accion:'Abrir la categoría y revisar los pagos que la componen.',ev:[['Actual',f.rd(x.now)],['Comparable',f.rd(x.before)]],ir:'gastos'}));
  });
  rule('egr.eficiencia',['egresos','finanzas'],(s,f)=>{
    if(s.ruta)return;
    const a=C.sum(enTramo(s.gastos,s.from,s.to),e=>e.monto),b=C.sum(enTramo(s.gastos,s.priorFrom,s.priorTo),e=>e.monto);
    if(!s.now?.ing||!s.prior?.ing||!a||!b)return;
    const x=100*a/s.now.ing,y=100*b/s.prior.ing;if(Math.abs(x-y)<3)return;
    return {tipo:'Comparativa',prio:x>y?'atencion':'positivo',impacto:Math.abs(x-y)/100*s.now.ing,
      titulo:`Cada RD$ 100 vendidos ahora ${x>y?'cuestan':'requieren solo'} RD$ ${x.toFixed(0)} en gastos (antes RD$ ${y.toFixed(0)})`,
      porque:`Gastos ${f.rd(a)} sobre ventas de ${f.rd(s.now.ing)}.`,efecto:x>y?'Cada venta deja menos neto.':'Cada venta deja más neto.',
      accion:x>y?'Separar gastos fijos de los que dependen de las ventas.':'Mantener el control de los gastos variables.',ev:[['Actual',x.toFixed(1)+'%'],['Comparable',y.toFixed(1)+'%']],ir:'gastos'};
  });
  rule('egr.atipico',['egresos','finanzas'],(s,f)=>{
    const hist=s.gastos.filter(e=>e.fecha<s.from);
    return enTramo(s.gastos,s.from,s.to).map(e=>{
      /* Se compara con el mismo concepto; solo si es nuevo, con su categoría. */
      const mismo=hist.filter(x=>e.concepto&&x.concepto===e.concepto).map(x=>C.num(x.monto));
      const base=mismo.length>=3?mismo:mismo.length?[]:hist.filter(x=>x.categoria_gasto===e.categoria_gasto).map(x=>C.num(x.monto));
      if(base.length<(mismo.length>=3?3:8)||C.num(e.monto)<=2*C.median(base)||C.robustZ(C.num(e.monto),base)<3.5)return null;
      return {key:e.id,tipo:'Preventiva',prio:'atencion',impacto:C.num(e.monto)-C.median(base),titulo:`Gasto inusual: ${e.concepto||e.categoria_gasto} por ${f.rd(e.monto)}`,
        porque:`Lo habitual ${mismo.length>=3?'para este concepto':'en '+e.categoria_gasto} es cerca de ${f.rd(C.median(base))} por pago.`,efecto:'Puede ser correcto (pago anual o extraordinario) o un error de captura.',
        accion:'Confirmar el comprobante.',ev:[['Fecha',day(e.fecha)],['Monto',f.rd(e.monto)]],ir:'gastos'};
    }).filter(Boolean).sort((a,b)=>b.impacto-a.impacto).slice(0,2);
  });
  rule('egr.duplicado',['egresos','contabilidad'],(s,f)=>{
    const seen=C.by(enTramo(s.gastos,s.from,s.to),e=>e.metodoPago==='Devengado'?null:[e.fecha,e.concepto,e.monto,e.proveedorId||''].join('|'));
    const dup=[...seen].filter(x=>x[1]>1);if(!dup.length)return;
    const [fecha,concepto,monto]=dup[0][0].split('|');
    return {tipo:'Preventiva',prio:'atencion',impacto:C.sum(dup,x=>(x[1]-1)*C.num(x[0].split('|')[2])),titulo:`Posible pago repetido: ${concepto} por ${f.rd(+monto)}`,
      porque:`Hay ${dup[0][1]} registros iguales el ${day(fecha)}${dup.length>1?` y ${dup.length-1} caso(s) más`:''}.`,efecto:'Si es un duplicado, el gasto está inflado.',accion:'Comparar con los comprobantes antes de anular.',ev:[['Registros iguales',String(dup[0][1])]],ir:'gastos'};
  });
  rule('egr.recurrente',['egresos','finanzas'],(s,f)=>{
    const meses=[];for(let i=1;i<=4;i++)meses.push(new Date(Date.UTC(+s.today.slice(0,4),+s.today.slice(5,7)-1-i,1)).toISOString().slice(0,7));
    const map=new Map();for(const e of s.gastos){const m=e.fecha.slice(0,7);if(!meses.includes(m)||!e.concepto)continue;const x=map.get(e.concepto)||new Map();x.set(m,(x.get(m)||0)+C.num(e.monto));map.set(e.concepto,x);}
    const rec=[...map].filter(x=>x[1].size>=3).map(([k,x])=>{const serie=meses.filter(m=>x.has(m)).reverse().map(m=>x.get(m));return {k,serie,last:serie.at(-1),base:C.median(serie.slice(0,-1))};});
    if(!rec.length)return;
    const out=[{key:'total',tipo:'Descriptiva',prio:'info',impacto:C.sum(rec,x=>x.base),titulo:`${pl(rec.length,'gasto se repite','gastos se repiten')} cada mes: cerca de ${f.rd(C.sum(rec,x=>x.base))}`,
      porque:'Conceptos presentes en al menos 3 de los últimos 4 meses.',efecto:'Es el piso de gasto que hay que cubrir aunque bajen las ventas.',accion:'Revisar cuáles siguen siendo necesarios.',
      ev:rec.sort((a,b)=>b.base-a.base).slice(0,4).map(x=>[x.k,f.rd(x.base)]),ir:'gastos'}];
    const sube=rec.filter(x=>x.base>0&&C.change(x.last,x.base)>=10).sort((a,b)=>(b.last-b.base)-(a.last-a.base))[0];
    if(sube)out.push({key:'sube',tipo:'Histórica',prio:'atencion',impacto:(sube.last-sube.base)*12,titulo:`${sube.k} subió ${pct(C.change(sube.last,sube.base))} en el último mes completo`,
      porque:`Pagaba cerca de ${f.rd(sube.base)} y el último fue ${f.rd(sube.last)}.`,efecto:`De mantenerse, son ${f.rd((sube.last-sube.base)*12)} más al año.`,accion:'Confirmar si es una tarifa nueva o un consumo mayor.',ev:sube.serie.map((v,i)=>['Mes '+(i+1),f.rd(v)]),ir:'gastos'});
    return out;
  });
  rule('egr.obligaciones',['egresos','inicio','pasivos'],(s,f)=>{
    const v=s.obligaciones.filter(x=>x.pending>0),venc=v.filter(x=>x.due<s.today),soon=v.filter(x=>x.due>=s.today&&diff(x.due,s.today)<=7);
    const list=venc.length?venc:soon;if(!list.length)return;
    const t=C.sum(list,x=>x.pending),cash=s.balance?.efectivo;
    return {tipo:'Preventiva',prio:venc.length?'critico':'atencion',impacto:t,
      titulo:venc.length?`${pl(list.length,'obligación vencida','obligaciones vencidas')} por ${f.rd(t)}`:`${f.rd(t)} en obligaciones vencen en 7 días`,
      porque:list.slice(0,3).map(x=>x.name).join(', ')+(list.length>3?` y ${list.length-3} más`:'')+'.',
      efecto:cash==null?'Compromete liquidez.':cash>=t?`El efectivo registrado (${f.rd(cash)}) alcanza.`:`El efectivo registrado (${f.rd(cash)}) no alcanza.`,
      accion:'Programar el pago por fecha.',ev:list.slice(0,4).map(x=>[x.name+' · '+day(x.due),f.rd(x.pending)]),ir:'resumen'};
  });

  /* ───── Inventario, compras y productos ───── */
  const precio=(s,id)=>C.num(s.products.find(p=>p.id===id)?.precio);
  const nombres=l=>l.slice(0,3).map(x=>x.name).join(', ')+(l.length>3?` y ${l.length-3} más`:'');
  rule('inv.agotados',['inventario','comercial','inicio','ventas','compras'],(s,f)=>{
    const l=s.compra.filter(r=>r.rate>0&&r.available<=0).map(r=>({...r,v:r.rate*7*precio(s,r.id)})).sort((a,b)=>b.v-a.v);
    if(!l.length)return;const v=C.sum(l,x=>x.v);
    return {tipo:'Descriptiva',prio:'critico',impacto:v,titulo:`${pl(l.length,'producto con demanda está agotado','productos con demanda están agotados')}`,
      porque:nombres(l)+': se vendieron en los últimos 28 días y no queda stock vendible.',efecto:`Venta en riesgo estimada: ${f.rd(v)} por semana.`,
      accion:'Reponer primero los de mayor venta.',ev:l.slice(0,4).map(x=>[x.name,x.rate.toFixed(1)+' uds./día']),ir:'compras',naturaleza:'Interpretación'};
  });
  rule('inv.agotamiento',['inventario','compras','inicio','ventas'],(s,f)=>{
    const l=s.compra.filter(r=>r.risk&&r.available>0).map(r=>({...r,v:r.beforeShort*precio(s,r.id)})).sort((a,b)=>a.firstShort-b.firstShort);
    if(!l.length)return;
    return {tipo:'Predictiva',prio:'atencion',impacto:C.sum(l,x=>x.v),naturaleza:'Proyección',confianza:segun(l[0].recent,8,20),
      titulo:`${l[0].name} se agotaría en ${pl(l[0].firstShort,'día','días')}${l.length>1?` (y ${l.length-1} más antes de reponer)`:''}`,
      porque:`Al ritmo de 28 días, el stock no cubre los ${l[0].lead} días que tarda la compra.`,efecto:`Faltarían ${uds(C.sum(l,x=>x.beforeShort))} antes de recibir mercancía.`,
      accion:'Hacer el pedido ahora.',ev:l.slice(0,4).map(x=>[x.name,uds(x.available)+' disponibles']),ir:'compras'};
  });
  rule('com.reposicion',['compras','inventario'],(s,f)=>{
    const l=s.compra.filter(r=>r.estimated>0);if(!l.length)return;
    const costo=C.sum(l,x=>x.cost===null?0:x.estimated*x.cost),cash=s.balance?.efectivo,sin=l.filter(x=>x.cost===null).length;
    return {tipo:'Prescriptiva',prio:cash!=null&&costo>cash?'atencion':'oportunidad',impacto:costo,naturaleza:'Proyección',confianza:segun(C.sum(l,x=>x.recent),30,100),
      titulo:`Reposición sugerida: ${uds(C.sum(l,x=>x.estimated))} en ${pl(l.length,'producto','productos')} (${f.rd(costo)})`,
      porque:`Cubre ${l[0].cover} días después de la entrega, descontando lo que ya hay.${sin?` ${pl(sin,'producto no tiene costo','productos no tienen costo')} y no se suma.`:''}`,
      efecto:cash==null?'Requiere liquidez para comprar.':costo>cash?`Supera el efectivo registrado (${f.rd(cash)}).`:`Usaría ${C.share(costo,cash).toFixed(0)}% del efectivo registrado.`,
      accion:'Revisar cantidades en Compras inteligentes.',ev:[...l].sort((a,b)=>b.estimated-a.estimated).slice(0,4).map(x=>[x.name,uds(x.estimated)]),ir:'compras'};
  });
  rule('inv.sobrestock',['inventario','compras','comercial','contabilidad'],(s,f)=>{
    const l=s.compra.filter(r=>r.rate>0&&r.available/r.rate>90).map(r=>({...r,cap:(r.available-Math.ceil(r.rate*90))*C.num(r.cost)})).filter(r=>r.cap>0).sort((a,b)=>b.cap-a.cap);
    if(!l.length)return;const cap=C.sum(l,x=>x.cap);
    return {tipo:'Preventiva',prio:'atencion',impacto:cap,titulo:`${f.rd(cap)} inmovilizados en existencias para más de 90 días`,porque:nombres(l)+'.',
      efecto:'Es dinero que no está disponible para lo que sí rota.',accion:'No reponerlos y evaluar una promoción.',ev:l.slice(0,4).map(x=>[x.name,Math.round(x.available/x.rate)+' días']),ir:'inventario'};
  });
  rule('inv.sinrotacion',['inventario','comercial','contabilidad'],(s,f)=>{
    if(s.allLines.length<20)return;
    const l=s.compra.filter(r=>!r.recent&&!r.previous&&r.available>0).map(r=>({...r,cap:r.available*C.num(r.cost)})).sort((a,b)=>b.cap-a.cap);
    if(!l.length)return;const cap=C.sum(l,x=>x.cap);
    return {tipo:'Estratégica',prio:'oportunidad',impacto:cap,titulo:`${pl(l.length,'producto lleva','productos llevan')} 8 semanas sin venderse (${f.rd(cap)} al costo)`,porque:nombres(l)+'.',
      efecto:'Ocupan capital y espacio.',accion:'Evaluar descuento, combo o no volver a comprarlos.',ev:l.slice(0,4).map(x=>[x.name,uds(x.available)]),ir:'inventario'};
  });
  rule('inv.vence',['inventario','compras','operaciones','ventas'],(s,f)=>{
    const l=(s.lotes||[]).filter(x=>x.cantidad_restante>0&&x.vencimiento&&diff(x.vencimiento,s.today)<=30&&s.stock.has(x.productoId));
    if(!l.length)return;const venc=l.filter(x=>x.vencimiento<s.today),list=venc.length?venc:l,v=C.sum(list,x=>x.cantidad_restante*x.costo);
    return {tab:['recepcion'],tipo:'Preventiva',prio:venc.length?'critico':'atencion',impacto:v,titulo:venc.length?`${uds(C.sum(list,x=>x.cantidad_restante))} vencidas en inventario (${f.rd(v)} al costo)`:`${uds(C.sum(list,x=>x.cantidad_restante))} vencen en 30 días (${f.rd(v)} al costo)`,
      porque:`${pl(list.length,'lote','lotes')} con fecha de vencimiento ${venc.length?'pasada':'cercana'}.`,efecto:'Si no salen a tiempo se pierden.',accion:venc.length?'Retirarlos y registrar la baja.':'Darles salida primero.',
      ev:list.slice(0,4).map(x=>[(s.products.find(p=>p.id===x.productoId)?.nombre||x.productoId),day(x.vencimiento)]),ir:'inventario'};
  });
  rule('pro.margen',['comercial','inventario','finanzas','ventas'],(s,f)=>{
    const costo=new Map(s.compra.map(r=>[r.id,r.cost]));
    const l=s.products.map(p=>{const c=costo.get(p.id),v=C.num(p.precio);return c>0&&v>0?{name:p.nombre,m:100*(v-c)/v,v,c}:null;}).filter(x=>x&&x.m<15).sort((a,b)=>a.m-b.m);
    if(!l.length)return;
    return {tipo:'Preventiva',prio:l[0].m<=0?'critico':'atencion',impacto:C.sum(l,x=>Math.max(0,x.v*.15-(x.v-x.c))*10),
      titulo:l[0].m<=0?`${l[0].name} se vende sin ganancia: cuesta ${f.rd(l[0].c)} y vale ${f.rd(l[0].v)}`:`${pl(l.length,'producto deja','productos dejan')} menos de 15% de margen`,
      porque:nombres(l)+'. Se compara el precio de lista con el último costo registrado.',efecto:'Cada venta aporta poco o nada al neto.',accion:'Revisar precio o proveedor.',ev:l.slice(0,4).map(x=>[x.name,x.m.toFixed(1)+'%']),ir:'catalogo'};
  });
  rule('pro.demanda',['comercial','inventario','compras','ventas'],(s,f)=>{
    const l=s.compra.filter(r=>Math.max(r.recent,r.previous)>=10&&r.previous>0).map(r=>({...r,ch:C.change(r.recent,r.previous),v:Math.abs(r.recent-r.previous)*precio(s,r.id)})).filter(r=>Math.abs(r.ch)>=40).sort((a,b)=>b.v-a.v).slice(0,2);
    return l.map(x=>({key:x.id,tipo:'Comparativa',prio:x.ch<0?'atencion':'oportunidad',impacto:x.v,confianza:segun(x.recent+x.previous,30,60),titulo:`La demanda de ${x.name} ${x.ch<0?'cayó':'creció'} ${pct(x.ch)}`,
      porque:`${uds(x.recent)} en los últimos 28 días frente a ${uds(x.previous)} en los 28 anteriores.${x.ch<0&&x.available<=0?' Coincide con falta de stock.':''}`,
      efecto:`Unos ${f.rd(x.v)} de diferencia a precio de lista.`,accion:x.ch<0?'Revisar disponibilidad, precio y exhibición.':'Aumentar la cobertura.',ev:[['Últimos 28 días',uds(x.recent)],['28 anteriores',uds(x.previous)]],ir:'inventario'}));
  });
  rule('pro.foco',['comercial','inventario','compras','ventas'],(s,f)=>{
    const id=s.ctx?.foco?.tipo==='producto'&&s.ctx.foco.id,r=id&&s.compra.find(x=>x.id===id);if(!r)return;
    const p=precio(s,id),cover=r.rate?r.available/r.rate:null;
    return {tipo:'Descriptiva',prio:r.rate&&r.available<=r.rate*r.lead?'atencion':'info',impacto:1e6,principal:true,key:id,
      titulo:cover===null?`${r.name}: sin ventas en 28 días, ${uds(r.available)} disponibles`:`${r.name}: ${uds(r.available)}, unos ${Math.floor(cover)} días de venta`,
      porque:`Vendió ${uds(r.recent)} en 28 días y ${uds(r.previous)} en los 28 anteriores.`,efecto:p>0&&r.cost>0?`Margen de lista ${(100*(p-r.cost)/p).toFixed(1)}%.`:'Sin costo registrado para calcular margen.',
      accion:cover!==null&&r.available<=r.rate*r.lead?'Incluirlo en el próximo pedido.':'Sin acción urgente.',ev:[['Precio',f.rd(p)],['Último costo',r.cost>0?f.rd(r.cost):'—']],ir:'inventario'};
  });
  rule('pro.datos',['comercial','contabilidad'],(s,f)=>{
    const l=s.compra.filter(r=>r.cost===null);if(!l.length)return;
    return {tipo:'Preventiva',prio:'info',impacto:l.length,titulo:`${pl(l.length,'producto no tiene','productos no tienen')} costo registrado`,porque:nombres(l)+'.',
      efecto:'Su margen y el valor del inventario no pueden calcularse.',accion:'Completar el costo o registrar una compra.',ev:l.slice(0,4).map(x=>[x.name,'Sin costo']),ir:'catalogo'};
  });

  /* ───── Proveedores ───── */
  const lotesCompra=s=>(s.lotes||[]).filter(l=>l.egresoId&&l.proveedorId&&l.costo>0&&l.fecha<=s.today);
  rule('prv.costos',['proveedores','compras','comercial','inventario'],(s,f)=>{
    const g=new Map();for(const l of lotesCompra(s).sort((a,b)=>a.fecha.localeCompare(b.fecha))){if(!s.stock.has(l.productoId))continue;(g.get(l.productoId)||g.set(l.productoId,[]).get(l.productoId)).push(l);}
    const l=[...g].map(([id,x])=>{const a=x.at(-1),b=[...x].reverse().find(y=>y.costo!==a.costo);return b&&diff(s.today,a.fecha)<=90?{id,a,b,ch:C.change(a.costo,b.costo),name:s.products.find(p=>p.id===id)?.nombre||id}:null;}).filter(x=>x&&x.ch>=8).sort((a,b)=>b.ch-a.ch);
    if(!l.length)return;const x=l[0];
    return {tipo:'Comparativa',prio:'atencion',impacto:C.sum(l,y=>(y.a.costo-y.b.costo)*y.a.cantidad),titulo:`El costo de ${x.name} subió ${pct(x.ch)}${l.length>1?` (${l.length} productos al alza)`:''}`,
      porque:`De ${f.rd(x.b.costo)} a ${f.rd(x.a.costo)}, última compra a ${x.a.proveedorNombre||'su proveedor'}.`,efecto:'Si el precio de venta no cambia, baja el margen.',accion:'Pedir cotización alterna o ajustar el precio.',
      ev:l.slice(0,4).map(y=>[y.name,'+'+pct(y.ch)]),ir:'proveedores'};
  });
  rule('prv.dependencia',['proveedores','compras'],(s,f)=>{
    const l=lotesCompra(s).filter(x=>diff(s.today,x.fecha)<=365);if(l.length<6)return;
    const t=C.by(l,x=>x.proveedorNombre||x.proveedorId,x=>x.cantidad*x.costo),total=C.sum([...t.values()]),top=[...t].sort((a,b)=>b[1]-a[1])[0];
    const p=C.share(top[1],total);if(p<35||t.size<2)return;
    return {tipo:'Estratégica',prio:p>=60?'atencion':'info',impacto:top[1],titulo:`${top[0]} concentra ${p.toFixed(0)}% de las compras de los últimos 12 meses`,
      porque:`${f.rd(top[1])} de ${f.rd(total)} en mercancía.`,efecto:'Un atraso o alza suya afectaría gran parte del inventario.',accion:'Tener un proveedor alterno para sus productos clave.',
      ev:[...t].sort((a,b)=>b[1]-a[1]).slice(0,4).map(x=>[x[0],f.rd(x[1])]),ir:'proveedores'};
  });

  /* ───── Clientes ───── */
  const porCliente=s=>{const m=new Map();for(const v of s.ventasHist){if(!v.clienteId||v.fecha>s.today)continue;const x=m.get(v.clienteId)||{id:v.clienteId,nombre:v.cliente,fechas:[],total:0};x.fechas.push(String(v.fecha).slice(0,10));x.total+=C.num(v.total);m.set(v.clienteId,x);}return [...m.values()];};
  rule('cli.inactivos',['clientes','inicio','comercial'],(s,f)=>{
    const l=porCliente(s).map(c=>{const d=[...new Set(c.fechas)].sort();if(d.length<4)return null;
      const gap=C.median(d.slice(1).map((x,i)=>diff(x,d[i]))),sin=diff(s.today,d.at(-1));
      return sin>Math.max(2*gap,21)&&sin<=180?{...c,gap,sin,mensual:c.total/Math.max(1,diff(d.at(-1),d[0])/30)}:null;}).filter(Boolean).sort((a,b)=>b.mensual-a.mensual);
    if(!l.length)return;const v=C.sum(l,x=>x.mensual);
    return {tipo:'Preventiva',prio:'atencion',impacto:v,naturaleza:'Interpretación',confianza:segun(l[0].fechas.length,6,10),titulo:`${pl(l.length,'cliente frecuente dejó de comprar','clientes frecuentes dejaron de comprar')} (≈ ${f.rd(v)} al mes)`,
      porque:`${l[0].nombre} compraba cada ${Math.round(l[0].gap)} días y lleva ${l[0].sin} sin hacerlo.`,efecto:'Ingreso habitual que podría perderse.',accion:'Contactarlos.',ev:l.slice(0,4).map(x=>[x.nombre,x.sin+' días']),ir:'crm'};
  });
  rule('cli.retencion',['clientes','finanzas'],(s,f)=>{
    const set=(a,b)=>new Set(s.ventasHist.filter(v=>v.clienteId&&v.fecha>=a&&v.fecha<=b).map(v=>v.clienteId));
    const prev=set(shift(s.today,-55),shift(s.today,-28)),now=set(shift(s.today,-27),s.today);if(prev.size<5)return;
    const back=[...prev].filter(x=>now.has(x)).length,r=C.share(back,prev.size),nuevos=[...now].filter(x=>!prev.has(x)).length;
    return {tipo:'Descriptiva',confianza:segun(prev.size,10,30),prio:r<50?'atencion':'info',impacto:(prev.size-back)*1000,titulo:`Volvió a comprar ${r.toFixed(0)}% de los clientes del período anterior`,
      porque:`${back} de ${prev.size} repitieron en los últimos 28 días; ${pl(nuevos,'cliente no había comprado','clientes no habían comprado')} en los 28 anteriores.`,
      efecto:'La recurrencia sostiene el ingreso.',accion:r<50?'Dar seguimiento a quienes no volvieron.':'Cuidar a los que repiten.',ev:[['Repitieron',String(back)],['No volvieron',String(prev.size-back)]],ir:'crm'};
  });
  rule('cli.concentracion',['clientes','finanzas'],(s,f)=>{
    const l=porCliente(s).sort((a,b)=>b.total-a.total);if(l.length<10)return;
    const total=C.sum(s.ventasHist,v=>v.total),top=C.sum(l.slice(0,5),x=>x.total),p=C.share(top,total);if(p<35)return;
    return {tipo:'Estratégica',prio:'info',impacto:top,titulo:`Cinco clientes suman ${p.toFixed(0)}% de lo vendido`,porque:l.slice(0,5).map(x=>x.nombre).join(', ')+'.',
      efecto:'Perder uno se notaría en los ingresos.',accion:'Darles atención prioritaria y ampliar la base.',ev:l.slice(0,5).map(x=>[x.nombre,f.rd(x.total)]),ir:'crm'};
  });

  /* ───── Marketing y ROI ───── */
  rule('mkt.adquisicion',['marketing'],(s,f)=>{const a=s.adquisicion;if(!a||!a.loaded)return;return {tipo:'Diagnóstica',prio:'info',titulo:'Calidad de atribución comercial',porque:a.text,efecto:'Las referencias verificadas y las ventas registradas no equivalen a conversiones publicitarias agregadas.',accion:'Consultar Inteligencia de adquisición y revisar la cobertura de mensajería.',ev:[['Verificadas',String(a.verified)],['Registradas',String(a.registered)],['Sin atribución',String(a.unattributed)]],ir:'campanas'};});
  rule('mkt.retorno',['marketing','inicio','finanzas'],(s,f)=>{
    const l=s.campanas.filter(c=>c.m.inversion>0);if(!l.length)return;
    const out=[],bad=l.filter(c=>c.m.gananciaNeta<0).sort((a,b)=>a.m.gananciaNeta-b.m.gananciaNeta),good=l.filter(c=>c.m.gananciaNeta>0).sort((a,b)=>b.m.roi-a.m.roi);
    if(bad.length)out.push({key:'pierde',tipo:'Diagnóstica',prio:'atencion',impacto:-C.sum(bad,c=>c.m.gananciaNeta),titulo:`${bad[0].nombre} presenta retorno atribuido negativo (${f.rd(-bad[0].m.gananciaNeta)})`,
      porque:`En total gastó ${f.rd(bad[0].m.inversion)} y sus ventas atribuidas dejan ${f.rd(bad[0].m.ingresos-bad[0].m.costosProd)} de margen.${bad.length>1?` Hay ${bad.length-1} más en la misma situación.`:''}`,
      efecto:bad[0].estado==='Activa'?'Sigue activa: revisar la cobertura comercial antes de concluir.':'El retorno atribuido no incluye ventas sin origen conocido.',accion:'Revisar anuncio, producto y presupuesto.',ev:[['Pedidos atribuidos',String(bad[0].m.pedidos)],['ROI',bad[0].m.roi.toFixed(1)+'%']],ir:'campanas'});
    if(good.length)out.push({key:'mejor',tipo:'Prescriptiva',prio:'oportunidad',impacto:good[0].m.gananciaNeta,titulo:`${good[0].nombre} es la campaña con mejor retorno (${good[0].m.roi.toFixed(0)}%)`,
      porque:`${f.rd(good[0].m.inversion)} invertidos y ${pl(good[0].m.pedidos,'pedido','pedidos')}: ${f.rd(good[0].m.inversion/Math.max(1,good[0].m.pedidos))} por pedido.`,
      efecto:'La atribución depende de que las ventas se marquen con su campaña.',accion:'Verificar volumen, cobertura de atribución y evolución antes de ampliar presupuesto.',ev:good.slice(0,4).map(c=>[c.nombre,c.m.roi.toFixed(0)+'%']),ir:'campanas'});
    return out;
  });

  rule('mkt.mensajes',['marketing'],(s,f)=>{
    const l=s.campanas.filter(c=>c.tipo==='mensajes'&&c.msj?.mensajes>0&&Number.isFinite(c.msj.porMensaje)).sort((a,b)=>a.msj.porMensaje-b.msj.porMensaje);
    if(!l.length)return;
    const c=l[0],x=c.msj,conversion=c.m.pedidos/x.mensajes*100;
    return {tipo:'Comparativa',prio:'info',impacto:c.m.inversion,titulo:c.nombre+' · '+f.rd(x.porMensaje)+' por mensaje',
      porque:uds(x.mensajes)+' mensajes y '+pl(c.m.pedidos,'venta atribuida','ventas atribuidas')+'.',
      efecto:'Relación entre ventas atribuidas y conversaciones: '+conversion.toFixed(1)+'%. No es una conversión individual verificada.',
      accion:'Contrastar costo por mensaje y retorno antes de ajustar la inversión.',ev:[['Mensajes',String(x.mensajes)],['Costo por mensaje',f.rd(x.porMensaje)],['ROI',c.m.roi.toFixed(1)+'%']],ir:'campanas'};
  });

  /* ───── Metas ───── */
  rule('met.ritmo',['metas','inicio','ventas'],(s,f)=>{
    const meta=C.num(s.meta?.global);
    if(!meta)return s.month===s.today.slice(0,7)&&s.allLines.length?{tipo:'Descriptiva',prio:'info',impacto:0,titulo:'Este mes no tiene meta de ventas',porque:'Sin meta no puede medirse el ritmo ni proyectar el cumplimiento.',efecto:'',accion:'Definir la meta mensual en unidades.',ev:[],ir:'metas'}:null;
    const dim=new Date(Date.UTC(+s.month.slice(0,4),+s.month.slice(5,7),0)).getUTCDate(),d=s.partial?+s.today.slice(8,10):dim;
    const hechas=C.sum(s.lines,l=>l.unidades),proy=hechas/d*dim,avance=C.share(hechas,meta),esperado=100*d/dim,falta=Math.max(0,meta-hechas);
    const precioMedio=hechas?C.sum(s.lines,l=>l.ingreso)/hechas:0;
    return {tipo:'Predictiva',prio:proy<meta*.9?'atencion':proy>=meta?'positivo':'info',impacto:Math.abs(meta-proy)*precioMedio,naturaleza:s.partial?'Proyección':'Observado',
      titulo:s.partial?`Meta: ${avance.toFixed(0)}% con ${esperado.toFixed(0)}% del mes; cerraría en ${uds(proy)} de ${Math.round(meta).toLocaleString('es-DO')}`:`Meta: ${avance.toFixed(0)}% cumplida (${uds(hechas)} de ${Math.round(meta).toLocaleString('es-DO')})`,
      porque:`Van ${uds(hechas)} en ${d} días.`,efecto:falta?`Faltan ${uds(falta)}.`:'La meta ya se alcanzó.',accion:falta&&s.partial&&dim>d?`Vender ${uds(Math.ceil(falta/(dim-d)))} por día hasta el cierre.`:'',
      ev:[['Ritmo actual',(hechas/d).toFixed(1)+' uds./día'],['Ritmo requerido',(s.principal&&s.partial&&dim>d?falta/(dim-d):meta/dim).toFixed(1)+' uds./día']],ir:'metas'};
  });
  rule('met.productos',['metas'],(s,f)=>{
    const m=s.meta?.productos;if(!m||!s.partial)return;
    const dim=new Date(Date.UTC(+s.month.slice(0,4),+s.month.slice(5,7),0)).getUTCDate(),d=+s.today.slice(8,10),sold=C.by(s.lines,l=>l.id,l=>l.unidades);
    const l=Object.entries(m).map(([id,t])=>({id,t:C.num(t),h:sold.get(id)||0,name:s.products.find(p=>p.id===id)?.nombre||id})).filter(x=>x.t>0&&x.h<x.t*d/dim*.75).sort((a,b)=>(a.h/a.t)-(b.h/b.t));
    if(!l.length)return;
    return {tipo:'Comparativa',prio:'atencion',impacto:C.sum(l,x=>(x.t*d/dim-x.h)*precio(s,x.id)),titulo:`${pl(l.length,'producto va','productos van')} por debajo del ritmo de su meta`,porque:nombres(l)+'.',
      efecto:'Arrastran la meta general.',accion:'Revisar stock y visibilidad de cada uno.',ev:l.slice(0,4).map(x=>[x.name,`${Math.round(x.h)} de ${x.t}`]),ir:'metas'};
  });

  /* ───── Activos, pasivos y contabilidad ───── */
  rule('act.depreciacion',['activos','contabilidad'],(s,f)=>{
    const l=s.activos.filter(a=>a.depMes>0);if(!l.length)return;const t=C.sum(l,a=>a.depMes);
    return {tipo:'Descriptiva',prio:'info',impacto:t,titulo:`La depreciación resta ${f.rd(t)} este mes`,porque:`Corresponde a ${pl(l.length,'activo','activos')}; no es salida de dinero.`,
      efecto:'Reduce el resultado y el valor en libros.',accion:'Considerarla al fijar precios y al planificar reemplazos.',ev:[...l].sort((a,b)=>b.depMes-a.depMes).slice(0,4).map(a=>[a.nombre,f.rd(a.depMes)]),ir:'activos'};
  });
  rule('act.reemplazo',['activos','estrategia'],(s,f)=>{
    const l=s.activos.filter(a=>a.costo>0&&a.dep>0&&a.valor/a.costo<=.2);if(!l.length)return;
    return {tipo:'Preventiva',prio:'oportunidad',impacto:C.sum(l,a=>a.costo),titulo:`${pl(l.length,'activo está casi depreciado','activos están casi depreciados')}`,porque:l.slice(0,3).map(a=>a.nombre).join(', ')+'.',
      efecto:'Puede acercarse el momento de reemplazarlos.',accion:'Revisar su estado y prever el costo.',ev:l.slice(0,4).map(a=>[a.nombre,f.rd(a.valor)+' en libros']),ir:'activos'};
  });
  rule('con.patrimonio',['contabilidad','activos','pasivos','inicio'],(s,f)=>{
    const a=s.balance,b=s.balancePrior;if(!a||!b||a.bad||b.bad)return;
    const d=a.patrimonio-b.patrimonio,ch=C.change(a.patrimonio,b.patrimonio);if(ch===null||Math.abs(ch)<3)return;
    const l=[['efectivo',a.efectivo-b.efectivo],['por cobrar',a.porCobrar-b.porCobrar],['inventario',a.inv-b.inv],['activos fijos e inversiones',(a.bienes+a.equipos+a.inversiones)-(b.bienes+b.equipos+b.inversiones)],['deudas',-(a.pasivos-b.pasivos)]].sort((x,y)=>Math.abs(y[1])-Math.abs(x[1]));
    return {tipo:'Diagnóstica',prio:d<0?'atencion':'positivo',impacto:Math.abs(d),titulo:`El patrimonio ${d<0?'bajó':'creció'} ${pct(ch)} (${d<0?'−':'+'}${f.rd(Math.abs(d))})`,
      porque:`El mayor movimiento está en ${l[0][0]}: ${l[0][1]<0?'−':'+'}${f.rd(Math.abs(l[0][1]))}.`,efecto:`Patrimonio neto de ${f.rd(a.patrimonio)}.`,accion:'Ver la composición en Activos y Pasivos.',
      ev:l.slice(0,3).map(x=>[x[0],(x[1]<0?'−':'+')+f.rd(Math.abs(x[1]))]),ir:'activos'};
  });
  rule('con.cuentas',['contabilidad','activos','inicio'],(s,f)=>{
    const l=s.cuentas.filter(c=>c.saldo<-.005);if(!l.length)return;
    return {tipo:'Preventiva',prio:'critico',impacto:-C.sum(l,c=>c.saldo),titulo:`${l[0].nombre} tiene saldo negativo (−${f.rd(-l[0].saldo)})`,porque:'Puede faltar un ingreso por registrar o haber un sobregiro real.',
      efecto:'El efectivo total queda distorsionado.',accion:'Conciliar la cuenta con su estado.',ev:l.map(c=>[c.nombre,'−'+f.rd(-c.saldo)]),ir:'activos'};
  });
  rule('con.porcobrar',['contabilidad','inicio','activos','agenda','ventas','clientes'],(s,f)=>{
    const l=s.porCobrar.filter(v=>diff(s.today,String(v.fecha_entrega||v.fecha).slice(0,10))>7);if(!l.length)return;const t=C.sum(l,v=>v.total);
    return {tipo:'Preventiva',prio:'atencion',impacto:t,titulo:`${f.rd(t)} contraentrega llevan más de 7 días sin confirmarse`,porque:`${pl(l.length,'venta','ventas')} sin cobro registrado.`,
      efecto:'Es dinero que aún no está en caja.',accion:'Confirmar el cobro o reclamarlo.',ev:l.slice(0,4).map(v=>[v.cliente||v.id,f.rd(v.total)]),ir:'resumen'};
  });
  /* ───── Descubrimientos: lo que se ve en tu propio historial, sin que lo preguntes (negocio principal) ───── */
  const DIAS=['domingos','lunes','martes','miércoles','jueves','viernes','sábados'];
  const tramo=(l,desde,hasta)=>l.filter(x=>x.fecha>desde&&x.fecha<=hasta);
  const porProducto=l=>{const m=new Map();for(const x of l){const p=m.get(x.id)||{n:x.nombre,u:0};p.u+=x.unidades;m.set(x.id,p);}return m;};
  const hallazgo=o=>({desc:true,naturaleza:'Patrón',ev:[],...o});
  rule('des.dia',['inicio','ventas','finanzas'],(s,f)=>{
    if(!s.principal)return;
    const l=tramo(s.allLines,shift(s.today,-56),s.today),ventas=new Set(l.map(x=>x.venta)).size;
    const primera=s.allLines.reduce((a,x)=>!a||x.fecha<a?x.fecha:a,'');
    if(ventas<20||!primera||diff(s.today,primera)<28)return;
    const dias=Math.min(56,diff(s.today,primera)+1),tot=Array(7).fill(0),veces=Array(7).fill(0);
    for(let i=0;i<dias;i++)veces[new Date(ms(shift(s.today,-i))).getUTCDay()]++;
    for(const x of l)tot[new Date(ms(x.fecha)).getUTCDay()]+=x.ingreso;
    const prom=C.sum(tot)/dias,por=tot.map((t,i)=>veces[i]?t/veces[i]:0),mejor=por.indexOf(Math.max(...por));
    if(!prom||por[mejor]<prom*1.4)return;
    return hallazgo({kicker:'Mira esto',tipo:'Descriptiva',prio:'oportunidad',impacto:por[mejor]-prom,confianza:segun(ventas,30,60),
      titulo:`Los ${DIAS[mejor]} vendes ${(100*(por[mejor]/prom-1)).toFixed(0)}% más que un día promedio`,porque:`Promedio de ${f.rd(por[mejor])} frente a ${f.rd(prom)}.`,
      accion:'Tener surtido y publicar ese día o el anterior.',como:`Se promedia lo vendido por día de la semana en los últimos ${dias} días.`,ir:'ventas'});
  });
  rule('des.cambio',['inicio','ventas','finanzas'],(s,f)=>{
    if(!s.principal||!s.allLines.length)return;
    const semanas=Array.from({length:12},(_,i)=>C.sum(tramo(s.allLines,shift(s.today,-7*(12-i)),shift(s.today,-7*(11-i))),x=>x.ingreso));
    const primera=s.allLines.reduce((a,x)=>!a||x.fecha<a?x.fecha:a,'');if(diff(s.today,primera)<83)return;
    const antes=C.median(semanas.slice(0,8)),ahora=C.median(semanas.slice(8)),ch=C.change(ahora,antes);
    if(ch==null||Math.abs(ch)<25)return;
    return hallazgo({kicker:'Algo cambió',tipo:'Diagnóstica',prio:ch<0?'atencion':'positivo',impacto:Math.abs(ahora-antes)*4,confianza:'media',
      titulo:`Tu semana típica ${ch<0?'bajó':'subió'} ${pct(ch)}`,porque:`Ahora ronda ${f.rd(ahora)}; antes, ${f.rd(antes)}.`,
      accion:ch<0?'Revisar qué dejó de venderse o de publicarse.':'Identificar qué lo impulsó y sostenerlo.',como:'Se compara la semana típica (mediana) de las últimas 4 con la de las 8 anteriores.',ir:'ventas'});
  });
  rule('des.impulso',['inicio','ventas','inventario','comercial'],(s,f)=>{
    if(!s.principal)return;
    const ahora=porProducto(tramo(s.allLines,shift(s.today,-14),s.today)),antes=porProducto(tramo(s.allLines,shift(s.today,-28),shift(s.today,-14))),out=[];
    const sube=[...ahora].map(([id,p])=>({id,...p,a:antes.get(id)?.u||0})).filter(p=>p.a>0&&p.u>=5&&p.u>=p.a*2).sort((a,b)=>b.u-b.a-(a.u-a.a))[0];
    if(sube)out.push(hallazgo({key:'sube:'+sube.id,kicker:'Está despegando',tipo:'Diagnóstica',prio:'oportunidad',impacto:sube.u-sube.a,confianza:segun(sube.u,8,15),
      titulo:`${sube.n}: ${uds(sube.u)} en 14 días, antes ${Math.round(sube.a)}`,porque:'Se está vendiendo al menos el doble.',accion:'Asegurar existencia antes de que se agote.',como:'Se comparan los últimos 14 días con los 14 anteriores.',ir:'inventario'}));
    const reciente=porProducto(tramo(s.allLines,shift(s.today,-14),s.today));
    const frio=[...porProducto(tramo(s.allLines,shift(s.today,-44),shift(s.today,-14)))].map(([id,p])=>({id,...p})).filter(p=>p.u>=5&&!reciente.has(p.id)&&(s.stock.get(p.id)||0)>0).sort((a,b)=>b.u-a.u)[0];
    if(frio)out.push(hallazgo({key:'frio:'+frio.id,kicker:'Se enfrió',tipo:'Preventiva',prio:'atencion',impacto:frio.u,confianza:segun(frio.u,8,15),
      titulo:`${frio.n} lleva 14 días sin venderse`,porque:`En los 30 días anteriores salieron ${uds(frio.u)} y todavía tienes existencia.`,accion:'Mostrarlo de nuevo o revisar precio.',como:'Productos que se movían y dejaron de salir.',ir:'inventario'}));
    return out;
  });
  rule('des.juntos',['inicio','ventas','comercial','marketing'],(s,f)=>{
    if(!s.principal)return;
    const tickets=new Map();for(const x of tramo(s.allLines,shift(s.today,-90),s.today)){const t=tickets.get(x.venta)||new Map();t.set(x.id,x.nombre);tickets.set(x.venta,t);}
    const solo=new Map(),par=new Map();
    for(const t of tickets.values()){const ids=[...t.keys()].sort();for(const id of ids)solo.set(id,(solo.get(id)||0)+1);
      for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const k=ids[i]+'|'+ids[j],v=par.get(k)||{n:0,a:ids[i],b:ids[j],na:t.get(ids[i]),nb:t.get(ids[j])};v.n++;par.set(k,v);}}
    const top=[...par.values()].map(p=>({...p,parte:p.n/Math.min(solo.get(p.a),solo.get(p.b))})).filter(p=>p.n>=3&&p.parte>=.3).sort((a,b)=>b.n-a.n)[0];
    if(!top)return;
    return hallazgo({key:top.a+top.b,kicker:'Suelen irse juntos',tipo:'Estratégica',prio:'oportunidad',impacto:top.n,confianza:segun(top.n,4,8),
      titulo:`${top.na} y ${top.nb} salen juntos`,porque:`${top.n} ventas en 90 días llevaron ambos (${(100*top.parte).toFixed(0)}% de las del menos frecuente).`,
      accion:'Ofrecerlos como combo.',como:'Se cuentan los productos que aparecen en una misma venta. Es una coincidencia, no una causa.',ir:'ventas'});
  });
  rule('man.pendiente',['ventas','inventario','inicio'],(s,f)=>{
    const l=(s.manos||[]).filter(x=>x.dinero>0||x.unidades>0);if(!l.length)return;
    const dinero=C.sum(l,x=>x.dinero),n=C.sum(l,x=>x.unidades);
    return {tipo:'Descriptiva',prio:dinero>0?'atencion':'info',impacto:dinero||n,titulo:dinero>0?`Tus mensajeros tienen ${f.rd(dinero)} por entregarte`:`${uds(n)} en manos de mensajeros`,
      porque:dinero>0?`Además llevan ${uds(n)} de tu mercancía.`:'Sigue siendo tuya hasta que se venda.',accion:dinero>0?'Confirmar lo que te entreguen.':'Revisar quién tiene qué.',
      ev:l.slice(0,4).map(x=>[x.persona,uds(x.unidades)+(x.dinero?' · '+f.rd(x.dinero):'')]),ir:'inventario'};
  });
  rule('pas.vencimientos',['pasivos','inicio','contabilidad'],(s,f)=>{
    const venc=C.sum(s.pasivos,d=>d.vencido),soon=C.sum(s.pasivos,d=>d.vence30),cash=s.balance?.efectivo;
    if(venc>0)return {tipo:'Preventiva',prio:'critico',impacto:venc,titulo:`${f.rd(venc)} en deudas vencidas`,porque:s.pasivos.filter(d=>d.vencido>0).map(d=>d.nombre).slice(0,3).join(', ')+'.',
      efecto:'Puede generar recargos y afectar la relación con el acreedor.',accion:'Pagarlas o renegociar.',ev:s.pasivos.filter(d=>d.vencido>0).slice(0,4).map(d=>[d.nombre,f.rd(d.vencido)]),ir:'pasivos'};
    if(!soon)return;
    return {tipo:'Predictiva',prio:cash!=null&&soon>cash?'critico':cash!=null&&soon>cash*.5?'atencion':'info',impacto:soon,titulo:`Vencen ${f.rd(soon)} de deuda en 30 días`,
      porque:cash==null?'':`Frente a ${f.rd(cash)} de efectivo registrado.`,efecto:cash!=null&&soon>cash?'No alcanza sin ingresos nuevos.':'Compromete parte de la liquidez.',accion:'Reservar el monto por fecha.',
      ev:s.pasivos.filter(d=>d.vence30>0).slice(0,4).map(d=>[d.nombre,f.rd(d.vence30)]),ir:'pasivos'};
  });
  rule('pas.carga',['pasivos','contabilidad','estrategia'],(s,f)=>{
    const a=s.balance;if(!a||a.bad||!a.pasivos||!Number.isFinite(a.endeudamiento))return;
    const l=[...s.pasivos].filter(d=>d.saldo>0).sort((x,y)=>y.saldo-x.saldo);if(!l.length)return;
    return {tipo:'Descriptiva',prio:a.endeudamiento>60?'atencion':'info',impacto:a.pasivos,titulo:`Las deudas financian ${a.endeudamiento.toFixed(0)}% de los activos`,
      porque:`La mayor es ${l[0].nombre}: ${C.share(l[0].saldo,a.pasivos).toFixed(0)}% del total.`,efecto:`Deuda total ${f.rd(a.pasivos)}.`,accion:a.endeudamiento>60?'Evitar nuevas deudas y priorizar abonos.':'Mantener los pagos al día.',
      ev:l.slice(0,4).map(d=>[d.nombre,f.rd(d.saldo)]),ir:'pasivos'};
  });

  /* ───── Agenda y logística ───── */
  rule('age.retrasos',['agenda','inicio','ventas'],(s,f)=>{
    const l=s.entregas.filter(e=>e.estado==='Planificada'&&e.fecha<s.today);
    const hoy=s.entregas.filter(e=>e.estado==='Planificada'&&e.fecha===s.today);
    const out=[];
    if(l.length)out.push({key:'atraso',tipo:'Preventiva',prio:'atencion',impacto:C.sum(l,e=>e.total),titulo:`${pl(l.length,'entrega atrasada','entregas atrasadas')} por ${f.rd(C.sum(l,e=>e.total))}`,porque:'Su fecha pasó y siguen como planificadas.',
      efecto:'El cliente espera y el cobro puede retrasarse.',accion:'Entregar, reprogramar o cancelar.',ev:l.slice(0,4).map(e=>[e.cliente||e.id,day(e.fecha)]),ir:'agenda'});
    if(hoy.length)out.push({key:'hoy',tipo:'Descriptiva',prio:'info',impacto:C.sum(hoy,e=>e.total),titulo:`Hoy hay ${pl(hoy.length,'entrega','entregas')} por ${f.rd(C.sum(hoy,e=>e.total))}`,porque:'',efecto:'',accion:'Confirmar repartidor y horario.',ev:hoy.slice(0,4).map(e=>[e.cliente||e.id,f.rd(e.total)]),ir:'agenda'});
    const seg=s.contactos.filter(c=>c.estado==='Por contactar'&&c.fecha<s.today);
    if(seg.length)out.push({key:'seguimiento',tipo:'Preventiva',prio:'atencion',impacto:seg.length*500,titulo:`${pl(seg.length,'seguimiento pendiente está atrasado','seguimientos pendientes están atrasados')}`,porque:seg.slice(0,3).map(c=>c.nombre).join(', ')+'.',efecto:'Oportunidades que se enfrían.',accion:'Contactar o cerrar el seguimiento.',ev:seg.slice(0,4).map(c=>[c.nombre,day(c.fecha)]),ir:'agenda'});
    return out;
  });
  rule('log.costo',['agenda','territorio','egresos','finanzas'],(s,f)=>{
    const costo=C.sum(enTramo(s.gastos,s.from,s.to).filter(e=>/log[ií]stica/i.test(e.categoria_gasto||'')),e=>e.monto);
    const cobrado=C.sum(enTramo(s.ventasHist,s.from,s.to),v=>v.costoEnvio);
    if(!costo||!cobrado)return;const d=cobrado-costo;
    return {tipo:'Diagnóstica',prio:d<0?'atencion':'positivo',impacto:Math.abs(d),titulo:d<0?`El envío cuesta ${f.rd(-d)} más de lo que se cobra`:`El envío cobrado cubre la logística y deja ${f.rd(d)}`,
      porque:`Cobrado ${f.rd(cobrado)}; gastado en logística ${f.rd(costo)}.`,efecto:d<0?'Cada entrega resta margen.':'La entrega no resta margen.',accion:d<0?'Revisar tarifas por zona.':'Mantener las tarifas.',ev:[['Cobrado',f.rd(cobrado)],['Gasto',f.rd(costo)]],ir:'agenda'};
  });

  /* ───── Inteligencia territorial ───── */
  const zona=v=>String(v.lugarEnvio||'').split(' · ')[0].trim();
  rule('ter.concentracion',['territorio'],(s,f)=>{
    const now=enTramo(s.ventasHist,shift(s.today,-89),s.today).filter(zona);if(now.length<10)return;
    const t=C.by(now,zona,v=>v.total),total=C.sum([...t.values()]),l=[...t].sort((a,b)=>b[1]-a[1]);
    return {tipo:'Estratégica',prio:'info',impacto:l[0][1],titulo:`${l[0][0]} concentra ${C.share(l[0][1],total).toFixed(0)}% de las ventas ubicadas en 90 días`,porque:`${l.length} zonas con ventas registradas.`,
      efecto:'La demanda depende sobre todo de esa zona.',accion:'Evaluar acciones en las zonas que siguen.',ev:l.slice(0,4).map(x=>[x[0],f.rd(x[1])]),ir:'territorio'};
  });
  rule('ter.crecimiento',['territorio','estrategia','marketing'],(s,f)=>{
    const now=C.by(enTramo(s.ventasHist,shift(s.today,-27),s.today),zona,v=>v.total),before=C.by(enTramo(s.ventasHist,shift(s.today,-55),shift(s.today,-28)),zona,v=>v.total);
    const l=C.contributions(now,before).filter(x=>x.before>0&&Math.abs(C.change(x.now,x.before))>=30);if(!l.length)return;const x=l[0];
    return {tipo:'Comparativa',prio:x.delta>0?'oportunidad':'atencion',impacto:Math.abs(x.delta),titulo:`${x.k}: ventas ${x.delta>0?'al alza':'a la baja'} ${pct(C.change(x.now,x.before))} en 28 días`,
      porque:`De ${f.rd(x.before)} a ${f.rd(x.now)}.`,efecto:'Cambio frente a los 28 días anteriores.',accion:x.delta>0?'Evaluar promoción y entregas en esa zona.':'Revisar qué cambió en la zona.',ev:l.slice(0,3).map(y=>[y.k,(y.delta<0?'−':'+')+f.rd(Math.abs(y.delta))]),ir:'territorio'};
  });

  /* ───── Operaciones ───── */
  rule('ope.turno',['operaciones','inicio'],(s,f)=>{
    const o=s.operaciones;if(!o)return;const out=[];
    const inc=(o.incidents||[]).filter(i=>i.status!=='Resuelta'&&i.status!=='Cerrada'),venc=inc.filter(i=>i.due&&i.due<=s.today);
    if(inc.length)out.push({key:'incidencias',tab:['incidencias'],tipo:'Preventiva',prio:venc.length?'atencion':'info',impacto:venc.length*1000+inc.length,titulo:`${pl(inc.length,'incidencia abierta','incidencias abiertas')}${venc.length?`, ${venc.length} al límite o vencidas`:''}`,
      porque:inc.slice(0,3).map(i=>i.title).join('; ')+'.',efecto:'Las no resueltas tienden a repetirse.',accion:'Asignar responsable y fecha.',ev:inc.slice(0,4).map(i=>[i.title,i.priority||'']),ir:'operaciones'});
    const man=(o.maintenance||[]).filter(m=>m.due&&m.due<s.today&&m.status!=='Completado');
    if(man.length)out.push({key:'mantenimiento',tab:['mantenimiento'],tipo:'Preventiva',prio:'atencion',impacto:C.sum(man,m=>m.estimatedCost),titulo:`${pl(man.length,'mantenimiento vencido','mantenimientos vencidos')}`,porque:man.slice(0,3).map(m=>m.title).join(', ')+'.',
      efecto:'Aumenta el riesgo de falla del equipo.',accion:'Programarlo.',ev:man.slice(0,4).map(m=>[m.title,day(m.due)]),ir:'operaciones'});
    const aud=(o.audits||[]).filter(a=>a.score!=null).sort((a,b)=>a.date.localeCompare(b.date));
    if(aud.length){const last=aud.at(-1),prev=aud.slice(-5,-1).map(a=>a.score),base=prev.length?C.median(prev):null;
      if(last.score<80||base!==null&&last.score<base-10)out.push({key:'auditoria',tab:['auditorias'],tipo:'Comparativa',prio:'atencion',impacto:(100-last.score)*100,titulo:`La última auditoría cumplió ${Math.round(last.score)}%`,
        porque:base===null?'Es la primera registrada.':`Lo habitual venía siendo ${Math.round(base)}%.`,efecto:'Hay puntos de control sin cumplir.',accion:'Revisar las no conformidades.',ev:[['Fecha',day(last.date)]],ir:'operaciones'});}
    return out;
  });

  /* ───── Lo propio de cada pestaña, filtro o selección ───── */
  const de=(s,vista)=>s.ctx?.vista===vista;
  const suma=(l,k)=>C.sum(l,x=>x[k]);
  rule('his.extremos',['finanzas'],(s,f)=>{
    if(!de(s,'dashboard')||s.ctx.sub!=='anual')return;
    if(s.meses.length<3)return {solo:'dashboard:anual',principal:true,tipo:'Histórica',prio:'info',impacto:0,titulo:`Solo hay ${pl(s.meses.length,'mes completo','meses completos')} de historial`,porque:'Con al menos tres meses se comparan promedios; con ocho, tendencias.',efecto:'',accion:'',ev:[]};
    const l=s.meses.slice(-12),alto=[...l].sort((a,b)=>b.neto-a.neto)[0],bajo=[...l].sort((a,b)=>a.neto-b.neto)[0];
    const mes=m=>m.slice(5)+'/'+m.slice(0,4),a=l.slice(-3),b=l.slice(-6,-3),pa=suma(a,'ing')/a.length,pb=b.length?suma(b,'ing')/b.length:0,ch=b.length===3?C.change(pa,pb):null;
    return {solo:'dashboard:anual',principal:true,tipo:'Histórica',prio:ch!==null&&ch<=-10?'atencion':'info',impacto:Math.abs(pa-pb),
      titulo:ch===null?`Mejor mes: ${mes(alto.month)} con neto de ${f.rd(alto.neto)}`:`Los últimos 3 meses venden ${pct(ch)} ${ch<0?'menos':'más'} en promedio que los 3 anteriores`,
      porque:`Mejor neto en ${mes(alto.month)} (${f.rd(alto.neto)}) y más bajo en ${mes(bajo.month)} (${f.rd(bajo.neto)}), sobre ${l.length} meses completos.`,
      efecto:`Promedio móvil de ventas: ${f.rd(pa)} al mes.`,accion:'Revisar qué fue distinto en el mejor y en el peor mes.',ev:l.slice(-4).map(m=>[mes(m.month),f.rd(m.neto)]),ir:'dashboard'};
  });
  rule('inv.vista',['inventario'],(s,f)=>{
    if(!de(s,'inventario'))return;
    const costo=new Map(s.compra.map(r=>[r.id,r])),filtro=s.ctx.filtro;
    if(filtro){
      const l=s.compra.filter(r=>filtro==='available'?r.available>0:filtro==='empty'?r.available<=0:filtro==='restricted'?r.unavailable>0:r.available>0&&r.available<=r.rate*(r.lead+7));
      const nombre={available:'disponibles',empty:'sin stock disponible',restricted:'con stock no vendible',low:'con stock bajo'}[filtro];
      return {principal:true,tipo:'Descriptiva',prio:filtro==='available'||!l.length?'info':'atencion',impacto:C.sum(l,r=>r.physical*C.num(r.cost)),titulo:`Filtro activo: ${pl(l.length,'producto','productos')} ${nombre}`,
        porque:l.slice(0,3).map(r=>r.name).join(', ')+(l.length>3?` y ${l.length-3} más.`:l.length?'.':''),efecto:`Al costo suman ${f.rd(C.sum(l,r=>r.physical*C.num(r.cost)))}.`,
        accion:filtro==='empty'&&l.some(r=>r.rate)?'Reponer primero los que tienen ventas recientes.':filtro==='restricted'?'Dar de baja o devolver lo no vendible.':'',ev:l.slice(0,4).map(r=>[r.name,uds(r.available)]),ir:'inventario'};
    }
    if(s.ctx.sub!=='jerarquia')return;
    const cat=id=>s.products.find(p=>p.id===id),capital=new Map(),venta=new Map();
    for(const p of s.products){const k=(p.clasificacionComercial?.macrocategoria)||'Sin categoría';capital.set(k,(capital.get(k)||0)+(s.stock.get(p.id)||0)*C.num(costo.get(p.id)?.cost));}
    for(const l of s.lines)venta.set(l.cat,(venta.get(l.cat)||0)+l.ingreso);
    const tc=C.sum([...capital.values()]),tv=C.sum([...venta.values()]);if(!tc||!tv)return;
    const g=[...capital].map(([k,v])=>({k,c:C.share(v,tc),v:C.share(venta.get(k)||0,tv),d:v})).sort((a,b)=>(b.c-b.v)-(a.c-a.v))[0];
    return {solo:'inventario:jerarquia',principal:true,tipo:'Comparativa',prio:g.c-g.v>=15?'atencion':'info',impacto:g.d,titulo:`${g.k} ocupa ${g.c.toFixed(0)}% del capital y genera ${g.v.toFixed(0)}% de las ventas`,
      porque:'Compara el inventario al costo con las ventas del período, por categoría.',efecto:g.c-g.v>=15?'Tiene más dinero inmovilizado del que sus ventas justifican.':'El capital está repartido en proporción parecida a las ventas.',accion:g.c-g.v>=15?'Comprar menos de esa categoría hasta equilibrar.':'',ev:[...capital].sort((a,b)=>b[1]-a[1]).slice(0,4).map(x=>[x[0],f.rd(x[1])]),ir:'inventario'};
  });
  rule('cat.pestana',['comercial'],(s,f)=>{
    if(!de(s,'catalogo'))return;
    const costo=new Map(s.compra.map(r=>[r.id,r.cost]));
    if(s.ctx.sub==='nuevo'){
      const cat=s.ctx.filtro,l=s.products.filter(p=>!cat||p.clasificacionComercial?.macrocategoria===cat).map(p=>{const c=costo.get(p.id),v=C.num(p.precio);return c>0&&v>0?100*(v-c)/v:null;}).filter(x=>x!==null);
      if(l.length<3)return {solo:'catalogo:nuevo',principal:true,tipo:'Prescriptiva',prio:'info',impacto:0,titulo:cat?`Pocos productos en ${cat} para sugerir un margen`:'Aún no hay margen de referencia para productos nuevos',porque:'Se necesitan al menos 3 productos con precio y costo.',efecto:'',accion:'',ev:[]};
      const m=C.median(l);
      return {solo:'catalogo:nuevo',principal:true,tipo:'Prescriptiva',prio:'info',impacto:l.length,titulo:`${cat?'En '+cat:'En tu catálogo'} el margen típico es ${m.toFixed(0)}%: precio ≈ costo × ${(100/(100-Math.min(m,95))).toFixed(2)}`,
        porque:`Mediana de ${l.length} productos con precio y costo.`,efecto:'Sirve de referencia; el mercado puede pedir otro precio.',accion:'Usarla al fijar el precio del producto nuevo.',ev:[['Margen más bajo',Math.min(...l).toFixed(0)+'%'],['Margen más alto',Math.max(...l).toFixed(0)+'%']],ir:'catalogo'};
    }
    if(!s.products.length)return;
    const sin=s.compra.filter(r=>!r.recent&&!r.previous).length,sc=s.products.filter(p=>!(costo.get(p.id)>0)).length;
    return {solo:'catalogo:directorio',principal:true,tipo:'Descriptiva',prio:sc?'atencion':'info',impacto:s.products.length,titulo:`${pl(s.products.length,'producto','productos')}: ${sin} sin ventas en 8 semanas y ${sc} sin costo`,
      porque:'Estado actual del directorio.',efecto:sc?'Sin costo no se calcula su margen.':'',accion:sc?'Completar los costos que faltan.':sin?'Revisar si los que no se venden deben seguir.':'',ev:[],ir:'catalogo'};
  });
  rule('prv.filtro',['proveedores'],(s,f)=>{
    const filtro=de(s,'proveedores')&&s.ctx.filtro;if(!filtro)return;
    const l=(s.proveedores||[]).filter(p=>filtro==='ALL'||p.activo===false),ids=new Set(l.map(p=>p.id)),compras=lotesCompra(s).filter(x=>ids.has(x.proveedorId)),t=C.sum(compras,x=>x.cantidad*x.costo);
    const ult=compras.map(x=>x.fecha).sort().at(-1);
    return {principal:true,tipo:'Descriptiva',prio:'info',impacto:t,titulo:filtro==='INA'?`${pl(l.length,'proveedor inactivo','proveedores inactivos')}, con ${f.rd(t)} comprados históricamente`:`${pl(l.length,'proveedor','proveedores')} registrados; ${l.filter(p=>p.activo===false).length} inactivos`,
      porque:ult?`Última compra en esta lista: ${day(ult)}/${ult.slice(0,4)}.`:'Sin compras registradas en esta lista.',efecto:'',accion:filtro==='INA'&&t?'Confirmar que sus productos tengan otro proveedor.':'',ev:l.slice(0,4).map(p=>[p.nombre,f.rd(C.sum(compras.filter(x=>x.proveedorId===p.id),x=>x.cantidad*x.costo))]),ir:'proveedores'};
  });
  rule('mkt.filtro',['marketing'],(s,f)=>{
    const filtro=de(s,'campanas')&&s.ctx.filtro;if(!filtro)return;
    const l=s.campanas,inv=C.sum(l,c=>c.m.inversion),gan=C.sum(l,c=>c.m.gananciaNeta),ped=C.sum(l,c=>c.m.pedidos);
    return {principal:true,tipo:'Descriptiva',prio:gan<0?'atencion':'info',impacto:inv,titulo:`${filtro}: ${pl(l.length,'campaña','campañas')}, ${f.rd(inv)} invertidos y ${gan<0?'−':''}${f.rd(Math.abs(gan))} de retorno neto`,
      porque:`${pl(ped,'pedido atribuido','pedidos atribuidos')}.`,efecto:ped?`Costo por pedido: ${f.rd(inv/ped)}.`:'Sin pedidos atribuidos.',accion:gan<0?'Revisar antes de volver a invertir en ellas.':'',ev:l.slice(0,4).map(c=>[c.nombre,c.m.roi.toFixed(0)+'%']),ir:'campanas'};
  });
  rule('ter.metrica',['territorio'],(s,f)=>{
    if(!de(s,'territorio'))return;
    const [met,envio]=String(s.ctx.filtro||'ingresos|ALL').split('|');
    const l=enTramo(s.ventasHist,s.from,s.to).filter(v=>zona(v)&&(envio==='ALL'||(envio==='unknown'?!v.envio:v.envio===envio)));
    if(!l.length)return {principal:true,tipo:'Descriptiva',prio:'info',impacto:0,titulo:'No hay ventas ubicadas con este filtro en el período',porque:'Falta la ubicación en las ventas o el filtro no coincide.',efecto:'',accion:'',ev:[]};
    const valor={ingresos:v=>v.total,ganancia:v=>C.num(v.total)-C.num(v.costo_fifo),unidades:v=>C.sum(v.detalle||[],d=>d.cantidad),ventas:()=>1}[met];
    let t;if(met==='clientes'){const g=new Map();for(const v of l)if(v.clienteId)(g.get(zona(v))||g.set(zona(v),new Set()).get(zona(v))).add(v.clienteId);t=new Map([...g].map(([k,x])=>[k,x.size]));}else t=C.by(l,zona,valor||(v=>v.total));
    const top=[...t].sort((a,b)=>b[1]-a[1]);if(!top.length)return;
    const dinero=met==='ingresos'||met==='ganancia',fmt=v=>dinero?f.rd(v):Math.round(v).toLocaleString('es-DO'),nombre={ingresos:'ingresos',ganancia:'ganancia comercial',unidades:'unidades',ventas:'ventas',clientes:'clientes'}[met]||'ingresos';
    return {principal:true,tipo:'Comparativa',prio:'info',impacto:C.num(top[0][1]),titulo:`${top[0][0]} lidera en ${nombre}: ${fmt(top[0][1])} (${C.share(top[0][1],C.sum([...t.values()])).toFixed(0)}%)`,
      porque:`Ventas del período${envio==='ALL'?'':' con el filtro de envío aplicado'}.`,efecto:top[1]?`Le sigue ${top[1][0]} con ${fmt(top[1][1])}.`:'',accion:'',ev:top.slice(0,4).map(x=>[x[0],fmt(x[1])]),ir:'territorio'};
  });
  const fechaCorta=d=>d.split('-').reverse().join('/');
  rule('act.grupo',['activos'],(s,f)=>{
    const g=de(s,'activos')&&s.ctx.foco?.nombre,d=s.grupoActivo;if(!g||!d)return;
    const sinValor=d.valor==null,dif=d.costo!=null&&!sinValor?d.valor-d.costo:null;
    return {principal:true,tipo:'Descriptiva',prio:'info',impacto:C.num(d.valor),titulo:`${g}: ${sinValor?'valor sin poder calcularse':f.rd(d.valor)} en ${pl(d.registros,'registro','registros')}`,
      porque:`Al ${fechaCorta(d.corte)}.`+(dif===null?'':` Costo o saldo inicial ${f.rd(d.costo)}; diferencia ${dif<0?'−':'+'}${f.rd(Math.abs(dif))}.`),
      efecto:d.dep?`Depreciación acumulada: ${f.rd(d.dep)}.`:'',accion:'',ev:d.items.map(x=>[x[0],f.rd(x[1])]),ir:'activos'};
  });
  rule('pas.grupo',['pasivos'],(s,f)=>{
    const g=de(s,'pasivos')&&s.ctx.foco?.nombre,d=s.grupoPasivo;if(!g||!d)return;
    return {principal:true,tipo:'Descriptiva',prio:d.vencido>0?'atencion':'info',impacto:d.saldo,titulo:`${g}: ${pl(d.deudas.length,'deuda','deudas')} con saldo de ${f.rd(d.saldo)}`,porque:d.vencido?`${f.rd(d.vencido)} ya están vencidos al ${fechaCorta(d.corte)}.`:`Nada vencido al ${fechaCorta(d.corte)}.`,
      efecto:`En los 30 días siguientes vencen ${f.rd(d.vence30)}.`,accion:d.vencido?'Atender primero lo vencido.':'',ev:d.deudas.slice(0,4).map(x=>[x[0],f.rd(x[1])]),ir:'pasivos'};
  });
  rule('cli.foco',['ventas'],(s,f)=>{
    const c=s.ctx?.cliente;if(!c)return;
    const l=s.ventasHist.filter(v=>v.clienteId===c.id&&v.fecha<=s.today),d=[...new Set(l.map(v=>String(v.fecha).slice(0,10)))].sort();
    if(!l.length)return {principal:true,key:'nuevo',tipo:'Descriptiva',prio:'info',impacto:0,titulo:`${c.nombre} aún no tiene compras registradas`,porque:'Sería su primera venta.',efecto:'',accion:'',ev:[]};
    const t=suma(l,'total'),sin=diff(s.today,d.at(-1)),gap=d.length>2?C.median(d.slice(1).map((x,i)=>diff(x,d[i]))):null;
    const fav=[...C.by(l.flatMap(v=>v.detalle||[]),x=>x.nombre,x=>x.cantidad)].sort((a,b)=>b[1]-a[1]).slice(0,3);
    return {principal:true,tipo:'Descriptiva',prio:'info',impacto:t,titulo:`${c.nombre}: ${pl(l.length,'compra','compras')}, ticket medio ${f.rd(t/l.length)}${fav[0]?', suele llevar '+fav[0][0]:''}`,
      porque:`Última hace ${pl(sin,'día','días')}${gap?`; suele comprar cada ${Math.round(gap)}`:''}.`,efecto:`Total comprado: ${f.rd(t)}.`,accion:fav[0]?'Ofrecerle sus productos habituales.':'',ev:fav.map(x=>[x[0],uds(x[1])]),ir:'crm'};
  });
  rule('age.pestana',['agenda'],(s,f)=>{
    if(!de(s,'agenda'))return;
    const pend=s.entregas.filter(e=>e.estado==='Planificada'),cont=s.contactos.filter(c=>c.estado==='Por contactar');
    if(s.ctx.sub==='tablero'){
      const a=pend.filter(e=>e.fecha<s.today).length+cont.filter(c=>c.fecha<s.today).length,h=pend.filter(e=>e.fecha===s.today).length+cont.filter(c=>c.fecha===s.today).length;
      return {solo:'agenda:tablero',principal:true,tipo:'Descriptiva',prio:a?'atencion':'info',impacto:a+h,titulo:`Tablero: ${a} atrasados, ${h} para hoy y ${pend.length+cont.length-a-h} por venir`,porque:'Suma entregas planificadas y contactos pendientes.',efecto:'',accion:a?'Empezar por los atrasados.':'',ev:[['Entregas pendientes',String(pend.length)],['Contactos pendientes',String(cont.length)]],ir:'agenda'};
    }
    const fin=shift(s.today,7),l=[...pend,...cont].filter(x=>x.fecha>=s.today&&x.fecha<=fin),g=[...C.by(l,x=>x.fecha)].sort((a,b)=>b[1]-a[1]);
    return {solo:'agenda:cronologia',principal:true,tipo:'Predictiva',prio:'info',impacto:l.length,naturaleza:'Observado',titulo:g[0]?`Próximos 7 días: ${l.length} compromisos; el más cargado es el ${day(g[0][0])} (${g[0][1]})`:'No hay compromisos en los próximos 7 días',
      porque:'Entregas y contactos ya agendados.',efecto:'',accion:g[0]&&g[0][1]>=4?'Repartir horarios ese día.':'',ev:g.slice(0,4).map(x=>[day(x[0]),String(x[1])]),ir:'agenda'};
  });
  rule('met.dia',['metas'],(s,f)=>{
    if(!de(s,'metas')||s.ctx.sub!=='dia')return;
    const fecha=s.ctx.filtro||s.today,meta=C.num(s.metasDia?.[fecha]?.global),dia=s.allLines.filter(l=>l.fecha===fecha),hechas=suma(dia,'unidades');
    const previos=Array.from({length:8},(_,i)=>shift(fecha,-7*(i+1))).map(d=>C.sum(s.allLines.filter(l=>l.fecha===d),l=>l.unidades)).filter(x=>x>0),tip=previos.length>=4?C.median(previos):null;
    const futuro=fecha>s.today,sem=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'][new Date(ms(fecha)).getUTCDay()];
    const falt=Object.entries(s.metasDia?.[fecha]?.productos||{}).filter(([id,t])=>C.num(t)>0&&!dia.some(l=>l.id===id)).map(([id])=>s.products.find(p=>p.id===id)?.nombre||id);
    return {solo:'metas:dia',principal:true,tipo:futuro?'Predictiva':'Comparativa',naturaleza:futuro?'Proyección':'Observado',prio:!futuro&&fecha<s.today&&meta&&hechas<meta?'atencion':meta&&hechas>=meta?'positivo':'info',impacto:hechas,
      titulo:futuro?(tip!==null?`El ${day(fecha)}: un ${sem} típico vende ${uds(tip)}${meta?` y la meta es ${Math.round(meta)}`:''}`:`El ${day(fecha)} aún no llega`):meta?`El ${day(fecha)}: ${uds(hechas)} de ${Math.round(meta)} (${C.share(hechas,meta).toFixed(0)}%)`:`El ${day(fecha)}: ${uds(hechas)}, sin meta definida`,
      porque:tip!==null?`Un ${sem} típico vende ${uds(tip)} (mediana de ${previos.length} semanas).`:'Aún no hay suficientes semanas para saber lo típico de ese día.',efecto:meta&&tip!==null&&meta>tip*1.2?'La meta está por encima de lo habitual para ese día.':'',
      accion:!meta?'Definir la meta del día.':'',ev:falt.slice(0,4).map(n=>[n,'sin venta']),ir:'metas'};
  });
  rule('ope.pestana',['operaciones'],(s,f)=>{
    if(!de(s,'operaciones')||!s.ops)return;const o=s.operaciones||{},tab=s.ctx.sub,base={principal:true,tab:[tab],ir:'operaciones'};
    if(tab==='turno'){
      const t=s.ops.tareas,ok=t.filter(x=>x.done).length,esHoy=s.ops.dia===s.today,desde=o.started||'',saltos=new Map();
      for(const d of s.ops.historia)if(d.some(x=>x.done))for(const x of d)if(!x.done)saltos.set(x.title,(saltos.get(x.title)||0)+1);
      const peor=[...saltos].sort((a,b)=>b[1]-a[1])[0];
      return {...base,solo:'operaciones:turno',tipo:'Descriptiva',prio:!esHoy&&s.ops.dia<s.today&&ok<t.length&&s.ops.dia>=desde?'atencion':'info',impacto:t.length-ok,titulo:`${esHoy?'Hoy':'El '+day(s.ops.dia)}: ${ok} de ${t.length} tareas completadas`,
        porque:peor&&peor[1]>=3?`La que más se queda sin hacer: «${peor[0]}» (${peor[1]} días en las últimas 4 semanas).`:'Aún no hay un patrón de tareas omitidas.',efecto:'',accion:peor&&peor[1]>=3?'Revisar su horario o responsable.':'',ev:[...saltos].sort((a,b)=>b[1]-a[1]).slice(0,4).map(x=>[x[0],x[1]+' días'])};
    }
    if(tab==='recepcion'){
      const p=s.ops.recepciones.filter(r=>!r.revisada),mal=s.ops.recepciones.filter(r=>r.estado&&r.estado!=='Conforme');
      return {...base,solo:'operaciones:recepcion',tipo:'Preventiva',prio:p.length?'atencion':'info',impacto:suma(p,'monto'),titulo:p.length?`${pl(p.length,'compra','compras')} sin revisar en recepción (${f.rd(suma(p,'monto'))})`:'Todas las compras registradas están revisadas',
        porque:mal.length?`${pl(mal.length,'recepción con diferencias','recepciones con diferencias')}.`:'',efecto:p.length?'Una diferencia sin revisar es difícil de reclamar después.':'',accion:p.length?'Revisar primero las más recientes.':'',ev:p.slice(0,4).map(r=>[r.proveedor+' · '+day(r.fecha),f.rd(r.monto)])};
    }
    if(tab==='incidencias'){
      const l=(o.incidents||[]).filter(i=>diff(s.today,String(i.created).slice(0,10))<=60),g=[...C.by(l,i=>i.category)].sort((a,b)=>b[1]-a[1]);
      return {...base,solo:'operaciones:incidencias',tipo:'Histórica',prio:g[0]&&g[0][1]>=3?'atencion':'info',impacto:l.length,titulo:g[0]?`${g[0][0]} es la categoría más repetida: ${g[0][1]} de ${l.length} en 60 días`:'Sin incidencias registradas en 60 días',porque:'Cuenta abiertas y resueltas.',efecto:'',accion:g[0]&&g[0][1]>=3?'Buscar por qué se repite.':'',ev:g.slice(0,4).map(x=>[x[0],String(x[1])])};
    }
    if(tab==='mantenimiento'){
      const l=(o.maintenance||[]).filter(m=>m.due&&m.due<=shift(s.today,30)&&m.status!=='Completado').sort((a,b)=>a.due.localeCompare(b.due));
      return {...base,solo:'operaciones:mantenimiento',tipo:'Predictiva',prio:'info',impacto:C.sum(l,m=>m.estimatedCost),titulo:l.length?`${pl(l.length,'mantenimiento','mantenimientos')} en 30 días o vencidos: ${f.rd(C.sum(l,m=>m.estimatedCost))} estimados`:'No hay mantenimientos en los próximos 30 días',porque:'',efecto:'',accion:l.length?'Reservar el costo y la fecha.':'',ev:l.slice(0,4).map(m=>[m.title,day(m.due)])};
    }
    if(tab==='auditorias'){
      const l=(o.audits||[]).filter(a=>a.score!=null).sort((a,b)=>a.date.localeCompare(b.date));
      if(!l.length)return {...base,solo:'operaciones:auditorias',tipo:'Descriptiva',prio:'info',impacto:0,titulo:'Aún no hay auditorías registradas',porque:'',efecto:'',accion:'Registrar la primera para tener una referencia.',ev:[]};
      const rec=l.slice(-8),fallos=s.ops.checks.map((n,i)=>[n,rec.filter(a=>a.answers?.[i]==='No conforme').length]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]),m=C.mean(rec.slice(-4).map(a=>a.score)),ant=rec.slice(0,-4),prev=ant.length?C.mean(ant.map(a=>a.score)):null;
      return {...base,solo:'operaciones:auditorias',tipo:'Histórica',prio:prev!==null&&m<prev-5?'atencion':'info',impacto:fallos[0]?.[1]||0,titulo:fallos[0]?`Lo que más falla: ${fallos[0][0]} (${fallos[0][1]} de ${rec.length})`:'Sin no conformidades en las últimas auditorías',
        porque:`Cumplimiento medio reciente ${Math.round(m)}%${prev===null?'':`, antes ${Math.round(prev)}%`}.`,efecto:'',accion:fallos[0]?'Corregir ese punto antes de la próxima auditoría.':'',ev:fallos.slice(0,4).map(x=>[x[0],x[1]+' veces'])};
    }
    if(tab==='procedimientos'){const g=o.guides||[];return {...base,solo:'operaciones:procedimientos',tipo:'Descriptiva',prio:'info',impacto:g.length,titulo:`${pl(g.length,'procedimiento documentado','procedimientos documentados')}`,porque:'Las guías no tienen indicadores propios que analizar.',efecto:'',accion:'',ev:[]};}
  });

  /* ───── Varios negocios ───── */
  rule('gen.negocios',['general'],(s,f)=>{
    const l=(s.negocios||[]).filter(n=>n.x);if(!l.length)return;const out=[];
    const neto=l.map(n=>({n:n.n.nombre,v:n.x.flujo.neto,ing:n.x.flujo.ing,T:n.x.T,a:n.x.actual?.neto,b:n.x.previo?.neto}));
    const rojo=neto.filter(x=>x.v<0);
    if(rojo.length)out.push({key:'perdida',tipo:'Preventiva',prio:'critico',impacto:-C.sum(rojo,x=>x.v),titulo:`${rojo.map(x=>x.n).join(', ')}: período en pérdida (${f.rd(-C.sum(rojo,x=>x.v))})`,porque:'Sus costos y gastos superan sus ingresos.',efecto:'Resta al resultado conjunto.',accion:'Entrar al negocio y revisar sus egresos.',ev:rojo.map(x=>[x.n,'−'+f.rd(-x.v)])});
    const cambios=neto.filter(x=>x.a!=null&&x.b!=null).map(x=>({...x,d:x.a-x.b})).sort((a,b)=>Math.abs(b.d)-Math.abs(a.d));
    if(cambios[0]&&Math.abs(cambios[0].d)>0)out.push({key:'cambio',tipo:'Diagnóstica',prio:cambios[0].d<0?'atencion':'positivo',impacto:Math.abs(cambios[0].d),titulo:`${cambios[0].n} es el que más mueve el neto conjunto (${cambios[0].d<0?'−':'+'}${f.rd(Math.abs(cambios[0].d))})`,porque:'Frente al período comparable.',efecto:'',accion:'Revisar ese negocio primero.',ev:cambios.slice(0,4).map(x=>[x.n,(x.d<0?'−':'+')+f.rd(Math.abs(x.d))])});
    const total=C.sum(neto,x=>x.ing),top=[...neto].sort((a,b)=>b.ing-a.ing)[0];
    if(neto.length>1&&total>0&&C.share(top.ing,total)>=70)out.push({key:'concentra',tipo:'Estratégica',prio:'info',impacto:top.ing,titulo:`${top.n} aporta ${C.share(top.ing,total).toFixed(0)}% de los ingresos`,porque:'Entre los negocios con datos.',efecto:'El conjunto depende de él.',accion:'Vigilar su inventario y liquidez.',ev:neto.map(x=>[x.n,f.rd(x.ing)])});
    return out;
  });

  const sana=h=>Number.isFinite(h.impacto)&&!!h.titulo&&!/NaN|undefined|Infinity|\[object|Invalid Date/.test([h.titulo,h.porque,h.efecto,h.accion,...(h.ev||[]).flat()].join('|'));
  function run(s,format){
    const out=[];
    for(const r of R){
      if(s.soloGeneral&&!r.dominios.includes('general'))continue;
      if(!s.soloGeneral&&r.dominios[0]==='general')continue;
      let x;try{x=r.run(s,format);}catch(e){console.warn('[Intelligence] regla',r.id,e);continue;}
      for(const h of [].concat(x||[]).filter(Boolean)){
        /* Ninguna observación sale con una cifra que no se pudo calcular. */
        if(!sana(h)){console.warn('[Intelligence] regla',r.id,'omitida: cifra no calculable');continue;}
        out.push({confianza:'alta',naturaleza:'Observado',...h,id:r.id+(h.key?':'+h.key:''),dominios:r.dominios});}
    }
    return out;
  }
  const api={run,reglas:R.map(r=>({id:r.id,dominios:r.dominios}))};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.OkenReglas=api;
})(typeof window!=='undefined'?window:globalThis);
