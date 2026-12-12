/* sim-schedule-span.js — 📅 기간 일정 셈 · 달력 바 나누기(schedule-span.js)
   실행:  node sim-schedule-span.js   (러너 스테이징 또는 저장소 루트에서)
   ★ 왜 이 검사가 있는가 — 달력 바 · 일정 더하기 · 목록 글이 같은 셈을 쓴다. 한 주 줄에 바는 두 줄까지 · 넘치면 날짜마다 «+n». 서버 일정 읽기(schedule-api)와 스케줄러가 «걸친 날» · 날마다 얹는 칸 모양도 여기서 같이 쓴다.
   ・1절: 순수 함수 입력 → 출력 · 경계값(달 · 해 넘김 · 윤년 · 같은 날 · 거꾸로 · 빈 값)
   ・2절: mutation test */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, 'checks/' + f, path.basename(f)]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const MOD = read('myhome/schedule-span.js');
if (!MOD) { say('  ? 원본 못 찾음: schedule-span.js'); process.exit(2); }
const J = JSON.stringify;
const load = (src) => { const win = {}; new Function('window', 'module', src)(win, undefined); return win; };
const S_ = (id, date, endDate, text) => ({ id, date, endDate, text: text || id });

function judge(mod){
  const r = {};
  try {
    const win = load(mod), S = win.TwScheduleSpan;
    r.only = Object.keys(win).join() === 'TwScheduleSpan' && Object.isFrozen(S) && S.MAX_ROWS === 2;
    r.add = S.addDays('2026-12-30', 3) === '2027-01-02' && S.addDays('2028-02-28', 1) === '2028-02-29' && S.addDays('2026-03-01', -1) === '2026-02-28' && S.addDays('2026-11-01', 0) === '2026-11-01';
    r.diff = S.diffDays('2026-12-30', '2027-01-02') === 3 && S.diffDays('2026-11-05', '2026-11-01') === -4 && S.diffDays('2026-03-28', '2026-03-30') === 2;
    r.isSpan = S.isSpan(S_('a', '2026-11-01', '2026-11-02')) && !S.isSpan(S_('a', '2026-11-01', '2026-11-01')) && !S.isSpan(S_('a', '2026-11-01', null))
      && !S.isSpan(S_('a', '2026-11-05', '2026-11-01')) && !S.isSpan(S_('a', '2026-11-01', '11/2')) && !S.isSpan(null);
    r.range = J(S.rangeOf('2026-11-09', '2026-11-05')) === J({ date: '2026-11-05', endDate: '2026-11-09' })
      && J(S.rangeOf('2026-11-05', '2026-11-05')) === J({ date: '2026-11-05', endDate: null }) && S.rangeOf('', '2026-11-05') === null && S.rangeOf('2026-11-05', undefined) === null;
    r.isDate = S.isDate('2026-11-01') && !S.isDate('2026-11-1') && !S.isDate('') && !S.isDate(null) && !S.isDate(20261101);
    const one = S_('o', '2026-11-03', null), sp = S_('s', '2026-10-30', '2026-11-02'), lp = S_('l', '2024-02-27', '2024-03-02'), yr = S_('y', '2026-12-30', '2027-01-02');
    r.days = J(S.daysIn(one, '2026-11')) === J(['03']) && J(S.daysIn(one, '2026-12')) === '[]'
      && J(S.daysIn(sp, '2026-10')) === J(['30', '31']) && J(S.daysIn(sp, '2026-11')) === J(['01', '02']) && J(S.daysIn(sp, '2026-09')) === '[]'
      && J(S.daysIn(lp, '2024-02')) === J(['27', '28', '29']) && J(S.daysIn(yr, '2027-01')) === J(['01', '02'])
      && J(S.daysIn(S_('w', '2026-11-05', '2026-11-01'), '2026-11')) === J(['05']) && S.daysIn(S_('m', '2026-10-01', '2026-12-31'), '2026-11').length === 30;
    r.entry = J(S.dayEntry({ id: 'x', text: 't', public: true, ts: 5, version: 2, date: '2026-11-01', endDate: '2026-11-03' })) === J({ text: 't', public: true, ts: 5, version: 2, date: '2026-11-01', endDate: '2026-11-03' })
      && S.dayEntry({ text: 't', date: '2026-11-01', endDate: '2026-11-01' }).endDate === null && S.dayEntry({ text: 't', date: '2026-11-01' }).endDate === null;
    const it = S_('a', '2026-11-30', '2026-12-03');
    r.label = S.spanLabel(it, '2026-12-01') === '11/30~12/3 · 2일째' && S.spanLabel(it, '2026-11-30') === '11/30~12/3 · 1일째' && S.spanLabel(it, '2026-12-05') === '11/30~12/3'
      && S.spanLabel(S_('b', '2026-11-30', null), '2026-11-30') === '';
    r.color = S.colorOf('abc') === S.colorOf('abc') && [0, 1, 2].includes(S.colorOf('x')) && new Set(['a', 'b', 'c', 'd', 'e', 'f'].map(S.colorOf)).size > 1;
    /* 2026-11-29(일) ~ 12-05(토) 주 — 11월 달력이면 그릴 수 있는 날은 11-29 · 11-30 */
    const items = [S_('long', '2026-11-20', '2026-12-10'), S_('mid', '2026-11-30', '2026-12-02'), S_('one', '2026-12-01', null), S_('back', '2026-11-02', '2026-11-05')];
    const nov = S.weekBars(items, '2026-11-29', '2026-11-29', '2026-11-30');
    r.clip = J(nov.bars.map(b => [b.id, b.row, b.c0, b.c1, b.cutL, b.cutR])) === J([['long', 0, 0, 1, true, true], ['mid', 1, 1, 1, false, true]]) && J(nov.more) === '{}';
    const dec = S.weekBars(items, '2026-11-29', '2026-12-01', '2026-12-05');
    r.dec = J(dec.bars.map(b => [b.id, b.c0, b.c1, b.cutL])) === J([['long', 2, 6, true], ['mid', 2, 3, true]]);
    /* 세 줄째부터는 «+n» — 날짜마다 몇 개가 가려졌나 */
    const many = [S_('a', '2026-11-02', '2026-11-08'), S_('b', '2026-11-03', '2026-11-05'), S_('c', '2026-11-04', '2026-11-06'), S_('d', '2026-11-04', '2026-11-04')];
    const w = S.weekBars(many, '2026-11-01', '2026-11-01', '2026-11-07');
    r.rows = J(w.bars.map(b => [b.id, b.row])) === J([['a', 0], ['b', 1]]) && J(w.more) === J({ 3: 1, 4: 1, 5: 1 });
    /* 빈 줄 채우기 — 앞 바가 끝난 뒤 시작하는 것은 같은 줄에 */
    const pack = S.weekBars([S_('x', '2026-11-01', '2026-11-02'), S_('y', '2026-11-04', '2026-11-06'), S_('z', '2026-11-01', '2026-11-05')], '2026-11-01', '2026-11-01', '2026-11-07');
    r.pack = J(pack.bars.map(b => [b.id, b.row])) === J([['z', 0], ['x', 1], ['y', 1]]);
    r.empty = J(S.weekBars([], '2026-11-01', '2026-11-01', '2026-11-07')) === J({ bars: [], more: {} }) && J(S.weekBars(null, '2026-11-01', '2026-11-01', '2026-11-07').bars) === '[]';
    const src = [S_('q', '2026-11-02', '2026-11-03')], srcJ = J(src);
    S.weekBars(src, '2026-11-01', '2026-11-01', '2026-11-07');
    r.pure = J(src) === srcJ;
  } catch (e) { r.err = e.message; }
  return r;
}

