/* sim-bgm-diag.js — 🔍 플레이리스트 소리 진단 줄(status/bgm-diag.js) · main.js 광고 게이트가 보내는 값
   ・1절: 순수 함수 — read(모양 맞추기) · suspect(저절로 띄울 때 · 경계값) · line(한 줄 글)
   ・2절: 화면 — 가짜 창에서 돌린다: 이상하면 뜨고 풀리면 숨음 · 아이콘으로 켜고 끔 · 곡이 닫히거나 마이홈이 가져가면 비움 · textContent 로만 · companion 없으면 조용히
   ・3절: main.js 게이트 — 페이지에 넣는 글을 가짜 유튜브 페이지에서 돌려 진단 값이 오는지 · 음소거 판정은 그대로인지 · 보내기는 플레이리스트 모드에서만
   ・5절: mutation test */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = fs.existsSync(path.join(__dirname, 'app')) ? __dirname : path.join(__dirname, '..');
const P = (...a) => path.join(ROOT, ...a);
const find = (rel) => fs.existsSync(P(rel)) ? P(rel) : path.join(__dirname, path.basename(rel));
const need = ['app/parts/status/bgm-diag.js', 'main.js', 'preload.js', 'app/parts/app.js'];
const SRC = {};
for(const r of need){ const f = find(r); if(!fs.existsSync(f)){ console.log('  ? 원본 못 찾음 — ' + r); process.exit(2); } SRC[r] = fs.readFileSync(f, 'utf8'); }

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { if(ok){ pass++; say('  ✓ ' + msg); } else { fail++; say('  ✗ ' + msg); } };

/* 가짜 화면 */
function mkEl(id){
  return { id, hidden: false, textContent: '', _html: null, listeners: {},
    set innerHTML(v){ this._html = v; }, get innerHTML(){ return this._html; },
    addEventListener(t, f){ (this.listeners[t] = this.listeners[t] || []).push(f); },
    fire(t){ (this.listeners[t] || []).forEach(f => f({ stopPropagation(){} })); } };
}
function load(src, o){
  o = o || {};
  const els = { myPlDiag: o.noEl ? null : mkEl('myPlDiag'), myPlVolIco: mkEl('myPlVolIco') };
  const doc = { getElementById: (id) => els[id] || null };
  const w = {};
  const clk = { now: 1000, timers: [] };
  const DateX = { now: () => clk.now };
  const st = (fn, ms) => { const t = { fn, at: clk.now + ms }; clk.timers.push(t); return t; };
  const ct = (t) => { clk.timers = clk.timers.filter(x => x !== t); };
  /* 시계를 ms 만큼 돌린다 — 그 사이 걸린 타이머도 돈다 */
  clk.go = (ms) => { const end = clk.now + ms; for(;;){ const t = clk.timers.filter(x => x.at <= end).sort((a, b) => a.at - b.at)[0];
    if(!t) break; clk.now = t.at; ct(t); t.fn(); } clk.now = end; };
  new Function('window', 'document', 'module', 'Date', 'setTimeout', 'clearTimeout', src)(w, doc, undefined, DateX, st, ct);
  const cb = { noise: 'running', app: { rosetta: true, arch: 'x64', audioGone: 2, audioGoneReason: 'crashed' }, asked: 0 };
  const comp = o.noCompanion ? undefined : {
    onBgmDiag: (f) => { cb.diag = f; }, onBgmClosed: (f) => { cb.closed = f; }, onBgmMode: (f) => { cb.mode = f; },
    getAudioDiag: () => { cb.asked++; return Promise.resolve(cb.app); },
  };
  return { M: w.TwBgmDiag, w, els, cb, clk, mk: () => w.TwBgmDiag.createBgmDiag({ companion: comp, noiseState: () => cb.noise }) };
}
const STUCK = { gateMuted: true, audible: false, isAd: false, videos: 1, vol: 0.8, want: 0.8, vMuted: false, paused: false, pVol: 80, pMuted: false, mutedMs: 12000, fail: 0 };
const OK = Object.assign({}, STUCK, { gateMuted: false, audible: true, mutedMs: 0 });

