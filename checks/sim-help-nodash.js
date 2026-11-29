/* sim-help-nodash.js — 📘 도움말 사이트(help.together-working.com) 화면 글에 줄표(— U+2014 · – U+2013)가 없다
   주인 규격: 화면 글에는 줄표를 쓰지 않는다(홈페이지는 apps/web/tests/no-dash.test.ts · #1263). 문장을 나누거나 « · » · 쌍점으로 쓴다.
   ・1절: 페이지(firebase/hosting/help/*.html) — 글 · 속성 · head(제목). 엔티티(&mdash; · &#8212; …)도 줄표로 본다. HTML 주석 · <style> 은 보지 않는다
   ・2절: 화면에 나오는 자료 — search.json(검색 결과 글) · toc.json(앱 왼쪽 목차) · docs/help-search/faq.json(FAQ 원본)의 모든 글
   ・3절: 페이지 스크립트(*.js · 페이지 안 <script>)의 문자열 — 검색창 · 결과 · /link 안내 글을 스크립트가 그린다. 주석은 보지 않는다 · \u2014 같은 이스케이프도 줄표로 본다
   ・4절: mutation test */
'use strict';
const fs = require('fs');
const path = require('path');

// 스테이징(checks/run.js)에선 검사와 원본이 한 폴더, 저장소에서 바로 돌리면 한 층 위가 루트다.
const ROOT = fs.existsSync(path.join(__dirname, 'scripts', 'build-help-search.js')) ? __dirname : path.join(__dirname, '..');
const DIR = path.join(ROOT, 'firebase', 'hosting', 'help');
const FAQ = path.join(ROOT, 'docs', 'help-search', 'faq.json');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { if (ok){ pass++; say('  ✓ ' + msg); } else { fail++; say('  ✗ ' + msg); } };
if (!fs.existsSync(path.join(DIR, 'index.html')) || !fs.existsSync(FAQ)){ say('  ? 원본 못 찾음 — firebase/hosting/help/index.html · docs/help-search/faq.json'); process.exit(2); }

const DASH = /[—–]/;
// 브라우저가 줄표로 그리는 엔티티 · JS 이스케이프
const HTML_DASH = /[—–]|&(?:mdash|ndash);|&#(?:8212|8211|x201[34]);/gi;
const JS_DASH = /[—–]|\\u201[34]|\\u\{201[34]\}/i;
const around = (s, i) => s.slice(Math.max(0, i - 30), i + 30).replace(/\s+/g, ' ').trim();

/* 화면에 나오는 HTML — 주석 · 스크립트 · 스타일을 빈칸으로(줄 번호가 그대로 남게 줄바꿈은 둔다) */
const blank = (m) => m.replace(/[^\n]/g, ' ');
const shownHtml = (s) => s.replace(/<!--[^]*?-->/g, blank).replace(/<script\b[^]*?<\/script>/g, blank).replace(/<style\b[^]*?<\/style>/g, blank);

/* 자료 안 모든 글을 [자리, 글] 로 */
function strings(v, at){
  if (typeof v === 'string') return [[at, v]];
  if (Array.isArray(v)) return v.flatMap((x, i) => strings(x, at + '[' + i + ']'));
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => strings(x, at + '.' + k));
  return [];
}

/* JS 의 문자열 글 — 주석은 건너뛰며 한 글자씩 읽는다(정규식으로 주석을 지우면 문자열 속 // 를 잘못 지운다) */
function jsStrings(src){
  const out = [];
  for (let i = 0; i < src.length; i++){
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '*'){ const j = src.indexOf('*/', i + 2); i = j < 0 ? src.length : j + 1; continue; }
    if (c === '/' && d === '/'){ const j = src.indexOf('\n', i); i = j < 0 ? src.length : j; continue; }
    if (c === '"' || c === "'" || c === '`'){
      let j = i + 1;
      while (j < src.length && src[j] !== c){ if (src[j] === '\\') j++; j++; }
      out.push([src.slice(0, i).split('\n').length, src.slice(i + 1, j)]);
      i = j;
    }
  }
  return out;
}

function load(){
  const html = {}, js = {};
  for (const f of fs.readdirSync(DIR).sort()){
    if (f.endsWith('.html')) html[f] = fs.readFileSync(path.join(DIR, f), 'utf8');
    else if (f.endsWith('.js')) js[f] = fs.readFileSync(path.join(DIR, f), 'utf8');
  }
  const data = {
    'search.json': fs.readFileSync(path.join(DIR, 'search.json'), 'utf8'),
    'toc.json': fs.readFileSync(path.join(DIR, 'toc.json'), 'utf8'),
    'docs/help-search/faq.json': fs.readFileSync(FAQ, 'utf8'),
  };
  return { html, js, data };
}

