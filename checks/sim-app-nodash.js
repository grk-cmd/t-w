/* sim-app-nodash.js — 🖥️ 앱(apps/desktop) 화면 글에 줄표(— U+2014 · – U+2013)가 없다
   실행:  node checks/run.js sim-app-nodash        (ALL=1 이면 걸린 곳을 다 보여 준다)
   주인 규격: 화면 글에는 줄표를 쓰지 않는다(홈페이지 apps/web/tests/no-dash.test.ts · #1263 · 도움말 sim-help-nodash.js · #1264).
     문장을 둘로 나누거나 « · » · 쌍점으로 쓴다.
   ・1절: 렌더러 진입 HTML(desk-companion-prototype.html) — 글 · 속성 · head(제목). 엔티티(&mdash; · &#8212; …)도 줄표로 본다.
          HTML 주석 · <style> 은 보지 않는다. 페이지 안 <script> 는 2절처럼 문자열만 본다.
   ・2절: 앱 JS(렌더러 app/parts 아래 모든 .js · 메인 프로세스 package.json build.files 의 *.js)의 문자열 — typescript 파서로 읽어
          주석은 건너뛴다. — 같은 이스케이프 · 문자열 안의 &mdash; 도 줄표로 본다. 문자열 안 CSS · HTML 주석은 빼고 본다.
          화면에 안 나오는 글은 뺀다: console.* · Error 만들기 · 진단 기록(diagNote · note · diag · _diagLog · _log · log · warn …)의 인자,
          진단만 하는 파일(LOG_FILES), 그 밖에 변수를 거쳐 기록으로만 가는 글(KEEP · 한 줄씩 까닭 · 까닭을 적고 일부러 남긴 화면 글 하나도 여기).
          에러코드 표(shared/error-codes.js)는 화면에 나오는 msg 만 본다(where · AREAS · RETIRED 는 우리가 찾을 자리).
          app/fx-preview.html 은 보지 않는다 · 설치본에 들어가지만 앱이 열지 않는 디자인 미리보기다.
   ・3절: KEEP 낡음 — KEEP 의 줄마다 아직 그 글이 있어야 한다(고쳐서 없어졌으면 지운다).
   ・4절: mutation test */
'use strict';
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { if (ok){ pass++; say('  ✓ ' + msg); } else { fail++; say('  ✗ ' + msg); } };

/* 스테이징(checks/run.js)에선 앱 루트와 app/ 이 한 층에 펼쳐진다(CHECKS.md §2) — 저장소에서 바로 돌리면 apps/desktop/app */
const BASE = ['.', 'app', path.join(__dirname, '..', 'apps', 'desktop', 'app')].map((d) => path.resolve(d))
  .find((d) => fs.existsSync(path.join(d, 'desk-companion-prototype.html')) && fs.existsSync(path.join(d, 'parts', 'app.js')));
if (!BASE){ say('  ? 원본 못 찾음 — desk-companion-prototype.html 과 parts/app.js'); process.exit(2); }
const DESK = fs.existsSync(path.join(BASE, 'main.js')) ? BASE : path.join(BASE, '..');
if (!fs.existsSync(path.join(DESK, 'package.json'))){ say('  ? 원본 못 찾음 — 앱 package.json'); process.exit(2); }

let ts = null;
const nodePaths = (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean);
for (const d of [__dirname, path.join(__dirname, '..'), process.env.INIT_CWD, process.env.PWD, process.cwd(), ...nodePaths].filter(Boolean)){
  try { ts = require(require.resolve('typescript', { paths: [d] })); break; } catch (_){ /* 다음 자리 */ }
}
if (!ts){
  if (process.env.CI){ say('  ✗ typescript 를 못 찾음 — checks.yml 의 설치 줄을 확인'); process.exit(1); }
  say("  ? 원본 못 찾음 — Cannot find module 'typescript' (저장소 루트에서 npm install)"); process.exit(2);
}