say('── 1. 날짜 셈 · 바 나누기');
const R = judge(MOD);
if (R.err) chk(false, '불러오다 멈춤 — ' + R.err);
chk(R.only, 'window 에 TwScheduleSpan 하나 · 얼린 표 · 바 두 줄');
chk(R.add, 'addDays — 해 · 달 넘김 · 윤년 · 0일');
chk(R.diff, 'diffDays — 해 넘김 · 거꾸로는 음수 · 서머타임 무관(UTC)');
chk(R.isSpan, 'isSpan — 끝이 시작보다 뒤인 날짜일 때만(같은 날 · null · 거꾸로 · 모양 틀림은 하루 일정)');
chk(R.isDate, 'isDate — YYYY-MM-DD 문자열만');
chk(R.days, '★ daysIn — 하루 일정은 그날 · 기간 일정은 그 달에 걸친 날 전부(앞 달 · 다음 달 · 해 넘김 · 윤년 · 거꾸로는 하루)');
chk(R.entry, 'dayEntry — 날마다 얹는 칸 모양 · 하루 일정은 endDate null');
chk(R.range, 'rangeOf — 끈 방향 상관없이 앞이 시작 · 같은 날은 하루 · 빈 값은 null');
chk(R.label, 'spanLabel — «11/30~12/3 · 2일째» · 기간 밖이면 날짜만 · 하루 일정은 빈 글');
chk(R.color, 'colorOf — 같은 일정은 늘 같은 색 · 세 가지');
chk(R.clip, '★ 달 밖 칸은 그리지 않는다 — 앞 · 뒤로 이어짐 표시(cutL · cutR) · 긴 것이 위 줄');
chk(R.dec, '  다음 달 첫 주 — 앞 달에서 이어진 바는 1일 칸부터');
chk(R.rows, '★ 세 줄째부터는 그리지 않고 날짜마다 «+n»');
chk(R.pack, '  겹치지 않으면 같은 줄을 다시 쓴다(긴 것 먼저)');
chk(R.empty, '빈 목록 · null — 바 없음(멈추지 않음)');
chk(R.pure, '받은 값을 고치지 않는다');

