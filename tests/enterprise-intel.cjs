// Öken 16 · Enterprise Intelligence: coherencia financiera al céntimo entre Visión global, Resumen de empresa,
// Ventas y cobros y Analítica avanzada; dimensiones, filtros, temas y accesibilidad.
// Ejecutar: node tests/enterprise-intel.cjs   (edición de demostración aislada; no toca datos reales)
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
const check = async (name, fn) => { try { await fn(); results.push({ test: name, pass: true }); } catch (e) { results.push({ test: name, pass: false, error: String(e.stack || e.message).slice(0, 700) }); } };
const ready = p => p.waitForFunction(() => window.OkenNav && window.OkenEnterprise && typeof state !== 'undefined' && state && document.querySelector('.section.active'), {}, { timeout: 20000 });
/* «RD$ 1,234.56» / «−RD$ 5.00» → céntimos */
const cents = t => { const s = String(t).replace(/\s/g, ''); const neg = /^[-−]/.test(s); const v = Math.round(Number(s.replace(/[^0-9.]/g, '')) * 100); return neg ? -v : v; };

async function seed(p) {
  await p.evaluate(() => { const b = document.createElement('button'); b.dataset.ok = 'demo-seed'; b.hidden = true; document.body.append(b); b.click(); });
  await p.waitForFunction(() => state.ventas.length > 100 && !commitBusy, {}, { timeout: 30000 });
}
async function setPeriod(p, value) {
  await p.selectOption('#period-select', value); await p.waitForFunction(v => period === v, value); await p.waitForTimeout(250);
}
/* Cálculo independiente desde «state», sin usar el módulo que se verifica. */
const independent = p => p.evaluate(() => {
  const r = dateRange(period), inR = d => !r || (String(d || '').slice(0, 10) >= r.start && String(d || '').slice(0, 10) <= r.end);
  let collected = 0, spent = 0;
  for (const v of state.ventas) if (v.estado !== 'Anulada') for (const x of v.pagos || []) if (inR(x.fecha)) collected += Math.round(Number(x.monto) * 100);
  for (const e of state.egresos) if (inR(e.fecha)) spent += Math.round(Number(e.monto) * 100);
  return { collected, spent, net: collected - spent };
});

