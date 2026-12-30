/* ═══ ⌨️ sysinput-win.js — 전역 입력 훅 · 활성 창 (Windows) ════════════════════
   [2026-09-12] main.js 에서 **훅을 걸고 푸는 일**과 **창을 열거하는 일**만 옮겨왔다.
     동작 변경 0 — 값도 조건도 순서도 그대로다. 배경은 handoff-platform-split.md §1-④.

   ⚠️ **핸들러 본문은 여기 없다.** mousedown 안의 판정(_guardForeignInput·offOverlay)과
     IPC 전송은 전부 main.js 에 남아 있다. 이 모듈은 "무엇을 할지"를 모르고 "언제 부를지"만 안다.
     클릭 통과(setIgnoreMouseEvents) 축은 uIOhook 커서 폴링과 한 몸이라 이쪽으로 오지 않는다
     — 핸드오프 §4-②. `sim-sysinput.js` 4절이 이 경계를 지킨다.

   ★ sysinput-mac.js 는 **이 파일과 똑같은 이름**을 내보내야 한다.
     mac 쪽 사정은 이름 규칙부터 다르다(확장자가 없고 공백이 든다 — 핸드오프 §4-b).
     그래서 `procNameOf` 와 `WINLIST_SKIP` 이 main.js 가 아니라 여기에 산다.
     Windows 에서 나온 문자열 규칙이 main.js 에 남으면 그대로 Mac 까지 따라간다.
   ★ [2026-09-15 · ⑥] **mac 판이 생겼다.** 판정 키 규칙은 번들 id 로 정해졌고
     (`com.google.chrome`), 그래서 판정명과 표시명이 갈라져 `displayNameOf` 가 늘었다.
     ⚠️ 이 파일에서 이름을 하나 늘리거나 줄이면 **sysinput-mac.js 도 같이 고칠 것.**
       main.js 는 어느 쪽이 실렸는지 모르는 채로 부르므로, 어긋나면 한쪽 OS 에서만 죽는다.
   ⚠️ 그때 «main.js 는 procNameOf 를 부르지 않고 path.basename 을 인라인으로 네 번 쓰고
     있었다» 는 것이 ⑥ 에서 드러나 같이 고쳐졌다. 되돌리지 말 것 — 되돌리면 이 파일이
     이름 규칙을 들고 있어도 **판정은 여전히 Windows 규칙으로 돈다.**

   ── 활성 창 감지: node-window-manager 기반 ──
     active-win이 이 시스템에서 어느 버전도 동작하지 않아 교체 (8.x는 조용히 undefined 반환,
     7.x는 ffi-napi 의존성이 최신 Node/Electron에서 설치 불가 — 사장된 패키지).
     node-window-manager는 native addon이라 신뢰성 높고 CommonJS 호환.
     기존 activeWin() 호출부와의 호환을 위해 같은 형태({ owner:{path,name}, title })를 반환하는
     어댑터로 감쌈 — 호출부 코드는 전부 기존 그대로 유지됨. */
'use strict';
const path = require('path');

/* ═══ ⚠️ 네이티브 모듈 로드 — 실패해도 앱은 켜져야 한다 ═════════════════════
   [왜 감싸는가] 둘 다 최상단 require 였고 try/catch 가 없었다. uiohook 은
     `uIOhook.start()` 에만 catch 가 붙어 있었지 **require 자체는 무방비**였다.
     로드가 실패하면 그 자리에서 모듈 평가가 끊겨 **창이 하나도 안 뜬다.** 설치본에서
     asarUnpack 경로가 어긋나거나, VC++ 런타임이 없거나, 네이티브가 안 붙은 빌드가
     그대로 나가면 사용자가 보는 것은 "눌러도 아무 일도 안 일어남" 하나뿐이다.
   ⚠️ node-window-manager 는 **프리빌드가 아예 없어서** 설치 때마다 소스를 컴파일한다
     (win32 도 없다 — 핸드오프 §0-②). 즉 로드 실패는 mac 만의 가정이 아니다.
   [대응] 로드 실패를 **기능 하나가 빠진 상태**로 떨어뜨린다. 전역 입력 감지가 죽거나
     창 목록이 비는 것은 되살릴 수 있는 고장이지만, 앱이 안 켜지는 것은 아니다.
   ⚠️ 조용히 삼키지 않는다. 이 시점은 init(log) 가 오기 **전**이라 로그 통로가 없다.
     쌓아 두었다가 주입된 뒤 한 번에 흘린다 — 안 남기면 §0-① 과 같은 종류의
     "개선도 고장도 아무 데도 안 남는" 상태가 된다. */
