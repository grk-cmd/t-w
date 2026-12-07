/* ═══ 🔗 sim-friend-code-keep.js — 친추코드는 바뀌지 않는다 · 로그인하면 서버 계정의 코드 (2026-09-20 · 0.13) ═══
   [무엇을 지키나]
     [제보 3-2 · 결정 2026-09-20] **자동 재발급을 하지 않는다.** 처음 코드가 유지된다 — 친구들이 적어 둔 코드가 죽지 않게.
       (소유자를 Firebase 에서 조회해 맞춰 보던 _healFriendCodeOwner 는 걷었다 — 코드는 로그인 때 서버 값으로 적는다.)
     [0.13] 친구 코드는 서버가 가입 때 정한다(다시 발급하지 않음 — ADR-0005). 앱은 코드를 뽑지도 등록하지도 않고,
       로그인 · 켤 때 서버 계정(GET /v2/me)의 코드를 이 PC 에 적는다(account.js _enterAccount). 계정 사본(accountSnap) 복원은 걷었다.

   ・3절: _enterAccount 를 **떼어 와 실행한다** — 서버 코드를 적고 옛 코드는 진단 기록 · 이름 · 로그인 표시 · 같은 계정이면 그대로 ·
          다른 계정 — 로그인했던 PC 면 전부 내려놓고 · 로그인 없이 쓰던 PC 면 신원 키만(캐릭터는 첫 실행 legacy-sync 몫) · 못 적으면 실패.
   [실행] app.js 가 있는 폴더에서. 판정 줄은 맨 끝. */
'use strict';
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
const SRC = _joinRenderer(fs.readFileSync('app.js', 'utf8'));

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };

function grabFn(name, kw){
  const i = SRC.indexOf((kw || 'function ') + name + '(');
  if(i < 0) return null;
  let k = SRC.indexOf('{', i), d = 0;
  for(; k < SRC.length; k++){
    if(SRC[k] === '{') d++;
    else if(SRC[k] === '}' && --d === 0) return SRC.slice(i, k + 1);
  }
  return null;
}
const fEnter  = grabFn('_enterAccount');

/* ── 공용 스텁 ── */
function mkLS(){
  const m = new Map();
  return { m, getItem:k=>m.has(k)?m.get(k):null, setItem:(k,v)=>m.set(k,String(v)), removeItem:k=>m.delete(k) };
}

