/* öken · Bancos: la institución se crea una vez y de ella cuelgan sus cuentas, tarjetas y préstamos.
   El vínculo es el nombre guardado en `entidad`, así que las cuentas y deudas anteriores aparecen solas. */
(()=>{
const TIPOS=['Banco','Asociación de ahorros y préstamos','Cooperativa','Financiera','Otra institución'];
const DEUDAS={'Tarjeta de crédito':'Tarjeta de crédito','Préstamo bancario':'Préstamo','Financiamiento de proveedor':'Financiamiento de proveedor'};
const DE_BANCO=['Banco','Entidad financiera no bancaria'];
const clave=x=>String(x||'').trim().toLowerCase();
const cuentas=()=>state.balance?.cuentas||[];
const pasivos=()=>state.balance?.pasivos||[];
const esCaja=c=>clave(c.tipo).includes('caja')||clave(c.tipo)==='efectivo';
const deBanco=d=>!d.proveedorId&&!d.proveedorNombre&&(DE_BANCO.includes(tipoAcreedor(d))||d.tipo==='Tarjeta de crédito');

function lista(){
    const m=new Map((state.balance?.bancos||[]).map(b=>[clave(b.nombre),b]));
    for(const n of [...cuentas().filter(c=>!esCaja(c)).map(c=>c.entidad),...pasivos().filter(deBanco).map(d=>d.entidad)])
        if(clave(n)&&!m.has(clave(n)))m.set(clave(n),{nombre:n.trim(),tipo:'Banco'});
    return [...m.values()].sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
}
function crear(nombre,tipo){
    nombre=String(nombre||'').trim();
    if(!nombre){showToast('Escribe el nombre del banco.','error');return null;}
    const existe=lista().find(b=>clave(b.nombre)===clave(nombre));
    if(existe){showToast('Ese banco ya estaba creado.','info');return existe;}
    const b={id:uid('BAN-'),nombre:nombre.slice(0,80),tipo:TIPOS.includes(tipo)?tipo:TIPOS[0]};
    (state.balance.bancos||=[]).push(b);
    if(!persistir()){state.balance.bancos.pop();return null;}
    showToast('Banco creado.');return b;
}
const camposNuevo=id=>`<input id="${id}-nombre" maxlength="80" class="input-premium" placeholder="Ej.: Banco Popular" aria-label="Nombre del banco"><select id="${id}-tipo" class="input-premium" aria-label="Tipo de institución">${TIPOS.map(t=>`<option>${t}</option>`).join('')}</select>`;
const opciones=valor=>{
    const l=lista(),falta=valor&&!l.some(b=>clave(b.nombre)===clave(valor));
    return `<option value="">Sin banco</option>${(falta?[{nombre:valor},...l]:l).map(b=>`<option value="${esc(b.nombre)}" ${clave(b.nombre)===clave(valor)?'selected':''}>${esc(b.nombre)}</option>`).join('')}`;
};
/* Convierte el campo de texto de la entidad en un selector de bancos con «+»; el texto sigue siendo lo que se guarda. */
function selector(input,activo){
    if(!input)return;
    let caja=$id(input.id+'-banco');
    if(!caja){
        if(!activo)return;
        input.insertAdjacentHTML('afterend',`<div id="${input.id}-banco" class="ban-campo"><div class="ban-fila"><select class="input-premium" aria-label="Banco">${opciones(input.value)}</select><button type="button" class="secondary-action" aria-label="Crear banco">+ Banco</button></div><div class="ban-nuevo" hidden>${camposNuevo(input.id+'-nb')}<button type="button" class="${BTN_DARK}">Crear</button></div></div>`);
        caja=$id(input.id+'-banco');
        const sel=caja.querySelector('select'),nuevo=caja.querySelector('.ban-nuevo'),[mas,ok]=caja.querySelectorAll('button');
        sel.onchange=()=>{input.value=sel.value;input.dispatchEvent(new Event('input',{bubbles:true}));};
        mas.onclick=()=>{nuevo.hidden=!nuevo.hidden;if(!nuevo.hidden)$id(input.id+'-nb-nombre').focus();};
        const guardar=()=>{const b=crear($id(input.id+'-nb-nombre').value,$id(input.id+'-nb-tipo').value);if(!b)return;sel.innerHTML=opciones(b.nombre);sel.onchange();$id(input.id+'-nb-nombre').value='';nuevo.hidden=true;};
        ok.onclick=guardar;
        $id(input.id+'-nb-nombre').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();guardar();}};
    }
    caja.hidden=!activo;input.hidden=activo;
    if(activo){const sel=caja.querySelector('select');sel.innerHTML=opciones(input.value);}
}

/* ── Deuda ── */
const syncAcreedorBase=syncAcreedorPasivo;
syncAcreedorPasivo=function(){
    syncAcreedorBase();
    selector($id('pas-entidad'),DE_BANCO.includes($id('pas-acreedor-tipo')?.value));
};
const syncTipoBase=syncPasivoTipo;
syncPasivoTipo=function(){
    syncTipoBase();
    if($id('pas-acreedor-tipo')&&$id('pas-tipo').value==='Tarjeta de crédito'){$id('pas-acreedor-tipo').value='Banco';syncAcreedorPasivo();}
};

/* ── Cuenta ── */
const abrirCuentaBase=abrirCuenta;
abrirCuenta=function(){
    abrirCuentaBase();
    const tipo=$id('cta-tipo'),sync=()=>selector($id('cta-entidad'),!esCaja({tipo:tipo.value}));
    $id('cta-entidad').closest('label').parentElement.insertAdjacentHTML('beforeend',`<div class="ban-cuenta sm:col-span-2"><label class="text-xs font-bold text-slate-500">Moneda<select id="cta-moneda" class="input-premium"><option value="DOP">Pesos · RD$</option><option value="USD">Dólares · US$</option></select></label><label class="text-xs font-bold text-slate-500" data-usd>Tasa de hoy (RD$ por US$)<input id="cta-cambio" type="number" min="0.01" step="0.01" class="input-premium"></label><label class="text-xs font-bold text-slate-500">Tipo de cuenta<select id="cta-subtipo" class="input-premium"><option>Ahorros</option><option>Corriente</option></select></label><label class="text-xs font-bold text-slate-500">Últimos 4 dígitos<input id="cta-u4" maxlength="4" pattern="[0-9]{4}" inputmode="numeric" class="input-premium" placeholder="Opcional"></label><label class="text-xs font-bold text-slate-500">Interés anual (%)<input id="cta-tasa" type="number" min="0" max="100" step="0.01" class="input-premium" placeholder="Opcional"></label></div>`);
    const etiqueta=$id('cta-saldo').closest('label').firstChild,rotulo=etiqueta.textContent;
    const extra=()=>{
        const banca=tipo.value==='Cuenta bancaria',dolar=banca&&$id('cta-moneda').value==='USD';
        $id('cta-subtipo').closest('.ban-cuenta').hidden=!banca;
        document.querySelector('.ban-cuenta [data-usd]').hidden=!dolar;
        etiqueta.textContent=dolar?'Saldo inicial (US$)':rotulo;
    };
    $id('cta-moneda').onchange=extra;
    tipo.addEventListener('change',()=>{sync();extra();});sync();extra();
};
const guardarCuentaBase=guardarCuenta;
guardarCuenta=function(e){
    const banca=$id('cta-tipo').value==='Cuenta bancaria';
    const extra=banca?{subtipo:$id('cta-subtipo').value,ultimos4:$id('cta-u4').value.trim(),tasaAnual:Number($id('cta-tasa').value)||0}:null;
    const antes=new Set(cuentas().map(c=>c.id)),dolar=banca&&$id('cta-moneda').value==='USD';
    const saldo=$id('cta-saldo'),nombre=$id('cta-nombre'),escrito=[saldo.value,nombre.value];
    if(dolar){
        const usd=Number(saldo.value),tasa=Number($id('cta-cambio').value);
        e.preventDefault();
        if(saldo.value===''||!(usd>=0)||!(tasa>0))return showToast('Indica el saldo en dólares y la tasa de hoy.','error');
        Object.assign(extra,{moneda:'USD',usdInicial:cents(usd),tasaInicial:tasa});
        saldo.value=cents(usd*tasa);
        if(nombre.value.trim()&&!nombre.value.includes('US$'))nombre.value=nombre.value.trim()+' · US$';
    }
    guardarCuentaBase(e);
    const nueva=cuentas().find(c=>!antes.has(c.id));
    if(nueva&&extra){Object.assign(nueva,extra);persistir();renderAll();renderActivos();}
    else if(!nueva)[saldo.value,nombre.value]=escrito;
};

/* ── Activo comprado sin pagar (tarjeta o préstamo nuevo) ── */
const NUEVA='__nueva__';
const abrirActivoBase=abrirActivo;
abrirActivo=function(...args){
    abrirActivoBase(...args);
    const sel=$id('act-deuda');if(!sel)return;
    [...sel.options].forEach(o=>{if(pasivos().find(x=>x.id===o.value)?.moneda==='USD')o.remove();});
    sel.insertAdjacentHTML('beforeend',`<option value="${NUEVA}">+ Nueva tarjeta o préstamo…</option>`);
    $id('act-deuda-wrap').insertAdjacentHTML('afterend',`<div id="act-nueva" class="ban-deuda" hidden><label class="text-xs font-bold text-slate-500">¿Con qué lo compraste?<select id="act-nueva-tipo" class="input-premium">${Object.entries(DEUDAS).map(([v,t])=>`<option value="${esc(v)}">${t}</option>`).join('')}</select></label><label class="text-xs font-bold text-slate-500">Banco<input id="act-nueva-entidad" class="input-premium" maxlength="80"></label><label class="text-xs font-bold text-slate-500">Nombre de la tarjeta o préstamo<input id="act-nueva-nombre" class="input-premium" maxlength="150" placeholder="Ej.: Visa Platinum"></label><label class="text-xs font-bold text-slate-500">Fecha límite de pago (opcional)<input id="act-nueva-vence" type="date" class="input-premium"></label></div>`);
    selector($id('act-nueva-entidad'),true);
    const sync=()=>{$id('act-nueva').hidden=$id('act-origen').value!=='financiado'||sel.value!==NUEVA;};
    sel.addEventListener('change',sync);
    $id('act-origen').addEventListener('change',()=>{if($id('act-origen').value==='financiado'&&!pasivos().length)sel.value=NUEVA;sync();});
    sync();
};
const guardarActivoBase=guardarActivo;
guardarActivo=function(e){
    const sel=$id('act-deuda');
    if($id('act-origen')?.value!=='financiado'||sel?.value!==NUEVA)return guardarActivoBase(e);
    e.preventDefault();
    const tipo=$id('act-nueva-tipo').value,entidad=$id('act-nueva-entidad').value.trim(),fecha=$id('act-fecha').value;
    const nombre=$id('act-nueva-nombre').value.trim()||[DEUDAS[tipo],entidad].filter(Boolean).join(' ');
    if(!fechaBalanceValida(fecha))return showToast('Indica la fecha de la compra.','error');
    const vence=$id('act-nueva-vence').value||null;
    if(vence&&(!fechaVencimientoValida(vence)||vence<fecha))return showToast('El pago no puede vencer antes de la compra.','error');
    /* Si ya existe esa tarjeta, la compra se suma a ella. */
    let d=pasivos().find(x=>x.tipo===tipo&&clave(x.nombre)===clave(nombre)&&clave(x.entidad)===clave(entidad)&&x.fecha<=fecha),creada=false;
    if(!d){
        d={id:uid('PAS-'),nombre,tipo,entidad,fecha,vencimiento:vence,tasaAnual:null,proveedorId:null,proveedorNombre:'',acreedorTipo:entidad?'Banco':'Sin clasificar',movimientos:[]};
        state.balance.pasivos.push(d);creada=true;
    }
    sel.insertAdjacentHTML('beforeend',`<option value="${esc(d.id)}">${esc(d.nombre)}</option>`);sel.value=d.id;
    const antes=new Set((state.balance.activos||[]).map(a=>a.id));
    guardarActivoBase(e);
    if(!(state.balance.activos||[]).some(a=>!antes.has(a.id))){
        if(creada)state.balance.pasivos=pasivos().filter(x=>x!==d);
        sel.querySelector(`option[value="${d.id}"]`)?.remove();sel.value=NUEVA;
    }
};

