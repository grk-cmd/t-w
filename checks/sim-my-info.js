/* ═══ 🪪 sim-my-info.js — 🪪 [내 정보] 화면 모듈 구조 (2026-10-14 신설 · 앱 FSD 17번) ═══════════════
   app.js 의 «🪪 [내 정보] — 런처 화면 전환» · «🏆 [내 정보] 전체 랭킹» 두 구역 본문(702줄 — 순위 칸은 뒤에 걷었다) 을 parts/account/my-info.js 로 옮겼다(글자 그대로 · 바뀐 줄 15 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(sim-signup.js · sim-google-login.js).
   여기서는 모듈 모양 · app.js 연결을 본다.
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(_acctRelaunchAfterDetach · _miIsOpen · _miSlotThumb · closeMyInfo · onProgressChanged · openMyInfo)
   (2절 app.js 연결 글자 찾기는 #1221 에서 걷었다, html 순서는 sim-firebase-left · smoke, 남은 꼭대기 선언은 sim-app-wiring, 옛 이름 부름은 sim-global-names 가 본다)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · my-info.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["my-info.js","parts/account/my-info.js","app/parts/account/my-info.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — my-info.js'); process.exit(2); }
/* 🛰 네트워크 준비 기다리기(shared/net-ready.js — 모듈이 TwNetReady.whenNetReady 를 부른다) — 가짜 window 위에 진짜 파일을 먼저 싣는다 */
const NET = ["net-ready.js","parts/shared/net-ready.js","app/parts/shared/net-ready.js"].map(read).find(Boolean);
if(!NET){ say('  ? 원본 못 찾음 — net-ready.js'); process.exit(2); }
const NET_PRE = NET + '\nvar TwNetReady = window.TwNetReady;\n';

const FN_DEPS = ["ensureMyHome","_loginDoLogout","_loginDoDeleteAccount","_withdrawPreview","retryProgress","closeGearMenu","commitUserName","focusCycleOf","getDisplayName","getFocusLevel","getMyUserId","getStarColor","getUserName","lvStarStr","myFocusShow","npStarFill","openCodeModal","refreshAccountTab","renderLauncher","saveCurSlot","setStarColor","toast","_acctRelaunchAfterDetach","markLeft"];
const VAL_DEPS = ["MY_FRIEND_CODE_KEY","USER_NAME_MAX","plMod","slots"];
const GET_DEPS = ["EXP_CELLS","EXP_SEC_PER_CELL","EXP_SEC_PER_LEVEL","FOCUS_CYCLE_SEC","FOCUS_LEVEL_CAP_HOURS","STAR_PALETTE","_acctDetached","_focusTotalSec","progress","myhomeAvatar","curSlot","closetMod"];
const SET_DEPS = ["curSlot"];
const EXPORTS = ["_miBoxChanged","_miIsOpen","_miSlotThumb","closeMyInfo","onProgressChanged","openMyInfo"];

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
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'module',
    NET_PRE + src + '\nreturn window.TwMyInfo;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, undefined);
  return api.createMyInfo(deps);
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

const rows = judgeAll(MOD);
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); chk(ok, msg); });
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwMyInfo = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createMyInfo(deps){', 'function createMyInfo(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
