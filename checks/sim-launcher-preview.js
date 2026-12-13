/* ═══ 🖼️ sim-launcher-preview.js — 🖼️ 런처 미리보기 · 슬롯 섬네일 모듈 (2026-10-16 신설 · C 구역 떼기 · w3) ═══════════════
   app.js 의 런처 미리보기 · 슬롯 섬네일 구역 본문 을 parts/launcher/launcher-preview.js 로 옮겼다(글자 그대로 · 바뀐 줄 3 — 읽는 · 쓰는 함수로 바꾼 자리).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(ensureLauncherPreview · lHolder · lRenderer · launcherLoop · setLauncherChar · sizeLauncherPreview)
   ・3절: mutation test: 모듈을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   ・4절: 런처 부하 — 미리보기는 화질 줄의 launcher 까지만 그린다(120Hz 에서 1초 30장 · «최저» 15장) · 깜빡임은 좌석과 같은 시간표(blink-timing.js · 실제 시각 · 주사율과 무관) · 후원 반짝임은 steps(초당 20번 칠하기)
   [실행] node checks/run.js sim-launcher-preview */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const HTML = read('desk-companion-prototype.html');
const FB_SRC = ["frame-budget.js","parts/shared/frame-budget.js","app/parts/shared/frame-budget.js"].map(read).find(Boolean);
const BT_SRC = ["blink-timing.js","parts/shared/blink-timing.js","app/parts/shared/blink-timing.js"].map(read).find(Boolean);
if(!HTML){ say('  ? 원본 못 찾음: desk-companion-prototype.html'); process.exit(2); }
const MOD = ["launcher-preview.js","parts/launcher/launcher-preview.js","app/parts/launcher/launcher-preview.js"].map(read).find(Boolean);
const GATE_SRC = ["idle-gate.js","parts/shared/idle-gate.js","app/parts/shared/idle-gate.js"].map(read).find(Boolean);
if(!MOD || !FB_SRC || !BT_SRC || !GATE_SRC){ say('  ? 원본 못 찾음 — launcher-preview.js · frame-budget.js · blink-timing.js · idle-gate.js'); process.exit(2); }
/* E-CHAR-30 자산마다 한 번 — 진짜 shared/fail-once.js(app.js 가 만드는 인스턴스와 같은 모양) */
const FO_SRC = ["fail-once.js","parts/shared/fail-once.js","app/parts/shared/fail-once.js"].map(read).find(Boolean);
if(!FO_SRC){ say('  ? 원본 못 찾음 — fail-once.js'); process.exit(2); }
const mkFailOnce = (notify) => { const w = {}; new Function('window', 'module', FO_SRC)(w, undefined); return w.TwFailOnce.createFailOnce({ code: 'E-CHAR-30', notify }); };
/* 😴 shared/idle-gate.js 진짜 파일 — MO 는 부르는 쪽 가짜(없으면 아무것도 안 하는 것) */
const loadGate = (MO) => { const w = { MutationObserver: MO || class { observe(){} disconnect(){} } }; new Function('window', 'module', GATE_SRC)(w, undefined); return w.TwIdleGate; };

const FN_DEPS = ["_quickHash","_setDeskMatColor","allDeskItems","applyDeskColorToCustom","applyDeskItemsTo","applyEquippedPartsToSeat","applyStaticHandRest","b64ToBuf","buildDesk","clampCharY","clearHolderDeskItems","defToBase","equipDeskItem","extractBonesInto","getCommissionScene","measureBodyBox","registerCustomItem","renderLauncher","setDeskPos","setDeskScale","setFaceMap","swapDeskVisual","addRunLights"];
const VAL_DEPS = ["glbFailOnce","CHAR_Z","FrameBudget","blinkTiming","RIG_TURN","commSceneCache","scene","slots"];
const GET_DEPS = ["assetCodeMod","customItems","slotSaveMod","renderQuality"];
const SET_DEPS = [];
const EXPORTS = ["ensureLauncherPreview","lHolder","lRenderer","launcherLoop","setLauncherChar","sizeLauncherPreview","startLauncherLoop"];

