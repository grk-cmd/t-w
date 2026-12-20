/* ═══ 👑 sim-weekly-challenge.js — 달성표 화면 모듈 (앱 FSD 2번 · 0.13 D5-4 에서 서버 한 벌 위로) ═══════════════════
   weekly-challenge.js 는 상태(chal-store.js)를 그리고 사용자 누름을 store 동작으로 넘긴다. 여기서는 가짜 store · 가짜 DOM 위에서 화면 쪽만 본다(store 쪽은 sim-chal-store.js).
   ・1절: 셈 — 보상 문구 · 조건 이름 · 판정 키 · 숫자 칸
   ・2절: 만들 때 — 요청 0 · DOM 없어도 던지지 않음 · 서랍 열기(프리미엄 게이트 · 잠김 · store.openDrawer) · 뽀모 서랍 닫기
   ・3절: 화면 — 불러오는 중 · 못 불러옴 [다시 시도] · 잠김 → 서랍 대신 상태 줄 · 진행 중 표 · 선지급 표식 · 종류 고르기(쉬는 중 문구 · 자동 버튼) · 지난 기록
   ・4절: 누름 → store — 시작 · 수정 · 포기 · 자동 · 체크 · [다시 적기] · [보상 받기] · 실패하면 초안을 남긴다
   ・5절: 이벤트 → 알림 — 오늘 달성 · 반복 못 채움 · 보상 받음(선지급 토스트 · 정산 팝업) · 409 알림 · reset
   ・5-2절: 팝업은 한 번에 하나(B-1117-1) — 연달아 열어도 막 하나 · 앞 것이 닫히면 다음 · 같은 팝업 연타는 한 번 · reset 이 줄을 버림
   ・5-3절: 눌렀는데 안 된 까닭(_chalWhy) — 저장 실패는 store 가 알린 한 줄뿐(화면이 또 안 알림) · 못 불러옴 E-FOCUS-04 · idle · stale 안내
   ・6절: 🎯집중 쌓기 — 판정 키가 맞을 때만 store 에 더한다 · 다른 플랫폼 조건 · keyAlt
   ・6-2절: 🎯 여러 앱 · 전체 · 폰: 세는 규칙(_chalFocusCounts · «전체» 는 폰 빼고) · 고르기 화면 → store.start 의 cfg → 서버 목표(TwChalStore.serverGoal) · 이름 · 상한
   ・7절: app.js 이음 두 줄(폰 상태 읽는 함수 · 하루 경계) 둠(나머지 배선 글자 찾기는 #1221 에서 걷었다) */
'use strict';
globalThis.TwSafeHtml = require([__dirname, process.cwd()].flatMap(d => ['safe-html.js', 'parts/shared/safe-html.js', 'app/parts/shared/safe-html.js'].map(p => require('path').join(d, p))).find(p => require('fs').existsSync(p)));
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const need = ['weekly-challenge.js', 'chal-store.js', 'app.js', 'desk-companion-prototype.html', 'pomodoro.js', 'smoke.js', 'app-boot.js'];
const SRC = {};
for(const f of need){ SRC[f] = read(f); if(SRC[f] == null){ say('  ? 원본 못 찾음 — ' + f); process.exit(2); } }
const APP = SRC['app.js'], HTML = SRC['desktop-companion-prototype.html'] || SRC['desk-companion-prototype.html'], MOD = SRC['weekly-challenge.js'], STORE = SRC['chal-store.js'];
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
const flush = async (n = 6) => { for(let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };

function mkEl(tag, id){
  const L = {}, cls = new Set(), attrs = {};
  const o = {
    tagName: tag, id: id || '', children: [], style: {}, value: '', disabled: false, title: '', onclick: null, _text: '', _html: '',
    classList: { add: (...a) => a.forEach(c => cls.add(c)), remove: (...a) => a.forEach(c => cls.delete(c)),
      toggle: (c, f) => { const on = (f === undefined) ? !cls.has(c) : !!f; on ? cls.add(c) : cls.delete(c); return on; }, contains: c => cls.has(c) },
    get textContent(){ return o._text; }, set textContent(v){ o._text = String(v); o._html = ''; },
    get innerHTML(){ return o._html; }, set innerHTML(v){ o._html = String(v); o._text = String(v).replace(/<[^>]*>/g, ''); o._kids = null; },
    getAttribute: k => (k in attrs ? attrs[k] : null), setAttribute: (k, v) => { attrs[k] = String(v); },
    appendChild(c){ o.children.push(c); return c; },
    addEventListener(t, fn){ (L[t] = L[t] || []).push(fn); },
    fire(t, ev){ (L[t] || []).forEach(fn => fn(Object.assign({ preventDefault(){}, target: o }, ev || {}))); },
    click(){ return o.onclick ? o.onclick({}) : undefined; },
    closest: () => o, remove(){ o.removed = true; }, blur(){}, querySelector: () => null,
    querySelectorAll(sel){
      if(sel !== '[data-a]') return [];
      if(!o._kids) o._kids = [...o._html.matchAll(/data-a="(\w+)"/g)].map(m => { const b = mkEl('button'); b.setAttribute('data-a', m[1]); return b; });
      return o._kids;
    },
  };
  return o;
}

/* 가짜 store — 화면이 부르는 동작을 기록하고 view() 를 손으로 정한다 */
function mkEnv(opt){
  opt = opt || {};
  const env = { toasts: [], errs: [], calls: [], popups: [], premium: opt.premium !== false, winL: {}, view: null, arcs: {}, results: {}, onChange: [], onEvent: [], idx: 4, endText: 'endText' in opt ? opt.endText : '오전 6시', mob: Object.assign({ linked: false, app: '', counting: false }, opt.mob || {}) };
  env.view = Object.assign({ load: 'ready', premium: true, day: '2026-11-13', phase: 'wd', week: {}, rec: { sec: 0, done: 0, checks: {}, fail: false, posted: false }, postFailed: false, claimFailed: false, claimable: [],
    goal: null, skipped: false, active: false, auto: false, pending: null, cells: [], s: 0, r: 0, range: '', earlyGot: false, met: false, posted: false }, opt.view || {});
  const els = new Proxy({}, { get: (t, k) => (typeof k === 'string' ? (t[k] || (t[k] = mkEl('div', k))) : undefined) });
  const getEl = id => (opt.noDom ? null : els[id]);
  /* storeCode — 진짜 chal-store 처럼 'failed' 를 돌려주기 전에 그 번호를 store 가 이미 알린다 */
  const rec = (n) => (...a) => { env.calls.push([n, ...a]); const r = env.results[n]; if(r && r.storeCode) env.errs.push(r.storeCode); return Promise.resolve(r || { ok: true }); };
  const store = {
    view: () => env.view, arcView: (p) => env.arcs[p] || { state: 'none' }, todayIdx: () => env.idx, liveGoal: () => (env.view.active ? Object.assign({ ph: env.view.phase }, env.view.goal) : null),
    onChange: (f) => env.onChange.push(f), onEvent: (f) => env.onEvent.push(f), load: () => env.view.load,
    openDrawer: () => env.calls.push(['openDrawer']), reload: (u) => env.calls.push(['reload', u]), retryPrev: () => env.calls.push(['retryPrev']), startChal: (...a) => env.calls.push(['startChal', ...a]), dayEnded: () => env.calls.push(['dayEnded']), flush: () => 'flushed',
    start: rec('start'), edit: rec('edit'), giveUp: rec('giveUp'), setAutoNext: rec('setAutoNext'), retryPost: rec('retryPost'), claimNow: rec('claimNow'),
    check: (...a) => { env.calls.push(['check', ...a]); return env.results.check || { ok: true }; },
    addFocusSec: (...a) => { env.calls.push(['addFocusSec', ...a]); return true; }, repeatAnswer: (...a) => { env.calls.push(['repeatAnswer', ...a]); return { ok: true }; },
  };
  const document = { getElementById: getEl, createElement: t => mkEl(t), activeElement: null, body: { appendChild(c){ env.popups.push(c); return c; } } };
  const ctx = { Math, JSON, String, Number, Array, Object, Promise, isFinite, parseInt, Set, console: { warn(){}, log(){} }, document,
    setTimeout: (fn) => { fn(); return 0; }, companion: { getFocusApps: async () => opt.apps || [{ key: 'win:chrome.exe', name: 'chrome.exe', title: '크롬' }] },
    _focusLogClamp(){ env.clamp = (env.clamp || 0) + 1; }, TwSafeHtml: globalThis.TwSafeHtml };
  ctx.window = ctx; ctx.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(opt.storeSrc || STORE, ctx, { filename: 'chal-store.js' });
  vm.runInContext(opt.src || MOD, ctx, { filename: 'weekly-challenge.js' });
  env.ctx = ctx; env.els = els; env.store = store;
  env.mk = () => ctx.TwWeeklyChallenge.createWeeklyChallenge({
    chalStore: store, toast: (m) => env.toasts.push(m), notifyError: (c) => env.errs.push(c), escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), formatHMS: (s) => 'T' + s,
    premiumOn: () => env.premium, appMode: () => 'run', mobileState: () => env.mob, dayEndText: () => env.endText,
    premiumBlocked: (locked) => { if(env.unknown){ env.told = (env.told || 0) + 1; return 'unknown'; } if(locked) locked(); return 'locked'; }, premiumKnown: () => !env.unknown,
  });
  env.fire = (e) => env.onEvent.forEach(f => f(e));
  env.change = () => env.onChange.forEach(f => f());
  return env;
}
const CELL = { OK: 1, NOW: 0, WAIT: -1, FAIL: -2, SKIP: -3 };
const goalF = { kind: 'focus', cfg: { key: 'win:chrome.exe', label: 'Chrome', hours: 4 } };
const runView = (o) => Object.assign({ active: true, goal: goalF, cells: [CELL.OK, CELL.OK, CELL.OK, CELL.NOW, CELL.WAIT], s: 3, r: 2, range: '11/9 ~ 11/13', todaySec: 3600, rec: { sec: 0, done: 0, checks: {}, fail: false, posted: false } }, o || {});
const pbox = (p) => p.children[0];   // 팝업 겹판 안의 상자
const shown = (e) => e.popups.filter(p => !p.removed);   // 지금 화면에 남은 어두운 막
const press = (p, a) => p && pbox(p).querySelectorAll('[data-a]').find(b => b.getAttribute('data-a') === a).click();
const sec = async (title, fn) => { say(title); try{ await fn(); }catch(e){ chk(false, '이 절을 못 돌았다 — ' + (e && e.stack || e)); } };

