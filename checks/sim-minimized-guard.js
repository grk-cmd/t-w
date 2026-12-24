/* ═══ sim-minimized-guard.js — 최소화한 동안 클릭 회복 장치(유령 감시 · ⓕ · ⓖ · 사다리 · 펜 감시)가 쉬는가 ═══
   자리 캐시와 UI 사각형은 최소화해도 그대로 남는다. 안 가르면 게임 중 안 보이는 마이홈 자리에서 클릭 받기를 켰다 끈다.
   main.js 의 함수를 떼어 진짜 click-through-policy.js 와 이어 돌린다.
   ・1절: 최소화 — 다섯 장치가 아무것도 안 한다 · 펜 활동 감지는 그대로
   ・2절: 창이 보이면 예전처럼 돈다 · 다시 열면 0.4초 기준을 처음부터 센다
   ・3절: mutation test
   [실행] node checks/run.js sim-minimized-guard */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (...names) => { for(const f of names) for(const d of [__dirname, process.cwd()]){ try{ return fs.readFileSync(path.join(d, f), 'utf8'); }catch(_){} } return null; };
const MAIN = read('main.js'), POLSRC = read('click-through-policy.js', 'app/parts/launcher/click-through-policy.js', 'parts/launcher/click-through-policy.js');
if(!MAIN || !POLSRC){ say('  ? 원본 못 찾음 — main.js · click-through-policy.js'); process.exit(2); }
const pm = { exports: {} }; new Function('window', 'module', POLSRC)(undefined, pm);
const POL = pm.exports;

const FNS = ['_ptOnOverlayWindow', '_mainWinShown', '_ptOnOurUI', '_ptOnOtherSeat', '_guardGhostPassthrough', '_guardStaleCapture', '_guardForeignInput', '_fgnRecall', '_checkCursorNearChar'];
const CONSTS = ['GHOST_MS', 'GHOST_MS_PLAIN', 'GHOST_REPOKE_MS', 'GHOST_MAX_POKES', 'PEN_REPOKE_MS'];
function build(src){
  const grab = (n) => { const m = src.match(new RegExp('function ' + n + '\\([^)]*\\)\\{[\\s\\S]*?\\n\\}')); if(!m) throw new Error(n + ' 못 찾음'); return m[0]; };
  const cst = (n) => { const m = src.match(new RegExp('const ' + n + '\\s*=\\s*[^;]+;')); if(!m) throw new Error(n + ' 못 찾음'); return m[0]; };
  const down = src.match(/const _onGlobalMouseDown = \(e\) => \{[\s\S]*?\n  \};/);
  if(!down) throw new Error('_onGlobalMouseDown 못 찾음');
  const env = { now: 100000, min: false, focused: false, pt: { x: 700, y: 400 }, pokes: [], clicks: [], recalls: 0, pen: 0 };
  const mainWindow = { isDestroyed: () => false, isVisible: () => true, isMinimized: () => env.min, isFocused: () => env.focused,
    webContents: { send: (ch, p) => { if(ch === 'companion:globalClick') env.clicks.push(p); } } };
  /* 안 보이는 마이홈: 실행 화면 1920x1028 가운데 사각형 · 캐릭터는 오른쪽 아래 */
  const body = `
    const Date = { now: () => env.now }, screen = { getCursorScreenPoint: () => env.pt }, setTimeout = () => 0;
    const lastForeignWindow = null, lastActiveState = {}, RENDERER_STALL_MS = ClickPolicy.RENDERER_STALL_MS, PEN_MOVE_MIN_PX = 3;
    let _isConfigMode = false, _lastIgnoreRequested = true, _penAppActive = false, _penMouseNearChar = false, _fwdApplied = true;
    let _mainWinScreenBounds = { x: 0, y: 0, width: 1920, height: 1028 }, _lastCharBounds = { x: 1700, y: 850, r: 110 }, _lastCharBoundsAt = env.now;
    let _lastRegions = [{ x: 400, y: 200, w: 900, h: 600 }], _lastOtherSeats = [], _rendererMoveAge = 5000;
    let _ghostSince = 0, _ghostPokedAt = 0, _ghostPokes = 0, _fwdLastPt = null, _fwdFiredAt = 0, _fgnDeferAt = 0, _hitWhyAt = 0, _lastHitWhy = '';
    let _penRepokeAt = 0, _penRepokePt = null;
    const _sendHitTest = (p) => env.pokes.push(p), _reapplyIgnoreMouse = () => { env.recalls++; }, _applyForwardOnly = () => {}, _forwardFor = () => _fwdApplied;
    const _diagLog = () => {}, _fdLog = () => {}, _reportCursorActivity = () => { env.pen++; };
    ${CONSTS.map(cst).join('\n')}
    ${FNS.map(grab).join('\n')}
    ${down[0]}
    return { ghost: () => _guardGhostPassthrough(0), stale: _guardStaleCapture, foreign: _guardForeignInput, pen: _checkCursorNearChar, click: _onGlobalMouseDown,
      set: (o) => { if('ignore' in o) _lastIgnoreRequested = o.ignore; if('penApp' in o) _penAppActive = o.penApp; _lastCharBoundsAt = env.now; } };`;
  return { env, api: new Function('env', 'mainWindow', 'ClickPolicy', body)(env, mainWindow, POL) };
}

