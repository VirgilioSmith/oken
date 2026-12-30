/* Diseño digital de facturas. V1: no modifica importes ni movimientos financieros. */
(function(){
'use strict';
const $=id=>document.getElementById(id), h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dates=[
['navidad','Navidad','12-01','12-25','#711e32','#c4a36c','art'],
['nuevo','Año Nuevo','12-26','01-06','#21232e','#c9a55b','stars'],
['valentin','San Valentín','02-01','02-14','#8c294c','#e3a0b2','hearts'],
['santa','Semana Santa',null,null,'#55456b','#c5b8d5','lines'],
['verano','Verano','06-21','09-22','#146b75','#e0bc73','waves'],
['otono','Otoño','09-23','11-30','#794731','#dcb37d','leaves'],
['duarte','Natalicio de Duarte','01-26','01-26','#183965','#bf3449','flag'],
['independencia','Independencia dominicana','02-27','02-27','#183965','#bf3449','flag'],
['restauracion','Restauración','08-16','08-16','#183965','#bf3449','flag'],
['mercedes','Nuestra Señora de las Mercedes','09-24','09-24','#395674','#d0b37c','lines'],
['constitucion','Día de la Constitución','11-06','11-06','#183965','#bf3449','flag'],
['madres','Día de las Madres',null,null,'#7e435c','#e9b9cb','hearts'],
['padres','Día de los Padres',null,null,'#354b60','#c2ad86','lines'],
['clasico','Clásica',null,null,'#13151C','#A1A1AA','plain'],
['primavera','Primavera','03-21','06-20','#3f6b35','#cfc57a','leaves'],
['invierno','Invierno','01-07','03-20','#3b4c63','#b9c8d8','stars']
];
const map=Object.fromEntries(dates.map(d=>[d[0],d]));
const config=()=>({habilitada:true,modo:'auto',manual:'clasico',rangos:{},...(state.facturaTemporadas||{})});
/* Primavera e invierno son del negocio principal; licor queda como estaba. */
const soloPrincipal=['primavera','invierno'];
const disponible=r=>businessTemplate!=='liquor'||!soloPrincipal.includes(r[0]);
const activa=()=>config().habilitada!==false;
const validMD=s=>/^\d\d-\d\d$/.test(s)&&new Date('2000-'+s+'T00:00:00Z').toISOString?.().slice(5,10)===s;
function mdValid(s){try{return validMD(s)}catch{return false}}
function md(date){return date.toISOString().slice(5,10)}
function easter(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),hh=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-hh-k)%7,m=Math.floor((a+11*hh+22*l)/451),n=hh+l-7*m+114;return new Date(Date.UTC(y,Math.floor(n/31)-1,n%31+1))}
function range(id,y,c){const custom=c.rangos?.[id];if(custom&&mdValid(custom[0])&&mdValid(custom[1]))return custom;
 const r=map[id];if(r[2])return r.slice(2,4);
 if(id==='santa'){const end=easter(y),start=new Date(end);start.setUTCDate(start.getUTCDate()-7);return [md(start),md(end)]}
 if(id==='madres'||id==='padres'){const end=new Date(Date.UTC(y,id==='madres'?5:7,0));end.setUTCDate(end.getUTCDate()-end.getUTCDay());return [md(end),md(end)]}
 return null;
}
function resolve(day,c){if(c.modo==='manual'&&map[c.manual])return c.manual;const key=day.slice(5,10),year=+day.slice(0,4);
 // Fechas especiales prevalecen sobre temporadas amplias; orden estable.
 for(const id of ['duarte','independencia','restauracion','mercedes','constitucion','madres','padres','navidad','nuevo','valentin','santa','verano','otono',...(businessTemplate==='liquor'?[]:soloPrincipal)]){
 const [a,b]=range(id,year,c);if(a<=b?key>=a&&key<=b:key>=a||key<=b)return id;
 }return 'clasico'}