const DASH_RE = /[—–]|\\u201[34]|\\u\{201[34]\}|&(?:mdash|ndash);|&#(?:8212|8211|x201[34]);?/i;
const HTML_DASH = /[—–]|&(?:mdash|ndash);|&#(?:8212|8211|x201[34]);?/gi;
/* 화면에 안 나가는 부름 — 이름(점 뒤 마지막 이름)으로 가른다 */
const LOG_NAME = /^(log|warn|error|info|debug|trace|diag|diagNote|note|_log|_diagLog|_fdLog|_diagOnce|_equipWarnOnce)$/;
const isErrorCtor = (name) => /^\w*Error$/.test(name);
/* 진단 기록만 만드는 파일 — 화면에 그리지 않는다 */
const LOG_FILES = new Set([
  'parts/shared/input-diag.js',   // [한글] · [입력지연] 진단 줄(tw-diag.log)
  'parts/account/login-diag.js',  // 로그인 대기선 진단 줄
  'error-log.js',                 // 메인의 오류 기록 파일(tw-error.log)
]);
/* [파일, 글 조각, 까닭, 통째] — 변수를 거쳐 기록으로만 가는 글(과 까닭을 적고 일부러 남긴 화면 글 하나). 조각은 문자열 안 글 그대로 · 통째(true)면 글 전체가 조각과 같을 때만 */
const KEEP = [
  ['sysinput-win.js', 'uiohook-napi 로드 실패 —', '_bootErrors 는 훅이 서면 _log 로만 나간다'],
  ['sysinput-win.js', 'node-window-manager 로드 실패 —', '_bootErrors → _log'],
  ['sysinput-mac.js', 'uiohook-napi 로드 실패 —', '_bootErrors → _log'],
  ['sysinput-mac.js', 'node-window-manager 로드 실패 —', '_bootErrors → _log'],
  ['overlay-mac.js', 'n/a(mac —', '_layeredState 는 진단 기록 한 줄(_diagLog)'],
  ['overlay-mac.js', '틈이 0 이다 —', '진단 기록 한 줄(note → _diagLog)'],
  ['overlay-mac.js', '(갭 갈래 꺼짐 —', '진단 기록 한 줄(note → _diagLog)'],
  ['parts/app.js', '(캐릭터 쪽 기준 없음 —', '파츠 리깅정렬 진단(console.log)'],
  ['parts/app.js', 'boneInverse 불일치 —', '파츠 리깅정렬 진단(console.log)'],
  ['parts/app.js', 'boneInverse는 캐릭터와 일치 —', '파츠 리깅정렬 진단(console.log)'],
  ['parts/character/part-xf.js', '(이 값이 화면 크기를 결정 —', '파츠 머리공간 진단(console.log)'],
  ['parts/character/face-heal.js', '빈 좌석 그림을 다시 그림 —', 'console.warn · 진단 기록'],
  ['parts/character/face-heal.js', '복구 뒤 좌석 점검 —', '진단 기록'],
  ['parts/account/first-run-013.js', '올리기 실패 —', 'reason 은 log.warn([0.13 첫 실행] 멈춤)으로만'],
  ['parts/account/first-run-013.js', '옮기기 실패 —', 'reason 은 log.warn 으로만'],
  ['parts/character/part-xf.js', ' — ', '파츠 머리공간 진단(console.log) · 글 전체가 이 조각일 때만', true],
  ['parts/xmas/xmas-rules.js', ' — ', '화면에 나오는 글이지만 일부러 남김 · 반송 사유는 서버가 만드는 알림함 본문(returnBody)과 같은 글이어야 해서 서버와 같이 바꾼다', true],
  ['google-oauth.js', ' — ', 'errorLogText 는 진단 기록 한 줄 · 글 전체가 이 조각일 때만', true],
];
const around = (s, i) => s.slice(Math.max(0, i - 30), i + 30).replace(/\s+/g, ' ').trim();
const blank = (m) => m.replace(/[^\n]/g, ' ');
const shownHtml = (s) => s.replace(/<!--[^]*?-->/g, blank).replace(/<script\b[^]*?<\/script>/g, blank).replace(/<style\b[^]*?<\/style>/g, blank);
/* 문자열 안 CSS · HTML 주석은 화면에 안 나온다 */
const noInnerComments = (t) => t.replace(/\/\*[^]*?\*\//g, '').replace(/<!--[^]*?-->/g, '');

function calleeName(e){
  while (ts.isParenthesizedExpression(e)) e = e.expression;
  if (ts.isPropertyAccessExpression(e)) return e.name.text;
  if (ts.isIdentifier(e)) return e.text;
  if (ts.isBinaryExpression(e)) return calleeName(e.right);   // (deps.log || console).warn 의 앞 · 뒤
  return '';
}
function fullCallee(e){ return e.getText(); }
/* 이 문자열이 화면에 안 나가는 부름의 인자인가 */
function inLogCall(node){
  for (let p = node.parent; p; p = p.parent){
    if ((ts.isCallExpression(p) || ts.isNewExpression(p)) && p.expression && node.pos >= p.expression.end){
      const n = calleeName(p.expression);
      // 가장 가까운 부름만 본다 — console.log(toast('…')) 의 toast 글은 화면에 나간다
      return /^console\./.test(fullCallee(p.expression)) || LOG_NAME.test(n) || isErrorCtor(n);
    }
    if (ts.isFunctionLike(p)) return false;   // 함수 경계를 넘으면 그 부름의 인자가 아니다(콜백 안 글)
  }
  return false;
}
/* 객체 글자 { key: '…' } 의 key 이름 — 바로 값일 때만 */
function propName(node){
  let p = node.parent;
  while (p && (ts.isBinaryExpression(p) || ts.isParenthesizedExpression(p) || ts.isTemplateSpan(p) || ts.isTemplateExpression(p) || ts.isConditionalExpression(p))) p = p.parent;
  if (p && ts.isPropertyAssignment(p) && p.name) return p.name.getText().replace(/^['"]|['"]$/g, '');
  return null;
}

/** JS 한 벌에서 줄표 든 화면 글 → [{ line, text }] */
const hitCache = new Map();   // mutation test 는 한 파일만 바꾼다 — 나머지는 읽은 결과를 다시 쓴다
function jsHits(file, src, lineBase){
  const key = file + '\0' + (lineBase || 0) + '\0' + src;
  if (!hitCache.has(key)) hitCache.set(key, jsHitsOf(file, src, lineBase));
  return hitCache.get(key);
}
function jsHitsOf(file, src, lineBase){
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const out = [];
  const codes = /(^|\/)error-codes\.js$/.test(file);
  const visit = (n) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)){
      const raw = n.getText();
      const t = noInnerComments(raw);
      if (DASH_RE.test(t) && !inLogCall(n) && (!codes || propName(n) === 'msg')){
        out.push({ line: (lineBase || 0) + sf.getLineAndCharacterOfPosition(n.getStart()).line + 1, text: raw.slice(1, -1) });
      }
    }
    n.forEachChild(visit);
  };
  visit(sf);
  return out;
}

