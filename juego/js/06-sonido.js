  // ================================================================ vibración
  // Solo si el navegador la tiene (iPhone/Safari no) y el ajuste está puesto. Nunca vibra cuando juega un robot.
  const Haptic = {
    ok: typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function',
    go(p) {
      if (!this.ok || !save.set.vib || (typeof botDrv !== 'undefined' && botDrv.on)) return;
      try { navigator.vibrate(p); } catch (e) { }
    },
    golpe(power) { this.go(Math.round(8 + 30 * clamp(power, 0, 1))); },
    // muro: de 6 ms (choque suave, 0,5 u/s) a 12 ms (6 u/s o más)
    muro(v) { this.go(Math.round(6 + 6 * clamp((v - 0.5) / 5.5, 0, 1))); },
    hoyo() { this.go([20, 40, 60]); }
  };
  // ================================================================ sonido y música
  // Azar propio del sonido: el tono y el volumen aleatorios y el ruido NO usan Math.random, así el sonido no cambia
  // las tiradas de los robots ni nada de la partida.
  const sndRng = mulberry32((Date.now() ^ 0x5f3759df) >>> 0);
  const sndAzar = () => sndRng() * 2 - 1;
  // variación de cada golpe, muro o bumper: tono ±5 % y volumen ±2 dB
  const variar = () => ({ f: 1 + sndAzar() * 0.05, g: Math.pow(10, sndAzar() * 2 / 20) });
  const Snd = {
    ctx: null, roll: null, rollGain: null, master: null, music: null, duckGain: null, musicTimer: null, step: 0, nextNote: 0, ducked: false,
    init() {
      if (!this.ctx) {
        try {
          this.ctx = new (window.AudioContext || window.webkitAudioContext)();
          this.master = this.ctx.createGain(); this.master.gain.value = save.set.sound ? save.set.vol : 0; this.master.connect(this.ctx.destination);
          // música → volumen de la música → «ducking» (baja 6 dB mientras rueda la bola) → altavoz
          this.duckGain = this.ctx.createGain(); this.duckGain.gain.value = 1; this.duckGain.connect(this.ctx.destination);
          this.music = this.ctx.createGain(); this.music.gain.value = save.set.music ? save.set.mvol * 0.25 : 0; this.music.connect(this.duckGain);
          const n = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = buf.getChannelData(0);
          let last = 0; for (let i = 0; i < n; i++) { const w = sndAzar(); last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
          const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
          const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
          const g = this.ctx.createGain(); g.gain.value = 0;
          src.connect(f); f.connect(g); g.connect(this.master); src.start();
          this.rollGain = g; this.roll = f;
          this.startMusic();
          this.initV2();
        } catch (e) { }
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },
    applyVol() { if (!this.ctx) return; this.master.gain.value = save.set.sound ? save.set.vol : 0; this.music.gain.value = save.set.music ? save.set.mvol * 0.25 : 0; },
    // Música con planificador con anticipación: cada 25 ms se programan, sobre el reloj del audio (currentTime),
    // las notas que caen en los próximos 100 ms. Así cada nota suena exactamente cada 300 ms aunque el temporizador
    // de JavaScript se retrase (antes, con setInterval de 300 ms, cada retraso se oía como un tropiezo del ritmo).
    MUS_PASO: 0.3, MUS_ANTES: 0.1,
    startMusic() {
      if (this.musicTimer) return;
      const chords = [[60, 64, 67, 71], [57, 60, 64, 67], [65, 69, 72, 76], [62, 65, 69, 72]];
      this.nextNote = this.ctx.currentTime + 0.05;
      this.musicTimer = setInterval(() => {
        if (!this.ctx) return;
        const ahora = this.ctx.currentTime;
        if (!save.set.music || document.hidden || this.ctx.state !== 'running') { this.nextNote = ahora + 0.05; return; }
        if (this.nextNote < ahora - 0.05) this.nextNote = ahora + 0.02;   // si nos hemos quedado muy atrás, no se recupera de golpe
        while (this.nextNote < ahora + this.MUS_ANTES) {
          const t = this.nextNote, ch = chords[Math.floor(this.step / 8) % chords.length];
          const note = ch[this.step % 4] + (this.step % 8 >= 4 ? 12 : 0);
          this.pluck(440 * Math.pow(2, (note - 69) / 12), t, 0.5, 0.5);
          if (this.step % 8 === 0) this.pluck(440 * Math.pow(2, (ch[0] - 81) / 12), t, 1.8, 0.6);
          this.step++; this.nextNote += this.MUS_PASO;
        }
      }, 25);
    },
    pluck(freq, t, dur, vol) {
      try {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = 'triangle'; o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(this.music); o.start(t); o.stop(t + dur + 0.05);
        if (this.onNota) this.onNota(t);
      } catch (e) { }
    },
    // Ducking: mientras la bola rueda la música baja 6 dB (en 0,12 s); al pararse vuelve en 400 ms.
    duck(rodando) {
      if (!this.duckGain || rodando === this.ducked) return;
      this.ducked = rodando;
      const g = this.duckGain.gain, t = this.ctx.currentTime;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(rodando ? Math.pow(10, -6 / 20) : 1, t + (rodando ? 0.12 : 0.4));
    },
    setRoll(speed, surface) {
      if (!this.rollGain) return;
      const target = (!save.set.sound || speed < 0.05) ? 0 : clamp(speed * 0.045, 0, 0.3);
      this.rollGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
      if (this.roll) this.roll.frequency.setTargetAtTime(surface === 'sand' ? 300 : (surface === 'ice' ? 1400 : 650), this.ctx.currentTime, 0.1);
    },
    // t: momento de empezar en el reloj del audio (por defecto, ya)
    tone(freq, dur, type, vol, slide, t) {
      if (!save.set.sound || !this.ctx) return;
      try {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain(); t = Math.max(t || 0, this.ctx.currentTime);
        o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
        g.gain.setValueAtTime(vol || 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(this.bus || this.master); o.start(t); o.stop(t + dur + 0.02);
      } catch (e) { }
    },
    // ruido filtrado; tipo de filtro 'lowpass' (por defecto) o 'highpass'
    noise(dur, vol, freq, t, tipo) {
      if (!save.set.sound || !this.ctx) return;
      try {
        t = Math.max(t || 0, this.ctx.currentTime);
        const n = Math.max(1, Math.floor(this.ctx.sampleRate * dur)), buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = sndAzar() * Math.pow(1 - i / n, 2);
        const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter();
        f.type = tipo || 'lowpass'; f.frequency.value = freq || 2500;
        s.buffer = buf; g.gain.value = vol || 0.2; s.connect(f); f.connect(g); g.connect(this.bus || this.master); s.start(t);
      } catch (e) { }
    },
    now() { return this.ctx ? this.ctx.currentTime : 0; },
    // Golpe en tres capas según la potencia:
    //   < 30 %  → tic seco (chasquido agudo y muy corto)
    //   30–70 % → clic del putter (chasquido + tono metálico corto)
    //   > 70 %  → clic del putter + golpe grave de 80–120 Hz (más grave cuanto más fuerte)
    hit(p, t) {
      const v = variar(); t = t || this.now();
      if (p < 0.3) {
        this.noise(0.018, (0.1 + 0.25 * p) * v.g, 5200 * v.f, t, 'highpass');
        this.tone(2100 * v.f, 0.012, 'square', 0.035 * v.g, 0, t);
        return;
      }
      this.noise(0.045, (0.18 + 0.25 * p) * v.g, (3000 + 2500 * p) * v.f, t);
      this.tone(880 * v.f, 0.035, 'triangle', 0.12 * v.g, 620 * v.f, t);
      this.tone(1760 * v.f, 0.02, 'sine', 0.05 * v.g, 0, t);
      if (p > 0.7) {
        const k = clamp((p - 0.7) / 0.3, 0, 1), fr = (120 - 40 * k) * v.f;
        this.tone(fr, 0.2, 'sine', (0.22 + 0.15 * k) * v.g, fr * 0.6, t);
      }
    },
    wall(v) {
      Haptic.muro(v); if (v > 4 && !botDrv.on) sacudir(0.3 + clamp((v - 4) / 4, 0, 1) * 0.4);
      const r = variar();
      this.noise(0.05, clamp(0.04 + v * 0.04, 0.04, 0.25) * r.g, 900 * r.f); this.tone(95 * r.f, 0.05, 'sine', clamp(0.03 + v * 0.03, 0.03, 0.15) * r.g);
    },
    bumper() { const r = variar(); this.tone(880 * r.f, 0.12, 'square', 0.1 * r.g, 440 * r.f); this.noise(0.04, 0.1 * r.g, 2000 * r.f); },
    water() { this.noise(0.45, 0.3, 1200); this.tone(260, 0.3, 'sine', 0.1, 70); },
    // Al embocar: la bola traquetea en el borde (2–3 clics que se apagan en 250 ms), cae con un golpe sordo y luego
    // suena el arpegio de victoria. Todo programado sobre el reloj del audio, sin setTimeout.
    hole(t) {
      t = t || this.now();
      const clics = sndRng() < 0.5 ? [0, 0.1, 0.19] : [0, 0.13];
      clics.forEach((d, i) => {
        const r = variar(), k = 1 - d / 0.25;
        this.noise(0.012, 0.22 * k * r.g, 4200 * r.f, t + d, 'highpass');
        this.tone(1900 * r.f, 0.02, 'triangle', 0.07 * k * r.g, 1400 * r.f, t + d);
      });
      const caida = t + 0.27;
      this.noise(0.09, 0.3, 380, caida);
      this.tone(78, 0.16, 'sine', 0.3, 52, caida);
      const arp = caida + 0.22;
      this.tone(523, 0.12, 'sine', 0.2, 0, arp); this.tone(659, 0.12, 'sine', 0.2, 0, arp + 0.11); this.tone(784, 0.3, 'sine', 0.22, 0, arp + 0.22);
    },
    rim() { this.tone(1200, 0.05, 'sine', 0.08, 800); },
    jump() { this.tone(300, 0.2, 'sine', 0.14, 900); },
    tele() { this.tone(500, 0.25, 'sine', 0.14, 1600); },
    star() { this.tone(1047, 0.1, 'sine', 0.14); },
    coin() { this.tone(988, 0.07, 'square', 0.06); setTimeout(() => this.tone(1319, 0.12, 'square', 0.06), 70); },
    click() { this.tone(640, 0.04, 'square', 0.04); },
    tick() { this.tone(1500, 0.02, 'square', 0.03); }
  };

