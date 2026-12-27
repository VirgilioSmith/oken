/* Clasificación comercial v2. Solo migra metadata; conserva identificadores y cantidades. */
const Comercial=(()=>{
  const levels=['macrocategoria','categoria','macronicho','nicho','subnicho'];
  const labels=['Macrocategoría','Categoría','Macronicho','Nicho','Subnicho'];
  const pending='Pendiente de clasificar';
  const clean=v=>typeof v==='string'?v.trim():'';
  const isPending=v=>clean(v).toLocaleLowerCase('es')===pending.toLocaleLowerCase('es');
  const encode=path=>JSON.stringify(path);
  const decode=s=>{try{const x=JSON.parse(s);return Array.isArray(x)&&x.length<=5&&x.every(v=>typeof v==='string'&&v)?x:[];}catch{return [];}};
  const object=path=>Object.fromEntries(levels.map((k,i)=>[k,path[i]||'']));
  const pathOf=record=>{
    const c=record?.clasificacionComercial||{}, values=levels.map(k=>clean(c[k]));
    let last=values.findLastIndex(Boolean);return values.slice(0,last+1).map(v=>v||pending);
  };
  const prefix=(path,parent)=>parent.length<=path.length&&parent.every((v,i)=>path[i]===v);
  const full=record=>{const p=pathOf(record);while(p.length<5)p.push(pending);return p;};
  function ensurePath(s,path){
    if(!Array.isArray(s.taxonomiaComercial))s.taxonomiaComercial=[];
    if(!Array.isArray(path)||!path.length||path.length>5||path.some(v=>!clean(v)))return;
    path=path.map(clean);
    for(let i=1;i<=path.length;i++){const p=path.slice(0,i),key=encode(p);if(!s.taxonomiaComercial.some(x=>encode(x)===key))s.taxonomiaComercial.push(p);}
  }
  function migrate(s){
    if(!Array.isArray(s.taxonomiaComercial))s.taxonomiaComercial=[];
    // Repair an incomplete index without changing the names or IDs in historical records.
    const before=s.taxonomiaComercial, repaired=[];
    const idx={taxonomiaComercial:repaired};
    for(const path of before){if(Array.isArray(path)&&path.length<=5&&path.every(v=>typeof v==='string'&&clean(v)))ensurePath(idx,path.map(clean));}
    if(encode(before)!==encode(repaired)){s.taxonomiaComercialRecuperacion??=JSON.parse(JSON.stringify(before));s.taxonomiaComercial=repaired;}
    // Preserve even unused legacy branches. The legacy tree is archival only.
    if(s.taxonomia&&typeof s.taxonomia==='object'&&!Array.isArray(s.taxonomia)){
      s.taxonomiaComercialAnterior??=JSON.parse(JSON.stringify(s.taxonomia));
      for(const [n,gs] of Object.entries(s.taxonomia)){if(!clean(n))continue;ensurePath(s,[n]);if(!gs||typeof gs!=='object')continue;for(const [g,cs] of Object.entries(gs)){if(!clean(g))continue;ensurePath(s,[n,g]);if(Array.isArray(cs))for(const c of cs)if(clean(c))ensurePath(s,[n,g,c]);}}
      delete s.taxonomia;
    }
    for(const p of s.catalogo||[]){
      if(['nicho','grupo','categoria'].some(k=>Object.hasOwn(p,k)))p.clasificacionComercialAnterior??={nicho:p.nicho??null,grupo:p.grupo??null,categoria:p.categoria??null};
      if(!p.clasificacionComercial){
        p.clasificacionComercialAnterior??={nicho:p.nicho??null,grupo:p.grupo??null,categoria:p.categoria??null};
        p.clasificacionComercial=object([clean(p.nicho)||pending,clean(p.grupo)||pending,clean(p.categoria)||pending,pending,pending]);
      }
      const normalized=object(full(p));
      if(encode(p.clasificacionComercial)!==encode(normalized)){p.clasificacionComercialRecuperacion??=p.clasificacionComercial;p.clasificacionComercial=normalized;}
      ensurePath(s,full(p));delete p.nicho;delete p.grupo;delete p.categoria;
    }
    for(const list of [s.egresos,s.egresosAnulados,s.campanas])for(const x of list||[]){
      if(Object.hasOwn(x,'nicho'))x.clasificacionComercialAnterior??={nicho:x.nicho??null};
      if(!x.clasificacionComercial)x.clasificacionComercial=object(clean(x.nicho)?[clean(x.nicho)]:[]);
      const normalized=object(pathOf(x));
      if(encode(x.clasificacionComercial)!==encode(normalized)){x.clasificacionComercialRecuperacion??=x.clasificacionComercial;x.clasificacionComercial=normalized;}
      ensurePath(s,pathOf(x));delete x.nicho;
    }
    s.versionClasificacionComercial=3;
  }
  const children=(s,parent)=>(s.taxonomiaComercial||[]).filter(p=>p.length===parent.length+1&&prefix(p,parent)).map(p=>p.at(-1)).sort((a,b)=>a.localeCompare(b,'es'));
  const paths=(s,depth)=>[...(s.taxonomiaComercial||[])].filter(p=>!depth||p.length===depth).sort((a,b)=>a.join(' › ').localeCompare(b.join(' › '),'es'));
  const valid=(s,path,required=false)=>Array.isArray(path)&&path.length<=5&&(!required||path.length===5)&&(!path.length||(s.taxonomiaComercial||[]).some(p=>encode(p)===encode(path)));
  const assignable=(s,path,required=false)=>valid(s,path,required)&&!path.some(isPending);
  const label=path=>path.join(' › ');
  // Identical display names are not identical products. Only disambiguate within a commercial path.
  function productLabels(catalog){
    const groups=new Map(), result=new Map();
    for(const p of catalog){const key=encode([...full(p),p.nombre]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);}
    for(const group of groups.values())for(const p of group)result.set(p.id,group.length===1?p.nombre:p.nombre+' · '+p.id);
    return result;
  }
  function nearestPath(path,records){
    const found=path.slice();
    while(found.length&&!records.some(p=>prefix(p,found)))found.pop();
    return found;
  }
  return {levels,labels,pending,isPending,encode,decode,object,pathOf,prefix,full,ensurePath,migrate,children,paths,valid,assignable,label,productLabels,nearestPath};
})();
function opcionesComerciales(selected=[],depth=0,empty='General (compartido)'){
  const key=Comercial.encode(selected);
  return (empty===null?'':'<option value="">'+esc(empty)+'</option>')+Comercial.paths(state,depth).filter(p=>!p.some(Comercial.isPending)||Comercial.encode(p)===key).map(p=>'<option value="'+esc(Comercial.encode(p))+'" '+(Comercial.encode(p)===key?'selected':'')+'>'+esc(Comercial.label(p))+'</option>').join('');
}
function leerClasificacion(prefix){
  const values=[];for(let i=0;i<5;i++){const v=$id(prefix+'-clas-'+i)?.value;if(!v)break;values.push(v);}return values;
}
function syncClasificacion(prefix,from=0,target=null){
  const cur=target||leerClasificacion(prefix);
  const chosen=[];
  for(let i=0;i<5;i++){
    const el=$id(prefix+'-clas-'+i);if(!el)return;
    const wanted=i<from||target?cur[i]||'':'';
    const list=(i===0||chosen.length===i?Comercial.children(state,chosen):[]).filter(v=>!Comercial.isPending(v)||v===wanted);
    const create=$id(prefix+'-crear-'+i);if(create)create.disabled=chosen.length!==i||chosen.some(Comercial.isPending);
    el.innerHTML='<option value="" disabled '+(!list.includes(wanted)?'selected':'')+'>'+esc('Seleccione '+Comercial.labels[i])+'</option>'+list.map(v=>'<option value="'+esc(v)+'" '+(v===wanted?'selected':'')+'>'+esc(v)+'</option>').join('');
    el.disabled=i>0&&chosen.length!==i;if(list.includes(wanted))chosen.push(wanted);
  }
}
function crearNivelComercial(prefix,i){const respaldoOperacion=JSON.stringify(state);
  const path=leerClasificacion(prefix).slice(0,i);if(path.length!==i||!Comercial.assignable(state,path))return showToast('Selecciona una clasificación definida en los niveles anteriores.','error');
  const name=(prompt('Nombre de '+Comercial.labels[i]+(path.length?' dentro de «'+path.at(-1)+'»':'')+':')||'').trim();
  if(!name)return;if(Comercial.isPending(name))return showToast('Usa un nombre de clasificación definido.','error');
  const duplicate=Comercial.children(state,path).find(v=>v.toLocaleLowerCase('es')===name.toLocaleLowerCase('es'));
  if(duplicate){syncClasificacion(prefix,0,[...path,duplicate]);return showToast('La clasificación ya existe.','info');}
  path.push(name);Comercial.ensurePath(state,path);if(!persistir()){state=JSON.parse(respaldoOperacion);return false;}syncClasificacion(prefix,0,path);
}
function camposClasificacion(prefix){
  return Comercial.labels.map((name,i)=>`<div><label for="${prefix}-clas-${i}" class="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 ml-1">${i+1}. ${name}</label><div class="flex gap-2"><select id="${prefix}-clas-${i}" onchange="syncClasificacion('${prefix}',${i+1})" class="input-premium !p-3.5 !text-sm appearance-none bg-white shadow-sm"></select><button id="${prefix}-crear-${i}" type="button" onclick="crearNivelComercial('${prefix}',${i})" class="bg-white border border-slate-200 px-4 rounded-xl text-indigo-600 hover:bg-slate-50 shadow-sm shrink-0 font-black disabled:opacity-40 disabled:cursor-not-allowed" aria-label="Crear ${name}">+</button></div></div>`).join('')+`<button type="button" class="text-xs font-bold underline text-slate-600" style="display:block;margin-top:6px;margin-bottom:-14px" onclick="completarClasificacion('${prefix}')">Completar con «Varios»</button>`;
}
/* Rellena con «Varios» los niveles que falten; respeta lo ya elegido. Se guarda con el producto. */
function completarClasificacion(prefix){
  const path=leerClasificacion(prefix);
  while(path.length<5)path.push('Varios');
  Comercial.ensurePath(state,path);syncClasificacion(prefix,0,path);
}
function editarClasificacionProducto(id){
  const p=prodPorId(id);if(!p)return;
  abrirModal('Clasificación · '+p.nombre,`<form class="space-y-5" onsubmit="guardarClasificacionProducto(event)"><input type="hidden" id="edit-clas-id" value="${esc(id)}">${camposClasificacion('edit')}<p class="text-xs text-slate-500">La clasificación cambia sin modificar identidad, inventario, ventas, costos ni metas del producto.</p><button type="submit" class="${BTN_DARK} w-full">Guardar clasificación</button></form>`,'max-w-xl');
  syncClasificacion('edit',0,Comercial.full(p));
}
function guardarClasificacionProducto(e){const respaldoOperacion=JSON.stringify(state);
  e.preventDefault();const p=prodPorId($id('edit-clas-id').value),path=leerClasificacion('edit');if(!p||!Comercial.assignable(state,path,true))return showToast('Completa los cinco niveles con una clasificación válida.','error');
  p.clasificacionComercial=Comercial.object(path);if(!persistir()){state=JSON.parse(respaldoOperacion);return false;}cerrarModal();renderAll();renderCatalogoSelects();showToast('Clasificación actualizada.');
}
