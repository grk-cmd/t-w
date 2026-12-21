/* sim-myhome-load-fail.js — 🏠 내 마이홈을 못 받았을 때 빈 홈 · «적어보세요» · 고치기 단추를 그리지 않는가 (myhome-state.js loadViewOf · myhome-page.js renderLoadState · paintEditLock)
   실행:  node sim-myhome-load-fail.js   (러너 스테이징 또는 저장소 루트에서)
   ★ 왜 이 검사가 있는가 — 2026-12-22 api 장애 때 마이홈 창이 «마이홈을 못 불러왔어요 [다시 시도]» 한 줄 아래에
     빈 자기소개(0/120 · «자기소개를 적어보세요») · 빈 게시글 · 툴바 · [+ 스티커] · [마이홈 수정] · [환경 설정] 을 그대로 그렸다.
     사용자는 «내 마이홈이 지워졌다» 로 읽었다. 받기 전 store.page() 는 빈 페이지라, 화면이 그 빈 값을 «내 값» 처럼 그린 것이다.
   ・1절: loadViewOf 표 — 받은 값 없음(받는 중 · 실패) · 받은 뒤 다시 받기 실패 · 받음 · 남의 집 · 미리보기
   ・2절: 진짜 myhome-page.js + myhome-state.js 를 가짜 DOM · 가짜 store 위에서 그린다
     받은 값 없음 → 본문 숨김(mh-blank) · 안내 «불러오는 중» / «못 불러왔어요 [다시 시도]» · 고치기 단추 전부 숨김 · 글 칸 잠금
     받은 뒤 실패 → 값은 보이고 위 띠 + [다시 시도] · 고치기 단추 숨김 / 받음 → 안내 없음 · 단추 보임 · 글 칸 열림 / [다시 시도] → 받기 한 번
   ・3절: 화면 규칙 — «적어보세요» 는 글 칸이 열려 있을 때만(CSS) · 고치기 진입로(사진 · 스티커 · 제목 · BGM · 마이홈 수정)가 상태 주인 canEdit 을 본다
   ・4절: 스티커 — 진짜 myhome-sticker-layout.js(_mhCanEditStickers) + myhome-sticker-render.js 로 그린다. 받은 뒤 실패 · 미리보기 · 남의 집이면 우클릭 편집 · × · ✨ · 핸들을 만들지 않는다
   ・5절: mutation test */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'apps/desktop/app/parts/' + f, 'app/' + f, 'apps/desktop/app/' + f, path.basename(f)]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const STATE = read('myhome/myhome-state.js'), PAGE = read('myhome/myhome-page.js'), EDIT = read('myhome/myhome-edit.js'), HTML = read('desk-companion-prototype.html');
const LAYOUT = read('myhome/myhome-sticker-layout.js'), RENDER = read('myhome/myhome-sticker-render.js');
if (!STATE || !PAGE || !EDIT || !HTML || !LAYOUT || !RENDER) { say('  ? 원본 못 찾음 — myhome-state.js · myhome-page.js · myhome-edit.js · myhome-sticker-layout.js · myhome-sticker-render.js · desk-companion-prototype.html'); process.exit(2); }