const _bootErrors = [];
const { peekUnpacked } = require('./native-peek');   // 못 불러온 부품의 설치 파일 상태 한 줄(진단 기록용)
const { explorerKind } = require('./win-class');     // explorer.exe 창의 갈래(순수 규칙 — 네이티브 읽기는 일꾼)
const _nativeFailed = [];   // 못 불러온 부품 이름 — main.js 가 «다시 설치» 안내를 고른다
/* ⚠️ UiohookKey 는 지금 어디에서도 안 쓰인다(main.js 시절부터 그랬다). 이사는 "옮기는 것"이라
   여기서 정리하지 않고 그대로 데려왔다 — 떼는 건 별건이다. */
let uIOhook = null, UiohookKey = null;
try{
  ({ uIOhook, UiohookKey } = require('uiohook-napi'));
}catch(err){
  _bootErrors.push('uiohook-napi 로드 실패 — 전역 클릭/키 감지 없음: ' + (err && err.message || err) + ' | ' + peekUnpacked('uiohook-napi'));
  _nativeFailed.push('uiohook-napi');
}
let windowManager = null, nwmAddon = null, NwmWindow = null;
try{
  ({ windowManager, addon: nwmAddon, Window: NwmWindow } = require('node-window-manager'));
}catch(err){
  _bootErrors.push('node-window-manager 로드 실패 — 활성 창 감지·창 목록 없음: ' + (err && err.message || err) + ' | ' + peekUnpacked('node-window-manager'));
  _nativeFailed.push('node-window-manager');
}

/* 주입 — 안 부르면 훅 기동 실패도, 위 로드 실패도 조용히 사라진다. */
let _log = () => {};
function init(deps){
  const d = deps || {};
  if (typeof d.log === 'function') _log = d.log;
}

/* ★ 쌓아 둔 로드 실패는 **init 에서 흘리면 안 된다.**
     main.js 의 _diagLog 는 첫 줄이 `if(!app.isReady()) return;` 이고, init 은 모듈 평가 시점
     — 즉 app 준비 **전** — 에 불린다. 거기서 흘리면 조용히 버려져서, 감싼 보람이 없어진다
     (로드 실패가 안 남는 것이 애초에 고치려던 증상이다).
   ⇒ app 이 준비된 뒤에 처음 불리는 자리에서 흘린다. 한 번만 흘리고 비운다. */
function _flushBootLog(){
  while (_bootErrors.length) _log(_bootErrors.shift());
}

/* ── 이름 규칙 ─────────────────────────────────────────────────────────────
   ★ 판정에 쓰는 이름은 반드시 이 두 함수를 거친다. basename + 소문자 하나로 정한 규칙이고,
     그 규칙이 mac 에서 깨지는 것이 핸드오프 §4-b(판정 키)의 출발점이다. */
function selfProcName(){ return path.basename(process.execPath).toLowerCase(); }
function procNameOf(p){ return path.basename(p || '').toLowerCase(); }
/* ★ [2026-09-15 · ⑥] 사람에게 보여 줄 이름. **Windows 에서는 판정명과 같은 문자열이다**
     (`chrome.exe`) — 그래서 지금까지 이 함수가 없었고, main.js 는 한 값을 두 용도로 썼다.
   ⚠️ mac 에서 둘이 갈라진다: 판정은 번들 id(`com.google.chrome`), 표시는 번들 이름
     (`Google Chrome`). 그래서 **mac 판이 생기면서 win 판에도 같은 이름이 필요해졌다** —
     main.js 는 어느 쪽이 실렸는지 모르는 채로 이 이름을 부른다(§1-④ «똑같은 이름»).
   ★ 값이 procNameOf 와 같으므로 **Windows 동작은 한 글자도 안 바뀐다.** 이 줄의 목적은
     기능이 아니라 인터페이스를 맞추는 것이다. 여기서 `.exe` 를 떼는 등 손보지 말 것 —
     떼는 일은 app.js(표시부)가 이미 하고 있고, 두 곳에서 하면 한 번 더 떼어진다. */
function displayNameOf(p){ return procNameOf(p); }
/* 🕰️ [2026-09-30] mac 판이 옛 규칙의 키를 계속 알아보려고 늘린 이름(sysinput-mac.js 주석).
   **Windows 는 규칙이 바뀐 적이 없으므로 procNameOf 와 같은 값**이다 — main.js 가 같으면 버리므로
   Windows 동작은 한 글자도 안 바뀐다. 목적은 인터페이스를 맞추는 것뿐이다(§1-④ «똑같은 이름»). */
function legacyProcNameOf(p){ return procNameOf(p); }

/* 📋 셸 계열 — "목록에서 직접 고르기"에서 거르는 창들.
   ⚠️ Windows 실행 파일 이름이다. mac 판은 이 목록을 통째로 다시 써야 한다. */
const WINLIST_SKIP = new Set([
  'explorer.exe',            // 바탕화면·작업표시줄 — 게임에서 빠져나올 때 잡히는 그 창이다(폴더 창만 예외 — _explorerKindOf)
  'applicationframehost.exe','systemsettings.exe','searchhost.exe','searchapp.exe',
  'startmenuexperiencehost.exe','shellexperiencehost.exe','textinputhost.exe',
  'lockapp.exe','sihost.exe','dwm.exe','widgets.exe','widgetboard.exe',
]);

