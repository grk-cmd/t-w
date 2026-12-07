/* ═══ 💃 sim-tricks.js — 💃 깜짝쇼(날아가기 · 어지러움 · 연속) · 🪄 때리기(말풍선 · 재생 · 방 전파 · 조준 모드) 모듈 구조 (2026-10-14 신설 · 앱 FSD 25번) ═══════════════
   app.js 의 «💃 깜짝쇼» · «🪄 때리기» 세 구역 본문 을 parts/room/tricks.js 로 옮겼다(글자 그대로 · 바뀐 줄 26 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(sim-fly-* · 때리기 검사들).
   여기서는 모듈 모양을 본다(app.js 연결 · html 순서 글자 찾기는 #1221 에서 걷었다).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(BONK_BUBBLE_IMG · BONK_BUBBLE_MARK · BONK_BUBBLE_PX · BONK_CURSOR_IMG · BONK_DAILY_MAX · BONK_DAY_KEY · _bonkAimClick · _bonkAiming · _bonkFrame · _bonkLeft · _eggCountCmd · _eggFire · _eggReadyFor · _flyAimClick · _flyAiming · _flyChatLog · _myFlyCoolUntil · _updateFlyingSeats · applyRemoteBonk · applyRemoteFly · bonkSeat · setBonkAiming · setFlyAiming)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · tricks.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = read('app.js'), HTML = read('desk-companion-prototype.html');
if(!SRC || !HTML){ say('  ? 원본 못 찾음 — app.js · desk-companion-prototype.html'); process.exit(2); }
const MOD = ["tricks.js","parts/room/tricks.js","app/parts/room/tricks.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — tricks.js'); process.exit(2); }

const FN_DEPS = ["_hitsSkipHidden","_premiumOn","_rideIsAbove","_rideLeaveTower","_seatLabelName","_skipHiddenDesk","_todayStr","canFly","flySeed","getUserName","measureBodyBox","measureCharBox","myCode","seatCharZ","seatFromObject","seatScale","showChatBubble","spawnFloater","startFlight","toast"];
const VAL_DEPS = ["chatNet","ANIMAL_RUN_SCALE","CHAR_Z","FLY_COOL_MS","FLY_DIZZY_MS","FLY_DROP","FLY_EDGE_TOP","FLY_EDGE_X","FLY_MS","FLY_RETURN_MS","FLY_STREAK","FLY_STREAK_MS","camera","canvas","seats"];
const GET_DEPS = ["FLOATER_BURST","Presence","_bonkSnd","_flyActive","creatorOpen","ndc","officeMode","purikuraUi","ray"];
const SET_DEPS = ["_flyActive"];
const EXPORTS = ["BONK_BUBBLE_IMG","BONK_BUBBLE_MARK","BONK_BUBBLE_PX","BONK_CURSOR_IMG","BONK_DAILY_MAX","BONK_DAY_KEY","_bonkAimClick","_bonkAiming","_bonkFrame","_bonkLeft","_eggCountCmd","_eggFire","_eggReadyFor","_flyAimClick","_flyAiming","_flyChatLog","_myFlyCoolUntil","_updateFlyingSeats","applyRemoteBonk","applyRemoteFly","bonkSeat","setBonkAiming","setFlyAiming"];

/* 아무 이름 · 아무 부름이나 받아 주는 가짜 — 만들 때 하는 일(버튼 연결 · 저장값 읽기)이 던지지 않는지만 본다.
   then 도 받는다 — 만들 때 부르는 서버 요청(.then 잇기)이 던지지 않게(풀리지는 않는다) */
function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? (() => P) : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true });
  return P;
}
function build(src, over){
  const any = anything();
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  SET_DEPS.forEach(n => { deps['set' + n.replace(/^_+/, '').replace(/^./, c => c.toUpperCase())] = () => {}; });
  Object.assign(deps, over || {});
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'module',
    src + '\nreturn window.TwTricks;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, undefined);
  return api.createTricks(deps);
}

function judgeAll(mod, app, html){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let out = null, err = null;
  try{ out = build(mod); }catch(e){ err = e; }
  t(!err && out && typeof out === 'object', '만들 때 던지지 않는다' + (err ? ' — ' + String(err.message || err).slice(0, 80) : ''));
  t(out && EXPORTS.every(n => n in out) && Object.keys(out).length === EXPORTS.length, '내놓는 이름 ' + EXPORTS.length + '개' + (EXPORTS.length ? ' — ' + EXPORTS.join(' · ') : ''));
  return r;
}

const rows = judgeAll(MOD, SRC, HTML);
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); chk(ok, msg); });
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwTricks = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createTricks(deps){', 'function createTricks(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm, fa, fh] of breaks){
  const m2 = fm ? fm(MOD) : MOD, a2 = fa ? fa(SRC) : SRC, h2 = fh ? fh(HTML) : HTML;
  const changed = m2 !== MOD || a2 !== SRC || h2 !== HTML;
  let rows2; try{ rows2 = judgeAll(m2, a2, h2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say('── 4. 날리기 기록 — 못 보내면 번호로 알린다(조용히 삼키지 않는다)');
(async () => {
  const rows = async (src) => {
    const r = []; const t = (ok, msg) => r.push([!!ok, msg]);
    const errs = []; globalThis.TwErrorCodes = { notify: (c) => errs.push(c) };
    const rej = () => Promise.reject(new Error('net'));
    const m = build(src, { Presence: () => ({ active: () => true, poke(){}, roomCode: () => 'R1' }), chatNet: { sendGame: rej, sendText: rej }, flySeed: () => 7, toast(){} });
    m._flyChatLog('기록');
    for(let i = 0; i < 6; i++) await Promise.resolve();
    t(errs.join() === 'E-CHAT-01', '★ 글 기록(sendText)이 거절되면(던짐) E-CHAT-01 로 알린다 — 삼키지 않는다');
    const errs2 = []; globalThis.TwErrorCodes = { notify: (c, e) => errs2.push(c + ':' + (e && e.code)) };
    const m2 = build(src, { Presence: () => ({ active: () => true, poke(){}, roomCode: () => 'R1' }), chatNet: { sendGame: async () => ({ ok: false, code: 'X' }), sendText: async () => ({ ok: true }) }, flySeed: () => 7, toast(){} });
    m2._flyChatLog('기록');
    for(let i = 0; i < 6; i++) await Promise.resolve();
    const errs3 = []; globalThis.TwErrorCodes = { notify: (c, e) => errs3.push(c + ':' + e) };
    const m3 = build(src, { Presence: () => ({ active: () => true, poke(){}, roomCode: () => 'R1' }), chatNet: { sendGame: async () => ({ ok: true }), sendText: async () => ({ ok: false, code: 'X' }) }, flySeed: () => 7, toast(){} });
    m3._flyChatLog('기록');
    for(let i = 0; i < 6; i++) await Promise.resolve();
    t(errs3.join() === 'E-CHAT-01:X' && errs2.length === 0, '  거절 답({ ok:false, code })은 그 code 로 알린다 · 성공은 조용');
    return r;
  };
  (await rows(MOD)).forEach(([ok, msg]) => chk(ok, msg));
  const bad = MOD.split(".catch(e=>{ TwErrorCodes.notify('E-CHAT-01', e); });").join(".then(null, ()=>{});");
  chk(bad !== MOD && (await rows(bad)).some(([ok]) => !ok), 'mutation test: 거절을 다시 삼키게 하면 4절이 빨강');
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
