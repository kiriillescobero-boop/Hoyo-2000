  // ================================================================ cámara v2: FOV en vertical y muros que se funden
  // FOV: se mantiene fijo el horizontal (el de 50° de vertical en 16:9) y el vertical sale de él,
  //   vFov = 2·atan(tan(hFov/2) / aspecto), limitado entre 50° y 75°. En un móvil en vertical se ve más campo
  //   a los lados en vez de quedarse con un túnel estrecho. Además, en vertical la cámara sube un poco (más inclinación).
  // (sin constantes de fuera: resize() la llama al cargar 07-graficos, antes de que este archivo se ejecute)
  function fovVertical(aspecto) { const hFov = 2 * Math.atan(Math.tan(25 * Math.PI / 180) * 16 / 9); return Math.min(75, Math.max(50, 2 * Math.atan(Math.tan(hFov / 2) / Math.max(0.2, aspecto)) * 180 / Math.PI)); }
  function factorVertical() { return clamp((1 - camera.aspect) / 0.55, 0, 1); }   // 0 en horizontal, 1 en un móvil en vertical
  // Muros entre la cámara y la bola: un rayo por fotograma decide si hay algo delante; si lo hay, los muros se
  // funden con un tramado (descartan píxeles con una matriz de Bayer 4×4) solo dentro de un cilindro alrededor de la
  // línea cámara→bola. Se aparece y desaparece en 0,15 s. Sin transparencias (no hay que ordenar nada).
  const TRAMA = { uBall: { value: new THREE.Vector3() }, uFade: { value: 0 } };
  let ocluyentes = [];
  function tramar(mat) {
    const prevT = mat.onBeforeCompile, prevTK = mat.customProgramCacheKey;   // encadena (kit de muros, 09d)
    mat.onBeforeCompile = function (sh, r) {
      if (prevT) prevT.call(this, sh, r);
      sh.uniforms.uBall = TRAMA.uBall; sh.uniforms.uFade = TRAMA.uFade;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTramaW;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTramaW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTramaW; uniform vec3 uBall; uniform float uFade;
float bayer4(vec2 p) { ivec2 q = ivec2(mod(p, 4.0)); int i = q.x + q.y * 4;
  int b[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5); return (float(b[i]) + 0.5) / 16.0; }`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (uFade > 0.001) {
  vec3 d = uBall - cameraPosition; float L = length(d); d /= L;
  float t = dot(vTramaW - cameraPosition, d); float r = length(vTramaW - (cameraPosition + d * t));
  float dentro = step(0.0, t) * (1.0 - smoothstep(L - 0.35, L - 0.1, t)) * (1.0 - smoothstep(0.32, 0.85, r));
  if (dentro * uFade * 0.85 > bayer4(gl_FragCoord.xy)) discard;
}`);
    };
    mat.customProgramCacheKey = function () { return (prevTK ? prevTK.call(this) : '') + 'trama'; };
    return mat;
  }
  const _rayo = new THREE.Raycaster(), _dirR = new THREE.Vector3();
  function actualizarTrama(dt) {
    let quiere = 0;
    if (course && ocluyentes.length && (state === 'play' || state === 'holed') && cam.mode !== 'top' && !(cam.vuelo > 0)) {
      TRAMA.uBall.value.set(ball.x, ball.y, ball.z);
      _dirR.copy(TRAMA.uBall.value).sub(camera.position); const L = _dirR.length();
      if (L > 0.3) { _rayo.set(camera.position, _dirR.multiplyScalar(1 / L)); _rayo.far = L - 0.12; _rayo.near = 0; if (_rayo.intersectObjects(ocluyentes, false).length) quiere = 1; }
    }
    const f = TRAMA.uFade.value; TRAMA.uFade.value = quiere > f ? Math.min(1, f + dt / 0.15) : Math.max(0, f - dt / 0.15);
  }

  // ---------------------------------------------------------------- colores de potencia aptos para daltonismo
  // Azul (flojo) → amarillo → naranja rojizo (fuerte). Se distingue con protanopia, deuteranopia y tritanopia
  // porque varía sobre todo en luminosidad y en el eje azul-amarillo, no solo en verde-rojo.
  function tonoPotencia(p) {
    p = Math.max(0, Math.min(1, p));
    return p < 0.55 ? 210 + (48 - 210) * (p / 0.55) : 48 + (14 - 48) * ((p - 0.55) / 0.45);
  }
  function colorPotencia(col, p) { return col.setHSL(tonoPotencia(p) / 360, 0.95, p < 0.55 ? 0.58 + 0.06 * p : 0.6); }
