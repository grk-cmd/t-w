/* sim-bgm-user-agent.js — 유튜브 창이 알리는 브라우저 정보(User-Agent)
   [무엇을 지키나] 유튜브 창은 Electron 기본 User-Agent 를 그대로 알린다. 고정한 버전을 쓰거나 앱 이름 · Electron 을 빼면
     유튜브가 앞 60초 분량까지만 보내 곡이 끊긴다.
   ・1절: main.js 의 유튜브 창 만드는 구간을 가짜 BrowserView 로 돌려 창 · 요청 헤더의 User-Agent 가 그대로인가
   ・2절: mutation test
   [실행] node checks/run.js sim-bgm-user-agent */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const DIRS = ['.', '..', path.join('..', 'apps', 'desktop')];
const read = (f) => { for(const d of DIRS){ const p = path.join(__dirname, d, f); if(fs.existsSync(p)) return fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n'); } say('  ? 원본 못 찾음 — ' + f); process.exit(2); };
const MAIN = read('main.js');

const DEFAULT_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) TogetherWorking/0.15.0 Chrome/152.0.7977.169 Electron/44.13.3 Safari/537.36';
const FROM = 'bgmView = new BrowserView({', TO = 'bgmWin.setBrowserView(bgmView);';

/* 유튜브 창을 만드는 줄부터 창에 붙이기 직전까지 떼어 돌린다 */
function judge(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  try{
    const i = src.indexOf(FROM), j = src.indexOf(TO, i);
    if(i < 0 || j < 0) return [[false, 'main.js 에서 유튜브 창 구간을 못 찾음(검사를 고칠 것)']];
    let ua = DEFAULT_UA, onHeaders = null;
    const logs = [];
    const session = { setUserAgent: (u) => { ua = u; }, webRequest: { onBeforeRequest(){}, onBeforeSendHeaders: (fn) => { onHeaders = fn; } } };
    const webContents = { session, getUserAgent: () => ua, setUserAgent: (u) => { ua = u; }, get userAgent(){ return ua; }, set userAgent(u){ ua = u; } };
    function BrowserView(){ this.webContents = webContents; }
    new Function('BrowserView', 'devtoolsGate', '_diagLog', 'let bgmView;' + src.slice(i, j))(BrowserView, { always: false }, (m) => logs.push(m));
    t(ua === DEFAULT_UA, '★ 창의 User-Agent 를 바꾸지 않는다');
    const head = (url) => { let out = null; onHeaders({ url, requestHeaders: { 'User-Agent': DEFAULT_UA } }, (a) => { out = a.requestHeaders; }); return out; };
    for(const url of ['https://www.youtube.com/watch?v=a', 'https://rr1---sn-a.googlevideo.com/videoplayback'])
      t(head(url)['User-Agent'] === DEFAULT_UA && head(url).Referer === 'https://www.youtube.com/', '★ 요청 헤더의 User-Agent 도 그대로 · Referer 는 유튜브 — ' + new URL(url).hostname);
    t(head('https://api.together-working.com/v1/me').Referer === undefined, '  유튜브가 아닌 요청은 건드리지 않는다');
    t(logs.length === 1 && logs[0].includes(DEFAULT_UA), '  진단 기록에 알린 값을 한 줄 남긴다');
  }catch(e){ t(false, '돌리다 오류 — ' + (e && e.message || e)); }
  return r;
}

say('── 1. main.js 유튜브 창');
judge(MAIN).forEach(([ok, m]) => chk(ok, m));
say('── 2. mutation test');
const FIXED = "'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'";
const LOG = "    _diagLog('[BGM] 유튜브 창 브라우저 정보", REF = "        h['Referer'] = 'https://www.youtube.com/';";
for(const [from, to, what, red] of [
  [LOG, '    bgmView.webContents.setUserAgent(' + FIXED + ');\n' + LOG, '옛 버전을 고정해 알림', '★ 창의'],
  [LOG, "    bgmView.webContents.setUserAgent(bgmView.webContents.getUserAgent().replace(/ Electron\\/\\S+/, ''));\n" + LOG, 'Electron 만 뺌', '★ 창의'],
  [LOG, "    bgmView.webContents.userAgent = 'x';\n" + LOG, '속성으로 바꿈', '★ 창의'],
  [REF, REF + "\n        h['User-Agent'] = " + FIXED + ';', '요청 헤더만 바꿈', '★ 요청'],
]){
  const s2 = MAIN.replace(from, () => to);
  chk(s2 !== MAIN && judge(s2).some(([ok, m]) => !ok && m.startsWith(red)), what + (s2 === MAIN ? ' — 바꿀 글을 못 찾음' : ' → 빨강'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
