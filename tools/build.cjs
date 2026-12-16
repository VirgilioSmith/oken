// Inlines src/oken-core.css and src/oken-core.js into index.html so Öken stays a single
// offline-capable file (works from file://, GitHub Pages and the PWA cache).
// Usage: node tools/build.cjs        (writes index.html)
//        node tools/build.cjs --check (fails if index.html is out of date)
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),file=path.join(root,'index.html');
const css=fs.readFileSync(path.join(root,'src/oken-core.css'),'utf8').trim();
const js=fs.readFileSync(path.join(root,'src/oken-core.js'),'utf8').trim();
// Capa de diseño: '§' se expande a un prefijo de alta especificidad (id negado) para prevalecer sobre los estilos heredados.
const expand=f=>fs.readFileSync(path.join(root,f),'utf8').trim().replace(/§/g,':root:root body:not(#ok-x)');
const design=expand('src/oken-design.css');
// Navegación unificada (Öken 15): configuración y renderizador únicos para escritorio, móvil y PWA.
const navCss=expand('src/oken-nav.css');
const navJs=fs.readFileSync(path.join(root,'src/oken-nav.js'),'utf8').trim();
// Öken Enterprise Intelligence (16): ventas y cobros, resumen de empresa y Analítica avanzada.
const entCss=expand('src/oken-enterprise.css');
const entJs=fs.readFileSync(path.join(root,'src/oken-enterprise.js'),'utf8').trim();
// Grupo de demostración (solo ?edicion=demo): varias empresas ficticias con historial simulado.
const demoJs=fs.readFileSync(path.join(root,'src/oken-demo.js'),'utf8').trim();
// Öken 17 · Corporate Intelligence: motor financiero único (también usado por las pruebas en Node) y su interfaz.
const asEngJs=fs.readFileSync(path.join(root,'src/oken-assets-engine.js'),'utf8').trim();
const finJs=fs.readFileSync(path.join(root,'src/oken-finance.js'),'utf8').trim();
const axJs=fs.readFileSync(path.join(root,'src/oken-analytics.js'),'utf8').trim();
const axCss=expand('src/oken-analytics.css');
// Öken 18 · capa final del sistema de diseño (se inserta la última para unificar los módulos).
const sysCss=expand('src/oken-system.css');
const rfCss=expand('src/oken-refine.css');
const v20Css=expand('src/oken-v20.css');
const dkCss=expand('src/oken-desktop.css');
const bkCss=expand('src/oken-banks.css');
// Öken 22 · sistema de diseño oficial (cabecera en cápsula, carril de iconos, tarjetas bento): siempre la última capa.
const qCss=expand('src/oken-bento.css');
const bkJs=fs.readFileSync(path.join(root,'src/oken-banks.js'),'utf8').trim();
// Öken 22.3 · Marketing, Finanzas y Agenda en bento (solo presentación; reutiliza los cálculos existentes).
const pgJs=fs.readFileSync(path.join(root,'src/oken-pages.js'),'utf8').trim();
// Öken 22.13 · Punto de venta de escritorio (caja con arqueo, mostrador, cobro mixto y devoluciones) sobre el motor de ventas existente.
const posJs=fs.readFileSync(path.join(root,'src/oken-pos.js'),'utf8').trim();
const posCss=expand('src/oken-pos.css');
// Öken 22.16 · Kardex de inventario: libro auxiliar conciliado con los lotes.
const kxJs=fs.readFileSync(path.join(root,'src/oken-kardex.js'),'utf8').trim();
const kxCss=expand('src/oken-kardex.css');
// Öken 22.17 · Cuentas por cobrar: antigüedad de saldos por cliente.
const cxJs=fs.readFileSync(path.join(root,'src/oken-cxc.js'),'utf8').trim();
const cxCss=expand('src/oken-cxc.css');
// Öken 22.18 · Pulso del negocio en el Resumen de empresa.
const puJs=fs.readFileSync(path.join(root,'src/oken-pulso.js'),'utf8').trim();
const puCss=expand('src/oken-pulso.css');
// Öken 22.18 · Catálogo de productos en bento.
const caJs=fs.readFileSync(path.join(root,'src/oken-catalogo.js'),'utf8').trim();
const caCss=expand('src/oken-catalogo.css');
// Öken 22.19 · Metas de ventas.
const mtJs=fs.readFileSync(path.join(root,'src/oken-metas.js'),'utf8').trim();
const mtCss=expand('src/oken-metas.css');
// Öken 22.19 · Datos del comercio para los tickets.
const coJs=fs.readFileSync(path.join(root,'src/oken-comercio.js'),'utf8').trim();
// Öken 22.21 · Compras, Proveedores y Clientes (reposición, comparativo de costos, segmentos).
const ptJs=fs.readFileSync(path.join(root,'src/oken-patrimonio.js'),'utf8').trim();
const ptCss=expand('src/oken-patrimonio.css');
const reJs=fs.readFileSync(path.join(root,'src/oken-relaciones.js'),'utf8').trim();
const reCss=expand('src/oken-relaciones.css');
if(/<\/script/i.test(js+navJs+entJs+demoJs+finJs+axJs+bkJs+pgJs+posJs+kxJs+cxJs+puJs+caJs+mtJs+coJs+reJs+ptJs+asEngJs)||/<\/style/i.test(css+design+navCss+entCss+axCss+sysCss+rfCss+v20Css+dkCss+bkCss+qCss+posCss+kxCss+cxCss+puCss+caCss+mtCss+reCss+ptCss))throw new Error('Source must not contain closing script/style tags');
const block=`<!-- oken-core:start · generado por tools/build.cjs desde src/ -->\n<style id="oken-core-css">\n${css}\n</style>\n<style id="oken-design-css">\n${design}\n</style>\n<style id="oken-nav-css">\n${navCss}\n</style>\n<style id="oken-enterprise-css">\n${entCss}\n</style>\n<style id="oken-analytics-css">\n${axCss}\n</style>\n<style id="oken-system-css">\n${sysCss}\n</style>\n<style id="oken-refine-css">\n${rfCss}\n</style>\n<style id="oken-v20-css">\n${v20Css}\n</style>\n<style id="oken-desktop-css">\n${dkCss}\n</style>\n<style id="oken-banks-css">\n${bkCss}\n</style>\n<style id="oken-bento-css">\n${qCss}\n</style>\n<style id="oken-pos-css">\n${posCss}\n</style>\n<style id="oken-kardex-css">\n${kxCss}\n</style>\n<style id="oken-cxc-css">\n${cxCss}\n</style>\n<style id="oken-pulso-css">\n${puCss}\n</style>\n<style id="oken-catalogo-css">\n${caCss}\n</style>\n<style id="oken-metas-css">\n${mtCss}\n</style>\n<style id="oken-relaciones-css">\n${reCss}\n</style>\n<style id="oken-patrimonio-css">\n${ptCss}\n</style>\n<script id="oken-core-js">\n${js}\n</script>\n<script id="oken-enterprise-js">\n${entJs}\n</script>\n<script id="oken-assets-engine-js">\n${asEngJs}\n</script>\n<script id="oken-finance-js">\n${finJs}\n</script>\n<script id="oken-analytics-js">\n${axJs}\n</script>\n<script id="oken-banks-js">\n${bkJs}\n</script>\n<script id="oken-pages-js">\n${pgJs}\n</script>\n<script id="oken-pos-js">\n${posJs}\n</script>\n<script id="oken-kardex-js">\n${kxJs}\n</script>\n<script id="oken-cxc-js">\n${cxJs}\n</script>\n<script id="oken-pulso-js">\n${puJs}\n</script>\n<script id="oken-catalogo-js">\n${caJs}\n</script>\n<script id="oken-metas-js">\n${mtJs}\n</script>\n<script id="oken-comercio-js">\n${coJs}\n</script>\n<script id="oken-relaciones-js">\n${reJs}\n</script>\n<script id="oken-patrimonio-js">\n${ptJs}\n</script>\n<script id="oken-nav-js">\n${navJs}\n</script>\n<script id="oken-demo-js">\n${demoJs}\n</script>\n<!-- oken-core:end -->`;
const html=fs.readFileSync(file,'utf8');
const re=/<!-- oken-core:start[\s\S]*?<!-- oken-core:end -->/;
const next=re.test(html)?html.replace(re,()=>block):html.replace(/<\/body>/i,()=>block+'\n</body>');
if(process.argv.includes('--check')){if(next!==html){console.error('index.html no coincide con src/. Ejecuta: node tools/build.cjs');process.exit(1)}console.log('index.html actualizado');}
else{fs.writeFileSync(file,next);console.log('index.html generado ('+Buffer.byteLength(next)+' bytes)');}
