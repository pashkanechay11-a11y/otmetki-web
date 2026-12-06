/* Синхронизация пары через Firebase (REST) со сквозным шифрованием AES-GCM.
   Ключ есть только в коде пары и на телефонах: в базу уходит шифртекст. */
const Sync = (() => {
  const API_KEY = 'AIzaSyBqoCzTJVWpKXrefedhsu07br4OK80fPhE', PROJECT = 'ourdays-71d52';
  const DB = `projects/${PROJECT}/databases/(default)/documents`;
  const FS = 'https://firestore.googleapis.com/v1/' + DB;
  const LS = 'nm-sync-v1', ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const available = !!(window.crypto && crypto.subtle);
  let store = { session: null, pair: null, snap: {}, tm: {}, last: '', ok: 0, err: '' };
  try { Object.assign(store, JSON.parse(localStorage.getItem(LS)) || {}); } catch (e) { /* пусто */ }
  const persist = () => { try { localStorage.setItem(LS, JSON.stringify(store)); } catch (e) { /* пусто */ } };
  let hooks = { skip: () => false, items: () => ({}), apply() {}, changed() {}, status() {}, beforeJoin() {} };
  let tok = null, exp = 0, cKey = null, busy = false, again = false, debounce = null, syncing = false;

  const hash = v => { let h = 2166136261; for (let i = 0; i < v.length; i++) { h ^= v.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36) + '.' + v.length; };
  const b64 = u => btoa(String.fromCharCode(...u));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const b32 = u => { let bits = '', out = ''; u.forEach(x => bits += x.toString(2).padStart(8, '0'));
    for (let i = 0; i < bits.length; i += 5) out += ALPHA[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]; return out; };
  const unb32 = s => { let bits = ''; for (const c of s) bits += ALPHA.indexOf(c).toString(2).padStart(5, '0');
    return Uint8Array.from({ length: Math.floor(bits.length / 8) }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8), 2)); };

  const ERR = {
    EMAIL_EXISTS: 'Эта почта уже зарегистрирована. Нажмите «Войти».', INVALID_LOGIN_CREDENTIALS: 'Неверная почта или пароль.',
    INVALID_PASSWORD: 'Неверная почта или пароль.', EMAIL_NOT_FOUND: 'Такой почты нет.', INVALID_EMAIL: 'Некорректная почта.',
    MISSING_PASSWORD: 'Введите пароль.', TOO_MANY_ATTEMPTS_TRY_LATER: 'Слишком много попыток, подождите.', OPERATION_NOT_ALLOWED: 'Вход по почте не включён в Firebase.',
    USER_DISABLED: 'Аккаунт отключён.', TOKEN_EXPIRED: 'Нужно войти заново.', INVALID_REFRESH_TOKEN: 'Нужно войти заново.', USER_NOT_FOUND: 'Нужно войти заново.'
  };
  function ruErr(e) {
    const m = String(e && e.message || e);
    if (e && e.name === 'AbortError' || /Failed to fetch|NetworkError|Load failed|network/i.test(m)) return 'Нет связи с сервером. Проверьте интернет или включите VPN.';
    if (m.startsWith('WEAK_PASSWORD')) return 'Пароль слишком простой: нужно минимум 6 символов.';
    if (ERR[m]) return ERR[m];
    if (e && e.status === 403) return 'Нет доступа. Проверьте, что правила базы Firebase вставлены.';
    if (e && e.status === 404) return 'Пара не найдена. Проверьте код.';
    return m;
  }
  const E = (msg, status) => Object.assign(new Error(msg), { status });

  async function api(method, url, body, auth, ctype) {
    const h = {}; let b;
    if (auth) h.Authorization = 'Bearer ' + await token();
    if (body !== undefined && body !== null) {
      if (typeof body === 'string') { b = body; h['Content-Type'] = ctype || 'text/plain'; }
      else { b = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
    }
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(url, { method, headers: h, body: b, signal: ctl.signal });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw E((j.error && (j.error.message || j.error.status)) || 'HTTP ' + r.status, r.status);
      return j;
    } finally { clearTimeout(timer); }
  }
  async function token() {
    if (tok && Date.now() < exp - 60000) return tok;
    const s = store.session; if (!s) throw E('TOKEN_EXPIRED');
    try {
      const r = await api('POST', `https://securetoken.googleapis.com/v1/token?key=${API_KEY}`,
        'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s.refresh), false, 'application/x-www-form-urlencoded');
      tok = r.id_token; exp = Date.now() + Number(r.expires_in) * 1000; s.refresh = r.refresh_token; persist(); return tok;
    } catch (e) { if (e.status === 400) { store.session = null; persist(); } throw e; }
  }
  async function login(path, email, password) {
    const r = await api('POST', `https://identitytoolkit.googleapis.com/v1/accounts:${path}?key=${API_KEY}`, { email, password, returnSecureToken: true });
    tok = r.idToken; exp = Date.now() + Number(r.expiresIn) * 1000;
    store.session = { uid: r.localId, email: r.email, refresh: r.refreshToken }; persist(); notify();
  }

  async function setKey(raw) { cKey = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); }
  async function key() { if (!cKey && store.pair) await setKey(unb64(store.pair.key)); return cKey; }
  async function enc(id, val) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), new TextEncoder().encode(JSON.stringify({ i: id, v: val }))));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return b64(out);
  }
  async function dec(id, s) {
    const u = unb64(s);
    const o = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, await key(), u.slice(12))));
    if (o.i !== id) throw E('подмена записи'); return o.v;
  }
  const code = () => store.pair ? (store.pair.id + b32(unb64(store.pair.key))).match(/.{1,4}/g).join('-') : '';
  const members = d => ((d.fields && d.fields.members && d.fields.members.arrayValue.values) || []).map(v => v.stringValue);
  const arr = ms => ({ fields: { members: { arrayValue: { values: ms.map(stringValue => ({ stringValue })) } } } });

  async function createPair() {
    const uid = store.session.uid;
    const r = crypto.getRandomValues(new Uint8Array(12)), raw = crypto.getRandomValues(new Uint8Array(16));
    const pid = Array.from(r, x => ALPHA[x % 32]).join('');
    await api('POST', `${FS}/pairs?documentId=${pid}`, arr([uid]), true);
    store.pair = { id: pid, key: b64(raw) }; store.snap = {}; store.tm = {}; store.last = ''; cKey = null; persist();
    await setKey(raw); notify(); await cycle(); return code();
  }
  async function joinPair(text) {
    const s = String(text).toUpperCase().replace(/[^A-Z2-7]/g, '');
    if (s.length < 36) throw E('Код слишком короткий. Скопируйте его целиком.');
    const pid = s.slice(0, 12), raw = unb32(s.slice(12, 38)).slice(0, 16), uid = store.session.uid;
    const d = await api('GET', `${FS}/pairs/${pid}`, null, true), ms = members(d);
    const joined = ms.includes(uid);
    if (!joined && ms.length >= 2) throw E('В этой паре уже двое.');
    await setKey(raw);
    if (!joined) await api('PATCH', `${FS}/pairs/${pid}?updateMask.fieldPaths=members`, arr([...ms, uid]), true);
    // проверяем ключ на любой записи пары; если код неверный, уходим из пары обратно
    const probe = await api('POST', `${FS}/pairs/${pid}:runQuery`, { structuredQuery: { from: [{ collectionId: 'items' }], limit: 1 } }, true).catch(() => []);
    const first = probe.find(x => x.document);
    if (first) {
      try { await dec(first.document.name.split('/').pop(), first.document.fields.ct.stringValue); }
      catch (e) {
        cKey = null;
        if (!joined) await api('PATCH', `${FS}/pairs/${pid}?updateMask.fieldPaths=members`, arr(ms), true).catch(() => {});
        throw E('Неверный код пары.');
      }
    }
    store.pair = { id: pid, key: b64(raw) }; store.snap = {}; store.tm = {}; store.last = ''; persist();
    hooks.beforeJoin(); notify(); await cycle(true);
  }

  async function push() {
    const cur = hooks.items(), ids = new Set([...Object.keys(cur), ...Object.keys(store.snap)]), writes = [], sent = [];
    for (const id of ids) {
      const c = id in cur ? cur[id] : null, s = id in store.snap ? store.snap[id] : null;
      if ((c === null ? null : hash(c)) === s) continue;
      writes.push({ update: { name: `${DB}/pairs/${store.pair.id}/items/${id}`, fields: { ct: { stringValue: await enc(id, c) }, t: { integerValue: String(Date.now()) } } },
        updateTransforms: [{ fieldPath: 'st', setToServerValue: 'REQUEST_TIME' }] });
      sent.push([id, c]);
    }
    for (let i = 0; i < writes.length; i += 400) await api('POST', `${FS}:commit`, { writes: writes.slice(i, i + 400) }, true);
    sent.forEach(([id, c]) => { if (c === null) delete store.snap[id]; else store.snap[id] = hash(c); });
    if (sent.length) persist();
  }
  async function pull() {
    let changed = false, bad = 0;
    for (;;) {
      const q = { from: [{ collectionId: 'items' }], orderBy: [{ field: { fieldPath: 'st' }, direction: 'ASCENDING' }], limit: 300 };
      if (store.last) q.where = { fieldFilter: { field: { fieldPath: 'st' }, op: 'GREATER_THAN_OR_EQUAL', value: { timestampValue: store.last } } };
      const docs = (await api('POST', `${FS}/pairs/${store.pair.id}:runQuery`, { structuredQuery: q }, true)).filter(r => r.document).map(r => r.document);
      const cur = hooks.items();
      for (const d of docs) {
        const id = d.name.split('/').pop(), st = d.fields.st.timestampValue;
        if (Date.parse(st) >= Date.parse(store.last || 0)) store.last = st;
        if (store.tm[id] === st || hooks.skip(id)) continue;
        if (id in store.snap && (id in cur ? hash(cur[id]) : null) !== store.snap[id]) continue;   // свежая правка на этом телефоне важнее
        let val; try { val = await dec(id, d.fields.ct.stringValue); } catch (e) { bad++; continue; }
        const vh = val === null ? null : hash(val);
        if (vh !== (id in store.snap ? store.snap[id] : null)) { hooks.apply(id, val); changed = true; }
        if (val === null) delete store.snap[id]; else store.snap[id] = vh;
        store.tm[id] = st;
      }
      persist();
      if (docs.length < 300) break;
    }
    if (changed) hooks.changed();
    if (bad) throw E(`Не удалось расшифровать записей: ${bad}. Проверьте код пары.`);
  }
  async function cycle(joining) {
    if (!store.session || !store.pair || !available) return;
    if (busy) { again = true; return; }
    busy = true; syncing = true; notify();
    try {
      if (!joining) await push();
      await pull();
      if (joining) await push();
      store.ok = Date.now(); store.err = '';
    } catch (e) { store.err = ruErr(e); if (joining) { busy = false; syncing = false; persist(); notify(); throw e; } }
    busy = false; syncing = false; persist(); notify();
    if (again) { again = false; cycle(); }
  }
  function notify() { try { hooks.status(); } catch (e) { /* пусто */ } }
  function touch() { if (!store.pair) return; clearTimeout(debounce); debounce = setTimeout(() => cycle(), 1500); }

  const hhmm = ms => new Date(ms).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const statusText = () => !store.session ? 'Не подключено' : !store.pair ? 'Вход выполнен, пары нет'
    : syncing ? 'Синхронизация…' : store.err ? 'Ошибка: ' + store.err : store.ok ? 'Синхронизировано в ' + hhmm(store.ok) : 'Подключено';

  setInterval(() => { if (!document.hidden) cycle(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) cycle(); });
  window.addEventListener('online', () => cycle());

  return {
    available, ruErr, statusText, touch, cycle,
    init(h) { Object.assign(hooks, h); setTimeout(() => cycle(), 500); },
    info: () => ({ uid: store.session && store.session.uid, email: store.session && store.session.email, paired: !!store.pair, code: code(), error: store.err }),
    signUp: (e, p) => login('signUp', e, p), signIn: (e, p) => login('signInWithPassword', e, p),
    resetPassword: email => api('POST', `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${API_KEY}`, { requestType: 'PASSWORD_RESET', email }),
    signOut() { store = { session: null, pair: null, snap: {}, tm: {}, last: '', ok: 0, err: '' }; tok = cKey = null; persist(); notify(); },
    leavePair() { store.pair = null; store.snap = {}; store.tm = {}; store.last = ''; store.err = ''; cKey = null; persist(); notify(); },
    createPair, joinPair
  };
})();
