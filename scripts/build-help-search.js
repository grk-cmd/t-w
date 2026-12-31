#!/usr/bin/env node
/* ═══ scripts/build-help-search.js — 도움말 검색표(firebase/hosting/help/search.json) 만들기 ═══
   도움말 편(toc.json 순서)을 소제목(h2 · h3) 단위 조각으로 나누고, 연관어 거미줄(docs/help-search/words.json) ·
   FAQ(docs/help-search/faq.json)를 함께 묶어 한 파일로 낸다. 페이지의 search.js 가 이것 하나만 받아 브라우저 안에서 찾는다.
   소제목에는 id(s1 · s2 …)를 붙여 다시 쓴다 — 검색 결과가 그 자리로 바로 가게. 편 안 순서가 바뀌면 번호도 바뀌니
   글을 고친 뒤에는 늘 다시 돌린다(sim-help-search.js 가 커밋된 것과 다시 만든 것을 비교한다).
   함께 만드는 것: 앱 사본(APP_COPY — search.js 의 규칙만) · 모든 편 · 목차의 위 띠(헤더 — [도움말] [FAQ] 탭 · 검색창 자리)를 한 모양으로 · FAQ 페이지(faq.html).
   같은 입력이면 늘 같은 출력 — 시각 · 난수를 넣지 않는다.

   실행(저장소 루트):
     node scripts/build-help-search.js          ← 다시 쓴다 (npm run help:build)
     node scripts/build-help-search.js --check  ← 쓰지 않고, 지금 파일이 최신인지만 본다(다르면 종료 코드 1) */
'use strict';
const fs = require('fs');
const path = require('path');

const HELP = 'firebase/hosting/help';
const OUT = HELP + '/search.json';
const FAQ_PAGE = HELP + '/faq.html';
const APP_COPY = 'apps/desktop/app/vendor/help-search/help-search.js';
const CORE_END = "  if(typeof module === 'object' && module.exports) module.exports = core;\n";
const WORDS = 'docs/help-search/words.json';
const FAQ = 'docs/help-search/faq.json';
// FAQ 질문 앞 꼬리표 — 어느 컴퓨터 이야기인지(«[mac] 맥에서 안 열려요») · 연동은 태블릿 · 폰 연결. 새 꼬리표는 여기에 더한다 · 없거나 모르는 값이면 만들 때 멈춘다
const FAQ_TAGS = ['공통', 'Windows', 'mac', '연동'];

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, k) => ENT[k]);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (html) => decode(html.replace(/<br\s*\/?>/g, ' ').replace(/<\/(p|li|td|th|tr|div|figcaption|h\d)>/g, ' ').replace(/<[^>]+>/g, ''))
  .replace(/\s+/g, ' ').trim();
// 소제목 앞 «▶ » 같은 표시는 이름이 아니다 — FAQ 가 소제목을 이름으로 찾는다
const cleanHead = (s) => s.replace(/^[▶+]\s*/, '').trim();

/* 위 띠 — 지금 탭(help | faq)에 aria-current. 검색창은 search.js 가 이 띠 끝에 붙인다 */
function header(cur){
  const tab = (href, name, id) => '<a href="' + href + '"' + (cur === id ? ' aria-current="page"' : '') + '>' + name + '</a>';
  return '<header class="bar"><a href="/">📘 투게더워킹 도움말</a><nav class="tabs">' + tab('/', '도움말', 'help') + tab('/faq', 'FAQ', 'faq') + '</nav></header>';
}
const withHeader = (html, cur) => html.replace(/<header class="bar">[\s\S]*?<\/header>/, header(cur));

