/* ═══ 🔒 sim-premium-desk.js — 라이선스 전용 책상 (제보 3 · 2026-09-15) ═══════════════════
   [무엇을 지키나]
     ・제보 3: 전용 책상이 남에겐 보이고 본인에겐 기본 책상으로 떨어지던 것. isPremium 이 뒤늦게 바뀌는
       통로(계정 이전 복원 · 온라인 재검증 · 활성화/해제)가 내 좌석을 다시 그리지 않았다.
       → 대입은 `_setPremium` 한 통로, 바뀌면 `_refreshPremiumGatedUI` 가 내 좌석을 다시 적용.
     ・추가 요청: 라이선스 없으면 전용 책상을 **고르지 못하게** — 생성기 카드 🔒 + 클릭 차단 + 슬롯 불러오기 차단.
   ・1절: 전용 자산을 막는 판단 함수(account-state.js licenseAssetBlocked)를 진리표로 돌린다 · 서버 locked 하나만 본다 · mutation test.
   ・(1-2 · 2 · 3 · 4절 걷음) 부르는 곳 · isPremium 대입 · 다시 그리기 · 생성기 카드의 app.js 글자 고정 · 함수 이름 · 줄 모양을 박아 둔 것이라 지웠다.
   [실행] account-state.js 가 있는 폴더에서(러너 스테이징). 판정 줄은 맨 끝. */
'use strict';
const fs = require('fs');

let pass = 0, fail = 0, huhs = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const huh = (msg) => { huhs++; say('  ? ' + msg); };


/* ── 1. 전용 자산 막기 판단 — 한 함수(account-state.js licenseAssetBlocked)를 진짜로 불러 진리표로 본다 ── */
const PASRC = ['account-state.js', 'parts/account/account-state.js', 'app/parts/account/account-state.js'].map(f => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } }).find(Boolean);
function buildPA(src, st){
  const mod = new Function('window', 'companion', 'localStorage', 'setTimeout', 'module', src + '\nreturn window.TwAccountState;')({}, {}, { getItem: () => null, setItem(){}, removeItem(){} }, (f) => f(), undefined);
  return mod.createAccountState({ isPremium: () => st.premium, isAdmin: () => st.admin, setIsPremium: (v) => { st.premium = v; } });
}
say('── 1. 전용 자산을 지금 막아야 하나 — 판단 함수 한 벌(서버 locked 하나만 본다)');
if(!PASRC){ say('  ? 원본 못 찾음 · account-state.js'); process.exit(2); }
else{
  /* 프리미엄 · 관리자 · «확인됨» 이 어떻든 답은 레코드의 서버 locked 하나다 — 앱이 다시 가리지 않는다 */
  const blocked = (item, prem, admin, known) => {
    const st = { premium: !!prem, admin: !!admin };
    const pa = buildPA(PASRC, st);
    if(known !== false) pa._setPremium(!!prem);
    return pa.licenseAssetBlocked(item);
  };
  chk(blocked({ locked: true }, false, false) === true, '서버 locked:true → 막는다');
  chk(blocked({ locked: true }, true, false) === true && blocked({ locked: true }, false, true) === true && blocked({ locked: true }, false, false, false) === true,
    '★ 프리미엄 · 관리자 · 확인 전(모름)이어도 앱이 다시 가리지 않는다 — 서버가 locked 를 참으로 줬으면 막는다(서버가 사람마다 정해 준 값이라 관리자 · 보유자에게는 애초에 거짓으로 온다)');
  chk(blocked({ locked: false, licenseOnly: true }, false, false) === false, '★ locked:false 면 전용 분류(licenseOnly)여도 막지 않는다 — 분류는 막기 판정이 아니다');
  chk(blocked({ licenseOnly: true }, false, false) === false && blocked({}, false, false) === false, '일반 자산 · locked field 가 없는 레코드(받기 전)는 막지 않는다');
  chk(blocked(null, false, false) === false && blocked(undefined, false, false) === false, '경계: 레코드가 없으면(null · undefined) 막지 않는다');
  chk(blocked({ locked: 1 }, false, false) === false && blocked({ locked: 'true' }, false, false) === false, '경계: locked 는 참(true)일 때만 막는다');
  chk(typeof blocked({ locked: true }, false, false) === 'boolean' && typeof blocked({}, false, false) === 'boolean', '돌려주는 값은 true · false');
  /* mutation test — 앱이 다시 가리게 되돌리면 진리표가 달라져야 한다 */
  const table = (src) => { const out = []; for(const it of [{ locked: true }, { locked: false, licenseOnly: true }, { licenseOnly: true }, null]) for(const pr of [false, true]) for(const ad of [false, true]) for(const kn of [true, false]){
    try{ const st = { premium: pr, admin: ad }; const pa = buildPA(src, st); if(kn) pa._setPremium(pr); out.push(pa.licenseAssetBlocked(it)); }catch(_){ out.push('x'); } } return out.join(); };
  const base = table(PASRC);
  const brk = (a, b) => PASRC.includes(a) && table(PASRC.replace(a, b)) !== base;
  chk(brk('return !!(item && item.locked === true);', 'return !!(item && item.locked === true) && !isPremium();'), '  ↳ mutation test: 프리미엄을 다시 가리면 빨강');
  chk(brk('return !!(item && item.locked === true);', 'return !!(item && item.locked === true) && !isAdmin();'), '  ↳ mutation test: 관리자를 다시 가리면 빨강');
  chk(brk('return !!(item && item.locked === true);', 'return !!(item && item.locked === true) && _premiumKnown;'), '  ↳ mutation test: «모름» 을 다시 가리면 빨강');
  chk(brk('return !!(item && item.locked === true);', 'return !!(item && item.licenseOnly);'), '  ↳ mutation test: 분류(licenseOnly)로 막으면 빨강');
}
say('');
say('통과 ' + pass + ' · 실패 ' + fail + ' · 검사못함 ' + huhs);
process.exit(fail ? 1 : 0);
