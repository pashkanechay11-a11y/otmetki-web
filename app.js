const KEY = 'nashi-momenty-v1';
const COLORS = ['#5cc8ff', '#ffb15c', '#ff5fa2', '#8dff7a', '#c28bff', '#ffe45c'];
const defaults = () => ({
  activities: [
    { id: 'dishes', icon: '🍽️', name: 'Мытьё посуды', color: COLORS[0] },
    { id: 'cook', icon: '👩‍🍳', name: 'Готовим вместе', color: COLORS[1] },
    { id: 'love', icon: '❤️', name: 'Занятие любовью', color: COLORS[2] }
  ],
  log: {},       // дата -> { id: количество }
  period: [],    // отмеченные дни месячных
  cfg: { cycle: 28, length: 5, luteal: 14, blur: 18, style: 'glass', theme: 'dark', palette: 'violet', notify: false, notifyTime: '09:00', notifyDays: 3, partnerNotify: false },
  custom: [],    // свои карточки игры: { mode, type, text }
  people: [],    // дни рождения: { id, name, date, gifts, secret }
  self: {},      // даты двоих: ключ (uid | 'local' | 'partner') -> { date }
  wishes: [],    // вишлист: { id, by, title, price, url, note, imgs }
  reserved: {},  // «подарю» — только на этом устройстве
  together: '',  // дата начала отношений (общая для пары)
  events: [],    // события календаря: { id, date, time, title, note }
  us: Us.blank() // вкладка «Вместе»: желания, дневник, капсулы, мечты, призы
});

const okDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s);
const safeUrl = u => { u = String(u || '').trim().slice(0, 500); return /^https?:\/\/[^\s]+$/i.test(u) ? u : ''; };
function cleanPerson(p) {
  return p && /^\w+$/.test(p.id) && typeof p.name === 'string' && okDate(p.date)
    ? { id: p.id, name: p.name.slice(0, 60), date: p.date, gifts: String(p.gifts || '').slice(0, 1000), secret: !!p.secret } : null;
}
function cleanWish(w) {
  return w && /^\w+$/.test(w.id) && typeof w.title === 'string'
    ? { id: w.id, by: /^\w+$/.test(w.by) ? w.by : 'local', title: w.title.slice(0, 120), price: String(w.price || '').slice(0, 30), url: safeUrl(w.url),
        note: String(w.note || '').slice(0, 500), imgs: Array.isArray(w.imgs) ? w.imgs.filter(x => /^\w+$/.test(x)).slice(0, 4) : [] } : null;
}
function cleanSelf(s) {
  const out = {};
  if (s && typeof s === 'object') Object.keys(s).forEach(k => { if (/^\w+$/.test(k) && s[k] && okDate(s[k].date)) out[k] = { date: s[k].date }; });
  return out;
}
function cleanEvent(e) {
  return e && /^\w+$/.test(e.id) && okDate(e.date) && typeof e.title === 'string' && e.title.trim()
    ? { id: e.id, date: e.date, time: /^\d\d:\d\d$/.test(e.time || '') ? e.time : '09:00', title: e.title.trim().slice(0, 80), note: String(e.note || '').slice(0, 300) } : null;
}
// фото лежат в IndexedDB (в localStorage они не помещаются)
const IMG = {
  ok: false, db: null, cache: new Map(),
  load() {
    return new Promise(res => {
      const done = () => res(); setTimeout(done, 3000);
      try {
        const rq = indexedDB.open('nm-img', 1);
        rq.onupgradeneeded = () => rq.result.createObjectStore('i');
        rq.onerror = rq.onblocked = done;
        rq.onsuccess = () => {
          this.db = rq.result;
          const c = this.db.transaction('i').objectStore('i').openCursor();
          c.onerror = done;
          c.onsuccess = () => { const cur = c.result; if (cur) { this.cache.set(cur.key, cur.value); cur.continue(); } else { this.ok = true; done(); } };
        };
      } catch (e) { done(); }
    });
  },
  set(id, url) { this.cache.set(id, url); if (this.ok) try { this.db.transaction('i', 'readwrite').objectStore('i').put(url, id); } catch (e) { /* пусто */ } },
  del(id) { this.cache.delete(id); if (this.ok) try { this.db.transaction('i', 'readwrite').objectStore('i').delete(id); } catch (e) { /* пусто */ } }
};
function normalize(d) {
  const base = defaults();
  if (!d || typeof d !== 'object') return base;
  return {
    activities: Array.isArray(d.activities) ? d.activities : base.activities,
    log: d.log || {}, period: Array.isArray(d.period) ? d.period : [],
    cfg: Object.assign(base.cfg, d.cfg),
    custom: Array.isArray(d.custom) ? d.custom.filter(c => c && CARDS[c.mode] && CARDS[c.mode][c.type] && typeof c.text === 'string') : [],
    people: Array.isArray(d.people) ? d.people.map(cleanPerson).filter(Boolean) : [],
    self: cleanSelf(d.self),
    wishes: Array.isArray(d.wishes) ? d.wishes.map(cleanWish).filter(Boolean) : [],
    reserved: d.reserved && typeof d.reserved === 'object' ? d.reserved : {},
    together: okDate(d.together) ? d.together : '',
    events: Array.isArray(d.events) ? d.events.map(cleanEvent).filter(Boolean) : [],
    us: Us.clean(d.us)
  };
}
let state;
try { state = normalize(JSON.parse(localStorage.getItem(KEY))); } catch (e) { state = defaults(); }

// название, цвета кружка, фон окна в тёмной теме
const PALETTES = {
  violet: ['Фиолетовый', '#9b5cff', '#ff5fa2', '#171433'],
  orange: ['Чёрно-оранжевый', '#111111', '#ff7a00', '#0a0705'],
  red: ['Чёрно-красный', '#111111', '#e8132f', '#0a0506'],
  blue: ['Сине-чёрный', '#1e6bff', '#111111', '#04060d'],
  green: ['Зелёно-чёрный', '#00b864', '#111111', '#040906']
};
const STYLES = { glass: 'Жидкое стекло', flat: 'Простой' };
const THEMES = { light: 'Светлая', dark: 'Тёмная', system: 'Как на телефоне' };
const media = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const cfg = state.cfg;
  if (!PALETTES[cfg.palette]) cfg.palette = 'violet';
  if (!THEMES[cfg.theme]) cfg.theme = 'dark';
  if (!STYLES[cfg.style]) cfg.style = 'glass';
  // в приложении тему телефона сообщает Android, в браузере — media-запрос
  const systemDark = window.Android && Android.systemDark ? Android.systemDark() : media.matches;
  const dark = cfg.theme === 'system' ? systemDark : cfg.theme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.palette = cfg.palette;
  document.documentElement.dataset.style = cfg.style;
  if (window.Android && Android.setBars) Android.setBars(dark, dark ? PALETTES[cfg.palette][3] : cfg.style === 'flat' ? '#f2f2f6' : '#f4f0fb');
}
window.systemThemeChanged = () => applyTheme();
media.addEventListener('change', () => applyTheme());

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const nice = s => parse(s).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

let tab = 'moments', selected = today(), markDate = today(), followToday = true;
let view = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { toast('Не удалось сохранить данные'); }
  updateWidgets(); updateReminders();
}
function save() { persist(); Sync.touch(); }

