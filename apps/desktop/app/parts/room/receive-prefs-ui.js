/* receive-prefs-ui.js — 🙅 ⚙ 설정 › 방 연결 탭 맨 아래 «받기» 묶음(B-1129-7): 방 초대 받기 · 친구 요청 받기 · 안 받는 사람(다시 받기).
   값 · 통신은 receive-prefs.js(주인은 API+DB) — 이 모듈은 그리기와 누르기만. 탭을 보일 때마다 불러오고(받았으면 그대로), 바뀌면 다시 그린다.
   [모름] 받기 전 «불러오는 중» · 못 받음 «불러오지 못했어요 [다시 시도]» — 켬 · 끔 · 빈 목록을 그리지 않는다.
   [쓰기 실패] E-ROOM-17 — 칸은 서버 값(지금 값)으로 되돌려 그린다.
   [꺼짐] 서버 기능 표 receivePrefs 가 꺼져 있으면 묶음을 숨기고 불러오지 않는다(지금 화면 그대로).
   classic script(window.TwReceivePrefsUi) — app.js 가 createReceivePrefsUi(deps). 검사: checks/sim-receive-prefs.js */
(function(){

const TEXT = Object.freeze({
  loading: '불러오는 중…',
  failed: '받기 설정을 불러오지 못했어요',
  retry: '다시 시도',
  invites: '🙋 방 초대 받기',
  friends: '👥 친구 요청 받기',
  listBtn: (n) => '안 받는 사람 ' + n + '명',
  listEmpty: '초대를 안 받는 사람이 없어요',
  unblock: '다시 받기',
  unblocked: (name) => name + ' 님의 초대를 다시 받아요',
});

/**
 * @param {{
 *   document: Document,
 *   prefs: { load(force?: boolean): Promise<void>, setPrefs(p: object): Promise<object>, unblock(code: string): Promise<object>, onChange(fn: Function): Function, state(): { load: string, prefs: object|null } },   // receive-prefs.js
 *   enabled: () => boolean,                  // 서버 기능 표 receivePrefs
 *   onTabShown: (fn: (tab: string) => void) => void,   // ⚙ 설정 탭을 보일 때(settings-panel.js)
 *   safeHtml: { text(v: unknown): string, attr(v: unknown): string },   // TwSafeHtml
 *   personName: { shown(name: unknown): string },   // TwPersonName — 빈 이름 표시 한 곳
 *   toast: (msg: string) => void,
 *   notifyError: (code: string, err: unknown) => void,
 * }} deps
 */
function createReceivePrefsUi(deps){
  const doc = deps.document;
  const prefs = deps.prefs;
  const enabled = deps.enabled;
  const safeHtml = deps.safeHtml;
  const personName = deps.personName;
  const esc = safeHtml.attr;   // 속성값(data-code)
  const toast = deps.toast;
  const notifyError = deps.notifyError;
  const $ = (id) => doc.getElementById(id);

  const box = $('fsRecvBox');
  if(!box) throw new Error('[receive-prefs-ui] #fsRecvBox 가 없어요');
  const stateEl = $('fsRecvState'), body = $('fsRecvBody');
  const invitesIn = $('fsRecvInvite'), friendsIn = $('fsRecvFriend');
  const listBtn = $('fsRecvListBtn'), listEl = $('fsRecvList');
  $('fsRecvInviteLbl').textContent = TEXT.invites;
  $('fsRecvFriendLbl').textContent = TEXT.friends;

  let listOpen = false;
  let busy = false;   // 쓰는 동안 칸을 잠근다(두 번 눌러 답이 엇갈리지 않게)

  function render(){
    const on = enabled();
    box.hidden = !on;
    if(!on) return;
    const st = prefs.state();
    if(st.load !== 'ready'){
      body.hidden = true;
      stateEl.hidden = false;
      if(st.load === 'failed'){
        stateEl.innerHTML = safeHtml.text(TEXT.failed) + ' <button type="button" class="ri-pw-btn" data-recv="retry">' + safeHtml.text(TEXT.retry) + '</button>';
      } else {
        stateEl.textContent = TEXT.loading;
      }
      return;
    }
    const p = st.prefs;
    stateEl.hidden = true;
    body.hidden = false;
    if(!busy){   // 저장하는 동안은 누른 값을 둔 채 잠근다 — 끝나면 서버 답(성공) · 서버 값(실패)으로 다시 그린다
      invitesIn.checked = p.roomInvites;
      friendsIn.checked = p.friendRequests;
    }
    invitesIn.disabled = friendsIn.disabled = busy;
    listBtn.textContent = TEXT.listBtn(p.blocked.length);
    listBtn.setAttribute('aria-expanded', listOpen ? 'true' : 'false');
    listEl.hidden = !listOpen;
    if(!listOpen) return;
    listEl.innerHTML = p.blocked.length
      ? p.blocked.map((b) => '<div class="recv-row"><span class="recv-name">' + safeHtml.text(personName.shown(b.name)) + '</span>' +
          '<button type="button" class="ri-pw-btn" data-recv="unblock" data-code="' + esc(b.userCode) + '"' + (busy ? ' disabled' : '') + '>' +
          safeHtml.text(TEXT.unblock) + '</button></div>').join('')
      : '<div class="rc-hint">' + safeHtml.text(TEXT.listEmpty) + '</div>';
  }

  /** 쓰기 한 번 — 잠그고, 실패하면 오류 번호 · 칸은 지금 값으로 되돌린다 */
  async function write(run){
    if(busy) return false;
    busy = true; render();
    try{ await run(); return true; }
    catch(e){ notifyError('E-ROOM-17', e); return false; }
    finally{ busy = false; render(); }
  }

  invitesIn.addEventListener('change', () => { const v = invitesIn.checked; write(() => prefs.setPrefs({ roomInvites: v })); });
  friendsIn.addEventListener('change', () => { const v = friendsIn.checked; write(() => prefs.setPrefs({ friendRequests: v })); });
  listBtn.addEventListener('click', () => { listOpen = !listOpen; render(); });
  box.addEventListener('click', async (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest('[data-recv]') : null;
    if(!btn) return;
    if(btn.dataset.recv === 'retry'){ prefs.load(true); return; }
    if(btn.dataset.recv === 'unblock'){
      const code = btn.dataset.code;
      const st = prefs.state();
      const who = st.prefs && st.prefs.blocked.find((b) => b.userCode === code);
      if(await write(() => prefs.unblock(code))) toast(TEXT.unblocked(personName.shown(who && who.name)));
    }
  });

  prefs.onChange(render);
  deps.onTabShown((tab) => {
    if(tab !== 'room') return;
    render();
    if(enabled()) prefs.load(false);
  });
  render();

  return { render, isBusy: () => busy };
}

const api = Object.freeze({ TEXT, createReceivePrefsUi });
if(typeof window !== 'undefined') window.TwReceivePrefsUi = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
