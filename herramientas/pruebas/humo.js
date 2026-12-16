// Prueba de humo: abre el juego en escritorio (1280×720) y en móvil (390×844), recorre las pantallas principales,
// juega un hoyo y apunta errores de consola, llamadas de dibujo, triángulos y fotogramas por segundo.
//   node herramientas/pruebas/humo.js [etiqueta]
// Deja capturas en salida/capturas/ y las medidas en salida/medidas-<etiqueta>.json.
// Ojo: sin GPU (SwiftShader) los FPS son mucho más bajos que en un móvil real; sirven para comparar antes y después.
const fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const { arrancar, R } = require('./servidor.js');
const etiqueta = process.argv[2] || 'ahora';
const CAP = path.join(R, 'salida', 'capturas'); fs.mkdirSync(CAP, { recursive: true });
const IGNORAR = /api|Failed to load resource|ERR_FAILED|net::|WebSocket|GPU stall|GL Driver Message|swiftshader|Automatic fallback to software WebGL/i;

async function sesion(br, url, nombre, opts) {
  const ctx = await br.newContext(opts);
  const pg = await ctx.newPage();
  const errores = [], avisos = [];
  pg.on('pageerror', e => errores.push('pageerror: ' + e.message));
  pg.on('console', m => { const t = m.text(); if (m.type() === 'error' && !IGNORAR.test(t)) errores.push(t); else if (m.type() === 'warning' && !IGNORAR.test(t)) avisos.push(t); });
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await pg.route(/\/api\//, r => r.abort());
  const t0 = Date.now();
  await pg.goto(url);
  await pg.waitForFunction(() => window.HOYO2000 && !document.getElementById('boot'), null, { timeout: 60000 });
  const carga = Date.now() - t0;
  await pg.waitForTimeout(1500);
  await pg.screenshot({ path: path.join(CAP, `${etiqueta}-${nombre}-0-primer-arranque.png`) });
  // jugador con algunos hoyos hechos, para ver el menú completo
  await pg.evaluate(() => { const s = window.HOYO2000.save; for (let n = 1; n <= 11; n++) s.holes[n] = { s: 3, st: 1 + (n % 3) }; window.HOYO2000.openMenu && window.HOYO2000.openMenu(); });
  await pg.waitForTimeout(1500);
  await pg.screenshot({ path: path.join(CAP, `${etiqueta}-${nombre}-1-inicio.png`) });
  const fps = (ms) => pg.evaluate((ms) => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(n * 1000 / (performance.now() - t0)); }; requestAnimationFrame(f); }), ms);
  const m = { carga_ms: carga };
  m.menu = await pg.evaluate(() => window.HOYO2000._render());
  { const f0 = (await pg.evaluate(() => window.HOYO2000._render())).frames, t0 = Date.now(); m.menu_fps = await fps(2000); m.menu_dibujos_s = ((await pg.evaluate(() => window.HOYO2000._render())).frames - f0) * 1000 / (Date.now() - t0); }
  // cierra cualquier ventana que haya
  await pg.evaluate(() => { const w = document.getElementById('modalWrap'); if (w) w.classList.remove('show'); });
  // carrera
  await pg.evaluate(() => window.HOYO2000.openCareer && window.HOYO2000.openCareer());
  await pg.waitForTimeout(1200);
  await pg.screenshot({ path: path.join(CAP, `${etiqueta}-${nombre}-2-carrera.png`) });
  // un hoyo de la carrera (el 47: mundo 1 con obstáculos)
  await pg.evaluate(() => window.HOYO2000.loadHole(47));
  await pg.waitForTimeout(4500);
  await pg.screenshot({ path: path.join(CAP, `${etiqueta}-${nombre}-3-hoyo.png`) });
  m.hoyo = await pg.evaluate(() => window.HOYO2000._render());
  m.hoyo_fps = await fps(3000);
  // un golpe y su resultado
  await pg.evaluate(() => { const H = window.HOYO2000, c = H.course; H.shoot(Math.sin(Math.atan2(c.hole.x - c.start.x, c.hole.z - c.start.z)), Math.cos(Math.atan2(c.hole.x - c.start.x, c.hole.z - c.start.z)), 0.5); });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(CAP, `${etiqueta}-${nombre}-4-golpe.png`) });
  m.golpe_fps = await fps(2000);
  // mundo con agua y neón
  await pg.evaluate(() => window.HOYO2000.loadHole(1500));
  await pg.waitForTimeout(4500);
  await pg.screenshot({ path: path.join(CAP, `${etiqueta}-${nombre}-5-hoyo1500.png`) });
  m.hoyo1500 = await pg.evaluate(() => window.HOYO2000._render());
  // diario
  await pg.evaluate(() => window.HOYO2000.loadDaily());
  await pg.waitForTimeout(3000);
  await pg.screenshot({ path: path.join(CAP, `${etiqueta}-${nombre}-6-diario.png`) });
  // editor
  await pg.evaluate(() => window.HOYO2000.openEditor());
  await pg.waitForTimeout(1200);
  await pg.screenshot({ path: path.join(CAP, `${etiqueta}-${nombre}-7-editor.png`) });
  await pg.evaluate(() => window.HOYO2000.openShop && window.HOYO2000.openShop());
  await pg.waitForTimeout(1000);
  await pg.screenshot({ path: path.join(CAP, `${etiqueta}-${nombre}-8-personalizar.png`) });
  if (await pg.evaluate(() => !!window.HOYO2000.openGifts)) {
    await pg.evaluate(() => window.HOYO2000.openMenu());
    await pg.evaluate(() => window.HOYO2000.openGifts());
    await pg.waitForTimeout(600);
    await pg.screenshot({ path: path.join(CAP, `${etiqueta}-${nombre}-9-regalos.png`) });
    await pg.evaluate(() => { window.HOYO2000.loadHole(12); });
    await pg.waitForTimeout(1500);
    await pg.evaluate(() => { window.HOYO2000.showResult(); });
    await pg.waitForTimeout(2000);
    await pg.screenshot({ path: path.join(CAP, `${etiqueta}-${nombre}-10-resultado.png`) });
  }
  m.errores = errores; m.avisos = [...new Set(avisos)].slice(0, 20);
  await ctx.close();
  return m;
}

