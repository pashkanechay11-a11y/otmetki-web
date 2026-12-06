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
  root.Cycle = { toNum, toStr, periods, forecast };
  if (typeof module !== 'undefined') module.exports = root.Cycle;
})(typeof window !== 'undefined' ? window : globalThis);