async function run() {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  try {
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 768, serviceWorkers: 'block' });
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.goto(base + '/index.html?edicion=demo'); await ready(p); await seed(p);
      // Un gasto real para que Egresos no sea cero.
      await p.evaluate(() => { state.egresos.push({ id: 'EGR-QA', fecha: today(), concepto: 'Alquiler QA', categoria: 'Operativo', monto: 1234.56 }); });

      for (const per of ['month', 'prev', 'quarter', 'year', 'all']) {
        await check(`${w} · ${per}: Visión global = Resumen = Analítica = cálculo independiente (al céntimo)`, async () => {
          await p.evaluate(() => go('chora')); await setPeriod(p, per);
          const ind = await independent(p);
          const fig = async l => cents(await p.locator('#view-chora .home-hero .home-fig').filter({ has: p.locator(':scope > span', { hasText: new RegExp('^' + l + '$') }) }).locator(':scope > strong').textContent());
          const group = [await fig('Ingresos'), await fig('Egresos'), await fig('Neto')];
          // La demostración tiene una sola empresa con datos legibles: el grupo coincide con ella.
          assert.deepEqual(group, [ind.collected, ind.spent, ind.net], 'Visión global');
          await p.evaluate(() => go('dashboard')); await p.waitForTimeout(200);
          const home = (await p.locator('#view-dashboard .ent-figure strong').allTextContents()).slice(0, 3).map(cents);
          assert.deepEqual(home, [ind.collected, ind.spent, ind.net], 'Resumen de empresa');
          await p.evaluate(() => { OkenEnterprise.setScope('company'); go('inteligencia'); }); await p.waitForTimeout(200);
          await p.locator('[data-ent-dim="financiera"]').click();
          const fin = (await p.locator('#view-inteligencia .ent-figure strong').allTextContents()).slice(0, 3).map(cents);
          assert.deepEqual(fin, [ind.collected, ind.spent, ind.net], 'Analítica financiera');
          const api = await p.evaluate(() => { const t = OkenEnterprise.totals(state, dateRange(period)); return [t.collected, t.spent, t.net]; });
          assert.deepEqual(api, [ind.collected, ind.spent, ind.net], 'OkenEnterprise.totals');
        });
      }
      await check(`${w}: Ventas y cobros cuadra (facturado, cobrado y cartera)`, async () => {
        await setPeriod(p, 'all'); await p.evaluate(() => go('ventas')); await p.waitForTimeout(200);
        const shown = (await p.locator('#view-ventas .ent-figure strong').allTextContents()).map(cents);
        const exp = await p.evaluate(() => { const ok = state.ventas.filter(v => v.estado !== 'Anulada'); const C = x => Math.round(Number(x || 0) * 100); return [ok.reduce((a, v) => a + C(v.total), 0), ok.reduce((a, v) => a + (v.pagos || []).reduce((b, x) => b + C(x.monto), 0), 0), OkenEnterprise.receivables(state).reduce((a, x) => a + x.due, 0)]; });
        assert.deepEqual(shown, exp);
      });
      await check(`${w}: búsqueda del registro filtra y se restablece`, async () => {
        const all = await p.locator('#view-ventas .ent-table--sales tbody tr').count();
        const doc = await p.evaluate(() => state.ventas.find(v => v.estado !== 'Anulada').id);
        await p.fill('#ent-sales-q', doc); await p.waitForTimeout(200);
        assert.equal(await p.locator('#view-ventas .ent-table--sales tbody tr').count(), 1);
        assert.ok(await p.evaluate(() => document.activeElement?.id === 'ent-sales-q'), 'El foco se conserva');
        await p.fill('#ent-sales-q', ''); await p.waitForTimeout(200);
        assert.equal(await p.locator('#view-ventas .ent-table--sales tbody tr').count(), all);
      });
      await check(`${w}: las 8 dimensiones se dibujan en grupo y empresa sin desbordes`, async () => {
        for (const scope of ['group', 'company']) {
          await p.evaluate(s => { OkenEnterprise.setScope(s); go('inteligencia'); }, scope); await p.waitForTimeout(150);
          const dims = await p.$$eval('[data-ent-dim]', x => x.map(e => e.dataset.entDim));
          assert.deepEqual(dims, ['financiera', 'empresarial', 'comercial', 'mercado', 'productos', 'experiencia', 'predictiva', 'ejecutiva']);
          for (const d of dims) {
            await p.locator(`[data-ent-dim="${d}"]`).click(); await p.waitForTimeout(80);
            assert.equal(await p.locator(`[data-ent-dim="${d}"]`).getAttribute('aria-selected'), 'true');
            const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, t: document.querySelector('#view-inteligencia').innerText.length }));
            assert.ok(m.sw <= m.cw + 1 && m.t > 60, `${scope}/${d} ${JSON.stringify(m)}`);
          }
        }
      });
      await check(`${w}: predictiva no proyecta sin 3 meses completos y lo explica`, async () => {
        await p.evaluate(() => { OkenEnterprise.setScope('company'); go('inteligencia'); }); await p.locator('[data-ent-dim="predictiva"]').click();
        const txt = await p.locator('#view-inteligencia').innerText();
        const months = await p.evaluate(() => { const ds = state.ventas.filter(v => v.estado !== 'Anulada').flatMap(v => (v.pagos || []).map(x => String(x.fecha))).concat(state.egresos.map(e => String(e.fecha))).sort(); const cur = today().slice(0, 7); const set = new Set(ds.map(d => d.slice(0, 7)).filter(m => m < cur)); if (ds[0] && Number(ds[0].slice(8, 10)) > 1) set.delete(ds[0].slice(0, 7)); return set.size; });
        if (months < 3) assert.match(txt, /necesita al menos 3 meses completos/);
        else assert.match(txt, /regresión lineal/);
      });
      await check(`${w}: la dimensión empresarial permite bajar a la empresa`, async () => {
        await p.evaluate(() => { OkenEnterprise.setScope('group'); go('inteligencia'); }); await p.locator('[data-ent-dim="empresarial"]').click();
        assert.ok(await p.locator('#view-inteligencia [data-ent-open]').count() >= 1, 'Enlace a la empresa');
      });
      await check(`${w}: ejecutiva enlaza cada hallazgo con su detalle`, async () => {
        await p.locator('[data-ent-dim="ejecutiva"]').click();
        const links = await p.locator('#view-inteligencia .ent-finding [data-ent-go]').count();
        const items = await p.locator('#view-inteligencia .ent-finding').count();
        assert.equal(links, items);
        if (links) { await p.locator('#view-inteligencia .ent-finding [data-ent-go]').first().click(); await p.waitForTimeout(150); assert.ok(['inteligencia', 'ventas', 'inventario'].includes(await p.evaluate(() => view))); }
      });
      for (const theme of ['light', 'dark', 'black']) await check(`${w} · ${theme}: WCAG 2.2 AA en Visión global, Resumen, Ventas y Analítica`, async () => {
        await p.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        await p.evaluate(t => OkenNav.setTheme(t), theme);
        const found = [];
        for (const r of ['chora', 'dashboard', 'ventas', 'inteligencia']) {
          await p.evaluate(r => go(r), r); await p.waitForTimeout(250);
          const v = await p.evaluate(async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(v => v.id + ':' + v.nodes.map(n => n.target.join(' ')).slice(0, 2).join(' | ')));
          for (const x of v) found.push(r + ' → ' + x);
        }
        await p.evaluate(() => OkenNav.setTheme('light'));
        assert.deepEqual(found, []);
      });
      await check(`${w}: sin errores de ejecución`, async () => assert.deepEqual(errs, []));
      await ctx.close();
    }
  } finally { await browser.close(); }
}
run().catch(e => results.push({ test: 'runner', pass: false, error: String(e) })).finally(() => {
  server.close(); fs.writeFileSync(path.join(out, 'enterprise-intel.json'), JSON.stringify(results, null, 2));
  const failed = results.filter(r => !r.pass);
  console.log(JSON.stringify({ total: results.length, passed: results.length - failed.length, failed: failed.length, failures: failed }, null, 2));
  if (failed.length) process.exitCode = 1;
});
