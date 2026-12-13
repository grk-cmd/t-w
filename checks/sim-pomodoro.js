/* ═══ 🍅 sim-pomodoro.js — 포커스 기록창 뽀모도로 (2026-10-02 · 시안 A안 확정 · 지정 알림음 beep-alarm) ═══════════════
   [무엇을 지키나] 포커스 기록창 [누적기록][🍅 뽀모][👑 달성표] — 🍅 를 누르면 달성표와 같은 자리에 서랍이 열린다.
   ・1절: 마크업 · 서랍은 #focusLogWin 안(클릭 통과 영역 · 드래그 · clampWin 이 그대로 먹는다)
   ・2절: 동작 · 실제 함수(_pomoStartPhase · _pomoAdvance · _pomoTick · _pomoShowText · _pomoLeftMs)를 떼어 시계를 돌려 본다.
   (마크업 · CSS · 배선 글자 절은 #1221 3단계에서 걷었다 · 서랍 · 버튼 흐름은 sim-pomodoro-module 이 굴려 본다)
   [실행] pomodoro.js · desk-companion-prototype.html 이 있는 폴더에서.
   ※ 🍅 뽀모 본체는 parts/focus/pomodoro.js 로 옮겼다(앱 FSD 6번) · _pomo* 함수는 그 파일에서 찾는다. */
'use strict';
const fs = require('fs');
const HTML = fs.readFileSync('desk-companion-prototype.html', 'utf8');
let PM = null; try{ PM = fs.readFileSync('pomodoro.js', 'utf8'); }catch(_){ console.log('  ? 원본 못 찾음 — pomodoro.js'); process.exit(2); }

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const grabFn = (name, src) => { const i = src.indexOf('function ' + name + '('); if(i < 0) return ''; let k = src.indexOf('{', i), d = 0; for(; k < src.length; k++){ if(src[k] === '{') d++; else if(src[k] === '}' && --d === 0) return src.slice(i, k + 1); } return ''; };
say('── 1. 마크업 · 서랍은 창 안(클릭 통과 영역)');
{
  const iW = HTML.indexOf('<div id="focusLogWin">'), iD = HTML.indexOf('<div id="pomoDrawer">'), iM = HTML.indexOf('<!-- 🏠 마이홈', iW);
  chk(iW > 0 && iD > iW && (iM < 0 || iD < iM), '서랍(#pomoDrawer)은 #focusLogWin 안 — 새 창이 아니다(드래그·clampWin·통과 목록이 그대로 먹는다)');
}