async function behave(src){
  const r = {};
  const { M } = load(src);
  /* 1 */
  r.readBad = M.read(null) === null && M.read('x') === null && M.read(3) === null;
  const g = M.read({ gateMuted: 'yes', videos: -2, vol: NaN, want: 'x', vMuted: 1, mutedMs: -5, fail: 2.7, extra: '<b>' });
  r.readShape = g && g.gateMuted === false && g.videos === 0 && g.vol === null && g.want === null && g.vMuted === null && g.mutedMs === 0 && g.fail === 2 && !('extra' in g);
  const d = (x) => M.read(Object.assign({}, STUCK, x));
  r.suspect = M.suspect(d({})) && M.suspect(d({ mutedMs: 0 }))
    && !M.suspect(d({ isAd: true })) && !M.suspect(d({ videos: 0 })) && !M.suspect(d({ gateMuted: false }))
    && M.suspect(d({ gateMuted: false, fail: M.FAIL_MIN })) && M.suspect(d({ videos: 0, noReplyMs: M.NO_REPLY_MS })) && !M.suspect(d({ gateMuted: false, noReplyMs: M.NO_REPLY_MS - 1 })) && !M.suspect(d({ gateMuted: false, fail: M.FAIL_MIN - 1 })) && !M.suspect(null);
  r.hold = M.nextBadSince(0, d({}), 500) === 500 && M.nextBadSince(500, d({}), 900) === 500 && M.nextBadSince(500, d({ gateMuted: false }), 900) === 0
    && M.nextBadSince(0, null, 900) === 0 && !M.held(0, 99999) && !M.held(500, 500 + M.HOLD_MS - 1) && M.held(500, 500 + M.HOLD_MS);
  const L = M.line(d({}));
  r.line = L.startsWith('🔍 소리 진단') && L.includes('앱 음소거 켜짐 12초') && L.includes('광고 아님') && L.includes('영상 1개')
    && L.includes('영상 음량 80/80') && L.includes('영상 음소거 꺼짐') && L.includes('플레이어 80') && L.includes('소리 신호 없음') && !L.includes('게이트 답 없음') && !L.includes('확인 실패') && !L.includes('멈춤');
  const L2 = M.line(M.read({ fail: 3, paused: true, pMuted: true, gateMuted: false, noReplyMs: 3400, pending: 14 }));
  r.line2 = L2.includes('앱 음소거 꺼짐') && L2.includes('영상 0개') && L2.includes('영상 음량 -/-') && L2.includes('영상 음소거 -') && L2.includes('멈춤')
    && L2.includes('플레이어 - 음소거') && L2.includes('확인 실패 3회') && L2.includes('게이트 답 없음 3초(기다리는 확인 14)');
  r.lineNone = M.line(null) === '🔍 소리 진단 · 재생 중인 곡이 없어요';
  /* 앱 전체 소리 칸 — Rosetta · 오디오 프로세스 종료 · 백색소음 장치 · 모르는 값은 «-» */
  const A = M.readApp({ rosetta: true, arch: 'x64', audioGone: 3, audioGoneReason: 'crashed', extra: 1 }, 'suspended');
  const A0 = M.readApp(null, null), Abad = M.readApp({ arch: '<b>', audioGone: 'x', audioGoneReason: 'Crash!', rosetta: 'yes' }, 'weird');
  r.readApp = A.rosetta === true && A.arch === 'x64' && A.audioGone === 3 && A.audioGoneReason === 'crashed' && A.noise === 'suspended' && !('extra' in A)
    && A0.rosetta === null && A0.arch === null && A0.audioGone === null && A0.noise === 'none'
    && Abad.arch === null && Abad.audioGone === null && Abad.audioGoneReason === null && Abad.rosetta === null && Abad.noise === null;
  const LA = M.line(null, A);
  r.lineApp = LA === '🔍 소리 진단 · 재생 중인 곡이 없어요 · 앱 x64(Rosetta) · 오디오 프로세스 종료 3회(crashed) · 백색소음 장치 suspended(쉬는 중)'
    && M.line(null, A0) === '🔍 소리 진단 · 재생 중인 곡이 없어요 · 앱 - · 오디오 프로세스 종료 - · 백색소음 장치 아직 안 켬'
    && M.line(null, M.readApp({ rosetta: false, arch: 'arm64', audioGone: 0 }, 'running')).endsWith('앱 arm64 · 오디오 프로세스 종료 0회 · 백색소음 장치 running')
    && M.line(d({}), A).endsWith('소리 신호 없음 · 앱 x64(Rosetta) · 오디오 프로세스 종료 3회(crashed) · 백색소음 장치 suspended(쉬는 중)');
  /* 유튜브 창 렌더러 — 응답 없음 · 죽음은 저절로 띄우고 줄에 쓴다 */
  const H = d({ gateMuted: false, pageHungMs: 4200 }), G = d({ gateMuted: false, pageGone: 1, pageGoneReason: 'crashed' });
  r.page = M.suspect(H) && M.suspect(G) && !M.suspect(d({ gateMuted: false, pageHungMs: M.NO_REPLY_MS - 1 }))
    && M.line(H).includes('유튜브 창 응답 없음 4초') && M.line(G).includes('유튜브 창 종료 1회(crashed)') && !M.line(d({})).includes('유튜브 창')
    && M.read({ pageGoneReason: '<img>' }).pageGoneReason === null;

  /* 2 — 이상한 값은 1초마다 온다(main 과 같은 간격) */
  const e = load(src); e.mk(); const el = e.els.myPlDiag;
  const feed = (x, secs) => { for(let i = 0; i < secs; i++){ e.cb.diag(x); e.clk.go(1000); } e.cb.diag(x); };
  const s0 = el.hidden === true;
  feed(OK, 8); const s1 = el.hidden === true;
  feed(STUCK, 3); const s2 = el.hidden === true;                       // 3초 — 아직 안 뜸(곡을 불러오는 짧은 순간)
  feed(OK, 1); feed(STUCK, 4); const s3 = el.hidden === true;          // 사이에 정상이 끼면 처음부터 센다
  e.cb.diag(STUCK); e.clk.go(1000); e.cb.diag(STUCK); const s4 = el.hidden === false && el.textContent.includes('앱 음소거 켜짐 12초');   // 5초 이어짐 — 뜸
  e.cb.diag(OK); const s5 = el.hidden === true;
  r.auto = s0 && s1 && s2 && s3 && s4 && s5;
  e.els.myPlVolIco.fire('click'); const f1 = el.hidden === false && el.textContent.includes('앱 음소거 꺼짐') && el.textContent.includes('소리 신호 있음')
    && el.textContent.includes('백색소음 장치 running');
  e.clk.go(9000); e.cb.diag(OK); const f2 = el.hidden === false;
  e.els.myPlVolIco.fire('click'); e.clk.go(9000); const f3 = el.hidden === false;   // 다시 누르면 10초를 처음부터
  e.clk.go(1000); const f4 = el.hidden === true;                                      // 새 값이 안 와도 저절로 닫힌다
  e.els.myPlVolIco.fire('click'); e.cb.closed(); const f5 = el.hidden === false && el.textContent.startsWith(M.line(null));
  e.clk.go(10000);
  r.peek = f1 && f2 && f3 && f4 && f5 && el.hidden === true;
  const mode = (m) => { if(e.cb.mode) e.cb.mode(m); };
  feed(STUCK, 5); mode('playlist'); const m1 = el.hidden === false;
  mode('home'); e.cb.diag(STUCK); const m2 = el.hidden === true;                   // 비운 뒤엔 다시 5초를 센다
  feed(STUCK, 5); e.cb.closed(); const m3 = el.hidden === true;
  r.clear = m1 && m2 && m3;
  r.textOnly = el.innerHTML === null;
  /* 곡 진단에 실려 온 앱 칸 — 아이콘을 안 눌러도 저절로 뜬 줄에 그대로 쓴다 */
  const z = load(src); z.mk(); const zel = z.els.myPlDiag;
  const STUCK_APP = Object.assign({}, STUCK, { rosetta: true, arch: 'x64', audioGone: 1, audioGoneReason: 'crashed' });
  for(let i = 0; i < 6; i++){ z.cb.diag(STUCK_APP); z.clk.go(1000); }
  z.cb.diag(STUCK_APP);
  r.autoApp = zel.hidden === false && z.cb.asked === 0 && zel.textContent.includes('앱 x64(Rosetta) · 오디오 프로세스 종료 1회(crashed)');
  /* 곡이 없어도 아이콘을 누르면 main 에 앱 소리 값을 묻고 그린다 */
  const q = load(src); q.mk(); const asked0 = q.cb.asked;
  q.els.myPlVolIco.fire('click');
  await new Promise(res => setImmediate(res));
  r.askApp = asked0 === 0 && q.cb.asked === 1
    && q.els.myPlDiag.textContent === '🔍 소리 진단 · 재생 중인 곡이 없어요 · 앱 x64(Rosetta) · 오디오 프로세스 종료 2회(crashed) · 백색소음 장치 running';
  let quiet = true;
  try{ load(src, { noCompanion: true }).mk(); load(src, { noEl: true }).mk(); }catch(_){ quiet = false; }
  r.quiet = quiet;
  r.onlyTw = Object.keys(e.w).join() === 'TwBgmDiag';
  return r;
}
function report(r){
  say('── 1. 순수 함수');
  chk(r.readBad, 'read — 객체가 아니면 null');
  chk(r.readShape, '  모양 맞추기 — 틀린 칸은 null · 0 · 음수 버림 · 모르는 칸 버림');
  chk(r.suspect, 'suspect — 광고 아님 · 영상 있음 · 앱 음소거 · 확인 실패 8회부터 · 답 없음 2초부터 · 광고 · 영상 없음 · 풀림은 아님');
  chk(r.hold, 'nextBadSince · held — 이상한 상태가 시작된 때를 지키고 정상이면 0 · 5초 이어져야 보임(4.999초는 아님)');
  chk(r.line, 'line — 앱 음소거(초) · 광고 · 영상 수 · 음량(지금/목표) · 영상 음소거 · 플레이어 · 소리');
  chk(r.line2, '  모르는 값은 «-» · 멈춤 · 플레이어 음소거 · 확인 실패 횟수 · 게이트 답 없음(기다리는 확인 수)');
  chk(r.lineNone, '  값이 없으면 «재생 중인 곡이 없어요»');
  chk(r.readApp, 'readApp — Rosetta · arch · 오디오 프로세스 종료 · 백색소음 장치 · 틀린 값은 null · 장치 없음은 «none»');
  chk(r.lineApp, '  앱 전체 소리 칸 — 곡이 없어도 · 곡 진단 뒤에도 · 모르는 값은 «-»');
  chk(r.page, '유튜브 창 응답 없음(2초부터) · 렌더러 종료는 저절로 띄우고 줄에 쓴다 · 까닭은 짧은 이름만');
  say('── 2. 화면');
  chk(r.auto, '처음엔 숨김 · 정상이면 숨김 · 3초 이상은 안 뜸 · 사이에 정상이 끼면 처음부터 · 5초 이어지면 뜸 · 풀리면 숨음');
  chk(r.peek, '음량 아이콘 — 누르면 정상이어도 10초 보임 · 다시 누르면 10초를 처음부터 · 새 값이 없어도 저절로 닫힘 · 곡이 닫히면 «없어요»');
  chk(r.clear, '마이홈 BGM 이 창을 가져가거나 곡이 닫히면 낡은 값을 비운다');
  chk(r.textOnly, '  textContent 로만 넣는다(innerHTML 안 씀)');
  chk(r.autoApp, '곡 진단에 실려 온 앱 칸(Rosetta · 오디오 프로세스)을 저절로 뜬 줄에 쓴다 — 아이콘을 안 눌러도');
  chk(r.askApp, '곡이 없어도 아이콘을 누르면 main 에 앱 소리 값을 한 번 묻고 그린다');
  chk(r.quiet, '  companion · 줄 자리가 없으면 조용히 물러난다');
  chk(r.onlyTw, '  싣기만 하면 window.TwBgmDiag 하나뿐');
}

