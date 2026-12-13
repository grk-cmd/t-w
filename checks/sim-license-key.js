/* ═══ 🔑 sim-license-key.js — 🔑 라이선스 구획 단추 연결 모듈 구조 (2026-10-14 신설 · 앱 FSD 48번 · D8-2 에서 단추 연결만 남김) ═══════════════
   설정 › 라이선스 구획의 단추([확인] · [이 기기에서 해제] · [이 기기 등록] · [다시 시도])를 license-screen.js 동작에 잇는다. 동작 · 번호 판정은 sim-license-screen 이 맡는다.
   여기서는 모듈 모양 · 단추가 맞는 동작을 부르는지를 본다. html 이 app.js 보다 먼저 싣는지 · app.js 가 만드는지는 smoke.js 가 html 차례대로 싣고 app.js 를 돌려 본다.
   ・2-2절: 단추 연결: 가짜 DOM 의 단추를 눌러 부른 동작을 본다
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(없음)
   ・3절: mutation test: 모듈을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] node checks/run.js sim-license-key */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["license-key.js","parts/account/license-key.js","app/parts/account/license-key.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — license-key.js'); process.exit(2); }

const FN_DEPS = [];
const VAL_DEPS = ["licenseScreenMod"];
const GET_DEPS = [];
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
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module', 'MutationObserver', 'ResizeObserver',
    src + '\nreturn window.TwLicenseKey;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, class { observe(){} disconnect(){} }, class { observe(){} disconnect(){} });
  return api.createLicenseKey(deps);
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

/* 단추를 진짜로 눌러 본다 — 가짜 DOM 에 단추 · 입력칸을 두고, 가짜 screen 이 불린 동작을 적는다 */
function press(mod, okOnSubmit){
  const els = {}; const el = (id) => els[id] || (els[id] = { style: {}, value: '', listeners: {}, addEventListener(t, f){ this.listeners[t] = f; }, click(){ return this.onclick && this.onclick(); } });
  const calls = [];
  const screen = { submitKey: async (v) => { calls.push(['submit', v]); return { ok: okOnSubmit }; }, removeThisDevice: () => { calls.push(['removeThis']); }, registerThisDevice: () => { calls.push(['registerThis']); }, open: (o) => { calls.push(['open', o]); } };
  const api = new Function('window', 'document', mod + '\nreturn window.TwLicenseKey;')({}, { getElementById: el });
  api.createLicenseKey({ licenseScreenMod: screen });
  return { els, calls };
}
async function btnRows(mod){
  const a = press(mod, true);
  a.els.licenseKeyInput.value = ' abcd-1234 ';
  await a.els.licenseSubmitBtn.onclick();
  const cleared = a.els.licenseKeyInput.value === '';
  const b = press(mod, false);
  b.els.licenseKeyInput.value = 'WRONG';
  await b.els.licenseSubmitBtn.onclick();
  const kept = b.els.licenseKeyInput.value === 'WRONG';
  const c = press(mod, true);
  c.els.licenseDeactivateBtn.onclick(); c.els.licenseRegisterThisBtn.onclick(); c.els.licenseRetryBtn.onclick();
  const d = press(mod, true);
  d.els.licenseKeyInput.value = 'K';
  d.els.licenseKeyInput.listeners.keydown({ key: 'Enter' }); await Promise.resolve(); await Promise.resolve();
  return [
    [a.calls.length === 1 && a.calls[0][0] === 'submit' && a.calls[0][1] === ' abcd-1234 ', '[확인] → 입력한 글 그대로 screen.submitKey(다듬기 · 대문자 · 빈 칸 판정은 screen 몫)'],
    [cleared && kept, '등록됐을 때만 입력칸을 비운다(실패하면 고쳐 다시 누르게 남김)'],
    [c.calls.map((x) => x[0]).join() === 'removeThis,registerThis,open' && c.calls[2][1] === undefined, '[이 기기에서 해제] · [이 기기 등록] · [다시 시도] → 각각 removeThisDevice · registerThisDevice · open()(다시 시도는 늘 다시 받는다)'],
    [d.calls.length === 1 && d.calls[0][0] === 'submit', '입력칸에서 Enter → [확인] 과 같다'],
  ];
}

(async () => {
const rows = judgeAll(MOD);
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); chk(ok, msg); });
say('── 2-2. 단추 연결');
(await btnRows(MOD)).forEach(([ok, msg]) => chk(ok, msg));
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  /* 같은 deps 줄이 다른 모듈을 만드는 줄에도 있을 수 있다 — 이 모듈을 만드는 줄 안의 마지막 deps 를 지운다 */
  /* deps 가 없는 모듈이면 거꾸로 한 줄을 끼워 넣어 본다(키 수가 어긋나야 잡힌다) */
  ['전역 이름 안 걺', m => m.replace('window.TwLicenseKey = api;', '')],


  ['해제 단추가 다른 동작을 부름', m => m.replace("licenseScreenMod.removeThisDevice()", "licenseScreenMod.registerThisDevice()")],
  ['실패해도 입력칸을 비움', m => m.replace("if(r && r.ok) input.value = '';", "input.value = '';")],
  ['다시 시도가 받기를 건너뛸 수 있게 함', m => m.replace("licenseScreenMod.open()", "licenseScreenMod.open({ ifNeeded: true })")],
  ['Enter 가 확인을 안 누름', m => m.replace("if(e.key==='Enter') licKeyEl('licenseSubmitBtn').click();", "")],
  ['만들 때 던짐', m => m.replace('function createLicenseKey(deps){', 'function createLicenseKey(deps){ throw new Error("mutation");')],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2).concat(m2 !== MOD ? await btnRows(m2) : []); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
})().catch((e) => { say('  ✗ 검사가 던졌다: ' + (e && e.stack || e)); process.exit(1); });
