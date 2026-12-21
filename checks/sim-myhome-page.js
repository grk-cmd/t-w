/* ═══ 🏠 sim-myhome-page.js — 🏠 마이홈 페이지 불러오기 · 그리기(loadMyHomePage · renderMyHomePage) 모듈 구조 (2026-10-14 신설 · 앱 FSD 47번) ═══════════════
   app.js 의 마이홈 불러오기 · 그리기 구역 본문 을 parts/myhome/myhome-page.js 로 옮겼다(글자 그대로 · 바뀐 줄 0 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(마이홈 불러오기 · 그리기 검사들).
   여기서는 모듈 모양 · app.js 연결을 본다.
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(_mhStickerDragDist · setMhStickerDragDist · loadMyHomePage · renderMyHomePage)
   (2절 app.js 연결 글자 찾기는 #1221 에서 걷었다, html 순서는 sim-firebase-left · smoke, 남은 꼭대기 선언은 sim-app-wiring, 옛 이름 부름은 sim-global-names 가 본다)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · myhome-page.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["myhome-page.js","parts/myhome/myhome-page.js","app/parts/myhome/myhome-page.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — myhome-page.js'); process.exit(2); }

const FN_DEPS = ["getDisplayName","renderMyHomeStickers"];
const VAL_DEPS = ["mhStateMod","myHomeUiMod","richTextMod","myhomeStore"];
const GET_DEPS = ["myHomeOpen"];
const SET_DEPS = [];
const EXPORTS = ["_mhStickerDragDist","setMhStickerDragDist","loadMyHomePage","onStoreChange","paintEditLock","renderMyHomePage"];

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
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module', 'TwMyHomeHooks',   // 🪝 마이홈 고리판(myhome-hooks.js) — 받는 줄이 던지지 않게 가짜로
    src + '\nreturn window.TwMyHomePage;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, any);
  return api.createMyHomePage(deps);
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

/* loadMyHomePage — 내 집이면 상태 주인에게 받기를 한 번 시키고 · 친구 홈 구경 중이면 아무것도 안 한다(받기 0 · 내 값을 덮지 않는다) */
async function loadWith(src, viewing){
  const any = anything(), calls = [];
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  deps.myhomeStore = { pullMine: (o) => { calls.push('pull'); return Promise.resolve(true); }, mine: () => ({ load: 'ready' }), LOAD: { READY: 'ready', FAILED: 'failed' } };
  deps.mhStateMod = new Proxy({}, { get: (t, k) => k === '_mhViewingUserId' ? () => viewing : k === '_myHomeData' ? () => ({ stickers: {} }) : () => any });
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  try{
    const api = new Function('window', 'document', 'localStorage', 'module', 'TwMyHomeHooks', src + '\nreturn window.TwMyHomePage;')(win, any, { getItem: () => null, setItem(){} }, undefined, any);
    await api.createMyHomePage(deps).loadMyHomePage();
  }catch(_){}
  return calls;
}
const judgeLoad = async (src) => (await loadWith(src, null)).join() === 'pull' && (await loadWith(src, 'friend1')).length === 0;

/* 다시 그리기 — 쓰는 중인 글 칸(포커스)은 갈아 끼우지 않고 · 같은 글이면 그대로 · 다르면 갈아 끼운다 */
function renderBoxes(src, active, boxHtml, pageBio){
  const any = anything();
  const mkBox = (id, html) => ({ id, innerHTML: html, contains: (n) => n === mkBox._self, setAttribute(){}, style: {}, children: [] });
  const bio = mkBox('mhBioBox', boxHtml), post = mkBox('mhPostBox', '');
  const doc = { getElementById: (id) => id === 'mhBioBox' ? bio : id === 'mhPostBox' ? post : null, activeElement: active === 'bio' ? bio : null, querySelectorAll: () => [], createElement: () => ({ style: {}, appendChild(){} }) };
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => 'x'; }); VAL_DEPS.forEach(n => { deps[n] = any; });
  deps.getDisplayName = () => '나';
  deps.mhStateMod = { _mhViewingUserId: () => null, _myHomeData: () => ({ bio: pageBio, post: '', stickers: {}, postTitle: '' }), _mhViewingDisplayName: () => '' };
  deps.myhomeStore = { canEdit: () => true, mine: () => ({ load: 'ready' }), page: () => ({}), LOAD: { READY: 'ready', FAILED: 'failed' }, pullMine: () => Promise.resolve(true) };
  deps.richTextMod = { _mhLoadRT: (v) => 'L:' + v, _mhSaveRT: (el) => String(el.innerHTML).replace(/^L:/, ''), _mhUpdateRTCount(){} };
  deps.myHomeOpen = () => true;
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const g = { TwSafeHtml: { safeUrl: () => '' } };
  try{
    const api = new Function('window', 'document', 'localStorage', 'module', 'TwMyHomeHooks', 'TwSafeHtml', src + '\nreturn window.TwMyHomePage;')(win, doc, { getItem: () => null, setItem(){} }, undefined, { call(){}, HOOK: {} }, g.TwSafeHtml);
    api.createMyHomePage(deps).renderMyHomePage();
  }catch(_){}
  return bio.innerHTML;
}
/* 같은 글이면 안 건드린다 — 칸 값이 load 결과(L:같음)와 다르게 두어, 갈아 끼우면 바로 드러난다 */
const judgeBoxes = (src) => renderBoxes(src, 'bio', '쓰는 중', '저장된') === '쓰는 중' && renderBoxes(src, null, '같음', '같음') === '같음' && renderBoxes(src, null, '옛', '새') === 'L:새';

