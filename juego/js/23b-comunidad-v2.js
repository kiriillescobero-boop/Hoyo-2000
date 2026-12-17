  // ================================================================ COMUNIDAD v2 (bloque 4.6)
  // Dificultad según la tasa real de finalización, «me gusta», destacados de la semana, remezclar un hoyo ajeno y
  // colecciones de 9 hoyos. La parte de servidor está escrita y documentada en docs/SERVIDOR-COMUNIDAD.md, pero NO
  // aplicada: mientras COMUNIDAD_V2_SERVIDOR sea false, el juego no llama a ningún punto nuevo y todo funciona en local
  // (los «me gusta» y las colecciones se guardan en la partida; la dificultad se estima con el robot).
  // Los hoyos se siguen cargando con el mismo decodeLevel/edToCourse: se juegan exactamente igual.
  const COMUNIDAD_V2_SERVIDOR = false;
  const COL_MAX = 9;
  const comV2 = { pest: 'todos' };
  function comGuardado() {
    save.commLikes = save.commLikes || {};      // { id: 1 }
    save.commCols = save.commCols || [];        // [{ nombre, hoyos: [{ id, title, author, par, theme }] }]
    save.commStats = save.commStats || {};      // { id: { emp, fin } } partidas empezadas y terminadas en este dispositivo
  }
  // quién vota o juega: la sesión de la cuenta si la hay; si no, un identificador anónimo de este dispositivo
  // (crypto, no Math.random, para no tocar la secuencia de azar de los robots)
  function comQuien() {
    if (typeof ACC !== 'undefined' && ACC.sess) return { session: ACC.sess };
    if (!save.commDev) { const a = new Uint32Array(2); crypto.getRandomValues(a); save.commDev = a[0].toString(36) + a[1].toString(36); persist(); }
    return { dev: save.commDev };
  }
  // ---------------------------------------------------------------- dificultad
  // Con datos del servidor (plays = partidas empezadas, fin = terminadas) y al menos 10 partidas, la dificultad es la
  // tasa real de finalización. Si no, se estima con el margen entre el par y los golpes del robot al aprobarlo.
  const DIFS = [['Fácil', '#46d64a'], ['Media', '#ffc928'], ['Difícil', '#ff8a3d'], ['Muy difícil', '#ff5b5b']];
  function dificultad(h) {
    if (h.plays >= 10 && h.fin != null) {
      const t = h.fin / h.plays;
      return { n: t >= 0.8 ? 0 : t >= 0.55 ? 1 : t >= 0.3 ? 2 : 3, real: true, tasa: Math.round(t * 100) };
    }
    const m = (h.par || 3) - (h.robot || h.par || 3);
    return { n: m >= 2 ? 0 : m === 1 ? 1 : (h.par || 3) <= 4 ? 2 : 3, real: false };
  }
  const chipDif = (h) => { const d = dificultad(h), [t, c] = DIFS[d.n]; return `<span class="dif" style="--c:${c}" title="${d.real ? 'Lo termina el ' + d.tasa + ' % de los jugadores' : 'Estimada con el robot'}">${t}${d.real ? ' · ' + d.tasa + ' %' : ''}</span>`; };
  // ---------------------------------------------------------------- servidor (solo si está activado)
  async function comServidor(ruta, cuerpo) {
    if (!COMUNIDAD_V2_SERVIDOR) return null;
    try { return await apiJSON(ruta, cuerpo ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) } : undefined); } catch (e) { return null; }
  }
  // ---------------------------------------------------------------- me gusta
  function meGusta(h) {
    comGuardado();
    const ya = !!save.commLikes[h.id];
    if (ya) delete save.commLikes[h.id]; else save.commLikes[h.id] = 1;
    h.likes = Math.max(0, (h.likes || 0) + (ya ? -1 : 1)); persist();
    comServidor('/holes/' + encodeURIComponent(h.id) + '/like', { who: comQuien(), on: !ya });
    Snd.click(); Haptic.go(10);
    return !ya;
  }
  const btnLike = (h, i) => { const on = save.commLikes && save.commLikes[h.id]; return `<button class="gbtn like${on ? ' on' : ''}" data-like="${i}" aria-pressed="${on ? 'true' : 'false'}" aria-label="Me gusta">${ico('corazon')}<span>${h.likes || 0}</span></button>`; };
  // ---------------------------------------------------------------- destacados de la semana
  // Si el servidor manda su lista (featured), manda él. Si no: los hoyos de los últimos 7 días con más «me gusta» y,
  // si no hay bastantes, 3 hoyos elegidos con la semana como semilla (todos los jugadores ven los mismos).
  function destacados(lista, servidor) {
    if (servidor && servidor.length) return servidor.map((id) => lista.find((h) => h.id === id)).filter(Boolean).slice(0, 3);
    const semana = Math.floor(Date.now() / 6048e5), recientes = lista.filter((h) => h.created && Date.now() - h.created < 6048e5);
    const orden = (a, b) => (b.likes || 0) - (a.likes || 0) || (b.created || 0) - (a.created || 0);
    const out = recientes.sort(orden).slice(0, 3);
    let s = (semana * 2654435761) >>> 0;
    const resto = lista.filter((h) => !out.includes(h)).sort((a, b) => String(a.id).localeCompare(String(b.id)));
    while (out.length < 3 && resto.length) { s = (s * 1664525 + 1013904223) >>> 0; out.push(resto.splice(s % resto.length, 1)[0]); }
    return out;
  }
  // ---------------------------------------------------------------- remezclar
  async function remezclar(h) {
    Snd.click();
    try {
      const r = await apiJSON('/holes/' + encodeURIComponent(h.id));
      const d = decodeLevel(r.data);
      // el borrador actual no se pierde: si tiene casillas, se guarda en «Mis hoyos»
      if (ed && ed.cells && Object.keys(ed.cells).length && !ed.careerN) {
        const copia = JSON.parse(JSON.stringify(ed)); let t = copia.title || 'Mi hoyo', n = 2;
        while (save.editor.some((x) => x.title === t)) t = (copia.title || 'Mi hoyo').slice(0, 20) + ' ' + n++;
        copia.title = t; save.editor.push(copia);
        toast('Tu borrador anterior está en «Mis hoyos»');
      }
      ed = { title: ('Remix de ' + (r.title || h.title)).slice(0, 24), par: r.par || h.par || 3, theme: h.theme || 0, cells: d.cells, remixOf: h.id, remixAuthor: h.author };
      save.edDraft = ed; persist(); edv.extKey = null; edv.dirty = true;
      closeModal(); openEditor();
      setTimeout(() => toast('Remezcla del hoyo de ' + (h.author || 'la comunidad') + '. Cámbialo y envíalo como tuyo.'), 400);
    } catch (e) { toast('No se ha podido cargar el hoyo'); }
  }
  // ---------------------------------------------------------------- colecciones de 9 hoyos
  function anadirAColeccion(h) {
    comGuardado();
    const cols = save.commCols;
    const filas = cols.map((c, i) => `<button class="gbtn" data-col="${i}" ${c.hoyos.length >= COL_MAX || c.hoyos.some((x) => x.id === h.id) ? 'disabled' : ''}>${esc(c.nombre)} <span class="sub">${c.hoyos.length}/${COL_MAX}</span></button>`).join('');
    const m = modal(`<h2>Añadir a una colección</h2><div class="center sub">«${esc(h.title)}» de ${esc(h.author)}</div>
      <div class="colsel">${filas || '<div class="center sub">Aún no tienes colecciones.</div>'}</div>
      <div class="colnueva"><input id="colNombre" maxlength="24" placeholder="Nombre de la colección nueva" autocomplete="off"><button class="gbtn g" id="colCrear">Crear y añadir</button></div>`, [{ label: 'Volver', cls: 'dark', fn: () => abrirComunidad(comV2.pest) }]);
    const meter = (c) => { c.hoyos.push({ id: h.id, title: h.title, author: h.author, par: h.par, theme: h.theme, robot: h.robot }); persist(); toast('Añadido a «' + c.nombre + '» (' + c.hoyos.length + '/' + COL_MAX + ')'); Snd.coin(); abrirComunidad('colecciones'); };
    m.querySelectorAll('[data-col]').forEach((b) => { b.onclick = () => meter(cols[+b.dataset.col]); });
    m.querySelector('#colCrear').onclick = () => {
      const nombre = (m.querySelector('#colNombre').value || '').trim() || 'Colección ' + (cols.length + 1);
      const c = { nombre: nombre.slice(0, 24), hoyos: [] }; cols.push(c); meter(c);
    };
  }
  function jugarColeccion(c, desde) {
    if (!c.hoyos.length) { toast('La colección está vacía'); return; }
    comm.list = c.hoyos.slice(); comV2.coleccion = c;
    playCommunity(desde || 0);
  }
  function compartirColeccion(c) {
    const codigo = 'H2C:' + btoa(unescape(encodeURIComponent(JSON.stringify({ n: c.nombre, h: c.hoyos.map((x) => x.id) }))));
    try { navigator.clipboard.writeText(codigo); toast('Código de la colección copiado'); } catch (e) { toast(codigo); }
    comServidor('/collections', { who: comQuien(), name: c.nombre, holes: c.hoyos.map((x) => x.id) });
  }
  // ---------------------------------------------------------------- ventana de la comunidad
  function filaHoyo(h, i) {
    const my = save.comm && save.comm[h.id], st = my ? my.st : 0;
    const est = `<span class="est" aria-label="${st} de 3 estrellas">${'★'.repeat(st)}<i>${'★'.repeat(3 - st)}</i></span>`;
    return `<div class="lvitem comh"><div class="comt"><b>${esc(h.title)}</b> <span class="sub">par ${h.par}</span><br>
      <span class="sub">de ${esc(h.author)} · ${THEMES[h.theme] ? esc(THEMES[h.theme].name) : ''}</span> ${chipDif(h)} ${est}${h.remixOf ? ' <span class="sub">· remezcla</span>' : ''}</div>
      <div class="comb">${btnLike(h, i)}<button class="gbtn" data-rmx="${i}" aria-label="Remezclar en el editor" title="Remezclar">${ico('pincel')}</button><button class="gbtn" data-addc="${i}" aria-label="Añadir a una colección" title="Añadir a una colección">${ico('mas')}</button><button class="gbtn g" data-cp="${i}" aria-label="Jugar">${ico('jugar')}</button></div></div>`;
  }
  async function abrirComunidad(pest) {
    comGuardado(); comV2.pest = pest = pest || comV2.pest || 'todos'; comV2.coleccion = null;
    const tabs = [{ id: 'todos', label: 'Todos', ico: 'mundo', fn: () => abrirComunidad('todos') }, { id: 'destacados', label: 'Destacados', ico: 'estrella', fn: () => abrirComunidad('destacados') }, { id: 'colecciones', label: 'Colecciones', ico: 'capas', fn: () => abrirComunidad('colecciones') }];
    const pie = [{ label: ico('regla') + ' Crear hoyo', cls: 'y', fn: () => openEditor() }, { label: 'Cerrar', cls: 'dark', fn: () => { } }];
    if (pest !== 'colecciones' && (!comV2.cargado || Date.now() - comV2.cargado > 60000)) {
      conPestanas(tabs, pest, () => modal('<h2>Hoyos de la comunidad</h2><div class="center">Cargando…</div>', pie));
      try { const r = await apiJSON('/holes'); comV2.todos = r.holes || []; comV2.feat = r.featured || null; comV2.cargado = Date.now(); }
      catch (e) { conPestanas(tabs, pest, () => modal(`<h2>Hoyos de la comunidad</h2><div class="center">No se ha podido conectar con el servidor del juego.<br><span class="sub">${esc(String(e.message || ''))}</span></div>`, pie)); return; }
      // con el servidor v1 no llegan «me gusta»: se cuenta el propio
      for (const h of comV2.todos) if (h.likes == null) h.likes = save.commLikes[h.id] ? 1 : 0;
    }
    if (pest === 'colecciones') return abrirColecciones(tabs, pie);
    const lista = pest === 'destacados' ? destacados(comV2.todos || [], comV2.feat) : (comV2.todos || []);
    comm.list = lista;
    const intro = pest === 'destacados'
      ? 'Los hoyos de la semana con más «me gusta». Cambian cada lunes.'
      : `${lista.length} hoyo${lista.length === 1 ? '' : 's'} creados por jugadores y aprobados por el robot.`;
    conPestanas(tabs, pest, () => {
      const m = modal(`<h2>Hoyos de la comunidad</h2><div class="center sub" style="margin-bottom:8px">${intro}</div><div class="lvlist comlist">${lista.map(filaHoyo).join('') || '<div class="center">Todavía no hay ninguno. ¡Sé el primero!</div>'}</div>`, pie);
      m.querySelectorAll('[data-cp]').forEach((b) => { b.onclick = () => playCommunity(+b.dataset.cp); });
      m.querySelectorAll('[data-rmx]').forEach((b) => { b.onclick = () => remezclar(lista[+b.dataset.rmx]); });
      m.querySelectorAll('[data-addc]').forEach((b) => { b.onclick = () => anadirAColeccion(lista[+b.dataset.addc]); });
      m.querySelectorAll('[data-like]').forEach((b) => { b.onclick = () => { const h = lista[+b.dataset.like], on = meGusta(h); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.querySelector('span').textContent = h.likes; }; });
    });
  }
  function abrirColecciones(tabs, pie) {
    const cols = save.commCols;
    const filas = cols.map((c, i) => `<div class="lvitem comh"><div class="comt"><b>${esc(c.nombre)}</b> <span class="sub">${c.hoyos.length}/${COL_MAX} hoyos</span><br><span class="sub">${c.hoyos.slice(0, 4).map((h) => esc(h.title)).join(' · ')}${c.hoyos.length > 4 ? '…' : ''}</span></div>
      <div class="comb"><button class="gbtn" data-share="${i}" aria-label="Copiar el código de la colección" title="Compartir">${ico('compartir')}</button><button class="gbtn r" data-del="${i}" aria-label="Borrar la colección" title="Borrar">${ico('borrar')}</button><button class="gbtn g" data-pc="${i}" aria-label="Jugar la colección">${ico('jugar')}</button></div></div>`).join('');
    conPestanas(tabs, 'colecciones', () => {
      const m = modal(`<h2>Colecciones</h2><div class="center sub" style="margin-bottom:8px">Junta hasta ${COL_MAX} hoyos de la comunidad y júgalos seguidos como un campo. Añádelos con el botón ${ico('mas')} de cada hoyo.</div>
        <div class="lvlist comlist">${filas || '<div class="center sub">Aún no tienes colecciones.</div>'}</div>
        <div class="colnueva"><input id="colCodigo" placeholder="Pega un código de colección (H2C:…)" autocomplete="off"><button class="gbtn" id="colImp">Importar</button></div>`, pie);
      m.querySelectorAll('[data-pc]').forEach((b) => { b.onclick = () => jugarColeccion(cols[+b.dataset.pc]); });
      m.querySelectorAll('[data-share]').forEach((b) => { b.onclick = () => compartirColeccion(cols[+b.dataset.share]); });
      m.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => { cols.splice(+b.dataset.del, 1); persist(); abrirComunidad('colecciones'); }; });
      m.querySelector('#colImp').onclick = async () => {
        try {
          const o = JSON.parse(decodeURIComponent(escape(atob(m.querySelector('#colCodigo').value.trim().replace(/^H2C:/, '')))));
          if (!comV2.todos) { const r = await apiJSON('/holes'); comV2.todos = r.holes || []; comV2.cargado = Date.now(); }
          const hoyos = (o.h || []).slice(0, COL_MAX).map((id) => comV2.todos.find((h) => h.id === id)).filter(Boolean).map((h) => ({ id: h.id, title: h.title, author: h.author, par: h.par, theme: h.theme, robot: h.robot }));
          if (!hoyos.length) throw new Error('vacía');
          cols.push({ nombre: String(o.n || 'Colección').slice(0, 24), hoyos }); persist(); toast('Colección importada: ' + hoyos.length + ' hoyos'); abrirComunidad('colecciones');
        } catch (e) { toast('Ese código no es válido'); }
      };
    });
  }
  // ---------------------------------------------------------------- enganches con la comunidad de siempre
  openCommunity = function () { Snd.click(); abrirComunidad(); };
  {
    const jugarBase = playCommunity;
    playCommunity = async function (i) {
      const h = comm.list[i];
      if (h) { comGuardado(); const s = save.commStats[h.id] = save.commStats[h.id] || { emp: 0, fin: 0 }; s.emp++; comServidor('/holes/' + encodeURIComponent(h.id) + '/play', { who: comQuien() }); }
      return jugarBase(i);
    };
    const resultadoBase = showCommResult;
    showCommResult = function () {
      if (state !== 'holed') return;
      const id = course.commId, h = comm.list[comm.idx];
      comGuardado(); const s = save.commStats[id] = save.commStats[id] || { emp: 1, fin: 0 }; s.fin++;
      comServidor('/holes/' + encodeURIComponent(id) + '/finish', { who: comQuien(), strokes });
      resultadoBase();
      // fila extra: me gusta, remezclar y, en una colección, el progreso
      const m = $('#modal'); if (!h || !m) return;
      const extra = document.createElement('div'); extra.className = 'comres';
      extra.innerHTML = btnLike(h, 0) + `<button class="gbtn" data-rmx="0">${ico('pincel')} Remezclar</button>` + (comV2.coleccion ? `<span class="sub">Colección «${esc(comV2.coleccion.nombre)}» · ${comm.idx + 1}/${comm.list.length}</span>` : '');
      const fila = m.querySelector('.btnrow'); m.insertBefore(extra, fila);
      extra.querySelector('[data-like]').onclick = (e) => { const on = meGusta(h), b = e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.querySelector('span').textContent = h.likes; };
      extra.querySelector('[data-rmx]').onclick = () => remezclar(h);
    };
  }
  $('#careerComm').onclick = openCommunity;
