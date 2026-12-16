  // (va antes de 27-piloto-automatico.js en orden.txt porque ese archivo cierra el IIFE del juego)
  // ================================================================ panel de depuración (oculto)
  // Se abre con ?depurar=1 en la dirección, con Ctrl+Mayús+D, o tocando 5 veces la línea de versión en Ajustes.
  // Muestra FPS, tiempo de fotograma (medio y percentil 95), tiempo de GPU si el navegador lo permite
  // (EXT_disjoint_timer_query_webgl2), renderer.info (llamadas, triángulos, geometrías, texturas, programas),
  // pasos de calidad adaptativa y memoria de JS. Hace lo mismo que stats-gl pero sin descargar nada, porque el
  // juego no puede cargar código de fuera de su dominio.
  const depu = { on: false, el: null, tiempos: new Float32Array(120), n: 0, ult: 0, gpu: null, gpuMs: 0, q: null, pend: [] };
  function depuGpu() {
    const gl = renderer.getContext();
    depu.gpu = gl.getExtension && gl.getExtension('EXT_disjoint_timer_query_webgl2');
  }
  function depuActivar(on) {
    depu.on = on != null ? on : !depu.on;
    if (depu.on && !depu.el) {
      depu.el = document.createElement('div'); depu.el.id = 'depu'; depu.el.setAttribute('aria-hidden', 'true');
      depu.el.style.cssText = 'position:fixed;left:calc(var(--navL, 0px) + 6px);bottom:calc(var(--navB, 0px) + 6px);z-index:9999;background:rgba(0,0,0,.82);color:#9effa8;font:12px/1.35 ui-monospace,Consolas,monospace;padding:6px 8px;border-radius:8px;pointer-events:none;white-space:pre;min-width:170px';
      document.body.appendChild(depu.el); depuGpu();
      // envuelve renderer.render una sola vez para medir la GPU de la pasada principal
      const orig = renderer.render.bind(renderer);
      renderer.render = function (sc, cm) {
        if (!depu.on || !depu.gpu || renderer.getRenderTarget()) return orig(sc, cm);
        const gl = renderer.getContext(), q = gl.createQuery();
        gl.beginQuery(depu.gpu.TIME_ELAPSED_EXT, q); orig(sc, cm); gl.endQuery(depu.gpu.TIME_ELAPSED_EXT); depu.pend.push(q);
      };
    }
    if (depu.el) depu.el.style.display = depu.on ? 'block' : 'none';
  }
  function depuFrame(rawDt) {
    if (!depu.on) return;
    depu.tiempos[depu.n++ % 120] = rawDt * 1000;
    if (depu.gpu) {
      const gl = renderer.getContext();
      while (depu.pend.length) {
        const q = depu.pend[0];
        if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
        if (!gl.getParameter(depu.gpu.GPU_DISJOINT_EXT)) depu.gpuMs += (gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 - depu.gpuMs) * 0.1;
        gl.deleteQuery(q); depu.pend.shift();
      }
    }
    const now = performance.now(); if (now - depu.ult < 250) return; depu.ult = now;
    const k = Math.min(depu.n, 120), arr = Array.from(depu.tiempos.subarray(0, k)).sort((a, b) => a - b);
    const media = arr.reduce((a, b) => a + b, 0) / (k || 1), p95 = arr[Math.floor(k * 0.95)] || 0, i = renderer.info;
    const mem = performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(0) + ' MB' : '—';
    depu.el.textContent =
      `FPS ${(1000 / (media || 16.7)).toFixed(0)}  ${media.toFixed(1)} ms  p95 ${p95.toFixed(1)}\n` +
      `GPU ${depu.gpu ? depu.gpuMs.toFixed(2) + ' ms' : 'n/d'}\n` +
      `llamadas ${i.render.calls}  triáng. ${(i.render.triangles / 1000).toFixed(1)} k\n` +
      `geom ${i.memory.geometries}  text ${i.memory.textures}  prog ${(i.programs || []).length}\n` +
      `calidad paso ${perf.paso}  px ${renderer.getPixelRatio().toFixed(2)}  sombra ${sun.shadow.mapSize.x}\n` +
      `modo ${renderMode}/${state}  JS ${mem}`;
  }
  addEventListener('keydown', (e) => { if (e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd')) { e.preventDefault(); depuActivar(); } });
  document.addEventListener('click', (e) => {
    const v = e.target && e.target.closest && e.target.closest('.verlinea'); if (!v) return;
    const t = performance.now(); depu.toques = (depu.toques || []).filter(x => t - x < 2500); depu.toques.push(t);
    if (depu.toques.length >= 5) { depu.toques = []; depuActivar(); toast(depu.on ? 'Panel de depuración activado' : 'Panel de depuración desactivado'); }
  });
  if (new URLSearchParams(location.search).get('depurar') === '1') depuActivar(true);