function load(){
  const js = {};
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))){
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.js')) js[path.relative(BASE, p).split(path.sep).join('/')] = fs.readFileSync(p, 'utf8');
    }
  };
  walk(path.join(BASE, 'parts'));
  const pkg = JSON.parse(fs.readFileSync(path.join(DESK, 'package.json'), 'utf8'));
  const mainFiles = ((pkg.build && pkg.build.files) || []).filter((f) => /^[\w.-]+\.js$/.test(f));
  for (const f of mainFiles) if (fs.existsSync(path.join(DESK, f))) js[f] = fs.readFileSync(path.join(DESK, f), 'utf8');
  const html = { 'desk-companion-prototype.html': fs.readFileSync(path.join(BASE, 'desk-companion-prototype.html'), 'utf8') };
  return { js, html, mainFiles };
}

/** 판정 — { bad: [자리 글], keepUsed: Set } */
function judge({ js, html }){
  const bad = [], keepUsed = new Set();
  const keepOf = (f, text) => KEEP.findIndex(([kf, frag, , whole]) => kf === f && (whole ? text === frag : text.includes(frag)));
  for (const [f, s] of Object.entries(html)){
    const shown = shownHtml(s);
    for (const m of shown.matchAll(HTML_DASH)) bad.push(f + ':' + shown.slice(0, m.index).split('\n').length + ' ' + around(shown, m.index));
    // 주석 · <style> 안에 적힌 «<script>» 글자를 스크립트로 읽지 않게 먼저 지운다
    const code = s.replace(/<!--[^]*?-->/g, blank).replace(/<style\b[^]*?<\/style>/g, blank);
    for (const m of code.matchAll(/<script\b[^>]*>([^]*?)<\/script>/g)){
      const at = code.slice(0, m.index).split('\n').length - 1;
      for (const h of jsHits(f, m[1], at)) bad.push(f + ':' + h.line + ' ' + around(h.text, h.text.search(DASH_RE)));
    }
  }
  for (const [f, s] of Object.entries(js)){
    if (LOG_FILES.has(f)) continue;
    for (const h of jsHits(f, s)){
      const k = keepOf(f, h.text);
      if (k >= 0){ keepUsed.add(k); continue; }
      bad.push(f + ':' + h.line + ' ' + around(h.text, h.text.search(DASH_RE)));
    }
  }
  return { bad, keepUsed };
}

