// Pruebas unitarias del motor financiero (sin navegador).
// 1) Conjunto controlado con resultados calculados a mano.  2) Consolidación con venta intragrupo y
// participación no controladora.  3) Períodos comparables.  4) Métricas y casos límite.
// 5) Casos de referencia: Apple (FY26 Q4) y Alphabet (Q4 2025): las fórmulas de Öken reproducen
//    exactamente los subtotales publicados a partir de sus líneas (importes en millones).
const assert = require('node:assert/strict');
const F = require('../src/oken-finance.js');
const results = [];
const check = (name, fn) => { try { fn(); results.push({ test: name, pass: true }); } catch (e) { results.push({ test: name, pass: false, error: String(e.stack || e.message).slice(0, 600) }); } };
const c = x => Math.round(x * 100);

/* ── 1 · Empresa A, datos controlados ── */
const A = {
  createdAt: '2026-01-01T09:00:00Z', settings: { balanceInicial: 1000 },
  proveedores: [{ id: 'PV1', nombre: 'Prov X', plazo: 30 }],
  catalogo: [{ id: 'p1', nombre: 'Gorra', precio: 100, costo: 50 }],
  compras: [
    { id: 'L1', productoId: 'p1', fecha: '2026-01-05', cantidad: 10, cantidad_restante: 7, costo: 50, proveedor: 'Prov X' },
    { id: 'L2', productoId: 'p1', fecha: '2026-01-06', cantidad: 5, cantidad_restante: 5, costo: 40, proveedor: 'Contado SA' }
  ],
  ventas: [{ id: 'V1', fecha: '2026-01-10', clienteId: 'C1', detalle: [{ productoId: 'p1', cantidad: 3, precio: 90, precioLista: 100, neto: 270, costo_fifo: 150, asignaciones: [{ loteId: 'L1', cantidad: 3, costo: 150 }] }], total: 270, costo_fifo: 150, costoEnvio: 0, cobrado: 270, estado: 'Pagada', pagos: [{ id: 'P1', fecha: '2026-01-10', monto: 200 }, { id: 'P2', fecha: '2026-02-15', monto: 70 }] },
  { id: 'VX', fecha: '2026-01-11', estado: 'Anulada', total: 999, detalle: [], pagos: [{ id: 'PX', fecha: '2026-01-11', monto: 999 }] }],
  egresos: [{ id: 'E1', fecha: '2026-01-31', categoria_gasto: 'Marketing', monto: 50 }, { id: 'E2', fecha: '2026-01-31', categoria_gasto: 'Nómina', monto: 100 }, { id: 'E3', fecha: '2026-01-31', categoria_gasto: 'Impuestos', monto: 10 }],
  stockMovements: [],
  finanzasCorp: [
    { id: 'K1', fecha: '2026-01-02', tipo: 'aporte', monto: 500 },
    { id: 'K2', fecha: '2026-01-15', tipo: 'activo', monto: 1200, vidaUtilMeses: 12, clase: 'ppe' },
    { id: 'K3', fecha: '2026-01-20', tipo: 'prestamo', monto: 600, vencimiento: '2026-06-30' },
    { id: 'K4', fecha: '2026-02-20', tipo: 'amortizacion', monto: 100, prestamoId: 'K3' },
    { id: 'K5', fecha: '2026-02-20', tipo: 'interes', monto: 6 },
    { id: 'K6', fecha: '2026-02-25', tipo: 'distribucion', monto: 50 }
  ]
};
const coA = { id: 'A', name: 'A', data: A, participacion: 100 };
const book = F.consolidate([coA], [], { asOf: '2026-03-31' });
const jan = F.statements(book, [coA], { from: '2026-01-01', to: '2026-01-31' });
const feb = F.statements(book, [coA], { from: '2026-02-01', to: '2026-02-28' });

