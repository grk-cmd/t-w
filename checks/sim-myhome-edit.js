/* ═══ 🏠 sim-myhome-edit.js — 마이홈 페이지 편집 묶음 · 👑 디자인 스튜디오 모듈 (2026-10-10 신설 · 앱 FSD 7-2) ═══════════
   app.js 의 마이홈 페이지 편집 묶음(옛 bindMyHomePage — 자동저장 · 프로필 사진 · 글 서식 · 새 스티커 붙이기 · 스티커 끌기 ·
   닉네임 · 게시글 제목 · 🎵 BGM · 바깥 배경 · 테마 · 👑 디자인 스튜디오 · 프리셋)을 parts/myhome/myhome-edit.js 로 옮겼다.
   동작은 그대로여야 한다 — 여기서는 «옮긴 것» 을 가짜 DOM 위에서 통째로 굴린다.
   ・1절: 만들 때 — 싣기만 하면 window.TwMyHomeEdit 뿐 · 만들면 window 고리 · BGM 창 구독 · renderMyHomeStickers 감싸기 ·
          app.js 뒤쪽 const(USER_NAME_MAX)는 만들 때 읽지 않는다 · DOM 이 없어도 서지 않는다
   ・2절: 자동저장 — 관람 중 · 받기 전이면 글 칸을 안 넘긴다 · 쓰면 글 두 칸을 상태 주인(myhome-store.js)에 넘기고 못 올린 고침을 한 번 보낸다(저장 · 실패 번호 · 계정 바뀜은 상태 주인 몫 — sim-myhome-store)
   ・3절: 프로필 사진 · 글 서식 툴바(굵게 · 링크 — http 만) · 색 팝업(HEX · 최근 색 · 초기화)
   ・4절: 새 스티커 붙이기 · 스티커 끌기(이동거리 · 창 안으로 · 놓으면 저장 · 관람 중 막힘) · [+ 스티커] 버튼을 가린 스티커는 버튼으로 통과 · 삭제 버튼에 저장 한 번 더
   ・5절: 닉네임 · 게시글 제목 인라인 편집 — Enter 저장 · Esc 취소 · 관람 중 막힘 · 길이 상한
   ・6절: 🎵 BGM — 등록 · 재생 · 일시정지 · 재개 · 지우기 · 창 주인 아닐 때 안 닫음 · 플레이리스트로 넘어감
   ・7절: 바깥 배경 · 테마 · [✎ 마이홈 수정] 분기(라이선스 → 디자인 스튜디오 · 아니면 메뉴) · 초기화
   ・8절: 👑 디자인 스튜디오 · 프리셋 — 창 열기(테마 주입) · 항목 · 프리셋 저장(색 · 그림) · 불러오기(두 번 · 색 · 그림 통째로) · 이름 · 칸별 그림 파일 · 전체 초기화 · 닫기
   (9절 app.js 배선 글자 찾기는 #1221 에서 걷었다, html 순서는 sim-firebase-left · smoke, 남은 정의는 sim-app-wiring, 고리판은 sim-myhome-hooks 가 본다)
   [실행] node checks/run.js sim-myhome-edit, 판정 줄은 맨 끝. */
'use strict';
globalThis.TwPersonName = require([__dirname, process.cwd()].flatMap(d => ['person-name.js', 'parts/shared/person-name.js', 'app/parts/shared/person-name.js'].map(p => require('path').join(d, p))).find(p => require('fs').existsSync(p)));   // 🏷️ 모듈이 부르는 이름 그리기 — 진짜 파일
globalThis.TwSafeHtml = require([__dirname, process.cwd()].flatMap(d => ['safe-html.js', 'parts/shared/safe-html.js', 'app/parts/shared/safe-html.js'].map(p => require('path').join(d, p))).find(p => require('fs').existsSync(p)));   // 🛡️ 모듈이 부르는 공용 씻기 — 진짜 파일
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0, done = false;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const need = ['myhome-edit.js', 'myhome-hooks.js', 'myhome-preset.js', 'myhome-sticker-rules.js', 'mh-bg-url.js', 'color-box.js'];
const SRC = {};
for(const f of need){ SRC[f] = read(f); if(SRC[f] == null){ say('  ? 원본 못 찾음 — ' + f); process.exit(2); } }
const MOD = SRC['myhome-edit.js'];

/* DOM 칸 — classList · style · 이벤트 · 자식 · 지우기는 진짜. querySelector 는 선택자마다 칸 하나(그 칸 안의 버튼 · 입력칸) */
function mkEl(env, tag, id){
  const cls = new Set(), L = {}, qs = {};
  const el = {
    tagName: String(tag || 'div').toUpperCase(), id: id || '', dataset: {}, title: '', value: '', files: [], disabled: false, onclick: null,
    children: [], parentNode: null, parentElement: null, _text: '', _html: '', _qsa: {}, _attr: {},
    style: { setProperty(k, v){ this[k] = v; }, removeProperty(k){ delete this[k]; } },
    get textContent(){ return this._text + this.children.map(c => c.textContent).join(''); },
    set textContent(v){ this._text = String(v); this.children = []; },
    get innerHTML(){ return this._html; },
    set innerHTML(v){ this._html = String(v); this.children = []; this._text = ''; },
    get className(){ return [...cls].join(' '); },
    set className(v){ cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => cls.add(c)); },
    classList: { add: (...a) => a.forEach(c => cls.add(c)), remove: (...a) => a.forEach(c => cls.delete(c)), contains: c => cls.has(c),
      toggle: (c, on) => { const v = on === undefined ? !cls.has(c) : !!on; v ? cls.add(c) : cls.delete(c); return v; } },
    appendChild(c){ c.parentNode = c.parentElement = el; el.children.push(c); if(c.id) env.els[c.id] = c; return c; },
    insertBefore(c, ref){ c.parentNode = c.parentElement = el; const i = el.children.indexOf(ref); el.children.splice(i < 0 ? el.children.length : i, 0, c); if(c.id) env.els[c.id] = c; return c; },
    remove(){ const p = el.parentNode; if(p){ const i = p.children.indexOf(el); if(i >= 0) p.children.splice(i, 1); } el.parentNode = el.parentElement = null; el._removed = true; if(el.id && env.els[el.id] === el) delete env.els[el.id]; },
    replaceWith(n){ const p = el.parentNode; if(p){ const i = p.children.indexOf(el); p.children[i] = n; n.parentNode = n.parentElement = p; } el.parentNode = null; },
    addEventListener(t, fn){ (L[t] = L[t] || []).push(fn); }, removeEventListener(t, fn){ L[t] = (L[t] || []).filter(f => f !== fn); }, _L: L,
    fire(t, ev){ const e = Object.assign({ preventDefault(){ e._pd = true; }, stopPropagation(){}, target: el }, ev || {}); (L[t] || []).slice().forEach(fn => fn(e)); return e; },
    click(){ env.clicks.push(el.id || el.className); el.fire('click'); if(el.onclick) return el.onclick({}); },
    focus(){ env.focused = el; }, select(){}, blur(){ el.fire('blur'); },
    contains(n){ for(let x = n; x; x = x.parentNode) if(x === el) return true; return false; },
    getBoundingClientRect: () => el._rect || { left: 100, top: 100, right: 140, bottom: 140, width: 40, height: 40 },
    querySelector(sel){ return qs[sel] || (qs[sel] = mkEl(env, 'div')); },
    querySelectorAll(sel){ return el._qsa[sel] || []; },
    closest(sel){ return el._closest ? el._closest(sel) : null; },
    getAttribute(k){ return k in el._attr ? el._attr[k] : null; }, setAttribute(k, v){ el._attr[k] = String(v); },
    setPointerCapture(){}, getContext: () => ({ fillRect(){}, createLinearGradient: () => ({ addColorStop(){} }), drawImage(){}, getImageData: () => ({ data: env.alpha ? [0, 0, 0, 10] : [0, 0, 0, 255] }) }),
    toDataURL: (t) => 'data:' + t + ';' + (env.bigPng && t === 'image/png' ? 'x'.repeat(200001) : 'ok'),
  };
  return el;
}

/* 👑 디자인 스튜디오 자식 창 — 따로 노는 문서 하나 */
function mkChildWin(env){
  const els = {};
  const cenv = { els, clicks: env.clicks };
  const body = mkEl(cenv, 'body');
  const tabs = ['home', 'friend', 'sched'].map(t => { const b = mkEl(cenv, 'button'); b.className = 'ds-tab'; b.dataset.dstab = t; return b; });
  const d = {
    html: '', body, defaultView: { innerWidth: 340, innerHeight: 580 },
    open(){ d.opened = true; }, write(h){ d.html += h; }, close(){ d.closedDoc = true; },
    getElementById: (id) => els[id] || (els[id] = mkEl(cenv, 'div', id)),
    createElement: (t) => mkEl(cenv, t),
    querySelectorAll: (sel) => sel === '.ds-tab' ? tabs : (sel === '.mh-color-pop' ? body.children.filter(c => c.className === 'mh-color-pop') : []),
    addEventListener(){}, removeEventListener(){},
  };
  const w = { document: d, closed: false, focused: 0, focus(){ w.focused++; }, close(){ w.closed = true; }, tabs };
  return w;
}

