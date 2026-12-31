/* sim-bug-status-board.js — 📋 버그 현황판 창(support/bug-status-board.js)
   실행:  node checks/run.js sim-bug-status-board
   ★ 왜 — 모든 사용자가 보는 창이다. 모양이 틀린 답을 빈 현황판으로 넘기면 «올라온 것 없음» 으로 보이고, 관리자가 적은 글자가 HTML 로 읽히면 안 된다.
   ・1절 itemsOf — 모양 · 차례 · 틀린 답은 던짐   ・2절 창을 가짜 DOM 으로 굴린다   ・3절 연결(html · app.js)   ・4절 mutation test
   ([제보하기] 에서 이어지는 흐름은 sim-bug-board.js §4) */
'use strict';
const fs = require('fs'), vm = require('vm');
let fail = 0, pass = 0;
const chk = (ok, msg) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'parts/support/' + f, 'parts/shared/' + f, 'app/' + f, 'app/parts/' + f, 'app/parts/support/' + f, 'app/parts/shared/' + f]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const SRC = read('bug-status-board.js'), BB = read('bug-board.js'), SHS = read('safe-html.js'), HTML = read('desk-companion-prototype.html'), APP = read('app.js');
if (!SRC || !BB || !SHS || !HTML || !APP) { console.log('  ? 원본 못 찾음 — bug-status-board.js · bug-board.js · safe-html.js · HTML · app.js'); process.exit(2); }
const loadMod = (s) => { const m = { exports: {} }; new Function('module', 'window', s)(m, undefined); return m.exports; };
const lib = loadMod(BB), SH = loadMod(SHS);

const it = (id, signal, postedAt, o) => Object.assign({ id, title: '제목' + id, body: '내용' + id, signal, postedAt }, o || {});
const throws = (f) => { try { f(); return null; } catch (e) { return e.code; } };
function items(src) {
  const { itemsOf } = loadMod(src), S = lib.BUG_SIGNALS;
  const got = itemsOf({ items: [it('a', 'WAITING', '2026-12-31T00:00:00Z'), it('b', 'WORKING', '2026-12-28T00:00:00Z'), it('c', 'DONE', '2026-12-01T00:00:00Z'), it('d', 'WORKING', '2026-12-30T00:00:00Z')] }, S);
  const bad = [null, {}, { items: {} }, { items: [null] }, { items: [it('', 'DONE', '2026-12-01T00:00:00Z')] }, { items: [it('a', 'BLUE', '2026-12-01T00:00:00Z')] }, { items: [it('a', 'DONE', '언제')] },
    { items: [it('a', 'DONE', '2026-12-01T00:00:00Z', { title: '' })] }, { items: [it('a', 'DONE', '2026-12-01T00:00:00Z', { body: undefined })] }];
  return { order: got.map((x) => x.id).join('') === 'cdba' && got[0].signal === 'done' && got[0].at === Date.parse('2026-12-01T00:00:00Z'),
    empty: itemsOf({ items: [] }, S).length === 0, bad: bad.every((d) => throws(() => itemsOf(d, S)) === 'SHAPE') };
}

function mkEl(id) {
  const cls = new Set(), attrs = {};
  return { id, textContent: '', innerHTML: '', hidden: false, offsetParent: {}, focused: 0, _L: {},
    classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) },
    addEventListener(t, f) { this._L[t] = f; }, focus() { this.focused++; }, setAttribute(k, v) { attrs[k] = v; }, getAttribute: (k) => (k in attrs ? attrs[k] : null) };
}
async function ui(src) {
  const els = {}, el = (id) => els[id] || (els[id] = mkEl(id)), r = {};
  const ctx = { document: { getElementById: el }, Date, String, Object, Error, Array, isFinite, Promise };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
  let answer = { items: [it('1', 'DONE', '2026-12-29T03:00:00Z'), it('2', 'WAITING', '2026-12-31T03:00:00Z', { title: '<img src=x onerror=1>', body: '<b>굵게</b>' })] };
  const m = ctx.TwBugStatusBoard.createBugStatusBoard({ api: { board: async () => answer }, lib, safeHtml: SH });
  const list = await m.load();
  let went = 0;
  m.show(list, () => { went++; r.closedFirst = !m.isOpen(); });
  const h = el('bbStatusRows').innerHTML;
  r.shown = m.isOpen() && el('bbStatusHead').textContent === '📋 버그 현황판 2' && el('bbStatusClose').focused === 1;
  r.row = h.includes('bb-sb-dot done') && h.includes('>작업 완료<') && h.includes('>대기 중<') && h.includes('12.29') && h.split(' hidden>').length === 3;
  r.legend = el('bbStatusLegend').innerHTML.split('bb-sb-dot').length === 4 && el('bbStatusLegend').innerHTML.includes('작업 완료 · 다음 업데이트 때 반영돼요');
  r.safe = !/<img|<b>굵게/.test(h) && h.includes('&lt;img') && h.includes('&lt;b&gt;굵게');
  const head = mkEl('h'); head.setAttribute('aria-expanded', 'false'); head.nextElementSibling = { hidden: true };
  const click = () => els.bbStatusRows._L.click({ target: { closest: (s) => (s === '.bb-sb-h' ? head : null) } });
  click(); const opened = head.nextElementSibling.hidden === false && head.getAttribute('aria-expanded') === 'true';
  click(); r.toggle = opened && head.nextElementSibling.hidden === true && head.getAttribute('aria-expanded') === 'false';
  el('bbStatus').offsetParent = null; r.hiddenTab = !m.isOpen(); el('bbStatus').offsetParent = {};
  el('bbStatusClose')._L.click(); r.close = !m.isOpen() && went === 0;
  m.show(list, () => { went++; r.closedFirst = !m.isOpen(); }); el('bbStatusX')._L.click(); r.x = !m.isOpen() && went === 0;
  m.show(list, () => { went++; r.closedFirst = !m.isOpen(); }); el('bbStatusGo')._L.click(); r.go = went === 1 && r.closedFirst;
  answer = {}; r.badLoad = await m.load().then(() => false, (e) => e.code === 'SHAPE');
  return r;
}

