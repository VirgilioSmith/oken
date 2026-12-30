/* öken · Guardado compacto. Cuando los datos de un negocio pesan, se guardan comprimidos (mismos datos,
   varias veces menos espacio). Lo pequeño queda en texto normal y las copias que se descargan también.
   Regla de seguridad: solo se guarda comprimido lo que, al abrirlo, devuelve exactamente lo mismo. */
window.Almacen=(()=>{
  const MARCA='oken-z1:',DESDE=1e6;
  /* 15 bits por carácter, del 0x20 al 0x801F: sin ceros ni mitades de par, válido en el navegador y en la nube. */
  function aTexto(b){
    const trozos=[];let acc=0,n=0,t=[];
    for(let i=0;i<b.length;i++){
      acc=(acc<<8)|b[i];n+=8;
      if(n>=15){n-=15;t.push(32+((acc>>>n)&32767));acc&=(1<<n)-1;if(t.length===8192){trozos.push(String.fromCharCode.apply(null,t));t=[];}}
    }
    if(n)t.push(32+((acc<<(15-n))&32767));
    trozos.push(String.fromCharCode.apply(null,t));return trozos.join('');
  }
  function aBytes(s,largo){
    const b=new Uint8Array(largo);let acc=0,n=0,j=0;
    for(let i=0;i<s.length&&j<largo;i++){
      acc=(acc<<15)|(s.charCodeAt(i)-32);n+=15;
      while(n>=8&&j<largo){n-=8;b[j++]=(acc>>>n)&255;}
      acc&=(1<<n)-1;
    }
    if(j!==largo)throw Error('Datos comprimidos incompletos');
    return b;
  }
  /* Devuelve el texto original, venga comprimido o no. Lanza un error si está dañado. */
  function abrir(guardado){
    if(typeof guardado!=='string'||!guardado.startsWith(MARCA))return guardado;
    const fin=guardado.indexOf(':',MARCA.length),largo=Number(guardado.slice(MARCA.length,fin));
    return fflate.strFromU8(fflate.unzlibSync(aBytes(guardado.slice(fin+1),largo)));
  }
  function empaquetar(texto,desde=DESDE){
    if(texto.length<desde||typeof fflate==='undefined')return texto;
    try{
      const b=fflate.zlibSync(fflate.strToU8(texto),{level:4});
      const listo=MARCA+b.length+':'+aTexto(b);
      return listo.length<texto.length&&abrir(listo)===texto?listo:texto;
    }catch(e){console.warn('[Almacén]',e);return texto;}
  }
  return Object.freeze({abrir,empaquetar});
})();
