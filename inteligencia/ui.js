/* öken Intelligence · presentación: una línea bajo el título de cada pantalla y una hoja con los hallazgos.
   Todo se calcula en el dispositivo. No registra, paga ni modifica nada: solo lee y lleva a la pantalla. */
(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const GRUPOS=[['critico','Crítico'],['atencion','Requiere atención'],['oportunidad','Oportunidades'],['info','Informativo'],['positivo','Reconocimiento']];
  const NOMBRE={resumen:'Resumen',dashboard:'Inteligencia financiera',general:'Todos los negocios',ventas:'Ventas',inventario:'Inventario',catalogo:'Productos',finanzas:'Registrar egreso',gastos:'Egresos',activos:'Activos',pasivos:'Pasivos',proveedores:'Proveedores',crm:'Clientes',campanas:'Marketing y ROI',metas:'Metas',agenda:'Agenda y logística',operaciones:'Operaciones',territorio:'Inteligencia territorial'};
  const IR={compras:['resumen','Compras inteligentes'],dashboard:['dashboard','Ver resultados'],gastos:['gastos','Ver egresos'],inventario:['inventario','Ver inventario'],ventas:['ventas','Ir a ventas'],catalogo:['catalogo','Ver productos'],proveedores:['proveedores','Ver proveedores'],crm:['crm','Ver clientes'],campanas:['campanas','Ver campañas'],metas:['metas','Ver metas'],activos:['activos','Ver activos'],pasivos:['pasivos','Ver pasivos'],resumen:['resumen','Ver resumen'],agenda:['agenda','Ver agenda'],territorio:['territorio','Ver territorio'],operaciones:['operaciones','Ver operaciones']};
  const spark='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><circle cx="19" cy="17" r="1.6"/><circle cx="5.5" cy="18" r="1.1"/></svg>';
  let line,items=[],i=0,sign='',rev=0,timer=0,cache={},ctx=null,dialog=null,returnFocus=null;

  const llave=()=>'oken_intel:'+LS_KEY;
  function memoria(){try{const m=JSON.parse(localStorage.getItem(llave()))||{};return {hide:m.hide||{},seen:m.seen||{},res:m.res||{},util:m.util||{},menos:m.menos||{},sigue:m.sigue||{},nombres:m.nombres||{}};}catch(_){return {hide:{},seen:{},res:{},util:{},menos:{},sigue:{},nombres:{}};}}
  function recordar(m){try{localStorage.setItem(llave(),JSON.stringify(m));}catch(_){}}

  /* El negocio de licor conserva la hoja de antes. */
  const vivo=businessTemplate!=='liquor';
  const RESPUESTAS=[['util','Me resulta útil'],['sigue','Seguir observándolo'],['res','Ya lo resolví'],['intencional','Fue intencional'],['menos','Mostrar menos'],['nunca','No me interesa']];
  const enDias=n=>new Date(Date.parse(hoyISO()+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
  function responder(h,accion){
    const m=memoria(),id=h.id;m.nombres[id]=h.titulo;
    if(accion==='util')m.util[id]=hoyISO();
    else if(accion==='sigue')m.sigue[id]={titulo:h.titulo,fecha:hoyISO()};
    else if(accion==='res')m.res[id]=h.titulo;            // vuelve solo si la situación cambia
    else if(accion==='intencional')m.hide[id]=enDias(60);
    else if(accion==='menos'){m.menos[id]=hoyISO();m.hide[id]=enDias(30);}
    else if(accion==='nunca')m.hide[id]='9999-12-31';
    recordar(m);
    showToast({util:'Lo tendré presente.',sigue:'Lo seguiré observando.',res:'Anotado. Volverá solo si cambia.',intencional:'Anotado como intencional.',menos:'Lo verás menos.',nunca:'No volverá a aparecer.'}[accion],'info');
  }

  function calcular(c){
    const k=JSON.stringify([rev,c,hoyISO(),state.ventas.length,state.egresos.length,state.compras.length]);
    if(cache.k===k)return cache.v;
    let v=[],s=null;
    if(c.vista==='general'){s={soloGeneral:true,negocios:Multinegocio.datos()};v=OkenReglas.run(s,{rd});}
    else{s=OkenContexto.snapshot(c);if(s){
      if(c.foco?.tipo==='grupo-activo')s.activos=s.activos.filter(a=>a.grupo===c.foco.nombre);
      if(c.foco?.tipo==='grupo-pasivo')s.pasivos=s.pasivos.filter(d=>d.grupo===c.foco.nombre);
      if(c.vista==='campanas'&&c.filtro)s.campanas=s.campanas.filter(x=>x.estado===c.filtro);
      v=OkenReglas.run(s,{rd});}}
    cache={k,v:{hallazgos:v,s}};return cache.v;
  }
  function contextoTexto(c,s){
    const partes=[NOMBRE[c.vista]||c.vista];
    if(c.foco)partes.push(c.foco.tipo==='clasificacion'?c.foco.ruta.join(' › '):c.foco.nombre);
    if(s?.cmp)partes.push(s.cmp.range);
    return partes.join(' · ');
  }
  /* Cuando no hay nada que destacar, decirlo con su razón. */
  function vacio(c,s){
    if(c.vista!=='general'&&s&&!s.ventasHist.length&&!s.gastos.length&&!s.lotes.length&&!s.pasivos.length&&!s.activos.length)
      return {titulo:'Aún no hay registros suficientes para analizar',porque:'Las observaciones aparecen al registrar productos, ventas y gastos. No se estima nada sin datos.'};
    return {titulo:'Sin desviaciones relevantes en '+(NOMBRE[c.vista]||'esta pantalla').toLowerCase(),porque:'Con los datos registrados no hay nada que supere los umbrales de atención. Se vuelve a evaluar al cambiar los datos, el período o la selección.'};
  }

  function montar(){
    if(line?.isConnected)return line;
    const h=$('page-title');if(!h)return null;
    line=document.createElement('button');line.type='button';line.id='oi-line';line.setAttribute('aria-haspopup','dialog');
    line.innerHTML=`<span class="oi-mark">${spark}</span><strong></strong><span class="oi-more"></span><span class="oi-chev" aria-hidden="true">›</span>`;
    line.addEventListener('click',abrir);h.parentElement.classList.add('oi-title');h.after(line);return line;
  }
  function mostrar(n,anima){
    const it=items[n];if(!it||!line)return;i=n;
    const put=()=>{const t=line.querySelector('strong');t.textContent=it.titulo;t.classList.remove('oi-swap');line.className='oi-p-'+(it.prio||'none');line.title=it.titulo;
      line.setAttribute('aria-label','öken Intelligence: '+it.titulo+(items.length>1?`. ${items.length-1} más`:''));};
    if(!anima)return put();line.querySelector('strong').classList.add('oi-swap');setTimeout(put,220);
  }
  function actualizar(){
    if(!window.OkenContexto||!montar())return;
    try{
      ctx=OkenContexto.where();
      if(!OkenMotor.dominios(ctx).length){line.hidden=true;return;}
      const {hallazgos,s}=calcular(ctx),m=memoria(),hoy=hoyISO();
      const lista=OkenMotor.seleccionar(hallazgos,ctx,m,hoy);
      const firma=JSON.stringify([ctx.vista,ctx.sub,ctx.foco,ctx.filtro,ctx.cliente,lista.map(h=>h.titulo)]);
      items=lista.length?lista:[vacio(ctx,s)];line.hidden=false;
      line.dataset.vista=ctx.vista;line.querySelector('.oi-more').textContent=lista.length>1?'+'+(lista.length-1):'';
      if(firma!==sign){sign=firma;mostrar(0,false);}
      let nuevo=false;for(const h of lista)if(!m.seen[h.id]){m.seen[h.id]=hoy;nuevo=true;}if(nuevo)recordar(m);
      line.__ctx=contextoTexto(ctx,s);line.__periodo=s?.cmp?.flowLabel||'';
    }catch(e){console.warn('[Intelligence]',e);if(line)line.hidden=true;}
  }
  const pedir=(ms=180)=>{clearTimeout(timer);timer=setTimeout(actualizar,ms);};

  function tarjeta(h,m){
    const desde=m.seen[h.id]&&m.seen[h.id]<hoyISO()?m.seen[h.id].split('-').reverse().join('/'):'';
    const ir=IR[h.ir],puede=ir&&(ir[0]==='resumen'||businessModuleVisible(ir[0]))&&!(ir[0]===ctx.vista&&h.ir!=='compras');
    const sigue=vivo&&m.sigue[h.id];
    /* Un aviso crítico no se puede callar: solo marcarlo útil o seguirlo. */
    const opciones=RESPUESTAS.filter(([a])=>h.prio!=='critico'||a==='util'||a==='sigue');
    return `<article class="oi-card oi-p-${h.prio}" data-id="${esc(h.id)}">
      ${h.kicker?`<span class="oi-kicker">${esc(h.kicker)}</span>`:''}<h4>${esc(h.titulo)}</h4>
      <p class="oi-tags"><span>${esc(h.tipo)}</span><span>${esc(h.naturaleza)}</span><span>Confianza ${esc(h.confianza)}</span>${desde?`<span>Persiste desde ${desde}</span>`:''}${vivo&&m.util[h.id]?'<span>Útil para ti</span>':''}${sigue?'<span>En seguimiento</span>':''}</p>
      ${sigue&&sigue.titulo!==h.titulo?`<p><b>Cuando empezaste a seguirlo:</b> ${esc(sigue.titulo)}</p>`:''}
      ${h.porque?`<p>${esc(h.porque)}</p>`:''}
      ${h.efecto?`<p><b>Impacto:</b> ${esc(h.efecto)}</p>`:''}
      ${h.accion?`<p><b>Qué evaluar:</b> ${esc(h.accion)}</p>`:''}
      ${h.ev?.length?`<ul>${h.ev.map(e=>`<li><span>${esc(e[0])}</span><b>${esc(e[1])}</b></li>`).join('')}</ul>`:''}
      <footer>${puede?`<button type="button" class="oi-go" data-ir="${h.ir}">${esc(ir[1])} →</button>`:'<span></span>'}${vivo?`<details class="oi-opts"><summary>Opciones</summary><div>${opciones.map(([a,t])=>`<button type="button" data-resp="${a}">${t}</button>`).join('')}<button type="button" data-porque>¿Por qué veo esto?</button></div></details>
        <p class="oi-why" hidden>${esc(h.como||'Sale de lo que has registrado en öken (ventas, gastos, inventario, deudas y clientes), comparado con tu propio historial.')}${h.porque?' Se activa porque: '+esc(h.porque):''}</p>`:h.prio!=='critico'?'<button type="button" class="oi-hide">Ocultar 14 días</button>':''}</footer></article>`;
  }
  /* Lo que ha aprendido de tus respuestas, con la opción de deshacerlo. */
  function saber(m){
    const hoy=hoyISO(),fila=(id,texto)=>`<li><span>${esc(m.nombres[id]||texto||id)}</span><button type="button" data-olvida="${esc(id)}">Quitar</button></li>`;
    const grupos=[['En seguimiento',Object.keys(m.sigue)],['Resueltos',Object.keys(m.res)],['Silenciados',Object.keys(m.hide).filter(id=>m.hide[id]>=hoy)],['Útiles para ti',Object.keys(m.util)]].filter(g=>g[1].length);
    if(!grupos.length)return '';
    return `<details class="oi-know"><summary>Lo que öken sabe de ti</summary>${grupos.map(([t,ids])=>`<h5>${t}</h5><ul>${ids.map(id=>fila(id)).join('')}</ul>`).join('')}<p><button type="button" data-olvida-todo>Borrar todo lo aprendido</button></p></details>`;
  }
  function pintar(){
    const m=memoria(),reales=items.filter(x=>x.prio);
    const hallados=reales.filter(x=>x.desc),resto=reales.filter(x=>!x.desc);
    const grupo=(t,l)=>l.length?`<section><h3>${t}<span>${l.length}</span></h3>${l.map(x=>tarjeta(x,m)).join('')}</section>`:'';
    /* Lo crítico primero; después los descubrimientos y el resto. */
    const cuerpo=reales.length?GRUPOS.map(([p,t])=>(p==='atencion'?grupo('Descubrimientos',hallados):'')+grupo(t,resto.filter(x=>x.prio===p))).join(''):`<p class="oi-empty"><b>${esc(items[0].titulo)}</b><br>${esc(items[0].porque)}</p>`;
    const ocultos=vivo?0:Object.values(m.hide).filter(d=>d>=hoyISO()).length;
    dialog.querySelector('.oi-body').innerHTML=cuerpo+(vivo?saber(m):'')+`<p class="oi-foot">${line.__periodo?'Comparación: '+esc(line.__periodo)+'. ':''}Calculado en este equipo con lo registrado; las coincidencias no demuestran causas.${ocultos?` <button type="button" class="oi-restore">Mostrar ${ocultos} ocultos</button>`:''}</p>`;
    dialog.querySelector('.oi-head p').textContent=line.__ctx||'';
  }
  function abrir(){
    cerrar();returnFocus=line;
    dialog=document.createElement('div');dialog.className='oi-layer';
    dialog.innerHTML=`<section class="oi-sheet" role="dialog" aria-modal="true" aria-labelledby="oi-h"><header class="oi-head"><span class="oi-mark">${spark}</span><div><h2 id="oi-h">öken Intelligence</h2><p></p></div><button type="button" class="oi-close" aria-label="Cerrar">×</button></header><div class="oi-body"></div></section>`;
    dialog.addEventListener('click',e=>{
      if(e.target===dialog||e.target.closest('.oi-close'))return cerrar();
      const go=e.target.closest('.oi-go');
      if(go){const d=go.dataset.ir;cerrar();if(d==='compras'&&window.CompraIntel){navigate('resumen');CompraIntel.open();}else navigate(IR[d][0]);return;}
      const resp=e.target.closest('[data-resp]');
      if(resp){const id=resp.closest('.oi-card').dataset.id,h=items.find(x=>x.id===id);if(h){responder(h,resp.dataset.resp);sign='';actualizar();pintar();}return;}
      const porque=e.target.closest('[data-porque]');
      if(porque){const p=porque.closest('footer').querySelector('.oi-why');p.hidden=!p.hidden;return;}
      const olvida=e.target.closest('[data-olvida]');
      if(olvida){const m=memoria(),id=olvida.dataset.olvida;for(const k of ['hide','res','util','menos','sigue','nombres'])delete m[k][id];recordar(m);sign='';actualizar();pintar();const d=dialog.querySelector('.oi-know');if(d)d.open=true;return;}
      if(e.target.closest('[data-olvida-todo]')){if(confirm('¿Borrar todo lo que öken aprendió de tus respuestas?')){recordar({hide:{},seen:{}});sign='';actualizar();pintar();}return;}
      const hide=e.target.closest('.oi-hide');
      if(hide){const m=memoria();m.hide[hide.closest('.oi-card').dataset.id]=new Date(Date.parse(hoyISO()+'T00:00:00Z')+14*864e5).toISOString().slice(0,10);recordar(m);sign='';actualizar();return pintar();}
      if(e.target.closest('.oi-restore')){const m=memoria();m.hide={};recordar(m);sign='';actualizar();pintar();}
    });
    document.body.appendChild(dialog);pintar();dialog.querySelector('.oi-close').focus();
  }
  function cerrar(){if(!dialog)return;dialog.remove();dialog=null;returnFocus?.focus({preventScroll:true});}
  document.addEventListener('keydown',e=>{
    if(!dialog)return;
    if(e.key==='Escape'){e.stopPropagation();e.preventDefault();cerrar();}
    else if(e.key==='Tab'){const f=[...dialog.querySelectorAll('button,summary')];if(!f.length)return;const a=f[0],b=f.at(-1);
      if(e.shiftKey&&document.activeElement===a){e.preventDefault();b.focus();}else if(!e.shiftKey&&document.activeElement===b){e.preventDefault();a.focus();}}
  },true);

  /* Rotación suave; se detiene con el cursor encima, el foco, la hoja abierta o la pestaña oculta. */
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)setInterval(()=>{if(line&&!line.hidden&&items.length>1&&!dialog&&!document.hidden&&!line.matches(':hover,:focus-visible'))mostrar((i+1)%items.length,true);},7500);

  /* El calendario se abre en una ventana: su lectura va dentro de ella. */
  const cal=window.abrirCalendario;if(cal)window.abrirCalendario=function(){
    const r=cal.apply(this,arguments);
    try{const mes=calendarioMes,l=[...state.ventas.filter(v=>v.fecha_entrega&&String(v.fecha_entrega).startsWith(mes)&&agendaEstado(v)!=='Cancelada').map(v=>v.fecha_entrega),...(state.agendaContactos||[]).filter(c=>String(c.fecha).startsWith(mes)).map(c=>c.fecha)];
      const g=[...OkenCalculo.by(l,d=>d)].sort((a,b)=>b[1]-a[1])[0];
      $('mg-body').insertAdjacentHTML('afterbegin',`<p class="oi-inline"><span class="oi-mark">${spark}</span>${g?`${l.length} compromisos en el mes; el día más cargado es el ${g[0].slice(8,10)}/${g[0].slice(5,7)} (${g[1]}).`:'Sin compromisos registrados en este mes.'}</p>`);
    }catch(e){console.warn('[Intelligence]',e);}
    return r;
  };

  /* Se actualiza al navegar, al cambiar datos y al elegir subvistas, filtros o indicadores. */
  const nav=window.navigate;window.navigate=function(){const r=nav.apply(this,arguments);if(line&&ctx?.vista!==window.OkenContexto?.active()){line.hidden=true;sign='';}pedir(0);return r;};
  const all=window.renderAll;window.renderAll=function(){const r=all.apply(this,arguments);rev++;pedir(250);return r;};
  for(const t of ['click','change','focusin'])document.addEventListener(t,e=>{if(!e.target.closest?.('#oi-line,.oi-layer'))pedir(320);});
  window.OkenIntel=Object.freeze({invalidar:()=>{rev++;pedir(250);},actualizar,hallazgos:()=>items.slice()});
  pedir(300);
})();
