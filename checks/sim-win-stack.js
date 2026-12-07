/* ═══ 🪟 sim-win-stack.js — 🪟 창 겹침 모듈 구조 (2026-10-14 신설 · 앱 FSD 42번) ═══════════════
   app.js 의 창 겹침 구역 본문 을 parts/shared/win-stack.js 로 옮겼다(글자 그대로 · 바뀐 줄 0 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(창 겹침 검사들).
   여기서는 모듈 모양을 본다(app.js 연결 · html 순서 글자 찾기는 #1221 에서 걷었다).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(_escEditable · bringWinToFront · escRegisterWindow)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · win-stack.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = read('app.js'), HTML = read('desk-companion-prototype.html');
if(!SRC || !HTML){ say('  ? 원본 못 찾음 — app.js · desk-companion-prototype.html'); process.exit(2); }
const MOD = ["win-stack.js","parts/shared/win-stack.js","app/parts/shared/win-stack.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — win-stack.js'); process.exit(2); }

const FN_DEPS = ["backToLauncher"];
const VAL_DEPS = [];
const GET_DEPS = ["closers"];
const SET_DEPS = [];
const EXPORTS = ["closeAll","_escEditable","bringWinToFront","escRegisterWindow"];

/* 아무 이름 · 아무 부름이나 받아 주는 가짜 — 만들 때 하는 일(버튼 연결 · 저장값 읽기)이 던지지 않는지만 본다.
   then 도 받는다 — 만들 때 부르는 서버 요청(.then 잇기)이 던지지 않게(풀리지는 않는다) */
function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? (() => P) : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true });
  return P;
}
function build(src, over){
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
    src + '\nreturn window.TwWinStack;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  return api.createWinStack(Object.assign(deps, over || {}));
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
say('── 2-2. 모두 닫기(closeAll) — 실제로 굴린다');
/* 가짜 창 둘(ESC 스택에 태운 것) + 표의 창들. 닫는 길마다 «닫힘 · 안 닫힘 · 던짐» 을 흉내낸다 */
function behave(mod){
  const log = [], warns = [], r = {};
  const old = console.warn; console.warn = (...a) => { warns.push(a.map(String).join(' ')); };
  try{
    const mkWin = (key, mode) => { const w = { key, open: true, el: {}, isOpen: () => w.open, close: () => { log.push('esc:' + key); if(mode === 'throw') throw new Error('x'); if(mode !== 'stuck') w.open = false; } }; return w; };
    const row = (key, mode, startOpen = true) => { const c = { key, open: startOpen, isOpen: () => c.open, close: () => { log.push('row:' + key); if(mode === 'throw') throw new Error('x'); if(mode !== 'stuck') c.open = false; } }; return c; };
    const run = (winModes, rowSpecs) => {
      log.length = 0; warns.length = 0;
      const rows = rowSpecs.map(([k, m, o]) => row(k, m, o));
      const api = build(mod, { closers: () => rows, backToLauncher: () => { log.push('launcher'); } });
      winModes.forEach(([k, m]) => api.escRegisterWindow(mkWin(k, m)));
      const stuck = api.closeAll();
      return { stuck, log: log.slice(), warns: warns.slice(), rows };
    };
    const a = run([['A'], ['B']], [['chat'], ['gacha', null, false], ['creator']]);
    r.all = a.stuck.length === 0 && a.log.join() === 'esc:B,esc:A,row:chat,row:creator,launcher' && a.warns.length === 0;   // 꼭대기(나중에 연 것)부터 · 안 열린 창은 건드리지 않음 · 런처가 맨 끝
    const b = run([['A', 'stuck'], ['B']], [['chat', 'stuck'], ['gacha'], ['creator', 'throw']]);
    const top = run([['A'], ['B', 'throw'], ['C', 'stuck']], []);   // 꼭대기(C 안 닫힘 · B 던짐) 아래의 A 도 닫힌다
    r.belowClosed = top.log.includes('esc:A') && top.stuck.includes('C') && top.stuck.includes('B') && !top.stuck.includes('A') && top.warns.length >= 2;
    r.loud = b.stuck.join() === 'A,chat,creator' || b.stuck.join() === 'chat,creator,A' || (b.stuck.includes('chat') && b.stuck.includes('creator') && b.stuck.includes('A'));
    r.loudWarn = b.warns.length >= 3 && b.warns.every(w => /모두 닫기/.test(w));
    r.goesOn = b.log.includes('row:gacha') && b.log[b.log.length - 1] === 'launcher' && b.rows[1].open === false;   // 한 창이 못 닫혀도 나머지는 닫힌다 · 런처는 늘 끝에
    const c = run([], [['chat']]);
    r.noStack = c.log.join() === 'row:chat,launcher';
  }finally{ console.warn = old; }
  return r;
}
{
  const R = behave(MOD);
  chk(R.all, '열린 창만 닫는다 — ESC 스택은 꼭대기부터 · 표의 창은 열려 있는 것만 · 런처로 돌아가기가 맨 끝');
  chk(R.loud && R.loudWarn, '★ 닫히지 않거나 던진 창은 조용히 넘기지 않는다 — 경고하고 돌려주는 key 목록에 든다');
  chk(R.goesOn && R.belowClosed, '  한 창이 못 닫혀도 나머지는 계속 닫고 런처로 돌아간다 — ESC 스택 꼭대기가 던지거나 안 닫혀도 그 아래 창이 닫힌다');
  chk(R.noStack, '  ESC 스택에 태운 창이 없어도 돈다');
}
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwWinStack = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createWinStack(deps){', 'function createWinStack(deps){ throw new Error("mutation");'), null, null],
];
{
  const br = (from, to) => MOD.includes(from) ? behave(MOD.replace(from, to)) : null;
  const b1 = br("try{ backToLauncher(); }catch(e){", "try{ }catch(e){");
  chk(b1 && !b1.all, 'mutation test — 런처로 돌아가기를 빼면 빨강');
  const b2 = br("console.warn('[창] 모두 닫기 — ' + w.key + ' 이(가) 닫히지 않았어요'); skip.add(w.key); stuck.push(w.key); }", "skip.add(w.key); }");
  chk(b2 && !b2.loud, 'mutation test — 닫히지 않은 ESC 창을 경고 없이 넘기면 빨강');
  const b5 = br("skip.add(w.key); stuck.push(w.key); continue; }", "break; }");
  chk(b5 && !b5.belowClosed, 'mutation test — 꼭대기 창이 던졌을 때 멈추면(아래 창이 열린 채 남음) 빨강');
  const b3 = br("    if(still){ console.warn('[창] 모두 닫기 — ' + c.key + ' 이(가) 닫히지 않았어요'); stuck.push(c.key); }", "");
  chk(b3 && !b3.loud, 'mutation test — 닫았는데 열려 있는 표의 창을 못 알아채면 빨강');
  const b4 = br("if(!open) return;\n    try{ c.close(); }", "try{ c.close(); }");
  chk(b4 && !b4.all, 'mutation test — 안 열린 창까지 닫으면 빨강');
}
for(const [name, fm, fa, fh] of breaks){
  const m2 = fm ? fm(MOD) : MOD, a2 = fa ? fa(SRC) : SRC, h2 = fh ? fh(HTML) : HTML;
  const changed = m2 !== MOD || a2 !== SRC || h2 !== HTML;
  let rows2; try{ rows2 = judgeAll(m2, a2, h2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
