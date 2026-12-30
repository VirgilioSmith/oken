/* öken Intelligence · motor de priorización: decide qué hallazgos corresponden a la pantalla y en qué orden. */
(function(root){
  'use strict';
  const PESO={critico:4,atencion:3,oportunidad:2.2,positivo:1.6,info:1};
  /* Pantalla y subvista → dominios que le corresponden (el primero manda). */
  function dominios(ctx){
    const v=ctx.vista,sub=ctx.sub;
    return ({resumen:['inicio'],dashboard:['finanzas'],general:['general'],ventas:['ventas'],inventario:['inventario'],catalogo:['comercial'],
      finanzas:sub==='compra'?['compras']:['egresos'],gastos:['egresos'],activos:['activos','contabilidad'],pasivos:['pasivos'],proveedores:['proveedores'],
      crm:['clientes'],campanas:['marketing'],agenda:['agenda'],operaciones:['operaciones'],territorio:['territorio']})[v]||[];
  }
  function puntuar(h,ctx,doms){
    let p=(PESO[h.prio]||1)*10+Math.log10(1+Math.max(0,h.impacto||0));
    if(h.dominios[0]===doms[0])p+=8;
    if(ctx.vista==='dashboard'&&ctx.sub==='resultado'&&(h.tipo==='Diagnóstica'||h.tipo==='Comparativa'))p+=4;
    if(h.principal)p+=100;
    if(h.desc)p+=6;
    const foco=ctx.foco?.nombre;if(foco&&ctx.foco.tipo!=='clasificacion'&&(h.titulo.includes(foco)||String(h.id).includes(foco)))p+=30;
    return p;
  }
  /* Cada pestaña recibe lo suyo. */
  function deEsaPestana(h,ctx){
    if(h.solo&&h.solo!==ctx.vista+':'+ctx.sub)return false;
    if(ctx.vista==='dashboard'){const futuro=h.tipo==='Histórica'||h.tipo==='Predictiva';return ctx.sub==='anual'?futuro||!!h.principal:h.tipo!=='Histórica';}
    if(ctx.vista==='operaciones'&&ctx.sub&&ctx.sub!=='resumen')return (h.tab||[]).includes(ctx.sub);
    return true;
  }
  function seleccionar(hallazgos,ctx,memoria,hoy){
    const doms=dominios(ctx),ocultos=memoria?.hide||{},resueltos=memoria?.res||{},menos=memoria?.menos||{},vistos=new Set();
    return hallazgos.filter(h=>h.dominios.some(d=>doms.includes(d))&&deEsaPestana(h,ctx)&&!(h.prio!=='critico'&&(ocultos[h.id]>=hoy||resueltos[h.id]===h.titulo)))
      .map(h=>({...h,puntos:puntuar(h,ctx,doms)-(menos[h.id]?15:0)})).sort((a,b)=>b.puntos-a.puntos)
      .filter(h=>!vistos.has(h.titulo)&&vistos.add(h.titulo)).slice(0,ctx.vista==='resumen'?12:10);
  }
  const api={dominios,seleccionar,puntuar};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.OkenMotor=api;
})(typeof window!=='undefined'?window:globalThis);
