/* ═══ 🏠 sim-myhome-ui.js — 🏠 마이홈 창 버튼 연결(bindMyHomeUI) 모듈 구조 (2026-10-14 신설 · 앱 FSD 22번) ═══════════════
   app.js 의 «🏠 마이홈 창 버튼 연결» 구역 본문 을 parts/myhome/myhome-ui.js 로 옮겼다(글자 그대로 · 바뀐 줄 12 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(마이홈을 보던 검사들).
   여기서는 모듈 모양 · app.js 연결을 본다.
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(renderMhProfileRail)
   (2절 app.js 연결 글자 찾기는 #1221 에서 걷었다, html 순서는 sim-firebase-left · smoke, 남은 꼭대기 선언은 sim-app-wiring, 옛 이름 부름은 sim-global-names 가 본다)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · myhome-ui.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["myhome-ui.js","parts/myhome/myhome-ui.js","app/parts/myhome/myhome-ui.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — myhome-ui.js'); process.exit(2); }

const FN_DEPS = ["_mhApplyVisitUI","_mhCloseStickerAnim","applyDesktopRunClass","closeFriendHomeView","escRegisterWindow","friendsForCheck","friendsRetry","friendsOpen","friendsClose","getMyUserId","loadMyHomePage","renderMyHomePage","renderMyHomeStickers","toast"];
const VAL_DEPS = ["FRIEND_MAX","MY_FRIEND_CODE_KEY","friendManage","helpTab","inboxMod","mallangMod","giftBox","mhScheduler","twNav"];
const GET_DEPS = ["friendRequests","_mhViewingUserId","_myFriendRequests","_myHomeFriends","isAdmin","myHomeOpen","myHomeSticker"];
const SET_DEPS = ["myHomeOpen"];
const EXPORTS = ["renderMhProfileRail","syncFriendsOpen"];

/* 아무 이름 · 아무 부름이나 받아 주는 가짜 — 만들 때 하는 일(버튼 연결 · 저장값 읽기)이 던지지 않는지만 본다.
   then 도 받는다 — 만들 때 부르는 서버 요청(.then 잇기)이 던지지 않게(풀리지는 않는다) */
function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? (() => P) : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true });
  return P;
}
function build(src, o){
  o = o || {};
  const any = anything();
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  SET_DEPS.forEach(n => { deps['set' + n.replace(/^_+/, '').replace(/^./, c => c.toUpperCase())] = () => {}; });
  Object.assign(deps, o.deps || {});
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'module', 'TwMyHomeHooks', 'TwDragScroll',   // 🪝 마이홈 고리판(myhome-hooks.js) — 만들 때 거는 줄이 던지지 않게 가짜로
    src + '\nreturn window.TwMyHomeUi;')(win, o.doc ? o.doc(any) : any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, undefined, any, any);
  return api.createMyHomeUi(deps);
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

/* 👥 친구 목록이 보이는 동안(마이홈 .on · 친구 탭 #mhPageFriend.on)만 friends-sub 에 «열림» — 여는 길이 여럿이라 두 칸의 class 를 지켜본다 */
function judgeFriendsOpen(mod){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const mkEl = () => { const cls = new Set(); return { cls, el: { classList: { contains: (c) => cls.has(c), add: (c) => cls.add(c), remove: (c) => cls.delete(c), toggle: (c, on) => { ((on === undefined) ? !cls.has(c) : on) ? cls.add(c) : cls.delete(c); } } } }; };
  const ov = mkEl(), pf = mkEl(), log = [];
  const doc = (any) => new Proxy({}, { get: (tt, k) => k === 'getElementById' ? ((id) => id === 'myHomeOverlay' ? new Proxy(ov.el, { get: (x, kk) => kk in x ? x[kk] : any }) : id === 'mhPageFriend' ? pf.el : any) : any });
  let out = null;
  try{
    out = build(mod, { doc, deps: { friendsOpen: (k) => log.push('open:' + k), friendsClose: (k) => log.push('close:' + k) } });
  }catch(e){ t(false, '만들다 던짐 — ' + e.message); return r; }
  const fire = () => out.syncFriendsOpen();
  t(out && typeof out.syncFriendsOpen === 'function', 'syncFriendsOpen 을 내놓는다(app.js 가 class 를 지켜보다 부른다)');
  fire();
  t(log[log.length - 1] === 'close:myhome', '  둘 다 닫힘 — 닫힘');
  ov.cls.add('on'); fire();
  t(log[log.length - 1] === 'close:myhome', '  마이홈만 열림(다른 탭) — 목록 닫힘으로 친다');
  pf.cls.add('on'); fire();
  t(log[log.length - 1] === 'open:myhome', '  친구 탭이 보이면 — 열림(key myhome)');
  ov.cls.delete('on'); fire();
  t(log[log.length - 1] === 'close:myhome', '  마이홈이 닫히면(어느 길로든) — 닫힘');
  return r;
}
say('── 2-2. 친구 목록 열림 · 닫힘');
judgeFriendsOpen(MOD).forEach(([ok, msg]) => chk(ok, msg));
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwMyHomeUi = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createMyHomeUi(deps){', 'function createMyHomeUi(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, from, to] of [
  ['친구 탭을 안 봄(마이홈만 열려도 열림)', " && !!pf && pf.classList.contains('on')", ''],
  ['마이홈 창을 안 봄(친구 탭만 on 이어도 열림)', "!!ov && ov.classList.contains('on') && ", ''],
  ['닫혀도 안 알림', " else friendsClose('myhome');", ''],
]){
  const m2 = MOD.split(from).join(to);
  let rows2; try{ rows2 = judgeFriendsOpen(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(m2 !== MOD && rows2.some(([ok]) => !ok), name + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
}
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