/* ── 가짜 DOM — 이 검사가 보는 id · class 만 ── */
function el(id, tag) {
  const e = {
    id: id || '', tagName: tag || 'div', style: {}, attrs: {}, children: [], parentNode: null, textContent: '', innerHTML: '', title: '', listeners: {},
    _cls: new Set(),
    classList: { toggle(c, on) { const v = on === undefined ? !e._cls.has(c) : !!on; v ? e._cls.add(c) : e._cls.delete(c); return v; }, contains: (c) => e._cls.has(c), add: (c) => e._cls.add(c), remove: (c) => e._cls.delete(c) },
    setAttribute(k, v) { e.attrs[k] = String(v); }, getAttribute: (k) => (k in e.attrs ? e.attrs[k] : null),
    appendChild(c) { c.parentNode = e; e.children.push(c); return c; },
    insertBefore(c, ref) { c.parentNode = e; const i = e.children.indexOf(ref); i < 0 ? e.children.push(c) : e.children.splice(i, 0, c); return c; },
    addEventListener(t, f) { (e.listeners[t] = e.listeners[t] || []).push(f); },
    click() { (e.listeners.click || []).forEach((f) => f({})); },
    contains: () => false,
  };
  return e;
}
const IDS = ['mhPageHome', 'mhMyName', 'mhBioBox', 'mhPostBox', 'mhPostTitle', 'mhAvatarImg', 'mhAvatarPlaceholder', 'mhAvatarBig', 'mhStickerAddBtn', 'mhBgmSet', 'mhPostTitleEditBtn', 'mhEditHomeBtn', 'advEnvBtn', 'mhPreviewBtn'];
const EDIT_BTNS = ['mhStickerAddBtn', 'mhBgmSet', 'mhPostTitleEditBtn', 'mhEditHomeBtn', 'advEnvBtn'];
function makeDoc() {
  const byId = {};
  IDS.forEach((id) => { byId[id] = el(id); });
  byId.mhBioBox.attrs.contenteditable = 'true'; byId.mhPostBox.attrs.contenteditable = 'true';   // HTML 처음 값
  const toolbars = [el('', 'div'), el('', 'div')];
  const doc = {
    activeElement: null,
    getElementById(id) {
      if (byId[id]) return byId[id];
      const walk = (n) => { for (const c of n.children) { if (c.id === id) return c; const r = walk(c); if (r) return r; } return null; };
      return walk(byId.mhPageHome);
    },
    createElement: (tag) => el('', tag),
    querySelectorAll(sel) {
      if (sel === '#myHomeWin [contenteditable]') return [byId.mhBioBox, byId.mhPostBox];
      if (sel === '.mh-rt-toolbar') return toolbars;
      return [];
    },
  };
  return { doc, byId, toolbars };
}

/* ── 가짜 store — 읽기 · 고칠 수 있나 · 받기 ── */
function fakeStore(o) {
  const st = Object.assign({ load: 'idle', version: undefined, owner: null, page: { bio: '', post: '', postTitle: '' }, pulls: 0 }, o);
  const LOAD = { IDLE: 'idle', LOADING: 'loading', READY: 'ready', FAILED: 'failed' };
  return {
    st,
    store: {
      LOAD,
      page: () => st.page, mine: () => ({ load: st.load, pageVersion: st.version }), viewing: () => st.owner, viewName: () => null,
      canEdit: () => st.load === LOAD.READY && !st.owner && !st.preview,
      pullMine: () => { st.pulls++; return Promise.resolve(false); },
    },
  };
}
function stateApi(src) { const win = {}; return { win, api: new Function('window', 'module', src + '\nreturn window.TwMyHomeState;')(win, undefined) }; }
function render(stateSrc, pageSrc, o) {
  const fsx = fakeStore(o);
  const { doc, byId, toolbars } = makeDoc();
  const { win, api } = stateApi(stateSrc);
  win._mhPreviewMode = !!o.preview;
  const mhStateMod = api.createMyHomeState({ _myHomeFriends: () => ({}), myhomeStore: fsx.store });
  const hooks = { HOOK: {}, call() {}, has: () => false };
  const safe = { safeUrl: () => '' };
  const pageApi = new Function('window', 'document', 'TwMyHomeHooks', 'TwSafeHtml', 'module', pageSrc + '\nreturn window.TwMyHomePage;')(win, doc, hooks, safe, undefined);
  const page = pageApi.createMyHomePage({
    getDisplayName: () => '나', mhStateMod, myHomeUiMod: {}, renderMyHomeStickers() {},
    richTextMod: { _mhSaveRT: () => '', _mhLoadRT: (v) => v, _mhUpdateRTCount() {} },
    myhomeStore: fsx.store, myHomeOpen: () => true,
  });
  page.renderMyHomePage();
  const bar = doc.getElementById('mhLoadFail');
  const msg = doc.getElementById('mhLoadFailMsg');
  const retry = doc.getElementById('mhLoadRetry');
  const shown = (e) => !!e && e.style.display !== 'none';
  return {
    st: fsx.st, page,
    blank: byId.mhPageHome.classList.contains('mh-blank'),
    bar: shown(bar), barText: msg ? msg.textContent : '', retry: shown(retry), clickRetry: () => retry && retry.click(),
    editHidden: EDIT_BTNS.every((id) => byId[id].style.display === 'none') && toolbars.every((t) => t.style.display === 'none') && byId.mhAvatarBig.style.pointerEvents === 'none',
    editShown: EDIT_BTNS.every((id) => byId[id].style.display !== 'none') && toolbars.every((t) => t.style.display !== 'none') && byId.mhAvatarBig.style.pointerEvents !== 'none',
    previewHidden: byId.mhPreviewBtn.style.display === 'none',
    textLocked: byId.mhBioBox.attrs.contenteditable === 'false' && byId.mhPostBox.attrs.contenteditable === 'false',
    textOpen: byId.mhBioBox.attrs.contenteditable === 'true' && byId.mhPostBox.attrs.contenteditable === 'true',
  };
}

