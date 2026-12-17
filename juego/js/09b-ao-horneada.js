  // ================================================================ AO HORNEADA POR NIVEL (bloque 5.3)
  // Al cargar un hoyo, una sola vez: (1) se pinta el campo desde arriba con una cámara ortográfica y un material que
  // guarda la altura de cada punto (16 bits en dos canales de 8, para que funcione en cualquier móvil); (2) una pasada
  // tipo SSAO sobre ese mapa de alturas mide cuánto tapan los vecinos más altos (muros, bloques, escalones); (3) el
  // resultado se usa como «aoMap» en mundo del suelo y los muros: oscurece la luz ambiente y, un poco, la directa al pie
  // de los muros y en los rincones. Cuesta unos milisegundos al cargar y nada durante la partida.
  const AO = {
    rtAlto: null, rtAO: null, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200),
    U: { aoTex: { value: null }, aoOrig: { value: new THREE.Vector4(0, 0, 1, 1) }, aoOn: { value: 0 } },
    matAlto: null, matAO: null, quad: null, escenaQuad: null, rango: new THREE.Vector2(0, 1)
  };
  // envuelve un material del suelo/muros para que use la AO horneada (encadena el onBeforeCompile que ya tuviera)
  function conAOHorneada(m) {
    if (!m || m.userData.aoH || !(m.isMeshStandardMaterial)) return;
    m.userData.aoH = true;
    const prev = m.onBeforeCompile, prevK = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.uniforms.aoTex = AO.U.aoTex; sh.uniforms.aoOrig = AO.U.aoOrig; sh.uniforms.aoOn = AO.U.aoOn;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAOw;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvAOw = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAOw; uniform sampler2D aoTex; uniform vec4 aoOrig; uniform float aoOn;')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
if (aoOn > 0.5) {
  vec2 uvAO = (vAOw.xz - aoOrig.xy) * aoOrig.zw; uvAO.y = 1.0 - uvAO.y;
  float aoH = (uvAO.x < 0.0 || uvAO.y < 0.0 || uvAO.x > 1.0 || uvAO.y > 1.0) ? 1.0 : texture2D(aoTex, uvAO).r;
  reflectedLight.indirectDiffuse *= aoH; reflectedLight.indirectSpecular *= aoH;
  reflectedLight.directDiffuse *= mix(1.0, aoH, 0.45);
}`);
    };
    m.customProgramCacheKey = function () { return (prevK ? prevK.call(this) : '') + '+aoH'; };
    m.needsUpdate = true;
  }
  function aoPreparar() {
    if (AO.matAlto) return;
    // altura del mundo normalizada a [0, 1] en el rango del campo, en 16 bits: R = alto, G = bajo
    AO.matAlto = new THREE.ShaderMaterial({
      uniforms: { rango: { value: AO.rango } },
      vertexShader: `varying float vY; void main() { vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
        p = instanceMatrix * p;
        #endif
        vec4 w = modelMatrix * p; vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec2 rango; varying float vY; void main() { float h = clamp((vY - rango.x) / (rango.y - rango.x), 0.0, 1.0) * 65535.0;
        float a = floor(h / 256.0); gl_FragColor = vec4(a / 255.0, (h - a * 256.0) / 255.0, 0.0, 1.0); }`
    });
    AO.matAO = new THREE.ShaderMaterial({
      uniforms: { alto: { value: null }, texel: { value: new THREE.Vector2() }, ppu: { value: 8 }, rangoY: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D alto; uniform vec2 texel; uniform float ppu; uniform float rangoY; varying vec2 vUv;
        float H(vec2 uv) { vec4 t = texture2D(alto, uv); return (t.r * 255.0 * 256.0 + t.g * 255.0) / 65535.0 * rangoY; }
        void main() {
          float h0 = H(vUv), occ = 0.0, n = 0.0;
          for (int d = 0; d < 12; d++) {
            float a = float(d) * 0.5235988 + 0.26;
            vec2 dir = vec2(cos(a), sin(a));
            float m = 0.0;
            for (int s = 1; s <= 4; s++) {
              float r = float(s * s) * 0.06 + 0.04;               // 0,10 · 0,28 · 0,58 · 1,00 casillas
              float dh = H(vUv + dir * r * ppu * texel) - h0;
              m = max(m, clamp(dh / (r + 0.08), 0.0, 1.6));       // ángulo del horizonte en esa dirección
            }
            occ += m; n += 1.0;
          }
          float ao = clamp(1.0 - 0.42 * occ / n, 0.35, 1.0);
          gl_FragColor = vec4(ao, ao, ao, 1.0);
        }`,
      depthTest: false, depthWrite: false
    });
    AO.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), AO.matAO); AO.quad.frustumCulled = false;
    AO.escenaQuad = new THREE.Scene(); AO.escenaQuad.add(AO.quad);
  }
  // hornea la AO del campo que acaba de montarse en courseGroup
  function hornearAO(c) {
    AO.U.aoOn.value = 0;
    if (!c || !courseGroup || save.set.quality === 'baja') return;
    try {
      aoPreparar();
      const b = c.bounds, x0 = b.x0 - 1, z0 = b.z0 - 1, w = b.x1 - b.x0 + 2, h = b.z1 - b.z0 + 2;
      const ppu = Math.max(4, Math.min(12, Math.floor(1024 / Math.max(w, h))));
      const W = Math.min(1024, Math.ceil(w * ppu)), Ht = Math.min(1024, Math.ceil(h * ppu));
      const y0 = (b.y0 || 0) - 1, y1 = (b.y1 || 0) + 4;
      if (!AO.rtAlto || AO.rtAlto.width !== W || AO.rtAlto.height !== Ht) {
        if (AO.rtAlto) { AO.rtAlto.dispose(); AO.rtAO.dispose(); }
        AO.rtAlto = new THREE.WebGLRenderTarget(W, Ht, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
        AO.rtAO = new THREE.WebGLRenderTarget(W, Ht, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
      }
      // cámara desde arriba mirando hacia abajo: x → derecha, z → abajo de la imagen (v = 1 − z)
      const cam = AO.cam; cam.left = x0; cam.right = x0 + w; cam.top = -z0; cam.bottom = -(z0 + h);
      cam.position.set(0, y1 + 10, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.near = 1; cam.far = y1 - y0 + 20; cam.updateProjectionMatrix();
      AO.rango.set(y0, y1);
      // se pintan solo las mallas opacas del campo, con el material de altura
      const cambiados = [];
      courseGroup.traverse((o) => {
        if (!o.visible) return;
        if (o.userData.cielo) { cambiados.push([o, null]); o.visible = false; return; }
        if (o.isMesh && !(o.material && (o.material.transparent || o.material.isMeshBasicMaterial))) { cambiados.push([o, o.material]); o.material = o.userData.matAlto || AO.matAlto; }
        else if (o.isMesh || o.isLine || o.isPoints || o.isSprite) { cambiados.push([o, null]); o.visible = false; }
      });
      const rt0 = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), sh = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(AO.rtAlto); renderer.setClearColor(0x000000, 1); renderer.clear();
      renderer.render(courseGroup, cam);
      for (const [o, m] of cambiados) { if (m) o.material = m; else o.visible = true; }
      // pasada de AO (una sola vez)
      AO.matAO.uniforms.alto.value = AO.rtAlto.texture; AO.matAO.uniforms.texel.value.set(1 / W, 1 / Ht); AO.matAO.uniforms.ppu.value = ppu; AO.matAO.uniforms.rangoY.value = y1 - y0;
      renderer.setRenderTarget(AO.rtAO); renderer.render(AO.escenaQuad, cam);
      renderer.setRenderTarget(rt0); renderer.setClearColor(cc, ca); renderer.shadowMap.autoUpdate = sh;
      // de mundo a la textura: u = (x − x0)/w ; v = 1 − (z − z0)/h (el giro en v va en el shader)
      AO.U.aoTex.value = AO.rtAO.texture; AO.U.aoOrig.value.set(x0, z0, 1 / w, 1 / h); AO.U.aoOn.value = 1;
      // materiales del suelo y los muros
      courseGroup.traverse((o) => { if (o.isMesh && (o.userData.floor || ocluyentes.includes(o))) conAOHorneada(o.material); });
    } catch (e) { AO.U.aoOn.value = 0; console.warn('AO horneada desactivada:', e && e.message); }
  }
