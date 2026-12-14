/* sim-help-pages.js — 📘 도움말 웹 페이지(hosting/help/)가 깨지지 않았는가
   앱 📘 도움말 칸이 이 페이지를 그대로 보여 주므로, 링크 하나 · 그림 하나가 비어도 사용자가 빈 칸을 본다.
   ・1절: 목차 · 편마다 — / 링크가 가리키는 편 · 그림 파일이 실제로 있다 · 이전 / 다음이 목차 순서와 같다
   ・2절: 바깥 것 — 나눔고딕(fonts/)을 싣고 글꼴 파일이 다 있다 · 스크립트는 /theme.js · /embed.js · /search.js 세 줄 · 시안용 글(원본 그림 · 점선 · data: 그림)이 안 남았다 · 그림은 모두 사이트 안(/img/) · GIF 없이(움직이는 그림은 mp4) · 하나 2MB 까지
   ・3절: theme.js — 앱 테마(default · bubble)를 토큰 테마(classic · light)로 바꿔 걸고, 모르는 값 · 없음은 앱 기본(classic) ·
          ?embed=1 이면 우편함 칸 모양 · 편을 옮겨도 둘이 이어진다(자리 #… 가 든 링크는 # 앞에)
   ・4절: mutation test
   ・5절: embed.js — 칸 안에서만 지금 편 · 목차(toc.json)를 앱에 알린다 · toc.json 은 목차 페이지와 같다(1절)
   ・1절 끝: 옛 편 주소 넘기기(firebase.json help 칸 redirects) — 넘겨 갈 편이 있다 · 지금 있는 편을 가리지 않는다 · 사라진 옛 편(OLD_SLUGS)은 빠짐없이 넘긴다
   ・2절 끝: 폰 연결 안내 — 모든 페이지(처방 · 폰 연결 · FAQ 포함)에 예전(0.12) 단계(방법 PUT · 요청 본문 파일 · 텍스트 동작)가 «예전 …» 문장 밖에 없고,
          5-7 편 · /link 의 iOS · 안드로이드 묶음이 각각 X-Mobile-Key 헤더를 안내하고, iOS 묶음은 지금 단축어 화면 이름(«즉시 실행» · «실행되면 알리기»)을 쓰고 옛 «실행 시 알림» 은 어느 페이지에도 없고, 두 페이지의 OS 별 단계(<ol>)가 태그 · 괄호 안 화면 이름 · 빈칸을 빼면 같다
          (5-7 이 /link 와 따로 놀아 예전 단계로 만든 자동화가 401 을 받던 일) */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = fs.existsSync(path.join(__dirname, 'hosting', 'help')) ? __dirname : path.join(__dirname, '..');
const DIR = path.join(ROOT, 'hosting', 'help');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { if (ok){ pass++; say('  ✓ ' + msg); } else { fail++; say('  ✗ ' + msg); } };
if (!fs.existsSync(path.join(DIR, 'index.html'))){ say('  ? 원본 못 찾음 — hosting/help/index.html'); process.exit(2); }

// 같은 사이트에 있지만 튜토리얼이 아닌 페이지 — 목차 · 이전/다음 · 칸 안 모양 규칙 밖(처리방침은 sim-chat-history, 폰 연결은 sim-mobile-focus 가 본다 · 예전 계정 찾기는 자기 스크립트 /find-account.js 를 싣는다 · 광고 안내는 글만)
const OTHER_PAGES = ['privacy.html', 'link.html', 'find-account.html', 'ad.html'];
// 밖에 공유됐을 수 있는 옛 편 주소 — 편을 나누며 없앤 번호(지금 «묶음-편» 번호와 겹치지 않는 것). 편을 다시 없애면 여기에 더한다
const OLD_SLUGS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];

