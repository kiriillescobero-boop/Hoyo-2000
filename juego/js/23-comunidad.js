  // ================================================================ hoyos de la comunidad
  // «Enviar» en el editor: el robot del juego prueba el hoyo; si lo mete en el par o menos, se publica
  // en el servidor y aparece para todos en Carrera → Comunidad.
  const comm = { list: [], idx: -1, cur: null };
  async function apiJSON(path, opts) {
    const r = await fetch(API + path, opts);
    const txt = await r.text();
    if (!r.ok) throw new Error(txt || ('Error ' + r.status));
    return JSON.parse(txt);
  }
  // ---------------------------------------------------------------- el robot que prueba los hoyos antes de publicarlos
  // Antes miraba uno o dos golpes por delante y elegía el que mejor pintaba: en hoyos largos o de laberinto se
  // quedaba dando vueltas aunque tuviera 20 golpes. Ahora hace una búsqueda en haz: en cada golpe sigue a la vez
  // varios caminos (los más prometedores y distintos entre sí), prueba muchos tiros desde cada uno con la misma
  // física del juego y no vuelve a sitios por los que ya ha pasado. Si algún camino llega al hoyo, ese es su número
  // de golpes. Trabaja a ratos para que la pantalla no se congele.
  const ROBOT_ANCHO = 6, ROBOT_RAMAS = 7, ROBOT_NA = 48, ROBOT_PW = [0.04, 0.08, 0.13, 0.19, 0.27, 0.36, 0.47, 0.6, 0.75, 0.92];
  const respiro = () => new Promise(r => setTimeout(r, 0));
  // Primero juega como el piloto de siempre (rápido), probando varias salidas; si no lo saca, busca a fondo con el haz.
  async function robotBusca(limite, onStep, cancelado) {
    auto.buildField();
    let mejor = 99;
    const wasMax = auto.max; auto.max = false;
    for (let t = 0; t < 4 && mejor > limite; t++) {
      let from = { x: course.start.x, y: course.start.y + R, z: course.start.z }, tt = 3 + t * 1.37, k = 0;
      while (k < Math.min(limite, mejor - 1)) {
        k++;
        const ch = auto.choose(from, tt), r = auto.sim(from, ch.ang, ch.pow, tt);
        if (r.ev === 'hole') { mejor = k; break; }
        if (!r.ev) from = { x: r.s.x, y: r.s.y, z: r.s.z }; else k++;
        tt += r.s.movingTime + 2;
        if (onStep) onStep(k + 1, 0, 1);
        await respiro(); if (cancelado && cancelado()) { auto.max = wasMax; return 99; }
      }
    }
    auto.max = wasMax;
    if (mejor <= limite) return mejor;
    return robotHaz(limite, onStep, cancelado);
  }
  async function robotHaz(limite, onStep, cancelado) {
    const pos = (s) => ({ x: s.x, y: s.y, z: s.z }), clave = (p) => Math.round(p.x * 2) + ',' + Math.round(p.z * 2);
    const hx = course.hole.x, hz = course.hole.z, ini = { x: course.start.x, y: course.start.y + R, z: course.start.z };
    let haz = [{ from: ini, t: 3, k: 0 }];
    const vistos = new Set([clave(ini)]);
    let pausa = performance.now() + 15;
    for (let k = 1; k <= limite; k++) {
      const hijos = [];
      for (let ni = 0; ni < haz.length; ni++) {
        const nodo = haz[ni], cands = [], base = Math.atan2(hx - nodo.from.x, hz - nodo.from.z);
        for (let a = 0; a < ROBOT_NA; a++) {
          const ang = base + a / ROBOT_NA * TAU;
          for (const pow of ROBOT_PW) {
            const sc = auto.score(nodo.from, ang, pow, nodo.t);
            if (sc.v === 0) return k;                     // este camino ya entra: k golpes
            if (!sc.r.ev) cands.push({ v: sc.v, s: sc.r.s });
            if (performance.now() > pausa) { if (onStep) onStep(k, ni + 1, haz.length); await respiro(); if (cancelado && cancelado()) return 99; pausa = performance.now() + 15; }
          }
        }
        // las mejores salidas desde este punto, que acaben en sitios distintos y nuevos
        cands.sort((x, y) => x.v - y.v || Math.hypot(x.s.x - hx, x.s.z - hz) - Math.hypot(y.s.x - hx, y.s.z - hz));
        const usados = new Set();
        for (const c of cands) {
          const ck = clave(c.s); if (usados.has(ck) || vistos.has(ck)) continue;
          usados.add(ck); hijos.push({ from: pos(c.s), t: nodo.t + c.s.movingTime + 2, k, v: c.v, d: Math.hypot(c.s.x - hx, c.s.z - hz) });
          if (usados.size >= ROBOT_RAMAS) break;
        }
      }
      if (!hijos.length) return 99;
      // el haz siguiente: los más prometedores y alguno distinto, para no meterse todos por el mismo sitio
      hijos.sort((x, y) => x.v - y.v || x.d - y.d);
      const sig = [], ks = new Set();
      for (const h of hijos) { const hk = clave(h.from); if (ks.has(hk)) continue; ks.add(hk); sig.push(h); if (sig.length >= ROBOT_ANCHO - 2) break; }
      const resto = hijos.filter(h => !ks.has(clave(h.from)));
      for (let q = 0; q < 2 && resto.length; q++) { const h = resto.splice(Math.floor(resto.length * (q + 1) / 3), 1)[0]; ks.add(clave(h.from)); sig.push(h); }
      for (const h of sig) vistos.add(clave(h.from));
      haz = sig;
      if (onStep) onStep(k + 1, 0, haz.length);
    }
    return 99;
  }
  // Repite la partida que hiciste en «Probar» con la misma física: cada tiro tiene que salir de donde acabó el anterior
  // y el último tiene que entrar. Devuelve los golpes (con los de castigo) o null si algo no cuadra.
  function comprobarPrueba(p) {
    if (!p || !p.tiros || !p.tiros.length) return null;
    let golpes = 0, prev = null;
    for (let i = 0; i < p.tiros.length; i++) {
      const s = p.tiros[i], sp = MIN_SPEED + s.p * (MAX_SPEED - MIN_SPEED);
      if (prev && !prev.peligro && Math.hypot(prev.x - s.x, prev.z - s.z) > 0.01) return null;
      const st = { x: s.x, y: s.y, z: s.z, vx: s.dx * sp, vy: 0, vz: s.dz * sp, air: false, teleCd: 0, jumpCell: null, movingTime: 0, inHole: false, surface: 'grass' };
      golpes++;
      let ev = null;
      for (let k = 0; k < 14 * 120; k++) {
        ev = integrate(st, FIXED, s.t + k * FIXED, false); if (ev) break;
        const pv = st.onPlat ? platVel(st.onPlat, s.t + k * FIXED) : [0, 0];
        if (!st.air && !st.inHole && Math.hypot(st.vx - pv[0], st.vz - pv[1]) < 0.05) { const c = cellAt(st.x, st.z), gr = c ? gradAt(c) : [0, 0]; if (!(gr[0] || gr[1]) || st.movingTime > 6) break; }
      }
      if (ev === 'hole') return i === p.tiros.length - 1 ? golpes : null;
      if (ev) { golpes++; prev = { peligro: true }; } else prev = { x: st.x, z: st.z };
    }
    return null;
  }
  async function edSend() {
    Snd.click();
    ed.title = $('#edTitle').value || 'Mi hoyo'; ed.par = clamp(+$('#edPar').value || 3, 1, 20); save.edDraft = ed; persist();
    const v = edValidate(); if (!v.ok) { toast('Necesitas 1 salida, 1 hoyo y al menos 7 casillas'); return; }
    edRebuild();
    let best = 99, quien = 'robot';
    // 1) tu propia partida en «Probar», si es de este mismo hoyo y la metiste en el par o menos
    const prueba = save.edPrueba;
    if (prueba && prueba.firma === encodeLevel(ed) && prueba.golpes <= ed.par) {
      modal(`<h2>🔎 Comprobando tu partida…</h2><div class="center" style="color:#bcd3ff;font-weight:700">Repito tus ${prueba.tiros.length} tiros con la misma física.</div>`, [], true);
      await respiro();
      const g = comprobarPrueba(prueba);
      if (g != null && g <= ed.par) { best = g; quien = 'tú'; }
    }
    // 2) si no, el robot busca un camino de verdad
    if (best > ed.par) {
      let cancel = false;
      modal(`<h2>🤖 El robot está probando tu hoyo</h2><div class="center" style="color:#bcd3ff;font-weight:700">Tiene que meterla en <b>${ed.par}</b> golpe${ed.par === 1 ? '' : 's'} o menos (el par que has puesto). Sigue varios caminos a la vez; en hoyos largos puede tardar un poco.</div><div class="center" id="vfStep" style="font-size:24px;font-weight:900;margin-top:14px">Preparando…</div><div class="center" style="color:#bcd3ff;font-size:14px;margin-top:8px">Consejo: si lo metes tú en «Probar» en el par o menos, tu partida sirve de prueba y no hace falta esperar.</div>`, [{ label: 'Cancelar', cls: 'dark', keep: true, fn: () => { cancel = true; } }], true);
      edv.verifying = true;
      try { best = await robotBusca(ed.par, (k, n, tot) => { const el = document.getElementById('vfStep'); if (el) el.textContent = `Golpe ${Math.min(k, ed.par)} de ${ed.par} · ${tot} camino${tot === 1 ? '' : 's'}`; }, () => cancel); } catch (e) { best = 99; } finally { edv.verifying = false; }
      if (cancel) { closeModal(); return; }
    }
    if (best > ed.par) {
      modal(`<h2>❌ No se ha podido aprobar</h2><div class="center">El robot no ha encontrado ningún camino para meterla en <b>${ed.par}</b> golpes o menos. Puedes subir el par, hacer el hoyo un poco más fácil o demostrarlo tú: pulsa <b>Probar</b>, métela en el par o menos y vuelve a enviarlo.</div>`, [{ label: 'Vale', fn: () => { } }]);
      return;
    }
    const porQuien = quien === 'tú' ? 'Lo has metido tú' : 'El robot lo ha metido';
    modal(`<h2>📨 Enviando…</h2><div class="center">${porQuien} en ${best} golpe${best === 1 ? '' : 's'}.</div>`, [], true);
    try {
      await apiJSON('/holes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: ed.title, par: ed.par, author: save.name, theme: ed.theme || 0, robot: best, data: encodeLevel(ed) }) });
      modal(`<h2>✅ ¡Hoyo aprobado y publicado!</h2><div class="center" style="font-size:17px">${porQuien} en <b>${best}</b> golpe${best === 1 ? '' : 's'} (par ${ed.par}).<br>Ya está en <b>Carrera → 🌍 Comunidad</b> para que lo juegue todo el mundo.</div>`, [{ label: '¡Genial!', cls: 'g', fn: () => { } }]);
      save.sentHashes = save.sentHashes || []; const ecode = encodeLevel(ed); let hh = 5381; for (let q = 0; q < ecode.length; q++) hh = ((hh * 33) ^ ecode.charCodeAt(q)) >>> 0; const hk = hh.toString(36) + ':' + ecode.length; if (!save.sentHashes.includes(hk)) { save.sentHashes.push(hk); Snd.coin(); addCoins(25); msEv('commMade'); msAfter(); }
    } catch (e) {
      modal(`<h2>No se ha podido enviar</h2><div class="center">Estaba aprobado (${best} golpes), pero el servidor ha dicho: <b>${esc(String(e.message || 'sin conexión'))}</b></div>`, [{ label: 'Vale', fn: () => { } }]);
    }
  }
  async function openCommunity() {
    Snd.click();
    modal('<h2>🌍 Hoyos de la comunidad</h2><div class="center">Cargando…</div>', [{ label: 'Cerrar', cls: 'dark', fn: () => { } }]);
    try { const r = await apiJSON('/holes'); comm.list = r.holes || []; }
    catch (e) { modal(`<h2>🌍 Hoyos de la comunidad</h2><div class="center">No se ha podido conectar con el servidor del juego.<br><span style="color:#bcd3ff">${esc(String(e.message || ''))}</span></div>`, [{ label: 'Cerrar', cls: 'dark', fn: () => { } }]); return; }
    save.comm = save.comm || {};
    const rows = comm.list.map((h, i) => { const my = save.comm[h.id]; const st = my ? '★'.repeat(my.st) + '☆'.repeat(3 - my.st) : '☆☆☆'; return `<div class="lvitem"><span>⛳ <b>${esc(h.title)}</b> · par ${h.par}<br><span style="font-size:12px;color:#bcd3ff">de ${esc(h.author)} · ${THEMES[h.theme] ? THEMES[h.theme].name : ''} · <span style="color:#ffd54f">${st}</span></span></span><button class="gbtn g" data-cp="${i}">▶</button></div>`; }).join('');
    const m = modal(`<h2>🌍 Hoyos de la comunidad</h2><div style="color:#bcd3ff;font-weight:700;margin-bottom:8px;text-align:center">${comm.list.length} hoyo${comm.list.length === 1 ? '' : 's'} creados por jugadores y aprobados por el robot. Crea el tuyo en el editor y pulsa «📨 Enviar».</div><div class="lvlist" style="max-height:55vh;overflow:auto">${rows || '<div class="center">Todavía no hay ninguno. ¡Sé el primero!</div>'}</div>`, [{ label: '✏️ Crear hoyo', cls: 'y', fn: () => openEditor() }, { label: 'Cerrar', cls: 'dark', fn: () => { } }]);
    m.querySelectorAll('[data-cp]').forEach(b => b.onclick = () => playCommunity(+b.dataset.cp));
  }
  async function playCommunity(i) {
    const h = comm.list[i]; if (!h) return openCommunity();
    try {
      const r = await apiJSON('/holes/' + encodeURIComponent(h.id));
      const d = decodeLevel(r.data); d.par = r.par; d.title = r.title;
      const c = edToCourse(d); c.commId = h.id; c.author = h.author;
      comm.idx = i; comm.cur = h; mode = 'community';
      startPlay(c, { title: h.title, sub: `de ${h.author} · Par ${h.par}` });
    } catch (e) { toast('No se ha podido cargar el hoyo'); }
  }
  function showCommResult() {
    if (state !== 'holed') return;
    state = 'result';
    const par = course.par, st = starsFor(strokes, par), id = course.commId;
    save.comm = save.comm || {};
    const prev = save.comm[id], first = !prev;
    if (!prev) save.comm[id] = { s: strokes, st }; else { prev.s = Math.min(prev.s, strokes); prev.st = Math.max(prev.st, st); }
    persist();
    msHoleDone({ kind: 'community', strokes, par, st, time: holeClock });
    const coins = first ? 5 + st * 3 : 1;
    let html = `<h2>${strokes <= par ? '¡Muy bien!' : 'Hoyo completado'}</h2><div class="center" style="font-size:18px;font-weight:800">${strokes} golpe${strokes === 1 ? '' : 's'} · Par ${par} · ${fmtTime(holeClock)}</div><div id="resStars">`;
    for (let k = 1; k <= 3; k++) html += `<span class="star${k <= st ? ' on' : ''}" style="animation-delay:${0.15 * k}s">★</span>`;
    html += `</div><div class="center" style="color:#bcd3ff;font-weight:700">Hoyo de ${esc(course.author || 'la comunidad')}</div>`;
    const btns = [];
    if (comm.idx + 1 < comm.list.length) btns.push({ label: 'Siguiente ▶', cls: 'y', fn: () => playCommunity(comm.idx + 1) });
    btns.push({ label: '↺ Repetir', fn: () => playCommunity(comm.idx) });
    btns.push({ label: '🌍 Comunidad', cls: 'dark', fn: openCommunity });
    btns.push({ label: '🏠 Menú', cls: 'dark', fn: openMenu });
    modal(html, btns, true);
    for (let k = 1; k <= st; k++) setTimeout(() => Snd.star(), 150 * k + 200);
    setTimeout(() => Snd.coin(), 700); addCoins(coins);
  }
  $('#edSend').onclick = edSend;
  $('#careerComm').onclick = openCommunity;

  // ================================================================ botones del menú
  $('#btnPlay').onclick = () => { Snd.init(); Snd.click(); openCareer(); };
  $('#btnMP').onclick = () => { Snd.init(); Snd.click(); openMultiplayer(); };
  $('#btnDailyHole').onclick = () => { Snd.init(); Snd.click(); loadDaily(); };