/* 셸 창인가 — «목록에서 고르기» 와 자동 등록(main.js _noteForeignWindow)이 같이 묻는 한 곳.
   kind: explorer.exe 창의 갈래({ folder } — 활성 창 답 · _explorerKindOf). 폴더 창만 셸에서 뺀다. */
function isShellWindow(name, kind){
  return WINLIST_SKIP.has(name) && !(kind && kind.folder);
}

/* ── 🛡️ [2026-09-17 · E 추가 제보] 경로를 못 읽는 창의 이름 — tasklist 보조 통로 ───────
   [제보] 「관리자 권한 게임 클라이언트를 등록했는데, 캐릭터는 포커싱 포즈인데 **타이머가 안 쌓인다.**
     창모드도 같다. 브라우저를 눌렀다가 돌아와도 그대로.」
   [코드로 본 갈래] node-window-manager 의 `path` 는 OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION)
     + QueryFullProcessImageNameW 로 읽는다. 일반 권한인 우리 앱은 **관리자 권한 · 안티치트로 보호된 프로세스를 못 열 때가 있어**
     `path` 가 빈 문자열로 온다. 그러면 여기가 `null` 을 돌려주고 → main.js 폴링이 «활성 창 판정
     실패» 로 **일찍 return** → `activeAppState` 가 안 나간다 → 렌더러의 `_applyActiveAppState`
     (누적 tick) 가 500ms 마다 안 돈다 = 타이머 정지. 그런데 커서 이동(_reportCursorActivity)은
     finally 에서 계속 나가고, 렌더러 상태는 **직전 창(브라우저=등록) 것으로 굳어** 있어 캐릭터는
     포커싱 포즈 — 제보 그대로다. main.js 폴링 주석의 «관리자 권한으로 뜬 창이 활성일 때 실패»
     가 바로 이 갈래였다.
   [대응] 경로는 못 읽어도 **프로세스 id 는 읽힌다**(GetWindowThreadProcessId 는 권한이 안 든다).
     `tasklist /FO CSV /NH` 는 일반 권한에서도 모든 프로세스의 **이미지 이름**을 준다. 판정 키는
     basename 소문자(procNameOf)라 이름만으로 충분하다 — 경로 전체는 원래 판정에 안 쓰였다.
   ★ 돌려주는 모양: `{ owner:{ path:'', name:'game.exe' } }`. path 는 **빈 채로** 둔다 — 못 읽은
     것을 있는 것처럼 꾸미지 않는다. main.js 는 처음부터 `w.owner.path || w.owner.name` 으로 읽는다.
   ⚠️ 폴링마다 프로세스를 띄우지 않는다. 한 번의 tasklist 로 pid→이름 표를 통째로 받아 두고,
     모르는 pid 가 나올 때만 **2초 간격 상한**으로 다시 받는다. 동시 요청은 하나로 합친다.
     표에도 없는 pid(막 죽은 프로세스)는 30초 동안 다시 묻지 않는다 — 없으면 예전과 같이 null.
   ⚠️ 출력은 OEM 코드페이지다. 한글 exe 이름은 깨져 들어올 수 있으나 **같은 규칙으로 늘 같게**
     깨지므로 판정 키(등록 ↔ 활성)는 서로 맞는다. 표시명이 이상하면 이 줄이 이유다.
   ⚠️ mac 판은 이 통로가 없다 — 번들 id 는 권한과 무관하게 읽힌다. 내보내는 이름은 안 늘었다. */
const { execFile } = require('child_process');
const PIDMAP_MIN_MS  = 2000;    // 같은 «모르는 pid» 로 tasklist 를 다시 띄우는 최소 간격
const PIDMAP_MISS_MS = 30000;   // 표에도 없던 pid 를 다시 묻지 않는 시간
let _pidMap = new Map();        // pid → 이미지 이름 (tasklist 원문 그대로 · 소문자화는 procNameOf 몫)
let _pidMapAt = 0;
let _pidMapBusy = null;         // 진행 중인 tasklist Promise — 겹치는 요청은 여기에 붙는다
const _pidMiss = new Map();     // pid → 못 찾은 시각
const _pidTold = new Set();     // 이 통로로 이름을 받은 pid — 진단 로그는 pid 당 한 번
let _pidMapFailTold = false;
function _refreshPidMap(){
  if(_pidMapBusy) return _pidMapBusy;
  if(Date.now() - _pidMapAt < PIDMAP_MIN_MS) return Promise.resolve(false);
  _pidMapBusy = new Promise((resolve) => {
    let done = false;
    const finish = (ok) => { if(done) return; done = true; _pidMapBusy = null; _pidMapAt = Date.now(); resolve(ok); };
    try{
      execFile('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 3000, maxBuffer: 4 * 1024 * 1024 }, (err, out) => {
        if(err){
          if(!_pidMapFailTold){ _pidMapFailTold = true; _log('tasklist 실패 — 관리자 권한 창 이름 보조 통로 없음: ' + (err && err.message || err)); }
          finish(false); return;
        }
        const m = new Map();
        for(const line of String(out || '').split(/\r?\n/)){
          const mm = /^"([^"]+)","(\d+)"/.exec(line);   // "이미지 이름","PID",…
          if(mm) m.set(Number(mm[2]), mm[1]);
        }
        if(m.size) _pidMap = m;
        finish(true);
      });
    }catch(err){
      if(!_pidMapFailTold){ _pidMapFailTold = true; _log('tasklist 실행 불가: ' + (err && err.message || err)); }
      finish(false);
    }
  });
  return _pidMapBusy;
}
async function _nameByPid(pid){
  if(!(pid > 0)) return '';
  const hit = _pidMap.get(pid);
  if(hit) return hit;
  const missAt = _pidMiss.get(pid);
  if(missAt && Date.now() - missAt < PIDMAP_MISS_MS) return '';
  await _refreshPidMap();
  const n = _pidMap.get(pid) || '';
  if(!n) _pidMiss.set(pid, Date.now());
  return n;
}

