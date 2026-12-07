/* ═══ 📦 sim-char-code.js — 📦 캐릭터 복제 코드 모듈 구조 (2026-10-14 신설 · 앱 FSD 38번) ═══════════════
   app.js 의 복제 코드 구역 본문 을 parts/character/char-code.js 로 옮겼다(글자 그대로 · 바뀐 줄 7 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(복제 코드 검사들).
   여기서는 모듈 모양을 본다(만들어 보기 · 내놓는 이름).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(downloadBlob · importCloneCode · loadEncryptedGlbAsSeat · openCodeModal)
   ・2절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] char-code.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["char-code.js","parts/character/char-code.js","app/parts/character/char-code.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — char-code.js'); process.exit(2); }

const FN_DEPS = ["applyCharToSeat","closeGearMenu","createSeat","decryptCode","encryptCode","layoutSeats","loadCharGLB","lockedToast","renderLauncher","renderSeatTabs","saveCurSlot","saveSlots","selectSeat","toast"];
const VAL_DEPS = ["CHAR_SLOT_MAX","overheadMod","premiumMod","scene","seats","slots"];
const GET_DEPS = ["curSlot","focusLevelMod","gachaMod","isAdmin","isPremium"];
const SET_DEPS = ["curSlot"];
const EXPORTS = ["downloadBlob","importCloneCode","loadEncryptedGlbAsSeat","openCodeModal"];

/* 아무 이름 · 아무 부름이나 받아 주는 가짜 — 만들 때 하는 일(버튼 연결 · 저장값 읽기)이 던지지 않는지만 본다.
   then 도 받는다 — 만들 때 부르는 서버 요청(.then 잇기)이 던지지 않게(풀리지는 않는다) */
function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? (() => P) : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true });
  return P;
}
function build(src){
  const any = anything();
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  SET_DEPS.forEach(n => { deps['set' + n.replace(/^_+/, '').replace(/^./, c => c.toUpperCase())] = () => {}; });
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module',
    src + '\nreturn window.TwCharCode;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  return api.createCharCode(deps);
}

function judgeAll(mod){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let out = null, err = null;
  try{ out = build(mod); }catch(e){ err = e; }
  t(!err && out && typeof out === 'object', '만들 때 던지지 않는다' + (err ? ' — ' + String(err.message || err).slice(0, 80) : ''));
  t(out && EXPORTS.every(n => n in out) && Object.keys(out).length === EXPORTS.length, '내놓는 이름 ' + EXPORTS.length + '개' + (EXPORTS.length ? ' — ' + EXPORTS.join(' · ') : ''));
  return r;
}

/* 코드 불러오기 입구 — 서버가 프리미엄을 확인해 주기 전(모름)에는 불러오지 않는다(아래의 «프리미엄 아님 → 파츠 지움 · 저장» 이 되돌릴 수 없어서). 진짜 함수를 불러 본다 */
async function entryRows(mod){
  const run = async (known) => {
    const any = anything();
    const log = { decrypt: 0, saved: 0, toasts: [] };
    const deps = {};
    FN_DEPS.forEach(n => { deps[n] = () => any; });
    VAL_DEPS.forEach(n => { deps[n] = any; });
    GET_DEPS.forEach(n => { deps[n] = () => any; });
    deps.decryptCode = async () => { log.decrypt++; return null; };
    deps.saveSlots = () => { log.saved++; };
    deps.toast = (m) => log.toasts.push(m);
    deps.isPremium = () => false;
    deps.premiumBlocked = (locked) => { if(!known){ log.toasts.push('라이선스 확인 중이에요 — 잠시 뒤 다시 눌러 주세요'); return 'unknown'; } if(locked) locked(); return 'locked'; };   // account-state.js premiumBlocked 흉내(글은 그쪽 한 곳)
    const win = { crypto: { subtle: {} } };   // 가짜 프록시가 아닌 평범한 객체 — 없는 이름을 «then 이 있는 것» 으로 돌려주면 await 가 영영 끝나지 않는다
    const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module', 'crypto',
      mod + '\nreturn window.TwCharCode;')(win, any, { getItem: () => null, setItem(){}, removeItem(){} }, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, { subtle: {} });
    const r = await api.createCharCode(deps).importCloneCode('DCC1.x', 'pw', null);
    return { r, log };
  };
  const u = await run(false), k = await run(true);
  return [
    [u.r === false && u.log.decrypt === 0 && u.log.saved === 0 && u.log.toasts.length === 1 && /라이선스 확인 중/.test(u.log.toasts[0]), '★ 프리미엄 «모름» → 불러오지 않는다(코드 풀기 0 · 저장 0) · «라이선스 확인 중이에요 — 잠시 뒤 다시 눌러 주세요»'],
    [k.log.decrypt === 1 && !k.log.toasts.some((m) => /라이선스 확인 중/.test(m)), '확인된 뒤 → 기존 동작대로 코드를 푼다(안내 없음)'],
  ];
}

(async () => {
say('── 1. 만들 때');
judgeAll(MOD).forEach(([ok, msg]) => chk(ok, msg));
say('── 2-2. 코드 불러오기 입구 — 확인 전에는 불러오지 않는다');
(await entryRows(MOD)).forEach(([ok, msg]) => chk(ok, msg));
say('── 2. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwCharCode = api;', ''), null, null],
  ['모름에도 불러옴', m => m.replace("if(!isPremium() && premiumBlocked() === 'unknown') return false;", "if(false) return false;"), null, null],
  ['만들 때 던짐', m => m.replace('function createCharCode(deps){', 'function createCharCode(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2).concat(m2 !== MOD ? await entryRows(m2) : []); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
})().catch((e) => { say('  ✗ 검사가 던졌다: ' + (e && e.stack || e)); process.exit(1); });
