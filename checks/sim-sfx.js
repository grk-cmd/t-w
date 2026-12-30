/* ═══ 🔊 sim-sfx.js — 🔊 효과음 공장(_mkSndPool) 모듈 구조 (2026-10-14 신설 · 앱 FSD 42번) ═══════════════
   app.js 의 효과음 공장 구역 본문 을 parts/shared/sfx.js 로 옮겼다(글자 그대로 · 바뀐 줄 1 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(효과음 검사들).
   여기서는 모듈 모양을 본다(app.js 연결 · html 순서 글자 찾기는 #1221 에서 걷었다).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(CHAT_SFX_DEFAULT_ID · CHAT_SFX_DEFAULT_ON · CHAT_SFX_GAP_MS · CHAT_SFX_ID_KEY · CHAT_SFX_LIST · CHAT_SFX_ON_KEY · _bonkSnd · _chatSfxPools · _clickSnd · _pomoSnd)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · sfx.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = read('app.js'), HTML = read('desk-companion-prototype.html');
if(!SRC || !HTML){ say('  ? 원본 못 찾음 — app.js · desk-companion-prototype.html'); process.exit(2); }
const MOD = ["sfx.js","parts/shared/sfx.js","app/parts/shared/sfx.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — sfx.js'); process.exit(2); }

const FN_DEPS = [];
const VAL_DEPS = ["charSound"];
const GET_DEPS = ["officeMode"];
const SET_DEPS = [];
const EXPORTS = ["CHAT_SFX_DEFAULT_ID","CHAT_SFX_DEFAULT_ON","CHAT_SFX_GAP_MS","CHAT_SFX_ID_KEY","CHAT_SFX_LIST","CHAT_SFX_ON_KEY","_bonkSnd","_chatSfxPools","_clickSnd","_pomoSnd"];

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
    src + '\nreturn window.TwSfx;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  return api.createSfx(deps);
}

/* 진짜 모듈을 «재생 수를 세는 Audio» 위에서 — 소리 끄기는 클릭 · 때리기 두 벌만, 회사원 모드는 모두 */
function judgeMute(mod){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const env = { on: true, office: false, played: [] };
  function Audio(src){ this.src = src; this.addEventListener = () => {}; this.load = () => {}; this.pause = () => {}; this.play = () => { env.played.push(src); return Promise.resolve(); }; }
  const win = { addEventListener(){} };
  new Function('window', 'Audio', 'module', mod)(win, Audio, undefined);
  const S = win.TwSfx.createSfx({ officeMode: () => env.office, charSound: { on: () => env.on } });
  const pools = { click: S._clickSnd, bonk: S._bonkSnd, chat: S._chatSfxPools[1], pomo: S._pomoSnd };
  const heard = () => Object.keys(pools).filter((k) => { env.played = []; pools[k].play(); return env.played.length === 1; }).join();
  t(heard() === 'click,bonk,chat,pomo', '켜 두면 네 소리가 다 난다 — ' + heard());
  env.on = false;
  t(heard() === 'chat,pomo', '끄면 클릭 · 때리기만 조용하고 채팅 · 뽀모도로 알림음은 난다 — ' + heard());
  env.on = true;
  t(heard() === 'click,bonk,chat,pomo', '다시 켜면 바로 난다(앱을 다시 켜지 않아도)');
  env.office = true;
  t(heard() === '', '회사원 모드면 켜 두어도 모두 조용하다');
  return r;
}

function judgeAll(mod, app, html){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let out = null, err = null;
  try{ out = build(mod); }catch(e){ err = e; }
  t(!err && out && typeof out === 'object', '만들 때 던지지 않는다' + (err ? ' — ' + String(err.message || err).slice(0, 80) : ''));
  t(out && EXPORTS.every(n => n in out) && Object.keys(out).length === EXPORTS.length, '내놓는 이름 ' + EXPORTS.length + '개' + (EXPORTS.length ? ' — ' + EXPORTS.join(' · ') : ''));
  for(const row of judgeMute(mod)) r.push(row);
  return r;
}

const rows = judgeAll(MOD, SRC, HTML);
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); chk(ok, msg); });
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwSfx = api;', ''), null, null],
  ['소리 끄기를 안 봄', m => m.replace('if(on && !on()) return;', ''), null, null],
  ['때리기에 끄기를 안 넘김', m => m.replace('BONK_SND_POOL, charSound.on);', 'BONK_SND_POOL);'), null, null],
  ['뽀모도로 알림음까지 끔', m => m.replace("POMO_SND_SRC, 0.6, 1);", "POMO_SND_SRC, 0.6, 1, charSound.on);"), null, null],
  ['만들 때 던짐', m => m.replace('function createSfx(deps){', 'function createSfx(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm, fa, fh] of breaks){
  const m2 = fm ? fm(MOD) : MOD, a2 = fa ? fa(SRC) : SRC, h2 = fh ? fh(HTML) : HTML;
  const changed = m2 !== MOD || a2 !== SRC || h2 !== HTML;
  let rows2; try{ rows2 = judgeAll(m2, a2, h2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
