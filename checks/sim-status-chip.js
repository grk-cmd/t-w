/* ═══ 📍 sim-status-chip.js — 📍 상태칩 자리 · 칩 클릭 · Tab 접기 · 📐 상태칩 팝업 · 입력창 자리 계산 · 🫧 상태 이모지 그림 · UI 아이콘 모듈 구조 (2026-10-14 신설 · 앱 FSD 36번) ═══════════════
   app.js 의 상태칩 자리 · 팝업 · 상태 이모지 세 구역 본문 을 parts/status/status-chip.js 로 옮겼다(글자 그대로 · 바뀐 줄 33 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(상태칩 검사들).
   여기서는 모듈 모양을 본다(app.js 연결 · html 순서 글자 찾기는 #1221 에서 걷었다).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(_positionCascade · _positionInputBelowChar · _repositionOpenChipPopups · positionMenuPopup · _tabHintTimer · setTabHintTimer · _wpTmp3 · hexToRgba · otherSeatRegions · otherSeatCircles · setSeatDeskEmoji · uiIconEl · updateMyStatusChipPosition)
     만들 때 deps 함수를 되부르지 않는다 — 만드는 도중엔 app.js 의 statusChipMod 가 아직 없어(TDZ) 되부른 refreshMyStatusUI 가 던졌다(상태를 저장해 둔 사람은 app.js 가 통째로 멈춘 사고)
   ・2-2절: ▾ 두 칸 메뉴 — 작은 가짜 DOM 위에서 ▾ 를 눌러 열고 닫기 · 투게더룸이면 춤 · 룰렛 숨김 · 상태 고르면 닫힘 · 커스텀 줄은 상태 안 바꿈
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   ・4절: 칩 자리 한 번에 칩 크기는 한 번만 잰다(그 사이 쓰기가 없어 두 번째 재기는 같은 값) · mutation test
   ・4절: 😊 이모티콘 팔레트 자리 — 묶음 · 레벨 바 · 이름표를 덮지 않음(popup-place.js 배선) · mutation test
   [실행] app.js · desk-companion-prototype.html · status-chip.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = read('app.js'), HTML = read('desk-companion-prototype.html');
if(!SRC || !HTML){ say('  ? 원본 못 찾음 — app.js · desk-companion-prototype.html'); process.exit(2); }
const MOD = ["status-chip.js","parts/status/status-chip.js","app/parts/status/status-chip.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — status-chip.js'); process.exit(2); }

const FN_DEPS = ["_charProjSane","_closeChipPopups","_lowestDanceReq","lockedToast","levelUnknown","tellLevelUnknown","_seatHidden","_pickUnlockedDance","_premiumOn","premiumBlocked","_rollRoulette","backToLauncher","measureBodyBox","saveCustomStatusConf","setUserStatus","startMyDance","toast"];
const VAL_DEPS = ["CUSTOM_STATUS_MAXLEN","_CHIP_POPUPS","camera","chipSide","popupPlace","clickPolicy","renderer","rideBenchMod","seats"];
const GET_DEPS = ["settingsPanel","Presence","_charBadWhy","_charBoundsLatest","_danceCmdCooldownAt","_moveModeJustToggled","_officeHidden","chatUiMod","customStatusConf","moveMode","userStatus"];
const SET_DEPS = ["_charBadWhy","_charBoundsLatest","_danceCmdCooldownAt","_moveModeJustToggled","moveMode"];
const EXPORTS = ["_positionCascade","_positionInputBelowChar","_repositionOpenChipPopups","positionMenuPopup","_tabHintTimer","setTabHintTimer","_wpTmp3","hexToRgba","otherSeatRegions","otherSeatCircles","setSeatDeskEmoji","uiIconEl","updateMyStatusChipPosition"];   // otherSeatCircles — 🖊️ 남의 좌석 원(동작은 sim-pen-forward.js)

/* 아무 이름 · 아무 부름이나 받아 주는 가짜 — 만들 때 하는 일(버튼 연결 · 저장값 읽기)이 던지지 않는지만 본다.
   then 도 받는다 — 만들 때 부르는 서버 요청(.then 잇기)이 던지지 않게(풀리지는 않는다) */
function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? (() => P) : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true });
  return P;
}
function build(src, doc, over){
  build.called = [];
  const any = anything();
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => { build.called.push(n); return any; }; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  SET_DEPS.forEach(n => { deps['set' + n.replace(/^_+/, '').replace(/^./, c => c.toUpperCase())] = () => {}; });
  Object.assign(deps, over || {});
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module', 'innerWidth', 'innerHeight',
    src + '\nreturn window.TwStatusChip;')(win, doc || any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, (over && over.THREE) || any, () => {}, () => {}, undefined, 1000, 800);
  return api.createStatusChip(deps);
}

