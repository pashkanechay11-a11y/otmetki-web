/* Расчёты цикла. Даты — строки ГГГГ-ММ-ДД, вся арифметика в UTC. */
(function (root) {
  const DAY = 86400000;
  const toNum = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / DAY; };
  const toStr = n => new Date(n * DAY).toISOString().slice(0, 10);

  // Группируем отмеченные дни в периоды; пропуск до 2 дней — тот же период.
  function periods(days) {
    const out = [];
    days.map(toNum).sort((a, b) => a - b).forEach(n => {
      const last = out[out.length - 1];
      if (last && n - last.end <= 3) last.end = n; else out.push({ start: n, end: n });
    });
    return out;
  }

  function forecast(days, cfg, today) {
    const t = toNum(today), list = periods(days.filter(d => toNum(d) <= t));
    const res = { period: new Set(), fertile: new Set(), ovulation: new Set(), next: null,
      nextOvulation: null, cycle: cfg.cycle, measured: 0, cycleDay: null, delay: 0 };
    if (!list.length) return res;
    const gaps = [];
    for (let i = 1; i < list.length; i++) {
      const g = list[i].start - list[i - 1].start;
      if (g >= 18 && g <= 60) gaps.push(g);   // иначе, вероятно, пропущена отметка
    }
    const recent = gaps.slice(-6);
    if (recent.length) res.cycle = Math.round(recent.reduce((a, b) => a + b, 0) / recent.length);
    res.measured = recent.length;

    const last = list[list.length - 1];
    res.cycleDay = t - last.start + 1;
    const expected = last.start + res.cycle;
    res.delay = Math.max(0, t - expected);
    const next = Math.max(expected, t);
    res.next = toStr(next);

    const addOvulation = start => {           // start — начало СЛЕДУЮЩЕГО цикла
      const ov = start - cfg.luteal;
      res.ovulation.add(toStr(ov));
      for (let d = ov - 5; d <= ov + 1; d++) res.fertile.add(toStr(d));
    };
    // прошлые циклы — по фактическим датам
    for (let i = 1; i < list.length; i++) {
      const g = list[i].start - list[i - 1].start;
      if (g >= 18 && g <= 60) addOvulation(list[i].start);
    }
    // остаток текущих месячных, если они ещё идут
    for (let d = Math.max(last.end + 1, t); d < last.start + cfg.length; d++) res.period.add(toStr(d));
    // 12 циклов вперёд
    for (let i = 0; i < 12; i++) {
      const s = next + i * res.cycle;
      addOvulation(s);
      for (let d = 0; d < cfg.length; d++) res.period.add(toStr(s + d));
    }
    addOvulation(next + 12 * res.cycle);
    res.nextOvulation = [...res.ovulation].sort().find(d => toNum(d) >= t) || null;
    return res;
  }
  const leap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  // Ближайший день рождения (сегодня тоже считается). Год 1900 = «год неизвестен».
  function nextBirthday(date, today) {
    const [y, m, d] = date.split('-').map(Number), t = toNum(today), ty = Number(today.slice(0, 4));
    const at = yr => toNum(`${yr}-${String(m).padStart(2, '0')}-${String(m === 2 && d === 29 && !leap(yr) ? 28 : d).padStart(2, '0')}`);
    let n = at(ty); if (n < t) n = at(ty + 1);
    const year = Number(toStr(n).slice(0, 4));
    return { date: toStr(n), days: n - t, age: y > 1900 ? year - y : null };
  }
  // ---- Дни вместе ----
  const pad2 = n => String(n).padStart(2, '0');
  const monthLen = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();   // m: 1..12
  // start + n месяцев; 31-е в коротком месяце превращается в его последний день
  function addMonths(start, n) {
    const [y, m, d] = start.split('-').map(Number), total = y * 12 + (m - 1) + n, ny = Math.floor(total / 12), nm = total % 12 + 1;
    return `${ny}-${pad2(nm)}-${pad2(Math.min(d, monthLen(ny, nm)))}`;
  }
  const plural = (n, f) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? f[2] : b === 1 ? f[0] : b > 1 && b < 5 ? f[1] : f[2]; };
  // сколько прошло: всего дней и «N лет M мес. K дн.»
  function together(start, today) {
    const days = toNum(today) - toNum(start);
    if (days < 0) return { days, years: 0, months: 0, rest: 0 };
    const [sy, sm] = start.split('-').map(Number), [ty, tm] = today.split('-').map(Number);
    let n = (ty - sy) * 12 + (tm - sm);
    while (n > 0 && toNum(addMonths(start, n)) > toNum(today)) n--;
    return { days, years: Math.floor(n / 12), months: n % 12, rest: toNum(today) - toNum(addMonths(start, n)) };
  }
  function durationText(t) {
    const out = [];
    if (t.years) out.push(t.years + ' ' + plural(t.years, ['год', 'года', 'лет']));
    if (t.months) out.push(t.months + ' мес.');
    if (t.rest || !out.length) out.push(t.rest + ' дн.');
    return out.join(' ');
  }
  // ближайшие круглые даты: сотни и тысячи дней, каждые полгода и годовщины
  function upcoming(start, today, limit) {
    const t = toNum(today), s = toNum(start), list = [];
    const dayMarks = [];
    for (let d = 100; d <= 1000; d += 100) dayMarks.push(d);
    for (let d = 1500; d <= 12000; d += 500) dayMarks.push(d);
    dayMarks.forEach(d => { if (s + d >= t) list.push({ date: toStr(s + d), days: s + d - t, label: d + ' ' + plural(d, ['день', 'дня', 'дней']), kind: 'days' }); });
    for (let n = 6; n <= 12 * 70; n += 6) {
      const date = addMonths(start, n), at = toNum(date);
      if (at < t) continue;
      const y = n / 12;
      const label = n === 6 ? 'полгода' : n % 12 === 0 ? y + ' ' + plural(y, ['год', 'года', 'лет']) : Math.floor(y) + ',5 года';
      list.push({ date, days: at - t, label, kind: n % 12 === 0 ? 'year' : 'half' });
      if (list.length > 60) break;
    }
    return list.sort((a, b) => a.days - b.days).slice(0, limit || 5);
  }
  root.Cycle = { toNum, toStr, periods, forecast, nextBirthday, addMonths, plural, together, durationText, upcoming };
  if (typeof module !== 'undefined') module.exports = root.Cycle;
})(typeof window !== 'undefined' ? window : globalThis);
