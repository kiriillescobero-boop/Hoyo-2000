  // ================================================================ EDITOR v2 (bloque 4)
  // Deshacer/rehacer, formas (rectángulo, línea), selección con copiar/pegar/girar/reflejar, pincel de altura, piezas
  // prefabricadas, diseño para móvil, errores marcados en la casilla, par automático con el robot y trayectoria
  // simulada. Nada de esto cambia el formato de los hoyos: todo acaba en las mismas casillas de siempre, así que los
  // hoyos publicados cargan y se juegan igual.

  // ---------------------------------------------------------------- deshacer / rehacer
  // Pila de comandos por instantáneas: cada trazo (de pulsar a soltar) es un paso. Una instantánea es el JSON de las
  // casillas; con 120 pasos de un hoyo grande son unos pocos cientos de KB, y deshacer nunca puede desincronizarse.
  const edHist = { pila: [], rehacer: [], trazo: false, de: null };
  const edInstantanea = () => JSON.stringify(ed.cells);
  function edHistRevisar() { if (edHist.de !== ed) { edHist.de = ed; edHist.pila.length = 0; edHist.rehacer.length = 0; edHist.trazo = false; } }
  function edGuardarPaso() {
    if (!ed) return; edHistRevisar();
    if (edHist.trazo) return;
    edHist.trazo = true; edHist.pila.push(edInstantanea()); if (edHist.pila.length > 120) edHist.pila.shift();
    edHist.rehacer.length = 0; edBotonesHist();
  }
  function edFinTrazo() { edHist.trazo = false; }
  function edRestaurar(json) { ed.cells = JSON.parse(json); save.edDraft = ed; persist(); edv.dirty = true; edDraw(); edBotonesHist(); }
  function edDeshacer() {
    edHistRevisar(); edHist.trazo = false;
    if (!edHist.pila.length) { toast('No hay nada que deshacer'); return; }
    edHist.rehacer.push(edInstantanea()); edRestaurar(edHist.pila.pop()); Snd.click(); Haptic.go(8);
  }
  function edRehacer() {
    edHistRevisar(); edHist.trazo = false;
    if (!edHist.rehacer.length) { toast('No hay nada que rehacer'); return; }
    edHist.pila.push(edInstantanea()); edRestaurar(edHist.rehacer.pop()); Snd.click(); Haptic.go(8);
  }
  function edBotonesHist() {
    const u = document.getElementById('edUndo'), r = document.getElementById('edRedo');
    if (u) u.disabled = !edHist.pila.length; if (r) r.disabled = !edHist.rehacer.length;
  }
  const enEditor = () => $('#editor').classList.contains('show') && renderMode === 'edit' && !$('#modalWrap').classList.contains('show') && !edv.verifying;
  window.addEventListener('keydown', (e) => {
    if (!enEditor() || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) edRehacer(); else edDeshacer(); }
    else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); edRehacer(); }
    else if ((e.ctrlKey || e.metaKey) && k === 'c' && edSel) { e.preventDefault(); edCopiar(false); }
    else if ((e.ctrlKey || e.metaKey) && k === 'x' && edSel) { e.preventDefault(); edCopiar(true); }
    else if ((e.ctrlKey || e.metaKey) && k === 'v' && edPortapapeles) { e.preventDefault(); edTool = 'pegar'; openEditor(); }
    else if (k === 'escape' && (edSel || edTool === 'pegar')) { edSel = null; if (edTool === 'pegar') edTool = 'sel'; openEditor(); }
  });
  window.addEventListener('pointerup', edFinTrazo); window.addEventListener('pointercancel', edFinTrazo);

  // ---------------------------------------------------------------- herramientas nuevas
  const HERR_V2 = new Set(['rect', 'line', 'sel', 'altSube', 'altBaja', 'pS', 'pIsla', 'pEsc', 'pegar']);
  {
    const i = TOOLS.findIndex((t) => t.h === 'Paredes');
    TOOLS.splice(i, 0,
      { h: 'Formas' },
      { id: 'rect', name: 'Rectángulo (arrastra)', col: '#26a69a', ic: '▭', forma: 1 }, { id: 'line', name: 'Línea (arrastra)', col: '#26a69a', ic: '╱', forma: 1 },
      { id: 'sel', name: 'Seleccionar (copiar, girar…)', col: '#42a5f5', ic: '⬚', forma: 1 },
      { id: 'altSube', name: 'Pincel: subir terreno', col: '#9575cd', ic: '⇡' }, { id: 'altBaja', name: 'Pincel: bajar terreno', col: '#7e57c2', ic: '⇣' },
      { h: 'Piezas' },
      { id: 'pS', name: 'Curva en S', col: '#66bb6a', ic: 'S' }, { id: 'pIsla', name: 'Isla en un estanque', col: '#4fc3f7', ic: '◉' }, { id: 'pEsc', name: 'Escalera con rampas', col: '#a1887f', ic: '≡' });
  }
  // terreno con el que se rellenan el rectángulo y la línea: el último terreno elegido
  const TERRENOS = ['grass', 'sand', 'ice', 'water', 'boost', 'wind', 'jump', 'traps', 'pit', 'spring', 'spring1', 'bridge'];
  let edTerreno = 'grass', edSel = null, edPortapapeles = null, edForma = null, edPincel = null;
  // pinta una casilla de terreno sin guardar (para rellenar muchas de golpe y guardar una sola vez)
  function edPonerTerreno(i, j, t) {
    const k = i + ',' + j; let c = ed.cells[k];
    if (c && c.deco) c = null;
    c = ed.cells[k] = Object.assign(c || { lv: 0 }, { t, d: edDir }); delete c.plat;
    if (c.ramp) { delete c.ramp; delete c.rk; delete c.rq; }
  }
  function edGuardar() { ed.title = $('#edTitle').value || 'Mi hoyo'; save.edDraft = ed; persist(); edv.dirty = true; edDraw(); }
  const rectDe = (a, b) => ({ x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]) });
  function celdasLinea(a, b) {
    const out = [[a[0], a[1]]]; let [ci, cj] = a;
    while (ci !== b[0] || cj !== b[1]) { if (Math.abs(b[0] - ci) >= Math.abs(b[1] - cj)) ci += Math.sign(b[0] - ci); else cj += Math.sign(b[1] - cj); out.push([ci, cj]); }
    return out;
  }
  function celdasForma(f) {
    if (!f || !f.a || !f.b) return [];
    if (f.tool === 'line') return celdasLinea(f.a, f.b);
    const r = rectDe(f.a, f.b), out = [];
    for (let i = r.x0; i <= r.x1; i++) for (let j = r.z0; j <= r.z1; j++) out.push([i, j]);
    return out;
  }
  // piezas, descritas para la dirección «abajo» (+z) y giradas a la dirección elegida
  const PIEZAS = {
    // curva en S de 2 de ancho
    pS: () => { const o = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) o.push([i, j]); for (let i = 0; i < 4; i++) for (let j = 3; j < 5; j++) o.push([i, j]); for (let j = 5; j < 8; j++) for (let i = 2; i < 4; i++) o.push([i, j]); return o.map((p) => ({ p, c: { t: 'grass' } })); },
    // isla de 3×3 rodeada de un anillo de agua (estanque de 5×5)
    pIsla: () => { const o = []; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) o.push({ p: [i, j], c: { t: Math.abs(i) <= 1 && Math.abs(j) <= 1 ? 'grass' : 'water' } }); return o; },
    // escalera: llano, rampa, llano, rampa, llano (sube 2 pisos), 2 de ancho
    pEsc: () => { const o = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 2; i++) o.push({ p: [i, j], c: j % 2 ? { t: 'grass', ramp: true, dl: Math.floor(j / 2) } : { t: 'grass', dl: j / 2 } }); return o; }
  };
  // gira un desplazamiento según edDir: 0 = +z (sin girar), 1 = +x, 2 = −z, 3 = −x
  const girarP = (p, d) => d === 0 ? [p[0], p[1]] : (d === 1 ? [p[1], -p[0]] : (d === 2 ? [-p[0], -p[1]] : [-p[1], p[0]]));
  function edPonerPieza(id, i0, j0) {
    edGuardarPaso();
    const base = ed.cells[i0 + ',' + j0] && !ed.cells[i0 + ',' + j0].deco && !ed.cells[i0 + ',' + j0].plat ? (ed.cells[i0 + ',' + j0].lv || 0) : 0;
    for (const q of PIEZAS[id]()) {
      const g = girarP(q.p, edDir), k = (i0 + g[0]) + ',' + (j0 + g[1]), c = { t: q.c.t, lv: clamp(base + (q.c.dl || 0), 0, 10), d: edDir };
      if (q.c.ramp) c.ramp = true;
      ed.cells[k] = c;
    }
    edGuardar(); Snd.click();
  }
  // ---------------------------------------------------------------- selección
  function edCopiar(cortar) {
    if (!edSel) return;
    edGuardarPaso();
    const celdas = [];
    for (let i = edSel.x0; i <= edSel.x1; i++) for (let j = edSel.z0; j <= edSel.z1; j++) { const c = ed.cells[i + ',' + j]; if (c) { celdas.push({ p: [i - edSel.x0, j - edSel.z0], c: JSON.parse(JSON.stringify(c)) }); if (cortar) delete ed.cells[i + ',' + j]; } }
    edPortapapeles = { celdas, w: edSel.x1 - edSel.x0 + 1, h: edSel.z1 - edSel.z0 + 1 };
    edFinTrazo();
    if (cortar) { edSel = null; edGuardar(); }
    toast(celdas.length ? (cortar ? 'Cortado' : 'Copiado') + ': ' + celdas.length + ' casillas. Toca «Pegar» y elige dónde.' : 'La selección está vacía');
    edBarraSel();
  }
  // gira 90° (sentido horario visto desde arriba) o refleja en horizontal el portapapeles: posiciones, direcciones y paredes
  const giraD = (d) => (d + 3) % 4, reflD = (d) => d === 1 ? 3 : (d === 3 ? 1 : d);
  const bitsD = (nw, f) => { let o = 0; for (let q = 0; q < 4; q++) if (nw & (1 << q)) o |= 1 << f(q); return o; };
  function edTransformar(girar) {
    const P = edPortapapeles; if (!P) { toast('Copia algo primero'); return; }
    for (const q of P.celdas) {
      q.p = girar ? [P.h - 1 - q.p[1], q.p[0]] : [P.w - 1 - q.p[0], q.p[1]];
      const f = girar ? giraD : reflD;
      if (q.c.d != null) q.c.d = f(q.c.d);
      if (q.c.nw) q.c.nw = bitsD(q.c.nw, f);
      // en una rampa de varias casillas, al invertir la dirección cambia el orden de las casillas
      if (q.c.ramp && q.c.rk > 1 && !girar && (q.c.d === 1 || q.c.d === 3)) q.c.rq = q.c.rk - 1 - (q.c.rq || 0);
    }
    if (girar) { const w = P.w; P.w = P.h; P.h = w; }
    toast(girar ? 'Girado 90°' : 'Reflejado'); edTool = 'pegar'; openEditor();
  }
  function edPegar(i0, j0) {
    const P = edPortapapeles; if (!P) return;
    edGuardarPaso();
    // los tubos y portales pegados reciben números nuevos para no emparejarse con los que ya hay
    const usados = new Set(Object.values(ed.cells).filter((e) => e.p != null && e.o).map((e) => e.p)), nuevo = new Map();
    let sig = 0; const libre = () => { while (usados.has(sig)) sig++; usados.add(sig); return sig; };
    for (const q of P.celdas) {
      const c = JSON.parse(JSON.stringify(q.c));
      delete c.s;   // la salida y el hoyo no se duplican
      if (c.o && ['tubeIn', 'tubeOut', 'portalIn', 'portalOut'].includes(c.o)) { if (!nuevo.has(c.p)) nuevo.set(c.p, libre()); c.p = nuevo.get(c.p); }
      ed.cells[(i0 + q.p[0]) + ',' + (j0 + q.p[1])] = c;
    }
    edGuardar(); Snd.click();
  }
  function edBorrarSel() { if (!edSel) return; edGuardarPaso(); for (let i = edSel.x0; i <= edSel.x1; i++) for (let j = edSel.z0; j <= edSel.z1; j++) delete ed.cells[i + ',' + j]; edSel = null; edGuardar(); edBarraSel(); }
  function edBarraSel() {
    let b = document.getElementById('edSelBar');
    const ver = edTool === 'sel' || edTool === 'pegar';
    if (!ver) { if (b) b.hidden = true; return; }
    if (!b) {
      b = document.createElement('div'); b.id = 'edSelBar'; b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', 'Selección');
      b.innerHTML = '<button data-a="copiar">Copiar</button><button data-a="cortar">Cortar</button><button data-a="pegar">Pegar</button><button data-a="girar">Girar 90°</button><button data-a="reflejar">Reflejar</button><button data-a="borrar">Borrar</button>';
      b.onclick = (e) => {
        const a = e.target.dataset && e.target.dataset.a; if (!a) return;
        if (a === 'copiar') edCopiar(false); else if (a === 'cortar') edCopiar(true); else if (a === 'borrar') edBorrarSel();
        else if (a === 'pegar') { if (!edPortapapeles) toast('Copia algo primero'); else { edTool = 'pegar'; openEditor(); toast('Toca dónde quieres pegarlo'); } }
        else if (a === 'girar' || a === 'reflejar') edTransformar(a === 'girar');
      };
      $('#editor').appendChild(b);
    }
    b.hidden = false;
    b.querySelectorAll('[data-a="copiar"],[data-a="cortar"],[data-a="borrar"]').forEach((x) => { x.disabled = !edSel; });
    b.querySelectorAll('[data-a="pegar"],[data-a="girar"],[data-a="reflejar"]').forEach((x) => { x.disabled = !edPortapapeles; });
  }
  // ---------------------------------------------------------------- vista previa de formas, selección y pegado
  const edPrev = { mesh: null, max: 900 };
  const _pm4 = new THREE.Matrix4();
  function edVistaPrevia(celdas, color) {
    if (!edPrev.mesh) {
      edPrev.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.96, 0.1, 0.96), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }), edPrev.max);
      edPrev.mesh.renderOrder = 21; edPrev.mesh.frustumCulled = false; scene.add(edPrev.mesh);
    }
    const m = edPrev.mesh, n = Math.min(celdas.length, edPrev.max);
    for (let q = 0; q < n; q++) {
      const [i, j] = celdas[q], c = ed.cells[i + ',' + j], lv = c && !c.deco ? (c.lv || 0) : 0;
      _pm4.makeTranslation(i + 0.5, lv * G.LEVEL_H + 0.07, j + 0.5); m.setMatrixAt(q, _pm4);
    }
    m.count = n; m.instanceMatrix.needsUpdate = true; m.material.color.set(color || '#ffeb3b'); m.visible = n > 0;
  }
  function edActualizarPrevia() {
    if (renderMode !== 'edit') { if (edPrev.mesh) edPrev.mesh.visible = false; return; }
    if (edForma && edForma.a) return edVistaPrevia(celdasForma(edForma), edForma.tool === 'sel' ? '#42a5f5' : TOOLS.find((t) => t.id === edTerreno).col);
    if (edTool === 'pegar' && edPortapapeles && edv.hover) return edVistaPrevia(edPortapapeles.celdas.map((q) => [edv.hover[0] + q.p[0], edv.hover[1] + q.p[1]]), '#80d8ff');
    if (PIEZAS[edTool] && edv.hover) return edVistaPrevia(PIEZAS[edTool]().map((q) => { const g = girarP(q.p, edDir); return [edv.hover[0] + g[0], edv.hover[1] + g[1]]; }), '#a5d6a7');
    if (edSel) { const o = []; for (let i = edSel.x0; i <= edSel.x1; i++) for (let j = edSel.z0; j <= edSel.z1; j++) o.push([i, j]); return edVistaPrevia(o, '#42a5f5'); }
    if (edPrev.mesh) edPrev.mesh.visible = false;
  }
  // ---------------------------------------------------------------- gestos (antes que los del editor base)
  const esForma = (t) => t === 'rect' || t === 'line' || t === 'sel';
  const esPincel = (t) => t === 'altSube' || t === 'altBaja';
  const edGesto = { dedos: new Map(), max: 0, t0: 0, movido: false, largo: null };
  edCv.addEventListener('pointerdown', (e) => {
    // edGesto de dos/tres dedos y pulsación larga (solo táctil)
    if (e.pointerType === 'touch') {
      if (!edGesto.dedos.size) { edGesto.t0 = performance.now(); edGesto.movido = false; edGesto.max = 0; }
      edGesto.dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); edGesto.max = Math.max(edGesto.max, edGesto.dedos.size);
      if (edGesto.largo) { clearTimeout(edGesto.largo.t); edGesto.largo = null; }
      if (edGesto.dedos.size === 1 && !esForma(edTool) && !esPincel(edTool) && !PIEZAS[edTool] && edTool !== 'pegar') {
        const p = edPick(e);
        // mantener pulsado = borrar la casilla (se deshace lo que pintó el toque al empezar)
        if (p) edGesto.largo = { p, t: setTimeout(() => {
          edGesto.largo = null; if (edGesto.movido || edGesto.dedos.size !== 1) return;
          if (edHist.trazo && edHist.pila.length) { ed.cells = JSON.parse(edHist.pila[edHist.pila.length - 1]); }
          else edGuardarPaso();
          edPaint = false; delete ed.cells[p[0] + ',' + p[1]]; edGuardar(); Haptic.go(25); Snd.click();
        }, 480) };
      }
      if (edGesto.dedos.size >= 2 && edForma) edForma = null;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'touch' && edGesto.dedos.size > 1) return;
    const p = edPick(e); if (!p) return;
    if (esForma(edTool)) { edForma = { tool: edTool, a: p, b: p }; if (edTool === 'sel') edSel = null; edActualizarPrevia(); }
    else if (esPincel(edTool)) { edGuardarPaso(); edPincel = new Set(); edPincelar(p); }
  }, true);
  edCv.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' && edGesto.dedos.has(e.pointerId)) {
      const d = edGesto.dedos.get(e.pointerId); if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) { edGesto.movido = true; if (edGesto.largo) { clearTimeout(edGesto.largo.t); edGesto.largo = null; } }
    }
    if (edPinch) { edForma = null; return; }
    const p = edPick(e); if (!p) return;
    if (edForma) { edForma.b = p; edActualizarPrevia(); }
    else if (edPincel) edPincelar(p);
  }, true);
  const finGesto = (e) => {
    if (e.pointerType === 'touch' && edGesto.dedos.has(e.pointerId)) {
      edGesto.dedos.delete(e.pointerId);
      if (!edGesto.dedos.size) {
        if (edGesto.largo) { clearTimeout(edGesto.largo.t); edGesto.largo = null; }
        // toque con dos dedos = deshacer; con tres = rehacer
        if (edGesto.max >= 2 && !edGesto.movido && performance.now() - edGesto.t0 < 320) { if (edGesto.max === 2) edDeshacer(); else edRehacer(); }
      }
    }
  };
  edCv.addEventListener('pointerup', (e) => {
    finGesto(e);
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (edForma) {
      const f = edForma; edForma = null; const p = edPick(e); if (p) f.b = p;
      if (f.tool === 'sel') { edSel = rectDe(f.a, f.b); edBarraSel(); }
      else { edGuardarPaso(); for (const [i, j] of celdasForma(f)) edPonerTerreno(i, j, edTerreno); edGuardar(); Snd.click(); }
      edActualizarPrevia(); return;
    }
    if (edPincel) { edPincel = null; edGuardar(); return; }
    if (edGesto.max > 1) return;
    const p = edPick(e); if (!p) return;
    if (PIEZAS[edTool]) edPonerPieza(edTool, p[0], p[1]);
    else if (edTool === 'pegar') edPegar(p[0], p[1]);
  }, true);
  edCv.addEventListener('pointercancel', (e) => { finGesto(e); edForma = null; edPincel = null; }, true);
  edCv.addEventListener('pointermove', () => edActualizarPrevia());
  // pincel de altura: la casilla y las 4 de alrededor, una vez por trazo
  function edPincelar(p) {
    for (const d of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = (p[0] + d[0]) + ',' + (p[1] + d[1]), c = ed.cells[k];
      if (!c || c.deco || c.plat || edPincel.has(k)) continue;
      edPincel.add(k); c.lv = clamp((c.lv || 0) + (edTool === 'altSube' ? 1 : -1), 0, 10);
    }
    edv.dirty = true;
  }

  // ---------------------------------------------------------------- errores en la casilla
  function edErrores(data) {
    data = data || ed;
    const err = [], por = {};
    for (const k in data.cells) { const e = data.cells[k]; if (e.s) (por[e.s] = por[e.s] || []).push(k); }
    if ((por.start || []).length > 1) for (const k of por.start) err.push({ k, msg: 'Hay más de una salida' });
    if ((por.hole || []).length > 1) for (const k of por.hole) err.push({ k, msg: 'Hay más de un hoyo' });
    // tubos y portales sin pareja
    for (const par of [['tubeIn', 'tubeOut', 'tubo'], ['portalIn', 'portalOut', 'portal']]) {
      const ent = {}, sal = {};
      for (const k in data.cells) { const e = data.cells[k]; if (e.o === par[0]) ent[e.p] = k; if (e.o === par[1]) sal[e.p] = k; }
      for (const p in ent) if (sal[p] == null) err.push({ k: ent[p], msg: 'Este ' + par[2] + ' no tiene salida' });
      for (const p in sal) if (ent[p] == null) err.push({ k: sal[p], msg: 'Esta salida de ' + par[2] + ' no tiene entrada' });
    }
    // rampas de salto y trampolines sin casilla donde caer en 6 casillas
    for (const k in data.cells) {
      const e = data.cells[k]; if (e.deco || e.plat || !(e.t === 'jump' || e.t === 'spring' || e.t === 'spring1')) continue;
      const [i, j] = k.split(',').map(Number), d = DIRS[e.d || 0]; let ok = false;
      for (let q = 1; q <= 6 && !ok; q++) { const t = data.cells[(i + d[0] * q) + ',' + (j + d[1] * q)]; if (t && !t.deco && !t.plat) ok = true; }
      if (!ok) err.push({ k, msg: 'No hay dónde caer delante de este salto' });
    }
    return err;
  }
  const edMarcas = { grupo: null, lista: [] };
  function edMarcarErrores(err) {
    if (!edMarcas.grupo) { edMarcas.grupo = new THREE.Group(); edMarcas.mat = new THREE.LineBasicMaterial({ color: 0xff3b30, depthTest: false, transparent: true }); edMarcas.geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.98, 0.3, 0.98)); scene.add(edMarcas.grupo); }
    while (edMarcas.lista.length < err.length) { const l = new THREE.LineSegments(edMarcas.geo, edMarcas.mat); l.renderOrder = 22; edMarcas.grupo.add(l); edMarcas.lista.push(l); }
    edMarcas.lista.forEach((l, q) => {
      const e = err[q]; l.visible = !!e; if (!e) return;
      const [i, j] = e.k.split(',').map(Number), c = ed.cells[e.k]; l.position.set(i + 0.5, (c ? (c.lv || 0) : 0) * G.LEVEL_H + 0.15, j + 0.5);
    });
    edMarcas.grupo.visible = renderMode === 'edit';
  }
  // ---------------------------------------------------------------- trayectoria simulada
  const edRuta = { linea: null, fin: null, n: 0 };
  function edTrayectoria() {
    if (!course || !course.start || !course.hole || course.hole.y < -100) { if (edRuta.linea) edRuta.linea.visible = edRuta.fin.visible = false; return; }
    if (!edRuta.linea) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 1200), 3));
      edRuta.linea = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffe066, depthTest: false, transparent: true, opacity: 0.9 })); edRuta.linea.renderOrder = 23; edRuta.linea.frustumCulled = false; scene.add(edRuta.linea);
      edRuta.fin = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 24), new THREE.MeshBasicMaterial({ color: 0xffe066, depthTest: false, transparent: true, side: THREE.DoubleSide })); edRuta.fin.rotation.x = -Math.PI / 2; edRuta.fin.renderOrder = 23; scene.add(edRuta.fin);
    }
    // el primer golpe hacia donde mira la salida, con un 60 % de fuerza (lo que haría un jugador que no ha apuntado)
    const ruta = [], s = course.start, ang = Math.atan2(s.dir[0], s.dir[1]);
    try { simulateShot({ x: s.x, y: s.y + R, z: s.z }, ang, 0.6, 8, ruta); } catch (e) { return; }
    const n = Math.min(400, ruta.length / 3), arr = edRuta.linea.geometry.attributes.position.array;
    for (let q = 0; q < n * 3; q++) arr[q] = ruta[q] + (q % 3 === 1 ? 0.04 : 0);
    edRuta.linea.geometry.setDrawRange(0, n); edRuta.linea.geometry.attributes.position.needsUpdate = true;
    edRuta.fin.position.set(ruta[(n - 1) * 3], ruta[(n - 1) * 3 + 1] - R + 0.03, ruta[(n - 1) * 3 + 2]);
    edRuta.linea.visible = edRuta.fin.visible = renderMode === 'edit' && n > 1;
  }
  // fuera del editor no se ve nada de lo suyo (lo llama el bucle de 13-camara-y-bucle.js)
  function edOcultarV2() {
    if (edPrev.mesh) edPrev.mesh.visible = false;
    if (edMarcas.grupo) edMarcas.grupo.visible = false;
    if (edRuta.linea) edRuta.linea.visible = edRuta.fin.visible = false;
  }
  // ---------------------------------------------------------------- par automático y tasa de éxito con el robot
  async function edCalcularPar() {
    const v = edValidate(); if (!v.ok) { toast('Necesitas 1 salida, 1 hoyo y al menos 7 casillas'); return; }
    const err = edErrores(); if (err.length) { toast('Arregla primero las casillas marcadas en rojo'); return; }
    edRebuild();
    const info = document.getElementById('edParRes'); if (info) info.textContent = 'El robot está probando…';
    edv.verifying = true; const wasMax = auto.max; auto.max = false;
    const golpes = [], N = 5, LIM = 12;
    try {
      auto.buildField();
      for (let t = 0; t < N; t++) {
        let from = { x: course.start.x, y: course.start.y + R, z: course.start.z }, tt = 3 + t * 1.37, k = 0, ok = false;
        while (k < LIM) {
          k++; if (info) info.textContent = `Intento ${t + 1} de ${N} · golpe ${k}`;
          await new Promise((r) => setTimeout(r, 16));
          const c = auto.choose(from, tt), r = auto.sim(from, c.ang, c.pow, tt);
          if (r.ev === 'hole') { ok = true; break; }
          if (!r.ev) from = { x: r.s.x, y: r.s.y, z: r.s.z }; else k++;
          tt += r.s.movingTime + 2;
        }
        golpes.push(ok ? k : LIM + 1);
      }
    } catch (e) { } finally { edv.verifying = false; auto.max = wasMax; }
    const hechos = golpes.filter((g) => g <= LIM).sort((a, b) => a - b);
    if (!hechos.length) { if (info) info.innerHTML = '<span class="no">El robot no ha conseguido meterla en 12 golpes. ¿Se puede llegar al hoyo?</span>'; return; }
    // par sugerido: la mediana del robot (juega casi perfecto) más un golpe de margen para una persona
    const med = hechos[Math.floor(hechos.length / 2)], par = clamp(med + 1, 2, 20);
    const tasa = Math.round(100 * golpes.filter((g) => g <= (ed.par || 3)).length / N);
    ed.auto = { par, tasa, robot: hechos[0] };
    if (info) {
      info.innerHTML = `Par sugerido <b>${par}</b> · el robot la mete en tu par (${ed.par}) el <b>${tasa} %</b> de las veces <button class="gbtn g" id="edUsarPar">Usar par ${par}</button>`;
      const b = document.getElementById('edUsarPar'); if (b) b.onclick = () => { ed.par = par; $('#edPar').value = par; save.edDraft = ed; persist(); edPanelInfo(); toast('Par ' + par); };
    }
  }
  // ---------------------------------------------------------------- panel de estado (validación + errores + par)
  function edPanelInfo() {
    const el = $('#edInfo'); if (!el || !ed) return;
    const v = edValidate(), err = edErrores();
    const fila = (ok, t) => `<div class="${ok ? 'ok' : 'no'}">${ico(ok ? 'ok' : 'cerrar')} ${t}</div>`;
    let h = fila(v.start, 'Exactamente 1 salida') + fila(v.hole, 'Exactamente 1 hoyo') + fila(v.n >= 7, `Al menos 7 casillas (${v.n})`);
    const msgs = [...new Set(err.map((e) => e.msg))];
    for (const m of msgs.slice(0, 3)) h += fila(false, m + ' <span class="sub">(en rojo)</span>');
    h += `<div class="edpar"><button class="gbtn y" id="edValidar">Calcular par con el robot</button><div id="edParRes">${ed.auto ? `Último cálculo: par ${ed.auto.par} · ${ed.auto.tasa} % en tu par` : ''}</div></div>`;
    el.innerHTML = h;
    const b = document.getElementById('edValidar'); if (b) b.onclick = () => { Snd.click(); edCalcularPar(); };
    edMarcarErrores(err);
  }
  // ---------------------------------------------------------------- diseño para móvil e instrucciones
  const mqMovilEd = matchMedia('(max-width: 820px), (pointer: coarse)');
  const tactil = () => matchMedia('(pointer: coarse)').matches;
  function edMenuMas() {
    const items = [['edSave', 'Guardar'], ['edList', 'Mis hoyos'], ['edExport', 'Exportar'], ['edImport', 'Importar'], ['edNew', 'Nuevo']];
    const m = modal(`<h2>Opciones del hoyo</h2>
      <div class="edmas-campos"><label>Par <input id="edParM" class="n" type="number" min="1" max="20" value="${ed.par}"></label>
      <label>Mundo <select id="edThemeM">${THEMES.map((t, i) => `<option value="${i}"${(ed.theme || 0) === i ? ' selected' : ''}>${i + 1} · ${esc(t.name)}</option>`).join('')}</select></label></div>
      <div class="edmas">${items.map(([id, t]) => `<button class="gbtn${id === 'edNew' ? ' r' : ''}" data-id="${id}">${t}</button>`).join('')}</div>`, [{ label: 'Cerrar', cls: 'dark', fn: () => { } }]);
    m.querySelector('#edParM').onchange = (e) => { ed.par = clamp(+e.target.value || 3, 1, 20); $('#edPar').value = ed.par; save.edDraft = ed; persist(); edPanelInfo(); };
    m.querySelector('#edThemeM').onchange = (e) => { ed.theme = +e.target.value; const ts = $('#edTheme'); if (ts) ts.value = ed.theme; save.edDraft = ed; persist(); edv.dirty = true; };
    m.querySelectorAll('[data-id]').forEach((b) => { b.onclick = () => { closeModal(); setTimeout(() => $('#' + b.dataset.id).click(), 0); }; });
  }
  function edMontarV2() {
    const editor = $('#editor'), movil = mqMovilEd.matches;
    editor.classList.toggle('movil', movil);
    edHistRevisar();
    // barra de arriba: deshacer/rehacer y el menú ⋯ (en móvil sustituye a Guardar, Mis hoyos, Exportar, Importar y Nuevo)
    const top = $('#edTop');
    if (!document.getElementById('edUndo')) {
      const mk = (id, ic, lbl) => { const b = document.createElement('button'); b.className = 'gbtn iconed'; b.id = id; b.setAttribute('aria-label', lbl); b.title = lbl; b.innerHTML = ico(ic); return b; };
      const u = mk('edUndo', 'deshacer', 'Deshacer (Ctrl+Z)'), r = mk('edRedo', 'rehacer', 'Rehacer (Ctrl+Y)'), mas = mk('edMas', 'mas_menu', 'Más opciones');
      u.onclick = edDeshacer; r.onclick = edRehacer; mas.onclick = () => { Snd.click(); edMenuMas(); };
      top.insertBefore(r, $('#edTest')); top.insertBefore(u, r); top.appendChild(mas);
    }
    if (!top.dataset.iconos) {
      top.dataset.iconos = '1';
      const ICOS = { edExit: ['atras', 'Salir'], edTest: ['jugar', 'Probar'], edSend: ['compartir', 'Enviar'], edSave: ['guardar', 'Guardar'], edList: ['carpeta', 'Mis hoyos'], edExport: ['exportar', 'Exportar'], edImport: ['importar', 'Importar'], edNew: ['borrar', 'Nuevo'] };
      for (const id in ICOS) { const b = document.getElementById(id); if (b) { b.innerHTML = ico(ICOS[id][0]) + '<span>' + ICOS[id][1] + '</span>'; b.classList.add('iconed'); } }
      const lp = $('#edPar') && $('#edPar').previousElementSibling; if (lp && lp.tagName === 'SPAN') lp.classList.add('edParLbl');
    }
    edBotonesHist();
    // paleta: en móvil es una hoja inferior con cuadrícula de 4 columnas que se abre y se cierra
    const left = $('#edLeft');
    left.setAttribute('role', 'toolbar'); left.setAttribute('aria-label', 'Herramientas del editor');
    left.querySelectorAll('button.tool').forEach((b, q) => {
      const t = TOOLS.filter((x) => !x.h)[q]; if (!t) return;
      b.setAttribute('aria-pressed', t.id === edTool ? 'true' : 'false'); b.title = t.name;
      const prev = b.onclick; b.onclick = () => { if (TERRENOS.includes(t.id)) edTerreno = t.id; if (t.id !== 'sel' && t.id !== 'pegar') edSel = null; prev(); if (movil) left.classList.remove('abierta'); };
    });
    const instr = left.lastElementChild && left.lastElementChild.tagName === 'DIV' ? left.lastElementChild : null;
    if (instr) {
      const dir = ['↓', '→', '↑', '←'][edDir];
      const tt = tactil()
        ? `Toca para pintar (arrastra para seguir) · Mantén pulsado: borrar · Dos dedos: mover, girar y acercar · Toque con dos dedos: deshacer, con tres: rehacer`
        : `Clic: pintar (arrastra para seguir) · Clic derecho: borrar · Arrastrar con clic derecho: girar la vista · Mayús o rueda pulsada: mover · Rueda: zoom · Q/E girar · W/S inclinar · R girar pieza · Ctrl+Z / Ctrl+Y`;
      instr.className = 'edinstr';
      instr.innerHTML = `Dirección: <b>${dir}</b> <button class="gbtn" id="edRot">Girar (R)</button>${esForma(edTool) || esPincel(edTool) ? `<div class="sub">Relleno con: <b>${esc(TOOLS.find((x) => x.id === edTerreno).name)}</b> (elige un terreno para cambiarlo)</div>` : ''}<p>${tt}</p>`;
      document.getElementById('edRot').onclick = () => { edDir = (edDir + 1) % 4; openEditor(); };
    }
    if (movil) {
      let asa = document.getElementById('edAsa');
      if (!asa) { asa = document.createElement('button'); asa.id = 'edAsa'; asa.setAttribute('aria-label', 'Abrir o cerrar las herramientas'); asa.onclick = () => { left.classList.toggle('abierta'); asa.setAttribute('aria-expanded', left.classList.contains('abierta')); }; }
      left.insertBefore(asa, left.firstChild);
      const t = TOOLS.find((x) => x.id === edTool) || TOOLS[1];
      asa.innerHTML = `<span class="sw" style="background:${t.col}">${t.ic || ''}</span><span>${esc(t.name)}</span><span class="tirador"></span>`;
    }
    edBarraSel(); edPanelInfo();
  }
  // se engancha a las funciones del editor base (son declaraciones de función: se pueden envolver)
  {
    const abrirBase = openEditor;
    openEditor = function () { abrirBase(); if ($('#editor').classList.contains('show')) edMontarV2(); };
    const rehacerBase = edRebuild;
    edRebuild = function () { rehacerBase(); edPanelInfo(); edTrayectoria(); };
    const dibujarBase = edDraw;
    edDraw = function () { dibujarBase(); edPanelInfo(); };
    mqMovilEd.addEventListener && mqMovilEd.addEventListener('change', () => { if ($('#editor').classList.contains('show')) openEditor(); });
  }