/* 3. main.js 게이트 — 페이지에 넣는 글을 꺼내 가짜 유튜브 페이지에서 돌린다 */
async function gateCheck(MAIN, PRELOAD){
  PRELOAD = PRELOAD || SRC['preload.js'];
  const r = {};
  const g0 = MAIN.indexOf('function bgmStartAdGate(){'), g1 = MAIN.indexOf('\n  }\n', g0);
  const gate = g0 > 0 ? MAIN.slice(g0, g1) : '';
  const e0 = gate.indexOf('bgmExec(\n'), e1 = gate.indexOf('\n      ).then(');
  const v0 = MAIN.indexOf('const BGM_SET_VOL_JS ='), v1 = MAIN.indexOf("'}';", v0);
  const a0 = MAIN.indexOf('const BGM_IS_AD_JS ='), a1 = MAIN.indexOf("}';", a0);   // 광고 판정 글(0.13.0 에서 상수로 뺐다)
  let BGM_IS_AD_JS = '';
  try{ BGM_IS_AD_JS = a0 > 0 ? new Function('return ' + MAIN.slice(a0 + 'const BGM_IS_AD_JS ='.length, a1 + 2).trim())() : ''; }catch(_){}
  let run = null;
  try{
    const BGM_SET_VOL_JS = new Function('return ' + MAIN.slice(v0 + 'const BGM_SET_VOL_JS ='.length, v1 + 3).trim())();
    const js = new Function('bgmVolume', 'BGM_SET_VOL_JS', 'BGM_IS_AD_JS', 'return ' + gate.slice(e0 + 'bgmExec('.length, e1).trim())(0.8, BGM_SET_VOL_JS, BGM_IS_AD_JS);
    run = (page) => new Function('document', 'window', 'localStorage', 'return ' + js)(page.doc, page.win, { setItem(){} });
  }catch(err){ say('  · 게이트 글을 못 꺼냄 — ' + err.message); }
  const mkPage = (o) => {
    const v = { volume: o.vol, muted: !!o.vMuted, paused: !!o.paused, _lock: o.lock };
    if(o.lock) Object.defineProperty(v, 'volume', { get: () => o.vol, set: () => {} });
    const player = { classList: { contains: (c) => c === 'ad-showing' && !!o.ad }, getVolume: () => o.pVol, setVolume: () => {}, isMuted: () => !!o.pMuted };
    const doc = {
      querySelector: (q) => q === 'video' ? (o.noVideo ? null : v) : (/movie_player/.test(q) ? player : null),
      querySelectorAll: (q) => q === 'video' ? (o.noVideo ? [] : [v, v].slice(0, o.videos || 1)) : [],
    };
    return { doc, win: {} };
  };
  if(run){
    try{ run(mkPage({ vol: 1 })); }catch(err){ say('  · 게이트 글이 안 돈다 — ' + err.message); run = null; }
  }
  if(run){
    const a = run(mkPage({ vol: 1, pVol: 100 }));
    r.ok = a.isAd === false && a.volOk === true && a.d && a.d.vol === 0.8 && a.d.want === 0.8 && a.d.videos === 1 && a.d.vMuted === false && a.d.pVol === 100 && a.d.pMuted === false;
    const b = run(mkPage({ vol: 0.42, lock: true, videos: 2, pMuted: true }));
    r.stuck = b.volOk === false && b.d.vol === 0.42 && b.d.videos === 2 && b.d.pMuted === true;
    const c = run(mkPage({ vol: 1, ad: true }));
    r.ad = c.isAd === true && c.d.isAd === true;
    const n = run(mkPage({ noVideo: true }));
    r.noVideo = n.volOk === false && n.d.videos === 0 && !('vol' in n.d);
  }
  r.mute = /const mute = isAd \|\| !volOk;\s*\n\s*bgmView\.webContents\.setAudioMuted\(mute\);/.test(gate) && (gate.match(/setAudioMuted\(/g) || []).length === 2;
  /* 게이트 · 보내기를 꺼내 가짜 창으로 돌린다 — 페이지가 답을 안 할 때도 1초마다 보내는가 */
  const b0 = MAIN.indexOf('  let bgmAdPoll = null;'), b1 = MAIN.indexOf('\n  }\n', MAIN.indexOf('function bgmStartAdGate(){')) + 4;
  /* 페이지에 글을 넣는 길(bgmExec)도 main.js 실물을 쓴다 — o.exec 는 mutation test 용 바꿔 끼우기 */
  const x0 = MAIN.indexOf('  function bgmExec(code){'), x1 = MAIN.indexOf('\n  }\n', x0) + 4;
  const EXEC = x0 > 0 ? MAIN.slice(x0, x1) : '';
  /* 유튜브 창 렌더러 리스너(bgmOpen) · 오디오 서비스 종료 세기(child-process-gone) — main.js 실물 조각을 가짜 이벤트로 돌린다 */
  const l0 = MAIN.indexOf('    bgmPageHungSince = 0; bgmPageGone = 0;'), l1 = MAIN.indexOf('\n    });\n', MAIN.indexOf("bgmView.webContents.on('render-process-gone'", l0)) + 8;
  const LISTEN = l0 > 0 ? MAIN.slice(l0, l1) : '';
  const aLine = MAIN.split('\n').find(x => x.includes('_audioProcGone.n++')) || '';
  let countAudio = null;
  try{ countAudio = new Function('d', '_audioProcGone', aLine); }catch(_){}
  /* 가짜 창 — Electron 처럼 webContents.executeJavaScript 는 로딩이 안 끝나면 답이 없다(o.loading).
     mainFrame.executeJavaScript 는 기다리지 않는다. o.reply: 페이지 값 · 'never' · 'fail' · 'hold'(손으로 풀기) */
  const mkRig = async (o) => {
    const t = { now: 1000, timers: [], sent: [], muted: null, asked: 0, held: [] };
    const answer = () => { t.asked++; return o.reply === 'never' ? new Promise(() => {}) : o.reply === 'fail' ? Promise.reject(new Error('x'))
      : o.reply === 'hold' ? new Promise(res => t.held.push(res)) : Promise.resolve(o.reply); };
    const wc = { isDestroyed: () => false, setAudioMuted: (m) => { t.muted = m; }, isAudioMuted: () => t.muted, isCurrentlyAudible: () => false,
      executeJavaScript: () => o.loading ? new Promise(() => {}) : answer(), mainFrame: { executeJavaScript: answer } };
    const view = { webContents: wc };
    const win = o.noWin ? null : { isDestroyed: () => false, webContents: { isDestroyed: () => false, send: (ch, d) => t.sent.push({ ch, d }) } };
    const BGM_SET_VOL_JS = '';
    const ipc = { h: {}, handle(ch, fn){ this.h[ch] = fn; } };
    t.ipc = ipc;
    const f = new Function('bgmView', 'mainWindow', 'bgmMode', 'bgmVolume', 'BGM_SET_VOL_JS', 'BGM_IS_AD_JS', 'setInterval', 'clearInterval', 'Date',
      'app', 'process', 'ipcMain', '_audioProcGone',
      (o.exec || EXEC) + MAIN.slice(b0, b1) + '\nfunction __attach(bgmView, _diagLog){\n' + LISTEN + '\n}\nreturn { start: bgmStartAdGate, committed: bgmGateCommitted, attach: __attach };');
    const aud = { n: 0, reason: '' };
    t.aud = aud;
    const g = f(view, win, o.mode || 'playlist', 0.8, BGM_SET_VOL_JS, BGM_IS_AD_JS, (fn) => { t.timers.splice(0, t.timers.length, fn); return 1; }, () => {}, { now: () => t.now },
      { runningUnderARM64Translation: o.rosetta !== false }, { arch: 'x64' }, ipc, aud);
    /* 진짜 리스너를 가짜 webContents 에 건다 — t.emit('unresponsive') 처럼 쏜다 */
    const hs = {};
    g.attach({ webContents: { on: (ev, fn) => { hs[ev] = fn; } } }, () => {});
    t.emit = (ev, d) => { if(hs[ev]) hs[ev]({}, d); };
    t.tick = async (k) => { for(let i = 0; i < k; i++){ t.now += 250; t.timers.forEach(fn => fn()); await new Promise(r => setImmediate(r)); } };
    t.g = g;
    g.start();
    if(!o.noNav) g.committed();   // 새 곡 문서가 열렸다(did-navigate)
    await t.tick(o.ticks || 8);
    return t;
  };
  try{
    const page = { isAd: false, volOk: true, d: { isAd: false, videos: 1, want: 0.8, vol: 0.8, vMuted: false } };
    const never = await mkRig({ reply: 'never', ticks: 9 });
    const nd = never.sent.length ? never.sent[never.sent.length - 1].d : {};
    r.never = never.sent.length === 2 && never.sent.every(x => x.ch === 'companion:bgmDiag') && nd.gateMuted === true && nd.pending >= 7 && nd.noReplyMs >= 2000
      && nd.videos === undefined && never.muted === true;
    r.neverShown = !!(R0 && R0.suspect(R0.read(nd))) && R0.line(R0.read(nd)).includes('게이트 답 없음 2초');
    const ok = await mkRig({ reply: page, ticks: 9 });
    const od = ok.sent.length ? ok.sent[ok.sent.length - 1].d : {};
    r.okSend = ok.sent.length === 2 && od.gateMuted === false && od.videos === 1 && od.vol === 0.8 && od.pending <= 1 && od.noReplyMs < 1000 && od.mutedMs === 0 && od.fail === 0
      && !(R0 && R0.suspect(R0.read(od)));
    const bad = await mkRig({ reply: 'fail', ticks: 9 });
    const bd = bad.sent.length ? bad.sent[bad.sent.length - 1].d : {};
    r.failSend = bd.fail >= 7 && bd.pending === 0 && bd.gateMuted === true && bd.mutedMs >= 2000;
    const home = await mkRig({ reply: page, mode: 'home' });
    let noWinOk = true; try{ await mkRig({ reply: page, noWin: true }); }catch(_){ noWinOk = false; }
    r.onlyPl = home.sent.length === 0 && noWinOk;
    /* 로딩이 영영 안 끝나는 페이지(B-1022-6 맥) — 그래도 확인이 돌아 음소거가 풀린다 */
    const slow = await mkRig({ reply: page, loading: true, ticks: 9 });
    r.stuckLoad = slow.muted === false && slow.asked >= 8;
    const brokeExec = await mkRig({ reply: page, loading: true, ticks: 9,
      exec: 'function bgmExec(code){ return bgmView.webContents.executeJavaScript(code); }\n' });
    r.stuckLoadBreak = brokeExec.muted === true && brokeExec.asked === 0;
    /* 새 곡 문서가 열리기 전 — 앞 곡 문서에 묻지 않고 음소거 그대로 · 진단은 답 없음으로 계속 보낸다 */
    const pre = await mkRig({ reply: page, noNav: true, ticks: 9 });
    const pd = pre.sent.length ? pre.sent[pre.sent.length - 1].d : {};
    r.preNav = pre.asked === 0 && pre.muted === true && pre.sent.length === 2 && pd.pending === 0 && pd.noReplyMs >= 2000;
    pre.g.committed(); await pre.tick(2);
    r.preNavThen = pre.asked >= 1 && pre.muted === false;
    /* 앱 전체 소리 · 유튜브 창 렌더러 — 진단에 실리고, 곡이 없을 때 묻는 길(companion:audioDiag)도 같은 값 */
    const ap = await mkRig({ reply: 'never', ticks: 1 });
    ap.emit('unresponsive'); await ap.tick(12);
    ap.emit('render-process-gone', { reason: 'crashed', exitCode: 1 }); ap.emit('render-process-gone', { reason: 'oom', exitCode: 2 });
    if(countAudio){
      countAudio({ type: 'Utility', serviceName: 'audio.mojom.AudioService', name: 'Audio Service', reason: 'crashed' }, ap.aud);
      countAudio({ type: 'GPU', name: 'GPU', reason: 'crashed' }, ap.aud);
      countAudio({ type: 'Utility', serviceName: 'network.mojom.NetworkService', name: 'Network Service', reason: 'crashed' }, ap.aud);
    }
    await ap.tick(4);
    const apd = ap.sent.length ? ap.sent[ap.sent.length - 1].d : {};
    const asked = ap.ipc.h['companion:audioDiag'] ? ap.ipc.h['companion:audioDiag']() : null;
    r.appSend = apd.rosetta === true && apd.arch === 'x64' && apd.audioGone === 1 && apd.audioGoneReason === 'crashed'
      && apd.pageHungMs >= 3000 && apd.pageGone === 2 && apd.pageGoneReason === 'oom'
      && !!asked && asked.rosetta === true && asked.arch === 'x64' && asked.audioGone === 1 && !('pageGone' in asked);
    const noRo = await mkRig({ reply: 'never', ticks: 4, rosetta: false });
    r.noRosetta = noRo.sent.length > 0 && noRo.sent[noRo.sent.length - 1].d.rosetta === false;
    /* 응답이 돌아오면 응답 없음 시간을 0 으로 */
    ap.emit('responsive'); await ap.tick(4);
    const rd = ap.sent[ap.sent.length - 1].d;
    r.responsive = rd.pageHungMs === 0 && rd.pageGone === 2;
    /* 배선 — preload 실물의 getAudioDiag 가 묻는 채널이 main 이 받는 채널과 같은가 */
    r.channel = false;
    try{
      let exposed = null; const invoked = [];
      const fakeElectron = { contextBridge: { exposeInMainWorld: (k, v) => { if(k === 'companion') exposed = v; } },
        ipcRenderer: { sendSync: () => 'prod', send(){}, on(){}, invoke: (ch) => { invoked.push(ch); return Promise.resolve(null); } } };
      new Function('require', PRELOAD)((m) => m === 'electron' ? fakeElectron : {});
      if(exposed && typeof exposed.getAudioDiag === 'function'){ await exposed.getAudioDiag(); }
      r.channel = invoked.length === 1 && typeof ap.ipc.h[invoked[0]] === 'function';
    }catch(err){ say('  · preload 를 못 돌림 — ' + err.message); }
    /* 앞 곡 때 보낸 확인의 답이 새 곡이 시작된 뒤에 와도 음소거를 풀지 않는다 */
    const late = await mkRig({ reply: 'hold', ticks: 1 });
    const n0 = late.held.length;
    late.g.start();                                   // 다음 곡(음소거 · 아직 안 열림)
    late.held.forEach(res => res(page)); await new Promise(r => setImmediate(r));
    r.stale = n0 >= 1 && late.muted === true;
  }catch(err){ say('  · 게이트를 못 돌림 — ' + err.message); }
  return r;
}
function gateReport(r){
  say('── 3. main.js 게이트');
  chk(r.ok, '정상 페이지 — 음량을 맞추고 volOk · 진단 값(음량 · 목표 · 영상 수 · 음소거 · 플레이어)을 같이 돌려준다');
  chk(r.stuck, '  음량이 안 바뀌는 영상 — volOk 거짓 · 그 음량과 영상 수 · 플레이어 음소거가 진단에 실린다');
  chk(r.ad, '  광고 — isAd 가 진단에도 실린다');
  chk(r.noVideo, '  영상이 없으면 volOk 거짓 · 영상 0개');
  chk(r.mute, '음소거 판정은 그대로(광고이거나 음량이 안 맞으면) — setAudioMuted 는 시작 · 판정 두 곳뿐');
  chk(r.never, '페이지가 답을 안 해도 1초마다 보낸다 — 앱 음소거 켜짐 · 기다리는 확인 수 · 답 없음 2초 · 페이지 값 없음');
  chk(r.neverShown, '  그 값이면 줄이 저절로 뜨고 «게이트 답 없음» 을 쓴다');
  chk(r.okSend, '  정상 — 음소거 풀림 · 페이지 값 실림 · 답 없음 1초 아래 · 줄은 안 뜸');
  chk(r.failSend, '  확인이 실패하면 실패 수 · 음소거 지속이 오른다');
  chk(r.onlyPl, '  마이홈 BGM 일 땐 안 보낸다 · 메인 창이 없어도 안 깨진다');
  chk(r.stuckLoad, '로딩이 안 끝나는 페이지(webContents.executeJavaScript 가 답 없음)에서도 확인이 돌아 음소거가 풀린다(B-1022-6)');
  chk(r.stuckLoadBreak, '  mutation test — 글 넣는 길을 webContents.executeJavaScript 로 되돌리면 한 번도 못 묻고 음소거 그대로');
  chk(r.preNav, '새 곡 문서가 열리기(did-navigate) 전엔 묻지 않는다 — 음소거 그대로 · 진단은 «답 없음» (기다리는 확인 0)');
  chk(r.preNavThen, '  열리면 바로 묻고 음소거가 풀린다');
  chk(r.stale, '앞 곡 때 보낸 확인의 답이 늦게 와도 새 곡의 음소거를 풀지 않는다');
  chk(r.appSend, '진단에 Rosetta · arch · 오디오 프로세스 종료 · 유튜브 창 응답 없음 · 종료가 실린다 · companion:audioDiag 는 앱 값만');
  chk(r.noRosetta, '  Rosetta 가 아니면 false');
  chk(r.channel, '배선 — preload 의 getAudioDiag 가 묻는 채널을 main 이 받는다');
  chk(r.responsive, '  유튜브 창이 응답을 되찾으면 응답 없음 0 · 종료 횟수는 남는다');
}

const MOD = SRC['app/parts/status/bgm-diag.js'];
/* 배선 — app.js 실물의 진단 줄 만드는 줄이 백색소음 상태를 함수로 넘기는가(빠지면 줄이 보일 때 던져서 진단 줄이 통째로 죽는다) */
function appWire(APP){
  const ln = APP.split('\n').find(x => x.includes('TwBgmDiag.createBgmDiag(')) || '';
  let got = null;
  try{ new Function('TwBgmDiag', 'window', 'noiseMod', ln)({ createBgmDiag: (d) => { got = d; } }, { companion: {} }, { audioState: () => 'running' }); }catch(_){}
  return !!got && typeof got.noiseState === 'function' && got.noiseState() === 'running' && !!got.companion;
}
const R0 = load(MOD).M;
(async () => {
const R = await behave(MOD);
report(R);
const G = await gateCheck(SRC['main.js']);
gateReport(G);

say('── 4. 배선');
chk(appWire(SRC['app/parts/app.js']), 'app.js 가 진단 줄에 companion · noiseState(백색소음 장치 상태)를 넘긴다');

say('── 5. mutation test');
{
  const broken = (from, to) => { if(!MOD.includes(from)) return null; return behave(MOD.replace(from, to)); };
  const b1 = await broken('return d.gateMuted && !d.isAd &&', 'return d.gateMuted &&');
  chk(b1 && !b1.suspect, '광고 조건을 빼면 1절 suspect 가 빨강');
  const b2 = await broken('el.textContent = line(last,', 'el.innerHTML = line(last,');
  const b4 = await broken('const show = now < peekUntil || held(badSince, now);', 'const show = now < peekUntil || suspect(last);');
  chk(b4 && !b4.auto, '이어지는지 안 보고 바로 띄우면 2절이 빨강');
  const b5 = await broken('    peekT = setTimeout(paint, PEEK_MS);\n', '');
  chk(b5 && !b5.peek, '10초 뒤 닫는 타이머를 빼면 2절이 빨강');
  chk(b2 && !b2.textOnly, 'innerHTML 로 넣으면 2절이 빨강');
  const b3 = await broken("companion.onBgmMode((mode) => { if(mode !== 'playlist') clear(); });", '');
  chk(b3 && !b3.clear, '마이홈이 창을 가져갈 때 안 비우면 2절이 빨강');
  const M = SRC['main.js'];
  const g1 = await gateCheck(M.replace("if(bgmMode !== 'playlist' || (++bgmDiagTick % 4)) return;", 'if(++bgmDiagTick % 4) return;'));
  chk(!g1.onlyPl, '마이홈 BGM 에도 보내면 3절이 빨강');
  const g4 = await gateCheck(M.replace('      bgmSendDiag();\n      if(!bgmGateReady) return;\n', '      if(!bgmGateReady) return;\n').replace("bgmGateFail = 0; bgmGateLastD = (r && r.d) || null;", "bgmGateFail = 0; bgmGateLastD = (r && r.d) || null; bgmSendDiag();"));
  chk(!g4.never, '답이 올 때만 보내면 3절(답 안 함)이 빨강');
  const g5 = await gateCheck(M.replace('      if(!bgmGateReady) return;\n', ''));
  chk(g5.preNav === false, '새 곡 문서가 열리기 전에도 물으면 3절(열리기 전)이 빨강');
  const g6 = await gateCheck(M.replace('        if(gen !== bgmGateGen) return;\n', ''));
  chk(g6.stale === false, '앞 곡 답을 안 버리면 3절(늦은 답)이 빨강');
  const g7 = await gateCheck(M.replace('pageHungMs: bgmPageHungSince ? now - bgmPageHungSince : 0,', 'pageHungMs: 0,'));
  chk(g7.appSend === false, '유튜브 창 응답 없음을 안 실으면 3절(앱 소리)이 빨강');
  const g9 = await gateCheck(M.replace('if(d && /audio/i.test(', 'if(d && /zzzz/i.test('));
  chk(g9.appSend === false, '오디오 서비스 판정을 틀리게 하면 3절이 빨강');
  const g10 = await gateCheck(M.replace("      bgmPageGone++; bgmPageGoneReason", "      bgmPageGoneReason"));
  chk(g10.appSend === false, '유튜브 창 종료를 안 세면 3절이 빨강');
  const g11 = await gateCheck(M.replace("bgmView.webContents.on('responsive', () => { bgmPageHungSince = 0;", "bgmView.webContents.on('responsive', () => {"));
  chk(g11.responsive === false, '응답을 되찾아도 0 으로 안 되돌리면 3절이 빨강');
  chk(!appWire(SRC['app/parts/app.js'].replace(', noiseState: ()=>noiseMod.audioState() })', ' })')), 'app.js 가 noiseState 를 안 넘기면 4절이 빨강');
  const g12 = await gateCheck(M, SRC['preload.js'].replace("ipcRenderer.invoke('companion:audioDiag')", "ipcRenderer.invoke('companion:audioDiagX')"));
  chk(g12.channel === false, 'preload 채널 이름이 main 과 다르면 3절(배선)이 빨강');
  const g8 = await gateCheck(M.replace("rosetta: app.runningUnderARM64Translation === true,", "rosetta: false,"));
  chk(g8.appSend === false, 'Rosetta 를 늘 false 로 보내면 3절이 빨강');
  const b6 = await broken("    companion.getAudioDiag().then(", "    Promise.resolve(null).then(");
  chk(b6 && !b6.askApp, '아이콘을 눌러도 main 에 안 물으면 2절이 빨강');
  const b8 = await broken('companion.onBgmDiag((s) => { appRaw = s; last', 'companion.onBgmDiag((s) => { last');
  chk(b8 && !b8.autoApp, '곡 진단의 앱 칸을 안 받으면 2절이 빨강');
  const b7 = await broken("|| d.pageHungMs >= NO_REPLY_MS || d.pageGone > 0", "");
  chk(b7 && !b7.page, '유튜브 창 응답 없음 · 종료를 안 띄우면 1절이 빨강');
  const g2 = await gateCheck(M.replace('const mute = isAd || !volOk;', 'const mute = isAd;'));
  chk(!g2.mute, '음소거 판정을 바꾸면 3절이 빨강');
  const g3 = await gateCheck(M.replace("'if(v){ d.vol=v.volume; d.vMuted=v.muted; d.paused=v.paused; }'+", "''+"));
  chk(!g3.ok, '진단에 영상 음량을 안 실으면 3절이 빨강');
}

say('');
say('결과 ' + pass + ' · ' + fail);
process.exit(fail ? 1 : 0);
})();
