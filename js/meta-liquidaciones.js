/* öken · Liquidación financiera de Meta. El único importe contable es el egreso real.
   Los días de Meta se valoran con sus pagos aplicados; ni la pauta ni sus mensajes se editan. */
window.OkenLiquidaciones=(()=>{
  'use strict';
  const MAX=1e12;
  const nc=n=>{const x=Number(n);return Number.isFinite(x)&&x>=0&&x<=MAX/100?Math.round(x*100):NaN};
  const validInt=n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX;
  const dia=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
  const paso=(s,n)=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
  const within=(d,r)=>!r||(d>=r.from&&d<=r.to);
  const sum=(xs,f)=>xs.reduce((s,x)=>s+f(x),0);
  const same=(p,c)=>!!p&&String(p.cuentaMeta)===String(c.account)&&String(p.campanaMeta)===String(c.campaign)&&p.moneda===c.currency;
  const actual=(e,c)=>same(e?.metaLiquidacion,c)&&!e.anulado;
  function integridad(e){
    const p=e?.metaLiquidacion;if(!p||p.version!==1||!dia(p.desde)||!dia(p.hasta)||p.desde>p.hasta||!Array.isArray(p.dias)||!p.dias.length||!validInt(p.originalCentavos)||p.originalCentavos<=0||!validInt(p.dopCentavos)||p.dopCentavos<=0||nc(e.monto)!==p.dopCentavos)return false;
    if(p.moneda==='DOP'&&p.originalCentavos!==p.dopCentavos)return false;
    const ds=new Set();for(const d of p.dias){if(!dia(d.fecha)||d.fecha<p.desde||d.fecha>p.hasta||ds.has(d.fecha)||!validInt(d.originalCentavos)||!d.originalCentavos||!validInt(d.dopCentavos))return false;ds.add(d.fecha)}
    return sum(p.dias,d=>d.originalCentavos)===p.originalCentavos&&sum(p.dias,d=>d.dopCentavos)===p.dopCentavos;
  }
  // Repartir centavos de forma determinista, sin pérdida por redondeo.
  function repartir(total,pesos){
    const s=sum(pesos,p=>p);if(!s||!total)return pesos.map(()=>0);
    const a=pesos.map((p,i)=>{const v=total*(p/s),b=Math.floor(v);return {i,b,r:v-b}});
    let falta=total-sum(a,x=>x.b);
    const orden=a.slice().sort((x,y)=>y.r-x.r||x.i-y.i);
    for(let i=0;i<falta;i++)orden[i%orden.length].b++;
    return a.map(x=>x.b);
  }
  function diario(rows,entries,c){
    const map=new Map(),bad=entries.filter(e=>actual(e,c)&&!integridad(e));
    const get=fecha=>{if(!map.has(fecha))map.set(fecha,{fecha,invertido:0,pagado:0,dop:0,rows:[]});return map.get(fecha)};
    for(const x of rows){const n=nc(x.monto_original);if(x.moneda!==c.currency||!dia(x.fecha)||!validInt(n))continue;const d=get(x.fecha);d.invertido+=n;d.rows.push(x)}
    for(const e of entries){if(!actual(e,c)||!integridad(e))continue;for(const a of e.metaLiquidacion.dias){const d=get(a.fecha);d.pagado+=a.originalCentavos;d.dop+=a.dopCentavos}}
    return {bad,days:[...map.values()].sort((a,b)=>a.fecha.localeCompare(b.fecha)).map(d=>({...d,pendiente:Math.max(0,d.invertido-d.pagado),credito:Math.max(0,d.pagado-d.invertido)}))};
  }
  function resumen(rows,entries,c,r=null){
    const {days,bad}=diario(rows,entries,c),sel=days.filter(d=>within(d.fecha,r));
    const invertido=sum(sel,d=>d.invertido),pagado=sum(sel,d=>d.pagado),dop=sum(sel,d=>d.dop),credito=sum(sel,d=>d.credito),pendienteDias=sum(sel,d=>d.pendiente),saldo=invertido-pagado;
    const totalSaldo=sum(days,d=>d.invertido-d.pagado);
    return {invertido,pagado,dop,credito,pendienteDias,saldo,disponible:Math.max(0,Math.min(saldo,totalSaldo,pendienteDias)),tasa:pagado?dop/pagado:0,bad,days:sel};
  }
  function plan(rows,entries,c,r,originalCentavos,dopCentavos){
    if(!r||!dia(r.from)||!dia(r.to)||r.from>r.to||!validInt(originalCentavos)||originalCentavos<=0||!validInt(dopCentavos)||dopCentavos<=0||(c.currency==='DOP'&&dopCentavos!==originalCentavos))throw Error('Revisa el período, importe y tasa.');
    const b=resumen(rows,entries,c,r);
    if(b.bad.length)throw Error('Hay una liquidación inconsistente. Revisa el historial antes de registrar otro pago.');
    if(originalCentavos>b.disponible)throw Error('El monto supera el saldo pendiente del período o de la campaña.');
    let resta=originalCentavos;const dias=[];
    for(const d of b.days){const n=Math.min(resta,d.pendiente);if(n>0){dias.push({fecha:d.fecha,originalCentavos:n});resta-=n}if(!resta)break}
    if(resta)throw Error('El saldo cambió; actualiza y verifica nuevamente.');
    const parts=repartir(dopCentavos,dias.map(d=>d.originalCentavos));dias.forEach((d,i)=>d.dopCentavos=parts[i]);
    return dias;
  }
  // Valorar anuncios por día, con el cambio efectivo pagado y el estimado solo en lo pendiente.
  function valorar(rows,entries){
    const by=new Map(),out=new Map();
    for(const r of rows){const k=JSON.stringify([r.metaCuenta,r.metaCampana,r.moneda]);if(!by.has(k))by.set(k,[]);by.get(k).push(r)}
    for(const [key,rs] of by){const [account,campaign,currency]=JSON.parse(key),c={account,campaign,currency};
      const {days}=diario(rs,entries,c);
      for(const d of days){
        const n=Math.min(d.invertido,d.pagado);
        if(!n)continue;
        const dop=Math.round(d.dop*(n/d.pagado)),p=repartir(n,d.rows.map(r=>nc(r.monto_original))),dp=repartir(dop,p);
        d.rows.forEach((r,i)=>{
          const original=nc(r.monto_original),pendiente=original-p[i],tasa=currency==='DOP'?1:Number(r.tasa_usd);
          if(!Number.isFinite(tasa)||tasa<=0)return;
          const montoCent=dp[i]+Math.round(pendiente*tasa);
          out.set(r,{...r,monto:montoCent/100,metaMontoLiquidado:p[i]/100,metaMontoPendiente:pendiente/100,metaDopLiquidado:dp[i]/100,metaTasaEstimada:tasa,...(currency==='USD'&&original?{tasa_usd:montoCent/original}:{})});
        });
      }
    }
    return rows.map(r=>out.get(r)||r);
  }
  function contexto(id){
    const cfg=window.OkenMeta?.liquidacionContexto(),c=window.OkenMeta?.campanas().find(x=>x.id===id);
    if(!cfg||!c)return null;
    return {...cfg,id,campaign:String(c.metaId),nombre:c.nombre,clasificacion:c.clasificacionComercial,c,rows:OkenMeta.datosBrutos(null).filter(r=>r.campanaId===id&&r.moneda===cfg.currency)};
  }
  const allEntries=()=>state.egresos||[];
  const fmt=(n,c)=>`${c==='USD'?'US$':'RD$'} ${formatMoney(n/100)}`;
  const tasaFmt=n=>Number.isFinite(n)&&n>0?n.toLocaleString('es-DO',{minimumFractionDigits:2,maximumFractionDigits:6}):'—';
  const fechaTxt=s=>String(s||'').split('-').reverse().join('/');
  const safe=s=>esc(String(s??''));
  function boton(id,mobile=false){return `<button type="button" class="secondary-action meta-liq-open" data-id="${safe(id)}" onclick="OkenLiquidaciones.abrir(this.dataset.id,${mobile})"><i data-lucide="wallet" aria-hidden="true"></i> Pagos</button>`}
  function corto(id){const c=contexto(id);if(!c)return '';const b=resumen(c.rows,allEntries(),c);return `<span class="meta-liq-mini">Saldo: ${fmt(Math.max(0,b.saldo),c.currency)}${b.credito?' · ajuste por revisar':''}</span>`}
  function opciones(c){
    const ids=new Set(OkenMeta.anuncios(c.id).map(a=>a.id));
    return allEntries().filter(e=>!e.metaLiquidacion&&!e.anulado&&!e.transferId&&!e.activoId&&!e.deudaId&&!e.deudaOrigenId&&nc(e.monto)>0&&(e.campanaId===c.id||ids.has(e.anuncioId))&&/market/i.test(e.categoria_gasto||''));
  }
  const campo=(title,inner)=>`<label class="meta-field">${title}${inner}</label>`;
  const kpi=(title,val,detail='')=>`<div><small>${title}</small><strong>${val}</strong>${detail?`<small>${detail}</small>`:''}</div>`;
  function fechas(c){
    const ds=[...c.covered].filter(dia).filter(d=>d<=hoyISO()).sort(),last=ds.at(-1);if(!last)return null;
    const sel=OkenMeta.rango(),inside=sel?ds.filter(d=>within(d,sel)):ds.filter(d=>d.startsWith(last.slice(0,7))),to=inside.at(-1)||last;
    const min=ds[0];let from=to;while(paso(from,-1)>=min&&paso(from,-1).slice(0,7)===to.slice(0,7)&&c.covered.has(paso(from,-1)))from=paso(from,-1);
    return {from,to,min,max:last};
  }
  function cobertura(c,r){
    if(!dia(r.from)||!dia(r.to)||r.from>r.to||r.to>hoyISO())return false;
    for(let d=r.from,i=0;d<=r.to;d=paso(d,1),i++){if(i>1500||!c.covered.has(d))return false;}
    return true;
  }
  function balanceHTML(c,b){
    return kpi('Invertido',fmt(b.invertido,c.currency))+kpi('Liquidado',fmt(b.pagado,c.currency),c.currency==='USD'?fmt(b.dop,'DOP'):'')+kpi(b.saldo<0?'Saldo a favor':'Pendiente',fmt(Math.abs(b.saldo),c.currency))+kpi(c.currency==='USD'?'Tasa media pagada':'Pagado en RD$',c.currency==='USD'?tasaFmt(b.tasa):fmt(b.dop,'DOP'));
  }
  function historial(c){
    const entries=[...allEntries().filter(e=>actual(e,c)),...(state.egresosAnulados||[]).filter(e=>same(e.metaLiquidacion,c)).map(e=>({...e,anulado:true}))].sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha))||String(b.creadoEn||'').localeCompare(String(a.creadoEn||'')));
    return entries.map(e=>{const p=e.metaLiquidacion,ok=integridad(e),rate=p.originalCentavos?p.dopCentavos/p.originalCentavos:0;return `<div class="meta-liq-history-row"><div><strong>${fechaTxt(p.desde)} – ${fechaTxt(p.hasta)}</strong><small>${e.anulado?'Anulado · ':''}Pago ${fechaTxt(e.fecha)}${p.referencia?' · '+safe(p.referencia):''}${p.vinculado?' · Egreso vinculado':''}${ok?'':' · Revisar'}</small></div><div class="meta-liq-money"><strong>${fmt(p.originalCentavos,c.currency)}</strong><small>${fmt(p.dopCentavos,'DOP')}${c.currency==='USD'?' · '+tasaFmt(rate):''}</small>${!e.anulado?`<button type="button" class="secondary-action" data-id="${safe(e.id)}" onclick="OkenLiquidaciones.anular(this.dataset.id)">${p.vinculado?'Desvincular':'Anular'}</button>`:''}</div></div>`}).join('')||'<p class="meta-note">Aún no hay liquidaciones.</p>';
  }
  let activo=null,saving=false;
  const fval=id=>$id('meta-liq-'+id)?.value||'';
  const fset=(id,v)=>{const el=$id('meta-liq-'+id);if(el)el.value=v};
  const fail=t=>{const el=$id('meta-liq-error');if(el){el.hidden=false;el.textContent=t}else showToast(t,'error')};
  const clear=()=>{const el=$id('meta-liq-error');if(el){el.hidden=true;el.textContent=''}};
  const range=()=>({from:fval('desde'),to:fval('hasta')});
  const linked=c=>opciones(c).find(e=>e.id===fval('existente'));
  const decimals=n=>validInt(n)?(n/100).toFixed(2):'';
  function importe(c,source){
    const e=linked(c),o=$id('meta-liq-original'),t=$id('meta-liq-tasa'),d=$id('meta-liq-dop');if(!o||!t||!d)return;
    const n=nc(o.value);
    if(e){d.value=decimals(nc(e.monto));t.value=n>0?(nc(e.monto)/n).toFixed(6):'';return}
    if(c.currency==='DOP'){d.value=o.value;t.value='1';return}
    if(source==='dop'){const dd=nc(d.value);t.value=n>0&&dd>0?(dd/n).toFixed(6):'';}
    else if(source==='rate'||source==='original'){const r=Number(t.value);d.value=n>0&&r>0&&validInt(Math.round(n*r))?decimals(Math.round(n*r)):'';}
  }
  function actualizar(original=false){
    if(!activo)return;const c=contexto(activo.id);if(!c)return;
    const r=range(),valid=cobertura(c,r),b=valid?resumen(c.rows,allEntries(),c,r):null,e=linked(c);
    const el=$id('meta-liq-periodo');if(el)el.innerHTML=b?kpi('Inversión del período',fmt(b.invertido,c.currency))+kpi('Disponible para liquidar',fmt(b.disponible,c.currency)):'<p class="meta-note">Elige un período completamente sincronizado.</p>';
    const o=$id('meta-liq-original');if(o){o.max=decimals(b?.disponible||0);if(original&&!e){o.value=b?.disponible?decimals(b.disponible):'';importe(c,'original')}}
    const btn=$id('meta-liq-confirm');if(btn)btn.disabled=saving||!c.ready||!valid||!b?.disponible||!!b?.bad.length;
    const msg=$id('meta-liq-ajuste');if(msg){msg.hidden=!b?.credito&&!b?.bad?.length&&!(!c.ready);msg.textContent=!c.ready?'Espera a que Meta termine de sincronizar para registrar pagos.':b?.bad?.length?'Hay una liquidación inconsistente. Revisa el historial.':b?.credito?'Meta ajustó días ya pagados. Existe un exceso de '+fmt(b.credito,c.currency)+'. No se aplica a otras fechas automáticamente.':'';}
  }
  function cambiarExistente(){
    if(!activo)return;const c=contexto(activo.id);if(!c)return;const e=linked(c),o=$id('meta-liq-original'),t=$id('meta-liq-tasa'),d=$id('meta-liq-dop'),f=$id('meta-liq-fecha'),source=$id('meta-liq-origen');const n=e?(c.currency==='DOP'?nc(e.monto):e.moneda==='USD'?nc(e.monto_usd||e.monto_original):NaN):NaN;
    o.readOnly=!!e&&validInt(n)&&n>0;t.readOnly=!!e||c.currency==='DOP';d.readOnly=!!e||c.currency==='DOP';f.readOnly=!!e;source.hidden=!!e;const ref=$id('meta-liq-referencia');if(e){f.value=String(e.fecha||'').slice(0,10);o.value=o.readOnly?decimals(n):'';ref.value=String(e.factura||'').slice(0,120);importe(c,'original');}else{f.value=hoyISO();ref.value='';t.value=c.currency==='DOP'?'1':'';d.value='';actualizar(true)}
    actualizar(false);
  }
  function abrir(id,mobile=false){
    if(saving)return;const c=contexto(id);if(!c)return showToast('No hay datos sincronizados de esa campaña.','error');activo={id,mobile};
    const b=resumen(c.rows,allEntries(),c),fs=fechas(c),ex=opciones(c);
    abrirModal('Pagos de campaña',`<div class="meta-settings meta-liq"><div class="meta-liq-title"><strong>${safe(c.nombre)}</strong>${mobile?'<button type="button" class="secondary-action" onclick="OkenMeta.movil()">Volver</button>':''}</div>
      <div class="meta-mobile-kpis">${balanceHTML(c,b)}</div>
      ${b.credito?`<p class="meta-note">Ajustes de Meta en fechas ya pagadas: ${fmt(b.credito,c.currency)}. El saldo mostrado es neto; no se reasigna un pago sin confirmación.</p>`:''}
      ${fs?`<form id="meta-liq-form" class="meta-liq-form">
        <div class="meta-liq-section meta-liq-action"><strong>Registrar pago</strong><button id="meta-liq-mes" type="button" class="secondary-action">Mes completo</button></div>
        <div class="meta-liq-grid">${campo('Desde',`<input id="meta-liq-desde" type="date" class="input-premium" min="${fs.min}" max="${fs.max}" value="${fs.from}" required>`)}${campo('Hasta',`<input id="meta-liq-hasta" type="date" class="input-premium" min="${fs.min}" max="${fs.max}" value="${fs.to}" required>`)}</div>
        <div id="meta-liq-periodo" class="meta-mobile-kpis"></div>
        <p id="meta-liq-ajuste" class="meta-note" hidden></p>
        ${ex.length?'<p class="meta-note">Si ya registraste el pago en Egresos, vincúlalo en lugar de duplicarlo.</p>'+campo('Origen del pago',`<select id="meta-liq-existente" class="input-premium"><option value="">Registrar un egreso nuevo</option>${ex.map(e=>`<option value="${safe(e.id)}">Vincular · ${fechaTxt(e.fecha)} · ${rd(e.monto)}</option>`).join('')}</select>`):''}
        <div class="meta-liq-grid">${campo('Monto a liquidar ('+c.currency+')',`<input id="meta-liq-original" type="number" inputmode="decimal" min="0.01" step="0.01" class="input-premium" required>`)}${campo(c.currency==='USD'?'Tasa real (RD$/US$)':'Tasa',`<input id="meta-liq-tasa" type="number" inputmode="decimal" step="any" min="0.000001" class="input-premium" ${c.currency==='DOP'?'readonly value="1"':''} required>`)}</div>
        ${campo('Monto real pagado (RD$)',`<input id="meta-liq-dop" type="number" inputmode="decimal" min="0.01" step="0.01" class="input-premium" ${c.currency==='DOP'?'readonly':''} required>`)}
        <div class="meta-liq-grid">${campo('Fecha de pago',`<input id="meta-liq-fecha" type="date" class="input-premium" max="${hoyISO()}" value="${hoyISO()}" required>`)}${campo('Referencia (opcional)','<input id="meta-liq-referencia" type="text" maxlength="120" class="input-premium" autocomplete="off">')}</div>
        <div id="meta-liq-origen"><label class="caja-campo meta-field"><span>Sale de</span><select id="meta-liq-cuenta" class="input-premium"></select></label></div>
        <p id="meta-liq-error" role="alert" class="meta-error" hidden></p>
        <button id="meta-liq-confirm" type="submit" class="rs-primary">Confirmar pago</button>
        <p class="meta-note">Solo se registra dinero realmente pagado. El saldo se calcula con Meta y se aplica primero a los días pendientes del período.</p>
        </form>`:'<p class="meta-note">Espera el primer día sincronizado para liquidar.</p>'}
      <section class="meta-liq-history"><strong>Historial de pagos</strong>${historial(c)}</section></div>`,'max-w-lg');
    window.Caja?.pintar();
    const form=$id('meta-liq-form');if(!form)return;
    $id('meta-liq-desde').onchange=$id('meta-liq-hasta').onchange=()=>{clear();actualizar(true)};
    $id('meta-liq-mes').onclick=()=>{clear();const x=contexto(id),month=fval('hasta').slice(0,7);const ds=x?[...x.covered].filter(d=>dia(d)&&d.startsWith(month)&&d<=hoyISO()).sort():[];if(!ds.length)return fail('Ese mes todavía no tiene datos sincronizados.');fset('desde',ds[0]);fset('hasta',ds.at(-1));actualizar(true);};
    $id('meta-liq-original').oninput=()=>{clear();const x=contexto(id);if(x)importe(x,'original')};
    $id('meta-liq-tasa').oninput=()=>{clear();const x=contexto(id);if(x)importe(x,'rate')};
    $id('meta-liq-dop').oninput=()=>{clear();const x=contexto(id);if(x)importe(x,'dop')};
    if($id('meta-liq-existente'))$id('meta-liq-existente').onchange=()=>{clear();cambiarExistente()};
    form.onsubmit=guardar;actualizar(true);window.lucide?.createIcons();
  }
  async function comprobarNube(){
    if(storageBlocked||!navigator.onLine||!window.NubeSesion||!window.Nube)throw Error('Conéctate a Oken antes de registrar pagos.');
    if(await NubeSesion.sincronizar()!=='ok')throw Error('Hay cambios pendientes o un conflicto de sincronización. Revisa antes de registrar el pago.');
    const r=await Nube.cliente().from('espacios').select('version').eq('clave',LS_KEY).maybeSingle();
    if(r.error||!r.data||String(r.data.version)!==String(Nube.meta().ver[LS_KEY]))throw Error('Los registros cambiaron en otro equipo. Recarga antes de registrar otro pago.');
  }
  async function guardar(ev){
    ev.preventDefault();if(!activo||saving)return;clear();saving=true;const btn=$id('meta-liq-confirm');if(btn)btn.disabled=true;
    const view={...activo},form=ev.target,inputs={r:range(),original:nc(fval('original')),dop:nc(fval('dop')),fecha:fval('fecha'),ref:fval('referencia').trim().slice(0,120),existente:fval('existente'),origen:fval('cuenta')};
    let saved=false;
    try{
      if(!dia(inputs.fecha)||inputs.fecha>hoyISO()||inputs.fecha<inputs.r.to)throw Error('La fecha real de pago debe ser igual o posterior al fin del período, y no futura.');
      await OkenMeta.refresh();await comprobarNube();
      if(form!==$id('meta-liq-form')||!activo||activo.id!==view.id)throw Error('El formulario cambió. Abre nuevamente la liquidación.');
      const c=contexto(view.id);if(!c?.ready||!cobertura(c,inputs.r))throw Error('Meta está actualizando sus datos o el período no está completo. Inténtalo nuevamente.');
      const entries=allEntries(),exist=inputs.existente?opciones(c).find(e=>e.id===inputs.existente):null;
      if(inputs.existente&&!exist)throw Error('Ese egreso ya no está disponible para vincular.');
      if(exist){
        if(nc(exist.monto)!==inputs.dop||String(exist.fecha).slice(0,10)!==inputs.fecha)throw Error('El monto o fecha del egreso cambió.');
        const native=c.currency==='DOP'?nc(exist.monto):exist.moneda==='USD'?nc(exist.monto_usd||exist.monto_original):NaN;
        if(validInt(native)&&native>0&&native!==inputs.original)throw Error('El importe original no coincide con el egreso.');
      }
      if(inputs.ref&&entries.some(e=>actual(e,c)&&String(e.metaLiquidacion.referencia||'').trim().toLowerCase()===inputs.ref.toLowerCase()))throw Error('Ya existe un pago con esta referencia en la campaña.');
      const dias=plan(c.rows,entries,c,inputs.r,inputs.original,inputs.dop),tasa=inputs.dop/inputs.original;
      if(!Number.isFinite(tasa)||tasa<=0)throw Error('Introduce el monto real pagado o la tasa del dólar.');
      if(!exist&&fval('cuenta')!==inputs.origen)throw Error('La cuenta seleccionada cambió. Verifícala antes de continuar.');
      const origen=exist?{}:window.Caja?.pago('meta-liq-cuenta',inputs.dop/100,inputs.fecha,{moneda:c.currency,montoOriginal:inputs.original/100});
      if(!exist&&!origen)throw Error('Selecciona una cuenta o tarjeta válida.');
      const metaLiquidacion={version:1,cuentaMeta:c.account,campanaMeta:c.campaign,moneda:c.currency,desde:inputs.r.from,hasta:inputs.r.to,originalCentavos:inputs.original,dopCentavos:inputs.dop,tasaReal:tasa,dias,referencia:inputs.ref,vinculado:!!exist};
      const before=JSON.stringify(state);
      if(exist){exist.metaLiquidacion=metaLiquidacion}
      else{
        state.egresos.push({...origen,id:uid('EGR-META-PAGO-'),fecha:inputs.fecha,creadoEn:new Date().toISOString(),concepto:'Pago Meta · '+c.nombre+' · '+fechaTxt(inputs.r.from)+'–'+fechaTxt(inputs.r.to),categoria_gasto:'Marketing',campanaId:c.id,anuncioId:null,monto:inputs.dop/100,moneda:c.currency,monto_original:inputs.original/100,...(c.currency==='USD'?{monto_usd:inputs.original/100,tasa_usd:tasa}:{}),metodoPago:origen.metodoPago||'Efectivo',clasificacionComercial:Comercial.object(Comercial.pathOf(c.c)),metaLiquidacion});
      }
      if(!persistir()){state=JSON.parse(before);throw Error('No se pudo guardar el pago. No se añadió otro registro.')}
      saved=true;updateMonthFilterOptions();renderAll();
      const synced=await NubeSesion.sincronizar();
      if(synced!=='ok'){showToast('Pago guardado en este equipo, pendiente de subir a Supabase. No lo registres otra vez.','error');if($id('meta-liq-form')===form){form.querySelectorAll('input,select,button').forEach(x=>x.disabled=true);fail('No repitas el registro. Resuelve la sincronización y recarga para comprobarlo.')}return}
      showToast(exist?'Egreso vinculado sin duplicar el pago.':'Pago registrado y sincronizado.');
      saving=false;abrir(view.id,view.mobile);
    }catch(e){fail(saved?'Pago guardado localmente. Comprueba la sincronización antes de repetirlo.':e.message||'No se pudo registrar.');}
    finally{saving=false;if(!saved&&btn?.isConnected){btn.disabled=false;actualizar(false)}}
  }
  async function anular(id){
    if(saving||!activo)return;const view={...activo},e=allEntries().find(e=>e.id===id&&e.metaLiquidacion);if(!e)return;
    if(e.metaLiquidacion.vinculado&&!confirm('¿Desvincular esta liquidación? El egreso original y su contabilidad se conservan.'))return;
    saving=true;
    try{
      await comprobarNube();const live=allEntries().find(e=>e.id===id&&e.metaLiquidacion);if(!live)throw Error('El pago ya cambió. Actualiza el historial.');
      if(live.metaLiquidacion.vinculado){const before=JSON.stringify(state);(live.metaLiquidacionesDesvinculadas||=[]).push({...live.metaLiquidacion,desvinculadoEn:new Date().toISOString()});delete live.metaLiquidacion;if(!persistir()){state=JSON.parse(before);throw Error('No se pudo desvincular.')}renderAll();}
      else {eliminarEgreso(id);if(allEntries().some(x=>x.id===id))return;}
      const synced=await NubeSesion.sincronizar();if(synced!=='ok'){showToast('Cambio local pendiente de sincronizar. No lo repitas.','error');return}
      showToast(live.metaLiquidacion?'Pago anulado; el saldo queda pendiente.':'Egreso original conservado.');
    }catch(err){showToast(err.message||'No se pudo completar.','error');}
    finally{saving=false;abrir(view.id,view.mobile)}
  }
  return Object.freeze({boton,corto,abrir,anular,valorar,resumen,plan,integridad,repartir});
})();
