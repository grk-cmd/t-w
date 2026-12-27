/* bug-log-ui.js — 🩺 버그 제보 진단 기록의 화면 조각 (검사 sim-bug-logs.js · 게시판에 끼우는 곳은 bug-board-ui.js)
   ・consent — 글쓰기의 개인정보 동의 칸(#bbWLogsBox) · «오류 · 멈춤» 에서 끌 때 한 번 더 묻는 칸(#bbLogsAsk)
   ・picker — 글쓴이 답글의 [파일 고르기](보관본이 없는 PC). 고르면 바로 싸고(main log-keep.js packText), 올리기는 부르는 쪽이 넘긴 send
   ・html 조각 — 요청 안내 · 글쓴이의 동의 줄 · 운영자의 동의 표시와 요청 칸 · 받은 기록 줄(내용은 웹 관리자에서 받는다)
   서버 경로를 모른다. 문구는 bug-board.js BUG_LOG_TEXT. classic script — bug-board.js 다음 · bug-board-ui.js · app.js 보다 먼저(window.TwBugLogUi). */
(function(){
'use strict';

const READ_MAX = 4 * 1024 * 1024;   // 고른 파일에서 읽는 끝부분 — main 이 최근 2MB 만 쓴다

/** @param {{
 *   lib: typeof window.TwBugBoard, safeHtml: { text: Function, attr: Function },
 *   enabled: () => boolean,                                            // 서버 기능 표 bugLogs
 *   packText: (text: string, maxBytes: number) => Promise<null | { bytes: Uint8Array, coversFrom: string, coversTo: string }>,
 *   warn: Function,
 * }} deps */
function createBugLogUi(deps){
  const lib = deps.lib, safeHtml = deps.safeHtml, enabled = deps.enabled, packText = deps.packText, warn = deps.warn;
  const T = lib.BUG_LOG_TEXT;
  const $ = (id) => document.getElementById(id);
  const esc = safeHtml.text;
  const place = () => T.place(/Mac/.test(navigator.userAgent || ''));

  /* ── 글쓰기 동의 칸 ── */
  let noticeOn = false;   // 공지를 쓰는 중이면 칸을 숨긴다
  const shown = () => enabled() && !noticeOn;
  const askEl = () => $('bbLogsAsk');
  const hideAsk = () => askEl().classList.remove('on');
  const consent = {
    paint(notice){ noticeOn = !!notice; $('bbWLogsBox').hidden = !shown(); $('bbWLogsAt').textContent = place(); },
    set(v){ $('bbWLogs').checked = v !== false; },
    /* 칸이 보일 때만 true · false. 안 보이면 null(본문에 싣지 않는다) */
    picked: () => (shown() ? $('bbWLogs').checked === true : null),
    hideAsk,
    askOpen: () => askEl().classList.contains('on') && askEl().offsetParent !== null,
  };
  function bind(){
    if(!$('bbWLogs')) return;
    $('bbWLogs').addEventListener('change', () => {
      if($('bbWLogs').checked || $('bbWCat').value !== lib.BUG_LOG_ASK_CAT) return;
      $('bbWLogs').checked = true;   // 고를 때까지는 켜 둔다 — Esc · × 는 [유지]
      askEl().classList.add('on');
      $('bbLogsKeep').focus();
    });
    $('bbLogsOff').addEventListener('click', () => { $('bbWLogs').checked = false; hideAsk(); });
    $('bbLogsKeep').addEventListener('click', hideAsk);
    $('bbLogsX').addEventListener('click', hideAsk);
  }
  bind();

  /* ── 답글의 [파일 고르기] ── errEl 에 왜 못 붙였나를 적는다 · max = 서버가 준 압축 크기 상한 */
  function picker(root, errEl, max){
    const items = [];   // { kind, name, bytes, coversFrom, coversTo, id(올렸으면) } — 종류마다 하나
    let reading = 0, sending = false;
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text) e.textContent = text; return e; };
    const head = mk('div', 'bb-att-h', T.pickHead + ' '), files = mk('div', 'bb-log-files'), input = mk('input'), btn = mk('button', 'bb-btn', T.pick);
    head.appendChild(mk('small', '', T.pickNote));
    input.type = 'file'; input.accept = '.log,.1,.txt'; input.multiple = true; input.hidden = true;
    btn.type = 'button'; btn.addEventListener('click', () => { if(!sending) input.click(); });
    root.append(head, files, input, mk('div', 'bb-hint', place()));
    function draw(){
      files.textContent = '';
      files.appendChild(btn); btn.disabled = sending;
      for(const it of items){
        const row = mk('span', 'bb-log-file', it.name + ' '), x = mk('button', 'bb-sim-x', '×');
        x.type = 'button'; x.title = '파일 빼기'; x.setAttribute('aria-label', '파일 빼기'); x.disabled = sending;
        x.addEventListener('click', () => { if(sending) return; items.splice(items.indexOf(it), 1); draw(); });
        row.appendChild(x); files.appendChild(row);
      }
      if(reading) files.appendChild(mk('span', 'bb-hint', T.reading));
    }
    async function add(list){
      if(sending) return;
      errEl.textContent = '';
      for(const f of list){
        const kind = lib.logKindOf(f.name);
        if(!kind){ errEl.textContent = T.wrongFile; continue; }
        reading++; draw();
        try{
          const p = await packText(await f.slice(Math.max(0, f.size - READ_MAX)).text(), max);
          if(!p) errEl.textContent = T.unreadable;
          else{
            const i = items.findIndex((x) => x.kind === kind), it = Object.assign({ kind, name: f.name }, p);
            if(i >= 0) items[i] = it; else items.push(it);   // 같은 종류를 다시 고르면 바꾼다
          }
        }catch(e){ errEl.textContent = T.unreadable; warn('[버그제보] 기록 파일 읽기 실패', (e && e.message) || e); }
        finally{ reading--; draw(); }
      }
    }
    input.addEventListener('change', () => { const l = Array.from(input.files || []); input.value = ''; add(l); });
    draw();
    return {
      count: () => items.length,
      busy: () => reading > 0,
      /* 아직 안 올린 것만 차례로 올리고 전부의 번호를 준다. 실패하면 던진다(올린 것은 기억) */
      async upload(send){
        sending = true; draw();
        try{
          for(const it of items) if(!it.id) it.id = await send(it);
          return items.map((it) => it.id);
        }finally{ sending = false; draw(); }
      },
    };
  }

  /* ── 상세 화면 조각 ── */
  const askNote = (canPick) => '<div class="bb-ask-note">' + esc(canPick ? T.askedMine : T.asked) + '</div>';
  const canPick = (post, kept) => enabled() && post.mine && post.canLog && !(kept && post.logsConsent === true);   // 자동으로 보낼 글이 아니면 보관본이 있어도 손으로 붙인다
  /* 글쓴이 — 동의한 내 글(해결 전)에 지금 상태와 [그만두기] */
  function authorHtml(post, kept){
    if(!enabled() || !post.mine || post.notice || post.logsConsent !== true || lib.BUG_RESOLVED.indexOf(post.status) >= 0) return '';
    return '<div class="bb-row2 bb-log-mine"><span>' + esc(kept ? T.mineKept : T.mineAgreed) + '</span>' +
      '<button class="bb-btn" type="button" data-act="logsOff">' + esc(T.stop) + '</button></div>';
  }
  /* 운영자 — 동의 표시 · 요청 칸 */
  function adminHtml(post){
    if(!enabled() || post.notice) return '';
    const c = post.logsConsent;
    return '<div class="bb-log-ask">' + (c === null ? '' : '<div>' + esc(c ? T.agreed : T.notAgreed) + '</div>') +
      '<label class="bb-ask"><input type="checkbox" id="bbALogs"> ' + esc(c === true ? T.askAuto : T.askPick) + '</label></div>';
  }
  /* 운영자에게만 온다 — 종류 · 크기 · 기간 */
  function logsHtml(logs, fmt){
    if(!enabled() || !logs.length) return '';
    return '<div class="bb-img-note">' + logs.map((l) => '<div>' + esc(T.row(l, fmt)) + '</div>').join('') + '<div>' + esc(T.download) + '</div></div>';
  }
  return { consent, picker, askNote, canPick, authorHtml, adminHtml, logsHtml };
}

const out = { createBugLogUi, READ_MAX };
if(typeof window !== 'undefined') window.TwBugLogUi = out;
if(typeof module !== 'undefined' && module.exports) module.exports = out;
})();
