/* sim-bgm-user-agent.js — 🎵 유튜브 창이 알리는 브라우저 정보(B-1216-4 등 «재생할 수 없는 영상이라 넘겼어요»)
   [무엇을 지키나] 유튜브 창의 User-Agent 가 엔진의 진짜 버전 · OS 와 같다(고정한 옛 버전 · 남의 OS 를 알리지 않는다).
   ・1절: bgm-user-agent.js — Windows · Mac · Linux 기본값 → 앱 이름 · Electron 만 빠짐 · 모양을 모르면 그대로
   ・2절: main.js — 유튜브 창을 만드는 구간을 가짜 BrowserView 로 돌려 창 · 요청 헤더에 같은 값이 가는가 · 설치본에 파일이 실리는가
   ・3절: mutation test
   [실행] node checks/run.js sim-bgm-user-agent */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const DIRS = ['.', '..', path.join('..', 'apps', 'desktop')];
const read = (f) => { for(const d of DIRS){ const p = path.join(__dirname, d, f); if(fs.existsSync(p)) return fs.readFileSync(p, 'utf8'); } say('  ? 원본 못 찾음 — ' + f); process.exit(2); };
const MOD = read('bgm-user-agent.js'), MAIN = read('main.js'), PKG = JSON.parse(read('package.json'));
const load = (src) => { const m = { exports: {} }; new Function('module', src)(m); return m.exports.bgmUserAgent; };

const KIT = ' AppleWebKit/537.36 (KHTML, like Gecko) ';
const OS = { win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', linux: 'Mozilla/5.0 (X11; Linux x86_64)' };
const def = (os, v) => OS[os] + KIT + 'TogetherWorking/0.15.0 Chrome/' + v + ' Electron/44.9.3 Safari/537.36';
const real = (os, v) => OS[os] + KIT + 'Chrome/' + v + ' Safari/537.36';

function judgeModule(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  try{
    const f = load(src);
    for(const os of Object.keys(OS)) t(f(def(os, '152.0.7977.167')) === real(os, '152.0.7977.167'), '★ ' + os + ' — 진짜 OS · 진짜 버전 그대로, 앱 이름 · Electron 만 빠진다');
    t(f(def('win', '160.0.1.2')) === real('win', '160.0.1.2'), '★ Electron 을 올리면 버전도 같이 오른다(고정하지 않는다)');
    t(f(real('mac', '152.0.0.0')) === real('mac', '152.0.0.0'), '  뺄 것이 없으면 그대로');
    t(f('Together Working 0.15') === 'Together Working 0.15' && f('') === '', '  모양을 모르면 받은 그대로 — 짐작해 만들지 않는다');
  }catch(e){ t(false, '돌리다 오류 — ' + (e && e.message || e)); }
  return r;
}

/* main.js 의 유튜브 창 구간 — 창에 값을 거는 줄부터 요청 헤더 처리기까지 떼어 돌린다 */
const FROM = 'const bgmUa =', TO = 'bgmWin.setBrowserView(bgmView);';
function judgeMain(src, mod){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  try{
    const i = src.indexOf(FROM), j = src.indexOf(TO, i);
    if(i < 0 || j < 0) return [[false, 'main.js 에서 유튜브 창 구간을 못 찾음(검사를 고칠 것)']];
    const set = [], logs = []; let onHeaders = null;
    const bgmView = { webContents: { getUserAgent: () => def('mac', '152.0.7977.167'), setUserAgent: (u) => set.push(u),
      session: { webRequest: { onBeforeRequest(){}, onBeforeSendHeaders: (fn) => { onHeaders = fn; } } } } };
    new Function('bgmView', 'bgmUserAgent', '_diagLog', src.slice(i, j))(bgmView, load(mod), (m) => logs.push(m));
    const want = real('mac', '152.0.7977.167');
    t(set.length === 1 && set[0] === want, '★ 유튜브 창 — 엔진 기본값에서 만든 값을 한 번 건다');
    const head = (url) => { let out = null; onHeaders({ url, requestHeaders: { 'User-Agent': 'x' } }, (a) => { out = a.requestHeaders; }); return out; };
    for(const url of ['https://www.youtube.com/watch?v=a', 'https://rr1---sn-a.googlevideo.com/videoplayback'])
      t(head(url)['User-Agent'] === want && head(url).Referer === 'https://www.youtube.com/', '★ 요청 헤더도 창과 같은 값 — ' + new URL(url).hostname);
    t(head('https://api.together-working.com/v1/me')['User-Agent'] === 'x', '  유튜브가 아닌 요청은 건드리지 않는다');
    t(logs.length === 1 && logs[0].includes(want), '  진단 기록에 알린 값을 한 줄 남긴다');
  }catch(e){ t(false, '돌리다 오류 — ' + (e && e.message || e)); }
  return r;
}

say('── 1. 기본값에서 만들기');
judgeModule(MOD).forEach(([ok, m]) => chk(ok, m));
say('── 2. main.js 유튜브 창');
judgeMain(MAIN, MOD).forEach(([ok, m]) => chk(ok, m));
chk(PKG.build.files.includes('bgm-user-agent.js'), '★ 설치본에 실린다(package.json build.files)');
say('── 3. mutation test');
const OLD = "'" + real('win', '131.0.0.0') + "'";
for(const [k, from, to, what] of [
  ['mod', "m[1] + ' ' + m[2] + ' ' + m[3]", OLD, '옛 버전을 고정해 알림'],
  ['mod', "m[1] + ' ' + m[2] + ' ' + m[3]", 'String(defaultUa)', '앱 이름 · Electron 을 안 뺌'],
  ['main', 'bgmUserAgent(bgmView.webContents.getUserAgent())', OLD, 'main 이 고정한 값을 씀'],
  ['main', "h['User-Agent'] = bgmUa;", "h['User-Agent'] = " + OLD + ';', '요청 헤더만 다른 값'],
  ['main', '    bgmView.webContents.setUserAgent(bgmUa);\n', '', '창에 안 걺'],
]){
  const src = k === 'mod' ? MOD : MAIN, s2 = src.replace(from, () => to);
  const res = s2 === src ? [] : k === 'mod' ? judgeModule(s2) : judgeMain(s2, MOD);
  chk(s2 !== src && res.some(([ok]) => !ok), what + (s2 === src ? ' — 바꿀 글을 못 찾음' : ' → 빨강'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
