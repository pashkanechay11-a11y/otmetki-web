/* Генератор большого мира для «Свободного города»: 7×4 области по 344 пикселя, между рядами три трассы.
   Города, аэропорт, военная база, автодром, торговый центр, мотель с заправкой, лес, снег, пустыня, ферма, пляж, порт и парк любви.
   Возвращает карту, коллизии, точки взаимодействия (СТО, оружейка, кафе, заправка, миссии) и взрывоопасные бочки. */
const World = (() => {
  const T = 8, CELL = 576, HW = 80, COLS = 11, ROWS = 7, CTN = 72;
  const WPX = COLS * CELL, HPX = ROWS * CELL + (ROWS - 1) * HW, WT = WPX / T, HT = HPX / T, NB = 9;
  const rowY = r => r * (CELL + HW);
  const HWYS = Array.from({ length: ROWS - 1 }, (_, i) => (i + 1) * CELL + i * HW);
  const town = (name, lay, seed, pal) => ({ t: 'town', name, lay, seed, pal });
  const MAP = [
    [{ t: 'snow', name: 'СНЕЖНЫЙ ПИК' }, { t: 'military', name: 'ВОЕННАЯ БАЗА' }, town('ЦЕНТРАЛЬНЫЙ', 'city', 45, 'neon'), { t: 'farm', name: 'ЗОЛОТЫЕ ПОЛЯ', mill: true }, town('УЮТНЫЙ ХОЛМ', 'resort', 5, 'tropic'), { t: 'forest', name: 'ГЛУХАЯ ЧАЩА' }, { t: 'lake', name: 'ЗЕРКАЛЬНОЕ ОЗЕРО' }, { t: 'snow', name: 'ЛЕДЯНОЙ ПЕРЕВАЛ' }, { t: 'camp', name: 'КЕМПИНГ СОСНЫ' }, { t: 'snow', name: 'СЕВЕРНЫЙ ХРЕБЕТ' }, town('СЕВЕРНЫЙ ПОСЁЛОК', 'old', 61, 'brick')],
    [{ t: 'desert', name: 'КАНЬОН' }, town('СТАРЫЙ ГОРОД', 'old', 9, 'brick'), { t: 'park', name: 'ПАРК ЛЮБВИ' }, { t: 'mall', name: 'ТОРГОВЫЙ ЦЕНТР' }, town('ТЁПЛЫЕ КЛЮЧИ', 'city', 13, 'neon'), { t: 'motel', name: 'МОТЕЛЬ У ТРАССЫ' }, { t: 'desert', name: 'ПЕСЧАНАЯ ПУСТЫНЯ' }, { t: 'quarry', name: 'КАРЬЕР' }, { t: 'fair', name: 'ЯРМАРКА' }, { t: 'forest', name: 'ШЕПЧУЩИЙ ЛЕС' }, { t: 'farm', name: 'РАНЧО' }],
    [{ t: 'forest', name: 'ТИХИЙ ЛЕС' }, { t: 'race', name: 'АВТОДРОМ' }, town('ЛУННЫЙ БЕРЕГ', 'resort', 21, 'sun'), { t: 'farm', name: 'ВЕТРЯНАЯ МЕЛЬНИЦА', mill: true }, town('ЦВЕТНАЯ СЛОБОДА', 'old', 27, 'harbor'), { t: 'airport', name: 'АЭРОПОРТ' }, { t: 'forest', name: 'СОСНОВЫЙ БОР' }, { t: 'stadium', name: 'СТАДИОН' }, town('ЗОЛОТАЯ МИЛЯ', 'city', 67, 'sun'), { t: 'lake', name: 'ГОЛУБОЕ ОЗЕРО' }, { t: 'drivein', name: 'АВТОКИНО' }],
    [{ t: 'forest', name: 'ЗЕЛЁНАЯ ДОЛИНА' }, town('ЗЕЛЁНЫЙ ПОСЁЛОК', 'resort', 41, 'tropic'), { t: 'farm', name: 'СОЛНЕЧНАЯ ФЕРМА' }, town('СЕРДЕЧНАЯ ГАВАНЬ', 'city', 0, 'harbor'), { t: 'desert', name: 'ОАЗИС' }, town('КИРПИЧНЫЙ ПОСЁЛОК', 'old', 49, 'brick'), { t: 'forest', name: 'ТЁМНЫЙ БОР' }, { t: 'camp', name: 'ЛЕСНОЙ ЛАГЕРЬ' }, { t: 'quarry', name: 'ГРАНИТНЫЙ КАРЬЕР' }, town('РЕЧНОЙ', 'resort', 73, 'tropic'), { t: 'military', name: 'ФОРТ' }],
    [{ t: 'desert', name: 'ДЮНЫ' }, { t: 'motel', name: 'ПУСТЫННЫЙ МОТЕЛЬ' }, { t: 'forest', name: 'ШИРОКИЙ ЛЕС' }, town('ВОСТОЧНЫЙ', 'old', 81, 'brick'), { t: 'park', name: 'ПАРК ЗАКАТА' }, { t: 'mall', name: 'ГАЛЕРЕЯ' }, { t: 'desert', name: 'СОЛЯНАЯ РАВНИНА' }, { t: 'airport', name: 'ВОЗДУШНАЯ ГАВАНЬ' }, { t: 'farm', name: 'ТИХИЕ ПОЛЯ' }, { t: 'forest', name: 'ДРЕМУЧИЙ ЛЕС' }, { t: 'race', name: 'АВТОДРОМ ЮГ' }],
    [{ t: 'forest', name: 'ГРИБНОЙ ЛЕС' }, town('ЯНТАРНЫЙ', 'resort', 89, 'sun'), { t: 'lake', name: 'ТИХОЕ ОЗЕРО' }, { t: 'farm', name: 'ЗЕЛЁНЫЕ ХОЛМЫ' }, town('ЗАПАДНЫЙ', 'city', 97, 'neon'), { t: 'camp', name: 'ЛАГЕРЬ У РЕКИ' }, { t: 'stadium', name: 'ЦЕНТРАЛЬНАЯ АРЕНА' }, { t: 'forest', name: 'ГЛУБОКИЙ БОР' }, town('ВИШНЁВЫЙ', 'old', 101, 'harbor'), { t: 'fair', name: 'ЛУНА-ПАРК' }, { t: 'drivein', name: 'АВТОКИНО ЮГ' }],
    [{ t: 'beach', name: 'САХАРНЫЙ БЕРЕГ' }, { t: 'port', name: 'ЖЕЛЕЗНЫЙ ПОРТ' }, { t: 'beach', name: 'ПАЛЬМОВАЯ БУХТА' }, town('ЮЖНЫЙ КВАРТАЛ', 'city', 33, 'neon'), { t: 'port', name: 'МАЯЧНАЯ ГАВАНЬ' }, { t: 'motel', name: 'ПРИБРЕЖНЫЙ МОТЕЛЬ' }, { t: 'beach', name: 'ЗАКАТНЫЙ ПЛЯЖ' }, { t: 'port', name: 'РЫБАЦКАЯ ГАВАНЬ' }, { t: 'beach', name: 'ЖЕМЧУЖНЫЙ ПЛЯЖ' }, { t: 'beach', name: 'БУХТА ВЕТРОВ' }, { t: 'beach', name: 'КОРАЛЛОВЫЙ БЕРЕГ' }]
  ];
  const ANIMALS = {
    forest: [['rabbit', 0.5], ['deer', 0.35], ['bear', 0.15]], snow: [['rabbit', 0.4], ['deer', 0.3], ['wolf', 0.3]],
    desert: [['camel', 0.35], ['coyote', 0.3], ['rabbit', 0.35]], farm: [['cow', 0.5], ['sheep', 0.5]], beach: [['crab', 1]],
    lake: [['deer', 0.5], ['rabbit', 0.5]], camp: [['rabbit', 0.4], ['deer', 0.4], ['bear', 0.2]], quarry: [['coyote', 0.6], ['rabbit', 0.4]]
  };
  const PEDS = { town: 18, park: 12, port: 4, beach: 6, farm: 2, mall: 12, airport: 6, race: 8, motel: 5, military: 3, fair: 16, stadium: 12, drivein: 6, lake: 3, camp: 4, quarry: 2 };
  const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  function build(K) {
    const hs = K.hs;
    // карта хранится полосами (по ряду зон) — один огромный canvas не влезает в лимиты телефонов
    const strips = [], stripY = [];
    for (let r = 0; r < ROWS; r++) { const cv = document.createElement('canvas'); cv.width = WPX; cv.height = CELL + (r < ROWS - 1 ? HW : 0); strips.push(cv); stripY.push(rowY(r)); }
    const canvas = {
      width: WPX, height: HPX, strips,
      // нарисовать кусок карты (sx,sy,sw,sh) в ctx (dx,dy,dw,dh), с масштабом
      draw(ctx, sx, sy, sw, sh, dx, dy, dw, dh) {
        if (dw === undefined) { dw = sw; dh = sh; }
        const kx = dw / sw, ky = dh / sh;
        for (let r = 0; r < ROWS; r++) {
          const y0 = stripY[r], y1 = y0 + strips[r].height;
          const a = Math.max(sy, y0), b = Math.min(sy + sh, y1); if (b <= a) continue;
          const ax = Math.max(sx, 0), bx = Math.min(sx + sw, WPX); if (bx <= ax) continue;
          ctx.drawImage(strips[r], ax, a - y0, bx - ax, b - a, dx + (ax - sx) * kx, dy + (a - sy) * ky, (bx - ax) * kx, (b - a) * ky);
        }
      }
    };
    let g = strips[0].getContext('2d');
    const solid = new Uint8Array(WT * HT), slow = new Uint8Array(WT * HT), water = new Uint8Array(WT * HT);
    const lights = [], extras = [], cells = [], pois = [], barrels = [];
    let cell, rng, occ;
    let CT = CTN, TRK = 30, CW = CELL;
    const hm = new Uint8Array(WT * HT);
    const X = lx => cell.x + lx * T, Y = ly => cell.y + ly * T;
    const idx = (lx, ly) => (cell.ty0 + ly) * WT + cell.tx0 + lx;
    const ok = (lx, ly) => lx >= 0 && ly >= 0 && lx < CT && ly < CT;
    const S = (lx, ly, v) => { if (ok(lx, ly)) solid[idx(lx, ly)] = v === undefined ? 1 : v; };
    const W_SET = (lx, ly, v) => { if (ok(lx, ly)) water[idx(lx, ly)] = v === undefined ? 1 : v; };
    const SL = (lx, ly, v) => { if (ok(lx, ly)) slow[idx(lx, ly)] = v === undefined ? 1 : v; };
    const SR = (lx, ly, w, h, v) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) S(lx + i, ly + j, v); };
    const HM = (lx, ly, w, h, val) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (ok(lx + i, ly + j)) hm[idx(lx + i, ly + j)] = val; };
    const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const disc = (cx, cy, r, c) => K.disc(g, Math.round(cx), Math.round(cy), r, c);
    const light = (x, y, r, c) => lights.push({ x, y, r, c: c || '#ffd890' });
    const poi = (x, y, type, label) => pois.push({ x, y, type, label });
    const barrel = (x, y, kind) => barrels.push({ x, y, kind: kind || 'barrel', hp: 1 });
    const pick = a => a[Math.floor(rng() * a.length)];
    const isTrack = (lx, ly) => (ly >= TRK && ly <= TRK + 2) || (lx >= TRK && lx <= TRK + 2);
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
      const x = X(lx), y = Y(ly); SR(lx, ly, 5, 4); HM(lx, ly, 5, 4, 15);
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
      const x = X(lx), y = Y(ly); SR(lx, ly, w, h); HM(lx, ly, w, h, 24); R(x + 3, y + 4, w * T, h * T, '#7a3a22'); R(x, y, w * T, h * T, '#b8603a');
      for (let i = 0; i < h * T; i += 5) R(x, y + i, w * T, 1, i % 10 ? '#a4502e' : '#c8704a'); R(x, y, w * T, 3, '#d8804a'); R(x + w * T - 3, y + 3, 3, h * T - 3, '#9a4a2a');
    }
    function adobe(lx, ly) {
      const x = X(lx), y = Y(ly); SR(lx, ly, 4, 3); HM(lx, ly, 4, 3, 14); R(x + 3, y + 4, 32, 24, '#20202e'); R(x, y, 32, 24, '#d8a868'); R(x, y, 32, 4, '#b88848'); R(x + 12, y + 12, 8, 12, '#3a6aa0'); R(x + 3, y + 9, 5, 5, '#2a2a3a'); R(x + 24, y + 9, 5, 5, '#2a2a3a'); R(x + 4, y + 10, 3, 3, '#ffe9a0');
      light(x + 6, y + 12, 16);
    }
    function barn(lx, ly) { const x = X(lx), y = Y(ly); SR(lx, ly, 6, 4); HM(lx, ly, 6, 4, 22); R(x + 3, y + 4, 48, 32, '#20202e'); R(x, y, 48, 32, '#b03a2a'); R(x, y, 48, 11, '#7a2a20'); R(x + 14, y + 12, 20, 20, '#f2e8dc'); for (let i = 0; i < 20; i++) { R(x + 14 + i, y + 12 + i, 1, 1, '#b03a2a'); R(x + 33 - i, y + 12 + i, 1, 1, '#b03a2a'); } }
    function silo(lx, ly) { const x = X(lx), y = Y(ly); SR(lx, ly, 2, 2); disc(x + 8, y + 8, 8, '#8a8a98'); disc(x + 8, y + 8, 6, '#b8b8c6'); disc(x + 7, y + 7, 2, '#e0e0ea'); }
    function farmhouse(lx, ly) { const x = X(lx), y = Y(ly); SR(lx, ly, 4, 3); HM(lx, ly, 4, 3, 17); R(x + 3, y + 4, 32, 24, '#20202e'); R(x, y, 32, 24, '#f0e0c0'); R(x, y, 32, 13, '#a04030'); R(x, y + 11, 32, 2, '#7a2a20'); R(x + 13, y + 14, 6, 10, '#7a4a2a'); R(x + 3, y + 15, 5, 5, '#8fd0ff'); R(x + 24, y + 15, 5, 5, '#8fd0ff'); light(x + 5, y + 18, 16); }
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
      for (let j = ly0; j <= ly1; j++) for (let i = lx0; i <= lx1; i++) { const x = X(i), y = Y(j); R(x, y, T, T, col); if (hs(i + cell.c * 7, j * 3 + cell.r) < 0.3) R(x + 1, y + 2, 5, 1, hi); S(i, j); W_SET(i, j); }
    }
    function planks(lx, ly, w, h, col) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = X(lx + i), y = Y(ly + j); R(x, y, T, T, col || '#a07040'); R(x, y + 3, T, 1, '#80542c'); R(x + (j % 2 ? 2 : 6), y, 1, T, '#80542c'); S(lx + i, ly + j, 0); SL(lx + i, ly + j, 0); W_SET(lx + i, ly + j, 0); } }
    function boat(lx, ly, col) { const x = X(lx), y = Y(ly); SR(lx, ly, 3, 2); HM(lx, ly, 3, 2, 8); R(x + 1, y + 3, 22, 9, '#00000030'); R(x, y + 2, 22, 9, col); R(x + 1, y + 2, 20, 3, '#f2f2f2'); R(x + 4, y + 5, 8, 4, '#4a2f1a'); R(x + 18, y + 4, 4, 1, '#ffffff'); }
    function jet(x, y, col) {
      R(x + 2, y + 10, 32, 8, '#00000030');
      R(x, y + 8, 34, 8, col || '#e8eef8'); R(x + 28, y + 9, 8, 6, '#cfd8e8'); R(x + 30, y + 10, 4, 4, '#3a6aa0');
      R(x + 10, y, 8, 24, '#d8e0ec'); R(x + 12, y + 1, 3, 22, '#ff4f6d');
      R(x + 1, y + 4, 4, 16, '#cfd8e8'); R(x + 1, y + 4, 2, 16, '#ff4f6d');
    }

    // ---- общая «дикая» область ----
    function wild(cfg) {
      R(cell.x, cell.y, CW, CW, cfg.ground);
      for (let y = 0; y < CW; y += 4) for (let x = 0; x < CW; x += 4) { const h = hs(x + cell.x, y + cell.y); if (h < 0.25) R(cell.x + x + (h * 12 | 0) % 3, cell.y + y + 1, 2, 1, cfg.sp1); else if (h > 0.9) R(cell.x + x, cell.y + y + 2, 2, 1, cfg.sp2); }
      markTracks();
      for (const st of cfg.structs) for (let n = 0; n < Math.ceil(st.n * (CT > 50 ? 2.6 : 1)); n++) { const p = reserve(st.w, st.h, st.pad === undefined ? 1 : st.pad); if (p) st.fn(p[0], p[1]); }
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
        R(cell.x, cell.y, CW, CW, '#5aa04a');
        for (let y = 0; y < CW; y += 4) for (let x = 0; x < CW; x += 4) { const h = hs(x + cell.x, y + cell.y); if (h < 0.25) R(cell.x + x + (h * 12 | 0) % 3, cell.y + y + 1, 2, 1, '#6ab55a'); else if (h > 0.9) R(cell.x + x, cell.y + y + 2, 2, 1, '#4d9040'); }
        markTracks();
        const kinds = ['wheat', 'corn', 'green', 'plow', 'wheat'];
        for (let n = 0; n < 13; n++) { const w = 9 + Math.floor(rng() * 5), h = 6 + Math.floor(rng() * 4), p = reserve(w, h, 1); if (p) field(p[0], p[1], w, h, kinds[n % 5]); }
        let p; for (let n = 0; n < 3; n++) { p = reserve(4, 3, 1); if (p) farmhouse(p[0], p[1]); p = reserve(6, 4, 1); if (p) barn(p[0], p[1]); p = reserve(2, 2, 1); if (p) silo(p[0], p[1]); }
        if (cell.mill) { p = reserve(3, 3, 1); if (p) windmill(p[0], p[1]); }
        for (let n = 0; n < 2; n++) { p = reserve(9, 9, 1); if (p) lake(p[0], p[1], 3, '#2f74c0', '#5aa0e0', '#c8b27a'); p = reserve(12, 8, 1); if (p) fence(p[0], p[1], 12, 8); }
        for (let ly = 0; ly < CT; ly++) for (let lx = 0; lx < CT; lx++) {
          const x = X(lx), y = Y(ly);
          if (isTrack(lx, ly)) { R(x, y, T, T, '#b48a55'); if (hs(lx + cell.c, ly) < 0.5) R(x + (hs(lx, ly + 9) * 6 | 0), y + (hs(ly, lx + 5) * 6 | 0), 2, 1, '#9a7344'); continue; }
          if (occ[ly * CT + lx]) continue;
          if (hs(lx * 7 + cell.c, ly * 3) < 0.04) { S(lx, ly); tree('round', x, y, hs(lx, ly)); } else flowerDecor(x, y, hs(lx * 11 + cell.c, ly * 7));
        }
        extras.push({ x: X(TRK + 5), y: Y(TRK + 1), a: 0 }, { x: X(TRK - 4), y: Y(TRK + 1.5), a: Math.PI });
      },
      beach() {
        R(cell.x, cell.y, CW, CW, '#f0dcaa');
        for (let y = 0; y < CW; y += 4) for (let x = 0; x < CW; x += 4) { const h = hs(x + cell.x, y + cell.y); if (h < 0.22) R(cell.x + x + 1, cell.y + y + 1, 2, 1, '#e2c98a'); else if (h > 0.92) R(cell.x + x, cell.y + y + 2, 2, 1, '#fff4d0'); }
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
        extras.push({ x: X(25), y: Y(17.5), a: 0, cls: 'sport' }, { x: X(14), y: Y(34), a: 0, cls: 'boat' });
      },
      port() {
        R(cell.x, cell.y, CW, CW, '#8d8d9c');
        for (let y = 0; y < CW; y += 4) for (let x = 0; x < CW; x += 4) { const h = hs(x + cell.x, y + cell.y); if (h < 0.2) R(cell.x + x + 1, cell.y + y + 1, 3, 1, '#9a9aa8'); else if (h > 0.93) R(cell.x + x, cell.y + y + 2, 2, 1, '#7a7a88'); }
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
        // бочки в порту
        for (const [bx, by] of [[21, 21], [23, 21], [12, 23], [30, 20]]) barrel(X(bx) + 4, Y(by) + 4, 'barrel');
        extras.push({ x: X(25), y: Y(17.5), a: 0 }, { x: X(9), y: Y(34), a: 0, cls: 'boat' });
        poi(X(17) + 4, Y(25), 'mission', '📞 ЗАКАЗ В ПОРТУ');
        poi(X(28), Y(25), 'rampage', '💀 БЕЗУМИЕ В ПОРТУ');
      },
      park() {
        R(cell.x, cell.y, CW, CW, '#5db55a');
        for (let y = 0; y < CW; y += 4) for (let x = 0; x < CW; x += 4) { const h = hs(x + cell.x, y + cell.y); if (h < 0.25) R(cell.x + x + 1, cell.y + y + 1, 2, 1, '#6ac566'); else if (h > 0.9) R(cell.x + x, cell.y + y + 2, 2, 1, '#4aa04a'); }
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
        poi(X(32) + 4, Y(6) + 4, 'cafe', '🍔 КАФЕ ПАРКА');
        // клумба-сердце
        { const hx = X(28), hy = Y(11), H = ['..xx..xx..', '.xxxxxxxx.', '.xxxxxxxx.', '..xxxxxx..', '...xxxx...', '....xx....']; for (let r = 0; r < H.length; r++) for (let c = 0; c < H[r].length; c++) if (H[r][c] === 'x') R(hx + c * 4, hy + r * 4, 4, 4, ['#ff4f6d', '#ff8cc0', '#ffd23f'][(r + c) % 3]); }
        for (const [bx, by] of [[14, 15], [20, 19], [14, 19], [20, 15], [26, 19], [32, 15], [8, 19]]) R(X(bx), Y(by) + 5, 12, 3, '#8a5a30');
        for (let ly = 0; ly < CT; ly++) for (let lx = 0; lx < CT; lx++) {
          if (isTrack(lx, ly) || occ[ly * CT + lx]) continue;
          const x = X(lx), y = Y(ly), h = hs(lx * 7 + 3, ly * 3 + 1);
          if (h < 0.1) { S(lx, ly); tree('round', x, y, hs(lx, ly)); } else if (h < 0.16) { R(x + 2, y + 3, 1, 1, ['#ff9fc4', '#fff', '#ffd23f'][lx % 3]); R(x + 5, y + 5, 1, 1, '#ff6f91'); }
        }
        extras.push({ x: X(21), y: Y(17.5), a: 0 });
      },
      // ---- НОВЫЕ ЛОКАЦИИ ----
      airport() {
        R(cell.x, cell.y, CW, CW, '#5d7a58');
        // бетонное поле
        R(X(2), Y(2), 39 * T, 39 * T, '#7d828f');
        // взлётно-посадочная полоса (горизонтальная)
        R(X(1), Y(22), 41 * T, 11 * T, '#2d2f3c');
        R(X(1), Y(22), 41 * T, 2, '#f2f2f2'); R(X(1), Y(33) - 2, 41 * T, 2, '#f2f2f2');
        for (let lx = 3; lx < 40; lx += 4) R(X(lx), Y(27) + 3, 16, 2, '#f2f2f2');
        for (let lx = 2; lx < 41; lx += 5) { R(X(lx), Y(22) + 2, 2, 2, '#5ab8ff'); R(X(lx), Y(32) + 4, 2, 2, '#5ab8ff'); light(X(lx) + 1, Y(22) + 3, 16, '#80c8ff'); light(X(lx) + 1, Y(32) + 5, 16, '#80c8ff'); }
        // подъездная дорога к трассе
        for (let ly = 0; ly < 22; ly++) for (let lx = 16; lx <= 18; lx++) R(X(lx), Y(ly), T, T, '#3a3a4a');
        // терминал
        SR(4, 4, 10, 6); HM(4, 4, 10, 6, 28); R(X(4) + 3, Y(4) + 4, 80, 48, '#20202e'); R(X(4), Y(4), 80, 48, '#cfd8e8'); R(X(4), Y(4), 80, 10, '#3a6aa0');
        for (let i = 4; i < 74; i += 8) R(X(4) + i, Y(4) + 38, 5, 8, '#8fd0ff');
        light(X(9), Y(10) + 4, 30, '#d0ecff');
        // диспетчерская вышка
        SR(22, 4, 4, 4); R(X(22) + 3, Y(4) + 4, 32, 32, '#20202e'); R(X(22), Y(4), 32, 32, '#b8c0d0'); R(X(22) + 4, Y(4) + 4, 24, 24, '#3a6aa0'); R(X(22) + 10, Y(4) + 10, 12, 12, '#ff4f6d'); light(X(24), Y(6), 34, '#ff8090');
        // ангар
        SR(29, 4, 10, 7); HM(29, 4, 10, 7, 30); R(X(29) + 3, Y(4) + 4, 80, 56, '#20202e'); R(X(29), Y(4), 80, 56, '#6a7284');
        for (let i = 0; i < 80; i += 8) R(X(29) + i, Y(4), 3, 56, '#7a8294');
        R(X(29) + 16, Y(4) + 48, 48, 8, '#222430');
        // самолёты на стоянке
        SR(6, 14, 5, 3); HM(6, 14, 5, 3, 12); jet(X(6), Y(14), '#f4f8ff');
        SR(30, 14, 5, 3); HM(30, 14, 5, 3, 12); jet(X(30), Y(14), '#ffe45c');
        // бочки с авиатопливом
        for (const [bx, by] of [[27, 11], [27, 13], [39, 15]]) barrel(X(bx) + 4, Y(by) + 4, 'barrel');
        extras.push({ x: X(17) + 4, y: Y(14), a: Math.PI / 2, cls: 'sport' }, { x: X(24), y: Y(17), a: 0, cls: 'sport' }, { x: X(20), y: Y(27), a: 0, cls: 'heli' });
        poi(X(12), Y(11) + 4, 'mission', '📞 РЕЙС ИЗ АЭРОПОРТА');
        poi(X(34), Y(12) + 4, 'gas', '⛽ АВИА-ЗАПРАВКА');
      },
      military() {
        R(cell.x, cell.y, CW, CW, '#4d5c46');
        R(X(3), Y(3), 37 * T, 37 * T, '#6e7268');
        // забор по периметру с воротами (сверху/снизу/слева/справа по трекам)
        for (let i = 3; i < 40; i++) {
          if (i < 16 || i > 18) { S(i, 3); S(i, 39); R(X(i), Y(3), T, 4, '#3a3d36'); R(X(i), Y(39) + 4, T, 4, '#3a3d36'); }
          if (i < 16 || i > 18) { S(3, i); S(39, i); R(X(3), Y(i), 4, T, '#3a3d36'); R(X(39) + 4, Y(i), 4, T, '#3a3d36'); }
        }
        // дороги внутри базы
        for (let i = 0; i < CT; i++) { for (let k = 16; k <= 18; k++) { R(X(i), Y(k), T, T, '#464a46'); R(X(k), Y(i), T, T, '#464a46'); } }
        // бункеры
        for (const [bx, by] of [[6, 6], [6, 26], [26, 6]]) {
          SR(bx, by, 8, 6); R(X(bx) + 3, Y(by) + 4, 64, 48, '#1e201e'); R(X(bx), Y(by), 64, 48, '#555d4e');
          R(X(bx) + 4, Y(by) + 4, 56, 40, '#666e5e'); R(X(bx) + 22, Y(by) + 38, 20, 10, '#2a2e28');
          light(X(bx) + 32, Y(by) + 46, 22, '#ffd870');
        }
        // вертолётная площадка
        const hx = X(31), hy = Y(30);
        R(hx - 20, hy - 20, 40, 40, '#4a4e48'); disc(hx, hy, 18, '#ffd23f'); disc(hx, hy, 15, '#4a4e48');
        R(hx - 6, hy - 8, 3, 16, '#ffd23f'); R(hx + 3, hy - 8, 3, 16, '#ffd23f'); R(hx - 6, hy - 2, 12, 3, '#ffd23f');
        light(hx, hy, 30, '#ffe080');
        // радарная вышка
        SR(22, 23, 2, 2); disc(X(23), Y(24), 7, '#a8b0a0'); disc(X(23), Y(24), 3, '#ff4f6d'); light(X(23), Y(24), 20, '#ff6060');
        // взрывоопасные бочки
        for (const [bx, by] of [[15, 11], [15, 13], [24, 12], [14, 26], [25, 29]]) barrel(X(bx) + 4, Y(by) + 4, 'barrel');
        extras.push({ x: X(21), y: Y(17), a: 0, cls: 'tank' }, { x: X(11), y: Y(17.5), a: Math.PI, cls: 'armor' }, { x: X(17.5), y: Y(24), a: Math.PI / 2, cls: 'cop' }, { x: X(31), y: Y(30), a: 0, cls: 'heli' });
        poi(X(10), Y(13) + 4, 'shop', '🔫 АРСЕНАЛ БАЗЫ');
        poi(X(26), Y(17) + 4, 'rampage', '💀 БЕЗУМИЕ НА БАЗЕ');
      },
      race() {
        R(cell.x, cell.y, CW, CW, '#4c9648');
        for (let y = 0; y < CW; y += 4) for (let x = 0; x < CW; x += 4) if (hs(x + cell.x, y + cell.y) < 0.2) R(cell.x + x, cell.y + y, 2, 1, '#5aa854');
        // въезды
        for (let i = 0; i < CT; i++) { for (let k = 16; k <= 18; k++) { R(X(i), Y(k), T, T, '#3a3a4a'); R(X(k), Y(i), T, T, '#3a3a4a'); } }
        // овальный гоночный трек
        const cx = cell.x + CW / 2, cy = cell.y + CW / 2;
        for (let ly = 3; ly < 40; ly++) for (let lx = 3; lx < 40; lx++) {
          const dx = (lx - 21) / 16, dy = (ly - 21) / 15, d = Math.hypot(dx, dy);
          if (d >= 0.56 && d <= 1.02) {
            R(X(lx), Y(ly), T, T, '#2f3142'); SL(lx, ly, 0);
            if (d > 0.94 || d < 0.63) R(X(lx), Y(ly), T, 2, (lx + ly) % 2 ? '#ff4f6d' : '#ffffff');
          } else if (d < 0.56) {
            SL(lx, ly, 1);
          }
        }
        // старт-финишная линия
        for (let j = 0; j < 7; j++) for (let i = 0; i < 2; i++) R(X(20) + i * 4, Y(6) + j * 4, 4, 4, (i + j) % 2 ? '#111' : '#fff');
        // трибуны по краям
        SR(13, 1, 16, 2); R(X(13), Y(1), 128, 16, '#c84b4b'); for (let i = 4; i < 124; i += 6) R(X(13) + i, Y(1) + 4, 3, 8, '#f4f4f4');
        SR(13, 40, 16, 2); R(X(13), Y(40), 128, 16, '#4b7ac8'); for (let i = 4; i < 124; i += 6) R(X(13) + i, Y(40) + 4, 3, 8, '#f4f4f4');
        light(cx, Y(8), 36, '#fff0b0'); light(cx, Y(35), 36, '#fff0b0'); light(X(8), cy, 32, '#fff0b0'); light(X(35), cy, 32, '#fff0b0');
        // спорткары на старте
        extras.push({ x: X(18), y: Y(8), a: 0, cls: 'sport' }, { x: X(18), y: Y(10), a: 0, cls: 'sport' }, { x: X(25), y: Y(34), a: Math.PI, cls: 'sport' });
        poi(cx, cy, 'garage', '🔧 ПИТ-СТОП');
        poi(X(21), Y(13), 'mission', '📞 УЛИЧНАЯ ГОНКА');
        poi(X(21), Y(29), 'rampage', '💀 БЕЗУМИЕ НА ТРЕКЕ');
      },
      mall() {
        R(cell.x, cell.y, CW, CW, '#b8b8c8');
        for (let ly = 0; ly < CT; ly++) for (let lx = 0; lx < CT; lx++) {
          if (isTrack(lx, ly)) R(X(lx), Y(ly), T, T, '#3a3a4a');
          else if ((lx + ly) % 2 === 0) R(X(lx), Y(ly), T, T, '#c2c2d2');
        }
        // главный торговый центр
        SR(5, 4, 10, 10); HM(5, 4, 10, 10, 34); R(X(5) + 4, Y(4) + 5, 80, 80, '#20202e'); R(X(5), Y(4), 80, 80, '#e8e4f4');
        R(X(5), Y(4), 80, 14, '#ff4f9a'); R(X(5) + 8, Y(4) + 20, 64, 44, '#8fd0ff'); R(X(5) + 28, Y(4) + 70, 24, 10, '#3a3a4a');
        light(X(10), Y(14), 38, '#ffb0e0');
        // второй корпус (оружейка / кафе)
        SR(24, 4, 14, 9); HM(24, 4, 14, 9, 30); R(X(24) + 4, Y(4) + 5, 112, 72, '#20202e'); R(X(24), Y(4), 112, 72, '#dfd8ec');
        R(X(24), Y(4), 54, 12, '#ffd23f'); R(X(24) + 58, Y(4), 54, 12, '#5ad1c8');
        light(X(28), Y(13), 28, '#ffe080'); light(X(35), Y(13), 28, '#90f0e8');
        // парковка снизу
        R(X(23), Y(22), 16 * T, 16 * T, '#383848');
        for (let i = 0; i < 6; i++) R(X(24 + i * 2.5), Y(23), 1, 24, '#f2f2f2');
        for (let i = 0; i < 6; i++) R(X(24 + i * 2.5), Y(32), 1, 24, '#f2f2f2');
        // фонтан слева снизу
        const fx = X(10), fy = Y(30); SR(9, 29, 3, 3); disc(fx, fy, 18, '#8a8aa2'); disc(fx, fy, 14, '#4a9be0'); disc(fx, fy, 6, '#90d8ff'); light(fx, fy, 28, '#90d8ff');
        extras.push({ x: X(27), y: Y(25), a: Math.PI / 2, cls: 'sport' }, { x: X(33), y: Y(25), a: Math.PI / 2 }, { x: X(30), y: Y(34), a: -Math.PI / 2 });
        poi(X(27), Y(14), 'shop', '🔫 ОРУЖЕЙКА ТЦ');
        poi(X(35), Y(14), 'cafe', '🍔 ФУДКОРТ');
        poi(X(10), Y(15), 'mission', '📞 ЗАДАНИЕ В ТЦ');
        poi(X(18), Y(14), 'bank', '💰 БАНК ТЦ');
      },
      motel() {
        R(cell.x, cell.y, CW, CW, '#c8b078');
        for (let y = 0; y < CW; y += 4) for (let x = 0; x < CW; x += 4) if (hs(x + cell.x, y + cell.y) < 0.2) R(cell.x + x, cell.y + y, 2, 1, '#b89f68');
        for (let i = 0; i < CT; i++) { for (let k = 16; k <= 18; k++) { R(X(i), Y(k), T, T, '#3a3a4a'); R(X(k), Y(i), T, T, '#3a3a4a'); } }
        // площадка заправки
        R(X(22), Y(5), 16 * T, 10 * T, '#585866');
        // навес заправки (проезжаемый вокруг колонок)
        R(X(25), Y(7), 80, 44, '#e8453a'); R(X(25) + 4, Y(7) + 4, 72, 36, '#f4f4f4'); R(X(25) + 8, Y(7) + 8, 64, 28, '#585866');
        light(X(30), Y(9) + 4, 38, '#fff0b0');
        // бензоколонки (взрывоопасные!)
        for (const bx of [27, 30, 33]) barrel(X(bx) + 4, Y(9) + 4, 'pump');
        // здание мотеля
        SR(4, 22, 11, 5); HM(4, 22, 11, 5, 20); R(X(4) + 3, Y(22) + 4, 88, 40, '#20202e'); R(X(4), Y(22), 88, 40, '#f2d8c0'); R(X(4), Y(22), 88, 10, '#ff6f91');
        for (let i = 6; i < 82; i += 14) { R(X(4) + i, Y(22) + 26, 8, 14, '#5a3a22'); R(X(4) + i + 2, Y(22) + 14, 6, 6, '#ffe9a0'); }
        light(X(9), Y(27), 30, '#ffb0c8');
        // бассейн мотеля
        SR(6, 30, 7, 5); R(X(6) - 2, Y(30) - 2, 60, 44, '#e8e8f0'); R(X(6), Y(30), 56, 40, '#40b8f0'); R(X(6) + 4, Y(30) + 4, 48, 8, '#7ad8ff');
        // СТО / гараж рядом
        SR(24, 24, 10, 7); HM(24, 24, 10, 7, 24); R(X(24) + 3, Y(24) + 4, 80, 56, '#20202e'); R(X(24), Y(24), 80, 56, '#6e7688'); R(X(24), Y(24), 80, 12, '#3a8ad8');
        R(X(24) + 20, Y(24) + 44, 40, 12, '#222430'); light(X(29), Y(31), 32, '#90d0ff');
        extras.push({ x: X(24), y: Y(13), a: 0 }, { x: X(11), y: Y(17), a: Math.PI });
        poi(X(29), Y(32) + 4, 'garage', '🔧 СТО PAY-N-SPRAY');
        poi(X(30), Y(13) + 4, 'gas', '⛽ ЗАПРАВКА');
        poi(X(10), Y(28), 'cafe', '🍔 ЗАКУСОЧНАЯ');
      }
      ,
      lake() {
        wild({ ground: '#3f7d46', sp1: '#488a4f', sp2: '#347040', dirt: '#b48a55', dirt2: '#9a7344', nz: (lx, ly) => vn(lx / 6, ly / 6),
          treeP: f => Math.max(0.02, Math.min(0.6, (f - 0.3) * 1.4)), tree: (lx, ly) => (vn(lx / 9 + 40, ly / 9) > 0.55 ? 'pine' : 'round'), decor: flowerDecor,
          structs: [{ w: 22, h: 22, n: 2, fn: (lx, ly) => lake(lx, ly, 9, '#2f74c0', '#5aa0e0', '#c8b27a') }, { w: 16, h: 16, n: 1, fn: (lx, ly) => lake(lx, ly, 6, '#2f84d0', '#6ab0f0', '#d8c28a') },
            { w: 5, h: 4, n: 3, fn: (lx, ly) => cabin(lx, ly) }, { w: 6, h: 5, n: 1, fn: camp, pad: 2 }] });
      },
      camp() {
        wild({ ground: '#35703c', sp1: '#3d7e45', sp2: '#2b5f33', dirt: '#b48a55', dirt2: '#9a7344', nz: (lx, ly) => vn(lx / 5, ly / 5),
          treeP: f => Math.max(0.03, Math.min(0.8, (f - 0.2) * 1.7)), tree: (lx, ly) => (vn(lx / 9 + 40, ly / 9) > 0.45 ? 'pine' : 'round'), decor: flowerDecor,
          structs: [{ w: 6, h: 5, n: 4, fn: camp, pad: 2 }, { w: 5, h: 4, n: 4, fn: (lx, ly) => cabin(lx, ly) }, { w: 10, h: 10, n: 1, fn: (lx, ly) => lake(lx, ly, 3.5, '#2f74c0', '#5aa0e0', '#c8b27a') }] });
      },
      quarry() {
        wild({ ground: '#9a9288', sp1: '#8a8278', sp2: '#aaa298', dirt: '#7a7064', dirt2: '#6a6054', nz: (lx, ly) => vn(lx / 4, ly / 4),
          treeP: f => 0.006 + f * 0.02, tree: 'round',
          decor: (x, y, h) => { if (h < 0.06) { R(x + 2, y + 4, 4, 3, '#7a766e'); R(x + 2, y + 4, 4, 1, '#b0aaa0'); } else if (h < 0.09) { R(x + 1, y + 5, 6, 1, '#b8b0a4'); } },
          structs: [{ w: 4, h: 3, n: 5, fn: (lx, ly) => mesa(lx, ly, 4, 3) }, { w: 7, h: 5, n: 2, fn: (lx, ly) => mesa(lx, ly, 7, 5) }, { w: 10, h: 10, n: 1, fn: (lx, ly) => lake(lx, ly, 3.5, '#3a7a9a', '#6aa8c8', '#9a9288') },
            { w: 1, h: 1, n: 6, pad: 1, fn: (lx, ly) => { S(lx, ly); barrel(X(lx) + 4, Y(ly) + 4, 'barrel'); } }, { w: 5, h: 3, n: 2, fn: (lx, ly) => { SR(lx, ly, 5, 3); HM(lx, ly, 5, 3, 16); R(X(lx) + 2, Y(ly) + 3, 40, 24, '#20202e'); R(X(lx), Y(ly), 40, 24, '#e8a92a'); R(X(lx) + 4, Y(ly) + 4, 14, 10, '#8fd0ff'); R(X(lx), Y(ly) + 20, 40, 4, '#3a3a46'); } }] });
        extras.push({ x: X(TRK + 5), y: Y(TRK + 1), a: 0 });
      },
      fair() {
        R(cell.x, cell.y, CW, CW, '#6fbf68');
        for (let y = 0; y < CW; y += 4) for (let x = 0; x < CW; x += 4) { const h = hs(x + cell.x, y + cell.y); if (h < 0.25) R(cell.x + x + 1, cell.y + y + 1, 2, 1, '#7ed07a'); else if (h > 0.9) R(cell.x + x, cell.y + y + 2, 2, 1, '#5aa858'); }
        markTracks();
        for (let ly = 0; ly < CT; ly++) for (let lx = 0; lx < CT; lx++) if (isTrack(lx, ly)) R(X(lx), Y(ly), T, T, (lx + ly) % 2 ? '#f0d8b0' : '#e8cfa4');
        // большое колесо
        { const cx = X(30) + 4, cy = Y(8) + 4; SR(29, 7, 3, 4); HM(29, 7, 3, 4, 40);
          for (const a of [-0.5, 0.5]) for (let i = 0; i < 40; i++) R(Math.round(cx + Math.sin(a) * i), Math.round(cy + Math.cos(a) * i), 2, 2, '#4f8dff');
          g.strokeStyle = '#f2f2f2'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 34, 0, 6.29); g.stroke(); g.strokeStyle = '#ffd23f'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, 27, 0, 6.29); g.stroke();
          for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; g.strokeStyle = '#d8d8e8'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34); g.stroke(); R(Math.round(cx + Math.cos(a) * 34) - 3, Math.round(cy + Math.sin(a) * 34) - 2, 6, 5, ['#ff4f6d', '#ffd23f', '#5ab8ff', '#8dff7a', '#c28bff'][k % 5]); }
          disc(cx, cy, 4, '#ffd23f'); light(cx, cy, 52, '#ffe6a0'); hold(24, 0, 14, 12, 0); }
        // карусели и шатры
        for (const [lx, ly, col] of [[6, 6, '#ff6f91'], [6, 26, '#5ab8ff'], [26, 26, '#ffd23f']]) { const cx = X(lx) + 4, cy = Y(ly) + 4; SR(lx - 1, ly - 1, 3, 3); HM(lx - 1, ly - 1, 3, 3, 12); disc(cx, cy, 20, '#00000030'); disc(cx, cy, 19, '#f2e6c8'); for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? col : '#ffffff'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 17, k * Math.PI / 4, (k + 1) * Math.PI / 4); g.fill(); } disc(cx, cy, 4, '#ffd23f'); light(cx, cy, 34, '#ffd0f0'); hold(lx - 3, ly - 3, 8, 8, 0); }
        for (const [lx, ly] of [[22, 20], [34, 20], [6, 36], [24, 36], [34, 36]]) { const x = X(lx), y = Y(ly); SR(lx, ly, 4, 3); HM(lx, ly, 4, 3, 14); R(x + 3, y + 4, 32, 24, '#20202e'); R(x, y, 32, 24, '#f2e6c8'); for (let i = 0; i < 32; i += 8) R(x + i, y, 4, 24, ['#ff6f91', '#5ab8ff', '#ffd23f', '#8dff7a'][((i / 8) + lx) % 4]); R(x + 12, y + 12, 8, 12, '#7a4a2a'); light(x + 16, y + 8, 22, '#ffd0a0'); hold(lx, ly, 4, 3, 1); }
        poi(X(21) + 4, Y(13) + 4, 'cafe', '🍭 СЛАДОСТИ ЯРМАРКИ'); poi(X(20) + 4, Y(24), 'mission', '📞 МИССИЯ ЯРМАРКИ');
        for (let ly = 0; ly < CT; ly++) for (let lx = 0; lx < CT; lx++) {
          if (isTrack(lx, ly) || occ[ly * CT + lx]) continue; const x = X(lx), y = Y(ly), h = hs(lx * 7 + cell.c, ly * 3 + 2);
          if (h < 0.05) { S(lx, ly); tree('round', x, y, hs(lx, ly)); } else if (h < 0.1) { R(x + 2, y + 3, 1, 1, ['#ff9fc4', '#fff', '#ffd23f'][lx % 3]); }
        }
        extras.push({ x: X(21), y: Y(17.5), a: 0 });
      },
      stadium() {
        R(cell.x, cell.y, CW, CW, '#7a8a6a');
        for (let y = 0; y < CW; y += 4) for (let x = 0; x < CW; x += 4) if (hs(x + cell.x, y + cell.y) < 0.2) R(cell.x + x + 1, cell.y + y + 1, 2, 1, '#6a7a5a');
        markTracks();
        for (let ly = 0; ly < CT; ly++) for (let lx = 0; lx < CT; lx++) if (isTrack(lx, ly)) { R(X(lx), Y(ly), T, T, '#3a3a4a'); if (lx === 17 && ly % 2 === 0) R(X(lx) + 3, Y(ly), 2, 4, '#e8c547'); if (ly === 17 && lx % 2 === 0) R(X(lx), Y(ly) + 3, 4, 2, '#e8c547'); }
        const ccx = 30.5, ccy = 30.5, rx = 11.5, ry = 11;
        for (let ly = 19; ly < 43; ly++) for (let lx = 19; lx < 43; lx++) {
          const dx = (lx + 0.5 - ccx) / rx, dy = (ly + 0.5 - ccy) / ry, d = Math.hypot(dx, dy), x = X(lx), y = Y(ly);
          if (d > 1.02) { if (hs(lx * 3, ly * 7) < 0.1) R(x + 2, y + 3, 1, 1, '#8a9a7a'); continue; }
          if (d > 0.8) { if (ly < 21 && lx >= 29 && lx <= 32) { R(x, y, T, T, '#d8d8e0'); continue; } S(lx, ly); HM(lx, ly, 1, 1, 22); R(x, y, T, T, (lx + ly) % 2 ? '#c04a4a' : '#a83a3a'); if (hs(lx, ly) < 0.3) R(x + 2, y + 2, 2, 2, ['#ffd23f', '#5ab8ff', '#fff'][(lx + ly) % 3]); R(x, y + T - 1, T, 1, '#7a2a2a'); }
          else { R(x, y, T, T, Math.floor((lx - 19) / 2) % 2 ? '#4fa84a' : '#5db858'); if (Math.abs(lx + 0.5 - ccx) < 0.5 || Math.abs(ly + 0.5 - ccy) < 0.5) R(x, y, T, 1, '#ffffff90'); }
        }
        disc(X(30) + 8, Y(30) + 8, 10, '#ffffff30'); light(X(30), Y(24), 70, '#fff8d0'); light(X(24), Y(30), 70, '#fff8d0'); light(X(36), Y(30), 70, '#fff8d0');
        hold(19, 19, 24, 24, 0);
        poi(X(27), Y(19) + 4, 'cafe', '🍔 БУФЕТ АРЕНЫ'); poi(X(8) + 4, Y(8), 'mission', '📞 МИССИЯ АРЕНЫ');
        for (let n = 0; n < 8; n++) { const p = reserve(3, 3, 1, 2, 16); if (p) { S(p[0], p[1]); tree('round', X(p[0]), Y(p[1]), hs(p[0], p[1])); } }
        extras.push({ x: X(17), y: Y(6), a: Math.PI / 2 });
      },
      drivein() {
        R(cell.x, cell.y, CW, CW, '#8a8a7a');
        for (let y = 0; y < CW; y += 4) for (let x = 0; x < CW; x += 4) if (hs(x + cell.x, y + cell.y) < 0.25) R(cell.x + x + 1, cell.y + y + 1, 2, 1, '#7a7a6c');
        markTracks();
        for (let ly = 0; ly < CT; ly++) for (let lx = 0; lx < CT; lx++) if (isTrack(lx, ly)) { R(X(lx), Y(ly), T, T, '#3a3a4a'); if (lx === 17 && ly % 2 === 0) R(X(lx) + 3, Y(ly), 2, 4, '#e8c547'); if (ly === 17 && lx % 2 === 0) R(X(lx), Y(ly) + 3, 4, 2, '#e8c547'); }
        // огромный экран
        { const x = X(21), y = Y(1); SR(21, 1, 20, 2); HM(21, 1, 20, 2, 60); R(x + 4, y + 6, 160, 16, '#20202e'); R(x, y, 160, 16, '#f4f4f8'); R(x + 4, y + 3, 152, 10, '#a8d8ff'); R(x + 40, y + 5, 24, 5, '#fff'); R(x + 90, y + 6, 30, 4, '#fff'); for (let i = 20; i < 160; i += 40) R(x + i, y + 16, 3, 4, '#555'); light(x + 80, y + 18, 90, '#c8e8ff'); }
        const cols = ['#ff6f91', '#5ab8ff', '#8dff7a', '#ffd23f', '#c28bff', '#f2f2f2', '#e8453a'];
        for (let row = 0; row < 5; row++) for (let i = 0; i < 6; i++) { const lx = 20 + i * 3 + (row % 2), ly = 6 + row * 2 + 2; if (hs(i * 5 + row, cell.c + row * 3) < 0.7) { const x = X(lx), y = Y(ly), c = cols[(i + row * 2) % cols.length]; SR(lx, ly, 2, 1); HM(lx, ly, 2, 1, 9); R(x + 1, y + 2, 16, 8, '#00000040'); R(x, y, 16, 8, c); R(x + 10, y + 1, 5, 6, '#8fd0ff'); R(x + 1, y + 1, 2, 2, '#fff8c0'); } }
        // касса-кафе
        { const x = X(21), y = Y(25); SR(21, 25, 5, 3); HM(21, 25, 5, 3, 16); R(x + 3, y + 4, 40, 24, '#20202e'); R(x, y, 40, 24, '#e8c8a0'); for (let i = 0; i < 40; i += 8) R(x + i, y, 4, 8, i % 16 ? '#ff6f91' : '#fff'); R(x + 14, y + 12, 12, 12, '#7a4a2a'); light(x + 20, y + 10, 30, '#ffd8a0'); poi(x + 20, y + 28, 'cafe', '🍿 ПОПКОРН-КАФЕ'); }
        poi(X(8) + 4, Y(8), 'mission', '📞 МИССИЯ АВТОКИНО');
        for (let ly = 0; ly < CT; ly++) for (let lx = 0; lx < CT; lx++) {
          if (isTrack(lx, ly) || occ[ly * CT + lx]) continue; const x = X(lx), y = Y(ly), h = hs(lx * 7 + 5, ly * 3 + 1);
          if (lx < 16 && h < 0.07) { S(lx, ly); tree('round', x, y, hs(lx, ly)); } else if (h < 0.05) { R(x + 2, y + 5, 3, 1, '#6a6a5c'); }
        }
        extras.push({ x: X(21), y: Y(17.5), a: 0 });
      }
    };
    // ---- обрамление спец-локаций (они 43×43 клетки в центре большой ячейки) ----
    const RING = {
      airport: { g: '#5d7a58', s1: '#67855f', tree: 'round', p: 0.03 }, military: { g: '#4d5c46', s1: '#56664e', tree: 'pine', p: 0.1 },
      race: { g: '#4c9648', s1: '#5aa854', tree: 'round', p: 0.04 }, mall: { g: '#a9a9b8', s1: '#b4b4c4', tree: 'round', p: 0.015 },
      motel: { g: '#c8b078', s1: '#b89f68', tree: 'cactus', p: 0.012 }, park: { g: '#5db55a', s1: '#6ac566', tree: 'round', p: 0.09 },
      fair: { g: '#6fbf68', s1: '#7ed07a', tree: 'round', p: 0.05 }, stadium: { g: '#6a8a5a', s1: '#5a7a4a', tree: 'round', p: 0.04 }, drivein: { g: '#8a8a7a', s1: '#7a7a6c', tree: 'round', p: 0.02 },
      beach: { g: '#f0dcaa', s1: '#e2c98a', tree: 'palm', p: 0.025 }, port: { g: '#8d8d9c', s1: '#9a9aa8', tree: null, p: 0 }
    };
    function ringFill(type, ox, oy) {
      const cfg = RING[type], coast = type === 'beach' || type === 'port';
      R(cell.x, cell.y, CELL, CELL, cfg.g);
      for (let y = 0; y < CELL; y += 4) for (let x = 0; x < CELL; x += 4) if (hs(x + cell.x, y + cell.y) < 0.22) R(cell.x + x + 1, cell.y + y + 1, 2, 1, cfg.s1);
      for (let ly = 0; ly < CTN; ly++) for (let lx = 0; lx < CTN; lx++) {
        if (lx >= ox && lx < ox + 43 && ly >= oy && ly < oy + 43) continue;
        const x = X(lx), y = Y(ly);
        if (lx >= 30 && lx <= 32) { R(x, y, T, T, '#3a3a4a'); if (lx === 31 && ly % 2 === 0) R(x + 3, y, 2, 4, '#e8c547'); continue; }
        if (!coast && ly >= 30 && ly <= 32) { R(x, y, T, T, '#3a3a4a'); if (ly === 31 && lx % 2 === 0) R(x, y + 3, 4, 2, '#e8c547'); continue; }
        if (coast && ly >= oy + 29) continue;
        SL(lx, ly);
        if (cfg.tree && hs(lx * 7 + cell.c * 3, ly * 5 + cell.r) < cfg.p) { S(lx, ly); tree(cfg.tree, x, y, hs(lx, ly)); }
      }
    }
    function special(type) {
      const ox = 14, oy = (type === 'beach' || type === 'port') ? CTN - 43 : 14;
      ringFill(type, ox, oy);
      const sx = cell.x, sy = cell.y, t0 = cell.tx0, y0 = cell.ty0, svOcc = occ;
      cell.x += ox * T; cell.y += oy * T; cell.tx0 += ox; cell.ty0 += oy; CT = 43; TRK = 16; CW = 344; occ = new Uint8Array(43 * 43);
      gens[type]();
      cell.x = sx; cell.y = sy; cell.tx0 = t0; cell.ty0 = y0; CT = CTN; TRK = 30; CW = CELL; occ = svOcc;
      if (type === 'beach' || type === 'port') {
        const col = type === 'beach' ? ['#2f8fd0', '#7ac0f0'] : ['#2a6fb0', '#5a9ad8'], shore = type === 'beach' ? '#d8c08a' : '#7a6a54';
        for (let lx = 0; lx < CTN; lx++) if (lx < ox || lx >= ox + 43) R(X(lx), Y(oy + 29), T, T, shore);
        sea(0, oy + 30, ox - 1, CTN - 1, col[0], col[1]); sea(ox + 43, oy + 30, CTN - 1, CTN - 1, col[0], col[1]);
      }
    }

    // ---- большие города: сетка улиц 9×9 кварталов (шаг 64 px, дорога 24 px, квартал 40×40) ----
    const STY = {
      city: { grass: '#5fae5a', lawn: '#6fbf68', roofs: ['#8a93a8', '#6f7a92', '#a0a8b8', '#5f6b85', '#b7bfce', '#7d8aa6'], house: ['#c0584a', '#8a4a3a', '#d4a050', '#6f8a9a'] },
      resort: { grass: '#6cc06a', lawn: '#7ed07a', roofs: ['#ff8a65', '#ffd54f', '#4fc3f7', '#f48fb1', '#aed581', '#e8e8f0'], house: ['#ff8a65', '#f48fb1', '#ffd54f', '#4fc3f7'] },
      old: { grass: '#5a9a52', lawn: '#68a860', roofs: ['#a04030', '#8a3a2a', '#b45a3a', '#7a4a3a', '#6a5a4a', '#8e6a50'], house: ['#a04030', '#b45a3a', '#8a3a2a', '#6a4a3a'] }
    };
    const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16), r = Math.min(255, (n >> 16 & 255) * f) | 0, gg = Math.min(255, (n >> 8 & 255) * f) | 0, b = Math.min(255, (n & 255) * f) | 0; return '#' + ((1 << 24) | (r << 16) | (gg << 8) | b).toString(16).slice(1); };
    function drawTown(c) {
      const st = STY[c.lay] || STY.city, rr = mulberry(c.seed * 7919 + 13), rp = a => a[Math.floor(rr() * a.length)];
      const roofs = st.roofs.slice(); if (c.pal === 'neon') roofs.push('#c94fe0', '#2fd6e8', '#ff4f9a');
      const carCols = ['#4f8dff', '#ffb15c', '#8dff7a', '#c28bff', '#f2f2f2', '#ff6f91', '#e8453a', '#3a3a46'];
      // фон и дороги
      R(c.x, c.y, CELL, CELL, st.grass);
      for (let y = 0; y < CELL; y += 4) for (let x = 0; x < CELL; x += 4) { const h = hs(x + c.x, y + c.y); if (h < 0.2) R(c.x + x + 1, c.y + y + 1, 2, 1, shade(st.grass, 1.08)); else if (h > 0.92) R(c.x + x, c.y + y + 2, 2, 1, shade(st.grass, 0.9)); }
      for (let ly = 0; ly < CTN; ly++) for (let lx = 0; lx < CTN; lx++) {
        const road = lx % 8 < 3 || ly % 8 < 3; slow[(c.ty0 + ly) * WT + c.tx0 + lx] = road ? 0 : 1;
        if (road) { R(c.x + lx * T, c.y + ly * T, T, T, '#3a3a4a'); if (hs(lx + c.seed, ly * 3) < 0.12) R(c.x + lx * T + (hs(lx, ly) * 5 | 0), c.y + ly * T + (hs(ly, lx) * 6 | 0), 2, 1, '#454558'); }
      }
      for (let k = 0; k < NB; k++) {
        const o = k * 64;
        for (let p = 0; p < CELL; p += 16) {
          if (((p + 4) % 64) < 24 || ((p + 4) % 64) > 52 && false) continue;
        }
        for (let p = 0; p < CELL; p += 16) {
          if (p % 64 < 24 && (p + 8) % 64 < 24) continue; // перекрёсток
          if (p % 64 >= 24 || (p + 8) % 64 >= 24) { R(c.x + o + 11, c.y + p + 4, 2, 8, '#e8c547'); R(c.x + p + 4, c.y + o + 11, 8, 2, '#e8c547'); }
        }
        R(c.x + o, c.y, 1, CELL, '#b8b8c6'); R(c.x + o + 23, c.y, 1, CELL, '#b8b8c6'); R(c.x, c.y + o, CELL, 1, '#b8b8c6'); R(c.x, c.y + o + 23, CELL, 1, '#b8b8c6');
      }
      // перекрёстки: чистый асфальт, зебры, светофоры, фонари
      for (let ky = 0; ky < NB; ky++) for (let kx = 0; kx < NB; kx++) {
        const ix = c.x + kx * 64, iy = c.y + ky * 64;
        R(ix, iy, 24, 24, '#3a3a4a'); R(ix + 10, iy + 10, 4, 4, '#454558');
        if (ky > 0) for (let i = 0; i < 6; i++) R(ix + 2 + i * 4, iy - 7, 2, 6, '#e8e8f0');
        if (ky < NB - 1) for (let i = 0; i < 6; i++) R(ix + 2 + i * 4, iy + 25, 2, 6, '#e8e8f0');
        if (kx > 0) for (let i = 0; i < 6; i++) R(ix - 7, iy + 2 + i * 4, 6, 2, '#e8e8f0');
        if (kx < NB - 1) for (let i = 0; i < 6; i++) R(ix + 25, iy + 2 + i * 4, 6, 2, '#e8e8f0');
        R(ix + 22, iy + 22, 2, 2, '#22222c'); R(ix + 22, iy + 22, 2, 1, (kx + ky) % 2 ? '#ff5a5a' : '#5aff7a'); R(ix, iy, 2, 2, '#22222c'); R(ix, iy, 2, 1, (kx + ky) % 2 ? '#5aff7a' : '#ff5a5a');
        if ((kx + ky) % 2 === 0) { R(ix + 22, iy, 1, 3, '#8a8a98'); R(ix + 21, iy - 1, 3, 1, '#ffe45c'); light(ix + 12, iy + 12, 34, '#ffe6a0'); }
      }
      // кварталы
      const car = (x, y, col, horiz) => { const w = horiz ? 7 : 4, h = horiz ? 4 : 7; R(x, y, w, h, col); R(horiz ? x + 2 : x, horiz ? y : y + 2, horiz ? 3 : 4, horiz ? 4 : 3, '#8fd0ff'); R(x, y + h - 1, w, 1, '#00000030'); };
      for (let by = 0; by < NB; by++) for (let bx = 0; bx < NB; bx++) {
        const px0 = c.x + bx * 64 + 24, py0 = c.y + by * 64 + 24, ltx = bx * 8 + 3, lty = by * 8 + 3, dwn = Math.max(Math.abs(bx - 4), Math.abs(by - 4)), edge = bx === 0 || by === 0 || bx === NB - 1 || by === NB - 1;
        const tx = i => X(ltx + i), ty = j => Y(lty + j);
        const bld = (i, j, w, h, roof, hgt, o) => {
          const x = tx(i), y = ty(j), Wd = w * T, Hd = h * T; SR(ltx + i, lty + j, w, h); HM(ltx + i, lty + j, w, h, hgt);
          R(x + 3, y + 4, Wd, Hd, '#00000040'); R(x, y, Wd, Hd, roof); R(x, y, Wd, 2, shade(roof, 1.25)); R(x, y, 2, Hd, shade(roof, 1.15)); R(x, y + Hd - 2, Wd, 2, shade(roof, 0.72)); R(x + Wd - 2, y, 2, Hd, shade(roof, 0.8));
          for (let n = 0; n < Math.floor(Wd * Hd / 150); n++) { const ax = x + 3 + Math.floor(rr() * (Wd - 9)), ay = y + 3 + Math.floor(rr() * (Hd - 8)); R(ax, ay, 4 + Math.floor(rr() * 2), 3, '#9aa0ac'); R(ax, ay, 4, 1, '#c8ccd6'); }
          if (o && o.cross) { R(x + Wd / 2 - 1, y + 3, 3, Hd - 6, '#e8e8f0'); R(x + 4, y + Hd / 2 - 1, Wd - 8, 3, '#e8e8f0'); }
          if (o && o.heli) { disc(x + Wd / 2, y + Hd / 2, 8, '#2a2a34'); R(x + Wd / 2 - 4, y + Hd / 2 - 4, 2, 8, '#ffd23f'); R(x + Wd / 2 + 2, y + Hd / 2 - 4, 2, 8, '#ffd23f'); R(x + Wd / 2 - 4, y + Hd / 2 - 1, 8, 2, '#ffd23f'); }
          if (o && o.ridge) { R(x + 2, y + Hd / 2 - 1, Wd - 4, 2, shade(roof, 1.3)); }
          if (o && o.light) light(x + Wd / 2, y + Hd / 2, 30, o.light);
        };
        const lot = col => { R(px0, py0, 40, 40, '#c8c2b4'); R(px0 + 2, py0 + 2, 36, 36, col); };
        const tre = (i, j, style) => { if (!ok(ltx + i, lty + j)) return; S(ltx + i, lty + j); tree(style || 'round', tx(i), ty(j), hs(i + bx * 5, j + by * 3)); };
        const house = (i, j, w, h, hx) => {
          const col = rp(st.house), x = tx(i), y = ty(j);
          bld(i, j, w, h, col, 20); R(x + 2, y + 2, w * T - 4, 2, shade(col, 1.4)); R(x + w * T - 6, y + 4, 3, 3, '#6a5a4a'); // труба
          R(x + (w * T) / 2 - 1, y + h * T, 3, 3, '#a8a8b0'); // подъезд
          if (c.lay === 'resort' && rr() < 0.5) { R(x + w * T + 1, y + 1, 7, 9, '#e8e8f0'); R(x + w * T + 2, y + 2, 5, 7, '#40b8f0'); }
        };
        // выбор типа квартала
        let typ;
        const r0 = rr();
        if (bx === 4 && by === 4) typ = 'plaza';
        else if (c.lay === 'old' && bx === 4 && by === 3) typ = 'church';
        else if (c.lay === 'city' && bx === 5 && by === 4) typ = 'hospital';
        else if (bx === 3 && by === 5 && c.lay !== 'resort') typ = 'school';
        else if (c.lay === 'city') typ = dwn <= 1 ? (r0 < 0.62 ? 'tower' : r0 < 0.85 ? 'apartment' : 'park') : dwn === 2 ? (r0 < 0.28 ? 'apartment' : r0 < 0.5 ? 'tower' : r0 < 0.75 ? 'shops' : r0 < 0.9 ? 'park' : 'gas') : (r0 < 0.3 ? 'houses4' : r0 < 0.45 ? 'houses2' : r0 < 0.58 ? 'apartment' : r0 < 0.7 ? 'shops' : r0 < 0.8 ? 'park' : r0 < 0.9 ? 'warehouse' : 'gas');
        else if (c.lay === 'resort') typ = dwn <= 1 ? (r0 < 0.4 ? 'shops' : r0 < 0.7 ? 'houses2' : 'park') : (r0 < 0.4 ? 'houses2' : r0 < 0.65 ? 'houses4' : r0 < 0.8 ? 'park' : r0 < 0.92 ? 'shops' : 'gas');
        else typ = dwn <= 1 ? (r0 < 0.4 ? 'shops' : r0 < 0.75 ? 'apartment' : 'houses4') : (r0 < 0.4 ? 'houses4' : r0 < 0.55 ? 'apartment' : r0 < 0.7 ? 'shops' : r0 < 0.8 ? 'houses2' : r0 < 0.9 ? 'park' : edge ? 'warehouse' : 'gas');
        if (typ === 'tower') {
          lot('#9a9aa6'); const big = rr() < 0.4; bld(big ? 0 : 1, big ? 0 : 1, big ? 4 : 3, big ? 4 : 3, rp(roofs), big ? 60 : 54, { heli: big && rr() < 0.5, light: '#ffe8b0' });
          R(px0 + 3, py0 + 3, 3, 3, '#4a9a4a'); R(px0 + 34, py0 + 34, 3, 3, '#4a9a4a');
        } else if (typ === 'apartment') {
          lot(st.lawn); const lowH = c.lay === 'city' ? 40 : 28; bld(0, 0, 5, 2, rp(roofs), lowH, { ridge: false }); bld(0, 3, 5, 2, rp(roofs), lowH - 4);
          for (let i = 0; i < 4; i++) { R(px0 + 4 + i * 9, py0 + 18, 4, 4, '#4a9a4a'); } R(px0 + 18, py0 + 17, 4, 6, '#d8d0c0');
        } else if (typ === 'houses4') {
          lot(st.lawn);
          for (const [i, j] of [[0, 0], [3, 0], [0, 3], [3, 3]]) house(i, j, 2, 2);
          R(px0 + 17, py0 + 2, 6, 36, '#d8d0c0'); R(px0 + 2, py0 + 17, 36, 6, '#d8d0c0');
        } else if (typ === 'houses2') {
          lot(st.lawn); house(0, 0, 3, 2); house(2, 3, 3, 2);
          R(px0 + 28, py0 + 18, 8, 5, '#f2f2f2'); disc(px0 + 33, py0 + 5, 3, '#2d6a2a');
        } else if (typ === 'shops') {
          lot('#4a4a58'); const rof = rp(roofs); bld(0, 0, 5, 2, rof, 26);
          const aw = rp(['#e03a3a', '#3a7ad8', '#3aa860', '#e8a92a']); for (let i = 0; i < 40; i += 4) R(px0 + i, py0 + 16, 4, 4, (i / 4) % 2 ? aw : '#f4f4f4');
          for (let r = 0; r < 3; r++) for (let q = 0; q < 4; q++) { const cx = px0 + 3 + q * 9, cy = py0 + 22 + r * 5; if (rr() < 0.62) car(cx, cy, rp(carCols), true); }
          for (let q = 0; q <= 4; q++) R(px0 + 1 + q * 9, py0 + 21, 1, 17, '#f2f2f2');
        } else if (typ === 'park') {
          lot('#5db55a'); R(px0 + 17, py0 + 2, 6, 36, '#e8e0c8'); R(px0 + 2, py0 + 17, 36, 6, '#e8e0c8');
          if (rr() < 0.5) { for (let i = 3; i < 5; i++) for (let j = 3; j < 5; j++) { S(ltx + i, lty + j); W_SET(ltx + i, lty + j); } R(tx(3), ty(3), 16, 16, '#2f74c0'); R(tx(3) + 2, ty(3) + 3, 6, 1, '#5aa0e0'); R(tx(3) + 8, ty(3) + 9, 5, 1, '#5aa0e0'); }
          else { R(tx(3), ty(3), 16, 16, '#d8c8a0'); R(tx(3) + 4, ty(3) + 4, 8, 8, '#e84a6a'); R(tx(3) + 6, ty(3) + 6, 4, 4, '#ffd23f'); }
          for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (i !== 2 && j !== 2 && !((i >= 3) && (j >= 3)) && hs(i * 7 + bx * 13, j * 5 + by * 11) < 0.5) tre(i, j, c.lay === 'resort' ? 'palm' : 'round');
          R(px0 + 4, py0 + 19, 6, 2, '#8a5a30'); R(px0 + 30, py0 + 19, 6, 2, '#8a5a30');
        } else if (typ === 'warehouse') {
          lot('#8a8a98'); bld(0, 1, 4, 3, '#7a8296', 24); for (let i = 3; i < 30; i += 5) R(tx(0) + i, ty(1), 2, 24, '#8a92a6');
          bld(4, 0, 1, 1, '#d8453a', 10); bld(4, 1, 1, 1, '#3a7ad8', 10); bld(4, 2, 1, 1, '#e8a92a', 10);
        } else if (typ === 'plaza') {
          lot('#b8b0a0'); for (let j = 0; j < 36; j += 6) for (let i = 0; i < 36; i += 6) if ((i + j) / 6 % 2) R(px0 + 2 + i, py0 + 2 + j, 6, 6, '#c4bcac');
          disc(px0 + 20, py0 + 20, 13, '#9a9ab2'); disc(px0 + 20, py0 + 20, 11, '#4a9be0'); disc(px0 + 20, py0 + 20, 6, '#79bdf5'); disc(px0 + 20, py0 + 20, 2, '#fff');
          SR(ltx + 1, lty + 1, 3, 3); HM(ltx + 1, lty + 1, 3, 3, 7); light(px0 + 20, py0 + 20, 44, '#a0d8ff');
          for (const [i, j] of [[0, 0], [4, 0], [0, 4], [4, 4]]) tre(i, j);
        } else if (typ === 'church') {
          lot(st.lawn); bld(1, 1, 3, 4, '#8e8a96', 34, { ridge: true }); bld(2, 0, 1, 1, '#7a7683', 46); R(tx(2) + 3, ty(0) + 2, 2, 5, '#f2e8a0'); tre(0, 0); tre(4, 0);
        } else if (typ === 'school') {
          lot('#6fbf68'); bld(0, 0, 5, 1, '#c8644a', 22); bld(0, 1, 1, 3, '#c8644a', 22); bld(4, 1, 1, 3, '#c8644a', 22);
          R(px0 + 12, py0 + 14, 16, 22, '#b08a60'); R(px0 + 14, py0 + 16, 12, 18, '#5db55a'); R(px0 + 19, py0 + 16, 2, 18, '#f2f2f2');
        } else if (typ === 'hospital') {
          lot('#d8dce4'); bld(0, 0, 5, 3, '#e8eef4', 36, { cross: false }); R(tx(2) + 4, ty(1) - 2, 8, 3, '#e03a3a'); R(tx(2) + 6, ty(1) - 4, 4, 7, '#e03a3a');
          for (let q = 0; q < 3; q++) car(px0 + 4 + q * 11, py0 + 28, '#f4f4f8', true), R(px0 + 6 + q * 11, py0 + 29, 3, 1, '#e03a3a');
        } else { // gas
          lot('#585866'); bld(0, 0, 2, 2, '#e8453a', 14); R(px0 + 20, py0 + 20, 18, 14, '#e8453a'); R(px0 + 22, py0 + 22, 14, 10, '#f4f4f4'); R(px0 + 24, py0 + 24, 10, 6, '#585866');
          for (const q of [24, 28, 32]) barrel(px0 + q + 1, py0 + 26, 'pump'); light(px0 + 29, py0 + 27, 34, '#fff0b0'); car(px0 + 6, py0 + 28, rp(carCols), false);
        }
      }
      // точки взаимодействия на перекрёстках
      const pa = (kx, ky, type, label) => poi(c.x + kx * 64 + 12, c.y + ky * 64 + 12, type, label);
      const nm = c.name.split(' ')[0];
      pa(2, 2, 'garage', '🔧 СТО ' + nm); pa(6, 2, 'shop', '🔫 ОРУЖЕЙКА ' + nm); pa(2, 6, 'cafe', '🍔 КАФЕ ' + nm); pa(6, 6, 'mission', '📞 МИССИЯ ' + nm);
      pa(4, 2, 'house', '🏠 ДОМ · ' + nm); pa(2, 4, 'house', '🏠 ДОМ II · ' + nm); pa(6, 4, 'cafe', '🍔 БИСТРО ' + nm); pa(4, 8, 'gas', '⛽ ЗАПРАВКА ' + nm);
      if (c.seed % 2 === 0) pa(4, 6, 'bank', '💰 БАНК · ' + nm); else pa(4, 6, 'rampage', '💀 БЕЗУМИЕ ' + nm);
      pa(1, 7, 'bank', '💰 КАССА · ' + nm);
    }
    // ---- сборка ----
    const gapCols = new Set();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (let lx = 0; lx < CTN; lx++) if (MAP[r][c].t === 'town' ? lx % 8 < 3 : (lx >= 30 && lx <= 32)) gapCols.add(c * CTN + lx);
    for (let r = 0; r < ROWS; r++) {
     g = strips[r].getContext('2d'); g.setTransform(1, 0, 0, 1, 0, -rowY(r));
     for (let c = 0; c < COLS; c++) {
      const d = MAP[r][c];
      cell = { r, c, t: d.t, name: d.name, x: c * CELL, y: rowY(r), w: CELL, h: CELL, tx0: c * CTN, ty0: r * (CTN + HW / T), lay: d.lay, seed: d.seed, pal: d.pal, mill: d.mill, nb: d.t === 'town' ? NB : 0 };
      rng = mulberry(r * 977 + c * 131 + 7); occ = new Uint8Array(CT * CT);
      if (d.t === 'town') drawTown(cell); else if (RING[d.t]) special(d.t); else gens[d.t]();
      cell.peds = PEDS[d.t === 'town' ? 'town' : d.t] || 0; cell.ani = ANIMALS[d.t] || null; cells.push(cell);
     }
     if (r < ROWS - 1) { const hy = HWYS[r];
      R(0, hy, WPX, HW, '#34344a'); R(0, hy, WPX, 8, '#4a4a58'); R(0, hy + 7, WPX, 1, '#f2f2f2'); R(0, hy + HW - 2, WPX, 1, '#f2f2f2');
      for (const yy of [24, 64]) for (let x = 0; x < WPX; x += 24) R(x, hy + yy, 12, 2, '#f2f2f2');
      const mrow = (hy + 40) / T;
      for (let tx = 0; tx < WT; tx++) {
        if (!gapCols.has(tx)) { solid[mrow * WT + tx] = 1; R(tx * T, mrow * T, T, T, '#7a7a88'); R(tx * T, mrow * T + 1, T, 3, '#b8b8c6'); R(tx * T, mrow * T + 1, T, 1, '#e0e0ea'); }
        else { R(tx * T, mrow * T, T, T, '#4a4a58'); R(tx * T + 2, mrow * T + 3, 4, 1, '#e8c547'); }
      }
      for (let x = 24; x < WPX; x += 72) { R(x, hy + 1, 1, 4, '#8a8a98'); R(x - 1, hy, 3, 1, '#ffe45c'); light(x, hy + 40, 30, '#ffe6a0'); }
     }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    const mini = document.createElement('canvas'); mini.width = 154; mini.height = Math.round(154 * HPX / WPX);
    const mg = mini.getContext('2d'); mg.imageSmoothingEnabled = true; canvas.draw(mg, 0, 0, WPX, HPX, 0, 0, mini.width, mini.height);
    const cellAt = (x, y) => { for (const c of cells) if (x >= c.x && y >= c.y && x < c.x + CELL && y < c.y + CELL) return c; return null; };
    const zoneOf = (x, y) => { if (HWYS.some(h => y >= h && y < h + HW)) return 'ТРАССА'; const c = cellAt(x, y); return c ? c.name : ''; };
    const start = cells.find(c => c.name === 'СЕРДЕЧНАЯ ГАВАНЬ');
    return { canvas, solid, slow, water, cells, lights, extras, pois, barrels, mini, WPX, HPX, WT, HT, HWYS, HWH: HW, CELL, cellAt, zoneOf, start: { x: start.x + 268, y: start.y + 268 }, hm, NB };
  }
  return { build, WPX, HPX, CELL, COLS, ROWS };
})();
