// 기록은 이 브라우저의 localStorage에만 저장한다. 서버로 보내지 않는다.
(function (root) {
  'use strict';
  const KEY = 'diet-app-v1';
  const Store = {
    data: Core.emptyData(),
    error: null,

    load() {
      let raw = null;
      try {
        raw = localStorage.getItem(KEY);
        Store.data = raw ? Core.sanitize(JSON.parse(raw)) : Core.emptyData();
      } catch (e) {
        Store.data = Core.emptyData();
        if (raw) {
          // 읽지 못한 원본은 덮어쓰지 않고 따로 남겨 둔다.
          try { localStorage.setItem(`${KEY}-broken-${Date.now()}`, raw); } catch (_) { /* 저장 공간 없음 */ }
          Store.error = '저장된 기록을 읽지 못했어요. 원본은 따로 보관했으니, 백업 파일이 있으면 설정에서 불러와 주세요.';
        } else {
          Store.error = '이 브라우저에서는 기록을 저장할 수 없어요. 시크릿 모드인지 확인해 주세요.';
        }
      }
    },

    save() {
      try {
        localStorage.setItem(KEY, JSON.stringify(Store.data));
        Store.error = null;
        return true;
      } catch (e) {
        Store.error = '방금 입력한 내용을 저장하지 못했어요. 설정에서 백업 파일로 내보내 주세요.';
        return false;
      }
    },

    // 다른 탭에서 바꾼 내용을 따라간다.
    onExternalChange(fn) {
      window.addEventListener('storage', (e) => { if (e.key === KEY) { Store.load(); fn(); } });
    },

    // 저장 공간이 부족할 때 브라우저가 기록을 먼저 지우지 않도록 요청한다.
    keep() {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    },
  };
  root.Store = Store;
})(globalThis);