/* 장치마다 «일할 조건» 을 만들어 한 번 돌리고, 일했는지를 돌려준다 */
const RUNS = {
  '유령 감시': (h) => { h.api.ghost(); h.env.now += 500; h.api.ghost(); return h.env.pokes.length > 0; },
  'ⓕ 굳은 클릭받기 회수': (h) => { h.api.set({ ignore: false }); h.api.stale(); h.env.now += 500; h.env.pt = { x: 900, y: 500 }; h.api.stale(); return h.env.recalls > 0; },
  'ⓖ 다른 앱 키 입력': (h) => { h.api.set({ ignore: false }); h.api.foreign('key'); return h.env.recalls > 0; },
  'ⓖ 다른 앱 클릭': (h) => { h.api.set({ ignore: false }); h.env.pt = { x: 60, y: 60 }; h.api.foreign('click'); return h.env.recalls > 0; },
  '회복 사다리': (h) => {
    h.api.click({ x: 1, y: 1, button: 1 });
    const p = h.env.clicks[0], k = (stage) => POL.kickStep({ ignoreSent: true, offOverlay: p.offOverlay, onUI: p.onUI, penApp: false, now: 1e6, lastKickAt: 0, lastMoveSeen: 1, lastPokeAt: 0, stage }).act;
    return k(0) === 'rearm' || k(2) === 'probe';
  },
  '펜 앱 커서 감시': (h) => { h.api.set({ penApp: true }); h.api.pen(); return h.env.pokes.length > 0; },
};
const worked = (src, name, min) => { const h = build(src); h.env.min = min; return RUNS[name](h); };

say('── 1. 최소화 중에는 쉰다');
for(const n of Object.keys(RUNS)) chk(worked(MAIN, n, true) === false, '★ ' + n);
{
  const h = build(MAIN); h.env.min = true; h.api.set({ penApp: true }); h.api.pen();
  chk(h.env.pen === 1, '  펜 활동 감지(포커스 기록)는 최소화 중에도 돈다');
  h.env.min = false; h.api.pen();
  chk(h.env.pokes.length === 1, '  펜 앱 — 다시 열면 바로 묻는다');
}

say('── 2. 창이 보이면 예전처럼 돈다');
for(const n of Object.keys(RUNS)) chk(worked(MAIN, n, false) === true, n);
{
  const h = build(MAIN);
  h.env.min = true; for(let i = 0; i < 20; i++){ h.api.ghost(); h.env.now += 500; }
  h.env.min = false; h.api.ghost();
  chk(h.env.pokes.length === 0, '  최소화 중 머문 시간은 안 센다');
  h.env.now += 500; h.api.ghost();
  chk(h.env.pokes.length === 1, '★ 다시 열고 0.4초가 지나면 유령 감시가 돈다');
}

say('── 3. mutation test');
const BREAKS = [
  ['최소화를 안 가름', '  if(!_mainWinShown()) return false;\n', '', ['유령 감시', 'ⓕ 굳은 클릭받기 회수', 'ⓖ 다른 앱 키 입력', 'ⓖ 다른 앱 클릭', '회복 사다리', '펜 앱 커서 감시']],
  ['유령 감시가 창 위인지 안 봄', 'if(!_ptOnOverlayWindow(pt) || !_ptOnOurUI(', 'if(!_ptOnOurUI(', ['유령 감시']],
  ['펜 감시가 창 위인지 안 봄', 'const near = _ptOnOverlayWindow(pt) && (', 'const near = (', ['펜 앱 커서 감시']],
];
for(const [what, from, to, names] of BREAKS){
  const src = MAIN.replace(from, to);
  chk(src !== MAIN && names.every((n) => worked(src, n, true) === true), what + ' → 빨강(' + names.length + '가지)');
}

say('\n' + pass + ' · ' + fail);
process.exit(fail ? 1 : 0);
