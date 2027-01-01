/* license-gate.js — 🎟️ 게이트 — 켤 때 로그인 · 서버 가입 확인 · 초대 코드 · 계정 만들기 · 초대장 버튼 · 라이선스 키
   app.js «🎟️ 초대장 (앱 접근 제한)» 구역 본문을 옮긴 모듈이다(앱 FSD 31번 — docs/APP_FSD_MAP.md). 관리자 📊 통계 · 🎟️ 초대권 지급은 app.js 가 이 모듈 바로 뒤에서 만든다.
   ★ awayPicMod · creatorOpen · FRIEND_CODE_LOGIN_RE 는 이름() 으로 읽는다(모듈을 만드는 줄보다 뒤에 선언되거나 app.js 가 다시 대입하는 값).
   ★ 프리미엄 깃발 바꾸기(_setPremium)는 계정 핵심 상태(account-state.js)에 있고 부르는 곳은 서버 확인을 반영하는 license-premium.js 뿐이다 — 이 모듈은 프리미엄이 바뀌면 다시 그리기를 onPremiumChanged 로 건다.
   ★ 0.13 — 켤 때 로그인 · 서버 가입 확인은 login-flow.js(GET /v2/me), 초대 코드 확인 · 가입 · 내 초대는 서버(user-api.js)가 한다.
     옛 갈래(기기 토큰으로 초대 소진 · 앱이 uid · 친구 코드를 만들어 묶기 · 기존 사용자 가입 I · 로그인 필요 K · grandfather 초대권 · 계정 사본)는 걷었다.
   ★ 밖에서 부르는 이름: INVITE_GRANT_MAX · checkInviteGate · refreshInviteBtn — app.js 는 licenseGateMod.이름 으로 부른다.
   ⚠️ document · window · firebaseAPI · localStorage 등 브라우저 · 다른 모듈 전역은 예전처럼 전역 이름으로 쓴다(app.js 앞에 싣는 classic script).
   ⚠️ 전역 이름은 TwLicenseGate — 크로미움 내장 전역과 겹치지 않게 Tw 접두사(#103).
   검사: checks/sim-license-gate.js */