// ---- общие данные пары: каждая запись синхронизируется отдельно ----
const DATE_RE = /^\d{4}-\d\d-\d\d$/;
const jstr = o => JSON.stringify(Object.keys(o).sort().reduce((r, k) => (r[k] = o[k], r), {}));
const ordOf = id => ({ dishes: 1, cook: 2, love: 3 }[id] || Number(String(id).slice(1)) || 1e13);
function cardId(c) { let h = 5381; for (const ch of c.mode + '|' + c.type + '|' + c.text) h = (h * 33 + ch.charCodeAt(0)) >>> 0; return h.toString(36); }
function syncItems() {
  const m = {};
  state.activities.forEach(a => { if (/^\w+$/.test(a.id)) m['act_' + a.id] = jstr({ name: a.name, icon: a.icon, color: a.color }); });
  Object.keys(state.log).forEach(d => m['log_' + d] = jstr(state.log[d]));
  state.period.forEach(d => m['per_' + d] = '1');
  state.custom.forEach(c => m['card_' + cardId(c)] = jstr({ mode: c.mode, type: c.type, text: c.text }));
  state.people.filter(p => !p.secret).forEach(p => m['ppl_' + p.id] = jstr({ name: p.name, date: p.date, gifts: p.gifts }));
  Object.keys(state.self).forEach(k => m['self_' + k] = jstr({ date: state.self[k].date }));
  state.wishes.forEach(w => m['wish_' + w.id] = jstr({ by: w.by, title: w.title, price: w.price, url: w.url, note: w.note, imgs: w.imgs }));
  if (IMG.ok) IMG.cache.forEach((v, k) => { if (state.wishes.some(w => w.imgs.includes(k))) m['img_' + k] = v; });
  m.cfg = jstr({ cycle: state.cfg.cycle, length: state.cfg.length, luteal: state.cfg.luteal });
  if (state.together) m.tog = jstr({ date: state.together });
  state.events.forEach(e => m['ev_' + e.id] = jstr({ date: e.date, time: e.time, title: e.title, note: e.note }));
  Us.items(m);
  return m;
}
function applyRemote(id, val) {
  const kind = id.split('_')[0], key = id.slice(kind.length + 1);
  let v = null;
  if (kind === 'img') v = val;          // фото — это строка data:, а не JSON
  else try { v = val === null ? null : JSON.parse(val); } catch (e) { return; }
  if (Us.apply(kind, key, v)) return;
  if (kind === 'act') {
    if (!/^\w+$/.test(key)) return;
    state.activities = state.activities.filter(a => a.id !== key);
    if (v && typeof v.name === 'string' && /^#[0-9a-f]{6}$/i.test(v.color))
      state.activities.push({ id: key, name: v.name.slice(0, 30), icon: String(v.icon || '⭐').slice(0, 8), color: v.color });
    state.activities.sort((a, b) => ordOf(a.id) - ordOf(b.id));
  } else if (kind === 'log' && DATE_RE.test(key)) {
    const day = {};
    if (v && typeof v === 'object') Object.keys(v).forEach(k => { if (/^\w+$/.test(k) && Number(v[k]) > 0) day[k] = Math.min(999, Number(v[k])); });
    Us.logChange(key, state.log[key], day);
    if (Object.keys(day).length) state.log[key] = day; else delete state.log[key];
  } else if (kind === 'per' && DATE_RE.test(key)) {
    state.period = state.period.filter(d => d !== key);
    if (v) state.period.push(key);
  } else if (kind === 'card') {
    state.custom = state.custom.filter(c => cardId(c) !== key);
    if (v && CARDS[v.mode] && CARDS[v.mode][v.type] && typeof v.text === 'string') state.custom.push({ mode: v.mode, type: v.type, text: v.text.slice(0, 200) });
  } else if (kind === 'ppl' && /^\w+$/.test(key)) {
    const old = state.people.find(p => p.id === key);
    state.people = state.people.filter(p => p.id !== key);
    const p = v && cleanPerson({ id: key, name: v.name, date: v.date, gifts: v.gifts, secret: false });
    if (p) state.people.push(p); else if (old && old.secret && v === null) state.people.push(old);
  } else if (kind === 'self' && /^\w+$/.test(key)) {
    if (v && okDate(v.date)) state.self[key] = { date: v.date }; else delete state.self[key];
  } else if (kind === 'wish' && /^\w+$/.test(key)) {
    state.wishes = state.wishes.filter(w => w.id !== key);
    const w = v && cleanWish({ id: key, by: v.by, title: v.title, price: v.price, url: v.url, note: v.note, imgs: v.imgs });
    if (w) state.wishes.push(w);
  } else if (kind === 'img' && /^\w+$/.test(key)) {
    if (typeof v === 'string' && v.length < 600000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(v)) IMG.set(key, v); else IMG.del(key);
  } else if (kind === 'tog') {
    state.together = v && okDate(v.date) ? v.date : '';
  } else if (kind === 'ev' && /^\w+$/.test(key)) {
    state.events = state.events.filter(e => e.id !== key);
    const ev = v && cleanEvent({ id: key, date: v.date, time: v.time, title: v.title, note: v.note });
    if (ev) state.events.push(ev);
  } else if (kind === 'cfg' && v) {
    const clamp = (x, a, b, d) => Number.isFinite(Number(x)) ? Math.min(b, Math.max(a, Number(x))) : d;
    state.cfg.cycle = clamp(v.cycle, 21, 45, 28); state.cfg.length = clamp(v.length, 2, 10, 5); state.cfg.luteal = clamp(v.luteal, 10, 16, 14);
  }
}
function refreshSyncUI() {
  const el = $('#syncStatus'); if (el) el.textContent = Sync.statusText();
  if ($('#syncLive')) $('#syncLive').textContent = Sync.statusText();
}
// сводка для виджетов на рабочем столе
function widgetData() {
  const t = today(), f = Cycle.forecast(state.period, state.cfg, t);
  const expected = f.next && Cycle.toStr(Cycle.toNum(f.next) - f.delay);
  const log = {};
  const from = Cycle.toStr(Cycle.toNum(t) - 7);
  Object.keys(state.log).filter(d => d >= from).forEach(d => log[d] = state.log[d]);
  return {
    theme: state.cfg.theme, palette: state.cfg.palette,
    activities: state.activities, log, next: expected || '', together: state.together,
    ovulation: [...f.ovulation].sort().filter(d => d >= t).slice(0, 4)
  };
}
function updateWidgets() {
  if (window.Android && Android.updateWidgets) Android.updateWidgets(JSON.stringify(widgetData()));
}
// семь дней недели (Пн–Вс), в которую входит date
function weekDays(date) {
  const n = Cycle.toNum(date), monday = n - (parse(date).getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => Cycle.toStr(monday + i));
}
function week(id) {
  return `<span class="week">${weekDays(markDate).map((d, i) => {
    const n = (state.log[d] || {})[id] || 0;
    return `<span><i class="${n ? 'full' : ''}">${n || ''}</i>${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'][i]}</span>`;
  }).join('')}</span>`;
}
const weekCount = id => weekDays(markDate).reduce((s, d) => s + ((state.log[d] || {})[id] || 0), 0);
let toastTimer;
function toast(text) {
  const t = $('#toast'); t.textContent = text; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}
function change(date, id, delta) {
  const day = state.log[date] || (state.log[date] = {});
  day[id] = (day[id] || 0) + delta;
  if (day[id] <= 0) delete day[id];
  if (!Object.keys(day).length) delete state.log[date];
  save(); render();
}

// ---- дни вместе ----
const dayWord = n => Cycle.plural(n, ['день', 'дня', 'дней']);
function evText(ev) { return ev.days === 0 ? 'сегодня ' + ev.label + ' вместе! 🎉' : ev.label + ' — через ' + ev.days + ' дн.'; }
function togetherCard() {
  if (!state.together) return `<button class="glass card opener" data-act="togetherEdit"><span class="ico">💞</span>
    <span class="grow"><strong>Дата начала отношений</strong><small>Укажите, и приложение будет считать дни вместе</small></span><b>›</b></button>`;
  const t = Cycle.together(state.together, today()), ev = Cycle.upcoming(state.together, today(), 1)[0];
  if (t.days < 0) return `<button class="glass card opener" data-act="togetherEdit"><span class="ico">💞</span>
    <span class="grow"><strong>Начало отношений впереди</strong><small>${fmtDay(state.together)} · проверьте дату</small></span><b>›</b></button>`;
  return `<button class="glass card opener" data-act="togetherEdit"><span class="ico">💞</span>
    <span class="grow"><strong>Мы вместе ${t.days} ${dayWord(t.days)}</strong><small>${esc(Cycle.durationText(t))}${ev ? ' · ' + esc(evText(ev)) : ''}</small></span><b>›</b></button>`;
}
function timersCard() {
  return `<button class="glass card opener" data-act="openTimers"><span class="ico">⏱</span>
    <span class="grow"><strong>Таймеры</strong><small class="tm-summary">${esc(Timers.summaryText())}</small></span><b>›</b></button>`;
}
function renderMoments() {
  if (timersOpen) { Timers.mount($('#page-moments')); return; }
  const month = markDate.slice(0, 7);
  const count = id => Object.keys(state.log).filter(d => d.startsWith(month)).reduce((s, d) => s + (state.log[d][id] || 0), 0);
  const day = state.log[markDate] || {};
  const done = state.activities.filter(a => day[a.id]);
  $('#page-moments').innerHTML = togetherCard() + timersCard() + `
    <div class="glass card"><h2>За какой день отмечаем</h2>
      <input type="date" id="markDate" value="${markDate}" max="${today()}"></div>
    <div class="grid">${state.activities.map(a => `
      <button class="glass tile ${day[a.id] ? 'done' : ''}" style="--c:${a.color}" data-act="mark" data-id="${a.id}">
        <span class="ico">${esc(a.icon)}</span><strong>${esc(a.name)}</strong>
        <small>за неделю: ${weekCount(a.id)} · за месяц: ${count(a.id)}</small>${week(a.id)}</button>`).join('')}
      <button class="glass tile" style="--c:#fff" data-act="new"><span class="ico">➕</span><strong>Новая отметка</strong><small>своя активность</small></button>
    </div>
    <div class="glass card"><h2>${markDate === today() ? 'Сегодня' : nice(markDate)}</h2>
      ${done.length ? done.map(a => entry(a, day[a.id], markDate)).join('') : '<p class="muted">Пока пусто. Нажмите на плитку, чтобы отметить.</p>'}
    </div>`;
}
const entry = (a, n, date) => `<div class="row entry"><i class="dot" style="--c:${a.color}"></i>
  <span class="grow">${esc(a.icon)} ${esc(a.name)}${n > 1 ? ' × ' + n : ''}</span>
  <button class="del" aria-label="Убрать" data-act="unmark" data-id="${a.id}" data-date="${date}">−</button></div>`;

function renderCalendar() {
  const f = Cycle.forecast(state.period, state.cfg, today());
  const y = view.getFullYear(), m = view.getMonth();
  const offset = (new Date(y, m, 1).getDay() + 6) % 7, total = new Date(y, m + 1, 0).getDate();
  let cells = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(w => `<div class="wd">${w}</div>`).join('') + '<div></div>'.repeat(offset);
  for (let i = 1; i <= total; i++) {
    const d = iso(new Date(y, m, i)), cls = ['day'];
    if (state.period.includes(d)) cls.push('period');
    else if (f.period.has(d)) cls.push('forecast');
    else {
      if (f.fertile.has(d)) cls.push('fertile');
      if (f.ovulation.has(d)) cls.push('ovu');
    }
    if (d === today()) cls.push('today');
    if (d === selected) cls.push('sel');
    const evsOnDay = state.events.filter(e => e.date === d);
    const dots = state.activities.filter(a => (state.log[d] || {})[a.id]).slice(0, evsOnDay.length ? 3 : 4)
      .map(a => `<i class="dot" style="--c:${a.color}"></i>`).join('')
      + (evsOnDay.length ? '<i class="dot" style="--c:#ffe45c"></i>' : '');
    cells += `<button class="${cls.join(' ')}" data-act="day" data-date="${d}">${i}<span class="marks">${dots}</span></button>`;
  }
  const day = state.log[selected] || {}, marked = state.period.includes(selected), future = selected > today();
  const notes = [];
  if (marked) notes.push('Месячные (отмечено)');
  else if (f.period.has(selected)) notes.push('Прогноз месячных');
  if (!marked && f.ovulation.has(selected)) notes.push('Вероятный день овуляции');
  else if (!marked && f.fertile.has(selected)) notes.push('Фертильное окно');

  const stats = f.next ? `<div class="stats">
      <div><span class="muted">${f.delay ? 'Задержка' : 'Следующие месячные'}</span><b>${f.delay ? f.delay + ' дн.' : nice(f.next)}</b></div>
      <div><span class="muted">Овуляция</span><b>${f.delay ? '—' : nice(f.nextOvulation)}</b></div>
      <div><span class="muted">День цикла</span><b>${f.cycleDay}</b></div>
      <div><span class="muted">Длина цикла</span><b>${f.cycle} дн.</b></div></div>
      <p class="muted" style="margin-top:10px">${f.measured ? 'Длина — среднее по вашим отметкам.' : 'Пока длина цикла взята из настроек.'} Прогноз примерный и не подходит для контрацепции.</p>`
    : '<p class="muted">Отметьте дни последних месячных — появится прогноз. Чем больше прошлых циклов, тем он точнее.</p>';

  $('#page-calendar').innerHTML = `
    <div class="glass card">
      <div class="row month"><button class="btn round" data-act="prev" aria-label="Назад">‹</button>
        <strong>${view.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(' г.', '')}</strong>
        <button class="btn round" data-act="next" aria-label="Вперёд">›</button></div>
      <div class="cal">${cells}</div>
      <div class="legend">
        <span><i class="dot" style="--c:var(--period)"></i>месячные</span>
        <span><i class="dot" style="--c:transparent;border:1.5px dashed #ff82a5;box-shadow:none"></i>прогноз</span>
        <span><i class="dot" style="--c:rgba(92,242,214,.35);box-shadow:none"></i>фертильные дни</span>
        <span><i class="dot" style="--c:transparent;border:1.5px solid var(--ov)"></i>овуляция</span>
        <span><i class="dot" style="--c:#ffe45c"></i>событие</span>
        ${state.activities.map(a => `<span><i class="dot" style="--c:${a.color}"></i>${esc(a.name)}</span>`).join('')}
      </div></div>
    <div class="glass card"><h2>${nice(selected)}</h2>
      ${notes.length ? `<p class="muted">${notes.join(' · ')}</p>` : ''}
      ${(() => {
        const dayEvs = state.events.filter(e => e.date === selected).sort((a, b) => a.time.localeCompare(b.time));
        return `${dayEvs.length ? dayEvs.map(ev => `<button class="row entry rowbtn" data-act="evEdit" data-id="${ev.id}">
          <i class="dot" style="--c:#ffe45c"></i>
          <span class="grow"><strong>${esc(ev.title)}</strong>${ev.note ? `<small class="muted" style="display:block">${esc(ev.note.slice(0, 80))}</small>` : ''}</span>
          <span class="muted">${esc(ev.time)}</span></button>`).join('') : ''}
          <button class="btn primary wide" style="margin-bottom:10px" data-act="evNew">📅 Добавить событие</button>`;
      })()}
      ${future ? '<p class="muted">Отметки за будущие дни ставить нельзя, но события добавлять можно.</p>' : `
      <button class="btn wide ${marked ? 'on' : ''}" data-act="period">${marked ? '🩸 Месячные отмечены — убрать' : '🩸 Отметить месячные'}</button>
      ${state.activities.filter(a => day[a.id]).map(a => entry(a, day[a.id], selected)).join('')}
      <div class="chips">${state.activities.map(a => `<button class="btn" data-act="add" data-id="${a.id}">+ ${esc(a.icon)} ${esc(a.name)}</button>`).join('')}</div>`}
    </div>
    <div class="glass card"><h2>Прогноз</h2>${stats}</div>`;
}

const slider = (key, label, min, max, unit) => `<div class="slider"><label for="s-${key}"><span>${label}</span><b id="v-${key}">${state.cfg[key]} ${unit}</b></label>
  <input type="range" id="s-${key}" data-key="${key}" data-unit="${unit}" min="${min}" max="${max}" value="${state.cfg[key]}"></div>`;
function fill(el) { el.style.setProperty('--p', (el.value - el.min) / (el.max - el.min) * 100 + '%'); }

const RELEASES_URL = 'https://github.com/pashkanechay11-a11y/Otmetki/releases';
const RELEASES_API = 'https://api.github.com/repos/pashkanechay11-a11y/Otmetki/releases/latest';
let updState = { status: 'idle', msg: '', url: RELEASES_URL, hasUpdate: false };
let gamesCat = 'all', devTaps = 0, devTapT = 0;
const annivUnlocked = () => { try { return localStorage.getItem('nm-anniv-dev') === '1'; } catch (e) { return false; } };
function curAppVer() {
  if (window.Android && typeof Android.appVersion === 'function') {
    try { return Android.appVersion(); } catch (e) { /* ок */ }
  }
  return 'Веб-версия';
}
function parseVerNums(s) {
  return String(s || '').replace(/^v/i, '').split('.').map(x => parseInt(x, 10) || 0);
}
function isNewerVer(latest, current) {
  if (!/^v?\d/.test(current)) return true;
  const a = parseVerNums(latest), b = parseVerNums(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return false;
}
async function checkAppUpdate() {
  updState = { status: 'checking', msg: 'Проверяем GitHub Releases…', url: RELEASES_URL, hasUpdate: false };
  renderSettings();
  const cur = curAppVer();
  try {
    const r = await fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    const tag = data.tag_name || data.name || '';
    const url = data.html_url || RELEASES_URL;
    if (tag && isNewerVer(tag, cur)) {
      updState = { status: 'ready', msg: `🎉 Доступно обновление: ${tag}`, url, hasUpdate: true };
    } else {
      updState = { status: 'ok', msg: `✓ У вас последняя версия (${tag || cur})`, url, hasUpdate: false };
    }
  } catch (e) {
    updState = { status: 'err', msg: 'Не удалось проверить автоматически (приватный репозиторий или нет сети). Откройте релизы вручную:', url: RELEASES_URL, hasUpdate: true };
  }
  if (tab === 'settings') renderSettings();
}
function renderSettings() {
  $('#page-settings').innerHTML = `
    <button class="glass card opener" data-act="syncOpen"><span class="ico">💞</span>
      <span class="grow"><strong>Пара и синхронизация</strong><small id="syncStatus">${esc(Sync.statusText())}</small></span><b>›</b></button>
    <div class="glass card"><h2>Оформление</h2>
      <div class="seg" style="margin-bottom:10px">${Object.entries(STYLES).map(([k, n]) => `<button class="btn ${state.cfg.style === k ? 'primary' : ''}" data-act="style" data-value="${k}">${n}</button>`).join('')}</div>
      <div class="seg three">${Object.entries(THEMES).map(([k, n]) => `<button class="btn ${state.cfg.theme === k ? 'primary' : ''}" data-act="theme" data-value="${k}">${n}</button>`).join('')}</div>
      <div class="swatches">${Object.entries(PALETTES).map(([k, p]) => `<button class="${state.cfg.palette === k ? 'sel' : ''}" data-act="palette" data-value="${k}"><i style="--x:${p[1]};--y:${p[2]}"></i>${p[0]}</button>`).join('')}</div></div>
    ${cycleOpen ? `<div class="glass card"><h2>Цикл</h2>
      ${slider('cycle', 'Длина цикла', 21, 45, 'дн.')}${slider('length', 'Длина месячных', 2, 10, 'дн.')}${slider('luteal', 'Лютеиновая фаза', 10, 16, 'дн.')}
      <p class="muted">Когда накопятся два начала месячных, длина цикла будет считаться по отметкам.</p>
      <button class="btn primary wide" data-act="closeCycle">Готово</button></div>`
    : `<button class="glass card opener" data-act="openCycle"><span class="ico">🩸</span>
      <span class="grow"><strong>Настройки цикла</strong><small>Нажмите, чтобы изменить</small></span><b>›</b></button>`}
    <div class="glass card"><h2>Стекло</h2>${slider('blur', 'Размытие панели и окон (для стекла)', 0, 30, 'px')}</div>
    <div class="glass card"><h2>Мои отметки</h2>
      ${state.activities.map(a => `<div class="row entry"><i class="dot" style="--c:${a.color}"></i><span class="grow">${esc(a.icon)} ${esc(a.name)}</span>
        <button class="del" aria-label="Удалить" data-act="remove" data-id="${a.id}">✕</button></div>`).join('')}
      <button class="btn wide" data-act="new">➕ Новая отметка</button></div>
    ${Lock.card()}
    <div class="glass card"><h2>Обновление приложения</h2>
      <p class="muted" data-act="devTap" style="user-select:none">Текущая версия: <strong>${esc(curAppVer())}</strong></p>
      ${updState.msg ? `<p class="muted" style="margin-top:6px;${updState.hasUpdate ? 'color:#ffb8d8;font-weight:600' : ''}">${esc(updState.msg)}</p>` : ''}
      ${updState.hasUpdate ? `<a class="btn primary wide" style="margin-top:10px" href="${esc(updState.url)}" target="_blank" rel="noopener noreferrer">⬇️ Открыть релизы GitHub</a>` : ''}
      <button class="btn wide" style="margin-top:8px" data-act="checkUpdate" ${updState.status === 'checking' ? 'disabled' : ''}>${updState.status === 'checking' ? '⏳ Проверка…' : '🔄 Проверить обновления'}</button>
    </div>
    <div class="glass card"><h2>Резервная копия</h2>
      <p class="muted">Без пары данные хранятся только на этом устройстве. Перед удалением приложения или сменой телефона сохраните копию.</p>
      <button class="btn wide" data-act="export">Сохранить копию</button>
      <button class="btn wide" data-act="import">Восстановить из копии</button></div>`;
  document.querySelectorAll('input[type=range]').forEach(fill);
}

const game = { mode: 'normal', card: null, used: new Set(), turn: 1, adultOk: false };
const deck = type => CARDS[game.mode][type].concat(state.custom.filter(c => c.mode === game.mode && c.type === type).map(c => c.text));
function draw(type) {
  let left = deck(type).filter(t => !game.used.has(t));
  if (!left.length) { deck(type).forEach(t => game.used.delete(t)); left = deck(type).filter(t => !game.card || t !== game.card.text); }
  const text = left[Math.floor(Math.random() * left.length)];
  game.used.add(text);
  game.card = { type, text, player: game.turn };
  game.turn = game.turn === 1 ? 2 : 1;
  render();
}
// «С какой позы начнём?»: три варианта на выбор, выбирающий партнёр чередуется
const start = { level: 'easy', opts: [], picked: null, turn: 0 };
function startDeal() {
  const pool = POSES[start.level].filter(p => !start.opts.some(o => o[0] === p[0]));
  const src = (pool.length >= 3 ? pool : POSES[start.level]).slice();
  for (let i = src.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [src[i], src[j]] = [src[j], src[i]]; }
  start.opts = src.slice(0, 3); start.picked = null; render();
}
function startPick(i) { start.picked = start.opts[i]; start.turn ^= 1; render(); }
const posePlay = { level: 'easy', card: null, used: new Set() };
function drawPose() {
  const deckP = POSES[posePlay.level];
  let left = deckP.filter(p => !posePlay.used.has(p[0]));
  if (!left.length) { posePlay.used.clear(); left = deckP.filter(p => !posePlay.card || p[0] !== posePlay.card[0]); }
  posePlay.card = left[Math.floor(Math.random() * left.length)];
  posePlay.used.add(posePlay.card[0]);
  render();
}
// универсальные игры из games.js: колоды (DECKS) и «кубики» (DICE)
const gx = { id: null, mode: 'normal', card: null, dice: null, used: new Set() };
const gxFind = id => DECKS.concat(DICE).find(g => g.id === id);
const gxModes = g => g.cols ? [g.adult ? 'adult' : 'normal'] : ['normal', 'adult'].filter(m => g[m]);
function gxDraw() {
  const g = gxFind(gx.id), pick = a => a[Math.floor(Math.random() * a.length)];
  if (g.cols) gx.dice = g.cols.map(c => pick(c.items));
  else {
    const list = g[gx.mode];
    let left = list.filter(t => !gx.used.has(t));
    if (!left.length) { gx.used.clear(); left = list.filter(t => t !== gx.card); }
    gx.card = pick(left); gx.used.add(gx.card);
  }
  render();
}
function gxStart(id, mode) { gx.id = id; gx.mode = mode; gx.card = gx.dice = null; gx.used.clear(); render(); pour(true); }
const adultSheet = (act, data) => openSheet(`<h2>Раздел 18+</h2>
  <p class="muted">Откровенные идеи для двоих. Только если вам обоим есть 18 и вы оба согласны.</p>
  <button class="btn on wide" data-act="${act}" ${data}>Нам есть 18, продолжить</button><button class="btn wide" data-act="close">Отмена</button>`);
let gameOpen = false, cycleOpen = false, posesOpen = false, startOpen = false, arcadeOpen = false, timersOpen = false;
function renderGames() {
  if (arcadeOpen) return;      // холст игры живёт сам, перерисовка страницы его бы сбросила
  if (startOpen) {
    const who = start.turn ? 'второй партнёр' : 'первый партнёр';
    $('#page-games').innerHTML = `
    <div class="row head"><button class="btn round" data-act="closeStart" aria-label="Назад">‹</button><h2 class="grow">С какой позы начнём?</h2></div>
    <div class="seg three" style="margin-bottom:14px">${Object.keys(POSE_LEVELS).map(k =>
      `<button class="btn ${start.level === k ? (k === 'hard' ? 'on' : 'primary') : ''}" data-act="startLevel" data-level="${k}">${POSE_LEVELS[k]}</button>`).join('')}</div>
    ${start.picked
      ? `<div class="glass card play"><small>Начинаем с позы</small>${esc(start.picked[0])}<span class="muted" style="font-size:14px;font-weight:400;margin-top:10px">${esc(start.picked[1])}</span></div>
         <button class="btn primary wide" data-act="startDeal">Выбрать заново</button>`
      : `<p class="muted" style="margin:0 4px 12px">Выбирает ${who}. Три варианта: нажмите на подходящий.</p>
         ${start.opts.map((o, i) => `<button class="glass card opener" data-act="startPick" data-i="${i}">
           <span class="grow"><strong>${esc(o[0])}</strong><small style="white-space:normal">${esc(o[1])}</small></span><b>›</b></button>`).join('')}
         <div class="row" style="gap:10px"><button class="btn grow" data-act="startDeal">🔀 Другие</button><button class="btn grow" data-act="startRandom">🎲 Решит случай</button></div>`}
    <p class="muted" style="margin:14px 4px">Договоритесь о стоп-слове. Любую позу можно сменить, и боль или дискомфорт — повод остановиться.</p>`;
    return;
  }
  if (posesOpen) {
    const pc = posePlay.card;
    $('#page-games').innerHTML = `
    <div class="row head"><button class="btn round" data-act="closePoses" aria-label="Назад">‹</button><h2 class="grow">Позы 18+</h2></div>
    <div class="seg three" style="margin-bottom:14px">${Object.keys(POSE_LEVELS).map(k =>
      `<button class="btn ${posePlay.level === k ? (k === 'hard' ? 'on' : 'primary') : ''}" data-act="poseLevel" data-level="${k}">${POSE_LEVELS[k]}</button>`).join('')}</div>
    <div class="glass card play">${pc
      ? `<small>${POSE_LEVELS[posePlay.level]}</small>${esc(pc[0])}<span class="muted" style="font-size:14px;font-weight:400;margin-top:10px">${esc(pc[1])}</span>`
      : `<small>${POSE_LEVELS[posePlay.level]}</small>Нажмите «Следующая»<span class="muted" style="font-size:14px;font-weight:400;margin-top:10px">${POSE_HINTS[posePlay.level]}</span>`}</div>
    <button class="btn primary wide" data-act="drawPose">${pc ? 'Следующая поза' : 'Показать позу'}</button>
    <p class="muted" style="margin:14px 4px">Договоритесь о стоп-слове. Любую позу можно пропустить, и боль или дискомфорт — повод остановиться и выбрать другую.</p>`;
    return;
  }
  if (gx.id) {
    const g = gxFind(gx.id), modes = gxModes(g);
    $('#page-games').innerHTML = `
    <div class="row head"><button class="btn round" data-act="closeGx" aria-label="Назад">‹</button><h2 class="grow">${esc(g.title)}</h2></div>
    ${modes.length > 1 ? `<div class="seg">
      <button class="btn ${gx.mode === 'normal' ? 'primary' : ''}" data-act="gxMode" data-mode="normal">Обычный</button>
      <button class="btn ${gx.mode === 'adult' ? 'on' : ''}" data-act="gxMode" data-mode="adult">🔥 18+</button></div>` : ''}
    <div class="glass card play">${g.cols
      ? (gx.dice
        ? g.cols.map((c, i) => `<small style="margin:10px 0 2px">${esc(c.name)}</small>${esc(gx.dice[i])}`).join('')
        : `<small>${g.adult ? '18+' : 'Игра'}</small>Нажмите «Бросить»`)
      : (gx.card ? `<small>${esc(g.title)}</small>${esc(gx.card)}` : `<small>${esc(g.title)}</small>Нажмите «Следующая»`)}</div>
    <button class="btn primary wide" data-act="gxDraw">${g.cols ? '🎲 Бросить' : 'Следующая'}</button>
    <p class="muted" style="margin:14px 4px">${esc(g.rule)} Любую карточку можно пропустить.</p>`;
    return;
  }
  if (!gameOpen) {
    const gtaHtml = `
      <div class="game-cat">🌆 ГТА и 3D</div>
      <button class="glass card opener" data-act="openVoid"><span class="ico">📡</span>
        <span class="grow"><strong>Голоса долины 3D</strong><small>В стиле Voices of the Void · лес, тарелки, квадроцикл, фонарик</small></span><b>›</b></button>
      <button class="glass card opener" data-act="openCity"><span class="ico">🌆</span>
        <span class="grow"><strong>Свободный город</strong><small>Открытый мир, полиция, миссии, вертолёт и танк</small></span><b>›</b></button>
      <button class="glass card opener" data-act="openArcade"><span class="ico">🚗</span>
        <span class="grow"><strong>Love Drive</strong><small>8-bit · города, машины, доставка, призрак</small></span><b>›</b></button>`;
    const favHtml = `
      <div class="game-cat">💖 Любимое</div>
      <button class="glass card opener" data-act="openGame"><span class="ico">🎲</span>
        <span class="grow"><strong>Правда или действие</strong><small>Обычный режим и 18+</small></span><b>›</b></button>
      <button class="glass card opener" data-act="openPoses"><span class="ico">🔥</span>
        <span class="grow"><strong>Позы</strong><small>18+ · лёгкий, средний и хардкор</small></span><b>›</b></button>
      <button class="glass card opener" data-act="openSnake"><span class="ico">🐍</span>
        <span class="grow"><strong>Змейка из сердечек</strong><small>8-bit мини-игра · можно вдвоём</small></span><b>›</b></button>
      <button class="glass card opener" data-act="openStart"><span class="ico">🎯</span>
        <span class="grow"><strong>С какой позы начнём?</strong><small>18+ · выбираете из трёх вариантов</small></span><b>›</b></button>${
      DECKS.concat(DICE).map(g => `<button class="glass card opener" data-act="openGx" data-id="${g.id}"><span class="ico">${g.ico}</span>
        <span class="grow"><strong>${esc(g.title)}</strong><small>${esc(g.sub)}${gxModes(g).includes('adult') ? (gxModes(g).length > 1 ? ' · есть 18+' : ' · 18+') : ''}</small></span><b>›</b></button>`).join('')}`;
    const devHtml = annivUnlocked() ? `
      <div class="game-cat">🔒 Скрытый тест (только у вас)</div>
      <button class="glass card opener" data-act="openAnniv"><span class="ico">💌</span>
        <span class="grow"><strong>С годовщиной, Любимая!</strong><small>Алиса &amp; Паша · главное меню и тест спрайтов</small></span><b>›</b></button>` : '';
    $('#page-games').innerHTML = `
      <div class="seg three" style="margin-bottom:14px">
        <button class="btn ${gamesCat === 'all' ? 'primary' : ''}" data-act="gamesCat" data-v="all">Все</button>
        <button class="btn ${gamesCat === 'gta' ? 'primary' : ''}" data-act="gamesCat" data-v="gta">🌆 ГТА</button>
        <button class="btn ${gamesCat === 'fav' ? 'primary' : ''}" data-act="gamesCat" data-v="fav">💖 Любимое</button>
      </div>
      ${devHtml}
      ${gamesCat === 'fav' ? '' : gtaHtml}
      ${gamesCat === 'gta' ? '' : favHtml}`;
    return;
  }
  const c = game.card;
  const own = state.custom.map((x, i) => ({ ...x, i })).filter(x => x.mode === game.mode);
  $('#page-games').innerHTML = `
    <div class="row head"><button class="btn round" data-act="closeGame" aria-label="Назад">‹</button><h2 class="grow">Правда или действие</h2></div>
    <div class="seg">
      <button class="btn ${game.mode === 'normal' ? 'primary' : ''}" data-act="mode" data-mode="normal">Обычный</button>
      <button class="btn ${game.mode === 'adult' ? 'on' : ''}" data-act="mode" data-mode="adult">🔥 18+</button></div>
    <div class="glass card play">${c
      ? `<small>Игрок ${c.player} · ${c.type === 'truth' ? 'правда' : 'действие'}</small>${esc(c.text)}`
      : `<small>Ходит игрок ${game.turn}</small>Правда или действие?`}</div>
    <div class="two"><button class="btn primary" data-act="draw" data-type="truth">Правда</button>
      <button class="btn primary" data-act="draw" data-type="dare">Действие</button></div>
    <p class="muted" style="margin:0 4px 14px">Любую карточку можно пропустить без объяснений.</p>
    <div class="glass card"><h2>Свои карточки</h2>
      ${own.map(x => `<div class="row entry"><span class="grow">${x.type === 'truth' ? 'Правда' : 'Действие'}: ${esc(x.text)}</span>
        <button class="del" aria-label="Удалить" data-act="delCard" data-i="${x.i}">✕</button></div>`).join('')}
      <button class="btn wide" data-act="newCard">➕ Добавить карточку</button></div>`;
}

const TABS = { moments: 'Моменты', calendar: 'Календарь', dates: 'Даты', us: 'Вместе', games: 'Игры', settings: 'Настройки' };
function upcomingEvents() {
  const now = Date.now(), tStr = today();
  return state.events
    .map(ev => {
      const [hh, mm] = (ev.time || '09:00').split(':').map(Number);
      const dt = parse(ev.date); dt.setHours(hh || 0, mm || 0, 0, 0);
      const days = Cycle.toNum(ev.date) - Cycle.toNum(tStr);
      return { ...ev, ts: dt.getTime(), days };
    })
    .filter(ev => ev.days > 0 || (ev.days === 0 && ev.ts >= now - 3600000))
    .sort((a, b) => a.ts - b.ts);
}
function renderUpcomingBar() {
  const bar = $('#upcomingBar'); if (!bar) return;
  if (arcadeOpen || timersOpen) { bar.hidden = true; return; }
  const list = upcomingEvents();
  if (!list.length) { bar.hidden = true; bar.innerHTML = ''; return; }
  const first = list[0];
  const dayTxt = first.days === 0 ? 'Сегодня' : first.days === 1 ? 'Завтра' : `${nice(first.date)} (${when(first.days)})`;
  bar.hidden = false;
  bar.innerHTML = `<button class="glass card opener upcoming-card" data-act="evJump" data-date="${first.date}" data-id="${first.id}">
    <span class="ico">📅</span>
    <span class="grow"><strong>${esc(first.title)}</strong>
      <small>Предстоящее: ${esc(dayTxt)} · ${esc(first.time)}${list.length > 1 ? ` · и ещё ${list.length - 1}` : ''}</small></span>
    <b>›</b></button>`;
}
function render() {
  const names = TABS;
  $('#title').textContent = names[tab];
  $('#subtitle').textContent = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  Object.keys(names).forEach(n => $('#page-' + n).hidden = n !== tab);
  $('.pill').style.transform = `translateX(${Object.keys(names).indexOf(tab) * 100}%)`;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.documentElement.style.setProperty('--blur', state.cfg.blur + 'px');
  renderUpcomingBar();
  ({ moments: renderMoments, calendar: renderCalendar, dates: renderDates, us: Us.render, games: renderGames, settings: renderSettings })[tab]();
}

function openSheet(html) { $('#sheet').innerHTML = html; $('#sheet').hidden = $('#shade').hidden = false; }
function closeSheet() { $('#sheet').hidden = $('#shade').hidden = true; }
let pickedColor = COLORS[3];
function syncSheet() {
  const s = Sync.info();
  const box = (h, body) => `<h2>${h}</h2>${body}<button class="btn wide" data-act="close">Закрыть</button>`;
  if (!Sync.available) return box('Недоступно', '<p class="muted">В этом браузере нет шифрования. Обновите браузер.</p>');
  if (!s.email) return box('Аккаунт', `<p class="muted">Нужен, чтобы вы с партнёром видели общие данные. Всё шифруется на устройствах.</p>
    <input type="text" id="syEmail" inputmode="email" autocomplete="email" autocapitalize="off" autocorrect="off" placeholder="Почта" style="margin-top:8px">
    <input type="password" id="syPass" autocomplete="current-password" placeholder="Пароль (от 6 символов)" style="margin-top:10px">
    <button class="btn primary wide" data-act="authGo" data-mode="in">Войти</button>
    <button class="btn wide" data-act="authGo" data-mode="up">Зарегистрироваться</button>
    <button class="btn wide" data-act="authReset">Забыли пароль?</button>`);
  if (!s.paired) return box('Пара', `<p class="muted">Вы вошли как ${esc(s.email)}.</p>
    <button class="btn primary wide" data-act="pairCreate">Создать пару</button>
    <p class="muted" style="margin-top:16px">Или введите код, который прислал партнёр. Отметки на этом устройстве объединятся с данными пары.</p>
    <input type="text" id="syCode" autocapitalize="characters" autocorrect="off" placeholder="Код пары" style="margin-top:8px">
    <button class="btn wide" data-act="pairJoin">Подключиться</button>
    <button class="btn wide" data-act="syncLogout">Выйти из аккаунта</button>`);
  return box('Вы в паре', `<p class="muted" id="syncLive">${esc(Sync.statusText())}</p>
    <p class="muted" style="margin-top:12px">Код пары. В нём ключ шифрования: отправьте только партнёру. Потеряете код и все устройства — данные не восстановить.</p>
    <textarea id="syCodeShow" readonly style="height:84px;font-size:15px">${esc(s.code)}</textarea>
    <button class="btn primary wide" data-act="copyCode">Скопировать код</button>
    <button class="btn wide" data-act="syncNow">Синхронизировать сейчас</button>
    <button class="btn wide" data-act="syncLeave">Выйти из пары</button>
    <button class="btn wide" data-act="syncLogout">Выйти из аккаунта</button>`);
}
// ===== Даты: дни рождения, подарки, вишлист =====
let datesView = null, draft = null, editing = null;
const myKey = () => Sync.info().uid || 'local';
function migrateLocal(uid) {
  if (!uid) return;
  state.wishes.forEach(w => { if (w.by === 'local') w.by = uid; });
  if (state.self.local && !state.self[uid]) state.self[uid] = state.self.local;
  delete state.self.local; Us.migrate(uid); save();
}
function parseDay(s) {
  const m = /^\s*(\d{1,2})[.,\/\- ](\d{1,2})(?:[.,\/\- ](\d{4}))?\s*$/.exec(String(s));
  if (!m) return null;
  const d = +m[1], mo = +m[2], y = m[3] ? +m[3] : 1900;
  if (y < 1900 || y > 2100) return null;
  const chk = new Date(Date.UTC(m[3] ? y : 2000, mo - 1, d));
  return chk.getUTCMonth() === mo - 1 && chk.getUTCDate() === d ? `${y}-${pad(mo)}-${pad(d)}` : null;
}
const fmtDay = s => { const [y, m, d] = s.split('-'); return `${d}.${m}` + (y === '1900' ? '' : '.' + y); };
const when = days => days === 0 ? 'сегодня 🎉' : days === 1 ? 'завтра' : 'через ' + days + ' дн.';
function selfEntries() {
  const mk = myKey(), other = Object.keys(state.self).find(k => k !== mk && k !== 'local' && k !== 'partner');
  return { me: state.self[mk] || state.self.local, partner: other ? state.self[other] : state.self.partner, locked: !!other };
}
function birthdays() {
  const { me, partner } = selfEntries(), list = [];
  if (me) list.push({ name: 'Я', date: me.date, kind: 'me' });
  if (partner) list.push({ name: 'Партнёр', date: partner.date, kind: 'partner' });
  state.people.forEach(p => list.push({ name: p.name, date: p.date, kind: 'person', id: p.id, gifts: p.gifts, secret: p.secret }));
  return list.map(b => Object.assign(b, { next: Cycle.nextBirthday(b.date, today()) })).sort((a, b) => a.next.days - b.next.days);
}
function buildReminders() {
  const c = state.cfg, out = [], now = Date.now();
  // события календаря всегда планируют уведомления (за час и в назначенное время)
  state.events.forEach(ev => {
    const [eh, em] = (ev.time || '09:00').split(':').map(Number);
    const dt = parse(ev.date); dt.setHours(eh || 0, em || 0, 0, 0);
    const ts = dt.getTime();
    if (ts > now) {
      out.push({ when: ts, title: '📅 ' + ev.title, text: ev.note || ('Событие на ' + ev.time) });
    }
    if (ts - 3600000 > now) {
      out.push({ when: ts - 3600000, title: '⏰ Через час: ' + ev.title, text: ev.note || ('Начало в ' + ev.time) });
    }
  });
  if (!c.notify || !/^\d\d:\d\d$/.test(c.notifyTime)) return out.sort((a, b) => a.when - b.when).slice(0, 60);
  const [hh, mm] = c.notifyTime.split(':').map(Number);
  birthdays().forEach(b => {
    let from = today();
    for (let k = 0; k < 2; k++) {      // два ближайших года, чтобы напоминания жили и без открытия приложения
      const n = Cycle.nextBirthday(b.date, from);
      from = Cycle.toStr(Cycle.toNum(n.date) + 1);
      [0, c.notifyDays].filter((x, i, a) => a.indexOf(x) === i).forEach(off => {
        const dt = parse(n.date); dt.setDate(dt.getDate() - off); dt.setHours(hh, mm, 0, 0);
        if (dt.getTime() <= Date.now()) return;
        const idea = b.gifts ? ' Идея подарка: ' + b.gifts.slice(0, 80) : '';
        out.push({ when: dt.getTime(),
          title: off === 0 ? '🎂 Сегодня день рождения: ' + b.name : '🎁 ' + when(off).replace('через', 'Через') + ' день рождения: ' + b.name,
          text: (n.age ? 'Исполняется ' + n.age + '.' : '') + idea });
      });
    }
  });
  Us.reminders((date, off, title, text) => {
    const dt = parse(date); dt.setDate(dt.getDate() - off); dt.setHours(hh, mm, 0, 0);
    if (dt.getTime() > Date.now()) out.push({ when: dt.getTime(), title, text });
  });
  if (state.together) Cycle.upcoming(state.together, today(), 8).forEach(ev => {
    [0, c.notifyDays].filter((x, i, a) => a.indexOf(x) === i).forEach(off => {
      const dt = parse(ev.date); dt.setDate(dt.getDate() - off); dt.setHours(hh, mm, 0, 0);
      if (dt.getTime() <= Date.now()) return;
      out.push({ when: dt.getTime(),
        title: off === 0 ? '💞 Сегодня ' + ev.label + ' вместе!' : '💞 ' + when(off).replace('через', 'Через') + ': ' + ev.label + ' вместе',
        text: 'Не забудьте отметить вдвоём.' });
    });
  });
  return out.sort((a, b) => a.when - b.when).slice(0, 60);
}
let remTimer;
function updateReminders() {
  if (!(window.Android && Android.setReminders)) return;
  clearTimeout(remTimer); remTimer = setTimeout(() => Android.setReminders(JSON.stringify(buildReminders())), 400);
}
const money = p => esc(p);
function renderDates() {
  if (datesView) return renderWishes();
  const list = birthdays(), { me, partner, locked } = selfEntries(), mk = myKey();
  const mine = state.wishes.filter(w => w.by === mk || w.by === 'local').length, theirs = state.wishes.length - mine;
  const row = (b, act) => `<button class="row entry rowbtn" ${act}><i class="dot" style="--c:${b.secret ? '#ffb15c' : '#ff5fa2'}"></i>
    <span class="grow"><strong>${esc(b.name)}</strong> · ${fmtDay(b.date)}${b.next.age ? ' · исполнится ' + b.next.age : ''}
    ${b.gifts ? `<small class="muted" style="display:block">🎁 ${esc(b.gifts.slice(0, 70))}${b.gifts.length > 70 ? '…' : ''}</small>` : ''}</span>
    <span class="muted">${when(b.next.days)}</span></button>`;
  $('#page-dates').innerHTML = `
    <button class="glass card opener" data-act="remOpen"><span class="ico">🔔</span>
      <span class="grow"><strong>Напоминания</strong><small>${state.cfg.notify ? 'Включены · ' + state.cfg.notifyTime + (state.cfg.notifyDays ? ', за ' + state.cfg.notifyDays + ' дн.' : '') : 'Выключены'}</small></span><b>›</b></button>
    ${timersCard()}
    <div class="glass card"><h2>Ближайшие</h2>${list.length ? list.slice(0, 3).map(b => row(b, 'data-act="' + (b.kind === 'person' ? 'personEdit' : 'selfEdit') + '" data-id="' + (b.id || '') + '" data-who="' + b.kind + '"')).join('') : '<p class="muted">Пока нет дат. Добавьте ниже.</p>'}</div>
    <div class="glass card"><h2>Мы</h2>
      <button class="row entry rowbtn" data-act="selfEdit" data-who="me"><span class="grow">🎂 Мой день рождения</span><span class="muted">${me ? fmtDay(me.date) : 'указать'}</span></button>
      <button class="row entry rowbtn" data-act="selfEdit" data-who="partner"><span class="grow">💞 День рождения партнёра</span><span class="muted">${partner ? fmtDay(partner.date) : 'указать'}${locked ? ' 🔒' : ''}</span></button></div>
    <div class="grid">
      <button class="glass tile" style="--c:#ff5fa2" data-act="wishOpen" data-who="mine"><span class="ico">🎁</span><strong>Мой вишлист</strong><small>желаний: ${mine}</small></button>
      <button class="glass tile" style="--c:#5cc8ff" data-act="wishOpen" data-who="partner"><span class="ico">💝</span><strong>Вишлист партнёра</strong><small>желаний: ${theirs}</small></button></div>
    <div class="glass card"><h2>Дни рождения</h2>
      ${state.people.length ? birthdays().filter(b => b.kind === 'person').map(b => row(b, 'data-act="personEdit" data-id="' + b.id + '"')).join('') : '<p class="muted">Друзья, родные, коллеги: имя, дата и идеи подарков.</p>'}
      <button class="btn wide" data-act="personNew">➕ Добавить человека</button></div>`;
}
function wishCard(w, mineView) {
  const imgs = (w.imgs || []).map(id => IMG.cache.get(id)).filter(Boolean);
  return `<div class="glass card wish">
    <div class="row"><strong class="grow">${esc(w.title)}</strong>${w.price ? `<b>${money(w.price)}</b>` : ''}</div>
    ${imgs.length ? `<div class="thumbs">${(w.imgs || []).map(id => IMG.cache.get(id) ? `<img src="${IMG.cache.get(id)}" alt="" data-act="imgView" data-img="${id}">` : '').join('')}</div>` : (w.imgs || []).length ? '<p class="muted">Фото загружаются…</p>' : ''}
    ${w.note ? `<p class="muted" style="margin-top:8px">${esc(w.note)}</p>` : ''}
    <div class="row" style="margin-top:10px">${w.url ? `<a class="btn" href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">🔗 Ссылка</a>` : ''}
      <span class="grow"></span>
      ${mineView ? `<button class="btn" data-act="wishEdit" data-id="${w.id}">Изменить</button>`
        : `<button class="btn ${state.reserved[w.id] ? 'on' : ''}" data-act="reserve" data-id="${w.id}">${state.reserved[w.id] ? '✓ Подарю' : 'Подарю'}</button>`}</div></div>`;
}
function renderWishes() {
  const mk = myKey(), mineView = datesView === 'mine';
  const ws = state.wishes.filter(w => (w.by === mk || w.by === 'local') === mineView);
  $('#page-dates').innerHTML = `
    <div class="row head"><button class="btn round" data-act="wishBack" aria-label="Назад">‹</button><h2 class="grow">${mineView ? 'Мой вишлист' : 'Вишлист партнёра'}</h2></div>
    ${mineView ? '<button class="btn primary wide" style="margin:0 0 14px" data-act="wishNew">➕ Добавить желание</button>' : '<p class="muted" style="margin:0 4px 14px">Отметка «Подарю» видна только вам.</p>'}
    ${ws.length ? ws.map(w => wishCard(w, mineView)).join('') : `<div class="glass card"><p class="muted">${mineView ? 'Пока пусто. Добавьте то, что хочется получить.' : 'Партнёр ещё ничего не добавил. Когда он добавит, список появится здесь.'}</p></div>`}`;
}
function sheetBtns(del) {
  return `${del ? `<button class="btn wide" data-act="${del}">Удалить</button>` : ''}<button class="btn wide" data-act="close">Отмена</button>`;
}
function thumbsHtml() {
  return draft.imgs.map(id => `<span class="thumb"><img src="${draft.pending.get(id) || IMG.cache.get(id) || ''}" alt=""><button class="x" data-act="wishImgRm" data-img="${id}" aria-label="Убрать">✕</button></span>`).join('');
}
function readImage(file) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onerror = () => rej(new Error('Не удалось прочитать файл'));
    fr.onload = () => {
      const im = new Image();
      im.onerror = () => rej(new Error('Не удалось открыть фото'));
      im.onload = () => {
        const k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', .72));
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
async function addFiles(files) {
  if (!IMG.ok) return toast('Фото недоступны в этом режиме браузера');
  for (const f of Array.from(files)) {
    if (draft.imgs.length >= 4) { toast('Не больше 4 фото'); break; }
    try { const id = 'i' + Date.now() + Math.random().toString(36).slice(2, 6); draft.pending.set(id, await readImage(f)); draft.imgs.push(id); }
    catch (e) { toast(e.message); }
  }
  const el = $('#thumbs'); if (el) el.innerHTML = thumbsHtml();
}
let working = false;
async function guard(fn) {
  if (working) return toast('Подождите…');
  working = true;
  try { await fn(); } catch (e) { toast(Sync.ruErr(e)); } finally { working = false; }
}
const actions = {
  syncOpen: () => openSheet(syncSheet()),
  remOpen: () => {
    openSheet(`<h2>Напоминания</h2>
      ${window.Android ? '' : '<p class="muted">На iPhone приложение не может присылать уведомления: ближайшие даты видны на этой вкладке. Уведомления работают в Android-версии.</p>'}
      <button class="btn wide ${state.cfg.notify ? 'on' : ''}" data-act="remToggle">${state.cfg.notify ? '🔔 Включены' : '🔕 Выключены. Включить'}</button>
      <div class="slider"><label for="notifyTime"><span>Время уведомления</span></label>
        <input type="time" id="notifyTime" value="${esc(state.cfg.notifyTime)}"></div>
      ${slider('notifyDays', 'Напоминать заранее', 0, 14, 'дн.')}
      <p class="muted">Уведомление придёт и за указанное число дней, и в сам день. При 0 — только в день рождения.</p>
      <button class="btn primary wide" data-act="close">Готово</button>`);
    document.querySelectorAll('#sheet input[type=range]').forEach(fill);
  },
  remToggle: () => {
    state.cfg.notify = !state.cfg.notify;
    if (state.cfg.notify && window.Android && Android.requestNotifications) Android.requestNotifications();
    save(); actions.remOpen(); render();
  },
  lockSetup: () => Lock.setup(),
  lockChange: () => Lock.change(),
  lockOff: b => Lock.off(b),
  lockBio: () => Lock.bio(),
  lockDelay: b => Lock.delay(+b.dataset.value),
  togetherEdit: () => {
    const has = !!state.together, t = has && Cycle.together(state.together, today());
    const list = has ? Cycle.upcoming(state.together, today(), 5) : [];
    openSheet(`<h2>💞 Мы вместе</h2>
      ${has && t.days >= 0 ? `<div class="bigcount"><b>${t.days}</b><span>${dayWord(t.days)}</span></div><p class="muted" style="text-align:center">${esc(Cycle.durationText(t))}</p>` : ''}
      <label class="muted" for="togDate" style="display:block;margin:10px 4px 4px">Дата начала отношений</label>
      <input type="date" id="togDate" value="${state.together}" max="${today()}">
      ${list.length ? `<h3 style="margin:16px 4px 6px">Ближайшие даты</h3>${list.map(e => `<div class="row entry"><span class="grow">💗 ${esc(e.label)}</span><span class="muted">${fmtDay(e.date)} · ${e.days === 0 ? 'сегодня' : 'через ' + e.days + ' дн.'}</span></div>`).join('')}` : ''}
      <p class="muted" style="margin:12px 4px">Дата общая: партнёр увидит её у себя после синхронизации. Напоминания о круглых датах приходят вместе с днями рождения (раздел «Даты»).</p>
      <button class="btn primary wide" data-act="togetherSave">Сохранить</button>${sheetBtns(has ? 'togetherDel' : '')}`);
  },
  togetherSave: () => {
    const d = $('#togDate').value;
    if (!okDate(d)) return toast('Укажите дату');
    if (d > today()) return toast('Дата не может быть в будущем');
    state.together = d; save(); closeSheet(); render();
  },
  togetherDel: b => {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Точно убрать? Нажмите ещё раз'; return; }
    state.together = ''; save(); closeSheet(); render();
  },
  selfEdit: b => {
    const who = b.dataset.who; if (who === 'person') return actions.personEdit(b);
    const { me, partner, locked } = selfEntries();
    if (who === 'partner' && locked) return toast('Партнёр указывает свою дату сам');
    editing = { who };
    const cur = who === 'me' ? me : partner;
    openSheet(`<h2>${who === 'me' ? 'Мой день рождения' : 'День рождения партнёра'}</h2>
      <input type="text" id="dayInput" inputmode="numeric" placeholder="ДД.ММ.ГГГГ или ДД.ММ" value="${cur ? fmtDay(cur.date) : ''}">
      <p class="muted" style="margin-top:8px">Год можно не указывать, тогда возраст не показывается.</p>
      <button class="btn primary wide" data-act="selfSave">Сохранить</button>${sheetBtns(cur ? 'selfDel' : '')}`);
  },
  selfSave: () => {
    const d = parseDay($('#dayInput').value); if (!d) return toast('Дата в формате ДД.ММ.ГГГГ');
    const key = editing.who === 'me' ? myKey() : 'partner';
    state.self[key] = { date: d }; if (key === myKey() && key !== 'local') delete state.self.local;
    save(); closeSheet(); render();
  },
  selfDel: () => {
    const key = editing.who === 'me' ? myKey() : 'partner';
    delete state.self[key]; if (editing.who === 'me') delete state.self.local; save(); closeSheet(); render();
  },
  personNew: () => { editing = null; actions.personForm({ name: '', date: '', gifts: '', secret: false }); },
  personEdit: b => {
    const p = state.people.find(x => x.id === b.dataset.id); if (!p) return;
    editing = p.id; actions.personForm({ name: p.name, date: fmtDay(p.date), gifts: p.gifts, secret: p.secret });
  },
  personForm: p => openSheet(`<h2>${editing ? 'Изменить' : 'Новый человек'}</h2>
    <input type="text" id="pName" maxlength="60" placeholder="Имя" value="${esc(p.name)}">
    <input type="text" id="dayInput" inputmode="numeric" placeholder="Дата: ДД.ММ.ГГГГ или ДД.ММ" value="${esc(p.date)}" style="margin-top:10px">
    <textarea id="pGifts" maxlength="1000" placeholder="Что подарить: идеи, размеры, что нравится" style="height:110px;font-size:14px">${esc(p.gifts)}</textarea>
    <label class="check"><input type="checkbox" id="pSecret" ${p.secret ? 'checked' : ''}> Не показывать партнёру (запись останется только на этом устройстве)</label>
    <button class="btn primary wide" data-act="personSave">Сохранить</button>${sheetBtns(editing ? 'personDel' : '')}`),
  personSave: () => {
    const name = $('#pName').value.trim(), d = parseDay($('#dayInput').value);
    if (!name) return toast('Введите имя'); if (!d) return toast('Дата в формате ДД.ММ.ГГГГ');
    const p = { id: editing || 'p' + Date.now() + Math.random().toString(36).slice(2, 5), name, date: d, gifts: $('#pGifts').value.trim(), secret: $('#pSecret').checked };
    state.people = state.people.filter(x => x.id !== p.id); state.people.push(p);
    save(); closeSheet(); render();
  },
  personDel: b => {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Точно удалить? Нажмите ещё раз'; return; }
    state.people = state.people.filter(x => x.id !== editing); save(); closeSheet(); render();
  },
  wishOpen: b => { datesView = b.dataset.who; render(); pour(true); },
  wishBack: () => { datesView = null; render(); pour(false); },
  wishNew: () => { draft = { id: null, imgs: [], pending: new Map(), orig: [] }; actions.wishForm({ title: '', price: '', url: '', note: '' }); },
  wishEdit: b => {
    const w = state.wishes.find(x => x.id === b.dataset.id); if (!w) return;
    draft = { id: w.id, imgs: w.imgs.slice(), pending: new Map(), orig: w.imgs.slice() }; actions.wishForm(w);
  },
  wishForm: w => openSheet(`<h2>${draft.id ? 'Изменить желание' : 'Новое желание'}</h2>
    <input type="text" id="wTitle" maxlength="120" placeholder="Что хочется" value="${esc(w.title)}">
    <input type="text" id="wPrice" maxlength="30" placeholder="Цена, например 4 500 ₽" value="${esc(w.price)}" style="margin-top:10px">
    <input type="text" id="wUrl" inputmode="url" autocapitalize="off" autocorrect="off" placeholder="Ссылка на товар" value="${esc(w.url)}" style="margin-top:10px">
    <textarea id="wNote" maxlength="500" placeholder="Пометки: размер, цвет, где лучше купить" style="height:90px;font-size:14px">${esc(w.note)}</textarea>
    <div class="thumbs" id="thumbs" style="margin-top:12px">${thumbsHtml()}</div>
    <label class="btn wide filebtn">📷 Добавить фото<input type="file" id="wishFiles" accept="image/*" multiple hidden></label>
    <button class="btn primary wide" data-act="wishSave">Сохранить</button>${sheetBtns(draft.id ? 'wishDel' : '')}`),
  wishImgRm: b => { draft.imgs = draft.imgs.filter(x => x !== b.dataset.img); draft.pending.delete(b.dataset.img); $('#thumbs').innerHTML = thumbsHtml(); },
  wishSave: () => {
    const title = $('#wTitle').value.trim(); if (!title) return toast('Введите, что хочется');
    let url = $('#wUrl').value.trim(); if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    if (url && !safeUrl(url)) return toast('Ссылка выглядит неверно');
    draft.pending.forEach((v, id) => { if (draft.imgs.includes(id)) IMG.set(id, v); });
    draft.orig.filter(id => !draft.imgs.includes(id)).forEach(id => IMG.del(id));
    const w = { id: draft.id || 'w' + Date.now() + Math.random().toString(36).slice(2, 5), by: myKey(), title, price: $('#wPrice').value.trim(), url, note: $('#wNote').value.trim(), imgs: draft.imgs.slice() };
    state.wishes = state.wishes.filter(x => x.id !== w.id); state.wishes.push(w);
    save(); closeSheet(); render();
  },
  wishDel: b => {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Точно удалить? Нажмите ещё раз'; return; }
    draft.orig.forEach(id => IMG.del(id));
    state.wishes = state.wishes.filter(x => x.id !== draft.id); delete state.reserved[draft.id]; save(); closeSheet(); render();
  },
  reserve: b => { const id = b.dataset.id; if (state.reserved[id]) delete state.reserved[id]; else state.reserved[id] = true; persist(); render(); },
  imgView: b => openSheet(`<img src="${IMG.cache.get(b.dataset.img) || ''}" alt="" style="width:100%;border-radius:18px"><button class="btn wide" data-act="close">Закрыть</button>`),
  authGo: b => guard(async () => {
    const e = $('#syEmail').value.trim(), p = $('#syPass').value;
    if (!e || !p) return toast('Введите почту и пароль');
    await (b.dataset.mode === 'up' ? Sync.signUp(e, p) : Sync.signIn(e, p));
    migrateLocal(Sync.info().uid);
    openSheet(syncSheet()); render();
  }),
  authReset: () => guard(async () => {
    const e = $('#syEmail').value.trim(); if (!e) return toast('Введите почту выше');
    await Sync.resetPassword(e); toast('Письмо для сброса отправлено');
  }),
  pairCreate: () => guard(async () => { await Sync.createPair(); openSheet(syncSheet()); render(); }),
  pairJoin: () => guard(async () => { await Sync.joinPair($('#syCode').value); openSheet(syncSheet()); render(); toast('Подключено'); }),
  copyCode: () => { const t = $('#syCodeShow'); if (window.Android) Android.copy(t.value); else { t.select(); document.execCommand('copy'); } toast('Код скопирован'); },
  syncNow: () => Sync.cycle(),
  syncLeave: () => { Sync.leavePair(); openSheet(syncSheet()); render(); },
  syncLogout: () => { Sync.signOut(); openSheet(syncSheet()); render(); },
  openPoses: () => {
    if (!game.adultOk) return openSheet(`<h2>Раздел 18+</h2>
      <p class="muted">Откровенные идеи для двоих. Только если вам обоим есть 18 и вы оба согласны.</p>
      <button class="btn on wide" data-act="posesOk">Нам есть 18, продолжить</button><button class="btn wide" data-act="close">Отмена</button>`);
    posesOpen = true; render(); pour(true);
  },
  posesOk: () => { game.adultOk = true; closeSheet(); posesOpen = true; render(); pour(true); },
  openTimers: () => { if (tab !== 'moments') goTab('moments'); timersOpen = true; Timers.mount($('#page-moments')); renderUpcomingBar(); pour(true); },
  evNew: () => {
    editing = null;
    openSheet(`<h2>Новое событие</h2>
      <label class="field">Название<input id="evTitle" placeholder="Например: Кино, встреча, врач" maxlength="80"></label>
      <label class="field">Дата<input id="evDate" type="date" value="${selected}"></label>
      <label class="field">Время уведомления<input id="evTime" type="time" value="10:00"></label>
      <label class="field">Заметка (необязательно)<textarea id="evNote" rows="2" placeholder="Адрес, детали…"></textarea></label>
      <button class="btn primary wide" data-act="evSave">Сохранить</button>${sheetBtns()}`);
  },
  evEdit: b => {
    const ev = state.events.find(x => x.id === b.dataset.id); if (!ev) return;
    editing = ev.id;
    openSheet(`<h2>Событие</h2>
      <label class="field">Название<input id="evTitle" value="${esc(ev.title)}" maxlength="80"></label>
      <label class="field">Дата<input id="evDate" type="date" value="${ev.date}"></label>
      <label class="field">Время уведомления<input id="evTime" type="time" value="${ev.time || '09:00'}"></label>
      <label class="field">Заметка<textarea id="evNote" rows="2">${esc(ev.note || '')}</textarea></label>
      <button class="btn primary wide" data-act="evSave">Сохранить</button>${sheetBtns('evDel')}`);
  },
  evSave: () => {
    const title = ($('#evTitle').value || '').trim(), date = $('#evDate').value, time = $('#evTime').value || '09:00', note = ($('#evNote').value || '').trim();
    if (!title || !okDate(date)) return toast('Укажите название и дату');
    if (editing) {
      const ev = state.events.find(x => x.id === editing);
      if (ev) Object.assign(ev, { title: title.slice(0, 80), date, time, note: note.slice(0, 300) });
    } else {
      state.events.push({ id: 'ev' + Date.now().toString(36), date, time, title: title.slice(0, 80), note: note.slice(0, 300) });
    }
    if (window.Android && Android.requestNotifications) Android.requestNotifications();
    selected = date; view = parse(date);
    closeSheet(); save(); render(); toast('Событие сохранено');
  },
  evDel: () => {
    state.events = state.events.filter(x => x.id !== editing);
    closeSheet(); save(); render(); toast('Событие удалено');
  },
  evJump: b => {
    if (okDate(b.dataset.date)) { selected = b.dataset.date; view = parse(b.dataset.date); }
    goTab('calendar');
  },
  gamesCat: b => { gamesCat = b.dataset.v || 'all'; renderGames(); },
  checkUpdate: () => checkAppUpdate(),
  closeTimers: () => { timersOpen = false; Timers.unmount(); render(); pour(false); },
  tmAdd: () => { if (!Timers.addFromForm()) toast('Укажите время больше 0'); },
  tmQuick: b => Timers.quick(+b.dataset.m),
  tmPreset: b => Timers.preset(+b.dataset.i),
  tmToggle: b => Timers.toggle(b.dataset.id),
  tmPlus: b => Timers.plusMin(b.dataset.id),
  tmReset: b => Timers.resetOne(b.dataset.id),
  tmDismiss: b => Timers.dismiss(b.dataset.id),
  tmDismissAll: () => Timers.dismissAll(),
  tmDel: b => Timers.remove(b.dataset.id),
  openArcade: () => { arcadeOpen = true; renderUpcomingBar(); Arcade.mount($('#page-games')); },
  closeArcade: () => { Arcade.stop(); Snake.stop(); City.stop(); if (window.Void3D) Void3D.stop(); if (window.Anniv) Anniv.stop(); arcadeOpen = false; render(); pour(false); },
  arcStart: () => Arcade.start(),
  arcRestart: () => Arcade.restart(),
  arcPlayers: b => Arcade.setPlayers(+b.dataset.n),
  arcMute: () => Arcade.toggleMute(),
  openAnniv: () => { arcadeOpen = true; renderUpcomingBar(); Anniv.mount($('#page-games')); },
  annivFs: () => Anniv.toggleFs(),
  annivMute: () => Anniv.toggleMute(),
  annivHideDev: () => { try { localStorage.removeItem('nm-anniv-dev'); } catch (e) {} actions.closeArcade(); toast('Игра скрыта'); },
  devTap: () => {
    clearTimeout(devTapT); devTaps++;
    devTapT = setTimeout(() => { devTaps = 0; }, 1600);
    if (devTaps >= 5) {
      devTaps = 0;
      const next = !annivUnlocked();
      try { if (next) localStorage.setItem('nm-anniv-dev', '1'); else localStorage.removeItem('nm-anniv-dev'); } catch (e) {}
      toast(next ? '🔓 Тест игры открыт в разделе «Игры»' : '🙈 Скрытая игра выключена');
    }
  },
  openVoid: () => { arcadeOpen = true; renderUpcomingBar(); Void3D.mount($('#page-games')); },
  voidStart: () => Void3D.start(),
  voidNew: () => Void3D.newGame(),
  voidFs: () => Void3D.toggleFs(),
  voidMute: () => Void3D.toggleMute(),
  openCity: () => { arcadeOpen = true; renderUpcomingBar(); City.mount($('#page-games')); },
  cityStart: () => City.start(),
  cityContinue: () => City.cont(),
  cityNew: b => City.newGame(b && b.dataset && b.dataset.v),
  cityTitle: () => City.title(),
  cityNext: () => City.next(),
  citySave: () => City.saveNow(),
  cityTitle2: () => City.menu(),
  cityRespawn: () => City.respawn(),
  cityCtl: b => City.ctl(b.dataset.v),
  cityDrive: b => City.drive(b.dataset.v),
  cityView: b => City.view(b.dataset.v),
  cityGl: b => City.gl(b.dataset.v),
  cityRes: b => City.res(b.dataset.v),
  cityFs: () => City.toggleFs(),
  cityBuy: b => City.buy(b.dataset.v),
  cityCloseShop: () => City.closeShop(),
  arcOpt: b => Arcade.opt(b.dataset.k, b.dataset.v),
  arcWin: () => Arcade.win(),
  openSnake: () => { arcadeOpen = true; Snake.mount($('#page-games')); },
  snkStart: () => Snake.start(),
  snkRestart: () => Snake.restart(),
  snkPlayers: b => Snake.setPlayers(+b.dataset.n),
  snkMute: () => Snake.toggleMute(),
  snkOpt: b => Snake.opt(b.dataset.v),
  snkCtl: b => Snake.ctl(b.dataset.v),
  snkWin: () => Snake.win(),
  openStart: () => {
    if (!game.adultOk) return adultSheet('startOk', '');
    start.opts = []; startOpen = true; startDeal(); pour(true);
  },
  startOk: () => { game.adultOk = true; closeSheet(); start.opts = []; startOpen = true; startDeal(); pour(true); },
  closeStart: () => { startOpen = false; start.picked = null; render(); pour(false); },
  startLevel: b => { start.level = b.dataset.level; start.opts = []; startDeal(); },
  startDeal,
  startPick: b => startPick(+b.dataset.i),
  startRandom: () => startPick(Math.floor(Math.random() * start.opts.length)),
  closePoses: () => { posesOpen = false; posePlay.card = null; render(); pour(false); },
  poseLevel: b => { posePlay.level = b.dataset.level; posePlay.card = null; render(); },
  drawPose,
  openGx: b => {
    const g = gxFind(b.dataset.id), m = gxModes(g)[0];
    if (m === 'adult' && !game.adultOk) return adultSheet('gxOk', `data-id="${g.id}"`);
    gxStart(g.id, m);
  },
  gxOk: b => { game.adultOk = true; closeSheet(); gxStart(b.dataset.id, 'adult'); },
  gxMode: b => {
    if (b.dataset.mode === 'adult' && !game.adultOk) return adultSheet('gxModeOk', '');
    gx.mode = b.dataset.mode; gx.card = null; gx.used.clear(); render();
  },
  gxModeOk: () => { game.adultOk = true; closeSheet(); gx.mode = 'adult'; gx.card = null; gx.used.clear(); render(); },
  gxDraw,
  closeGx: () => { gx.id = null; render(); pour(false); },
  openGame: () => { gameOpen = true; render(); pour(true); },
  closeGame: () => { gameOpen = false; render(); pour(false); },
  openCycle: () => { cycleOpen = true; render(); },
  closeCycle: () => { cycleOpen = false; render(); },
  style: b => { state.cfg.style = b.dataset.value; applyTheme(); save(); render(); },
  theme: b => { state.cfg.theme = b.dataset.value; applyTheme(); save(); render(); },
  palette: b => { state.cfg.palette = b.dataset.value; applyTheme(); save(); render(); },
  mark: b => { change(markDate, b.dataset.id, 1); toast('Отмечено ✓'); },
  add: b => change(selected, b.dataset.id, 1),
  unmark: b => change(b.dataset.date, b.dataset.id, -1),
  day: b => { selected = b.dataset.date; render(); },
  prev: () => { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); render(); },
  next: () => { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); render(); },
  period: () => {
    const i = state.period.indexOf(selected);
    if (i < 0) state.period.push(selected); else state.period.splice(i, 1);
    save(); render();
  },
  new: () => {
    pickedColor = COLORS[state.activities.length % COLORS.length];
    openSheet(`<h2>Новая отметка</h2>
      <input type="text" id="newName" maxlength="30" placeholder="Название, например «Прогулка»">
      <input type="text" id="newIcon" maxlength="4" placeholder="Эмодзи, например 🚶" style="margin-top:10px">
      <div class="chips">${COLORS.map(c => `<button class="btn ${c === pickedColor ? 'sel' : ''}" style="--c:${c}" data-act="color" data-color="${c}" aria-label="Цвет"><i class="dot" style="--c:${c}"></i></button>`).join('')}</div>
      <button class="btn primary wide" data-act="create">Добавить</button><button class="btn wide" data-act="close">Отмена</button>`);
  },
  color: b => {
    pickedColor = b.dataset.color;
    document.querySelectorAll('[data-act=color]').forEach(x => x.classList.toggle('sel', x === b));
  },
  create: () => {
    const name = $('#newName').value.trim();
    if (!name) return toast('Введите название');
    state.activities.push({ id: 'a' + Date.now(), name, icon: $('#newIcon').value.trim() || '⭐', color: pickedColor });
    save(); closeSheet(); render();
  },
  remove: b => openSheet(`<h2>Удалить отметку?</h2><p class="muted">Вся её история тоже удалится.</p>
      <button class="btn on wide" data-act="confirmRemove" data-id="${b.dataset.id}">Удалить</button><button class="btn wide" data-act="close">Отмена</button>`),
  confirmRemove: b => {
    const id = b.dataset.id;
    state.activities = state.activities.filter(a => a.id !== id);
    Object.keys(state.log).forEach(d => { delete state.log[d][id]; if (!Object.keys(state.log[d]).length) delete state.log[d]; });
    save(); closeSheet(); render();
  },
  export: () => openSheet(`<h2>Резервная копия</h2><p class="muted">Скопируйте текст и сохраните, например, в заметках.</p>
      <textarea id="backup" readonly>${esc(JSON.stringify(state))}</textarea>
      <button class="btn primary wide" data-act="copy">Скопировать</button><button class="btn wide" data-act="close">Закрыть</button>`),
  copy: () => {
    const t = $('#backup');
    if (window.Android) Android.copy(t.value); else { t.select(); document.execCommand('copy'); }
    toast('Скопировано');
  },
  import: () => openSheet(`<h2>Восстановление</h2><p class="muted">Вставьте сохранённый текст. Текущие данные будут заменены.</p>
      <textarea id="restore"></textarea>
      <button class="btn primary wide" data-act="restore">Восстановить</button><button class="btn wide" data-act="close">Отмена</button>`),
  restore: () => {
    try {
      const d = JSON.parse($('#restore').value);
      if (!Array.isArray(d.activities) || !Array.isArray(d.period)) throw new Error();
      const safe = d.activities.every(a => /^\w+$/.test(a.id) && /^#[0-9a-f]{6}$/i.test(a.color));
      if (!safe || !d.period.every(x => /^\d{4}-\d\d-\d\d$/.test(x))) throw new Error();
      state = normalize(d); applyTheme(); save(); closeSheet(); render(); toast('Данные восстановлены');
    } catch (e) { toast('Это не похоже на копию'); }
  },
  mode: b => {
    const mode = b.dataset.mode;
    if (mode === 'adult' && !game.adultOk) return openSheet(`<h2>Режим 18+</h2>
      <p class="muted">Откровенные вопросы и задания. Только если вам обоим есть 18 и вы оба согласны.</p>
      <button class="btn on wide" data-act="adultOk">Нам есть 18, продолжить</button><button class="btn wide" data-act="close">Отмена</button>`);
    game.mode = mode; game.card = null; render();
  },
  adultOk: () => { game.adultOk = true; game.mode = 'adult'; game.card = null; closeSheet(); render(); },
  draw: b => draw(b.dataset.type),
  newCard: () => openSheet(`<h2>Своя карточка</h2><textarea id="cardText" maxlength="200" placeholder="Текст вопроса или задания"></textarea>
      <button class="btn primary wide" data-act="addCard" data-type="truth">Добавить как «Правду»</button>
      <button class="btn primary wide" data-act="addCard" data-type="dare">Добавить как «Действие»</button>
      <button class="btn wide" data-act="close">Отмена</button>`),
  addCard: b => {
    const text = $('#cardText').value.trim();
    if (!text) return toast('Введите текст');
    state.custom.push({ mode: game.mode, type: b.dataset.type, text });
    save(); closeSheet(); render();
  },
  delCard: b => { state.custom.splice(Number(b.dataset.i), 1); save(); render(); },
  close: closeSheet
};

// перетаскивание пальцем по нижней панели
// панель чуть отклоняется в сторону, противоположную движению ползунка, и пружинит назад
const bar = $('#tabs'), ids = Object.keys(TABS);
let nudgeTimer;
function nudge(px) {
  if (!px || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  bar.style.translate = px.toFixed(1) + 'px 0';
  clearTimeout(nudgeTimer);
  nudgeTimer = setTimeout(() => { bar.style.translate = '0px 0'; }, 110);
}
function goTab(name) {
  if (name === tab) return;
  const right = Object.keys(TABS).indexOf(name) > Object.keys(TABS).indexOf(tab);
  if (!dragging) nudge(right ? -7 : 7);
  if (arcadeOpen) { Arcade.stop(); Snake.stop(); City.stop(); if (window.Void3D) Void3D.stop(); if (window.Anniv) Anniv.stop(); arcadeOpen = false; }
  if (timersOpen) { timersOpen = false; Timers.unmount(); }
  Us.reset();
  gameOpen = cycleOpen = posesOpen = startOpen = false; start.picked = null; posePlay.card = null; gx.id = null; datesView = null;   // при уходе из раздела карточки закрываются
  tab = name; render(); window.scrollTo(0, 0);
  pour(right);
}
// карточки раздела по очереди «разливаются» со стороны перехода
let pourTimer;
function pour(right) {
  clearTimeout(pourTimer);
  document.querySelectorAll('.pour').forEach(el => el.classList.remove('pour'));
  const page = $('#page-' + tab);
  const items = page.querySelectorAll(':scope > :not(.grid), :scope > .grid > *');
  items.forEach((el, i) => {
    el.style.setProperty('--from', right ? '85%' : '15%');
    el.style.animationDelay = Math.min(i * 35, 175) + 'ms';
    el.classList.add('pour');
  });
  pourTimer = setTimeout(() => items.forEach(el => { el.classList.remove('pour'); el.style.animationDelay = ''; }), 700);
}
let dragging = false, lastPillX = 0;
function follow(e) {
  const r = bar.getBoundingClientRect(), w = (r.width - 12) / ids.length;
  const x = Math.min(Math.max(e.clientX - r.left - 6 - w / 2, 0), w * (ids.length - 1));
  goTab(ids[Math.round(x / w)]);
  $('.pill').style.transform = `translateX(${x / w * 100}%)`;
  nudge(Math.max(-8, Math.min(8, -(x - lastPillX) * 0.5)));   // против движения ползунка
  lastPillX = x;
}
bar.addEventListener('pointerdown', e => {
  lastPillX = ids.indexOf(tab) * (bar.getBoundingClientRect().width - 12) / ids.length;
  dragging = true; bar.setPointerCapture(e.pointerId); bar.classList.add('drag'); follow(e);
});
bar.addEventListener('pointermove', e => { if (dragging) follow(e); });
['pointerup', 'pointercancel'].forEach(type => bar.addEventListener(type, () => {
  if (!dragging) return;
  dragging = false; bar.classList.remove('drag');
  $('.pill').style.transform = `translateX(${ids.indexOf(tab) * 100}%)`;
}));

document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab]');
  if (t) { goTab(t.dataset.tab); return; }
  if (e.target.id === 'shade') return closeSheet();
  const b = e.target.closest('[data-act]');
  if (b) actions[b.dataset.act](b);
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.type !== 'range') return;
  state.cfg[el.dataset.key] = Number(el.value);
  $('#v-' + el.dataset.key).textContent = el.value + ' ' + el.dataset.unit;
  fill(el);
  document.documentElement.style.setProperty('--blur', state.cfg.blur + 'px');
  save();
});
document.addEventListener('change', e => {
  if (e.target.id === 'notifyTime') { if (/^\d\d:\d\d$/.test(e.target.value)) { state.cfg.notifyTime = e.target.value; save(); render(); } return; }
  if (e.target.id === 'wishFiles') { addFiles(e.target.files).then(() => { e.target.value = ''; }); return; }
  if (e.target.id !== 'markDate') return;
  const v = e.target.value;
  markDate = v && v <= today() ? v : today();
  followToday = markDate === today();
  render();
});
document.addEventListener('visibilitychange', () => {   // новый день после паузы
  if (document.hidden) return;
  if (followToday) markDate = selected = today();
  applyTheme();
  updateWidgets();
  if ($('#sheet').hidden) render();
});
// кнопка «Назад» на Android
window.handleBack = () => {
  if (document.documentElement.classList.contains('locked')) return false;   // на экране кода «назад» закрывает приложение
  if (!$('#sheet').hidden) { closeSheet(); return true; }
  if (timersOpen) { actions.closeTimers(); return true; }
  if (datesView) { actions.wishBack(); return true; }
  if (arcadeOpen) { if (City.exitFs && City.exitFs()) return true; if (window.Void3D && Void3D.exitFs()) return true; if (window.Anniv && Anniv.exitFs()) return true; actions.closeArcade(); return true; }
  if (startOpen) { actions.closeStart(); return true; }
  if (gx.id) { actions.closeGx(); return true; }
  if (posesOpen) { actions.closePoses(); return true; }
  if (gameOpen) { actions.closeGame(); return true; }
  if (cycleOpen) { actions.closeCycle(); return true; }
  if (tab === 'us' && Us.back()) return true;
  if (tab !== 'moments') { goTab('moments'); return true; }
  return false;
};
Object.assign(actions, Us.actions);
const syncStart = () => Sync.init({
  items: syncItems, apply: applyRemote, skip: id => id.startsWith('img_') && !IMG.ok,
  changed: () => { persist(); Us.flush(); if ($('#sheet').hidden && !document.activeElement.matches('input,textarea')) render(); },
  status: refreshSyncUI,
  beforeJoin: () => { state.activities = []; }   // набор отметок берём у пары
});
IMG.load().then(() => { render(); syncStart(); updateReminders(); });
applyTheme();
render();
updateWidgets();
