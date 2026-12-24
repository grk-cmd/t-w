/* sim-key-cut.js — ⌨️ 등록한 프로그램 하나에서만 키보드가 안 잡힐 때 알리는 판정(key-cut.js · main.js 배선)
   실행:  node checks/run.js sim-key-cut
   ・1절: 판정 — 알리는 때(그 프로그램을 벗어난 뒤 한 번) · 알리지 않는 경우들
   ・2절: main.js _kbCutTick · _kbShowCutGuide 를 떼어 실제로 돌린다
   ・3절: mutation test — 조건을 하나씩 지우면 1절이 빨강 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : null; };
const MOD = read('key-cut.js'), MAIN = read('main.js');
if(!MOD || !MAIN){ say('  ? 원본 못 찾음 — key-cut.js · main.js'); process.exit(2); }
const load = (src) => { const m = { exports: {} }; new Function('module', src)(m); return m.exports; };

function cases(src){
  const M = load(src), out = {};
  /* 500ms 표본을 sec 초 — human: true 면 사람이 계속 자리에 있다 */
  const mk = () => {
    const w = M.createKeyCutWatch(); let t = 100000, humanAt = t; const told = [];
    const run = (front, sec, o) => {
      o = o || {};
      for(let i = 0; i < sec * 2; i++, t += 500){
        if(o.human !== false) humanAt = t;
        const keys = o.keys ? o.keys(i) : 0;
        const r = w.tick(Object.assign({ now: t, front, name: front + '.exe', registered: true, pen: false, keys, blind: !keys, rearmed: true, humanAt }, o.s));
        if(r !== null) told.push(r);
      }
      return told.length;
    };
    return { run, told };
  };
  let k = mk();
  out.quietInGame = k.run('game', 120) === 0;
  out.tells = k.run('chrome', 1, { s: { blind: false } }) === 1 && k.told[0] === 'game.exe';
  k.run('game2', 120); out.once = k.run('chrome', 5) === 1;
  k = mk(); k.run('game', 59); out.short = k.run('chrome', 1) === 0;
  k = mk(); k.run('game', 59); k.run('chrome', 1); k.run('game', 59); out.perApp = k.run('chrome', 1) === 0;
  k = mk(); k.run('game', 60); out.sixty = k.run('chrome', 1) === 1;
  k = mk(); k.run('app', 30, { keys: (i) => (i === 20 ? 1 : 0) }); k.run('app', 600); out.typed = k.run('chrome', 1) === 0;
  k = mk(); k.run('game', 120, { keys: (i) => (i < 2 ? 1 : 0) }); out.altTab = k.run('chrome', 1) === 1;
  k = mk(); k.run('game', 600, { s: { registered: false } }); out.unregistered = k.run('chrome', 1) === 0;
  k = mk(); k.run('draw', 600, { s: { pen: true } }); out.pen = k.run('chrome', 1) === 0;
  k = mk(); k.run('game', 600, { s: { rearmed: false } }); out.notRearmed = k.run('chrome', 1) === 0;
  k = mk(); k.run('game', 600, { s: { blind: false } }); out.explained = k.run('chrome', 1) === 0;
  k = mk(); k.run('chrome', 1, { s: { blind: false } }); k.run('game', 600, { human: false }); out.away = k.run('chrome', 1) === 0;
  k = mk(); k.run('game', 120); out.unknownFront = k.run('', 5) === 0 && k.run('chrome', 1) === 1;
  return out;
}
const TEXT = {
  quietInGame: '★ 그 프로그램이 앞에 있는 동안은 알리지 않는다(게임 도중 창이 뜨지 않게)',
  tells: '★ 벗어나면 그 프로그램 이름으로 알린다', once: '  실행당 한 번만',
  short: '  60초가 안 찼으면 알리지 않는다', sixty: '  60초가 차면 알린다', perApp: '  다른 프로그램에 다녀오면 처음부터 센다',
  typed: '★ 그 프로그램에서 키가 한 번이라도 들어왔으면 알리지 않는다(센서 떨림 오판 막기)',
  altTab: '  옮겨 온 직후의 단축키(Alt+Tab)는 그 프로그램의 키로 치지 않는다',
  unregistered: '  등록하지 않은 프로그램은 보지 않는다', pen: '  그림 앱은 보지 않는다(펜 호버)',
  notRearmed: '  훅을 다시 걸어 보기 전에는 알리지 않는다', explained: '  클릭 · 커서로 설명되는 입력은 세지 않는다',
  away: '★ 자리를 한 번 비운 것만으로는 다 차지 않는다', unknownFront: '  앞 창을 모르면 기다린다',
};
say('── 1. 판정');
const base = cases(MOD);
for(const k of Object.keys(TEXT)) chk(base[k] === true, TEXT[k]);

