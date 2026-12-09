// Öken 12 · pruebas funcionales, financieras, de integridad, sincronización local y continuidad offline.
// Ejecutar: node tests/oken-core.cjs   (usa contextos aislados con datos sintéticos)
const { chromium, firefox, webkit } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'test-results'); fs.mkdirSync(out, { recursive: true });

// 0 · Estructura y marca
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
require('node:child_process').execFileSync(process.execPath, [path.join(root, 'tools/build.cjs'), '--check'], { stdio: 'inherit' });
for (const f of fs.readdirSync(root).filter(f => /\.(html|webmanifest|js|txt|md)$/.test(f))) {
  assert.ok(!/\bOket\b/.test(fs.readFileSync(path.join(root, f), 'utf8').replaceAll("['Oken','Oket']", '')), 'Marca obsoleta «Oket» visible en ' + f);
}
assert.ok(html.includes('"databaseReal": "elBienERP"'), 'La clave histórica de la base real debe conservarse');
assert.ok(html.includes('"databaseDemo": "elBienERP_DEMO_60"'), 'La clave histórica de la base DEMO debe conservarse');

const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
  const p = file === root ? path.join(root, 'index.html') : file;
  if (!p.startsWith(root + path.sep) || !fs.existsSync(p) || !fs.statSync(p).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader('Content-Type', types[path.extname(p)] || 'application/octet-stream'); res.end(fs.readFileSync(p));
});
const kind = process.env.BROWSER || 'chromium';
const engine = ({ chromium, firefox, webkit, edge: chromium })[kind];
const results = [];
const ready = page => page.waitForFunction(() => typeof state !== 'undefined' && state && document.querySelector('.section.active') && typeof OkenCore !== 'undefined', {}, { timeout: 20000 });
const fill = (page, values) => page.evaluate(values => { for (const [id, v] of Object.entries(values)) { const el = document.getElementById(id); if (!el) throw new Error('Campo ausente ' + id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } }, values);
const submit = (page, selector) => page.evaluate(sel => document.querySelector(sel).requestSubmit(), selector);
const idle = page => page.waitForFunction(() => !commitBusy && !document.querySelector('#modal-back.open'), {}, { timeout: 10000 });
const toastText = page => page.locator('#toast').textContent();

async function run() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await engine.launch(kind === 'edge' ? { channel: 'msedge' } : {});
  const check = async (name, fn) => { try { await fn(); results.push({ test: name, pass: true }); } catch (e) { results.push({ test: name, pass: false, error: String(e.stack || e.message).slice(0, 900) }); } };
  try {
    // 1 · Flujo financiero completo en la edición real
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + '/index.html'); await ready(page);
    const yesterday = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 1); return isoDate(d.getFullYear(), d.getMonth(), d.getDate()); });

    await check('alta de producto', async () => {
      await page.evaluate(() => formProduct());
      await fill(page, { 'p-name': 'Café prueba 454 g', 'p-sku': 'T-001', 'p-niche': 'Cafetería', 'p-group': 'Bebidas', 'p-category': 'Café', 'p-price': '199.99', 'p-cost': '100', 'p-discount': '10', 'p-min': '2', 'p-initial': '0' });
      await submit(page, '[data-form="product"]'); await idle(page);
      assert.equal(await page.evaluate(() => state.catalogo.length), 1);
    });
    await check('proveedor con ficha y sugerencia en recepción', async () => {
      await page.evaluate(() => go('proveedores'));
      await page.click('#view-proveedores [data-ok="supplier-edit"]');
      await fill(page, { 'ok-sup-name': 'Tostadores Prueba', 'ok-sup-lead': '5' });
      await submit(page, '[data-ok-form="supplier"]'); await idle(page);
      assert.equal(await page.evaluate(() => state.proveedores.length), 1);
      await page.evaluate(() => formPurchase());
      assert.equal(await page.locator('#ok-supplier-list option').count(), 1);
      await page.evaluate(() => closeModal());
    });
    const receive = async (date, qty, cost) => {
      await page.evaluate(() => formPurchase());
      await fill(page, { 'buy-date': date, 'buy-provider': 'Tostadores Prueba', 'buy-product': await page.evaluate(() => state.catalogo[0].id), 'buy-qty': String(qty), 'buy-cost': String(cost) });
      await page.click('[data-action="add-purchase-item"]');
      await submit(page, '[data-form="purchase"]'); await idle(page);
    };
    await check('recepción de dos lotes FIFO', async () => {
      await receive(yesterday, 5, 100.10); await receive(await page.evaluate(() => today()), 5, 120.33);
      assert.equal(await page.evaluate(() => stock(state.catalogo[0].id)), 10);
    });
    await check('apertura de caja', async () => {
      await page.evaluate(() => go('caja'));
      await page.click('#ok-cash-panel [data-ok="open-session"]');
      await fill(page, { 'ok-fund': '1000', 'ok-operator': 'Cajera de prueba' });
      await submit(page, '[data-ok-form="open-session"]'); await idle(page);
      const s = await page.evaluate(() => state.cajaSesiones);
      assert.equal(s.length, 1); assert.equal(s[0].estado, 'Abierta'); assert.equal(s[0].fondo, 1000);
      await page.click('#ok-cash-panel [data-ok="open-session"]').catch(() => {});
    });
    let saleId;
    await check('venta POS con FIFO exacto, hora y sesión', async () => {
      await page.evaluate(() => go('ventas'));
      await page.locator('.ok-session-chip.open').waitFor();
      await page.evaluate(() => { posAppend(state.catalogo[0].id, 7); });
      if (!(await page.locator('[data-form="sale"]').count())) await page.evaluate(() => formSale());
      await fill(page, { 's-paymethod': 'Efectivo' });
      await submit(page, '[data-form="sale"]'); await page.waitForFunction(() => state.ventas.length === 1 && !commitBusy);
      const v = await page.evaluate(() => state.ventas[0]); saleId = v.id;
      assert.equal(v.total, 1399.93); assert.equal(v.costo_fifo, 741.16); assert.equal(v.cobrado, 1399.93);
      assert.ok(v.ts && v.cajaSesionId, 'La venta debe guardar hora y sesión');
      assert.equal(v.pagos[0].cajaSesionId, v.cajaSesionId);
      assert.equal(await page.evaluate(() => stock(state.catalogo[0].id)), 3);
    });
    await check('devolución parcial repone lotes originales y reembolsa', async () => {
      await page.evaluate(id => viewSale(id), saleId);
      await page.click('[data-ok="return"]');
      await page.locator('[data-ok-ret="0"]').fill('3');
      await fill(page, { 'ok-ret-method': 'Efectivo', 'ok-ret-reason': 'Empaque dañado' });
      assert.equal(await page.locator('#ok-ret-value').textContent(), 'RD$ 599.97');
      await submit(page, '[data-ok-form="return"]'); await idle(page);
      const v = await page.evaluate(id => state.ventas.find(x => x.id === id), saleId);
      assert.equal(v.total, 799.96); assert.equal(v.cobrado, 799.96); assert.equal(v.costo_fifo, 400.40);
      assert.equal(v.detalle[0].cantidad, 4); assert.equal(v.detalle[0].devuelto, 3);
      assert.equal(v.pagos.reduce((a, p) => a + Math.round(p.monto * 100), 0), 79996);
      assert.equal(v.estado, 'Pagada'); assert.equal(v.devoluciones.length, 1);
      const lots = await page.evaluate(() => state.compras.sort(byDate).map(c => c.cantidad_restante));
      assert.deepEqual(lots, [1, 5], 'Debe reponerse primero el último lote consumido');
    });
    await check('movimiento de efectivo y cierre cuadrado', async () => {
      await page.evaluate(() => go('caja'));
      await page.click('#ok-cash-panel [data-ok="cash-move"]');
      await fill(page, { 'ok-move-type': 'Retiro', 'ok-move-amount': '200', 'ok-move-reason': 'Depósito bancario' });
      await submit(page, '[data-ok-form="cash-move"]'); await idle(page);
      const expected = await page.evaluate(() => OkenCore.sessionSummary(state.cajaSesiones[0]).expected);
      assert.equal(expected, 159996, 'Esperado = 1000 + 1399.93 − 599.97 − 200');
      await page.click('#ok-cash-panel [data-ok="close-session"]');
      await fill(page, { 'ok-counted': '1599.90' });
      assert.match(await page.locator('#ok-diff').textContent(), /faltante/);
      await submit(page, '[data-ok-form="close-session"]');
      assert.match(await toastText(page), /Explica la diferencia/);
      await fill(page, { 'ok-counted': '1599.96' });
      assert.match(await page.locator('#ok-diff').textContent(), /cuadrada/);
      await submit(page, '[data-ok-form="close-session"]'); await idle(page);
      const s = await page.evaluate(() => state.cajaSesiones[0]);
      assert.equal(s.estado, 'Cerrada'); assert.equal(s.diferencia, 0); assert.equal(s.esperado, 1599.96);
    });
    await check('precisión monetaria con decimales binarios', async () => {
      await page.evaluate(() => { state.catalogo[0].precio = 0.1; go('ventas'); posAppend(state.catalogo[0].id, 3); });
      if (!(await page.locator('[data-form="sale"]').count())) await page.evaluate(() => formSale());
      await submit(page, '[data-form="sale"]'); await page.waitForFunction(() => state.ventas.length === 2 && !commitBusy);
      const v = await page.evaluate(() => state.ventas[1]);
      assert.equal(v.total, 0.3, '3 × 0.10 debe ser exactamente 0.30'); assert.equal(v.detalle[0].neto, 0.3);
      assert.equal(await page.evaluate(() => OkenCore.C(0.1 + 0.2)), 30);
    });
    await check('ITBIS incluido se desglosa sin alterar el total', async () => {
      await page.evaluate(() => go('integridad'));
      await page.locator('#ok-tax-on').check();
      await fill(page, { 'ok-tax-rate': '18' });
      await submit(page, '[data-ok-form="tax"]'); await idle(page);
      await page.evaluate(() => { state.catalogo[0].precio = 118; });
      await page.evaluate(() => { go('ventas'); posAppend(state.catalogo[0].id, 1, 118); });
      if (!(await page.locator('[data-form="sale"]').count())) await page.evaluate(() => formSale());
      const before = await page.evaluate(() => state.ventas.length);
      await submit(page, '[data-form="sale"]'); await page.waitForFunction(n => state.ventas.length === n + 1 && !commitBusy, before);
      const v = await page.evaluate(() => state.ventas.at(-1));
      assert.equal(v.total, 118); assert.deepEqual([v.impuestos.base, v.impuestos.itbis], [100, 18]);
    });
    await check('integridad: todos los controles correctos', async () => {
      const bad = await page.evaluate(() => OkenCore.integrity().filter(c => !c.ok).map(c => [c.key, c.issues]));
      assert.deepEqual(bad, []);
      await page.evaluate(() => go('integridad'));
      await page.locator('#view-integridad .ok-check.pass').first().waitFor();
      assert.equal(await page.locator('#view-integridad .ok-check.fail').count(), 0);
    });
    await check('integridad detecta una alteración monetaria', async () => {
      const found = await page.evaluate(() => { const v = state.ventas[0], keep = v.total; v.total = keep + 0.01; const r = OkenCore.integrity().find(c => c.key === 'totals'); v.total = keep; return r.issues.length; });
      assert.equal(found, 1);
    });
    await check('copia automática diaria y restauración con vista previa', async () => {
      await page.waitForFunction(async () => (await OkenCore.listSnapshots()).length === 1, {}, { timeout: 8000, polling: 500 });
      await page.evaluate(() => go('integridad'));
      await page.locator('[data-ok="snap-restore"]').first().click();
      await page.locator('#modal-back.open [data-action="confirm-import"]').waitFor();
      await page.evaluate(() => closeModal());
    });
    await check('persistencia tras recarga', async () => {
      const before = await page.evaluate(() => JSON.stringify({ v: state.ventas.map(x => [x.id, x.total]), s: state.cajaSesiones.length, p: state.proveedores.length }));
      await page.reload(); await ready(page);
      assert.equal(await page.evaluate(() => JSON.stringify({ v: state.ventas.map(x => [x.id, x.total]), s: state.cajaSesiones.length, p: state.proveedores.length })), before);
    });
    await check('sin errores de ejecución', async () => assert.deepEqual(errors, []));
    await ctx.close();

    // 2 · Intelligence y Estratega con datos de demostración aislados
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const c2 = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 768, serviceWorkers: 'block' });
      const p2 = await c2.newPage(); const e2 = []; p2.on('pageerror', e => e2.push(e.message));
      await check(`demo ${w}: edición separada de la real`, async () => {
        await p2.goto(base + '/oken_Business_Ecosistema_11_0_DEMO.html'); await p2.waitForURL(/edicion=demo/); await ready(p2);
        assert.equal(await p2.title(), 'Öken · Demostración');
        assert.equal(await p2.evaluate(() => DBNAME), 'elBienERP_DEMO_60');
      });
      await check(`demo ${w}: generar datos coherentes`, async () => {
        await p2.evaluate(() => go('intelligence'));
        await p2.click('[data-ok="demo-seed"]'); await p2.waitForFunction(() => state.ventas.length > 100 && !commitBusy, {}, { timeout: 30000 });
        assert.deepEqual(await p2.evaluate(() => OkenCore.integrity().filter(c => !c.ok).map(c => c.key)), []);
      });
      await check(`intelligence ${w}: hallazgos con naturaleza del dato`, async () => {
        await p2.evaluate(() => go('intelligence')); await p2.locator('.ok-finding').first().waitFor();
        const f = await p2.evaluate(() => OkenCore.findings());
        const areas = new Set(f.map(x => x.area));
        for (const a of ['Rentabilidad', 'Tendencias', 'Horarios', 'Clientes', 'Inventario', 'Anomalías', 'Proyecciones']) assert.ok(areas.has(a), 'Falta área ' + a);
        assert.ok(f.every(x => ['real', 'estimate', 'hypothesis'].includes(x.nature) && x.evidence.length));
        assert.equal(await p2.locator('.ok-finding').count(), f.length);
        await p2.locator('[data-ok="intel-area"][data-area="Inventario"]').click();
        assert.equal(await p2.locator('.ok-finding').count(), f.filter(x => x.area === 'Inventario').length);
        const m = await p2.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
        assert.ok(m.sw <= m.cw + 2, 'Desbordamiento horizontal');
        await p2.screenshot({ path: path.join(out, `oken12-${kind}-${w}-intelligence.png`) });
      });
      await check(`estratega ${w}: nueve campos, adopción y seguimiento`, async () => {
        await p2.evaluate(() => go('estratega')); await p2.locator('.ok-strategy').first().waitFor();
        const labels = await p2.locator('.ok-strategy').first().locator('dt').allTextContents();
        assert.deepEqual(labels.map(x => x.trim().toLowerCase()), ['situación detectada', 'oportunidad', 'evidencia', 'acción recomendada', 'impacto potencial', 'prioridad', 'momento oportuno', 'alternativas', 'seguimiento']);
        const count = await p2.locator('.ok-strategy').count();
        await p2.locator('.ok-strategy').first().locator('[data-ok="adopt"]').click(); await idle(p2);
        assert.equal(await p2.locator('.ok-strategy').count(), count - 1);
        assert.equal(await p2.evaluate(() => state.estrategias.filter(e => e.estado === 'En curso').length), 1);
        await p2.locator('text=Estrategias en curso').waitFor();
        await fill(p2, { 'ok-sim-price': '5', 'ok-sim-units': '-3' });
        await p2.locator('#ok-sim-out .ok-nature.hypothesis').first().waitFor();
        const m = await p2.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
        assert.ok(m.sw <= m.cw + 2, 'Desbordamiento horizontal');
        await p2.screenshot({ path: path.join(out, `oken12-${kind}-${w}-estratega.png`) });
      });
      await check(`proveedores e integridad ${w}: sin desbordes`, async () => {
        for (const r of ['proveedores', 'integridad', 'caja', 'ventas']) {
          await p2.evaluate(r => go(r), r); await p2.waitForTimeout(250);
          const m = await p2.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, err: document.querySelector('.section.active').textContent.includes('Error de visualización') }));
          assert.ok(m.sw <= m.cw + 2 && !m.err, r + ' ' + JSON.stringify(m));
        }
      });
      await check(`diseño Öken 13 ${w}: una cabecera, ruta y superficies planas`, async () => {
        await p2.evaluate(() => go('inventario')); await p2.waitForTimeout(250);
        const d = await p2.evaluate(() => ({
          context: getComputedStyle(document.getElementById('eb-contextbar') || document.body).display,
          hasContext: !!document.getElementById('eb-contextbar'),
          crumb: document.querySelector('.topbar .topbrand .eyebrow')?.textContent,
          title: document.getElementById('top-title')?.textContent,
          gradients: [...document.querySelectorAll('.section.active *')].filter(e => e.getClientRects().length && /gradient/.test(getComputedStyle(e).backgroundImage) && e.getBoundingClientRect().width > 120).length,
          side: document.getElementById('sidebar').getBoundingClientRect().toJSON()
        }));
        if (d.hasContext) assert.equal(d.context, 'none', 'La barra de contexto duplicada debe ocultarse');
        assert.equal(d.crumb, 'Mercancía'); assert.equal(d.title, 'Inventario y Kardex');
        assert.equal(d.gradients, 0, 'Sin bloques con degradado');
        if (w > 1020) assert.ok(d.side.x === 0 && d.side.y === 0 && Math.abs(d.side.height - h) < 2, 'Menú lateral fijo a toda altura');
      });
      for (const theme of ['light', 'dark', 'black']) await check(`accesibilidad WCAG 2.2 AA ${w} · tema ${theme}: cero infracciones`, async () => {
        await p2.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        await p2.evaluate(t => { const s = document.querySelector('.oken-appearance select'); s.value = t; s.dispatchEvent(new Event('change', { bubbles: true })); }, theme);
        const found = [];
        for (const r of ['chora', 'empresas', 'arquitectura', 'mercado', 'macronicho', 'nicho', 'producto', 'experiencia', 'validacion', 'analitica-grupo', 'dashboard', 'intelligence', 'estratega', 'integridad', 'proveedores', 'caja', 'ventas', 'agenda', 'inventario', 'catalogo', 'compras', 'crm', 'analitica', 'campanas', 'finanzas', 'configuracion']) {
          await p2.evaluate(r => go(r), r); await p2.waitForTimeout(300);
          const v = await p2.evaluate(async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(v => v.id + ':' + v.nodes.map(n => n.target.join(' ')).slice(0, 3).join(' | ')));
          for (const x of v) found.push(r + ' → ' + x);
        }
        await p2.evaluate(() => { const s = document.querySelector('.oken-appearance select'); s.value = 'light'; s.dispatchEvent(new Event('change', { bubbles: true })); });
        assert.deepEqual(found, []);
      });
      await check(`atajos ${w}`, async () => {
        if (w < 768) return;
        await p2.evaluate(() => go('dashboard')); await p2.keyboard.press('Alt+5'); assert.equal(await p2.evaluate(() => view), 'intelligence');
        await p2.keyboard.press('Alt+6'); assert.equal(await p2.evaluate(() => view), 'estratega');
        await p2.keyboard.press('?'); await p2.locator('.ok-keys').waitFor(); await p2.keyboard.press('Escape');
      });
      await check(`demo ${w}: sin errores de ejecución`, async () => assert.deepEqual(e2, []));
      await c2.close();
    }

    // 2b · Migración sin pérdida desde una base histórica
    {
      const c4 = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
      const p4 = await c4.newPage(); const e4 = []; p4.on('pageerror', e => e4.push(e.message));
      await check('migración: base histórica intacta y marca Öken', async () => {
        await p4.goto(base + '/manifest.webmanifest');
        await p4.evaluate(() => new Promise((resolve, reject) => {
          localStorage.setItem('chora.group.v1.real', JSON.stringify({ version: 1, companies: [{ id: 'base', name: 'Oket' }], macros: [], niches: [], subs: [], products: [], resources: [] }));
          const r = indexedDB.open('elBienERP', 1);
          r.onupgradeneeded = () => r.result.createObjectStore('database');
          r.onsuccess = () => { const tx = r.result.transaction('database', 'readwrite'); tx.objectStore('database').put({ version: 3, revision: 4, settings: { company: 'Oket', fx: 60 }, catalogo: [{ id: 'P1', nombre: 'Histórico', nicho: 'N', grupo: 'G', categoria: 'C', precio: 50, costo: 20 }], compras: [{ id: 'L1', productoId: 'P1', fecha: '2025-01-02', cantidad: 10, cantidad_restante: 8, costo: 20 }], ventas: [{ id: 'V1', fecha: '2025-01-03', detalle: [{ productoId: 'P1', nombre: 'Histórico', cantidad: 2, precio: 50, neto: 100, costo_fifo: 40, asignaciones: [{ loteId: 'L1', cantidad: 2, costo: 40 }] }], total: 100, costo_fifo: 40, estado: 'Confirmada' }], egresos: [], clientes: [], audit: [] }, 'main'); tx.oncomplete = () => { r.result.close(); resolve(); }; tx.onerror = () => reject(tx.error); };
          r.onerror = () => reject(r.error);
        }));
        await p4.goto(base + '/index.html'); await ready(p4);
        const st = await p4.evaluate(() => ({ company: state.settings.company, ventas: state.ventas.length, lots: state.compras[0].cantidad_restante, fx: state.settings.fx, brand: choraRead().companies[0].name, bad: OkenCore.integrity().filter(c => !c.ok).map(c => c.key) }));
        assert.deepEqual(st, { company: 'Öken', ventas: 1, lots: 8, fx: 60, brand: 'Öken', bad: [] });
        await p4.evaluate(() => viewSale('V1'));
        await p4.click('[data-ok="return"]');
        await p4.locator('[data-ok-ret="0"]').fill('1');
        await fill(p4, { 'ok-ret-reason': 'Prueba de venta histórica' });
        await submit(p4, '[data-ok-form="return"]'); await idle(p4);
        const v = await p4.evaluate(() => ({ v: state.ventas[0], lot: state.compras[0].cantidad_restante, bad: OkenCore.integrity().filter(c => !c.ok).map(c => c.key) }));
        assert.equal(v.v.total, 50); assert.equal(v.lot, 9); assert.deepEqual(v.bad, []);
        assert.ok(v.v.pagos.some(p => p.reconstruido && p.monto === 100), 'El cobro histórico se documenta como reconstruido');
        assert.deepEqual(e4, []);
      });
      await c4.close();
    }

    // 3 · Continuidad sin conexión (service worker real)
    if (kind === 'chromium') {
      const c3 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const p3 = await c3.newPage();
      await check('offline: la app abre y guarda sin internet', async () => {
        await p3.goto(base.replace('127.0.0.1', 'localhost') + '/index.html'); await ready(p3);
        await p3.waitForFunction(async () => !!(await navigator.serviceWorker.ready).active, {}, { timeout: 15000 });
        await p3.reload(); await ready(p3);
        await c3.setOffline(true);
        await p3.reload(); await ready(p3);
        assert.equal(await p3.title(), 'Öken');
        await p3.evaluate(() => formProduct());
        await fill(p3, { 'p-name': 'Producto offline', 'p-niche': 'N', 'p-group': 'G', 'p-category': 'C', 'p-price': '10', 'p-cost': '5', 'p-discount': '0', 'p-min': '0', 'p-initial': '0' });
        await submit(p3, '[data-form="product"]'); await idle(p3);
        await p3.reload(); await ready(p3);
        assert.equal(await p3.evaluate(() => state.catalogo.filter(p => p.nombre === 'Producto offline').length), 1);
        await c3.setOffline(false);
      });
      await c3.close();
    }
  } finally { await browser.close(); server.close(); }
  const failed = results.filter(r => !r.pass);
  fs.writeFileSync(path.join(out, `oken-core-${kind}.json`), JSON.stringify({ browser: kind, total: results.length, passed: results.length - failed.length, failed: failed.length, results }, null, 2));
  console.log(JSON.stringify({ browser: kind, total: results.length, passed: results.length - failed.length, failed: failed.length, failures: failed }, null, 2));
  if (failed.length) process.exitCode = 1;
}
run().catch(e => { console.error(e); process.exitCode = 1; });
