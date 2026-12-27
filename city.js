/* Свободный город 3.0: открытый мир в стиле GTA (7×4 локации, 3 трассы).
   Вертолёт, танк, катера, полиция, скорая и пожарная, СТО с тюнингом, оружейка, банки, покупка домов с сохранением,
   режим «Безумие», динамическая погода, большая карта с GPS-навигатором, 8-bit радио и полноэкранный горизонтальный режим. */
const City = (() => {
  const K = () => Arcade.kit;
  const T = 8, SAVE_KEY = 'nm-city-save-v1';
  const TRAF_T = 5, HW_N = 9, ANI_T = 5;
  let cv, ctx, over, raf = 0, last = 0, acc = 0, mounted = false, tick = 0, state = 'title', fs = false, mapOpen = false;
  let fsHideT = 0;
  let W_, me, veh, traffic, cars, cops, ems, peds, animals, bullets, items, barrels, fx, booms, wrecks, pops, stats, shake, spawnT, banner, zone, clock;
  let wanted = 0, wantedT = 0, starCd = 0, hintHeat = false, copCd = 0, money = 100, mission = null, rampage = null, nitro = 100, waypoint = null;
  let houses = [], homePos = null, tune = { turbo: 0, armor: 0, nitro: 0 }, incomeT = 0, bankCd = {};
  let weather = 'clear', weatherT = 1800, lightning = 0;
  const keys = { left: false, right: false, up: false, down: false, fire: false, boost: false, ax: 0, ay: 0 };
  let act = false, swap = false;
  let pref = { ctl: 'stick', drive: 'easy', view: 'third', res: 2, v5: 0 };
  let RES = 1, hurtFx = 0, slowN = 0, frameMs = 0, autoRes = 2, fastN = 0, lookY = 0, lookP = 0, lookIdle = 0;
  let view = 'third', look = null;
  try { Object.assign(pref, JSON.parse(localStorage.getItem('nm-city')) || {}); } catch (e) { /* пусто */ }
  if (!pref.v5) { pref.v5 = 1; pref.res = 2; } // раньше игра сама понижала качество — теперь выбор остаётся за игроком
  if (!['top', 'third', 'first'].includes(pref.view)) pref.view = 'third';
  view = pref.view;
  const resOf = () => view === 'top' ? 1 : pref.res === 'auto' ? autoRes : clamp(+pref.res || 2, 1, 4);

  const PED = ['.hhh.', '.sss.', 'ccccc', 'scccs', '.ccc.', '.ppp.'];
  const LEG = [['.p.p.'], ['..pp.']];
  const LYING = ['hsccppp', 'hsccppp'];
  const AN = {
    rabbit: { hp: 1, sp: 0.28, fl: 1.0, r: 3, spr: ['...w.', '..www', 'wwwwp', '.w.w.'], pal: { w: '#f4f0ea', p: '#ff9fc4' } },
    deer: { hp: 2, sp: 0.3, fl: 0.95, r: 5, spr: ['.....a.a', '.....aaa', '.bbbbba.', 'bbbbbbb.', '.l.l.l.l'], pal: { a: '#d8b080', b: '#a06a3a', l: '#5a3a20' } },
    bear: { hp: 4, sp: 0.26, fl: 0.7, r: 5, aggr: 55, spr: ['......bb.', '.bbbbbbbb', 'bbbbbbbbs', 'bbbbbbbbb', '.bb..bb..'], pal: { b: '#5a3a24', s: '#d0a070' } },
    wolf: { hp: 3, sp: 0.3, fl: 0.8, r: 4, aggr: 60, spr: ['.....bb.b', '.bbbbbbbb', 'bbbbbbbbs', 'bbbbbbbbb', '.b.b.b.b.'], pal: { b: '#8a8a9a', s: '#e0e0ea' } },
    coyote: { hp: 2, sp: 0.3, fl: 0.8, r: 4, aggr: 55, spr: ['.....bb.b', '.bbbbbbbb', 'bbbbbbbbs', 'bbbbbbbbb', '.b.b.b.b.'], pal: { b: '#b88850', s: '#f0d8a8' } },
    cow: { hp: 3, sp: 0.15, fl: 0.5, r: 5, spr: ['.k....kk.', 'kwwwwwwww', 'wkwwwkwwp', 'wwwwwwwww', '.w.w.w.w.'], pal: { k: '#2a2a32', w: '#f4f4f4', p: '#ffb0b0' } },
    sheep: { hp: 2, sp: 0.18, fl: 0.6, r: 4, spr: ['.wwww..', 'wwwwwdd', 'wwwwwwd', 'wwwwwww', '.l..l..'], pal: { w: '#f4f4ee', d: '#3a3a42', l: '#3a3a42' } },
    camel: { hp: 3, sp: 0.22, fl: 0.7, r: 6, spr: ['..h.h.....', '.hhhhh..bb', 'hhhhhhhbbb', 'hhhhhhhhb.', '.hhhhhh...', '.l.l.l.l..'], pal: { h: '#d8a868', b: '#c08850', l: '#8a6a3a' } },
    crab: { hp: 1, sp: 0.25, fl: 0.55, r: 2, spr: ['x...x', 'xxxxx', '.x.x.'], pal: { x: '#e8453a' } }
  };
  const WPN_ORDER = ['pistol', 'shotgun', 'smg', 'rpg'];
  const GUNS = {
    pistol: { name: 'ПИСТОЛЕТ', short: 'ПИС', ammo: 18, cd: 15, spread: 0.03, pellets: 1, speed: 3.5, dmg: 1 },
    shotgun: { name: 'ДРОБОВИК', short: 'ДРБ', ammo: 10, cd: 28, spread: 0.22, pellets: 5, speed: 3.3, dmg: 1 },
    smg: { name: 'АВТОМАТ', short: 'АВТ', ammo: 45, cd: 5, spread: 0.1, pellets: 1, speed: 3.7, dmg: 1 },
    rpg: { name: 'РАКЕТНИЦА', short: 'РПГ', ammo: 4, cd: 40, spread: 0.02, pellets: 1, speed: 2.8, dmg: 4, rocket: true }
  };
  const ITEM_ICO = {
    pistol: ['..gg...', '.gggggg', '.gg....', '.gg....'],
    shotgun: ['gggggggg', 'gg..gg..', 'gg......'],
    smg: ['gggggggg', 'gggggg..', '.gg.gg..', '.gg.....'],
    rpg: ['ooyyoooo', 'oooooooo', '..oo....'],
    ammo: ['yyyyy', 'yoooy', 'yoooy', 'yyyyy'],
    armor: ['.bbbb.', 'bbbbbb', 'bbbbbb', '.bbbb.', '..bb..'],
    cash: ['cccccc', 'cggggc', 'cccccc'],
    badge: ['.yyyy.', 'yoooby', 'yobboy', '.yooy.', '..yy..'],
    nitro: ['.bb.', 'bbbb', 'bggb', 'bggb', 'bbbb'],
    medkit: ['wwwwww', 'wwrrww', 'wrrrrw', 'wwrrww', 'wwwwww']
  };
  const VEH_CLS = {
    normal: { max: 1.55, hp: 4 },
    sport: { max: 2.1, hp: 4 },
    armor: { max: 1.4, hp: 10 },
    cop: { max: 1.9, hp: 6 },
    tank: { max: 1.15, hp: 22 },
    heli: { max: 2.25, hp: 9 },
    boat: { max: 1.8, hp: 6 }
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const SHIRT = ['#4f8dff', '#ffb15c', '#8dff7a', '#c28bff', '#f2f2f2', '#ff6f91', '#5ad1c8'], HAIR = ['#2a1d12', '#6a3a1a', '#e8c547', '#1a1a1a', '#b03030'], PANTS = ['#2f3f6a', '#3a3a3a', '#5a4a30'];
  const pedPal = (c, h, p) => ({ h, s: '#f2c9a0', c, p });
  const COP_PAL = { h: '#1d2d5c', s: '#f2c9a0', c: '#2c54b8', p: '#182448' };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const vw = () => fs ? 320 : K().W;
  const vh = () => K().H;

  // ---- сохранение прогресса (автосохранение + «Продолжить» / «Новая игра») ----
  const SAVE2 = 'nm-city-save-v2';
  let story = { ch: 0, step: 0, done: false, intro: -1 }, quest = null, dlg = null, played = 0, saveFlash = 0, chapGap = 0;
  const readSave = () => { try { const s = JSON.parse(localStorage.getItem(SAVE2) || 'null'); return s && s.v === 2 ? s : null; } catch (e) { return null; } };
  function saveProgress(flash) {
    if (!me || state === 'title') return;
    try {
      const inVeh = veh && !veh.dead;
      localStorage.setItem(SAVE2, JSON.stringify({
        v: 2, t: Date.now(), money, invW: me.invW, wpn: me.wpn, arm: me.arm, hp: me.hp, stats, houses, tune, clock, played,
        pos: { x: Math.round(me.x), y: Math.round(me.y), a: me.a }, story, car: inVeh ? { cls: veh.cls } : null
      }));
      if (flash) saveFlash = 90;
    } catch (e) { /* ок */ }
  }
  function loadProgress() {
    const s = readSave(); if (!s) return false;
    if (typeof s.money === 'number') money = s.money;
    if (s.invW) Object.assign(me.invW, s.invW);
    if (s.wpn && me.invW[s.wpn] > 0) me.wpn = s.wpn;
    if (typeof s.arm === 'number') me.arm = clamp(s.arm, 0, 5);
    if (typeof s.hp === 'number') me.hp = clamp(s.hp, 1, 5);
    if (s.stats) Object.assign(stats, s.stats);
    if (Array.isArray(s.houses)) houses = s.houses;
    if (s.tune) Object.assign(tune, s.tune);
    if (typeof s.clock === 'number') clock = s.clock;
    if (typeof s.played === 'number') played = s.played;
    if (s.story) story = Object.assign({ ch: 0, step: 0, done: false, intro: -1 }, s.story);
    if (s.pos && s.pos.x > 0 && s.pos.x < W_.WPX && s.pos.y > 0 && s.pos.y < W_.HPX && !blockedR(s.pos.x, s.pos.y, 3)) { me.x = s.pos.x; me.y = s.pos.y; me.a = s.pos.a || 0; }
    return true;
  }
  const wipeSave = () => { try { localStorage.removeItem(SAVE2); localStorage.removeItem(SAVE_KEY); } catch (e) { /* ок */ } };

  // ---- мир ----
  const solidAt = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); return tx < 0 || ty < 0 || tx >= W_.WT || ty >= W_.HT || W_.solid[ty * W_.WT + tx] === 1; };
  const waterAt = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); return tx >= 0 && ty >= 0 && tx < W_.WT && ty < W_.HT && W_.water[ty * W_.WT + tx] === 1; };
  const slowAt = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); return tx >= 0 && ty >= 0 && tx < W_.WT && ty < W_.HT && W_.slow[ty * W_.WT + tx] === 1; };
  const blockedR = (x, y, r) => solidAt(x - r, y) || solidAt(x + r, y) || solidAt(x, y - r) || solidAt(x, y + r);
  const waterBlocked = (x, y, r) => !waterAt(x - r, y) || !waterAt(x + r, y) || !waterAt(x, y - r) || !waterAt(x, y + r);

  // ---- время суток ----
  const TOD = [[0, [58, 69, 144]], [5, [74, 85, 158]], [6.5, [255, 201, 160]], [8, [255, 255, 255]], [17, [255, 255, 255]], [18.5, [255, 176, 128]], [20, [106, 98, 168]], [21.5, [58, 69, 144]], [24, [58, 69, 144]]];
  function todColor(h) {
    for (let i = 0; i < TOD.length - 1; i++) if (h <= TOD[i + 1][0]) { const a = TOD[i], b = TOD[i + 1], t = (h - a[0]) / (b[0] - a[0]); return a[1].map((v, k) => Math.round(v + (b[1][k] - v) * t)); }
    return TOD[TOD.length - 1][1];
  }
  const fmtClock = h => { const m = Math.floor(h * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };

  // ---- цвета особых машин ----
  let palCop = null, palArmor = null, palSports = null, palAmb = null, palFire = null, burnt = null;
  function initCarPals() {
    palCop = K().carColors(['#1d2438', '#f2f4ff']);
    palArmor = K().carColors(['#4d5a42', '#35402d']);
    palAmb = K().carColors(['#f4f4f8', '#ff3b5c']);
    palFire = K().carColors(['#e02828', '#ffd23f']);
    palSports = [K().carColors(['#ff2e63', '#ff7aa0']), K().carColors(['#00d2ff', '#80ecff']), K().carColors(['#ffd23f', '#fff099']), K().carColors(['#9d4edd', '#d0a3ff'])];
    burnt = K().carColors(['#2b2b33', '#444450']);
  }
  function makeCar(x, y, a, cls, pal) {
    cls = cls || 'normal';
    const def = VEH_CLS[cls] || VEH_CLS.normal;
    const bonusHp = (cls === 'normal' || cls === 'sport' || cls === 'cop') ? tune.armor * 3 : 0;
    if (!pal) pal = cls === 'cop' ? palCop : cls === 'armor' || cls === 'tank' ? palArmor : cls === 'sport' ? pick(palSports) : pick(K().TRAFFIC);
    return { x, y, a, v: 0, hp: def.hp + bonusHp, maxHp: def.hp + bonusHp, cls, pal, inv: 0, cd: 0 };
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
  const anySpot = (minD, from) => spot({ x: 0, y: 0, w: W_.WPX, h: W_.HPX }, minD, from) || { x: W_.start.x, y: W_.start.y + 10 };
  function makePed(x, y, ci, isCop) {
    return { x, y, cell: ci, d: Math.floor(Math.random() * 4), t: rnd(40, 160), sp: isCop ? 0.56 : rnd(0.22, 0.34), flee: 0, st: 'walk', dn: 0, pal: isCop ? COP_PAL : pedPal(pick(SHIRT), pick(HAIR), pick(PANTS)), ph: Math.random() * 6, cop: !!isCop, cd: 40 };
  }
  function newPed(ci, from) { const s = spot(W_.cells[ci], from ? 70 : 0, from); return s ? makePed(s.x, s.y, ci, false) : null; }
  function newAnimal(ci, from) {
    const c = W_.cells[ci], s = spot(c, from ? 80 : 0, from); if (!s) return null;
    let r = Math.random(), k = c.ani[0][0]; for (const [n, w] of c.ani) { if ((r -= w) <= 0) { k = n; break; } }
    return { k, x: s.x, y: s.y, ci, ang: rnd(0, 6.28), t: rnd(40, 180), flee: 0, hp: AN[k].hp, face: 1, st: 'ok', dn: 0, mv: 1, angry: 0 };
  }
  function newTownCar(ci, from) {
    const c0 = W_.cells[ci], c = K().makeTraffic(-9999, -9999, c0.nb || 5); if (!c) return null;
    c.x += c0.x; c.y += c0.y; c.lx += c0.x; c.ly += c0.y; c.town = ci; c.hp = 4; c.hw = false; c.cls = Math.random() < 0.2 ? 'sport' : 'normal';
    if (from && Math.hypot(c.x - from.x, c.y - from.y) < 70) return null;
    return c;
  }
  function newHwCar(from) {
    const hy = pick(W_.HWYS), d = Math.random() < 0.5 ? 0 : 2, lane = hy + (d === 0 ? pick([56, 72]) : pick([16, 32])), x = rnd(0, W_.WPX);
    if (from && Math.hypot(x - from.x, lane - from.y) < 90) return null;
    const sport = Math.random() < 0.3;
    return { x, y: lane, d, sp: sport ? rnd(1.5, 2.0) : rnd(1.0, 1.6), col: sport ? pick(palSports) : pick(K().TRAFFIC), stun: 0, hp: 4, hw: true, town: -1, cls: sport ? 'sport' : 'normal' };
  }
  function parkedCar(ci) {
    const t = W_.cells[ci], k = Math.floor(Math.random() * (t.nb || 5)), p = rnd(20, (t.nb || 5) * 64 + 4), side = Math.random() < 0.5 ? 4 : 20, horiz = Math.random() < 0.5;
    const x = t.x + (horiz ? p : k * 64 + side), y = t.y + (horiz ? k * 64 + side : p);
    if (blockedR(x, y, 4)) return null;
    return makeCar(x, y, horiz ? (side === 4 ? Math.PI : 0) : (side === 4 ? -Math.PI / 2 : Math.PI / 2), Math.random() < 0.25 ? 'sport' : 'normal');
  }
  function addItem(kind, pos) { const s = pos || anySpot(40, me); items.push({ x: s.x, y: s.y, kind, t: Math.random() * 6 }); }
  const maxNitro = () => 100 + tune.nitro * 50;

  function reset(fresh) {
    K().useLayout();
    initCarPals();
    if (!W_) { W_ = World.build(K()); MINI_H = Math.round(MINI_W * W_.HPX / W_.WPX); }
    quest = null; dlg = null;
    const th = K().store.theme; clock = th === 'night' ? 22.5 : th === 'sunset' ? 18 : 9;
    me = { x: W_.start.x, y: W_.start.y, hp: 5, arm: 2, a: 0, wpn: 'pistol', invW: { pistol: 18, shotgun: 0, smg: 0, rpg: 0 }, cd: 0, inv: 0, ph: 0 };
    stats = { boom: 0, ko: 0, mis: 0 };
    money = 100; houses = []; tune = { turbo: 0, armor: 0, nitro: 0 }; story = { ch: 0, step: 0, done: false, intro: -1 }; played = 0; chapGap = 0;
    if (!fresh) loadProgress();
    homePos = W_.start;
    if (houses.length) {
      const hp = W_.pois.find(p => p.type === 'house' && houses.includes(p.label));
      if (hp) homePos = { x: hp.x, y: hp.y };
    }
    veh = null; traffic = []; cars = []; cops = []; ems = []; peds = []; animals = []; bullets = []; items = []; fx = []; booms = []; wrecks = []; pops = [];
    barrels = W_.barrels.map(b => ({ x: b.x, y: b.y, kind: b.kind, hp: 1 }));
    shake = 0; spawnT = 0; banner = null; zone = ''; wanted = 0; wantedT = 0; starCd = 0; eventT = 2400; copCd = 0; mission = null; rampage = null; nitro = maxNitro(); waypoint = null; mapOpen = false; bankCd = {};
    weather = 'clear'; weatherT = 1800; lightning = 0;
    cars.push(makeCar(me.x + 14, me.y, 0, 'sport', K().PALS[K().store.car] || K().PALS[0]));
    W_.cells.forEach((c, i) => {
      const near_ = Math.hypot(c.x + c.w / 2 - me.x, c.y + c.h / 2 - me.y) < 250 ? me : null;
      if (c.t === 'town') {
        for (let n = 0; n < 4; n++) { const p = parkedCar(i); if (p) cars.push(p); }
        for (let n = 0; n < TRAF_T; n++) { const t = newTownCar(i, near_); if (t) traffic.push(t); }
      }
      for (let n = 0; n < c.peds; n++) { const p = newPed(i, near_); if (p) peds.push(p); }
      if (c.ani) for (let n = 0; n < ANI_T; n++) { const a = newAnimal(i); if (a) animals.push(a); }
    });
    for (const e of W_.extras) cars.push(makeCar(e.x, e.y, e.a, e.cls || 'normal'));
    for (let n = 0; n < HW_N * 3; n++) { const c = newHwCar(me); if (c) traffic.push(c); }
    for (let i = 0; i < 12; i++) addItem('pistol');
    for (let i = 0; i < 8; i++) addItem('shotgun');
    for (let i = 0; i < 8; i++) addItem('smg');
    for (let i = 0; i < 5; i++) addItem('rpg');
    for (let i = 0; i < 18; i++) addItem('ammo');
    for (let i = 0; i < 12; i++) addItem('heart');
    for (let i = 0; i < 10; i++) addItem('armor');
    for (let i = 0; i < 16; i++) addItem('cash');
    for (let i = 0; i < 6; i++) addItem('badge');
    for (let i = 0; i < 8; i++) addItem('nitro');
    for (let i = 0; i < 8; i++) addItem('medkit');
    keys.left = keys.right = keys.up = keys.down = keys.fire = keys.boost = false; keys.ax = keys.ay = 0; act = false; swap = false;
  }

  // ---- скорая помощь и пожарная ----
  function summonEms(kind, tx, ty) {
    if (ems.length >= 3) return;
    const a = rnd(0, 6.28), x = clamp(tx + Math.cos(a) * 150, 16, W_.WPX - 16), y = clamp(ty + Math.sin(a) * 150, 16, W_.HPX - 16);
    if (blockedR(x, y, 4)) return;
    ems.push({ kind, x, y, tx, ty, a: Math.atan2(ty - y, tx - x), v: 0.9, t: 320, pal: kind === 'fire' ? palFire : palAmb });
  }
  function stepEms() {
    for (let i = ems.length - 1; i >= 0; i--) {
      const e = ems[i];
      if (--e.t <= 0) { ems.splice(i, 1); continue; }
      const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy);
      if (d > 18) {
        const ta = Math.atan2(dy, dx);
        let da = ta - e.a; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
        e.a += clamp(da, -0.08, 0.08);
        const nx = e.x + Math.cos(e.a) * e.v, ny = e.y + Math.sin(e.a) * e.v;
        if (!blockedR(nx, e.y, 3.5)) e.x = nx; else e.a += 0.5;
        if (!blockedR(e.x, ny, 3.5)) e.y = ny; else e.a -= 0.5;
      } else if (e.kind === 'fire' && tick % 8 === 0) {
        puff(e.tx, e.ty, 2, ['#90e0ff', '#fff'], 0.8, 12);
      }
    }
  }

  // ---- розыск и полиция ----
  function addHeat(n) {
    const prev = Math.floor(wanted);
    // чем выше розыск, тем медленнее он растёт; новая звезда не чаще раза в ~12 секунд
    let nw = wanted + n * (1 - 0.15 * prev);
    if (Math.floor(nw) > prev && starCd > 0) nw = Math.min(nw, prev + 0.95);
    wanted = Math.min(5, nw);
    wantedT = 600 + Math.floor(wanted) * 180;
    if (Math.floor(wanted) > prev) {
      starCd = 720;
      if (!hintHeat) { hintHeat = true; banner = { s: 'СБРОС ★: ВЗЯТКА ✋ У КОПА · СТО · ДОМ · ЖЕТОН', t: 220 }; }
      pops.push({ x: me.x, y: me.y - 12, t: 50, s: '★ РОЗЫСК ' + Math.floor(wanted) });
      K().beep(660, 0.08, 'square', 0.05, 880);
    }
  }
  function spawnCop() {
    const a = rnd(0, 6.28), dist = rnd(140, 210);
    const x = clamp(me.x + Math.cos(a) * dist, 16, W_.WPX - 16), y = clamp(me.y + Math.sin(a) * dist, 16, W_.HPX - 16);
    if (blockedR(x, y, 5)) return;
    const heavy = wanted >= 4;
    cops.push({ x, y, a: Math.atan2(me.y - y, me.x - x), v: 0.6, hp: heavy ? 8 : 5, cls: heavy ? 'armor' : 'cop', pal: heavy ? palArmor : palCop, cd: 60, out: false });
  }
  function stepCops() {
    const lvl = Math.floor(wanted);
    if (lvl <= 0) { cops.length = 0; return; }
    if (copCd > 0) copCd--;
    if (starCd > 0) starCd--;
    const maxCops = Math.min(4, lvl + 1);
    if (cops.length < maxCops && copCd <= 0) { spawnCop(); copCd = Math.max(90, 240 - lvl * 30); }
    let seen = false;
    for (let i = cops.length - 1; i >= 0; i--) {
      const c = cops[i]; if (!c) continue; // игрока могли убить и очистить полицию прямо в цикле
      const dx = me.x - c.x, dy = me.y - c.y, d = Math.hypot(dx, dy);
      if (d > 420) { cops.splice(i, 1); continue; }
      if (d < 150) seen = true;
      const ta = Math.atan2(dy, dx);
      let da = ta - c.a; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
      c.a += clamp(da, -0.07, 0.07);
      const wantSp = d > 28 ? (1.1 + lvl * 0.14) : 0.3;
      c.v += (wantSp - c.v) * 0.08;
      const nx = c.x + Math.cos(c.a) * c.v, ny = c.y + Math.sin(c.a) * c.v;
      if (!blockedR(nx, c.y, 3.5)) c.x = nx; else c.a += 0.5;
      if (!blockedR(c.x, ny, 3.5)) c.y = ny; else c.a -= 0.5;
      if (d < 10) {
        if (veh && veh.cls === 'tank') { c.hp = 0; }
        else if (veh && veh.cls !== 'heli') { veh.hp -= 0.6; c.hp -= 0.6; c.v = -0.4; shake = Math.max(shake, 5); K().beep(120, 0.1, 'sawtooth', 0.04); }
        else if (!veh && me.inv <= 0) { hurt(1); c.v = -0.3; }
      }
      if (d < 88 && --c.cd <= 0) {
        c.cd = Math.max(45, 110 - lvl * 14);
        if (lvl >= 2) {
          const sa = ta + rnd(-0.14, 0.14);
          bullets.push({ x: c.x + Math.cos(sa) * 7, y: c.y + Math.sin(sa) * 7, vx: Math.cos(sa) * 2.6, vy: Math.sin(sa) * 2.6, life: 42, cop: true });
          K().beep(380, 0.04, 'square', 0.03, 200);
        }
        if (!c.out && d < 65 && peds.filter(p => p.cop && p.st !== 'down').length < lvl + 2) {
          c.out = true;
          const px = c.x + Math.cos(c.a + 1.57) * 8, py = c.y + Math.sin(c.a + 1.57) * 8;
          if (!blockedR(px, py, 2)) peds.push(makePed(px, py, -1, true));
        }
      }
    }
    if (!seen) {
      if (cops.every(c => Math.hypot(c.x - me.x, c.y - me.y) > 230)) wantedT--; // спрятались — розыск спадает вдвое быстрее
      if (--wantedT <= 0) { wanted = Math.max(0, wanted - 1); wantedT = 360; if (wanted === 0) pops.push({ x: me.x, y: me.y - 12, t: 50, s: 'РОЗЫСК СНЯТ' }); }
    } else wantedT = Math.min(wantedT + 2, 1200);
  }

  // ---- миссии и режим «Безумие» ----
  function startMission(force) {
    if (mission) { pops.push({ x: me.x, y: me.y - 10, t: 40, s: 'УЖЕ ЕСТЬ МИССИЯ' }); return; }
    const kind = force || pick(['deliver', 'race', 'steal', 'boom', 'taxi', 'convoy', 'hunt', 'bounty', 'getaway']);
    if (kind === 'deliver') {
      const dst = pick(W_.pois.filter(p => { const d = Math.hypot(p.x - me.x, p.y - me.y); return d > 420 && d < 2300; })) || W_.pois[0];
      mission = { kind, title: '📦 ДОСТАВКА', tx: dst.x, ty: dst.y, t: 55 * 60, reward: 150 };
    } else if (kind === 'race') {
      const pts = []; let cx = me.x, cy = me.y;
      for (let i = 0; i < 4; i++) {
        const p = pick(W_.pois.filter(q => Math.hypot(q.x - cx, q.y - cy) > 260 && Math.hypot(q.x - cx, q.y - cy) < 820)) || pick(W_.pois);
        pts.push({ x: p.x, y: p.y }); cx = p.x; cy = p.y;
      }
      mission = { kind, title: '🏎️ ГОНКА (1/4)', pts, idx: 0, tx: pts[0].x, ty: pts[0].y, t: 90 * 60, reward: 220 };
    } else if (kind === 'taxi') {
      const far = W_.pois.filter(p => Math.hypot(p.x - me.x, p.y - me.y) > 220 && Math.hypot(p.x - me.x, p.y - me.y) < 760), a = pick(far) || W_.pois[0];
      const b = pick(W_.pois.filter(p => Math.hypot(p.x - a.x, p.y - a.y) > 420)) || W_.pois[1];
      mission = { kind, title: '🚕 ТАКСИ: ПАССАЖИР', tx: a.x, ty: a.y, dst: b, phase: 0, t: 85 * 60, reward: 210 };
    } else if (kind === 'convoy') {
      const cells = W_.cells.map((q, i) => i).filter(i => Math.hypot(W_.cells[i].x + W_.CELL / 2 - me.x, W_.cells[i].y + W_.CELL / 2 - me.y) > 300);
      let car = null; for (let n = 0; n < 8 && !car; n++) car = newTownCar(pick(cells));
      if (!car) { mission = { kind: 'deliver', title: '📦 ДОСТАВКА', tx: W_.pois[0].x, ty: W_.pois[0].y, t: 55 * 60, reward: 150 }; }
      else { car.hp = 9; car.col = palArmor; car.cls = 'armor'; car.target = true; traffic.push(car); mission = { kind, car, title: '💰 ИНКАССАТОР', tx: car.x, ty: car.y, t: 90 * 60, reward: 380 }; }
    } else if (kind === 'hunt') {
      const cells = W_.cells.map((q, i) => i).filter(i => W_.cells[i].ani && W_.cells[i].ani.length && Math.hypot(W_.cells[i].x + W_.CELL / 2 - me.x, W_.cells[i].y + W_.CELL / 2 - me.y) > 280);
      const ci = pick(cells) || 0, tg = [];
      for (let n = 0; n < 3; n++) { const a = newAnimal(ci); if (a) { a.hunt = true; animals.push(a); tg.push(a); } }
      if (!tg.length) { mission = { kind: 'deliver', title: '📦 ДОСТАВКА', tx: W_.pois[0].x, ty: W_.pois[0].y, t: 55 * 60, reward: 150 }; }
      else mission = { kind, targets: tg, title: '🐺 ОХОТА (0/' + tg.length + ')', tx: tg[0].x, ty: tg[0].y, t: 85 * 60, reward: 260 };
    } else if (kind === 'bounty') {
      const ci = pick(W_.cells.map((q, i) => i).filter(i => Math.hypot(W_.cells[i].x + W_.CELL / 2 - me.x, W_.cells[i].y + W_.CELL / 2 - me.y) > 260)) || 0;
      const s = spot(W_.cells[ci], 0);
      const pd = makePed(s ? s.x : W_.cells[ci].x + 100, s ? s.y : W_.cells[ci].y + 100, ci, false);
      pd.pal = { h: '#111111', s: '#f2c9a0', c: '#ffd23f', p: '#111111' }; pd.bounty = true; peds.push(pd);
      mission = { kind, ped: pd, title: '🎯 ЗА ГОЛОВУ', tx: pd.x, ty: pd.y, t: 80 * 60, reward: 320 };
    } else if (kind === 'getaway') {
      const dst = pick(W_.pois.filter(p => p.type === 'garage' || p.type === 'house' || p.type === 'cafe').filter(p => { const d = Math.hypot(p.x - me.x, p.y - me.y); return d > 360 && d < 2300; })) || W_.pois[0];
      wanted = Math.max(wanted, 3); wantedT = 1600; copCd = 0;
      mission = { kind, title: '🚨 ПОБЕГ ОТ ПОЛИЦИИ', tx: dst.x, ty: dst.y, t: 70 * 60, reward: 400 };
    } else if (kind === 'steal') {
      const dst = W_.pois.find(p => p.type === 'garage' && Math.hypot(p.x - me.x, p.y - me.y) > 380 && Math.hypot(p.x - me.x, p.y - me.y) < 2300) || W_.pois[0];
      mission = { kind, title: '🚗 УГОН НА ЗАКАЗ', tx: dst.x, ty: dst.y, t: 65 * 60, reward: 180 };
    } else {
      const c = pick(W_.cells.filter(q => Math.hypot(q.x + W_.CELL / 2 - me.x, q.y + W_.CELL / 2 - me.y) > 320)) || W_.cells[0];
      const s1 = spot(c, 0), s2 = spot(c, 0);
      const b1 = { x: s1 ? s1.x : c.x + 120, y: s1 ? s1.y : c.y + 120, kind: 'barrel', hp: 1, target: true };
      const b2 = { x: s2 ? s2.x : c.x + 200, y: s2 ? s2.y : c.y + 200, kind: 'barrel', hp: 1, target: true };
      barrels.push(b1, b2);
      mission = { kind, title: '💥 ЗАЧИСТКА (0/2)', targets: [b1, b2], tx: b1.x, ty: b1.y, t: 80 * 60, reward: 240 };
    }
    { // время на миссию — по длине маршрута (карта большая)
      let L = 0, px = me.x, py = me.y;
      const legs = mission.pts ? mission.pts : [{ x: mission.tx, y: mission.ty }];
      for (const q of legs) { L += Math.hypot(q.x - px, q.y - py); px = q.x; py = q.y; }
      if (mission.dst) L += Math.hypot(mission.dst.x - px, mission.dst.y - py);
      mission.t = Math.max(mission.t, Math.round((L / 2.4 + 20 * 60 * 0.6) * 1.0 + 25 * 60));
      if (mission.kind === 'race') mission.t = Math.max(90 * 60, mission.t);
    }
    banner = { s: mission.title, t: 150 };
    K().beep(580, 0.09, 'square', 0.05, 880);
  }
  let eventT = 2400;
  function stepEvents() {
    if (--eventT > 0 || mission || rampage || wanted >= 3) return;
    eventT = 3200 + Math.floor(Math.random() * 2400);
    const ev = pick(['gang', 'drop', 'cash', 'storm']);
    if (ev === 'gang') {
      let n = 0;
      for (let t = 0; t < 12 && n < 3; t++) {
        const a = rnd(0, 6.28), d = rnd(80, 120), x = me.x + Math.cos(a) * d, y = me.y + Math.sin(a) * d;
        if (blockedR(x, y, 3)) continue;
        const g = makePed(x, y, -1, false); g.gang = true; g.sp = 0.5; g.cd = 50; g.pal = { h: '#161616', s: '#e0b890', c: '#b02a2a', p: '#222222' }; peds.push(g); n++;
      }
      if (n) { banner = { s: '⚔ БАНДА НА УЛИЦЕ! +$60 ЗА КАЖДОГО', t: 170 }; K().beep(300, 0.14, 'sawtooth', 0.06, 160); }
    } else if (ev === 'drop') {
      const s = spot({ x: Math.max(0, me.x - 280), y: Math.max(0, me.y - 280), w: 560, h: 560 }, 140, me) || anySpot(140, me);
      ['rpg', 'armor', 'medkit', 'nitro'].forEach(k => addItem(k, { x: s.x + rnd(-8, 8), y: s.y + rnd(-8, 8) }));
      waypoint = { x: s.x, y: s.y }; banner = { s: '📦 ВОЗДУШНЫЙ СБРОС! GPS ПОСТАВЛЕН', t: 170 }; K().beep(660, 0.1, 'square', 0.05, 990);
    } else if (ev === 'cash') {
      for (let i = 0; i < 7; i++) { const a = rnd(0, 6.28), d = rnd(40, 130), x = me.x + Math.cos(a) * d, y = me.y + Math.sin(a) * d; if (!blockedR(x, y, 3)) addItem('cash', { x, y }); }
      banner = { s: '💸 ИНКАССАТОР РОНЯЕТ ДЕНЬГИ РЯДОМ!', t: 150 };
    } else {
      weather = 'rain'; weatherT = 2000; lightning = 8; banner = { s: '⛈ ГРОЗА НАД ГОРОДОМ', t: 150 };
    }
  }
  function startRampage() {
    if (rampage) return;
    rampage = { t: 30 * 60, goal: 5, done: 0, prevWpn: me.wpn };
    me.wpn = 'rpg';
    banner = { s: '💀 БЕЗУМИЕ: ВЗОРВИ 5 ЦЕЛЕЙ!', t: 150 };
    if (window.Music) Music.play('action', K().store.mute);
    K().beep(440, 0.12, 'sawtooth', 0.06, 880);
  }
  function stepRampage() {
    if (!rampage) return;
    if (rampage.done >= rampage.goal) {
      money += 300; stats.mis++; saveProgress();
      banner = { s: '💀 БЕЗУМИЕ ПРОЙДЕНО +$300!', t: 160 };
      pops.push({ x: me.x, y: me.y - 12, t: 60, s: '+$300' });
      me.wpn = rampage.prevWpn; rampage = null;
      K().beep(780, 0.1, 'square', 0.05, 1320);
      return;
    }
    if (--rampage.t <= 0) {
      banner = { s: '💀 ВРЕМЯ ВЫШЛО', t: 120 };
      me.wpn = rampage.prevWpn; rampage = null;
    }
  }
  function stepMission() {
    if (!mission) return;
    if (--mission.t <= 0) {
      banner = { s: 'МИССИЯ ПРОВАЛЕНА', t: 130 };
      K().beep(160, 0.25, 'sawtooth', 0.05, 90);
      mission = null; return;
    }
    if (mission.kind === 'convoy') {
      const car = mission.car;
      if (car.hp <= 0) { for (let i = 0; i < 5; i++) addItem('cash', { x: car.x + rnd(-10, 10), y: car.y + rnd(-10, 10) }); completeMission(); return; }
      if (!traffic.includes(car)) { banner = { s: 'ИНКАССАТОР СКРЫЛСЯ', t: 120 }; mission = null; return; }
      mission.tx = car.x; mission.ty = car.y; return;
    }
    if (mission.kind === 'hunt') {
      const alive = mission.targets.filter(a => a.st !== 'down' && a.hp > 0 && animals.includes(a));
      mission.title = '🐺 ОХОТА (' + (mission.targets.length - alive.length) + '/' + mission.targets.length + ')';
      if (!alive.length) { completeMission(); return; }
      mission.tx = alive[0].x; mission.ty = alive[0].y; return;
    }
    if (mission.kind === 'bounty') {
      const pd = mission.ped;
      if (pd.st === 'down') { completeMission(); return; }
      if (!peds.includes(pd)) { banner = { s: 'ЦЕЛЬ УШЛА', t: 120 }; mission = null; return; }
      mission.tx = pd.x; mission.ty = pd.y;
      if (Math.hypot(me.x - pd.x, me.y - pd.y) < 100) pd.flee = 90;
      return;
    }
    if (mission.kind === 'boom') {
      const alive = mission.targets.filter(b => b.hp > 0);
      mission.title = '💥 ЗАЧИСТКА (' + (2 - alive.length) + '/2)';
      if (alive.length === 0) { completeMission(); return; }
      mission.tx = alive[0].x; mission.ty = alive[0].y;
      return;
    }
    if (Math.hypot(me.x - mission.tx, me.y - mission.ty) < 20) {
      if (mission.kind === 'steal' && !veh) {
        if (tick % 45 === 0) pops.push({ x: me.x, y: me.y - 10, t: 35, s: 'НУЖНА МАШИНА!' });
        return;
      }
      if (mission.kind === 'taxi') {
        if (!veh) { if (tick % 45 === 0) pops.push({ x: me.x, y: me.y - 10, t: 35, s: 'НУЖНА МАШИНА!' }); return; }
        if (mission.phase === 0) { mission.phase = 1; mission.tx = mission.dst.x; mission.ty = mission.dst.y; mission.title = '🚕 ТАКСИ: ОТВЕЗИ'; mission.t += 600; pops.push({ x: me.x, y: me.y - 10, t: 40, s: 'ПАССАЖИР В МАШИНЕ' }); K().beep(780, 0.07, 'square', 0.04, 1100); return; }
        completeMission(); return;
      }
      if (mission.kind === 'race') {
        mission.idx++;
        K().beep(780, 0.07, 'square', 0.04, 1100);
        if (mission.idx >= mission.pts.length) { completeMission(); return; }
        mission.tx = mission.pts[mission.idx].x; mission.ty = mission.pts[mission.idx].y;
        mission.title = '🏎️ ГОНКА (' + (mission.idx + 1) + '/' + mission.pts.length + ')';
        pops.push({ x: me.x, y: me.y - 10, t: 40, s: 'ЧЕКПОИНТ!' });
      } else completeMission();
    }
  }
  function completeMission() {
    money += mission.reward; stats.mis++; saveProgress();
    banner = { s: 'МИССИЯ ПРОЙДЕНА +$' + mission.reward, t: 160 };
    pops.push({ x: me.x, y: me.y - 12, t: 60, s: '+$' + mission.reward });
    K().beep(660, 0.08, 'square', 0.05, 1320);
    mission = null;
  }

  // ---- СЮЖЕТ: «КОЛЬЦО НА ЗАКАТЕ» ----
  // шаг: goto (дойти / доехать), boom (взорвать машины), chase (догнать и уничтожить курьера),
  // escape (оторваться от погони), race (проехать чекпоинты на время)
  const WHO = { you: ['ТЫ', '#8fd0ff'], max: ['МАКС · МЕХАНИК', '#ffd23f'], kot: ['КОТ · ИНФОРМАТОР', '#8dff7a'], don: ['ДОН КАШТАН', '#ff6f91'], she: ['СОЛНЫШКО ♥', '#ff9fd0'], tel: ['', '#ffffff'] };
  const CHAPTERS = [
    { t: 'УТРО В ГАВАНИ', intro: [['tel', 'Сегодня особенный день: на закате ты хочешь сделать предложение на Лунном берегу.'], ['max', 'Алло! Беда... Каштан со своими угнал твою тачку. А кольцо лежало в бардачке!'], ['you', 'Что?! Только не сегодня...'], ['max', 'Дуй ко мне в гараж, в Сердечной гавани. Придумаем, как вернуть.']],
      steps: [{ k: 'goto', place: ['СЕРДЕЧНАЯ ГАВАНЬ', 'garage'], txt: 'Найди Макса в гараже (Сердечная гавань)' }],
      done: [['max', 'Слушай внимательно: Каштан держит людей по всей округе. Кольцо у него. Начнём с колёс.']], reward: 100 },
    { t: 'КОЛЁСА', intro: [['max', 'Без машины тут никуда. Возьми любую (кнопка E у машины) и встретимся у торгового центра.']],
      steps: [{ k: 'goto', place: ['ТОРГОВЫЙ ЦЕНТР', null], car: true, txt: 'Доедь на машине до торгового центра' }],
      done: [['max', 'Отлично! Теперь тебе нужен Кот — он в Старом городе, в кафе. Он знает, где Каштан прячет вещи.']], reward: 150 },
    { t: 'КОТ ЗНАЕТ ВСЁ', intro: [['max', 'Старый город, кафе. Кот не любит гостей, но любит деньги — у тебя они есть.']],
      steps: [{ k: 'goto', place: ['СТАРЫЙ ГОРОД', 'cafe'], txt: 'Встреться с Котом (кафе, Старый город)' }],
      done: [['kot', 'Каштан хранит добычу на старом карьере. Его люди ездят на чёрных внедорожниках.'], ['kot', 'Разнеси их — и он сам к тебе выйдет. Только не попадись копам!']], reward: 200 },
    { t: 'ЗАЧИСТКА НА КАРЬЕРЕ', intro: [['you', 'Карьер... Ладно. Кольцо важнее.']],
      steps: [{ k: 'goto', place: ['КАРЬЕР', null], txt: 'Отправляйся на Карьер' }, { k: 'boom', n: 3, txt: 'Взорви 3 машины банды' }],
      done: [['don', '(по рации) Ты испортил мне утро, малыш. Хочешь кольцо — обгони моего гонщика на автодроме.']], reward: 300 },
    { t: 'ГОНКА С КАШТАНОМ', intro: [['don', 'Автодром. Четыре чекпоинта. Проиграешь — кольцо улетит в залив.']],
      steps: [{ k: 'race', places: [['АВТОДРОМ', null], ['ВЕТРЯНАЯ МЕЛЬНИЦА', null], ['ЛУННЫЙ БЕРЕГ', null], ['АВТОДРОМ', null]], time: 160, car: true, txt: 'Проедь все чекпоинты на машине' }],
      done: [['don', 'Хм, неплохо. Но я не из тех, кто играет честно...']], reward: 400 },
    { t: 'КУРЬЕР', intro: [['kot', 'Каштан отправил кольцо курьером! Серая машина по Золотой миле. Догони и останови!']],
      steps: [{ k: 'goto', place: ['ЗОЛОТАЯ МИЛЯ', null], txt: 'Езжай в Золотую милю' }, { k: 'chase', txt: 'Останови машину курьера' }],
      done: [['you', 'Пусто!.. Это была приманка. Кольцо в Форте.']], reward: 500 },
    { t: 'ФОРТ', intro: [['max', 'Форт — крепость Каштана. Как только войдёшь, поднимется тревога. Заберёшь кольцо — и бегом!']],
      steps: [{ k: 'goto', place: ['ФОРТ', null], heat: 3, txt: 'Проникни в Форт и забери кольцо' }, { k: 'escape', txt: 'ОТОРВИСЬ ОТ ПОГОНИ!' }],
      done: [['you', 'Кольцо у меня! Каштан остался с носом.'], ['max', 'Лети на закат, герой! Успеешь!']], reward: 800 },
    { t: 'ЗАКАТ', intro: [['she', '(сообщение) Я у моря, на Лунном берегу. Ты скоро? Тут так красиво...'], ['you', 'Уже еду!']],
      steps: [{ k: 'goto', place: ['ЛУННЫЙ БЕРЕГ', 'cafe'], car: false, txt: 'Доберись до Лунного берега до заката' }],
      done: [['you', 'Солнышко... я хотел спросить кое-что важное.'], ['she', 'Да! Тысячу раз ДА! ♥'], ['tel', 'Конец истории. Город — твой: миссии, гонки и приключения продолжаются!']], reward: 2000 }
  ];
  function placePos(pl) {
    const ci = W_.cells.findIndex(c => c.name === pl[0]); const c = W_.cells[ci >= 0 ? ci : 0];
    const inCell = p => p.x >= c.x && p.x < c.x + c.w && p.y >= c.y && p.y < c.y + c.h;
    const ps = W_.pois.filter(inCell);
    let p = pl[1] && ps.find(q => q.type === pl[1]);
    if (!p) p = ps.find(q => q.type === 'mission') || ps.find(q => q.type === 'cafe') || ps[0];
    if (p) return { x: p.x, y: p.y + 10, ci: ci >= 0 ? ci : 0 };
    const sp = spot(c, 0); return { x: sp ? sp.x : c.x + c.w / 2, y: sp ? sp.y : c.y + c.h / 2, ci: ci >= 0 ? ci : 0 };
  }
  function showDialog(lines, after) {
    dlg = { lines, i: 0, after }; state = 'dialog'; release(); renderDialog();
  }
  function renderDialog() {
    const l = dlg.lines[dlg.i], w = WHO[l[0]] || WHO.tel;
    over.innerHTML = `<div class="city-dlg"><div class="dlg-ch">${CHAPTERS[Math.min(story.ch, CHAPTERS.length - 1)].t}</div>${w[0] ? `<div class="dlg-who" style="color:${w[1]}">${w[0]}</div>` : ''}<p class="dlg-txt">${l[1]}</p><button class="arcbtn" data-act="cityNext">${dlg.i < dlg.lines.length - 1 ? 'ДАЛЬШЕ ▶' : 'ОК'}</button></div>`;
    over.hidden = false; K().beep(520 + dlg.i * 40, 0.04, 'square', 0.03);
  }
  function nextDialog() {
    if (state !== 'dialog' || !dlg) return;
    if (++dlg.i < dlg.lines.length) { renderDialog(); return; }
    const f = dlg.after; dlg = null; state = 'play'; over.hidden = true; if (f) f();
  }
  function resumeStory() {
    if (story.done || story.ch >= CHAPTERS.length) return;
    if (story.intro === story.ch) beginStep(); else startChapter();
  }
  function beginStep() {
    const ch = CHAPTERS[story.ch]; if (!ch) { quest = null; return; }
    const st = ch.steps[story.step]; if (!st) { quest = null; return; }
    quest = { st, title: '📖 ' + (story.ch + 1) + '/' + CHAPTERS.length + ' ' + st.txt, tx: me.x, ty: me.y, t: st.time ? st.time * 60 : 0, base: stats.boom, idx: 0, had: false };
    if (st.k === 'goto') { const p = placePos(st.place); quest.tx = p.x; quest.ty = p.y; }
    else if (st.k === 'race') { quest.pts = st.places.map(placePos); quest.tx = quest.pts[0].x; quest.ty = quest.pts[0].y; }
    else if (st.k === 'chase') {
      let car = null; const ci = W_.cells.findIndex(c => c.name === 'ЗОЛОТАЯ МИЛЯ');
      for (let n = 0; n < 12 && !car; n++) car = newTownCar(ci < 0 ? 0 : ci);
      if (car) { car.hp = 6; car.cls = 'sport'; car.quest = true; traffic.push(car); quest.car = car; }
    } else if (st.k === 'escape') { quest.had = wanted >= 1; }
    if (story.ch === 7 && story.step === 0) clock = 17.2; // последний рывок — на закате
  }
  function startChapter() {
    if (story.done || story.ch >= CHAPTERS.length) { quest = null; return; }
    const ch = CHAPTERS[story.ch];
    story.intro = story.ch;
    showDialog(ch.intro, () => { beginStep(); saveProgress(true); });
  }
  function questDone() {
    const ch = CHAPTERS[story.ch], st = ch.steps[story.step];
    if (st && st.heat) { addHeat(st.heat); wanted = Math.max(wanted, st.heat); wantedT = 0; }
    story.step++;
    if (story.step < ch.steps.length) { banner = { s: '✔ ' + st.txt, t: 100 }; beginStep(); saveProgress(); return; }
    // глава закончена
    quest = null; money += ch.reward; stats.mis++;
    const last = story.ch >= CHAPTERS.length - 1;
    showDialog(ch.done.concat([['tel', '+$' + ch.reward + (last ? ' · ТЫ ПРОШЁЛ СЮЖЕТ!' : ' · глава пройдена')]]), () => {
      story.ch++; story.step = 0; if (last) { story.done = true; banner = { s: '🏆 СЮЖЕТ ПРОЙДЕН', t: 240 }; } saveProgress(true);
      if (!story.done) chapGap = 150;
    });
  }
  function stepQuest() {
    if (!quest) return;
    const st = quest.st;
    if (st.k === 'goto' || st.k === 'race') {
      if (quest.t > 0 && --quest.t <= 0) { banner = { s: '⏱ НЕ УСПЕЛ — ПОПРОБУЙ ЕЩЁ РАЗ', t: 140 }; beginStep(); return; }
      if (Math.hypot(me.x - quest.tx, me.y - quest.ty) < (st.k === 'race' ? 26 : 22)) {
        if (st.car && !veh) { if (tick % 45 === 0) pops.push({ x: me.x, y: me.y - 10, t: 35, s: 'НУЖНА МАШИНА!' }); return; }
        if (st.k === 'race') {
          quest.idx++; K().beep(780, 0.07, 'square', 0.04, 1100);
          if (quest.idx >= quest.pts.length) { questDone(); return; }
          quest.tx = quest.pts[quest.idx].x; quest.ty = quest.pts[quest.idx].y;
          quest.title = '📖 ' + (story.ch + 1) + '/' + CHAPTERS.length + ' Чекпоинт ' + (quest.idx + 1) + '/' + quest.pts.length;
          pops.push({ x: me.x, y: me.y - 10, t: 40, s: 'ЧЕКПОИНТ!' });
        } else questDone();
      }
    } else if (st.k === 'boom') {
      const d = stats.boom - quest.base; quest.title = '📖 ' + st.txt + ' (' + Math.min(d, st.n) + '/' + st.n + ')';
      const t = cars.concat(traffic).filter(c => c.hp > 0).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
      if (t) { quest.tx = t.x; quest.ty = t.y; }
      if (d >= st.n) questDone();
    } else if (st.k === 'chase') {
      const c = quest.car;
      if (!c || !traffic.includes(c) || c.hp <= 0) { if (c && c.hp <= 0) { questDone(); return; } beginStep(); return; }
      quest.tx = c.x; quest.ty = c.y;
    } else if (st.k === 'escape') {
      if (wanted >= 1) quest.had = true;
      if (quest.had && wanted < 0.5) questDone();
      else { quest.tx = homePos.x; quest.ty = homePos.y; }
    }
  }

  // ---- точки взаимодействия (СТО/тюнинг, Оружейка, Кафе, Заправка, Банк, Дом, Безумие, Миссия) ----
  function nearPoi() {
    let best = null, bd = 22;
    for (const p of W_.pois) {
      const d = Math.hypot(p.x - me.x, p.y - me.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  function interactPoi(p) {
    if (p.type === 'garage') { openGarage(); return; }
    if (p.type === 'shop') { openShop(); return; }
    if (p.type === 'mission') { startMission(); return; }
    if (p.type === 'rampage') { startRampage(); return; }
    if (p.type === 'bank') {
      if ((bankCd[p.label] || 0) > tick) { pops.push({ x: me.x, y: me.y - 10, t: 45, s: 'БАНК ПУСТ' }); return; }
      bankCd[p.label] = tick + 90 * 60;
      money += 500; saveProgress();
      wanted = Math.max(wanted, 4); wantedT = 1400;
      banner = { s: '💰 ОГРАБЛЕНИЕ +$500 · ★★★★!', t: 160 };
      pops.push({ x: me.x, y: me.y - 12, t: 60, s: '+$500!' });
      K().beep(520, 0.12, 'sawtooth', 0.06, 1040);
      return;
    }
    if (p.type === 'house') {
      if (houses.includes(p.label)) {
        me.hp = 5; homePos = { x: p.x, y: p.y };
        if (wanted > 0) clearWanted('🏠 ПЕРЕЖДАЛИ В ДОМЕ · РОЗЫСК СНЯТ'); else pops.push({ x: me.x, y: me.y - 10, t: 45, s: '🏠 ДОМ · +ЗДОРОВЬЕ' });
        K().beep(660, 0.08, 'square', 0.04, 990);
      } else {
        if (money < 250) { pops.push({ x: me.x, y: me.y - 10, t: 45, s: 'КУПИТЬ ДОМ: $250' }); return; }
        money -= 250; houses.push(p.label); homePos = { x: p.x, y: p.y }; saveProgress();
        banner = { s: '🏠 ДОМ КУПЛЕН! (+$25 ДОХОД)', t: 150 };
        K().beep(580, 0.1, 'square', 0.05, 1160);
      }
      return;
    }
    if (p.type === 'cafe') {
      if (me.hp >= 5) { pops.push({ x: me.x, y: me.y - 10, t: 40, s: 'ЗДОРОВЬЕ ПОЛНОЕ' }); return; }
      if (money < 25) { pops.push({ x: me.x, y: me.y - 10, t: 40, s: 'НУЖНО $25' }); return; }
      money -= 25; me.hp = 5; saveProgress();
      pops.push({ x: me.x, y: me.y - 10, t: 45, s: '🍔 +ЗДОРОВЬЕ' });
      K().beep(640, 0.08, 'square', 0.05, 960);
    } else if (p.type === 'gas') {
      if (money < 20) { pops.push({ x: me.x, y: me.y - 10, t: 40, s: 'НУЖНО $20' }); return; }
      money -= 20; nitro = maxNitro(); if (veh) veh.hp = Math.min(veh.maxHp, veh.hp + 2); saveProgress();
      pops.push({ x: me.x, y: me.y - 10, t: 45, s: '⛽ НИТРО 100%' });
      K().beep(600, 0.08, 'square', 0.04, 900);
    }
  }
  function openGarage() {
    state = 'shop'; release();
    const row = (id, name, price, dis) => `<button class="arcbtn shopbtn" data-act="cityBuy" data-v="${id}" ${dis || money < price ? 'disabled' : ''}>${name}${price ? ' · $' + price : ''}</button>`;
    over.innerHTML = `<div class="cityshop"><h3>🔧 СТО И ТЮНИНГ</h3><p class="best">Баланс: $${money}</p><div class="shopgrid">
      ${row('repair', '🔧 Ремонт+★0', 50, !veh)}
      ${row('paint', '🎨 Покраска −★', 20, !veh)}
      ${row('turbo', '⚡ Турбо ' + tune.turbo + '/2', 120, tune.turbo >= 2)}
      ${row('varmor', '🛡 Кузов ' + tune.armor + '/2', 150, tune.armor >= 2)}
      ${row('vnitro', '🔥 Нитро ' + tune.nitro + '/2', 100, tune.nitro >= 2)}
    </div><button class="arcbtn" data-act="cityCloseShop">ВЫЙТИ</button></div>`;
    over.hidden = false;
  }
  function openShop() {
    state = 'shop'; release();
    const row = (id, name, price) => `<button class="arcbtn shopbtn" data-act="cityBuy" data-v="${id}" ${money < price ? 'disabled' : ''}>${name} · $${price}</button>`;
    over.innerHTML = `<div class="cityshop"><h3>🔫 ОРУЖЕЙКА</h3><p class="best">Баланс: $${money}</p><div class="shopgrid">${row('pistol', 'Пистолет', 40)}${row('shotgun', 'Дробовик', 90)}${row('smg', 'Автомат', 120)}${row('rpg', 'Ракетница', 200)}${row('armor', '🛡 Броня', 60)}${row('ammo', '📦 Патроны', 30)}</div><button class="arcbtn" data-act="cityCloseShop">ВЫЙТИ</button></div>`;
    over.hidden = false;
  }
  function buy(id) {
    const prices = { pistol: 40, shotgun: 90, smg: 120, rpg: 200, armor: 60, ammo: 30, repair: 50, paint: 20, turbo: 120, varmor: 150, vnitro: 100 };
    const pr = prices[id]; if (!pr || money < pr) return;
    if (id === 'repair' && veh) { money -= pr; veh.hp = veh.maxHp; wanted = 0; cops.length = 0; nitro = maxNitro(); puff(veh.x, veh.y, 14, ['#fff', '#8dff7a'], 1.3, 20); saveProgress(); openGarage(); return; }
    if (id === 'paint' && veh) { money -= pr; veh.pal = pick(palSports.concat(K().TRAFFIC)); if (wanted >= 1) { wanted = Math.max(0, Math.floor(wanted) - 1); cops.length = 0; pops.push({ x: me.x, y: me.y - 12, t: 50, s: '🎨 −★ ПЕРЕКРАСИЛИ' }); } saveProgress(); openGarage(); return; }
    if (id === 'turbo' && tune.turbo < 2) { money -= pr; tune.turbo++; saveProgress(); openGarage(); return; }
    if (id === 'varmor' && tune.armor < 2) { money -= pr; tune.armor++; if (veh) { veh.maxHp += 3; veh.hp = veh.maxHp; } saveProgress(); openGarage(); return; }
    if (id === 'vnitro' && tune.nitro < 2) { money -= pr; tune.nitro++; nitro = maxNitro(); saveProgress(); openGarage(); return; }
    money -= pr;
    if (id === 'armor') me.arm = 5;
    else if (id === 'ammo') {
      WPN_ORDER.forEach(w => { if (me.invW[w] > 0 || me.wpn === w) me.invW[w] += Math.ceil(GUNS[w].ammo * 0.7); });
      if (!me.wpn) { me.wpn = 'pistol'; me.invW.pistol += 15; }
    } else { me.invW[id] = (me.invW[id] || 0) + GUNS[id].ammo; me.wpn = id; }
    saveProgress(); K().beep(880, 0.08, 'square', 0.05, 1320); openShop();
  }
  function closeShop() { if (state === 'shop') { state = 'play'; over.hidden = true; } }

  // ---- эффекты и урон ----
  const puff = (x, y, n, cols, sp, life) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = rnd(0.2, sp); fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(life * 0.6, life), max: life, col: pick(cols) }); } };
  function scare(x, y, r, secs) {
    for (const p of peds) if (p.st === 'walk' && !p.cop && Math.hypot(p.x - x, p.y - y) < r) { p.flee = secs; const dx = p.x - x, dy = p.y - y; p.d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3); }
    for (const a of animals) if (a.st === 'ok' && !AN[a.k].aggr && Math.hypot(a.x - x, a.y - y) < r * 1.3) a.flee = secs;
  }
  function koPed(p, byCar) {
    if (p.st === 'down') return;
    p.st = 'down'; p.dn = 90; stats.ko++;
    pops.push({ x: p.x, y: p.y - 6, t: 36, s: p.cop ? '+$35' : 'НОК' });
    if (p.gang) { money += 60; pops.push({ x: p.x, y: p.y - 14, t: 36, s: '+$60' }); }
    else if (p.cop) { money += 35; addHeat(0.6); } else { addHeat(0.12); if (Math.random() < 0.7) addItem('cash', { x: p.x, y: p.y }); if (Math.random() < 0.3) summonEms('amb', p.x, p.y); }
    K().beep(byCar ? 150 : 260, 0.1, 'square', 0.04, 90); scare(p.x, p.y, 60, 160);
  }
  function hurtAnimal(a, dmg, byCar) {
    if (a.st === 'down') return;
    a.hp -= dmg;
    if (a.hp <= 0) { a.st = 'down'; a.dn = 90; stats.ko++; pops.push({ x: a.x, y: a.y - 6, t: 36, s: 'НОК' }); K().beep(byCar ? 150 : 240, 0.1, 'square', 0.04, 90); }
    else { a.flee = AN[a.k].aggr ? 0 : 160; if (AN[a.k].aggr) a.angry = 400; puff(a.x, a.y, 3, ['#ffe45c', '#fff'], 0.8, 8); }
  }
  function explode(x, y) {
    booms.push({ x, y, t: 0 }); shake = 11;
    puff(x, y, 22, ['#ffd23f', '#ff8a3a', '#ff4f2a', '#555'], 2.2, 40);
    K().beep(90, 0.5, 'sawtooth', 0.09, 30);
    wrecks.push({ x, y, a: Math.random() * 6.28, t: 700 });
    summonEms('fire', x, y);
    for (const p of peds) if (Math.hypot(p.x - x, p.y - y) < 28) koPed(p);
    for (const a of animals) if (Math.hypot(a.x - x, a.y - y) < 28) hurtAnimal(a, 3);
    for (const c of traffic) if (Math.hypot(c.x - x, c.y - y) < 28) c.hp -= 3;
    for (const c of cars) if (Math.hypot(c.x - x, c.y - y) < 28) c.hp -= 3;
    for (const c of cops) if (Math.hypot(c.x - x, c.y - y) < 28) c.hp -= 3;
    for (const b of barrels) if (b.hp > 0 && Math.hypot(b.x - x, b.y - y) < 30) b.hp = 0;
    if (Math.hypot(me.x - x, me.y - y) < 26 && me.inv <= 0 && (!veh || veh.cls !== 'tank')) hurt(2);
    if (veh && veh.cls !== 'tank' && Math.hypot(veh.x - x, veh.y - y) < 26) veh.hp -= 2;
    scare(x, y, 95, 220);
  }
  function hurt(n) {
    if (me.inv > 0) return;
    me.inv = 65; hurtFx = 40; shake = Math.max(shake, 6); K().beep(160, 0.15, 'sawtooth', 0.05, 70);
    if (me.arm > 0) { const abs = Math.min(me.arm, n); me.arm -= abs; n -= abs; }
    if (n > 0) me.hp -= n;
    if (me.hp <= 0) die();
  }
  function die() {
    state = 'dead'; keys.fire = false; wanted = 0; cops.length = 0; mission = null; rampage = null;
    const fine = Math.min(money, 50); money -= fine; saveProgress();
    over.innerHTML = `<h3>ПОТРАЧЕНО!</h3><p>Больница (-$${fine}). Розыск снят.<br>Прогресс и дома сохранены!</p><p class="best">Взрывов: ${stats.boom} · Нокаутов: ${stats.ko} · Миссий: ${stats.mis}</p><button class="arcbtn" data-act="cityRespawn">ДАЛЬШЕ</button>`;
    over.hidden = false;
  }
  function respawn() { me.x = homePos.x; me.y = homePos.y; me.hp = 5; me.arm = 1; me.inv = 90; veh = null; state = 'play'; over.hidden = true; }
  function onBoomCount() { stats.boom++; if (rampage) rampage.done++; }
  function sweepCars() {
    for (let i = traffic.length - 1; i >= 0; i--) if (traffic[i].hp <= 0) { const c = traffic.splice(i, 1)[0]; onBoomCount(); money += 30; addHeat(0.4); pops.push({ x: c.x, y: c.y - 8, t: 40, s: 'БУМ +$30' }); explode(c.x, c.y); }
    for (let i = cars.length - 1; i >= 0; i--) if (cars[i].hp <= 0) { const c = cars.splice(i, 1)[0]; onBoomCount(); money += 30; addHeat(0.4); pops.push({ x: c.x, y: c.y - 8, t: 40, s: 'БУМ +$30' }); explode(c.x, c.y); }
    for (let i = cops.length - 1; i >= 0; i--) if (cops[i].hp <= 0) { const c = cops.splice(i, 1)[0]; onBoomCount(); money += 60; addHeat(0.6); pops.push({ x: c.x, y: c.y - 8, t: 40, s: 'КОП +$60' }); explode(c.x, c.y); }
    for (let i = barrels.length - 1; i >= 0; i--) if (barrels[i].hp <= 0) { const b = barrels.splice(i, 1)[0]; onBoomCount(); addHeat(0.08); pops.push({ x: b.x, y: b.y - 8, t: 36, s: 'БАБАХ!' }); explode(b.x, b.y); }
    if (veh && veh.hp <= 0) { const v = veh; veh = null; me.x = v.x; me.y = v.y; onBoomCount(); explode(v.x, v.y); hurt(2); }
  }

  // ---- стрельба и смена оружия ----
  function cycleWeapon() {
    const owned = WPN_ORDER.filter(w => me.invW[w] > 0);
    if (!owned.length) { pops.push({ x: me.x, y: me.y - 10, t: 35, s: 'НЕТ ОРУЖИЯ' }); return; }
    const idx = owned.indexOf(me.wpn);
    me.wpn = owned[(idx + 1) % owned.length];
    pops.push({ x: me.x, y: me.y - 10, t: 40, s: GUNS[me.wpn].name });
    K().beep(540, 0.04, 'square', 0.03, 720);
  }
  function shoot() {
    // выстрел из танка — бесконечный снаряд!
    if (veh && veh.cls === 'tank') {
      if (me.cd > 0) return;
      const a = veh.a;
      bullets.push({ x: veh.x + Math.cos(a) * 10, y: veh.y + Math.sin(a) * 10, vx: Math.cos(a) * 3.1, vy: Math.sin(a) * 3.1, life: 60, dmg: 6, rocket: true });
      me.cd = 32; shake = Math.max(shake, 4); K().beep(110, 0.16, 'sawtooth', 0.07, 40); scare(veh.x, veh.y, 110, 180);
      return;
    }
    const w = rampage ? 'rpg' : me.wpn;
    const ammo = rampage ? 99 : (w ? me.invW[w] : 0);
    if (!w || me.cd > 0 || ammo <= 0) {
      if (w && ammo <= 0 && me.cd <= 0) { K().beep(120, 0.03, 'square', 0.03); me.cd = 20; }
      return;
    }
    const g = GUNS[w], baseA = veh ? veh.a : me.a, ox = veh ? veh.x : me.x, oy = veh ? veh.y : me.y;
    for (let k = 0; k < g.pellets; k++) {
      const a = baseA + rnd(-g.spread, g.spread);
      bullets.push({ x: ox + Math.cos(a) * 7, y: oy + Math.sin(a) * 7, vx: Math.cos(a) * g.speed, vy: Math.sin(a) * g.speed, life: g.rocket ? 65 : 46, dmg: g.dmg, rocket: !!g.rocket });
    }
    if (!rampage) me.invW[w]--;
    me.cd = rampage ? 22 : g.cd;
    K().beep(w === 'rpg' ? 140 : w === 'shotgun' ? 210 : w === 'smg' ? 420 : 320, w === 'rpg' ? 0.14 : 0.05, w === 'rpg' ? 'sawtooth' : 'square', 0.04, 110);
    scare(ox, oy, 75, 150);
    if (!rampage && me.invW[w] <= 0) {
      pops.push({ x: ox, y: oy - 10, t: 40, s: 'ПУСТО' });
      const next = WPN_ORDER.find(k => me.invW[k] > 0);
      if (next) me.wpn = next;
    }
  }
  function stepBullets() {
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i]; let dead = false;
      for (let s = 0; s < 2 && !dead; s++) {
        b.x += b.vx / 2; b.y += b.vy / 2;
        if (b.rocket && tick % 2 === 0) puff(b.x, b.y, 1, ['#ffd23f', '#aaa'], 0.3, 10);
        if (solidAt(b.x, b.y) && !waterAt(b.x, b.y)) { dead = true; puff(b.x, b.y, 3, ['#ffe45c', '#fff'], 0.8, 8); break; }
        if (b.cop) {
          if (veh && Math.hypot(veh.x - b.x, veh.y - b.y) < 6) { if (veh.cls !== 'tank') veh.hp -= 0.4; dead = true; puff(b.x, b.y, 3, ['#ffe45c', '#ff8a3a'], 0.8, 8); break; }
          if (!veh && Math.hypot(me.x - b.x, me.y - b.y) < 5) { hurt(1); dead = true; break; }
          continue;
        }
        for (const br of barrels) if (br.hp > 0 && Math.hypot(br.x - b.x, br.y - b.y) < 6) { br.hp = 0; dead = true; break; }
        if (dead) break;
        for (const c of cops) if (Math.hypot(c.x - b.x, c.y - b.y) < 6) { c.hp -= b.dmg; dead = true; puff(b.x, b.y, 4, ['#ffe45c', '#ff8a3a'], 1, 10); K().beep(200, 0.04, 'square', 0.03); break; }
        if (dead) break;
        for (const c of traffic) if (Math.hypot(c.x - b.x, c.y - b.y) < 6) { c.hp -= b.dmg; dead = true; puff(b.x, b.y, 4, ['#ffe45c', '#ff8a3a'], 1, 10); K().beep(200, 0.04, 'square', 0.03); break; }
        if (dead) break;
        for (const c of cars) if (Math.hypot(c.x - b.x, c.y - b.y) < 6) { c.hp -= b.dmg; dead = true; puff(b.x, b.y, 4, ['#ffe45c', '#ff8a3a'], 1, 10); break; }
        if (dead) break;
        for (const p of peds) if (p.st !== 'down' && Math.hypot(p.x - b.x, p.y - b.y) < 4.5) { koPed(p); dead = true; break; }
        if (dead) break;
        for (const a of animals) if (a.st !== 'down' && Math.hypot(a.x - b.x, a.y - b.y) < AN[a.k].r) { hurtAnimal(a, b.dmg); dead = true; break; }
      }
      if (--b.life <= 0) dead = true;
      if (dead) { if (b.rocket) explode(b.x, b.y); bullets.splice(i, 1); }
    }
  }

  // ---- движение (удобное аркадное управление машиной «как пешком» + опция «классика») ----
  function moveFoot3() {
    // 3D: стик вверх/вниз — вперёд/назад, влево/вправо — поворот головы
    const turn = clamp((keys.right ? 1 : 0) - (keys.left ? 1 : 0) + keys.ax, -1, 1), fwd = clamp((keys.up ? 1 : 0) - (keys.down ? 1 : 0) - keys.ay, -1, 1);
    if (Math.abs(turn) > 0.08) me.a += Math.sign(turn) * (0.016 + 0.034 * Math.abs(turn));
    while (me.a > Math.PI) me.a -= 6.283; while (me.a < -Math.PI) me.a += 6.283;
    if (Math.abs(fwd) < 0.12) { me.ph = 0; return; }
    const sprint = keys.boost && fwd > 0 ? 1.32 : 1, sp = 0.8 * sprint * Math.abs(fwd) * (fwd < 0 ? 0.6 : 1), sg = Math.sign(fwd);
    const nx = me.x + Math.cos(me.a) * sp * sg, ny = me.y + Math.sin(me.a) * sp * sg;
    if (!blockedR(nx, me.y, 2.5)) me.x = nx;
    if (!blockedR(me.x, ny, 2.5)) me.y = ny;
    me.ph += 0.2 * sprint;
  }
  function moveFoot() {
    if (view !== 'top') { moveFoot3(); return; }
    const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + keys.ax, dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0) + keys.ay, l = Math.hypot(dx, dy);
    if (l < 0.12) { me.ph = 0; return; }
    const sprint = keys.boost ? 1.32 : 1;
    const sp = 0.8 * sprint * Math.min(1, l), nx = me.x + dx / l * sp, ny = me.y + dy / l * sp;
    if (!blockedR(nx, me.y, 2.5)) me.x = nx;
    if (!blockedR(me.x, ny, 2.5)) me.y = ny;
    me.a = Math.atan2(dy, dx); me.ph += 0.2 * sprint;
  }
  function moveVeh() {
    const v = veh, cls = VEH_CLS[v.cls] || VEH_CLS.normal;
    const isHeli = v.cls === 'heli', isBoat = v.cls === 'boat', isTank = v.cls === 'tank';
    const turboK = (isHeli || isBoat || isTank) ? 1 : (1 + tune.turbo * 0.15);
    const sl = (isHeli || isBoat) ? 1 : (slowAt(v.x, v.y) ? 0.65 : 1);
    const slick = (weather === 'rain' && !isHeli && !isBoat) ? 0.96 : 0.92;
    const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + keys.ax;
    const dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0) + keys.ay;
    const l = Math.hypot(dx, dy);
    const boosting = keys.boost && nitro > 1 && l > 0.15;
    if (boosting) {
      nitro = Math.max(0, nitro - 0.8);
      if (tick % 2 === 0) puff(v.x - Math.cos(v.a) * 6, v.y - Math.sin(v.a) * 6, 1, ['#00e5ff', '#ffd23f', '#ff6f91'], 0.6, 10);
    } else if (nitro < maxNitro()) nitro = Math.min(maxNitro(), nitro + 0.14);

    const max = cls.max * turboK * sl * (boosting ? 1.42 : 1);
    if (view === 'top' && (pref.drive !== 'classic' || isHeli)) {
      // интуитивное управление: куда ведёшь джойстик/стрелки, туда машина плавно поворачивает и едет!
      if (l > 0.14) {
        const ta = Math.atan2(dy, dx);
        let da = ta - v.a; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
        const turnRate = isTank ? 0.1 : isHeli ? 0.14 : (weather === 'rain' ? 0.12 : 0.17);
        v.a += clamp(da, -turnRate, turnRate);
        const targetV = max * Math.min(1, l);
        v.v += (targetV - v.v) * (boosting ? 0.16 : 0.1);
      } else {
        v.v *= slick;
      }
      if (Math.abs(v.v) < 0.02) v.v = 0;
    } else {
      // реалистичная модель: руль с инерцией, поворот зависит от скорости, инерция и занос
      const want = clamp(dx, -1, 1), gas = keys.up || keys.ay < -0.3, brake = keys.down || keys.ay > 0.3;
      v.sa = (v.sa || 0) + (want - (v.sa || 0)) * (Math.abs(want) > 0.05 ? 0.14 : 0.22);
      const sp = Math.abs(v.v), rain = weather === 'rain' && !isBoat && !isHeli;
      if (gas) { const pw = boosting ? 0.1 : 0.062; v.v += pw * Math.max(0.08, 1 - Math.max(0, v.v) / (max * 1.05)); }
      else if (brake) { if (v.v > 0.04) v.v -= 0.085 + sp * 0.03; else v.v -= 0.035 * Math.max(0.1, 1 - Math.abs(v.v) / 0.55); }
      else v.v *= (isBoat || isHeli) ? 0.985 : 0.989 - (slowAt(v.x, v.y) ? 0.01 : 0);
      v.v = clamp(v.v, -0.55, max); if (Math.abs(v.v) < 0.008 && !gas && !brake) v.v = 0;
      const lock = 0.66 / (1 + sp * 1.25), dA = v.v * Math.tan(v.sa * lock) / (isTank ? 12 : 9);
      v.a += dA;
      // занос: направление движения отстаёт от направления кузова
      const grip = (rain ? 0.86 : 0.93) - (brake && sp > 0.55 ? 0.16 : 0) - (boosting ? 0.04 : 0);
      v.sl = ((v.sl || 0) - dA * (1 - grip) * 6) * (grip + (1 - grip) * 0.35); v.sl = clamp(v.sl, -0.9, 0.9);
      if (Math.abs(v.sl) > 0.25 && sp > 0.5) { v.v *= 0.996; if (tick % 3 === 0) puff(v.x - Math.cos(v.a) * 5, v.y - Math.sin(v.a) * 5, 1, ['#d8d8d8', '#aaaaaa'], 0.5, 12); }
    }

    const ma = v.a + (v.sl || 0);
    const nx = v.x + Math.cos(ma) * v.v, ny = v.y + Math.sin(ma) * v.v; let hit = false;
    if (isHeli) {
      v.x = clamp(nx, 12, W_.WPX - 12); v.y = clamp(ny, 12, W_.HPX - 12);
    } else if (isBoat) {
      if (!waterBlocked(nx, v.y, 3)) v.x = nx; else hit = true;
      if (!waterBlocked(v.x, ny, 3)) v.y = ny; else hit = true;
      if (Math.abs(v.v) > 0.3 && tick % 3 === 0) puff(v.x - Math.cos(v.a) * 6, v.y - Math.sin(v.a) * 6, 1, ['#ffffff', '#90e0ff'], 0.4, 14);
    } else {
      if (!blockedR(nx, v.y, 3)) v.x = nx; else hit = true;
      if (!blockedR(v.x, ny, 3)) v.y = ny; else hit = true;
    }
    if (hit) { if (Math.abs(v.v) > 0.85) { K().beep(110, 0.08, 'sawtooth', 0.04); shake = Math.max(shake, 4); if (Math.abs(v.v) > 1.2 && !isTank) v.hp -= 0.35; } v.v *= 0.55; }
    me.x = v.x; me.y = v.y; me.a = v.a;
    if (isHeli || isBoat) return;
    for (const br of barrels) if (br.hp > 0 && Math.hypot(br.x - v.x, br.y - v.y) < 8 && Math.abs(v.v) > 0.4) br.hp = 0;
    for (const c of traffic) if (Math.hypot(c.x - v.x, c.y - v.y) < 8) {
      if (isTank) { c.hp = 0; continue; }
      if (c.stun <= 0) { c.stun = 40; if (Math.abs(v.v) > 0.7) { c.hp -= 1; v.hp -= 0.7; shake = 7; K().beep(100, 0.12, 'sawtooth', 0.05, 60); } v.v = -v.v * 0.4 - 0.15; }
    }
    for (const c of cars) if (Math.hypot(c.x - v.x, c.y - v.y) < 8 && Math.abs(v.v) > 0.45) {
      if (isTank) { c.hp = 0; continue; }
      c.hp -= 1; c.v = v.v * 0.6; c.a += rnd(-0.2, 0.2); v.hp -= 0.35; v.v *= 0.4; shake = 5;
    }
    for (const c of cops) if (Math.hypot(c.x - v.x, c.y - v.y) < 8 && Math.abs(v.v) > 0.5) {
      if (isTank) { c.hp = 0; continue; }
      c.hp -= 1.2; v.hp -= 0.45; c.v = -0.3; v.v *= 0.5; shake = 6;
    }
    if (Math.abs(v.v) > 0.45) {
      for (const p of peds) if (p.st !== 'down' && Math.hypot(p.x - v.x, p.y - v.y) < 6) koPed(p, true);
      for (const a of animals) if (a.st !== 'down' && Math.hypot(a.x - v.x, a.y - v.y) < AN[a.k].r + 3) { hurtAnimal(a, AN[a.k].aggr ? 2 : 3, true); if (AN[a.k].aggr && !isTank) v.hp -= 0.4; }
    }
  }
  const bribeCost = () => 150 * Math.max(1, Math.floor(wanted));
  function nearCopPed() { return !veh && wanted >= 1 ? peds.find(p => p.cop && p.st !== 'down' && Math.hypot(p.x - me.x, p.y - me.y) < 24) : null; }
  function clearWanted(msg) {
    wanted = 0; wantedT = 0; cops.length = 0; peds.forEach(p => { if (p.cop) p.st = 'gone'; }); peds = peds.filter(p => p.st !== 'gone');
    pops.push({ x: me.x, y: me.y - 12, t: 55, s: msg }); K().beep(700, 0.09, 'square', 0.05, 1100);
  }
  function enterExit() {
    if (nearCopPed()) {
      const c = bribeCost();
      if (money >= c) { money -= c; saveProgress(); clearWanted('🤝 ВЗЯТКА −$' + c + ' · РОЗЫСК СНЯТ'); }
      else pops.push({ x: me.x, y: me.y - 10, t: 40, s: 'ВЗЯТКА: НУЖНО $' + c });
      return;
    }
    const p = nearPoi();
    if (p && (!veh || veh.cls !== 'heli')) { interactPoi(p); return; }
    if (veh) {
      const v = veh;
      if (v.cls === 'heli' && blockedR(v.x, v.y, 3)) { pops.push({ x: v.x, y: v.y - 10, t: 40, s: 'НЕЛЬЗЯ СЕСТЬ ЗДЕСЬ' }); return; }
      // при выходе из лодки ищем берег/пирс поблизости
      if (v.cls === 'boat') {
        let landed = false;
        for (let rad = 8; rad <= 26 && !landed; rad += 6) for (let k = 0; k < 12; k++) {
          const a = k * 0.52, x = v.x + Math.cos(a) * rad, y = v.y + Math.sin(a) * rad;
          if (!blockedR(x, y, 2.5)) { me.x = x; me.y = y; landed = true; break; }
        }
        if (!landed) { pops.push({ x: v.x, y: v.y - 10, t: 40, s: 'ПОДПЛЫВИ К БЕРЕГУ' }); return; }
        cars.push(v); veh = null; if (window.Music && !rampage) Music.stop(); return;
      }
      for (const sgn of [1, -1]) {
        const x = v.x + Math.cos(v.a + Math.PI / 2) * 9 * sgn, y = v.y + Math.sin(v.a + Math.PI / 2) * 9 * sgn;
        if (!blockedR(x, y, 2.5)) { me.x = x; me.y = y; cars.push(v); veh = null; if (window.Music && !rampage) Music.stop(); return; }
      }
      me.x = v.x; me.y = v.y; cars.push(v); veh = null; if (window.Music && !rampage) Music.stop(); return;
    }
    let best = null, bd = 20, from = '';
    cars.forEach((c, i) => { const d = Math.hypot(c.x - me.x, c.y - me.y); if (d < bd) { bd = d; best = i; from = 'cars'; } });
    traffic.forEach((c, i) => { const d = Math.hypot(c.x - me.x, c.y - me.y); if (d < bd) { bd = d; best = i; from = 'traffic'; } });
    cops.forEach((c, i) => { const d = Math.hypot(c.x - me.x, c.y - me.y); if (d < bd) { bd = d; best = i; from = 'cops'; } });
    if (best === null) return;
    if (from === 'cars') {
      veh = cars.splice(best, 1)[0];
      if (veh.cls === 'tank') { wanted = 5; wantedT = 1600; banner = { s: '🛡 ТАНК УГНАН · ★★★★★!', t: 140 }; }
      else if (veh.cls === 'heli') banner = { s: '🚁 ВЕРТОЛЁТ · ПОЛЁТ СВОБОДЕН', t: 120 };
      else if (veh.cls === 'boat') banner = { s: '🚤 КАТЕР · ПОЛНЫЙ ВПЕРЁД', t: 120 };
    } else if (from === 'cops') {
      const c = cops.splice(best, 1)[0];
      veh = makeCar(c.x, c.y, c.a, c.cls, c.pal); veh.hp = c.hp;
      addHeat(0.8); pops.push({ x: c.x, y: c.y - 8, t: 45, s: 'УГНАЛ КОПА!' });
    } else {
      const c = traffic.splice(best, 1)[0];
      veh = makeCar(c.x, c.y, c.d * Math.PI / 2, c.cls || 'normal', c.col); veh.v = 0.4; veh.hp = c.hp;
      const px = c.x + Math.cos(veh.a + 1.57) * 8, py = c.y + Math.sin(veh.a + 1.57) * 8;
      if (!blockedR(px, py, 2)) { const p = makePed(px, py, -1, false); p.flee = 240; peds.push(p); }
      addHeat(0.3); pops.push({ x: c.x, y: c.y - 8, t: 40, s: 'УГНАЛИ!' });
    }
    me.x = veh.x; me.y = veh.y; K().beep(520, 0.06, 'square', 0.04, 780);
    if (window.Music && !rampage) { const st = Music.playRadio(K().store.mute); pops.push({ x: me.x, y: me.y - 14, t: 55, s: st }); }
  }

  const near = e => Math.abs(e.x - me.x) < 340 && Math.abs(e.y - me.y) < 260;
  function stepPeds() {
    const DX = K().DX, DY = K().DY;
    for (let i = peds.length - 1; i >= 0; i--) {
      const p = peds[i];
      if (p.st === 'down') { if (--p.dn <= 0) peds.splice(i, 1); continue; }
      if (!near(p)) continue;
      if (p.cop || p.gang) {
        if (p.cop && wanted < 1) { peds.splice(i, 1); continue; }
        if (p.gang && Math.hypot(me.x - p.x, me.y - p.y) > 520) { peds.splice(i, 1); continue; }
        const dx = me.x - p.x, dy = me.y - p.y, d = Math.hypot(dx, dy);
        if (d > 28) {
          const a = Math.atan2(dy, dx), nx = p.x + Math.cos(a) * p.sp, ny = p.y + Math.sin(a) * p.sp;
          if (!blockedR(nx, p.y, 2)) p.x = nx; if (!blockedR(p.x, ny, 2)) p.y = ny;
          p.ph += 0.25;
        }
        if (d < 85 && --p.cd <= 0) {
          p.cd = 65; const a = Math.atan2(dy, dx) + rnd(-0.12, 0.12);
          bullets.push({ x: p.x + Math.cos(a) * 4, y: p.y + Math.sin(a) * 4, vx: Math.cos(a) * 2.5, vy: Math.sin(a) * 2.5, life: 40, cop: true });
          K().beep(360, 0.04, 'square', 0.03, 180);
        }
        continue;
      }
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
      if (def.aggr) {
        if ((d < def.aggr || a.angry > 0) && a.flee <= 0) { a.ang = Math.atan2(dy, dx); sp = 0.7; if (d < 7 && !veh) { hurt(1); a.flee = 50; a.ang += Math.PI; } }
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
    const t = W_.cells[c.town], DX = K().DX, DY = K().DY, fx_ = DX[c.d], fy_ = DY[c.d];
    if (c.stun <= 0) for (const o of traffic) {
      if (o === c || o.town !== c.town) continue;
      const dx = o.x - c.x, dy = o.y - c.y, ahead = dx * fx_ + dy * fy_, side = Math.abs(dx * fy_ - dy * fx_);
      if (ahead > 0 && ahead < 11 && side < 6) return;
    }
    c.x -= t.x; c.y -= t.y; c.lx -= t.x; c.ly -= t.y;
    K().stepTraffic(c, []);
    c.x += t.x; c.y += t.y; c.lx += t.x; c.ly += t.y;
  }
  function stepHwCar(c) {
    if (c.stun > 0) { c.stun--; return; }
    const f = c.d === 0 ? 1 : -1;
    for (const o of traffic) if (o !== c && o.hw && o.d === c.d && Math.abs(o.y - c.y) < 8) { const ahead = (o.x - c.x) * f; if (ahead > 0 && ahead < 16) return; }
    c.x += f * c.sp; if (c.x > W_.WPX + 16) c.x = -16; if (c.x < -16) c.x = W_.WPX + 16;
  }
  function stepAll() {
    lookIdle++;
    if (!look || !look.moved) { if (view === 'third' && R3().isGL) { if (lookIdle > 120) lookY *= 0.97; } else lookY *= veh ? 0.9 : 1; if (!(view === 'third' && R3().isGL && lookIdle <= 120)) lookP *= 0.94; if (Math.abs(lookY) < 0.01) lookY = 0; if (Math.abs(lookP) < 0.004) lookP = 0; }
    tick++;
    clock = (clock + 1 / 900) % 24;
    if (tick % 30 === 0 && window.Music && state !== 'title') {
      const nt = clock < 5.5 || clock >= 20;
      const md = state === 'dialog' || (story && story.ch === 7 && !story.done) ? 'sc_story' : wanted >= 2 ? 'sc_chase' : nt ? 'sc_night' : veh ? 'sc_drive' : 'sc_day';
      Music.mood(md, K().store.mute);
    }
    if (fs && fsHideT > 0 && --fsHideT === 0) document.body.classList.add('fs-hide');
    if (state !== 'play' || mapOpen) { stepFx(); return; }
    if (me.cd > 0) me.cd--; if (me.inv > 0) me.inv--; if (hurtFx > 0) hurtFx--;
    if (act) { act = false; enterExit(); }
    if (swap) { swap = false; cycleWeapon(); }
    if (state !== 'play') return;
    if (veh) moveVeh(); else moveFoot();
    if (keys.fire) shoot();
    played++; if (quest) stepQuest(); if (chapGap > 0 && --chapGap === 0 && !quest && !story.done) startChapter();
    if (saveFlash > 0) saveFlash--;
    // пассивный доход от купленных домов
    if (houses.length && ++incomeT >= 1500) {
      incomeT = 0; const inc = houses.length * 25; money += inc; saveProgress();
      pops.push({ x: me.x, y: me.y - 12, t: 55, s: '🏠 +$' + inc });
    }
    // смена погоды
    if (--weatherT <= 0) {
      weather = weather === 'clear' && Math.random() < 0.45 ? 'rain' : 'clear';
      weatherT = 1600 + Math.floor(Math.random() * 1400);
    }
    if (weather === 'rain' && Math.random() < 0.002) lightning = 8;
    if (lightning > 0) lightning--;
    // достижение GPS-маркера
    if (waypoint && Math.hypot(me.x - waypoint.x, me.y - waypoint.y) < 22) {
      pops.push({ x: me.x, y: me.y - 12, t: 45, s: '📍 ПРИБЫЛИ!' }); waypoint = null;
    }
    for (const c of cars) { if (Math.abs(c.v) > 0.02) { const nx = c.x + Math.cos(c.a) * c.v, ny = c.y + Math.sin(c.a) * c.v; if (!blockedR(nx, ny, 3)) { c.x = nx; c.y = ny; } c.v *= 0.9; } else c.v = 0; }
    for (const c of traffic) { if (!near(c)) continue; if (c.hw) stepHwCar(c); else stepTownCar(c); if (!veh && me.inv <= 0 && Math.hypot(c.x - me.x, c.y - me.y) < 7) { hurt(1); c.stun = 40; } }
    stepCops(); stepEms(); stepPeds(); stepAnimals(); stepBullets(); stepMission(); stepRampage(); stepEvents();
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (Math.hypot(it.x - me.x, it.y - me.y) < 9) {
        if (it.kind === 'badge') { if (wanted < 1) continue; clearWanted('🎖 ЖЕТОН АМНИСТИИ · РОЗЫСК СНЯТ'); }
        else if (it.kind === 'nitro') { nitro = maxNitro(); pops.push({ x: it.x, y: it.y - 6, t: 30, s: '+НИТРО' }); }
        else if (it.kind === 'medkit') { if (me.hp >= 5 && me.arm >= 5) continue; me.hp = 5; me.arm = Math.max(me.arm, 3); pops.push({ x: it.x, y: it.y - 6, t: 30, s: '+АПТЕЧКА' }); }
        else if (it.kind === 'heart') { if (me.hp >= 5) continue; me.hp = Math.min(5, me.hp + 1); pops.push({ x: it.x, y: it.y - 6, t: 30, s: '+♥' }); }
        else if (it.kind === 'armor') { if (me.arm >= 5) continue; me.arm = Math.min(5, me.arm + 2); pops.push({ x: it.x, y: it.y - 6, t: 30, s: '+🛡' }); }
        else if (it.kind === 'cash') { const g = 25 + Math.floor(Math.random() * 25); money += g; pops.push({ x: it.x, y: it.y - 6, t: 30, s: '+$' + g }); }
        else if (it.kind === 'ammo') { if (!me.wpn) continue; me.invW[me.wpn] += Math.ceil(GUNS[me.wpn].ammo * 0.6); pops.push({ x: it.x, y: it.y - 6, t: 30, s: '+ПАТРОНЫ' }); }
        else { me.invW[it.kind] = (me.invW[it.kind] || 0) + GUNS[it.kind].ammo; me.wpn = it.kind; pops.push({ x: it.x, y: it.y - 6, t: 40, s: GUNS[it.kind].name }); }
        K().beep(880, 0.08, 'square', 0.04, 1320); items.splice(i, 1);
        if (it.kind !== 'cash') addItem(it.kind);
      }
    }
    sweepCars();
    if (++spawnT >= 60) { spawnT = 0; topUp(); if (tick % 300 === 0) saveProgress(); }
    const z = W_.zoneOf(me.x, me.y); if (z !== zone) { zone = z; if (z) banner = { s: z, t: 130 }; }
    if (banner && --banner.t <= 0) banner = null;
    for (const c of traffic.concat(cars, cops)) if (c.hp <= 1 && tick % 7 === 0 && near(c)) puff(c.x, c.y, 1, ['#444', '#666', '#888'], 0.4, 26);
    if (veh && veh.hp <= 1 && tick % 7 === 0) puff(veh.x, veh.y, 1, ['#444', '#666', '#888'], 0.4, 26);
    stepFx();
  }
  function topUp() {
    W_.cells.forEach((c, i) => {
      if (Math.hypot(c.x + c.w / 2 - me.x, c.y + c.h / 2 - me.y) > 560) return;
      if (c.peds && peds.filter(p => p.cell === i && p.st !== 'down' && !p.cop).length < c.peds) { const p = newPed(i, me); if (p) peds.push(p); }
      if (c.t === 'town' && traffic.filter(t => t.town === i).length < TRAF_T) { const t = newTownCar(i, me); if (t) traffic.push(t); }
      if (c.ani && animals.filter(a => a.ci === i && a.st !== 'down').length < ANI_T) { const a = newAnimal(i, me); if (a) animals.push(a); }
    });
    if (traffic.filter(c => c.hw).length < HW_N * 3) { const c = newHwCar(me); if (c) traffic.push(c); }
  }
  function stepFx() {
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.x += f.vx; f.y += f.vy; f.vx *= 0.96; f.vy *= 0.95; if (--f.life <= 0) fx.splice(i, 1); }
    for (let i = booms.length - 1; i >= 0; i--) if (++booms[i].t > 26) booms.splice(i, 1);
    for (let i = wrecks.length - 1; i >= 0; i--) if (--wrecks[i].t <= 0) wrecks.splice(i, 1);
    pops.forEach(p => p.t--); pops = pops.filter(p => p.t > 0);
    if (shake > 0) shake -= 0.5;
  }

  // ---- рисование спецтранспорта и объектов ----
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
  function drawVehicle(v, cx, cy, flying) {
    const x = Math.round(v.x - cx), y = Math.round(v.y - cy);
    if (v.cls === 'heli') {
      if (flying) { ctx.fillStyle = 'rgba(0,0,0,.35)'; K().disc(ctx, x + 5, y + 8, 7, 'rgba(0,0,0,.35)'); }
      ctx.save(); ctx.translate(x, y); ctx.rotate(v.a);
      ctx.fillStyle = '#3c4a3e'; ctx.fillRect(-10, -2, 8, 4); // хвост
      ctx.fillStyle = '#4e6350'; ctx.fillRect(-3, -5, 10, 10); // корпус
      ctx.fillStyle = '#80d8ff'; ctx.fillRect(3, -3, 4, 6); // кабина
      ctx.restore();
      // вращающиеся лопасти
      const ra = flying ? tick * 0.65 : 0.4;
      ctx.strokeStyle = 'rgba(220,235,255,.85)'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(ra) * 11, y - Math.sin(ra) * 11); ctx.lineTo(x + Math.cos(ra) * 11, y + Math.sin(ra) * 11);
      ctx.moveTo(x - Math.cos(ra + 1.57) * 11, y - Math.sin(ra + 1.57) * 11); ctx.lineTo(x + Math.cos(ra + 1.57) * 11, y + Math.sin(ra + 1.57) * 11);
      ctx.stroke();
      return;
    }
    if (v.cls === 'tank') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(v.a);
      ctx.fillStyle = '#252a22'; ctx.fillRect(-7, -6, 14, 3); ctx.fillRect(-7, 3, 14, 3); // гусеницы
      ctx.fillStyle = '#4a5a3d'; ctx.fillRect(-6, -4, 12, 8); // корпус
      ctx.fillStyle = '#5e704e'; ctx.fillRect(-3, -3, 6, 6); // башня
      ctx.fillStyle = '#2e3826'; ctx.fillRect(2, -1, 9, 2); // ствол
      ctx.restore();
      return;
    }
    if (v.cls === 'boat') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(v.a);
      ctx.fillStyle = '#f4f8ff'; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(3, -4); ctx.lineTo(-7, -4); ctx.lineTo(-7, 4); ctx.lineTo(3, 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#00c4ff'; ctx.fillRect(-4, -2, 6, 4);
      ctx.restore();
      return;
    }
    sprite(K().CAR, v.pal, x, y, v.a);
    if (v.cls === 'cop') drawSiren(x, y);
  }
  function drawSiren(cx, cy) {
    const f = (tick >> 2) % 2;
    ctx.fillStyle = f ? '#ff3355' : '#3399ff'; ctx.fillRect(Math.round(cx) - 2, Math.round(cy) - 1, 2, 2);
    ctx.fillStyle = f ? '#3399ff' : '#ff3355'; ctx.fillRect(Math.round(cx) + 1, Math.round(cy) - 1, 2, 2);
  }
  function drawPed(p, cx, cy) {
    const x = Math.round(p.x - cx - 2), y = Math.round(p.y - cy - 4);
    if (p.st === 'down') {
      flat(LYING, p.pal, Math.round(p.x - cx - 3), Math.round(p.y - cy - 1));
      ctx.fillStyle = '#ffe45c'; const a = tick / 5;
      for (let i = 0; i < 3; i++) ctx.fillRect(Math.round(p.x - cx + Math.cos(a + i * 2.1) * 5), Math.round(p.y - cy - 5 + Math.sin(a + i * 2.1) * 2), 1, 1);
      return;
    }
    flat(PED, p.pal, x, y); flat(LEG[Math.floor(p.ph) % 2], p.pal, x, y + 6);
    if (p.cop) { ctx.fillStyle = '#ffd23f'; ctx.fillRect(x + 2, y, 1, 1); }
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
    flat(d.spr, d.pal, x, y, a.face < 0);
    if (d.aggr && (a.angry > 0 || a.flee <= 0) && Math.hypot(a.x - me.x, a.y - me.y) < d.aggr && (tick >> 3) % 2) { ctx.fillStyle = '#ff5a5a'; ctx.fillRect(x + 4, y - 4, 1, 2); ctx.fillRect(x + 4, y - 1, 1, 1); }
    if (a.flee > 0 && !d.aggr && (tick >> 3) % 2) { ctx.fillStyle = '#fff'; ctx.fillRect(x + 2, y - 4, 1, 2); ctx.fillRect(x + 2, y - 1, 1, 1); }
  }
  function glow(x, y, r, col, alpha) {
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha; ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1;
  }
  function cone(x, y, a, len, w, alpha) {
    ctx.globalAlpha = alpha; const gr = ctx.createLinearGradient(x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
    gr.addColorStop(0, '#fff2b0'); gr.addColorStop(1, 'rgba(255,242,176,0)'); ctx.fillStyle = gr;
    const px = -Math.sin(a), py = Math.cos(a);
    ctx.beginPath(); ctx.moveTo(x + px * 2, y + py * 2); ctx.lineTo(x - px * 2, y - py * 2); ctx.lineTo(x + Math.cos(a) * len - px * w, y + Math.sin(a) * len - py * w); ctx.lineTo(x + Math.cos(a) * len + px * w, y + Math.sin(a) * len + py * w); ctx.fill(); ctx.globalAlpha = 1;
  }
  const R3 = () => (pref.gl !== false && window.CityGL && CityGL.ok()) ? CityGL : City3D;
  function scene3() {
    const rgb = todColor(clock), dark = 1 - (rgb[0] + rgb[1] + rgb[2]) / 765;
    return { me, veh, mode: view, tick, W_, dark, clock, weather, boost: !!(veh && keys.boost && nitro > 1), hurt: hurtFx, cars, traffic, cops, ems, wrecks, peds, animals, items, barrels, bullets, fx, booms, houses, mission, waypoint,
      firing: keys.fire, quest, steer: veh && veh.sa !== undefined ? veh.sa : (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + keys.ax, look: { y: lookY, p: lookP }, speed: veh ? Math.abs(veh.v) : 0, slip: veh ? (veh.sl || 0) : 0, pal: { burnt },
      D: { PED, LEG, LYING, AN, HEART: K().HEART, ITEM_ICO, POI_COL, POI_SYM } };
  }
  function edgeArrow(tx, ty, col, W, H) {
    const c = R3().cam, dx = tx - c.x, dy = ty - c.y, dist = Math.hypot(dx, dy);
    if (dist <= 30) return;
    let rel = Math.atan2(dy, dx) - c.a; while (rel > Math.PI) rel -= 6.283; while (rel < -Math.PI) rel += 6.283;
    if (Math.abs(rel) < 0.55) return;
    const right = rel > 0, x = right ? W - 12 : 2, y = Math.round(H * 0.42);
    ctx.fillStyle = 'rgba(10,8,30,.75)'; ctx.fillRect(x - 1, y - 1, 11, 13);
    ctx.fillStyle = col; ctx.font = 'bold 8px monospace'; ctx.fillText(right ? '▶' : '◀', x + 1, y);
    ctx.font = 'bold 5px monospace'; ctx.fillText(Math.round(dist / 5) + 'м', x - (dist > 500 ? 2 : 0), y + 8); ctx.font = 'bold 8px monospace';
  }
  function drawArrowTo(tx, ty, col, W, H) {
    const dx = tx - me.x, dy = ty - me.y;
    if (Math.hypot(dx, dy) <= 40) return;
    const a = Math.atan2(dy, dx), ax = Math.round(W / 2 + Math.cos(a) * Math.min(W * 0.38, 76)), ay = Math.round(H / 2 + Math.sin(a) * Math.min(H * 0.36, 56));
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(ax + Math.cos(a) * 6, ay + Math.sin(a) * 6);
    ctx.lineTo(ax + Math.cos(a + 2.4) * 5, ay + Math.sin(a + 2.4) * 5);
    ctx.lineTo(ax + Math.cos(a - 2.4) * 5, ay + Math.sin(a - 2.4) * 5); ctx.fill();
  }

  // ---- большая интерактивная карта мира ----
  function mapRect(W, H) {
    const pad = 12, aw = W - pad * 2, ah = H - 28;
    const ratio = W_.WPX / W_.HPX;
    let mw = aw, mh = Math.round(mw / ratio);
    if (mh > ah) { mh = ah; mw = Math.round(mh * ratio); }
    return { x: Math.round((W - mw) / 2), y: 18 + Math.round((ah - mh) / 2), w: mw, h: mh };
  }
  function drawBigMap(W, H) {
    ctx.fillStyle = 'rgba(8,6,22,.94)'; ctx.fillRect(0, 0, W, H);
    const mr = mapRect(W, H);
    W_.canvas.draw(ctx, 0, 0, W_.WPX, W_.HPX, mr.x, mr.y, mr.w, mr.h);
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.strokeRect(mr.x - 1, mr.y - 1, mr.w + 2, mr.h + 2);
    // маркеры СТО, банков, домов, оружеек
    for (const p of W_.pois) {
      const px = Math.round(mr.x + p.x / W_.WPX * mr.w), py = Math.round(mr.y + p.y / W_.HPX * mr.h);
      ctx.fillStyle = POI_COL[p.type] || '#fff'; ctx.fillRect(px, py, 2, 2);
    }
    // подписи ключевых локаций
    ctx.font = 'bold 6px monospace'; ctx.textBaseline = 'top';
    for (const c of W_.cells) {
      if (['town', 'airport', 'military', 'port', 'stadium', 'fair'].includes(c.t)) {
        const cx = Math.round(mr.x + (c.x + c.w / 2) / W_.WPX * mr.w);
        const cy = Math.round(mr.y + (c.y + c.h / 2) / W_.HPX * mr.h);
        const nm = c.name.split(' ')[0].slice(0, 4);
        ctx.fillStyle = 'rgba(10,8,28,.72)'; ctx.fillRect(cx - nm.length * 2 - 2, cy - 4, nm.length * 4 + 4, 8);
        ctx.fillStyle = '#fff'; ctx.fillText(nm, cx - nm.length * 2, cy - 3);
      }
    }
    // GPS-маркер, миссия, игрок
    if (waypoint) {
      const wx = Math.round(mr.x + waypoint.x / W_.WPX * mr.w), wy = Math.round(mr.y + waypoint.y / W_.HPX * mr.h);
      ctx.strokeStyle = '#00e5ff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(wx, wy, 4, 0, 6.29); ctx.stroke();
    }
    if (quest) { const qx = Math.round(mr.x + quest.tx / W_.WPX * mr.w), qy = Math.round(mr.y + quest.ty / W_.HPX * mr.h); ctx.fillStyle = '#ff4fa0'; ctx.fillRect(qx - 3, qy - 3, 6, 6); ctx.fillStyle = '#fff'; ctx.fillRect(qx - 1, qy - 1, 2, 2); }
    if (mission) {
      const mx = Math.round(mr.x + mission.tx / W_.WPX * mr.w), my = Math.round(mr.y + mission.ty / W_.HPX * mr.h);
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(mx - 2, my - 2, 4, 4);
    }
    const px = Math.round(mr.x + me.x / W_.WPX * mr.w), py = Math.round(mr.y + me.y / W_.HPX * mr.h);
    ctx.fillStyle = '#ff4f9a'; ctx.fillRect(px - 2, py - 2, 4, 4);
    // заголовок и кнопка закрытия
    ctx.font = 'bold 8px monospace';
    ctx.fillStyle = '#fff'; ctx.fillText('🗺 КАРТА МИРА · ТАП = МАРКЕР GPS', 6, 5);
    ctx.fillStyle = '#ff4f6d'; ctx.fillRect(W - 22, 3, 18, 11);
    ctx.fillStyle = '#fff'; ctx.fillText('✕', W - 16, 4);
  }

  const POI_COL = { garage: '#5ab8ff', shop: '#ffd23f', cafe: '#8dff7a', gas: '#ff8a3a', mission: '#ff4f9a', bank: '#2dff8a', house: '#c28bff', rampage: '#ff3b5c' };
  const POI_SYM = { garage: 'S', shop: 'G', cafe: '+', gas: 'F', mission: '!', bank: '$', house: 'H', rampage: 'R' };
  const MINI_W = 54; let MINI_H = 43;
  function draw() {
    const W = vw(), H = vh();
    if (mapOpen) { drawBigMap(W, H); return; }
    const v3 = view !== 'top', scn = v3 ? scene3() : null;
    const camX = v3 ? 0 : Math.round(clamp(me.x - W / 2, 0, W_.WPX - W)), camY = v3 ? 0 : Math.round(clamp(me.y - (H - 12) / 2 - 6, 0, W_.HPX - H));
    const sx = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0, sy = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0;
    const vis = (x, y) => !v3 && x - camX > -26 && x - camX < W + 26 && y - camY > -26 && y - camY < H + 26;
    ctx.save(); ctx.translate(sx, sy);
    if (v3) { ctx.setTransform(1, 0, 0, 1, Math.round(sx * RES), Math.round(sy * RES)); R3().render(ctx, W * RES, H * RES, scn); } else {
    W_.canvas.draw(ctx, camX, camY, W, H, 0, 0, W, H);

    // точки взаимодействия
    const pulse = 5 + Math.sin(tick / 7) * 1.5;
    for (const p of W_.pois) if (vis(p.x, p.y)) {
      const px = Math.round(p.x - camX), py = Math.round(p.y - camY), col = (p.type === 'house' && houses.includes(p.label)) ? '#8dff7a' : (POI_COL[p.type] || '#fff');
      ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(px, py, pulse, 0, 6.29); ctx.stroke();
      ctx.fillStyle = 'rgba(10,8,30,.72)'; ctx.fillRect(px - 3, py - 4, 7, 8);
      ctx.fillStyle = col; ctx.font = 'bold 7px monospace'; ctx.textBaseline = 'top'; ctx.fillText(POI_SYM[p.type], px - 2, py - 3);
    }
    if (quest && vis(quest.tx, quest.ty)) { ctx.strokeStyle = '#ff4fa0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(Math.round(quest.tx - camX), Math.round(quest.ty - camY), 10 + Math.sin(tick / 4) * 2, 0, 6.29); ctx.stroke(); }
    if (mission && vis(mission.tx, mission.ty)) {
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(Math.round(mission.tx - camX), Math.round(mission.ty - camY), 8 + Math.sin(tick / 5) * 2, 0, 6.29); ctx.stroke();
    }
    if (waypoint && vis(waypoint.x, waypoint.y)) {
      ctx.strokeStyle = '#00e5ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(Math.round(waypoint.x - camX), Math.round(waypoint.y - camY), 7 + Math.sin(tick / 6) * 2, 0, 6.29); ctx.stroke();
    }
    for (const b of barrels) if (vis(b.x, b.y)) {
      const bx = Math.round(b.x - camX), by = Math.round(b.y - camY);
      if (b.kind === 'pump') { ctx.fillStyle = '#e8453a'; ctx.fillRect(bx - 3, by - 4, 6, 8); ctx.fillStyle = '#fff'; ctx.fillRect(bx - 2, by - 3, 4, 3); }
      else { ctx.fillStyle = b.target ? '#ffd23f' : '#e83a3a'; ctx.fillRect(bx - 2, by - 3, 5, 6); ctx.fillStyle = '#222'; ctx.fillRect(bx - 2, by - 1, 5, 1); ctx.fillRect(bx - 2, by + 1, 5, 1); }
    }
    for (const w of wrecks) if (vis(w.x, w.y)) { sprite(K().CAR, burnt, w.x - camX, w.y - camY, w.a); if (tick % 6 < 3) { ctx.fillStyle = '#ff8a3a'; ctx.fillRect(Math.round(w.x - camX + (w.a * 7 % 3)), Math.round(w.y - camY - 2), 2, 2); } }
    for (const it of items) if (vis(it.x, it.y)) {
      const bob = Math.round(Math.sin(tick / 8 + it.t) * 1.5), x = Math.round(it.x - camX - 3), y = Math.round(it.y - camY - 3 + bob);
      if (it.kind === 'heart') flat(K().HEART, { x: '#ff4f6d' }, x, y);
      else { ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(x - 1, y - 1, 9, 6); flat(ITEM_ICO[it.kind], { g: '#e8e8f0', y: '#ffd23f', o: '#c28a2a', b: '#4fc3ff', c: '#2fa86a' }, x, y); }
    }
    for (const c of cars) if (vis(c.x, c.y)) drawVehicle(c, camX, camY, false);
    for (const c of traffic) if (vis(c.x, c.y)) sprite(K().CAR, c.col, c.x - camX, c.y - camY, c.d * Math.PI / 2);
    for (const c of cops) if (vis(c.x, c.y)) { sprite(K().CAR, c.pal, c.x - camX, c.y - camY, c.a); drawSiren(c.x - camX, c.y - camY); }
    for (const e of ems) if (vis(e.x, e.y)) { sprite(K().CAR, e.pal, e.x - camX, e.y - camY, e.a); drawSiren(e.x - camX, e.y - camY); }
    for (const p of peds) if (vis(p.x, p.y)) drawPed(p, camX, camY);
    for (const a of animals) if (vis(a.x, a.y)) drawAnimal(a, camX, camY);
    if (veh) drawVehicle(veh, camX, camY, veh.cls === 'heli');
    else if (!(me.inv > 0 && (tick >> 2) % 2)) {
      const pal = { h: '#3a2418', s: '#f2c9a0', c: '#ff4f9a', p: '#2f3f6a' }, x = Math.round(me.x - camX - 2), y = Math.round(me.y - camY - 4);
      flat(PED, pal, x, y); flat(LEG[Math.floor(me.ph) % 2], pal, x, y + 6);
      if (me.wpn && (rampage || me.invW[me.wpn] > 0)) { ctx.fillStyle = me.wpn === 'rpg' ? '#ffd23f' : '#dcdcea'; for (let i = 3; i < 7; i++) ctx.fillRect(Math.round(me.x - camX + Math.cos(me.a) * i), Math.round(me.y - camY - 1 + Math.sin(me.a) * i), 1, 1); }
    }
    for (const b of bullets) { ctx.fillStyle = b.cop ? '#ff5a5a' : b.rocket ? '#ff8a3a' : '#fff6a0'; ctx.fillRect(Math.round(b.x - camX), Math.round(b.y - camY), b.rocket ? 3 : 2, b.rocket ? 3 : 2); }
    for (const f of fx) { ctx.globalAlpha = Math.max(0, f.life / f.max); ctx.fillStyle = f.col; ctx.fillRect(Math.round(f.x - camX), Math.round(f.y - camY), 2, 2); }
    ctx.globalAlpha = 1;
    for (const b of booms) {
      const r = Math.round(4 + b.t * 0.75), col = b.t < 6 ? '#ffffff' : b.t < 14 ? '#ffd23f' : b.t < 20 ? '#ff8a3a' : '#774433';
      K().disc(ctx, Math.round(b.x - camX), Math.round(b.y - camY), r, col);
      if (b.t < 16) K().disc(ctx, Math.round(b.x - camX), Math.round(b.y - camY), Math.max(1, r - 4), '#ff4f2a');
    }
    }
    ctx.restore();

    // день/ночь и погода
    const rgb = todColor(clock).slice(), dark = 1 - (rgb[0] + rgb[1] + rgb[2]) / 765, glMode = v3 && R3().isGL;
    if (glMode) { /* ночь и свет считает сам 3D-движок */ } else if (v3) for (let i = 0; i < 3; i++) rgb[i] = Math.min(255, Math.round(rgb[i] * 0.72 + 70));
    if (dark > 0.01 && !glMode) {
      ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgb(' + rgb.join(',') + ')'; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
      const a = clamp((dark - 0.12) / 0.45, 0, 1);
      if (v3) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); R3().lightPass(ctx, scn, a); ctx.restore(); }
      else if (a > 0.02) {
        ctx.globalCompositeOperation = 'lighter';
        for (const L of W_.lights) if (vis(L.x, L.y)) glow(Math.round(L.x - camX), Math.round(L.y - camY), L.r, L.c, 0.5 * a);
        for (const c of traffic) if (vis(c.x, c.y)) cone(c.x - camX, c.y - camY, c.d * Math.PI / 2, 26, 9, 0.35 * a);
        for (const c of cops) if (vis(c.x, c.y)) { cone(c.x - camX, c.y - camY, c.a, 34, 11, 0.45 * a); glow(Math.round(c.x - camX), Math.round(c.y - camY), 16, (tick >> 2) % 2 ? '#ff3355' : '#3399ff', 0.55); }
        if (veh) cone(veh.x - camX, veh.y - camY, veh.a, 42, 14, 0.55 * a); else glow(Math.round(me.x - camX), Math.round(me.y - camY), 26, '#fff0c0', 0.35 * a);
        for (const b of booms) glow(Math.round(b.x - camX), Math.round(b.y - camY), 40, '#ffb060', 0.6);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    // эффекты погоды (дождь / снег / песок)
    const curCell = W_.cellAt(me.x, me.y);
    if (curCell && curCell.t === 'snow') {
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      for (let i = 0; i < 28; i++) ctx.fillRect((i * 47 + tick) % W, (i * 29 + tick * 2) % H, 1, 1);
    } else if (weather === 'rain') {
      ctx.strokeStyle = 'rgba(160,210,255,.45)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 0; i < 32; i++) { const rx = (i * 53 + tick * 3) % W, ry = (i * 37 + tick * 6) % H; ctx.moveTo(rx, ry); ctx.lineTo(rx - 2, ry + 5); }
      ctx.stroke();
      if (lightning > 0) { ctx.fillStyle = 'rgba(220,240,255,' + (lightning / 14) + ')'; ctx.fillRect(0, 0, W, H); }
    } else if (curCell && curCell.t === 'desert') {
      ctx.fillStyle = 'rgba(240,200,130,.32)';
      for (let i = 0; i < 16; i++) ctx.fillRect((i * 61 + tick * 3) % W, (i * 31 + tick) % H, 3, 1);
    }

    // стрелки навигации (миссия и GPS-маркер)
    if (v3) { if (quest) edgeArrow(quest.tx, quest.ty, '#ff4fa0', W, H); if (mission) edgeArrow(mission.tx, mission.ty, '#ffd23f', W, H); if (waypoint) edgeArrow(waypoint.x, waypoint.y, '#00e5ff', W, H); }
    else { if (quest) drawArrowTo(quest.tx, quest.ty, '#ff4fa0', W, H); if (mission) drawArrowTo(mission.tx, mission.ty, '#ffd23f', W, H); if (waypoint) drawArrowTo(waypoint.x, waypoint.y, '#00e5ff', W, H); }

    // HUD
    ctx.font = 'bold 8px monospace'; ctx.textBaseline = 'top';
    for (const p of pops) {
      ctx.fillStyle = '#ffe45c';
      if (v3) { const q = R3().project(p.x, p.y, 13 + (40 - p.t) / 4); if (q) ctx.fillText(p.s, Math.round(q.x / RES - p.s.length * 2.5), Math.round(q.y / RES)); }
      else ctx.fillText(p.s, Math.round(p.x - camX) - 6, Math.round(p.y - camY - (40 - p.t) / 3));
    }
    ctx.fillStyle = 'rgba(10,8,30,.82)'; ctx.fillRect(0, 0, W, 12);
    for (let i = 0; i < 5; i++) flat(K().HEART, { x: i < me.hp ? '#ff4f6d' : '#4a3a55' }, 2 + i * 7, 2);
    if (me.arm > 0) { ctx.fillStyle = '#4fc3ff'; ctx.fillRect(2, 9, me.arm * 7, 2); }
    const curAmmo = rampage ? '∞' : (me.wpn ? (me.invW[me.wpn] || 0) : 0);
    ctx.fillStyle = '#ffe45c'; ctx.fillText(veh && veh.cls === 'tank' ? 'ТАНК ∞' : (me.wpn ? GUNS[me.wpn].short + ' ' + curAmmo : 'КУЛАКИ'), 40, 2);
    ctx.fillStyle = '#6dff8f'; ctx.fillText('$' + money, 88, 2);
    const stars = Math.floor(wanted);
    if (stars > 0) {
      ctx.fillStyle = (tick >> 3) % 2 ? '#ffd23f' : '#ff5577';
      ctx.fillText('★'.repeat(stars) + '☆'.repeat(5 - stars), W - 46, 2);
    } else {
      ctx.fillStyle = '#9fb0ff'; ctx.fillText(fmtClock(clock), W - 32, 2);
    }
    if (veh) {
      ctx.fillStyle = 'rgba(10,8,30,.7)'; ctx.fillRect(2, 14, 38, 4);
      ctx.fillStyle = '#00e5ff'; ctx.fillRect(3, 15, Math.round(36 * nitro / maxNitro()), 2);
    }
    if (rampage) {
      const txt = '💀 ' + rampage.done + '/' + rampage.goal + ' · ' + Math.ceil(rampage.t / 60) + 'с';
      ctx.fillStyle = 'rgba(120,10,30,.88)'; ctx.fillRect(2, veh ? 20 : 14, txt.length * 5 + 8, 10);
      ctx.fillStyle = '#ffd23f'; ctx.fillText(txt, 5, veh ? 21 : 15);
    } else if (mission) {
      const txt = mission.title + ' · ' + Math.ceil(mission.t / 60) + 'с';
      ctx.fillStyle = 'rgba(10,8,30,.82)'; ctx.fillRect(2, veh ? 20 : 14, txt.length * 5 + 8, 10);
      ctx.fillStyle = '#ffd23f'; ctx.fillText(txt, 5, veh ? 21 : 15);
    }
    if (quest) {
      const txt = quest.title + (quest.t > 0 ? ' · ' + Math.ceil(quest.t / 60) + 'с' : ''), qy = (veh ? 20 : 14) + ((rampage || mission) ? 11 : 0), tw = Math.min(W - 8, txt.length * 5 + 8);
      ctx.fillStyle = 'rgba(90,10,60,.88)'; ctx.fillRect(2, qy, tw, 10); ctx.fillStyle = '#ffd0ea'; ctx.fillText(txt.slice(0, Math.floor((tw - 8) / 5)), 5, qy + 1);
    }
    if (saveFlash > 0) { ctx.globalAlpha = Math.min(1, saveFlash / 20); ctx.fillStyle = '#8dff7a'; ctx.fillText('💾', W - 12, 15); ctx.globalAlpha = 1; }
    if (banner) { const al = Math.min(1, banner.t / 20); ctx.globalAlpha = al; ctx.fillStyle = 'rgba(10,8,30,.85)'; const w = banner.s.length * 5 + 10; ctx.fillRect(Math.round(W / 2 - w / 2), 14, w, 11); ctx.fillStyle = '#fff'; ctx.fillText(banner.s, Math.round(W / 2 - w / 2) + 5, 16); ctx.globalAlpha = 1; }

    // компактная мини-карта (раскрывается по нажатию!)
    const mw = MINI_W, mh = MINI_H, mx = W - mw - 3, my = H - mh - 3;
    ctx.globalAlpha = 0.88; ctx.fillStyle = '#0d0b1f'; ctx.fillRect(mx - 1, my - 1, mw + 2, mh + 2);
    ctx.drawImage(W_.mini, 0, 0, W_.mini.width, W_.mini.height, mx, my, mw, mh); ctx.globalAlpha = 1;
    for (const c of cops) { ctx.fillStyle = (tick >> 2) % 2 ? '#ff3355' : '#3399ff'; ctx.fillRect(Math.round(mx + c.x / W_.WPX * mw), Math.round(my + c.y / W_.HPX * mh), 2, 2); }
    if (waypoint) { ctx.fillStyle = '#00e5ff'; ctx.fillRect(Math.round(mx + waypoint.x / W_.WPX * mw) - 1, Math.round(my + waypoint.y / W_.HPX * mh) - 1, 2, 2); }
    if (quest) { ctx.fillStyle = '#ff4fa0'; ctx.fillRect(Math.round(mx + quest.tx / W_.WPX * mw) - 1, Math.round(my + quest.ty / W_.HPX * mh) - 1, 3, 3); }
    if (mission && (tick >> 2) % 2) { ctx.fillStyle = '#ffd23f'; ctx.fillRect(Math.round(mx + mission.tx / W_.WPX * mw) - 1, Math.round(my + mission.ty / W_.HPX * mh) - 1, 2, 2); }
    if (v3) { const ma = R3().cam.a, px0 = mx + me.x / W_.WPX * mw, py0 = my + me.y / W_.HPX * mh; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px0, py0); ctx.lineTo(px0 + Math.cos(ma) * 7, py0 + Math.sin(ma) * 7); ctx.stroke(); }
    if ((tick >> 3) % 2) { ctx.fillStyle = '#ff4f9a'; ctx.fillRect(Math.round(mx + me.x / W_.WPX * mw) - 1, Math.round(my + me.y / W_.HPX * mh) - 1, 2, 2); }
    ctx.fillStyle = 'rgba(10,8,30,.75)'; ctx.fillRect(mx, my, 9, 8); ctx.fillStyle = '#fff'; ctx.fillText('+', mx + 2, my);

    // подсказка действия внизу слева
    const np = nearPoi();
    if (np) {
      const txt = '✋ ' + np.label;
      ctx.fillStyle = 'rgba(10,8,30,.86)'; ctx.fillRect(2, H - 14, txt.length * 5 + 10, 11);
      ctx.fillStyle = '#ffd23f'; ctx.fillText(txt, 5, H - 12);
    } else if (nearCopPed()) {
      const txt = '✋ ВЗЯТКА $' + bribeCost();
      ctx.fillStyle = 'rgba(10,8,30,.86)'; ctx.fillRect(2, H - 14, txt.length * 5 + 10, 11); ctx.fillStyle = '#ffd23f'; ctx.fillText(txt, 5, H - 12);
    } else if (!veh) {
      const nearCar = cars.concat(traffic, cops).some(c => Math.hypot(c.x - me.x, c.y - me.y) < 20);
      if (nearCar) { ctx.fillStyle = 'rgba(10,8,30,.82)'; ctx.fillRect(2, H - 14, 92, 11); ctx.fillStyle = '#fff'; ctx.fillText('✋ СЕСТЬ В МАШИНУ', 5, H - 12); }
    }
  }
  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (document.hidden) { last = ts; return; }
    acc += Math.min(100, ts - (last || ts)); last = ts;
    for (let n = 0; acc >= 16.67 && n < 6; n++) { stepAll(); acc -= 16.67; }
    const t0 = performance.now(); draw();
    // авто-экономия: если 3D в 2× тормозит, переключаемся на обычное разрешение
    // «Авто»: подстраиваем 3D-разрешение под производительность (в обе стороны). Фиксированные режимы не меняются никогда.
    if (pref.res === 'auto' && view !== 'top' && state === 'play') {
      frameMs = frameMs * 0.95 + (performance.now() - t0) * 0.05;
      if (frameMs > 22 && autoRes > 1 && ++slowN > 120) { autoRes--; slowN = 0; fastN = 0; frameMs = 12; resizeCv(); renderOpts(); }
      else if (frameMs < 7 && autoRes < 3 && ++fastN > 900) { autoRes++; fastN = 0; slowN = 0; frameMs = 12; resizeCv(); renderOpts(); }
      else { if (frameMs <= 22) slowN = 0; if (frameMs >= 7) fastN = 0; }
    } else { slowN = 0; fastN = 0; }
  }

  // ---- тап по холсту: мини-карта, большая карта, показ кнопок в полноэкранном режиме ----
  function onLookMove(e) {
    if (!look || look.id !== e.pointerId || view === 'top' || state !== 'play' || mapOpen) return;
    if (veh && view !== 'first' && !(R3().isGL)) return;
    const r = cv.getBoundingClientRect(), dx = (e.clientX - look.x) / r.width * vw(), dy = (e.clientY - look.y) / r.height * vh();
    look.x = e.clientX; look.y = e.clientY;
    if (Math.abs(e.clientX - look.x0) > 4 || Math.abs(e.clientY - look.y0) > 4 || look.moved) {
      look.moved = true;
      lookIdle = 0;
      if (veh || (view === 'third' && R3().isGL)) lookY = clamp(lookY - dx * 0.02 * (view === 'third' ? -1 : 1) * (view === 'third' ? -1 : 1), -3.14, 3.14);
      else { me.a += dx * 0.022; while (me.a > Math.PI) me.a -= 6.283; while (me.a < -Math.PI) me.a += 6.283; }
      lookP = clamp(lookP - dy * 0.006, -0.42, 0.42);
    }
  }
  function onCanvasTap(e) {
    if (!cv || state !== 'play') return;
    look = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false };
    const r = cv.getBoundingClientRect(), W = vw(), H = vh();
    const cx = (e.clientX - r.left) / r.width * W, cy = (e.clientY - r.top) / r.height * H;
    if (mapOpen) {
      if (cx >= W - 26 && cy <= 18) { mapOpen = false; return; }
      const mr = mapRect(W, H);
      if (cx >= mr.x && cx <= mr.x + mr.w && cy >= mr.y && cy <= mr.y + mr.h) {
        waypoint = { x: (cx - mr.x) / mr.w * W_.WPX, y: (cy - mr.y) / mr.h * W_.HPX };
        mapOpen = false; pops.push({ x: me.x, y: me.y - 12, t: 45, s: '📍 GPS УСТАНОВЛЕН' });
        K().beep(740, 0.06, 'square', 0.04, 1100);
      } else { mapOpen = false; }
      return;
    }
    // тап по мини-карте раскрывает её на весь экран
    if (cx >= W - MINI_W - 8 && cy >= H - MINI_H - 8) { mapOpen = true; release(); K().beep(520, 0.05, 'square', 0.03, 760); return; }
    // в полноэкранном режиме тап по правому верхнему углу показывает скрытые кнопки выхода/звука
    if (fs && cx >= W - 70 && cy <= 36) { revealFsControls(); }
  }
  function revealFsControls() {
    document.body.classList.remove('fs-hide');
    fsHideT = 210;
  }

  // ---- полноэкранный горизонтальный режим ----
  function setFs(on) {
    on = !!on;
    if (fs === on) return;
    fs = on;
    document.body.classList.toggle('city-fs', fs);
    document.body.classList.remove('fs-hide');
    fsHideT = fs ? 180 : 0;
    resizeCv();
    const btn = document.getElementById('cityFsBtn');
    if (btn) btn.textContent = fs ? '✕' : '⛶';
    if (window.Android && typeof Android.setFullscreen === 'function') {
      try { Android.setFullscreen(fs); } catch (e) { /* ок */ }
    } else {
      if (fs) {
        try {
          const r = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
          if (r && r.then) r.then(() => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }).catch(() => {});
          else if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
        } catch (e) { /* ок */ }
      } else {
        try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch (e) { /* ок */ }
        try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* ок */ }
      }
    }
    renderPad();
  }
  function onFsChange() {
    if (fs && !document.fullscreenElement && !(window.Android && typeof Android.setFullscreen === 'function')) setFs(false);
  }
  function nextRadio() {
    if (!window.Music) return;
    const st = Music.nextRadio(K().store.mute);
    pops.push({ x: me.x, y: me.y - 12, t: 55, s: st });
  }

  // ---- ввод ----
  const KEYMAP = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down', ' ': 'fire', f: 'fire', Shift: 'boost' };
  const onKey = down => e => {
    if (e.key === 'Escape' && down) {
      if (mapOpen) { mapOpen = false; e.preventDefault(); return; }
      if (state === 'shop') { closeShop(); e.preventDefault(); return; }
      if (fs) { setFs(false); e.preventDefault(); return; }
    }
    if ((e.key === 'm' || e.key === 'M' || e.key === 'ь' || e.key === 'Ь') && down && state === 'play') { mapOpen = !mapOpen; release(); e.preventDefault(); return; }
    if ((e.key === 'v' || e.key === 'V' || e.key === 'м' || e.key === 'М') && down && state === 'play') { cycleView(); e.preventDefault(); return; }
    if ((e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') && down && state === 'play') { nextRadio(); e.preventDefault(); return; }
    if ((e.key === 'e' || e.key === 'Enter' || e.key === ' ') && down && state === 'dialog') { nextDialog(); e.preventDefault(); return; }
    if ((e.key === 'e' || e.key === 'Enter') && down) { if (state === 'play' && !mapOpen) act = true; else if (state === 'shop') closeShop(); e.preventDefault(); return; }
    if ((e.key === 'q' || e.key === 'Q') && down && state === 'play') { swap = true; e.preventDefault(); return; }
    if (down && state === 'play' && ['1', '2', '3', '4'].includes(e.key)) {
      const w = WPN_ORDER[+e.key - 1]; if (me.invW[w] > 0) { me.wpn = w; pops.push({ x: me.x, y: me.y - 10, t: 36, s: GUNS[w].name }); }
      return;
    }
    const k = KEYMAP[e.key]; if (!k) return; keys[k] = down; e.preventDefault();
  };
  const kd = onKey(true), ku = onKey(false);
  function release() { Object.keys(keys).forEach(k => keys[k] = typeof keys[k] === 'number' ? 0 : false); document.querySelectorAll('.citypad [data-hold], .citypad .stick').forEach(b => b.classList.remove('hold')); }
  function resizeCv() {
    if (!cv) return;
    RES = resOf();
    cv.width = vw() * RES; cv.height = vh() * RES;
    ctx.setTransform(RES, 0, 0, RES, 0, 0); ctx.imageSmoothingEnabled = false;
  }
  function renderPad() {
    const box = document.getElementById('cityPad'); if (!box) return;
    release();
    const left = pref.ctl === 'dpad'
      ? '<div class="dpad cdpad"><button class="u" data-hold="up" aria-label="Вверх">▲</button><button class="l" data-hold="left" aria-label="Влево">◀</button><button class="r" data-hold="right" aria-label="Вправо">▶</button><button class="d" data-hold="down" aria-label="Вниз">▼</button></div>'
      : Pad.stickHtml;
    box.innerHTML = left + '<div class="acts gta-acts"><div class="acts-row"><button class="sub" data-radio="1" aria-label="Радио">📻</button><button class="sub" data-swap="1" aria-label="Оружие">🔁</button><button class="sub" data-hold="boost" aria-label="Нитро">⚡</button><button class="sub" data-view="1" aria-label="Вид">' + VIEW_ICO[view] + '</button></div><div class="acts-row"><button data-hold="fire" aria-label="Огонь">🔫</button><button data-tap="1" aria-label="Действие">✋</button></div></div>';
    if (pref.ctl !== 'dpad') Pad.stick(box.querySelector('.stick'), (x, y) => { keys.ax = x; keys.ay = y; });
    Pad.hold(box, keys);
    box.querySelectorAll('[data-tap]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); if (state === 'play' && !mapOpen) act = true; }));
    box.querySelectorAll('[data-swap]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); if (state === 'play' && !mapOpen) swap = true; }));
    box.querySelectorAll('[data-radio]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); if (state === 'play') nextRadio(); }));
    box.querySelectorAll('[data-view]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); if (state === 'play' || state === 'title') cycleView(); }));
    renderOpts();
  }
  const VIEW_ICO = { top: '🗺', third: '🎥', first: '👁' };
  function setView(v) {
    view = ['top', 'third', 'first'].includes(v) ? v : 'third'; pref.view = view;
    try { localStorage.setItem('nm-city', JSON.stringify(pref)); } catch (e) { /* ок */ }
    if (view !== 'top' && !(me.a === me.a)) me.a = 0;
    if (window.City3D) City3D.reset(); if (window.CityGL && CityGL.reset) CityGL.reset();
    resizeCv();
    document.querySelectorAll('#cityPad [data-view]').forEach(b => { b.textContent = VIEW_ICO[view]; });
    renderOpts();
    pops.push({ x: me.x, y: me.y - 12, t: 40, s: view === 'top' ? '🗺 ВИД СВЕРХУ' : view === 'third' ? '🎥 ОТ 3 ЛИЦА' : '👁 ОТ 1 ЛИЦА' });
  }
  const cycleView = () => setView(view === 'third' ? 'first' : view === 'first' ? 'top' : 'third');
  function renderOpts() {
    const o = document.getElementById('cityCtl');
    if (o) o.innerHTML = `<p class="muted">Вид</p><div class="chips"><button class="btn ${view === 'third' ? 'primary' : ''}" data-act="cityView" data-v="third">🎥 От 3 лица</button><button class="btn ${view === 'first' ? 'primary' : ''}" data-act="cityView" data-v="first">👁 От 1 лица</button><button class="btn ${view === 'top' ? 'primary' : ''}" data-act="cityView" data-v="top">🗺 Сверху</button></div><p class="muted">Движок</p><div class="chips"><button class="btn ${pref.gl !== false ? 'primary' : ''}" data-act="cityGl" data-v="1">🧊 Полное 3D</button><button class="btn ${pref.gl === false ? 'primary' : ''}" data-act="cityGl" data-v="0">🧱 Классика (лёгкая)</button></div><p class="muted">Графика 3D (сама не переключается, кроме «Авто»)</p><div class="chips">${[['auto', '🤖 Авто'], [4, '🔥 Макс 4×'], [3, '💎 Ультра 3×'], [2, '✨ Чёткая 2×'], [1, '⚡ Обычная']].map(o => `<button class="btn ${pref.res === o[0] ? 'primary' : ''}" data-act="cityRes" data-v="${o[0]}">${o[1]}</button>`).join('')}</div><p class="muted">Управление</p><div class="chips"><button class="btn ${pref.ctl !== 'dpad' ? 'primary' : ''}" data-act="cityCtl" data-v="stick">🕹 Джойстик</button><button class="btn ${pref.ctl === 'dpad' ? 'primary' : ''}" data-act="cityCtl" data-v="dpad">⬛ Кнопки</button><button class="btn ${pref.drive !== 'classic' ? 'primary' : ''}" data-act="cityDrive" data-v="easy">🚗 Авто: как пешком</button><button class="btn ${pref.drive === 'classic' ? 'primary' : ''}" data-act="cityDrive" data-v="classic">🎡 Авто: руль</button><button class="btn" data-act="cityFs">⛶ Горизонтальный экран</button></div><p class="muted">Игра</p><div class="chips"><button class="btn" data-act="citySave">💾 Сохранить</button><button class="btn" data-act="cityTitle2">🆕 Новая игра / меню</button></div>`;
  }
  function titleScreen(confirmNew) {
    state = 'title';
    const sv = readSave(), ch = sv && sv.story ? (sv.story.done ? 'сюжет пройден' : 'глава ' + (Math.min(sv.story.ch, CHAPTERS.length - 1) + 1) + '/' + CHAPTERS.length) : '';
    const mins = sv ? Math.round((sv.played || 0) / 3600) : 0;
    let btns = '<button class="arcbtn" data-act="cityStart">📖 НАЧАТЬ ИСТОРИЮ</button>';
    if (sv) btns = `<button class="arcbtn" data-act="cityContinue">▶ ПРОДОЛЖИТЬ</button><p class="muted" style="margin:4px 0">${ch} · $${sv.money} · ${mins} мин</p>` + (confirmNew ? '<p style="color:#ff9fb0;margin:4px 0">Удалить сохранение и начать заново?</p><button class="arcbtn" data-act="cityNew" data-v="yes">ДА, НОВАЯ ИГРА</button><button class="arcbtn" data-act="cityTitle">ОТМЕНА</button>' : '<button class="arcbtn" data-act="cityNew">🆕 НОВАЯ ИГРА</button>');
    over.innerHTML = `<h3>СВОБОДНЫЙ<br>ГОРОД 5.0</h3><p>📖 Сюжет «Кольцо на закате»<br>Огромный мир · 3D · авто-сохранение<br>Вид от 1 лица: проводи пальцем — осмотрись</p>${btns}`;
    over.hidden = false;
  }
  function beginGame(fresh) {
    if (!mounted) return;
    if (fresh) wipeSave();
    reset(fresh); if (window.City3D) City3D.reset(); if (window.CityGL && CityGL.reset) CityGL.reset(); state = 'play'; over.hidden = true; K().beep(520, 0.07, 'square', 0.04, 780);
    if (fresh) { story.intro = -1; startChapter(); } else resumeStory();
    saveProgress();
  }
  function mount(el) {
    stop();
    el.innerHTML = `
      <div class="row head city-head"><button class="btn round" data-act="closeArcade" aria-label="Назад">‹</button><h2 class="grow">🌆 Свободный город</h2>
        <button class="btn round" data-act="cityFs" id="cityFsBtn" aria-label="Полный экран">⛶</button>
        <button class="btn round" data-act="arcMute" id="arcMute" aria-label="Звук">${K().store.mute ? '🔇' : '🔊'}</button></div>
      <div class="city-stage">
        <div class="arcwrap"><canvas id="cityc" width="${vw()}" height="${vh()}"></canvas><div class="arcover" id="cityOver" hidden></div><button class="fs-peek" id="cityFsPeek" aria-label="Показать меню">⋯</button></div>
        <div class="arcpad citypad" id="cityPad"></div>
      </div>
      <div class="arcopts" id="cityCtl"></div>
      <p class="muted city-help" style="margin:12px 4px">Вид переключается кнопкой 🎥 (или V): от 3 лица, от 1 лица или сверху. В 3D: джойстик вверх/вниз — вперёд/назад, влево/вправо — поворот (можно также водить пальцем по экрану, чтобы осмотреться). Нажми на мини-карту (или M) для большой карты с GPS. 📻 радио · 🔁 оружие · ⚡ нитро · 🔫 огонь · ✋ действие/угон. В полном экране кнопки вверху сами скрываются (тап по «⋯» вернёт их).</p>`;
    cv = el.querySelector('#cityc'); ctx = cv.getContext('2d'); resizeCv(); over = el.querySelector('#cityOver');
    cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', onCanvasTap);
    cv.addEventListener('pointermove', onLookMove);
    const endLook = () => { look = null; };
    cv.addEventListener('pointerup', endLook); cv.addEventListener('pointercancel', endLook); cv.addEventListener('pointerleave', endLook);
    const peek = el.querySelector('#cityFsPeek');
    if (peek) peek.addEventListener('pointerdown', e => { e.preventDefault(); revealFsControls(); });
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku); window.addEventListener('blur', release);
    document.addEventListener('fullscreenchange', onFsChange);
    reset(false); renderPad(); titleScreen(); mounted = true; last = 0; acc = 0; raf = requestAnimationFrame(loop);
  }
  function stop() {
    if (window.Music) Music.stop();
    if (fs) setFs(false);
    if (mounted && state !== 'title') saveProgress();
    if (!mounted) return; cancelAnimationFrame(raf); raf = 0; mounted = false; release();
    document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); window.removeEventListener('blur', release);
    document.removeEventListener('fullscreenchange', onFsChange);
  }
  return {
    mount, stop,
    start: () => beginGame(!readSave()),
    cont: () => beginGame(false),
    newGame: v => { if (readSave() && v !== 'yes') { titleScreen(true); return; } beginGame(true); },
    title: () => titleScreen(false),
    saveNow: () => { if (state === 'play') { saveProgress(true); } },
    menu: () => { if (state === 'play') { saveProgress(true); release(); titleScreen(false); } },
    next: () => nextDialog(),
    respawn: () => { if (state === 'dead') respawn(); },
    buy, closeShop,
    toggleFs: () => { if (mounted) setFs(!fs); },
    isFs: () => fs,
    exitFs: () => { if (mapOpen) { mapOpen = false; return true; } if (fs) { setFs(false); return true; } return false; },
    view: v => setView(v),
    gl: v => { pref.gl = v !== '0'; try { localStorage.setItem('nm-city', JSON.stringify(pref)); } catch (e) { /* ок */ } if (window.City3D) City3D.reset(); resizeCv(); renderOpts(); },
    res: v => { pref.res = v === 'auto' ? 'auto' : clamp(parseInt(v, 10) || 2, 1, 4); slowN = 0; fastN = 0; frameMs = 0; try { localStorage.setItem('nm-city', JSON.stringify(pref)); } catch (e) { /* ок */ } resizeCv(); renderOpts(); },
    ctl: v => { pref.ctl = v === 'dpad' ? 'dpad' : 'stick'; try { localStorage.setItem('nm-city', JSON.stringify(pref)); } catch (e) { /* ок */ } renderPad(); },
    drive: v => { pref.drive = v === 'classic' ? 'classic' : 'easy'; try { localStorage.setItem('nm-city', JSON.stringify(pref)); } catch (e) { /* ок */ } renderPad(); },
    debug: () => ({ quest, story, view, state, me, veh, traffic, cars, cops, ems, peds, animals, bullets, items, barrels, stats, wrecks, clock, wanted, money, mission, rampage, weather, houses, tune, world: W_, solidAt, slowAt, waterAt }),
    debugSet: o => { Object.assign(me, o.me || {}); if (o.me && veh) { veh.x = me.x; veh.y = me.y; } if (o.mission) { mission = null; startMission(o.mission); } if (o.event) { eventT = 1; mission = null; rampage = null; wanted = Math.min(wanted, 2); } if (o.heat) addHeat(o.heat); if (o.view) setView(o.view); if (o.veh !== undefined) veh = o.veh; if ('clock' in o) clock = o.clock; if ('money' in o) money = o.money; if ('wanted' in o) wanted = o.wanted; if (o.boom) stats.boom += o.boom; if (o.clearWanted) { wanted = 0; cops.length = 0; } if (o.giveCar) { veh = makeCar(me.x, me.y, 0, o.giveCar); } if (o.look) { lookY = o.look.y || 0; lookP = o.look.p || 0; } }
  };
})();
