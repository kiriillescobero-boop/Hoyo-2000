  // ================================================================ INTERFAZ v2
  // Menú de 5 entradas (Jugar, Multijugador, Reto diario, Crear y el regalo), barra de navegación (abajo en móvil
  // vertical, a la izquierda en el resto), regalos en pestañas, Crear (editor + comunidad), Perfil, carrusel de
  // mundos, aviso para instalar la app y primer arranque sin ventanas.
  const VERSION_TXT = 'Hoyo 2000 · versión 7 (16-12-2026) · mejoras de la noche';
  function onId(id, fn) { const e = document.getElementById(id); if (e) e.onclick = fn; return e; }
  function icoEn(id, n, cls) { const e = typeof id === 'string' ? document.getElementById(id) : id; if (e && !e.querySelector(':scope > svg.ico')) e.insertAdjacentHTML('afterbegin', ico(n, cls)); }
  function pintarIconos(root) { (root || document).querySelectorAll('[data-ico]').forEach(e => { if (!e.dataset.icoOk) { e.dataset.icoOk = 1; e.insertAdjacentHTML('afterbegin', ico(e.dataset.ico)); } }); }
  icoEn('btnGift', 'regalo'); icoEn('btnSettings', 'ajustes'); icoEn('btnEditName', 'lapiz'); icoEn('btnMenu', 'pausa'); icoEn('btnCam', 'camara');
  icoEn('btnTabla', 'lista'); icoEn('careerHome', 'inicio'); icoEn('playIco', 'jugar'); icoEn('hudClock', 'reloj');
  pintarIconos();
  // leyenda de teclas: se esconde cuando el jugador ya ha completado 5 hoyos (la ayuda sigue en Pausa y en Ajustes)
  function marcarVeterano() { try { document.body.classList.toggle('veterano', Object.keys(save.holes || {}).length >= 5); } catch (e) { } }
  marcarVeterano();
  { const hiBase = holeIn; holeIn = function () { const r = hiBase.apply(this, arguments); marcarVeterano(); return r; }; }
  // ---------------------------------------------------------------- emoji → iconos SVG (auditoría final)
  // Muchas pantallas antiguas (misiones, social, multijugador, comunidad, avisos) escriben su texto con emoji. En vez
  // de reescribirlas una a una, cualquier texto que aparezca en la página pasa por aquí: los emoji con un icono propio
  // se cambian por ese SVG (mismo estilo en todos los sistemas) y el resto (caras del chat, medallas, objetos de la
  // tienda) se deja como está. No toca <select>/<option>, campos de texto ni lienzos.
  const EMOJI_ICO = {
    '⭐': 'estrella', '🌟': 'estrella', '🎯': 'diana', '🤖': 'robot', '🌍': 'mundo', '🌐': 'mundo', '✨': 'brillo', '💎': 'brillo',
    '🏆': 'trofeo', '🏅': 'trofeo', '⛳': 'bandera', '👥': 'social', '🤝': 'social', '🏠': 'inicio', '📋': 'lista', '📜': 'lista',
    '🎁': 'regalo', '👀': 'ojo', '✅': 'ok', '✔': 'ok', '🔒': 'candado', '💾': 'guardar', '🔑': 'llave', '👏': 'confeti', '🎉': 'confeti',
    '🔥': 'fuego', '🏌': 'golf', '✏': 'lapiz', '➕': 'mas', '👤': 'usuario', '🚪': 'salir', '⏳': 'reloj', '⏱': 'reloj', '📅': 'diario',
    '🗓': 'diario', '📐': 'regla', '🧰': 'llave', '🔨': 'crear', '📨': 'chat', '💬': 'chat', '🛡': 'escudo', '🎮': 'multi', '🪙': 'monedas',
    '💸': 'monedas', '👑': 'corona', '📊': 'tendencia', '🛍': 'tienda', '🎡': 'ruleta', '🎲': 'ruleta', '🚀': 'rayo', '⚡': 'rayo',
    '🎨': 'paleta', '🎥': 'camara', '🗑': 'borrar', '📂': 'carpeta', '❌': 'cerrar', '✖': 'cerrar', '🗺': 'mapa', '⚙': 'ajustes',
    '⚔': 'rayo', '🖱': 'toque', '🔊': 'sonido', '🔇': 'mudo', '🎵': 'musica', 'ℹ': 'info', '❓': 'ayuda', '⚠': 'aviso', '📤': 'exportar',
    '📥': 'importar', '🔗': 'compartir', '📱': 'movil', '🏁': 'meta', '🧩': 'cubo', '📦': 'cubo', '▶': 'jugar', '◀': 'izq'
  };
  const RE_EMOJI = new RegExp('(' + Object.keys(EMOJI_ICO).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\uFE0F?\\s?', 'u');
  const RE_EMOJI_G = new RegExp(RE_EMOJI.source, 'gu');
  function iconizarEmoji(root) {
    if (!root || !RE_EMOJI.test(root.textContent || '')) return;
    const nodos = [];
    if (root.nodeType === 3) nodos.push(root);
    else { const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = tw.nextNode())) if (RE_EMOJI.test(n.textContent)) nodos.push(n); }
    for (const n of nodos) {
      const pa = n.parentNode; if (!pa || pa.closest && pa.closest('select,option,textarea,input,svg,canvas,script,style,[data-sin-iconos]')) continue;
      const fr = document.createDocumentFragment(), t = n.textContent; let i = 0;
      t.replace(RE_EMOJI_G, (m, e, pos) => {
        if (pos > i) fr.appendChild(document.createTextNode(t.slice(i, pos)));
        const sp = document.createElement('span'); sp.className = 'ico-e'; sp.innerHTML = ico(EMOJI_ICO[e]); fr.appendChild(sp);
        if (/\s$/.test(m)) fr.appendChild(document.createTextNode(' '));
        i = pos + m.length; return m;
      });
      if (i < t.length) fr.appendChild(document.createTextNode(t.slice(i)));
      pa.replaceChild(fr, n);
    }
  }
  {
    let pendientes = [], programado = false;
    const vaciar = () => { programado = false; const L = pendientes; pendientes = []; obs.disconnect(); for (const n of L) if (n.isConnected) iconizarEmoji(n); obs.observe(document.body, OPC); };
    const OPC = { childList: true, subtree: true, characterData: true };
    const obs = new MutationObserver((ms) => {
      for (const m of ms) { if (m.type === 'characterData') pendientes.push(m.target); else for (const n of m.addedNodes) if (n.nodeType === 1 || n.nodeType === 3) pendientes.push(n); }
      if (pendientes.length && !programado) { programado = true; queueMicrotask(vaciar); }
    });
    iconizarEmoji(document.body); obs.observe(document.body, OPC);
  }

  // ---------------------------------------------------------------- navegación
  const NAV_DE = { menu: 'inicio', career: 'jugar', shop: 'personalizar' };
  function navMark(id) {
    document.body.classList.toggle('nav-on', id in NAV_DE);
    document.body.dataset.pantalla = id;
    $$('#nav button').forEach(b => { const on = b.dataset.nav === NAV_DE[id]; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }
  $$('#nav button').forEach(b => b.onclick = () => {
    Snd.init(); Snd.click(); const n = b.dataset.nav;
    conTransicion(() => {
      if (n === 'inicio') openMenu(); else if (n === 'jugar') openCareer(); else if (n === 'social') openMultiplayer('social');
      else if (n === 'personalizar') openShop(); else openProfile();
    });
  });
  // transiciones entre pantallas (View Transitions API); sin ella, o con «reducir movimiento», se cambia sin animar
  const sinMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function conTransicion(fn) {
    if (!document.startViewTransition || sinMovimiento() || document.hidden) return fn();
    try { document.startViewTransition(fn); } catch (e) { fn(); }
  }

  // ---------------------------------------------------------------- pestañas dentro de una ventana
  // La barra se vuelve a poner cada vez que la ventana se redibuja dentro del mismo grupo (las misiones y el social
  // tienen sus propias subpestañas que redibujan la ventana). Se quita al cerrar la ventana.
  let modalTabs = null;
  function ponerPestanas() {
    if (!modalTabs) return;
    const m = $('#modal'); if (m.querySelector('.mtabs2')) return;
    const { tabs, on } = modalTabs, bar = document.createElement('div');
    bar.className = 'mtabs2'; bar.setAttribute('role', 'tablist');
    bar.innerHTML = tabs.map(t => `<button role="tab" aria-selected="${t.id === on}" class="${t.id === on ? 'on' : ''}" data-t="${t.id}">${ico(t.ico)}<span>${t.label}</span>${t.dot ? `<i class="tdot">${t.dot}</i>` : ''}</button>`).join('');
    const x = m.querySelector('.closeX'); m.insertBefore(bar, x ? x.nextSibling : m.firstChild);
    bar.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const t = tabs.find(q => q.id === b.dataset.t); if (t && t.id !== modalTabs.on) t.fn(); });
  }
  function conPestanas(tabs, on, abrir) { modalTabs = { tabs, on }; abrir(); ponerPestanas(); }

  // ---------------------------------------------------------------- regalo (recompensas, ruleta y misiones)
  function giftCount() { let n = 0; try { if (save.rewards.last !== dayIndex()) n++; if (save.wheel.last !== dayIndex()) n++; n += msClaimable(); } catch (e) { } return n; }
  function giftRefresh() {
    const b = document.getElementById('giftCount'); if (!b) return;
    const n = giftCount(); b.textContent = n > 9 ? '9+' : String(n); b.style.display = n ? '' : 'none';
    $('#btnGift').setAttribute('aria-label', 'Recompensas, ruleta y misiones' + (n ? ` (${n} por reclamar)` : ''));
  }
  setInterval(() => { const m = document.getElementById('menu'); if (m && m.classList.contains('show') && !document.hidden) giftRefresh(); }, 1000);
  function openGifts(tab) {
    Snd.init();
    const hoy = dayIndex();
    tab = tab || (save.rewards.last !== hoy ? 'diario' : (save.wheel.last !== hoy ? 'ruleta' : 'misiones'));
    const tabs = [
      { id: 'diario', label: 'Diarias', ico: 'regalo', dot: save.rewards.last !== hoy ? '1' : '', fn: () => openGifts('diario') },
      { id: 'ruleta', label: 'Ruleta', ico: 'ruleta', dot: save.wheel.last !== hoy ? '1' : '', fn: () => openGifts('ruleta') },
      { id: 'misiones', label: 'Misiones', ico: 'diana', dot: msClaimable() ? String(msClaimable()) : '', fn: () => openGifts('misiones') }
    ];
    conPestanas(tabs, tab, () => { if (tab === 'diario') openRewards(); else if (tab === 'ruleta') openWheel(); else openMissions(); });
  }
  onId('btnGift', () => { Snd.init(); Snd.click(); openGifts(); });
  onId('btnSettings', () => { Snd.init(); Snd.click(); openSettings(); });
  onId('btnAvatar', () => { Snd.init(); Snd.click(); openShop(); });

  // ---------------------------------------------------------------- multijugador con pestaña Social
  function abrirMulti(tab) {
    const tabs = [
      { id: 'jugar', label: 'Jugar', ico: 'multi', fn: () => abrirMulti('jugar') },
      { id: 'social', label: 'Social', ico: 'trofeo', dot: (typeof SOC !== 'undefined' && SOC.chal.some(c => !c.mine && c.my == null)) ? '!' : '', fn: () => abrirMulti('social') }
    ];
    conPestanas(tabs, tab || 'jugar', () => { if (tab === 'social') openSocial(); else openMultiplayerBase(); });
  }

  // ---------------------------------------------------------------- Crear: editor y comunidad
  function openCreate(tab) {
    tab = tab || 'editor';
    const tabs = [{ id: 'editor', label: 'Editor', ico: 'regla', fn: () => openCreate('editor') }, { id: 'comunidad', label: 'Comunidad', ico: 'mundo', fn: () => openCreate('comunidad') }];
    conPestanas(tabs, tab, () => {
      if (tab === 'comunidad') { openCommunity(); return; }
      const n = (save.editor || []).length;
      modal(`<h2>Crear</h2><div class="crearcard">${ico('regla', 'grande')}<p>Diseña tus propios hoyos con 30 piezas, pruébalos y envíalos a la comunidad. El robot los comprueba antes de publicarlos.</p>
        <p class="mut">${n ? `Tienes ${n} hoyo${n === 1 ? '' : 's'} guardado${n === 1 ? '' : 's'}.` : 'Todavía no has guardado ningún hoyo.'}</p></div>`,
      [{ label: 'Abrir el editor', cls: 'y', fn: () => openEditor() }, { label: 'Ver la comunidad', cls: 'dark', keep: true, fn: () => openCreate('comunidad') }]);
    });
  }
  onId('btnCreate', () => { Snd.init(); Snd.click(); openCreate(); });

  // ---------------------------------------------------------------- perfil
  function openProfile() {
    const hechos = Object.keys(save.holes).length, tres = Object.values(save.holes).filter(h => h.st >= 3).length;
    const diarios = Object.keys(save.daily || {}).length;
    const m = modal(`<h2>Perfil</h2>
      <div class="perfil"><span class="avball grande" style="${avatarEstilo()}"></span><div><div class="pn">${esc(save.name)}</div><div class="mut">Nivel ${save.level} · ${totalStars().toLocaleString('es-ES')} ★</div></div></div>
      <div class="stats3"><div><b>${hechos}</b><small>hoyos jugados</small></div><div><b>${tres}</b><small>con 3 ★</small></div><div><b>${diarios}</b><small>retos diarios</small></div></div>
      <div class="set">${ico('llave')} Cuenta <button class="gbtn" id="pfAcc">${typeof ACC !== 'undefined' && ACC.sess ? 'Mi cuenta' : 'Iniciar sesión'}</button></div>`,
    [{ label: 'Ajustes', cls: 'dark', keep: true, fn: openSettings }, { label: 'Personalizar', cls: 'y', fn: openShop }]);
    const b = m.querySelector('#pfAcc'); if (b) b.onclick = () => { Snd.click(); openAccount(); };
  }
  function avatarEstilo() { const c = (save.colors && save.colors.ball) || '#f5f5f5'; return `background:radial-gradient(circle at 34% 30%,#fff 0 8%,${c} 38%,color-mix(in srgb,${c} 60%,#000) 100%)`; }
  function avatarRefresh() { const a = document.getElementById('avBall'); if (a) a.setAttribute('style', avatarEstilo()); }

  // ---------------------------------------------------------------- instalar la app (aviso tras el primer campo)
  function campo1Hecho() { for (let n = 1; n <= 9; n++) if (!save.holes[n]) return false; return true; }
  function installRefresh() {
    const t = document.getElementById('installTip'); if (!t) return;
    const puede = typeof installPuede === 'function' && installPuede();
    const ver = puede && campo1Hecho() && !save.set.noInstall;
    t.classList.toggle('show', ver);
    if (ver && !t.dataset.ok) {
      t.dataset.ok = 1;
      t.innerHTML = `${ico('movil', 'grande')}<div><b>Juega a pantalla completa</b><small>Instala Hoyo 2000 en tu móvil, también funciona sin conexión.</small></div><button class="gbtn y" id="itYes">Instalar</button><button class="iconbtn sm" id="itNo" aria-label="No, gracias">${ico('cerrar')}</button>`;
      onId('itYes', () => { Snd.click(); installAhora(); });
      onId('itNo', () => { Snd.click(); save.set.noInstall = true; persist(); installRefresh(); });
    }
  }

  // ---------------------------------------------------------------- menú: datos del siguiente hoyo y diorama
  function menuRefresh() {
    const n = nextHole(), c = careerHole(n);
    const jugados = Object.keys(save.holes).length;
    $('#playSub').textContent = jugados ? `Hoyo ${n} · ${c.campoName} · Par ${c.par}` : `Empieza por el hoyo 1 · ${G.TOTAL.toLocaleString('es-ES')} hoyos`;
    $('#nextInfo').innerHTML = `<span>Mundo ${c.world} · ${esc(c.theme.name)}</span><span class="st">${ico('estrella')} ${totalStars().toLocaleString('es-ES')}</span>`;
    giftRefresh(); avatarRefresh(); installRefresh();
    // diorama del siguiente hoyo: la cámara orbita despacio (updateCamera, estado 'menu')
    if (!course || course.n !== n || mode !== 'preview' || renderMode !== 'course') {
      renderMode = 'course'; mode = 'preview';
      try { buildCourse(Object.assign({}, c, { hora: horaDeCampo(n) })); } catch (e) { }
    }
    state = 'menu'; mode = 'preview'; if (player) player.root.visible = true;
  }

  // ---------------------------------------------------------------- carrusel de mundos (carrera)
  const miniCache = {};
  function miniMundo(w) {
    if (miniCache[w]) return miniCache[w];
    const c = careerHole((w - 1) * G.PER_WORLD + 1), T = THEMES[w - 1], cv = document.createElement('canvas');
    const S = 120; cv.width = S; cv.height = 72;
    const x = cv.getContext('2d'), b = c.bounds, ext = Math.max(b.x1 - b.x0, b.z1 - b.z0) + 1, k = Math.min(S / ext, 72 / ext) * 0.92;
    const g = x.createLinearGradient(0, 0, 0, 72); g.addColorStop(0, T.sky); g.addColorStop(1, T.water || T.ground || T.floor2); x.fillStyle = g; x.fillRect(0, 0, S, 72);
    const ox = S / 2 - ((b.x0 + b.x1) / 2) * k, oz = 36 - ((b.z0 + b.z1) / 2) * k;
    const COL = { sand: '#e8cf92', ice: '#cfeefe', water: '#2f8fd8', boost: '#ff9800', mud: '#6d4c41', belt: '#90a4ae', pit: '#1d3d66' };
    for (const cell of c.cells.values()) { x.fillStyle = COL[cell.type] || ((cell.i + cell.j) % 2 ? T.floor : T.floor2); x.fillRect(ox + cell.i * k, oz + cell.j * k, Math.ceil(k), Math.ceil(k)); }
    x.fillStyle = '#fff'; x.beginPath(); x.arc(ox + c.hole.x * k, oz + c.hole.z * k, Math.max(2, k * 0.35), 0, TAU); x.fill();
    return (miniCache[w] = cv.toDataURL());
  }
  function estrellasMundo(w) { let s = 0; const f = (w - 1) * G.PER_WORLD + 1; for (let n = f; n < f + G.PER_WORLD; n++) if (save.holes[n]) s += save.holes[n].st || 0; return s; }
  function pintarCarrusel(wSel) {
    const car = document.getElementById('worldCar'); if (!car) return;
    if (!car.childElementCount) {
      for (let w = 1; w <= G.WORLDS; w++) {
        const b = document.createElement('button'); b.className = 'wcard'; b.dataset.w = w; b.setAttribute('role', 'option');
        b.onclick = () => { Snd.click(); careerCampo = (w - 1) * G.CAMPOS_PER_WORLD + 1; careerSel = 0; renderCampo(); };
        car.appendChild(b);
      }
    }
    for (const b of car.children) {
      const w = +b.dataset.w, fc = (w - 1) * G.CAMPOS_PER_WORLD + 1, abierto = campoOpen(fc), st = estrellasMundo(w);
      b.classList.toggle('on', w === wSel); b.classList.toggle('locked', !abierto); b.setAttribute('aria-selected', w === wSel);
      b.setAttribute('aria-label', `Mundo ${w}, ${THEMES[w - 1].name}, ${abierto ? st + ' de ' + G.PER_WORLD * 3 + ' estrellas' : 'bloqueado, necesitas ' + campoNeed(fc) + ' estrellas'}`);
      const key = (abierto ? 1 : 0) + ':' + st;
      if (b.dataset.key === key) continue; b.dataset.key = key;
      b.innerHTML = `<img alt="" src="${miniMundo(w)}"><span class="wn">${w}</span><b>${esc(THEMES[w - 1].name)}</b><small>${abierto ? `${ico('estrella')} ${st}/${G.PER_WORLD * 3}` : `${ico('candado')} ${campoNeed(fc)} ★`}</small>${abierto ? '' : `<span class="wlock">${ico('candado')}</span>`}`;
    }
    const sel = car.querySelector('.wcard.on'); if (sel) { const r = sel.offsetLeft - (car.clientWidth - sel.clientWidth) / 2; car.scrollTo({ left: r, behavior: sinMovimiento() ? 'auto' : 'smooth' }); }
  }

  // ---------------------------------------------------------------- primer arranque
  // Un jugador nuevo va directo al hoyo 1, sin ventanas. Después, como mucho un aviso de regalos por sesión y
  // siempre en la pantalla de resultado de un hoyo (es una fila dentro del resultado, no otra ventana).
  let regaloAvisado = false;
  function filaRegalo() {
    if (regaloAvisado) return '';
    const n = giftCount(); if (!n) return '';
    regaloAvisado = true;
    return `<button class="regalofila" id="resGift">${ico('regalo')}<span>Tienes ${n} regalo${n === 1 ? '' : 's'} por reclamar</span>${ico('der')}</button>`;
  }
  function openMultiplayer(tab) { abrirMulti(tab === 'social' ? 'social' : 'jugar'); }
