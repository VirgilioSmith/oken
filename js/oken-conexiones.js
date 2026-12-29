/* öken · Conexiones y documentación: estado en vivo de cada conexión y guía paso a paso.
   Solo consulta y explica; las conexiones se guardan en OkenMeta y OkenAcq. */
window.OkenGuia=(()=>{
  'use strict';
  let abierto='',origen='',comprobando=false,aviso='';
  const lista=xs=>'<ol class="guia-pasos">'+xs.map(x=>'<li><span>'+x+'</span></li>').join('')+'</ol>';
  const nota=x=>'<p class="acq-note">'+x+'</p>';
  const meta=(url,t)=>'<a class="acq-link" href="'+url+'" target="_blank" rel="noopener noreferrer">'+t+'</a>';
  const permiso=x=>'<code>'+x+'</code>';
  const TEMAS=[
    {id:'meta',grupo:'Conexiones',titulo:'1. Conectar Meta Ads',resumen:'Inversión, mensajes, campañas y anuncios',boton:['Abrir conexión de Meta','meta'],cuerpo:()=>
      nota('Trae la inversión, las conversaciones, las campañas y los anuncios. Es de solo lectura: öken no puede crear, cambiar ni pausar tu publicidad.')+
      '<h5>Antes de empezar</h5>'+nota('Necesitas ser administrador del negocio en Meta y que la cuenta publicitaria esté en dólares o en pesos dominicanos.')+
      '<h5>Pasos</h5>'+lista([
        'Entra a la '+meta('https://business.facebook.com/settings','configuración del negocio en Meta')+'.',
        'En <b>Cuentas publicitarias</b>, elige la tuya y copia su ID. Son solo números.',
        'En <b>Usuarios del sistema</b>, elige uno o crea uno nuevo.',
        'Asígnale la cuenta publicitaria con permiso para <b>ver el rendimiento</b>. Si usarás WhatsApp, asígnale también la cuenta de WhatsApp.',
        'Pulsa <b>Generar token</b>, elige tu app y marca '+permiso('ads_read')+'. Para WhatsApp añade '+permiso('whatsapp_business_management')+' y '+permiso('whatsapp_business_messaging')+'.',
        'No marques '+permiso('ads_management')+'. öken rechaza ese permiso para proteger tu publicidad.',
        'Copia el token en ese momento: Meta puede no volver a mostrarlo.',
        'En öken abre la conexión de Meta, pega el ID y el token, elige desde qué fecha traer datos (hasta 36 meses) y pulsa <b>Conectar y sincronizar</b>.'])+
      '<h5>Cómo saber que quedó bien</h5>'+nota('Arriba aparece «Al día» con la hora. Se actualiza sola cada hora. El histórico entra en tramos de unas tres semanas por hora: un año toma cerca de un día.')+
      nota('Si el token tiene fecha de vencimiento, renuévalo antes en la misma pantalla. No pierdes el histórico.')},
    {id:'whatsapp',grupo:'Conexiones',titulo:'2. Conectar WhatsApp',resumen:'Quién te escribe y desde qué anuncio',boton:['Abrir conexión de WhatsApp','whatsapp'],cuerpo:()=>
      nota('Registra quién te escribe y, cuando Meta lo informa, el anuncio del que vino. öken no guarda el texto de los mensajes.')+
      '<h5>Antes de empezar</h5>'+nota('Tu número debe estar en la plataforma de WhatsApp Business de Meta. Si usas WhatsApp Business en el teléfono, elige la conexión que permite usar ambos a la vez y no borres la cuenta del teléfono.')+
      '<h5>Pasos</h5>'+lista([
        'Entra a '+meta('https://developers.facebook.com/apps/','tus apps de Meta')+' y abre la que tiene WhatsApp.',
        'En <b>WhatsApp → Configuración de la API</b>, copia el <b>ID del número</b>. No es el teléfono.',
        'Copia también el <b>ID de la cuenta de WhatsApp Business</b>, en la misma pantalla.',
        'En <b>Configuración de la app → Básica</b>, copia el <b>ID de la app</b> y el <b>secreto de la app</b>.',
        'En öken abre la conexión de WhatsApp, pega el ID del número y el secreto, y guarda.',
        'Continúa con la guía 3 para activar la recepción.',
        'Vuelve a la conexión y en <b>Vincular cuenta de WhatsApp</b> escribe el ID de la cuenta y el ID de la app.'])+
      nota('Si cambias el secreto o el número, öken pide vincular la cuenta otra vez. Con un secreto nuevo también cambia el token de verificación: repite la guía 3.')},
    {id:'webhook',grupo:'Conexiones',titulo:'3. Activar la recepción de mensajes',resumen:'Webhook de WhatsApp: mensajes y llamadas',boton:['Copiar URL y token','whatsapp'],cuerpo:()=>
      nota('Es el aviso que Meta le envía a öken cada vez que alguien te escribe o te llama.')+
      '<h5>Pasos</h5>'+lista([
        'En öken abre la conexión de WhatsApp y despliega <b>Configuración del webhook</b>.',
        'En Meta abre tu app y entra a <b>WhatsApp → Configuración</b>.',
        'Pega la <b>URL de devolución de llamada</b> y el <b>token de verificación</b>, y pulsa <b>Verificar y guardar</b>.',
        'En los campos del webhook, suscribe '+permiso('messages')+'. Sin este campo no llega ningún cliente.',
        'Si recibes llamadas por WhatsApp, suscribe también '+permiso('calls')+'.',
        'Escribe a tu número desde otro teléfono y pulsa <b>Comprobar conexión</b> en öken.'])+
      '<h5>Cómo saber que quedó bien</h5>'+nota('La comprobación dice «Recepción real confirmada» y la persona aparece en Agenda, en «Nuevos».')},
    {id:'conversiones',grupo:'Conexiones',titulo:'4. Enviar conversiones a Meta',resumen:'Opcional: avisa a Meta qué anuncios venden',boton:['Abrir conversiones','whatsapp'],cuerpo:()=>
      nota('Le informa a Meta qué clics terminaron en venta, para que pueda optimizar mejor. Es opcional: tus reportes funcionan sin esto.')+
      '<h5>Qué se envía</h5>'+nota('Solo ventas confirmadas que vienen de un clic en un anuncio de WhatsApp: el identificador del clic, la cuenta de WhatsApp, la fecha y el importe en RD$. No se envían nombres, teléfonos ni mensajes.')+
      '<h5>Pasos</h5>'+lista([
        'Completa antes las guías 2 y 3.',
        'Genera un token con '+permiso('whatsapp_business_management')+' y '+permiso('whatsapp_business_manage_events')+'.',
        'En la conexión de WhatsApp, abre <b>Conversiones de Meta</b> y pega el ID de la cuenta de WhatsApp Business y el token.',
        'Pulsa <b>Activar envío automático</b>. Puedes pausarlo cuando quieras.'])},
    {id:'identificar',grupo:'Cómo funciona',titulo:'Cómo se identifica cada cliente',resumen:'De un mensaje a una venta con anuncio',cuerpo:()=>
      lista([
        'La persona pulsa tu anuncio y te escribe. Meta envía a öken el ID del anuncio junto con el mensaje.',
        'Aparece en Agenda, en <b>Nuevos</b>, durante 7 días. Marca si compró, si está pendiente o descártala.',
        'Al crear el cliente, öken lo enlaza por su teléfono o por su usuario de WhatsApp.',
        'Al confirmar la venta, se le asigna el último anuncio recibido, si fue hasta 7 días antes de la orden.'])+
      '<h5>Qué significa cada origen</h5><dl class="guia-def"><dt>Verificada</dt><dd>Meta envió el ID del anuncio. Es la evidencia más fuerte.</dd><dt>Registrada</dt><dd>El origen lo indicó una persona o una etiqueta de Meta.</dd><dt>Marketing · por identificar</dt><dd>Se marcó como marketing, pero aún falta el anuncio.</dd><dt>Sin atribución</dt><dd>No hay evidencia. öken no la adivina.</dd></dl>'+
      '<h5>Por qué algunos llegan sin anuncio</h5>'+nota('öken solo puede mostrar el anuncio si Meta manda su ID. Quien guarda tu número y escribe después, o llega por un enlace, una recomendación o tu perfil, normalmente entra sin ID. También puede faltar en clientes que sí vieron un anuncio. En esos casos se registra el contacto y el origen queda sin confirmar.')},
    {id:'numeros',grupo:'Cómo funciona',titulo:'Cómo leer los números',resumen:'Conversaciones, ventas, costo y ROI',cuerpo:()=>
      '<dl class="guia-def"><dt>Inversión</dt><dd>Lo que Meta reporta como gastado. Si la cuenta es en dólares, se convierte con la tasa histórica de cada día.</dd><dt>Conversaciones</dt><dd>Las que Meta atribuye a tus anuncios. Es un total agregado: no coincide necesariamente con los contactos registrados en öken.</dd><dt>Ventas atribuidas</dt><dd>Ventas confirmadas con origen verificado o registrado. Las agendadas no cuentan hasta confirmarse.</dd><dt>Costo por venta</dt><dd>Inversión dividida entre ventas atribuidas.</dd><dt>≥</dt><dd>Meta informó solo una parte de los datos.</dd><dt>—</dt><dd>No hay datos suficientes para calcularlo.</dd></dl>'+
      nota('La edad, el género y la ubicación son estadísticas agregadas de Meta. No describen a un comprador en particular.')},
    {id:'problemas',grupo:'Ayuda',titulo:'Solución de problemas',resumen:'Qué hacer con cada aviso',cuerpo:()=>
      '<dl class="guia-def">'+[
        ['El token de Meta venció o fue revocado','Genera uno nuevo con los mismos permisos (guía 1) y pégalo en la conexión de Meta. El histórico se conserva.'],
        ['Usa un token con permiso ads_read, sin ads_management','Genera el token otra vez sin marcar ads_management.'],
        ['Meta no concedió acceso a esta cuenta publicitaria','Asigna la cuenta publicitaria al usuario del sistema y genera un token nuevo.'],
        ['Meta limitó temporalmente la consulta','No hagas nada. öken vuelve a intentarlo en la próxima hora.'],
        ['La cuenta vinculada conserva su histórico','Cada negocio usa una sola cuenta publicitaria. Para otra cuenta, crea otro negocio en öken.'],
        ['El número no pertenece a esta cuenta','Revisa que copiaste el ID del número y no el teléfono, y que la cuenta de WhatsApp es la correcta.'],
        ['La aplicación no coincide con el secreto','El ID y el secreto deben ser de la misma app. Vuelve a copiarlos de Configuración de la app → Básica.'],
        ['La app no está suscrita a la cuenta de WhatsApp','En Meta, revisa que esa app esté conectada a tu cuenta de WhatsApp Business. Después comprueba de nuevo.'],
        ['Falta suscribir messages','En WhatsApp → Configuración, activa el campo messages (guía 3).'],
        ['La URL del webhook no coincide','Copia otra vez la URL y el token desde öken y guárdalos en Meta. Si otra herramienta usa esa app, sus avisos dejarán de llegarle.'],
        ['Conectado, pero no llegan clientes','Escribe desde otro teléfono. Si no aparece en un minuto, pulsa Comprobar todo y sigue el aviso.'],
        ['Una venta quedó sin anuncio','Revisa que el cliente tenga el mismo teléfono con el que escribió y que no esté repetido en dos fichas.']
      ].map(([a,b])=>'<dt>'+a+'</dt><dd>'+b+'</dd>').join('')+'</dl>'},
    {id:'seguridad',grupo:'Ayuda',titulo:'Seguridad y privacidad',resumen:'Qué se guarda y qué no',cuerpo:()=>
      '<dl class="guia-def"><dt>Tokens y secretos</dt><dd>Se guardan cifrados en el servidor. No quedan en el navegador y öken no los vuelve a mostrar.</dd><dt>Publicidad</dt><dd>Solo lectura. öken no puede gastar ni modificar tus campañas.</dd><dt>Mensajes</dt><dd>Se guarda el contacto, la fecha y el anuncio. No se guarda el texto.</dd><dt>Avisos de Meta</dt><dd>Cada aviso trae una firma. Los que no la cumplen se rechazan.</dd></dl>'+
      nota('No compartas tu token ni el secreto por chat o correo. Si se filtran, genera otros en Meta y actualízalos aquí.')}
  ];
  const conexiones=()=>[
    {id:'meta',nombre:'Meta Ads',...OkenMeta.conexion()},
    ...OkenAcq.conexiones()
  ];
  const visible=()=>$id('oken-guia')&&!$id('modal-generico')?.classList.contains('hidden');
  function filas(){
    const xs=conexiones(),oblig=xs.filter(x=>!x.opcional),bien=oblig.filter(x=>x.nivel==='ok').length;
    return '<div class="acq-panel-title"><div><h4>Estado de las conexiones</h4><p class="acq-note">'+(bien===oblig.length?'Todo lo necesario está funcionando.':bien+' de '+oblig.length+' conexiones necesarias funcionando.')+'</p></div>'+
      (OkenMeta.disponible()?'<button type="button" class="secondary-action" onclick="OkenGuia.comprobar()" '+(comprobando?'disabled':'')+'>'+(comprobando?'Comprobando…':'Comprobar todo')+'</button>':'')+'</div>'+
      (aviso?'<p class="acq-note" role="alert">'+esc(aviso)+'</p>':'')+
      '<ul class="guia-estado">'+xs.map(x=>'<li><i class="guia-punto is-'+x.nivel+'" aria-hidden="true"></i><div><strong>'+esc(x.nombre)+(x.opcional?' <small>Opcional</small>':'')+'</strong><p>'+esc(x.texto)+'</p></div><button type="button" class="acq-link" onclick="OkenGuia.tema(\''+(x.nivel==='error'?'problemas':x.id)+'\')">'+(x.nivel==='error'?'Resolver':'Ver guía')+'</button></li>').join('')+'</ul>';
  }
  function pintarEstado(){const s=$id('oken-guia-estado');if(visible()&&s)s.innerHTML=filas()}
  function contenido(){
    let grupo='';
    return '<section class="acq-panel" id="oken-guia-estado" aria-live="polite">'+filas()+'</section>'+
      TEMAS.map(t=>{const g=t.grupo!==grupo?'<h4 class="guia-grupo">'+t.grupo+'</h4>':'';grupo=t.grupo;
        return g+'<details class="guia-tema" id="guia-'+t.id+'" '+(abierto===t.id?'open':'')+'><summary><span><b>'+t.titulo+'</b><small>'+t.resumen+'</small></span></summary><div class="guia-cuerpo">'+t.cuerpo()+
          (t.boton?'<button type="button" class="secondary-action acq-primary" onclick="OkenGuia.configurar(\''+t.boton[1]+'\')">'+t.boton[0]+'</button>':'')+'</div></details>'}).join('')+
      nota('Meta cambia a veces los nombres de sus menús. Si no ves uno igual, busca el más parecido.')+
      (origen?'<button type="button" class="secondary-action" onclick="OkenGuia.volver()">Volver</button>':'');
  }
  function abrir(tema=''){
    if(!visible())origen=$id('acq-root')&&!$id('modal-generico')?.classList.contains('hidden')?'adquisicion':document.documentElement.classList.contains('movil')&&$id('meta-mobile-content')&&!$id('modal-generico')?.classList.contains('hidden')?'movil':'';
    abierto=TEMAS.some(t=>t.id===tema)?tema:'';aviso='';
    abrirModal('Documentación','<div id="oken-guia" class="acq-root guia">'+contenido()+'</div>','max-w-3xl');
    const body=$id('mg-body');if(body)body.scrollTop=0;
    if(abierto)mostrar(abierto);
    if(OkenMeta.disponible())OkenAcq.consultar().then(pintarEstado);
  }
  function mostrar(id){const d=$id('guia-'+id);if(!d)return;d.open=true;const body=$id('mg-body');if(body)body.scrollTop+=d.getBoundingClientRect().top-body.getBoundingClientRect().top-12;d.querySelector('summary')?.focus({preventScroll:true})}
  async function comprobar(){
    if(comprobando)return;comprobando=true;aviso='';pintarEstado();
    try{await OkenMeta.refresh(true);aviso=await OkenAcq.diagnosticar()}
    finally{comprobando=false;pintarEstado()}
  }
  function configurar(que){if(!OkenMeta.disponible())return showToast('Disponible en tu negocio personal con sesión iniciada.','error');if(que==='meta')OkenMeta.ajustes();else OkenAcq.settings()}
  function volver(){if(origen==='adquisicion')OkenAcq.back();else OkenMeta.movil()}
  return Object.freeze({abrir,tema:mostrar,comprobar,configurar,volver});
})();
