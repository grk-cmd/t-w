/* web-login.js — 🌐 [내 정보] 웹에서 로그인 · 계정 탭 «웹 로그인 기기» (검사 sim-web-login.js)
   책임: [웹에서 로그인](#miWebLogin) — 티켓을 받아 기본 브라우저로 홈페이지 로그인 주소를 연다.
     계정 탭 «웹 로그인 기기»(#acctWebSessions) — 목록(기기 · 마지막 사용) · 줄마다 [로그아웃] · [모두 로그아웃] · 비었음 · 못 불러옴([다시 시도]).
   deps: api — 웹 로그인 provider(web-login-api.js createWebLoginApi — issueTicket · listSessions · revoke · revokeAll)
         loginUrlOf(ticket) → string | null — 홈페이지 로그인 주소(TwWebLoginApi.loginUrlOf)
         openUrl(url) — 시스템 기본 브라우저로 열기(companion.openBrowser)
         el(id) → Element | null — 화면 칸(document.getElementById)
         make(tag) → Element — 새 칸(document.createElement)
         notifyError — 실패 알림(TwErrorCodes.notify · 번호 · 오류)
         signedIn() → boolean — 이 PC 에 로그인이 있는가(익명 아님 · firebaseAPI.authUser)
   내보냄: createWebLogin(deps) → { loadSessions() → Promise<void>, syncVisible() → boolean, state() → { load, sessions } }
     로그인이 없으면 [웹에서 로그인] 줄(#miWebLoginRow)과 «웹 로그인 기기» 구획을 숨기고 요청하지 않는다(티켓 · 목록이 늘 실패해 E-ACC-12 가 뜨던 것).
     load = 'idle' | 'loading' | 'ready' | 'failed' — 'failed' 는 빈 목록과 다르게 그린다(sessions 는 null · 모름).
   부르는 곳: my-info.js 가 열 때 syncVisible(deps onOpen) · 계정 탭을 열 때 loadSessions(deps onAcctTab). 버튼은 만들 때 건다.
   ⚠️ 티켓 · 주소를 로그 · 오류 기록에 넘기지 않는다(notifyError 에는 ApiError 만).
   ⚠️ 기기 이름은 서버가 준 글이다 — textContent 로만 넣는다. */
