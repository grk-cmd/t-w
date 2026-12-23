#!/usr/bin/env node
/* sim-bgm-quality.js — 🩹 BGM 창 화질 고정(main.js bgmLowQuality)이 3초마다 화질을 다시 걸지 않는가 (B-1129-1)
   실행: node checks/run.js sim-bgm-quality

   [제보] 플레이리스트 음악이 3~4초마다 끊긴다.
   [옛 코드] «지금 화질이 tiny 가 아니면 tiny 를 건다» 를 3초마다 했다. tiny 가 없는 영상이거나 유튜브가 걸어도 따르지 않으면
     3초마다 화질 전환을 다시 시켜 그때마다 소리가 끊길 수 있다.
   [지금] 목표는 그 영상이 고를 수 있는 가장 낮은 단계 · 다시 거는 것은 «건 화질이 한 번 자리 잡은 뒤 되돌려졌을 때» 뿐.

   ★ 글자로 보지 않는다 — main.js 의 bgmLowQuality 를 오려 실제로 페이지에 넣을 글을 만들게 하고,
     그 글을 가짜 유튜브 플레이어(화질 목록 · 지금 화질 · 거는 함수)가 있는 페이지에서 돌린다.
   ★ main 쪽은 console-message 훅을 오려 돌린다 — 화질 신호는 진단 기록에만 가고 렌더러 · 감시 신호(_twplHeard)로 새지 않는다.
   ★ 1~4절 시나리오 · 5절 진단 줄 경계값 · 6절 mutation test. ✗(깨짐) / ?(검사 못함) 을 나눈다.
*/
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

let fail = 0, unknown = 0, pass = 0;
const say = console.log;
const ok  = m => { pass++;    say('  ✓ ' + m); };
const bad = m => { fail++;    say('  ✗ ' + m); };
const huh = m => { unknown++; say('  ? ' + m); };
const chk = (c, m) => (c ? ok(m) : bad(m));

const MAIN_PATH = [path.join(__dirname, 'main.js'), path.join(__dirname, '..', 'apps', 'desktop', 'main.js')].find(f => fs.existsSync(f));
if(!MAIN_PATH){ say('✗ main.js 를 찾을 수 없다'); process.exit(2); }
const MAIN = fs.readFileSync(MAIN_PATH, 'utf8');

/* 이름 있는 함수를 중괄호 균형으로 오려 globalThis 에 얹는다. */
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
/* `const 이름 = …;` 한 줄 */
function cutConst(src, name){
  const m = new RegExp('const\\s+' + name + '\\s*=\\s*([^\\n]*);').exec(src);
  return m ? 'globalThis.' + name + ' = ' + m[1] + ';' : null;
}
/* console-message 훅의 화살표 함수 */
function cutConsoleHook(src){
  const key = "bgmView.webContents.on('console-message', ";
  const i = src.indexOf(key); if(i < 0) return null;
  const open = src.indexOf('{', i);
  let d = 0;
  for(let j = open; j < src.length; j++){
    if(src[j] === '{') d++;
    else if(src[j] === '}' && --d === 0) return 'globalThis.hook = ' + src.slice(i + key.length, j + 1) + ';';
  }
  return null;
}

/* ═══ 가짜 유튜브 페이지 ═══
   levels: getAvailableQualityLevels() 가 돌려줄 목록 · follow: 건 화질을 따르는가(false 면 걸어도 그대로)
   page.revert(q): 유튜브가 스스로 화질을 바꾼다(광고 뒤 · 곡이 바뀐 뒤) */
