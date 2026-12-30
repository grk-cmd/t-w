/* sim-seat-pin.js — 🪑 방에서 내 자리 «맨 오른쪽 · 맨 왼쪽 고정» (seat-pin.js)
   실행:  node sim-seat-pin.js   (러너 스테이징 또는 저장소 루트에서)
   ★ 왜 이 검사가 있는가 — 되돌린 #58 의 «맨 오른쪽 고정» 만 다시 넣었다. 고정이 새면 친구 책상을 끌어 내 오른쪽으로 보낼 수 있고,
     반대로 «줄 안에 함께»(기본)까지 고정되면 예전처럼 자리를 못 바꾼다. 혼자일 때는 어느 쪽이든 예전 그대로여야 한다.
   ・1절: 판정 — 저장값 · 고정이 걸리는 조건(방에 다른 사람) · 0번으로 옮기기 · 끌기 자리
   ・2절: 맨 왼쪽 고정(B-1130-4) — 마지막 번호로 옮기기 · 끌기 자리 · 버튼 차례
   ・3절: mutation test — 규칙을 일부러 틀리게 바꾸면 위 판정이 빨강이 되는지
   (2절 배선 글자 찾기는 #1221 에서 걷었다 · 줄 배치에서 고정이 걸리는지는 sim-seat-layout 이 돌려 본다) */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const MOD = read('seat-pin.js');
if (!MOD) { say('  ? 원본 못 찾음 — seat-pin.js'); process.exit(2); }

say('── 1. 판정');
const win = {};
new Function('window', 'module', MOD)(win, undefined);
const P = win.TwSeatPin;
chk(!!P && P.MODE_KEY === 'tw.roomSeatMode', '싣기만 하면 window.TwSeatPin · 저장 키 tw.roomSeatMode(#58 과 같은 키)');
const ls = (v) => ({ getItem: () => v, setItem: (k, x) => { ls.last = [k, x]; } });
chk(P.loadMode(ls(null)) === 'row' && P.loadMode(ls('right')) === 'right' && P.loadMode(ls('???')) === 'row', '기본은 «줄 안에 함께» · 이상한 값도 기본');
chk(P.loadMode({ getItem: () => { throw new Error('x'); } }) === 'row', 'localStorage 가 던져도 기본');
P.saveMode(ls(null), 'right'); chk(ls.last && ls.last[1] === 'right', '저장');
chk(P.label('right') === '맨 오른쪽 고정' && P.label('row') === '줄 안에 함께' && P.label('left') === '맨 왼쪽 고정', '버튼 글');
const me = { isMe: true }, a = { remote: true, n: 'a' }, b = { remote: true, n: 'b' }, ex = { isExtra: true };
chk(!P.pinned('right', [me, ex]) && !P.pinned('row', [a, me]), '★ 혼자(자리 추가만) · «줄 안에 함께» 면 고정 안 걸림 — 예전 그대로');
let seats = [a, me, b];
chk(P.pinFirst(seats, 'right') === true && seats[0] === me && seats[1] === a && seats[2] === b, '★ 고정하면 나를 0번(맨 오른쪽)으로 · 나머지 순서는 그대로');
chk(P.pinFirst(seats, 'right') === false, '  이미 0번이면 그대로(좌석 탭을 다시 그리지 않음)');
seats = [a, me, b];
chk(P.pinFirst(seats, 'row') === false && seats[0] === a, '«줄 안에 함께» 면 옮기지 않음');
seats = [me, a, b];
chk(P.dragIndex(0, a, seats, 'right') === 1, '★ 남의 책상은 0번(내 자리)에 못 들어간다 — 1번으로');
chk(P.dragIndex(2, a, seats, 'right') === 2, '  그 밖의 자리는 그대로');
chk(P.dragIndex(2, me, seats, 'right') === 0, '★ 내 책상은 끌어도 제자리');
chk(P.dragIndex(0, a, seats, 'row') === 0 && P.dragIndex(2, me, seats, 'row') === 2, '«줄 안에 함께» 면 누구든 어디로든(예전 그대로)');


