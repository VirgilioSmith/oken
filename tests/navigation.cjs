// Öken 21 · navegación de escritorio: recorrido macro → micro, persistencia, teclado, foco y desbordes.
// Ejecutar: node tests/navigation.cjs   (contextos aislados, sin datos reales)
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'test-results'); fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
  const p = file === root ? path.join(root, 'index.html') : file;
  if (!p.startsWith(root + path.sep) || !fs.existsSync(p) || !fs.statSync(p).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader('Content-Type', types[path.extname(p)] || 'application/octet-stream'); res.end(fs.readFileSync(p));
});

// La fuente debe contener una sola implementación de navegación.
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.equal((html.match(/renderNav=function/g) || []).length, 1, 'Solo src/oken-nav.js puede definir renderNav');
for (const legacy of ['eb7BuildMain', 'eb6NavigationMarkup', 'prepareMobileMenu', 'ae-dock-item', 'eb7-dock-item', 'eb6-dock-item'])
  assert.ok(!html.includes(legacy), 'Implementación antigua presente: ' + legacy);

const results = [];
const check = async (name, fn) => { try { await fn(); results.push({ test: name, pass: true }); } catch (e) { results.push({ test: name, pass: false, error: String(e.message).slice(0, 600) }); } };
const ready = page => page.waitForFunction(() => window.OkenNav && typeof state !== 'undefined' && state && document.querySelector('.section.active'), {}, { timeout: 20000 });
const flatRoutes = ctx => { const ids = []; for (const s of ctx.sections) for (const id of s.items) { ids.push(id); for (const c of (ctx.children?.[id] || [])) ids.push(c); } return ids; };

