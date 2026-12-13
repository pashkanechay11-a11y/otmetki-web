/* Свободный город: режим Love Drive с открытым миром. Ходите пешком, угоняйте любую машину,
   находите оружие и стреляйте. Всё мультяшное: прохожих «нокаутируют» (звёздочки), машины взрываются от нескольких попаданий.
   Использует карту и трафик из Arcade (Arcade.kit). */
const City = (() => {
  const K = () => Arcade.kit;
  const PED_N = 14, TRAF_N = 9;
  let cv, ctx, over, raf = 0, last = 0, acc = 0, mounted = false, tick = 0, state = 'title';
  let me, veh, traffic, cars, peds, bullets, items, fx, booms, wrecks, pops, stats, shake, map, spawnT;
  const keys = { left: false, right: false, up: false, down: false, fire: false };
  let act = false;

  const PED = ['.hhh.', '.sss.', 'ccccc', 'scccs', '.ccc.', '.ppp.'];
  const LEG = [['.p.p.'], ['..pp.']];
  const LYING = ['hsccppp', 'hsccppp'];
  const GUNS = { pistol: { name: 'ПИСТОЛЕТ', ammo: 15, cd: 16, spread: 0.03 }, smg: { name: 'АВТОМАТ', ammo: 40, cd: 5, spread: 0.1 } };
  const ITEM_ICO = { pistol: ['..gg...', '.gggggg', '.gg....', '.gg....'], smg: ['gggggggg', 'gggggg..', '.gg.gg..', '.gg.....'], ammo: ['yyyyy', 'yoooy', 'yoooy', 'yyyyy'] };
  const WRECK = null;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const SHIRT = ['#4f8dff', '#ffb15c', '#8dff7a', '#c28bff', '#f2f2f2', '#ff6f91', '#5ad1c8'], HAIR = ['#2a1d12', '#6a3a1a', '#e8c547', '#1a1a1a', '#b03030'], PANTS = ['#2f3f6a', '#3a3a3a', '#5a4a30'];
  const pedPal = (c, h, p) => ({ h, s: '#f2c9a0', c, p });

  function solidAt(x, y) { return K().solid(x, y); }
  const blockedR = (x, y, r) => solidAt(x - r, y) || solidAt(x + r, y) || solidAt(x, y - r) || solidAt(x, y + r);

  function freeSpot(minD, from) {
    const PX = K().PX;
    for (let n = 0; n < 80; n++) {
      const x = rnd(10, PX - 10), y = rnd(10, PX - 10);
      if (blockedR(x, y, 3)) continue;
      if (from && Math.hypot(x - from.x, y - from.y) < minD) continue;
      return { x, y };
    }
    return { x: 140, y: 140 };
  }
  function newPed(from) {
    const s = freeSpot(from ? 70 : 0, from), a = Math.floor(Math.random() * 4);
    return { x: s.x, y: s.y, d: a, t: rnd(40, 160), sp: rnd(0.22, 0.34), flee: 0, st: 'walk', dn: 0, pal: pedPal(pick(SHIRT), pick(HAIR), pick(PANTS)), ph: Math.random() * 6 };
  }
  function parkedCar() {
    const k = Math.floor(Math.random() * 5), p = rnd(20, K().PX - 20), side = Math.random() < 0.5 ? 4 : 20, horiz = Math.random() < 0.5;
    const x = horiz ? p : k * 64 + side, y = horiz ? k * 64 + side : p;
    if (blockedR(x, y, 4)) return null;
    const base = pick(K().TRAFFIC);
    return { x, y, a: horiz ? (side === 4 ? Math.PI : 0) : (side === 4 ? -Math.PI / 2 : Math.PI / 2), v: 0, hp: 4, pal: base, inv: 0 };
  }
  function addItem(kind) { const s = freeSpot(40, me); items.push({ x: s.x, y: s.y, kind, t: Math.random() * 6 }); }
  function reset() {
    K().useLayout(); map = K().getMap(K().store.theme);
    me = { x: 140, y: 140, hp: 5, a: 0, wpn: null, ammo: 0, cd: 0, inv: 0, ph: 0 };
    veh = null; traffic = []; cars = []; peds = []; bullets = []; items = []; fx = []; booms = []; wrecks = []; pops = []; shake = 0; spawnT = 0;
    stats = { boom: 0, ko: 0 };
    cars.push({ x: 152, y: 140, a: 0, v: 0, hp: 4, pal: K().PALS[K().store.car] || K().PALS[0], inv: 0 });
    for (let i = 0; i < 5; i++) { const c = parkedCar(); if (c) cars.push(c); }
    for (let i = 0; i < TRAF_N; i++) { const c = K().makeTraffic(me.x, me.y); if (c) { c.hp = 4; traffic.push(c); } }
    for (let i = 0; i < PED_N; i++) peds.push(newPed(me));
    ['pistol', 'pistol', 'pistol', 'smg', 'smg', 'ammo', 'ammo', 'ammo'].forEach(addItem);
    for (let i = 0; i < 4; i++) addItem('heart');
    keys.left = keys.right = keys.up = keys.down = keys.fire = false; act = false;
  }

  // ---- эффекты ----
  const puff = (x, y, n, cols, sp, life) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = rnd(0.2, sp); fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(life * 0.6, life), max: life, col: pick(cols) }); } };
  function scare(x, y, r, secs) { for (const p of peds) if (p.st === 'walk' && Math.hypot(p.x - x, p.y - y) < r) { p.flee = secs; const dx = p.x - x, dy = p.y - y; p.d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3); } }
  function koPed(p, byCar) {
    if (p.st === 'down') return;
    p.st = 'down'; p.dn = 90; stats.ko++; pops.push({ x: p.x, y: p.y - 6, t: 36, s: 'НОК' });
    K().beep(byCar ? 150 : 260, 0.1, 'square', 0.04, 90); scare(p.x, p.y, 60, 160);
  }
  function explode(x, y, owner) {
    booms.push({ x, y, t: 0 }); shake = 11; stats.boom += owner === 'me' ? 0 : 0;
    puff(x, y, 22, ['#ffd23f', '#ff8a3a', '#ff4f2a', '#555'], 2.2, 40);
    K().beep(90, 0.5, 'sawtooth', 0.09, 30);
    wrecks.push({ x, y, a: Math.random() * 6.28, t: 700 });
    for (const p of peds) if (Math.hypot(p.x - x, p.y - y) < 26) koPed(p);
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
  function respawn() {
    me.x = 140; me.y = 140; me.hp = 5; me.wpn = null; me.ammo = 0; me.inv = 90; veh = null; state = 'play'; over.hidden = true;
  }
  // проверка разрушенных машин (после цепных взрывов)
  function sweepCars() {
    for (let i = traffic.length - 1; i >= 0; i--) if (traffic[i].hp <= 0) { const c = traffic.splice(i, 1)[0]; stats.boom++; pops.push({ x: c.x, y: c.y - 8, t: 40, s: 'БУМ!' }); explode(c.x, c.y); }
    for (let i = cars.length - 1; i >= 0; i--) if (cars[i].hp <= 0) { const c = cars.splice(i, 1)[0]; stats.boom++; pops.push({ x: c.x, y: c.y - 8, t: 40, s: 'БУМ!' }); explode(c.x, c.y); }
    if (veh && veh.hp <= 0) {
      const v = veh; veh = null; me.x = v.x; me.y = v.y; stats.boom++; explode(v.x, v.y); hurt(2);
    }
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
    const v = veh, steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), slow = K().grass(v.x, v.y) ? 0.55 : 1, max = 1.5 * slow;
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
    if (Math.abs(v.v) > 0.5) for (const p of peds) if (p.st !== 'down' && Math.hypot(p.x - v.x, p.y - v.y) < 6) koPed(p, true);
  }
  function enterExit() {
    if (veh) {
      const v = veh;
      for (const [ox, oy] of [[0, 9], [0, -9], [9, 0], [-9, 0]]) {
        const rot = [Math.cos(v.a + Math.PI / 2) * 9, Math.sin(v.a + Math.PI / 2) * 9];
        const x = v.x + (ox ? rot[0] * Math.sign(ox) : 0) + (oy ? rot[0] * Math.sign(oy) : 0), y = v.y + (oy ? rot[1] * Math.sign(oy) : 0) + (ox ? rot[1] * Math.sign(ox) : 0);
        if (!blockedR(x, y, 2.5)) { me.x = x; me.y = y; cars.push(v); veh = null; return; }
      }
      me.x = v.x; me.y = v.y; cars.push(v); veh = null; return;
    }
    let best = null, bd = 15, from = '';
    cars.forEach((c, i) => { const d = Math.hypot(c.x - me.x, c.y - me.y); if (d < bd) { bd = d; best = i; from = 'cars'; } });
    traffic.forEach((c, i) => { const d = Math.hypot(c.x - me.x, c.y - me.y); if (d < bd) { bd = d; best = i; from = 'traffic'; } });
    if (best === null) return;
    if (from === 'cars') { veh = cars.splice(best, 1)[0]; }
    else {
      const c = traffic.splice(best, 1)[0];
      veh = { x: c.x, y: c.y, a: c.d * Math.PI / 2, v: 0.4, hp: c.hp, pal: c.col, inv: 0 };
      const p = newPed(); p.x = c.x + Math.cos(veh.a + 1.57) * 8; p.y = c.y + Math.sin(veh.a + 1.57) * 8; p.flee = 240; p.d = Math.floor(Math.random() * 4);
      if (!blockedR(p.x, p.y, 2)) peds.push(p);
      pops.push({ x: c.x, y: c.y - 8, t: 40, s: 'УГНАЛИ!' });
    }
    me.x = veh.x; me.y = veh.y; K().beep(520, 0.06, 'square', 0.04, 780);
  }
  function stepPeds() {
    const DX = K().DX, DY = K().DY;
    for (let i = peds.length - 1; i >= 0; i--) {
      const p = peds[i];
      if (p.st === 'down') { if (--p.dn <= 0) peds.splice(i, 1); continue; }
      if (p.flee > 0) p.flee--;
      const sp = p.flee > 0 ? 0.62 : p.sp;
      let nx = p.x + DX[p.d] * sp, ny = p.y + DY[p.d] * sp;
      if (blockedR(nx, ny, 2) || --p.t <= 0) {
        if (blockedR(nx, ny, 2)) { p.d = (p.d + (Math.random() < 0.5 ? 1 : 3)) % 4; } else if (Math.random() < 0.4) p.d = (p.d + (Math.random() < 0.5 ? 1 : 3)) % 4;
        p.t = rnd(40, 160); nx = p.x; ny = p.y;
      }
      p.x = nx; p.y = ny; p.ph += sp * 0.5;
      if (p.flee <= 0 && Math.hypot(p.x - me.x, p.y - me.y) > 230) peds.splice(i, 1);
    }
    for (const c of traffic) {
      if (Math.hypot(c.x - me.x, c.y - me.y) < 7 && !veh && me.inv <= 0) { hurt(1); c.stun = 40; }
    }
  }
  function stepAll() {
    tick++;
    if (state !== 'play') { stepFx(); return; }
    if (me.cd > 0) me.cd--; if (me.inv > 0) me.inv--;
    if (act) { act = false; enterExit(); }
    if (veh) moveVeh(); else moveFoot();
    if (keys.fire && me.wpn) shoot();
    for (const c of cars) { if (Math.abs(c.v) > 0.02) { const nx = c.x + Math.cos(c.a) * c.v, ny = c.y + Math.sin(c.a) * c.v; if (!blockedR(nx, ny, 3)) { c.x = nx; c.y = ny; } c.v *= 0.9; } else c.v = 0; }
    traffic.forEach(c => K().stepTraffic(c, traffic));
    stepPeds(); stepBullets();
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
    if (++spawnT >= 90) {
      spawnT = 0;
      if (peds.length < PED_N) peds.push(newPed(me));
      if (traffic.length < TRAF_N) { const c = K().makeTraffic(me.x, me.y); if (c) { c.hp = 4; traffic.push(c); } }
    }
    for (const c of traffic.concat(cars)) if (c.hp <= 1 && tick % 7 === 0) puff(c.x, c.y, 1, ['#444', '#666', '#888'], 0.4, 26);
    if (veh && veh.hp <= 1 && tick % 7 === 0) puff(veh.x, veh.y, 1, ['#444', '#666', '#888'], 0.4, 26);
    stepFx();
  }
  function stepFx() {
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.x += f.vx; f.y += f.vy; f.vx *= 0.96; f.vy *= 0.96 - 0.01; if (--f.life <= 0) fx.splice(i, 1); }
    for (let i = booms.length - 1; i >= 0; i--) if (++booms[i].t > 26) booms.splice(i, 1);
    for (let i = wrecks.length - 1; i >= 0; i--) if (--wrecks[i].t <= 0) wrecks.splice(i, 1);
    pops.forEach(p => p.t--); pops = pops.filter(p => p.t > 0);
    if (shake > 0) shake -= 0.5;
  }

  // ---- рисование ----
  function flat(rows, pal, x0, y0) { for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) { const ch = rows[r][c]; if (ch !== '.') { ctx.fillStyle = pal[ch]; ctx.fillRect(x0 + c, y0 + r, 1, 1); } } }
  function sprite(rows, pal, cx, cy, ang) {
    const w = rows[0].length, h = rows.length, th = ang + Math.PI / 2, cs = Math.cos(th), sn = Math.sin(th), R = Math.ceil(Math.hypot(w, h) / 2);
    for (let iy = -R; iy <= R; iy++) for (let ix = -R; ix <= R; ix++) {
      const u = ix * cs + iy * sn, v = -ix * sn + iy * cs, col = Math.floor(u + w / 2), row = Math.floor(v + h / 2);
      if (col < 0 || row < 0 || col >= w || row >= h) continue;
      const ch = rows[row][col]; if (ch === '.') continue;
      ctx.fillStyle = pal[ch]; ctx.fillRect(Math.round(cx) + ix, Math.round(cy) + iy, 1, 1);
    }
  }
  const BURNT = () => K().carColors(['#2b2b33', '#444450']);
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
  function draw() {
    const W = K().W, H = K().H, PX = K().PX, clamp = K().clamp;
    const camX = Math.round(clamp(me.x - W / 2, 0, PX - W)), camY = Math.round(clamp(me.y - (H - 12) / 2 - 6, 0, PX - H));
    const sx = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0, sy = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0;
    burnt = burnt || BURNT();
    ctx.save(); ctx.translate(sx, sy);
    ctx.drawImage(map, -camX, -camY);
    for (const w of wrecks) { sprite(K().CAR, burnt, w.x - camX, w.y - camY, w.a); if (tick % 6 < 3) { ctx.fillStyle = '#ff8a3a'; ctx.fillRect(Math.round(w.x - camX + (w.a * 7 % 3)), Math.round(w.y - camY - 2), 2, 2); } }
    for (const it of items) {
      const bob = Math.round(Math.sin(tick / 8 + it.t) * 1.5), x = Math.round(it.x - camX - 3), y = Math.round(it.y - camY - 3 + bob);
      if (it.kind === 'heart') flat(K().HEART, { x: '#ff4f6d' }, x, y);
      else { ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x - 1, y - 1, 9, 6); flat(ITEM_ICO[it.kind], { g: '#e8e8f0', y: '#ffd23f', o: '#c28a2a' }, x, y); }
    }
    for (const c of cars) sprite(K().CAR, c.pal, c.x - camX, c.y - camY, c.a);
    for (const c of traffic) sprite(K().CAR, c.col, c.x - camX, c.y - camY, c.d * Math.PI / 2);
    for (const p of peds) drawPed(p, camX, camY);
    if (veh) sprite(K().CAR, veh.pal, veh.x - camX, veh.y - camY, veh.a);
    else if (!(me.inv > 0 && (tick >> 2) % 2)) {
      const me_ = { pal: { h: '#3a2418', s: '#f2c9a0', c: '#ff4f9a', p: '#2f3f6a' }, ph: me.ph };
      const x = Math.round(me.x - camX - 2), y = Math.round(me.y - camY - 4);
      flat(PED, me_.pal, x, y); flat(LEG[Math.floor(me.ph) % 2], me_.pal, x, y + 6);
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
    ctx.fillStyle = '#9fb0ff'; ctx.fillText('💥' === '' ? '' : 'БУМ ' + stats.boom + ' НОК ' + stats.ko, 102, 2);
    if (!veh) {
      const near = cars.concat(traffic).some(c => Math.hypot(c.x - me.x, c.y - me.y) < 15);
      if (near) { ctx.fillStyle = 'rgba(10,8,30,.8)'; ctx.fillRect(40, H - 14, 80, 11); ctx.fillStyle = '#fff'; ctx.fillText('✋ СЕСТЬ В МАШИНУ', 43, H - 12); }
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
    over.innerHTML = `<h3>СВОБОДНЫЙ<br>ГОРОД</h3><p>Ходите пешком, угоняйте машины,<br>ищите 🔫 и стреляйте.<br>Машины взрываются, прохожие<br>просто падают в нокаут</p><button class="arcbtn" data-act="cityStart">ИГРАТЬ</button>`;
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
      <p class="muted" style="margin:12px 4px">Пешком стрелки двигают вас по сторонам, в машине — газ, тормоз и руль. 🔫 стреляет (сначала найдите оружие на карте), ✋ садится в ближайшую машину (даже чужую) и выходит. Сердечки лечат. На компьютере: стрелки или WASD, пробел — огонь, E — сесть/выйти.</p>`;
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
    debug: () => ({ state, me, veh, traffic, cars, peds, bullets, items, stats, wrecks }),
    debugSet: o => { Object.assign(me, o.me || {}); if (o.pedsAt) peds.push(Object.assign(newPed(), o.pedsAt)); }
  };
})();
