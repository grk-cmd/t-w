/* ═══ 🙈 sim-hidden-seats.js — 🙈 워킹룸 숨기기(_hiddenSeatIds) 모듈 구조 (2026-10-14 신설 · 앱 FSD 43번) ═══════════════
   app.js 의 워킹룸 숨기기 구역 본문 을 parts/room/hidden-seats.js 로 옮겼다(글자 그대로 · 바뀐 줄 1 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(워킹룸 숨기기 검사들).
   여기서는 모듈 모양을 본다. html 이 app.js 보다 먼저 싣는지 · app.js 가 만드는지는 smoke.js 가 html 차례대로 싣고 app.js 를 돌려 본다.
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(_clearHiddenSeats · _hiddenSeatIds · _hitsSkipHidden · _preferVisibleHit · _reportHiddenSave · _reportHiddenUids · _seatHidden · _skipFlyingRigs · _skipHiddenDesk)
   ・2-1절: _bodyHidden — 숨김 · 자리비움 좌석은 동작 계산을 건너뛴다(함수를 불러 판정 · mutation test)
   ・3절: mutation test: 모듈을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] node checks/run.js sim-hidden-seats */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["hidden-seats.js","parts/room/hidden-seats.js","app/parts/room/hidden-seats.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — hidden-seats.js'); process.exit(2); }

const FN_DEPS = ["seatFromObject"];
const VAL_DEPS = ["hiddenAccountStore","seats"];
const GET_DEPS = ["_flyActive"];
const SET_DEPS = [];
const EXPORTS = ["_bodyHidden","_clearHiddenSeats","_hiddenSeatIds","_hitsSkipHidden","_partSkipped","_preferVisibleHit","_reportHiddenSave","loadReportHidden","_reportHiddenUids","_seatHidden","_skipFlyingRigs","_skipHiddenDesk","_skipUnhittable"];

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
    src + '\nreturn window.TwHiddenSeats;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  return api.createHiddenSeats(deps);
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
say('── 2-1. _bodyHidden — 몸이 안 보이는 좌석은 동작 계산을 건너뛴다');
{
  const judgeBody = (mod) => {
    let H; try{ H = build(mod)._bodyHidden; }catch(_){ return false; }
    if(typeof H !== 'function') return false;
    return H({ rig:{ visible:false } }) === true
      && H({ rig:{ visible:true }, _bodyOff:true }) === true
      && H({ rig:{ visible:true }, _bodyOff:false }) === false
      && H({ rig:{ visible:true } }) === false
      && H({ rig:{ visible:true }, _lastOp:0 }) === false
      && H(null) === false;
  };
  chk(judgeBody(MOD), '★ 숨김(rig 꺼짐) · 몸 꺼짐 표시(_bodyOff) → 건너뜀 · 표시 없음 · 꺼짐 풂 · 좌석 없음 → 계산 · 투명도 숫자를 따로 보지 않는다');
  chk(!judgeBody(MOD.replace('return seat._bodyOff === true;', 'return false;')), 'mutation test: 자리비움(몸 꺼짐)을 못 보면 빨강');
  chk(!judgeBody(MOD.replace('if(seat.rig && seat.rig.visible === false) return true;', '')), 'mutation test: 숨긴 좌석을 못 보면 빨강');
  chk(!judgeBody(MOD.replace('return seat._bodyOff === true;', 'return seat._bodyOff !== false;')), 'mutation test: 표시가 아직 없는 좌석까지 건너뛰면 빨강');
  /* 몸을 끄는 판단은 seat-opacity.js 한 곳: 진짜 setSeatOpacity 로 표시를 세우고 그 좌석을 이 모듈에 물어본다 */
  const OPAC = read('seat-opacity.js') || read('parts/room/seat-opacity.js') || read('app/parts/room/seat-opacity.js') || '';   // setSeatOpacity 는 app.js 분리 M10 에서 room/seat-opacity.js 로 옮겼다
  const viaOpacity = (opSrc, op) => {
    try{
      const m = { exports: {} }; new Function('window', 'module', opSrc)(undefined, m);
      const seat = { bodyWrap: { traverse(){} }, rig: { visible: true } };
      m.exports.createSeatOpacity({}).setSeatOpacity(seat, op);
      return build(MOD)._bodyHidden(seat);
    }catch(_){ return null; }
  };
  chk(!!OPAC && viaOpacity(OPAC, 0) === true && viaOpacity(OPAC, 0.5) === false && viaOpacity(OPAC, 1) === false, '★ 진짜 setSeatOpacity: 자리비움(투명도 0)이면 건너뜀 · 반투명 · 불투명이면 계산(몸을 끄는 판단 그대로)');
  chk(viaOpacity(OPAC.replace('seat._bodyOff = hide;', ''), 0) === false, 'mutation test: setSeatOpacity 가 몸 꺼짐 표시를 안 세우면 빨강');
}
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  /* 같은 deps 줄이 다른 모듈을 만드는 줄에도 있을 수 있다 — 이 모듈을 만드는 줄 안의 마지막 deps 를 지운다 */
  /* deps 가 없는 모듈이면 거꾸로 한 줄을 끼워 넣어 본다(키 수가 어긋나야 잡힌다) */
  ['전역 이름 안 걺', m => m.replace('window.TwHiddenSeats = api;', '')],
  /* «옛 전역 이름» 이음 줄이 아닌 자리에서 하나를 옛 이름으로 되돌린다(이음 줄은 판정에서 빠진다) */
  ['만들 때 던짐', m => m.replace('function createHiddenSeats(deps){', 'function createHiddenSeats(deps){ throw new Error("mutation");')],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