/* ── 📁 explorer.exe 창의 갈래 — 폴더 창인가, 바탕화면 · 작업표시줄인가 ─────────────────
   셋 다 explorer.exe 라 이름으로는 못 가른다 — 창 클래스 이름으로 가른다(규칙은 win-class.js).
   ⚠️ 클래스 읽기(GetClassNameW)는 일꾼(win-class-worker.js)에서 돈다 — main 은 koffi 를 직접 싣지 않는다.
   ⚠️ explorer.exe 창일 때만 묻는다. 일꾼을 못 띄웠거나 · 죽었거나 · CLASS_WAIT_MS 안에 답이 없으면 '' → 둘 다 false(예전 판정 — 셸 창). */
/* 일꾼 파일은 asar 밖에서 싣는다 — 일꾼이 싣는 koffi 가 풀린 node_modules 를 찾게(개발 실행에선 그대로). 게임패드 일꾼도 같이 쓴다 */
function _unpackedFile(name){
  return path.join(__dirname, name).replace(/app\.asar(?=[\\/])/, 'app.asar.unpacked');
}
const EXPLORER_EXE = 'explorer.exe';
const CLASS_WORKER_NAME = 'win-class-worker.js';
const CLASS_WAIT_MS = 300;         // 활성 창 폴링(500ms)보다 짧게 — 답이 없어도 다음 폴링과 겹치지 않는다
let _clsWorker = null;
let _clsWorkerDone = false;        // 한 번 띄웠다(살았든 죽었든) — 다시 띄우지 않는다
let _clsSeq = 0;
const _clsWait = new Map();        // 요청 id → { res, timer }

function _clsAnswer(id, cls){
  const q = _clsWait.get(id);
  if(!q) return;                   // 이미 시간 초과로 답했다
  _clsWait.delete(id);
  clearTimeout(q.timer);
  q.res(typeof cls === 'string' ? cls : '');
}
function _clsWorkerGone(why){
  _clsWorker = null;
  for(const id of Array.from(_clsWait.keys())) _clsAnswer(id, '');
  if(why) _log('창 클래스 일꾼 멈춤 — explorer.exe 창은 예전처럼 셸 창으로 본다: ' + why);
}
function _startClsWorker(){
  _clsWorkerDone = true;
  let Worker;
  try{ Worker = require('worker_threads').Worker; }
  catch(err){ _log('창 클래스 일꾼을 못 띄움: ' + (err && err.message || err)); return; }
  const file = _unpackedFile(CLASS_WORKER_NAME);
  try{ _clsWorker = new Worker(file); }
  catch(err){ _log('창 클래스 일꾼을 못 띄움: ' + (err && err.message || err)); return; }
  _clsWorker.on('message', (m) => {
    if(!_clsWorker) return;
    if(m && m.id) _clsAnswer(m.id, m.cls);
    else if(m && typeof m.log === 'string') _log(m.log);
    else if(m && m.off) _clsWorkerGone('');   // 까닭은 log 로 왔다
  });
  _clsWorker.on('error', (err) => _clsWorkerGone(err && err.message || String(err)));
  _clsWorker.on('exit', (code) => { if(_clsWorker) _clsWorkerGone('종료 코드 ' + code); });
  /* 일꾼이 앱 종료를 붙잡지 않게 — 리스너를 다 붙인 뒤에 부른다(게임패드 일꾼과 같은 까닭) */
  _clsWorker.unref();
}
function _classOf(hwnd){
  if(!(hwnd > 0)) return Promise.resolve('');
  if(!_clsWorkerDone) _startClsWorker();
  const worker = _clsWorker;
  if(!worker) return Promise.resolve('');
  return new Promise((res) => {
    const id = ++_clsSeq;
    const timer = setTimeout(() => _clsAnswer(id, ''), CLASS_WAIT_MS);
    _clsWait.set(id, { res, timer });
    try{ worker.postMessage({ id, hwnd }); }catch(_){ _clsAnswer(id, ''); }
  });
}
/** @returns {Promise<{ folder: boolean, desktop: boolean }>} explorer.exe 가 아니면 둘 다 false */
async function _explorerKindOf(name, w){
  if(name !== EXPLORER_EXE) return explorerKind('');
  let hwnd = 0;
  try{ hwnd = Number(w.id) || 0; }catch(_){}
  return explorerKind(await _classOf(hwnd));
}
/* 활성 창 답에 갈래를 붙인다 — folder: 폴더 창(등록 후보) · desktop: 바탕화면 · 작업표시줄(explorer 를 등록해도 집중 아님) */
async function _withKind(r, w){
  const k = await _explorerKindOf(procNameOf(r.owner.path || r.owner.name), w);
  r.folder = k.folder; r.desktop = k.desktop;
  return r;
}

