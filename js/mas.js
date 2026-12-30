/* Menú «⋯»: la acción principal queda a la vista y las demás se abren aquí.
   Los botones originales siguen en su sitio, ocultos por css/mas.css; el menú solo los pulsa. */
const MAS='<button type="button" class="secondary-action mas-btn" aria-haspopup="menu" aria-expanded="false" aria-label="Más opciones" title="Más opciones" onclick="Mas.abrir(this)"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>';
const Mas=(()=>{
  let menu=null,origen=null;
  const opciones=b=>[...b.parentElement.querySelectorAll('.mas>button:not(:first-child):not(.mas-btn),.mas>:not(button):not(:first-child) button,.mas-sec')].filter(x=>!x.hidden&&!x.disabled);
  function cerrar(foco){
    if(!menu)return;
    const b=origen;menu.remove();menu=origen=null;
    document.removeEventListener('pointerdown',fuera,true);window.removeEventListener('scroll',alMover,true);window.removeEventListener('resize',alMover);
    if(b.isConnected){b.setAttribute('aria-expanded','false');if(foco)b.focus({preventScroll:true});}
  }
  const fuera=e=>{if(!menu.contains(e.target)&&!origen.contains(e.target))cerrar();};
  const alMover=e=>{if(e.target!==menu)cerrar();};
  function abrir(b){
    if(origen===b)return cerrar(true);
    cerrar();
    const lista=opciones(b);if(!lista.length)return;
    origen=b;menu=document.createElement('div');menu.className='mas-menu';menu.setAttribute('role','menu');
    for(const x of lista){
      const o=document.createElement('button');o.type='button';o.setAttribute('role','menuitem');
      o.textContent=x.textContent.trim()||x.getAttribute('aria-label')||x.title;
      if(/^(Eliminar|Anular|Desactivar)/.test(o.textContent))o.className='mas-peligro';
      o.onclick=()=>{cerrar(true);x.click();};menu.appendChild(o);
    }
    menu.onkeydown=e=>{
      const os=[...menu.children],i=os.indexOf(document.activeElement),d={ArrowDown:1,ArrowUp:-1}[e.key];
      if(d){e.preventDefault();os[(i+d+os.length)%os.length].focus();}
      else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cerrar(true);}
      else if(e.key==='Tab')cerrar(true);
    };
    document.body.appendChild(menu);
    const r=b.getBoundingClientRect(),alto=menu.offsetHeight,ancho=menu.offsetWidth;
    menu.style.left=Math.max(8,Math.min(r.right-ancho,innerWidth-ancho-8))+'px';
    menu.style.top=(r.bottom+6+alto>innerHeight-8?Math.max(8,r.top-6-alto):r.bottom+6)+'px';
    b.setAttribute('aria-expanded','true');menu.firstElementChild.focus({preventScroll:true});
    document.addEventListener('pointerdown',fuera,true);window.addEventListener('scroll',alMover,true);window.addEventListener('resize',alMover);
  }
  return {abrir,cerrar};
})();
