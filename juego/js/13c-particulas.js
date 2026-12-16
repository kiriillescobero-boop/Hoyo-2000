  // ================================================================ partículas (3.5)
  // Un InstancedMesh por tipo, con un número fijo de huecos que se reutilizan: durante la partida no se crea ninguna
  // malla ni ningún vector. Solo son decoración: usan su propio generador de azar (no Math.random), así que no
  // pueden cambiar el resultado de los robots ni de nada que dependa de la simulación.
  let semPart = 0x2f6b1d;
  const rndP = () => { semPart ^= semPart << 13; semPart ^= semPart >>> 17; semPart ^= semPart << 5; return (semPart >>> 0) / 4294967296; };
  const _pm = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _pe = new THREE.Euler(), _pp = new THREE.Vector3(), _ps = new THREE.Vector3(), _pcol = new THREE.Color();
  function PoolParticulas(geo, mat, max, o) {
    this.max = max; this.n = 0; this.o = o;
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.visible = false; this.mesh.renderOrder = 3;
    if (o.color) { this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.r = new Float32Array(max * 3); this.w = new Float32Array(max * 3);
    this.t = new Float32Array(max); this.vida = new Float32Array(max); this.s = new Float32Array(max); this.suelo = new Float32Array(max);
    this.c = o.color ? this.mesh.instanceColor.array : null;
  }
  PoolParticulas.prototype.emitir = function (x, y, z, vx, vy, vz, s, vida, suelo, col) {
    if (this.n >= this.max) return;
    const i = this.n++, k = i * 3;
    this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; this.v[k] = vx; this.v[k + 1] = vy; this.v[k + 2] = vz;
    this.r[k] = rndP() * TAU; this.r[k + 1] = rndP() * TAU; this.r[k + 2] = rndP() * TAU;
    const g = this.o.giro || 0; this.w[k] = (rndP() - 0.5) * g; this.w[k + 1] = (rndP() - 0.5) * g; this.w[k + 2] = (rndP() - 0.5) * g;
    this.t[i] = 0; this.vida[i] = vida; this.s[i] = s; this.suelo[i] = suelo;
    if (this.c && col) { this.c[k] = col.r; this.c[k + 1] = col.g; this.c[k + 2] = col.b; }
  };
  PoolParticulas.prototype.mover = function (de, a) {   // copia el hueco «de» en «a» (para quitar uno sin dejar agujeros)
    const kd = de * 3, ka = a * 3;
    for (let q = 0; q < 3; q++) { this.p[ka + q] = this.p[kd + q]; this.v[ka + q] = this.v[kd + q]; this.r[ka + q] = this.r[kd + q]; this.w[ka + q] = this.w[kd + q]; if (this.c) this.c[ka + q] = this.c[kd + q]; }
    this.t[a] = this.t[de]; this.vida[a] = this.vida[de]; this.s[a] = this.s[de]; this.suelo[a] = this.suelo[de];
  };
  PoolParticulas.prototype.actualizar = function (dt) {
    if (!this.n && !this.mesh.visible) return;
    const o = this.o, g = o.gravedad, fr = Math.max(0, 1 - o.roce * dt);
    for (let i = 0; i < this.n; i++) {
      this.t[i] += dt;
      if (this.t[i] >= this.vida[i]) { this.n--; if (i < this.n) this.mover(this.n, i); i--; continue; }
      const k = i * 3;
      this.v[k + 1] -= g * dt; this.v[k] *= fr; this.v[k + 1] *= fr; this.v[k + 2] *= fr;
      if (o.aleteo) { this.v[k] += Math.sin(this.t[i] * 9 + i) * o.aleteo * dt; this.v[k + 2] += Math.cos(this.t[i] * 7 + i * 1.3) * o.aleteo * dt; }
      this.p[k] += this.v[k] * dt; this.p[k + 1] += this.v[k + 1] * dt; this.p[k + 2] += this.v[k + 2] * dt;
      if (this.p[k + 1] < this.suelo[i]) {
        this.p[k + 1] = this.suelo[i]; this.v[k + 1] = -this.v[k + 1] * (o.bote || 0); this.v[k] *= 0.5; this.v[k + 2] *= 0.5;
        this.w[k] *= 0.4; this.w[k + 1] *= 0.4; this.w[k + 2] *= 0.4;
      }
      this.r[k] += this.w[k] * dt; this.r[k + 1] += this.w[k + 1] * dt; this.r[k + 2] += this.w[k + 2] * dt;
      const resto = this.vida[i] - this.t[i];
      let sc = this.s[i] * Math.min(1, resto / (o.desvanece || 0.3));
      if (o.crece) sc *= 1 + this.t[i] * o.crece;
      _pe.set(this.r[k], this.r[k + 1], this.r[k + 2]); _pq.setFromEuler(_pe);
      _pm.compose(_pp.set(this.p[k], this.p[k + 1], this.p[k + 2]), _pq, _ps.set(sc, sc, sc));
      this.mesh.setMatrixAt(i, _pm);
    }
    this.mesh.count = this.n; this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.c) this.mesh.instanceColor.needsUpdate = true;
  };
  let PART = null;
  function crearParticulas() {
    if (PART) return PART;
    const brizna = new THREE.BoxGeometry(0.014, 0.07, 0.004); brizna.translate(0, 0.035, 0);
    const confeti = new THREE.PlaneGeometry(0.06, 0.035);
    PART = {
      brizna: new PoolParticulas(brizna, new THREE.MeshStandardMaterial({ roughness: 0.9 }), 64, { color: true, gravedad: 7, roce: 1.2, giro: 16, bote: 0.15, desvanece: 0.4 }),
      polvo: new PoolParticulas(new THREE.IcosahedronGeometry(0.05, 0), new THREE.MeshStandardMaterial({ color: '#e3cc98', roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }), 64, { gravedad: -0.25, roce: 3.2, giro: 2, crece: 1.8, desvanece: 0.6 }),
      gota: new PoolParticulas(new THREE.IcosahedronGeometry(0.028, 1), new THREE.MeshStandardMaterial({ color: '#d8f0ff', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.85 }), 80, { gravedad: 9.8, roce: 0.4, giro: 0, desvanece: 0.2 }),
      esquirla: new PoolParticulas(new THREE.TetrahedronGeometry(0.035, 0), new THREE.MeshStandardMaterial({ roughness: 0.85 }), 36, { color: true, gravedad: 9.8, roce: 0.3, giro: 22, bote: 0.3, desvanece: 0.3 }),
      confeti: new PoolParticulas(confeti, new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), 320, { color: true, gravedad: 2.2, roce: 2.4, giro: 14, aleteo: 2.5, bote: 0, desvanece: 0.5 }),
      chispa: new PoolParticulas(new THREE.OctahedronGeometry(0.035, 0), new THREE.MeshBasicMaterial({ toneMapped: false, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), 360, { color: true, gravedad: 1.6, roce: 1.4, giro: 4, desvanece: 0.6 })
    };
    for (const k in PART) scene.add(PART[k].mesh);
    return PART;
  }
  const mqReducido = matchMedia('(prefers-reduced-motion: reduce)'), movReducido = () => mqReducido.matches;
  function actualizarParticulas(dt) { if (PART) for (const k in PART) PART[k].actualizar(dt); }
  function sueloEn(x, z, y) { const c = cellAt(x, z); return c ? heightAtPoint(c, x, z) : y; }
  // al golpear: briznas de césped (10–14) o una nube de arena (20) que salen hacia delante y arriba
  function efectoGolpe(x, y, z, dx, dz, power) {
    if (!course || !efectosOn) return;
    const c = cellAt(x, z); if (!c) return;
    const P = crearParticulas(), s0 = sueloEn(x, z, y);
    if (c.type === 'sand') {
      for (let q = 0; q < 20; q++) { const a = rndP() * TAU, v = 0.3 + rndP() * 0.9 * (0.4 + power); P.polvo.emitir(x + Math.cos(a) * 0.06, s0 + 0.03, z + Math.sin(a) * 0.06, Math.cos(a) * v + dx * power, 0.2 + rndP() * 0.5, Math.sin(a) * v + dz * power, 0.6 + rndP() * 0.7, 0.7 + rndP() * 0.6, s0); }
      return;
    }
    if (c.type && c.type !== 'grass' && c.type !== 'mud' && c.type !== 'jump' && c.type !== 'spring') return;
    const base = _pcol.set(course.theme.floor || '#4caf50'), n = 10 + Math.floor(rndP() * 5);
    for (let q = 0; q < n; q++) {
      const a = Math.atan2(dz, dx) + (rndP() - 0.5) * 1.6, v = 0.6 + rndP() * 1.4 * (0.4 + power);
      const col = base.clone().offsetHSL((rndP() - 0.5) * 0.04, 0, (rndP() - 0.4) * 0.12);
      P.brizna.emitir(x - dx * 0.08, s0 + 0.01, z - dz * 0.08, Math.cos(a) * v, 1.0 + rndP() * 1.6 * (0.5 + power), Math.sin(a) * v, 0.8 + rndP() * 0.5, 0.8 + rndP() * 0.5, s0, col);
    }
  }
  // salpicadura: corona de gotas
  function efectoAgua(x, y, z) {
    if (!course) return;
    const P = crearParticulas(), n = efectosOn ? 26 : 12;
    for (let q = 0; q < n; q++) { const a = rndP() * TAU, v = 0.5 + rndP() * 1.3; P.gota.emitir(x + Math.cos(a) * 0.05, y + 0.02, z + Math.sin(a) * 0.05, Math.cos(a) * v, 2.2 + rndP() * 2.4, Math.sin(a) * v, 0.6 + rndP() * 0.8, 0.9 + rndP() * 0.4, y - 0.05); }
  }
  // esquirlas (4–6) al chocar fuerte con un muro de piedra
  function efectoEsquirlas(x, y, z, fuerza) {
    if (!course || !efectosOn) return;
    const P = crearParticulas(), s0 = sueloEn(x, z, y), n = 4 + Math.floor(rndP() * 3), base = _pcol.set(course.theme.wall || '#9e9e9e');
    for (let q = 0; q < n; q++) { const a = rndP() * TAU, v = 0.4 + rndP() * 0.6 * Math.min(2, fuerza / 3); P.esquirla.emitir(x, y + 0.05, z, Math.cos(a) * v, 1 + rndP() * 1.5, Math.sin(a) * v, 0.6 + rndP() * 0.6, 1.0 + rndP() * 0.5, s0, base.clone().multiplyScalar(0.75 + rndP() * 0.35)); }
  }
  const CONFETI_COL = ['#ff4d6d', '#ffd23f', '#3ec1d3', '#7bd389', '#a06cd5', '#ff9f1c', '#ffffff'].map((h) => new THREE.Color(h));
  // 150 papelitos que salen del hoyo y caen revoloteando
  function efectoConfeti(x, y, z, n) {
    if (!course) return;
    const P = crearParticulas(); n = n || (movReducido() ? 60 : 150);
    for (let q = 0; q < n; q++) {
      const a = rndP() * TAU, v = 0.3 + rndP() * 1.6;
      P.confeti.emitir(x + Math.cos(a) * 0.1, y + 0.05, z + Math.sin(a) * 0.1, Math.cos(a) * v, 3.2 + rndP() * 2.8, Math.sin(a) * v, 0.8 + rndP() * 0.5, 2.6 + rndP() * 1.2, y, CONFETI_COL[(rndP() * CONFETI_COL.length) | 0]);
    }
  }
  // fuegos artificiales del hoyo en uno: 4 palmeras de chispas sobre la bandera, una cada 0,35 s
  let fuegosTok = 0;
  function efectoFuegos(x, y, z) {
    if (!course) return;
    const P = crearParticulas(), tok = ++fuegosTok, veces = movReducido() ? 1 : 4;
    for (let f = 0; f < veces; f++) setTimeout(() => {
      if (tok !== fuegosTok || !course) return;
      const cx = x + (rndP() - 0.5) * 2.4, cy = y + 2.6 + rndP() * 1.4, cz = z + (rndP() - 0.5) * 2.4, col = CONFETI_COL[(rndP() * 6) | 0], n = 80;
      for (let q = 0; q < n; q++) {
        const u = rndP() * 2 - 1, a = rndP() * TAU, r = Math.sqrt(1 - u * u), v = 1.6 + rndP() * 0.6;
        P.chispa.emitir(cx, cy, cz, r * Math.cos(a) * v, u * v, r * Math.sin(a) * v, 0.8 + rndP() * 0.5, 1.1 + rndP() * 0.5, -50, rndP() < 0.2 ? CONFETI_COL[6] : col);
      }
      if (typeof Snd.fuego === 'function') Snd.fuego();
    }, 120 + f * 350);
  }
  // los choques contra la piedra sueltan esquirlas (sin tocar la física: se engancha al sonido del choque)
  {
    const sw = Snd.wall;
    Snd.wall = function (v) { sw.apply(Snd, arguments); if (v > 2.2 && course && course.theme.wallStyle === 'stone' && (state === 'play' || state === 'spectate')) efectoEsquirlas(ball.x, ball.y, ball.z, v); };
  }
