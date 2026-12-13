/* Свободный город: большой открытый мир Love Drive. Четыре города, между ними трасса и два леса с хижинами,
   озёрами и животными. Ходите пешком, угоняйте любую машину, находите оружие и стреляйте.
   Всё мультяшное: прохожие и животные падают в нокаут (звёздочки), машины взрываются от нескольких попаданий.
   Использует карту городов и трафик из Arcade (Arcade.kit). */
const City = (() => {
  const K = () => Arcade.kit;
  const T = 8, WT = 120, HT = 96, WPX = WT * T, HPX = HT * T;
  const HWY = { y: 344, h: 80 };
  const FORESTS = [{ x: 344, y: 0, w: 272, h: 344, name: 'ТИХИЙ ЛЕС' }, { x: 344, y: 424, w: 272, h: 344, name: 'ГЛУХАЯ ЧАЩА' }];
  const TOWNS = [
    { name: 'СЕРДЕЧНАЯ ГАВАНЬ', ox: 0, oy: 0, lay: null, seed: 0 },
    { name: 'УЮТНЫЙ ХОЛМ', ox: 616, oy: 0, lay: 'resort', seed: 5 },
    { name: 'ЛУННЫЙ БЕРЕГ', ox: 0, oy: 424, lay: 'old', seed: 9 },
    { name: 'ТЁПЛЫЕ КЛЮЧИ', ox: 616, oy: 424, lay: 'city', seed: 13 }
  ];
  const TW = 344;
  const PED_T = 8, TRAF_T = 5, HW_N = 10, ANI_T = 7;
  let cv, ctx, over, raf = 0, last = 0, acc = 0, mounted = false, tick = 0, state = 'title';
  let me, veh, traffic, cars, peds, animals, bullets, items, fx, booms, wrecks, pops, stats, shake, spawnT, banner, zone;
  let world = null, solid = null, slow = null, mini = null;
  const keys = { left: false, right: false, up: false, down: false, fire: false };
  let act = false;

  const PED = ['.hhh.', '.sss.', 'ccccc', 'scccs', '.ccc.', '.ppp.'];
  const LEG = [['.p.p.'], ['..pp.']];
  const LYING = ['hsccppp', 'hsccppp'];
  const RABBIT = ['...w.', '..www', 'wwwwp', '.w.w.'], RABBITP = { w: '#f4f0ea', p: '#ff9fc4' };
  const DEER = ['.....a.a', '.....aaa', '.bbbbba.', 'bbbbbbb.', '.l.l.l.l'], DEERP = { a: '#d8b080', b: '#a06a3a', l: '#5a3a20' };
  const BEAR = ['......bb.', '.bbbbbbbb', 'bbbbbbbbs', 'bbbbbbbbb', '.bb..bb..'], BEARP = { b: '#5a3a24', s: '#d0a070' };
  const AN = {
    rabbit: { hp: 1, sp: 0.28, fl: 1.0, spr: RABBIT, pal: RABBITP, r: 3 },
    deer: { hp: 2, sp: 0.3, fl: 0.95, spr: DEER, pal: DEERP, r: 5 },
    bear: { hp: 4, sp: 0.26, fl: 0.7, spr: BEAR, pal: BEARP, r: 5 }
  };
  const GUNS = { pistol: { name: 'ПИСТОЛЕТ', ammo: 15, cd: 16, spread: 0.03 }, smg: { name: 'АВТОМАТ', ammo: 40, cd: 5, spread: 0.1 } };
  const ITEM_ICO = { pistol: ['..gg...', '.gggggg', '.gg....', '.gg....'], smg: ['gggggggg', 'gggggg..', '.gg.gg..', '.gg.....'], ammo: ['yyyyy', 'yoooy', 'yoooy', 'yyyyy'] };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const SHIRT = ['#4f8dff', '#ffb15c', '#8dff7a', '#c28bff', '#f2f2f2', '#ff6f91', '#5ad1c8'], HAIR = ['#2a1d12', '#6a3a1a', '#e8c547', '#1a1a1a', '#b03030'], PANTS = ['#2f3f6a', '#3a3a3a', '#5a4a30'];
  const pedPal = (c, h, p) => ({ h, s: '#f2c9a0', c, p });

  // ---- мир ----
  const solidAt = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); return tx < 0 || ty < 0 || tx >= WT || ty >= HT || solid[ty * WT + tx] === 1; };
  const slowAt = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); return tx >= 0 && ty >= 0 && tx < WT && ty < HT && slow[ty * WT + tx] === 1; };
  const blockedR = (x, y, r) => solidAt(x - r, y) || solidAt(x + r, y) || solidAt(x, y - r) || solidAt(x, y + r);
  const inRect = (x, y, r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
  const townRect = t => ({ x: t.ox, y: t.oy, w: TW, h: TW });
  const zoneOf = (x, y) => {
    if (y >= HWY.y && y < HWY.y + HWY.h) return 'ТРАССА';
    for (const t of TOWNS) if (inRect(x, y, townRect(t))) return t.name;
    for (const f of FORESTS) if (inRect(x, y, f)) return f.name;
    return '';
  };
  const CABINS = [[47, 5], [68, 33], [46, 57], [67, 86]];       // плитки (x, y), размер 5×4
  const CAMPS = [[50, 25], [62, 63], [49, 80]];                 // поляна 6×5
  const LAKES = [[68, 11, 4], [49, 90, 4], [72, 60, 3]];        // центр (плитки) и радиус
  const inCabin = (tx, ty) => CABINS.some(c => tx >= c[0] && tx < c[0] + 5 && ty >= c[1] && ty < c[1] + 4);
  const inCamp = (tx, ty, pad) => CAMPS.some(c => tx >= c[0] - (pad || 0) && tx < c[0] + 6 + (pad || 0) && ty >= c[1] - (pad || 0) && ty < c[1] + 5 + (pad || 0));
  const inLake = (tx, ty, extra) => LAKES.some(l => Math.hypot(tx - l[0], ty - l[1]) < l[2] + (extra || 0));
  const isDirt = (tx, ty) => (ty >= 16 && ty <= 18 && tx >= 43 && tx <= 76) || (ty >= 69 && ty <= 71 && tx >= 43 && tx <= 76) || (tx >= 58 && tx <= 60 && ((ty >= 0 && ty <= 42) || (ty >= 53 && ty <= 95)));
  const lerp = (a, b, t) => a + (b - a) * t;
  function vn(x, y) {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), h = K().hs;
    return lerp(lerp(h(x0 * 13 + 7, y0 * 17 + 3), h(x0 * 13 + 20, y0 * 17 + 3), sx), lerp(h(x0 * 13 + 7, y0 * 17 + 20), h(x0 * 13 + 20, y0 * 17 + 20), sx), sy);
  }
  function tree(g, tx, ty, kind) {
    const x = tx * T, y = ty * T, h = K().hs(tx * 5, ty * 3);
    if (kind === 'pine') {
      g.fillStyle = '#4a2f1a'; g.fillRect(x + 3, y + 6, 2, 2);
      g.fillStyle = '#1d5a34'; g.fillRect(x + 3, y, 2, 2); g.fillRect(x + 2, y + 2, 4, 2); g.fillRect(x + 1, y + 4, 6, 2);
      g.fillStyle = '#2a7a46'; g.fillRect(x + 3, y + 1, 1, 1); g.fillRect(x + 2, y + 3, 1, 1); g.fillRect(x + 1, y + 5, 2, 1);
    } else {
      g.fillStyle = '#5a3a22'; g.fillRect(x + 3, y + 6, 2, 2);
      g.fillStyle = h < 0.5 ? '#1f5a2e' : '#2d6a2a'; g.fillRect(x + 1, y + 1, 6, 5);
      g.fillStyle = h < 0.5 ? '#2f7d41' : '#4a8a2c'; g.fillRect(x + 2, y + 1, 3, 3);
    }
  }
  function build() {
    const L = K(), key = L.store.theme + '|' + L.store.layout;
    if (world && world.key === key) return;
    TOWNS[0].lay = L.store.layout;
    const c = document.createElement('canvas'); c.width = WPX; c.height = HPX; const g = c.getContext('2d');
    solid = new Uint8Array(WT * HT); slow = new Uint8Array(WT * HT);
    g.fillStyle = '#2f6b3a'; g.fillRect(0, 0, WPX, HPX);
    for (const f of FORESTS) {
      for (let y = f.y; y < f.y + f.h; y += 4) for (let x = f.x; x < f.x + f.w; x += 4) { const h = L.hs(x, y); if (h < 0.25) { g.fillStyle = '#367a42'; g.fillRect(x + (h * 12 | 0) % 3, y + 1, 2, 1); } else if (h > 0.9) { g.fillStyle = '#285a32'; g.fillRect(x, y + 2, 2, 1); } }
    }
    for (const t of TOWNS) {
      g.drawImage(L.townMap(t.lay, t.seed), t.ox, t.oy);
      for (let ly = 0; ly < 43; ly++) for (let lx = 0; lx < 43; lx++) {
        const tx = t.ox / T + lx, ty = t.oy / T + ly, i = ty * WT + tx;
        solid[i] = L.solidFor(t.lay, t.seed, lx * T + 4, ly * T + 4) ? 1 : 0;
        slow[i] = (lx % 8 < 3 || ly % 8 < 3) ? 0 : 1;
      }
    }
    // трасса
    const hy = HWY.y;
    g.fillStyle = '#34344a'; g.fillRect(0, hy, WPX, HWY.h);
    g.fillStyle = '#4a4a58'; g.fillRect(0, hy, WPX, 8); g.fillStyle = '#f2f2f2'; g.fillRect(0, hy + 7, WPX, 1); g.fillRect(0, hy + 78, WPX, 1);
    for (const yy of [24, 64]) for (let x = 0; x < WPX; x += 24) { g.fillStyle = '#f2f2f2'; g.fillRect(x, hy + yy, 12, 2); }
    const gapCols = new Set();
    for (const t of TOWNS) for (let lx = 0; lx < 43; lx++) if (lx % 8 < 3) gapCols.add(t.ox / T + lx);
    for (let tx = 58; tx <= 60; tx++) gapCols.add(tx);
    const mrow = (hy + 40) / T;
    for (let tx = 0; tx < WT; tx++) {
      const gap = gapCols.has(tx);
      if (!gap) { solid[mrow * WT + tx] = 1; g.fillStyle = '#7a7a88'; g.fillRect(tx * T, mrow * T, T, T); g.fillStyle = '#b8b8c6'; g.fillRect(tx * T, mrow * T + 1, T, 3); g.fillStyle = '#e0e0ea'; g.fillRect(tx * T, mrow * T + 1, T, 1); }
      else { g.fillStyle = '#4a4a58'; g.fillRect(tx * T, mrow * T, T, T); g.fillStyle = '#e8c547'; g.fillRect(tx * T + 2, mrow * T + 3, 4, 1); }
    }
    // леса
    for (const f of FORESTS) for (let ty = f.y / T; ty < (f.y + f.h) / T; ty++) for (let tx = f.x / T; tx < (f.x + f.w) / T; tx++) {
      const i = ty * WT + tx, x = tx * T, y = ty * T;
      if (isDirt(tx, ty)) { g.fillStyle = '#b48a55'; g.fillRect(x, y, T, T); g.fillStyle = '#9a7344'; if (L.hs(tx, ty) < 0.5) g.fillRect(x + (L.hs(tx, ty + 9) * 6 | 0), y + (L.hs(ty, tx + 5) * 6 | 0), 2, 1); continue; }
      slow[i] = 1;
      if (inCabin(tx, ty)) { solid[i] = 1; continue; }
      if (inLake(tx, ty)) { solid[i] = 1; g.fillStyle = '#2f74c0'; g.fillRect(x, y, T, T); if (L.hs(tx * 3, ty) < 0.4) { g.fillStyle = '#5aa0e0'; g.fillRect(x + 1, y + 3, 4, 1); } continue; }
      if (inLake(tx, ty, 1.2)) { g.fillStyle = '#c8b27a'; g.fillRect(x, y, T, T); g.fillStyle = '#b09a64'; g.fillRect(x + 2, y + 2, 1, 1); continue; }
      if (inCamp(tx, ty, 0)) { g.fillStyle = '#3a7a44'; g.fillRect(x, y, T, T); continue; }
      const f1 = vn(tx / 5, ty / 5), p = Math.max(0.03, Math.min(0.88, (f1 - 0.2) * 1.9));
      if (inCamp(tx, ty, 2) || inCabin(tx, ty) || Math.abs(tx - 43) < 0 ) continue;
      if (L.hs(tx * 7, ty * 3) < p) { solid[i] = 1; tree(g, tx, ty, vn(tx / 9 + 40, ty / 9) > 0.5 ? 'pine' : 'round'); }
      else {
        const h = L.hs(tx * 11, ty * 7);
        if (h < 0.06) { g.fillStyle = '#2a6a38'; g.fillRect(x + 1, y + 2, 5, 4); g.fillStyle = '#3a8a48'; g.fillRect(x + 2, y + 2, 2, 2); }
        else if (h < 0.1) { g.fillStyle = ['#ff9fc4', '#fff', '#ffd23f'][Math.floor(h * 100) % 3]; g.fillRect(x + 2, y + 3, 1, 1); g.fillRect(x + 5, y + 5, 1, 1); }
        else if (h < 0.125) { g.fillStyle = '#7a7a86'; g.fillRect(x + 2, y + 4, 4, 3); g.fillStyle = '#9a9aa8'; g.fillRect(x + 2, y + 4, 4, 1); }
      }
    }
    for (const [cx, cy] of CABINS) {
      const x = cx * T, y = cy * T;
      g.fillStyle = '#20202e'; g.fillRect(x + 3, y + 5, 40, 32);
      g.fillStyle = '#8a4a2a'; g.fillRect(x, y, 40, 32); g.fillStyle = '#a65e36'; for (let i = 0; i < 32; i += 6) g.fillRect(x, y + i, 40, 2);
      g.fillStyle = '#5a2e1a'; g.fillRect(x, y + 30, 40, 2); g.fillRect(x + 26, y + 3, 6, 8); g.fillStyle = '#777'; g.fillRect(x + 27, y + 2, 4, 2);
      g.fillStyle = '#d9c7a0'; g.fillRect(x + 16, y + 24, 8, 8); g.fillStyle = '#6a4a2a'; g.fillRect(x + 21, y + 28, 1, 1);
    }
    for (const [cx, cy] of CAMPS) {
      const x = cx * T, y = cy * T;
      for (const [dx, dy, col] of [[2, 6, '#ff6f91'], [26, 8, '#5ab8ff']]) {
        g.fillStyle = col; g.fillRect(x + dx + 5, y + dy, 2, 2); g.fillRect(x + dx + 3, y + dy + 2, 6, 2); g.fillRect(x + dx + 1, y + dy + 4, 10, 2); g.fillRect(x + dx, y + dy + 6, 12, 3);
        g.fillStyle = '#20202e'; g.fillRect(x + dx + 5, y + dy + 6, 2, 3);
        for (let ix = 0; ix < 12; ix += 3) solid[(Math.floor((y + dy + 7) / T)) * WT + Math.floor((x + dx + ix) / T)] = 1;
      }
      g.fillStyle = '#4a2f1a'; g.fillRect(x + 20, y + 28, 8, 2); g.fillRect(x + 22, y + 26, 4, 2); g.fillStyle = '#ff8a3a'; g.fillRect(x + 22, y + 24, 4, 3); g.fillStyle = '#ffd23f'; g.fillRect(x + 23, y + 23, 2, 2);
      g.fillStyle = '#7a7a86'; for (const [px, py] of [[19, 26], [28, 26], [19, 30], [28, 30]]) g.fillRect(x + px, y + py, 2, 2);
      g.fillStyle = '#8a5a30'; g.fillRect(x + 36, y + 30, 8, 5); g.fillStyle = '#6a4220'; g.fillRect(x + 36, y + 35, 8, 1);
    }
    const th = L.store.theme, tint = th === 'sunset' ? '#ffb58a' : th === 'night' ? '#5560a8' : null;
    if (tint) { g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(0, 0, WPX, HPX); g.globalCompositeOperation = 'source-over'; }
    mini = document.createElement('canvas'); mini.width = 60; mini.height = 48; const mg = mini.getContext('2d'); mg.imageSmoothingEnabled = true; mg.drawImage(c, 0, 0, 60, 48);
    world = c; world.key = key;
  }

  // ---- появление существ ----
  function spot(rect, minD, from) {
    for (let n = 0; n < 80; n++) {
      const x = rnd(rect.x + 6, rect.x + rect.w - 6), y = rnd(rect.y + 6, rect.y + rect.h - 6);
      if (blockedR(x, y, 3)) continue;
      if (from && Math.hypot(x - from.x, y - from.y) < minD) continue;
      return { x, y };
    }
    return null;
  }
  const anySpot = (minD, from) => spot({ x: 0, y: 0, w: WPX, h: HPX }, minD, from) || { x: 140, y: 150 };
  function newPed(town, from) {
    const s = spot(townRect(TOWNS[town]), from ? 70 : 0, from); if (!s) return null;
    return { x: s.x, y: s.y, town, d: Math.floor(Math.random() * 4), t: rnd(40, 160), sp: rnd(0.22, 0.34), flee: 0, st: 'walk', dn: 0, pal: pedPal(pick(SHIRT), pick(HAIR), pick(PANTS)), ph: Math.random() * 6 };
  }
  function newAnimal(fi, from) {
    const s = spot(FORESTS[fi], from ? 80 : 0, from); if (!s) return null;
    const r = Math.random(), k = r < 0.5 ? 'rabbit' : r < 0.85 ? 'deer' : 'bear';
    return { k, x: s.x, y: s.y, fi, ang: rnd(0, 6.28), t: rnd(40, 180), flee: 0, hp: AN[k].hp, face: 1, st: 'ok', dn: 0, mv: 1, angry: 0 };
  }
  function newTownCar(town, from) {
    const t = TOWNS[town], c = K().makeTraffic(-9999, -9999); if (!c) return null;
    c.x += t.ox; c.y += t.oy; c.lx += t.ox; c.ly += t.oy; c.town = town; c.hp = 4; c.hw = false;
    if (from && Math.hypot(c.x - from.x, c.y - from.y) < 70) return null;
    return c;
  }
  function newHwCar(from) {
    const d = Math.random() < 0.5 ? 0 : 2, lane = d === 0 ? pick([HWY.y + 56, HWY.y + 72]) : pick([HWY.y + 16, HWY.y + 32]), x = rnd(0, WPX);
    if (from && Math.hypot(x - from.x, lane - from.y) < 90) return null;
    return { x, y: lane, d, sp: rnd(1.0, 1.7), col: pick(K().TRAFFIC), stun: 0, hp: 4, hw: true, town: -1 };
  }
  function parkedCar(town) {
    const t = TOWNS[town], k = Math.floor(Math.random() * 5), p = rnd(20, TW - 20), side = Math.random() < 0.5 ? 4 : 20, horiz = Math.random() < 0.5;
    const x = t.ox + (horiz ? p : k * 64 + side), y = t.oy + (horiz ? k * 64 + side : p);
    if (blockedR(x, y, 4)) return null;
    return { x, y, a: horiz ? (side === 4 ? Math.PI : 0) : (side === 4 ? -Math.PI / 2 : Math.PI / 2), v: 0, hp: 4, pal: pick(K().TRAFFIC), inv: 0 };
  }
  function addItem(kind) { const s = anySpot(40, me); items.push({ x: s.x, y: s.y, kind, t: Math.random() * 6 }); }
  function reset() {
    build();
    me = { x: 140, y: 140, hp: 5, a: 0, wpn: null, ammo: 0, cd: 0, inv: 0, ph: 0 };
    veh = null; traffic = []; cars = []; peds = []; animals = []; bullets = []; items = []; fx = []; booms = []; wrecks = []; pops = []; shake = 0; spawnT = 0; banner = null; zone = '';
    stats = { boom: 0, ko: 0 };
    cars.push({ x: 152, y: 140, a: 0, v: 0, hp: 4, pal: K().PALS[K().store.car] || K().PALS[0], inv: 0 });
    TOWNS.forEach((t, i) => {
      for (let n = 0; n < 4; n++) { const c = parkedCar(i); if (c) cars.push(c); }
      for (let n = 0; n < TRAF_T; n++) { const c = newTownCar(i, i === 0 ? me : null); if (c) traffic.push(c); }
      for (let n = 0; n < PED_T; n++) { const p = newPed(i, i === 0 ? me : null); if (p) peds.push(p); }
    });
    for (let n = 0; n < HW_N; n++) { const c = newHwCar(me); if (c) traffic.push(c); }
    FORESTS.forEach((f, i) => { for (let n = 0; n < ANI_T; n++) { const a = newAnimal(i); if (a) animals.push(a); } });
    ['pistol', 'pistol', 'pistol', 'pistol', 'pistol', 'pistol', 'pistol', 'smg', 'smg', 'smg', 'smg', 'smg'].forEach(addItem);
    for (let i = 0; i < 10; i++) addItem('ammo');
    for (let i = 0; i < 8; i++) addItem('heart');
    keys.left = keys.right = keys.up = keys.down = keys.fire = false; act = false;
  }

  // ---- эффекты и урон ----
  const puff = (x, y, n, cols, sp, life) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = rnd(0.2, sp); fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(life * 0.6, life), max: life, col: pick(cols) }); } };
  function scare(x, y, r, secs) {
    for (const p of peds) if (p.st === 'walk' && Math.hypot(p.x - x, p.y - y) < r) { p.flee = secs; const dx = p.x - x, dy = p.y - y; p.d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3); }
    for (const a of animals) if (a.st === 'ok' && a.k !== 'bear' && Math.hypot(a.x - x, a.y - y) < r * 1.3) a.flee = secs;
  }
  function koPed(p, byCar) {
    if (p.st === 'down') return;
    p.st = 'down'; p.dn = 90; stats.ko++; pops.push({ x: p.x, y: p.y - 6, t: 36, s: 'НОК' });
    K().beep(byCar ? 150 : 260, 0.1, 'square', 0.04, 90); scare(p.x, p.y, 60, 160);
  }
  function hurtAnimal(a, dmg, byCar) {
    if (a.st === 'down') return;
    a.hp -= dmg;
    if (a.hp <= 0) { a.st = 'down'; a.dn = 90; stats.ko++; pops.push({ x: a.x, y: a.y - 6, t: 36, s: 'НОК' }); K().beep(byCar ? 150 : 240, 0.1, 'square', 0.04, 90); }
    else { a.flee = 160; if (a.k === 'bear') a.angry = 400; puff(a.x, a.y, 3, ['#ffe45c', '#fff'], 0.8, 8); }
  }
  function explode(x, y) {
    booms.push({ x, y, t: 0 }); shake = 11;
    puff(x, y, 22, ['#ffd23f', '#ff8a3a', '#ff4f2a', '#555'], 2.2, 40);
    K().beep(90, 0.5, 'sawtooth', 0.09, 30);
    wrecks.push({ x, y, a: Math.random() * 6.28, t: 700 });
    for (const p of peds) if (Math.hypot(p.x - x, p.y - y) < 26) koPed(p);
    for (const a of animals) if (Math.hypot(a.x - x, a.y - y) < 26) hurtAnimal(a, 3);
    for (const c of traffic) if (Math.hypot(c.x - x, c.y - y) < 26) c.hp -= 2;
    for (const c of cars) if (Math.hypot(c.x - x, c.y - y) < 26) c.hp -= 2;
    if (Math.hypot(me.x - x, me.y - y) < 26 && me.inv <= 0) hurt(2);
    if (veh && Math.hypot(veh.x - x, veh.y - y) < 26) veh.hp -= 2;
    scare(x, y, 90, 220);
  }
  function hurt(n) {
    if (me.inv > 0) return;
    me.hp -= n; me.inv = 70; shake = Math.max(shake, 6); K().beep(160, 0.15, 'sawtooth', 0.05, 70);
    if (me.hp <= 0) die();
  }
  function die() {
    state = 'dead'; keys.fire = false;
    over.innerHTML = `<h3>ОЙ!</h3><p>Вас отвезли в больницу.<br>Оружие потеряно</p><p class="best">Взрывов: ${stats.boom} · Нокаутов: ${stats.ko}</p><button class="arcbtn" data-act="cityRespawn">ДАЛЬШЕ</button>`;
    over.hidden = false;
  }
  function respawn() { me.x = 140; me.y = 140; me.hp = 5; me.wpn = null; me.ammo = 0; me.inv = 90; veh = null; state = 'play'; over.hidden = true; }
  function sweepCars() {
    for (let i = traffic.length - 1; i >= 0; i--) if (traffic[i].hp <= 0) { const c = traffic.splice(i, 1)[0]; stats.boom++; pops.push({ x: c.x, y: c.y - 8, t: 40, s: 'БУМ!' }); explode(c.x, c.y); }
    for (let i = cars.length - 1; i >= 0; i--) if (cars[i].hp <= 0) { const c = cars.splice(i, 1)[0]; stats.boom++; pops.push({ x: c.x, y: c.y - 8, t: 40, s: 'БУМ!' }); explode(c.x, c.y); }
    if (veh && veh.hp <= 0) { const v = veh; veh = null; me.x = v.x; me.y = v.y; stats.boom++; explode(v.x, v.y); hurt(2); }
  }

  // ---- стрельба ----
  function shoot() {
    if (!me.wpn || me.cd > 0 || me.ammo <= 0) { if (me.wpn && me.ammo <= 0 && me.cd <= 0) { K().beep(120, 0.03, 'square', 0.03); me.cd = 20; } return; }
    const g = GUNS[me.wpn], a = (veh ? veh.a : me.a) + rnd(-g.spread, g.spread), ox = veh ? veh.x : me.x, oy = veh ? veh.y : me.y;
    bullets.push({ x: ox + Math.cos(a) * 7, y: oy + Math.sin(a) * 7, vx: Math.cos(a) * 3.4, vy: Math.sin(a) * 3.4, life: 46 });
    me.ammo--; me.cd = g.cd; K().beep(me.wpn === 'smg' ? 420 : 320, 0.05, 'square', 0.04, 140);
    scare(ox, oy, 70, 150);
    if (me.ammo <= 0) pops.push({ x: ox, y: oy - 10, t: 40, s: 'ПУСТО' });
  }
  function stepBullets() {
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i]; let dead = false;
      for (let s = 0; s < 2 && !dead; s++) {
        b.x += b.vx / 2; b.y += b.vy / 2;
        if (solidAt(b.x, b.y)) { dead = true; puff(b.x, b.y, 3, ['#ffe45c', '#fff'], 0.8, 8); break; }
        for (const c of traffic) if (Math.hypot(c.x - b.x, c.y - b.y) < 6) { c.hp--; dead = true; puff(b.x, b.y, 4, ['#ffe45c', '#ff8a3a'], 1, 10); K().beep(200, 0.04, 'square', 0.03); break; }
        if (dead) break;
        for (const c of cars) if (Math.hypot(c.x - b.x, c.y - b.y) < 6) { c.hp--; dead = true; puff(b.x, b.y, 4, ['#ffe45c', '#ff8a3a'], 1, 10); break; }
        if (dead) break;
        for (const p of peds) if (p.st !== 'down' && Math.hypot(p.x - b.x, p.y - b.y) < 4) { koPed(p); dead = true; break; }
        if (dead) break;
        for (const a of animals) if (a.st !== 'down' && Math.hypot(a.x - b.x, a.y - b.y) < AN[a.k].r) { hurtAnimal(a, 1); dead = true; break; }
      }
      if (--b.life <= 0) dead = true;
      if (dead) bullets.splice(i, 1);
    }
  }

  // ---- движение ----
  function moveFoot() {
    const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (!dx && !dy) { me.ph = 0; return; }
    const l = Math.hypot(dx, dy), sp = 0.75, nx = me.x + dx / l * sp, ny = me.y + dy / l * sp;
    if (!blockedR(nx, me.y, 2.5)) me.x = nx;
    if (!blockedR(me.x, ny, 2.5)) me.y = ny;
    me.a = Math.atan2(dy, dx); me.ph += 0.2;
  }
  function moveVeh() {
    const v = veh, steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), sl = slowAt(v.x, v.y) ? 0.55 : 1, max = 1.5 * sl;
    if (keys.up) v.v += 0.05; else if (keys.down) v.v -= 0.07; else v.v *= 0.97;
    v.v = K().clamp(v.v * 0.995, -0.7, max); if (Math.abs(v.v) < 0.01) v.v = 0;
    v.a += steer * 0.05 * K().clamp(v.v / 0.9, -1, 1);
    const nx = v.x + Math.cos(v.a) * v.v, ny = v.y + Math.sin(v.a) * v.v; let hit = false;
    if (!blockedR(nx, v.y, 3)) v.x = nx; else hit = true;
    if (!blockedR(v.x, ny, 3)) v.y = ny; else hit = true;
    if (hit) { if (Math.abs(v.v) > 0.8) { K().beep(110, 0.08, 'sawtooth', 0.04); shake = Math.max(shake, 4); if (Math.abs(v.v) > 1.1) v.hp -= 0.5; } v.v *= 0.55; }
    me.x = v.x; me.y = v.y;
    for (const c of traffic) if (Math.hypot(c.x - v.x, c.y - v.y) < 8) {
      if (c.stun <= 0) { c.stun = 40; if (Math.abs(v.v) > 0.7) { c.hp -= 1; v.hp -= 1; shake = 7; K().beep(100, 0.12, 'sawtooth', 0.05, 60); } v.v = -v.v * 0.4 - 0.2; }
    }
    for (const c of cars) if (Math.hypot(c.x - v.x, c.y - v.y) < 8 && Math.abs(v.v) > 0.5) { c.hp -= 1; c.v = v.v * 0.6; c.a += rnd(-0.2, 0.2); v.hp -= 0.5; v.v *= 0.4; shake = 5; }
    if (Math.abs(v.v) > 0.5) {
      for (const p of peds) if (p.st !== 'down' && Math.hypot(p.x - v.x, p.y - v.y) < 6) koPed(p, true);
      for (const a of animals) if (a.st !== 'down' && Math.hypot(a.x - v.x, a.y - v.y) < AN[a.k].r + 3) { hurtAnimal(a, a.k === 'bear' ? 2 : 3, true); if (a.k === 'bear') v.hp -= 0.5; }
    }
  }
  function enterExit() {
    if (veh) {
      const v = veh;
      for (const sgn of [1, -1]) {
        const x = v.x + Math.cos(v.a + Math.PI / 2) * 9 * sgn, y = v.y + Math.sin(v.a + Math.PI / 2) * 9 * sgn;
        if (!blockedR(x, y, 2.5)) { me.x = x; me.y = y; cars.push(v); veh = null; return; }
      }
      me.x = v.x; me.y = v.y; cars.push(v); veh = null; return;
    }
    let best = null, bd = 15, from = '';
    cars.forEach((c, i) => { const d = Math.hypot(c.x - me.x, c.y - me.y); if (d < bd) { bd = d; best = i; from = 'cars'; } });
    traffic.forEach((c, i) => { const d = Math.hypot(c.x - me.x, c.y - me.y); if (d < bd) { bd = d; best = i; from = 'traffic'; } });
    if (best === null) return;
    if (from === 'cars') veh = cars.splice(best, 1)[0];
    else {
      const c = traffic.splice(best, 1)[0];
      veh = { x: c.x, y: c.y, a: c.d * Math.PI / 2, v: 0.4, hp: c.hp, pal: c.col, inv: 0 };
      const ti = c.town >= 0 ? c.town : 0, p = newPed(ti); 
      if (p) { p.x = c.x + Math.cos(veh.a + 1.57) * 8; p.y = c.y + Math.sin(veh.a + 1.57) * 8; p.flee = 240; if (!blockedR(p.x, p.y, 2)) peds.push(p); }
      pops.push({ x: c.x, y: c.y - 8, t: 40, s: 'УГНАЛИ!' });
    }
    me.x = veh.x; me.y = veh.y; K().beep(520, 0.06, 'square', 0.04, 780);
  }
  const near = e => Math.abs(e.x - me.x) < 300 && Math.abs(e.y - me.y) < 260;
  function stepPeds() {
    const DX = K().DX, DY = K().DY;
    for (let i = peds.length - 1; i >= 0; i--) {
      const p = peds[i];
      if (p.st === 'down') { if (--p.dn <= 0) peds.splice(i, 1); continue; }
      if (!near(p)) continue;
      if (p.flee > 0) p.flee--;
      const sp = p.flee > 0 ? 0.62 : p.sp;
      let nx = p.x + DX[p.d] * sp, ny = p.y + DY[p.d] * sp;
      if (blockedR(nx, ny, 2) || --p.t <= 0) {
        if (blockedR(nx, ny, 2)) p.d = (p.d + (Math.random() < 0.5 ? 1 : 3)) % 4; else if (Math.random() < 0.4) p.d = (p.d + (Math.random() < 0.5 ? 1 : 3)) % 4;
        p.t = rnd(40, 160); nx = p.x; ny = p.y;
      }
      p.x = nx; p.y = ny; p.ph += sp * 0.5;
    }
  }
  function stepAnimals() {
    for (let i = animals.length - 1; i >= 0; i--) {
      const a = animals[i], def = AN[a.k];
      if (a.st === 'down') { if (--a.dn <= 0) animals.splice(i, 1); continue; }
      if (!near(a)) continue;
      const dx = me.x - a.x, dy = me.y - a.y, d = Math.hypot(dx, dy);
      let sp = def.sp * a.mv;
      if (a.flee > 0) a.flee--;
      if (a.angry > 0) a.angry--;
      if (a.k === 'bear') {
        if ((d < 55 || a.angry > 0) && a.flee <= 0) { a.ang = Math.atan2(dy, dx); sp = 0.7; if (d < 7 && !veh) { hurt(1); a.flee = 50; a.ang += Math.PI; } }
        else if (a.flee > 0) { a.ang = Math.atan2(-dy, -dx); sp = 0.7; }
      } else if (d < 42 || a.flee > 0) { a.ang = Math.atan2(-dy, -dx) + Math.sin(tick / 9 + i) * 0.5; sp = def.fl; }
      if (--a.t <= 0) { a.t = rnd(40, 180); a.mv = Math.random() < 0.3 ? 0 : 1; a.ang += rnd(-1.3, 1.3); }
      const nx = a.x + Math.cos(a.ang) * sp, ny = a.y + Math.sin(a.ang) * sp;
      if (blockedR(nx, ny, 2)) { a.ang += (Math.random() < 0.5 ? 1 : -1) * rnd(1.2, 2.2); a.t = 30; }
      else { a.x = nx; a.y = ny; }
      if (Math.cos(a.ang) > 0.2) a.face = 1; else if (Math.cos(a.ang) < -0.2) a.face = -1;
    }
  }
  function stepTownCar(c) {
    const t = TOWNS[c.town], DX = K().DX, DY = K().DY, fx_ = DX[c.d], fy_ = DY[c.d];
    if (c.stun <= 0) for (const o of traffic) {
      if (o === c || o.town !== c.town) continue;
      const dx = o.x - c.x, dy = o.y - c.y, ahead = dx * fx_ + dy * fy_, side = Math.abs(dx * fy_ - dy * fx_);
      if (ahead > 0 && ahead < 11 && side < 6) return;
    }
    c.x -= t.ox; c.y -= t.oy; c.lx -= t.ox; c.ly -= t.oy;
    K().stepTraffic(c, []);
    c.x += t.ox; c.y += t.oy; c.lx += t.ox; c.ly += t.oy;
  }
  function stepHwCar(c) {
    if (c.stun > 0) { c.stun--; return; }
    const f = c.d === 0 ? 1 : -1;
    for (const o of traffic) if (o !== c && o.hw && o.d === c.d && Math.abs(o.y - c.y) < 8) { const ahead = (o.x - c.x) * f; if (ahead > 0 && ahead < 16) return; }
    c.x += f * c.sp; if (c.x > WPX + 16) c.x = -16; if (c.x < -16) c.x = WPX + 16;
  }
  function stepAll() {
    tick++;
    if (state !== 'play') { stepFx(); return; }
    if (me.cd > 0) me.cd--; if (me.inv > 0) me.inv--;
    if (act) { act = false; enterExit(); }
    if (veh) moveVeh(); else moveFoot();
    if (keys.fire && me.wpn) shoot();
    for (const c of cars) { if (Math.abs(c.v) > 0.02) { const nx = c.x + Math.cos(c.a) * c.v, ny = c.y + Math.sin(c.a) * c.v; if (!blockedR(nx, ny, 3)) { c.x = nx; c.y = ny; } c.v *= 0.9; } else c.v = 0; }
    for (const c of traffic) { if (!near(c)) continue; if (c.hw) stepHwCar(c); else stepTownCar(c); if (!veh && me.inv <= 0 && Math.hypot(c.x - me.x, c.y - me.y) < 7) { hurt(1); c.stun = 40; } }
    stepPeds(); stepAnimals(); stepBullets();
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (Math.hypot(it.x - me.x, it.y - me.y) < 8) {
        if (it.kind === 'heart') { if (me.hp >= 5) continue; me.hp = Math.min(5, me.hp + 1); pops.push({ x: it.x, y: it.y - 6, t: 30, s: '+♥' }); }
        else if (it.kind === 'ammo') { if (!me.wpn) continue; me.ammo += me.wpn === 'smg' ? 25 : 10; pops.push({ x: it.x, y: it.y - 6, t: 30, s: '+патроны' }); }
        else { if (me.wpn === it.kind) me.ammo += GUNS[it.kind].ammo; else { me.wpn = it.kind; me.ammo = GUNS[it.kind].ammo; } pops.push({ x: it.x, y: it.y - 6, t: 40, s: GUNS[it.kind].name }); }
        K().beep(880, 0.08, 'square', 0.04, 1320); items.splice(i, 1); addItem(it.kind);
      }
    }
    sweepCars();
    if (++spawnT >= 60) { spawnT = 0; topUp(); }
    const z = zoneOf(me.x, me.y); if (z !== zone) { zone = z; if (z) banner = { s: z, t: 130 }; }
    if (banner && --banner.t <= 0) banner = null;
    for (const c of traffic.concat(cars)) if (c.hp <= 1 && tick % 7 === 0 && near(c)) puff(c.x, c.y, 1, ['#444', '#666', '#888'], 0.4, 26);
    if (veh && veh.hp <= 1 && tick % 7 === 0) puff(veh.x, veh.y, 1, ['#444', '#666', '#888'], 0.4, 26);
    stepFx();
  }
  function topUp() {
    TOWNS.forEach((t, i) => {
      if (peds.filter(p => p.town === i && p.st !== 'down').length < PED_T) { const p = newPed(i, me); if (p) peds.push(p); }
      if (traffic.filter(c => c.town === i).length < TRAF_T) { const c = newTownCar(i, me); if (c) traffic.push(c); }
    });
    if (traffic.filter(c => c.hw).length < HW_N) { const c = newHwCar(me); if (c) traffic.push(c); }
    FORESTS.forEach((f, i) => { if (animals.filter(a => a.fi === i && a.st !== 'down').length < ANI_T) { const a = newAnimal(i, me); if (a) animals.push(a); } });
  }
  function stepFx() {
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.x += f.vx; f.y += f.vy; f.vx *= 0.96; f.vy *= 0.95; if (--f.life <= 0) fx.splice(i, 1); }
    for (let i = booms.length - 1; i >= 0; i--) if (++booms[i].t > 26) booms.splice(i, 1);
    for (let i = wrecks.length - 1; i >= 0; i--) if (--wrecks[i].t <= 0) wrecks.splice(i, 1);
    pops.forEach(p => p.t--); pops = pops.filter(p => p.t > 0);
    if (shake > 0) shake -= 0.5;
  }

  // ---- рисование ----
  function flat(rows, pal, x0, y0, flip) {
    for (let r = 0; r < rows.length; r++) { const row = flip ? [...rows[r]].reverse().join('') : rows[r]; for (let c = 0; c < row.length; c++) { const ch = row[c]; if (ch !== '.') { ctx.fillStyle = pal[ch]; ctx.fillRect(x0 + c, y0 + r, 1, 1); } } }
  }
  function sprite(rows, pal, cx, cy, ang) {
    const w = rows[0].length, h = rows.length, th = ang + Math.PI / 2, cs = Math.cos(th), sn = Math.sin(th), R = Math.ceil(Math.hypot(w, h) / 2);
    for (let iy = -R; iy <= R; iy++) for (let ix = -R; ix <= R; ix++) {
      const u = ix * cs + iy * sn, v = -ix * sn + iy * cs, col = Math.floor(u + w / 2), row = Math.floor(v + h / 2);
      if (col < 0 || row < 0 || col >= w || row >= h) continue;
      const ch = rows[row][col]; if (ch === '.') continue;
      ctx.fillStyle = pal[ch]; ctx.fillRect(Math.round(cx) + ix, Math.round(cy) + iy, 1, 1);
    }
  }
  let burnt = null;
  function drawPed(p, cx, cy) {
    const x = Math.round(p.x - cx - 2), y = Math.round(p.y - cy - 4);
    if (p.st === 'down') {
      flat(LYING, p.pal, Math.round(p.x - cx - 3), Math.round(p.y - cy - 1));
      ctx.fillStyle = '#ffe45c'; const a = tick / 5;
      for (let i = 0; i < 3; i++) ctx.fillRect(Math.round(p.x - cx + Math.cos(a + i * 2.1) * 5), Math.round(p.y - cy - 5 + Math.sin(a + i * 2.1) * 2), 1, 1);
      return;
    }
    flat(PED, p.pal, x, y); flat(LEG[Math.floor(p.ph) % 2], p.pal, x, y + 6);
    if (p.flee > 0 && (tick >> 3) % 2) { ctx.fillStyle = '#fff'; ctx.fillRect(x + 2, y - 4, 1, 2); ctx.fillRect(x + 2, y - 1, 1, 1); }
  }
  function drawAnimal(a, cx, cy) {
    const d = AN[a.k], w = d.spr[0].length, x = Math.round(a.x - cx - w / 2), y = Math.round(a.y - cy - d.spr.length / 2);
    if (a.st === 'down') {
      ctx.save(); ctx.globalAlpha = 0.85; flat(d.spr, d.pal, x, y + 1, a.face < 0); ctx.restore();
      ctx.fillStyle = '#ffe45c'; const t = tick / 5;
      for (let i = 0; i < 3; i++) ctx.fillRect(Math.round(a.x - cx + Math.cos(t + i * 2.1) * 5), Math.round(a.y - cy - 6 + Math.sin(t + i * 2.1) * 2), 1, 1);
      return;
    }
    flat(d.spr, d.pal, x, y + (a.mv && (tick >> 3) % 2 ? 0 : 0), a.face < 0);
    if (a.k === 'bear' && (a.angry > 0 || a.flee <= 0) && Math.hypot(a.x - me.x, a.y - me.y) < 55 && (tick >> 3) % 2) { ctx.fillStyle = '#ff5a5a'; ctx.fillRect(x + 4, y - 4, 1, 2); ctx.fillRect(x + 4, y - 1, 1, 1); }
    if (a.flee > 0 && a.k !== 'bear' && (tick >> 3) % 2) { ctx.fillStyle = '#fff'; ctx.fillRect(x + 2, y - 4, 1, 2); ctx.fillRect(x + 2, y - 1, 1, 1); }
  }
  function draw() {
    const W = K().W, H = K().H, clamp = K().clamp;
    const camX = Math.round(clamp(me.x - W / 2, 0, WPX - W)), camY = Math.round(clamp(me.y - (H - 12) / 2 - 6, 0, HPX - H));
    const sx = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0, sy = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0;
    burnt = burnt || K().carColors(['#2b2b33', '#444450']);
    const vis = (x, y) => x - camX > -24 && x - camX < W + 24 && y - camY > -24 && y - camY < H + 24;
    ctx.save(); ctx.translate(sx, sy);
    ctx.drawImage(world, camX, camY, W, H, 0, 0, W, H);
    for (const w of wrecks) if (vis(w.x, w.y)) { sprite(K().CAR, burnt, w.x - camX, w.y - camY, w.a); if (tick % 6 < 3) { ctx.fillStyle = '#ff8a3a'; ctx.fillRect(Math.round(w.x - camX + (w.a * 7 % 3)), Math.round(w.y - camY - 2), 2, 2); } }
    for (const it of items) if (vis(it.x, it.y)) {
      const bob = Math.round(Math.sin(tick / 8 + it.t) * 1.5), x = Math.round(it.x - camX - 3), y = Math.round(it.y - camY - 3 + bob);
      if (it.kind === 'heart') flat(K().HEART, { x: '#ff4f6d' }, x, y);
      else { ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x - 1, y - 1, 9, 6); flat(ITEM_ICO[it.kind], { g: '#e8e8f0', y: '#ffd23f', o: '#c28a2a' }, x, y); }
    }
    for (const c of cars) if (vis(c.x, c.y)) sprite(K().CAR, c.pal, c.x - camX, c.y - camY, c.a);
    for (const c of traffic) if (vis(c.x, c.y)) sprite(K().CAR, c.col, c.x - camX, c.y - camY, c.d * Math.PI / 2);
    for (const p of peds) if (vis(p.x, p.y)) drawPed(p, camX, camY);
    for (const a of animals) if (vis(a.x, a.y)) drawAnimal(a, camX, camY);
    if (veh) sprite(K().CAR, veh.pal, veh.x - camX, veh.y - camY, veh.a);
    else if (!(me.inv > 0 && (tick >> 2) % 2)) {
      const pal = { h: '#3a2418', s: '#f2c9a0', c: '#ff4f9a', p: '#2f3f6a' }, x = Math.round(me.x - camX - 2), y = Math.round(me.y - camY - 4);
      flat(PED, pal, x, y); flat(LEG[Math.floor(me.ph) % 2], pal, x, y + 6);
      if (me.wpn) { ctx.fillStyle = '#dcdcea'; for (let i = 3; i < 7; i++) ctx.fillRect(Math.round(me.x - camX + Math.cos(me.a) * i), Math.round(me.y - camY - 1 + Math.sin(me.a) * i), 1, 1); }
    }
    if (veh && me.wpn) { ctx.fillStyle = '#ffe45c'; ctx.fillRect(Math.round(veh.x - camX + Math.cos(veh.a) * 9), Math.round(veh.y - camY + Math.sin(veh.a) * 9), 1, 1); }
    ctx.fillStyle = '#fff6a0'; for (const b of bullets) ctx.fillRect(Math.round(b.x - camX), Math.round(b.y - camY), 2, 2);
    for (const f of fx) { ctx.globalAlpha = Math.max(0, f.life / f.max); ctx.fillStyle = f.col; ctx.fillRect(Math.round(f.x - camX), Math.round(f.y - camY), 2, 2); }
    ctx.globalAlpha = 1;
    for (const b of booms) {
      const r = Math.round(4 + b.t * 0.7), col = b.t < 6 ? '#ffffff' : b.t < 14 ? '#ffd23f' : b.t < 20 ? '#ff8a3a' : '#774433';
      K().disc(ctx, Math.round(b.x - camX), Math.round(b.y - camY), r, col);
      if (b.t < 16) K().disc(ctx, Math.round(b.x - camX), Math.round(b.y - camY), Math.max(1, r - 4), '#ff4f2a');
    }
    ctx.restore();
    ctx.font = 'bold 8px monospace'; ctx.textBaseline = 'top';
    for (const p of pops) { ctx.fillStyle = '#ffe45c'; ctx.fillText(p.s, Math.round(p.x - camX) - 4, Math.round(p.y - camY - (40 - p.t) / 3)); }
    ctx.fillStyle = 'rgba(10,8,30,.78)'; ctx.fillRect(0, 0, W, 11);
    for (let i = 0; i < 5; i++) flat(K().HEART, { x: i < me.hp ? '#ff4f6d' : '#4a3a55' }, 2 + i * 8, 2);
    ctx.fillStyle = '#ffe45c'; ctx.fillText(me.wpn ? GUNS[me.wpn].name.slice(0, 3) + ' ' + me.ammo : 'БЕЗ ОРУЖИЯ', 46, 2);
    ctx.fillStyle = '#9fb0ff'; ctx.fillText('БУМ ' + stats.boom + ' НОК ' + stats.ko, 102, 2);
    if (banner) { const a = Math.min(1, banner.t / 20); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(10,8,30,.8)'; const w = banner.s.length * 5 + 10; ctx.fillRect(Math.round(W / 2 - w / 2), 14, w, 11); ctx.fillStyle = '#fff'; ctx.fillText(banner.s, Math.round(W / 2 - w / 2) + 5, 16); ctx.globalAlpha = 1; }
    ctx.globalAlpha = 0.85; ctx.fillStyle = '#0d0b1f'; ctx.fillRect(W - 63, H - 51, 62, 50); ctx.drawImage(mini, W - 62, H - 50); ctx.globalAlpha = 1;
    if ((tick >> 3) % 2) { ctx.fillStyle = '#ff4f9a'; ctx.fillRect(Math.round(W - 62 + me.x / WPX * 60) - 1, Math.round(H - 50 + me.y / HPX * 48) - 1, 3, 3); }
    if (!veh) {
      const nearCar = cars.concat(traffic).some(c => Math.hypot(c.x - me.x, c.y - me.y) < 15);
      if (nearCar) { ctx.fillStyle = 'rgba(10,8,30,.8)'; ctx.fillRect(2, H - 14, 92, 11); ctx.fillStyle = '#fff'; ctx.fillText('✋ СЕСТЬ В МАШИНУ', 5, H - 12); }
    }
  }
  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (document.hidden) { last = ts; return; }
    acc += Math.min(100, ts - (last || ts)); last = ts;
    for (let n = 0; acc >= 16.67 && n < 6; n++) { stepAll(); acc -= 16.67; }
    draw();
  }

  // ---- ввод ----
  const KEYMAP = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down', ' ': 'fire', f: 'fire' };
  const onKey = down => e => {
    if (e.key === 'e' || e.key === 'Enter') { if (down && state === 'play') act = true; e.preventDefault(); return; }
    const k = KEYMAP[e.key]; if (!k) return; keys[k] = down; e.preventDefault();
  };
  const kd = onKey(true), ku = onKey(false);
  function release() { Object.keys(keys).forEach(k => keys[k] = false); document.querySelectorAll('.citypad [data-hold]').forEach(b => b.classList.remove('hold')); }
  function bindPad(el) {
    el.querySelectorAll('[data-hold]').forEach(b => {
      const set = v => e => { e.preventDefault(); keys[b.dataset.hold] = v; b.classList.toggle('hold', v); };
      b.addEventListener('pointerdown', e => { b.setPointerCapture && b.setPointerCapture(e.pointerId); set(true)(e); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => b.addEventListener(t, set(false)));
      b.addEventListener('contextmenu', e => e.preventDefault());
    });
    el.querySelectorAll('[data-tap]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); if (state === 'play') act = true; }));
  }
  function titleScreen() {
    state = 'title';
    over.innerHTML = `<h3>СВОБОДНЫЙ<br>ГОРОД</h3><p>4 города, трасса и леса.<br>Угоняйте машины, ищите 🔫,<br>встречайте оленей и медведей.<br>Всё мультяшное: без крови</p><button class="arcbtn" data-act="cityStart">ИГРАТЬ</button>`;
    over.hidden = false;
  }
  function mount(el) {
    stop();
    el.innerHTML = `
      <div class="row head"><button class="btn round" data-act="closeArcade" aria-label="Назад">‹</button><h2 class="grow">🌆 Свободный город</h2>
        <button class="btn round" data-act="arcMute" id="arcMute" aria-label="Звук">${K().store.mute ? '🔇' : '🔊'}</button></div>
      <div class="arcwrap"><canvas id="cityc" width="${K().W}" height="${K().H}"></canvas><div class="arcover" id="cityOver" hidden></div></div>
      <div class="arcpad citypad">
        <div class="dpad"><button class="u" data-hold="up" aria-label="Вверх / газ">▲</button><button class="l" data-hold="left" aria-label="Влево">◀</button><button class="r" data-hold="right" aria-label="Вправо">▶</button><button class="d" data-hold="down" aria-label="Вниз / тормоз">▼</button></div>
        <div class="acts"><button data-hold="fire" aria-label="Огонь">🔫</button><button data-tap="1" aria-label="Сесть или выйти">✋</button></div>
      </div>
      <p class="muted" style="margin:12px 4px">Пешком стрелки двигают вас по сторонам, в машине — газ, тормоз и руль. 🔫 стреляет (сначала найдите оружие на карте), ✋ садится в ближайшую машину (даже чужую) и выходит. Сердечки лечат. Внизу справа мини-карта: четыре города, трасса посередине и леса между ними. Берегитесь медведей! На компьютере: стрелки или WASD, пробел — огонь, E — сесть/выйти.</p>`;
    cv = el.querySelector('#cityc'); ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; over = el.querySelector('#cityOver');
    bindPad(el); document.addEventListener('keydown', kd); document.addEventListener('keyup', ku); window.addEventListener('blur', release);
    reset(); titleScreen(); mounted = true; last = 0; acc = 0; raf = requestAnimationFrame(loop);
  }
  function stop() {
    if (!mounted) return; cancelAnimationFrame(raf); raf = 0; mounted = false; release();
    document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); window.removeEventListener('blur', release);
  }
  return {
    mount, stop,
    start: () => { if (!mounted) return; reset(); state = 'play'; over.hidden = true; K().beep(520, 0.07, 'square', 0.04, 780); },
    respawn: () => { if (state === 'dead') respawn(); },
    debug: () => ({ state, me, veh, traffic, cars, peds, animals, bullets, items, stats, wrecks, solidAt, zoneOf, slowAt }),
    debugSet: o => { Object.assign(me, o.me || {}); if (o.pedsAt) peds.push(Object.assign(newPed(0), o.pedsAt)); if (o.animal) animals.push(Object.assign(newAnimal(0), o.animal)); }
  };
})();
