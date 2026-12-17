  // ================================================================ telemetría de rendimiento (bloque 5.8)
  // DESACTIVADA por defecto. Solo se activa si el jugador marca «Compartir datos de rendimiento» en Ajustes
  // (save.set.telemetria === true) o con ?telemetria=1 en la dirección (para pruebas). Ver docs/TELEMETRIA.md.
  // Qué mide, solo durante la partida: tiempo de fotograma (percentiles 50, 95 y 99, media y FPS), fotogramas de
  // más de 50 ms, GPU (nombre de WEBGL_debug_renderer_info y, si el panel de depuración está abierto, ms de GPU),
  // calidad elegida, paso del escalador automático, resolución, llamadas de dibujo y triángulos, mundo y tipo de
  // partida. Nada personal: ni nombre, ni cuenta, ni identificador del dispositivo (un número al azar por sesión).
  // Sin servidor configurado (TELEMETRIA_URL = null), los informes se quedan en localStorage («hoyo2000-telemetria»,
  // los 20 últimos, aparte de la partida guardada) y se ven en el panel de depuración.
  const TELEMETRIA_URL = null;   // p. ej. 'https://api.hoyo2000…/v1/rendimiento' cuando exista (sin aplicar)
  const TELE = {
    sesion: (() => { try { const a = new Uint32Array(2); crypto.getRandomValues(a); return a[0].toString(36) + a[1].toString(36); } catch (e) { return 's' + Date.now().toString(36); } })(),
    muestras: new Float32Array(3600), n: 0, lentos: 0, t: 0, gpu: null, gpuMs: [], informes: 0, webgpu: null
  };
  const teleActiva = () => save.set.telemetria === true || /[?&]telemetria=1\b/.test(location.search);
  function teleGpu() {
    if (TELE.gpu) return TELE.gpu;
    try {
      const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
      TELE.gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).slice(0, 120);
    } catch (e) { TELE.gpu = 'desconocida'; }
    return TELE.gpu;
  }
  const percentil = (ord, p) => ord.length ? ord[Math.min(ord.length - 1, Math.floor(p * ord.length))] : 0;
  function teleInforme(motivo) {
    if (TELE.n < 60) return null;
    const ord = Array.from(TELE.muestras.subarray(0, TELE.n)).sort((a, b) => a - b), media = ord.reduce((s, x) => s + x, 0) / ord.length;
    const r2 = (x) => Math.round(x * 100) / 100, info = renderer.info.render;
    const inf = {
      v: 1, sesion: TELE.sesion, motivo, fecha: new Date().toISOString().slice(0, 16), version: typeof VERSION_TXT !== 'undefined' ? VERSION_TXT : '',
      fotogramas: ord.length, p50: r2(ord[Math.floor(ord.length * 0.5)]), p95: r2(percentil(ord, 0.95)), p99: r2(percentil(ord, 0.99)), media: r2(media), fps: Math.round(1000 / media),
      lentos: TELE.lentos, gpu: teleGpu(), gpuMs: TELE.gpuMs.length ? r2(TELE.gpuMs.reduce((s, x) => s + x, 0) / TELE.gpuMs.length) : null,
      calidad: save.set.quality, sombras: !!save.set.shadows, paso: perf.paso, dpr: r2(renderer.getPixelRatio()), ancho: innerWidth, alto: innerHeight,
      llamadas: info.calls, triangulos: info.triangles, modo: mode, mundo: course && course.world || null, webgl2: renderer.capabilities.isWebGL2,
      movil: matchMedia('(pointer:coarse)').matches, webgpu: TELE.webgpu, nucleos: navigator.hardwareConcurrency || null, memoria: navigator.deviceMemory || null
    };
    TELE.n = 0; TELE.lentos = 0; TELE.gpuMs = []; TELE.informes++;
    return inf;
  }
  function teleEnviar(inf) {
    if (!inf) return;
    try {
      const L = JSON.parse(localStorage.getItem('hoyo2000-telemetria') || '[]'); L.push(inf);
      localStorage.setItem('hoyo2000-telemetria', JSON.stringify(L.slice(-20)));
    } catch (e) { }
    if (TELEMETRIA_URL && navigator.sendBeacon) { try { navigator.sendBeacon(TELEMETRIA_URL, new Blob([JSON.stringify(inf)], { type: 'application/json' })); } catch (e) { } }
  }
  // cada fotograma (desde el bucle): solo cuenta en partida, con la pestaña visible; un informe cada 60 s de juego
  // ¿tiene WebGPU? (para decidir cuándo pasar a WebGPURenderer: ver PENDIENTES.md, 5.10). Se mira una vez y solo
  // con la telemetría activada.
  function teleWebGPU() {
    TELE.webgpu = false;
    try { if (navigator.gpu) navigator.gpu.requestAdapter().then((a) => { TELE.webgpu = !!a; }, () => { }); } catch (e) { }
  }
  function teleFrame(rawDt) {
    if (!teleActiva() || state !== 'play' || document.hidden || rawDt > 0.25) return;
    if (TELE.webgpu === null) teleWebGPU();
    const ms = rawDt * 1000; if (TELE.n < TELE.muestras.length) TELE.muestras[TELE.n++] = ms;
    if (ms > 50) TELE.lentos++;
    if (depu.on && depu.gpuMs) TELE.gpuMs.push(depu.gpuMs);
    TELE.t += rawDt; if (TELE.t >= 60) { TELE.t = 0; teleEnviar(teleInforme('60s')); }
  }
  // al cerrar o esconder la pestaña se manda lo que haya
  addEventListener('visibilitychange', () => { if (document.hidden && teleActiva()) teleEnviar(teleInforme('oculta')); });
