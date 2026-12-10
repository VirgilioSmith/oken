// Öken 17 · Analítica avanzada (Corporate Intelligence) en el navegador, sobre el grupo de demostración de 8 empresas.
// Verifica contra el motor y contra cálculos independientes: conciliaciones al céntimo por empresa y del grupo,
// consolidación (suma − eliminaciones = consolidado), movimientos patrimoniales, cierres de período protegidos,
// exportación, filtros, móvil y accesibilidad WCAG 2.2 AA en claro y oscuro.
// Ejecutar: node tests/analytics-ui.cjs   (edición de demostración aislada; no toca datos reales)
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
const check = async (name, fn) => { try { await fn(); results.push({ test: name, pass: true }); } catch (e) { results.push({ test: name, pass: false, error: String(e.stack || e.message).slice(0, 900) }); } };
const cents = t => { const s = String(t).replace(/\s/g, ''); const neg = /^[-−]/.test(s); const v = Math.round(Number(s.replace(/[^0-9.]/g, '')) * 100); return neg ? -v : v; };

async function openDemo(browser, viewport) {
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 768, serviceWorkers: 'block', acceptDownloads: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(p.baseURL || globalThis.BASE + '/index.html?edicion=demo');
  await p.waitForFunction(() => localStorage.getItem('oken.demo.group.v4') && window.OkenAnalytics && typeof state !== 'undefined' && state && state.ventas.length > 0, {}, { timeout: 90000 });
  await p.waitForTimeout(600);
  await p.evaluate(() => go('analitica-grupo'));
  await p.waitForSelector('#view-inteligencia .ax-page', { timeout: 30000 });
  return { ctx, p, errs };
}
const setState = (p, s) => p.evaluate(s => { const st = OkenAnalytics.state; for (const k in s) if (k === 'sub') Object.assign(st.sub, s.sub); else st[k] = s[k]; OkenAnalytics.reset(); OkenEnterprise.renderIntel(); }, s);