const real = load();

say('── 1~2. 앱 HTML · JS 화면 글에 줄표가 없다');
chk(Object.keys(real.js).length >= 200 && real.mainFiles.length >= 15,
  '렌더러 · 메인 JS ' + Object.keys(real.js).length + '개(메인 build.files ' + real.mainFiles.length + '개) · HTML ' + Object.keys(real.html).length + '장을 읽었다');
const found = judge(real);
for (const b of found.bad.slice(0, process.env.ALL ? 1e9 : 40)) say('      ' + b);
if (found.bad.length > 40) say('      … 그 밖에 ' + (found.bad.length - 40) + '곳 (ALL=1 로 다 보기)');
chk(found.bad.length === 0, '줄표 0곳(지금 ' + found.bad.length + '곳) · 문장을 나누거나 « · » · 쌍점으로 쓴다');

say('── 3. KEEP(기록으로만 가는 글)이 낡지 않았다');
const stale = KEEP.filter((_, i) => !found.keepUsed.has(i));
for (const [f, frag] of stale) say('      ' + f + ' «' + frag + '» 가 이제 없다 · KEEP 에서 지운다');
chk(stale.length === 0, 'KEEP ' + KEEP.length + '줄이 모두 아직 쓰인다');

say('── 4. mutation test');
const withJs = (k, f) => Object.assign({}, real, { js: Object.assign({}, real.js, { [k]: f(real.js[k]) }) });
const withHtml = (f) => Object.assign({}, real, { html: { 'desk-companion-prototype.html': f(real.html['desk-companion-prototype.html']) } });
const APP = 'parts/app.js', CODES = 'parts/shared/error-codes.js', MAIN = 'main.js';
const tail = (s) => (k, add) => withJs(k, (x) => x + '\n' + add + '\n');
const add = tail();
const red = [
  ['토스트 글에 «—»', add(APP, "toast('저장했어요 — 다시 보세요');")],
  ['토스트 글에 «–»', add(APP, "toast('1–2 번');")],
  ['템플릿 글(${} 뒤)에 «—»', add(APP, 'el.textContent = `${n}개 — 남았어요`;')],
  ['title 속성 문자열에 &mdash;', add(APP, "btn.title = '앞 &mdash; 뒤';")],
  ['JS 이스케이프 \\u2014', add(APP, "toast('앞 \\u2014 뒤');")],
  ['메인 프로세스 대화상자 글에 «—»', add(MAIN, "dialog.showMessageBox({ message: '앞 — 뒤' });")],
  ['에러코드 msg 에 «—»', withJs(CODES, (s) => s.replace(/msg: '/, "msg: '앞 — "))],
  ['HTML 글에 «—»', withHtml((s) => s.replace(/<body([^>]*)>/, '<body$1><p>앞 — 뒤</p>'))],
  ['HTML title 속성에 «—»', withHtml((s) => s.replace(/<body([^>]*)>/, '<body$1><b title="앞 — 뒤">x</b>'))],
  ['HTML 엔티티 &#8211;', withHtml((s) => s.replace(/<body([^>]*)>/, '<body$1><p>1&#8211;2</p>'))],
  ['HTML head 제목에 «—»', withHtml((s) => s.replace(/<title>/, '<title>앞 — '))],
  ['console 부름 안의 toast 글에 «—»', add(APP, "console.log(toast('앞 — 뒤'));")],
  ['HTML 엔티티 &#8212 (쌍반점 없음)', withHtml((s) => s.replace(/<body([^>]*)>/, '<body$1><p>앞 &#8212 뒤</p>'))],
  ['페이지 안 <script> 문자열에 «—»', withHtml((s) => s.replace(/<\/body>/, "<script>toast('앞 — 뒤');</script></body>"))],
];
for (const [name, v] of red){
  chk(JSON.stringify(v) !== JSON.stringify(real), '  mutation test 가 실제로 글을 바꾼다 · ' + name);
  chk(judge(v).bad.length > found.bad.length, '  mutation test · ' + name + ' → 빨강');
}
const green = [
  ['JS 주석에 «—»', add(APP, '/* 앞 — 뒤 */ // 앞 — 뒤')],
  ['console.warn 글에 «—»', add(APP, "console.warn('[x] 앞 — 뒤', e);")],
  ['new Error 글에 «—»', add(APP, "throw new Error('앞 — 뒤');")],
  ['진단 기록 diagNote · note 글에 «—»', add(APP, "diagNote('[x] 앞 — 뒤'); deps.note('앞 — 뒤');")],
  ['(deps.log || console).warn 글에 «—»', add(APP, "(deps.log || console).warn('앞 — 뒤');")],
  ['문자열 안 CSS 주석에 «—»', add(APP, "st.textContent = '/* 앞 — 뒤 */ #a{color:red}';")],
  ['에러코드 where 에 «—»', withJs(CODES, (s) => s.replace(/where: '/, "where: '앞 — "))],
  ['HTML 주석에 «—»', withHtml((s) => s.replace(/<body([^>]*)>/, '<body$1><!-- 앞 — 뒤 -->'))],
  ['<style> 안에 «—»', withHtml((s) => s.replace(/<\/head>/, '<style>/* 앞 — 뒤 */</style></head>'))],
  ['HTML 주석 안에 적힌 «<script>» 글자 뒤 «—»', withHtml((s) => s.replace(/<body([^>]*)>/, "<body$1><!-- 예전엔 `<script>` 로 받았다 — 'a — b' -->"))],
  ['<script> 안 주석 · console 에 «—»', withHtml((s) => s.replace(/<\/body>/, "<script>/* 앞 — 뒤 */ console.log('앞 — 뒤');</script></body>"))],
];
for (const [name, v] of green){
  chk(JSON.stringify(v) !== JSON.stringify(real), '  mutation test 가 실제로 글을 바꾼다 · ' + name);
  chk(judge(v).bad.length === found.bad.length, '  mutation test · ' + name + ' → 그대로(화면에 안 나온다)');
}
/* 콜백 안의 글은 바깥 부름(console 등)의 인자가 아니다 — 화면에 나갈 수 있다 */
const cb = add(APP, "console.time(() => toast('앞 — 뒤'));");
chk(judge(cb).bad.length > found.bad.length, '  mutation test · console 부름 안 콜백의 toast 글 «—» → 빨강');

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
