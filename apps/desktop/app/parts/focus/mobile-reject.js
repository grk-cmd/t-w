/* mobile-reject.js — 📱 폰 연결 «최근 신호가 거절됐어요» 알림(설정 › 포커싱 폰 칸 · 검사 sim-mobile-reject.js)
   책임: 폰이 보낸 신호를 서버가 거절했으면 그 까닭과 고칠 것을 보인다. 마지막 거절 하나는 서버가 갖는다(GET /v2/me/focus/mobile-link — focus-api.js).
     읽는 때는 둘뿐이다 — 포커싱 탭을 열 때(load) · [다시 확인]. 서버 기능 표 `mobileReject` 가 꺼져 있으면 요청하지 않고 아무것도 안 보인다.
   내놓는 것: load(uid) · signal(at)(받아들여진 신호 — 그 앞의 거절은 서버가 지우므로 여기서도 내린다) · clear()(계정 · 키가 바뀜) · render() — 순수: viewOf(st, now, agoText)
   ⚠️ 늦은 답은 버린다(gen) — 읽는 중에 계정 · 키가 바뀌었으면 앞 답이 새 상태를 덮지 않게.
   ⚠️ 못 읽은 것은 «거절 없음» 이 아니다 — 따로 보인다. */
(function(){
'use strict';

/* 서버 까닭 코드 → [무엇이 틀렸나, 고칠 것] */
const TEXTS = Object.freeze({
  CONTENT_TYPE: ['본문 종류가 JSON 이 아니에요.', '폰 자동화의 요청 본문을 JSON 으로 바꿔 주세요.'],
  BODY_NOT_JSON: ['본문이 JSON 모양이 아니에요.', '본문을 «양식» · «파일» 대신 JSON 으로 바꿔 주세요.'],
  ON_NOT_BOOLEAN: ['on 값이 참 · 거짓이 아니에요.', 'on 의 종류를 «불리언» 으로 바꿔 주세요.'],
  APP_TOO_LONG: ['앱 이름이 40자를 넘어요.', 'app 에 적은 앱 이름을 40자 안으로 줄여 주세요.'],
});

/* 화면 한 벌 — now = 서버 시각 ms(모르면 null — 시간 말을 뺀다). 모르는 까닭 코드면 거절 사실만 보인다(까닭을 짐작하지 않는다) */
function viewOf(st, now, agoText){
  const r = st.reject;
  const lines = r && Object.prototype.hasOwnProperty.call(TEXTS, r.reason) ? TEXTS[r.reason] : ['', ''];
  return {
    box: !!r && !st.failed,
    title: r ? '최근 신호가 거절됐어요' + (now === null ? '' : ' (' + agoText(now - r.at) + ')') : '',
    what: lines[0], fix: lines[1],
    failed: st.failed,
    busy: st.busy,
  };
}

/**
 * @param {{
 *   api: { fetchMobileLink: (uid: string) => Promise<{ linked: boolean, lastReject: { at: number, reason: string } | null }> },
 *   enabled: () => boolean,
 *   el: (id: string) => HTMLElement,
 *   now: () => number | null,
 *   agoText: (ms: number) => string,
 *   notifyError: (code: string, err: unknown) => void,
 * }} deps now = 서버 시각(모르면 null)
 */
function createMobileReject(deps){
  const api = deps.api;
  const enabled = deps.enabled;
  const el = deps.el;
  const now = deps.now;
  const agoText = deps.agoText;
  const notifyError = deps.notifyError;

  const st = { uid: null, reject: null, failed: false, busy: false };
  let gen = 0;
  let acceptedAt = 0;   // 마지막으로 받아들여진 신호의 서버 시각 — 읽는 중에 온 신호보다 앞선 거절은 버린다

  function render(){
    const v = viewOf(st, now(), agoText);
    el('fsMobRej').hidden = !v.box;
    el('fsMobRejTitle').textContent = v.title;
    el('fsMobRejWhat').textContent = v.what;
    el('fsMobRejFix').textContent = v.fix;
    el('fsMobRejFail').hidden = !v.failed;
    el('fsMobRejAgain').disabled = el('fsMobRejRetry').disabled = v.busy;
  }

  async function load(uid){
    if(!uid || !enabled() || (st.busy && st.uid === uid)) return;
    const g = ++gen;
    st.uid = uid; st.busy = true;
    render();
    try{
      const d = await api.fetchMobileLink(uid);
      if(g !== gen) return;
      const r = d.linked ? d.lastReject : null;
      st.reject = r && r.at > acceptedAt ? r : null;
      st.failed = false;
    }catch(e){
      if(g !== gen) return;
      st.failed = true;
      notifyError('E-FOCUS-14', e);
    }
    st.busy = false;
    render();
  }

  function signal(at){
    if(!(at > acceptedAt)) return;
    acceptedAt = at;
    if(st.reject && st.reject.at <= at){ st.reject = null; render(); }
  }

  function clear(){
    gen++; acceptedAt = 0;
    st.uid = null; st.reject = null; st.failed = false; st.busy = false;
    render();
  }

  el('fsMobRejAgain').onclick = el('fsMobRejRetry').onclick = () => load(st.uid);

  return { load, signal, clear, render };
}

const api = { createMobileReject, viewOf, TEXTS };
if(typeof window !== 'undefined') window.TwMobileReject = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