(async () => {
  const srv = await arrancar(process.env.HOYO_DIR || path.join(R, 'salida'));
  const url = 'http://127.0.0.1:' + srv.address().port + '/' + (process.env.HOYO_PAG || 'hoyo2000.html');
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const out = { etiqueta, fecha: new Date().toISOString(), peso_html: (process.env.HOYO_DIR ? fs.readdirSync(process.env.HOYO_DIR, { recursive: true }).filter(f => /\.(js|css|html|woff2)$/.test(f) && !/sw\.js$/.test(f)).reduce((a, f) => a + fs.statSync(path.join(process.env.HOYO_DIR, f)).size, 0) : fs.statSync(path.join(R, 'salida', 'hoyo2000.html')).size) };
  out.escritorio = await sesion(br, url, 'escritorio', { viewport: { width: 1280, height: 720 } });
  out.movil = await sesion(br, url, 'movil', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['iPhone 13'].userAgent });
  await br.close(); srv.close();
  fs.writeFileSync(path.join(R, 'salida', `medidas-${etiqueta}.json`), JSON.stringify(out, null, 1));
  const e = [...out.escritorio.errores, ...out.movil.errores];
  console.log(JSON.stringify({ peso: out.peso_html, esc: { menu: out.escritorio.menu, hoyo: out.escritorio.hoyo, fps: [out.escritorio.menu_fps, out.escritorio.hoyo_fps].map(x => +x.toFixed(1)) }, menuDibujosS: [out.escritorio.menu_dibujos_s, out.movil.menu_dibujos_s].map(x => +(x || 0).toFixed(1)), mov: { hoyo: out.movil.hoyo, fps: [out.movil.menu_fps, out.movil.hoyo_fps].map(x => +x.toFixed(1)) } }, null, 0));
  if (e.length) { console.error('✘ Errores de consola:\n' + e.join('\n')); process.exitCode = 1; } else console.log('✔ Sin errores de consola en escritorio ni en móvil');
  if (out.escritorio.avisos.length || out.movil.avisos.length) console.log('Avisos:', [...new Set([...out.escritorio.avisos, ...out.movil.avisos])].join(' | '));
})().catch(e => { console.error(e); process.exit(1); });
