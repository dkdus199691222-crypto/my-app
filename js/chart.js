// 몸무게 선 그래프 위에 생리 기간을 띠로 겹쳐 그린다.
(function (root) {
  'use strict';
  const H = 264, TOP = 16, BOTTOM = 28, LEFT = 38, RIGHT = 16;

  function niceTicks(lo, hi) {
    const step = [0.5, 1, 2, 5, 10, 20, 50].find((st) => (hi - lo) / st <= 5) || 100;
    const out = [];
    for (let v = Math.floor(lo / step) * step; v < hi + step - 1e-9; v += step) out.push(Math.round(v * 10) / 10);
    if (out.length < 2) out.push(out[0] + step);
    return out;
  }

  root.weightChart = function (box, { points, periods, goal, from, today }) {
    const W = Math.max(280, Math.round(box.clientWidth));
    const values = points.map((p) => p.weight);
    let lo = Math.min(...values), hi = Math.max(...values);
    // 희망 몸무게가 멀면 축에 넣지 않는다. 넣으면 하루하루의 변화가 납작해져 보이지 않는다.
    const room = Math.max(3, hi - lo);
    const showGoal = goal != null && goal >= lo - room && goal <= hi + room;
    if (showGoal) { lo = Math.min(lo, goal); hi = Math.max(hi, goal); }
    const ticks = niceTicks(lo - 0.3, hi + 0.3);
    const y0 = ticks[0], y1 = ticks[ticks.length - 1];
    const span = Math.max(1, Core.diffDays(from, today));
    const dayW = (W - LEFT - RIGHT) / span;
    const x = (key) => LEFT + Core.diffDays(from, key) * dayW;
    const y = (v) => TOP + (1 - (v - y0) / (y1 - y0)) * (H - TOP - BOTTOM);
    const clampX = (v) => Math.min(W - RIGHT, Math.max(LEFT, v));

    const svg = s('svg', {
      viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'chart', tabindex: '0', role: 'img',
      'aria-label': `몸무게 그래프. ${Core.label(points[0].date)} ${points[0].weight}kg에서 ${Core.label(points[points.length - 1].date)} ${points[points.length - 1].weight}kg. 좌우 화살표로 기록을 볼 수 있어요.`,
    });

    for (const p of periods) {
      const end = Core.shownEnd(p, today);
      if (end < from) continue;
      const a = clampX(x(p.start) - dayW / 2), b = clampX(x(end) + dayW / 2);
      svg.append(s('rect', { class: 'c-period', x: a, y: TOP, width: Math.max(2, b - a), height: H - TOP - BOTTOM }));
    }
    for (const t of ticks) {
      svg.append(
        s('line', { class: 'c-grid', x1: LEFT, x2: W - RIGHT, y1: y(t), y2: y(t) }),
        s('text', { class: 'c-tick', x: LEFT - 8, y: y(t) + 4, 'text-anchor': 'end' }, String(t)));
    }
    const marks = [0, Math.round(span / 2), span].map((n) => Core.addDays(from, n));
    marks.forEach((k, i) => svg.append(s('text', {
      class: 'c-tick', x: x(k), y: H - 8, 'text-anchor': ['start', 'middle', 'end'][i],
    }, `${Number(k.slice(5, 7))}.${Number(k.slice(8))}`)));

    if (showGoal) {
      const gy = y(goal);
      svg.append(
        s('line', { class: 'c-goal', x1: LEFT, x2: W - RIGHT, y1: gy, y2: gy }),
        s('text', { class: 'c-label c-halo', x: LEFT + 4, y: gy - 6 }, `희망 ${goal}kg`));
    }

    const last = points[points.length - 1];
    svg.append(s('path', { class: 'c-line', d: points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date)} ${y(p.weight)}`).join('') }));
    for (const p of points.length <= 31 ? points : [last]) {
      svg.append(s('circle', { class: 'c-dot', cx: x(p.date), cy: y(p.weight), r: 4 }));
    }

    const cross = s('line', { class: 'c-cross', y1: TOP, y2: H - BOTTOM, visibility: 'hidden' });
    const focus = s('circle', { class: 'c-dot', r: 6, visibility: 'hidden' });
    svg.append(cross, focus);
    const tip = h('div', { class: 'tip', hidden: true });

    let at = -1;
    function show(i) {
      at = i;
      const p = points[i], px = x(p.date), py = y(p.weight);
      cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
      focus.setAttribute('cx', px); focus.setAttribute('cy', py); focus.setAttribute('visibility', 'visible');
      const on = Core.periodOn(periods, p.date, today);
      tip.replaceChildren(
        h('strong', {}, `${Core.kg(p.weight)}kg`),
        h('span', {}, Core.label(p.date)),
        on ? h('span', {}, `생리 ${Core.diffDays(on.start, p.date) + 1}일째`) : '');
      tip.hidden = false;
      const half = tip.offsetWidth / 2;
      tip.style.left = `${Math.min(W - half, Math.max(half, px))}px`;
      tip.style.top = py > TOP + 84 ? `${py - 14 - tip.offsetHeight}px` : `${py + 14}px`;
    }
    function hide() {
      at = -1; tip.hidden = true;
      cross.setAttribute('visibility', 'hidden'); focus.setAttribute('visibility', 'hidden');
    }
    const move = (e) => {
      const px = e.clientX - svg.getBoundingClientRect().left;
      let best = 0;
      points.forEach((p, i) => { if (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px)) best = i; });
      show(best);
    };
    svg.addEventListener('pointerdown', move);
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); });
    svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!step) return;
      e.preventDefault();
      show(at < 0 ? points.length - 1 : Math.min(points.length - 1, Math.max(0, at + step)));
    });

    box.replaceChildren(svg, tip);
    return { goalHidden: goal != null && !showGoal };
  };
})(globalThis);
