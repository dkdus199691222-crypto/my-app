// 화면과 무관한 계산 로직: 날짜, 입력값 해석, 생리 주기, 백업 검증.
(function (root) {
  'use strict';

  const DAY_MS = 86400000;
  const MEALS = [
    { id: 'breakfast', label: '아침' },
    { id: 'lunch', label: '점심' },
    { id: 'dinner', label: '저녁' },
    { id: 'snack', label: '간식' },
  ];
  const DEFAULT_CYCLE = 28; // 기록이 부족할 때만 쓰는 가정값
  const CYCLE_MIN = 15; // 이 범위를 벗어난 간격은 기록 누락으로 보고 평균에서 뺀다
  const CYCLE_MAX = 60;
  const OPEN_MAX = 10; // 종료일을 안 적은 생리를 화면에 표시하는 최대 일수
  const PERIOD_MAX = 30;
  // 달력 계산법: 배란일은 다음 생리 시작 14일 전, 가임기는 배란 5일 전부터 1일 후까지로 본다.
  const LUTEAL = 14;
  const FERTILE_BEFORE = 5;
  const FERTILE_AFTER = 1;

  // ---------- 날짜 ('YYYY-MM-DD' 문자열로 다룬다) ----------
  const pad = (n) => String(n).padStart(2, '0');
  const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const toUTC = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const fromUTC = (ms) => new Date(ms).toISOString().slice(0, 10);
  const isKey = (key) =>
    typeof key === 'string' && /^(19|20)\d\d-\d\d-\d\d$/.test(key) &&
    !Number.isNaN(toUTC(key)) && fromUTC(toUTC(key)) === key;
  const addDays = (key, n) => fromUTC(toUTC(key) + n * DAY_MS);
  const diffDays = (from, to) => Math.round((toUTC(to) - toUTC(from)) / DAY_MS);
  const weekday = (key) => new Date(toUTC(key)).getUTCDay();

  // ---------- 입력값 해석: 빈 값은 null, 잘못된 값은 undefined ----------
  function parseWeight(text) {
    const s = String(text).trim().replace(',', '.');
    if (s === '') return null;
    if (!/^\d{1,3}(\.\d*)?$/.test(s)) return undefined;
    const n = Math.round(parseFloat(s) * 10) / 10;
    return n >= 20 && n <= 300 ? n : undefined;
  }
  function parseKcal(text) {
    const s = String(text).trim().replace(/,/g, '');
    if (s === '') return null;
    if (!/^\d{1,5}$/.test(s)) return undefined;
    const n = Number(s);
    return n <= 10000 ? n : undefined;
  }

  // ---------- 데이터 ----------
  const emptyData = () => ({ version: 1, goal: null, days: {}, periods: [] });

  function weights(data) {
    return Object.keys(data.days).sort()
      .filter((k) => data.days[k].weight != null)
      .map((k) => ({ date: k, weight: data.days[k].weight }));
  }
  const kg = (n) => n.toFixed(1);
  function dayKcal(day) {
    const list = MEALS.map((m) => day && day.meals && day.meals[m.id] && day.meals[m.id].kcal)
      .filter((v) => typeof v === 'number');
    return list.length ? list.reduce((a, b) => a + b, 0) : null;
  }
  const hasMeals = (day) => !!(day && day.meals && Object.keys(day.meals).length);

  // 비어 있는 식단·날짜는 남기지 않는다.
  function setWeight(data, key, weight) {
    const day = data.days[key] || (data.days[key] = {});
    if (weight == null) delete day.weight; else day.weight = weight;
    prune(data, key);
  }
  function setMeal(data, key, mealId, patch) {
    const day = data.days[key] || (data.days[key] = {});
    const meals = day.meals || (day.meals = {});
    const meal = Object.assign({ memo: '', kcal: null }, meals[mealId], patch);
    if (!meal.memo.trim() && meal.kcal == null) delete meals[mealId]; else meals[mealId] = meal;
    if (!Object.keys(meals).length) delete day.meals;
    prune(data, key);
  }
  function prune(data, key) {
    if (!Object.keys(data.days[key]).length) delete data.days[key];
  }

  // ---------- 생리 주기 ----------
  const sortPeriods = (list) => list.slice().sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));

  function shownEnd(p, today) {
    if (p.end) return p.end;
    const cap = addDays(p.start, OPEN_MAX - 1);
    return cap < today ? cap : today;
  }
  const periodOn = (periods, key, today) =>
    periods.find((p) => p.start <= key && key <= shownEnd(p, today)) || null;
  const openPeriod = (periods) => periods.find((p) => !p.end) || null;

  // 문제가 있으면 안내 문구, 없으면 null. except에는 수정 중인 기록을 넘긴다.
  function checkPeriod(periods, next, today, except) {
    const { start, end } = next;
    if (!isKey(start)) return '시작일을 입력해 주세요.';
    if (start > today) return '시작일은 오늘까지만 고를 수 있어요.';
    if (end != null) {
      if (!isKey(end)) return '종료일을 다시 확인해 주세요.';
      if (end < start) return '종료일이 시작일보다 빨라요.';
      if (end > today) return '종료일은 오늘까지만 고를 수 있어요.';
      if (diffDays(start, end) + 1 > PERIOD_MAX) return `${PERIOD_MAX}일보다 길어요. 날짜를 확인해 주세요.`;
    }
    const others = periods.filter((p) => p !== except);
    if (end == null && others.some((p) => p.start > start)) return '이후에 다른 기록이 있어서 종료일이 필요해요.';
    const hit = others.find((p) => start <= (p.end || today) && p.start <= (end || today));
    if (hit) {
      return hit.end
        ? `${label(hit.start)}에 시작한 기록과 겹쳐요.`
        : `${label(hit.start)}에 시작한 기록의 종료일을 먼저 적어 주세요.`;
    }
    return null;
  }
  const label = (key) => `${Number(key.slice(5, 7))}월 ${Number(key.slice(8))}일`;

  function cycleStats(periods) {
    const starts = sortPeriods(periods).map((p) => p.start);
    const gaps = starts.slice(1).map((s, i) => diffDays(starts[i], s));
    const usable = gaps.filter((g) => g >= CYCLE_MIN && g <= CYCLE_MAX);
    const recent = usable.slice(-6);
    const lengths = periods.filter((p) => p.end).map((p) => diffDays(p.start, p.end) + 1);
    const mean = (a) => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
    return {
      cycle: recent.length ? mean(recent) : DEFAULT_CYCLE,
      assumed: recent.length === 0,
      used: recent.length,
      skipped: gaps.length - usable.length,
      length: lengths.length ? mean(lengths) : null,
    };
  }
  function prediction(periods, today) {
    if (!periods.length) return null;
    const last = sortPeriods(periods).pop();
    const stats = cycleStats(periods);
    const date = addDays(last.start, stats.cycle);
    return Object.assign({ date, daysUntil: diffDays(today, date), lastStart: last.start, dayOfCycle: diffDays(last.start, today) + 1 }, stats);
  }

  function fertileWindow(start, nextStart) {
    const ovulation = addDays(nextStart, -LUTEAL);
    const from = addDays(ovulation, -FERTILE_BEFORE);
    return { start, from: from < start ? start : from, ovulation, to: addDays(ovulation, FERTILE_AFTER) };
  }
  // 지난 주기는 실제 다음 시작일로, 이번 주기부터는 평균 주기로 계산한다.
  // 예정일이 지났는데 시작 기록이 없으면 그 뒤는 알 수 없으므로 더 예측하지 않는다.
  function forecast(periods, today, cycles = 3) {
    const p = prediction(periods, today);
    if (!p) return { periods: [], windows: [] };
    const starts = sortPeriods(periods).map((q) => q.start);
    const windows = [];
    for (let i = 1; i < starts.length; i++) {
      const gap = diffDays(starts[i - 1], starts[i]);
      if (gap >= CYCLE_MIN && gap <= CYCLE_MAX) windows.push(fertileWindow(starts[i - 1], starts[i]));
    }
    windows.push(fertileWindow(p.lastStart, p.date));
    const expected = [];
    if (p.daysUntil >= 0) {
      for (let i = 0; i < cycles; i++) {
        const start = addDays(p.date, i * p.cycle);
        expected.push({ start, end: addDays(start, (p.length || 1) - 1) });
        if (i < cycles - 1) windows.push(fertileWindow(start, addDays(start, p.cycle)));
      }
    }
    return { periods: expected, windows };
  }

  // ---------- 저장본·백업 검증: 형식이 틀리면 예외를 던진다 ----------
  function sanitize(raw) {
    const fail = (why) => { throw new Error(why); };
    const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
    if (!isObj(raw) || raw.version !== 1 || !isObj(raw.days) || !Array.isArray(raw.periods)) fail('이 앱의 백업 파일이 아니에요.');
    const out = emptyData();
    if (raw.goal != null) {
      const g = parseWeight(raw.goal);
      if (g == null) fail('희망 몸무게 값이 올바르지 않아요.');
      out.goal = g;
    }
    for (const key of Object.keys(raw.days)) {
      const day = raw.days[key];
      if (!isKey(key) || !isObj(day)) fail(`날짜 기록이 올바르지 않아요: ${key}`);
      if (day.weight != null) {
        const w = parseWeight(day.weight);
        if (w == null) fail(`${key} 몸무게 값이 올바르지 않아요.`);
        setWeight(out, key, w);
      }
      if (day.meals != null) {
        if (!isObj(day.meals)) fail(`${key} 식단 기록이 올바르지 않아요.`);
        for (const m of MEALS) {
          const meal = day.meals[m.id];
          if (meal == null) continue;
          const kcal = isObj(meal) ? parseKcal(meal.kcal == null ? '' : meal.kcal) : undefined;
          if (kcal === undefined || (meal.memo != null && typeof meal.memo !== 'string')) fail(`${key} 식단 기록이 올바르지 않아요.`);
          setMeal(out, key, m.id, { memo: meal.memo || '', kcal });
        }
      }
    }
    for (const p of raw.periods) {
      if (!isObj(p) || !isKey(p.start) || (p.end != null && (!isKey(p.end) || p.end < p.start))) fail('생리 기록이 올바르지 않아요.');
      out.periods.push({ start: p.start, end: p.end || null });
    }
    out.periods = sortPeriods(out.periods);
    out.periods.forEach((p, i) => {
      const next = out.periods[i + 1];
      if (next && (!p.end || p.end >= next.start)) fail('생리 기록의 날짜가 서로 겹쳐요.');
    });
    return out;
  }

  root.Core = {
    MEALS, DEFAULT_CYCLE, OPEN_MAX, dateKey, isKey, addDays, diffDays, weekday, label,
    parseWeight, parseKcal, kg, emptyData, weights, dayKcal, hasMeals, setWeight, setMeal,
    sortPeriods, shownEnd, periodOn, openPeriod, checkPeriod, cycleStats, prediction, forecast, sanitize,
  };
})(globalThis);