/* ── 활성 창 ─────────────────────────────────────────────────────────────── */
async function getActiveWindow(){
  if(!windowManager) return null;   // 로드 실패 — 아래 catch 와 같은 답(null)을 낸다
  try{
    const w = windowManager.getActiveWindow();
    if(!w) return null;
    const p = w.path || '';
    let title = '';
    try{ title = w.getTitle() || ''; }catch(_){}
    /* bounds — 앞 창이 모니터를 꽉 채웠는지(main 의 앞 창 진단 · shared/front-diag.js). 못 읽으면 null */
    let bounds = null;
    try{ bounds = w.getBounds() || null; }catch(_){}
    if(p) return _withKind({ owner: { path: p, name: path.basename(p) }, title, bounds }, w);
    /* 경로가 비었다 — 관리자 권한 창이 앞에 있을 때의 모양(위 주석). 이름만 받아 온다. */
    const pid = Number(w.processId) || 0;
    const name = await _nameByPid(pid);
    if(!name) return null;   // 예전과 같은 답 — main.js 의 실패 streak 로 간다
    if(!_pidTold.has(pid)){
      _pidTold.add(pid);
      _log('[활성] 경로 못 읽음(관리자 권한 창) → tasklist 이름으로 판정: pid=' + pid + ' 이름=' + name);
    }
    return _withKind({ owner: { path: '', name }, title, bounds }, w);
  }catch(_){ return null; }
}

/* ── 창 목록 ───────────────────────────────────────────────────────────────
   거르는 **순서가 뜻을 가진다**: 비가시 · 제목 없는 작은 창 → 이름 못 읽음 → 자기/셸 → 너무 작은 창 →
   같은 exe 중복(제목 긴 쪽 · 제목 없는 창은 길이 0). 순서를 바꾸면 같은 입력에 다른 답이 나온다(검사 sim-winlist.js).
   ⚠️ 실패를 빈 목록으로 삼키지 않는다 — enum-failed 로 돌려준다. mac 에서 권한을 거부하면
     title 이 빈 문자열로 와서 **조용한 빈 목록**이 되는데, 그 갈래를 나중에 가르려면
     실패 경로가 지금 살아 있어야 한다(핸드오프 §7-2). */
/* 제목을 못 읽은 큰 창 — 안티치트가 붙은 게임은 관리자 권한으로도 제목(getTitle)이 빈 값으로 올 수 있다(제보 «게임만 등록 · 감지 안 됨»).
   프로세스 이름을 알고 이만큼 크면 목록에 넣는다 — 작은 제목 없는 창은 대개 보조 창이라 예전처럼 뺀다. */
const UNTITLED_MIN_W = 400, UNTITLED_MIN_H = 300;
const UNTITLED_LABEL = '(제목 없는 창)';
const SKIP_LOG_NAMES = 8;   // 진단 줄에 이름을 적는 상한
/* 창 전부 — 경로를 못 읽은 창도. windowManager.getWindows() 는 안에서 `isWindow()` 로 거르는데 Windows 판은
   **경로가 빈 창을 버린다**(path && addon.isWindow). 안티치트 · 보호 프로세스는 핸들 권한을 막아 경로가 비므로
   그 창은 여기까지 오지도 못했고, 아래 tasklist 보조 통로가 한 번도 돌지 않았다. 라이브러리가 내보내는 addon · Window 로
   경로 필터 없이 받는다(창인가는 addon.isWindow 로만). 둘이 없는 판이면 예전 길로. */
