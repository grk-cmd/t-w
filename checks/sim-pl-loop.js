#!/usr/bin/env node
/* sim-pl-loop.js — 🔁 한 곡 반복을 <video>.loop 로 돌리는가
   실행: node sim-pl-loop.js   (app.js · main.js · preload.js 와 같은 폴더에서)

   [제보 9/11] "한 곡 반복을 하다 보면 안 넘어가거나 반복 재생이 중단된다."
   [옛 방식] 곡이 끝나면 TWPL:ended → 렌더러 _plNext → **같은 주소를 loadURL 로 다시 연다.**
     그때 페이지가 새로 뜨는지 확인되지 않았다(핸드오프 §1 갈래 ①/②). 안 뜨면 옛 주입이 sent=true 로
     살아남아 신호가 끊기고, 감시견이 그걸 실패로 세다가 멈춘다.
   [새 방식] 한 곡 반복이면 main 이 PL 모드에서도 loop 을 건다. 같은 주소를 다시 열 일이 없다.

   ★ 이 검사의 중심은 main.js 의 **주입 스크립트**다. 텍스트로 보지 않는다 —
     bgmForcePlay 를 오려 실제로 스크립트 문자열을 만들게 하고, 그 문자열을 **가짜 유튜브 페이지**
     (시간이 흐르고, 끝에서 loop 이면 되감기고 아니면 ended 를 쏘는 <video>)에서 돌린다.
   ★ «이 기능이 쓰이는 모드»를 전부 돈다: 한 곡 반복 · 목록 반복 · 재생 중 켜기/끄기 · 다시 주입 ·
     4시간 넘게 반복 · 광고 · 마이홈 BGM(PL 아님) · 🎧 같이 듣기(listen — 반복 없음 · 따로 가는 신호 · 위치 맞추기 · 하트비트 광고 칸).
   ★ ✗(깨짐) / ?(검사 못함) 을 구분한다. `?` 만 남아도 종료 코드 2.
*/
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

let fail = 0, unknown = 0, pass = 0;
const say = console.log;
const ok  = m => { pass++;    say('  ✓ ' + m); };
const bad = m => { fail++;    say('  ✗ ' + m); };
const huh = m => { unknown++; say('  ? ' + m); };
const chk = (c, m) => (c ? ok(m) : bad(m));

const need = f => { const p = path.join(__dirname, f);
  if(!fs.existsSync(p)){ say('✗ ' + f + ' 를 찾을 수 없다 — 같은 폴더에서 실행할 것'); process.exit(2); }
  return fs.readFileSync(p, 'utf8'); };
/* 🎵 플레이리스트는 parts/status/playlist.js 로 옮겼다(앱 FSD 16번) — 렌더러 쪽 한 벌 = app.js + 그 파일.
   ⚠️ 그 파일이 없으면 «못 찾음» 으로 멈춘다 — app.js 만 보고 빨개지거나 초록인 척하지 않게. */
const needPart = f => { for(const c of [path.join(__dirname, f), path.join(__dirname, 'parts', f), path.join(__dirname, 'app', 'parts', f)])
    if(fs.existsSync(c)) return fs.readFileSync(c, 'utf8');
  say('✗ ' + f + ' 를 찾을 수 없다 — 같은 폴더에서 실행할 것'); process.exit(2); };
const APP = need('app.js') + '\n' + needPart('playlist.js'), MAIN = need('main.js'), PRELOAD = need('preload.js');

/* 이름 있는 함수를 중괄호 균형으로 오려 globalThis 에 얹는다(vm 에서 const/function 은 전역 속성이 안 된다). */
function cutFn(src, name){
  const m = new RegExp('function\\s+' + name + '\\s*\\(').exec(src);
  if(!m) return null;
  const open = src.indexOf('{', m.index + m[0].length - 1);
  let d = 0;
  for(let j = open; j < src.length; j++){
    if(src[j] === '{') d++;
    else if(src[j] === '}' && --d === 0){
      const args = src.slice(m.index + m[0].length, open).replace(/\)\s*$/, '');
      return 'globalThis.' + name + ' = function(' + args + ')' + src.slice(open, j + 1) + ';';
    }
  }
  return null;
}
/* key 바로 뒤의 화살표 함수 하나를 오린다 — 이름 없는 핸들러용. */
function cutArrowAfter(src, key, as){
  const i = src.indexOf(key); if(i < 0) return null;
  const arrow = src.indexOf('=>', i); const open = src.indexOf('{', arrow);
  if(arrow < 0 || open < 0 || arrow - i > key.length + 20) return null;
  const head = src.slice(i + key.length, arrow).trim();
  let d = 0;
  for(let j = open; j < src.length; j++){
    if(src[j] === '{') d++;
    else if(src[j] === '}' && --d === 0) return 'globalThis.' + as + ' = ' + head + ' => ' + src.slice(open, j + 1) + ';';
  }
  return null;
}
/* `ipcMain.on('채널', …);` 한 문장을 괄호 균형으로 오린다. */
function cutIpc(src, channel){
  const key = "ipcMain.on('" + channel + "'";
  const i = src.indexOf(key); if(i < 0) return null;
  const open = src.indexOf('(', i);
  let d = 0;
  for(let j = open; j < src.length; j++){
    if(src[j] === '(') d++;
    else if(src[j] === ')' && --d === 0) return src.slice(i, j + 1) + ';';
  }
  return null;
}

/* ═══ 가짜 유튜브 페이지 ═══════════════════════════════════════════════════
   ⚠️ <video> 는 규격대로 흉내 낸다: loop=true 면 끝에서 조용히 처음으로(ended 없음),
     false 면 끝에 서서 paused=true 가 되고 ended 를 쏜다. 끝난 영상에 play() 하면 처음부터다. */
