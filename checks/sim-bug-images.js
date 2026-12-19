/* ═══ 📎 sim-bug-images.js — 버그제보 답글 사진(support/bug-images.js · 규칙은 support/bug-board.js) ═══
   [왜] 사진은 글쓴이 · 운영자만 보고, 올린 파일은 Storage 규칙(bug_ · JPG · 2MB)을 지나야 한다. 줄이기 · 고르기 · 올리기 · 그리기를 실제로 불러 판정한다.
   ・1절: 규칙 — fitSize(긴 변 맞춤 · 키우지 않음 · 틀린 값) · checkPick(서버가 준 장 수 · 종류 · 0 바이트 · 5MB 경계) · 파일 상한이 Storage 규칙과 같다
   ・2절: 줄이기 순수 함수 — dataUrlBytes · pickQuality(화질을 차례로 낮춤 · 다 넘으면 null)
   ・3절: 고르기 칸(가짜 DOM) — 줄여서 미리 보기 · 못 고르는 파일은 까닭 · 서버 장 수 상한 · 빼기 · 줄이는 중 · 올리기 차례 · 올리는 동안 잠금 · 실패 뒤 다시 누르면 남은 것만
   ・4절: 작은 그림 · 크게 보기 — 안전한 주소만(javascript: · http: 는 빠짐) · 같은 번호 · ◀ ▶ 끝 · Esc
   ・5절: 화면 연결 — html 칸 · 싣는 차례 · app.js 연결 · Esc 양보 목록
   ・6절: mutation test
   [실행] 러너 스테이징(평면)에서. */
'use strict';
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0, quiet = false, qfail = 0;
const say = (s) => { if(!quiet) console.log(s); };
const chk = (ok, msg) => { if(quiet){ if(!ok) qfail++; return; } ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const pick = (names) => names.map(read).find(Boolean);
const at = (f, dir) => [f, 'parts/' + dir + '/' + f, 'app/parts/' + dir + '/' + f, 'apps/desktop/app/parts/' + dir + '/' + f];
const SRC0 = {
  IMG: pick(at('bug-images.js', 'support')),
  BB: pick(at('bug-board.js', 'support')),
  UI: pick(at('bug-board-ui.js', 'support')),
  SH: pick(at('safe-html.js', 'shared')),
  WS: pick(at('win-stack.js', 'shared')),
  APP: pick(['app.js', 'parts/app.js', 'app/parts/app.js', 'apps/desktop/app/parts/app.js']),
  HTML: pick(['desk-companion-prototype.html', 'app/desk-companion-prototype.html', 'apps/desktop/app/desk-companion-prototype.html']),
  RULES: pick(['storage.rules', 'firebase/storage.rules']),
};
for(const k of Object.keys(SRC0)) if(!SRC0[k]){ console.log('  ? 원본 못 찾음 — ' + k); process.exit(2); }
const loadMod = (src) => { const mod = { exports: {} }; new Function('module', 'window', src)(mod, undefined); return mod.exports; };
const SH = loadMod(SRC0.SH);
const flush = async (n = 8) => { for(let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };

/* 가짜 DOM — 고르기 칸 · 크게 보기가 쓰는 만큼 */
function mkEl(tag){
  const cls = new Set(), L = {};
  const e = { tag, children: [], dataset: {}, style: {}, disabled: false, value: '', files: null, alt: '', title: '', type: '', className: '', offsetParent: {},
    attrs: {}, _src: '',
    get src(){ return this._src; }, set src(v){ this._src = String(v); },
    removeAttribute(k){ if(k === 'src') this._src = ''; },
    get textContent(){ return this._text || ''; }, set textContent(v){ this._text = String(v); this.children = []; },
    classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) },
    addEventListener(t, fn){ (L[t] || (L[t] = [])).push(fn); }, fire(t, ev){ (L[t] || []).forEach(f => f(ev || { preventDefault(){} })); },
    appendChild(c){ this.children.push(c); return c; }, append(...cs){ cs.forEach(c => this.children.push(c)); },
    click(){ this.clicked = (this.clicked || 0) + 1; this.fire('click', { preventDefault(){}, target: this }); }, focus(){},
    _L: L };
  return e;
}
function mkWorld(){
  const ids = {}; const byId = (id) => ids[id] || (ids[id] = mkEl('div'));
  ['bbImgView', 'bbImgBig', 'bbImgPrev', 'bbImgNext', 'bbImgX', 'bbImgNo'].forEach(byId);
  const keys = [];
  const document = { getElementById: (id) => ids[id] || null, createElement: (t) => mkEl(t), addEventListener: (t, fn, cap) => { if(t === 'keydown') keys.push({ fn, cap }); } };
  return { ids, document, keys };
}
function boot(S, opts){
  const o = opts || {};
  const w = mkWorld();
  const ctx = { document: w.document, console, Array, Object, Promise, Math, Number, String, Error, RegExp, JSON };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(S.IMG, ctx, { filename: 'bug-images.js' });
  const lib = loadMod(S.BB);
  const warns = [];
  const shrinks = [];
  const shrink = o.shrink || (async (f) => { shrinks.push(f.name); if(f.bad) throw new Error('못 읽음'); return 'data:image/jpeg;base64,' + Buffer.from('jpg-' + f.name).toString('base64'); });
  const mod = ctx.TwBugImages.createBugImages({ lib, safeHtml: SH, shrink, warn: (...a) => warns.push(a) });
  return { w, mod, lib, warns, shrinks, T: ctx.TwBugImages };
}
/* 고르기 칸 root — innerHTML 을 받으면 그 안 칸 셋을 만든다 */
function mkRoot(){
  const root = mkEl('div');
  const parts = {};
  Object.defineProperty(root, 'innerHTML', { set(v){ root._html = v; parts.grid = mkEl('div'); parts.input = mkEl('input'); parts.n = mkEl('b'); }, get(){ return root._html; } });
  root.querySelector = (s) => s === '.bb-att-grid' ? parts.grid : s === '.bb-att-file' ? parts.input : s === '.bb-att-n' ? parts.n : null;
  return { root, parts };
}
const file = (name, type, size, bad) => ({ name, type, size, bad: !!bad });
const MB = 1024 * 1024;

