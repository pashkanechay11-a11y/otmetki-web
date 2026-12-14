/* Свободный город: огромный открытый мир в стиле GTA (7×4 локации, 3 трассы).
   Города, аэропорт, военная база, автодром, торговый центр, мотели с заправками, парк любви, порт, пляжи, ферма, лес, снег и пустыня.
   Угон машин, 4 вида оружия, полиция и звёзды розыска, СТО (Pay'n'Spray), оружейка, кафе, заправки, миссии, нитро и полноэкранный режим. */
const City = (() => {
  const K = () => Arcade.kit;
  const T = 8;
  const TRAF_T = 5, HW_N = 9, ANI_T = 5;
  let cv, ctx, over, wrapEl, raf = 0, last = 0, acc = 0, mounted = false, tick = 0, state = 'title', fs = false;
  let W_, me, veh, traffic, cars, cops, peds, animals, bullets, items, barrels, fx, booms, wrecks, pops, stats, shake, spawnT, banner, zone, clock;
  let wanted = 0, wantedT = 0, copCd = 0, money = 100, mission = null, nitro = 100;
  const keys = { left: false, right: false, up: false, down: false, fire: false, boost: false, ax: 0, ay: 0 };
  let act = false, swap = false;
  let pref = { ctl: 'stick' };
  try { Object.assign(pref, JSON.parse(localStorage.getItem('nm-city')) || {}); } catch (e) { /* пусто */ }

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
    rpg: { name: 'РАКЕТНИЦА', short: 'РПГ', ammo: 4, cd: 42, spread: 0.02, pellets: 1, speed: 2.7, dmg: 4, rocket: true }
  };
  const ITEM_ICO = {
    pistol: ['..gg...', '.gggggg', '.gg....', '.gg....'],
    shotgun: ['gggggggg', 'gg..gg..', 'gg......'],
    smg: ['gggggggg', 'gggggg..', '.gg.gg..', '.gg.....'],
    rpg: ['ooyyoooo', 'oooooooo', '..oo....'],
    ammo: ['yyyyy', 'yoooy', 'yoooy', 'yyyyy'],
    armor: ['.bbbb.', 'bbbbbb', 'bbbbbb', '.bbbb.', '..bb..'],
    cash: ['cccccc', 'cggggc', 'cccccc']
  };
  const VEH_CLS = {
    normal: { max: 1.5, hp: 4 },
    sport: { max: 2.05, hp: 4 },
    armor: { max: 1.35, hp: 10 },
    cop: { max: 1.85, hp: 6 }
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const SHIRT = ['#4f8dff', '#ffb15c', '#8dff7a', '#c28bff', '#f2f2f2', '#ff6f91', '#5ad1c8'], HAIR = ['#2a1d12', '#6a3a1a', '#e8c547', '#1a1a1a', '#b03030'], PANTS = ['#2f3f6a', '#3a3a3a', '#5a4a30'];
  const pedPal = (c, h, p) => ({ h, s: '#f2c9a0', c, p });
  const COP_PAL = { h: '#1d2d5c', s: '#f2c9a0', c: '#2c54b8', p: '#182448' };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const vw = () => fs ? 320 : K().W;
  const vh = () => K().H;

  // ---- мир ----
  const solidAt = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); return tx < 0 || ty < 0 || tx >= W_.WT || ty >= W_.HT || W_.solid[ty * W_.WT + tx] === 1; };
  const slowAt = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); return tx >= 0 && ty >= 0 && tx < W_.WT && ty < W_.HT && W_.slow[ty * W_.WT + tx] === 1; };
  const blockedR = (x, y, r) => solidAt(x - r, y) || solidAt(x + r, y) || solidAt(x, y - r) || solidAt(x, y + r);

  // ---- время суток ----
  const TOD = [[0, [58, 69, 144]], [5, [74, 85, 158]], [6.5, [255, 201, 160]], [8, [255, 255, 255]], [17, [255, 255, 255]], [18.5, [255, 176, 128]], [20, [106, 98, 168]], [21.5, [58, 69, 144]], [24, [58, 69, 144]]];
  function todColor(h) {
    for (let i = 0; i < TOD.length - 1; i++) if (h <= TOD[i + 1][0]) { const a = TOD[i], b = TOD[i + 1], t = (h - a[0]) / (b[0] - a[0]); return a[1].map((v, k) => Math.round(v + (b[1][k] - v) * t)); }
    return TOD[TOD.length - 1][1];
  }
  const fmtClock = h => { const m = Math.floor(h * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };

  // ---- цвета особых машин ----
  let palCop = null, palArmor = null, palSports = null, burnt = null;
  function initCarPals() {
    palCop = K().carColors(['#1d2438', '#f2f4ff']);
    palArmor = K().carColors(['#4d5a42', '#35402d']);
    palSports = [K().carColors(['#ff2e63', '#ff7aa0']), K().carColors(['#00d2ff', '#80ecff']), K().carColors(['#ffd23f', '#fff099']), K().carColors(['#9d4edd', '#d0a3ff'])];
    burnt = K().carColors(['#2b2b33', '#444450']);
  }
  function makeCar(x, y, a, cls, pal) {
    cls = cls || 'normal';
    const def = VEH_CLS[cls] || VEH_CLS.normal;
    if (!pal) pal = cls === 'cop' ? palCop : cls === 'armor' ? palArmor : cls === 'sport' ? pick(palSports) : pick(K().TRAFFIC);
    return { x, y, a, v: 0, hp: def.hp, maxHp: def.hp, cls, pal, inv: 0 };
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
    const c0 = W_.cells[ci], c = K().makeTraffic(-9999, -9999); if (!c) return null;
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
    const t = W_.cells[ci], k = Math.floor(Math.random() * 5), p = rnd(20, 324), side = Math.random() < 0.5 ? 4 : 20, horiz = Math.random() < 0.5;
    const x = t.x + (horiz ? p : k * 64 + side), y = t.y + (horiz ? k * 64 + side : p);
    if (blockedR(x, y, 4)) return null;
    return makeCar(x, y, horiz ? (side === 4 ? Math.PI : 0) : (side === 4 ? -Math.PI / 2 : Math.PI / 2), Math.random() < 0.25 ? 'sport' : 'normal');
  }
  function addItem(kind, pos) { const s = pos || anySpot(40, me); items.push({ x: s.x, y: s.y, kind, t: Math.random() * 6 }); }

  function reset() {
    K().useLayout();
    initCarPals();
    W_ = World.build(K());
    const th = K().store.theme; clock = th === 'night' ? 22.5 : th === 'sunset' ? 18 : 9;
    me = { x: W_.start.x, y: W_.start.y, hp: 5, arm: 2, a: 0, wpn: 'pistol', invW: { pistol: 18, shotgun: 0, smg: 0, rpg: 0 }, cd: 0, inv: 0, ph: 0 };
    veh = null; traffic = []; cars = []; cops = []; peds = []; animals = []; bullets = []; items = []; fx = []; booms = []; wrecks = []; pops = [];
    barrels = W_.barrels.map(b => ({ x: b.x, y: b.y, kind: b.kind, hp: 1 }));
    shake = 0; spawnT = 0; banner = null; zone = ''; wanted = 0; wantedT = 0; copCd = 0; money = 100; mission = null; nitro = 100;
    stats = { boom: 0, ko: 0, mis: 0 };
    cars.push(makeCar(me.x + 14, me.y, 0, 'sport', K().PALS[K().store.car] || K().PALS[0]));
    W_.cells.forEach((c, i) => {
      const near_ = Math.hypot(c.x + 172 - me.x, c.y + 172 - me.y) < 250 ? me : null;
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
    keys.left = keys.right = keys.up = keys.down = keys.fire = keys.boost = false; keys.ax = keys.ay = 0; act = false; swap = false;
  }

  // ---- розыск и полиция ----
  function addHeat(n) {
    const prev = Math.floor(wanted);
    wanted = Math.min(5, wanted + n);
    wantedT = 720 + Math.floor(wanted) * 240;
    if (Math.floor(wanted) > prev) {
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
    const maxCops = Math.min(4, lvl + 1);
    if (cops.length < maxCops && copCd <= 0) { spawnCop(); copCd = Math.max(90, 240 - lvl * 30); }
    let seen = false;
    for (let i = cops.length - 1; i >= 0; i--) {
      const c = cops[i], dx = me.x - c.x, dy = me.y - c.y, d = Math.hypot(dx, dy);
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
        if (veh) { veh.hp -= 0.6; c.hp -= 0.6; c.v = -0.4; shake = Math.max(shake, 5); K().beep(120, 0.1, 'sawtooth', 0.04); }
        else if (me.inv <= 0) { hurt(1); c.v = -0.3; }
      }
      // полиция стреляет на 2+ звёздах или высаживает патрульного
      if (d < 85 && --c.cd <= 0) {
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
      if (--wantedT <= 0) { wanted = Math.max(0, wanted - 1); wantedT = 480; if (wanted === 0) pops.push({ x: me.x, y: me.y - 12, t: 50, s: 'РОЗЫСК СНЯТ' }); }
    } else wantedT = Math.min(wantedT + 2, 1200);
  }

  // ---- миссии GTA ----
  function startMission() {
    if (mission) { pops.push({ x: me.x, y: me.y - 10, t: 40, s: 'УЖЕ ЕСТЬ МИССИЯ' }); return; }
    const kind = pick(['deliver', 'race', 'steal', 'boom']);
    if (kind === 'deliver') {
      const dst = pick(W_.pois.filter(p => Math.hypot(p.x - me.x, p.y - me.y) > 420)) || W_.pois[0];
      mission = { kind, title: '📦 ДОСТАВКА', tx: dst.x, ty: dst.y, t: 55 * 60, reward: 150, desc: 'Доедь до ' + dst.label.slice(2) };
    } else if (kind === 'race') {
      const pts = [];
      let cx = me.x, cy = me.y;
      for (let i = 0; i < 4; i++) {
        const p = pick(W_.pois.filter(q => Math.hypot(q.x - cx, q.y - cy) > 260 && Math.hypot(q.x - cx, q.y - cy) < 820)) || pick(W_.pois);
        pts.push({ x: p.x, y: p.y }); cx = p.x; cy = p.y;
      }
      mission = { kind, title: '🏎️ ГОНКА (1/4)', pts, idx: 0, tx: pts[0].x, ty: pts[0].y, t: 90 * 60, reward: 220, desc: 'Пройди 4 чекпоинта' };
    } else if (kind === 'steal') {
      const dst = W_.pois.find(p => p.type === 'garage' && Math.hypot(p.x - me.x, p.y - me.y) > 380) || W_.pois[0];
      mission = { kind, title: '🚗 УГОН НА ЗАКАЗ', tx: dst.x, ty: dst.y, t: 65 * 60, reward: 180, desc: 'Пригони любую машину в СТО' };
    } else {
      const c = pick(W_.cells.filter(q => Math.hypot(q.x + 172 - me.x, q.y + 172 - me.y) > 320)) || W_.cells[0];
      const s1 = spot(c, 0), s2 = spot(c, 0);
      const b1 = { x: s1 ? s1.x : c.x + 120, y: s1 ? s1.y : c.y + 120, kind: 'barrel', hp: 1, target: true };
      const b2 = { x: s2 ? s2.x : c.x + 200, y: s2 ? s2.y : c.y + 200, kind: 'barrel', hp: 1, target: true };
      barrels.push(b1, b2);
      mission = { kind, title: '💥 ЗАЧИСТКА (0/2)', targets: [b1, b2], tx: b1.x, ty: b1.y, t: 80 * 60, reward: 240, desc: 'Взорви 2 цели в ' + c.name };
    }
    banner = { s: mission.title, t: 150 };
    K().beep(580, 0.09, 'square', 0.05, 880);
  }
  function stepMission() {
    if (!mission) return;
    if (--mission.t <= 0) {
      banner = { s: 'МИССИЯ ПРОВАЛЕНА', t: 130 };
      K().beep(160, 0.25, 'sawtooth', 0.05, 90);
      mission = null; return;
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
      if (mission.kind === 'race') {
        mission.idx++;
        K().beep(780, 0.07, 'square', 0.04, 1100);
        if (mission.idx >= mission.pts.length) { completeMission(); return; }
        mission.tx = mission.pts[mission.idx].x; mission.ty = mission.pts[mission.idx].y;
        mission.title = '🏎️ ГОНКА (' + (mission.idx + 1) + '/' + mission.pts.length + ')';
        pops.push({ x: me.x, y: me.y - 10, t: 40, s: 'ЧЕКПОИНТ!' });
      } else {
        completeMission();
      }
    }
  }
  function completeMission() {
    money += mission.reward; stats.mis++;
    banner = { s: 'МИССИЯ ПРОЙДЕНА +$' + mission.reward, t: 160 };
    pops.push({ x: me.x, y: me.y - 12, t: 60, s: '+$' + mission.reward });
    K().beep(660, 0.08, 'square', 0.05, 1320);
    mission = null;
  }

  // ---- точки взаимодействия (СТО, Оружейка, Кафе, Заправка, Миссия) ----
  function nearPoi() {
    let best = null, bd = 20;
    for (const p of W_.pois) {
      const d = Math.hypot(p.x - me.x, p.y - me.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  function interactPoi(p) {
    if (p.type === 'garage') {
      if (!veh) { pops.push({ x: me.x, y: me.y - 10, t: 45, s: 'ЗАЕДЬ НА МАШИНЕ' }); return; }
      const cost = wanted > 0 || veh.hp < veh.maxHp ? 50 : 20;
      if (money < cost) { pops.push({ x: me.x, y: me.y - 10, t: 45, s: 'НУЖНО $' + cost }); return; }
      money -= cost; veh.hp = veh.maxHp; veh.pal = pick(palSports.concat(K().TRAFFIC));
      wanted = 0; cops.length = 0; nitro = 100;
      puff(veh.x, veh.y, 16, ['#fff', '#8dff7a', '#5ab8ff'], 1.4, 24);
      banner = { s: '🔧 ПОЧИНЕНО · РОЗЫСК СНЯТ', t: 120 };
      K().beep(520, 0.09, 'square', 0.05, 1040);
    } else if (p.type === 'cafe') {
      if (me.hp >= 5) { pops.push({ x: me.x, y: me.y - 10, t: 40, s: 'ЗДОРОВЬЕ ПОЛНОЕ' }); return; }
      if (money < 25) { pops.push({ x: me.x, y: me.y - 10, t: 40, s: 'НУЖНО $25' }); return; }
      money -= 25; me.hp = 5;
      pops.push({ x: me.x, y: me.y - 10, t: 45, s: '🍔 +ЗДОРОВЬЕ' });
      K().beep(640, 0.08, 'square', 0.05, 960);
    } else if (p.type === 'gas') {
      if (money < 20) { pops.push({ x: me.x, y: me.y - 10, t: 40, s: 'НУЖНО $20' }); return; }
      money -= 20; nitro = 100; if (veh) veh.hp = Math.min(veh.maxHp, veh.hp + 2);
      pops.push({ x: me.x, y: me.y - 10, t: 45, s: '⛽ НИТРО 100%' });
      K().beep(600, 0.08, 'square', 0.04, 900);
    } else if (p.type === 'mission') {
      startMission();
    } else if (p.type === 'shop') {
      openShop();
    }
  }
  function openShop() {
    state = 'shop'; release();
    const row = (id, name, price) => `<button class="arcbtn shopbtn" data-act="cityBuy" data-v="${id}" ${money < price ? 'disabled' : ''}>${name} · $${price}</button>`;
    over.innerHTML = `<div class="cityshop"><h3>🔫 ОРУЖЕЙКА</h3><p class="best">Баланс: $${money}</p><div class="shopgrid">${row('pistol', 'Пистолет', 40)}${row('shotgun', 'Дробовик', 90)}${row('smg', 'Автомат', 120)}${row('rpg', 'Ракетница', 200)}${row('armor', '🛡 Броня', 60)}${row('ammo', '📦 Патроны', 30)}</div><button class="arcbtn" data-act="cityCloseShop">ВЫЙТИ</button></div>`;
    over.hidden = false;
  }
  function buy(id) {
    const prices = { pistol: 40, shotgun: 90, smg: 120, rpg: 200, armor: 60, ammo: 30 };
    const pr = prices[id]; if (!pr || money < pr) return;
    money -= pr;
    if (id === 'armor') { me.arm = 5; }
    else if (id === 'ammo') {
      WPN_ORDER.forEach(w => { if (me.invW[w] > 0 || me.wpn === w) me.invW[w] += Math.ceil(GUNS[w].ammo * 0.7); });
      if (!me.wpn) { me.wpn = 'pistol'; me.invW.pistol += 15; }
    } else {
      me.invW[id] = (me.invW[id] || 0) + GUNS[id].ammo; me.wpn = id;
    }
    K().beep(880, 0.08, 'square', 0.05, 1320);
    openShop();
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
    if (p.cop) { money += 35; addHeat(1); } else { addHeat(0.5); if (Math.random() < 0.7) addItem('cash', { x: p.x, y: p.y }); }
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
    for (const p of peds) if (Math.hypot(p.x - x, p.y - y) < 28) koPed(p);
    for (const a of animals) if (Math.hypot(a.x - x, a.y - y) < 28) hurtAnimal(a, 3);
    for (const c of traffic) if (Math.hypot(c.x - x, c.y - y) < 28) c.hp -= 3;
    for (const c of cars) if (Math.hypot(c.x - x, c.y - y) < 28) c.hp -= 3;
    for (const c of cops) if (Math.hypot(c.x - x, c.y - y) < 28) c.hp -= 3;
    for (const b of barrels) if (b.hp > 0 && Math.hypot(b.x - x, b.y - y) < 30) b.hp = 0;
    if (Math.hypot(me.x - x, me.y - y) < 26 && me.inv <= 0) hurt(2);
    if (veh && Math.hypot(veh.x - x, veh.y - y) < 26) veh.hp -= 2;
    scare(x, y, 95, 220);
  }
  function hurt(n) {
    if (me.inv > 0) return;
    me.inv = 65; shake = Math.max(shake, 6); K().beep(160, 0.15, 'sawtooth', 0.05, 70);
    if (me.arm > 0) { const abs = Math.min(me.arm, n); me.arm -= abs; n -= abs; }
    if (n > 0) me.hp -= n;
    if (me.hp <= 0) die();
  }
  function die() {
    state = 'dead'; keys.fire = false; wanted = 0; cops.length = 0; mission = null;
    const fine = Math.min(money, 50); money -= fine;
    over.innerHTML = `<h3>ПОТРАЧЕНО!</h3><p>Вас отвезли в больницу (-$${fine}).<br>Розыск снят</p><p class="best">Взрывов: ${stats.boom} · Нокаутов: ${stats.ko} · Миссий: ${stats.mis}</p><button class="arcbtn" data-act="cityRespawn">ДАЛЬШЕ</button>`;
    over.hidden = false;
  }
  function respawn() { me.x = W_.start.x; me.y = W_.start.y; me.hp = 5; me.arm = 1; me.inv = 90; veh = null; state = 'play'; over.hidden = true; }
  function sweepCars() {
    for (let i = traffic.length - 1; i >= 0; i--) if (traffic[i].hp <= 0) { const c = traffic.splice(i, 1)[0]; stats.boom++; money += 30; addHeat(1); pops.push({ x: c.x, y: c.y - 8, t: 40, s: 'БУМ +$30' }); explode(c.x, c.y); }
    for (let i = cars.length - 1; i >= 0; i--) if (cars[i].hp <= 0) { const c = cars.splice(i, 1)[0]; stats.boom++; money += 30; addHeat(1); pops.push({ x: c.x, y: c.y - 8, t: 40, s: 'БУМ +$30' }); explode(c.x, c.y); }
    for (let i = cops.length - 1; i >= 0; i--) if (cops[i].hp <= 0) { const c = cops.splice(i, 1)[0]; stats.boom++; money += 60; addHeat(1); pops.push({ x: c.x, y: c.y - 8, t: 40, s: 'КОП +$60' }); explode(c.x, c.y); }
    for (let i = barrels.length - 1; i >= 0; i--) if (barrels[i].hp <= 0) { const b = barrels.splice(i, 1)[0]; stats.boom++; addHeat(0.5); pops.push({ x: b.x, y: b.y - 8, t: 36, s: 'БАБАХ!' }); explode(b.x, b.y); }
    if (veh && veh.hp <= 0) { const v = veh; veh = null; me.x = v.x; me.y = v.y; stats.boom++; explode(v.x, v.y); hurt(2); }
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
    const w = me.wpn, ammo = w ? me.invW[w] : 0;
    if (!w || me.cd > 0 || ammo <= 0) {
      if (w && ammo <= 0 && me.cd <= 0) { K().beep(120, 0.03, 'square', 0.03); me.cd = 20; }
      return;
    }
    const g = GUNS[w], baseA = veh ? veh.a : me.a, ox = veh ? veh.x : me.x, oy = veh ? veh.y : me.y;
    for (let k = 0; k < g.pellets; k++) {
      const a = baseA + rnd(-g.spread, g.spread);
      bullets.push({ x: ox + Math.cos(a) * 7, y: oy + Math.sin(a) * 7, vx: Math.cos(a) * g.speed, vy: Math.sin(a) * g.speed, life: g.rocket ? 65 : 46, dmg: g.dmg, rocket: !!g.rocket });
    }
    me.invW[w]--; me.cd = g.cd;
    K().beep(w === 'rpg' ? 140 : w === 'shotgun' ? 210 : w === 'smg' ? 420 : 320, w === 'rpg' ? 0.14 : 0.05, w === 'rpg' ? 'sawtooth' : 'square', 0.04, 110);
    scare(ox, oy, 75, 150);
    if (me.invW[w] <= 0) {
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
        if (solidAt(b.x, b.y)) { dead = true; puff(b.x, b.y, 3, ['#ffe45c', '#fff'], 0.8, 8); break; }
        if (b.cop) {
          if (veh && Math.hypot(veh.x - b.x, veh.y - b.y) < 6) { veh.hp -= 0.4; dead = true; puff(b.x, b.y, 3, ['#ffe45c', '#ff8a3a'], 0.8, 8); break; }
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
      if (dead) {
        if (b.rocket) explode(b.x, b.y);
        bullets.splice(i, 1);
      }
    }
  }

  // ---- движение ----
  function moveFoot() {
    const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + keys.ax, dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0) + keys.ay, l = Math.hypot(dx, dy);
    if (l < 0.12) { me.ph = 0; return; }
    const sprint = keys.boost ? 1.32 : 1;
    const sp = 0.78 * sprint * Math.min(1, l), nx = me.x + dx / l * sp, ny = me.y + dy / l * sp;
    if (!blockedR(nx, me.y, 2.5)) me.x = nx;
    if (!blockedR(me.x, ny, 2.5)) me.y = ny;
    me.a = Math.atan2(dy, dx); me.ph += 0.2 * sprint;
  }
  function moveVeh() {
    const v = veh, steer = clamp((keys.right ? 1 : 0) - (keys.left ? 1 : 0) + keys.ax, -1, 1), gas = keys.up || keys.ay < -0.3, brake = keys.down || keys.ay > 0.3;
    const cls = VEH_CLS[v.cls] || VEH_CLS.normal;
    const sl = slowAt(v.x, v.y) ? 0.6 : 1;
    const boosting = keys.boost && nitro > 1 && gas;
    if (boosting) {
      nitro = Math.max(0, nitro - 0.8);
      if (tick % 2 === 0) puff(v.x - Math.cos(v.a) * 6, v.y - Math.sin(v.a) * 6, 1, ['#00e5ff', '#ffd23f', '#ff6f91'], 0.6, 10);
    } else if (nitro < 100) nitro = Math.min(100, nitro + 0.12);
    const max = cls.max * sl * (boosting ? 1.4 : 1);
    if (gas) v.v += boosting ? 0.1 : 0.055; else if (brake) v.v -= 0.08; else v.v *= 0.97;
    v.v = clamp(v.v * 0.995, -0.75, max); if (Math.abs(v.v) < 0.01) v.v = 0;
    v.a += steer * 0.052 * clamp(v.v / 0.9, -1, 1);
    const nx = v.x + Math.cos(v.a) * v.v, ny = v.y + Math.sin(v.a) * v.v; let hit = false;
    if (!blockedR(nx, v.y, 3)) v.x = nx; else hit = true;
    if (!blockedR(v.x, ny, 3)) v.y = ny; else hit = true;
    if (hit) { if (Math.abs(v.v) > 0.85) { K().beep(110, 0.08, 'sawtooth', 0.04); shake = Math.max(shake, 4); if (Math.abs(v.v) > 1.2) v.hp -= 0.4; } v.v *= 0.55; }
    me.x = v.x; me.y = v.y;
    for (const br of barrels) if (br.hp > 0 && Math.hypot(br.x - v.x, br.y - v.y) < 8 && Math.abs(v.v) > 0.5) br.hp = 0;
    for (const c of traffic) if (Math.hypot(c.x - v.x, c.y - v.y) < 8) {
      if (c.stun <= 0) { c.stun = 40; if (Math.abs(v.v) > 0.7) { c.hp -= 1; v.hp -= 0.8; shake = 7; K().beep(100, 0.12, 'sawtooth', 0.05, 60); } v.v = -v.v * 0.4 - 0.2; }
    }
    for (const c of cars) if (Math.hypot(c.x - v.x, c.y - v.y) < 8 && Math.abs(v.v) > 0.5) { c.hp -= 1; c.v = v.v * 0.6; c.a += rnd(-0.2, 0.2); v.hp -= 0.4; v.v *= 0.4; shake = 5; }
    for (const c of cops) if (Math.hypot(c.x - v.x, c.y - v.y) < 8 && Math.abs(v.v) > 0.7) { c.hp -= 1.2; v.hp -= 0.5; c.v = -0.3; v.v *= 0.5; shake = 6; }
    if (Math.abs(v.v) > 0.5) {
      for (const p of peds) if (p.st !== 'down' && Math.hypot(p.x - v.x, p.y - v.y) < 6) koPed(p, true);
      for (const a of animals) if (a.st !== 'down' && Math.hypot(a.x - v.x, a.y - v.y) < AN[a.k].r + 3) { hurtAnimal(a, AN[a.k].aggr ? 2 : 3, true); if (AN[a.k].aggr) v.hp -= 0.5; }
    }
  }
  function enterExit() {
    const p = nearPoi();
    if (p) { interactPoi(p); return; }
    if (veh) {
      const v = veh;
      for (const sgn of [1, -1]) {
        const x = v.x + Math.cos(v.a + Math.PI / 2) * 9 * sgn, y = v.y + Math.sin(v.a + Math.PI / 2) * 9 * sgn;
        if (!blockedR(x, y, 2.5)) { me.x = x; me.y = y; cars.push(v); veh = null; return; }
      }
      me.x = v.x; me.y = v.y; cars.push(v); veh = null; return;
    }
    let best = null, bd = 16, from = '';
    cars.forEach((c, i) => { const d = Math.hypot(c.x - me.x, c.y - me.y); if (d < bd) { bd = d; best = i; from = 'cars'; } });
    traffic.forEach((c, i) => { const d = Math.hypot(c.x - me.x, c.y - me.y); if (d < bd) { bd = d; best = i; from = 'traffic'; } });
    cops.forEach((c, i) => { const d = Math.hypot(c.x - me.x, c.y - me.y); if (d < bd) { bd = d; best = i; from = 'cops'; } });
    if (best === null) return;
    if (from === 'cars') veh = cars.splice(best, 1)[0];
    else if (from === 'cops') {
      const c = cops.splice(best, 1)[0];
      veh = makeCar(c.x, c.y, c.a, c.cls, c.pal); veh.hp = c.hp;
      addHeat(1); pops.push({ x: c.x, y: c.y - 8, t: 45, s: 'УГНАЛ КОПА!' });
    } else {
      const c = traffic.splice(best, 1)[0];
      veh = makeCar(c.x, c.y, c.d * Math.PI / 2, c.cls || 'normal', c.col); veh.v = 0.4; veh.hp = c.hp;
      const px = c.x + Math.cos(veh.a + 1.57) * 8, py = c.y + Math.sin(veh.a + 1.57) * 8;
      if (!blockedR(px, py, 2)) { const p = makePed(px, py, -1, false); p.flee = 240; peds.push(p); }
      addHeat(1); pops.push({ x: c.x, y: c.y - 8, t: 40, s: 'УГНАЛИ!' });
    }
    me.x = veh.x; me.y = veh.y; K().beep(520, 0.06, 'square', 0.04, 780);
  }

  const near = e => Math.abs(e.x - me.x) < 340 && Math.abs(e.y - me.y) < 260;
  function stepPeds() {
    const DX = K().DX, DY = K().DY;
    for (let i = peds.length - 1; i >= 0; i--) {
      const p = peds[i];
      if (p.st === 'down') { if (--p.dn <= 0) peds.splice(i, 1); continue; }
      if (!near(p)) continue;
      if (p.cop) {
        if (wanted < 1) { peds.splice(i, 1); continue; }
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
    tick++;
    clock = (clock + 1 / 900) % 24;
    if (state !== 'play') { stepFx(); return; }
    if (me.cd > 0) me.cd--; if (me.inv > 0) me.inv--;
    if (act) { act = false; enterExit(); }
    if (swap) { swap = false; cycleWeapon(); }
    if (state !== 'play') return;
    if (veh) moveVeh(); else moveFoot();
    if (keys.fire && me.wpn) shoot();
    for (const c of cars) { if (Math.abs(c.v) > 0.02) { const nx = c.x + Math.cos(c.a) * c.v, ny = c.y + Math.sin(c.a) * c.v; if (!blockedR(nx, ny, 3)) { c.x = nx; c.y = ny; } c.v *= 0.9; } else c.v = 0; }
    for (const c of traffic) { if (!near(c)) continue; if (c.hw) stepHwCar(c); else stepTownCar(c); if (!veh && me.inv <= 0 && Math.hypot(c.x - me.x, c.y - me.y) < 7) { hurt(1); c.stun = 40; } }
    stepCops(); stepPeds(); stepAnimals(); stepBullets(); stepMission();
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (Math.hypot(it.x - me.x, it.y - me.y) < 9) {
        if (it.kind === 'heart') { if (me.hp >= 5) continue; me.hp = Math.min(5, me.hp + 1); pops.push({ x: it.x, y: it.y - 6, t: 30, s: '+♥' }); }
        else if (it.kind === 'armor') { if (me.arm >= 5) continue; me.arm = Math.min(5, me.arm + 2); pops.push({ x: it.x, y: it.y - 6, t: 30, s: '+🛡' }); }
        else if (it.kind === 'cash') { const g = 25 + Math.floor(Math.random() * 25); money += g; pops.push({ x: it.x, y: it.y - 6, t: 30, s: '+$' + g }); }
        else if (it.kind === 'ammo') { if (!me.wpn) continue; me.invW[me.wpn] += Math.ceil(GUNS[me.wpn].ammo * 0.6); pops.push({ x: it.x, y: it.y - 6, t: 30, s: '+ПАТРОНЫ' }); }
        else { me.invW[it.kind] = (me.invW[it.kind] || 0) + GUNS[it.kind].ammo; me.wpn = it.kind; pops.push({ x: it.x, y: it.y - 6, t: 40, s: GUNS[it.kind].name }); }
        K().beep(880, 0.08, 'square', 0.04, 1320); items.splice(i, 1);
        if (it.kind !== 'cash') addItem(it.kind);
      }
    }
    sweepCars();
    if (++spawnT >= 60) { spawnT = 0; topUp(); }
    const z = W_.zoneOf(me.x, me.y); if (z !== zone) { zone = z; if (z) banner = { s: z, t: 130 }; }
    if (banner && --banner.t <= 0) banner = null;
    for (const c of traffic.concat(cars, cops)) if (c.hp <= 1 && tick % 7 === 0 && near(c)) puff(c.x, c.y, 1, ['#444', '#666', '#888'], 0.4, 26);
    if (veh && veh.hp <= 1 && tick % 7 === 0) puff(veh.x, veh.y, 1, ['#444', '#666', '#888'], 0.4, 26);
    stepFx();
  }
  function topUp() {
    W_.cells.forEach((c, i) => {
      if (Math.hypot(c.x + 172 - me.x, c.y + 172 - me.y) > 560) return;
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
  const POI_COL = { garage: '#5ab8ff', shop: '#ffd23f', cafe: '#8dff7a', gas: '#ff8a3a', mission: '#ff4f9a' };
  const POI_SYM = { garage: 'S', shop: 'G', cafe: '+', gas: 'F', mission: '!' };
  function draw() {
    const W = vw(), H = vh();
    const camX = Math.round(clamp(me.x - W / 2, 0, W_.WPX - W)), camY = Math.round(clamp(me.y - (H - 12) / 2 - 6, 0, W_.HPX - H));
    const sx = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0, sy = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0;
    const vis = (x, y) => x - camX > -26 && x - camX < W + 26 && y - camY > -26 && y - camY < H + 26;
    ctx.save(); ctx.translate(sx, sy);
    ctx.drawImage(W_.canvas, camX, camY, W, H, 0, 0, W, H);
    // точки взаимодействия (маркеры GTA)
    const pulse = 5 + Math.sin(tick / 7) * 1.5;
    for (const p of W_.pois) if (vis(p.x, p.y)) {
      const px = Math.round(p.x - camX), py = Math.round(p.y - camY), col = POI_COL[p.type] || '#fff';
      ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(px, py, pulse, 0, 6.29); ctx.stroke();
      ctx.fillStyle = 'rgba(10,8,30,.7)'; ctx.fillRect(px - 3, py - 4, 7, 8);
      ctx.fillStyle = col; ctx.font = 'bold 7px monospace'; ctx.textBaseline = 'top'; ctx.fillText(POI_SYM[p.type], px - 2, py - 3);
    }
    // маркер активной миссии на земле
    if (mission && vis(mission.tx, mission.ty)) {
      const mx = Math.round(mission.tx - camX), my = Math.round(mission.ty - camY);
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mx, my, 8 + Math.sin(tick / 5) * 2, 0, 6.29); ctx.stroke();
    }
    // бочки и бензоколонки
    for (const b of barrels) if (vis(b.x, b.y)) {
      const bx = Math.round(b.x - camX), by = Math.round(b.y - camY);
      if (b.kind === 'pump') {
        ctx.fillStyle = '#e8453a'; ctx.fillRect(bx - 3, by - 4, 6, 8);
        ctx.fillStyle = '#fff'; ctx.fillRect(bx - 2, by - 3, 4, 3);
      } else {
        ctx.fillStyle = b.target ? '#ffd23f' : '#e83a3a'; ctx.fillRect(bx - 2, by - 3, 5, 6);
        ctx.fillStyle = '#222'; ctx.fillRect(bx - 2, by - 1, 5, 1); ctx.fillRect(bx - 2, by + 1, 5, 1);
      }
    }
    for (const w of wrecks) if (vis(w.x, w.y)) { sprite(K().CAR, burnt, w.x - camX, w.y - camY, w.a); if (tick % 6 < 3) { ctx.fillStyle = '#ff8a3a'; ctx.fillRect(Math.round(w.x - camX + (w.a * 7 % 3)), Math.round(w.y - camY - 2), 2, 2); } }
    for (const it of items) if (vis(it.x, it.y)) {
      const bob = Math.round(Math.sin(tick / 8 + it.t) * 1.5), x = Math.round(it.x - camX - 3), y = Math.round(it.y - camY - 3 + bob);
      if (it.kind === 'heart') flat(K().HEART, { x: '#ff4f6d' }, x, y);
      else { ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(x - 1, y - 1, 9, 6); flat(ITEM_ICO[it.kind], { g: '#e8e8f0', y: '#ffd23f', o: '#c28a2a', b: '#4fc3ff', c: '#2fa86a' }, x, y); }
    }
    for (const c of cars) if (vis(c.x, c.y)) sprite(K().CAR, c.pal, c.x - camX, c.y - camY, c.a);
    for (const c of traffic) if (vis(c.x, c.y)) sprite(K().CAR, c.col, c.x - camX, c.y - camY, c.d * Math.PI / 2);
    for (const c of cops) if (vis(c.x, c.y)) { sprite(K().CAR, c.pal, c.x - camX, c.y - camY, c.a); drawSiren(c.x - camX, c.y - camY); }
    for (const p of peds) if (vis(p.x, p.y)) drawPed(p, camX, camY);
    for (const a of animals) if (vis(a.x, a.y)) drawAnimal(a, camX, camY);
    if (veh) {
      sprite(K().CAR, veh.pal, veh.x - camX, veh.y - camY, veh.a);
      if (veh.cls === 'cop') drawSiren(veh.x - camX, veh.y - camY);
    } else if (!(me.inv > 0 && (tick >> 2) % 2)) {
      const pal = { h: '#3a2418', s: '#f2c9a0', c: '#ff4f9a', p: '#2f3f6a' }, x = Math.round(me.x - camX - 2), y = Math.round(me.y - camY - 4);
      flat(PED, pal, x, y); flat(LEG[Math.floor(me.ph) % 2], pal, x, y + 6);
      if (me.wpn && me.invW[me.wpn] > 0) { ctx.fillStyle = me.wpn === 'rpg' ? '#ffd23f' : '#dcdcea'; for (let i = 3; i < 7; i++) ctx.fillRect(Math.round(me.x - camX + Math.cos(me.a) * i), Math.round(me.y - camY - 1 + Math.sin(me.a) * i), 1, 1); }
    }
    if (veh && me.wpn && me.invW[me.wpn] > 0) { ctx.fillStyle = '#ffe45c'; ctx.fillRect(Math.round(veh.x - camX + Math.cos(veh.a) * 9), Math.round(veh.y - camY + Math.sin(veh.a) * 9), 1, 1); }
    for (const b of bullets) { ctx.fillStyle = b.cop ? '#ff5a5a' : b.rocket ? '#ff8a3a' : '#fff6a0'; ctx.fillRect(Math.round(b.x - camX), Math.round(b.y - camY), b.rocket ? 3 : 2, b.rocket ? 3 : 2); }
    for (const f of fx) { ctx.globalAlpha = Math.max(0, f.life / f.max); ctx.fillStyle = f.col; ctx.fillRect(Math.round(f.x - camX), Math.round(f.y - camY), 2, 2); }
    ctx.globalAlpha = 1;
    for (const b of booms) {
      const r = Math.round(4 + b.t * 0.75), col = b.t < 6 ? '#ffffff' : b.t < 14 ? '#ffd23f' : b.t < 20 ? '#ff8a3a' : '#774433';
      K().disc(ctx, Math.round(b.x - camX), Math.round(b.y - camY), r, col);
      if (b.t < 16) K().disc(ctx, Math.round(b.x - camX), Math.round(b.y - camY), Math.max(1, r - 4), '#ff4f2a');
    }
    ctx.restore();

    // день и ночь: затемнение и огни
    const rgb = todColor(clock), dark = 1 - (rgb[0] + rgb[1] + rgb[2]) / 765;
    if (dark > 0.01) {
      ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgb(' + rgb.join(',') + ')'; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
      const a = clamp((dark - 0.12) / 0.45, 0, 1);
      if (a > 0.02) {
        ctx.globalCompositeOperation = 'lighter';
        for (const L of W_.lights) if (vis(L.x, L.y)) glow(Math.round(L.x - camX), Math.round(L.y - camY), L.r, L.c, 0.5 * a);
        for (const c of traffic) if (vis(c.x, c.y)) cone(c.x - camX, c.y - camY, c.d * Math.PI / 2, 26, 9, 0.35 * a);
        for (const c of cops) if (vis(c.x, c.y)) { cone(c.x - camX, c.y - camY, c.a, 34, 11, 0.45 * a); glow(Math.round(c.x - camX), Math.round(c.y - camY), 16, (tick >> 2) % 2 ? '#ff3355' : '#3399ff', 0.55); }
        for (const c of cars) if (Math.abs(c.v) > 0.2 && vis(c.x, c.y)) cone(c.x - camX, c.y - camY, c.a, 26, 9, 0.35 * a);
        if (veh) cone(veh.x - camX, veh.y - camY, veh.a, 42, 14, 0.55 * a); else glow(Math.round(me.x - camX), Math.round(me.y - camY), 26, '#fff0c0', 0.35 * a);
        for (const w of wrecks) if (vis(w.x, w.y)) glow(Math.round(w.x - camX), Math.round(w.y - camY), 18, '#ff8a3a', 0.4 * a);
        for (const b of booms) glow(Math.round(b.x - camX), Math.round(b.y - camY), 40, '#ffb060', 0.6);
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    // стрелка к цели активной миссии
    if (mission) {
      const dx = mission.tx - me.x, dy = mission.ty - me.y;
      if (Math.hypot(dx, dy) > 40) {
        const a = Math.atan2(dy, dx), ax = Math.round(W / 2 + Math.cos(a) * Math.min(W * 0.38, 76)), ay = Math.round(H / 2 + Math.sin(a) * Math.min(H * 0.36, 56));
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath(); ctx.moveTo(ax + Math.cos(a) * 6, ay + Math.sin(a) * 6);
        ctx.lineTo(ax + Math.cos(a + 2.4) * 5, ay + Math.sin(a + 2.4) * 5);
        ctx.lineTo(ax + Math.cos(a - 2.4) * 5, ay + Math.sin(a - 2.4) * 5); ctx.fill();
      }
    }

    // HUD
    ctx.font = 'bold 8px monospace'; ctx.textBaseline = 'top';
    for (const p of pops) { ctx.fillStyle = '#ffe45c'; ctx.fillText(p.s, Math.round(p.x - camX) - 6, Math.round(p.y - camY - (40 - p.t) / 3)); }
    ctx.fillStyle = 'rgba(10,8,30,.82)'; ctx.fillRect(0, 0, W, 12);
    for (let i = 0; i < 5; i++) flat(K().HEART, { x: i < me.hp ? '#ff4f6d' : '#4a3a55' }, 2 + i * 7, 2);
    // броня (тонкая голубая полоса под сердцами)
    if (me.arm > 0) { ctx.fillStyle = '#4fc3ff'; ctx.fillRect(2, 9, me.arm * 7, 2); }
    // оружие и патроны
    const curAmmo = me.wpn ? (me.invW[me.wpn] || 0) : 0;
    ctx.fillStyle = '#ffe45c'; ctx.fillText(me.wpn ? GUNS[me.wpn].short + ' ' + curAmmo : 'КУЛАКИ', 40, 2);
    // деньги
    ctx.fillStyle = '#6dff8f'; ctx.fillText('$' + money, 86, 2);
    // звёзды розыска справа вверху
    const stars = Math.floor(wanted);
    if (stars > 0) {
      const flash = (tick >> 3) % 2;
      ctx.fillStyle = flash ? '#ffd23f' : '#ff5577';
      ctx.fillText('★'.repeat(stars) + '☆'.repeat(5 - stars), W - 46, 2);
    } else {
      ctx.fillStyle = '#9fb0ff'; ctx.fillText('БУМ ' + stats.boom, W - 44, 2);
    }
    // нитро-бар в машине
    if (veh) {
      ctx.fillStyle = 'rgba(10,8,30,.7)'; ctx.fillRect(2, 14, 38, 4);
      ctx.fillStyle = '#00e5ff'; ctx.fillRect(3, 15, Math.round(36 * nitro / 100), 2);
    }
    // плашка миссии
    if (mission) {
      const sec = Math.ceil(mission.t / 60);
      const txt = mission.title + ' · ' + sec + 'с';
      ctx.fillStyle = 'rgba(10,8,30,.8)'; ctx.fillRect(2, veh ? 20 : 14, txt.length * 5 + 8, 10);
      ctx.fillStyle = '#ffd23f'; ctx.fillText(txt, 5, veh ? 21 : 15);
    }
    if (banner) { const al = Math.min(1, banner.t / 20); ctx.globalAlpha = al; ctx.fillStyle = 'rgba(10,8,30,.84)'; const w = banner.s.length * 5 + 10; ctx.fillRect(Math.round(W / 2 - w / 2), 14, w, 11); ctx.fillStyle = '#fff'; ctx.fillText(banner.s, Math.round(W / 2 - w / 2) + 5, 16); ctx.globalAlpha = 1; }

    // мини-карта
    const mw = 84, mh = 56, mx = W - mw - 3, my = H - mh - 3;
    ctx.globalAlpha = 0.88; ctx.fillStyle = '#0d0b1f'; ctx.fillRect(mx - 1, my - 1, mw + 2, mh + 2); ctx.drawImage(W_.mini, mx, my); ctx.globalAlpha = 1;
    // точки СТО и оружеек на мини-карте
    for (const p of W_.pois) {
      if (p.type === 'garage' || p.type === 'shop') {
        ctx.fillStyle = POI_COL[p.type];
        ctx.fillRect(Math.round(mx + p.x / W_.WPX * mw), Math.round(my + p.y / W_.HPX * mh), 2, 2);
      }
    }
    // полиция на мини-карте
    for (const c of cops) {
      ctx.fillStyle = (tick >> 2) % 2 ? '#ff3355' : '#3399ff';
      ctx.fillRect(Math.round(mx + c.x / W_.WPX * mw), Math.round(my + c.y / W_.HPX * mh), 2, 2);
    }
    // цель миссии на мини-карте
    if (mission && (tick >> 2) % 2) {
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(Math.round(mx + mission.tx / W_.WPX * mw) - 1, Math.round(my + mission.ty / W_.HPX * mh) - 1, 3, 3);
    }
    // игрок на мини-карте
    if ((tick >> 3) % 2) { ctx.fillStyle = '#ff4f9a'; ctx.fillRect(Math.round(mx + me.x / W_.WPX * mw) - 1, Math.round(my + me.y / W_.HPX * mh) - 1, 3, 3); }
    const night = clock >= 20 || clock < 5.5;
    ctx.fillStyle = 'rgba(10,8,30,.78)'; ctx.fillRect(mx - 1, my - 11, 40, 10);
    K().disc(ctx, mx + 4, my - 6, 2, night ? '#dfe6ff' : '#ffd23f'); ctx.fillStyle = '#fff'; ctx.fillText(fmtClock(clock), mx + 9, my - 10);

    // подсказка действия внизу слева
    const np = nearPoi();
    if (np) {
      const txt = '✋ ' + np.label;
      ctx.fillStyle = 'rgba(10,8,30,.86)'; ctx.fillRect(2, H - 14, txt.length * 5 + 10, 11);
      ctx.fillStyle = '#ffd23f'; ctx.fillText(txt, 5, H - 12);
    } else if (!veh) {
      const nearCar = cars.concat(traffic, cops).some(c => Math.hypot(c.x - me.x, c.y - me.y) < 16);
      if (nearCar) { ctx.fillStyle = 'rgba(10,8,30,.82)'; ctx.fillRect(2, H - 14, 92, 11); ctx.fillStyle = '#fff'; ctx.fillText('✋ СЕСТЬ В МАШИНУ', 5, H - 12); }
    }
  }
  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (document.hidden) { last = ts; return; }
    acc += Math.min(100, ts - (last || ts)); last = ts;
    for (let n = 0; acc >= 16.67 && n < 6; n++) { stepAll(); acc -= 16.67; }
    draw();
  }

  // ---- полноэкранный горизонтальный режим ----
  function setFs(on) {
    on = !!on;
    if (fs === on) return;
    fs = on;
    document.body.classList.toggle('city-fs', fs);
    if (cv) { cv.width = vw(); cv.height = vh(); ctx.imageSmoothingEnabled = false; }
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

  // ---- ввод ----
  const KEYMAP = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down', ' ': 'fire', f: 'fire', Shift: 'boost' };
  const onKey = down => e => {
    if (e.key === 'Escape' && down) { if (state === 'shop') { closeShop(); e.preventDefault(); return; } if (fs) { setFs(false); e.preventDefault(); return; } }
    if ((e.key === 'e' || e.key === 'Enter') && down) { if (state === 'play') act = true; else if (state === 'shop') closeShop(); e.preventDefault(); return; }
    if ((e.key === 'q' || e.key === 'Q') && down && state === 'play') { swap = true; e.preventDefault(); return; }
    if (down && state === 'play' && ['1', '2', '3', '4'].includes(e.key)) {
      const w = WPN_ORDER[+e.key - 1]; if (me.invW[w] > 0) { me.wpn = w; pops.push({ x: me.x, y: me.y - 10, t: 36, s: GUNS[w].name }); }
      return;
    }
    const k = KEYMAP[e.key]; if (!k) return; keys[k] = down; e.preventDefault();
  };
  const kd = onKey(true), ku = onKey(false);
  function release() { Object.keys(keys).forEach(k => keys[k] = typeof keys[k] === 'number' ? 0 : false); document.querySelectorAll('.citypad [data-hold], .citypad .stick').forEach(b => b.classList.remove('hold')); }
  function renderPad() {
    const box = document.getElementById('cityPad'); if (!box) return;
    release();
    const left = pref.ctl === 'dpad'
      ? '<div class="dpad cdpad"><button class="u" data-hold="up" aria-label="Вверх / газ">▲</button><button class="l" data-hold="left" aria-label="Влево">◀</button><button class="r" data-hold="right" aria-label="Вправо">▶</button><button class="d" data-hold="down" aria-label="Вниз / тормоз">▼</button></div>'
      : Pad.stickHtml;
    box.innerHTML = left + '<div class="acts gta-acts"><div class="acts-row"><button class="sub" data-swap="1" aria-label="Сменить оружие">🔁</button><button class="sub" data-hold="boost" aria-label="Нитро / бег">⚡</button></div><div class="acts-row"><button data-hold="fire" aria-label="Огонь">🔫</button><button data-tap="1" aria-label="Действие / сесть">✋</button></div></div>';
    if (pref.ctl !== 'dpad') Pad.stick(box.querySelector('.stick'), (x, y) => { keys.ax = x; keys.ay = y; });
    Pad.hold(box, keys);
    box.querySelectorAll('[data-tap]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); if (state === 'play') act = true; }));
    box.querySelectorAll('[data-swap]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); if (state === 'play') swap = true; }));
    const o = document.getElementById('cityCtl');
    if (o) o.innerHTML = `<p class="muted">Управление</p><div class="chips"><button class="btn ${pref.ctl !== 'dpad' ? 'primary' : ''}" data-act="cityCtl" data-v="stick">🕹 Джойстик</button><button class="btn ${pref.ctl === 'dpad' ? 'primary' : ''}" data-act="cityCtl" data-v="dpad">⬛ Кнопки</button><button class="btn" data-act="cityFs">⛶ Горизонтальный экран</button></div>`;
  }
  function titleScreen() {
    state = 'title';
    over.innerHTML = `<h3>СВОБОДНЫЙ<br>ГОРОД 2.0</h3><p>28 локаций: города, аэропорт,<br>военная база, автодром, ТЦ, мотели.<br>Полиция ★, миссии, СТО, оружейка,<br>нитро и 4 вида оружия!</p><button class="arcbtn" data-act="cityStart">ИГРАТЬ</button>`;
    over.hidden = false;
  }
  function mount(el) {
    stop();
    wrapEl = el;
    el.innerHTML = `
      <div class="row head city-head"><button class="btn round" data-act="closeArcade" aria-label="Назад">‹</button><h2 class="grow">🌆 Свободный город</h2>
        <button class="btn round" data-act="cityFs" id="cityFsBtn" aria-label="Полный экран">⛶</button>
        <button class="btn round" data-act="arcMute" id="arcMute" aria-label="Звук">${K().store.mute ? '🔇' : '🔊'}</button></div>
      <div class="city-stage">
        <div class="arcwrap"><canvas id="cityc" width="${vw()}" height="${vh()}"></canvas><div class="arcover" id="cityOver" hidden></div></div>
        <div class="arcpad citypad" id="cityPad"></div>
      </div>
      <div class="arcopts" id="cityCtl"></div>
      <p class="muted city-help" style="margin:12px 4px">🔫 стрельба · ✋ сесть в машину или войти в СТО / Оружейку / Кафе / Миссию · 🔁 смена оружия · ⚡ нитро в машине (или бег пешком) · ⛶ полноэкранный горизонтальный режим. На ПК: WASD/стрелки, Пробел — огонь, E — действие, Q — оружие, Shift — нитро.</p>`;
    cv = el.querySelector('#cityc'); ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; over = el.querySelector('#cityOver');
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku); window.addEventListener('blur', release);
    document.addEventListener('fullscreenchange', onFsChange);
    reset(); renderPad(); titleScreen(); mounted = true; last = 0; acc = 0; raf = requestAnimationFrame(loop);
  }
  function stop() {
    if (fs) setFs(false);
    if (!mounted) return; cancelAnimationFrame(raf); raf = 0; mounted = false; release();
    document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); window.removeEventListener('blur', release);
    document.removeEventListener('fullscreenchange', onFsChange);
  }
  return {
    mount, stop,
    start: () => { if (!mounted) return; reset(); state = 'play'; over.hidden = true; K().beep(520, 0.07, 'square', 0.04, 780); },
    respawn: () => { if (state === 'dead') respawn(); },
    buy, closeShop,
    toggleFs: () => { if (mounted) setFs(!fs); },
    isFs: () => fs,
    exitFs: () => { if (fs) { setFs(false); return true; } return false; },
    ctl: v => { pref.ctl = v === 'dpad' ? 'dpad' : 'stick'; try { localStorage.setItem('nm-city', JSON.stringify(pref)); } catch (e) { /* пусто */ } renderPad(); },
    debug: () => ({ state, me, veh, traffic, cars, cops, peds, animals, bullets, items, barrels, stats, wrecks, clock, wanted, money, mission, world: W_, solidAt, slowAt }),
    debugSet: o => { Object.assign(me, o.me || {}); if ('clock' in o) clock = o.clock; if ('money' in o) money = o.money; if ('wanted' in o) wanted = o.wanted; }
  };
})();
