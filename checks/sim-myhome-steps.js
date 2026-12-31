/* sim-myhome-steps.js — 🏠 마이홈 열기·닫기가 한 칸의 사고로 무너지지 않는가
   실행:  node checks/run.js sim-myhome-steps

   ★ 왜 이 검사가 있는가 — 제보: "친구창·우편함을 정리했는데 **말랑이 폴더**가 안 보인다."
     open() 에서 우편함 렌더가 맨몸으로 던지면 뒤(말랑이 폴더)가 통째로 안 돌았다.
     닫기는 더 위험했다, 말랑이 정리가 마지막 저장 **앞**에 맨몸으로 있어, 정리가 던지면 편집한 것이 조용히 사라졌다.

   ★ 무엇을 보는가, myhome-ui.js 의 open · close, myhome-visit.js 의 _mhApplyVisitUI 를 떼어 가짜 deps 위에서 실제로 돌린다.
     §1 열기, 친구 목록 · 페이지 로드가 던져도 말랑이 열기까지 간다 · 죽은 칸은 콘솔에 남는다 · 말랑이 열기의 거부(async)도 받는다
     §2 닫기, 마지막 저장이 말랑이 정리보다 먼저 · 정리가 던져도 저장 · 창 닫기 · 뒤 정리가 돈다 · 저장이 던져도 창이 닫힌다
     §3 관람모드, 바탕화면 훅이 던져도 말랑이 훅이 돈다 · 말랑이 훅의 거부도 받는다
     §4 mutation test, 감싸기 · 순서 · .catch 를 하나씩 빼면 빨강
     (예전 §4 말랑이 진단 문구 글자 찾기는 #1221 에서 걷었다, 폴더 판정식은 sim-mallang-module 2 · 3절이 실제로 돌린다) */
'use strict';
const fs = require('fs');
const say = console.log;
let fail = 0;
const chk = (c, m) => { say((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'parts/myhome/' + f, 'app/parts/myhome/' + f]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const UI = read('myhome-ui.js'), VISIT = read('myhome-visit.js');
if (!UI || !VISIT) { say('  ? 원본 못 찾음, myhome-ui.js · myhome-visit.js'); process.exit(2); }

/* 중괄호 짝으로 몸통을 뗀다, head 바로 뒤의 { 부터 */
function cut(src, head){
  const i = src.indexOf(head);
  if (i < 0) return null;
  let d = 0;
  for (let k = src.indexOf('{', i + head.length - 1); k < src.length; k++){
    if (src[k] === '{') d++;
    else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1);
  }
  return null;
}
const flush = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };

/* 아무 이름이나 받아 주는 가짜, 이 검사가 보지 않는 deps */
function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? undefined : P, apply: () => P, construct: () => P, set: () => true });
  return P;
}

