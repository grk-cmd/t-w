/* ═══ 🔑 sim-license-ui.js — 🔑 라이선스 등록 화면 모듈 구조 (2026-10-14 신설 · 앱 FSD 48번) ═══════════════
   app.js 의 라이선스 등록 화면 구역 본문 을 parts/account/license-ui.js 로 옮겼다(D8-2 에서 기기 목록 화면으로 다시 씀 — 그리는 동작 판정은 sim-license-screen).
   여기서는 모듈 모양을 본다. html 이 app.js 보다 먼저 싣는지 · app.js 가 만드는지는 smoke.js 가 html 차례대로 싣고 app.js 를 돌려 본다.
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(refreshLicenseUI · openLicenseUI)
   ・3절: mutation test: 모듈을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] node checks/run.js sim-license-ui */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["license-ui.js","parts/account/license-ui.js","app/parts/account/license-ui.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — license-ui.js'); process.exit(2); }

const FN_DEPS = [];
const VAL_DEPS = ["licenseScreenMod"];
const GET_DEPS = ["isPremium","premiumKnown"];
const SET_DEPS = [];
const EXPORTS = ["LIC_LABEL","paintLicenseLabel","refreshLicenseUI","openLicenseUI"];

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
    src + '\nreturn window.TwLicenseUi;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, class { observe(){} disconnect(){} }, class { observe(){} disconnect(){} });
  return api.createLicenseUi(deps);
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
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  /* 같은 deps 줄이 다른 모듈을 만드는 줄에도 있을 수 있다 — 이 모듈을 만드는 줄 안의 마지막 deps 를 지운다 */
  /* deps 가 없는 모듈이면 거꾸로 한 줄을 끼워 넣어 본다(키 수가 어긋나야 잡힌다) */
  ['전역 이름 안 걺', m => m.replace('window.TwLicenseUi = api;', '')],
  /* «옛 전역 이름» 이음 줄이 아닌 자리에서 하나를 옛 이름으로 되돌린다(이음 줄은 판정에서 빠진다) */
  ['만들 때 던짐', m => m.replace('function createLicenseUi(deps){', 'function createLicenseUi(deps){ throw new Error("mutation");')],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say('── 4. 런처 [라이선스] 단추 글 — 프리미엄을 모르면 «확인 중»(«🔑 라이선스 등록» 으로 짐작하지 않는다 · CLAUDE.md «모르는 값»)');
/* 진짜 deps(읽는 함수 둘)로 만들어 단추 글만 본다 — lcLicenseLbl 하나만 있는 가짜 문서 */
function labelOf(src, known, prem){
  const lbl = { textContent: '' };
  const doc = { getElementById: (id) => (id === 'lcLicenseLbl' ? lbl : null) };
  const api = new Function('window', 'document', 'module', src + '\nreturn window.TwLicenseUi;')({}, doc, undefined);
  const ui = api.createLicenseUi({ isPremium: () => prem, premiumKnown: () => known, licenseScreenMod: { view: () => ({ mode: 'idle', devices: [] }), open: () => Promise.resolve(), onChange(){} } });
  ui.paintLicenseLabel();
  return lbl.textContent;
}
function judgeLabel(src){
  try{
    return labelOf(src, false, false) === '🔑 라이선스 확인 중…' && labelOf(src, true, true) === '🔓 라이선스 등록됨' && labelOf(src, true, false) === '🔑 라이선스 등록';
  }catch(_){ return false; }
}
chk(judgeLabel(MOD), '확인 전 «🔑 라이선스 확인 중…» · 프리미엄 «🔓 라이선스 등록됨» · 아님 «🔑 라이선스 등록»');
{
  const LB = [
    ["return !premiumKnown() ? LIC_LABEL.unknown : (isPremium() ? LIC_LABEL.on : LIC_LABEL.off);", "return isPremium() ? LIC_LABEL.on : LIC_LABEL.off;", '★ 모르는 프리미엄을 «등록» 으로(옛 모양)'],
    ["unknown: '🔑 라이선스 확인 중…'", "unknown: '🔑 라이선스 등록'", '모름 글이 «등록» 과 같음'],
  ];
  const missed = LB.filter(([f, t]) => MOD.indexOf(f) < 0 || judgeLabel(MOD.split(f).join(t))).map(([, , w]) => w);
  chk(!missed.length, 'mutation test ' + LB.length + '가지를 다 잡는다' + (missed.length ? ' — 못 잡음: ' + missed.join(' · ') : ''));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
