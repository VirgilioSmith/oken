/* öken · Une lo que se hizo en dos equipos a la vez. Compara lo último que ambos tenían en común (base)
   con lo de aquí (local) y lo de la cuenta (nube). No adivina: si los dos tocaron el mismo registro lo
   devuelve en `choques`, y si el resultado no cuadra (existencias, saldos) lo devuelve en `duro`. */
window.OkenUnir=(()=>{
const FALTA=undefined,RAMAS=/^(balance|balance\.(cuentas|pasivos)\[\]|clientes\[\]|catalogo\[\]|compras\[\]|resumenEjecutivo|resumenEjecutivo\.cobros|metasGlobales|metasGlobales\.[^.]+|metasGlobales\.[^.]+\.productos|metasDiarias|gestionOperativa|manos|operaciones|waDescartados|cargoLBTR)$/;
const DE_AQUI=/^(formAtributos|formComprasItems|puntoHabitual|activo|tutorial|bienvenida|waDescartados\..+)$/;
const HORAS=new Set(['creadoEn','confirmadoEn','actualizadoEn']);
const objeto=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
function igual(a,b,sinHoras){
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    if(Array.isArray(a))return a.length===b.length&&a.every((x,i)=>igual(x,b[i],sinHoras));
    const claves=o=>Object.keys(o).filter(k=>o[k]!==undefined&&!(sinHoras&&HORAS.has(k))),ka=claves(a);
    return ka.length===claves(b).length&&ka.every(k=>igual(a[k],b[k],sinHoras));
}
const conId=a=>Array.isArray(a)&&a.every(x=>objeto(x)&&x.id!=null)&&new Set(a.map(x=>x.id)).size===a.length;
const suma=(l,f)=>l.reduce((n,x)=>n+(Number(f(x))||0),0);

function unir(base,local,nube,{prefiere='',registro=false}={}){
    const choques=[];let duro='';
    const nombre=(ruta,x)=>{
        const tipo={ventas:'Venta',egresos:'Egreso',clientes:'Cliente',catalogo:'Producto',compras:'Compra',agendaContactos:'Seguimiento',proveedores:'Proveedor',campanas:'Campaña',anuncios:'Anuncio'}[ruta.split(/[.[]/)[0]]||'Registro';
        const texto=objeto(x)&&(x.nombre||x.cliente||x.concepto);return texto?tipo+' «'+String(texto).slice(0,40)+'»':tipo==='Registro'?'Ajuste de '+ruta.split(/[.[]/)[0]:tipo;
    };
    function elegir(ruta,b,l,n){
        if(DE_AQUI.test(ruta))return l;
        if((l||n)?.refTipo!=='caja')choques.push(nombre(ruta,l??n??b)); // esos movimientos salen de su venta o egreso
return prefiere==='nube'?n:l;
    }
    function valor(ruta,b,l,n){
        if(igual(l,n))return n;
        if(igual(l,b))return n;
        if(igual(n,b))return l;
        if(b===FALTA&&l!==FALTA&&n!==FALTA&&igual(l,n,true))return n;
        const listas=[b??[],l,n];
        if(listas.every(conId)&&!/movimientos\[\]/.test(ruta))return lista(ruta,...listas);
        if(Array.isArray(l)&&Array.isArray(n)&&(b===FALTA||Array.isArray(b))&&/^(categoriasGastos|taxonomiaComercial)$/.test(ruta))return conjunto(b??[],l,n);
        if(objeto(l)&&objeto(n)&&(b===FALTA||objeto(b))&&(ruta===''||RAMAS.test(ruta)))return campos(ruta,b??{},l,n);
        return elegir(ruta,b,l,n);
    }
    function campos(ruta,b,l,n){
        const sale={};
        for(const k of new Set([...Object.keys(n),...Object.keys(l)])){
            const r=ruta==='compras[]'&&k==='cantidad_restante'?n[k]:valor(ruta?ruta+'.'+k:k,b[k],l[k],n[k]);
            if(r!==FALTA)sale[k]=r;
        }
        return sale;
    }
    /* Listas de registros: lo nuevo de cada lado entra; lo borrado en un lado sale si el otro no lo tocó. */
    function lista(ruta,b,l,n){
        const B=new Map(b.map(x=>[x.id,x])),L=new Map(l.map(x=>[x.id,x])),N=new Map(n.map(x=>[x.id,x])),hechos=new Map();
        for(const id of new Set([...N.keys(),...L.keys()])){
            const x=B.get(id),a=L.get(id),c=N.get(id);
            const r=valor(ruta+'[]',x,a,c);if(r!==FALTA)hechos.set(id,r);
        }
        const primero=l.findIndex(x=>B.has(x.id)),nuevos=l.filter(x=>!N.has(x.id)&&hechos.has(x.id)),antes=new Set(l.slice(0,Math.max(0,primero)).map(x=>x.id));
        return [...nuevos.filter(x=>antes.has(x.id)),...n.filter(x=>hechos.has(x.id)),...nuevos.filter(x=>!antes.has(x.id))].map(x=>hechos.get(x.id));
    }
    function conjunto(b,l,n){
        const t=x=>JSON.stringify(x),B=new Set(b.map(t)),L=new Set(l.map(t)),N=new Set(n.map(t));
        return [...n.filter(x=>L.has(t(x))||!B.has(t(x))),...l.filter(x=>!N.has(t(x))&&!B.has(t(x)))];
    }
    const unido=campos('',base,local,nube);
    if(registro)return {datos:unido,choques:prefiere?[]:choques,duro};

    /* Existencias: salen de las ventas y bajas reales de cada lote, no de restar dos veces lo mismo. */
    const usado=d=>{
        const m=new Map(),mas=(id,n)=>m.set(id,(m.get(id)||0)+(Number(n)||0));
        for(const v of d.ventas||[])if(v.inventarioAplicado!==false)for(const i of v.detalle||[])for(const a of i.asignaciones||[])mas(a.loteId,a.cantidad);
        for(const a of d.ajustesInventario||[])if(a.tipo==='SALIDA')mas(a.loteId,a.cantidad);
        return m;
    };
    const uB=usado(base),uL=usado(local),uN=usado(nube),uU=usado(unido),de=(m,id)=>m.get(id)||0,mapa=d=>new Map((d.compras||[]).map(x=>[x.id,x]));
    const cB=mapa(base),cL=mapa(local),cN=mapa(nube),cU=mapa(unido);
    for(const [id,x] of cU){
        const b=cB.get(id),l=cL.get(id),n=cN.get(id);if(!b||!l||!n)continue;
        const espera=(c,u)=>b.cantidad_restante+(c.cantidad-b.cantidad)-(de(u,id)-de(uB,id));
        const bienL=l.cantidad_restante===espera(l,uL),bienN=n.cantidad_restante===espera(n,uN);
        let queda=espera(x,uU);
        if(!bienL||!bienN){
            // Un cambio que las ventas no explican solo vale si el otro equipo no movió ese lote.
            const [de1,u1]=bienL?[n,uN]:[l,uL];queda=de1.cantidad_restante;
            if(!bienL&&!bienN||de(uU,id)!==de(u1,id)||x.cantidad!==de1.cantidad)duro||='No se pudo comprobar la existencia de un lote que cambió en los dos equipos.';
        }
        if(queda<0||queda>x.cantidad)duro||='La misma existencia se vendió en los dos equipos y no alcanza para las dos ventas.';
        x!==l&&x!==n?x.cantidad_restante=queda:cU.set(id,{...x,cantidad_restante:queda});
    }
    if(Array.isArray(unido.compras))unido.compras=unido.compras.map(x=>cU.get(x.id));
    for(const id of uU.keys())if(!cU.has(id)&&(cL.has(id)||cN.has(id)))duro||='Se eliminó una compra que el otro equipo ya usó en una venta.';

    /* Nada nuevo puede apuntar a algo que el otro equipo borró. */
    const ids=d=>new Set([d,d.balance||{}].flatMap(o=>Object.values(o)).filter(Array.isArray).flat().map(x=>x?.id).filter(x=>x!=null)),iB=ids(base);
    const tocado=d=>{
        const t=[],listas=(o,b)=>{for(const k in o){const v=o[k];if(!Array.isArray(v))continue;const B=new Map((b?.[k]||[]).map(x=>[x?.id,x]));
            for(const x of v){const y=B.get(x?.id);if(igual(x,y))continue;if(Array.isArray(x?.movimientos)&&y){listas({movimientos:x.movimientos},y);t.push(JSON.stringify({...x,movimientos:0}));}else t.push(JSON.stringify(x));}}};
        listas(d,base);listas(d.balance||{},base.balance);
        for(const k in d.resumenEjecutivo?.cobros||{})if(!igual(d.resumenEjecutivo.cobros[k],base.resumenEjecutivo?.cobros?.[k]))t.push(JSON.stringify(k));
        return t.join('\n');
    };
    for(const [d,otro] of [[local,nube],[nube,local]]){
        const hay=ids(d),borrados=[...iB].filter(id=>!hay.has(id));
        if(borrados.length){const texto=tocado(otro);if(borrados.some(id=>texto.includes(JSON.stringify(id))))duro||='Un equipo eliminó algo que el otro acaba de usar.';}
    }
    /* Las cuentas que cuadraban en cada equipo deben seguir cuadrando juntas. */
    const cuentas=d=>new Map((d.balance?.cuentas||[]).map(c=>[c.id,c])),entra=new Set(['INGRESO','AJUSTE_IN','TRANSF_IN']);
    const minimo=(c,campo,inicial)=>{
        let s=Math.round((Number(c?.[inicial])||0)*100),min=s;const dias=new Map();
        for(const m of c?.movimientos||[])dias.set(m.fecha,(dias.get(m.fecha)||0)+(entra.has(m.tipo)?1:-1)*Math.round((Number(m[campo])||0)*100));
        for(const f of [...dias.keys()].sort()){s+=dias.get(f);min=Math.min(min,s);}
        return min;
    };
    const bL=cuentas(local),bN=cuentas(nube);
    for(const [id,c] of cuentas(unido))for(const [campo,inicial] of [['monto','saldoInicial'],['usd','usdInicial']])
        if(minimo(c,campo,inicial)<0&&minimo(bL.get(id),campo,inicial)>=0&&minimo(bN.get(id),campo,inicial)>=0)duro||='La cuenta «'+c.nombre+'» no alcanza para lo que salió en los dos equipos.';
    /* Dos abonos a la vez a la misma deuda pueden pagar de más: el capital de cada uno se calculó por separado. */
    const deudas=d=>new Map((d.balance?.pasivos||[]).map(x=>[x.id,x])),pagos=x=>(x?.movimientos||[]).filter(m=>m.refTipo!=='caja').map(m=>m.id),dB=deudas(base),dL=deudas(local),dN=deudas(nube);
    for(const [id,b] of dB){const p=new Set(pagos(b)),nuevo=x=>pagos(x).filter(i=>!p.has(i)),a=nuevo(dL.get(id)),c=nuevo(dN.get(id));if(a.some(i=>!c.includes(i))&&c.some(i=>!a.includes(i)))duro||='La deuda «'+(b.nombre||'')+'» se movió en los dos equipos.';}
    return {datos:unido,choques:prefiere?[]:[...new Set(choques)],duro};
}
return Object.freeze({unir});
})();
