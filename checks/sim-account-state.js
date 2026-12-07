/* sim-account-state.js — 🪪 계정 핵심 상태(account-state.js — 로그인 이메일 · 저장 키 · 친구코드 모양 · 라이선스 저장 키 · 프리미엄 깃발 · 신원 놓음 · 다시 켜기 · 원격 설정 한 벌)
   실행:  node sim-account-state.js   (러너 스테이징 또는 저장소 루트에서)
   ★ 왜 이 검사가 있는가 — 이 값들이 초대 게이트(license-gate) · 계정(account) · 내 정보(my-info)에 흩어져 있어서
     계정 ↔ 게이트 ↔ 내 정보 ↔ 포커스 레벨이 서로를 불렀다(sim-dep-cycles). 맨 아래 한 파일에 두고, 쓰는 모듈보다 먼저 싣는다.
   ・1절: 값 · 함수 — 저장 키 · 친구코드 모양 · 로그인 이메일 · 초대 통과 표시는 없음(0.13 — 서버가 가입을 판정) · 프리미엄(첫 확인은 알림 · 같은 값이면 알림 없음 · 바뀌면 건 차례대로 한 번) · «모름» · 신원 놓음 · 원격 설정
   ・3절: mutation test (2절 html 순서 · 거는 곳 · 바꾸는 곳 글자 찾기는 #1221 에서 걷었다 · 싣는 순서는 smoke.js 가 html 차례대로 실어 본다) */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, path.basename(f)]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const MOD = read('account/account-state.js');
if (!MOD) { say('  ? 원본 못 찾음: account-state.js'); process.exit(2); }

function build(mod, win) {
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const companion = new Proxy({}, { get: (t, k) => win.companion && win.companion[k] });   // 진짜 앱처럼 전역 companion = window.companion
  const api = new Function('window', 'companion', 'localStorage', 'setTimeout', 'module', mod + '\nreturn window.TwAccountState;')(win, companion, ls, (fn) => fn(), undefined);
  let prem = false, adm = false;
  const toasts = [];
  const st = api.createAccountState({ isPremium: () => prem, isAdmin: () => adm, setIsPremium: (v) => { prem = v; }, toast: (m) => toasts.push(m) });
  return { st, store, prem: () => prem, setAdmin: (v) => { adm = v; }, toasts };
}
function judge(mod) {
  const r = {};
  try {
    const win = {};
    const { st, store, prem, toasts } = build(mod, win);
    r.keys = st.LICENSE_KEY_STORAGE === 'tw.licenseKey' && !('LICENSE_OPTOUT_KEY' in st)
      && st.LOGIN_EMAIL_KEY === 'tw.loginEmail' && st.LOGIN_UID_KEY === 'tw.loginAuthUid';
    r.re = st.FRIEND_CODE_LOGIN_RE.test('MATE-AB12') && !st.FRIEND_CODE_LOGIN_RE.test('mate-ab12') && !st.FRIEND_CODE_LOGIN_RE.test('MATE-AB123');
    r.email = st.getMyLoginEmail() === null && (store['tw.loginEmail'] = 'a@b.c', st.getMyLoginEmail() === 'a@b.c');
    r.pass = !('INVITE_PASS_KEY' in st) && !('_markInvitePassed' in st);
    const got = []; st.onPremiumChanged(() => got.push('a')); st.onPremiumChanged(() => got.push('b'));
    const unknown0 = st.premiumKnown() === false && prem() === false;   // 서버가 확인해 주기 전 — false 는 «모름»
    const lk = []; const gate0 = st.premiumBlocked(() => lk.push('x'));   // 모름 — 잠금을 안 부르고 «확인 중»
    st._setPremium(false); r.first = unknown0 && st.premiumKnown() === true && prem() === false && got.join() === 'a,b';   // 첫 확인은 값이 그대로여도(false → false) 한 번 알린다 — «확인 중» 으로 그린 칸이 지금 값으로 바뀌게
    const gateNo = st.premiumBlocked(() => lk.push('no'));   // 확인된 «아님» — 잠금을 부른다
    st._setPremium(false); r.quiet = got.length === 2;
    st._setPremium(1); r.prem = prem() === true && got.join() === 'a,b,a,b';
    st._setPremium(true); r.premSame = got.length === 4;
    r.gate = gate0 === 'unknown' && gateNo === 'locked' && lk.join() === 'no' && toasts.length === 1 && toasts[0] === st.PREMIUM_UNKNOWN_TEXT && /확인 중/.test(st.PREMIUM_UNKNOWN_TEXT)
      && st.premiumBlocked() === 'locked' && toasts.length === 1;   // 잠금 없이 불러도(아님) 아무것도 안 띄운다
    st.resetPremium(); r.gate = r.gate && st.premiumBlocked(() => lk.push('y')) === 'unknown' && lk.join() === 'no' && toasts.length === 2 && prem() === false;
    r.detach = st._acctDetached() === false && (st.setAcctDetached(true), st._acctDetached() === true);
    r.rcNull = st._rcStore() === null;
    win.TwRemoteConfig = { store: { maxPeople: () => 7 } }; r.rc = st._rcStore() && st._rcStore().maxPeople() === 7;
    let fell = 0; r.relaunch = st._acctRelaunchAfterDetach(() => { fell++; }) === false && fell === 1;
    let relaunched = 0; win.companion = { relaunchApp: () => { relaunched++; } };
    r.relaunch = r.relaunch && st._acctRelaunchAfterDetach(() => {}) === true && relaunched === 1;
    /* 🚪 나감 안내 — 한 번짜리: 적고 → 읽으면 글을 주고 지운다 · 없으면 null · 모르는 까닭은 적지 못하고(던짐) 읽을 땐 경고하고 지운 뒤 null */
    r.left = st.takeLeft() === null && !('tw.leftNotice' in store);
    st.markLeft('logout'); r.left = r.left && store['tw.leftNotice'] === 'logout' && st.takeLeft() === '로그아웃했어요' && !('tw.leftNotice' in store) && st.takeLeft() === null;
    st.markLeft('withdraw'); r.left = r.left && st.takeLeft() === '탈퇴했어요' && st.takeLeft() === null;
    let thr = false; try{ st.markLeft('gone'); }catch(_){ thr = true; }
    store['tw.leftNotice'] = '몰라'; let unk = false; try{ st.takeLeft(); }catch(_){ unk = true; }
    r.left = r.left && thr && unk && !('tw.leftNotice' in store) && st.takeLeft() === null;   // 모르는 값은 지우고 던진다 — 다음 켜기엔 또 던지지 않는다
  } catch (e) { r.err = String(e && e.message || e); }
  return r;
}