(async () => {
  console.log('── 1. itemsOf');
  const a = items(SRC);
  chk(a.order, '차례 — 작업 완료 → 작업 중 → 대기 중 · 같은 신호는 최근 것부터 · 시각은 ms');
  chk(a.empty, '올라간 것이 없으면 빈 목록');
  chk(a.bad, '모양이 틀리면 SHAPE 로 던진다(items 없음 · 빈 id · 모르는 신호 · 틀린 시각 · 빈 제목 · 없는 내용)');
  console.log('── 2. 창');
  const u = await ui(SRC);
  chk(u.shown, '열면 제목에 수 · 첫 초점은 [닫기]');
  chk(u.row, '줄 — 신호 공 · 이름 · 올린 날(MM.DD) · 내용은 접힌 채');
  chk(u.legend, '색 설명 셋');
  chk(u.safe, '관리자가 적은 제목 · 내용은 글자 그대로');
  chk(u.toggle, '제목을 누르면 펼치고 다시 누르면 접는다');
  chk(u.hiddenTab, '다른 탭으로 옮겨 안 보이면 열림이 아니다(Esc 를 가로채지 않게)');
  chk(u.close && u.x, '[닫기] · × — 글쓰기로 가지 않는다');
  chk(u.go, '[여기 없어요. 제보하기] — 창을 닫고 글쓰기로 한 번');
  chk(u.badLoad, '틀린 답은 load 가 던진다');
  console.log('── 3. 연결');
  const idx = (f) => HTML.indexOf('<script src="parts/' + f + '"></script>');
  chk(idx('support/bug-board.js') > 0 && idx('support/bug-board.js') < idx('support/bug-status-board.js') && idx('support/bug-status-board.js') < idx('support/bug-board-ui.js'), 'html — bug-board → bug-status-board → bug-board-ui 차례');
  chk(['bbStatus', 'bbStatusHead', 'bbStatusLegend', 'bbStatusRows', 'bbStatusX', 'bbStatusGo', 'bbStatusClose'].every((id) => HTML.split('id="' + id + '"').length === 2) && /id="bbStatus" class="bb-sim"/.test(HTML), '창 칸이 하나씩 · .bb-sim(ESC 스택이 양보)');
  chk(/statusBoard: TwBugStatusBoard\.createBugStatusBoard\(\{ api: TwServerFeatures\.noServer\('bugStatusBoard'\), lib: TwBugBoard, safeHtml: TwSafeHtml \}\)/.test(APP), 'app.js 가 게시판에 넘긴다(서버가 받기 전엔 빈 자리)');
  console.log('── 4. mutation test');
  const mut = async (name, from, to, bad) => { const s = SRC.replace(from, to); chk(s !== SRC && await bad(s).catch(() => true), name); };
  await mut('차례를 안 세움 → 빨강', 'order.indexOf(b.signal) - order.indexOf(a.signal) || ', '', async (s) => !items(s).order);
  await mut('틀린 답을 빈 목록으로 → 빨강', "throw shapeError('items 없음')", 'return []', async (s) => !items(s).bad);
  await mut('제목을 그대로 넣음 → 빨강', 'safeHtml.text(it.title)', 'it.title', async (s) => !(await ui(s)).safe);
  await mut('내용을 그대로 넣음 → 빨강', 'safeHtml.text(it.body)', 'it.body', async (s) => !(await ui(s)).safe);
  await mut('[닫기] 가 글쓰기로 → 빨강', "$('bbStatusClose').addEventListener('click', hide)", "$('bbStatusClose').addEventListener('click', () => onWrite())", async (s) => !(await ui(s)).close);
  await mut('안 보여도 열림 → 빨강', " && $('bbStatus').offsetParent !== null", '', async (s) => !(await ui(s)).hiddenTab);
  console.log((fail ? '✗ ' : '✓ ') + '통과 ' + pass + ' · 실패 ' + fail);
  process.exit(fail ? 1 : 0);
})();