/* FAQ 페이지 — 질문 하나에 소제목 하나 · 답 · 그 내용이 있는 자리 링크(+ 함께 볼 자리 more) */
function faqPage(faq, pages, chunks){
  const link = (p, a) => {
    const pg = pages.find(x => x.s === p);
    const c = a ? chunks.find(c => c.p === p && c.a === a) : null;
    const where = p + '. ' + pg.t + (c ? ' › ' + c.h : '');
    return '<p><a class="xref" href="/' + p + (a ? '#' + a : '') + '">🔗 ' + esc(where) + '</a></p>';
  };
  const items = faq.map((f, i) => {
    // 서랍(details) — 닫힌 채 질문만 보이고 누르면 답이 펴진다. 검색 결과 · 주소의 #fN 으로 오면 search.js 가 그 서랍을 편다
    const head = '<details class="faq">\n<summary><span class="faq-n">Q' + (i + 1) + '.</span><h2 id="f' + (i + 1) + '">' + esc(f.h) + '</h2></summary>\n<p>' + esc(f.t) + '</p>';
    const links = (f.p === 'faq' ? [] : [link(f.p, f.a)]).concat((f.m || []).map(x => link(x.p, x.a)));
    return head + (links.length ? '\n' + links.join('\n') : '') + '\n</details>';
  }).join('\n\n');
  return ['<!doctype html>', '<html lang="ko">', '<head>', '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">', '<meta name="referrer" content="no-referrer">',
    '<title>자주 묻는 질문 · 투게더워킹 도움말</title>',
    '<link rel="stylesheet" href="/tokens.css">', '<link rel="stylesheet" href="/fonts/nanum-gothic.css">', '<link rel="stylesheet" href="/help.css">',
    '<script src="/theme.js"></script>', '<script src="/embed.js" defer></script>', '<script src="/search.js" defer></script>',
    '</head>', '<body>', header('faq'), '<main>', '<h1>자주 묻는 질문</h1>',
    '<p class="lead">자주 들어오는 질문을 모았어요. 문의 없이 빠르게 해결해보세요!</p>', '',
    items, '',
    '<p class="foot">찾는 내용이 없으면 위 검색창에 물어보거나 마이홈 › 버그제보에 남겨 주세요.</p>',
    '</main>', '</body>', '</html>', ''].join('\n');
}