const R = judge(MOD);

say('── 1. 값 · 함수');
chk(!R.err && R.keys && R.re, '저장 키 넷 · 친구코드 모양(MATE-XXXX)이 옮기기 전 값 그대로' + (R.err ? ' — ' + R.err : ''));
chk(R.email && R.pass, '로그인 이메일은 저장 키에서 읽는다(없으면 null) · 초대 통과 표시는 걷었다(0.13)');
chk(R.first && R.quiet, '프리미엄 «모름» — 확인 전 premiumKnown 은 false · 첫 확인은 같은 값이어도 한 번 알림(«확인 중» 을 지운다) · 그 뒤로는 값이 바뀔 때만');
chk(R.gate, '★ premiumBlocked — 확인 전 · reset 뒤 잠금을 안 부르고 «라이선스 확인 중»(글은 한 곳) · \'unknown\' · 확인된 «아님» 이면 잠금을 부르고 \'locked\'');
chk(R.prem && R.premSame, '프리미엄 — 같은 값이면 알림 없음 · 바뀌면 건 차례대로 한 번 · 값은 쓰는 함수로');
chk(R.detach, '신원 놓음 — 처음 false · 쓰는 함수로 올린다');
chk(R.rcNull && R.rc, '원격 설정 한 벌 — 없으면(검사 · 옛 html) null · 있으면 그 store');
chk(R.left, '나감 안내(S-Q4) — markLeft 가 까닭을 적고 takeLeft 가 한 번만 읽고 지운다 · 없으면 null(짐작 없음) · 모르는 까닭은 적을 때도 읽을 때도 던진다(읽을 땐 지운 뒤)');
chk(R.relaunch, '다시 켜기 — companion 이 없으면 대신 할 일을 부르고 false · 있으면 앱을 다시 켠다');

say('── 3. mutation test');
chk(!judge(MOD.replace(/  if\(wasKnown && isPremium\(\) === v\) return;[^\n]*\n/, '')).premSame, '같은 값에도 알리면 빨강');
chk(!judge(MOD.replace(/  if\(wasKnown && isPremium\(\) === v\) return;/, '  if(isPremium() === v) return;')).first, '첫 확인(같은 값)에 안 알리면 빨강(«확인 중» 이 남는다)');
chk(!judge(MOD.replace("  if(!_premiumKnown){ toast(PREMIUM_UNKNOWN_TEXT); return 'unknown'; }\n", '')).gate, '★ 모르는 프리미엄을 «아님» 으로 잠그면 빨강');
chk(!judge(MOD.replace('  _premiumKnown = true;\n', '')).first, '확인했는데도 «모름» 이면 빨강');
chk(!judge(MOD.replace("const LOGIN_EMAIL_KEY = 'tw.loginEmail';", "const LOGIN_EMAIL_KEY = 'tw.loginMail';")).keys, '저장 키 글자가 바뀌면 빨강');
chk(!judge(MOD.replace("  localStorage.removeItem(LEFT_NOTICE_KEY);\n", '')).left, '읽고도 표시를 안 지우면 빨강(다음 켜기에 또 보인다)');
chk(!judge(MOD.replace("  localStorage.setItem(LEFT_NOTICE_KEY, why);", '')).left, '까닭을 안 적으면 빨강');

say('\n' + (fail ? '✗ 통과 ' + pass + ' · 실패 ' + fail : '전부 통과 ✅ ' + pass + ' — 계정 핵심 상태는 account-state.js 한 곳'));
process.exit(fail ? 1 : 0);
