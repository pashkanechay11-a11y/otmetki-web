/* «Голоса долины 3D» 2.0 — атмосферная 3D-игра от 1-го лица в стиле Voices of the Void.
   HD WebGL с антиалиасингом, 128px текстурами с мипмапами, огромной долиной 520×520 м,
   8 радиотелескопами, обсерваторией Alpha Base, подстанцией, бункером «Сектор-4», хижиной,
   вышкой, кратером зонда, каменным кругом, квадроциклом (ATV) и 6-главным сюжетом «Сигнал из пустоты». */
const Void3D = (() => {
  'use strict';
  const TAU = Math.PI * 2, WORLD = 260, SAVE_KEY = 'nm-void3d-save-v1';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  let mounted = false, raf = 0, last = 0, state = 'title', fs = false, fsHideT = 0;
  let glcv, hudcv, gl, hctx, over, prog, texAtlas;
  let staticBuf, staticCount = 0, dynBuf, dynVerts;
  let uLoc = {}, aLoc = {};
  let tick = 0, clock = 18.4, score = 0, signalsDone = 0, mute = false;
  let player, atv, dishes = [], pois = {}, colliders = [], anomalies = [], beam = null;
  let story = { ch: 0, step: 0, done: false };
  let freeTask = null, radio = null, radioT = 0, msg = null, msgT = 0;
  let audioCtx = null;
  const keys = { left: false, right: false, up: false, down: false, boost: false, ax: 0, ay: 0 };
  let lookId = null, lookX = 0, lookY = 0;

  // ---- HD процедурный атлас текстур (1024×512: 8×4 плиток по 128×128 px, мипмапы + LINEAR) ----
  const AT_COLS = 8, AT_ROWS = 4, AT_TILE = 128;
  function buildAtlas() {
    const c = document.createElement('canvas'); c.width = AT_COLS * AT_TILE; c.height = AT_ROWS * AT_TILE;
    const g = c.getContext('2d');
    const tile = (idx, fn) => {
      const tx = (idx % AT_COLS) * AT_TILE, ty = Math.floor(idx / AT_COLS) * AT_TILE;
      g.save(); g.translate(tx, ty); g.beginPath(); g.rect(0, 0, AT_TILE, AT_TILE); g.clip(); fn(g); g.restore();
    };
    const grain = (g, base, c1, c2, step, n) => {
      g.fillStyle = base; g.fillRect(0, 0, AT_TILE, AT_TILE);
      for (let i = 0; i < (n || 420); i++) {
        const x = Math.floor(hash(i * 17 + base.charCodeAt(1), step) * AT_TILE);
        const y = Math.floor(hash(i * 31 + step, base.charCodeAt(2)) * AT_TILE);
        g.fillStyle = i % 2 ? c1 : c2;
        g.fillRect(x, y, step, step);
      }
    };
    // 0: лесная трава и хвоя на земле
    tile(0, g => {
      grain(g, '#2d452a', '#233821', '#3b5935', 3, 900);
      for (let i = 0; i < 160; i++) {
        const x = hash(i * 7, 1) * 128, y = hash(i * 11, 2) * 128;
        g.fillStyle = i % 3 ? 'rgba(65,98,54,.55)' : 'rgba(52,44,32,.45)';
        g.fillRect(x, y, 2, 6);
      }
    });
    // 1: грунтовая/гравийная дорога
    tile(1, g => {
      grain(g, '#574f45', '#474037', '#6c6356', 3, 850);
      g.fillStyle = 'rgba(28,24,20,.22)'; g.fillRect(14, 0, 18, 128); g.fillRect(96, 0, 18, 128);
      for (let i = 0; i < 90; i++) { g.fillStyle = '#7e7568'; g.fillRect(hash(i, 9) * 126, hash(i, 19) * 126, 2, 2); }
    });
    // 2: бетонные плиты обсерватории (Source Engine стиль)
    tile(2, g => {
      grain(g, '#838a91', '#747b82', '#929aa1', 3, 700);
      g.strokeStyle = 'rgba(24,28,32,.45)'; g.lineWidth = 2;
      g.strokeRect(2, 2, 124, 124); g.beginPath(); g.moveTo(0, 64); g.lineTo(128, 64); g.moveTo(64, 0); g.lineTo(64, 128); g.stroke();
      const grd = g.createLinearGradient(0, 92, 0, 128); grd.addColorStop(0, 'rgba(24,30,26,0)'); grd.addColorStop(1, 'rgba(24,30,26,.36)');
      g.fillStyle = grd; g.fillRect(0, 92, 128, 36);
    });
    // 3: ржавый гофрированный металл
    tile(3, g => {
      grain(g, '#5d666e', '#4c545c', '#7a5946', 3, 600);
      for (let x = 0; x < 128; x += 12) {
        g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x, 0, 4, 128);
        g.fillStyle = 'rgba(255,255,255,.09)'; g.fillRect(x + 4, 0, 3, 128);
      }
    });
    // 4: кора сосны
    tile(4, g => {
      grain(g, '#4b3525', '#362417', '#634834', 3, 600);
      for (let x = 3; x < 128; x += 9) { g.fillStyle = 'rgba(20,11,6,.4)'; g.fillRect(x, 0, 3, 128); }
    });
    // 5: густая хвоя сосны
    tile(5, g => {
      grain(g, '#1e3e27', '#142c1b', '#2b5636', 3, 1000);
      for (let i = 0; i < 180; i++) {
        g.fillStyle = i % 2 ? '#2f5e3b' : '#132a1a';
        g.fillRect(hash(i * 5, 3) * 124, hash(i * 13, 4) * 124, 5, 2);
      }
    });
    // 6: панели радиотелескопа (тарелки)
    tile(6, g => {
      grain(g, '#c2cbd4', '#aeb8c2', '#d4dde6', 3, 500);
      g.strokeStyle = 'rgba(42,50,60,.4)'; g.lineWidth = 2;
      for (let i = 0; i <= 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); }
    });
    // 7: тёплое светящееся окно с рамой
    tile(7, g => {
      g.fillStyle = '#202730'; g.fillRect(0, 0, 128, 128);
      const gr = g.createRadialGradient(64, 64, 8, 64, 64, 68);
      gr.addColorStop(0, '#fff7dc'); gr.addColorStop(0.65, '#ffe094'); gr.addColorStop(1, '#d89b48');
      g.fillStyle = gr; g.fillRect(10, 10, 108, 108);
      g.fillStyle = '#202730'; g.fillRect(60, 0, 8, 128); g.fillRect(0, 60, 128, 8);
    });
    // 8: красный корпус (квадроцикл / маяк)
    tile(8, g => {
      grain(g, '#c03434', '#9e2626', '#dc4b4b', 3, 400);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 12, 128, 10);
    });
    // 9: деревянные доски (хижина / вышка)
    tile(9, g => {
      grain(g, '#745236', '#5e4028', '#8a6544', 3, 650);
      for (let y = 0; y < 128; y += 22) { g.fillStyle = 'rgba(22,12,6,.48)'; g.fillRect(0, y, 128, 3); }
    });
    // 10: тёмный асфальт / крыша / шины
    tile(10, g => grain(g, '#2c3037', '#22252b', '#3b4049', 3, 650));
    // 11: вода озера
    tile(11, g => {
      grain(g, '#18374a', '#112938', '#224c64', 4, 500);
      g.fillStyle = 'rgba(150,210,240,.16)';
      for (let y = 10; y < 128; y += 20) g.fillRect((y * 3) % 40, y, 56, 3);
    });
    // 12: зелёный CRT-экран терминала / сервера
    tile(12, g => {
      g.fillStyle = '#182026'; g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#0e3624'; g.fillRect(12, 14, 104, 68);
      g.fillStyle = '#48ff98';
      for (let y = 22; y < 74; y += 10) g.fillRect(18, y, 36 + (y % 44), 4);
      g.fillStyle = '#ff4b5c'; g.fillRect(18, 94, 14, 14);
      g.fillStyle = '#48ff98'; g.fillRect(42, 94, 14, 14);
      g.fillStyle = '#ffd23f'; g.fillRect(66, 94, 14, 14);
    });
    // 13: древний камень монолита с голубыми рунами
    tile(13, g => {
      grain(g, '#2f353d', '#23282e', '#3f4650', 3, 600);
      g.strokeStyle = '#52e5ff'; g.lineWidth = 4;
      g.strokeRect(28, 22, 72, 84);
      g.beginPath(); g.arc(64, 64, 22, 0, TAU); g.moveTo(64, 22); g.lineTo(64, 106); g.stroke();
    });
    // 14: светящееся ядро зонда / аномалии (бирюзово-золотое)
    tile(14, g => {
      const gr = g.createRadialGradient(64, 64, 6, 64, 64, 64);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, '#52f0ff'); gr.addColorStop(1, '#1d5c8c');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    });
    // 15: жёлто-чёрная предупреждающая полоса (подстанция / бункер)
    tile(15, g => {
      g.fillStyle = '#d4a62a'; g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#222428';
      for (let i = -128; i < 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i - 48, 128); g.lineTo(i - 64, 128); g.fill(); }
    });
    return c;
  }

  // ---- рельеф большой долины (520×520 м) ----
  function terrainH(x, z) {
    const d0 = Math.hypot(x, z);
    if (d0 < 26) return 0; // ровная площадка вокруг Alpha Base
    const bowl = clamp((d0 - 26) / 140, 0, 1);
    const hills = (Math.sin(x * 0.028) * Math.cos(z * 0.026) * 6.5 + Math.sin(x * 0.068 + z * 0.052) * 2.1) * bowl;
    const rim = Math.max(0, (d0 - 185) * 0.24);
    const dp = Math.hypot(x - 78, z - 88);
    const pond = dp < 34 ? -2.8 * (1 - dp / 34) : 0;
    const dc = Math.hypot(x + 128, z - 122);
    const crater = dc < 18 ? -2.4 * (1 - dc / 18) : 0;
    return hills + rim + pond + crater;
  }
  function isRoad(x, z) {
    if (Math.hypot(x, z) < 20) return true;
    const targets = dishes.concat([pois.substation, pois.bunker, pois.cabin]);
    for (const d of targets) {
      if (!d) continue;
      const l2 = d.x * d.x + d.z * d.z;
      const t = clamp((x * d.x + z * d.z) / l2, 0, 1);
      if (Math.hypot(x - t * d.x, z - t * d.z) < 4.2) return true;
    }
    return false;
  }

  // ---- сборщик вершин (pos3, nrm3, uv2, tile1, em1 -> 10 floats) ----
  const STRIDE = 10;
  class Mesh {
    constructor(cap) { this.a = new Float32Array((cap || 16384) * STRIDE); this.n = 0; }
    grow() { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    v(x, y, z, nx, ny, nz, u, v, tile, em) {
      if ((this.n + 1) * STRIDE > this.a.length) this.grow();
      const a = this.a, o = this.n * STRIDE;
      a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = nx; a[o + 4] = ny; a[o + 5] = nz;
      a[o + 6] = u; a[o + 7] = v; a[o + 8] = tile; a[o + 9] = em || 0;
      this.n++;
    }
    quad(p0, p1, p2, p3, n, tile, u1, v1, em) {
      u1 = u1 || 1; v1 = v1 || 1;
      this.v(p0[0], p0[1], p0[2], n[0], n[1], n[2], 0, 0, tile, em);
      this.v(p1[0], p1[1], p1[2], n[0], n[1], n[2], u1, 0, tile, em);
      this.v(p2[0], p2[1], p2[2], n[0], n[1], n[2], u1, v1, tile, em);
      this.v(p0[0], p0[1], p0[2], n[0], n[1], n[2], 0, 0, tile, em);
      this.v(p2[0], p2[1], p2[2], n[0], n[1], n[2], u1, v1, tile, em);
      this.v(p3[0], p3[1], p3[2], n[0], n[1], n[2], 0, v1, tile, em);
    }
    tri(p0, p1, p2, n, tile, em) {
      this.v(p0[0], p0[1], p0[2], n[0], n[1], n[2], 0.5, 0, tile, em);
      this.v(p1[0], p1[1], p1[2], n[0], n[1], n[2], 0, 1, tile, em);
      this.v(p2[0], p2[1], p2[2], n[0], n[1], n[2], 1, 1, tile, em);
    }
    box(cx, y0, cz, sx, sy, sz, tile, em, yaw) {
      const c = Math.cos(yaw || 0), s = Math.sin(yaw || 0), hx = sx / 2, hz = sz / 2;
      const pt = (lx, ly, lz) => [cx + lx * c - lz * s, y0 + ly, cz + lx * s + lz * c];
      const nrm = (nx, ny, nz) => [nx * c - nz * s, ny, nx * s + nz * c];
      const b00 = pt(-hx, 0, -hz), b10 = pt(hx, 0, -hz), b11 = pt(hx, 0, hz), b01 = pt(-hx, 0, hz);
      const t00 = pt(-hx, sy, -hz), t10 = pt(hx, sy, -hz), t11 = pt(hx, sy, hz), t01 = pt(-hx, sy, hz);
      this.quad(t00, t10, t11, t01, nrm(0, 1, 0), tile, 1, 1, em);
      this.quad(b00, b01, b11, b10, nrm(0, -1, 0), tile, 1, 1, em);
      this.quad(b01, b11, t11, t01, nrm(0, 0, 1), tile, 1, 1, em);
      this.quad(b10, b00, t00, t10, nrm(0, 0, -1), tile, 1, 1, em);
      this.quad(b11, b10, t10, t11, nrm(1, 0, 0), tile, 1, 1, em);
      this.quad(b00, b01, t01, t00, nrm(-1, 0, 0), tile, 1, 1, em);
    }
    cyl(cx, y0, cz, rb, rt, h, seg, tile, em) {
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, am = (a0 + a1) / 2;
        const p0 = [cx + Math.cos(a0) * rb, y0, cz + Math.sin(a0) * rb];
        const p1 = [cx + Math.cos(a1) * rb, y0, cz + Math.sin(a1) * rb];
        const p2 = [cx + Math.cos(a1) * rt, y0 + h, cz + Math.sin(a1) * rt];
        const p3 = [cx + Math.cos(a0) * rt, y0 + h, cz + Math.sin(a0) * rt];
        this.quad(p0, p1, p2, p3, [Math.cos(am), 0.15, Math.sin(am)], tile, 1, 1, em);
      }
    }
    cone(cx, y0, cz, r, h, seg, tile, em) {
      const apex = [cx, y0 + h, cz];
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, am = (a0 + a1) / 2;
        this.tri(apex, [cx + Math.cos(a0) * r, y0, cz + Math.sin(a0) * r], [cx + Math.cos(a1) * r, y0, cz + Math.sin(a1) * r], [Math.cos(am), 0.4, Math.sin(am)], tile, em);
      }
    }
    // настоящая вогнутая 12-сегментная спутниковая тарелка
    dishBowl(cx, cy, cz, r, seg, tile) {
      const center = [cx, cy, cz];
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, am = (a0 + a1) / 2;
        const m0 = [cx + Math.cos(a0) * r * 0.55, cy + r * 0.18, cz + Math.sin(a0) * r * 0.55];
        const m1 = [cx + Math.cos(a1) * r * 0.55, cy + r * 0.18, cz + Math.sin(a1) * r * 0.55];
        const e0 = [cx + Math.cos(a0) * r, cy + r * 0.48, cz + Math.sin(a0) * r];
        const e1 = [cx + Math.cos(a1) * r, cy + r * 0.48, cz + Math.sin(a1) * r];
        this.tri(center, m0, m1, [0, 1, 0], tile, 0);
        this.quad(m0, m1, e1, e0, [-Math.cos(am) * 0.4, 0.9, -Math.sin(am) * 0.4], tile, 1, 1, 0);
      }
    }
    // гладкая сфера (октаэдр-сфера для аномалий и ядра зонда)
    orb(cx, cy, cz, r, tile, em) {
      const top = [cx, cy + r, cz], bot = [cx, cy - r, cz], seg = 8;
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, am = (a0 + a1) / 2;
        const p0 = [cx + Math.cos(a0) * r, cy, cz + Math.sin(a0) * r];
        const p1 = [cx + Math.cos(a1) * r, cy, cz + Math.sin(a1) * r];
        this.tri(top, p0, p1, [Math.cos(am), 0.7, Math.sin(am)], tile, em);
        this.tri(bot, p1, p0, [Math.cos(am), -0.7, Math.sin(am)], tile, em);
      }
    }
    clear() { this.n = 0; }
  }

  // ---- построение огромного мира долины ----
  function buildWorldMesh() {
    dishes = [
      { id: 'ALPHA', x: 0, z: -115, fixed: true },
      { id: 'BRAVO', x: 112, z: -72, fixed: true },
      { id: 'CHARLIE', x: 138, z: 48, fixed: true },
      { id: 'DELTA', x: -18, z: 142, fixed: true },
      { id: 'ECHO', x: -135, z: 54, fixed: true },
      { id: 'FOXTROT', x: -118, z: -84, fixed: true },
      { id: 'GOLF', x: 64, z: -158, fixed: true },
      { id: 'HOTEL', x: -70, z: -155, fixed: true }
    ];
    pois = {
      base: { x: 0, z: -4.8, name: 'ALPHA BASE' },
      substation: { x: 76, z: -18, name: 'ПОДСТАНЦИЯ' },
      watchtower: { x: 46, z: -96, name: 'ПОЖАРНАЯ ВЫШКА' },
      cabin: { x: 44, z: 86, name: 'ХИЖИНА У ОЗЕРА' },
      bunker: { x: -86, z: -18, name: 'БУНКЕР СЕКТОР-4' },
      crater: { x: -128, z: 122, name: 'КРАТЕР ЗОНДА' },
      circle: { x: 134, z: 134, name: 'КАМЕННЫЙ КРУГ' }
    };
    colliders = [];
    const M = new Mesh(64000);

    // 1) Рельефная сетка (96×96 квадратов -> гладкие холмы!)
    const N = 92, STEP = (WORLD * 2) / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x0 = -WORLD + i * STEP, z0 = -WORLD + j * STEP, x1 = x0 + STEP, z1 = z0 + STEP;
      const h00 = terrainH(x0, z0), h10 = terrainH(x1, z0), h11 = terrainH(x1, z1), h01 = terrainH(x0, z1);
      const xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, hm = (h00 + h10 + h11 + h01) / 4;
      const tile = hm < -0.55 ? 11 : isRoad(xm, zm) ? 1 : 0;
      const nx = (h00 - h10) / STEP, nz = (h00 - h01) / STEP, nl = Math.hypot(nx, 1, nz);
      M.quad([x0, h00, z0], [x1, h10, z0], [x1, h11, z1], [x0, h01, z1], [nx / nl, 1 / nl, nz / nl], tile, 1, 1, 0);
    }

    // 2) Обсерватория ALPHA BASE (главная база в центре)
    M.box(0, 0, -12, 18, 5.6, 12, 2, 0, 0);
    M.box(0, 5.6, -12, 19, 0.5, 13, 10, 0, 0);
    M.box(-4.5, 6.1, -13, 6.5, 3.6, 6.5, 2, 0, 0);
    M.cyl(-4.5, 9.7, -13, 3.1, 2.2, 2.2, 10, 6, 0); // купол обсерватории
    M.cyl(6.2, 6.1, -11, 0.35, 0.15, 8.5, 6, 3, 0);  // мачта связи
    M.orb(6.2, 14.8, -11, 0.45, 8, 1);               // красный маяк
    // навес гаража справа
    M.box(13.5, 3.6, -10, 7.5, 0.4, 8, 3, 0, 0);
    for (const [gx, gz] of [[10.2, -6.5], [16.8, -6.5], [16.8, -13.5]]) M.cyl(gx, 0, gz, 0.2, 0.2, 3.6, 6, 3, 0);
    // окна и терминал
    M.box(-4.5, 2.1, -5.9, 4.2, 2.2, 0.2, 7, 0.92, 0);
    M.box(4.5, 2.1, -5.9, 4.2, 2.2, 0.2, 7, 0.92, 0);
    M.box(-4.5, 7.0, -9.7, 3.6, 1.8, 0.2, 7, 0.92, 0);
    M.box(0, 0, -5.4, 1.6, 2.2, 0.8, 12, 0.95, 0);   // главный терминал
    M.cyl(10, 0, -3, 0.22, 0.16, 7.2, 6, 3, 0); M.orb(10, 7.4, -3, 0.55, 7, 1);
    colliders.push({ x: 0, z: -12, rx: 9.2, rz: 6.2 });

    // 3) 8 гигантских радиотелескопов с вогнутыми тарелками
    for (const d of dishes) {
      const y0 = terrainH(d.x, d.z); d.y = y0;
      M.box(d.x, y0 - 0.6, d.z, 6.0, 2.4, 6.0, 2, 0, 0);
      M.cyl(d.x, y0 + 1.8, d.z, 1.7, 1.2, 9.5, 10, 3, 0);
      M.dishBowl(d.x, y0 + 11.2, d.z, 6.8, 12, 6);
      M.cyl(d.x, y0 + 11.4, d.z, 0.25, 0.15, 5.2, 6, 3, 0);
      M.orb(d.x, y0 + 16.8, d.z, 0.5, 8, 1);
      M.box(d.x, y0, d.z + 3.4, 1.5, 2.2, 0.9, 12, 0.95, 0);
      colliders.push({ x: d.x, z: d.z, rx: 3.4, rz: 3.4 });
    }

    // 4) Подстанция (восток)
    {
      const p = pois.substation, y0 = terrainH(p.x, p.z); p.y = y0;
      M.box(p.x, y0 - 0.5, p.z, 10, 3.6, 8, 2, 0, 0);
      M.box(p.x, y0 + 3.1, p.z, 10.4, 0.4, 8.4, 15, 0, 0);
      M.cyl(p.x - 3, y0 + 3.5, p.z, 0.7, 0.7, 2.6, 8, 3, 0);
      M.cyl(p.x + 3, y0 + 3.5, p.z, 0.7, 0.7, 2.6, 8, 3, 0);
      M.box(p.x, y0, p.z + 4.4, 1.6, 2.2, 0.8, 12, 0.95, 0);
      colliders.push({ x: p.x, z: p.z, rx: 5.2, rz: 4.2 });
    }
    // 5) Пожарная вышка (северо-восток)
    {
      const p = pois.watchtower, y0 = terrainH(p.x, p.z); p.y = y0;
      for (const [ox, oz] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) M.cyl(p.x + ox, y0 - 0.6, p.z + oz, 0.25, 0.22, 13, 6, 9, 0);
      M.box(p.x, y0 + 12.4, p.z, 6, 3.6, 6, 9, 0, 0);
      M.box(p.x, y0 + 13.4, p.z + 3.05, 3.6, 1.5, 0.15, 7, 0.9, 0);
      M.cone(p.x, y0 + 16.0, p.z, 4.6, 2.4, 4, 10, 0);
      colliders.push({ x: p.x, z: p.z, rx: 2.6, rz: 2.6 });
    }
    // 6) Хижина у озера (юго-восток)
    {
      const p = pois.cabin, y0 = terrainH(p.x, p.z); p.y = y0;
      M.box(p.x, y0 - 0.5, p.z, 8, 3.8, 6.2, 9, 0, -0.2);
      M.box(p.x, y0 + 3.3, p.z, 8.8, 0.5, 7.0, 10, 0, -0.2);
      M.box(p.x, y0 + 1.4, p.z + 3.2, 2.2, 1.6, 0.2, 7, 0.9, -0.2);
      M.box(p.x + 2.4, y0, p.z + 3.6, 1.2, 1.1, 0.8, 12, 0.9, 0); // стол с дневником
      colliders.push({ x: p.x, z: p.z, rx: 4.2, rz: 3.4 });
    }
    // 7) Бункер «Сектор-4» (запад)
    {
      const p = pois.bunker, y0 = terrainH(p.x, p.z); p.y = y0;
      M.box(p.x, y0 - 0.6, p.z, 12, 4.2, 9, 2, 0, 0.15);
      M.box(p.x, y0 + 3.6, p.z, 12.6, 0.5, 9.6, 15, 0, 0.15);
      M.box(p.x, y0, p.z + 4.8, 2.4, 3.0, 0.4, 3, 0, 0.15);
      M.box(p.x + 2.6, y0, p.z + 4.9, 1.4, 2.1, 0.7, 12, 0.95, 0.15);
      colliders.push({ x: p.x, z: p.z, rx: 6.2, rz: 4.8 });
    }
    // 8) Кратер упавшего зонда (юго-запад)
    {
      const p = pois.crater, y0 = terrainH(p.x, p.z); p.y = y0;
      M.orb(p.x, y0 + 1.6, p.z, 1.8, 14, 1);
      M.box(p.x + 2.4, y0, p.z + 1.2, 2.2, 0.5, 1.4, 3, 0, 0.6);
      M.box(p.x - 2.2, y0, p.z - 1.5, 1.8, 0.5, 1.6, 6, 0, -0.4);
    }
    // 9) Древний Каменный Круг (дальний юго-восток)
    {
      const p = pois.circle, y0 = terrainH(p.x, p.z); p.y = y0;
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * TAU, mx = p.x + Math.cos(a) * 9, mz = p.z + Math.sin(a) * 9, my = terrainH(mx, mz);
        M.box(mx, my - 0.5, mz, 1.6, 6.2, 1.2, 13, 0.65, a);
        colliders.push({ x: mx, z: mz, rx: 1.0, rz: 1.0 });
      }
      M.cyl(p.x, y0 - 0.2, p.z, 2.4, 2.0, 1.4, 8, 13, 0.7);
    }

    // 10) Густой хвойный лес (420 гладких сосен)
    for (let i = 0; i < 460; i++) {
      const a = hash(i * 13, 7) * TAU, r = 24 + Math.sqrt(hash(i * 29, 19)) * (WORLD - 34);
      const tx = Math.cos(a) * r, tz = Math.sin(a) * r;
      if (isRoad(tx, tz) || Math.hypot(tx - 78, tz - 88) < 35 || Math.hypot(tx + 128, tz - 122) < 20 || Math.hypot(tx - 134, tz - 134) < 15) continue;
      if (colliders.some(c => Math.abs(tx - c.x) < c.rx + 4.5 && Math.abs(tz - c.z) < c.rz + 4.5)) continue;
      const ty = terrainH(tx, tz), sc = 0.85 + hash(i * 41, 3) * 0.75;
      M.cyl(tx, ty - 0.5, tz, 0.42 * sc, 0.24 * sc, 3.8 * sc, 7, 4, 0);
      M.cone(tx, ty + 2.4 * sc, tz, 3.1 * sc, 5.2 * sc, 8, 5, 0);
      M.cone(tx, ty + 5.6 * sc, tz, 2.4 * sc, 4.5 * sc, 8, 5, 0);
      M.cone(tx, ty + 8.4 * sc, tz, 1.5 * sc, 3.6 * sc, 8, 5, 0);
      colliders.push({ x: tx, z: tz, rx: 0.7 * sc, rz: 0.7 * sc });
    }
    return M;
  }

  // ---- WebGL шейдеры (мипмапы + динамический фонарик + свет базы + туман) ----
  const VS = `
    attribute vec3 aPos, aNrm; attribute vec2 aUv; attribute float aTile, aEm;
    uniform mat4 uVP;
    varying vec3 vPos, vNrm; varying vec2 vUv; varying float vTile, vEm;
    void main() {
      vPos = aPos; vNrm = aNrm; vUv = aUv; vTile = aTile; vEm = aEm;
      gl_Position = uVP * vec4(aPos, 1.0);
    }`;
  const FS = `
    precision mediump float;
    uniform sampler2D uTex;
    uniform vec3 uCam, uSky, uSunDir, uSunCol, uAmb, uFlashPos, uFlashDir;
    uniform float uFlashOn, uFog;
    varying vec3 vPos, vNrm; varying vec2 vUv; varying float vTile, vEm;
    void main() {
      float ti = floor(vTile + 0.5);
      float tx = mod(ti, 8.0), ty = floor(ti / 8.0);
      vec2 uv = (vec2(tx, ty) + fract(vUv) * 0.94 + 0.03) / vec2(8.0, 4.0);
      vec3 tex = texture2D(uTex, uv).rgb;
      vec3 n = normalize(vNrm);
      float diff = max(dot(n, normalize(uSunDir)), 0.0);
      float hemi = 0.5 + 0.5 * n.y;
      vec3 light = uAmb * (0.65 + 0.35 * hemi) + uSunCol * diff;
      if (uFlashOn > 0.5) {
        vec3 toFrag = vPos - uFlashPos;
        float dist = length(toFrag);
        vec3 dir = toFrag / max(dist, 0.001);
        float spot = smoothstep(0.75, 0.96, dot(dir, normalize(uFlashDir)));
        float att = 1.0 / (1.0 + 0.011 * dist + 0.0014 * dist * dist);
        float ndl = max(dot(n, -dir), 0.25);
        light += vec3(1.0, 0.96, 0.85) * spot * att * ndl * 2.6;
      }
      // тёплый прожектор базы
      float db = length(vPos - vec3(6.0, 7.0, -4.0));
      light += vec3(1.0, 0.84, 0.58) * (1.0 / (1.0 + 0.015 * db * db)) * 1.1;
      vec3 col = mix(tex * light, tex * 1.18, vEm);
      float d = length(vPos - uCam);
      float fog = clamp(1.0 - exp(-uFog * d * d), 0.0, 1.0);
      col = mix(col, uSky, fog);
      gl_FragColor = vec4(col, 1.0);
    }`;

  function initGL() {
    gl = glcv.getContext('webgl', { antialias: true, powerPreference: 'high-performance' });
    if (!gl) return false;
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    ['aPos', 'aNrm', 'aUv', 'aTile', 'aEm'].forEach(k => aLoc[k] = gl.getAttribLocation(prog, k));
    ['uVP', 'uTex', 'uCam', 'uSky', 'uSunDir', 'uSunCol', 'uAmb', 'uFlashPos', 'uFlashDir', 'uFlashOn', 'uFog'].forEach(k => uLoc[k] = gl.getUniformLocation(prog, k));

    texAtlas = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texAtlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buildAtlas());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const mesh = buildWorldMesh();
    staticBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, staticBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.a.subarray(0, mesh.n * STRIDE), gl.STATIC_DRAW);
    staticCount = mesh.n;

    dynBuf = gl.createBuffer();
    dynVerts = new Mesh(2048);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE); // гарантирует, что ни одна грань земли, крыш или стен не исчезнет!
    return true;
  }

  function matVP(aspect, fov, eye, yaw, pitch) {
    const f = 1 / Math.tan(fov / 2), near = 0.2, far = 290, nf = 1 / (near - far);
    const P = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
    const fx = sy * cp, fy = sp, fz = -cy * cp;
    const rx = cy, ry = 0, rz = sy;
    const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
    const V = [
      rx, ux, -fx, 0, ry, uy, -fy, 0, rz, uz, -fz, 0,
      -(rx * eye[0] + ry * eye[1] + rz * eye[2]),
      -(ux * eye[0] + uy * eye[1] + uz * eye[2]),
      (fx * eye[0] + fy * eye[1] + fz * eye[2]), 1
    ];
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[c * 4 + r] = P[r] * V[c * 4] + P[r + 4] * V[c * 4 + 1] + P[r + 8] * V[c * 4 + 2] + P[r + 12] * V[c * 4 + 3];
    return { VP: out, dir: [fx, fy, fz] };
  }

  // ---- звук ----
  function beep(f1, dur, type, vol, f2) {
    if (mute) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t = audioCtx.currentTime, o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f1, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(vol || 0.04, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + dur);
    } catch (e) { /* ок */ }
  }
  function showMsg(txt, frames) { msg = txt; msgT = frames || 200; }
  function showRadio(speaker, text) { radio = { speaker, text }; radioT = 360; beep(520, 0.09, 'triangle', 0.04, 740); }

  // ---- 6-главный сюжет «Сигнал из пустоты» ----
  const STORY = [
    {
      title: 'ГЛАВА 1 · СМЕНА В ДОЛИНЕ',
      steps: [
        { target: () => ({ x: dishes[0].x, z: dishes[0].z + 3.4, label: 'Починить сервер ALPHA' }), goal: 'Поезжай к тарелке ALPHA', intro: ['ЦЕНТР СВЯЗИ', 'Добро пожаловать на Alpha Base. Возьми квадроцикл у входа и проверь сбой сервера на тарелке ALPHA.'] },
        { target: () => ({ x: pois.base.x, z: pois.base.z, label: 'Загрузить сигнал на базе' }), goal: 'Вернись на терминал базы', intro: ['ОПЕРАТОР', 'Странно… в логах ALPHA записан ритмичный импульс. Везу данные на главный терминал.'] }
      ]
    },
    {
      title: 'ГЛАВА 2 · ПОМЕХИ НА ЛИНИИ',
      steps: [
        { target: () => ({ x: pois.substation.x, z: pois.substation.z + 4.4, label: 'Перезапустить Подстанцию' }), goal: 'Почини рубильник на Подстанции', intro: ['ЦЕНТР СВЯЗИ', 'Восточная линия обесточена! Сгоняй на Подстанцию и перезапусти трансформаторы.'] },
        { target: () => ({ x: dishes[1].x, z: dishes[1].z + 3.4, label: 'Скачать сигнал BRAVO' }), goal: 'Скачай сигнал с тарелки BRAVO', intro: ['ОПЕРАТОР', 'Питание восстановлено! Тарелка BRAVO поймала мощнейший сигнал из глубины долины.'] }
      ]
    },
    {
      title: 'ГЛАВА 3 · КТО В ЛЕСУ?',
      steps: [
        { target: () => ({ x: pois.cabin.x + 2.4, z: pois.cabin.z + 3.6, label: 'Прочитать дневник у Хижины' }), goal: 'Проверь Хижину у озера', intro: ['РАДАР', 'Замечен странный силуэт у озера на юго-востоке. Прошлый оператор жил в той хижине — проверь её.'] }
      ]
    },
    {
      title: 'ГЛАВА 4 · СЕКТОР-4',
      steps: [
        { target: () => ({ x: pois.bunker.x + 2.6, z: pois.bunker.z + 4.9, label: 'Взломать терминал Бункера' }), goal: 'Доберись до Бункера «Сектор-4»', intro: ['ДНЕВНИК ОПЕРАТОРА', '«Они не из космоса. Источник под землёй. Коды доступа лежат в западном бункере Сектор-4…»'] }
      ]
    },
    {
      title: 'ГЛАВА 5 · УПАВШИЙ ЗОНД',
      steps: [
        { target: () => ({ x: pois.crater.x, z: pois.crater.z, label: 'Просканировать ядро зонда' }), goal: 'Найди Кратер зонда (юго-запад)', intro: ['ТРЕВОГА', 'Вспышка в небе! На юго-западе в лесу рухнул светящийся зонд. Осторожнее с аномалиями!'] }
      ]
    },
    {
      title: 'ГЛАВА 6 · ОТВЕТ В ПУСТОТУ',
      steps: [
        { target: () => ({ x: pois.circle.x, z: pois.circle.z, label: 'Активировать Каменный круг' }), goal: 'Активируй Каменный круг (юго-восток)', intro: ['ЯДРО ЗОНДА', 'Координаты расшифрованы: древний Каменный круг на юго-востоке — это ретранслятор!'] },
        { target: () => ({ x: pois.base.x, z: pois.base.z, label: 'Отправить ответный сигнал' }), goal: 'Финал: отправь сигнал с Alpha Base', intro: ['ОПЕРАТОР', 'Луч ушёл в небо! Осталось вернуться на Alpha Base и завершить передачу!'] }
      ]
    }
  ];

  function saveState() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ ch: story.ch, step: story.step, done: story.done, score, signalsDone })); } catch (e) { /* ок */ }
  }
  function loadState() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (s) { story = { ch: s.ch || 0, step: s.step || 0, done: !!s.done }; score = s.score || 0; signalsDone = s.signalsDone || 0; }
    } catch (e) { /* ок */ }
  }
  function currentObjective() {
    if (!story.done) {
      const ch = STORY[story.ch];
      if (ch && ch.steps[story.step]) return { ...ch.steps[story.step].target(), goal: ch.steps[story.step].goal, chapter: ch.title };
    }
    if (!freeTask) {
      const d = dishes[Math.floor(Math.random() * dishes.length)];
      freeTask = { stage: 'dish', dish: d };
    }
    if (freeTask.stage === 'dish') return { x: freeTask.dish.x, z: freeTask.dish.z + 3.4, label: 'Скачать сигнал ' + freeTask.dish.id, goal: 'Сигнал: тарелка ' + freeTask.dish.id, chapter: 'СВОБОДНЫЙ РЕЖИМ' };
    return { x: pois.base.x, z: pois.base.z, label: 'Сдать сигнал на базе', goal: 'Вернись на Alpha Base', chapter: 'СВОБОДНЫЙ РЕЖИМ' };
  }
  function advanceStory() {
    score += 150; signalsDone++;
    const ch = STORY[story.ch];
    story.step++;
    if (story.step >= ch.steps.length) {
      story.ch++; story.step = 0;
      if (story.ch >= STORY.length) {
        story.done = true; beam = { x: pois.circle.x, z: pois.circle.z };
        showRadio('ФИНАЛ СЮЖЕТА', 'Ответный сигнал ушёл в пустоту. Долина открыта для свободного исследования! (+300 очков)');
        score += 300; saveState(); beep(520, 0.25, 'triangle', 0.06, 1320); return;
      }
    }
    const nxt = STORY[story.ch].steps[story.step];
    if (story.ch === 5 && story.step === 1) beam = { x: pois.circle.x, z: pois.circle.z };
    if (story.ch === 4) clock = 22.4; // глубокая ночь для падения зонда!
    showRadio(nxt.intro[0], nxt.intro[1]);
    saveState();
    beep(600, 0.14, 'triangle', 0.06, 1180);
  }

  function resetGame(newGame) {
    if (newGame) { story = { ch: 0, step: 0, done: false }; score = 0; signalsDone = 0; saveState(); }
    else loadState();
    clock = 18.2; tick = 0; beam = story.done ? { x: pois.circle.x, z: pois.circle.z } : null; freeTask = null;
    player = { x: 0, y: 1.75, z: 4, yaw: Math.PI, pitch: -0.04, bob: 0, flash: true, bat: 100, stam: 100, inAtv: false };
    atv = { x: 11.5, z: -2.5, yaw: 0.3, v: 0 };
    anomalies = [];
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * TAU, r = 45 + Math.random() * 115;
      anomalies.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, ang: Math.random() * TAU, alive: true });
    }
    if (!story.done) {
      const s = STORY[story.ch].steps[story.step];
      showRadio(s.intro[0], s.intro[1]);
    } else showMsg('📡 СВОБОДНЫЙ РЕЖИМ · ИССЛЕДУЙ ДОЛИНУ', 180);
  }

  function hitSolid(x, z, rad) {
    if (Math.abs(x) > WORLD - 8 || Math.abs(z) > WORLD - 8) return true;
    for (const c of colliders) if (Math.abs(x - c.x) < c.rx + rad && Math.abs(z - c.z) < c.rz + rad) return true;
    return false;
  }
  function interact() {
    if (state !== 'play') return;
    if (player.inAtv) {
      player.inAtv = false;
      player.x = atv.x + Math.cos(atv.yaw) * 2.4; player.z = atv.z + Math.sin(atv.yaw) * 2.4;
      atv.v = 0; beep(240, 0.08, 'square', 0.04, 160); return;
    }
    const obj = currentObjective();
    if (obj && Math.hypot(player.x - obj.x, player.z - obj.z) < 7.5) {
      if (!story.done) { advanceStory(); return; }
      if (freeTask.stage === 'dish') { freeTask.stage = 'base'; showMsg('✓ СИГНАЛ СКАЧАН! ВЕЗИ НА БАЗУ', 180); beep(560, 0.1, 'triangle', 0.05, 1080); }
      else { signalsDone++; score += 100; freeTask = null; saveState(); showMsg('📡 СИГНАЛ ЗАГРУЖЕН (+100)', 180); beep(660, 0.12, 'triangle', 0.06, 1320); }
      return;
    }
    if (Math.hypot(player.x - pois.base.x, player.z - pois.base.z) < 6.0) {
      player.bat = 100; showMsg('🔋 ФОНАРИК ЗАРЯЖЕН НА 100%', 120); beep(760, 0.07, 'sine', 0.04, 980); return;
    }
    if (Math.hypot(player.x - atv.x, player.z - atv.z) < 5.0) {
      player.inAtv = true; player.yaw = atv.yaw; showMsg('🏍️ КВАДРОЦИКЛ · ФАРЫ ВКЛ', 120); beep(140, 0.14, 'sawtooth', 0.05, 280);
    }
  }
  function toggleFlash() { if (state === 'play') { player.flash = !player.flash; beep(player.flash ? 920 : 520, 0.03, 'square', 0.04); } }

  function step(dt) {
    tick++;
    if (fs && fsHideT > 0 && --fsHideT === 0) document.body.classList.add('fs-hide');
    if (state !== 'play') return;
    clock = (clock + dt * 0.032) % 24;
    if (msgT > 0) msgT--;
    if (radioT > 0) radioT--;

    const mx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + keys.ax;
    const my = (keys.up ? 1 : 0) - (keys.down ? 1 : 0) - keys.ay;

    if (player.inAtv) {
      const gas = clamp(my, -1, 1), steer = clamp(mx, -1, 1);
      const maxSp = keys.boost ? 28 : 20;
      if (Math.abs(gas) > 0.1) atv.v += gas * 32 * dt; else atv.v *= Math.pow(0.16, dt);
      atv.v = clamp(atv.v, -8, maxSp);
      if (Math.abs(atv.v) > 0.4) atv.yaw += steer * 2.1 * dt * (atv.v > 0 ? 1 : -1);
      const nx = atv.x + Math.sin(atv.yaw) * atv.v * dt, nz = atv.z - Math.cos(atv.yaw) * atv.v * dt;
      if (!hitSolid(nx, atv.z, 1.1)) atv.x = nx; else atv.v *= -0.3;
      if (!hitSolid(atv.x, nz, 1.1)) atv.z = nz; else atv.v *= -0.3;
      player.x = atv.x; player.z = atv.z; player.y = terrainH(atv.x, atv.z) + 2.15;
      let da = atv.yaw - player.yaw; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
      player.yaw += da * Math.min(1, dt * 4.5);
    } else {
      const len = Math.hypot(mx, my);
      const sprinting = keys.boost && player.stam > 4 && len > 0.1;
      if (sprinting) player.stam = Math.max(0, player.stam - 22 * dt); else player.stam = Math.min(100, player.stam + 15 * dt);
      const sp = (sprinting ? 12 : 7.2) * Math.min(1, len);
      if (len > 0.1) {
        const fx = Math.sin(player.yaw), fz = -Math.cos(player.yaw), rx = Math.cos(player.yaw), rz = Math.sin(player.yaw);
        const vx = (fx * my + rx * mx) / len * sp * dt, vz = (fz * my + rz * mx) / len * sp * dt;
        if (!hitSolid(player.x + vx, player.z, 0.55)) player.x += vx;
        if (!hitSolid(player.x, player.z + vz, 0.55)) player.z += vz;
        player.bob += dt * (sprinting ? 13 : 8.5);
      }
      player.y = terrainH(player.x, player.z) + 1.8 + Math.sin(player.bob) * 0.06;
    }

    if (player.flash && !player.inAtv) { player.bat = Math.max(0, player.bat - dt * 0.25); if (player.bat <= 0) player.flash = false; }
    for (const an of anomalies) {
      if (!an.alive) continue;
      an.ang += Math.sin(tick * 0.02 + an.x) * 0.02;
      an.x = clamp(an.x + Math.cos(an.ang) * 2.5 * dt, -WORLD + 20, WORLD - 20);
      an.z = clamp(an.z + Math.sin(an.ang) * 2.5 * dt, -WORLD + 20, WORLD - 20);
      if (Math.hypot(an.x - player.x, an.z - player.z) < 7) {
        an.alive = false; score += 50; saveState();
        showMsg('👁 АНОМАЛИЯ ПРОСКАНИРОВАНА (+50)', 180); beep(240, 0.25, 'sine', 0.06, 920);
      }
    }
  }

  function skyParams(h) {
    const night = h >= 20.5 || h < 5.2, dusk = (h >= 17.5 && h < 20.5) || (h >= 5.2 && h < 7.5);
    if (night) return { sky: [0.05, 0.09, 0.13], sun: [0.22, 0.28, 0.38], amb: [0.18, 0.22, 0.28], fog: 0.00022 };
    if (dusk) return { sky: [0.22, 0.24, 0.30], sun: [0.72, 0.56, 0.45], amb: [0.34, 0.36, 0.42], fog: 0.00014 };
    return { sky: [0.42, 0.52, 0.56], sun: [0.92, 0.94, 0.88], amb: [0.46, 0.52, 0.54], fog: 0.00009 };
  }
  function bindAttribs(buf) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const B = STRIDE * 4;
    gl.enableVertexAttribArray(aLoc.aPos); gl.vertexAttribPointer(aLoc.aPos, 3, gl.FLOAT, false, B, 0);
    gl.enableVertexAttribArray(aLoc.aNrm); gl.vertexAttribPointer(aLoc.aNrm, 3, gl.FLOAT, false, B, 12);
    gl.enableVertexAttribArray(aLoc.aUv); gl.vertexAttribPointer(aLoc.aUv, 2, gl.FLOAT, false, B, 24);
    gl.enableVertexAttribArray(aLoc.aTile); gl.vertexAttribPointer(aLoc.aTile, 1, gl.FLOAT, false, B, 32);
    gl.enableVertexAttribArray(aLoc.aEm); gl.vertexAttribPointer(aLoc.aEm, 1, gl.FLOAT, false, B, 36);
  }
  function render() {
    if (!gl) return;
    const W = glcv.width, H = glcv.height;
    gl.viewport(0, 0, W, H);
    const sk = skyParams(clock);
    gl.clearColor(sk.sky[0], sk.sky[1], sk.sky[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const eye = [player.x, player.y, player.z];
    const cam = matVP(W / H, 1.15, eye, player.yaw, player.pitch);
    gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texAtlas);
    gl.uniform1i(uLoc.uTex, 0); gl.uniformMatrix4fv(uLoc.uVP, false, cam.VP);
    gl.uniform3fv(uLoc.uCam, eye); gl.uniform3fv(uLoc.uSky, sk.sky);
    gl.uniform3f(uLoc.uSunDir, 0.45, 0.72, -0.5); gl.uniform3fv(uLoc.uSunCol, sk.sun); gl.uniform3fv(uLoc.uAmb, sk.amb);
    gl.uniform3fv(uLoc.uFlashPos, eye); gl.uniform3fv(uLoc.uFlashDir, cam.dir);
    gl.uniform1f(uLoc.uFlashOn, (player.flash || player.inAtv) ? 1.0 : 0.0);
    gl.uniform1f(uLoc.uFog, sk.fog);

    bindAttribs(staticBuf);
    gl.drawArrays(gl.TRIANGLES, 0, staticCount);

    dynVerts.clear();
    // детализированный 3D-квадроцикл (с колёсами, рулём и фарами)
    if (!player.inAtv) {
      const ay = terrainH(atv.x, atv.z), cy = Math.cos(atv.yaw), sy = Math.sin(atv.yaw);
      dynVerts.box(atv.x, ay + 0.45, atv.z, 1.45, 0.6, 2.3, 8, 0.12, atv.yaw);
      dynVerts.box(atv.x, ay + 1.05, atv.z, 0.9, 0.45, 0.9, 10, 0, atv.yaw);
      dynVerts.box(atv.x, ay + 0.8, atv.z, 1.1, 0.25, 2.36, 7, 0.95, atv.yaw);
      for (const [wx, wz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) {
        dynVerts.cyl(atv.x + wx * cy - wz * sy, ay, atv.z + wx * sy + wz * cy, 0.38, 0.38, 0.7, 8, 10, 0);
      }
    }
    // светящиеся сферы аномалий
    for (const an of anomalies) {
      if (!an.alive) continue;
      dynVerts.orb(an.x, terrainH(an.x, an.z) + 2.4 + Math.sin(tick * 0.07 + an.x) * 0.6, an.z, 0.75, 14, 1.0);
    }
    // финальный небесный луч на Каменном круге
    if (beam) {
      dynVerts.cyl(beam.x, terrainH(beam.x, beam.z), beam.z, 1.1, 0.6, 120, 8, 14, 1.0);
    }
    if (dynVerts.n > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
      gl.bufferData(gl.ARRAY_BUFFER, dynVerts.a.subarray(0, dynVerts.n * STRIDE), gl.DYNAMIC_DRAW);
      bindAttribs(dynBuf);
      gl.drawArrays(gl.TRIANGLES, 0, dynVerts.n);
    }
    drawHUD();
  }

  function drawHUD() {
    const W = hudcv.width, H = hudcv.height, c = hctx;
    c.clearRect(0, 0, W, H);
    if (state !== 'play') return;
    const sc = Math.max(1, W / 480);
    c.save(); c.scale(sc, sc);
    const w = W / sc, h = H / sc;

    // прицел
    c.fillStyle = 'rgba(255,255,255,.78)';
    c.fillRect(Math.round(w / 2) - 4, Math.round(h / 2), 3, 1); c.fillRect(Math.round(w / 2) + 2, Math.round(h / 2), 3, 1);
    c.fillRect(Math.round(w / 2), Math.round(h / 2) - 4, 1, 3); c.fillRect(Math.round(w / 2), Math.round(h / 2) + 2, 1, 3);

    const obj = currentObjective();
    const dist = obj ? Math.round(Math.hypot(obj.x - player.x, obj.z - player.z)) : 0;

    // телеметрия и сюжетная цель
    c.font = 'bold 10px ui-monospace,Menlo,Consolas,monospace'; c.textBaseline = 'top';
    c.fillStyle = 'rgba(8,14,18,.76)'; c.fillRect(8, 8, 224, 52);
    c.strokeStyle = 'rgba(72,255,152,.4)'; c.strokeRect(8, 8, 224, 52);
    const m = Math.floor(clock * 60) % 1440;
    const clk = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    c.fillStyle = '#48ff98'; c.fillText(`${obj.chapter}`, 14, 12);
    c.fillStyle = '#ffd23f'; c.fillText(`${obj.goal} (${dist}м)`, 14, 25);
    c.fillStyle = '#b8e8d0'; c.fillText(`⏰ ${clk}  ★ ${score}  ${player.inAtv ? '🏍️ ATV' : '🚶 ПЕШКОМ'}`, 14, 38);
    c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(14, 52, 96, 4); c.fillRect(118, 52, 96, 4);
    c.fillStyle = '#ffd23f'; c.fillRect(14, 52, Math.round(96 * player.bat / 100), 4);
    c.fillStyle = '#4fc3ff'; c.fillRect(118, 52, Math.round(96 * player.stam / 100), 4);

    // зелёный CRT радар
    const R = 38, rx = w - R - 10, ry = R + 10;
    c.fillStyle = 'rgba(6,18,12,.84)'; c.beginPath(); c.arc(rx, ry, R, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(72,255,152,.6)'; c.lineWidth = 1.5; c.stroke();
    c.strokeStyle = 'rgba(72,255,152,.2)'; c.beginPath(); c.arc(rx, ry, R * 0.5, 0, TAU); c.stroke();
    const sw = (tick * 0.05) % TAU;
    c.strokeStyle = 'rgba(72,255,152,.65)'; c.beginPath(); c.moveTo(rx, ry); c.lineTo(rx + Math.cos(sw) * R, ry + Math.sin(sw) * R); c.stroke();
    const toRad = (wx, wz) => {
      const dx = (wx - player.x) / 180 * R, dz = (wz - player.z) / 180 * R;
      const cy = Math.cos(-player.yaw), sy = Math.sin(-player.yaw);
      const px = dx * cy - dz * sy, py = dx * sy + dz * cy;
      const d = Math.hypot(px, py), k = d > R - 3 ? (R - 3) / d : 1;
      return [rx + px * k, ry + py * k];
    };
    const bp = toRad(0, -10); c.fillStyle = '#5ab8ff'; c.fillRect(bp[0] - 2, bp[1] - 2, 5, 5);
    for (const d of dishes) { const p = toRad(d.x, d.z); c.fillStyle = '#48ff98'; c.fillRect(p[0] - 1, p[1] - 1, 3, 3); }
    for (const an of anomalies) if (an.alive) { const p = toRad(an.x, an.z); c.fillStyle = '#ff3b5c'; c.fillRect(p[0] - 1, p[1] - 1, 3, 3); }
    if (!player.inAtv) { const ap = toRad(atv.x, atv.z); c.fillStyle = '#fff'; c.fillRect(ap[0] - 1, ap[1] - 1, 3, 3); }
    if (obj) { const op = toRad(obj.x, obj.z); c.fillStyle = (tick >> 3) % 2 ? '#ffd23f' : '#ff5577'; c.fillRect(op[0] - 2, op[1] - 2, 5, 5); }
    c.fillStyle = '#ffffff'; c.fillRect(rx - 1, ry - 1, 3, 3);

    // радио-передача сюжета
    if (radio && radioT > 0) {
      c.globalAlpha = Math.min(1, radioT / 30);
      const bw = Math.min(w - 24, 340), bx = Math.round((w - bw) / 2), by = h - 78;
      c.fillStyle = 'rgba(8,16,20,.9)'; c.fillRect(bx, by, bw, 40);
      c.strokeStyle = '#48ff98'; c.strokeRect(bx, by, bw, 40);
      c.fillStyle = '#48ff98'; c.fillText('📻 ' + radio.speaker, bx + 8, by + 5);
      c.fillStyle = '#e8fff2'; c.font = '10px ui-monospace,Menlo,Consolas,monospace';
      // перенос на 2 строки
      const txt = radio.text, mid = Math.min(txt.length, 48);
      let cut = txt.length > 48 ? txt.lastIndexOf(' ', mid) : txt.length; if (cut < 20) cut = mid;
      c.fillText(txt.slice(0, cut), bx + 8, by + 17);
      if (cut < txt.length) c.fillText(txt.slice(cut).trim().slice(0, 52), bx + 8, by + 28);
      c.globalAlpha = 1;
    }

    // подсказка [✋]
    let hint = '';
    if (player.inAtv) hint = '✋ Слезть с квадроцикла';
    else if (obj && Math.hypot(player.x - obj.x, player.z - obj.z) < 7.5) hint = '✋ ' + obj.label;
    else if (Math.hypot(player.x - pois.base.x, player.z - pois.base.z) < 6.0) hint = '✋ Зарядить фонарик';
    else if (Math.hypot(player.x - atv.x, player.z - atv.z) < 5.0) hint = '✋ Сесть на квадроцикл (ATV)';
    if (hint) {
      c.font = 'bold 10px ui-monospace,Menlo,Consolas,monospace';
      const hw = hint.length * 6.5 + 16;
      c.fillStyle = 'rgba(8,14,18,.88)'; c.fillRect(Math.round(w / 2 - hw / 2), h - 30, hw, 20);
      c.strokeStyle = '#48ff98'; c.strokeRect(Math.round(w / 2 - hw / 2), h - 30, hw, 20);
      c.fillStyle = '#48ff98'; c.fillText(hint, Math.round(w / 2 - hw / 2) + 8, h - 25);
    }
    if (msg && msgT > 0) {
      c.globalAlpha = Math.min(1, msgT / 30);
      const mw = msg.length * 6.5 + 18;
      c.fillStyle = 'rgba(8,14,18,.88)'; c.fillRect(Math.round(w / 2 - mw / 2), 64, mw, 20);
      c.fillStyle = '#ffd23f'; c.fillText(msg, Math.round(w / 2 - mw / 2) + 9, 69);
      c.globalAlpha = 1;
    }
    c.restore();
  }

  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (document.hidden) { last = ts; return; }
    const dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts;
    step(dt); render();
  }

  // ---- HD разрешение + полноэкранный режим ----
  function resizeCanvas() {
    if (!glcv || !hudcv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = glcv.parentElement ? glcv.parentElement.getBoundingClientRect() : { width: 480, height: 320 };
    const maxW = fs ? 1280 : 800, maxH = fs ? 720 : 520;
    const w = clamp(Math.round(rect.width * dpr), 480, maxW);
    const h = clamp(Math.round(rect.height * dpr), 300, maxH);
    glcv.width = hudcv.width = w;
    glcv.height = hudcv.height = h;
  }
  function setFs(on) {
    on = !!on; if (fs === on) return;
    fs = on;
    document.body.classList.toggle('city-fs', fs);
    document.body.classList.remove('fs-hide');
    fsHideT = fs ? 180 : 0;
    const btn = document.getElementById('voidFsBtn'); if (btn) btn.textContent = fs ? '✕' : '⛶';
    if (window.Android && typeof Android.setFullscreen === 'function') { try { Android.setFullscreen(fs); } catch (e) { /* ок */ } }
    else if (fs) {
      try {
        const r = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
        if (r && r.then) r.then(() => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }).catch(() => {});
      } catch (e) { /* ок */ }
    } else {
      try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch (e) { /* ок */ }
      try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* ок */ }
    }
    setTimeout(resizeCanvas, 100);
  }

  // ---- ввод ----
  const KEYMAP = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', Shift: 'boost' };
  const onKey = down => e => {
    if (e.key === 'Escape' && down && fs) { setFs(false); e.preventDefault(); return; }
    if ((e.key === 'e' || e.key === 'E' || e.key === 'Enter') && down) { interact(); e.preventDefault(); return; }
    if ((e.key === 'f' || e.key === 'F') && down) { toggleFlash(); e.preventDefault(); return; }
    const k = KEYMAP[e.key]; if (!k) return; keys[k] = down; e.preventDefault();
  };
  const kd = onKey(true), ku = onKey(false);
  function release() { Object.keys(keys).forEach(k => keys[k] = typeof keys[k] === 'number' ? 0 : false); }
  function onLookDown(e) { if (state !== 'play' || lookId !== null) return; lookId = e.pointerId; lookX = e.clientX; lookY = e.clientY; try { e.currentTarget.setPointerCapture(lookId); } catch (x) {} }
  function onLookMove(e) {
    if (e.pointerId !== lookId || state !== 'play') return;
    const dx = e.clientX - lookX, dy = e.clientY - lookY; lookX = e.clientX; lookY = e.clientY;
    player.yaw += dx * 0.0055; player.pitch = clamp(player.pitch - dy * 0.0045, -1.05, 1.05);
  }
  function onLookUp(e) { if (e.pointerId === lookId) lookId = null; }

  function mount(el) {
    stop();
    el.innerHTML = `
      <div class="row head city-head"><button class="btn round" data-act="closeArcade" aria-label="Назад">‹</button><h2 class="grow">📡 Голоса долины 3D</h2>
        <button class="btn round" data-act="voidFs" id="voidFsBtn" aria-label="Полный экран">⛶</button>
        <button class="btn round" data-act="voidMute" id="voidMute" aria-label="Звук">${mute ? '🔇' : '🔊'}</button></div>
      <div class="city-stage">
        <div class="arcwrap void-wrap" id="voidWrap">
          <canvas id="voidGl" width="720" height="480"></canvas>
          <canvas id="voidHud" width="720" height="480"></canvas>
          <div class="arcover" id="voidOver"></div>
          <button class="fs-peek" id="voidFsPeek" aria-label="Меню">⋯</button>
        </div>
        <div class="arcpad citypad" id="voidPad">
          ${Pad.stickHtml}
          <div class="acts gta-acts">
            <div class="acts-row"><button class="sub" data-vflash="1" aria-label="Фонарик">🔦</button><button class="sub" data-hold="boost" aria-label="Бег / газ">⚡</button></div>
            <div class="acts-row"><button data-vact="1" aria-label="Действие / ATV">✋</button></div>
          </div>
        </div>
      </div>
      <div class="arcopts"><div class="chips"><button class="btn primary" data-act="voidFs">⛶ Горизонтальный экран</button></div></div>
      <p class="muted city-help" style="margin:12px 4px">Сюжет из 6 глав «Сигнал из пустоты». Огромная 3D-долина с 8 тарелками, подстанцией, бункером, хижиной и каменным кругом. Водите пальцем по экрану для обзора на 360°, 🔦 фонарик, ⚡ бег/газ, ✋ взаимодействие и квадроцикл.</p>`;
    glcv = el.querySelector('#voidGl'); hudcv = el.querySelector('#voidHud'); hctx = hudcv.getContext('2d'); over = el.querySelector('#voidOver');
    const wrap = el.querySelector('#voidWrap');
    wrap.addEventListener('pointerdown', onLookDown); wrap.addEventListener('pointermove', onLookMove);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => wrap.addEventListener(t, onLookUp));
    const pad = el.querySelector('#voidPad');
    Pad.stick(pad.querySelector('.stick'), (x, y) => { keys.ax = x; keys.ay = y; });
    Pad.hold(pad, keys);
    pad.querySelector('[data-vact]').addEventListener('pointerdown', e => { e.preventDefault(); interact(); });
    pad.querySelector('[data-vflash]').addEventListener('pointerdown', e => { e.preventDefault(); toggleFlash(); });
    el.querySelector('#voidFsPeek').addEventListener('pointerdown', e => { e.preventDefault(); document.body.classList.remove('fs-hide'); fsHideT = 210; });

    if (!initGL()) { over.innerHTML = '<h3>Нет WebGL</h3><p>Устройство не поддерживает 3D WebGL</p>'; over.hidden = false; return; }
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku); window.addEventListener('blur', release);
    loadState();
    resetGame(false);
    state = 'title';
    const hasSave = story.ch > 0 || story.step > 0 || story.done;
    over.innerHTML = `<h3>ГОЛОСА ДОЛИНЫ<br>3D · HD</h3><p>Сюжет из 6 глав «Сигнал из пустоты».<br>Долина 520×520 м: 8 тарелок, бункер,<br>подстанция, хижина, зонд и квадроцикл.</p>
      ${hasSave ? '<button class="arcbtn" data-act="voidStart">ПРОДОЛЖИТЬ</button><button class="arcbtn" style="margin-top:6px;opacity:.85" data-act="voidNew">НОВАЯ ИГРА</button>' : '<button class="arcbtn" data-act="voidStart">НАЧАТЬ СЮЖЕТ</button>'}`;
    over.hidden = false;
    mounted = true; last = 0; raf = requestAnimationFrame(loop);
  }
  function stop() {
    if (fs) setFs(false);
    if (!mounted) return;
    cancelAnimationFrame(raf); raf = 0; mounted = false; release();
    window.removeEventListener('resize', resizeCanvas);
    document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); window.removeEventListener('blur', release);
  }
  return {
    mount, stop,
    start: () => { if (!mounted) return; resetGame(false); state = 'play'; over.hidden = true; beep(440, 0.1, 'triangle', 0.05, 660); },
    newGame: () => { if (!mounted) return; resetGame(true); state = 'play'; over.hidden = true; beep(440, 0.1, 'triangle', 0.05, 660); },
    toggleFs: () => { if (mounted) setFs(!fs); },
    exitFs: () => { if (fs) { setFs(false); return true; } return false; },
    toggleMute: () => { mute = !mute; const b = document.getElementById('voidMute'); if (b) b.textContent = mute ? '🔇' : '🔊'; }
  };
})();