/* h2 · h3 에 차례대로 id="sN" 을 단다(이미 단 sN 은 새로 매긴다 · 다른 id 는 그대로 쓴다) */
function withIds(html){
  let n = 0;
  return html.replace(/<(h[23])((?:\s[^>]*)?)>/g, (_, tag, attrs) => {
    const rest = attrs.replace(/\s+id="s\d+"/, '');
    if (/\sid="/.test(rest)) return '<' + tag + rest + '>';
    return '<' + tag + ' id="s' + (++n) + '"' + rest + '>';
  });
}

/* 한 편 → 조각들. 첫 소제목 앞 글(머리말)은 소제목 없는 조각(a '') */
function chunksOf(slug, html){
  const main = (html.match(/<main>([\s\S]*?)<\/main>/) || [])[1] || '';
  const body = main.replace(/<nav class="pn">[\s\S]*?<\/nav>/g, '').replace(/<h1>[\s\S]*?<\/h1>/, '');
  const out = [];
  const re = /<(h[23])\s+id="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g;
  let last = 0, cur = { a: '', h: '' }, h2 = '';
  const push = (end) => { const t = plain(body.slice(last, end)); if (t) out.push({ p: slug, a: cur.a, h: cur.h, t }); };
  let m;
  while ((m = re.exec(body))){
    push(m.index);
    const head = cleanHead(plain(m[3]));
    if (m[1] === 'h2') h2 = head;
    cur = { a: m[2], h: m[1] === 'h3' && h2 ? h2 + ' › ' + head : head };
    last = re.lastIndex;
  }
  push(body.length);
  return out;
}

/* 앱 사본 — search.js 의 규칙(core)만. 앱은 버그 제보를 올리기 전에 같은 규칙으로 FAQ 를 찾는다(support/bug-help.js) */
function appCopy(src){
  const at = src.indexOf(CORE_END);
  if (at < 0) throw new Error(HELP + '/search.js — 규칙(core)이 끝나는 줄을 못 찾았다');
  return '/* ⚠️ 만들어진 파일 — 손으로 고치지 않는다. 원본 firebase/hosting/help/search.js · 만들기 npm run help:build */\n' +
    src.slice(0, at) + CORE_END + "  if(typeof window !== 'undefined') window.TwHelpSearch = core;\n})();\n";
}

function build(root = process.cwd()){
  const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
  const toc = JSON.parse(read(HELP + '/toc.json'));
  const files = {};
  const pages = [], chunks = [];
  for (const g of toc) for (const p of g.pages){
    const rel = HELP + '/' + p.slug + '.html';
    const html = withIds(withHeader(read(rel), 'help'));
    files[rel] = html;
    pages.push({ s: p.slug, t: p.title, g: g.group });
    chunks.push(...chunksOf(p.slug, html));
  }
  const words = JSON.parse(read(WORDS));
  // 편이 없는 FAQ(맥 설치처럼 도움말 편에 없는 것)는 FAQ 페이지의 그 질문 자리로 간다
  const faq = JSON.parse(read(FAQ)).map((f, i) => {
    if (FAQ_TAGS.indexOf(f.tag) < 0) throw new Error(FAQ + ' ' + (i + 1) + '번 — 꼬리표(tag)가 없거나 모르는 값 «' + f.tag + '» (' + FAQ_TAGS.join(' · ') + ')');
    const h = '[' + f.tag + '] ' + f.q[0];
    // 편 · 소제목 이름 → 자리(id). 없는 편 · 소제목이면 만들 때 멈춘다(링크가 빈 곳으로 가지 않게)
    const at = (pageSlug, section) => {
      if (!pages.some(p => p.s === pageSlug)) throw new Error(FAQ + ' ' + (i + 1) + '번 — 없는 편 «' + pageSlug + '»');
      if (!section) return '';
      const c = chunks.find(c => c.p === pageSlug && c.a && cleanHead(c.h.split(' › ').pop()) === section);
      if (!c) throw new Error(FAQ + ' ' + (i + 1) + '번 — ' + pageSlug + ' 편에 «' + section + '» 소제목이 없다');
      return c.a;
    };
    // 함께 볼 자리(more) — FAQ 페이지에만 링크를 더 단다(검색 답은 첫 자리 하나)
    const m = (f.more || []).map(x => ({ p: x.page, a: at(x.page, x.section) }));
    const extra = m.length ? { m } : {};
    if (!f.page) return Object.assign({ q: f.q, h, t: f.a, p: 'faq', a: 'f' + (i + 1) }, extra);
    return Object.assign({ q: f.q, h, t: f.a, p: f.page, a: at(f.page, f.section) }, extra);
  });
  files[HELP + '/index.html'] = withHeader(read(HELP + '/index.html'), 'help');
  files[FAQ_PAGE] = faqPage(faq, pages, chunks);
  pages.push({ s: 'faq', t: '자주 묻는 질문', g: '' });
  files[APP_COPY] = appCopy(read(HELP + '/search.js'));
  files[OUT] = JSON.stringify({ v: 1, pages, chunks, faq, words }) + '\n';
  return files;
}

module.exports = { build, withIds, withHeader, chunksOf, appCopy, APP_COPY, OUT, FAQ_PAGE, FAQ_TAGS };

if (require.main === module){
  const root = path.resolve(__dirname, '..');
  const files = build(root);
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const [rel, content] of Object.entries(files)){
    const p = path.join(root, rel);
    const cur = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
    if (cur === content) continue;
    stale++;
    if (check){ console.log(`✗ ${rel} — 최신이 아니다 (npm run help:build)`); continue; }
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
    console.log(`  써 넣음: ${rel} (${Buffer.byteLength(content)} 바이트)`);
  }
  if (check){ console.log(stale ? `✗ ${stale}개가 낡았다` : '✓ 도움말 검색표 최신'); process.exit(stale ? 1 : 0); }
  if (!stale) console.log('  바뀐 것 없음');
}