say('── 2. 맨 왼쪽 고정');
/* 판정 묶음 — 3절 mutation 이 같은 묶음을 틀린 모듈에 다시 돌린다. 하나라도 틀리면 false */
function leftCases(P, report){
  const c = (ok, msg) => { if(report) chk(ok, msg); return ok; };
  const me = { isMe: true }, a = { remote: true, n: 'a' }, b = { remote: true, n: 'b' }, ex = { isExtra: true };
  let ok = true;
  ok = c(P.loadMode(ls('left')) === 'left', '저장값 left 를 읽는다') && ok;
  P.saveMode(ls(null), 'left'); ok = c(ls.last && ls.last[1] === 'left', '  left 를 그대로 저장') && ok;
  P.saveMode(ls(null), '???'); ok = c(ls.last && ls.last[1] === 'row', '  이상한 값은 기본으로 저장') && ok;
  ok = c(P.next('row') === 'right' && P.next('right') === 'left' && P.next('left') === 'row' && P.next('???') === 'right', '★ 버튼 차례 — 줄 안 → 맨 오른쪽 → 맨 왼쪽 → 줄 안') && ok;
  ok = c(!P.isPinMode('row') && P.isPinMode('right') && P.isPinMode('left') && !P.isPinMode('???'), '버튼 «켜짐» 색 — 고정 둘 다 켜짐 · 줄 안은 꺼짐') && ok;
  ok = c(P.pinned('left', [a, me]) && !P.pinned('left', [me, ex]) && !P.pinned('left', []), '★ 맨 왼쪽도 방에 다른 사람이 있을 때만 · 혼자 · 빈 줄은 예전 그대로') && ok;
  let ss = [me, a, b];
  ok = c(P.pinFirst(ss, 'left') === true && ss[2] === me && ss[0] === a && ss[1] === b, '★ 맨 왼쪽 고정 — 나를 마지막 번호(맨 왼쪽)로 · 나머지 순서는 그대로') && ok;
  ok = c(P.pinFirst(ss, 'left') === false && ss[2] === me, '  이미 마지막이면 그대로(좌석 탭을 다시 그리지 않음)') && ok;
  ss = [a, me, b];
  ok = c(P.pinFirst(ss, 'left') === true && ss[0] === a && ss[1] === b && ss[2] === me, '  가운데에 있어도 마지막으로') && ok;
  ss = [a, b];
  ok = c(P.pinFirst(ss, 'left') === false && ss[0] === a && ss[1] === b, '  내가 없는 줄(나는 남의 머리 위 등)은 건드리지 않음') && ok;
  ss = [a, b, me];
  ok = c(P.pinFirst(ss, 'right') === true && ss[0] === me, '  왼쪽 → 오른쪽으로 바꾸면 다시 0번으로') && ok;
  ss = [a, b, me];
  ok = c(P.dragIndex(2, a, ss, 'left') === 1, '★ 남의 책상은 마지막 번호(내 자리)에 못 들어간다 — 내 바로 안쪽') && ok;
  ok = c(P.dragIndex(0, b, ss, 'left') === 0 && P.dragIndex(1, a, ss, 'left') === 1, '  그 밖의 자리는 그대로(맨 오른쪽 0번도 갈 수 있음)') && ok;
  ok = c(P.dragIndex(0, me, ss, 'left') === 2, '★ 내 책상은 끌어도 제자리') && ok;
  const two = [a, me];
  ok = c(P.dragIndex(1, a, two, 'left') === 0, '  둘뿐이면 남의 책상은 0번') && ok;
  /* 끌기를 실제처럼(빼고 넣기) 해도 나는 맨 왼쪽에 남는다 */
  const sim = (ss0, seat, idx, mode) => { const s2 = ss0.slice(); const to = P.dragIndex(idx, seat, s2, mode); const cur = s2.indexOf(seat); s2.splice(cur, 1); s2.splice(to, 0, seat); return s2; };
  ok = c(sim([a, b, me], a, 2, 'left')[2] === me && sim([a, b, me], b, 2, 'left')[2] === me && sim([a, b, me], me, 0, 'left')[2] === me, '★ 어느 책상을 어디로 끌어도 나는 마지막 번호에 남는다') && ok;
  ok = c(sim([me, a, b], a, 0, 'right')[0] === me && sim([me, a, b], me, 2, 'right')[0] === me, '  맨 오른쪽 고정도 같다') && ok;
  return ok;
}
leftCases(P, true);

