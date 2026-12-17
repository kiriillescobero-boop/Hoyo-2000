  // ================================================================ música adaptativa (bloque 5.6)
  // Sustituye la música de un solo bucle por un motor de 3 capas que suenan siempre a la vez y se abren o se cierran
  // al principio de cada compás según lo que pasa en el juego:
  //   capa 0 · base: colchón de acordes y bajo (siempre, también en el menú)
  //   capa 1 · ritmo: percusión suave y arpegio (al jugar un hoyo)
  //   capa 2 · tensión: melodía (bola rodando cerca de la copa, torneo, multijugador en línea, contrarreloj)
  // Cada tipo de bioma (los de AMB_TIPO, 06b) tiene su tempo, tonalidad, escala, progresión y timbres. Los remates
  // (copa, hoyo en uno, bajo par, agua) se cuantizan al siguiente pulso y van en la tonalidad del bioma.
  // Todo es síntesis (sin descargas) y el azar es sndRng: no toca Math.random ni la partida.
  // Público y comentarista: solo en el torneo semanal (match.special.kind === 'tour').
  const ESCALAS = { may: [0, 2, 4, 5, 7, 9, 11], men: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], lid: [0, 2, 4, 6, 7, 9, 11], mix: [0, 2, 4, 5, 7, 9, 10] };
  // bpm, raíz MIDI, escala, progresión (grados), timbre del colchón, del arpegio y de la melodía, percusión, brillo (Hz)
  const MUS_BIOMA = {
    campo:   { bpm: 96,  raiz: 60, esc: 'may', prog: [0, 5, 3, 4], pad: 'triangle', arp: 'triangle', mel: 'sine',     perc: 'suave',   brillo: 1800 },
    mar:     { bpm: 104, raiz: 62, esc: 'mix', prog: [0, 6, 3, 0], pad: 'sine',     arp: 'triangle', mel: 'triangle', perc: 'shaker',  brillo: 2200 },
    bosque:  { bpm: 88,  raiz: 57, esc: 'dor', prog: [0, 3, 6, 4], pad: 'triangle', arp: 'sine',     mel: 'triangle', perc: 'suave',   brillo: 1500 },
    viento:  { bpm: 92,  raiz: 59, esc: 'dor', prog: [0, 6, 5, 6], pad: 'sawtooth', arp: 'triangle', mel: 'sine',     perc: 'seco',    brillo: 1200 },
    hielo:   { bpm: 84,  raiz: 64, esc: 'lid', prog: [0, 1, 0, 4], pad: 'sine',     arp: 'sine',     mel: 'sine',     perc: 'suave',   brillo: 2600 },
    ciudad:  { bpm: 110, raiz: 58, esc: 'dor', prog: [0, 3, 0, 4], pad: 'sawtooth', arp: 'square',   mel: 'triangle', perc: 'caja',    brillo: 1400 },
    volcan:  { bpm: 100, raiz: 52, esc: 'men', prog: [0, 5, 6, 4], pad: 'sawtooth', arp: 'square',   mel: 'sawtooth', perc: 'tambor',  brillo: 900 },
    pantano: { bpm: 80,  raiz: 55, esc: 'men', prog: [0, 3, 5, 4], pad: 'triangle', arp: 'sine',     mel: 'triangle', perc: 'seco',    brillo: 1000 },
    cueva:   { bpm: 76,  raiz: 50, esc: 'men', prog: [0, 5, 0, 6], pad: 'sine',     arp: 'sine',     mel: 'sine',     perc: 'gota',    brillo: 1100 },
    neon:    { bpm: 118, raiz: 57, esc: 'men', prog: [0, 5, 2, 6], pad: 'sawtooth', arp: 'square',   mel: 'square',   perc: 'electro', brillo: 2400 },
    espacio: { bpm: 72,  raiz: 53, esc: 'lid', prog: [0, 1, 4, 0], pad: 'sine',     arp: 'triangle', mel: 'sine',     perc: 'ninguna', brillo: 1600 }
  };
  const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const musNota = (P, grado, oct) => { const E = ESCALAS[P.esc], n = E.length, g = ((grado % n) + n) % n; return P.raiz + E[g] + 12 * (Math.floor(grado / n) + (oct || 0)); };
  // acorde de cuatro notas (1-3-5-7) sobre el grado
  const musAcorde = (P, grado) => [0, 2, 4, 6].map((k) => musNota(P, grado + k, 0));
  // motivo de 2 compases (16 corcheas): índice de nota del acorde (0–3, +4 = octava) o −1 = silencio
  function musMotivo() { const m = []; for (let i = 0; i < 16; i++) m.push(i % 8 === 0 || sndRng() < (i % 2 ? 0.28 : 0.55) ? Math.floor(sndRng() * 6) : -1); return m; }

  Object.assign(Snd, {
    mus: null,
    startMusic() {
      if (this.musicTimer || !this.ctx) return;
      const ctx = this.ctx;
      const M = this.mus = { capas: [], nivel: -1, tipo: null, P: null, paso: 0, compas: 0, t: ctx.currentTime + 0.1, motivo: musMotivo(), publico: null };
      for (let i = 0; i < 3; i++) { const g = ctx.createGain(); g.gain.value = i === 0 ? 1 : 0; g.connect(this.music); M.capas.push(g); }
      M.padF = ctx.createBiquadFilter(); M.padF.type = 'lowpass'; M.padF.frequency.value = 1500; M.padF.Q.value = 0.4; M.padF.connect(M.capas[0]);
      M.ruido = (() => { const n = ctx.sampleRate, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = sndAzar(); return b; })();
      this.musicTimer = setInterval(() => this.musTick(), 25);
    },
    musTick() {
      const ctx = this.ctx, M = this.mus; if (!ctx || !M) return;
      const ahora = ctx.currentTime;
      if (!save.set.music || document.hidden || ctx.state !== 'running') { M.t = ahora + 0.05; return; }
      if (M.t < ahora - 0.05) M.t = ahora + 0.02;   // muy atrás (pestaña dormida): no se recupera de golpe
      while (M.t < ahora + this.MUS_ANTES) {
        if (M.paso % 8 === 0) this.musCompas(M.t);
        const P = M.P, corchea = 30 / P.bpm;
        this.musPaso(M.t, P, M.paso % 8, corchea);
        M.paso++; M.t += corchea;
      }
    },
    // nivel de intensidad: 0 base, 1 + ritmo, 2 + tensión
    musNivel() {
      try {
        if (typeof state === 'undefined' || !course || state === 'menu' || renderMode === 'show') return 0;
        if (renderMode === 'edit') return 0;
        let n = state === 'play' || state === 'spectate' || state === 'replay' ? 1 : 0;
        if (state === 'play') {
          const tour = mode === 'match' && match.special && match.special.kind === 'tour';
          const cerca = ball.moving && course.hole && Math.hypot(ball.x - course.hole.x, ball.z - course.hole.z) < 2.6;
          if (tour || mode === 'online' || cerca) n = 2;
        }
        return n;
      } catch (e) { return 0; }
    },
    musCompas(t) {
      const M = this.mus, ctx = this.ctx;
      let tipo = 'campo'; try { if (course && course.theme) tipo = AMB_TIPO[course.theme.name] || 'campo'; } catch (e) { }
      if (tipo !== M.tipo) { M.tipo = tipo; M.P = MUS_BIOMA[tipo] || MUS_BIOMA.campo; M.motivo = musMotivo(); M.compas = 0; M.padF.frequency.setTargetAtTime(M.P.brillo, t, 0.5); }
      const nivel = this.musNivel();
      if (nivel !== M.nivel) {   // las capas se abren o se cierran al empezar el compás, en un pulso
        M.nivel = nivel; const pulso = 60 / M.P.bpm;
        M.capas.forEach((g, i) => { const obj = i === 0 ? 1 : (nivel >= i ? (i === 1 ? 0.85 : 0.7) : 0); g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(obj, t + pulso); });
      }
      // colchón: acorde del compás con dos osciladores desafinados por nota
      const P = M.P, dur = 240 / P.bpm, ac = musAcorde(P, P.prog[M.compas % P.prog.length]);
      for (let k = 0; k < 3; k++) for (const det of [-7, 7]) this.musVoz(P.pad, midiHz(ac[k]), t, dur + 0.25, 0.05, M.padF, 0.45, det);
      M.acorde = ac; M.compas++;
      if (this.onNota) this.onNota(t);
    },
    musPaso(t, P, i, corchea) {
      const M = this.mus, ac = M.acorde || musAcorde(P, 0), C = M.capas;
      // bajo (capa 0): tiempos 1 y 3
      if (i === 0 || i === 4) this.musVoz('triangle', midiHz(ac[0] - 24), t, corchea * 3.2, 0.32, C[0], 0.01);
      // ritmo (capa 1): arpegio y percusión
      const orden = [0, 1, 2, 3, 2, 1, 2, 3];
      this.musVoz(P.arp, midiHz(ac[orden[i]] + 12), t, corchea * 1.6, P.arp === 'square' || P.arp === 'sawtooth' ? 0.035 : 0.08, C[1], 0.005);
      this.musPerc(P.perc, i, t, C[1]);
      // tensión (capa 2): motivo de dos compases sobre el acorde que suene
      const m = M.motivo[((M.compas - 1) % 2 ? 8 : 0) + i];
      if (m >= 0) this.musVoz(P.mel, midiHz(ac[m % 4] + 12 + (m >= 4 ? 12 : 0)), t, corchea * (m % 2 ? 1.2 : 2.2), P.mel === 'square' || P.mel === 'sawtooth' ? 0.04 : 0.1, C[2], 0.01);
    },
    // una voz: oscilador con envolvente (ataque «at» s) hacia «destino»
    musVoz(tipo, f, t, dur, vol, destino, at, det) {
      try {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = tipo; o.frequency.value = f; if (det) o.detune.value = det;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.max(0.005, at || 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(destino); o.start(t); o.stop(t + dur + 0.05);
      } catch (e) { }
    },
    musRuido(t, dur, vol, tipo, f, destino, q) {
      try {
        const s = this.ctx.createBufferSource(), fl = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
        s.buffer = this.mus.ruido; fl.type = tipo; fl.frequency.value = f; fl.Q.value = q || 0.8;
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(fl); fl.connect(g); g.connect(destino); s.start(t, sndRng() * 0.5); s.stop(t + dur + 0.02);
      } catch (e) { }
    },
    musBombo(t, vol, destino, f0) {
      try {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.frequency.setValueAtTime(f0 || 120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        o.connect(g); g.connect(destino); o.start(t); o.stop(t + 0.25);
      } catch (e) { }
    },
    musPerc(estilo, i, t, d) {
      if (estilo === 'ninguna') { if (i === 0) this.musRuido(t, 1.2, 0.03, 'bandpass', 3000, d, 6); return; }
      if (estilo === 'gota') { if (i === 3 || (i === 6 && sndRng() < 0.5)) this.musVoz('sine', 1400 + sndRng() * 900, t, 0.12, 0.05, d, 0.002); return; }
      const bombo = estilo === 'electro' || estilo === 'caja' ? (i === 0 || i === 4) : (estilo === 'tambor' ? (i === 0 || i === 3 || i === 6) : i === 0);
      if (bombo) this.musBombo(t, estilo === 'suave' || estilo === 'shaker' ? 0.28 : 0.42, d, estilo === 'tambor' ? 95 : 120);
      if ((estilo === 'caja' || estilo === 'electro') && (i === 2 || i === 6)) this.musRuido(t, 0.14, 0.16, 'bandpass', 1900, d, 0.9);
      if (estilo === 'seco' && (i === 2 || i === 6)) this.musRuido(t, 0.05, 0.12, 'bandpass', 2600, d, 3);
      if (estilo === 'shaker') this.musRuido(t, 0.06, i % 2 ? 0.07 : 0.04, 'highpass', 6500, d);
      else if (estilo !== 'tambor' && i % 2 === 1) this.musRuido(t, 0.035, estilo === 'electro' ? 0.09 : 0.05, 'highpass', 7500, d);
    },
    // siguiente pulso del compás (si la música no suena, ahora)
    musPulso(t) {
      const M = this.mus; t = Math.max(t || 0, this.ctx.currentTime + 0.02);
      if (!M || !M.P || !save.set.music || document.hidden) return t;
      const pulso = 60 / M.P.bpm, ultimo = M.t - (M.paso % 2) * (pulso / 2);   // M.t va por delante; se alinea a negras
      const k = Math.ceil((t - ultimo) / pulso - 1e-3); return ultimo + k * pulso;
    },
    // remates: hoyo, bajoPar, hio, agua. Van por el bus de efectos (suenan aunque la música esté apagada).
    remate(tipo, t) {
      if (!this.ctx) return;
      const P = (this.mus && this.mus.P) || MUS_BIOMA.campo, tb = this.musPulso(t), pulso = 60 / P.bpm, d = this.bus || this.master;
      const nota = (g, oct) => midiHz(musNota(P, g, oct));
      const duck = (seg) => { if (!this.mus) return; const g = this.music.gain, v = save.set.music ? save.set.mvol * 0.25 : 0; g.cancelScheduledValues(tb); g.setValueAtTime(g.value, tb); g.linearRampToValueAtTime(v * 0.35, tb + 0.08); g.setValueAtTime(v * 0.35, tb + seg); g.linearRampToValueAtTime(v, tb + seg + 0.8); };
      if (tipo === 'agua') { [4, 2, -1].forEach((g, k) => this.musVoz('triangle', nota(g, 1), tb + k * pulso * 0.5, pulso * 0.9, 0.13, d, 0.01)); duck(pulso * 1.5); return; }
      const paso = pulso / 2, sub = tipo === 'hio' ? [0, 2, 4, 7, 9, 11, 14] : (tipo === 'bajoPar' ? [0, 2, 4, 7, 9] : [0, 2, 4, 7]);
      sub.forEach((g, k) => this.musVoz('triangle', nota(g, 1), tb + k * paso * (tipo === 'hio' ? 0.5 : 1), paso * 1.8, 0.17, d, 0.005));
      const fin = tb + sub.length * paso * (tipo === 'hio' ? 0.5 : 1);
      const acorde = [0, 2, 4, 7].map((g) => nota(g, tipo === 'hoyo' ? 1 : 2));
      for (const f of acorde) this.musVoz(tipo === 'hio' ? 'sawtooth' : 'sine', f, fin, tipo === 'hio' ? pulso * 4 : pulso * 2, tipo === 'hio' ? 0.05 : 0.08, d, 0.02);
      if (tipo === 'hio' && this.mus) { this.musRuido(fin, 2.2, 0.18, 'highpass', 5000, d); this.musBombo(fin, 0.5, d, 90); }
      duck(fin - tb + pulso * (tipo === 'hio' ? 3 : 1));
    },
    // ---------------------------------------------------------- público y comentarista (torneo)
    enTorneo() { try { return mode === 'match' && !!match.special && match.special.kind === 'tour'; } catch (e) { return false; } },
    publicoBucle() {   // murmullo de 4 s: muchas «voces» (ruido en banda de voz con el volumen ondulando)
      const sr = this.ctx.sampleRate, n = sr * 4, b = this.ctx.createBuffer(2, n, sr);
      for (let c = 0; c < 2; c++) {
        const d = b.getChannelData(c), voces = [];
        for (let v = 0; v < 14; v++) voces.push({ f: 0.6 + sndRng() * 2.4, ph: sndRng() * 6.283, a: 0.4 + sndRng() * 0.6, y1: 0, y2: 0, fc: 280 + sndRng() * 500 });
        for (let i = 0; i < n; i++) {
          let s = 0; const t = i / sr;
          for (const v of voces) { const x = sndAzar(); const a = 1 - Math.exp(-2 * Math.PI * v.fc / sr); v.y1 += a * (x - v.y1); v.y2 += a * (v.y1 - v.y2); s += (v.y1 - v.y2) * v.a * (0.5 + 0.5 * Math.sin(2 * Math.PI * v.f * t + v.ph)) ** 2; }
          d[i] = s;
        }
        const nf = sr * 0.3; for (let i = 0; i < nf; i++) { const k = i / nf; d[i] = d[i] * k + d[n - nf + i] * (1 - k); }
      }
      return normalizar(b, 0.5);
    },
    publicoAplauso(fuerza) {   // palmas: ráfagas cortas en banda media, densidad y duración según la fuerza
      const sr = this.ctx.sampleRate, L = 1.2 + 2 * fuerza, n = Math.floor(sr * L), b = this.ctx.createBuffer(2, n, sr);
      for (let c = 0; c < 2; c++) {
        const d = b.getChannelData(c), palmas = Math.floor(60 + 260 * fuerza);
        for (let k = 0; k < palmas; k++) {
          const t0 = Math.pow(sndRng(), 1.6) * (L - 0.05), i0 = Math.floor(t0 * sr), dur = Math.floor(sr * (0.008 + sndRng() * 0.012)), amp = (0.3 + sndRng() * 0.7) * (1 - t0 / L);
          let y = 0; const a = 1 - Math.exp(-2 * Math.PI * (900 + sndRng() * 1600) / sr);
          for (let i = 0; i < dur && i0 + i < n; i++) { const x = sndAzar(); y += a * (x - y); d[i0 + i] += (x - y) * amp * Math.exp(-i / (dur * 0.35)); }
        }
      }
      return normalizar(b, 0.6);
    },
    publico(ev) {
      if (!this.ctx || !save.set.sound) return;
      const ctx = this.ctx, t = ctx.currentTime, d = this.bus || this.master;
      const M = this.mus || (this.mus = { capas: [] });
      if (ev === 'entrar' || ev === 'salir') {
        const en = ev === 'entrar';
        if (en && !M.publico) {
          const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = this.publicoBucle(); s.loop = true; g.gain.value = 0;
          s.connect(g); g.connect(d); s.start(); M.publico = { s, g };
        }
        if (M.publico) M.publico.g.gain.setTargetAtTime(en ? 0.09 : 0, t, 0.6);
        if (!en && M.publico) { const p = M.publico; M.publico = null; setTimeout(() => { try { p.s.stop(); p.s.disconnect(); } catch (e) { } }, 3000); }
        return;
      }
      const fuerza = { hio: 1, bajoPar: 0.7, hoyo: 0.45, par: 0.45 }[ev];
      if (fuerza) { this.muestra(this.publicoAplauso(fuerza), 0.55 + 0.4 * fuerza, 1, t + 0.35, d); if (ev === 'hio') for (let k = 0; k < 3; k++) { const o = ctx.createOscillator(), g = ctx.createGain(), t0 = t + 0.5 + k * 0.35; o.type = 'sine'; o.frequency.setValueAtTime(2200, t0); o.frequency.linearRampToValueAtTime(3200, t0 + 0.18); o.frequency.linearRampToValueAtTime(2500, t0 + 0.35); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4); o.connect(g); g.connect(d); o.start(t0); o.stop(t0 + 0.45); } return; }
      if (ev === 'uy' || ev === 'agua') {   // «¡uuuh!»: voces graves que bajan, con formante de «u»
        for (let k = 0; k < 6; k++) {
          const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), f0 = 150 + sndRng() * 90, t0 = t + 0.05 + sndRng() * 0.12;
          o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * (ev === 'uy' ? 1.15 : 1.25), t0); o.frequency.linearRampToValueAtTime(f0 * (ev === 'uy' ? 0.92 : 0.7), t0 + 1.1);
          f.type = 'bandpass'; f.frequency.value = 380; f.Q.value = 3;
          g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.3);
          o.connect(f); f.connect(g); g.connect(d); o.start(t0); o.stop(t0 + 1.35);
        }
      }
    },
    // comentarista: frases cortas con la voz del sistema (Web Speech API) en español, si la hay
    comentar(txt) {
      if (!save.set.sound || save.set.comentarista === false || typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') return;
      try {
        const voces = speechSynthesis.getVoices(), v = voces.find((x) => /^es[-_]ES/i.test(x.lang)) || voces.find((x) => /^es/i.test(x.lang));
        if (!v && voces.length) return;   // sin voz en español, mejor callar que hablar con acento inglés
        const u = new SpeechSynthesisUtterance(txt); u.lang = v ? v.lang : 'es-ES'; if (v) u.voice = v;
        u.rate = 1.12; u.pitch = 1; u.volume = clamp(save.set.vol * 1.2, 0, 1);
        speechSynthesis.cancel(); speechSynthesis.speak(u);
      } catch (e) { }
    }
  });
  const FRASES = {
    salida: ['Hoyo {n}, par {p}. Silencio en el público.', 'Llegamos al hoyo {n}. Par {p}.', 'Hoyo {n}. Par {p}, a ver cómo lo plantea.'],
    hio: ['¡Hoyo en uno! ¡Increíble!', '¡Dentro a la primera! ¡Qué barbaridad!'],
    bajoPar: ['¡Dentro! Bajo par.', '¡Muy bien jugado! Por debajo del par.'],
    par: ['Dentro. Par.', 'Hoyo cumplido, al par.'],
    sobrePar: ['Por fin dentro.', 'Dentro, aunque le ha costado.'],
    agua: ['¡Al agua!', '¡Ay! Se ha ido al agua.'],
    uy: ['¡Uy! ¡Por muy poco!', '¡Se ha quedado en el borde!']
  };
  const frase = (k, datos) => { const L = FRASES[k]; let s = L[Math.floor(sndRng() * L.length)]; for (const x in datos || {}) s = s.replace('{' + x + '}', datos[x]); return s; };
  // los remates de la copa y del agua van al compás y en la tonalidad del bioma; el torneo añade público y voz
  Snd.arpHoyo = function (t) {
    let tipo = 'hoyo'; try { tipo = strokes === 1 ? 'hio' : (strokes < course.par ? 'bajoPar' : 'hoyo'); } catch (e) { }
    this.remate(tipo, t);
    if (this.enTorneo()) {
      let k = 'par'; try { k = strokes === 1 ? 'hio' : strokes < course.par ? 'bajoPar' : strokes === course.par ? 'par' : 'sobrePar'; } catch (e) { }
      this.publico(k === 'sobrePar' ? 'hoyo' : k); this.comentar(frase(k));
    }
  };
  {
    const aguaBase = Snd.water;
    Snd.water = function () { aguaBase.call(this); if (save.set.music) this.remate('agua'); if (this.enTorneo()) { this.publico('agua'); this.comentar(frase('agua')); } };
  }
  // seguimiento por fotograma: entrar y salir del torneo, salida de cada hoyo y bola que se para al borde
  const musSeg = { torneo: false, hoyo: null, mov: false };
  function musicaFrame() {
    if (!Snd.ctx) return;
    const tour = Snd.enTorneo() && state !== 'menu';
    if (tour !== musSeg.torneo) { musSeg.torneo = tour; Snd.publico(tour ? 'entrar' : 'salir'); }
    if (!tour) { musSeg.hoyo = null; return; }
    if (course && musSeg.hoyo !== course && state === 'play' && strokes === 0) { musSeg.hoyo = course; Snd.comentar(frase('salida', { n: (match.idx || 0) + 1, p: course.par })); }
    if (musSeg.mov && !ball.moving && state === 'play' && course.hole && !ball.inHole && Math.hypot(ball.x - course.hole.x, ball.z - course.hole.z) < 0.45) { Snd.publico('uy'); Snd.comentar(frase('uy')); }
    musSeg.mov = ball.moving;
  }
