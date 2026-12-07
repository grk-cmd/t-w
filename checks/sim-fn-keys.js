/* ═══ ⌨️ sim-fn-keys.js — ⌨️ 함수키 단축키(F1 ~) 모듈 구조 (2026-10-14 신설 · 앱 FSD 43번) ═══════════════
   app.js 의 함수키 단축키 구역 본문 을 parts/launcher/fn-keys.js 로 옮겼다(글자 그대로 · 바뀐 줄 3 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(함수키 단축키 검사들).
   여기서는 모듈 모양을 본다.
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(없음)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · fn-keys.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = read('app.js'), HTML = read('desk-companion-prototype.html');
if(!SRC || !HTML){ say('  ? 원본 못 찾음 — app.js · desk-companion-prototype.html'); process.exit(2); }
const MOD = ["fn-keys.js","parts/launcher/fn-keys.js","app/parts/launcher/fn-keys.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — fn-keys.js'); process.exit(2); }
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1 ');

const FN_DEPS = [];
const VAL_DEPS = ["iDeskMod","rideBenchMod"];
const GET_DEPS = ["chatUiMod"];
const SET_DEPS = [];
const EXPORTS = [];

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
    src + '\nreturn window.TwFnKeys;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  return api.createFnKeys(deps);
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

/* ⌨️ 키를 실제로 눌러 본다 — T 는 아무 일도 안 하고(#540 P2 뒤 · 도감은 F2 꾸미기 창의 탭), F2 · I 는 그대로 */
function behave(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const clicked = [], on = {};
  const el = (id) => ({ id, click: () => clicked.push(id), classList: { contains: () => false }, addEventListener(){} });
  const document = { readyState: 'complete', body: { classList: { contains: () => false } }, activeElement: null,
    getElementById: (id) => /^(launcher|creatorOverlay|myHomeOverlay)$/.test(id) ? null : el(id),
    querySelector: () => null, querySelectorAll: () => [], addEventListener: (k, fn) => { (on[k] = on[k] || []).push(fn); } };
  const hotkeyLetter = (e) => String(e.key || '').toLowerCase();
  try{
    new Function('window', 'document', 'navigator', 'hotkeyLetter', 'module', src + '\nreturn window.TwFnKeys;')
      ({}, document, { platform: 'Win32', userAgent: '' }, hotkeyLetter, undefined)
      .createFnKeys({ chatUiMod: () => ({}), iDeskMod: { IDESK_ENABLED: false }, rideBenchMod: {} });
  }catch(e){ t(false, '가짜 DOM 위에서 만들기 — ' + String(e.message || e).slice(0, 80)); return r; }
  const press = (key) => { let prevented = false; (on.keydown || []).forEach(fn => fn({ key, repeat: false, preventDefault: () => { prevented = true; } })); return prevented; };
  clicked.length = 0;
  t(!press('t') && !press('T') && !clicked.length, '★ T(t · T) — 아무 창도 안 열고 키를 막지도 않는다(도감은 F2 꾸미기 창의 탭)');
  t(press('F2') && clicked.join() === 'myWardrobeBtn', 'F2 — 꾸미기 창 버튼');
  t(press('i'), 'I — 그대로 받는다(상호작용 책상 · 이번 판은 꺼짐)');
  return r;
}

const rows = judgeAll(MOD, SRC, HTML);
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); chk(ok, msg); });
say('── 2-2. 키 눌러 보기');
behave(MOD).forEach(([ok, msg]) => chk(ok, msg));
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwFnKeys = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createFnKeys(deps){', 'function createFnKeys(deps){ throw new Error("mutation");'), null, null],
];
const behaveBreaks = [
  ['T 가 되살아남', m => m.replace("if(!isFKey && letter!=='i') return;", "if(!isFKey && letter!=='i' && letter!=='t') return;")],
];
for(const [name, fm] of behaveBreaks){
  const m2 = fm(MOD);
  chk(m2 !== MOD && behave(m2).some(([ok]) => !ok), '동작 mutation — ' + name + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
}
for(const [name, fm, fa, fh] of breaks){
  const m2 = fm ? fm(MOD) : MOD, a2 = fa ? fa(SRC) : SRC, h2 = fh ? fh(HTML) : HTML;
  const changed = m2 !== MOD || a2 !== SRC || h2 !== HTML;
  let rows2; try{ rows2 = judgeAll(m2, a2, h2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
