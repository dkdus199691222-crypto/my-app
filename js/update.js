// 새 버전이 배포되면 브라우저에 남은 예전 파일 대신 새 파일을 쓰게 한다.
// 버전은 index.html의 data-version에 있고, tools/stamp.sh가 파일 내용으로 만든다.
(function () {
  'use strict';
  if (!location.protocol.startsWith('http')) return; // 파일로 직접 열면 항상 최신이다
  const mine = document.documentElement.dataset.version;
  let checkedAt = 0;

  // 입력 중이거나 창이 열려 있으면 화면을 바꾸지 않는다.
  const busy = () => document.querySelector('dialog[open]') || document.activeElement.matches('input, textarea');

  async function check() {
    if (Date.now() - checkedAt < 60000) return;
    checkedAt = Date.now();
    try {
      const res = await fetch(location.pathname, { cache: 'reload' });
      if (!res.ok) return;
      const found = (await res.text()).match(/<html[^>]*data-version="([0-9a-f]+)"/);
      if (!found || found[1] === mine) return;
      if (busy()) { checkedAt = 0; return; }
      // 같은 버전으로 두 번 새로고침하지 않아서 무한 반복을 막는다.
      if (sessionStorage.getItem('updated-to') === found[1]) return;
      sessionStorage.setItem('updated-to', found[1]);
      location.reload();
    } catch (e) { /* 인터넷이 끊겨 있으면 지금 버전을 그대로 쓴다 */ }
  }

  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  check();
})();