(async () => {
/* ═══ 3. _enterAccount ═══ */
say('── 3. _enterAccount — 서버 계정으로 이 PC 맞추기');
if(!fEnter){
  chk(false, '★ _enterAccount 를 못 떼어 옴');
}else{
  const ME = { userCode: 'u_new_000001', friendCode: 'MATE-SRV1', displayName: '연우', version: 1 };
  const mkEnter = (o) => {
    const LS = mkLS();
    for(const [k, v] of Object.entries(o.ls || {})) LS.setItem(k, v);
    const rec = { calls: [] };
    const f = new Function('localStorage', 'rec', [
      "const MY_USER_ID_KEY='tw.myUserId', MY_FRIEND_CODE_KEY='tw.myFriendCode', MY_FRIEND_CODE_PREV_KEY='tw.myFriendCodePrev', LOGIN_EMAIL_KEY='tw.loginEmail', LOGIN_UID_KEY='tw.loginAuthUid', USER_NAME_KEY='tw.userName';",
      "const IDENTITY_KEYS = () => [MY_FRIEND_CODE_KEY, MY_FRIEND_CODE_PREV_KEY];",
      "const getMyLoginEmail=()=>localStorage.getItem(LOGIN_EMAIL_KEY) || null;",
      "const _rememberOldFriendCode=(c)=>{ rec.calls.push('rememberOld:'+c); };",
      "const _wipeAccountLocal=()=>{ rec.calls.push('wipe'); localStorage.removeItem('tw.licenseKey'); localStorage.removeItem('deskFriends.chars.v1'); localStorage.removeItem(MY_FRIEND_CODE_KEY); localStorage.removeItem(LOGIN_EMAIL_KEY); };",
      "const _setMyUserId=(u)=>{ if(" + JSON.stringify(!!o.cantSave) + ") return false; localStorage.setItem(MY_USER_ID_KEY, u); return true; };",
      fEnter,
      "return _enterAccount;",
    ].join('\n'));
    return { LS, rec, enter: f(LS, rec) };
  };
  let e = mkEnter({ ls: { 'tw.myUserId': 'u_new_000001', 'tw.myFriendCode': 'MATE-OLD1', 'tw.loginEmail': 'a@b.c' } });
  let r = e.enter(ME, { email: 'a@b.c', uid: 'auth1' });
  chk(r.ok && !r.switched && e.LS.getItem('tw.myFriendCode') === 'MATE-SRV1' && e.rec.calls.join() === 'rememberOld:MATE-OLD1', '같은 계정 — 다시 켜지 않음 · 서버 코드를 적고 옛 코드는 진단 기록');
  chk(e.LS.getItem('tw.userName') === '연우' && e.LS.getItem('tw.loginAuthUid') === 'auth1' && e.LS.getItem('tw.loginEmail') === 'a@b.c', '  ↳ 이름 · 로그인 표시도 서버 · Auth 값으로');
  e = mkEnter({ ls: { 'tw.myFriendCode': 'MATE-SRV1' } });
  r = e.enter(ME, { email: null, uid: 'auth1' });
  chk(r.ok && r.switched && e.LS.getItem('tw.myUserId') === 'u_new_000001' && !e.rec.calls.length, '처음 쓰는 PC — 코드를 적고 다시 켠다(switched) · 같은 코드면 기록 없음');
  e = mkEnter({ ls: { 'tw.myUserId': 'u_other_00001', 'tw.myFriendCode': 'MATE-OTH1', 'tw.loginEmail': 'x@y.z', 'tw.licenseKey': 'K', 'deskFriends.chars.v1': '{}' } });
  r = e.enter(ME, { email: 'a@b.c', uid: 'auth1' });
  chk(r.ok && r.switched && e.rec.calls[0] === 'wipe' && !e.LS.getItem('tw.licenseKey') && !e.LS.getItem('deskFriends.chars.v1') && e.LS.getItem('tw.myUserId') === 'u_new_000001',
    '★ 다른 계정으로 로그인했던 PC — 남의 것일 수 있어 전부 내려놓는다(로그아웃과 같은 한 벌)');
  e = mkEnter({ ls: { 'tw.myUserId': 'u_unbound_001', 'tw.myFriendCode': 'MATE-UNB1', 'tw.myFriendCodePrev': '["MATE-X"]', 'deskFriends.chars.v1': '{}' } });
  r = e.enter(ME, { email: 'a@b.c', uid: 'auth1' });
  chk(r.ok && r.switched && e.rec.calls.indexOf('wipe') < 0 && e.LS.getItem('deskFriends.chars.v1') === '{}' && !e.LS.getItem('tw.myFriendCodePrev') && e.LS.getItem('tw.myFriendCode') === 'MATE-SRV1',
    '★ 로그인 없이 쓰던 PC(0.12 묶이지 않은 코드) — 신원 키만 바꾸고 캐릭터는 남긴다(첫 실행 legacy-sync 가 이 계정으로 올린다)');
  e = mkEnter({ cantSave: true, ls: { 'tw.myUserId': 'u_unbound_001' } });
  r = e.enter(ME, {});
  chk(!r.ok && /저장하지 못했어요/.test(r.reason || ''), 'uid 를 못 적으면 실패(부르는 쪽이 로그인도 놓는다)');
  chk(!e.enter(null, {}).ok, '계정이 없으면 실패');
  /* 이름 없음 — 서버 displayName 이 null(우리 모양 '')이면 옛 사본(«나» 포함)을 지운다 · «나» 를 적지 않는다 */
  e = mkEnter({ ls: { 'tw.myUserId': 'u_new_000001', 'tw.userName': '나' } });
  r = e.enter(Object.assign({}, ME, { displayName: '' }), { email: null, uid: 'auth1' });
  chk(r.ok && e.LS.getItem('tw.userName') === null, '★ 서버에 이름이 없으면(\'\') 이 PC 의 옛 이름 사본(«나» 포함)을 지운다 — 다른 PC 에서 지운 이름이 여기 남지 않는다');
  const fBrk = fEnter.replace(" else localStorage.removeItem(USER_NAME_KEY);", "");
  if(fBrk === fEnter){ chk(false, '깨 볼 글을 못 찾음 — 이름 없음이면 사본 지우기'); }
  else {
    const LS2 = mkLS(); LS2.setItem('tw.myUserId', 'u_new_000001'); LS2.setItem('tw.userName', '옛이름');
    const f2 = new Function('localStorage', [
      "const MY_USER_ID_KEY='tw.myUserId', MY_FRIEND_CODE_KEY='tw.myFriendCode', MY_FRIEND_CODE_PREV_KEY='tw.myFriendCodePrev', LOGIN_EMAIL_KEY='tw.loginEmail', LOGIN_UID_KEY='tw.loginAuthUid', USER_NAME_KEY='tw.userName';",
      "const IDENTITY_KEYS = () => [MY_FRIEND_CODE_KEY, MY_FRIEND_CODE_PREV_KEY];", "const getMyLoginEmail=()=>null;", "const _rememberOldFriendCode=()=>{};", "const _wipeAccountLocal=()=>{};", "const _setMyUserId=()=>true;",
      fBrk, "return _enterAccount;"].join('\n'))(LS2);
    f2(Object.assign({}, ME, { displayName: '' }), {});
    chk(LS2.getItem('tw.userName') === '옛이름', '  mutation test — 지우기를 빼면 옛 이름이 남는다(위 줄이 잡는다)');
  }
}

say('');
say('통과 ' + pass + ' · 실패 ' + fail);
process.exit(fail ? 1 : 0);
})().catch(e => { console.error('검사 자체가 죽음:', e); process.exit(2); });
