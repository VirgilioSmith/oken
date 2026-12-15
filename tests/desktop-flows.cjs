// Öken 21 · flujos de escritorio con el grupo de demostración (8 empresas ficticias).
// Cambio de empresa, recorrido grupo → producto, Bancos (filtro por banco y período, criterio de cálculo,
// traspasos internos, cuenta en gastos), consulta y edición de registros, y anchos 1280 / 1440 / 1920.
// Ejecutar: node tests/desktop-flows.cjs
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
const results = [];
const check = async (name, fn) => { try { await fn(); results.push({ test: name, pass: true }); } catch (e) { results.push({ test: name, pass: false, error: String(e.message).slice(0, 700) }); } };
const idle = p => p.waitForFunction(() => !commitBusy, {}, { timeout: 15000 });

async function run() {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(base + '/index.html?edicion=demo');
    await p.waitForFunction(() => localStorage.getItem('oken.demo.group.v5') && window.OkenBanks && typeof state !== 'undefined' && state, {}, { timeout: 120000 });
    await p.waitForTimeout(800);
    const companies = await p.evaluate(() => choraRead().companies.filter(c => OkenDemo.companies.includes(c.id)).map(c => ({ id: c.id, name: c.name })));

    await check('Grupo: la barra lateral muestra el grupo y la empresa activa', async () => {
      await p.evaluate(() => go('chora'));
      const ws = await p.locator('#sidebar [data-on="workspace"]').innerText();
      assert.ok(/Grupo/.test(ws) && ws.includes(await p.evaluate(() => choraActive.name)), ws);
    });
    await check('Cambio de empresa desde el selector de la barra lateral', async () => {
      await p.evaluate(() => go('chora'));
      for (const c of companies.slice(0, 2)) {
        await p.locator('#sidebar [data-on="workspace"]').click();
        await p.locator('#on-ws-menu').waitFor({ state: 'visible' });
        await p.locator('#on-ws-menu [role=menuitemradio]').filter({ hasText: c.name }).first().click();
        await p.waitForFunction(n => choraActive?.name === n && state?.settings, c.name, { timeout: 30000 });
        await p.waitForFunction(() => document.querySelector('.section.active') && OkenNav.contextOf(view) === 'company', {}, { timeout: 30000 });
        const ws = await p.locator('#sidebar [data-on="workspace"]').innerText();
        assert.ok(ws.includes(c.name), 'Empresa activa visible: ' + ws);
        assert.ok(await p.locator('#sidebar [data-on-route="bancos"]').count() === 1, 'Gestión empresarial disponible');
      }
    });

    await check('Recorrido grupo → empresas → mercado → macronicho → nicho → producto con ruta de navegación', async () => {
      await p.evaluate(() => go('chora'));
      await p.locator('#sidebar [data-on-route="empresas"]').click(); await p.waitForFunction(() => view === 'empresas');
      assert.ok(await p.locator('#view-empresas table tbody tr').count() >= 8, 'Directorio de empresas');
      await p.locator('#sidebar [data-on-route="mercado"]').click(); await p.waitForFunction(() => view === 'mercado');
      await p.locator('#view-mercado [data-chora="drill"][data-level="macro"]').first().click(); await p.waitForFunction(() => view === 'macronicho');
      assert.ok(await p.locator('#view-macronicho .gx-crumbs').count() === 1, 'Ruta en macronicho');
      await p.locator('#view-macronicho [data-chora="drill"][data-level="niche"]').first().click(); await p.waitForFunction(() => view === 'nicho');
      const crumbs = await p.locator('#view-nicho .gx-crumbs li').allInnerTexts();
      assert.ok(crumbs.length >= 3, 'Ruta Mercado › Macronicho › Nicho: ' + crumbs);
      await p.locator('#view-nicho [data-chora="drill"][data-level="portfolio"]').first().click(); await p.waitForFunction(() => view === 'producto');
      assert.ok(await p.locator('#view-producto .gx-crumbs').count() === 1, 'Ruta en producto');
      const first = p.locator('#view-producto .gx-crumbs .gx-crumb').first(); await first.click();
      await p.waitForFunction(() => view === 'mercado');
    });

    await check('Visión global resume ingresos, egresos y resultado neto; Experiencia y Validación muestran contenido', async () => {
      await p.evaluate(() => go('chora'));
      const txt = await p.locator('#view-chora').innerText();
      for (const k of ['Ingresos', 'Egresos']) assert.ok(txt.includes(k), k);
      assert.ok(/Neto|Resultado neto/.test(txt), 'Resultado neto');
      await p.evaluate(() => go('experiencia')); assert.ok(await p.locator('#view-experiencia .gx-journey').count() === 1, 'Recorrido del cliente');
      await p.evaluate(() => go('validacion')); assert.ok((await p.locator('#view-validacion').innerText()).length > 50);
      await p.evaluate(() => go('arquitectura')); assert.ok(await p.locator('#view-arquitectura table').count() >= 1, 'Relaciones');
    });

    // Bancos en la primera empresa de la demostración.
    await idle(p);
    await p.evaluate(id => { const b = document.createElement('button'); b.dataset.chora = 'company-open'; b.dataset.id = id; b.dataset.route = 'bancos'; document.body.append(b); b.click(); }, companies[0].id);
    await p.waitForFunction(n => choraActive?.name === n && view === 'bancos' && document.querySelector('#view-bancos .bk-kpis'), companies[0].name, { timeout: 30000 }).catch(async e => { throw new Error(e.message + ' ' + JSON.stringify(await p.evaluate(() => ({ v: typeof view !== 'undefined' && view, c: choraActive?.name, s: !!state, k: !!document.querySelector('#view-bancos .bk-kpis'), ss: sessionStorage.getItem(CHORA_ROUTE) })))); });

    await check('Bancos: distribución (4 indicadores; Mis bancos | productos + evolución | beneficios y consumo)', async () => {
      assert.deepEqual(await p.locator('#view-bancos .bk-kpi dt').allInnerTexts(), ['Ingresos', 'Egresos', 'Resultado neto', 'Fondo']);
      const box = async s => p.locator(s).first().boundingBox();
      const [banks, prods, evo, side, kpi] = [await box('.bk-banks'), await box('.bk-products'), await box('.bk-evo'), await box('.bk-side'), await box('.bk-kpis')];
      assert.ok(kpi.y < banks.y && kpi.y < prods.y && kpi.y < side.y, 'Indicadores arriba');
      assert.ok(banks.x < prods.x && prods.x < side.x, 'Izquierda, centro, derecha');
      assert.ok(evo.y > prods.y + prods.height - 2 && Math.abs(evo.x - prods.x) < 2, 'Evolución debajo de los productos');
      assert.deepEqual(await p.locator('.bk-group h3').evaluateAll(n => n.map(e => e.firstChild.textContent)), ['Tarjetas', 'Cuentas', 'Préstamos', 'Certificados']);
      assert.ok((await p.locator('.bk-side h2').allInnerTexts()).join('|') === 'Beneficios y retorno|Consumo por tipo');
      const evoStyle = await p.locator('.bk-evo').evaluate(e => { const s = getComputedStyle(e), c = getComputedStyle(document.getElementById('bk-chart')); return [s.boxShadow, c.boxShadow, c.borderTopWidth, c.backgroundColor]; });
      assert.deepEqual(evoStyle.slice(0, 3), ['none', 'none', '0px'], 'Gráfico sin cuadro ni sombra');
      assert.equal(await p.locator('#bk-chart svg path.bk-line').count(), 3, 'Tres series');
      assert.deepEqual(await p.locator('.bk-range [role=radio]').allInnerTexts(), ['3 meses', '6 meses', '12 meses', 'Año actual', 'Histórico']);
    });

    await check('Bancos: resultado neto = ingresos − egresos; la suma de los bancos coincide con «Todos»; asignados + sin cuenta = cifras de la empresa', async () => {
      for (const range of ['3m', '6m', '12m', 'ytd', 'all']) {
        const r = await p.evaluate(range => {
          OkenBanks.setBank('all'); OkenBanks.setRange(range); const all = OkenBanks.compute();
          const per = choraActive && state.bancos.map(b => { OkenBanks.setBank(b.id); const m = OkenBanks.compute(); return { i: m.ingresos, e: m.egresos }; });
          OkenBanks.setBank('all');
          const t = OkenEnterprise.totals(state, all.r);
          const ua = { i: all.unassigned.cobros.reduce((a, x) => a + x.c, 0), e: all.unassigned.gastos.reduce((a, x) => a + x.c, 0) };
          const kpi = [...document.querySelectorAll('.bk-kpi dd:not(.bk-kfoot)')].map(x => x.textContent);
          return { all: { i: all.ingresos, e: all.egresos, n: all.neto }, per, t: { i: t.collected, e: t.spent }, ua, kpi, chart: all.series.reduce((a, x) => ({ i: a.i + x.ingresos, e: a.e + x.egresos, n: a.n + x.neto }), { i: 0, e: 0, n: 0 }) };
        }, range);
        assert.equal(r.all.n, r.all.i - r.all.e, range + ' neto');
        assert.equal(r.per.reduce((a, x) => a + x.i, 0), r.all.i, range + ' suma ingresos por banco');
        assert.equal(r.per.reduce((a, x) => a + x.e, 0), r.all.e, range + ' suma egresos por banco');
        assert.equal(r.all.i + r.ua.i, r.t.i, range + ' ingresos asignados + sin cuenta = cobros de la empresa');
        assert.equal(r.all.e + r.ua.e, r.t.e, range + ' egresos asignados + sin cuenta = gastos de la empresa');
        assert.deepEqual(r.chart, r.all, range + ' el gráfico suma lo mismo que los indicadores');
        assert.ok(r.all.i > 0 && r.all.e > 0, range + ' con datos');
      }
    });

    await check('Bancos: al cambiar de banco se actualizan indicadores, productos, consumo y gráfico con el mismo filtro', async () => {
      await p.locator('[data-bk-range="12m"]').click();
      const snap = () => p.evaluate(() => ({ kpi: [...document.querySelectorAll('.bk-kpi dd:not(.bk-kfoot)')].map(x => x.textContent).join('|'), rows: [...document.querySelectorAll('.bk-row .bk-pname')].map(x => x.textContent).join('|'), cons: document.querySelector('.bk-bars')?.innerText || '', legend: document.querySelector('.bk-legend').innerText, range: OkenBanks.state().range }));
      const all = await snap();
      const bankIds = await p.evaluate(() => state.bancos.map(b => b.id));
      const seen = new Set([all.kpi]);
      for (const id of bankIds) {
        await p.locator(`[data-bk-bank="${id}"]`).click();
        const s = await snap();
        assert.equal(s.range, '12m', 'El filtro de período se conserva');
        assert.equal(await p.locator(`[data-bk-bank="${id}"]`).getAttribute('aria-pressed'), 'true');
        assert.notEqual(s.rows, all.rows, 'Productos filtrados por banco');
        const names = await p.evaluate(id => state.bancos.find(b => b.id === id).productos.map(x => x.nombre).sort().join('|'), id);
        assert.equal(s.rows.split('|').sort().join('|'), names);
        seen.add(s.kpi);
      }
      assert.ok(seen.size >= 2, 'Los indicadores cambian con el banco');
      await p.locator('[data-bk-bank="all"]').click();
    });

    await check('Bancos: un traspaso interno mueve saldos pero no cambia ingresos ni egresos (sin doble conteo)', async () => {
      const before = await p.evaluate(() => { const m = OkenBanks.compute(); return { i: m.ingresos, e: m.egresos, f: m.fund, n: state.bancoTransferencias.length }; });
      const [from, to] = await p.evaluate(() => { const ps = state.bancos.flatMap(b => b.productos); return [ps.find(x => x.tipo === 'cuenta').id, ps.filter(x => x.tipo === 'cuenta')[1].id]; });
      await p.locator('[data-bk="transfer-new"]').click();
      await p.locator('#bk-t-amount').fill('1000'); await p.selectOption('#bk-t-from', from); await p.selectOption('#bk-t-to', to);
      await p.locator('#modal-content form[data-form="bk-transfer"] [type=submit]').click(); await idle(p);
      const after = await p.evaluate(() => { const m = OkenBanks.compute(); return { i: m.ingresos, e: m.egresos, f: m.fund, n: state.bancoTransferencias.length }; });
      assert.equal(after.n, before.n + 1);
      assert.deepEqual([after.i, after.e, after.f], [before.i, before.e, before.f], 'Entre cuentas propias el fondo total no cambia');
      const bal = await p.evaluate(([a, b]) => [OkenBanks.balance(a), OkenBanks.balance(b)], [from, to]);
      assert.ok(Number.isFinite(bal[0]) && Number.isFinite(bal[1]));
    });

    await check('Registros: gasto con cuenta bancaria entra en Bancos y en las cifras de la empresa una sola vez', async () => {
      const card = await p.evaluate(() => state.bancos.flatMap(b => b.productos).find(x => x.tipo === 'tarjeta').id);
      const before = await p.evaluate(() => { OkenBanks.setRange('3m'); const m = OkenBanks.compute(); return { e: m.egresos, t: OkenEnterprise.totals(state, m.r).spent, n: state.egresos.length }; });
      await p.evaluate(() => formExpense());
      await p.locator('#e-concept').fill('Suscripción QA'); await p.locator('#e-amount').fill('250');
      await p.selectOption('#bk-account', card);
      await p.locator('#modal-content form[data-form="expense"] [type=submit]').click(); await idle(p);
      const after = await p.evaluate(() => { const m = OkenBanks.compute(); return { e: m.egresos, t: OkenEnterprise.totals(state, m.r).spent, n: state.egresos.length, last: state.egresos.at(-1) }; });
      assert.equal(after.n, before.n + 1);
      assert.equal(after.last.cuentaId, card); assert.equal(after.last.monto, 250);
      assert.equal(after.e - before.e, 25000, 'Bancos +250');
      assert.equal(after.t - before.t, 25000, 'Empresa +250 (una sola vez)');
    });

    await check('Registros: consultar movimientos en el panel lateral y editar un producto sin perder la vista', async () => {
      await p.evaluate(() => go('bancos'));
      await p.locator('.bk-row-main').first().click();
      await p.locator('#bk-drawer').waitFor({ state: 'visible' });
      assert.ok(await p.locator('#view-bancos .bk-kpis').isVisible(), 'La vista sigue visible');
      assert.ok(await p.locator('#bk-drawer tbody tr').count() > 0, 'Movimientos');
      await p.locator('#bk-drawer [data-bk="product-edit"]').click();
      await p.locator('#bk-p-name').fill('Producto editado QA');
      await p.locator('#modal-content form[data-form="bk-product"] [type=submit]').click(); await idle(p);
      assert.ok(await p.evaluate(() => state.bancos.some(b => b.productos.some(x => x.nombre === 'Producto editado QA'))));
      assert.equal(await p.locator('#bk-drawer h2').innerText(), 'Producto editado QA');
      await p.keyboard.press('Escape'); await p.locator('#bk-drawer').waitFor({ state: 'detached' });
      await p.reload(); await p.waitForFunction(() => typeof state !== 'undefined' && state && window.OkenBanks, {}, { timeout: 30000 });
      assert.ok(await p.evaluate(() => state.bancos.some(b => b.productos.some(x => x.nombre === 'Producto editado QA'))), 'Persistencia tras recargar');
    });

    await check('Registros: venta abierta desde «Ventas y cobros» y su comprobante consultable', async () => {
      await p.evaluate(() => go('ventas'));
      await p.locator('#ent-st-registro').click();
      await p.locator('#view-ventas [data-action="sale-detail"]').first().click();
      await p.locator('#modal-back.open').waitFor({ state: 'visible' });
      await p.evaluate(() => closeModal());
    });

    for (const w of [1280, 1440, 1920]) {
      await check(`Anchura ${w}: rutas de grupo y empresa sin desbordes`, async () => {
        await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(150);
        const bad = [];
        for (const r of ['bancos', 'dashboard', 'ventas', 'inventario', 'finanzas', 'chora', 'empresas', 'arquitectura', 'mercado', 'macronicho', 'nicho', 'producto', 'experiencia', 'validacion', 'inteligencia']) {
          await p.evaluate(id => go(id), r); await p.waitForTimeout(120);
          const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, err: (document.querySelector('.section.active')?.innerText || '').includes('Error de visualización') }));
          if (m.sw > m.cw + 1 || m.err) bad.push(r + ' ' + JSON.stringify(m));
        }
        assert.deepEqual(bad, []);
        await p.evaluate(() => go('bancos')); await p.waitForTimeout(150);
        await p.screenshot({ path: path.join(out, `desktop-${w}-bancos.png`), fullPage: true });
      });
    }
    await check('Sin errores de ejecución', async () => assert.deepEqual(errs, []));
    await ctx.close();
  } finally { await browser.close(); }
}
run().catch(e => results.push({ test: 'runner', pass: false, error: String(e) })).finally(() => {
  server.close(); fs.writeFileSync(path.join(out, 'desktop-flows.json'), JSON.stringify(results, null, 2));
  const failed = results.filter(r => !r.pass);
  console.log(JSON.stringify({ total: results.length, passed: results.length - failed.length, failed: failed.length, failures: failed }, null, 2));
  if (failed.length) process.exitCode = 1;
});
