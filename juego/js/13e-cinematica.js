  // ================================================================ HOYO EN UNO CINEMATOGRÁFICO (bloque 5.1)
  // En el primer golpe, cuando la bola se acerca a la copa, se simula una copia de la bola con la misma física
  // (integrate con live = false: sin sonidos ni efectos) para saber si va a entrar. Si entra, el juego pasa a cámara
  // lenta (0,25×) y la cámara se acerca a la copa; al entrar, confeti y fuegos, y la escena se sostiene un momento
  // antes del resultado. La cámara lenta solo escala el tiempo real que se da a la física: los pasos siguen siendo
  // de 1/120 s, así que el resultado del golpe es exactamente el mismo.
  const cine = { activo: false, escala: 1, objetivo: 1, proxima: 0, tras: 0, pos: new THREE.Vector3(), mira: new THREE.Vector3(), _v: new THREE.Vector3(), _m: new THREE.Vector3() };
  const CINE_LENTO = 0.25;
  function cinePuede() {
    return state === 'play' && ball.moving && strokes === 1 && !auto.on && !botDrv.on && mode !== 'online' && mode !== 'match' && course && course.hole && course.hole.y > -100 && !movReducido();
  }
  // copia la bola (los objetos que la física modifica por dentro, como el rizo, se copian también) y la deja correr
  function cinePrevision(maxPasos) {
    const s = Object.assign({}, ball); if (ball.loop) s.loop = Object.assign({}, ball.loop);
    for (let k = 0; k < maxPasos; k++) {
      const t = s.tBase != null ? s.tBase + s.movingTime : simTime + k * FIXED;
      const ev = integrate(s, FIXED, t, false);
      if (ev) return ev === 'hole' ? k : -1;
      if (!s.air && !s.inHole && !s.loop && Math.hypot(s.vx, s.vz) < 0.05) return -1;
    }
    return -1;
  }
  // devuelve la escala de tiempo de este fotograma (1 = normal)
  function cineEscala(rawDt) {
    if (!cine.activo && cinePuede()) {
      cine.proxima -= rawDt;
      const dx = ball.x - course.hole.x, dz = ball.z - course.hole.z;
      if (cine.proxima <= 0 && dx * dx + dz * dz < 9) {
        cine.proxima = 0.2;
        const k = cinePrevision(360);
        // se activa si entra en los próximos 1,6 s de juego (≈ 6 s reales a 0,25×)
        if (k >= 0 && k < 190) { cine.activo = true; cine.tras = 0; cine.objetivo = CINE_LENTO; cine.pos.copy(camera.position); cine.mira.set(ball.x, ball.y, ball.z); Snd.duck(true); }
      }
    }
    if (cine.activo) {
      if (state === 'holed') { cine.tras += rawDt; cine.objetivo = cine.tras < 0.9 ? CINE_LENTO : 1; }
      else if (state !== 'play' || !ball.moving) { cine.activo = false; cine.objetivo = 1; }
    } else cine.objetivo = 1;
    // la escala cambia de forma suave (en unos 0,15 s) para que no se note el corte
    cine.escala += (cine.objetivo - cine.escala) * Math.min(1, rawDt * 7);
    if (cine.activo !== cine.barras) { cine.barras = cine.activo; document.body.classList.toggle('cine', cine.activo); }
    if (Math.abs(cine.escala - cine.objetivo) < 0.01) cine.escala = cine.objetivo;
    return cine.escala;
  }
  // cámara: al otro lado de la copa, baja y un poco de lado, para ver la bola llegar de frente y caer
  function cineCamara(rawDt) {
    if (!cine.activo || camForzada) return;
    const h = course.hole, dx = h.x - ball.x, dz = h.z - ball.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
    const objetivo = cine._v.set(h.x + ux * 1.3 - uz * 0.6, h.y + 0.45, h.z + uz * 1.3 + ux * 0.6);
    const a = 1 - Math.exp(-3 * rawDt);
    cine.pos.lerp(objetivo, a);
    const enHoyo = state === 'holed';
    const mira = cine._m.set(enHoyo ? h.x : (ball.x * 0.45 + h.x * 0.55), h.y + (enHoyo ? 0 : 0.05), enHoyo ? h.z : (ball.z * 0.45 + h.z * 0.55));
    cine.mira.lerp(mira, 1 - Math.exp(-6 * rawDt));
    camera.position.copy(cine.pos); camera.lookAt(cine.mira);
  }
  // al entrar: la celebración se sostiene 2,2 s en vez de 1 s antes del resultado
  {
    const entrarBase = holeIn;
    holeIn = function () {
      entrarBase();
      if (!cine.activo || strokes !== 1) return;
      holeToken++; const tok = holeToken;
      efectoConfeti(course.hole.x, course.hole.y + 0.1, course.hole.z); Haptic.go([30, 40, 60]);
      setTimeout(() => { if (tok === holeToken && state === 'holed') { cine.activo = false; finishHole(false); } }, 2200);
    };
  }
