// Aviso «Hay una versión nueva»: el service worker nuevo se queda esperando (no se activa solo para no cambiar el
// código a mitad de partida). Cuando hay uno esperando se muestra un aviso; al pulsar «Actualizar» se activa y se
// recarga la página. Si el jugador no lo pulsa, la versión nueva entra sola la próxima vez que abra el juego.
export function vigilarVersion() {
  if (!('serviceWorker' in navigator)) return;
  const ok = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!ok) return;
  let recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (recargando) return; recargando = true; location.reload(); });
  const avisar = (sw) => {
    if (document.getElementById('avisoVersion')) return;
    const d = document.createElement('div'); d.id = 'avisoVersion'; d.setAttribute('role', 'status');
    d.innerHTML = '<span>Hay una versión nueva</span><button class="gbtn y" type="button">Actualizar</button><button class="iconbtn" type="button" aria-label="Más tarde">✕</button>';
    d.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top,0px));z-index:9000;display:flex;align-items:center;gap:10px;background:rgba(12,30,72,.92);color:#fff;padding:8px 10px 8px 16px;border-radius:16px;font:800 15px var(--f-ui,system-ui);box-shadow:0 6px 18px rgba(0,0,0,.35)';
    const [act, cerrar] = d.querySelectorAll('button');
    act.onclick = () => { sw.postMessage({ t: 'activar' }); act.disabled = true; };
    cerrar.onclick = () => d.remove();
    document.body.appendChild(d);
  };
  navigator.serviceWorker.getRegistration().then(function mirar(reg) {
    if (!reg) { setTimeout(() => navigator.serviceWorker.getRegistration().then(mirar), 3000); return; }
    if (reg.waiting && navigator.serviceWorker.controller) avisar(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const n = reg.installing; if (!n) return;
      n.addEventListener('statechange', () => { if (n.state === 'installed' && navigator.serviceWorker.controller) avisar(n); });
    });
    // busca versión nueva al volver a la pestaña y cada hora
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => { }); });
    setInterval(() => reg.update().catch(() => { }), 3600e3);
  });
}
