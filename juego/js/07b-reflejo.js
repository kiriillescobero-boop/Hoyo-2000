  // ================================================================ REFLEJO PLANAR DEL AGUA (bloque 5.4)
  // Lógica de three/examples/jsm/objects/Reflector.js (MIT): una cámara reflejada en el plano del agua, con plano de
  // recorte oblicuo, pinta la escena a media resolución en una textura que el shader del agua mezcla según el ángulo
  // (Fresnel). Solo en calidad alta, con el escalador en el paso 0, y se refresca uno de cada dos fotogramas.
  const REFLEJO = {
    U: { uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uReflY: { value: -999 } },
    rt: null, cam: new THREE.PerspectiveCamera(), y: null, cuadro: 0, mallas: [],
    _p: new THREE.Vector3(), _c: new THREE.Vector3(), _v: new THREE.Vector3(), _t: new THREE.Vector3(), _l: new THREE.Vector3(),
    _r: new THREE.Matrix4(), _pl: new THREE.Plane(), _cp: new THREE.Vector4(), _q: new THREE.Vector4(), N: new THREE.Vector3(0, 1, 0)
  };
  // al montar un hoyo: el plano es el del agua de las casillas más repetido; si no hay, el del mar
  function prepararReflejo(c, mallasAgua, ySea) {
    REFLEJO.mallas = mallasAgua; REFLEJO.U.uReflOn.value = 0;
    const cuenta = new Map(); for (const m of mallasAgua) { const k = Math.round(m.position.y * 100); cuenta.set(k, (cuenta.get(k) || 0) + 1); }
    let mejor = null, n = 0; for (const [k, v] of cuenta) if (k !== Math.round(ySea * 100) && v > n) { n = v; mejor = k / 100; }
    REFLEJO.y = mejor != null ? mejor : (ySea > -900 ? ySea : null);
    REFLEJO.U.uReflY.value = REFLEJO.y == null ? -999 : REFLEJO.y;
  }
  const reflejoActivo = () => REFLEJO.y != null && save.set.quality === 'alta' && perf.paso === 0 && renderMode === 'course' && !!course;
  function actualizarReflejo() {
    if (!reflejoActivo()) { REFLEJO.U.uReflOn.value = 0; return; }
    if ((REFLEJO.cuadro++ & 1) && REFLEJO.rt) return;   // uno de cada dos fotogramas
    const R0 = REFLEJO, cam = camera, P = R0._p.set(cam.position.x, R0.y, cam.position.z), cp = R0._c.setFromMatrixPosition(cam.matrixWorld);
    const vista = R0._v.subVectors(P, cp);
    if (vista.dot(R0.N) > 0) { R0.U.uReflOn.value = 0; return; }   // cámara por debajo del agua
    const s = renderer.getDrawingBufferSize(new THREE.Vector2()), W = Math.max(64, s.x >> 1), H = Math.max(64, s.y >> 1);
    if (!R0.rt || R0.rt.width !== W || R0.rt.height !== H) { if (R0.rt) R0.rt.dispose(); R0.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }); R0.U.uRefl.value = R0.rt.texture; }
    vista.reflect(R0.N).negate().add(P);
    R0._r.extractRotation(cam.matrixWorld);
    const mira = R0._l.set(0, 0, -1).applyMatrix4(R0._r).add(cp);
    const obj = R0._t.subVectors(P, mira).reflect(R0.N).negate().add(P);
    const vc = R0.cam; vc.position.copy(vista); vc.up.set(0, 1, 0).applyMatrix4(R0._r).reflect(R0.N); vc.lookAt(obj);
    vc.far = cam.far; vc.updateMatrixWorld(); vc.projectionMatrix.copy(cam.projectionMatrix);
    R0.U.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
    // plano de recorte oblicuo: lo que está por debajo del agua no se refleja
    R0._pl.setFromNormalAndCoplanarPoint(R0.N, P).applyMatrix4(vc.matrixWorldInverse);
    const clip = R0._cp.set(R0._pl.normal.x, R0._pl.normal.y, R0._pl.normal.z, R0._pl.constant), e = vc.projectionMatrix.elements, q = R0._q;
    q.x = (Math.sign(clip.x) + e[8]) / e[0]; q.y = (Math.sign(clip.y) + e[9]) / e[5]; q.z = -1; q.w = (1 + e[10]) / e[14];
    clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.003; e[14] = clip.w;
    // se pinta sin el agua (ni el jugador si está muy cerca de la superficie no importa) y sin actualizar sombras
    const ocultas = []; for (const m of R0.mallas) if (m.visible) { m.visible = false; ocultas.push(m); }
    const rt0 = renderer.getRenderTarget(), sa = renderer.shadowMap.autoUpdate, xr = renderer.xr.enabled;
    renderer.shadowMap.autoUpdate = false; renderer.xr.enabled = false;
    R0.U.uReflOn.value = 0;
    renderer.setRenderTarget(R0.rt); renderer.clear(); renderer.render(scene, vc);
    renderer.setRenderTarget(rt0); renderer.shadowMap.autoUpdate = sa; renderer.xr.enabled = xr;
    for (const m of ocultas) m.visible = true;
    R0.U.uReflOn.value = 1;
  }
