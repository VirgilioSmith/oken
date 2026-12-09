// Inlines src/oken-core.css and src/oken-core.js into index.html so Öken stays a single
// offline-capable file (works from file://, GitHub Pages and the PWA cache).
// Usage: node tools/build.cjs        (writes index.html)
//        node tools/build.cjs --check (fails if index.html is out of date)
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),file=path.join(root,'index.html');
const css=fs.readFileSync(path.join(root,'src/oken-core.css'),'utf8').trim();
const js=fs.readFileSync(path.join(root,'src/oken-core.js'),'utf8').trim();
// Capa de diseño: '§' se expande a un prefijo de alta especificidad (id negado) para prevalecer sobre los estilos heredados.
const design=fs.readFileSync(path.join(root,'src/oken-design.css'),'utf8').trim().replace(/§/g,':root:root body:not(#ok-x)');
if(/<\/script/i.test(js)||/<\/style/i.test(css+design))throw new Error('Source must not contain closing script/style tags');
const block=`<!-- oken-core:start · generado por tools/build.cjs desde src/ -->\n<style id="oken-core-css">\n${css}\n</style>\n<style id="oken-design-css">\n${design}\n</style>\n<script id="oken-core-js">\n${js}\n</script>\n<!-- oken-core:end -->`;
const html=fs.readFileSync(file,'utf8');
const re=/<!-- oken-core:start[\s\S]*?<!-- oken-core:end -->/;
const next=re.test(html)?html.replace(re,()=>block):html.replace(/<\/body>/i,()=>block+'\n</body>');
if(process.argv.includes('--check')){if(next!==html){console.error('index.html no coincide con src/. Ejecuta: node tools/build.cjs');process.exit(1)}console.log('index.html actualizado');}
else{fs.writeFileSync(file,next);console.log('index.html generado ('+Buffer.byteLength(next)+' bytes)');}