/* 상태 주인 알림 — 고치기 잠금(canEdit)만 바뀌어도 다시 그린다(프리셋 적용 중 글 칸 잠금) · 아무것도 안 바뀌면 안 그린다 */
function storeRenders(src){
  const any = anything();
  let lock = true, reads = 0;
  const doc = { getElementById: () => null, activeElement: null, querySelectorAll: () => [], createElement: () => ({ style: {}, appendChild(){} }) };
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => 'x'; }); VAL_DEPS.forEach(n => { deps[n] = any; });
  deps.getDisplayName = () => '나';
  deps.mhStateMod = { _mhViewingUserId: () => null, _myHomeData: () => { reads++; return { bio: '', post: '', stickers: {}, postTitle: '' }; }, _mhViewingDisplayName: () => '' };
  deps.myhomeStore = { canEdit: () => lock, mine: () => ({ load: 'ready' }), page: () => ({ bio: '' }), LOAD: { READY: 'ready', FAILED: 'failed' }, pullMine: () => Promise.resolve(true) };
  deps.richTextMod = { _mhLoadRT: (v) => v, _mhSaveRT: () => '', _mhUpdateRTCount(){} };
  deps.myHomeOpen = () => true;
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  try{
    const api = new Function('window', 'document', 'localStorage', 'module', 'TwMyHomeHooks', 'TwSafeHtml', src + '\nreturn window.TwMyHomePage;')(win, doc, { getItem: () => null, setItem(){} }, undefined, { call(){}, HOOK: {} }, { safeUrl: () => '' });
    const m = api.createMyHomePage(deps);
    const seen = [];
    const step = () => { const r0 = reads; try{ m.onStoreChange(); }catch(_){} seen.push(reads > r0); };
    step(); step(); lock = false; step(); step(); lock = true; step();
    return seen.join();
  }catch(e){ return 'err ' + e; }
}

(async () => {
const rows = judgeAll(MOD);
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); chk(ok, msg); });
say('── 2-2. 받기 — 내 집이면 상태 주인에게 한 번 · 구경 중이면 0');
chk(await judgeLoad(MOD), '내 집 → 받기 1 · 친구 홈 구경 중 → 받기 0(내 값을 덮지 않는다)');
chk(judgeBoxes(MOD), '다시 그리기 — 쓰는 중인 글 칸은 그대로 · 같은 글이면 안 건드림 · 다르면 갈아 끼움');
chk(storeRenders(MOD) === 'true,false,true,false,true', '상태 주인 알림 — 고치기 잠금만 바뀌어도 다시 그림(적용 중 글 칸 잠금) · 같으면 안 그림');
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
{
  const m5 = MOD.replace("myhomeStore.mine().load + '|' + myhomeStore.canEdit() + '|' +", "myhomeStore.mine().load + '|' +");
  chk(m5 !== MOD && storeRenders(m5) !== 'true,false,true,false,true', '잠금을 다시 그리기 판단에서 빼면 — 알림 판정이 빨강');
}
{
  const m2 = MOD.replace("  if(mhStateMod._mhViewingUserId()) return;\n  const pulling", "  const pulling");
  chk(m2 !== MOD && !(await judgeLoad(m2)), '구경 중 확인을 빼면 — 받기 0 판정이 빨강');
}
{
  const m4 = MOD.replace('if(!same) box.innerHTML', 'box.innerHTML');
  chk(m4 !== MOD && !judgeBoxes(m4), '같은 글 확인을 빼면 — 글 칸 판정이 빨강');
}
{
  const m3 = MOD.replace('if(ae && (ae === box || (box.contains && box.contains(ae)))) return;', '');
  chk(m3 !== MOD && !judgeBoxes(m3), '쓰는 중 확인을 빼면 — 글 칸 판정이 빨강');
}
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwMyHomePage = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createMyHomePage(deps){', 'function createMyHomePage(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
})();