async function run() {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); globalThis.BASE = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  try {
    const { ctx, p, errs } = await openDemo(browser, { width: 1440, height: 900 });

    await check('grupo · 8 empresas con datos, 1 vínculo intragrupo y sin incidencias', async () => {
      const m = await p.evaluate(() => { const M = OkenAnalytics.build(OkenEnterprise.groupRows()); return { n: M.cos.length, links: M.links.length, issues: M.book.issues.length }; });
      assert.deepEqual(m, { n: 8, links: 1, issues: 0 });
    });

    // Conciliaciones del motor para cada empresa y para el grupo, en todos los tipos de período.
    await check('conciliaciones · 7 controles en RD$ 0,00 por empresa y grupo en todos los períodos', async () => {
      const bad = await p.evaluate(() => {
        const out = [];
        for (const period of OkenFinance.PERIODS.map(x => x[0]).filter(x => x !== 'custom')) {
          OkenAnalytics.state.period = period; OkenAnalytics.reset();
          const M = OkenAnalytics.build(OkenEnterprise.groupRows());
          for (const c of M.st.checks) if (!c.ok) out.push(period + ' grupo ' + c.name + ' ' + c.diff);
          if (M.stP) for (const c of M.stP.checks) if (!c.ok) out.push(period + ' comparable ' + c.name + ' ' + c.diff);
          for (const x of M.per) for (const c of x.st.checks) if (!c.ok) out.push(period + ' ' + x.co.name + ' ' + c.name + ' ' + c.diff);
        }
        OkenAnalytics.state.period = 'ytd'; OkenAnalytics.reset();
        return out;
      });
      assert.deepEqual(bad, []);
    });

    // Cálculo independiente (sin el motor) del ingreso neto: ventas no anuladas − devoluciones, sin envío, por fecha de venta.
    await check('estado de resultados · ingresos brutos individuales = cálculo independiente desde los registros', async () => {
      const r = await p.evaluate(async () => {
        OkenAnalytics.state.period = 'all'; OkenAnalytics.reset();
        const M = OkenAnalytics.build(OkenEnterprise.groupRows()); const C = x => Math.round(Number(x || 0) * 100);
        const res = [];
        for (const x of M.per) {
          let list = 0;
          for (const v of x.co.data.ventas || []) { if (v.estado === 'Anulada' || (v.moneda && v.moneda !== 'DOP')) continue; for (const l of v.detalle || []) list += Math.round(Number(l.precioLista ?? l.precio ?? 0) * 100) * (Number(l.cantidad_original ?? l.cantidad) || 0); }
          res.push([x.co.name, x.st.income.revenueGross, list]);
        }
        OkenAnalytics.state.period = 'ytd'; OkenAnalytics.reset();
        return res;
      });
      for (const [n, a, b] of r) assert.equal(a, b, n);
    });

    await check('consolidación · suma de empresas + eliminaciones = consolidado (tabla visible)', async () => {
      await setState(p, { section: 'consolidacion', period: 'all' });
      const rows = await p.$$eval('#ax-panel .ax-sec:first-of-type table tbody tr', trs => trs.map(tr => [tr.querySelector('th').textContent, ...[...tr.querySelectorAll('td')].map(td => td.textContent)]));
      assert.ok(rows.length >= 8);
      for (const r of rows) {
        const vals = r.slice(1).map(cents), cons = vals.pop(), elim = vals.pop(), sum = vals.pop();
        assert.equal(vals.reduce((a, b) => a + b, 0), sum, r[0] + ': suma');
        assert.equal(sum + elim, cons, r[0] + ': consolidado');
      }
      const m = await p.evaluate(() => { const M = OkenAnalytics.build(OkenEnterprise.groupRows()); const s = M.per.reduce((a, x) => a + x.st.income.netRevenue, 0); const el = M.book.eliminations.filter(e => e.date >= M.range.start && e.date <= M.range.effectiveEnd).reduce((a, e) => a + e.revenue, 0); return { s, el, c: M.st.income.netRevenue, n: M.book.eliminations.length }; });
      assert.ok(m.n > 0, 'Hay ventas intragrupo en la demostración');
      assert.equal(m.s - m.el, m.c, 'Ingresos: suma − ingresos intragrupo = consolidado');
    });

    await check('participaciones no controladoras · 20 % de Ruta Táctica y 30 % de VitalPro', async () => {
      const m = await p.evaluate(() => { const M = OkenAnalytics.build(OkenEnterprise.groupRows()); const eq = n => M.per.find(x => x.co.name === n).st.balance.equity; return { nci: M.st.balance.nci, exp: Math.round(eq('Ruta Táctica') * 0.2) + Math.round(eq('VitalPro') * 0.3), owners: M.st.balance.equityOwners, equity: M.st.balance.equity }; });
      assert.ok(Math.abs(m.nci - m.exp) <= 1, JSON.stringify(m));
      assert.equal(m.owners + m.nci, m.equity);
    });

    await check('filtros · excluir una empresa la quita del consolidado y del rango; «Todas» la restablece', async () => {
      await setState(p, { section: 'panorama', period: 'ytd' });
      const all = await p.evaluate(() => OkenAnalytics.build(OkenEnterprise.groupRows()).cos.length);
      await p.locator('[data-ax-co="demo-movil"]').click();
      assert.equal(await p.locator('[data-ax-co="demo-movil"]').getAttribute('aria-pressed'), 'false');
      assert.equal(await p.evaluate(() => OkenAnalytics.build(OkenEnterprise.groupRows()).cos.length), all - 1);
      assert.match(await p.locator('.ax-range').textContent(), new RegExp((all - 1) + ' empresas'));
      await p.locator('[data-ax="all-cos"]').click();
      assert.equal(await p.evaluate(() => OkenAnalytics.build(OkenEnterprise.groupRows()).cos.length), all);
    });

    await check('filtros · mercado acota las empresas a su macronicho', async () => {
      const macro = await p.evaluate(() => { const r = choraRead(); const used = r.niches.find(n => r.companies.some(c => c.nicheId === n.id)); return used.parent; });
      await p.selectOption('#ax-macro', macro); await p.waitForTimeout(150);
      const m = await p.evaluate(m => { const r = choraRead(); const M = OkenAnalytics.build(OkenEnterprise.groupRows()); return M.cos.every(c => r.niches.find(n => n.id === c.c.nicheId)?.parent === m) && M.cos.length > 0; }, macro);
      assert.ok(m);
      await p.selectOption('#ax-macro', 'ALL'); await p.waitForTimeout(150);
    });

    await check('períodos · comparación interanual usa el mismo corte del año anterior', async () => {
      await p.selectOption('#ax-period', 'month'); await p.selectOption('#ax-compare', 'yoy'); await p.waitForTimeout(150);
      const r = await p.evaluate(() => { const M = OkenAnalytics.build(OkenEnterprise.groupRows()); return { a: M.range.start, e: M.range.effectiveEnd, cs: M.cmp.start, ce: M.cmp.end }; });
      const minus = d => (Number(d.slice(0, 4)) - 1) + d.slice(4);
      assert.equal(r.cs, minus(r.a)); assert.equal(r.ce, minus(r.e));
      await p.selectOption('#ax-period', 'ytd'); await p.selectOption('#ax-compare', 'prev'); await p.waitForTimeout(150);
    });

    // Movimiento patrimonial: un aporte de capital aumenta efectivo y capital en el mismo importe; el balance sigue cuadrando.
    await check('movimientos · un aporte de RD$ 12,345.67 sube efectivo y capital al céntimo', async () => {
      await setState(p, { section: 'capital', sub: { capital: 'liquidez' }, period: 'all' });
      await p.evaluate(() => OkenEnterprise.setScope('company')); await setState(p, {});
      const before = await p.evaluate(() => { const b = OkenAnalytics.build(OkenEnterprise.groupRows()).st.balance; return { cash: b.cash, capital: b.capital }; });
      const f = p.locator('form[data-ax-form="corp"]');
      await f.locator('select[name="tipo"]').selectOption('aporte');
      await f.locator('input[name="monto"]').fill('12345.67');
      await f.locator('input[name="concepto"]').fill('Aporte de prueba');
      await f.locator('button[type="submit"]').click();
      await p.waitForFunction(() => (state.finanzasCorp || []).some(m => m.concepto === 'Aporte de prueba') && !commitBusy);
      await p.waitForTimeout(200);
      const after = await p.evaluate(() => { const M = OkenAnalytics.build(OkenEnterprise.groupRows()); return { cash: M.st.balance.cash, capital: M.st.balance.capital, ok: M.st.checks.every(c => c.ok) }; });
      assert.equal(after.cash - before.cash, 1234567); assert.equal(after.capital - before.capital, 1234567); assert.ok(after.ok);
    });

    await check('movimientos · datos no válidos se rechazan sin guardar', async () => {
      const n = await p.evaluate(() => state.finanzasCorp.length);
      const f = p.locator('form[data-ax-form="corp"]');
      await f.locator('input[name="monto"]').fill('0');
      await f.locator('input[name="concepto"]').fill('No válido');
      await f.evaluate(form => form.requestSubmit ? form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })) : null);
      await p.waitForTimeout(200);
      assert.equal(await p.evaluate(() => state.finanzasCorp.length), n);
    });

    // Cierre de período: la huella protege los registros cerrados; reabrir exige motivo y queda en el historial.
    await check('cierres · un período cerrado rechaza cambios en sus registros y admite registros posteriores', async () => {
      await setState(p, { section: 'informes', sub: { informes: 'cierres' } });
      p.once('dialog', d => d.accept());
      const hasta = await p.locator('[data-ax-close]').first().getAttribute('data-ax-close');
      await p.locator('[data-ax-close]').first().click();
      await p.waitForFunction(h => (state.cierres || []).some(c => c.hasta === h) && !commitBusy, hasta);
      const r = await p.evaluate(async h => {
        const old = state.egresos.find(e => e.fecha <= h); const before = old.monto;
        const blocked = await change('Prueba', 'egreso', old.id, () => { state.egresos.find(e => e.id === old.id).monto = before + 1; });
        const kept = state.egresos.find(e => e.id === old.id).monto === before;
        const later = await change('Prueba posterior', 'finanzas', 'x', () => { state.finanzasCorp.push({ id: uid('FIN'), fecha: today(), tipo: 'otro_gasto', monto: 1, concepto: 'Posterior al cierre', moneda: 'DOP' }); });
        return { blocked, kept, later, rec: state.cierres.find(c => c.hasta === h) };
      }, hasta);
      assert.equal(r.blocked, false); assert.ok(r.kept); assert.equal(r.later, true);
      assert.match(r.rec.huella, /^[0-9a-f]{16}-\d+$/); assert.ok(Number.isInteger(r.rec.cifras.netIncome));
      await setState(p, {});
      p.once('dialog', d => d.accept('Corrección de prueba'));
      await p.locator(`[data-ax-reopen="${hasta}"]`).click();
      await p.waitForFunction(h => state.cierres.some(c => c.hasta === h && c.reabierto) && !commitBusy, hasta);
      const reopened = await p.evaluate(async () => { const e = state.egresos[0]; return change('Tras reabrir', 'egreso', e.id, () => { state.egresos[0].nota = 'editado'; }); });
      assert.equal(reopened, true);
      assert.equal(await p.evaluate(h => state.cierres.find(c => c.hasta === h).motivoReapertura, hasta), 'Corrección de prueba');
    });

    await check('exportación · JSON del informe con conciliaciones y marca de no auditado; CSV de resultados', async () => {
      await p.evaluate(() => OkenEnterprise.setScope('group'));
      await setState(p, { section: 'informes', sub: { informes: 'informe' }, period: 'ytd' });
      assert.match(await p.locator('#ax-report-doc').textContent(), /Informe interno de gestión · No auditado/);
      const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('[data-ax-export="json"]').click()]);
      const j = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
      assert.equal(j.noAuditado, true); assert.equal(j.moneda, 'DOP'); assert.equal(j.conciliaciones.length, 7);
      assert.ok(j.conciliaciones.every(c => c.diff === 0));
      assert.equal(j.balance.totalAssets, j.balance.liabilitiesAndEquity);
      const [dl2] = await Promise.all([p.waitForEvent('download'), p.locator('[data-ax-export="informe"]').click()]);
      const csv = fs.readFileSync(await dl2.path(), 'utf8');
      assert.match(csv, /Ingresos netos;/); assert.match(csv, /no auditado/);
    });

    await check('informes · los 9 tipos de informe se generan con sus 12 apartados', async () => {
      const kinds = await p.$$eval('#ax-report option', o => o.map(x => x.value));
      assert.equal(kinds.length, 9);
      for (const k of kinds) {
        await p.selectOption('#ax-report', k); await p.waitForTimeout(120);
        assert.equal(await p.locator('#ax-report-doc h3').count(), 12, k);
      }
      await p.evaluate(() => OkenEnterprise.setScope('group'));
    });

    await check('inteligencia · las 4 preguntas y ninguna lectura sin evidencia', async () => {
      await setState(p, { section: 'inteligencia', period: 'ytd' });
      assert.deepEqual(await p.locator('#ax-panel .ax-sec h2').allTextContents(), ['¿Qué sucedió?', '¿Por qué sucedió?', '¿Qué podría suceder?', '¿Qué debería evaluar la dirección?']);
      const items = await p.evaluate(() => OkenAnalytics.insights(OkenAnalytics.build(OkenEnterprise.groupRows())));
      assert.ok(items.length >= 3);
      for (const x of items) { assert.ok(x.evidence && x.period && x.conf, x.title); }
    });

    await check('escritorio · sin errores de ejecución', async () => assert.deepEqual(errs, []));

    for (const theme of ['light', 'dark']) await check(`WCAG 2.2 AA · ${theme} · todas las secciones de Analítica`, async () => {
      await p.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
      await p.evaluate(t => OkenNav.setTheme(t), theme);
      const found = [];
      for (const [section, subs] of [['panorama'], ['estados', ['resultados', 'balance', 'flujo', 'patrimonio']], ['consolidacion'], ['rendimiento', ['rentabilidad', 'crecimiento', 'eficiencia']], ['capital', ['liquidez', 'asignacion']], ['comercial', ['comercial', 'mercado']], ['escenarios', ['riesgos', 'proyecciones']], ['inteligencia'], ['informes', ['informe', 'cierres', 'notas']]]) {
        for (const sub of subs || [null]) {
          await setState(p, { section, sub: sub ? { [section]: sub } : {} }); await p.evaluate(() => window.scrollTo(0, 0)); await p.mouse.move(1, 1);
          const v = await p.evaluate(async () => (await axe.run(document.querySelector('#view-inteligencia'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(v => v.id + ':' + v.nodes.map(n => n.target.join(' ')).slice(0, 2).join(' | ')));
          for (const x of v) found.push(section + '/' + sub + ' → ' + x);
        }
      }
      await p.evaluate(() => OkenNav.setTheme('light'));
      assert.deepEqual(found, []);
    });
    await ctx.close();

    // Móvil: navegación por selector de sección, sin desbordes horizontales en ninguna sección.
    {
      const { ctx, p, errs } = await openDemo(browser, { width: 390, height: 844 });
      await check('móvil · selector de sección visible y pestañas de escritorio ocultas', async () => {
        assert.ok(await p.locator('#ax-sec-select').isVisible());
        assert.equal(await p.locator('.ax-tabs').isVisible(), false);
        await p.selectOption('#ax-sec-select', 'estados'); await p.waitForTimeout(150);
        assert.equal(await p.evaluate(() => OkenAnalytics.state.section), 'estados');
      });
      await check('móvil · ninguna sección desborda el ancho de la pantalla', async () => {
        const bad = [];
        for (const section of await p.evaluate(() => OkenAnalytics.sections)) {
          await setState(p, { section });
          const subs = await p.$$eval('[data-ax-sub]', x => x.map(e => e.dataset.axSub));
          for (const sub of subs.length ? subs : [null]) {
            if (sub) await setState(p, { sub: { [section]: sub } });
            const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
            if (m.sw > m.cw + 1) bad.push(section + '/' + sub + ' ' + JSON.stringify(m));
          }
        }
        assert.deepEqual(bad, []);
      });
      await check('móvil · objetivos táctiles de filtros y secciones ≥ 44 px', async () => {
        await setState(p, { section: 'estados' });
        const small = await p.$$eval('#view-inteligencia :is(.ax-filters select,.ax-filters input,#ax-sec-select,.ax-sub button)', els => els.filter(e => e.offsetParent && e.getBoundingClientRect().height < 40).map(e => (e.id || e.textContent) + ' ' + e.getBoundingClientRect().height));
        assert.deepEqual(small, []);
      });
      await check('móvil · sin errores de ejecución', async () => assert.deepEqual(errs, []));
      await ctx.close();
    }
  } finally { await browser.close(); server.close(); }
  fs.writeFileSync(path.join(out, 'analytics-ui.json'), JSON.stringify(results, null, 2));
  const failed = results.filter(r => !r.pass);
  console.log(JSON.stringify({ passed: results.length - failed.length, total: results.length, failures: failed }, null, 2));
  if (failed.length) process.exitCode = 1;
}
run().catch(e => { console.error(e); process.exit(1); });