say('── 2-2. 줄을 밀 양(panShift) · 걸린 모드(activeMode)');
function shiftCases(P, report){
  const c = (ok, msg) => { if(report) chk(ok, msg); return ok; };
  const near0 = (a, b) => Math.abs(a - b) < 1e-6;
  const edges = (far, near) => (n, s) => (n === 'far' ? far : near) + s;   // 민 만큼 그대로 옮겨지는 줄
  let ok = true;
  ok = c(P.activeMode('left', [{ remote: true }, { isMe: true }]) === 'left' && P.activeMode('left', [{ isMe: true }]) === 'row' && P.activeMode('row', [{ remote: true }]) === 'row', '걸린 모드 — 혼자 · 줄 안에 함께면 row') && ok;
  ok = c(P.panShift('right', edges(0, 0.9)) === 0 && P.panShift('left', edges(1, 0.1)) === 0, '★ 다 보이면(딱 맞아도) 안 민다') && ok;
  ok = c(near0(P.panShift('right', edges(-0.2, 0.5)), 0.2) && near0(P.panShift('left', edges(1.3, 0.6)), -0.3), '★ 모자란 만큼만 — 오른쪽 고정은 오른쪽(+) · 왼쪽 고정은 왼쪽(−)으로') && ok;
  ok = c(near0(P.panShift('right', edges(-0.5, 0.9)), 0.1) && near0(P.panShift('left', edges(1.5, 0.1)), -0.1), '★ 줄이 화면보다 넓으면 내 쪽 끝이 화면 끝에 닿는 데까지') && ok;
  ok = c(P.panShift('right', edges(-0.5, 1.05)) === 0 && P.panShift('left', edges(1.5, -0.05)) === 0, '  내가 이미 화면 끝에 걸쳐 있으면 더 밀지 않는다') && ok;
  return ok;
}
shiftCases(P, true);

say('── 3. mutation test');
for(const [name, from, to] of [
  ['미는 방향이 한쪽', 'const sign = toRight ? 1 : -1;', 'const sign = 1;'],
  ['내 쪽 끝을 안 봄', 'farOut(sign * n) && nearIn(sign * n)', 'farOut(sign * n)'],
  ['늘 끝까지 밂', "edgeAt('far', s) < 0 :", "edgeAt('far', s) < 2 :"],
  ['혼자여도 걸림', '(pinned(mode, seats) ? mode : ROW)', 'mode'],
]){
  const w = {}, m = MOD.replace(from, to);
  new Function('window', 'module', m)(w, undefined);
  chk(m !== MOD && !shiftCases(w.TwSeatPin, false), '빨강 — ' + name);
}
const MUT = [
  ['pinIndex 가 늘 0번', "(mode === LEFT ? seats.length - 1 : 0)", '0'],
  ['왼쪽 고정에서도 unshift', "if(mode === LEFT) seats.push(me); else seats.unshift(me);", 'seats.unshift(me);'],
  ['끌기 막기가 오른쪽만', "return mode === LEFT ? at - 1 : 1;", 'return 1;'],
  ['pinned 가 RIGHT 만', "(mode === RIGHT || mode === LEFT)", '(mode === RIGHT)'],
  ['loadMode 가 left 를 버림', "const ORDER = [ROW, RIGHT, LEFT];", "const ORDER = [ROW, RIGHT];"],
  ['차례가 오른쪽 ↔ 줄 안만', "ORDER[(ORDER.indexOf(norm(mode)) + 1) % ORDER.length]", "(norm(mode) === RIGHT ? ROW : RIGHT)"],
  ['켜짐 색이 RIGHT 만', "norm(mode) !== ROW;", "norm(mode) === RIGHT;"],
];
for(const [name, from, to] of MUT){
  if(MOD.indexOf(from) < 0){ chk(false, '변이 자리 못 찾음 — ' + name); continue; }
  const w = {};
  new Function('window', 'module', MOD.replace(from, to))(w, undefined);
  chk(!leftCases(w.TwSeatPin, false), '빨강 — ' + name);
}

say('\n' + (fail ? '✗ 통과 ' + pass + ' · 실패 ' + fail : '전부 통과 ✅ ' + pass + ' — 고르면 나는 늘 맨 오른쪽 · 맨 왼쪽, 기본은 예전 그대로'));
process.exit(fail ? 1 : 0);
