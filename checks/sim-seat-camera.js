/* ═══ 🎥 sim-seat-camera.js — 🎥 좌석 줄 카메라 · 캔버스 맞춤 모듈 구조 (2026-10-16 신설 · 구역 떼기 C · w1) ═══════════════
   app.js 의 카메라 · 캔버스 맞춤 본문 을 parts/room/seat-camera.js 로 옮겼다(글자 그대로 · 바뀐 줄 12 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(4절 — 가짜 카메라 · 렌더러로 두 갈래 값).
   여기서는 모듈 모양을 본다(app.js 연결 · html 순서 글자 찾기는 #1221 에서 걷었다).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(applyCameraAndCanvas · updateCameraOnly)
   ・4절: 동작 — 순수 판정 · 가짜 객체로 입력 → 출력 · 경계값(옮기기 전 app.js 글로도 같은 판정이 돈다)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · seat-camera.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = read('app.js'), HTML = read('desk-companion-prototype.html');
if(!SRC || !HTML){ say('  ? 원본 못 찾음 — app.js · desk-companion-prototype.html'); process.exit(2); }
const MOD = ["seat-camera.js","parts/room/seat-camera.js","app/parts/room/seat-camera.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — seat-camera.js'); process.exit(2); }

const FN_DEPS = [];
const VAL_DEPS = ["BASE_PXW","DOT_RENDER_SCALE","camera","canvas","renderer"];
const GET_DEPS = ["_cachedRowCenter","_cachedRowSpan","deskPanX","deskPanY","dotRenderEnabled","dotRenderMod","focusCharScale","sizeFactor","renderQuality","runLowered"];
const SET_DEPS = [];
const EXPORTS = ["applyCameraAndCanvas","updateCameraOnly"];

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
    src + '\nreturn window.TwSeatCamera;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, class { observe(){} disconnect(){} }, class { observe(){} disconnect(){} });
  return api.createSeatCamera(deps);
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

const rows = judgeAll(MOD, SRC, HTML);
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); chk(ok, msg); });
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwSeatCamera = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createSeatCamera(deps){', 'function createSeatCamera(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm, fa, fh] of breaks){
  const m2 = fm ? fm(MOD) : MOD, a2 = fa ? fa(SRC) : SRC, h2 = fh ? fh(HTML) : HTML;
  const changed = m2 !== MOD || a2 !== SRC || h2 !== HTML;
  let rows2; try{ rows2 = judgeAll(m2, a2, h2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
/* ── 4. 동작 — 가짜 카메라 · 렌더러 · 캔버스로 두 갈래(런처 미리보기 · 실행 화면)를 굴려 옮기기 전 값과 맞춘다 */
say('── 4. 동작 — 카메라 거리 · 각도 · 화면 밀기 · 캔버스 크기');
{
  class V3 { constructor(x, y, z){ this.x = x; this.y = y; this.z = z; } }
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  /* 한 판 굴리기 — o: { run, dot, sizeFactor, focusCharScale, panX, panY, iw, ih, dpr, rowCenter, rowSpan, viewSet } */
  function runCam(o, useCache){
    const log = [];
    const camera = { fov: 0, aspect: 0, view: o.viewSet ? {} : null, position: { x: 0, y: 0, z: 0, set(a, b, c){ this.x = a; this.y = b; this.z = c; } },
      setViewOffset(...a){ this.view = { a }; log.push(['view', ...a.map(r6)]); }, clearViewOffset(){ this.view = null; log.push(['clearView']); },
      lookAt(x, y, z){ log.push(['look', r6(x), r6(y), r6(z)]); }, updateProjectionMatrix(){ log.push(['upm']); } };
    const renderer = { pr: 2, getPixelRatio(){ return this.pr; }, setPixelRatio(p){ this.pr = p; log.push(['pr', p]); }, setSize(w, h, u){ log.push(['size', w, h, u]); } };
    const canvas = { style: {} };
    const cls = new Set(o.run ? ['desktop', 'runmode'] : []);
    const document_ = { body: { classList: { contains: (c) => cls.has(c) } } };
    const FB = { runPixelRatio: (dpr, dot, q, low) => (dot || q === 'light' || (q === 'auto' && low)) ? 1 : Math.min(dpr, 1.5) };   // frame-budget.js 의 표(그쪽 검사가 본다)
    const dotRenderMod = { applyDotTextureFilter: (on) => log.push(['dotTex', on]), applyPS1Shader: (on) => log.push(['ps1', on]) };
    const V = { BASE_PXW: 190, DOT_RENDER_SCALE: 0.45, camera, canvas, renderer, _cachedRowCenter: o.rowCenter, _cachedRowSpan: o.rowSpan,
      deskPanX: o.panX || 0, deskPanY: o.panY || 0, dotRenderEnabled: !!o.dot, dotRenderMod, focusCharScale: o.focusCharScale || 1, sizeFactor: o.sizeFactor || 1, renderQuality: o.q || 'sharp', runLowered: !!o.low };
    const G = { THREE: { Vector3: V3 }, document: document_, innerWidth: o.iw, innerHeight: o.ih, devicePixelRatio: o.dpr || 2, FrameBudget: FB };
    let api;
    if(typeof MOD === 'string' && MOD){
      const deps = {};
      for(const k of ['BASE_PXW', 'DOT_RENDER_SCALE', 'camera', 'canvas', 'renderer']) deps[k] = V[k];
      for(const k of ['_cachedRowCenter', '_cachedRowSpan', 'deskPanX', 'deskPanY', 'dotRenderEnabled', 'dotRenderMod', 'focusCharScale', 'sizeFactor', 'renderQuality', 'runLowered']) deps[k] = () => V[k];
      deps.setPinShift = () => {};
      const win = {};
      new Function('window', 'module', ...Object.keys(G), MOD)(win, undefined, ...Object.values(G));
      api = win.TwSeatCamera.createSeatCamera(deps);
    } else {
      const a = SRC.indexOf('// ★ 캐릭터 크기 슬라이더처럼'), b = SRC.indexOf('\n}\n', SRC.indexOf('function applyCameraAndCanvas(')) + 3;
      const names = Object.keys(V).concat(Object.keys(G));
      const f = new Function(...names, SRC.slice(a, b) + '\nreturn { applyCameraAndCanvas, updateCameraOnly };');
      api = f(...names.map(n => n in V ? V[n] : G[n]));
    }
    if(useCache) api.updateCameraOnly(); else api.applyCameraAndCanvas(o.rowCenter, o.rowSpan);
    return { log, fov: camera.fov, aspect: r6(camera.aspect), pos: [r6(camera.position.x), r6(camera.position.y), r6(camera.position.z)], w: canvas.style.width, h: canvas.style.height, ir: canvas.style.imageRendering };
  }
  const J = (x) => JSON.stringify(x);
  const CASES = [["런처 미리보기 — 두 자리 · 기본 배율",{"run":false,"iw":1000,"ih":800,"rowCenter":-1.2,"rowSpan":3.1},{"log":[["look",-1.2,0.5,0],["upm"],["size",703,361,false]],"fov":34,"aspect":1.947368,"pos":[-1.049514,0.655818,1.720068],"w":"703px","h":"361px"}],["실행 화면 — 도트 끔 · 오프셋 · 캐릭터 크기 1.3",{"run":true,"iw":1920,"ih":1080,"dpr":2,"rowCenter":0,"rowSpan":1.7,"panX":0.1,"panY":-0.05,"focusCharScale":1.3},{"log":[["pr",1.5],["view",1920,1080,-276.48,-248.4,1920,1080],["look",-0.437379,0.5,0.038266],["upm"],["size",1920,1080,false],["dotTex",false],["ps1",false]],"fov":50,"aspect":1.777778,"pos":[-0.197939,0.747924,2.775079],"w":"1920px","h":"1080px","ir":"auto"}],["실행 화면 — 도트 켬(버퍼 0.45배 · 텍스처 · PS1 켬)",{"run":true,"dot":true,"iw":1280,"ih":720,"dpr":1,"rowCenter":-2.5,"rowSpan":6.4},{"log":[["pr",1],["view",1280,720,-261.12,-201.6,1280,720],["look",-3.526392,0.5,0.089798],["upm"],["size",576,324,false],["dotTex",true],["ps1",true]],"fov":50,"aspect":1.777778,"pos":[-3.129763,0.910683,4.623293],"w":"1280px","h":"720px","ir":"pixelated"}],["런처 — 화면이 작으면 캔버스는 화면-여백까지 · 남은 화면 밀기는 지운다",{"run":false,"iw":300,"ih":200,"rowCenter":0,"rowSpan":1.2,"sizeFactor":2,"viewSet":true},{"log":[["clearView"],["look",0,0.5,0],["upm"],["size",264,160,false]],"fov":34,"aspect":1.65,"pos":[0.150486,0.655818,1.720068],"w":"264px","h":"160px"}],["실행 화면 — 캐릭터 크기 0(하한 0.1 로 나눈다) · 좁은 화면",{"run":true,"iw":2,"ih":2,"dpr":3,"rowCenter":0,"rowSpan":0,"focusCharScale":0},{"log":[["pr",1.5],["view",2,2,-0.408,-0.56,2,2],["look",-0.302904,0.5,0.026501],["upm"],["size",2,2,false],["dotTex",false],["ps1",false]],"fov":50,"aspect":1,"pos":[-0.094813,0.715464,2.404994],"w":"2px","h":"2px","ir":"auto"}]];
  for(const [name, o, want] of CASES){
    const got = runCam(o, false);
    chk(J(got) === J(want), name + (J(got) === J(want) ? '' : ' — ' + J(got).slice(0, 300)));
  }
  {
    const pr = (q, low) => (runCam(Object.assign({}, CASES[1][1], { q, low }), false).log.find(l => l[0] === 'pr') || [])[1];
    chk(pr('sharp', true) === 1.5 && pr('auto', false) === 1.5 && pr('auto', true) === 1 && pr('light', false) === 1,
      '★ 실행 화면 배율에 화질 · 낮춤을 넘긴다 — 선명하게 1.5 · 자동은 낮춘 뒤 1 · 가볍게 1');
  }
  const o0 = CASES[0][1], o1 = CASES[1][1];
  chk(J(runCam(o0, true)) === J(runCam(o0, false)) && J(runCam(o1, true)) === J(runCam(o1, false)), 'updateCameraOnly 는 캐시된 줄 가운데 · 폭으로 같은 값을 낸다');
  const far = runCam(Object.assign({}, o1, { panX: 5 }), false), near = runCam(Object.assign({}, o1, { panX: 1 }), false);
  chk(Math.abs(far.pos[0] - near.pos[0]) < 1e-6 && J(far.log.find(l => l[0] === 'view')) !== J(near.log.find(l => l[0] === 'view')), '★ 이동 오프셋을 멀리 밀어도 카메라가 옆으로 가는 양은 상한(SIDE_PERSP_CAP)에서 멈춘다 — 나머지는 화면 밀기');
}

