/* ═══ 💾 sim-ls-set.js — 작은 설정 저장 헬퍼(shared/ls-set.js · app.js 분리 M14) ═══════════════
   ・1절: 성공 · 값이 안 남는 환경 · setItem 이 던지는 환경 · 안내는 세션당 한 번
   ・3절: mutation test
   html 이 app.js 보다 먼저 싣는지 · app.js 가 만드는지는 smoke.js 가 html 차례대로 싣고 app.js 를 돌려 본다. */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for(const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, f.split('/').pop()]) if(fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const SRC = read('shared/ls-set.js');
if(!SRC){ say('  ? 원본 못 찾음: shared/ls-set.js'); process.exit(2); }
function build(src, mode){
  const store = {}, toasts = [], warns = [];
  const ls = { setItem: (k, v) => { if(mode === 'throw') throw new Error('quota'); if(mode !== 'drop') store[k] = v; }, getItem: (k) => (k in store ? store[k] : null) };
  const win = {};
  new Function('window', 'localStorage', 'console', 'module', src)(win, ls, { warn: (...a) => warns.push(a), log(){}, error(){} }, undefined);
  const mod = win.TwLsSet.createLsSet({ toast: (m) => toasts.push(m) });
  return { mod, store, toasts, warns };
}
say('§1 _lsSet');
{
  let b = build(SRC, 'ok');
  chk(b.mod._lsSet('tw.a', 5) === true && b.store['tw.a'] === '5' && b.toasts.length === 0, '남으면 true · 글자로 저장 · 안내 없음');
  b = build(SRC, 'drop');
  chk(b.mod._lsSet('tw.a', 1) === false && b.warns.length === 1 && b.toasts.length === 1, '★ setItem 이 던지지 않아도 값이 안 남으면 실패로 본다(왕복 확인) — 경고 + 안내');
  b = build(SRC, 'throw');
  chk(b.mod._lsSet('tw.a', 1) === false && b.toasts.length === 1, 'setItem 이 던지면 false · 안내');
  b.mod._lsSet('tw.b', 1); b.mod._lsSet('tw.c', 1);
  chk(b.toasts.length === 1 && b.warns.length === 3, '안내는 세션당 한 번 · 콘솔 경고는 매번');
  b = build(SRC, 'ok'); chk(b.mod._lsSet('tw.n', null) === true && b.store['tw.n'] === 'null', 'null · 0 도 글자로 남긴다');
}
say('§3 mutation test');
{
  const brk = (a, b) => { const m = SRC.replace(a, b); return m === SRC ? null : m; };
  const m1 = brk("if(localStorage.getItem(key) !== s) throw new Error('값이 남지 않음');", "");
  chk(!!m1 && build(m1, 'drop').mod._lsSet('k', 1) === true, '왕복 확인을 빼면 빨강');
  const m2 = brk("if(!_lsWarned){", "if(true){");
  chk(!!m2 && (() => { const b = build(m2, 'throw'); b.mod._lsSet('a', 1); b.mod._lsSet('b', 1); return b.toasts.length === 2; })(), '세션당 한 번 제한을 빼면 빨강');
}
say(''); say((fail ? '✗' : '✓') + ' 통과 ' + pass + ' · 실패 ' + fail); process.exit(fail ? 1 : 0);