(function(){
'use strict';

const LOAD = Object.freeze({ IDLE: 'idle', LOADING: 'loading', READY: 'ready', FAILED: 'failed' });
const TEXT = Object.freeze({
  loading: '불러오는 중…',
  empty: '웹에서 로그인한 기기가 없어요',
  failed: '웹 로그인 기기를 불러오지 못했어요',
  retry: '다시 시도',
  logout: '로그아웃',
  logoutAll: '모두 로그아웃',
  lastUsed: '마지막 사용 ',
});

const pad2 = (n) => String(n).padStart(2, '0');
/* ms → «M/D HH:MM»(이 PC 시각) */
function whenText(t){
  const d = new Date(t);
  return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

/** @param {{
 *   api: { issueTicket: () => Promise<string>, listSessions: () => Promise<Array<{ id: string, deviceLabel: string, createdAt: number, lastUsedAt: number, expiresAt: number }>>, revoke: (id: string) => Promise<'ok'|'gone'>, revokeAll: () => Promise<void> },
 *   loginUrlOf: (t: string) => string|null,
 *   openUrl: (url: string) => void,
 *   el: (id: string) => any,
 *   make: (tag: string) => any,
 *   notifyError: (code: string, err: unknown) => void,
 *   signedIn: () => boolean
 * }} deps
 *   api 는 web-login-api.js 의 createWebLoginApi · el 은 document.getElementById · make 는 document.createElement · notifyError 는 TwErrorCodes.notify */
function createWebLogin(deps){
  const api = deps.api;
  const loginUrlOf = deps.loginUrlOf;
  const openUrl = deps.openUrl;
  const el = deps.el;
  const make = deps.make;
  const notifyError = deps.notifyError;
  const signedIn = deps.signedIn;

  let load = LOAD.IDLE, sessions = null, gen = 0, ticketBusy = false;
  const busy = new Set();   // 끊는 중인 세션 id · '*' = 모두

  /* 로그인이 있을 때만 버튼 줄 · 기기 구획을 보인다 */
  function syncVisible(){
    const on = !!signedIn();
    const row = el('miWebLoginRow'), box = el('acctWebSessions');
    if(row) row.style.display = on ? '' : 'none';
    if(box) box.style.display = on ? '' : 'none';
    return on;
  }

  async function openWebLogin(){
    if(ticketBusy || !syncVisible()) return;
    const btn = el('miWebLogin');
    ticketBusy = true; if(btn) btn.disabled = true;
    try{
      const url = loginUrlOf(await api.issueTicket());
      if(!url) throw Object.assign(new Error('티켓 모양이 달라요'), { code: 'SHAPE' });
      openUrl(url);
    }catch(e){ notifyError('E-ACC-11', e); }
    finally{ ticketBusy = false; if(btn) btn.disabled = false; }
  }

  async function loadSessions(){
    const my = ++gen;
    if(!syncVisible()){ load = LOAD.IDLE; sessions = null; return; }   // 로그인 없음 — 묻지 않는다(늦게 온 앞 답도 gen 으로 버려진다)
    load = LOAD.LOADING; render();
    try{
      const list = await api.listSessions();
      if(my !== gen) return;
      sessions = list; load = LOAD.READY;
    }catch(e){
      if(my !== gen) return;
      sessions = null; load = LOAD.FAILED;
      notifyError('E-ACC-12', e);
    }
    render();
  }

  async function revokeOne(id){
    if(busy.size) return;
    busy.add(id); render();
    try{
      await api.revoke(id);   // 'gone'(이미 없음)도 목록에서 뺀다 — 서버에 없는 것이 맞는 끝 상태다
      if(sessions) sessions = sessions.filter((s) => s.id !== id);
    }catch(e){ notifyError('E-ACC-13', e); }
    finally{ busy.delete(id); render(); }
  }

  async function revokeAll(){
    if(busy.size) return;
    busy.add('*'); render();
    try{ await api.revokeAll(); sessions = []; }
    catch(e){ notifyError('E-ACC-13', e); }
    finally{ busy.delete('*'); render(); }
  }

  function render(){
    const box = el('acctWebSessions'); if(!box) return;
    const list = el('acctWebList'), msg = el('acctWebMsg'), retry = el('acctWebRetry'), all = el('acctWebAll');
    if(!list || !msg || !retry || !all) return;
    list.textContent = '';
    const ready = load === LOAD.READY, failed = load === LOAD.FAILED;
    const rows = ready ? sessions : [];
    msg.textContent = failed ? TEXT.failed : (ready ? (rows.length ? '' : TEXT.empty) : TEXT.loading);
    msg.style.display = msg.textContent ? '' : 'none';
    msg.style.color = failed ? 'var(--win-error)' : '';
    retry.style.display = failed ? '' : 'none';
    all.style.display = rows.length ? '' : 'none';
    all.disabled = busy.size > 0;
    for(const s of rows){
      const row = make('div'); row.className = 'acct-web-row';
      const info = make('div'); info.className = 'acct-web-info';
      const name = make('div'); name.className = 'acct-web-name'; name.textContent = s.deviceLabel;
      const sub = make('div'); sub.className = 'acct-web-sub'; sub.textContent = TEXT.lastUsed + whenText(s.lastUsedAt);
      info.appendChild(name); info.appendChild(sub);
      const b = make('button'); b.type = 'button'; b.className = 'lc-btn acct-web-out'; b.textContent = TEXT.logout;
      b.disabled = busy.size > 0;
      b.addEventListener('click', () => { revokeOne(s.id); });
      row.appendChild(info); row.appendChild(b);
      list.appendChild(row);
    }
  }

  const btn = el('miWebLogin'); if(btn) btn.addEventListener('click', () => { openWebLogin(); });
  const retryBtn = el('acctWebRetry'); if(retryBtn) retryBtn.addEventListener('click', () => { loadSessions(); });
  const allBtn = el('acctWebAll'); if(allBtn) allBtn.addEventListener('click', () => { revokeAll(); });

  return {
    loadSessions,
    syncVisible,
    state: () => ({ load, sessions: sessions ? sessions.slice() : null }),
  };
}

const api = { createWebLogin, whenText, LOAD, TEXT };
if(typeof window !== 'undefined') window.TwWebLogin = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
