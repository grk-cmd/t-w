/* sim-storage-flush.js — 이 PC 에만 두는 값(localStorage)을 디스크로 내리기(#1454)
   오늘 포커스 기록(tw.focusTodaySec)은 localStorage 에만 있다. Chromium 은 모았다가 나중에 쓰므로, 정상 종료 없이 끝나면 아직 안 쓴 값이 사라진다.
   main.js 에서 함수를 이름으로 떼어 가짜 app · 창 · session 위에서 돌린다.
   ・1절: _exitNow — 타이머를 내리고 → flushStorageData → 창 destroy → exit(0) 순서 · flushStorageData 가 던져도 끝까지 간다
   ・2절: _startStorageFlush — 1분(STORAGE_FLUSH_MS) 마다 flushStorageData · 두 번 불러도 타이머 하나 · createWindow 가 부른다
   ・3절: before-quit — 붙잡지 않은 끄기에서 타이머를 내린다(붙잡으면 아직 안 내린다)
   ・4절: mutation test
   [실행] 저장소 루트에서 node checks/run.js sim-storage-flush */
'use strict';
const fs = require('fs');
const path = require('path');

const MAIN0 = [path.join(__dirname, 'main.js'), path.join(__dirname, '..', 'apps', 'desktop', 'main.js')]
  .map(f => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } }).find(Boolean);
if(!MAIN0){ console.log('  ? 원본 못 찾음 — main.js'); process.exit(2); }

let pass = 0, fail = 0, quiet = false, qfail = 0;
const say = (s) => { if(!quiet) console.log(s); };
const chk = (ok, msg) => { if(quiet){ if(!ok) qfail++; return; } ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };

function fnText(src, name){
  const i = src.search(new RegExp('^function ' + name + '\\(', 'm'));
  if(i < 0) return null;
  const j = src.indexOf('\n}\n', i);
  return j < 0 ? null : src.slice(i, j + 2);
}
function constLine(src, name){ return (src.match(new RegExp('^const ' + name + ' = .*$', 'm')) || [])[0] || null; }

/* 가짜 무대 — 부른 것을 차례로 적는다. 이 검사가 모르는 이름(다른 타이머 · 업데이트 · 훅)은 main.js 의 try 가 삼킨다 */
function stage(src, o){
  o = o || {};
  const names = ['_flushStorage', '_startStorageFlush', '_exitNow', '_destroyAllWindows'];
  const parts = names.map(n => fnText(src, n));
  const ms = constLine(src, 'STORAGE_FLUSH_MS');
  const bqAt = src.indexOf("app.on('before-quit'");
  const bq = bqAt < 0 ? null : src.slice(bqAt, src.indexOf('\n', bqAt));
  if(parts.some(p => !p) || !ms || !bq) return null;
  const E = { calls: [], intervals: [], seq: 0, wins: [] };
  const app = { exit: (c) => E.calls.push('exit ' + c), on: (ev, fn) => { if(ev === 'before-quit') E.bq = fn; } };
  const session = { defaultSession: { flushStorageData: () => { E.calls.push('flush'); if(o.flushThrows) throw new Error('x'); } } };
  const setInterval = (fn, t) => { const id = 100 + (++E.seq); E.intervals.push({ id, fn, t }); E.calls.push('interval ' + t); return id; };
  const clearInterval = (id) => { E.calls.push('clear ' + id); E.intervals = E.intervals.filter(x => x.id !== id); };
  const BrowserWindow = { getAllWindows: () => E.wins };
  const quitHold = { beforeQuit: () => !!E.hold };
  const api = new Function('app', 'session', 'setInterval', 'clearInterval', 'BrowserWindow', '_quitHold',
    ms + '\nlet _storageFlushTimer = null, _cursorWatchTimer = null, _resTimer = null;\nconst sysinput = { stopGlobalHooks(){} }, _updateRecheck = { stop(){} }, _flushLauncherPos = () => {};\n' + parts.join('\n') + '\n' + bq +
    '\nreturn { MS: STORAGE_FLUSH_MS, exitNow: _exitNow, start: _startStorageFlush, timer: () => _storageFlushTimer, set(v){ _storageFlushTimer = v; } };')(
    app, session, setInterval, clearInterval, BrowserWindow, quitHold);
  return Object.assign(E, api);
}
const fakeWin = (E, dead) => ({ isDestroyed: () => !!dead, destroy: () => E.calls.push('destroy') });

