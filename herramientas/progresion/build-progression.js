#!/usr/bin/env node
/* =====================================================================
 * Hoyo 2000 · Construcción offline de la carrera v2
 *
 *   node build-progression.js --gen ./generator.js [--solver ./solver.js] [--k 32] [--out ./prog-out]
 *   node build-progression.js --gen ./generator.js --calibrate
 *
 * --gen     archivo del generador (el que termina en module.exports = {...})
 * --solver  opcional: módulo que exporta solve(hoyo) -> golpes mínimos
 *           (Infinity si no se puede completar). Es la misma herramienta con
 *           la que generaste HOLE_MIN. Con solver, ningún hoyo imposible
 *           entra en la carrera y MIN2 sale exacto.
 * --k       intentos por hoyo (32 por defecto; unos 45 ms por hoyo)
 *
 * Salida (en --out):
 *   tables.js   ATT2 y MIN2 listos para pegar en PROG.setTables({...})
 *   report.csv  un hoyo por fila: mundo, papel, objetivo, previsto, mecánicas
 *   summary.txt resumen por mundo y comprobaciones de la curva
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i < 0 ? def : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };

const gen = require(path.resolve(opt('gen', './generator.js')));
const PROG = require(path.resolve(__dirname, '../../juego/js/00b-progresion.js'))(gen);
const solve = opt('solver', null) ? require(path.resolve(opt('solver'))).solve : null;
const K = +opt('k', 32);
const OUT = path.resolve(opt('out', './prog-out'));

/* ---------- Calibración: d -> golpes previstos ---------- */
if (opt('calibrate', false)) {
  const xs = [], ys = [];
  for (let n = 3; n <= gen.G.TOTAL; n += 7) {
    for (let k = 0; k < 8; k++) {
      const h = PROG.buildCandidate(n, k);
      xs.push(PROG.dFor(n, k)); ys.push(h.predMin);
    }
  }
  const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  const b = sxy / sxx, a = my - b * mx;
  console.log(`CAL = { a: ${a.toFixed(2)}, b: ${b.toFixed(2)} }   (golpes previstos ≈ a + b·d, ${n} muestras)`);
  process.exit(0);
}

/* ---------- Construcción de los 2.700 hoyos ---------- */
fs.mkdirSync(OUT, { recursive: true });
const att = [], min = [], rows = [];
let prev = null, fails = 0;
const t0 = Date.now();
for (let n = 1; n <= gen.G.TOTAL; n++) {
  const best = PROG.searchHole(n, K, prev, solve);
  if (!best) { fails++; att.push(0); min.push(0); rows.push({ n, fail: 1 }); prev = null; continue; }
  const h = best.hole, st = PROG.holeStats(h), s = PROG.slotOf(n);
  att.push(best.k);
  min.push(h.minStrokes > 0 ? h.minStrokes : 0);
  prev = { segs: h.segs.length, len: st.len };
  rows.push({
    n, world: s.w, campo: s.c, hole: s.j, role: s.role, attempt: best.k, relaxed: best.relaxed ? 1 : 0,
    target: +h.target.toFixed(2), pred: +h.predMin.toFixed(2), min: h.minStrokes || '', par: PROG.parFor(h),
    segs: st.segs, len: st.len, width: +st.width.toFixed(2), movers: st.movers,
    families: [...h.families].sort().join('|'), sig: h.sig,
  });
  if (n % 135 === 0) process.stdout.write(`Mundo ${n / 135} listo (${((Date.now() - t0) / 1000).toFixed(1)} s)\n`);
}

const enc = a => a.map(v => String.fromCharCode(256 + Math.max(0, Math.min(60000, v)))).join('');
fs.writeFileSync(path.join(OUT, 'tables.js'),
  `// Generado por build-progression.js · progresión v${PROG.VERSION} · ${new Date().toISOString()}\n` +
  `PROG.setTables({\n  ATT2: ${JSON.stringify(enc(att))},\n  MIN2: ${JSON.stringify(solve ? enc(min) : '')}\n});\n`);

const cols = ['n', 'world', 'campo', 'hole', 'role', 'attempt', 'relaxed', 'target', 'pred', 'min', 'par', 'segs', 'len', 'width', 'movers', 'sig', 'families'];
fs.writeFileSync(path.join(OUT, 'report.csv'), cols.join(',') + '\n' + rows.map(r => cols.map(c => r[c] === undefined ? '' : r[c]).join(',')).join('\n'));

/* ---------- Comprobaciones de la curva ---------- */
const ok = rows.filter(r => !r.fail);
const val = r => (r.min !== '' ? r.min : r.pred);
const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const lines = [];
lines.push(`Hoyos sin candidato válido: ${fails} · con restricciones relajadas: ${rows.filter(r => r.relaxed).length}`);
lines.push('Mundo | media | campo 1 | campo 15 | estreno | jefe | insignia presente');
for (let w = 1; w <= 20; w++) {
  const R = ok.filter(r => r.world === w);
  const c1 = mean(R.filter(r => r.campo === 1).map(val)), c15 = mean(R.filter(r => r.campo === 15 && r.role !== 'jefe').map(val));
  const est = R.find(r => r.role === 'estreno'), boss = R.find(r => r.role === 'jefe');
  const sigPct = Math.round(100 * R.filter(r => r.families.split('|').includes(r.sig)).length / R.length);
  lines.push(`${String(w).padStart(5)} | ${mean(R.map(val)).toFixed(2)} | ${c1.toFixed(2)} | ${c15.toFixed(2)} | ${est ? val(est).toFixed(2) : '-'} | ${boss ? val(boss).toFixed(2) : '-'} | ${sigPct} %`);
}
let jumpsOk = 0;
for (let w = 1; w < 20; w++) {
  const last = mean(ok.filter(r => r.world === w && r.campo === 15 && r.role !== 'jefe').map(val));
  const first = mean(ok.filter(r => r.world === w + 1 && r.campo === 1).map(val));
  if (first >= last - 0.05) jumpsOk++;
}
lines.push(`Transiciones en las que el campo 1 del mundo nuevo es igual o más difícil que el campo 15 del anterior: ${jumpsOk} de 19`);
let dec = 0; for (let i = 1; i < ok.length; i++) if (val(ok[i]) < val(ok[i - 1]) - 0.5) dec++;
lines.push(`Bajadas de más de medio golpe entre hoyos seguidos: ${dec} (el diente de sierra las provoca a propósito tras cada minijefe)`);
fs.writeFileSync(path.join(OUT, 'summary.txt'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
console.log(`\nListo en ${((Date.now() - t0) / 1000).toFixed(1)} s → ${OUT}`);
