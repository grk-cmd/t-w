/* bug-help.js — 📘 버그 제보를 올리기 전 «도움말에 이런 내용이 있어요» — 제목에 맞는 FAQ 하나 찾기 (검사 sim-bug-help.js)
   [왜] 도움말에 답이 있는 질문이 제보로 올라온다. 올리기 전에 답을 보여 주면 기다리지 않고 풀 수 있다.
   [데이터] 도움말 사이트의 검색표(help-site.js SEARCH_URL)를 [등록] 때 받아 앱을 켠 동안 기억한다. 실패는 기억하지 않는다(다음 [등록] 때 다시).
     찾기는 이 PC 안에서만 — 제목을 어디에도 보내지 않는다(비공개 제보 제목도 여기를 지난다).
     규칙은 도움말 사이트와 같은 한 벌(vendor/help-search — firebase/hosting/help/search.js 의 사본).
   ★ 안내일 뿐이라 올리기를 막지 않는다 — 못 받으면 진단 기록에 한 줄 남기고 null(안내 없음).
   classic script — help-search.js 다음 · app.js 보다 먼저 싣는다(window.TwBugHelp). help-site.js 는 만들 때 읽는다. */
(function(){
'use strict';

const HELP_MIN = 3;        // 이 점수부터 «확실함» — 낮추면 진짜 버그 제목에 엉뚱한 FAQ 가 붙는다(sim-bug-help 제목 표)
const FETCH_MS = 3000;     // 받기를 기다리는 시간 — 넘으면 안내 없이 올린다
const TAG_RE = /^\[([^\]]+)\] /;   // FAQ 제목 앞 꼬리표 — [공통] · [Windows] · [mac] · [연동]

/* 검색표 → 이 PC 에 맞는 FAQ 만 담은 표. 다른 OS 의 답은 뺀다. 모양이 틀리면 던진다 */
function faqIndex(d, mac){
  const text = (v) => typeof v === 'string' && v.length > 0;
  if(!d || !Array.isArray(d.pages) || !Array.isArray(d.words) || !Array.isArray(d.faq) || !d.faq.length
    || !d.faq.every((f) => f && Array.isArray(f.q) && text(f.h) && text(f.t) && text(f.p) && typeof f.a === 'string')) throw new Error('검색표 모양이 달라요');
  const other = mac ? 'Windows' : 'mac';
  return { pages: d.pages, words: d.words, chunks: [], faq: d.faq.filter((f) => (TAG_RE.exec(f.h) || [])[1] !== other) };
}

/** @param {{
 *   search: { prepare: Function, search: Function },            // 🔍 찾기 규칙(TwHelpSearch)
 *   fetchIndex: (signal: AbortSignal) => Promise<any>,           // 검색표 받기 — 실패면 던진다
 *   isMac: () => boolean,
 *   openAt: (page: string, anchor: string) => void,              // 도움말 탭을 그 편 · 그 자리로(twNav HELP)
 *   note: (line: string) => void,                                // 진단 기록에 한 줄
 * }} deps */
function createBugHelp(deps){
  const search = deps.search;
  const fetchIndex = deps.fetchIndex;
  const isMac = deps.isMac;
  const openAt = deps.openAt;
  const note = deps.note;
  let prep = null;

  /* 제목 → { title, text, page, anchor } · 확실한 것이 없거나 못 받으면 null(던지지 않는다) */
  async function find(title){
    try{
      if(!prep) prep = search.prepare(faqIndex(await fetchIndex(AbortSignal.timeout(FETCH_MS)), isMac()));
      const r = search.search(prep, title);
      if(!r.answer || r.score < HELP_MIN) return null;
      return { title: r.answer.h.replace(TAG_RE, ''), text: r.answer.t, page: r.answer.p, anchor: r.answer.a };
    }catch(e){
      note('[제보] 도움말 안내를 못 받음: ' + ((e && (e.message || e.name)) || e));
      return null;
    }
  }
  return { find, open: (h) => openAt(h.page, h.anchor) };
}

/* 앱에서 잇기 — 받기 · OS · 진단 기록은 여기서, 도움말 탭은 app.js 가 준다 */
/** @param {{ twNav: { NAV: Record<string, string>, go: Function } }} deps */
function wireBugHelp(deps){
  const twNav = deps.twNav;
  const w = window;
  return createBugHelp({
    search: w.TwHelpSearch,
    fetchIndex: async (signal) => {
      const r = await fetch(w.TwHelpSite.SEARCH_URL, { signal, credentials: 'omit' });
      if(!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    },
    isMac: () => /Mac/.test(navigator.userAgent),
    openAt: (page, anchor) => twNav.go(twNav.NAV.HELP, page, anchor),
    note: (line) => { if(w.companion && w.companion.diagNote) w.companion.diagNote(line); },   // 브라우저 미리보기 · 검사엔 companion 이 없다
  });
}

const out = { HELP_MIN, faqIndex, createBugHelp, wireBugHelp };
if(typeof window !== 'undefined') window.TwBugHelp = out;
if(typeof module !== 'undefined' && module.exports) module.exports = out;
})();