/* ── Logos e identidad ── */
const COLORES=[['#376bea','Azul'],['#101f3c','Azul noche'],['#0c947d','Verde'],['#8656c9','Violeta'],['#d2354f','Rojo'],['#c9781b','Ámbar']];
const REDES={visa:'Visa',mastercard:'Mastercard',amex:'American Express',discover:'Discover',otra:'Otra'};
const CATEGORIAS={clasica:'Clásica',gold:'Gold',platinum:'Platinum',black:'Black',infinite:'Infinite',signature:'Signature',world:'World',business:'Business'};
const BENEFICIOS=['Cashback','Puntos','Millas','Otro'];
const logoValido=x=>typeof x==='string'&&/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(x)&&x.length<200000?x:'';
const banco=n=>lista().find(b=>clave(b.nombre)===clave(n));
/* Sin icono ni color elegido: cada banco recibe un color distinto según su nombre, y sus siglas. */
const colorDe=b=>COLORES.some(c=>c[0]===b.color)?b.color:COLORES[[...clave(b.nombre||'')].reduce((t,c)=>t+c.charCodeAt(0),0)%COLORES.length][0];
const siglasDe=n=>{const s=String(n||'').replace(/^banco\s+(del?\s+)?/i,'').trim();return (/^[A-ZÑ]{2,4}\b/.exec(s)?.[0]||s.slice(0,2).toUpperCase())||'?';};
function marca(nombre){
    const b=banco(nombre)||{nombre},logo=logoValido(b.logo),color=colorDe(b);
    const siglas=siglasDe(b.nombre);
    return `<span class="ban-logo" style="--ban:${color}">${logo?`<img src="${logo}" alt="">`:esc(siglas)}</span>`;
}
function reducirLogo(file){
    return new Promise((ok,mal)=>{
        if(!['image/png','image/jpeg','image/webp'].includes(file?.type))return mal('Usa una imagen PNG, JPG o WebP.');
        if(file.size>5e6)return mal('La imagen debe pesar menos de 5 MB.');
        const url=URL.createObjectURL(file),img=new Image();
        img.onload=()=>{const c=document.createElement('canvas');c.width=c.height=192;const k=Math.min(192/img.width,192/img.height),w=img.width*k,h=img.height*k;c.getContext('2d').drawImage(img,(192-w)/2,(192-h)/2,w,h);URL.revokeObjectURL(url);const data=logoValido(c.toDataURL('image/webp',.85));data?ok(data):mal('No se pudo preparar el logo.');};
        img.onerror=()=>{URL.revokeObjectURL(url);mal('No se pudo leer la imagen.');};
        img.src=url;
    });
}
const campo=(label,html)=>`<label class="text-xs font-bold text-slate-500">${label}${html}</label>`;
const entrada=(id,type,valor,extra='')=>`<input id="${id}" type="${type}" value="${esc(valor??'')}" class="input-premium" ${extra}>`;
const lista_=(id,opts,valor)=>`<select id="${id}" class="input-premium">${opts.map(([v,t])=>`<option value="${esc(v)}" ${v===valor?'selected':''}>${esc(t)}</option>`).join('')}</select>`;
const numero=id=>{const v=$id(id).value.trim();return v===''?null:Number(v);};

function ponerIcono(nombre,logo){
    const b=banco(nombre);if(!b)return;
    const todos=state.balance.bancos||=[];
    let r=todos.find(x=>clave(x.nombre)===clave(nombre));if(!r){r={id:uid('BAN-'),nombre:b.nombre,tipo:b.tipo,color:colorDe(b)};todos.push(r);}
    r.logo=logo;
    if(!persistir())return;
    renderAll();ver(r.nombre);showToast('Icono guardado.');
}
function editarBanco(nombre){
    const b=banco(nombre);if(!b)return;
    let logo=logoValido(b.logo);
    abrirModal('Editar banco',`<form class="space-y-4" id="ban-editar"><div class="ban-identidad"><div id="be-muestra">${marca(b.nombre)}</div><label class="secondary-action">Subir icono<input id="be-logo" type="file" accept="image/png,image/jpeg,image/webp" hidden></label><button type="button" class="secondary-action" id="be-quitar">Quitar icono</button></div><div class="grid grid-cols-2 gap-3">${campo('Nombre',entrada('be-nombre','text',b.nombre,'required maxlength="80"'))}${campo('Tipo de institución',lista_('be-tipo',TIPOS.map(t=>[t,t]),b.tipo))}${campo('Color',lista_('be-color',COLORES,colorDe(b)||COLORES[0][0]))}</div><button class="${BTN_DARK} w-full">Guardar banco</button></form>`,'max-w-xl');
    const muestra=()=>{$id('be-muestra').innerHTML=`<span class="ban-logo" style="--ban:${$id('be-color').value}">${logo?`<img src="${logo}" alt="">`:esc(siglasDe($id('be-nombre').value))}</span>`;};
    $id('be-logo').onchange=e=>reducirLogo(e.target.files[0]).then(d=>{logo=d;muestra();},m=>showToast(m,'error'));
    $id('be-quitar').onclick=()=>{logo='';muestra();};
    $id('be-color').onchange=muestra;
    $id('ban-editar').onsubmit=e=>{
        e.preventDefault();
        const nuevoNombre=$id('be-nombre').value.trim(),antes=clave(b.nombre);
        if(!nuevoNombre)return showToast('Escribe el nombre del banco.','error');
        if(clave(nuevoNombre)!==antes&&banco(nuevoNombre))return showToast('Ya existe un banco con ese nombre.','error');
        const todos=state.balance.bancos||=[];
        let r=todos.find(x=>clave(x.nombre)===antes);if(!r){r={id:uid('BAN-')};todos.push(r);}
        const suyos=[...cuentas().filter(c=>!esCaja(c)),...pasivos().filter(deBanco)].filter(x=>clave(x.entidad)===antes);
        Object.assign(r,{nombre:nuevoNombre,tipo:$id('be-tipo').value,color:$id('be-color').value,logo});
        suyos.forEach(x=>x.entidad=nuevoNombre);
        if(!persistir())return;
        renderAll();ver(nuevoNombre);showToast('Banco actualizado.');
    };
}