/* ▾ 두 칸 메뉴(#540 P3) — 작은 가짜 DOM 위에서 버튼을 실제로 눌러 본다 */
function behave(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const any = anything();
  const els = {}, docOn = [];
  const mk = (id, parent) => {
    const cls = new Set(), on = {}, q = {};
    const el = { id, parent: parent || null, style: {}, dataset: {}, cls, on, textContent: '',
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c),
        toggle: (c, f) => { const v = f === undefined ? !cls.has(c) : !!f; v ? cls.add(c) : cls.delete(c); return v; } },
      addEventListener: (type, fn) => { (on[type] = on[type] || []).push(fn); },
      contains(x){ for(let n = x; n; n = n.parent) if(n === el) return true; return false; },
      querySelector: (sel) => q[sel] || (q[sel] = mk(id + ' ' + sel, el)), querySelectorAll: () => [],
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 }),
      closest: () => null, setAttribute(){}, getAttribute: () => null, appendChild(){} };
    return el;
  };
  const document = { getElementById: (id) => els[id] || (els[id] = mk(id)), querySelector: () => null, querySelectorAll: () => [],
    createElement: () => mk('_'), addEventListener: (type, fn) => docOn.push({ type, fn }), body: mk('body'), head: mk('head') };
  const picked = [];
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  SET_DEPS.forEach(n => { deps['set' + n.replace(/^_+/, '').replace(/^./, c => c.toUpperCase())] = () => {}; });
  let office = false;
  deps._officeHidden = () => office;
  deps.setUserStatus = (v) => picked.push(v);
  deps._closeChipPopups = () => {};
  const win = { _activeChannel: 1, addEventListener(){}, removeEventListener(){} };
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  try{
    new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'innerWidth', 'innerHeight', 'module',
      src + '\nreturn window.TwStatusChip;')(win, document, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, 1000, 800, undefined).createStatusChip(deps);
  }catch(e){ t(false, '가짜 DOM 위에서 만들기 — ' + String(e.message || e).slice(0, 80)); return r; }
  const btn = els.myStatusChipBtn, more = els.myChipMore, menu = els.myStatusMenu;
  const press = (el, ev) => (el.on.click || []).forEach(fn => fn(Object.assign({ stopPropagation(){}, target: el }, ev || {})));
  try{
    more.classList.add('hidden');
    press(btn);
    t(!more.classList.contains('hidden') && btn.classList.contains('on'), '▾ 를 누르면 두 칸 메뉴가 열리고 버튼이 눌린다');
    t(els.myDanceBtn.style.display === '' && more.querySelector('.cmPlaySep').style.display === '', '  워킹룸 · 혼자면 춤추기 · 룰렛과 구분선이 보인다');
    press(btn);
    t(more.classList.contains('hidden') && !btn.classList.contains('on'), '다시 누르면 닫힌다');
    win._activeChannel = 2; press(btn);
    t(els.myDanceBtn.style.display === 'none' && els.myRouletteBtn.style.display === 'none' && more.querySelector('.cmPlaySep').style.display === 'none', '투게더룸이면 춤추기 · 룰렛 · 구분선을 숨긴다');
    const item = { dataset: { st: 'meal' }, hasAttribute: (a) => a === 'data-st' };
    (menu.on.click || []).forEach(fn => fn({ target: { closest: (sel) => (sel === '.stItem' ? item : null) } }));
    t(picked[picked.length - 1] === 'meal' && more.classList.contains('hidden'), '«내 상태» 에서 고르면 그 상태로 바꾸고 메뉴를 닫는다');
    const custom = { dataset: {}, hasAttribute: () => false };
    press(btn); const n = picked.length;
    (menu.on.click || []).forEach(fn => fn({ target: { closest: (sel) => (sel === '.stItem' ? custom : null) } }));
    t(picked.length === n, '  ✨ 커스텀 상태 줄(data-st 없음)은 상태를 바꾸지 않는다 — 입력창 여는 전용 처리에 맡긴다');
    more.classList.add('hidden'); btn.classList.remove('on'); office = true; press(btn);
    t(more.classList.contains('hidden'), '회사원 모드로 숨긴 동안엔 ▾ 를 눌러도 메뉴가 안 열린다(되돌리기는 우클릭)');
  }catch(e){ t(false, '동작 판정 중 던짐 — ' + String(e.message || e).slice(0, 80)); }
  return r;
}

function judgeAll(mod, app, html){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let out = null, err = null;
  try{ out = build(mod); }catch(e){ err = e; }
  t(!err && out && typeof out === 'object', '만들 때 던지지 않는다' + (err ? ' — ' + String(err.message || err).slice(0, 80) : ''));
  const reentry = build.called.slice();
  t(!err && !reentry.length, '만들 때 deps 함수를 되부르지 않는다(만드는 도중엔 statusChipMod 가 아직 없다)' + (reentry.length ? ' — ' + reentry.join(' · ') : ''));
  t(out && EXPORTS.every(n => n in out) && Object.keys(out).length === EXPORTS.length, '내놓는 이름 ' + EXPORTS.length + '개' + (EXPORTS.length ? ' — ' + EXPORTS.join(' · ') : ''));
  for(const row of behave(mod)) r.push(row);
  return r;
}