function load(){
  const pages = {};
  for (const f of fs.readdirSync(DIR)) if (f.endsWith('.html') && !OTHER_PAGES.includes(f)) pages[f] = fs.readFileSync(path.join(DIR, f), 'utf8');
  const files = new Set(), sizes = {};
  const walk = (d, rel) => { for (const f of fs.readdirSync(d)){ const p = path.join(d, f); const st = fs.statSync(p); if (st.isDirectory()) walk(p, rel + f + '/'); else { files.add(rel + f); sizes[rel + f] = st.size; } } };
  walk(DIR, '');
  const fontCss = fs.readFileSync(path.join(DIR, 'fonts', 'nanum-gothic.css'), 'utf8');
  const toc = JSON.parse(fs.readFileSync(path.join(DIR, 'toc.json'), 'utf8'));
  const fb = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase.json'), 'utf8'));
  const site = (fb.hosting || []).find(h => h.target === 'help') || {};
  return { pages, files, sizes, fontCss, toc, redirects: site.redirects || [] };
}

/* 판정 — 오류 글 목록을 돌려준다(빈 목록이면 통과) */
// 그림 파일 하나 상한 — 도움말은 앱 우편함 칸에서 열려 한 편 그림이 다 받아져야 보인다
const IMG_MAX = 2 * 1024 * 1024;