function makePage({ levels = ['hd720', 'large', 'medium', 'small', 'tiny', 'auto'], start = 'hd720', follow = true, api = true } = {}){
  const msgs = [], timers = [], store = {};
  const page = { levels, q: start, follow, sets: [], msgs };
  const player = api ? {
    getAvailableQualityLevels: () => page.levels.slice(),
    getPlaybackQuality: () => page.q,
    setPlaybackQualityRange: (a, b) => { page.sets.push('range:' + a + ',' + b); if(page.follow) page.q = a; },
    setPlaybackQuality: (a) => { page.sets.push('q:' + a); if(page.follow) page.q = a; },
  } : {};
  const ctx = {
    document: { querySelector: s => (String(s).indexOf('#movie_player') === 0 ? (page.noPlayer ? null : player) : null) },
    console: { log: m => msgs.push(String(m)) },
    localStorage: { setItem: (k, v) => { store[k] = v; } },
    setInterval: fn => { timers.push(fn); return timers.length; },
    Date, JSON, String,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  page.run = code => vm.runInContext(code, ctx, { filename: 'bgm-page' });
  page.tick = (k = 1) => { for(let i = 0; i < k; i++) timers.forEach(fn => fn()); };   // 3초 한 번
  page.timers = () => timers.length;
  page.store = store;
  page.forces = () => page.sets.filter(s => s.indexOf('range:') === 0).length;
  return page;
}
function inject(src, page){
  const st = { bgmView: { webContents: { isDestroyed: () => false, mainFrame: { executeJavaScript: c => { page.run(c); return Promise.resolve(); } } } } };
  vm.createContext(st);
  const parts = [cutFn(src, 'bgmExec'), cutFn(src, 'bgmLowQuality')];
  if(parts.some(x => !x)) return null;
  vm.runInContext(parts.join('\n'), st);
  return st;
}

const M0 = inject(MAIN, makePage());
if(!M0){ huh('main.js 에서 bgmExec · bgmLowQuality 를 못 오려냈다 — 검사를 건너뛴다'); }
else {
  say('\n── 1. 보통 영상 — 가장 낮은 단계로 한 번 걸고, 자리 잡으면 더 걸지 않는다');
  {
    const P = makePage(); const M = inject(MAIN, P);
    M.bgmLowQuality();
    chk(P.forces() === 1 && P.q === 'tiny', '처음 한 번 tiny 로 건다 (' + P.sets.join(' ') + ')');
    P.tick(20);
    chk(P.forces() === 1, '자리 잡은 뒤 60초 동안 다시 걸지 않는다');
    chk(/144/.test(P.store['yt-player-quality'] || ''), '다음 로드용 저장값(yt-player-quality)은 예전처럼 144');
    chk(P.msgs.filter(m => /^TWPL:q:/.test(m)).length === 1 && P.msgs[0] === 'TWPL:q:1|hd720|tiny', '걸 때마다 TWPL:q:횟수|그때 화질|건 화질 한 줄 (' + P.msgs[0] + ')');
    M.bgmLowQuality(); M.bgmLowQuality();
    chk(P.timers() === 1, 'dom-ready · did-finish-load 로 여러 번 넣어도 3초 타이머는 하나');
  }

  say('\n── 2. ★ tiny 가 없는 영상 — 있는 것 중 가장 낮은 단계 · 3초마다 다시 걸지 않는다(B-1129-1)');
  {
    const P = makePage({ levels: ['hd1080', 'hd720', 'large', 'medium', 'small', 'auto'], start: 'hd1080' }); const M = inject(MAIN, P);
    M.bgmLowQuality(); P.tick(20);
    chk(P.q === 'small' && P.forces() === 1, 'small 로 한 번 걸고 끝 (' + P.forces() + '번)');
    const Q = makePage({ levels: ['small', 'hd720', 'medium', 'auto'], start: 'hd720' }); inject(MAIN, Q).bgmLowQuality();
    chk(Q.q === 'small', '목록 순서가 달라도 가장 낮은 단계를 고른다');
  }

  say('\n── 3. ★ 걸어도 따르지 않는 플레이어 — 다시 걸지 않는다');
  {
    const P = makePage({ follow: false }); const M = inject(MAIN, P);
    M.bgmLowQuality(); P.tick(20);
    chk(P.forces() === 1, '한 번 걸고 60초 동안 더 걸지 않는다 (' + P.forces() + '번 — 옛 코드는 21번)');
  }

  say('\n── 4. 유튜브가 되돌리면 다시 · 영상(광고)이 바뀌면 그 영상 기준으로');
  {
    const P = makePage(); const M = inject(MAIN, P);
    M.bgmLowQuality(); P.tick(2);
    P.q = 'hd720'; P.tick(1);
    chk(P.forces() === 2 && P.q === 'tiny', '자리 잡은 뒤 되돌려지면 한 번 다시 건다');
    P.tick(10);
    chk(P.forces() === 2, '다시 건 뒤 자리 잡으면 또 멈춘다');
    P.levels = ['hd720', 'large', 'medium', 'auto']; P.q = 'hd720'; P.tick(1);
    chk(P.forces() === 3 && P.q === 'medium', '고를 수 있는 단계가 바뀌면(다른 영상 · 광고) 새 목표로 한 번 건다');
    P.follow = false; P.levels = ['hd720', 'small', 'auto']; P.q = 'hd720'; P.tick(10);
    chk(P.forces() === 4, '새 목표도 따르지 않으면 한 번뿐');
  }
  {
    const P = makePage({ levels: [] }); const M = inject(MAIN, P);
    M.bgmLowQuality(); P.tick(3);
    chk(P.forces() === 0, '화질 목록이 아직 없으면(불러오는 중) 걸지 않는다');
    P.levels = ['hd720', 'tiny', 'auto']; P.tick(1);
    chk(P.forces() === 1 && P.q === 'tiny', '목록이 생기면 그때 건다');
    const U = makePage({ levels: ['auto', 'mystery'] }); inject(MAIN, U).bgmLowQuality(); U.tick(3);
    chk(U.forces() === 0, '아는 단계가 하나도 없으면 걸지 않는다');
    const N = makePage(); N.noPlayer = true; const MN = inject(MAIN, N); let threw = false;
    try{ MN.bgmLowQuality(); N.tick(3); }catch(_){ threw = true; }
    chk(!threw && N.forces() === 0, '플레이어가 아직 없으면 조용히 기다린다');
    const A = makePage({ api: false }); let threwA = false;
    try{ inject(MAIN, A).bgmLowQuality(); A.tick(2); }catch(_){ threwA = true; }
    chk(!threwA && A.msgs.length === 0, '화질 API 가 없는 플레이어면 아무것도 하지 않는다');
  }

  say('\n── 5. main — 화질 신호는 진단 기록에만(렌더러 · 감시 신호로 안 샌다)');
  const LINE = cutFn(MAIN, 'bgmQualityLine'), QC = cutConst(MAIN, 'BGM_QINFO'), HOOK = cutConsoleHook(MAIN), CH = cutFn(MAIN, 'bgmSignalChannel'), RELAY = cutFn(MAIN, 'bgmRelaySignal'), EC = cutConst(MAIN, 'BGM_ERRINFO'), EL = cutFn(MAIN, 'bgmErrInfoLine');
  if([LINE, QC, HOOK, CH, RELAY, EC, EL].some(x => !x)) huh('main.js 에서 bgmQualityLine · BGM_QINFO · console-message 훅을 못 오려냈다');
  else {
    const makeMain = (src, mode) => {
      const logs = [], sent = [];
      const st = { URL, Number, String, bgmMode: mode, _twplHeard: false, _diagLog: m => logs.push(m),
        bgmView: { webContents: { getURL: () => 'https://www.youtube.com/watch?v=jfKfPfyJRdk' } },
        mainWindow: { isDestroyed: () => false, webContents: { isDestroyed: () => false, send: (c, b) => sent.push([c, b]) } } };
      vm.createContext(st);
      vm.runInContext([cutConst(src, 'BGM_QINFO'), cutFn(src, 'bgmQualityLine'), cutConst(src, 'BGM_ERRINFO'), cutFn(src, 'bgmErrInfoLine'),
        cutFn(src, 'bgmSignalChannel'), cutFn(src, 'bgmRelaySignal'), cutConsoleHook(src)].join('\n'), st);
      st.logs = logs; st.sent = sent;
      return st;
    };
    for(const mode of ['playlist', 'listen', 'home']){
      const R = makeMain(MAIN, mode);
      R.hook({}, 0, 'TWPL:q:1|hd720|tiny');
      chk(R.logs.length === 1 && R.sent.length === 0 && R._twplHeard === false,
        mode + ' — 진단 기록 한 줄 · 렌더러로 안 감 · 감시 신호로 세지 않음 (' + R.logs[0] + ')');
    }
    {
      const R = makeMain(MAIN, 'playlist');
      R.hook({}, 0, 'TWPL:hb:3|200|0|0');
      chk(R.sent.length === 1 && R.sent[0][1] === 'hb:3|200|0|0' && R._twplHeard === true, '하트비트 같은 감시 신호는 예전처럼 렌더러로 · _twplHeard 를 올린다');
      const H = makeMain(MAIN, 'home'); H.hook({}, 0, 'TWPL:hb:3|200|0|0');
      chk(H.sent.length === 0 && H._twplHeard === false, '마이홈 BGM 은 예전처럼 감시 신호를 받지 않는다');
      const E = makeMain(MAIN, 'playlist'); E.hook({ message: 'TWPL:q:2|small|tiny' }, 0, undefined);
      chk(E.logs.length === 1, '새 Electron 모양(event.message)도 받는다');
    }
    const R = makeMain(MAIN, 'playlist');
    const line = m => R.bgmQualityLine(m, 'https://www.youtube.com/watch?v=jfKfPfyJRdk', 'playlist');
    chk(line('TWPL:q:1|hd720|tiny') === '[BGM] 화질 고정 1번째 · 모드=playlist · 영상=jfKfPfyJRdk · hd720 → tiny', '진단 줄 모양');
    chk(line('TWPL:q:10|a|b') && line('TWPL:q:11|a|b') === null && line('TWPL:q:20|a|b') && line('TWPL:q:0|a|b') === null,
      '10번까지 적고 그 뒤는 10번마다 · 0 은 버린다');
    chk(line('TWPL:q:x|a|b') === null && line('TWPL:q:') === null && line('TWPL:q:9999999|a|b') === null, '횟수가 숫자가 아니거나 너무 길면 버린다');
    chk(/ \? → \?$/.test(line('TWPL:q:1|<b>|' + 'z'.repeat(40))) && /\? → tiny$/.test(line('TWPL:q:1||tiny')), '화질 이름은 영숫자 12자까지만 — 그 밖은 ?');
    chk(/영상=\(모름\)/.test(R.bgmQualityLine('TWPL:q:1|a|b', 'not a url', 'home')), '주소가 아니면 영상=(모름)');
  }

  say('\n── 6. mutation test');
  {
    const brokeHeld = MAIN.replace("'    if(tried && !held) return;'+", "'    if(false) return;'+");
    const P = makePage({ follow: false }); const B = inject(brokeHeld, P); B.bgmLowQuality(); P.tick(20);
    chk(brokeHeld !== MAIN && P.forces() > 10, 'mutation test: «자리 잡지 않았으면 다시 걸지 않음» 을 빼면 3초마다 다시 건다 (3절이 잡는다 — ' + P.forces() + '번)');
    const brokeLow = MAIN.replace("k>=0 && k<best", "k>=0 && k>=0");
    const Q = makePage({ levels: ['tiny', 'small', 'hd1080', 'auto'] }); inject(brokeLow, Q).bgmLowQuality();
    chk(brokeLow !== MAIN && Q.q !== 'tiny', 'mutation test: 가장 낮은 단계 고르기를 망가뜨리면 tiny 가 아니다 (1 · 2절이 잡는다 — ' + Q.q + ')');
    const brokeHook = MAIN.replace("        if(line) _diagLog(line);\n        return;", "        if(line) _diagLog(line);");
    if(brokeHook === MAIN) bad('mutation test: 훅의 화질 갈래를 찾지 못했다');
    else {
      const logs = [], sent = [];
      const st = { URL, Number, String, bgmMode: 'playlist', _twplHeard: false, _diagLog: m => logs.push(m),
        bgmView: { webContents: { getURL: () => '' } },
        mainWindow: { isDestroyed: () => false, webContents: { isDestroyed: () => false, send: (c, b) => sent.push([c, b]) } } };
      vm.createContext(st);
      vm.runInContext([cutConst(brokeHook, 'BGM_QINFO'), cutFn(brokeHook, 'bgmQualityLine'), cutConst(brokeHook, 'BGM_ERRINFO'), cutFn(brokeHook, 'bgmErrInfoLine'),
        cutFn(brokeHook, 'bgmSignalChannel'), cutFn(brokeHook, 'bgmRelaySignal'), cutConsoleHook(brokeHook)].join('\n'), st);
      st.hook({}, 0, 'TWPL:q:1|hd720|tiny');
      chk(sent.length === 1 || st._twplHeard === true, 'mutation test: 화질 갈래의 return 을 빼면 렌더러로 샌다 (5절이 잡는다 — 렌더러는 모르는 신호를 «곡 끝남» 으로 읽는다)');
    }
  }
}

say('');
say(fail || unknown
  ? `✗ 문제 ${fail}건${unknown ? ` · 검사 못함 ${unknown}건` : ''}`
  : `✓ 전부 통과 (${pass}항목)`);
process.exit(fail ? 1 : (unknown ? 2 : 0));
