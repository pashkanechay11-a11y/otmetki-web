/* Змейка из сердечек: 8-битная классика. Собирайте ❤, не врезайтесь в стены и в себя.
   Можно вдвоём по очереди: у кого больше сердечек, тот победил. Управление: свайп по полю или кнопки. */
const Snake = (() => {
  const C = 16, R = 13, S = 10, W = C * S, H = R * S + 14, STORE = 'nm-snake';
  let zoneEl = null, cv, ctx, over, raf = 0, last = 0, acc = 0, mounted = false, optsEl = null;
  let snake, dir, queue, food, gold, score, state = 'title', speed = 150, stepT = 0, tick = 0, pop = [];
  let players = 1, turn = 0, scores = [0, 0];
  let store = { best: 0, mute: false, walls: true, ctl: 'swipe' };
  try { Object.assign(store, JSON.parse(localStorage.getItem(STORE)) || {}); } catch (e) { /* пусто */ }
  const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(store)); } catch (e) { /* пусто */ } };
  const HEART = ['.xx.xx.', 'xxxxxxx', 'xxxxxxx', '.xxxxx.', '..xxx..', '...x...'];
  let audio = null;
  function beep(f, d, type, vol, slide) {
    if (store.mute) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.type = type || 'square'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.linearRampToValueAtTime(slide, t + d);
      g.gain.setValueAtTime(vol || 0.04, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + d);
    } catch (e) { /* звук необязателен */ }
  }
  const free = (x, y) => !snake.some(p => p.x === x && p.y === y) && !(food && food.x === x && food.y === y) && !(gold && gold.x === x && gold.y === y);
  function place() {
    for (let n = 0; n < 200; n++) { const x = Math.floor(Math.random() * C), y = Math.floor(Math.random() * R); if (free(x, y)) return { x, y }; }
    return null;
  }
  function startRun() {
    snake = [{ x: 5, y: 6 }, { x: 4, y: 6 }, { x: 3, y: 6 }]; dir = { x: 1, y: 0 }; queue = []; score = 0; speed = 150; stepT = 0; pop = [];
    food = null; gold = null; food = place(); state = 'play'; hideOver();
  }
  function step() {
    if (queue.length) { const d = queue.shift(); if (!(d.x === -dir.x && d.y === -dir.y)) dir = d; }
    let nx = snake[0].x + dir.x, ny = snake[0].y + dir.y;
    if (!store.walls) { nx = (nx + C) % C; ny = (ny + R) % R; }
    const eat = (food && nx === food.x && ny === food.y) ? 1 : (gold && nx === gold.x && ny === gold.y) ? 3 : 0;
    const body = eat ? snake : snake.slice(0, -1);
    if (nx < 0 || ny < 0 || nx >= C || ny >= R || body.some(p => p.x === nx && p.y === ny)) { finish(); return; }
    snake.unshift({ x: nx, y: ny });
    if (eat) {
      score += eat; speed = Math.max(70, speed - 3); beep(eat === 3 ? 1000 : 780, 0.08, 'square', 0.04, 1400);
      pop.push({ x: nx * S, y: ny * S, t: 30, s: '+' + eat });
      if (eat === 1) { food = null; food = place(); if (!gold && score % 5 === 0) gold = place(); } else gold = null;
    } else snake.pop();
  }
  function finish() {
    state = 'over'; beep(220, 0.4, 'sawtooth', 0.05, 70);
    const s = score, newBest = s > store.best; if (newBest) store.best = s; persist();
    try { Us.played('snake', s); } catch (e) { /* нет раздела */ }
    if (players === 1) {
      showOver(`<h3>КОНЕЦ</h3><p>Сердечек: <b>${s}</b></p><p>${newBest ? '🏆 Новый рекорд!' : 'Рекорд: ' + store.best}</p><button class="arcbtn" data-act="snkStart">ЕЩЁ РАЗ</button>`);
    } else if (turn === 0) {
      scores[0] = s; turn = 1;
      showOver(`<h3>ИГРОК 1: ${s}</h3><p>Передайте телефон партнёру</p><button class="arcbtn" data-act="snkStart">ХОД ИГРОКА 2</button>`);
    } else {
      scores[1] = s; const [a, b] = scores;
      showOver(`<h3>${a} : ${b}</h3><p>${a === b ? 'Ничья! 🤝' : 'Победил игрок ' + (a > b ? 1 : 2) + '! 🏆<br><small>Победитель загадывает желание 😉</small>'}</p>${a !== b && typeof Us !== 'undefined' ? '<button class="arcbtn" data-act="snkWin">🏆 ЗАПИСАТЬ ПОБЕДУ</button>' : ''}<button class="arcbtn" data-act="snkRestart">ЗАНОВО</button>`);
    }
  }
  function showOver(h) { over.innerHTML = h; over.hidden = false; }
  function hideOver() { over.hidden = true; }
  function titleScreen() {
    state = 'title'; dir = { x: 1, y: 0 }; queue = []; snake = [{ x: 5, y: 6 }, { x: 4, y: 6 }, { x: 3, y: 6 }]; food = { x: 11, y: 6 }; gold = null;
    renderOpts();
    showOver(`<h3>ЗМЕЙКА</h3><p>Собирайте ❤, растите<br>Свайп по полю или кнопки</p>
      <div class="arcplayers"><button class="arcbtn ${players === 1 ? 'sel' : ''}" data-act="snkPlayers" data-n="1">1 ИГРОК</button><button class="arcbtn ${players === 2 ? 'sel' : ''}" data-act="snkPlayers" data-n="2">ВДВОЁМ</button></div>
      <button class="arcbtn" data-act="snkStart">СТАРТ</button><p class="best">Рекорд: ${store.best}</p>`);
  }
  function renderZone() {
    if (!zoneEl) return;
    zoneEl.className = 'snkzone ' + store.ctl;
    if (store.ctl === 'btn') zoneEl.innerHTML = '<div class="dpad"><button class="u" data-dir="0,-1" aria-label="Вверх">▲</button><button class="l" data-dir="-1,0" aria-label="Влево">◀</button><button class="r" data-dir="1,0" aria-label="Вправо">▶</button><button class="d" data-dir="0,1" aria-label="Вниз">▼</button></div>';
    else if (store.ctl === 'tap') zoneEl.innerHTML = '<div class="tapzone"><button data-turn="L" aria-label="Повернуть налево">⟲<small>налево</small></button><button data-turn="R" aria-label="Повернуть направо">⟳<small>направо</small></button></div>';
    else zoneEl.innerHTML = '<div class="swipezone">👆<br>Свайпайте здесь или по полю<br><small>вверх · вниз · влево · вправо</small></div>';
    zoneEl.querySelectorAll('[data-dir]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); const [x, y] = b.dataset.dir.split(',').map(Number); turnTo(x, y); }));
    zoneEl.querySelectorAll('[data-turn]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); turnRel(b.dataset.turn); }));
  }
  function renderOpts() {
    if (!optsEl) return;
    renderZone();
    optsEl.innerHTML = `<p class="muted">Управление</p><div class="chips"><button class="btn ${store.ctl === 'swipe' ? 'primary' : ''}" data-act="snkCtl" data-v="swipe">👆 Свайп</button><button class="btn ${store.ctl === 'tap' ? 'primary' : ''}" data-act="snkCtl" data-v="tap">⟲⟳ Поворот</button><button class="btn ${store.ctl === 'btn' ? 'primary' : ''}" data-act="snkCtl" data-v="btn">⬛ Кнопки</button></div><p class="muted">Стены</p><div class="chips"><button class="btn ${store.walls ? 'primary' : ''}" data-act="snkOpt" data-v="1">🧱 Со стенами</button><button class="btn ${store.walls ? '' : 'primary'}" data-act="snkOpt" data-v="0">🌀 Сквозь стены</button></div>`;
  }
  function draw() {
    ctx.fillStyle = '#10102a'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(0, 14);
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) { ctx.fillStyle = (x + y) % 2 ? '#1a1a3c' : '#16163a'; ctx.fillRect(x * S, y * S, S, S); }
    if (store.walls) { ctx.strokeStyle = '#ff6fb5'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, W - 2, R * S - 2); }
    const heart = (x, y, col) => { ctx.fillStyle = col; HEART.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === 'x') ctx.fillRect(x * S + 1 + c * 1.2 | 0, y * S + 1 + r * 1.2 | 0, 2, 2); })); };
    if (food) { const bob = Math.round(Math.sin(tick / 6)); ctx.save(); ctx.translate(0, bob); heart(food.x, food.y, '#ff4f6d'); ctx.restore(); }
    if (gold) heart(gold.x, gold.y, (tick >> 3) % 2 ? '#ffd23f' : '#fff2a0');
    snake.forEach((p, i) => {
      ctx.fillStyle = i === 0 ? '#ff8cc0' : (i % 2 ? '#ff4f9a' : '#e0387f'); ctx.fillRect(p.x * S + 1, p.y * S + 1, S - 2, S - 2);
      if (i === 0) { ctx.fillStyle = '#fff'; const ex = dir.x * 2, ey = dir.y * 2; ctx.fillRect(p.x * S + 2 + (dir.y ? 0 : ex), p.y * S + 2 + (dir.x ? 0 : ey), 2, 2); ctx.fillRect(p.x * S + 6 + (dir.y ? 0 : ex), p.y * S + 6 + (dir.x ? 0 : ey), 2, 2); }
    });
    ctx.font = 'bold 8px monospace'; ctx.textBaseline = 'top';
    pop.forEach(p => { ctx.fillStyle = '#8dff7a'; ctx.fillText(p.s, p.x, p.y - (30 - p.t) / 3); });
    ctx.restore();
    ctx.font = 'bold 8px monospace'; ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(10,8,30,.9)'; ctx.fillRect(0, 0, W, 13);
    ctx.fillStyle = '#fff'; ctx.fillText('❤ ' + (score || 0), 3, 2); ctx.fillStyle = '#9fb0ff'; ctx.fillText('РЕК ' + store.best, 108, 2);
  }
  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (document.hidden) { last = ts; return; }
    const dt = Math.min(100, ts - (last || ts)); last = ts; tick++;
    if (state === 'play') { stepT += dt; while (stepT >= speed && state === 'play') { stepT -= speed; step(); } }
    pop.forEach(p => p.t--); pop = pop.filter(p => p.t > 0);
    draw();
  }
  const DIRS = { ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0], ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1] };
  function turnTo(x, y) { if (state !== 'play') return; const l = queue.length ? queue[queue.length - 1] : dir; if (queue.length < 3 && !(l.x === x && l.y === y)) queue.push({ x, y }); }
  const onKey = e => { const d = DIRS[e.key]; if (!d) return; turnTo(d[0], d[1]); e.preventDefault(); };
  function turnRel(side) { if (state !== 'play') return; const l = queue.length ? queue[queue.length - 1] : dir; if (side === 'L') turnTo(l.y, -l.x); else turnTo(-l.y, l.x); }
  let sx = 0, sy = 0, swiping = false;
  const onDown = e => {
    if (e.target.closest && e.target.closest('button')) return;
    if (store.ctl === 'tap' && e.currentTarget === cv.parentNode) { const r = cv.getBoundingClientRect(); turnRel(e.clientX < r.left + r.width / 2 ? 'L' : 'R'); return; }
    if (store.ctl !== 'swipe') return;
    sx = e.clientX; sy = e.clientY; swiping = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* ок */ }
  };
  const onMove = e => {
    if (!swiping) return; const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.hypot(dx, dy) < 14) return;
    if (Math.abs(dx) > Math.abs(dy)) turnTo(dx > 0 ? 1 : -1, 0); else turnTo(0, dy > 0 ? 1 : -1);
    sx = e.clientX; sy = e.clientY;
  };
  const onUp = () => { swiping = false; };
  function mount(el) {
    stop();
    el.innerHTML = `
      <div class="row head"><button class="btn round" data-act="closeArcade" aria-label="Назад">‹</button><h2 class="grow">🐍 Змейка</h2>
        <button class="btn round" data-act="snkMute" id="snkMute" aria-label="Звук">${store.mute ? '🔇' : '🔊'}</button></div>
      <div class="arcwrap"><canvas id="snk" width="${W}" height="${H}" style="aspect-ratio:${W}/${H};touch-action:none"></canvas><div class="arcover" id="snkOver" hidden></div></div>
      <div class="snkzone" id="snkZone"></div>
      <div class="arcopts" id="snkOpts"></div>
      <p class="muted" style="margin:12px 4px">Золотое сердечко даёт 3 очка. Чем больше съели, тем быстрее змейка. «Поворот» — управление одним пальцем: касание левой или правой половины поля (или кнопок) поворачивает змейку относительно её движения. На компьютере: стрелки или WASD.</p>`;
    cv = el.querySelector('#snk'); ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; over = el.querySelector('#snkOver'); optsEl = el.querySelector('#snkOpts');
    zoneEl = el.querySelector('#snkZone');
    for (const t of [cv.parentNode, zoneEl]) { t.addEventListener('pointerdown', onDown); t.addEventListener('pointermove', onMove); ['pointerup', 'pointercancel'].forEach(n => t.addEventListener(n, onUp)); }
    window.addEventListener('pointerup', onUp);
    document.addEventListener('keydown', onKey);
    players = 1; turn = 0; scores = [0, 0]; score = 0; mounted = true; last = 0; titleScreen();
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    if (window.Music) Music.stop();
    if (!mounted) return; cancelAnimationFrame(raf); raf = 0; mounted = false; optsEl = null;
    document.removeEventListener('keydown', onKey); window.removeEventListener('pointerup', onUp);
  }
  return {
    mount, stop,
    start: () => { if (!mounted) return; if (players === 2 && state !== 'over') { turn = 0; scores = [0, 0]; } startRun(); if (window.Music) Music.play('snake', store.mute); beep(520, 0.07, 'square', 0.04, 780); },
    restart: () => { turn = 0; scores = [0, 0]; startRun(); if (window.Music) Music.play('snake', store.mute); },
    setPlayers: n => { players = n === 2 ? 2 : 1; turn = 0; scores = [0, 0]; titleScreen(); },
    ctl: v => { store.ctl = ['swipe', 'tap', 'btn'].includes(v) ? v : 'swipe'; persist(); renderOpts(); },
    opt: v => { if (state === 'play') return; store.walls = v !== '0'; persist(); titleScreen(); },
    toggleMute: () => { store.mute = !store.mute; persist(); if (window.Music) Music.setMute(store.mute); const b = document.getElementById('snkMute'); if (b) b.textContent = store.mute ? '🔇' : '🔊'; },
    win: () => { try { Us.recordWin({ game: 'Змейка' }); } catch (e) { /* нет раздела */ } },
    debug: () => ({ state, snake, food, score, players, turn, scores, speed }),
    debugSet: o => { if (o.food) food = o.food; if (o.snake) snake = o.snake; if ('speed' in o) speed = o.speed; }
  };
})();