function _allWindows(){
  if(nwmAddon && typeof nwmAddon.getWindows === 'function' && typeof nwmAddon.isWindow === 'function' && NwmWindow){
    return nwmAddon.getWindows().map(id => new NwmWindow(id)).filter(w => nwmAddon.isWindow(w.id));
  }
  return windowManager.getWindows() || [];
}
/* o.perWindow — 같은 프로그램의 창도 제목마다 한 줄(강의 등록 창 — 어느 창이 강의인지 제목으로 고른다). 제목 없는 창은 뺀다 */
async function listWindows(o){
  const perWindow = !!(o && o.perWindow);
  /* 로드 실패도 열거 실패다 — 빈 목록으로 내려보내면 "아무것도 안 떠 있음"과 구분이 안 된다. */
  if(!windowManager) return { ok:false, reason:'enum-failed', message:'node-window-manager 로드 실패' };
  const SELF_EXE = selfProcName();
  const out = [];
  /* 🩺 왜 뺐는지 — 열 때마다 한 줄(제보에서 «목록에 게임이 안 나온다» 를 가르는 재료) */
  const skip = { hidden: 0, untitledSmall: 0, noName: 0, shell: 0, small: 0 }, noNamePids = [];
  let byTasklist = 0;   // 경로를 못 읽어 tasklist 이름으로 넣은 창
  let total = 0;
  try{
    const wins = _allWindows();
    const seen = new Map();   // exe 경로 → 항목 (같은 프로그램의 창이 여러 개여도 한 줄만)
    for(const w of wins){
      total++;
      let p = '', title = '', vis = true, bounds = null;
      try{ p = w.path || ''; }catch(_){}
      try{ title = (w.getTitle() || '').trim(); }catch(_){}
      try{ vis = (typeof w.isVisible === 'function') ? w.isVisible() : true; }catch(_){}
      try{ bounds = (typeof w.getBounds === 'function') ? w.getBounds() : null; }catch(_){}
      if(!vis){ skip.hidden++; continue; }
      const big = !!bounds && (bounds.width|0) >= UNTITLED_MIN_W && (bounds.height|0) >= UNTITLED_MIN_H;
      if(!title && !big){ skip.untitledSmall++; continue; }
      /* 경로가 빈 창(관리자 권한 · 안티치트) — getActiveWindow 와 같은 보조 통로(tasklist)로 이름만 받는다. 못 받으면 건너뛴다.
         ⚠️ 이 창은 _allWindows 가 경로 필터 없이 열거할 때만 여기 온다(라이브러리 getWindows 는 미리 버린다). */
      let key = p;
      const hasPath = !!p;
      if(!p){
        let n = '';
        const pid = Number(w.processId) || 0;
        try{ n = await _nameByPid(pid); }catch(_){}
        if(!n){ skip.noName++; if(noNamePids.length < SKIP_LOG_NAMES) noNamePids.push(pid); continue; }
        p = n; key = 'name:' + n.toLowerCase(); byTasklist++;
      }
      const name = procNameOf(p);
      if(name === SELF_EXE){ skip.shell++; continue; }
      /* 셸 계열은 뺀다 — 다만 파일 탐색기 폴더 창은 explorer.exe 여도 고를 수 있다(바탕화면 · 작업표시줄은 그대로 뺀다) */
      if(isShellWindow(name, await _explorerKindOf(name, w))){ skip.shell++; continue; }
      // 크기가 0에 가까운 창은 실제 화면에 없는 보조 창(트레이·메시지 전용)이다.
      if(bounds && ((bounds.width|0) < 80 || (bounds.height|0) < 60)){ skip.small++; continue; }
      if(perWindow){ if(!title) continue; key += '\n' + title; }
      const prev = seen.get(key);
      // 같은 exe 가 여러 창이면 제목이 긴 쪽을 남긴다 — 보통 그쪽이 본 창이다. 제목 없는 창(표시 글만 있음)은 길이 0 으로 친다.
      if(prev && (prev.title === UNTITLED_LABEL ? 0 : prev.title.length) >= title.length) continue;
      /* path: 경로를 못 읽은 창은 '' — main.js 등록부가 `path || name` 으로 읽는다(getActiveWindow 와 같은 규약). */
      const item = { name, path: hasPath ? p : '', title: title ? (perWindow ? title : title.slice(0, 80)) : UNTITLED_LABEL };
      if(prev){ Object.assign(prev, item); } else { seen.set(key, item); out.push(item); }
    }
  }catch(err){
    return { ok:false, reason:'enum-failed', message: (err && err.message) || String(err) };
  }
  out.sort((a,b)=> a.name.localeCompare(b.name));
  const untitledNames = out.filter(x => x.title === UNTITLED_LABEL).slice(0, SKIP_LOG_NAMES).map(x => x.name);   // 끝내 제목 없이 들어간 것만
  _log('[목록] 창 ' + total + '개 → ' + out.length + '개(경로 못 읽어 이름으로 ' + byTasklist + ') | 뺀 것: 숨김 ' + skip.hidden + ' · 제목 없는 작은 창 ' + skip.untitledSmall
    + ' · 이름 못 읽음 ' + skip.noName + (noNamePids.length ? '(pid ' + noNamePids.join(',') + ')' : '')
    + ' · 셸/우리 앱 ' + skip.shell + ' · 작은 창 ' + skip.small
    + (untitledNames.length ? ' | 제목 없이 넣음: ' + untitledNames.join(', ') : ''));
  return { ok:true, list: out };
}

