/* Love Drive: лёгкая 8-битная игра, вид сверху (как в самых первых GTA, только мирная).
   Ездите по городу, собирайте ❤ и 🎁 за 60 секунд, не врезайтесь в чужие машины.
   Холст 160×144 пикселя, масштабируется стилями; карта рисуется один раз, поэтому игра почти не греет телефон. */
const Arcade = (() => {
  const W = 160, H = 144, T = 8, MAP = 43, PX = MAP * T, BLOCKS = 5, STORE = 'nm-arcade';
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];          // 0 восток, 1 юг, 2 запад, 3 север
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hs = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  // ---- карта ----
  const isRoad = (tx, ty) => tx % 8 < 3 || ty % 8 < 3;
  const LAYOUTS = [
    { id: 'city', name: '🏙️ Центр', w: [0.2, 0.27, 0.35, 0.42] },
    { id: 'resort', name: '🌴 Курорт', w: [0.3, 0.5, 0.6, 0.68] },
    { id: 'old', name: '🏘️ Старый квартал', w: [0.05, 0.1, 0.2, 0.5] }
  ];
  let LAY = LAYOUTS[0], SEED = 0;
  const TOWN_PALS = {
    base: { road: '#34344a', walk: '#9a9ab2', walk2: '#85859c', line: '#e8c547', roofs: null },
    harbor: { road: '#34344a', walk: '#9a9ab2', walk2: '#85859c', line: '#e8c547', roofs: ['#5b86e0', '#3f9ac8', '#7a64d8', '#e3a43f', '#d6506f', '#3fa78f'] },
    tropic: { road: '#4a4a5c', walk: '#e2d2ae', walk2: '#c9b88e', line: '#ffffff', roofs: ['#ff7aa8', '#ffb454', '#5ad1c8', '#ffd84a', '#8fe06a', '#ff8a5c'] },
    brick: { road: '#3a3636', walk: '#8a7a6a', walk2: '#6e6052', line: '#cfc09a', roofs: ['#a8442e', '#8a3a28', '#b86a3a', '#6a4a3a', '#c28a54', '#7a3a2a'] },
    neon: { road: '#242438', walk: '#6a6a92', walk2: '#55557a', line: '#ff5fc8', roofs: ['#b04fff', '#2fd6ff', '#ff4f9a', '#4fffa8', '#ffd23f', '#6a7aff'] },
    sun: { road: '#3e3a44', walk: '#d8b890', walk2: '#bf9a70', line: '#f2e6c0', roofs: ['#ff9f43', '#ee6a5a', '#ffd166', '#06b6a8', '#e07a5f', '#f4a261'] }
  };
  let PAL = TOWN_PALS.base;
  const blockKind = (bx, by) => { const r = hs(bx + 7 + SEED, by + 3), w = LAY.w; return r < w[0] ? 'park' : r < w[1] ? 'pond' : r < w[2] ? 'plaza' : r < w[3] ? 'market' : 'house'; };
  const solidKind = (kind, tx, ty) => {
    const ox = tx % 8, oy = ty % 8;
    if (kind === 'park') return isTree(tx, ty);
    if (kind === 'pond') return true;
    if (kind === 'plaza') return ox >= 4 && ox <= 6 && oy >= 4 && oy <= 6;
    if (kind === 'market') return ox === 4 || ox === 6;
    return true;
  };
  const isTree = (tx, ty) => hs(tx, ty) < 0.2;
  function solidAt(x, y) {
    const tx = Math.floor(x / T), ty = Math.floor(y / T);
    if (tx < 0 || ty < 0 || tx >= MAP || ty >= MAP) return true;
    if (isRoad(tx, ty)) return false;
    const bx = Math.floor(tx / 8), by = Math.floor(ty / 8);
    return solidKind(blockKind(bx, by), tx, ty);
  }
  const grassAt = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); return tx >= 0 && ty >= 0 && tx < MAP && ty < MAP && !isRoad(tx, ty); };
  const ROOF = ['#d6506f', '#5b86e0', '#e3a43f', '#7a64d8', '#3fa78f', '#c86a3c'];
  let mapCanvas = null; const maps = {};
  const THEMES = [
    { id: 'day', name: '☀️ День', need: 0, tint: null },
    { id: 'sunset', name: '🌇 Закат', need: 8, tint: '#ffb58a' },
    { id: 'night', name: '🌙 Ночь', need: 15, tint: '#5560a8' }
  ];
  const useLayout = () => { LAY = LAYOUTS.find(l => l.id === store.layout) || LAYOUTS[0]; };
  const getMap = id => { useLayout(); const key = LAY.id + '|' + id; return maps[key] || (maps[key] = buildMap((THEMES.find(t => t.id === id) || THEMES[0]).tint)); };
  const disc = (g, cx, cy, r, col) => { g.fillStyle = col; for (let dy = -r; dy <= r; dy++) { const w = Math.floor(Math.sqrt(r * r - dy * dy + 0.5)); g.fillRect(cx - w, cy + dy, 2 * w + 1, 1); } };
  function drawSpecial(g, kind, x0, y0, bx, by) {
    g.fillStyle = PAL.walk; g.fillRect(x0, y0, 40, 40);
    if (kind === 'pond') {
      g.fillStyle = '#7c7c94'; g.fillRect(x0, y0, 40, 40);
      g.fillStyle = '#2f74c0'; g.fillRect(x0 + 2, y0 + 2, 36, 36);
      for (let i = 0; i < 36; i += 3) for (let j = 0; j < 36; j += 3) if (hs(i + x0, j + y0) < 0.22) { g.fillStyle = '#5aa0e0'; g.fillRect(x0 + 2 + i, y0 + 2 + j, 3, 1); }
      for (let n = 0; n < 4; n++) { const px = x0 + 6 + Math.floor(hs(bx * 9 + n, by) * 26), py = y0 + 6 + Math.floor(hs(bx, by * 9 + n) * 26); disc(g, px, py, 2, '#3d9a55'); g.fillStyle = '#ff9fc4'; g.fillRect(px, py, 1, 1); }
      g.fillStyle = '#8a5a30'; g.fillRect(x0 + 17, y0 + 33, 6, 5); g.fillStyle = '#6a4220'; g.fillRect(x0 + 17, y0 + 37, 6, 1);
    } else if (kind === 'plaza') {
      for (let i = 0; i < 40; i += 8) for (let j = 0; j < 40; j += 8) { g.fillStyle = ((i + j) / 8) % 2 ? '#d8c9a8' : '#c9b99a'; g.fillRect(x0 + i, y0 + j, 8, 8); }
      disc(g, x0 + 20, y0 + 20, 13, '#8a8aa6'); disc(g, x0 + 20, y0 + 20, 11, '#4a9be0'); disc(g, x0 + 20, y0 + 20, 6, '#79bdf5'); disc(g, x0 + 20, y0 + 20, 2, '#ffffff');
      g.fillStyle = '#fff'; g.fillRect(x0 + 19, y0 + 15, 2, 3);
      for (const [dx, dy] of [[3, 3], [33, 3], [3, 33], [33, 33]]) { g.fillStyle = '#6a4a2a'; g.fillRect(x0 + dx, y0 + dy, 4, 4); g.fillStyle = '#2f7d41'; g.fillRect(x0 + dx + 1, y0 + dy - 1, 2, 2); }
    } else {
      g.fillStyle = '#b3a58c'; g.fillRect(x0, y0, 40, 40);
      const A = ['#ff6f91', '#ffc83a', '#5ab8ff', '#8dd96a'];
      for (const sx of [8, 24]) {
        const c = A[Math.floor(hs(bx * 5 + sx, by) * A.length)];
        for (let y = 0; y < 40; y += 4) { g.fillStyle = (y / 4) % 2 ? c : '#fff6e6'; g.fillRect(x0 + sx, y0 + y, 8, 4); }
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x0 + sx + 7, y0, 1, 40);
      }
      for (const [dx, dy] of [[1, 6], [17, 24], [33, 12], [34, 30]]) { g.fillStyle = '#8a5a30'; g.fillRect(x0 + dx, y0 + dy, 5, 5); g.fillStyle = '#c28a50'; g.fillRect(x0 + dx, y0 + dy, 5, 1); }
    }
  }
  function buildMap(tint) {
    const c = document.createElement('canvas'); c.width = c.height = PX;
    const g = c.getContext('2d');
    g.fillStyle = PAL.road; g.fillRect(0, 0, PX, PX);                    // асфальт
    for (let k = 0; k < BLOCKS; k++) {                                     // разметка
      const o = k * 64 + 12;
      g.fillStyle = PAL.line;
      for (let p = 0; p < PX; p += 8) {
        if (!isRoad(Math.floor(o / T), Math.floor(p / T)) || (p % 64) < 24) continue;
        g.fillRect(o - 1, p, 1, 4);
        g.fillRect(p, o - 1, 4, 1);
      }
    }
    for (let by = 0; by < BLOCKS; by++) for (let bx = 0; bx < BLOCKS; bx++) {
      const x0 = bx * 64 + 24, y0 = by * 64 + 24;
      const kind = blockKind(bx, by);
      if (kind === 'pond' || kind === 'plaza' || kind === 'market') drawSpecial(g, kind, x0, y0, bx, by);
      else if (kind === 'park') {
        g.fillStyle = '#3d8c4a'; g.fillRect(x0, y0, 40, 40);
        for (let i = 0; i < 40; i += 4) for (let j = 0; j < 40; j += 4) if (hs(i + x0, j + y0) < 0.2) { g.fillStyle = '#4aa05a'; g.fillRect(x0 + i, y0 + j, 2, 2); }
        for (let ty = y0 / T; ty < y0 / T + 5; ty++) for (let tx = x0 / T; tx < x0 / T + 5; tx++) if (isTree(tx, ty)) {
          g.fillStyle = '#1f5a2e'; g.fillRect(tx * T + 1, ty * T + 1, 6, 6);
          g.fillStyle = '#2f7d41'; g.fillRect(tx * T + 2, ty * T + 1, 3, 3);
          g.fillStyle = '#5a3a22'; g.fillRect(tx * T + 3, ty * T + 6, 2, 2);
        }
      } else {
        g.fillStyle = PAL.walk; g.fillRect(x0, y0, 40, 40);                // тротуар
        g.fillStyle = PAL.walk2; g.fillRect(x0, y0 + 39, 40, 1); g.fillRect(x0 + 39, y0, 1, 40);
        const RF = PAL.roofs || ROOF, col = RF[Math.floor(hs(bx + SEED, by) * RF.length)];
        g.fillStyle = '#20202e'; g.fillRect(x0 + 6, y0 + 8, 30, 30);      // тень
        g.fillStyle = col; g.fillRect(x0 + 4, y0 + 4, 30, 30);
        g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x0 + 4, y0 + 4, 30, 2); g.fillRect(x0 + 4, y0 + 4, 2, 30);
        g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x0 + 4, y0 + 32, 30, 2); g.fillRect(x0 + 32, y0 + 4, 2, 30);
        g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x0 + 10, y0 + 10, 8, 6); g.fillRect(x0 + 22, y0 + 20, 8, 8);
      }
    }
    if (tint) { g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(0, 0, PX, PX); }
    return c;
  }

  // ---- спрайты (смотрят вверх), буквы — цвета ----
  const CAR = ['.YppY.', 'DpppPD', 'DWWWWD', 'pWWWWp', 'PPPPPP', 'PPPPPP', 'pWWWWp', 'DPPPPD', 'DPPPPD', '.RppR.'];
  const HEART = ['.xx.xx.', 'xxxxxxx', 'xxxxxxx', '.xxxxx.', '..xxx..', '...x...'];
  const GIFT = ['..x.x..', '.xx.xx.', 'rrrrrrr', 'rrrwrrr', 'rrrwrrr', 'rrrwrrr', 'rrrrrrr'];
  const carColors = body => ({ P: body[0], p: body[1], D: '#15151f', W: '#8fd0ff', Y: '#fff3a0', R: '#ff3b3b' });
  const CARS = [
    { id: 0, name: 'Розовая', need: 0, c: ['#ff4f9a', '#ff8cc0'] },
    { id: 1, name: 'Синяя', need: 30, c: ['#2f7bff', '#7fb0ff'] },
    { id: 2, name: 'Золотая', need: 80, c: ['#ffc83a', '#ffe38a'] },
    { id: 3, name: 'Мятная', need: 150, c: ['#2fd6a0', '#8cf0d0'] },
    { id: 4, name: 'Фиолетовая', need: 250, c: ['#9a5cff', '#c9a8ff'] }
  ];
  const PALS = CARS.map(c => carColors(c.c));
  const GHOST_ME = carColors(['#ffffff', '#dfe6ff']), GHOST_PARTNER = carColors(['#59f0ff', '#b4f8ff']);
  const HOUSE = ['...rr...', '..rrrr..', '.rrrrrr.', 'rrrrrrrr', 'wwwwwwww', 'wwbbwwdw', 'wwbbwwdw'], HP2 = { r: '#ff4f6d', w: '#fff1d6', b: '#5ab8ff', d: '#7a4a2a' };
  const TRAFFIC = [['#4f8dff', '#8cb4ff'], ['#ffb15c', '#ffd199'], ['#8dff7a', '#c1ffb5'], ['#c28bff', '#dcbcff'], ['#f2f2f2', '#ffffff']].map(carColors);

  let cv, ctx, wrap, over, raf = 0, last = 0, acc = 0, mounted = false;
  const keys = { left: false, right: false, gas: false, brake: false, axis: 0 };
  const steerNow = () => Math.max(-1, Math.min(1, (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + keys.axis));
  const gasOn = () => keys.gas || (store.auto && !keys.brake);
  let store = { best: 0, bestD: 0, mute: false, theme: 'day', car: 0, mode: 'date', layout: 'city', ctl: 'wheel', auto: false };
  try { Object.assign(store, JSON.parse(localStorage.getItem(STORE)) || {}); } catch (e) { /* пусто */ }
  const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(store)); } catch (e) { /* пусто */ } };

  // ---- состояние игры ----
  let state = 'title', car, traffic = [], pickups = [], score = 0, time = 60, shake = 0, tick = 0, camX = 0, camY = 0, pop = [];
  let players = 1, turn = 0, scores = [0, 0];
  let deliv = { stage: 0, home: null }, rec = [], frames = 0, ghosts = { mine: null, theirs: null };
  const unlock = { best: () => Math.max(store.best, store.bestD || 0), total: () => { try { return Us.stats().total || 0; } catch (e) { return 0; } } };
  const okTheme = t => unlock.best() >= t.need, okCar = c => unlock.total() >= c.need;
  const bestKey = () => store.mode === 'deliver' ? 'bestD' : store.mode === 'road' ? 'bestR' : 'best';
  const bestNow = () => store[bestKey()] || 0;

  function resetCar() { car = { x: 140, y: 140, a: 0, v: 0, inv: 0 }; }
  const roadSpot = () => {
    const horiz = Math.random() < 0.5, k = Math.floor(Math.random() * BLOCKS), off = 5 + Math.random() * 14, p = 6 + Math.random() * (PX - 12);
    return horiz ? { x: p, y: k * 64 + off } : { x: k * 64 + off, y: p };
  };
  function newTraffic(ax, ay, nb) {
    if (ax === undefined) { ax = car.x; ay = car.y; }
    const B = nb || BLOCKS, PXn = B * 64 + 24;
    for (let n = 0; n < 40; n++) {
      const d = Math.floor(Math.random() * 4), k = Math.floor(Math.random() * B), p = 8 + Math.random() * (PXn - 16);
      const lanePos = d === 0 ? k * 64 + 18 : d === 2 ? k * 64 + 6 : d === 1 ? k * 64 + 6 : k * 64 + 18;
      const horiz = d % 2 === 0, c = { d, sp: 0.45 + Math.random() * 0.35, col: TRAFFIC[Math.floor(Math.random() * TRAFFIC.length)], stun: 0, pass: '' };
      c.x = horiz ? p : lanePos; c.y = horiz ? lanePos : p; c.lx = c.x; c.ly = c.y; if (nb) c.B = nb;
      if (Math.hypot(c.x - ax, c.y - ay) > 60) return c;
    }
    return null;
  }
  function spawnPickup() {
    for (let n = 0; n < 30; n++) {
      const s = roadSpot();
      if (Math.hypot(s.x - car.x, s.y - car.y) > 50 && !solidAt(s.x, s.y)) { pickups.push({ x: s.x, y: s.y, gift: store.mode === 'deliver' || Math.random() < 0.16, t: Math.random() * 6 }); return; }
    }
  }
  function farSpot() {
    for (let n = 0; n < 60; n++) { const s = roadSpot(); if (Math.hypot(s.x - car.x, s.y - car.y) > 100 && !solidAt(s.x, s.y)) return s; }
    return roadSpot();
  }
  function loadGhosts() {
    const dec = g => { if (!g || !g.p) return null; const pts = String(g.p).split(' ').map(q => q.split(',').map(Number)).filter(q => q.length === 2 && isFinite(q[0]) && isFinite(q[1])); return pts.length > 3 ? pts : null; };
    let g = { mine: null, theirs: null }; try { g = Us.ghosts(); } catch (e) { /* без раздела «Вместе» */ }
    ghosts = { mine: dec(g.mine), theirs: dec(g.theirs) };
  }
  function ghostPos(pts) {
    const f = frames / 12, i = Math.floor(f); if (i >= pts.length - 1) return null;
    const a = pts[i], b = pts[i + 1], k = f - i;
    return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, a: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  }
  function startRun() {
    mapCanvas = getMap(store.theme);
    resetCar(); traffic = []; pickups = []; pop = []; score = 0; time = 60; shake = 0; rec = []; frames = 0; deliv = { stage: 0, home: null };
    loadGhosts();
    for (let i = 0; i < 7; i++) { const c = newTraffic(); if (c) traffic.push(c); }
    for (let i = 0; i < (store.mode === 'deliver' ? 1 : 5); i++) spawnPickup();
    if (store.mode === 'road') roadInit();
    state = 'play'; hideOver();
  }

  // ---- звук: короткие «пищалки», по желанию ----
  let audio = null;
  function beep(f, d, type, vol, slide) {
    if (store.mute) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.type = type || 'square'; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.linearRampToValueAtTime(slide, t + d);
      g.gain.setValueAtTime(vol || 0.04, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + d);
    } catch (e) { /* звук необязателен */ }
  }

  // ---- логика ----
  function blocked(x, y) { const r = 3; return solidAt(x - r, y) || solidAt(x + r, y) || solidAt(x, y - r) || solidAt(x, y + r); }
  function stepCar() {
    const steer = steerNow();
    const slow = grassAt(car.x, car.y) ? 0.55 : 1, max = 1.5 * slow;
    if (gasOn()) car.v += 0.05; else if (keys.brake) car.v -= 0.07; else car.v *= 0.97;
    car.v = clamp(car.v * 0.995, -0.7, max);
    if (Math.abs(car.v) < 0.01) car.v = 0;
    car.a += steer * 0.05 * clamp(car.v / 0.9, -1, 1);
    const nx = car.x + Math.cos(car.a) * car.v, ny = car.y + Math.sin(car.a) * car.v;
    let hit = false;
    if (!blocked(nx, car.y)) car.x = nx; else hit = true;
    if (!blocked(car.x, ny)) car.y = ny; else hit = true;
    if (hit) { if (Math.abs(car.v) > 0.8) { beep(110, 0.08, 'sawtooth', 0.04); shake = Math.max(shake, 4); } car.v *= 0.55; }
    if (car.inv > 0) car.inv--;
  }
  const can = (d, k, j, B) => { B = B || BLOCKS; return d === 0 ? k < B - 1 : d === 2 ? k > 0 : d === 1 ? j < B - 1 : j > 0; };
  function stepTraffic(c, list) {
    list = list || traffic;
    if (c.stun > 0) { c.stun--; return; }
    const fx = DX[c.d], fy = DY[c.d];
    for (const o of list) {
      if (o === c) continue;
      const dx = o.x - c.x, dy = o.y - c.y, ahead = dx * fx + dy * fy, side = Math.abs(dx * fy - dy * fx);
      if (ahead > 0 && ahead < 11 && side < 6) return;
    }
    const horiz = c.d % 2 === 0, p0 = horiz ? c.x : c.y;
    c.x += fx * c.sp; c.y += fy * c.sp;
    if (horiz) c.y += clamp(c.ly - c.y, -0.4, 0.4); else c.x += clamp(c.lx - c.x, -0.4, 0.4);
    const p1 = horiz ? c.x : c.y, idx = Math.round((p1 - 12) / 64);
    if (idx < 0 || idx >= (c.B || BLOCKS)) return;
    const centre = idx * 64 + 12;
    if (!((p0 - centre) * (p1 - centre) <= 0 && p0 !== p1)) return;
    const k = horiz ? idx : Math.round((c.x - 12) / 64), j = horiz ? Math.round((c.y - 12) / 64) : idx, key = k + ',' + j;
    if (key === c.pass) return;
    c.pass = key;
    const opts = [[c.d, 0.55], [(c.d + 3) % 4, 0.225], [(c.d + 1) % 4, 0.225]].filter(o => can(o[0], k, j, c.B));
    let nd = (c.d + 2) % 4;
    if (opts.length) {
      let r = Math.random() * opts.reduce((s, o) => s + o[1], 0);
      nd = opts[opts.length - 1][0];
      for (const o of opts) { if ((r -= o[1]) <= 0) { nd = o[0]; break; } }
    }
    if (nd !== c.d) {
      if (horiz) c.x = centre; else c.y = centre;
      c.d = nd;
      if (nd % 2 === 0) c.ly = j * 64 + (nd === 0 ? 18 : 6); else c.lx = k * 64 + (nd === 1 ? 6 : 18);
    }
  }
  function stepGame() {
    tick++;
    if (store.mode === 'road') { roadStep(); return; }
    traffic.forEach(c => stepTraffic(c));
    if (state !== 'play') return;
    stepCar();
    time -= 1 / 60;
    if (frames % 12 === 0 && rec.length < 800) rec.push(Math.round(car.x) + ',' + Math.round(car.y));
    frames++;
    for (const c of traffic) {
      if (car.inv <= 0 && c.stun <= 0 && Math.hypot(c.x - car.x, c.y - car.y) < 7) {
        time = Math.max(0, time - 3); car.inv = 70; c.stun = 50; car.v = -car.v * 0.4 - 0.3; shake = 8;
        pop.push({ x: car.x, y: car.y - 8, t: 40, s: '-3' }); beep(90, 0.18, 'sawtooth', 0.06, 50);
      }
    }
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      if (Math.hypot(p.x - car.x, p.y - car.y) < 8) {
        if (store.mode === 'deliver') {
          pickups.splice(i, 1); deliv = { stage: 1, home: farSpot() };
          pop.push({ x: p.x, y: p.y - 6, t: 40, s: '+🎁' }); beep(660, 0.08, 'square', 0.04, 1320); continue;
        }
        const add = p.gift ? 3 : 1;
        score += add; time = Math.min(99, time + (p.gift ? 5 : 2));
        pop.push({ x: p.x, y: p.y - 6, t: 36, s: '+' + add });
        pickups.splice(i, 1); spawnPickup(); beep(p.gift ? 660 : 880, 0.08, 'square', 0.04, p.gift ? 1320 : 1320);
        if (score % 5 === 0 && traffic.length < 12) { const c = newTraffic(); if (c) traffic.push(c); }
      }
    }
    if (store.mode === 'deliver' && deliv.stage === 1 && Math.hypot(deliv.home.x - car.x, deliv.home.y - car.y) < 10) {
      score += 3; time = Math.min(99, time + 8); deliv = { stage: 0, home: null }; spawnPickup();
      pop.push({ x: car.x, y: car.y - 8, t: 40, s: '+3' }); beep(880, 0.12, 'square', 0.05, 1760);
      if (traffic.length < 12) { const c = newTraffic(); if (c) traffic.push(c); }
    }
    pop.forEach(p => p.t--); pop = pop.filter(p => p.t > 0);
    if (shake > 0) shake -= 0.5;
    if (time <= 0) finish();
  }

  // ---- конец раунда ----
  function finish() {
    state = 'over'; car.v = 0;
    const s = score, bk = bestKey(), newBest = s > (store[bk] || 0);
    if (newBest) { store[bk] = s; }
    persist();
    try { Us.played('drive', s); } catch (e) { /* нет раздела */ }
    if (players === 1 && store.mode === 'date' && rec.length > 5) {
      try { const g = Us.ghosts().mine; if (!g || s > (g.score || 0)) Us.saveGhost({ score: s, theme: store.theme, p: rec.join(' ') }); } catch (e) { /* без призрака */ }
    }
    const fresh = [THEMES.filter(t => t.need && !okThemeBefore(t) && okTheme(t)).map(t => t.name), CARS.filter(c => c.need && !okCarBefore(c) && okCar(c)).map(c => c.name + ' машина')].flat();
    const gain = fresh.length ? `<p>🎉 Открыто: ${fresh.join(', ')}</p>` : '';
    snapUnlocks();
    beep(440, 0.4, 'square', 0.05, 110);
    if (players === 1) {
      showOver(`<h3>${store.mode === 'road' ? 'АВАРИЯ!' : 'ВРЕМЯ!'}</h3><p>Очки: <b>${s}</b></p><p>${newBest ? '🏆 Новый рекорд!' : 'Рекорд: ' + store[bk]}</p>${gain}
        <button class="arcbtn" data-act="arcStart">ЕЩЁ РАЗ</button>`);
    } else if (turn === 0) {
      scores[0] = s; turn = 1;
      showOver(`<h3>ИГРОК 1: ${s}</h3><p>Передайте телефон партнёру</p><button class="arcbtn" data-act="arcStart">ХОД ИГРОКА 2</button>`);
    } else {
      scores[1] = s;
      const [a, b] = scores, res = a === b ? 'Ничья! 🤝' : `Победил игрок ${a > b ? 1 : 2}! 🏆<br><small>Победитель загадывает желание 😉</small>`;
      showOver(`<h3>${a} : ${b}</h3><p>${res}</p>${gain}${a !== b && typeof Us !== 'undefined' ? '<button class="arcbtn" data-act="arcWin">🏆 ЗАПИСАТЬ ПОБЕДУ</button>' : ''}<button class="arcbtn" data-act="arcRestart">ЗАНОВО</button>`);
    }
  }
  let seenT = {}, seenC = {};
  function snapUnlocks() { THEMES.forEach(t => { seenT[t.id] = okTheme(t); }); CARS.forEach(c => { seenC[c.id] = okCar(c); }); }
  const okThemeBefore = t => !!seenT[t.id], okCarBefore = c => !!seenC[c.id];
  function showOver(html) { over.innerHTML = html; over.hidden = false; }
  function hideOver() { over.hidden = true; }
  function titleScreen() {
    state = 'title'; resetCar(); if (!traffic.length) for (let i = 0; i < 6; i++) { const c = newTraffic(); if (c) traffic.push(c); }
    renderOpts();
    if (store.mode === 'road') roadInit();
    showOver(`<h3>LOVE DRIVE</h3><p>${store.mode === 'road' ? 'Мчитесь по трассе, уворачивайтесь<br>от машин, мусора и оленей<br>3 жизни · ❤ даёт очки' : store.mode === 'deliver' ? 'Подберите 🎁 и довезите до 🏠<br>Стрелка покажет путь<br>60 секунд' : 'Собирайте ❤ и 🎁<br>Не врезайтесь в машины<br>60 секунд'}</p>
      <div class="arcplayers"><button class="arcbtn ${players === 1 ? 'sel' : ''}" data-act="arcPlayers" data-n="1">1 ИГРОК</button><button class="arcbtn ${players === 2 ? 'sel' : ''}" data-act="arcPlayers" data-n="2">ВДВОЁМ</button></div>
      <button class="arcbtn" data-act="arcStart">СТАРТ</button><p class="best">Рекорд: ${bestNow() || 0}</p>`);
  }

  // ---- режим «Трасса»: едем вперёд, уворачиваемся ----
  const LANES = [38, 66, 94, 122], PY = 112;
  const R_BAG = ['..gg..', '.gggg.', 'gggggg', 'gggggg', '.gggg.', '..hh..'], R_BAGP = { g: '#4a4a58', h: '#2a2a34' };
  const R_CONE = ['..o..', '.owo.', '.ooo.', '.owo.', 'ooooo', 'kkkkk'], R_CONEP = { o: '#ff7a1a', w: '#fff', k: '#333' };
  const R_TIRE = ['.kkkkk.', 'kkkkkkk', 'kk...kk', 'kk.g.kk', 'kk...kk', 'kkkkkkk', '.kkkkk.'], R_TIREP = { k: '#15151b', g: '#555' };
  const R_BOX = ['bbbbbbbb', 'bccccccb', 'bccbbccb', 'bcbccbcb', 'bcbccbcb', 'bccbbccb', 'bccccccb', 'bbbbbbbb'], R_BOXP = { b: '#7a4a22', c: '#b27a3e' };
  const R_BARREL = ['.rrrr.', 'rwwwwr', 'rrrrrr', 'rwwwwr', 'rrrrrr', 'rwwwwr', 'rrrrrr', '.rrrr.'], R_BARRELP = { r: '#d83a3a', w: '#f2f2f2' };
  const R_DEER = ['.....a.a', '.....aaa', '.bbbbba.', 'bbbbbbb.', '.l.l.l.l'], R_DEERP = { a: '#c8a070', b: '#9a6a3a', l: '#5a3a20' };
  const R_TRUCK = ['.mmmmmm.', 'mwwwwwwm', 'mwwwwwwm', 'mmmmmmmm', 'mttttttm', 'mttttttm', 'mttttttm', 'mttttttm', 'mttttttm', 'mttttttm', 'mttttttm', 'mttttttm', 'mttttttm', 'mttttttm', 'mttttttm', 'mmmmmmmm', 'dmmmmmmd'];
  const R_TRUCKP = [{ m: '#e0a030', w: '#8fd0ff', t: '#eeeeF6', d: '#15151f' }, { m: '#4f8dff', w: '#8fd0ff', t: '#d8e4ff', d: '#15151f' }, { m: '#d83a3a', w: '#8fd0ff', t: '#f2f2f2', d: '#15151f' }];
  const R_GIFTP = { x: '#ffd23f', r: '#d83a7a', w: '#ffe9f2' };
  const R_SIZE = { car: [3, 5], truck: [4, 8], bag: [3, 3], cone: [2, 3], tire: [3, 3], box: [4, 4], barrel: [3, 4], oil: [7, 4], hole: [5, 3], deer: [4, 2.5], heart: [4, 4], gift: [4, 4] };
  let rd = null;
  function roadInit() {
    rd = { x: 80, vx: 0, v: 1.8, dist: 0, lives: 3, inv: 0, obs: [], next: 70, slip: 0, bonus: 0, scroll: 0 };
    score = 0; time = 99; shake = 0; pop = [];
  }
  function roadWave() {
    const lanes = [0, 1, 2, 3].sort(() => Math.random() - 0.5), d = rd.dist;
    const n = 1 + (Math.random() < 0.5 ? 1 : 0) + (d > 1500 && Math.random() < 0.4 ? 1 : 0) + (d > 4000 && Math.random() < 0.25 ? 1 : 0);
    const kinds = ['car', 'car', 'car', 'car', 'bag', 'cone', 'tire', 'box', 'barrel', 'oil', 'hole'];
    if (d > 800) kinds.push('truck', 'truck'); if (d > 1500) kinds.push('deer');
    for (let i = 0; i < Math.min(n, 3); i++) {
      const k = kinds[Math.floor(Math.random() * kinds.length)], lx = LANES[lanes[i]];
      if (k === 'deer') { const dir = Math.random() < 0.5 ? 1 : -1; rd.obs.push({ k, x: dir > 0 ? -8 : 168, y: -14, sp: 0, vx: dir * 0.9, dir, col: 0 }); }
      else if (k === 'car') rd.obs.push({ k, x: lx, y: -16, sp: 0.8 + Math.random() * 0.7, col: TRAFFIC[Math.floor(Math.random() * TRAFFIC.length)] });
      else if (k === 'truck') rd.obs.push({ k, x: lx, y: -26, sp: 0.6 + Math.random() * 0.4, col: Math.floor(Math.random() * R_TRUCKP.length) });
      else rd.obs.push({ k, x: lx + (Math.random() - 0.5) * 8, y: -10, sp: 0 });
    }
    if (Math.random() < 0.28 && lanes[3] !== undefined) rd.obs.push({ k: Math.random() < 0.2 ? 'gift' : 'heart', x: LANES[lanes[3]], y: -40, sp: 0 });
  }
  function roadStep() {
    if (!rd) return;
    if (state !== 'play') { rd.scroll += 1.2; if (shake > 0) shake -= 0.5; return; }
    const base = 1.8 + Math.min(2.6, rd.dist / 7000), want = base + (keys.gas ? 1.1 : 0) - (keys.brake ? 0.8 : 0);
    rd.v += (want - rd.v) * 0.04;
    const steer = steerNow();
    if (rd.slip > 0) { rd.slip--; rd.vx += Math.sin(tick / 4) * 0.12 + (Math.random() - 0.5) * 0.05; }
    rd.vx = clamp((rd.vx + steer * 0.24) * 0.82, -2.3, 2.3);
    rd.x = clamp(rd.x + rd.vx, 27, 133);
    if (rd.x <= 27.5 || rd.x >= 132.5) { rd.v *= 0.985; rd.vx = 0; }
    rd.dist += rd.v; rd.scroll += rd.v; score = Math.floor(rd.dist / 200) + rd.bonus;
    rd.next -= rd.v; if (rd.next <= 0) { roadWave(); rd.next = Math.max(34, 80 - rd.dist / 260) + Math.random() * 22; }
    if (rd.inv > 0) rd.inv--;
    for (let i = rd.obs.length - 1; i >= 0; i--) {
      const o = rd.obs[i];
      o.y += rd.v - o.sp; if (o.vx) o.x += o.vx;
      if (o.y > H + 30 || o.y < -70 || o.x < -20 || o.x > W + 20) { rd.obs.splice(i, 1); continue; }
      const sz = R_SIZE[o.k];
      if (Math.abs(o.x - rd.x) < sz[0] + 3 && Math.abs(o.y - PY) < sz[1] + 5 && !o.hit) {
        if (o.k === 'heart' || o.k === 'gift') { const add = o.k === 'gift' ? 10 : 3; rd.bonus += add; pop.push({ x: o.x, y: o.y - 8, t: 36, s: '+' + add }); beep(o.k === 'gift' ? 660 : 880, 0.08, 'square', 0.04, 1320); rd.obs.splice(i, 1); continue; }
        if (o.k === 'oil') { o.hit = true; rd.slip = 70; beep(200, 0.2, 'sawtooth', 0.03, 120); continue; }
        if (o.k === 'hole') { o.hit = true; rd.v *= 0.6; shake = 5; beep(90, 0.12, 'sawtooth', 0.05, 50); continue; }
        if (rd.inv <= 0) {
          rd.lives--; rd.inv = 100; shake = 10; rd.v = Math.min(rd.v, 1.4); rd.vx = (rd.x < o.x ? -1 : 1) * 1.6; o.hit = true;
          pop.push({ x: rd.x, y: PY - 10, t: 40, s: '-♥' }); beep(110, 0.25, 'sawtooth', 0.07, 50);
          if (o.k !== 'car' && o.k !== 'truck' && o.k !== 'deer') rd.obs.splice(i, 1);
          if (rd.lives <= 0) { score = Math.floor(rd.dist / 200) + rd.bonus; finish(); return; }
        }
      }
    }
    pop.forEach(p => p.t--); pop = pop.filter(p => p.t > 0);
    if (shake > 0) shake -= 0.5;
  }
  function ell(cx, cy, rx, ry, col) { ctx.fillStyle = col; for (let dy = -ry; dy <= ry; dy++) { const w = Math.floor(rx * Math.sqrt(1 - (dy * dy) / (ry * ry + 0.01))); ctx.fillRect(Math.round(cx - w), Math.round(cy + dy), 2 * w + 1, 1); } }
  function roadDraw() {
    if (!rd) return;
    const sx = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0, sy = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0;
    ctx.save(); ctx.translate(sx, sy);
    ctx.fillStyle = '#3d8c4a'; ctx.fillRect(-4, -4, W + 8, H + 8);
    const sc = rd.scroll, off = sc % 24, base = Math.floor(sc / 24);
    for (let i = -1; i < 7; i++) {
      const seg = base - i, y = Math.round(i * 24 + off);
      for (const side of [0, 1]) {
        const r = hs(seg, side ? 17 : 11), x = side ? 138 + hs(seg, 29 + side) * 16 : 4 + hs(seg, 23) * 14;
        if (r < 0.42) { ctx.fillStyle = '#5a3a22'; ctx.fillRect(Math.round(x) - 1, y + 3, 2, 5); disc(ctx, Math.round(x), y, 5, '#1f5a2e'); disc(ctx, Math.round(x) - 1, y - 1, 3, '#2f7d41'); }
        else if (r < 0.58) { disc(ctx, Math.round(x), y, 3, '#2f7d41'); }
        else if (r < 0.64) { ctx.fillStyle = '#cfcfd8'; ctx.fillRect(Math.round(x), y - 4, 1, 9); ctx.fillStyle = '#ffe45c'; ctx.fillRect(Math.round(x) - 2, y - 5, 5, 2); }
      }
    }
    ctx.fillStyle = '#9a9aa8'; ctx.fillRect(22, -4, 2, H + 8); ctx.fillRect(136, -4, 2, H + 8);
    ctx.fillStyle = '#34344a'; ctx.fillRect(24, -4, 112, H + 8);
    ctx.fillStyle = '#f2f2f2'; ctx.fillRect(25, -4, 1, H + 8); ctx.fillRect(134, -4, 1, H + 8);
    ctx.fillStyle = '#e8c547';
    const o16 = Math.round(sc % 16);
    for (const x of [52, 80, 108]) for (let y = -16 + o16; y < H + 8; y += 16) ctx.fillRect(x - 1, y, 2, 8);
    for (const o of rd.obs) {
      const x = Math.round(o.x), y = Math.round(o.y);
      switch (o.k) {
        case 'car': sprite(CAR, o.col, x, y, -Math.PI / 2); break;
        case 'truck': flat(R_TRUCK, R_TRUCKP[o.col], x - 4, y - 8); break;
        case 'bag': flat(R_BAG, R_BAGP, x - 3, y - 3); break;
        case 'cone': flat(R_CONE, R_CONEP, x - 2, y - 3); break;
        case 'tire': flat(R_TIRE, R_TIREP, x - 3, y - 3); break;
        case 'box': flat(R_BOX, R_BOXP, x - 4, y - 4); break;
        case 'barrel': flat(R_BARREL, R_BARRELP, x - 3, y - 4); break;
        case 'oil': ell(x, y, 7, 4, '#14141c'); ell(x - 2, y - 1, 3, 1, '#2d2d5a'); break;
        case 'hole': ell(x, y, 5, 3, '#6a6a7a'); ell(x, y, 4, 2, '#1a1a22'); break;
        case 'deer': flat(o.dir > 0 ? R_DEER : R_DEER.map(r => [...r].reverse().join('')), R_DEERP, x - 4, y - 2); break;
        case 'heart': flat(HEART, HP, x - 3, y - 3 + Math.round(Math.sin(tick / 8))); break;
        case 'gift': flat(GIFT, GP, x - 3, y - 3 + Math.round(Math.sin(tick / 8))); break;
      }
    }
    if (!(rd.inv > 0 && (tick >> 2) % 2)) sprite(CAR, PALS[store.car] || PALS[0], rd.x, PY, -Math.PI / 2 + rd.vx * 0.12);
    ctx.restore();
    const th = THEMES.find(t => t.id === store.theme);
    if (th && th.tint) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = th.tint; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; }
    if (store.theme === 'night') { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,240,150,.16)'; ctx.beginPath(); ctx.moveTo(rd.x - 3, PY - 6); ctx.lineTo(rd.x + 3, PY - 6); ctx.lineTo(rd.x + 22, PY - 70); ctx.lineTo(rd.x - 22, PY - 70); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
    ctx.font = 'bold 8px monospace'; ctx.textBaseline = 'top';
    for (const p of pop) { ctx.fillStyle = p.s[0] === '+' ? '#8dff7a' : '#ff5a5a'; ctx.fillText(p.s, Math.round(p.x) - 4, Math.round(p.y - (40 - p.t) / 3)); }
    ctx.fillStyle = 'rgba(10,8,30,.78)'; ctx.fillRect(0, 0, W, 11);
    ctx.fillStyle = '#fff'; ctx.fillText('ОЧКИ ' + score, 3, 2);
    for (let i = 0; i < 3; i++) flat(HEART, { x: i < rd.lives ? '#ff4f6d' : '#4a3a55' }, 66 + i * 9, 2);
    ctx.fillStyle = '#9fb0ff'; ctx.fillText('РЕК ' + bestNow(), 108, 2);
    if (state === 'play' && rd.dist < 180) { ctx.fillStyle = '#fff'; ctx.fillText('◀ ▶ РУЛЬ  ▲ ГАЗ', 30, H - 12); }
  }

  // ---- рисование ----
  function sprite(rows, pal, cx, cy, ang, flash) {
    if (flash && (tick >> 2) % 2) return;
    const w = rows[0].length, h = rows.length, th = ang + Math.PI / 2, cs = Math.cos(th), sn = Math.sin(th), R = Math.ceil(Math.hypot(w, h) / 2);
    for (let iy = -R; iy <= R; iy++) for (let ix = -R; ix <= R; ix++) {
      const u = ix * cs + iy * sn, v = -ix * sn + iy * cs, col = Math.floor(u + w / 2), row = Math.floor(v + h / 2);
      if (col < 0 || row < 0 || col >= w || row >= h) continue;
      const ch = rows[row][col]; if (ch === '.') continue;
      ctx.fillStyle = pal[ch]; ctx.fillRect(Math.round(cx) + ix, Math.round(cy) + iy, 1, 1);
    }
  }
  function flat(rows, pal, x0, y0) {
    for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) { const ch = rows[r][c]; if (ch !== '.') { ctx.fillStyle = pal[ch]; ctx.fillRect(x0 + c, y0 + r, 1, 1); } }
  }
  const HP = { x: '#ff4f6d' }, GP = { x: '#ffd23f', r: '#d83a7a', w: '#ffe9f2' };
  function draw() {
    if (store.mode === 'road') { roadDraw(); return; }
    camX = Math.round(clamp(car.x - W / 2, 0, PX - W)); camY = Math.round(clamp(car.y - (H - 12) / 2 - 6, 0, PX - H));
    const sx = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0, sy = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0;
    ctx.save(); ctx.translate(sx, sy);
    ctx.drawImage(mapCanvas, -camX, -camY);
    for (const p of pickups) {
      const bob = Math.round(Math.sin(tick / 8 + p.t) * 1.5);
      if (p.gift) flat(GIFT, GP, Math.round(p.x - camX - 3), Math.round(p.y - camY - 3 + bob));
      else flat(HEART, HP, Math.round(p.x - camX - 3), Math.round(p.y - camY - 3 + bob));
    }
    if (state === 'play' || state === 'over') for (const [pts, pal] of [[ghosts.theirs, GHOST_PARTNER], [ghosts.mine, GHOST_ME]]) {
      if (!pts || store.mode !== 'date' || state !== 'play') continue;
      const g = ghostPos(pts); if (g) { ctx.globalAlpha = 0.5; sprite(CAR, pal, g.x - camX, g.y - camY, g.a); ctx.globalAlpha = 1; }
    }
    if (store.mode === 'deliver' && deliv.home) flat(HOUSE, HP2, Math.round(deliv.home.x - camX - 4), Math.round(deliv.home.y - camY - 4 + Math.sin(tick / 8) * 1.5));
    if (store.mode === 'deliver' && state === 'play') {
      const tg = deliv.stage ? deliv.home : pickups[0];
      if (tg) { const dx = tg.x - car.x, dy = tg.y - car.y, d = Math.hypot(dx, dy);
        if (d > 30) { const an = Math.atan2(dy, dx), ax = car.x - camX + Math.cos(an) * 24, ay = car.y - camY + Math.sin(an) * 24;
          ctx.fillStyle = deliv.stage ? '#ffe45c' : '#ff6fb5'; ctx.beginPath();
          ctx.moveTo(ax + Math.cos(an) * 4, ay + Math.sin(an) * 4); ctx.lineTo(ax + Math.cos(an + 2.5) * 3.5, ay + Math.sin(an + 2.5) * 3.5); ctx.lineTo(ax + Math.cos(an - 2.5) * 3.5, ay + Math.sin(an - 2.5) * 3.5); ctx.fill(); } }
    }
    for (const c of traffic) sprite(CAR, c.col, c.x - camX, c.y - camY, c.d * Math.PI / 2);
    sprite(CAR, PALS[store.car] || PALS[0], car.x - camX, car.y - camY, car.a, car.inv > 0);
    ctx.restore();
    ctx.font = 'bold 8px monospace'; ctx.textBaseline = 'top';
    for (const p of pop) { ctx.fillStyle = p.s[0] === '+' ? '#8dff7a' : '#ff5a5a'; ctx.fillText(p.s, Math.round(p.x - camX) - 4, Math.round(p.y - camY - (40 - p.t) / 3)); }
    ctx.fillStyle = 'rgba(10,8,30,.78)'; ctx.fillRect(0, 0, W, 11);
    ctx.fillStyle = '#fff'; ctx.fillText('ОЧКИ ' + score, 3, 2);
    ctx.fillStyle = time < 10 && (tick >> 3) % 2 ? '#ff5a5a' : '#ffe45c'; ctx.fillText('ВРЕМЯ ' + Math.ceil(time), 62, 2);
    ctx.fillStyle = '#9fb0ff'; ctx.fillText('РЕК ' + (bestNow() || 0), 118, 2);
  }

  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (document.hidden) { last = ts; return; }
    acc += Math.min(100, ts - (last || ts)); last = ts;
    for (let n = 0; acc >= 16.67 && n < 6; n++) { stepGame(); acc -= 16.67; }
    draw();
  }

  // ---- ввод ----
  const KEYMAP = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'gas', w: 'gas', ArrowDown: 'brake', s: 'brake' };
  const onKey = down => e => { const k = KEYMAP[e.key]; if (!k) return; keys[k] = down; e.preventDefault(); };
  const kd = onKey(true), ku = onKey(false);
  function release() { keys.left = keys.right = keys.gas = keys.brake = false; keys.axis = 0; document.querySelectorAll('.arcpad [data-hold], .arcpad .wheel').forEach(b => b.classList.remove('hold')); }
  function holdHandlers(el) {
    el.querySelectorAll('[data-hold]').forEach(b => {
      const set = v => e => { e.preventDefault(); keys[b.dataset.hold] = v; b.classList.toggle('hold', v); };
      b.addEventListener('pointerdown', e => { b.setPointerCapture && b.setPointerCapture(e.pointerId); set(true)(e); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => b.addEventListener(t, set(false)));
      b.addEventListener('contextmenu', e => e.preventDefault());
    });
  }

  function renderPad() {
    const box = document.getElementById('arcPad'); if (!box) return;
    release();
    const road = store.mode === 'road', showGas = road || !store.auto;
    if (store.ctl === 'wheel') {
      box.className = 'arcpad wheelpad';
      box.innerHTML = Pad.wheelHtml + `<div class="pedals">${showGas ? '<button class="pedal gas" data-hold="gas" aria-label="Газ">ГАЗ ▲</button>' : ''}<button class="pedal brake ${showGas ? '' : 'big'}" data-hold="brake" aria-label="Тормоз">ТОРМОЗ ▼</button></div>`;
      Pad.wheel(box.querySelector('.wheel'), a => { keys.axis = a; });
    } else {
      box.className = 'arcpad btnpad';
      box.innerHTML = `<div class="lr"><button data-hold="left" aria-label="Влево">◀</button><button data-hold="right" aria-label="Вправо">▶</button></div>
        <div class="ud"><button data-hold="brake" aria-label="Тормоз">▼</button>${showGas ? '<button data-hold="gas" aria-label="Газ">▲</button>' : ''}</div>`;
    }
    Pad.hold(box, keys);
  }
  let optsEl = null;
  function renderOpts() {
    if (!optsEl) return;
    const b = (k, v, label, on, lock) => `<button class="btn ${on ? 'primary' : ''}" data-act="arcOpt" data-k="${k}" data-v="${v}" ${lock ? 'disabled' : ''}>${label}</button>`;
    const ghost = (() => { try { const g = Us.ghosts(); return (g.mine ? '👻 ваш призрак: ' + g.mine.score : '') + (g.theirs ? (g.mine ? ' · ' : '👻 ') + 'призрак партнёра: ' + g.theirs.score : ''); } catch (e) { return ''; } })();
    optsEl.innerHTML = `
      <p class="muted">Управление</p><div class="chips">${b('ctl', 'wheel', '🎡 Руль', store.ctl === 'wheel')}${b('ctl', 'btn', '⬛ Кнопки', store.ctl === 'btn')}${b('auto', store.auto ? 0 : 1, store.auto ? '⚡ Авто-газ: вкл' : '⚡ Авто-газ: выкл', store.auto)}</div>
      <p class="muted">Режим</p><div class="chips">${b('mode', 'date', '💕 Свидание', store.mode === 'date')}${b('mode', 'deliver', '📦 Доставка', store.mode === 'deliver')}${b('mode', 'road', '🛣️ Трасса', store.mode === 'road')}</div>
      <p class="muted">Карта</p><div class="chips">${LAYOUTS.map(l => b('layout', l.id, l.name, store.layout === l.id)).join('')}</div>
      <p class="muted">Город</p><div class="chips">${THEMES.map(t => b('theme', t.id, t.name + (okTheme(t) ? '' : ' 🔒' + t.need), store.theme === t.id, !okTheme(t))).join('')}</div>
      <p class="muted">Машина</p><div class="chips">${CARS.map(c => b('car', c.id, `<i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${c.c[0]};margin-right:4px"></i>${c.name}${okCar(c) ? '' : ' 🔒' + c.need}`, store.car === c.id, !okCar(c))).join('')}</div>
      <p class="muted" style="margin-top:6px">🔒 города открываются рекордом, машины — суммой очков во всех играх (сейчас ${unlock.total()}).${ghost ? '<br>' + ghost : ''}</p>`;
  }
  function mount(el) {
    stop();
    el.innerHTML = `
      <div class="row head"><button class="btn round" data-act="closeArcade" aria-label="Назад">‹</button><h2 class="grow">🚗 Love Drive</h2>
        <button class="btn round" data-act="arcMute" id="arcMute" aria-label="Звук">${store.mute ? '🔇' : '🔊'}</button></div>
      <div class="arcwrap"><canvas id="arc" width="${W}" height="${H}"></canvas><div class="arcover" id="arcOver" hidden></div></div>
      <div class="arcpad" id="arcPad"></div>
      <div class="arcopts" id="arcOpts"></div>
      <p class="muted" style="margin:12px 4px">Руль слева: ведите пальцем по полосе. Педали справа. На компьютере: стрелки или WASD. Столкновение отнимает 3 секунды, ❤ добавляет 2, 🎁 добавляет 5. В «Трассе» газ даёт ускорение.</p>`;
    cv = el.querySelector('#arc'); ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
    over = el.querySelector('#arcOver'); wrap = el;
    optsEl = el.querySelector('#arcOpts'); if (!THEMES.some(t => t.id === store.theme && okTheme(t))) store.theme = 'day'; if (!CARS[store.car] || !okCar(CARS[store.car])) store.car = 0;
    mapCanvas = getMap(store.theme); snapUnlocks();
    renderPad();
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
    window.addEventListener('blur', release);
    players = 1; turn = 0; scores = [0, 0]; traffic = [];
    resetCar(); titleScreen(); mounted = true; last = 0; acc = 0;
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    if (window.Music) Music.stop();
    if (!mounted) return;
    cancelAnimationFrame(raf); raf = 0; mounted = false; release(); optsEl = null;
    document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku);
    window.removeEventListener('blur', release);
  }

  return {
    mount, stop,
    kit: {
      PX, T, W, H, DX, DY, clamp, hs, store, beep, solid: solidAt, grass: grassAt, getMap, useLayout, disc, roadSpot,
      HEART, CAR, PALS, TRAFFIC, carColors, makeTraffic: newTraffic, stepTraffic,
      townMap: (layId, seed, pal) => { const sl = LAY, ss = SEED, sp = PAL; LAY = LAYOUTS.find(l => l.id === layId) || LAYOUTS[0]; SEED = seed | 0; PAL = TOWN_PALS[pal] || TOWN_PALS.base; const c = buildMap(null); LAY = sl; SEED = ss; PAL = sp; return c; },
      solidFor: (layId, seed, x, y) => { const sl = LAY, ss = SEED; LAY = LAYOUTS.find(l => l.id === layId) || LAYOUTS[0]; SEED = seed | 0; const r = solidAt(x, y); LAY = sl; SEED = ss; return r; },
      layouts: LAYOUTS
    },
    start: () => { if (!mounted) return; if (players === 2 && state !== 'over') { turn = 0; scores = [0, 0]; } startRun(); if (window.Music) Music.play('drive', store.mute); beep(520, 0.07, 'square', 0.04, 780); },
    opt: (k, v) => {
      if (state === 'play') return;
      if (k === 'mode') store.mode = v === 'deliver' ? 'deliver' : v === 'road' ? 'road' : 'date';
      if (k === 'ctl') store.ctl = v === 'btn' ? 'btn' : 'wheel';
      if (k === 'auto') store.auto = String(v) === '1';
      if (k === 'layout') { const l = LAYOUTS.find(x => x.id === v); if (l) store.layout = l.id; }
      if (k === 'theme') { const t = THEMES.find(x => x.id === v); if (t && okTheme(t)) store.theme = t.id; }
      if (k === 'car') { const c = CARS[+v]; if (c && okCar(c)) store.car = c.id; }
      persist(); mapCanvas = getMap(store.theme); renderPad(); titleScreen();
    },
    win: () => { try { Us.recordWin({ game: 'Love Drive' }); } catch (e) { /* нет раздела */ } },
    restart: () => { turn = 0; scores = [0, 0]; startRun(); if (window.Music) Music.play('drive', store.mute); },
    setPlayers: n => { players = n === 2 ? 2 : 1; turn = 0; scores = [0, 0]; titleScreen(); },
    toggleMute: () => { store.mute = !store.mute; persist(); if (window.Music) Music.setMute(store.mute); const b = document.getElementById('arcMute'); if (b) b.textContent = store.mute ? '🔇' : '🔊'; },
    road: () => rd,
    debugSet: o => { if ('time' in o) time = o.time; if ('score' in o) score = o.score; },
    debug: () => ({ state, car, traffic, pickups, score, time, players, turn, scores, mounted })
  };
})();
