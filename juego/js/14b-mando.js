  // ================================================================ mando (bloque 5.7) · Gamepad API
  // Disposición «standard» (Xbox / PlayStation / Switch Pro en el navegador):
  //   en el hoyo: stick izquierdo o cruceta ← → apuntar, ↑ ↓ fuerza · A golpear · stick derecho girar la cámara ·
  //               LT / RT alejar / acercar · Y cámara cenital · X repetir hoyo · Start pausa
  //   en menús:   stick izquierdo o cruceta mueven el foco al botón más cercano en esa dirección · A pulsar ·
  //               B volver (como Esc) · en un deslizador, ← → cambian su valor
  // Vibración: golpe, choque con muro y copa con vibrationActuator (dual-rumble) si el mando la tiene y el ajuste de
  // vibración está puesto. Nada de esto toca la física: apuntar y golpear usan las mismas funciones que el teclado.
  const MANDO = { activo: false, ultimo: 0, previo: [], repetir: 0, dir: null, raf: 0, idx: -1 };
  const ZONA_MUERTA = 0.18;
  const ejeLimpio = (v) => Math.abs(v) < ZONA_MUERTA ? 0 : Math.sign(v) * (Math.abs(v) - ZONA_MUERTA) / (1 - ZONA_MUERTA);
  function mandoActual() {
    const L = navigator.getGamepads ? navigator.getGamepads() : [];
    if (MANDO.idx >= 0 && L[MANDO.idx] && L[MANDO.idx].connected) return L[MANDO.idx];
    for (const g of L) if (g && g.connected) { MANDO.idx = g.index; return g; }
    return null;
  }
  function mandoVibrar(dur, fuerte, debil) {
    if (!save.set.vib || typeof botDrv !== 'undefined' && botDrv.on || performance.now() - MANDO.ultimo > 30000) return;
    const g = mandoActual(), v = g && g.vibrationActuator;
    if (!v || !v.playEffect) return;
    try { v.playEffect(v.type === 'vibration' ? 'vibration' : 'dual-rumble', { startDelay: 0, duration: dur, strongMagnitude: clamp(fuerte, 0, 1), weakMagnitude: clamp(debil, 0, 1) }).catch(() => { }); } catch (e) { }
  }
  {
    const hg = Haptic.golpe, hm = Haptic.muro, hh = Haptic.hoyo;
    Haptic.golpe = function (p) { hg.call(this, p); mandoVibrar(40 + 80 * p, 0.25 + 0.6 * p, 0.4 + 0.4 * p); };
    Haptic.muro = function (v) { hm.call(this, v); mandoVibrar(45, clamp(v / 6, 0.1, 0.8), 0.2); };
    Haptic.hoyo = function () { hh.call(this); mandoVibrar(90, 0.2, 0.7); setTimeout(() => mandoVibrar(160, 0.6, 0.3), 140); };
  }
  const modalAbierto = () => $('#modalWrap').classList.contains('show') || !!(document.getElementById('popWrap') && document.getElementById('popWrap').classList.contains('show'));
  // ---- navegación espacial por los elementos que se pueden enfocar y están a la vista
  function enfocables() {
    const raiz = $('#modalWrap').classList.contains('show') ? $('#modalWrap') : document;
    return [...raiz.querySelectorAll('button, [href], input, select, [tabindex]:not([tabindex="-1"])')].filter((e) => {
      if (e.disabled || e.closest('[hidden]') || e.closest('.hidden')) return false;
      const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false;
      const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05;
    });
  }
  function mandoMoverFoco(dx, dy) {
    const L = enfocables(); if (!L.length) return;
    const act = document.activeElement && L.includes(document.activeElement) ? document.activeElement : null;
    if (act && act.type === 'range' && dx) { const st = +act.step || 0.05; act.value = clamp(+act.value + dx * st, +act.min, +act.max); act.dispatchEvent(new Event('input', { bubbles: true })); act.dispatchEvent(new Event('change', { bubbles: true })); return; }
    if (!act) { const p = L.find((e) => e.classList.contains('bigplay') || e.classList.contains('y') || e.classList.contains('siguiente')) || L[0]; p.focus({ focusVisible: true }); return; }
    const a = act.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let mejor = null, mp = Infinity;
    for (const e of L) {
      if (e === act) continue;
      const r = e.getBoundingClientRect(), ex = r.left + r.width / 2, ey = r.top + r.height / 2, vx = ex - ax, vy = ey - ay;
      const avance = vx * dx + vy * dy; if (avance <= 4) continue;            // tiene que estar en esa dirección
      const lateral = Math.abs(vx * dy) + Math.abs(vy * dx);                  // y cuanto menos se desvíe, mejor
      const p = avance + lateral * 2.2; if (p < mp) { mp = p; mejor = e; }
    }
    if (mejor) { mejor.focus({ focusVisible: true }); mejor.scrollIntoView && mejor.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  function mandoAtras() {
    if ($('#modalWrap').classList.contains('show') && modalCloser) { modalCloser(); return; }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const v = document.querySelector('[data-volver], .back, #btnBack'); if (v && v.offsetParent) v.click();
  }
  let mandoT0 = 0;
  function mandoBucle(ahora) {
    MANDO.raf = 0;
    const g = mandoActual(); if (!g) return;
    const dt = Math.min(0.05, (ahora - (mandoT0 || ahora)) / 1000); mandoT0 = ahora;
    const B = g.buttons.map((b) => b.pressed), V = g.buttons.map((b) => b.value), P = MANDO.previo;
    const pulso = (i) => B[i] && !P[i];
    const lx = ejeLimpio(g.axes[0] || 0), ly = ejeLimpio(g.axes[1] || 0), rx = ejeLimpio(g.axes[2] || 0), ry = ejeLimpio(g.axes[3] || 0);
    const hayEntrada = B.some(Boolean) || lx || ly || rx || ry;
    if (hayEntrada) { MANDO.ultimo = performance.now(); if (!MANDO.activo) { MANDO.activo = true; document.body.classList.add('mando'); } }
    const jugando = state === 'play' && !modalAbierto() && renderMode !== 'edit';
    if (jugando) {
      if (botDrv.on) { if (pulso(0)) botSkip(); }
      else {
        if (pulso(9)) pauseMenu();
        if (pulso(3)) toggleCam();
        if (pulso(2) && mode !== 'online' && mode !== 'match') restartHole();
        if (!ball.moving) {
          const rot = (B[14] ? 1 : 0) - (B[15] ? 1 : 0) - lx, pw = (B[12] ? 1 : 0) - (B[13] ? 1 : 0) - ly;
          if (rot) { aim.angle += rot * 1.5 * dt * (Math.abs(rot) > 0.95 ? 1.25 : 1); aim.dirty = true; cam.free = false; }
          if (pw) { aim.power = clamp(aim.power + pw * 0.6 * dt, 0.03, 1); aim.dirty = true; }
          if (pulso(0)) shoot(Math.sin(aim.angle), Math.cos(aim.angle), aim.power);
        }
        if ((rx || ry) && cam.mode !== 'top') { const inv = save.set.invert ? -1 : 1; cam.yaw -= rx * 2.4 * dt * inv; cam.pitch = clamp(cam.pitch + ry * 1.6 * dt * inv, 0.12, 1.45); cam.free = true; }
        const zoom = (V[6] || 0) - (V[7] || 0); if (Math.abs(zoom) > 0.1) cam.dist = clamp(cam.dist * Math.pow(1.9, zoom * dt), 1.8, 18);
      }
    } else if (renderMode !== 'edit') {
      // menús: foco con repetición (primera tras 380 ms, luego cada 150 ms)
      let dx = (B[15] ? 1 : 0) - (B[14] ? 1 : 0), dy = (B[13] ? 1 : 0) - (B[12] ? 1 : 0);
      if (!dx && !dy) { if (Math.abs(lx) > 0.5 || Math.abs(ly) > 0.5) { if (Math.abs(lx) > Math.abs(ly)) dx = Math.sign(lx); else dy = Math.sign(ly); } }
      const d = dx || dy ? dx + ',' + dy : null;
      if (d && d !== MANDO.dir) { MANDO.dir = d; MANDO.repetir = ahora + 380; mandoMoverFoco(dx, dy); }
      else if (d && ahora > MANDO.repetir) { MANDO.repetir = ahora + 150; mandoMoverFoco(dx, dy); }
      else if (!d) MANDO.dir = null;
      if (pulso(0)) { const a = document.activeElement; if (a && a !== document.body && a.click) a.click(); else mandoMoverFoco(0, 1); }
      if (pulso(1)) mandoAtras();
      if (pulso(9) && state === 'play') pauseMenu();
    }
    MANDO.previo = B;
    MANDO.raf = requestAnimationFrame(mandoBucle);
  }
  function mandoEmpezar() { if (!MANDO.raf) { mandoT0 = 0; MANDO.raf = requestAnimationFrame(mandoBucle); } }
  window.addEventListener('gamepadconnected', (e) => { MANDO.idx = e.gamepad.index; mandoEmpezar(); toast('Mando conectado: ' + (e.gamepad.vibrationActuator ? 'con vibración' : 'sin vibración'), 1800); });
  window.addEventListener('gamepaddisconnected', (e) => { if (e.gamepad.index === MANDO.idx) MANDO.idx = -1; if (!mandoActual()) { MANDO.activo = false; document.body.classList.remove('mando'); } });
  // el ratón, el teclado o el dedo devuelven la interfaz a su modo normal
  window.addEventListener('pointerdown', () => { if (MANDO.activo) { MANDO.activo = false; document.body.classList.remove('mando'); } }, true);