say('── 2. mutation test');
const BREAKS = [
  ["const MAX_ROWS = 2;", "const MAX_ROWS = 3;", '바를 세 줄까지', 'rows'],
  ["if(row >= MAX_ROWS){", "if(false){", '넘친 바도 그림(+n 없음)', 'rows'],
  ["const a = it.date < from ? from : it.date, b = it.endDate > to ? to : it.endDate;", "const a = it.date, b = it.endDate;", '달 밖 칸까지 바를 그림', 'clip'],
  ["let row = rows.findIndex((r) => r.every((o) => o.b < a || o.a > b));", "let row = -1;", '빈 줄을 다시 안 씀', 'pack'],
  ["diffDays(b.date, b.endDate) - diffDays(a.date, a.endDate)", "0", '긴 것을 먼저 안 둠', 'pack'],
  ["&& it.endDate > it.date;", ";", '같은 날도 기간 일정으로', 'isSpan'],
  ["(diffDays(it.date, on) + 1) + '일째'", "diffDays(it.date, on) + '일째'", '첫날을 0일째로', 'label'],
  ["const lo = a < b ? a : b, hi = a < b ? b : a;", "const lo = a, hi = b;", '거꾸로 끈 기간을 그대로', 'range'],
  ["if(it.date.slice(0, 7) > ym || end.slice(0, 7) < ym) return [];", "", '다른 달 줄을 안 버림', 'days'],
  ["const d1 = end.slice(0, 7) > ym ? last : Number(end.slice(8, 10));", "const d1 = d0;", '기간 일정을 시작일 하루에만', 'days'],
  ["const d0 = it.date.slice(0, 7) < ym ? 1 : Number(it.date.slice(8, 10));", "if(it.date.slice(0, 7) < ym) return [];\n  const d0 = Number(it.date.slice(8, 10));", '앞 달에서 시작한 기간 일정을 버림', 'days'],
  ["const end = isSpan(it) ? it.endDate : it.date;", "const end = it.endDate || it.date;", '거꾸로 된 끝날까지 셈', 'days'],
  ["endDate: isSpan(it) ? it.endDate : null };", "endDate: it.endDate };", '하루 일정 칸에 endDate 를 남김', 'entry'],
  ["function isDate(s){ return typeof s === 'string' && DATE_RE.test(s); }", "function isDate(s){ return typeof s === 'string'; }", '날짜 모양을 안 봄', 'isDate'],
  ["return Date.UTC(y, m - 1, d); };", "return Date.UTC(y, m, d); };", '달을 한 칸 밀어 셈(달 길이가 틀림)', 'add'],
];
const missed = [];
for (const [from, to, what, key] of BREAKS) {
  if (MOD.indexOf(from) < 0) { chk(false, '깨 볼 글을 못 찾음 — ' + what); continue; }
  const r = judge(MOD.split(from).join(to));
  if (!(!!r.err || r[key] === false)) missed.push(what);
}
chk(!missed.length, 'mutation test ' + BREAKS.length + '가지를 다 잡는다' + (missed.length ? ' — 못 잡음: ' + missed.join(' · ') : ''));

say('\n통과 ' + pass + ' · 실패 ' + fail);
process.exit(fail ? 1 : 0);
