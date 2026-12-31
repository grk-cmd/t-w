/* bug-status-board.js — 📋 버그 현황판 — [제보하기] 를 누르면 글쓰기보다 먼저 나오는 «이미 알고 있는 문제» 창 (검사 sim-bug-status-board.js)
   [왜] 같은 버그가 여러 번 제보된다. 관리자가 웹 관리자에서 채택한 제보의 제목 · 내용 · 신호만 보여 준다 —
     원래 제보의 번호 · 글쓴이 · 본문은 서버가 주지 않는다(비공개 · 익명 제보도 채택할 수 있어서).
   [데이터] 원본은 서버. deps.api.board() 의 답 { items:[{ id, title, body, signal, postedAt }] } 를 itemsOf 가 화면 모양으로 바꾼다. 모양이 틀리면 던진다(빈 현황판으로 돌리지 않는다).
     서버 endpoint 가 생기기 전엔 그 자리에 TwServerFeatures.noServer('bugStatusBoard') 를 받고, 화면(bug-board-ui.js)이 기능 표를 보고 부르지 않는다(#1498).
   ⚠️ 창 #bbStatus 는 .bb-sim 칸 — ESC 스택(shared/win-stack.js ESC_YIELD_SEL)이 보이는 동안 마이홈을 닫지 않고 양보하고, 닫기는 bug-board-ui.js 키 처리가 한다.
   classic script — bug-board.js 다음 · bug-board-ui.js · app.js 보다 먼저 싣는다(window.TwBugStatusBoard). */
(function(){
'use strict';

const shapeError = (why) => Object.assign(new Error('현황판 응답 모양이 달라요 — ' + why), { code: 'SHAPE' });
const nonEmpty = (v) => typeof v === 'string' && v.length > 0;

/* 서버 답 → [{ id, title, body, signal, at }]. 신호 차례(완료 → 작업 중 → 대기) · 같은 신호는 최근 것부터 */
function itemsOf(d, signals){
  if(!d || !Array.isArray(d.items)) throw shapeError('items 없음');
  const order = signals.map((s) => s[0]);
  return d.items.map((x) => {
    const signal = x && typeof x.signal === 'string' ? x.signal.toLowerCase() : '';
    const at = x ? Date.parse(x.postedAt) : NaN;
    if(!x || !nonEmpty(x.id) || !nonEmpty(x.title) || !nonEmpty(x.body) || order.indexOf(signal) < 0 || !isFinite(at)) throw shapeError('줄');
    return { id: x.id, title: x.title, body: x.body, signal, at };
  }).sort((a, b) => order.indexOf(b.signal) - order.indexOf(a.signal) || b.at - a.at);
}

/** @param {{
 *   api: { board: () => Promise<any> },                         // 현황판 받기 — 서버 답 그대로
 *   lib: { BUG_SIGNALS: ReadonlyArray<[string, string, string]> },   // [열쇠, 이름, 색 설명] (bug-board.js)
 *   safeHtml: { text: (s: string) => string, attr: (s: string) => string },   // TwSafeHtml
 * }} deps */
function createBugStatusBoard(deps){
  const api = deps.api;
  const lib = deps.lib;
  const safeHtml = deps.safeHtml;

  const $ = (id) => document.getElementById(id);
  const dot = (signal) => '<i class="bb-sb-dot ' + safeHtml.attr(signal) + '"></i>';
  const nameOf = (signal) => lib.BUG_SIGNALS.find((s) => s[0] === signal)[1];
  const day = (ms) => { const d = new Date(ms), p = (n) => String(n).padStart(2, '0'); return p(d.getMonth() + 1) + '.' + p(d.getDate()); };
  let onWrite = null;

  const itemHtml = (it) => '<div class="bb-sb-item"><button class="bb-sb-h" type="button" aria-expanded="false">' + dot(it.signal) +
    '<span class="bb-sb-sig">' + safeHtml.text(nameOf(it.signal)) + '</span><b class="bb-sb-t">' + safeHtml.text(it.title) + '</b>' +
    '<span class="bb-who">' + day(it.at) + '</span><span class="bb-sb-ar" aria-hidden="true"></span></button>' +
    '<div class="bb-sb-b" hidden>' + safeHtml.text(it.body) + '</div></div>';

  /* write = [여기 없어요. 제보하기] 를 눌렀을 때 이어 갈 일 */
  function show(items, write){
    onWrite = write;
    $('bbStatusHead').textContent = '📋 버그 현황판 ' + items.length;
    $('bbStatusLegend').innerHTML = lib.BUG_SIGNALS.map((s) => '<span>' + dot(s[0]) + safeHtml.text(s[2]) + '</span>').join('');
    $('bbStatusRows').innerHTML = items.map(itemHtml).join('');
    $('bbStatus').classList.add('on');
    $('bbStatusClose').focus();
  }
  function hide(){ $('bbStatus').classList.remove('on'); onWrite = null; }
  // 보이는 동안만 «열림» — 마이홈을 닫거나 다른 탭으로 옮기면 숨은 채 남은 칸이 Esc 를 가로채지 않게
  const isOpen = () => $('bbStatus').classList.contains('on') && $('bbStatus').offsetParent !== null;

  function toggle(e){
    const h = e.target.closest('.bb-sb-h'); if(!h) return;
    const open = h.getAttribute('aria-expanded') !== 'true';
    h.setAttribute('aria-expanded', String(open));
    h.nextElementSibling.hidden = !open;
  }
  if($('bbStatus')){
    $('bbStatusRows').addEventListener('click', toggle);
    $('bbStatusClose').addEventListener('click', hide);
    $('bbStatusX').addEventListener('click', hide);
    $('bbStatusGo').addEventListener('click', () => { const next = onWrite; hide(); if(next) next(); });
  }

  return { load: async () => itemsOf(await api.board(), lib.BUG_SIGNALS), show, hide, isOpen };
}

const out = { itemsOf, createBugStatusBoard };
if(typeof window !== 'undefined') window.TwBugStatusBoard = out;
if(typeof module !== 'undefined' && module.exports) module.exports = out;
})();
