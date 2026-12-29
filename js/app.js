(function () {
  'use strict';
  const C = Core;
  const view = document.getElementById('view');
  const tabs = document.getElementById('tabs');
  const notice = document.getElementById('notice');
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  const now = () => C.dateKey(new Date());

  const ui = { tab: 'today', range: 30, month: now().slice(0, 7), today: now() };
  let refreshSheet = null; // 날짜 창이 열려 있으면 그 안을 다시 그리는 함수

  const longDate = (key) => `${C.label(key)} ${DOW[C.weekday(key)]}요일`;
  const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');
  const round1 = (n) => Math.round(n * 10) / 10;
  const btn = (text, onclick, cls = '') => h('button', { type: 'button', class: `btn ${cls}`, onclick }, text);

  function commit() {
    Store.save();
    showNotice();
  }
  function showNotice() {
    notice.hidden = !Store.error;
    notice.textContent = Store.error || '';
  }

  const swatch = (cls, text) => h('span', { class: 'lg' }, h('i', { class: cls }), text);

  // ---------- 하루 기록 입력 (오늘 화면과 달력 창이 함께 쓴다) ----------
  function dayEditor(key) {
    return [weightField(key), periodField(key), mealFields(key)];
  }

  function weightField(key) {
    const sub = h('p', { class: 'sub' });
    const err = h('p', { class: 'error', id: `w-err-${key}`, hidden: true }, '20~300 사이 숫자로 적어 주세요. 아직 저장되지 않았어요.');
    const current = (Store.data.days[key] || {}).weight;
    const input = h('input', {
      id: `w-${key}`, class: 'weight-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', maxlength: 6,
      placeholder: '0.0', value: current == null ? '' : C.kg(current), 'aria-describedby': `w-err-${key}`,
      oninput: () => {
        const v = C.parseWeight(input.value);
        if (v === undefined) return;
        err.hidden = true; input.removeAttribute('aria-invalid');
        C.setWeight(Store.data, key, v);
        commit(); describe();
      },
      onchange: () => {
        const v = C.parseWeight(input.value);
        err.hidden = v !== undefined;
        if (v === undefined) input.setAttribute('aria-invalid', 'true');
        else if (v !== null) input.value = C.kg(v);
      },
      onkeydown: (e) => { if (e.key === 'Enter') input.blur(); },
    });
    function describe() {
      const list = C.weights(Store.data);
      const mine = list.find((p) => p.date === key);
      const prev = list.filter((p) => p.date < key).pop();
      const parts = [];
      if (mine && prev) {
        const diff = round1(mine.weight - prev.weight);
        parts.push(diff === 0 ? `${C.label(prev.date)}과 같아요` : `${C.label(prev.date)}보다 ${signed(diff)}kg`);
      } else if (!mine && prev) parts.push(`지난 기록 ${C.kg(prev.weight)}kg (${C.label(prev.date)})`);
      const base = mine || prev;
      const goal = Store.data.goal;
      if (goal != null && base) {
        const left = round1(base.weight - goal);
        parts.push(left > 0 ? `희망 몸무게까지 ${C.kg(left)}kg` : '희망 몸무게에 도달했어요');
      }
      sub.textContent = parts.join(' · ');
      sub.hidden = !parts.length;
    }
    describe();
    return h('section', { class: 'card' },
      h('h3', {}, h('label', { for: `w-${key}` }, '몸무게')),
      h('div', { class: 'weight-row' }, input, h('span', { class: 'unit' }, 'kg')),
      err, sub,
      key === ui.today && !refreshSheet && Store.data.goal == null
        && h('button', { type: 'button', class: 'text-btn', onclick: () => { go('settings'); document.getElementById('goal').focus(); } }, '희망 몸무게 정하기'));
  }

  function periodField(key) {
    const { data } = Store;
    const today = ui.today;
    const isToday = key === today;
    const open = C.openPeriod(data.periods);
    const p = C.periodOn(data.periods, key, today);
    const change = (next, old, message) => {
      const problem = C.checkPeriod(data.periods, next, today, old);
      if (problem) { periodSheet(old, next, problem); return; }
      savePeriod(next, old); toast(message); render();
    };
    let text, actions;

    if (open && C.diffDays(open.start, today) >= C.OPEN_MAX) {
      text = `${C.label(open.start)}에 시작한 생리의 종료일이 비어 있어요.`;
      actions = [btn('종료일 적기', () => periodSheet(open), 'period')];
    } else if (p) {
      const n = C.diffDays(p.start, key) + 1;
      text = `생리 ${n}일째${p.end === key ? ' · 마지막 날' : ''}`;
      actions = [
        !p.end && btn(isToday ? '오늘 끝났어요' : '이날 끝났어요', () => change({ start: p.start, end: key }, p, '종료일을 기록했어요'), 'period'),
        btn('기간 수정', () => periodSheet(p)),
      ];
    } else {
      const recent = C.sortPeriods(data.periods).filter((q) => q.end && q.end < key && C.diffDays(q.end, key) <= 3).pop();
      if (recent) {
        text = `${C.label(recent.end)}에 끝난 것으로 기록되어 있어요.`;
        const isLast = !data.periods.some((q) => q.start > recent.start);
        actions = [btn('아직 하는 중이에요', () => change({ start: recent.start, end: isToday && isLast ? null : key }, recent, '생리 기간을 늘렸어요'))];
      } else {
        text = isToday ? '오늘 시작했다면 눌러 주세요.' : '이날 시작했다면 눌러 주세요.';
        actions = [btn('생리 시작', () => change({ start: key, end: null }, null, '시작일을 기록했어요'), 'period')];
      }
    }
    return h('section', { class: 'card' }, h('h3', {}, '생리'), h('p', { class: 'state' }, text), h('div', { class: 'actions' }, actions));
  }

  function mealFields(key) {
    const total = h('span', { class: 'total' });
    const showTotal = () => {
      const kcal = C.dayKcal(Store.data.days[key]);
      total.textContent = kcal == null ? '' : `합계 ${kcal.toLocaleString('ko-KR')}kcal`;
    };
    const rows = C.MEALS.map((m) => {
      const saved = ((Store.data.days[key] || {}).meals || {})[m.id] || {};
      const err = h('p', { class: 'error', hidden: true }, '칼로리는 0~10,000 사이 정수로 적어 주세요. 아직 저장되지 않았어요.');
      const memo = h('textarea', {
        id: `m-${m.id}-${key}`, rows: 1, maxlength: 500, placeholder: '먹은 것', value: saved.memo || '',
        oninput: () => { C.setMeal(Store.data, key, m.id, { memo: memo.value }); commit(); },
      });
      const kcal = h('input', {
        type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 6, placeholder: 'kcal', 'aria-label': `${m.label} 칼로리 (선택)`,
        value: saved.kcal == null ? '' : String(saved.kcal),
        oninput: () => {
          const v = C.parseKcal(kcal.value);
          if (v === undefined) return;
          err.hidden = true;
          C.setMeal(Store.data, key, m.id, { kcal: v }); commit(); showTotal();
        },
        onchange: () => { err.hidden = C.parseKcal(kcal.value) !== undefined; },
      });
      return h('div', { class: 'meal' }, h('label', { for: memo.id }, m.label), memo, kcal, err);
    });
    showTotal();
    return h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', {}, '식단'), total), rows);
  }

  // ---------- 생리 기간 추가·수정 ----------
  function savePeriod(next, old) {
    const rest = Store.data.periods.filter((p) => p !== old);
    Store.data.periods = C.sortPeriods(rest.concat({ start: next.start, end: next.end || null }));
    commit(); Store.keep();
  }
  function periodSheet(old, draft, problem) {
    const init = draft || old || { start: '', end: null };
    const box = sheet(old ? '생리 기간 수정' : '생리 기간 추가');
    const err = h('p', { class: 'error', role: 'alert', hidden: !problem }, problem || '');
    const start = h('input', { id: 'p-start', type: 'date', max: ui.today, value: init.start });
    const end = h('input', { id: 'p-end', type: 'date', max: ui.today, value: init.end || '' });
    box.body.append(h('form', {
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const next = { start: start.value, end: end.value || null };
        const why = C.checkPeriod(Store.data.periods, next, ui.today, old);
        err.hidden = !why; err.textContent = why || '';
        if (why) return;
        savePeriod(next, old); box.close(); toast('생리 기간을 저장했어요'); render();
      },
    },
    h('div', { class: 'field' }, h('label', { for: 'p-start' }, '시작일'), start),
    h('div', { class: 'field' }, h('label', { for: 'p-end' }, '종료일'), end),
    h('p', { class: 'sub' }, '아직 끝나지 않았다면 종료일을 비워 두세요.'),
    err,
    h('div', { class: 'actions' },
      h('button', { type: 'submit', class: 'btn primary' }, '저장'),
      old && btn('삭제', async () => {
        if (!await ask('생리 기록 삭제', `${C.label(old.start)}에 시작한 기록을 지울까요? 되돌릴 수 없어요.`, '삭제')) return;
        Store.data.periods = Store.data.periods.filter((p) => p !== old);
        commit(); box.close(); toast('기록을 지웠어요'); render();
      }, 'danger'))));
  }

  // ---------- 오늘 ----------
  function cycleStrip() {
    const p = C.prediction(Store.data.periods, ui.today);
    if (!p) return h('p', { class: 'lead' }, '최근 생리 시작일을 달력에서 추가하면 다음 예정일과 가임기를 보여드려요.');
    const last = C.sortPeriods(Store.data.periods).pop();
    const bled = C.diffDays(last.start, C.shownEnd(last, ui.today)) + 1;
    const total = Math.max(p.cycle, p.dayOfCycle);
    const pct = (n) => `${(n / total) * 100}%`;
    const { windows } = C.forecast(Store.data.periods, ui.today);
    const current = windows.find((w) => w.start === p.lastStart);
    const next = windows.find((w) => w.to >= ui.today);
    const when = p.daysUntil > 0 ? `다음 예정일 ${C.label(p.date)} · ${p.daysUntil}일 남음`
      : p.daysUntil === 0 ? '오늘이 예정일이에요'
      : `예정일(${C.label(p.date)})에서 ${-p.daysUntil}일 지났어요`;
    return h('section', { class: 'cycle' },
      h('p', { class: 'cycle-day' }, `주기 ${p.dayOfCycle}일째`),
      h('div', { class: 'cycle-bar', 'aria-hidden': 'true' },
        h('i', { class: 'fertile-part', style: `left:${pct(C.diffDays(p.lastStart, current.from))};width:${pct(C.diffDays(current.from, current.to) + 1)}` }),
        h('i', { class: 'bled', style: `width:${pct(bled)}` }),
        h('i', { class: 'here', style: `left:${pct(p.dayOfCycle - 0.5)}` })),
      h('ul', { class: 'facts' },
        h('li', {}, h('i', { class: 'key-soon' }), when),
        next ? [
          h('li', {}, h('i', { class: 'key-fertile' }), `${next.from <= ui.today ? '지금 가임기예요' : '다음 가임기'} · ${C.label(next.from)} ~ ${C.label(next.to)}`),
          h('li', {}, h('i', { class: 'key-ovul' }), ovulationText(next.ovulation)),
        ] : h('li', {}, h('i', { class: 'key-fertile' }), '생리 시작일을 기록하면 다음 가임기를 계산해요.')),
      h('p', { class: 'sub' }, `${basis(p)} ${CAUTION}${p.cycle < 21 || p.cycle > 35 ? ' 주기가 21~35일을 벗어나면 차이가 더 커질 수 있어요.' : ''}`));
  }
  const CAUTION = '배란일과 가임기는 예상치라 실제와 다를 수 있어요. 피임 기준으로 쓰지 마세요.';
  function ovulationText(key) {
    const n = C.diffDays(ui.today, key);
    return n === 0 ? '오늘이 예상 배란일이에요' : `예상 배란일 ${C.label(key)} · ${n > 0 ? `${n}일 남음` : `${-n}일 지남`}`;
  }
  const basis = (p) => (p.assumed ? `기록이 부족해서 ${p.cycle}일 주기로 가정했어요.` : p.used === 1 ? `지난 주기 ${p.cycle}일 기준이에요.` : `최근 ${p.used}번의 평균 주기 ${p.cycle}일 기준이에요.`)
    + (p.skipped ? ' 간격이 15일보다 짧거나 60일보다 긴 구간은 뺐어요.' : '');

  const viewToday = () => [h('h1', {}, longDate(ui.today)), cycleStrip(), ...dayEditor(ui.today)];

  // ---------- 그래프 ----------
  let drawChart = null;
  function viewGraph() {
    const all = C.weights(Store.data).filter((p) => p.date <= ui.today);
    const out = [h('h1', {}, '몸무게 변화')];
    if (!all.length) {
      return out.concat(h('div', { class: 'empty' }, h('p', {}, '몸무게를 기록하면 여기에 그래프가 그려져요.'), btn('오늘 몸무게 적기', () => go('today'), 'primary')));
    }
    const minFrom = C.addDays(ui.today, -13);
    const from = ui.range ? C.addDays(ui.today, -ui.range) : (all[0].date < minFrom ? all[0].date : minFrom);
    const points = all.filter((p) => p.date >= from);
    out.push(h('div', { class: 'segments', role: 'group', 'aria-label': '기간' },
      [[30, '1개월'], [90, '3개월'], [0, '전체']].map(([n, text]) =>
        h('button', { type: 'button', 'aria-pressed': String(ui.range === n), onclick: () => { ui.range = n; render(); } }, text))));
    if (!points.length) return out.concat(h('div', { class: 'empty' }, h('p', {}, '이 기간에는 기록이 없어요. 더 긴 기간을 골라 보세요.')));

    const first = points[0], last = points[points.length - 1];
    const diff = round1(last.weight - first.weight);
    const box = h('div', { class: 'chart-box' });
    const note = h('p', { class: 'sub', hidden: true });
    drawChart = () => {
      const { goalHidden } = weightChart(box, { points, periods: Store.data.periods, goal: Store.data.goal, from, today: ui.today });
      note.hidden = !goalHidden;
      note.textContent = `희망 몸무게 ${C.kg(Store.data.goal)}kg은 지금 몸무게와 차이가 커서 그래프에 표시하지 않았어요.`;
    };
    out.push(
      h('section', { class: 'card' },
        h('p', { class: 'figure' }, C.kg(last.weight), h('span', { class: 'unit' }, 'kg')),
        h('p', { class: 'sub' }, points.length > 1 ? `${C.label(first.date)}보다 ${signed(diff)}kg` : `${C.label(last.date)} 기록`),
        box,
        h('p', { class: 'legend' }, swatch('key-line', '몸무게'), swatch('key-period', '생리 기간')),
        note),
      h('p', { class: 'hint' }, '생리 전후에는 붓기 때문에 몸무게가 잠시 늘기도 해요. 생리 기간에 생긴 변화는 며칠 더 지켜보세요.'),
      h('details', { class: 'card' }, h('summary', {}, `기록 ${points.length}개 보기`),
        h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, '날짜'), h('th', { scope: 'col' }, '몸무게'), h('th', { scope: 'col' }, '생리'))),
          h('tbody', {}, points.slice().reverse().map((p) => {
            const on = C.periodOn(Store.data.periods, p.date, ui.today);
            return h('tr', {}, h('td', {}, `${p.date.slice(0, 4)}년 ${C.label(p.date)}`), h('td', {}, `${C.kg(p.weight)}kg`), h('td', {}, on ? `${C.diffDays(on.start, p.date) + 1}일째` : ''));
          })))));
    return out;
  }

  // ---------- 달력 ----------
  const shiftMonth = (ym, n) => {
    const m = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5)) - 1 + n;
    return `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`;
  };
  function viewCalendar() {
    const { data } = Store;
    const first = `${ui.month}-01`;
    const days = C.diffDays(first, `${shiftMonth(ui.month, 1)}-01`);
    const pr = C.prediction(data.periods, ui.today);
    const ahead = C.forecast(data.periods, ui.today);
    const expected = (k) => k > ui.today && ahead.periods.some((q) => q.start <= k && k <= q.end);
    const move = (n) => { ui.month = shiftMonth(ui.month, n); render(); };
    const cells = [];
    for (let i = 0; i < C.weekday(first); i++) cells.push(h('span', {}));
    for (let i = 0; i < days; i++) {
      const k = C.addDays(first, i);
      const day = data.days[k];
      const p = C.periodOn(data.periods, k, ui.today);
      const soon = !p && expected(k);
      const win = ahead.windows.find((w) => w.from <= k && k <= w.to);
      const ovul = win && win.ovulation === k;
      const says = [longDate(k), day && day.weight != null && `몸무게 ${day.weight}kg`, p && '생리', soon && '생리 예정', ovul ? '배란 예상일' : win && '가임기 예상', C.hasMeals(day) && '식단 있음'].filter(Boolean).join(', ');
      cells.push(h('button', {
        type: 'button', 'aria-label': says, disabled: k > ui.today, 'aria-current': k === ui.today ? 'date' : null,
        class: ['cell', p && 'on', p && p.start === k && 'start', p && C.shownEnd(p, ui.today) === k && 'end', soon && 'soon', win && 'fertile', win && win.from === k && 'f-start', win && win.to === k && 'f-end', ovul && 'ovul'].filter(Boolean).join(' '),
        onclick: () => daySheet(k),
      }, h('b', {}, String(i + 1)), h('small', {}, day && day.weight != null ? C.kg(day.weight) : ''), h('i', { class: C.hasMeals(day) ? 'dot' : 'dot off' })));
    }
    const list = C.sortPeriods(data.periods).reverse();
    return [
      h('div', { class: 'month' },
        h('button', { type: 'button', class: 'nav-btn', 'aria-label': '이전 달', onclick: () => move(-1) }, '‹'),
        h('h1', {}, `${ui.month.slice(0, 4)}년 ${Number(ui.month.slice(5))}월`),
        h('button', { type: 'button', class: 'nav-btn', 'aria-label': '다음 달', onclick: () => move(1) }, '›')),
      h('section', { class: 'card cal' },
        h('div', { class: 'grid dow', 'aria-hidden': 'true' }, DOW.map((d) => h('span', {}, d))),
        h('div', { class: 'grid' }, cells),
        h('p', { class: 'legend' }, swatch('key-period', '생리'), swatch('key-soon', '생리 예정'), swatch('key-fertile', '가임기'), swatch('key-ovul', '배란 예상일'), swatch('dot', '식단')),
        pr && h('p', { class: 'sub note' }, `배란일은 다음 생리 시작 14일 전으로 계산해요. ${CAUTION}`)),
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, '생리 기록'), h('button', { type: 'button', class: 'text-btn', onclick: () => periodSheet(null) }, '기간 추가')),
        pr && h('p', { class: 'sub' }, basis(pr)),
        list.length ? h('ul', { class: 'list' }, list.map((p) => h('li', {}, h('button', { type: 'button', onclick: () => periodSheet(p) },
          h('span', {}, `${p.start.slice(0, 4)}년 ${C.label(p.start)} ~ ${p.end ? C.label(p.end) : '진행 중'}`),
          h('span', { class: 'muted' }, p.end ? `${C.diffDays(p.start, p.end) + 1}일` : '')))))
          : h('p', { class: 'sub' }, '지난 생리 기간을 2번 이상 추가하면 평균 주기로 예정일을 계산해요.')),
    ];
  }
  function daySheet(key) {
    const box = sheet(longDate(key), () => { refreshSheet = null; render(); });
    refreshSheet = () => box.body.replaceChildren(...dayEditor(key));
    refreshSheet();
  }

  // ---------- 설정 ----------
  function viewSettings() {
    const err = h('p', { class: 'error', hidden: true }, '20~300 사이 숫자로 적어 주세요. 아직 저장되지 않았어요.');
    const goal = h('input', {
      id: 'goal', type: 'text', inputmode: 'decimal', autocomplete: 'off', maxlength: 6, placeholder: '0.0',
      value: Store.data.goal == null ? '' : String(Store.data.goal),
      oninput: () => {
        const v = C.parseWeight(goal.value);
        if (v === undefined) return;
        err.hidden = true; Store.data.goal = v; commit(); showLeft();
      },
      onchange: () => { err.hidden = C.parseWeight(goal.value) !== undefined; },
    });
    const left = h('p', { class: 'sub' });
    const showLeft = () => {
      const now = C.weights(Store.data).pop();
      const g = Store.data.goal;
      const diff = now && g != null ? round1(now.weight - g) : null;
      left.textContent = diff == null ? '정해 두면 오늘 화면과 그래프에 함께 보여요.'
        : diff > 0 ? `지금 ${C.kg(now.weight)}kg · ${C.kg(diff)}kg 남았어요.` : `지금 ${C.kg(now.weight)}kg · 희망 몸무게에 도달했어요.`;
    };
    showLeft();
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { importFile(file.files[0]); file.value = ''; } });
    return [
      h('h1', {}, '설정'),
      h('section', { class: 'card' },
        h('div', { class: 'field' }, h('label', { for: 'goal' }, '희망 몸무게'), h('div', { class: 'with-unit' }, goal, h('span', { class: 'unit' }, 'kg'))), err, left),
      h('section', { class: 'card' },
        h('h3', {}, '백업'),
        h('p', {}, '기록은 이 기기의 브라우저에만 저장돼요. 브라우저 데이터를 지우면 기록도 사라지니 가끔 파일로 내보내 두세요.'),
        h('div', { class: 'actions' }, btn('백업 파일 내보내기', exportFile, 'primary'), btn('백업 파일 불러오기', () => file.click())),
        file,
        h('p', { class: 'sub' }, '백업 파일에는 건강 기록이 그대로 들어 있어요. 다른 사람에게 보내지 않도록 주의하세요.')),
    ];
  }
  const counts = (d) => `몸무게 ${C.weights(d).length}개, 식단 ${Object.values(d.days).filter(C.hasMeals).length}일, 생리 ${d.periods.length}번`;

  async function exportFile() {
    const f = new File([JSON.stringify(Store.data, null, 2)], `diet-backup-${ui.today}.json`, { type: 'application/json' });
    // 폰 홈 화면에서 연 앱은 내려받기가 막힐 수 있어서 공유 창을 먼저 쓴다.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [f] })) {
      try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(f);
    const a = h('a', { href: url, download: f.name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast('백업 파일을 내보냈어요');
  }
  async function importFile(f) {
    if (!f) return;
    let next;
    try { next = C.sanitize(JSON.parse(await f.text())); } catch (e) {
      toast(e instanceof SyntaxError ? '이 앱의 백업 파일이 아니에요.' : e.message); return;
    }
    const ok = await ask('백업 불러오기', `지금 기록(${counts(Store.data)})을 백업 기록(${counts(next)})으로 바꿀까요? 지금 기록은 사라져요.`, '바꾸기');
    if (!ok) return;
    const before = Store.data;
    Store.data = next;
    if (Store.save()) toast('백업을 불러왔어요'); else Store.data = before;
    render();
  }

  // ---------- 화면 전환 ----------
  const TABS = [
    ['today', '오늘', viewToday, 'M4 20h16M6 16l1-4 9-9 3 3-9 9z'],
    ['graph', '그래프', viewGraph, 'M4 4v16h16M7 15l4-5 3 3 5-7'],
    ['calendar', '달력', viewCalendar, 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'],
    ['settings', '설정', viewSettings, 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4'],
  ];
  function go(tab) {
    ui.tab = tab;
    if (tab === 'calendar') ui.month = ui.today.slice(0, 7);
    render(); window.scrollTo(0, 0); view.focus({ preventScroll: true });
  }
  function render() {
    drawChart = null;
    view.replaceChildren(...TABS.find((t) => t[0] === ui.tab)[2]().filter(Boolean));
    tabs.replaceChildren(...TABS.map(([id, text, , d]) =>
      h('button', { type: 'button', 'aria-current': ui.tab === id ? 'page' : null, onclick: () => go(id) },
        s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d })), text)));
    if (drawChart) drawChart();
    if (refreshSheet) refreshSheet();
    showNotice();
  }

  window.addEventListener('resize', () => { if (drawChart) drawChart(); });
  // 앱을 켜 둔 채 자정이 지나면 오늘 날짜를 다시 맞춘다.
  const checkDay = () => { if (now() !== ui.today) { ui.today = now(); render(); } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
  setInterval(checkDay, 60000);

  Store.load();
  Store.onExternalChange(render);
  render();
})();
