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
        await p.waitForFunction(() => document.querySelector('.section.active') && window.OkenNav?.contextOf(view) === 'company', {}, { timeout: 30000 });
        const ws = await p.locator('#sidebar [data-on="workspace"]').innerText();
        assert.ok(ws.includes(c.name), 'Empresa activa visible: ' + ws);
        assert.ok(await p.locator('#sidebar [data-on-route="bancos"]').count() === 1, 'Gestión empresarial disponible');
      }
    });

    await check('Recorrido grupo → empresas → arquitectura → macronicho → nicho → producto con ruta de navegación', async () => {
      await p.evaluate(() => go('chora'));
      await p.locator('#sidebar [data-on-route="empresas"]').click(); await p.waitForFunction(() => view === 'empresas');
      assert.ok(await p.locator('#view-empresas table tbody tr').count() >= 8, 'Directorio de empresas');
      await p.locator('#sidebar [data-on-route="arquitectura"]').click(); await p.waitForFunction(() => view === 'arquitectura');
      await p.locator('#view-arquitectura .oken-org [data-chora="drill"][data-level="macro"]').first().click(); await p.waitForFunction(() => view === 'macronicho');
      assert.ok(await p.locator('#view-macronicho .gx-crumbs').count() === 1, 'Ruta en macronicho');
      await p.locator('#view-macronicho [data-chora="drill"][data-level="niche"]').first().click(); await p.waitForFunction(() => view === 'nicho');
      const crumbs = await p.locator('#view-nicho .gx-crumbs li').allInnerTexts();
      assert.ok(crumbs.length >= 3, 'Ruta Arquitectura › Macronicho › Nicho: ' + crumbs);
      await p.locator('#view-nicho [data-chora="drill"][data-level="portfolio"]').first().click(); await p.waitForFunction(() => view === 'producto');
      assert.ok(await p.locator('#view-producto .gx-crumbs').count() === 1, 'Ruta en producto');
      const first = p.locator('#view-producto .gx-crumbs .gx-crumb').first(); await first.click();
      await p.waitForFunction(() => view === 'arquitectura');
    });

    await check('Balance de grupo, navegación y Experiencia dentro de Arquitectura', async () => {
      await p.evaluate(() => go('chora'));
      assert.deepEqual(await p.locator('#sidebar .on-nav [data-on-route]').evaluateAll(items=>items.map(el=>el.dataset.onRoute)),
        ['chora','empresas','arquitectura','inteligencia']);
      const table=p.locator('.home-co-table');
      assert.deepEqual(await table.locator('tbody th').allInnerTexts(),['Ingresos','Egresos','Neto','Activos','Pasivos','Participación']);
      const cutoff=await p.evaluate(() => dateRange('prev').end);
      const checkBalance=await p.evaluate(to=>{
        const F=OkenFinance;
        const data={finanzasCorp:[
          {tipo:'aporte',fecha:to,monto:800},
          {tipo:'prestamo',fecha:to,monto:200},
          {tipo:'prestamo',fecha:today(),monto:450}
        ]};
        const b=OkenAnalytics.groupBalances([{id:'test',data}],{intercompany:[]},to);
        const stored=F.balanceFrom(F.sums(F.companyLedger(data,{id:'test'},{asOf:today()}).entries,{to}));
        return [b.total.totalAssets,b.total.totalLiabilities,stored.totalAssets,stored.totalLiabilities];
      },cutoff);
      assert.deepEqual(checkBalance,[100000,20000,100000,20000]);
      await p.evaluate(() => go('arquitectura'));
      const arch=p.locator('#view-arquitectura');
      assert.equal(await arch.locator('.gx-journey li').count(),5);
      assert.deepEqual(await arch.locator('.gx-journey strong').allInnerTexts(),
        ['Cliente objetivo','Necesidad','Emoción','Propuesta de valor','Sostenibilidad']);
      await arch.locator('[data-gx-switch="exp"]').selectOption(companies[1].id);
      assert.match(await arch.locator('.gx-journey').getAttribute('aria-label'),new RegExp(companies[1].name));
      for (const old of ['mercado','experiencia','validacion']) {
        await p.evaluate(id=>go(id),old);
        assert.equal(await p.evaluate(()=>view),'arquitectura');
      }
    });

    await check('Estrategia editable y aislada por empresa', async () => {
      await p.evaluate(()=>go('empresas'));
      await p.getByRole('button',{name:'Abrir SSS Tactical',exact:true}).click();
      await p.waitForFunction(()=>view==='dashboard'&&choraActive.id==='base');
      await p.locator('#view-dashboard .ent-matrix dt').first().waitFor({ timeout: 15000 });
      assert.deepEqual(await p.locator('.ent-matrix dt').allInnerTexts(),['Eliminar','Reducir','Incrementar','Crear']);
      await p.getByRole('button',{name:'Editar estrategia'}).click();
      const dialog=p.locator('#chora-dialog');
      await dialog.locator('[name="ocean"]').selectOption('blue');
      await dialog.locator('[name="create"]').fill('Servicio personalizado para clubes');
      await dialog.locator('[name="promise"]').fill('Gorras a la medida para equipos');
      await dialog.getByRole('button',{name:'Guardar'}).click();
      await p.reload();
      await p.waitForFunction(()=>view==='dashboard'&&document.querySelector('.ent-matrix'));
      assert.match(await p.locator('#view-dashboard .ent-split').innerText(),/Océano azul/);
      assert.match(await p.locator('.ent-matrix').innerText(),/Servicio personalizado para clubes/);
      await p.evaluate(()=>go('arquitectura'));
      await p.locator('#view-arquitectura [data-gx-switch="exp"]').selectOption('base');
      assert.match(await p.locator('.gx-journey').innerText(),/Gorras a la medida para equipos/);
      const companiesAfter=await p.evaluate(()=>choraRead().companies.filter(c=>c.strategy).map(c=>c.id));
      assert.deepEqual(companiesAfter,['base']);
    });

    // Bancos en la primera empresa de la demostración.
    await idle(p);
    await p.evaluate(id => { const b = document.createElement('button'); b.dataset.chora = 'company-open'; b.dataset.id = id; b.dataset.route = 'bancos'; document.body.append(b); b.click(); }, companies[0].id);
    await p.waitForFunction(n => choraActive?.name === n && view === 'bancos' && document.querySelector('#view-bancos .bk-kpis'), companies[0].name, { timeout: 30000 }).catch(async e => { throw new Error(e.message + ' ' + JSON.stringify(await p.evaluate(() => ({ v: typeof view !== 'undefined' && view, c: choraActive?.name, s: !!state, k: !!document.querySelector('#view-bancos .bk-kpis'), ss: sessionStorage.getItem(CHORA_ROUTE) })))); });

    await check('Bancos: distribución (Fondo + 3 indicadores; billetera Mis bancos; productos + evolución | beneficios y consumo)', async () => {
      assert.deepEqual(await p.locator('#view-bancos .bk-kpi dt').allInnerTexts(), ['Fondo', 'Ingresos', 'Egresos', 'Resultado neto']);
      const box = async s => p.locator(s).first().boundingBox();
      const [banks, prods, evo, side, kpi] = [await box('.bk-banks'), await box('.bk-products'), await box('.bk-evo'), await box('.bk-side'), await box('.bk-kpis')];
      assert.ok(kpi.y < banks.y && banks.y + banks.height <= prods.y + 1, 'Indicadores arriba, billetera de bancos debajo');
      assert.ok(prods.x < side.x && Math.abs(prods.y - side.y) < 2, 'Productos a la izquierda, beneficios a la derecha');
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

    await check('Activos fijos: cifras iguales al libro del motor financiero; registrar un activo agrega su calendario de depreciación', async () => {
      const eng = () => p.evaluate(() => { const bk = OkenFinance.companyLedger(state, { id: 'x' }, { asOf: today() }); let cost = 0, dep = 0; for (const e of bk.entries) for (const [a, c] of e.lines) { if (a === 'ppe' || a === 'intang') cost += c; if (a === 'ppeDep' || a === 'intangAm') dep += c; } return { book: mon((cost + dep) / 100), acc: mon(-dep / 100) }; });
      const ui = () => p.evaluate(() => ({ book: document.querySelector('#view-activos .pg-feature strong').textContent, acc: document.querySelector('#view-activos .pg-tile strong').textContent }));
      await p.evaluate(() => go('activos')); await p.locator('#view-activos .pg-feature').waitFor();
      assert.deepEqual(await ui(), await eng(), 'Valor en libros y acumulada = libro');
      await p.locator('#view-activos [data-pt-tab="activos"]').click();
      const rows = await p.locator('#view-activos .as-table tbody tr').count();
      await p.locator('#view-activos [data-pg="asset-new"]').click();
      await p.fill('#as-name', 'Equipo QA'); await p.fill('#as-cost', '1200'); await p.fill('#as-life', '12');
      await p.locator('#modal-content form[data-form="pt-asset"] [type=submit]').click(); await idle(p);
      const rec = await p.evaluate(() => state.finanzasCorp.at(-1));
      assert.deepEqual([rec.tipo, rec.concepto, rec.monto, rec.vidaUtilMeses, rec.clase], ['activo', 'Equipo QA', 1200, 12, 'ppe']);
      assert.equal(await p.locator('#view-activos .as-table tbody tr').count(), rows + 1);
      await p.locator('#view-activos [data-pt-tab="resumen"]').click();
      assert.deepEqual(await ui(), await eng(), 'Tras registrar, sigue igual al libro');
      await p.locator('#view-activos [data-pt-tab="activos"]').click();
      await p.locator('#view-activos [data-pg="asset-open"]', { hasText: 'Equipo QA' }).click();
      assert.equal(await p.locator('.as-sched tbody tr').count(), 12, 'Una cuota por mes de vida útil');
      await p.evaluate(() => closeModal());
    });

    await check('Patrimonio: 8 vistas, alta múltiple financiada, mantenimiento sin duplicar, estimación y venta; el balance sigue cuadrando', async () => {
      await p.evaluate(() => go('activos')); await p.locator('#view-activos .pt-tabs').waitFor();
      for (const t of ['resumen', 'activos', 'evolucion', 'depreciacion', 'rentabilidad', 'mantenimiento', 'financiamiento', 'inteligencia']) {
        await p.locator(`#view-activos [data-pt-tab="${t}"]`).click();
        assert.ok((await p.locator('#view-activos .pt-body').innerText()).length > 100, 'Vista ' + t);
      }
      await p.locator('#view-activos [data-pt-tab="activos"]').click(); await p.locator('#view-activos [data-pg="asset-new"]').click();
      await p.fill('#as-name', 'Camión QA2'); await p.selectOption('#as-class', 'vehiculo'); await p.fill('#as-cost', '1000000'); await p.fill('#as-life', '60'); await p.fill('#as-qty', '2'); await p.fill('#as-series', 'AAA\nBBB');
      await p.selectOption('#as-fin', 'new'); await p.fill('#as-loanamt', '1200000');
      await p.locator('#modal-content form[data-form="pt-asset"] [type=submit]').click(); await idle(p);
      const made = await p.evaluate(() => state.finanzasCorp.filter(m => /Camión QA2/.test(m.concepto)));
      assert.equal(made.length, 3, 'Préstamo + 2 unidades'); assert.deepEqual(made.filter(m => m.tipo === 'activo').map(m => m.serie), ['AAA', 'BBB']);
      await p.locator('#view-activos [data-pg="asset-open"]', { hasText: 'Camión QA2 #1' }).click();
      const egr0 = await p.evaluate(() => state.egresos.length);
      await p.locator('[data-pt-ev="mantenimiento"]').click(); await p.fill('#pe-monto', '5000'); await p.locator('#modal-content form [type=submit]').click(); await idle(p);
      assert.equal(await p.evaluate(() => state.egresos.length), egr0 + 1, 'Un solo egreso');
      await p.locator('[data-pt-ev="estimacion"]').click(); await p.fill('#pe-vidaUtilMeses', '72'); await p.locator('#modal-content form [type=submit]').click(); await idle(p);
      await p.locator('[data-pt-ev="venta"]').click(); await p.fill('#pe-precio', '800000'); await p.locator('#modal-content form [type=submit]').click(); await idle(p);
      const r = await p.evaluate(() => { const L = OkenFinance.companyLedger(state, { id: 'x' }, { asOf: today() }); const s = OkenFinance.balanceFrom(OkenFinance.sums(L.entries, { to: today() })); return [s.difference, L.issues.length, L.entries.filter(e => e.src.type === 'baja').length]; });
      assert.deepEqual(r, [0, 0, 1]);
      await p.evaluate(() => closeModal());
      await p.locator('#view-activos [data-pt-tab="inteligencia"]').click(); await p.fill('#sm-costo', '100000'); await p.fill('#sm-financiado', '80000');
      const before = await p.evaluate(() => JSON.stringify(state.finanzasCorp.length + '|' + state.egresos.length));
      await p.locator('#pt-sim-form [type=submit]').click();
      assert.ok((await p.locator('#pt-sim-out').innerText()).includes('no se guardó nada'));
      assert.equal(await p.evaluate(() => JSON.stringify(state.finanzasCorp.length + '|' + state.egresos.length)), before, 'El simulador no escribe');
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
        for (const r of ['bancos', 'dashboard', 'ventas', 'inventario', 'finanzas', 'chora', 'empresas', 'arquitectura', 'macronicho', 'nicho', 'producto', 'inteligencia']) {
          await p.evaluate(id => go(id), r); await p.waitForTimeout(120);
          const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, err: (document.querySelector('.section.active')?.innerText || '').includes('Error de visualización') }));
          if (m.sw > m.cw + 1 || m.err) bad.push(r + ' ' + JSON.stringify(m));
        }
        assert.deepEqual(bad, []);
        await p.evaluate(() => go('bancos')); await p.waitForTimeout(150);
        await p.screenshot({ path: path.join(out, `desktop-${w}-bancos.png`), fullPage: true });
      });
    }
    await check('Punto de venta: abrir caja, vender con descuento y cobro mixto con cambio, devolver y cerrar la caja cuadrada', async () => {
      await p.evaluate(() => go('pos'));
      await p.locator('#pos-fund').fill('1000'); await p.locator('#pos-op').fill('QA');
      await p.locator('[data-pos-form="open"] [type=submit]').click(); await p.locator('#pos-q').waitFor();
      const before = await p.evaluate(() => ({ ventas: state.ventas.length, stock: stock('PRD-BASE-C') }));
      await p.locator('#pos-q').fill('2*DEMO-BASE-02'); await p.locator('#pos-q').press('Enter');
      await p.locator('[data-pos-disc="0"]').fill('5');
      const total = await p.evaluate(() => OkenPOS.totals().totC);
      assert.equal(total, 2 * 119000 - Math.round(2 * 119000 * 0.05), 'Total del ticket con 5 % de descuento');
      await p.locator('[data-pos="paym"][data-m="Tarjeta"]').click(); await p.locator('[data-pos-pay="0"]').fill('500');
      await p.locator('[data-pos="paym"][data-m="Efectivo"]').click(); await p.locator('[data-pos="tender"][data-v="2000"]').click();
      assert.match(await p.locator('#pos-bal').innerText(), /Cambio/);
      await p.keyboard.press('F9'); await p.locator('#pos-receipt').waitFor();
      const v = await p.evaluate(() => { const v = state.ventas.at(-1), s = OkenPOS.openSession(); return { n: state.ventas.length, stock: stock('PRD-BASE-C'), total: v.total, cobrado: v.cobrado, estado: v.estado, ses: v.cajaSesionId === s.id, pagos: v.pagos.map(x => [x.metodo, x.monto, x.cajaSesionId === s.id]), fifo: v.costo_fifo, asg: v.detalle.reduce((a, d) => a + d.asignaciones.reduce((b, x) => b + x.costo, 0), 0) }; });
      assert.equal(v.n, before.ventas + 1); assert.equal(v.stock, before.stock - 2, 'El stock baja por FIFO');
      assert.deepEqual([v.estado, v.ses, v.cobrado, v.total], ['Pagada', true, v.total, 2261]);
      assert.deepEqual(v.pagos, [['Tarjeta', 500, true], ['Efectivo', 1761, true]], 'El cambio no se registra como cobro');
      assert.equal(Math.round(v.fifo * 100), Math.round(v.asg * 100), 'Costo FIFO = suma de asignaciones');
      await p.locator('[data-pos="newsale"]').click();
      await p.locator('[data-pos="tab"][data-tab="tickets"]').click();
      await p.locator('[data-pos="return"]').first().click(); await p.locator('[data-ok-form="return"]').waitFor();
      await p.locator('[data-ok-ret="0"]').fill('1'); await p.locator('#ok-ret-reason').fill('Prueba'); await p.locator('#ok-ret-method').selectOption('Efectivo');
      await p.locator('[data-ok-form="return"] [type=submit]').click(); await idle(p);
      const r = await p.evaluate(() => { const v = state.ventas.at(-1), s = OkenPOS.openSession(); return { stock: stock('PRD-BASE-C'), tag: v.pagos.at(-1).cajaSesionId === s.id, m: OkenCore.sessionSummary(s) }; });
      assert.equal(r.stock, before.stock - 1, 'La devolución repone el stock'); assert.ok(r.tag, 'El reembolso queda en la caja abierta');
      assert.equal(r.m.expected, 100000 + 176100 - 113050, 'Esperado = fondo + efectivo cobrado − reembolso');
      await p.locator('[data-pos="close"]').click(); await p.locator('#pos-counted').fill(String(r.m.expected / 100));
      assert.match(await p.locator('#pos-diff').innerText(), /cuadra/);
      await p.locator('[data-pos-form="close"] [type=submit]').click(); await idle(p);
      const c = await p.evaluate(() => state.cajaSesiones.at(-1)); assert.deepEqual([c.estado, c.diferencia], ['Cerrada', 0]);
    });

    await check('Punto de venta: ticket en espera, venta parcial a crédito con referencia y nota, cobro del saldo en caja y corte X', async () => {
      await p.evaluate(() => go('pos'));
      await p.locator('#pos-fund').fill('500'); await p.locator('#pos-op').fill('QA2');
      await p.locator('[data-pos-form="open"] [type=submit]').click(); await p.locator('#pos-q').waitFor();
      await p.locator('#pos-q').fill('DEMO-BASE-01'); await p.locator('#pos-q').press('Enter'); await p.locator('#pos-note').fill('Nota QA');
      await p.keyboard.press('F8');
      assert.equal(await p.evaluate(() => OkenPOS.cart().length), 0, 'F8 deja el ticket en espera');
      await p.locator('[data-pos="holds"]').click(); await p.locator('[data-pos="recall"]').first().click();
      assert.equal(await p.evaluate(() => OkenPOS.cart().length), 1, 'Recuperar devuelve el ticket');
      await p.locator('#pos-client').selectOption('CLI-BASE-4');
      await p.locator('[data-pos="paym"][data-m="Tarjeta"]').click(); await p.locator('[data-pos-pay="0"]').fill('300'); await p.locator('[data-pos-ref="0"]').fill('AUT-1');
      await p.keyboard.press('F9'); await p.locator('#pos-receipt').waitFor();
      const v = await p.evaluate(() => { const v = state.ventas.at(-1); return { id: v.id, total: v.total, cobrado: v.cobrado, estado: v.estado, pagos: v.pagos.map(x => [x.metodo, x.monto, x.referencia]), nota: v.notaPOS }; });
      assert.deepEqual([v.estado, v.cobrado, v.nota, v.pagos], ['Parcialmente pagada', 300, 'Nota QA', [['Tarjeta', 300, 'AUT-1']]]);
      await p.locator('[data-pos="newsale"]').click();
      await p.locator('[data-pos="tab"][data-tab="due"]').click(); await p.locator('#pos-due-q').fill(v.id.slice(-8));
      await p.locator('[data-pos="collect"]').first().click();
      await p.locator('#pos-c-amount').fill(String(v.total - 300)); await p.locator('#pos-c-method').selectOption('Efectivo');
      await p.locator('[data-pos-form="collect"] [type=submit]').click(); await idle(p);
      const a = await p.evaluate(id => { const x = state.ventas.find(y => y.id === id), s = OkenPOS.openSession(); return { estado: x.estado, cobrado: x.cobrado, tag: x.pagos.at(-1).cajaSesionId === s.id, exp: OkenCore.sessionSummary(s).expected }; }, v.id);
      assert.deepEqual([a.estado, a.cobrado, a.tag, a.exp], ['Pagada', v.total, true, 50000 + (v.total - 300) * 100], 'El saldo cobrado en efectivo entra en la caja');
      await p.keyboard.press('F10'); assert.match(await p.locator('#pos-receipt').innerText(), /Corte X/); await p.evaluate(() => closeModal());
      await p.locator('[data-pos="close"]').click(); await p.locator('#pos-counted').fill(String(a.exp / 100));
      await p.locator('[data-pos-form="close"] [type=submit]').click(); await idle(p);
      assert.equal(await p.evaluate(() => state.cajaSesiones.at(-1).diferencia), 0);
    });

    await check('Punto de venta: descuento a todo, cliente nuevo, entrega contraentrega con envío y campaña, agenda y cierre cuadrado', async () => {
      await p.evaluate(() => go('pos'));
      await p.locator('#pos-fund').fill('1000'); await p.locator('#pos-op').fill('QA3');
      await p.locator('[data-pos-form="open"] [type=submit]').click(); await p.locator('#pos-q').waitFor();
      for (const sku of ['DEMO-BASE-03', 'DEMO-BASE-02']) { await p.locator('#pos-q').fill(sku); await p.locator('#pos-q').press('Enter'); }
      await p.locator('#pos-discall').fill('8'); await p.locator('[data-pos="discall"]').click();
      assert.deepEqual(await p.evaluate(() => OkenPOS.cart().map(l => l.disc)), [8, 8], 'Descuento dentro del máximo de cada producto');
      await p.locator('[data-pos="newclient"]').click(); await p.locator('#pos-n-name').fill('Cliente QA Caja'); await p.locator('#pos-n-credit').fill('5000');
      await p.locator('[data-pos-form="client"] [type=submit]').click(); await idle(p);
      assert.ok(await p.evaluate(() => state.clientes.some(c => c.nombre === 'Cliente QA Caja')), 'El cliente nuevo se guarda');
      await p.locator('[data-pos="opts"]').click(); await p.locator('#pos-o-deliv').check(); await p.locator('#pos-o-mode').selectOption('Contraentrega');
      await p.locator('#pos-o-addr').fill('Calle 1 #2'); await p.locator('#pos-o-ship').fill('250'); await p.locator('#pos-o-camp').selectOption({ index: 1 });
      await p.locator('[data-pos-form="opts"] [type=submit]').click();
      const t = await p.evaluate(() => OkenPOS.totals());
      assert.equal(t.totC, t.itemsC + 25000, 'El envío suma al total');
      await p.keyboard.press('F9'); await p.locator('#pos-receipt').waitFor();
      const v = await p.evaluate(() => { const v = state.ventas.at(-1); return { total: v.total, env: v.costoEnvio, cobrado: v.cobrado, estado: v.estado, ag: v.is_agendada, tipo: v.tipoEntrega, ee: v.estado_entrega, camp: !!v.campanaId, agenda: eb5AgendaItems().some(x => x.kind === 'delivery' && x.record.id === v.id) }; });
      assert.deepEqual([v.env, v.cobrado, v.estado, v.ag, v.tipo, v.ee, v.camp, v.agenda], [250, 0, 'Pendiente de cobro', true, 'Contraentrega', 'Pendiente', true, true]);
      assert.equal(v.total, t.totC / 100);
      await p.locator('[data-pos="newsale"]').click();
      await p.locator('[data-pos="close"]').click(); await p.locator('#pos-counted').fill('1000');
      await p.locator('[data-pos-form="close"] [type=submit]').click(); await idle(p);
      assert.equal(await p.evaluate(() => state.cajaSesiones.at(-1).diferencia), 0);
    });

    await check('Punto de venta robusto: un solo cobro aunque se pulse dos veces, precios vigentes al recuperar, comprobación de la venta y caja de otro día', async () => {
      await p.evaluate(() => go('pos'));
      await p.locator('#pos-fund').fill('300'); await p.locator('#pos-op').fill('QA4');
      await p.locator('[data-pos-form="open"] [type=submit]').click(); await p.locator('#pos-q').waitFor();
      const n0 = await p.evaluate(() => state.ventas.length);
      await p.locator('#pos-q').fill('DEMO-BASE-07'); await p.locator('#pos-q').press('Enter');
      await p.locator('[data-pos="paym"][data-m="Efectivo"]').click();
      await p.evaluate(() => { const b = document.querySelector('[data-pos="charge"]'); b.click(); b.click(); });
      await p.locator('#pos-receipt').waitFor(); await p.waitForTimeout(400);
      assert.equal(await p.evaluate(() => state.ventas.length), n0 + 1, 'Doble clic = una sola venta');
      assert.deepEqual(await p.evaluate(() => OkenPOS.verify(state.ventas.at(-1).id)), [], 'La venta cuadra consigo misma');
      await p.locator('[data-pos="newsale"]').click();
      await p.locator('#pos-q').fill('DEMO-BASE-08'); await p.locator('#pos-q').press('Enter'); await p.keyboard.press('F8');
      await p.evaluate(() => { const p = product('PRD-BASE-' + 'H'); });
      const pid = await p.evaluate(() => JSON.parse(localStorage.getItem('oken.pos.holds.' + choraActive.id))[0].cart[0].pid);
      await p.evaluate(id => { product(id).precio = product(id).precio + 10; }, pid);
      await p.locator('[data-pos="holds"]').click(); await p.locator('[data-pos="recall"]').first().click();
      assert.equal(await p.evaluate(id => OkenPOS.cart()[0].list === product(id).precio, pid), true, 'Al recuperar se usa el precio vigente');
      await p.evaluate(() => OkenPOS.state.cart.length = 0);
      await p.evaluate(() => { state.cajaSesiones.at(-1).apertura = '2020-01-01T10:00:00.000Z'; render(); });
      assert.match(await p.locator('#view-pos .pos-bar').innerText(), /otro día/);
      await p.evaluate(() => { state.cajaSesiones.at(-1).apertura = new Date().toISOString(); render(); });
      await p.locator('[data-pos="close"]').click(); const exp = await p.evaluate(() => OkenCore.sessionSummary(OkenPOS.openSession()).expected / 100);
      await p.locator('#pos-counted').fill(String(exp)); await p.locator('[data-pos-form="close"] [type=submit]').click(); await idle(p);
      assert.equal(await p.evaluate(() => state.cajaSesiones.at(-1).diferencia), 0);
    });

    await check('Kardex de inventario: concilia cada producto con sus lotes, filtra y exporta; el último saldo es la existencia', async () => {
      await p.evaluate(() => go('inventario')); await p.locator('[data-kx-go="kardex"]').click(); await p.locator('.kx-layout').waitFor();
      const bad = await p.evaluate(() => [...OkenKardex.build().diag].filter(([, d]) => Math.abs(d.diffQ) > 0.001 || Math.abs(d.diffC) > 1).map(([id]) => id));
      assert.deepEqual(bad, [], 'Todos los productos concilian (unidades y valor)');
      await p.locator('.kx-p').nth(1).click();
      assert.match(await p.locator('.kx-recon').innerText(), /Conciliado/);
      const top = await p.evaluate(() => { const r = OkenKardex.view().rows; const l = r[r.length - 1]; return { bal: l.balQ, stock: stock(l.pid), n: r.length }; });
      assert.equal(top.bal, top.stock, 'El saldo del último movimiento = existencias actuales'); assert.ok(top.n > 5);
      assert.ok(await p.evaluate(() => OkenKardex.view().inQ) > 0, 'Hay entradas (compras) en el libro');
      await p.locator('[data-kx="kind"][data-k="sale"]').click();
      assert.deepEqual(await p.evaluate(() => [...new Set([...document.querySelectorAll('#kx-table .kx-tag')].map(x => x.textContent))]), ['Venta']);
      const dl = p.waitForEvent('download'); await p.locator('[data-kx="csv"]').click(); assert.match((await dl).suggestedFilename(), /^kardex-.*\.csv$/);
      await p.locator('.kx-p').first().click(); assert.match(await p.locator('.kx-recon').innerText(), /Conciliado/);
    });

    await check('Cuentas por cobrar: total = saldos de las ventas, tramos suman el total y cobrar baja el saldo', async () => {
      await p.evaluate(() => go('cxc')); await p.locator('#view-cxc .pg-feature').waitFor();
      const ref = () => p.evaluate(() => state.ventas.filter(v => v.estado !== 'Anulada').reduce((a, v) => a + Math.max(0, Math.round(v.total * 100) - Math.round((v.cobrado ?? v.total) * 100)), 0));
      const d0 = await p.evaluate(() => OkenCxC.data());
      assert.equal(d0.total, await ref(), 'Total = suma de (total − cobrado)');
      assert.equal(d0.buckets.reduce((a, b) => a + b.due, 0), d0.total, 'Los tramos suman el total');
      assert.equal(d0.clients.reduce((a, c) => a + c.due, 0), d0.total, 'Los clientes suman el total');
      await p.locator('[data-cxc="open"]').first().click();
      await p.locator('[data-cxc="pay"]').first().click(); await p.locator('#pay-amount').fill('1');
      await p.locator('#modal-content form[data-form="payment"] [type=submit]').click(); await idle(p);
      await p.evaluate(() => go('cxc'));
      assert.equal((await p.evaluate(() => OkenCxC.data())).total, d0.total - 100, 'Cobrar RD$ 1 baja el saldo en RD$ 1');
      assert.equal(await p.evaluate(() => OkenCxC.data().total), await ref());
    });

    await check('Resumen de empresa: el pulso coincide con el motor (cobros 6 meses, por cobrar, stock bajo, más vendidos)', async () => {
      await p.evaluate(() => go('dashboard')); await p.locator('#pulso').waitFor();
      const r = await p.evaluate(() => {
        const E = OkenEnterprise, keys = E.monthKeys(6), rows = E.monthly([state], keys);
        const pend = E.receivables(state).reduce((a, x) => a + x.due, 0);
        const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10), u = {};
        for (const v of state.ventas) { if (v.estado === 'Anulada' || String(v.fecha) < since) continue; for (const d of v.detalle) u[d.nombre] = (u[d.nombre] || 0) + Math.round(d.neto * 100); }
        const top = Object.entries(u).sort((a, b) => b[1] - a[1])[0];
        const lows = invAggregate().filter(x => x.activo !== false && x.qty <= Number(x.minStock)).length;
        const ui = { pend: document.querySelectorAll('#pulso .pulso-link strong')[0].textContent, low: parseInt(document.querySelectorAll('#pulso .pulso-link strong')[1].textContent), top: document.querySelector('#pulso .pg-hbars li span')?.textContent, cols: document.querySelectorAll('#pulso .pulso-col').length };
        return { pend: mon(pend / 100), lows, top: top?.[0], cols: rows.length, ui };
      });
      assert.deepEqual([r.ui.pend, r.ui.low, r.ui.top, r.ui.cols], [r.pend, r.lows, r.top, r.cols]);
      await p.locator('#pulso [data-pulso-go="cxc"]').click(); await p.locator('#view-cxc .pg-feature').waitFor();
    });

    await check('Catálogo: tarjetas y lista, búsqueda y filtros, ocultar y activar un producto', async () => {
      await p.evaluate(() => go('catalogo')); await p.locator('#view-catalogo .cat-grid').waitFor();
      const total = await p.evaluate(() => state.catalogo.length);
      assert.equal(await p.locator('.cat-card').count(), total);
      await p.locator('#cat-q').fill('ripstop'); assert.equal(await p.locator('.cat-card').count(), 1);
      await p.locator('[data-cat="mode"][data-k="list"]').click(); assert.equal(await p.locator('#view-catalogo tbody tr').count(), 1);
      const id = await p.evaluate(() => OkenCatalogo.list()[0].id);
      await p.locator('#view-catalogo [data-action="toggle-product"]').click(); await idle(p);
      assert.equal(await p.evaluate(i => product(i).activo, id), false, 'Ocultar deja el producto inactivo');
      await p.locator('[data-cat="est"][data-k="off"]').click();
      assert.equal(await p.locator('#view-catalogo tbody tr').count(), 1, 'El filtro Ocultos lo muestra');
      await p.locator('#view-catalogo [data-action="toggle-product"]').click(); await idle(p);
      assert.notEqual(await p.evaluate(i => product(i).activo, id), false, 'Activar lo devuelve');
      await p.locator('[data-cat="mode"][data-k="grid"]').click(); await p.locator('#cat-q').fill('');
    });

    await check('Metas de ventas: facturado = ventas del mes, cumplimiento, proyección lineal y definir una meta nueva', async () => {
      await p.evaluate(() => go('metas')); await p.locator('#view-metas .pg-feature').waitFor();
      const r = await p.evaluate(() => {
        const k = today().slice(0, 7), tot = state.ventas.filter(v => v.estado !== 'Anulada' && v.fecha.slice(0, 7) === k).reduce((a, v) => a + Math.round(v.total * 100), 0);
        const c = OkenMetas.current(), g = state.metas.find(m => m.periodo === k && m.tipo === 'global');
        return { tot, cur: c.tot, pct: g ? 100 * tot / Math.round(g.objetivo * 100) : null, uiPct: document.querySelector('#view-metas .pg-feature-foot b')?.textContent, proj: c.proj, el: c.el, days: c.days };
      });
      assert.equal(r.cur, r.tot, 'Facturado del mes = suma de ventas no anuladas');
      if (r.pct !== null) assert.equal(r.uiPct, r.pct.toFixed(1) + '%');
      assert.equal(r.proj, Math.round(r.tot / r.el * r.days), 'Proyección lineal');
      const before = await p.evaluate(() => state.metas.length);
      await p.locator('[data-mt="new"]').first().click(); await p.locator('#g-target').fill('123456');
      await p.locator('#modal-content form[data-form="goal"] [type=submit]').click(); await idle(p);
      assert.equal(await p.evaluate(() => state.metas.length), before + 1, 'La meta nueva se guarda en un mes libre');
      assert.ok(await p.locator('#view-metas tbody tr').count() >= 6);
    });

    await check('Datos del comercio: se guardan en Configuración y salen en el ticket del POS; los filtros de Inventario inician plegados', async () => {
      await p.evaluate(() => go('configuracion')); await p.locator('#view-configuracion').getByText('Ajustes', { exact: true }).first().click();
      await p.locator('[data-com="edit"]').click(); await p.locator('#com-rnc').fill('1-31-99999-9'); await p.locator('#com-pie').fill('Vuelva pronto');
      await p.locator('[data-com-form] [type=submit]').click(); await idle(p);
      assert.equal(await p.evaluate(() => state.settings.comercio.rnc), '1-31-99999-9');
      await p.evaluate(() => go('pos'));
      await p.locator('#pos-fund').fill('100'); await p.locator('#pos-op').fill('QA5');
      await p.locator('[data-pos-form="open"] [type=submit]').click(); await p.locator('#pos-q').waitFor();
      await p.locator('#pos-q').fill('DEMO-BASE-07'); await p.locator('#pos-q').press('Enter'); await p.locator('[data-pos="paym"][data-m="Efectivo"]').click(); await p.keyboard.press('F9');
      const t = await p.locator('#pos-receipt').innerText(); assert.match(t, /RNC 1-31-99999-9/); assert.match(t, /Vuelva pronto/);
      await p.locator('[data-pos="newsale"]').click(); await p.locator('[data-pos="close"]').click();
      const exp = await p.evaluate(() => OkenCore.sessionSummary(OkenPOS.openSession()).expected / 100);
      await p.locator('#pos-counted').fill(String(exp)); await p.locator('[data-pos-form="close"] [type=submit]').click(); await idle(p);
      await p.evaluate(() => go('inventario')); await p.locator('#oken-inventory-filters').waitFor();
      assert.equal(await p.locator('#oken-inventory-filters').evaluate(d => d.open), false, 'Filtros plegados por defecto');
      await p.locator('#oken-inventory-filters summary').click(); assert.equal(await p.locator('#oken-inventory-filters').evaluate(d => d.open), true);
    });

    await check('Ventas y cobros: filtros del registro coinciden con los datos y los tramos de «Por cobrar» suman la cartera', async () => {
      const num = t => Number(String(t).replace(/[^0-9.]/g, ''));
      await p.evaluate(() => go('ventas')); await p.locator('#ent-st-registro').click(); await p.locator('.ent-chips').waitFor();
      const chipN = async k => num((await p.locator(`[data-ent-sfilter="${k}"] span`).innerText()));
      const all = await chipN('all'), due = await chipN('due');
      await p.locator('[data-ent-sfilter="due"]').click();
      assert.equal(await p.locator('#ent-sales-panel tbody tr').count(), Math.min(due, 50), 'Filas = ventas con saldo (hasta 50 por página)');
      assert.equal(await p.locator('#ent-sales-panel tbody tr [data-action="open-payment"]').count(), Math.min(due, 50), 'Todas tienen «Cobrar»');
      await p.locator('[data-ent-sfilter="all"]').click();
      assert.match(await p.locator('.ent-sumline').innerText(), new RegExp('^' + all + ' venta'));
      await p.locator('#ent-st-cobros').click(); await p.locator('[data-ent-due]').first().waitFor();
      const parts = await p.locator('[data-ent-due]:not([data-ent-due="all"]) span').allInnerTexts();
      const total = num(await p.locator('.ent-figures .ent-figure, .ent-figures-3 > *').last().innerText());
      assert.equal(Math.round(parts.reduce((a, t) => a + num(t), 0) * 100), Math.round(total * 100), 'Los tramos suman la cartera total');
      const before = await p.locator('#ent-sales-panel tbody tr').count();
      await p.locator('[data-ent-due="b3"]').click(); assert.ok(await p.locator('#ent-sales-panel tbody tr').count() <= before);
    });

    await check('Compras, Proveedores y Clientes: reposición, comparativo de costos y segmentos coinciden con los datos', async () => {
      await p.evaluate(() => go('compras')); await p.locator('#rel-reorder').waitFor();
      const need = await p.evaluate(() => OkenRelaciones.reorder().length);
      assert.equal(await p.locator('#rel-reorder tbody tr').count(), Math.min(need, 8), 'Filas de reposición = productos bajo el mínimo');
      const chips = p.locator('#rel-supchips button');
      if (await chips.count() > 2) {
        await chips.nth(1).click(); const name = (await chips.nth(1).innerText()).trim();
        const shown = await p.evaluate(() => [...document.querySelectorAll('#view-compras table:last-of-type tbody tr')].filter(tr => !tr.hidden).map(tr => tr.children[2].textContent.trim()));
        assert.ok(shown.length > 0 && shown.every(x => x === name), 'El filtro deja solo ese proveedor');
        await chips.first().click();
      }
      await p.evaluate(() => go('proveedores')); await p.locator('#rel-compare').waitFor();
      const prods = await p.evaluate(() => new Set(state.compras.filter(l => l.proveedor && l.productoId).map(l => l.productoId)).size);
      assert.equal(await p.locator('#rel-compare tbody tr').count(), prods, 'Una fila por producto con compras');
      await p.evaluate(() => go('crm')); await p.locator('#rel-segs').waitFor();
      const cnt = async k => Number(await p.locator(`#rel-segs [data-k="${k}"] span`).innerText());
      const total = await cnt('all');
      assert.equal(await cnt('act') + await cnt('risk') + await cnt('lost') + await cnt('none'), total, 'Los segmentos de actividad particionan la cartera');
      const due = await cnt('due');
      await p.locator('#rel-segs [data-k="due"]').click();
      assert.equal(await p.locator('#view-crm tbody tr:not([hidden])').count(), due, 'El filtro muestra los clientes con saldo');
      await p.locator('#rel-segs [data-k="all"]').click();
      const id = await p.locator('[data-rel="sale"]').getAttribute('data-id');
      await p.locator('[data-rel="sale"]').click(); await p.locator('#s-client').waitFor();
      assert.equal(await p.locator('#s-client').inputValue(), id, 'La venta se abre con el cliente de la ficha');
      await p.evaluate(() => closeModal());
    });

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
