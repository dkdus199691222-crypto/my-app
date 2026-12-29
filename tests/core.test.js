// 실행: tests/run.sh
const C = globalThis.Core;
let passed = 0, failed = 0;
function eq(name, got, want) {
  const a = JSON.stringify(got), b = JSON.stringify(want);
  if (a === b) passed++; else { failed++; print(`실패: ${name}\n  결과 ${a}\n  기대 ${b}`); }
}
const throws = (fn) => { try { fn(); return false; } catch (e) { return true; } };
const T = '2026-12-29';

eq('월말 넘기기', C.addDays('2026-12-31', 1), '2027-01-01');
eq('윤년', C.addDays('2028-02-28', 1), '2028-02-29');
eq('날짜 차이', C.diffDays('2026-02-27', '2026-03-02'), 3);
eq('서머타임 구간', C.diffDays('2026-03-01', '2026-04-01'), 31);
eq('없는 날짜', C.isKey('2026-02-30'), false);
eq('자정 직후 로컬 날짜', C.dateKey(new Date(2026, 0, 5, 0, 1)), '2026-01-05');

eq('몸무게', ['58.25', '58,2', '58.', '', '5', '301', 'abc', '-50'].map(C.parseWeight).map(String),
  ['58.3', '58.2', '58', 'null', 'undefined', 'undefined', 'undefined', 'undefined']);
eq('칼로리', ['1,200', '0', '', '10001', '3.5'].map(C.parseKcal).map(String), ['1200', '0', 'null', 'undefined', 'undefined']);

const d = C.emptyData();
C.setWeight(d, T, 58.2); C.setMeal(d, T, 'lunch', { memo: '김밥' }); C.setMeal(d, T, 'lunch', { kcal: 500 });
C.setMeal(d, T, 'snack', { kcal: 0 });
eq('메모와 칼로리 함께 유지', d.days[T].meals.lunch, { memo: '김밥', kcal: 500 });
eq('칼로리 합계', C.dayKcal(d.days[T]), 500);
C.setWeight(d, T, null); C.setMeal(d, T, 'lunch', { memo: '', kcal: null }); C.setMeal(d, T, 'snack', { kcal: null });
eq('모두 지우면 날짜도 정리', d.days, {});
eq('칼로리 없으면 합계 없음', C.dayKcal({ meals: { lunch: { memo: 'a', kcal: null } } }), null);

const P = [{ start: '2026-10-01', end: '2026-10-05' }, { start: '2026-10-29', end: '2026-11-02' }, { start: '2026-11-28', end: '2026-12-02' }];
const pr = C.prediction(P, T);
eq('평균 주기', [pr.cycle, pr.used, pr.assumed, pr.length], [29, 2, false, 5]);
eq('예정일', [pr.date, pr.daysUntil, pr.dayOfCycle], ['2026-12-27', -2, 32]);
eq('기록 1개면 28일 가정', (({ cycle, assumed, date }) => [cycle, assumed, date])(C.prediction([P[2]], T)), [28, true, '2026-12-26']);
eq('기록 없음', C.prediction([], T), null);
eq('누락 간격 제외', (({ cycle, skipped }) => [cycle, skipped])(C.cycleStats([{ start: '2026-06-01', end: '2026-06-05' }, ...P])), [29, 1]);

eq('정상 추가', C.checkPeriod(P, { start: '2026-12-27', end: null }, T), null);
eq('겹침', !!C.checkPeriod(P, { start: '2026-12-01', end: '2026-12-04' }, T), true);
eq('종료가 더 빠름', !!C.checkPeriod(P, { start: '2026-12-20', end: '2026-12-19' }, T), true);
eq('미래', !!C.checkPeriod(P, { start: '2026-12-30', end: null }, T), true);
eq('과거 기록은 종료일 필요', !!C.checkPeriod(P, { start: '2026-09-01', end: null }, T), true);
eq('자기 자신 수정은 겹침 아님', C.checkPeriod(P, { start: '2026-11-27', end: '2026-12-02' }, T, P[2]), null);
eq('끝나지 않은 기록이 있으면 새로 시작 불가', !!C.checkPeriod([{ start: '2026-12-01', end: null }], { start: T, end: null }, T), true);

const F = C.forecast([{ start: '2026-11-24', end: '2026-11-28' }, { start: '2026-12-22', end: '2026-12-26' }], T);
eq('28일 주기 배란일·가임기', F.windows[1], { start: '2026-12-22', from: '2026-12-31', ovulation: '2027-01-05', to: '2027-01-06' });
eq('지난 주기는 실제 시작일 기준', F.windows[0].ovulation, '2026-12-08');
eq('예정 생리 3번', F.periods, [{ start: '2027-01-19', end: '2027-01-23' }, { start: '2027-02-16', end: '2027-02-20' }, { start: '2027-03-16', end: '2027-03-20' }]);
eq('다음 주기 배란일', F.windows.map((w) => w.ovulation), ['2026-12-08', '2027-01-05', '2027-02-02', '2027-03-02']);
const late = C.forecast(P, T);
eq('예정일이 지나면 더 예측하지 않음', [late.periods.length, late.windows.some((w) => w.to >= T)], [0, false]);
const short = C.forecast([{ start: '2026-12-08', end: '2026-12-10' }, { start: '2026-12-25', end: null }], T).windows;
eq('짧은 주기는 시작일보다 앞서지 않음', [short[1].from, short[1].ovulation], ['2026-12-25', '2026-12-28']);
eq('기록 누락 구간은 배란일을 계산하지 않음', C.forecast([{ start: '2026-08-01', end: '2026-08-05' }, { start: '2026-12-22', end: null }], T).windows.length, 3);
eq('기록이 없으면 예측 없음', C.forecast([], T), { periods: [], windows: [] });

const open = [{ start: '2026-12-28', end: null }];
eq('진행 중 표시', [!!C.periodOn(open, T, T), !!C.periodOn(open, '2026-12-30', T)], [true, false]);
eq('종료일 없으면 10일까지만 표시', C.shownEnd({ start: '2026-12-01', end: null }, T), '2026-12-10');

const full = { version: 1, goal: 55, days: { [T]: { weight: 58.2, meals: { lunch: { memo: '김밥', kcal: 500 } } } }, periods: P };
eq('백업 왕복', C.sanitize(JSON.parse(JSON.stringify(full))), full);
eq('다른 파일 거부', throws(() => C.sanitize({ a: 1 })), true);
eq('잘못된 몸무게 거부', throws(() => C.sanitize({ ...full, days: { [T]: { weight: 'x' } } })), true);
eq('겹치는 생리 거부', throws(() => C.sanitize({ ...full, periods: [{ start: '2026-12-01', end: null }, { start: '2026-12-05', end: null }] })), true);

print(`통과 ${passed}개, 실패 ${failed}개`);
if (failed) quit(1);
