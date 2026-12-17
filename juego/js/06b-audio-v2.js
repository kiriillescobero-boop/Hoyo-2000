  // ================================================================ audio v2 (3.12–3.14)
  // Banco de muestras. No se pueden descargar las CC0 ni los paquetes de Sonniss desde aquí, así que las muestras se
  // sintetizan una vez al arrancar el audio (síntesis modal y ruido filtrado) y luego se usan como cualquier muestra
  // grabada: putter (3 fuerzas × 2 tomas), bucles de rodadura de 2 s por superficie, choques por material, copa,
  // agua, fuegos artificiales y un ambiente por bioma. Para cambiarlas por grabaciones basta con rellenar el banco
  // con AudioBuffers decodificados (ver Snd.cargarMuestra, que elige Opus o AAC según el navegador).
  const SR_SINT = () => Snd.ctx.sampleRate;
  // crea un AudioBuffer de «seg» segundos llamando a fn(t, i, canal) para cada muestra
  function bufSint(seg, fn, canales) {
    const sr = SR_SINT(), n = Math.max(1, Math.floor(seg * sr)), b = Snd.ctx.createBuffer(canales || 1, n, sr);
    for (let c = 0; c < (canales || 1); c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = fn(i / sr, i, c); }
    return b;
  }
  function normalizar(b, pico) {
    let m = 1e-6; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); }
    const k = (pico || 0.9) / m; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= k; }
    return b;
  }
  // hace repetible un bucle: funde los últimos «f» segundos con el principio
  function cerrarBucle(b, f) {
    const sr = b.sampleRate, nf = Math.floor(f * sr);
    for (let c = 0; c < b.numberOfChannels; c++) {
      const d = b.getChannelData(c), n = d.length - nf;
      for (let i = 0; i < nf; i++) { const k = i / nf; d[i] = d[i] * k + d[n + i] * (1 - k); }
    }
    const out = Snd.ctx.createBuffer(b.numberOfChannels, b.length - nf, sr);
    for (let c = 0; c < b.numberOfChannels; c++) out.getChannelData(c).set(b.getChannelData(c).subarray(0, b.length - nf));
    return out;
  }
  // filtro de un polo (paso bajo) con estado propio
  const pasoBajoSint = (fc) => { const a = 1 - Math.exp(-2 * Math.PI * fc / SR_SINT()); let y = 0; return (x) => (y += a * (x - y)); };
  // modos: [[frecuencia, decaimiento por segundo, amplitud], …]
  const modosSint = (t, modos) => { let s = 0; for (const m of modos) s += Math.sin(2 * Math.PI * m[0] * t) * Math.exp(-m[1] * t) * m[2]; return s; };
  // bucle de rodadura de 2 s, repetible
  const rodBucle = (fn) => normalizar(cerrarBucle(bufSint(2.15, fn), 0.15), 0.8);
  // putter (clic de la cara + modos del cabezal + golpe grave según la fuerza), rodadura por superficie, choques por
  // material, copa, agua con burbujas, fuegos artificiales y los bucles de los emisores (giro, ventilador, chapoteo)
  const FABRICAS = {
    putter: () => [0.25, 0.55, 0.9].map((f) => [0, 1].map((toma) => {
      const lp = pasoBajoSint(5000 + 3000 * f), r = 1 + toma * 0.035;
      return normalizar(bufSint(0.4, (t) => {
        const clic = (t < 0.004 ? sndAzar() : 0) * (1 - t / 0.004);
        const cara = modosSint(t, [[1850 * r, 55, 0.5], [2930 * r, 70, 0.35], [4410 * r, 90, 0.2 * f]]);
        const grave = Math.sin(2 * Math.PI * (115 - 35 * f) * t) * Math.exp(-16 * t) * f * f * 1.2;
        return lp(clic * 1.4) + cara * (0.35 + 0.5 * f) + grave;
      }), 0.55 + 0.4 * f);
    })),
    rodar_grass: () => { const lp = pasoBajoSint(1100), lp2 = pasoBajoSint(300); return rodBucle(() => { const n = sndAzar(); return lp(n) * 0.8 + lp2(n) * 0.9 + (sndRng() < 0.0015 ? sndAzar() * 0.6 : 0); }); },
    rodar_sand: () => { const lp = pasoBajoSint(4200), lp2 = pasoBajoSint(1500); return rodBucle(() => { const n = sndAzar(); return (lp(n) - lp2(n)) * 1.2 + (sndRng() < 0.01 ? sndAzar() * 0.5 : 0); }); },
    rodar_ice: () => { const lp = pasoBajoSint(2500); return rodBucle((t) => { const n = sndAzar(); return (n - lp(n)) * 0.25 + Math.sin(2 * Math.PI * 2200 * t) * 0.05 * (1 + Math.sin(2 * Math.PI * 3 * t)); }); },
    rodar_wood: () => { const lp = pasoBajoSint(420); return rodBucle((t) => { const fase = (t * 9) % 1; return lp(sndAzar()) * 1.1 + Math.sin(2 * Math.PI * 160 * t) * Math.exp(-fase * 40) * 0.7; }); },
    rodar_metal: () => { const lp = pasoBajoSint(3500), lp2 = pasoBajoSint(2200); return rodBucle((t) => { const n = sndAzar(); return (lp(n) - lp2(n)) * 0.9 + modosSint((t * 4) % 1 / 4, [[1130, 9, 0.12], [2710, 14, 0.08]]); }); },
    muro_wood: () => normalizar(bufSint(0.35, (t) => modosSint(t, [[320, 18, 0.8], [780, 30, 0.45], [1450, 45, 0.25]]) + (t < 0.006 ? sndAzar() * 0.4 : 0)), 0.8),
    muro_stone: () => { const lp = pasoBajoSint(2000); return normalizar(bufSint(0.3, (t) => lp(sndAzar()) * Math.exp(-60 * t) * 1.6 + Math.sin(2 * Math.PI * 140 * t) * Math.exp(-35 * t) * 0.6), 0.8); },
    muro_metal: () => normalizar(bufSint(0.9, (t) => modosSint(t, [[540, 6, 0.5], [1290, 8, 0.4], [2150, 11, 0.3], [3380, 14, 0.2]]) + (t < 0.003 ? sndAzar() * 0.5 : 0)), 0.75),
    copa: () => normalizar(bufSint(0.6, (t) => modosSint(t, [[620, 14, 0.6], [1480, 20, 0.45], [2390, 26, 0.3]]) + Math.sin(2 * Math.PI * 90 * t) * Math.exp(-20 * t) * 0.9), 0.85),
    agua: () => { const lp = pasoBajoSint(1800), burb = []; for (let k = 0; k < 7; k++) burb.push([0.04 + sndRng() * 0.4, 380 + sndRng() * 500]);
      return normalizar(bufSint(0.8, (t) => {
        let s = lp(sndAzar()) * Math.min(1, t / 0.005) * Math.exp(-5 * t) * 1.3;
        for (const [t0, f] of burb) { const d = t - t0; if (d > 0 && d < 0.06) s += Math.sin(2 * Math.PI * f * (1 + d * 12) * d) * Math.exp(-d * 60) * 0.35; }
        return s;
      }), 0.85); },
    fuego: () => { const lp = pasoBajoSint(900); return normalizar(bufSint(0.9, (t) => lp(sndAzar()) * Math.exp(-30 * t) * 2 + (t > 0.08 && sndRng() < 0.004 * Math.exp(-3 * t) ? sndAzar() : 0)), 0.7); },
    giro: () => { const lp = pasoBajoSint(700); return normalizar(cerrarBucle(bufSint(2.1, (t) => lp(sndAzar()) * (0.35 + 0.65 * Math.pow(Math.sin(Math.PI * t * 2), 2))), 0.1), 0.7); },
    ventilador: () => { const lp = pasoBajoSint(1600); return normalizar(cerrarBucle(bufSint(2.1, (t) => lp(sndAzar()) * 0.7 + Math.sin(2 * Math.PI * 100 * t) * 0.25 + Math.sin(2 * Math.PI * 200 * t) * 0.1), 0.1), 0.6); },
    chapoteo: () => { const lp = pasoBajoSint(900), lp2 = pasoBajoSint(150); return normalizar(cerrarBucle(bufSint(4.1, (t) => (lp(sndAzar()) - lp2(sndAzar()) * 0.5) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 0.5 * t) ** 2)), 0.1), 0.6); }
  };
  // ambiente de 8 s por tipo de bioma (se crea al entrar en él y se guarda)
  const AMB_TIPO = {
    'Isla Tropical': 'mar', 'Playa Dorada': 'mar', 'Archipiélago': 'mar', 'Arrecife': 'mar', 'Ártico': 'hielo',
    'Pradera': 'campo', 'Bosque': 'bosque', 'Jungla': 'bosque', 'Jardín Japonés': 'campo', 'Desierto': 'viento', 'Cañón': 'viento',
    'Nieve': 'hielo', 'Ciudad': 'ciudad', 'Volcán': 'volcan', 'Pantano': 'pantano', 'Cueva': 'cueva', 'Castillo': 'viento',
    'Neón': 'neon', 'Luna': 'espacio', 'Espacio': 'espacio'
  };
  // reverb por tipo: [segundos de cola, cantidad]
  const REVERB = { mar: [0.5, 0.06], campo: [0.5, 0.06], bosque: [0.9, 0.12], viento: [0.7, 0.08], hielo: [1.0, 0.1], ciudad: [1.2, 0.14], volcan: [1.4, 0.14], pantano: [0.8, 0.1], cueva: [2.8, 0.32], neon: [1.6, 0.16], espacio: [3.2, 0.22] };
  function sintetizarAmbiente(tipo) {
    const sr = SR_SINT(), L = 8;
    const pajaros = (n) => { const a = []; for (let k = 0; k < n; k++) a.push([0.3 + sndRng() * 7.2, 2600 + sndRng() * 1800, 2 + Math.floor(sndRng() * 3)]); return a; };
    const canto = (t, P) => { let s = 0; for (const [t0, f, rep] of P) for (let r = 0; r < rep; r++) { const d = t - t0 - r * 0.11; if (d > 0 && d < 0.07) s += Math.sin(2 * Math.PI * f * (1 + d * 6) * d) * Math.sin(Math.PI * d / 0.07) * 0.12; } return s; };
    const lpH = pasoBajoSint(4000);
    const lpA = pasoBajoSint(tipo === 'mar' ? 520 : (tipo === 'hielo' ? 800 : (tipo === 'cueva' || tipo === 'volcan' ? 140 : 320))), lpB = pasoBajoSint(90);
    const P = tipo === 'bosque' ? pajaros(9) : (tipo === 'campo' ? pajaros(5) : []);
    const gotas = []; if (tipo === 'cueva') for (let k = 0; k < 5; k++) gotas.push(0.4 + sndRng() * 7);
    const b = bufSint(L + 0.3, (t, i, c) => {
      const n = sndAzar(); let s = 0;
      if (tipo === 'mar') s = lpA(n) * (0.35 + 0.65 * Math.pow(Math.sin(Math.PI * t / 4), 2)) * 1.4;
      else if (tipo === 'espacio') s = Math.sin(2 * Math.PI * 55 * t) * 0.2 * (0.7 + 0.3 * Math.sin(2 * Math.PI * 0.25 * t)) + Math.sin(2 * Math.PI * 82.5 * t) * 0.12 + lpB(n) * 0.5;
      else if (tipo === 'neon') s = (Math.sin(2 * Math.PI * 60 * t) * 0.15 + Math.sin(2 * Math.PI * 120 * t) * 0.08 + Math.sin(2 * Math.PI * 180 * t) * 0.04) * (0.8 + 0.2 * Math.sin(2 * Math.PI * 0.5 * t)) + lpA(n) * 0.25;
      else if (tipo === 'pantano') s = lpA(n) * 0.5 + (((t * 1.5) % 1) < 0.12 ? Math.sin(2 * Math.PI * 170 * t) * Math.sin(2 * Math.PI * 28 * t) * 0.25 : 0) + (n - lpH(n)) * 0.02;
      else if (tipo === 'ciudad') s = lpA(n) * 0.9 + lpB(n) * 0.6;
      else s = lpA(n) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 0.125 * t + c)) * 1.1;
      for (const t0 of gotas) { const d = t - t0; if (d > 0 && d < 0.25) s += Math.sin(2 * Math.PI * (1300 - 1800 * d) * d) * Math.exp(-d * 30) * 0.3; }
      return s + canto(t, P);
    }, 2);
    return normalizar(cerrarBucle(b, 0.3), 0.5);
  }
  // respuesta al impulso: ruido estéreo con caída exponencial
  function sintetizarIR(seg) { return bufSint(seg, (t) => sndAzar() * Math.pow(1 - t / seg, 2) * Math.exp(-3 * t / seg), 2); }

  Object.assign(Snd, {
    banco: null, bus: null, verb: null, verbEnvio: null, rodar: null, amb: null, ambTipo: '', emisores: [], ambCache: {},
    // se llama desde init(), con el contexto ya creado
    initV2() {
      if (this.banco || !this.ctx) return;
      try {
        const ctx = this.ctx;
        this.bus = ctx.createGain(); this.bus.connect(this.master);
        this.verbEnvio = ctx.createGain(); this.verbEnvio.gain.value = 0.06;
        this.verb = ctx.createConvolver(); this.verb.buffer = sintetizarIR(0.6);
        this.bus.connect(this.verbEnvio); this.verbEnvio.connect(this.verb); this.verb.connect(this.master);
        // lo imprescindible (putter y rodadura en césped) ahora; el resto, de una en una en tareas aparte
        const B = this.banco = {}; B.putter = FABRICAS.putter(); B.rodar_grass = FABRICAS.rodar_grass();
        // rodadura: un bucle por superficie, cada uno con su ganancia (fundido), un paso bajo común y la ganancia total
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 800; lp.Q.value = 0.5;
        const tot = ctx.createGain(); tot.gain.value = 0; lp.connect(tot); tot.connect(this.bus);
        const capas = {};
        const arrancarCapa = (sup) => {
          const s = ctx.createBufferSource(); s.buffer = B['rodar_' + sup]; s.loop = true; s.connect(capas[sup].g); s.start();
          s.playbackRate.value = capas.grass.s ? capas.grass.s.playbackRate.value : 1; capas[sup].s = s;
        };
        for (const sup of ['grass', 'sand', 'ice', 'wood', 'metal']) { const g = ctx.createGain(); g.gain.value = sup === 'grass' ? 1 : 0; g.connect(lp); capas[sup] = { s: null, g }; }
        arrancarCapa('grass');
        const cola = Object.keys(FABRICAS).filter((k) => !B[k]);
        const siguiente = () => {
          const k = cola.shift(); if (!k) return;
          try { B[k] = FABRICAS[k](); if (k.startsWith('rodar_')) arrancarCapa(k.slice(6)); } catch (e) { }
          if (cola.length) setTimeout(siguiente, 30); else if (typeof course !== 'undefined' && course) this.entrarHoyo(course, true);
        };
        setTimeout(siguiente, 60);
        this.rodar = { lp, tot, capas, actual: 'grass' };
        if (this.rollGain) this.rollGain.gain.value = 0;   // el ruido antiguo queda mudo
        document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend(); else if (this.ctx.state === 'suspended') this.ctx.resume(); });
        if (typeof course !== 'undefined' && course) this.entrarHoyo(course);
      } catch (e) { this.banco = null; }
    },
    // reproduce una muestra del banco
    muestra(buf, vol, ritmo, t, destino) {
      if (!buf || !this.ctx || !save.set.sound) return null;
      try {
        const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
        s.buffer = buf; s.playbackRate.value = ritmo || 1; g.gain.value = vol == null ? 1 : vol;
        s.connect(g); g.connect(destino || this.bus); s.start(Math.max(t || 0, this.ctx.currentTime));
        return s;
      } catch (e) { return null; }
    },
    // Opus si el navegador lo decodifica, si no AAC (Safari antiguo): para cuando haya grabaciones de verdad
    formato() { const a = document.createElement('audio'); return a.canPlayType && a.canPlayType('audio/ogg; codecs="opus"') ? 'opus' : 'm4a'; },
    async cargarMuestra(base) { const r = await fetch(base + '.' + this.formato()); return this.ctx.decodeAudioData(await r.arrayBuffer()); },
    // al construir un hoyo: ambiente y reverb del bioma, y emisores con posición (molinos, barras, ventiladores, agua)
    entrarHoyo(c) {
      if (!this.banco || !c) return;
      if (!this.banco.giro) return;   // el banco aún se está fabricando: al terminar se vuelve a llamar
      const tipo = AMB_TIPO[c.theme.name] || 'campo';
      if (tipo !== this.ambTipo) {
        this.ambTipo = tipo;
        const ctx = this.ctx, t = ctx.currentTime;
        if (this.amb) { const viejo = this.amb; viejo.g.gain.setTargetAtTime(0, t, 0.4); setTimeout(() => { try { viejo.s.stop(); viejo.s.disconnect(); } catch (e) { } }, 2500); }
        this.amb = null;
        setTimeout(() => {   // el ambiente (8 s estéreo) se fabrica en una tarea aparte
          if (this.ambTipo !== tipo) return;
          const buf = this.ambCache[tipo] || (this.ambCache[tipo] = sintetizarAmbiente(tipo));
          const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.loop = true; g.gain.value = 0;
          s.connect(g); g.connect(this.master); s.start(); g.gain.setTargetAtTime(0.16, ctx.currentTime, 0.8);
          this.amb = { s, g };
        }, 40);
        const rv = REVERB[tipo] || REVERB.campo; this.verb.buffer = sintetizarIR(rv[0]); this.verbEnvio.gain.setTargetAtTime(rv[1], t, 0.2);
      }
      for (const e of this.emisores) { try { e.s.stop(); e.s.disconnect(); e.p.disconnect(); } catch (x) { } }
      this.emisores = [];
      const fuentes = [];
      for (const cr of (c.critters || [])) if (cr.kind === 'windmill' || cr.kind === 'mill') fuentes.push(['giro', cr.x, (cr.y || 0) + 0.6, cr.z, 0.5]);
      for (const s of (c.spinners || [])) fuentes.push(['giro', s.x, s.y + 0.2, s.z, 0.3]);
      const vistos = new Set();
      for (const cell of c.cells.values()) {
        const k = (cell.i >> 2) + ',' + (cell.j >> 2) + cell.type;   // uno por zona de 4×4 casillas
        if ((cell.type === 'wind' || cell.type === 'water') && !vistos.has(k)) { vistos.add(k); fuentes.push([cell.type === 'wind' ? 'ventilador' : 'chapoteo', cell.i + 0.5, cell.h0 + 0.2, cell.j + 0.5, cell.type === 'wind' ? 0.35 : 0.3]); }
      }
      for (const f of fuentes.slice(0, 8)) {
        if (f[1] == null || f[3] == null) continue;
        try {
          const ctx = this.ctx, s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createPanner();
          p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 1.5; p.rolloffFactor = 1.3; p.maxDistance = 40;
          if (p.positionX) { p.positionX.value = f[1]; p.positionY.value = f[2]; p.positionZ.value = f[3]; } else p.setPosition(f[1], f[2], f[3]);
          s.buffer = this.banco[f[0]]; s.loop = true; s.playbackRate.value = 0.92 + sndRng() * 0.16; g.gain.value = f[4];
          s.connect(g); g.connect(p); p.connect(this.bus); s.start(ctx.currentTime + sndRng() * 0.5);
          this.emisores.push({ s, g, p });
        } catch (e) { }
      }
    },
    // el oyente va con la cámara (cada fotograma)
    oyente(cam) {
      if (!this.ctx || !this.emisores.length) return;
      const L = this.ctx.listener, p = cam.position, e = cam.matrixWorld.elements, t = this.ctx.currentTime;
      const fx = -e[8], fy = -e[9], fz = -e[10], ux = e[4], uy = e[5], uz = e[6];
      if (L.positionX) {
        L.positionX.setTargetAtTime(p.x, t, 0.03); L.positionY.setTargetAtTime(p.y, t, 0.03); L.positionZ.setTargetAtTime(p.z, t, 0.03);
        L.forwardX.setTargetAtTime(fx, t, 0.03); L.forwardY.setTargetAtTime(fy, t, 0.03); L.forwardZ.setTargetAtTime(fz, t, 0.03);
        L.upX.setTargetAtTime(ux, t, 0.03); L.upY.setTargetAtTime(uy, t, 0.03); L.upZ.setTargetAtTime(uz, t, 0.03);
      } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(fx, fy, fz, ux, uy, uz); }
    }
  });
  // superficie de la física → bucle de rodadura
  const SUP_RODAR = { grass: 'grass', sand: 'sand', mud: 'sand', ice: 'ice', bridge: 'wood', jump: 'wood', spring: 'wood', belt: 'metal', tele: 'metal', teleout: 'metal', boost: 'metal' };
  // muestras en vez de síntesis directa (si el banco existe)
  {
    const golpeSint = Snd.hit, muroSint = Snd.wall, aguaSint = Snd.water, rollSint = Snd.setRoll;
    Snd.hit = function (p, t) {
      if (!this.banco || !this.banco.putter) return golpeSint.call(this, p, t);
      const f = p < 0.34 ? 0 : (p < 0.7 ? 1 : 2), toma = sndRng() < 0.5 ? 0 : 1, v = variar();
      this.muestra(this.banco.putter[f][toma], (0.35 + 0.65 * p) * v.g, v.f, t);
    };
    Snd.wall = function (v) {
      if (!this.banco || !this.banco.muro_metal) return muroSint.call(this, v);
      Haptic.muro(v); if (v > 4 && !botDrv.on) sacudir(0.3 + clamp((v - 4) / 4, 0, 1) * 0.4);
      const st = typeof course !== 'undefined' && course ? course.theme.wallStyle : 'stone';
      const mat = st === 'wood' ? 'muro_wood' : (st === 'neon' || st === 'ice' ? 'muro_metal' : 'muro_stone'), r = variar();
      this.muestra(this.banco[mat], clamp(0.12 + v * 0.09, 0.12, 0.9) * r.g, r.f * (st === 'ice' ? 1.3 : 1));
    };
    Snd.water = function () { if (!this.banco || !this.banco.agua) return aguaSint.call(this); this.muestra(this.banco.agua, 0.8, 0.95 + sndRng() * 0.1); };
    Snd.fuego = function () { if (this.banco && this.banco.fuego) this.muestra(this.banco.fuego, 0.5, 0.85 + sndRng() * 0.3); };
    const holeSint = Snd.hole;
    Snd.hole = function (t) {
      if (!this.banco || !this.banco.copa) return holeSint.call(this, t);
      t = t || this.now();
      const clics = sndRng() < 0.5 ? [0, 0.1, 0.19] : [0, 0.13];
      clics.forEach((d) => { const r = variar(), k = 1 - d / 0.25; this.noise(0.012, 0.22 * k * r.g, 4200 * r.f, t + d, 'highpass'); this.tone(1900 * r.f, 0.02, 'triangle', 0.07 * k * r.g, 1400 * r.f, t + d); });
      this.muestra(this.banco.copa, 0.75, 1, t + 0.27);
      this.arpHoyo(t + 0.49);
    };
    // remate de la copa; la música adaptativa (06c) lo sustituye por uno en la tonalidad del bioma y al compás
    Snd.arpHoyo = function (arp) { this.tone(523, 0.12, 'sine', 0.2, 0, arp); this.tone(659, 0.12, 'sine', 0.2, 0, arp + 0.11); this.tone(784, 0.3, 'sine', 0.22, 0, arp + 0.22); };
    // rodadura: k = v / vMax; fundido entre superficies, playbackRate 0,8 + 0,5·k, ganancia k^0,7 y paso bajo de
    // 800 a 6.000 Hz (en escala logarítmica)
    Snd.setRoll = function (speed, surface) {
      if (!this.rodar) return rollSint.call(this, speed, surface);
      const R = this.rodar, t = this.ctx.currentTime, k = clamp(speed / MAX_SPEED, 0, 1);
      let sup = SUP_RODAR[surface] || (surface === 'cup' || surface === 'air' || surface === 'water' ? null : 'grass');
      if (sup && !R.capas[sup].s) sup = 'grass';   // su bucle aún no está hecho
      if (sup && sup !== R.actual) { R.capas[R.actual].g.gain.setTargetAtTime(0, t, 0.06); R.capas[sup].g.gain.setTargetAtTime(1, t, 0.06); R.actual = sup; }
      const g = (!save.set.sound || speed < 0.05 || !sup) ? 0 : Math.pow(k, 0.7) * 0.55;
      R.tot.gain.setTargetAtTime(g, t, 0.05);
      const ritmo = 0.8 + 0.5 * k; for (const n in R.capas) if (R.capas[n].s) R.capas[n].s.playbackRate.setTargetAtTime(ritmo, t, 0.05);
      R.lp.frequency.setTargetAtTime(800 * Math.pow(6000 / 800, k), t, 0.05);
    };
  }
