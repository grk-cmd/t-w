/* schedule-span.js — 📅 기간 일정(며칠부터 며칠까지) 셈 · 달력 바 나누기 (순수 — DOM · 서버 없음) (검사 sim-schedule-span.js)
   [왜] 달력 그리기 · 일정 더하기 · 목록 글이 같은 날짜 셈과 같은 바 자리를 쓴다 — 한쪽만 고치면 바와 목록이 어긋난다.
   날짜는 'YYYY-MM-DD' 문자열 · 셈은 UTC 기준(이 기기 시간대 · 서머타임에 하루가 밀리지 않게).
   기간 상한(1년)은 서버가 정하고 넘으면 400 으로 거절한다 — 여기서 상한을 박지 않는다.
   내보냄: window.TwScheduleSpan = { MAX_ROWS, addDays, diffDays, isSpan, rangeOf, spanLabel, weekBars, colorOf }
   scheduler.js · app.js 보다 먼저 싣는 classic script. */
(function(){
'use strict';

const MAX_ROWS = 2;      // 한 주 줄에 그리는 바 줄 수 — 넘치면 날짜마다 «+n»(사용자 결정 12-10)
const COLORS = 3;        // 바 색 가짓수(.mh-sbar.c0 ~ c2)
const DAY_MS = 86400000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const utc = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const pad = (n) => String(n).padStart(2, '0');
const ymdOf = (ms) => { const d = new Date(ms); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };

function addDays(s, n){ return ymdOf(utc(s) + n * DAY_MS); }
function diffDays(a, b){ return Math.round((utc(b) - utc(a)) / DAY_MS); }
/* 기간 일정인가 — endDate 가 date 보다 뒤인 날짜일 때만 */
function isSpan(it){ return !!it && typeof it.endDate === 'string' && DATE_RE.test(it.endDate) && it.endDate > it.date; }
/* 고른 두 날(끈 순서 상관없음) → { date, endDate } — 같은 날이면 endDate null(하루 일정) */
function rangeOf(a, b){
  if(!DATE_RE.test(a || '') || !DATE_RE.test(b || '')) return null;
  const lo = a < b ? a : b, hi = a < b ? b : a;
  return { date: lo, endDate: hi > lo ? hi : null };
}
/* 목록 글 — 기간 일정이면 '12/3~12/7 · 3일째'(on 이 그 기간 안일 때), 하루 일정이면 '' */
function spanLabel(it, on){
  if(!isSpan(it)) return '';
  const md = (s) => Number(s.slice(5, 7)) + '/' + Number(s.slice(8, 10));
  const r = md(it.date) + '~' + md(it.endDate);
  return (on >= it.date && on <= it.endDate) ? r + ' · ' + (diffDays(it.date, on) + 1) + '일째' : r;
}
/* 같은 일정은 늘 같은 색 — id 글자로 고른다 */
function colorOf(id){
  let h = 0;
  for(const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % COLORS;
}

/* 한 주 줄의 바 — items: 기간 일정 [{ id, date, endDate, text }] · [from, to]: 그 주에서 그릴 수 있는 첫날 · 끝날(달 밖 칸은 뺀다).
   긴 것 · 먼저 시작한 것부터 위 줄에 넣고, MAX_ROWS 를 넘는 것은 그 날짜마다 «+n» 으로 센다.
   → { bars: [{ id, text, color, row, c0, c1, cutL, cutR }](c0 · c1 은 주 안 0~6칸 · cutL/R 은 앞 · 뒤로 이어짐), more: { 칸: n } } */
function weekBars(items, weekStart, from, to){
  const list = (items || []).filter((it) => isSpan(it) && it.date <= to && it.endDate >= from)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : diffDays(b.date, b.endDate) - diffDays(a.date, a.endDate)) || (a.id < b.id ? -1 : 1));
  const rows = [], bars = [], more = {};
  for(const it of list){
    const a = it.date < from ? from : it.date, b = it.endDate > to ? to : it.endDate;
    let row = rows.findIndex((r) => r.every((o) => o.b < a || o.a > b));
    if(row < 0){ row = rows.length; rows.push([]); }
    rows[row].push({ a, b });
    const c0 = diffDays(weekStart, a), c1 = diffDays(weekStart, b);
    if(row >= MAX_ROWS){ for(let c = c0; c <= c1; c++) more[c] = (more[c] || 0) + 1; continue; }
    bars.push({ id: it.id, text: it.text, color: colorOf(it.id), row, c0, c1, cutL: it.date < a, cutR: it.endDate > b });
  }
  return { bars, more };
}

const api = Object.freeze({ MAX_ROWS, addDays, diffDays, isSpan, rangeOf, spanLabel, weekBars, colorOf });
if(typeof window !== 'undefined') window.TwScheduleSpan = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
