// progression-runtime.js tal como vino en hoyo2000-progresion-v2.zip, guardado como referencia.
// El juego NO carga este archivo: usa su adaptación en juego/js/11b-fisica-mundos.js (mismas fórmulas,
// pero lee el hoyo de `course` en vez de `St` y registra las mallas con track() para liberarlas al cambiar de hoyo).

/* =====================================================================
 * Hoyo 2000 · Física por mundo y mecánicas nuevas (runtime del navegador)
 * ---------------------------------------------------------------------
 *   setPhysicsFor(hoyo)          al cargar cada hoyo
 *   surfaceExtra(bola, casilla, dt)  cinta transportadora y barro
 *   fieldForces(bola, dt, t)     imanes y agujeros negros
 *   buildFieldMeshes(hoyo, grupo, getTime)  mallas de imanes y agujeros
 *
 * Los hoyos sin `phys` (reto diario, comunidad, editor) usan PHYS_V1,
 * que reproduce exactamente las constantes actuales: no cambia ningún
 * récord ni hoyo publicado.
 * ===================================================================== */
const PHYS_V1 = { g: 9.8, slope: 7.056, fric: 1, wallE: 1, jump: 1, surf: {} };
let PHYS = PHYS_V1;

function setPhysicsFor(hole) {
  PHYS = hole && hole.phys ? hole.phys : PHYS_V1;
}

/* Cinta: la fricción actúa sobre la velocidad relativa a la cinta (como
 * ya haces con las plataformas). Barro: por debajo de 0,8 u/s la pelota
 * se queda clavada. */
const BELT_SPEED = 1.6;
function surfaceExtra(ball, cell, dt) {
  if (cell.type === 'belt') {
    const bx = cell.bdir[0] * BELT_SPEED, bz = cell.bdir[1] * BELT_SPEED;
    let rx = ball.vx - bx, rz = ball.vz - bz;
    const r = Math.hypot(rx, rz);
    if (r > 0) { const d = Math.min(r, 2.7 * dt); rx -= (rx / r) * d; rz -= (rz / r) * d; }
    ball.vx = rx + bx; ball.vz = rz + bz;
  } else if (cell.type === 'mud') {
    if (Math.hypot(ball.vx, ball.vz) < 0.8) { ball.vx = 0; ball.vz = 0; }
  }
}

/* Imán: atrae solo cuando su ciclo está encendido (sin(fase + 2πt/T) > 0).
 * Agujero negro: atrae siempre; si la pelota cae en el núcleo despacio,
 * se pierde ("fuera", +1 golpe, igual que caer del campo).
 * `t` es el tiempo de simulación que recibe el paso de física, así que
 * el bot y la guía de tiro ven exactamente lo mismo que el jugador. */
function fieldForces(ball, dt, t) {
  const h = typeof St !== 'undefined' ? St : null;
  if (!h || ball.air) return null;
  if (h.magnets) {
    for (const m of h.magnets) {
      if (Math.sin(m.phase + (t * 2 * Math.PI) / m.period) <= 0) continue;
      const dx = m.x - ball.x, dz = m.z - ball.z, d2 = dx * dx + dz * dz;
      if (d2 > m.r * m.r || Math.abs(ball.y - m.y) > 0.4) continue;
      const d = Math.sqrt(d2) || 1e-6, a = Math.min(12, m.k / Math.max(d2, 0.05));
      ball.vx += (dx / d) * a * dt; ball.vz += (dz / d) * a * dt;
    }
  }
  if (h.wells) {
    for (const w of h.wells) {
      const dx = w.x - ball.x, dz = w.z - ball.z, d2 = dx * dx + dz * dz;
      if (d2 > w.r * w.r || Math.abs(ball.y - w.y) > 0.4) continue;
      const d = Math.sqrt(d2) || 1e-6;
      if (d < w.core && Math.hypot(ball.vx, ball.vz) < 3) return 'fuera';
      const a = Math.min(16, w.k / Math.max(d2, 0.08));
      ball.vx += (dx / d) * a * dt; ball.vz += (dz / d) * a * dt;
    }
  }
  return null;
}

/* Mallas sencillas para imanes y agujeros negros. Se animan solas con
 * onBeforeRender usando el tiempo de simulación (getTime), para que el
 * encendido del imán que ve el jugador coincida con la física. */
function buildFieldMeshes(hole, group, getTime) {
  const fx = [];
  const ringMat = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false });
  for (const m of hole.magnets || []) {
    const g = new THREE.Group();
    g.position.set(m.x, m.y + 0.01, m.z);
    const horse = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 10, 20, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#e53935', roughness: 0.35, metalness: 0.6 }));
    horse.rotation.x = -Math.PI / 2; horse.position.y = 0.12; horse.rotation.z = Math.atan2(hole.hole.z - m.z, hole.hole.x - m.x);
    horse.castShadow = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(m.r - 0.04, m.r, 48), ringMat('#ff5252'));
    ring.rotation.x = -Math.PI / 2;
    g.add(horse, ring);
    ring.onBeforeRender = () => {
      const on = Math.sin(m.phase + (getTime() * 2 * Math.PI) / m.period) > 0;
      ring.material.opacity = on ? 0.35 + 0.15 * Math.sin(getTime() * 12) : 0.06;
      horse.material.emissive = horse.material.emissive || new THREE.Color();
      horse.material.emissive.set(on ? '#ff1744' : '#000000');
    };
    group.add(g); fx.push(g);
  }
  for (const w of hole.wells || []) {
    const g = new THREE.Group();
    g.position.set(w.x, w.y + 0.008, w.z);
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), new THREE.MeshBasicMaterial({ color: '#05030c' }));
    core.rotation.x = -Math.PI / 2;
    const swirl = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.62, 48, 1, 0, Math.PI * 1.6), ringMat('#7c4dff'));
    swirl.rotation.x = -Math.PI / 2; swirl.position.y = 0.002;
    const edge = new THREE.Mesh(new THREE.RingGeometry(w.r - 0.03, w.r, 64), ringMat('#b388ff'));
    edge.rotation.x = -Math.PI / 2;
    swirl.onBeforeRender = () => { swirl.rotation.z = -getTime() * 2.4; };
    g.add(core, swirl, edge);
    group.add(g); fx.push(g);
  }
  return fx;
}