(function(){

function createLicenseGate(deps){
const FRIEND_CODE_LOGIN_RE = deps.FRIEND_CODE_LOGIN_RE;   // 읽는 함수
const _loginDoFriendCode = deps._loginDoFriendCode;
const _loginDoGoogle = deps._loginDoGoogle;
const _enterAccount = deps._enterAccount;   // 서버 계정으로 이 PC 맞추기(account.js) → { ok, switched }
const twNav = deps.twNav;   // 🧭 창 열기 통로(nav.js) — «계정에 들어감» 을 켜는 순서 모듈(app-boot.js)에 알린다
const notifyError = deps.notifyError;   // 번호 토스트(error-codes.js)
const _wipeAccountLocal = deps._wipeAccountLocal;   // 이 PC 계정 몫 지우기(account.js)
const loginFlowMod = deps.loginFlowMod;   // 🔑 로그인 흐름(login-flow.js) — 켤 때 판정 · 가입 · realtime · 로컬 모드
const userApiMod = deps.userApiMod;   // 🪪 계정 provider(user-api.js) — 초대 확인 · 내 초대 · 화면 문구
const SIGNUP_CODE_PLACEHOLDER = 'MATE-····';   // 친구 코드는 서버가 가입 때 정한다 — 가입 전엔 자리 표시만
const applyDeskCatalogRefToSeat = deps.applyDeskCatalogRefToSeat;
const applyDeskItemsTo = deps.applyDeskItemsTo;
const awayPicMod = deps.awayPicMod;   // 읽는 함수
const creatorOpen = deps.creatorOpen;   // 읽는 함수
const getMyUserId = deps.getMyUserId;
const refreshAccountTab = deps.refreshAccountTab;
const refreshCustomStatusMenuItem = deps.refreshCustomStatusMenuItem;
const googleConfirmMod = deps.googleConfirmMod;   // 🔑 구글을 붙이기 전에 묻기(google-confirm.js)
const refreshTheme = deps.refreshTheme;   // 👑 테마 내 색 — 프리미엄일 때만 보인다(다시 걸고 설정 칸 다시 그리기)
const refreshFont = deps.refreshFont;   // 🔤 창 글꼴 — 내 PC 글꼴은 프리미엄일 때만(다시 걸고 칸 다시 그리기)
const refreshLicenseUI = deps.refreshLicenseUI;
const paintLicenseLabel = deps.paintLicenseLabel;   // 런처 [라이선스] 단추 글(license-ui.js) — 모르면 «확인 중»
const refreshLauncherPreview = deps.refreshLauncherPreview;   // 런처가 열려 있으면 미리보기(전용 책상 · 아이템)를 다시 그린다
const renderCrItems = deps.renderCrItems;
const renderWardrobe = deps.renderWardrobe;   // 👕 꾸미기 창 다시 그리기 — 프리미엄을 확인하면 «라이선스 확인 중» 탭을 지금 값으로
const seats = deps.seats;
const toast = deps.toast;
const onPremiumChanged = deps.onPremiumChanged;
const _acctRelaunchAfterDetach = deps._acctRelaunchAfterDetach;
const takeLeft = deps.takeLeft;   // 로그아웃 · 탈퇴 뒤 다시 켠 켜기에서 한 번 읽고 지우는 안내 글(account-state.js) — 없으면 null
const _rcStore = deps._rcStore;   // 원격 설정 한 벌(account-state.js)
function inviteGateOn(){ const s = _rcStore(); return s ? s.inviteGate() : true; }
const INVITE_GRANT_MAX = 3;                 // 관리자가 한 번에 지급할 수 있는 최대 초대권 수
const BYE_SWITCH = 'switch';                // realtime 작별 까닭(rt-hub.js BYE_WHY) — 계정을 바꿔 다시 켤 때

/* ═══ 🔑 켤 때 — 로그인 · 서버 가입 확인 (0.13 — login-flow.js 판정 · 설계 03-auth 3-3-1) ═══
   in     → 이 PC 를 서버 계정에 맞춘다(_enterAccount). uid 가 바뀌었으면 다시 켠다 · 아니면 «계정에 들어감» 을 알린다 — 옛 값 옮기기 → realtime → 계정 기능 시작 · 0.13 첫 실행은 app-boot.js 차례 표가 한다.
   local  → 서버에 닿지 못함 · 점검 — «서버에 연결할 수 없어요» 화면(로컬 모드 없음 · 서버가 원본). [다시 시도] · realtime ready 가 계정을 다시 묻고, 닿으면 위와 같이.
            restoring 이면(저장된 로그인의 첫 답이 늦음) 같은 카드에 «연결 중 · 로그인을 확인하는 중» — 기다리는 동안은 버튼 없이, 상한을 넘기면 [다시 시도].
   signup → 로그인은 됐는데 서버에 계정이 없다(가입 전 · 탈퇴 · 관리자가 지움) — 이 PC 계정 몫을 지우고 게이트.
   login  → 게이트(초대 코드 · 구글 · 친구 코드 로그인). 로그인 없이 쓰는 길은 없다(ADR-0006). */
let _leftNotice = null;   // 이번 켜기에서 읽은 안내 — 로그인 화면이 뜰 때 한 번 보이고 비운다
async function checkInviteGate(){
  _leftNotice = takeLeft();
  const c = await loginFlowMod.confirm({ onRestoreWait: ()=>_offlineCard(OFFLINE_TEXT.restoreWait) });
  if(c.state !== 'local') _hideOfflineCard();   // 복원 기다림 카드를 띄웠다면 걷고 평소 차례로
  return await _afterConfirm(c);
}
async function _afterConfirm(c){
  if(c.state === 'in'){
    const r = _enterAccount(c.me, loginFlowMod.identity());
    if(r.ok && r.switched){ _relaunchSoon('🔑 계정을 맞췄어요. 앱을 다시 시작하는 중이에요…'); return true; }
    if(r.ok){ _entered(c.me); return true; }
    return await _showInviteGate();
  }
  if(c.state === 'local') return await _showOfflineGate(c);   // 서버에 닿지 못하면 로컬 모드 없이 막는다(서버가 원본)
  if(c.state === 'signup' && getMyUserId()) _wipeAccountLocal();   // 서버에 이 계정이 없다 — 이 PC 계정 몫을 지운다(로그인은 게이트에서 다시)
  return await _showInviteGate();
}
/* 이 PC 를 서버 계정에 맞췄고 앱을 다시 켤 일이 없다 — 계정 기능 시작을 부탁한다(차례는 app-boot.js) */
function _entered(me){ twNav.go(twNav.NAV.ACCOUNT_ENTERED, me); }
/* 🔌 서버에 연결할 수 없어요 — 같은 오버레이의 카드. [다시 시도] 를 누르거나 realtime 이 다시 붙으면(ready) 계정을 한 번 다시 묻는다(타이머 없음).
   누른 [다시 시도] 가 또 닿지 못하면 오류 번호 E-ACC-03 한 번 · 화면은 그대로. 닿으면 평소 켜기 차례로 간다. */
/* 카드 글 — 서버에 닿지 못함 · 저장된 로그인 확인을 기다리는 중(버튼 없음) · 기다림 상한을 넘김(버튼) */
const OFFLINE_TEXT = {
  offline: { title: '서버에 연결할 수 없어요', desc: '인터넷 연결을 확인하고 다시 시도해 주세요', retry: true },
  restoreWait: { title: '연결 중', desc: '로그인을 확인하는 중이에요. 잠시만 기다려 주세요', retry: false },
  restoreSlow: { title: '연결 중', desc: '로그인을 확인하는 중이에요. 답이 늦어요. 다시 시도를 눌러 주세요', retry: true },
};
const _offlineTextOf = (c)=>(c && c.restoring ? OFFLINE_TEXT.restoreSlow : OFFLINE_TEXT.offline);
/* 같은 오버레이의 카드를 글 t 로 띄운다 → 띄웠으면 true(마크업이 없으면 false) */
function _offlineCard(t){
  const $ = (id)=>document.getElementById(id);
  const ov = $('inviteGateOverlay'), card = $('offlineCard'), btn = $('offlineRetry');
  if(!ov || !card || !btn) return false;
  const hCard = $('inviteGateCard'), aCard = $('signupCard'), title = $('offlineTitle'), desc = $('offlineDesc');
  if(hCard) hCard.style.display = 'none';
  if(aCard) aCard.style.display = 'none';
  if(title) title.textContent = t.title;
  if(desc) desc.textContent = t.desc;
  btn.style.display = t.retry ? '' : 'none';
  card.style.display = 'block';
  ov.style.display = 'flex';
  return true;
}
function _hideOfflineCard(){
  const card = document.getElementById('offlineCard');
  if(!card || card.style.display !== 'block') return;
  const ov = document.getElementById('inviteGateOverlay'), hCard = document.getElementById('inviteGateCard');
  card.style.display = 'none'; if(ov) ov.style.display = 'none'; if(hCard) hCard.style.display = '';
}
function _showOfflineGate(first){
  return new Promise(resolve=>{
    if(!_offlineCard(_offlineTextOf(first))){ resolve(false); return; }   // 마크업이 없으면 못 들어간다
    const btn = document.getElementById('offlineRetry');
    const msg = document.getElementById('offlineMsg');
    const say = (t)=>{ if(!msg) return; msg.textContent = t || ''; msg.style.display = t ? 'block' : 'none'; };
    loginFlowMod.waitForServer((c)=>{
      _hideOfflineCard();
      _afterConfirm(c).then(resolve, ()=>resolve(false));
    });
    let last = first;   // 마지막 답 — 복원 기다림이면 누르는 동안 «확인하는 중»(버튼 숨김 · 첫 답을 다시 기다린다)
    btn.onclick = async ()=>{
      btn.disabled = true; say('');
      if(last && last.restoring) _offlineCard(OFFLINE_TEXT.restoreWait);
      let r = null;
      try{ r = await loginFlowMod.retryNow(); }catch(_){ r = null; }
      btn.disabled = false;
      if(!r){ _offlineCard(_offlineTextOf(last)); return; }   // 다른 신호가 이미 묻는 중 — 화면은 마지막 답 그대로
      if(r.state === 'local'){
        last = r;
        _offlineCard(_offlineTextOf(r));
        if(r.restoring){ say('아직 로그인을 확인하지 못했어요'); return; }   // 서버 요청 실패가 아니다 — 오류 번호 없음 · 로그인은 그대로
        say(r.limited ? '요청이 많아요. 잠시 뒤 다시 눌러 주세요' : '아직 연결되지 않았어요');
        notifyError('E-ACC-03', r.reason);
      }
    };
  });
}
/* 계정을 바꿔 다시 켠다 — 켜 둔 realtime 연결이 있으면 작별(bye{switch}) 뒤에(못 닿으면 앱 끄기의 quit 이 한 번 더) */
function _switchRelaunch(onFallback){
  Promise.resolve(loginFlowMod.release(BYE_SWITCH)).catch(()=>{}).then(()=>_acctRelaunchAfterDetach(onFallback));
}
function _relaunchSoon(text){
  toast(text);
  _switchRelaunch(()=>{ toast('앱을 완전히 종료했다가 다시 실행해 주세요'); });
}

/* 🎉 [회원가입 설계 §7-J · §4 (가) · 개정 13] 가입 완료 — J(비밀번호) · J2(구글).
   opts: { code, google, dim, startLabel } · 돌려주는 약속은 [시작하기]를 누를 때 풀린다(부르는 쪽이 재시작 또는 닫기).
   ★ 되찾기 코드는 없다((가)) — 비밀번호를 잊으면 로그인돼 있는 PC 의 계정 탭에서 바꾼다.
   ★ [구글도 연결하기]는 **지금 세션에 구글을 붙인다**(서버 POST /v2/me/google · 같은 authUid) — 로그인을 바꾸는 _loginDoGoogle 과 다르다. */
const LINK_REAUTH_LATER = '로그인한 지 오래됐어요. 나중에 내 정보 › 계정 탭에서 [연결하기]로 붙여 주세요';
function _showSignupDone(opts){
  const o = opts || {};
  return new Promise(resolve=>{
    const ov = document.getElementById('signupDoneOverlay');
    if(!ov){ resolve(); return; }
    const $e = id => document.getElementById(id);
    const intro = $e('sdIntro'), codeEl = $e('sdCode'), pwNote = $e('sdPwNote'), warn = $e('sdWarn');
    const gNote = $e('sdGoogleNote'), msg = $e('sdMsg'), start = $e('sdStart'), gBtn = $e('sdGoogle');
    const say = (t, isErr)=>{ if(!msg) return; msg.textContent = t || ''; msg.style.color = isErr ? 'var(--win-error)' : 'var(--ink-soft)'; msg.style.display = t ? 'block' : 'none'; };
    if(codeEl) codeEl.textContent = o.code || '-';
    if(intro) intro.innerHTML = o.google ? '가입됐어요! 다음부터는 <b>구글로 로그인</b>하면 돼요.' : '가입됐어요! 이제 이 아이디로 어느 컴퓨터에서든 로그인할 수 있어요.';
    if(pwNote) pwNote.style.display = o.google ? 'none' : 'block';
    if(warn) warn.style.display = o.google ? 'none' : 'block';
    if(gBtn) gBtn.style.display = o.google ? 'none' : 'block';
    if(gNote) gNote.style.display = o.google ? 'block' : 'none';
    say('', false);
    ov.style.background = o.dim ? 'rgba(0,0,0,.45)' : '#3a6ea5';
    ov.style.display = 'flex';
    if(start){
      start.disabled = false;
      start.textContent = o.startLabel || '시작하기';
      start.onclick = ()=>{ start.disabled = true; if(gBtn) gBtn.disabled = true; resolve({ say }); };
    }
    if(gBtn){
      gBtn.disabled = false;
      gBtn.onclick = async ()=>{
        if(!(window.companion && companion.signInWithGoogle)){ say('이 버전에서는 구글을 연결할 수 없어요. 나중에 계정 탭에서 연결해 주세요', true); return; }
        gBtn.disabled = true; say('구글 창을 여는 중…', false);
        const g = await googleConfirmMod.pickForLink();
        if(!g.ok){ say(g.canceled || g.notified ? '' : g.reason, true); gBtn.disabled = false; return; }   // notified — 구글 창이 던져 E-ACC-10 을 이미 띄웠다
        /* 방금 가입했으니 «5분 안 로그인» 안이다 — 넘겼으면(USER_REAUTH_REQUIRED) 계정 탭에서 다시 하게 한다(여기는 비밀번호 확인 창이 없다) */
        try{ await userApiMod.linkGoogle(g.idToken); }
        catch(e){
          say(e && e.code === 'USER_REAUTH_REQUIRED' ? LINK_REAUTH_LATER : (userApiMod.reasonOf(e) || '구글을 연결하지 못했어요'), true);
          gBtn.disabled = false; return;
        }
        try{ await firebaseAPI.authReload(); }catch(_){}
        if(warn) warn.style.display = 'none';
        gBtn.textContent = '✅ 구글 연결됨';
        say('구글이 연결됐어요. 이제 구글로도 로그인할 수 있어요.', false);
      };
    }
    setTimeout(()=>{ if(start) start.focus(); }, 50);
  });
}
function _hideSignupDone(){ const ov = document.getElementById('signupDoneOverlay'); if(ov) ov.style.display = 'none'; }

/* 게이트 — 로그인할 때까지 앱을 막는다. 세 문: 초대 코드(→ 계정 만들기) · 구글 로그인 · 친구 코드 로그인. Promise<boolean>
   로그인 · 가입이 끝나면 이 PC 를 서버 계정에 맞추고, uid 가 바뀌었으면(처음 쓰는 PC 포함) 다시 켠다 · 같으면 게이트만 닫는다. */
function _showInviteGate(){
  return new Promise(resolve=>{
    const ov  = document.getElementById('inviteGateOverlay');
    const inp = document.getElementById('inviteGateInput');
    const ok  = document.getElementById('inviteGateOk');
    const msg = document.getElementById('inviteGateMsg');
    if(!ov || !inp || !ok){ resolve(false); return; }   // 마크업이 없으면 못 들어간다(로그인 없이 쓰는 길 없음)
    ov.style.display = 'flex';
    if(_leftNotice){ toast(_leftNotice); _leftNotice = null; }   // 로그아웃 · 탈퇴 뒤 다시 켠 첫 로그인 화면에서 한 번
    let wantGoogle = false;   // 초대 코드 전에 구글을 눌렀는데 가입 기록이 없었다 — 코드가 통과하면 구글 가입으로 바로 간다
    setTimeout(()=>inp.focus(), 50);
    const close = ()=>{ try{ ov.style.display = 'none'; }catch(_){} try{ refreshAccountTab(); }catch(_){} };
    /* 로그인 · 가입 성공 뒤 한 벌 — r: { switched } */
    const finish = (r, say)=>{
      if(r.switched){
        say('✅ 로그인됐어요. 앱을 다시 시작하는 중이에요…');
        _switchRelaunch(()=> say('✅ 로그인됐어요. 앱을 완전히 종료했다가 다시 실행해 주세요.'));
        return;
      }
      close(); _entered(r.me); resolve(true);
    };
    /* ✍️ A · 계정 만들기 — 같은 오버레이의 두 번째 카드. 초대 코드를 통과한 새 사람(초대 게이트가 꺼져 있으면 코드 없이)만 온다.
       친구 코드는 서버가 가입 때 정한다 — 가입이 끝나면 J · J2(_showSignupDone) → [시작하기] 에서 재시작. */
    const openSignup = (inviteCode)=>{
      const hCard = document.getElementById('inviteGateCard');
      const aCard = document.getElementById('signupCard');
      if(!aCard){ showMsg('가입 화면을 열지 못했어요. 앱을 다시 실행해 주세요', true); return; }
      if(hCard) hCard.style.display = 'none';
      aCard.style.display = 'block';
      const codeEl = document.getElementById('signupCode');
      const pw1 = document.getElementById('signupPw'), pw2 = document.getElementById('signupPw2');
      const okB = document.getElementById('signupOk'), gB = document.getElementById('signupGoogleBtn');
      const sm = document.getElementById('signupMsg');
      const say = (t, isErr)=>{ if(!sm) return; sm.textContent = t || ''; sm.style.color = isErr ? 'var(--win-error)' : 'var(--ink-soft)'; sm.style.display = t ? 'block' : 'none'; };
      if(codeEl) codeEl.textContent = SIGNUP_CODE_PLACEHOLDER;   // 서버가 가입 때 정한다
      const busy = on => { if(okB) okB.disabled = on; if(gB) gB.disabled = on; };
      const done = async (r, how) => {
        if(pw1) pw1.disabled = true; if(pw2) pw2.disabled = true;
        const e = _enterAccount(r.me, loginFlowMod.identity());
        if(!e.ok){ say(e.reason, true); busy(false); return; }
        if(r.existing){
          /* 이미 가입된 구글이었다 — 새로 만든 게 없으니 완료 화면 없이 그 계정으로 */
          if(!e.switched){ say('', false); close(); _entered(r.me); resolve(true); return; }
          say('✅ 이미 가입된 구글 계정이에요. 그 계정으로 들어갈게요. 앱을 다시 시작하는 중이에요…', false);
          _switchRelaunch(()=> say('✅ 앱을 완전히 종료했다가 다시 실행해 주세요.', false));
          return;
        }
        if(codeEl) codeEl.textContent = r.me.friendCode;
        say('', false);
        /* 🎉 J · J2 — [시작하기] 에서 재시작한다(uid 가 이 실행에서 처음 정해져 부팅부터 다시 돌아야 한다). */
        const d = await _showSignupDone({ code:r.me.friendCode, google: how === 'google', dim:false });
        d.say('앱을 다시 시작하는 중이에요…', false);
        _acctRelaunchAfterDetach(()=> d.say('앱을 완전히 종료했다가 다시 실행해 주세요.', false));
      };
      const goPw = async ()=>{
        const a = String((pw1 && pw1.value) || ''), b = String((pw2 && pw2.value) || '');
        if(a.length < 6){ say('비밀번호는 6자 이상으로 정해 주세요', true); if(pw1) pw1.focus(); return; }
        if(a !== b){ say('비밀번호가 서로 달라요.', true); if(pw2) pw2.focus(); return; }
        busy(true); say('가입하는 중…', false);
        let r = null;
        try{ r = await loginFlowMod.joinPassword({ inviteCode, password:a }); }catch(_){ r = { ok:false, reason:'네트워크 오류: 인터넷 연결을 확인해 주세요' }; }
        if(r && r.ok){ done(r, 'password'); return; }
        say((r && r.reason) || '가입하지 못했어요. 다시 시도해 주세요', true);
        busy(false);
      };
      const goG = async ()=>{
        busy(true); say('구글 창을 여는 중…', false);
        let r = null;
        try{ r = await loginFlowMod.joinGoogle({ inviteCode }); }catch(_){ r = { ok:false, reason:'네트워크 오류: 인터넷 연결을 확인해 주세요' }; }
        if(r && r.ok){ done(r, 'google'); return; }
        /* 묻기에서 [다른 계정으로 로그인] — 가입 카드를 닫고 로그인 카드로(구글 · 친구 코드로 다시 고른다) */
        if(r && r.other){ say('', false); busy(false); aCard.style.display = 'none'; if(hCard) hCard.style.display = ''; ok.disabled = false; showLogin('다른 계정으로 로그인해 주세요', false); return; }
        say((r && !r.canceled && r.reason) || '', true);
        busy(false);
      };
      if(okB) okB.onclick = goPw;
      if(gB) gB.onclick = goG;
      if(wantGoogle){ wantGoogle = false; goG(); return; }
      if(pw1) pw1.onkeydown = e=>{ if(e.key==='Enter'){ if(pw2) pw2.focus(); } };
      if(pw2) pw2.onkeydown = e=>{ if(e.key==='Enter') goPw(); };
      setTimeout(()=>{ if(pw1) pw1.focus(); }, 50);
    };
    const showMsg = (text, isErr)=>{
      if(!msg) return;
      msg.textContent = text;
      msg.style.color = isErr ? 'var(--win-error)' : 'var(--ink-soft)';
      msg.style.display = text ? 'block' : 'none';
    };
    /* 초대 코드 — 서버에 «쓸 수 있나» 만 묻는다(쓴 횟수는 가입이 끝날 때 서버가 센다). 게이트가 꺼져 있으면 빈 칸으로도 계정 만들기로. */
    const submit = async ()=>{
      const raw = (inp.value||'').trim();
      if(!raw){
        if(!inviteGateOn()){ openSignup(null); return; }
        showMsg('초대 코드를 입력해 주세요', true); return;
      }
      ok.disabled = true; showMsg('확인 중…', false);
      try{
        const r = await userApiMod.checkInvite(raw);
        if(r.usable){ openSignup(r.code); return; }   // ok.disabled 유지
        showMsg(userApiMod.inviteReasonOf(r.reason), true);
      }catch(e){
        showMsg(userApiMod.reasonOf(e), true);
      }
      ok.disabled = false;
    };
    ok.onclick = submit;
    inp.onkeydown = e=>{ if(e.key==='Enter') submit(); };

    /* 🔑 [친구 코드로 로그인] — 계정 = 친구 코드 + 비밀번호(가입 때 서버가 만든 것). */
    const fcInp = document.getElementById('inviteGateFc');
    const pwInp = document.getElementById('inviteGatePw');
    const fcBtn = document.getElementById('inviteGateFcBtn');
    const lmsg  = document.getElementById('inviteGateLoginMsg');
    const showLogin = (text, isErr)=>{
      if(!lmsg) return;
      lmsg.textContent = text || '';
      lmsg.style.color = isErr ? 'var(--win-error)' : 'var(--ink-soft)';
      lmsg.style.display = text ? 'block' : 'none';
    };
    const loginFc = async ()=>{
      const code = String((fcInp && fcInp.value) || '').trim().toUpperCase();
      const pw = String((pwInp && pwInp.value) || '');
      if(!code){ showLogin('친구 코드를 입력해 주세요', true); if(fcInp) fcInp.focus(); return; }
      if(!FRIEND_CODE_LOGIN_RE().test(code)){ showLogin('친구 코드는 MATE-XXXX 모양이에요', true); if(fcInp) fcInp.focus(); return; }
      if(pw.length < 6){ showLogin('비밀번호를 입력해 주세요 (6자 이상)', true); if(pwInp) pwInp.focus(); return; }
      fcBtn.disabled = true; showLogin('확인 중…', false);
      let r = null;
      try{ r = await _loginDoFriendCode(code, pw); }catch(_){ r = { ok:false, reason:'네트워크 오류: 인터넷 연결을 확인해 주세요' }; }
      if(!r || !r.ok){ showLogin((r && r.reason) || '로그인에 실패했어요', true); fcBtn.disabled = false; return; }
      if(r.switched){ if(fcInp) fcInp.disabled = true; if(pwInp) pwInp.disabled = true; }
      finish(r, (t)=>showLogin(t, false));
    };
    if(fcBtn) fcBtn.onclick = loginFc;
    if(fcInp) fcInp.onkeydown = e=>{ if(e.key==='Enter'){ if(pwInp && !pwInp.value) pwInp.focus(); else loginFc(); } };
    if(pwInp) pwInp.onkeydown = e=>{ if(e.key==='Enter') loginFc(); };

    /* [구글로 로그인] — 새 PC 의 기존 사용자가 초대 코드 없이 들어오는 문. 이 구글로 가입한 계정이 없으면 초대 코드 칸으로 보내고,
       코드가 통과하면 [구글로 가입]을 이어 누른다. */
    const gate = document.getElementById('inviteGateGoogleBtn');
    if(gate) gate.onclick = async ()=>{
      gate.disabled = true;
      let r = null;
      try{ r = await _loginDoGoogle(); }catch(_){ r = { ok:false, reason:'로그인 중 오류가 났어요' }; }
      gate.disabled = false;
      if(!r || !r.ok){
        if(r && r.needCode){ showLogin('초대 코드를 넣어 주세요. 이 구글 계정으로 가입한 기록이 없어요', true); wantGoogle = true; try{ inp.focus(); }catch(_){} return; }
        showLogin(r && r.canceled ? '' : ((r && r.reason) || '로그인에 실패했어요'), true);
        return;
      }
      finish(r, (t)=>showLogin(t, false));
    };
  });
}

/* 런처의 🎟️ 초대장 버튼 — 남은 장수 표시, 클릭 시 발급(서버 /v2/me/invites — 남은 장수 · 관리자 무제한은 서버가 정한다) */
/* 초대장 버튼 한 벌 — 남은 장수를 읽어 1장 이상일 때만 켠다. 가입이 막혔으면 0장이어도 켠다(눌러야 까닭을 볼 수 있다). 못 읽었으면(서버 준비 전 · 내 코드 없음 · 읽기 실패) 끈다 */
function _setInviteBtn(btn, text, on, title){
  btn.textContent = text;
  btn.disabled = !on;
  btn.style.opacity = on ? '' : '.5';
  btn.title = title;
}
const _leftText = (left) => (left === null ? '무제한' : Math.max(0, left) + '장');   // null = 관리자(서버가 무제한으로 답함) · 음수(회수)는 0 으로 보인다
async function refreshInviteBtn(){
  const btn = document.getElementById('lcInviteIssueBtn');
  if(!btn) return;
  if(!getMyUserId()){ _setInviteBtn(btn, '🎟️ 초대장', false, '초대장 수를 불러오지 못했어요'); return; }   // 로그인 전 — 읽어도 거부
  try{
    const m = await userApiMod.myInvites();
    if(!m) throw new Error('모양이 다름');
    const closed = m.signupOpen === false;
    const on = closed || m.invitesLeft === null || m.invitesLeft > 0;
    _setInviteBtn(btn, '🎟️ 초대장 (' + (m.invitesLeft === null ? '무제한' : Math.max(0, m.invitesLeft)) + ')', on,
      closed ? '지금은 가입이 막혀 있어요' : on ? '초대장을 발급해 친구를 초대할 수 있어요' : '남은 초대장이 없어요');
  }catch(e){
    console.warn('[invite] 초대장 버튼 갱신 실패', e);
    _setInviteBtn(btn, '🎟️ 초대장', false, '초대장 수를 불러오지 못했어요');
  }
}

/* 초대장 발급 — 2단계 모달 + 닫기 확인. 가입이 막혔으면 단계 대신 막힘 안내([닫기]만).
   1단계(확인): 아직 아무것도 차감 안 됨. [취소]나 창 닫기 → 그대로 종료.
   2단계(완료): [발급]을 누른 그 순간에 서버가 차감 + 코드 생성을 함께 하고 코드가 표시됨.
   닫기 확인: 코드는 다시 볼 수 없어서 [닫기]를 누르면 한 번 더 묻는다. 확인하고 닫을 때까지 런처 버튼을 다시 눌러도 그 코드를 보인다(1단계로 되돌리면 코드가 사라진다). */
let _codeShown = false;   // 아직 확인하고 닫지 않은 코드가 있는가
function _askInviteClose(on){
  const show = (id, v) => { document.getElementById(id).style.display = v ? '' : 'none'; };
  show('inviteIssuedNote', !on); show('inviteIssuedActions', !on);
  show('inviteCloseNote', on);   show('inviteCloseActions', on);
}
function _showInviteStep(id){
  for(const s of ['inviteConfirmStep', 'inviteIssuedStep', 'inviteClosedStep']) document.getElementById(s).style.display = s === id ? '' : 'none';
}
async function issueInviteAndShow(){
  const ov      = document.getElementById('inviteIssuedOverlay');
  const title   = document.getElementById('inviteIssuedTitle');
  const cLeft   = document.getElementById('inviteConfirmLeft');
  if(!ov){ return; }
  if(_codeShown){ ov.style.display = 'flex'; return; }

  // 1단계로 초기화
  if(title) title.textContent = '🎟️ 초대장 발급';
  _showInviteStep('inviteConfirmStep');
  if(cLeft){
    try{
      const m = await userApiMod.myInvites();
      cLeft.textContent = m ? '남은 초대장: ' + _leftText(m.invitesLeft) : '';
      if(m && m.signupOpen === false) _showInviteStep('inviteClosedStep');
    }
    catch(e){ cLeft.textContent = ''; }
  }
  ov.style.display = 'flex';
}

/* [발급] 확정 — 여기서 처음으로 차감이 일어남. 답을 못 받아 다시 누르면 같은 요청 번호(두 장이 나가지 않게) */
const _inviteIds = deps.inviteIds;   // 요청 번호 기억(request-id.js createPending) — 초대장 발급 다시 보내기
const INVITE_ISSUE_KEY = 'invite';
async function _inviteConfirmIssue(){
  const title  = document.getElementById('inviteIssuedTitle');
  const codeEl = document.getElementById('inviteIssuedCode');
  const leftEl = document.getElementById('inviteIssuedLeft');
  const okBtn  = document.getElementById('inviteConfirmOk');
  if(okBtn) okBtn.disabled = true;
  try{
    let r = null;
    try{ r = await userApiMod.createInvite(_inviteIds.idFor(INVITE_ISSUE_KEY)); _inviteIds.settle(INVITE_ISSUE_KEY); }
    catch(e){
      if(!(e && e.kind === 'unavailable')) _inviteIds.settle(INVITE_ISSUE_KEY);
      const ov = document.getElementById('inviteIssuedOverlay');
      if(userApiMod.isSignupClosed(e)){ _showInviteStep('inviteClosedStep'); if(ov) ov.style.display = 'flex'; }   // 창을 연 뒤에 상한이 찼다
      else{
        toast(userApiMod.reasonOf(e));
        if(ov) ov.style.display = 'none';
      }
      refreshInviteBtn();
      return;
    }
    _codeShown = true;
    _askInviteClose(false);
    if(title) title.textContent = '🎟️ 초대장 발급 완료';
    if(codeEl) codeEl.textContent = r.code;
    if(leftEl){
      try{ const m = await userApiMod.myInvites(); leftEl.textContent = m ? '남은 초대장: ' + _leftText(m.invitesLeft) : ''; }
      catch(e){ leftEl.textContent = ''; }
    }
    _showInviteStep('inviteIssuedStep');
    document.getElementById('inviteIssuedOverlay').style.display = 'flex';   // 답을 기다리는 동안 [취소]로 닫았어도 이미 차감된 코드는 보인다
    refreshInviteBtn();
  } finally {
    if(okBtn) okBtn.disabled = false;
  }
}

(function bindInviteUI(){
  const btn = document.getElementById('lcInviteIssueBtn');
  if(btn) btn.addEventListener('click', issueInviteAndShow);

  const ov = document.getElementById('inviteIssuedOverlay');
  const closeBtn = document.getElementById('inviteIssuedClose');
  const copyBtn  = document.getElementById('inviteIssuedCopy');
  if(closeBtn) closeBtn.addEventListener('click', ()=>_askInviteClose(true));
  const closeBack = document.getElementById('inviteCloseBack');
  const closeOk   = document.getElementById('inviteCloseOk');
  if(closeBack) closeBack.addEventListener('click', ()=>_askInviteClose(false));
  if(closeOk && ov) closeOk.addEventListener('click', ()=>{ _codeShown = false; ov.style.display='none'; });
  // 1단계(확인) 버튼 — [발급]을 눌러야 그때 차감+코드 생성. [취소]는 아무 일도 안 함.
  const confirmOk     = document.getElementById('inviteConfirmOk');
  const confirmCancel = document.getElementById('inviteConfirmCancel');
  if(confirmOk) confirmOk.addEventListener('click', _inviteConfirmIssue);
  if(confirmCancel && ov) confirmCancel.addEventListener('click', ()=>{ ov.style.display='none'; });
  const closedOk = document.getElementById('inviteClosedOk');
  if(closedOk && ov) closedOk.addEventListener('click', ()=>{ ov.style.display='none'; });
  if(copyBtn){
    copyBtn.addEventListener('click', async ()=>{
      const code = (document.getElementById('inviteIssuedCode')||{}).textContent || '';
      if(!code || code==='-') return;
      try{ await navigator.clipboard.writeText(code); toast('초대 코드를 복사했어요'); }
      catch(e){ toast('복사에 실패했어요. 직접 선택해서 복사해 주세요'); }
    });
  }

})();

/* 프리미엄 여부가 바뀔 때 그에 따라 잠금/해제되는 UI를 다시 그림 — 바꾸는 쪽은 서버 확인을 반영하는 license-premium.js */
onPremiumChanged(_refreshPremiumGatedUI);   // 프리미엄이 바뀌면(account-state.js _setPremium) 내 좌석 책상 · 아이템 · 전용 칸을 다시 그린다
function _refreshPremiumGatedUI(){
  try{ paintLicenseLabel(); }catch(e){ console.warn('[라이선스] 런처 단추 글 다시 그리기 실패', e); }   // «확인 중» → 등록됨 · 등록(처음 확인될 때도 온다 — account-state.js _setPremium)
  refreshCustomStatusMenuItem();   // ✨ 커스텀 상태 메뉴 항목
  try{ if(typeof awayPicMod()._awayRenderUI === 'function') awayPicMod()._awayRenderUI(null); }catch(_){}        // 👑 자리비움 그림 등록 칸(프리미엄 전용)
  /* 🪑 저장값(접어 둔 책상 · 아이템)을 맞추는 일은 여기서 하지 않는다 — 그 기준인 서버 locked 는 카탈로그를 다시 받아야 바뀌므로(realtime license → 다시 받기)
     되돌리기 · 접기는 catalog-sync 가 카탈로그가 도착할 때 부른다. 여기서는 지금 레코드대로 내 좌석을 다시 그린다. */
  try{
    if(typeof seats!=='undefined' && Array.isArray(seats)){
      seats.forEach(s=>{
        if(!s || !s.isMe || s.remote || !s.charDef) return;
        if(s.charDef.deskCatalogId || !s.charDef.deskGlb) applyDeskCatalogRefToSeat(s, s.charDef);   // 기본 책상 교체본 갈래는 deskBodyPlan(def 그대로 넘긴다)
        if(s.charDef.deskItems) applyDeskItemsTo(s, s.charDef.deskItems);
      });
    }
  }catch(_){}
  try{ refreshLauncherPreview(); }catch(e){ console.warn('[라이선스] 런처 미리보기 다시 그리기 실패', e); }   // 확인이 오기 전에 그려진 미리보기도 지금 값으로
  // 생성기가 열려 있으면 책상 카드의 🔒 도 지금 값으로 다시 그린다
  try{ if(typeof creatorOpen()!=='undefined' && creatorOpen()) renderCrItems(); }catch(_){}
  try{ renderWardrobe(); }catch(e){ console.warn('[라이선스] 꾸미기 창 다시 그리기 실패', e); }   // 👕 «라이선스 확인 중» 탭 → 지금 값(파츠 칸 · 잠금 안내 — wardrobe.js wdLicenseState)
  try{ refreshTheme(); }catch(_){}   // 부팅 중 테마 모듈이 아직 없으면 건너뛴다 — 그 뒤 첫 applyTheme 가 지금 값으로 건다
  try{ refreshFont(); }catch(_){}    // 같은 까닭 — 글꼴 모듈도 테마 뒤에서 만든다
}

return {
  INVITE_GRANT_MAX,
  checkInviteGate,
  refreshInviteBtn,
};
}

const api = { createLicenseGate };
if(typeof window !== 'undefined') window.TwLicenseGate = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