/* 아무 이름 · 아무 부름이나 받아 주는 가짜 — 만들 때 하는 일(버튼 연결 · 저장값 읽기)이 던지지 않는지만 본다. */
function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? (() => P) : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true });
  return P;
}
/* over: deps 덮어쓰기 · env: 전역 덮어쓰기(document · window · THREE …) */
function build(src, over, env){
  const any = anything();
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  SET_DEPS.forEach(n => { deps['set' + n.replace(/^_+/, '').replace(/^./, c => c.toUpperCase())] = () => {}; });
  Object.assign(deps, over || {});
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const E = Object.assign({ window: win, document: any, localStorage: ls, navigator: any, firebaseAPI: any, companion: any, setTimeout: () => 0, setInterval: () => 0, clearTimeout: () => {}, clearInterval: () => {},
    requestAnimationFrame: () => 0, THREE: any, TwGlContext: { make: () => any }, addEventListener: () => {}, removeEventListener: () => {}, module: undefined, MutationObserver: class { observe(){} disconnect(){} }, ResizeObserver: class { observe(){} disconnect(){} },
    performance: { now: () => 0 }, console: { log(){}, warn(){}, error(){} }, Image: any, confirm: () => true, devicePixelRatio: 1, TwIdleGate: loadGate() }, env || {});
  const keys = Object.keys(E);
  const api = new Function(...keys, src + '\nreturn window.TwLauncherPreview;')(...keys.map(k => E[k]));
  return api.createLauncherPreview(deps);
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
  ['전역 이름 안 걺', m => m.replace('window.TwLauncherPreview = api;', '')],
  ['만들 때 던짐', m => m.replace('function createLauncherPreview(deps){', 'function createLauncherPreview(deps){ throw new Error("mutation");')],
];
for(const [nm, fm, fa, fh] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), nm + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}

