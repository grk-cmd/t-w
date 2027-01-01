/* ═══ 🖍️ sim-part-paint.js — 🖍️ 파츠에 직접 그리기 · 파츠 그림칸(_pic) · UV 구제 · 그림 올리기 모듈 구조 (2026-10-14 신설 · 앱 FSD 21번) ═══════════════
   app.js 의 «🖍️ 파츠에 직접 그리기» · «🖍️ 파츠 그림칸» 두 구역 본문 을 parts/character/part-paint.js 로 옮겼다(글자 그대로 · 바뀐 줄 24 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(파츠 칠하기 · UV 검사들).
   여기서는 모듈을 만들어 본다.
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(_picIntersect · _picRepairUV · _stampMesh · _stampWrapCenter · _stampWrapFill · _wdActivePartRef · setWdActivePartRef · _wdPic · _wdPicUvScale · applyPartPic · enterWdPicMode · exitWdPicMode · g_uvLooksBroken · meshIsPic · refreshWdPicUI · uploadPartPic · wrapperHasPic)
   ・(옛 2절 app.js 연결 · html 순서 글자 검사는 걷었다 · #1221 3단계 · smoke.js · sim-global-names · sim-dep-cycles 가 본다)
   ・3절: mutation test · 모듈을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · part-paint.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = read('app.js'), HTML = read('desk-companion-prototype.html');
if(!SRC || !HTML){ say('  ? 원본 못 찾음 — app.js · desk-companion-prototype.html'); process.exit(2); }
const MOD = ["part-paint.js","parts/character/part-paint.js","app/parts/character/part-paint.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — part-paint.js'); process.exit(2); }

const FN_DEPS = ["_applyPartMatTone","_loadImgCors","_quickHash","_roomFaceCacheLoad","_roomFaceCacheSave","buildFreeColorPicker","catEquippedIds","findEntryById","getMyUserId","mirrorUVOn","newCanvas","partEntryId","partEntryInstances","partEntryXf","refreshWdPreviewColorSection","strokeSeg","toast","updateWdCam","updateWdGizmoForActivePanel"];
const VAL_DEPS = ["humanEar"];
const GET_DEPS = ["CANVAS_SZ","activeWdAdj","currentWdTab","savedParts","wdCam","wdEar","wdGizmo","wdPreviewBase"];
const SET_DEPS = [];
const EXPORTS = ["_picIntersect","_picRepairUV","_stampMesh","_stampWrapCenter","_stampWrapFill","_wdActivePartRef","setWdActivePartRef","_wdPic","_wdPicUvScale","applyPartPic","enterWdPicMode","exitWdPicMode","g_uvLooksBroken","meshIsPic","refreshWdPicUI","uploadPartPic","wrapperHasPic"];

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
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'module',
    src + '\nreturn window.TwPartPaint;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, undefined);
  return api.createPartPaint(deps);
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
  ['전역 이름 안 걺', m => m.replace('window.TwPartPaint = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createPartPaint(deps){', 'function createPartPaint(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm, fa, fh] of breaks){
  const m2 = fm ? fm(MOD) : MOD, a2 = fa ? fa(SRC) : SRC, h2 = fh ? fh(HTML) : HTML;
  const changed = m2 !== MOD || a2 !== SRC || h2 !== HTML;
  let rows2; try{ rows2 = judgeAll(m2, a2, h2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
