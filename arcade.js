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
  const blockPark = (bx, by) => hs(bx + 7, by + 3) < 0.25;
  const isTree = (tx, ty) => hs(tx, ty) < 0.2;
  function solidAt(x, y) {
    const tx = Math.floor(x / T), ty = Math.floor(y / T);
    if (tx < 0 || ty < 0 || tx >= MAP || ty >= MAP) return true;
    if (isRoad(tx, ty)) return false;
    const bx = Math.floor(tx / 8), by = Math.floor(ty / 8);
    return blockPark(bx, by) ? isTree(tx, ty) : true;
  }
  const grassAt = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); return tx >= 0 && ty >= 0 && tx < MAP && ty < MAP && !isRoad(tx, ty); };
  const ROOF = ['#d6506f', '#5b86e0', '#e3a43f', '#7a64d8', '#3fa78f', '#c86a3c'];
  let mapCanvas = null;
  function buildMap() {
    const c = document.createElement('canvas'); c.width = c.height = PX;
    const g = c.getContext('2d');
    g.fillStyle = '#34344a'; g.fillRect(0, 0, PX, PX);                    // асфальт
    for (let k = 0; k < BLOCKS; k++) {                                     // разметка
      const o = k * 64 + 12;
      g.fillStyle = '#e8c547';
      for (let p = 0; p < PX; p += 8) {
        if (!isRoad(Math.floor(o / T), Math.floor(p / T)) || (p % 64) < 24) continue;
        g.fillRect(o - 1, p, 1, 4);
        g.fillRect(p, o - 1, 4, 1);
      }
    }
    for (let by = 0; by < BLOCKS; by++) for (let bx = 0; bx < BLOCKS; bx++) {
      const x0 = bx * 64 + 24, y0 = by * 64 + 24;
      if (blockPark(bx, by)) {
        g.fillStyle = '#3d8c4a'; g.fillRect(x0, y0, 40, 40);
        for (let i = 0; i < 40; i += 4) for (let j = 0; j < 40; j += 4) if (hs(i + x0, j + y0) < 0.2) { g.fillStyle = '#4aa05a'; g.fillRect(x0 + i, y0 + j, 2, 2); }
        for (let ty = y0 / T; ty < y0 / T + 5; ty++) for (let tx = x0 / T; tx < x0 / T + 5; tx++) if (isTree(tx, ty)) {
          g.fillStyle = '#1f5a2e'; g.fillRect(tx * T + 1, ty * T + 1, 6, 6);
          g.fillStyle = '#2f7d41'; g.fillRect(tx * T + 2, ty * T + 1, 3, 3);
          g.fillStyle = '#5a3a22'; g.fillRect(tx * T + 3, ty * T + 6, 2, 2);
        }
      } else {
        g.fillStyle = '#9a9ab2'; g.fillRect(x0, y0, 40, 40);                // тротуар
        g.fillStyle = '#85859c'; g.fillRect(x0, y0 + 39, 40, 1); g.fillRect(x0 + 39, y0, 1, 40);
        const col = ROOF[Math.floor(hs(bx, by) * ROOF.length)];
        g.fillStyle = '#20202e'; g.fillRect(x0 + 6, y0 + 8, 30, 30);      // тень
        g.fillStyle = col; g.fillRect(x0 + 4, y0 + 4, 30, 30);
        g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x0 + 4, y0 + 4, 30, 2); g.fillRect(x0 + 4, y0 + 4, 2, 30);
        g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x0 + 4, y0 + 32, 30, 2); g.fillRect(x0 + 32, y0 + 4, 2, 30);
        g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x0 + 10, y0 + 10, 8, 6); g.fillRect(x0 + 22, y0 + 20, 8, 8);
      }
    }
    return c;
  }

  // ---- спрайты (смотрят вверх), буквы — цвета ----
  const CAR = ['.YppY.', 'DpppPD', 'DWWWWD', 'pWWWWp', 'PPPPPP', 'PPPPPP', 'pWWWWp', 'DPPPPD', 'DPPPPD', '.RppR.'];
  const HEART = ['.xx.xx.', 'xxxxxxx', 'xxxxxxx', '.xxxxx.', '..xxx..', '...x...'];
  const GIFT = ['..x.x..', '.xx.xx.', 'rrrrrrr', 'rrrwrrr', 'rrrwrrr', 'rrrwrrr', 'rrrrrrr'];
  const carColors = body => ({ P: body[0], p: body[1], D: '#15151f', W: '#8fd0ff', Y: '#fff3a0', R: '#ff3b3b' });
  const PLAYER = carColors(['#ff4f9a', '#ff8cc0']);
  const TRAFFIC = [['#4f8dff', '#8cb4ff'], ['#ffb15c', '#ffd199'], ['#8dff7a', '#c1ffb5'], ['#c28bff', '#dcbcff'], ['#f2f2f2', '#ffffff']].map(carColors);

  let cv, ctx, wrap, over, raf = 0, last = 0, acc = 0, mounted = false;
  const keys = { left: false, right: false, gas: false, brake: false };
  let store = { best: 0, mute: false };
  try { Object.assign(store, JSON.parse(localStorage.getItem(STORE)) || {}); } catch (e) { /* пусто */ }
  const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(store)); } catch (e) { /* пусто */ } };

  // ---- состояние игры ----
  let state = 'title', car, traffic = [], pickups = [], score = 0, time = 60, shake = 0, tick = 0, camX = 0, camY = 0, pop = [];
  let players = 1, turn = 0, scores = [0, 0];

  function resetCar() { car = { x: 140, y: 140, a: 0, v: 0, inv: 0 }; }
  const roadSpot = () => {
    const horiz = Math.random() < 0.5, k = Math.floor(Math.random() * BLOCKS), off = 5 + Math.random() * 14, p = 6 + Math.random() * (PX - 12);
    return horiz ? { x: p, y: k * 64 + off } : { x: k * 64 + off, y: p };
  };
  function newTraffic() {
    for (let n = 0; n < 40; n++) {
      const d = Math.floor(Math.random() * 4), k = Math.floor(Math.random() * BLOCKS), p = 8 + Math.random() * (PX - 16);
      const lanePos = d === 0 ? k * 64 + 18 : d === 2 ? k * 64 + 6 : d === 1 ? k * 64 + 6 : k * 64 + 18;
      const horiz = d % 2 === 0, c = { d, sp: 0.45 + Math.random() * 0.35, col: TRAFFIC[Math.floor(Math.random() * TRAFFIC.length)], stun: 0, pass: '' };
      c.x = horiz ? p : lanePos; c.y = horiz ? lanePos : p; c.lx = c.x; c.ly = c.y;
      if (Math.hypot(c.x - car.x, c.y - car.y) > 60) return c;
    }
    return null;
  }
  function spawnPickup() {
    for (let n = 0; n < 30; n++) {
      const s = roadSpot();
      if (Math.hypot(s.x - car.x, s.y - car.y) > 50 && !solidAt(s.x, s.y)) { pickups.push({ x: s.x, y: s.y, gift: Math.random() < 0.16, t: Math.random() * 6 }); return; }
    }
  }
  function startRun() {
    resetCar(); traffic = []; pickups = []; pop = []; score = 0; time = 60; shake = 0;
    for (let i = 0; i < 7; i++) { const c = newTraffic(); if (c) traffic.push(c); }
    for (let i = 0; i < 5; i++) spawnPickup();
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
    const steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const slow = grassAt(car.x, car.y) ? 0.55 : 1, max = 1.5 * slow;
    if (keys.gas) car.v += 0.05; else if (keys.brake) car.v -= 0.07; else car.v *= 0.97;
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
  const can = (d, k, j) => d === 0 ? k < BLOCKS - 1 : d === 2 ? k > 0 : d === 1 ? j < BLOCKS - 1 : j > 0;
  function stepTraffic(c) {
    if (c.stun > 0) { c.stun--; return; }
    const fx = DX[c.d], fy = DY[c.d];
    for (const o of traffic) {
      if (o === c) continue;
      const dx = o.x - c.x, dy = o.y - c.y, ahead = dx * fx + dy * fy, side = Math.abs(dx * fy - dy * fx);
      if (ahead > 0 && ahead < 11 && side < 6) return;
    }
    const horiz = c.d % 2 === 0, p0 = horiz ? c.x : c.y;
    c.x += fx * c.sp; c.y += fy * c.sp;
    if (horiz) c.y += clamp(c.ly - c.y, -0.4, 0.4); else c.x += clamp(c.lx - c.x, -0.4, 0.4);
    const p1 = horiz ? c.x : c.y, idx = Math.round((p1 - 12) / 64);
    if (idx < 0 || idx >= BLOCKS) return;
    const centre = idx * 64 + 12;
    if (!((p0 - centre) * (p1 - centre) <= 0 && p0 !== p1)) return;
    const k = horiz ? idx : Math.round((c.x - 12) / 64), j = horiz ? Math.round((c.y - 12) / 64) : idx, key = k + ',' + j;
    if (key === c.pass) return;
    c.pass = key;
    const opts = [[c.d, 0.55], [(c.d + 3) % 4, 0.225], [(c.d + 1) % 4, 0.225]].filter(o => can(o[0], k, j));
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
    traffic.forEach(stepTraffic);
    if (state !== 'play') return;
    stepCar();
    time -= 1 / 60;
    for (const c of traffic) {
      if (car.inv <= 0 && c.stun <= 0 && Math.hypot(c.x - car.x, c.y - car.y) < 7) {
        time = Math.max(0, time - 3); car.inv = 70; c.stun = 50; car.v = -car.v * 0.4 - 0.3; shake = 8;
        pop.push({ x: car.x, y: car.y - 8, t: 40, s: '-3' }); beep(90, 0.18, 'sawtooth', 0.06, 50);
      }
    }
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      if (Math.hypot(p.x - car.x, p.y - car.y) < 8) {
        const add = p.gift ? 3 : 1;
        score += add; time = Math.min(99, time + (p.gift ? 5 : 2));
        pop.push({ x: p.x, y: p.y - 6, t: 36, s: '+' + add });
        pickups.splice(i, 1); spawnPickup(); beep(p.gift ? 660 : 880, 0.08, 'square', 0.04, p.gift ? 1320 : 1320);
        if (score % 5 === 0 && traffic.length < 12) { const c = newTraffic(); if (c) traffic.push(c); }
      }
    }
    pop.forEach(p => p.t--); pop = pop.filter(p => p.t > 0);
    if (shake > 0) shake -= 0.5;
    if (time <= 0) finish();
  }

  // ---- конец раунда ----
  function finish() {
    state = 'over'; car.v = 0;
    const s = score, newBest = s > store.best;
    if (newBest) { store.best = s; persist(); }
    beep(440, 0.4, 'square', 0.05, 110);
    if (players === 1) {
      showOver(`<h3>ВРЕМЯ!</h3><p>Очки: <b>${s}</b></p><p>${newBest ? '🏆 Новый рекорд!' : 'Рекорд: ' + store.best}</p>
        <button class="arcbtn" data-act="arcStart">ЕЩЁ РАЗ</button>`);
    } else if (turn === 0) {
      scores[0] = s; turn = 1;
      showOver(`<h3>ИГРОК 1: ${s}</h3><p>Передайте телефон партнёру</p><button class="arcbtn" data-act="arcStart">ХОД ИГРОКА 2</button>`);
    } else {
      scores[1] = s;
      const [a, b] = scores, res = a === b ? 'Ничья! 🤝' : `Победил игрок ${a > b ? 1 : 2}! 🏆<br><small>Победитель загадывает желание 😉</small>`;
      showOver(`<h3>${a} : ${b}</h3><p>${res}</p><button class="arcbtn" data-act="arcRestart">ЗАНОВО</button>`);
    }
  }
  function showOver(html) { over.innerHTML = html; over.hidden = false; }
  function hideOver() { over.hidden = true; }
  function titleScreen() {
    state = 'title'; resetCar(); if (!traffic.length) for (let i = 0; i < 6; i++) { const c = newTraffic(); if (c) traffic.push(c); }
    showOver(`<h3>LOVE DRIVE</h3><p>Собирайте ❤ и 🎁<br>Не врезайтесь в машины<br>60 секунд</p>
      <div class="arcplayers"><button class="arcbtn ${players === 1 ? 'sel' : ''}" data-act="arcPlayers" data-n="1">1 ИГРОК</button><button class="arcbtn ${players === 2 ? 'sel' : ''}" data-act="arcPlayers" data-n="2">ВДВОЁМ</button></div>
      <button class="arcbtn" data-act="arcStart">СТАРТ</button><p class="best">Рекорд: ${store.best}</p>`);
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
    camX = Math.round(clamp(car.x - W / 2, 0, PX - W)); camY = Math.round(clamp(car.y - (H - 12) / 2 - 6, 0, PX - H));
    const sx = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0, sy = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0;
    ctx.save(); ctx.translate(sx, sy);
    ctx.drawImage(mapCanvas, -camX, -camY);
    for (const p of pickups) {
      const bob = Math.round(Math.sin(tick / 8 + p.t) * 1.5);
      if (p.gift) flat(GIFT, GP, Math.round(p.x - camX - 3), Math.round(p.y - camY - 3 + bob));
      else flat(HEART, HP, Math.round(p.x - camX - 3), Math.round(p.y - camY - 3 + bob));
    }
    for (const c of traffic) sprite(CAR, c.col, c.x - camX, c.y - camY, c.d * Math.PI / 2);
    sprite(CAR, PLAYER, car.x - camX, car.y - camY, car.a, car.inv > 0);
    ctx.restore();
    ctx.font = 'bold 8px monospace'; ctx.textBaseline = 'top';
    for (const p of pop) { ctx.fillStyle = p.s[0] === '+' ? '#8dff7a' : '#ff5a5a'; ctx.fillText(p.s, Math.round(p.x - camX) - 4, Math.round(p.y - camY - (40 - p.t) / 3)); }
    ctx.fillStyle = 'rgba(10,8,30,.78)'; ctx.fillRect(0, 0, W, 11);
    ctx.fillStyle = '#fff'; ctx.fillText('ОЧКИ ' + score, 3, 2);
    ctx.fillStyle = time < 10 && (tick >> 3) % 2 ? '#ff5a5a' : '#ffe45c'; ctx.fillText('ВРЕМЯ ' + Math.ceil(time), 62, 2);
    ctx.fillStyle = '#9fb0ff'; ctx.fillText('РЕК ' + store.best, 118, 2);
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
  function release() { keys.left = keys.right = keys.gas = keys.brake = false; document.querySelectorAll('.arcpad [data-hold]').forEach(b => b.classList.remove('hold')); }
  function holdHandlers(el) {
    el.querySelectorAll('[data-hold]').forEach(b => {
      const set = v => e => { e.preventDefault(); keys[b.dataset.hold] = v; b.classList.toggle('hold', v); };
      b.addEventListener('pointerdown', e => { b.setPointerCapture && b.setPointerCapture(e.pointerId); set(true)(e); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => b.addEventListener(t, set(false)));
      b.addEventListener('contextmenu', e => e.preventDefault());
    });
  }

  function mount(el) {
    stop();
    el.innerHTML = `
      <div class="row head"><button class="btn round" data-act="closeArcade" aria-label="Назад">‹</button><h2 class="grow">🚗 Love Drive</h2>
        <button class="btn round" data-act="arcMute" id="arcMute" aria-label="Звук">${store.mute ? '🔇' : '🔊'}</button></div>
      <div class="arcwrap"><canvas id="arc" width="${W}" height="${H}"></canvas><div class="arcover" id="arcOver" hidden></div></div>
      <div class="arcpad">
        <div class="lr"><button data-hold="left" aria-label="Влево">◀</button><button data-hold="right" aria-label="Вправо">▶</button></div>
        <div class="ud"><button data-hold="brake" aria-label="Тормоз">▼</button><button data-hold="gas" aria-label="Газ">▲</button></div>
      </div>
      <p class="muted" style="margin:12px 4px">Газ и тормоз справа, руль слева. На компьютере: стрелки или WASD. Столкновение отнимает 3 секунды, ❤ добавляет 2, 🎁 добавляет 5.</p>`;
    cv = el.querySelector('#arc'); ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
    over = el.querySelector('#arcOver'); wrap = el;
    mapCanvas = mapCanvas || buildMap();
    holdHandlers(el);
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
    window.addEventListener('blur', release);
    players = 1; turn = 0; scores = [0, 0]; traffic = [];
    resetCar(); titleScreen(); mounted = true; last = 0; acc = 0;
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    if (!mounted) return;
    cancelAnimationFrame(raf); raf = 0; mounted = false; release();
    document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku);
    window.removeEventListener('blur', release);
  }

  return {
    mount, stop,
    start: () => { if (!mounted) return; if (players === 2 && state !== 'over') { turn = 0; scores = [0, 0]; } startRun(); beep(520, 0.07, 'square', 0.04, 780); },
    restart: () => { turn = 0; scores = [0, 0]; startRun(); },
    setPlayers: n => { players = n === 2 ? 2 : 1; turn = 0; scores = [0, 0]; titleScreen(); },
    toggleMute: () => { store.mute = !store.mute; persist(); const b = document.getElementById('arcMute'); if (b) b.textContent = store.mute ? '🔇' : '🔊'; },
    debugSet: o => { if ('time' in o) time = o.time; if ('score' in o) score = o.score; },
    debug: () => ({ state, car, traffic, pickups, score, time, players, turn, scores, mounted })
  };
})();
