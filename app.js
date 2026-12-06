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
  cfg: { cycle: 28, length: 5, luteal: 14, blur: 18, theme: 'dark', palette: 'violet' },
  custom: []     // свои карточки игры: { mode, type, text }
});

function normalize(d) {
  const base = defaults();
  if (!d || typeof d !== 'object') return base;
  return {
    activities: Array.isArray(d.activities) ? d.activities : base.activities,
    log: d.log || {}, period: Array.isArray(d.period) ? d.period : [],
    cfg: Object.assign(base.cfg, d.cfg),
    custom: Array.isArray(d.custom) ? d.custom.filter(c => c && CARDS[c.mode] && CARDS[c.mode][c.type] && typeof c.text === 'string') : []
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
const THEMES = { light: 'Светлая', dark: 'Тёмная', system: 'Как на телефоне' };
const media = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const cfg = state.cfg;
  if (!PALETTES[cfg.palette]) cfg.palette = 'violet';
  if (!THEMES[cfg.theme]) cfg.theme = 'dark';
  // в приложении тему телефона сообщает Android, в браузере — media-запрос
  const systemDark = window.Android && Android.systemDark ? Android.systemDark() : media.matches;
  const dark = cfg.theme === 'system' ? systemDark : cfg.theme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.palette = cfg.palette;
  if (window.Android && Android.setBars) Android.setBars(dark, dark ? PALETTES[cfg.palette][3] : '#f4f0fb');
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
  updateWidgets();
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
  m.cfg = jstr({ cycle: state.cfg.cycle, length: state.cfg.length, luteal: state.cfg.luteal });
  return m;
}
function applyRemote(id, val) {
  const kind = id.split('_')[0], key = id.slice(kind.length + 1);
  let v = null; try { v = val === null ? null : JSON.parse(val); } catch (e) { return; }
  if (kind === 'act') {
    if (!/^\w+$/.test(key)) return;
    state.activities = state.activities.filter(a => a.id !== key);
    if (v && typeof v.name === 'string' && /^#[0-9a-f]{6}$/i.test(v.color))
      state.activities.push({ id: key, name: v.name.slice(0, 30), icon: String(v.icon || '⭐').slice(0, 8), color: v.color });
    state.activities.sort((a, b) => ordOf(a.id) - ordOf(b.id));
  } else if (kind === 'log' && DATE_RE.test(key)) {
    const day = {};
    if (v && typeof v === 'object') Object.keys(v).forEach(k => { if (/^\w+$/.test(k) && Number(v[k]) > 0) day[k] = Math.min(999, Number(v[k])); });
    if (Object.keys(day).length) state.log[key] = day; else delete state.log[key];
  } else if (kind === 'per' && DATE_RE.test(key)) {
    state.period = state.period.filter(d => d !== key);
    if (v) state.period.push(key);
  } else if (kind === 'card') {
    state.custom = state.custom.filter(c => cardId(c) !== key);
    if (v && CARDS[v.mode] && CARDS[v.mode][v.type] && typeof v.text === 'string') state.custom.push({ mode: v.mode, type: v.type, text: v.text.slice(0, 200) });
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
    activities: state.activities, log, next: expected || '',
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

function renderMoments() {
  const month = markDate.slice(0, 7);
  const count = id => Object.keys(state.log).filter(d => d.startsWith(month)).reduce((s, d) => s + (state.log[d][id] || 0), 0);
  const day = state.log[markDate] || {};
  const done = state.activities.filter(a => day[a.id]);
  $('#page-moments').innerHTML = `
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
    const dots = state.activities.filter(a => (state.log[d] || {})[a.id]).slice(0, 4)
      .map(a => `<i class="dot" style="--c:${a.color}"></i>`).join('');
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
        ${state.activities.map(a => `<span><i class="dot" style="--c:${a.color}"></i>${esc(a.name)}</span>`).join('')}
      </div></div>
    <div class="glass card"><h2>${nice(selected)}</h2>
      ${notes.length ? `<p class="muted">${notes.join(' · ')}</p>` : ''}
      ${future ? '<p class="muted">Будущие дни отметить нельзя.</p>' : `
      <button class="btn wide ${marked ? 'on' : ''}" data-act="period">${marked ? '🩸 Месячные отмечены — убрать' : '🩸 Отметить месячные'}</button>
      ${state.activities.filter(a => day[a.id]).map(a => entry(a, day[a.id], selected)).join('')}
      <div class="chips">${state.activities.map(a => `<button class="btn" data-act="add" data-id="${a.id}">+ ${esc(a.icon)} ${esc(a.name)}</button>`).join('')}</div>`}
    </div>
    <div class="glass card"><h2>Прогноз</h2>${stats}</div>`;
}

const slider = (key, label, min, max, unit) => `<div class="slider"><label for="s-${key}"><span>${label}</span><b id="v-${key}">${state.cfg[key]} ${unit}</b></label>
  <input type="range" id="s-${key}" data-key="${key}" data-unit="${unit}" min="${min}" max="${max}" value="${state.cfg[key]}"></div>`;
function fill(el) { el.style.setProperty('--p', (el.value - el.min) / (el.max - el.min) * 100 + '%'); }

function renderSettings() {
  $('#page-settings').innerHTML = `
    <button class="glass card opener" data-act="syncOpen"><span class="ico">💞</span>
      <span class="grow"><strong>Пара и синхронизация</strong><small id="syncStatus">${esc(Sync.statusText())}</small></span><b>›</b></button>
    <div class="glass card"><h2>Оформление</h2>
      <div class="seg three">${Object.entries(THEMES).map(([k, n]) => `<button class="btn ${state.cfg.theme === k ? 'primary' : ''}" data-act="theme" data-value="${k}">${n}</button>`).join('')}</div>
      <div class="swatches">${Object.entries(PALETTES).map(([k, p]) => `<button class="${state.cfg.palette === k ? 'sel' : ''}" data-act="palette" data-value="${k}"><i style="--x:${p[1]};--y:${p[2]}"></i>${p[0]}</button>`).join('')}</div></div>
    ${cycleOpen ? `<div class="glass card"><h2>Цикл</h2>
      ${slider('cycle', 'Длина цикла', 21, 45, 'дн.')}${slider('length', 'Длина месячных', 2, 10, 'дн.')}${slider('luteal', 'Лютеиновая фаза', 10, 16, 'дн.')}
      <p class="muted">Когда накопятся два начала месячных, длина цикла будет считаться по отметкам.</p>
      <button class="btn primary wide" data-act="closeCycle">Готово</button></div>`
    : `<button class="glass card opener" data-act="openCycle"><span class="ico">🩸</span>
      <span class="grow"><strong>Настройки цикла</strong><small>Нажмите, чтобы изменить</small></span><b>›</b></button>`}
    <div class="glass card"><h2>Стекло</h2>${slider('blur', 'Размытие панели и окон', 0, 30, 'px')}</div>
    <div class="glass card"><h2>Мои отметки</h2>
      ${state.activities.map(a => `<div class="row entry"><i class="dot" style="--c:${a.color}"></i><span class="grow">${esc(a.icon)} ${esc(a.name)}</span>
        <button class="del" aria-label="Удалить" data-act="remove" data-id="${a.id}">✕</button></div>`).join('')}
      <button class="btn wide" data-act="new">➕ Новая отметка</button></div>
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
let gameOpen = false, cycleOpen = false;
function renderGames() {
  if (!gameOpen) {
    $('#page-games').innerHTML = `
    <button class="glass card opener" data-act="openGame"><span class="ico">🎲</span>
      <span class="grow"><strong>Правда или действие</strong><small>Обычный режим и 18+</small></span><b>›</b></button>`;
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

const TABS = { moments: 'Моменты', calendar: 'Календарь', games: 'Игры', settings: 'Настройки' };
function render() {
  const names = TABS;
  $('#title').textContent = names[tab];
  $('#subtitle').textContent = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  Object.keys(names).forEach(n => $('#page-' + n).hidden = n !== tab);
  $('.pill').style.transform = `translateX(${Object.keys(names).indexOf(tab) * 100}%)`;
  document.documentElement.style.setProperty('--blur', state.cfg.blur + 'px');
  ({ moments: renderMoments, calendar: renderCalendar, games: renderGames, settings: renderSettings })[tab]();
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
let working = false;
async function guard(fn) {
  if (working) return toast('Подождите…');
  working = true;
  try { await fn(); } catch (e) { toast(Sync.ruErr(e)); } finally { working = false; }
}
const actions = {
  syncOpen: () => openSheet(syncSheet()),
  authGo: b => guard(async () => {
    const e = $('#syEmail').value.trim(), p = $('#syPass').value;
    if (!e || !p) return toast('Введите почту и пароль');
    await (b.dataset.mode === 'up' ? Sync.signUp(e, p) : Sync.signIn(e, p));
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
  openGame: () => { gameOpen = true; render(); pour(true); },
  closeGame: () => { gameOpen = false; render(); pour(false); },
  openCycle: () => { cycleOpen = true; render(); },
  closeCycle: () => { cycleOpen = false; render(); },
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
function goTab(name) {
  if (name === tab) return;
  const right = Object.keys(TABS).indexOf(name) > Object.keys(TABS).indexOf(tab);
  gameOpen = cycleOpen = false;   // при уходе из раздела карточки закрываются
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
const bar = $('#tabs'), ids = Object.keys(TABS);
let dragging = false;
function follow(e) {
  const r = bar.getBoundingClientRect(), w = (r.width - 12) / ids.length;
  const x = Math.min(Math.max(e.clientX - r.left - 6 - w / 2, 0), w * (ids.length - 1));
  goTab(ids[Math.round(x / w)]);
  $('.pill').style.transform = `translateX(${x / w * 100}%)`;
}
bar.addEventListener('pointerdown', e => {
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
  if (!$('#sheet').hidden) { closeSheet(); return true; }
  if (gameOpen) { actions.closeGame(); return true; }
  if (cycleOpen) { actions.closeCycle(); return true; }
  if (tab !== 'moments') { goTab('moments'); return true; }
  return false;
};
Sync.init({
  items: syncItems, apply: applyRemote,
  changed: () => { persist(); if ($('#sheet').hidden && !document.activeElement.matches('input,textarea')) render(); },
  status: refreshSyncUI,
  beforeJoin: () => { state.activities = []; }   // набор отметок берём у пары
});
applyTheme();
render();
updateWidgets();
