// Comprueba que la física, los robots, el reto diario y los hoyos de la comunidad dan EXACTAMENTE lo mismo que antes.
//   node herramientas/pruebas/determinismo.js            -> compara con referencia-determinismo.json
//   node herramientas/pruebas/determinismo.js --nueva    -> guarda la referencia (solo si el cambio es a propósito)
// Necesita haber construido el juego antes (python3 herramientas/construir.py) y Playwright con Chromium.
// No habla con el servidor real: todas las peticiones a /api se cortan.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { chromium } = require('playwright');
const { arrancar, R } = require('./servidor.js');
const REF = path.join(__dirname, 'referencia-determinismo.json');
const COM = JSON.parse(fs.readFileSync(path.join(__dirname, 'hoyos-comunidad.json'), 'utf8'));

(async () => {
  const srv = await arrancar(process.env.HOYO_DIR || path.join(R, 'salida'));
  const url = 'http://127.0.0.1:' + srv.address().port + '/' + (process.env.HOYO_PAG || 'hoyo2000.html');
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await br.newPage({ viewport: { width: 800, height: 600 } });
  const errores = [];
  pg.on('pageerror', e => errores.push(String(e)));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pg.route(/\/api\//, r => r.abort());
  await pg.goto(url);
  await pg.waitForFunction(() => window.HOYO2000 && window.HOYO2000._careerHole, null, { timeout: 60000 });
  const res = await pg.evaluate((COM) => {
    const H = window.HOYO2000;
    const out = { carrera: [], diario: [], comunidad: [], robots: [], piloto: [], carrera_v3: [] };
    const tiros = (c) => {
      const s = c.start, base = Math.atan2(c.hole.x - s.x, c.hole.z - s.z), L = [];
      for (const da of [-0.6, -0.2, 0, 0.13, 0.5, 1.4, 3.1]) for (const pw of [0.15, 0.42, 0.73, 1]) for (const t0 of [0, 1.37]) L.push([s.x, s.y + 0.06, s.z, base + da, pw, t0]);
      return L;
    };
    // R de la bola: la salida guarda la altura del suelo, la física quiere el centro de la bola
    const carrera = []; for (let w = 0; w < 20; w++) carrera.push(w * 135 + 1, w * 135 + 47, w * 135 + 135);
    for (const n of carrera) { const c = H._careerHole(n); out.carrera.push([n, c.par, H._simEn(c, tiros(c))]); }
    // física 3 (solo carrera): no se compara con la 1, pero se vigila que no cambie sin querer de una versión a otra
    for (const n of carrera.slice(0, 30)) { const c = Object.assign({}, H._careerHole(n), { pv: 3 }); out.carrera_v3.push([n, H._simEn(c, tiros(c))]); }
    // física 4 = la 3 con trigonometría propia (bloque 5.5): resultados casi iguales a la 3, idénticos en cualquier navegador
    out.carrera_v4 = [];
    for (const n of carrera.slice(0, 30)) { const c = Object.assign({}, H._careerHole(n), { pv: 4 }); out.carrera_v4.push([n, H._simEn(c, tiros(c))]); }
    for (let d = -3; d < 20; d++) { const c = (H._generateDaily || generateDaily)(d); out.diario.push([d, c.par, H._simEn(c, tiros(c))]); }
    for (const L of COM) { const c = H._ed.toCourse(L); out.comunidad.push([L.title, H._simEn(c, tiros(c))]); }
    // robots con un azar fijo (en el juego usan Math.random; aquí lo sustituimos para poder comparar)
    const rnd = Math.random;
    try {
      let a = 12345; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
      for (const n of carrera) for (const sk of [0.35, 0.65, 0.9]) out.robots.push(['c' + n, sk, H._botPlay(H._careerHole(n), sk, null, 0, 2.5)]);
      for (let d = 0; d < 8; d++) out.robots.push(['d' + d, 0.65, H._botPlay((H._generateDaily || generateDaily)(d), 0.65, null, 0, 2.5)]);
      for (const L of COM) out.robots.push([L.title, 0.65, H._botPlay(H._ed.toCourse(L), 0.65, null, 0, 2.5)]);
    } finally { Math.random = rnd; }
    for (const n of [1, 300, 1100, 2000]) { const c = H._careerHole(n); out.piloto.push([n, H._autoPlan(c, { x: c.start.x, y: c.start.y + 0.06, z: c.start.z }, 0.5)]); }
    return out;
  }, COM);
  await br.close(); srv.close();
  const huellas = {}; for (const k in res) huellas[k] = crypto.createHash('sha256').update(JSON.stringify(res[k])).digest('hex').slice(0, 16);
  huellas.robots_golpes = res.robots.map(r => r[2]).join(',');
  if (errores.length) { console.error('✘ Errores en la página:\n' + errores.join('\n')); process.exitCode = 1; }
  if (process.argv.includes('--nueva') || !fs.existsSync(REF)) { fs.writeFileSync(REF, JSON.stringify(huellas, null, 1) + '\n'); console.log('✔ Referencia guardada', huellas); return; }
  const ref = JSON.parse(fs.readFileSync(REF, 'utf8')); let mal = 0;
  for (const k in ref) { if (ref[k] !== huellas[k]) { mal++; console.error('✘ ' + k + ' ha cambiado\n  antes: ' + ref[k] + '\n  ahora: ' + huellas[k]); } else console.log('✔ ' + k + ' igual que antes'); }
  const nuevas = Object.keys(huellas).filter(k => !(k in ref));
  if (nuevas.length && !mal) { for (const k of nuevas) ref[k] = huellas[k]; fs.writeFileSync(REF, JSON.stringify(ref, null, 1) + '\n'); console.log('✔ Referencia añadida para: ' + nuevas.join(', ')); }
  if (mal) process.exitCode = 1; else console.log('\nDeterminismo: todo igual.');
})().catch(e => { console.error(e); process.exit(1); });
