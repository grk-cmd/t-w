/* ═══ 🪑 sim-seat-eq-clamp.js — 🪑 평준화 가두기 모듈 구조 (2026-10-17 신설 · 구역 떼기 C · wAC) ═══════════════
   app.js 의 평준화 가두기 본문 을 parts/character/seat-eq-clamp.js 로 옮겼다(글자 그대로 · 바뀐 줄 3 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(4절 — 가짜 좌석으로 가두기 주기 · 멀티 간격 · 꺼짐 · 계산 모듈 없음).
   여기서는 모듈 모양을 본다(app.js 연결 · html 순서 글자 찾기는 #1221 에서 걷었다).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(_clampSeatDeskParts)
   ・4절: 동작 — 순수 판정 · 가짜 객체로 입력 → 출력 · 경계값(옮기기 전 app.js 글로도 같은 판정이 돈다)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · seat-eq-clamp.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = (read('app.js') || '') + '\n' + (['frame-loop.js', 'parts/launcher/frame-loop.js', 'app/parts/launcher/frame-loop.js'].map(read).find(Boolean) || ''), HTML = read('desk-companion-prototype.html');
if(!SRC || !HTML){ say('  ? 원본 못 찾음 — app.js · desk-companion-prototype.html'); process.exit(2); }
const MOD = ["seat-eq-clamp.js","parts/character/seat-eq-clamp.js","app/parts/character/seat-eq-clamp.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — seat-eq-clamp.js'); process.exit(2); }

const FN_DEPS = ["seatHalfWidth"];
const VAL_DEPS = ["DESK_PART_ANCHOR_NAME","seatEqMod","seats"];
const GET_DEPS = ["MULTIPLAYER_SPACING","SPACING","seatSlot"];
const SET_DEPS = [];
const EXPORTS = ["_clampSeatDeskParts"];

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
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module', 'MutationObserver', 'ResizeObserver',
    src + '\nreturn window.TwSeatEqClamp;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, class { observe(){} disconnect(){} }, class { observe(){} disconnect(){} });
  return api.createSeatEqClamp(deps);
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
  ['전역 이름 안 걺', m => m.replace('window.TwSeatEqClamp = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createSeatEqClamp(deps){', 'function createSeatEqClamp(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm, fa, fh] of breaks){
  const m2 = fm ? fm(MOD) : MOD, a2 = fa ? fa(SRC) : SRC, h2 = fh ? fh(HTML) : HTML;
  const changed = m2 !== MOD || a2 !== SRC || h2 !== HTML;
  let rows2; try{ rows2 = judgeAll(m2, a2, h2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
/* ── 4. 동작 — 가짜 좌석 위에서 가두기 주기 · 멀티 간격 · 꺼짐(옮기기 전 app.js 글로도 같은 판정이 돈다) */
say('── 4. 동작 — 평준화 가두기');
{
  const PREMOVE = !!process.env.TW_PREMOVE;
  const PIN = '__deskPartAnchor';
  const mkPin = (n) => { const ch = []; for(let i = 0; i < n; i++) ch.push({ userData: { __twPartWrap: true } }); ch.push({ userData: {} }); return { name: PIN, children: ch }; };
  const mkSeat = (o) => { const pin = mkPin(o.parts || 0);
    return Object.assign({ desk: { visible: true }, deskAnchor: { getObjectByName: (n) => n === PIN ? pin : null }, group: { position: { x: o.x || 0 } } }, o); };
  const load = (o) => {
    o = o || {};
    const log = { clamp: [] };
    let now = 0;
    const fakeSlot = { clampParts: (parts, x, half, on) => log.clamp.push([parts.length, x, half, on]) };
    const raw = { seats: o.seats || [], SPACING: o.spacing !== undefined ? o.spacing : 2, MULTIPLAYER_SPACING: 3, seatEqMod: { seatEqualizeOn: () => !!o.eq },
      seatDeskHalfWidth: (s) => s.__half || 1, seatHalfWidth: (s) => s.__half || 1, DESK_PART_ANCHOR_NAME: PIN };   // 옛 글(PREMOVE)은 seatDeskHalfWidth 를 본다
    const perf = { now: () => now };
    const cons = { warn: () => { log.warned = (log.warned || 0) + 1; } };
    let api;
    if(!PREMOVE){
      const deps = Object.assign({}, raw);
      ['MULTIPLAYER_SPACING', 'SPACING'].forEach(n => { deps[n] = () => raw[n]; });
      deps.seatSlot = () => o.noSlot ? null : fakeSlot;
      const w = {}; new Function('window', 'module', 'performance', 'console', MOD)(w, undefined, perf, cons);
      api = w.TwSeatEqClamp.createSeatEqClamp(deps);
    } else {
      const a = SRC.indexOf('/* 🪑 좌석 크기 평준화를 켜면'), b = SRC.indexOf('function syncDeskPartAnchor(', a);
      const names = Object.keys(raw);
      const SeatSlot_ = o.noSlot ? undefined : { createSeatSlot: () => fakeSlot };
      api = new Function(...names, 'THREE', 'performance', 'console', 'SeatSlot', SRC.slice(a, b) + '\nreturn { _clampSeatDeskParts };')(...names.map(n => raw[n]), {}, perf, cons, SeatSlot_);
    }
    return { api, log, setNow: (t) => { now = t; } };
  };
  const seats = [];
  let { api, log, setNow } = load({ eq: true, seats });
  seats.push(mkSeat({ x: 4, parts: 2, __half: 1.5 }), mkSeat({ x: 0, parts: 0 }), mkSeat({ x: 8, parts: 1, ridingOn: {} }), { deskAnchor: null });
  setNow(1000); api._clampSeatDeskParts();
  chk(log.clamp.length === 2 && log.clamp[0].join() === '2,4,2.5,true' && log.clamp[1][3] === false && log.clamp[1][2] === 0, '가두기 — 평준화가 켜지면 파츠만(감싼 것) 자리 반폭 = 좌석 반폭(seatHalfWidth) + 간격/2 · 올라탄 좌석은 끈 채로 · 파츠 · 핀 없는 좌석은 건너뜀');
  setNow(1200); api._clampSeatDeskParts();
  chk(log.clamp.length === 2, '  500ms 안에 다시 부르면 안 돈다');
  setNow(1499); api._clampSeatDeskParts();
  chk(log.clamp.length === 2, '  경계 — 499ms 뒤에도 안 돈다');
  seats.push(Object.assign(mkSeat({ x: 1, parts: 1 }), { remote: true }));
  api._clampSeatDeskParts(1500);
  chk(log.clamp.length === 5 && log.clamp[2].join() === '2,4,3,true', '  경계 — 정확히 500ms 면 돈다 · 시각을 넘겨 줄 수 있다 · 친구가 있으면 멀티 간격(3)');
  ({ api, log } = load({ eq: true, seats: [mkSeat({ x: 0, parts: 1, desk: { visible: false } })] }));
  api._clampSeatDeskParts(10);
  chk(log.clamp[0][3] === false, '  책상이 숨은 좌석은 끈 채로');
  ({ api, log } = load({ eq: false, seats: [mkSeat({ x: 0, parts: 1 })] }));
  api._clampSeatDeskParts(10);
  chk(log.clamp[0][3] === false && log.clamp[0][2] === 0, '  평준화가 꺼지면 반폭 0 · 끔(되돌리기)');
  ({ api, log } = load({ eq: true, spacing: -0.3, seats: [mkSeat({ x: 0, parts: 1, __half: 0.85 })] }));
  api._clampSeatDeskParts(10);
  chk(Math.abs(log.clamp[0][2] - 0.7) < 1e-9 && log.clamp[0][3] === true, '  음수 간격(책상끼리 겹쳐 붙음) — 자리 반폭도 그 절반만큼 줄어 옆 좌석과의 가운데까지(0.85 - 0.15)');
  ({ api, log } = load({ eq: true, seats: [] }));
  api._clampSeatDeskParts(10);
  chk(!log.clamp.length, '  경계 — 좌석이 없으면 아무것도 안 한다');
  ({ api, log } = load({ noSlot: true, eq: true, seats: [mkSeat({ x: 0, parts: 1 })] }));
  api._clampSeatDeskParts(10);
  chk(!log.clamp.length, '  가두기 모듈이 없으면 아무것도 안 한다');
  const bad = mkSeat({ x: 0, parts: 1 }); bad.deskAnchor = { getObjectByName: () => { throw new Error('mutation'); } };
  ({ api, log } = load({ eq: true, seats: [bad, mkSeat({ x: 2, parts: 1 })] }));
  api._clampSeatDeskParts(10);
  chk(log.warned === 1 && log.clamp.length === 1, '  한 좌석이 던져도 경고만 하고 다음 좌석은 가둔다');
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
