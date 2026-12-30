/* Todo icono escrito en el código tiene que estar en vendor/lucide-oken.min.js. */
const fs=require('fs'),path=require('path'),raiz=path.join(__dirname,'..');
const {icons}=require('../vendor/lucide-oken.min.js');
const archivos=['index.html','entrar.html',...['js','nube','inteligencia'].flatMap(d=>fs.readdirSync(path.join(raiz,d)).filter(f=>f.endsWith('.js')).map(f=>d+'/'+f))];
const clave=s=>s.split('-').map(x=>x[0].toUpperCase()+x.slice(1)).join('');
const faltan=new Set();let vistos=0;
for(const f of archivos)for(const m of fs.readFileSync(path.join(raiz,f),'utf8').matchAll(/(?:data-lucide=\\?["']?|\bicon(?:o)?\s*:\s*['"])([a-z][a-z0-9]*(?:-[a-z0-9]+)*)(?=[\\"'\s>])/g)){vistos++;if(!icons[clave(m[1])])faltan.add(f+': '+m[1]);}
if(faltan.size||vistos<100){console.error('FALLA iconos',vistos,[...faltan]);process.exit(1);}
console.log('PASS iconos: '+vistos+' usos, '+Object.keys(icons).length+' iconos incluidos');
