  // ================================================================ REPETICIONES Y FANTASMAS (bloque 5.2)
  // Cada tiro se guarda como (ángulo, potencia, instante) más el punto de salida: con eso, la física (determinista, pasos
  // de 1/120 s) reproduce el tiro exactamente igual. Para que el instante baste, los tiros de las personas fijan
  // ball.tBase = simTime al golpear (como ya hacía el piloto automático): la bola usa ese reloj fijo en vez del reloj
  // de los fotogramas, y los obstáculos móviles quedan donde estaban en la partida original.
  // Se guarda la mejor partida de cada hoyo (las 40 últimas) en una clave aparte de localStorage («hoyo2000-rep»): la
  // partida guardada no cambia de formato. En el reto diario, la mejor por tiempo se ve como fantasma.
  const REP_CLAVE = 'hoyo2000-rep', REP_MAX = 40, REP_MUESTRA = 2;   // una muestra cada 2 pasos (60 por segundo)
  const rep = { tiros: [], vista: null, fantasma: null, malla: null };
  function repAlmacen() { try { return JSON.parse(localStorage.getItem(REP_CLAVE) || '{}'); } catch (e) { return {}; } }
  function repClave() {
    if (!course) return null;
    if (mode === 'career' && course.n) return 'c' + course.n;
    if (mode === 'daily' && course.daily != null) return 'd' + course.daily;
    if (mode === 'community' && course.commId) return 'm' + course.commId;
    return null;
  }
  // ---------------------------------------------------------------- registro de los tiros
  {
    const golpearBase = shoot;
    shoot = function (dx, dz, power, byBot) {
      const antes = strokes, x = ball.x, y = ball.y, z = ball.z, t = simTime, r = holeClock;
      golpearBase(dx, dz, power, byBot);
      if (strokes === antes || !ball.moving) return;   // el golpe no se ha dado
      if (antes === 0) rep.tiros = [];
      if (!byBot) ball.tBase = t;
      rep.tiros.push({ a: Math.atan2(dx, dz), p: power, t, r, dx, dz, x, y, z });
    };
    const entrarBase = holeIn;
    holeIn = function () {
      entrarBase();
      const k = repClave(); if (!k || !rep.tiros.length || rep.tiros.length !== strokes) return;
      const nueva = { s: strokes, tiempo: holeClock, tiros: rep.tiros, pv: course.pv || 1, f: Date.now() };
      try {
        const A = repAlmacen(), prev = A[k];
        // la mejor: menos golpes y, a igualdad, menos tiempo (en el diario manda el tiempo: es el fantasma a batir)
        const mejor = !prev || (k[0] === 'd' ? nueva.tiempo < prev.tiempo : (nueva.s < prev.s || (nueva.s === prev.s && nueva.tiempo < prev.tiempo)));
        if (mejor) {
          A[k] = nueva;
          const ks = Object.keys(A); if (ks.length > REP_MAX) ks.sort((p, q) => A[p].f - A[q].f).slice(0, ks.length - REP_MAX).forEach((q) => delete A[q]);
          localStorage.setItem(REP_CLAVE, JSON.stringify(A));
        }
      } catch (e) { }
      rep.ultima = nueva;
    };
  }
  // ---------------------------------------------------------------- simulación de una lista de tiros
  // devuelve un tramo por tiro: { r, t, n, pos: Float32Array [x, y, z, vx, vz] × n }
  function repSimular(tiros) {
    const tramos = [];
    for (const q of tiros) {
      const sp = MIN_SPEED + q.p * (MAX_SPEED - MIN_SPEED);
      const s = { x: q.x, y: q.y, z: q.z, vx: q.dx * sp, vy: 0, vz: q.dz * sp, air: false, teleCd: 0, jumpCell: null, movingTime: 0, inHole: false, surface: 'grass', slide: true, wR: 0, cap: false, labio: null, loop: null, escaped: false, vyr: 0, tBase: q.t, moving: true };
      const out = []; let k = 0, fin = null;
      for (; k < 25 * 120; k++) {
        const ev = integrate(s, FIXED, q.t + s.movingTime, false);
        if (k % REP_MUESTRA === 0) out.push(s.x, s.y, s.z, s.vx, s.vz);
        if (ev) { fin = ev; break; }
        const c = cellAt(s.x, s.z), pv = s.onPlat ? platVel(s.onPlat, q.t + s.movingTime) : [0, 0];
        if (!s.air && !s.inHole && Math.hypot(s.vx - pv[0], s.vz - pv[1]) < 0.05) { const gr = c ? gradAt(c) : [0, 0]; if (!(gr[0] || gr[1]) || s.movingTime > 6) break; }
      }
      out.push(s.x, s.y, s.z, 0, 0);
      tramos.push({ r: q.r, t: q.t, a: q.a, p: q.p, n: out.length / 5, pos: new Float32Array(out), fin });
    }
    return tramos;
  }
  const repMuestra = (tr, i, o) => { i = Math.max(0, Math.min(tr.n - 1, Math.floor(i))) * 5; o[0] = tr.pos[i]; o[1] = tr.pos[i + 1]; o[2] = tr.pos[i + 2]; o[3] = tr.pos[i + 3]; o[4] = tr.pos[i + 4]; return o; };
  const _rm = [0, 0, 0, 0, 0];
  // ---------------------------------------------------------------- ver la repetición
  function verRepeticion(datos) {
    if (!datos || !datos.tiros.length || !course) return;
    const tramos = repSimular(datos.tiros);
    const st0 = state, simT0 = simTime, bx = ball.x, by = ball.y, bz = ball.z;
    rep.vista = { tramos, i: 0, t: -0.7, st0, simT0, bx, by, bz };
    $('#modalWrap').classList.remove('show'); state = 'replay';
    document.body.classList.add('repeticion');
    let b = document.getElementById('repBarra');
    if (!b) { b = document.createElement('div'); b.id = 'repBarra'; b.innerHTML = `<span class="rep-et">${ico('camara')} Repetición</span><span id="repTiro"></span><button class="gbtn" id="repSaltar">Saltar</button>`; document.body.appendChild(b); b.querySelector('#repSaltar').onclick = () => { Snd.click(); repTerminar(); }; }
    b.hidden = false;
    player.root.visible = true; player.root.scale.setScalar(R);
    const tr = tramos[0]; ball.x = tr.pos[0]; ball.y = tr.pos[1]; ball.z = tr.pos[2]; ball.moving = false; ball.vx = ball.vz = 0; aim.angle = tr.a; cam.free = false;
  }
  function repTerminar() {
    const v = rep.vista; if (!v) return;
    rep.vista = null; simTime = Math.max(simTime, v.simT0);
    ball.x = v.bx; ball.y = v.by; ball.z = v.bz; ball.moving = false; ball.vx = ball.vz = 0;
    state = v.st0 === 'replay' ? 'result' : v.st0; holedT = 1;
    document.body.classList.remove('repeticion'); const b = document.getElementById('repBarra'); if (b) b.hidden = true;
    $('#modalWrap').classList.add('show');
  }
  function repFrame(dt) {
    const v = rep.vista;
    if (v) {
      if (state !== 'replay') { rep.vista = null; document.body.classList.remove('repeticion'); const b = document.getElementById('repBarra'); if (b) b.hidden = true; }
      else {
        const tr = v.tramos[v.i];
        v.t += dt;
        const el = document.getElementById('repTiro'); if (el) el.textContent = `Golpe ${v.i + 1} de ${v.tramos.length}`;
        if (v.t < 0) { aim.angle = tr.a; ball.moving = false; simTime = tr.t + v.t; }
        else {
          if (!v.golpe) { v.golpe = true; Snd.hit(tr.p); }
          const idx = v.t * 120 / REP_MUESTRA; repMuestra(tr, idx, _rm);
          ball.x = _rm[0]; ball.y = _rm[1]; ball.z = _rm[2]; ball.vx = _rm[3]; ball.vz = _rm[4]; ball.moving = idx < tr.n - 1; simTime = tr.t + v.t;
          if (idx >= tr.n - 1 + 30) {   // medio segundo quieta y al siguiente tiro
            v.i++; v.t = -0.7; v.golpe = false;
            if (v.i >= v.tramos.length) repTerminar();
          }
        }
      }
    }
    repFantasma();
  }
  // ---------------------------------------------------------------- fantasma del reto diario
  function repFantasma() {
    const f = rep.fantasma;
    const clave = mode === 'daily' && course && course.daily != null ? 'd' + course.daily : null;
    if (!clave) { if (rep.malla) rep.malla.visible = false; return; }
    if (!f || f.clave !== clave || f.course !== course) {
      const d = repAlmacen()[clave];
      rep.fantasma = { clave, course, tramos: d && d.tiros.length && (d.pv || 1) === (course.pv || 1) ? repSimular(d.tiros) : null, tiempo: d && d.tiempo };
      if (rep.fantasma.tramos) toast('Fantasma: tu mejor tiempo de hoy (' + fmtTime(d.tiempo) + ')', 2200);
    }
    const T = rep.fantasma.tramos;
    if (!T || state === 'replay' || save.set.fantasma === false) { if (rep.malla) rep.malla.visible = false; return; }
    if (!rep.malla) {
      rep.malla = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), new THREE.MeshStandardMaterial({ color: 0xbfe3ff, emissive: 0x3a6ea8, emissiveIntensity: 0.5, transparent: true, opacity: 0.45, depthWrite: false, roughness: 0.3 }));
      rep.malla.renderOrder = 4; scene.add(rep.malla);
    }
    if (rep.malla.parent !== scene) scene.add(rep.malla);
    // el fantasma va según el cronómetro del hoyo (que arranca con el primer golpe)
    const t = holeClock; let i = 0; while (i + 1 < T.length && T[i + 1].r <= t) i++;
    const tr = T[i], idx = t < tr.r ? 0 : (t - tr.r) * 120 / REP_MUESTRA; repMuestra(tr, idx, _rm);
    const enHoyo = i === T.length - 1 && tr.fin === 'hole' && idx >= tr.n - 1;
    rep.malla.position.set(_rm[0], _rm[1], _rm[2]); rep.malla.visible = !enHoyo && (state === 'play' || state === 'holed');
  }
  {
    const dinBase = updateDynamic;
    updateDynamic = function (dt) { dinBase(dt); repFrame(dt); };
  }
  // ---------------------------------------------------------------- botón «Repetición» en el resultado
  function repBoton() {
    const datos = rep.ultima; if (!datos) return;
    const fila = document.querySelector('#modal .btnrow'); if (!fila || fila.querySelector('.repbtn')) return;
    const b = document.createElement('button'); b.className = 'gbtn dark repbtn'; b.innerHTML = ico('camara') + ' Repetición'; b.setAttribute('aria-label', 'Ver la repetición del hoyo');
    b.onclick = () => { Snd.click(); verRepeticion(datos); };
    fila.appendChild(b);
  }
  {
    const resBase = showResult;
    showResult = function () { const ok = state === 'holed'; resBase(); if (ok) repBoton(); };
    const comBase = showCommResult;
    showCommResult = function () { const ok = state === 'holed'; comBase(); if (ok) repBoton(); };
  }
