/* Refinamientos de gestión de escritorio; los cálculos y movimientos siguen en sus módulos originales. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),pc=()=>matchMedia('(min-width:1px)').matches, date=f=>f?f.split('-').reverse().join('/'):'—';
const btn=(l,action)=>`<button type="button" class="secondary-action" onclick="${action}">${esc(l)}</button>`;
const money=v=>v==null?'—':rd(v),tone=n=>n>0?'pos':n<0?'neg':'';
const metrics=(items)=>`<div class="rf-kpis" style="--rf-cols:${items.length}">${items.map(([label,val,cls=''])=>`<div class="rf-kpi"><small>${esc(label)}</small><strong class="${cls}">${esc(val)}</strong></div>`).join('')}</div>`;
const monthLast=f=>finMesBalance(f.slice(0,7));
const cuota=d=>VivePasivos.prestamo(d,hoyISO())?.proyectado?.filas?.[0]?.pago??null;
const interes=(d,corte)=>sumBy((d.movimientos||[]).filter(m=>m.fecha<=corte&&m.tipo==='PAGO'),m=>m.interes);
const tarjeta=(d,corte)=>VivePasivos.tarjeta(d,corte);
const pagoMes=(c,f)=>c?sumBy(Object.entries(c.dueMap||{}).filter(([k])=>k<=monthLast(f)),x=>x[1]):null;
const modalBase=abrirModal;
abrirModal=function(title,html,width){
 const result=modalBase.apply(this,arguments),view=document.body.dataset.deskView;
 if($('modal-generico'))$('modal-generico').classList.toggle('rf-full',pc()&&(['activos','pasivos'].includes(view)&&!/^\s*<form/.test(html)||html.includes('class="gg"')));
 return result;
};
// Agenda: una sola acción crea el cliente y programa su seguimiento, sin salir de la agenda.
const agendaBase=abrirContactoAgenda;
window.abrirContactoAgenda=function(id='',nuevo=false){
 agendaBase(id);if(!pc()||id||!$('ag-contact-register'))return;
 const register=$('ag-contact-register'),select=$('ag-contact-cliente'),form=register.closest('form'),submit=form.querySelector('button[type=submit]');
 register.checked=true;select.options[0].textContent='Crear un cliente nuevo';
 if(nuevo){
  $('mg-titulo').textContent='Nuevo cliente y seguimiento';
  select.value='';syncContactoAgenda();register.checked=true;select.closest('label').hidden=true;$('ag-contact-register-wrap').hidden=true;
  if($('ag-contact-fecha').value<hoyISO())$('ag-contact-fecha').value=hoyISO();
  submit.textContent='Crear cliente y seguimiento';$('ag-contact-nombre').focus();
 }else{
  submit.textContent='Guardar seguimiento';
  select.addEventListener('change',()=>{if(!select.value)register.checked=true;});
 }
};
if($('agenda-add-client')){$('agenda-add-client').onclick=()=>abrirContactoAgenda('',true);$('agenda-add-client').textContent='+ Nuevo cliente';}
if($('agenda-add-contact'))$('agenda-add-contact').textContent='+ Seguimiento';
// Iconos elegibles o imagen local, nunca una URL externa ni SVG cargado por el usuario.
const catalog=[['megaphone','Campaña'],['target','Objetivo'],['shopping-bag','Compras'],['smartphone','Móviles'],['shirt','Ropa'],['tent','Outdoor'],['gift','Promoción'],['sparkles','Lanzamiento'],['users','Comunidad'],['video','Video'],['camera','Fotografía'],['globe','Digital'],['tag','Oferta'],['store','Tienda']];
const allowed=v=>catalog.some(([k])=>k===v);
const safeImage=v=>typeof v==='string'&&v.length<=150000&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v);
let selectedIcon='megaphone';
window.rfCampaignIcon=()=>allowed(selectedIcon)||safeImage(selectedIcon)?selectedIcon:'megaphone';
function putIcon(node,value){if(!node)return;node.replaceChildren();if(safeImage(value)){const img=document.createElement('img');img.src=value;img.alt='';img.className='rf-campaign-image';node.append(img);}else{const i=document.createElement('i');i.dataset.lucide=allowed(value)?value:'megaphone';i.className='w-5 h-5';node.append(i);}}
const formBase=abrirModalFormCampana;
abrirModalFormCampana=function(id=null){
 formBase.apply(this,arguments);if(!pc())return;
 const form=$('modal-form-campana').querySelector('form');if(!form)return;
 selectedIcon=state.campanas.find(c=>c.id===id)?.icono||'megaphone';
 let field=$('rf-campaign-field');if(!field){field=document.createElement('div');field.id='rf-campaign-field';field.className='rf-icon-field';field.innerHTML=`<span id="rf-campaign-preview" class="rf-icon-preview"></span><label>Icono de campaña<select id="rf-campaign-select" class="input-premium">${catalog.map(([k,l])=>`<option value="${k}">${esc(l)}</option>`).join('')}<option value="custom" disabled>Imagen personalizada</option></select></label><label>Imagen propia (opcional)<input id="rf-campaign-file" type="file" accept="image/png,image/jpeg,image/webp" class="input-premium"></label>`;form.prepend(field);}
 const sel=$('rf-campaign-select'),file=$('rf-campaign-file'),preview=$('rf-campaign-preview');
 const repaint=()=>{putIcon(preview,selectedIcon);window.lucide?.createIcons();};
 sel.value=safeImage(selectedIcon)?'custom':allowed(selectedIcon)?selectedIcon:'megaphone';file.value='';repaint();
 sel.onchange=()=>{if(allowed(sel.value)){selectedIcon=sel.value;file.value='';repaint();}};
 file.onchange=()=>{const f=file.files?.[0];if(!f)return;if(f.size>100000||!['image/png','image/jpeg','image/webp'].includes(f.type)){file.value='';showToast('Usa PNG, JPG o WebP de hasta 100 KB.','error');return;}const reader=new FileReader(),submit=form.querySelector('button[type="submit"]');if(submit)submit.disabled=true;reader.onload=()=>{if(safeImage(reader.result)){const img=new Image();img.onload=()=>{selectedIcon=reader.result;sel.value='custom';repaint();if(submit)submit.disabled=false;};img.onerror=()=>{showToast('Imagen no válida.','error');if(submit)submit.disabled=false;};img.src=reader.result;}else if(submit)submit.disabled=false;};reader.onerror=()=>{if(submit)submit.disabled=false;};reader.readAsDataURL(f);};
};
const campaignsBase=renderCampanas;
renderCampanas=function(){const res=campaignsBase.apply(this,arguments);if(pc()){for(const tr of $('campanas-grid')?.querySelectorAll('tbody tr')||[]){const c=state.campanas.find(c=>c.id===tr.querySelector('button[data-id]')?.dataset.id);const avatar=tr.querySelector('td:first-child .shrink-0');if(c&&avatar)putIcon(avatar,c.icono);}window.lucide?.createIcons();}return res;};
const reportBase=abrirModalReporteCampana;
abrirModalReporteCampana=function(id){reportBase(id);if(!pc())return;const c=state.campanas.find(c=>c.id===id);if(!c)return;const m=calcularMetricasCampana(id),modal=$('modal-reporte-campana'),box=modal.querySelector(':scope>.relative'),old=box.querySelector(':scope>.overflow-y-auto:not(.rf-report-layout)');old.classList.add('rf-report-legacy');let panel=$('rf-report-layout');if(!panel){panel=document.createElement('div');panel.id='rf-report-layout';panel.className='rf-report-layout';box.append(panel);}const ejecutivo=businessTemplate!=='liquor',msj=window.MktMensajes?.porMensajes(c);panel.classList.toggle('mkt-executive-report',ejecutivo);panel.innerHTML=(ejecutivo?'<div class="mkt-report-toolbar"><span>'+esc(window.OkenMeta?.rango()?mesLabel(OkenMeta.rango().from.slice(0,7)):'Histórico completo')+' · Ventas confirmadas atribuidas</span>'+(window.OkenMeta?.switchMoneda()||'')+'</div>':(window.OkenMeta?.switchMoneda()||''))+metrics([['Inversión',formatoMarketing(m.inversion,m.inversionUSD)],[ejecutivo?'Ingresos brutos':'Ventas',rd(m.ingresos)],[ejecutivo?'Ganancia neta':'Neto',rd(m.gananciaNeta),tone(m.gananciaNeta)],['ROI',m.inversion?pctTxt(m.roi):'—',tone(m.roi)],...(ejecutivo?[['Costo por pedido',m.pedidos?rd(m.inversion/m.pedidos):'—']]:[])])+`<section class="rf-panel"><h4>Resultados de campaña</h4><div class="rf-report-stats">${[['Costo de productos',rd(m.costosProd)],...(!msj?[['Pedidos',m.pedidos],['Unidades',m.items]]:[]),...(!ejecutivo?[['Costo por pedido',m.pedidos?rd(m.inversion/m.pedidos):'—']]:[]),['Ticket promedio',rd(m.ticket)],['Margen de ganancia',pctTxt(m.margen)],...(businessTemplate==='liquor'?[['Horas',c.horas||0]]:[])].map(([a,b])=>`<div><span>${esc(a)}</span><strong>${esc(b)}</strong></div>`).join('')}</div></section>`+ `<section class="rf-panel"><h4>Subcampañas</h4><div class="rf-table-scroll"><table class="refine-table w-full text-left"><thead><tr><th>Subcampaña</th><th>Estado</th><th class="money">Inversión</th><th class="money">Ventas</th><th class="money">Neto</th><th class="money">ROI</th></tr></thead><tbody>${anunciosAnaliticos(id).map(a=>{const x=calcularMetricasAnuncio(a.id);return `<tr><td>${esc(a.nombre)}</td><td>${esc(a.estado)}</td><td class="money">${formatoMarketing(x.inversion,x.inversionUSD)}</td><td class="money">${rd(x.ingresos)}</td><td class="money ${tone(x.gananciaNeta)}">${rd(x.gananciaNeta)}</td><td class="money">${x.inversion?pctTxt(x.roi):'—'}</td></tr>`;}).join('')||'<tr><td colspan="6">Sin subcampañas.</td></tr>'}</tbody></table></div></section>`;};
const subsBase=renderAnunciosCampana;
renderAnunciosCampana=function(id){const res=subsBase.apply(this,arguments);if(!pc())return res;const modal=$('modal-anuncios'),body=modal.querySelector('.overflow-y-auto'),m=calcularMetricasCampana(id);let summary=$('rf-sub-kpis');if(!summary){summary=document.createElement('div');summary.id='rf-sub-kpis';body.prepend(summary);const strip=$('sum-anuncios-inv').parentElement.parentElement;strip.classList.add('rf-sub-legacy');const tbl=$('anuncios-body').closest('table'),wrap=tbl.parentElement;wrap.classList.add('rf-sub-table');summary.after(wrap);for(const [selector,title] of [['form[onsubmit="handleCrearAnuncio(event)"]','Nueva subcampaña'],['form[onsubmit="handleInyeccionMarketing(event)"]','Registrar gasto']]){const form=body.querySelector(selector);if(form){const d=document.createElement('details');d.className='rf-panel rf-sub-form';const h=document.createElement('summary');h.textContent=title;form.before(d);d.append(h,form);}}const ths=tbl.querySelector('thead tr');for(const title of ['Neto','ROI']){const th=document.createElement('th');th.textContent=title;th.className='money';ths.insertBefore(th,ths.lastElementChild);}}
 summary.innerHTML=(window.OkenMeta?.switchMoneda()||'')+metrics([['Inversión',formatoMarketing(m.inversion,m.inversionUSD)],['Ventas',rd(m.ingresos)],['Neto',rd(m.gananciaNeta),tone(m.gananciaNeta)],['ROI',m.inversion?pctTxt(m.roi):'—',tone(m.roi)]]);
 const ads=anunciosAnaliticos(id).slice().reverse();
 for(const [i,tr] of [...$('anuncios-body').rows].entries()){if(tr.cells.length===1){tr.cells[0].colSpan=7;continue;}const a=ads[i];if(!a)continue;const x=calcularMetricasAnuncio(a.id);for(const v of [rd(x.gananciaNeta),x.inversion?pctTxt(x.roi):'—']){const td=document.createElement('td');td.className='money '+tone(x.gananciaNeta);td.textContent=v;tr.insertBefore(td,tr.lastElementChild);}}
 const title=modal.querySelector('h3');if(title)title.textContent='Subcampañas · '+(state.campanas.find(c=>c.id===id)?.nombre||'');return res;};
// Indicadores de deuda por naturaleza de la obligación. No se convierten estimaciones en movimientos.
const detailBase=detallePasivoDesktop;
detallePasivoDesktop=function(d){detailBase(d);if(!pc())return;const f=hoyISO(),c=cifrasObligaciones([d],f),card=tarjeta(d,f),g=grupoPasivo(d.tipo),main=document.querySelector('.pas-detail-main'),loan=VivePasivos.prestamo(d,f);if(!main)return;
 let items;if(g==='Tarjetas de crédito')items=[['Saldo al corte',money(card?.facturadoAlCorte)],['A pagar hasta fin de mes',money(pagoMes(card,f))],['Pago mínimo estimado',money(card?.minimo)],['Sin facturar',money(card?.abierto)],['Saldo total',rd(c.saldo)],['Facturado pendiente',money(card?.facturado)]];
 else if(g==='Préstamos'||g==='Financiamientos')items=[['Capital cargado',rd(c.cargos)],['Capital abonado',rd(c.pagos)],['Interés pagado',rd(interes(d,f))],['Próxima cuota estimada',money(loan?.proyectado?.filas?.[0]?.pago)],['Saldo pendiente',rd(c.saldo)]];
 else items=[['Importe original',rd(c.cargos)],['Pagado',rd(c.pagos)],['Pendiente',rd(c.saldo)]];
 main.outerHTML=metrics(items);
 const panel=document.querySelector('.pas-detail-panel'),sub=panel?.querySelector('.pas-detail-metrics');
 if(card&&sub){sub.outerHTML=metrics([['Próximo pago facturado',card.fechaPago?date(card.fechaPago)+' · '+rd(card.dueMap[card.fechaPago]):'—'],['Próximo corte',date(card.siguiente)],['Interés pagado',rd(interes(d,f))],['Interés mensual estimado',money(card.interesMes)]]);const notice=panel.querySelector('.pas-detail-actions span');if(notice)notice.remove();}
 if(loan&&sub){const plan=VivePasivos.seguimientoCuotas(d,f);sub.outerHTML=metrics([['Próxima fecha estimada',date(loan.proxima)],['Cuotas confirmadas',plan.confirmadas+' / '+plan.rows.length],['Intereses futuros estimados',money(loan.proyectado.interesTotal)]]);}
 };
const tableBase=tablaDetallePasivosDesktop;
tablaDetallePasivosDesktop=function(vis,f){const group=AP.gPas,base=tableBase(vis,f);if(!pc())return base;if(['Cuentas por pagar','Obligaciones pendientes'].includes(group))return {...base,head:base.head.replace('Capital / cargos','Importe original').replace('Capital pagado','Pagado').replace('Saldo pendiente','Pendiente')};if(!['Préstamos','Financiamientos','Tarjetas de crédito'].includes(group))return base;const cardGroup=group==='Tarjetas de crédito',tmp=document.createElement('table');tmp.innerHTML='<thead>'+base.head+'</thead><tbody>'+base.body+'</tbody><tfoot>'+base.foot+'</tfoot>';const h=tmp.tHead.rows[0],labels=cardGroup?['Saldo al corte','A pagar hasta fin de mes','Pago mínimo est.','Saldo total']:['Capital cargado','Próxima cuota est.','Interés pagado','Saldo pendiente'];
 for(let i=0;i<3;i++)h.cells[3].remove();for(const label of labels){const th=document.createElement('th');th.className='money';th.textContent=label;h.insertBefore(th,h.lastElementChild);}
 const values=d=>{const c=cifrasObligaciones([d],f);if(cardGroup){const card=tarjeta(d,f);return [card?.facturadoAlCorte??null,pagoMes(card,f),card?.minimo??null,c.saldo];}return [c.cargos,VivePasivos.prestamo(d,f)?.proyectado?.filas?.[0]?.pago??null,interes(d,f),c.saldo];};
 for(const row of tmp.tBodies[0].rows){const d=vis.find(x=>x.id===row.dataset.foco);if(!d){if(row.cells.length===1)row.cells[0].colSpan=8;continue;}for(let i=0;i<3;i++)row.cells[3].remove();for(const v of values(d)){const td=document.createElement('td');td.className='money';td.textContent=money(v);row.insertBefore(td,row.lastElementChild);}}
 const totals=labels.map((_,i)=>{const vs=vis.map(d=>values(d)[i]);return vs.some(v=>v==null)?null:sumBy(vs);});const foot=tmp.tFoot.rows[0];for(let i=0;i<3;i++)foot.cells[3].remove();for(const v of totals){const td=document.createElement('td');td.className='money';td.textContent=money(v);foot.insertBefore(td,foot.lastElementChild);}
 return {head:tmp.tHead.innerHTML,body:tmp.tBodies[0].innerHTML,foot:tmp.tFoot.innerHTML};};
// Egresos: las variaciones siguen el intervalo comparable de Finanzas y el alcance elegido.
const egBase=renderEgresos;
renderEgresos=function(){const res=egBase.apply(this,arguments);if(!pc()||!$('gastos-kpis'))return res;const r=egresosSeleccion.rango,today=hoyISO();let cmp,periodLabel;
 if(r?.length===7){cmp=dashboardComparison(r,today);periodLabel='vs mes anterior';}
 else if(r?.length===4){const yr=Number(r),end=r===today.slice(0,4)?today:r+'-12-31',prevYear=String(yr-1),month=end.slice(5,7),day=Math.min(Number(end.slice(8,10)),Number(finMesBalance(prevYear+'-'+month).slice(8,10)));cmp={start:r+'-01-01',currentEnd:end,priorStart:prevYear+'-01-01',priorEnd:prevYear+'-'+month+'-'+String(day).padStart(2,'0'),flowLabel:'Acumulado comparable '+r+' vs '+prevYear};periodLabel='vs año anterior';}
 if(!cmp)return res;for(const b of $('gastos-kpis').querySelectorAll('.eg-kpi')){const key=b.dataset.key,t=TIPOS_EGRESOS_VISUALES.find(x=>x.key===key);const sum=(a,z)=>sumBy(egresosDistribucionEstadisticos().filter(e=>{const d=String(e.fecha||'').slice(0,10);return d>=a&&d<=z&&(t?t.matches(e):TIPOS_EGRESOS_VISUALES.some(x=>x.matches(e)));}),e=>e.monto);const varEl=document.createElement('span');varEl.className='rf-eg-var mkt-ing-var';varEl.innerHTML=dashboardVariation(sum(cmp.start,cmp.currentEnd),sum(cmp.priorStart,cmp.priorEnd),cmp.flowLabel,true,periodLabel);b.append(varEl);}return res;};
})();