/* El camuflaje sobre un tono casi negro no se distingue: esos dos pasan a verde militar (solo se ve distinto; no cambia la venta). */
const rameado=d=>d.patron==='camo'&&!d.arte&&['#21232e','#13151c'].includes(String(d.color).toLowerCase())?{...d,color:'#4b5a36'}:d;
function design(day,c,business=businessTemplate){const id=resolve(day,c),r=map[id],propia=typeof Negocios!=='undefined'?Negocios.marca():'',brand=propia||(business==='liquor'?'LIQUOR':'TACTICAL');return rameado({v:1,tipografia:'open-sans-v1',negocio:business,marca:brand,temporada:id,nombre:r[1],fechaEmision:day,color:r[4],acento:r[5],patron:business==='liquor'?r[6]:'camo',arte:business==='liquor'?(id==='navidad'&&!propia?'factura-navidad-liquor-v1.webp':null):(id==='navidad'?'factura-navidad-tactical-v1.webp':null)})}
function capturar(){return activa()?{...design(hoyISO(),config()),demostracion:document.body.dataset.workspace==='demo'}:null}
function snapshot(s){if(s.facturaDiseno?.v===1)return rameado(s.facturaDiseno);return {...design(String(s.fecha||hoyISO()).slice(0,10),{modo:'manual',manual:'clasico'}),tipografia:'legacy'}}
const hex=(s,f)=>/^#[0-9a-f]{6}$/i.test(s)?s:f;
const artAllowed=s=>['factura-navidad-tactical-v1.webp','factura-navidad-liquor-v1.webp'].includes(s);
const patterns={
 stars:'radial-gradient(circle at 20% 30%,var(--fe-accent) 1px,transparent 2px),radial-gradient(circle at 70% 70%,var(--fe-accent) 1px,transparent 2px)',
 hearts:'radial-gradient(circle at 35% 40%,var(--fe-accent) 2px,transparent 3px),radial-gradient(circle at 65% 40%,var(--fe-accent) 2px,transparent 3px),repeating-linear-gradient(45deg,transparent 0 18px,#ffffff14 18px 20px)',
 lines:'repeating-linear-gradient(45deg,transparent 0 14px,#ffffff24 14px 15px,transparent 15px 28px)',
 waves:'repeating-radial-gradient(ellipse at 0 100%,transparent 0 10px,#ffffff38 11px 12px,transparent 13px 20px)',
 leaves:'repeating-linear-gradient(35deg,transparent 0 16px,#ffffff25 17px 19px,transparent 20px 28px)',
 flag:'repeating-linear-gradient(135deg,transparent 0 22px,#ffffff25 22px 26px,var(--fe-accent) 26px 30px,transparent 30px 52px)',
 plain:'none',art:'none'
};
/* Camuflaje táctico: las mismas manchas en tres tonos del color de la temporada. */
const tono=(color,f)=>'#'+[1,3,5].map(i=>{const v=parseInt(color.slice(i,i+2),16);return Math.round(f<0?v*(1+f):v+(255-v)*f).toString(16).padStart(2,'0')}).join('');
const camuflajes={};
function camuflaje(color){
 if(camuflajes[color])return camuflajes[color];
 const lado=240;let semilla=7;const azar=()=>(semilla=semilla*16807%2147483647)/2147483647;
 let formas='';
 for(const [fill,n] of [[tono(color,-.5),17],[tono(color,.17),15],[tono(color,-.27),15]])for(let i=0;i<n;i++){
  const x=azar()*lado,y=azar()*lado,lobulos=[];
  for(let k=0,dx=0,dy=0;k<4;k++,dx+=9+azar()*9,dy+=azar()*12-6)lobulos.push([x+dx,y+dy,8+azar()*10,4+azar()*6]);
  /* Se repite en los bordes para que el fondo no muestre cortes. */
  for(const ox of [-lado,0,lado])for(const oy of [-lado,0,lado])for(const [cx,cy,rx,ry] of lobulos)
   if(cx+ox>-rx&&cx+ox<lado+rx&&cy+oy>-ry&&cy+oy<lado+ry)formas+='<ellipse fill="'+fill+'" cx="'+(cx+ox).toFixed(1)+'" cy="'+(cy+oy).toFixed(1)+'" rx="'+rx.toFixed(1)+'" ry="'+ry.toFixed(1)+'"/>';
 }
 return camuflajes[color]='url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+lado+'" height="'+lado+'">'+formas+'</svg>')+'")';
}
const V1CSS=`
.fe-paper{box-sizing:border-box;display:block;width:100%;max-width:660px;margin:auto;background:var(--fe-color);background-image:var(--fe-pattern);background-size:var(--fe-size);padding:30px 23px 30px;color:#13151c;font:14px/1.45 Arial,sans-serif;print-color-adjust:exact;-webkit-print-color-adjust:exact;overflow-wrap:anywhere}
.fe-paper *{box-sizing:border-box}.fe-page{background:#fff;min-height:460px;display:flex;flex-direction:column;padding:0 24px 20px}.fe-mast{background:var(--fe-color);background-image:linear-gradient(#0008,#0008),var(--fe-pattern);background-size:auto,var(--fe-size);color:#fff;display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin:0 -24px 22px;padding:23px 24px 19px;border-bottom:3px solid var(--fe-accent)}
.fe-brand{font-size:24px;letter-spacing:.15em;font-weight:900;line-height:1;text-shadow:0 1px 3px #000;white-space:nowrap;flex-shrink:0}.fe-doc{text-align:right;font-size:11px;text-shadow:0 1px 3px #000;min-width:0;flex:1;overflow-wrap:anywhere}.fe-doc strong{display:block;font-size:15px}.fe-meta{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:22px}.fe-meta div{display:flex;flex-direction:column;gap:3px}.fe-meta span,.fe-foot{font-size:10px;color:#5b616d;text-transform:uppercase;letter-spacing:.07em}.fe-meta strong{font-weight:600}.fe-paper table{width:100%;border-collapse:collapse;color:#13151c;background:#fff;font-size:12px;table-layout:fixed}.fe-paper th{font-size:10px;text-transform:uppercase;letter-spacing:.025em;color:#555b65;background:#f3f3f4;text-align:left}.fe-paper td,.fe-paper th{padding:9px 5px;border-bottom:1px solid #e4e4e7;vertical-align:top}.fe-paper td:not(:first-child),.fe-paper th:not(:first-child){text-align:right}.fe-paper td:last-child,.fe-paper th:last-child{width:29%}.fe-paper th:nth-child(2){width:12%;white-space:nowrap;letter-spacing:0;padding-inline:3px}.fe-paper th:nth-child(3){width:25%}.fe-paper td:nth-child(n+3){font-size:11px;font-variant-numeric:tabular-nums;overflow-wrap:normal}.fe-paper tr{break-inside:avoid}.fe-totals{margin:18px 0 22px auto;width:min(100%,280px)}.fe-totals div{display:flex;justify-content:space-between;gap:10px;padding:8px 3px}.fe-grand{border-top:2px solid var(--fe-color);font-size:17px;font-weight:700}.fe-foot{margin-top:auto;border-top:1px solid #ddd;padding-top:12px;display:flex;justify-content:space-between;gap:10px}.fe-foot span:first-child{text-transform:none}.fe-anulada{color:#9a1d31;font-weight:bold;margin:0 0 14px}.fe-demo{font-weight:bold;color:#795114;margin:0 0 8px;line-height:1.3}.fe-paper{container-type:inline-size}@container (max-width:380px){.fe-page{padding-inline:16px}.fe-mast{margin-inline:-16px;padding-inline:16px}.fe-brand{font-size:19px;letter-spacing:.10em}.fe-paper th:nth-child(2){font-size:9px}.fe-paper td:nth-child(n+3){font-size:10px}.fe-meta{gap:8px}}.fe-paper img{max-width:100%}@media print{@page{size:A4;margin:10mm}body{margin:0}.fe-paper{max-width:none}.fe-page{min-height:0}.fe-totals,.fe-foot,.fe-mast{break-inside:avoid}}
`;
const OFFICIAL_CSS='.fe-paper.fe-unificada{font-family:"Open Sans",sans-serif;font-synthesis:none;letter-spacing:normal}';
const cash=n=>'RD$ '+Number(n||0).toLocaleString('es-DO',{minimumFractionDigits:2,maximumFractionDigits:2});
function paper(s,d,asset,preview=false){const color=hex(d.color,'#13151C'),accent=hex(d.acento,'#A1A1AA'),art=artAllowed(d.arte)?(asset||new URL('img/'+d.arte,document.baseURI).href):null;
 const camo=d.patron==='camo'&&!art,pattern=art?'url("'+art+'")':camo?camuflaje(color):(patterns[d.patron]||'none'), size=art||camo?'220px auto':'44px 44px';
 return '<article class="fe-paper'+(d.tipografia==='open-sans-v1'?' fe-unificada':'')+'" style="'+h('--fe-color:'+color+';--fe-accent:'+accent+';--fe-pattern:'+pattern+';--fe-size:'+size)+'"><div class="fe-page"><header class="fe-mast"><div class="fe-brand">'+h(d.marca)+'</div><div class="fe-doc"><strong>Factura digital</strong>'+h(window.numeroFactura?numeroFactura(s.id):s.id)+'</div></header>'+(preview?'<p class="fe-demo">Vista previa · no emitida</p>':s.demostracion?'<p class="fe-demo">Demostración · sin validez fiscal</p>':'')+(s.anulada?'<p class="fe-anulada">Factura anulada</p>':'')+'<div class="fe-meta"><div><span>Fecha de venta</span><strong>'+h(String(s.fecha||'').slice(0,10).split('-').reverse().join('/'))+'</strong></div><div><span>Cliente</span><strong>'+h(s.cliente||'Consumidor final')+'</strong></div><div><span>Método de pago</span><strong>'+h(s.metodoPago||'—')+'</strong></div>'+(s.ncf?'<div><span>NCF</span><strong>'+h(s.ncf)+'</strong></div>':'')+'</div><table><thead><tr><th>Producto</th><th>Cant.</th><th>Precio</th><th>Importe</th></tr></thead><tbody>'+ (s.detalle||[]).map(r=>'<tr><td>'+h(r.nombre)+'</td><td>'+h(r.cantidad)+'</td><td>'+cash(r.precio)+'</td><td>'+cash(Number(r.precio)*Number(r.cantidad))+'</td></tr>').join('')+'</tbody></table><div class="fe-totals">'+(Number(s.costoEnvio)>0?'<div><span>Envío</span><strong>'+cash(s.costoEnvio)+'</strong></div>':'')+'<div class="fe-grand"><span>Total</span><strong>'+cash(s.total)+'</strong></div></div><footer class="fe-foot"><span>öken</span><span>'+h(d.nombre==='Clásica'?'':d.nombre)+'</span></footer></div></article>';
}
function sample(day){return {id:'MUESTRA-001',fecha:day,cliente:'Cliente de demostración',metodoPago:'Efectivo',detalle:businessTemplate==='liquor'?[{nombre:'Producto de muestra A',cantidad:2,precio:850},{nombre:'Producto de muestra B',cantidad:1,precio:1250}]:[{nombre:'Equipo de muestra',cantidad:2,precio:850},{nombre:'Accesorio de muestra',cantidad:1,precio:1250}],total:2950}}
let draft=null, current=null;
function control(){return '<style>'+V1CSS+OFFICIAL_CSS+'</style>'}
function settings(){draft=JSON.parse(JSON.stringify(config()));draft.rangos=draft.rangos||{};
 abrirModal('Facturación digital',control()+'<div class="fe-shell fe-config"><div class="fe-settings"><section class="fe-controls"><label class="fe-toggle"><span><strong>Emitir factura al procesar venta</strong><small>Abre el documento al completar el cobro.</small></span><input id="fe-enabled" type="checkbox" role="switch"></label><label>Diseño<select id="fe-mode"><option value="auto">Automática por calendario</option><option value="manual">Manual</option></select></label><label>Temporada manual<select id="fe-manual">'+dates.filter(disponible).map(r=>'<option value="'+r[0]+'">'+r[1]+'</option>').join('')+'</select></label><label>Fecha de vista previa<input id="fe-date" type="date" value="'+h(hoyISO())+'"></label><details class="fe-calendar-details" id="fe-calendar-details"><summary>Calendario anual</summary><div class="fe-range fe-range-heading"><span>Temporada</span><span>Desde</span><span>Hasta</span><span></span></div><div id="fe-calendar"></div></details></section><section class="fe-preview"><div id="fe-preview-title" role="status"></div><div id="fe-preview"></div></section></div><div class="fe-actions"><button type="button" class="secondary-action" id="fe-save">Guardar configuración</button></div></div>','max-w-6xl');
 $('fe-mode').value=draft.modo;$('fe-manual').value=draft.manual;$('fe-enabled').checked=draft.habilitada!==false;$('fe-enabled').onchange=()=>{draft.habilitada=$('fe-enabled').checked;refresh()};
 $('fe-mode').onchange=()=>{draft.modo=$('fe-mode').value;refresh()};$('fe-manual').onchange=()=>{draft.manual=$('fe-manual').value;refresh()};$('fe-date').onchange=()=>{calendar();refresh()};
 $('fe-save').onclick=()=>{const old=state.facturaTemporadas;state.facturaTemporadas=JSON.parse(JSON.stringify(draft));if(!guardarLocal()){if(old)state.facturaTemporadas=old;else delete state.facturaTemporadas;return}syncStatus();showToast('Configuración de facturación guardada.','success');$('modal-generico').dataset.dirty='0';cerrarModal()};
 calendar();refresh();
}
function calendar(){const year=+($('fe-date').value||hoyISO()).slice(0,4);$('fe-calendar').innerHTML=dates.filter(r=>r[0]!=='clasico'&&disponible(r)).map(r=>{const id=r[0],v=range(id,year,draft);return '<div class="fe-range"><strong>'+r[1]+'</strong><input aria-label="'+r[1]+' desde (MM-DD)" title="MM-DD" maxlength="5" value="'+v[0]+'" data-range="'+id+'" data-part="0"><input aria-label="'+r[1]+' hasta (MM-DD)" title="MM-DD" maxlength="5" value="'+v[1]+'" data-range="'+id+'" data-part="1"><button type="button" title="Restaurar fechas" aria-label="Restaurar '+r[1]+'" data-reset="'+id+'">↺</button></div>'}).join('');
 $('fe-calendar').querySelectorAll('[data-range]').forEach(el=>{el.onchange=()=>{const id=el.dataset.range,fields=[...$('fe-calendar').querySelectorAll('[data-range="'+id+'"]')],v=fields.map(x=>x.value.trim());if(!v.every(mdValid)){showToast('Usa fechas válidas en formato MM-DD.','error');calendar();return}draft.rangos[id]=v;refresh()}});
 $('fe-calendar').querySelectorAll('[data-reset]').forEach(el=>el.onclick=()=>{delete draft.rangos[el.dataset.reset];calendar();refresh()})}
