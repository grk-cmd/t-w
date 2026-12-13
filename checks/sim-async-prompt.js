/* ═══ ✏️ sim-async-prompt.js — ✏️ 인앱 프롬프트(asyncPrompt) 모듈 구조 (2026-10-14 신설 · 앱 FSD 47번) ═══════════════
   app.js 의 인앱 프롬프트 구역 본문 을 parts/shared/async-prompt.js 로 옮겼다(글자 그대로 · 바뀐 줄 0 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(인앱 프롬프트 검사들).
   여기서는 모듈 모양을 본다(만들어 보기 · 내놓는 이름).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(asyncPrompt)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] async-prompt.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = read('app.js');
if(!SRC){ say('  ? 원본 못 찾음 — app.js'); process.exit(2); }
const MOD = ["async-prompt.js","parts/shared/async-prompt.js","app/parts/shared/async-prompt.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — async-prompt.js'); process.exit(2); }
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1 ');

const FN_DEPS = [];
const VAL_DEPS = [];
const GET_DEPS = [];
const SET_DEPS = [];
const EXPORTS = ["asyncPrompt"];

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
    src + '\nreturn window.TwAsyncPrompt;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  return api.createAsyncPrompt(deps);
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

say('── 1. 만들 때');
judgeAll(MOD).forEach(([ok, msg]) => chk(ok, msg));
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwAsyncPrompt = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createAsyncPrompt(deps){', 'function createAsyncPrompt(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
/* ── 4. 브라우저 기본 입력 창 금지 — Electron 은 window.prompt 를 안 띄우고 null 을 준다(조용히 건너뜀). 입력은 asyncPrompt 로 */
say('── 4. window.prompt 를 쓰는 곳 없음');
{
  const path = require('path');
  const BASE = ['.', 'app'].map(d => path.resolve(d)).find(d => fs.existsSync(path.join(d, 'parts')));
  const walk = (dir, rel, out) => { for(const d of fs.readdirSync(dir, { withFileTypes: true })){ if(d.isDirectory()){ if(d.name !== 'vendor' && d.name !== 'node_modules') walk(path.join(dir, d.name), rel + d.name + '/', out); } else if(d.name.endsWith('.js')) out.push([rel + d.name, fs.readFileSync(path.join(dir, d.name), 'utf8')]); } return out; };
  /* 주석 · 따옴표 글자를 지운 뒤 «window.prompt(» 또는 앞에 . · 이름 글자가 없는 «prompt(» 를 찾는다 */
  const nativePrompt = (src) => { const code = strip(src).replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g, "''"); return /\bwindow\.prompt\s*\(|(^|[^.\w$])prompt\s*\(/m.test(code); };
  const files = BASE ? walk(path.join(BASE, 'parts'), '', []) : [['app.js', SRC]];
  const bad = files.filter(([, src]) => nativePrompt(src)).map(([f]) => f);
  chk(!bad.length, 'parts/ 의 .js ' + files.length + '개에 window.prompt 없음' + (bad.length ? ' — ' + bad.join(' · ') : ''));
  chk(nativePrompt("x; const p = window.prompt('a');") && nativePrompt("if(!prompt('a')) return;") && !nativePrompt("asyncPrompt({}); obj.prompt(1); // window.prompt('a')\nconst s = 'window.prompt(';"), '  mutation test — 찾는 판정이 진짜 부름만 잡고 주석 · 글자 · asyncPrompt · obj.prompt 는 넘긴다');
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