/* ── Tarjetas ── */
const esTarjeta=d=>d.tipo==='Tarjeta de crédito';
const reglasDe=d=>{const r=VivePasivos.vigente(d,hoyISO())?.reglas;return r?.tipo==='tarjeta'?r:null;};
function plastico(d,boton){
    const t=d.tarjeta||{},r=reglasDe(d),saldo=saldoDeuda(d),cat=CATEGORIAS[t.categoria]?t.categoria:'clasica';
    const red=t.red==='mastercard'?'<span class="tj-mc" aria-label="Mastercard"><i></i><i></i></span>':t.red&&t.red!=='otra'?`<b class="tj-red">${t.red==='amex'?'AMEX':esc(REDES[t.red]||'').toUpperCase()}</b>`:'';
    const tag=boton?'button type="button"':'div';
    return `<${tag} class="tj tj-${cat}" data-tarjeta="${esc(d.id)}"><span class="tj-arriba">${marca(d.entidad)}<span><strong>${esc(d.nombre)}</strong><small>${esc(d.entidad||'Sin banco')} · ${CATEGORIAS[cat]}</small></span>${red}</span><span class="tj-numero">•••• ${esc(t.ultimos4||'····')}</span><span class="tj-abajo"><span><small>Debes</small><strong>${rd(saldo)}</strong></span><span><small>Disponible</small><strong>${r?.limite?rd(Math.max(0,cents(r.limite-saldo))):'—'}</strong></span><span><small>Corte / pago</small><strong>${r?r.corte+' / '+r.pago:'—'}</strong></span></span>${lineaUSD(d)?`<span class="tj-us">Dólares · debes ${us(saldoUSD(lineaUSD(d)))} de ${us(lineaUSD(d).usd.limite)}</span>`:''}</${boton?'button':'div'}>`;
}
function formTarjeta(id,bancoInicial=''){
    const d=id?pasivos().find(x=>x.id===id):null,t=d?.tarjeta||{},r=d?reglasDe(d):null;
    abrirModal(d?'Editar tarjeta':'Nueva tarjeta',`<form id="tj-form" class="space-y-4">
    <div class="grid sm:grid-cols-2 gap-3">${campo('Nombre de la tarjeta',entrada('tj-nombre','text',d?.nombre,'required maxlength="150" placeholder="Ej.: Visa Platinum"'))}${campo('Banco emisor',entrada('tj-entidad','text',d?.entidad??bancoInicial,'maxlength="80"'))}${campo('Red de pago',lista_('tj-red',Object.entries(REDES),t.red||'visa'))}${campo('Categoría',lista_('tj-cat',Object.entries(CATEGORIAS),t.categoria||'clasica'))}${campo('Últimos 4 dígitos (opcional)',entrada('tj-u4','text',t.ultimos4,'maxlength="4" pattern="[0-9]{4}" inputmode="numeric"'))}${campo('Límite de crédito (DOP)',entrada('tj-limite','number',r?.limite,'min="0.01" step="0.01" required'))}</div>
    <h4 class="ban-paso">Corte y pago</h4><div class="grid sm:grid-cols-2 gap-3">${campo('Día de corte',entrada('tj-corte','number',r?.corte??20,'min="1" max="31" step="1" required'))}${campo('Día límite de pago',entrada('tj-pago','number',r?.pago??15,'min="1" max="31" step="1" required'))}${campo('Pago mínimo (%)',entrada('tj-min','number',r?.minimo??5,'min="0" max="100" step="0.01" required'))}${campo('Pago mínimo: monto mínimo (opcional)',entrada('tj-piso','number',r?.piso||'','min="0" step="0.01"'))}${campo('Interés anual (%)',entrada('tj-tasa','number',r?.tasa??d?.tasaAnual,'min="0" max="500" step="0.01"'))}</div>
    <h4 class="ban-paso">Anualidad y beneficios</h4><div class="grid sm:grid-cols-2 gap-3">${campo('Anualidad (DOP)',entrada('tj-anualidad','number',t.anualidad||'','min="0" step="0.01"'))}${campo('Renovación de la anualidad',entrada('tj-renueva','date',t.renovacion))}<div class="sm:col-span-2">${campo('Beneficios que ofrece',entrada('tj-ofrece','text',t.ofrece,'maxlength="200" placeholder="Ej.: 2% de cashback en supermercados, salas VIP"'))}</div></div>
    ${camposUSD(d?lineaUSD(d):null)}
    ${d&&r?'':`<h4 class="ban-paso">Saldo al comenzar en pesos</h4><div class="grid sm:grid-cols-2 gap-3">${d?'':campo('Deuda actual (DOP)',entrada('tj-deuda','number',0,'min="0" step="0.01" required'))}${campo('De eso, ya facturado al corte',entrada('tj-facturado','number',0,'min="0" step="0.01" required'))}${d?'':campo('Fecha del saldo',entrada('tj-fecha','date',hoyISO(),'max="'+hoyISO()+'" required'))}</div>`}
    <button class="${BTN_DARK} w-full">${d?'Guardar cambios':'Crear tarjeta'}</button></form>`,'max-w-2xl');
    selector($id('tj-entidad'),true);
    if(businessTemplate!=='liquor')ordenarTarjeta(d);
    $id('tj-form').onsubmit=e=>{e.preventDefault();guardarTarjeta(id);};
}
/* Negocio principal: banco, nombre, límite, días y deuda a la vista; lo demás en «Más opciones». */
function ordenarTarjeta(d){
    const form=$id('tj-form'),bloque=id=>$id(id)?.closest('label');
    const rejilla=document.createElement('div');rejilla.className='tj-esencial';
    for(const [id,ancho] of [['tj-entidad',1],['tj-nombre',1],['tj-limite',1],['tj-deuda',1],['tj-corte',1],['tj-pago',1]]){const l=bloque(id);if(l&&ancho)rejilla.appendChild(l);}
    const mas=document.createElement('details');mas.className='tj-mas';mas.innerHTML='<summary>Más opciones</summary><div class="tj-esencial"></div>';
    for(const id of ['tj-red','tj-cat','tj-u4','tj-facturado','tj-fecha','tj-min','tj-piso','tj-tasa','tj-anualidad','tj-renueva']){const l=bloque(id);if(l)mas.lastElementChild.appendChild(l);}
    const dolar=bloque('tj-usd-limite')?.parentElement,tituloUSD=dolar?.previousElementSibling;
    if(tituloUSD)mas.append(tituloUSD,dolar);
    /* El texto de beneficios ya no se pide; se conserva lo que tuviera guardado. */
    const antiguo=bloque('tj-ofrece');if(antiguo){antiguo.style.display='none';mas.appendChild(antiguo);}
    form.querySelectorAll(':scope>h4,:scope>div').forEach(x=>x.remove());
    const boton=form.querySelector('button[class*="w-full"]');
    form.prepend(rejilla);form.insertBefore(mas,boton);
    /* Un dato oculto que falle se muestra solo. */
    mas.addEventListener('invalid',()=>{mas.open=true;},true);
    /* La red sale del nombre; si la eliges a mano, se respeta. */
    let aMano=!!d;$id('tj-red').addEventListener('change',()=>{aMano=true;});
    $id('tj-nombre').addEventListener('input',e=>{const t=e.target.value.toLowerCase(),red=/master/.test(t)?'mastercard':/amex|american/.test(t)?'amex':/discover/.test(t)?'discover':/visa/.test(t)?'visa':null;if(red&&!aMano)$id('tj-red').value=red;});
}
function guardarTarjeta(id){
    const vieja=id?pasivos().find(x=>x.id===id):null;
    const nombre=$id('tj-nombre').value.trim(),entidad=$id('tj-entidad').value.trim(),u4=$id('tj-u4').value.trim();
    const corte=numero('tj-corte'),pago=numero('tj-pago'),minimo=numero('tj-min'),piso=numero('tj-piso')||0,limite=numero('tj-limite'),tasa=numero('tj-tasa'),anualidad=numero('tj-anualidad')||0;
    const dia=x=>Number.isInteger(x)&&x>=1&&x<=31,fecha=vieja?vieja.fecha:$id('tj-fecha').value,deuda=vieja?saldoDeuda(vieja):numero('tj-deuda');
    const prev=vieja?reglasDe(vieja):null,facturado=prev?prev.facturado:numero('tj-facturado');
    if(!nombre)return showToast('Escribe el nombre de la tarjeta.','error');
    if(u4&&!/^\d{4}$/.test(u4))return showToast('Los últimos dígitos son 4 números.','error');
    if(!dia(corte)||!dia(pago))return showToast('Los días de corte y pago van de 1 a 31.','error');
    if(!(limite>0)||!(minimo>=0&&minimo<=100)||!(piso>=0)||!(anualidad>=0)||(tasa!==null&&!(tasa>=0&&tasa<=500)))return showToast('Revisa límite, pago mínimo, interés y anualidad.','error');
    if(!vieja&&(!fechaBalanceValida(fecha)||!(deuda>=0)))return showToast('Indica la deuda actual y su fecha.','error');
    if(!prev&&!(facturado>=0&&facturado<=deuda))return showToast('Lo facturado no puede superar la deuda.','error');
    if(pasivos().some(x=>x!==vieja&&esTarjeta(x)&&clave(x.nombre)===clave(nombre)&&clave(x.entidad)===clave(entidad)))return showToast('Ya tienes una tarjeta con ese nombre en ese banco.','error');
    const enUS=leerUSD(vieja?lineaUSD(vieja):null);
    if(enUS?.error)return showToast(enUS.error,'error');
    const d=vieja||{id:uid('PAS-'),tipo:'Tarjeta de crédito',fecha,vencimiento:null,proveedorId:null,proveedorNombre:'',movimientos:[]};
    Object.assign(d,{nombre,entidad,acreedorTipo:entidad?'Banco':'Sin clasificar',tasaAnual:tasa,diaCorte:corte,
        tarjeta:{...d.tarjeta,red:$id('tj-red').value,categoria:$id('tj-cat').value,ultimos4:u4,anualidad:cents(anualidad),renovacion:$id('tj-renueva').value||null,ofrece:$id('tj-ofrece').value.trim()}});
    if(!vieja){
        if(deuda>0)d.movimientos.push({id:uid('DEU-MOV-'),tipo:'INICIAL',capital:cents(deuda),interes:0,fecha,concepto:'Saldo inicial',creadoEn:new Date().toISOString()});
        state.balance.pasivos.push(d);
    }
    const reglas={tipo:'tarjeta',corte,pago,minimo,piso,facturado:cents(facturado),tasa,limite:cents(limite)};
    if(!prev||['corte','pago','minimo','piso','tasa','limite'].some(k=>prev[k]!==reglas[k]))VivePasivos.nuevaCondicion(d,reglas,prev?hoyISO():fecha);
    guardarUSD(d,enUS,vieja?hoyISO():fecha);
    if(!persistir())return;
    updateMonthFilterOptions();renderAll();renderPasivos();
    if(!vieja&&businessTemplate!=='liquor')return confirmar(d);
    verTarjeta(d.id);showToast(vieja?'Tarjeta actualizada.':'Tarjeta creada.');
}
function confirmar(d){
    abrirModal('Tarjeta creada',`<div class="tj-lista">${plastico(d)}<div><button type="button" class="secondary-action" id="tj-ver">Ver tarjeta</button><button type="button" class="${BTN_DARK}" id="tj-listo">Listo</button></div></div>`,'max-w-md');
    $id('tj-ver').onclick=()=>verTarjeta(d.id);$id('tj-listo').onclick=cerrarModal;$id('tj-listo').focus();
}
const beneficiosDe=d=>[...(d.beneficios||[])].sort((a,b)=>b.fecha.localeCompare(a.fecha));
function verTarjeta(id){
    let d=pasivos().find(x=>x.id===id);if(!d)return;
    if(d.moneda==='USD')d=pasivos().find(x=>x.id===d.principalTarjeta)||d;
    const t=d.tarjeta||{},r=reglasDe(d),c=r?VivePasivos.tarjeta(d,hoyISO()):null,saldo=saldoDeuda(d),anio=hoyISO().slice(0,4);
    const cobradas=cents(sumBy((state.egresos||[]).filter(e=>e.anualidadDe===d.id&&e.fecha.startsWith(anio)),e=>e.monto));
    const bs=beneficiosDe(d),cashback=cents(sumBy(bs.filter(b=>b.tipo==='Cashback'&&b.fecha.startsWith(anio)),b=>b.valor));
    const dato=(l,v)=>`<div><small>${l}</small><strong>${v}</strong></div>`;
    const uso=r?.limite?Math.min(100,100*saldo/r.limite):0;
    abrirModal(d.nombre,`<div class="tj-ficha"><div class="tj-cabeza">${plastico(d)}<div class="tj-acciones"><button type="button" class="${BTN_DARK}" data-a="pagar">Pagar tarjeta</button><button type="button" class="secondary-action" data-a="consumo">Registrar consumo</button><button type="button" class="secondary-action" data-a="editar">Editar tarjeta</button><button type="button" class="secondary-action" data-a="condiciones">Condiciones y datos</button></div></div>
    ${r?`<section><header><h4>Ciclo actual</h4><button type="button" class="secondary-action" data-a="cortes">Ver cortes</button></header><div class="tj-datos">${dato('Facturado pendiente',rd(c.facturado))}${dato('Consumos sin facturar',rd(c.abierto))}${dato('Pago mínimo',rd(c.minimo))}${dato('Próximo corte',fechaPas(c.siguiente))}${dato('Fecha límite de pago',fechaPas(c.fechaPago||c.pagoSiguiente))}${dato('Límite usado',uso.toFixed(0)+'% de '+rd(r.limite))}</div><div class="tj-barra"><i style="width:${uso}%"></i></div></section>`:'<p class="ban-vacio">Falta el día de corte, el de pago y el límite. Complétalos en «Editar tarjeta».</p>'}
    ${(()=>{const u=lineaUSD(d);if(!u)return '';const x=cicloUSD(u),debe=saldoUSD(u);return `<section><header><h4>Dólares</h4><span class="tj-botones"><button type="button" class="secondary-action" data-u="CARGO">Consumo US$</button><button type="button" class="${BTN_DARK}" data-u="PAGO">Pagar US$</button></span></header><div class="tj-datos">${dato('Debes',us(debe))}${dato('Disponible',us(Math.max(0,cents(u.usd.limite-debe))))}${dato('En pesos, a la tasa registrada',rd(saldoDeuda(u)))}${x?dato('Facturado pendiente',us(x.facturado))+dato('Consumos sin facturar',us(x.abierto))+dato('Pago mínimo',us(x.minimo)):''}</div></section>`;})()}
    ${businessTemplate!=='liquor'&&!(t.anualidad>0)?'':`<section><header><h4>Anualidad</h4>${t.anualidad>0?'<button type="button" class="secondary-action" data-a="anualidad">Registrar cobro</button>':''}</header><div class="tj-datos">${dato('Importe',t.anualidad>0?rd(t.anualidad):'Sin anualidad')}${dato('Renovación',fechaPas(t.renovacion))}${dato('Cobrada en '+anio,rd(cobradas))}</div></section>`}
    ${businessTemplate!=='liquor'?'':`<section><header><h4>Beneficios</h4></header>${t.ofrece?`<p class="tj-ofrece">${esc(t.ofrece)}</p>`:''}<div class="tj-datos">${dato('Cashback '+anio,rd(cashback))}${dato('Cashback menos anualidad',rd(cents(cashback-cobradas)))}${dato('Registrados',bs.length)}</div>
    <form class="tj-alta">${lista_('bn-tipo',BENEFICIOS.map(x=>[x,x]),'Cashback')}${entrada('bn-desc','text','','maxlength="120" placeholder="Descripción" aria-label="Descripción"')}${entrada('bn-valor','number','','min="0" step="0.01" placeholder="Valor" aria-label="Valor" required')}${entrada('bn-fecha','date',hoyISO(),'max="'+hoyISO()+'" aria-label="Fecha" required')}${lista_('bn-cuenta',[['','No entró a una cuenta'],...cuentas().filter(x=>!esCaja(x)&&!esUSD(x)).map(x=>[x.id,'Entró en '+x.nombre])],'')}<button class="${BTN_DARK}">Añadir</button></form>
    ${bs.slice(0,8).map(b=>`<div class="ban-prod"><span><strong>${esc(b.descripcion||b.tipo)}</strong><small>${esc(b.tipo)} · ${fechaPas(b.fecha)}</small></span><b>${b.tipo==='Cashback'||b.tipo==='Otro'?rd(b.valor):Number(b.valor).toLocaleString('es-DO')+' '+b.tipo.toLowerCase()}</b></div>`).join('')}</section>`}
    <section><h4>Historial en pesos</h4>${historialDeuda(d,hoyISO())}</section></div>`,'max-w-3xl');
    const raiz=$id('mg-body').querySelector('.tj-ficha');
    const acciones={pagar:()=>abrirMovimientoPasivo(d.id,'PAGO'),consumo:()=>abrirMovimientoPasivo(d.id,'CARGO'),editar:()=>formTarjeta(d.id),condiciones:()=>detalleBase(d.id),cortes:()=>verCortesTarjeta(d.id),anualidad:()=>cobrarAnualidad(d.id)};
    raiz.querySelectorAll('[data-a]').forEach(x=>x.onclick=acciones[x.dataset.a]);
    raiz.querySelectorAll('[data-u]').forEach(x=>x.onclick=()=>movimientoUSD(lineaUSD(d).id,x.dataset.u));
    const tipo=$id('bn-tipo');
    if(tipo){const sync=()=>{$id('bn-cuenta').hidden=tipo.value!=='Cashback';};tipo.onchange=sync;sync();raiz.querySelector('.tj-alta').onsubmit=e=>{e.preventDefault();guardarBeneficio(d);};}
}
function guardarBeneficio(d){
    const tipo=$id('bn-tipo').value,valor=numero('bn-valor'),fecha=$id('bn-fecha').value,cid=tipo==='Cashback'?$id('bn-cuenta').value:'';
    if(!(valor>0)||!fechaBalanceValida(fecha))return showToast('Indica el valor y la fecha del beneficio.','error');
    const b={id:uid('BEN-'),tipo,fecha,valor:cents(valor),descripcion:$id('bn-desc').value.trim()};
    if(cid){
        const c=cuentas().find(x=>x.id===cid),m={id:uid('CTA-MOV-'),tipo:'INGRESO',monto:b.valor,fecha,concepto:'Cashback · '+d.nombre,refTipo:'beneficio',refId:b.id,creadoEn:new Date().toISOString()};
        if(!c||!cuentaMovValido(c,[m]))return showToast('La fecha es anterior a la apertura de la cuenta.','error');
        c.movimientos.push(m);b.cuentaId=cid;
    }
    (d.beneficios||=[]).push(b);
    if(!persistir())return;
    renderAll();verTarjeta(d.id);showToast('Beneficio registrado.');
}
function cobrarAnualidad(id){
    const d=pasivos().find(x=>x.id===id),monto=d?.tarjeta?.anualidad,hoy=hoyISO();
    if(!(monto>0))return;
    if((state.egresos||[]).some(e=>e.anualidadDe===id&&e.fecha.startsWith(hoy.slice(0,4))))return showToast('La anualidad de este año ya está registrada.','error');
    if(!confirm('¿El banco cobró la anualidad de '+rd(monto)+'? Se suma a la tarjeta y queda como gasto.'))return;
    const m={id:uid('DEU-MOV-'),tipo:'CARGO',capital:monto,interes:0,fecha:hoy,concepto:'Anualidad',creadoEn:new Date().toISOString()};
    if(!deudaMovValido(d,m))return showToast('No se pudo registrar el cargo.','error');
    d.movimientos.push(m);
    state.egresos.push({id:uid('EGR-'),fecha:hoy,concepto:'Anualidad · '+d.nombre,monto,categoria_gasto:'Gastos operativos',tipoFinanciero:'interes',deudaId:id,anualidadDe:id,metodoPago:'Sin movimiento de cuenta',cuentaId:null});
    if(!persistir())return;
    updateMonthFilterOptions();renderAll();renderPasivos();verTarjeta(id);showToast('Anualidad registrada.');
}
/* ── Dólares ──
   El saldo en US$ es una obligación propia enlazada a la tarjeta. Cada movimiento guarda sus dólares y la tasa
   que escribió la persona, y en pesos entra a esa tasa: así los totales cuadran sin inventar un tipo de cambio. */