function judge(MAIN){
  say('── 1. _exitNow — 창을 없애기 전에 localStorage 를 내린다');
  {
    const E = stage(MAIN);
    chk(!!E, 'main.js 에서 _exitNow · _startStorageFlush · before-quit 를 떼어 돌릴 수 있다');
    if(!E) return;
    E.wins = [fakeWin(E), fakeWin(E, true)];
    E.set(42);
    E.exitNow();
    const c = E.calls.join();
    chk(c === 'clear 42,flush,destroy,exit 0', '타이머 내림 → flushStorageData → 살아 있는 창 destroy → exit(0) (' + c + ')');
    chk(E.timer() === null, '  타이머 변수도 비운다');
  }
  {
    const E = stage(MAIN, { flushThrows: true }); if(!E) return;
    E.wins = [fakeWin(E)];
    let threw = false;
    try{ E.exitNow(); }catch(_){ threw = true; }
    chk(!threw && E.calls.join() === 'flush,destroy,exit 0', '  flushStorageData 가 던져도 창 destroy · exit(0) 까지 간다 (' + E.calls.join() + ')');
  }

  say('── 2. 켜져 있는 동안 1분마다');
  {
    const E = stage(MAIN); if(!E) return;
    chk(E.MS === 60 * 1000, '간격은 상수 하나 — STORAGE_FLUSH_MS 60초 (' + E.MS + ')');
    E.start();
    chk(E.intervals.length === 1 && E.intervals[0].t === E.MS && E.timer() === E.intervals[0].id, '_startStorageFlush — 60초 타이머 하나를 건다');
    E.start();
    chk(E.intervals.length === 1, '  두 번 불러도(맥에서 창을 다시 열 때) 타이머는 하나');
    E.calls.length = 0; E.intervals[0].fn(); E.intervals[0].fn();
    chk(E.calls.join() === 'flush,flush', '  타이머가 돌 때마다 flushStorageData (' + E.calls.join() + ')');
  }
  {
    const cw = fnText(MAIN, 'createWindow') || '';
    chk(/^\s*_startStorageFlush\(\);/m.test(cw), 'createWindow 가 _startStorageFlush() 를 부른다');
  }

  say('── 3. before-quit — 타이머를 내린다');
  {
    const E = stage(MAIN); if(!E) return;
    E.start(); const id = E.timer();
    E.hold = true; try{ E.bq({ preventDefault(){} }); }catch(_){}
    chk(E.timer() === id, '저장을 기다리느라 붙잡은 끄기에서는 아직 안 내린다');
    E.hold = false; E.calls.length = 0;
    try{ E.bq({ preventDefault(){} }); }catch(_){}
    chk(E.timer() === null && E.calls.includes('clear ' + id), '붙잡지 않은 끄기 — 타이머를 내리고 변수를 비운다 (' + E.calls.join() + ')');
  }
}

judge(MAIN0);

say('── 4. mutation test');
const BREAKS = [
  ['  _flushStorage();   // 창을 없애기 전에', '  0;   // 창을 없애기 전에', '_exitNow 가 flushStorageData 를 안 부름(옛 코드)'],
  ['  _flushStorage();   // 창을 없애기 전에 localStorage 를 디스크로 — 알리기만 하고 기다리지 않는다\n  _destroyAllWindows();',
    '  _destroyAllWindows();\n  _flushStorage();', '창을 없앤 뒤에 내림'],
  ['  try{ session.defaultSession.flushStorageData(); }catch(_){}', '  session.defaultSession.flushStorageData();', 'flushStorageData 를 try 로 안 감쌈'],
  ['  try{ if(_storageFlushTimer){ clearInterval(_storageFlushTimer); _storageFlushTimer = null; } }catch(_){}\n', '', '_exitNow 가 타이머를 안 내림'],
  ['const STORAGE_FLUSH_MS = 60 * 1000;', 'const STORAGE_FLUSH_MS = 5 * 60 * 1000;', '간격을 바꿈'],
  ['  if(_storageFlushTimer) return;\n', '', '두 번 부르면 타이머가 둘'],
  ['  _startStorageFlush();               // 1분마다', '  0;               // 1분마다', 'createWindow 가 타이머를 안 검'],
  [' if(_storageFlushTimer){ clearInterval(_storageFlushTimer); _storageFlushTimer = null; } try { _updateRecheck.stop(); }', ' try { _updateRecheck.stop(); }', 'before-quit 가 타이머를 안 내림'],
];
const caught = [];
for(const [from, to, what] of BREAKS){
  if(MAIN0.indexOf(from) < 0){ chk(false, '깨 볼 글을 못 찾음 — ' + what); continue; }
  quiet = true; qfail = 0;
  try{ judge(MAIN0.split(from).join(to)); }catch(_){ qfail++; }
  quiet = false;
  caught.push([what, qfail]);
}
const missed = caught.filter(([, n]) => n === 0).map(([w]) => w);
chk(caught.length === BREAKS.length && !missed.length, 'mutation test ' + BREAKS.length + '가지를 다 잡는다' + (missed.length ? ' — 못 잡음: ' + missed.join(' · ') : ''));

console.log(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
