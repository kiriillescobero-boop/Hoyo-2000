  // ================================================================ posprocesado (3.4)
  // Solo en calidad alta y mientras el escalado automático no haya quitado efectos. La escena se dibuja en un destino
  // de coma flotante con MSAA (en vez de SMAA) y una única pasada final hace: bloom (solo Neón y Espacio, umbral 0,9),
  // tono ACES con la exposición del renderer, gradación de color por mundo y hora (lo que haría una LUT: saturación,
  // contraste y tinte de sombras y luces), viñeta suave y un tramado mínimo contra las bandas. La AO va horneada en
  // el suelo (5.3) en vez de N8AO, que en un móvil de gama media costaría más que todo lo demás junto.
  const GRADO = {
    'Isla Tropical': [1.1, 1.04, [0.97, 1.0, 1.04], [1.03, 1.01, 0.97]],
    'Pradera': [1.06, 1.03, [0.98, 1.0, 1.02], [1.03, 1.01, 0.96]],
    'Playa Dorada': [1.06, 1.03, [0.98, 0.99, 1.03], [1.05, 1.02, 0.94]],
    'Bosque': [0.98, 1.05, [0.95, 1.02, 0.98], [1.03, 1.02, 0.95]],
    'Desierto': [1.0, 1.06, [1.0, 0.97, 0.97], [1.07, 1.0, 0.9]],
    'Archipiélago': [1.1, 1.04, [0.96, 1.0, 1.05], [1.03, 1.01, 0.97]],
    'Nieve': [0.92, 1.03, [0.94, 0.99, 1.08], [1.01, 1.01, 1.0]],
    'Jardín Japonés': [1.02, 1.03, [0.98, 0.98, 1.03], [1.04, 0.99, 0.98]],
    'Ciudad': [0.9, 1.08, [0.95, 0.98, 1.06], [1.03, 1.01, 0.97]],
    'Volcán': [1.02, 1.1, [1.02, 0.95, 0.95], [1.08, 0.96, 0.88]],
    'Pantano': [0.88, 1.04, [0.95, 1.02, 0.95], [1.0, 1.02, 0.94]],
    'Cueva': [0.95, 1.08, [0.92, 0.96, 1.08], [1.04, 1.0, 0.95]],
    'Arrecife': [1.08, 1.03, [0.92, 1.02, 1.08], [1.02, 1.01, 0.98]],
    'Jungla': [1.1, 1.05, [0.95, 1.03, 0.96], [1.03, 1.02, 0.95]],
    'Ártico': [0.9, 1.04, [0.92, 0.98, 1.1], [1.0, 1.01, 1.02]],
    'Cañón': [1.02, 1.06, [0.98, 0.97, 1.0], [1.08, 0.98, 0.9]],
    'Castillo': [0.92, 1.06, [0.96, 0.97, 1.03], [1.03, 1.0, 0.95]],
    'Neón': [1.15, 1.1, [1.0, 0.92, 1.1], [1.0, 1.0, 1.02]],
    'Luna': [0.8, 1.12, [0.95, 0.97, 1.05], [1.02, 1.01, 1.0]],
    'Espacio': [1.1, 1.08, [0.92, 0.94, 1.1], [1.02, 1.0, 1.02]]
  };
  const BLOOM_MUNDOS = { 'Neón': 1, 'Espacio': 1 };
  const POST = { rt: null, brillo: null, blurA: null, w: 0, h: 0, roto: false, mats: null, quad: null, cam: null };
  const _tamPost = new THREE.Vector2();
  renderer.info.autoReset = false;
  const VERT_PLENO = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  function crearPost() {
    const gl2 = renderer.capabilities.isWebGL2 !== false;
    const op = { type: THREE.HalfFloatType, depthBuffer: false };
    POST.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: gl2 ? 4 : 0 });
    POST.brillo = new THREE.WebGLRenderTarget(4, 4, op); POST.blurA = new THREE.WebGLRenderTarget(4, 4, op);
    const brillo = new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, umbral: { value: 0.9 } }, depthTest: false, depthWrite: false, vertexShader: VERT_PLENO,
      fragmentShader: 'uniform sampler2D t; uniform float umbral; varying vec2 u; void main(){ vec3 c = texture2D(t, u).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(umbral, umbral + 0.5, l), 1.0); }'
    });
    const blur = new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, paso: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, vertexShader: VERT_PLENO,
      fragmentShader: ['uniform sampler2D t; uniform vec2 paso; varying vec2 u;',
        'void main(){ vec3 c = texture2D(t, u).rgb * 0.227027;',
        ' c += (texture2D(t, u + paso * 1.3846).rgb + texture2D(t, u - paso * 1.3846).rgb) * 0.316216;',
        ' c += (texture2D(t, u + paso * 3.2308).rgb + texture2D(t, u - paso * 3.2308).rgb) * 0.070270;',
        ' gl_FragColor = vec4(c, 1.0); }'].join('\n')
    });
    const final = new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, tB: { value: null }, bloom: { value: 0 }, e: { value: 1 }, sat: { value: 1 }, con: { value: 1 },
        somb: { value: new THREE.Vector3(1, 1, 1) }, luz: { value: new THREE.Vector3(1, 1, 1) }, vig: { value: 0.2 }, asp: { value: 1 } },
      depthTest: false, depthWrite: false, vertexShader: VERT_PLENO,
      fragmentShader: [
        'uniform sampler2D t; uniform sampler2D tB; uniform float bloom, e, sat, con, vig, asp; uniform vec3 somb, luz; varying vec2 u;',
        'vec3 rrt(vec3 v){ vec3 a = v*(v+0.0245786)-0.000090537; vec3 b = v*(0.983729*v+0.4329510)+0.238081; return a/b; }',
        'vec3 aces(vec3 c){ const mat3 I = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777);',
        ' const mat3 O = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);',
        ' c *= e/0.6; c = I*c; c = rrt(c); c = O*c; return clamp(c,0.0,1.0); }',
        'vec3 srgb(vec3 c){ return mix(c*12.92, pow(c, vec3(0.41666))*1.055-0.055, step(vec3(0.0031308), c)); }',
        'void main(){',
        ' vec3 c = texture2D(t, u).rgb;',
        ' if (bloom > 0.0) c += texture2D(tB, u).rgb * bloom;',
        ' vec3 s = srgb(aces(c));',
        ' float l = dot(s, vec3(0.2126, 0.7152, 0.0722));',
        ' s = mix(vec3(l), s, sat);',
        ' s = (s - 0.5) * con + 0.5;',
        ' s *= mix(somb, luz, smoothstep(0.1, 0.85, l));',
        ' vec2 q = (u - 0.5) * vec2(asp, 1.0); s *= 1.0 - vig * smoothstep(0.45, 1.15, length(q) * 1.25);',
        ' s += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;',
        ' gl_FragColor = vec4(clamp(s, 0.0, 1.0), 1.0);',
        '}'].join('\n')
    });
    POST.mats = { brillo, blur, final };
    POST.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), final); POST.quad.frustumCulled = false;
    POST.esc = new THREE.Scene(); POST.esc.add(POST.quad);
    POST.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  const postActivo = () => !POST.roto && save.set.quality === 'alta' && perf.paso === 0 && renderMode === 'course' && !!course;
  function pasada(mat, destino) { POST.quad.material = mat; renderer.setRenderTarget(destino); renderer.render(POST.esc, POST.cam); }
  function renderizarEscena() {
    renderer.info.reset();   // con autoReset = false, info cuenta el fotograma entero (escena + pasadas)
    if (!postActivo()) { renderer.render(scene, camera); return; }
    try {
      if (!POST.rt) crearPost();
      renderer.getDrawingBufferSize(_tamPost);
      const w = Math.max(1, _tamPost.x | 0), h = Math.max(1, _tamPost.y | 0);
      if (w !== POST.w || h !== POST.h) {
        POST.w = w; POST.h = h; POST.rt.setSize(w, h);
        const bw = Math.max(1, w >> 2), bh = Math.max(1, h >> 2); POST.brillo.setSize(bw, bh); POST.blurA.setSize(bw, bh);
      }
      const tema = course.theme, H = HORAS[!tema.stars && course.hora ? course.hora : 'dia'] || HORAS.dia;
      renderer.setRenderTarget(POST.rt); renderer.clear(); renderer.render(scene, camera);
      const M = POST.mats, F = M.final.uniforms, conBloom = !!BLOOM_MUNDOS[tema.name];
      if (conBloom) {
        M.brillo.uniforms.t.value = POST.rt.texture; pasada(M.brillo, POST.brillo);
        for (let k = 0; k < 2; k++) {
          M.blur.uniforms.t.value = POST.brillo.texture; M.blur.uniforms.paso.value.set((1 + k) / POST.brillo.width, 0); pasada(M.blur, POST.blurA);
          M.blur.uniforms.t.value = POST.blurA.texture; M.blur.uniforms.paso.value.set(0, (1 + k) / POST.brillo.height); pasada(M.blur, POST.brillo);
        }
      }
      const g = GRADO[tema.name] || [1.04, 1.03, [1, 1, 1], [1, 1, 1]];
      F.t.value = POST.rt.texture; F.tB.value = POST.brillo.texture; F.bloom.value = conBloom ? 0.5 : 0;
      F.e.value = renderer.toneMappingExposure; F.sat.value = g[0]; F.con.value = g[1];
      F.somb.value.set(g[2][0], g[2][1], g[2][2]); F.luz.value.set(g[3][0], g[3][1], g[3][2]);
      if (H.tinte && H.t > 0.15) { const tn = _pcol.set(H.tinte), k = (H.t - 0.15) * 0.6; F.luz.value.x *= 1 + (tn.r - 1) * k + k * 0.15; F.luz.value.y *= 1 + (tn.g - 1) * k; F.luz.value.z *= 1 + (tn.b - 1) * k; }
      F.vig.value = H === HORAS.atardecer ? 0.3 : 0.2; F.asp.value = w / h;
      pasada(M.final, null);
    } catch (e) {
      POST.roto = true; renderer.setRenderTarget(null); renderer.render(scene, camera);
      console.warn('Posprocesado desactivado:', e && e.message);
    }
  }
