/* ═══ 🏅 sim-lv-tier.js — 🏅 레벨 티어 모듈 구조 (2026-10-14 신설 · 앱 FSD 48번) ═══════════════
   app.js 의 레벨 티어 구역 본문 을 parts/focus/lv-tier.js 로 옮겼다(글자 그대로 · 바뀐 줄 0 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(레벨 티어 검사들).
   여기서는 모듈 모양을 본다. html 이 app.js 보다 먼저 싣는지 · app.js 가 만드는지는 smoke.js 가 html 차례대로 싣고 app.js 를 돌려 본다.
   ・1절: 만들 때: 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · window.TwLvTier 로 내놓는다 · 내놓는 이름(_starPaint · npStarFill · lvBadgeClass · lvBarClass · lvStarBadgeClass · lvStarBarClass)
   ・2절: mutation test: 모듈을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] node checks/run.js sim-lv-tier */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["lv-tier.js","parts/focus/lv-tier.js","app/parts/focus/lv-tier.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — lv-tier.js'); process.exit(2); }

const FN_DEPS = [];
const VAL_DEPS = [];
const GET_DEPS = [];
const SET_DEPS = [];
const EXPORTS = ["lvBadgeParts","fillLvBadge","friendLvBadgeEl","lvTierNum","_starPaint","npStarFill","lvBadgeClass","lvBarClass","lvStarBadgeClass","lvStarBarClass"];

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
    src + '\nreturn window.TwLvTier;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, class { observe(){} disconnect(){} }, class { observe(){} disconnect(){} });
  return api.createLvTier(deps);
}

function judgeAll(mod){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let out = null, err = null;
  try{ out = build(mod); }catch(e){ err = e; }
  t(!err && out && typeof out === 'object', '만들 때 던지지 않는다 · window.TwLvTier.createLvTier 로 만든다' + (err ? ': ' + String(err.message || err).slice(0, 80) : ''));
  t(out && EXPORTS.every(n => n in out) && Object.keys(out).length === EXPORTS.length, '내놓는 이름 ' + EXPORTS.length + '개' + (EXPORTS.length ? ' — ' + EXPORTS.join(' · ') : ''));
  return r;
}

/* 배지 — 입력 → 출력. 회차 · 별 글자는 focus-level.js 가 주는 값이라 가짜로 넘긴다 */
function judgeBadge(mod){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const mk = (tag) => ({ tag, className: '', kids: [], own: '', vars: {},
    style: { setProperty(k, v){ this[k] = v; }, removeProperty(k){ delete this[k]; } },
    get textContent(){ return this.own + this.kids.map(k => k.textContent).join(''); }, set textContent(v){ this.own = String(v); this.kids = []; },
    appendChild(c){ this.kids.push(c); return c; } });
  const doc = { createElement: mk, createTextNode: (s) => { const n = mk('#text'); n.textContent = s; return n; } };
  const win = {};
  new Function('window', 'document', 'module', mod)(win, doc, undefined);
  const M = win.TwLvTier.createLvTier({ lvStarStr: (n) => '☆'.repeat(n), starFromRemote: (f) => (f.cyc >= 1 ? { cyc: f.cyc, lv: f.clv, color: '#abc' } : null) });
  t([null, undefined, 0, -1, 'x'].every(v => M.lvBadgeParts(v, null) === null && M.friendLvBadgeEl({ level: v }) === null), '모르는 레벨(없음 · 0 · 음수 · 글자)은 배지 없음');
  const one = M.friendLvBadgeEl({ level: 1 }), top = M.friendLvBadgeEl({ level: 999 });
  t(one.textContent === 'Lv1' && one.className === 'mh-flv t1' && top.textContent === 'Lv999' && /^mh-flv t12\b/.test(top.className), '레벨 1 · 999 — Lv + 숫자 · 티어 클래스');
  const star = M.friendLvBadgeEl({ level: 999, cyc: 1, clv: 5 });
  t(star.textContent === '☆5' && star.className === 'mh-flv lv-star lvx' && star.kids[0].className === 'pre' && star.style['--pre-c'] === '#abc', '회차 — 별 + 이번 바퀴 레벨 · 고른 색(누적 999 아님)');
  const noLv = M.friendLvBadgeEl({ level: null, cyc: 2, clv: 1 });
  t(noLv && noLv.textContent === '☆☆1', '누적 레벨이 없어도 회차를 알면 그린다');
  M.fillLvBadge(star, 7, null);
  t(star.textContent === 'Lv7' && !('--pre-c' in star.style), '같은 요소를 다시 채우면 별 · 색이 남지 않는다');
  M.fillLvBadge(star, null, null);
  t(star.textContent === '' && star.className === '', '모르는 레벨로 다시 채우면 비운다');
  return r;
}

const rows = judgeAll(MOD).concat(judgeBadge(MOD));
say('── 1. 만들 때');
rows.forEach(([ok, msg]) => chk(ok, msg));
say('── 2. mutation test: 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwLvTier = api;', '')],
  ['내놓는 이름이 늘어남', m => m.replace(/return \{(?=\s+lvBadgeParts)/, 'return { _mutated: 1,')],
  ['회차에 누적 레벨을 적음', m => m.replace('num: star.lv,', 'num: lv,')],
  ['모르는 레벨을 1 로', m => m.replace('if(!(n >= 1)) return null;\n  return { cls', 'if(!(n >= 1)) return { cls: "mh-flv", preCls: "lvp", pre: "Lv", num: 1, color: null };\n  return { cls')],
  ['별 색을 안 걷음', m => m.replace("else el.style.removeProperty('--pre-c');", '')],
  ['만들 때 던짐', m => m.replace('function createLvTier(deps){', 'function createLvTier(deps){ throw new Error("mutation");')],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD), changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2).concat(judgeBadge(m2)); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