check('partida doble: todos los asientos cuadran', () => { for (const e of book.entries) assert.equal(e.lines.reduce((a, l) => a + l[1], 0), 0, e.kind); assert.deepEqual(book.issues, []); });
check('resultados de enero calculados a mano', () => {
  const i = jan.income;
  assert.deepEqual([i.revenueGross, i.discounts, i.netRevenue, i.cogs, i.grossProfit, i.sm, i.ga, i.da, i.opex, i.ebit, i.ebitda, i.tax, i.netIncome],
    [c(300), c(30), c(270), c(150), c(120), c(50), c(100), c(100), c(250), c(-130), c(-30), c(10), c(-140)]);
});
check('balance al 31 de enero calculado a mano (A = P + Pt)', () => {
  const b = jan.balance;
  assert.deepEqual([b.cash, b.ar, b.inv, b.ppe, b.totalAssets, b.ap, b.debtCurrent, b.totalLiabilities, b.capital, b.retained, b.equity, b.difference],
    [c(740), c(70), c(550), c(1100), c(2460), c(500), c(600), c(1100), c(1500), c(-140), c(1360), 0]);
});
check('flujo de enero: directo e indirecto', () => {
  const f = jan.cashFlow;
  assert.deepEqual([f.begin, f.operating, f.investing, f.financing, f.end, f.capex, f.freeCashFlow], [0, c(-160), c(-1200), c(2100), c(740), c(1200), c(-1360)]);
  assert.equal(jan.indirect.total, c(-160));
});
check('febrero: pago a proveedor a 30 días, cobro, préstamo, distribución', () => {
  const f = feb.cashFlow, i = feb.income, b = feb.balance;
  assert.equal(f.end, c(154)); assert.equal(f.operating, c(-500 + 70 - 6)); assert.equal(f.financing, c(-150));
  assert.deepEqual([i.da, i.finExpense, i.netIncome], [c(100), c(6), c(-106)]);
  assert.deepEqual([b.ap, b.ar, b.debt, b.distributions, b.retained, b.difference], [0, 0, c(500), c(50), c(-140 - 106 - 50), 0]);
});
check('todas las conciliaciones de enero y febrero dan 0,00', () => { for (const st of [jan, feb]) for (const k of st.checks) assert.equal(k.diff, 0, k.name); });
check('venta anulada excluida', () => assert.ok(!book.entries.some(e => e.src.id === 'VX' || e.src.venta === 'VX')));

/* ── 2 · Devolución parcial e ITBIS ── */
check('devolución parcial con ITBIS: ingresos netos y costo revertidos en su fecha', () => {
  const D = { createdAt: '2026-01-01', settings: {}, catalogo: [], proveedores: [], egresos: [], stockMovements: [],
    compras: [{ id: 'L', productoId: 'p', fecha: '2026-01-01', cantidad: 10, cantidad_restante: 9, costo: 20, origen: 'Alta inicial' }],
    // Venta original: 2 uds a 118 (ITBIS 18 % incluido). Devuelta 1 ud el 5 de enero: total queda 118.
    ventas: [{ id: 'V', fecha: '2026-01-02', total: 118, costo_fifo: 20, costoEnvio: 0, cobrado: 118, estado: 'Pagada', impuestos: { tasa: 18, base: 100, itbis: 18 },
      detalle: [{ productoId: 'p', cantidad: 1, cantidad_original: 2, precio: 118, precioLista: 118, neto: 118, costo_fifo: 20, asignaciones: [{ loteId: 'L', cantidad: 1, costo: 20 }] }],
      pagos: [{ id: 'a', fecha: '2026-01-02', monto: 236 }, { id: 'b', fecha: '2026-01-05', monto: -118 }],
      devoluciones: [{ id: 'R', fecha: '2026-01-05', valor: 118, costo: 20, reembolso: 118 }] }] };
  const co = { id: 'D', name: 'D', data: D };
  const st = F.statements(F.consolidate([co], [], { asOf: '2026-01-31' }), [co], { from: '2026-01-01', to: '2026-01-31' });
  assert.deepEqual([st.income.revenueGross, st.income.returns, st.income.salesTax, st.income.netRevenue, st.income.cogs], [c(236), c(100), c(36), c(100), c(20)]);
  assert.equal(st.balance.taxPay, c(18)); assert.equal(st.balance.capital, c(200)); assert.equal(st.balance.inv, c(180));
  for (const k of st.checks) assert.equal(k.diff, 0, k.name);
});