/* 판정 — 줄표가 든 자리 목록(빈 목록이면 통과) */
function judge({ html, js, data }){
  const bad = [];
  for (const [f, s] of Object.entries(html)){
    const shown = shownHtml(s);
    for (const m of shown.matchAll(HTML_DASH)) bad.push(f + ':' + shown.slice(0, m.index).split('\n').length + ' ' + around(shown, m.index));
    // 페이지 안 <script> 는 문자열만(화면에 그리는 글) — 주석은 jsStrings 가 건너뛴다
    for (const m of s.matchAll(/<script\b[^>]*>([^]*?)<\/script>/g)){
      const at = s.slice(0, m.index).split('\n').length - 1;
      for (const [line, t] of jsStrings(m[1])) if (JS_DASH.test(t)) bad.push(f + ':' + (at + line) + ' ' + around(t, t.search(JS_DASH)));
    }
  }
  for (const [f, s] of Object.entries(data)){
    let v;
    try { v = JSON.parse(s); } catch (e){ bad.push(f + ' — JSON 을 못 읽음: ' + e.message); continue; }
    for (const [at, t] of strings(v, '')) if (DASH.test(t)) bad.push(f + at + ' ' + around(t, t.search(DASH)));
  }
  for (const [f, s] of Object.entries(js)) for (const [line, t] of jsStrings(s)) if (JS_DASH.test(t)) bad.push(f + ':' + line + ' ' + around(t, t.search(JS_DASH)));
  return bad;
}

const real = load();

say('── 1~3. 페이지 · 자료 · 스크립트 글에 줄표가 없다');
chk(Object.keys(real.html).length >= 50, '페이지 ' + Object.keys(real.html).length + '장 · 스크립트 ' + Object.keys(real.js).length + '개 · 자료 ' + Object.keys(real.data).length + '개를 읽었다');
const found = judge(real);
for (const b of found.slice(0, process.env.ALL ? 1e9 : 40)) say('      ' + b);
if (found.length > 40) say('      … 그 밖에 ' + (found.length - 40) + '곳');
chk(found.length === 0, '줄표 0곳(지금 ' + found.length + '곳) — 문장을 나누거나 « · » · 쌍점으로 쓴다');

say('── 4. mutation test');
const page = Object.keys(real.html).find(f => /<p\b/.test(real.html[f]));
const withHtml = (f) => Object.assign({}, real, { html: Object.assign({}, real.html, { [page]: f(real.html[page]) }) });
const withData = (k, f) => Object.assign({}, real, { data: Object.assign({}, real.data, { [k]: f(real.data[k]) }) });
const withJs = (k, f) => Object.assign({}, real, { js: Object.assign({}, real.js, { [k]: f(real.js[k]) }) });
const jsFile = Object.keys(real.js).sort()[0];
const red = [
  ['페이지 글에 «—»', withHtml(s => s.replace(/<p\b([^>]*)>/, '<p$1>앞 — 뒤 '))],
  ['페이지 글에 «–»', withHtml(s => s.replace(/<p\b([^>]*)>/, '<p$1>1–2 '))],
  ['페이지 글에 엔티티 &mdash;', withHtml(s => s.replace(/<p\b([^>]*)>/, '<p$1>앞 &mdash; 뒤 '))],
  ['페이지 글에 엔티티 &#8211;', withHtml(s => s.replace(/<p\b([^>]*)>/, '<p$1>1&#8211;2 '))],
  ['페이지 안 <script> 문자열에 «—»', withHtml(s => s.replace(/<\/head>/, '<script>say("앞 — 뒤");</script></head>'))],
  ['스크립트 문자열에 \\u2014', withJs(jsFile, s => s + "\nvar mutated2 = '앞 \\u2014 뒤';\n")],
  ['페이지 제목(head)에 «—»', withHtml(s => s.replace(/<title>/, '<title>앞 — '))],
  ['속성(alt · aria-label)에 «—»', withHtml(s => s.replace(/<p\b/, '<p aria-label="앞 — 뒤"'))],
  ['search.json 글에 «—»', withData('search.json', s => s.replace(/"t":"/, '"t":"앞 — '))],
  ['toc.json 편 이름에 «—»', withData('toc.json', s => s.replace(/"title":\s*"/, '"title": "앞 — '))],
  ['faq.json 답에 «—»', withData('docs/help-search/faq.json', s => s.replace(/"a":\s*"/, '"a": "앞 — '))],
  ['스크립트 문자열에 «—»', withJs(jsFile, s => s + "\nvar mutated = '앞 — 뒤';\n")],
];
for (const [name, v] of red){
  chk(JSON.stringify(v) !== JSON.stringify(real), '  mutation test 가 실제로 글을 바꾼다 — ' + name);
  chk(judge(v).length > found.length, '  mutation test — ' + name + ' → 빨강');
}
const green = [
  ['HTML 주석에 «—»', withHtml(s => s.replace(/<body>/, '<body><!-- 앞 — 뒤 -->'))],
  ['<script> 안 주석에 «—»', withHtml(s => s.replace(/<\/head>/, '<script>/* 앞 — 뒤 */ // 앞 — 뒤\nvar a = 1;</script></head>'))],
  ['<style> 안에 «—»', withHtml(s => s.replace(/<\/head>/, '<style>/* 앞 — 뒤 */</style></head>'))],
  ['스크립트 주석에 «—»', withJs(jsFile, s => '/* 앞 — 뒤 */\n// 앞 — 뒤\n' + s)],
];
for (const [name, v] of green){
  chk(JSON.stringify(v) !== JSON.stringify(real), '  mutation test 가 실제로 글을 바꾼다 — ' + name);
  chk(judge(v).length === found.length, '  mutation test — ' + name + ' → 그대로(화면에 안 나온다)');
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
