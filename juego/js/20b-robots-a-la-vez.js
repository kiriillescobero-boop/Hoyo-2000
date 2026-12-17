  // ================================================================ ROBOTS QUE JUEGAN A LA VEZ QUE TÚ
  // En «Contra robots» todos salen a la vez en el mismo hoyo. Cada robot tiene su propia bola, que se mueve con la
  // misma física que la tuya (integrate, sin sonido ni efectos), y piensa sus tiros con el planificador del piloto
  // automático: simula muchos tiros y elige uno. El nivel decide cuánto busca, si ve siempre la mejor opción y lo
  // fino que ejecuta el golpe. Las bolas no chocan con la tuya (como fantasmas).
  //
  //   Fácil   · busca poco, a menudo no ve la mejor jugada y falla bastante al ejecutar → suele acabar bastante por encima del par
  //   Normal  · busca bien, a veces no elige la mejor y tiene algo de pulso            → alrededor del par
  //   Difícil · busca mucho, mira también el golpe siguiente y casi no falla           → por debajo del par
  const NIVELES = {
    facil:   { nombre: 'Fácil',   NA: 32, PW: [0.06, 0.13, 0.24, 0.4, 0.6, 0.85], elige: 4, sa: 0.035, sp: 0.075, piensa: [1.0, 1.8], dos: 2, NA2: 12 },
    normal:  { nombre: 'Normal',  NA: 48, PW: [0.05, 0.1, 0.17, 0.26, 0.38, 0.52, 0.7, 0.9], elige: 2, sa: 0.015, sp: 0.03, piensa: [1.3, 2.2], dos: 3, NA2: 16 },
    dificil: { nombre: 'Difícil', NA: 64, PW: [0.04, 0.08, 0.13, 0.19, 0.27, 0.36, 0.47, 0.6, 0.75, 0.92], elige: 1, sa: 0.006, sp: 0.012, piensa: [1.6, 2.6], dos: 6, NA2: 32 }
  };
  function nivelDe(skill) { return skill >= 0.8 ? 'dificil' : (skill >= 0.5 ? 'normal' : 'facil'); }
  function gauss(r) { let u = 0; while (u === 0) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }
  const robots = { on: false, lista: [], acc: 0, t: 0, rnd: Math.random, prisa: 1, esperando: false, humanoHecho: false, gen: 0 };

  // El robot piensa su tiro. Es un generador que evalúa un candidato cada vez que se le llama, para repartir el
  // trabajo entre fotogramas y que la partida no se congele mientras piensa.
  function* pensar(nv, from, t0, r) {
    if (auto.fieldFor !== course) auto.buildField();
    const N = NIVELES[nv], base = Math.atan2(course.hole.x - from.x, course.hole.z - from.z), cands = [];
    for (let a = 0; a < N.NA; a++) {
      const ang = base + a / N.NA * TAU;
      for (const pow of N.PW) {
        const sc = auto.score(from, ang, pow, t0); cands.push({ ang, pow, v: sc.v, r: sc.r }); yield;
        if (sc.v === 0 && N.elige === 1) return cands[cands.length - 1];   // el difícil no deja escapar un tiro que entra
      }
    }
    cands.sort((x, y) => x.v - y.v);
    // opciones distintas (que no acaben en el mismo sitio)
    const ops = [], vistos = new Set();
    for (const c of cands) {
      const k = c.r.ev ? 'ev' + ops.length : ckey(Math.floor(c.r.s.x * 2), Math.floor(c.r.s.z * 2));
      if (vistos.has(k)) continue; vistos.add(k); ops.push(c); if (ops.length >= Math.max(N.elige, N.dos || 0)) break;
    }
    if (!ops.length) return cands[0];
    if (ops[0].v === 0 && N.elige === 1) return ops[0];
    // los niveles normal y difícil miran también el golpe siguiente de sus mejores opciones
    for (const c of ops) c.tot = c.v === 0 ? 0 : c.v + 1;
    if (N.dos) {
      const P2 = [0.05, 0.11, 0.2, 0.33, 0.5, 0.72, 0.92];
      for (const c of ops.slice(0, N.dos)) {
        if (c.v === 0 || c.r.ev) continue;
        const f2 = { x: c.r.s.x, y: c.r.s.y, z: c.r.s.z }, t2 = t0 + c.r.s.movingTime + 1.5, b2 = Math.atan2(course.hole.x - f2.x, course.hole.z - f2.z);
        let m2 = 1e9;
        for (let a = 0; a < N.NA2 && m2 > 0; a++) for (const pow of P2) { const v2 = auto.score(f2, b2 + a / N.NA2 * TAU, pow, t2).v; if (v2 < m2) m2 = v2; yield; }
        c.tot = 1 + m2;
      }
      ops.sort((x, y) => x.tot - y.tot);
    }
    // los menos hábiles no siempre ven la mejor jugada: eligen entre sus primeras opciones (más a menudo las buenas)
    return ops[Math.floor(Math.pow(r(), 1.6) * Math.min(N.elige, ops.length))];
  }
  // tiro con el pulso del nivel: se desvía un poco en dirección y en fuerza
  function ejecutar(nv, c, r) {
    const N = NIVELES[nv];
    return { ang: c.ang + gauss(r) * N.sa, pow: clamp(c.pow * (1 + gauss(r) * N.sp), 0.03, 1) };
  }
  function bolaParada(st, t) {
    const pv = st.onPlat ? platVel(st.onPlat, t) : [0, 0];
    if (st.air || st.inHole || Math.hypot(st.vx - pv[0], st.vz - pv[1]) >= 0.05) return false;
    const c = cellAt(st.x, st.z), gr = c ? gradAt(c) : [0, 0];
    return !(gr[0] || gr[1]) || st.movingTime > 6;
  }
  function bolaRobot(c) { return { x: c.start.x, y: c.start.y + R, z: c.start.z, vx: 0, vy: 0, vz: 0, air: false, teleCd: 0, jumpCell: null, movingTime: 0, inHole: false, surface: 'grass' }; }

  function etiquetaRobot(rb) {
    if (rb.tag) { rb.model.root.remove(rb.tag); if (rb.tag.material.map) rb.tag.material.map.dispose(); rb.tag.material.dispose(); }
    const txt = `🤖 ${rb.p.name} · ${rb.hecho ? (rb.golpes >= course.par + 5 ? 'se rinde' : rb.golpes + ' ✔') : rb.golpes}`;
    rb.tag = nameTag(txt, '#9be7ff'); rb.tag.position.y = 2.6; rb.model.root.add(rb.tag);
  }
  function robotsParar() {
    for (const rb of robots.lista) { if (rb.model) { scene.remove(rb.model.root); disposeBallModel(rb.model); } }
    robots.lista = []; robots.on = false; robots.esperando = false; robots.prisa = 1;
    const el = document.getElementById('esperaRobots'); if (el) el.remove();
  }
  function robotsEmpezar(c, jugadores) {
    robotsParar();
    robots.gen++; robots.on = true; robots.acc = 0; robots.t = simTime; robots.humanoHecho = false; robots.prisa = 1;
    robots.rnd = mulberry32(hashSeed('robots' + c.n + ':' + Date.now()));
    jugadores.forEach((p, i) => {
      const model = makeBallModel(p.cos || botCos(p.name), R); ponerSombraFalsa(model); scene.add(model.root);
      const rb = { p, nv: nivelDe(p.skill), st: bolaRobot(c), desde: null, golpes: 0, hecho: false, mueve: false, fase: 'espera', t: 1.2 + i * 0.7, job: null, sel: null, t0: 0, model, tag: null, dijo: 0 };
      etiquetaRobot(rb); robots.lista.push(rb);
    });
  }
  function robotsTodosHechos() { return robots.lista.every(rb => rb.hecho); }
  function robotAcaba(rb, golpes) {
    rb.hecho = true; rb.golpes = golpes; rb.mueve = false; etiquetaRobot(rb);
    if (!robots.humanoHecho) toast(`🤖 ${rb.p.name}: ${golpes >= course.par + 5 ? 'se rinde' : golpes + ' golpe' + (golpes === 1 ? '' : 's')}`, 1500);
    if (robots.humanoHecho && robotsTodosHechos()) setTimeout(robotsFinRonda, 900);
  }
  // un paso de física de 1/120 s para cada bola de robot que se mueve
  function robotsPaso() {
    for (const rb of robots.lista) {
      if (!rb.mueve || rb.hecho) continue;
      const ev = integrate(rb.st, FIXED, robots.t, false);
      if (ev === 'hole') { robotAcaba(rb, rb.golpes); continue; }
      if (ev) {
        // agua o fuera: un golpe de castigo y vuelve a donde tiró
        rb.golpes++; rb.mueve = false; Object.assign(rb.st, bolaRobot(course), rb.desde);
        if (rb.golpes >= course.par + 5) robotAcaba(rb, course.par + 5); else { rb.fase = 'espera'; rb.t = 0.9; etiquetaRobot(rb); }
        continue;
      }
      if (bolaParada(rb.st, robots.t)) {
        rb.mueve = false; rb.st.vx = rb.st.vy = rb.st.vz = 0;
        if (rb.golpes >= course.par + 5) robotAcaba(rb, course.par + 5); else { rb.fase = 'espera'; rb.t = 0.5; }
      }
    }
    robots.t += FIXED;
  }
  // cada fotograma: física de los robots, sus pensamientos (con un tope de tiempo) y dibujarlos
  function robotsFrame(dt) {
    if (!robots.on) return;
    if (mode !== 'match' || !course || renderMode !== 'course') { robotsParar(); return; }
    if (isPaused()) return;
    // física, con el mismo reloj que los obstáculos
    robots.acc += dt; let n = 0;
    while (robots.acc >= FIXED && n < 60) { robotsPaso(); robots.acc -= FIXED; n++; }
    if (n >= 60) { robots.acc = 0; robots.t = simTime; }
    // pensar: como mucho ~5 ms por fotograma entre todos los robots, por turnos (cada fotograma empieza otro)
    const fin = performance.now() + 5, L = robots.lista, k0 = (robots.turno = ((robots.turno || 0) + 1) % Math.max(1, L.length));
    for (let q = 0; q < L.length; q++) {
      const rb = L[(k0 + q) % L.length];
      if (rb.hecho || rb.mueve) continue;
      if (rb.fase === 'espera') {
        rb.t -= dt;
        if (rb.t <= 0) {
          const N = NIVELES[rb.nv], dur = lerp(N.piensa[0], N.piensa[1], robots.rnd());
          rb.desde = { x: rb.st.x, y: rb.st.y, z: rb.st.z }; rb.t0 = robots.t + dur / Math.max(1, robots.prisa);
          rb.job = pensar(rb.nv, rb.desde, rb.t0, robots.rnd); rb.fase = 'piensa';
        }
      } else if (rb.fase === 'piensa') {
        while (performance.now() < fin) { const it = rb.job.next(); if (it.done) { rb.sel = it.value; rb.job = null; rb.fase = 'apunta'; break; } }
      } else if (rb.fase === 'apunta' && robots.t >= rb.t0) {
        const g = ejecutar(rb.nv, rb.sel, robots.rnd), st = auto.tiro(rb.desde, g.ang, g.pow);
        Object.assign(rb.st, st); rb.golpes++; rb.mueve = true; rb.fase = 'tira'; etiquetaRobot(rb);
      }
    }
    // dibujar
    for (const rb of robots.lista) {
      const m = rb.model, st = rb.st, ox = m.root.position.x, oz = m.root.position.z;
      m.root.position.set(st.x, st.y, st.z);
      const mx = st.x - ox, mz = st.z - oz, d = Math.hypot(mx, mz);
      if (d > 1e-5 && d < 2 && m.ball) { _axis.set(mz / d, 0, -mx / d); _q.setFromAxisAngle(_axis, d / R); m.ball.quaternion.premultiply(_q); }
      m.deco.rotation.y = Math.atan2(camera.position.x - st.x, camera.position.z - st.z);
      colocarSombraFalsa(m, st.x, st.y, st.z, rb.mueve ? null : st.y - R);
      m.root.visible = !(rb.hecho && !rb.mueve && rb.golpes < course.par + 5);   // al embocar desaparece
    }
  }
  // tú has terminado el hoyo: si quedan robots, se espera viéndolos desde arriba (se puede acelerar)
  function robotsHumanoHecho() {
    robots.humanoHecho = true; ui('power').classList.remove('show'); UI._pct = -1;
    if (robotsTodosHechos()) { setTimeout(robotsFinRonda, 700); return; }
    robots.esperando = true;
    let el = document.getElementById('esperaRobots');
    if (!el) {
      el = document.createElement('div'); el.id = 'esperaRobots';
      el.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:40;background:rgba(10,25,70,.9);color:#fff;font:800 15px system-ui;padding:10px 14px;border-radius:14px;display:flex;gap:10px;align-items:center;box-shadow:0 4px 14px rgba(0,0,0,.35)';
      el.innerHTML = '<span>🤖 Esperando a los robots…</span><button class="gbtn" id="esperaPrisa" style="padding:6px 12px;font-size:15px">⏩ x4</button>';
      document.body.appendChild(el);
      el.querySelector('#esperaPrisa').onclick = () => { Snd.click(); robots.prisa = robots.prisa > 1 ? 1 : 4; el.querySelector('#esperaPrisa').classList.toggle('on', robots.prisa > 1); };
    }
  }
  function robotsFinRonda() {
    if (!robots.on || mode !== 'match') return;
    for (const rb of robots.lista) rb.p.scores[match.idx] = rb.golpes;
    robotsParar(); state = 'result';
    const last = match.idx + 1 >= match.holes.length;
    showScoreboard(match.players, match.idx, last, () => { match.idx++; matchPlayTurn(); }, () => startMatch(match.players.map(p => Object.assign(p, { scores: [] })), match.holes));
  }
  // velocidad del reloj de la partida: solo se acelera mientras esperas a los robots
  function robotsVelocidad() { return robots.on && robots.esperando ? robots.prisa : 1; }

  // pruebas: juega un hoyo entero de la carrera con un robot de ese nivel, sin dibujar (todo simulado)
  function robotJuegaHoyo(n, nv, semilla) {
    const prev = course; course = careerHole(n);
    try {
      auto.buildField();
      const r = mulberry32(semilla >>> 0), cap = course.par + 5;
      let st = bolaRobot(course), t = 3, golpes = 0;
      while (golpes < cap) {
        const desde = { x: st.x, y: st.y, z: st.z }, t0 = t + 1.2, job = pensar(nv, desde, t0, r);
        let it; do { it = job.next(); } while (!it.done);
        const g = ejecutar(nv, it.value, r);
        st = auto.tiro(desde, g.ang, g.pow); golpes++;
        let tt = t0, ev = null;
        for (let k = 0; k < 14 * 120; k++) { ev = integrate(st, FIXED, tt, false); tt += FIXED; if (ev || bolaParada(st, tt)) break; }
        if (ev === 'hole') return { golpes, par: course.par };
        if (ev) { golpes++; st = Object.assign(bolaRobot(course), desde); }
        else { st.vx = st.vy = st.vz = 0; }
        t = tt + 0.5;
      }
      return { golpes: cap, par: course.par, rinde: true };
    } finally { course = prev; if (prev) auto.buildField(); }
  }
