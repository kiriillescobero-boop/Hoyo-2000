  // ================================================================ interfaz: utilidades
  function toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._to); t._to = setTimeout(() => t.classList.remove('show'), ms || 1700); }
  function showHint(msg) { const h = $('#hint'); h.textContent = msg; h.classList.add('show'); clearTimeout(h._to); h._to = setTimeout(hideHint, 7000); }
  function hideHint() { $('#hint').classList.remove('show'); }
  function banner(txt, sub, ms) { const b = $('#banner'); b.innerHTML = esc(txt) + (sub ? `<small>${esc(sub)}</small>` : ''); b.classList.add('show'); clearTimeout(b._to); b._to = setTimeout(() => b.classList.remove('show'), ms || 1300); }
  let modalCloser = null;
  // ventana encima de todo que no cierra la que hay debajo (p. ej. el cofre encima del fin de hoyo)
  function popup(html, label) {
    let w = document.getElementById('popWrap');
    if (!w) { w = document.createElement('div'); w.id = 'popWrap'; w.className = 'modalwrap'; w.style.zIndex = 60; document.body.appendChild(w); }
    w.innerHTML = `<div class="modal panel">${html}<div class="btnrow"><button class="gbtn g" id="popOk">${label || '¡Genial!'}</button></div></div>`;
    w.classList.add('show');
    w.querySelector('#popOk').onclick = () => { Snd.click(); w.classList.remove('show'); w.innerHTML = ''; };
  }
  function modal(html, buttons, noClose, onClose) {
    const m = $('#modal');
    m.innerHTML = (noClose ? '' : '<button class="closeX" data-x>✕</button>') + html + (buttons && buttons.length ? '<div class="btnrow">' + buttons.map((b, i) => `<button class="gbtn ${b.cls || ''}" data-b="${i}" ${b.disabled ? 'disabled' : ''}>${b.label}</button>`).join('') + '</div>' : '');
    $('#modalWrap').classList.add('show'); ponerPestanas(); pintarIconos(m);
    const close = () => { $('#modalWrap').classList.remove('show'); modalCloser = null; modalTabs = null; if (onClose) onClose(); };
    modalCloser = noClose ? null : close;
    m.querySelectorAll('[data-b]').forEach(el => el.onclick = () => { Snd.click(); const b = buttons[+el.dataset.b]; if (!b.keep) { $('#modalWrap').classList.remove('show'); modalCloser = null; modalTabs = null; } if (b.fn) b.fn(); });
    const x = m.querySelector('[data-x]'); if (x) x.onclick = () => { Snd.click(); close(); };
    return m;
  }
  const closeModal = () => { $('#modalWrap').classList.remove('show'); modalCloser = null; modalTabs = null; };
  function screen(id) {
    $$('.screen').forEach(s => s.classList.toggle('show', s.id === id));
    navMark(id);
    $('#hud').classList.toggle('show', id === 'hud');
    if (id !== 'hud') { aim.dragging = false; if (aimMesh) aimMesh.visible = false; Snd.setRoll(0); $('#offArrow').style.display = 'none'; $('#power').classList.remove('show'); }
  }
  function refreshTop() {
    $$('.coinVal').forEach(e => e.textContent = save.coins.toLocaleString('es-ES'));
    $$('.lvlVal').forEach(e => e.textContent = save.level);
    $$('.xpFill').forEach(e => e.style.width = (save.xp / xpNeed(save.level) * 100) + '%');
    if (mode !== 'match') $('#hudName').textContent = save.name;
  }
  // el cronómetro solo se enseña en los modos en los que cuenta (reto diario y partidas en línea);
  // por dentro sigue corriendo siempre porque lo usan las misiones
  const relojVisible = () => mode === 'daily' || mode === 'online';
  function updateHUD() {
    if (!course) return;
    $('#hudPar').textContent = 'Par ' + course.par;
    $('#hudStrokes').textContent = 'Golpes ' + strokes;
    $('#hudStrokes').className = strokes > course.par ? 'bad' : (strokes > 0 && strokes < course.par ? 'good' : '');
    let tr = '', sub = '', hh = 'Hoyo';
    if (mode === 'career') { hh = `Hoyo ${course.inCampo}/9`; tr = course.campoName; sub = `Mundo ${course.world} · ${course.theme.name} · nº ${course.n}`; }
    else if (mode === 'daily') { hh = 'Reto diario'; tr = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }); sub = course.theme.name; }
    else if (mode === 'test') { hh = 'Prueba'; tr = course.title || 'Mi hoyo'; sub = 'Editor'; }
    else if (mode === 'community') { hh = 'Comunidad'; tr = course.title || 'Hoyo de la comunidad'; sub = `de ${course.author || 'la comunidad'}`; }
    else if (mode === 'match' || mode === 'online') { const total = (mode === 'match' ? match.holes.length : net.holes.length), idx = (mode === 'match' ? match.idx : net.idx); hh = mode === 'match' && match.special && /^chal/.test(match.special.kind) ? 'Reto' : `Hoyo ${idx + 1}/${total}`; tr = course.campoName || ''; sub = mode === 'online' ? `Sala ${net.room} · ${course.theme.name}` : course.theme.name; }
    $('#hudHole').textContent = hh; $('#hudCourse').textContent = tr; $('#hudWorld').textContent = sub;
    $('#hudClock').style.display = relojVisible() ? '' : 'none';
    $('#hudWho').style.display = mode === 'match' || mode === 'online' ? '' : 'none';
    $('#hudTime').textContent = clockOn || holeClock ? fmtTime(holeClock) : '0.00';
    refreshTop();
  }
  function toggleCam() { cam.mode = cam.mode === 'top' ? 'follow' : 'top'; cam.orbit = 0; toast(cam.mode === 'top' ? 'Vista general' : 'Vista normal', 900); }
  function restartHole() { if (!course || mode === 'online' || mode === 'match') return; msResetHole(); strokes = 0; holeClock = 0; clockOn = false; state = 'play'; resetBall(); cam.free = false; trail.reset(); updateHUD(); toast('Hoyo reiniciado'); }

  // ================================================================ arranque de un hoyo
  // compila los shaders del hoyo nuevo en segundo plano (KHR_parallel_shader_compile) mientras la cámara se acerca o
  // sobrevuela el hoyo, para que el primer golpe no dé un tirón al aparecer un material nuevo
  function precompilar() { try { if (renderer.compileAsync) renderer.compileAsync(scene, camera).catch(() => { }); } catch (e) { } }
  function startPlay(c, opts) {
    holeToken++;
    renderMode = 'course';
    buildCourse(c); precompilar();
    strokes = 0; holeClock = 0; clockOn = false; state = 'play'; aimKeys = false; msResetHole();
    screen('hud'); closeModal(); updateHUD();
    $('#turnTag').style.display = 'none';
    const ext = Math.max(c.bounds.x1 - c.bounds.x0, c.bounds.z1 - c.bounds.z0);
    const cx = (c.bounds.x0 + c.bounds.x1) / 2, cz = (c.bounds.z0 + c.bounds.z1) / 2;
    cam.introFrom.set(cx + Math.sin(cam.yaw + 0.8) * (ext * 0.7 + 6), c.bounds.y1 + ext * 0.6 + 4, cz + Math.cos(cam.yaw + 0.8) * (ext * 0.7 + 6));
    cam.intro = 2.2; cam.introDur = 2.2; cam.vuelo = 0;
    // primera vez en un mundo: vuelo de cámara de 3 s sobre el hoyo con el nombre del mundo y de su mecánica
    const vuelo = !!(opts && opts.vuelo);
    // con vuelo, los carteles y las pistas esperan a que la cámara aterrice (el vuelo va con el reloj del juego,
    // que en un ordenador lento avanza más despacio que el reloj de pared)
    cam.trasVuelo = [];
    const luego = (fn, ms) => { if (vuelo) cam.trasVuelo.push([fn, ms]); else setTimeout(fn, ms); };
    if (vuelo) {
      cam.intro = 0; cam.vuelo = VUELO_S; cam.vueloFin = performance.now() + VUELO_S * 1000; cam.vueloRuta = rutaVuelo(c);
      const W = typeof PROG !== 'undefined' ? PROG.WORLDS[c.world - 1] : null;
      banner(`Mundo ${c.world} · ${c.theme.name}`, W ? W.name : '', 20000);   // lo sustituye el cartel del hoyo al aterrizar
    }
    const title = opts && opts.title ? opts.title : (mode === 'career' ? `Hoyo ${c.n}` : 'Reto diario');
    luego(() => { if (state === 'play' && course === c) banner(title, opts && opts.sub ? opts.sub : `Par ${c.par}`, 1300); }, 0);
    luego(() => { if (state === 'play' && course === c) banner('¡Vamos!', '', 900); }, 1500);
    if (save.set.hints && mode === 'career' && c.n <= 2) luego(() => showHint(isTouch ? 'Arrastra desde la bola hacia atrás, como un tirachinas, y suelta para golpear.' : 'Flechas ← → apuntan, ↑ ↓ cambian la fuerza y ESPACIO golpea. También puedes arrastrar la bola con el ratón.'), 2600);
    else if (save.set.hints && c.n > 2) {
      // la primera vez que sale cada pieza nueva, se explica
      save.seen = save.seen || {};
      const has = { jump: false, longjump: false, spring: false, bridge: false, plat: false, tube: false, cascade: false };
      for (const cell of c.cells.values()) { if (cell.type === 'jump') has.jump = true; if (cell.type === 'spring') has.spring = true; if (cell.type === 'bridge') has.bridge = true; }
      for (const sg of (c.segs || [])) if (sg.lc) { if (sg.lc.kind === 'jump' && sg.lc.g >= 3) has.longjump = true; if (sg.lc.kind === 'cascade') has.cascade = true; }
      if (c.plats && c.plats.length) has.plat = true;
      if (c.teles.some(t => t.tube)) has.tube = true;
      const TXT = {
        jump: '🟠 Rampa de salto: la bola vuela por encima del hueco. Si no llega, cae al vacío; si le das demasiado fuerte, sale volando por encima del muro. Cada fallo suma un golpe.',
        longjump: '🚀 Salto largo: el hueco es grande, dale mucha fuerza o no llegarás al otro lado.',
        spring: '🟢 Trampolín: lanza la bola hacia arriba para subir al piso de arriba. ¡Ojo con pasarte de fuerza!',
        bridge: '🪵 Puente estrecho sin barandillas: si te desvías, la bola se cae.',
        plat: '🟫 Plataforma móvil: va y viene sobre el hueco. Pasa justo cuando esté debajo.',
        tube: '🟩 Tubo: entra por la boca verde y la bola sale por la azul en otro sitio.',
        cascade: '⬇️ Bajada en cascada: escalones donde la bola cae al piso de abajo.'
      };
      const k = Object.keys(TXT).find(q => has[q] && !save.seen[q]);
      if (k) { save.seen[k] = 1; persist(); luego(() => { if (state === 'play') showHint(TXT[k]); }, 2600); }
    }
  }
  // ?fisica=1 en la dirección juega la carrera con la física de antes (para comparar; no cambia los récords ya hechos)
  const FISICA_CARRERA = new URLSearchParams(location.search).get('fisica') === '1' ? 1 : PHYS_VERSION;
  function loadHole(n) {
    mode = 'career';
    const firstTime = !save.holes[n];
    // la carrera usa la física 3 (copia superficial: careerHole guarda los hoyos en caché y el multijugador los usa con la 1)
    const c = Object.assign({}, careerHole(n), { pv: FISICA_CARRERA, hora: horaDeCampo(n) }), w = Math.floor((n - 1) / G.PER_WORLD) + 1;
    // la primera vez que se entra en un mundo hay presentación (vuelo de cámara con su nombre y su mecánica)
    const nuevoMundo = !save.mundos[w];
    if (nuevoMundo) { save.mundos[w] = 1; persist(); }
    startPlay(c, { title: `Hoyo ${c.inCampo}`, sub: `${c.campoName} · Par ${c.par}`, vuelo: nuevoMundo });
  }
  function loadDaily() { mode = 'daily'; startPlay(generateDaily(dayIndex()), { title: 'Reto diario' }); }
  function isPaused() { return state === 'play' && $('#modalWrap').classList.contains('show') && mode !== 'online' && mode !== 'match'; }
  function pauseMenu() {
    if (state !== 'play' && state !== 'spectate') return;
    const btns = [{ label: '▶ Reanudar', cls: 'g', fn: () => { } }];
    if (mode !== 'online' && mode !== 'match') btns.push({ label: '↺ Reiniciar hoyo', fn: restartHole });
    if (mode === 'test') btns.push({ label: '⛳ Volver al editor', cls: 'dark', fn: () => openEditor() });
    btns.push({ label: mode === 'online' ? '🚪 Salir de la sala' : '🏠 Salir', cls: 'r', fn: () => { if (mode === 'online') { net.leave(); openMenu(); } else if (mode === 'career') openCareer(course.campo); else openMenu(); } });
    btns.push({ label: '⚙️ Ajustes', cls: 'dark', keep: true, fn: openSettings });
    modal('<h2>Pausa</h2><div class="help"><p><span class="kbd">←</span><span class="kbd">→</span> dirección · <span class="kbd">↑</span><span class="kbd">↓</span> fuerza · <span class="kbd">Espacio</span> golpear · <span class="kbd">C</span> cámara · <span class="kbd">R</span> reiniciar</p><p>Ratón: arrastra la bola hacia atrás como un tirachinas; arrastra fuera de la bola para girar la cámara; rueda para el zoom.</p></div>', btns);
  }

