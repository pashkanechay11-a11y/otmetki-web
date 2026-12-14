/* Генератор большого мира для «Свободного города»: 7×3 области по 344 пикселя, между рядами две трассы.
   Города (разные карты и палитры), лес, снег, пустыня, ферма, пляж, порт и парк любви. Мир одинаковый при каждом запуске. */
const World = (() => {
  const T = 8, CELL = 344, HW = 80, COLS = 7, ROWS = 3, CT = 43;
  const WPX = COLS * CELL, HPX = ROWS * CELL + (ROWS - 1) * HW, WT = WPX / T, HT = HPX / T;
  const rowY = r => r * (CELL + HW);
  const HWYS = [CELL, 2 * CELL + HW];
  const town = (name, lay, seed, pal) => ({ t: 'town', name, lay, seed, pal });
  const MAP = [
    [{ t: 'snow', name: 'СНЕЖНЫЙ ПИК' }, { t: 'forest', name: 'ТИХИЙ ЛЕС' }, town('СЕРДЕЧНАЯ ГАВАНЬ', 'city', 0, 'harbor'), { t: 'farm', name: 'ЗОЛОТЫЕ ПОЛЯ', mill: true }, town('УЮТНЫЙ ХОЛМ', 'resort', 5, 'tropic'), { t: 'forest', name: 'ГЛУХАЯ ЧАЩА' }, { t: 'snow', name: 'ЛЕДЯНОЙ ПЕРЕВАЛ' }],
    [{ t: 'desert', name: 'КАНЬОН' }, town('СТАРЫЙ ГОРОД', 'old', 9, 'brick'), { t: 'park', name: 'ПАРК ЛЮБВИ' }, { t: 'forest', name: 'СОСНОВЫЙ БОР' }, town('ТЁПЛЫЕ КЛЮЧИ', 'city', 13, 'neon'), { t: 'farm', name: 'ЯБЛОНЕВАЯ ДОЛИНА' }, { t: 'desert', name: 'ПЕСЧАНАЯ ПУСТЫНЯ' }],
    [{ t: 'beach', name: 'САХАРНЫЙ БЕРЕГ' }, { t: 'port', name: 'ЖЕЛЕЗНЫЙ ПОРТ' }, town('ЛУННЫЙ БЕРЕГ', 'resort', 21, 'sun'), { t: 'farm', name: 'ВЕТРЯНАЯ МЕЛЬНИЦА' }, town('ЦВЕТНАЯ СЛОБОДА', 'old', 27, 'harbor'), { t: 'port', name: 'МАЯЧНАЯ ГАВАНЬ' }, { t: 'beach', name: 'ЗАКАТНЫЙ ПЛЯЖ' }]
  ];
  const ANIMALS = {
    forest: [['rabbit', 0.5], ['deer', 0.35], ['bear', 0.15]], snow: [['rabbit', 0.4], ['deer', 0.3], ['wolf', 0.3]],
    desert: [['camel', 0.35], ['coyote', 0.3], ['rabbit', 0.35]], farm: [['cow', 0.5], ['sheep', 0.5]], beach: [['crab', 1]]
  };
  const PEDS = { town: 8, park: 12, port: 4, beach: 6, farm: 2 };
  const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  function build(K) {
    const hs = K.hs;
    const canvas = document.createElement('canvas'); canvas.width = WPX; canvas.height = HPX;
    const g = canvas.getContext('2d');
    const solid = new Uint8Array(WT * HT), slow = new Uint8Array(WT * HT);
    const lights = [], extras = [], cells = [];
    let cell, rng, occ;
    const X = lx => cell.x + lx * T, Y = ly => cell.y + ly * T;
    const idx = (lx, ly) => (cell.ty0 + ly) * WT + cell.tx0 + lx;
    const ok = (lx, ly) => lx >= 0 && ly >= 0 && lx < CT && ly < CT;
    const S = (lx, ly, v) => { if (ok(lx, ly)) solid[idx(lx, ly)] = v === undefined ? 1 : v; };
    const SL = (lx, ly, v) => { if (ok(lx, ly)) slow[idx(lx, ly)] = v === undefined ? 1 : v; };
    const SR = (lx, ly, w, h, v) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) S(lx + i, ly + j, v); };
    const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const disc = (cx, cy, r, c) => K.disc(g, Math.round(cx), Math.round(cy), r, c);
    const light = (x, y, r, c) => lights.push({ x, y, r, c: c || '#ffd890' });
    const pick = a => a[Math.floor(rng() * a.length)];
    const isTrack = (lx, ly) => (ly >= 16 && ly <= 18) || (lx >= 16 && lx <= 18);
    function markTracks() { for (let ly = 0; ly < CT; ly++) for (let lx = 0; lx < CT; lx++) if (isTrack(lx, ly)) occ[ly * CT + lx] = 1; }
    function reserve(w, h, pad, y0, y1) {
      pad = pad === undefined ? 1 : pad; y0 = y0 === undefined ? 2 : y0; y1 = y1 === undefined ? CT - 2 : y1;
      for (let n = 0; n < 120; n++) {
        const lx = 2 + Math.floor(rng() * (CT - w - 3)), ly = y0 + Math.floor(rng() * Math.max(1, y1 - y0 - h));
        let free = true;
        for (let j = ly - pad; j < ly + h + pad && free; j++) for (let i = lx - pad; i < lx + w + pad; i++) if (ok(i, j) && occ[j * CT + i]) { free = false; break; }
        if (!free) continue;
        for (let j = ly - pad; j < ly + h + pad; j++) for (let i = lx - pad; i < lx + w + pad; i++) if (ok(i, j)) occ[j * CT + i] = 1;
        return [lx, ly];
      }
      return null;
    }
    function hold(lx, ly, w, h, pad) { for (let j = ly - pad; j < ly + h + pad; j++) for (let i = lx - pad; i < lx + w + pad; i++) if (ok(i, j)) occ[j * CT + i] = 1; }

    // ---- рисование деревьев и построек ----
    function tree(style, x, y, h) {
      if (style === 'pine' || style === 'snow') {
        R(x + 3, y + 6, 2, 2, '#4a2f1a'); R(x + 3, y, 2, 2, style === 'snow' ? '#2a6a56' : '#1d5a34'); R(x + 2, y + 2, 4, 2, style === 'snow' ? '#2a6a56' : '#1d5a34'); R(x + 1, y + 4, 6, 2, style === 'snow' ? '#2a6a56' : '#1d5a34');
        R(x + 3, y + 1, 1, 1, style === 'snow' ? '#fff' : '#2a7a46'); R(x + 2, y + 3, 1, 1, style === 'snow' ? '#fff' : '#2a7a46'); R(x + 1, y + 5, 2, 1, style === 'snow' ? '#fff' : '#2a7a46');
        if (style === 'snow') { R(x + 3, y, 2, 1, '#f4f8ff'); R(x + 2, y + 2, 4, 1, '#f4f8ff'); }
      } else if (style === 'palm') {
        R(x + 3, y + 3, 2, 5, '#8a5a30'); R(x + 3, y + 5, 2, 1, '#6a4220');
        for (const [dx, dy, w, hh] of [[0, 1, 4, 1], [4, 1, 4, 1], [1, 0, 3, 1], [4, 0, 3, 1], [0, 2, 2, 2], [6, 2, 2, 2], [3, 0, 2, 3]]) R(x + dx, y + dy, w, hh, '#2f9a48');
        R(x + 3, y + 2, 2, 1, '#4ab860');
      } else if (style === 'cactus') {
        R(x + 3, y + 1, 2, 7, '#3a8a4a'); R(x + 1, y + 3, 2, 1, '#3a8a4a'); R(x + 1, y + 2, 1, 2, '#3a8a4a'); R(x + 5, y + 4, 2, 1, '#3a8a4a'); R(x + 6, y + 3, 1, 2, '#3a8a4a'); R(x + 3, y + 1, 1, 6, '#58b068');
      } else {
        R(x + 3, y + 6, 2, 2, '#5a3a22'); R(x + 1, y + 1, 6, 5, h < 0.5 ? '#1f5a2e' : '#2d6a2a'); R(x + 2, y + 1, 3, 3, h < 0.5 ? '#2f7d41' : '#4a8a2c');
      }
    }
    function cabin(lx, ly, snow) {
      const x = X(lx), y = Y(ly); SR(lx, ly, 5, 4);
      R(x + 3, y + 5, 40, 32, '#20202e');
      if (snow) { R(x, y, 40, 32, '#8a4a2a'); R(x, y, 40, 21, '#f4f8ff'); R(x, y + 19, 40, 3, '#c0392b'); R(x + 26, y + 3, 6, 8, '#9a9aa8'); R(x + 27, y + 1, 4, 3, '#fff'); }
      else { R(x, y, 40, 32, '#8a4a2a'); R(x, y, 40, 3, '#a65e36'); for (let i = 0; i < 32; i += 6) R(x, y + i, 40, 2, '#a65e36'); R(x, y + 30, 40, 2, '#5a2e1a'); R(x + 26, y + 3, 6, 8, '#5a2e1a'); R(x + 27, y + 2, 4, 2, '#777'); }
      R(x + 16, y + 22, 8, 10, '#d9c7a0'); R(x + 21, y + 27, 1, 1, '#6a4a2a'); R(x + 5, y + 24, 6, 5, '#ffe9a0'); light(x + 8, y + 27, 18);
    }
    function camp(lx, ly) {
      const x = X(lx), y = Y(ly); R(x, y, 48, 40, '#3a7a44');
      for (const [dx, dy, col] of [[2, 6, '#ff6f91'], [26, 8, '#5ab8ff']]) {
        R(x + dx + 5, y + dy, 2, 2, col); R(x + dx + 3, y + dy + 2, 6, 2, col); R(x + dx + 1, y + dy + 4, 10, 2, col); R(x + dx, y + dy + 6, 12, 3, col); R(x + dx + 5, y + dy + 6, 2, 3, '#20202e');
        for (let i = 0; i < 12; i += 3) S(Math.floor((x + dx + i - cell.x) / T), Math.floor((y + dy + 7 - cell.y) / T), 1);
      }
      R(x + 20, y + 28, 8, 2, '#4a2f1a'); R(x + 22, y + 26, 4, 2, '#4a2f1a'); R(x + 22, y + 24, 4, 3, '#ff8a3a'); R(x + 23, y + 23, 2, 2, '#ffd23f');
      for (const [px_, py_] of [[19, 26], [28, 26], [19, 30], [28, 30]]) R(x + px_, y + py_, 2, 2, '#7a7a86');
      R(x + 36, y + 30, 8, 5, '#8a5a30'); R(x + 36, y + 35, 8, 1, '#6a4220'); light(x + 24, y + 26, 28, '#ff9a40');
    }
    function lake(lx, ly, r, col, hi, shore, solidV) {
      const cx = lx + r + 1, cy = ly + r + 1;
      for (let j = ly; j < ly + 2 * r + 3; j++) for (let i = lx; i < lx + 2 * r + 3; i++) {
        const d = Math.hypot(i - cx, j - cy), x = X(i), y = Y(j);
        if (d < r + 0.3) { R(x, y, T, T, col); if (hs(i * 3 + cell.c, j + cell.r) < 0.35) R(x + 1, y + 3, 4, 1, hi); if (solidV !== false) S(i, j); }
        else if (d < r + 1.4) { R(x, y, T, T, shore); R(x + 2, y + 2, 1, 1, '#00000018'); }
      }
    }
    function mesa(lx, ly, w, h) {
      const x = X(lx), y = Y(ly); SR(lx, ly, w, h); R(x + 3, y + 4, w * T, h * T, '#7a3a22'); R(x, y, w * T, h * T, '#b8603a');
      for (let i = 0; i < h * T; i += 5) R(x, y + i, w * T, 1, i % 10 ? '#a4502e' : '#c8704a'); R(x, y, w * T, 3, '#d8804a'); R(x + w * T - 3, y + 3, 3, h * T - 3, '#9a4a2a');
    }
    function adobe(lx, ly) {
      const x = X(lx), y = Y(ly); SR(lx, ly, 4, 3); R(x + 3, y + 4, 32, 24, '#20202e'); R(x, y, 32, 24, '#d8a868'); R(x, y, 32, 4, '#b88848'); R(x + 12, y + 12, 8, 12, '#3a6aa0'); R(x + 3, y + 9, 5, 5, '#2a2a3a'); R(x + 24, y + 9, 5, 5, '#2a2a3a'); R(x + 4, y + 10, 3, 3, '#ffe9a0');
      light(x + 6, y + 12, 16);
    }
    function barn(lx, ly) { const x = X(lx), y = Y(ly); SR(lx, ly, 6, 4); R(x + 3, y + 4, 48, 32, '#20202e'); R(x, y, 48, 32, '#b03a2a'); R(x, y, 48, 11, '#7a2a20'); R(x + 14, y + 12, 20, 20, '#f2e8dc'); for (let i = 0; i < 20; i++) { R(x + 14 + i, y + 12 + i, 1, 1, '#b03a2a'); R(x + 33 - i, y + 12 + i, 1, 1, '#b03a2a'); } }
    function silo(lx, ly) { const x = X(lx), y = Y(ly); SR(lx, ly, 2, 2); disc(x + 8, y + 8, 8, '#8a8a98'); disc(x + 8, y + 8, 6, '#b8b8c6'); disc(x + 7, y + 7, 2, '#e0e0ea'); }
    function farmhouse(lx, ly) { const x = X(lx), y = Y(ly); SR(lx, ly, 4, 3); R(x + 3, y + 4, 32, 24, '#20202e'); R(x, y, 32, 24, '#f0e0c0'); R(x, y, 32, 13, '#a04030'); R(x, y + 11, 32, 2, '#7a2a20'); R(x + 13, y + 14, 6, 10, '#7a4a2a'); R(x + 3, y + 15, 5, 5, '#8fd0ff'); R(x + 24, y + 15, 5, 5, '#8fd0ff'); light(x + 5, y + 18, 16); }
    function windmill(lx, ly) {
      const x = X(lx), y = Y(ly); SR(lx, ly + 1, 3, 2); R(x + 5, y + 14, 16, 12, '#20202e'); R(x + 4, y + 8, 16, 16, '#c8a070'); R(x + 6, y + 4, 12, 6, '#c8a070'); R(x + 8, y, 8, 5, '#a04030'); R(x + 9, y + 18, 6, 6, '#6a4a2a');
      g.fillStyle = '#f4f4f4'; for (let i = 3; i < 18; i++) { g.fillRect(x + 12 + i, y + 5 + i, 1, 1); g.fillRect(x + 12 - i, y + 5 - i, 1, 1); g.fillRect(x + 12 + i, y + 5 - i, 1, 1); g.fillRect(x + 12 - i, y + 5 + i, 1, 1); }
    }
    function field(lx, ly, w, h, kind) {
      const x = X(lx), y = Y(ly), A = { wheat: ['#e0b840', '#c89a2a'], corn: ['#9ac84a', '#7aa832'], green: ['#4a9a3a', '#3a7a2a'], plow: ['#7a5230', '#6a4424'] }[kind];
      R(x, y, w * T, h * T, A[0]); for (let i = 0; i < w * T; i += 4) R(x + i, y, 2, h * T, A[1]);
      R(x, y, w * T, 1, '#00000030'); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) SL(lx + i, ly + j);
    }
    function fence(lx, ly, w, h) {
      const x = X(lx), y = Y(ly); g.fillStyle = '#c8a870';
      for (let i = 0; i < w * T; i += 8) { g.fillRect(x + i, y, 2, 4); g.fillRect(x + i, y + h * T - 4, 2, 4); }
      for (let j = 0; j < h * T; j += 8) { g.fillRect(x, y + j, 2, 4); g.fillRect(x + w * T - 2, y + j, 2, 4); }
      R(x, y + 1, w * T, 1, '#a08050'); R(x, y + h * T - 3, w * T, 1, '#a08050');
    }
    function sea(lx0, ly0, lx1, ly1, col, hi) {
      for (let j = ly0; j <= ly1; j++) for (let i = lx0; i <= lx1; i++) { const x = X(i), y = Y(j); R(x, y, T, T, col); if (hs(i + cell.c * 7, j * 3 + cell.r) < 0.3) R(x + 1, y + 2, 5, 1, hi); S(i, j); }
    }
    function planks(lx, ly, w, h, col) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = X(lx + i), y = Y(ly + j); R(x, y, T, T, col || '#a07040'); R(x, y + 3, T, 1, '#80542c'); R(x + (j % 2 ? 2 : 6), y, 1, T, '#80542c'); S(lx + i, ly + j, 0); SL(lx + i, ly + j, 0); } }
    function boat(lx, ly, col) { const x = X(lx), y = Y(ly); SR(lx, ly, 3, 2); R(x + 1, y + 3, 22, 9, '#00000030'); R(x, y + 2, 22, 9, col); R(x + 1, y + 2, 20, 3, '#f2f2f2'); R(x + 4, y + 5, 8, 4, '#4a2f1a'); R(x + 18, y + 4, 4, 1, '#ffffff'); }

    // ---- общая «дикая» область ----
    function wild(cfg) {
      R(cell.x, cell.y, CELL, CELL, cfg.ground);
      for (let y = 0; y < CELL; y += 4) for (let x = 0; x < CELL; x += 4) { const h = hs(x + cell.x, y + cell.y); if (h < 0.25) R(cell.x + x + (h * 12 | 0) % 3, cell.y + y + 1, 2, 1, cfg.sp1); else if (h > 0.9) R(cell.x + x, cell.y + y + 2, 2, 1, cfg.sp2); }
      markTracks();
      for (const st of cfg.structs) for (let n = 0; n < st.n; n++) { const p = reserve(st.w, st.h, st.pad === undefined ? 1 : st.pad); if (p) st.fn(p[0], p[1]); }
      for (let ly = 0; ly < CT; ly++) for (let lx = 0; lx < CT; lx++) {
        const x = X(lx), y = Y(ly);
        if (isTrack(lx, ly)) { R(x, y, T, T, cfg.dirt); if (hs(lx + cell.c, ly) < 0.5) R(x + (hs(lx, ly + 9) * 6 | 0), y + (hs(ly, lx + 5) * 6 | 0), 2, 1, cfg.dirt2); continue; }
        if (!cfg.noSlow) SL(lx, ly);
        if (occ[ly * CT + lx]) continue;
        const f = cfg.nz ? cfg.nz(lx, ly) : 0.5, p = cfg.treeP(f);
        if (hs(lx * 7 + cell.c, ly * 3 + cell.r) < p) { S(lx, ly); tree(typeof cfg.tree === 'function' ? cfg.tree(lx, ly) : cfg.tree, x, y, hs(lx * 5, ly * 3)); }
        else cfg.decor(x, y, hs(lx * 11 + cell.c, ly * 7 + cell.r), lx, ly);
      }
    }
    const lerp = (a, b, t) => a + (b - a) * t;
    function vn(x, y) {
      const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const o = cell.c * 31 + cell.r * 57;
      return lerp(lerp(hs(x0 * 13 + 7 + o, y0 * 17 + 3), hs(x0 * 13 + 20 + o, y0 * 17 + 3), sx), lerp(hs(x0 * 13 + 7 + o, y0 * 17 + 20), hs(x0 * 13 + 20 + o, y0 * 17 + 20), sx), sy);
    }
    const flowerDecor = (x, y, h) => {
      if (h < 0.06) { R(x + 1, y + 2, 5, 4, '#2a6a38'); R(x + 2, y + 2, 2, 2, '#3a8a48'); }
      else if (h < 0.1) { R(x + 2, y + 3, 1, 1, ['#ff9fc4', '#fff', '#ffd23f'][Math.floor(h * 100) % 3]); R(x + 5, y + 5, 1, 1, '#fff'); }
      else if (h < 0.125) { R(x + 2, y + 4, 4, 3, '#7a7a86'); R(x + 2, y + 4, 4, 1, '#9a9aa8'); }
    };
    const gens = {
      forest() {
        wild({ ground: '#2f6b3a', sp1: '#367a42', sp2: '#285a32', dirt: '#b48a55', dirt2: '#9a7344', nz: (lx, ly) => vn(lx / 5, ly / 5),
          treeP: f => Math.max(0.03, Math.min(0.88, (f - 0.2) * 1.9)), tree: (lx, ly) => (vn(lx / 9 + 40, ly / 9) > 0.5 ? 'pine' : 'round'), decor: flowerDecor,
          structs: [{ w: 5, h: 4, n: 2, fn: (lx, ly) => cabin(lx, ly) }, { w: 6, h: 5, n: 1, fn: camp, pad: 2 }, { w: 10, h: 10, n: 2, fn: (lx, ly) => lake(lx, ly, 3.5, '#2f74c0', '#5aa0e0', '#c8b27a') }] });
      },
      snow() {
        wild({ ground: '#e4edf8', sp1: '#d4e0f0', sp2: '#ffffff', dirt: '#bfcbdc', dirt2: '#aab8cc', nz: (lx, ly) => vn(lx / 5, ly / 5),
          treeP: f => Math.max(0.02, Math.min(0.8, (f - 0.28) * 1.7)), tree: 'snow',
          decor: (x, y, h) => { if (h < 0.05) { R(x + 1, y + 4, 6, 3, '#cfdcee'); R(x + 2, y + 3, 4, 2, '#f4f8ff'); } else if (h < 0.08) { R(x + 2, y + 4, 4, 3, '#8a96a8'); R(x + 2, y + 4, 4, 1, '#f4f8ff'); } },
          structs: [{ w: 5, h: 4, n: 3, fn: (lx, ly) => cabin(lx, ly, true) }, { w: 6, h: 5, n: 1, fn: camp, pad: 2 }, { w: 11, h: 11, n: 1, fn: (lx, ly) => lake(lx, ly, 4, '#bfe3f5', '#e8f6ff', '#f4f8ff', false) },
            { w: 1, h: 1, n: 8, pad: 2, fn: (lx, ly) => { const x = X(lx), y = Y(ly); S(lx, ly); disc(x + 4, y + 6, 3, '#f4f8ff'); disc(x + 4, y + 2, 2, '#fff'); R(x + 3, y + 1, 1, 1, '#222'); R(x + 5, y + 1, 1, 1, '#222'); R(x + 4, y + 2, 1, 1, '#ff7a1a'); } }] });
      },
      desert() {
        wild({ ground: '#dcc080', sp1: '#cfb070', sp2: '#ecd8a0', dirt: '#c8a060', dirt2: '#b08848', nz: (lx, ly) => vn(lx / 4, ly / 4),
          treeP: f => 0.015 + f * 0.05, tree: 'cactus',
          decor: (x, y, h) => { if (h < 0.05) { R(x, y + 5, 8, 1, '#c8a868'); R(x + 2, y + 4, 4, 1, '#d4b878'); } else if (h < 0.075) { R(x + 2, y + 4, 4, 3, '#a08060'); R(x + 3, y + 3, 2, 1, '#c8a880'); } else if (h < 0.085) { R(x + 1, y + 5, 6, 1, '#f4f0e0'); R(x + 2, y + 4, 1, 1, '#f4f0e0'); } },
          structs: [{ w: 4, h: 3, n: 4, fn: (lx, ly) => mesa(lx, ly, 4, 3) }, { w: 7, h: 5, n: 1, fn: (lx, ly) => mesa(lx, ly, 7, 5) }, { w: 4, h: 3, n: 2, fn: adobe },
            { w: 10, h: 10, n: 1, fn: (lx, ly) => { lake(lx, ly, 3, '#2f8fd0', '#7ac0f0', '#8ac060'); for (const [dx, dy] of [[0, 1], [8, 2], [2, 8], [7, 7]]) { S(lx + dx, ly + dy); tree('palm', X(lx + dx), Y(ly + dy), 0); } } },
            { w: 1, h: 1, n: 10, pad: 1, fn: (lx, ly) => { S(lx, ly); const x = X(lx), y = Y(ly); disc(x + 4, y + 5, 3, '#8a8a96'); disc(x + 3, y + 4, 2, '#aaaab6'); } }] });
      },
      farm() {
        R(cell.x, cell.y, CELL, CELL, '#5aa04a');
        for (let y = 0; y < CELL; y += 4) for (let x = 0; x < CELL; x += 4) { const h = hs(x + cell.x, y + cell.y); if (h < 0.25) R(cell.x + x + (h * 12 | 0) % 3, cell.y + y + 1, 2, 1, '#6ab55a'); else if (h > 0.9) R(cell.x + x, cell.y + y + 2, 2, 1, '#4d9040'); }
        markTracks();
        const kinds = ['wheat', 'corn', 'green', 'plow', 'wheat'];
        for (let n = 0; n < 5; n++) { const w = 9 + Math.floor(rng() * 4), h = 6 + Math.floor(rng() * 3), p = reserve(w, h, 1); if (p) field(p[0], p[1], w, h, kinds[n]); }
        let p = reserve(4, 3, 1); if (p) farmhouse(p[0], p[1]);
        p = reserve(6, 4, 1); if (p) barn(p[0], p[1]);
        p = reserve(2, 2, 1); if (p) silo(p[0], p[1]);
        if (cell.mill) { p = reserve(3, 3, 1); if (p) windmill(p[0], p[1]); }
        p = reserve(9, 9, 1); if (p) lake(p[0], p[1], 3, '#2f74c0', '#5aa0e0', '#c8b27a');
        p = reserve(12, 8, 1); if (p) fence(p[0], p[1], 12, 8);
        for (let ly = 0; ly < CT; ly++) for (let lx = 0; lx < CT; lx++) {
          const x = X(lx), y = Y(ly);
          if (isTrack(lx, ly)) { R(x, y, T, T, '#b48a55'); if (hs(lx + cell.c, ly) < 0.5) R(x + (hs(lx, ly + 9) * 6 | 0), y + (hs(ly, lx + 5) * 6 | 0), 2, 1, '#9a7344'); continue; }
          if (occ[ly * CT + lx]) continue;
          if (hs(lx * 7 + cell.c, ly * 3) < 0.04) { S(lx, ly); tree('round', x, y, hs(lx, ly)); } else flowerDecor(x, y, hs(lx * 11 + cell.c, ly * 7));
        }
        extras.push({ x: X(21), y: Y(17), a: 0 }, { x: X(12), y: Y(17.5), a: Math.PI });
      },
      beach() {
        R(cell.x, cell.y, CELL, CELL, '#f0dcaa');
        for (let y = 0; y < CELL; y += 4) for (let x = 0; x < CELL; x += 4) { const h = hs(x + cell.x, y + cell.y); if (h < 0.22) R(cell.x + x + 1, cell.y + y + 1, 2, 1, '#e2c98a'); else if (h > 0.92) R(cell.x + x, cell.y + y + 2, 2, 1, '#fff4d0'); }
        markTracks(); hold(0, 29, 43, 14, 0);
        sea(0, 30, 42, 42, '#2f8fd0', '#7ac0f0');
        for (let lx = 0; lx < CT; lx++) { R(X(lx), Y(29), T, T, '#d8c08a'); R(X(lx) + 1, Y(29) + 5, 6, 1, '#fff4d0'); SL(lx, 29, 0); }
        for (let ly = 0; ly < 29; ly++) for (let lx = 0; lx < CT; lx++) { if (isTrack(lx, ly)) { planks(lx, ly, 1, 1); } }
        planks(10, 29, 3, 11); planks(7, 38, 9, 2);
        for (let n = 0; n < 4; n++) { const p = reserve(3, 2, 1, 31, 41); if (p) boat(p[0], p[1], pick(['#ff6f91', '#ffd23f', '#5ad1c8', '#ff8a3a'])); }
        for (let n = 0; n < 3; n++) { const p = reserve(3, 3, 1, 3, 13); if (p) { const x = X(p[0]), y = Y(p[1]); SR(p[0], p[1], 3, 3); R(x + 3, y + 4, 24, 20, '#20202e'); R(x, y, 24, 20, '#f2e6c8'); for (let i = 0; i < 24; i += 6) R(x + i, y, 3, 8, pick(['#ff6f91', '#5ab8ff', '#ffd23f'])); R(x + 9, y + 10, 6, 10, '#7a4a2a'); light(x + 12, y + 8, 22, '#ff9a60'); } }
        for (let n = 0; n < 12; n++) { const p = reserve(1, 1, 1, 19, 27); if (p) { S(p[0], p[1]); const x = X(p[0]), y = Y(p[1]), c = pick(['#ff4f6d', '#ffd23f', '#5ab8ff', '#8dff7a']); disc(x + 4, y + 4, 4, c); for (let i = -3; i <= 3; i += 2) R(x + 4 + i, y + 1, 1, 7, '#ffffffa0'); R(x + 3, y + 3, 2, 2, '#fff'); } }
        for (let ly = 0; ly < 29; ly++) for (let lx = 0; lx < CT; lx++) {
          if (isTrack(lx, ly) || occ[ly * CT + lx]) continue;
          const x = X(lx), y = Y(ly), h = hs(lx * 7 + cell.c, ly * 3);
          if (h < 0.035) { S(lx, ly); tree('palm', x, y, 0); } else { const d = hs(lx * 11, ly * 7); if (d < 0.05) { R(x + 2, y + 5, 4, 2, '#e8826a'); R(x + 3, y + 4, 2, 1, '#fff'); } else if (d < 0.08) { R(x + 1, y + 6, 6, 1, '#fff8e0'); } }
        }
        for (let ly = 0; ly < 29; ly++) for (let lx = 0; lx < CT; lx++) if (!isTrack(lx, ly)) SL(lx, ly);
        extras.push({ x: X(25), y: Y(17.5), a: 0 });
      },
      port() {
        R(cell.x, cell.y, CELL, CELL, '#8d8d9c');
        for (let y = 0; y < CELL; y += 4) for (let x = 0; x < CELL; x += 4) { const h = hs(x + cell.x, y + cell.y); if (h < 0.2) R(cell.x + x + 1, cell.y + y + 1, 3, 1, '#9a9aa8'); else if (h > 0.93) R(cell.x + x, cell.y + y + 2, 2, 1, '#7a7a88'); }
        markTracks(); hold(0, 29, 43, 14, 0);
        sea(0, 30, 42, 42, '#2a6fb0', '#5a9ad8');
        for (let lx = 0; lx < CT; lx++) { R(X(lx), Y(29), T, T, '#7a6a54'); R(X(lx), Y(29), T, 2, '#9a8a70'); S(lx, 29, 0); }
        for (let ly = 0; ly < 29; ly++) for (let lx = 0; lx < CT; lx++) if (isTrack(lx, ly)) { R(X(lx), Y(ly), T, T, '#3a3a4a'); if (lx === 17 && ly % 2 === 0 && ly < 29) R(X(lx) + 3, Y(ly), 2, 4, '#e8c547'); if (ly === 17 && lx % 2 === 0) R(X(lx), Y(ly) + 3, 4, 2, '#e8c547'); }
        planks(5, 29, 3, 8); planks(33, 29, 3, 8);
        for (let n = 0; n < 3; n++) { const p = reserve(3, 2, 1, 31, 41); if (p) boat(p[0], p[1], pick(['#d83a3a', '#f2f2f2', '#4f8dff'])); }
        const COL = ['#d8453a', '#3a7ad8', '#e8a92a', '#2fa86a', '#8a5ac8', '#e8e8f0'];
        for (let n = 0; n < 4; n++) { const p = reserve(12, 4, 1, 2, 27); if (p) { SR(p[0], p[1], 12, 4); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = X(p[0] + i * 3), y = Y(p[1] + j); R(x + 1, y + 1, 24, 7, '#00000040'); R(x, y, 24, 7, COL[Math.floor(hs(i + n * 7 + cell.c, j + cell.r * 5) * COL.length)]); for (let k = 3; k < 24; k += 4) R(x + k, y, 1, 7, '#00000030'); R(x, y, 24, 1, '#ffffff40'); } } }
        for (let n = 0; n < 2; n++) { const p = reserve(9, 5, 1, 2, 27); if (p) { const x = X(p[0]), y = Y(p[1]); SR(p[0], p[1], 9, 5); R(x + 4, y + 5, 72, 40, '#20202e'); R(x, y, 72, 40, '#7a8090'); for (let i = 0; i < 72; i += 6) R(x + i, y, 2, 40, '#8a90a0'); R(x + 26, y + 30, 20, 10, '#3a3a46'); light(x + 36, y + 42, 22, '#ffe8b0'); } }
        { const p = reserve(3, 3, 1, 22, 28); if (p) { const x = X(p[0]), y = Y(p[1]); SR(p[0], p[1], 3, 3); R(x, y, 24, 24, '#ffc83a'); R(x + 3, y + 3, 18, 18, '#e8a020'); R(x + 10, y + 10, 4, 4, '#3a3a46'); R(x, y + 11, 24, 2, '#3a3a46'); R(x + 11, y + 22, 2, 2, '#222'); } }
        { const x = X(38), y = Y(25); hold(38, 24, 3, 5, 1); SR(38, 26, 2, 2); R(x + 2, y + 16, 12, 16, '#f2f2f2'); R(x + 2, y + 20, 12, 4, '#d83a3a'); R(x + 4, y + 10, 8, 7, '#f2f2f2'); R(x + 3, y + 7, 10, 3, '#d83a3a'); R(x + 5, y + 2, 6, 5, '#ffd23f'); light(x + 8, y + 5, 60, '#fff0a0'); }
        for (let i = 4; i < 40; i += 7) light(X(i), Y(15.5), 18, '#ffe8b0');
        extras.push({ x: X(25), y: Y(17.5), a: 0 });
      },
      park() {
        R(cell.x, cell.y, CELL, CELL, '#5db55a');
        for (let y = 0; y < CELL; y += 4) for (let x = 0; x < CELL; x += 4) { const h = hs(x + cell.x, y + cell.y); if (h < 0.25) R(cell.x + x + 1, cell.y + y + 1, 2, 1, '#6ac566'); else if (h > 0.9) R(cell.x + x, cell.y + y + 2, 2, 1, '#4aa04a'); }
        markTracks();
        for (let ly = 0; ly < CT; ly++) for (let lx = 0; lx < CT; lx++) if (isTrack(lx, ly)) { R(X(lx), Y(ly), T, T, (lx + ly) % 2 ? '#e8e0c8' : '#ddd4b8'); }
        hold(24, 24, 13, 13, 0); hold(5, 5, 9, 9, 0); hold(3, 26, 12, 12, 0); hold(24, 2, 16, 6, 0); hold(26, 10, 12, 6, 0);
        // колесо обозрения
        { const cx = X(30) + 4, cy = Y(30) + 4; S(29, 29); S(30, 29); S(29, 30); S(30, 30); S(30, 31); S(29, 31);
          disc(cx, cy + 16, 3, '#00000030'); for (const a of [-0.45, 0.45]) for (let i = 0; i < 38; i++) R(Math.round(cx + Math.sin(a) * i), Math.round(cy + Math.cos(a) * i), 2, 2, '#ff6f91');
          g.strokeStyle = '#f2f2f2'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 34, 0, 6.29); g.stroke(); g.strokeStyle = '#ff4f9a'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, 28, 0, 6.29); g.stroke();
          for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.strokeStyle = '#d8d8e8'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34); g.stroke(); R(Math.round(cx + Math.cos(a) * 34) - 3, Math.round(cy + Math.sin(a) * 34) - 2, 6, 5, ['#ff4f6d', '#ffd23f', '#5ab8ff', '#8dff7a'][k % 4]); light(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34, 12, '#ffb0e0'); }
          disc(cx, cy, 4, '#ff4f9a'); light(cx, cy, 46, '#ffc0e8'); }
        // карусель
        { const cx = X(9) + 4, cy = Y(9) + 4; SR(8, 8, 3, 3); disc(cx, cy, 20, '#00000030'); disc(cx, cy, 19, '#e8e0c8'); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.fillStyle = k % 2 ? '#ff6f91' : '#ffffff'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 17, a, a + Math.PI / 4); g.fill(); }
          disc(cx, cy, 4, '#ffd23f'); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; R(Math.round(cx + Math.cos(a) * 12) - 1, Math.round(cy + Math.sin(a) * 12) - 1, 3, 3, ['#ffd23f', '#5ab8ff', '#8dff7a'][k % 3]); } light(cx, cy, 34, '#ffd0f0'); }
        // фонтан-сердце
        { const cx = X(9) + 4, cy = Y(32) + 4; SR(8, 31, 3, 3); disc(cx, cy, 20, '#9a9ab2'); disc(cx, cy, 17, '#4a9be0'); disc(cx, cy, 11, '#79bdf5'); disc(cx, cy, 5, '#fff'); R(cx - 1, cy - 8, 2, 6, '#ffffffc0');
          g.fillStyle = '#ff4f6d'; for (let r = 0; r < 7; r++) for (let c = 0; c < 9; c++) if ('.xx.xx...,xxxxxxxx.,xxxxxxxx.,.xxxxxx..,..xxxx...,...xx....,....x....'.split(',')[r] && '.xx.xx...,xxxxxxxx.,xxxxxxxx.,.xxxxxx..,..xxxx...,...xx....,....x....'.split(',')[r][c] === 'x') g.fillRect(cx - 9 + c * 2, cy + 14 + r * 2 - 22, 2, 2); }
        // киоски
        for (const lx of [26, 31, 36]) { const x = X(lx), y = Y(3); SR(lx, 3, 3, 2); R(x + 2, y + 3, 24, 16, '#20202e'); R(x, y, 24, 16, '#f2e6c8'); for (let i = 0; i < 24; i += 6) R(x + i, y, 3, 7, ['#ff6f91', '#5ab8ff', '#ffd23f'][(lx + i) % 3]); R(x + 8, y + 9, 8, 7, '#7a4a2a'); light(x + 12, y + 8, 20, '#ffd0a0'); }
        // клумба-сердце
        { const hx = X(28), hy = Y(11), H = ['..xx..xx..', '.xxxxxxxx.', '.xxxxxxxx.', '..xxxxxx..', '...xxxx...', '....xx....']; for (let r = 0; r < H.length; r++) for (let c = 0; c < H[r].length; c++) if (H[r][c] === 'x') R(hx + c * 4, hy + r * 4, 4, 4, ['#ff4f6d', '#ff8cc0', '#ffd23f'][(r + c) % 3]); }
        // скамейки и деревья
        for (const [bx, by] of [[14, 15], [20, 19], [14, 19], [20, 15], [26, 19], [32, 15], [8, 19]]) R(X(bx), Y(by) + 5, 12, 3, '#8a5a30');
        for (let ly = 0; ly < CT; ly++) for (let lx = 0; lx < CT; lx++) {
          if (isTrack(lx, ly) || occ[ly * CT + lx]) continue;
          const x = X(lx), y = Y(ly), h = hs(lx * 7 + 3, ly * 3 + 1);
          if (h < 0.1) { S(lx, ly); tree('round', x, y, hs(lx, ly)); } else if (h < 0.16) { R(x + 2, y + 3, 1, 1, ['#ff9fc4', '#fff', '#ffd23f'][lx % 3]); R(x + 5, y + 5, 1, 1, '#ff6f91'); }
        }
        extras.push({ x: X(21), y: Y(17.5), a: 0 });
      }
    };
    function drawTown(c) {
      g.drawImage(K.townMap(c.lay, c.seed, c.pal), c.x, c.y);
      for (let ly = 0; ly < CT; ly++) for (let lx = 0; lx < CT; lx++) {
        const i = (c.ty0 + ly) * WT + c.tx0 + lx;
        solid[i] = K.solidFor(c.lay, c.seed, lx * T + 4, ly * T + 4) ? 1 : 0; slow[i] = (lx % 8 < 3 || ly % 8 < 3) ? 0 : 1;
      }
      for (let k = 0; k < 5; k++) for (let j = 0; j < 5; j++) {
        const x = c.x + k * 64, y = c.y + j * 64; R(x + 1, y + 1, 1, 3, '#8a8a98'); R(x + 1, y, 2, 1, '#ffe45c'); light(x + 12, y + 12, 24, '#ffe6a0');
        if ((k + j) % 2) { R(x + 22, y + 22, 1, 3, '#8a8a98'); R(x + 21, y + 21, 2, 1, '#ffe45c'); }
      }
    }
    // ---- сборка ----
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const d = MAP[r][c];
      cell = { r, c, t: d.t, name: d.name, x: c * CELL, y: rowY(r), w: CELL, h: CELL, tx0: c * CT, ty0: r * (CT + HW / T), lay: d.lay, seed: d.seed, pal: d.pal, mill: d.mill };
      rng = mulberry(r * 977 + c * 131 + 7); occ = new Uint8Array(CT * CT);
      if (d.t === 'town') drawTown(cell); else gens[d.t]();
      cell.peds = PEDS[d.t === 'town' ? 'town' : d.t] || 0; cell.ani = ANIMALS[d.t] || null; cells.push(cell);
    }
    // трассы
    const gapCols = new Set();
    for (const c of cells) for (let lx = 0; lx < CT; lx++) if (c.t === 'town' ? lx % 8 < 3 : (lx >= 16 && lx <= 18)) gapCols.add(c.tx0 + lx);
    for (const hy of HWYS) {
      R(0, hy, WPX, HW, '#34344a'); R(0, hy, WPX, 8, '#4a4a58'); R(0, hy + 7, WPX, 1, '#f2f2f2'); R(0, hy + HW - 2, WPX, 1, '#f2f2f2');
      for (const yy of [24, 64]) for (let x = 0; x < WPX; x += 24) R(x, hy + yy, 12, 2, '#f2f2f2');
      const mrow = (hy + 40) / T;
      for (let tx = 0; tx < WT; tx++) {
        if (!gapCols.has(tx)) { solid[mrow * WT + tx] = 1; R(tx * T, mrow * T, T, T, '#7a7a88'); R(tx * T, mrow * T + 1, T, 3, '#b8b8c6'); R(tx * T, mrow * T + 1, T, 1, '#e0e0ea'); }
        else { R(tx * T, mrow * T, T, T, '#4a4a58'); R(tx * T + 2, mrow * T + 3, 4, 1, '#e8c547'); }
      }
      for (let x = 24; x < WPX; x += 72) { R(x, hy + 1, 1, 4, '#8a8a98'); R(x - 1, hy, 3, 1, '#ffe45c'); light(x, hy + 40, 30, '#ffe6a0'); }
    }
    const mini = document.createElement('canvas'); mini.width = 84; mini.height = 42;
    const mg = mini.getContext('2d'); mg.drawImage(canvas, 0, 0, 84, 42);
    const cellAt = (x, y) => { for (const c of cells) if (x >= c.x && y >= c.y && x < c.x + CELL && y < c.y + CELL) return c; return null; };
    const zoneOf = (x, y) => { if (HWYS.some(h => y >= h && y < h + HW)) return 'ТРАССА'; const c = cellAt(x, y); return c ? c.name : ''; };
    const start = cells.find(c => c.name === 'СЕРДЕЧНАЯ ГАВАНЬ');
    return { canvas, solid, slow, cells, lights, extras, mini, WPX, HPX, WT, HT, HWYS, HWH: HW, CELL, cellAt, zoneOf, start: { x: start.x + 140, y: start.y + 140 } };
  }
  return { build, WPX, HPX, CELL, COLS, ROWS };
})();