function mkEnv(opt){
  opt = opt || {};
  const env = {
    toasts: [], saves: [], saveRes: undefined, saveThrows: false, commitsName: [], renders: 0, origRenders: 0, page: 0, clicks: [], exec: [],
    prompts: [], promptAns: [], viewing: opt.viewing || null, loaded: opt.loaded !== false, homeUid: 'u1', uid: 'u1', setLoaded: [],
    dragDist: 0, dragSets: [], premium: !!opt.premium, admin: false, userName: '', nameMaxReady: !opt.lateConst, sticker: { open: 0, render: 0 },
    timers: [], docL: {}, els: {}, ls: {}, comp: [], compCb: {}, rt: [], uploads: [], opened: [], themeChild: [], watchedChild: [], tipChild: [], raf: [],
    data: Object.assign({ avatar: null, bio: '', postTitle: '', post: '', stickers: {}, bgm: null, bg: null, theme: null }, opt.data || {}),
  };
  /* 입력칸(편집 중에만 생기는 것)은 저절로 만들지 않는다 — «이미 편집 중» 판정이 그 칸이 있는지로 갈린다 */
  const DYN = new Set(['mhMyNameInput', 'mhPostTitleInput']);
  const byId = (id) => (opt.noDom ? null : (env.els[id] || (DYN.has(id) ? null : (env.els[id] = mkEl(env, 'div', id)))));
  env.$ = byId;
  /* 문서 전체에서 찾는 선택자 — 이 묶음이 쓰는 것만 */
  env.bar = mkEl(env, 'div'); env.bar.dataset.target = 'mhBioBox';
  env.bold = mkEl(env, 'button'); env.bold.dataset.cmd = 'bold';
  env.link = mkEl(env, 'button'); env.link.dataset.cmd = 'mhLink';
  env.fore = mkEl(env, 'button'); env.fore.dataset.cmd = 'foreColor';
  env.bar._qsa['button[data-cmd], select[data-cmd]'] = [env.bold, env.link, env.fore];
  env.mhTabs = ['home', 'friend', 'scheduler'].map(t => { const b = mkEl(env, 'button'); b.className = 'mh-tab'; b.dataset.tab = t; return b; });
  env.dels = [];
  env.body = mkEl(env, 'body');
  const sel = { removeAllRanges(){ env.rangeSet = 0; }, addRange(r){ env.rangeSet = r; }, rangeCount: 0, anchorNode: null, getRangeAt: () => ({ cloneRange: () => ({ saved: true }) }) };
  const comp = new Proxy({}, { get: (t, k) => {
    if(typeof k === 'symbol' || k === 'then') return undefined;
    if(opt.noCompanion) return undefined;
    if(k === 'onBgmClosed' || k === 'onBgmMode'){ return (cb) => { env.compCb[k] = cb; }; }
    if(k === 'pickImage') return async () => { env.comp.push(['pickImage']); return env.pickAns === undefined ? 'data:src' : env.pickAns; };
    return (...a) => { env.comp.push([k, ...a]); };
  } });
  /* 가짜 상태 주인 — 진짜(myhome-store.js)는 sim-myhome-store 가 본다. 여기서는 동작 함수가 불린 것을 «저장» 으로 세고 화면 값(env.data)을 그대로 고친다 */
  env.store = {
    page: () => env.data, canEdit: () => env.loaded && !env.viewing && !(env.ctx && env.ctx._mhPreviewMode), mine: () => ({ load: env.loaded ? 'ready' : 'idle' }), LOAD: { READY: 'ready' },
    setFields(map){ const m = JSON.parse(JSON.stringify(map || {})); if(!env.store.canEdit()) return Promise.resolve('locked'); if(Object.keys(m).length) env.saves.push(['setFields', m]); Object.assign(env.data, m); return Promise.resolve('ok'); },
    setField(k, v){ return env.store.setFields({ [k]: v }); },
    save(){ env.saveCalls = (env.saveCalls || 0) + 1; return Promise.resolve('ok'); },
    setAvatar(d){ env.saves.push(['setAvatar', d]); env.data.avatar = d; return Promise.resolve('ok'); },
    addSticker(img, o){ env.saves.push(['addSticker', img, o]); const sid = 'n' + env.saves.length; env.data.stickers = env.data.stickers || {}; env.data.stickers[sid] = Object.assign({ img: 'https://st/sticker' }, o); return Promise.resolve({ status: 'ok', sid }); },
    editSticker(sid, patch){ env.saves.push(['editSticker', sid, patch]); const s = (env.data.stickers || {})[sid]; if(s) Object.assign(s, patch); return Promise.resolve('ok'); },
    setDesign(d){ env.saves.push(['setDesign', JSON.parse(JSON.stringify(d))]); if(Object.prototype.hasOwnProperty.call(d, 'theme')) env.data.theme = d.theme && Object.keys(d.theme).length ? d.theme : null; if(d.presets) env.data.themePresets = d.presets; if(typeof d.presetCur === 'number') env.data.themePresetCur = d.presetCur; if(Object.prototype.hasOwnProperty.call(d, 'bg')) env.data.bg = d.bg; return Promise.resolve('ok'); },
    /* 👑 프리셋 한 칸 저장 · 적용 — 서버 몫(적용 규칙)은 sim-myhome-store 가 본다. 여기서는 그림 담은 칸을 통째로 얹는 것만 흉내 낸다 */
    savePreset(i, preset){ env.saves.push(['savePreset', i, JSON.parse(JSON.stringify(preset))]); if(env.presetStatus) return Promise.resolve(env.presetStatus); const a = Array.isArray(env.data.themePresets) ? env.data.themePresets : [null, null, null]; a[i] = JSON.parse(JSON.stringify(preset)); env.data.themePresets = a; return Promise.resolve('ok'); },
    applyPreset(i){ env.saves.push(['applyPreset', i]); if(env.presetStatus) return Promise.resolve(env.presetStatus); const p = env.data.themePresets[i]; env.data.theme = JSON.parse(JSON.stringify(p.theme)); env.data.bg = p.bg ? JSON.parse(JSON.stringify(p.bg)) : null; env.data.themePresetCur = i;
      if(p.page){ env.data.avatar = p.page.avatar; env.data.stickers = JSON.parse(JSON.stringify(p.page.stickers)); } return Promise.resolve('ok'); },
    resetBg(){ env.saves.push(['resetBg']); env.data.bg = null; env.data.theme = null; return Promise.resolve('ok'); },
    upload(key, url){ env.uploads.push([key]); return Promise.resolve({ status: env.uploadStatus || 'ok', url: 'https://st/' + String(key).replace(/[^\w]/g, '_') }); },
  };
  const ctx = {
    Math, JSON, String, Number, Array, Object, Boolean, Set, WeakMap, Date, parseInt, Error, Promise,
    console: { warn(){}, log(){}, error(){} },
    document: {
      getElementById: byId, body: env.body, defaultView: null,
      createElement: (t) => mkEl(env, t),
      createRange: () => ({ selectNodeContents(n){ this.n = n; }, collapse(){ this.c = true; } }),
      querySelectorAll: (s) => opt.noDom ? [] : (s === '.mh-rt-toolbar' ? [env.bar] : s === '.mh-tab' ? env.mhTabs : s === '.mh-sticker-del' ? env.dels
        : s === '.mh-color-pop' ? env.body.children.filter(c => c.className === 'mh-color-pop') : []),
      querySelector: (s) => { const m = /data-tab="(\w+)"/.exec(s); return m ? env.mhTabs.find(b => b.dataset.tab === m[1]) || null : null; },
      addEventListener: (t, fn) => { (env.docL[t] = env.docL[t] || []).push(fn); },
      removeEventListener: (t, fn) => { env.docL[t] = (env.docL[t] || []).filter(f => f !== fn); },
      execCommand: (c, ui, v) => { env.exec.push([c, v]); return true; },
    },
    setTimeout: (fn, ms) => { env.timers.push({ fn, ms }); return env.timers.length; },
    clearTimeout: (id) => { if(env.timers[id - 1]) env.timers[id - 1].fn = () => {}; },
    requestAnimationFrame: (fn) => { env.raf.push(fn); },
    getComputedStyle: () => ({ fontSize: '15px', fontWeight: '700' }),
    getSelection: () => sel,
    localStorage: { getItem: (k) => (k in env.ls ? env.ls[k] : null), setItem: (k, v) => { env.ls[k] = String(v); } },
    Image: function(){ const self = this; let s = ''; this.width = 800; this.height = 400;
      Object.defineProperty(this, 'src', { get: () => s, set: (v) => { s = v; if(self.onload) self.onload(); } }); },
    FileReader: function(){ this.readAsDataURL = (f) => { this.onload({ target: { result: 'data:file;' + f.name } }); }; },
    firebaseAPI: {
    },
    open: (u, name, feat) => { env.opened.push([name, feat]); if(opt.noWin) return null; env.child = mkChildWin(env); return env.child; },
    _mhPreviewMode: false,
  };
  ctx.companion = comp;
  ctx.window = ctx;
  ctx.document.defaultView = { innerWidth: 1600, innerHeight: 900 };
  ctx.innerWidth = 1600; ctx.innerHeight = 900;
  ctx.TwSafeHtml = globalThis.TwSafeHtml;
  ctx.TwPersonName = globalThis.TwPersonName; vm.createContext(ctx);
  vm.runInContext(SRC['myhome-hooks.js'], ctx, { filename: 'myhome-hooks.js' });   // 🪝 마이홈 고리판 — 편집 묶음이 만들 때 건다(순환 끊기 8)
  vm.runInContext(SRC['color-box.js'], ctx, { filename: 'color-box.js' });   // 색 상자 — 색 팝업이 열 때 부른다
  vm.runInContext(SRC['myhome-preset.js'], ctx, { filename: 'myhome-preset.js' });   // 👑 디자인 프리셋 규칙 — 편집 묶음이 만들 때 받는다
  vm.runInContext(SRC['mh-bg-url.js'], ctx, { filename: 'mh-bg-url.js' });   // 🖼️ 배경 그림 주소 규칙 — 편집 묶음이 만들 때 받는다
  vm.runInContext(SRC['myhome-sticker-rules.js'], ctx, { filename: 'myhome-sticker-rules.js' });   // 🔒 스티커 잠금 · 순서 규칙 — 편집 묶음이 만들 때 받는다
  vm.runInContext(opt.src || MOD, ctx, { filename: 'myhome-edit.js' });
  env.ctx = ctx;
  env.H = ctx.TwMyHomeHooks; env.K = ctx.TwMyHomeHooks.HOOK;
  env.origRender = () => { env.origRenders++; };
  env.curRender = env.origRender;
  env.mk = () => ctx.TwMyHomeEdit.createMyHomeEdit({
    myhomeEditAccountStore: { get: (k) => (k in env.ls ? env.ls[k] : null), set: (k, v) => { env.ls[k] = String(v); return true; }, remove: (k) => { delete env.ls[k]; return true; } },   // 계정 칸(S-3d) — 최근 색
    toast: (m) => env.toasts.push(m),
    asyncPrompt: async (o) => { env.prompts.push(o); return env.promptAns.length ? env.promptAns.shift() : null; },
    renderMyHomePage: () => { env.page++; },
    renderMyHomeStickers: (...a) => env.curRender(...a),
    mhSaveRT: (el, max) => 'RT:' + el.id + ':' + max,
    mhUpdateRTCount: (id) => env.rt.push(id),
    mhClampStickerPos: (s) => { s.x = Math.max(0, Math.min(500, s.x || 0)); s.y = Math.max(0, Math.min(300, s.y || 0)); env.clamped = (env.clamped || 0) + 1; return s; },
    mhViewingDisplayName: () => '친구이름',
    mhPaintVisitUI: () => { env.visitUI = (env.visitUI || 0) + 1; },
    ytVideoId: (u) => { const m = /youtu\.?be[^/]*\/(?:watch\?v=)?([\w-]+)/.exec(u || ''); return m ? m[1] : null; },
    applyThemeToChildDoc: (d) => env.themeChild.push(d),
    watchMaintenanceInput: (d) => env.watchedChild.push(d),
    installMacTip: (d, w) => env.tipChild.push([d, w]),
    commitUserName: (v) => env.commitsName.push(v),
    getDisplayName: () => TwPersonName.shown(env.userName),
    getUserName: () => env.userName,
    getMyUserId: () => env.uid,
    myHomeData: () => env.data,
    mhViewingUserId: () => env.viewing,
    myhomeStore: env.store,
    mhStickerDragDist: () => env.dragDist,
    setMhStickerDragDist: (v) => { env.dragDist = v; env.dragSets.push(v); },
    isPremium: () => env.premium,
    isAdmin: () => env.admin,
    premiumBlocked: (locked) => { if(env.premiumUnknown){ env.toldUnknown = (env.toldUnknown || 0) + 1; return 'unknown'; } if(locked) locked(); return 'locked'; },   // 🔓 account-state.js premiumBlocked 흉내 — premiumUnknown 이면 서버가 아직 확인 전
    userNameMax: () => { if(!env.nameMaxReady) throw new ReferenceError("Cannot access 'USER_NAME_MAX' before initialization"); return 20; },
    myHomeSticker: { open: () => env.sticker.open++, render: () => env.sticker.render++ },
    stickerMax: 3, stickerImgMaxW: 400,
    dsImgMaxBgW: 1920, dsImgMaxBgH: 1080, dsImgMaxPanel: 800, dsImgQuality: 0.85,
  });
  env.runTimers = () => { const t = env.timers.splice(0); t.forEach(x => x.fn()); };
  env.saveCount = () => env.saves.length;
  return env;
}
const flush = () => new Promise(r => setImmediate(r));