say('── 4. 런처 부하 — 프레임 상한 · 깜빡임 시간 · 후원 반짝임');
function judgeLoad(mod, fbSrc, html){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const fbWin = {}; new Function('window', 'module', fbSrc)(fbWin, undefined);
  const FB = fbWin.FrameBudget;
  const btWin = {}; new Function('window', 'module', BT_SRC)(btWin, undefined);
  const BT = btWin.TwBlinkTiming;
  /* 같은 seed 면 같은 난수 — 앱의 Math.random 자리에 꽂는다 */
  const seeded = (seed) => { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; };
  /* 미리보기 하나를 가짜로 띄운다 — render 횟수 · 얼굴 바꾸기 · 시간표 부름을 센다 */
  function rig(seed, quality){
    const st = { renders: 0, faces: [], made: 0, scheduled: 0, vis: true };
    const any = anything();
    const THREE3 = new Proxy({}, { get: (o, k) => k === 'WebGLRenderer' ? function(){ return new Proxy({ render(){ st.renders++; } }, { get: (x, kk) => kk in x ? x[kk] : any }); } : any });
    const launcherEl = { classList: { contains: (c) => c === 'on' && st.vis } };
    const doc = new Proxy({}, { get: (o, k) => k === 'getElementById' ? ((id) => id === 'launcher' ? launcherEl : any) : any });
    const rand = seeded(seed);
    const bt = { SHUT_AT: BT.SHUT_AT, createBlink: (now) => { st.made++; return BT.createBlink(now, rand); }, scheduleBlinks: (bl, now) => { st.scheduled++; return BT.scheduleBlinks(bl, now, rand); }, eyeClose: (bl, now) => BT.eyeClose(bl, now) };
    const base = { group: any, faceMat: { id: 'face' }, fT: 'OPEN', bT: 'SHUT' };
    const api = build(mod, { FrameBudget: FB, renderQuality: () => quality, blinkTiming: bt, defToBase: () => base, setFaceMap: (m, tex) => st.faces.push(tex) }, { THREE: THREE3, TwGlContext: { make: (cv, o) => new THREE3.WebGLRenderer(o) }, document: doc, performance: { now: () => 0 } });
    api.ensureLauncherPreview(); api.setLauncherChar({});
    st.renders = 0;
    return { st, api };
  }
  let g = null;
  try{ g = rig(5); }catch(e){ t(false, '가짜 미리보기 만들기 — ' + String(e.message || e).slice(0, 80)); return r; }
  for(let i = 1; i <= 120; i++) g.api.launcherLoop(i * 1000 / 120);
  t(FB.FPS_LAUNCHER > 0 && Math.abs(g.st.renders - FB.FPS_LAUNCHER) <= 1, '120Hz 로 1초 — 미리보기를 ' + g.st.renders + '번 그린다(상한 ' + FB.FPS_LAUNCHER + ' · 주사율만큼 그리지 않는다)');
  {
    const lo = rig(5, 'lowest'); for(let i = 1; i <= 120; i++) lo.api.launcherLoop(i * 1000 / 120);
    const want = FB.fpsFor('lowest').launcher;
    t(want > 0 && want < FB.FPS_LAUNCHER && Math.abs(lo.st.renders - want) <= 1, '★ 화질 «최저» — 120Hz 로 1초에 ' + lo.st.renders + '번(상한 ' + want + ' · 기본보다 적게)');
  }
  /* 깜빡임 — 좌석과 같은 시간표를 부르고, 주사율이 달라도 1분에 감는 횟수가 같다 */
  const shuts = (hz) => { const x = rig(9); for(let i = 1; i <= hz * 60; i++) x.api.launcherLoop(i * 1000 / hz); return x; };
  const h120 = shuts(120), h60 = shuts(60), h144 = shuts(144);
  const nShut = (x) => x.st.faces.filter(f => f === 'SHUT').length;
  t(h120.st.made === 1 && h120.st.scheduled > 0, '깜빡임은 blink-timing.js(좌석과 같은 시간표)를 부른다 — 처음 값 한 번 · 예약은 그릴 때마다');
  t(h120.st.faces.every((f, i) => f === (i % 2 ? 'OPEN' : 'SHUT')), '감은 눈 · 뜬 눈 그림이 번갈아 바뀐다(같은 그림을 두 번 안 넣음)');
  /* 기준 — 시간표를 1ms 마다 직접 돌린 1분(같은 seed) */
  const ref = (() => { const rd = seeded(9); const bl = BT.createBlink(1000 / 120, rd); let n = 0, sh = false; for(let ms = 1; ms <= 60000; ms++){ BT.scheduleBlinks(bl, ms, rd); const x = BT.eyeClose(bl, ms) > BT.SHUT_AT; if(x && !sh) n++; sh = x; } return n; })();
  t(nShut(h120) > 10 && [h60, h120, h144].every(x => Math.abs(nShut(x) - ref) <= 1), '1분에 눈 감는 횟수 — 60 · 120 · 144Hz 모두 ' + nShut(h60) + ' · ' + nShut(h120) + ' · ' + nShut(h144) + ' · 실제 시각 기준 ' + ref + '(주사율 · 프레임 상한과 무관)');
  const css = (html.match(/\.donate-shine\{[^}]*\}/) || [''])[0];
  t(/animation:donateShine [\d.]+s steps\(\d+\) infinite/.test(css), '후원 반짝임은 steps — 주사율만큼 글자를 다시 칠하지 않는다');
  return r;
}
const rows4 = judgeLoad(MOD, FB_SRC, HTML);
rows4.forEach(([ok, msg]) => chk(ok, msg));
const breaks4 = [
  ['상한 없이 그림', m => m.replace('_lBudget.admit(now, FrameBudget.fpsFor(renderQuality()).launcher)', 'true'), null],
  ['화질을 안 보고 늘 기본 상한', m => m.replace('FrameBudget.fpsFor(renderQuality()).launcher', 'FrameBudget.FPS_LAUNCHER'), null],
  ['깜빡임을 프레임 수로 셈', m => m.replace('blinkTiming.scheduleBlinks(lBlink, now);', 'lBlink.f = (lBlink.f || 0) + 16; blinkTiming.scheduleBlinks(lBlink, lBlink.f);').replace('blinkTiming.eyeClose(lBlink, now)', 'blinkTiming.eyeClose(lBlink, lBlink.f)'), null],
];
for(const [nm, fm, fh] of breaks4){
  const m2 = fm ? fm(MOD) : MOD, h2 = fh ? fh(HTML) : HTML;
  const changed = m2 !== MOD || h2 !== HTML;
  let r2; try{ r2 = judgeLoad(m2, FB_SRC, h2); }catch(_){ r2 = [[false, '던짐']]; }
  chk(changed && r2.some(([ok]) => !ok), 'mutation test: ' + nm + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}

say('── 5. 닫힌 런처는 rAF 를 걸지 않는다 — 열리면 다음 rAF 에 다시(가짜 rAF · 가짜 MutationObserver)');
/* 가짜 무대: rAF 줄 · class 바꾸면 감시자를 부르는 #launcher · render 를 세는 렌더러 */
function judgeSleep(mod){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const fbWin = {}; new Function('window', 'module', FB_SRC)(fbWin, undefined);
  const btWin = {}; new Function('window', 'module', BT_SRC)(btWin, undefined);
  const st = { renders: 0, q: [], obs: [], cls: new Set(['on']), now: 0, made: 0 };
  const BT = btWin.TwBlinkTiming;
  const bt = { SHUT_AT: BT.SHUT_AT, createBlink: (now) => { st.made++; return BT.createBlink(now); }, scheduleBlinks: (b, now) => BT.scheduleBlinks(b, now), eyeClose: (b, now) => BT.eyeClose(b, now) };
  const any = anything();
  const MO = class { constructor(fn){ this.fn = fn; } observe(el, o){ if(o && o.attributeFilter && o.attributeFilter.includes('class')) st.obs.push(this.fn); } disconnect(){} };
  const flip = (on) => { on ? st.cls.add('on') : st.cls.delete('on'); st.obs.forEach(f => f([])); };
  const launcherEl = { classList: { contains: (c) => st.cls.has(c) } };
  const doc = new Proxy({}, { get: (o, k) => k === 'getElementById' ? ((id) => id === 'launcher' ? launcherEl : any) : any });
  const THREE3 = new Proxy({}, { get: (o, k) => k === 'WebGLRenderer' ? function(){ return new Proxy({ render(){ st.renders++; } }, { get: (x, kk) => kk in x ? x[kk] : any }); } : any });
  const raf = (fn) => { st.q.push(fn); return st.q.length; };
  const step = (n) => { for(let i = 0; i < n; i++){ st.now += 1000 / 60; const q = st.q; st.q = []; q.forEach(f => f(st.now)); } };
  let api;
  try{ api = build(mod, { FrameBudget: fbWin.FrameBudget, renderQuality: () => 'auto', blinkTiming: bt, defToBase: () => ({ group: any, faceMat: {}, fT: 1, bT: 2 }) },
    { THREE: THREE3, TwGlContext: { make: (cv, o) => new THREE3.WebGLRenderer(o) }, document: doc, requestAnimationFrame: raf, TwIdleGate: loadGate(MO), performance: { now: () => st.now } }); }
  catch(e){ t(false, '가짜 런처 만들기 — ' + String(e.message || e).slice(0, 80)); return r; }
  api.ensureLauncherPreview(); api.setLauncherChar({});
  t(st.q.length === 0, '만들기만 해서는 rAF 를 안 건다(시작은 app.js 의 startLauncherLoop 한 줄)');
  api.startLauncherLoop(); api.startLauncherLoop();
  t(st.q.length === 1, '열린 채 시작 — rAF 하나(두 번 불러도 하나)');
  step(60);
  const r1 = st.renders;
  t(r1 > 0 && st.q.length === 1, '열려 있으면 매 rAF 마다 다시 건다 · 그린다(' + r1 + '장 / 1초)');
  t(st.made === 1, '  열린 동안 깜빡임 시간표는 처음 한 번만 만든다');
  flip(false); step(1);
  t(st.q.length === 0, '★ 닫히면 그 다음 rAF 에서 멈춘다 — 더 걸지 않는다');
  const r2 = st.renders; step(600);
  t(st.renders === r2 && st.q.length === 0, '  닫힌 10초 동안 깨어나지도 · 그리지도 않는다');
  flip(true);
  t(st.q.length === 1, '★ 다시 열면(class 변화) 그 자리에서 rAF 를 하나 건다');
  step(1);
  t(st.renders === r2 + 1, '  다음 rAF 에 바로 한 장 — 첫 장이 늦지 않다');
  t(st.made === 2, '★ 숨겼다 다시 열면 깜빡임 시간표를 새로 만든다(밀린 예약이 바로 터지지 않게 — 멈출 때 비운다)');
  flip(true); flip(false); flip(true);
  t(st.q.length === 1, '  돌고 있는 중에 여닫아도 반복은 한 벌');
  flip(false); flip(true);
  t(st.q.length === 1, '  닫힌 것을 보기 전에 다시 열면 이미 걸린 rAF 가 이어 간다(두 벌 안 됨)');
  return r;
}
const rows5 = judgeSleep(MOD);
rows5.forEach(([ok, msg]) => chk(ok, msg));
const breaks5 = [
  ['닫혀도 계속 rAF', m => m.replace("isOn: ()=>el.classList.contains('on'),", 'isOn: ()=>true,')],
  ['열려도 안 깨움', m => m.replace("TwIdleGate.onClassChange(el, ()=>_lLoop.wake());", '')],
  ['숨겨도 시간표를 안 비움', m => m.replace("sleep: ()=>{ lBlink=null; },", 'sleep: ()=>{},')],
];
for(const [nm, fm] of breaks5){
  const m2 = fm(MOD);
  let r2; try{ r2 = judgeSleep(m2); }catch(_){ r2 = [[false, '던짐']]; }
  chk(m2 !== MOD && r2.some(([ok]) => !ok), 'mutation test: ' + nm + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
}


say('── 6. 3D 를 못 만들 때(gl-context 가 null) — 던지지 않고 이어 간다');
{
  const nullRig = (mod) => { const any = anything(); const doc = new Proxy({}, { get: (o, k) => k === 'getElementById' ? (() => any) : any });
    return build(mod, {}, { THREE: any, TwGlContext: { make: () => null }, document: doc, performance: { now: () => 0 } }); };
  const run = (mod) => { try{ const api = nullRig(mod); api.ensureLauncherPreview(); api.sizeLauncherPreview(); api.setLauncherChar({}); api.setLauncherChar(null); api.launcherLoop(1); return api.lRenderer() === null; }catch(e){ return false; } };
  chk(run(MOD), 'ensure · size · setLauncherChar · launcherLoop 가 renderer 없이도 던지지 않는다(lRenderer 는 null)');
  chk(!run(MOD.replace('function sizeLauncherPreview(){if(!lRenderer)return;', 'function sizeLauncherPreview(){')), 'mutation test: size 의 가드를 빼면 빨강');
  chk(!run(MOD.replace('_lcThumbJob=null;if(!lRenderer)return;', '_lcThumbJob=null;')), 'mutation test: setLauncherChar 의 가드를 빼면 빨강');
}

say('── 7. 미리보기 책상 · 아이템 GLB 를 못 풀면 — 자산마다 E-CHAR-30 한 번(슬롯을 바꿔 다시 그려도) · 그 자산이 풀리면 다시 알릴 수 있다');
const glbRows = async (mod) => {
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  const any = anything(); const notes = []; const bad = new Set(); const swapped = [];
  const doc = new Proxy({}, { get: (o, k) => k === 'getElementById' ? (() => any) : any });
  const THREE3 = new Proxy({}, { get: (o, k) => k === 'WebGLRenderer' ? function(){ return any; } : any });
  const parse = async (b) => { if(bad.has(b)) throw new Error('bad'); return { scene: any, animations: [] }; };
  const DESK_SC = { desk: true };
  let api;
  const fo = mkFailOnce((c) => notes.push(c));
  try{ api = build(mod, { glbFailOnce: fo, customItems: () => ({}), b64ToBuf: (b) => b,
    swapDeskVisual: (d, sc) => { if(sc) swapped.push(sc); },
    assetCodeMod: () => ({ parseGlbFull: parse, parseGlbBytes: async (b) => { if(bad.has(b)) throw new Error('bad'); return DESK_SC; } }),
    defToBase: () => ({ group: any, faceMat: {}, fT: 1, bT: 2 }) }, { THREE: THREE3, TwGlContext: { make: (cv, o) => new THREE3.WebGLRenderer(o) }, document: doc, performance: { now: () => 0 } }); }
  catch(e){ t(false, '가짜 런처 만들기 — ' + String(e.message || e).slice(0, 80)); return r; }
  const wait = () => new Promise(res => setTimeout(res, 5));
  const draw = async (def) => { api.setLauncherChar(def); await wait(); };
  api.ensureLauncherPreview();
  t(!!api.lHolder(), '  가짜 런처에 책상 그룹(lHolder)이 생긴다 — 책상 갈래를 실제로 돈다');
  const DESK = { deskGlb: 'D' };
  await draw(DESK);
  t(swapped.length === 1 && swapped[0] === DESK_SC && notes.length === 0, '★ 책상만 있는 슬롯 — 책상 GLB 가 풀리면 끼우고 번호는 없다');
  bad.add('D'); await draw(DESK); await draw(DESK);
  t(notes.join() === 'E-CHAR-30', '★ 책상 GLB 가 못 풀리면 E-CHAR-30 · 다시 그려도 한 번');
  bad.delete('D'); await draw(DESK); bad.add('D'); await draw(DESK);
  t(notes.join() === 'E-CHAR-30,E-CHAR-30', '  책상이 한 번 풀린 뒤 또 실패하면 다시 알린다');
  notes.length = 0; bad.clear(); bad.add('A');
  const MIX = { deskGlb: 'D', customItems: { a: { name: 'a', glb: 'A' } } };
  await draw(MIX); await draw(MIX); await draw(MIX);
  t(notes.join() === 'E-CHAR-30', '★ 책상은 멀쩡 · 아이템만 깨진 슬롯 — 다시 그릴 때마다 책상이 풀려도 번호는 한 번');
  notes.length = 0; bad.clear(); bad.add('B'); bad.add('C');
  const TWO = { customItems: { b: { name: 'b', glb: 'B' }, c: { name: 'c', glb: 'C' } } };
  await draw(TWO); await draw(TWO);
  t(notes.join() === 'E-CHAR-30,E-CHAR-30', '  서로 다른 아이템이 깨지면 아이템마다 한 번(10초 거름은 TwErrorCodes 몫)');
  bad.add('D'); await draw(DESK);
  t(notes.length === 3 && fo.fail('item:b', null) === false && fo.fail(fo.glbKey('D'), null) === false && notes.length === 3, '★ 열쇠는 item:id · 책상은 glbKey — 좌석(char-apply · desk-visual)이 같은 인스턴스로 같은 자산을 또 못 풀어도 다시 안 뜬다');
  return r;
};
(async () => {
  (await glbRows(MOD)).forEach(([ok, msg]) => chk(ok, msg));
  for(const [nm, fm] of [
    ['아이템 실패를 삼킴', m => m.replace("catch(e){ glbFailOnce.fail('item:'+id, e); }", 'catch(e){}')],
    ['책상이 풀려도 한 번 표시를 안 풂', m => m.replace(" glbFailOnce.ok(glbFailOnce.glbKey(def.deskGlb));}", '}')],
    ['책상 실패를 삼킴', m => m.replace("catch(e){ glbFailOnce.fail(glbFailOnce.glbKey(def.deskGlb), e); }", 'catch(e){}')],
    ['책상 · 아이템을 한 열쇠로 묶음', m => m.split("glbFailOnce.glbKey(def.deskGlb)").join("'item:'+'x'").split("'item:'+id").join("'item:'+'x'")],
    ['아이템 열쇠가 자산을 안 가림', m => m.split("'item:'+id").join("'item'")],
    ['책상 열쇠가 좌석과 다름', m => m.split("glbFailOnce.glbKey(def.deskGlb)").join("('desk:'+def.deskGlb)")],
  ]){
    const m2 = fm(MOD);
    let r2; try{ r2 = await glbRows(m2); }catch(_){ r2 = [[false, '던짐']]; }
    chk(m2 !== MOD && r2.some(([ok]) => !ok), 'mutation test: ' + nm + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
  }
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