say('── 2. main.js 배선 · 안내 창');
const grab = (name) => { const i = MAIN.indexOf('function ' + name + '('); if(i < 0) return ''; let k = MAIN.indexOf('{', i), d = 0; for(; k < MAIN.length; k++){ if(MAIN[k] === '{') d++; else if(MAIN[k] === '}' && --d === 0) return MAIN.slice(i, k + 1); } return ''; };
{
  const TICK = grab('_kbCutTick'), SHOW = grab('_kbShowCutGuide');
  chk(!!TICK && !!SHOW, 'main.js 에서 _kbCutTick · _kbShowCutGuide 를 찾았다');
  const run = (o) => {
    const env = Object.assign({ shown: [], logs: [], seen: [], platform: 'win32', keyTotal: 5, optOut: false }, o);
    const body = `let _kbGuideShown = false, _kbKeyDelta = 3, _kbRearm = 2, _kbKeyTotal = env.keyTotal, _kbLastHookAt = 10, _kbLastCursorAt = 20;
      const process = { platform: env.platform }, mainWindow = null, lastActiveState = { key: 'win:g.exe', exeName: 'g.exe', isFocusedAppRegistered: true, isPenApp: false };
      const _keyCut = { tick: (s) => { env.seen.push(s); return s.rearmed ? 'g.exe' : null; } }, _kbUnexplainedNow = () => true;
      const _diagLog = (x) => env.logs.push(x), _kbGuideOffPath = () => '/off', require = () => ({ existsSync: () => env.optOut });
      const dialog = { showMessageBox: (x) => { env.shown.push(x); return Promise.resolve({ checkboxChecked: false }); } };
      ${TICK}\n${SHOW}\n_kbCutTick(1000); _kbCutTick(1500);`;
    new Function('env', body)(env);
    return env;
  };
  let e = run();
  const s = e.seen[0];
  chk(s.front === 'win:g.exe' && s.name === 'g.exe' && s.registered && !s.pen && s.keys === 3 && s.blind && s.rearmed && s.humanAt === 20, '앞 창 · 키 수 · 다시 걸기 · 마지막 사람 입력을 그대로 넘긴다');
  chk(e.shown.length === 1 && e.shown[0].message.includes('g.exe') && /완전히 종료한 뒤/.test(e.shown[0].detail) && /게임에 딸린 보안/.test(e.shown[0].detail), '★ 안내 창 한 번 — 프로그램 이름 · «완전히 종료한 뒤» · 게임에 딸린 보안');
  chk(run({ platform: 'darwin' }).seen.length === 0, '  mac 은 판정하지 않는다');
  chk(run({ keyTotal: 0 }).shown.length === 0, '★ 이번 실행에 키가 한 번도 안 왔으면 이 안내가 아니다');
  e = run({ optOut: true });
  chk(e.shown.length === 0 && e.logs.length === 1, '  «다시 보지 않기» 를 골랐으면 기록만');
  const iB = MAIN.indexOf('_kbBlindTick(Date.now());'), iC = MAIN.indexOf('_kbCutTick(Date.now());');
  chk(iB > 0 && iC > iB, '활성 창 폴링에서 _kbBlindTick 뒤에 돈다(다시 걸었는지 본 다음)');
  chk(JSON.parse(read('package.json')).build.files.includes('key-cut.js'), '★ 설치 목록(package.json files)에 key-cut.js — 빠지면 설치본이 켜지지 않는다');
  chk(/완전히 종료한 뒤/.test(grab('_kbShowGuide')), '예전 안내 창의 관리자 권한 줄에도 «완전히 종료한 뒤»');
}

say('── 3. mutation test');
const BREAKS = [
  ["if(!front || front === pending.front) return null;", "if(!front) return null;", 'quietInGame', '게임 도중에 알림'],
  ["      done = true;\n", "", 'once', '여러 번 알림'],
  ["frontAt = s.now; count = 0; }", "frontAt = s.now; }", 'perApp', '다른 프로그램에서 센 것과 섞임'],
  ["typed.add(front);", ";", 'typed', '키가 들어왔던 프로그램도 알림'],
  ["if(s.now - frontAt >= SETTLE_MS) typed", "typed", 'altTab', '옮겨 온 단축키를 그 프로그램 키로 침'],
  ["!s.registered || ", "", 'unregistered', '등록 안 한 프로그램'],
  ["s.pen || ", "", 'pen', '그림 앱'],
  ["!s.rearmed || ", "", 'notRearmed', '다시 걸기 전'],
  ["!s.blind || ", "", 'explained', '설명되는 입력'],
  ["  if(s.now - s.humanAt > PRESENT_MS) return null;\n", "\n", 'away', '자리 비움'],
  ["CUT_TICKS = 120", "CUT_TICKS = 100", 'short', '60초보다 일찍'],
  ["CUT_TICKS = 120", "CUT_TICKS = 121", 'sixty', '60초보다 늦게'],
];
const missed = [];
for(const [from, to, key, what] of BREAKS){
  if(!MOD.includes(from)){ missed.push('글 못 찾음: ' + what); continue; }
  if(cases(MOD.replace(from, to))[key]) missed.push(what);
}
chk(!missed.length, 'mutation test ' + BREAKS.length + '가지를 다 잡는다' + (missed.length ? ' — 못 잡음: ' + missed.join(' · ') : ''));

say('\n통과 ' + pass + ' · 실패 ' + fail);
process.exit(fail ? 1 : 0);