/* 한 판, o.throws: 던지게 할 칸 이름 집합 · o.reject: 거부할 async 칸 */
function mkEnv(o){
  o = o || {};
  const log = [], errs = [];
  const boom = (name) => { log.push(name); if ((o.throws || []).includes(name)) throw new Error(name); };
  const async_ = (name) => { log.push(name); if ((o.throwSync || []).includes(name)) throw new Error(name); return (o.reject || []).includes(name) ? Promise.reject(new Error(name)) : Promise.resolve(); };
  const cls = new Set(['on']);
  const overlay = { classList: { add: (c) => { cls.add(c); log.push('overlay+' + c); }, remove: (c) => { cls.delete(c); log.push('overlay-' + c); }, contains: (c) => cls.has(c) }, querySelector: () => null };
  const doc = { getElementById: () => null, querySelectorAll: () => [] };
  const win = { _mhSyncBgmBounds(){}, _mhPreviewMode: false, _advApplyVisitUI: () => boom('advVisit') };
  const env = {
    document: doc, window: win, overlay,
    console: { error: (m) => errs.push(String(m)), warn: (m) => errs.push(String(m)), log(){} },
    requestAnimationFrame: () => 0,
    inboxMod: { renderMyHomeFriendList: () => boom('friendList'), retryIfFailed: () => boom('retry'), friendSearchToggle: () => boom('search'), inboxLeave: () => boom('inboxLeave') },
    loadMyHomePage: () => boom('loadPage'),
    setMyHomeOpen: (v) => log.push('open=' + v),
    applyDesktopRunClass: () => boom('runClass'),
    _mhGbStartWatch: () => boom('gbStart'), _mhGbStopWatch: () => boom('gbStop'),
    mallangMod: { onOpen: () => async_('mallangOpen'), onClose: () => boom('mallangClose'), applyVisit: () => async_('mallangVisit') },
    mhHooks: { HOOK: { COMMIT: 'COMMIT', BGM_DESTROY: 'BGM_DESTROY', DS_CLOSE: 'DS_CLOSE' }, call: (h) => boom('hook:' + h), has: () => false },
    myHomeSticker: () => ({ close: () => boom('stickerClose') }), _mhCloseStickerAnim: () => boom('stickerAnim'),
    _mhViewingUserId: () => o.viewing || null, getMyUserId: () => 'ME', _mhViewingDisplayName: () => '친구',
  };
  const any = anything();
  const scope = new Proxy(env, {
    has: (t, k) => typeof k === 'string' && (k in t || !(k in globalThis)),
    get: (t, k) => k === Symbol.unscopables ? undefined : (k in t ? t[k] : any),
  });
  return { env, scope, log, errs, isOn: () => cls.has('on') };
}
function runArrow(src, head, E){
  const text = cut(src, head);
  if (!text) throw new Error(head + ' 를 못 찾음');
  const fn = new Function('S', 'with(S){ return (' + text.slice(text.indexOf('=') + 1) + '); }')(E.scope);
  return fn();
}
function runVisit(src, E){
  const text = cut(src, 'function _mhApplyVisitUI(');
  if (!text) throw new Error('_mhApplyVisitUI 를 못 찾음');
  return new Function('S', 'with(S){ ' + text + '\nreturn _mhApplyVisitUI(); }')(E.scope);
}

let unhandled = 0;
process.on('unhandledRejection', () => { unhandled++; });

/* 판정, [통과?, 글] 목록 */
async function judge(ui, visit){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const tryRun = async (f) => { const u0 = unhandled; let threw = null; try { f(); } catch (e) { threw = e; } await flush(); return { threw, unh: unhandled - u0 }; };

  /* §1 열기 */
  for (const bad of ['friendList', 'loadPage']){
    const E = mkEnv({ throws: [bad] });
    const x = await tryRun(() => runArrow(ui, 'const open=()=>{', E));
    t(!x.threw && E.log.includes('mallangOpen') && E.log.includes('open=true') && E.log.includes('gbStart'),
      '§1 ' + (bad === 'friendList' ? '친구 목록' : '마이홈 페이지 로드') + '가 던져도 열기가 끝까지 간다(열림 깃발 · 방명록 뱃지 · 말랑이 열기)' + (x.threw ? ', 던짐: ' + x.threw.message : ''));
    t(E.errs.some((m) => m.includes('[마이홈 열기]')), '   죽은 칸을 «[마이홈 열기] … 실패» 로 콘솔에 남긴다');
  }
  {
    const E = mkEnv({ reject: ['mallangOpen'] });
    const x = await tryRun(() => runArrow(ui, 'const open=()=>{', E));
    t(!x.threw && x.unh === 0 && E.errs.some((m) => m.includes('[말랑이]')), '§1 말랑이 열기(async)가 거부돼도 .catch 로 받아 콘솔에 남긴다(처리 안 된 거부 0)');
    const E2 = mkEnv({ throwSync: ['mallangOpen'] });
    const x2 = await tryRun(() => runArrow(ui, 'const open=()=>{', E2));
    t(!x2.threw, '   말랑이 열기가 바로 던져도 open 은 안 던진다');
  }

  /* §2 닫기 */
  {
    const E = mkEnv({ throws: ['mallangClose'] });
    const x = await tryRun(() => runArrow(ui, 'const close=()=>{', E));
    const iSave = E.log.indexOf('hook:COMMIT'), iMl = E.log.indexOf('mallangClose');
    t(!x.threw && iSave >= 0 && iMl >= 0 && iSave < iMl, '§2 ★ 마지막 저장이 말랑이 정리보다 먼저다, 정리가 던져도 편집분이 남는다');
    t(!E.isOn() && E.log.indexOf('overlay-on') < iMl, '   창 닫기도 정리보다 먼저, 정리가 던져도 창이 남지 않는다');
    t(E.log.includes('hook:BGM_DESTROY') && E.log.includes('runClass'), '   정리가 던져도 뒤 정리(BGM 창 · 창 크기 복귀)가 돈다');
    t(E.errs.some((m) => m.includes('[마이홈 닫기]')), '   죽은 칸을 «[마이홈 닫기] … 실패» 로 콘솔에 남긴다');
  }
  {
    const E = mkEnv({ throws: ['hook:COMMIT'] });
    const x = await tryRun(() => runArrow(ui, 'const close=()=>{', E));
    t(!x.threw && !E.isOn() && E.log.includes('open=false') && E.log.includes('mallangClose'), '§2 저장이 던져도 창이 닫히고 정리가 돈다');
  }

  /* §3 관람모드 */
  {
    const E = mkEnv({ throws: ['advVisit'], viewing: 'F1' });
    const x = await tryRun(() => runVisit(visit, E));
    t(!x.threw && E.log.includes('mallangVisit'), '§3 ★ 바탕화면 훅(myhome-desktop.js)이 던져도 말랑이 훅이 돈다');
    const E2 = mkEnv({ reject: ['mallangVisit'], viewing: 'F1' });
    const x2 = await tryRun(() => runVisit(visit, E2));
    t(!x2.threw && x2.unh === 0 && E2.errs.some((m) => m.includes('[말랑이]')), '   말랑이 훅(async)의 거부도 .catch 로 받는다');
  }
  return r;
}

