/* ═══ 🎨 sim-wardrobe.js — 🎨 꾸미기 창 모듈 구조 (2026-10-14 신설 · 앱 FSD 29번) ═══════════════
   app.js 의 꾸미기 다섯 구역 본문 을 parts/character/wardrobe.js 로 옮겼다(글자 그대로 · 바뀐 줄 70 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(꾸미기 검사들).
   여기서는 모듈 모양을 본다(app.js 연결 · html 순서 글자 찾기는 #1221 에서 걷었다).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(ORBIT_DRAG_DIR · _clearMultiPanelRef · _wdAfterMainSwap · activeWdAdj · setActiveWdAdj · buildFreeColorPicker · commitWdDraft · createWardrobeAdjPanel · currentWdTab · detachWdGizmo · ensureWdDraft · ensureWdGizmo · placeWdWindows · refreshWdPreviewChar · refreshWdPreviewColorSection · renderWardrobe · setWdGizmoMode · syncWdGizmoToXf · syncWdPreviewOwner · toggleEquip · updateWdCam · updateWdGizmoForActivePanel · wdCam · wdDraftDef · wdGizmo · wdGizmoMode · wdPreviewBase · wdWinSavedPos · wdScene)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   ・6절: 미리보기 그림판 크기 — 캔버스 크기가 바뀌면 ResizeObserver 한 곳에서 그림판 · 카메라 비율을 맞추고 바로 그린다
   [실행] app.js · desk-companion-prototype.html · wardrobe.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = read('app.js'), HTML = read('desk-companion-prototype.html');
if(!SRC || !HTML){ say('  ? 원본 못 찾음 — app.js · desk-companion-prototype.html'); process.exit(2); }
const MOD = ["wardrobe.js","parts/character/wardrobe.js","app/parts/character/wardrobe.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — wardrobe.js'); process.exit(2); }
/* 😴 닫힌 창 반복 재우기(shared/idle-gate.js) — 모듈이 만들 때 미리보기 반복을 건다. 진짜 파일을 가짜 MutationObserver 위에 싣는다. */
const GATE_SRC = ["idle-gate.js","parts/shared/idle-gate.js","app/parts/shared/idle-gate.js"].map(read).find(Boolean);
if(!GATE_SRC){ say('  ? 원본 못 찾음 — idle-gate.js'); process.exit(2); }
/* 📄 파츠 칸 페이지 · 찾기 규칙(wardrobe-paging.js) — 2-2절이 진짜 규칙 위에서 칸을 그린다 */
const PAGING_SRC = ["wardrobe-paging.js","parts/character/wardrobe-paging.js","app/parts/character/wardrobe-paging.js"].map(read).find(Boolean);
if(!PAGING_SRC){ say('  ? 원본 못 찾음 — wardrobe-paging.js'); process.exit(2); }
const SHARED_PAGING_SRC = ["paging.js","parts/shared/paging.js","app/parts/shared/paging.js"].map(read).find(Boolean);   // 📄 쪽 수 · 쪽 번호 바로잡기 공용(shared/paging.js) — html 처럼 먼저
if(!SHARED_PAGING_SRC){ say('  ? 원본 못 찾음 — paging.js'); process.exit(2); }
/* E-CHAR-30 자산마다 한 번 — 진짜 shared/fail-once.js(app.js 가 만드는 인스턴스와 같은 모양) */
const FO_SRC = ["fail-once.js","parts/shared/fail-once.js","app/parts/shared/fail-once.js"].map(read).find(Boolean);
if(!FO_SRC){ say('  ? 원본 못 찾음 — fail-once.js'); process.exit(2); }
const mkFailOnce = (notify) => { const w = {}; new Function('window', 'module', FO_SRC)(w, undefined); return w.TwFailOnce.createFailOnce({ code: 'E-CHAR-30', notify }); };
const _loadMod = (src, extra) => { const m = { exports: {} }; new Function('module', 'window', 'TwPaging', src)(m, undefined, extra); return m.exports; };
const PAGING = _loadMod(PAGING_SRC, _loadMod(SHARED_PAGING_SRC));
const GATE = (() => { const w = { MutationObserver: class { observe(){} disconnect(){} } }; new Function('window', 'module', GATE_SRC)(w, undefined); return w.TwIdleGate; })();
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1 ');

const FN_DEPS = ["visibleBox", "setDeskPos", "premiumKnown", "layoutSeats", "_attachHumanEars", "_disposeWrapperFromSeat", "_hsvToHex", "_invalidatePendingEquip", "_rgbHexToHsv", "_sweepOrphanPartWrappers", "_wdLicenseDesks", "addEntryToCat", "addPartEntryInstance", "applyClothVisibility", "applyEquippedPartsToSeat", "applyHueTint", "applyPartXf", "baseFlatOf", "bindReorderHandle", "boneSide", "charFootFix", "clampCharY", "defToBase", "defaultPartXf", "entriesForCat", "equipPartOnSeat", "loadPartFile", "escHtml", "findEntryById", "findMySeat", "firstEntryForCat", "floorClampWrapper", "getCommissionScene", "groupOfCat", "isDeskPartCat", "isHueTintMesh", "measureCharBox", "measurePreviewBox", "openAssetImport", "partCatInfo", "partEntryId", "partEntryInstanceCount", "partEntryInstances", "partEntryXf", "partsInCat", "partsInCatFor", "partsInGroup", "pruneSeatPartsAgainstDef", "refitSeatAfterParts", "removeEntryFromCat", "removePartEntryInstance", "reorderSavedPart", "saveSlots", "setPartEntryInstanceXf", "toast", "unequipStackablePart", "_humanEarMat", "_humanEarPic", "applyDeskCatalogRefToSeat", "applyDeskColor", "deskColorMats", "applyDeskDotThumb", "clampDeskScale", "resolveCatalogGlb", "glbFailWhy", "setDeskScale", "swThumb", "addRunLights", "hueShiftHex", "tintPartMesh"];
const VAL_DEPS = ["glbFailOnce", "deskPreview", "accountStore", "NO_DESK_ID", "ANIMAL_RUN_SCALE", "CHAR_Z", "seats",  "humanEar", "twNav", "paging"];
const GET_DEPS = ["PART_CATS", "PART_DEFAULT_OFFSET", "PART_GROUPS", "Presence", "WD_DESK_TAB", "gachaMod", "isAdmin", "isPremium", "partPaintMod", "savedParts", "slots", "DESK_LICENSE_HOLD", "DESK_SCALE_DEFAULT", "DESK_SCALE_MAX", "DESK_SCALE_MIN"];
const SET_DEPS = [];
const EXPORTS = ["ORBIT_DRAG_DIR", "WD_TONE_V_RANGE", "_clearMultiPanelRef", "_wdAfterMainSwap", "ALBUM_TAB", "selectWdTab", "isAlbumTab", "activeWdAdj", "setActiveWdAdj", "buildFreeColorPicker", "commitWdDraft", "createWardrobeAdjPanel", "currentWdTab", "detachWdGizmo", "ensureWdDraft", "ensureWdGizmo", "placeWdWindows", "refreshWdPreviewChar", "refreshWdPreviewColorSection", "renderWardrobe", "setWdGizmoMode", "syncWdGizmoToXf", "syncWdPreviewOwner", "toggleEquip", "updateWdCam", "updateWdGizmoForActivePanel", "wdCam", "wdDraftDef", "wdEar", "setAdminPartActions", "relinkDraftSrc", "wdGizmo", "wdGizmoMode", "wdPreviewBase", "wdWinSavedPos", "wdScene", "setOnDrawn", "snapWdPreview"];

/* 아무 이름 · 아무 부름이나 받아 주는 가짜 — 만들 때 하는 일(버튼 연결 · 저장값 읽기)이 던지지 않는지만 본다.
   then 도 받는다 — 만들 때 부르는 서버 요청(.then 잇기)이 던지지 않게(풀리지는 않는다) */
function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? (() => P) : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true });
  return P;
}
/* 꾸미기 창 · 미리보기 자리 맞추기가 창 크기 변화를 본다 — 가짜 DOM 에서는 아무 일도 안 하는 관찰자 */
class FakeResizeObserver{ observe(){} disconnect(){} }

function build(src, env){
  env = env || {};
  const any = anything();
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  SET_DEPS.forEach(n => { deps['set' + n.replace(/^_+/, '').replace(/^./, c => c.toUpperCase())] = () => {}; });
  Object.assign(deps, env.deps || {});
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module', 'TwIdleGate', 'ResizeObserver',
    src + '\nreturn window.TwWardrobe;')(win, env.document || any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, env.requestAnimationFrame || (() => 0), env.THREE || any, () => {}, () => {}, undefined, env.TwIdleGate || GATE, env.ResizeObserver || FakeResizeObserver);
  return api.createWardrobe(deps);
}

function judgeAll(mod, app, html){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let out = null, err = null;
  try{ out = build(mod); }catch(e){ err = e; }
  t(!err && out && typeof out === 'object', '만들 때 던지지 않는다' + (err ? ' — ' + String(err.message || err).slice(0, 80) : ''));
  t(out && EXPORTS.every(n => n in out) && Object.keys(out).length === EXPORTS.length, '내놓는 이름 ' + EXPORTS.length + '개' + (EXPORTS.length ? ' — ' + EXPORTS.join(' · ') : ''));
  return r;
}