say('── 2. 동작');
{
  const env = { now: 1e12, toasts: [], pushes: 0, plays: 0, ls: {} };
  const fns = ['_pomoClampMin','_pomoSaveCfg','_pomoSaveRun','_pomoPhaseMs','_pomoLeftMs','_pomoFmt','_pomoShowText','_pomoStartPhase','_pomoChime','_pomoAdvance','_pomoTick'].map(n => grabFn(n, PM)).join('\n');
  const T = new Function('env', `
    const Date = { now: () => env.now };
    const pomoStore = { set:(k,v)=>{ env.ls[k]=String(v); return true; }, get:(k)=>env.ls[k] ?? null, remove:(k)=>{ delete env.ls[k]; return true; } };
    var _pomoStarted = true;
    const toast = (m) => env.toasts.push(m);
    const _focusShowPush = () => { env.pushes++; };
    const _pomoRender = () => {};
    const _pomoSnd = { play: () => { env.plays++; } };
    var POMO_KEY = 'tw.pomo', POMO_RUN_KEY = 'tw.pomoRun';
    var _pomoCfg = { preset:'25', f:25, s:5, l:15, every:4, auto:true, sound:true };
    var _pomoRun = null;
    ${fns}
    return { cfg: () => _pomoCfg, run: () => _pomoRun, set: (r) => { _pomoRun = r; },
             start: _pomoStartPhase, adv: _pomoAdvance, tick: _pomoTick, left: _pomoLeftMs, fmt: _pomoFmt, show: _pomoShowText, clamp: _pomoClampMin };
  `)(env);
  const MIN = 60 * 1000;
  T.start('focus', false);
  chk(T.run().phase === 'focus' && T.left() === 25 * MIN && env.ls['tw.pomoRun'], '시작 → 집중 25분 · 진행 상태가 저장된다(재시작해도 이어짐)');
  chk(T.fmt(T.left()) === '25:00' && T.fmt(61 * 1000) === '01:01' && T.fmt(500) === '00:01', '시간 표시 mm:ss(남은 초는 올림 — 0:00 이 먼저 뜨지 않게)');
  env.now += 18 * MIN;
  chk(T.show() === '🍅 집중 7분', '머리 위 문구 «🍅 집중 7분»(분 단위 · 1분에 한 번 나가므로)');
  env.now += 7 * MIN; T.tick();
  chk(T.run().phase === 'short' && T.run().done === 1 && T.left() === 5 * MIN, '집중 끝 → 짧은 휴식 5분 · 한 바퀴 셈');
  chk(env.plays === 1 && env.toasts.length === 1 && env.pushes === 1, '끝날 때 소리 한 번 · 알림 한 번 · 머리 위 문구 즉시 갱신');
  chk(T.show() === '☕ 휴식 5분', '휴식 중 문구 «☕ 휴식 5분»');
  for(let i = 0; i < 3; i++){ env.now = T.run().endAt; T.tick(); env.now = T.run().endAt; T.tick(); }
  /* 지금: 집중 4번째가 끝나고 긴 휴식이어야 한다 — 위 루프는 휴식→집중→(집중 끝) 을 세 번 */
  chk(T.run().phase === 'long' && T.run().done === 4 && T.left() === 15 * MIN, '★ 4바퀴째 집중이 끝나면 긴 휴식 15분');
  env.now = T.run().endAt; T.tick();
  chk(T.run().phase === 'focus' && T.run().done === 0 && !T.run().paused, '긴 휴식 끝 → 새 사이클(바퀴 0) · 자동 시작');
  T.cfg().auto = false;
  env.now = T.run().endAt; T.tick(); env.now = T.run().endAt; T.tick();
  chk(T.run().phase === 'focus' && T.run().paused === true && T.left() === 25 * MIN, '「자동 시작」 꺼짐 → 휴식 끝에서 멈춘 채 다음 집중 대기');
  env.now += 60 * MIN; T.tick();
  chk(T.run().paused && T.left() === 25 * MIN, '멈춘 동안에는 시간이 흐르지 않는다');
  chk(T.show() === '🍅 일시정지', '멈춤 문구 «🍅 일시정지»');
  T.cfg().auto = true; T.cfg().sound = false; const p0 = env.plays;
  T.set(null); T.start('focus', false); env.now = T.run().endAt; T.tick();
  chk(env.plays === p0, '「끝날 때 소리」 꺼짐 → 안 울린다');
  /* 오래 꺼져 있다 켜짐 — 끝난 지 한참(다음 구간 길이보다 더) 지났으면 몰아서 울리지 않고 멈춘 채 새 집중 */
  T.cfg().sound = true; T.set(null); T.start('focus', false); const p1 = env.plays;
  env.now = T.run().endAt + 3 * 60 * MIN; T.tick();
  chk(T.run().phase === 'focus' && T.run().paused && T.run().done === 0 && env.plays === p1 + 1, '★ 몇 시간 뒤 켜짐 → 한 번만 알리고 멈춘 채 새 집중(지난 구간을 몰아서 울리지 않음)');
  chk([T.show(), '🍅 집중 180분', '☕ 휴식 90분'].every(t => t.length <= 12), '머리 위 문구는 최대값도 12자 안(customStatus.text)');
  chk(T.clamp('0', 1, 180, 25) === 25 && T.clamp('999', 1, 180, 25) === 25 && T.clamp('45', 1, 180, 25) === 45 && T.clamp('abc', 1, 8, 4) === 4, '직접 입력 범위 밖·글자는 받지 않는다(이전 값 유지)');
  T.set(null);
  chk(T.show() === '' && T.left() === 0, '안 돌 때 → 빈 문구(머리 위는 예전 «오늘 H:MM» 그대로)');
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
