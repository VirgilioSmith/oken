/* Öken 22.19 · Datos del comercio para los tickets.
   RNC, teléfono, dirección y mensaje de pie que se imprimen en los tickets del punto de venta. Se guardan en
   state.settings.comercio con el mismo mecanismo de cambios que el resto de las preferencias. */
(function(){
  'use strict';
  if(typeof state==='undefined'||typeof change!=='function'||typeof modal!=='function')return;
  const get=()=>({rnc:'',telefono:'',direccion:'',pie:'',...(state?.settings?.comercio||{})});
  function form(){
    const c=get();
    modal('Datos del comercio para el ticket',`<form data-com-form class="pos-form"><p class="subnote">Se imprimen en los tickets del punto de venta. Todos los campos son opcionales.</p><div class="formgrid">${input('RNC / cédula','com-rnc','text',c.rnc,{placeholder:'Ej. 1-31-00000-0'})}${input('Teléfono','com-tel','tel',c.telefono)}${input('Dirección','com-dir','text',c.direccion)}</div>${textArea('Mensaje al pie del ticket','com-pie',c.pie)}${footButtons('Guardar datos')}</form>`);
  }
  async function save(){
    const obj={rnc:$('com-rnc').value.trim().slice(0,40),telefono:$('com-tel').value.trim().slice(0,40),direccion:$('com-dir').value.trim().slice(0,120),pie:$('com-pie').value.trim().slice(0,140)};
    const ok=await change('Datos del comercio guardados','config','comercio',()=>{state.settings.comercio=obj});
    if(ok)closeModal();return ok;
  }
  function mount(){
    const root=document.getElementById('view-configuracion');if(!root)return;
    const sec=[...root.querySelectorAll('section')].find(s=>/Identidad del negocio/.test(s.textContent));if(!sec)return;
    const list=sec.querySelector('.eb9-config-actionlist');if(!list||list.querySelector('[data-com]'))return;
    const first=list.querySelector('button');if(!first)return;
    const b=first.cloneNode(true);[...b.attributes].filter(a=>a.name.startsWith('data-')).forEach(a=>b.removeAttribute(a.name));b.dataset.com='edit';
    const lbl=[...b.querySelectorAll('span,strong')].find(x=>/Editar preferencias comerciales/.test(x.textContent));if(lbl)lbl.textContent='Datos del ticket (RNC, teléfono, dirección)';else b.textContent='Datos del ticket';
    list.append(b);
    const c=get(),parts=[c.rnc&&'RNC '+c.rnc,c.telefono,c.direccion].filter(Boolean);
    if(parts.length)list.insertAdjacentHTML('beforebegin',`<p class="com-sum">Ticket: ${safe(parts.join(' · '))}</p>`);
  }
  document.addEventListener('click',ev=>{if(ev.target.closest('[data-com="edit"]'))form()});
  document.addEventListener('submit',async ev=>{
    const f=ev.target.closest('form[data-com-form]');if(!f)return;
    ev.preventDefault();ev.stopImmediatePropagation();
    try{await save()}catch(e){console.error(e);toast(e.message||'No se pudo guardar',true)}
  },true);
  const prev=globalThis.render;
  globalThis.render=function(){const r=prev.apply(this,arguments);try{if(typeof view!=='undefined'&&view==='configuracion')mount()}catch(e){console.error(e)}return r};
  window.OkenComercio=Object.freeze({get});
})();
