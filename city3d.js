// Псевдо-3D (рейкастинг) отрисовка «Свободного города»: вид от 1-го и от 3-го лица.
// Симуляция живёт в city.js (2D), здесь только камера, стены, пол, спрайты-билборды и оверлеи.
const City3D = (() => {
  const T = 8, FAR = 300, FOG = [186, 212, 238], TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const norm = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
  const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + (c || 0) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  let tex = null, hcache = null, wcol = null, lastW = null;
  let buf = null, u32 = null, img = null, bw = 0, bh = 0, lit = null, litU = null, litCv = null, litCtx = null, zb = null;
  let cam = { x: 0, y: 0, a: 0, k: 0.65, pd: 120, hz: 70, eh: 8, W: 160, H: 144, dx: 1, dy: 0, px: 0, py: 1 };
  let camA = 0, camInit = false, lastVeh = null;
  const cache = new Map();
  let off = null;

  function prep(W_) {
    if (tex && tex.src === W_.canvas) return;
    const c = W_.canvas, id = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    tex = { src: c, u32: new Uint32Array(id.data.buffer), w: c.width, h: c.height };
    hcache = new Uint8Array(W_.WT * W_.HT); wcol = new Uint32Array(W_.WT * W_.HT);
  }
  function setupBuf(W, H) {
    if (buf && bw === W && bh === H) return;
    bw = W; bh = H; buf = document.createElement('canvas'); buf.width = W; buf.height = H;
    img = buf.getContext('2d').createImageData(W, H); u32 = new Uint32Array(img.data.buffer);
    litCv = document.createElement('canvas'); litCv.width = W; litCv.height = H; litCtx = litCv.getContext('2d');
    lit = litCtx.createImageData(W, H); litU = new Uint32Array(lit.data.buffer);
    zb = new Float32Array(W);
  }
  // высота и цвет стены клетки (считаются из верхней текстуры карты один раз)
  function wallInfo(W_, mx, my) {
    const i = my * W_.WT + mx;
    if (hcache[i]) return i;
    const px = mx * T + 4, py = my * T + 4, c = tex.u32[py * tex.w + px];
    const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
    let h;
    if ((r << 16 | g << 8 | b) === 0x7a7a88) h = 7;                        // разделитель трассы
    else if (g > r + 10 && g > b + 10) h = 14 + (hash(mx, my, 1) * 6 | 0); // деревья и кусты
    else h = 30 + (hash(mx >> 2, my >> 2, 7) * 6 | 0) * 6;                  // здания разной высоты
    hcache[i] = h; wcol[i] = c; return i;
  }

  function art(key, w, h, fn) {
    let c = cache.get(key);
    if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); cache.set(key, c); if (cache.size > 900) cache.clear(); }
    return c;
  }
  function rowsImg(key, rows, pal, flip) {
    return art(key, rows[0].length, rows.length, g => {
      for (let r = 0; r < rows.length; r++) { const row = flip ? [...rows[r]].reverse().join('') : rows[r]; for (let c = 0; c < row.length; c++) { const ch = row[c]; if (ch !== '.' && pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(c, r, 1, 1); } } }
    });
  }
  const R_ = (g, col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  function vehImg(kind, view, pal, flip, siren, tk) {
    const key = 'v' + kind + view + (pal ? pal.P + pal.p : '') + (flip ? 1 : 0) + siren + (siren ? tk : 0);
    const side = view === 'side', w = kind === 'tank' ? (side ? 19 : 10) : kind === 'heli' ? (side ? 20 : 14) : side ? 16 : 9, h = 10;
    return art(key, w, h, g => {
      g.save(); if (flip && side) { g.translate(w, 0); g.scale(-1, 1); }
      if (kind === 'tank') {
        if (side) { R_(g, '#252a22', 0, 6, 16, 4); R_(g, '#3a4230', 1, 7, 14, 2); R_(g, '#4a5a3d', 1, 3, 14, 4); R_(g, '#5e704e', 5, 1, 6, 3); R_(g, '#2e3826', 10, 2, 9, 2); }
        else { R_(g, '#252a22', 0, 5, 3, 5); R_(g, '#252a22', 7, 5, 3, 5); R_(g, '#4a5a3d', 2, 4, 6, 5); R_(g, '#5e704e', 2, 1, 6, 4); if (view === 'front') R_(g, '#2e3826', 4, 2, 2, 3); }
      } else if (kind === 'heli') {
        const ra = (tk * 0.65) % 3.14;
        if (side) { R_(g, '#3c4a3e', 0, 4, 8, 2); R_(g, '#4e6350', 7, 4, 10, 5); R_(g, '#80d8ff', 13, 5, 4, 3); R_(g, '#14141c', 7, 9, 10, 1); R_(g, '#14141c', 11, 2, 1, 2); R_(g, 'rgba(225,238,255,.8)', 1 + Math.abs(Math.sin(ra)) * 3, 2, 17 - Math.abs(Math.sin(ra)) * 6, 1); }
        else { R_(g, '#4e6350', 3, 4, 8, 5); R_(g, '#80d8ff', 4, 5, 6, 3); R_(g, '#14141c', 2, 9, 10, 1); R_(g, '#14141c', 6, 2, 2, 2); R_(g, 'rgba(225,238,255,.8)', 0, 2, 14, 1); }
      } else if (kind === 'boat') {
        if (side) { R_(g, '#f4f8ff', 0, 6, 16, 3); R_(g, '#00c4ff', 3, 4, 7, 2); R_(g, '#dfe8f5', 12, 7, 4, 1); }
        else { R_(g, '#f4f8ff', 1, 6, 7, 3); R_(g, '#00c4ff', 3, 4, 3, 2); }
      } else {
        const P = pal.P, p = pal.p, W = pal.W, D = pal.D;
        if (side) {
          R_(g, P, 0, 5, 16, 3); R_(g, p, 0, 5, 16, 1); R_(g, P, 4, 2, 8, 3); R_(g, W, 5, 3, 6, 2); R_(g, P, 8, 3, 1, 2);
          R_(g, D, 2, 7, 4, 3); R_(g, D, 11, 7, 4, 3); R_(g, '#9a9aa8', 3, 8, 2, 1); R_(g, '#9a9aa8', 12, 8, 2, 1);
          R_(g, pal.Y, 15, 5, 1, 2); R_(g, pal.R, 0, 5, 1, 2);
          if (siren) { R_(g, tk ? '#ff3355' : '#3399ff', 6, 0, 2, 2); R_(g, tk ? '#3399ff' : '#ff3355', 8, 0, 2, 2); }
        } else {
          R_(g, P, 0, 5, 9, 3); R_(g, p, 0, 5, 9, 1); R_(g, P, 1, 2, 7, 3); R_(g, W, 2, 3, 5, 2); R_(g, D, 0, 7, 2, 3); R_(g, D, 7, 7, 2, 3);
          if (view === 'front') { R_(g, pal.Y, 0, 6, 2, 1); R_(g, pal.Y, 7, 6, 2, 1); R_(g, D, 3, 6, 3, 1); } else { R_(g, pal.R, 0, 6, 2, 1); R_(g, pal.R, 7, 6, 2, 1); R_(g, '#eee', 3, 7, 3, 1); }
          if (siren) { R_(g, tk ? '#ff3355' : '#3399ff', 2, 0, 2, 2); R_(g, tk ? '#3399ff' : '#ff3355', 5, 0, 2, 2); }
        }
      }
      g.restore();
    });
  }

  // ---- основной вызов ----
  function render(ctx, W, H, S) {
    const me = S.me, veh = S.veh, W_ = S.W_, first = S.mode === 'first', tick = S.tick;
    prep(W_); setupBuf(W, H);
    // --- камера ---
    const a = veh ? veh.a : me.a;
    if (!camInit || veh !== lastVeh || !veh) { camA = a; camInit = true; }
    lastVeh = veh;
    if (veh) camA += norm(a - camA) * (first ? 0.4 : 0.16);
    const heli = veh && veh.cls === 'heli', tank = veh && veh.cls === 'tank';
    const k = Math.tan((first ? 70 : 66) * Math.PI / 360), pd = (W / 2) / k;
    const px = veh ? veh.x : me.x, py = veh ? veh.y : me.y;
    let eh, cd, cx, cy;
    const A = camA, dX = Math.cos(A), dY = Math.sin(A);
    if (first) {
      eh = heli ? 17 : veh ? (tank ? 8 : 6.2) : 8.6; cd = 0;
      eh += (veh ? 0 : Math.sin(me.ph * 1.1) * 0.35);
      cx = px + dX * (veh ? 3 : 0); cy = py + dY * (veh ? 3 : 0);
    } else {
      eh = heli ? 26 : veh ? 14 : 12.5; cd = heli ? 36 : veh ? 30 : 25;
      let t = 0; for (; t <= cd; t += 1.5) { const tx = (px - dX * t) / T | 0, ty = (py - dY * t) / T | 0; if (tx < 0 || ty < 0 || tx >= W_.WT || ty >= W_.HT || (W_.solid[ty * W_.WT + tx] === 1 && W_.water[ty * W_.WT + tx] === 0)) break; }
      const cdE = heli ? cd : Math.max(5, Math.min(cd, t - 2.5));
      cx = px - dX * cdE; cy = py - dY * cdE;
    }
    const hz = first ? H * 0.5 : clamp(H * 0.8 - eh * pd / Math.max(cd, 1), H * 0.18, H * 0.56);
    cam = { x: cx, y: cy, a: A, k, pd, hz, eh, W, H, dx: dX, dy: dY, px: -dY * k, py: dX * k };
    const plX = cam.px, plY = cam.py;
    const hzI = Math.floor(hz);

    // --- небо ---
    const top = [70, 130, 210];
    for (let y = 0; y <= Math.min(H - 1, hzI); y++) {
      const t = clamp(y / Math.max(1, hz), 0, 1), r = top[0] + (FOG[0] - top[0]) * t, g = top[1] + (FOG[1] - top[1]) * t, b = top[2] + (FOG[2] - top[2]) * t;
      const c = 0xff000000 | (b << 16) | (g << 8) | r;
      for (let x = 0; x < W; x++) u32[y * W + x] = c;
    }
    // --- пол (из текстуры карты) ---
    const tw = tex.w, th = tex.h, tu = tex.u32;
    for (let y = hzI + 1; y < H; y++) {
      const p = y - hz, rd = eh * pd / p;
      if (rd > FAR) { const c = 0xff000000 | (FOG[2] << 16) | (FOG[1] << 8) | FOG[0]; for (let x = 0; x < W; x++) u32[y * W + x] = c; continue; }
      const f = Math.min(256, Math.pow(rd / FAR, 1.6) * 256) | 0, iv = 256 - f;
      const fr = FOG[0] * f, fg = FOG[1] * f, fb = FOG[2] * f;
      let wx = cx + (dX - plX) * rd, wy = cy + (dY - plY) * rd;
      const sx = 2 * plX * rd / W, sy = 2 * plY * rd / W, row = y * W;
      for (let x = 0; x < W; x++, wx += sx, wy += sy) {
        const ix = wx | 0, iy = wy | 0;
        let c;
        if (wx < 0 || wy < 0 || ix >= tw || iy >= th) c = 0xff201830; else c = tu[iy * tw + ix];
        u32[row + x] = 0xff000000 | ((((c >> 16 & 255) * iv + fb) >> 8) << 16) | ((((c >> 8 & 255) * iv + fg) >> 8) << 8) | (((c & 255) * iv + fr) >> 8);
      }
    }
    // --- стены (DDA по клеткам) ---
    const night = S.dark > 0.3;
    if (night) litU.fill(0);
    const solid = W_.solid, water = W_.water, WT = W_.WT, HT = W_.HT;
    const posX = cx / T, posY = cy / T;
    for (let x = 0; x < W; x++) {
      const cm = 2 * x / W - 1, rx = dX + plX * cm, ry = dY + plY * cm;
      let mx = posX | 0, my = posY | 0;
      const ddx = Math.abs(1 / (rx || 1e-9)), ddy = Math.abs(1 / (ry || 1e-9));
      let stX, stY, sdX, sdY;
      if (rx < 0) { stX = -1; sdX = (posX - mx) * ddx; } else { stX = 1; sdX = (mx + 1 - posX) * ddx; }
      if (ry < 0) { stY = -1; sdY = (posY - my) * ddy; } else { stY = 1; sdY = (my + 1 - posY) * ddy; }
      let side = 0, hit = -1, inside = true, dist = FAR;
      for (let n = 0; n < 72; n++) {
        if (sdX < sdY) { sdX += ddx; mx += stX; side = 0; } else { sdY += ddy; my += stY; side = 1; }
        const d = ((side === 0 ? sdX - ddx : sdY - ddy)) * T;
        if (d > FAR) break;
        if (mx < 0 || my < 0 || mx >= WT || my >= HT) { hit = -2; dist = d; break; }
        const i = my * WT + mx;
        if (solid[i] === 1 && water[i] === 0) { if (inside) continue; hit = i; dist = d; break; } else inside = false;
      }
      zb[x] = dist;
      if (hit === -1) continue;
      let wh, base, mxx = mx, myy = my;
      if (hit === -2) { wh = 40; base = 0xff6a5a70; } else { wallInfo(W_, mx, my); wh = hcache[hit]; base = wcol[hit]; }
      const sc = pd / Math.max(dist, 0.8), bot = hz + eh * sc, tp = bot - wh * sc;
      const y0 = Math.max(0, Math.floor(tp)), y1 = Math.min(H - 1, Math.floor(bot));
      const u = (side === 0 ? (cy + dist * ry) : (cx + dist * rx));
      let r = base & 255, g = (base >> 8) & 255, b = (base >> 16) & 255;
      const tree = wh < 20 && wh > 8, barrier = wh === 7;
      if (!tree && !barrier && hit !== -2) { r = (r + 205) >> 1; g = (g + 196) >> 1; b = (b + 182) >> 1; }
      const shade = side ? 0.72 : 0.95, f = Math.min(256, Math.pow(dist / FAR, 1.5) * 256) | 0, iv = 256 - f;
      const wu = ((u % 6) + 6) % 6, wcell = Math.floor(u / 6);
      for (let y = y0; y <= y1; y++) {
        const v = (bot - y) / sc;
        let rr = r, gg = g, bb = b;
        if (tree) {
          const n = hash(Math.floor(u * 1.5), Math.floor(v * 1.5), mxx + myy);
          const s2 = 0.7 + n * 0.45 - (1 - Math.min(1, v / wh)) * 0.0; rr *= s2; gg *= s2; bb *= s2;
          if (v < 2.5) { rr = 70; gg = 48; bb = 30; } // ствол
        } else if (!barrier) {
          if (v > 6 && v < wh - 5) {
            const wv = v % 9;
            if (wu > 1.4 && wu < 4.6 && wv > 3 && wv < 7.2) {
              const on = night && hash(mxx * 3 + Math.floor(u / 6), myy, Math.floor(v / 9)) > 0.45;
              if (on) { litU[y * W + x] = 0xff78d6ff; rr = 255; gg = 214; bb = 120; } else { rr = 46; gg = 66; bb = 98; }
              if (!on && wv < 4) { rr += 40; gg += 40; bb += 40; }
            }
          }
          if (v < 1.6) { rr *= 0.7; gg *= 0.7; bb *= 0.7; }
          if (v > wh - 1.8) { rr *= 0.78; gg *= 0.78; bb *= 0.78; }
        }
        const sd = (tree || barrier) ? shade : shade;
        rr *= sd; gg *= sd; bb *= sd;
        u32[y * W + x] = 0xff000000 | ((((bb | 0) * iv + FOG[2] * f) >> 8) << 16) | ((((gg | 0) * iv + FOG[1] * f) >> 8) << 8) | (((rr | 0) * iv + FOG[0] * f) >> 8);
      }
    }
    buf.getContext('2d').putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buf, 0, 0);
    // звёзды
    if (S.dark > 0.35) {
      ctx.fillStyle = '#fff'; ctx.globalAlpha = clamp((S.dark - 0.35) * 2, 0, 1);
      for (let i = 0; i < 46; i++) {
        const az = (i * 2.399) % TAU, el = ((i * 0.618) % 1) * hz * 0.92, sx = W / 2 + norm(az - A) * pd;
        if (sx >= 0 && sx < W) ctx.fillRect(Math.round(sx), Math.round(el), 1, 1);
      }
      ctx.globalAlpha = 1;
    }

    // --- билборды ---
    const list = [];
    const camAng = (x, y) => Math.atan2(cam.y - y, cam.x - x);
    const push = (o) => { const dx = o.x - cx, dy = o.y - cy; o.d = dx * dX + dy * dY; if (o.d > 1.5 && o.d < FAR) { o.lat = (dy * dX - dx * dY) / k; list.push(o); } };
    const vehBoard = (v, ang, pal, cls, siren, extraLift) => {
      const kind = cls === 'tank' ? 'tank' : cls === 'heli' ? 'heli' : cls === 'boat' ? 'boat' : 'car';
      const rel = norm(camAng(v.x, v.y) - ang), lat = Math.sin(ang - A), ar = Math.abs(rel);
      const view = ar < 0.55 ? 'front' : ar > 2.59 ? 'back' : 'side';
      const flip = lat < 0;
      const im = vehImg(kind, view, pal, flip, siren ? 1 : 0, (tick >> 2) & 1);
      push({ x: v.x, y: v.y, img: im, su: kind === 'heli' ? 1.15 : 1, lift: extraLift || 0 });
    };
    const P = S.pal || {};
    for (const c of S.cars) vehBoard(c, c.a, c.pal, c.cls, c.cls === 'cop', 0);
    for (const c of S.traffic) vehBoard(c, c.d * Math.PI / 2, c.col, 'car', false, 0);
    for (const c of S.cops) vehBoard(c, c.a, c.pal, 'cop', true, 0);
    for (const e of S.ems) vehBoard(e, e.a, e.pal, 'car', true, 0);
    for (const w of S.wrecks) { vehBoard(w, w.a, P.burnt, 'car', false, 0); if ((tick >> 2) % 2) push({ x: w.x, y: w.y, rect: '#ff8a3a', w: 3, h: 3, lift: 8 }); }
    if (veh && !first) vehBoard(veh, veh.a, veh.pal, veh.cls, veh.cls === 'cop', veh.cls === 'heli' ? 10 : 0);
    // пешеходы
    const D = S.D;
    for (const p of S.peds) {
      if (p.st === 'down') { push({ x: p.x, y: p.y, img: rowsImg('L' + p.pal.c + p.pal.p + p.pal.h, D.LYING, p.pal), su: 1.3, lift: 0 }); continue; }
      const leg = Math.floor(p.ph) % 2, key = 'P' + p.pal.h + p.pal.s + p.pal.c + p.pal.p + leg + (p.cop ? 1 : 0) + (p.flee > 0 ? 1 : 0);
      const im = art(key, 5, 7, g => {
        const pal = p.pal, rows = D.PED.concat(D.LEG[leg]);
        for (let r = 0; r < rows.length; r++) for (let c = 0; c < 5; c++) { const ch = rows[r][c]; if (ch !== '.') { g.fillStyle = pal[ch]; g.fillRect(c, r, 1, 1); } }
        if (p.cop) { g.fillStyle = '#ffd23f'; g.fillRect(2, 0, 1, 1); }
      });
      push({ x: p.x, y: p.y, img: im, su: 1.4, lift: 0 });
    }
    if (!first && !veh && !(me.inv > 0 && (tick >> 2) % 2)) {
      const pal = { h: '#3a2418', s: '#f2c9a0', c: '#ff4f9a', p: '#2f3f6a' }, leg = Math.floor(me.ph) % 2;
      const im = art('ME' + leg + (me.wpn ? 1 : 0), 7, 7, g => {
        const rows = D.PED.concat(D.LEG[leg]);
        for (let r = 0; r < rows.length; r++) for (let c = 0; c < 5; c++) { const ch = rows[r][c]; if (ch !== '.') { g.fillStyle = pal[ch]; g.fillRect(c, r, 1, 1); } }
        if (me.wpn) { g.fillStyle = '#cfd2e0'; g.fillRect(5, 3, 2, 1); }
      });
      push({ x: me.x, y: me.y, img: im, su: 1.4, lift: 0, nolimit: true });
    }
    for (const an of S.animals) {
      const d = D.AN[an.k], flip = (an.face * -Math.sin(A)) < 0 ? true : false, key = 'A' + an.k + (flip ? 1 : 0);
      push({ x: an.x, y: an.y, img: rowsImg(key, d.spr, d.pal, flip), su: 1.15, lift: an.st === 'down' ? -1 : 0, low: an.st === 'down' });
    }
    // предметы и объекты
    for (const it of S.items) {
      const bob = 3 + Math.sin(tick / 8 + it.t) * 1.2;
      if (it.kind === 'heart') push({ x: it.x, y: it.y, img: rowsImg('Hh', D.HEART, { x: '#ff4f6d' }), su: 1.2, lift: bob });
      else push({ x: it.x, y: it.y, img: rowsImg('I' + it.kind, D.ITEM_ICO[it.kind], { g: '#e8e8f0', y: '#ffd23f', o: '#c28a2a', b: '#4fc3ff', c: '#2fa86a' }), su: 1.5, lift: bob });
    }
    for (const b of S.barrels) {
      const im = art('B' + b.kind + (b.target ? 1 : 0), 6, 7, g => {
        if (b.kind === 'pump') { R_(g, '#e8453a', 0, 0, 6, 7); R_(g, '#fff', 1, 1, 4, 3); R_(g, '#222', 2, 5, 2, 2); }
        else { R_(g, b.target ? '#ffd23f' : '#e83a3a', 0, 0, 6, 7); R_(g, '#222', 0, 2, 6, 1); R_(g, '#222', 0, 5, 6, 1); }
      });
      push({ x: b.x, y: b.y, img: im, su: 1.3, lift: 0 });
    }
    for (const p of W_.pois) {
      const dx = p.x - cx, dy = p.y - cy; if (dx * dx + dy * dy > 190 * 190) continue;
      const col = (p.type === 'house' && S.houses.includes(p.label)) ? '#8dff7a' : (D.POI_COL[p.type] || '#fff');
      const im = art('Q' + p.type + col, 11, 11, g => { g.fillStyle = 'rgba(10,8,30,.85)'; g.beginPath(); g.arc(5.5, 5.5, 5.5, 0, TAU); g.fill(); g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.arc(5.5, 5.5, 4.8, 0, TAU); g.stroke(); g.fillStyle = col; g.font = 'bold 8px monospace'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(D.POI_SYM[p.type] || '?', 5.5, 6.2); });
      push({ x: p.x, y: p.y, img: im, su: 1.25, lift: 15 + Math.sin(tick / 12 + p.x) * 1.2, poi: true });
    }
    // маяки миссии / GPS
    if (S.mission) push({ x: S.mission.tx, y: S.mission.ty, beam: '#ffd23f' });
    if (S.waypoint) push({ x: S.waypoint.x, y: S.waypoint.y, beam: '#00e5ff' });
    for (const b of S.bullets) push({ x: b.x, y: b.y, rect: b.cop ? '#ff5a5a' : b.rocket ? '#ff8a3a' : '#fff6a0', w: b.rocket ? 4 : 2, h: b.rocket ? 4 : 2, lift: 5.5 });
    let nf = 0;
    for (const f of S.fx) { if (nf > 70) break; const dx = f.x - cx, dy = f.y - cy; if (dx * dx + dy * dy < 22000) { nf++; push({ x: f.x, y: f.y, rect: f.col, w: 1.6, h: 1.6, lift: 2 + (1 - f.life / f.max) * 5, alpha: Math.max(0, f.life / f.max) }); } }
    for (const b of S.booms) { const r = 4 + b.t * 0.75; push({ x: b.x, y: b.y, disc: r, t: b.t, lift: r * 0.7 }); }

    list.sort((p, q) => q.d - p.d);
    ctx.save();
    for (const s of list) {
      const sc = pd / s.d;
      const sx = W / 2 * (1 + s.lat / s.d), ground = hz + eh * sc, lift = (s.lift || 0) * sc;
      if (s.beam) {
        const bw2 = Math.max(2, 4 * sc), x0 = Math.round(sx - bw2 / 2), x1 = Math.round(sx + bw2 / 2), yt = Math.max(0, Math.round(ground - 120 * sc)), yb = Math.min(H, Math.round(ground));
        ctx.fillStyle = s.beam; ctx.globalAlpha = 0.38 + Math.sin(tick / 6) * 0.08;
        for (let xx = Math.max(0, x0); xx < Math.min(W, x1); xx++) if (zb[xx] > s.d) ctx.fillRect(xx, yt, 1, yb - yt);
        ctx.globalAlpha = 1; continue;
      }
      if (s.disc) {
        const rr = s.disc * sc, cxx = Math.round(sx), cyy = Math.round(ground - lift), xi = clamp(cxx, 0, W - 1);
        if (zb[xi] < s.d && s.d > 3) continue;
        const col = s.t < 6 ? '#ffffff' : s.t < 14 ? '#ffd23f' : s.t < 20 ? '#ff8a3a' : '#774433';
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cxx, cyy, Math.min(rr, 60), 0, TAU); ctx.fill();
        if (s.t < 16) { ctx.fillStyle = '#ff4f2a'; ctx.beginPath(); ctx.arc(cxx, cyy, Math.max(1, Math.min(rr, 60) - 3), 0, TAU); ctx.fill(); }
        continue;
      }
      if (s.rect) {
        const w2 = Math.max(1, s.w * sc), h2 = Math.max(1, s.h * sc), xi = clamp(Math.round(sx), 0, W - 1);
        if (zb[xi] < s.d) continue;
        ctx.globalAlpha = s.alpha === undefined ? 1 : s.alpha; ctx.fillStyle = s.rect;
        ctx.fillRect(Math.round(sx - w2 / 2), Math.round(ground - lift - h2 / 2), Math.ceil(w2), Math.ceil(h2)); ctx.globalAlpha = 1; continue;
      }
      const im = s.img, sw = im.width * s.su * sc, sh = im.height * s.su * sc;
      if (sw > W * 3 || (s.poi && s.d < 16)) continue;
      if (s.poi) ctx.globalAlpha = s.d < 45 ? 0.55 : 1;
      const x0 = sx - sw / 2, yb = ground - lift, yt = yb - sh;
      const xa = Math.max(0, Math.floor(x0)), xb = Math.min(W, Math.ceil(x0 + sw));
      let run = -1;
      for (let xx = xa; xx <= xb; xx++) {
        const vis = xx < xb && (s.nolimit || s.poi || zb[xx] > s.d);
        if (vis && run < 0) run = xx;
        else if (!vis && run >= 0) {
          const fa = (run - x0) / sw * im.width, fb = (xx - x0) / sw * im.width;
          ctx.drawImage(im, fa, 0, Math.max(0.01, fb - fa), im.height, run, yt, xx - run, sh);
          run = -1;
        }
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // --- оверлей от 1-го лица / прицел ---
    if (first) overlay(ctx, W, H, S, hz);
    else {
      const cxh = Math.round(W / 2), cyh = Math.round(hz);
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(cxh - 3, cyh, 2, 1); ctx.fillRect(cxh + 2, cyh, 2, 1); ctx.fillRect(cxh, cyh - 3, 1, 2); ctx.fillRect(cxh, cyh + 2, 1, 2);
    }
  }

  function overlay(ctx, W, H, S, hz) {
    const veh = S.veh, me = S.me, tick = S.tick;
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
      return;
    }
    // оружие
    const w = me.wpn, kick = me.cd > 0 && S.firing ? 2 : 0, bob = Math.sin(me.ph * 1.1) * 1.2, bx = W - 52 - kick, by = H - 20 + Math.abs(bob) + kick;
    ctx.save();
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
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.85)'; const cxh = Math.round(W / 2), cyh = Math.round(hz);
    ctx.fillRect(cxh - 3, cyh, 2, 1); ctx.fillRect(cxh + 2, cyh, 2, 1); ctx.fillRect(cxh, cyh - 3, 1, 2); ctx.fillRect(cxh, cyh + 2, 1, 2);
  }

  function project(x, y, z) {
    const dx = x - cam.x, dy = y - cam.y, d = dx * cam.dx + dy * cam.dy;
    if (d < 1.5) return null;
    const lat = (dy * cam.dx - dx * cam.dy) / cam.k, sc = cam.pd / d;
    return { x: cam.W / 2 * (1 + lat / d), y: cam.hz + (cam.eh - (z || 0)) * sc, d };
  }
  // подсветка после затемнения (ночь): горящие окна, фонари, мигалки, взрывы
  function lightPass(ctx, S, a) {
    if (litCtx && S.dark > 0.3) { litCtx.putImageData(lit, 0, 0); ctx.globalAlpha = 0.95; ctx.drawImage(litCv, 0, 0); ctx.globalAlpha = 1; }
    if (a <= 0.02) return;
    ctx.globalCompositeOperation = 'lighter';
    const g = (x, y, r, col, al) => { if (r < 1.5) return; const gr = ctx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalAlpha = Math.min(1, al); ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
    for (const L of S.W_.lights) {
      const dx = L.x - cam.x, dy = L.y - cam.y; if (dx * dx + dy * dy > 200 * 200) continue;
      const p = project(L.x, L.y, 22); if (p && p.x > -30 && p.x < cam.W + 30) g(p.x, p.y, Math.min(36, L.r * 0.5 * cam.pd / p.d), L.c, 0.55 * a);
    }
    for (const c of S.cops) { const p = project(c.x, c.y, 8); if (p) g(p.x, p.y, Math.min(30, 12 * cam.pd / p.d), (S.tick >> 2) % 2 ? '#ff3355' : '#3399ff', 0.7); }
    for (const b of S.booms) { const p = project(b.x, b.y, 6); if (p) g(p.x, p.y, Math.min(120, 40 * cam.pd / p.d), '#ffb060', 0.6); }
    // световой круг у игрока/машины
    const gx = cam.W / 2, gy = cam.hz + cam.eh * cam.pd / (S.veh ? 40 : 30);
    g(gx, Math.min(cam.H, gy), S.veh ? 80 : 56, S.veh ? '#fff2c8' : '#fff0c0', 0.3 * a);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  const reset = () => { camInit = false; };
  return { render, project, lightPass, reset, get cam() { return cam; } };
})();
