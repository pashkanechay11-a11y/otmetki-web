// Псевдо-3D (рейкастинг) отрисовка «Свободного города»: вид от 1-го и от 3-го лица.
// Симуляция живёт в city.js (2D), здесь только камера, стены, пол, небо, спрайты-билборды и оверлеи.
// Спрайты — детальные 16×32 (люди) и 32×17 (машины) с анимацией.
const City3D = (() => {
  const T = 8, FAR = 300, FOG = [186, 212, 238], TAU = Math.PI * 2, HN = 6;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const norm = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
  const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + (c || 0) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  let tex = null, hcache = null, kcache = null, wcol = null;
  let buf = null, bctx = null, u32 = null, img = null, bw = 0, bh = 0, lit = null, litU = null, litCv = null, litCtx = null;
  let hd = null, ht = null, hc = null;
  let cam = { x: 0, y: 0, a: 0, k: 0.65, pd: 120, hz: 70, eh: 8, W: 160, H: 144, dx: 1, dy: 0, px: 0, py: 1, r: 1 };
  let camA = 0, camInit = false, lastVeh = null;
  const cache = new Map();

  function prep(W_) {
    if (tex && tex.src === W_.canvas) return;
    // текстура пола: вдвое мельче (карта огромная), собирается из полос
    const sh = 1, cw = W_.canvas.width >> 1, ch = W_.canvas.height >> 1;
    const h = document.createElement('canvas'); h.width = cw; h.height = ch;
    const hx = h.getContext('2d'); hx.imageSmoothingEnabled = false; W_.canvas.draw(hx, 0, 0, W_.canvas.width, W_.canvas.height, 0, 0, cw, ch);
    const id = hx.getImageData(0, 0, cw, ch);
    tex = { src: W_.canvas, u32: new Uint32Array(id.data.buffer), w: cw, h: ch, sh, fw: W_.canvas.width, fh: W_.canvas.height };
    hcache = new Uint8Array(W_.WT * W_.HT); kcache = new Uint8Array(W_.WT * W_.HT); wcol = new Uint32Array(W_.WT * W_.HT);
  }
  function setupBuf(W, H) {
    if (buf && bw === W && bh === H) return;
    bw = W; bh = H; buf = document.createElement('canvas'); buf.width = W; buf.height = H; bctx = buf.getContext('2d');
    img = bctx.createImageData(W, H); u32 = new Uint32Array(img.data.buffer);
    litCv = document.createElement('canvas'); litCv.width = W; litCv.height = H; litCtx = litCv.getContext('2d');
    lit = litCtx.createImageData(W, H); litU = new Uint32Array(lit.data.buffer);
    hd = new Float32Array(W * HN); ht = new Float32Array(W * HN); hc = new Uint8Array(W);
  }
  // высота и цвет стены клетки (из верхней текстуры карты, считается один раз)
  function wallInfo(W_, mx, my) {
    const i = my * W_.WT + mx;
    if (hcache[i]) return i;
    const sh = tex.sh, c = tex.u32[(((my * T + 4) >> sh) * tex.w) + ((mx * T + 4) >> sh)], r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
    let h, k;
    const hm = W_.hm ? W_.hm[i] : 0;
    if ((r << 16 | g << 8 | b) === 0x7a7a88) { h = 7; k = 1; }
    else if (hm) { h = hm; k = (g > r + 10 && g > b + 10 && hm < 20) ? 0 : (hm < 20 ? 0 : 2); }
    else if (g > r + 10 && g > b + 10) { h = 14 + (hash(mx, my, 1) * 6 | 0); k = 0; }
    else { h = 30 + (hash(mx >> 2, my >> 2, 7) * 6 | 0) * 6; k = 2; }
    hcache[i] = h; kcache[i] = k; wcol[i] = c; return i;
  }

  // ---- кэш спрайтов ----
  function art(key, w, h, fn) {
    let c = cache.get(key);
    if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); cache.set(key, c); if (cache.size > 1400) cache.clear(); }
    return c;
  }
  const R_ = (g, col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const disc = (g, cx, cy, r, col) => { g.fillStyle = col; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + 0.5) g.fillRect(cx + x, cy + y, 1, 1); };
  const sh = (hex, f) => { if (hex[0] !== '#') return hex; const n = parseInt(hex.slice(1), 16), r = clamp((n >> 16 & 255) * f, 0, 255) | 0, g = clamp((n >> 8 & 255) * f, 0, 255) | 0, b = clamp((n & 255) * f, 0, 255) | 0; return 'rgb(' + r + ',' + g + ',' + b + ')'; };
  // пиксельные строки, увеличенные в k раз, с тёмным контуром
  function rowsBig(key, rows, pal, k, flip) {
    const w = rows[0].length, h = rows.length;
    return art(key, w * k + 2, h * k + 2, g => {
      const get = (r, c) => { const row = flip ? [...rows[r]].reverse().join('') : rows[r]; const ch = row[c]; return ch && ch !== '.' ? pal[ch] : null; };
      g.fillStyle = 'rgba(12,10,30,.75)';
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (get(r, c)) g.fillRect(c * k, r * k, k + 2, k + 2);
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { const col = get(r, c); if (col) { g.fillStyle = col; g.fillRect(c * k + 1, r * k + 1, k, k); } }
    });
  }

  // ---- человек 16×32 с анимацией ходьбы ----
  function pedArt(pal, fr, back, kind, flee, gun, fire) {
    const key = 'pd|' + pal.h + pal.s + pal.c + pal.p + '|' + fr + back + kind + flee + gun + fire;
    return art(key, 16, 32, g => {
      const cop = kind === 'cop', hair = cop ? '#2a1d12' : pal.h, skin = pal.s, shirt = pal.c, pants = pal.p;
      const s = fr < 0 ? 0 : Math.sin(fr / 8 * TAU), lA = fr < 0 ? 0 : Math.round(Math.max(0, s) * 2.5), lB = fr < 0 ? 0 : Math.round(Math.max(0, -s) * 2.5), aL = Math.round(s * 2);
      // ноги
      const legs = (x, lift) => { const bot = 31 - lift; R_(g, pants, x, 20, 3, bot - 21); R_(g, sh(pants, 0.75), x + 2, 20, 1, bot - 21); R_(g, '#1c1c26', x - 1, bot - 1, 5, 2); };
      legs(5, lA); legs(8, lB);
      // торс
      R_(g, shirt, 4, 11, 8, 9); R_(g, sh(shirt, 0.78), 4, 11, 1, 9); R_(g, sh(shirt, 0.85), 11, 11, 1, 9); R_(g, sh(shirt, 1.15), 6, 12, 3, 2);
      R_(g, sh(pants, 0.7), 4, 19, 8, 1);
      if (cop) { R_(g, '#ffd23f', 9, 13, 2, 2); R_(g, '#b0b8d0', 5, 11, 6, 1); }
      // руки
      if (flee) { R_(g, shirt, 2, 5, 2, 7); R_(g, skin, 2, 3, 2, 2); R_(g, shirt, 12, 5, 2, 7); R_(g, skin, 12, 3, 2, 2); }
      else {
        R_(g, shirt, 2, 11 - aL, 2, 5); R_(g, skin, 2, 16 - aL, 2, 3); R_(g, sh(shirt, 0.85), 12, 11 + aL, 2, 5); R_(g, skin, 12, 16 + aL, 2, 3);
        if (gun) { R_(g, '#2a2a32', 11, 13, 5, 3); R_(g, '#555566', 14, 12, 2, 2); if (fire) { R_(g, '#fff3a0', 14, 8, 3, 4); R_(g, '#ff9a3a', 15, 6, 2, 3); } }
      }
      // шея и голова
      R_(g, skin, 7, 10, 2, 1);
      if (back) { R_(g, hair, 5, 1, 6, 9); R_(g, sh(hair, 0.8), 5, 7, 6, 2); }
      else {
        R_(g, skin, 5, 4, 6, 6); R_(g, hair, 5, 1, 6, 3); R_(g, hair, 5, 4, 1, 1); R_(g, hair, 10, 4, 1, 1); R_(g, sh(skin, 0.88), 5, 6, 1, 3);
        R_(g, '#fff', 6, 6, 2, 1); R_(g, '#fff', 9, 6, 2, 1); R_(g, '#222', 7, 6, 1, 1); R_(g, '#222', 10, 6, 1, 1); R_(g, flee ? '#7a2a2a' : '#b86a6a', 7, 8, 3, 1);
      }
      if (cop) { R_(g, '#1a2048', 4, 0, 8, 3); R_(g, '#10142e', 4, 3, 8, 1); R_(g, '#ffd23f', 7, 1, 2, 1); }
    });
  }
  const lyingArt = pal => art('ly|' + pal.h + pal.s + pal.c + pal.p, 32, 10, g => {
    R_(g, pal.p, 20, 3, 11, 5); R_(g, '#1c1c26', 29, 3, 3, 5); R_(g, pal.c, 8, 2, 12, 7); R_(g, sh(pal.c, 0.8), 8, 7, 12, 2);
    R_(g, pal.s, 2, 3, 6, 6); R_(g, pal.h, 0, 2, 4, 7); R_(g, pal.h, 2, 2, 6, 2); R_(g, '#fff', 5, 5, 1, 1);
  });

  // ---- транспорт ----
  const bodyDisc = (g, cx, cy) => { disc(g, cx, cy, 3, '#15151f'); disc(g, cx, cy, 2, '#b8b8c8'); disc(g, cx, cy, 1, '#55556a'); };
  function carArt(view, pal, cls, flip, siren, tk) {
    const key = 'cr|' + view + pal.P + pal.p + cls + (flip ? 1 : 0) + siren + (siren ? tk : 0);
    const side = view === 'side', w = side ? 32 : 18;
    return art(key, w, 17, g => {
      if (flip && side) { g.translate(w, 0); g.scale(-1, 1); }
      const P = pal.P, p = pal.p, rt = cls === 'sport' ? 5 : cls === 'armor' ? 2 : 3;
      if (side) {
        R_(g, '#15151f', 2, 12, 28, 3); R_(g, P, 1, 7, 30, 5); R_(g, p, 2, 8, 28, 1); R_(g, sh(P, 0.72), 1, 11, 30, 1);
        for (let r = rt; r <= 6; r++) { const inset = (r - rt) * (cls === 'armor' ? 0 : 1), x0 = 10 - (cls === 'armor' ? 2 : 0) - inset, x1 = 22 + (cls === 'armor' ? 3 : 0) + inset; R_(g, r < rt + 2 && r === rt ? P : pal.W, x0 + 1, r, x1 - x0, 1); if (r === rt) R_(g, P, x0 + 1, r, x1 - x0, 1); }
        R_(g, P, 15, rt + 1, 2, 6 - rt);
        R_(g, 'rgba(255,255,255,.5)', 12, rt + 2, 2, 1); R_(g, 'rgba(255,255,255,.35)', 19, rt + 3, 2, 1);
        R_(g, sh(P, 0.55), 14, 8, 1, 4); R_(g, sh(P, 0.55), 22, 8, 1, 4); R_(g, '#d8d8e4', 12, 9, 2, 1); R_(g, '#d8d8e4', 18, 9, 2, 1);
        bodyDisc(g, 8, 13); bodyDisc(g, 24, 13);
        R_(g, pal.Y, 30, 8, 2, 2); R_(g, pal.R, 0, 8, 2, 2); R_(g, '#9a9aa8', 0, 11, 2, 2); R_(g, '#9a9aa8', 30, 11, 2, 2);
        if (cls === 'sport') { R_(g, '#15151f', 1, 5, 5, 1); R_(g, '#15151f', 2, 6, 1, 2); R_(g, '#fff', 14, 8, 1, 3); }
        if (cls === 'armor') { R_(g, '#2a3224', 3, 9, 6, 2); R_(g, '#2a3224', 24, 9, 5, 2); }
        if (siren) { R_(g, '#222', 12, rt - 2, 8, 2); R_(g, tk ? '#ff3355' : '#3399ff', 12, rt - 2, 4, 2); R_(g, tk ? '#3399ff' : '#ff3355', 16, rt - 2, 4, 2); }
      } else {
        R_(g, '#15151f', 3, 12, 12, 3); R_(g, P, 1, 7, 16, 6); R_(g, p, 2, 8, 14, 1); R_(g, sh(P, 0.72), 1, 12, 16, 1);
        R_(g, P, 3, rt, 12, 7 - rt); R_(g, pal.W, 4, rt + 1, 10, 5 - rt); R_(g, P, 8, rt + 1, 2, 5 - rt);
        R_(g, 'rgba(255,255,255,.5)', 5, rt + 1, 2, 1);
        R_(g, '#15151f', 0, 11, 3, 6); R_(g, '#15151f', 15, 11, 3, 6); R_(g, P, 0, 6, 2, 2); R_(g, P, 16, 6, 2, 2);
        if (view === 'front') { R_(g, pal.Y, 2, 8, 4, 2); R_(g, pal.Y, 12, 8, 4, 2); R_(g, '#15151f', 6, 9, 6, 3); R_(g, '#55556a', 6, 10, 6, 1); R_(g, '#ddd', 7, 12, 4, 1); }
        else { R_(g, pal.R, 2, 8, 4, 2); R_(g, pal.R, 12, 8, 4, 2); R_(g, '#eee', 7, 11, 4, 2); R_(g, '#333', 8, 12, 2, 1); R_(g, sh(P, 0.6), 7, 9, 4, 1); }
        if (siren) { R_(g, '#222', 5, rt - 2, 8, 2); R_(g, tk ? '#ff3355' : '#3399ff', 5, rt - 2, 4, 2); R_(g, tk ? '#3399ff' : '#ff3355', 9, rt - 2, 4, 2); }
      }
    });
  }
  function tankArt(view, flip, tk) {
    const side = view === 'side', w = side ? 40 : 22;
    return art('tk|' + view + (flip ? 1 : 0) + (tk & 3), w, 18, g => {
      if (flip && side) { g.translate(w, 0); g.scale(-1, 1); }
      if (side) {
        R_(g, '#252a22', 1, 11, 36, 7); R_(g, '#3a4230', 2, 12, 34, 5);
        for (let i = 0; i < 7; i++) { disc(g, 5 + i * 5, 14, 2, '#15180f'); disc(g, 5 + i * 5, 14, 1, '#586048'); }
        for (let x = (tk & 3); x < 36; x += 4) R_(g, '#1c2018', 2 + x, 11, 1, 1);
        R_(g, '#4a5a3d', 3, 6, 33, 6); R_(g, '#5c6e4a', 4, 6, 31, 1); R_(g, '#34402b', 3, 11, 33, 1);
        R_(g, '#5e704e', 12, 2, 15, 5); R_(g, '#6e8259', 13, 2, 13, 1); R_(g, '#3a4a30', 18, 0, 4, 3);
        R_(g, '#2e3826', 27, 3, 12, 2); R_(g, '#1c2418', 37, 2, 3, 4);
        R_(g, '#e8e8e8', 7, 8, 3, 3);
      } else {
        R_(g, '#252a22', 0, 5, 5, 13); R_(g, '#252a22', 17, 5, 5, 13); for (let y = 6 + (tk & 3); y < 17; y += 4) { R_(g, '#14170f', 0, y, 5, 1); R_(g, '#14170f', 17, y, 5, 1); }
        R_(g, '#4a5a3d', 4, 6, 14, 8); R_(g, '#34402b', 4, 13, 14, 1); R_(g, '#5e704e', 5, 2, 12, 7); R_(g, '#6e8259', 6, 2, 10, 1);
        if (view === 'front') { R_(g, '#1c2418', 8, 3, 6, 5); R_(g, '#3a4a30', 9, 4, 4, 3); R_(g, '#000', 10, 5, 2, 1); }
        else { R_(g, '#3a4a30', 8, 3, 6, 3); }
      }
    });
  }
  function heliArt(view, flip, tk) {
    const side = view === 'side', w = side ? 40 : 28;
    return art('hl|' + view + (flip ? 1 : 0) + (tk & 7), w, 18, g => {
      if (flip && side) { g.translate(w, 0); g.scale(-1, 1); }
      const ba = (tk & 7) / 8 * Math.PI;
      if (side) {
        R_(g, '#3c4a3e', 1, 7, 15, 3); R_(g, '#4a5c4c', 0, 2, 4, 8); R_(g, '#2e3a30', 1, 6, 15, 1);
        R_(g, '#4e6350', 14, 5, 20, 9); R_(g, '#5c7560', 15, 5, 17, 1); R_(g, '#3a4a3c', 14, 13, 20, 1);
        R_(g, '#80d8ff', 25, 6, 8, 5); R_(g, 'rgba(255,255,255,.55)', 26, 7, 3, 1); R_(g, '#15151f', 16, 16, 18, 1); R_(g, '#15151f', 18, 14, 1, 3); R_(g, '#15151f', 30, 14, 1, 3);
        R_(g, '#222', 22, 3, 2, 3);
        const bl = Math.abs(Math.cos(ba)); R_(g, 'rgba(225,238,255,.85)', 22 - 18 * bl, 2, 36 * bl, 1); R_(g, 'rgba(225,238,255,.3)', 3, 1, 34, 3);
        R_(g, 'rgba(225,238,255,.8)', 1, 3 + (tk & 1) * 4, 2, 3);
      } else {
        R_(g, '#4e6350', 8, 5, 12, 9); R_(g, '#5c7560', 9, 5, 10, 1); R_(g, '#80d8ff', 9, 6, 10, 5); R_(g, 'rgba(255,255,255,.5)', 10, 7, 3, 1);
        R_(g, '#15151f', 6, 16, 16, 1); R_(g, '#15151f', 8, 14, 1, 3); R_(g, '#15151f', 19, 14, 1, 3); R_(g, '#222', 13, 3, 2, 3);
        R_(g, 'rgba(225,238,255,.85)', 0, 2, 28, 1); R_(g, 'rgba(225,238,255,.3)', 0, 1, 28, 3);
      }
    });
  }
  function boatArt(view, flip, tk) {
    const side = view === 'side', w = side ? 32 : 18;
    return art('bt|' + view + (flip ? 1 : 0) + ((tk >> 1) & 1), w, 14, g => {
      if (flip && side) { g.translate(w, 0); g.scale(-1, 1); }
      if (side) {
        R_(g, '#f4f8ff', 2, 7, 28, 4); R_(g, '#dfe8f5', 4, 10, 26, 1); R_(g, '#f4f8ff', 25, 6, 5, 1); R_(g, '#f4f8ff', 28, 6, 3, 2);
        R_(g, '#00c4ff', 8, 3, 10, 4); R_(g, '#f4f8ff', 8, 2, 10, 1); R_(g, '#b8f0ff', 9, 4, 3, 1); R_(g, '#e03a3a', 2, 8, 28, 1);
        R_(g, '#222', 0, 6, 2, 4); for (let i = 0; i < 6; i++) R_(g, i % 2 ^ ((tk >> 1) & 1) ? '#fff' : '#90e0ff', 0 + i, 11 + (i % 2), 3, 1);
      } else {
        R_(g, '#f4f8ff', 2, 7, 14, 5); R_(g, '#00c4ff', 5, 3, 8, 4); R_(g, '#f4f8ff', 5, 2, 8, 1); R_(g, '#e03a3a', 2, 9, 14, 1); R_(g, '#90e0ff', 0, 12, 18, 1);
      }
    });
  }

  // ---- небо ----
  function drawSky(ctx, W, H, hz, S, A, pd, r) {
    const gr = ctx.createLinearGradient(0, 0, 0, Math.max(1, hz));
    gr.addColorStop(0, 'rgb(62,118,200)'); gr.addColorStop(1, 'rgb(' + FOG.join(',') + ')');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Math.ceil(hz) + 1);
    const c = S.clock, day = c >= 6 && c <= 18, t = day ? (c - 6) / 12 : ((c - 18 + 24) % 24) / 12, el = Math.sin(t * Math.PI);
    const az = ((day ? c : c + 12) / 24) * TAU, sx = W / 2 + norm(az - A) * pd, sy = hz - el * hz * 0.78 - 4 * r;
    if (sx > -30 && sx < W + 30) {
      if (day) { ctx.fillStyle = 'rgba(255,240,170,.28)'; ctx.beginPath(); ctx.arc(sx, sy, 15 * r, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff6b0'; ctx.beginPath(); ctx.arc(sx, sy, 7 * r, 0, TAU); ctx.fill(); }
      else { ctx.fillStyle = '#e8ecff'; ctx.beginPath(); ctx.arc(sx, sy, 6 * r, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(30,40,90,.35)'; ctx.beginPath(); ctx.arc(sx + 2 * r, sy - 1 * r, 5 * r, 0, TAU); ctx.fill(); }
    }
    if (S.dark > 0.3) {
      ctx.fillStyle = '#fff'; ctx.globalAlpha = clamp((S.dark - 0.3) * 2, 0, 1);
      for (let i = 0; i < 70; i++) { const a = (i * 2.399) % TAU, e = ((i * 0.618) % 1) * hz * 0.92, x = W / 2 + norm(a - A) * pd; if (x >= 0 && x < W && (i + (S.tick >> 4)) % 9) ctx.fillRect(Math.round(x), Math.round(e), r, r); }
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = S.weather === 'rain' ? 'rgba(150,160,180,.8)' : 'rgba(255,255,255,.85)';
    for (let i = 0; i < 9; i++) {
      const a = (i * 0.71 + S.tick * 0.00022) % TAU, x = W / 2 + norm(a - A) * pd, y = hz * (0.14 + (i % 3) * 0.17), cw = (24 + (i % 4) * 9) * r;
      if (x < -cw || x > W + cw) continue;
      ctx.fillRect(Math.round(x - cw / 2), Math.round(y), cw, 3 * r); ctx.fillRect(Math.round(x - cw * 0.35), Math.round(y - 3 * r), cw * 0.6, 3 * r); ctx.fillRect(Math.round(x - cw * 0.2), Math.round(y + 3 * r), cw * 0.7, 2 * r);
    }
  }

  // ---- цвет пикселя стены ----
  let WR = 0, WG = 0, WB = 0, WLIT = false;
  function wallPix(kind, wh, v, u, mx, my, r, g, b, side, night, tick) {
    WLIT = false;
    if (kind === 0) { // дерево/кусты
      const sw = Math.floor(Math.sin(tick / 25 + v * 0.2) * 1.3), n = hash(Math.floor(u * 1.4) + sw, Math.floor(v * 1.4), mx + my), hl = v > wh - 4 ? 1.18 : 1;
      let f = (0.6 + n * 0.6) * hl; if (n > 0.93) f *= 1.4;
      r *= f; g *= f; b *= f;
      if (v < 2.4) { r = 78; g = 52; b = 32; }
    } else if (kind === 1) { // барьер
      if (v > 2 && v < 5) { if ((Math.floor(u / 3) & 1) === 0) { r = 235; g = 200; b = 40; } else { r = 38; g = 38; b = 46; } } else { r *= 0.9; g *= 0.9; b *= 0.9; }
    } else { // здание
      const n = 0.95 + hash(Math.floor(u), Math.floor(v), mx * 7 + my) * 0.09; r *= n; g *= n; b *= n;
      if (v < 0.9) { r *= 0.5; g *= 0.5; b *= 0.5; }
      else if (v < 7.6) { // витрины и двери
        const bay = Math.floor(u / 12), lu = ((u % 12) + 12) % 12, hb = hash(bay, mx >> 1, my >> 1);
        if (v > 5.3 && v < 7.4) { const stripe = (Math.floor(u / 2) & 1); const ac = hb < 0.33 ? [200, 60, 60] : hb < 0.66 ? [60, 130, 200] : [70, 170, 90]; if (stripe) { r = ac[0]; g = ac[1]; b = ac[2]; } else { r = 235; g = 235; b = 230; } }
        else if (v > 0.9 && v < 5.3 && lu > 0.8 && lu < 11.2) {
          if (hb > 0.5 && lu > 4.5 && lu < 7.5) { r = 92; g = 58; b = 34; if (v > 3 && v < 4) { r = 220; g = 190; b = 90; } }
          else { const on = night && hb > 0.3; if (on) { WLIT = true; r = 255; g = 218; b = 130; } else { r = 62; g = 90; b = 118; if ((lu + v) % 5 < 1.2) { r += 40; g += 40; b += 40; } } }
        }
      } else if (v < wh - 3) { // окна
        const wu = ((u % 7) + 7) % 7, wv = (v - 7.6) % 9, fl = Math.floor((v - 7.6) / 9);
        if (wu > 1.2 && wu < 5.8 && wv > 2.2 && wv < 7.4) {
          const edge = wu < 1.9 || wu > 5.1 || wv < 2.9 || wv > 6.7;
          if (edge) { r = r * 0.55 + 120; g = g * 0.55 + 120; b = b * 0.55 + 120; }
          else {
            const on = night && hash(mx * 5 + Math.floor(u / 7), my * 3 + fl, (tick >> 8) & 3) > 0.46;
            if (on) { WLIT = true; r = 255; g = 214; b = 120; } else { r = 44; g = 66; b = 100; if ((wu + wv) % 6 < 1.6) { r += 46; g += 46; b += 46; } }
          }
        } else if (wv > 7.4 && wv < 8.2 && wu > 0.8 && wu < 6.2) { r = r * 0.6 + 100; g = g * 0.6 + 100; b = b * 0.6 + 100; }
      }
      if (v > wh - 2.4) { const f = v > wh - 0.9 ? 0.6 : 1.12; r *= f; g *= f; b *= f; }
    }
    const sd = side ? 0.72 : 0.96;
    WR = r * sd; WG = g * sd; WB = b * sd;
  }

  // ---- основной вызов ----
  function render(ctx, W, H, S) {
    const me = S.me, veh = S.veh, W_ = S.W_, first = S.mode === 'first', tick = S.tick;
    const sc0 = H / 144; // масштаб относительно «логического» экрана 160×144
    prep(W_); setupBuf(W, H);
    // --- камера ---
    const a = veh ? veh.a : me.a;
    if (!camInit || veh !== lastVeh || !veh) { camA = a; camInit = true; }
    lastVeh = veh;
    if (veh) camA += norm(a - camA) * (first ? 0.4 : 0.16);
    const heli = veh && veh.cls === 'heli', tank = veh && veh.cls === 'tank';
    const lk = S.look || { y: 0, p: 0 }, fov = (first ? 70 : 66) + Math.min(14, (S.speed || 0) * 9);
    const k = Math.tan(fov * Math.PI / 360), pd = (W / 2) / k;
    const px = veh ? veh.x : me.x, py = veh ? veh.y : me.y;
    let eh, cd, cx, cy;
    const A = camA + (first && veh ? lk.y : 0), dX = Math.cos(A), dY = Math.sin(A);
    if (first) {
      eh = heli ? 17 : veh ? (tank ? 8 : 6.2) : 8.6; cd = 0;
      eh += (veh ? 0 : Math.sin(me.ph * 1.1) * 0.35);
      cx = px + dX * (veh ? 3 : 0); cy = py + dY * (veh ? 3 : 0);
    } else {
      eh = heli ? 26 : veh ? 14 : 12.5; cd = heli ? 36 : veh ? 30 : 25;
      let t = 0; for (; t <= cd; t += 1.5) { const tx = (px - dX * t) / T | 0, ty = (py - dY * t) / T | 0; if (tx < 0 || ty < 0 || tx >= W_.WT || ty >= W_.HT || (W_.solid[ty * W_.WT + tx] === 1 && W_.water[ty * W_.WT + tx] === 0 && !heli)) break; }
      const cdE = heli ? cd : Math.max(5, Math.min(cd, t - 2.5));
      cx = px - dX * cdE; cy = py - dY * cdE;
    }
    const hz = (first ? H * 0.5 : clamp(H * 0.8 - eh * pd / Math.max(cd, 1), H * 0.18, H * 0.56)) + lk.p * H * 0.9;
    cam = { x: cx, y: cy, a: A, k, pd, hz, eh, W, H, dx: dX, dy: dY, px: -dY * k, py: dX * k, r: sc0 };
    const plX = cam.px, plY = cam.py, hzI = Math.floor(hz);

    ctx.imageSmoothingEnabled = false;
    drawSky(ctx, W, H, hz, S, A, pd, sc0);

    // --- пол (из текстуры карты) ---
    u32.fill(0);
    const tw = tex.w, th = tex.h, tu = tex.u32, near = 120, tsh = tex.sh, fw = tex.fw, fh = tex.fh;
    for (let y = hzI + 1; y < H; y++) {
      const p = y - hz, rd = eh * pd / p;
      if (rd > FAR) { const c = 0xff000000 | (FOG[2] << 16) | (FOG[1] << 8) | FOG[0]; for (let x = 0; x < W; x++) u32[y * W + x] = c; continue; }
      const f = Math.min(256, Math.pow(rd / FAR, 1.6) * 256) | 0, iv = 256 - f;
      const fr = FOG[0] * f, fg = FOG[1] * f, fb = FOG[2] * f;
      let wx = cx + (dX - plX) * rd, wy = cy + (dY - plY) * rd;
      const sx = 2 * plX * rd / W, sy = 2 * plY * rd / W, row = y * W, wob = rd < near;
      for (let x = 0; x < W; x++, wx += sx, wy += sy) {
        const ix = wx | 0, iy = wy | 0;
        let c, cr, cg, cb;
        if (wx < 0 || wy < 0 || ix >= fw || iy >= fh) c = 0xff201830; else c = tu[(iy >> tsh) * tw + (ix >> tsh)];
        cr = c & 255; cg = (c >> 8) & 255; cb = (c >> 16) & 255;
        if (wob && cb > cr + 50 && cb > cg + 15) { const q = ((wx * 0.9 + wy * 0.6 + tick * 0.12) % 7); if (q < 1.6) { cr += 28; cg += 34; cb += 34; if (cb > 255) cb = 255; if (cg > 255) cg = 255; if (cr > 255) cr = 255; } }
        u32[row + x] = 0xff000000 | (((cb * iv + fb) >> 8) << 16) | (((cg * iv + fg) >> 8) << 8) | ((cr * iv + fr) >> 8);
      }
    }
    // --- стены: DDA с несколькими попаданиями (низкие объекты не закрывают то, что за ними) ---
    const night = S.dark > 0.3;
    if (night) litU.fill(0);
    const solid = W_.solid, water = W_.water, WT = W_.WT, HT = W_.HT, posX = cx / T, posY = cy / T;
    const hD = [0, 0, 0, 0, 0, 0], hI = [0, 0, 0, 0, 0, 0], hS = [0, 0, 0, 0, 0, 0], hU = [0, 0, 0, 0, 0, 0], hX = [0, 0, 0, 0, 0, 0], hY = [0, 0, 0, 0, 0, 0];
    for (let x = 0; x < W; x++) {
      const cm = 2 * x / W - 1, rx = dX + plX * cm, ry = dY + plY * cm;
      let mx = posX | 0, my = posY | 0;
      const ddx = Math.abs(1 / (rx || 1e-9)), ddy = Math.abs(1 / (ry || 1e-9));
      let stX, stY, sdX, sdY;
      if (rx < 0) { stX = -1; sdX = (posX - mx) * ddx; } else { stX = 1; sdX = (mx + 1 - posX) * ddx; }
      if (ry < 0) { stY = -1; sdY = (posY - my) * ddy; } else { stY = 1; sdY = (my + 1 - posY) * ddy; }
      let side = 0, nh = 0, inside = true, lastH = 0;
      for (let n = 0; n < 90 && nh < HN; n++) {
        if (sdX < sdY) { sdX += ddx; mx += stX; side = 0; } else { sdY += ddy; my += stY; side = 1; }
        const d = (side === 0 ? sdX - ddx : sdY - ddy) * T;
        if (d > FAR) break;
        let wh;
        if (mx < 0 || my < 0 || mx >= WT || my >= HT) { hI[nh] = -2; wh = 60; }
        else {
          const i = my * WT + mx;
          if (solid[i] === 1 && water[i] === 0) {
            if (inside) continue;
            wallInfo(W_, mx, my); wh = hcache[i];
            if (lastH && wh <= lastH) { lastH = wh; continue; } // внутри той же «глыбы» — пропускаем
            hI[nh] = i;
          } else { inside = false; lastH = 0; continue; }
        }
        hD[nh] = d; hS[nh] = side; hX[nh] = mx; hY[nh] = my; hU[nh] = side === 0 ? cy + d * ry : cx + d * rx; nh++;
        lastH = wh;
        const sc = pd / Math.max(d, 0.8);
        if (hz + eh * sc - wh * sc <= 0 || hI[nh - 1] === -2) break;
      }
      hc[x] = nh;
      for (let q = nh - 1; q >= 0; q--) {
        const d = hD[q], i = hI[q], bnd = i === -2;
        const wh = bnd ? 60 : hcache[i], base = bnd ? 0xff6a5a70 : wcol[i];
        const sc = pd / Math.max(d, 0.8), bot = hz + eh * sc, tp = bot - wh * sc;
        hd[x * HN + q] = d; ht[x * HN + q] = tp;
        const y0 = Math.max(0, Math.floor(tp)), y1 = Math.min(H - 1, Math.floor(bot));
        let cr = base & 255, cg = (base >> 8) & 255, cb = (base >> 16) & 255;
        const kind = bnd ? 2 : kcache[i];
        if (kind === 2 && !bnd) { cr = (cr + 205) >> 1; cg = (cg + 196) >> 1; cb = (cb + 182) >> 1; }
        const f = Math.min(256, Math.pow(d / FAR, 1.5) * 256) | 0, iv = 256 - f, u = hU[q], side2 = hS[q], mxx = hX[q], myy = hY[q];
        for (let y = y0; y <= y1; y++) {
          wallPix(kind, wh, (bot - y) / sc, u, mxx, myy, cr, cg, cb, side2, night, tick);
          u32[y * W + x] = 0xff000000 | ((((WB | 0) * iv + FOG[2] * f) >> 8) << 16) | ((((WG | 0) * iv + FOG[1] * f) >> 8) << 8) | (((WR | 0) * iv + FOG[0] * f) >> 8);
          if (WLIT && night) litU[y * W + x] = 0xff78d6ff; else if (night) litU[y * W + x] = 0;
        }
      }
    }
    bctx.putImageData(img, 0, 0);
    ctx.drawImage(buf, 0, 0);

    // --- билборды ---
    const list = [];
    const occluded = (xx, d, ya, yb) => { const ym = (ya + yb) * 0.5, n = hc[xx], o = xx * HN; for (let q = 0; q < n; q++) if (hd[o + q] < d && ht[o + q] <= ym) return true; return false; };
    const push = o => { const dx = o.x - cx, dy = o.y - cy; o.d = dx * dX + dy * dY; if (o.d > 1.5 && o.d < FAR) { o.lat = (dy * dX - dx * dY) / k; list.push(o); } };
    const frameOf = ph => ((Math.floor(ph * 2) % 8) + 8) % 8;
    const vehBoard = (v, ang, pal, cls, siren, lift) => {
      const kind = cls === 'tank' ? 'tank' : cls === 'heli' ? 'heli' : cls === 'boat' ? 'boat' : 'car';
      const rel = norm(Math.atan2(cy - v.y, cx - v.x) - ang), lat = Math.sin(ang - A), ar = Math.abs(rel);
      const view = ar < 0.55 ? 'front' : ar > 2.59 ? 'back' : 'side', flip = lat < 0, t4 = (tick >> 2) & 1;
      let im;
      if (kind === 'car') im = carArt(view, pal, cls === 'sport' || cls === 'armor' ? cls : 'normal', flip, siren ? 1 : 0, t4);
      else if (kind === 'tank') im = tankArt(view, flip, (v.v ? tick >> 1 : 0));
      else if (kind === 'heli') im = heliArt(view, flip, tick);
      else im = boatArt(view, flip, tick >> 1);
      push({ x: v.x, y: v.y, img: im, su: kind === 'car' ? 0.5 : 0.5, lift: lift || 0 });
    };
    const P = S.pal || {}, D = S.D;
    for (const c of S.cars) vehBoard(c, c.a, c.pal, c.cls, c.cls === 'cop', 0);
    for (const c of S.traffic) vehBoard(c, c.d * Math.PI / 2, c.col, 'car', false, 0);
    for (const c of S.cops) vehBoard(c, c.a, c.pal, c.cls === 'armor' ? 'armor' : 'car', true, 0);
    for (const e of S.ems) vehBoard(e, e.a, e.pal, 'car', true, 0);
    for (const w of S.wrecks) { vehBoard(w, w.a, P.burnt, 'car', false, 0); if ((tick >> 2) % 2) push({ x: w.x, y: w.y, rect: '#ff8a3a', w: 3, h: 3, lift: 8 }); }
    if (veh && !first) vehBoard(veh, veh.a, veh.pal, veh.cls, veh.cls === 'cop', veh.cls === 'heli' ? 10 : 0);
    for (const p of S.peds) {
      if (p.st === 'down') { push({ x: p.x, y: p.y, img: lyingArt(p.pal), su: 0.31, lift: 0 }); continue; }
      const hunter = p.cop || p.gang, ang = hunter ? Math.atan2(me.y - p.y, me.x - p.x) : p.d * Math.PI / 2, back = Math.cos(ang - A) > 0;
      const moving = hunter ? Math.hypot(me.x - p.x, me.y - p.y) > 28 : true;
      push({ x: p.x, y: p.y, img: pedArt(p.pal, moving ? frameOf(p.ph) : -1, back, p.cop ? 'cop' : 'ped', p.flee > 0 ? 1 : 0, hunter ? 1 : 0, 0), su: 0.31, lift: 0 });
    }
    if (!first && !veh && !(me.inv > 0 && (tick >> 2) % 2)) {
      const pal = { h: '#3a2418', s: '#f2c9a0', c: '#ff4f9a', p: '#2f3f6a' };
      push({ x: me.x, y: me.y, img: pedArt(pal, me.ph ? frameOf(me.ph) : -1, true, 'me', 0, me.wpn ? 1 : 0, S.firing && me.cd > 0 ? 1 : 0), su: 0.31, lift: 0, nolimit: true });
    }
    for (const an of S.animals) {
      const d = D.AN[an.k], flip = (an.face * -Math.sin(A)) < 0;
      const hop = an.st === 'down' ? 0 : Math.abs(Math.sin(tick * 0.28 + an.x)) * (an.flee > 0 ? 1.8 : 0.7);
      push({ x: an.x, y: an.y, img: rowsBig('A' + an.k + (flip ? 1 : 0), d.spr, d.pal, 2, flip), su: 0.55, lift: hop - (an.st === 'down' ? 1 : 0) });
    }
    for (const it of S.items) {
      const bob = 3 + Math.sin(tick / 8 + it.t) * 1.2;
      const pal = it.kind === 'heart' ? { x: '#ff4f6d' } : { g: '#e8e8f0', y: '#ffd23f', o: '#c28a2a', b: '#4fc3ff', c: '#2fa86a', w: '#f4f4f8', r: '#e8453a' };
      push({ x: it.x, y: it.y, img: rowsBig('I' + it.kind, it.kind === 'heart' ? D.HEART : D.ITEM_ICO[it.kind], pal, 3, false), su: 0.5, lift: bob });
    }
    for (const b of S.barrels) {
      const im = art('B' + b.kind + (b.target ? 1 : 0), 12, 16, g => {
        if (b.kind === 'pump') { R_(g, '#c0362e', 1, 1, 10, 15); R_(g, '#e8453a', 1, 1, 8, 15); R_(g, '#fff', 3, 3, 6, 5); R_(g, '#222', 4, 4, 4, 2); R_(g, '#222', 4, 11, 4, 5); R_(g, '#ffd23f', 1, 9, 10, 1); }
        else { const c = b.target ? '#ffd23f' : '#e83a3a'; R_(g, sh(c, 0.7), 1, 1, 10, 15); R_(g, c, 1, 1, 7, 15); R_(g, 'rgba(255,255,255,.35)', 2, 2, 2, 13); R_(g, '#222', 1, 4, 10, 1); R_(g, '#222', 1, 11, 10, 1); R_(g, '#555', 1, 0, 10, 1); }
      });
      push({ x: b.x, y: b.y, img: im, su: 0.65, lift: 0 });
    }
    for (const p of W_.pois) {
      const dx = p.x - cx, dy = p.y - cy; if (dx * dx + dy * dy > 190 * 190) continue;
      const col = (p.type === 'house' && S.houses.includes(p.label)) ? '#8dff7a' : (D.POI_COL[p.type] || '#fff');
      const im = art('Q' + p.type + col, 24, 24, g => { g.fillStyle = 'rgba(10,8,30,.88)'; g.beginPath(); g.arc(12, 12, 11.5, 0, TAU); g.fill(); g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(12, 12, 10, 0, TAU); g.stroke(); g.fillStyle = col; g.font = 'bold 14px monospace'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(D.POI_SYM[p.type] || '?', 12, 13); });
      push({ x: p.x, y: p.y, img: im, su: 0.6, lift: 15 + Math.sin(tick / 12 + p.x) * 1.2, poi: true });
    }
    if (S.mission) push({ x: S.mission.tx, y: S.mission.ty, beam: '#ffd23f' });
    if (S.waypoint) push({ x: S.waypoint.x, y: S.waypoint.y, beam: '#00e5ff' });
    for (const b of S.bullets) push({ x: b.x, y: b.y, rect: b.cop ? '#ff5a5a' : b.rocket ? '#ff8a3a' : '#fff6a0', w: b.rocket ? 4 : 1.6, h: b.rocket ? 4 : 1.6, lift: 5.5 });
    let nf = 0;
    for (const f of S.fx) { if (nf > 80) break; const dx = f.x - cx, dy = f.y - cy; if (dx * dx + dy * dy < 22000) { nf++; push({ x: f.x, y: f.y, rect: f.col, w: 1.4, h: 1.4, lift: 2 + (1 - f.life / f.max) * 5, alpha: Math.max(0, f.life / f.max) }); } }
    for (const b of S.booms) { const rr = 4 + b.t * 0.75; push({ x: b.x, y: b.y, disc: rr, t: b.t, lift: rr * 0.7 }); }

    list.sort((p, q) => q.d - p.d);
    ctx.save();
    for (const s of list) {
      const sc = pd / s.d, sx = W / 2 * (1 + s.lat / s.d), ground = hz + eh * sc, lift = (s.lift || 0) * sc;
      if (s.beam) {
        const bw2 = Math.max(2, 4 * sc), x0 = Math.round(sx - bw2 / 2), x1 = Math.round(sx + bw2 / 2), yt = Math.max(0, Math.round(ground - 120 * sc)), yb = Math.min(H, Math.round(ground));
        ctx.fillStyle = s.beam; ctx.globalAlpha = 0.38 + Math.sin(tick / 6) * 0.08;
        for (let xx = Math.max(0, x0); xx < Math.min(W, x1); xx++) if (!occluded(xx, s.d, yt, yb)) ctx.fillRect(xx, yt, 1, yb - yt);
        ctx.globalAlpha = 1; continue;
      }
      if (s.disc) {
        const rr = s.disc * sc, cxx = Math.round(sx), cyy = Math.round(ground - lift), xi = clamp(cxx, 0, W - 1);
        if (s.d > 3 && occluded(xi, s.d, cyy, cyy)) continue;
        const col = s.t < 6 ? '#ffffff' : s.t < 14 ? '#ffd23f' : s.t < 20 ? '#ff8a3a' : '#774433';
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cxx, cyy, Math.min(rr, 90), 0, TAU); ctx.fill();
        if (s.t < 16) { ctx.fillStyle = '#ff4f2a'; ctx.beginPath(); ctx.arc(cxx, cyy, Math.max(1, Math.min(rr, 90) - 3 * sc0), 0, TAU); ctx.fill(); }
        continue;
      }
      if (s.rect) {
        const w2 = Math.max(sc0, s.w * sc), h2 = Math.max(sc0, s.h * sc), xi = clamp(Math.round(sx), 0, W - 1), yy = Math.round(ground - lift - h2 / 2);
        if (occluded(xi, s.d, yy, yy)) continue;
        ctx.globalAlpha = s.alpha === undefined ? 1 : s.alpha; ctx.fillStyle = s.rect;
        ctx.fillRect(Math.round(sx - w2 / 2), yy, Math.ceil(w2), Math.ceil(h2)); ctx.globalAlpha = 1; continue;
      }
      const im = s.img, sw = im.width * s.su * sc, shh = im.height * s.su * sc;
      if (sw > W * 3 || (s.poi && s.d < 16)) continue;
      if (s.poi) ctx.globalAlpha = s.d < 45 ? 0.55 : 1;
      const x0 = sx - sw / 2, yb = ground - lift, yt = yb - shh;
      const xa = Math.max(0, Math.floor(x0)), xb = Math.min(W, Math.ceil(x0 + sw));
      let run = -1;
      for (let xx = xa; xx <= xb; xx++) {
        const vis = xx < xb && (s.nolimit || s.poi || !occluded(xx, s.d, yt, yb));
        if (vis && run < 0) run = xx;
        else if (!vis && run >= 0) {
          const fa = (run - x0) / sw * im.width, fb = (xx - x0) / sw * im.width;
          ctx.drawImage(im, fa, 0, Math.max(0.01, fb - fa), im.height, run, yt, xx - run, shh);
          run = -1;
        }
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // --- оверлей: логические координаты 160×144 ---
    ctx.save(); ctx.scale(sc0, sc0);
    const Wl = W / sc0;
    if (first) overlay(ctx, Wl, 144, S, hz / sc0);
    else { const cxh = Math.round(Wl / 2), cyh = Math.round(hz / sc0); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(cxh - 3, cyh, 2, 1); ctx.fillRect(cxh + 2, cyh, 2, 1); ctx.fillRect(cxh, cyh - 3, 1, 2); ctx.fillRect(cxh, cyh + 2, 1, 2); }
    if (S.boost) { ctx.strokeStyle = 'rgba(180,240,255,.5)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < 14; i++) { const ax = (i * 37 + tick * 11) % Wl, ay = (i * 53) % 144, L = 10 + (i % 4) * 5; const dxs = (ax - Wl / 2) / Wl, dys = (ay - 72) / 144; ctx.moveTo(ax, ay); ctx.lineTo(ax + dxs * L, ay + dys * L); } ctx.stroke(); }
    if (S.hurt > 0) { ctx.fillStyle = 'rgba(255,40,60,' + (S.hurt / 40) + ')'; ctx.fillRect(0, 0, Wl, 144); }
    ctx.restore();
  }

  function overlay(ctx, W, H, S, hz) {
    const veh = S.veh, me = S.me;
    if (veh) {
      const cls = veh.cls, col = (veh.pal && veh.pal.P) || '#333';
      ctx.fillStyle = '#0c0c14'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(16, 0); ctx.lineTo(4, H * 0.62); ctx.lineTo(0, H * 0.62); ctx.fill();
      ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W - 16, 0); ctx.lineTo(W - 4, H * 0.62); ctx.lineTo(W, H * 0.62); ctx.fill();
      if (cls === 'tank') { ctx.fillRect(0, 0, W, 10); ctx.fillRect(0, H - 22, W, 22); ctx.fillStyle = '#2e3826'; ctx.fillRect(W / 2 - 3, H - 40, 6, 20); ctx.fillStyle = '#4a5a3d'; ctx.fillRect(0, H - 14, W, 14); return; }
      if (cls === 'heli') { ctx.strokeStyle = '#0c0c14'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(W / 2, H * 1.25, H * 0.95, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); ctx.fillStyle = '#14141c'; ctx.fillRect(0, H - 14, W, 14); return; }
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(W * 0.2, H - 17); ctx.lineTo(W * 0.8, H - 17); ctx.lineTo(W * 0.97, H); ctx.lineTo(W * 0.03, H); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(W * 0.2, H - 17, W * 0.6, 2);
      ctx.fillStyle = '#12121b'; ctx.fillRect(0, H - 9, W, 9);
      const st = clamp((S.steer || 0), -1, 1) * 0.9, wx = W / 2, wy = H - 3;
      ctx.strokeStyle = '#2a2a38'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(wx, wy, 14, 7, st, 0, TAU); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(wx - 14 * Math.cos(st), wy - 14 * Math.sin(st) * 0.5); ctx.lineTo(wx + 14 * Math.cos(st), wy + 14 * Math.sin(st) * 0.5); ctx.stroke();
      if (cls !== 'boat') { const kmh = Math.round((S.speed || 0) * 95); ctx.fillStyle = '#0a0a12'; ctx.fillRect(W - 34, H - 19, 30, 11); ctx.fillStyle = kmh > 110 ? '#ff6f6f' : '#8dff7a'; ctx.font = 'bold 8px monospace'; ctx.textBaseline = 'top'; ctx.fillText(String(kmh).padStart(3, ' ') + 'км/ч'.slice(0, 0), W - 32, H - 17); ctx.fillStyle = '#9aa'; ctx.font = '4px monospace'; ctx.fillText('KM/H', W - 15, H - 12); }
      return;
    }
    const w = me.wpn, kick = me.cd > 0 && S.firing ? 2 : 0, bob = Math.sin(me.ph * 1.1) * 1.2, bx = W - 52 - kick, by = H - 20 + Math.abs(bob) + kick;
    if (!w) {
      ctx.fillStyle = '#f2c9a0'; ctx.fillRect(W / 2 - 18, H - 7 + Math.abs(bob) - (me.cd > 0 ? 6 : 0), 9, 8); ctx.fillRect(W / 2 + 9, H - 7 + Math.abs(bob), 9, 8);
    } else if (w === 'rpg') {
      ctx.fillStyle = '#4a5a3d'; ctx.fillRect(bx - 18, by - 2, 56, 9); ctx.fillStyle = '#2e3826'; ctx.fillRect(bx - 22, by - 3, 8, 11); ctx.fillStyle = '#f2c9a0'; ctx.fillRect(bx + 12, by + 6, 8, 8);
    } else {
      const len = w === 'shotgun' ? 36 : w === 'smg' ? 26 : 18;
      ctx.fillStyle = '#2a2a32'; ctx.fillRect(bx, by, len, 6); ctx.fillStyle = '#3c3c48'; ctx.fillRect(bx, by - 2, len * 0.8, 2); ctx.fillStyle = '#6a4a2a'; ctx.fillRect(bx + 3, by + 6, 6, 10);
      ctx.fillStyle = '#f2c9a0'; ctx.fillRect(bx + 1, by + 10, 8, 8);
      if (me.cd > 0 && S.firing) { ctx.fillStyle = '#fff3a0'; ctx.fillRect(bx - 3, by - 3, 5, 8); ctx.fillStyle = '#ff9a3a'; ctx.fillRect(bx - 6, by - 1, 4, 4); }
    }
    ctx.fillStyle = 'rgba(255,255,255,.85)'; const cxh = Math.round(W / 2), cyh = Math.round(hz);
    ctx.fillRect(cxh - 3, cyh, 2, 1); ctx.fillRect(cxh + 2, cyh, 2, 1); ctx.fillRect(cxh, cyh - 3, 1, 2); ctx.fillRect(cxh, cyh + 2, 1, 2);
  }

  function project(x, y, z) {
    const dx = x - cam.x, dy = y - cam.y, d = dx * cam.dx + dy * cam.dy;
    if (d < 1.5) return null;
    const lat = (dy * cam.dx - dx * cam.dy) / cam.k, sc = cam.pd / d;
    return { x: cam.W / 2 * (1 + lat / d), y: cam.hz + (cam.eh - (z || 0)) * sc, d };
  }
  // подсветка после затемнения (ночь): горящие окна, фонари, мигалки, взрывы (в пикселях экрана)
  function lightPass(ctx, S, a) {
    const r = cam.r;
    if (litCtx && S.dark > 0.3) { litCtx.putImageData(lit, 0, 0); ctx.globalAlpha = 0.95; ctx.drawImage(litCv, 0, 0); ctx.globalAlpha = 1; }
    if (a <= 0.02) return;
    ctx.globalCompositeOperation = 'lighter';
    const g = (x, y, rad, col, al) => { if (rad < 1.5) return; const gr = ctx.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalAlpha = Math.min(1, al); ctx.fillStyle = gr; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2); };
    for (const L of S.W_.lights) {
      const dx = L.x - cam.x, dy = L.y - cam.y; if (dx * dx + dy * dy > 200 * 200) continue;
      const p = project(L.x, L.y, 22); if (p && p.x > -40 && p.x < cam.W + 40) g(p.x, p.y, Math.min(36 * r, L.r * 0.5 * cam.pd / p.d), L.c, 0.55 * a);
    }
    for (const c of S.cops) { const p = project(c.x, c.y, 8); if (p) g(p.x, p.y, Math.min(30 * r, 12 * cam.pd / p.d), (S.tick >> 2) % 2 ? '#ff3355' : '#3399ff', 0.7); }
    for (const b of S.booms) { const p = project(b.x, b.y, 6); if (p) g(p.x, p.y, Math.min(120 * r, 40 * cam.pd / p.d), '#ffb060', 0.6); }
    if (S.veh) { // фары машины
      const gy = cam.hz + cam.eh * cam.pd / 50; g(cam.W / 2, Math.min(cam.H, gy), 95 * r, '#fff2c8', 0.34 * a);
    } else g(cam.W / 2, Math.min(cam.H, cam.hz + cam.eh * cam.pd / 30), 60 * r, '#fff0c0', 0.3 * a);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  const reset = () => { camInit = false; };
  // данные тайла для GL-движка: высота, тип (0 дерево, 1 барьер, 2 здание), цвет, высота из карты
  function tileInfo(W_, mx, my) { prep(W_); const i = wallInfo(W_, mx, my); return { h: hcache[i], k: kcache[i], c: wcol[i], hm: W_.hm ? W_.hm[i] : 0 }; }
  return { render, project, lightPass, reset, overlay, tileInfo, get cam() { return cam; } };
})();
