/* ═══ 🪑 sim-seat-equalize.js — 🪑 좌석 크기 평준화 모듈 구조 (2026-10-16 신설 · 구역 떼기 C · w1) ═══════════════
   app.js 의 좌석 크기 평준화 본문 을 parts/character/seat-equalize.js 로 옮겼다(글자 그대로 · 바뀐 줄 0 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(sim-seat-eq · sim-char-z 가 app.js 전체로 · 4절이 모듈만으로).
   여기서는 모듈 모양을 본다(app.js 연결 · html 순서 글자 찾기는 #1221 에서 걷었다).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(charLiftWorld · seatEqK · seatEqualizeOn · setSeatEqualizeOn · seatScale · syncSeatEqualize)
   ・4절: 동작 — 순수 판정 · 가짜 객체로 입력 → 출력 · 경계값(옮기기 전 app.js 글로도 같은 판정이 돈다)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · seat-equalize.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = read('app.js'), HTML = read('desk-companion-prototype.html');
if(!SRC || !HTML){ say('  ? 원본 못 찾음 — app.js · desk-companion-prototype.html'); process.exit(2); }
const MOD = ["seat-equalize.js","parts/character/seat-equalize.js","app/parts/character/seat-equalize.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — seat-equalize.js'); process.exit(2); }

const FN_DEPS = ["clampCharY","findMySeat","fitModel","setDeskPos","setDeskScale","syncSeatDeskZ"];
const VAL_DEPS = ["ANIMAL_RUN_SCALE","seatEqAccountStore","seats"];
const GET_DEPS = [];
const SET_DEPS = [];
const EXPORTS = ["charLiftWorld","seatEqK","seatEqualizeOn","setSeatEqualizeOn","loadLocal","resetLocal","seatScale","syncSeatEqualize"];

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
    src + '\nreturn window.TwSeatEqualize;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, class { observe(){} disconnect(){} }, class { observe(){} disconnect(){} });
  return api.createSeatEqualize(deps);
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
  ['전역 이름 안 걺', m => m.replace('window.TwSeatEqualize = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createSeatEqualize(deps){', 'function createSeatEqualize(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm, fa, fh] of breaks){
  const m2 = fm ? fm(MOD) : MOD, a2 = fa ? fa(SRC) : SRC, h2 = fh ? fh(HTML) : HTML;
  const changed = m2 !== MOD || a2 !== SRC || h2 !== HTML;
  let rows2; try{ rows2 = judgeAll(m2, a2, h2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
/* ── 4. 동작 — 가짜 좌석 · 책상으로 배율 k · 실효 크기 · 들림 · 다시 걸기를 본다(옮기기 전 app.js 글로도 같은 판정) */
say('── 4. 동작 — 배율 k · seatScale · charLiftWorld · syncSeatEqualize');
{
  const A = 0.4;
  function mk(store){
    const log = [];
    const seats = [];
    const V = {
      seats, ANIMAL_RUN_SCALE: A,
      findMySeat: () => seats.find(s => s.isMe) || null,
      clampCharY: (y) => Math.max(0, Math.min(0.5, +y || 0)),
      fitModel: (s) => log.push('fit:' + s.n),
      setDeskScale: (d, base, lenX) => { log.push('scale:' + d.n + ':' + base + ':' + lenX); if(V.reenter) api.syncSeatEqualize(); if(V.boom) throw new Error('boom'); },
      setDeskPos: (d, pb) => log.push('pos:' + d.n),
      syncSeatDeskZ: (d) => log.push('z:' + d.n),
    };
    const ls = { getItem: (k) => (k in store ? store[k] : null) };
    let api;
    if(typeof MOD === 'string' && MOD){
      const win = {};
      new Function('window', 'module', 'localStorage', MOD)(win, undefined, ls);
      const deps = {}; for(const k of ['seats', 'ANIMAL_RUN_SCALE', 'findMySeat', 'clampCharY', 'fitModel', 'setDeskScale', 'setDeskPos', 'syncSeatDeskZ']) deps[k] = V[k];
      const reads = [];
      deps.seatEqAccountStore = { get: (k) => { reads.push(k); return ls.getItem(k); }, set: () => true };   // 계정 칸 — 만들 때는 읽지 않고 loadLocal 이 읽는다
      const m = win.TwSeatEqualize.createSeatEqualize(deps);
      const made = reads.length;
      m.loadLocal();
      V.eqReads = { made, reads }; V.eqReset = () => m.resetLocal();
      api = { seatEqK: m.seatEqK, seatScale: m.seatScale, charLiftWorld: m.charLiftWorld, syncSeatEqualize: m.syncSeatEqualize, on: (v) => m.setSeatEqualizeOn(v), isOn: () => m.seatEqualizeOn() };
    } else {
      const a = SRC.indexOf('let seatEqualizeOn = false;'), a2 = SRC.indexOf('\n', SRC.indexOf('try{ seatEqualizeOn =', a)) + 1;
      const b = SRC.indexOf('function seatEqK(seat){'), b2 = SRC.indexOf('\n}\n', SRC.indexOf('function syncSeatEqualize(){')) + 3;
      const names = Object.keys(V);
      api = new Function(...names, 'localStorage', SRC.slice(a, a2) + SRC.slice(b, b2) + '\nreturn { seatEqK, seatScale, charLiftWorld, syncSeatEqualize, on: (v) => { seatEqualizeOn = v; }, isOn: () => seatEqualizeOn };')(...names.map(n => V[n]), ls);
    }
    return { api, V, seats, log };
  }
  const desk = (n, o) => Object.assign({ n, userData: {} }, o || {});
  let T = mk({});
  chk(T.api.isOn() === false && mk({ 'tw.seatEq': '1' }).api.isOn() === true && mk({ 'tw.seatEq': '0' }).api.isOn() === false, '깃발 — 기본 꺼짐 · 계정 칸 값 tw.seatEq=1 이면 켜짐(확인 뒤 loadLocal 이 읽은 뒤)');
  { const k = mk({ 'tw.seatEq': '1' }); chk(k.V.eqReads.made === 0 && k.V.eqReads.reads.join() === 'tw.seatEq', '  만들 때는 계정 칸을 읽지 않는다(0번) — loadLocal 이 한 번 읽는다'); k.V.eqReset(); chk(k.api.isOn() === false, '  세션이 끝나면(resetLocal) 처음 값(꺼짐)으로'); }
  const me = { n: 'me', isMe: true, userScale: 1.2 }, big = { n: 'big', userScale: 2.4 }, bad = { n: 'bad', userScale: 0 }, nan = { n: 'nan', userScale: NaN };
  T.seats.push(me, big, bad, nan);
  chk(T.api.seatEqK(big) === 1 && T.api.seatScale(big) === 2.4 && T.api.seatScale(bad) === 1 && T.api.seatScale(nan) === 1 && T.api.seatScale(null) === 1, '꺼짐 — k 1 · 실효 크기 = 저장값(0 · NaN · 없음은 1)');
  T.api.on(true);
  chk(T.api.seatEqK(me) === 1 && T.api.seatEqK(null) === 1, '켬 — 내 좌석 · 빈 값은 k 1');
  chk(Math.abs(T.api.seatEqK(big) - 0.5) < 1e-12 && Math.abs(T.api.seatScale(big) - 1.2) < 1e-12, '켬 — k = 내 크기 ÷ 그 좌석 크기(1.2 ÷ 2.4) · 실효 크기는 내 크기');
  chk(Math.abs(T.api.seatEqK(bad) - 1.2) < 1e-12 && Math.abs(T.api.seatScale(bad) - 1.2) < 1e-12, '  저장값이 0 이면 1 로 보고 맞춘다');
  me.userScale = -3; chk(Math.abs(T.api.seatEqK(big) - 1 / 2.4) < 1e-12, '  내 크기가 이상하면 1 로 본다'); me.userScale = 1.2;
  const extra = { n: 'ex', isExtra: true, userScale: 0.6 }; T.seats.push(extra);
  chk(Math.abs(T.api.seatEqK(extra) - 2) < 1e-12, '  자리추가(부캐) 좌석도 맞춘다');
  const T2 = mk({}); T2.api.on(true); const lone = { n: 'l', userScale: 2 }; T2.seats.push(lone);
  chk(T2.api.seatEqK(lone) === 1, '  내 좌석이 없으면 k 1');
  /* 들림 */
  chk(T.api.charLiftWorld(null) === 0, 'charLiftWorld — 빈 값 0');
  const h = { n: 'h', userScale: 2.4, userY: 0.3 }; T.seats.push(h);
  chk(Math.abs(T.api.charLiftWorld(h) - 0.3 * 0.5) < 1e-12, '  사람 — userY × 평준화 k');
  const an = { n: 'an', userScale: 2.4, userY: 0.9, charDef: { animal: true } }; T.seats.push(an);
  chk(Math.abs(T.api.charLiftWorld(an) - 0.5 * A * 0.5) < 1e-12, '  동물 — 높이 상한(clampCharY) × 동물 40% × k');
  T.api.on(false); chk(Math.abs(T.api.charLiftWorld(h) - 0.3) < 1e-12, '  꺼짐 — userY 그대로');
  /* 다시 걸기 */
  const T3 = mk({}); T3.api.on(true);
  const m3 = { n: 'me', isMe: true, userScale: 1 }, s1 = { n: 's1', userScale: 2, bodyWrap: {}, desk: desk('d1', { userData: { deskScaleBase: 0.7, deskLenX: 1.3, deskPosBase: { x: 1 } } }) },
    s2 = { n: 's2', userScale: 4, desk: desk('d2') };
  T3.seats.push(m3, s1, s2);
  T3.api.syncSeatEqualize();
  chk(J3(T3.log) === J3(['scale:d1:0.7:1.3', 'pos:d1', 'z:d1', 'fit:s1', 'z:d2']), 'sync — 배율이 바뀐 좌석만: 책상 배율(기준값 있을 때) · 위치(옮긴 책상만) · 앞뒤(늘) · 캐릭터');
  chk(s1._eqK === 0.5 && s1.desk.userData.eqK === 0.5 && s2.desk.userData.eqK === 0.25 && m3._eqK === 1, '  좌석 · 책상에 k 를 심어 둔다');
  T3.log.length = 0; T3.api.syncSeatEqualize();
  chk(T3.log.length === 0, '  k 가 그대로면 아무것도 안 한다');
  s1._eqK = undefined; T3.V.reenter = true; T3.log.length = 0; T3.api.syncSeatEqualize();
  chk(T3.log.filter(l => l.startsWith('scale:')).length === 1, '  도는 중 다시 불려도(재진입) 한 번만');
  T3.V.reenter = false; s1._eqK = undefined; T3.V.boom = true; let threw = null; try{ T3.api.syncSeatEqualize(); }catch(e){ threw = e; }
  T3.V.boom = false; s1._eqK = undefined; T3.log.length = 0; T3.api.syncSeatEqualize();
  chk(!threw && T3.log.includes('fit:s1'), '  중간에 던져도 삼키고 다음 번엔 다시 돈다(잠금이 풀린다)');
  function J3(x){ return JSON.stringify(x); }
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
