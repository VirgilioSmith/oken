/* Registro de negocios: qué negocios existen, su plantilla, sus módulos y dónde guarda cada uno.
   Se carga antes que la aplicación. Cada negocio tiene su propia clave; aquí nunca se borran datos. */
window.Negocios=(()=>{
  const CLAVE='oken_negocios_v1';
  const MODULOS=[['inventario','Inventario'],['ventas','Terminal POS'],['agenda','Agenda y logística'],['crm','Clientes'],['proveedores','Proveedores'],['gastos','Egresos'],['activos','Activos'],['pasivos','Pasivos'],['territorio','Inteligencia territorial'],['campanas','Marketing y ROI'],['operaciones','Operaciones del local']];
  const p=(name,icon,hidden,counter,description)=>Object.freeze({name,icon,hidden,counter,description});
  const PLANTILLAS=Object.freeze({
    principal:p('Tienda general','layout-dashboard',['operaciones'],false,'Todos los módulos.'),
    liquor:p('Liquor store','wine',['territorio','agenda','campanas'],true,'Mostrador, operaciones del local, inventario y finanzas.')
  });
  /* Categorías de partida para un negocio nuevo: solo nombres, se pueden ampliar desde Productos. */
  const CATEGORIAS=Object.freeze({
    liquor:['Bebidas/Cervezas/Nacionales/Lager/Botella','Bebidas/Cervezas/Importadas/Lager/Botella','Bebidas/Destilados/Ron/Añejo/Botella','Bebidas/Destilados/Whisky/Escocés/Botella','Bebidas/Vinos/Tintos/Reserva/Botella','Complementos/Sin alcohol/Refrescos/Sodas/Lata']
  });
  const categorias=k=>(CATEGORIAS[k]||[]).map(x=>x.split('/'));
  const iniciales=()=>[{id:'principal',nombre:'Negocio principal',plantilla:'principal',clave:'elbien_sandbox_qa_v1',demo:true},
    {id:'liquor',nombre:'Liquor store',plantilla:'liquor',clave:'empeiria_sandbox_liquor_qa_v1',demo:true}];
  const leer=k=>{try{return localStorage.getItem(k);}catch(e){return null;}};
  function cargar(){
    try{
      const r=JSON.parse(leer(CLAVE));
      if(r&&Array.isArray(r.lista)&&r.lista.length&&r.lista.every(n=>n&&n.id&&n.clave)){
        // Una plantilla retirada pasa a tienda general; los datos del negocio no se tocan.
        r.lista.forEach(n=>{if(!PLANTILLAS[n.plantilla])n.plantilla='principal';});
        return r;
      }
    }catch(e){}
    // Primera vez: se respeta el espacio que estaba abierto.
    return {multi:true,activo:leer('empeiria_business_template_demo_v1')==='liquor'?'liquor':'principal',lista:iniciales()};
  }
  let r=cargar();
  const vivos=()=>r.lista.filter(n=>!n.archivado);
  const activo=()=>vivos().find(n=>n.id===r.activo)||vivos()[0]||r.lista[0];
  /* Se relee antes de escribir para no pisar cambios hechos en otra pestaña. */
  function cambiar(fn){
    r=cargar();const copia=JSON.stringify(r);
    try{fn(r);localStorage.setItem(CLAVE,JSON.stringify(r));return true;}catch(e){r=JSON.parse(copia);return false;}
  }
  const buscar=(reg,id)=>reg.lista.find(n=>n.id===id);
  const ocultos=(n=activo())=>n.ocultos||PLANTILLAS[n.plantilla].hidden;
  const multi=()=>r.multi!==false;
  const todos=()=>multi()&&vivos().length>1&&r.todos!==false;
  /* Pantalla fijada para abrir siempre. negocio '' = Todos los negocios. null = sin fijar o ya no disponible. */
  function inicio(){
    const i=r.inicio;if(!i||!multi()||vivos().length<2)return null;   // sin varios negocios no hay nada fijado
    if(i.negocio==='')return todos()?i:null;
    return vivos().some(n=>n.id===i.negocio)?i:null;
  }
  // Al abrir la app (no al cambiar de negocio) se entra en el negocio fijado, antes de cargar sus datos.
  let salto=null;try{salto=sessionStorage.getItem('oken_salto');}catch(e){}
  const fijado=!salto&&inicio();
  if(fijado&&fijado.negocio&&fijado.negocio!==activo().id)cambiar(x=>x.activo=fijado.negocio);
  return {categorias,PLANTILLAS,MODULOS,activo,vivos,ocultos,cambiar,buscar,
    archivados:()=>r.lista.filter(n=>n.archivado),
    multi,todos,inicio,
    todosElegido:()=>r.todos!==undefined,
    // Nombre que aparece en la factura de los negocios creados por el usuario.
    marca:()=>activo().demo?'':activo().nombre.toUpperCase()};
})();