/* ── 전역 훅 ───────────────────────────────────────────────────────────────
   handlers 는 main.js 가 준 함수를 **그대로** 건다. 여기서 가공하지 않는다 —
   무엇을 판정하고 어디로 보낼지는 호출부의 일이다(위 ⚠️ 참고).
   ⚠️ mousemove 는 없다. 없는 것이 조건이다 — 이유는 main.js 호출부 주석에 적혀 있다.
   ⚠️ start() 가 던지는 환경이 있다. 삼키되 반드시 기록을 남긴다 — 근거도 같은 자리에 있다. */
const _noop = () => {};
function startGlobalHooks(handlers){
  _flushBootLog();   // ★ app 준비 뒤 첫 자리 — 위 주석 참고
  if(!uIOhook){ _log('전역 훅을 걸 수 없다 — uiohook-napi 가 로드되지 않았다'); return; }
  const h = handlers || {};
  uIOhook.on('mousedown', h.mousedown || _noop);
  uIOhook.on('wheel',     h.wheel     || _noop);
  uIOhook.on('keydown',   h.keydown   || _noop);
  _startHook();
}
function _startHook(){
  try{
    uIOhook.start();
    return true;
  }catch(err){
    _log('uIOhook.start 실패 — 전역 클릭/키 감지 없음: ' + (err && err.message || err));
    return false;
  }
}

/* ⚠️ 분리 전에는 before-quit·session-end 두 자리에서 각각 uIOhook.stop() 을 불렀다.
   이제 두 자리가 이 함수 하나를 부르므로 **네이티브 호출은 1곳으로 합쳐진다.**
   개수로 세면 제대로 쪼갠 순간 거짓 실패가 난다 — sim-sysinput.js 1절 주석 참고. */
function stopGlobalHooks(){
  if(!uIOhook) return;
  try{ uIOhook.stop(); }catch(_){}
}

/* 걸린 훅을 내렸다 다시 건다(main.js _kbBlindTick 이 키가 끊겼을 때 부른다). 건 처리기는 그대로 남는다.
   ⚠️ 저수준 훅은 나중에 건 것이 먼저 키를 받는다 — 우리 뒤에 켜진 키보드 보안 프로그램이 키를 삼켜도 다시 걸면 앞에 선다.
     Windows 가 느린 훅을 말없이 떼어 낸 경우도 이것으로 돌아온다. stop() 은 훅 스레드가 끝날 때까지 기다려 겹치지 않는다. */
function restartGlobalHooks(){
  if(!uIOhook) return false;
  try{ uIOhook.stop(); }catch(_){}
  return _startHook();
}

/* ── 🎮 게임패드(XInput) ─────────────────────────────────────────────────
   게임이 앞에 있으면 크로미움 Gamepad API 는 뒤에 있는 우리 창에 패드 값을 주지 않는다 — Xbox 패드로만
   게임하면 기록이 멈추고 잠들었다. 그래서 Windows 는 XInput 을 직접 읽는다(규칙은 pad-xinput.js).
   값은 Gamepad API 모양으로 돌려주고, «바뀌었나» 는 main 이 렌더러와 같은 gamepad-activity.js 로 판정한다.
   ⚠️ 읽기는 일꾼(pad-worker.js)에서 돈다 — XInputGetState 가 늘어지는 PC 에서 main 이 멈추지 않게.
     readPads 는 일꾼이 마지막으로 보낸 값만 돌려준다(기다리지 않는다).
   ⚠️ 일꾼을 못 띄우거나 죽으면 빈 목록 · 기록 한 번 · 다시 띄우지 않는다 — 패드 신호가 없을 뿐 앱은 그대로다. */
const PAD_WORKER_NAME = 'pad-worker.js';
let _padWorker = null;             // 띄운 일꾼
let _padWorkerDone = false;        // 한 번 띄웠다(살았든 죽었든) — 다시 띄우지 않는다
let _lastPads = [];

function _padWorkerGone(why){
  _padWorker = null;
  _lastPads = [];
  _log('게임패드 일꾼 멈춤 — 게임패드 읽기 없음: ' + why);
}

function _startPadWorker(){
  _padWorkerDone = true;
  let Worker;
  try{ Worker = require('worker_threads').Worker; }
  catch(err){ _log('게임패드 일꾼을 못 띄움: ' + (err && err.message || err)); return; }
  const file = _unpackedFile(PAD_WORKER_NAME);
  try{ _padWorker = new Worker(file); }
  catch(err){ _log('게임패드 일꾼을 못 띄움: ' + (err && err.message || err)); return; }
  _padWorker.on('message', (m) => {
    if(!_padWorker) return;   // 멈춘 뒤 늦게 온 값으로 다시 채우지 않는다
    if(m && Array.isArray(m.pads)) _lastPads = m.pads;
    else if(m && typeof m.log === 'string') _log(m.log);
    else if(m && m.off) _padWorker = null;   // 패드를 못 쓰는 PC — 까닭은 log 로 왔다, 뒤따르는 종료는 조용히
  });
  _padWorker.on('error', (err) => _padWorkerGone(err && err.message || String(err)));
  _padWorker.on('exit', (code) => { if(_padWorker) _padWorkerGone('종료 코드 ' + code); });
  /* 일꾼이 앱 종료를 붙잡지 않게 — ⚠️ 리스너를 다 붙인 **뒤에** 부른다('message' 리스너가 붙으면 Node 가 다시 ref 한다) */
  _padWorker.unref();
}