const us=v=>'US$ '+Number(v||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const lineaUSD=d=>pasivos().find(x=>x.moneda==='USD'&&x.principalTarjeta===d.id);
const saldoUSD=(d,corte=hoyISO())=>cents(sumBy((d.movimientos||[]).filter(m=>m.fecha<=corte),m=>m.tipo==='PAGO'?-(m.usd||0):(m.usd||0)));
const ultimaTasa=d=>[...(d?.movimientos||[])].reverse().find(m=>m.tasaCambio>0)?.tasaCambio??'';
/* El mismo motor de cortes, leyendo dólares en vez de pesos. */
function cicloUSD(d){
    if(!d.condicionesVive?.length)return null;
    return VivePasivos.tarjeta({...d,movimientos:(d.movimientos||[]).map(m=>({...m,capital:m.usd||0})),
        condicionesVive:d.condicionesVive.map(v=>({...v,reglas:{...v.reglas,facturado:d.usd.facturado,limite:d.usd.limite,piso:0}}))},hoyISO());
}
const camposUSD=u=>`<h4 class="ban-paso">Dólares (opcional)</h4><div class="grid sm:grid-cols-2 gap-3">${campo('Límite en US$',entrada('tj-usd-limite','number',u?.usd.limite,'min="0.01" step="0.01" placeholder="Vacío: sin saldo en dólares"'))}${campo('Interés anual en US$ (%)',entrada('tj-usd-interes','number',u?.tasaAnual,'min="0" max="500" step="0.01"'))}${u?'':campo('Deuda actual en US$',entrada('tj-usd-deuda','number',0,'min="0" step="0.01"'))+campo('De eso, ya facturado (US$)',entrada('tj-usd-facturado','number',0,'min="0" step="0.01"'))+campo('Tasa del dólar (RD$ por US$)',entrada('tj-usd-cambio','number','','min="0.01" step="0.01"'))}</div>`;
function leerUSD(u){
    const limite=numero('tj-usd-limite'),interes=numero('tj-usd-interes');
    if(limite===null)return u?{error:'Indica el límite en US$.'}:null;
    if(!(limite>0)||(interes!==null&&!(interes>=0&&interes<=500)))return {error:'Revisa el límite y el interés en dólares.'};
    if(u)return {limite:cents(limite),interes};
    const deuda=numero('tj-usd-deuda')||0,facturado=numero('tj-usd-facturado')||0,cambio=numero('tj-usd-cambio');
    if(!(cambio>0))return {error:'Escribe la tasa del dólar.'};
    if(!(deuda>=0&&facturado>=0&&facturado<=deuda))return {error:'Lo facturado en US$ no puede superar la deuda.'};
    return {limite:cents(limite),interes,deuda:cents(deuda),facturado:cents(facturado),cambio};
}
function guardarUSD(d,x,fecha){
    let u=lineaUSD(d);const r=reglasDe(d);
    if(!u){
        if(!x)return;
        u={id:uid('PAS-'),tipo:'Tarjeta de crédito',moneda:'USD',principalTarjeta:d.id,fecha,vencimiento:null,proveedorId:null,proveedorNombre:'',usd:{limite:x.limite,facturado:x.facturado},movimientos:[]};
        if(x.deuda>0)u.movimientos.push({id:uid('DEU-MOV-'),tipo:'INICIAL',capital:cents(x.deuda*x.cambio),usd:x.deuda,tasaCambio:x.cambio,interes:0,fecha,concepto:'Saldo inicial en US$',creadoEn:new Date().toISOString()});
        state.balance.pasivos.push(u);
    }else if(x)u.usd.limite=x.limite;
    Object.assign(u,{nombre:d.nombre+' · US$',entidad:d.entidad,acreedorTipo:d.acreedorTipo,diaCorte:d.diaCorte,tarjeta:{...d.tarjeta,anualidad:0},tasaAnual:x?x.interes:u.tasaAnual});
    const prev=reglasDe(u),cambio=x?.cambio||ultimaTasa(u)||(prev?prev.limite/u.usd.limite:0);
    const reglas={tipo:'tarjeta',corte:r.corte,pago:r.pago,minimo:r.minimo,piso:0,facturado:prev?prev.facturado:cents(u.usd.facturado*cambio),tasa:u.tasaAnual,limite:cents(u.usd.limite*cambio)};
    if(!prev||['corte','pago','minimo','tasa','limite'].some(k=>prev[k]!==reglas[k]))VivePasivos.nuevaCondicion(u,reglas,prev?hoyISO():fecha);
}
function movimientoUSD(id,tipo){
    const d=pasivos().find(x=>x.id===id);if(!d)return;
    const pago=tipo==='PAGO',cs=cuentas();
    abrirModal((pago?'Pagar en dólares · ':'Consumo en dólares · ')+d.nombre,`<form id="usd-form" class="space-y-4"><div class="bg-slate-50 rounded-xl p-4"><p class="text-xs font-bold text-slate-500">Saldo en dólares</p><p class="text-xl font-black">${us(saldoUSD(d))}</p></div><div class="grid sm:grid-cols-2 gap-3">${campo('Monto (US$)',entrada('usd-monto','number','','min="0.01" step="0.01" required'))}${campo(pago?'Tasa a la que pagaste (RD$ por US$)':'Tasa del dólar (RD$ por US$)',entrada('usd-cambio','number',ultimaTasa(d),'min="0.01" step="0.01" required'))}${campo('Fecha',entrada('usd-fecha','date',hoyISO(),'min="'+esc(d.fecha)+'" max="'+hoyISO()+'" required'))}${campo('Concepto',entrada('usd-concepto','text','','maxlength="120" placeholder="Opcional"'))}</div>${pago?campo('Pagar desde',lista_('usd-cuenta',[['?','Elige la cuenta'],...cs.map(c=>esUSD(c)?['U:'+c.id,c.nombre+' · disponible '+us(saldoCtaUSD(c))]:[c.id,c.nombre+' · disponible '+rd(saldoCuenta(c))]),['','Solo registrar el pago (no descontar de una cuenta)']],'?')):''}<p id="usd-pesos" class="text-xs font-bold text-slate-500"></p><button class="${BTN_DARK} w-full">${pago?'Registrar pago':'Registrar consumo'}</button></form>`,'max-w-xl');
    const vista=()=>{const m=Number($id('usd-monto').value),t=Number($id('usd-cambio').value);$id('usd-pesos').textContent=m>0&&t>0?'En pesos: '+rd(cents(m*t)):'';};
    $id('usd-form').oninput=vista;
    /* Pagando con dólares propios no hay tasa que escribir. */
    if(pago)$id('usd-cuenta').onchange=()=>{const dolares=$id('usd-cuenta').value.startsWith('U:');$id('usd-cambio').closest('label').hidden=dolares;$id('usd-cambio').required=!dolares;$id('usd-pesos').hidden=dolares;};
    $id('usd-form').onsubmit=e=>{e.preventDefault();guardarMovUSD(d,tipo);};
}
function guardarMovUSD(d,tipo){
    const usd=cents(Number($id('usd-monto').value)),cambio=Number($id('usd-cambio').value),fecha=$id('usd-fecha').value,texto=$id('usd-concepto').value.trim();
    const elegida=tipo==='PAGO'?$id('usd-cuenta').value:'',dolares=elegida.startsWith('U:')?cuentas().find(x=>x.id===elegida.slice(2)):null;
    if(!(usd>0)||(!dolares&&!(cambio>0))||!fechaBalanceValida(fecha)||fecha<d.fecha)return showToast('Indica monto, tasa y fecha válidos.','error');
    if(dolares&&(fecha<dolares.fecha||usd>saldoCtaUSD(dolares,fecha)))return showToast('No tienes esos dólares en la cuenta a esa fecha.','error');
    const pesos=dolares?enPesos(dolares,usd,fecha):cents(usd*cambio),m={id:uid('DEU-MOV-'),tipo,usd,tasaCambio:dolares?cents(pesos/usd):cambio,capital:pesos,interes:0,seguro:0,comision:0,fecha,concepto:texto||(tipo==='PAGO'?'Pago en US$':'Consumo en US$'),creadoEn:new Date().toISOString()};
    let c=null,mc=null;
    if(tipo==='PAGO'){
        const debia=saldoUSD(d,fecha);
        if(usd>debia)return showToast('El pago supera lo que debes en dólares a esa fecha.','error');
        /* La deuda baja a la tasa con que entró; lo que se pagó de más por el cambio es un costo. */
        m.capital=usd===debia?saldoDeuda(d,fecha):cents(saldoDeuda(d,fecha)*usd/debia);
        m.comision=Math.max(0,cents(pesos-m.capital));
        if(m.capital>pesos)m.gananciaCambio=cents(m.capital-pesos);
        if(elegida==='?')return showToast('Elige de qué cuenta sale el dinero.','error');
        if(elegida){
            c=dolares||cuentas().find(x=>x.id===elegida);mc={id:uid('CTA-MOV-'),tipo:'EGRESO',monto:pesos,...(dolares?{usd,tasaCambio:m.tasaCambio}:{}),fecha,concepto:'Pago · '+d.nombre,refTipo:'pasivo',refId:d.id,creadoEn:new Date().toISOString()};
            if(!c||!cuentaMovValido(c,[mc]))return showToast('La cuenta no tiene fondos suficientes en esa fecha.','error');
            m.cuentaId=c.id;
        }
    }
    if(!deudaMovValido(d,m))return showToast('El movimiento dejaría la tarjeta en negativo.','error');
    d.movimientos.push(m);if(mc)c.movimientos.push(mc);
    if(tipo==='PAGO'){
        const base={fecha,categoria_gasto:'Gastos operativos',deudaId:d.id,deudaMovimientoId:m.id,metodoPago:c?c.tipo:'Efectivo',cuentaId:c?c.id:null};
        state.egresos.push({id:uid('EGR-'),...base,concepto:'Abono a capital · '+d.nombre,monto:Math.min(m.capital,pesos),tipoFinanciero:'abono_capital'});
        if(m.comision>0)state.egresos.push({id:uid('EGR-'),...base,concepto:'Diferencia cambiaria · '+d.nombre,monto:m.comision,tipoFinanciero:'interes'});
    }
    if(!persistir())return;
    updateMonthFilterOptions();renderAll();renderPasivos();verTarjeta(d.principalTarjeta);showToast(tipo==='PAGO'?'Pago registrado.':'Consumo registrado.');
}
const moverBase=abrirMovimientoPasivo;
abrirMovimientoPasivo=function(id,tipo){
    return pasivos().find(x=>x.id===id)?.moneda==='USD'?movimientoUSD(id,tipo):moverBase(id,tipo);
};

/* ── Cuentas en dólares ──
   Cada movimiento guarda sus dólares y entra en pesos a la tasa escrita; al sacar dólares salen a la tasa
   promedio con que entraron. Solo se mueven desde aquí, para que ninguna pantalla en pesos los mezcle. */
const esUSD=c=>c?.moneda==='USD';
const firmadoUSD=m=>CTA_ENTRADAS.includes(m.tipo)?(m.usd||0):-(m.usd||0);
const saldoCtaUSD=(c,corte=hoyISO())=>c.fecha>corte?0:cents((c.usdInicial||0)+sumBy((c.movimientos||[]).filter(m=>m.fecha<=corte),firmadoUSD));
const validoBase=cuentaMovValido;
cuentaMovValido=function(c,nuevos){
    if(!esUSD(c))return validoBase(c,nuevos);
    if(nuevos.some(m=>!(m.usd>0))||!validoBase(c,nuevos))return false;
    let s=c.usdInicial||0;
    for(const m of ordenDeuda([...(c.movimientos||[]),...nuevos])){s=cents(s+firmadoUSD(m));if(s<0)return false;}
    return true;
};
const modalBase=abrirModal;
abrirModal=function(...args){
    modalBase(...args);
    for(const c of cuentas().filter(esUSD))document.querySelectorAll('#modal-generico select option').forEach(o=>{if(o.value===c.id&&!o.closest('[data-con-usd]'))o.remove();});
};
/* ── Transferencias: entre cuentas en pesos o en dólares, por ACH o al instante (LBTR), como en viver ──
   El monto, la comisión y el impuesto van en la moneda de la cuenta de origen. Entre monedas distintas
   se indica la tasa, o cuánto llegó y la tasa se calcula sola. No envía dinero a ningún banco. */
const CARGO_LBTR={DOP:100,USD:5};
const monedaCta=c=>esUSD(c)?'USD':'DOP',plata=(v,m)=>m==='USD'?us(v):rd(v);
const cargoLBTR=m=>state.cargoLBTR?.[m]??CARGO_LBTR[m];
function trDatos(){
    const cs=cuentas(),de=cs.find(c=>c.id===$id('tr-de').value),a=cs.find(c=>c.id===$id('tr-a').value),fecha=$id('tr-fecha').value,metodo=$id('tr-metodo').value;
    const raw=$id('tr-monto').value,rawFee=$id('tr-comision').value,monto=cents(Number(raw)),comision=cents(Number(rawFee)),tasa=trTasa(fecha);
    let valid=raw!==''&&rawFee!==''&&Number.isFinite(monto)&&Number.isFinite(comision)&&monto>0&&comision>=0&&monto+comision<=1e12;
    const impuesto=valid&&trElectronica(de,a)&&$id('tr-retencion').checked?Math.round(Math.round(monto*100)*tasa)/100:0;
    const mde=monedaCta(de),ma=monedaCta(a),cruzada=mde!==ma;
    let llega=monto,cambio=null;
    if(cruzada){
        const campo=$id('tr-llega');
        if(campo.dataset.manual){llega=cents(Number(campo.value));cambio=llega>0&&monto>0?(mde==='DOP'?monto/llega:llega/monto):null;}
        else{cambio=Number($id('tr-cambio').value);llega=cambio>0?cents(mde==='DOP'?monto/cambio:monto*cambio):0;}
        valid=valid&&cambio>0&&llega>0;
    }
    return {de,a,fecha,metodo,monto,comision,tasa,impuesto,total:cents(monto+comision+impuesto),valid,mde,ma,cruzada,llega,cambio};
}
/* Cambia la moneda o la modalidad: se proponen la comisión habitual y los rótulos. */
function syncTransferenciaVisual(reset=false){
    const el=$id('tr-saldos');if(!el)return;
    const cs=cuentas(),de=cs.find(c=>c.id===$id('tr-de').value),a=cs.find(c=>c.id===$id('tr-a').value),elect=trElectronica(de,a),select=$id('tr-metodo');
    for(const o of select.options)o.disabled=o.value!=='INTERNA'&&!elect;
    if(!elect){select.value='INTERNA';$id('tr-retencion').checked=false;}
    else if(reset==='cuentas'||reset===true){const x=String(de.entidad||'').trim().toLowerCase(),y=String(a.entidad||'').trim().toLowerCase();select.value=x&&y&&x!==y?'ACH':'INTERNA';}
    if(reset)$id('tr-comision').value=select.value==='LBTR'?cargoLBTR(monedaCta(de)):0;
    document.querySelectorAll('[data-tr-metodo]').forEach(b=>{const on=b.dataset.trMetodo===select.value;b.disabled=b.dataset.trMetodo!=='INTERNA'&&!elect;b.setAttribute('aria-pressed',on);b.className=on?BTN_DARK:'secondary-action';b.style.opacity=b.disabled?.4:1;});
    $id('tr-fiscal').hidden=!elect;
    const t=trDatos(),date=t.fecha||hoyISO(),sim=m=>m==='USD'?'US$':'RD$';
    $id('tr-tasa').textContent=(t.tasa*100).toFixed(2)+'%';
    $id('tr-monto-rotulo').textContent='Monto que sale ('+sim(t.mde)+')';
    $id('tr-comision-rotulo').textContent='Comisión del banco ('+sim(t.mde)+')';
    $id('tr-cruce').hidden=!t.cruzada;
    $id('tr-llega-rotulo').textContent='Llega a destino ('+sim(t.ma)+')';
    const campo=$id('tr-llega');
    if(t.cruzada){if(campo.dataset.manual){if(t.cambio)$id('tr-cambio').value=t.cambio.toFixed(4);}else campo.value=t.llega||'';}
    $id('tr-exencion').textContent='Las cuentas del mismo titular están exentas. Marca solo si el banco descontó el impuesto.';
    const card=(l,v,color)=>'<div><small>'+l+'</small><strong'+(color?' style="color:'+color+'"':'')+'>'+v+'</strong></div>';
    const saldo=c=>c&&date>=c.fecha?plata(esUSD(c)?saldoCtaUSD(c,date):saldoCuenta(c,date),monedaCta(c)):'—';
    let extra='';
    if(t.cruzada&&t.valid){
        const ref=window.Tasa?.actual()?.valor,enUSD=t.mde==='DOP'?t.llega:t.monto,pesos=t.mde==='DOP'?t.monto:t.llega;
        if(ref){const d=cents(pesos-enUSD*ref),peor=t.mde==='DOP'?d>0:d<0;extra+=card('Frente a la tasa '+ref.toFixed(2),Math.abs(d)<0.01?'Igual':(peor?'Pierdes ':'Ganas ')+rd(Math.abs(d)),Math.abs(d)<0.01?'':peor?'#dc2626':'#059669');}
        if(t.mde==='USD'&&t.monto<=saldoCtaUSD(de,date)){const g=cents(t.llega-enPesos(de,t.monto,date));extra+=card('Frente a lo que te costaron',(g<0?'Pierdes ':'Ganas ')+rd(Math.abs(g)),g<0?'#dc2626':'#059669');}
    }
    el.innerHTML=card('Saldo origen',saldo(de))+card('Saldo destino',saldo(a))+card('Impuesto',t.valid?plata(t.impuesto,t.mde):'—')+card('Sale en total',t.valid?plata(t.total,t.mde):'—')+card('Llega',t.valid?plata(t.llega,t.ma):'—')+extra;
}
function abrirTransferencia(origen){
    const cs=cuentas();if(cs.length<2)return showToast('Necesitas al menos dos cuentas para transferir.','error');
    const from=cs.find(c=>c.id===origen)||cs[0],to=cs.find(c=>c.id!==from.id&&monedaCta(c)===monedaCta(from))||cs.find(c=>c.id!==from.id);
    const opts=sel=>cs.map(c=>'<option value="'+esc(c.id)+'" '+(c.id===sel?'selected':'')+'>'+esc(c.nombre)+' · '+plata(esUSD(c)?saldoCtaUSD(c):saldoCuenta(c),monedaCta(c))+'</option>').join('');
    const rotulo=(texto,dentro,id)=>`<label class="text-xs font-bold text-slate-500"><span${id?' id="'+id+'"':''}>${texto}</span>${dentro}</label>`;
    abrirModal('Transferir entre cuentas',`<form onsubmit="guardarTransferencia(event)" class="space-y-3">
    <div class="grid grid-cols-2 gap-3">${rotulo('Desde',`<select id="tr-de" data-con-usd class="input-premium" onchange="syncTransferenciaVisual('cuentas')">${opts(from.id)}</select>`)}${rotulo('Hacia',`<select id="tr-a" data-con-usd class="input-premium" onchange="syncTransferenciaVisual('cuentas')">${opts(to.id)}</select>`)}</div>
    <div class="flex gap-2 flex-wrap">${Object.entries(TR_METODOS).map(([k,v])=>'<button type="button" data-tr-metodo="'+k+'" onclick="$id(\'tr-metodo\').value=\''+k+'\';syncTransferenciaVisual(\'metodo\')">'+v+'</button>').join('')}<select id="tr-metodo" class="sr-only" tabindex="-1" aria-label="Modalidad" onchange="syncTransferenciaVisual('metodo')">${Object.entries(TR_METODOS).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')}</select></div>
    <div class="grid grid-cols-2 gap-3">${rotulo('Monto',`<input id="tr-monto" type="number" min="0.01" step="0.01" required class="input-premium" oninput="syncTransferenciaVisual()">`,'tr-monto-rotulo')}${rotulo('Comisión',`<input id="tr-comision" type="number" min="0" step="0.01" required value="0" class="input-premium" oninput="syncTransferenciaVisual()">`,'tr-comision-rotulo')}</div>
    <div id="tr-cruce" class="grid grid-cols-2 gap-3" hidden>${rotulo('Tasa (RD$ por US$)',`<input id="tr-cambio" type="number" min="0.0001" step="0.0001" class="input-premium" oninput="delete $id('tr-llega').dataset.manual;syncTransferenciaVisual()">`)}${rotulo('Llega',`<input id="tr-llega" type="number" min="0.01" step="0.01" class="input-premium" oninput="this.dataset.manual=1;if(!this.value)delete this.dataset.manual;syncTransferenciaVisual()">`,'tr-llega-rotulo')}</div>
    ${rotulo('Fecha',`<input id="tr-fecha" type="date" required max="${hoyISO()}" value="${hoyISO()}" class="input-premium" onchange="syncTransferenciaVisual()">`)}
    <div id="tr-fiscal" class="text-xs" style="color:var(--mute)"><label class="flex items-center gap-2 font-bold"><input id="tr-retencion" type="checkbox" onchange="syncTransferenciaVisual()"> El banco aplicó retención (<span id="tr-tasa"></span>)</label><p id="tr-exencion" class="mt-1"></p></div>
    <div id="tr-saldos" class="pc-transfer-summary" style="grid-template-columns:repeat(3,1fr)" aria-live="polite"></div>${rotulo('Concepto',`<input id="tr-concepto" maxlength="150" class="input-premium" placeholder="Opcional">`)}<button type="submit" class="${BTN_DARK} w-full">Registrar transferencia</button></form>`,'max-w-2xl');
    syncTransferenciaVisual('cuentas');
}
function guardarTransferencia(e){
    e.preventDefault();const t=trDatos(),{de,a,fecha,metodo,monto,comision,impuesto,llega,total,mde}=t;
    if(!de||!a||de.id===a.id)return showToast('Elige dos cuentas distintas.','error');
    if(!t.valid||!fechaBalanceValida(fecha)||fecha<de.fecha||fecha<a.fecha||!Object.hasOwn(TR_METODOS,metodo)||(metodo!=='INTERNA'&&!trElectronica(de,a)))return showToast('Verifica fecha, modalidad, importe, comisión y tasa.','error');
    if(mde==='USD'&&total>Math.min(saldoCtaUSD(de,fecha),saldoCtaUSD(de)))return showToast('No tienes esos dólares en la cuenta.','error');
    const tid=uid('TRF-'),concepto=$id('tr-concepto').value.trim()||'Transferencia',ts=new Date().toISOString();
    const base={fecha,transferId:tid,metodoTransferencia:metodo,creadoEn:ts};
    /* En una cuenta en dólares los pesos son lo que costaron; lo que sale se reparte sin perder centavos. */
    const libroTotal=mde==='USD'?enPesos(de,total,fecha):total,enLibro=v=>mde==='USD'?cents(libroTotal*v/total):v;
    const libroSale=cents(libroTotal-enLibro(comision)-enLibro(impuesto));
    const libroEntra=a&&!t.cruzada?libroSale:mde==='DOP'?monto:llega;
    const enDolares=(usd,pesos)=>({usd,tasaCambio:t.cambio?cents(t.cambio*10000)/10000:cents(pesos/usd)});
    const detalle=t.cruzada?' · '+plata(llega,t.ma)+' a '+t.cambio.toFixed(2):'';
    const o={...base,id:uid('CTA-MOV-'),tipo:'TRANSF_OUT',monto:libroSale,concepto:concepto+' → '+a.nombre+detalle,comision,impuesto,tasaImpuesto:impuesto>0?t.tasa:0,...(mde==='USD'?enDolares(monto,libroSale):{})};
    const i={...base,id:uid('CTA-MOV-'),tipo:'TRANSF_IN',monto:libroEntra,concepto:concepto+' ← '+de.nombre+detalle,...(t.ma==='USD'?enDolares(llega,libroEntra):{})};
    const cargos=[],egresos=[];
    for(const [importe,etiqueta,kind] of [[comision,'Comisión bancaria','comision'],[impuesto,'Impuesto a transferencias','impuesto']]){
        if(!importe)continue;
        const eid=uid('EGR-'),pesos=enLibro(importe);
        cargos.push({...base,id:uid('CTA-MOV-'),tipo:'EGRESO',monto:pesos,concepto:etiqueta+' · '+TR_METODOS[metodo],refTipo:'transferencia',refId:eid,...(mde==='USD'?{usd:importe,tasaCambio:cents(pesos/importe)}:{})});
        egresos.push({id:eid,fecha,concepto:etiqueta+' · '+TR_METODOS[metodo],monto:pesos,categoria_gasto:'Gastos operativos',subcategoriaGasto:'Gastos financieros',tipoFinanciero:'gasto_financiero',clasificacionComercial:Comercial.object([]),metodoPago:TR_METODOS[metodo],transferId:tid,cuentaId:de.id,cargoTransferencia:kind,...(kind==='impuesto'?{tasaImpuesto:t.tasa}:{})});
    }
    if(!cuentaMovValido(de,[o,...cargos])||!cuentaMovValido(a,[i]))return showToast('Saldo insuficiente para el importe más los cargos.','error');
    const previous=[de.movimientos.length,a.movimientos.length,state.egresos.length],cargoAntes=state.cargoLBTR;
    de.movimientos.push(o,...cargos);a.movimientos.push(i);state.egresos.push(...egresos);
    if(metodo==='LBTR')state.cargoLBTR={...state.cargoLBTR,[mde]:comision};
    if(!persistir()){de.movimientos.length=previous[0];a.movimientos.length=previous[1];state.egresos.length=previous[2];state.cargoLBTR=cargoAntes;return;}
    cerrarModal();updateMonthFilterOptions();renderAll();renderActivos();showToast('Transferencia registrada · '+TR_METODOS[metodo]+'.');
}
Object.assign(window,{trDatos,syncTransferenciaVisual,abrirTransferencia,guardarTransferencia});
/* Parte en pesos que corresponde a los dólares que salen. */
const enPesos=(c,usd,fecha)=>{const hay=saldoCtaUSD(c,fecha);return usd===hay?saldoCuenta(c,fecha):cents(saldoCuenta(c,fecha)*usd/hay);};
const movUSD=(tipo,monto,usd,tasaCambio,fecha,concepto,extra={})=>({id:uid('CTA-MOV-'),tipo,monto,usd,tasaCambio,fecha,concepto,creadoEn:new Date().toISOString(),...extra});
function cuentaUSD(id,tipo='INGRESO'){
    const c=cuentas().find(x=>x.id===id);if(!c)return;
    const entra=tipo==='INGRESO',pesos=cuentas().filter(x=>!esUSD(x));
    abrirModal((entra?'Entrada en dólares · ':'Salida en dólares · ')+c.nombre,`<form id="cusd-form" class="space-y-4"><div class="bg-slate-50 rounded-xl p-4"><p class="text-xs font-bold text-slate-500">Saldo</p><p class="text-xl font-black">${us(saldoCtaUSD(c))}</p><p class="text-xs text-slate-500">${rd(saldoCuenta(c))} a las tasas registradas</p></div>
    ${campo(entra?'De dónde vienen':'A dónde van',lista_('cusd-otra',[['',entra?'Dinero que entra en dólares':'Salida en dólares'],...pesos.map(x=>[x.id,(entra?'Los compré con ':'Los cambié a pesos en ')+x.nombre])],''))}
    <div class="grid sm:grid-cols-2 gap-3">${campo('Monto (US$)',entrada('cusd-monto','number','','min="0.01" step="0.01" required'))}<label id="cusd-tasa-wrap" class="text-xs font-bold text-slate-500">Tasa (RD$ por US$)${entrada('cusd-tasa','number',ultimaTasa(c)||c.tasaInicial,'min="0.01" step="0.01"')}</label>${campo('Fecha',entrada('cusd-fecha','date',hoyISO(),'min="'+esc(c.fecha)+'" max="'+hoyISO()+'" required'))}${campo('Concepto',entrada('cusd-concepto','text','','maxlength="120" placeholder="Opcional"'))}</div>
    <p id="cusd-pesos" class="text-xs font-bold text-slate-500"></p><button class="${BTN_DARK} w-full">Guardar</button></form>`,'max-w-xl');
    const vista=()=>{
        const conTasa=entra||!!$id('cusd-otra').value;$id('cusd-tasa-wrap').hidden=!conTasa;
        const m=Number($id('cusd-monto').value),t=Number($id('cusd-tasa').value);
        $id('cusd-pesos').textContent=conTasa&&m>0&&t>0?'En pesos: '+rd(cents(m*t)):'';
    };
    $id('cusd-form').oninput=$id('cusd-form').onchange=vista;vista();
    $id('cusd-form').onsubmit=e=>{e.preventDefault();guardarCuentaUSD(c,entra);};
}
function guardarCuentaUSD(c,entra){
    const usd=cents(Number($id('cusd-monto').value)),tasa=Number($id('cusd-tasa').value),fecha=$id('cusd-fecha').value,texto=$id('cusd-concepto').value.trim();
    const otra=cuentas().find(x=>x.id===$id('cusd-otra').value),conTasa=entra||!!otra;
    if(!(usd>0)||!fechaBalanceValida(fecha)||fecha<c.fecha||(conTasa&&!(tasa>0)))return showToast('Indica monto, tasa y fecha válidos.','error');
    if(!entra&&usd>saldoCtaUSD(c,fecha))return showToast('No tienes esos dólares en la cuenta a esa fecha.','error');
    const libro=entra?cents(usd*tasa):enPesos(c,usd,fecha);
    const m=movUSD(entra?'INGRESO':'EGRESO',libro,usd,conTasa?tasa:cents(libro/usd),fecha,texto||(otra?(entra?'Compra de dólares':'Venta de dólares'):(entra?'Entrada en US$':'Salida en US$')));
    let mo=null;
    if(otra){
        mo={id:uid('CTA-MOV-'),tipo:entra?'EGRESO':'INGRESO',monto:cents(usd*tasa),fecha,concepto:(entra?'Compra de ':'Venta de ')+us(usd)+' · '+c.nombre,refTipo:'cambio',refId:m.id,creadoEn:m.creadoEn};
        if(!cuentaMovValido(otra,[mo]))return showToast('«'+otra.nombre+'» no tiene fondos suficientes en esa fecha.','error');
    }
    if(!cuentaMovValido(c,[m]))return showToast('El movimiento dejaría la cuenta en negativo.','error');
    if(!entra&&otra&&businessTemplate!=='liquor'&&mo.monto>libro)mo.gananciaCambio=cents(mo.monto-libro);
    c.movimientos.push(m);if(mo)otra.movimientos.push(mo);
    const perdida=!entra&&otra?cents(libro-mo.monto):0;
    if(perdida>0)state.egresos.push({id:uid('EGR-'),fecha,concepto:'Diferencia cambiaria · '+c.nombre,monto:perdida,categoria_gasto:'Gastos operativos',tipoFinanciero:'interes',metodoPago:'Sin movimiento de cuenta',cuentaId:null});
    if(!persistir())return;
    cerrarModal();updateMonthFilterOptions();renderAll();renderActivos();showToast('Movimiento registrado.');
}
const movCuentaBase=abrirMovCuenta;
abrirMovCuenta=function(id,tipo){
    if(!esUSD(cuentas().find(x=>x.id===id)))return movCuentaBase(id,tipo);
    return cuentaUSD(id,tipo==='EGRESO'?'EGRESO':'INGRESO');
};

/* ── Cuadrar (conciliar, como en viver): escribes lo que dice tu banco y se registra solo la diferencia. ──
   Es un ajuste de saldo: no cuenta como venta, ingreso ni gasto. */
function cuadrar(id){
    const c=cuentas().find(x=>x.id===id);if(!c)return;
    const enUSD=esUSD(c),hay=enUSD?saldoCtaUSD(c):saldoCuenta(c),fmt=enUSD?us:rd,antes=c.cuadrado?c.cuadrado.split('-').reverse().join('/'):'';
    abrirModal('Cuadrar · '+c.nombre,`<form id="cua-form" class="space-y-4"><div class="bg-slate-50 rounded-xl p-4"><p class="text-xs font-bold text-slate-500">En öken hay</p><p class="text-xl font-black">${fmt(hay)}</p>${antes?`<p class="text-xs text-slate-500">Cuadrada el ${antes}</p>`:''}</div>
    ${campo(esCaja(c)?'¿Cuánto contaste? ('+(enUSD?'US$':'RD$')+')':'¿Cuánto dice tu banco? ('+(enUSD?'US$':'RD$')+')',entrada('cua-real','number','','min="0" step="0.01" required'))}
    ${enUSD?campo('Tasa (RD$ por US$)',entrada('cusd-tasa','number',ultimaTasa(c)||c.tasaInicial,'min="0.01" step="0.01"')):''}
    <p id="cua-dif" class="text-sm font-black"></p><button class="${BTN_DARK} w-full">Cuadrar</button></form>`,'max-w-md');
    $id('cua-real').oninput=()=>{const v=$id('cua-real').value,d=cents(Number(v)-hay);$id('cua-dif').textContent=v===''?'':!d?'Cuadra exacto.':(d>0?'Sobran ':'Faltan ')+fmt(Math.abs(d))+' · se ajusta el saldo';};
    $id('cua-form').onsubmit=e=>{
        e.preventDefault();
        const v=$id('cua-real').value,real=cents(Number(v)),d=cents(real-hay),fecha=hoyISO();
        if(v===''||!(real>=0))return showToast('Escribe el saldo real.','error');
        let m=null;
        if(d){
            const base={tipo:d>0?'AJUSTE_IN':'AJUSTE_OUT',fecha,concepto:'Cuadre de saldo',refTipo:'cuadre'};
            if(enUSD){
                const usd=Math.abs(d),tasa=Number($id('cusd-tasa').value);
                if(d>0&&!(tasa>0))return showToast('Indica la tasa.','error');
                const monto=d>0?cents(usd*tasa):enPesos(c,usd,fecha);
                m=movUSD(base.tipo,monto,usd,d>0?tasa:cents(monto/usd),fecha,base.concepto,{refTipo:'cuadre'});
            }else m={id:uid('CTA-MOV-'),...base,monto:Math.abs(d),creadoEn:new Date().toISOString()};
            if(!cuentaMovValido(c,[m]))return showToast('No se pudo ajustar: la cuenta quedaría en negativo.','error');
        }
        const previo=c.cuadrado;
        if(m)(c.movimientos||=[]).push(m);
        c.cuadrado=fecha;
        if(!persistir()){if(m)c.movimientos.pop();c.cuadrado=previo;return;}
        cerrarModal();updateMonthFilterOptions();renderAll();renderActivos();showToast(m?'Saldo cuadrado.':'Todo cuadra.');
    };
}

/* «Abrir ficha»: la tarjeta abre su ficha propia; las demás deudas con banco muestran su logo arriba. */
const detalleBase=detallePasivo;
detallePasivo=function(id){
    const d=pasivos().find(x=>x.id===id);
    if(d&&!d.gestionKind&&esTarjeta(d))return verTarjeta(id);
    detalleBase(id);
    if(!d||d.gestionKind||!deBanco(d)||!d.entidad)return;
    const arriba=$id('mg-body').querySelector('.ar>.ar-top');if(!arriba)return;
    arriba.insertAdjacentHTML('beforebegin',`<button type="button" class="ban-cab">${marca(d.entidad)}<span><strong>${esc(d.entidad)}</strong><small>Ver todo lo de este banco ›</small></span></button>`);
    $id('mg-body').querySelector('.ban-cab').onclick=()=>ver(d.entidad);
};

/* ── Vista de bancos ── */
let actual='';
function ver(nombre){
    const l=lista();
    actual=(l.find(b=>clave(b.nombre)===clave(nombre??actual))||l[0])?.nombre||'';
    const hoy=hoyISO(),b=l.find(x=>x.nombre===actual);
    const susCuentas=n=>cuentas().filter(c=>!esCaja(c)&&clave(c.entidad)===clave(n));
    const susDeudas=n=>pasivos().filter(d=>deBanco(d)&&clave(d.entidad)===clave(n));
    const tienes=n=>cents(sumBy(susCuentas(n),c=>saldoCuenta(c,hoy))),debes=n=>cents(sumBy(susDeudas(n),d=>saldoDeuda(d,hoy)));
    const fila=(nombre,detalle,valor,id,cuenta)=>{const boton=id?'data-deuda="'+esc(id)+'"':cuenta?'data-cuenta="'+esc(cuenta)+'"':'';return `<${boton?'button type="button" '+boton:'div'} class="ban-prod">${marca(actual)}<span><strong>${esc(nombre)}</strong><small>${esc(detalle)}</small></span><b>${typeof valor==='string'?valor:rd(valor)}</b></${boton?'button':'div'}>`;};
    const grupo=(titulo,filas,accion,etiqueta)=>`<section><header><h4>${titulo}</h4><button type="button" class="secondary-action" data-nuevo="${accion}">+ ${etiqueta}</button></header>${filas||'<p class="ban-vacio">Ninguno todavía.</p>'}</section>`;
    let detalle='<p class="ban-vacio">Crea tu primer banco para añadirle cuentas, tarjetas y préstamos.</p>';
    if(b){
        const cs=susCuentas(b.nombre),ds=susDeudas(b.nombre),tjs=ds.filter(x=>esTarjeta(x)&&!(x.moneda==='USD'&&ds.some(y=>y.id===x.principalTarjeta)));
        const detalleCuenta=c=>[c.subtipo||c.tipo,c.ultimos4?'•••• '+c.ultimos4:'',c.tasaAnual?c.tasaAnual+'% anual':''].filter(Boolean).join(' · ');
        detalle=`<div class="ban-resumen">${marca(b.nombre)}<div><small>${esc(b.tipo)}</small><h3>${esc(b.nombre)}</h3><span class="ban-icono"><label class="secondary-action">${logoValido(b.logo)?'Cambiar icono':'Subir icono'}<input type="file" data-icono accept="image/png,image/jpeg,image/webp" hidden></label><button type="button" class="annual-link" data-editar>Editar banco</button></span></div><div><small>Tienes</small><strong>${rd(tienes(b.nombre))}</strong></div><div><small>Debes</small><strong>${rd(debes(b.nombre))}</strong></div></div>`
            +grupo('Cuentas',cs.map(c=>esUSD(c)?fila(c.nombre,detalleCuenta(c)+' · '+rd(saldoCuenta(c,hoy)),us(saldoCtaUSD(c)),null,c.id):fila(c.nombre,detalleCuenta(c),saldoCuenta(c,hoy),null,c.id)).join(''),'cuenta','Cuenta')
            +grupo('Tarjetas',tjs.length?`<div class="tj-rejilla">${tjs.map(d=>plastico(d,true)).join('')}</div>`:'','tarjeta','Tarjeta')
            +grupo('Préstamos y financiamientos',ds.filter(d=>!esTarjeta(d)).map(d=>fila(d.nombre,d.tipo,saldoDeuda(d,hoy),d.id)).join(''),'prestamo','Préstamo');
    }
    abrirModal('Bancos',`<div class="ban"><aside><div class="ban-lista">${l.map(x=>`<button type="button" data-banco="${esc(x.nombre)}" aria-pressed="${x.nombre===actual}">${marca(x.nombre)}<span><strong>${esc(x.nombre)}</strong><small>${((n)=>n+(n===1?' producto':' productos'))(susCuentas(x.nombre).length+susDeudas(x.nombre).length)}</small></span></button>`).join('')}</div><form class="ban-alta">${camposNuevo('ban')}<button type="submit" class="${BTN_DARK}">+ Crear banco</button></form></aside><div class="ban-detalle">${detalle}</div></div>`,'max-w-5xl');
    const raiz=$id('mg-body').querySelector('.ban');
    raiz.querySelector('.ban-alta').onsubmit=e=>{e.preventDefault();const n=crear($id('ban-nombre').value,$id('ban-tipo').value);if(n)ver(n.nombre);};
    raiz.querySelectorAll('[data-banco]').forEach(x=>x.onclick=()=>ver(x.dataset.banco));
    raiz.querySelectorAll('[data-deuda]').forEach(x=>x.onclick=()=>detallePasivo(x.dataset.deuda));
    raiz.querySelectorAll('[data-cuenta]').forEach(x=>x.onclick=()=>verCuenta(x.dataset.cuenta));
    raiz.querySelectorAll('[data-tarjeta]').forEach(x=>x.onclick=()=>verTarjeta(x.dataset.tarjeta));
    raiz.querySelectorAll('[data-nuevo]').forEach(x=>x.onclick=()=>nuevo(x.dataset.nuevo,actual));
    const ed=raiz.querySelector('[data-editar]');if(ed)ed.onclick=()=>editarBanco(actual);
    const ic=raiz.querySelector('[data-icono]');if(ic)ic.onchange=()=>reducirLogo(ic.files[0]).then(d=>ponerIcono(actual,d),m=>showToast(m,'error'));
}
function nuevo(que,banco){
    if(que==='tarjeta')return formTarjeta(null,banco);
    if(que==='cuenta'){
        abrirCuenta();
        const tipo=$id('cta-tipo'),o=[...tipo.options].find(o=>!esCaja({tipo:o.value}));
        if(o){tipo.value=o.value;tipo.dispatchEvent(new Event('change'));}
        $id('cta-entidad').value=banco;selector($id('cta-entidad'),true);
        return;
    }
    abrirPasivo();
    $id('pas-tipo').value='Préstamo bancario';syncPasivoTipo();
    if($id('pas-acreedor-tipo'))$id('pas-acreedor-tipo').value='Banco';
    $id('pas-entidad').value=banco;syncAcreedorPasivo();validarRegistroPasivo();
}
/* La tasa vive junto a la tabla: arriba dejaba sin espacio el aviso bajo el título. */
if(window.Tasa){
    const poner=()=>{const despues=$id('rel-todos')?.nextElementSibling;if(despues&&!$id('act-tasa-boton')){despues.classList.add('mas-sec');despues.insertAdjacentHTML('afterend',Tasa.boton().replace('class="secondary-action','id="act-tasa-boton" class="secondary-action mas-sec')+MAS);}};
    const dibujarActivos=renderActivos;renderActivos=function(...a){const r=dibujarActivos.apply(this,a);poner();return r;};
    $id('pasivos-todas')?.insertAdjacentHTML('beforebegin',Tasa.boton().replace('secondary-action','secondary-action mas-sec')+MAS);
}
/* ── Ficha de cuenta: saldo, lo del mes, acciones y últimos movimientos. ── */
function verCuenta(id){
    const c=cuentas().find(x=>x.id===id);if(!c)return;
    const enUSD=esUSD(c),hoy=hoyISO(),fmt=enUSD?us:rd,parte=m=>enUSD?(m.usd||0):Number(m.monto);
    const movs=(c.movimientos||[]).filter(m=>m.fecha<=hoy),mes=movs.filter(m=>m.fecha.slice(0,7)===hoy.slice(0,7)&&!m.tipo.startsWith('AJUSTE'));
    const entro=cents(sumBy(mes.filter(m=>CTA_ENTRADAS.includes(m.tipo)),parte)),salio=cents(sumBy(mes.filter(m=>!CTA_ENTRADAS.includes(m.tipo)),parte));
    const dato=(t,v,color)=>`<div class="bg-slate-50 rounded-xl p-4"><p class="text-[11px] font-black text-slate-500">${t}</p><p class="text-xl font-black"${color?' style="color:'+color+'"':''}>${v}</p></div>`;
    const accion=(clave,texto)=>`<button type="button" class="secondary-action" data-accion="${clave}">${texto}</button>`;
    const ultimos=ordenDeuda(movs).slice(-8).reverse().map(m=>{const entra=CTA_ENTRADAS.includes(m.tipo);return `<div style="display:flex;gap:12px;align-items:center;padding:9px 2px;border-bottom:1px solid rgba(100,116,139,.18)"><small class="text-[11px] text-slate-500" style="width:74px;flex:none">${m.fecha.split('-').reverse().join('/')}</small><span class="text-sm" style="flex:1;min-width:0">${esc(m.concepto)}</span><strong class="text-sm" style="color:${entra?'#059669':''}">${entra?'+':'−'}${fmt(parte(m))}</strong></div>`;}).join('');
    abrirModal(c.nombre,`<div id="cta-ficha"><div class="ban-cab">${esCaja(c)?'':marca(c.entidad)}<span><strong>${esc(c.entidad||c.tipo)}</strong><small>${esc([c.subtipo||c.tipo,c.ultimos4?'•••• '+c.ultimos4:''].filter(Boolean).join(' · '))}</small></span></div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px">${dato('Saldo',fmt(enUSD?saldoCtaUSD(c):saldoCuenta(c,hoy)))}${dato('Entró este mes',fmt(entro),'#059669')}${dato('Salió este mes',fmt(salio))}</div>
    <div class="flex gap-2 flex-wrap" style="margin-top:12px">${accion('INGRESO','Ingreso')}${accion('EGRESO','Egreso')}${accion('transferir','Transferir')}${accion('cuadrar','Cuadrar')}${accion('historial','Historial completo')}</div>
    <div style="margin-top:12px">${ultimos||'<p class="text-sm text-slate-500" style="text-align:center;padding:18px 0">Todavía no tiene movimientos.</p>'}</div></div>`,'max-w-2xl');
    $id('cta-ficha').querySelectorAll('[data-accion]').forEach(b=>b.onclick=()=>{
        const x=b.dataset.accion;
        x==='transferir'?abrirTransferencia(id):x==='cuadrar'?cuadrar(id):x==='historial'?historialCuenta(id):abrirMovCuenta(id,x);
    });
}

window.Bancos={ver,lista,crear,cuadrar,cuenta:verCuenta,tarjeta:verTarjeta,nuevaTarjeta:formTarjeta,marca};

for(const vista of ['activos','pasivos']){
    const barra=document.querySelector(`#view-${vista} h2.sr-only`)?.parentElement;
    barra?.querySelector('h2').insertAdjacentHTML('afterend','<button type="button" class="secondary-action" onclick="Bancos.ver()">Bancos</button>');
}
})();