/* ── 3 · Consolidación ── */
const B = { createdAt: '2026-01-01', settings: { balanceInicial: 100 }, proveedores: [], catalogo: [], egresos: [{ id: 'EB', fecha: '2026-01-20', categoria_gasto: 'Operativo', monto: 10 }], stockMovements: [],
  compras: [{ id: 'LB', productoId: 'q', fecha: '2026-01-01', cantidad: 10, cantidad_restante: 6, costo: 10, proveedor: 'Contado' }],
  clientes: [{ id: 'CA', nombre: 'Empresa A (grupo)' }, { id: 'CZ', nombre: 'Externo' }],
  ventas: [
    { id: 'IC', fecha: '2026-01-10', clienteId: 'CA', total: 60, costo_fifo: 30, costoEnvio: 0, cobrado: 40, estado: 'Parcialmente pagada', detalle: [{ productoId: 'q', cantidad: 3, precio: 20, precioLista: 20, neto: 60, costo_fifo: 30, asignaciones: [{ loteId: 'LB', cantidad: 3, costo: 30 }] }], pagos: [{ id: 'i1', fecha: '2026-01-12', monto: 40 }] },
    { id: 'EX', fecha: '2026-01-11', clienteId: 'CZ', total: 25, costo_fifo: 10, costoEnvio: 0, cobrado: 25, estado: 'Pagada', detalle: [{ productoId: 'q', cantidad: 1, precio: 25, precioLista: 25, neto: 25, costo_fifo: 10, asignaciones: [{ loteId: 'LB', cantidad: 1, costo: 10 }] }], pagos: [{ id: 'e1', fecha: '2026-01-11', monto: 25 }] }
  ] };
const coB = { id: 'B', name: 'B', data: B, participacion: 60 };
const links = [{ seller: 'B', clienteId: 'CA', buyer: 'A' }];
const grp = F.consolidate([coA, coB], links, { asOf: '2026-03-31' });
const gj = F.statements(grp, [coA, coB], { from: '2026-01-01', to: '2026-01-31' });
const sA = jan, sB = F.statements(F.consolidate([coB], [], { asOf: '2026-03-31' }), [coB], { from: '2026-01-01', to: '2026-01-31' });
check('consolidación: ingresos intragrupo eliminados, sin duplicar', () => {
  assert.equal(sB.income.netRevenue, c(85));
  assert.equal(gj.income.netRevenue, sA.income.netRevenue + sB.income.netRevenue - c(60));
  assert.equal(gj.income.cogs, sA.income.cogs + sB.income.cogs - c(30));
  assert.equal(gj.income.ebit, sA.income.ebit + sB.income.ebit - c(30), 'se elimina el beneficio no realizado (60 − 30)');
});
check('consolidación: inventario al costo del grupo, CxC/CxP recíprocas y efectivo sin duplicar', () => {
  assert.equal(gj.balance.inv, sA.balance.inv + sB.balance.inv + c(30), 'la mercancía vendida a A sigue en el grupo a su costo (30)');
  assert.equal(gj.balance.ar, sA.balance.ar + sB.balance.ar - c(20));
  assert.equal(gj.balance.ap, sA.balance.ap);
  assert.equal(gj.balance.cash, sA.balance.cash + sB.balance.cash - c(40), 'el pago interno no sale del grupo');
  for (const k of gj.checks) assert.equal(k.diff, 0, k.name);
});
check('participación no controladora (40 % de B)', () => {
  assert.equal(gj.income.nciIncome, Math.round(sB.income.netIncome * 0.4));
  assert.equal(gj.balance.nci, Math.round(sB.balance.equity * 0.4));
  assert.equal(gj.income.netIncomeOwners, gj.income.netIncome - gj.income.nciIncome);
});

