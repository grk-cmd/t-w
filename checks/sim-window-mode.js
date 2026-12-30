/* ═══ 🪟 sim-window-mode.js — 창 모드 정하기 · 활성 앱 판정(launcher/window-mode.js · app.js 분리 M22) ═══════════════
   ・1절: applyDesktopRunClass — 데스크탑이 아니면 아무 일 없음 · 화면을 보고 모드(run · launcher · creator · myhome) · runmode · config 클래스 · 바닥 · 그림자 · main 에 보내는 값
   ・2절: myHomeOpen — 런처 상태(launcher-state.js)의 깃발을 읽는다(이 모듈은 들지 않는다) · 오버레이 .on 이 곧 «마이홈이 떠 있다»
   ・3절: _applyActiveAppState — 상태 없음 · 누적(조건 · 상한) · 달성표 · 플랫폼 · 게이트(focus-gate.js 규칙) · 자기 창 · 펜 앱
   (4절 연결 글자 찾기는 #1221 에서 걷었다)
   ・5절: mutation test */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for(const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, f.split('/').pop()]) if(fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const stripC = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1 ');
const depPairs = (APP, mod, glob, create) => { const m = APP.match(new RegExp('const ' + mod + ' = ' + glob + '\\.' + create + '\\(\\{\\n([\\s\\S]*?)\\n\\}\\);')); return m ? m[1].split('\n').map(l => /^  ([\w$]+): (.+),$/.exec(l)).filter(Boolean).map(x => [x[1], x[2]]) : null; };
const SRC = read('launcher/window-mode.js'), APP = read('app.js'), HTML = read('desk-companion-prototype.html');
const GATE_SRC = read('focus/focus-gate.js'), LS_SRC = read('launcher/launcher-state.js');
if(!SRC || !APP || !HTML || !GATE_SRC || !LS_SRC){ say('  ? 원본 못 찾음'); process.exit(2); }
const mkLauncherState = () => { const w = {}; new Function('window', 'module', LS_SRC)(w, undefined); return w.TwLauncherState.createLauncherState(); };   // 진짜 런처 상태(앱 모드 · 마이홈 열림)
const FOCUS_GATE = (() => { const w = {}; new Function('window', 'module', GATE_SRC)(w, undefined); return w.TwFocusGate; })();   // 진짜 «창이 앞이면 안 잠듦» 규칙
function mkEl(){ const cl = new Set(); return { classList: { add: (c) => cl.add(c), remove: (c) => cl.delete(c), contains: (c) => cl.has(c), toggle: (c, on) => { on ? cl.add(c) : cl.delete(c); } } }; }
function build(src, o){
  o = o || {};
  const els = { launcher: mkEl(), myHomeOverlay: mkEl(), inviteOverlay: mkEl(), xmasOverlay: mkEl() }; const body = mkEl(); const sent = [];
  if(o.launcherOn) els.launcher.classList.add('on'); if(o.mhOn) els.myHomeOverlay.classList.add('on'); if(o.lobbyOn) els.inviteOverlay.classList.add('on'); if(o.xmasOn) els.xmasOverlay.classList.add('on');
  const doc = { getElementById: (i) => els[i] || null, body };
  const t = { now: 0 }; const log = [];
  const ls = mkLauncherState(); if(o.appMode) ls.setAppMode(o.appMode);
  const st = { creator: !!o.creator, gate: null, fig: !!o.fig, mob: !!o.mob, mobHere: o.mobHere === undefined ? !!o.mob : !!o.mobHere, last: 0, self: null, pen: null, secs: 0, chal: [], plat: undefined };
  const deps = { lectureFocus: { step: (l, i) => { st.lecIn = [l, i]; return !!st.lec; } }, launcherState: ls, creatorOpen: () => st.creator, desktopMode: o.desktop !== false, floor: { visible: true }, focusGate: FOCUS_GATE, setFocusGateSleep: (v) => { st.gate = v; },
    focusLevelMod: { _mobileOn: () => st.mob, _mobileCountsHere: () => st.mobHere, addFocusSeconds: (d) => { st.secs += d; } }, focusWindowMs: () => 1500, key: { castShadow: null }, mhStLayoutMod: { _mhStickerOverhang: () => 'EXTRA' },
    officeModeMod: { figureMode: () => st.fig }, seatStateMod: { lastActivity: () => st.last, lastAnyInput: () => st.last, setSelfAppActive: (v) => { st.self = v; }, setPenAppFocused: (v) => { st.pen = v; } },
    weeklyChal: { focusTick: (s, d) => { st.chal.push(d); st.chalState = s; }, setKeyPlatform: (p) => { st.plat = p; } } };
  const win = { companion: o.noCompanion ? undefined : { setConfigMode: (c, m, e) => sent.push([c, m, e]) } };
  const g = { window: win, document: doc, performance: { now: () => t.now }, FrameBudget: { castShadowFor: (r) => 'shadow:' + r }, companion: win.companion, module: undefined };
  const names = Object.keys(g);
  new Function(...names, src)(...names.map(n => g[n]));
  const mod = win.TwWindowMode.createWindowMode(deps);
  return { mod, ls, els, body, sent, st, t, deps, log };
}
say('§1 applyDesktopRunClass');
{
  let b = build(SRC, { desktop: false, launcherOn: true }); b.mod.applyDesktopRunClass();
  chk(b.sent.length === 0 && !b.body.classList.contains('config'), '데스크탑이 아니면 아무 일도 없다');
  b = build(SRC, {}); b.mod.applyDesktopRunClass();
  chk(b.body.classList.contains('runmode') && !b.body.classList.contains('config') && b.deps.floor.visible === false && b.deps.key.castShadow === 'shadow:true' && b.sent[0].join() === 'false,run,', '실행 화면 — runmode · 바닥 숨김 · 그림자 규칙 · main 에 (false, run)');
  b = build(SRC, { launcherOn: true }); b.mod.applyDesktopRunClass();
  chk(!b.body.classList.contains('runmode') && b.body.classList.contains('config') && b.deps.floor.visible === true && b.sent[0][0] === true && b.sent[0][1] === 'launcher', '런처 — config · 바닥 보임 · (true, launcher)');
  b = build(SRC, { creator: true }); b.mod.applyDesktopRunClass();
  chk(b.sent[0][1] === 'creator' && b.sent[0][0] === true, '생성기가 열려 있으면 creator(런처 여부와 무관)');
  b = build(SRC, { launcherOn: true, mhOn: true }); b.mod.applyDesktopRunClass();
  chk(b.sent[0][1] === 'myhome' && b.sent[0][2] === 'EXTRA', '★ 런처에서 마이홈이 떠 있으면(오버레이 .on) myhome · 넘친 스티커 값을 같이 보낸다');
  b = build(SRC, { mhOn: true }); b.mod.applyDesktopRunClass();
  chk(b.sent[0][1] === 'run', '실행 화면 안에서 연 마이홈은 창 크기를 안 키운다(run 그대로)');
  b = build(SRC, { launcherOn: true, lobbyOn: true }); b.mod.applyDesktopRunClass();
  chk(b.sent[0][1] === 'myhome' && b.sent[0][2] === null, '★ 런처에서 방 찾기 · 만들기(로비)가 떠 있으면 마이홈 크기 — 넘친 스티커 값은 마이홈일 때만');
  b = build(SRC, { launcherOn: true, xmasOn: true }); b.mod.applyDesktopRunClass();
  chk(b.sent[0][1] === 'myhome' && b.sent[0][2] === null, '★ 런처에서 🎄 크리스마스 창이 떠 있으면 마이홈 크기 — 넘친 스티커 값은 없음');
  b = build(SRC, { xmasOn: true }); b.mod.applyDesktopRunClass();
  chk(b.sent[0][1] === 'run', '  실행 화면 안에서 연 크리스마스 창은 run 그대로');
  b = build(SRC, { launcherOn: true, creator: true, mhOn: true }); b.mod.applyDesktopRunClass();
  chk(b.sent[0][1] === 'creator', '우선순위 — creator > myhome > launcher > run');
  b = build(SRC, { appMode: 'editseat' }); b.mod.applyDesktopRunClass();
  chk(!b.body.classList.contains('runmode') && b.sent[0][0] === false && b.sent[0][1] === 'run', '좌석 세팅 모드는 runmode 클래스를 안 켠다(창 모드는 run)');
  b = build(SRC, { noCompanion: true, launcherOn: true }); let th = null; try{ b.mod.applyDesktopRunClass(); }catch(e){ th = e; }
  chk(!th && b.body.classList.contains('config'), 'companion 이 없어도 던지지 않고 클래스는 정한다');
}
say('§2 myHomeOpen');
{
  const b = build(SRC, { launcherOn: true });
  chk(b.ls.myHomeOpen() === false && !('myHomeOpen' in b.mod) && !('setMyHomeOpen' in b.mod), '처음엔 닫힘 · 깃발은 런처 상태에 있다(이 모듈은 내놓지 않음)');
  b.ls.setMyHomeOpen(true); b.mod.applyDesktopRunClass();
  chk(b.sent[0][1] === 'myhome', '깃발만 켜져도(오버레이 확인 전) 런처에서는 myhome');
  const b2 = build(SRC, {}); b2.ls.setMyHomeOpen(true); b2.mod.applyDesktopRunClass();
  chk(b2.sent[0][1] === 'run', '런처가 아니면 깃발이 켜져도 run');
}
say('§3 _applyActiveAppState');
{
  let b = build(SRC, {}); b.mod._applyActiveAppState(null);
  chk(b.st.gate === null && b.st.self === null, '상태가 없으면 아무 일 없음');
  b = build(SRC, {}); b.t.now = 1000; b.st.last = 900;
  b.mod._applyActiveAppState({ hasAnyRegistered: true, isFocusedAppRegistered: true });
  chk(b.st.secs === 0 && b.st.gate === false, '첫 폴링은 누적 안 함(직전에 «활동 중» 이 아니었음) · 게이트 열림(등록 앱이 활성)');
  b.t.now = 2000; b.st.last = 1900;
  b.mod._applyActiveAppState({ hasAnyRegistered: true, isFocusedAppRegistered: true });
  chk(Math.abs(b.st.secs - 1) < 1e-9 && b.st.chal.length === 2 && Math.abs(b.st.chal[1] - 1) < 1e-9, '직전에 활동 중이고 입력이 최근이면 흐른 시간(1초)을 쌓는다 · 달성표는 «등록 앱이 활성이었나» 와 무관하게 입력이 최근이면 매 폴링 센다(첫 폴링 포함 2번)');
  b.t.now = 4000; b.st.last = 100;
  b.mod._applyActiveAppState({ hasAnyRegistered: true, isFocusedAppRegistered: true });
  chk(Math.abs(b.st.secs - 1) < 1e-9, '입력이 오래전이면(캐릭터가 idle) 안 쌓는다');
  b.t.now = 4000 + 31000; b.st.last = 34990;
  b.mod._applyActiveAppState({ hasAnyRegistered: true, isFocusedAppRegistered: true });
  chk(Math.abs(b.st.secs - 1) < 1e-9, '폴링이 30초 넘게 끊겼으면(dt ≥ 30) 건너뛴다');
  b = build(SRC, { fig: true }); b.t.now = 1000; b.st.last = 900; b.mod._applyActiveAppState({ hasAnyRegistered: false });
  b.t.now = 2000; b.st.last = 1900; b.mod._applyActiveAppState({ hasAnyRegistered: true, isFocusedAppRegistered: true });
  chk(b.st.secs === 0 && b.st.chal.length === 0 && b.st.gate === false, '★ 피규어 모드면 쌓지 않고 달성표도 안 센다 · 게이트는 늘 열림');
  b = build(SRC, {}); b.mod._applyActiveAppState({ hasAnyRegistered: false });
  chk(b.st.gate === true, '등록된 앱이 없으면 게이트 닫힘(잠듦)');
  b = build(SRC, {}); b.mod._applyActiveAppState({ hasAnyRegistered: true, isFocusedAppRegistered: false });
  chk(b.st.gate === true, '등록 앱이 있지만 지금 활성이 아니면 닫힘');
  b = build(SRC, { mob: true }); b.mod._applyActiveAppState({ hasAnyRegistered: false });
  chk(b.st.gate === false, '📱 폰이 켜져 있으면 게이트 열림');
  b = build(SRC, { mob: true }); b.t.now = 1000; b.st.last = 0; b.mod._applyActiveAppState({ hasAnyRegistered: false });
  b.t.now = 2000; b.mod._applyActiveAppState({ hasAnyRegistered: false });
  chk(Math.abs(b.st.secs - 1) < 1e-9, '📱 폰을 연결한 이 PC — PC 입력이 없어도 폰 시간이 쌓인다');
  b = build(SRC, { mob: true, mobHere: false }); b.t.now = 1000; b.st.last = 0; b.mod._applyActiveAppState({ hasAnyRegistered: false });
  b.t.now = 2000; b.mod._applyActiveAppState({ hasAnyRegistered: false });
  chk(b.st.secs === 0 && b.st.gate === false, '★ 폰을 연결하지 않은 PC — 게이트는 열려도(안 잠듦) 폰 시간은 안 쌓는다(계정의 PC 마다 쌓으면 곱절)');
  b = build(SRC, {}); b.mod._applyActiveAppState({ key: 'win:chrome.exe', isSelf: true, isPenApp: true, hasAnyRegistered: true, isFocusedAppRegistered: false });
  chk(b.st.plat === 'win' && b.st.self === true && b.st.pen === true && b.st.gate === null, '플랫폼 접두사 · 자기 창 · 펜 앱을 알린다 · 투게더워킹 창이 앞이면 게이트는 직전 값 그대로(focus-gate nextGateSleep null)');
  b = build(SRC, {}); b.mod._applyActiveAppState({ isSelf: true, hasAnyRegistered: true, isFocusedAppRegistered: true });
  chk(b.st.self === false && b.st.gate === false, '  자기를 포커싱 어플로 등록했으면 «등록 앱» 으로 본다(자기 창 아님 · 게이트 열림)');
  b = build(SRC, {}); b.mod._applyActiveAppState({ hasAnyRegistered: true, isFocusedAppRegistered: true });
  chk(b.st.plat === undefined && b.st.self === false && b.st.pen === false, '구버전 main(key · isSelf 없음)은 플랫폼을 안 정하고 자기 창 false');
}
say('§4 강의 듣는 중');
const lecRun = (src, o) => { const b = build(src, o); b.st.lec = true; const s = { hasAnyRegistered: false, lecture: { word: '인프런', sound: 'on' } }; b.t.now = 1000; b.st.last = -1e9; b.mod._applyActiveAppState(s); b.t.now = 2000; b.mod._applyActiveAppState(s); return b; };
{
  let b = lecRun(SRC, {});
  chk(Math.abs(b.st.secs - 1) < 1e-9 && b.st.gate === false, '★ 등록한 어플도 입력도 없지만 강의를 듣는 중이면 쌓이고 잠들지 않는다');
  chk(b.st.chal.length > 0 && b.st.chalState.lecture.word === '인프런', '  달성표도 센다 — 앞 창 상태를 그대로 넘긴다');
  chk(b.st.lecIn[0].sound === 'on' && b.st.lecIn[1].lastInput === -1e9 && b.st.lecIn[1].figure === false, '  판정에 강의 소식 · 마지막 입력 · 피규어 모드를 넘긴다');
  b.st.lec = false; b.t.now = 3000; b.mod._applyActiveAppState({ hasAnyRegistered: false }); b.t.now = 4000; b.mod._applyActiveAppState({ hasAnyRegistered: false });
  chk(Math.abs(b.st.secs - 1) < 1e-9 && b.st.gate === true && b.st.lecIn[0] === null, '  그만 들으면 바로 예전 판정(안 쌓임 · 잠듦) · 강의 소식이 없으면 null');
  b = lecRun(SRC, { mob: true });
  chk(Math.abs(b.st.secs - 1) < 1e-9, '★ 폰과 겹쳐도 한 번만 쌓는다');
}
say('§5 mutation test');
{
  const cut = (a, c) => { const m = SRC.replace(a, c); return m === SRC ? null : lecRun(m, {}); };
  const a = cut('const pcResting = pcNotFocusing && !lecOn;', 'const pcResting = pcNotFocusing;');
  chk(!!a && a.st.secs === 0, '강의를 «쓰는 중» 으로 안 보면 빨강');
  const c = cut('mobOn: mobOn || lecOn }', 'mobOn }');
  chk(!!c && c.st.gate === true, '강의 중 게이트를 안 열면 빨강');
  const d = cut('|| mobHere || lecOn;', '|| mobHere;');
  chk(!!d && d.st.secs === 0, '직전 상태에 강의를 안 넣으면 빨강');
}
{
  const brk = (a, c) => { const m = SRC.replace(a, c); return m === SRC ? null : m; };
  const m1 = brk("const mode = creatorOpen() ? 'creator' : ((showMyHomeSized || xmasSized) ? 'myhome' : (launcherOn ? 'launcher' : 'run'));", "const mode = creatorOpen() ? 'creator' : (launcherOn ? 'launcher' : 'run');");
  chk(!!m1 && (() => { const b = build(m1, { launcherOn: true, mhOn: true }); b.mod.applyDesktopRunClass(); return b.sent[0][1] === 'launcher'; })(), 'myhome 모드를 빼면 빨강');
  const m1x = brk("const xmasSized = !!(xmasOv && xmasOv.classList.contains('on')) && launcherOn;", "const xmasSized = false;");
  chk(!!m1x && (() => { const b = build(m1x, { launcherOn: true, xmasOn: true }); b.mod.applyDesktopRunClass(); return b.sent[0][1] === 'launcher'; })(), '크리스마스 창 크기 판정을 빼면 빨강');
  const m2 = brk("!notFocusingNow && dt>0 && dt<30;", "!notFocusingNow && dt>0;");
  chk(!!m2 && (() => { const b = build(m2, {}); b.t.now = 1000; b.st.last = 900; b.mod._applyActiveAppState({ hasAnyRegistered: true, isFocusedAppRegistered: true }); b.t.now = 35000; b.st.last = 34900; b.mod._applyActiveAppState({ hasAnyRegistered: true, isFocusedAppRegistered: true }); return b.st.secs > 30; })(), 'dt 상한(30초)을 빼면 빨강');
  const m3 = brk("if(!desktopMode) return;", "");
  chk(!!m3 && (() => { const b = build(m3, { desktop: false, launcherOn: true }); b.mod.applyDesktopRunClass(); return b.sent.length === 1; })(), '데스크탑 확인을 빼면 빨강');
  const m4 = brk("{ figureMode: officeModeMod.figureMode(), mobOn: mobOn || lecOn }", "{ figureMode: false, mobOn: mobOn || lecOn }");
  chk(!!m4 && (() => { const b = build(m4, { fig: true }); b.mod._applyActiveAppState({ hasAnyRegistered: false }); return b.st.gate === true; })(), '피규어 모드 게이트를 빼면 빨강');
  const m6 = brk("  _focusWasActive = !!(state.hasAnyRegistered && state.isFocusedAppRegistered) || mobHere || lecOn;", "  _focusWasActive = !!(state.hasAnyRegistered && state.isFocusedAppRegistered) || mobOn;");
  const m6b = m6 && m6.replace("  const notFocusingNow = mobHere ? false : pcResting;", "  const notFocusingNow = mobOn ? false : pcResting;");
  chk(!!m6b && m6b !== m6 && (() => { const b = build(m6b, { mob: true, mobHere: false }); b.t.now = 1000; b.st.last = 0; b.mod._applyActiveAppState({ hasAnyRegistered: false }); b.t.now = 2000; b.mod._applyActiveAppState({ hasAnyRegistered: false }); return b.st.secs > 0; })(), '폰 시간을 계정의 모든 PC 에서 쌓으면(mobOn) 빨강');
}
say(''); say((fail ? '✗' : '✓') + ' 통과 ' + pass + ' · 실패 ' + fail); process.exit(fail ? 1 : 0);