function makeVideo(dur){
  const L = {};
  const v = {
    currentTime: 0, duration: dur, paused: false, ended: false, loop: false,
    muted: false, volume: 1, playbackRate: 1,
    addEventListener(ev, fn){ (L[ev] = L[ev] || []).push(fn); },
    play(){ if(v.ended || v.currentTime >= v.duration) v.currentTime = 0; v.ended = false; v.paused = false; return { catch(){} }; },
    _advance(sec){
      if(v.paused) return;
      v.currentTime += sec;
      if(v.currentTime >= v.duration){
        if(v.loop) v.currentTime -= v.duration;
        else { v.currentTime = v.duration; v.paused = true; v.ended = true; (L.ended || []).forEach(f => f()); }
      }
    },
  };
  return v;
}
function makePage(dur){
  const msgs = [], timers = [];
  const page = { ad: false, video: makeVideo(dur), msgs, laps: 0 };
  const doc = { querySelector(sel){
    sel = String(sel);
    if(sel === 'video') return page.video;
    if(sel.indexOf('#movie_player') === 0) return { classList: { contains: c => c === 'ad-showing' && page.ad } };
    if(sel.indexOf('.ytp-ad-player-overlay') === 0) return page.ad ? {} : null;
    if(sel === '.ytp-error') return page.err ? { textContent: page.err } : null;
    return null;   // 자동재생 버튼·스킵 버튼·큰 재생 버튼 — 없다
  } };
  const ctx = {
    document: doc, Math, isFinite,
    console: { log: m => msgs.push(String(m)) },
    setInterval: fn => { timers.push(fn); return timers.length; },
    clearInterval: id => { if(id) timers[id - 1] = null; },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  page.ctx = ctx;
  page.run = code => vm.runInContext(code, ctx, { filename: 'bgm-page' });
  page.live = () => timers.filter(Boolean).length;
  /* 0.5초 흐르고 → 살아 있는 감시 루프를 돈다(실제 setInterval 500ms 와 같은 박자). 한 바퀴는 우리가 따로 센다. */
  page.step = () => {
    const before = page.video.currentTime;
    page.video._advance(0.5);
    timers.forEach(fn => fn && fn());
    if(page.video.currentTime < before - 1) page.laps++;
  };
  page.steps = k => { for(let i = 0; i < k; i++) page.step(); };
  page.count = re => msgs.filter(m => re.test(m)).length;
  return page;
}

/* `const 이름 = '…' + '…';` 한 문장(주입 조각 상수)을 오린다 — 문자열이 이어진 끝(; 줄바꿈)까지 */
function cutConst(src, name){
  const m = new RegExp('const\\s+' + name + '\\s*=[\\s\\S]*?;\\n').exec(src);
  return m ? m[0] : null;
}
/* main 쪽 무대 — bgmForcePlay 와 setBgmLoop IPC 를 실물로 싣는다. 감시 루프가 부르는 공용 조각(광고 판정 · 신호 주인 · 반복 여부)도 같이. */
const FORCE = cutFn(MAIN, 'bgmForcePlay');
const SHARED = [cutConst(MAIN, 'BGM_IS_AD_JS'), cutFn(MAIN, 'bgmSignalChannel'), cutFn(MAIN, 'bgmLoopOn')];
const EXEC = cutFn(MAIN, 'bgmExec');   // 페이지에 글을 넣는 길도 실물로
const IPC_LOOP = cutIpc(MAIN, 'companion:setBgmLoop');
function makeMain(page, { mode = 'playlist', loop = false } = {}){
  const handlers = {};
  const st = {
    bgmMode: mode, bgmVolume: 0.5, bgmPlLoop: loop, console: { log(){}, warn(){} },
    /* webContents.executeJavaScript 는 로딩이 안 끝나면 답이 없는 Electron 처럼 — 주입은 mainFrame 으로 가야 돈다 */
    bgmView: page ? { webContents: { isDestroyed: () => false, executeJavaScript: () => new Promise(() => {}),
      mainFrame: { executeJavaScript: code => { page.run(code); return Promise.resolve(); } } } } : null,
    ipcMain: { on: (ch, fn) => { handlers[ch] = fn; }, handle(){} },
  };
  vm.createContext(st);
  vm.runInContext([EXEC, ...SHARED, FORCE, IPC_LOOP].filter(Boolean).join('\n'), st, { filename: 'main.js:bgm' });
  st.handlers = handlers;
  return st;
}

/* 🎧 같이 듣기 무대 — 모드 판정 · 주소 · 위치 맞추기 IPC 를 실물로 싣는다. bgmOpen 은 부른 값만 적는다. */
const L_FNS = ['bgmPanelMode', 'bgmListenUrl'].map(n => cutFn(MAIN, n));
const IPC_OPEN_L = cutIpc(MAIN, 'companion:openListenTrack');
const IPC_SEEK = cutIpc(MAIN, 'companion:bgmSeek');
function makeListenMain(page, { mode = 'listen', loop = false } = {}){
  const handlers = {}, opened = [];
  const st = {
    bgmMode: mode, bgmVolume: 0.5, bgmPlLoop: loop, URL, Math, Number, isFinite, String, console: { log(){}, warn(){} },
    bgmOpen: (url, title, m) => opened.push([url, title, m]),
    bgmView: page ? { webContents: { isDestroyed: () => false, executeJavaScript: () => new Promise(() => {}),
      mainFrame: { executeJavaScript: code => { page.run(code); return Promise.resolve(); } } } } : null,
    ipcMain: { on: (ch, fn) => { handlers[ch] = fn; }, handle(){} },
  };
  vm.createContext(st);
  vm.runInContext([EXEC, ...SHARED, FORCE, IPC_LOOP, ...L_FNS, IPC_OPEN_L, IPC_SEEK].filter(Boolean).join('\n'), st, { filename: 'main.js:listen' });
  st.handlers = handlers; st.opened = opened;
  return st;
}

say('\n🔁 한 곡 반복 — <video>.loop\n');
say('── 1. 주입 스크립트 (가짜 유튜브 페이지에서 실제로 돈다)');
if(!FORCE || SHARED.some(x => !x)) huh('main.js 에서 bgmForcePlay · 공용 조각(BGM_IS_AD_JS · bgmSignalChannel · bgmLoopOn)을 못 오려냈다 — §1 을 건너뛴다');
else {
  /* 1-1. 한 곡 반복 — 끝나도 신호 없이 처음부터. 길이가 0.5초 박자에 맞는 곡/안 맞는 곡 둘 다
     (안 맞으면 끝 0.4초 안전장치가 먼저 되감고, 맞으면 브라우저 loop 가 되감는다 — 두 길이 다르다). */
  for(const dur of [20, 20.3]){
    const P = makePage(dur); const M = makeMain(P, { loop: true });
    M.bgmForcePlay();
    P.steps(Math.ceil(dur * 2) * 3 + 4);   // 세 바퀴 남짓
    chk(P.video.loop === true, `한 곡 반복이면 PL 모드에서도 <video>.loop 가 켜진다 (${dur}초 곡)`);
    chk(P.count(/^TWPL:ended$/) === 0, `끝나도 TWPL:ended 를 안 보낸다 — 같은 주소를 다시 열 일이 없다 (${dur}초 곡)`);
    chk(P.laps >= 3 && !P.video.paused, `멈추지 않고 처음부터 계속 돈다 — ${P.laps}바퀴 (${dur}초 곡)`);
    chk(P.count(/^TWPL:loop$/) === P.laps, `한 바퀴마다 TWPL:loop 를 딱 한 번 보낸다 — ${P.count(/^TWPL:loop$/)}번/${P.laps}바퀴 (${dur}초 곡)`);
  }

  /* 1-2. 반복이 아니면 옛 동작 그대로 — 곡 끝에서 ended 한 번 */
  {
    const P = makePage(20.3); const M = makeMain(P, { loop: false });
    M.bgmForcePlay(); P.steps(60);
    chk(P.video.loop === false && P.count(/^TWPL:ended$/) === 1 && P.count(/^TWPL:loop$/) === 0,
        '한 곡 반복이 아니면 loop 를 끄고, 곡 끝에서 TWPL:ended 를 딱 한 번 보낸다 (옛 동작 그대로)');
    chk(P.video.paused, '그때 끝난 영상을 되살리지 않는다 (되살리면 ended 안전장치가 영영 못 걸린다)');
  }

  if(!IPC_LOOP) huh('main.js 에서 companion:setBgmLoop 핸들러를 못 오려냈다 — 1-3·1-4 를 건너뛴다');
  else {
    /* 1-3. 재생 중에 켠다 — 곡 중간에 우클릭으로 «한 곡 반복»으로 바꾼 경우 */
    {
      const P = makePage(20.3); const M = makeMain(P, { loop: false });
      M.bgmForcePlay(); P.steps(20);                 // 10초 재생
      M.handlers['companion:setBgmLoop']({}, true); P.step();
      chk(P.video.loop === true, '재생 중에 켜면 다음 tick 에 loop 가 켜진다 (페이지를 다시 열지 않는다)');
      P.steps(60);
      chk(P.count(/^TWPL:ended$/) === 0 && P.laps >= 1, '그 곡이 끝나도 넘어가지 않고 처음부터 다시 나온다');
    }
    /* 1-4. 재생 중에 끈다 — 한 바퀴 돈 뒤 목록 반복으로 바꾼 경우 */
    {
      const P = makePage(20.3); const M = makeMain(P, { loop: true });
      M.bgmForcePlay(); P.steps(50);                 // 한 바퀴 돌고 조금 더
      const lapped = P.laps >= 1;
      M.handlers['companion:setBgmLoop']({}, false); P.step();
      chk(lapped && P.video.loop === false, '한 바퀴 돈 뒤 재생 중에 끄면 다음 tick 에 loop 가 꺼진다');
      P.steps(60);
      chk(P.count(/^TWPL:ended$/) === 1, '그러면 이번 곡 끝에서 TWPL:ended 를 한 번 보낸다 (루프 중엔 안 보냈으니 막혀 있지 않다)');
    }
  }

  /* 1-5. 이미 감시가 붙은 페이지에 다시 주입 — 값은 갱신되고 감시는 두 벌이 되지 않는다 */
  {
    const P = makePage(20.3); const M = makeMain(P, { loop: false });
    M.bgmForcePlay(); P.steps(4);
    M.bgmPlLoop = true; M.bgmForcePlay(); P.step();
    chk(P.ctx.__twplLoop === true && P.video.loop === true, '다시 주입하면 무장된 페이지여도 반복 여부가 갱신된다');
    chk(P.live() === 1, '다시 주입해도 감시 루프는 한 벌이다');
  }

  /* 1-6. 4시간 넘게 한 곡 반복 — 한 페이지가 무한히 이어진다.
     [함정] 감시 상한 TWPL_MAX(4시간)는 곡마다 페이지가 새로 뜨던 시절의 값이다. 되감지 않으면 4시간 뒤
       감시가 꺼져 하트비트가 끊기고, 렌더러 감시견이 실패로 세서 1곡 목록이면 바로 멈춘다. */
  {
    const cap = /TWPL_MAX\s*=\s*(\d+)/.exec(MAIN);
    const ticks = cap ? Number(cap[1]) + 2000 : 30000;
    const P = makePage(180.3); const M = makeMain(P, { loop: true });
    M.bgmForcePlay(); P.steps(ticks);
    const tail = P.msgs.slice(-40).filter(m => /^TWPL:hb:/.test(m)).length;
    chk(P.live() === 1 && tail > 0,
        `감시 상한(${ticks - 2000} tick)을 넘겨 한 곡 반복해도 감시가 살아 있고 하트비트가 계속 온다`);
  }

  /* 1-7. 광고 — 광고 video 에 loop 가 걸리면 같은 광고가 무한 재생된다(마이홈5-1) */
  {
    const P = makePage(20.3); const M = makeMain(P, { loop: true });
    const main = P.video; const ad = makeVideo(15.2);
    P.ad = true; P.video = ad;
    M.bgmForcePlay(); P.steps(10);
    chk(ad.loop === false, '광고 중에는 한 곡 반복이어도 광고 영상에 loop 를 걸지 않는다');
    P.ad = false; P.video = main; P.steps(2);
    chk(main.loop === true, '광고가 끝나 본 영상으로 돌아오면 loop 가 걸린다');
  }

  /* 1-8. 마이홈 BGM — PL 이 아니면 예전처럼 늘 loop, 신호 없음 */
  {
    const P = makePage(20.3); const M = makeMain(P, { mode: 'home', loop: false });
    M.bgmForcePlay(); P.steps(100);
    chk(P.video.loop === true && P.count(/^TWPL:(ended|loop)$/) === 0 && P.laps >= 2,
        '마이홈 BGM 은 반복 설정과 무관하게 예전처럼 loop 로 돌고 신호를 안 보낸다');
  }
}

say('\n── 2. preload ↔ main 채널');
{
  let api = null; const sent = [];
  const fakeElectron = { contextBridge: { exposeInMainWorld: (n, a) => { api = a; } },
                         ipcRenderer: { send: (...a) => sent.push(a), invoke(){}, on: (ch) => sent.push(['on', ch]) } };
  try{
    vm.runInNewContext(PRELOAD, { require: m => (m === 'electron' ? fakeElectron : {}) }, { filename: 'preload.js' });
  }catch(e){ huh('preload.js 를 싣지 못했다: ' + e.message); }
  if(api){
    chk(typeof api.setBgmLoop === 'function', 'preload 가 setBgmLoop 를 노출한다');
    if(typeof api.setBgmLoop === 'function'){
      api.setBgmLoop('yes');
      const [ch, val] = sent[sent.length - 1] || [];
      chk(val === true, 'setBgmLoop 는 값을 boolean 으로 보낸다');
      if(!IPC_LOOP) huh('main 쪽 핸들러가 없어 채널 짝을 검사 못함');
      else {
        const P = makePage(20.3); const M = makeMain(P);
        chk(typeof M.handlers[ch] === 'function', 'preload 가 보내는 채널(' + ch + ')을 main 이 실제로 받는다');
        const noWin = makeMain(null);
        let threw = false; try{ noWin.handlers[ch]({}, true); }catch(_){ threw = true; }
        chk(!threw && noWin.bgmPlLoop === true, '창이 아직 없어도 죽지 않고 값을 기억한다 (다음 주입이 심는다)');
      }
    }
    /* 🎧 같이 듣기 통로 셋 — preload 가 보내는 채널을 main 이 받는다 */
    const L = makeListenMain(makePage(200));
    const M_LISTEN_CH = (m) => { try{ return m.bgmSignalChannel('listen'); }catch(_){ return null; } };
    if(typeof api.openListenTrack === 'function' && typeof api.bgmSeek === 'function' && typeof api.onListenSignal === 'function'){
      api.openListenTrack('https://www.youtube.com/watch?v=jfKfPfyJRdk', '곡', 83);
      const o = sent[sent.length - 1];
      api.bgmSeek('42');
      const k = sent[sent.length - 1];
      api.onListenSignal(() => {});
      const l = sent[sent.length - 1];
      chk(o && typeof L.handlers[o[0]] === 'function' && o[3] === 83 && k && typeof L.handlers[k[0]] === 'function' && k[1] === 42,
          '🎧 preload 의 openListenTrack · bgmSeek 채널을 main 이 실제로 받는다 · 위치는 숫자로 보낸다');
      chk(l && l[0] === 'on' && l[1] === 'companion:listenSignal' && M_LISTEN_CH(L) === 'companion:listenSignal', '  ↳ onListenSignal 은 main 이 같이 듣기 신호를 보내는 통로(bgmSignalChannel(\'listen\'))를 듣는다');
    }else bad('preload 가 openListenTrack · bgmSeek · onListenSignal 을 노출하지 않는다');
  }
}

say('\n── 3. 렌더러 (app.js)');
const R_NAMES = ['_plNowItem', '_plErrCount', '_plLogMove', '_plWantLoop', '_plSyncLoop', '_plOpenTrack', '_plNext', '_plSkipNext', '_plAdoptCurSet',
                 '_plPlayNow', '_plShufPick', '_plStop', '_plNowItems', '_plNowHere',
                 '_plWatchReset', '_plWatchStop', '_plWatchBeat', '_plWatchTick'];
const rCuts = R_NAMES.map(n => cutFn(APP, n));
const rMissing = R_NAMES.filter((n, i) => !rCuts[i]);
const HANDLER = cutArrowAfter(APP, 'companion.onBgmTrackEnd(', '__onTrackEnd');
const CLICK = cutArrowAfter(APP, "bind('myPlLoop',", '__loopClick');
const CTX = cutArrowAfter(APP, "_loopBtn.addEventListener('contextmenu',", '__kindCtx');
const KIND = (() => { const m = /const\s+PL_KIND_LOOP\s*=\s*(\d+)\s*,\s*PL_KIND_ONE\s*=\s*(\d+)\s*,\s*PL_KIND_SHUF\s*=\s*(\d+)/.exec(APP);
  return m ? m.slice(1).map(Number) : null; })();

function watchDecls(){
  const out = { PL_WATCH_SILENT_MS: 30000, PL_WATCH_STUCK_MS: 25000,
                _plWatchAt: 0, _plWatchHbAt: 0, _plWatchPos: -1, _plWatchMoveAt: 0, _plWatchTimer: null };
  const re = /^(?:let|const)\s+(_plWatch\w+|PL_WATCH_\w+)\s*=\s*([^;\n]+);/gm;
  let m; while((m = re.exec(APP))){ try{ out[m[1]] = vm.runInNewContext(m[2]); }catch(_){} }
  return out;
}
/* opts.oldApp=true 면 preload 에 setBgmLoop 가 없는 구버전 앱 */
function makeRenderer({ on = true, kind = 1, len = 5, oldApp = false } = {}){
  const calls = [];
  const items = Array.from({ length: len }, (_, i) => ({ id: 'v' + i }));
  const st = Object.assign(watchDecls(), {
    Date: { now: () => 1e6 }, Math, String, parseInt, isFinite,
    console: { log(){}, warn(){} }, setInterval: () => 1, clearInterval(){},
    PL_KIND_LOOP: KIND[0], PL_KIND_ONE: KIND[1], PL_KIND_SHUF: KIND[2], PL_KIND_LABEL: ['목록 반복', '한 곡 반복', '셔플'],
    _plSets: [{ items }, { items: [] }, { items: [] }], _plCur: 0, _plNowSet: 0, _plView: null, _plNowView: null,
    _plNow: -1, _plNowGone: null, _plSel: -1, _plPlaying: false, _plErrStreak: 0, _plShufBag: [], _plOn: on, _plKind: KIND[kind],
    _plRender(){}, _plSave(){}, _plNowTitle: () => '', _plApplyVolSoon(){}, _plVolReCancel(){}, _plSetLabel: i => 'P' + i,
    toast(){}, diagNote(){},
  });
  st.window = st;
  st.companion = { openPlaylistTrack: url => calls.push(['open', url]), closeBgm(){}, pauseBgm(){}, resumeBgm(){} };
  if(!oldApp) st.companion.setBgmLoop = v => calls.push(['loop', v]);
  vm.createContext(st);
  vm.runInContext(rCuts.join('\n') + '\n' + [HANDLER, CLICK, CTX].filter(Boolean).join('\n'), st, { filename: 'app.js:pl' });
  st.calls = calls;
  return st;
}
if(rMissing.length || !KIND) huh('app.js 에서 못 찾았다: ' + rMissing.concat(KIND ? [] : ['PL_KIND_*']).join(', ') + ' — §3 을 건너뛴다');
else {
  /* 3-1. 곡을 여는 문 — 열기 **전에** 알린다 (main 이 새 페이지에 주입할 때 그 값을 심으므로) */
  for(const [label, on, kind, want] of [['한 곡 반복', true, 1, true], ['목록 반복', true, 0, false],
                                          ['셔플', true, 2, false], ['반복 끔(종류는 한 곡)', false, 1, false]]){
    const R = makeRenderer({ on, kind });
    R._plPlayNow(2);
    const li = R.calls.findIndex(c => c[0] === 'loop'), oi = R.calls.findIndex(c => c[0] === 'open');
    chk(li >= 0 && oi > li && R.calls[li][1] === want,
        `곡을 열기 직전에 반복 여부를 알린다 — ${label} → ${want}`);
  }

  /* 3-2. 재생 중에 바꾸는 두 버튼 */
  if(!CLICK || !CTX) huh('반복 버튼 핸들러(좌클릭/우클릭)를 못 오려냈다 — 3-2 를 건너뛴다');
  else {
    const R = makeRenderer({ on: false, kind: 1 }); R._plPlayNow(0); R.calls.length = 0;
    R.__loopClick();
    chk(R.calls.some(c => c[0] === 'loop' && c[1] === true), '좌클릭으로 반복을 켜면(종류: 한 곡) 곧바로 loop 켜기를 알린다');
    R.__loopClick();
    chk(R.calls.filter(c => c[0] === 'loop').pop()[1] === false, '다시 끄면 loop 끄기를 알린다');
    const E = { preventDefault(){}, stopPropagation(){} };
    const K = makeRenderer({ on: true, kind: 0 }); K._plPlayNow(0); K.calls.length = 0;
    K.__kindCtx(E);   // 목록 → 한 곡
    const a = K.calls.filter(c => c[0] === 'loop').pop();
    K.__kindCtx(E);   // 한 곡 → 셔플
    const b = K.calls.filter(c => c[0] === 'loop').pop();
    chk(a && a[1] === true && b && b[1] === false, '우클릭으로 종류를 바꾸면 한 곡 반복에 들어갈 때 켜고 나올 때 끈다');
    chk(!K.calls.some(c => c[0] === 'open'), '반복 설정을 바꾸는 것만으로는 곡을 다시 열지 않는다');
  }

  /* 3-3. TWPL:loop — 연속 실패만 끊고 곡을 넘기지 않는다 */
  if(!HANDLER) huh('onBgmTrackEnd 핸들러를 못 오려냈다 — 3-3 을 건너뛴다');
  else {
    const R = makeRenderer({ on: true, kind: 1 }); R._plPlayNow(1);
    R._plErrStreak = 3; const opens = R.calls.filter(c => c[0] === 'open').length;
    R.__onTrackEnd('loop');
    chk(R._plErrStreak === 0, 'TWPL:loop 를 받으면 연속 실패를 0 으로 끊는다 (곡이 제대로 나왔다는 증거)');
    chk(R.calls.filter(c => c[0] === 'open').length === opens && R._plNow === 1,
        'TWPL:loop 로는 곡을 넘기지도, 같은 곡을 다시 열지도 않는다');
  }

  /* 3-4. 구버전 앱 — preload 에 setBgmLoop 가 없다. 옛 경로가 그대로 살아 있어야 한다 */
  {
    const R = makeRenderer({ on: true, kind: 1, oldApp: true });
    let threw = false;
    try{ R._plPlayNow(3); R._plNext(); R._plNext(); }catch(_){ threw = true; }
    const opened = R.calls.filter(c => c[0] === 'open').map(c => c[1]);
    chk(!threw && opened.length === 3 && new Set(opened).size === 1,
        '구버전 앱(setBgmLoop 없음)에서도 죽지 않고, 한 곡 반복은 옛 방식(같은 주소 다시 열기)으로 돈다');
  }
}

say('\n── 4. 🎧 같이 듣기(listen) — docs/LISTEN_TOGETHER.md 4장');
if(!FORCE || SHARED.some(x => !x) || L_FNS.some(x => !x) || !IPC_OPEN_L || !IPC_SEEK) huh('main.js 에서 같이 듣기 부품(bgmPanelMode · bgmSignalChannel · bgmListenUrl · openListenTrack · bgmSeek)을 못 오려냈다 — §4 를 건너뛴다');
else {
  /* 4-1. 반복 없음 — 플레이리스트 «한 곡 반복» 이 켜져 있어도. 곡 끝에서 신호 한 번 */
  {
    const P = makePage(20.3); const M = makeListenMain(P, { loop: true });
    M.bgmForcePlay(); P.steps(60);
    chk(P.video.loop === false && P.count(/^TWPL:ended$/) === 1 && P.count(/^TWPL:loop$/) === 0 && P.video.paused,
        '★ 같이 듣기는 «한 곡 반복» 이 남아 있어도 반복하지 않고 곡 끝에서 TWPL:ended 를 한 번 보낸다 (DJ 가 다음 곡으로 넘긴다)');
    M.handlers['companion:setBgmLoop']({}, true); P.step();
    chk(P.ctx.__twplLoop === false && M.bgmPlLoop === true, '  ↳ 같이 듣기 중에 반복을 켜도 페이지에는 걸지 않고 값만 기억한다 (플레이리스트로 돌아오면 그때 심는다)');
    const Q = makePage(20.3); const N = makeListenMain(Q, { mode: 'playlist', loop: true }); N.bgmForcePlay(); Q.step();
    chk(Q.video.loop === true, '  ↳ 플레이리스트 모드는 예전처럼 «한 곡 반복» 이면 loop');
  }
  /* 4-2. 하트비트 넷째 칸 = 광고 중 */
  {
    const P = makePage(200); const M = makeListenMain(P);
    M.bgmForcePlay(); P.steps(21);
    const hb = P.msgs.filter(m => /^TWPL:hb:/.test(m));
    const last = hb[hb.length - 1] || '';
    const main = P.video, ad = makeVideo(15); P.ad = true; P.video = ad; P.steps(20);
    const hb2 = P.msgs.filter(m => /^TWPL:hb:/.test(m)); const adBeat = hb2[hb2.length - 1] || '';
    chk(/^TWPL:hb:\d+\|200\|0\|0$/.test(last) && /\|1$/.test(adBeat), '★ 하트비트 넷째 칸이 광고 중을 알린다 — 본 영상 0 · 광고 1 (' + last + ' · ' + adBeat + ')');
    P.ad = false; P.video = main;
  }
  /* 4-3. 위치 맞추기 — listen 모드 · 광고 아닐 때만 */
  {
    const P = makePage(300); const M = makeListenMain(P);
    M.bgmForcePlay(); P.steps(4);
    M.handlers['companion:bgmSeek']({}, 42.9);
    chk(Math.floor(P.video.currentTime) === 42, '★ bgmSeek 는 같이 듣기 재생 창의 위치를 그 초로 옮긴다');
    const before = P.video.currentTime;
    M.handlers['companion:bgmSeek']({}, -3); M.handlers['companion:bgmSeek']({}, 'x');
    chk(P.video.currentTime === before, '  ↳ 음수 · 숫자 아님은 무시');
    const ad = makeVideo(15); const main = P.video; P.ad = true; P.video = ad; ad.currentTime = 3;
    M.handlers['companion:bgmSeek']({}, 100);
    chk(ad.currentTime === 3, '★ 광고 중에는 옮기지 않는다 (광고 위치를 노래 위치로 감지 않게)');
    P.ad = false; P.video = main;
    const Q = makePage(300); const N = makeListenMain(Q, { mode: 'playlist' }); N.bgmForcePlay(); Q.steps(4);
    const qb = Q.video.currentTime; N.handlers['companion:bgmSeek']({}, 100);
    chk(Q.video.currentTime === qb, '  ↳ 플레이리스트 · 마이홈 모드에서는 옮기지 않는다');
    const W = makeListenMain(null); let threw = false; try{ W.handlers['companion:bgmSeek']({}, 10); }catch(_){ threw = true; }
    chk(!threw, '  ↳ 재생 창이 없어도 죽지 않는다');
  }
  /* 4-4. 시작 위치로 열기 · 신호 통로 · 배치 */
  {
    const M = makeListenMain(null);
    const u1 = M.bgmListenUrl('https://www.youtube.com/watch?v=jfKfPfyJRdk', 83.7);
    const u0 = M.bgmListenUrl('https://www.youtube.com/watch?v=jfKfPfyJRdk&t=999s', 0);
    chk(/[?&]v=jfKfPfyJRdk/.test(u1) && /[?&]t=83s(&|$)/.test(u1) && !/[?&]t=/.test(u0) && M.bgmListenUrl('not a url', 5) === null && M.bgmListenUrl('javascript:alert(1)', 5) === null,
        '시작 위치는 유튜브 주소의 t(초 · 내림)로 · 0 이면 지난 t 를 지운다 · 주소가 아니면 null');
    M.handlers['companion:openListenTrack']({}, 'https://www.youtube.com/watch?v=jfKfPfyJRdk', '곡', 30);
    M.handlers['companion:openListenTrack']({}, 'javascript:alert(1)', '곡', 30);
    chk(M.opened.length === 1 && M.opened[0][2] === 'listen' && /t=30s/.test(M.opened[0][0]), '★ openListenTrack 은 listen 주인으로 연다 · 주소가 아니면 열지 않는다(유튜브 허용 목록은 bgmOpen 이 다시 본다)');
    chk(M.bgmSignalChannel('playlist') === 'companion:bgmTrackEnd' && M.bgmSignalChannel('listen') === 'companion:listenSignal' && M.bgmSignalChannel('home') === null,
        '★ 신호 통로가 주인마다 따로 — 플레이리스트는 bgmTrackEnd · 같이 듣기는 listenSignal · 마이홈은 없음 (한 신호를 두 곳이 해석하지 않게)');
    chk(M.bgmPanelMode('listen') && M.bgmPanelMode('playlist') && !M.bgmPanelMode('home'), '  ↳ 같이 듣기도 플레이리스트처럼 패널 뒤에 숨는다(마이홈을 따라가지 않음)');
  }
  /* 4-4b. 배치 — 같이 듣기는 마이홈 좌표를 무시하고 플레이리스트 패널 뒤에 숨는다(처리기를 오려 가짜 배치 함수로 센다) */
  {
    const IPC_BB = cutIpc(MAIN, 'companion:setBgmBounds'), IPC_PB = cutIpc(MAIN, 'companion:setPlBounds'), APPLY = cutFn(MAIN, 'bgmApplyMode');
    if(!IPC_BB || !IPC_PB || !APPLY) huh('배치 처리기(setBgmBounds · setPlBounds · bgmApplyMode)를 못 오려냈다');
    else {
      const run = (mode) => {
        const calls = []; const handlers = {};
        const st = { bgmMode: mode, bgmRenderRect: null, bgmPlRect: null, calls,
          bgmWin: { isDestroyed: () => false, setMinimumSize(){} },
          bgmPositionRelativeToMain: () => calls.push('main'), bgmPositionBehindPlaylist: () => calls.push('panel'), bgmLayoutView(){},
          ipcMain: { on: (ch, fn) => { handlers[ch] = fn; } } };
        vm.createContext(st);
        vm.runInContext([L_FNS[0], IPC_BB, IPC_PB, APPLY].join('\n'), st);
        handlers['companion:setBgmBounds']({}, { x: 1, y: 1, w: 10, h: 10 });
        handlers['companion:setPlBounds']({}, { x: 1, y: 1, w: 10, h: 10 });
        st.bgmApplyMode();
        return calls.join();
      };
      chk(run('listen') === 'panel,panel' && run('playlist') === 'panel,panel' && run('home') === 'main,main',
          '★ 배치: 같이 듣기 · 플레이리스트는 마이홈 좌표를 무시하고 패널 뒤로 · 마이홈은 예전처럼 마이홈을 따라간다 (' + run('listen') + ' / ' + run('home') + ')');
    }
  }
  /* 4-5. 플레이리스트 하트비트 해석은 넷째 칸이 붙어도 그대로 */
  if(rMissing.length || !KIND) huh('플레이리스트 함수를 못 찾아 4-5 를 건너뛴다');
  else {
    const A = makeRenderer(), B = makeRenderer();
    A._plWatchBeat('10|200|0'); B._plWatchBeat('10|200|0|1');
    chk(A._plWatchPos === B._plWatchPos && A._plWatchDur === B._plWatchDur && A._plWatchPos === 10, '플레이리스트는 하트비트 앞 세 칸만 읽는다 — 넷째 칸(광고)이 붙어도 같은 결과');
  }
  /* 4-6. mutation test — 하나라도 못 잡으면 빨강 */
  {
    const brokeLoop = MAIN.replace("function bgmLoopOn(){ return bgmPlLoop && bgmMode === 'playlist'; }", 'function bgmLoopOn(){ return bgmPlLoop; }');
    const st = { bgmMode: 'listen', bgmVolume: 0.5, bgmPlLoop: true, console: { log(){} }, bgmView: null, ipcMain: { on(){} } };
    const P = makePage(20.3); st.bgmView = { webContents: { isDestroyed: () => false, mainFrame: { executeJavaScript: c => { P.run(c); return Promise.resolve(); } } } };
    vm.createContext(st);
    vm.runInContext([cutFn(brokeLoop, 'bgmExec'), cutConst(brokeLoop, 'BGM_IS_AD_JS'), cutFn(brokeLoop, 'bgmSignalChannel'), cutFn(brokeLoop, 'bgmLoopOn'), cutFn(brokeLoop, 'bgmForcePlay')].join('\n'), st);
    st.bgmForcePlay(); P.steps(60);
    chk(brokeLoop !== MAIN && P.count(/^TWPL:ended$/) === 0, 'mutation test: 같이 듣기에서 반복을 안 끄면 곡 끝 신호가 사라진다 (4-1 이 잡는다)');
    const brokeSrc = MAIN.replace(" if(__twIsAd()) return; var v=", ' var v=');
    const brokeAd = cutFn(brokeSrc, 'bgmExec') + '\n' + cutConst(brokeSrc, 'BGM_IS_AD_JS') + '\n' + cutIpc(brokeSrc, 'companion:bgmSeek');
    const st2 = { bgmMode: 'listen', Math, Number, isFinite, ipcMain: { on: (c, f) => { st2.h = f; } } };
    const P2 = makePage(300); const ad = makeVideo(15); P2.ad = true; P2.video = ad; ad.currentTime = 3;
    st2.bgmView = { webContents: { isDestroyed: () => false, mainFrame: { executeJavaScript: c => { P2.run(c); return Promise.resolve(); } } } };
    vm.createContext(st2); vm.runInContext(brokeAd, st2); st2.h({}, 100);
    chk(brokeSrc !== MAIN && ad.currentTime === 100, 'mutation test: 광고 확인을 빼면 광고 위치를 감는다 (4-3 이 잡는다)');
  }
}

say('\n── 5. 유튜브 오류 화면 — 넘기기 전에 문구 · 위치를 진단 기록에 (렌더러로는 안 넘긴다)');
{
  const ERRC = cutConst(MAIN, 'BGM_ERRINFO'), LINE = cutFn(MAIN, 'bgmErrInfoLine'), RELAY = cutFn(MAIN, 'bgmRelaySignal');
  if(!FORCE || SHARED.some(x => !x) || !ERRC || !LINE || !RELAY) huh('main.js 에서 오류 진단 부품(BGM_ERRINFO · bgmErrInfoLine · bgmRelaySignal)을 못 오려냈다 — §5 를 건너뛴다');
  else {
    /* main 쪽 받는 곳 — 실물 bgmRelaySignal 에 가짜 창 · 가짜 진단 기록을 준다 */
    const makeRelay = (src, { url = 'https://www.youtube.com/watch?v=jfKfPfyJRdk', mode = 'playlist', win = true } = {}) => {
      const sent = [], logs = [];
      const st = { URL, Number, Math, String, bgmMode: mode, _diagLog: m => logs.push(m),
        bgmView: { webContents: { getURL: () => url } },
        mainWindow: win ? { isDestroyed: () => false, webContents: { isDestroyed: () => false, send: (c, b) => sent.push([c, b]) } } : null };
      vm.createContext(st);
      vm.runInContext([cutConst(src, 'BGM_ERRINFO'), cutFn(src, 'bgmErrInfoLine'), cutFn(src, 'bgmRelaySignal')].join('\n'), st);
      st.sent = sent; st.logs = logs;
      return st;
    };
    /* 5-1. 페이지 — 오류 화면이 뜨면 errinfo 한 번 → err 한 번, 그 순서로 */
    const P = makePage(200); const M = makeMain(P);
    M.bgmForcePlay(); P.steps(20);   // 10초 들었다
    chk(P.count(/^TWPL:(errinfo|err)/) === 0, '오류 화면이 없으면 errinfo · err 를 보내지 않는다');
    P.err = '동영상을\n 재생할 수   없습니다|나중에 다시 시도';
    P.steps(6);
    const sig = P.msgs.filter(m => /^TWPL:(errinfo|err)/.test(m));
    chk(sig.length === 2 && /^TWPL:errinfo:/.test(sig[0]) && sig[1] === 'TWPL:err', '오류 화면이 뜨면 errinfo 한 번 뒤에 err 한 번 — 여러 tick 이 지나도 한 벌 (' + sig.length + '개)');
    chk(/^TWPL:errinfo:10\|200\|0\|동영상을 재생할 수 없습니다\|나중에 다시 시도$/.test(sig[0] || ''), 'errinfo 는 위치|길이|광고|문구 — 줄바꿈 · 겹친 공백은 한 칸으로 (' + sig[0] + ')');
    {
      const Q = makePage(200); makeMain(Q).bgmForcePlay(); Q.err = 'x'.repeat(500); Q.steps(2);
      const m = Q.msgs.find(x => /^TWPL:errinfo:/.test(x)) || '';
      chk(m.split('|').slice(3).join('|').length === 200, '문구는 200자에서 자른다');
      const H = makePage(200); makeMain(H, { mode: 'home' }).bgmForcePlay(); H.err = '오류'; H.steps(4);
      chk(H.count(/^TWPL:(errinfo|err)/) === 0, '마이홈 BGM 은 예전처럼 오류 신호를 보내지 않는다');
      const A = makePage(200); makeMain(A).bgmForcePlay(); A.ad = true; A.err = '오류'; A.steps(2);
      chk(/^TWPL:errinfo:\d+\|200\|1\|오류$/.test(A.msgs.find(x => /^TWPL:errinfo:/.test(x)) || ''), '광고 중에 뜬 오류는 광고 칸이 1 이다');
    }
    /* 5-2. main — errinfo 는 진단 기록에만, 그 밖의 신호는 예전처럼 렌더러로 */
    const R = makeRelay(MAIN);
    R.bgmRelaySignal('companion:bgmTrackEnd', sig[0]);
    chk(R.sent.length === 0 && R.logs.length === 1, '★ errinfo 는 렌더러로 넘기지 않는다 — 넘기면 렌더러가 «곡 끝남» 으로 읽어 한 곡을 더 넘긴다');
    chk(/영상=jfKfPfyJRdk · 위치 10\/200초 · 광고=아니오 · 문구=«동영상을 재생할 수 없습니다\|나중에 다시 시도»$/.test(R.logs[0] || '') && /모드=playlist/.test(R.logs[0] || ''),
        '진단 줄에 영상 · 위치 · 광고 · 문구 · 모드가 적힌다 (' + R.logs[0] + ')');
    R.bgmRelaySignal('companion:bgmTrackEnd', 'TWPL:err'); R.bgmRelaySignal('companion:bgmTrackEnd', 'TWPL:hb:3|200|0|0');
    chk(R.sent.length === 2 && R.sent[0][1] === 'err' && R.sent[1][1] === 'hb:3|200|0|0' && R.sent[0][0] === 'companion:bgmTrackEnd' && R.logs.length === 1,
        'err · 하트비트는 예전처럼 접두어를 떼고 렌더러로 간다');
    const noWin = makeRelay(MAIN, { win: false });
    let threw = false; try{ noWin.bgmRelaySignal('companion:bgmTrackEnd', 'TWPL:err'); }catch(_){ threw = true; }
    chk(!threw, '메인 창이 없어도 죽지 않는다');
    /* 5-3. 경계값 — 페이지가 준 값은 믿지 않는다 */
    const line = (msg, url) => R.bgmErrInfoLine(msg, url, 'listen');
    chk(/영상=\(모름\) · 위치 \?\/\?초 · 광고=아니오 · 문구=«\(없음\)»$/.test(line('TWPL:errinfo:', 'not a url')), '빈 값 · 주소 아님 → 모름 · ? · 없음 으로 적는다');
    chk(/위치 \?\/\?초/.test(line('TWPL:errinfo:abc|-1|1|글', '')) && /광고=예/.test(line('TWPL:errinfo:abc|-1|1|글', '')), '숫자 칸은 숫자로만 — 글자 · 음수(길이 모름)는 ?');
    chk(/영상=\(모름\)/.test(line('TWPL:errinfo:1|2|0|글', 'https://www.youtube.com/watch?v=' + 'a'.repeat(40))) && /영상=\(모름\)/.test(line('TWPL:errinfo:1|2|0|글', 'https://www.youtube.com/watch?v=a%0Ab')),
        '영상 id 는 영숫자 · - · _ 20자까지만 적는다');
    chk(!/[\r\n]/.test(line('TWPL:errinfo:1|2|0|가\n나\r\n다', '')) && line('TWPL:errinfo:1|2|0|' + 'y'.repeat(999), '').length < 330, '문구의 줄바꿈을 지우고 200자에서 자른다 (진단 줄이 여러 줄이 되지 않게)');
    /* 5-4. mutation test */
    {
      const broke = MAIN.replace("      _diagLog(bgmErrInfoLine(msg, url, bgmMode));\n      return;", '      _diagLog(bgmErrInfoLine(msg, url, bgmMode));');
      const B = makeRelay(broke); B.bgmRelaySignal('companion:bgmTrackEnd', sig[0]);
      chk(broke !== MAIN && B.sent.length === 1, 'mutation test: errinfo 뒤 return 을 빼면 렌더러로 샌다 (5-2 가 잡는다)');
      const broke2 = MAIN.replace('if(PL && !sent){ var er=', 'if(PL){ var er=');
      const st = { bgmMode: 'playlist', bgmVolume: 0.5, bgmPlLoop: false, console: { log(){} }, ipcMain: { on(){} } };
      const P2 = makePage(200); st.bgmView = { webContents: { isDestroyed: () => false, mainFrame: { executeJavaScript: c => { P2.run(c); return Promise.resolve(); } } } };
      vm.createContext(st);
      vm.runInContext([cutFn(broke2, 'bgmExec'), cutConst(broke2, 'BGM_IS_AD_JS'), cutFn(broke2, 'bgmSignalChannel'), cutFn(broke2, 'bgmLoopOn'), cutFn(broke2, 'bgmForcePlay')].join('\n'), st);
      st.bgmForcePlay(); P2.err = '오류'; P2.steps(6);
      chk(broke2 !== MAIN && P2.count(/^TWPL:errinfo:/) > 1, 'mutation test: 한 번만 보내는 조건을 빼면 tick 마다 errinfo 가 쌓인다 (5-1 이 잡는다)');
    }
  }
}

say('');
say(fail || unknown
  ? `✗ 문제 ${fail}건${unknown ? ` · 검사 못함 ${unknown}건` : ''}`
  : `✓ 전부 통과 (${pass}항목)`);
process.exit(fail ? 1 : (unknown ? 2 : 0));
