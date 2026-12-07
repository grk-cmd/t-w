/* ═══ 🛡️ sim-admin-active.js — 관리자 권한 창도 판정한다 · 훅 수신 진단 (E 추가 제보 · 2026-09-17) ═══════
   [무엇을 지키나] 「관리자 권한 게임클라 앞에서 캐릭터는 포커싱인데 타이머가 안 쌓인다 · 창모드도 같다」.
     node-window-manager 는 관리자 권한 프로세스의 `path` 를 못 읽어 빈 문자열을 주고, sysinput 이 그때 null 을
     돌려주면 main.js 폴링이 일찍 return → activeAppState 가 안 나가 렌더러의 누적 tick(_applyActiveAppState) 이
     서는데, 커서 이동 신호는 finally 에서 계속 나가 캐릭터만 포커싱 포즈로 남는다 — 제보 그대로.
   ・1절: sysinput-win.js getActiveWindow — 경로가 비면 pid 로 tasklist 이름을 받아 `{owner:{path:'', name}}` 를 돌려준다.
          실제로 돌려 본다(가짜 windowManager · 가짜 child_process · 가짜 시계). 캐시·2초 상한·30초 미스 캐시·겹치는 요청 하나·창 없이 3초·실패 1회 기록.
          1-2절: mutation test. sysinput-win.js 사본의 상한 · 겹침 · 창 숨김을 망가뜨리면 빨강.
   ・2절: sysinput-win.js listWindows — 경로 없는 창도 이름으로 목록에 오른다(예전엔 통째로 빠져 «목록에 게임이 안 뜬다»).
   ・3절: main.js [입력] 1분 진단(등록 앱 앞에서만 · 훅 미수신 표식 · 적은 뒤 0) 을 떼어 돌린다.
   ・4절: mac 쌍둥이 내보내기 이름이 그대로다. 두 파일을 가짜 require 위에 실어 module.exports 이름을 견준다.
   (main.js 배선 · 로그 문구 · setFocusApp 글자 줄은 #1221 에서 걷었다)
   [실행] main.js · sysinput-win.js · sysinput-mac.js 가 있는 폴더에서. 판정 줄은 맨 끝. */
'use strict';
const fs = require('fs');
const path = require('path');
const MAIN = fs.readFileSync('main.js', 'utf8');
const SYS  = fs.readFileSync('sysinput-win.js', 'utf8');
const MAC  = fs.existsSync('sysinput-mac.js') ? fs.readFileSync('sysinput-mac.js', 'utf8') : null;

let pass = 0, fail = 0, huhs = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const huh = (msg) => { huhs++; say('  ? ' + msg); };

/* sysinput-win.js 를 가짜 네이티브·가짜 child_process 위에 올린다 */
function loadSys(env, src){
  const fakeReq = (name) => {
    if(name === 'path') return path.win32;   // 원본은 Windows 에서 돈다 — 검사가 Linux 에서 돌아도 같은 규칙으로
    if(name === 'child_process') return { execFile: (cmd, args, opt, cb) => { env.spawns.push([cmd, args, opt]); setTimeout(() => cb(env.tlErr || null, env.tasklist), 0); } };
    if(name === 'uiohook-napi') return { uIOhook: { on(){}, start(){}, stop(){} }, UiohookKey: {} };
    if(name === 'node-window-manager') return { windowManager: env.wm };
    if(name === './win-class') return require(require('path').resolve('win-class.js'));
    if(name === './native-peek') return { peekUnpacked: () => '(검사)' };   // 로드 실패 때 설치 파일 한 줄 — 여기선 부품을 다 준다
    throw new Error('unexpected require ' + name);
  };
  const mod = { exports: {} };
  if(env.clock == null) env.clock = 1e6;   // 가짜 시계: 검사가 돌리는 만큼만 간다
  new Function('require', 'module', 'exports', 'process', 'setTimeout', 'Date', src || SYS)(fakeReq, mod, mod.exports, { execPath: 'C:\\tw\\Together Working.exe' }, setTimeout, { now: () => env.clock });
  mod.exports.init({ log: (m) => env.logs.push(m) });
  return mod.exports;
}
const csv = (rows) => rows.map(([n, pid]) => `"${n}","${pid}","Console","1","1,000 K"`).join('\r\n');
const win = (o) => ({ path: o.path || '', processId: o.pid, getTitle: () => o.title || '', isVisible: () => true, getBounds: () => ({ width: 800, height: 600 }) });