function judgeView(stateSrc) {
  const r = []; const t = (ok, m) => r.push([!!ok, m]);
  let f; try { f = stateApi(stateSrc).api.loadViewOf; } catch (_) {}
  if (typeof f !== 'function') { t(false, 'loadViewOf 를 내놓는다'); return r; }
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  t(eq(f({ received: false, failed: false }), { blank: 'loading', failBar: false, editLocked: true, visiting: false }), '받은 값 없음 · 받는 중 → 본문 대신 «불러오는 중» · 고치기 잠금');
  t(eq(f({ received: false, failed: true }), { blank: 'failed', failBar: false, editLocked: true, visiting: false }), '받은 값 없음 · 실패 → 본문 대신 «못 불러왔어요» · 고치기 잠금');
  t(eq(f({ received: true, failed: true }), { blank: null, failBar: true, editLocked: true, visiting: false }), '받은 뒤 다시 받기 실패 → 지난번 값 + 띠 · 고치기 잠금');
  t(eq(f({ received: true, failed: false }), { blank: null, failBar: false, editLocked: false, visiting: false }), '받음 → 안내 없음 · 고치기 열림');
  t(eq(f({ viewing: 'F1', received: false, failed: true }), { blank: null, failBar: false, editLocked: true, visiting: true }), '남의 집 → 내 홈 받기 상태와 상관없이 그 집 값 · 고치기 잠금');
  t(eq(f({ preview: true, received: true, failed: false }), { blank: null, failBar: false, editLocked: true, visiting: true }), '👁 미리보기 → 고치기 잠금');
  return r;
}
function judgePage(stateSrc, pageSrc) {
  const r = []; const t = (ok, m) => r.push([!!ok, m]);
  let a;
  try { a = render(stateSrc, pageSrc, { load: 'failed' }); } catch (e) { t(false, '못 받음 그리기가 던지지 않는다 — ' + String(e && e.message || e).slice(0, 80)); return r; }
  t(a.blank && a.bar && /못 불러왔어요/.test(a.barText) && a.retry, '받은 값 없음 · 실패 → 본문 숨김 · «마이홈을 못 불러왔어요 [다시 시도]»');
  t(a.editHidden && a.previewHidden && a.textLocked, '받은 값 없음 · 실패 → 글 칸 잠금 · 툴바 · [+ 스티커] · BGM · 제목 [수정] · [마이홈 수정] · [환경 설정] · [👁 방문자 시점] · 사진 클릭 모두 숨김');
  a.clickRetry();
  t(a.st.pulls === 1, '[다시 시도] → 받기 한 번');
  const b = render(stateSrc, pageSrc, { load: 'loading' });
  t(b.blank && b.bar && /불러오는 중/.test(b.barText) && !b.retry && b.editHidden && b.textLocked, '받은 값 없음 · 받는 중 → 본문 대신 «불러오는 중»(다시 시도 없음) · 고치기 숨김');
  const i = render(stateSrc, pageSrc, { load: 'idle' });
  t(i.blank && i.editHidden && i.textLocked, '계정을 바꿔 비운 뒤(idle · 판 없음) → 빈 홈을 그리지 않는다');
  const c = render(stateSrc, pageSrc, { load: 'ready', version: 3, page: { bio: '안녕', post: '글', postTitle: '제목' } });
  t(!c.blank && !c.bar && c.editShown && !c.previewHidden && c.textOpen, '받음 → 안내 없음 · 고치기 단추 보임 · 글 칸 열림');
  const d = render(stateSrc, pageSrc, { load: 'failed', version: 3, page: { bio: '안녕', post: '글', postTitle: '제목' } });
  t(!d.blank && d.bar && d.retry && d.editHidden && d.textLocked, '받은 뒤 다시 받기 실패 → 지난번 값은 보이고 띠 + [다시 시도] · 고치기 숨김');
  const v = render(stateSrc, pageSrc, { load: 'failed', owner: 'F1', page: { bio: '친구' } });
  t(!v.blank && !v.bar && v.editHidden && v.textLocked, '남의 집 구경 → 내 홈 실패 안내 없음 · 고치기 숨김');
  return r;
}
const EDIT_GUARDS = [
  ['사진 클릭', /avatarBig\.addEventListener\('click', \(\)=>\{ if\(!myhomeStore\.canEdit\(\)\)/],
  ['[+ 스티커]', /stickerAddBtn\.addEventListener\('click', \(\)=>\{ if\(!myhomeStore\.canEdit\(\)\)/],
  ['게시글 제목 편집', /function _mhBeginPostTitleEdit\(\)\{\s*const titleSpan=[^\n]*\n\s*if\(!myhomeStore\.canEdit\(\)\)/],
  ['BGM 등록', /bgmSet\.addEventListener\('click', async \(\)=>\{\s*if\(!myhomeStore\.canEdit\(\)\)/],
  ['[마이홈 수정]', /e\.stopPropagation\(\);\s*if\(!myhomeStore\.canEdit\(\)\)\{ myhomeStore\.setFields\(\{\}\); return; \}[^\n]*\n\s*if\(isPremium\(\) \|\| isAdmin\(\)\)/],
];
function judgeRules(html, edit) {
  const r = []; const t = (ok, m) => r.push([!!ok, m]);
  const css = html.replace(/<!--[\s\S]*?-->/g, '');
  t(!/#mh(Bio|Post)Box:empty:before/.test(css) && /#mhBioBox\[contenteditable="true"\]:empty:before/.test(css) && /#mhPostBox\[contenteditable="true"\]:empty:before/.test(css), '«적어보세요» 안내는 글 칸이 열려 있을 때만(못 받음 · 남의 집엔 안 뜬다)');
  t(/#mhPageHome\.mh-blank #mhHomeLeft/.test(css), '받은 값이 없으면 본문(#mhHomeLeft · #mhHomeRight)을 숨기는 규칙이 있다');
  for (const [name, re] of EDIT_GUARDS) t(re.test(edit), '고치기 진입로가 상태 주인 canEdit 을 본다 — ' + name);
  return r;
}

say('── 1. loadViewOf 표');
judgeView(STATE).forEach(([ok, m]) => chk(ok, m));
say('── 2. 진짜 페이지 그리기');
judgePage(STATE, PAGE).forEach(([ok, m]) => chk(ok, m));
say('── 3. 화면 규칙');
judgeRules(HTML, EDIT).forEach(([ok, m]) => chk(ok, m));
/* ── 4절: 스티커 — 고칠 수 있나(store.canEdit) 하나로 편집 요소를 만드는가 ── */
function anyProxy(){ const f = function(){ return P; }; const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? undefined : P, apply: () => P, construct: () => P, set: () => true, has: () => true }); return P; }
function sEl(tag){
  const cl = new Set();
  const e = { tag, children: [], style: {}, dataset: {}, className: '', textContent: '', title: '', _l: {},
    classList: { add: (c) => cl.add(c), remove: (c) => cl.delete(c), contains: (c) => cl.has(c), toggle: (c, on) => { on ? cl.add(c) : cl.delete(c); } },
    appendChild(c){ e.children.push(c); return c; }, addEventListener(t, f){ e._l[t] = f; } };
  Object.defineProperty(e, 'innerHTML', { get: () => '', set(v){ if(v === '') e.children = []; } });
  return e;
}
function stickerRender(layoutSrc, renderSrc, st){
  const store = { canEdit: () => st.load === 'ready' && !st.owner && !st.preview, editSticker(){}, removeSticker: () => Promise.resolve('ok') };
  const any = anyProxy();
  const win = new Proxy({}, { get: (t, k) => (k in t ? t[k] : any), set: (t, k, v) => { t[k] = v; return true; } });
  const layApi = new Function('window', 'document', 'localStorage', 'module', 'TwMyHomeHooks', layoutSrc + '\nreturn window.TwMyHomeStickerLayout;')(win, any, any, undefined, any);
  const layout = layApi.createMyHomeStickerLayout({ _mhViewingUserId: () => st.owner, _myHomeData: () => ({}), applyDesktopRunClass(){}, renderMyHomeStickers(){}, myhomeStore: store });
  const zone = sEl('div'), log = [];
  const doc = { getElementById: (id) => (id === 'mhStickerZone' ? zone : null), querySelector: () => ({ dataset: { tab: 'home' } }), createElement: (t) => sEl(t) };
  const rw = {};
  const rules = { orderedIds: (d) => Object.keys(d), isLocked: () => false, isLinkUrl: () => false };
  new Function('window', 'document', 'TwMyHomeStickerRules', 'TwSafeHtml', 'module', renderSrc)(rw, doc, rules, { safeUrl: (u) => u }, undefined);
  const shim = { STICKER_BASE: 100, _mhFitWindowSafe(){}, _mhStickersData: () => ({ a: { emoji: '⭐' } }), _mhCanEditStickers: () => layout._mhCanEditStickers(), _mhStickerTransform: () => '', _mhStickerEditSid: () => null, _mhOpenStickerAnim(){} };
  const sticker = { editEnd(){}, editStart: (sid) => log.push('editStart:' + sid), bindResize: () => log.push('resize'), bindDrag: () => log.push('drag'), bindRotate: () => log.push('rotate') };
  rw.TwMyHomeStickerRender.createMyHomeStickerRender({ mhPageMod: { _mhStickerDragDist: () => 0 }, mhStLayoutMod: shim, myHomeSticker: () => sticker, myhomeStore: store, stickerLayer: { on: () => true } }).renderMyHomeStickers();
  const el = zone.children[0];
  if(el && el._l.contextmenu) el._l.contextmenu({ preventDefault(){}, stopPropagation(){} });
  const parts = el ? el.children.map((c) => c.className) : [];
  return { editable: log.includes('editStart:a') || parts.includes('mh-sticker-del') || parts.includes('mh-sticker-anim') || log.includes('resize') || log.includes('drag'), drawn: !!el };
}
function judgeStickers(layoutSrc, renderSrc){
  const r = []; const t = (ok, m) => r.push([!!ok, m]);
  let a, b, c, d;
  try{
    a = stickerRender(layoutSrc, renderSrc, { load: 'ready' });
    b = stickerRender(layoutSrc, renderSrc, { load: 'failed' });
    c = stickerRender(layoutSrc, renderSrc, { load: 'ready', preview: true });
    d = stickerRender(layoutSrc, renderSrc, { load: 'ready', owner: 'F1' });
  }catch(e){ t(false, '스티커 그리기가 던지지 않는다 — ' + String(e && e.message || e).slice(0, 80)); return r; }
  t(a.drawn && a.editable, '받음 → 우클릭 편집 · × · ✨ · 핸들 · 끌기가 생긴다');
  t(b.drawn && !b.editable, '받은 뒤 다시 받기 실패 → 스티커는 보이고 우클릭 편집 · × · ✨ · 핸들 · 끌기는 없다');
  t(c.drawn && !c.editable, '👁 미리보기 → 스티커 편집 요소 없음');
  t(d.drawn && !d.editable, '남의 집 → 스티커 편집 요소 없음');
  return r;
}
say('── 4. 스티커 편집 잠금');
judgeStickers(LAYOUT, RENDER).forEach(([ok, m]) => chk(ok, m));
say('── 5. mutation test — 하나라도 못 잡으면 빨강');
const mut = [
  ['받은 값이 없어도 빈 홈을 그림', () => judgeView(STATE.replace("if(!s.received) return", "if(false) return")).concat(judgePage(STATE.replace("if(!s.received) return", "if(false) return"), PAGE))],
  ['받은 뒤 실패에 고치기를 안 잠금', () => judgeView(STATE.replace("editLocked: visiting || !!s.failed", "editLocked: visiting")).concat(judgePage(STATE.replace("editLocked: visiting || !!s.failed", "editLocked: visiting"), PAGE))],
  ['안내에서 [다시 시도]를 뺌', () => judgePage(STATE, PAGE.replace("btn.addEventListener('click', ()=>{ loadMyHomePage(); });", ''))],
  ['고치기 잠금을 안 칠함', () => judgePage(STATE, PAGE.replace("try{ paintEditLock(); }catch", "try{ }catch"))],
  ['[마이홈 수정]을 안 숨김', () => judgePage(STATE, PAGE.replace("show(document.getElementById('mhEditHomeBtn'));", ''))],
  ['받은 값 없는 홈에 [👁 방문자 시점]을 띄움', () => judgePage(STATE, PAGE.replace("(v.visiting || v.blank) ? 'none'", "v.visiting ? 'none'"))],
  ['[환경 설정]을 안 숨김', () => judgePage(STATE, PAGE.replace("show(document.getElementById('advEnvBtn'));", ''))],
  ['글 칸을 구경 여부로만 잠금', () => judgePage(STATE, PAGE.replace("const editable = myhomeStore.canEdit() ? 'true' : 'false';", "const editable = v.visiting ? 'false' : 'true';"))],
  ['«적어보세요» 를 늘 띄움', () => judgeRules(HTML.replace('#mhBioBox[contenteditable="true"]:empty:before', '#mhBioBox:empty:before'), EDIT)],
  ['사진 클릭 가드를 뺌', () => judgeRules(HTML, EDIT.replace("avatarBig.addEventListener('click', ()=>{ if(!myhomeStore.canEdit()){ myhomeStore.setFields({}); return; } avatarInput.click(); });", "avatarBig.addEventListener('click', ()=>avatarInput.click());"))],
];
mut.push(['스티커 편집을 남의 집 여부로만 판단(옛 코드)', () => judgeStickers(LAYOUT.replace('function _mhCanEditStickers(){ return myhomeStore.canEdit(); }', 'function _mhCanEditStickers(){ return !deps._mhViewingUserId(); }'), RENDER)]);
for (const [name, run] of mut) {
  let rows; try { rows = run(); } catch (_) { rows = [[false, '던짐']]; }
  chk(rows.some(([ok]) => !ok), name);
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
