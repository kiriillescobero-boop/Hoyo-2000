  // ================================================================ kit modular de muros (bloque 5.9)
  // No hay modelos glTF, así que las piezas se generan por código y se dibujan con instancias:
  //   · tramo: muro recto biselado; la RAMPA es el mismo tramo con la arista de arriba inclinada (tA ≠ tB)
  //   · esquina: pilar octogonal biselado donde se juntan dos muros (en L o en línea con un escalón)
  //   · T: pilar con remate (moldura) donde se juntan tres o cuatro muros
  // Cada vértice de una pieza se guarda como «ancla» (0 o 1 en cada eje de la caja que ocupa la instancia) más un
  // desplazamiento en metros. El sombreador coloca la caja de cada instancia (iMin, iMax) y suma el desplazamiento
  // después, así el bisel mide siempre 2 cm aunque el tramo mida 0,3 o 12 m (con una matriz de escala se deformaría).
  // Los tramos que corren a lo largo de Z son la misma pieza girada 90° en el sombreador (iExt.y).
  // AO en vértices: los extremos de cada tramo que tocan un pilar se oscurecen en sus últimos 15 cm (aFin × iExt.zw),
  // los pilares un poco en la base del remate, y los biseles cogen un 8 % más de luz.
  // Las UV salen de la posición en el mundo (igual que los muros de antes: 1 en el techo y 1,5 en los lados), así que la
  // textura no se estira. Sombras (customDepthMaterial), tramado, AO horneada y reflejo funcionan con la posición real.
  // La física no cambia: usa course.walls como siempre; las piezas dibujan exactamente las mismas cajas.
  const KIT = { on: !/[?&]kit=0\b/.test(location.search), B: 0.02, ANILLO: 0.15, ALTO: null };
  const KIT_GLSL = `
attribute vec3 aAncla; attribute vec3 aOff; attribute vec2 aFin;
attribute vec3 iMin; attribute vec3 iMax; attribute vec4 iExt;
vec3 kitRot(vec3 v) { return iExt.y > 0.5 ? vec3(-v.z, v.y, v.x) : v; }
vec3 kitPos() {
  vec3 a = iExt.y > 0.5 ? vec3(1.0 - aAncla.z, aAncla.y, aAncla.x) : aAncla;
  vec3 p = mix(iMin, iMax, a);
  if (aAncla.y > 0.5) p.y = mix(iMax.y, iExt.x, aAncla.x);
  return p + kitRot(aOff);
}
vec2 kitUv() { vec3 p = kitPos(), n = kitRot(normal); return abs(n.y) > 0.6 ? p.xz : (abs(n.x) > abs(n.z) ? p.zy * 1.5 : p.xy * 1.5); }
`;
  function kitParche(sh, conNormal) {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + KIT_GLSL)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = kitPos();');
    if (conNormal) sh.vertexShader = sh.vertexShader
      .replace('#include <uv_vertex>', 'vec2 uvKit = kitUv();\n#define uv uvKit\n#include <uv_vertex>\n#undef uv')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = kitRot(objectNormal);')
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR\nvColor.rgb *= 1.0 - (1.0 - iExt.z) * aFin.x - (1.0 - iExt.w) * aFin.y;\n#endif');
  }
  function kitMaterial(m) {
    const prev = m.onBeforeCompile, prevK = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) { kitParche(sh, true); if (prev) prev.call(this, sh, r); };
    m.customProgramCacheKey = function () { return 'kit' + (prevK ? prevK.call(this) : ''); };
    return m;
  }
  function kitProfundidad() {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    m.onBeforeCompile = (sh) => kitParche(sh, false); m.customProgramCacheKey = () => 'kitProf';
    return m;
  }
  // material de alturas para la AO horneada (09b): misma codificación que AO.matAlto
  function kitMatAlto() {
    if (KIT.ALTO) return KIT.ALTO;
    KIT.ALTO = new THREE.ShaderMaterial({
      uniforms: { rango: { value: AO.rango } },
      vertexShader: 'varying float vY;\n' + KIT_GLSL + 'void main() { vec4 w = modelMatrix * vec4(kitPos(), 1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform vec2 rango; varying float vY; void main() { float h = clamp((vY - rango.x) / (rango.y - rango.x), 0.0, 1.0) * 65535.0;
        float a = floor(h / 256.0); gl_FragColor = vec4(a / 255.0, (h - a * 256.0) / 255.0, 0.0, 1.0); }`
    });
    return KIT.ALTO;
  }
  // ---- generador de piezas: pisos («tiers») de un prisma con contorno en anclas + desplazamientos
  // punto del contorno: [anclaX, anclaZ, offX, offZ, insetX, insetZ, fin] (fin: 1 extremo inicial, 2 final, 0 nada)
  function kitPieza(pisos, topC, sideC) {
    const P = [], N = [], C = [], A = [], O = [], F = [], idx = [];
    const brillo = (c, k) => [c.r * k, c.g * k, c.b * k];
    const v = (an, off, n, col, fin) => { A.push(an[0], an[1], an[2]); O.push(off[0], off[1], off[2]); N.push(n[0], n[1], n[2]); C.push(col[0], col[1], col[2]); F.push(fin === 1 ? 1 : 0, fin === 2 ? 1 : 0); P.push(0, 0, 0); return A.length / 3 - 1; };
    const tri = (a, b, c) => idx.push(a, b, c);
    // posición aproximada (caja de 1 × 1 × 1) para decidir la orientación de las normales
    const prueba = (p) => [p[0] + p[2], p[1] + p[3]];
    for (const piso of pisos) {
      const n = piso.contorno.length, b = piso.bisel;
      const cx = piso.contorno.reduce((s, p) => s + prueba(p)[0], 0) / n, cz = piso.contorno.reduce((s, p) => s + prueba(p)[1], 0) / n;
      // normal hacia fuera de cada arista (en la caja de prueba) y, con ellas, hacia dónde se mete cada vértice para
      // que el bisel mida lo mismo en las dos aristas que llegan a él: −(n1 + n2) / (1 + n1·n2)
      const nor = piso.contorno.map((p, i) => {
        const q = piso.contorno[(i + 1) % n], pp = prueba(p), pq = prueba(q);
        let dx = pq[0] - pp[0], dz = pq[1] - pp[1]; const l = Math.hypot(dx, dz) || 1; let nx = dz / l, nz = -dx / l;
        if (nx * ((pp[0] + pq[0]) / 2 - cx) + nz * ((pp[1] + pq[1]) / 2 - cz) < 0) { nx = -nx; nz = -nz; }
        return [nx, nz];
      });
      const L = piso.contorno.map((p, i) => {
        const n1 = nor[(i + n - 1) % n], n2 = nor[i], d = 1 + n1[0] * n2[0] + n1[1] * n2[1];
        return [p[0], p[1], p[2], p[3], -(n1[0] + n2[0]) / d, -(n1[1] + n2[1]) / d, p[6]];
      });
      for (let i = 0; i < n; i++) {
        const p = L[i], q = L[(i + 1) % n], pp = prueba(p), pq = prueba(q);
        let dx = pq[0] - pp[0], dz = pq[1] - pp[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        let nx = dz, nz = -dx; const mx = (pp[0] + pq[0]) / 2 - cx, mz = (pp[1] + pq[1]) / 2 - cz;
        const fuera = nx * mx + nz * mz > 0; if (!fuera) { nx = -nx; nz = -nz; }
        // lado: de la base del piso a (arriba − bisel)
        const sc = sideC, a0 = v([p[0], piso.y0[0], p[1]], [p[2], piso.y0[1], p[3]], [nx, 0, nz], brillo(sc, 1), p[6]), a1 = v([q[0], piso.y0[0], q[1]], [q[2], piso.y0[1], q[3]], [nx, 0, nz], brillo(sc, 1), q[6]);
        const a2 = v([q[0], piso.y1[0], q[1]], [q[2], piso.y1[1] - b, q[3]], [nx, 0, nz], brillo(sc, 1), q[6]), a3 = v([p[0], piso.y1[0], p[1]], [p[2], piso.y1[1] - b, p[3]], [nx, 0, nz], brillo(sc, 1), p[6]);
        if (fuera) { tri(a0, a2, a1); tri(a0, a3, a2); } else { tri(a0, a1, a2); tri(a0, a2, a3); }
        // bisel: de (arriba − bisel) en el contorno a (arriba) metido hacia dentro
        const k = Math.SQRT1_2, nb = [nx * k, k, nz * k], tc = brillo(topC, 1.08);
        const b0 = v([p[0], piso.y1[0], p[1]], [p[2], piso.y1[1] - b, p[3]], nb, tc, p[6]), b1 = v([q[0], piso.y1[0], q[1]], [q[2], piso.y1[1] - b, q[3]], nb, tc, q[6]);
        const b2 = v([q[0], piso.y1[0], q[1]], [q[2] + q[4] * b, piso.y1[1], q[3] + q[5] * b], nb, tc, q[6]), b3 = v([p[0], piso.y1[0], p[1]], [p[2] + p[4] * b, piso.y1[1], p[3] + p[5] * b], nb, tc, p[6]);
        if (fuera) { tri(b0, b2, b1); tri(b0, b3, b2); } else { tri(b0, b1, b2); tri(b0, b2, b3); }
      }
      // techo (abanico sobre el contorno metido; el contorno es convexo)
      const tc = brillo(topC, 1), base = [];
      for (const p of L) base.push(v([p[0], piso.y1[0], p[1]], [p[2] + p[4] * b, piso.y1[1], p[3] + p[5] * b], [0, 1, 0], tc, p[6]));
      // orientación: el abanico tiene que mirar arriba (+Y): comprobación con la prueba
      const p0 = prueba(L[0]), p1 = prueba(L[1]), p2 = prueba(L[2]);
      const arriba = (p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]) > 0;
      for (let i = 1; i < base.length - 1; i++) arriba ? tri(base[0], base[i], base[i + 1]) : tri(base[0], base[i + 1], base[i]);
      if (piso.abajo) {
        const dc = brillo(sideC, 0.7), bajo = [];
        for (const p of L) bajo.push(v([p[0], piso.y0[0], p[1]], [p[2], piso.y0[1], p[3]], [0, -1, 0], dc, p[6]));
        for (let i = 1; i < bajo.length - 1; i++) arriba ? tri(bajo[0], bajo[i + 1], bajo[i]) : tri(bajo[0], bajo[i], bajo[i + 1]);
      }
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aAncla', new THREE.Float32BufferAttribute(A, 3));
    g.setAttribute('aOff', new THREE.Float32BufferAttribute(O, 3)); g.setAttribute('aFin', new THREE.Float32BufferAttribute(F, 2));
    g.setIndex(idx);
    return g;
  }
  // tramo: caja de anclas con anillos a 15 cm de cada extremo (para la AO de los extremos) y bisel arriba
  function kitTramo(topC, sideC) {
    const r = KIT.ANILLO, B = KIT.B;
    // contorno en sentido antihorario visto desde arriba (x a la derecha, z hacia abajo)
    const L = [
      [0, 0, 0, 0, 1, 1, 1], [0, 0, r, 0, 0, 1, 0], [1, 0, -r, 0, 0, 1, 0], [1, 0, 0, 0, -1, 1, 2],
      [1, 1, 0, 0, -1, -1, 2], [1, 1, -r, 0, 0, -1, 0], [0, 1, r, 0, 0, -1, 0], [0, 1, 0, 0, 1, -1, 1]
    ];
    return kitPieza([{ contorno: L, y0: [0, 0], y1: [1, 0], bisel: B }], topC, sideC);
  }
  // pilar octogonal: chaflán vertical «bv» en las cuatro aristas
  const octogono = (bv, fuera) => {
    const e = fuera || 0, s = Math.SQRT1_2;
    return [
      [0, 0, bv - e, -e, 0, 1, 0], [1, 0, -bv + e, -e, 0, 1, 0], [1, 0, e, bv - e, -s, s, 0], [1, 1, e, -bv + e, -s, -s, 0],
      [1, 1, -bv + e, e, 0, -1, 0], [0, 1, bv - e, e, 0, -1, 0], [0, 1, -e, -bv + e, s, -s, 0], [0, 0, -e, bv - e, s, s, 0]
    ];
  };
  function kitEsquina(topC, sideC) { return kitPieza([{ contorno: octogono(0.016), y0: [0, 0], y1: [1, 0], bisel: KIT.B }], topC, sideC); }
  function kitT(topC, sideC) {
    const cap = 0.032;
    return kitPieza([
      { contorno: octogono(0.016), y0: [0, 0], y1: [1, -cap], bisel: 0 },
      { contorno: octogono(0.02, 0.012), y0: [1, -cap], y1: [1, 0], bisel: KIT.B * 0.8, abajo: true }
    ], topC, sideC.clone().multiplyScalar(0.92));
  }
  // ---- colocación: tramos y pilares a partir de course.walls
  function kitColocar(walls) {
    const W = G.WALL_T, EPS = 1e-4;
    const tramos = [], lin = walls.map((w) => {
      const alongZ = w.axis === 'x';
      return { w, alongZ, line: alongZ ? (w.x0 + w.x1) / 2 : (w.z0 + w.z1) / 2, r0: alongZ ? w.z0 : w.x0, r1: alongZ ? w.z1 : w.x1 };
    });
    const topEn = (L, s) => { const t = clamp((s - L.r0) / Math.max(EPS, L.r1 - L.r0), 0, 1); return L.w.tA + (L.w.tB - L.w.tA) * t; };
    const nodos = new Map();
    const nodo = (x, z) => { const k = Math.round(x * 1000) + ',' + Math.round(z * 1000); if (!nodos.has(k)) nodos.set(k, { x, z, brazos: new Set(), top: -Infinity, y0: Infinity, n: 0 }); return nodos.get(k); };
    const tol = W * 0.6;
    const brazos = (L, s, nd, ejeTag) => {
      if (s - L.r0 > W * 0.75) nd.brazos.add(ejeTag + '-'); if (L.r1 - s > W * 0.75) nd.brazos.add(ejeTag + '+');
      nd.top = Math.max(nd.top, topEn(L, s)); nd.y0 = Math.min(nd.y0, L.w.y0); nd.n++;
    };
    for (let i = 0; i < lin.length; i++) for (let j = i + 1; j < lin.length; j++) {
      const A = lin[i], B = lin[j];
      if (A.alongZ !== B.alongZ) {   // perpendiculares: se cruzan en (línea de A, línea de B)
        const X = A.alongZ ? A : B, Z = A.alongZ ? B : A;   // X corre a lo largo de z (su línea es una x)
        const px = X.line, pz = Z.line;
        if (pz < X.r0 - tol || pz > X.r1 + tol || px < Z.r0 - tol || px > Z.r1 + tol) continue;
        const nd = nodo(px, pz); brazos(X, pz, nd, 'z'); brazos(Z, px, nd, 'x');
      } else if (Math.abs(A.line - B.line) < 1e-3 && (Math.abs(A.r1 - B.r0) < 1e-3 || Math.abs(B.r1 - A.r0) < 1e-3)) {
        // en línea, uno detrás de otro (cambio de altura o tramo de rampa): pilar en la junta
        const s = Math.abs(A.r1 - B.r0) < 1e-3 ? A.r1 : A.r0, nd = A.alongZ ? nodo(A.line, s) : nodo(s, A.line);
        brazos(A, s, nd, A.alongZ ? 'z' : 'x'); brazos(B, s, nd, A.alongZ ? 'z' : 'x');
      }
    }
    const esquinas = [], tes = [];
    for (const nd of nodos.values()) { if (nd.brazos.size < 2) continue; (nd.brazos.size >= 3 ? tes : esquinas).push(nd); }
    const pilares = esquinas.concat(tes);
    const cerca = (x, z) => pilares.some((p) => Math.abs(p.x - x) < W * 0.9 && Math.abs(p.z - z) < W * 0.9);
    for (const L of lin) {
      const w = L.w, ini = L.alongZ ? cerca(L.line, L.r0) : cerca(L.r0, L.line), fin = L.alongZ ? cerca(L.line, L.r1) : cerca(L.r1, L.line);
      // en local la pieza corre por X; si el muro corre por Z, el sombreador la gira (iExt.y = 1) y entonces
      // iMin/iMax siguen siendo la caja en el mundo
      tramos.push({ min: [w.x0, w.y0, w.z0], max: [w.x1, w.tA, w.z1], ext: [w.tB, L.alongZ ? 1 : 0, ini ? 0.8 : 1, fin ? 0.8 : 1] });
    }
    const s = W / 2 + 0.008;
    const caja = (p) => ({ min: [p.x - s, p.y0, p.z - s], max: [p.x + s, p.top + 0.012, p.z + s], ext: [p.top + 0.012, 0, 1, 1] });
    return { tramos, esquinas: esquinas.map(caja), tes: tes.map(caja) };
  }
  // malla instanciada de una pieza (sin InstancedMesh: los atributos de instancia son las cajas)
  function kitMalla(geo, lista, mat, prof) {
    const n = lista.length; if (!n) return null;
    const mn = new Float32Array(n * 3), mx = new Float32Array(n * 3), ex = new Float32Array(n * 4);
    const caja = new THREE.Box3();
    lista.forEach((it, i) => {
      mn.set(it.min, i * 3); mx.set(it.max, i * 3); ex.set(it.ext, i * 4);
      caja.expandByPoint(_kv.set(it.min[0], it.min[1], it.min[2])); caja.expandByPoint(_kv.set(it.max[0], Math.max(it.max[1], it.ext[0]), it.max[2]));
    });
    geo.setAttribute('iMin', new THREE.InstancedBufferAttribute(mn, 3)); geo.setAttribute('iMax', new THREE.InstancedBufferAttribute(mx, 3));
    geo.setAttribute('iExt', new THREE.InstancedBufferAttribute(ex, 4)); geo.instanceCount = n;
    geo.boundingBox = caja.clone(); geo.boundingSphere = caja.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(geo, mat); m.customDepthMaterial = prof; m.castShadow = m.receiveShadow = true;
    m.userData.matAlto = kitMatAlto(); m.userData.kit = lista;
    // rayo del tramado: contra las cajas de las instancias
    // (las rampas se trocean cada 25 cm con la altura de su trozo, para no tapar por encima de la arista inclinada)
    m.raycast = function (rc, out) {
      for (const it of lista) {
        const tA = it.max[1], tB = it.ext[0], z = it.ext[1] > 0.5, r0 = z ? it.min[2] : it.min[0], r1 = z ? it.max[2] : it.max[0];
        const trozos = Math.abs(tA - tB) > 1e-6 ? Math.max(1, Math.ceil((r1 - r0) / 0.25)) : 1;
        for (let k = 0; k < trozos; k++) {
          const a = r0 + (r1 - r0) * k / trozos, b = r0 + (r1 - r0) * (k + 1) / trozos, top = Math.max(tA + (tB - tA) * k / trozos, tA + (tB - tA) * (k + 1) / trozos);
          caja.min.set(z ? it.min[0] : a, it.min[1], z ? a : it.min[2]); caja.max.set(z ? it.max[0] : b, top, z ? b : it.max[2]);
          const p = rc.ray.intersectBox(caja, _kv2); if (!p) continue;
          const d = rc.ray.origin.distanceTo(p); if (d >= rc.near && d <= rc.far) { out.push({ distance: d, point: p.clone(), object: this }); break; }
        }
      }
    };
    return m;
  }
  const _kv = new THREE.Vector3(), _kv2 = new THREE.Vector3();
  // construye los muros del campo con el kit; devuelve las mallas (o null si algo falla, y se usan los de antes)
  function kitMuros(c, cw, ct, opts, MatMuro) {
    if (!KIT.on || !c.walls || !c.walls.length) return null;
    try {
      const pos = kitColocar(c.walls);
      const mat = track(tramar(kitMaterial(new MatMuro(opts)))), prof = track(kitProfundidad());
      const mallas = [
        kitMalla(track(kitTramo(ct, cw)), pos.tramos, mat, prof),
        kitMalla(track(kitEsquina(ct, cw)), pos.esquinas, mat, prof),
        kitMalla(track(kitT(ct, cw)), pos.tes, mat, prof)
      ].filter(Boolean);
      KIT.ultimo = { tramos: pos.tramos.length, esquinas: pos.esquinas.length, tes: pos.tes.length, rampas: pos.tramos.filter((t) => Math.abs(t.max[1] - t.ext[0]) > 1e-6).length };
      return mallas;
    } catch (e) { console.warn('kit de muros:', e); return null; }
  }