/* 📚 «도감» 탭 · 🔒 라이선스 · 🎰 뽑은 가챠 — 가짜 DOM 위에서 renderWardrobe 를 실제로 돌려 본다(#540 P2) */
function behave(src, opt){
  opt = opt || {};
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const any = anything();
  const mkEl = (tag, id) => { const cls = new Set(); const el = { tagName: String(tag || 'div').toUpperCase(), id: id || '', children: [], style: {}, dataset: {}, hidden: false, _html: '', _text: '', title: '',
    get innerHTML(){ return el._html; }, set innerHTML(v){ el._html = String(v); el.children = []; },
    get textContent(){ return el._text + el._html.replace(/<[^>]+>/g, '') + el.children.map(c => c.textContent).join(''); }, set textContent(v){ el._text = String(v); el.children = []; },
    get className(){ return [...cls].join(' '); }, set className(v){ cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => cls.add(c)); },
    classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, f) => { const v = f === undefined ? !cls.has(c) : !!f; v ? cls.add(c) : cls.delete(c); return v; } },
    appendChild(c){ el.children.push(c); return c; }, setAttribute(k, v){ el['attr:' + k] = String(v); }, addEventListener(){}, querySelector: () => mkEl('div'), querySelectorAll: () => [] }; return el; };   /* querySelector — 상세조정 패널이 innerHTML 로 만든 단추를 찾아 onclick 을 건다 */
  const els = { wardrobeContent: mkEl('div', 'wardrobeContent'), wardrobeTabs: mkEl('div', 'wardrobeTabs'), wardrobePanel: mkEl('div', 'wardrobePanel') };
  const document = { getElementById: id => els[id] || null, createElement: tag => mkEl(tag), querySelector: () => null, querySelectorAll: () => [], addEventListener(){}, body: mkEl('body') };
  const log = [];
  const parts = [{ id: 'h1', cat: 'hat', name: '밀짚' }, { id: 'g1', cat: 'hat', name: '별 모자', gacha: true, stackable: true }, { id: 'g2', cat: 'hat', name: '눈사람', gacha: true, stackable: true }];
  const owned = { g1: 1 };
  const st = { premium: !!opt.premium, known: true, gknown: true, admin: false, seat: null, two: false };   // known · gknown — 서버가 프리미엄 · 가챠 보유분을 확인했나(모르면 «확인 중 · 불러오는 중»)
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  const HAT = { cat: 'hat', label: '모자', icon: '🎩' }, GLS = { cat: 'glasses', label: '안경', icon: '👓' };
  Object.assign(deps, {
    PART_CATS: () => st.two ? [HAT, GLS] : [HAT], PART_GROUPS: () => [{ group: 'head', label: '머리', icon: '👤' }, { group: 'desk', label: '책상', icon: '🪑' }], WD_DESK_TAB: () => '__desk__',
    partsInGroup: g => g === 'head' ? (st.two ? [HAT, GLS] : [HAT]) : [], groupOfCat: () => 'head', partsInCat: c => parts.filter(p => p.cat === c), partsInCatFor: (c, g) => parts.filter(p => p.cat === c && !!p.gacha === !!g),
    savedParts: () => parts, isAdmin: () => st.admin, isPremium: () => st.premium, premiumKnown: () => st.known, _wdLicenseDesks: () => [], findMySeat: () => st.seat,
    escHtml: x => String(x), entriesForCat: () => [], partEntryId: e => e && e.id, toast: m => log.push('toast:' + m),
    gachaMod: () => ({ isGachaPart: p => !!(p && p.gacha), gachaCount: id => st.gknown ? (owned[id] | 0) : 0, ownedKnown: () => st.gknown, ownedUnknownText: () => '뽑은 가챠 파츠를 불러오는 중…', onAlbumShow: () => log.push('albumShow'), renderGachaInv: () => log.push('renderAlbum'), isInvOpen: () => false }),
    twNav: { NAV: { PROGRAM_SETTINGS: 'programSettings' }, go: (n, tab) => log.push('nav:' + n + ':' + tab) },
    paging: PAGING,
  });
  let M;
  const mkM = () => new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module', 'ResizeObserver',
      src + '\nreturn window.TwWardrobe;')({ TwSafeHtml: { safeUrl: () => '' } }, document, { getItem: () => null, setItem(){} }, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, FakeResizeObserver).createWardrobe(deps);
  try{ M = mkM(); }catch(e){ t(false, '가짜 DOM 위에서 만들기 — ' + String(e.message || e).slice(0, 80)); return r; }
  const wrap = els.wardrobeContent, tabs = els.wardrobeTabs;
  const groupBtns = () => tabs.children[0].children;
  /* 칸 묶음은 찾기 칸 아래 몸통(.wd-cat-body) 안에 그린다 — 머리 · 칸 · 번호 줄 */
  const bodyOf = () => { const sec = wrap.children[0]; return (sec && sec.children.find(c => c.className === 'wd-cat-body')) || { children: [] }; };
  const gridsOf = () => bodyOf().children.filter(c => c.className === 'wd-grid');
  const pagerOf = () => bodyOf().children.find(c => c.className === 'wd-pg');
  try{
    /* ⏳ 서버가 아직 확인 전 — 프리미엄 · 가챠 보유분을 «없음» 으로 치지 않는다(따로 만든 창 — 아래 «처음 열기» 판정을 쓰지 않게) */
    st.known = false; st.gknown = false;
    const U = mkM();
    U.renderWardrobe(); log.length = 0;
    U.selectWdTab(); U.renderWardrobe();
    const ub = wrap.children[0] || { children: [] };
    t(!U.isAlbumTab() && !log.includes('albumShow') && /라이선스를 확인하는 중/.test(wrap.textContent) && !/라이선스를 등록하면/.test(wrap.textContent) && !ub.children.some(c => c.className === 'wd-locked-go'),
      '★ 라이선스를 아직 모르면 «확인 중» — 잠금 안내 · [라이선스 등록하러 가기] 없음 · «도감» 으로 옮기지 않음');
    st.premium = true; U.renderWardrobe();
    const ugrid = (gridsOf()[0] || { children: [] }).children.map(c => c.textContent);
    t(/뽑은 가챠 파츠를 불러오는 중/.test(wrap.textContent) && ugrid.some(n => /밀짚/.test(n)) && !ugrid.some(n => /별 모자/.test(n)),
      '★ 가챠 보유분을 아직 모르면 칸 위에 «불러오는 중» 한 줄(꾸미기 파츠는 그대로)');
    /* 가챠 파츠만 있는 분류 — 모를 때 «아직 등록된 … 파츠가 없어요» 를 같이 말하지 않는다 */
    parts.push({ id: 'gg1', cat: 'glasses', name: '별 안경', gacha: true, stackable: true }); st.two = true;
    U.selectWdTab('glasses'); U.renderWardrobe();
    t(/뽑은 가챠 파츠를 불러오는 중/.test(wrap.textContent) && !/아직 등록된/.test(wrap.textContent), '  가챠 파츠만 있는 분류 — «불러오는 중» 만(«아직 등록된 파츠가 없어요» 를 같이 말하지 않음)');
    parts.pop(); st.two = false; U.selectWdTab('hat');
    st.gknown = true; U.renderWardrobe();
    t(!/불러오는 중/.test(wrap.textContent) && (gridsOf()[0] || { children: [] }).children.some(c => /별 모자/.test(c.textContent)), '  받으면 그 줄은 없고 뽑은 가챠 칸이 보인다');
    st.premium = false; st.known = true; log.length = 0;
    /* 라이선스 없음 — 처음 열면 «도감». 부팅 때처럼 카탈로그 도착이 창이 닫힌 채 먼저 한 번 그린다(기본 탭을 채운다) */
    M.renderWardrobe(); log.length = 0;
    M.selectWdTab(); M.renderWardrobe();
    t(M.isAlbumTab() && log.join() === 'albumShow,renderAlbum' && wrap.children[0] && wrap.children[0].id === 'gachaInvHost', '★ 라이선스 없이 처음 열면 «도감» 탭 — 가챠가 서버와 맞추고(onAlbumShow) 자리(#gachaInvHost)에 그린다');
    t(els.wardrobePanel.classList.contains('wd-album') && tabs.children[1].hidden, '  도감 탭이면 창에 wd-album(아래 줄 보이기) · 하위 카테고리 줄은 숨김');
    const labels = [...groupBtns()].map(b => b.textContent);
    t(labels.join() === '👤 머리,🪑 책상,📚 도감' && /\bon\b/.test(groupBtns()[2].className), '탭 줄 — 그룹 뒤에 «📚 도감» · 지금 탭 표시');
    log.length = 0; groupBtns()[0].onclick();
    t(!M.isAlbumTab() && /라이선스를 등록하면/.test(wrap.textContent) && !els.wardrobePanel.classList.contains('wd-album') && tabs.children[1].hidden, '🔒 라이선스 없이 다른 탭 — 잠금 안내 · 하위 줄 숨김(파츠 칸 없음)');
    const go = wrap.children[0].children.find(c => c.className === 'wd-locked-go');
    go.onclick();
    t(log.includes('nav:programSettings:license'), '  [라이선스 등록하러 가기] — 설정 › 정보(license)');
    log.length = 0; groupBtns()[2].onclick();
    t(M.isAlbumTab() && log.join() === 'albumShow,renderAlbum', '«도감» 탭 버튼 — 다시 보이면 서버와 한 번 맞춘다');
    log.length = 0; groupBtns()[2].onclick();
    t(!log.length, '  지금 탭을 또 누르면 아무것도 안 한다(서버 읽기 늘지 않게)');
    /* 라이선스 있음 — 카테고리 칸 */
    st.premium = true; M.selectWdTab('hat'); M.renderWardrobe();
    const grid = (gridsOf()[0] || { children: [] }).children;
    const names = grid.map(c => c.textContent);
    t(names.some(n => /밀짚/.test(n)) && names.some(n => /별 모자/.test(n)) && !names.some(n => /눈사람/.test(n)), '★ 카테고리 칸 — 꾸미기 파츠 + 뽑은 가챠 파츠(안 뽑은 것은 도감에만)');
    const g1 = grid.find(c => /별 모자/.test(c.textContent));
    t(g1 && g1.children.some(c => /wd-card-gacha/.test(c.className) && c.textContent === '🎰'), '  뽑은 가챠 칸에 🎰');
    st.admin = true; M.renderWardrobe();
    const grid2 = gridsOf().flatMap(g => g.children);
    const ga = grid2.find(c => /별 모자/.test(c.textContent)), h1 = grid2.find(c => /밀짚/.test(c.textContent));
    t(ga && h1 && !ga.children.some(c => c.className === 'wd-card-x') && h1.children.some(c => c.className === 'wd-card-x'), '  관리자 삭제 · 수정은 꾸미기 파츠만(가챠는 도감 탭에서)');
    t(/도감/.test(wrap.textContent) && /2개/.test(wrap.textContent), '  관리자 안내 — 가챠 파츠 수 · 도감 탭에서 관리');
    /* 📄 페이지 · 🔍 찾기 — 기본 파츠 20개 더(안 함 + 밀짚 + 별 모자 + 20 = 23칸 → 2페이지) */
    st.admin = false;
    for(let i = 0; i < 20; i++) parts.push({ id: 'm' + i, cat: 'hat', name: (i === 7 ? 'Big Star' : '모자') + ' ' + i });
    M.renderWardrobe();
    const cards = () => gridsOf().flatMap(g => g.children);
    const h3 = (wrap.children[0].children.find(c => c.className === 'wd-cat-head') || { children: [] }).children[0];
    t(h3 && h3.textContent === '🎩 모자 · 22개', '★ 분류 머리줄 — «🎩 모자 · 22개»(뽑은 가챠 포함 · [안 함] 뺌)');
    const pg = pagerOf();
    t(cards().length === 16 && pg && pg.children.map(b => b.textContent).join(' ') === '◀ 1 2 ▶', '★ 한 페이지 16칸 · 칸 아래 ◀ 1 2 ▶');
    t(pg && /\bon\b/.test(pg.children[1].className) && pg.children[0].disabled, '  지금 페이지는 켜진 표시 · 첫 페이지에서 ◀ 는 못 누름');
    pg.children[3].onclick();
    t(cards().length === 7 && /\bon\b/.test(pagerOf().children[2].className) && bodyOf().children.filter(c => c.className === 'wd-divider').length === 1, '  ▶ — 둘째 페이지 7칸 · 묶음 머리는 걸친 묶음만');
    M.renderWardrobe();
    t(cards().length === 7, '  다시 그려도 보던 페이지를 기억한다');
    const findIn = wrap.children[0].children.find(c => c.className === 'wd-find').children[1];
    findIn.value = '모자'; findIn.oninput();
    t(cards().length === 16 && /\bon\b/.test(pagerOf().children[1].className), '★ 🔍 찾기 — 보던 페이지와 상관없이 1페이지부터(«모자» 20개 → 16칸 · 2페이지)');
    findIn.value = '  big STAR '; findIn.oninput();
    t(cards().length === 1 && /Big Star/.test(cards()[0].textContent) && !pagerOf(), '★ 🔍 찾기 — 대소문자 · 앞뒤 공백 무시 · 1페이지로 · 한 페이지면 번호 줄 없음');
    findIn.value = '없는이름'; findIn.oninput();
    t(!cards().length && bodyOf().children.some(c => c.className === 'wd-find-none' && c.textContent === '찾는 파츠가 없어요'), '  없으면 «찾는 파츠가 없어요» 한 줄');
    findIn.value = ''; findIn.oninput();
    t(cards().length === 7, '  비우면 원래대로 — 보던 둘째 페이지');
    parts.splice(parts.length - 15, 15);   // 22개 → 7개(8칸) · 둘째 페이지가 없어진다
    M.renderWardrobe();
    t(cards().length === 8 && !pagerOf(), '  목록이 줄어 그 페이지가 없으면 마지막 페이지 · 한 페이지면 번호 줄 없음');
    /* 🎛️ 상세조정 중인 칸이 안 보이게 되면 조정을 닫는다 — «모자 0»(1쪽)을 입은 채 우클릭 → ▶ / 찾기로 빠짐 */
    st.seat = { charDef: { equippedParts: { hat: { id: 'm0' } } } };
    for(let i = 0; i < 15; i++) parts.push({ id: 'n' + i, cat: 'hat', name: '깃털 ' + i });   // 7개 + 15 = 22개 → 23칸 · 2페이지
    M.renderWardrobe();
    const adjs = () => cards().filter(c => c.className === 'wd-adj');
    const openAdj = () => { const c = cards().find(x => /\bwd-card\b/.test(x.className) && /모자 0/.test(x.textContent)); c.oncontextmenu({ preventDefault(){} }); };
    openAdj();
    const adjOn = !!M.activeWdAdj() && M.activeWdAdj().id === 'm0' && adjs().length === 1;
    t(adjOn && !!pagerOf(), '  입은 파츠를 우클릭 — 상세조정(.wd-adj)이 그 칸 뒤에 · 2페이지');
    pagerOf().children[pagerOf().children.length - 1].onclick();
    t(adjOn && M.activeWdAdj() === null && !adjs().length && cards().length === 7, '★ 상세조정 중 ▶ 로 다른 페이지 — 조정을 닫는다(activeWdAdj 없음 · .wd-adj 없음)');
    pagerOf().children[0].onclick(); openAdj();
    const adjOn2 = !!M.activeWdAdj() && adjs().length === 1;
    const findIn2 = wrap.children[0].children.find(c => c.className === 'wd-find').children[1];
    findIn2.value = '깃털'; findIn2.oninput();
    t(adjOn2 && M.activeWdAdj() === null && !adjs().length && cards().length === 15, '★ 상세조정 중 찾는 말로 그 파츠가 빠짐 — 조정을 닫는다');
    /* 🔍 분류를 바꾸면 찾는 말을 비운다 — 모자에서 «깃털» 을 찾던 채 하위 분류를 안경으로 */
    st.two = true;
    for(let i = 0; i < 3; i++) parts.push({ id: 'e' + i, cat: 'glasses', name: '둥근 안경 ' + i });
    M.renderWardrobe();
    const findIn3 = wrap.children[0].children.find(c => c.className === 'wd-find').children[1];
    const kept = findIn3.value === '깃털' && cards().length === 15;
    const glsBtn = tabs.children[1].children.find(b => /안경/.test(b.textContent));
    glsBtn.onclick();
    const findIn4 = wrap.children[0].children.find(c => c.className === 'wd-find').children[1];
    t(kept && M.currentWdTab() === 'glasses' && findIn4.value === '' && cards().length === 4, '★ 하위 분류를 바꾸면 찾는 말을 비운다(입력칸 빈칸 · 칸 전체 — 안 함 + 안경 3)');
  }catch(e){ t(false, '동작 판정 중 던짐 — ' + String(e.message || e).slice(0, 120)); }
  return r;
}

