/* Блокировка приложения: код из 4 цифр + вход по отпечатку или лицу (на Android).
   Код хранится отдельно от данных пары (не синхронизируется и не попадает в резервную копию).
   Это защита от случайного взгляда, а не от специалиста с доступом к файлам телефона. */
const Lock = (() => {
  const KEY = 'nashi-lock-v1', FAIL = 'nashi-lock-fail', DELAYS = [0, 30, 300];
  const root = document.documentElement;
  let cfg = null, input = '', handler = null, hiddenAt = 0, mode = 'enter', bioEnabling = false, pendingForgot = false;
  try { cfg = JSON.parse(localStorage.getItem(KEY)); } catch (e) { cfg = null; }
  if (!cfg || typeof cfg.hash !== 'string' || typeof cfg.salt !== 'string') cfg = null;
  if (cfg && !DELAYS.includes(cfg.delay)) cfg.delay = 30;

  const A = () => window.Android || {};
  const hasBio = () => !!(A().hasBiometric && A().authenticate && A().hasBiometric());
  const hasDeviceLock = () => !!(A().deviceUnlock && A().hasDeviceLock && A().hasDeviceLock());
  const save = () => { try { cfg ? localStorage.setItem(KEY, JSON.stringify(cfg)) : localStorage.removeItem(KEY); } catch (e) { /* пусто */ } secure(); };
  const secure = () => { if (A().setSecure) A().setSecure(!!cfg); };   // скрывает окно в списке приложений и на скриншотах
  const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

  async function hash(pin, salt) {
    const enc = new TextEncoder();
    if (window.crypto && crypto.subtle) {
      const k = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
      const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 60000, hash: 'SHA-256' }, k, 256);
      return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 5381; for (const ch of salt + pin) h = (h * 33 + ch.charCodeAt(0)) >>> 0;   // запасной вариант без crypto.subtle
    return 'w' + h.toString(16);
  }

  // ---- подсчёт неверных попыток ----
  const fails = () => { try { return JSON.parse(localStorage.getItem(FAIL)) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } };
  const setFails = f => { try { localStorage.setItem(FAIL, JSON.stringify(f)); } catch (e) { /* пусто */ } };
  const waitSec = () => Math.max(0, Math.ceil((fails().until - Date.now()) / 1000));

  // ---- клавиатура ----
  const dots = () => document.querySelectorAll('.pindots').forEach(el => [...el.children].forEach((d, i) => d.classList.toggle('on', i < input.length)));
  // клавиатура работает только на экране блокировки или в открытом окне с цифрами
  const usable = () => isLocked() ? mode === 'enter' : !!document.querySelector('#sheet:not([hidden]) .pinpad');
  function press(k) {
    if (!handler || !usable()) return;
    if (k === 'del') input = input.slice(0, -1); else if (input.length < 4) input += k;
    dots();
    if (input.length === 4) { const pin = input; setTimeout(() => { input = ''; dots(); handler && handler(pin); }, 110); }
  }
  const pad = bio => `<div class="pindots"><i></i><i></i><i></i><i></i></div>
    <div class="pinpad">${'123456789'.split('').map(n => `<button type="button" data-k="${n}">${n}</button>`).join('')}
      ${bio ? '<button type="button" data-lockbio aria-label="Отпечаток или лицо">🖐️</button>' : '<span></span>'}
      <button type="button" data-k="0">0</button><button type="button" data-k="del" aria-label="Стереть">⌫</button></div>`;

  // ---- экран блокировки ----
  const box = () => document.getElementById('lock');
  function paintLock(msg) {
    mode = 'enter';
    box().innerHTML = `<div class="lockbox"><div class="lockico">🔒</div><h2>Наши моменты</h2>
      <p class="muted" id="lockMsg">${msg || 'Введите код'}</p>${pad(cfg && cfg.bio && hasBio())}
      <button type="button" class="linkbtn" data-lockforgot>Забыли код?</button></div>`;
    dots();
  }
  function isLocked() { return root.classList.contains('locked'); }
  function show() {
    if (!cfg) return;
    root.classList.add('locked'); input = '';
    handler = verify; paintLock(); lockout();
    if (cfg.bio && hasBio() && !waitSec()) setTimeout(tryBio, 250);
  }
  function unlock() {
    root.classList.remove('locked'); handler = null; input = ''; hiddenAt = 0;
    setFails({ n: 0, until: 0 });
  }
  function lockout() {
    const m = document.getElementById('lockMsg');
    if (!m || mode !== 'enter') return;
    const s = waitSec();
    if (s > 0) { m.dataset.wait = 1; m.textContent = 'Слишком много попыток. Подождите ' + s + ' с'; setTimeout(lockout, 500); }
    else if (m.dataset.wait) { delete m.dataset.wait; m.textContent = 'Введите код'; }
  }
  async function verify(pin) {
    if (!cfg) return unlock();
    if (waitSec() > 0) return lockout();
    let ok = false;
    try { ok = (await hash(pin, cfg.salt)) === cfg.hash; } catch (e) { ok = false; }
    if (ok) return unlock();
    const f = fails(); f.n++;
    if (f.n % 5 === 0) f.until = Date.now() + (f.n >= 15 ? 600 : f.n >= 10 ? 120 : 30) * 1000;
    setFails(f);
    const b = document.querySelector('#lock .lockbox'), m = document.getElementById('lockMsg');
    if (b) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
    if (m) m.textContent = 'Неверный код';
    if (f.until > Date.now()) lockout();
  }
  function tryBio() { if (isLocked() && cfg && cfg.bio && hasBio()) A().authenticate(); }

  // ---- сброс, если забыли код ----
  function forgot() {
    mode = 'forgot'; handler = null;
    box().innerHTML = `<div class="lockbox"><div class="lockico">🔑</div><h2>Забыли код?</h2>
      <p class="muted" style="margin-bottom:14px">Код можно отключить, подтвердив, что телефон ваш. Если и это не получается, остаётся стереть данные на этом устройстве: если вы вошли в аккаунт пары, они вернутся из облака после входа.</p>
      ${hasDeviceLock() ? '<button type="button" class="btn primary wide" data-lockdev>Подтвердить блокировкой телефона</button>' : ''}
      <button type="button" class="btn wide" data-lockwipe>Стереть данные на этом устройстве</button>
      <button type="button" class="btn wide" data-lockback>Назад</button></div>`;
  }
  function wipe(btn) {
    if (!btn.dataset.sure) { btn.dataset.sure = 1; btn.textContent = 'Точно стереть? Нажмите ещё раз'; return; }
    try { localStorage.clear(); indexedDB.deleteDatabase('nm-img'); } catch (e) { /* пусто */ }
    cfg = null; secure(); location.reload();
  }
  window.onDeviceUnlock = ok => {
    if (!ok) { if (isLocked()) { pendingForgot = false; forgot(); } return; }
    if (pendingForgot && isLocked()) { cfg = null; save(); unlock(); toast('Код отключён. Задайте новый в настройках'); }
    pendingForgot = false;
  };
  window.onBiometric = ok => {
    if (bioEnabling) {
      bioEnabling = false;
      if (ok && cfg) { cfg.bio = true; save(); render(); toast('Вход по отпечатку включён'); }
      else toast('Не получилось. Проверьте, что отпечаток или лицо настроены в телефоне');
      return;
    }
    if (ok && isLocked()) unlock();
  };

  // ---- события ----
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-k],[data-lockbio],[data-lockforgot],[data-lockdev],[data-lockwipe],[data-lockback]');
    if (!t) return;
    if (t.dataset.k) return press(t.dataset.k);
    if (t.hasAttribute('data-lockbio')) return tryBio();
    if (t.hasAttribute('data-lockforgot')) return forgot();
    if (t.hasAttribute('data-lockdev')) { pendingForgot = true; return A().deviceUnlock(); }
    if (t.hasAttribute('data-lockwipe')) return wipe(t);
    if (t.hasAttribute('data-lockback')) { handler = verify; paintLock(); lockout(); }
  });
  document.addEventListener('keydown', e => {
    if (!handler || !usable()) return;
    if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del');
  });
  document.addEventListener('visibilitychange', () => {
    if (!cfg) return;
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt >= cfg.delay * 1000 && !isLocked()) show();
  });

  // ---- включение и настройки (окна приложения) ----
  function ask(title, hint, onPin) {
    openSheet(`<h2>${title}</h2><p class="muted" style="margin-bottom:6px">${hint}</p>${pad(false)}<button class="btn wide" data-act="close">Отмена</button>`);
    input = ''; handler = pin => { onPin(pin); };
    dots();
  }
  function setup(change) {
    ask(change ? 'Новый код' : 'Придумайте код', 'Четыре цифры', first => {
      ask('Повторите код', 'Ещё раз те же четыре цифры', async second => {
        if (second !== first) { toast('Коды не совпали, попробуйте ещё раз'); return setup(change); }
        const salt = rnd();
        cfg = { salt, hash: await hash(first, salt), bio: cfg ? cfg.bio : false, delay: cfg ? cfg.delay : 30 };
        save(); handler = null; closeSheet(); render();
        toast(change ? 'Код изменён' : 'Код включён');
      });
    });
  }
  const api = {
    enabled: () => !!cfg,
    show,
    setup: () => setup(false), change: () => setup(true),
    off: btn => {
      if (!btn.dataset.sure) { btn.dataset.sure = 1; btn.textContent = 'Точно отключить? Нажмите ещё раз'; return; }
      cfg = null; save(); render(); toast('Код отключён');
    },
    bio: () => {
      if (!cfg) return;
      if (cfg.bio) { cfg.bio = false; save(); render(); return; }
      bioEnabling = true; A().authenticate();
    },
    delay: ms => { if (cfg && DELAYS.includes(ms)) { cfg.delay = ms; save(); render(); } },
    card: () => {
      const names = { 0: 'Сразу', 30: '30 сек', 300: '5 мин' };
      if (!cfg) return `<div class="glass card"><h2>🔒 Защита</h2>
        <p class="muted">Закройте приложение кодом из 4 цифр${hasBio() ? ' или отпечатком' : ''}. Окно приложения тогда не будет видно в списке недавних и на скриншотах.</p>
        <button class="btn primary wide" data-act="lockSetup">Включить код</button></div>`;
      return `<div class="glass card"><h2>🔒 Защита</h2>
        <p class="muted" style="margin-bottom:10px">Код включён. Блокировать после ухода из приложения:</p>
        <div class="seg three">${DELAYS.map(d => `<button class="btn ${cfg.delay === d ? 'primary' : ''}" data-act="lockDelay" data-value="${d}">${names[d]}</button>`).join('')}</div>
        ${hasBio() ? `<button class="btn wide ${cfg.bio ? 'on' : ''}" data-act="lockBio">${cfg.bio ? '✓ Вход по отпечатку или лицу' : 'Включить вход по отпечатку или лицу'}</button>` : ''}
        <button class="btn wide" data-act="lockChange">Сменить код</button>
        <button class="btn wide" data-act="lockOff">Отключить код</button></div>`;
    }
  };
  secure();
  if (cfg) {
    // экран закрыт уже с первого кадра (см. скрипт в <head>), здесь он наполняется
    document.addEventListener('DOMContentLoaded', show);
    if (document.readyState !== 'loading') show();
  }
  return api;
})();
