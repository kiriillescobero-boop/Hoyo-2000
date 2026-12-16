  // ================================================================ golpes y eventos
  let popT = 0, bumperFlash = [];
  const BUMPER_LUZ = new THREE.Color('#ff8a80');
  function flashBumper(b) { if (b.mesh) { b.mesh.material = stdMat('#ffffff', { emissive: BUMPER_LUZ, emissiveIntensity: 1, roughness: 0.4 }); bumperFlash.push({ b, t: 0.15 }); } }
  function shoot(dx, dz, power, byBot) {
    if (botDrv.on && !byBot) return;
    if (state !== 'play' || ball.moving || ball.respawning || isPaused() || cam.vuelo > 0 || (document.getElementById('popWrap') && document.getElementById('popWrap').classList.contains('show'))) return;
    Snd.init();
    const sp = MIN_SPEED + power * (MAX_SPEED - MIN_SPEED);
    ball.vx = dx * sp; ball.vz = dz * sp; ball.vy = 0;
    ball.moving = true; ball.movingTime = 0; ball.jumpCell = null; ball.inHole = false; ball.tBase = null; ball.escaped = false; ball.vyr = 0; ball.loop = null;
    ball.slide = true; ball.wR = 0; ball.cap = false; ball.labio = null;   // física 3: sale resbalando, sin girar
    if (!ball.ridePlat && cellAt(ball.x, ball.z)) ball.safe = { x: ball.x, y: ball.y, z: ball.z };
    ball.ridePlat = null;
    aplastar(player, dx, dz); if (!byBot) soltarPotencia(power);
    efectoGolpe(ball.x, ball.y - R, ball.z, dx, dz, power);
    strokes++; clockOn = true; updateHUD(); Snd.hit(power); if (!byBot) { Haptic.golpe(power); pausaSalida(power); if (power > 0.8) sacudir(0.35 + (power - 0.8) / 0.2 * 0.35); } hs.strokeWall = false; msEv('shots');
    aim.dragging = false; aimMesh.visible = false; guideMesh.count = 0;
    aim.angle = Math.atan2(dx, dz);
    hideHint();
    if (mode === 'online') net.send({ t: 'shot' });
  }
  function ballStopped() {
    ball.moving = false; ball.air = false; Snd.setRoll(0);
    if (!ball.inHole && !ball.ridePlat) ball.safe = { x: ball.x, y: ball.y, z: ball.z };
    aim.dirty = true; cam.free = false;
    if (strokes >= 12 && mode === 'online') { toast('Máximo de golpes alcanzado'); finishHole(true); }
  }
  // espuma al caer al agua o a una trampa: 4 mallas fijas que se reutilizan (se crean la primera vez)
  const espumas = [];
  function splash(x, y, z, dark) {
    if (!espumas.length) for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(geo('plane', 1, 1), new THREE.MeshBasicMaterial({ map: makeTex('foam'), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; espumas.push({ m, t: 0, on: false }); }
    const e = espumas.find(q => !q.on) || espumas[0];
    if (!e.m.parent) scene.add(e.m);
    e.m.material.color.setHex(dark ? 0x554433 : 0xffffff); e.m.position.set(x, y + 0.02, z); e.m.visible = true; e.t = 0; e.on = true;
    if (!splashes.includes(e)) splashes.push(e);
    if (!dark) efectoAgua(x, y, z);
  }
  function hazard(kind) {
    if (botDrv.on) botSay(pick(BOT_SAY.water));
    const sx = ball.x, sz = ball.z;
    const c = cellAt(sx, sz);
    splash(sx, kind === 'agua' ? (c ? c.h0 : oceanY) : (c ? c.h0 : ball.y), sz, kind === 'trampa');
    ball.vx = ball.vy = ball.vz = 0; ball.moving = false; ball.air = false; ball.inHole = false; ball.ridePlat = null; ball.escaped = false; ball.vyr = 0; ball.loop = null;
    Snd.setRoll(0); strokes++; updateHUD(); Snd.water(); hs.hazards++;
    toast(kind === 'agua' ? '💦 ¡Al agua! +1 golpe' : (kind === 'trampa' ? '🕳️ ¡Agujero trampa! +1 golpe' : '🕳️ ¡Fuera del campo! +1 golpe'));
    if (player) player.root.visible = false;
    ball.respawning = true; const rt = ++respTok;
    setTimeout(() => { if (rt !== respTok) return; ball.respawning = false; if (state !== 'play') return; ball.x = ball.safe.x; ball.y = ball.safe.y; ball.z = ball.safe.z; popT = 1; if (player) player.root.visible = true; aim.dirty = true; cam.free = false; }, 450);
  }
  let holedT = 0, holeToken = 0, respTok = 0;
  function holeIn() {
    ball.moving = false; ball.vx = ball.vy = ball.vz = 0; Snd.setRoll(0);
    state = 'holed'; holedT = 0; clockOn = false; Snd.hole(); Haptic.hoyo();
    if (auto.on) auto.holed(strokes);
    efectoConfeti(course.hole.x, course.hole.y, course.hole.z);
    if (strokes === 1) { toast('⭐ ¡HOYO EN UNO!', 2200); efectoFuegos(course.hole.x, course.hole.y, course.hole.z); }
    if (botDrv.on) { botSay(pick(strokes === 1 ? BOT_SAY.hio : BOT_SAY.hole)); botDrv.showAim = false; }
    const tok = holeToken;
    setTimeout(() => { if (tok === holeToken && state === 'holed') finishHole(false); }, 1000);
  }
  function finishHole(forced) {
    if (mode === 'community') return showCommResult();
    if (mode === 'career' || mode === 'daily') return showResult();
    if (mode === 'test') return editorTestDone();
    if (mode === 'match') { state = 'result'; return matchHumanDone(strokes); }
    if (mode === 'online') { if (!net.sentHoled) { net.sentHoled = true; net.send({ t: 'holed', strokes: forced ? strokes + 2 : strokes }); } state = 'spectate'; showSpectate(); setTimeout(() => { if (state === 'spectate' && mode === 'online') specNext(1, true); }, 1500); return; }
  }
  function showResult() {
    if (state !== 'holed') return;
    state = 'result';
    const par = course.par, diff = strokes - par;
    let title = strokes === 1 ? '¡Hoyo en uno!' : diff <= -2 ? '¡Eagle!' : diff === -1 ? '¡Birdie!' : diff === 0 ? '¡Par!' : diff === 1 ? 'Bogey' : 'Hoyo completado';
    let st = 0, coins = 0, xp = 0, improved = false, first = false;
    const starsBefore = totalStars();
    if (mode === 'career') {
      st = starsFor(strokes, par);
      const prev = save.holes[course.n];
      // pv: versión de la física con la que se hizo la mejor marca (sin pv = física 1, la de antes)
      const pv = course.pv || 1;
      if (!prev) { save.holes[course.n] = { s: strokes, st, pv }; first = true; }
      else { if (prev.s == null || strokes < prev.s) { prev.s = strokes; prev.pv = pv; improved = true; } if (st > prev.st) prev.st = st; }
      coins = first ? 5 + st * 3 + (strokes === 1 ? 25 : 0) : (improved ? 3 : 1);
      xp = 15 + st * 10;
    } else {
      const k = 'd' + course.daily, prev = save.daily[k];
      if (!prev) first = true; else if (strokes < prev) improved = true;
      if (!prev || strokes < prev) save.daily[k] = strokes;
      coins = first ? 30 : 0; xp = first ? 60 : 10; st = starsFor(strokes, par);
    }
    persist();
    msHoleDone({ kind: mode, strokes, par, st, time: holeClock, first, newStars: mode === 'career' ? totalStars() - starsBefore : 0 });
    try { socSync(); } catch (e) { }
    // pantalla de resultado: las estrellas caen una a una con su sonido, golpes contra par y mejor marca
    const dtxt = diff < 0 ? `${diff} bajo par` : (diff === 0 ? 'al par' : `+${diff} sobre par`);
    const mejor = mode === 'daily' ? save.daily['d' + course.daily] : (save.holes[course.n] && save.holes[course.n].s);
    const nota = mode === 'daily' ? (first ? '¡Reto diario completado!' : (improved ? '¡Nuevo récord del día!' : `Tu mejor marca de hoy: ${mejor}`)) : (first ? '¡Primera vez!' : (improved ? '¡Nueva mejor marca!' : `Tu mejor marca: ${mejor}`));
    let html = `<div class="res"><h2 class="res-t">${title}</h2><div id="resStars" class="caen" aria-label="${st} de 3 estrellas">`;
    for (let k = 1; k <= 3; k++) html += `<span class="star${k <= st ? ' on' : ''}" style="animation-delay:${(0.25 + 0.35 * (k - 1)).toFixed(2)}s">★</span>`;
    html += `</div><div class="res-num"><div><b>${strokes}</b><small>golpe${strokes === 1 ? '' : 's'}</small></div><div class="vs ${diff < 0 ? 'bajo' : (diff > 0 ? 'sobre' : 'par')}">${dtxt}</div><div><b>${par}</b><small>par</small></div></div>`;
    html += `<div class="res-best${improved || first ? ' nuevo' : ''}">${nota}${mode === 'daily' ? ` · ${fmtTime(holeClock)}` : ''}</div>`;
    html += `<div class="rewards">${coins ? `<span><span class="coin"></span>+${coins}</span>` : ''}<span>${ico('estrella')} +${xp} XP</span></div></div>`;
    const btns = [];
    checkStarRewards.fila = ''; if (mode === 'career') checkStarRewards(starsBefore);
    if (mode === 'career' && course.n < G.TOTAL) {
      const nx = course.n + 1;
      if (isUnlocked(nx)) btns.push({ label: 'Siguiente hoyo ▶', cls: 'y siguiente', fn: () => loadHole(nx) });
      else btns.push({ label: `🔒 Campo ${campoOf(nx)}: ${campoNeed(campoOf(nx))} ★`, cls: 'dark', fn: () => openCareer(campoOf(nx)) });
    }
    btns.push({ label: ico('reiniciar') + ' Repetir', cls: mode === 'daily' ? 'y siguiente' : '', fn: () => mode === 'career' ? loadHole(course.n) : loadDaily() });
    if (mode === 'career') btns.push({ label: ico('mapa') + ' Campo', cls: 'dark', fn: () => openCareer(course.campo) });
    btns.push({ label: ico('inicio') + ' Menú', cls: 'dark', fn: openMenu });
    html += (checkStarRewards.fila || '') + filaRegalo();
    const mres = modal(html, btns, true);
    const rg = mres.querySelector('#resGift'); if (rg) rg.onclick = () => { Snd.click(); openGifts(); };
    for (let k = 1; k <= st; k++) setTimeout(() => { Snd.star(); Haptic.go && Haptic.go(12); }, 250 + 350 * (k - 1) + 180);
    if (coins) { setTimeout(() => Snd.coin(), 300 + 350 * st); addCoins(coins); }
    addXP(xp);
  }
  const fmtTime = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m ? m + ':' + s.toFixed(2).padStart(5, '0') : s.toFixed(2); };

