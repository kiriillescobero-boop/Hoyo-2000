// ===================== HOYO 2000 — progresión de mundos v2 (progression.js del paquete hoyo2000-progresion-v2) =====================
/* =====================================================================
 * Hoyo 2000 · Progresión de mundos v2
 * ---------------------------------------------------------------------
 * Sustituye la carrera de generateHole(n) por una progresión con:
 *   - una mecánica insignia por mundo (física, obstáculos y tema propios),
 *   - una curva de dificultad objetivo por hoyo (estreno, presentación,
 *     mezcla, combinación, maestría, minijefe cada 9 hoyos, jefe al final),
 *   - selección del mejor intento entre K semillas, con restricciones
 *     (la mecánica insignia tiene que aparecer, sin clones seguidos...).
 *
 * Usa el generador actual sin tocarlo por dentro: G, THEMES,
 * generateCourse, hashSeed, mulberry32, addWindmill, ckey, campoOf,
 * campoName. El reto diario y los hoyos de la comunidad no cambian.
 *
 * Navegador: pégalo en el mismo <script> que el generador, justo después
 * de la línea de module.exports del generador, y activa la carrera v2
 * con el bloque "INTEGRACIÓN" del final del documento.
 * Node:      const PROG = require('./progression.js')(require('./generator.js'));
 * ===================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.PROG = factory({ G, THEMES, generateCourse, hashSeed, mulberry32, addWindmill, ckey, campoOf, campoName });
})(typeof globalThis !== 'undefined' ? globalThis : this, function (gen) {
  'use strict';
  const { G, THEMES, generateCourse, hashSeed, mulberry32, addWindmill, ckey, campoOf, campoName } = gen;
  // VERSION 3: curva con subida clara de campo en campo (ver CURVE). Las semillas siguen siendo las de la
  // versión 2 (SEMILLA), así los hoyos cuyo objetivo apenas cambia siguen siendo los mismos.
  const VERSION = 3, SEMILLA = 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* -------------------------------------------------------------------
   * 1. Familias de mecánicas
   *    keys     -> claves de worldFeatures que entiende generateCourse
   *    post     -> mecánica nueva que se aplica después de generar
   *    critters -> rizo / molino / péndulo que puede colocar
   *    partner  -> familia de apoyo en la presentación, para que la mecánica
   *                nueva no sea el único obstáculo posible (evita, por ejemplo,
   *                hoyos con 10 portales)
   * ----------------------------------------------------------------- */
  const FAMILIES = {
    rebotes:   { keys: ['bumper', 'crate', 'block'] },
    rampas:    { keys: ['ramp', 'drop', 'jump'] },
    moviles:   { keys: ['mover', 'spinner'], critters: ['windmill', 'loop'] },
    tuneles:   { keys: ['tube', 'tele'], partner: 'rebotes' },
    arena:     { keys: ['sand'] },
    agua:      { keys: ['water', 'bridge', 'pit'] },
    hielo:     { keys: ['ice'] },
    precision: { keys: ['w2', 'w1'] },
    cinta:     { keys: ['boost'], post: 'belt' },
    cascadas:  { keys: ['ramp', 'drop', 'aerial', 'tower', 'cascade', 'traps'] },
    barro:     { keys: [], post: 'mud', critters: ['pendulum'], partner: 'rampas' },
    aereo:     { keys: ['aerial', 'jump', 'longjump', 'spring', 'plat'] },
    viento:    { keys: ['wind'] },
    aspas:     { keys: ['spinner', 'spinner4'], critters: ['pendulum', 'loop'] },
    tempanos:  { keys: ['ice', 'water', 'aerial', 'plat'] },
    giro:      { keys: ['aerial', 'jump', 'longjump', 'turnjump'] },
    rastrillo: { keys: ['door', 'mover'] },
    iman:      { keys: [], post: 'magnet', partner: 'rampas' },
    lunar:     { keys: ['aerial', 'jump', 'spring', 'longjump'] },
    pozo:      { keys: ['spinner', 'tube'], post: 'well', partner: 'rebotes' },
  };

  /* -------------------------------------------------------------------
   * 2. Los 20 mundos. theme = índice en THEMES (se mantiene el orden
   *    actual para no romper nombres ni miniaturas). phys se aplica en el
   *    paso de física con setPhysicsFor(hoyo).
   *      g      gravedad (por defecto 9,8)
   *      fric   multiplicador de la tabla de fricción Qt
   *      wallE  multiplicador del rebote en muros (0,74)
   *      surf   fricción concreta por tipo de casilla
   * ----------------------------------------------------------------- */
  const WORLDS = [
    { theme: 0,  sig: 'rebotes',   name: 'Rebotes y carambolas' },
    { theme: 1,  sig: 'rampas',    name: 'Rampas y desniveles' },
    { theme: 2,  sig: 'moviles',   name: 'Molinos y obstáculos móviles' },
    { theme: 3,  sig: 'tuneles',   name: 'Troncos huecos y portales' },
    { theme: 4,  sig: 'arena',     name: 'Dunas y búnkeres',          phys: { surf: { sand: 8.5 } } },
    { theme: 5,  sig: 'agua',      name: 'Agua, puentes y fosos' },
    { theme: 6,  sig: 'hielo',     name: 'Hielo',                     phys: { fric: 0.85, wallE: 1.08 } },
    { theme: 7,  sig: 'precision', name: 'Calles estrechas' },
    { theme: 8,  sig: 'cinta',     name: 'Cintas transportadoras' },
    { theme: 9,  sig: 'cascadas',  name: 'Cascadas y lava' },
    { theme: 10, sig: 'barro',     name: 'Barro y troncos',           phys: { surf: { mud: 10 } } },
    { theme: 11, sig: 'aereo',     name: 'Saltos en la oscuridad' },
    { theme: 12, sig: 'viento',    name: 'Corrientes',                phys: { fric: 1.12 } },
    { theme: 13, sig: 'aspas',     name: 'Aspas y lianas' },
    { theme: 14, sig: 'tempanos',  name: 'Témpanos a la deriva',      phys: { fric: 0.8 } },
    { theme: 15, sig: 'giro',      name: 'Saltos con giro' },
    { theme: 16, sig: 'rastrillo', name: 'Puertas y rastrillos' },
    { theme: 17, sig: 'iman',      name: 'Imanes' },
    { theme: 18, sig: 'lunar',     name: 'Gravedad baja',             phys: { g: 5.0 } },
    { theme: 19, sig: 'pozo',      name: 'Agujeros negros',           phys: { g: 6.5 } },
  ];

  const PHYS_DEFAULT = { g: 9.8, fric: 1, wallE: 1, surf: {} };
  function physFor(w) {
    const p = Object.assign({}, PHYS_DEFAULT, (WORLDS[w - 1] || {}).phys || {});
    p.surf = Object.assign({}, PHYS_DEFAULT.surf, p.surf || {});
    p.slope = p.g * 0.72;            // 7,056 / 9,8: aceleración en pendiente de una esfera que rueda (5/7)
    p.jump = Math.sqrt(p.g / 9.8);   // la rampa y el muelle alcanzan la misma altura con otra gravedad
    return p;
  }

  /* -------------------------------------------------------------------
   * 3. Posición dentro del mundo y papel de cada hoyo
   *    135 hoyos = 15 campos de 9.
   *      hoyo 1 del mundo ............ estreno   (mecánica nueva sola)
   *      campo 1 ..................... presentación
   *      campos 2-3 .................. mezcla    (nueva + una anterior)
   *      campos 4-12 ................. combinación (nueva + todo lo anterior)
   *      campos 13-15 ................ maestría
   *      hoyo 9 de cada campo ........ minijefe
   *      hoyo 135 .................... jefe del mundo
   * ----------------------------------------------------------------- */
  function slotOf(n) {
    const w = Math.floor((n - 1) / G.PER_WORLD) + 1;
    const k = (n - 1) % G.PER_WORLD;
    const c = Math.floor(k / G.PER_CAMPO) + 1;
    const j = (k % G.PER_CAMPO) + 1;
    let role;
    if (k === 0) role = 'estreno';
    else if (k === G.PER_WORLD - 1) role = 'jefe';
    else if (j === G.PER_CAMPO) role = 'minijefe';
    else if (c === 1) role = 'presentacion';
    else if (c <= 3) role = 'mezcla';
    else if (c <= 12) role = 'combinacion';
    else role = 'maestria';
    return { n, w, k, c, j, role };
  }

  /* -------------------------------------------------------------------
   * 4. Curva objetivo, en golpes mínimos esperados
   *    T = base(mundo) + rampa por campos + diente de sierra en el campo
   *    base sube STEP por mundo y la rampa interna ACT (v3) es mucho mayor
   *    que STEP: cada campo es claramente más difícil que el anterior y al
   *    empezar mundo la dificultad baja un poco antes de volver a subir.
   * ----------------------------------------------------------------- */
  // v3: dentro de cada mundo la dificultad sube de forma clara de un campo al siguiente (≈ +0,12 golpes por campo,
  // +1,7 del campo 1 al 15) y, de media, los hoyos piden medio golpe más que en la v2. Al empezar un mundo nuevo la
  // dificultad vuelve a bajar un poco (diente de sierra por mundos): lo que se nota es el paso de campo a campo.
  const CURVE = {
    base0: 2.37,
    step: 0.25,
    act: 1.7,
    saw: [0, -0.12, 0.04, 0.10, -0.06, 0.14, 0.04, 0.18, 0.45],
    estreno: 0.45,   // hoyo escaparate: por encima de la media del mundo anterior, por debajo de su jefe
    jefe: 1.1,
  };
  function target(n) {
    const s = slotOf(n);
    const base = CURVE.base0 + CURVE.step * (s.w - 1);
    if (s.role === 'estreno') return base + CURVE.estreno;
    if (s.role === 'jefe') return base + CURVE.act + CURVE.jefe;
    return base + CURVE.act * (s.c - 1) / 14 + CURVE.saw[s.j - 1];
  }

  /* -------------------------------------------------------------------
   * 5. Predicción de golpes mínimos a partir de la estructura del hoyo.
   *    Ajustada por mínimos cuadrados sobre los 2.694 hoyos actuales con
   *    HOLE_MIN conocido: R² = 0,61, el 92 % acierta con ±1 golpe.
   *    Los términos de las mecánicas nuevas son estimaciones: sustitúyelos
   *    por el solver cuando lo pases (ver build-progression.js --solver).
   * ----------------------------------------------------------------- */
  const PRED = {
    b0: 1.5705, segs: 0.195, len: 0.0572, width: -0.4595, narrow: 0.0074, solid: 0.0092, floor: 0.057,
    hazard: 0.0798, lvl: 0.0436, teles: -0.4269, movers: 0.251, aerial: 0.3931, slopes: -0.0017,
    belt: 0.08, mud: 0.15, magnet: 0.2, well: 0.3,
  };
  function holeStats(h) {
    let len = 0, wsum = 0, narrow = 0;
    for (const s of h.segs) { len += s.len; wsum += s.w * s.len; if (s.w <= 2) narrow += s.len; }
    let slopes = 0, belt = 0, mud = 0;
    for (const c of h.cells.values()) {
      if (c.h0 !== c.h1) slopes++;
      if (c.type === 'belt') belt++;
      else if (c.type === 'mud') mud++;
    }
    const movers = h.blocks.filter(b => b.mover || b.door).length + h.spinners.length + h.plats.length + (h.critters || []).length;
    return {
      segs: h.segs.length, len, width: wsum / Math.max(1, len), narrow, solid: h.stats.solid, floor: h.stats.floor,
      hazard: h.stats.hazard, lvl: h.stats.levelChanges, teles: Math.min(3, h.teles.length), movers, aerial: h.aerial ? 1 : 0, slopes,
      belt: belt / 3, mud: mud / 3, magnet: (h.magnets || []).length, well: (h.wells || []).length,
    };
  }
  function predictMin(h) {
    const st = holeStats(h);
    let p = PRED.b0;
    for (const k in st) if (PRED[k] !== undefined) p += PRED[k] * st[k];
    return Math.max(1, p);
  }

  /* -------------------------------------------------------------------
   * 6. Qué mecánicas hay en un hoyo (para comprobar restricciones)
   * ----------------------------------------------------------------- */
  function familiesIn(h) {
    const f = new Set(), types = new Set();
    let slope = false;
    for (const c of h.cells.values()) { types.add(c.type); if (c.h0 !== c.h1) slope = true; }
    const crit = h.critters || [];
    const lcs = h.segs.map(s => s.lc).filter(Boolean);
    if (h.bumpers.length || h.blocks.some(b => b.kind === 'crate' || (!b.kind && !b.mover))) f.add('rebotes');
    if (slope || types.has('jump') || h.stats.levelChanges > 0) f.add('rampas');
    if (h.blocks.some(b => b.mover) || h.spinners.length || crit.some(c => c.kind === 'windmill' || c.kind === 'loop')) f.add('moviles');
    if (h.teles.length) f.add('tuneles');
    if (types.has('sand')) f.add('arena');
    if (types.has('water') || types.has('bridge') || types.has('pit')) f.add('agua');
    if (types.has('ice')) f.add('hielo');
    if (h.segs.some(s => s.w === 1)) f.add('precision');
    if (types.has('belt')) f.add('cinta');
    if (types.has('traps') || lcs.some(l => l.kind === 'cascade' || l.kind === 'ramp2')) f.add('cascadas');
    if (types.has('mud') || crit.some(c => c.kind === 'pendulum')) f.add('barro');
    if (h.aerial || types.has('spring') || h.plats.length) f.add('aereo');
    if (types.has('wind')) f.add('viento');
    if (h.spinners.some(s => s.arms === 4) || crit.some(c => c.kind === 'pendulum')) f.add('aspas');
    if (types.has('ice') && (types.has('water') || h.plats.length)) f.add('tempanos');
    if (lcs.some(l => l.turnJ)) f.add('giro');
    if (h.blocks.some(b => b.door)) f.add('rastrillo');
    if ((h.magnets || []).length) f.add('iman');
    if (h.aerial || types.has('spring')) f.add('lunar');
    if ((h.wells || []).length) f.add('pozo');
    return f;
  }

  /* -------------------------------------------------------------------
   * 7. Mecánicas permitidas según el papel del hoyo
   * ----------------------------------------------------------------- */
  function unlockedFamilies(w) { return WORLDS.slice(0, w).map(x => x.sig); }

  function activeFamilies(s) {
    const sig = WORLDS[s.w - 1].sig;
    const prev = unlockedFamilies(s.w - 1);
    if (s.role === 'estreno' || s.role === 'presentacion' || !prev.length) {
      const partner = FAMILIES[sig].partner;
      return partner && prev.indexOf(partner) >= 0 ? [sig, partner] : [sig];
    }
    if (s.role === 'mezcla') return [sig, prev[(s.c * 7 + s.j * 3) % prev.length]];
    return [sig].concat(prev);
  }

  function featuresFor(s) {
    const flags = {};
    for (const fam of activeFamilies(s)) for (const k of FAMILIES[fam].keys) flags[k] = true;
    // Mundos 8+: las calles estrechas ya forman parte del repertorio general.
    if (s.w >= 8 && s.role !== 'estreno' && s.role !== 'presentacion') { flags.w2 = true; flags.w1 = true; }
    return flags;
  }

  /* -------------------------------------------------------------------
   * 8. Colocar rizos, molinos y péndulos (versión con parámetros de
   *    addCritters: mismos datos que espera el render y la física)
   * ----------------------------------------------------------------- */
  function critterSlots(h) {
    const out = [];
    for (const seg of h.segs) {
      if (seg.bridge || seg.len < 5) continue;
      for (let r = 2; r <= seg.len - 3; r++) {
        if (seg.lc && r >= seg.lc.k - 1 && r <= seg.lc.k + (seg.lc.S || 1) + 1) continue;
        const at = (row, off) => h.cells.get(ckey(seg.start[0] + seg.dir[0] * row + seg.perp[0] * off, seg.start[1] + seg.dir[1] * row + seg.perp[1] * off));
        const cells = seg.offs.map(o => at(r, o));
        const flat = c => c && c.type === 'grass' && c.h0 === c.h1 && c.h0 === cells[0].h0;
        if (!cells.every(flat)) continue;
        const mid = (seg.offs[0] + seg.offs[seg.offs.length - 1]) / 2;
        const llano = seg.offs.every(o => flat(at(r - 1, o)) && flat(at(r + 1, o)));
        out.push({ seg, r, mid, w: seg.offs.length, llano, y: cells[0].h0,
          x: seg.start[0] + seg.dir[0] * r + seg.perp[0] * mid + 0.5,
          z: seg.start[1] + seg.dir[1] * r + seg.perp[1] * mid + 0.5 });
      }
    }
    return out;
  }

  function busyPoints(h) {
    const pts = [h.start, h.hole].concat(h.bumpers, h.spinners,
      h.blocks.map(b => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 })),
      (h.teles || []).reduce((a, t) => a.concat([t.in, t.out]), []),
      (h.plats || []).map(p => ({ x: (p.x0 + p.x1) / 2, z: (p.z0 + p.z1) / 2 })));
    return pts.filter(Boolean);
  }

  function placeCritters(h, kinds, count, rng) {
    h.critters = h.critters || [];
    if (!kinds.length || count <= 0) return 0;
    const slots = critterSlots(h);
    for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = slots[i]; slots[i] = slots[j]; slots[j] = t; }
    const busy = busyPoints(h);
    let placed = 0;
    for (const t of slots) {
      if (placed >= count) break;
      if (busy.some(p => Math.hypot(p.x - t.x, p.z - t.z) < 2.2)) continue;
      const kind = kinds[Math.floor(rng() * kinds.length)];
      const seg = t.seg, axis = seg.dir[0] !== 0 ? 'z' : 'x';
      if (kind === 'loop') {
        if (!t.llano || t.w > 3) continue;
        h.critters.push({ kind, x: t.x, z: t.z, y: t.y, fx: seg.dir[0], fz: seg.dir[1], r: 0.85, W: t.w });
      } else if (kind === 'pendulum') {
        if (t.w > 3) continue;
        h.critters.push({ kind, x: t.x, z: t.z, y: t.y, axis, half: t.w / 2, L: 1.2,
          amp: Math.asin(Math.min(0.95, (t.w / 2 - 0.12) / 1.2)), speed: 1.6 + 0.8 * rng(), phase: 6.283 * rng() });
      } else {
        const o = Math.round(t.mid);
        addWindmill(h, {
          x: seg.start[0] + seg.dir[0] * t.r + seg.perp[0] * o + 0.5,
          z: seg.start[1] + seg.dir[1] * t.r + seg.perp[1] * o + 0.5,
          y: t.y, fx: seg.dir[0], fz: seg.dir[1], speed: 1.1 + 0.6 * rng(), phase: 6.283 * rng(),
        });
      }
      busy.push(t);
      placed++;
    }
    return placed;
  }

  /* -------------------------------------------------------------------
   * 9. Mecánicas nuevas aplicadas sobre filas llanas de césped
   *    belt   cinta transportadora (casilla 'belt' con bdir)
   *    mud    barro (casilla 'mud')
   *    magnet imán en el borde de la calle  -> h.magnets
   *    well   agujero negro en calle ancha  -> h.wells
   * ----------------------------------------------------------------- */
  function freeRows(h, minWidth) {
    const rows = [];
    const busy = busyPoints(h).concat(h.critters || []);
    for (const seg of h.segs) {
      if (seg.bridge || seg.w < (minWidth || 1)) continue;
      for (let r = 1; r <= seg.len - 2; r++) {
        if (seg.lc && r >= seg.lc.k - 1 && r <= seg.lc.k + (seg.lc.S || 1) + 1) continue;
        const cells = seg.offs.map(o => h.cells.get(ckey(seg.start[0] + seg.dir[0] * r + seg.perp[0] * o, seg.start[1] + seg.dir[1] * r + seg.perp[1] * o)));
        if (!cells.every(c => c && c.type === 'grass' && c.h0 === c.h1)) continue;
        const cx = cells.reduce((a, c) => a + c.i + 0.5, 0) / cells.length, cz = cells.reduce((a, c) => a + c.j + 0.5, 0) / cells.length;
        if (busy.some(p => Math.hypot(p.x - cx, p.z - cz) < 1.8)) continue;
        rows.push({ seg, r, cells, cx, cz, y: cells[0].h0 });
      }
    }
    return rows;
  }

  function pickRows(rows, count, rng, gap) {
    const out = [];
    for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = rows[i]; rows[i] = rows[j]; rows[j] = t; }
    for (const r of rows) {
      if (out.length >= count) break;
      if (out.some(o => Math.hypot(o.cx - r.cx, o.cz - r.cz) < (gap || 2.5))) continue;
      out.push(r);
    }
    return out;
  }

  function applyPost(h, kind, count, rng, role) {
    if (count <= 0) return 0;
    if (kind === 'belt' || kind === 'mud') {
      const rows = pickRows(freeRows(h, 1), count, rng, kind === 'mud' ? 2 : 3);
      for (const row of rows) {
        // Las cintas van a favor al presentarse; después, un 35 % en contra.
        const against = kind === 'belt' && role !== 'estreno' && role !== 'presentacion' && rng() < 0.35;
        for (const c of row.cells) {
          c.type = kind;
          if (kind === 'belt') c.bdir = against ? [-row.seg.dir[0], -row.seg.dir[1]] : row.seg.dir.slice();
        }
        // El barro suele ocupar dos filas seguidas.
        if (kind === 'mud' && rng() < 0.5) {
          for (const o of row.seg.offs) {
            const c = h.cells.get(ckey(row.seg.start[0] + row.seg.dir[0] * (row.r + 1) + row.seg.perp[0] * o, row.seg.start[1] + row.seg.dir[1] * (row.r + 1) + row.seg.perp[1] * o));
            if (c && c.type === 'grass' && c.h0 === c.h1) c.type = 'mud';
          }
        }
      }
      return rows.length;
    }
    if (kind === 'magnet') {
      h.magnets = h.magnets || [];
      const rows = pickRows(freeRows(h, 2), count, rng, 3);
      for (const row of rows) {
        const side = rng() < 0.5 ? row.seg.offs[0] : row.seg.offs[row.seg.offs.length - 1];
        const s = side < 0 ? -1 : 1;
        h.magnets.push({
          x: row.cx + row.seg.perp[0] * (Math.abs(side) + 0.45) * s, z: row.cz + row.seg.perp[1] * (Math.abs(side) + 0.45) * s,
          y: row.y, r: 1.6, k: 2.2 + 0.8 * rng(), period: 2.4 + rng() * 1.2, phase: 6.283 * rng(),
        });
      }
      return rows.length;
    }
    if (kind === 'well') {
      h.wells = h.wells || [];
      const rows = pickRows(freeRows(h, 3), count, rng, 4);
      for (const row of rows) h.wells.push({ x: row.cx, z: row.cz, y: row.y, r: 1.8, k: 3.0 + rng(), core: 0.16 });
      return rows.length;
    }
    return 0;
  }

  /* -------------------------------------------------------------------
   * 10. Construir un candidato (hoyo n, intento k): determinista
   * ----------------------------------------------------------------- */
  // Relación media entre d y golpes previstos medida con el propio
  // generador (build-progression.js --calibrate). d0 = (T - a) / b.
  const CAL = { a: 1.02, b: 4.91 };
  // 32 desplazamientos de d: primero cerca del valor calibrado, luego más lejos.
  const JIT = [0, 0.05, -0.05, 0.1, -0.1, 0.15, -0.15, 0.2, -0.2, 0.25, 0.3, -0.25, 0.35, 0.4, -0.3, 0.45,
    0.5, 0.02, -0.02, 0.07, -0.07, 0.12, -0.12, 0.17, -0.17, 0.22, 0.27, -0.27, 0.32, 0.37, 0.42, 0.55];

  function dFor(n, k) {
    const T = target(n);
    return clamp((T - CAL.a) / CAL.b + JIT[k % JIT.length] + 0.03 * Math.floor(k / JIT.length), 0.02, 1.35);
  }

  const TIGHTEN = { maestria: 1.15, minijefe: 1.2, jefe: 1.3 };
  function tighten(h, f) {
    if (f === 1) return;
    for (const b of h.blocks) { if (b.mover) b.mover.speed *= f; if (b.door) b.door.speed *= f; }
    for (const sp of h.spinners) sp.speed *= f;
    for (const p of h.plats) p.speed *= f;
    for (const c of h.critters || []) if (c.speed) c.speed *= f;
    for (const m of h.magnets || []) m.period /= f;
  }

  function postCount(role, rng) {
    if (role === 'estreno') return 2;
    if (role === 'presentacion') return 2 + (rng() < 0.4 ? 1 : 0);
    if (role === 'jefe') return 3;
    if (role === 'minijefe' || role === 'maestria') return 2;
    return 1 + (rng() < 0.5 ? 1 : 0);
  }

  function buildCandidate(n, k) {
    const s = slotOf(n), W = WORLDS[s.w - 1];
    const fams = activeFamilies(s);
    const h = generateCourse({
      seed: hashSeed(7919 * n + 104729 * (k + 1) + 13 + 1000003 * SEMILLA),
      n, world: s.w, d: dFor(n, k),
      features: featuresFor(s),
      theme: THEMES[W.theme], themeIndex: W.theme,
    });
    const rng = mulberry32(hashSeed(131 * n + 977 * k + 5));

    // Rizos, molinos y péndulos: obligatorios si son la insignia del mundo.
    h.critters = [];
    const kinds = [];
    for (const f of fams) for (const c of (FAMILIES[f].critters || [])) if (kinds.indexOf(c) < 0) kinds.push(c);
    const sigCrit = (FAMILIES[W.sig].critters || []).length > 0;
    let nCrit = 0;
    if (kinds.length) {
      if (s.role === 'jefe') nCrit = 2;
      else if (sigCrit && (s.role === 'estreno' || s.role === 'presentacion' || s.role === 'minijefe')) nCrit = 1;
      else if (rng() < (sigCrit ? 0.45 : 0.15)) nCrit = 1;
    }
    placeCritters(h, kinds, nCrit, rng);

    // Mecánicas nuevas (cinta, barro, imán, agujero negro).
    for (const f of fams) {
      const post = FAMILIES[f].post;
      if (!post) continue;
      const isSig = f === W.sig;
      applyPost(h, post, isSig ? postCount(s.role, rng) : (rng() < 0.4 ? 1 : 0), rng, s.role);
    }

    // Tiempos medidos: en maestría y jefes los elementos móviles van más rápido.
    tighten(h, TIGHTEN[s.role] || 1);

    Object.assign(h, {
      n, world: s.w, role: s.role, sig: W.sig, worldName: W.name, phys: physFor(s.w), progVersion: VERSION,
      campo: campoOf(n), inCampo: s.j, target: target(n), attempt: k,
    });
    h.campoName = campoName(h.campo);
    h.families = familiesIn(h);
    h.predMin = predictMin(h);
    return h;
  }

  /* -------------------------------------------------------------------
   * 11. Restricciones y puntuación de un candidato
   * ----------------------------------------------------------------- */
  function sigRequired(s) {
    if (s.role === 'mezcla' || s.role === 'combinacion') return ((s.n * 2654435761) >>> 0) % 100 < 75;
    return true;
  }

  function evaluate(h, prev) {
    const s = slotOf(h.n), W = WORLDS[s.w - 1];
    if (sigRequired(s) && !h.families.has(W.sig)) return null;
    // Portales: más de 3 por hoyo (2 al presentarlos) convierten el hoyo en un atajo.
    if (h.teles.length > ((s.role === 'estreno' || s.role === 'presentacion') ? 2 : 3)) return null;
    if (s.role === 'jefe') {
      if (h.segs.length < 4 || h.families.size < Math.min(3, s.w)) return null;
    }
    if (s.role === 'minijefe' && h.families.size < 2 && s.w > 1) return null;
    let score = Math.abs(h.predMin - h.target);
    // Penaliza el estreno y la presentación si queda por debajo del objetivo.
    if ((s.role === 'estreno' || s.role === 'presentacion') && h.predMin < h.target - 0.2) score += 0.5;
    // Anti-clon: mismo número de tramos y longitud casi igual que el hoyo anterior.
    if (prev && prev.segs === h.segs.length && Math.abs(prev.len - holeStats(h).len) <= 2) score += 0.4;
    // Jefes: premia variedad de mecánicas.
    if (s.role === 'jefe' || s.role === 'minijefe') score -= 0.1 * Math.min(4, h.families.size);
    return score;
  }

  function searchHole(n, K, prev, solve) {
    let best = null, fallback = null;
    for (let k = 0; k < (K || 32); k++) {
      const h = buildCandidate(n, k);
      let sc = evaluate(h, prev);
      if (sc === null) {
        // Plan B: si ningún intento cumple las restricciones, el más cercano
        // al objetivo (sin portales de sobra). Queda marcado como relaxed.
        const d = Math.abs(h.predMin - h.target) + (h.teles.length > 3 ? 2 : 0);
        if (!solve && (!fallback || d < fallback.score)) fallback = { k, score: d, hole: h, relaxed: true };
        continue;
      }
      if (solve) {
        const m = solve(h);
        if (!isFinite(m) || m <= 0 || m > h.target + 3) continue;   // imposible o desproporcionado
        h.minStrokes = m;
        sc = Math.abs(m - h.target) + (sc - Math.abs(h.predMin - h.target));
      }
      if (!best || sc < best.score) best = { k, score: sc, hole: h };
    }
    return best || fallback;
  }

  /* -------------------------------------------------------------------
   * 12. Par: más margen al empezar el juego y al presentar una mecánica
   * ----------------------------------------------------------------- */
  function parFor(h) {
    const s = slotOf(h.n);
    let slack = 1;
    if (s.w <= 3 || s.role === 'estreno' || s.role === 'presentacion') slack = 2;
    const base = h.minStrokes > 0 ? h.minStrokes : Math.round(h.predMin) + 1; // sin solver, un golpe de seguridad
    return clamp(base + slack, 2, 12);
  }

  /* -------------------------------------------------------------------
   * 13. API pública
   *     Tablas generadas por build-progression.js (pégalas aquí):
   *       ATT2: intento elegido por hoyo (charCode - 256)
   *       MIN2: golpes mínimos del solver (charCode - 256), opcional
   * ----------------------------------------------------------------- */
  const TABLES = { ATT2: '', MIN2: '' };
  const cache = new Map();

  function generateHoleV2(n) {
    if (cache.has(n)) return cache.get(n);
    let k;
    if (TABLES.ATT2.length >= n) k = TABLES.ATT2.charCodeAt(n - 1) - 256;
    else { const best = searchHole(n, 32, null, null); k = best ? best.k : 0; }
    const h = buildCandidate(n, k);
    if (TABLES.MIN2.length >= n) h.minStrokes = TABLES.MIN2.charCodeAt(n - 1) - 256;
    h.par = parFor(h);
    if (cache.size > 64) cache.delete(cache.keys().next().value);
    cache.set(n, h);
    return h;
  }

  function setTables(t) { Object.assign(TABLES, t || {}); cache.clear(); }

  return {
    VERSION, FAMILIES, WORLDS, CURVE, PRED, CAL, TABLES,
    slotOf, target, dFor, physFor, featuresFor, activeFamilies, familiesIn, holeStats, predictMin,
    buildCandidate, evaluate, searchHole, parFor, generateHoleV2, setTables, placeCritters, applyPost,
  };
});
