/* «С годовщиной, Любимая!» — 16-bit сюжетная игра для Алисы и Паши в стиле Memory Save.
   Этап 1–2: главное меню (Начать игру, Главы, Письмо, Выход), тестовая сцена с вашими спрайтами и диалогами. */
const Anniv = (() => {
  'use strict';
  let mounted = false, raf = 0, last = 0, tick = 0, fs = false, fsHideT = 0, mute = false;
  let screen = 'menu'; // 'menu' | 'chapters' | 'letter' | 'demo'
  let cv, ctx, uiEl;
  let imgs = { title: null, boy: null, girl: null };
  let fireflies = [], boyX = 130, boyDir = 1, boyWalk = 0, dlgIdx = 0, dlgChar = 0;
  const keys = { left: false, right: false, ax: 0 };

  const DEMO_DIALOGS = [
    { who: 'Паша', text: 'Алиса, посмотри! Это мы в нашей собственной 16-bit игре!' },
    { who: 'Алиса', text: 'Ого, это же реально мы!! И мой полосатый свитер с очками!' },
    { who: 'Паша', text: 'Это пока тестовая сцена — скоро здесь появятся все наши места, мини-игры и история.' },
    { who: 'Алиса', text: 'Жду с нетерпением! Нажми «Меню», чтобы вернуться на главный экран.' }
  ];

  // убирает белый фон вокруг спрайта через flood-fill от краёв (чтобы не стереть белые детали внутри)
  function stripWhiteBg(img) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const id = g.getImageData(0, 0, c.width, c.height), d = id.data, w = c.width, h = c.height;
    const vis = new Uint8Array(w * h);
    const isWhite = idx => d[idx] > 235 && d[idx + 1] > 235 && d[idx + 2] > 235;
    const q = [];
    for (let x = 0; x < w; x++) { q.push(x, (h - 1) * w + x); }
    for (let y = 0; y < h; y++) { q.push(y * w, y * w + w - 1); }
    while (q.length) {
      const p = q.pop();
      if (p < 0 || p >= w * h || vis[p]) continue;
      const o = p * 4;
      if (!isWhite(o)) continue;
      vis[p] = 1; d[o + 3] = 0;
      const x = p % w, y = (p / w) | 0;
      if (x > 0) q.push(p - 1);
      if (x < w - 1) q.push(p + 1);
      if (y > 0) q.push(p - w);
      if (y < h - 1) q.push(p + w);
    }
    g.putImageData(id, 0, 0);
    return c;
  }

  function loadImages() {
    const load = (src, key, strip) => {
      const im = new Image();
      im.onload = () => { imgs[key] = strip ? stripWhiteBg(im) : im; };
      im.src = src;
    };
    if (!imgs.title) load('anniv/title.jpg', 'title', false);
    if (!imgs.girl) load('anniv/girl.png', 'girl', true);
    if (!imgs.boy) load('anniv/boy.png', 'boy', true);
  }

  function initFireflies() {
    fireflies = [];
    for (let i = 0; i < 24; i++) {
      fireflies.push({
        x: Math.random() * 480, y: Math.random() * 270,
        vx: (Math.random() - 0.5) * 0.25, vy: -0.12 - Math.random() * 0.2,
        r: 1 + Math.random() * 1.4, ph: Math.random() * 6.28
      });
    }
  }

  function drawTitleBg(W, H) {
    if (imgs.title) {
      ctx.drawImage(imgs.title, 0, 0, W, H);
    } else {
      const gr = ctx.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#14112c'); gr.addColorStop(1, '#3a2440');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    }
    // мягкое затемнение слева под заголовок и меню
    const g = ctx.createLinearGradient(0, 0, W * 0.62, 0);
    g.addColorStop(0, 'rgba(8,6,18,.78)'); g.addColorStop(0.65, 'rgba(8,6,18,.38)'); g.addColorStop(1, 'rgba(8,6,18,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // тёплые мерцающие огоньки и звёзды
    for (const f of fireflies) {
      f.x += f.vx; f.y += f.vy;
      if (f.y < -4) { f.y = H + 4; f.x = Math.random() * W; }
      if (f.x < -4) f.x = W + 4; if (f.x > W + 4) f.x = -4;
      const al = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(tick * 0.06 + f.ph));
      ctx.fillStyle = `rgba(255,224,140,${al.toFixed(2)})`;
      ctx.fillRect(Math.round(f.x), Math.round(f.y), Math.ceil(f.r), Math.ceil(f.r));
    }
  }

  function drawSpriteFrame(sheet, col, x, y, h, flip) {
    if (!sheet) return;
    const fw = sheet.width / 4, fh = sheet.height;
    const dw = Math.round(h * (fw / fh));
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(sheet, col * fw, 0, fw, fh, -Math.round(dw / 2), -h, dw, h);
    ctx.restore();
  }

  function drawDemoScene(W, H) {
    // вечерний парк со скамейкой и тёплыми фонарями (тестовая сцена)
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.72);
    sky.addColorStop(0, '#13162e'); sky.addColorStop(0.65, '#2b2448'); sky.addColorStop(1, '#583b54');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // звёзды
    ctx.fillStyle = 'rgba(255,244,210,.7)';
    for (let i = 0; i < 36; i++) ctx.fillRect((i * 73) % W, (i * 29) % Math.round(H * 0.45), 1, 1);
    // силуэт города вдалеке
    ctx.fillStyle = '#1b1830';
    for (let i = 0; i < 16; i++) {
      const bx = i * 34, bh = 32 + ((i * 23) % 48);
      ctx.fillRect(bx, H * 0.66 - bh, 28, bh);
      ctx.fillStyle = 'rgba(255,212,110,.55)';
      for (let wy = 6; wy < bh - 8; wy += 9) for (let wx = 4; wx < 22; wx += 7) if ((i + wx + wy) % 3) ctx.fillRect(bx + wx, H * 0.66 - bh + wy, 3, 4);
      ctx.fillStyle = '#1b1830';
    }
    // земля и брусчатка набережной
    ctx.fillStyle = '#252634'; ctx.fillRect(0, H * 0.66, W, H * 0.34);
    ctx.fillStyle = '#333447'; ctx.fillRect(0, H * 0.70, W, 3);
    // тёплые уличные фонари
    for (const lx of [85, 240, 395]) {
      ctx.fillStyle = '#191a24'; ctx.fillRect(lx - 2, H * 0.34, 4, H * 0.35);
      ctx.fillStyle = '#ffe59e'; ctx.fillRect(lx - 5, H * 0.32, 10, 6);
      const gl = ctx.createRadialGradient(lx, H * 0.36, 4, lx, H * 0.36, 62);
      gl.addColorStop(0, 'rgba(255,215,130,.34)'); gl.addColorStop(1, 'rgba(255,215,130,0)');
      ctx.fillStyle = gl; ctx.fillRect(lx - 62, H * 0.36 - 62, 124, 124);
    }
    // движение Паши в тестовой сцене
    const mv = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + (Math.abs(keys.ax) > 0.2 ? keys.ax : 0);
    if (Math.abs(mv) > 0.15) {
      boyX = clamp(boyX + mv * 1.9, 44, W - 44);
      boyDir = mv > 0 ? 1 : -1;
      boyWalk += 0.18;
    } else boyWalk = 0;

    // Алиса и Паша (наши сгенерированные спрайты!)
    const groundY = Math.round(H * 0.85);
    const boyCol = boyWalk > 0 ? ((Math.floor(boyWalk) % 2) ? 2 : 1) : 0;
    drawSpriteFrame(imgs.girl, 0, 325, groundY, 76, false);
    drawSpriteFrame(imgs.boy, boyCol, boyX, groundY, 76, boyDir < 0);

    // диалоговое окно в точном стиле видео (чёрный бокс + белая рамка)
    const d = DEMO_DIALOGS[dlgIdx];
    if (d) {
      if (dlgChar < d.text.length && tick % 2 === 0) dlgChar++;
      const bx = 18, by = 14, bw = W - 36, bh = 54;
      ctx.fillStyle = 'rgba(6,6,14,.92)'; ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      ctx.font = 'bold 11px ui-monospace,Menlo,Consolas,monospace'; ctx.textBaseline = 'top';
      ctx.fillStyle = d.who === 'Алиса' ? '#ff9fc4' : '#ffd266';
      ctx.fillText(d.who, bx + 12, by + 8);
      ctx.fillStyle = '#ffffff'; ctx.font = '11px ui-monospace,Menlo,Consolas,monospace';
      const shown = d.text.slice(0, dlgChar);
      const maxL = 56;
      if (shown.length <= maxL) ctx.fillText(shown, bx + 12, by + 26);
      else {
        let cut = shown.lastIndexOf(' ', maxL); if (cut < 25) cut = maxL;
        ctx.fillText(shown.slice(0, cut), bx + 12, by + 24);
        ctx.fillText(shown.slice(cut).trim(), bx + 12, by + 37);
      }
      if (dlgChar >= d.text.length && (tick >> 4) % 2) {
        ctx.fillStyle = '#ffd266'; ctx.fillText('▼', bx + bw - 18, by + bh - 16);
      }
    }
  }

  function renderUI() {
    if (!uiEl) return;
    if (screen === 'menu') {
      uiEl.innerHTML = `
        <div class="anniv-menu">
          <div class="anniv-save">💾 СОХРАНЕНИЕ: 1 ГОД</div>
          <h1 class="anniv-title">С годовщиной,<br>Любимая!</h1>
          <div class="anniv-box">
            <button class="anniv-item active" data-anniv="start"><span>▶</span> Начать игру</button>
            <button class="anniv-item" data-anniv="chapters"><span></span> Главы</button>
            <button class="anniv-item" data-anniv="letter"><span></span> Письмо</button>
            <button class="anniv-item" data-anniv="exit"><span></span> Выход</button>
          </div>
          <div class="anniv-names">Алиса &amp; Паша · предпросмотр (скрыто)</div>
        </div>`;
    } else if (screen === 'chapters') {
      uiEl.innerHTML = `
        <div class="anniv-modal">
          <div class="anniv-box wide">
            <h3>📖 ГЛАВЫ ИСТОРИИ</h3>
            <p class="anniv-sub">Здесь появятся ваши главы и мини-игры, когда напишем сценарий:</p>
            <button class="anniv-item" data-anniv="start"><span>▶</span> Тест спрайтов: Вечерний парк</button>
            <button class="anniv-item locked" disabled><span>🔒</span> Глава 1 · Скоро…</button>
            <button class="anniv-item locked" disabled><span>🔒</span> Глава 2 · Скоро…</button>
            <button class="anniv-item locked" disabled><span>🔒</span> Глава 3 · Скоро…</button>
            <button class="anniv-item" data-anniv="menu" style="margin-top:8px"><span>‹</span> Назад в меню</button>
          </div>
        </div>`;
    } else if (screen === 'letter') {
      uiEl.innerHTML = `
        <div class="anniv-modal">
          <div class="anniv-box wide" style="text-align:center">
            <div style="font-size:38px;margin-bottom:6px">💌</div>
            <h3>ПИСЬМО ДЛЯ АЛИСЫ</h3>
            <p class="anniv-sub">Финальное письмо откроется после прохождения истории.<br>Текст добавим вместе со сценарием!</p>
            <button class="anniv-item" data-anniv="menu" style="justify-content:center"><span>‹</span> Назад в меню</button>
          </div>
        </div>`;
    } else {
      uiEl.innerHTML = `
        <div class="anniv-demo-bar">
          <button class="anniv-mini" data-anniv="menu">‹ Меню</button>
          <button class="anniv-mini" data-anniv="nextDlg">Дальше ▼</button>
        </div>`;
    }
    const pad = document.getElementById('annivPad');
    if (pad) pad.hidden = screen !== 'demo';
    uiEl.querySelectorAll('[data-anniv]').forEach(b => b.addEventListener('click', () => handleBtn(b.dataset.anniv)));
  }

  function handleBtn(act) {
    if (act === 'start') { screen = 'demo'; dlgIdx = 0; dlgChar = 0; boyX = 130; renderUI(); }
    else if (act === 'chapters') { screen = 'chapters'; renderUI(); }
    else if (act === 'letter') { screen = 'letter'; renderUI(); }
    else if (act === 'menu') { screen = 'menu'; renderUI(); }
    else if (act === 'nextDlg') {
      const d = DEMO_DIALOGS[dlgIdx];
      if (d && dlgChar < d.text.length) { dlgChar = d.text.length; return; }
      dlgIdx = (dlgIdx + 1) % DEMO_DIALOGS.length; dlgChar = 0;
    } else if (act === 'exit') {
      const back = document.querySelector('[data-act="closeArcade"]');
      if (back) back.click();
    }
  }

  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (document.hidden) { last = ts; return; }
    tick++;
    if (fs && fsHideT > 0 && --fsHideT === 0) document.body.classList.add('fs-hide');
    const W = cv.width, H = cv.height;
    if (screen === 'demo') drawDemoScene(W, H);
    else drawTitleBg(W, H);
  }

  function setFs(on) {
    on = !!on; if (fs === on) return;
    fs = on;
    document.body.classList.toggle('city-fs', fs);
    document.body.classList.remove('fs-hide');
    fsHideT = fs ? 180 : 0;
    const btn = document.getElementById('annivFsBtn'); if (btn) btn.textContent = fs ? '✕' : '⛶';
    if (window.Android && typeof Android.setFullscreen === 'function') { try { Android.setFullscreen(fs); } catch (e) {} }
    else if (fs) {
      try {
        const r = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
        if (r && r.then) r.then(() => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }).catch(() => {});
      } catch (e) {}
    } else {
      try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch (e) {}
      try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
    }
  }

  const onKey = down => e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { keys.left = down; e.preventDefault(); }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { keys.right = down; e.preventDefault(); }
    if (down && (e.key === ' ' || e.key === 'Enter') && screen === 'demo') { handleBtn('nextDlg'); e.preventDefault(); }
    if (down && e.key === 'Escape' && fs) { setFs(false); e.preventDefault(); }
  };
  const kd = onKey(true), ku = onKey(false);

  function mount(el) {
    stop();
    loadImages();
    initFireflies();
    screen = 'menu';
    el.innerHTML = `
      <div class="row head city-head"><button class="btn round" data-act="closeArcade" aria-label="Назад">‹</button><h2 class="grow">💌 С годовщиной, Любимая!</h2>
        <button class="btn round" data-act="annivFs" id="annivFsBtn" aria-label="Полный экран">⛶</button>
        <button class="btn round" data-act="annivMute" id="annivMute" aria-label="Звук">${mute ? '🔇' : '🔊'}</button></div>
      <div class="city-stage">
        <div class="arcwrap anniv-wrap">
          <canvas id="annivCv" width="480" height="270"></canvas>
          <div class="anniv-ui" id="annivUi"></div>
          <button class="fs-peek" id="annivFsPeek" aria-label="Меню">⋯</button>
        </div>
        <div class="arcpad citypad" id="annivPad" hidden>
          ${Pad.stickHtml}
          <div class="acts"><button data-anext="1" aria-label="Дальше">💬</button></div>
        </div>
      </div>
      <div class="arcopts"><div class="chips">
        <button class="btn primary" data-act="annivFs">⛶ Горизонтальный экран</button>
        <button class="btn" data-act="annivHideDev">🙈 Скрыть игру из меню</button>
      </div></div>`;
    cv = el.querySelector('#annivCv'); ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
    uiEl = el.querySelector('#annivUi');
    const pad = el.querySelector('#annivPad');
    Pad.stick(pad.querySelector('.stick'), x => { keys.ax = x; });
    pad.querySelector('[data-anext]').addEventListener('pointerdown', e => { e.preventDefault(); handleBtn('nextDlg'); });
    el.querySelector('#annivFsPeek').addEventListener('pointerdown', e => { e.preventDefault(); document.body.classList.remove('fs-hide'); fsHideT = 210; });
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
    if (window.Music) Music.play('chill', mute);
    renderUI();
    mounted = true; last = 0; raf = requestAnimationFrame(loop);
  }
  function stop() {
    if (window.Music) Music.stop();
    if (fs) setFs(false);
    if (!mounted) return;
    cancelAnimationFrame(raf); raf = 0; mounted = false;
    keys.left = keys.right = false; keys.ax = 0;
    document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku);
  }
  return {
    mount, stop,
    toggleFs: () => { if (mounted) setFs(!fs); },
    exitFs: () => { if (fs) { setFs(false); return true; } return false; },
    toggleMute: () => { mute = !mute; if (window.Music) Music.setMute(mute); const b = document.getElementById('annivMute'); if (b) b.textContent = mute ? '🔇' : '🔊'; }
  };
})();
