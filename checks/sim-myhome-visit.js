/* ═══ 🏠 sim-myhome-visit.js — 🏠 마이홈 2단계 모듈 구조 (2026-10-14 신설 · 앱 FSD 44번) ═══════════════
   app.js 의 마이홈 데이터 · 친구 홈 구경 구역 본문 을 parts/myhome/myhome-visit.js 로 옮겼다(글자 그대로 · 바뀐 줄 7 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(마이홈 데이터 · 친구 홈 구경 검사들).
   여기서는 모듈 모양 · app.js 연결을 본다.
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(_mhApplyVisitUI · _mhHomeFromServer · _mhViewingDisplayName · _mhViewingUserId · _myHomeData · setMyHomeData · _myHomeLoaded · setMyHomeLoaded · _myHomeUid · setMyHomeUid · closeFriendHomeView · openFriendHomeView)
   (2절 app.js 연결 글자 찾기는 #1221 에서 걷었다, html 순서는 sim-firebase-left · smoke, 남은 꼭대기 선언은 sim-app-wiring, 옛 이름 부름은 sim-global-names 가 본다)
   ・2절: 한 방문에 자료는 한 번 — 이름이 늦게 바뀌어도 칠하기만(바탕화면 · 말랑이에 다시 알리지 않음) · 창을 닫는 길의 돌아오기는 말랑이를 다시 띄우지 않음
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · myhome-visit.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["myhome-visit.js","parts/myhome/myhome-visit.js","app/parts/myhome/myhome-visit.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — myhome-visit.js'); process.exit(2); }

const FN_DEPS = ["applyDesktopRunClass","getMyUserId","loadMyHomePage","renderMyHomePage","toast","_mhViewingDisplayName","fetchCards","refreshFriendProfile","paintEditLock"];
const VAL_DEPS = ["mallangMod","mhScheduler","myhomeStore","friendReqBtn"];
const GET_DEPS = ["_myHomeFriends","myHomeOpen","_mhViewingUserId","_mhViewingName"];
const SET_DEPS = ["myHomeOpen"];
const EXPORTS = ["_mhApplyVisitUI","_mhPaintVisitUI","closeFriendHomeView","openFriendHomeView"];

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
  deps.twNav = { NAV: {}, on(){} };
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  SET_DEPS.forEach(n => { deps['set' + n.replace(/^_+/, '').replace(/^./, c => c.toUpperCase())] = () => {}; });
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module', 'TwMyHomeHooks',   // 🪝 마이홈 고리판(myhome-hooks.js) — 받는 줄이 던지지 않게 가짜로
    src + '\nreturn window.TwMyHomeVisit;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, any);
  return api.createMyHomeVisit(deps);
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

/* 2절 — 진짜 모듈을 세는 가짜 위에서. 바탕화면(_advApplyVisitUI → 책장 onVisit) · 말랑이(applyVisit) 알림 수 = 그 집 자료 요청 수 */
const flush = async () => { for(let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };
async function judgeVisit(src){
  const any = anything();
  const L = { adv: [], ml: [], renders: 0 };
  const env = { viewing: null, name: '옛이름' };
  const win = new Proxy({ _advApplyVisitUI: (v, o) => L.adv.push(v + ':' + o) }, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const deps = {
    _myHomeFriends: () => ({ f1: { name: env.name } }), applyDesktopRunClass(){}, getMyUserId: () => 'ME', loadMyHomePage(){}, toast(){},
    mallangMod: { applyVisit: (v, o) => { L.ml.push(v + ':' + o); return Promise.resolve(); } }, mhScheduler: any, myHomeOpen: () => true, setMyHomeOpen(){},
    renderMyHomePage: () => { L.renders++; },
    _mhViewingUserId: () => env.viewing, _mhViewingName: () => env.name, _mhViewingDisplayName: () => env.name,
    myhomeStore: { openView: async (code) => { env.viewing = code; return 'ok'; }, closeView: () => { env.viewing = null; }, mine: () => ({ load: 'ready' }), LOAD: { READY: 'ready' }, pullMine: () => Promise.resolve(true), setViewName: (n) => { env.name = n; } },
    twNav: { NAV: { FRIEND_HOME: 'friendHome' }, on: (n, fn) => { L.nav = [n, fn]; } }, fetchCards: async () => ({}), refreshFriendProfile: async () => { env.name = '새이름'; return true; }, friendReqBtn: { refresh(){} }, paintEditLock(){},
  };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module', 'TwMyHomeHooks',
    src + '\nreturn window.TwMyHomeVisit;')(win, any, any, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, any);
  const mod = api.createMyHomeVisit(deps);
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  t(L.nav && L.nav[0] === 'friendHome' && L.nav[1] === mod.openFriendHomeView, '창 열기 통로(nav.js FRIEND_HOME)에 구경 열기를 건다');
  await mod.openFriendHomeView('f1', '옛이름'); await flush();
  t(L.ml.join() === 'true:f1' && L.adv.join() === 'true:f1' && L.renders === 2, '친구 홈 한 번 = 말랑이 · 바탕화면(책장) 알림 한 번씩 — 새 이름이 와도 칠하기만(다시 받지 않음)');
  L.ml.length = 0; L.adv.length = 0;
  mod._mhPaintVisitUI();
  t(L.ml.length === 0 && L.adv.length === 0, '칠하기(_mhPaintVisitUI)는 그 집 자료를 건드리지 않는다');
  mod.closeFriendHomeView({ closing: true });
  t(L.ml.length === 0 && L.adv.join() === 'false:ME' && env.viewing === null, '창을 닫는 길의 돌아오기 — 말랑이를 다시 띄우지 않는다(바탕화면은 구경 끝만 알림 · 요청 없음)');
  await mod.openFriendHomeView('f1', '새이름'); await flush();
  L.ml.length = 0; L.adv.length = 0;
  mod.closeFriendHomeView();
  t(L.ml.join() === 'false:ME' && L.adv.join() === 'false:ME', '[내 마이홈으로] 돌아오기 — 내 말랑이 · 바탕화면으로 한 번');
  return r;
}

const rows = judgeAll(MOD);
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); chk(ok, msg); });
(async () => {
say('── 2. 한 방문에 자료는 한 번');
(await judgeVisit(MOD)).forEach(([ok, msg]) => chk(ok, msg));
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const vbreaks = [
  ['새 이름이 오면 그 집 자료를 다시 받음', MOD.replace("if(_mhViewingDisplayName() !== shownName){ _mhPaintVisitUI(); renderMyHomePage(); }", "if(_mhViewingDisplayName() !== shownName){ _mhApplyVisitUI(); renderMyHomePage(); }")],
  ['칠하기가 말랑이를 다시 띄움', MOD.replace("function _mhPaintVisitUI(){", "function _mhPaintVisitUI(){ mallangMod.applyVisit(false, 'X');")],
  ['닫는 길에도 말랑이를 다시 띄움', MOD.replace("if(!(opts && opts.closing)){", "if(true){")],
];
for(const [name, m2] of vbreaks){
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = await judgeVisit(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwMyHomeVisit = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createMyHomeVisit(deps){', 'function createMyHomeVisit(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  ✗ 실행 오류 — ' + (e && e.stack || e)); process.exit(1); });