const rows = judgeAll(MOD, SRC, HTML);
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); chk(ok, msg); });
say('── 2-2. 도감 탭 · 라이선스 · 뽑은 가챠 · 📄 페이지 · 🔍 찾기');
behave(MOD).forEach(([ok, msg]) => chk(ok, msg));
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwWardrobe = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createWardrobe(deps){', 'function createWardrobe(deps){ throw new Error("mutation");'), null, null],
];
/* mutation test — 동작을 일부러 바꾸면 2-2절이 빨갛게 되어야 한다 */
const behaveBreaks = [
  ['라이선스 없어도 처음 탭이 모자', m => m.replace("else if(!tab && !_wdOpened && wdLicenseState() === 'no') currentWdTab = WD_ALBUM_TAB;", '')],
  ['«처음» 을 빈 탭으로 판정(부팅 때 닫힌 채 그린 모자에 막힘)', m => m.replace("else if(!tab && !_wdOpened && wdLicenseState() === 'no')", "else if(!currentWdTab && wdLicenseState() === 'no')")],
  ['라이선스를 모르면 «도감» 으로 옮김', m => m.replace("else if(!tab && !_wdOpened && wdLicenseState() === 'no')", "else if(!tab && !_wdOpened && !wdLicensed())")],
  ['라이선스를 모르는데 잠금 안내', m => m.replace("if(wdLicenseState() === 'unknown') renderWdLicenseUnknown(wrap); else renderWdLocked(wrap);", 'renderWdLocked(wrap);')],
  ['모름을 «확인됨» 으로', m => m.replace("return premiumKnown() ? 'no' : 'unknown';", "return 'no';")],
  ['가챠 보유분을 모르는데 안내 없음', m => m.replace('if(_gachaUnknown){', 'if(false){')],
  ['보유분을 모르는데 «파츠가 없어요» 도 같이', m => m.replace('if(list.length===0 && !isAdmin() && !_gachaUnknown){', 'if(list.length===0 && !isAdmin()){')],
  ['잠금 안내 없이 칸을 그림', m => m.replace("  if(!wdLicensed()){\n    if(currentWdTab === wdEar.TAB)", "  if(false){\n    if(currentWdTab === wdEar.TAB)")],
  ['안 뽑은 가챠도 칸에', m => m.replace("!gachaMod().isGachaPart(p) || gachaMod().gachaCount(p.id)>0", '!0')],
  ['도감 탭에서 서버를 안 맞춤', m => m.replace('if(currentWdTab === WD_ALBUM_TAB) gachaMod().onAlbumShow(opts);', '')],
  ['가챠 칸에도 관리자 ×', m => m.replace('if(isAdmin() && !isGacha){', 'if(isAdmin()){')],
  ['보던 페이지를 기억 안 함', m => m.replace("(_wdPageByCat.get(info.cat) || 0)", "0")],
  ['찾는 말을 안 넘김', m => m.replace("paging.buildCells({ defaultList, commissionList, withDefault, query:_wdFind.q })", "paging.buildCells({ defaultList, commissionList, withDefault, query:'' })")],
  ['한 페이지여도 번호 줄', m => m.replace('if(view.pages > 1){', 'if(true){')],
  ['찾아도 페이지를 1로 안 돌림', m => m.replace("_wdFind.q = findIn.value; _wdFind.page = 0;", "_wdFind.q = findIn.value; _wdFind.page = 1;")],
  ['안 보이는 칸의 상세조정을 안 닫음', m => m.replace("if(activeWdAdj && !view.groups.some(g=>g.cells.some(c=>c.rec && c.rec.id === activeWdAdj.id))){ activeWdAdj = null; _clearMultiPanelRef(); }", '')],
  ['분류를 바꿔도 찾는 말을 안 비움', m => m.replace("if(_wdFind.cat !== info.cat) _wdFind = { cat:info.cat, q:'', page:0 };", '')],
];
for(const [name, fm] of behaveBreaks){
  const m2 = fm(MOD);
  chk(m2 !== MOD && behave(m2).some(([ok]) => !ok), '동작 mutation test — ' + name + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
}
for(const [name, fm, fa, fh] of breaks){
  const m2 = fm ? fm(MOD) : MOD, a2 = fa ? fa(SRC) : SRC, h2 = fh ? fh(HTML) : HTML;
  const changed = m2 !== MOD || a2 !== SRC || h2 !== HTML;
  let rows2; try{ rows2 = judgeAll(m2, a2, h2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
/* ── 4. 꾸미기 책상 카드 — 못 받으면 E-CHAR-13 진단 줄에 받기 실패 이유(catalog-glb.js glbFailWhy) */
say('── 4. 책상 카드 E-CHAR-13 진단 줄');
const deskClickOf = (src) => {
  const i = src.indexOf('card.onclick=async()=>{\n      if(def.deskCatalogId===rec.id) return;'), j = src.indexOf('\n    };', i);
  return i < 0 || j < 0 ? null : src.slice(i + 'card.onclick='.length, j + 6);
};
const runDeskClick = async (body, o) => {
  const calls = [];
  const fn = new Function('def', 'rec', 'resolveCatalogGlb', 'glbFailWhy', 'TwErrorCodes', '_wdApplyDeskChange', 'renderWardrobe', 'return ' + body)(
    { deskCatalogId: null }, o.rec, async (r) => { if(o.throwE) throw o.throwE; if(o.ok) r.glb = 'G'; }, () => o.why || '',
    { notify: (...a) => calls.push(a) }, () => calls.push(['apply']), () => calls.push(['render']));
  await fn();
  return calls;
};
const _part4 = (async () => {
  const body = deskClickOf(MOD);
  chk(!!body, '책상 카드 누름 처리기를 모듈 글에서 떼어 왔다');
  if(body){
    const c1 = await runDeskClick(body, { rec: { id: 'a', glbUrl: 'u' }, why: 'net-fail Failed to fetch 12ms' });
    chk(JSON.stringify(c1) === '[["E-CHAR-13","net-fail Failed to fetch 12ms"]]', '못 받음 — 받기 실패 이유(glbFailWhy)를 진단 줄에 싣는다');
    const c2 = await runDeskClick(body, { rec: { id: 'a', glbUrl: 'u' } });
    const c3 = await runDeskClick(body, { rec: { id: 'a' } });
    chk(JSON.stringify(c2) === '[["E-CHAR-13","no-glb"]]' && JSON.stringify(c3) === '[["E-CHAR-13","no-url"]]', '  이유를 모르면 no-glb · 주소가 없으면 no-url');
    const c4 = await runDeskClick(body, { rec: { id: 'a', glbUrl: 'u' }, ok: true });
    chk(JSON.stringify(c4) === '[["apply"],["render"]]', '  받으면 알림 없이 적용 · 다시 그림');
    const bb = deskClickOf(MOD.replace("(glbFailWhy(rec.glbUrl) || 'no-glb')", "'no-glb'"));
    const cb = bb ? await runDeskClick(bb, { rec: { id: 'a', glbUrl: 'u' }, why: 'net-fail X 1ms' }) : [];
    chk(bb && JSON.stringify(cb) !== JSON.stringify([['E-CHAR-13', 'net-fail X 1ms']]), 'mutation test — 이유를 안 실으면 위 판정이 빨강');
  }
})();

/* ── 4-2. 파츠 누름 — 파일을 먼저 받고 갈아입힌다 · 못 받으면 E-CHAR-38 · 입던 옷 그대로 */
const wearBox = (src) => {
  const i = src.indexOf('const _wearing = new Map();'), j = src.indexOf('\nreturn {\n  ORBIT_DRAG_DIR', i);
  if(i < 0 || j < 0) return null;
  const recs = [{ id: 'old', cat: 'top' }, { id: 'a', cat: 'top', glbUrl: 'ua' }, { id: 'b', cat: 'top' }, { id: 's', cat: 'top', stackable: true }, { id: 'g', cat: 'top', stackable: true, gacha: true }];
  const S = { notes: [], shows: [], equips: [], renders: 0, wait: {}, why: '', equipFail: undefined, def: { equippedParts: { top: [{ id: 'old' }] } } };
  const list = (d, c) => d.equippedParts[c] || [];
  const env = {
    ensureWdDraft: () => S.def, toast: () => {}, ensureWdPreview: () => {}, refreshWdPreviewChar: async () => {},
    entriesForCat: list, partEntryId: (e) => e.id, partEntryXf: (e) => e.xf, savedParts: () => recs, findEntryById: (d, c, id) => list(d, c).find((e) => e.id === id) || null,
    addEntryToCat: (d, c, e) => { d.equippedParts[c] = list(d, c).concat(e); }, removeEntryFromCat: (d, c, id) => { d.equippedParts[c] = list(d, c).filter((e) => e.id !== id); },
    gachaMod: () => ({ isGachaPart: (r) => !!r.gacha }), unequipStackablePart: () => {}, _invalidatePendingEquip: () => {}, _disposeWrapperFromSeat: () => {}, _sweepOrphanPartWrappers: () => {}, applyClothVisibility: () => {},
    defaultPartXf: () => ({}), renderWardrobe: () => { S.renders++; }, showWornPart: (c, r) => S.shows.push(c + ':' + r.id + ':' + S.renders), glbFailWhy: () => S.why,
    loadPartFile: (r) => new Promise((ok, no) => { S.wait[r.id] = { ok, no }; }),
    equipPartOnSeat: async (s, c, r) => { S.equips.push(r.id); return S.equipFail; },
    TwErrorCodes: { notify: (...a) => S.notes.push(a) },
  };
  const names = Object.keys(env);
  const made = new Function(...names, 'S', 'let wdDraftDef = S.def, wdPreviewBase = { charDef: S.def };\n' + src.slice(i, j) + '\nreturn { toggleEquip, close(){ wdDraftDef = null; } };')(...names.map((n) => env[n]), S);
  return Object.assign(S, made, { worn: () => list(S.def, 'top').map((e) => e.id).join() });
};
const flush = () => new Promise((r) => setImmediate(r));
const wearRows = async (src) => {
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  const go = async (o, steps) => { const B = Object.assign(wearBox(src), o); await steps(B); await flush(); return B; };
  let B = await go({}, async (b) => { b.toggleEquip('top', 'a'); await flush(); b.before = b.worn(); b.wait.a.ok(); });
  t(B.shows.join() === 'top:a:1', '★ 새로 입으면 창을 다시 그린 뒤 미리보기가 그 파츠를 비춘다');
  t(B.before === 'old' && B.worn() === 'a' && B.equips.join() === 'a' && !B.notes.length && B.renders === 1, '받은 뒤에 갈아입힌다 — 받는 동안은 입던 옷 그대로');
  B = await go({ why: 'net-fail x 9ms' }, async (b) => { b.toggleEquip('top', 'a'); await flush(); b.wait.a.no(new Error('e')); });
  t(B.worn() === 'old' && !B.equips.length && JSON.stringify(B.notes) === '[["E-CHAR-38","net-fail x 9ms"]]', '★ 못 받으면 입던 옷 그대로 · E-CHAR-38 에 받기 실패 이유');
  B = await go({}, async (b) => { b.toggleEquip('top', 'b'); await flush(); b.wait.b.no(new Error('깨진 파일')); });
  t(B.notes.length === 1 && B.notes[0][1].message === '깨진 파일', '  받기 실패 이유가 없으면(파일이 깨짐) 던진 것을 싣는다');
  B = await go({ equipFail: 'no-bone' }, async (b) => { b.toggleEquip('top', 'a'); await flush(); b.wait.a.ok(); });
  t(B.worn() === '' && JSON.stringify(B.notes) === '[["E-CHAR-38","no-bone"]]' && B.renders === 1, '★ 받았는데 못 붙이면 «착용 중» 으로 안 남기고 알린다');
  t(!B.shows.length, '  못 붙인 파츠는 비추지 않는다');
  B = await go({}, async (b) => { b.toggleEquip('top', 'a'); b.toggleEquip('top', 'b'); await flush(); b.wait.b.ok(); await flush(); b.wait.a.ok(); });
  t(B.worn() === 'b' && B.equips.join() === 'b', '★ 늦게 도착한 앞 파츠가 나중에 누른 것을 덮지 않는다');
  B = await go({}, async (b) => { b.toggleEquip('top', 'a'); b.toggleEquip('top', 'b'); await flush(); b.wait.b.ok(); await flush(); b.wait.a.no(new Error('e')); });
  t(!B.notes.length, '  밀려난 파츠의 실패는 알리지 않는다');
  B = await go({}, async (b) => { b.toggleEquip('top', 'a'); await flush(); const w = b.wait.a; b.toggleEquip('top', 'a'); await flush(); w.ok(); });
  t(B.worn() === 'a' && B.equips.join() === 'a', '  받는 중에 같은 파츠를 또 눌러도 한 번 입는다');
  B = await go({}, async (b) => { b.toggleEquip('top', 's'); b.toggleEquip('top', 'g'); b.toggleEquip('top', 'a'); await flush(); b.wait.s.ok(); b.wait.g.ok(); b.wait.a.ok(); });
  t(B.worn().split(',').sort().join() === 'a,g,s', '  겹쳐 입는 파츠는 서로 밀어내지 않는다');
  B = await go({}, async (b) => { b.toggleEquip('top', 's'); b.toggleEquip('top', 'g'); b.toggleEquip('top', 'a'); await flush(); await b.toggleEquip('top', null); b.wait.s.ok(); b.wait.g.ok(); b.wait.a.ok(); });
  t(B.worn() === 'g', '★ [안 함] 은 받는 중인 꾸미기 파츠도 그만두고 가챠 파츠는 남긴다');
  B = await go({}, async (b) => { b.toggleEquip('top', 'a'); await flush(); b.close(); b.wait.a.no(new Error('e')); });
  t(B.worn() === 'old' && !B.notes.length && !B.renders, '  받는 사이 창을 닫으면 그만둔다(알림 · 창 다시 그리기 없음)');
  B = await go({}, async (b) => { await b.toggleEquip('top', 'old'); });
  t(!B.shows.length, '  벗을 때는 미리보기 구도를 안 건드린다');
  t(B.worn() === '' && !Object.keys(B.wait).length, '  벗을 때는 파일을 받지 않는다');
  return r;
};
const _part42 = (async () => {
  await _part4;
  say('── 4-2. 파츠 누름 — 먼저 받고 갈아입힌다');
  chk(!!wearBox(MOD), '파츠 누름 함수를 모듈 글에서 떼어 왔다');
  (await wearRows(MOD)).forEach(([ok, msg]) => chk(ok, msg));
  for(const [nm, a, b] of [
    ['받기 실패를 삼킴', "if(err) TwErrorCodes.notify('E-CHAR-38', glbFailWhy(rec.glbUrl) || err);", ''],
    ['못 받아도 입힘', 'return !err;', 'return true;'],
    ['늦게 온 앞 파츠도 입힘', 'if(_wearing.get(key) !== turn) return false;', ''],
    ['겹쳐 입는 파츠도 칸 하나', "const key = rec.stackable ? cat+':'+rec.id : cat;", 'const key = cat;'],
    ['[안 함] 이 받는 중인 것을 그냥 둠', 'if(t.cat===cat && !gachaMod().isGachaPart(t.rec)) _wearing.delete(key);', ''],
    ['[안 함] 이 가챠까지 그만둠', 'if(t.cat===cat && !gachaMod().isGachaPart(t.rec))', 'if(t.cat===cat)'],
    ['창을 닫아도 이어서 입힘', 'if(wdDraftDef !== def) return false;', ''],
    ['못 붙인 파츠를 «착용 중» 으로 남김', "    removeEntryFromCat(def, cat, id);   // 안 보이는", '    // 안 보이는'],
    ['입은 파츠를 안 비춤', 'if(worn && !failed) showWornPart(cat, worn);', ''],
    ['못 붙여도 비춤', 'if(worn && !failed)', 'if(worn)'],
    ['못 붙인 것을 안 알림', "TwErrorCodes.notify('E-CHAR-38', failed);", ''],
  ]){
    const m2 = MOD.replace(a, () => b); let r2; try{ r2 = await wearRows(m2); }catch(_){ r2 = [[false, '던짐']]; }
    chk(m2 !== MOD && r2.some(([ok]) => !ok), '  mutation test: ' + nm + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
  }
})();

/* ── 4-3. 방금 입은 파츠 비추기 — 진짜 three 카메라로 비춰, 입은 뒤 파츠 꼭짓점이 그림 칸 안에 있는지 본다 */
const REAL_THREE = require(require('path').resolve(['vendor/three/three.min.js', 'three.min.js', 'app/vendor/three/three.min.js'].find((p) => require('fs').existsSync(p))));   // 앱이 쓰는 r128
const showBox = (src, o) => {
  const a = src.indexOf('let wdYaw=0'), b = src.indexOf('// ★ 꾸미기 임시본(draft)', a), c = src.indexOf('const PART_BOX_SAMPLES'), d = src.indexOf('/* 👗 옷장 카드 그림', c);
  if(a < 0 || b < 0 || c < 0 || d < 0) return null;
  const T = REAL_THREE, scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 0.8, 0.1, 100);
  const mk = (y, x = 0) => { const m = new T.Mesh(new T.BoxGeometry(0.4, 0.3, 0.3)); m.position.set(x, y, 0); const g = new T.Group(); g.add(m); scene.add(g); return g; };
  const parts = { hat: mk(1.2), bottom: mk(0.15), item: mk(0.5, 0.9) }, twin = mk(0.15, -0.5);
  parts.twin = mk(1.2); parts.twin.userData.multiExtras = [twin];
  const seat = { equippedPartObjs: { hat: parts.hat, bottom: parts.bottom, twin: parts.twin }, stackedPartObjs: { top: { s: parts.item } } };
  const P = require(require('path').join(__dirname, 'wardrobe-place.js'));
  const api = new Function('THREE', 'wdCam', 'wdScene', 'wdPreviewBase', 'visibleBox', 'TwWardrobePlace', 'sizeWdPreview', 'wdEar', 'currentWdGroup',
    src.slice(a, b) + '\n' + src.slice(c, d) + '\nreturn { show: showWornPart, set(z, y, p){ wdZoomMul = z; wdYaw = y; wdPitch = p; }, start(){ wdCamCenter.set(0, 0.72, 0); wdCamLookY = 0.9; wdCamBaseDist = 2.1; updateWdCam(); }, get: () => [wdZoomMul, wdHeightOffset, wdYaw, wdPitch] };')(
    T, cam, scene, seat, (w) => new T.Box3().setFromObject(w), P, () => {}, { isActive: () => false }, o.group || 'album');
  api.set(o.zoom || 1, o.yaw || 0, o.pitch || 0); api.start();
  const seen = (g) => { cam.updateMatrixWorld(); cam.updateProjectionMatrix(); const x = new T.Box3().setFromObject(g); let far = 0;
    for(const px of [x.min.x, x.max.x]) for(const py of [x.min.y, x.max.y]) for(const pz of [x.min.z, x.max.z]){ const v = new T.Vector3(px, py, pz).project(cam); far = Math.max(far, Math.abs(v.x), Math.abs(v.y)); } return far <= 1; };
  return { api, seen, parts, twin };
};
const showRows = (src) => {
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  for(const [nm, o] of [['정면', {}], ['돌려 둔 각도', { yaw: 0.7, pitch: 0.3 }], ['확대해 둔 구도', { zoom: 0.5 }], ['책상 묶음 탭', { zoom: 0.5, group: 'desk' }]]){
    const B = showBox(src, o), before = B.seen(B.parts.bottom), k = B.api.get(); B.api.show('bottom', { id: 'x' }); const n = B.api.get();
    t(!before && B.seen(B.parts.bottom), '★ ' + nm + ' — 안 보이던 하의가 입은 뒤 다 보인다');
    t(k[2] === n[2] && k[3] === n[3] && n[0] <= 3, '  각도는 그대로 · 확대 상한 안');
  }
  let B = showBox(src, {}); B.api.show('hat', { id: 'x' });
  t(B.api.get().join() === '1,0,0,0', '★ 이미 보이는 모자는 구도를 안 건드린다');
  B = showBox(src, {}); const was = B.seen(B.parts.item); B.api.show('top', { id: 's', stackable: true });
  t(!was && B.seen(B.parts.item), '  겹쳐 입는 파츠(가챠)도 비춘다');
  B = showBox(src, {}); B.api.show('twin', { id: 'x' });
  t(B.seen(B.twin), '  여러 개로 늘린 파츠는 늘린 것까지 비춘다');
  B = showBox(src, {}); B.api.show('none', { id: 'x' });
  t(B.api.get().join() === '1,0,0,0', '  아직 안 붙은 파츠면 그대로');
  return r;
};
const _part43 = (async () => {
  await _part42;
  say('── 4-3. 방금 입은 파츠 비추기');
  showRows(MOD).forEach(([ok, msg]) => chk(ok, msg));
  for(const [nm, a, b] of [
    ['확대를 안 바꿈', 'wdZoomMul *= f.dist / dist;', ''],
    ['높이를 안 바꿈', 'wdHeightOffset += f.lift;', ''],
    ['카메라를 안 옮김', "wdHeightOffset += f.lift;\n  updateWdCam();", 'wdHeightOffset += f.lift;'],
    ['늘린 파츠를 안 봄', '.concat((main.userData && main.userData.multiExtras) || [])', ''],
    ['겹쳐 입는 파츠를 못 찾음', 'rec.stackable ? (seat.stackedPartObjs', 'false ? (seat.stackedPartObjs'],
  ]){
    const m2 = MOD.replace(a, () => b); let r2; try{ r2 = showRows(m2); }catch(_){ r2 = [[false, '던짐']]; }
    chk(m2 !== MOD && r2.some(([ok]) => !ok), '  mutation test: ' + nm + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
  }
})();

/* ── 5. 동작 — 🪑 꾸미기 › 책상 탭의 «🚫 책상 없음» 칸(책상 탭 두 함수만 떼어 가짜 위에서 누른다)
   책상 그리기(applyDeskCatalogRefToSeat)는 GLB 를 풀어야 끝나는 일이라 가짜도 «나중에 끝나는» Promise — 좌석 줄은 그 뒤에 잡아야 한다 */
say('── 5. 동작 — 책상 탭 «책상 없음» · 좌석 줄 다시 잡기');
const tick = () => new Promise((r) => setImmediate(r));
/* 색 받는 재질 판정 · 칠하기는 책상 모양 모듈(desk-visual.js)의 진짜 함수를 쓴다 — 꾸미기 창이 따로 정하지 않는다 */
const DV_SRC = ["desk-visual.js","parts/character/desk-visual.js","app/parts/character/desk-visual.js"].map(read).find(Boolean) || '';
function deskColorFns(log, dv){
  const src = dv || DV_SRC, a = src.indexOf('function deskColorMats(seat){'), b = src.indexOf('\nreturn {', a);
  if(a < 0 || b < 0) return null;
  return new Function('_setDeskMatColor', src.slice(a, b) + '\nreturn { deskColorMats, applyDeskColor };')((m, c) => { log.color.push([m, c]); });
}
function deskTab(mod, dv){
  const a = mod.indexOf('function _wdApplyDeskChange('), b = mod.indexOf('let wdRenderer=null', a);
  if(a < 0 || b < 0) return null;
  const log = { apply: [], layout: 0, save: 0, render: 0, pending: [], refresh: 0, scale: [], color: [], tune: 0, pos: [], gizmo: 0 };
  const prev = { next: null, isZero: (p) => !p || (!p.x && !p.y && !p.z), readPos: () => prev.next, resetPos: () => ({ x: 0, y: 0, z: 0 }), tune: () => { log.tune++; } };
  const dvf = deskColorFns(log, dv); if(!dvf) return null;
  const seat = { isMe: true, desk: { userData: {} }, charDef: { deskCatalogId: 'd1', deskGlb: 'G' } };
  const made = [];
  const el = () => { const e = { style: {}, classList: { add(){} }, children: [], appendChild(c){ this.children.push(c); return c; }, set innerHTML(v){}, textContent: '' }; made.push(e); return e; };
  const byId = (id) => made.filter(e => e.id === id).pop() || null;
  const cards = [];
  const env = {
    NO_DESK_ID: '__no_desk__', DEFAULT_DESK_OVERRIDE_ID: '__default_desk__', DESK_LICENSE_HOLD: () => 'hold', DESK_SCALE_DEFAULT: () => 0.2, DESK_SCALE_MIN: () => 0.05, DESK_SCALE_MAX: () => 0.3,
    findMySeat: () => seat, wdDraftDef: null, _wdLicenseDesks: () => [{ id: 'L1', name: '전용', glb: 'LG' }],
    swThumb: (label, on, icon) => { const c = el(); c.label = label; c.on = on; c.icon = icon; cards.push(c); return c; },
    applyDeskCatalogRefToSeat: (s, d) => { log.apply.push(d.deskCatalogId); return new Promise((r) => log.pending.push(r)); },
    setDeskScale: (d, sc, lx) => { log.scale.push([sc, lx]); }, deskColorMats: dvf.deskColorMats, applyDeskColor: dvf.applyDeskColor, clampDeskScale: (v) => v,
    deskPreview: prev, setDeskPos: (d, p) => { log.pos.push(p ? JSON.stringify(p) : null); }, currentWdTab: '__desk__', WD_DESK_TAB: () => '__desk__', updateWdGizmoForActivePanel: () => { log.gizmo++; },
    saveSlots: () => { log.save++; }, Presence: () => ({ active: () => false }), refreshWdPreviewChar: () => { log.refresh++; }, layoutSeats: () => { log.layout++; }, renderWardrobe: () => { log.render++; },
    openAssetImport: () => {}, applyDeskDotThumb: () => {}, resolveCatalogGlb: async () => {}, TwErrorCodes: { notify(){} }, document: { createElement: el, getElementById: byId },
  };
  const names = Object.keys(env);
  const f = new Function(...names, mod.slice(a, b) + '\nreturn { renderWdDeskSection, _wdDeskDragged, _wdDeskDropped, _wdDeskTabOn };');
  const fns = f(...names.map(n => env[n])); const render = fns.renderWdDeskSection;
  const settle = async () => { log.pending.splice(0).forEach((r) => r()); await tick(); await tick(); };
  return { render, seat, log, cards, el, settle, byId, made, prev, fns, again(){ cards.length = 0; render(el()); } };
}
(async () => {
  await _part43;   // 4절이 끝난 뒤
  const T = deskTab(MOD);
  chk(!!T, '책상 탭 함수를 떼어 냈다(_wdApplyDeskChange · renderWdDeskSection)');
  if(T){
    T.render(T.el());
    const nd = T.cards.find(c => c.label === '책상 없음');
    chk(nd && T.cards[0].label === '기본 책상' && T.cards[1] === nd && nd.on === false && nd.icon === '🚫', '«기본 책상» 바로 뒤에 «책상 없음» 칸 · 다른 책상을 쓰면 꺼짐');
    nd.onclick(); await tick();
    chk(T.seat.charDef.deskCatalogId === '__no_desk__' && T.seat.charDef.deskGlb === null && T.log.apply[0] === '__no_desk__' && T.log.save === 1 && T.log.render === 1 && T.log.layout === 0,
      '  누르면 — def 에 예약 id · GLB 비움 · 좌석 책상 다시 그림 · 저장 · 창 다시 그림 · 그리기가 끝나기 전엔 좌석 줄을 안 잡는다');
    await T.settle();
    chk(T.log.layout === 1, '  책상을 다 그린 뒤 좌석 줄을 한 번 다시 잡는다');
    T.again();
    const nd2 = T.cards.find(c => c.label === '책상 없음');
    chk(nd2.on === true && T.cards[0].on === false, '  다시 그리면 «책상 없음» 만 켜짐');
    nd2.onclick(); await T.settle();
    chk(T.log.apply.length === 1 && T.log.layout === 1, '  이미 책상 없음이면 다시 눌러도 아무 일 없음');
    T.cards[0].onclick(); await tick();
    chk(T.seat.charDef.deskCatalogId === null && T.log.apply[1] === null && T.log.layout === 1, '  «기본 책상» — def 그대로 넘긴다(교체본 갈래는 deskBodyPlan) · 교체본 GLB 를 푸는 동안은 좌석 줄을 안 잡고');
    await T.settle();
    chk(T.log.layout === 2, '    다 그린 뒤 한 번 잡는다');
    T.again(); await T.cards.find(c => c.label === '전용').onclick(); await tick();
    chk(T.seat.charDef.deskCatalogId === 'L1' && T.log.layout === 2, '  전용 책상 카드도 그리기가 끝나기 전엔 안 잡고');
    await T.settle();
    chk(T.log.layout === 3, '    다 그린 뒤 한 번 잡는다(책상 없음 → 진짜 책상의 큰 폭 차이)');
  }
  /* mutation test — 그리기를 안 기다리고 바로 잡으면(옛 순서) · 전용 책상 카드가 안 잡으면 위 판정이 빨강 */
  const early = deskTab(MOD.replace('if(relayout) Promise.resolve(drawn).catch(()=>{}).then(()=>layoutSeats());', 'if(relayout) layoutSeats();'));
  let caught = false;
  if(early){ early.render(early.el()); early.cards.find(c => c.label === '책상 없음').onclick(); await tick(); caught = early.log.layout === 1; }
  chk(caught, '  mutation test — 그리기가 끝나기 전에 좌석 줄을 잡으면 잡힌다');
  const noLic = deskTab(MOD.replace('_wdApplyDeskChange(d=>{ d.deskCatalogId=rec.id; d.deskGlb=null; }, true);', '_wdApplyDeskChange(d=>{ d.deskCatalogId=rec.id; d.deskGlb=null; });'));
  caught = false;
  if(noLic){ noLic.render(noLic.el()); await noLic.cards.find(c => c.label === '전용').onclick(); await noLic.settle(); caught = noLic.log.layout === 0; }
  chk(caught, '  mutation test — 전용 책상 카드가 좌석 줄을 안 잡으면 잡힌다');
  say('── 5-2. 동작 — 책상 색 칸 보이기 · 색 · 크기 · 길이 조절이 책상을 다시 그리지 않는다');
  const tuneRows = async (mod, dv) => {
    const r = [], t = (ok, msg) => r.push([!!ok, msg]);
    const shown = (T) => { T.again(); const row = T.byId('wdDeskColorRow'); return !!row && /^display:flex;/.test(row.style.cssText); };
    let T = deskTab(mod, dv); if(!T){ t(false, '책상 탭 함수를 못 뗌'); return r; }
    t(shown(T) === false, '★ 색 받는 재질이 없는 책상(_col 메쉬 없음 · 내장 재질 없음) — «책상 색» 칸을 숨긴다');
    T.seat.desk.userData.customMats = []; t(shown(T) === false, '  GLB 책상인데 _col 메쉬가 0개 — 숨김');
    T.seat.desk.userData.customMats = ['m1', 'm2']; t(shown(T) === true, '  _col 메쉬가 있는 GLB 책상 — 보임');
    T.seat.desk.userData.customMats = null; T.seat.deskMat = 'base'; t(shown(T) === true, '  내장 기본 책상(deskMat) — 보임');
    T.seat.desk.userData.noDesk = true; t(shown(T) === false, '  «책상 없음» — 숨김');
    T.seat.desk.userData.noDesk = false; T.seat.deskMat = null; T.seat.desk.userData.customMats = ['m1', 'm2'];
    T.again();
    t(T.made.some(e => e.className === 'wd-desk-grid') && !T.made.some(e => e.className === 'wd-grid'), '책상 섬네일 줄은 wd-desk-grid(3등분 wd-grid 아님)');
    const col = T.byId('wdDeskColor'), sc = T.byId('wdDeskScale'), len = T.byId('wdDeskLenX');
    const a0 = T.log.apply.length, s0 = T.log.save;
    for(let i = 0; i < 30; i++){ col.value = '#0000' + (10 + i); col.oninput(); }
    t(T.log.apply.length === a0 && T.log.refresh === 0, '★ 색 고르기 창을 끄는 동안(input 30번) 책상 GLB 를 다시 그리지 않고 미리보기도 다시 만들지 않는다');
    t(T.log.color.length === 60 && T.log.color[59][0] === 'm2' && T.log.color[59][1] === '#000039' && T.seat.charDef.deskColor === '#000039', '  색은 색 받는 재질마다 바로 바뀐다 · def 에 적힌다');
    t(T.log.save === s0 + 30, '  저장은 예전처럼 바뀔 때마다');
    col.onchange();
    t(T.log.refresh === 1 && T.log.apply.length === a0, '  놓으면(change) 미리보기를 한 번 다시 그린다');
    sc.value = '0.25'; sc.oninput(); len.value = '1.5'; len.oninput();
    t(T.log.apply.length === a0 && T.log.refresh === 1 && T.seat.charDef.deskScale === 0.25 && T.seat.charDef.deskLenX === 1.5 && JSON.stringify(T.log.scale.slice(-1)[0]) === '[0.25,1.5]', '★ 크기 · 길이 슬라이더도 책상을 다시 그리지 않고 크기만 바꾼다');
    sc.onchange(); t(T.log.refresh === 2, '  슬라이더를 놓으면 미리보기 한 번');
    /* 책상을 바꾸면 다 그린 뒤 색 칸을 다시 맞춘다 */
    const row = T.byId('wdDeskColorRow');
    T.seat.desk.userData.customMats = null; T.cards[0].onclick(); await T.settle();
    t(row.style.display === 'none', '★ 책상을 바꾸면 다 그린 뒤 색 칸을 다시 맞춘다(색 없는 책상으로 → 숨김)');
    t(T.log.tune >= 31, '색 · 크기 · 길이 input 마다 미리보기의 책상 몸도 값만 맞춘다(deskPreview.tune)');
    /* 🪑 책상 위치 — 미리보기 손잡이를 끄는 동안 · 놓을 때 · [위치 초기화] */
    T = deskTab(mod, dv); T.again();
    const s1 = T.log.save, l1 = T.log.layout;
    T.prev.next = { x: 0.3, y: 0, z: -0.1 }; T.fns._wdDeskDragged();
    t(JSON.stringify(T.seat.charDef.deskPos) === '{"x":0.3,"y":0,"z":-0.1}' && T.log.pos.slice(-1)[0] === '{"x":0.3,"y":0,"z":-0.1}' && T.log.save === s1 && T.log.layout === l1, '★ 손잡이를 끄는 동안 — def.deskPos · 내 좌석 책상만 옮긴다(저장 · 좌석 줄은 아직)');
    T.fns._wdDeskDropped();
    t(T.log.save === s1 + 1 && T.log.layout === l1 + 1, '★ 놓으면 저장 · 좌석 줄을 한 번 다시 잡는다');
    T.prev.next = { x: 0, y: 0, z: 0 }; T.fns._wdDeskDropped();
    t(!('deskPos' in T.seat.charDef) && T.log.pos.slice(-1)[0] === null, '  0,0,0 으로 놓으면 deskPos 칸을 지운다(생성기 저장과 같은 모양)');
    T.prev.next = { x: 0.5, y: 0.1, z: 0 }; T.fns._wdDeskDropped();
    const rs = T.byId('wdDeskPosReset'); const s2 = T.log.save, g2 = T.log.gizmo;
    t(!!rs && typeof rs.onclick === 'function', '책상 탭에 [위치 초기화] 버튼이 있다');
    if(rs && rs.onclick) rs.onclick();
    t(!('deskPos' in T.seat.charDef) && T.log.save === s2 + 1 && T.log.gizmo === g2 + 1, '★ [위치 초기화] — deskPos 지움 · 저장 · 손잡이도 제자리로');
    T.prev.next = null; const p0 = T.log.pos.length; T.fns._wdDeskDragged();
    t(T.log.pos.length === p0, '  미리보기에 책상 몸이 없으면(readPos null) 아무것도 안 한다');
    return r;
  };
  (await tuneRows(MOD)).forEach(([ok, msg]) => chk(ok, msg));
  { const reds = async (m, dv) => { try{ return (await tuneRows(m, dv)).filter(([ok]) => !ok).length; }catch(_){ return 99; } };
    const M = [
      ['색 input 마다 책상을 다시 그림', MOD.replace('inColor.oninput=()=>{ _wdTuneDesk(', 'inColor.oninput=()=>{ _wdApplyDeskChange(')],
      ['크기 input 마다 책상을 다시 그림', MOD.replace('v=>{ _wdTuneDesk(d=>{ d.deskScale=clampDeskScale(v); }); }', 'v=>{ _wdApplyDeskChange(d=>{ d.deskScale=clampDeskScale(v); }); }')],
      ['색 칸을 늘 보임', MOD.replace("(deskColorMats(seat).length?'flex':'none')", "'flex'")],
      ['놓아도 미리보기를 안 그림', MOD.replace('inColor.onchange=()=>{ refreshWdPreviewChar(); };', '')],
      ['책상을 바꿔도 색 칸을 안 맞춤', MOD.replace('.then(()=>_wdSyncDeskColorRow(seat));', '.then(()=>{});')],
      ['섬네일 줄이 3등분', MOD.replace("grid.className='wd-desk-grid';", "grid.className='wd-grid';")],
      ['끄는 동안마다 저장', MOD.replace('function _wdDeskDragged(){ _wdSetDeskPos(deskPreview.readPos()); }', 'function _wdDeskDragged(){ _wdDeskDropped(); }')],
      ['놓아도 저장을 안 함', MOD.replace('  _wdCommitDesk(seat, seat.charDef);\n  layoutSeats();   // 좌우로 밀었으면 좌석 간격을 다시 잡는다', '')],
      ['0 이어도 칸을 남김', MOD.replace('if(deskPreview.isZero(pos)) delete seat.charDef.deskPos; else seat.charDef.deskPos = pos;', 'seat.charDef.deskPos = pos;')],
      ['조절이 미리보기 몸을 안 맞춤', MOD.replace('  deskPreview.tune(def);\n', '')],
    ];
    for(const [name, m] of M) chk(m !== MOD && (await reds(m)) > 0, '  mutation test — ' + name + ' → 빨강');
    const DM = [
      ['책상 없음에도 색 재질', DV_SRC.replace('if(!d || !d.userData || d.userData.noDesk) return [];', 'if(!d || !d.userData) return [];')],
      ['내장 기본 책상 재질을 안 봄', DV_SRC.replace('return seat.deskMat ? [seat.deskMat] : [];', 'return [];')],
      ['칠하기가 재질을 안 칠함', DV_SRC.replace('deskColorMats(seat).forEach(m=>_setDeskMatColor(m, color));', '')],
    ];
    for(const [name, dv] of DM) chk(dv !== DV_SRC && (await reds(MOD, dv)) > 0, '  mutation test(desk-visual) — ' + name + ' → 빨강');
  }
  say('── 5. 닫힌 미리보기 창은 rAF 를 걸지 않는다 — 열리면 다음 rAF 에 다시(가짜 rAF · 가짜 MutationObserver)');
  const sleepRows = (mod) => {
    const r = [], t = (ok, msg) => r.push([!!ok, msg]);
    const st = { q: [], obs: [], cls: new Set() };
    const MO = class { constructor(fn){ this.fn = fn; } observe(el, o){ if(el === panel && o && o.attributeFilter && o.attributeFilter.includes('class')) st.obs.push(this.fn); } disconnect(){} };
    const any = anything();
    const panelCls = { contains: (c) => st.cls.has(c), add(){}, remove(){}, toggle(){} };
    const panel = new Proxy({}, { get: (o, k) => k === 'classList' ? panelCls : any, set: () => true });
    const doc = new Proxy({}, { get: (o, k) => k === 'getElementById' ? ((id) => id === 'wdPreviewPanel' ? panel : any) : any });
    const flip = (on) => { on ? st.cls.add('on') : st.cls.delete('on'); st.obs.forEach(f => f([])); };
    const step = (n) => { for(let i = 0; i < n; i++){ const q = st.q; st.q = []; q.forEach(f => f(i)); } };
    const G = (() => { const w = { MutationObserver: MO }; new Function('window', 'module', GATE_SRC)(w, undefined); return w.TwIdleGate; })();
    try{ build(mod, { document: doc, requestAnimationFrame: (f) => { st.q.push(f); return st.q.length; }, TwIdleGate: G }); }
    catch(e){ t(false, '가짜 미리보기 만들기 — ' + String(e.message || e).slice(0, 80)); return r; }
    t(st.q.length === 0, '★ 닫힌 채 만들면 rAF 를 걸지 않는다(예전: 주사율마다 깨어나 클래스만 봄)');
    step(600);
    t(st.q.length === 0, '  닫힌 10초 동안 그대로');
    flip(true);
    t(st.q.length === 1, '★ 열리면(class 변화) 그 자리에서 rAF 하나 — 다음 장에 바로 그린다');
    step(60);
    t(st.q.length === 1, '  열려 있는 동안은 매 rAF 다시 건다');
    flip(false); step(1);
    t(st.q.length === 0, '★ 닫히면 다음 rAF 에서 멈춘다');
    flip(true); flip(true);
    t(st.q.length === 1, '  다시 열어도 반복은 한 벌');
    return r;
  };
  sleepRows(MOD).forEach(([ok, msg]) => chk(ok, msg));
  for(const [nm, m2] of [
    ['닫혀도 계속 rAF', MOD.replace("isOn: ()=>p.classList.contains('on'),", 'isOn: ()=>true,')],
    ['열려도 안 깨움', MOD.replace('TwIdleGate.onClassChange(p, ()=>loop.wake());', '')],
  ]){
    let r2; try{ r2 = sleepRows(m2); }catch(_){ r2 = [[false, '던짐']]; }
    chk(m2 !== MOD && r2.some(([ok]) => !ok), '  mutation test: ' + nm + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
  }
  say('── 6. 미리보기 그림판 크기 — 캔버스 크기가 바뀌면 한 곳(ResizeObserver)에서 그림판 · 카메라 비율을 맞추고 바로 그린다');
  const sizeRows = (mod) => {
    const r = [], t = (ok, msg) => r.push([!!ok, msg]);
    const any = anything();
    const canvas = new Proxy({ clientWidth: 316, clientHeight: 400 }, { get: (o, k) => k in o ? o[k] : any, set: (o, k, v) => { o[k] = v; return true; } });
    const ros = [], log = { size: [], render: 0 };
    class RO{ constructor(fn){ this.fn = fn; } observe(el){ ros.push({ el, fn: this.fn }); } disconnect(){} }
    const renderer = { setPixelRatio(){}, setSize(w, h){ log.size.push(w + 'x' + h); }, render(){ log.render++; }, domElement: any };
    let cam = null;
    class Cam{ constructor(){ cam = this; this.aspect = 1; } updateProjectionMatrix(){ this.proj = this.aspect; } }
    const THREE = new Proxy({ PerspectiveCamera: Cam }, { get: (o, k) => k in o ? o[k] : any });
    const doc = new Proxy({}, { get: (o, k) => k === 'getElementById' ? ((id) => id === 'wdPreviewCanvas' ? canvas : any) : any });
    const keep = [globalThis.TwGlContext, globalThis.devicePixelRatio];
    globalThis.TwGlContext = { make: () => renderer }; globalThis.devicePixelRatio = 1;
    try{
      const m = build(mod, { document: doc, THREE, ResizeObserver: RO });
      /* 그림판은 처음 미리보기를 그릴 때 만든다(동기 앞부분) — 뒤의 await 는 가짜 위에서 풀리지 않으니 기다리지 않는다 */
      try{ m.refreshWdPreviewChar().catch(() => {}); }catch(_){}
    }catch(e){ t(false, '가짜 미리보기 만들기 — ' + String(e.message || e).slice(0, 80)); return r; }
    finally{ [globalThis.TwGlContext, globalThis.devicePixelRatio] = keep; }
    const ro = ros.find(o => o.el === canvas);
    t(ro, '그림판을 만들면 캔버스에 ResizeObserver 를 건다');
    t(log.size[log.size.length - 1] === '316x400' && cam && cam.proj === 316 / 400, '만들 때 캔버스 크기로 그림판 · 카메라 비율을 맞춘다');
    if(!ro) return r;
    canvas.clientHeight = 300; const n = log.render; ro.fn([]);
    t(log.size[log.size.length - 1] === '316x300' && cam.proj === 316 / 300, '★ 캔버스가 줄면(아래 줄이 생김) 그림판 · 카메라 비율을 다시 맞춘다 — 캐릭터가 늘어나 보이지 않는다');
    t(log.render > n, '  맞춘 뒤 바로 그린다(크기를 바꾸면 그림판이 지워져 다음 장까지 비어 보인다)');
    canvas.clientHeight = 420; ro.fn([]);
    t(log.size[log.size.length - 1] === '316x420' && cam.proj === 316 / 420, '  캔버스가 다시 늘어도 맞춘다');
    return r;
  };
  sizeRows(MOD).forEach(([ok, msg]) => chk(ok, msg));
  chk((strip(MOD).match(/wdRenderer\.setSize\(/g) || []).length === 1, '그림판 크기를 바꾸는 곳은 sizeWdPreview 하나(줄을 켜고 끄는 곳마다 맞추지 않는다)');
  for(const [nm, m2] of [
    ['캔버스를 안 봄', MOD.replace('  new ResizeObserver(()=>{ sizeWdPreview(); wdPreviewLoop(); }).observe(canvas);\n', '')],
    ['맞춘 뒤 안 그림', MOD.replace('new ResizeObserver(()=>{ sizeWdPreview(); wdPreviewLoop(); })', 'new ResizeObserver(()=>{ sizeWdPreview(); })')],
    ['비율을 안 맞춤', MOD.replace('wdCam.aspect=w/h; wdCam.updateProjectionMatrix();', 'wdCam.updateProjectionMatrix();')],
  ]){
    let r2; try{ r2 = sizeRows(m2); }catch(_){ r2 = [[false, '던짐']]; }
    chk(m2 !== MOD && r2.some(([ok]) => !ok), '  mutation test: ' + nm + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
  }
  /* ── 7. 무늬 파츠(색조 모드) 밝기 슬라이더 — 하한이 높으면 검은색에 못 닿는다(짙은 회색에서 멈춤).
     진짜 buildColorRows 를 가짜 DOM 위에서 불러 그려진 슬라이더의 min · max 를 본다. */
  say('── 7. 색조 모드 밝기 슬라이더 범위');
  const toneRows = (mod) => {
    const r = [], t = (ok, msg) => r.push([!!ok, msg]);
    const made = [];
    const el = () => { const e = { className: '', innerHTML: '', style: {}, children: [], appendChild(c){ this.children.push(c); return c; }, querySelector(){ return el(); }, addEventListener(){} }; made.push(e); return e; };
    const doc = new Proxy({ createElement: () => el() }, { get: (o, k) => (k in o ? o[k] : anything()) });
    const src = mod.replace('return {\n  ORBIT_DRAG_DIR,', 'return {\n  __buildColorRows: buildColorRows,\n  ORBIT_DRAG_DIR,');
    const keep = globalThis.TwSafeHtml; globalThis.TwSafeHtml = { cssColor: (c) => String(c), safeUrl: () => '' };
    try{
      const out = build(src, { document: doc });
      if(typeof out.__buildColorRows !== 'function'){ t(false, 'buildColorRows 를 못 꺼냄'); return r; }
      const mesh = anything();
      out.__buildColorRows('top', { color: {} }, { userData: { colorGroups: { col1: [mesh] } } }, () => {});
      const html = made.map((e) => e.innerHTML).join('\n');
      const m = html.match(/<span class="wd-adj-lab">밝기<\/span><input type="range" min="(\d+)" max="(\d+)"/);
      t(!!m, '색조 모드에 밝기 슬라이더가 그려진다');
      t(m && m[1] === '5', '★ 밝기 하한 5% — 검은색 가까이까지 내려간다' + (m ? ' (min=' + m[1] + ')' : ''));
      t(m && m[2] === '160', '밝기 상한 160% 그대로' + (m ? ' (max=' + m[2] + ')' : ''));
      t(out.WD_TONE_V_RANGE && out.WD_TONE_V_RANGE.min === 5 && out.WD_TONE_V_RANGE.max === 160 && Object.isFrozen(out.WD_TONE_V_RANGE), '내놓는 범위 { min: 5, max: 160 } · 고칠 수 없음');
    }catch(e){ t(false, '던짐 — ' + String(e && e.message || e).slice(0, 80)); }
    finally{ globalThis.TwSafeHtml = keep; }
    return r;
  };
  toneRows(MOD).forEach(([ok, msg]) => chk(ok, msg));
  for(const [nm, m2] of [
    ['하한을 옛 40 으로', MOD.replace('Object.freeze({ min: 5, max: 160 })', 'Object.freeze({ min: 40, max: 160 })')],
    ['하한을 옛 10 으로', MOD.replace('Object.freeze({ min: 5, max: 160 })', 'Object.freeze({ min: 10, max: 160 })')],
    ['슬라이더가 상수를 안 씀', MOD.replace("mk('밝기', WD_TONE_V_RANGE.min, WD_TONE_V_RANGE.max,", "mk('밝기', 40, 160,")],
  ]){
    let r2; try{ r2 = toneRows(m2); }catch(_){ r2 = [[false, '던짐']]; }
    chk(m2 !== MOD && r2.some(([ok]) => !ok), '  mutation test: ' + nm + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
  }
  /* ── 8. 꾸미기 창을 닫으며 그리기 모드를 끝내다 던지면 — E-CHAR-28(파츠 그림) · 미리보기 커미션 몸을 못 풀면 — E-CHAR-30 */
  say('── 8. 닫으며 그림 저장 · 미리보기 커미션 몸 실패 — 오류 번호');
  const failRows = async (mod) => {
    const r = [], t = (ok, msg) => r.push([!!ok, msg]);
    const notes = [];
    const keep = [globalThis.TwErrorCodes, globalThis.TwGlContext, globalThis.devicePixelRatio];
    globalThis.TwErrorCodes = { notify: (c) => notes.push(c) };
    try{
      const pp = { _wdPic: { on: true }, exitWdPicMode: async () => { throw new Error('upload'); } };
      const m = build(mod, { deps: { partPaintMod: () => pp, findMySeat: () => null } });
      const ok = await m.commitWdDraft(true);
      t(ok === false && notes.join() === 'E-CHAR-28', '★ 그리기 모드를 끝내며 던지면 E-CHAR-28 한 번 · 커밋은 그대로 이어 간다');
      notes.length = 0;
      const any = anything();
      const canvas = new Proxy({ clientWidth: 316, clientHeight: 400 }, { get: (o, k) => k in o ? o[k] : any, set: (o, k, v) => { o[k] = v; return true; } });
      const doc = new Proxy({}, { get: (o, k) => k === 'getElementById' ? ((id) => id === 'wdPreviewCanvas' ? canvas : any) : any });
      globalThis.TwGlContext = { make: () => any }; globalThis.devicePixelRatio = 1;
      const seat = { charDef: { isCommission: true, commGlb: 'C', equippedParts: {}, partXfMemory: {} } };
      const cs = { bad: true };
      const fo = mkFailOnce((c) => notes.push(c));
      const m2 = build(mod, { document: doc, deps: { glbFailOnce: fo, findMySeat: () => seat, getCommissionScene: async () => { if(cs.bad) throw new Error('bad glb'); return { scene: true }; } } });
      const refresh = async () => { try{ m2.refreshWdPreviewChar().catch(() => {}); }catch(_){} await new Promise(res => setTimeout(res, 10)); };   // 뒤의 await 는 가짜 위에서 안 풀린다 — 실패 알림까지만 기다린다
      await refresh();
      t(notes.join() === 'E-CHAR-30', '★ 미리보기 커미션 몸 GLB 를 못 풀면 E-CHAR-30');
      await refresh(); await refresh();
      t(notes.join() === 'E-CHAR-30', '★ 꾸미기를 고쳐 미리보기를 다시 그려도 같은 몸이면 한 번');
      cs.bad = false; await refresh(); cs.bad = true; await refresh();
      t(notes.join() === 'E-CHAR-30,E-CHAR-30', '  그 몸이 한 번 풀린 뒤 또 실패하면 다시 알린다');
      t(fo.fail(fo.glbKey('C'), null) === false && notes.length === 2, '  열쇠는 glbKey(commGlb) — 같은 인스턴스에서 같은 몸이면 다시 안 뜬다');
    }catch(e){ t(false, '던짐 — ' + String(e && e.message || e).slice(0, 80)); }
    finally{ [globalThis.TwErrorCodes, globalThis.TwGlContext, globalThis.devicePixelRatio] = keep; }
    return r;
  };
  (await failRows(MOD)).forEach(([ok, msg]) => chk(ok, msg));
  for(const [nm, m2] of [
    ['그림 저장 실패를 삼킴', MOD.replace("catch(e){ TwErrorCodes.notify('E-CHAR-28', e); }", 'catch(_){}')],
    ['커미션 몸 실패를 삼킴', MOD.replace("catch(e){ glbFailOnce.fail(ck, e); }", 'catch(e){}')],
    ['커미션 몸 실패를 인스턴스 없이 바로 띄움', MOD.replace("catch(e){ glbFailOnce.fail(ck, e); }", "catch(e){ TwErrorCodes.notify('E-CHAR-30', e); }")],
    ['커미션 몸이 풀려도 표시를 안 풂', MOD.replace(' glbFailOnce.ok(ck);', '')],
  ]){
    let r2; try{ r2 = await failRows(m2); }catch(_){ r2 = [[false, '던짐']]; }
    chk(m2 !== MOD && r2.some(([ok]) => !ok), '  mutation test: ' + nm + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
  }
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