const rows = judgeAll(MOD, SRC, HTML);
const NB = behave(MOD).length;
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); if(i === rows.length - NB) say('── 2-2. ▾ 두 칸 메뉴'); chk(ok, msg); });
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['상태 고르고 메뉴 안 닫음', m => m.replace('      setUserStatus(b.dataset.st || null);\n      closeMore();', '      setUserStatus(b.dataset.st || null);'), null, null],
  ['투게더룸에서 춤 안 숨김', m => m.replace("const playHidden = (window._activeChannel === 2);", 'const playHidden = false;'), null, null],
  ['전역 이름 안 걺', m => m.replace('window.TwStatusChip = api;', ''), null, null],
  ['만들 때 deps 를 되부름', m => m.replace('function createStatusChip(deps){', 'function createStatusChip(deps){ setTimeout(()=>0); deps.toast("mutation");'), null, null],
  ['만들 때 던짐', m => m.replace('function createStatusChip(deps){', 'function createStatusChip(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm, fa, fh] of breaks){
  const m2 = fm ? fm(MOD) : MOD, a2 = fa ? fa(SRC) : SRC, h2 = fh ? fh(HTML) : HTML;
  const changed = m2 !== MOD || a2 !== SRC || h2 !== HTML;
  let rows2; try{ rows2 = judgeAll(m2, a2, h2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say('── 4. 칩 크기는 한 번만 잰다');
/* 칩 getBoundingClientRect 를 센다 — 나머지는 아무거나 받아 주는 가짜. 크기 읽기는 라벨을 적은 뒤라 첫 읽기가 강제 레이아웃이고,
   그 뒤로 쓰기가 없으니 두 번째 읽기는 같은 값을 다시 가져올 뿐이다 */
const SIDE_SRC = ["chip-side.js","parts/shared/chip-side.js","app/parts/shared/chip-side.js"].map(read).find(Boolean);
const loadSide = () => { const w = {}; new Function('window', 'module', SIDE_SRC)(w, undefined); return w.TwChipSide; };
/* 고른 값은 저장소로 넣는다(createChipSide 가 읽는 그대로) — opts: { free, pos } */
const mkSide = (mode, opts) => { const L = loadSide(), o = opts || {}, m = { [L.KEY]: mode };
  if(o.free) m[L.FREE_KEY] = '1'; if(o.pos) m[L.POS_KEY] = JSON.stringify(o.pos);
  return L.createChipSide({ storage: { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } } }); };
function chipRectReads(src, mode, times){
  const any = anything();
  let n = 0;
  const cls = new Set();
  const chip = { style: {}, classList: { contains: (c) => cls.has(c), toggle: (c, f) => { f ? cls.add(c) : cls.delete(c); } }, getBoundingClientRect(){ n++; return { left: 0, top: 0, right: 28, bottom: 98, width: 28, height: 98 }; } };
  const doc = new Proxy({}, { get: (t, k) => k === 'getElementById' ? (id => id === 'myStatusChip' ? chip : null) : any });
  const side = mkSide(mode || 'under');
  const mod = build(src, doc, { moveMode: () => false, _officeHidden: () => false, _charBadWhy: () => null, chipSide: side });
  const ns = [];
  for(let i = 0; i < (times || 1); i++){ const n0 = n; mod.updateMyStatusChipPosition(); ns.push(n - n0); }
  return { n, ns, left: chip.style.left, top: chip.style.top, right: cls.has('side-right') };
}
{
  const r = chipRectReads(MOD);
  chk(r.n === 1 && r.left !== undefined, '★ 칩 자리 한 번에 칩 크기 읽기 ' + r.n + '번 · 자리는 적었다(left ' + r.left + ')');
  const broken = MOD.replace('let chipW = chipW0, chipH = chipH0;', 'const chipRect = chip.getBoundingClientRect();\n  let chipW = chipRect.width || chipW0, chipH = chipRect.height || chipH0;');
  const r2 = broken !== MOD ? chipRectReads(broken) : { n: 0 };
  chk(broken !== MOD && r2.n === 2, 'mutation test — 두 번 재던 옛 길이면 ' + r2.n + '번');
  /* 📍 오른쪽(shared/chip-side.js) — 모양이 바뀐 프레임에만 한 번 더 재고, 그 뒤로는 다시 한 번 */
  const r3 = chipRectReads(MOD, 'right', 2);
  chk(r3.right && r3.ns.join() === '2,1', '오른쪽으로 바뀐 프레임만 두 번 · 다음 프레임은 한 번 — ' + r3.ns.join() + (r3.right ? '' : ' (side-right 없음)'));
  const r4 = chipRectReads(MOD.replace('if(vert !== _chipVert){', 'if(true){'), 'right', 2);
  chk(r4.ns.join() === '2,2', 'mutation test — 매 프레임 다시 재면 ' + r4.ns.join());
}
say('── 4. 📍 메뉴 버튼 자리 — 칩 자리 함수를 프레임마다 돌려 본다(shared/chip-side.js 배선)');
/* 가짜 투영: 월드 x 를 그대로 화면 비율로(0 → 가운데 500) · 월드 y 는 0.1 배(키 1.45 → 화면 58px) — 발밑 y 400 · 머리 342 · 클릭 원 가운데 356.5.
   몸 반폭은 못 잰 값(0.30 / 1.45 × 58 = 12px). 창 1000×800 · 아래 끝 limit = 800 - EDGE.
   이름표 아래 끝(nb)과 캐릭터 x 를 바꿔 가며 class · left · top 을 본다. 묶음 높이는 가로 26 · 세로 78(칩 rect 는 가로 60×26 · 세로 28×50). */
function fakeThree(){
  const any = anything();
  class V { constructor(){ this.x = 0; this.y = 0; this.z = 0; } copy(o){ this.x = o.x; this.y = o.y; this.z = o.z; return this; } set(x, y, z){ this.x = x; this.y = y; this.z = z; return this; } project(){ this.y *= 0.1; return this; } }
  return new Proxy({ Vector3: V }, { get: (t, k) => k in t ? t[k] : any });
}
function sideFrames(src, mode, frames, opts){
  const any = anything();
  const cls = new Set();
  const chip = { style: {}, classList: { contains: (c) => cls.has(c), toggle: (c, f) => { f ? cls.add(c) : cls.delete(c); } },
    getBoundingClientRect: () => cls.has('side-right') ? { width: 28, height: 50 } : { width: 60, height: 26 } };
  const group = { getBoundingClientRect: () => ({ height: cls.has('side-right') ? 78 : 26 }) };
  let nb = 0, wx = 0;
  const me = { isMe: true, group: { getWorldPosition: (o) => o.set(wx, 0, 0) }, namePlateEl: { style: {}, getBoundingClientRect: () => ({ bottom: nb, height: 14 }) } };
  /* ▾ 버튼은 칩 왼쪽 끝 · 폭 28 — ▾ 를 눌러 연 메뉴 · 메뉴 안 버튼이 연 창(폭 150)이 어느 쪽에 붙는지 본다 */
  const on = {};
  const btn = { addEventListener: (type, fn) => { (on[type] = on[type] || []).push(fn); }, classList: { toggle(){}, remove(){} },
    getBoundingClientRect: () => { const l = parseFloat(chip.style.left); return { left: l, right: l + 28, top: parseFloat(chip.style.top) }; } };
  const pop = (hidden) => { const c = new Set(hidden ? ['hidden'] : []);
    return { style: {}, offsetWidth: 150, offsetHeight: 100, querySelector: () => null, querySelectorAll: () => [], addEventListener(){},
      classList: { contains: (x) => c.has(x), add: (x) => c.add(x), remove: (x) => c.delete(x), toggle: (x, f) => { f ? c.add(x) : c.delete(x); } } }; };
  const more = pop(true), listen = pop(false), plBox = pop(false), other = pop(false);
  const els = { myStatusChip: chip, myChipGroup: group, myStatusChipBtn: btn, myChipMore: more, myStatusMenu: pop(false), listenBox: listen, myPlaylistBox: plBox };
  const doc = new Proxy({}, { get: (t, k) => k === 'getElementById' ? (id => els[id] || null) : any });
  const side = mkSide(mode, opts);
  const mod = build(src, doc, { moveMode: () => false, _officeHidden: () => false, _charBadWhy: () => null, chipSide: side, seats: [me], THREE: fakeThree(),
    renderer: { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 800 }) } } });
  return frames.map((fr) => { nb = fr[0]; wx = fr[1] || 0; if(fr[2] !== undefined) cls[fr[2] ? 'add' : 'delete']('collapsed'); mod.updateMyStatusChipPosition();
    more.classList.add('hidden'); (on.click || []).forEach((fn) => fn({ stopPropagation(){} }));   // ▾ 를 눌러 연다 — 여는 순간 자리
    const menuLeft = parseFloat(more.style.left);
    more.style.left = ''; mod._repositionOpenChipPopups(); mod.positionMenuPopup(other, btn);   // 창 크기가 바뀌어 열린 창을 다시 놓는다
    return { right: cls.has('side-right'), left: parseFloat(chip.style.left), top: parseFloat(chip.style.top), box: chip._box, menuLeft,
      opened: !more.classList.contains('hidden'), menuLeft2: parseFloat(more.style.left), listenLeft: parseFloat(listen.style.left), plLeft: parseFloat(plBox.style.left), otherLeft: parseFloat(other.style.left) }; });
}
function judgeSide(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const L = loadSide(), lim = 800 - L.EDGE, H = L.HYST, under = 6 + 26;   // 아래 자리 끝 = nb + GAP + 묶음 높이
  const near = (a, b) => Math.abs(a - b) < 0.01;   // 비율로 오가며 생기는 소수점 끝자리
  const f = sideFrames(src, 'auto', [[lim - under - 1], [lim - under + 1], [lim - under - H + 1], [lim - under - H], [lim - under], [lim - under + 1, 0.98]]);
  t(!f[0].right && f[0].left === 500 - 30 && f[0].top === lim - under + 5, 'auto · 아래 자리가 들어가면 이름표 아래 가운데 — ' + JSON.stringify(f[0]));
  t(f[1].right, 'auto · 넘치면 오른쪽(side-right)');
  t(f[2].right, 'auto · 여유(HYST)가 덜 생기면 오른쪽 그대로');
  t(!f[3].right, 'auto · 여유가 생기면 아래로 돌아온다');
  t(!f[4].right, 'auto · 돌아온 뒤 딱 들어가면 아래 그대로');
  t(f[1].left === 500 + 12 + 6 && f[1].top === 356.5 - 25, 'auto · 오른쪽이면 몸 오른쪽 + 6px · 세로는 클릭 원 가운데 — ' + JSON.stringify(f[1]));
  t(f[5].right && f[5].left === 990 - 12 - 6 - 28, '화면 오른쪽 끝이면 몸 왼쪽으로 넘긴다 — ' + JSON.stringify(f[5]));
  const u = sideFrames(src, 'under', [[790]]), rr = sideFrames(src, 'right', [[100]]);
  t(!u[0].right && u[0].top === 800 - 26 - L.EDGE, 'under · 넘쳐도 아래 · 화면 끝에서 EDGE 만큼 띄운다 — ' + u[0].top);
  t(rr[0].right, 'right · 위에서도 오른쪽');
  /* 🗨️ 놓은 칩 사각형을 남긴다(발밑 공지 · 말풍선이 겹치면 그 밑으로 — overhead.js _chipBottomOver) */
  const bx = (o) => o.box && o.box.left === o.left && o.box.top === o.top && o.box.right === o.left + (o.right ? 28 : 60) && o.box.bottom === o.top + (o.right ? 50 : 26);
  t(bx(u[0]) && bx(rr[0]) && bx(f[1]), '놓은 칩 사각형(가로 · 세로 모두)을 남긴다 — ' + JSON.stringify(u[0].box));
  /* Tab 으로 접으면 묶음이 안 보인다 — 사각형을 남기지 않아 발밑 라벨이 빈자리를 피하지 않는다 · 펴면 다시 남긴다 */
  const cf = sideFrames(src, 'under', [[100], [100, 0, true], [100, 0, false]]);
  t(bx(cf[0]) && cf[1].box === null && bx(cf[2]), '★ Tab 으로 접으면 칩 사각형을 비우고, 펴면 다시 남긴다 — ' + JSON.stringify(cf.map((x) => x.box)));
  t(cf[1].left === cf[0].left && cf[1].top === cf[0].top, '  접어도 칩 자리는 그대로(펴면 같은 자리에 보인다)');
  /* 세로메뉴 왼쪽 — 몸 왼쪽 · 화면 왼쪽 끝이면 몸 오른쪽으로 넘긴다 */
  const lf = sideFrames(src, 'left', [[100], [100, -0.98]]);
  t(lf[0].right && lf[0].left === 500 - 12 - 6 - 28 && lf[0].top === 356.5 - 25, 'left · 몸 왼쪽 - 6px · 세로는 클릭 원 가운데 — ' + JSON.stringify(lf[0]));
  t(lf[1].right && near(lf[1].left, 10 + 12 + 6), 'left · 화면 왼쪽 끝이면 몸 오른쪽으로 넘긴다 — ' + JSON.stringify(lf[1]));
  /* 📌 따로 두기 — 둔 자리가 없으면 그 프레임의 캐릭터 곁 자리를 둔 자리로 삼고, 그 뒤 캐릭터가 움직여도 그대로 */
  const fr = sideFrames(src, 'under', [[100], [100, 0.5], [300, -0.5]], { free: true });
  t(!fr[0].right && fr[0].left === 500 - 30 && fr[0].top === 406, '따로 두기 · 처음엔 지금 캐릭터 곁 자리(이름표 아래 = 발밑 400 + 6) — ' + JSON.stringify(fr[0]));
  t([1, 2].every((i) => near(fr[i].left, fr[0].left) && near(fr[i].top, fr[0].top)), '따로 두기 · 캐릭터가 움직여도 메뉴는 그대로 — ' + JSON.stringify(fr));
  const fp = sideFrames(src, 'under', [[100, 0.5]], { free: true, pos: { x: 0.5, y: 0.25 } });
  t(near(fp[0].left, 500) && near(fp[0].top, 200), '따로 두기 · 둔 자리(비율)에 — ' + JSON.stringify(fp[0]));
  const fo = sideFrames(src, 'under', [[100]], { free: true, pos: { x: 2, y: -1 } });
  t(fo[0].left === 1000 - 60 - L.EDGE && fo[0].top === L.EDGE, '따로 두기 · 화면 밖 자리는 안쪽으로 당겨 보인다 — ' + JSON.stringify(fo[0]));
  const fv = sideFrames(src, 'right', [[100]], { free: true, pos: { x: 0.1, y: 0.1 } });
  t(bx(fp[0]), '따로 두기도 놓은 자리 사각형을 남긴다');
  t(fv[0].right && near(fv[0].left, 100) && near(fv[0].top, 80), '따로 두기 · 세로 모양 그대로 둔 자리에 — ' + JSON.stringify(fv[0]));
  /* ▾ 메뉴가 펼칠 쪽 — 메뉴 묶음이 캐릭터 가운데보다 통째로 왼쪽이면 왼쪽(캐릭터 반대편), 아니면 오른쪽 */
  const all = (o, v) => o.opened && [o.menuLeft, o.menuLeft2, o.listenLeft, o.plLeft, o.otherLeft].every((x) => x === v);
  const opensR = (o) => all(o, o.left + 28 + 2);
  const opensL = (o) => all(o, o.left - 150 - 2);
  t(opensR(u[0]) && opensR(f[0]) && opensR(rr[0]), '가로메뉴 · 오른쪽 세로메뉴 · ▾ 를 눌러 연 메뉴 · 🎵 · 🎧 는 오른쪽으로 — ' + JSON.stringify([u[0].menuLeft, rr[0].menuLeft]));
  t(opensL(lf[0]), '★ 왼쪽 세로메뉴면 ▾ 를 눌러 연 메뉴 · 🎵 · 🎧 도 왼쪽으로(캐릭터를 덮지 않게) — ' + JSON.stringify(lf[0]));
  t(opensR(lf[1]), '왼쪽이 화면 끝이라 몸 오른쪽으로 넘어간 메뉴는 오른쪽으로 — ' + JSON.stringify(lf[1]));
  t(opensL(f[5]), '오른쪽이 화면 끝이라 몸 왼쪽으로 넘어간 메뉴는 왼쪽으로 — ' + JSON.stringify(f[5]));
  const fl = sideFrames(src, 'under', [[100]], { free: true, pos: { x: 0.2, y: 0.25 } }), frr = sideFrames(src, 'under', [[100]], { free: true, pos: { x: 0.7, y: 0.25 } });
  t(opensL(fl[0]) && opensR(frr[0]), '★ 따로 두기 · 캐릭터 왼쪽에 둔 메뉴는 왼쪽, 오른쪽에 둔 메뉴는 오른쪽으로 — ' + JSON.stringify([fl[0].menuLeft, frr[0].menuLeft]));
  return r;
}
judgeSide(MOD).forEach(([ok, msg]) => chk(ok, msg));
{
  const sideMuts = [
    ['창 끝을 안 봄', MOD.replace('limit: innerHeight - chipSide.EDGE', 'limit: innerHeight + 99999')],
    ['세로일 때도 묶음 높이를 잼', MOD.replace('if(!_chipVert && group)', 'if(group)')],
    ['되돌아오기 여유 없음', MOD.replace('wasVertical: _chipVert', 'wasVertical: false')],
    ['왼쪽을 안 봄', MOD.replace("prefer: chipSide.mode() === 'left' ? 'left' : 'right'", "prefer: 'right'")],
    ['따로 두기를 안 봄', MOD.replace('if(chipSide.free()){', 'if(false){')],
    ['둔 자리 없을 때 고정 안 함', MOD.replace('if(r) chipSide.setFreePos(r);', '')],
    ['둔 자리를 화면 안으로 안 당김', MOD.replace('const f = chipSide.placeFree({ pos, chipW, chipH, viewW: innerWidth, viewH: innerHeight });', 'const f = { left: pos.x * innerWidth, top: pos.y * innerHeight };')],
    ['몸 오른쪽이 아님', MOD.replace('bodyRight: cx + halfPx', 'bodyRight: cx')],
    ['아래 자리 끝을 이름표 끝으로', MOD.replace('underBottom: labelBottom + GAP + _underH', 'underBottom: labelBottom')],
    ['고른 값을 안 봄', MOD.replace('mode: chipSide.mode()', "mode: 'under'")],
    ['세로를 발밑에', MOD.replace('centerY: cy,', 'centerY: cyFeet,')],
    ['화면 폭을 안 봄', MOD.replace('viewW: innerWidth,', 'viewW: 99999,')],
    ['모양이 바뀐 프레임에 다시 안 잼', MOD.replace('chipW = r1.width || chipW; chipH = r1.height || chipH;', '')],
    ['칩 사각형을 안 남김', MOD.replace("chip._box = chip.classList.contains('collapsed') ? null : { left: px, right: px + chipW, top: py, bottom: py + chipH };", '')],
    ['칩 사각형 아래변이 묶음 위', MOD.replace('bottom: py + chipH };', 'bottom: py };')],
    ['접어도 칩 사각형을 남김', MOD.replace("chip._box = chip.classList.contains('collapsed') ? null : {", 'chip._box = {')],
    ['칩 사각형 위변 없음', MOD.replace('top: py, bottom', 'bottom')],
    ['아래 자리 끝 여백 0', MOD.replace('const E = chipSide.EDGE;', 'const E = 0;')],
    ['펼칠 쪽을 안 정함', MOD.replace('  _menuSide = chipSide.menuSide({ chipRight: px + chipW, centerX: cx });\n', '')],
    ['창 크기가 바뀔 때 ▾ 메뉴가 늘 오른쪽', MOD.replace("_positionCascade(document.getElementById('myChipMore'), menuBtn, _menuSide);", "_positionCascade(document.getElementById('myChipMore'), menuBtn, 'right');")],
    ['▾ 를 눌러 열 때 늘 오른쪽', MOD.replace('if(willOpen) _positionCascade(more, btn, _menuSide);', "if(willOpen) _positionCascade(more, btn, 'right');")],
    ['🎵 가 늘 오른쪽', MOD.replace("else _positionCascade(document.getElementById('myPlaylistBox'), menuBtn, _menuSide);", "else _positionCascade(document.getElementById('myPlaylistBox'), menuBtn, 'right');")],
    ['🎧 가 늘 오른쪽', MOD.replace("function positionMenuPopup(el, btn){ _positionCascade(el, btn, _menuSide); }", "function positionMenuPopup(el, btn){ _positionCascade(el, btn, 'right'); }")],
    ['다시 놓을 때 🎧 를 안 봄', MOD.replace("  positionMenuPopup(document.getElementById('listenBox'), menuBtn);", '  ;')],
    ['펼칠 쪽을 칩 왼쪽 끝으로', MOD.replace('chipRight: px + chipW, centerX', 'chipRight: px, centerX')],
  ];
  for(const [name, m] of sideMuts){
    let red = false;
    try{ red = judgeSide(m).some(([ok]) => !ok); }catch(_){ red = true; }
    chk(m !== MOD && red, '  mutation test: ' + name + ' → 빨강' + (m === MOD ? ' — 바꿀 글을 못 찾음' : ''));
  }
}
{
  /* ▾ 메뉴 반전 기억 — 펼칠 쪽이 바뀌면 처음부터. 창 1000 · 메뉴 폭 150 · 반전 판정은 «원래 쪽 여유 < 156 이면 반전 · 반전 뒤 186 이상이면 복귀» */
  const flipRun = (src) => {
    const mod = build(src, null, {});
    const menu = { style: {}, offsetWidth: 150, offsetHeight: 100, classList: { contains: () => false } };
    const at = (l) => ({ getBoundingClientRect: () => ({ left: l, right: l + 28, top: 100 }) });
    mod._positionCascade(menu, at(900), 'right');   // 오른쪽 여유 72 — 왼쪽으로 반전
    const a = parseFloat(menu.style.left);
    mod._positionCascade(menu, at(170), 'left');    // 메뉴가 캐릭터 왼쪽으로 옮겨 감 — 왼쪽 여유 170(156 ~ 186 사이)
    return { a, b: parseFloat(menu.style.left) };
  };
  const fr = flipRun(MOD);
  chk(fr.a === 900 - 150 - 2 && fr.b === 170 - 150 - 2, '▾ 메뉴 · 펼칠 쪽이 왼쪽으로 바뀌면 지난 반전 기억을 버리고 왼쪽으로 — ' + JSON.stringify(fr));
  const bad = MOD.replace("if(menuEl._cascadePrefer !== preferSide){ menuEl._cascadePrefer = preferSide; menuEl._cascadeFlipped = false; }", '');
  chk(bad !== MOD && flipRun(bad).b !== 170 - 150 - 2, '  mutation test — 반전 기억을 안 버리면 캐릭터 쪽으로 열려 빨강');
}
say('── 4. 😊 이모티콘 팔레트 자리 — 묶음 · 레벨 바 · 이름표를 넘겨 덮지 않는 자리에(status/popup-place.js · B-1211-2)');
/* 창 1000×800 · 캐릭터가 작업표시줄 바로 위 — 레벨 바 → 이름표 → [😊 | ▾] 묶음. 팔레트를 연 채 자리 함수를 돌려 적힌 left/top 을 본다 */
const PLACE_SRC = ["popup-place.js","parts/status/popup-place.js","app/parts/status/popup-place.js"].map(read).find(Boolean);
function demojiRun(src, o){
  const any = anything();
  const R = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h });
  const rect = (r) => ({ style: {}, getBoundingClientRect: () => r });
  const rs = { exp: R(460, 720, 80, 6), np: R(440, 728, 120, 18), group: R(470, 752, 60, 26), btn: R(470, 752, 30, 26) };
  const box = { style: {}, offsetWidth: 200, offsetHeight: 212, classList: { contains: (c) => c === 'hidden' ? !!(o && o.hidden) : false } };
  const els = { myDemojiBox: box, myDemojiBtn: rect(rs.btn), myChipGroup: rect(rs.group) };
  const me = { isMe: true, expBarEl: rect(rs.exp), namePlateEl: Object.assign(rect(rs.np), { style: { display: (o && o.npHidden) ? 'none' : 'block' } }) };
  const doc = new Proxy({}, { get: (t, k) => k === 'getElementById' ? (id => els[id] || null) : any });
  const w = {}; new Function('window', 'module', PLACE_SRC)(w, undefined);
  const mod = build(src, doc, { seats: [me], popupPlace: w.TwPopupPlace });
  mod._repositionOpenChipPopups();
  const l = parseFloat(box.style.left), t = parseFloat(box.style.top);
  const pr = R(l, t, 200, 212);
  const hit = (r) => w.TwPopupPlace.overlapArea(pr, r) > 0;
  return { l, t, set: box.style.left !== undefined, hitGroup: hit(rs.group), hitNp: hit(rs.np), hitExp: hit(rs.exp), inView: l >= 8 && t >= 8 && l + 200 <= 992 && t + 212 <= 792 };
}
function judgeDemoji(src){
  const a = demojiRun(src);
  const h = demojiRun(src, { hidden: true });
  return a.set && !a.hitGroup && !a.hitNp && !a.hitExp && a.inView && !h.set;
}
{
  const a = demojiRun(MOD);
  chk(judgeDemoji(MOD), '★ 화면 아래에서 열어도 ▾ 묶음 · 레벨 바 · 이름표를 안 덮고 화면 안 — left ' + a.l + ' · top ' + a.t + ' · 닫혀 있으면 안 건드림');
  const muts = [
    ['레벨 바 · 이름표를 안 넘김', MOD.replace('if(me) els.push(me.expBarEl, me.namePlateEl);', '')],
    ['옛 캐스케이드로 되돌림', MOD.replace('  _positionDemojiBox();', "  _positionCascade(document.getElementById('myDemojiBox'),  document.getElementById('myDemojiBtn'), 'right');")],
    ['닫혀 있어도 자리 적음', MOD.replace("if(!box || !btn || box.classList.contains('hidden')) return;\n  const me", 'if(!box || !btn) return;\n  const me')],
  ];
  for(const [name, m] of muts){
    let red = false;
    try{ red = !judgeDemoji(m); }catch(_){ red = true; }
    chk(m !== MOD && red, '  mutation test: ' + name + ' → 빨강' + (m === MOD ? ' — 바꿀 글을 못 찾음' : ''));
  }
}
say('── 4. ✨ 커스텀 상태 열기 — 라이선스를 모르면 «프리미엄 전용» 대신 «확인 중»(CLAUDE.md «모르는 값»)');
/* 함수 하나(_openCustomStatusBox)를 떼어 가짜 deps 로 굴린다 — 프리미엄 갈래는 DOM 을 만지기 전에 끝난다 */
function openBoxRun(src, gate){
  const i = src.indexOf('  function _openCustomStatusBox(){');
  if(i < 0) return null;
  let d = 0, j = src.indexOf('{', i);
  for(let k = j; k < src.length; k++){ if(src[k] === '{') d++; else if(src[k] === '}'){ d--; if(d === 0){ j = k + 1; break; } } }
  const fn = src.slice(i, j);
  const log = { toasts: [], told: 0, opened: 0 };
  const run = new Function('customStatusBox', '_premiumOn', 'premiumBlocked', 'toast', '_closeChipPopups', fn + '\nreturn _openCustomStatusBox;')(
    {}, () => gate === 'ok', (locked) => { if(gate === 'unknown'){ log.told++; return 'unknown'; } if(locked) locked(); return 'locked'; }, (m) => log.toasts.push(m), () => { log.opened++; throw new Error('stop'); });
  try{ run(); }catch(_){}
  return log;
}
function judgeBox(src){
  const u = openBoxRun(src, 'unknown'), n = openBoxRun(src, 'no');
  return !!u && !!n && u.told === 1 && !u.toasts.length && !u.opened && n.told === 0 && n.toasts.length === 1 && /프리미엄 전용/.test(n.toasts[0]) && !n.opened;
}
chk(judgeBox(MOD), '모르면 «확인 중» 한 번(상자 안 엶) · 아니면 «✨ 커스텀 상태는 프리미엄 전용이에요»');
chk(!judgeBox(MOD.replace("premiumBlocked(() => toast('✨ 커스텀 상태는 프리미엄 전용이에요'));", "toast('✨ 커스텀 상태는 프리미엄 전용이에요');")), '  mutation test — «모름» 갈래를 빼면 모르는 사람에게 «프리미엄 전용» (빨강)');
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
