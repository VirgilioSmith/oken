const { chromium } = require('playwright');
const OUT = process.env.SHOTS || require('path').join(__dirname, 'shots') + '/';
require('fs').mkdirSync(OUT, { recursive: true });
const URL = process.env.URL || 'http://localhost:4173/';
const errs = [];
async function smallTargets(page) {
  return page.evaluate(() => [...document.querySelectorAll('button, input, select, [role=radio], [role=tab]')]
    .filter(e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && s.visibility !== 'hidden' && (r.width < 47.5 || r.height < 47.5); })
    .map(e => `${e.tagName} "${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30)}" ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
}
const check = (c, m) => { if (!c) { errs.push(m); console.log('FAIL', m); } else console.log('ok  ', m); };
(async () => {
  const b = await chromium.launch();
  // ---------- MÓVIL ----------
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('pageerror ' + e.message));
  p.on('console', m => m.type() === 'error' && errs.push('console ' + m.text()));
  await p.goto(URL);
  await p.waitForTimeout(250); await p.screenshot({ path: OUT + 'm1-catalogo.png' });
  check((await smallTargets(p)).length === 0, 'móvil catálogo: objetivos ≥48 ' + JSON.stringify(await smallTargets(p)));
  // Latte con variante Grande + avena
  await p.getByRole('button', { name: /^Latte/ }).click();
  await p.getByRole('radio', { name: /Grande/ }).click();
  await p.getByRole('checkbox', { name: /avena/ }).click();
  await p.waitForTimeout(250); await p.screenshot({ path: OUT + 'm2-variantes.png' });
  check((await smallTargets(p)).length === 0, 'móvil variantes: objetivos ≥48 ' + JSON.stringify(await smallTargets(p)));
  await p.getByRole('button', { name: /^Añadir ·/ }).click();
  await p.getByRole('button', { name: /^Croissant/ }).click();
  await p.getByRole('button', { name: /^Croissant/ }).click();
  // Latte 4.75+1.00+0.75 = 6.50 ; croissant 2×3.75 = 7.50 ; subtotal 14.00 ; tax 8.25% = 1.155 → 1.16 ; total 15.16
  const bar = await p.getByRole('button', { name: /Ver ticket y cobrar/ }).textContent();
  check(bar.includes('$15.16') && bar.includes('3 artículos'), 'barra móvil: ' + bar);
  await p.getByRole('button', { name: /Ver ticket y cobrar/ }).click();
  // descuento 10% → 1.40 ; taxable 12.60 ; tax 1.0395 → 1.04 ; tip 18% of 14.00 = 2.52 ; total 16.16
  await p.getByRole('button', { name: '+ Añadir descuento' }).click();
  await p.getByRole('button', { name: '10%' }).click();
  await p.getByRole('button', { name: 'Aplicar descuento' }).click();
  await p.getByRole('radio', { name: /^18%/ }).click();
  await p.waitForTimeout(250); await p.screenshot({ path: OUT + 'm3-ticket.png' });
  check((await smallTargets(p)).length === 0, 'móvil ticket: objetivos ≥48 ' + JSON.stringify(await smallTargets(p)));
  const cobrar = p.getByRole('button', { name: /^Cobrar \$/ });
  check((await cobrar.textContent()).includes('$16.16'), 'total ticket con desc+tax+tip: ' + await cobrar.textContent());
  await cobrar.click();
  await p.waitForTimeout(250); await p.screenshot({ path: OUT + 'm4-metodos.png' });
  await p.getByRole('button', { name: /^Efectivo/ }).click();
  await p.getByRole('button', { name: '$20.00' }).click();
  await p.waitForTimeout(250); await p.screenshot({ path: OUT + 'm5-efectivo.png' });
  check((await p.locator('[aria-live=polite]').last().textContent()).includes('$3.84'), 'cambio $3.84');
  check((await smallTargets(p)).length === 0, 'móvil efectivo: objetivos ≥48 ' + JSON.stringify(await smallTargets(p)));
  await p.getByRole('button', { name: 'Confirmar efectivo' }).click();
  await p.getByRole('radio', { name: 'Email' }).click();
  await p.getByPlaceholder('cliente@ejemplo.com').fill('ana@example.com');
  await p.getByRole('button', { name: 'Enviar' }).click();
  await p.waitForTimeout(250); await p.screenshot({ path: OUT + 'm6-confirmacion.png' });
  await p.getByRole('button', { name: 'Nueva venta' }).click();
  // stock croissant 12 → 10
  const cro = await p.getByRole('button', { name: /^Croissant/ }).getAttribute('aria-label');
  check(cro.includes('10 en stock'), 'stock descontado: ' + cro);
  // Tap to Pay
  await p.getByRole('button', { name: /^Limonada/ }).click();
  await p.getByRole('button', { name: /Ver ticket y cobrar/ }).click();
  await p.getByRole('radio', { name: /Sin\s*propina/  }).click();
  await p.getByRole('button', { name: /^Cobrar \$/ }).click();
  await p.getByRole('button', { name: /^Tap to Pay/ }).click();
  await p.waitForTimeout(400);
  await p.waitForTimeout(250); await p.screenshot({ path: OUT + 'm7-tap.png' });
  await p.getByText('Venta completada').waitFor({ timeout: 5000 });
  check(await p.getByText(/•••• \d{4}/).count() > 0, 'tap to pay pagado con etiqueta');
  await p.getByRole('button', { name: 'Nueva venta' }).click();
  // Transacciones + reembolso parcial de la primera (#1001): 1 croissant
  await p.getByRole('navigation', { name: 'Principal' }).last().getByRole('button', { name: 'Transacciones' }).click();
  await p.waitForTimeout(250); await p.screenshot({ path: OUT + 'm8-transacciones.png' });
  await p.getByRole('button', { name: /#1001/ }).click();
  await p.getByRole('button', { name: 'Reembolsar' }).click();
  await p.getByRole('button', { name: 'Más Croissant' }).click();
  await p.getByPlaceholder('Ej.: producto equivocado').fill('Cliente no lo quiso');
  await p.waitForTimeout(250); await p.screenshot({ path: OUT + 'm9-reembolso.png' });
  // croissant 375 ; discount prorrateado 37.5→? ; check UI amount label exists
  const rf = await p.getByRole('button', { name: /^Reembolsar \$/ }).textContent();
  console.log('   refund button:', rf);
  await p.getByRole('button', { name: /^Reembolsar \$/ }).click();
  await p.getByText('Reembolso parcial').first().waitFor();
  await p.waitForTimeout(250); await p.screenshot({ path: OUT + 'm10-detalle.png' });
  check(await p.getByText('Cliente no lo quiso').count() === 1, 'reembolso registrado sin borrar la venta');
  // Catálogo: crear producto
  await p.keyboard.press('Escape');
  await p.getByRole('navigation', { name: 'Principal' }).last().getByRole('button', { name: 'Catálogo' }).click();
  await p.getByRole('button', { name: /Nuevo/ }).click();
  await p.locator('[role=dialog] input').nth(0).fill('Té chai');
  await p.locator('[role=dialog] input').nth(1).fill('caf-009');
  await p.locator('[role=dialog] input').nth(2).fill('4.25');
  await p.waitForTimeout(250); await p.screenshot({ path: OUT + 'm11-producto.png' });
  await p.getByRole('button', { name: /^Guardar/ }).click();
  check(await p.getByText('CAF-009').count() === 1, 'producto creado');
  await p.getByRole('navigation', { name: 'Principal' }).last().getByRole('button', { name: 'Más' }).click();
  await p.waitForTimeout(250); await p.screenshot({ path: OUT + 'm12-mas.png', fullPage: true });
  check((await smallTargets(p)).length === 0, 'móvil más: objetivos ≥48 ' + JSON.stringify(await smallTargets(p)));
  // persistencia
  await p.reload();
  await p.getByRole('navigation', { name: 'Principal' }).last().getByRole('button', { name: 'Transacciones' }).click();
  check(await p.getByRole('button', { name: /#1002/ }).count() === 1, 'persistencia tras recargar');
  // Teclado
  await p.getByRole('navigation', { name: 'Principal' }).last().getByRole('button', { name: 'Cobrar' }).click();
  await p.getByRole('radio', { name: 'Teclado' }).click();
  for (const k of ['1', '2', '5', '0']) await p.getByRole('button', { name: k, exact: true }).click();
  await p.getByPlaceholder('Añadir nota (opcional)').fill('Propina de catering');
  await p.waitForTimeout(250); await p.screenshot({ path: OUT + 'm13-teclado.png' });
  check((await smallTargets(p)).length === 0, 'móvil teclado: objetivos ≥48 ' + JSON.stringify(await smallTargets(p)));
  await p.getByRole('button', { name: 'Añadir al ticket' }).click();
  check((await p.getByRole('button', { name: /Ver ticket y cobrar/ }).textContent()).includes('$13.53'), 'teclado $12.50 + tax = $13.53');
  // scroll horizontal
  check(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'sin desbordamiento horizontal');
  await ctx.close();

  // ---------- TABLET ----------
  const t = await (await b.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true })).newPage();
  t.on('pageerror', e => errs.push('pageerror ' + e.message));
  await t.goto(URL);
  await t.getByRole('button', { name: /^Cappuccino/ }).click();
  await t.getByRole('button', { name: /^Añadir ·/ }).click();
  await t.getByRole('button', { name: /^Bagel/ }).click();
  await t.getByRole('button', { name: /^Avocado/ }).click();
  await t.getByRole('checkbox', { name: /Huevo/ }).click();
  await t.getByRole('button', { name: /^Añadir ·/ }).click();
  await t.getByRole('radio', { name: /^20%/ }).click();
  await t.waitForTimeout(250); await t.screenshot({ path: OUT + 't1-split.png' });
  const w = await t.evaluate(() => { const a = document.querySelector('aside').getBoundingClientRect().width; const m = document.querySelector('main').getBoundingClientRect().width; return a / m; });
  check(Math.abs(w - 0.35) < 0.02, 'split ticket 35% → ' + w.toFixed(3));
  check((await smallTargets(t)).length === 0, 'tablet: objetivos ≥48 ' + JSON.stringify(await smallTargets(t)));
  await t.getByRole('button', { name: /^Cobrar \$/ }).click();
  await t.getByRole('button', { name: /^Enlace de pago/ }).click();
  await t.getByRole('button', { name: 'Crear enlace' }).click();
  await t.getByText('Pendiente de pago').waitFor({ timeout: 5000 });
  await t.waitForTimeout(250); await t.screenshot({ path: OUT + 't2-enlace.png' });
  await t.getByRole('button', { name: 'Simular pago' }).click();
  await t.getByRole('button', { name: 'Nueva venta' }).click();
  // Rechazo simulado con lector BT
  await t.getByRole('navigation', { name: 'Principal' }).first().getByRole('button', { name: 'Más' }).click();
  await t.getByRole('switch', { name: /Simular tarjeta rechazada/ }).click();
  await t.waitForTimeout(250); await t.screenshot({ path: OUT + 't3-mas.png' });
  await t.getByRole('navigation', { name: 'Principal' }).first().getByRole('button', { name: 'Cobrar' }).click();
  await t.getByRole('button', { name: /^Agua mineral/ }).click();
  await t.getByRole('button', { name: /^Cobrar \$/ }).click();
  await t.getByRole('button', { name: /^Lector Bluetooth/ }).click();
  await t.getByText('No se pudo cobrar').waitFor({ timeout: 5000 });
  await t.waitForTimeout(250); await t.screenshot({ path: OUT + 't4-rechazo.png' });
  check(true, 'rechazo simulado mostrado');
  await t.getByRole('navigation', { name: 'Principal' }).first().evaluate(() => 0);
  await b.close();
  console.log(errs.length ? '\nERRORES:\n' + errs.join('\n') : '\nTODO OK');
})().catch(e => { console.error(e); process.exit(1); });
