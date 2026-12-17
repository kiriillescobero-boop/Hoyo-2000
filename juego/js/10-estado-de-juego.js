  // ================================================================ estado de juego
  const ghosts = new Map();
  let course = null, courseGroup = null, dyn = { movers: [], doors: [], spinners: [], flags: [] }, fogBase = 0, propGroups = null, skyDome = null;
  const disposables = [];
  const track = (o) => { disposables.push(o); return o; };
  let player = null;
  let camForzada = null;              // [x,y,z, mira x,y,z]: cámara fija para las capturas de prueba
  let celdaCopa = null, profCopa = 0;   // casilla del hoyo con agujero de verdad y profundidad de la copa (0 = calcomanía)
  let aimMesh, guideMesh, dashRing, flagGroup, signSprite, splashes = [];
  let state = 'menu';          // menu | play | holed | result | spectate
  let mode = 'career';         // career | daily | match | online | test | preview
  let strokes = 0, simTime = 0, holeClock = 0, clockOn = false;
  const ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, moving: false, air: false, teleCd: 0, jumpCell: null, movingTime: 0, inHole: false, safe: { x: 0, y: 0, z: 0 }, surface: 'grass' };
  const cam = { yaw: 0, pitch: 0.5, dist: 4.4, mode: 'follow', free: false, target: new THREE.Vector3(), orbit: 0, intro: 0, introFrom: new THREE.Vector3() };
  const aim = { angle: 0, power: 0.5, dragging: false, dragPower: 0, dirty: true };
  const MAX_SPEED = 8.6, MIN_SPEED = 1.0;
  const FRICTION = { mud: 10, belt: 0.4, grass: 2.7, sand: 7.5, ice: 0.5, boost: 2.0, wind: 2.5, jump: 2.4, tele: 2.7, teleout: 2.7, water: 2.7, pit: 2.7, traps: 2.7, bridge: 2.9, spring: 2.4, plat: 2.8 };
  const R = G.BALL_R;
  const TYPE_COL = { mud: '#6d4c2f', belt: '#5b6470', sand: '#e8cf92', ice: '#e3f5ff', water: '#2f8fd8', jump: '#ffb04a', bridge: '#b9844b', spring: '#8be36a' };
  const SPECIAL = { mud: 1, belt: 1, sand: 1, ice: 1, water: 1, jump: 1, tele: 1, teleout: 1, bridge: 1, spring: 1 };
  const TRAP_OFFS = [[-0.24, -0.22], [0.24, 0.02], [-0.06, 0.28]];
  let oceanY = G.BASE_Y - 0.22, groundY = -999;

  function disposeCourse() {
    if (courseGroup) { scene.remove(courseGroup); courseGroup = null; }
    for (const o of disposables) { try { o.dispose(); } catch (e) { } }
    disposables.length = 0; waterMats.length = 0;
    dyn = { movers: [], doors: [], spinners: [], flags: [], plats: [], critters: [] };
    for (const g of ghosts.values()) if (g.model) { disposeBallModel(g.model); g.model = null; }
  }

  // ---------------------------------------------------------------- sombras
  // El mapa de sombras solo se redibuja cuando hace falta: al montar el hoyo, en cada frame si el hoyo tiene
  // obstáculos que se mueven, y cuando su cuadro de 12 unidades tiene que ir detrás de la pelota.
  // El cuadro se mueve a saltos de un texel (en los ejes de la luz) para que las sombras no tiemblen.
  // Las pelotas no proyectan sombra real: llevan debajo un disco difuminado pegado al suelo.
  const SOMBRA_MITAD = 6, SOMBRA_MARGEN = 2;
  const sombra = { off: new THREE.Vector3(), ccx: 0, ccz: 0, ext: 10, ax: NaN, az: NaN, mitad: 0, movil: false };
  const _lx = new THREE.Vector3(), _ly = new THREE.Vector3(), _lz = new THREE.Vector3(), _arriba = new THREE.Vector3(0, 1, 0);
  function prepararSombras(cx, cz, ext) {
    sombra.off.copy(sun.position).sub(sun.target.position);
    sombra.ccx = cx; sombra.ccz = cz; sombra.ext = ext; sombra.ax = sombra.az = NaN; sombra.mitad = 0;
    sombra.movil = dyn.movers.length + dyn.doors.length + dyn.spinners.length + dyn.plats.length + dyn.critters.filter(o => o.cr.kind !== 'loop').length > 0;
    renderer.shadowMap.needsUpdate = true;
  }
  function centrarSombra(x, z, mitad) {
    const sc = sun.shadow.camera, texel = 2 * mitad / sun.shadow.mapSize.x;
    _lz.copy(sombra.off).normalize(); _lx.crossVectors(_arriba, _lz).normalize(); _ly.crossVectors(_lz, _lx);
    const px = x * _lx.x + z * _lx.z, py = x * _ly.x + z * _ly.z, pz = x * _lz.x + z * _lz.z;
    const sx = Math.round(px / texel) * texel, sy = Math.round(py / texel) * texel;
    sun.target.position.set(0, 0, 0).addScaledVector(_lx, sx).addScaledVector(_ly, sy).addScaledVector(_lz, pz);
    sun.position.copy(sun.target.position).add(sombra.off);
    sun.target.updateMatrixWorld();
    sc.left = -mitad; sc.right = mitad; sc.top = mitad; sc.bottom = -mitad; sc.updateProjectionMatrix();
  }
  function actualizarSombras() {
    if (!course || !renderer.shadowMap.enabled) return;
    const todo = !player || cam.mode === 'top' || state === 'spectate' || state === 'result' || state === 'holed';
    let x, z, mitad;
    if (todo) { x = sombra.ccx; z = sombra.ccz; mitad = sombra.ext; }
    else {
      const p = player.root.position; mitad = SOMBRA_MITAD;
      if (sombra.mitad === mitad && Math.hypot(p.x - sombra.ax, p.z - sombra.az) < SOMBRA_MARGEN) { x = sombra.ax; z = sombra.az; }
      else { x = p.x; z = p.z; }
    }
    if (x !== sombra.ax || z !== sombra.az || mitad !== sombra.mitad) {
      sombra.ax = x; sombra.az = z; sombra.mitad = mitad; centrarSombra(x, z, mitad);
      renderer.shadowMap.needsUpdate = true;
    }
    if (sombra.movil) renderer.shadowMap.needsUpdate = true;
  }
  // disco de sombra falsa para una bola (la del jugador o la de otro)
  let sombraTex = null;
  function ponerSombraFalsa(m) {
    if (!sombraTex) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d', LIENZO_CPU);
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(0,0,0,0.7)'); g.addColorStop(0.4, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(0, 0, 64, 64);
      sombraTex = new THREE.CanvasTexture(cv);
    }
    m.root.traverse(o => { o.castShadow = false; });
    const d = new THREE.Mesh(geo('plane', 1, 1), new THREE.MeshBasicMaterial({ map: sombraTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    d.rotation.x = -Math.PI / 2; d.renderOrder = 1; d.userData.sombraFalsa = true; d.visible = false;
    m.root.add(d); m.sombra = d;
  }
  // suelo: altura del suelo bajo la bola si se sabe (bola rodando); si no, se mira la casilla
  function colocarSombraFalsa(m, x, y, z, suelo) {
    const d = m && m.sombra; if (!d) return;
    if (suelo == null) { const c = course && cellAt(x, z); suelo = c && !c.noFloor ? heightAtPoint(c, x, z) : null; }
    const alto = suelo == null ? 99 : y - R - suelo;
    if (alto > 2.5 || alto < -0.3) { d.visible = false; return; }
    const s = m.root.scale.x || 1, k = 1 + Math.max(0, alto) * 1.6;
    // un poco desplazada hacia donde caen las sombras del sol, para que cuadre con las de los muros
    const h = Math.hypot(sombra.off.x, sombra.off.z) || 1, lado = 0.55 + Math.max(0, alto) / R * 0.4;
    d.visible = true; d.position.set(-sombra.off.x / h * lado, (suelo + 0.006 - y) / s, -sombra.off.z / h * lado);
    d.scale.set(3.4 * k, 3.4 * k, 1); d.material.opacity = 1 / (k * k);
  }
  // hora del día por campo de 9 hoyos de la carrera: elevación y acimut del sol (grados), color e intensidad del sol,
  // tinte del cielo y de la niebla, y luz ambiente. 'dia' es el aspecto de siempre (hoyos del diario, comunidad…)
  const HORAS = {
    dia: { elev: 56, az: 29, sol: '#fff2dc', int: 2.4, tinte: null, t: 0, hemi: 0.45, exp: 1.05 },
    manana: { elev: 34, az: 75, sol: '#ffe8c8', int: 2.2, tinte: '#ffe2b8', t: 0.14, hemi: 0.5, exp: 1.05 },
    mediodia: { elev: 68, az: 20, sol: '#fffaf0', int: 2.6, tinte: '#ffffff', t: 0.06, hemi: 0.42, exp: 1.02 },
    tarde: { elev: 30, az: -35, sol: '#ffd8a0', int: 2.25, tinte: '#ffcf8f', t: 0.18, hemi: 0.48, exp: 1.05 },
    atardecer: { elev: 13, az: -60, sol: '#ff9d5c', int: 1.9, tinte: '#ff9a62', t: 0.38, hemi: 0.6, exp: 1.1 }
  };
  const HORAS_CAMPO = ['manana', 'mediodia', 'tarde', 'atardecer'];
  const horaDeCampo = (n) => HORAS_CAMPO[Math.floor((n - 1) / 9) % HORAS_CAMPO.length];
  function buildCourse(c) {
    disposeCourse();
    course = c;
    setPhysicsFor(c);
    const theme = c.theme;
    courseGroup = new THREE.Group(); ocluyentes = []; const aguaMallas = [];   // aguaMallas: para el reflejo (07b)
    const cx = (c.bounds.x0 + c.bounds.x1) / 2, cz = (c.bounds.z0 + c.bounds.z1) / 2;
    const ext = Math.max(c.bounds.x1 - c.bounds.x0, c.bounds.z1 - c.bounds.z0) / 2 + 4;
    fogBase = theme.fog || 0;
    const H = HORAS[!theme.stars && c.hora ? c.hora : 'dia'] || HORAS.dia;
    const fogCol = new THREE.Color(theme.sky).lerp(new THREE.Color('#ffffff'), theme.stars ? 0 : 0.35);
    if (H.tinte) fogCol.lerp(new THREE.Color(H.tinte), H.t);
    scene.fog = fogBase > 0 ? new THREE.FogExp2(fogCol, fogBase) : null;
    if (theme.stars) { hemi.color.set('#9aa8d8'); hemi.groundColor.set('#2a2f4a'); hemi.intensity = 1.0; }
    else { hemi.color.set(theme.sky); if (H.tinte) hemi.color.lerp(new THREE.Color(H.tinte), H.t); hemi.groundColor.set(theme.env === 'ocean' ? theme.water : (theme.ground || theme.side)); hemi.intensity = H.hemi; }
    {
      const dS = Math.hypot(ext * 0.9, ext * 1.5 + 6, ext * 0.5), el = H.elev * Math.PI / 180, az = H.az * Math.PI / 180;
      sun.position.set(cx + Math.cos(el) * Math.cos(az) * dS, Math.sin(el) * dS, cz + Math.cos(el) * Math.sin(az) * dS); sun.target.position.set(cx, 0, cz);
    }
    renderer.toneMappingExposure = H.exp;
    sun.shadow.camera.left = -ext; sun.shadow.camera.right = ext; sun.shadow.camera.top = ext; sun.shadow.camera.bottom = -ext;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = ext * 4 + 20; sun.shadow.camera.updateProjectionMatrix();
    sun.intensity = theme.stars ? 2.2 : H.int; sun.color.set(theme.stars ? '#dde3ff' : H.sol);
    const sky = buildSky(theme, H); skyDome = sky.dome; courseGroup.add(skyDome); track(sky.tex); track(skyDome.geometry); track(skyDome.material);

    const wallTex = theme.wallStyle === 'wood' ? 'wood' : (theme.wallStyle === 'ice' ? 'ice' : (theme.wallStyle === 'neon' ? 'neon' : 'stone'));
    {
      const Bg = newBuf(), Bs = newBuf(), Bside = newBuf(), Bi = newBuf();
      const cF = new THREE.Color(theme.floor), cF2 = new THREE.Color(theme.floor2 || theme.floor), cSide = new THREE.Color(theme.side);
      const sideCol = wallTex === 'stone' ? new THREE.Color(theme.wall).multiplyScalar(0.92) : cSide;
      // oclusión ambiental horneada: el suelo se oscurece junto a los muros (×0,72 en las esquinas de la casilla que tocan
      // un muro de la propia casilla) y algo menos donde un muro solo llega a la esquina (×0,85)
      const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      const hayMuro = (cell, d) => {
        if (c.openEdges && c.openEdges.has(edgeKey(cell.i, cell.j, d))) return false;
        const n = c.cells.get(ckey(cell.i + d[0], cell.j + d[1]));
        if (!n || n.noFloor) return true;
        const pa = d[0] ? [d[0] > 0 ? cell.i + 1 : cell.i, cell.j] : [cell.i, d[1] > 0 ? cell.j + 1 : cell.j], pb = d[0] ? [pa[0], pa[1] + 1] : [pa[0] + 1, pa[1]];
        return Math.abs(heightAtPoint(cell, pa[0], pa[1]) - heightAtPoint(n, pa[0], pa[1])) > 1e-4 || Math.abs(heightAtPoint(cell, pb[0], pb[1]) - heightAtPoint(n, pb[0], pb[1])) > 1e-4;
      };
      const verticeMuro = new Set();      // esquinas de la rejilla donde llega algún muro
      const murosDe = new Map();
      for (const cell of c.cells.values()) {
        if (cell.noFloor) continue;
        const m = SIDES.map((d) => hayMuro(cell, d)); murosDe.set(cell, m);
        // lado k: (0) z0 de x0 a x1 · (1) x1 de z0 a z1 · (2) z1 · (3) x0
        const V = [[[cell.i, cell.j], [cell.i + 1, cell.j]], [[cell.i + 1, cell.j], [cell.i + 1, cell.j + 1]], [[cell.i, cell.j + 1], [cell.i + 1, cell.j + 1]], [[cell.i, cell.j], [cell.i, cell.j + 1]]];
        for (let k = 0; k < 4; k++) if (m[k]) for (const p of V[k]) verticeMuro.add(p[0] + ',' + p[1]);
      }
      const aoDe = (cell) => {
        const m = murosDe.get(cell), i = cell.i, j = cell.j;
        // esquinas (x0,z0), (x0,z1), (x1,z1), (x1,z0) y los dos lados de la casilla que llegan a cada una
        const E = [[i, j, 0, 3], [i, j + 1, 2, 3], [i + 1, j + 1, 1, 2], [i + 1, j, 0, 1]];
        return E.map(([x, z, a, b]) => (m[a] || m[b]) ? 0.72 : (verticeMuro.has(x + ',' + z) ? 0.85 : 1));
      };
      // el hoyo de verdad: la casilla de la copa se dibuja con un agujero redondo si es llana y la copa cabe entera
      celdaCopa = null;
      const Fg = [];   // por vértice del césped: dirección del segmento (x, z) y signo de la franja
      {
        const hc = c.cells.get(ckey(Math.floor(c.hole.x), Math.floor(c.hole.z))), r = G.HOLE_R + 0.004;
        if (hc && !hc.noFloor && hc.type !== 'water' && hc.h0 === hc.h1 && Math.abs(heightAtPoint(hc, c.hole.x, c.hole.z) - c.hole.y) < 1e-3 &&
          c.hole.x - r > hc.i && c.hole.x + r < hc.i + 1 && c.hole.z - r > hc.j && c.hole.z + r < hc.j + 1 && c.hole.y - G.BASE_Y > 0.2) celdaCopa = hc;
      }
      for (const cell of c.cells.values()) {
        const i = cell.i, j = cell.j;
        // franjas de cortacésped: a lo largo del segmento, alternando con la posición lateral (cell.off); sin
        // dirección (hoyos del editor), el damero de siempre
        const franja = cell.dir && cell.off != null && !TYPE_COL[cell.type] ? ((cell.off & 1) ? 1 : -1) : 0;
        let top = TYPE_COL[cell.type] ? new THREE.Color(TYPE_COL[cell.type]) : (franja ? cF.clone().lerp(cF2, franja > 0 ? 0.32 : 0.68) : (((i + j) & 1) ? cF2 : cF));
        if (cell.type === 'tele' || cell.type === 'teleout') top = cF.clone().multiplyScalar(0.85);
        let h00 = heightAtPoint(cell, i, j), h10 = heightAtPoint(cell, i + 1, j), h01 = heightAtPoint(cell, i, j + 1), h11 = heightAtPoint(cell, i + 1, j + 1);
        if (cell.type === 'water') { h00 -= 0.06; h10 -= 0.06; h01 -= 0.06; h11 -= 0.06; }
        const nb = (di, dj) => c.cells.get(ckey(i + di, j + dj));
        const same = (n, pa, pb, ha, hb) => n && Math.abs(heightAtPoint(n, pa[0], pa[1]) - ha) < 1e-4 && Math.abs(heightAtPoint(n, pb[0], pb[1]) - hb) < 1e-4 && n.type !== 'water' && cell.type !== 'water';
        const sides = [!same(nb(0, -1), [i, j], [i + 1, j], h00, h10), !same(nb(1, 0), [i + 1, j], [i + 1, j + 1], h10, h11), !same(nb(0, 1), [i + 1, j + 1], [i, j + 1], h11, h01), !same(nb(-1, 0), [i, j + 1], [i, j], h01, h00)];
        const Btop = cell.type === 'ice' ? Bi : (SPECIAL[cell.type] ? Bs : Bg), antes = Bg.P.length / 3;
        if (cell === celdaCopa) { topConAgujero(Btop, i, i + 1, j, j + 1, h00, c.hole.x, c.hole.z, G.HOLE_R, top, aoDe(cell)); prism(null, Bside, i, i + 1, j, j + 1, h00, h10, h01, h11, G.BASE_Y, top, sideCol, sides); }
        else prism(Btop, Bside, i, i + 1, j, j + 1, h00, h10, h01, h11, G.BASE_Y, top, sideCol, sides, aoDe(cell));
        for (let q = antes; q < Bg.P.length / 3; q++) Fg.push(franja ? cell.dir[0] : 0, franja ? cell.dir[1] : 0, franja);
      }
      // galones sutiles en las casillas con pendiente: indican hacia dónde cae la bola y se desplazan cuesta abajo
      {
        const Bv = newBuf(), blanco = new THREE.Color(1, 1, 1);
        for (const cell of c.cells.values()) {
          if (cell.noFloor || cell.h0 === cell.h1 || cell.type === 'water' || SPECIAL[cell.type]) continue;
          const g2 = gradAt(cell), gl = Math.hypot(g2[0], g2[1]); if (gl < 1e-4) continue;
          const dx = -g2[0] / gl, dz = -g2[1] / gl, cx = cell.i + 0.5, cz = cell.j + 0.5, e = 0.012;
          const P = (x, z) => [x, heightAtPoint(cell, x, z) + e, z];
          const uv = (p) => [(p[0] - cx) * -dz + (p[2] - cz) * dx + 0.5, (p[0] - cx) * dx + (p[2] - cz) * dz];
          quad(Bv, P(cell.i + 0.04, cell.j + 0.04), P(cell.i + 0.96, cell.j + 0.04), P(cell.i + 0.96, cell.j + 0.96), P(cell.i + 0.04, cell.j + 0.96), blanco, [0, 1, 0], uv);
        }
        if (Bv.P.length) {
          const tg = makeTex('galon'); tg.wrapS = tg.wrapT = THREE.RepeatWrapping;
          const mv = new THREE.Mesh(track(geomFrom(Bv)), track(new THREE.MeshBasicMaterial({ map: tg, transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })));
          mv.renderOrder = 2; courseGroup.add(mv);
        }
      }
      const gG = geomFrom(Bg); gG.setAttribute('aFranja', new THREE.Float32BufferAttribute(Fg, 3));
      const mg = new THREE.Mesh(track(gG), track(franjasCesped(new THREE.MeshStandardMaterial(conPBR('grass', { map: makeTex('grass'), vertexColors: true, roughness: 0.95, metalness: 0 })))));
      mg.receiveShadow = true; mg.castShadow = true; mg.userData.floor = true; courseGroup.add(mg);
      if (Bs.P.length) { const ms = new THREE.Mesh(track(geomFrom(Bs)), track(new THREE.MeshStandardMaterial({ map: makeTex('fine'), vertexColors: true, roughness: 0.9 }))); ms.receiveShadow = true; ms.userData.floor = true; courseGroup.add(ms); }
      if (Bi.P.length) { const mi = new THREE.Mesh(track(geomFrom(Bi)), track(new THREE.MeshStandardMaterial({ map: makeTex('fine'), vertexColors: true, roughness: SUPERFICIE.ice.roughness }))); mi.receiveShadow = true; mi.userData.floor = true; courseGroup.add(mi); }
      const supL = SUPERFICIE[wallTex] || {}, optL = conPBR(wallTex === 'neon' ? 'fine' : wallTex, { map: makeTex(wallTex === 'neon' ? 'fine' : wallTex), vertexColors: true, roughness: supL.roughness != null ? supL.roughness : 0.85 });
      if (supL.clearcoat) optL.clearcoat = supL.clearcoat;
      const mside = new THREE.Mesh(track(geomFrom(Bside)), track(supL.clearcoat ? new THREE.MeshPhysicalMaterial(optL) : new THREE.MeshStandardMaterial(optL)));
      mside.receiveShadow = true; mside.castShadow = true; mside.userData.floor = true; courseGroup.add(mside); tramar(mside.material); ocluyentes.push(mside);
    }
    for (const cell of c.cells.values()) if (cell.type === 'water') {
      const m = new THREE.Mesh(geo('plane', 1, 1), makeWaterMat(theme.water || '#2a8fe0', 1.6, theme.sky)); aguaMallas.push(m); m.rotation.x = -Math.PI / 2; m.position.set(cell.i + 0.5, cell.h0 - 0.055, cell.j + 0.5); courseGroup.add(m);
    }
    {
      const cw = new THREE.Color(theme.wall), ct = cw.clone().lerp(new THREE.Color('#ffffff'), 0.15);
      const sup = SUPERFICIE[wallTex] || {};
      const opts = conPBR(wallTex, { map: makeTex(wallTex), vertexColors: true, roughness: sup.roughness != null ? sup.roughness : 0.75, metalness: 0.02 });
      if (theme.wallEmissive) { opts.emissive = new THREE.Color(theme.wallEmissive); opts.emissiveIntensity = sup.emissiveIntensity || 0.55; if (sup.emissiveIntensity) opts.emissiveMap = opts.map; }
      if (sup.clearcoat) opts.clearcoat = sup.clearcoat;
      const MatMuro = sup.clearcoat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
      // kit modular (09d): tramos, rampas, esquinas y T instanciados; si falla, los muros de siempre
      const kit = kitMuros(c, cw, ct, opts, MatMuro);
      if (kit) { for (const m of kit) { courseGroup.add(m); ocluyentes.push(m); } }
      else {
      const Bt = newBuf(), Bw = newBuf();
      for (const w of c.walls) {
        let h00, h10, h01, h11;
        if (w.axis === 'x') { h00 = w.tA; h10 = w.tA; h01 = w.tB; h11 = w.tB; } else { h00 = w.tA; h10 = w.tB; h01 = w.tA; h11 = w.tB; }
        prismChaflan(Bt, Bw, w.x0, w.x1, w.z0, w.z1, h00, h10, h01, h11, w.y0, ct, cw, 0.02);   // chaflán de 0,02 en la arista de arriba
      }
      const mw = new THREE.Mesh(track(geomFrom(Bw)), track(new MatMuro(opts))); mw.receiveShadow = true; mw.castShadow = true; courseGroup.add(mw);
      const mt = new THREE.Mesh(track(geomFrom(Bt)), track(new MatMuro(Object.assign({}, opts, { roughness: sup.roughness != null ? sup.roughness : 0.6 })))); mt.receiveShadow = true; mt.castShadow = true; courseGroup.add(mt);
      tramar(mw.material); tramar(mt.material); ocluyentes.push(mw, mt);
      }
    }
    for (const cell of c.cells.values()) {
      let tex = null, rot = 0;
      if (cell.type === 'boost') { tex = 'boost'; rot = Math.atan2(-cell.bdir[0], -cell.bdir[1]); }
      else if (cell.type === 'wind') { tex = 'wind'; rot = Math.atan2(-cell.bdir[0], -cell.bdir[1]); }
      else if (cell.type === 'belt') { tex = 'belt'; rot = Math.atan2(-cell.bdir[0], -cell.bdir[1]); const bt = makeTex('belt'); if (bt.wrapT !== THREE.RepeatWrapping) { bt.wrapS = bt.wrapT = THREE.RepeatWrapping; bt.needsUpdate = true; } }
      else if (cell.type === 'jump') tex = 'jump';
      else if (cell.type === 'spring') { tex = 'spring'; rot = Math.atan2(-cell.dir[0], -cell.dir[1]); }
      else if (cell.type === 'bridge') { tex = 'planks'; rot = Math.atan2(-cell.dir[0], -cell.dir[1]); }
      else if (cell.type === 'tele') tex = course.teles[cell.tele] && course.teles[cell.tele].tube ? null : 'teleIn';
      else if (cell.type === 'teleout') tex = course.teles[cell.tele] && course.teles[cell.tele].tube ? null : 'teleOut';
      if (tex) { const m = new THREE.Mesh(geo('plane', 0.94, 0.94), overlayMat(tex)); m.rotation.order = 'YXZ'; m.rotation.x = -Math.PI / 2; m.rotation.y = rot; m.position.set(cell.i + 0.5, cell.h0 + 0.006, cell.j + 0.5); courseGroup.add(m); }
      if (cell.type === 'pit') {
        const ringM = new THREE.Mesh(geo('torus', 0.38, 0.06, 32), stdMat(theme.wall, { map: makeTex('stone'), roughness: 0.8 })); ringM.rotation.x = Math.PI / 2; ringM.position.set(cell.i + 0.5, cell.h0 + 0.03, cell.j + 0.5); ringM.castShadow = true; courseGroup.add(ringM);
        const wm = new THREE.Mesh(geo('circle', 0.36), makeWaterMat(theme.water || '#2a8fe0', 2, theme.sky)); wm.rotation.x = -Math.PI / 2; wm.position.set(cell.i + 0.5, cell.h0 + 0.008, cell.j + 0.5); courseGroup.add(wm);
      }
      if (cell.type === 'traps') for (const o of TRAP_OFFS) { const m = new THREE.Mesh(geo('plane', 0.26, 0.26), overlayMat('trap')); m.rotation.x = -Math.PI / 2; m.position.set(cell.i + 0.5 + o[0], cell.h0 + 0.006, cell.j + 0.5 + o[1]); courseGroup.add(m); }
    }
    { const s = c.start; const m = new THREE.Mesh(geo('plane', 1, 1), overlayMat('startShade')); m.rotation.x = -Math.PI / 2; m.position.set(Math.floor(s.x) + 0.5, s.y + 0.004, Math.floor(s.z) + 0.5); courseGroup.add(m); }
    if (celdaCopa) {
      // copa: cilindro abierto metálico por dentro, banda blanca arriba, fondo oscuro
      const prof = Math.min(0.25, c.hole.y - G.BASE_Y - 0.02); profCopa = prof;
      const copa = new THREE.Group(); copa.position.set(c.hole.x, c.hole.y, c.hole.z);
      const gCil = (r, a) => { const g = track(new THREE.CylinderGeometry(r, r, a, 40, 1, true)); g.translate(0, -a / 2, 0); return g; };
      // oclusión horneada en la pared: clara arriba y casi negra en el fondo
      const gp = gCil(G.HOLE_R, prof), pp = gp.attributes.position, cols = new Float32Array(pp.count * 3);
      for (let k = 0; k < pp.count; k++) { const f = 1 - Math.pow(-pp.getY(k) / prof, 0.6) * 0.88; cols[k * 3] = cols[k * 3 + 1] = cols[k * 3 + 2] = f; }
      gp.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      const pared = new THREE.Mesh(gp, track(new THREE.MeshStandardMaterial({ color: '#a7adb3', vertexColors: true, roughness: 0.42, metalness: 0.75, envMapIntensity: 0.35, side: THREE.BackSide }))); pared.receiveShadow = true; copa.add(pared);
      const banda = new THREE.Mesh(gCil(G.HOLE_R - 0.0015, 0.03), stdMat('#f4f4f2', { roughness: 0.5, side: THREE.BackSide })); banda.receiveShadow = true; copa.add(banda);
      const fondo = new THREE.Mesh(geo('circle', G.HOLE_R), stdMat('#0d0e10', { roughness: 0.9 })); fondo.rotation.x = -Math.PI / 2; fondo.position.y = -prof + 0.002; fondo.receiveShadow = true; copa.add(fondo);
      courseGroup.add(copa);
    } else {
      profCopa = 0;
      const cup = new THREE.Mesh(geo('plane', G.HOLE_R * 2 / 0.92, G.HOLE_R * 2 / 0.92), overlayMat('cup')); cup.rotation.x = -Math.PI / 2; cup.position.set(c.hole.x, c.hole.y + 0.006, c.hole.z); courseGroup.add(cup);
    }
    flagGroup = new THREE.Group();
    const pole = new THREE.Mesh(geo('cyl', 0.014, 0.016, 1.1), stdMat('#f0f0f0', { roughness: 0.25, metalness: 1 })); pole.position.y = 0.55; pole.castShadow = true; flagGroup.add(pole);
    if (profCopa) { const pb = new THREE.Mesh(geo('cyl', 0.014, 0.014, profCopa), pole.material); pb.position.y = -profCopa / 2; flagGroup.add(pb); }
    for (let k = 0; k < 5; k++) { const st = new THREE.Mesh(geo('cyl', 0.017, 0.017, 0.11), stdMat('#e53935')); st.position.y = 0.11 + k * 0.22; flagGroup.add(st); }
    const flagGeo = track(new THREE.PlaneGeometry(0.42, 0.26, 12, 4)); flagGeo.translate(0.21, 0, 0);
    const ft = track(flagTex(c.inCampo || c.n || 1));
    const flag = new THREE.Mesh(flagGeo, track(new THREE.MeshStandardMaterial({ map: ft, side: THREE.DoubleSide, roughness: 0.9 })));
    flag.position.set(0.014, 0.95, 0); flag.castShadow = true; flagGroup.add(flag);
    dyn.flags.push({ mesh: flag, base: flagGeo.attributes.position.array.slice() });
    signSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTex, depthTest: false, transparent: true })); signSprite.scale.set(0.42, 0.42, 1); signSprite.position.y = 1.45; signSprite.renderOrder = 15; flagGroup.add(signSprite);
    flagGroup.position.set(c.hole.x, c.hole.y, c.hole.z); courseGroup.add(flagGroup);

    for (const b of c.bumpers) {
      const m = new THREE.Mesh(geo('cyl', b.r, b.r * 1.04, 0.3), stdMat('#e53935', { roughness: 0.35 })); m.position.set(b.x, b.y + 0.15, b.z); m.castShadow = true; courseGroup.add(m);
      const top = new THREE.Mesh(geo('cyl', b.r * 0.72, b.r * 0.72, 0.05), stdMat('#fafafa', { roughness: 0.3 })); top.position.set(b.x, b.y + 0.32, b.z); courseGroup.add(top);
      b.mesh = m;
    }
    const crateMat = track(new THREE.MeshPhysicalMaterial(Object.assign({ map: makeTex('crate') }, MADERA)));
    const supB = SUPERFICIE[wallTex] || {}, optB = conPBR(wallTex, { map: makeTex(wallTex), color: new THREE.Color(theme.wall), roughness: supB.roughness != null ? supB.roughness : 0.75 });
    if (supB.clearcoat) optB.clearcoat = supB.clearcoat;
    const blockMat = track(supB.clearcoat ? new THREE.MeshPhysicalMaterial(optB) : new THREE.MeshStandardMaterial(optB));
    for (const b of c.blocks) {
      if (b.kind === 'mill') continue;            // los pilares del molino los dibuja el propio molino
      const w = b.x1 - b.x0, d = b.z1 - b.z0, h = b.y1 - b.y0;
      let mat;
      if (b.kind === 'crate') mat = crateMat;
      else if (b.kind === 'door') mat = stdMat('#ffcc00', { map: makeTex('door'), roughness: 0.5 });
      else if (b.mover) mat = stdMat('#ff9800', { roughness: 0.5 });
      else mat = blockMat;
      const m = new THREE.Mesh(geo('box', 1, 1, 1), mat);
      m.scale.set(w, h, d); m.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
      m.castShadow = true; m.receiveShadow = true; courseGroup.add(m);
      if (b.mover) dyn.movers.push({ b, m });
      if (b.door) dyn.doors.push({ b, m });
    }
    for (const cr of (c.critters || [])) { const o = buildCritter(cr, { theme, wallTex }); courseGroup.add(o.grp); dyn.critters.push(o); }
    for (const s of c.spinners) {
      const grp = new THREE.Group();
      const bar = new THREE.Mesh(geo('box', s.half * 2, 0.24, 0.16), stdMat('#ffb300', { roughness: 0.45 })); bar.position.y = 0.13; bar.castShadow = true; grp.add(bar);
      if (s.arms === 4) { const bar2 = new THREE.Mesh(geo('box', 0.16, 0.24, s.half * 2), stdMat('#ffb300', { roughness: 0.45 })); bar2.position.y = 0.13; bar2.castShadow = true; grp.add(bar2); }
      const piv = new THREE.Mesh(geo('cyl', 0.14, 0.16, 0.34), stdMat('#5d4037')); piv.position.y = 0.17; grp.add(piv);
      grp.position.set(s.x, s.y, s.z); courseGroup.add(grp);
      dyn.spinners.push({ s, grp });
    }
    for (const p of (c.plats || [])) {
      const grp = new THREE.Group();
      const w = p.x1 - p.x0, dd = p.z1 - p.z0;
      const top = new THREE.Mesh(geo('box', 1, 1, 1), physMat('#c98a4b', Object.assign({ map: makeTex('wood') }, MADERA))); top.scale.set(w, 0.16, dd); top.position.y = -0.08; top.castShadow = true; top.receiveShadow = true; grp.add(top);
      const rim = new THREE.Mesh(geo('box', 1, 1, 1), stdMat('#ffca28', { roughness: 0.5 })); rim.scale.set(w + 0.04, 0.06, dd + 0.04); rim.position.y = -0.2; grp.add(rim);
      grp.position.set((p.x0 + p.x1) / 2, p.y, (p.z0 + p.z1) / 2); courseGroup.add(grp);
      dyn.plats.push({ p, grp, bx: grp.position.x, bz: grp.position.z });
    }
    for (const tp of c.teles) if (tp.tube) for (const end of [tp.in, tp.out]) {
      const isIn = end === tp.in, col = isIn ? '#43a047' : '#1e88e5';
      const ring = new THREE.Mesh(geo('torus', 0.36, 0.08, 32), stdMat(col, { roughness: 0.35 })); ring.rotation.x = Math.PI / 2; ring.position.set(end.x, end.y + 0.05, end.z); ring.castShadow = true; courseGroup.add(ring);
      const hole = new THREE.Mesh(geo('plane', 0.66, 0.66), overlayMat('cup')); hole.rotation.x = -Math.PI / 2; hole.position.set(end.x, end.y + 0.008, end.z); courseGroup.add(hole);
      const arch = new THREE.Mesh(geo('torus', 0.42, 0.07, 24), stdMat(col, { roughness: 0.35 })); arch.position.set(end.x, end.y, end.z); arch.castShadow = true; courseGroup.add(arch);
    }
    oceanY = G.BASE_Y - 0.22; groundY = theme.env !== 'ocean' && theme.ground ? G.BASE_Y - 0.02 : -999;
    if (theme.env === 'ocean') {
      const sea = new THREE.Mesh(track(new THREE.PlaneGeometry(1400, 1400)), makeWaterMat(theme.water, 0.8, theme.sky));
      sea.rotation.x = -Math.PI / 2; sea.position.set(cx, oceanY, cz); courseGroup.add(sea); aguaMallas.push(sea);
      const wm = waterMats[waterMats.length - 1]; wm.uniforms.uFog.value.copy(fogCol); wm.uniforms.uFogD.value = Math.max(0.004, fogBase);
      const rng = mulberry32(hashSeed(c.n || c.daily || 7) ^ 0xabc);
      const nIs = 6 + Math.floor(rng() * 5), islas = [];
      const iceWorld = theme.props && theme.props.includes('iceberg');
      for (let k = 0; k < nIs; k++) {
        const a = rng() * TAU, dist = ext + 10 + rng() * 40, ix = cx + Math.cos(a) * dist, iz = cz + Math.sin(a) * dist, rad = 2.5 + rng() * 5;
        const sand = new THREE.Mesh(geo('sphere', 1), stdMat(iceWorld ? '#f4fbff' : '#f1d58a', { roughness: 1, map: makeTex('fine') })); sand.scale.set(rad, rad * 0.22, rad * (0.7 + rng() * 0.5)); sand.position.set(ix, oceanY - 0.1, iz); sand.receiveShadow = true; courseGroup.add(sand);
        const np = 1 + Math.floor(rng() * 4);
        for (let q = 0; q < np; q++) islas.push(buildProp({ type: q === 0 && rng() < 0.4 ? 'rock' : (iceWorld ? 'snowpine' : 'palm'), x: ix + (rng() - 0.5) * rad, z: iz + (rng() - 0.5) * rad * 0.6, y: oceanY + rad * 0.15, s: 1.4 + rng() * 1.3, rot: rng() * TAU }));
        if (rng() < 0.6) islas.push(buildProp({ type: 'rock', x: ix + (rng() - 0.5) * rad * 0.8, z: iz + (rng() - 0.5) * rad * 0.5, y: oceanY + rad * 0.12, s: 1.5 + rng() * 2, rot: rng() * TAU }));
      }
      instanciarProps(islas, courseGroup, true);   // islas lejanas: fuera del mapa de sombras
    } else if (theme.ground) {
      const opts = { color: new THREE.Color(theme.ground), roughness: 1, map: makeTex('fine') };
      if (theme.groundEmissive) { opts.emissive = new THREE.Color(theme.groundEmissive); opts.emissiveIntensity = 0.35; }
      const gm = new THREE.Mesh(track(new THREE.PlaneGeometry(600, 600)), track(new THREE.MeshStandardMaterial(opts)));
      gm.rotation.x = -Math.PI / 2; gm.position.set(cx, G.BASE_Y - 0.02, cz); gm.receiveShadow = true; courseGroup.add(gm);
      oceanY = -999;
    } else oceanY = -999;
    if (!theme.stars && theme.env !== 'void') {
      const cm = track(new THREE.SpriteMaterial({ map: makeTex('cloud'), fog: false, transparent: true, depthWrite: false }));
      for (let k = 0; k < 16; k++) { const a = k / 16 * TAU + Math.random() * 0.3, d = 180 + Math.random() * 120; const sp = new THREE.Sprite(cm); sp.position.set(cx + Math.cos(a) * d, 20 + Math.random() * 45, cz + Math.sin(a) * d); const s = 60 + Math.random() * 60; sp.scale.set(s, s * 0.5, 1); courseGroup.add(sp); }
    }
    if (theme.stars) {
      const n = 1200, pos = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) { const th = Math.random() * TAU, ph = Math.acos(Math.random() * 1.6 - 0.6); const r = 500; pos[k * 3] = cx + r * Math.sin(ph) * Math.cos(th); pos[k * 3 + 1] = r * Math.cos(ph) * 0.6 + 10; pos[k * 3 + 2] = cz + r * Math.sin(ph) * Math.sin(th); }
      const g = track(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      courseGroup.add(new THREE.Points(g, track(new THREE.PointsMaterial({ color: 0xffffff, size: 2.4, sizeAttenuation: true, fog: false }))));
    }
    propGroups = null;
    if (theme.env !== 'ocean' && c.props.length) propGroups = instanciarProps(c.props.map(buildProp), courseGroup);
    buildFieldMeshes(c, courseGroup, () => simTime);
    scene.add(courseGroup);
    prepararSombras(cx, cz, ext);
    hornearAO(c);   // 09b: AO horneada del campo, una vez por hoyo
    prepararReflejo(c, aguaMallas, theme.env === 'ocean' ? oceanY : -999);   // 07b: reflejo planar del agua

    if (!aimMesh) {
      aimMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1), new THREE.MeshBasicMaterial({ map: makeTex('aim'), transparent: true, depthWrite: false, opacity: 0.9 }));
      aimMesh.rotation.order = 'YXZ'; aimMesh.visible = false; scene.add(aimMesh);
      // puntos de la guía: cada uno lleva su propia opacidad (atributo aAlpha), del 85 % al primero hasta casi 0 al último
      const gm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false });
      gm.onBeforeCompile = (sh) => {
        sh.vertexShader = 'attribute float aAlpha;\nvarying float vAlpha;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAlpha = aAlpha;');
        sh.fragmentShader = 'varying float vAlpha;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  gl_FragColor.a *= vAlpha;');
      };
      const gg = new THREE.SphereGeometry(0.03, 8, 6);
      gg.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(new Float32Array(40).fill(1), 1));
      guideMesh = new THREE.InstancedMesh(gg, gm, 40);
      guideMesh.count = 0; guideMesh.frustumCulled = false; guideMesh.renderOrder = 6; scene.add(guideMesh);
      dashRing = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ map: makeTex('dash'), transparent: true, depthWrite: false })); dashRing.rotation.x = -Math.PI / 2; scene.add(dashRing);
    }
    rebuildPlayer();
    resetBall();
    aim.angle = Math.atan2(c.start.dir[0], c.start.dir[1]);
    aim.power = 0.5; aim.dirty = true;
    cam.yaw = aim.angle + Math.PI; cam.pitch = 0.5; cam.dist = 4.4; cam.free = false; cam.mode = 'follow';
    cam.target.set(ball.x, ball.y, ball.z);
    trail.reset();
    Snd.entrarHoyo(c);   // ambiente, reverb y sonidos con posición del bioma
  }
  function rebuildPlayer(cos, tagName) {
    if (player) disposeBallModel(player);
    player = makeBallModel(cos || myCos(), R); ponerSombraFalsa(player); ponerAplastado(player); scene.add(player.root);
    if (tagName) { const tag = nameTag(tagName, '#b2ff59'); tag.position.y = 2.6; player.root.add(tag); }
    trail.style = cos && cos.trail ? cos.trail : save.eq.trail;
  }
  function resetBall() {
    ball.x = course.start.x; ball.z = course.start.z; ball.y = course.start.y + R;
    ball.vx = ball.vy = ball.vz = 0; ball.moving = false; ball.air = false; ball.teleCd = 0; ball.jumpCell = null; ball.movingTime = 0; ball.inHole = false; ball.ridePlat = null; ball.onPlat = null; ball.respawning = false; respTok++; ball.escaped = false; ball.vyr = 0; ball.loop = null;
    ball.safe = { x: ball.x, y: ball.y, z: ball.z };
    if (player) { player.root.position.set(ball.x, ball.y, ball.z); player.root.scale.setScalar(R); player.root.visible = true; }
    aim.dirty = true;
  }


  // ================================================================ modelos de las criaturas y máquinas
  // Superficie curva del looping en coordenadas locales (x = hacia delante, y = arriba, z = de lado).
  // modo 'suelo': cilindro de radio r0 entre los lados z0 y z1 · modo 'lado': corona entre los radios r0 y r1 en el lado z0
  // zc(t): desplazamiento lateral del carril en el ángulo t (la pista entra por un lado y sale por el otro)
  function loopGeom(modo, cy, r0, r1, z0, z1, t0, t1, n, zc) {
    const P = [], N = [], U = [], I = [];
    for (let k = 0; k <= n; k++) {
      const t = t0 + (t1 - t0) * k / n, sx = Math.sin(t), cyy = -Math.cos(t), d = zc ? zc(t) : 0;
      if (modo === 'suelo') {
        for (const z of [z0, z1]) { P.push(sx * r0, cy + cyy * r0, z + d); N.push(-sx, -cyy, 0); U.push(z - z0, t * r0); }
      } else {
        for (const r of [r0, r1]) { P.push(sx * r, cy + cyy * r, z0 + d); N.push(0, 0, Math.sign(z0) || 1); U.push(sx * r, cy + cyy * r); }
      }
      if (k < n) { const a = k * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    return track(g);
  }
  function buildCritter(cr, look) {
    const grp = new THREE.Group(), o = { cr, grp };
    const add = (parent, ge, m, x, y, z, rx, ry, rz, sx, sy, sz) => { const q = new THREE.Mesh(ge, m); q.position.set(x || 0, y || 0, z || 0); q.rotation.set(rx || 0, ry || 0, rz || 0); if (sx) q.scale.set(sx, sy || sx, sz || sx); q.castShadow = true; parent.add(q); return q; };
    grp.position.set(cr.x, cr.y, cr.z);
    if (cr.kind === 'snail') {
      // cuerpo alargado en su eje de marcha (x local) y concha en espiral encima
      const body = new THREE.Group(); grp.add(body); o.body = body;
      if (cr.axis === 'z') body.rotation.y = -Math.PI / 2;
      const piel = stdMat('#c5e1a5', { roughness: 0.55 }), concha = stdMat('#a1663a', { roughness: 0.6 }), raya = stdMat('#6d3f1f', { roughness: 0.7 });
      add(body, geo('sphere', 0.15), piel, 0, 0.07, 0, 0, 0, 0, 2.2, 0.55, 0.8);
      add(body, geo('sphere', 0.21), concha, -0.03, 0.27, 0, 0, 0, 0, 0.75, 1, 0.95);
      add(body, geo('torus', 0.12, 0.035), raya, -0.03, 0.29, 0.13); add(body, geo('torus', 0.06, 0.03), raya, -0.03, 0.31, 0.17);
      add(body, geo('torus', 0.12, 0.035), raya, -0.03, 0.29, -0.13); add(body, geo('torus', 0.06, 0.03), raya, -0.03, 0.31, -0.17);
      for (const s of [-1, 1]) {
        add(body, geo('cyl', 0.012, 0.016, 0.16), piel, 0.27, 0.2, s * 0.05, s * 0.25, 0, -0.3);
        add(body, geo('sphere', 0.035), stdMat('#ffffff', { roughness: 0.3 }), 0.31, 0.28, s * 0.07);
        add(body, geo('sphere', 0.018), stdMat('#111111'), 0.335, 0.285, s * 0.075);
      }
    } else if (cr.kind === 'pendulum') {
      // arco de madera a los lados del camino y el mazo colgando del centro
      const madera = physMat('#8d6e63', Object.assign({ map: makeTex('wood') }, MADERA)), metal = stdMat('#90a4ae', { metalness: 0.7, roughness: 0.35 });
      const py = cr.L + 0.18, side = (v) => cr.axis === 'x' ? [v, 0] : [0, v];
      for (const s of [-1, 1]) { const [px, pz] = side(s * (cr.half + 0.03)); add(grp, geo('box', 0.09, py + 0.12, 0.09), madera, px, (py + 0.12) / 2, pz); }
      add(grp, geo('box', cr.axis === 'x' ? cr.half * 2 + 0.2 : 0.11, 0.11, cr.axis === 'z' ? cr.half * 2 + 0.2 : 0.11), madera, 0, py + 0.06, 0);
      const arm = new THREE.Group(); arm.position.y = py; grp.add(arm); o.arm = arm;
      add(arm, geo('cyl', 0.025, 0.025, cr.L), metal, 0, -cr.L / 2, 0);
      // cabeza del mazo: un tambor rojo con caras metálicas, tumbado a lo largo del camino
      const head = new THREE.Group(); head.position.y = -cr.L; arm.add(head);
      const rx = cr.axis === 'x' ? Math.PI / 2 : 0, rz = cr.axis === 'z' ? Math.PI / 2 : 0;
      add(head, geo('cyl', 0.17, 0.17, 0.3, 20), stdMat('#e53935', { roughness: 0.45 }), 0, 0, 0, rx, 0, rz);
      add(head, geo('cyl', 0.18, 0.18, 0.04, 20), metal, cr.axis === 'z' ? 0.15 : 0, 0, cr.axis === 'x' ? 0.15 : 0, rx, 0, rz);
      add(head, geo('cyl', 0.18, 0.18, 0.04, 20), metal, cr.axis === 'z' ? -0.15 : 0, 0, cr.axis === 'x' ? -0.15 : 0, rx, 0, rz);
    } else if (cr.kind === 'loop') {
      // looping: el camino sube, da la vuelta y vuelve a bajar. El suelo es el del hoyo (misma textura y color)
      // y lleva las paredes del recorrido a los lados y por fuera.
      const th = look.theme, LL = loopLane(cr), W = LL.lane, rr = cr.r + R, cy = R + cr.r, T = 0.04, H = 0.13, t0 = 0.05, t1 = Math.PI * 2 - 0.05;
      const zc = (t) => loopLaneC(cr, t / (2 * Math.PI));
      const suelo = track(new THREE.MeshStandardMaterial({ map: makeTex('grass'), color: new THREE.Color(th.floor), roughness: 0.95, side: THREE.DoubleSide }));
      const pared = track(new THREE.MeshStandardMaterial({ map: makeTex(look.wallTex === 'neon' ? 'fine' : look.wallTex), color: new THREE.Color(th.wall), roughness: 0.8, side: THREE.DoubleSide }));
      const borde = track(new THREE.MeshStandardMaterial({ color: new THREE.Color(th.wall).lerp(new THREE.Color('#ffffff'), 0.25), roughness: 0.7, side: THREE.DoubleSide }));
      const loc = new THREE.Group(); loc.rotation.y = -Math.atan2(cr.fz, cr.fx); grp.add(loc);
      const m = (g, mat) => { const q = new THREE.Mesh(g, mat); q.castShadow = true; q.receiveShadow = true; loc.add(q); return q; };
      m(loopGeom('suelo', cy, rr, 0, -W / 2, W / 2, t0, t1, 96, zc), suelo);                       // pista (por dentro)
      m(loopGeom('suelo', cy, rr + T, 0, -W / 2 - 0.07, W / 2 + 0.07, t0, t1, 96, zc), pared);      // por fuera
      for (const s of [-1, 1]) {
        m(loopGeom('lado', cy, rr - H, rr + T, s * (W / 2 + 0.07), 0, t0, t1, 96, zc), pared);     // paredes de los lados
        m(loopGeom('suelo', cy, rr - H, 0, s * (W / 2), s * (W / 2 + 0.07), t0, t1, 96, zc), borde); // canto de arriba de la pared
      }
    } else if (cr.kind === 'windmill') {
      // torre con túnel, tejado cónico y aspas delante (giran alrededor del eje del camino)
      const pared = stdMat('#fff3e0', { roughness: 0.85 }), tejado = stdMat('#c62828', { roughness: 0.6 }), madera = physMat('#795548', MADERA);
      const alongX = cr.fx !== 0, H = 0.8, side = (cr.half - cr.tw);
      for (const s of [-1, 1]) {
        const c0 = s * (cr.tw + side / 2);
        add(grp, geo('box', alongX ? cr.half * 2 : side, H, alongX ? side : cr.half * 2), pared, alongX ? 0 : c0, H / 2, alongX ? c0 : 0);
      }
      add(grp, geo('box', alongX ? cr.half * 2 : cr.tw * 2, H - 0.38, alongX ? cr.tw * 2 : cr.half * 2), pared, 0, 0.38 + (H - 0.38) / 2, 0);
      add(grp, geo('cyl', 0.02, 0.72, 0.55, 4), tejado, 0, H + 0.27, 0, 0, Math.PI / 4, 0);
      add(grp, geo('box', alongX ? 0.02 : 0.24, 0.24, alongX ? 0.24 : 0.02), stdMat('#5d4037'), -cr.fx * (cr.half + 0.01), 0.62, -cr.fz * (cr.half + 0.01));
      const rot = new THREE.Group(); rot.position.set(-cr.fx * (cr.half + 0.07), cr.hub, -cr.fz * (cr.half + 0.07)); grp.add(rot); o.rot = rot;
      if (alongX) rot.rotation.y = Math.PI / 2;   // así las aspas giran en el plano que corta el camino
      add(rot, geo('cyl', 0.07, 0.07, 0.08, 12), madera, 0, 0, 0, Math.PI / 2);
      for (let k = 0; k < 4; k++) {
        const b = new THREE.Group(); b.rotation.z = k * Math.PI / 2; rot.add(b);
        add(b, geo('box', 0.05, cr.blade, 0.03), madera, 0, -cr.blade / 2, 0);
        add(b, geo('box', 0.2, cr.blade * 0.72, 0.015), stdMat('#fafafa', { roughness: 0.9 }), 0.11, -cr.blade * 0.58, 0);
      }
    }
    return o;
  }
  function updateCritters(t) {
    for (const o of dyn.critters) {
      const cr = o.cr;
      if (cr.kind === 'snail') {
        const p = snailPos(cr, t); o.grp.position.x = p.x; o.grp.position.z = p.z;
        const v = cr.axis === 'x' ? p.vx : p.vz; if (Math.abs(v) > 0.01) o.body.scale.x = v > 0 ? 1 : -1;     // mira hacia donde va
        o.body.position.y = Math.abs(Math.sin(t * 6)) * 0.008;
      } else if (cr.kind === 'pendulum') {
        const th = pendAngle(cr, t); if (cr.axis === 'x') o.arm.rotation.z = th; else o.arm.rotation.x = -th;
      } else if (cr.kind === 'windmill') o.rot.rotation.z = millAngle(cr, t);
    }
  }
