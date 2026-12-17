  // ================================================================ putter (auditoría final)
  // Un palo de minigolf hecho por código: se coloca detrás de la bola mirando hacia donde se apunta, retrocede con la
  // fuerza mientras se apunta (como el swing de verdad) y, al golpear, pasa por la bola y acompaña el golpe antes de
  // desvanecerse. Es solo visual: la física y el momento del golpe no cambian. Se crea una vez al cargar (no se crean
  // mallas durante la partida) y se esconde fuera del hoyo, en repeticiones, con la cámara cenital y para los rivales.
  const PALO = { g: null, cabeza: null, vara: null, puno: null, t: -1, dx: 0, dz: 1, pot: 0, atras: 0, vis: 0, ox: 0, oz: 0, rAng: 9, rX: 0, rZ: 0, tope: 9 };
  {
    const g = new THREE.Group(); g.visible = false;
    const metal = new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.85, roughness: 0.28 });
    const goma = new THREE.MeshStandardMaterial({ color: 0x1d2330, metalness: 0, roughness: 0.75 });
    const acento = new THREE.MeshStandardMaterial({ color: 0xffc928, metalness: 0.2, roughness: 0.4 });
    // cabeza: bloque con los cantos redondeados (caja biselada) y una línea de puntería amarilla encima
    const cab = new THREE.Group();
    const cuerpo = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.075, 1, 1, 1), metal); cuerpo.castShadow = true; cab.add(cuerpo);
    const linea = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.004, 0.065), acento); linea.position.y = 0.042; cab.add(linea);
    const cuello = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.07, 8), metal); cuello.position.set(-0.1, 0.07, 0); cab.add(cuello);
    g.add(cab);
    const vara = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 1, 8), metal); vara.castShadow = true; g.add(vara);
    const puno = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.017, 0.24, 10), goma); puno.castShadow = true; g.add(puno);
    g.traverse((o) => { if (o.isMesh) { o.renderOrder = 1; } });
    scene.add(g);
    Object.assign(PALO, { g, cabeza: cab, vara, puno });
  }
  const _pRay = new THREE.Raycaster(); const _pH = new THREE.Vector3(), _pG = new THREE.Vector3(), _pD = new THREE.Vector3(), _pQ = new THREE.Quaternion(), _pY = new THREE.Vector3(0, 1, 0);
  // al golpear (12-golpes-y-eventos.js → shoot): empieza el swing hacia delante desde donde estaba la cabeza
  function paloGolpe(dx, dz, power) { PALO.t = 0; PALO.dx = dx; PALO.dz = dz; PALO.pot = power; PALO.ox = ball.x; PALO.oz = ball.z; PALO.oy = ball.y; }
  function paloFrame(dt) {
    const P = PALO; if (!P.g) return;
    const apuntando = state === 'play' && !ball.moving && course && player && player.root.visible && cam.mode !== 'top' && !(cam.vuelo > 0) && !botDrv.on && mode !== 'preview';
    let dx, dz, atras, bx, by, bz;
    if (P.t >= 0) {   // swing: 0,09 s hasta la bola y 0,18 s de acompañamiento, luego se desvanece en 0,3 s
      P.t += dt; dx = P.dx; dz = P.dz; bx = P.ox; by = P.oy; bz = P.oz;
      const a0 = P.atras, fin = -(0.06 + 0.14 * P.pot);
      atras = P.t < 0.09 ? a0 + (0 - a0) * Math.pow(P.t / 0.09, 2) : 0 + (fin - 0) * Math.min(1, (P.t - 0.09) / 0.18);
      P.vis = P.t < 0.27 ? 1 : Math.max(0, 1 - (P.t - 0.27) / 0.3);
      if (P.vis <= 0) P.t = -1;
    } else if (apuntando) {
      const power = aim.dragging ? aim.dragPower : aim.power;
      dx = Math.sin(aim.angle); dz = Math.cos(aim.angle); bx = ball.x; by = ball.y; bz = ball.z;
      // tope del retroceso: un rayo (solo cuando cambia la dirección o la bola) contra muros y escalones, para no atravesarlos
      if (Math.abs(aim.angle - P.rAng) > 0.004 || bx !== P.rX || bz !== P.rZ) {
        P.rAng = aim.angle; P.rX = bx; P.rZ = bz;
        _pRay.ray.origin.set(bx, by - R + 0.06, bz); _pRay.ray.direction.set(-dx, 0, -dz); _pRay.far = R + 0.5;
        const h = ocluyentes.length ? _pRay.intersectObjects(ocluyentes, false) : [];
        P.tope = h.length ? Math.max(0, h[0].distance - R - 0.045 - 0.05) : 9;
      }
      const quiere = Math.min(P.tope, (aim.dragging || aimKeys) ? 0.05 + 0.23 * power : 0.03);   // reposo: la cabeza casi toca la bola
      P.atras += (quiere - P.atras) * Math.min(1, dt * 14);
      atras = P.atras; P.vis = Math.min(1, P.vis + dt * 4);
    } else { P.vis = Math.max(0, P.vis - dt * 6); if (P.vis <= 0) { P.g.visible = false; return; } dx = P.dx; dz = P.dz; bx = P.ox; by = P.oy; bz = P.oz; atras = P.atras; }
    if (P.t < 0 && apuntando) { P.dx = dx; P.dz = dz; P.ox = bx; P.oy = by; P.oz = bz; }
    // cabeza detrás de la bola (contra la dirección del golpe); al retroceder sube un poco (arco del péndulo)
    const sueloY = by - R, dist = R + 0.045 + Math.max(0, atras);
    _pH.set(bx - dx * dist, sueloY + 0.041 + Math.max(0, atras) * Math.max(0, atras) * 0.6, bz - dz * dist);
    if (atras < 0) _pH.set(bx - dx * (R + 0.045 + atras), sueloY + 0.041 + atras * atras * 0.8, bz - dz * (R + 0.045 + atras));
    P.cabeza.position.copy(_pH); P.cabeza.rotation.set(0, Math.atan2(dx, dz), 0);
    // empuñadura: a un lado de la bola (donde estaría el jugador) y en alto; la vara une el cuello con ella
    const px = dz, pz = -dx;   // perpendicular a la dirección del golpe
    _pG.set(bx - px * 0.36 - dx * 0.12, sueloY + 0.72, bz - pz * 0.36 - dz * 0.12);
    const cuelloX = _pH.x - px * 0.1, cuelloY = _pH.y + 0.1, cuelloZ = _pH.z - pz * 0.1;
    _pD.set(_pG.x - cuelloX, _pG.y - cuelloY, _pG.z - cuelloZ); const L = _pD.length(); _pD.multiplyScalar(1 / L);
    _pQ.setFromUnitVectors(_pY, _pD);
    P.vara.position.set(cuelloX + _pD.x * L / 2, cuelloY + _pD.y * L / 2, cuelloZ + _pD.z * L / 2); P.vara.quaternion.copy(_pQ); P.vara.scale.set(1, L, 1);
    P.puno.position.set(_pG.x - _pD.x * 0.11, _pG.y - _pD.y * 0.11, _pG.z - _pD.z * 0.11); P.puno.quaternion.copy(_pQ);
    P.g.visible = P.vis > 0.02;
    const s = 0.6 + 0.4 * P.vis; P.g.scale.setScalar(1); P.cabeza.scale.setScalar(s);
    P.g.traverse((o) => { if (o.isMesh) { o.material.transparent = P.vis < 0.99; o.material.opacity = P.vis; } });
  }
  {
    const shootBase = shoot;
    shoot = function (dx, dz, power, byBot) {
      const antes = ball.moving, r = shootBase.apply(this, arguments);
      if (!antes && ball.moving && !byBot && PALO.vis > 0.3) paloGolpe(dx, dz, power);
      return r;
    };
  }