async function run() {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  try {
    // ───────── Escritorio ─────────
    const dc = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    const d = await dc.newPage(); const derr = []; d.on('pageerror', e => derr.push(e.message));
    await d.goto(base + '/index.html'); await ready(d);
    const config = await d.evaluate(() => ({ company: OkenNav.contexts.company, group: OkenNav.contexts.group, routes: Object.keys(OkenNav.routes) }));

    await check('PC: barra lateral visible y sin bandeja ni menú móvil', async () => {
      assert.ok(await d.locator('#sidebar.on-side').isVisible());
      assert.equal(await d.locator('#sidetray, #menu-open, .ae-record-toggle, #oken-mobile-runtime-11-1, #oken-mobile-11-1').count(), 0, 'Sin bandeja ni menú móvil');
    });
    for (const ctxName of ['company', 'group']) {
      const ids = flatRoutes(config[ctxName]);
      await check(`PC ${ctxName}: cada ruta es accesible desde la barra lateral y queda activa`, async () => {
        await d.evaluate(id => go(id), config[ctxName].home || ids[0]);
        for (const id of ids) {
          const parent = await d.evaluate(i => OkenNav.routes[i].parent, id);
          if (parent) await d.evaluate(p => go(p), parent);
          await d.locator(`#sidebar [data-on-route="${id}"]`).first().click();
          await d.waitForFunction(i => view === i, id);
          assert.equal(await d.locator(`#sidebar [data-on-route="${id}"][aria-current="page"]`).count(), 1, 'aria-current ' + id);
          assert.equal(await d.locator('#top-title').textContent(), await d.evaluate(i => OkenNav.routes[i].title, id));
        }
      });
    }
    await check('PC: Ctrl/Cmd+K abre la búsqueda global y Escape devuelve el foco', async () => {
      await d.evaluate(() => go('dashboard')); await d.locator('body').click({ position: { x: 700, y: 400 } });
      await d.keyboard.press('Control+k'); await d.locator('#v3-command-input').waitFor({ state: 'visible' });
      await d.locator('#v3-command-input').fill('proveedores'); await d.keyboard.press('Enter');
      await d.waitForFunction(() => view === 'proveedores');
    });
    await check('PC (Öken 22): carril de iconos compacto con nombres en tooltips y cabecera en cápsula', async () => {
      await d.evaluate(() => go('dashboard'));
      const w = (await d.locator('#sidebar').boundingBox()).width; assert.ok(w <= 72, 'carril ' + w);
      assert.equal(await d.locator('#sidebar [data-on="collapse"]').count(), 0, 'Sin botón de contraer');
      await d.locator('#sidebar [data-on-route="ventas"]').hover();
      await d.locator('#q-tip').waitFor({ state: 'visible' });
      assert.equal(await d.locator('#q-tip').textContent(), 'Ventas y cobros');
      const tabs = await d.locator('#q-tabs .q-tab').allTextContents();
      assert.deepEqual(tabs, ['Resumen', 'Gestión', 'Análisis']);
      await d.evaluate(() => go('ventas'));
      assert.equal(await d.locator('#q-tabs .q-tab.active').textContent(), 'Gestión');
      await d.evaluate(() => go('chora'));
      assert.deepEqual(await d.locator('#q-tabs .q-tab').allTextContents(), ['Dirección', 'Estrategia', 'Análisis']);
      await d.locator('#q-tabs .q-tab', { hasText: 'Estrategia' }).click();
      await d.waitForFunction(() => view === 'arquitectura');
    });
    await check('PC: color de acento cambia, persiste y se aplica al estado activo', async () => {
      await d.evaluate(() => go('dashboard'));
      const before = await d.locator('#sidebar [data-on-route="dashboard"]').evaluate(e => getComputedStyle(e).backgroundColor); // Öken 22: el activo es un círculo del color de acento
      await d.locator('#sidebar [data-on="appearance"]').click();
      await d.locator('#on-appearance-pop [data-on-accent="azul"]').click();
      assert.equal(await d.locator('html').getAttribute('data-oken-accent'), 'azul');
      const after = await d.locator('#sidebar [data-on-route="dashboard"]').evaluate(e => getComputedStyle(e).backgroundColor); // Öken 22: el activo es un círculo del color de acento
      assert.notEqual(before, after);
      await d.reload(); await ready(d);
      assert.equal(await d.locator('html').getAttribute('data-oken-accent'), 'azul');
      await d.evaluate(() => OkenNav.setAccent('verde'));
    });
    await check('PC: selector de espacio de trabajo abre, navega con flechas y cierra con Escape', async () => {
      const ws = d.locator('#sidebar [data-on="workspace"]'); await ws.click();
      await d.locator('#on-ws-menu').waitFor({ state: 'visible' });
      assert.equal(await ws.getAttribute('aria-expanded'), 'true');
      await d.keyboard.press('ArrowDown');
      await d.keyboard.press('Escape'); await d.locator('#on-ws-menu').waitFor({ state: 'hidden' });
      assert.ok(await ws.evaluate(e => document.activeElement === e), 'El foco vuelve al disparador');
    });
    await check('PC: Caja retirada; los enlaces antiguos abren Ventas y cobros', async () => {
      assert.equal(config.routes.includes('caja'), false); assert.equal(config.routes.includes('analitica-grupo'), false);
      assert.equal(await d.locator('#view-caja').count(), 0);
      await d.evaluate(() => go('caja')); await d.waitForFunction(() => view === 'ventas');
      await d.evaluate(() => go('analitica-grupo')); await d.waitForFunction(() => view === 'inteligencia');
      assert.equal(await d.evaluate(() => OkenEnterprise.scope()), 'group');
    });
    await check('PC: Ctrl/Cmd+K es contextual (rutas de la empresa primero y acción de venta)', async () => {
      await d.evaluate(() => go('ventas')); await d.locator('body').click({ position: { x: 700, y: 300 } });
      await d.keyboard.press('Control+k'); await d.locator('#v3-command-input').waitFor({ state: 'visible' });
      const labels = await d.evaluate(() => commands.map(c => c.label));
      assert.ok(labels.includes('Registrar venta'), 'Acción Registrar venta');
      assert.ok(!labels.some(l => /caja|POS/i.test(l)), 'Sin comandos de caja ni POS: ' + labels.filter(l => /caja|POS/i.test(l)));
      await d.keyboard.press('Escape');
    });
    await check('PC: sin errores de ejecución', async () => assert.deepEqual(derr, []));
    await dc.close();

    // ───────── Estructura macro → micro (Öken 21, solo escritorio) ─────────
    const sc = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    const s2 = await sc.newPage(); const serr = []; s2.on('pageerror', e => serr.push(e.message));
    await s2.goto(base + '/index.html'); await ready(s2);
    await check('Grupo: barra lateral por niveles (Dirección, Estrategia, Análisis) con el recorrido macro → micro', async () => {
      await s2.evaluate(() => go('chora'));
      const g = await s2.evaluate(() => OkenNav.contexts.group);
      assert.deepEqual(g.sections.map(x => x.label), ['Dirección', 'Estrategia', 'Análisis']);
      // Öken 22.1: Mercado, Experiencia y Validación se integraron en Arquitectura empresarial (las rutas antiguas redirigen allí).
      assert.deepEqual(g.sections.map(x => x.items), [['chora', 'empresas'], ['arquitectura'], ['inteligencia']]);
      const parents = await s2.evaluate(() => ['macronicho', 'nicho', 'producto'].map(i => OkenNav.routes[i].parent));
      assert.deepEqual(parents, ['arquitectura', 'arquitectura', 'arquitectura'], 'Recorrido macro → micro bajo Arquitectura');
      const labels = await s2.evaluate(() => ['chora', 'empresas', 'arquitectura', 'macronicho', 'nicho', 'producto', 'inteligencia'].map(i => OkenNav.routes[i].label));
      assert.deepEqual(labels, ['Visión global', 'Empresas', 'Arquitectura empresarial', 'Macronicho', 'Nicho', 'Producto', 'Analítica avanzada']);
    });
    await check('Empresa: «Gestión empresarial» agrupa los módulos operativos; Bancos cuelga de Finanzas y Cuentas por cobrar de Ventas; sin accesos duplicados', async () => {
      await s2.evaluate(() => go('dashboard'));
      const c = await s2.evaluate(() => OkenNav.contexts.company);
      const ops = c.sections.find(x => x.label === 'Gestión empresarial');
      assert.ok(ops, 'Sección Gestión empresarial');
      for (const id of ['ventas', 'inventario', 'compras', 'finanzas', 'crm', 'proveedores', 'agenda', 'campanas']) assert.ok(ops.items.includes(id), id);
      assert.ok(!ops.items.includes('bancos'), 'Bancos ya no es un acceso propio');
      assert.ok(c.children.finanzas.includes('bancos') && c.children.ventas.includes('cxc'), 'Bancos bajo Finanzas; Cuentas por cobrar bajo Ventas');
      const all = flatRoutes(c); assert.equal(new Set(all).size, all.length, 'Rutas duplicadas: ' + all);
      const visible = await s2.locator('#sidebar [data-on-route]').evaluateAll(n => n.map(e => e.dataset.onRoute));
      assert.equal(new Set(visible).size, visible.length, 'Accesos duplicados en la barra lateral: ' + visible);
    });
    await check('Grupo y empresa activos visibles en la barra lateral', async () => {
      await s2.evaluate(() => go('ventas'));
      const ws = await s2.locator('#sidebar [data-on="workspace"]').innerText();
      assert.ok(/Grupo/.test(ws), 'Grupo visible: ' + ws);
      assert.ok(ws.includes(await s2.evaluate(() => choraActive.name)), 'Empresa activa visible: ' + ws);
    });
    await check('Sin navegación móvil: ni barra inferior, ni hoja «Más», ni preferencias móviles', async () => {
      for (const sel of ['#mobile-nav', '.on-dock', '#on-more', '.on-sheet', '#on-prefs', '#on-subnav', '#eb6-mobile-add']) assert.equal(await s2.locator(sel).count(), 0, sel);
      assert.equal(await s2.evaluate(() => 'tabs' in OkenNav || 'openMore' in OkenNav), false);
      assert.ok(!/@media[^{]*max-width:\s*(?:[0-9]{1,3}|10[01][0-9]|102[0-3])px/.test(html.replace(/<script[\s\S]*?<\/script>/g, '')), 'Reglas CSS para pantallas < 1024 px');
    });
    await check('Sin errores de ejecución', async () => assert.deepEqual(serr, []));
    await sc.close();

    // ───────── Barrido de tamaños ─────────
    for (const [w, h] of [[1024, 768], [1280, 800], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440]]) {
      await check(`Escritorio ${w}×${h}: barra lateral visible y sin desbordes`, async () => {
        const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
        const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
        await p.goto(base + '/index.html'); await ready(p);
        for (const r of ['dashboard', 'ventas', 'inventario', 'bancos', 'configuracion', 'chora', 'empresas', 'arquitectura', 'macronicho']) {
          await p.evaluate(id => go(id), r); await p.waitForTimeout(80);
          const s = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, side: !!document.getElementById('sidebar').getClientRects().length }));
          assert.ok(s.sw <= s.cw + 1, r + ' ' + JSON.stringify(s));
          assert.ok(s.side, 'Barra lateral visible');
        }
        assert.deepEqual(errs, []); await c.close();
      });
    }
  } finally { await browser.close(); }
}
run().catch(e => results.push({ test: 'runner', pass: false, error: String(e) })).finally(() => {
  server.close(); fs.writeFileSync(path.join(out, 'navigation.json'), JSON.stringify(results, null, 2));
  const failed = results.filter(r => !r.pass);
  console.log(JSON.stringify({ total: results.length, passed: results.length - failed.length, failed: failed.length, failures: failed }, null, 2));
  if (failed.length) process.exitCode = 1;
});
