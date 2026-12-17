  // ================================================================ guardado
  // v4: carrera de la progresión v2. Los hoyos de cada número son otros, así que al pasar de un guardado anterior
  // se conservan estrellas, monedas, desbloqueos y todo lo demás, y se borran los mejores golpes de cada hoyo de la carrera.
  // El guardado anterior (hoyo2000_v3) se deja tal cual en el navegador por si hay que volver atrás.
  const SAVE_KEY = 'hoyo2000_v4', SAVE_PROG = 3;   // 3: hoyos de la carrera v3 (más difíciles campo a campo): se borran los mejores golpes
  function migrarProg(s) {
    if (!s || typeof s !== 'object' || s.prog === SAVE_PROG) return s;
    for (const k in (s.holes || {})) if (s.holes[k] && typeof s.holes[k] === 'object') delete s.holes[k].s;
    s.prog = SAVE_PROG;
    return s;
  }
  const defaults = {
    prog: 3, name: 'Jugador' + Math.floor(100 + Math.random() * 900), coins: 250, xp: 0, level: 1,
    holes: {}, daily: {}, owned: { hat: ['none', 'gorra'], face: ['none', 'feliz', 'contento'], trail: ['ninguna', 'basica'], paint: ['custom', 'blanco'], acc: ['none'] },
    eq: { hat: 'gorra', face: 'none', trail: 'basica', paint: 'custom', acc: 'none' }, colors: { ball: '#f5f5f5', trailA: '#53e6ff', trailB: '#ff5c8a' },
    rewards: { last: -1, streak: 0 }, wheel: { last: -1 }, editor: [], edDraft: null, mundos: {},
    set: { sound: true, music: true, vol: 0.6, mvol: 0.35, sens: 1, invert: false, control: 'drag', quality: 'alta', shadows: true, guide: false, hints: true, vib: true }
  };
  let save = JSON.parse(JSON.stringify(defaults));
  function normSave(s) { s = migrarProg(s); let save = JSON.parse(JSON.stringify(defaults)); save = Object.assign(JSON.parse(JSON.stringify(defaults)), s); save.rewards = Object.assign({}, defaults.rewards, s.rewards || {}); save.wheel = Object.assign({}, defaults.wheel, s.wheel || {}); if (!save.holes || typeof save.holes !== 'object') save.holes = {}; if (!Array.isArray(save.editor)) save.editor = []; save.set = Object.assign({}, defaults.set, s.set || {}); save.owned = Object.assign({}, defaults.owned, s.owned || {}); save.eq = Object.assign({}, defaults.eq, s.eq || {}); save.colors = Object.assign({}, defaults.colors, s.colors || {}); for (const k in defaults.owned) if (!Array.isArray(save.owned[k])) save.owned[k] = defaults.owned[k].slice(); for (const k of ['hat', 'face', 'trail', 'paint']) { const L = { hat: HATS, face: FACES, trail: TRAILS, paint: PAINTS }[k]; if (!L.some(x => x.id === save.eq[k])) save.eq[k] = defaults.eq[k]; } return save; }
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY)) || JSON.parse(localStorage.getItem('hoyo2000_v3'));
    if (s) save = normSave(s);
    else { const old = JSON.parse(localStorage.getItem('hoyo2000_v1')); if (old && old.holes) save.holes = migrarProg({ holes: old.holes }).holes; }
  } catch (e) { }
  function persist() { if (typeof ACC !== 'undefined' && ACC.applying) return; save.savedAt = Date.now(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { } try { accDirty(); } catch (e) { } }