check('consolidación: cada devolución intragrupo se elimina en su fecha y solo se usan ventas contabilizadas', () => {
  const sale = {
    ...B.ventas[0], total: 40, costo_fifo: 20, detalle: [],
    devoluciones: [{ id: 'RET', fecha: '2026-02-05', valor: 20, costo: 10 }],
    pagos: [{ id: 'COB', fecha: '2026-01-12', monto: 60 }, { id: 'REF', fecha: '2026-02-05', monto: -20 }]
  };
  const seller = { ...coB, data: { ...B, compras: [], ventas: [sale, { ...sale, id: 'USD', moneda: 'USD' }] } };
  const buyer = { id: 'A', data: { createdAt: '2026-01-01' } };
  const companies = [buyer, seller];
  const book = F.consolidate(companies, [...links, ...links], { asOf: '2026-02-28' });
  for (const [from, to, revenue, cost] of [
    ['2026-01-01', '2026-01-31', 60, 30],
    ['2026-02-01', '2026-02-28', -20, -10]
  ]) {
    const st = F.statements(book, companies, { from, to });
    assert.equal(st.income.icElim, c(revenue));
    assert.equal(st.income.netRevenue, 0);
    assert.equal(st.income.cogs, 0);
    assert.equal(st.balance.inv, 0);
    assert.equal(st.balance.cash, c(90));
    assert.equal(st.balance.ar, 0);
    assert.equal(st.cashFlow.operating, c(from.includes('-02-') ? 0 : -10));
    assert.ok(st.checks.every(check => check.ok));
    assert.equal(book.entries.filter(entry => entry.elimination && entry.date >= from && entry.date <= to)
      .flatMap(entry => entry.lines).filter(([account]) => account === 'cogs').reduce((sum, [, value]) => sum + value, 0), -c(cost));
  }
  assert.deepEqual(book.eliminations.map(elimination => elimination.sale), ['IC']);
});

/* ── 4 · Períodos ── */
check('períodos y comparables con corte equivalente', () => {
  const m = F.periodRange('month', '2026-12-10');
  assert.deepEqual([m.start, m.end, m.effectiveEnd, m.complete], ['2026-12-01', '2026-12-31', '2026-12-10', false]);
  assert.deepEqual(F.comparableRange(m, 'prev'), { start: '2026-11-01', end: '2026-11-10', cut: true });
  assert.deepEqual(F.comparableRange(m, 'yoy'), { start: '2025-12-01', end: '2025-12-10', cut: true });
  const q = F.periodRange('quarter', '2026-03-31'); assert.deepEqual([q.start, q.end, q.complete], ['2026-01-01', '2026-03-31', true]);
  assert.deepEqual(F.comparableRange(q, 'prev'), { start: '2025-10-01', end: '2025-12-31', cut: false });
  const t = F.periodRange('ttm', '2026-02-28'); assert.deepEqual([t.start, t.end], ['2025-03-01', '2026-02-28']);
  assert.deepEqual(F.comparableRange(F.periodRange('month', '2026-03-31'), 'prev'), { start: '2026-02-01', end: '2026-02-28', cut: false });
  const y = F.periodRange('ytd', '2026-05-15'); assert.deepEqual(F.comparableRange(y, 'prev'), { start: '2025-01-01', end: '2025-05-15', cut: true });
  assert.equal(F.comparableRange(F.periodRange('all', '2026-05-15'), 'prev'), null);
});

