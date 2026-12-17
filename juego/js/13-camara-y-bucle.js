  // ================================================================ cámara y bucle
  // presentación de un mundo nuevo: la cámara recorre el hoyo de la salida al hoyo en VUELO_S segundos (solo es imagen: no toca la física)
  const VUELO_S = 3;
  function rutaVuelo(c) {
    const pts = [[c.start.x, c.start.y, c.start.z]];
    for (const s of (c.segs || []).slice(1)) { const k = ckey(s.start[0], s.start[1]), q = c.cells.get(k); pts.push([s.start[0] + 0.5, q ? q.h0 : c.start.y, s.start[1] + 0.5]); }
    pts.push([c.hole.x, c.hole.y, c.hole.z]);
    const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
    return { pts, L, total: L[L.length - 1] || 1 };
  }
  function puntoRuta(r, f) {
    const d = clamp(f, 0, 1) * r.total; let i = 1; while (i < r.L.length - 1 && r.L[i] < d) i++;
    const a = r.pts[i - 1], b = r.pts[i], u = r.L[i] > r.L[i - 1] ? (d - r.L[i - 1]) / (r.L[i] - r.L[i - 1]) : 0;
    return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
  }
  // ---------------------------------------------------------------- pausa visual al salir la bola
  // En golpes de más del 85 % la bola se DIBUJA quieta 40–60 ms y luego alcanza a la de verdad en 100 ms.
  // La física no se toca: la bola real sale en el mismo instante de siempre; solo cambia dónde se pinta.
  const salida = { hasta: 0, fin: 0, x: 0, y: 0, z: 0 };
  function pausaSalida(power) {
    if (power <= 0.85) return;
    const now = performance.now(), ms = 40 + clamp((power - 0.85) / 0.15, 0, 1) * 20;
    salida.hasta = now + ms; salida.fin = salida.hasta + 100; salida.x = ball.x; salida.y = ball.y; salida.z = ball.z;
  }
  function posVisual(v) {
    const now = performance.now();
    if (now >= salida.fin) return v.set(ball.x, ball.y, ball.z);
    if (now < salida.hasta) return v.set(salida.x, salida.y, salida.z);
    const f = (now - salida.hasta) / 100, e = f * f * (3 - 2 * f);
    return v.set(lerp(salida.x, ball.x, e), lerp(salida.y, ball.y, e), lerp(salida.z, ball.z, e));
  }
  // ---------------------------------------------------------------- achatado de la bola al golpearla
  // La esfera se aplasta al 0,85 en la dirección del golpe (y se ensancha un poco en las otras dos, para que no
  // pierda volumen) durante 60 ms, y luego vuelve con un rebote elástico que se apaga en unos 300 ms.
  // Se hace con dos grupos: uno gira el eje X hacia la dirección del golpe y escala, y el de dentro deshace el giro,
  // así la escala va en la dirección del mundo y ni el giro de la bola al rodar ni el del gorro hacia la cámara cambian.
  const APLASTA = 0.85, APLASTA_MS = 60;
  const _ejeX = new THREE.Vector3(1, 0, 0), _dirG = new THREE.Vector3();
  function ponerAplastado(m) {
    const fuera = new THREE.Group(), dentro = new THREE.Group();
    // el gorro, la cara y los accesorios (deco) se aplastan junto con la bola, si no la bola los atravesaría
    m.root.add(fuera); fuera.add(dentro); dentro.add(m.ball); dentro.add(m.deco);
    m.aplasta = { fuera, dentro, t0: -1e9, congelar: null };
  }
  function aplastar(m, dx, dz) {
    if (!m || !m.aplasta) return;
    const a = m.aplasta; _dirG.set(dx, 0, dz).normalize();
    a.fuera.quaternion.setFromUnitVectors(_ejeX, _dirG); a.dentro.quaternion.copy(a.fuera.quaternion).invert();
    a.t0 = performance.now();
  }
  function factorAplastado(ms) {
    if (ms < 0 || ms > APLASTA_MS + 400) return 1;
    if (ms <= APLASTA_MS) return APLASTA;
    const t = (ms - APLASTA_MS) / 1000;
    return 1 - (1 - APLASTA) * Math.exp(-t / 0.07) * Math.cos(t * 2 * Math.PI / 0.16);
  }
  function actualizarAplastado(m) {
    if (!m || !m.aplasta) return;
    const a = m.aplasta, s = factorAplastado(a.congelar != null ? a.congelar : performance.now() - a.t0), o = 1 / Math.sqrt(s);
    a.fuera.scale.set(s, o, o);
  }
  // ---------------------------------------------------------------- temblor de cámara por "trauma"
  // Golpes de más del 80 % y choques de más de 4 u/s suman trauma (0–1). El temblor es trauma², el trauma baja 1,6 por
  // segundo, desplaza la cámara como mucho 0,05 unidades y la gira unos 1,4°. Se aplica DESPUÉS del seguimiento de
  // cámara y se quita antes del siguiente, así no se acumula. Con «reducir movimiento» en el sistema no tiembla nunca.
  const temblor = { t: 0, off: new THREE.Vector3(), sinMov: typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null };
  function sacudir(x) { if (temblor.sinMov && temblor.sinMov.matches) return; temblor.t = Math.min(1, temblor.t + x); }
  function quitarTemblor() { if (temblor.off.lengthSq()) { camera.position.sub(temblor.off); temblor.off.set(0, 0, 0); } }
  function aplicarTemblor(dt) {
    if (temblor.t <= 0) return;
    temblor.t = Math.max(0, temblor.t - 1.6 * dt);
    const s = temblor.t * temblor.t, w = performance.now() / 1000;
    // ruido suave hecho con senos de frecuencias distintas (no usa Math.random)
    const n = (a, b, c) => Math.sin(w * a + b) * 0.6 + Math.sin(w * c + b * 1.7) * 0.4;
    temblor.off.set(n(37, 0.3, 59), n(41, 1.1, 67), n(43, 2.3, 53));
    if (temblor.off.length() > 1) temblor.off.normalize();
    temblor.off.multiplyScalar(0.05 * s);
    camera.position.add(temblor.off);
    camera.rotateZ(1.4 * Math.PI / 180 * s * n(31, 4.2, 47));
  }
  function updateCamera(dt) {
    const c = course; if (!c) return;
    const cx = (c.bounds.x0 + c.bounds.x1) / 2, cz = (c.bounds.z0 + c.bounds.z1) / 2;
    const cy = (c.bounds.y0 + c.bounds.y1) / 2;
    const ext = Math.max(c.bounds.x1 - c.bounds.x0, c.bounds.z1 - c.bounds.z0);
    let tx, ty, tz, pitch = cam.pitch, dist = cam.dist, yaw = cam.yaw;
    const k = 1 - Math.pow(0.0005, dt);
    if (state === 'menu' || mode === 'preview') {
      if (!menuQuieto()) cam.orbit += dt * 0.12; tx = cx; ty = cy; tz = cz; yaw = cam.orbit; pitch = 0.62; dist = ext * 0.85 + 5;
      if (mode === 'preview' && innerWidth > 760) { tx = cx - Math.cos(yaw) * ext * 0.25; tz = cz + Math.sin(yaw) * ext * 0.25; }
    } else if (specTarget()) {
      const g = specTarget();
      tx = g.x; ty = g.y; tz = g.z;
      if (!spec.free && g.aim) { cam.yaw = lerpAngle(cam.yaw, g.aim.y, 1 - Math.pow(0.01, dt)); cam.pitch = lerp(cam.pitch, clamp(g.aim.pi, 0.12, 1.45), 1 - Math.pow(0.01, dt)); cam.dist = lerp(cam.dist, clamp(g.aim.d, 1.8, 18), 1 - Math.pow(0.01, dt)); }
      yaw = cam.yaw; pitch = cam.pitch; dist = cam.dist;
    } else if (cam.mode === 'top' || state === 'spectate' || (state === 'result' && mode !== 'career' && mode !== 'daily')) {
      cam.orbit += dt * 0.08; tx = cx; ty = cy; tz = cz; yaw = cam.yaw + cam.orbit; pitch = 0.95; dist = ext * 0.7 + 5;
    } else {
      tx = ball.x + ball.vx * 0.12; ty = ball.y; tz = ball.z + ball.vz * 0.12;
      const flying = ball.moving && ball.air && !ball.inHole && (ball.vy > 0.8 || (ball.y - (cellAt(ball.x, ball.z) ? heightAtPoint(cellAt(ball.x, ball.z), ball.x, ball.z) : ball.y - 1)) > 0.3);
      cam.air = lerp(cam.air || 0, flying ? 1 : 0, 1 - Math.pow(flying ? 0.05 : 0.3, dt));
      dist = dist * (1 + 0.75 * cam.air); pitch = Math.min(1.3, pitch + 0.22 * cam.air);
      { const fv = factorVertical(); pitch = Math.min(1.38, pitch + 0.16 * fv); dist *= 1 + 0.12 * fv; }   // en vertical, cámara más alta
      if (!ball.moving && !cam.free && !aim.dragging) { cam.yaw = lerpAngle(cam.yaw, aim.angle + Math.PI, 1 - Math.pow(0.002, dt)); yaw = cam.yaw; }
    }
    cam.target.x = lerp(cam.target.x, tx, k); cam.target.y = lerp(cam.target.y, ty, k); cam.target.z = lerp(cam.target.z, tz, k);
    const want = _want.set(cam.target.x + Math.sin(yaw) * Math.cos(pitch) * dist, cam.target.y + Math.sin(pitch) * dist, cam.target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    if (cam.vuelo > 0 && cam.vueloRuta) {
      cam.vuelo = Math.max(0, (cam.vueloFin - performance.now()) / 1000);   // 3 s de reloj real, aunque el ordenador vaya lento
      const f = 1 - cam.vuelo / VUELO_S, e = f * f * (3 - 2 * f), r = cam.vueloRuta;
      const p = puntoRuta(r, e), q = puntoRuta(r, Math.min(1, e + 0.15)), alto = 2.6 + Math.min(6, r.total * 0.08);
      const dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz) || 1;
      camera.position.set(p[0] - dx / l * 2.2, Math.max(p[1], q[1]) + alto, p[2] - dz / l * 2.2);
      camera.lookAt(q[0], q[1], q[2]);
      // al terminar, la cámara baja suave hasta la bola
      if (cam.vuelo <= 0) { cam.introFrom.copy(camera.position); cam.intro = cam.introDur = 1.2; cam.target.set(ball.x, ball.y, ball.z); for (const [fn, ms] of (cam.trasVuelo || [])) setTimeout(fn, ms); cam.trasVuelo = []; }
    } else if (cam.intro > 0) {
      cam.intro = Math.max(0, cam.intro - dt);
      const f = 1 - cam.intro / (cam.introDur || 2.2), e = f * f * (3 - 2 * f);
      camera.position.copy(cam.introFrom).lerp(want, e);
      camera.lookAt(lerp(cx, cam.target.x, e), lerp(cy, cam.target.y, e), lerp(cz, cam.target.z, e));
    } else { camera.position.lerp(want, state === 'play' ? 1 : k); camera.lookAt(cam.target); }
    if (camForzada) { camera.position.set(camForzada[0], camForzada[1], camForzada[2]); camera.lookAt(camForzada[3], camForzada[4], camForzada[5]); }   // solo pruebas
    if (scene.fog) scene.fog.density = fogBase * clamp(6 / dist, 0.3, 1);
    ocultarPropsCerca(propGroups, camera.position.x, camera.position.z);
    if (skyDome) skyDome.position.set(camera.position.x, 0, camera.position.z);
  }
  // elementos de la interfaz que se tocan en cada fotograma: se buscan una sola vez
  const _want = new THREE.Vector3();
  const UI = {}; const ui = (id) => UI[id] || (UI[id] = document.getElementById(id));
  const _aimCol = new THREE.Color();
  // ---------------------------------------------------------------- barra de potencia
  // El relleno va de azul (0 %) a amarillo y naranja (100 %), como la flecha de apuntar (apto para daltonismo); una rayita blanca marca la potencia del
  // último tiro y al soltar la barra da un rebote del 3 % (se queda visible 0,35 s para que se vea).
  const barra = { ultimo: -1, suelta: 0 };
  function pintarPotencia(power) {
    const h = Math.round(tonoPotencia(power)), pct = Math.round(power * 100);
    ui('power').classList.add('show'); ui('powerFill').style.width = pct + '%';
    ui('powerFill').style.background = `linear-gradient(180deg,hsl(${h},95%,66%),hsl(${h},90%,48%))`;
    ui('powerPct').textContent = pct + '%';
    const m = ui('powerLast'); if (barra.ultimo >= 0) { m.style.display = 'block'; m.style.left = (barra.ultimo * 100) + '%'; } else m.style.display = 'none';
  }
  function soltarPotencia(power) {
    barra.ultimo = power; barra.suelta = performance.now(); pintarPotencia(power);
    const p = ui('power'); p.classList.remove('bote'); void p.offsetWidth; p.classList.add('bote');
  }
  // ---------------------------------------------------------------- guía de trayectoria
  // Mientras se apunta, simula 0,6 s del tiro con la simulación de los robots y reparte los 40 puntos a lo largo del
  // recorrido, cada vez más transparentes. En los mundos 1 a 5 (y en el diario y los hoyos de la comunidad, que no
  // tienen mundo) la guía llega hasta el primer rebote; del mundo 6 en adelante solo marca la dirección.
  const GUIA_SEG = 0.6, GUIA_N = 40, GUIA_DIR = 1.2;
  function guiaCompleta() { const w = course && course.world; return !w || w <= 5; }
  function dibujarGuia(power) {
    let pts;
    if (guiaCompleta()) pts = auto.recorrido(ball, aim.angle, power, simTime, GUIA_SEG, true).pts;
    else { const dx = Math.sin(aim.angle), dz = Math.cos(aim.angle); pts = [[ball.x, ball.y, ball.z], [ball.x + dx * GUIA_DIR, ball.y, ball.z + dz * GUIA_DIR]]; }
    // longitud acumulada del recorrido, para repartir los puntos a la misma distancia unos de otros
    const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
    const total = L[L.length - 1], paso = Math.max(total / GUIA_N, 0.07), n = Math.min(GUIA_N, Math.floor(total / paso));
    const alpha = guideMesh.geometry.attributes.aAlpha;
    let j = 1;
    for (let k = 0; k < n; k++) {
      const d = (k + 1) * paso; while (j < L.length - 1 && L[j] < d) j++;
      const a = pts[j - 1], b = pts[j], f = L[j] > L[j - 1] ? (d - L[j - 1]) / (L[j] - L[j - 1]) : 0;
      _p.set(lerp(a[0], b[0], f), lerp(a[1], b[1], f) - R * 0.45, lerp(a[2], b[2], f));
      _s.setScalar(1.7 - 0.6 * k / GUIA_N); _m.compose(_p, _q.identity(), _s); guideMesh.setMatrixAt(k, _m);
      alpha.array[k] = 1 - 0.92 * k / Math.max(1, n - 1);
    }
    _s.setScalar(1);
    guideMesh.count = n; guideMesh.visible = n > 0; guideMesh.instanceMatrix.needsUpdate = true; alpha.needsUpdate = true;
  }
  const _axis = new THREE.Vector3(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3();
  function updateDynamic(dt) {
    if (!course) return;
    for (const w of waterMats) w.uniforms.uTime.value = simTime;
    for (const o of dyn.movers) { const bb = moverBox(o.b, simTime); o.m.position.x = (bb.x0 + bb.x1) / 2; o.m.position.z = (bb.z0 + bb.z1) / 2; }
    for (const o of dyn.doors) { const top = doorTop(o.b, simTime), h = Math.max(0.01, top - o.b.y0); o.m.scale.y = h; o.m.position.y = o.b.y0 + h / 2; }
    for (const o of dyn.spinners) o.grp.rotation.y = -spinnerAngle(o.s, simTime);
    updateCritters(simTime);
    // flechas de las cintas: avanzan a la velocidad de la cinta (BELT_SPEED) hacia donde apunta cada una (la casilla mide 0,94)
    if (texCache.belt) texCache.belt.offset.y = -((simTime * BELT_SPEED / 0.94) % 1);
    if (texCache.galon) texCache.galon.offset.y = -((simTime * 0.35) % 1);   // galones de las pendientes, despacio cuesta abajo
    for (const o of dyn.plats) { const off = platOff(o.p, simTime); o.grp.position.x = o.bx + (o.p.axis === 'x' ? off : 0); o.grp.position.z = o.bz + (o.p.axis === 'z' ? off : 0); }
    if (!ball.moving && ball.ridePlat && state === 'play') { const off = platOff(ball.ridePlat, simTime); if (ball.ridePlat.axis === 'x') ball.x = ball.rideBase + off; else ball.z = ball.rideBase + off; }
    for (const f of dyn.flags) {
      const pos = f.mesh.geometry.attributes.position, base = f.base;
      for (let i = 0; i < pos.count; i++) { const x = base[i * 3]; pos.array[i * 3 + 2] = Math.sin(simTime * 7 + x * 14) * 0.04 * (x / 0.42) + Math.sin(simTime * 3 + x * 6) * 0.025 * (x / 0.42); }
      pos.needsUpdate = true; f.mesh.geometry.computeVertexNormals();
    }
    for (let q = bumperFlash.length - 1; q >= 0; q--) { const f = bumperFlash[q]; f.t -= dt; if (f.t <= 0) { f.b.mesh.material = stdMat('#e53935', { roughness: 0.35 }); bumperFlash.splice(q, 1); } }
    actualizarParticulas(dt);
    if (!movReducido()) VIENTO_T.value += dt;   // balanceo de la vegetación
    for (let q = splashes.length - 1; q >= 0; q--) { const s = splashes[q]; s.t += dt; const sc = 0.3 + s.t * 1.8; s.m.scale.set(sc, sc, sc); s.m.material.opacity = clamp(1 - s.t / 0.9, 0, 1); if (s.t > 0.9) { s.m.visible = false; s.on = false; splashes.splice(q, 1); } }
    if (flagGroup) {
      const dx = ball.x - course.hole.x, dz = ball.z - course.hole.z, dd = Math.hypot(dx, dz);
      const near = dd < 0.8 || state === 'holed';
      flagGroup.position.y = lerp(flagGroup.position.y, course.hole.y + (near ? 0.9 : 0), 1 - Math.pow(0.002, dt));
      drawSign(Math.max(0, Math.round(dd * M_PER_CELL)) + 'm');
      signSprite.visible = state === 'play' || state === 'spectate';
      const sc = clamp(camera.position.distanceTo(flagGroup.position) * 0.06, 0.35, 2.2); signSprite.scale.set(sc, sc, 1);
    }
    if (player) {
      if (state === 'holed') {
        holedT += dt; const t = clamp(holedT / 0.5, 0, 1);
        if (profCopa) {
          // cae dentro de la copa y se queda en el fondo, a tamaño real
          const tc = clamp(holedT / 0.35, 0, 1);
          player.root.position.set(lerp(ball.x, course.hole.x, tc * 0.8), course.hole.y + R - 0.03 - tc * tc * (profCopa - 0.03), lerp(ball.z, course.hole.z, tc * 0.8));
          player.root.scale.setScalar(R);
        } else {
          player.root.position.set(lerp(ball.x, course.hole.x, t), course.hole.y + R - 0.07 - t * 0.3, lerp(ball.z, course.hole.z, t));
          player.root.scale.setScalar(R * (1 - t * 0.85));
        }
        if (player.sombra) player.sombra.visible = false;
      } else {
        const sp = Math.hypot(ball.vx, ball.vz);
        // la bola rueda: gira solo la esfera (el gorro, la cara y los accesorios van en deco y siguen mirando a la cámara)
        // eje (vz, 0, −vx)/v y ángulo v·dt/R, aplicado en el espacio del mundo (premultiply)
        if (sp > 0.01 && ball.moving) { _axis.set(ball.vz / sp, 0, -ball.vx / sp); _q.setFromAxisAngle(_axis, (ball.slide && course.pv >= 3 && !ball.air ? Math.min(sp, ball.wR || 0) : sp) * dt / R); player.ball.quaternion.premultiply(_q); }   // al resbalar (física 3) gira menos de lo que avanza
        posVisual(player.root.position); actualizarAplastado(player);
        if (popT > 0) { popT -= dt * 3; player.root.scale.setScalar(R * clamp(1 - popT, 0.05, 1)); } else player.root.scale.setScalar(R);
        colocarSombraFalsa(player, player.root.position.x, player.root.position.y, player.root.position.z, ball.air || ball.inHole ? null : player.root.position.y - R);
        if (state === 'play') Snd.setRoll(ball.moving && !ball.air ? sp : 0, ball.surface);
      }
      player.deco.rotation.y = Math.atan2(camera.position.x - ball.x, camera.position.z - ball.z);
      if (player.hat.userData.spin) player.hat.userData.spin.rotation.y += dt * (ball.moving ? 20 : 4); if (player.hat.userData.spinZ) player.hat.userData.spinZ.rotation.z += dt * 1.5;
      if (mode === 'preview' || (mode === 'match' && state === 'spectate') || (mode === 'online' && net.sentHoled)) player.root.visible = false;
    }
    trail.update(dt, ball.moving && state === 'play');
    const canShoot = state === 'play' && !ball.moving;
    dashRing.visible = canShoot && !aim.dragging; dashRing.position.set(ball.x, ball.y - R + 0.01, ball.z); dashRing.rotation.z += dt * 0.6;
    if (canShoot && (aim.dragging || aimKeys || botDrv.showAim)) {
      const power = aim.dragging ? aim.dragPower : aim.power, dx = Math.sin(aim.angle), dz = Math.cos(aim.angle), len = 0.45 + power * 1.6;
      aimMesh.visible = true; aimMesh.scale.set(1, len, 1); aimMesh.position.set(ball.x + dx * len / 2, ball.y - R + 0.012, ball.z + dz * len / 2);
      aimMesh.rotation.x = -Math.PI / 2; aimMesh.rotation.y = Math.atan2(-dx, -dz);
      aimMesh.material.color.copy(colorPotencia(_aimCol, power));
      const pct = Math.round(power * 100);
      if (UI._pct !== pct) { UI._pct = pct; pintarPotencia(power); }
      dibujarGuia(power);
    } else { aimMesh.visible = false; guideMesh.count = 0; if (UI._pct !== -1 && performance.now() - barra.suelta > 350) { UI._pct = -1; ui('power').classList.remove('show'); } }
    const oa = ui('offArrow');
    if (state === 'play' && course && cam.intro <= 0 && !(cam.vuelo > 0)) {
      _v.set(course.hole.x, course.hole.y + 0.6, course.hole.z).project(camera);
      const W = innerWidth, H = innerHeight, behind = _v.z > 1;
      let sx = (_v.x + 1) / 2 * W, sy = (1 - _v.y) / 2 * H;
      const inView = !behind && sx > 30 && sx < W - 30 && sy > 110 && sy < H - 100;
      if (!inView) {
        if (behind) { sx = W - sx; sy = H - sy; }
        const cx = W / 2, cy = H / 2, ang = Math.atan2(sy - cy, sx - cx), m = 46;
        const t = Math.min((W / 2 - m) / Math.abs(Math.cos(ang) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(ang) || 1e-6));
        oa.style.display = 'block'; oa.style.left = (cx + Math.cos(ang) * t) + 'px'; oa.style.top = clamp(cy + Math.sin(ang) * t, 110, H - 110) + 'px';   // fuera de la píldora de arriba y de los botones de abajo
        oa.querySelector('.a').style.transform = `rotate(${ang}rad)`;
        oa.querySelector('.d').textContent = Math.round(Math.hypot(ball.x - course.hole.x, ball.z - course.hole.z) * M_PER_CELL) + 'm';
      } else oa.style.display = 'none';
    } else oa.style.display = 'none';
    for (const g of ghosts.values()) {
      if (!g.model) continue;
      const f = 1 - Math.pow(0.001, dt);
      // entre mensaje y mensaje, la bola del otro sigue avanzando con su velocidad (hasta 0,3 s)
      if (g.mv && g.posAt && performance.now() - g.posAt < 300) { g.tx += (g.vx || 0) * dt; g.tz += (g.vz || 0) * dt; }
      const ox = g.x, oz = g.z;
      g.x = lerp(g.x, g.tx, f); g.y = lerp(g.y, g.ty, f); g.z = lerp(g.z, g.tz, f);
      // las bolas de los demás también ruedan, según lo que avanzan en pantalla
      { const mx = g.x - ox, mz = g.z - oz, d = Math.hypot(mx, mz); if (d > 1e-5 && g.model.ball) { _axis.set(mz / d, 0, -mx / d); _q.setFromAxisAngle(_axis, d / R); g.model.ball.quaternion.premultiply(_q); } }
      g.model.root.position.set(g.x, g.y, g.z); colocarSombraFalsa(g.model, g.x, g.y, g.z, null); g.model.deco.rotation.y = Math.atan2(camera.position.x - g.x, camera.position.z - g.z);
      g.model.root.visible = !g.done && mode === 'online';
    }
    const paused = ui('modalWrap').classList.contains('show') && mode !== 'online' && mode !== 'match';
    if (clockOn && state === 'play' && !paused) { holeClock += dt; const tt = fmtTime(holeClock); if (UI._time !== tt) { UI._time = tt; ui('hudTime').textContent = tt; } }
  }
  // encuadra la bola (con su gorro) en el hueco que deja libre el panel de la tienda
  const _cajaShow = new THREE.Box3();
  function fitShopCam() {
    const w = innerWidth, h = innerHeight, tanV = Math.tan(16 * Math.PI / 180);
    const pan = document.querySelector('#shop .spanel'), pr = pan ? pan.getBoundingClientRect() : null;
    const tb = document.getElementById('tryBar'), tr = tb && tb.classList.contains('show') ? tb.getBoundingClientRect() : null;
    let x0 = 0, x1 = w, y0 = 100, y1 = h - 16;
    if (pr && w >= 760) { x0 = pr.right + 10; if (tr) y1 = tr.top - 8; }
    else if (pr) { y0 = 92; y1 = (tr ? tr.top : pr.top) - 8; }
    const fw = Math.max(80, x1 - x0), fh = Math.max(80, y1 - y0);
    // lo que tiene que caber: la bola y el gorro (de y = −1,15 a y = 2,85) y un poco de estela a los lados
    let top = 2.0; if (showModel) { const b = _cajaShow.setFromObject(showModel.root); if (isFinite(b.max.y)) top = Math.max(2.2, b.max.y + 0.2); }
    const bot = -1.35, needH = (top - bot) * 1.12, needW = 3.4, cyW = (top + bot) / 2;
    const d = Math.max(needH / (2 * tanV * (fh / h)), needW / (2 * tanV * showCam.aspect * (fw / w)), 5);
    const halfH = tanV * d, halfW = halfH * showCam.aspect;
    const nx = ((x0 + x1) / 2 / w) * 2 - 1, ny = 1 - ((y0 + y1) / 2 / h) * 2;
    const cx = -nx * halfW, cyc = cyW - ny * halfH;
    showCam.position.set(cx, cyc, d); showCam.lookAt(cx, cyc, 0);
  }
  function updateShow(dt) {
    if (!showModel) return;
    showModel.ball.rotation.y += dt * 0.9; showModel.ball.rotation.x = 0.25;
    showModel.deco.rotation.y = Math.sin(simTime * 0.8) * 0.5;
    showModel.root.position.y = Math.sin(simTime * 1.6) * 0.06;
    if (showModel.hat.userData.spin) showModel.hat.userData.spin.rotation.y += dt * 6; if (showModel.hat.userData.spinZ) showModel.hat.userData.spinZ.rotation.z += dt * 1.5;
    if (showFit) fitShopCam(); else { showCam.position.set(-showOffsetX, 0.5, 9.5); showCam.lookAt(-showOffsetX, -0.35, 0); }
    if (showBand) showBand.position.y = showModel.root.position.y;
  }

  let last = performance.now(), acc = 0; const FIXED = 1 / 120;
  // Calidad adaptativa por pasos. Se lleva una media móvil exponencial del tiempo de fotograma (solo en partida) y,
  // cada 2 s, si va por encima de 22 ms (< 45 FPS) se baja un paso; si va por debajo de 17 ms (> 58 FPS) durante
  // 6 s seguidos, se sube uno. Los pasos, en orden: 1) quitar efectos (sombras PCF sin suavizar y sin chispas de
  // la estela), 2) mapa de sombra a 1024, 3–5) resolución al 85 %, 70 % y 60 %. No toca los ajustes del jugador.
  const perf = { ema: 1 / 60, t: 0, paso: 0, bien: 0 };
  let efectosOn = true;
  function aplicarPaso(n) {
    efectosOn = n < 1;
    const tipo = n >= 1 ? THREE.PCFShadowMap : SOMBRA_SUAVE;
    if (renderer.shadowMap.type !== tipo) { renderer.shadowMap.type = tipo; scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.needsUpdate = true); }); }
    const tam = n >= 2 ? 1024 : 2048;
    if (sun.shadow.mapSize.x !== tam) { sun.shadow.mapSize.set(tam, tam); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    renderer.shadowMap.needsUpdate = true;
    const base = Math.min(window.devicePixelRatio || 1, save.set.quality === 'baja' ? 0.75 : (save.set.quality === 'media' ? 1 : 2));
    renderer.setPixelRatio(base * [1, 1, 1, 0.85, 0.7, 0.6][n]);
  }
  function adaptRes(rawDt) {
    if (rawDt > 0.2 || document.hidden) return;                      // pestaña en segundo plano o pausa larga: no cuenta
    perf.ema += (rawDt - perf.ema) * 0.05; perf.t += rawDt;
    if (perf.t < 2) return; perf.t = 0;
    if (perf.ema > 1 / 45 && perf.paso < 5) { perf.bien = 0; aplicarPaso(++perf.paso); }
    else if (perf.ema < 1 / 58 && perf.paso > 0) { if (++perf.bien >= 3) { perf.bien = 0; aplicarPaso(--perf.paso); } }
    else perf.bien = 0;
  }
  // Fuera de la partida (menú, carrera, tienda) se dibuja como mucho a 30 FPS; con la pestaña oculta, nada; y con
  // «reducir movimiento» el diorama no gira, así que solo se redibuja una vez por segundo (por si cambia el tamaño).
  let ultimoMenu = 0;
  const menuQuieto = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function saltarFotograma(now) {
    if (document.hidden) return true;
    if (state !== 'menu' || renderMode === 'edit') return false;
    const paso = menuQuieto() && renderMode === 'course' ? 1000 : 1000 / 30;
    if (now - ultimoMenu < paso - 3) return true;
    ultimoMenu = now; return false;
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (saltarFotograma(now)) return;
    const rawDt = Math.min(0.25, (now - last) / 1000); const dt = Math.min(0.05, rawDt) * cineEscala(rawDt); last = now;   // cineEscala: cámara lenta del hoyo en uno (13e)
    if (state === 'play' || state === 'spectate') adaptRes(rawDt);
    depuFrame(rawDt); teleFrame(rawDt);
    const spd = botDrv.on && mode === 'match' ? botDrv.fast : 1;
    simTime += dt * spd;
    if (renderMode === 'show') { updateShow(dt); renderer.render(show, showCam); return; }
    if (edv.grid) edv.grid.visible = edv.board.visible = edv.cursor.visible = renderMode === 'edit';
    if (renderMode !== 'edit') edOcultarV2();
    if (renderMode === 'edit') { edFrame(dt); return; }
    if (!course) return;
    botDrive(dt);
    if (state === 'play') {
      acc += dt * spd; let n = 0;
      if (isPaused()) { acc = 0; if (ball.tBase != null) ball.tBase += dt; if (auto.pend) auto.pend.t += dt; }
      while (acc >= FIXED && n < 12 * spd) { physStep(FIXED); acc -= FIXED; n++; if (state !== 'play') break; }
      if (n >= 12 * spd) acc = 0;
      updateKeyboard(rawDt);
    }
    if (mode === 'online' && (state === 'play' || state === 'holed')) { net.tickPos(dt); net.tickAim(dt); }
    specFrame(dt);
    Snd.duck(state === 'play' && ball.moving);   // la música baja mientras rueda la bola
    quitarTemblor(); updateDynamic(dt); updateCamera(dt); cineCamara(rawDt); aplicarTemblor(dt); actualizarTrama(dt); actualizarSombras(); Snd.oyente(camera); musicaFrame(); paloFrame(rawDt);
    actualizarReflejo();   // 07b: reflejo planar del agua (calidad alta)
    renderizarEscena();
  }