function refresh(){const day=$('fe-date').value||hoyISO(),d=design(day,draft),enabled=draft.habilitada!==false;$('fe-mode').disabled=!enabled;$('fe-manual').disabled=!enabled||draft.modo!=='manual';$('fe-date').disabled=!enabled;$('fe-calendar').querySelectorAll('input,button').forEach(el=>el.disabled=!enabled);$('fe-calendar-details').hidden=!enabled;if(!enabled)$('fe-calendar-details').open=false;$('fe-preview-title').textContent=enabled?d.marca+' · '+d.nombre:'Facturación digital desactivada';$('fe-preview').innerHTML=enabled?paper(sample(day),d,null,true):'<div class="fe-off-preview">Las ventas se registrarán normalmente, sin emitir factura digital.</div>'}
// En la factura, el dinero que entra a una cuenta de banco (ahorro o corriente) es «Transferencia». No cambia la venta guardada.
function metodo(s){if(s.metodoFactura)return s.metodoFactura;const m=s.metodoPago;if(businessTemplate==='liquor'||m&&m!=='Efectivo')return m;const c=s.caja&&cuentasBal().find(x=>x.id===s.caja);return c&&(c.tipo==='Cuenta bancaria'||c.tipo==='Billetera digital'||/ahorro|corriente/i.test(c.nombre))?'Transferencia':m}
function open(id){const s=state.ventas.find(x=>x.id===id)||state.ventasAnuladas?.find(x=>x.id===id);if(!s||s.facturaDiseno===null)return;const sale={...s,metodoPago:metodo(s),demostracion:s.facturaDiseno?.demostracion??(document.body.dataset.workspace==='demo'),anulada:!state.ventas.some(x=>x.id===id)},d=snapshot(s);current={sale,d};abrirModal('Factura digital',control()+'<div class="fe-shell"><div class="fe-invoice-tools"><span>'+h(d.nombre)+(businessTemplate!=='liquor'?'':s.facturaDiseno?' · Diseño conservado':' · Presentación clásica de venta anterior')+'</span>'+(window.EditarPago&&!sale.anulada?'<button type="button" class="secondary-action" data-editar-pago>Editar pago</button>':'')+'<button id="fe-download" class="secondary-action">Descargar HTML</button><button id="fe-print" class="secondary-action">Imprimir / PDF</button></div>'+paper(sale,d)+'</div>','max-w-3xl');$('fe-download').onclick=()=>exportDoc(false);$('fe-print').onclick=()=>exportDoc(true);window.FacturaWhatsApp?.montar(sale,d);document.querySelector('#modal-generico [data-editar-pago]')?.addEventListener('click',()=>EditarPago.abrir(id,true))}
async function assetData(d){if(!artAllowed(d.arte))return null;const r=await fetch(new URL('img/'+d.arte,document.baseURI));if(!r.ok)throw Error('art');const b=await r.blob();return new Promise((res,rej)=>{const f=new FileReader();f.onload=()=>res(f.result);f.onerror=rej;f.readAsDataURL(b)})}
let embeddedFonts=null;
async function fontCSS(d){
 if(d.tipografia!=='open-sans-v1')return '';
 if(!embeddedFonts){
  embeddedFonts=Promise.all([['regular','300 599'],['semibold','600 699'],['bold','700 900']].map(async ([name,weight])=>{const r=await fetch(new URL('fonts/open-sans-'+name+'.woff2',document.baseURI));if(!r.ok)throw Error('font');const blob=await r.blob(),url=await new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(fr.result);fr.onerror=rej;fr.readAsDataURL(blob)});return '@font-face{font-family:"Open Sans";src:url("'+url+'") format("woff2");font-weight:'+weight+';font-style:normal;font-display:block}';})).then(r=>r.join(''));
  embeddedFonts.catch(()=>{embeddedFonts=null;});
 }
 return (await embeddedFonts)+OFFICIAL_CSS;
}
async function exportDoc(print){const doc=current;if(!doc)return;try{const [art,fonts]=await Promise.all([assetData(doc.d),fontCSS(doc.d)]),html='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Factura '+h(doc.sale.id)+'</title><style>body{margin:0;padding:12px;background:#f5f5f5}@media print{body{padding:0;background:#fff}}'+V1CSS+fonts+'</style></head><body>'+paper(doc.sale,doc.d,art)+'</body></html>';
 if(print){$('fe-print-frame')?.remove();const frame=document.createElement('iframe');frame.id='fe-print-frame';frame.title='Documento de impresión';frame.setAttribute('aria-hidden','true');frame.style.cssText='position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;';frame.onload=async()=>{const w=frame.contentWindow;await frame.contentDocument.fonts.ready;w.addEventListener('afterprint',()=>frame.remove(),{once:true});w.focus();w.print()};frame.srcdoc=html;document.body.append(frame)}
 else{const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='Factura-'+String(doc.sale.id).replace(/[^a-z0-9_-]/gi,'')+'.html';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
 }catch(e){showToast('No se pudo preparar la factura. Intenta nuevamente.','error')}}
function syncStatus(){const b=$('fe-pos-settings');if(!b)return;const enabled=activa();b.dataset.enabled=String(enabled);const label='Facturación digital: '+(enabled?'activada':'desactivada');b.title=label+' · Configurar';b.setAttribute('aria-label',label+' · Configurar');b.querySelector('.fe-pos-label').textContent='Factura digital';}
function alProcesar(s){if(s?.facturaDiseno?.v===1)open(s.id)}
/* La factura de una venta sin abrirla: para adjuntarla desde otra pantalla. */
function datos(id){const s=state.ventas.find(x=>x.id===id);if(!s)return null;const d=snapshot(s);const sale={...s,metodoPago:metodo(s),demostracion:s.facturaDiseno?.demostracion??(document.body.dataset.workspace==='demo'),anulada:false};return {sale,d,html:paper(sale,d)};}
window.FacturasEstacionales={datos,capturar,settings,open,resolve,design,range,snapshot,alProcesar};
const orig=renderVentas;
renderVentas=function(){const result=orig.apply(this,arguments);const rows=document.querySelectorAll('#ventas-body tr');if(!rows.length)return result;const sales=new Map([...state.ventas,...(state.ventasAnuladas||[])].map(v=>[String(v.id),v]));rows.forEach(row=>{const id=row.querySelector('td:first-child p')?.textContent;if(!id||row.querySelector('.fe-row-button,.fe-no-invoice'))return;const sale=sales.get(id);if(!sale)return;if(sale.facturaDiseno===null){const badge=document.createElement('span');badge.className='fe-no-invoice';badge.textContent='Sin factura digital';row.lastElementChild.prepend(badge);return}const btn=document.createElement('button');btn.type='button';btn.className='secondary-action fe-row-button';btn.textContent='Factura';btn.onclick=()=>open(id);row.lastElementChild.prepend(btn)});return result};
const header=$('demo-environment');if(header){const b=document.createElement('button');b.id='fe-pos-settings';b.type='button';b.innerHTML='<i data-lucide="settings"></i><span class="fe-pos-label">Factura digital</span><span class="fe-pos-dot" aria-hidden="true"></span>';b.onclick=settings;header.after(b);document.addEventListener('DOMContentLoaded',syncStatus);syncStatus();}
})();