/* ── 5 · Métricas y casos límite ── */
check('crecimiento: bases cero, negativas y nulas', () => {
  assert.equal(F.growth(110, 100).value, 10);
  assert.equal(F.growth(5, 0).value, null); assert.equal(F.growth(0, 0).reason, 'Sin cambio (base cero)');
  assert.equal(F.growth(5, -10).value, null); assert.equal(F.growth(5, null).value, null);
});
check('CAGR, participación, HHI y Pareto', () => {
  assert.ok(Math.abs(F.cagr(100, 121, 2) - 10) < 1e-9); assert.equal(F.cagr(0, 10, 2), null); assert.equal(F.cagr(10, -1, 2), null);
  assert.equal(F.share(25, 100), 25); assert.equal(F.share(5, 0), null);
  assert.equal(F.hhi([100]), 10000); assert.equal(F.hhi([50, 50]), 5000); assert.equal(F.hhi([0, 0]), null);
  const p = F.pareto([{ id: 'a', value: 50 }, { id: 'b', value: 30 }, { id: 'c', value: 20 }]); assert.deepEqual(p.map(x => x.cumulative), [50, 80, 100]);
});
check('márgenes ponderados (cociente de sumas, no promedio de porcentajes)', () => {
  const m = F.metrics(gj, { days: 31 });
  assert.equal(m.grossMargin, gj.income.grossProfit / gj.income.netRevenue * 100);
  const avgOfPct = (sA.income.grossProfit / sA.income.netRevenue + sB.income.grossProfit / sB.income.netRevenue) / 2 * 100;
  assert.notEqual(m.grossMargin, avgOfPct);
});
check('ratios con denominador cero o patrimonio negativo no se calculan', () => {
  const z = { income: F.incomeFrom({}), balance: F.balanceFrom(F.sums([])), balanceOpen: F.balanceFrom(F.sums([])), cashFlow: F.cashFlowFrom([], '2026-01-01', '2026-01-31') };
  z.income.netIncomeOwners = 0; const m = F.metrics(z);
  for (const k of ['grossMargin', 'netMargin', 'roa', 'roe', 'roic', 'currentRatio', 'cashConversion', 'breakEvenRevenue']) assert.equal(m[k], null, k);
});
check('VAN y TIR', () => {
  const flows = [{ date: '2025-01-01', amount: -1000 }, { date: '2026-01-01', amount: 1100 }];
  assert.ok(Math.abs(F.irr(flows) - 10) < 0.01); assert.ok(Math.abs(F.npv(0.1, flows)) < 0.5); assert.equal(F.irr([{ date: '2025-01-01', amount: 5 }]), null);
});
check('moneda distinta: excluida e informada, nunca sumada', () => {
  const X = { createdAt: '2026-01-01', settings: {}, ventas: [], compras: [], egresos: [{ id: 'U', fecha: '2026-01-05', monto: 10, categoria_gasto: 'Operativo', moneda: 'USD' }] };
  const r = F.companyLedger(X, { id: 'X' }, { asOf: '2026-01-31' });
  assert.equal(r.entries.length, 0); assert.equal(r.issues[0].type, 'moneda');
});