function judge({ pages, files, sizes, fontCss, toc, redirects }){
  const errs = [];
  const idx = pages['index.html'] || '';
  const order = [...idx.matchAll(/<li><a href="\/([\w-]+)">/g)].map(m => m[1]);
  if (order.length < 10) errs.push('목차에 편이 너무 적다(' + order.length + ')');
  for (const slug of order) if (!pages[slug + '.html']) errs.push('목차의 ' + slug + ' 편 파일이 없다');
  for (const [f, s] of Object.entries(pages)){
    for (const m of s.matchAll(/href="\/([^"#?]*)"/g)){
      const t = m[1].replace(/\.html$/, '');
      if (t === '' ? !pages['index.html'] : !pages[t + '.html'] && !files.has(t) && !files.has(t + '.html')) errs.push(f + ' → /' + m[1] + ' 가 없다');
    }
    for (const m of s.matchAll(/src="\/([^"]+)"/g)) if (!files.has(m[1])) errs.push(f + ' 그림 · 파일 /' + m[1] + ' 가 없다');
    const scripts = [...s.matchAll(/<script\b([^>]*)>/g)].map(m => m[1]);
    if (scripts.join('|') !== ' src="/theme.js"| src="/embed.js" defer| src="/search.js" defer') errs.push(f + ' — 스크립트가 /theme.js · /embed.js(defer) · /search.js(defer) 세 줄이 아니다');
    if (/data:image|원본 그림|점선 테두리|\[원본/.test(s)) errs.push(f + ' — 시안용 글 · 박아 넣은 그림이 남았다');
    if (/src="\/img\/[^"]+\.gif"/.test(s)) errs.push(f + ' — GIF 그림이 있다(움직이는 그림은 mp4 <video autoplay loop muted playsinline> — GIF 는 열 배 무겁다)');
    if (/<img\b[^>]*\ssrc="(?!\/)/.test(s)) errs.push(f + ' — 바깥 주소 그림이 있다(사이트 안 /img/ 로 옮긴다 — 원본이 지워지면 깨지고 볼 때마다 남의 사이트로 간다)');
    if (!/<link rel="stylesheet" href="\/tokens\.css">/.test(s) || !files.has('tokens.css')) errs.push(f + ' — 디자인 토큰(/tokens.css · design:build 가 만듦)을 안 싣는다');
    if (!/<link rel="stylesheet" href="\/fonts\/nanum-gothic\.css">/.test(s)) errs.push(f + ' — 나눔고딕을 안 싣는다');
  }
  for (const f of files) if (f.startsWith('img/') && sizes[f] > IMG_MAX) errs.push(f + ' — ' + (sizes[f] / 1048576).toFixed(1) + 'MB(그림 하나 2MB 까지 — 줄이거나 mp4 · webp 로)');
  /* toc.json(앱 왼쪽 메뉴가 그리는 목차)이 목차 페이지와 같은 순서 · 같은 이름 */
  const idxTitles = [...idx.matchAll(/<li><a href="\/([\w-]+)"><span class="no">[^<]*<\/span>([^<]*)</g)].map(m => m[1] + ' ' + m[2].replace(/&amp;/g, '&').trim());
  const idxGroups = [...idx.matchAll(/<h2>([^<]*)<\/h2>/g)].map(m => m[1]);
  const tocTitles = (toc || []).flatMap(g => (g.pages || []).map(p => p.slug + ' ' + p.title));
  if (tocTitles.join('|') !== idxTitles.join('|')) errs.push('toc.json 편 목록이 목차 페이지와 다르다');
  if ((toc || []).map(g => g.group).join('|') !== idxGroups.join('|')) errs.push('toc.json 묶음이 목차 페이지와 다르다');
  const fontUrls = [...fontCss.matchAll(/url\(([^)]+)\)/g)].map(m => m[1]);
  if (fontUrls.length < 100) errs.push('나눔고딕 글꼴 파일 목록이 너무 적다(' + fontUrls.length + ')');
  for (const u of fontUrls) if (!u.startsWith('/fonts/') || !files.has(u.slice('/'.length))) errs.push('글꼴 ' + u + ' 가 없다');
  order.forEach((slug, i) => {
    const s = pages[slug + '.html'] || '';
    const prev = (s.match(/<a class="prev" href="\/([\w-]+)"/) || [])[1] || null;
    const next = (s.match(/<a class="next" href="\/([\w-]+)"/) || [])[1] || null;
    if (prev !== (order[i - 1] || null)) errs.push(slug + ' 이전 글이 목차 순서와 다르다(' + prev + ')');
    if (next !== (order[i + 1] || null)) errs.push(slug + ' 다음 글이 목차 순서와 다르다(' + next + ')');
  });
  /* 옛 편 주소(공유해 둔 링크) — 넘겨 갈 편이 있어야 하고, 지금 있는 편 주소를 가로채면 그 편이 안 열린다 */
  for (const r of redirects){
    const src = String(r.source || '').replace(/^\//, ''), dst = String(r.destination || '').replace(/^\//, '');
    if (!pages[dst + '.html'] && !OTHER_PAGES.includes(dst + '.html')) errs.push('옛 주소 /' + src + ' → /' + dst + ' 가 없는 편으로 간다');
    if (pages[src + '.html']) errs.push('옛 주소 넘기기 /' + src + ' 가 지금 있는 편을 가린다');
  }
  /* 사라진 옛 편 주소는 빠짐없이 넘긴다 — 편도 없고 넘기기도 없으면 공유된 링크가 빈 페이지(404)가 된다 */
  const sources = new Set(redirects.map(r => String(r.source || '').replace(/^\//, '')));
  for (const o of OLD_SLUGS) if (!pages[o + '.html'] && !sources.has(o)) errs.push('옛 주소 /' + o + ' 가 편도 넘기기도 없다(404)');
  return errs;
}

say('── 1 · 2. 목차 · 편 · 링크 · 그림 · 바깥 것');
const real = load();
const errs = judge(real);
chk(errs.length === 0, '도움말 페이지 ' + Object.keys(real.pages).length + '개 — 링크 · 그림 · 이전/다음 · 스크립트 · 시안 글 모두 맞다' + (errs.length ? '\n      ' + errs.slice(0, 8).join('\n      ') : ''));

say('── 2-1. 폰 연결 안내 — 예전(PUT) 단계가 «예전 …» 문장 밖에 없다 · X-Mobile-Key 를 안내한다');
// 0.12 단계(PUT 으로 Firebase 에 쓰던 때)의 글 — 지금 서버는 POST · X-Mobile-Key 헤더 · JSON 만 받는다
const OLD_LINK_STEPS = ['방법 <b>PUT</b>', '요청 본문 <b>파일</b>', '«텍스트» · «URL 콘텐츠 가져오기»'];
// iOS 17 부터 단축어 자동화 화면 이름 — 옛 이름(«실행 시 알림»)은 지금 화면에 없어 사용자가 못 찾는다. iOS 16 이하 «실행 전에 묻기» 는 괄호 안 옛 판 안내로만 둔다
const IOS_LABELS = ['«즉시 실행»', '«실행되면 알리기»'];
const OLD_IOS_LABELS = ['실행 시 알림'];
/* OS 묶음 — 5-7 은 기기별 서랍(summary)으로, /link 는 data-os 블록으로 나뉜다. [시작, 끝] 글자 */
const OS_BLOCKS = {
  '5-7.html': { ios: ['<summary>iPhone · iPad (단축어)</summary>', '<summary>안드로이드 (MacroDroid)</summary>'], and: ['<summary>안드로이드 (MacroDroid)</summary>', '<h2 id="s4">'] },
  'link.html': { ios: ['<div data-os="ios">', '<div data-os="and" class="hide">'], and: ['<div data-os="and" class="hide">', '<h2><i>3</i>'] },
};
const noComment = (s) => s.replace(/<!--[\s\S]*?-->/g, '');
function osBlock(s, [a, b]){ const i = s.indexOf(a); const j = i < 0 ? -1 : s.indexOf(b, i + a.length); return i < 0 || j < 0 ? null : s.slice(i, j); }
/* 단계 글 — 첫 <ol>(class 가 붙어도) 의 <li> 하나씩, 태그 · 괄호 안(화면 이름) · 빈칸을 뺀 글. 표(칸 → 넣을 값) · 그림 자리도 태그를 빼고 글만 본다 */
const stepsOf = (block) => { const ol = (block.match(/<ol\b[^>]*>([\s\S]*?)<\/ol>/) || [])[1]; return ol == null ? null : ol.split(/<li>/).slice(1).map(li => li.replace(/<[^>]+>/g, '').replace(/\([^()]*\)/g, '').replace(/\s+/g, '')); };
/* 찾은 자리가 든 문장(앞의 «요.» · «다.» · 태그 시작 뒤부터)에 «예전» 이 있으면 «예전 방식이면 바꿔요» 안내라서 둔다 */
function linkDrift(all){
  const errs = [];
  for (const [f, s] of Object.entries(all)){
    const body = s.replace(/<!--[\s\S]*?-->/g, '');
    for (const w of OLD_LINK_STEPS){
      for (let at = body.indexOf(w); at >= 0; at = body.indexOf(w, at + 1)){
        const head = body.slice(0, at);
        const from = Math.max(head.lastIndexOf('요.'), head.lastIndexOf('다.'), head.lastIndexOf('<li'), head.lastIndexOf('<p'), head.lastIndexOf('<div'), head.lastIndexOf('<br'));
        if (!head.slice(from).includes('예전')) errs.push(f + ' — 예전 폰 연결 단계 «' + w + '» 가 지금 안내로 남았다(/link 와 같게 POST · X-Mobile-Key · JSON)');
      }
    }
    for (const w of OLD_IOS_LABELS) if (body.includes(w)) errs.push(f + ' — 옛 iOS 단축어 화면 이름 «' + w + '» 가 남았다(지금은 «실행되면 알리기»)');
  }
  const steps = {};
  for (const [f, osMap] of Object.entries(OS_BLOCKS)){
    for (const [os, cut] of Object.entries(osMap)){
      const b = osBlock(noComment(all[f] || ''), cut);
      if (b == null){ errs.push(f + ' — ' + os + ' 묶음을 못 찾았다'); continue; }
      if (!/X-Mobile-Key/.test(b)) errs.push(f + ' — ' + os + ' 묶음에 X-Mobile-Key 헤더 안내가 없다');
      if (os === 'ios') for (const w of IOS_LABELS) if (!b.replace(/<[^>]+>/g, '').includes(w)) errs.push(f + ' — iOS 묶음에 지금 단축어 화면 이름 ' + w + ' 가 없다');
      steps[f + ' ' + os] = stepsOf(b);
    }
  }
  for (const os of ['ios', 'and']){
    const a = steps['5-7.html ' + os], b = steps['link.html ' + os];
    if (!a || !b) { if (a !== undefined && b !== undefined) errs.push(os + ' 단계(<ol>)를 못 찾았다'); continue; }
    if (a.join('|') !== b.join('|')) errs.push('5-7 · /link 의 ' + os + ' 단계가 다르다 — 5-7: ' + a.find((x, i) => x !== b[i]) + ' / link: ' + b.find((x, i) => x !== a[i]));
  }
  return errs;
}
const allPages = {};
for (const f of fs.readdirSync(DIR)) if (f.endsWith('.html')) allPages[f] = fs.readFileSync(path.join(DIR, f), 'utf8');
const drift = linkDrift(allPages);
chk(drift.length === 0, '모든 페이지 ' + Object.keys(allPages).length + '개 — 예전 단계 없음 · 5-7 · /link 의 iOS · 안드로이드 묶음마다 X-Mobile-Key · 두 페이지 OS 별 단계가 같다' + (drift.length ? '\n      ' + drift.slice(0, 8).join('\n      ') : ''));
const driftBreaks = [
  ['5-7 에 방법 PUT 이 되살아남', (a) => { a['5-7.html'] = a['5-7.html'].replace('<th>방법</th><td><code>POST</code>', '<th>URL</th><td>방법 <b>PUT</b>'); }],
  ['5-7 에 요청 본문 파일이 되살아남', (a) => { a['5-7.html'] = a['5-7.html'].replace('</ol>', '<li>요청 본문 <b>파일</b> → 위 «텍스트»</li></ol>'); }],
  ['FAQ 에 «텍스트» · «URL 콘텐츠 가져오기» 두 개가 되살아남', (a) => { a['faq.html'] += '<p>동작이 «텍스트» · «URL 콘텐츠 가져오기» 두 개뿐인지 봐 주세요.</p>'; }],
  ['/link 에서 X-Mobile-Key 가 빠짐', (a) => { a['link.html'] = a['link.html'].replace(/X-Mobile-Key/g, 'X-Key'); }],
  ['5-7 에서 X-Mobile-Key 가 빠짐', (a) => { a['5-7.html'] = a['5-7.html'].replace(/X-Mobile-Key/g, 'X-Key'); }],
  ['5-7 안드로이드 헤더 단계를 지움', (a) => { a['5-7.html'] = a['5-7.html'].replace(/\s*<li><span class="path">헤더<\/span>[\s\S]*?<\/li>/, ''); }],
  ['/link 안드로이드에서만 X-Mobile-Key 가 빠짐(iOS 에는 남음)', (a) => { const s = a['link.html'], i = s.indexOf('<div data-os="and" class="hide">'); a['link.html'] = s.slice(0, i) + s.slice(i).replace(/X-Mobile-Key/g, 'X-Key'); }],
  ['5-7 iOS 방법 칸이 PUT(태그 없이)', (a) => { a['5-7.html'] = a['5-7.html'].replace('<tr><th>방법</th><td><code>POST</code></td></tr></table>', '<tr><th>방법</th><td>PUT</td></tr></table>'); }],
  ['5-7 iOS 에 «텍스트» 동작이 되살아남', (a) => { a['5-7.html'] = a['5-7.html'].replace('<li><span class="path">새로운 빈 자동화</span>', '<li>동작 «텍스트» 추가 → [열림 본문 복사] 한 것</li>\n  <li><span class="path">새로운 빈 자동화</span>'); }],
  ['5-7 iOS 에서 불리언 안내가 빠짐', (a) => { a['5-7.html'] = a['5-7.html'].replace('<td><b>불리언</b></td><td><code>on</code></td>', '<td><b>텍스트</b></td><td><code>on</code></td>'); }],
  ['5-7 iOS 헤더 표에서 Content-Type 줄이 빠짐', (a) => { a['5-7.html'] = a['5-7.html'].replace(/<tr><td><code>Content-Type<\/code><\/td><td><code>application\/json<\/code><\/td><\/tr>/, ''); }],
  ['5-7 iOS 단계가 옛 «실행 시 알림» 으로', (a) => { a['5-7.html'] = a['5-7.html'].replace('<b>«실행되면 알리기»</b> 끄기', '<b>«실행 시 알림»</b> 끄기'); }],
  ['/link iOS 단계에서 «즉시 실행» 이 빠짐', (a) => { a['link.html'] = a['link.html'].replace(/«즉시 실행»/g, '«바로 실행»'); }],
  ['/link 안드로이드 본문 칸이 닫힘 본문', (a) => { const s = a['link.html'], i = s.indexOf('<div data-os="and" class="hide">'); a['link.html'] = s.slice(0, i) + s.slice(i).replace('<td>[열림 본문 복사] 한 것</td>', '<td>[닫힘 본문 복사] 한 것</td>'); }],
];
/* 고친 글이 실제로 바뀌었는가 — 마크업이 바뀌어 replace 가 헛돌면 mutation test 가 «잡았다» 가 아니라 «아무것도 안 바꿨다» 가 된다 */
for (const [name, f] of driftBreaks){ const a = Object.assign({}, allPages); f(a); chk(Object.keys(a).some(k => a[k] !== allPages[k]), '  mutation test 가 실제로 글을 바꾼다 — ' + name); }
for (const [name, f] of driftBreaks){ const a = Object.assign({}, allPages); f(a); chk(linkDrift(a).length > 0, '  mutation test — ' + name); }
chk(linkDrift(Object.assign({}, allPages, { 'x.html': '<p>예전 방식(방법 <b>PUT</b>)이면 POST 로 바꿔요.</p>' })).length === 0, '  «예전 …» 문장 안의 PUT 은 둔다(바꾸라는 안내)');
chk(linkDrift(Object.assign({}, allPages, { 'link.html': allPages['link.html'].replace('(«설정» 탭 › 요청 종류)', '') })).length === 0, '  괄호 안 화면 이름만 다른 것은 같다고 본다(/link 만 괄호를 단다)');

say('── 3. theme.js');
const THEME = fs.readFileSync(path.join(DIR, 'theme.js'), 'utf8');
/* theme.js 를 가짜 문서에서 돌린다 — 건 테마 · 칸 안 표시 · 문서가 다 읽힌 뒤 / 링크 주소를 돌려준다 */
const run = (src, search, hrefs = ['/3', '/']) => {
  const attrs = {}, onReady = [];
  const links = hrefs.map(h => ({ h, getAttribute: function(){ return this.h; }, setAttribute: function(k, v){ this.h = v; } }));
  const doc = {
    documentElement: { setAttribute: (k, v) => { attrs[k] = v; } },
    addEventListener: (ev, fn) => { if (ev === 'DOMContentLoaded') onReady.push(fn); },
    querySelectorAll: () => links,
  };
  new Function('document', 'location', 'URLSearchParams', src)(doc, { search }, URLSearchParams);
  onReady.forEach(fn => fn());
  return { theme: attrs['data-theme'], embed: 'data-embed' in attrs, links: links.map(l => l.h) };
};
const theme = (src, search) => run(src, search).theme;
chk(theme(THEME, '?theme=default') === 'classic' && theme(THEME, '?theme=bubble') === 'light', '앱 테마를 따른다 — 기본 → classic · 버블 → light');
chk(theme(THEME, '?theme=dark') === 'classic' && theme(THEME, '?theme=constructor') === 'classic' && theme(THEME, '') === 'classic', '  모르는 값 · 없음 · 앱에 없는 dark — 앱 기본(classic)');
const emb = run(THEME, '?theme=bubble&embed=1');
chk(emb.embed && !run(THEME, '?theme=bubble').embed && !run(THEME, '?embed=yes').embed, '?embed=1 일 때만 우편함 칸 모양(data-embed)');
chk(emb.links.join() === '/3?theme=bubble&embed=1,/?theme=bubble&embed=1', '  편을 옮겨도 테마 · 칸 모양이 이어진다(/ 링크에 붙임)');
chk(run(THEME, '?theme=bubble', ['/1#s9']).links.join() === '/1?theme=bubble#s9', '  소제목 자리(#sN) 링크는 # 앞에 붙인다(FAQ 페이지의 «🔗» 링크)');
chk(run(THEME, '').links.join() === '/3,/' && run(THEME, '?theme=evil').links.join() === '/3,/', '  웹에서 그냥 열면 링크를 건드리지 않는다(모르는 테마도 안 실어 나름)');
chk(run(THEME, '?theme=bubble&embed=1', ['/5-2#figure-mode']).links.join() === '/5-2?theme=bubble&embed=1#figure-mode', '  자리(#…)가 든 링크는 # 앞에 붙인다(3-4 의 «피규어 모드» 링크)');
const HCSS = fs.readFileSync(path.join(DIR, 'help.css'), 'utf8');
chk(/\[data-embed\] body\{background:transparent/.test(HCSS), '  우편함 칸 안에서는 바탕을 비운다(우편함 · 디자인 스튜디오 바탕이 비침)');

say('── 4. mutation test — 하나라도 못 잡으면 빨강');
const clone = () => ({ pages: Object.assign({}, real.pages), files: new Set(real.files), sizes: Object.assign({}, real.sizes), fontCss: real.fontCss, toc: JSON.parse(JSON.stringify(real.toc)), redirects: real.redirects.map(r => Object.assign({}, r)) });
const breaks = [
  ['그림 파일 하나가 빠짐', (w) => { const f = [...w.files].find(x => x.startsWith('img/')); w.files.delete(f); }],
  ['편 하나가 빠짐', (w) => { delete w.pages['3-1.html']; }],
  ['다음 글이 엉뚱한 편', (w) => { w.pages['2-1.html'] = w.pages['2-1.html'].replace(/<a class="next" href="\/[\w-]+"/, '<a class="next" href="/8-1"'); }],
  ['바깥 스크립트가 끼어듦', (w) => { w.pages['1-1.html'] = w.pages['1-1.html'].replace('</head>', '<script src="https://x.example/a.js"></script></head>'); }],
  ['시안 글이 남음', (w) => { w.pages['7-1.html'] += '<figcaption>원본 그림 3</figcaption>'; }],
  ['글꼴 파일 하나가 빠짐', (w) => { const f = [...w.files].find(x => x.startsWith('fonts/') && x.endsWith('.woff2')); w.files.delete(f); }],
  ['글꼴을 안 싣는 편', (w) => { w.pages['7-3.html'] = w.pages['7-3.html'].replace('<link rel="stylesheet" href="/fonts/nanum-gothic.css">', ''); }],
  ['toc.json 편 이름이 목차와 다름', (w) => { w.toc[2].pages[0].title = '실행'; }],
  ['toc.json 에 편 하나가 빠짐', (w) => { w.toc[3].pages.pop(); }],
  ['검색(search.js)을 안 싣는 편', (w) => { w.pages['4-1.html'] = w.pages['4-1.html'].replace('<script src="/search.js" defer></script>', ''); }],
  ['embed.js 를 안 싣는 편', (w) => { w.pages['2-1.html'] = w.pages['2-1.html'].replace('<script src="/embed.js" defer></script>', ''); }],
  ['바깥 주소 그림', (w) => { w.pages['7-1.html'] += '<figure><img src="https://image.aladin.co.kr/Tobe/Note/x.png" alt=""></figure>'; }],
  ['GIF 그림', (w) => { w.files.add('img/5/99.gif'); w.pages['7-1.html'] += '<figure><img src="/img/5/99.gif" alt=""></figure>'; }],
  ['2MB 넘는 그림', (w) => { const f = [...w.files].find(x => x.startsWith('img/')); w.sizes[f] = IMG_MAX + 1; }],
  ['옛 주소가 없는 편으로 감', (w) => { w.redirects[0].destination = '/99-9'; }],
  ['사라진 옛 주소 넘기기가 빠짐', (w) => { w.redirects = w.redirects.filter(r => r.source !== '/5'); }],
  ['옛 주소가 지금 편을 가림', (w) => { w.redirects.push({ source: '/3-1', destination: '/3-2', type: 301 }); }],
  ['박아 넣은 그림', (w) => { w.pages['5-1.html'] += '<img src="data:image/png;base64,AA">'; }],
];
for (const [name, f] of breaks){ const w = clone(); f(w); chk(judge(w).length > 0, name); }
const T2 = THEME.replace("theme ? MAP[theme] : 'classic'", "MAP[t] || t || 'classic'");
chk(theme(T2, '?theme=dark') !== 'classic', '  theme.js 가 모르는 값을 그대로 씀');
const T3 = THEME.replace("if(embed) carry.push('embed=1');", '');
chk(run(T3, '?theme=bubble&embed=1').links[0] !== '/3?theme=bubble&embed=1', '  편을 옮기면 칸 모양이 풀림');
const T4 = THEME.replace("at < 0 ? h + '?' + carry.join('&') : h.slice(0, at) + '?' + carry.join('&') + h.slice(at)", "h + '?' + carry.join('&')");
chk(T4 !== THEME && run(T4, '?theme=bubble&embed=1', ['/5-2#figure-mode']).links[0] !== '/5-2?theme=bubble&embed=1#figure-mode', '  # 뒤에 붙이면 자리 링크가 깨짐');

say('── 5. embed.js — 칸 안에서만 지금 편 · 목차를 앱에 알린다');
const EMBED = fs.readFileSync(path.join(DIR, 'embed.js'), 'utf8');
/* 가짜 창에서 돌려 앱(부모)에 보낸 것을 모은다 — fetch 는 실제 toc.json 을 돌려준다 */
const embedRun = async (src, { pathname = '/3', embedded = true, inFrame = true, fetchOk = true } = {}) => {
  const sent = [];
  const parent = { postMessage: (msg, target) => sent.push({ msg, target }) };
  const win = {}; win.parent = inFrame ? parent : win;
  const doc = { documentElement: { hasAttribute: (k) => k === 'data-embed' && embedded } };
  const fetchFn = async () => fetchOk ? { ok: true, json: async () => real.toc } : { ok: false };
  new Function('window', 'document', 'location', 'fetch', src)(win, doc, { pathname }, fetchFn);
  await new Promise(r => setTimeout(r, 0)); await new Promise(r => setTimeout(r, 0));
  return sent;
};
(async () => {
  const one = await embedRun(EMBED);
  chk(one.length === 1 && one[0].msg.type === 'tw-help' && one[0].msg.v === 1 && one[0].msg.page === '3' && one[0].msg.toc === real.toc, '칸 안 — 지금 편(3) · 목차를 한 번 보낸다');
  const pages = [];
  for (const pn of ['/', '/index', '/index.html', '/4-1', '/4-1.html']) pages.push(((await embedRun(EMBED, { pathname: pn }))[0] || {}).msg?.page);
  chk(pages.join() === 'index,index,index,4-1,4-1', '  주소 모양이 달라도 편 이름은 같다(/ · index · .html)');
  chk((await embedRun(EMBED, { embedded: false })).length === 0 && (await embedRun(EMBED, { inFrame: false })).length === 0, '  웹에서 그냥 열면(칸 밖 · 틀 밖) 아무것도 안 보낸다');
  const nt = await embedRun(EMBED, { fetchOk: false });
  chk(nt.length === 1 && nt[0].msg.toc === null && nt[0].msg.page === '3', '  목차를 못 받아도 지금 편은 알린다(목차는 null — 앱이 «못 불러옴» 을 그린다)');
  chk((await embedRun(EMBED, { pathname: '/other/3' })).length === 0, '  / 밖 주소면 보내지 않는다');
  const E2 = EMBED.replace("if(!document.documentElement.hasAttribute('data-embed') || window.parent === window) return;", '');
  chk((await embedRun(E2, { embedded: false })).length > 0, '  mutation test — 칸 밖에서도 보내면 위 검사가 잡는다');
  finish();
})();
function finish(){
say('');
say(fail ? ('✗ ' + fail + '건 어긋남 · 통과 ' + pass) : ('✅ 전부 통과 ' + pass + ' — 도움말 페이지는 빈 칸 없이 이어진다'));
process.exit(fail ? 1 : 0);
}
