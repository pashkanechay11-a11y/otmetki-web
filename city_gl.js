// «Свободный город» — настоящее полигональное 3D на WebGL (свой мини-движок, без библиотек).
// Мир: земля из текстуры карты (куски), здания/деревья выдавливаются из карты, персонажи/машины собраны из полигонов.
const CityGL = (() => {
  'use strict';
  const T = 8, TAU = Math.PI * 2, CH = 512, CT = CH / T, FARD = 440;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const norm = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
  const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + (c || 0) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const hex = s => { if (!s || s[0] !== '#') return [0.5, 0.5, 0.5]; const n = parseInt(s.length === 4 ? '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3] : s, 16) || 0; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const shade = (c, f) => [clamp(c[0] * f, 0, 1), clamp(c[1] * f, 0, 1), clamp(c[2] * f, 0, 1)];
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  let gl = null, glcv = null, okFlag = null, P = {}, W_ = null, cam = { x: 0, y: 0, a: 0 }, VP = new Float32Array(16), camInit = false, camA = 0, lastVeh = null, camDist = 24;
  let dynBuf, trnBuf, glowBuf, lineBuf, skyBuf, groundBuf;

  // ------------------------------------------------------------------ геометрия-батчи
  // вершина: x,y,z (GL: y — вверх!), nx,ny,nz, r,g,b, mat, alpha  (11 float)
  const FS = 11;
  class Batch {
    constructor(n) { this.a = new Float32Array(n * FS); this.n = 0; }
    grow() { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    v(x, y, z, nx, ny, nz, c, m, al) { // мировые координаты (x,y — плоскость, z — высота)
      if ((this.n + 1) * FS > this.a.length) this.grow();
      const a = this.a, o = this.n * FS; a[o] = x; a[o + 1] = z; a[o + 2] = y; a[o + 3] = nx; a[o + 4] = nz; a[o + 5] = ny; a[o + 6] = c[0]; a[o + 7] = c[1]; a[o + 8] = c[2]; a[o + 9] = m; a[o + 10] = al; this.n++;
    }
    quad(p0, p1, p2, p3, n, c, m, al) { this.v(p0[0], p0[1], p0[2], n[0], n[1], n[2], c, m, al); this.v(p1[0], p1[1], p1[2], n[0], n[1], n[2], c, m, al); this.v(p2[0], p2[1], p2[2], n[0], n[1], n[2], c, m, al); this.v(p0[0], p0[1], p0[2], n[0], n[1], n[2], c, m, al); this.v(p2[0], p2[1], p2[2], n[0], n[1], n[2], c, m, al); this.v(p3[0], p3[1], p3[2], n[0], n[1], n[2], c, m, al); }
    tri(p0, p1, p2, n, c, m, al) { this.v(p0[0], p0[1], p0[2], n[0], n[1], n[2], c, m, al); this.v(p1[0], p1[1], p1[2], n[0], n[1], n[2], c, m, al); this.v(p2[0], p2[1], p2[2], n[0], n[1], n[2], c, m, al); }
    clear() { this.n = 0; }
  }
  const pp = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], nn = [0, 0, 0];
  // коробка по осям (ax: вперёд, ay: в сторону, az: вверх), центр c, размеры s
  function boxM(B, cx, cy, cz, M, sx, sy, sz, col, mat, al) {
    const ax = M[0], ay = M[1], az = M[2], hx = sx / 2, hy = sy / 2, hz = sz / 2, m = mat || 0, a = al === undefined ? 1 : al;
    const cs = (i, j, k) => [cx + ax[0] * hx * i + ay[0] * hy * j + az[0] * hz * k, cy + ax[1] * hx * i + ay[1] * hy * j + az[1] * hz * k, cz + ax[2] * hx * i + ay[2] * hy * j + az[2] * hz * k];
    const c000 = cs(-1, -1, -1), c100 = cs(1, -1, -1), c110 = cs(1, 1, -1), c010 = cs(-1, 1, -1), c001 = cs(-1, -1, 1), c101 = cs(1, -1, 1), c111 = cs(1, 1, 1), c011 = cs(-1, 1, 1);
    B.quad(c001, c101, c111, c011, az, col, m, a); // верх
    B.quad(c100, c110, c111, c101, ax, col, m, a); // перед
    B.quad(c000, c001, c011, c010, [-ax[0], -ax[1], -ax[2]], col, m, a); // зад
    B.quad(c110, c010, c011, c111, ay, col, m, a); // бок +
    B.quad(c000, c100, c101, c001, [-ay[0], -ay[1], -ay[2]], col, m, a); // бок -
    B.quad(c000, c010, c110, c100, [-az[0], -az[1], -az[2]], col, m, a); // низ
  }
  // матрица ориентации: yaw (вокруг вертикали), pitch (нос вверх +), roll
  const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  function mkM(yaw, pitch, roll) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch || 0), sp = Math.sin(pitch || 0), cr = Math.cos(roll || 0), sr = Math.sin(roll || 0);
    // локальные оси после roll и pitch (в системе «вперёд = +x»)
    const lx = [cp, 0, sp], ly0 = [0, 1, 0], lz0 = [-sp, 0, cp];
    const ly = [ly0[0] * cr + lz0[0] * sr, ly0[1] * cr + lz0[1] * sr, ly0[2] * cr + lz0[2] * sr], lz = [-ly0[0] * sr + lz0[0] * cr, -ly0[1] * sr + lz0[1] * cr, -ly0[2] * sr + lz0[2] * cr];
    const rz = v => [v[0] * cy - v[1] * sy, v[0] * sy + v[1] * cy, v[2]];
    return [rz(lx), rz(ly), rz(lz)];
  }
  // вложенная матрица: поворот вокруг боковой оси родителя (качание конечностей)
  function swingM(M, ang) {
    const c = Math.cos(ang), s = Math.sin(ang), ax = M[0], az = M[2];
    return [[ax[0] * c + az[0] * s, ax[1] * c + az[1] * s, ax[2] * c + az[2] * s], M[1], [-ax[0] * s + az[0] * c, -ax[1] * s + az[1] * c, -ax[2] * s + az[2] * c]];
  }
  // часть модели со смещением (ox,oy,oz) в системе родителя
  function part(B, o, M, ox, oy, oz, sx, sy, sz, col, mat, al) {
    boxM(B, o[0] + M[0][0] * ox + M[1][0] * oy + M[2][0] * oz, o[1] + M[0][1] * ox + M[1][1] * oy + M[2][1] * oz, o[2] + M[0][2] * ox + M[1][2] * oy + M[2][2] * oz, M, sx, sy, sz, col, mat, al);
  }
  // вертикальный усечённый конус/цилиндр
  function cyl(B, cx, cy, z0, rb, rt, h, n, col, mat, al, rot) {
    const m = mat || 0, a = al === undefined ? 1 : al, r0 = rot || 0;
    for (let i = 0; i < n; i++) {
      const a0 = r0 + i / n * TAU, a1 = r0 + (i + 1) / n * TAU, am = (a0 + a1) / 2, sl = (rb - rt) / Math.max(h, 0.01), nl = Math.hypot(1, sl);
      const nrm = [Math.cos(am) / nl, Math.sin(am) / nl, sl / nl];
      const p0 = [cx + Math.cos(a0) * rb, cy + Math.sin(a0) * rb, z0], p1 = [cx + Math.cos(a1) * rb, cy + Math.sin(a1) * rb, z0], p2 = [cx + Math.cos(a1) * rt, cy + Math.sin(a1) * rt, z0 + h], p3 = [cx + Math.cos(a0) * rt, cy + Math.sin(a0) * rt, z0 + h];
      B.quad(p0, p1, p2, p3, nrm, col, m, a);
      if (rt > 0.05) B.tri([cx, cy, z0 + h], p3, p2, [0, 0, 1], col, m, a);
    }
  }
  // горизонтальный цилиндр (колесо): ось вдоль боковой оси родителя
  function wheel(B, o, M, ox, oy, oz, r, w, col, spin, hub) {
    const n = 8, ay = M[1], ax = M[0], az = M[2];
    const cx = o[0] + M[0][0] * ox + M[1][0] * oy + M[2][0] * oz, cy = o[1] + M[0][1] * ox + M[1][1] * oy + M[2][1] * oz, cz = o[2] + M[0][2] * ox + M[1][2] * oy + M[2][2] * oz;
    for (let i = 0; i < n; i++) {
      const a0 = spin + i / n * TAU, a1 = spin + (i + 1) / n * TAU, am = (a0 + a1) / 2;
      const rv = (t) => [ax[0] * Math.cos(t) + az[0] * Math.sin(t), ax[1] * Math.cos(t) + az[1] * Math.sin(t), ax[2] * Math.cos(t) + az[2] * Math.sin(t)];
      const d0 = rv(a0), d1 = rv(a1), dm = rv(am), hw = w / 2;
      const q = (d, s) => [cx + d[0] * r + ay[0] * s, cy + d[1] * r + ay[1] * s, cz + d[2] * r + ay[2] * s];
      B.quad(q(d0, -hw), q(d1, -hw), q(d1, hw), q(d0, hw), dm, col, 0, 1);
      const side = (s, c2) => B.tri([cx + ay[0] * s, cy + ay[1] * s, cz + ay[2] * s], q(d1, s), q(d0, s), [ay[0] * Math.sign(s), ay[1] * Math.sign(s), ay[2] * Math.sign(s)], c2, 0, 1);
      side(hw, i % 2 ? hub : [0.16, 0.16, 0.18]); side(-hw, i % 2 ? hub : [0.16, 0.16, 0.18]);
    }
  }
  const mat4mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; };

  // ------------------------------------------------------------------ шейдеры
  const VS_LIT = `precision highp float; attribute vec3 aP; attribute vec3 aN; attribute vec3 aC; attribute vec2 aM; uniform mat4 uVP; varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vM;
void main(){ vW=aP; vN=aN; vC=aC; vM=aM; gl_Position=uVP*vec4(aP,1.0); }`;
  const FS_LIT = `precision highp float; uniform vec3 uCam; uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uAmb; uniform vec3 uFog; uniform float uFogD; uniform float uNight; uniform float uTime;
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vM;
float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec3 n=normalize(vN); float mat=vM.x; vec3 col=vC; vec3 lit; float d=length(vW-uCam);
  if(mat>1.5&&mat<2.5){ lit=col; }
  else {
    float dif=max(dot(n,uSun),0.0); float win=0.0; float on=0.0; vec2 id=vec2(0.0);
    if(mat>0.5&&mat<1.5){
      float u=abs(n.x)>abs(n.z)?vW.z:vW.x; vec2 cell=vec2(u/5.0,vW.y/6.5); vec2 f=fract(cell); id=floor(cell);
      win=step(0.2,f.x)*step(f.x,0.8)*step(0.22,f.y)*step(f.y,0.82)*step(3.0,vW.y)*step(abs(n.y),0.5);
      on=step(0.5,h21(id+floor(vW.xz/40.0)))*uNight;
      col=mix(col,vec3(0.22,0.30,0.42)*(0.7+0.5*h21(id)),win*0.92*(1.0-on));
    }
    if(mat>2.5&&mat<3.5){ col*=0.85+0.3*h21(floor(vW.xz*0.7)+floor(vW.y)); }
    lit=col*(uAmb+uSunCol*dif);
    if(win>0.5&&on>0.5) lit=vec3(1.0,0.82,0.45)*(0.75+0.25*h21(id+7.0));
  }
  float f=1.0-exp(-pow(d*uFogD,1.8)); lit=mix(lit,uFog,clamp(f,0.0,1.0));
  gl_FragColor=vec4(lit, mat>3.5?vM.y:1.0);
}`;
  const VS_GR = `precision highp float; attribute vec3 aP; attribute vec2 aU; uniform mat4 uVP; varying vec3 vW; varying vec2 vU; void main(){ vW=aP; vU=aU; gl_Position=uVP*vec4(aP,1.0); }`;
  const FS_GR = `precision highp float; uniform sampler2D uTex; uniform vec3 uCam; uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uAmb; uniform vec3 uFog; uniform float uFogD; uniform float uWet; varying vec3 vW; varying vec2 vU;
void main(){ vec3 c=texture2D(uTex,vU).rgb; float dif=max(uSun.y,0.0); vec3 lit=c*(uAmb*1.05+uSunCol*dif*0.75); lit*=1.0-uWet*0.22; float d=length(vW-uCam); float f=1.0-exp(-pow(d*uFogD,1.8)); gl_FragColor=vec4(mix(lit,uFog,clamp(f,0.0,1.0)),1.0); }`;
  const VS_GLOW = `precision highp float; attribute vec3 aP; attribute vec2 aU; attribute vec4 aC; uniform mat4 uVP; varying vec2 vU; varying vec4 vC; void main(){ vU=aU; vC=aC; gl_Position=uVP*vec4(aP,1.0); }`;
  const FS_GLOW = `precision mediump float; varying vec2 vU; varying vec4 vC; void main(){ float d=length(vU*2.0-1.0); float a=pow(max(1.0-d,0.0),2.0)*vC.a; gl_FragColor=vec4(vC.rgb*a,1.0); }`;
  const VS_SKY = `precision highp float; attribute vec2 aP; varying vec2 vP; void main(){ vP=aP; gl_Position=vec4(aP,0.9999,1.0); }`;
  const FS_SKY = `precision highp float; varying vec2 vP; uniform vec3 uF; uniform vec3 uR; uniform vec3 uU; uniform vec2 uTan; uniform vec3 uSunD; uniform vec3 uTop; uniform vec3 uHor; uniform float uNight; uniform float uTime; uniform float uRain; uniform vec3 uSunTint;
float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec3 d=normalize(uF+uR*vP.x*uTan.x+uU*vP.y*uTan.y); float e=d.y;
  vec3 col=mix(uHor,uTop,clamp(pow(max(e,0.0),0.55),0.0,1.0));
  float sd=max(dot(d,uSunD),0.0); col+=uSunTint*pow(sd,6.0)*0.35*(1.0-uNight)+uSunTint*pow(sd,48.0)*0.5;
  col+=vec3(1.0,0.96,0.85)*smoothstep(0.9990,0.9994,sd)*(1.0-uNight*0.0)*step(0.0,uSunD.y+0.05);
  float md=max(dot(d,-uSunD),0.0); col+=vec3(0.85,0.9,1.0)*smoothstep(0.9993,0.9996,md)*uNight;
  if(e>0.0){ vec2 sp=d.xz/(d.y+0.1); float st=step(0.9965,h21(floor(d.xz/ (d.y+0.2)*55.0)));
    col+=vec3(st)*uNight*clamp(e*3.0,0.0,1.0);
    vec2 cp=sp*1.6+vec2(uTime*0.01,0.0); float cl=vn(cp)*0.6+vn(cp*2.1)*0.3+vn(cp*4.3)*0.1; cl=smoothstep(0.52-uRain*0.2,0.85,cl)*clamp(e*4.0,0.0,1.0);
    vec3 ccol=mix(vec3(1.0),uHor*0.8+vec3(0.1),0.25)*(1.0-uNight*0.8); ccol=mix(ccol,vec3(0.5,0.52,0.58)*(1.0-uNight*0.7),uRain); col=mix(col,ccol,cl*0.85);
  }
  gl_FragColor=vec4(col,1.0);
}`;
  function compile(vs, fs, attrs) {
    const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
    return { p, u };
  }
  function init() {
    P.lit = compile(VS_LIT, FS_LIT, ['aP', 'aN', 'aC', 'aM']);
    P.gr = compile(VS_GR, FS_GR, ['aP', 'aU']);
    P.glow = compile(VS_GLOW, FS_GLOW, ['aP', 'aU', 'aC']);
    P.sky = compile(VS_SKY, FS_SKY, ['aP']);
    dynBuf = gl.createBuffer(); trnBuf = gl.createBuffer(); glowBuf = gl.createBuffer(); lineBuf = gl.createBuffer(); skyBuf = gl.createBuffer(); groundBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    glcv.addEventListener('webglcontextlost', e => { e.preventDefault(); okFlag = false; });
  }
  function ok() {
    if (okFlag !== null) return okFlag;
    try {
      glcv = document.createElement('canvas'); glcv.width = 320; glcv.height = 288;
      gl = glcv.getContext('webgl', { antialias: true, alpha: false, depth: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
      if (!gl) throw new Error('no webgl');
      init(); okFlag = true;
    } catch (e) { okFlag = false; if (window.console) console.warn('CityGL недоступен:', e && e.message); }
    return okFlag;
  }

  // ------------------------------------------------------------------ земля (куски текстуры карты)
  const gtex = new Map(), gtile = {}; let uploadBudget = 99;
  function groundTex(cx, cy) {
    const key = cx + ',' + cy; let t = gtex.get(key);
    if (t) { t.used = frameNo; return t; }
    if (uploadBudget <= 0) return null; uploadBudget--;
    const cv = gtile.cv || (gtile.cv = document.createElement('canvas')); cv.width = CH; cv.height = CH;
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, CH, CH);
    W_.canvas.draw(g, cx * CH, cy * CH, CH, CH, 0, 0, CH, CH);
    const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    t = { tx, used: frameNo }; gtex.set(key, t);
    if (gtex.size > 44) { let old = null, ok2 = null; for (const [k, v] of gtex) if (v.used < frameNo - 30 && (!old || v.used < old.used)) { old = v; ok2 = k; } if (old) { gl.deleteTexture(old.tx); gtex.delete(ok2); } }
    return t;
  }

  // ------------------------------------------------------------------ статика: здания и деревья по кускам
  const smesh = new Map(); let frameNo = 0;
  function isGreen(c) { const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255; return g > r + 10 && g > b + 10; }
  function buildChunk(cx, cy) {
    const B = new Batch(4096), WT = W_.WT, HT = W_.HT, solid = W_.solid, water = W_.water, tx0 = cx * CT, ty0 = cy * CT;
    const info = new Array(CT * CT);
    for (let y = 0; y < CT; y++) for (let x = 0; x < CT; x++) {
      const mx = tx0 + x, my = ty0 + y; if (mx >= WT || my >= HT) continue; const i = my * WT + mx;
      if (solid[i] !== 1 || water[i] !== 0) continue;
      const t = City3D.tileInfo(W_, mx, my), c = t.c;
      let kind = 2, h = t.h;
      if (t.k === 1 || ((c & 255) === 0x7a && ((c >> 8) & 255) === 0x7a && ((c >> 16) & 255) === 0x88)) { kind = 1; h = 7; }
      else if (t.hm) { if (isGreen(c) && t.hm < 20) kind = 0; else { kind = 2; h = t.hm * 1.15; } }
      else if (isGreen(c)) kind = 0; else h = t.h * 1.1;
      info[y * CT + x] = { kind, h, c };
    }
    const col = c => [(c & 255) / 255, ((c >> 8) & 255) / 255, ((c >> 16) & 255) / 255];
    const CREAM = [0.8, 0.77, 0.71];
    const Y = [0, 0, 1], N1 = [0, -1, 0], S1 = [0, 1, 0], E1 = [1, 0, 0], W1 = [-1, 0, 0];
    const blocks = (x, y, h) => { if (x < 0 || y < 0 || x >= CT || y >= CT) return false; const o = info[y * CT + x]; return !!o && o.kind !== 0 && o.h >= h; };
    for (let y = 0; y < CT; y++) {
      let x = 0;
      while (x < CT) {
        const o = info[y * CT + x];
        if (!o) { x++; continue; }
        if (o.kind === 0) { // дерево
          const px = (tx0 + x) * T + 4, py = (ty0 + y) * T + 4, r = hash(tx0 + x, ty0 + y, 3), gc = col(o.c), pine = r > 0.55;
          const hh = 6 + r * 4;
          cyl(B, px, py, 0, 0.9, 0.7, 3.6, 5, [0.36, 0.24, 0.14], 0, 1);
          if (pine) { cyl(B, px, py, 2.2, 4.0, 1.4, hh * 0.55, 7, shade(gc, 0.8), 3, 1); cyl(B, px, py, 2.2 + hh * 0.45, 3.0, 0.1, hh * 0.65, 7, shade(gc, 0.95), 3, 1); }
          else { cyl(B, px, py, 3.2, 4.4, 2.6, 4.2, 8, shade(gc, 0.85), 3, 1); cyl(B, px, py, 7.0, 2.8, 0.5, 3.0, 8, shade(gc, 1.05), 3, 1); }
          x++; continue;
        }
        if (o.kind === 1) { // барьер/забор
          const x0 = (tx0 + x) * T, y0 = (ty0 + y) * T, M = I3; B.quad([x0, y0, 0], [x0 + T, y0, 0], [x0 + T, y0, 5], [x0, y0, 5], S1, [0.52, 0.5, 0.56], 0, 1);
          boxM(B, x0 + 4, y0 + 4, 3.5, M, T, T * 0.7, 7, [0.46, 0.44, 0.5], 0, 1); x++; continue;
        }
        // здание: склеиваем соседей по x
        let x1 = x + 1; while (x1 < CT && info[y * CT + x1] && info[y * CT + x1].kind === 2 && info[y * CT + x1].h === o.h && ((info[y * CT + x1].c ^ o.c) & 0xf0f0f0) === 0) x1++;
        const X0 = (tx0 + x) * T, X1 = (tx0 + x1) * T, Y0 = (ty0 + y) * T, Y1 = Y0 + T, h = o.h, rc = col(o.c), wc = mixc(rc, CREAM, 0.5), mat = h >= 22 ? 1 : 0;
        const roof = shade(rc, 1.05);
        B.quad([X0, Y0, h], [X1, Y0, h], [X1, Y1, h], [X0, Y1, h], Y, roof, 0, 1);
        // северная и южная стены (по сегментам)
        for (const [dy, yy, nrm] of [[-1, Y0, N1], [1, Y1, S1]]) {
          let sx = -1;
          for (let q = x; q <= x1; q++) {
            const ex = q < x1 && !blocks(q, y + dy, h);
            if (ex && sx < 0) sx = q; else if (!ex && sx >= 0) { const a = (tx0 + sx) * T, b = (tx0 + q) * T; B.quad([a, yy, 0], [b, yy, 0], [b, yy, h], [a, yy, h], nrm, wc, mat, 1); sx = -1; }
          }
        }
        if (!blocks(x - 1, y, h)) B.quad([X0, Y0, 0], [X0, Y1, 0], [X0, Y1, h], [X0, Y0, h], W1, wc, mat, 1);
        if (!blocks(x1, y, h)) B.quad([X1, Y0, 0], [X1, Y1, 0], [X1, Y1, h], [X1, Y0, h], E1, wc, mat, 1);
        if (h >= 26 && hash(x, y, ty0) > 0.7) boxM(B, (X0 + X1) / 2, Y0 + 4, h + 1.2, I3, 4, 3, 2.4, [0.55, 0.57, 0.6], 0, 1);
        x = x1;
      }
    }
    return B;
  }
  function chunkMesh(cx, cy) {
    const key = cx + ',' + cy; let m = smesh.get(key);
    if (m) { m.used = frameNo; return m; }
    const B = buildChunk(cx, cy), buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, B.a.subarray(0, B.n * FS), gl.STATIC_DRAW);
    m = { buf, n: B.n, used: frameNo }; smesh.set(key, m);
    if (smesh.size > 30) { let old = null, k2 = null; for (const [k, v] of smesh) if (v.used < frameNo - 30 && (!old || v.used < old.used)) { old = v; k2 = k; } if (old) { gl.deleteBuffer(old.buf); smesh.delete(k2); } }
    return m;
  }

  // ------------------------------------------------------------------ модели
  const SKIN_DEF = [0.95, 0.79, 0.63];
  function figure(B, o, yaw, pal, kind, ph, moving, gun, fire, down, lean) {
    const M0 = mkM(yaw, down ? -1.5 : (lean || 0), 0);
    const org = down ? [o[0], o[1], o[2] + 1.5] : o;
    const skin = hex(pal.s || '#f2c9a0'), hair = hex(pal.h || '#3a2418'), shirt = kind === 'cop' ? [0.12, 0.2, 0.45] : hex(pal.c || '#ff4f9a'), pants = kind === 'cop' ? [0.08, 0.12, 0.28] : hex(pal.p || '#2f3f6a');
    const sw = moving ? Math.sin(ph * 0.95) * 0.85 : 0;
    const legL = swingM(M0, sw), legR = swingM(M0, -sw), armL = swingM(M0, -sw * 0.9), armR = gun ? swingM(M0, 1.45) : swingM(M0, sw * 0.9);
    part(B, org, legL, 0, 0.95, -2.0, 1.5, 1.6, 4.0, pants, 0, 1); part(B, org, legR, 0, -0.95, -2.0, 1.5, 1.6, 4.0, pants, 0, 1);
    // подошвы
    const shoe = [0.1, 0.1, 0.12];
    part(B, org, M0, 0.4 + (moving ? sw * 0.8 : 0) * 0, 0.95, 0.35, 2.4, 1.7, 0.7, shoe, 0, 1);
    part(B, org, M0, 0.4, -0.95, 0.35, 2.4, 1.7, 0.7, shoe, 0, 1);
    // правая рука впереди с оружием
    const hip = [0, 0, 4.0];
    part(B, org, M0, 0, 0, 5.9, 2.5, 4.2, 4.0, shirt, 0, 1); // торс
    part(B, org, M0, 0.1, 0, 4.15, 2.6, 4.25, 0.5, [0.12, 0.12, 0.16], 0, 1); // ремень
    // руки: плечо на z=7.7
    const sh = (M, oy) => [org[0] + M0[1][0] * oy + M0[2][0] * 7.6, org[1] + M0[1][1] * oy + M0[2][1] * 7.6, org[2] + M0[1][2] * oy + M0[2][2] * 7.6];
    part(B, sh(armL, 2.9), armL, 0, 0, -1.9, 1.4, 1.4, 3.8, shirt, 0, 1); part(B, sh(armL, 2.9), armL, 0, 0, -3.7, 1.35, 1.35, 1.0, skin, 0, 1);
    part(B, sh(armR, -2.9), armR, 0, 0, -1.9, 1.4, 1.4, 3.8, shirt, 0, 1); part(B, sh(armR, -2.9), armR, 0, 0, -3.7, 1.35, 1.35, 1.0, skin, 0, 1);
    if (gun) { part(B, sh(armR, -2.9), armR, 0.2, 0, -5.4, 1.1, 1.1, 3.6, [0.12, 0.12, 0.15], 0, 1); if (fire) part(B, sh(armR, -2.9), armR, 0.2, 0, -8.0, 2.4, 2.4, 2.4, [1, 0.85, 0.4], 2, 1); }
    // голова
    part(B, org, M0, 0, 0, 9.6, 2.9, 2.9, 2.9, skin, 0, 1);
    part(B, org, M0, -0.15, 0, 10.7, 3.15, 3.15, 1.05, kind === 'cop' ? [0.08, 0.12, 0.3] : hair, 0, 1);
    part(B, org, M0, -1.4, 0, 9.5, 0.4, 3.0, 2.2, kind === 'cop' ? [0.08, 0.12, 0.3] : hair, 0, 1);
    if (kind === 'cop') part(B, org, M0, 1.1, 0, 10.2, 1.8, 3.3, 0.35, [0.05, 0.05, 0.1], 0, 1);
    part(B, org, M0, 1.46, 0.75, 9.8, 0.2, 0.55, 0.55, [0.08, 0.08, 0.12], 0, 1); part(B, org, M0, 1.46, -0.75, 9.8, 0.2, 0.55, 0.55, [0.08, 0.08, 0.12], 0, 1);
  }
  const ANC = {};
  function animal(B, an, AN, tick) {
    const d = AN[an.k]; const cols = Object.values(d.pal).map(hex); const c1 = cols[0], c2 = cols[1] || cols[0], c3 = cols[2] || shade(c1, 0.6), s = d.r / 4;
    const hop = an.st === 'down' ? 0 : Math.abs(Math.sin(tick * 0.28 + an.x)) * (an.flee > 0 ? 1.8 : 0.5);
    const yaw = an.face > 0 ? 0 : Math.PI; // по горизонтали
    const down = an.st === 'down', M = mkM(yaw, 0, down ? 1.5 : 0), o = [an.x, an.y, hop + (down ? 1.5 : 0)];
    const lh = 2.0 * s + 0.6, ph = tick * 0.3 + an.x;
    for (const [lx, ly, sg] of [[2.2, 1.2, 1], [2.2, -1.2, -1], [-2.2, 1.2, -1], [-2.2, -1.2, 1]]) part(B, o, swingM(M, down ? 0 : Math.sin(ph) * 0.6 * sg * (an.flee > 0 ? 1.4 : 0.5)), lx * s, ly * s, lh - 1.0, 1.2 * s, 1.2 * s, lh, c3, 0, 1);
    part(B, o, M, 0, 0, lh + 1.5 * s, 6.2 * s, 3.4 * s, 3.2 * s, c1, 0, 1);
    part(B, o, M, 3.6 * s, 0, lh + 2.6 * s, 2.6 * s, 2.4 * s, 2.4 * s, c2, 0, 1);
    if (an.k === 'rabbit' || an.k === 'deer') { part(B, o, M, 3.0 * s, 0.8 * s, lh + 4.6 * s, 0.7 * s, 0.7 * s, (an.k === 'deer' ? 2.2 : 3) * s, c2, 0, 1); part(B, o, M, 3.0 * s, -0.8 * s, lh + 4.6 * s, 0.7 * s, 0.7 * s, (an.k === 'deer' ? 2.2 : 3) * s, c2, 0, 1); }
    part(B, o, M, -3.3 * s, 0, lh + 2.3 * s, 1.4 * s, 1.4 * s, 1.4 * s, c2, 0, 1);
    part(B, o, M, 4.8 * s, 0.6 * s, lh + 3.0 * s, 0.25, 0.5, 0.5, [0.05, 0.05, 0.08], 0, 1); part(B, o, M, 4.8 * s, -0.6 * s, lh + 3.0 * s, 0.25, 0.5, 0.5, [0.05, 0.05, 0.08], 0, 1);
  }
  function vehicle(B, G, v, ang, pal, cls, o) {
    // o: {siren, lift, steer, brake, night, burnt, tick}
    const tick = o.tick, P1 = hex(pal.P), P2 = hex(pal.p || pal.P), z0 = o.lift || 0;
    const spin = (v.x + v.y) / 1.9, pitch = o.pitch || 0, roll = o.roll || 0;
    const M = mkM(ang, pitch, roll), org = [v.x, v.y, z0];
    const dark = [0.08, 0.08, 0.1];
    const headL = (ox, oy, oz, s) => { part(B, org, M, ox, oy, oz, 0.5, s, s * 0.8, [1, 0.96, 0.78], 2, 1); };
    if (cls === 'tank') {
      const hull = hex('#4a5a3d'), tr = [0.1, 0.11, 0.1];
      part(B, org, M, 0, 0, 3.4, 20, 9.5, 3.6, hull, 0, 1); part(B, org, M, 1, 0, 2.2, 22, 12.6, 1.4, shade(hull, 0.7), 0, 1);
      for (const sg of [-1, 1]) { part(B, org, M, 0, sg * 5.6, 2.0, 22, 2.6, 4.0, tr, 0, 1); for (let i = -4; i <= 4; i++) wheel(B, org, M, i * 2.4, sg * 6.0, 2.0, 1.5, 0.6, [0.18, 0.2, 0.18], spin * 0.6, [0.3, 0.32, 0.3]); }
      const tM = mkM(ang + (o.turret || 0), pitch, roll);
      part(B, org, tM, -1, 0, 6.6, 9, 7.6, 2.8, shade(hull, 1.12), 0, 1); part(B, org, tM, 9, 0, 6.8, 13, 1.3, 1.3, [0.18, 0.2, 0.17], 0, 1); part(B, org, tM, -2, 2.2, 8.5, 2.6, 2.6, 1.4, shade(hull, 0.8), 0, 1);
      return;
    }
    if (cls === 'heli') {
      const body = P1, glass = [0.35, 0.5, 0.62];
      part(B, org, M, 0, 0, 4.4, 12, 5.4, 4.6, body, 0, 1); part(B, org, M, 5.2, 0, 5.0, 4.5, 4.6, 3.4, glass, 0, 1);
      part(B, org, M, -9.6, 0, 5.2, 11, 1.5, 1.7, shade(body, 0.8), 0, 1); part(B, org, M, -14.4, 0, 7.0, 2.4, 0.5, 4, shade(body, 0.7), 0, 1);
      for (const sg of [-1, 1]) { part(B, org, M, 0.5, sg * 3.4, 0.8, 11, 0.7, 0.7, [0.2, 0.2, 0.22], 0, 1); part(B, org, M, 3, sg * 3.0, 2.4, 0.7, 0.7, 3.2, [0.2, 0.2, 0.22], 0, 1); part(B, org, M, -2.5, sg * 3.0, 2.4, 0.7, 0.7, 3.2, [0.2, 0.2, 0.22], 0, 1); }
      part(B, org, M, 0, 0, 7.4, 1.2, 1.2, 1.4, [0.15, 0.15, 0.17], 0, 1);
      const ra = tick * 0.7; for (let k = 0; k < 2; k++) { const RM = mkM(ang + ra + k * Math.PI / 2, 0, 0); part(B, org, RM, 0, 0, 8.4, 25, 1.0, 0.25, [0.12, 0.12, 0.14], 0, 1); }
      const TM = mkM(ang, 0, tick * 0.9); part(B, [org[0] + M[0][0] * -14.4, org[1] + M[0][1] * -14.4, org[2] + 7.0], TM, 0, 0.6, 0, 0.3, 0.5, 5, [0.12, 0.12, 0.14], 0, 1);
      return;
    }
    if (cls === 'boat') {
      const bob = Math.sin(tick * 0.08 + v.x) * 0.5, O2 = [org[0], org[1], org[2] + bob], hull = P1;
      part(B, O2, M, 0, 0, 1.4, 20, 8.6, 2.8, hull, 0, 1); part(B, O2, M, 11, 0, 1.4, 6, 5, 2.8, hull, 0, 1); part(B, O2, M, 14.2, 0, 1.4, 2, 2.4, 2.8, shade(hull, 0.9), 0, 1); part(B, O2, M, 0, 0, 3.0, 19.5, 7.8, 0.6, [0.85, 0.85, 0.88], 0, 1);
      part(B, O2, M, -2, 0, 5.0, 7, 5.6, 3.6, [0.92, 0.92, 0.95], 0, 1); part(B, O2, M, -0.5, 0, 5.6, 4, 5.8, 1.7, [0.3, 0.45, 0.6], 0, 1); part(B, O2, M, -10.5, 0, 3.6, 2.2, 2.2, 3.2, [0.15, 0.15, 0.17], 0, 1);
      return;
    }
    // легковые: типы кузова
    const vt = v._vt === undefined ? (v._vt = Math.floor(hash(Math.floor(pal.P.length * 7 + (v.id || 0)), Math.floor(v.x) + Math.floor(v.y), 5) * 3)) : v._vt;
    const sport = cls === 'sport', armor = cls === 'armor', cop = cls === 'cop' || o.siren;
    const L = sport ? 17.5 : armor ? 18.5 : vt === 2 ? 17 : 16.5 + vt * 0.6, Wd = armor ? 8.9 : 8.0, zb = sport ? 0.9 : 1.3, hb = sport ? 2.3 : armor ? 3.6 : 2.8, hc = sport ? 2.0 : armor ? 2.6 : vt === 2 ? 3.6 : 2.7;
    const body = armor ? [0.22, 0.26, 0.22] : P1, roofc = armor ? [0.18, 0.2, 0.18] : (cop ? [0.96, 0.96, 0.98] : P2), glass = [0.18, 0.27, 0.36];
    part(B, org, M, 0, 0, zb + hb / 2 + 0.6, L, Wd, hb, body, 0, 1);
    if (cop) { part(B, org, M, 0, 0, zb + hb / 2 + 0.7, L * 0.4, Wd + 0.1, hb * 0.9, [0.96, 0.96, 0.98], 0, 1); }
    const cabL = sport ? 7.4 : vt === 2 ? 12 : vt === 1 ? 9.5 : 8.6, cabX = sport ? -1.6 : vt === 2 ? -2 : -1.8, cz = zb + hb + 0.6;
    part(B, org, M, cabX, 0, cz + hc / 2, cabL, Wd - 1.2, hc, glass, 0, 1);
    part(B, org, M, cabX, 0, cz + hc + 0.25, cabL - 0.6, Wd - 1.6, 0.6, roofc, 0, 1);
    // стойки
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) part(B, org, M, cabX + sx * (cabL / 2 - 0.2), sy * (Wd / 2 - 0.7), cz + hc / 2, 0.5, 0.5, hc, shade(body, 0.8), 0, 1);
    // капот / багажник вровень + бамперы
    part(B, org, M, L / 2 - 0.2, 0, zb + 1.0, 0.8, Wd, 1.3, dark, 0, 1); part(B, org, M, -L / 2 + 0.2, 0, zb + 1.0, 0.8, Wd, 1.3, dark, 0, 1);
    if (sport) { part(B, org, M, -L / 2 + 1, 0, zb + hb + 2.2, 1.8, Wd - 0.4, 0.35, shade(P1, 0.8), 0, 1); for (const sy of [-1, 1]) part(B, org, M, -L / 2 + 1.2, sy * 2.8, zb + hb + 1.3, 0.5, 0.4, 1.4, dark, 0, 1); }
    if (armor) { part(B, org, M, 0, 0, zb + hb + hc + 1.2, 2.4, 2.4, 1.2, [0.15, 0.15, 0.15], 0, 1); }
    // фары и стопы
    for (const sy of [-1, 1]) {
      part(B, org, M, L / 2 + 0.05, sy * (Wd / 2 - 1.3), zb + 1.9, 0.5, 1.8, 1.1, [1, 0.96, 0.78], 2, 1);
      part(B, org, M, -L / 2 - 0.05, sy * (Wd / 2 - 1.3), zb + 1.9, 0.5, 1.8, 1.0, o.brake ? [1, 0.12, 0.1] : [0.62, 0.06, 0.06], 2, 1);
    }
    if (cop) { const on = (tick >> 2) & 1; part(B, org, M, cabX, -1.6, cz + hc + 1.0, 1.8, 2.8, 1.0, on ? [1, 0.1, 0.15] : [0.35, 0.05, 0.08], 2, 1); part(B, org, M, cabX, 1.6, cz + hc + 1.0, 1.8, 2.8, 1.0, on ? [0.08, 0.2, 0.4] : [0.2, 0.5, 1], 2, 1); }
    if (o.burnt) return;
    // колёса: передние поворачиваются
    const wr = sport ? 1.9 : 2.1;
    for (const [wx, sy] of [[L / 2 - 3.3, 1], [L / 2 - 3.3, -1], [-L / 2 + 3.2, 1], [-L / 2 + 3.2, -1]]) {
      const front = wx > 0, WM = front && o.steer ? mkM(ang + (o.steer || 0) * 0.5, pitch, roll) : M;
      const oo = front && o.steer ? [org[0] + M[0][0] * wx + M[1][0] * sy * (Wd / 2 + 0.15) + M[2][0] * wr, org[1] + M[0][1] * wx + M[1][1] * sy * (Wd / 2 + 0.15) + M[2][1] * wr, org[2] + M[0][2] * wx + M[1][2] * sy * (Wd / 2 + 0.15) + M[2][2] * wr] : null;
      if (oo) wheel(B, oo, WM, 0, 0, 0, wr, 1.5, [0.07, 0.07, 0.09], spin, [0.7, 0.72, 0.78]);
      else wheel(B, org, M, wx, sy * (Wd / 2 + 0.15), wr, wr, 1.5, [0.07, 0.07, 0.09], spin, [0.7, 0.72, 0.78]);
    }
    // свет фар ночью — на землю
    if (o.night > 0.2 && !o.burnt) for (const sy of [-1, 1]) G.cone(v.x + M[0][0] * (L / 2) + M[1][0] * sy * 2.4, v.y + M[0][1] * (L / 2) + M[1][1] * sy * 2.4, ang, 30, 14, [1, 0.93, 0.7, 0.55 * o.night]);
  }

  // ------------------------------------------------------------------ свет (аддитивные пятна)
  class GlowBatch {
    constructor() { this.a = new Float32Array(9 * 6 * 512); this.n = 0; }
    ensure() { if ((this.n + 6) * 9 > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; } }
    push(x, y, z, u, v, c) { const a = this.a, o = this.n * 9; a[o] = x; a[o + 1] = z; a[o + 2] = y; a[o + 3] = u; a[o + 4] = v; a[o + 5] = c[0]; a[o + 6] = c[1]; a[o + 7] = c[2]; a[o + 8] = c[3]; this.n++; }
    quadG(p0, p1, p2, p3, c) { this.ensure(); this.push(p0[0], p0[1], p0[2], 0, 0, c); this.push(p1[0], p1[1], p1[2], 1, 0, c); this.push(p2[0], p2[1], p2[2], 1, 1, c); this.push(p0[0], p0[1], p0[2], 0, 0, c); this.push(p2[0], p2[1], p2[2], 1, 1, c); this.push(p3[0], p3[1], p3[2], 0, 1, c); }
    disc(x, y, r, c, z) { z = z === undefined ? 0.18 : z; this.quadG([x - r, y - r, z], [x + r, y - r, z], [x + r, y + r, z], [x - r, y + r, z], c); }
    cone(x, y, a, len, wid, c) { const dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx, z = 0.2; this.quadG([x - px * wid * 0.25, y - py * wid * 0.25, z], [x + dx * len - px * wid, y + dy * len - py * wid, z], [x + dx * len + px * wid, y + dy * len + py * wid, z], [x + px * wid * 0.25, y + py * wid * 0.25, z], c); }
    glow(x, y, z, r, c) { // «лицом к камере»
      const rx = cam.rx * r, ry = cam.ry * r; this.quadG([x - rx, y - ry, z - r], [x + rx, y + ry, z - r], [x + rx, y + ry, z + r], [x - rx, y - ry, z + r], c);
    }
    clear() { this.n = 0; }
  }

  // ------------------------------------------------------------------ рендер кадра
  const dyn = new Batch(20000), trn = new Batch(2000), gb = new GlowBatch(), lines = new Float32Array(11 * 2 * 400);
  let skyT = 0;
  function todLight(S) {
    const h = S.clock, el = Math.sin(Math.PI * (h - 6) / 12), day = clamp(el * 3.2 + 0.35, 0, 1), night = 1 - day;
    const az = Math.PI * (h - 6) / 12, sunD = [Math.cos(az) * 0.75, Math.max(el, -0.2) + 0.05, 0.45]; const ln = Math.hypot(sunD[0], sunD[1], sunD[2]); const sd = sunD.map(v => v / ln);
    const rain = S.weather === 'rain' ? 1 : 0, warm = clamp(1 - Math.abs(el) * 3.5, 0, 1) * (el > -0.15 ? 1 : 0);
    const sunCol = mixc([0.1, 0.13, 0.28], [1.0, 0.95, 0.85], day), tint = [1.0, 0.55 + 0.35 * (1 - warm), 0.3 + 0.5 * (1 - warm)];
    const lightDir = el > -0.05 ? sd : [-0.4, 0.8, 0.3];
    const amb = mixc([0.09, 0.11, 0.2], [0.5, 0.54, 0.62], day), top = mixc([0.012, 0.02, 0.09], [0.22, 0.46, 0.9], day), hor = mixc([0.06, 0.08, 0.2], [0.72, 0.85, 0.98], day);
    for (let i = 0; i < 3; i++) { hor[i] = hor[i] * (1 - warm * 0.4) + tint[i] * warm * 0.4 * day; sunCol[i] *= (1 - rain * 0.4); amb[i] = amb[i] * (1 + rain * 0.1); }
    if (rain) { const g = 0.5 * (hor[0] + hor[1] + hor[2]) / 3; for (let i = 0; i < 3; i++) { hor[i] = hor[i] * 0.35 + g * 0.65 * (0.8 + 0.2 * day); top[i] = top[i] * 0.4 + g * 0.5; } }
    return { sd: lightDir, sunDir: sd, sunCol, amb, top, hor, night: clamp(night * 1.15 - 0.05, 0, 1), rain, tint: [tint[0] * 0.6, tint[1] * 0.5, tint[2] * 0.4] };
  }
  function viewProj(eye, tgt, fovY, aspect) {
    const f = [tgt[0] - eye[0], tgt[1] - eye[1], tgt[2] - eye[2]]; const fl = Math.hypot(f[0], f[1], f[2]); f[0] /= fl; f[1] /= fl; f[2] /= fl;
    let r = [f[1] * 0 - f[2] * 1, f[2] * 0 - f[0] * 0, f[0] * 1 - f[1] * 0]; // f × up(0,1,0)
    r = [-f[2], 0, f[0]]; const rl = Math.hypot(r[0], r[2]) || 1; r = [r[0] / rl, 0, r[2] / rl];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const V = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -(r[0] * eye[0] + r[1] * eye[1] + r[2] * eye[2]), -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]), (f[0] * eye[0] + f[1] * eye[1] + f[2] * eye[2]), 1]);
    const t = 1 / Math.tan(fovY / 2), n = 0.6, fa = 1400, Pm = new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0]);
    return { VP: mat4mul(Pm, V), f, r, u, t };
  }
  let proj = null, scr = { W: 320, H: 288 };
  function project(x, y, z) { // мир → пиксели канваса сцены
    if (!proj) return null; const gx = x, gy = z || 0, gz = y, m = VP;
    const cx = m[0] * gx + m[4] * gy + m[8] * gz + m[12], cy = m[1] * gx + m[5] * gy + m[9] * gz + m[13], cw = m[3] * gx + m[7] * gy + m[11] * gz + m[15];
    if (cw < 1.5) return null; return { x: (cx / cw * 0.5 + 0.5) * scr.W, y: (1 - (cy / cw * 0.5 + 0.5)) * scr.H, d: cw };
  }
  function uploadDyn(buf, B) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, B.a.subarray(0, B.n * FS), gl.STREAM_DRAW); }
  function bindLit() { const S4 = FS * 4; gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S4, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, S4, 12); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, S4, 24); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, S4, 36); }

  function render(ctx, W, H, S) {
    if (!ok()) return;
    W_ = S.W_; frameNo++; uploadBudget = camInit ? 4 : 30; scr = { W, H };
    if (glcv.width !== W || glcv.height !== H) { glcv.width = W; glcv.height = H; }
    gl.viewport(0, 0, W, H);
    const me = S.me, veh = S.veh, first = S.mode === 'first', tick = S.tick, lk = S.look || { y: 0, p: 0 };
    // ---- камера: орбита вокруг героя ----
    const a = veh ? veh.a : me.a;
    if (!camInit || veh !== lastVeh) { camA = a; camInit = true; }
    lastVeh = veh; camA += norm(a - camA) * (veh ? (first ? 0.4 : 0.1) : (first ? 1 : 0.28));
    const heli = veh && veh.cls === 'heli', tank = veh && veh.cls === 'tank';
    const px = veh ? veh.x : me.x, py = veh ? veh.y : me.y, lift = heli ? 9 : 0;
    const A = camA + lk.y, fov = ((first ? 72 : 62) + Math.min(16, (S.speed || 0) * 9)) * Math.PI / 180, aspect = W / H;
    let eye, tgt, pitch;
    if (first) {
      const eh = heli ? 14 : veh ? (tank ? 8 : 6.3) : 9.8 + Math.sin(me.ph * 1.1) * 0.25, fx = veh ? 2.5 : 0.5;
      pitch = lk.p * 1.7; const cp = Math.cos(pitch);
      eye = [px + Math.cos(A) * fx, py + Math.sin(A) * fx, eh + lift];
      tgt = [eye[0] + Math.cos(A) * cp * 30, eye[1] + Math.sin(A) * cp * 30, eye[2] + Math.sin(pitch) * 30];
    } else {
      const want = heli ? 54 : tank ? 42 : veh ? 34 : 22; camDist += (want - camDist) * 0.08;
      pitch = clamp(0.30 + lk.p * 1.6, 0.04, 1.35); const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const targetZ = (heli ? 11 : veh ? 3.5 : 6.2) + lift; let dist = camDist;
      for (let t = 1.5; t <= camDist; t += 1.5) { const ex = px - Math.cos(A) * cp * t, ey = py - Math.sin(A) * cp * t, tx = ex / T | 0, ty = ey / T | 0; if (tx < 0 || ty < 0 || tx >= W_.WT || ty >= W_.HT) break; const i = ty * W_.WT + tx; if (W_.solid[i] === 1 && W_.water[i] === 0 && targetZ + sp * t < 14) { dist = Math.max(3, t - 2); break; } }
      eye = [px - Math.cos(A) * cp * dist, py - Math.sin(A) * cp * dist, targetZ + sp * dist + 0.8];
      tgt = [px + Math.cos(A) * 6, py + Math.sin(A) * 6, targetZ];
    }
    const vp = viewProj([eye[0], eye[2], eye[1]], [tgt[0], tgt[2], tgt[1]], fov, aspect); proj = vp; VP = vp.VP;
    cam = { x: eye[0], y: eye[1], a: A, z: eye[2], rx: vp.r[0], ry: vp.r[2], W, H, k: Math.tan(fov / 2) * aspect, hz: H / 2 * (1 + Math.tan(first ? pitch : 0) / Math.tan(fov / 2)) };
    const L = todLight(S), fogD = (S.weather === 'rain' ? 1 / 190 : 1 / 280) * (1 + (S.dark > 0.6 ? 0.15 : 0));

    // ---- небо ----
    gl.clearColor(L.hor[0], L.hor[1], L.hor[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    gl.useProgram(P.sky.p); const su = P.sky.u;
    gl.uniform3f(su.uF, vp.f[0], vp.f[1], vp.f[2]); gl.uniform3f(su.uR, vp.r[0], vp.r[1], vp.r[2]); gl.uniform3f(su.uU, vp.u[0], vp.u[1], vp.u[2]);
    gl.uniform2f(su.uTan, Math.tan(fov / 2) * aspect, Math.tan(fov / 2)); gl.uniform3f(su.uSunD, L.sunDir[0], L.sunDir[1], L.sunDir[2]); gl.uniform3fv(su.uTop, L.top); gl.uniform3fv(su.uHor, L.hor);
    gl.uniform1f(su.uNight, L.night); gl.uniform1f(su.uTime, tick / 60); gl.uniform1f(su.uRain, L.rain); gl.uniform3fv(su.uSunTint, L.tint);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf); gl.enableVertexAttribArray(0); gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.disableVertexAttribArray(3); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);

    const setCommon = pr => { const u = pr.u; if (u.uCam) gl.uniform3f(u.uCam, eye[0], eye[2], eye[1]); gl.uniformMatrix4fv(u.uVP, false, VP); if (u.uSun) { gl.uniform3fv(u.uSun, L.sd); gl.uniform3fv(u.uSunCol, L.sunCol); gl.uniform3fv(u.uAmb, L.amb); gl.uniform3fv(u.uFog, L.hor); gl.uniform1f(u.uFogD, fogD); } };
    // ---- земля ----
    gl.useProgram(P.gr.p); setCommon(P.gr); gl.uniform1f(P.gr.u.uWet, L.rain); gl.uniform1i(P.gr.u.uTex, 0); gl.activeTexture(gl.TEXTURE0);
    const c0x = Math.max(0, Math.floor((eye[0] - FARD) / CH)), c1x = Math.min(Math.ceil(W_.WPX / CH) - 1, Math.floor((eye[0] + FARD) / CH)), c0y = Math.max(0, Math.floor((eye[1] - FARD) / CH)), c1y = Math.min(Math.ceil(W_.HPX / CH) - 1, Math.floor((eye[1] + FARD) / CH));
    const near = (cx, cy) => { const nx = clamp(eye[0], cx * CH, cx * CH + CH), ny = clamp(eye[1], cy * CH, cy * CH + CH); return Math.hypot(nx - eye[0], ny - eye[1]) < FARD; };
    gl.bindBuffer(gl.ARRAY_BUFFER, groundBuf); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.disableVertexAttribArray(3); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
      if (!near(cx, cy)) continue; const t = groundTex(cx, cy); if (!t) continue;
      const x0 = cx * CH, y0 = cy * CH, x1 = x0 + CH, y1 = y0 + CH;
      // ограничиваем кусок размерами мира
      const q = new Float32Array([x0, 0, y0, 0, 0, x1, 0, y0, 1, 0, x1, 0, y1, 1, 1, x0, 0, y0, 0, 0, x1, 0, y1, 1, 1, x0, 0, y1, 0, 1]);
      gl.bindTexture(gl.TEXTURE_2D, t.tx); gl.bufferData(gl.ARRAY_BUFFER, q, gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    // ---- статические здания и деревья ----
    gl.useProgram(P.lit.p); setCommon(P.lit); gl.uniform1f(P.lit.u.uNight, L.night); gl.uniform1f(P.lit.u.uTime, tick / 60);
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
      if (!near(cx, cy)) continue; const m = chunkMesh(cx, cy); if (!m.n) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); bindLit(); gl.drawArrays(gl.TRIANGLES, 0, m.n);
    }
    // ---- динамические объекты ----
    dyn.clear(); trn.clear(); gb.clear();
    const R2 = 380 * 380, vis = (x, y, r) => { const dx = x - eye[0], dy = y - eye[1]; return dx * dx + dy * dy < (r || R2); };
    const D = S.D, night = L.night, burnt = S.pal && S.pal.burnt;
    const shadow = (x, y, r) => { cyl(trn, x, y, 0.08, r, r, 0.02, 9, [0, 0, 0], 4, 0.32); };
    const carOpts = (c, extra) => Object.assign({ tick, night }, extra || {});
    const drawVeh = (c, ang, pal, cls, extra) => { if (!vis(c.x, c.y)) return; shadow(c.x, c.y, cls === 'heli' ? 7 : 9.2); vehicle(dyn, gb, c, ang, pal, cls, carOpts(c, extra)); if (extra && extra.siren && night > 0.2) gb.glow(c.x, c.y, 8, 12, (tick >> 2) & 1 ? [1, 0.1, 0.2, 0.7] : [0.2, 0.4, 1, 0.7]); };
    for (const c of S.cars) { if (c === veh) continue; drawVeh(c, c.a, c.pal, c.cls, { siren: c.cls === 'cop' && c.siren }); }
    for (const c of S.traffic) drawVeh(c, c.d * Math.PI / 2, c.col, 'car', { brake: (c.stun || 0) > 0 });
    for (const c of S.cops) drawVeh(c, c.a, c.pal, c.cls === 'armor' ? 'armor' : 'car', { siren: true, steer: 0 });
    for (const e of S.ems) drawVeh(e, e.a, e.pal, 'car', { siren: true });
    for (const w of S.wrecks) { drawVeh(w, w.a, burnt, 'car', { burnt: true, roll: 0.1, pitch: 0.05 }); if (vis(w.x, w.y, 200 * 200)) { const t2 = tick * 0.4 + w.x; gb.glow(w.x, w.y, 6 + Math.sin(t2) * 1.5, 7, [1, 0.5, 0.15, 0.6 + 0.2 * Math.sin(t2 * 1.7)]); boxM(dyn, w.x + Math.sin(t2) * 1.2, w.y + Math.cos(t2 * 1.3), 4.5 + (tick % 20) * 0.2, I3, 2.2, 2.2, 2.6, [1, 0.5, 0.1], 2, 1); } }
    if (veh && !first) {
      const sp = S.speed || 0, extra = { siren: veh.cls === 'cop', lift: veh.cls === 'heli' ? 9 + Math.sin(tick * 0.05) * 0.6 : 0, steer: -(S.steer || 0) * 0.55, brake: false, pitch: (veh.cls === 'heli' ? 0.1 : 0) - sp * 0.01, roll: veh.cls === 'heli' ? 0 : -(S.steer || 0) * sp * 0.035 - (S.slip || 0) * 0.08, turret: veh.ta || 0 };
      shadow(veh.x, veh.y, 9.4); vehicle(dyn, gb, veh, veh.a, veh.pal, veh.cls, carOpts(veh, extra));
      if (S.boost) gb.glow(veh.x - Math.cos(veh.a) * 11, veh.y - Math.sin(veh.a) * 11, 2.2, 8, [0.5, 0.8, 1, 0.9]);
    }
    for (const p of S.peds) {
      if (!vis(p.x, p.y, 320 * 320)) continue;
      const hunter = p.cop || p.gang;
      if (p.st === 'down') { figure(dyn, [p.x, p.y, 0], (p.d || 0) * Math.PI / 2, p.pal, p.cop ? 'cop' : 'ped', 0, false, false, false, true); continue; }
      const ang = hunter ? Math.atan2(me.y - p.y, me.x - p.x) : (p.d || 0) * Math.PI / 2, moving = hunter ? Math.hypot(me.x - p.x, me.y - p.y) > 28 : true;
      shadow(p.x, p.y, 3.4); figure(dyn, [p.x, p.y, 0], ang, p.pal, p.cop ? 'cop' : 'ped', p.ph, moving, !!hunter, false, false, p.flee > 0 ? 0.12 : 0);
    }
    if (!veh && !first && !(me.inv > 0 && (tick >> 2) % 2)) {
      const pal = { h: '#3a2418', s: '#f2c9a0', c: '#ff4f9a', p: '#2f3f6a' }, fire = S.firing && me.cd > 0;
      shadow(me.x, me.y, 3.6); figure(dyn, [me.x, me.y, 0], me.a, pal, 'me', me.ph, !!me.ph && (me.moving !== false), !!me.wpn, fire, false, 0);
      if (fire) gb.glow(me.x + Math.cos(me.a) * 9, me.y + Math.sin(me.a) * 9, 7.5, 5, [1, 0.8, 0.3, 0.9]);
    }
    for (const an of S.animals) if (vis(an.x, an.y, 280 * 280)) { shadow(an.x, an.y, D.AN[an.k].r * 0.8); animal(dyn, an, D.AN, tick); }
    for (const it of S.items) if (vis(it.x, it.y, 260 * 260)) {
      const c = it.kind === 'heart' ? [1, 0.3, 0.42] : it.kind === 'cash' || it.kind === 'money' ? [0.4, 1, 0.55] : it.kind === 'medkit' ? [1, 1, 1] : [1, 0.82, 0.25], z = 5 + Math.sin(tick / 8 + it.t) * 1.3, M = mkM(tick / 14 + it.t, 0, 0.5);
      boxM(dyn, it.x, it.y, z, M, 3.4, 3.4, 3.4, c, 2, 1); gb.glow(it.x, it.y, z, 6, [c[0], c[1], c[2], 0.5]); shadow(it.x, it.y, 2.2);
    }
    for (const b of S.barrels) if (vis(b.x, b.y, 260 * 260)) {
      if (b.kind === 'pump') { boxM(dyn, b.x, b.y, 4.8, I3, 4.2, 3.4, 9.6, [0.85, 0.2, 0.18], 0, 1); boxM(dyn, b.x, b.y, 7.2, I3, 4.3, 3.5, 2.6, [0.95, 0.95, 0.98], 0, 1); }
      else { const c = b.target ? [1, 0.82, 0.25] : [0.9, 0.2, 0.2]; cyl(dyn, b.x, b.y, 0, 2.7, 2.7, 7, 8, c, 0, 1); cyl(dyn, b.x, b.y, 2.2, 2.85, 2.85, 0.5, 8, [0.1, 0.1, 0.12], 0, 1); cyl(dyn, b.x, b.y, 4.8, 2.85, 2.85, 0.5, 8, [0.1, 0.1, 0.12], 0, 1); }
    }
    for (const b of S.bullets) { const yw = Math.atan2(b.vy || 0, b.vx || 1); boxM(dyn, b.x, b.y, 5.5, mkM(yw, 0, 0), b.rocket ? 5 : 3, b.rocket ? 1.8 : 0.8, b.rocket ? 1.8 : 0.8, b.cop ? [1, 0.3, 0.3] : b.rocket ? [1, 0.55, 0.2] : [1, 0.96, 0.6], 2, 1); gb.glow(b.x, b.y, 5.5, b.rocket ? 5 : 2.6, b.rocket ? [1, 0.55, 0.2, 0.9] : [1, 0.95, 0.6, 0.7]); }
    let nf = 0;
    for (const f of S.fx) { if (nf > 100) break; if (!vis(f.x, f.y, 240 * 240)) continue; nf++; const k = Math.max(0.05, f.life / f.max), c = hex(f.col); boxM(dyn, f.x, f.y, 2 + (1 - k) * 5, mkM(f.x, 0, 0), 1.5 * k + 0.4, 1.5 * k + 0.4, 1.5 * k + 0.4, c, 2, 1); }
    for (const b of S.booms) { const rr = 4 + b.t * 0.75, c = b.t < 6 ? [1, 1, 1] : b.t < 14 ? [1, 0.82, 0.25] : b.t < 20 ? [1, 0.54, 0.2] : [0.4, 0.27, 0.2]; cyl(dyn, b.x, b.y, rr * 0.1, rr * 0.9, rr * 0.5, rr, 9, c, 2, 1); cyl(dyn, b.x, b.y, rr * 1.0, rr * 0.5, 0.1, rr * 0.8, 9, shade(c, 0.9), 2, 1); gb.glow(b.x, b.y, rr * 0.7, rr * 2.6, [1, 0.7, 0.3, b.t < 22 ? 0.9 : 0.3]); }
    // маркеры POI / миссий
    const poiDraw = [];
    for (const p of W_.pois) {
      if (!vis(p.x, p.y, 200 * 200)) continue;
      const hex2 = (p.type === 'house' && S.houses.includes(p.label)) ? '#8dff7a' : (D.POI_COL[p.type] || '#fff'), c = hex(hex2), z = 15 + Math.sin(tick / 12 + p.x) * 1.2, ry = tick / 20 + p.x;
      cyl(dyn, p.x, p.y, z - 3.2, 0.1, 2.6, 3.2, 4, c, 2, 1, ry); cyl(dyn, p.x, p.y, z, 2.6, 0.1, 3.2, 4, shade(c, 0.8), 2, 1, ry);
      cyl(trn, p.x, p.y, 0.1, 2.0, 2.0, z - 3.5, 8, c, 4, 0.18); gb.disc(p.x, p.y, 9, [c[0], c[1], c[2], 0.55]);
      poiDraw.push({ p, hex2, z });
    }
    const beam = (x, y, col) => { const c = hex(col), pul = 0.3 + Math.sin(tick / 6) * 0.08; cyl(trn, x, y, 0, 3.4, 3.4, 140, 10, c, 4, pul); gb.disc(x, y, 13 + Math.sin(tick / 6) * 1.5, [c[0], c[1], c[2], 0.8]); };
    if (S.mission) beam(S.mission.tx, S.mission.ty, '#ffd23f');
    if (S.waypoint) beam(S.waypoint.x, S.waypoint.y, '#00e5ff');
    if (S.quest) beam(S.quest.tx, S.quest.ty, '#ff4fa0');
    // ночные огни: фонари, мигалки, окна
    if (night > 0.15) for (const l of W_.lights) { if (!vis(l.x, l.y, 230 * 230)) continue; const c = hex(l.c); gb.disc(l.x, l.y, Math.min(34, l.r * 0.55), [c[0], c[1], c[2], 0.5 * night]); gb.glow(l.x, l.y, 20, 5.5, [c[0], c[1], c[2], 0.65 * night]); }
    if (night > 0.2 && !veh) gb.disc(me.x, me.y, 17, [1, 0.94, 0.75, 0.16 * night]);
    for (const c of S.cops) if (vis(c.x, c.y, 220 * 220)) gb.glow(c.x, c.y, 7, 9, (tick >> 2) % 2 ? [1, 0.15, 0.25, 0.65] : [0.2, 0.45, 1, 0.65]);
    // дождь
    let nl = 0;
    if (S.weather === 'rain') { for (let i = 0; i < 260; i++) { const sx = (i * 73.13 + tick * 0.0) % 90 - 45, sy = (i * 41.7) % 90 - 45, fall = ((i * 19.3 + tick * 7.5) % 70), x = eye[0] + sx * Math.cos(A) - sy * Math.sin(A), y = eye[1] + sx * Math.sin(A) + sy * Math.cos(A), z = 62 - fall, o = nl * 11 * 2; for (let k = 0; k < 2; k++) { const q = o + k * 11, zz = z + k * 3.2; lines[q] = x + k * 0.5; lines[q + 1] = zz; lines[q + 2] = y; lines[q + 3] = 0; lines[q + 4] = 1; lines[q + 5] = 0; lines[q + 6] = 0.7; lines[q + 7] = 0.78; lines[q + 8] = 0.95; lines[q + 9] = 4; lines[q + 10] = 0.38; } nl++; } }
    gl.useProgram(P.lit.p); gl.disable(gl.BLEND);
    uploadDyn(dynBuf, dyn); bindLit(); gl.drawArrays(gl.TRIANGLES, 0, dyn.n);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    uploadDyn(trnBuf, trn); bindLit(); gl.drawArrays(gl.TRIANGLES, 0, trn.n);
    if (nl) { gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf); gl.bufferData(gl.ARRAY_BUFFER, lines.subarray(0, nl * 22), gl.STREAM_DRAW); bindLit(); gl.drawArrays(gl.LINES, 0, nl * 2); }
    // свет (аддитивно)
    gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.glow.p); gl.uniformMatrix4fv(P.glow.u.uVP, false, VP);
    gl.bindBuffer(gl.ARRAY_BUFFER, glowBuf); gl.bufferData(gl.ARRAY_BUFFER, gb.a.subarray(0, gb.n * 9), gl.STREAM_DRAW);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); gl.disableVertexAttribArray(3);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 36, 12); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 36, 20); gl.drawArrays(gl.TRIANGLES, 0, gb.n);
    gl.depthMask(true); gl.disable(gl.BLEND);

    // ---- в 2D-канвас игры ----
    ctx.imageSmoothingEnabled = true; ctx.drawImage(glcv, 0, 0, W, H); ctx.imageSmoothingEnabled = false;
    // значки POI поверх 3D
    ctx.save(); const sc0 = H / 144; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const o of poiDraw) { const q = project(o.p.x, o.p.y, o.z + 7); if (!q || q.d > 170 || q.d < 14) continue; const r = Math.max(4 * sc0, 10 * cam.H / 144 * 8 / q.d * 1.0); ctx.globalAlpha = q.d < 40 ? 0.55 : 1; ctx.fillStyle = 'rgba(10,8,30,.88)'; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.fill(); ctx.strokeStyle = o.hex2; ctx.lineWidth = Math.max(1, r * 0.16); ctx.stroke(); ctx.fillStyle = o.hex2; ctx.font = 'bold ' + Math.round(r * 1.25) + 'px monospace'; ctx.fillText(D.POI_SYM[o.p.type] || '?', q.x, q.y + r * 0.06); }
    ctx.restore();
    // оверлей: прицел, руль, оружие, эффекты (логические координаты 160×144)
    ctx.save(); ctx.scale(sc0, sc0); const Wl = W / sc0;
    if (first) City3D.overlay(ctx, Wl, 144, S, cam.hz / sc0);
    else { const cxh = Math.round(Wl / 2), cyh = Math.round(H / 2 / sc0 - 4); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(cxh - 3, cyh, 2, 1); ctx.fillRect(cxh + 2, cyh, 2, 1); ctx.fillRect(cxh, cyh - 3, 1, 2); ctx.fillRect(cxh, cyh + 2, 1, 2); }
    if (S.boost) { ctx.strokeStyle = 'rgba(180,240,255,.5)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < 14; i++) { const ax = (i * 37 + tick * 11) % Wl, ay = (i * 53) % 144, Lg = 10 + (i % 4) * 5, dxs = (ax - Wl / 2) / Wl, dys = (ay - 72) / 144; ctx.moveTo(ax, ay); ctx.lineTo(ax + dxs * Lg, ay + dys * Lg); } ctx.stroke(); }
    if (S.hurt > 0) { ctx.fillStyle = 'rgba(255,40,60,' + (S.hurt / 40) + ')'; ctx.fillRect(0, 0, Wl, 144); }
    ctx.restore();
  }
  const reset = () => { camInit = false; };
  const lightPass = () => { /* свет считается в самой сцене */ };
  return { ok, render, project, lightPass, reset, get cam() { return cam; }, get isGL() { return true; } };
})();