/* ── 5. 내 자리 고정 — 카메라 값으로 화면 자리를 따로 계산해(three 처럼 lookAt · 투영 · viewOffset) 사람이 늘어도 내가 제자리인지 본다 */
say('── 5. 내 자리 고정(B-1213-1) — 줄이 늘어도 내 화면 자리는 그대로');
{
  const PIN_SRC = ['seat-pin.js', 'parts/room/seat-pin.js', 'app/parts/room/seat-pin.js'].map(read).find(Boolean);
  const W = 1920, H = 1080, HALF = 0.85, STEP = 1.85;
  const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.sqrt(dot(a, a)); return a.map(v => v / l); };
  function make(src, o){
    let look = null;
    const camera = { position: { x: 0, y: 0, z: 0, set(a, b, c){ this.x = a; this.y = b; this.z = c; } }, setViewOffset(...a){ this.view = a; }, clearViewOffset(){ this.view = null; }, lookAt(...a){ look = a; }, updateProjectionMatrix(){} };
    const st = { shift: 0, shown(){ return this.pan - this.shift; }, pan: o.pan || 0, center: 0, span: 0 };
    const win = {}; new Function('window', 'module', PIN_SRC)(win, undefined);
    const vals = { BASE_PXW: 190, DOT_RENDER_SCALE: 0.45, camera, canvas: { style: {} }, renderer: { getPixelRatio: () => 1, setPixelRatio(){}, setSize(){} } };
    const deps = Object.assign(vals, { deskPanX: () => st.pan, setPinShift: (v) => { st.shift = v; }, deskPanY: () => 0, dotRenderEnabled: () => false, dotRenderMod: () => ({ applyDotTextureFilter(){}, applyPS1Shader(){} }),
      focusCharScale: () => o.scale || 1, sizeFactor: () => 1, renderQuality: () => 'sharp', runLowered: () => false, _cachedRowCenter: () => st.center, _cachedRowSpan: () => st.span });
    const doc = { body: { classList: { contains: () => o.run !== false } } };
    new Function('window', 'module', 'TwSeatPin', 'THREE', 'document', 'innerWidth', 'innerHeight', 'devicePixelRatio', 'FrameBudget', src)(win, undefined, win.TwSeatPin, { Vector3: class { constructor(x, y, z){ Object.assign(this, { x, y, z }); } } }, doc, W, H, 1, { runPixelRatio: () => 1 });
    const cam = win.TwSeatCamera.createSeatCamera(deps);
    /* n 명 줄 — 고정한 자리가 x = 0 */
    const row = (mode, n) => {
      const len = STEP * (n - 1), sgn = mode === 'left' ? 1 : -1;
      st.center = sgn * len / 2; st.span = Math.max(1.2, len + 2 * HALF);
      cam.applyCameraAndCanvas(st.center, st.span, n > 1 && mode !== 'row' ? { mode, far: sgn * (len + HALF), near: -sgn * HALF } : null);
    };
    const at = (x) => {
      const p = [camera.position.x, camera.position.y, camera.position.z];
      const back = unit(sub(p, look)), right = unit(cross([0, 1, 0], back)), v = sub([x, 0.5, 0], p);
      return 0.5 + dot(v, right) / (-dot(v, back) * 2 * Math.tan(camera.fov * Math.PI / 360) * W / H) - camera.view[2] / W;
    };
    return { cam, row, at, st, camera };
  }
  /* 판정 묶음 — mutation 이 같은 묶음을 틀린 모듈에 다시 돌린다 */
  function pinCases(src){
    const r = [], t = (ok, msg) => r.push([!!ok, msg]);
    const track = (mode, pan, scale) => { const m = make(src, { pan, scale }); return [1, 2, 3, 5, 8, 3, 1].map(n => { m.row(mode, n); return { me: m.at(0), far: m.at((mode === 'left' ? 1 : -1) * (STEP * (n - 1) + HALF)), near: m.at((mode === 'left' ? -1 : 1) * HALF), shown: m.st.shown() }; }); };
    const still = (tr) => tr.every(v => Math.abs(v.me - tr[0].me) < 1e-9);
    const right = track('right', 0), left = track('left', 0.6);
    t(still(right), '★ 맨 오른쪽 고정 — 1 → 2 → 3 → 5 → 8 → 3 → 1명이어도 내 화면 자리 그대로(' + right.map(v => v.me.toFixed(3)).join(' ') + ')');
    t(still(left), '★ 맨 왼쪽 고정도 그대로(' + left.map(v => v.me.toFixed(3)).join(' ') + ')');
    t(right[4].far < right[1].far && right[4].far >= 0 && left[4].far > left[1].far && left[4].far <= 1, '  줄은 반대쪽으로만 늘고 화면 안');
    const moved = track('row', 0);
    t(Math.abs(moved[4].me - moved[0].me) > 0.05, '  «줄 안에 함께» 는 예전 그대로 줄 가운데 기준(내가 밀린다)');
    /* 늘어나는 쪽 자리가 모자람 */
    for(const [mode, pan] of [['right', 0.6], ['left', 0]]){
      const tr = track(mode, pan), edge = (v) => mode === 'right' ? v.far : 1 - v.far, inner = (v) => mode === 'right' ? 1 - v.near : v.near;
      t(tr.every((v, i) => i === 0 || i === 6 || edge(v) > -1e-3) && Math.abs(edge(tr[4])) < 5e-3, '★ ' + mode + ' — 자리가 모자라면 모자란 만큼만 밀어 끝 사람이 화면 끝에(' + tr.map(v => v.far.toFixed(3)).join(' ') + ')');
      t(tr.every((v, i) => i === 0 || i === 6 || inner(v) > 0), '  나도 화면 안');
      t(tr[6].me === tr[0].me && tr[0].shown === pan && tr[4].shown !== pan, '  사람이 나가면 원래 자리로 · 민 양을 setPinShift 로 알린다');
      /* 보이는 자리를 새 기준으로 삼으면(F3 확정) 화면은 그대로 */
      const m = make(src, { pan }); m.row(mode, 8); const before = m.at(0); m.st.pan = m.st.shown(); m.row(mode, 8);
      t(Math.abs(m.at(0) - before) < 1e-5 && Math.abs(m.st.shift) < 1e-5, '  보이는 자리를 저장하고 다시 놓아도 화면은 그대로');
    }
    /* 줄이 화면보다 넓음 — 내 쪽 끝이 화면 안에 남는다 */
    const wide = track('right', 0.3, 3)[4], wideL = track('left', 0.3, 3)[4];
    t(wide.far < 0 && Math.abs(wide.near - 1) < 5e-3 && wideL.far > 1 && Math.abs(wideL.near) < 5e-3, '★ 줄이 화면보다 넓으면 내 쪽 끝이 화면 끝에서 멈춘다(나는 안 밀려 나감)');
    const c = make(src, {}); c.row('left', 5); const a0 = c.at(0); c.cam.updateCameraOnly();
    t(c.at(0) === a0, '  크기 슬라이더(updateCameraOnly)도 고정한 자리 기준');
    const pv = make(src, { run: false }); pv.row('right', 5);
    t(Math.abs(pv.camera.position.x - pv.st.center) < Math.abs(pv.camera.position.x), '  런처 미리보기는 예전처럼 줄 가운데');
    return r;
  }
  pinCases(MOD).forEach(([ok, msg]) => chk(ok, msg));
  const MUT = [
    ['고정이어도 줄 가운데를 봄', '_deskRun && lastPin ? 0 : rowCenter', 'rowCenter'],
    ['미리보기도 고정한 자리를 봄', '_deskRun && lastPin ? 0 : rowCenter', 'lastPin ? 0 : rowCenter'],
    ['모자라도 안 밂', 'if(lastPin){', 'if(false){'],
    ['원근을 안 셈', 'const depth = dist - x * Math.sin(yaw) * Math.cos(pitch);', 'const depth = dist;'],
    ['updateCameraOnly 가 고정을 잊음', '_cachedRowSpan(), lastPin);', '_cachedRowSpan());'],
    ['민 양을 안 알림', '  setPinShift(pinShift);', ''],
  ];
  for(const [name, from, to] of MUT){
    const m = MOD.replace(from, to);
    chk(m !== MOD && pinCases(m).some(([ok]) => !ok), 'mutation test — ' + name + (m === MOD ? ' — 바꿀 글을 못 찾음' : ''));
  }
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