async function judge(S){
  const lib = loadMod(S.BB);
  const T = loadMod(S.IMG);

  say('── 1. 규칙(bug-board.js)');
  {
    const f = lib.fitSize;
    chk(JSON.stringify(f(4000, 3000, 1600)) === '{"w":1600,"h":1200}' && JSON.stringify(f(3000, 4000, 1600)) === '{"w":1200,"h":1600}' && JSON.stringify(f(1600, 900, 1600)) === '{"w":1600,"h":900}',
      'fitSize — 긴 변을 1600 에 맞춤(가로 · 세로) · 딱 1600 이면 그대로');
    chk(JSON.stringify(f(800, 600, 1600)) === '{"w":800,"h":600}' && JSON.stringify(f(10000, 1, 1600)) === '{"w":1600,"h":1}', '  작으면 키우지 않음 · 아주 가늘어도 1px 은 남음');
    chk([f(0, 10, 1600), f(10, -1, 1600), f(NaN, 10, 1600), f(Infinity, 10, 1600), f(10, 10, 0)].every(x => x === null), '  0 · 음수 · NaN · 무한 · side 0 → null');
    const c = lib.checkPick, X = lib.BUG_IMG_TEXT;
    chk(c(file('a', 'image/jpeg', 1), 0, 4) === null && c(file('a', 'image/png', 5 * MB), 3, 4) === null && c(file('a', 'image/webp', 10), 0, 1) === null,
      'checkPick — JPG · PNG · WEBP · 5MB 딱 · 서버 장 수 4 에서 넷째는 통과 · 1 에서 첫째 통과');
    chk(c(file('a', 'image/jpeg', 5 * MB + 1), 0, 4) === X.big && c(file('a', 'image/gif', 10), 0, 4) === X.format && c(file('a', 'image/svg+xml', 10), 0, 4) === X.format &&
      c(file('a', 'image/jpeg', 0), 0, 4) === X.unreadable && c(file('a', 'image/jpeg', 10), 4, 4) === X.full(4) && c(file('a', 'image/jpeg', 10), 2, 2) === X.full(2) && c(null, 0, 4) === X.format,
      '  5MB 넘음 · GIF · SVG · 0 바이트 · 서버 장 수만큼 이미 있음(4 · 2) · 파일 없음 — 각각의 까닭');
    chk(c(file('a', 'image/jpeg', 10), 0, undefined) !== null && c(file('a', 'image/jpeg', 10), 0, null) !== null, '  장 수를 모르면 받지 않는다');
    const rule = /ownImageOk\(file, 'bug', 'jpg', (\d+) \* 1024 \* 1024\)/.exec(S.RULES);
    chk(!('BUG_IMG_MAX' in lib) && !!rule && Number(rule[1]) * MB === lib.BUG_IMG_OUT_MAX && lib.BUG_IMG_SIDE === 1600 && lib.BUG_IMG_SRC_MAX === 5 * MB,
      '상한 — 장 수는 앱에 없음(서버 값) · 줄인 파일 상한이 Storage 규칙(bug_ jpg ' + (rule ? rule[1] : '?') + 'MB)과 같다 · 1600px · 원본 5MB');
    chk(lib.BUG_IMG_QUALITY.length >= 2 && lib.BUG_IMG_QUALITY.every((q, i, a) => q > 0 && q <= 1 && (i === 0 || q < a[i - 1])), '  화질 차례는 0~1 · 점점 낮게');
  }

  say('── 2. 줄이기 순수 함수');
  {
    const u = (n) => 'data:image/jpeg;base64,' + Buffer.alloc(n, 1).toString('base64');
    chk([0, 1, 2, 3, 1000, 1001].every(n => T.dataUrlBytes(u(n)) === n) && T.dataUrlBytes('https://x') === -1 && T.dataUrlBytes('data:image/jpeg;base64,@@') === -1,
      'dataUrlBytes — 덧붙임(=) 이 몇 개든 실제 바이트 수 · 모양이 아니면 -1');
    const tried = [];
    const enc = (sizes) => (q) => { tried.push(q); return u(sizes[q]); };
    const r1 = T.pickQuality(enc({ 0.85: 100, 0.7: 50 }), [0.85, 0.7], 100);
    chk(r1 === u(100) && tried.join() === '0.85', 'pickQuality — 첫 화질이 상한 안(같음 포함)이면 그것 하나만');
    tried.length = 0;
    const r2 = T.pickQuality(enc({ 0.85: 300, 0.7: 200, 0.55: 90 }), [0.85, 0.7, 0.55], 100);
    chk(r2 === u(90) && tried.join() === '0.85,0.7,0.55', '  넘으면 차례로 낮춘다');
    chk(T.pickQuality(enc({ 0.85: 300, 0.7: 200 }), [0.85, 0.7], 100) === null && T.pickQuality(() => 'data:,', [0.85], 100) === null, '  다 넘거나 · 빈 결과면 null(던지는 건 부르는 쪽)');
  }

  say('── 3. 고르기 칸');
  {
    const b = boot(S);
    const { root, parts } = mkRoot(); const err = mkEl('div');
    const p = b.mod.picker(root, err, 4);
    const addBtn = () => parts.grid.children.find(c => c.className === 'bb-att-add');
    chk(parts.n.textContent === '0 / 4' && !!addBtn() && /bb-att-file/.test(root._html) && /accept="image\/jpeg,image\/png,image\/webp"/.test(root._html),
      '처음 — 0 / 4 · ＋ 칸 · 받는 종류(JPG · PNG · WEBP)');
    addBtn().click();
    chk(parts.input.clicked === 1, '  ＋ 를 누르면 파일 고르기');
    parts.input.files = [file('a', 'image/png', 100), file('g', 'image/gif', 10), file('b', 'image/jpeg', 200)];
    parts.input.fire('change');
    chk(parts.input.value === '' && p.busy() === true, '  고르면 입력칸을 비우고(같은 파일을 다시 고를 수 있게) 줄이는 중');
    await flush();
    const imgs = parts.grid.children.filter(c => c.className === 'bb-att-cell');
    chk(p.count() === 2 && p.busy() === false && b.shrinks.join() === 'a,b' && imgs.length === 2 && imgs[0].children[0].src.startsWith('data:image/jpeg;base64,') &&
      err.textContent === b.lib.BUG_IMG_TEXT.format && parts.n.textContent === '2 / 4',
      '  두 장은 줄여서 미리 보기 · GIF 는 까닭을 적고 건너뜀 · 2 / 4');
    imgs[0].children[1].click();
    chk(p.count() === 1 && parts.n.textContent === '1 / 4', '  × 로 빼기');
    root.fire('drop', { preventDefault(){}, dataTransfer: { files: [file('c', 'image/webp', 10), file('d', 'image/jpeg', 10), file('e', 'image/jpeg', 10), file('f', 'image/jpeg', 10)] } });
    await flush();
    chk(p.count() === 4 && err.textContent === b.lib.BUG_IMG_TEXT.full(4) && !addBtn(), '  끌어다 놓기 — 넷째까지 받고 다섯째는 «4장까지» · ＋ 칸이 사라짐');
    {
      const b3 = boot(S), r3 = mkRoot(), e3 = mkEl('div');
      const p3 = b3.mod.picker(r3.root, e3, 3);
      chk(/3장까지/.test(r3.root._html), '  서버 장 수 3 — 안내도 «3장까지»');
      r3.parts.input.files = [file('a', 'image/jpeg', 10), file('b', 'image/jpeg', 10)];
      r3.parts.input.fire('change'); await flush();
      let release; const hold = new Promise(r => { release = r; });
      const got = [];
      const up = p3.upload(async (d) => { got.push(d); await hold; return 'https://img.example/' + got.length; }, () => {});
      await flush();
      const cells = r3.parts.grid.children.filter(c => c.className === 'bb-att-cell');
      cells[1].children[1].click();
      r3.root.fire('drop', { preventDefault(){}, dataTransfer: { files: [file('z', 'image/jpeg', 10)] } });
      await flush();
      chk(p3.count() === 2 && cells[1].children[1].disabled === true && !r3.parts.grid.children.some(c => c.className === 'bb-att-add') && b3.shrinks.length === 2,
        '  올리는 동안 잠금 — × · 끌어 놓기 · ＋ 가 안 먹는다(빼려던 사진이 실리거나 새 사진이 빠지지 않게)');
      release(); const urls3 = await up; await flush();
      const cell0 = r3.parts.grid.children.find(c => c.className === 'bb-att-cell');
      chk(urls3.length === 2 && !!cell0 && cell0.children[1].disabled === false, '  다 올리면 잠금을 푼다');
    }
    const sent = [];
    let failAt = 3;
    const send = async (d) => { sent.push(d); if(sent.length === failAt) throw new Error('끊김'); return 'https://img.example/' + sent.length; };
    const steps = [];
    let e1 = null; try{ await p.upload(send, (i, n) => steps.push(i + '/' + n)); }catch(e){ e1 = e; }
    chk(!!e1 && sent.length === 3 && steps.join() === '1/4,2/4,3/4', '올리기 — 차례로 · 셋째에서 실패하면 멈추고 던진다');
    failAt = -1; steps.length = 0;
    const urls = await p.upload(send, (i, n) => steps.push(i + '/' + n));
    chk(sent.length === 5 && steps.join() === '3/4,4/4' && urls.length === 4 && urls.every(Boolean) && urls[0] === 'https://img.example/1',
      '  다시 누르면 남은 것만(올린 두 장은 또 안 올림) · 주소 넷을 차례대로');
    const b2 = boot(S);
    const r2 = mkRoot(), e2 = mkEl('div');
    const p2 = b2.mod.picker(r2.root, e2, 4);
    r2.parts.input.files = [file('x', 'image/jpeg', 10, true)];
    r2.parts.input.fire('change'); await flush();
    chk(p2.count() === 0 && e2.textContent === b2.lib.BUG_IMG_TEXT.unreadable && b2.warns.length === 1, '  못 읽는 사진 — 까닭 · 기록(warn) · 안 붙임');
  }

  say('── 4. 작은 그림 · 크게 보기');
  {
    const b = boot(S);
    const urls = ['https://img.example/a.jpg', 'javascript:alert(1)', 'http://img.example/b.jpg', 'https://img.example/"c.jpg'];
    const h = b.mod.thumbsHtml('c"1', urls);
    const srcs = (h.match(/src="[^"]*"/g) || []);
    chk(srcs.length === 2 && !/javascript:/.test(h) && !/http:\/\//.test(h) && /data-cid="c&quot;1"/.test(h) && !/"c\.jpg/.test(h) && /data-i="0"/.test(h) && /data-i="1"/.test(h) && (h.match(/<img src="https:\/\/[^"<>]*" alt="첨부 사진 \d" loading="lazy">/g) || []).length === 2,
      '작은 그림 — https 만 · javascript: · http: 는 빠짐 · 따옴표는 씻음 · 번호는 남은 것 차례');
    chk(b.mod.thumbsHtml('c', []) === '' && b.mod.thumbsHtml('c', undefined) === '' && b.mod.thumbsHtml('c', ['javascript:x']) === '', '  그릴 것이 없으면 빈 글');
    const I = b.w.ids;
    b.mod.openViewer(urls, 1);
    chk(I.bbImgView.classList.contains('on') && I.bbImgBig.src === 'https://img.example/%22c.jpg' && I.bbImgNo.textContent === '2 / 2' && I.bbImgNext.disabled === true && I.bbImgPrev.disabled === false,
      '크게 보기 — 작은 그림과 같은 번호(1 = 둘째 안전한 주소) · 끝이면 ▶ 꺼짐');
    I.bbImgPrev.click();
    chk(I.bbImgBig.src === 'https://img.example/a.jpg' && I.bbImgNo.textContent === '1 / 2' && I.bbImgPrev.disabled === true, '  ◀ 로 앞 사진 · 처음이면 ◀ 꺼짐');
    I.bbImgPrev.click();
    chk(I.bbImgNo.textContent === '1 / 2', '  처음에서 ◀ 를 더 눌러도 그대로');
    const key = (k) => { const ev = { key: k, defaultPrevented: false, preventDefault(){ this.defaultPrevented = true; } }; b.w.keys.forEach(x => x.fn(ev)); return ev; };
    const kr = key('ArrowRight');
    chk(kr.defaultPrevented && I.bbImgNo.textContent === '2 / 2' && b.w.keys.every(x => x.cap === true), '  → 키로 넘김 · 키는 캡처로 받는다(마이홈 Esc 보다 먼저)');
    const ke = key('Escape');
    chk(ke.defaultPrevented && !I.bbImgView.classList.contains('on') && I.bbImgBig.src === '', '  Esc — 닫고 그림을 비운다');
    const ke2 = key('Escape');
    chk(!ke2.defaultPrevented, '  닫힌 뒤 Esc 는 건드리지 않는다(마이홈 닫기로)');
    b.mod.openViewer(['javascript:x'], 0);
    chk(!I.bbImgView.classList.contains('on'), '  안전한 주소가 없으면 열지 않는다');
    b.mod.openViewer(urls, 99);
    chk(I.bbImgNo.textContent === '2 / 2', '  번호가 넘치면 끝으로');
    I.bbImgView.fire('click', { target: I.bbImgView });
    chk(!I.bbImgView.classList.contains('on'), '  바깥(어두운 곳)을 누르면 닫는다');
  }

  say('── 5. 화면 연결');
  {
    const H = S.HTML;
    const idx = (f) => H.indexOf('<script src="parts/support/' + f + '"');
    chk(idx('bug-board.js') > 0 && idx('bug-images.js') > idx('bug-board.js') && idx('bug-board-ui.js') > idx('bug-images.js') && H.indexOf('<script src="parts/app.js"') > idx('bug-images.js'),
      'html — bug-board.js → bug-images.js → bug-board-ui.js → app.js 차례');
    chk(['bbImgView', 'bbImgBig', 'bbImgPrev', 'bbImgNext', 'bbImgX', 'bbImgNo'].every(id => H.includes('id="' + id + '"')) && /id="bbImgView" class="bb-sim bb-iv"/.test(H),
      'html — 크게 보기 칸 여섯 · .bb-sim 칸(ESC 양보 목록에 든다)');
    const board = H.indexOf('id="bbBoard"'), view = H.indexOf('id="bbImgView"'), page = H.indexOf('id="mhPageBugreport"');
    chk(page > 0 && board > page && view > board && /#mhPageBugreport\.on \.bb-sim\.on/.test(S.WS), '  게시판 안에 있다 — win-stack ESC_YIELD_SEL(#mhPageBugreport.on .bb-sim.on)이 양보한다');
    chk(/bugImages: TwBugImages\.createBugImages\(\{ lib: TwBugBoard, safeHtml: TwSafeHtml, shrink: TwBugImages\.shrink, warn: /.test(S.APP) && /serverFeatures: TwServerFeatures/.test(S.APP),
      'app.js — 진짜 씻기(TwSafeHtml) · 진짜 줄이기를 넘기고 · 게시판에 기능 표를 넘긴다');
  }
}

async function runAll(){
  const S = Object.assign({}, SRC0);
  await judge(S);
  say('── 6. mutation test — 하나라도 못 잡으면 빨강');
  const breaks = [
    ['IMG', '작은 그림이 주소를 안 거름', S.IMG.replace(".map((u) => safeHtml.safeUrl(u, 'image')).filter(Boolean)", '.filter(Boolean)'), 'javascript: 가 그려짐'],
    ['IMG', '실패 뒤 다시 올림', S.IMG.replace('if(items[i].url) continue;', ''), '같은 사진을 또 올림'],
    ['IMG', '상한을 안 봄', S.IMG.replace('const why = lib.checkPick(f, items.length + working, max);', 'const why = null;'), '다섯째 · GIF 도 붙음'],
    ['IMG', '화질을 안 낮춤', S.IMG.replace('if(n > 0 && n <= max) return u;', 'return u;'), '2MB 를 넘는 파일'],
    ['IMG', '올리는 동안 × 를 안 막음', S.IMG.replace("x.addEventListener('click', () => { if(sending) return; ", "x.addEventListener('click', () => { "), '뺀 사진이 실림'],
    ['IMG', '올리는 동안 끌어 놓기를 안 막음', S.IMG.replace('    async function add(files){\n      if(sending) return;\n', '    async function add(files){\n'), '새 사진이 빠짐'],
    ['IMG', 'Esc 를 버블로 받음', S.IMG.replace("      else if(e.key === 'ArrowRight'){ e.preventDefault(); step(1); }\n    }, true);", "      else if(e.key === 'ArrowRight'){ e.preventDefault(); step(1); }\n    }, false);"), '마이홈이 먼저 닫힘'],
    ['IMG', '닫을 때 그림을 안 비움', S.IMG.replace("    $('bbImgBig').removeAttribute('src');\n", ''), '닫힌 칸에 사진이 남음'],
    ['BB', '원본 상한 경계가 틀림', S.BB.replace('if(file.size > BUG_IMG_SRC_MAX) return BUG_IMG_TEXT.big;', 'if(file.size >= BUG_IMG_SRC_MAX) return BUG_IMG_TEXT.big;'), '5MB 딱을 막음'],
    ['BB', '작은 그림을 키움', S.BB.replace('const k = Math.min(1, side / Math.max(w, h));', 'const k = side / Math.max(w, h);'), '흐린 큰 파일'],
    ['BB', '줄인 상한이 규칙과 다름', S.BB.replace('const BUG_IMG_OUT_MAX = 2 * 1024 * 1024;', 'const BUG_IMG_OUT_MAX = 3 * 1024 * 1024;'), 'Storage 가 거절'],
  ];
  for(const [k, name, src, what] of breaks){
    if(src === S[k]){ chk(false, name + ' — 바꿀 글을 못 찾음'); continue; }
    quiet = true; qfail = 0;
    try{ await judge(Object.assign({}, S, { [k]: src })); }catch(_){ qfail++; }
    quiet = false;
    chk(qfail > 0, name + ' → 빨강(' + what + ')');
  }
  say('\n통과 ' + pass + ' · 실패 ' + fail);
  if(!fail) say('전부 통과');
  process.exit(fail ? 1 : 0);
}
runAll();
