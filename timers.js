/* Таймеры с фоновой работой, звуковым сигналом и нативными уведомлениями Android. */
const Timers = (() => {
  const KEY = 'nm-timers-v1';
  const PRESETS = [
    { ico: '🍳', label: 'Еда на плите', ms: 15 * 60000 },
    { ico: '🫖', label: 'Чай / кофе', ms: 5 * 60000 },
    { ico: '🍝', label: 'Макароны', ms: 10 * 60000 },
    { ico: '🥧', label: 'Духовка', ms: 30 * 60000 },
    { ico: '🧺', label: 'Стирка', ms: 60 * 60000 },
    { ico: '😴', label: 'Перерыв', ms: 20 * 60000 }
  ];
  let list = [];
  let mounted = null, tickId = 0, alarmId = 0, audio = null, activeOscs = [];
  let draft = { label: '', h: 0, m: 15, s: 0 };
  const hasNative = () => !!(window.Android && typeof Android.setTimers === 'function');

  function load() {
    let raw = null;
    if (window.Android && typeof Android.getTimers === 'function') {
      try { const nr = Android.getTimers(); if (nr && nr !== '[]') raw = nr; } catch (e) { /* ок */ }
    }
    if (!raw) {
      try { raw = localStorage.getItem(KEY) || '[]'; } catch (e) { raw = '[]'; }
    }
    try { list = JSON.parse(raw); if (!Array.isArray(list)) list = []; } catch (e) { list = []; }
    const now = Date.now();
    let changed = false;
    for (const t of list) {
      if (t.running && t.end <= now) {
        const elapsed = now - t.end;
        t.running = false; t.remMs = 0; t.end = 0;
        if (elapsed < 90000) t.ringing = true;
        changed = true;
      }
    }
    if (changed) save(false);
  }
  function save(doSync) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* ок */ }
    if (doSync !== false) syncNative();
  }
  function syncNative() {
    if (hasNative()) {
      try { Android.setTimers(JSON.stringify(list)); } catch (e) { /* ок */ }
    }
  }
  function fromNative(json) {
    try {
      const arr = JSON.parse(json);
      if (!Array.isArray(arr)) return;
      list = arr;
      try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* ок */ }
      if (!list.some(t => t.ringing)) stopAlarm(false);
      render();
      updateBadges();
    } catch (e) { /* ок */ }
  }
  function askNotify() {
    if (window.Android && typeof Android.requestNotifications === 'function') {
      try { Android.requestNotifications(); } catch (e) { /* ок */ }
    } else if ('Notification' in window && Notification.permission === 'default') {
      try { Notification.requestPermission().catch(() => {}); } catch (e) { /* ок */ }
    }
  }
  function esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function fmt(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const p = n => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
  }
  function rem(t) { return t.running ? Math.max(0, t.end - Date.now()) : Math.max(0, t.remMs || 0); }

  // ---- звуковой сигнал (Web Audio API для веба + управление нативным звуком Android) ----
  function beepPulse() {
    if (hasNative()) return; // на Android звучит системный Ringtone из Timers.java (чтобы не было двойного звука)
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const now = audio.currentTime;
      for (let i = 0; i < 3; i++) {
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(i === 2 ? 1175 : 880, now + i * 0.16);
        g.gain.setValueAtTime(0.001, now + i * 0.16);
        g.gain.exponentialRampToValueAtTime(0.24, now + i * 0.16 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.14);
        o.connect(g); g.connect(audio.destination);
        o.start(now + i * 0.16); o.stop(now + i * 0.16 + 0.15);
        activeOscs.push(o);
        o.onended = () => { activeOscs = activeOscs.filter(x => x !== o); };
      }
    } catch (e) { /* ок */ }
    if (navigator.vibrate) try { navigator.vibrate([300, 150, 300]); } catch (e) { /* ок */ }
  }
  function startAlarm() {
    if (hasNative() || alarmId) return;
    beepPulse();
    alarmId = setInterval(() => {
      if (!list.some(t => t.ringing)) { stopAlarm(true); return; }
      beepPulse();
    }, 1300);
  }
  function stopAlarm(stopNative) {
    if (alarmId) { clearInterval(alarmId); alarmId = 0; }
    activeOscs.forEach(o => { try { o.stop(); o.disconnect(); } catch (e) { /* ок */ } });
    activeOscs = [];
    if (navigator.vibrate) try { navigator.vibrate(0); } catch (e) { /* ок */ }
    if (stopNative !== false && window.Android && typeof Android.stopTimerAlarm === 'function') {
      try { Android.stopTimerAlarm(); } catch (e) { /* ок */ }
    }
  }
  function webNotify(label) {
    if (window.Android) return; // на Android уведомление уже даёт AlarmReceiver
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification('⏰ ' + label, { body: 'Время вышло!', tag: 'timer-' + label }); } catch (e) { /* ок */ }
    }
  }

  // ---- операции с таймерами ----
  function add(label, ms) {
    ms = Math.max(1000, Math.round(ms));
    label = (label || '').trim() || 'Таймер';
    askNotify();
    const id = 't_' + Date.now() + '_' + Math.floor(Math.random() * 999);
    list.unshift({ id, label, totalMs: ms, end: Date.now() + ms, remMs: ms, running: true, ringing: false });
    save(true);
    render();
    updateBadges();
  }
  function toggle(id) {
    const t = list.find(x => x.id === id); if (!t) return;
    if (t.ringing) { dismiss(id); return; }
    if (t.running) {
      t.remMs = rem(t); t.running = false; t.end = 0;
    } else {
      const r = t.remMs > 0 ? t.remMs : t.totalMs;
      t.remMs = r; t.end = Date.now() + r; t.running = true; t.ringing = false;
      askNotify();
    }
    save(true); render(); updateBadges();
  }
  function plusMin(id) {
    const t = list.find(x => x.id === id); if (!t) return;
    const wasRinging = t.ringing;
    t.ringing = false;
    if (wasRinging) {
      t.running = true; t.remMs = 60000; t.totalMs = 60000; t.end = Date.now() + 60000;
    } else if (t.running) { t.end += 60000; t.totalMs += 60000; }
    else { t.remMs += 60000; t.totalMs += 60000; }
    if (!list.some(x => x.ringing)) stopAlarm(true);
    save(true); render(); updateBadges();
  }
  function resetOne(id) {
    const t = list.find(x => x.id === id); if (!t) return;
    t.running = false; t.ringing = false; t.remMs = t.totalMs; t.end = 0;
    if (!list.some(x => x.ringing)) stopAlarm();
    save(true); render(); updateBadges();
  }
  function dismiss(id) {
    const t = list.find(x => x.id === id); if (!t) return;
    t.ringing = false; t.running = false; t.remMs = t.totalMs; t.end = 0;
    if (!list.some(x => x.ringing)) stopAlarm();
    save(true); render(); updateBadges();
  }
  function dismissAll() {
    list.forEach(t => { if (t.ringing) { t.ringing = false; t.remMs = t.totalMs; } });
    stopAlarm(); save(true); render(); updateBadges();
  }
  function remove(id) {
    list = list.filter(x => x.id !== id);
    if (!list.some(x => x.ringing)) stopAlarm();
    save(true); render(); updateBadges();
  }

  // ---- тик раз в 250мс ----
  function onTick() {
    const now = Date.now();
    let fired = false;
    for (const t of list) {
      if (t.running && t.end <= now) {
        t.running = false; t.remMs = 0; t.end = 0; t.ringing = true;
        fired = true;
        webNotify(t.label);
      }
    }
    if (fired) { save(false); startAlarm(); if (mounted) render(); }
    else if (mounted) {
      // плавное обновление цифр и прогресс-баров без перерисовки инпутов
      for (const t of list) {
        const el = mounted.querySelector(`[data-tid="${t.id}"]`);
        if (!el) continue;
        const r = rem(t);
        const clk = el.querySelector('.tm-time'); if (clk) clk.textContent = fmt(r);
        const bar = el.querySelector('.tm-bar i'); if (bar) bar.style.width = (t.totalMs ? Math.min(100, Math.round((1 - r / t.totalMs) * 100)) : 100) + '%';
      }
    }
    updateBadges();
  }

  function summaryText() {
    const ring = list.find(t => t.ringing);
    if (ring) return '🔔 Время вышло: ' + ring.label + '!';
    const act = list.filter(t => t.running).sort((a, b) => a.end - b.end);
    if (act.length === 1) return act[0].label + ' · ' + fmt(rem(act[0]));
    if (act.length > 1) return `${act[0].label} · ${fmt(rem(act[0]))} (и ещё ${act.length - 1})`;
    return 'Еда на плите, стирка, отдых…';
  }
  function updateBadges() {
    const txt = summaryText();
    document.querySelectorAll('.tm-summary').forEach(el => { el.textContent = txt; });
    const ring = list.find(t => t.ringing);
    let bar = document.getElementById('tmRingBanner');
    if (ring) {
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'tmRingBanner';
        bar.className = 'tm-fullscreen';
        document.body.appendChild(bar);
      }
      bar.innerHTML = `<div class="tm-fs-card glass">
        <div class="tm-fs-ico">⏰</div>
        <h2>${esc(ring.label)}</h2>
        <p class="tm-fs-sub">00:00 · Время вышло!</p>
        <button class="btn primary wide tm-fs-btn" data-act="tmDismissAll">🔕 Выключить сигнал</button>
        <button class="btn wide" data-act="tmPlus" data-id="${ring.id}">+1 минута</button>
      </div>`;
    } else if (bar) {
      bar.remove();
    }
  }

  // ---- экран таймеров ----
  function render() {
    if (!mounted) return;
    const cards = list.map(t => {
      const r = rem(t), pct = t.totalMs ? Math.min(100, Math.round((1 - r / t.totalMs) * 100)) : 100;
      return `<div class="glass card tm-card ${t.ringing ? 'ringing' : ''}" data-tid="${t.id}">
        <div class="row"><strong class="grow">${t.ringing ? '🔔 ' : '⏱ '}${esc(t.label)}</strong><b class="tm-time">${fmt(r)}</b></div>
        <div class="tm-bar"><i style="width:${pct}%"></i></div>
        <div class="row tm-btns">
          ${t.ringing
            ? `<button class="btn primary grow" data-act="tmDismiss" data-id="${t.id}">🔕 Выключить сигнал</button>`
            : `<button class="btn ${t.running ? '' : 'primary'}" data-act="tmToggle" data-id="${t.id}">${t.running ? '⏸ Пауза' : '▶ Старт'}</button>
               <button class="btn" data-act="tmPlus" data-id="${t.id}">+1 мин</button>
               <button class="btn" data-act="tmReset" data-id="${t.id}">↺</button>`}
          <span class="grow"></span>
          <button class="btn" data-act="tmDel" data-id="${t.id}" aria-label="Удалить">🗑</button>
        </div></div>`;
    }).join('');

    mounted.innerHTML = `
      <div class="row head"><button class="btn round" data-act="closeTimers" aria-label="Назад">‹</button><h2 class="grow">⏱ Таймеры</h2></div>
      <div class="glass card">
        <h2>Новый таймер</h2>
        <input type="text" id="tmLabel" placeholder="Например: Еда на плите" value="${esc(draft.label)}" maxlength="40">
        <div class="tm-inputs">
          <label><span>Часы</span><input type="number" id="tmH" min="0" max="23" value="${draft.h}"></label>
          <label><span>Минуты</span><input type="number" id="tmM" min="0" max="59" value="${draft.m}"></label>
          <label><span>Секунды</span><input type="number" id="tmS" min="0" max="59" value="${draft.s}"></label>
        </div>
        <div class="chips" style="margin:10px 0 12px">
          <button class="btn small" data-act="tmQuick" data-m="1">1 мин</button>
          <button class="btn small" data-act="tmQuick" data-m="5">5 мин</button>
          <button class="btn small" data-act="tmQuick" data-m="10">10 мин</button>
          <button class="btn small" data-act="tmQuick" data-m="15">15 мин</button>
          <button class="btn small" data-act="tmQuick" data-m="30">30 мин</button>
          <button class="btn small" data-act="tmQuick" data-m="60">1 ч</button>
        </div>
        <button class="btn primary wide" data-act="tmAdd">▶ Запустить таймер</button>
      </div>
      ${list.length ? cards : '<div class="glass card"><p class="muted">Активных таймеров пока нет. Выберите быстрый ниже или задайте свой.</p></div>'}
      <div class="glass card"><h2>Быстрый запуск</h2>
        <div class="chips">${PRESETS.map((p, i) => `<button class="btn" data-act="tmPreset" data-i="${i}">${p.ico} ${esc(p.label)} · ${p.ms >= 3600000 ? (p.ms / 3600000) + ' ч' : (p.ms / 60000) + ' м'}</button>`).join('')}</div>
        <p class="muted" style="margin-top:10px">Таймеры продолжают идти на фоне даже при закрытом приложении и подадут звуковое уведомление.</p>
      </div>`;

    const bind = (id, k, num) => {
      const el = mounted.querySelector('#' + id);
      if (el) el.addEventListener('input', () => { draft[k] = num ? Math.max(0, parseInt(el.value, 10) || 0) : el.value; });
    };
    bind('tmLabel', 'label', false); bind('tmH', 'h', true); bind('tmM', 'm', true); bind('tmS', 's', true);
  }

  function mount(el) { mounted = el; render(); }
  function unmount() { mounted = null; }
  function quick(mins) {
    draft.h = Math.floor(mins / 60); draft.m = mins % 60; draft.s = 0;
    render();
  }
  function addFromForm() {
    const ms = ((draft.h * 3600) + (draft.m * 60) + draft.s) * 1000;
    if (ms <= 0) return false;
    add(draft.label || 'Таймер', ms);
    draft.label = '';
    return true;
  }
  function preset(i) {
    const p = PRESETS[i]; if (!p) return;
    add(p.ico + ' ' + p.label, p.ms);
  }

  load();
  if (list.some(t => t.ringing)) startAlarm();
  tickId = setInterval(onTick, 250);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      if (window.Android && typeof Android.getTimers === 'function') {
        try { fromNative(Android.getTimers()); } catch (e) { /* ок */ }
      }
      onTick();
    }
  });

  return {
    mount, unmount, add, addFromForm, quick, preset, toggle, plusMin, resetOne, dismiss, dismissAll, remove, fromNative,
    summaryText, hasActive: () => list.some(t => t.running || t.ringing)
  };
})();
