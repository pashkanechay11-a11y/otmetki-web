/* «Голоса долины» (3D) — атмосферная 3D-игра от 1-го лица в стиле Voices of the Void.
   Собственный текстурированный WebGL-движок: рельефная долина, хвойный лес, густой туман, динамический фонарик,
   обсерватория Alpha Base, 6 радиотелескопов, бункер, вышка, квадроцикл (ATV), зелёный радар, сигналы и ночные аномалии. */
const Void3D = (() => {
  'use strict';
  const TAU = Math.PI * 2, WORLD = 135;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  let mounted = false, raf = 0, last = 0, state = 'title', fs = false, fsHideT = 0;
  let glcv, hudcv, gl, hctx, over, prog, texAtlas;
  let staticBuf, staticCount = 0, dynBuf, dynVerts;
  let uLoc = {}, aLoc = {};
  let tick = 0, clock = 18.8, score = 0, signalsDone = 0, mute = false;
  let player, atv, dishes = [], colliders = [], anomalies = [], task = null, msg = null, msgT = 0;
  let audioCtx = null, windGain = null;
  const keys = { left: false, right: false, up: false, down: false, boost: false, ax: 0, ay: 0 };
  let lookId = null, lookX = 0, lookY = 0;

  // ---- процедурные ретро-текстуры (атлас 512×512: 8×8 плиток по 64px в духе Source/VotV) ----
  const AT_GRID = 8, AT_TILE = 64, AT_SIZE = AT_GRID * AT_TILE;
  function buildAtlas() {
    const c = document.createElement('canvas'); c.width = AT_SIZE; c.height = AT_SIZE;
    const g = c.getContext('2d');
    const tile = (idx, fn) => {
      const tx = (idx % AT_GRID) * AT_TILE, ty = Math.floor(idx / AT_GRID) * AT_TILE;
      g.save(); g.translate(tx, ty); fn(g, tx, ty); g.restore();
    };
    const noise = (g, base, d1, d2, step) => {
      g.fillStyle = base; g.fillRect(0, 0, AT_TILE, AT_TILE);
      for (let y = 0; y < AT_TILE; y += step) for (let x = 0; x < AT_TILE; x += step) {
        const h = hash(x * 17 + base.charCodeAt(1), y * 31 + step);
        if (h < 0.35) { g.fillStyle = d1; g.fillRect(x, y, step, step); }
        else if (h > 0.72) { g.fillStyle = d2; g.fillRect(x, y, step, step); }
      }
    };
    // 0: лесная трава и мох
    tile(0, g => noise(g, '#2e442c', '#243723', '#3b5436', 4));
    // 1: грунтовая дорога
    tile(1, g => { noise(g, '#524b42', '#443e36', '#645c50', 4); g.fillStyle = 'rgba(0,0,0,.15)'; for (let i = 0; i < 64; i += 16) g.fillRect(0, i, 64, 2); });
    // 2: бетон обсерватории (Source-плиты)
    tile(2, g => {
      noise(g, '#7a8086', '#6c7278', '#899096', 4);
      g.strokeStyle = 'rgba(20,24,28,.45)'; g.lineWidth = 2; g.strokeRect(1, 1, 62, 62);
      g.fillStyle = 'rgba(30,36,40,.22)'; g.fillRect(0, 48, 64, 16);
    });
    // 3: ржавый гофролист / металл
    tile(3, g => {
      noise(g, '#5c646c', '#4c545c', '#765848', 4);
      for (let x = 0; x < 64; x += 8) { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x, 0, 2, 64); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + 2, 0, 2, 64); }
    });
    // 4: кора сосны
    tile(4, g => {
      noise(g, '#453224', '#332318', '#594230', 4);
      for (let x = 2; x < 64; x += 6) { g.fillStyle = 'rgba(20,12,8,.35)'; g.fillRect(x, 0, 2, 64); }
    });
    // 5: хвоя сосны
    tile(5, g => noise(g, '#1c3824', '#142b1b', '#284d30', 4));
    // 6: панели спутниковой тарелки
    tile(6, g => {
      noise(g, '#b8c0c8', '#a4acb6', '#cad2da', 4);
      g.strokeStyle = 'rgba(40,48,56,.4)'; g.lineWidth = 2;
      g.strokeRect(1, 1, 62, 62); g.beginPath(); g.moveTo(32, 0); g.lineTo(32, 64); g.moveTo(0, 32); g.lineTo(64, 32); g.stroke();
    });
    // 7: светящееся окно / монитор базы
    tile(7, g => {
      g.fillStyle = '#242b33'; g.fillRect(0, 0, 64, 64);
      g.fillStyle = '#ffe29a'; g.fillRect(6, 6, 52, 52);
      g.fillStyle = '#fff3cc'; g.fillRect(10, 10, 20, 20);
      g.strokeStyle = '#242b33'; g.lineWidth = 4; g.beginPath(); g.moveTo(32, 0); g.lineTo(32, 64); g.moveTo(0, 32); g.lineTo(64, 32); g.stroke();
    });
    // 8: красный металл (квадроцикл / маяк)
    tile(8, g => { noise(g, '#b83232', '#992626', '#d44848', 4); g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(0, 0, 64, 8); });
    // 9: деревянные доски (хижина / вышка)
    tile(9, g => {
      noise(g, '#6e4e34', '#5c4028', '#805e40', 4);
      for (let y = 0; y < 64; y += 12) { g.fillStyle = 'rgba(20,12,6,.45)'; g.fillRect(0, y, 64, 2); }
    });
    // 10: тёмный асфальт / крыша
    tile(10, g => noise(g, '#2e3238', '#25282e', '#3c4048', 4));
    // 11: лесное озеро (вода)
    tile(11, g => { noise(g, '#183446', '#122838', '#244b62', 4); g.fillStyle = 'rgba(140,200,230,.14)'; for (let y = 8; y < 64; y += 16) g.fillRect(4, y, 40, 2); });
    // 12: зелёный экран сервера
    tile(12, g => {
      g.fillStyle = '#182024'; g.fillRect(0, 0, 64, 64);
      g.fillStyle = '#164a32'; g.fillRect(6, 8, 52, 34);
      g.fillStyle = '#48ff98'; for (let y = 12; y < 38; y += 6) g.fillRect(10, y, 22 + (y % 18), 3);
      g.fillStyle = '#ff5252'; g.fillRect(10, 48, 8, 8);
      g.fillStyle = '#48ff98'; g.fillRect(24, 48, 8, 8);
    });
    return c;
  }

  // ---- рельеф долины ----
  function terrainH(x, z) {
    const d0 = Math.hypot(x, z);
    if (d0 < 22) return 0; // ровная площадка вокруг Alpha Base
    const bowl = clamp((d0 - 22) / 95, 0, 1);
    const hills = (Math.sin(x * 0.048) * Math.cos(z * 0.044) * 4.5 + Math.sin(x * 0.11 + z * 0.08) * 1.6) * bowl;
    const rim = Math.max(0, (d0 - 95) * 0.22);
    // низина под озеро в юго-восточном секторе (42, 46)
    const dp = Math.hypot(x - 42, z - 46);
    const pond = dp < 20 ? -2.2 * (1 - dp / 20) : 0;
    return hills + rim + pond;
  }
  function isRoad(x, z) {
    if (Math.hypot(x, z) < 16) return true;
    for (const d of dishes) {
      // отрезок от (0,0) до тарелки
      const l2 = d.x * d.x + d.z * d.z;
      const t = clamp((x * d.x + z * d.z) / l2, 0, 1);
      const px = t * d.x, pz = t * d.z;
      if (Math.hypot(x - px, z - pz) < 3.6) return true;
    }
    return false;
  }

  // ---- сборщик вершин (pos3, nrm3, uv2, tileIdx1, emissive1 -> 10 floats) ----
  const STRIDE = 10;
  class Mesh {
    constructor(cap) { this.a = new Float32Array((cap || 4096) * STRIDE); this.n = 0; }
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
      this.quad(b01, b11, t11, t01, nrm(0, 0, 1), tile, 1, 1, em);
      this.quad(b10, b00, t00, t10, nrm(0, 0, -1), tile, 1, 1, em);
      this.quad(b11, b10, t10, t11, nrm(1, 0, 0), tile, 1, 1, em);
      this.quad(b00, b01, t01, t00, nrm(-1, 0, 0), tile, 1, 1, em);
    }
    cone(cx, y0, cz, r, h, seg, tile, em) {
      const apex = [cx, y0 + h, cz];
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, am = (a0 + a1) / 2;
        this.tri(apex, [cx + Math.cos(a1) * r, y0, cz + Math.sin(a1) * r], [cx + Math.cos(a0) * r, y0, cz + Math.sin(a0) * r], [Math.cos(am), 0.35, Math.sin(am)], tile, em);
      }
    }
    clear() { this.n = 0; }
  }

  // ---- построение мира долины ----
  function buildWorldMesh() {
    dishes = [
      { id: 'ALPHA', x: 0, z: -64, fixed: true },
      { id: 'BRAVO', x: 64, z: -38, fixed: true },
      { id: 'CHARLIE', x: 68, z: 32, fixed: true },
      { id: 'DELTA', x: -12, z: 72, fixed: true },
      { id: 'ECHO', x: -72, z: 26, fixed: true },
      { id: 'FOXTROT', x: -62, z: -44, fixed: true }
    ];
    colliders = [];
    const M = new Mesh(32000);

    // 1) Сетка рельефа (72×72 квадратов)
    const N = 68, STEP = (WORLD * 2) / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x0 = -WORLD + i * STEP, z0 = -WORLD + j * STEP, x1 = x0 + STEP, z1 = z0 + STEP;
      const h00 = terrainH(x0, z0), h10 = terrainH(x1, z0), h11 = terrainH(x1, z1), h01 = terrainH(x0, z1);
      const xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
      const hm = (h00 + h10 + h11 + h01) / 4;
      const road = isRoad(xm, zm);
      const tile = hm < -0.5 ? 11 : road ? 1 : 0;
      const nx = (h00 - h10) / STEP, nz = (h00 - h01) / STEP, nl = Math.hypot(nx, 1, nz);
      M.quad([x0, h00, z0], [x1, h10, z0], [x1, h11, z1], [x0, h01, z1], [nx / nl, 1 / nl, nz / nl], tile, 1, 1, 0);
    }

    // 2) Главная база — Alpha Base (обсерватория в центре, z = -10)
    M.box(0, 0, -10, 14, 5.2, 10, 2, 0, 0);         // основной бетонный корпус
    M.box(0, 5.2, -10, 14.8, 0.5, 10.8, 10, 0, 0);   // крыша
    M.box(-3.5, 5.7, -11, 5, 3.2, 5, 2, 0, 0);       // второй этаж обсерватории
    M.box(-3.5, 8.9, -11, 5.4, 0.4, 5.4, 10, 0, 0);
    M.box(4.5, 5.7, -9, 0.5, 6.5, 0.5, 3, 0, 0);     // антенна на крыше
    M.box(4.5, 12.2, -9, 0.7, 0.7, 0.7, 8, 1, 0);    // красный маяк
    // светящиеся окна базы
    M.box(-3.5, 1.8, -4.9, 3.2, 2.0, 0.2, 7, 0.9, 0);
    M.box(3.5, 1.8, -4.9, 3.2, 2.0, 0.2, 7, 0.9, 0);
    M.box(-3.5, 6.4, -8.4, 3.0, 1.6, 0.2, 7, 0.9, 0);
    // терминал загрузки данных у входа (x=0, z=-4.5)
    M.box(0, 0, -4.4, 1.4, 2.1, 0.8, 12, 0.95, 0);
    // фонарный столб у базы
    M.box(8.5, 0, -3, 0.35, 6.2, 0.35, 3, 0, 0);
    M.box(8.5, 6.0, -3, 0.9, 0.4, 0.9, 7, 1, 0);
    colliders.push({ x: 0, z: -10, rx: 7.4, rz: 5.4 });

    // 3) 6 радиотелескопов (тарелок Voices of the Void)
    for (const d of dishes) {
      const y0 = terrainH(d.x, d.z);
      d.y = y0;
      // бетонное основание и башня
      M.box(d.x, y0 - 0.5, d.z, 5.2, 2.2, 5.2, 2, 0, 0);
      M.box(d.x, y0 + 1.7, d.z, 2.6, 8.5, 2.6, 3, 0, 0);
      // огромная наклонённая параболическая тарелка (из 3 слоёв)
      const ang = Math.atan2(-d.x, -d.z);
      M.box(d.x, y0 + 10.2, d.z, 9.5, 0.6, 9.5, 6, 0, ang);
      M.box(d.x, y0 + 10.8, d.z, 6.5, 0.5, 6.5, 6, 0, ang);
      M.box(d.x, y0 + 11.3, d.z, 0.5, 4.2, 0.5, 3, 0, 0); // приёмник в центре
      M.box(d.x, y0 + 15.5, d.z, 0.8, 0.8, 0.8, 8, 1, 0); // красный маяк
      // серверный шкаф у основания (зелёный экран)
      M.box(d.x, y0, d.z + 3.0, 1.4, 2.1, 0.8, 12, 0.95, 0);
      colliders.push({ x: d.x, z: d.z, rx: 3.1, rz: 3.1 });
    }

    // 4) Доп. локации: Пожарная вышка (северо-восток), Бункер (запад), Хижина у озера (юго-восток)
    {
      const wx = 34, wz = -52, wy = terrainH(wx, wz);
      for (const [ox, oz] of [[-1.8, -1.8], [1.8, -1.8], [1.8, 1.8], [-1.8, 1.8]]) M.box(wx + ox, wy - 0.5, wz + oz, 0.4, 11, 0.4, 9, 0, 0);
      M.box(wx, wy + 10.5, wz, 5.2, 3.2, 5.2, 9, 0, 0);
      M.box(wx, wy + 11.3, wz + 2.65, 3.0, 1.4, 0.15, 7, 0.85, 0);
      M.box(wx, wy + 13.7, wz, 5.8, 0.5, 5.8, 10, 0, 0);
      colliders.push({ x: wx, z: wz, rx: 2.5, rz: 2.5 });
    }
    {
      const bx = -44, bz = -10, by = terrainH(bx, bz);
      M.box(bx, by - 0.5, bz, 8, 3.4, 6, 2, 0, 0.2);
      M.box(bx, by + 2.9, bz, 8.4, 0.4, 6.4, 3, 0, 0.2);
      M.box(bx + 1.5, by + 0.2, bz + 3.0, 2.0, 2.5, 0.3, 3, 0, 0.2);
      colliders.push({ x: bx, z: bz, rx: 4.2, rz: 3.4 });
    }
    {
      const cx = 24, cz = 48, cy = terrainH(cx, cz);
      M.box(cx, cy - 0.5, cz, 6.5, 3.2, 5.2, 9, 0, -0.3);
      M.box(cx, cy + 2.7, cz, 7.2, 0.5, 5.8, 10, 0, -0.3);
      M.box(cx, cy + 1.1, cz + 2.6, 1.8, 1.4, 0.2, 7, 0.9, -0.3);
      colliders.push({ x: cx, z: cz, rx: 3.4, rz: 2.8 });
    }

    // 5) Густой хвойный лес (240 сосен)
    for (let i = 0; i < 260; i++) {
      const a = hash(i * 13, 7) * TAU, r = 18 + Math.sqrt(hash(i * 29, 19)) * (WORLD - 26);
      const tx = Math.cos(a) * r, tz = Math.sin(a) * r;
      if (isRoad(tx, tz) || Math.hypot(tx - 42, tz - 46) < 21) continue;
      if (colliders.some(c => Math.abs(tx - c.x) < c.rx + 4 && Math.abs(tz - c.z) < c.rz + 4)) continue;
      const ty = terrainH(tx, tz), sc = 0.8 + hash(i * 41, 3) * 0.7;
      M.box(tx, ty - 0.4, tz, 0.65 * sc, 3.2 * sc, 0.65 * sc, 4, 0, 0);
      M.cone(tx, ty + 2.2 * sc, tz, 2.7 * sc, 4.8 * sc, 6, 5, 0);
      M.cone(tx, ty + 5.2 * sc, tz, 2.1 * sc, 4.2 * sc, 6, 5, 0);
      M.cone(tx, ty + 7.8 * sc, tz, 1.3 * sc, 3.4 * sc, 6, 5, 0);
      colliders.push({ x: tx, z: tz, rx: 0.7 * sc, rz: 0.7 * sc });
    }

    return M;
  }

  // ---- WebGL шейдеры (текстурный атлас + туман + динамический фонарик + точечные огни) ----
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
      vec2 uv = (vec2(tx, ty) + fract(vUv) * 0.96 + 0.02) / 8.0;
      vec3 tex = texture2D(uTex, uv).rgb;
      vec3 n = normalize(vNrm);
      float diff = max(dot(n, normalize(uSunDir)), 0.0);
      vec3 light = uAmb + uSunCol * diff;
      // динамический конус фонарика / фар квадроцикла
      if (uFlashOn > 0.5) {
        vec3 toFrag = vPos - uFlashPos;
        float dist = length(toFrag);
        vec3 dir = toFrag / max(dist, 0.001);
        float spot = smoothstep(0.76, 0.96, dot(dir, normalize(uFlashDir)));
        float att = 1.0 / (1.0 + 0.014 * dist + 0.0022 * dist * dist);
        float ndl = max(dot(n, -dir), 0.15);
        light += vec3(1.0, 0.96, 0.84) * spot * att * ndl * 2.4;
      }
      // тёплый свет от базы (0, 6, -4)
      float db = length(vPos - vec3(4.0, 5.0, -4.0));
      light += vec3(1.0, 0.82, 0.55) * (1.0 / (1.0 + 0.03 * db * db)) * 0.9;
      vec3 col = mix(tex * light, tex * 1.15, vEm);
      // густой туман Voices of the Void
      float d = length(vPos - uCam);
      float fog = clamp(1.0 - exp(-uFog * d * d), 0.0, 1.0);
      col = mix(col, uSky, fog);
      gl_FragColor = vec4(col, 1.0);
    }`;

  function initGL() {
    gl = glcv.getContext('webgl', { antialias: false, powerPreference: 'high-performance' });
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
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const mesh = buildWorldMesh();
    staticBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, staticBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.a.subarray(0, mesh.n * STRIDE), gl.STATIC_DRAW);
    staticCount = mesh.n;

    dynBuf = gl.createBuffer();
    dynVerts = new Mesh(1024);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    return true;
  }

  // ---- матрицы проекции и вида ----
  function matVP(aspect, fov, eye, yaw, pitch) {
    const f = 1 / Math.tan(fov / 2), nf = 1 / (0.18 - 175);
    const P = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (175 + 0.18) * nf, -1, 0, 0, 2 * 175 * 0.18 * nf, 0];
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
    const fx = sy * cp, fy = sp, fz = -cy * cp;
    const rx = cy, ry = 0, rz = sy;
    const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
    const V = [
      rx, ux, -fx, 0,
      ry, uy, -fy, 0,
      rz, uz, -fz, 0,
      -(rx * eye[0] + ry * eye[1] + rz * eye[2]),
      -(ux * eye[0] + uy * eye[1] + uz * eye[2]),
      (fx * eye[0] + fy * eye[1] + fz * eye[2]), 1
    ];
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[c * 4 + r] = P[r] * V[c * 4] + P[r + 4] * V[c * 4 + 1] + P[r + 8] * V[c * 4 + 2] + P[r + 12] * V[c * 4 + 3];
    return { VP: out, dir: [fx, fy, fz] };
  }

  // ---- звук (ветер, клик фонарика, радар-пинг, сервер) ----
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
  function showMsg(txt, frames) { msg = txt; msgT = frames || 180; }

  // ---- геймплей ----
  function nextTask() {
    const d = dishes[Math.floor(Math.random() * dishes.length)];
    d.fixed = false;
    task = { stage: 'dish', dish: d };
    showMsg('📡 СБОЙ СЕРВЕРА: ТАРЕЛКА ' + d.id, 220);
    beep(620, 0.12, 'triangle', 0.05, 880);
  }
  function resetGame() {
    clock = 18.6; score = 0; signalsDone = 0; tick = 0;
    player = { x: 0, y: 1.75, z: 3, yaw: Math.PI, pitch: -0.05, bob: 0, flash: true, bat: 100, stam: 100, inAtv: false };
    atv = { x: 5.5, z: 1.5, yaw: 0.4, v: 0 };
    anomalies = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * TAU, r = 35 + Math.random() * 55;
      anomalies.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, ang: Math.random() * TAU, alive: true });
    }
    dishes.forEach(d => d.fixed = true);
    nextTask();
  }
  function hitSolid(x, z, rad) {
    if (Math.abs(x) > WORLD - 6 || Math.abs(z) > WORLD - 6) return true;
    for (const c of colliders) if (Math.abs(x - c.x) < c.rx + rad && Math.abs(z - c.z) < c.rz + rad) return true;
    return false;
  }
  function interact() {
    if (state !== 'play') return;
    // 1) выход из квадроцикла
    if (player.inAtv) {
      player.inAtv = false;
      player.x = atv.x + Math.cos(atv.yaw) * 2.2;
      player.z = atv.z + Math.sin(atv.yaw) * 2.2;
      atv.v = 0;
      beep(240, 0.08, 'square', 0.04, 160);
      return;
    }
    // 2) сервер нужной тарелки
    if (task && task.stage === 'dish' && Math.hypot(player.x - task.dish.x, player.z - (task.dish.z + 3)) < 5.5) {
      task.dish.fixed = true;
      task.stage = 'base';
      showMsg('✓ СИГНАЛ СКАЧАН! ВЕЗИ НА БАЗУ', 220);
      beep(520, 0.08, 'triangle', 0.05, 1040);
      return;
    }
    // 3) терминал Alpha Base (сдача сигнала + зарядка фонарика)
    if (Math.hypot(player.x, player.z + 4.4) < 5.0) {
      player.bat = 100;
      if (task && task.stage === 'base') {
        signalsDone++; score += 100;
        showMsg('📡 ДАННЫЕ ЗАГРУЖЕНЫ (+100) · ФОНАРИК 100%', 200);
        beep(660, 0.12, 'triangle', 0.06, 1320);
        nextTask();
      } else {
        showMsg('🔋 ФОНАРИК ЗАРЯЖЕН НА 100%', 120);
        beep(740, 0.07, 'sine', 0.04, 980);
      }
      return;
    }
    // 4) посадка на квадроцикл
    if (Math.hypot(player.x - atv.x, player.z - atv.z) < 4.5) {
      player.inAtv = true;
      player.yaw = atv.yaw;
      showMsg('🏍️ КВАДРОЦИКЛ · ФАРЫ ВКЛЮЧЕНЫ', 120);
      beep(140, 0.14, 'sawtooth', 0.05, 280);
    }
  }
  function toggleFlash() {
    if (state !== 'play') return;
    player.flash = !player.flash;
    beep(player.flash ? 920 : 520, 0.03, 'square', 0.04);
  }
  function step(dt) {
    tick++;
    if (fs && fsHideT > 0 && --fsHideT === 0) document.body.classList.add('fs-hide');
    if (state !== 'play') return;
    clock = (clock + dt * 0.038) % 24;
    if (msgT > 0) msgT--;

    const mx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + keys.ax;
    const my = (keys.up ? 1 : 0) - (keys.down ? 1 : 0) - keys.ay;

    if (player.inAtv) {
      // управление квадроциклом (плавный поворот + газ)
      const gas = clamp(my, -1, 1), steer = clamp(mx, -1, 1);
      const maxSp = keys.boost ? 22 : 16;
      if (Math.abs(gas) > 0.1) atv.v += gas * 26 * dt;
      else atv.v *= Math.pow(0.18, dt);
      atv.v = clamp(atv.v, -7, maxSp);
      if (Math.abs(atv.v) > 0.4) atv.yaw += steer * 2.1 * dt * (atv.v > 0 ? 1 : -1);
      const nx = atv.x + Math.sin(atv.yaw) * atv.v * dt, nz = atv.z - Math.cos(atv.yaw) * atv.v * dt;
      if (!hitSolid(nx, atv.z, 1.1)) atv.x = nx; else atv.v *= -0.3;
      if (!hitSolid(atv.x, nz, 1.1)) atv.z = nz; else atv.v *= -0.3;
      player.x = atv.x; player.z = atv.z;
      player.y = terrainH(atv.x, atv.z) + 2.05;
      // камера мягко следует за поворотом руля
      let da = atv.yaw - player.yaw; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
      player.yaw += da * Math.min(1, dt * 4.5);
    } else {
      const len = Math.hypot(mx, my);
      const sprinting = keys.boost && player.stam > 4 && len > 0.1;
      if (sprinting) player.stam = Math.max(0, player.stam - 24 * dt);
      else player.stam = Math.min(100, player.stam + 14 * dt);
      const sp = (sprinting ? 10.5 : 6.4) * Math.min(1, len);
      if (len > 0.1) {
        const fx = Math.sin(player.yaw), fz = -Math.cos(player.yaw);
        const rx = Math.cos(player.yaw), rz = Math.sin(player.yaw);
        const vx = (fx * my + rx * mx) / len * sp * dt;
        const vz = (fz * my + rz * mx) / len * sp * dt;
        if (!hitSolid(player.x + vx, player.z, 0.55)) player.x += vx;
        if (!hitSolid(player.x, player.z + vz, 0.55)) player.z += vz;
        player.bob += dt * (sprinting ? 13 : 8.5);
      }
      player.y = terrainH(player.x, player.z) + 1.75 + Math.sin(player.bob) * 0.06;
    }

    if (player.flash && !player.inAtv) {
      player.bat = Math.max(0, player.bat - dt * 0.35);
      if (player.bat <= 0) player.flash = false;
    }
    // аномалии бродят по лесу и сканируются при приближении
    for (const an of anomalies) {
      if (!an.alive) continue;
      an.ang += Math.sin(tick * 0.02 + an.x) * 0.02;
      an.x = clamp(an.x + Math.cos(an.ang) * 2.2 * dt, -WORLD + 15, WORLD - 15);
      an.z = clamp(an.z + Math.sin(an.ang) * 2.2 * dt, -WORLD + 15, WORLD - 15);
      if (Math.hypot(an.x - player.x, an.z - player.z) < 6) {
        an.alive = false; score += 50;
        showMsg('👁 АНОМАЛИЯ ЗАФИКСИРОВАНА (+50)', 180);
        beep(220, 0.25, 'sine', 0.06, 880);
      }
    }
  }

  // ---- рендер 3D + зелёный CRT HUD ----
  function skyParams(h) {
    // атмосферные сумерки/ночь/туманное утро в стиле Voices of the Void
    const night = h >= 20.5 || h < 5.2;
    const dusk = (h >= 17.5 && h < 20.5) || (h >= 5.2 && h < 7.5);
    if (night) return { sky: [0.05, 0.08, 0.11], sun: [0.16, 0.22, 0.32], amb: [0.12, 0.16, 0.21], fog: 0.00046 };
    if (dusk) return { sky: [0.18, 0.19, 0.24], sun: [0.62, 0.48, 0.40], amb: [0.24, 0.25, 0.30], fog: 0.00028 };
    return { sky: [0.36, 0.44, 0.48], sun: [0.85, 0.88, 0.82], amb: [0.36, 0.42, 0.44], fog: 0.00018 };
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
    gl.uniform1i(uLoc.uTex, 0);
    gl.uniformMatrix4fv(uLoc.uVP, false, cam.VP);
    gl.uniform3fv(uLoc.uCam, eye);
    gl.uniform3fv(uLoc.uSky, sk.sky);
    gl.uniform3f(uLoc.uSunDir, 0.45, 0.72, -0.5);
    gl.uniform3fv(uLoc.uSunCol, sk.sun);
    gl.uniform3fv(uLoc.uAmb, sk.amb);
    gl.uniform3fv(uLoc.uFlashPos, eye);
    gl.uniform3fv(uLoc.uFlashDir, cam.dir);
    gl.uniform1f(uLoc.uFlashOn, (player.flash || player.inAtv) ? 1.0 : 0.0);
    gl.uniform1f(uLoc.uFog, sk.fog);

    bindAttribs(staticBuf);
    gl.drawArrays(gl.TRIANGLES, 0, staticCount);

    // динамические объекты: квадроцикл (если мы пешком) + светящиеся аномалии
    dynVerts.clear();
    if (!player.inAtv) {
      const ay = terrainH(atv.x, atv.z);
      dynVerts.box(atv.x, ay + 0.35, atv.z, 1.35, 0.65, 2.2, 8, 0.1, atv.yaw);
      dynVerts.box(atv.x, ay + 0.95, atv.z, 0.85, 0.45, 0.8, 10, 0, atv.yaw);
      dynVerts.box(atv.x, ay + 0.7, atv.z, 1.1, 0.25, 2.25, 7, 0.95, atv.yaw);
    }
    for (const an of anomalies) {
      if (!an.alive) continue;
      const ay = terrainH(an.x, an.z) + 2.2 + Math.sin(tick * 0.08 + an.x) * 0.5;
      dynVerts.box(an.x, ay, an.z, 0.75, 0.75, 0.75, 12, 1.0, tick * 0.04);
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
    // лёгкая виньетка + прицел в стиле Source
    c.fillStyle = 'rgba(255,255,255,.75)';
    c.fillRect(Math.round(W / 2) - 4, Math.round(H / 2), 3, 1);
    c.fillRect(Math.round(W / 2) + 2, Math.round(H / 2), 3, 1);
    c.fillRect(Math.round(W / 2), Math.round(H / 2) - 4, 1, 3);
    c.fillRect(Math.round(W / 2), Math.round(H / 2) + 2, 1, 3);

    // верхняя полоса телеметрии (CRT зелёный)
    c.font = 'bold 11px ui-monospace,Menlo,Consolas,monospace'; c.textBaseline = 'top';
    c.fillStyle = 'rgba(8,14,16,.72)'; c.fillRect(8, 8, 178, 44);
    c.strokeStyle = 'rgba(72,255,152,.35)'; c.strokeRect(8, 8, 178, 44);
    const m = Math.floor(clock * 60) % 1440;
    const clk = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    c.fillStyle = '#48ff98';
    c.fillText(`⏰ ${clk}  СИГН: ${signalsDone}  ★ ${score}`, 14, 13);
    c.fillStyle = '#b8e8d0';
    const goal = task ? (task.stage === 'dish' ? `ЦЕЛЬ: ТАРЕЛКА ${task.dish.id}` : 'ЦЕЛЬ: ВЕРНИСЬ НА БАЗУ') : 'СВОБОДНЫЙ ОБЗОР';
    c.fillText(goal, 14, 28);
    // полоски батареи фонарика и выносливости
    c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(14, 43, 74, 4); c.fillRect(96, 43, 74, 4);
    c.fillStyle = '#ffd23f'; c.fillRect(14, 43, Math.round(74 * player.bat / 100), 4);
    c.fillStyle = '#4fc3ff'; c.fillRect(96, 43, Math.round(74 * player.stam / 100), 4);

    // зелёный радар Voices of the Void в правом верхнем углу
    const R = 36, rx = W - R - 12, ry = R + 12;
    c.fillStyle = 'rgba(6,18,12,.82)'; c.beginPath(); c.arc(rx, ry, R, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(72,255,152,.55)'; c.lineWidth = 1.5; c.stroke();
    c.strokeStyle = 'rgba(72,255,152,.2)'; c.beginPath(); c.arc(rx, ry, R * 0.5, 0, TAU); c.stroke();
    const sw = (tick * 0.05) % TAU;
    c.strokeStyle = 'rgba(72,255,152,.65)'; c.beginPath(); c.moveTo(rx, ry); c.lineTo(rx + Math.cos(sw) * R, ry + Math.sin(sw) * R); c.stroke();
    const toRad = (wx, wz) => {
      const dx = (wx - player.x) / 95 * R, dz = (wz - player.z) / 95 * R;
      const cy = Math.cos(-player.yaw), sy = Math.sin(-player.yaw);
      const px = dx * cy - dz * sy, py = dx * sy + dz * cy;
      const d = Math.hypot(px, py);
      const k = d > R - 3 ? (R - 3) / d : 1;
      return [rx + px * k, ry + py * k];
    };
    // база (синий), тарелки (зелёный / мигающий жёлтый), аномалии (красный), ATV (белый)
    const bp = toRad(0, -8); c.fillStyle = '#5ab8ff'; c.fillRect(bp[0] - 2, bp[1] - 2, 5, 5);
    for (const d of dishes) {
      const p = toRad(d.x, d.z);
      c.fillStyle = !d.fixed ? ((tick >> 3) % 2 ? '#ffd23f' : '#ff5577') : '#48ff98';
      c.fillRect(p[0] - 2, p[1] - 2, 4, 4);
    }
    for (const an of anomalies) if (an.alive) { const p = toRad(an.x, an.z); c.fillStyle = '#ff3b5c'; c.fillRect(p[0] - 1, p[1] - 1, 3, 3); }
    if (!player.inAtv) { const ap = toRad(atv.x, atv.z); c.fillStyle = '#fff'; c.fillRect(ap[0] - 1, ap[1] - 1, 3, 3); }
    c.fillStyle = '#ffffff'; c.fillRect(rx - 1, ry - 1, 3, 3);

    // подсказка взаимодействия [✋ / E]
    let hint = '';
    if (player.inAtv) hint = '✋ Слезть с квадроцикла';
    else if (task && task.stage === 'dish' && Math.hypot(player.x - task.dish.x, player.z - (task.dish.z + 3)) < 5.5) hint = '✋ Починить сервер ' + task.dish.id;
    else if (Math.hypot(player.x, player.z + 4.4) < 5.0) hint = task && task.stage === 'base' ? '✋ Загрузить сигнал на базу' : '✋ Зарядить фонарик';
    else if (Math.hypot(player.x - atv.x, player.z - atv.z) < 4.5) hint = '✋ Сесть на квадроцикл (ATV)';
    if (hint) {
      c.fillStyle = 'rgba(8,14,16,.84)'; const w = hint.length * 7 + 16;
      c.fillRect(Math.round(W / 2 - w / 2), H - 34, w, 22);
      c.strokeStyle = '#48ff98'; c.strokeRect(Math.round(W / 2 - w / 2), H - 34, w, 22);
      c.fillStyle = '#48ff98'; c.fillText(hint, Math.round(W / 2 - w / 2) + 8, H - 28);
    }
    if (msg && msgT > 0) {
      c.globalAlpha = Math.min(1, msgT / 30);
      const w = msg.length * 7 + 18;
      c.fillStyle = 'rgba(8,14,16,.86)'; c.fillRect(Math.round(W / 2 - w / 2), 58, w, 22);
      c.fillStyle = '#ffd23f'; c.fillText(msg, Math.round(W / 2 - w / 2) + 9, 64);
      c.globalAlpha = 1;
    }
  }

  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (document.hidden) { last = ts; return; }
    const dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts;
    step(dt);
    render();
  }

  // ---- полноэкранный режим ----
  function resizeCanvas() {
    if (!glcv || !hudcv) return;
    const w = fs ? Math.min(640, Math.round(window.innerWidth * 0.65)) : 360;
    const h = fs ? Math.min(360, Math.round(window.innerHeight * 0.65)) : 240;
    glcv.width = hudcv.width = Math.max(280, w);
    glcv.height = hudcv.height = Math.max(180, h);
  }
  function setFs(on) {
    on = !!on; if (fs === on) return;
    fs = on;
    document.body.classList.toggle('city-fs', fs);
    document.body.classList.remove('fs-hide');
    fsHideT = fs ? 180 : 0;
    const btn = document.getElementById('voidFsBtn');
    if (btn) btn.textContent = fs ? '✕' : '⛶';
    if (window.Android && typeof Android.setFullscreen === 'function') {
      try { Android.setFullscreen(fs); } catch (e) { /* ок */ }
    } else if (fs) {
      try {
        const r = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
        if (r && r.then) r.then(() => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }).catch(() => {});
      } catch (e) { /* ок */ }
    } else {
      try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch (e) { /* ок */ }
      try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* ок */ }
    }
    setTimeout(resizeCanvas, 80);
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
  function onLookDown(e) {
    if (state !== 'play' || lookId !== null) return;
    lookId = e.pointerId; lookX = e.clientX; lookY = e.clientY;
    try { e.currentTarget.setPointerCapture(lookId); } catch (x) { /* ок */ }
  }
  function onLookMove(e) {
    if (e.pointerId !== lookId || state !== 'play') return;
    const dx = e.clientX - lookX, dy = e.clientY - lookY;
    lookX = e.clientX; lookY = e.clientY;
    player.yaw += dx * 0.0055;
    player.pitch = clamp(player.pitch - dy * 0.0045, -1.05, 1.05);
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
          <canvas id="voidGl" width="360" height="240"></canvas>
          <canvas id="voidHud" width="360" height="240"></canvas>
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
      <p class="muted city-help" style="margin:12px 4px">Атмосферное 3D в духе Voices of the Void: водите пальцем по экрану, чтобы осматриваться. Джойстик слева — движение, 🔦 фонарик, ⚡ бег/ускорение, ✋ починить сервер тарелки / сесть на квадроцикл / сдать данные на базе. На ПК: WASD + мышь, F — фонарик, E — действие.</p>`;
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

    if (!initGL()) {
      over.innerHTML = '<h3>Нет WebGL</h3><p>Устройство не поддерживает 3D WebGL</p>'; over.hidden = false; return;
    }
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku); window.addEventListener('blur', release);
    resetGame();
    state = 'title';
    over.innerHTML = `<h3>ГОЛОСА ДОЛИНЫ<br>3D</h3><p>Атмосферный лес в стиле Voices of the Void.<br>Обсерватория, 6 радиотелескопов,<br>квадроцикл, фонарик и ночные аномалии.</p><button class="arcbtn" data-act="voidStart">ИГРАТЬ</button>`;
    over.hidden = false;
    mounted = true; last = 0; raf = requestAnimationFrame(loop);
  }
  function stop() {
    if (fs) setFs(false);
    if (!mounted) return;
    cancelAnimationFrame(raf); raf = 0; mounted = false; release();
    document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); window.removeEventListener('blur', release);
  }
  return {
    mount, stop,
    start: () => { if (!mounted) return; resetGame(); state = 'play'; over.hidden = true; beep(440, 0.1, 'triangle', 0.05, 660); },
    toggleFs: () => { if (mounted) setFs(!fs); },
    exitFs: () => { if (fs) { setFs(false); return true; } return false; },
    toggleMute: () => { mute = !mute; const b = document.getElementById('voidMute'); if (b) b.textContent = mute ? '🔇' : '🔊'; }
  };
})();
