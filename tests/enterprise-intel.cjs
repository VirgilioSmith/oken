// Öken 16–17 · Enterprise y Corporate Intelligence: coherencia financiera al céntimo entre Visión global, Resumen de empresa,
// Ventas y cobros y Analítica avanzada; secciones, conciliaciones, profundización, temas y accesibilidad.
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
      // Sin el grupo de demostración automático: aquí se comprueba una sola empresa con datos sembrados.
      await ctx.addInitScript(() => localStorage.setItem('oken.demo.autoseed', 'off'));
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
          // Analítica avanzada (devengo) concilia con Inicio (caja): cobros + reembolsos del flujo de efectivo = ingresos cobrados.
          await p.evaluate(() => { OkenEnterprise.setScope('company'); const r = dateRange(period) || { start: '2000-01-01', end: today() }; Object.assign(OkenAnalytics.state, { period: 'custom', from: r.start, to: r.end > today() ? today() : r.end, section: 'estados' }); OkenAnalytics.state.sub.estados = 'flujo'; OkenAnalytics.reset(); go('inteligencia'); }); await p.waitForTimeout(250);
          const line = async l => { const row = p.locator('#ax-panel table.ax-st tbody tr').filter({ has: p.locator('th', { hasText: new RegExp('^' + l + '$') }) }); return (await row.count()) ? cents(await row.first().locator('td').first().textContent()) : 0; };
          assert.equal(await line('Cobros a clientes') + await line('Reembolsos a clientes'), ind.collected, 'Analítica · flujo de efectivo');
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
      await check(`${w}: las 9 secciones y sus subsecciones se dibujan en grupo y empresa sin desbordes`, async () => {
        for (const scope of ['group', 'company']) {
          await p.evaluate(s => { OkenEnterprise.setScope(s); Object.assign(OkenAnalytics.state, { period: 'ytd', from: '', to: '' }); OkenAnalytics.reset(); go('inteligencia'); }, scope); await p.waitForTimeout(150);
          const secs = await p.evaluate(() => OkenAnalytics.sections);
          assert.deepEqual(secs, ['panorama', 'estados', 'consolidacion', 'rendimiento', 'capital', 'comercial', 'escenarios', 'inteligencia', 'informes']);
          for (const sec of secs) {
            await p.evaluate(x => { OkenAnalytics.state.section = x; OkenEnterprise.renderIntel(); }, sec);
            const subs = await p.$$eval('[data-ax-sub]', x => x.map(e => e.dataset.axSub));
            for (const sub of subs.length ? subs : [null]) {
              if (sub) await p.evaluate(([x, y]) => { OkenAnalytics.state.sub[x] = y; OkenEnterprise.renderIntel(); }, [sec, sub]);
              const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, t: document.querySelector('#ax-panel').innerText.length, err: document.querySelector('#ax-panel').innerText.includes('No se pudo calcular') }));
              assert.ok(m.sw <= m.cw + 1 && m.t > 40 && !m.err, `${scope}/${sec}/${sub} ${JSON.stringify(m)}`);
            }
          }
        }
      });
      await check(`${w}: los estados financieros cuadran al céntimo (7 conciliaciones en RD$ 0,00)`, async () => {
        await p.evaluate(() => { OkenEnterprise.setScope('company'); Object.assign(OkenAnalytics.state, { section: 'estados', period: 'all' }); OkenAnalytics.state.sub.estados = 'resultados'; OkenAnalytics.reset(); OkenEnterprise.renderIntel(); });
        assert.equal(await p.locator('#ax-panel .ax-checks li').count(), 7);
        assert.equal(await p.locator('#ax-panel .ax-checks .is-bad').count(), 0);
      });
      await check(`${w}: la profundización suma exactamente la línea del estado`, async () => {
        const row = p.locator('#ax-panel table.ax-st tbody tr').filter({ has: p.locator('[data-ax-drill="cogs"]') });
        const shown = cents(await row.locator('td').first().textContent());
        await row.locator('[data-ax-drill]').click(); await p.waitForSelector('.ax-dialog[open]');
        const head = await p.locator('.ax-dialog header p').last().textContent();
        assert.equal(cents(head.split('total')[1].split('·')[0]), Math.abs(shown));
        await p.locator('.ax-dialog [data-ax="close-dlg"]').click(); assert.equal(await p.locator('.ax-dialog').count(), 0);
      });
      await check(`${w}: las proyecciones exigen 6 meses completos y marcan lo estimado`, async () => {
        await p.evaluate(() => { OkenAnalytics.state.section = 'escenarios'; OkenAnalytics.state.sub.escenarios = 'proyecciones'; OkenEnterprise.renderIntel(); });
        const txt = await p.locator('#ax-panel').innerText();
        if (/necesitan al menos 6 meses completos/.test(txt)) return;
        assert.match(txt, /Estrés financiero/); assert.ok(await p.locator('#ax-panel .ax-est').count() > 0);
      });
      await check(`${w}: cada lectura de Inteligencia muestra evidencia, período, fuente y confianza`, async () => {
        await p.evaluate(() => { OkenEnterprise.setScope('group'); OkenAnalytics.state.section = 'inteligencia'; OkenEnterprise.renderIntel(); });
        const items = await p.locator('#ax-panel .ax-ins li').allInnerTexts();
        for (const t of items) assert.match(t, /Fuente: libro contable de Öken · Confianza (Alta|Media|Baja)/);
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

    // Grupo de demostración automático: varias empresas ficticias, cada una íntegra y sumada al céntimo en Inicio.
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.goto(base + '/index.html?edicion=demo');
      await p.waitForFunction(() => localStorage.getItem('oken.demo.group.v4') && window.OkenEnterprise && typeof state !== 'undefined' && state && state.ventas.length > 0, {}, { timeout: 60000 });
      await ready(p); await p.waitForSelector('#view-chora .home-co-figs');
      const data = await p.evaluate(async () => {
        const out = []; const r = dateRange();
        for (const c of choraRead().companies) {
          const x = await new Promise(res => { const q = indexedDB.open(choraDatabaseName(c.id)); q.onsuccess = () => { const conn = q.result; if (!conn.objectStoreNames.contains('database')) { conn.close(); return res(null); } const g = conn.transaction('database').objectStore('database').get('main'); g.onsuccess = () => { conn.close(); res(g.result || null); }; }; });
          if (!x) { out.push({ name: c.name, empty: true }); continue; }
          const keep = state; state = migrate(x); const bad = OkenCore.integrity().filter(k => !k.ok).map(k => k.key); state = keep;
          let collected = 0, spent = 0;
          for (const v of x.ventas) if (v.estado !== 'Anulada') for (const y of v.pagos || []) if (y.fecha >= r.start && y.fecha <= r.end) collected += Math.round(Number(y.monto) * 100);
          for (const e of x.egresos) if (e.fecha >= r.start && e.fecha <= r.end) spent += Math.round(Number(e.monto) * 100);
          out.push({ name: c.name, sales: x.ventas.length, bad, collected, spent });
        }
        return out;
      });
      await check('demo · grupo con varias empresas ficticias (SSS Tactical, teléfonos móviles…)', async () => {
        const names = data.map(x => x.name);
        for (const n of ['SSS Tactical', 'Móvil Express', 'Carga Plus', 'Café Cumbre']) assert.ok(names.includes(n), 'Falta ' + n);
        assert.ok(data.filter(x => x.sales > 100).length >= 5, 'Empresas con historial');
      });
      await check('demo · cada empresa pasa todos los controles de integridad', async () => {
        assert.deepEqual(data.filter(x => !x.empty && x.bad.length).map(x => x.name + ': ' + x.bad.join(',')), []);
      });
      await check('demo · Inicio suma las empresas al céntimo', async () => {
        const fig = async l => cents(await p.locator('#view-chora .home-hero .home-fig').filter({ has: p.locator(':scope > span', { hasText: new RegExp('^' + l + '$') }) }).locator(':scope > strong').textContent());
        const inc = data.reduce((a, x) => a + (x.collected || 0), 0), out = data.reduce((a, x) => a + (x.spent || 0), 0);
        assert.deepEqual([await fig('Ingresos'), await fig('Egresos'), await fig('Neto')], [inc, out, inc - out]);
        assert.equal(await p.locator('#view-chora .home-co').count(), data.length);
      });
      await check('demo · sin errores de ejecución', async () => assert.deepEqual(errs, []));
      await ctx.close();
    }

    // Edición real sin registros: invita a abrir la demostración, sin tocar los datos reales.
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
      const p = await ctx.newPage(); await p.goto(base + '/index.html'); await ready(p);
      await check('real vacía · Inicio ofrece abrir la demostración', async () => {
        await p.evaluate(() => go('chora')); const a = p.locator('#view-chora .home-demo a'); await a.waitFor();
        assert.match(await a.getAttribute('href'), /edicion=demo$/);
      });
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
