  // ================================================================ instalar como app (Android, iPhone y ordenador)
  let installEv = null;
  const isApp = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const webOK = location.protocol === 'https:' || location.hostname === 'localhost';
  // solo en móviles y tablets: en el ordenador no se ofrece instalar
  const isMobileDev = /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // ya no hay botón fijo en el menú: el aviso aparece en el menú cuando se ha terminado el primer campo (installRefresh)
  function installPuede() { return webOK && isMobileDev && !isApp() && !!(installEv || isIOS); }
  function installBtn() { try { installRefresh(); } catch (e) { } }
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEv = e; installBtn(); });
  addEventListener('appinstalled', () => { installEv = null; installBtn(); toast('¡Instalado! Ya lo tienes en la pantalla de inicio', 2600); });
  async function installAhora() {
    if (installEv) { const e = installEv; installEv = null; e.prompt(); try { await e.userChoice; } catch (err) { } installBtn(); return; }
    modal(`<h2>Instalar en el iPhone</h2><div class="center" style="font-size:16px;line-height:1.6">1. Abre esta página en <b>Safari</b>.<br>2. Pulsa el botón <b>Compartir</b> (el cuadrado con la flecha hacia arriba).<br>3. Elige <b>«Añadir a pantalla de inicio»</b>.<br>4. Pulsa <b>Añadir</b>.</div><div class="center" style="color:#bcd3ff;margin-top:8px">Se abrirá a pantalla completa, como una app.</div>`, [{ label: 'Vale', cls: 'y', fn: () => { } }]);
  }
  installBtn();
  if (webOK && 'serviceWorker' in navigator) addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { }); });
  accBtn();

  $('#btnMenu').onclick = () => { Snd.click(); pauseMenu(); };
  $('#btnCam').onclick = () => { Snd.click(); toggleCam(); };
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (b) b.blur(); });
  document.addEventListener('pointerdown', () => Snd.init(), { once: true });