(async () => {
await sec('── 1. 셈', () => {
  const e = mkEnv(), C = e.mk().calc;
  const rl = (s, r, ph) => C.rewardLine(s, r, ph);
  chk(/뽑기 2회<\/b> 확정/.test(rl(4, 0, 'wd').t) && /뽑기 1회<\/b> 확정/.test(rl(2, 1, 'wd').t) && /어려워요/.test(rl(0, 1, 'wd').t) && rl(0, 1, 'wd').dim === true, '보상 문구 — 주중 확정 · 어려움');
  chk(/1회는 받았고/.test(rl(4, 0, 'wd').t) && /뽑기 1회를 받았어요/.test(rl(3, 0, 'wd').t), '  3일째부터는 선지급을 받은 문구');
  chk(/1회<\/b> 확정|뽑기 2회/.test(rl(1, 0, 'we').t) || /뽑기 1회를 받았어요/.test(rl(1, 0, 'we').t), '  주말은 1일째가 선지급');
  chk(C.cfgLabel('focus', { key: 'win:chrome.exe', label: '' }) === '🎯 chrome 4시간'.replace('4', '0') || /🎯 chrome/.test(C.cfgLabel('focus', { key: 'win:chrome.exe', label: '' })), '조건 이름 — 키에서 보이는 이름을 뽑는다');
  chk(C.cfgLabel('repeat', { text: '<b>', times: 3 }).includes('&lt;b>') && C.cfgLabel('rule') === '📋 요일별 체크표', '  남의 글은 씻는다');
  chk(JSON.stringify(C.keysOf({ key: 'mac:com.x' })) === '["mac:com.x"]' && JSON.stringify(C.keysOf({ exe: 'A.EXE' })) === '["win:a.exe"]' && C.keysOf(null).length === 0, '판정 키 — 키 · 옛 실행파일 이름 승격');
  chk(C.clampNum('', 1, 12, 4) === 4 && C.clampNum('99', 1, 12, 4) === 12 && C.clampNum('0', 1, 12, 4) === 1, '숫자 칸 — 빈 칸은 원래 값 · 범위로 자른다');
  chk(JSON.stringify(C.ruleItems({ rules: [[' a ', '', 'b']] }, 0)) === '["a","b"]', '규칙 줄 — 빈 줄 뺀다');
});

await sec('── 2. 만들 때 · 서랍 열기', async () => {
  let e = mkEnv(); const W = e.mk();
  chk(e.calls.length === 0 && e.onChange.length === 1 && e.onEvent.length === 1, '만들 때는 store 를 부르지 않는다(구독 둘만)');
  chk(typeof W.startChallenge === 'function' && typeof W.dayEnded === 'function' && typeof W.flush === 'function' && W.open && W.isOpen && W.focusTick && W.setKeyPlatform, '내놓는 이름');
  W.startChallenge('uA', { userCode: 'uA' }, 'S');
  chk(e.calls[0].join() === 'startChal,uA,[object Object],S', '시작은 store.startChal 로 넘긴다');
  W.dayEnded(); chk(e.calls[1][0] === 'dayEnded' && W.flush() === 'flushed', '하루 경계 · 로그아웃 올리기도 store 로');
  e.els.chalBtn.click();
  chk(e.calls.filter(c => c[0] === 'openDrawer').length === 1 && e.els.focusLogWin.classList.contains('chal-on') && W.isOpen(), '👑 버튼 → 서랍 열림 + store.openDrawer(서버 한 벌 받기)');
  e.els.chalBtn.click(); chk(!W.isOpen(), '  다시 누르면 닫힘');
  e.els.focusLogWin.classList.add('pomo-on'); e.els.chalBtn.click();
  chk(!e.els.focusLogWin.classList.contains('pomo-on'), '  열면 🍅 서랍은 닫힌다(같은 자리 · 하나만)');
  e = mkEnv({ premium: false }); e.mk(); e.els.chalBtn.click();
  chk(!e.els.focusLogWin.classList.contains('chal-on') && e.toasts.length === 1 && /프리미엄/.test(e.toasts[0]) && !e.calls.length, '프리미엄이 아니면 열지 않고 안내(요청 0)');
  e = mkEnv({ premium: false }); e.unknown = true; e.mk(); e.els.chalBtn.click();
  chk(!e.els.focusLogWin.classList.contains('chal-on') && !e.toasts.length && e.told === 1 && !e.calls.length, '★ 라이선스를 모르면(서버 확인 전) «프리미엄 전용» 대신 «확인 중» 한 번 · 열지 않음(요청 0)');
  e = mkEnv({ view: { load: 'locked' } }); e.mk(); e.els.chalBtn.click();
  chk(!e.els.focusLogWin.classList.contains('chal-on') && /프리미엄/.test(e.toasts[0]), '서버가 «프리미엄 아님» 이라 한 뒤에도 같다(잠김)');
  e = mkEnv({ noDom: true }); let ok = true; try{ e.mk(); }catch(_){ ok = false; }
  chk(ok, 'DOM 이 없어도 던지지 않는다');
});

await sec('── 3. 화면', async () => {
  let e = mkEnv({ view: { load: 'loading', phase: null } }); let W = e.mk(); W.open(true);
  chk(e.els.chalState.style.display === 'block' && /불러오는 중/.test(e.els.chalStateMsg.textContent) && e.els.chalRun.style.display === 'none' && e.els.chalPick.style.display === 'none' && e.els.chalRetryBtn.style.display === 'none', '받는 중 — «불러오는 중» 만 · 서랍 화면 없음 · 다시 시도 없음');
  e = mkEnv({ view: { load: 'failed', phase: null } }); W = e.mk(); W.open(true);
  chk(/못 불러왔어요/.test(e.els.chalStateMsg.textContent) && e.els.chalRetryBtn.style.display === 'inline-block', '못 받음 — «못 불러왔어요» + [다시 시도]');
  e.els.chalRetryBtn.click(); chk(e.calls.some(c => c[0] === 'reload' && c[1] === true), '  [다시 시도] → store.reload(사용자가 누름)');
  e = mkEnv({ view: { load: 'locked', premium: false, phase: null } }); W = e.mk(); W.open(true);
  chk(/프리미엄 전용/.test(e.els.chalStateMsg.textContent) && e.els.chalRetryBtn.style.display === 'none', '잠김 — 프리미엄 안내(실패 아님 · 다시 시도 없음)');
  e = mkEnv({ view: { load: 'idle', premium: false, phase: null } }); e.unknown = true; W = e.mk(); W.open(true);
  chk(/확인하는 중/.test(e.els.chalStateMsg.textContent) && !/프리미엄 전용/.test(e.els.chalStateMsg.textContent), '★ 라이선스를 모르면 상태 줄도 «확인하는 중» — «프리미엄 전용» 이 아니다');
  e = mkEnv({ view: runView({ earlyGot: true }) }); W = e.mk(); W.open(true);
  const wk = e.els.chalWeek.innerHTML;
  chk(e.els.chalState.style.display === 'none' && e.els.chalRun.style.display === 'block' && e.els.chalPick.style.display === 'none', '진행 중 — 표 화면');
  chk((wk.match(/chal-day/g) || []).length === 5 && (wk.match(/✓/g) || []).length === 3 && (wk.match(/✗/g) || []).length === 0 && /●/.test(wk) && /월<\/div>/.test(wk) && /금<\/div>/.test(wk), '  칸 5 · ✓ 3 · ● 1 · 요일 라벨');
  chk((wk.match(/chal-pay/g) || []).length === 1, '  선지급을 받았으면 세 번째 ✓ 칸에 표식 하나')
  chk(/T3600 \/ T14400/.test(e.els.chalToday.innerHTML) && /Chrome/.test(e.els.chalToday.innerHTML) && /3일 달성/.test(e.els.chalRunCount.textContent) && /11\/9 ~ 11\/13/.test(e.els.chalRunRange.innerHTML), '  🎯 오늘 카드(오늘 초는 view.todaySec — 서버 합 + 못 올린 초) · 달성 일수 · 범위')
  e = mkEnv({ view: runView({ todaySec: null }) }); e.mk().open(true);
  chk(/불러오는 중/.test(e.els.chalToday.innerHTML) && !/T0 \//.test(e.els.chalToday.innerHTML), '  ★ 오늘 초를 모르면(null) «불러오는 중» — 0 으로 그리지 않는다');
  chk(e.els.chalPostBtn.style.display === 'none' && e.els.chalClaimBtn.style.display === 'none', '  평소엔 [다시 적기] · [보상 받기] 가 안 보인다');
  e = mkEnv({ view: runView({ met: true, posted: false, postFailed: true, claimFailed: true, claimable: [{ slot: 'WEEKDAY_EARLY', amount: 1 }] }) }); W = e.mk(); W.open(true);
  chk(e.els.chalPostBtn.style.display === 'inline-block' && e.els.chalClaimBtn.style.display === 'inline-block', '서버에 못 적은 것 — [다시 적기] · [보상 받기] 가 뜬다(D5-Q3)');
  e.els.chalPostBtn.click(); e.els.chalClaimBtn.click();
  chk(e.calls.some(c => c[0] === 'retryPost') && e.calls.some(c => c[0] === 'claimNow'), '  누르면 store 로');
  e = mkEnv({ view: runView({ pending: { kind: 'focus', cfg: {} } }) }); W = e.mk(); W.open(true);
  chk(e.els.chalPendNote.style.display === 'block', '다음 날 목표가 걸려 있으면 «내일부터 적용» 줄');
  e = mkEnv({ view: { active: false, goal: null, cells: [], skipped: false } }); W = e.mk(); W.open(true);
  chk(e.els.chalPick.style.display === 'block' && e.els.chalRun.style.display === 'none' && e.els.chalAutoBtn.disabled === true, '목표 없음 — 종류 고르기 · 자동 버튼은 목표가 있어야 켜진다');
  chk(/5일/.test(e.els.chalPickLabel.textContent) && /안내|하나만/.test(e.els.chalPickHint.textContent) && e.els.chalStartWarn.style.display === 'block', '  수요일(idx 4)이면 남은 날 안내');
  e = mkEnv({ view: { active: false, goal: goalF, skipped: true, auto: true } }); W = e.mk(); W.open(true);
  chk(/쉬고 있어요/.test(e.els.chalPickHint.textContent) && e.els.chalAutoBtn.disabled === false && /자동 ✓/.test(e.els.chalAutoBtn.textContent) && e.els.chalAutoLine.style.display === 'block', '쉬는 중 — 문구 · 남은 목표로 자동 버튼 켜짐');
  e = mkEnv({ view: runView({ phase: 'we', cells: [CELL.NOW, CELL.WAIT], s: 0, r: 2 }) }); e.idx = 0; W = e.mk(); W.open(true);
  chk((e.els.chalWeek.innerHTML.match(/chal-day/g) || []).length === 2 && /토<\/div>/.test(e.els.chalWeek.innerHTML) && e.els.chalPhWe.classList.contains('on'), '주말 — 칸 2 · 토 · 일 · 세그먼트');
  e.arcs.wd = { state: 'ready', phase: 'wd', range: '11/9 ~ 11/13', kind: 'focus', cfg: goalF.cfg, cells: [1, 1, -2, -3, -3], s: 2, tickets: 1 };
  e.els.chalPhWd.click();
  chk(e.els.chalArc.style.display === 'block' && e.els.chalRun.style.display === 'none' && /2일<\/b> 달성/.test(e.els.chalArcSum.innerHTML) && /뽑기 1회/.test(e.els.chalArcSum.innerHTML) && /기록/.test(e.els.chalPhWd.textContent), '지난 기록 — 읽기 전용 화면 · 일수 · 보상');
  e.arcs.wd = { state: 'loading' }; e.change();
  chk(/불러오는 중/.test(e.els.chalArcSum.innerHTML), '  지난 주를 받는 중 문구');
  e.arcs.wd = { state: 'failed' }; e.change();
  chk(/못 불러왔어요/.test(e.els.chalArcSum.innerHTML) && e.els.chalArcRetryBtn.style.display === 'inline-block', '  못 받음 문구 + [다시 시도]');
  e.els.chalArcRetryBtn.click(); chk(e.calls.some(c => c[0] === 'retryPrev'), '  [다시 시도] → store.retryPrev(사용자가 누름)');
  e.els.chalPhWe.click(); chk(e.els.chalRun.style.display === 'block', '  지금 단계 쪽을 누르면 돌아온다');
  e = mkEnv({ view: runView({ goal: { kind: 'rule', cfg: { rules: [[], [], [], [], ['a', 'b']] } }, rec: { checks: { 0: true } } }) }); e.mk().open(true);
  chk(/1 \/ 2/.test(e.els.chalToday.innerHTML.replace(/<[^>]*>/g, '')) && /☑ a/.test(e.els.chalToday.innerHTML), '📋 규칙 카드 — 오늘 항목 체크 상태');
  e.els.chalToday.fire('click', { target: Object.assign(mkEl('div'), { getAttribute: (k) => (k === 'data-i' ? '1' : null) }) });
  chk(e.calls.some(c => c[0] === 'check' && c[1] === 1), '  항목을 누르면 store.check');
  e = mkEnv({ view: runView({ goal: { kind: 'repeat', cfg: { text: 'x', times: 3, gap: 2 } }, rec: { done: 1, fail: true } }) }); e.mk().open(true);
  chk(/1 \/ 3/.test(e.els.chalToday.innerHTML) && /시간이 모자라요/.test(e.els.chalToday.innerHTML), '🔁 반복 카드 — 횟수 · 못 채움 문구');
  e = mkEnv({ view: runView() }); e.mk().open(false); chk(!e.els.focusLogWin.classList.contains('chal-on') && e.clamp >= 1, '닫기');
});

await sec('── 4. 누름 → store', async () => {
  let e = mkEnv({ view: { active: false, goal: null, cells: [] } }); let W = e.mk(); W.open(true);
  e.els.chalKindRepeat.click();
  chk(e.els.chalSetup.style.display === 'block' && e.els.chalStartBtn.textContent === '시작', '종류를 고르면 설정 화면');
  e.els.chalStartBtn.click(); await flush();
  chk(!e.calls.some(c => c[0] === 'start') && /지킬 일/.test(e.toasts.join()), '  지킬 일이 비면 시작 안 됨 · 안내');
  const rt = e.els.chalRepeatText; rt.fire('input'); rt.value = '스트레칭'; rt.fire('input');
  e.els.chalStartBtn.click(); await flush();
  const st = e.calls.find(c => c[0] === 'start');
  chk(st && st[1] === 'wd' && st[2] === 'repeat' && st[3].text === '스트레칭' && st[3].times === 3 && st[3].gap === 2 && st[4] === false && e.els.chalSetup.style.display === 'none', '  [시작] → store.start(단계 · 종류 · 설정 · 자동) · 성공하면 설정 화면 닫힘');
  e = mkEnv({ view: { active: false, goal: null, cells: [] } }); W = e.mk(); W.open(true); e.els.chalKindRepeat.click();
  e.els.chalRepeatText.value = 'a'; e.els.chalRepeatText.fire('input'); e.results.start = { ok: false, reason: 'failed' };
  e.els.chalStartBtn.click(); await flush();
  chk(e.els.chalSetup.style.display === 'block', '★ 저장이 실패하면 초안을 남긴다(다시 누를 수 있게)');
  e.results.start = { ok: false, reason: 'dayChanged' }; e.els.chalStartBtn.click(); await flush();
  chk(e.els.chalSetup.style.display === 'none' && /날이 바뀌었어요/.test(e.toasts.join()), '  날이 바뀐 때는 초안을 버리고 안내');
  e = mkEnv({ view: { active: false, goal: null, cells: [] } }); W = e.mk(); W.open(true); e.els.chalKindRepeat.click();
  e.els.chalRepeatText.value = 'a'; e.els.chalRepeatText.fire('input'); e.results.start = { ok: false, reason: 'loading' };
  e.els.chalStartBtn.click(); await flush();
  chk(/불러오는 중/.test(e.toasts.join()) && e.els.chalSetup.style.display === 'block', '  받는 중이면 «불러오는 중이에요»');
  e = mkEnv({ view: { active: false, goal: null, cells: [] } }); W = e.mk(); W.open(true); e.els.chalKindRule.click();
  e.els.chalStartBtn.click(); await flush();
  chk(!e.calls.some(c => c[0] === 'start') && /체크표가 비어/.test(e.toasts.join()), '📋 규칙 — 세는 요일이 비면 시작 안 됨');
  e = mkEnv({ view: runView({ auto: false }) }); W = e.mk(); W.open(true);
  e.els.chalEditBtn.click();
  chk(e.els.chalSetup.style.display === 'block' && e.els.chalStartBtn.textContent === '저장', '[수정] → 설정 화면(저장)');
  e.results.edit = { ok: true, when: 'next' };
  e.els.chalStartBtn.click(); await flush();
  const ed = e.calls.find(c => c[0] === 'edit');
  chk(ed && ed[2] === 'focus' && ed[3].hours === 4 && /내일부터 적용/.test(e.toasts.join()), '  [저장] → store.edit · 다음 날 목표면(when next) «내일부터 적용» 안내');
  e = mkEnv({ view: runView({ auto: false }) }); W = e.mk(); W.open(true); e.els.chalEditBtn.click();
  e.results.edit = { ok: true, when: 'now' }; e.els.chalStartBtn.click(); await flush();
  chk(/바꾼 요일은 바로 적용됐어요/.test(e.toasts.join()) && !/내일부터 적용돼요/.test(e.toasts.join()), '  바로 적용(when now · 📋 규칙)이면 «바꾼 요일은 바로 적용됐어요» — «내일부터» 가 아니다(B-1209-6)');
  e = mkEnv({ view: runView({ auto: false }) }); W = e.mk(); W.open(true); e.els.chalEditBtn.click();
  e.results.edit = { ok: true, when: 'same' }; e.els.chalStartBtn.click(); await flush();
  chk(!/적용/.test(e.toasts.join()), '  목표가 그대로면(when same) 적용 안내 없음');
  e = mkEnv({ view: runView({ pending: { kind: 'focus', cfg: { key: 'win:x.exe', label: 'X', hours: 7 } } }) }); W = e.mk(); W.open(true); e.els.chalEditBtn.click();
  chk(e.els.chalFocusHours.value === '7', '  고칠 때는 걸려 있는 다음 날 목표부터 보여 준다');
  e = mkEnv({ view: runView() }); W = e.mk(); W.open(true);
  e.els.chalGiveupBtn.click();
  chk(e.popups.length === 1 && /정말 포기/.test(pbox(e.popups[0]).innerHTML) && !e.calls.some(c => c[0] === 'giveUp'), '[포기하기] → 확인 팝업(아직 안 보냄)');
  pbox(e.popups[0]).querySelectorAll('[data-a]').find(b => b.getAttribute('data-a') === 'ok').click(); await flush();
  chk(e.calls.some(c => c[0] === 'giveUp' && c[1] === 'wd'), '  확인 → store.giveUp');
  e = mkEnv({ view: runView() }); W = e.mk(); W.open(true); e.els.chalGiveupBtn.click();
  pbox(e.popups[0]).querySelectorAll('[data-a]').find(b => b.getAttribute('data-a') === 'no').click(); await flush();
  chk(!e.calls.some(c => c[0] === 'giveUp'), '  취소 → 안 보냄');
  e = mkEnv({ view: { active: false, goal: goalF, skipped: true, auto: false } }); W = e.mk(); W.open(true);
  e.els.chalAutoBtn.click(); await flush();
  chk(e.calls.some(c => c[0] === 'setAutoNext' && c[1] === 'wd' && c[2] === true), '[자동] → store.setAutoNext(지금 단계 · 반대로)');
  e = mkEnv({ view: runView() }); W = e.mk(); W.open(true); e.results.check = { ok: false, reason: 'loading' };
  e.els.chalToday.fire('click', { target: Object.assign(mkEl('div'), { getAttribute: () => '0' }) });
  chk(true, '(체크가 막히면 안내) 던지지 않는다');
});

await sec('── 5. 이벤트 → 알림', async () => {
  const e = mkEnv({ view: runView() }); const W = e.mk(); W.open(true);
  e.fire({ type: 'today', count: 3 }); chk(e.toasts.pop() === '👑 오늘 달성! 3일째', '오늘 달성 → «👑 오늘 달성! n일째»');
  e.fire({ type: 'repeatFail' }); chk(/시간이 모자라요/.test(e.toasts.pop()), '반복 못 채움 → 토스트');
  e.fire({ type: 'conflict' }); chk(e.toasts.pop() === '다른 기기에서 바꾼 내용을 받아왔어요', '409 → «다른 기기에서 바꾼 내용을 받아왔어요»');
  e.fire({ type: 'claimed', settle: false, amount: 1, phKey: 'wd', early: 0 }); chk(/뽑기 1회를 받았어요/.test(e.toasts.pop()), '선지급 받음 → 토스트');
  e.fire({ type: 'claimed', settle: true, amount: 1, early: 1, s: 4, phKey: 'wd', cells: [1, 1, 1, 1, -2] });
  chk(e.popups.length === 1 && /가챠 뽑기 1회/.test(pbox(e.popups[0]).innerHTML) && /합계 2회/.test(pbox(e.popups[0]).innerHTML) && /월·화·수·목/.test(pbox(e.popups[0]).innerHTML), '정산 받음 → 팝업(받은 양 · 먼저 받은 1회까지 합계 · 지킨 요일)');
  pbox(e.popups[0]).querySelectorAll('[data-a]')[0].click();
  const r = mkEnv({ view: runView({ goal: { kind: 'repeat', cfg: { text: 'x', times: 3, gap: 2 } }, rec: { done: 1 } }) }); r.mk().open(true);
  r.fire({ type: 'repeatDue' });
  chk(r.popups.length === 1 && /반복 알림/.test(pbox(r.popups[0]).innerHTML), '반복 시각 → 팝업(했다 · 미룬다)');
  r.fire({ type: 'repeatDue' }); chk(r.popups.length === 1, '  떠 있는 동안 또 안 띄운다');
  pbox(r.popups[0]).querySelectorAll('[data-a]').find(b => b.getAttribute('data-a') === 'ok').click(); await flush();
  chk(r.calls.some(c => c[0] === 'repeatAnswer' && c[1] === true), '  [했다] → store.repeatAnswer(true)');
  r.premium = false; r.fire({ type: 'repeatDue' }); chk(r.popups.length === 1, '프리미엄이 아니면 반복 알림도 안 띄운다(게이트)');
  e.fire({ type: 'reset' }); chk(true, 'reset 이벤트 — 던지지 않는다');
});

const popCases = async (src) => {
  const o = {};
  let e = mkEnv({ src, view: runView() }); e.mk().open(true);
  e.els.chalGiveupBtn.click();
  e.fire({ type: 'claimed', settle: true, slot: 'WEEKDAY_SETTLE', amount: 1, early: 1, s: 4, phKey: 'wd', cells: [1, 1, 1, 1, -2] });
  o.oneLayer = shown(e).length === 1 && /정말 포기/.test(pbox(shown(e)[0]).innerHTML);
  press(shown(e)[0], 'no'); await flush();
  o.nextAfter = shown(e).length === 1 && /가챠 뽑기 1회/.test(pbox(shown(e)[0]).innerHTML) && !e.calls.some(c => c[0] === 'giveUp');
  press(shown(e)[0], 'ok'); await flush();
  o.allClosed = shown(e).length === 0;
  e = mkEnv({ src, view: runView() }); e.mk().open(true);
  e.els.chalGiveupBtn.click(); e.els.chalGiveupBtn.click();
  o.dupOne = e.popups.length === 1;
  press(shown(e)[0], 'ok'); await flush();
  o.dupOnce = e.calls.filter(c => c[0] === 'giveUp').length === 1 && shown(e).length === 0;
  o.dup = o.dupOne && o.dupOnce;
  e = mkEnv({ src, view: runView() }); e.mk().open(true);
  e.fire({ type: 'claimed', settle: true, slot: 'WEEKDAY_SETTLE', prev: true, amount: 1, early: 0, s: 4, phKey: 'wd', cells: [] });
  e.fire({ type: 'claimed', settle: true, slot: 'WEEKDAY_SETTLE', amount: 2, early: 0, s: 5, phKey: 'wd', cells: [] });
  press(shown(e)[0], 'ok'); await flush();
  o.twoWeeks = e.popups.length === 2 && shown(e).length === 1;
  e = mkEnv({ src, view: runView() }); e.mk().open(true);
  e.els.chalGiveupBtn.click();
  e.fire({ type: 'claimed', settle: true, slot: 'WEEKEND_SETTLE', amount: 1, early: 0, s: 2, phKey: 'we', cells: [] });
  e.fire({ type: 'reset' }); await flush();
  o.resetDrop = shown(e).length === 0 && e.popups.length === 1 && !e.calls.some(c => c[0] === 'giveUp');
  e = mkEnv({ src, view: runView({ goal: { kind: 'repeat', cfg: { text: 'x', times: 3, gap: 2 } }, rec: { done: 1 } }) }); e.mk().open(true);
  e.fire({ type: 'claimed', settle: true, slot: 'WEEKDAY_SETTLE', amount: 1, early: 0, s: 4, phKey: 'wd', cells: [] });
  e.fire({ type: 'repeatDue' });
  o.repeatSkip = e.popups.length === 1;
  return o;
};
await sec('── 5-2. 팝업은 한 번에 하나(B-1117-1)', async () => {
  const o = await popCases(MOD);
  chk(o.oneLayer, '포기 확인이 떠 있는데 정산 팝업이 와도 어두운 막은 하나(앞 것이 위에 그대로)');
  chk(o.nextAfter, '  앞 것을 닫으면 다음 팝업(정산)이 뜬다 · [취소] 는 안 보냄');
  chk(o.allClosed, '  다 닫으면 막이 남지 않는다');
  chk(o.dup, '[포기하기] 연타 — 확인 팝업 하나 · 보내기도 한 번');
  chk(o.twoWeeks, '지난 주 · 이번 주 정산은 다른 팝업 — 차례로 둘 다 보인다');
  chk(o.resetDrop, 'reset(계정 바뀜) — 떠 있는 것 · 기다리는 것을 다 버린다(앞 계정 포기를 보내지 않음)');
  chk(o.repeatSkip, '다른 팝업이 떠 있으면 반복 알림은 건너뛴다(store 가 다음 틱에 또 알린다)');
});

const whyCases = async (src) => {
  const one = async (btn, res, view, setup) => {
    const e = mkEnv({ src, view: runView(Object.assign({ goal: goalF }, view || {})) }); e.mk().open(true);
    if(setup) setup(e);
    Object.assign(e.results, res);
    e.els[btn].click(); await flush();
    if(btn === 'chalGiveupBtn') { press(shown(e)[0], 'ok'); await flush(); }
    return { errs: e.errs.join(), n: e.errs.length, toasts: e.toasts.join('|') };
  };
  return {
    saveFail: await one('chalGiveupBtn', { giveUp: { ok: false, reason: 'failed', storeCode: 'E-FOCUS-05' } }),
    autoFail: await one('chalAutoBtn', { setAutoNext: { ok: false, reason: 'failed', storeCode: 'E-FOCUS-05' } }),
    postFail: await one('chalPostBtn', { retryPost: { ok: false, reason: 'failed', storeCode: 'E-FOCUS-06' } }),
    claimFail: await one('chalClaimBtn', { claimNow: { ok: false, reason: 'failed', storeCode: 'E-FOCUS-07' } }),
    loadFail: await one('chalPostBtn', { retryPost: { ok: false, reason: 'failed' } }, null, (e) => { e.view.load = 'failed'; }),
    idle: await one('chalClaimBtn', { claimNow: { ok: false, reason: 'idle' } }),
    stale: await one('chalAutoBtn', { setAutoNext: { ok: false, reason: 'stale' } }),
    conflict: await one('chalAutoBtn', { setAutoNext: { ok: false, reason: 'conflict' } }),
  };
};
await sec('── 5-3. 눌렀는데 안 된 까닭(_chalWhy)', async () => {
  const w = await whyCases(MOD);
  chk(w.saveFail.errs === 'E-FOCUS-05' && w.autoFail.errs === 'E-FOCUS-05' && w.postFail.errs === 'E-FOCUS-06' && w.claimFail.errs === 'E-FOCUS-07'
    && [w.saveFail, w.autoFail, w.postFail, w.claimFail].every(x => x.n === 1), '★ 저장 실패(05 · 06 · 07)는 store 가 알린 한 줄뿐 — 화면이 한 번 더 notify 하지 않는다(errs 길이 1)');
  chk(w.loadFail.errs === 'E-FOCUS-04' && w.loadFail.n === 1, 'failed · 달성표를 못 불러온 상태(store 가 보내기 전에 막음 · 알림 없음) — 화면이 E-FOCUS-04(달성표를 불러오지 못했어요)');
  chk(w.idle.toasts === '지금은 달성표를 바꿀 수 없어요. 달성표를 닫았다 다시 열어 주세요' && !w.idle.errs, 'idle — «지금은 달성표를 바꿀 수 없어요. 달성표를 닫았다 다시 열어 주세요»');
  chk(w.stale.toasts === '그사이 달성표가 바뀌었어요. 확인하고 다시 눌러 주세요' && !w.stale.errs, 'stale — «그사이 달성표가 바뀌었어요. 확인하고 다시 눌러 주세요»');
  chk(!w.conflict.toasts && !w.conflict.errs, 'conflict — 여기서는 말하지 않는다(store 이벤트가 «다른 기기에서 바꾼 내용을 받아왔어요»)');
});

await sec('── 5-4. mutation test — 팝업 하나 · 까닭 안내', async () => {
  const PB = [
    ['oneLayer', '    if(!_chalPopCur) _chalPopNext();\n', '    _chalPopNext();\n', '떠 있어도 바로 띄움(막이 쌓인다)'],
    ['dup', "  if((_chalPopCur && _chalPopCur.key === key) || _chalPopQ.some(p => p.key === key)) return Promise.resolve(null);\n", '', '같은 팝업을 또 띄움'],
    ['resetDrop', "if(e.type === 'reset'){ _chalPopDrop(); ", "if(e.type === 'reset'){ ", 'reset 이 팝업을 안 버림'],
    ['twoWeeks', "'settle:' + e.slot + (e.prev ? ':prev' : '')", "'settle:' + e.phKey", '지난 주 · 이번 주 정산을 한 팝업으로 봄'],
    ['nextAfter', '  c.res(a);\n  _chalPopNext();\n', '  c.res(a);\n', '닫아도 다음 팝업을 안 띄움'],
  ];
  for(const [k, a, b, why] of PB){
    if(!MOD.includes(a)){ chk(false, 'mutation test 대상 글을 못 찾음 — ' + why); continue; }
    chk((await popCases(MOD.replace(a, b)))[k] === false, '  깨면 빨강 — ' + why);
  }
  const WB = [
    ['loadFail', "  else if(why === 'failed' && store.view().load === 'failed') notifyError(", "  else if(why === 'zz') notifyError(", '못 불러온 상태에 아무 말 없음(옛 모양)'],
    ['saveFail', "else if(why === 'failed' && store.view().load === 'failed') notifyError('E-FOCUS-04');", "else if(why === 'failed') notifyError('E-FOCUS-04');", '저장 실패에도 화면이 또 알림(두 줄)'],
    ['postFail', "else if(why === 'failed' && store.view().load === 'failed') notifyError('E-FOCUS-04');", "else if(why === 'failed') notifyError(store.view().load === 'failed' ? 'E-FOCUS-04' : 'E-FOCUS-06');", '[다시 적기] 실패를 화면이 또 알림(옛 onFail 모양)'],
    ['idle', "  else if(why === 'idle') toast(", "  else if(why === 'zz') toast(", 'idle 에 아무 말 없음(옛 모양)'],
    ['stale', "  else if(why === 'stale') toast(", "  else if(why === 'zz') toast(", 'stale 에 아무 말 없음(옛 모양)'],
  ];
  const good = await whyCases(MOD);
  for(const [k, a, b, why] of WB){
    if(!MOD.includes(a)){ chk(false, 'mutation test 대상 글을 못 찾음 — ' + why); continue; }
    const bad = (await whyCases(MOD.replace(a, b)))[k];
    chk(JSON.stringify(bad) !== JSON.stringify(good[k]), '  깨면 빨강 — ' + why);
  }
});

await sec('── 6. 🎯집중 쌓기', async () => {
  const e = mkEnv({ view: runView() }); const W = e.mk();
  const add = () => e.calls.filter(c => c[0] === 'addFocusSec');
  W.focusTick({ key: 'win:chrome.exe' }, 0.5); chk(add().length === 1 && add()[0][1] === 0.5, '판정 키가 맞으면 store 에 더한다');
  W.focusTick({ key: 'win:other.exe' }, 0.5); chk(add().length === 1, '  다른 앱이면 안 더한다');
  W.focusTick({ exeName: 'Chrome.EXE' }, 0.5); chk(add().length === 2, '  구버전 main(exeName)도 win: 으로 본다');
  W.focusTick({ key: 'win:zzz.exe', keyAlt: 'win:chrome.exe' }, 0.5); chk(add().length === 3, '  옛 규칙 키(keyAlt)가 맞아도 센다');
  W.focusTick({ key: 'win:chrome.exe', desktop: true }, 0.5); chk(add().length === 3, '★ 바탕화면 · 작업표시줄(desktop — 폴더 창과 같은 키)은 세지 않는다(B-1125-7)');
  W.focusTick({ key: 'win:chrome.exe', desktop: false }, 0); chk(add().length === 4 && add()[3][1] === 0, '  desktop 이 거짓이면 예전 판정');
  e.calls.splice(e.calls.indexOf(add()[3]), 1);
  W.setKeyPlatform('mac'); W.focusTick({ key: 'win:chrome.exe' }, 0.5);
  chk(add().length === 3, '★ 다른 플랫폼에서 등록한 조건은 센 척하지 않는다(안 쌓는다)');
  W.setKeyPlatform('win'); W.focusTick({ key: 'win:chrome.exe' }, 0.5); chk(add().length === 4, '  플랫폼이 맞으면 센다');
  const e2 = mkEnv({ view: { active: false, goal: null } }); e2.mk().focusTick({ key: 'win:chrome.exe' }, 1);
  chk(!e2.calls.some(c => c[0] === 'addFocusSec'), '집중 목표가 아니면 아무것도 안 한다');
  const e3 = mkEnv({ view: runView({ goal: { kind: 'repeat', cfg: { text: 'x', times: 1, gap: 1 } } }) }); e3.mk().focusTick({ key: 'win:chrome.exe' }, 1);
  chk(!e3.calls.some(c => c[0] === 'addFocusSec'), '  반복 · 규칙 목표에도 안 쌓는다');
});

await sec('── 6-2. 🎯 여러 앱 · 전체 · 폰', async () => {
  const C = mkEnv().mk().calc, PC = (key, reg) => ({ key, isFocusedAppRegistered: reg === true });
  const two = { keys: ['win:a.exe', 'win:b.exe'], labels: ['a', 'b'], key: 'win:a.exe', label: 'a', hours: 2 };
  chk(C.focusCounts(two, PC('win:b.exe'), null, 'win') && C.focusCounts(two, PC('win:a.exe'), null, 'win') && !C.focusCounts(two, PC('win:c.exe'), null, 'win'), '여러 개: 고른 앱 중 하나가 앞이면 센다(시간을 합친다)');
  chk(!C.focusCounts(two, null, null, 'win') && !C.focusCounts(two, null, 'Procreate', 'win'), '  PC 를 안 쓰는 중(null)이면 PC 앱은 안 센다 · 폰만 켜져도 안 센다');
  const all = { all: true, keys: ['win:a.exe'], labels: ['a'], hours: 2 };
  chk(C.focusCounts(all, PC('win:zzz.exe', true), null, 'win') && !C.focusCounts(all, PC('win:a.exe', false), null, 'win'), '전체: main 의 등록 판정(isFocusedAppRegistered · 나중에 등록한 앱도)으로 센다 · keys 사본은 판정에 안 쓴다');
  chk(!C.focusCounts(all, { key: 'win:a.exe', isFocusedAppRegistered: true, desktop: true }, null, 'win'), '  바탕화면 · 작업표시줄은 전체여도 안 센다');
  chk(!C.focusCounts(all, null, 'Procreate', 'win') && !C.focusCounts({ all: true, keys: [] }, null, '', 'win'), '★ «전체» 는 폰 시간을 세지 않는다(ALL_COUNTS_MOBILE 거짓 · 폰은 따로 골라야 센다)');
  const allMob = { all: true, keys: ['win:a.exe', 'mobile:*'], labels: ['a', '폰·태블릿'] };
  chk(C.focusCounts(allMob, null, 'Procreate', 'win') && C.focusCounts(allMob, PC('win:q.exe', true), null, 'win'), '  전체 + 폰 줄을 고르면 폰도 센다(PC 는 그대로 전체)');
  const mobOne = { keys: ['mobile:Procreate'], labels: ['Procreate'] };
  chk(C.focusCounts(mobOne, null, 'Procreate', 'win') && !C.focusCounts(mobOne, null, 'YouTube', 'win') && !C.focusCounts(mobOne, null, null, 'win') && !C.focusCounts(mobOne, PC('win:procreate.exe', true), null, 'win'), '폰 앱 하나: 그 폰 앱일 때만 · 이 PC 가 폰 시간을 안 세면(null) 안 센다');
  chk(C.focusCounts({ keys: ['mobile:*'] }, null, '', 'win') && C.focusCounts({ keys: ['mobile:*'] }, null, 'X', 'mac'), '  폰 아무 앱(mobile:*): 앱 이름을 몰라도 · 플랫폼과 상관없이');
  const mixMac = { keys: ['win:a.exe', 'mobile:*'], labels: ['a', 'p'] };
  chk(!C.focusCounts(mixMac, PC('win:a.exe'), null, 'mac') && C.focusCounts(mixMac, null, 'X', 'mac'), '  다른 플랫폼 PC 키는 안 세도 폰 키는 센다');
  chk(C.focusCounts({ key: 'win:chrome.exe', label: 'Chrome' }, PC('win:chrome.exe'), null, 'win') && !C.focusCounts({ key: 'win:chrome.exe' }, PC('win:x.exe'), null, 'win'), '옛 모양(key 하나)은 예전 판정 그대로');

  /* 쌓기: focusTick 이 같은 규칙으로 store 에 더한다(«오늘 달성» 은 이렇게 쌓인 초로만 판정) */
  let e = mkEnv({ view: runView({ goal: { kind: 'focus', cfg: mobOne } }), mob: { linked: true, app: 'Procreate', counting: true } });
  let W = e.mk(); W.focusTick(null, 2);
  chk(e.calls.filter(c => c[0] === 'addFocusSec').length === 1, '쌓기: 폰 앱을 고른 목표는 PC 를 안 써도(state null) 폰 시간을 더한다');
  e.mob.counting = false; W.focusTick(null, 2);
  chk(e.calls.filter(c => c[0] === 'addFocusSec').length === 1, '  폰 시간을 이 PC 가 안 세면(연결 안 한 PC · 4시간 넘음) 안 더한다');
  e = mkEnv({ view: runView({ goal: { kind: 'focus', cfg: { all: true, keys: [], labels: [] } } }), mob: { linked: true, app: 'Procreate', counting: true } }); W = e.mk();
  W.focusTick(null, 2); W.focusTick({ key: 'win:z.exe', isFocusedAppRegistered: true }, 1);
  chk(e.calls.filter(c => c[0] === 'addFocusSec').length === 1 && e.calls.find(c => c[0] === 'addFocusSec')[1] === 1, '  전체 목표: 폰만 켜진 시간은 안 더하고 등록 PC 앱 시간만 더한다');

  /* 이름 */
  chk(C.focusName(two) === 'a 외 1개' && C.focusName(all) === '포커싱 어플 전체' && C.focusName(allMob) === '포커싱 어플 전체 외 1개' && C.focusName({ key: 'win:chrome.exe', label: 'Chrome' }) === 'Chrome', '이름: «첫째 외 n개» · «포커싱 어플 전체» · 옛 모양은 label');
  chk(/🎯 a 외 1개 2시간/.test(C.cfgLabel('focus', two)) && /포커싱 어플 전체/.test(C.cfgLabel('focus', all)), '  조건 이름(자동 줄 · 지난 기록)도 같은 이름');
  chk(!/[—–]/.test(C.focusName(allMob) + C.cfgLabel('focus', two)), '  새 이름에 줄표(— · –)가 없다');

  /* 고르기 화면 → store.start → 서버 목표 */
  const apps = [{ key: 'win:a.exe', name: 'a.exe', title: 'A 창' }, { key: 'win:b.exe', name: 'b.exe' }];
  const pickRow = (env, i) => { const el = mkEl('div'); el.setAttribute('data-i', String(i)); return el; };
  const allRow = () => { const el = mkEl('div'); el.setAttribute('data-all', '1'); return el; };
  const open = async (o) => { const x = mkEnv(Object.assign({ apps, view: { active: false, goal: null, cells: [] } }, o)); x.mk().open(true); x.els.chalKindFocus.click(); await flush(); x.els.chalFocusPick.click(); await flush(); return x; };
  e = await open();
  let box = e.els.chalFocusList;
  chk(box.style.display === 'block' && /포커싱 어플 전체/.test(box.innerHTML) && /<b>a<\/b>/.test(box.innerHTML) && /<b>b<\/b>/.test(box.innerHTML) && !/📱/.test(box.innerHTML) && e.els.chalFocusPick.textContent === '접기', '고르기: 전체 줄 · PC 앱 줄(체크) · 폰을 연결하지 않았으면 폰 줄 없음');
  box.onclick({ target: pickRow(e, 0) }); box.onclick({ target: pickRow(e, 1) });
  chk(e.els.chalFocusApp.textContent === 'a 외 1개' && /합쳐서/.test(e.els.chalFocusHint.textContent), '  둘을 고르면 «a 외 1개» · 합쳐 잰다는 안내');
  chk(/^다음 날 오전 6시가 되기 전까지 4시간을 채워 달성하세요!/.test(e.els.chalFocusHint.textContent), '  🌅 하루 끝 시각 글을 받아 쓴다(«다음 날 오전 6시가 되기 전까지»)');
  { const e7 = await open({ endText: '오전 7시' }); e7.els.chalFocusList.onclick({ target: pickRow(e7, 0) });
    chk(/^다음 날 오전 7시가 되기 전까지 /.test(e7.els.chalFocusHint.textContent), '  🌅 하루 시작을 7시로 바꾼 사람은 «다음 날 오전 7시가 되기 전까지»'); }
  { const eN = await open({ endText: null }); eN.els.chalFocusList.onclick({ target: pickRow(eN, 0) });
    chk(/^하루가 바뀌기 전까지 /.test(eN.els.chalFocusHint.textContent) && !/null/.test(eN.els.chalFocusHint.textContent), '  🌅 끝 시각을 모르면 시각 없는 문구(«하루가 바뀌기 전까지») · 6시로 짐작하지 않는다'); }
  e.els.chalStartBtn.click(); await flush();
  let st = e.calls.find(c => c[0] === 'start');
  let sg = st && e.ctx.TwChalStore.serverGoal('focus', st[3], 'wd');
  chk(sg && JSON.stringify(sg.apps) === JSON.stringify([{ key: 'win:a.exe', label: 'a' }, { key: 'win:b.exe', label: 'b' }]) && sg.app === 'win:a.exe' && !('all' in sg), '  [시작] → store.start → 서버 목표 apps 둘 · 첫째가 app');
  e = await open({ mob: { linked: true, app: 'Procreate', counting: false } }); box = e.els.chalFocusList;
  chk(/📱 폰·태블릿/.test(box.innerHTML) && /📱 Procreate/.test(box.innerHTML), '폰을 연결한 PC: 폰 줄(아무 앱 · 마지막 신호의 앱)');
  box.onclick({ target: allRow() });
  chk(e.els.chalFocusApp.textContent === '포커싱 어플 전체' && /폰 시간은 폰 줄을 따로/.test(e.els.chalFocusHint.textContent) && (box.innerHTML.match(/class="li one dim"/g) || []).length === 2, '  전체를 켜면 PC 줄은 흐리게 막히고 폰은 따로 고른다는 안내');
  box.onclick({ target: pickRow(e, 0) });
  chk(e.els.chalFocusApp.textContent === '포커싱 어플 전체' && (box.innerHTML.match(/class="li one dim"/g) || []).length === 2 && (box.innerHTML.match(/✓/g) || []).length === 3, '  전체일 때 PC 줄을 눌러도 안 바뀐다(전체 · PC 둘 체크 그대로)');
  box.onclick({ target: pickRow(e, 2) });
  e.els.chalStartBtn.click(); await flush();
  st = e.calls.find(c => c[0] === 'start'); sg = st && e.ctx.TwChalStore.serverGoal('focus', st[3], 'wd');
  chk(sg && sg.all === true && JSON.stringify(sg.apps.map(a => a.key)) === JSON.stringify(['win:a.exe', 'win:b.exe', 'mobile:*']) && sg.app === 'win:a.exe', '  전체 + 폰 아무 앱 → 서버 목표 all · apps(고른 그때 PC 목록 + 폰) · 첫째는 PC 앱');
  e = await open({ apps: [], mob: { linked: true, app: '', counting: false } }); box = e.els.chalFocusList;
  chk(e.els.chalSetup.style.display === 'block' && /먼저 등록/.test(box.innerHTML) && /📱 폰·태블릿/.test(box.innerHTML) && !/Procreate/.test(box.innerHTML), 'PC 앱이 없어도 폰을 연결했으면 폰만으로 고를 수 있다(앱 이름을 모르면 아무 앱 줄만)');
  e.els.chalStartBtn.click(); await flush();
  chk(!e.calls.some(c => c[0] === 'start') && /먼저 골라/.test(e.toasts.join()), '  아무것도 안 고르면 시작 안 됨');
  const nine = Array.from({ length: 9 }, (_, i) => ({ key: 'win:' + i + '.exe', name: i + '.exe' }));
  e = await open({ apps: nine }); box = e.els.chalFocusList;
  for(let i = 0; i < 9; i++) box.onclick({ target: pickRow(e, i) });
  e.els.chalStartBtn.click(); await flush();
  st = e.calls.find(c => c[0] === 'start');
  chk(st && st[3].keys.length === 8 && /8개까지/.test(e.toasts.join()), '상한: 8개까지(서버 APPS_MAX) · 넘기면 안내');
  {
    const c = { keys: [] }, d = {}, T = C.toggleApp;
    for(let i = 0; i < 7; i++) T(c, { key: 'win:' + i, label: String(i) }, 0);
    T(c, { key: 'mobile:*', label: 'p' }, 0);
    C.setAll(c, true, [{ key: 'win:0', label: '0' }], d);
    const added = T(c, { key: 'mobile:P', label: 'P' }, d.prevPicks.length);
    C.setAll(c, false, [], d);
    chk(added === false && c.keys.length === 8 && c.keys.includes('win:6'), '  전체를 켠 동안 폰 줄을 더해도 끌 때 되돌릴 PC 앱과 합쳐 8개를 넘지 않는다(PC 앱이 몰래 잘리지 않게)');
  }
  e = mkEnv({ apps, view: runView({ goal: { kind: 'focus', cfg: { key: 'win:gone.exe', label: 'gone', hours: 2 } } }) }); e.mk().open(true); e.els.chalEditBtn.click(); e.els.chalFocusPick.click(); await flush(); box = e.els.chalFocusList;
  chk(/<b>gone<\/b>/.test(box.innerHTML) && (box.innerHTML.match(/✓/g) || []).length === 1, '옛 목표(앱 하나)를 고칠 때: 설정에서 빠진 앱도 줄로 보이고(뺄 수 있게) 체크돼 있다');
});

await sec('── 7. app.js 이음 두 줄(둠 · 빠지면 조용히 넘어간다)', () => {
  const body = (re) => { const m = APP.match(re); return m ? m[0] : ''; };
  chk(/mobileState: \(\)=>focusLevelMod\._mobileChalState\(\)/.test(body(/const weeklyChal = TwWeeklyChallenge\.createWeeklyChallenge\(\{[\s\S]*?\n\}\);/)), 'app.js: 화면 모듈은 폰 상태를 focus-level 에서 읽는 함수로 받는다');
  chk(/focusTotalMod\.onDayEnd\(\(\)=>\{ weeklyChal\.dayEnded\(\); \}\);/.test(APP), 'app.js — 하루가 바뀌면 달성표도 이번 주를 다시 받는다');
});

await sec('── 8. mutation test', async () => {
  const probes = {
    gateUnknown: async (src) => { const e = mkEnv({ src, premium: false }); e.unknown = true; e.mk(); e.els.chalBtn.click(); const e2 = mkEnv({ src, view: { load: 'idle', premium: false, phase: null } }); e2.unknown = true; e2.mk().open(true); return !e.toasts.length && e.told === 1 && /확인하는 중/.test(e2.els.chalStateMsg.textContent); },
    gate: async (src) => { const e = mkEnv({ src, premium: false }); e.mk(); e.els.chalBtn.click(); return !e.els.focusLogWin.classList.contains('chal-on'); },
    foreign: async (src) => { const e = mkEnv({ src, view: runView() }); const W = e.mk(); W.setKeyPlatform('mac'); W.focusTick({ key: 'win:chrome.exe' }, 1); return !e.calls.some(c => c[0] === 'addFocusSec'); },
    desktop: async (src) => { const e = mkEnv({ src, view: runView() }); const W = e.mk(); W.focusTick({ key: 'win:chrome.exe', desktop: true }, 1); return !e.calls.some(c => c[0] === 'addFocusSec'); },
    keep: async (src) => { const e = mkEnv({ src, view: { active: false, goal: null, cells: [] } }); e.mk().open(true); e.els.chalKindRepeat.click(); e.els.chalRepeatText.value = 'a'; e.els.chalRepeatText.fire('input'); e.results.start = { ok: false, reason: 'failed' }; e.els.chalStartBtn.click(); await flush(); return e.els.chalSetup.style.display === 'block'; },
    now: async (src) => { const e = mkEnv({ src, view: runView({ auto: false }) }); e.mk().open(true); e.els.chalEditBtn.click(); e.results.edit = { ok: true, when: 'now' }; e.els.chalStartBtn.click(); await flush(); return /바꾼 요일은 바로 적용됐어요/.test(e.toasts.join()); },
    notReady: async (src) => { const e = mkEnv({ src, view: { load: 'failed', phase: null } }); e.mk().open(true); return e.els.chalRun.style.display === 'none' && e.els.chalState.style.display === 'block'; },
    allNoMobile: async (src) => { const e = mkEnv({ src, view: runView({ goal: { kind: 'focus', cfg: { all: true, keys: [] } } }), mob: { linked: true, app: 'P', counting: true } }); e.mk().focusTick(null, 1); return !e.calls.some(c => c[0] === 'addFocusSec'); },
    allReg: async (src) => { const e = mkEnv({ src, view: runView({ goal: { kind: 'focus', cfg: { all: true, keys: [] } } }) }); e.mk().focusTick({ key: 'win:x.exe', isFocusedAppRegistered: false }, 1); return !e.calls.some(c => c[0] === 'addFocusSec'); },
    mobPick: async (src) => { const e = mkEnv({ src, view: runView({ goal: { kind: 'focus', cfg: { keys: ['mobile:P'] } } }), mob: { linked: true, app: 'P', counting: true } }); e.mk().focusTick(null, 1); return e.calls.some(c => c[0] === 'addFocusSec'); },
    tickRule: async (src) => { const e = mkEnv({ src, view: runView({ goal: { kind: 'focus', cfg: { keys: ['mobile:P'] } } }), mob: { linked: true, app: 'P', counting: false } }); e.mk().focusTick(null, 1); return !e.calls.some(c => c[0] === 'addFocusSec'); },
    allPick: async (src) => { const c = { all: true, keys: ['win:a'], labels: ['a'] }; mkEnv({ src }).mk().calc.toggleApp(c, { key: 'win:b', label: 'b' }); return c.keys.length === 1; },
    cap: async (src) => { const c = { keys: [] }, t = mkEnv({ src }).mk().calc.toggleApp; for(let i = 0; i < 9; i++) t(c, { key: 'win:' + i, label: String(i) }, 0); return c.keys.length === 8; },
    capAll: async (src) => { const C2 = mkEnv({ src }).mk().calc, c = { all: true, keys: ['mobile:*'], labels: ['p'] }; return C2.toggleApp(c, { key: 'mobile:P', label: 'P' }, 7) === false && c.keys.length === 1; },
    giveup: async (src) => { const e = mkEnv({ src, view: runView() }); e.mk().open(true); e.els.chalGiveupBtn.click(); pbox(e.popups[0]).querySelectorAll('[data-a]').find(b => b.getAttribute('data-a') === 'no').click(); await flush(); return !e.calls.some(c => c[0] === 'giveUp'); },
  };
  const BREAKS = [
    ['gate', "if(!_premiumOn()){ try{ premiumBlocked(() => toast('👑 달성표는 프리미엄 전용이에요')); }catch(_){} return; }", '', '프리미엄 게이트를 지움'],
    ['gateUnknown', "try{ premiumBlocked(() => toast('👑 달성표는 프리미엄 전용이에요')); }", "try{ toast('👑 달성표는 프리미엄 전용이에요'); }", '★ 모르는 라이선스에 «프리미엄 전용» 안내(옛 모양)'],
    ['gateUnknown', "(!premiumKnown() ? '라이선스를 확인하는 중이에요…' : '👑 달성표는 프리미엄 전용이에요')", "'👑 달성표는 프리미엄 전용이에요'", '모르는 라이선스에 상태 줄이 «프리미엄 전용»'],
    ['foreign', "if(_chalPcForeign(pcKeys, platform)) return false;", '', '다른 플랫폼 조건을 센 척함'],
    ['desktop', "  if(!pc || pc.desktop) return false;\n", "  if(!pc) return false;\n", '바탕화면 · 작업표시줄에서도 셈'],
    ['allNoMobile', "|| (all && FOCUS_APPS.ALL_COUNTS_MOBILE)", "|| all", '«전체» 가 폰 시간도 셈'],
    ['allReg', "if(all) return pc.isFocusedAppRegistered === true;", "if(all) return true;", '전체가 등록 안 된 앱도 셈'],
    ['mobPick', "mob.includes(FOCUS_APPS.MOBILE_PREFIX + mobileApp)", "false", '고른 폰 앱을 안 셈'],
    ['tickRule', "if(_chalFocusCounts(g.cfg, state, m.counting ? m.app : null, _chalKeyPlatform)) store.addFocusSec(dt);", "if(_chalFocusCounts(g.cfg, state, m.app, _chalKeyPlatform)) store.addFocusSec(dt);", '폰 시간을 이 PC 가 안 세는데도 셈(PC 수만큼 곱절)'],
    ['allPick', "if(!app || !app.key || (c.all && !isMobileKey(app.key))) return true;", "if(!app || !app.key) return true;", '전체일 때 PC 줄이 바뀜'],
    ['cap', "else if(used >= FOCUS_APPS.APPS_MAX) return false;", "", '상한 없이 더함'],
    ['capAll', "const used = c.all ? restorePc + picks.filter(p => isMobileKey(p.key)).length : picks.length;", "const used = c.all ? 0 : picks.length;", '전체일 때 되돌릴 PC 앱 수를 안 봄'],
    ['keep', "    if(r.ok){\n      /* 오늘 판정에", "    if(true){\n      /* 오늘 판정에", '저장 실패에도 초안을 닫음'],
    ['now', "r.when === 'now') toast(", "r.when === 'zz') toast(", '바로 적용 안내를 안 띄움(B-1209-6)'],
    ['notReady', "const notReady = v.load !== 'ready' || !v.phase;", "const notReady = false;", '받기 전에도 서랍을 그림'],
    ['giveup', "[{a:'ok',t:'포기하기'},{a:'no',t:'취소',ghost:true}]).then(async a=>{\n      if(a !== 'ok') return;", "[{a:'ok',t:'포기하기'},{a:'no',t:'취소',ghost:true}]).then(async a=>{", '포기를 묻지 않고 보냄'],
  ];
  for(const [k, a, b, why] of BREAKS){
    if(!MOD.includes(a)){ chk(false, 'mutation test 대상 글을 못 찾음 — ' + why); continue; }
    chk(await probes[k](MOD) === true, '(원본은 통과) ' + why);
    chk(await probes[k](MOD.replace(a, b)) === false, '  깨면 빨강 — ' + why);
  }
});

console.log('');
console.log((fail ? '✗' : '✓') + ' 통과 ' + pass + ' · 실패 ' + fail);
process.exit(fail ? 1 : 0);
})();
