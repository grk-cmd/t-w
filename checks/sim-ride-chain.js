/* ═══ 🗼 sim-ride-chain.js — 탑 바닥 찾기(ride-chain.js) 동작 · 연결 (2026-10-16 신설 · 구역 떼기 C · w1) ═══════════════
   ride-bench.js 의 _rideBottom 을 순수 모듈 ride-chain.js 로 내렸다(글자 그대로) — 좌석 줄 배치가 올라타기 모듈을 부르지 않고 같이 쓰게.
   ・1절: 동작. 안 탄 좌석 · 사슬 · 순환(상한 16) · 빈 값
   ・(2절 · 3절 걷음) 연결 글자 대조와 그 mutation test. html 싣는 순서 · 만드는 차례는 smoke 가 html 차례대로 실어 app.js 를 돌려 본다.
   [실행] node checks/run.js sim-ride-chain */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for(const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/parts/room/' + f, 'app/' + f]) if(fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const MOD = read('ride-chain.js');
if(!MOD){ say('  ? 원본 못 찾음: ride-chain.js'); process.exit(2); }

function load(src){ const win = {}; new Function('window', 'module', src)(win, undefined); return win.TwRideChain.createRideChain({}); }
say('── 1. 동작');
const C = load(MOD);
const a = { n: 'a' }, b = { n: 'b', ridingOn: a }, c = { n: 'c', ridingOn: b };
chk(C._rideBottom(a) === a, '안 탄 좌석은 자기 자신');
chk(C._rideBottom(b) === a && C._rideBottom(c) === a, '1층 · 2층 모두 맨 아래 좌석');
const x = { n: 'x' }, y = { n: 'y', ridingOn: x }; x.ridingOn = y;
let r, threw = null; try{ r = C._rideBottom(x); }catch(e){ threw = e; }
chk(!threw && (r === x || r === y), '순환(x ↔ y)이어도 16번에서 멈춘다(무한 반복 없음)');
const long = [{ n: 0 }]; for(let i = 1; i <= 20; i++) long.push({ n: i, ridingOn: long[i - 1] });
chk(C._rideBottom(long[20]) === long[4], '경계 — 17번 넘게 쌓이면 16번 올라간 자리에서 멈춘다(옮기기 전과 같다)');
chk(C._rideBottom(null) === null && C._rideBottom(undefined) === undefined, '빈 값은 그대로 돌려준다');

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