(async () => {
const sec = async (t, fn) => { say(t); try{ await fn(); }catch(e){ chk(false, '예외 — ' + (e && e.stack || e).toString().split('\n').slice(0, 2).join(' / ')); } };

const HOOKS = ['commitMyHomePage', '_mhOpenColorPopup', '_mhBeginNameEdit', '_bgmDestroy', '_mhApplyBg', '_mhApplyTheme', '_mhDsClose'];
/* 🪝 고리판(myhome-hooks.js)에 거는 이름 — 다른 마이홈 파일 · 설정 패널 · 스티커사진이 부른다. CANCEL_NAME_EDIT 는 입력칸이 열릴 때만 */
const BOARD = ['COMMIT', 'APPLY_BG', 'APPLY_THEME', 'BGM_REFRESH', 'BGM_PLAYING', 'BGM_SET_PLAYING', 'BGM_DESTROY', 'DS_CLOSE'];
const RET = ['commit', 'openColorPopup', 'beginNameEdit', 'beginPostTitleEdit', 'bgmRefresh', 'bgmDestroy', 'applyBg', 'applyTheme', 'openDesignStudio', 'presets', 'presetSave', 'presetApply', 'presetRename'];

await sec('── 1. 만들 때', () => {
  const e = mkEnv({ lateConst: true });
  chk(typeof e.ctx.TwMyHomeEdit.createMyHomeEdit === 'function' && Object.keys(e.ctx.TwMyHomeEdit).join() === 'createMyHomeEdit', '싣기만 하면 window.TwMyHomeEdit(createMyHomeEdit) 하나뿐');
  chk(HOOKS.every(n => e.ctx[n] === undefined) && BOARD.every(k => !e.H.has(e.K[k])) && !Object.keys(e.els).length, '  싣기만 해서는 window 고리 · 고리판도 DOM 도 건드리지 않는다');
  let M = null, err = null; try{ M = e.mk(); }catch(x){ err = x; }
  chk(!!M && !err, '★ 만들 때 USER_NAME_MAX(app.js 에서 한참 뒤 const)를 읽지 않는다 — 값으로 받으면 TDZ 로 앱이 선다' + (err ? ' — ' + err.message : ''));
  chk(RET.every(n => typeof M[n] === 'function') && Object.keys(M).length === RET.length, '반환값 ' + RET.length + '개 — ' + RET.join(' · '));
  chk(HOOKS.every(n => typeof e.ctx[n] === 'function'), 'window 고리 ' + HOOKS.length + '개를 예전 이름 그대로 건다');
  chk(BOARD.every(k => e.H.has(e.K[k])) && !e.H.has(e.K.CANCEL_NAME_EDIT), '고리판에 ' + BOARD.length + '개를 건다(닉네임 취소는 입력칸이 열릴 때만)');
  chk(e.H.call(e.K.BGM_PLAYING) === false, '  고리판으로 물으면 같은 묶음이 답한다(처음엔 BGM 이 안 나는 중)');
  chk(e.ctx.commitMyHomePage === M.commit && e.ctx._mhApplyTheme === M.applyTheme && e.ctx._bgmDestroy === M.bgmDestroy && e.ctx._mhOpenColorPopup === M.openColorPopup, '  고리와 반환값은 같은 함수');
  chk(typeof e.compCb.onBgmClosed === 'function' && typeof e.compCb.onBgmMode === 'function', 'BGM 창 닫힘 · 주인 바뀜을 구독한다');
  chk(e.curRender === e.origRender && !e.wrapped, 'renderMyHomeStickers 는 감싸 다시 대입하지 않는다(스티커 삭제 저장은 상태 주인 removeSticker)');
  chk(typeof e.els.mhAvatarBig._L.click[0] === 'function' && e.els.mhBioBox._L.blur.length === 1 && e.els.mhPostBox._L.input.length === 1, '  사진 · 글 두 칸 · 툴바를 잇는다');
  const n = mkEnv({ noDom: true, noCompanion: true }); let ok = true; try{ n.mk(); }catch(x){ ok = x.message; }
  chk(ok === true, 'DOM · companion 이 없어도 만들 때 서지 않는다' + (ok === true ? '' : ' — ' + ok));
});

await sec('── 2. 자동저장', async () => {
  let e = mkEnv({ viewing: 'f1' }); let M = e.mk();
  await M.commit(false);
  chk(e.saveCount() === 0 && !e.toasts.length, '관람 중이면 조용히 안 쓴다(남의 홈이 내 홈을 덮지 않게)');
  e = mkEnv({ loaded: false }); M = e.mk();
  await M.commit(false); await M.commit(true);
  chk(e.saveCount() === 0 && !e.toasts.length, '받기 전이면 안 쓴다(상태 주인이 고치기를 잠근다 · 안내는 상태 주인 몫)');
  e = mkEnv(); M = e.mk();
  await M.commit(false);
  chk(e.saveCount() === 1 && e.saves[0][0] === 'setFields' && e.saves[0][1].bio === 'RT:mhBioBox:120' && e.saves[0][1].post === 'RT:mhPostBox:1000' && e.saveCalls === 1, '쓰면 소개글 120 · 게시글 1000 을 담아 상태 주인에 넘기고(setFields) 못 올린 고침을 한 번 보낸다(save)');
  chk(!e.toasts.length, '  화면은 «저장했어요» 를 띄우지 않는다(조용히 저장 · 실패는 상태 주인이 번호로 알림)');
  e = mkEnv({ viewing: 'f1' }); M = e.mk(); await M.commit(true);
  chk(e.saveCount() === 0, '  (구경 중엔 글 칸도 넘기지 않는다)');
  const g = mkEnv(); g.mk(); g.els.mhPostBox.fire('blur'); g.els.mhBioBox.fire('input'); await flush();
  chk(g.saveCount() === 1 && g.rt.join() === 'mhBioBox', '글 칸에서 벗어나면 조용히 저장 · 입력하면 글자 수');
});

await sec('── 3. 프로필 사진 · 글 서식 · 색 팝업', async () => {
  let e = mkEnv(); let M = e.mk();
  e.els.mhAvatarBig.fire('click');
  chk(e.clicks.includes('mhAvatarInput'), '사진 칸을 누르면 파일 고르기');
  e.els.mhAvatarInput.files = [{ name: 'a.png' }]; e.els.mhAvatarInput.fire('change'); await flush();
  chk(e.data.avatar === 'data:image/jpeg;ok' && e.page >= 1 && e.saveCount() === 1 && e.saves[0][0] === 'setAvatar', '알파 없는 사진은 JPEG · 다시 그림 · 상태 주인에 넘김(올린 주소만 저장하는 건 상태 주인 몫)');
  e.alpha = true; e.els.mhAvatarInput.fire('change'); await flush();
  chk(e.data.avatar === 'data:image/png;ok', '  투명이 있으면 PNG');
  chk(!e.toasts.includes('사진이 너무 커서 투명 배경은 유지하지 못했어요'), '  옛 200,000자 JPEG 되돌리기는 없다(서버가 PNG 도 받는다)');
  /* 툴바 */
  e.bold.fire('click'); await flush();
  chk(JSON.stringify(e.exec) === '[["bold",null]]' && e.focused === e.els.mhBioBox && e.rt.includes('mhBioBox'), '굵게 — 그 편집기에 명령 · 글자 수');
  const md = e.bold.fire('mousedown');
  chk(md._pd === true, '  버튼을 눌러도 편집기 포커스를 안 뺏는다');
  e.exec.length = 0; e.promptAns = ['javascript:alert(1)']; e.link.fire('click'); await flush(); await flush();
  e.promptAns = ['  https://a.b/x']; e.link.fire('click'); await flush(); await flush();
  e.promptAns = ['https://a.b/c  ']; e.link.fire('click'); await flush(); await flush();
  chk(JSON.stringify(e.exec) === '[["createLink","https://a.b/c"]]', '링크 — http(s) 로 시작할 때만(앞 공백도 거른다 — 옮기기 전 그대로) · 뒤 공백 걷음');
  /* 색 팝업 — 툴바 글자색 */
  e.exec.length = 0; e.fore.fire('click'); await flush();
  const pop = e.body.children.find(c => c.className === 'mh-color-pop');
  chk(!!pop && /data-c="#c0392b"/.test(pop.innerHTML) && /class="hex"/.test(pop.innerHTML), '글자색 — 팝업(팔레트 · HEX 칸)이 뜬다');
  const hex = pop.querySelector('.hex');
  hex.value = 'zz'; hex.fire('keydown', { key: 'Enter' });
  chk(hex.style.borderColor === '#c0392b' && !pop._removed, '  HEX 형식이 틀리면 테두리로 알리고 그대로');
  hex.value = '#AABBCC'; hex.fire('keydown', { key: 'Enter' });
  chk(JSON.stringify(e.exec.slice(-1)) === '[["foreColor","#aabbcc"]]' && pop._removed && e.ls['tw.mhRecentColors.foreColor'] === '["#aabbcc"]', '  HEX → 칠하고 최근 색에 넣고 닫힌다');
  e.fore.fire('click'); await flush();
  const pop2 = e.body.children.find(c => c.className === 'mh-color-pop');
  chk(/data-c="#aabbcc"/.test(pop2.querySelector('.recent').innerHTML), '  다음에 열면 최근 색 칸에 보인다');
  pop2.querySelector('.reset').fire('click');
  chk(JSON.stringify(e.exec.slice(-1)) === '[["foreColor","#444444"]]' && pop2._removed, '  초기화 — 소개글은 #444444 로');
  const got = [];
  const pop3 = M.openColorPopup(e.fore, 'theme', () => {}, () => {}) || e.body.children.find(c => c.className === 'mh-color-pop');
  const cv3 = pop3.querySelector('.free').children[0].children[0];
  chk(cv3.fire('mousedown')._pd === true && pop3.querySelector('.free').children[1].fire('mousedown')._pd === true, '  직접 선택 — 색 상자 · 막대를 눌러도 글 선택이 안 풀린다');
  M.openColorPopup(e.fore, 'theme', c => got.push(c), () => {});
  const pop4 = e.body.children.find(c => c.className === 'mh-color-pop'), cv4 = pop4.querySelector('.free').children[0].children[0];
  const r0 = e.ls['tw.mhRecentColors.theme'];
  cv4.fire('pointerdown', { clientX: 100, clientY: 100, pointerId: 1 });
  chk(got.join() === '#ffffff' && pop4.querySelector('.hex').value === 'ffffff' && !pop4._removed && e.ls['tw.mhRecentColors.theme'] === r0, '  끄는 동안 — 바로 칠하고 색 코드 칸도 따라오고 최근 색엔 안 넣는다');
  cv4.fire('pointerup');
  chk(got.length === 1 && JSON.parse(e.ls['tw.mhRecentColors.theme'])[0] === '#ffffff' && /#ffffff/.test(pop4.querySelector('.recent').innerHTML) && !pop4._removed, '  손을 떼면 — 최근 색에 넣고 팝업은 열려 있다');
  e.runTimers();
  chk((e.docL.mousedown || []).length >= 1, '  바깥을 누르면 닫히게 문서에 건다(한 박자 뒤)');
});

await sec('── 4. 새 스티커 · 스티커 끌기 · 삭제 저장', async () => {
  let e = mkEnv(); let M = e.mk();
  e.els.mhStickerAddBtn.fire('click');
  chk(e.sticker.open === 1, '[+ 스티커] — 관리 창(myhome-sticker.js)을 연다');
  e.els.stMgrAdd.onclick();
  chk(e.clicks.includes('mhStickerFileInput'), '관리 창 [＋ 새 스티커] — 파일 고르기');
  e.promptAns = ['  https://link.example  '];
  e.els.mhStickerFileInput.files = [{ name: 's.png' }]; e.els.mhStickerFileInput.fire('change'); await flush(); await flush();
  const ids = Object.keys(e.data.stickers);
  const s = e.data.stickers[ids[0]];
  const ad = e.saves.find(x => x[0] === 'addSticker');
  chk(ids.length === 1 && !!ad && ad[1] === 'data:image/png;ok' && ad[2].link === 'https://link.example' && ad[2].size === 1 && ad[2].w === 400 && ad[2].h === 200, '붙이기 — PNG 그림 · 링크 · 가로 400 으로 줄인 원본 비율을 상태 주인 addSticker 에 넘긴다(올리기 · 저장은 상태 주인)');
  chk(e.clamped === 1 && e.origRenders === 1 && e.saveCount() === 1 && e.sticker.render === 1, '  창 안으로 · 다시 그림(감싼 함수) · 저장 · 관리 창 목록');
  {
    const t = mkEnv(); t.mk();
    t.promptAns = ['  우리 집 강아지  '];
    t.els.mhStickerFileInput.files = [{ name: 't.png' }]; t.els.mhStickerFileInput.fire('change'); await flush(); await flush();
    chk(!t.saves.find(x => x[0] === 'addSticker') && t.toasts.includes('http:// 또는 https:// 로 시작하는 주소만 넣을 수 있어요') && /^클릭 시 이동할 링크 \(선택 · 비워두면 링크 없음\)/.test(t.prompts[0].message) && t.prompts[0].maxLength === 300, '★ 붙이기 — 새 링크가 주소가 아니면 거절 · 안 붙인다 · 0.12.3 안내 문구');
    const tu = mkEnv(); tu.mk(); tu.promptAns = [' https://a\u0000.b '];
    tu.els.mhStickerFileInput.files = [{ name: 'u.png' }]; tu.els.mhStickerFileInput.fire('change'); await flush(); await flush();
    const ua = tu.saves.find(x => x[0] === 'addSticker');
    chk(!!ua && ua[2].link === 'https://a.b', '  주소는 제어 문자 · 앞뒤 공백 빼고 붙인다');
    const tn = mkEnv(); tn.mk(); tn.promptAns = [null];
    tn.els.mhStickerFileInput.files = [{ name: 'n.png' }]; tn.els.mhStickerFileInput.fire('change'); await flush(); await flush();
    const na = tn.saves.find(x => x[0] === 'addSticker');
    chk(!!na && na[2].link === undefined, '  링크를 비우면(취소) 링크 없이 붙인다');
  }
  e.data.stickers = { a: {}, b: {}, c: {} }; e.clicks.length = 0; e.els.stMgrAdd.onclick();
  chk(e.toasts.includes('스티커는 최대 3개까지만 붙일 수 있어요') && !e.clicks.includes('mhStickerFileInput'), '  상한이면 안내만');
  /* 끌기 */
  e = mkEnv({ data: { stickers: { a: { x: 10, y: 10 } } } }); M = e.mk();
  const st = mkEl(e, 'div'); st.dataset.sid = 'a'; st._rect = { left: 110, top: 110 };
  const zone = e.els.mhStickerZone; zone._rect = { left: 100, top: 100, width: 600, height: 400 };
  e.els.mhStickerAddBtn._rect = { left: 600, top: 480, width: 60, height: 20 };   // [+ 스티커] 버튼은 끄는 자리와 떨어져 있다
  const tgt = { closest: (q) => q === '.mh-sticker' ? st : null };
  zone.fire('mousedown', { target: tgt, clientX: 120, clientY: 120 });
  chk(e.dragSets.join() === '0', '누르면 이동거리 0 부터(쓰는 함수)');
  (e.docL.mousemove || []).forEach(f => f({ clientX: 150, clientY: 130 }));
  (e.docL.mousemove || []).forEach(f => f({ clientX: 125, clientY: 121 }));
  chk(e.dragDist === 40 && e.dragSets.join() === '0,40,40', '  이동거리는 가장 멀리 간 값(읽는 함수 + 쓰는 함수)');
  chk(st.style.left === '15px' && st.style.top === '11px' && e.saveCount() === 0, '  끄는 동안은 화면 위치만 따라간다(저장 0)');
  (e.docL.mouseup || []).forEach(f => f({})); await flush();
  (e.docL.mouseup || []).forEach(f => f({})); await flush();
  chk(e.saveCount() === 1 && JSON.stringify(e.saves[0]) === JSON.stringify(['editSticker', 'a', { x: 15, y: 11 }]) && e.data.stickers.a.x === 15, '  놓으면 상태 주인에 자리만 한 번(끄는 중이 아니면 안 쓴다)');
  e.viewing = 'f1'; e.dragSets.length = 0;
  zone.fire('mousedown', { target: tgt, clientX: 120, clientY: 120 });
  e.ctx._mhPreviewMode = true; e.viewing = null; zone.fire('mousedown', { target: tgt, clientX: 120, clientY: 120 }); e.ctx._mhPreviewMode = false;
  chk(!e.dragSets.length, '관람 · 미리보기 중에는 못 끈다');
  e.data.stickers.a.locked = true; e.dragSets.length = 0;
  zone.fire('mousedown', { target: tgt, clientX: 120, clientY: 120 });
  chk(!e.dragSets.length, '★ 잠긴 스티커는 편집모드 밖 끌기로도 안 잡힌다(규칙 mhStickerRules.isLocked)');
  delete e.data.stickers.a.locked;
  /* [+ 스티커] 버튼을 가린 스티커 — 버튼 자리 왼쪽 클릭은 버튼으로(끌지 않음 · 스티커 링크 안 엶) */
  { const e = mkEnv({ data: { stickers: { a: { x: 10, y: 10 } } } }); e.mk();
  e.els.mhStickerAddBtn._rect = { left: 300, top: 300, width: 60, height: 20 };
  const st2 = mkEl(e, 'div'); st2.dataset.sid = 'a'; st2._rect = { left: 290, top: 290 };
  const tgt2 = { closest: (q) => q === '.mh-sticker' ? st2 : null };
  const z2 = e.els.mhStickerZone; z2._rect = { left: 100, top: 100, width: 600, height: 400 };
  let stopped = 0;
  z2.fire('mousedown', { target: tgt2, clientX: 310, clientY: 305, button: 0 });
  z2.fire('click', { target: tgt2, clientX: 310, clientY: 305, button: 0, stopPropagation(){ stopped++; } });
  chk(!e.dragSets.length && e.sticker.open === 1 && stopped === 1, '★ 버튼을 가린 스티커 — 버튼 자리를 누르면 관리 창이 열리고 끌지 않는다 · 스티커 링크로 안 간다');
  z2.fire('click', { target: tgt2, clientX: 310, clientY: 305, button: 2 });
  z2.fire('click', { target: tgt2, clientX: 200, clientY: 200, button: 0 });
  z2.fire('mousedown', { target: tgt2, clientX: 200, clientY: 200, button: 0 });
  chk(e.sticker.open === 1 && e.dragSets.join() === '0', '  버튼 밖 · 오른쪽 버튼은 그대로 스티커가 받는다');
  (e.docL.mousemove || []).forEach(f => f({ clientX: 310, clientY: 305 }));
  (e.docL.mouseup || []).forEach(f => f({})); await flush();
  z2.fire('click', { target: tgt2, clientX: 310, clientY: 305, button: 0 });
  chk(e.sticker.open === 1 && e.saveCount() === 1 && e.data.stickers.a.x !== 10, '★ 버튼 밖에서 잡아 버튼 위에서 놓으면 옮기기 — 관리 창 안 열림 · 저장');
  st2.classList.add('editing'); e.dragSets.length = 0;
  z2.fire('click', { target: tgt2, clientX: 310, clientY: 305, button: 0 });
  z2.fire('mousedown', { target: tgt2, clientX: 310, clientY: 305, button: 0 });
  chk(e.sticker.open === 1 && e.dragSets.join() === '0', '  편집 중인 스티커는 버튼 자리에서도 끌린다');
  (e.docL.mouseup || []).forEach(f => f({})); await flush();
  st2.classList.remove('editing'); e.els.mhStickerAddBtn._rect = { left: 0, top: 0, width: 0, height: 0 };
  z2.fire('click', { target: tgt2, clientX: 0, clientY: 0, button: 0 });
  chk(e.sticker.open === 1, '  숨긴 버튼(관람 중)은 통과하지 않는다');
  }
  /* mutation test — 누를 때 버튼 자리였는지 안 보면 «끌어 와 버튼 위에서 놓기» 가 관리 창을 연다 */
  const dropOnBtn = async (src) => {
    const e = mkEnv({ src, data: { stickers: { a: { x: 10, y: 10 } } } }); e.mk();
    e.els.mhStickerAddBtn._rect = { left: 300, top: 300, width: 60, height: 20 };
    const s3 = mkEl(e, 'div'); s3.dataset.sid = 'a'; s3._rect = { left: 190, top: 190 };
    const t3 = { closest: (q) => q === '.mh-sticker' ? s3 : null };
    const z3 = e.els.mhStickerZone; z3._rect = { left: 100, top: 100, width: 600, height: 400 };
    z3.fire('mousedown', { target: t3, clientX: 200, clientY: 200, button: 0 });
    (e.docL.mousemove || []).forEach(f => f({ clientX: 310, clientY: 305 }));
    (e.docL.mouseup || []).forEach(f => f({})); await flush();
    z3.fire('click', { target: t3, clientX: 310, clientY: 305, button: 0 });
    return e.sticker.open;
  };
  const brokeSrc = MOD.replace('if(e.button || !go || !passToAdd(e)) return;', 'if(e.button || !passToAdd(e)) return;');
  chk(await dropOnBtn() === 0 && brokeSrc !== MOD && await dropOnBtn(brokeSrc) === 1, '  mutation test — 누른 자리를 안 보면 놓기만으로 관리 창이 열린다(빨강)');
  /* mutation test, 끌기가 잠금을 안 보면 잠긴 스티커가 잡힌다 */
  const grabLocked = (src) => {
    const e = mkEnv({ src, data: { stickers: { a: { x: 10, y: 10, locked: true } } } }); e.mk();
    e.els.mhStickerAddBtn._rect = { left: 600, top: 480, width: 60, height: 20 };
    const s4 = mkEl(e, 'div'); s4.dataset.sid = 'a'; s4._rect = { left: 110, top: 110 };
    e.els.mhStickerZone._rect = { left: 100, top: 100, width: 600, height: 400 };
    e.els.mhStickerZone.fire('mousedown', { target: { closest: (q) => q === '.mh-sticker' ? s4 : null }, clientX: 120, clientY: 120 });
    return e.dragSets.length;
  };
  const LOCK_LINE = '      if(mhStickerRules.isLocked((_myHomeData().stickers||{})[el.dataset.sid])) return;';
  const noLock = MOD.replace(LOCK_LINE, '');
  chk(grabLocked() === 0 && noLock !== MOD && grabLocked(noLock) > 0, '  mutation test, 끌기에서 잠금 판정을 빼면 잠긴 스티커가 잡힌다(빨강)');
});

await sec('── 5. 닉네임 · 게시글 제목', async () => {
  let e = mkEnv({ lateConst: true }); let M = e.mk(); e.nameMaxReady = true;
  const nameEl = e.els.mhMyName; const row = mkEl(e, 'div'); row.appendChild(nameEl);
  chk(nameEl.title === '더블클릭해서 닉네임 수정' && nameEl.style.cursor === 'pointer', '닉네임 — 더블클릭 안내');
  nameEl.fire('dblclick');
  let inp = e.els.mhMyNameInput;
  chk(!!inp && inp.value === '' && inp.maxLength === 20 && inp.placeholder === '닉네임' && nameEl.style.display === 'none' && e.focused === inp, '★ 편집 — 이름이 없으면(\'\') 입력 필드는 빈칸(«이름 없음» 을 넣지 않는다) · 길이 상한은 열 때 읽는다(USER_NAME_MAX) · 이름표 숨김');
  chk(/font-size:15px;font-weight:700;/.test(inp.style.cssText), '  글씨 크기 · 굵기는 이름표를 실측해 따른다');
  chk(e.H.has(e.K.CANCEL_NAME_EDIT), '  밖에서 접는 길(고리판 CANCEL_NAME_EDIT)을 건다');
  M.beginNameEdit();
  chk(row.children.filter(c => c.id === 'mhMyNameInput').length === 1, '  이미 편집 중이면 또 안 연다');
  inp.value = '새이름'; inp.fire('keydown', { key: 'Enter' });
  chk(e.commitsName.join() === '새이름' && !e.els.mhMyNameInput && nameEl.style.display === '' && !e.H.has(e.K.CANCEL_NAME_EDIT) && e.visitUI === 1, 'Enter — 저장 · 입력칸 걷고 · 관람 화면 판정에 다시 묻는다');
  e.userName = '민지'; e.els.mhNameEditLink.fire('click', {});
  inp = e.els.mhMyNameInput;
  chk(inp && inp.value === '민지', '「수정」 링크도 같은 편집(정한 이름은 그대로 채움)');
  inp.fire('keydown', { key: 'Escape' });
  chk(e.commitsName.length === 1 && nameEl.textContent === '민지', '  Esc — 저장 안 함');
  M.beginNameEdit(); e.H.call(e.K.CANCEL_NAME_EDIT);
  chk(e.commitsName.length === 1 && !e.els.mhMyNameInput, '  CANCEL_NAME_EDIT — 저장 없이 접힌다');
  e.viewing = 'f1'; M.beginNameEdit();
  chk(!e.els.mhMyNameInput, '관람 중이면 안 열린다');
  e.viewing = null; e.ctx._mhPreviewMode = true; M.beginNameEdit(); e.ctx._mhPreviewMode = false;
  chk(!e.els.mhMyNameInput, '  미리보기 중에도');
  /* 게시글 제목 */
  const title = e.els.mhPostTitle; const trow = mkEl(e, 'div'); trow.appendChild(title);
  title.fire('dblclick');
  let ti = e.els.mhPostTitleInput;
  chk(!!ti && ti.maxLength === 30 && e.els.mhPostTitleEditBtn.style.display === 'none', '게시글 제목 — 더블클릭 편집 · 30자');
  ti.value = '  ' + '가'.repeat(40); ti.fire('keydown', { key: 'Enter' }); await flush();
  chk(e.data.postTitle === '가'.repeat(30) && title.textContent === e.data.postTitle && e.saveCount() === 1, '  Enter — 30자로 잘라 저장');
  e.els.mhPostTitleEditBtn.fire('click', {});
  ti = e.els.mhPostTitleInput; ti.value = '버림'; ti.fire('keydown', { key: 'Escape' }); await flush();
  chk(e.data.postTitle === '가'.repeat(30) && e.saveCount() === 1, '  ✏️ 버튼도 같은 편집 · Esc 취소');
  e.data.postTitle = ''; M.beginPostTitleEdit(); e.els.mhPostTitleInput.value = ''; e.els.mhPostTitleInput.blur(); await flush();
  chk(title.textContent === '게시글 제목', '  비우면 «게시글 제목»');
});

await sec('── 6. 🎵 BGM', async () => {
  const e = mkEnv(); const M = e.mk();
  const lab = e.$('mhBgmLabel'), play = e.$('mhBgmPlay');
  e.els.mhBgmPlay.fire('click');
  chk(e.toasts.join() === '오른쪽 ((o 를 눌러 유튜브 링크를 먼저 등록해주세요' && !e.comp.length, '등록 전 ▶ — 안내만');
  e.promptAns = ['https://example.com/x']; e.els.mhBgmSet.fire('click'); await flush(); await flush();
  chk(e.toasts.includes('유튜브 링크를 인식하지 못했어요') && !e.data.bgm, '유튜브가 아니면 안내');
  e.promptAns = ['https://youtu.be/abc ', '  봄노래 ']; e.els.mhBgmSet.fire('click'); await flush(); await flush(); await flush();
  chk(JSON.stringify(e.data.bgm) === '{"url":"https://youtu.be/abc","title":"봄노래"}' && e.saveCount() === 1, '등록 — 주소 · 제목 저장');
  chk(JSON.stringify(e.comp.filter(c => c[0] === 'openBgm')) === '[["openBgm","https://www.youtube.com/watch?v=abc","봄노래"]]', '  새 곡은 바로 연다(watch 주소)');
  chk(lab.textContent === '봄노래' && play.textContent === '▐▐' && e.H.call(e.K.BGM_PLAYING) === true, '  위젯 — 제목 · ▐▐');
  play.fire('click');
  chk(e.comp.slice(-1)[0][0] === 'pauseBgm' && play.textContent === '▶', '▐▐ — 창은 두고 일시정지');
  play.fire('click');
  chk(e.comp.slice(-1)[0][0] === 'resumeBgm', '  ▶ — 같은 곡이면 재개');
  M.bgmDestroy(); M.bgmDestroy();
  chk(e.comp.filter(c => c[0] === 'closeBgm').length === 1 && play.textContent === '▶', '_bgmDestroy — 창 주인일 때만 닫는다(두 번째는 안 닫음)');
  play.fire('click');
  chk(e.comp.slice(-1)[0][0] === 'openBgm', '  닫힌 뒤 ▶ — 새로 연다');
  e.compCb.onBgmMode('playlist');
  chk(e.H.call(e.K.BGM_PLAYING) === false, '🎵 플레이리스트가 창을 가져가면 재생 표시를 내린다');
  M.bgmDestroy();
  chk(e.comp.filter(c => c[0] === 'closeBgm').length === 1, '  그 뒤 마이홈을 닫아도 플레이리스트 창은 안 닫는다');
  e.H.call(e.K.BGM_SET_PLAYING, true);
  chk(play.textContent === '▐▐', '📷 스티커사진이 표시만 맞춘다(BGM_SET_PLAYING)');
  e.compCb.onBgmClosed();
  chk(play.textContent === '▶', '× 로 창이 닫히면 표시도');
  e.promptAns = ['   ']; e.els.mhBgmSet.fire('click'); await flush(); await flush();
  chk(e.data.bgm === null && lab.textContent === '배경음악 없음', '비우고 확인 — 지운다');
  e.promptAns = [null]; const n = e.saveCount(); e.els.mhBgmSet.fire('click'); await flush();
  chk(e.saveCount() === n, '  취소 — 아무 일 없음');
  /* 긴 제목 — 흐르는 글씨 */
  e.data.bgm = { url: 'https://youtu.be/q', title: '긴 제목' }; lab.scrollWidth = 300; e.$('mhBgmLabelVp').clientWidth = 100;
  M.bgmRefresh(); e.raf.splice(0).forEach(f => f());
  chk(lab.classList.contains('mh-bgm-marquee') && lab.style['--mhBgmW'] === '332px' && lab.children.length === 2, '  넘치면 복제본을 붙여 흐른다(한 벌 폭 + 32)');
});

await sec('── 7. 바깥 배경 · 테마 · [✎ 마이홈 수정]', async () => {
  let e = mkEnv(); let M = e.mk(); const win = e.$('myHomeWin');
  e.data.bg = { color: '#123456' }; M.applyBg();
  chk(win.style.background === '#123456', '바깥 배경 — 색');
  e.data.bg = { img: 'https://i/b.jpg' }; M.applyBg();
  chk(win.style.background === 'url("https://i/b.jpg") center/cover no-repeat, var(--win-face)', '  그림');
  e.data.bg = null; M.applyBg();
  chk(win.style.background === 'var(--win-face)', '  없으면 창 기본색');
  e.data.theme = { tab: '#a1', tabText: '#a2', left: '#a3', leftImg: 'https://i/l', name: '#a4', fHead: '#a5', fHeadText: '#a6', fTabsBg: '#a7', fChat: '#a8', fChatImg: 'https://i/c', fChatText: '#a9', roomBg: '#b1', bioBg: '#b2' };
  M.applyTheme();
  chk(e.mhTabs.every(t => t.style.background === '#a1' && t.style.color === '#a2'), '테마 — 탭 배경 · 글씨');
  chk(e.$('mhHomeLeft').style.background === 'url("https://i/l") center/cover no-repeat' && e.$('mhMyName').style.color === '#a4' && e.$('mhRoomPreview').style.background === '#b1' && e.$('mhBioBox').style.background === '#b2', '  그림이 색보다 먼저 · 이름 · 방 미리보기 · 소개글 칸');
  chk(['mhFriendHead', 'mhFmTop'].every(id => e.$(id).style.background === '#a5' && e.$(id).style.color === '#a6') && ['mhInboxTabs', 'mhFmTabs', 'mhInboxRail'].every(id => e.$(id).style.background === '#a7') && !e.$('mhInboxFoot').style.background, '  ★ 친구 · 친구 관리 헤더와 카테고리 줄은 한 토큰(짝을 빠뜨리지 않는다 · 우편함은 머리 띠가 없다) · 우편함 왼쪽 메뉴도 카테고리 줄 색 · 아래 버튼 줄은 띠가 없어 안 칠한다');
  chk(['mhInboxBody', 'mhFmList'].every(id => e.$(id).style.background === 'url("https://i/c") center/cover no-repeat' && e.$(id).style.color === '#a9'), '  목록 칸 — 친구 관리 · 우편함이 한 토큰');
  chk(['mhInboxList', 'mhNewsList', 'mhNewsView'].every(id => !e.$(id).style.background), '  ★ 우편함 목록 칸 그림은 감싼 칸(#mhInboxBody) 한 곳에 — 소식 목록 · 본문에 따로 깔지 않는다(그림이 둘로 잘린다)');
  e.data.theme = null; M.applyTheme();
  chk(e.mhTabs[0].style.background === '' && e.$('mhRoomPreview').style.background === '', '  비우면 CSS 기본으로');
  /* [✎ 마이홈 수정] */
  const btn = e.els.mhEditHomeBtn, menu = e.els.mhBgMenu;
  btn.fire('click', {});
  chk(menu.classList.contains('on') && !e.opened.length, '라이선스 없으면 — 바깥 배경 메뉴');
  (e.docL.click || []).forEach(f => f({ target: { closest: () => null } }));
  chk(!menu.classList.contains('on'), '  바깥을 누르면 닫힘');
  const editUnknown = (src) => { const x = mkEnv({ src }); x.mk(); x.premiumUnknown = true; x.els.mhEditHomeBtn.fire('click', {}); return !x.els.mhBgMenu.classList.contains('on') && !x.opened.length && x.toldUnknown === 1; };
  chk(editUnknown(), '★ 라이선스를 모르면(서버 확인 전) — 무료 메뉴로 짐작해 열지 않고 «확인 중» 안내');
  chk(!editUnknown(MOD.replace("      premiumBlocked(() => bgMenu.classList.toggle('on'));", "      bgMenu.classList.toggle('on');")), '  mutation test — «모름» 갈래를 빼면 무료 메뉴가 열린다(빨강)');
  e.premium = true; btn.fire('click', {});
  chk(!menu.classList.contains('on') && e.opened.length === 1, '★ 라이선스(읽는 함수 — 로그인 뒤 바뀐 값) — 👑 디자인 스튜디오');
  e.premium = false; e.admin = true; e.child.closed = true; btn.fire('click', {});
  chk(e.opened.length === 2, '  관리자도');
  e.els.mhBgColorInput.value = '#00ff00'; e.els.mhBgColorInput.fire('input');
  chk(win.style.background === '#00ff00' && e.saveCount() === 0 && !e.data.bg, '색 고르는 중 — 화면 미리보기만(상태 주인에 안 넘김)');
  e.els.mhBgColorInput.fire('change'); await flush();
  chk(e.saveCount() === 1 && JSON.stringify(e.saves[0]) === JSON.stringify(['setFields', { bg: { color: '#00ff00' } }]), '  고르면 상태 주인에 한 번');
  e.els.mhBgImgInput.files = [{ name: 'b.jpg' }]; e.els.mhBgImgInput.fire('change'); await flush();
  chk(JSON.stringify(e.data.bg) === '{"img":"https://st/bg"}' && e.uploads.length === 1 && e.saveCount() === 2, '바깥 그림 — 줄여 올리고(upload) 올린 주소만 넘긴다');
  e.data.theme = { tab: '#1' }; e.els.mhBgResetBtn.fire('click'); await flush();
  chk(e.data.bg === null && e.data.theme === null && e.saves[e.saves.length - 1][0] === 'resetBg' && e.saveCount() === 3, '초기화 — 상태 주인 resetBg(배경 · 테마 둘 다)');
});

await sec('── 8. 👑 디자인 스튜디오 · 프리셋', async () => {
  let e = mkEnv({ data: { theme: { tab: '#111111', tabImg: 'https://i/t', left: '#222222' }, bg: { color: '#333333' }, avatar: 'https://i/me', stickers: { s1: { img: 'https://i/s1', x: 1 } } } }); let M = e.mk();
  M.openDesignStudio();
  const W = e.child, d = W.document;
  chk(!!W && /<div id="dsPresets"><\/div>/.test(d.html) && /👑/.test(d.html) && d.closedDoc, '창 — DS_HTML 을 써 넣는다');
  chk(e.themeChild.length === 1 && e.themeChild[0] === d, '  쓰자마자 테마 토큰을 넣는다(applyThemeToChildDoc)');
  chk(e.watchedChild.length === 1 && e.watchedChild[0] === d, '  이 창 입력도 점검 판정에 센다(watchMaintenanceInput — 쓴 뒤에)');
  chk(e.tipChild.length === 1 && e.tipChild[0][0] === d && e.tipChild[0][1] === W, '  맥 설명 말풍선을 이 창에도 건다(installMacTip(자식 문서, 자식 창))');
  const body = d.getElementById('dsBody');
  chk(body.children.length === 17 && body.children[0].className === 'ds-group' && body.children[1].className === 'ds-row' && /바깥 배경/.test(body.children[1].innerHTML), '마이홈 탭 — 그룹 넷 · 항목 열셋(17줄)');
  chk(/background:#333333;/.test(body.children[1].innerHTML) && /data-act="img"/.test(body.children[1].innerHTML), '  바깥 배경 칸 — 지금 색 · IMG 버튼');
  const line = d.getElementById('dsPresets');
  const pgBox = line.children[3].querySelector('input');
  chk(line.children.length === 5 && line.children[3].className === 'ps-pg' && pgBox.checked === false && line.children[4].className === 'ps-save' && line.children[0].className === 'ps-tab cur', '★ 프리셋 줄 — 칸 셋 + «스티커·사진»(처음 꺼짐 — 모르고 스티커를 잃지 않게) + [저장] · 1번이 고른 칸');
  chk(line.children[4].title === '1 에 지금 디자인 담기 (색 · 그림 모두)', '  [저장] 툴팁 — 꺼져 있으면 색 · 그림만');
  const defEnv = mkEnv({ data: { theme: {}, bg: null, avatar: 'https://i/me', stickers: { s1: { img: 'https://i/s1' } } } }); const defM = defEnv.mk(); defM.openDesignStudio();
  await defM.presetSave(0);
  chk(!('page' in defEnv.data.themePresets[0]) && defEnv.saves[0][0] === 'savePreset', '  체크를 안 건드리고 저장하면 칸에 몫이 없다(예전처럼 색 · 그림만)');
  pgBox.checked = true; pgBox.fire('change');
  /* 저장 — 색 · 그림 · 사진 · 스티커(서버 한 번 — savePreset) */
  line.children[4].fire('click'); await flush();
  const p0 = e.data.themePresets[0];
  chk(JSON.stringify(p0) === '{"name":"","theme":{"tab":"#111111","tabImg":"https://i/t","left":"#222222"},"bg":{"color":"#333333"},"img":true,"page":{"avatar":"https://i/me","stickers":{"s1":{"img":"https://i/s1","x":1}}}}'
    && e.saveCount() === 1 && e.saves[0][0] === 'savePreset' && e.saves[0][1] === 0, '★ 저장 — 색 · 그림 키(tabImg) · 사진 · 스티커까지 칸 하나로(savePreset · 고른 칸이 같으면 디자인 저장 없음)');
  chk(e.toasts.slice(-1)[0] === '👑 1 에 저장했어요', '  안내');
  line.children[4].fire('click'); await flush();
  chk(e.saveCount() === 1 && line.children[4].textContent === '한 번 더', '  찬 칸에 다시 저장 — 한 번 더 눌러야');
  line.children[4].fire('click'); await flush();
  chk(e.saveCount() === 2, '  두 번 누르면 덮어쓴다');
  /* 몫이 담긴 칸을 체크를 끈 채 덮어쓰면 — 묻는 자리에 «지워져요» */
  const dropRun = (src) => {
    const x = mkEnv({ src, data: { theme: {}, bg: null, avatar: 'https://i/me', stickers: {}, themePresets: [{ name: '', theme: {}, bg: null, img: false, page: { avatar: 'https://i/me', stickers: {} } }], themePresetCur: 0 } });
    const m = x.mk(); m.openDesignStudio();
    const ln = x.child.document.getElementById('dsPresets');
    ln.children[4].fire('click');
    return { warned: x.toasts.some(t => /스티커 · 사진이 지워져요/.test(t)), text: ln.children[4].textContent, title: ln.children[4].title, sent: x.saveCount(), ln, x };
  };
  const dr = dropRun();
  chk(dr.warned && dr.text === '한 번 더 · 스티커·사진 지워짐' && /담긴 스티커 · 사진은 지워져요/.test(dr.title) && dr.sent === 0, '★ 몫이 담긴 칸을 체크 끈 채 저장 — 첫 누름은 «지워져요» 안내 · 버튼에도 표시 · 아직 안 보냄');
  const kb = dr.ln.children[3].querySelector('input'); kb.checked = true; kb.fire('change');
  chk(dr.ln.children[4].textContent === '한 번 더' && !/지워져요/.test(dr.ln.children[4].title), '  체크를 켜면 «지워짐» 표시가 사라진다');
  chk(!e.toasts.some(t => /스티커 · 사진이 지워져요/.test(t)), '  체크를 켜고 덮어쓸 땐 안내 없음');
  const dm = dropRun(MOD.replace("const drops = !!(arr[cur] && arr[cur].page) && !_mhDsWithPage;", 'const drops = false;'));
  chk(!dm.warned && dm.text === '한 번 더', '  mutation test — 판정을 빼면 안내가 없다(빨강)');
  /* 실패하면 안내 없음(번호는 상태 주인이) · 끄고 저장하면 몫 없음 */
  e.presetStatus = 'failed'; const nf = e.toasts.length;
  M.presetSave(0).then((st) => { e.lastSt = st; }); await flush();
  chk(e.lastSt === 'failed' && e.toasts.length === nf, '  저장 실패 — «저장했어요» 를 안 띄운다');
  e.presetStatus = null;
  pgBox.checked = false; pgBox.fire('change');
  await M.presetSave(0);
  chk(!('page' in e.data.themePresets[0]) && e.saves[e.saves.length - 1][0] === 'savePreset', '  «스티커·사진» 끄면 칸에 몫을 안 담는다');
  pgBox.checked = true; pgBox.fire('change');
  e.data.stickers = { a: { img: 'https://i/1' }, b: { img: 'https://i/2' }, c: { img: 'https://i/3' }, d: { img: 'https://i/4' }, f: { img: 'https://i/5' }, g: { img: 'https://i/6' } };
  const nfull = e.saveCount();
  chk(await M.presetSave(0) === 'full' && e.saveCount() === nfull && /3개보다 많아서 프리셋에/.test(e.toasts.slice(-1)[0]), '  스티커가 상한보다 많으면 보내기 전에 막는다(서버 409)');
  e.data.stickers = { s1: { img: 'https://i/s1', x: 1 } };
  await M.presetSave(0);
  /* mutation test — 끄기 · 상한 막기 */
  const pgRun = async (src, off, many) => {
    const x = mkEnv({ src, data: { theme: {}, bg: null, avatar: 'https://i/me', stickers: many ? { a: { img: 'https://i/1' }, b: { img: 'https://i/2' }, c: { img: 'https://i/3' }, d: { img: 'https://i/4' } } : {} } });
    const m = x.mk(); m.openDesignStudio();
    const bx = x.child.document.getElementById('dsPresets').children[3].querySelector('input');
    bx.checked = !off; bx.fire('change');
    const st = await m.presetSave(0);
    return { st, sent: x.saves.filter(v => v[0] === 'savePreset').length, page: !!(x.data.themePresets && x.data.themePresets[0] && x.data.themePresets[0].page) };
  };
  const reopen = async (src) => {
    const x = mkEnv({ src, data: { theme: {}, bg: null, avatar: 'https://i/me', stickers: {} } });
    const m = x.mk(); m.openDesignStudio();
    const b1 = x.child.document.getElementById('dsPresets').children[3].querySelector('input');
    b1.checked = true; b1.fire('change');
    x.child.closed = true; m.openDesignStudio();
    const b2 = x.child.document.getElementById('dsPresets').children[3].querySelector('input');
    await m.presetSave(0);
    return b2.checked === false && !('page' in x.data.themePresets[0]);
  };
  chk(await reopen(), '  켜고 창을 닫았다 다시 열면 꺼짐에서 시작한다(몫 없이 저장)');
  chk(!(await reopen(MOD.replace("    _mhDsWithPage = false;   // 새 창마다", "    // 되돌리지 않음   // 새 창마다"))), '  mutation test — 창을 열 때 안 되돌리면 빨강');
  const offBase = await pgRun(undefined, true, false), fullBase = await pgRun(undefined, false, true);
  const offMut = await pgRun(MOD.replace('arr[i] && arr[i].name, _mhDsWithPage);', 'arr[i] && arr[i].name, true);'), true, false);
  const fullMut = await pgRun(MOD.replace("if(preset.page && Object.keys(preset.page.stickers).length > STICKER_MAX){", 'if(false){'), false, true);
  const defMut = await (async () => { const x = mkEnv({ src: MOD.replace('    _mhDsWithPage = false;   // 새 창마다', '    _mhDsWithPage = true;   // 새 창마다'), data: { theme: {}, bg: null, avatar: 'https://i/me', stickers: {} } }); const m = x.mk(); m.openDesignStudio(); await m.presetSave(0); return !!x.data.themePresets[0].page; })();
  chk(defMut, '  mutation test — 처음 값을 켜짐으로 바꾸면 몫이 담긴다(빨강이 나는 판정: «체크를 안 건드리고 저장»)');
  chk(!offBase.page && offMut.page && fullBase.st === 'full' && fullBase.sent === 0 && fullMut.sent === 1, '  mutation test — «끄기» 를 안 보면 · 상한 막기를 빼면 빨강');
  /* 빈 칸 고르기 → 저장 */
  line.children[1].fire('click'); await flush();
  chk(e.data.themePresetCur === 1 && line.children[1].className === 'ps-tab cur' && /2번 칸을 골랐어요/.test(e.toasts.slice(-1)[0]), '빈 칸 — 고르기만(확인 없음)');
  e.data.theme = { tab: '#999999', tabImg: 'https://i/t2' }; e.data.bg = { img: 'https://i/bg' };
  line.children[4].fire('click'); await flush();
  chk(JSON.stringify(e.data.themePresets[1]) === '{"name":"","theme":{"tab":"#999999","tabImg":"https://i/t2"},"bg":{"img":"https://i/bg"},"img":true,"page":{"avatar":"https://i/me","stickers":{"s1":{"img":"https://i/s1","x":1}}}}', '  빈 칸 [저장] — 바로 담김 · 그림 배경까지');
  e.data.avatar = 'https://i/other'; e.data.stickers = {};
  /* 불러오기 — 두 번 · 색 · 그림 통째로 */
  line.children[0].fire('click');
  chk(line.children[0].classList.contains('armed') && line.children[0].textContent === '한 번 더' && e.data.theme.tab === '#999999', '다른 칸 — 한 번은 «한 번 더» 만');
  line.children[0].fire('click'); await flush();
  chk(JSON.stringify(e.data.theme) === '{"tab":"#111111","tabImg":"https://i/t","left":"#222222"}' && JSON.stringify(e.data.bg) === '{"color":"#333333"}' && e.data.themePresetCur === 0
    && e.data.avatar === 'https://i/me' && Object.keys(e.data.stickers).join() === 's1' && e.saves[e.saves.length - 1].join() === 'applyPreset,0', '★ 두 번 — 서버 적용 한 번(applyPreset) · 그 칸의 색 · 그림 · 사진 · 스티커로 통째로');
  chk(/스티커 · 사진 포함/.test(line.children[1].title), '  몫을 담은 칸 — 툴팁에 «스티커 · 사진 포함»');
  chk(/1 로 바꿨어요/.test(e.toasts.slice(-1)[0]) && body.children.length === 17, '  안내 · 항목 다시 그림');
  e.timers.forEach(t => { if(t.ms === 3000) t.fn(); });
  /* 이름 */
  chk(M.presetRename(0, '  봄봄봄봄봄봄봄봄봄봄  ') === true && e.data.themePresets[0].name === '봄봄봄봄봄봄봄봄' && M.presetRename(0, '봄봄봄봄봄봄봄봄') === false, '이름 — 8자 · 같으면 안 씀');
  line.children[0].fire('click');
  const ed = line.children[0];
  chk(ed.className === 'ps-edin' && ed.value === '봄봄봄봄봄봄봄봄', '  고른 칸을 누르면 입력칸');
  ed.value = '여름'; ed.fire('keydown', { key: 'Enter' });
  chk(e.data.themePresets[0].name === '여름' && line.children[0].querySelector('.ps-nm').textContent === '여름', '  Enter — 저장 · 다시 그림');
  /* 저장본이 RTDB 에서 객체로 돌아와도 */
  e.data.themePresets = { 2: { name: '겨울', theme: { tab: '#fff' } } };
  chk(JSON.stringify(M.presets().map(p => p && p.name)) === '[null,null,"겨울"]', '빈 자리 있는 저장본(객체)도 세 칸으로');
  const nb = e.saveCount();
  chk(await M.presetApply(0) === false && e.saveCount() === nb, '  빈 칸 불러오기는 아무 일 없음(요청 0)');
  e.presetStatus = 'failed'; const na = e.toasts.length;
  chk(await M.presetApply(2) === false && e.toasts.length === na, '  적용 실패 — «바꿨어요» 를 안 띄운다(번호는 상태 주인이)');
  e.presetStatus = null;
  /* 항목 색 · 초기화 */
  const row = body.children[3];   // 탭 배경
  row.querySelector('.ds-sw').fire('click');
  const pop = d.body.children.find(c => c.className === 'mh-color-pop');
  chk(!!pop && e.comp.some(c => c[0] === 'dsHold'), '색 칸 — 팝업은 스튜디오 문서 안에 · 창 닫힘 유예');
  pop.querySelector('.hex').value = '0a0b0c'; pop.querySelector('.hex').fire('change'); await flush();
  chk(e.data.theme.tab === '#0a0b0c' && e.ls['tw.mhRecentColors.theme'] === '["#0a0b0c"]', '  고른 색이 테마에 · 최근 색은 theme 칸');
  body.children[3].querySelector('[data-act="reset"]').fire('click'); await flush();
  chk(!('tab' in e.data.theme) && !('tabImg' in e.data.theme), '  ↺ — 그 항목 색 · 그림 지움');
  /* 그림 올리기 */
  const n = e.uploads.length;
  body.children[3].querySelector('[data-act="img"]').fire('click'); await flush(); await flush(); await flush();
  chk(e.uploads.length === n + 1 && e.uploads[n][0] === 'design:tabImg' && e.data.theme.tabImg === 'https://st/design_tabImg', 'IMG — 고른 그림을 줄여 올리고(upload) 올린 주소를 테마에');
  e.data.themePresetCur = 1; d.getElementById('dsBody').children[1].querySelector('[data-act="img"]').fire('click'); await flush(); await flush(); await flush();
  chk(e.uploads[n + 1][0] === 'design:bg' && JSON.stringify(e.data.bg) === '{"img":"https://st/design_bg"}', '  바깥 그림도 올린 주소로(서버가 올릴 때마다 새 주소를 줘서 칸마다 파일 이름을 따로 안 만든다)');
  e.data.themePresetCur = 0;
  /* 탭 · 전체 초기화 · 다시 열기 · 닫기 */
  W.tabs[1].fire('click');
  chk(body.children.length === 10 && e.clicks.includes('mh-tab'), '친구 탭 — 항목 바뀜(10줄) · 마이홈 탭도 친구로');
  const all = d.getElementById('dsResetAll');
  all.onclick();
  chk(all.textContent === '⚠ 한 번 더 누르면 전체 초기화' && e.data.theme !== null, '전체 초기화 — 한 번은 경고만');
  all.onclick(); await flush();
  chk(e.data.theme === null && e.data.bg === null && e.data.themePresets && e.data.themePresets[2].name === '겨울', '  두 번 — 디자인만 지우고 프리셋은 남긴다');
  M.openDesignStudio();
  chk(e.opened.length === 1 && W.focused === 1, '열려 있으면 새로 안 열고 앞으로');
  d.getElementById('dsDone').onclick(); await flush();
  chk(W.closed === true, '[완료] — 저장하고 닫음');
  M.openDesignStudio(); e.ctx._mhDsClose();
  chk(e.opened.length === 2 && e.child.closed === true, '_mhDsClose — 마이홈을 닫을 때 같이 닫힌다');
  const f = mkEnv({ noWin: true }); f.mk().openDesignStudio();
  chk(f.toasts.join() === '디자인 창을 열 수 없어요', '창을 못 열면 안내');
});

say('');
say(fail ? ('✗ ' + fail + '건 어긋남 · 통과 ' + pass) : ('✅ 전부 통과 ' + pass));
console.log(pass + ' · ' + fail);
done = true;
process.exit(fail ? 1 : 0);
})();
/* 기다리던 약속이 영영 안 풀려 이벤트 고리가 비면 node 는 0 으로 조용히 끝난다 — 판정 줄 없이 끝나면 빨강 */
process.on('exit', () => { if(!done){ console.log('  ✗ 끝까지 못 돌았다 — 기다리던 응답이 오지 않았다\n' + pass + ' · ' + (fail + 1)); process.exitCode = 1; } });