function readPads(){
  if(!_padWorkerDone) _startPadWorker();
  return _lastPads;
}

/* ── 🔊 소리 확인(WASAPI) ─────────────────────────────────────────────────
   그 프로그램이 지금 소리를 내는가 — 등록한 강의 창이 앞일 때만 main 이 묻는다(규칙은 sound-wasapi.js).
   ⚠️ 읽기는 일꾼(sound-worker.js)에서 돈다 — soundOf 는 마지막 답을 돌려주고 다음 답을 부탁만 한다(기다리지 않는다).
   답: 'on' · 'off' · 'wait'(아직 답이 없음) · 'fail'(일꾼을 못 씀 · 읽기 실패나 답 없음이 SOUND_FAIL_MS 넘게 이어짐).
   못 읽은 장치가 있을 때(complete 거짓) 소리가 안 보이면 'off' 가 아니라 모름이다 — 'wait' 로 두고 이어지면 'fail'. */
const SOUND_WORKER_NAME = 'sound-worker.js';
const SOUND_FAIL_MS = 10 * 1000;   // 장치를 바꾸는 순간의 실패는 넘기고, 이만큼 이어지면 고장으로 본다
const SOUND_STALE_MS = 3 * 1000;   // 이보다 오래된 답은 지금 소리로 보지 않는다(강의에서 떠났다 돌아온 첫 물음)
let _sndWorker = null, _sndWorkerDone = false;
let _sndAsking = false;            // 부탁한 답이 아직 안 왔다 — 일꾼에 쌓지 않는다
let _snd = null, _sndAt = 0;       // 마지막으로 읽힌 답({ names, complete })과 그 시각
let _sndBadSince = 0;              // 답을 못 받기 시작한 때(0 = 잘 받는 중)
let _sndAskedAt = 0;               // 마지막으로 물은 때 — 오래 안 물었으면 고장 시계를 새로 센다

function _sndWorkerGone(why){
  _sndWorker = null;
  if(why) _log('소리 확인 일꾼 멈춤 — 강의 시간이 쌓이지 않음: ' + why);
}
function _startSndWorker(){
  _sndWorkerDone = true;
  try{ _sndWorker = new (require('worker_threads').Worker)(_unpackedFile(SOUND_WORKER_NAME)); }
  catch(err){ _sndWorkerGone(err && err.message || String(err)); return; }
  _sndWorker.on('message', (m) => {
    if(m && typeof m.log === 'string'){ _log(m.log); return; }
    if(m && m.off){ _sndWorkerGone(''); return; }   // 까닭은 log 로 왔다
    _sndAsking = false;
    if(m && m.sound){ _snd = m.sound; _sndAt = Date.now(); }
  });
  _sndWorker.on('error', (err) => _sndWorkerGone(err && err.message || String(err)));
  _sndWorker.on('exit', (code) => { if(_sndWorker) _sndWorkerGone('종료 코드 ' + code); });
  _sndWorker.unref();   // 일꾼이 앱 종료를 붙잡지 않게 — 리스너를 다 붙인 뒤에(게임패드 일꾼과 같은 까닭)
}
function soundOf(exeName){
  if(!_sndWorkerDone) _startSndWorker();
  if(!_sndWorker) return 'fail';
  const now = Date.now();
  if(now - _sndAskedAt > SOUND_STALE_MS) _sndBadSince = 0;
  _sndAskedAt = now;
  if(!_sndAsking){ _sndAsking = true; _sndWorker.postMessage({ read: true }); }
  const fresh = !!_snd && now - _sndAt <= SOUND_STALE_MS;
  const heard = fresh && _snd.names.includes(String(exeName).toLowerCase());
  if(heard || (fresh && _snd.complete)){ _sndBadSince = 0; return heard ? 'on' : 'off'; }
  if(!_sndBadSince) _sndBadSince = now;
  return now - _sndBadSince > SOUND_FAIL_MS ? 'fail' : 'wait';
}

module.exports = {
  init,
  startGlobalHooks, stopGlobalHooks, restartGlobalHooks,
  getActiveWindow, listWindows,
  selfProcName, procNameOf, displayNameOf, legacyProcNameOf,
  readPads, soundOf, soundSupported: true,
  WINLIST_SKIP, isShellWindow,
  nativeLoadFailed: () => _nativeFailed.slice(),
};