/* ── 6 · Referencias públicas (millones) ── */
const M = (revenue, cogs, rd, sm, ga, other, tax) => F.incomeFrom({ revGross: -revenue, cogs, rd, sm, ga, other: -other, incTax: tax });
check('Apple FY26 (12 meses a sep-2026): margen bruto, operativo, antes de impuestos y neto', () => {
  const i = M(478834, 245232, 45765, 0, 29774, 1174, 27062);
  assert.deepEqual([i.grossProfit, i.opex, i.ebit, i.ebt, i.netIncome], [233602, 75539, 158063, 159237, 132175]);
});
check('Apple Q4 FY26 y Q4 FY25', () => {
  const pick = i => [i.grossProfit, i.ebit, i.ebt, i.netIncome];
  assert.deepEqual(pick(M(114477, 59657, 11730, 0, 7459, 504, 5424)), [54820, 35631, 36135, 30711]);
  assert.deepEqual(pick(M(102466, 54125, 8866, 0, 7048, 377, 5338)), [48341, 32427, 32804, 27466]);
});
check('Alphabet 2025, 2024 y Q4 2025: EBIT, antes de impuestos y neto', () => {
  const y25 = M(402836, 162535, 61087, 28693, 21482, 29787, 26656), y24 = M(350018, 146306, 49326, 27808, 14188, 7425, 19697), q4 = M(113828, 45766, 18572, 8215, 5341, 3183, 4662);
  assert.deepEqual([y25.ebit, y25.ebt, y25.netIncome], [129039, 158826, 132170]);
  assert.deepEqual([y24.ebit, y24.ebt, y24.netIncome], [112390, 119815, 100118]);
  assert.deepEqual([q4.ebit, q4.ebt, q4.netIncome], [35934, 39117, 34455]);
  assert.equal(y25.opex, 273797 - 162535, 'total de costos y gastos − costo de ingresos');
});
check('Alphabet: porcentajes publicados (margen 31,6 %, ingresos +18 %, neto +30 %, ingresos 2025 +15 %)', () => {
  const r1 = v => Math.round(v * 10) / 10, r0 = v => Math.round(v);
  assert.equal(r1(F.pct(35934, 113828)), 31.6);
  assert.equal(r0(F.growth(113828, 96469).value), 18); assert.equal(r0(F.growth(34455, 26536).value), 30);
  assert.equal(r0(F.growth(402836, 350018).value), 15); assert.equal(r0(F.growth(129039, 112390).value), 15 /* release: 16 % es el trimestre */ );
  assert.equal(r0(F.growth(35934, 30972).value), 16);
});
check('Alphabet: flujo de caja libre (Q4 y TTM) y conciliación del efectivo', () => {
  assert.equal(F.cashFlowSummary({ operating: 52402, capex: 27851 }).freeCashFlow, 24551);
  assert.equal(F.cashFlowSummary({ operating: 164713, capex: 91447 }).freeCashFlow, 73266);
  assert.equal(F.cashFlowSummary({ begin: 23466, operating: 164713, investing: -120291, financing: -37388, fx: 208 }).end, 30708);
  assert.equal(F.cashFlowSummary({ begin: 23090, operating: 52402, investing: -51776, financing: 7028, fx: -36 }).end, 30708);
});
check('Apple: conciliación del efectivo FY26 y FY25', () => {
  assert.equal(F.cashFlowSummary({ begin: 35934, operating: 145097, investing: -17280, financing: -127446 }).end, 36305);
  assert.equal(F.cashFlowSummary({ begin: 29943, operating: 111482, investing: 15195, financing: -120686 }).end, 35934);
});
check('Apple y Alphabet: balances (Activos = Pasivos + Patrimonio y subtotales)', () => {
  const apple = F.balanceSummary({ currentAssets: [['cash', 36305], ['sec', 20417], ['ar', 43817], ['vendor', 39896], ['inv', 14541], ['other', 18881]], nonCurrentAssets: [['sec', 80213], ['ppe', 52084], ['intang', 20278], ['other', 78116]], currentLiabilities: [['ap', 82252], ['other', 66124], ['def', 9636], ['cp', 1997], ['debt', 9906]], nonCurrentLiabilities: [['debt', 68208], ['other', 54332]], equity: [['paid', 104815], ['re', 13700], ['aoci', -6422]] });
  assert.deepEqual([apple.currentAssets, apple.nonCurrentAssets, apple.totalAssets, apple.currentLiabilities, apple.nonCurrentLiabilities, apple.totalLiabilities, apple.equity, apple.difference], [173857, 230691, 404548, 169915, 122540, 292455, 112093, 0]);
  const goog = F.balanceSummary({ currentAssets: [['cash', 30708], ['sec', 96135], ['ar', 62886], ['other', 16309]], nonCurrentAssets: [['nms', 68687], ['dt', 9113], ['ppe', 246597], ['ol', 15221], ['gw', 33380], ['o', 16245]], currentLiabilities: [['ap', 12200], ['comp', 17546], ['acc', 55557], ['rs', 10864], ['def', 6578]], nonCurrentLiabilities: [['debt', 46547], ['tax', 9531], ['ol', 12744], ['o', 8449]], equity: [['paid', 93126], ['aoci', -1916], ['re', 324055]] });
  assert.deepEqual([goog.currentAssets, goog.totalAssets, goog.currentLiabilities, goog.totalLiabilities, goog.equity, goog.difference], [206038, 595281, 102745, 180016, 415265, 0]);
});

const failed = results.filter(r => !r.pass);
console.log(JSON.stringify({ total: results.length, passed: results.length - failed.length, failed: failed.length, failures: failed }, null, 2));
process.exitCode = failed.length ? 1 : 0;