(async () => {
  say('=== 🏠 마이홈 열기·닫기 격리 검사 ===');
  for (const [ok, msg] of await judge(UI, VISIT)) chk(ok, msg);

  say('§4 mutation test');
  const breaks = [
    ['친구 목록을 맨몸으로', 'ui', "_step('친구 목록', ()=>inboxMod.renderMyHomeFriendList());", 'inboxMod.renderMyHomeFriendList();'],
    ['페이지 로드를 맨몸으로', 'ui', "_step('마이홈 페이지', ()=>{ loadMyHomePage(); });", 'loadMyHomePage();'],
    ['말랑이 열기의 .catch 를 뺌', 'ui', "\n        .catch(e=>console.error('[말랑이] 열기 실패', e));", ''],
    ['말랑이 정리를 저장 앞 맨몸으로', 'ui', "    _step('마지막 저장', ()=>{ mhHooks.call(mhHooks.HOOK.COMMIT, true); });", "    mallangMod.onClose();\n    _step('마지막 저장', ()=>{ mhHooks.call(mhHooks.HOOK.COMMIT, true); });"],
    ['저장을 맨몸으로', 'ui', "_step('마지막 저장', ()=>{ mhHooks.call(mhHooks.HOOK.COMMIT, true); });", 'mhHooks.call(mhHooks.HOOK.COMMIT, true);'],
    ['바탕화면 훅 감싸기를 뺌', 'visit', "  try{ if(window._advApplyVisitUI) window._advApplyVisitUI(visiting, realVisit ? _mhViewingUserId() : getMyUserId()); }\n  catch(e){ console.error('[바탕화면] 관람모드 적용 실패', e); }", '  if(window._advApplyVisitUI) window._advApplyVisitUI(visiting, realVisit ? _mhViewingUserId() : getMyUserId());'],
  ];
  for (const [name, key, a, b] of breaks){
    const ui = key === 'ui' ? UI.replace(a, b) : UI, visit = key === 'visit' ? VISIT.replace(a, b) : VISIT;
    const changed = ui !== UI || visit !== VISIT;
    let red = false;
    try { red = (await judge(ui, visit)).some(([ok]) => !ok); } catch (_) { red = true; }
    chk(changed && red, name + ' → 빨강' + (changed ? '' : ', 바꿀 글을 못 찾음'));
  }
  say('');
  if (fail){ say('문제 ' + fail + '건'); process.exit(1); }
  say('전부 통과 ✅, 한 칸이 죽어도 마이홈은 열리고 닫히고, 저장이 먼저다');
  process.exit(0);
})();
