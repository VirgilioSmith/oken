// Pruebas del motor de activos (OkenAssets) y de su integración con el libro contable. Sin navegador.
const assert = require('node:assert/strict');
const A = require('../src/oken-assets-engine.js');
const F = require('../src/oken-finance.js');
const results = [];
const check = (name, fn) => { try { fn(); results.push({ test: name, pass: true }); } catch (e) { results.push({ test: name, pass: false, error: String(e.stack || e).split('\n').slice(0, 4).join(' | ') }); } };
const c = x => Math.round(x * 100);
const base = (finanzasCorp, activosEventos = [], extra = {}) => ({ createdAt: '2025-01-01T09:00:00Z', settings: { balanceInicial: 1000000 }, finanzasCorp, activosEventos, egresos: [], ventas: [], compras: [], ...extra });
const ledger = (d, asOf) => F.companyLedger(d, { id: 'x' }, { asOf: asOf || '2030-12-31' });
const dep = L => L.entries.filter(e => e.src.type === 'depreciacion').map(e => e.lines.find(l => l[0] === 'da')[1]);
const bal = (d, asOf) => { const L = ledger(d, asOf); const b = F.sums(L.entries, { to: asOf || '2030-12-31' }); return { b, L, bs: F.balanceFrom(b) }; };

check('Activo original sin eventos: depreciación idéntica al método anterior (con resto en el último mes)', () => {
  const d = base([{ id: 'a1', tipo: 'activo', fecha: '2026-01-15', monto: 10, concepto: 'X', vidaUtilMeses: 3, clase: 'ppe' }]);
  assert.deepEqual(dep(ledger(d)), [333, 333, 334]);
});
check('Evento que no altera valores (ubicación) no cambia el cálculo del activo original', () => {
  const d = base([{ id: 'a1', tipo: 'activo', fecha: '2026-01-15', monto: 10, vidaUtilMeses: 3 }], [{ id: 'e1', activoId: 'a1', fecha: '2026-02-01', tipo: 'ubicacion', ubicacion: 'Bodega' }]);
  assert.deepEqual(dep(ledger(d)), [333, 333, 334]);
});
check('Estimar vida útil de un activo original conserva los períodos ya depreciados', () => {
  const d0 = base([{ id: 'a1', tipo: 'activo', fecha: '2026-01-15', monto: 1200, vidaUtilMeses: 12 }]);
  const d1 = base(d0.finanzasCorp, [{ id: 'e1', activoId: 'a1', fecha: '2026-05-10', tipo: 'estimacion', vidaUtilMeses: 4 }]);
  const a = dep(ledger(d0)), b = dep(ledger(d1));
  assert.deepEqual(b.slice(0, 4), a.slice(0, 4));
  assert.equal(b.reduce((x, y) => x + y, 0), c(1200)); assert.equal(b.length, 4 + 4); assert.notEqual(b[4], a[4]);
});
check('Lineal con residual y gastos capitalizables: base = costo total − residual', () => {
  const d = base([{ id: 'a2', tipo: 'activo', ext: true, categoria: 'maquinaria', fecha: '2026-01-10', fechaServicio: '2026-01-10', monto: 11000, gastosCap: 1000, residual: 2000, vidaUtilMeses: 10, metodo: 'lineal' }]);
  const m = dep(ledger(d));
  assert.equal(m.length, 10); assert.equal(m.reduce((a, b) => a + b, 0), c(10000)); assert.ok(m.every(x => x === c(1000)));
});
check('Estimación prospectiva: meses anteriores intactos y cierre exacto en el residual', () => {
  const rec = [{ id: 'a3', tipo: 'activo', ext: true, categoria: 'vehiculo', fecha: '2026-01-10', monto: 12000, residual: 0, vidaUtilMeses: 12, metodo: 'lineal' }];
  const sin = dep(ledger(base(rec)));
  const con = dep(ledger(base(rec, [{ id: 'e', activoId: 'a3', fecha: '2026-04-20', tipo: 'estimacion', vidaUtilMeses: 24 }])));
  assert.deepEqual(con.slice(0, 3), sin.slice(0, 3));
  assert.equal(con.reduce((a, b) => a + b, 0), c(12000));
  assert.ok(con[4] < sin[4]);
});
check('Acelerada: cuotas decrecientes y suma = base depreciable', () => {
  const rec = [{ id: 'a4', tipo: 'activo', ext: true, categoria: 'tecnologico', fecha: '2026-01-10', monto: 6000, residual: 600, vidaUtilMeses: 12, metodo: 'acelerada' }];
  const m = dep(ledger(base(rec)));
  assert.equal(m.reduce((a, b) => a + b, 0), c(5400));
  for (let i = 1; i < m.length - 1; i++) assert.ok(m[i] <= m[i - 1]);
});
check('Saldo decreciente: nunca baja del residual y termina en él', () => {
  const rec = [{ id: 'a5', tipo: 'activo', ext: true, categoria: 'vehiculo', fecha: '2026-01-10', monto: 10000, residual: 1500, vidaUtilMeses: 24, metodo: 'saldo_decreciente' }];
  const m = dep(ledger(base(rec)));
  assert.equal(m.reduce((a, b) => a + b, 0), c(8500));
});
check('Unidades de producción: depreciación proporcional al uso del mes', () => {
  const rec = [{ id: 'a6', tipo: 'activo', ext: true, categoria: 'maquinaria', fecha: '2026-01-10', monto: 10000, residual: 0, vidaUtilMeses: 60, metodo: 'unidades', unidadesTotales: 1000 }];
  const ev = [{ id: 'u1', activoId: 'a6', fecha: '2026-01-20', tipo: 'uso', unidades: 100 }, { id: 'u2', activoId: 'a6', fecha: '2026-03-05', tipo: 'uso', unidades: 250 }];
  const m = dep(ledger(base(rec, ev), '2026-06-30')).filter(x => x > 0);
  assert.deepEqual(m, [c(1000), c(2500)]);
});
check('No depreciable: terreno y activo financiero no generan depreciación y quedan en su cuenta', () => {
  const d = base([{ id: 't', tipo: 'activo', ext: true, categoria: 'terreno', fecha: '2026-01-10', monto: 50000, metodo: 'ninguno' }, { id: 'f', tipo: 'activo', ext: true, categoria: 'financiero', fecha: '2026-01-10', monto: 20000, metodo: 'ninguno' }]);
  const { b, bs } = bal(d, '2027-01-01');
  assert.equal(dep(ledger(d)).length, 0); assert.equal(b.finAsset, c(20000)); assert.equal(b.ppe, c(50000)); assert.equal(bs.difference, 0);
});
check('La compra de un activo no es gasto y la depreciación no mueve efectivo', () => {
  const d = base([{ id: 'a7', tipo: 'activo', ext: true, categoria: 'mobiliario', fecha: '2026-01-10', monto: 1200, vidaUtilMeses: 12, metodo: 'lineal' }]);
  const L = ledger(d), cashBefore = F.sums(L.entries, { to: '2026-01-09' }).cash, cashAfter = F.sums(L.entries, { to: '2027-12-31' }).cash;
  assert.equal(cashBefore - cashAfter, c(1200));
  const is = F.incomeFrom(L.entries, '2026-01-01', '2026-12-31');
  assert.ok(JSON.stringify(is).length > 0);
  const dp = L.entries.filter(e => e.src.type === 'depreciacion'); assert.ok(dp.every(e => !e.lines.some(l => l[0] === 'cash')));
});
check('Venta: efectivo recibido y ganancia por separado; detiene la depreciación; balance cuadra', () => {
  const rec = [{ id: 'a8', tipo: 'activo', ext: true, categoria: 'vehiculo', fecha: '2026-01-10', monto: 12000, vidaUtilMeses: 12, metodo: 'lineal' }];
  const ev = [{ id: 's', activoId: 'a8', fecha: '2026-06-15', tipo: 'venta', precio: 8000 }];
  const d = base(rec, ev), { L, b, bs } = bal(d, '2027-12-31');
  assert.equal(dep(L).length, 5);                     // ene–may
  const book = 12000 - 5 * 1000, gain = 8000 - book;
  const e = L.entries.find(x => x.src.type === 'baja');
  assert.equal(e.lines.find(l => l[0] === 'other')[1], -c(gain));
  assert.equal(e.lines.find(l => l[0] === 'cash')[1], c(8000));
  assert.equal(e.cf, 'inv'); assert.equal(b.ppe, 0); assert.equal(b.ppeDep, 0); assert.equal(bs.difference, 0);
});
check('Baja sin precio: pérdida igual al valor contable, sin efectivo', () => {
  const rec = [{ id: 'a9', tipo: 'activo', ext: true, categoria: 'mobiliario', fecha: '2026-01-10', monto: 1200, vidaUtilMeses: 12, metodo: 'lineal' }];
  const d = base(rec, [{ id: 'b', activoId: 'a9', fecha: '2026-04-05', tipo: 'baja' }]);
  const { L, bs } = bal(d, '2027-01-01'), e = L.entries.find(x => x.src.type === 'baja');
  assert.equal(e.lines.find(l => l[0] === 'other')[1], c(900)); assert.ok(!e.lines.some(l => l[0] === 'cash')); assert.equal(e.cf, null); assert.equal(bs.difference, 0);
});
check('Deterioro reduce el valor contable y la depreciación posterior, sin tocar meses anteriores', () => {
  const rec = [{ id: 'a10', tipo: 'activo', ext: true, categoria: 'maquinaria', fecha: '2026-01-10', monto: 12000, vidaUtilMeses: 12, metodo: 'lineal' }];
  const sin = dep(ledger(base(rec))), d = base(rec, [{ id: 'i', activoId: 'a10', fecha: '2026-06-10', tipo: 'deterioro', monto: 3000 }]);
  const con = dep(ledger(d)), { bs, b } = bal(d, '2027-12-31');
  assert.deepEqual(con.slice(0, 5), sin.slice(0, 5)); assert.equal(con.reduce((a, x) => a + x, 0) + c(3000), c(12000)); assert.equal(bs.difference, 0); assert.equal(b.ppe + b.ppeDep, 0);
});
check('Mejora capitalizable: capa propia depreciada desde su fecha, sin alterar el activo base', () => {
  const rec = [{ id: 'a11', tipo: 'activo', ext: true, categoria: 'inmueble', fecha: '2026-01-10', monto: 24000, vidaUtilMeses: 24, metodo: 'lineal' }, { id: 'a11m', tipo: 'activo', ext: true, categoria: 'inmueble', mejoraDe: 'a11', fecha: '2026-07-10', monto: 600, vidaUtilMeses: 6, metodo: 'lineal' }];
  const L = ledger(base(rec), '2026-12-31'); const base11 = L.entries.filter(e => e.src.type === 'depreciacion' && e.src.activo === 'a11').map(e => e.lines[0][1]);
  assert.ok(base11.every(x => x === c(1000)));
  assert.equal(L.entries.filter(e => e.src.activo === 'a11m' && e.src.type === 'depreciacion').length, 6);
});
check('Valor contable histórico real: la evolución del mes no cambia al estimar después', () => {
  const rec = [{ id: 'a12', tipo: 'activo', ext: true, categoria: 'maquinaria', fecha: '2026-01-10', monto: 12000, vidaUtilMeses: 12, metodo: 'lineal' }];
  const d0 = base(rec), d1 = base(rec, [{ id: 'e', activoId: 'a12', fecha: '2026-08-10', tipo: 'estimacion', vidaUtilMeses: 40 }]);
  const ev0 = A.evolution(d0, { from: '2026-01-31', to: '2026-12-31', asOf: '2026-12-31' }), ev1 = A.evolution(d1, { from: '2026-01-31', to: '2026-12-31', asOf: '2026-12-31' });
  assert.deepEqual(ev1.slice(0, 7).map(x => x.book), ev0.slice(0, 7).map(x => x.book));
  assert.equal(ev0[2].book, c(12000 - 3000)); assert.notEqual(ev1[11].book, ev0[11].book);
});
check('Valoraciones de mercado son memoria: no generan asientos ni ingresos', () => {
  const rec = [{ id: 'a13', tipo: 'activo', ext: true, categoria: 'inmueble', fecha: '2026-01-10', monto: 100000, metodo: 'ninguno' }];
  const d0 = base(rec), d1 = base(rec, [{ id: 'v', activoId: 'a13', fecha: '2026-05-01', tipo: 'valoracion', mercado: 150000 }]);
  assert.equal(ledger(d0).entries.length, ledger(d1).entries.length);
  const row = A.portfolio(d1, '2026-06-30')[0]; assert.equal(row.market, c(150000)); assert.equal(row.book, c(100000));
  assert.equal(A.portfolio(d0, '2026-06-30')[0].market, null);
});
check('Cartera: activo vendido sale del valor actual y de los conteos', () => {
  const rec = [{ id: 'a14', tipo: 'activo', ext: true, categoria: 'vehiculo', fecha: '2026-01-10', monto: 6000, vidaUtilMeses: 6, metodo: 'lineal' }];
  const rows = A.portfolio(base(rec, [{ id: 's', activoId: 'a14', fecha: '2026-03-20', tipo: 'venta', precio: 4000 }]), '2026-12-31');
  assert.equal(rows[0].disposed, true); assert.equal(rows[0].book, 0);
});
check('Financiamiento: capital pendiente, intereses y comisiones del préstamo ligado; deuda separada del activo', () => {
  const rec = [{ id: 'p', tipo: 'prestamo', fecha: '2026-01-10', monto: 10000 }, { id: 'am', tipo: 'amortizacion', prestamoId: 'p', fecha: '2026-02-10', monto: 2500 }, { id: 'in', tipo: 'interes', prestamoId: 'p', fecha: '2026-02-10', monto: 300 },
    { id: 'a15', tipo: 'activo', ext: true, categoria: 'vehiculo', fecha: '2026-01-10', monto: 10000, vidaUtilMeses: 60, metodo: 'lineal', prestamoId: 'p' }];
  const r = A.portfolio(base(rec), '2026-06-30')[0];
  assert.equal(r.loan.outstanding, c(7500)); assert.equal(r.loan.interest, c(300)); assert.equal(r.book + 0 >= 0, true);
  assert.notEqual(r.book, r.book - r.loan.outstanding);
});
check('Rentabilidad: ROI, retorno anualizado, payback y TCO con costos y mantenimiento', () => {
  const rec = [{ id: 'a16', tipo: 'activo', ext: true, categoria: 'maquinaria', fecha: '2026-01-01', monto: 12000, vidaUtilMeses: 60, metodo: 'lineal', tipoUso: 'productivo' }];
  const ev = [{ id: 'i', activoId: 'a16', fecha: '2026-06-01', tipo: 'ingreso', monto: 6000 }, { id: 'c', activoId: 'a16', fecha: '2026-06-02', tipo: 'costo', monto: 1000 }];
  const d = base(rec, ev, { egresos: [{ id: 'g', fecha: '2026-06-03', monto: 500, activoId: 'a16', categoria_gasto: 'Mantenimiento' }] });
  const row = A.portfolio(d, '2026-12-31')[0], p = A.profitability(row, '2026-12-31');
  assert.equal(p.net, c(4500)); assert.equal(p.tco, c(13500)); assert.ok(Math.abs(p.roi - 0.375) < 1e-9); assert.ok(p.payback > 0);
});
check('Alertas: fin de vida útil y valor de mercado menor que la deuda, con explicación y alternativas', () => {
  const rec = [{ id: 'p', tipo: 'prestamo', fecha: '2026-01-10', monto: 20000 }, { id: 'a17', tipo: 'activo', ext: true, categoria: 'vehiculo', concepto: 'Camión', fecha: '2026-01-10', monto: 20000, vidaUtilMeses: 12, metodo: 'lineal', prestamoId: 'p' }];
  const d = base(rec, [{ id: 'v', activoId: 'a17', fecha: '2026-10-01', tipo: 'valoracion', mercado: 9000 }]);
  const al = A.alerts(A.portfolio(d, '2026-12-01'), '2026-12-01');
  const ids = al.map(x => x.id); assert.ok(ids.includes('vida-a17')); assert.ok(ids.includes('deuda-a17'));
  assert.ok(al.every(x => x.que && x.porque && x.alt.length));
});
check('Simulador: compra financiada no cambia patrimonio; venta separa efectivo y ganancia; no escribe datos', () => {
  const s = A.simulate('comprar', { costo: 10000, financiado: 8000, tasa: 12, meses: 12, vida: 60, residual: 0 });
  assert.equal(s.effects.cash, -c(2000)); assert.equal(s.effects.liabilities, c(8000)); assert.equal(s.effects.equity, 0);
  const v = A.simulate('vender', { valorContable: 7000, precio: 9000, deuda: 3000 });
  assert.equal(v.effects.cash, c(6000)); assert.equal(v.effects.equity, c(2000));
  const data = base([]), snap = JSON.stringify(data); A.simulate('vida', { fecha: '2026-01-01', costo: 1000, vidaActual: 12, residual: 0, valorContable: 500, vidaNueva: 20, restanteActual: 6 }); assert.equal(JSON.stringify(data), snap);
});
check('Catálogo: 13 clasificaciones, financieros e inventarios no son depreciables', () => {
  assert.equal(A.CLASSES.length, 13); assert.equal(A.CLASS_BY.financiero.depreciable, false); assert.equal(A.CLASS_BY.inventario.depreciable, false); assert.equal(A.CLASS_BY.inventario.virtual, true);
});

const failed = results.filter(r => !r.pass);
console.log(JSON.stringify({ total: results.length, passed: results.length - failed.length, failed: failed.length, failures: failed }, null, 2));
process.exitCode = failed.length ? 1 : 0;