/* 모르는 pid 의 tasklist 상한 · 겹침 · 창 없이 3초를 가짜 시계로 돌려 본다. 실패 수를 돌려준다 */
async function pidRows(src, report){
  let bad = 0;
  const t = (ok, msg) => { if(!ok) bad++; if(report) chk(ok, msg); };
  const env = { spawns: [], logs: [], tasklist: csv([['game.exe', 4242]]), wm: { getActiveWindow: () => null, getWindows: () => [] } };
  const sys = loadSys(env, src);
  env.wm.getActiveWindow = () => win({ path: '', pid: 4242 });
  const [a, b] = await Promise.all([sys.getActiveWindow(), sys.getActiveWindow()]);
  t(env.spawns.length === 1 && a && b && a.owner.name === 'game.exe' && b.owner.name === 'game.exe', '  겹치는 요청은 진행 중인 하나에 붙는다(tasklist 한 번)');
  const opt = (env.spawns[0] || [])[2] || {};
  t(opt.windowsHide === true && opt.timeout === 3000, '  창 없이 · 3초 타임아웃');
  env.wm.getActiveWindow = () => win({ path: '', pid: 7777 });
  env.clock += 2001; await sys.getActiveWindow();
  t(env.spawns.length === 2, '  모르는 pid · 2초가 지나면 다시 받는다');
  env.wm.getActiveWindow = () => win({ path: '', pid: 8888 });
  env.clock += 1000; await sys.getActiveWindow();
  t(env.spawns.length === 2, '  2초 안에는 다른 모르는 pid 라도 다시 안 띄운다');
  env.wm.getActiveWindow = () => win({ path: '', pid: 7777 });
  env.clock += 5000; await sys.getActiveWindow();
  t(env.spawns.length === 2, '  표에도 없던 pid 는 30초 동안 다시 안 묻는다(미스 캐시)');
  env.clock += 30001; await sys.getActiveWindow();
  t(env.spawns.length === 3, '  30초가 지나면 다시 묻는다');
  return bad;
}

