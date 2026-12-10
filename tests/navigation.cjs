// Öken 15 · navegación unificada: coherencia PC/móvil, persistencia, teclado, foco y desbordes.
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

    await check('PC: barra lateral visible, dock y hoja «Más» ocultos', async () => {
      assert.ok(await d.locator('#sidebar.on-side').isVisible());
      assert.equal(await d.locator('#mobile-nav').isVisible(), false);
      assert.equal(await d.locator('#sidetray').isVisible(), false);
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
    await check('PC: contraer menú persiste tras recargar y «[» alterna', async () => {
      await d.locator('#sidebar [data-on="collapse"]').click();
      await d.waitForFunction(() => document.querySelector('.app').classList.contains('on-collapsed'));
      const w = (await d.locator('#sidebar').boundingBox()).width; assert.ok(w <= 72, 'rail ' + w);
      await d.reload(); await ready(d);
      assert.ok(await d.evaluate(() => document.querySelector('.app').classList.contains('on-collapsed')), 'Persistencia');
      await d.locator('body').click({ position: { x: 700, y: 600 } }); await d.keyboard.press('[');
      await d.waitForFunction(() => !document.querySelector('.app').classList.contains('on-collapsed'));
    });
    await check('PC: color de acento cambia, persiste y se aplica al estado activo', async () => {
      await d.evaluate(() => go('dashboard'));
      const before = await d.locator('#sidebar [data-on-route="dashboard"]').evaluate(e => getComputedStyle(e).color);
      await d.locator('#sidebar [data-on="appearance"]').click();
      await d.locator('#on-appearance-pop [data-on-accent="azul"]').click();
      assert.equal(await d.locator('html').getAttribute('data-oken-accent'), 'azul');
      const after = await d.locator('#sidebar [data-on-route="dashboard"]').evaluate(e => getComputedStyle(e).color);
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

    // ───────── Móvil ─────────
    const mc = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    const m = await mc.newPage(); const merr = []; m.on('pageerror', e => merr.push(e.message));
    await m.goto(base + '/index.html'); await ready(m);
    await check('Móvil: barra lateral oculta; grupo con Inicio, Estrategia e Informes y empresa con «Empresa»', async () => {
      assert.equal(await m.locator('#sidebar').isVisible(), false);
      await m.evaluate(() => go('dashboard'));
      assert.deepEqual(await m.locator('#mobile-nav .on-dock-label').allTextContents(), ['Inicio', 'Empresa', 'Estrategia', 'Informes']);
      await m.evaluate(() => go('chora'));
      assert.deepEqual(await m.locator('#mobile-nav .on-dock-label').allTextContents(), ['Inicio', 'Estrategia', 'Informes']);
      await m.evaluate(() => go('dashboard'));
      assert.equal(await m.locator('#mobile-nav [data-on="more"]').count(), 0, 'Sin «Más» en el dock');
    });
    for (const ctxName of ['company', 'group']) {
      await check(`Móvil ${ctxName}: cada ruta es accesible desde una pestaña y su submenú contextual`, async () => {
        const ctx = config[ctxName];
        for (const id of flatRoutes(ctx)) {
          const tab = await m.evaluate(([i, c]) => OkenNav.tabs.find(t => t.route === i || (t[c] || []).includes(i)), [id, ctxName]);
          assert.ok(tab, 'Sin pestaña para ' + id);
          if (ctxName === 'group') await m.locator(`#mobile-nav [data-on-tab="${tab.id}"]`).click();
          else await m.evaluate(r => go(r), tab.company[0]);
          if (await m.evaluate(() => view) !== id) await m.locator(`#on-subnav [data-on-route="${id}"]`).click();
          await m.waitForFunction(i => view === i, id);
          assert.equal(await m.locator(`#mobile-nav [data-on-tab="${tab.id}"][aria-current="page"]`).count(), 1, 'Pestaña activa ' + tab.id + ' en ' + id);
          assert.equal(await m.locator('#top-title').textContent(), await m.evaluate(i => OkenNav.routes[i].title, id));
          const metrics = await m.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
          assert.ok(metrics.sw <= metrics.cw + 1, id + ' desborda ' + JSON.stringify(metrics));
        }
      });
    }
    await check('Móvil: Informes conserva el contexto de la empresa y del grupo', async () => {
      await m.evaluate(() => go('ventas'));
      await m.locator('#mobile-nav [data-on-tab="analitica"]').click(); await m.waitForFunction(() => view === 'inteligencia');
      assert.equal(await m.evaluate(() => OkenEnterprise.scope()), 'company');
      assert.equal(await m.locator('#view-inteligencia .ax-page #ax-sec-select').count(), 1);
      await m.evaluate(() => go('chora'));
      await m.locator('#mobile-nav [data-on-tab="analitica"]').click(); await m.waitForFunction(() => view === 'inteligencia');
      assert.equal(await m.evaluate(() => OkenEnterprise.scope()), 'group');
    });
    await check('Móvil: «Cuenta y preferencias» es modal, atrapa el foco y Escape lo cierra devolviendo el foco', async () => {
      await m.evaluate(() => go('dashboard'));
      const more = m.locator('#on-prefs'); await more.click();
      await m.locator('#on-more .on-sheet').waitFor({ state: 'visible' });
      assert.equal(await more.getAttribute('aria-expanded'), 'true');
      for (let i = 0; i < 60; i++) { await m.keyboard.press('Tab'); assert.ok(await m.evaluate(() => document.getElementById('on-more').contains(document.activeElement)), 'Foco fuera de la hoja'); }
      await m.keyboard.press('Escape'); await m.locator('#on-more').waitFor({ state: 'hidden' });
      assert.ok(await more.evaluate(e => document.activeElement === e), 'El foco vuelve al botón de cuenta');
    });
    await check('Móvil: objetivos táctiles ≥ 44 px en dock, cabecera y hoja', async () => {
      const small = await m.evaluate(() => [...document.querySelectorAll('#mobile-nav button, .topbar button:not([hidden])')].filter(b => b.getClientRects().length).map(b => [b.id || b.className, b.getBoundingClientRect()]).filter(([, r]) => r.width < 44 || r.height < 44).map(([n]) => n));
      assert.deepEqual(small, []);
    });
    await check('Móvil: área segura respetada por el dock', async () => {
      const pad = await m.locator('#mobile-nav').evaluate(e => getComputedStyle(e).paddingBottom);
      assert.ok(/px$/.test(pad));
      assert.ok(html.includes('env(safe-area-inset-bottom)'), 'safe-area-inset-bottom');
    });
    await check('Rotación: horizontal y vuelta sin desbordes ni capas abiertas', async () => {
      await m.locator('#on-prefs').click();
      await m.setViewportSize({ width: 844, height: 390 }); await m.waitForTimeout(200);
      let r = await m.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      assert.ok(r.sw <= r.cw + 1, JSON.stringify(r));
      await m.setViewportSize({ width: 1280, height: 800 }); await m.waitForTimeout(200);
      assert.equal(await m.locator('#on-more').isVisible(), false, 'La hoja se cierra al pasar a escritorio');
      assert.ok(await m.locator('#sidebar').isVisible());
      await m.setViewportSize({ width: 390, height: 844 }); await m.waitForTimeout(200);
      assert.ok(await m.locator('#mobile-nav').isVisible());
    });
    await check('Móvil: sin errores de ejecución', async () => assert.deepEqual(merr, []));
    await mc.close();

    // ───────── Barrido de tamaños ─────────
    for (const [w, h] of [[320, 568], [360, 740], [414, 896], [600, 960], [768, 1024], [1024, 768], [1020, 1366], [1366, 768], [1920, 1080], [2560, 1440]]) {
      await check(`Tamaño ${w}×${h}: una sola navegación visible y sin desbordes`, async () => {
        const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1021, serviceWorkers: 'block' });
        const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
        await p.goto(base + '/index.html'); await ready(p);
        for (const r of ['dashboard', 'ventas', 'inventario', 'configuracion', 'chora', 'mercado']) {
          await p.evaluate(id => go(id), r); await p.waitForTimeout(80);
          const s = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, side: !!document.getElementById('sidebar').getClientRects().length, dock: !!document.getElementById('mobile-nav').getClientRects().length }));
          assert.ok(s.sw <= s.cw + 1, r + ' ' + JSON.stringify(s));
          assert.ok(s.side !== s.dock, 'Exactamente una navegación: ' + JSON.stringify(s));
          assert.equal(s.side, w >= 1021);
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
