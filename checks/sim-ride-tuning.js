/* ═══ 🎛️ sim-ride-tuning.js — 🎛️ 올라타기 · 묘기 튜닝 값 모듈 구조 (2026-10-16 신설 · 구역 떼기 C · w1) ═══════════════
   app.js 의 올라타기 · 묘기 튜닝 값 을 parts/room/ride-tuning.js 로 옮겼다(글자 그대로 · 바뀐 줄 0 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(4절 — 값 표 50개가 옮기기 전과 같다).
   여기서는 모듈 모양을 본다.
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(CIRCUS_ARM_DROP · CIRCUS_ARM_SPREAD · CIRCUS_DIZZY_MS · CIRCUS_FOOT_CENTER · CIRCUS_FOOT_SINK · CIRCUS_FOOT_Z · CIRCUS_FOOT_Z_FROM_TOP · CIRCUS_LEG_LIFT · CIRCUS_LEG_STAND · CIRCUS_LEG_WAG · CIRCUS_LEG_WAG_SPD · CIRCUS_MIN_DEPTH · CIRCUS_PANIC_MS · CIRCUS_PANIC_SLEEPERS · CIRCUS_SWAY_CALM · CIRCUS_SWAY_PANIC · CIRCUS_SWAY_SPEED · CIRCUS_TOP_SLAB · CIRCUS_TREMOR_AMP · CIRCUS_TREMOR_AT · CIRCUS_TREMOR_CALMDOWN · CIRCUS_TREMOR_SPD · CIRCUS_YAW_MAX · CIRCUS_YAW_MIN · CIRCUS_YAW_RANDOM · CIRCUS_Z_DEPTH_K_ON_ANIMAL · RIDE_ARM_SINK · RIDE_ARM_SINK_ON_ANIMAL · RIDE_ARM_SIZE_FOLLOW · RIDE_FOLLOW_HEAD_TILT · RIDE_HEAD_OFFSET_Y · RIDE_HEAD_OFFSET_Z · RIDE_HEAD_OFFSET_Z_ON_ANIMAL · RIDE_MAX_STACK · RIDE_PART_CENTER_MARGIN · RIDE_SNAP_DIST · RIDE_Z_DEPTH_K_ON_ANIMAL · _rideAwayP · _rideAwayS · _rideAxisY · _rideFootOff · _rideOff · _rideQC · _rideQD · _rideQP · _rideQR · _rideQSpin · _rideQY · _rideTmp · _rideWP)
   ・(2절 걷음) app.js 연결 글자 대조(옮긴 선언 · 빈 껍데기 · deps · 부르는 이름 · html)와 그 mutation test. 싣는 순서 · 만드는 줄은 smoke 가 html 차례대로 실어 app.js 를 돌려 본다.
   ・4절: 동작 · 순수 판정 · 가짜 객체로 입력 → 출력 · 경계값
   ・3절: mutation test. 만들 때 던지면 1절이 빨강
   [실행] node checks/run.js sim-ride-tuning */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["ride-tuning.js","parts/room/ride-tuning.js","app/parts/room/ride-tuning.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — ride-tuning.js'); process.exit(2); }

const FN_DEPS = [];
const VAL_DEPS = [];
const GET_DEPS = [];
const SET_DEPS = [];
const EXPORTS = ["CIRCUS_ARM_DROP","CIRCUS_ARM_SPREAD","CIRCUS_DIZZY_MS","CIRCUS_FOOT_CENTER","CIRCUS_FOOT_SINK","CIRCUS_FOOT_Z","CIRCUS_FOOT_Z_FROM_TOP","CIRCUS_LEG_LIFT","CIRCUS_LEG_STAND","CIRCUS_LEG_WAG","CIRCUS_LEG_WAG_SPD","CIRCUS_MIN_DEPTH","CIRCUS_PANIC_MS","CIRCUS_PANIC_SLEEPERS","CIRCUS_SWAY_CALM","CIRCUS_SWAY_PANIC","CIRCUS_SWAY_SPEED","CIRCUS_TOP_SLAB","CIRCUS_TREMOR_AMP","CIRCUS_TREMOR_AT","CIRCUS_TREMOR_CALMDOWN","CIRCUS_TREMOR_SPD","CIRCUS_YAW_MAX","CIRCUS_YAW_MIN","CIRCUS_YAW_RANDOM","CIRCUS_Z_DEPTH_K_ON_ANIMAL","RIDE_ARM_SINK","RIDE_ARM_SINK_ON_ANIMAL","RIDE_ARM_SIZE_FOLLOW","RIDE_FOLLOW_HEAD_TILT","RIDE_HEAD_OFFSET_Y","RIDE_HEAD_OFFSET_Z","RIDE_HEAD_OFFSET_Z_ON_ANIMAL","RIDE_MAX_STACK","RIDE_PART_CENTER_MARGIN","RIDE_SNAP_DIST","RIDE_Z_DEPTH_K_ON_ANIMAL","_rideAwayP","_rideAwayS","_rideAxisY","_rideFootOff","_rideOff","_rideQC","_rideQD","_rideQP","_rideQR","_rideQSpin","_rideQY","_rideTmp","_rideWP"];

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
    src + '\nreturn window.TwRideTuning;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, class { observe(){} disconnect(){} }, class { observe(){} disconnect(){} });
  return api.createRideTuning(deps);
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
say('── 1. 만들 때');
rows.forEach(([ok, msg]) => chk(ok, msg));
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const m2 = MOD.replace('function createRideTuning(deps){', 'function createRideTuning(deps){ throw new Error("mutation");');
chk(m2 !== MOD && judgeAll(m2).some(([ok]) => !ok), '만들 때 던짐' + (m2 !== MOD ? '' : ': 바꿀 글을 못 찾음'));
/* ── 4. 동작 — 튜닝 값 표가 옮기기 전과 같다 · 임시 벡터는 따로따로 새 것 · (옮기기 전 app.js 글로도 같은 판정) */
say('── 4. 동작 — 튜닝 값 표 50개');
{
  const tp = ['vendor/three/three.min.js', 'three.min.js', 'app/vendor/three/three.min.js'].find(p => fs.existsSync(p));
  const THREE = require(require('path').resolve(tp));
  const SNAP = {"RIDE_ARM_SIZE_FOLLOW":1,"RIDE_ARM_SINK":0.09,"RIDE_ARM_SINK_ON_ANIMAL":0.04,"CIRCUS_MIN_DEPTH":2,"CIRCUS_FOOT_SINK":0.02,"CIRCUS_ARM_SPREAD":1.15,"CIRCUS_ARM_DROP":0.45,"CIRCUS_SWAY_CALM":0.035,"CIRCUS_SWAY_PANIC":0.22,"CIRCUS_SWAY_SPEED":1.6,"CIRCUS_PANIC_SLEEPERS":1,"CIRCUS_PANIC_MS":40000,"CIRCUS_TREMOR_AT":0.75,"CIRCUS_TREMOR_CALMDOWN":0.85,"CIRCUS_TREMOR_AMP":0.014,"CIRCUS_TREMOR_SPD":34,"CIRCUS_DIZZY_MS":2500,"CIRCUS_YAW_MIN":0.2617993877991494,"CIRCUS_YAW_MAX":0.7853981633974483,"CIRCUS_YAW_RANDOM":false,"CIRCUS_FOOT_Z":0,"CIRCUS_TOP_SLAB":0.25,"RIDE_PART_CENTER_MARGIN":0.15,"CIRCUS_FOOT_Z_FROM_TOP":true,"CIRCUS_FOOT_CENTER":1,"_rideFootOff":["V3",0,0,0],"CIRCUS_LEG_STAND":0.05,"CIRCUS_LEG_LIFT":0.75,"CIRCUS_LEG_WAG":0.18,"CIRCUS_LEG_WAG_SPD":3.2,"RIDE_HEAD_OFFSET_Z":-0.3,"RIDE_HEAD_OFFSET_Z_ON_ANIMAL":-0.07,"RIDE_Z_DEPTH_K_ON_ANIMAL":0.345,"CIRCUS_Z_DEPTH_K_ON_ANIMAL":0.28,"RIDE_HEAD_OFFSET_Y":0.35,"RIDE_FOLLOW_HEAD_TILT":true,"RIDE_SNAP_DIST":1.1,"_rideWP":["V3",0,0,0],"_rideTmp":["V3",0,0,0],"_rideOff":["V3",0,0,0],"_rideAwayP":["V3",0,0,0],"_rideAwayS":["V3",0,0,0],"_rideQD":["Q",0,0,0,1],"_rideQP":["Q",0,0,0,1],"_rideQR":["Q",0,0,0,1],"_rideQC":["Q",0,0,0,1],"_rideQY":["Q",0,0,0,1],"_rideAxisY":["V3",0,1,0],"_rideQSpin":["Q",0,0,0,1],"RIDE_MAX_STACK":4};
  const NAMES = Object.keys(SNAP);
  function load(win){
    new Function('window', 'module', 'THREE', MOD)(win, undefined, THREE);
    return win.TwRideTuning.createRideTuning({});
  }
  const win = {}; const T = load(win);
  const enc = (v) => (v && v.isVector3) ? ['V3', v.x, v.y, v.z] : (v && v.isQuaternion) ? ['Q', v.x, v.y, v.z, v.w] : v;
  const diff = NAMES.filter(n => JSON.stringify(enc(T[n])) !== JSON.stringify(SNAP[n]));
  chk(!diff.length, '값 50개가 옮기기 전과 같다' + (diff.length ? ' — ' + diff.slice(0, 5).join(' · ') : ''));
  const vecs = NAMES.filter(n => Array.isArray(SNAP[n]));
  chk(vecs.every(n => T[n] && (T[n].isVector3 || T[n].isQuaternion)) && new Set(vecs.map(n => T[n])).size === vecs.length, '  임시 벡터 · 쿼터니언 ' + vecs.length + '개는 모두 따로 만든 three 객체(서로 안 겹친다)');
  chk(T.RIDE_MAX_STACK >= 1 && T.CIRCUS_FOOT_CENTER >= 0 && T.CIRCUS_FOOT_CENTER <= 1 && T.CIRCUS_YAW_MIN < T.CIRCUS_YAW_MAX && T.CIRCUS_TREMOR_AT < 1, '  값 범위 — 탑 1층 이상 · 접지 보정 0~1 · 묘기 각 최소 < 최대 · 잔떨림 시작 < 1');
  const T2 = load({});
  chk(T2._rideWP !== T._rideWP, '  만들 때마다 새 임시 벡터');
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
