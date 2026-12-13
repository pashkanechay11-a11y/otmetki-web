/* Вкладка «Вместе»: общие желания, дневник, капсулы времени, мечты, призы, итоги года, лента событий.
   Всё, кроме ленты и счётчиков игр, синхронизируется с партнёром через общий механизм приложения.
   Скрытие чужих ответов (желания, дневник, капсулы) работает в интерфейсе: на телефон партнёра данные приходят зашифрованными. */
const Us = (() => {
  const MOODS = ['😍', '🙂', '😐', '😔', '😡'];
  const DREAM_PRESETS = [['✈️', 'Путешествие'], ['🏠', 'Дом'], ['🎁', 'Покупка'], ['🎯', 'Попробовать'], ['📚', 'Научиться'], ['🍽️', 'Еда']];
  const GAMES = ['Love Drive', 'Змейка', 'Правда или действие', 'Знаешь ли ты меня?', 'Другое'];
  const ID = /^\w+$/, DATE = /^\d{4}-\d\d-\d\d$/;
  const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  const uidOk = k => typeof k === 'string' && ID.test(k) && k.length <= 64;

  const blank = () => ({ fan: {}, diary: {}, caps: [], dreams: [], prz: [], ghost: {}, feed: [], seen: 0, stats: { drive: 0, snake: 0, total: 0 } });
  function clean(u) {
    const o = blank(); if (!u || typeof u !== 'object') return o;
    if (u.fan && typeof u.fan === 'object') Object.keys(u.fan).forEach(k => { if (uidOk(k) && Array.isArray(u.fan[k])) o.fan[k] = u.fan[k].filter(x => /^[na]\d+$/.test(x)).slice(0, 200); });
    if (u.diary && typeof u.diary === 'object') Object.keys(u.diary).forEach(d => {
      if (!DATE.test(d) || !u.diary[d] || typeof u.diary[d] !== 'object') return;
      Object.keys(u.diary[d]).forEach(k => {
        const e = u.diary[d][k];
        if (uidOk(k) && e && typeof e.t === 'string') (o.diary[d] = o.diary[d] || {})[k] = { t: e.t.slice(0, 800), m: MOODS.includes(e.m) ? e.m : '🙂' };
      });
    });
    const arr = a => Array.isArray(a) ? a : [];
    o.caps = arr(u.caps).filter(c => c && ID.test(c.id) && DATE.test(c.date) && typeof c.text === 'string').map(c =>
      ({ id: c.id, from: uidOk(c.from) ? c.from : 'local', to: c.to === 'both' ? 'both' : 'partner', date: c.date, text: c.text.slice(0, 2000), made: Number(c.made) || 0 })).slice(0, 200);
    o.dreams = arr(u.dreams).filter(d => d && ID.test(d.id) && typeof d.t === 'string' && d.t).map(d =>
      ({ id: d.id, by: uidOk(d.by) ? d.by : 'local', t: d.t.slice(0, 120), ico: str(d.ico, 8) || '✨', done: DATE.test(d.done) ? d.done : '' })).slice(0, 300);
    o.prz = arr(u.prz).filter(p => p && ID.test(p.id) && DATE.test(p.date)).map(p =>
      ({ id: p.id, by: uidOk(p.by) ? p.by : 'local', who: p.who === 'other' ? 'other' : 'me', game: str(p.game, 40), wish: str(p.wish, 160), date: p.date, done: !!p.done })).slice(0, 400);
    if (u.ghost && typeof u.ghost === 'object') Object.keys(u.ghost).forEach(k => {
      const g = u.ghost[k];
      if (uidOk(k) && g && typeof g.p === 'string' && g.p.length < 12000) o.ghost[k] = { score: Number(g.score) || 0, theme: str(g.theme, 12), p: g.p };
    });
    o.feed = arr(u.feed).filter(f => f && typeof f.text === 'string').map(f => ({ t: Number(f.t) || 0, ico: str(f.ico, 8), text: f.text.slice(0, 160) })).slice(0, 40);
    o.seen = Number(u.seen) || 0;
    if (u.stats && typeof u.stats === 'object') ['drive', 'snake', 'total'].forEach(k => { o.stats[k] = Math.max(0, Number(u.stats[k]) || 0); });
    return o;
  }

  // ---- кто есть кто ----
  const U = () => state.us;
  const me = () => myKey();
  const isMe = k => k === me() || k === 'local';
  const otherKeys = o => Object.keys(o).filter(k => !isMe(k));
  const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const paired = () => Sync.info().paired;
  const daysTo = d => Cycle.toNum(d) - Cycle.toNum(today());
  function migrate(uid) {
    if (!uid) return;
    const u = U(), mv = o => { if (o.local) { o[uid] = o[uid] || o.local; delete o.local; } };
    mv(u.fan); mv(u.ghost);
    Object.keys(u.diary).forEach(d => mv(u.diary[d]));
    u.caps.forEach(c => { if (c.from === 'local') c.from = uid; });
    u.dreams.forEach(c => { if (c.by === 'local') c.by = uid; });
    u.prz.forEach(c => { if (c.by === 'local') c.by = uid; });
  }

  // ---- синхронизация ----
  function items(m) {
    const u = U();
    Object.keys(u.fan).forEach(k => { if (k !== 'local' && u.fan[k].length) m['fan_' + k] = jstr({ ids: u.fan[k] }); });
    Object.keys(u.diary).forEach(d => Object.keys(u.diary[d]).forEach(k => { if (k !== 'local') m['dia_' + d + '_' + k] = jstr(u.diary[d][k]); }));
    u.caps.forEach(c => { if (c.from !== 'local') m['cap_' + c.id] = jstr({ from: c.from, to: c.to, date: c.date, text: c.text, made: c.made }); });
    u.dreams.forEach(d => { if (d.by !== 'local') m['drm_' + d.id] = jstr({ by: d.by, t: d.t, ico: d.ico, done: d.done }); });
    u.prz.forEach(p => { if (p.by !== 'local') m['prz_' + p.id] = jstr({ by: p.by, who: p.who, game: p.game, wish: p.wish, date: p.date, done: p.done }); });
    Object.keys(u.ghost).forEach(k => { if (k !== 'local') m['gst_' + k] = jstr(u.ghost[k]); });
  }

  // события о партнёре: копятся при загрузке и показываются одним пакетом
  let pending = [];
  function ev(ico, text) { pending.push({ t: Date.now(), ico, text }); }
  function matches(cat) {
    const mine = new Set(U().fan[me()] || U().fan.local || []), theirs = new Set(otherKeys(U().fan).flatMap(k => U().fan[k]));
    return FANTASIES[cat].filter(f => mine.has(f[0]) && theirs.has(f[0]));
  }
  const allMatches = () => matches('normal').length + matches('adult').length;
  function apply(kind, key, v) {
    const u = U();
    if (kind === 'fan' && uidOk(key)) {
      const before = allMatches();
      if (v && Array.isArray(v.ids)) u.fan[key] = v.ids.filter(x => /^[na]\d+$/.test(x)).slice(0, 200); else delete u.fan[key];
      if (!isMe(key) && allMatches() > before) ev('💫', 'Новые совпадения в общих желаниях: ' + (allMatches() - before));
    } else if (kind === 'dia') {
      const d = key.slice(0, 10), k = key.slice(11);
      if (!DATE.test(d) || !uidOk(k)) return true;
      const had = u.diary[d] && u.diary[d][k];
      if (v && typeof v.t === 'string') {
        (u.diary[d] = u.diary[d] || {})[k] = { t: v.t.slice(0, 800), m: MOODS.includes(v.m) ? v.m : '🙂' };
        if (!isMe(k) && !had && Cycle.toNum(today()) - Cycle.toNum(d) <= 1) ev('📓', 'Партнёр написал(а) в дневнике');
      } else if (u.diary[d]) { delete u.diary[d][k]; if (!Object.keys(u.diary[d]).length) delete u.diary[d]; }
    } else if (kind === 'cap' && ID.test(key)) {
      const had = u.caps.some(c => c.id === key);
      u.caps = u.caps.filter(c => c.id !== key);
      if (v && DATE.test(v.date) && typeof v.text === 'string') {
        const c = { id: key, from: uidOk(v.from) ? v.from : 'local', to: v.to === 'both' ? 'both' : 'partner', date: v.date, text: v.text.slice(0, 2000), made: Number(v.made) || 0 };
        u.caps.push(c);
        if (!had && !isMe(c.from)) ev('💌', 'Для вас оставили капсулу времени, откроется ' + fmtDay(c.date));
      }
    } else if (kind === 'drm' && ID.test(key)) {
      const old = u.dreams.find(d => d.id === key);
      u.dreams = u.dreams.filter(d => d.id !== key);
      if (v && typeof v.t === 'string' && v.t) {
        const d = { id: key, by: uidOk(v.by) ? v.by : 'local', t: v.t.slice(0, 120), ico: str(v.ico, 8) || '✨', done: DATE.test(v.done) ? v.done : '' };
        u.dreams.push(d);
        if (!isMe(d.by) && !old) ev('✨', 'Новая мечта: ' + d.t);
        else if (old && !old.done && d.done) ev('🎉', 'Мечта сбылась: ' + d.t);
      }
    } else if (kind === 'prz' && ID.test(key)) {
      const had = u.prz.some(p => p.id === key);
      u.prz = u.prz.filter(p => p.id !== key);
      if (v && DATE.test(v.date)) {
        const p = { id: key, by: uidOk(v.by) ? v.by : 'local', who: v.who === 'other' ? 'other' : 'me', game: str(v.game, 40), wish: str(v.wish, 160), date: v.date, done: !!v.done };
        u.prz.push(p);
        if (!had && !isMe(p.by)) ev('🏆', 'Записана победа: ' + (p.who === 'me' ? 'партнёр' : 'вы') + (p.wish ? ' · ' + p.wish : ''));
      }
    } else if (kind === 'gst' && uidOk(key)) {
      if (v && typeof v.p === 'string' && v.p.length < 12000) u.ghost[key] = { score: Number(v.score) || 0, theme: str(v.theme, 12), p: v.p }; else delete u.ghost[key];
    } else return false;
    return true;
  }
  // увеличение отметок партнёра: «✨ Готовим вместе»
  function logChange(date, oldDay, newDay) {
    if (Cycle.toNum(today()) - Cycle.toNum(date) > 1) return;
    const names = Object.keys(newDay).filter(id => (newDay[id] || 0) > ((oldDay || {})[id] || 0))
      .map(id => { const a = state.activities.find(x => x.id === id); return a ? a.icon + ' ' + a.name : ''; }).filter(Boolean);
    if (names.length) ev('✨', 'Отмечен момент: ' + names.slice(0, 2).join(', '));
  }
  function flush() {
    if (!pending.length) return;
    const list = pending; pending = [];
    const items = list.length > 6 ? [{ t: Date.now(), ico: '🔄', text: 'Синхронизировано обновлений: ' + list.length }] : list;
    const u = U(); u.feed = items.concat(u.feed).slice(0, 40);
    badge();
    const last = items[0];
    if (document.hidden) { if (state.cfg.partnerNotify && window.Android && Android.notifyNow) Android.notifyNow('Наши моменты', last.ico + ' ' + last.text); }
    else toast(last.ico + ' ' + last.text);
    if (view === 'feed') u.seen = Date.now();
  }
  const unread = () => U().feed.filter(f => f.t > U().seen).length;
  function badge() { const b = document.querySelector('#tabs [data-tab=us]'); if (b) b.classList.toggle('dot', unread() > 0 && view !== 'feed'); }

  // напоминание в день, когда откроется капсула
  function reminders(push) {
    U().caps.filter(c => (c.to === 'both' || !isMe(c.from)) && daysTo(c.date) >= 0)
      .forEach(c => push(c.date, 0, '💌 Капсула времени открылась', 'Прочтите письмо, которое вам оставили.'));
  }

  // ---- интерфейс ----
  let view = null, fanTab = 'normal', diaDate = null, diaText = null, diaTextDate = null, diaMood = null, drmIco = '✨', year = new Date().getFullYear();
  const draft = { game: 'Love Drive', who: 'me', wish: '' };
  const capDraft = { text: '', date: '', to: 'partner' };
  const head = (t, back) => `<div class="row head"><button class="btn round" data-act="usBack" aria-label="Назад">‹</button><h2 class="grow">${t}</h2>${back || ''}</div>`;
  const opener = (ico, t, sub, act, data) => `<button class="glass card opener" data-act="${act}" ${data || ''}><span class="ico">${ico}</span>
    <span class="grow"><strong>${t}</strong><small>${sub}</small></span><b>›</b></button>`;
  const pairHint = () => paired() ? '' : `<div class="glass card"><p class="muted">Чтобы разделы работали вдвоём, подключите пару: Настройки → «Пара и синхронизация».</p>
    <button class="btn wide" data-act="syncOpen">Подключить пару</button></div>`;

  // серия дней, в которые вы писали в дневник
  function streak() {
    let n = 0, d = Cycle.toNum(today());
    if (!(U().diary[Cycle.toStr(d)] || {})[me()] && !(U().diary[Cycle.toStr(d)] || {}).local) d--;
    for (; ; d--) { const e = U().diary[Cycle.toStr(d)]; if (e && (e[me()] || e.local)) n++; else break; }
    return n;
  }
  const mineEntry = d => { const e = U().diary[d] || {}; return e[me()] || e.local || null; };
  const theirEntry = d => { const e = U().diary[d] || {}, k = otherKeys(e)[0]; return k ? e[k] : null; };
  const score = () => {
    const a = { me: 0, other: 0, wk: { me: 0, other: 0 } }, from = Cycle.toStr(Cycle.toNum(today()) - 6);
    U().prz.forEach(p => { const w = isMe(p.by) ? p.who : p.who === 'me' ? 'other' : 'me'; a[w]++; if (p.date >= from) a.wk[w]++; });
    return a;
  };
  const winner = p => isMe(p.by) ? p.who : p.who === 'me' ? 'other' : 'me';

  function menu() {
    const u = U(), sc = score(), dreams = u.dreams, done = dreams.filter(d => d.done).length;
    const lockedForMe = u.caps.filter(c => (c.to === 'both' || !isMe(c.from)) && daysTo(c.date) > 0).length;
    const n = unread();
    return pairHint() +
      opener('💫', 'Общие желания', allMatches() ? 'Совпадений: ' + allMatches() : 'Отмечайте тайно, видны только совпадения', 'usOpen', 'data-v="fan"') +
      opener('📓', 'Дневник вдвоём', streak() ? 'Серия: ' + streak() + ' дн.' : 'Одна запись в день', 'usOpen', 'data-v="diary"') +
      opener('💌', 'Капсула времени', lockedForMe ? 'Ждёт открытия: ' + lockedForMe : 'Письмо, которое откроется в нужный день', 'usOpen', 'data-v="caps"') +
      opener('✨', 'Копилка мечт', dreams.length ? 'Сбылось ' + done + ' из ' + dreams.length : 'Что мы хотим успеть', 'usOpen', 'data-v="dreams"') +
      opener('🏆', 'Счёт и призы', sc.me + sc.other ? 'Счёт ' + sc.me + ' : ' + sc.other : 'Желания победителей', 'usOpen', 'data-v="prz"') +
      opener('📊', 'Итоги года', 'Ваш год в цифрах', 'usOpen', 'data-v="year"') +
      opener('🔔', 'Что нового', n ? 'Новых событий: ' + n : 'Лента действий партнёра', 'usOpen', 'data-v="feed"');
  }

  function fanView() {
    const adultOk = game.adultOk, cat = fanTab === 'adult' && adultOk ? 'adult' : 'normal';
    const mine = new Set(U().fan[me()] || U().fan.local || []), mt = matches(cat), theirsAny = otherKeys(U().fan).some(k => U().fan[k].length);
    return head('💫 Общие желания') + pairHint() + `
      <div class="seg"><button class="btn ${cat === 'normal' ? 'primary' : ''}" data-act="fanTab" data-t="normal">Обычные</button>
        <button class="btn ${cat === 'adult' ? 'on' : ''}" data-act="fanTab" data-t="adult">🔥 18+</button></div>
      <div class="glass card"><h2>Совпало: ${mt.length}</h2>
        ${mt.length ? mt.map(f => `<div class="row entry"><span class="grow">💞 ${esc(f[1])}</span></div>`).join('')
          : `<p class="muted">${theirsAny ? 'Пока нет совпадений. Отметьте больше идей.' : paired() ? 'Партнёр ещё не отметил свои идеи. Совпадения появятся, когда отметит.' : 'Совпадения появятся, когда вы подключите пару и партнёр отметит свои идеи.'}</p>`}
        <p class="muted" style="margin-top:8px">Показываются только идеи, которые отметили оба. Отметка ничего не обещает: просто обсудите это при случае.</p></div>
      <div class="glass card"><h2>Что мне интересно</h2>
        ${FANTASIES[cat].map(f => `<button class="row entry rowbtn" data-act="fanToggle" data-id="${f[0]}"><span class="grow">${esc(f[1])}</span><span class="${mine.has(f[0]) ? '' : 'muted'}">${mine.has(f[0]) ? '✅' : '○'}</span></button>`).join('')}</div>`;
  }

  function diaryView() {
    const t = today(), yd = Cycle.toStr(Cycle.toNum(t) - 1), d = diaDate || t, mine = mineEntry(d), their = theirEntry(d);
    if (diaText === null || diaTextDate !== d) { diaText = mine ? mine.t : ''; diaTextDate = d; diaMood = mine ? mine.m : '🙂'; }
    const dates = Object.keys(U().diary).filter(x => x !== d).sort().reverse().slice(0, 8);
    return head('📓 Дневник вдвоём') + pairHint() + `
      <div class="seg"><button class="btn ${d === t ? 'primary' : ''}" data-act="diaDate" data-d="${t}">Сегодня</button>
        <button class="btn ${d === yd ? 'primary' : ''}" data-act="diaDate" data-d="${yd}">Вчера</button></div>
      <div class="glass card"><h2>${fmtDay(d)} · за что благодарен(на)?</h2>
        <div class="moods">${MOODS.map(m => `<button class="btn ${diaMood === m ? 'primary' : ''}" data-act="diaMood" data-m="${m}">${m}</button>`).join('')}</div>
        <textarea id="diaText" rows="4" maxlength="800" placeholder="Как прошёл день? Что порадовало?" oninput="Us.set('text', this.value)">${esc(diaText)}</textarea>
        <button class="btn primary wide" data-act="diaSave">Сохранить</button>
        ${streak() ? `<p class="muted" style="margin-top:8px">🔥 Серия: ${streak()} дн. подряд</p>` : ''}</div>
      <div class="glass card"><h2>Запись партнёра</h2>
        ${!mine ? '<p class="muted">Напишите свою запись за этот день, чтобы увидеть запись партнёра.</p>'
          : their ? `<p><span style="font-size:22px">${their.m}</span> ${esc(their.t).replace(/\n/g, '<br>')}</p>` : '<p class="muted">Партнёр ещё не написал(а) за этот день.</p>'}</div>
      ${dates.length ? `<div class="glass card"><h2>Прошлые дни</h2>${dates.map(x => {
        const a = mineEntry(x), b = a ? theirEntry(x) : null;
        return `<div class="entry"><strong>${fmtDay(x)}</strong> ${a ? a.m + ' ' + esc(a.t.slice(0, 80)) : '<span class="muted">без вашей записи</span>'}
          ${b ? `<br><span class="muted">Партнёр: ${b.m} ${esc(b.t.slice(0, 80))}</span>` : ''}</div>`;
      }).join('')}</div>` : ''}`;
  }

  function capsView() {
    const t = today(), mineC = U().caps.filter(c => isMe(c.from)), forMe = U().caps.filter(c => c.to === 'both' || !isMe(c.from));
    const row = (c, own) => {
      const open = daysTo(c.date) <= 0;
      return `<button class="row entry rowbtn" data-act="capOpen" data-id="${c.id}"><span class="grow">${open ? '📬' : '🔒'} ${own ? 'От вас · ' : ''}${c.to === 'both' && own ? 'для вас обоих' : ''}
        <small class="muted" style="display:block">${open ? 'открыта ' + fmtDay(c.date) : 'откроется ' + fmtDay(c.date) + ' · ' + when(daysTo(c.date))}</small></span><span class="muted">›</span></button>`;
    };
    const ids = new Set();
    const list = (arr, own) => arr.filter(c => !ids.has(c.id)).sort((a, b) => a.date.localeCompare(b.date)).map(c => { ids.add(c.id); return row(c, own); }).join('');
    const a = list(forMe.filter(c => !isMe(c.from)), false), b = list(mineC, true);
    return head('💌 Капсула времени') + pairHint() + `
      <button class="btn primary wide" data-act="capNew" style="margin-bottom:12px">✉️ Новая капсула</button>
      <div class="glass card"><h2>Для вас</h2>${a || '<p class="muted">Пока нет писем от партнёра.</p>'}</div>
      <div class="glass card"><h2>Оставленные вами</h2>${b || '<p class="muted">Напишите письмо, которое откроется в годовщину или в день рождения.</p>'}</div>`;
  }

  function dreamsView() {
    const ds = U().dreams.slice().sort((a, b) => a.id.localeCompare(b.id)), open = ds.filter(d => !d.done), done = ds.filter(d => d.done);
    const row = d => `<div class="row entry"><button class="rowbtn grow" data-act="drmToggle" data-id="${d.id}" style="text-align:left">
      <span>${d.done ? '✅' : d.ico}</span> <span style="${d.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(d.t)}</span>${d.done ? `<small class="muted" style="display:block">сбылось ${fmtDay(d.done)}</small>` : ''}</button>
      <button class="btn round small" data-act="drmDel" data-id="${d.id}" aria-label="Удалить">✕</button></div>`;
    return head('✨ Копилка мечт') + pairHint() + `
      <div class="glass card"><h2>Новая мечта</h2>
        <div class="chips">${DREAM_PRESETS.map(p => `<button class="btn ${drmIco === p[0] ? 'primary' : ''}" data-act="drmIco" data-i="${p[0]}">${p[0]} ${p[1]}</button>`).join('')}</div>
        <input type="text" id="drmText" maxlength="120" placeholder="Например: увидеть северное сияние" style="margin-top:10px">
        <button class="btn primary wide" data-act="drmAdd">Добавить</button></div>
      <div class="glass card"><h2>Хотим успеть${ds.length ? ' · сбылось ' + done.length + ' из ' + ds.length : ''}</h2>${open.map(row).join('') || '<p class="muted">Список пуст. Добавьте первую мечту.</p>'}</div>
      ${done.length ? `<div class="glass card"><h2>Сбылось 🎉</h2>${done.map(row).join('')}</div>` : ''}`;
  }

  function przView() {
    const sc = score(), ps = U().prz.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    const open = ps.filter(p => !p.done && p.wish), fin = ps.filter(p => p.done || !p.wish).slice(0, 10);
    const row = p => `<div class="row entry"><span class="grow">${winner(p) === 'me' ? '🏆 Я' : '🏆 Партнёр'} · ${esc(p.game || 'игра')} · ${fmtDay(p.date)}
      ${p.wish ? `<small style="display:block">«${esc(p.wish)}»</small>` : ''}</span>
      ${p.wish && !p.done ? `<button class="btn small primary" data-act="przDone" data-id="${p.id}">Исполнено</button>` : ''}
      <button class="btn round small" data-act="przDel" data-id="${p.id}" aria-label="Удалить">✕</button></div>`;
    return head('🏆 Счёт и призы') + pairHint() + `
      <div class="glass card scoreboard"><div><b>${sc.me}</b><span>Я</span></div><i>:</i><div><b>${sc.other}</b><span>Партнёр</span></div>
        <p class="muted" style="grid-column:1/-1;text-align:center">За неделю: ${sc.wk.me} : ${sc.wk.other}</p></div>
      <button class="btn primary wide" data-act="przNew" style="margin-bottom:12px">🏆 Записать победу</button>
      <div class="glass card"><h2>Желания к исполнению</h2>${open.map(row).join('') || '<p class="muted">Всё исполнено. Победитель может загадать новое.</p>'}</div>
      ${fin.length ? `<div class="glass card"><h2>История</h2>${fin.map(row).join('')}</div>` : ''}`;
  }

  // ---- итоги года ----
  function recap(y) {
    const pre = y + '-', u = U(), out = [], per = {}, months = Array(12).fill(0);
    let moments = 0;
    Object.keys(state.log).filter(d => d.startsWith(pre)).forEach(d => Object.entries(state.log[d]).forEach(([id, n]) => { moments += n; per[id] = (per[id] || 0) + n; months[+d.slice(5, 7) - 1] += n; }));
    const topId = Object.keys(per).sort((a, b) => per[b] - per[a])[0], top = topId && state.activities.find(a => a.id === topId);
    const best = months.indexOf(Math.max(...months)), mname = new Date(y, best, 1).toLocaleDateString('ru-RU', { month: 'long' });
    out.push({ ico: '✨', title: 'Моменты', big: moments, sub: moments ? (top ? 'чаще всего: ' + top.icon + ' ' + top.name + ' (' + per[topId] + ')' : '') + (months[best] ? ' · лучший месяц: ' + mname : '') : 'Отметьте первые моменты, и они попадут сюда' });
    if (state.together) {
      const t = Cycle.together(state.together, today());
      const marks = Cycle.upcoming(state.together, y + '-01-01', 80).filter(e => e.date.startsWith(pre) && e.date <= today());
      out.push({ ico: '💞', title: 'Вместе', big: t.days > 0 ? t.days : 0, sub: 'дней вместе · ' + Cycle.durationText(t) + (marks.length ? ' · в этом году: ' + marks.map(e => e.label).join(', ') : '') });
    }
    const myDays = Object.keys(u.diary).filter(d => d.startsWith(pre) && mineEntry(d)), both = myDays.filter(d => theirEntry(d));
    out.push({ ico: '📓', title: 'Дневник', big: myDays.length, sub: myDays.length ? 'ваших записей · вместе с партнёром в ' + both.length + ' днях' : 'В следующем году пишите чаще 🙂' });
    const dd = u.dreams.filter(d => d.done && d.done.startsWith(pre));
    out.push({ ico: '🎉', title: 'Мечты', big: dd.length, sub: u.dreams.length ? 'сбылось в этом году · всего мечт: ' + u.dreams.length + (dd[0] ? ' · первая: ' + dd[0].t : '') : 'Заведите копилку мечт' });
    const pz = u.prz.filter(p => p.date.startsWith(pre)), w = { me: 0, other: 0 };
    pz.forEach(p => { w[winner(p)]++; });
    out.push({ ico: '🏆', title: 'Игры', big: w.me + ' : ' + w.other, sub: 'счёт побед (я : партнёр) · игр в Love Drive и «Змейку» на этом телефоне: ' + (u.stats.drive + u.stats.snake) });
    const caps = u.caps.filter(c => c.made && new Date(c.made).getFullYear() === y).length;
    out.push({ ico: '💌', title: 'Капсулы времени', big: caps, sub: 'писем оставлено в этом году · совпадений в общих желаниях: ' + allMatches() });
    return out;
  }
  const recapText = y => `Наш ${y} год 💞\n` + recap(y).map(s => `${s.ico} ${s.title}: ${s.big}${s.sub ? ' (' + s.sub + ')' : ''}`).join('\n');
  function yearView() {
    const now = new Date().getFullYear(), years = [now, now - 1].filter(y => y === now || Object.keys(state.log).some(d => d.startsWith(y + '-')));
    return head('📊 Итоги года') + (years.length > 1 ? `<div class="seg">${years.map(y => `<button class="btn ${y === year ? 'primary' : ''}" data-act="yearSel" data-y="${y}">${y}</button>`).join('')}</div>` : '') +
      `<div class="slides">${recap(year).map(s => `<div class="slide glass"><span class="ico">${s.ico}</span><h3>${s.title}</h3><b>${s.big}</b><p>${esc(s.sub)}</p></div>`).join('')}</div>
      <p class="muted" style="text-align:center">Листайте вбок →</p>
      <button class="btn primary wide" data-act="yearCopy">Скопировать итоги</button>`;
  }

  function feedView() {
    const f = U().feed;
    return head('🔔 Что нового') + `
      <div class="glass card"><h2>Уведомления о партнёре</h2>
        <p class="muted" style="margin-bottom:8px">Когда партнёр что-то отметит, напишет или добавит, вы увидите это здесь. Если приложение свёрнуто, но ещё работает, придёт и уведомление телефона. Когда приложение полностью закрыто, уведомления не приходят: для этого нужен отдельный сервер.</p>
        <button class="btn wide ${state.cfg.partnerNotify ? 'on' : ''}" data-act="feedNotify">${state.cfg.partnerNotify ? '✓ Уведомления телефона включены' : 'Включить уведомления телефона'}</button></div>
      <div class="glass card"><h2>События</h2>${f.length ? f.map(x => `<div class="entry">${x.ico} ${esc(x.text)}<small class="muted" style="display:block">${new Date(x.t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></div>`).join('') : '<p class="muted">Пока тихо.</p>'}</div>`;
  }

  function render() {
    const el = document.getElementById('page-us'); if (!el) return;
    el.innerHTML = view === 'fan' ? fanView() : view === 'diary' ? diaryView() : view === 'caps' ? capsView() : view === 'dreams' ? dreamsView()
      : view === 'prz' ? przView() : view === 'year' ? yearView() : view === 'feed' ? feedView() : menu();
    if (view === 'feed') { U().seen = Date.now(); persist(); }
    badge();
  }

  const saveR = () => { save(); render(); };
  const sheetClose = '<button class="btn wide" data-act="close">Закрыть</button>';
  const act = {
    usOpen: b => { view = b.dataset.v; if (view === 'diary') diaText = null; render(); },
    usBack: () => { view = null; render(); },
    fanTab: b => {
      if (b.dataset.t === 'adult' && !game.adultOk) return adultSheet('fanAdultOk', '');
      fanTab = b.dataset.t; render();
    },
    fanAdultOk: () => { game.adultOk = true; closeSheet(); fanTab = 'adult'; render(); },
    fanToggle: b => {
      const k = me(), set = new Set(U().fan[k] || []);
      if (set.has(b.dataset.id)) set.delete(b.dataset.id); else set.add(b.dataset.id);
      U().fan[k] = [...set]; if (!U().fan[k].length) delete U().fan[k];
      saveR();
    },
    diaDate: b => { diaDate = b.dataset.d; diaText = null; render(); },
    diaMood: b => { diaMood = b.dataset.m; render(); },
    diaSave: () => {
      const d = diaDate || today(), text = (diaText || '').trim();
      if (!text) return toast('Напишите хоть пару слов');
      (U().diary[d] = U().diary[d] || {})[me()] = { t: text.slice(0, 800), m: diaMood || '🙂' };
      saveR(); toast('Сохранено 💗');
    },
    capNew: () => {
      Object.assign(capDraft, { text: '', date: Cycle.toStr(Cycle.toNum(today()) + 30), to: 'partner' });
      openSheet(`<h2>💌 Новая капсула</h2>
        <textarea id="capText" rows="6" maxlength="2000" placeholder="Что вы хотите сказать в тот день?"></textarea>
        <label class="muted" for="capDate" style="display:block;margin:10px 4px 4px">Когда откроется</label>
        <input type="date" id="capDate" value="${capDraft.date}" min="${Cycle.toStr(Cycle.toNum(today()) + 1)}">
        <div class="seg" style="margin-top:10px"><button class="btn primary" data-act="capTo" data-to="partner" id="capToP">Партнёру</button><button class="btn" data-act="capTo" data-to="both" id="capToB">Нам обоим</button></div>
        <p class="muted" style="margin:8px 4px">До указанного дня письмо скрыто и у вас, и у партнёра. Передумать можно: удалите капсулу.</p>
        <button class="btn primary wide" data-act="capSave">Запечатать</button>${sheetClose}`);
    },
    capTo: b => { capDraft.to = b.dataset.to; $('#capToP').classList.toggle('primary', capDraft.to === 'partner'); $('#capToB').classList.toggle('primary', capDraft.to === 'both'); },
    capSave: () => {
      const text = $('#capText').value.trim(), date = $('#capDate').value;
      if (!text) return toast('Напишите письмо');
      if (!DATE.test(date) || daysTo(date) < 1) return toast('Выберите дату в будущем');
      U().caps.push({ id: rid(), from: me(), to: capDraft.to, date, text: text.slice(0, 2000), made: Date.now() });
      closeSheet(); saveR(); toast('Капсула запечатана 🔒');
    },
    capOpen: b => {
      const c = U().caps.find(x => x.id === b.dataset.id); if (!c) return;
      const open = daysTo(c.date) <= 0;
      openSheet(open ? `<h2>📬 Письмо</h2><p class="muted">Оставлено ${new Date(c.made || Date.now()).toLocaleDateString('ru-RU')} · ${isMe(c.from) ? 'вами' : 'партнёром'}</p>
          <p style="white-space:pre-wrap;margin:10px 0">${esc(c.text)}</p>${isMe(c.from) ? `<button class="btn wide" data-act="capDel" data-id="${c.id}">Удалить</button>` : ''}${sheetClose}`
        : `<h2>🔒 Запечатано</h2><p class="muted">Откроется ${fmtDay(c.date)} (${when(daysTo(c.date))}). Раньше прочитать нельзя.</p>
          ${isMe(c.from) ? `<button class="btn wide" data-act="capDel" data-id="${c.id}">Удалить капсулу</button>` : ''}${sheetClose}`);
    },
    capDel: b => {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Точно? Нажмите ещё раз'; return; }
      U().caps = U().caps.filter(c => c.id !== b.dataset.id); closeSheet(); saveR();
    },
    drmIco: b => { drmIco = b.dataset.i; const t = $('#drmText') ? $('#drmText').value : ''; render(); if ($('#drmText')) $('#drmText').value = t; },
    drmAdd: () => {
      const t = $('#drmText').value.trim(); if (!t) return toast('Напишите мечту');
      U().dreams.push({ id: rid(), by: me(), t: t.slice(0, 120), ico: drmIco, done: '' }); saveR();
    },
    drmToggle: b => {
      const d = U().dreams.find(x => x.id === b.dataset.id); if (!d) return;
      d.done = d.done ? '' : today(); saveR(); if (d.done) toast('🎉 Мечта сбылась!');
    },
    drmDel: b => {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '?'; return; }
      U().dreams = U().dreams.filter(x => x.id !== b.dataset.id); saveR();
    },
    przNew: () => przSheet({}),
    przWish: () => { const w = $('#przWish'); w.value = PRIZE_IDEAS[Math.floor(Math.random() * PRIZE_IDEAS.length)]; draft.wish = w.value; },
    przGame: b => { draft.game = b.dataset.g; document.querySelectorAll('[data-act=przGame]').forEach(x => x.classList.toggle('primary', x === b)); },
    przWho: b => { draft.who = b.dataset.w; document.querySelectorAll('[data-act=przWho]').forEach(x => x.classList.toggle('primary', x === b)); },
    przSave: () => {
      U().prz.push({ id: rid(), by: me(), who: draft.who, game: draft.game, wish: $('#przWish').value.trim().slice(0, 160), date: today(), done: false });
      closeSheet(); saveR(); toast('Победа записана 🏆');
    },
    przDone: b => { const p = U().prz.find(x => x.id === b.dataset.id); if (p) { p.done = true; saveR(); toast('Желание исполнено 💗'); } },
    przDel: b => {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '?'; return; }
      U().prz = U().prz.filter(x => x.id !== b.dataset.id); saveR();
    },
    yearSel: b => { year = +b.dataset.y; render(); },
    yearCopy: () => {
      const text = recapText(year);
      if (window.Android && Android.copy) Android.copy(text); else if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
      toast('Итоги скопированы');
    },
    feedNotify: () => {
      state.cfg.partnerNotify = !state.cfg.partnerNotify; save();
      if (state.cfg.partnerNotify && window.Android && Android.requestNotifications) Android.requestNotifications();
      render();
    }
  };
  function przSheet(pre) {
    Object.assign(draft, { game: pre.game || 'Love Drive', who: pre.who || 'me', wish: '' });
    openSheet(`<h2>🏆 Записать победу</h2>
      <p class="muted" style="margin-bottom:6px">Игра</p><div class="chips">${GAMES.map(g => `<button class="btn ${g === draft.game ? 'primary' : ''}" data-act="przGame" data-g="${g}">${g}</button>`).join('')}</div>
      <p class="muted" style="margin:10px 0 6px">Кто победил</p><div class="seg"><button class="btn ${draft.who === 'me' ? 'primary' : ''}" data-act="przWho" data-w="me">Я</button><button class="btn ${draft.who === 'other' ? 'primary' : ''}" data-act="przWho" data-w="other">Партнёр</button></div>
      <p class="muted" style="margin:10px 0 6px">Желание победителя (можно оставить пустым)</p>
      <input type="text" id="przWish" maxlength="160" placeholder="Например: массаж спины" oninput="Us.set('wish', this.value)">
      <button class="btn wide" data-act="przWish">🎲 Случайная идея</button>
      <button class="btn primary wide" data-act="przSave">Записать</button>${sheetClose}`);
  }

  return {
    blank, clean, items, apply, logChange, flush, reminders, migrate, badge, render,
    actions: act,
    reset: () => { view = null; },
    back: () => { if (!view) return false; view = null; render(); return true; },
    set: (k, v) => { if (k === 'text') diaText = v; else draft[k] = v; },
    recordWin: pre => przSheet(pre || {}),
    ghosts: () => ({ mine: U().ghost[me()] || U().ghost.local || null, theirs: otherKeys(U().ghost).map(k => U().ghost[k])[0] || null }),
    saveGhost: g => { U().ghost[me()] = g; save(); },
    played: (k, score) => { const s = U().stats; s[k] = (s[k] || 0) + 1; s.total = (s.total || 0) + Math.max(0, score | 0); persist(); },
    stats: () => U().stats
  };
})();
