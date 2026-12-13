/*
 * 회원 탈퇴 앱 쪽 검사(account.js · my-info.js · 화면).
 * 10. 앱 탈퇴(account.js · POST /v2/me/withdrawal · 다시 확인 · 이 PC 지우기)  11. 앱 연결 · 화면(고지 · 확인)
 * (옛 Functions 관리자 계정 삭제 · 본인 탈퇴(functions/account-delete.js) 1~9절은 #1221 에서 걷었다. 0.13 부터 서버 API 가 지우고, 서버 저장소 시험이 본다)
 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const need = (f) => { const s = read(f); if(s == null){ say('  ? 원본 못 찾음 — ' + f); process.exit(2); } return s; };
// 러너는 app/ 을 한 층 펼쳐 돌린다 — 저장소 자리 · 펼친 자리 둘 다 본다. web-admin/ 은 러너가 빼므로 있을 때만 본다.
const needAny = (...fs_) => { for (const f of fs_){ const s = read(f); if (s != null) return s; } return need(fs_[fs_.length - 1]); };
const inApp = (rel) => needAny('app/' + rel, rel);
const UA = inApp('parts/account/user-api.js');
const FI = inApp('parts/firebase-init.js');
const HTML = inApp('desk-companion-prototype.html');
const ACC = inApp('parts/account/account.js');
const MI = inApp('parts/account/my-info.js');
const APPJS = inApp('parts/app.js');
const WA_AUDIT = read('web-admin/src/shared/api/audit.ts');
const WA_LOG = read('web-admin/src/entities/admin-log/model/adminLog.ts');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');

(async () => {
  say('── 10. 앱 탈퇴 (account.js · 0.13 — POST /v2/me/withdrawal)');
  {
    const U = new Function('module', 'window', UA + '\nreturn module.exports;')({ exports: {} }, undefined);
    chk(U.WITHDRAW_CONFIRM === '탈퇴', '확인 글자 «탈퇴»(user-api.js WITHDRAW_CONFIRM · 서버 POST /v2/me/withdrawal 와 같은 글자)');
    const A0 = strip(ACC);
    const take = (head) => { const i = A0.indexOf(head); if(i < 0) return ''; let k = A0.indexOf('{', i), d = 0; for(; k < A0.length; k++){ if(A0[k] === '{') d++; else if(A0[k] === '}' && --d === 0) return A0.slice(i, k + 1); } return ''; };
    const fDel = take('async function _loginDoDeleteAccount('), fRe0 = take('async function _withRecentLogin('), fPrev = take('async function _withdrawPreview(');
    const fRe = A0.slice(A0.indexOf('const REAUTH_NO_METHOD'), A0.indexOf(fRe0) + fRe0.length);   // 다시 확인 상수 · 비밀번호 · 구글 갈래 · 판단 함수 한 벌
    chk(!!fDel && !!fRe0 && !!fPrev, '탈퇴 · 다시 확인 · 미리보기 함수를 떼어 왔다');
    const mk = (o) => {
      const log = [];
      const userApiMod = {
        withdraw: async () => { log.push('withdraw'); if(o.fail && !(o.reauthOnce && log.filter((x) => x === 'withdraw').length > 1)) throw Object.assign(new Error('x'), { kind: 'request', code: o.fail }); return true; },
        withdrawalPreview: async () => { if(o.prevFail) throw new Error('x'); return { items: 12, files: null, byContext: [] }; },
        reasonOf: (e) => '문구:' + (e && e.code),
      };
      const env = {
        userApiMod, log,
        loginFlowMod: { logout: async () => log.push('logout') },
        firebaseAPI: { authProviders: () => ({ google: !!o.google, password: false }), authReauthGoogle: async () => { log.push('reauth'); return { ok: true }; } },
        companion: { signInWithGoogle: async () => ({ ok: true, idToken: 't' }) },
      };
      const f = new Function('env', `const { userApiMod, loginFlowMod, firebaseAPI, companion, log } = env;
        const asyncPrompt = async () => null; const notifyError = () => {};
        const WITHDRAW_WORD = '탈퇴';
        const _wipeAccountLocal = () => log.push('wipe');
        ${fRe}\n${fDel}\n${fPrev}
        return { del: _loginDoDeleteAccount, prev: _withdrawPreview };`);
      return Object.assign(f(env), { log });
    };
    let t = mk({});
    let r = await t.del('  탈퇴 ');
    chk(r.ok && t.log.join('|') === 'withdraw|logout|wipe', '★ 탈퇴 — 서버 → 로그인 놓기(realtime 끄기) → 이 PC 지우기 차례');
    t = mk({}); r = await t.del('탈되');
    chk(!r.ok && t.log.length === 0, '확인 글자가 틀리면 아무것도 안 한다');
    t = mk({ fail: 'USER_ADMIN_CANNOT_WITHDRAW' }); r = await t.del('탈퇴');
    chk(!r.ok && r.reason === '문구:USER_ADMIN_CANNOT_WITHDRAW' && t.log.join('|') === 'withdraw', '★ 서버가 거절하면 이 PC 는 그대로(지우지 않음) · 문구 표');
    t = mk({ fail: 'USER_REAUTH_REQUIRED', reauthOnce: true, google: true }); r = await t.del('탈퇴');
    chk(r.ok && t.log.join('|') === 'withdraw|reauth|withdraw|logout|wipe', '오래된 로그인 — 구글로 다시 확인하고 한 번 더');
    t = mk({ fail: 'USER_REAUTH_REQUIRED', google: false }); r = await t.del('탈퇴');
    chk(!r.ok && /다시 확인할 로그인 수단이 없어요/.test(r.reason) && !t.log.includes('wipe'), '  ↳ 다시 확인할 수단이 없는 계정은 안내하고 멈춘다(지우지 않음 · 비밀번호 계정의 창 흐름은 sim-account)');
    const p = await mk({}).prev();
    const p2 = await mk({ prevFail: true }).prev();
    chk(p.ok && p.items === 12 && p.files === null && p2.ok === false, '미리보기 — { items · files } · 못 읽으면 ok:false(안내 줄만 숨김)');
    chk(!/accountDelete:/.test(strip(FI)), 'firebase-init 에 탈퇴 함수 연결(accountDelete)이 없다');
  }

  say('── 11. 앱 연결 · 화면');
  {
    chk(!/account-delete-net/.test(FI), 'firebase-init 이 옛 탈퇴 모듈(account-delete-net.js)을 안 불러온다');
    const A = strip(ACC);
    const fn = A.match(/async function _loginDoDeleteAccount\(word\)\{([\s\S]*?)\n\}/);
    chk(!!fn && /userApiMod\.withdraw\(\)/.test(fn[1]) && fn[1].indexOf('withdraw()') < fn[1].indexOf('_wipeAccountLocal()'), 'account.js — 서버가 지운 뒤에만 이 PC 기록을 지운다');
    chk(!!fn && !/_acctFlushToServer|_acctPreflight|releaseDeviceSession/.test(fn[1]), '  ↳ 올리기 · 검문 · 기기 세션 놓기를 하지 않는다(지울 계정에 쓰지 않는다)');
    chk(/_loginDoDeleteAccount: \(\.\.\.a\)=>accountMod\._loginDoDeleteAccount\(\.\.\.a\)/.test(APPJS) && /const _loginDoDeleteAccount = deps\._loginDoDeleteAccount;/.test(MI), 'app.js 가 my-info.js 로 넘긴다');
    const box = (HTML.match(/<div id="acctDeleteConfirm"[\s\S]*?<div id="acctDeleteDone"/) || [''])[0];
    const inLoggedIn = HTML.indexOf('id="acctDeleteBtn"') > HTML.indexOf('id="acctLoggedIn"') && HTML.indexOf('id="acctDeleteBtn"') < HTML.indexOf('id="acctNoLogin"');
    chk(inLoggedIn, '버튼은 [내 정보 › 계정]의 로그인 얼굴 안');
    chk(/되돌릴 수 없어요/.test(box) && /지워지는 것/.test(box) && /남는 것/.test(box) && /꼭 알아 두세요/.test(box), '고지 — 되돌릴 수 없음 · 지워지는 것 · 남는 것 · 알아 둘 것');
    const keptWords = ['신고 기록', '라이선스 키', '시크릿룸의 발급 기록', '방 채팅', '방명록', '작업 기록'];
    chk(keptWords.every((k) => box.includes(k)), '  ↳ 남는 것 — 신고 기록 · 라이선스 키 · 시크릿룸 발급 기록 · 방 채팅 · 방명록 · 작업 기록');
    chk(!/<li>[^<]*내가 방장인 시크릿룸 ·/.test(box), '  ↳ 시크릿룸은 «지워지는 것» 에 없다(발급 기록은 남는다)');
    chk(/친구들의 목록에서도/.test(box) && /로그인 계정/.test(box) && /다시 돌려받을 수 없어요/.test(box), '  ↳ 친구 쪽에서도 빠짐 · 로그인 계정 삭제 · 혜택 못 돌려받음');
    chk(/id="acctDeleteAgree" type="checkbox"/.test(box) && /id="acctDeleteWord"/.test(box) && /id="acctDeleteYes"[^>]*disabled/.test(box), '확인 — 체크 + «탈퇴» 입력 · [탈퇴하기]는 처음에 꺼져 있다');
    const M = strip(MI);
    chk(/dAgree\.checked && dWord && dWord\.value\.trim\(\) === '탈퇴'/.test(M), '  ↳ 체크와 글자가 다 맞아야 켜진다');
    chk(/cancelBtn\.focus\(\)/.test(M), '  ↳ 열면 포커스는 [취소](디자인 시스템 확인창)');
    // 탈퇴 안내는 계정 탭(로그인 수단 ~ 로그아웃) 자리를 바꿔 보인다 — 아래에 덧붙이면 화면이 너무 길었다
    chk(/#acctLoggedIn\.acct-deleting > :not\(#acctDeleteZone\)\{display:none !important;\}/.test(HTML) && /<div id="acctDeleteZone"/.test(HTML), '★ 탈퇴 안내를 여는 동안 계정 탭의 다른 칸(로그인 수단 ~ 로그아웃)은 숨는다');
    chk(/#acctLoggedIn\.acct-deleting \.acct-del-notice\{max-height:none/.test(HTML) && /class="acct-del-notice"/.test(HTML), '  ↳ 그때 고지 상자는 안쪽 스크롤 없이 다 펼친다');
    chk(/delMode\(true\)/.test(M) && /delMode\(false\)/.test(M) && /classList\.toggle\('acct-deleting'/.test(M), '  ↳ [회원 탈퇴]가 켜고 [취소]가 끈다');
    chk(/classList\.contains\('acct-deleting'\)[^\n]*dc\.click\(\)/.test(strip(MI)), '  ↳ 탭을 옮기면 열린 안내를 접는다(돌아왔을 때 계정 탭이 사라진 채로 남지 않게)');
    chk(/_loginDoDeleteAccount\(dWord\.value\)/.test(M) && /_acctRelaunchAfterDetach\(null\)/.test(M.split('_loginDoDeleteAccount(dWord.value)')[1] || ''), '성공하면 완료 안내 → 앱 다시 켜기');
    { const after = M.split('_loginDoDeleteAccount(dWord.value)')[1] || ''; const iFail = after.indexOf('return;'), iMark = after.indexOf("markLeft('withdraw')"), iRe = after.indexOf('_acctRelaunchAfterDetach(null)');
      chk(iFail >= 0 && iFail < iMark && iMark < iRe, '★ [S-Q4] 탈퇴가 서버에서 끝나면(실패 갈래는 return 으로 먼저 빠진다) 다시 켜기 **전에** 까닭(withdraw)을 적어 넘긴다 — 로그인 화면이 «탈퇴했어요» 를 한 번 보인다'); }
    if (WA_AUDIT != null && WA_LOG != null) chk(/'account\.selfDelete'/.test(WA_AUDIT) && /'account\.selfDelete': '/.test(WA_LOG), '웹 관리자 작업 기록이 «account.selfDelete» 를 안다');
    else say('  · 웹 관리자 폴더가 없는 자리(러너) — 작업 기록 이름 검사는 저장소에서 돈다');
  }

  say(`\n${pass} · ${fail}`);
  say(fail ? `실패 ${fail}건` : `전부 통과 (${pass})`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { say('  ✗ 검사가 던졌다: ' + (e && e.stack || e)); say('실패 1건'); process.exit(1); });
