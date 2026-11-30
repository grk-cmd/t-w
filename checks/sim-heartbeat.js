/* ═══ 🩺 sim-heartbeat.js — 0.1초 하트비트 모듈 구조(launcher/heartbeat.js) ═══════════════
   app.js 의 하트비트 덩이(창 보임 구독 · 100ms setCharBounds)를 parts/launcher/heartbeat.js 로 옮겼다(글자 그대로 · 바뀐 줄 넷 — 읽는 함수 · deps 로 받은 남의 좌석 원).
   보내는 값 · 창이 안 보일 때 빼는 판단은 sim-heartbeat-policy.js 2절이 모듈을 돌려 본다. 여기서는 모듈 모양과 한 번 보낸 값을 본다.
   html 이 app.js 보다 먼저 싣는지 · app.js 가 만드는지는 smoke.js 가 html 차례대로 싣고 app.js 를 돌려 본다.
   ・1절: 만들 때 — 가짜 deps 위에서 던지지 않고 만들어진다 · 창 보임 구독 하나 · 100ms 타이머 하나 · 내놓는 이름(없음)
   ・2절: 한 번 보냄: 타이머 한 바퀴를 돌려 setCharBounds 에 간 값: 좌표는 읽는 함수의 답 · 남의 좌석 원은 deps · 시간은 deps.runCost 로 잰다
   ・3절: mutation test: 모듈을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] node checks/run.js sim-heartbeat */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ['heartbeat.js', 'parts/launcher/heartbeat.js', 'app/parts/launcher/heartbeat.js'].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — heartbeat.js'); process.exit(2); }

const EXPORTS = [];

/* 만들 때 건 것(구독 · 타이머)을 센다 · 타이머 한 바퀴를 돌려 보낸 값을 받는다(여러 바퀴 · 창 숨김은 sim-heartbeat-policy 2절) */
function build(src){
  const subs = [], timers = [], sent = [], timed = [];
  const companion = { onWinShown: (cb) => subs.push(cb), setCharBounds: (v) => sent.push(v) };
  const win = { companion };
  const deps = {
    _charBoundsLatest: () => ({ x: 11, y: 22, r: 33 }), _charBadWhy: () => null, _twMoveSeenAt: () => null,
    otherSeatCircles: () => ['C'], runCost: { timed: (k, fn) => { timed.push(k); return fn; } },
  };
  const api = new Function('window', 'companion', 'TwHeartbeatPolicy', 'setInterval', 'module', src + '\nreturn window.TwHeartbeat;')(
    win, companion, { fullStep: () => true }, (fn, ms) => { timers.push([ms, fn]); return 1; }, undefined);
  const out = api.createHeartbeat(deps);
  if(timers.length === 1) timers[0][1]();
  return { out, subs: subs.length, timers: timers.map(([ms]) => ms), sent, timed };
}

function judgeAll(mod){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let b = null, err = null;
  try{ b = build(mod); }catch(e){ err = e; }
  t(!err && b && b.out && typeof b.out === 'object', '만들 때 던지지 않는다 · window.TwHeartbeat.createHeartbeat 로 만든다' + (err ? ': ' + String(err.message || err).slice(0, 80) : ''));
  t(b && b.subs === 1 && b.timers.length === 1 && b.timers[0] === 100, '만들 때 창 보임 구독 하나 · 100ms 타이머 하나' + (b ? ' — 받은 값: 구독 ' + b.subs + ' · 타이머 ' + b.timers.join(',') : ''));
  t(b && b.out && EXPORTS.every(n => n in b.out) && Object.keys(b.out).length === EXPORTS.length, '내놓는 이름 ' + EXPORTS.length + '개');
  const v = b && b.sent[0];
  t(b && b.sent.length === 1 && v.x === 11 && v.y === 22 && v.r === 33 && v.moveAge === -1, '한 바퀴에 setCharBounds 한 번: 좌표는 읽는 함수(_charBoundsLatest())의 답 · 움직임을 못 봤으면 moveAge -1');
  t(v && Array.isArray(v.others) && v.others[0] === 'C', '  남의 좌석 원은 deps.otherSeatCircles 의 답');
  t(b && b.timed.join() === 'hb', '  시간은 deps.runCost 로 잰다(app.js 와 한 벌)');
  return r;
}

const rows = judgeAll(MOD);
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); if(i === 3) say('── 2. 한 번 보냄'); chk(ok, msg); });
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwHeartbeat = api;', '')],
  ['만들 때 던짐', m => m.replace('function createHeartbeat(deps){', 'function createHeartbeat(deps){ throw new Error("mutation");')],
  ['타이머 주기 바뀜', m => m.replace('}), 100);', '}), 1000);')],
  ['모듈이 상태칩을 직접 부름', m => m.replace('others: _hbFull ? otherSeatCircles()', 'others: _hbFull ? statusChipMod.otherSeatCircles()')],
  ['읽는 함수를 값처럼 씀', m => m.replace('const _b = _charBoundsLatest() ||', 'const _b = _charBoundsLatest ||')],
  ['시간 재기를 따로 만듦', m => m.replace('const runCost = deps.runCost;', 'const runCost = { timed: (k, fn) => fn };')],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD), changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
