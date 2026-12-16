  // ================================================================ MENÚ PRINCIPAL
  // coloca los botones de la izquierda (recompensas, ruleta, misiones…) en el hueco libre más grande,
  // en 1 o 2 columnas y más pequeños si no caben, para que nunca queden encima de otras cosas
  function layoutMenu() { }   // el menú v2 se coloca solo con CSS (grid, @container y clamp)

  function openMenu() {
    try { botStop(); specOff(); } catch (e) { }
    match.gen = (match.gen || 0) + 1; if (typeof auto !== 'undefined') auto.stop();
    state = 'menu'; mode = 'career'; showOffsetX = 0; showFit = false;
    screen('menu'); closeModal(); refreshTop();
    $('#playerName').value = save.name;
    menuRefresh();
    try { msDot(); socChalRefresh(); } catch (e) { }
  }
  function tickDaily() {
    const now = new Date(), mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), s = Math.floor((mid - now) / 1000);
    const hms = `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    const done = save.daily['d' + dayIndex()];
    $('#dailySub').textContent = done ? `Hecho (${done}) · ${hms}` : `Reinicio: ${hms}`;
  }
  setInterval(tickDaily, 1000); tickDaily();
  $('#playerName').addEventListener('change', (e) => { save.name = (e.target.value || '').trim().slice(0, 16) || save.name; e.target.value = save.name; persist(); refreshTop(); });
  $('#btnEditName').onclick = () => { $('#playerName').focus(); $('#playerName').select(); };

  function openRewards() {
    const today = dayIndex(), can = save.rewards.last !== today;
    let streak = save.rewards.streak;
    if (can && save.rewards.last !== today - 1) streak = 0;
    const idx = can ? streak % 7 : (streak - 1 + 7) % 7;
    let html = '<div class="center"><span class="ribbon">Recompensas diarias</span></div><div class="days" style="margin-top:16px">';
    for (let d = 0; d < 7; d++) {
      const done = d < idx || (!can && d === idx), isToday = can && d === idx;
      html += `<div class="day${d === 6 ? ' big' : ''}${done ? ' done' : ''}${isToday ? ' today' : ''}"><div class="dn">Día ${d + 1}</div><div class="em">${ico(d === 6 ? 'regalo' : 'monedas')}</div><div>${DAILY[d]}</div></div>`;
    }
    html += '</div>';
    modal(html, [{ label: can ? 'Reclamar' : 'Vuelve mañana', cls: 'g', disabled: !can, fn: () => {
      save.rewards.streak = streak + 1; save.rewards.last = today; addCoins(DAILY[idx]); Snd.coin(); persist();
      rewardPopup(DAILY[idx]); giftRefresh(); msMax('streakBest', save.rewards.streak); msAfter();
    } }]);
  }
  function rewardPopup(n) { modal(`<div class="center"><span class="ribbon">Recompensas</span><div style="font-size:64px;margin:16px 0 6px;color:#ffd54f">${ico('monedas')}</div><div style="font-size:28px;font-weight:900">+${n}</div></div>`, [{ label: 'OK', fn: () => { } }], true); }
  function openWheel() {
    const can = save.wheel.last !== dayIndex();
    const m = modal(`<div class="center"><span class="ribbon">Ruleta de la suerte</span></div><div class="wheelwrap" style="margin-top:18px"><div class="ptr"></div><canvas id="wheelCv" width="680" height="680"></canvas><button class="gbtn g spin" id="spinBtn" ${can ? '' : 'disabled'}>Girar</button></div><div class="center" style="margin-top:8px;color:#bcd3ff;font-weight:700">${can ? 'Un giro gratis cada día' : 'Ya has girado hoy. ¡Vuelve mañana!'}</div>`, []);
    const cv = m.querySelector('#wheelCv'), c = cv.getContext('2d');
    let rot = 0;
    const draw = () => {
      const S = 680, r = 320; c.clearRect(0, 0, S, S); c.save(); c.translate(S / 2, S / 2); c.rotate(rot);
      c.beginPath(); c.arc(0, 0, r + 14, 0, TAU); c.fillStyle = '#e8eefc'; c.fill();
      for (let i = 0; i < 8; i++) {
        const a0 = -Math.PI / 2 - Math.PI / 8 + i * TAU / 8;
        c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r, a0, a0 + TAU / 8); c.closePath(); c.fillStyle = i % 2 ? '#2f7fe8' : '#1f62c9'; c.fill();
        c.save(); c.rotate(a0 + TAU / 16); c.fillStyle = '#ffc107'; c.beginPath(); c.arc(r * 0.72, 0, 30, 0, TAU); c.fill(); c.strokeStyle = '#b36b00'; c.lineWidth = 5; c.stroke();
        c.fillStyle = '#fff'; c.font = '800 40px Nunito, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.translate(r * 0.45, 0); c.rotate(Math.PI / 2); c.fillText(WHEEL[i], 0, 0); c.restore();
      }
      for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 - Math.PI / 8 + i * TAU / 8; c.fillStyle = '#c7d4ef'; c.beginPath(); c.arc(Math.cos(a) * (r + 7), Math.sin(a) * (r + 7), 8, 0, TAU); c.fill(); }
      c.restore();
    };
    draw();
    const btn = m.querySelector('#spinBtn');
    if (btn) btn.onclick = () => {
      if (save.wheel.last === dayIndex()) return;
      save.wheel.last = dayIndex(); persist(); giftRefresh();
      Snd.init(); btn.disabled = true; btn.style.visibility = 'hidden';
      const prize = Math.floor(Math.random() * 8), turns = 5 + Math.floor(Math.random() * 2);
      const target = turns * TAU - prize * TAU / 8 + (Math.random() - 0.5) * (TAU / 8) * 0.7;
      const t0 = performance.now(), dur = 4500; let lastSeg = -1;
      const anim = (now) => {
        const f = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - f, 3);
        rot = target * e; draw();
        const seg = Math.floor((rot + Math.PI / 8) / (TAU / 8)); if (seg !== lastSeg) { lastSeg = seg; Snd.tick(); }
        if (f < 1) requestAnimationFrame(anim);
        else { addCoins(WHEEL[prize]); Snd.coin(); msEv('wheel'); msAfter(); setTimeout(() => rewardPopup(WHEEL[prize]), 500); }
      };
      requestAnimationFrame(anim);
    };
  }