(async () => {
/* ── 1. getActiveWindow ── */
say('── 1. sysinput-win.js getActiveWindow — 경로 없는(관리자 권한) 창은 tasklist 이름으로 판정한다');
{
  const env = { spawns: [], logs: [], tasklist: csv([['game.exe', 4242], ['chrome.exe', 100]]), wm: { getActiveWindow: () => null, getWindows: () => [] } };
  const sys = loadSys(env);
  env.wm.getActiveWindow = () => win({ path: 'C:\\x\\chrome.exe', pid: 100, title: 'Tab' });
  let r = await sys.getActiveWindow();
  chk(r && r.owner.path === 'C:\\x\\chrome.exe' && r.owner.name === 'chrome.exe' && env.spawns.length === 0, '① 경로가 있으면 예전 모양 그대로 · tasklist 안 띄움(동작 변경 0)');
  env.wm.getActiveWindow = () => win({ path: '', pid: 4242, title: 'Game' });
  r = await sys.getActiveWindow();
  chk(r && r.owner.path === '' && r.owner.name === 'game.exe' && r.title === 'Game', '★ ② 경로 빈 창: {owner:{path:\'\', name:\'game.exe\'}} — path 는 빈 채로 둔다(있는 척 안 한다)');
  chk(env.spawns.length === 1 && env.spawns[0][0] === 'tasklist' && env.spawns[0][1].join(' ') === '/FO CSV /NH', '  tasklist /FO CSV /NH 한 번');
  chk(!!r && sys.procNameOf(r.owner.path || r.owner.name) === 'game.exe', '  main.js 가 읽는 식(path || name → procNameOf) 으로 판정 키가 나온다');
  chk(env.logs.some(l => /경로 못 읽음/.test(l) && /pid=4242/.test(l)), '  진단 로그 한 줄(pid 포함)');
  const n0 = env.logs.length;
  for(let i = 0; i < 5; i++) r = await sys.getActiveWindow();
  chk(env.spawns.length === 1 && !!r && r.owner.name === 'game.exe' && env.logs.length === n0, '  같은 pid 반복(폴링 500ms): 캐시 — 프로세스 0회 · 로그 0줄');
  /* 모르는 pid — 표에 없다 */
  env.wm.getActiveWindow = () => win({ path: '', pid: 7777, title: 'Gone' });
  r = await sys.getActiveWindow();
  chk(r === null && env.spawns.length === 1, '  표에 없는 pid · 2초 안: 다시 안 띄우고 null(예전과 같은 답 → main 실패 streak)');
  chk(await pidRows(SYS, true) === 0, '  (위 1-2 묶음) 상한 · 겹침 · 창 숨김');
  /* 실패 */
  const env2 = { spawns: [], logs: [], tlErr: new Error('ENOENT'), wm: { getActiveWindow: () => win({ path: '', pid: 1 }), getWindows: () => [] } };
  const sys2 = loadSys(env2);
  r = await sys2.getActiveWindow();
  chk(r === null && env2.logs.filter(l => /tasklist 실패/.test(l)).length === 1, '  tasklist 실패: null · 기록 1줄');
  await sys2.getActiveWindow();
  chk(env2.logs.filter(l => /tasklist 실패/.test(l)).length === 1, '  실패 기록은 한 번만');
}

say('── 1-2. mutation test: sysinput-win.js 사본을 망가뜨리면 빨강');
{
  const BREAKS = [
    ['겹치는 요청이 붙지 않음', SYS.replace('  if(_pidMapBusy) return _pidMapBusy;\n', '')],
    ['재조회 상한 없음', SYS.replace(/PIDMAP_MIN_MS\s*=\s*2000/, 'PIDMAP_MIN_MS = 0')],
    ['미스 캐시 없음', SYS.replace(/PIDMAP_MISS_MS\s*=\s*30000/, 'PIDMAP_MISS_MS = 0')],
    ['창을 숨기지 않음', SYS.replace('windowsHide: true', 'windowsHide: false')],
  ];
  const missed = [];
  for(const [what, src] of BREAKS){
    if(src === SYS){ missed.push('글 못 찾음: ' + what); continue; }
    let n; try{ n = await pidRows(src, false); }catch(_){ n = 1; }
    if(!n) missed.push(what);
  }
  chk(!missed.length, 'mutation test ' + BREAKS.length + '가지를 다 잡는다' + (missed.length ? ' · 못 잡음: ' + missed.join(' · ') : ''));
}

/* ── 2. listWindows ── */
say('── 2. sysinput-win.js listWindows — 경로 없는 창도 목록에 오른다');
{
  const env = { spawns: [], logs: [], tasklist: csv([['game.exe', 4242]]), wm: { getActiveWindow: () => null, getWindows: () => [
    win({ path: '', pid: 4242, title: 'Game main' }),
    win({ path: '', pid: 4242, title: 'Game' }),
    win({ path: 'C:\\x\\chrome.exe', pid: 100, title: 'Tab' }),
    win({ path: '', pid: 9999, title: 'Unknown' }),
  ] } };
  const sys = loadSys(env);
  const r = await sys.listWindows();
  chk(r && r.ok === true && Array.isArray(r.list), 'ok 목록');
  const g = r.list.find(i => i.name === 'game.exe');
  chk(!!g && g.path === '' && g.title === 'Game main', '★ 관리자 권한 창이 name=game.exe · path=\'\' · 긴 제목으로 한 줄');
  chk(r.list.filter(i => i.name === 'game.exe').length === 1, '  같은 exe 두 창 → 한 줄(이름 키로 중복 제거)');
  chk(r.list.some(i => i.name === 'chrome.exe' && i.path === 'C:\\x\\chrome.exe'), '  경로 있는 창은 예전 그대로');
  chk(!r.list.some(i => i.title === 'Unknown'), '  이름을 못 받은 창은 예전처럼 빠진다');
  chk(env.spawns.length === 1, '  창 여럿이어도 tasklist 는 한 번');
}

/* ── 3. main.js 진단 ── */
say('── 3. main.js [입력] 1분 훅 수신 진단');
{
  /* 실제로 돌려 본다 */
  const i0 = MAIN.indexOf('const INPUT_DIAG_MS');
  const i1 = MAIN.indexOf('\n}\n', MAIN.indexOf('function _inputDiagTick')) + 3;
  const block = MAIN.slice(i0, i1);
  const env = { logs: [], st: { isFocusedAppRegistered: false, key: 'win:game.exe' } };
  const run = new Function('env', "const _diagLog = (m) => env.logs.push(m); const lastActiveState = env.st;\n" + block + "\nreturn { tick: _inputDiagTick, c: _inputDiag };")(env);
  run.tick(1000);                       // 첫 호출 — 기준 시각만 잡는다
  run.tick(1000 + 61000);
  chk(env.logs.length === 0, '① 등록 앱이 앞에 없으면 안 적는다');
  env.st.isFocusedAppRegistered = true;
  run.c.cursor = 7;
  run.tick(1000 + 61000 + 30000);
  chk(env.logs.length === 0, '  1분이 안 찼으면 안 적는다');
  run.tick(1000 + 61000 + 60000);
  chk(env.logs.length === 1 && /\[입력\] 앞창=win:game\.exe 등록=예/.test(env.logs[0]) && /클릭=0 휠=0 키=0 커서이동=7/.test(env.logs[0]) && /훅 미수신/.test(env.logs[0]), '★ ② 등록=예 · 훅 0 · 커서만 7 → «훅 미수신» 표식 — 이 줄이 UIPI 갈래의 증거다');
  chk(run.c.cursor === 0 && run.c.click === 0, '  카운터는 적은 뒤 0 으로');
  run.c.click = 3; run.c.key = 12;
  run.tick(1000 + 61000 + 120000);
  chk(env.logs.length === 2 && /클릭=3 휠=0 키=12/.test(env.logs[1]) && !/훅 미수신/.test(env.logs[1]), '  훅이 오면 표식 없음');
}

/* ── 4. mac 쌍둥이 ── */
say('── 4. sysinput-mac.js — 내보내는 이름이 그대로(이 통로는 win 내부다)');
if(!MAC) huh('sysinput-mac.js 없음 — 같은 폴더에 두고 다시 돌릴 것');
else {
  /* 두 파일을 실어 본다. 네이티브 부품 · child_process 는 아무 부름이나 받는 가짜 */
  const any = new Proxy(function(){}, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : any, apply: () => any, construct: () => any });
  const names = (src, plat) => {
    const req = (n) => (n === 'path' ? (plat === 'win32' ? path.win32 : path.posix) : n === 'fs' ? fs : n === './win-class' ? require(path.resolve('win-class.js')) : any);
    const m = { exports: {} };
    try{ new Function('require', 'module', 'exports', 'process', '__dirname', src)(req, m, m.exports, { execPath: '/x', platform: plat, env: {} }, '/x'); }catch(e){ return null; }
    return Object.keys(m.exports).sort();
  };
  const a = names(SYS, 'win32'), b = names(MAC, 'darwin');
  chk(a && b && a.length > 3 && a.join() === b.join(), '내보내기 ' + (a ? a.length : '?') + '개가 두 파일에서 같다: ' + (a ? a.join(' ') : '?') + (a && b && a.join() !== b.join() ? ' / mac: ' + b.join(' ') : ''));
  const MAC2 = MAC.replace(/module\.exports\s*=\s*\{/, 'module.exports = { _mutation: 1,');
  const c = names(MAC2, 'darwin');
  chk(MAC2 !== MAC && c && c.join() !== a.join(), '  mutation test: mac 쪽에 이름을 하나 더하면 빨강');
}

say('\n결과: 통과 ' + pass + ' · 실패 ' + fail + (huhs ? ' · 못봄 ' + huhs : ''));
process.exit(fail ? 1 : (huhs ? 2 : 0));
})();
