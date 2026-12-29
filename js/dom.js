(function (root) {
  'use strict';
  // 사용자가 쓴 글은 항상 텍스트로만 넣는다(innerHTML을 쓰지 않는다).
  function fill(el, props, kids) {
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter((c) => c != null && c !== false));
    return el;
  }
  root.h = (tag, props, ...kids) => fill(document.createElement(tag), props, kids);
  root.s = (tag, props, ...kids) => fill(document.createElementNS('http://www.w3.org/2000/svg', tag), props, kids);

  let timer;
  root.toast = (text) => {
    const el = document.getElementById('toast');
    el.textContent = text;
    // 열려 있는 창보다 위에 보이도록 매번 맨 위로 다시 올린다.
    if (el.showPopover) { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); }
    el.classList.add('on');
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('on'), 2200);
  };

  // 아래에서 올라오는 창. 닫히면 문서에서 지운다.
  root.sheet = (title, onclose) => {
    const body = h('div', { class: 'sheet-body' });
    const dlg = h('dialog', { class: 'sheet', 'aria-label': title },
      h('header', { class: 'sheet-head' },
        h('h2', {}, title),
        h('button', { type: 'button', class: 'text-btn', onclick: () => dlg.close() }, '닫기')),
      body);
    dlg.addEventListener('close', () => { dlg.remove(); if (onclose) onclose(); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg);
    dlg.showModal();
    return { dlg, body, close: () => dlg.close() };
  };

  root.ask = (title, text, okLabel) => new Promise((resolve) => {
    let ok = false;
    const box = sheet(title, () => resolve(ok));
    box.body.append(
      h('p', {}, text),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn danger', onclick: () => { ok = true; box.close(); } }, okLabel),
        h('button', { type: 'button', class: 'btn', onclick: () => box.close() }, '취소')));
  });
})(globalThis);
