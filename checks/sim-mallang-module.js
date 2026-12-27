/* ═══ 🧸 sim-mallang-module.js — 말랑이 · 선물 화면 모듈 모양 (0.13 앱 묶음 D7-2) ═══
   [왜] mallang.js 가 window 고리 열 개(_mallangOnOpen 등)를 걸던 것을 createMallang(deps) 모양으로 바꿨다 — 동작은 그대로다.
     마이홈 창(myhome-ui) · 친구 홈 구경(myhome-visit) · 수령함(myhome-inbox)은 deps mallangMod 로 받아 부르고,
     프리미엄 판정은 전역 window._premiumOn 대신 deps premiumOn 으로 받는다.
   ・1절: 만들 때 — 싣기만 하면 window.TwMallang 하나 · 만들 때 DOM · 서버 · 저장소 · 토스트를 안 건드림 · 내놓는 이름 열 개
   ・2절: 실제로 돌린다(가짜 DOM · 가짜 서버) — 내 집 열기 · 선물 치우기 · 다시 부르기 · 지우기 · 봤음 · 남의 집 · 닫기 · 보내기 창의
          서버 부름 · 토스트 · 이 PC 저장 · 화면 상태를 한 줄씩 적어 «옮기기 전과 같은 줄» 과 견준다
          말랑이 칸은 D7-3 부터 칸 상태 주인(mallang-store.js — 진짜 모듈 · 가짜 서버 경로)으로 받는다 — 받는 줄이 getMallangImgs 대신 fetchMine · fetchOf 다.
          선물(받은 선물 · 치움 · 지우기 · 봤음 · 보내기 창)은 아직 옛 길이라 줄이 D7-2 그대로다(칸 상태 주인 검사는 sim-mallang-store.js).
   ・3절: 프리미엄 — deps premiumOn 이 폴더 · 보내기 창을 정한다(window._premiumOn 을 읽지 않는다)
   (4절 배선 글자 찾기는 #1221 에서 걷었다, 만드는 차례 · html 순서는 smoke 가 실제로 싣고 돌려 보고, 전역 이름 · typeof 가드는 sim-global-names · sim-typeof-guards 가 본다)
   ・5절: mutation test
   [실행] 러너 스테이징(평면)에서. */
'use strict';
globalThis.TwPersonName = require([__dirname, process.cwd()].flatMap(d => ['person-name.js', 'parts/shared/person-name.js', 'app/parts/shared/person-name.js'].map(p => require('path').join(d, p))).find(p => require('fs').existsSync(p)));   // 🏷️ 모듈이 부르는 이름 그리기 — 진짜 파일
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const pick = (names) => names.map(read).find(Boolean);
const P = (f, dir) => [f, 'parts/' + dir + '/' + f, 'app/parts/' + dir + '/' + f, 'apps/desktop/app/parts/' + dir + '/' + f];
const SRC = {
  ML: pick(P('mallang.js', 'myhome')), STORE: pick(P('mallang-store.js', 'myhome')), BOX: pick(P('gift-box.js', 'myhome')), GIFT: pick(P('gift-api.js', 'myhome')), AE: pick(P('api-errors.js', 'shared')), SAFE: pick(P('safe-html.js', 'shared')), RETRY: pick(P('img-retry.js', 'shared')),
};
for(const k of Object.keys(SRC)) if(!SRC[k]){ say('  ? 원본 못 찾음 — ' + k); process.exit(2); }
const flush = () => new Promise(r => setImmediate(r));
const EXPORTS = ['onOpen', 'onClose', 'applyVisit', 'reset', 'openGift'];

const loadSafe = () => { const m = { exports: {} }; new Function('window', 'module', SRC.SAFE)(undefined, m); return m.exports; };
const loadMod = (src) => { const m = { exports: {} }; new Function('window', 'module', src)(undefined, m); return m.exports; };
const loadRetry = (safe) => { const m = { exports: {} }; new Function('window', 'module', 'TwSafeHtml', SRC.RETRY)(undefined, m, safe); return m.exports; };

/* 가짜 DOM · 가짜 서버 — 부른 것을 log 에 한 줄씩 */
function mkEnv(src, o){
  o = o || {};
  const log = [], byId = {}, imgs = [], store = new Map();
  const mk = (tag) => {
    const cls = new Set(), L = {};
    const el = {
      tagName: String(tag).toUpperCase(), style: {}, children: [], parentElement: null, _id: '', textContent: '', title: '', _html: '', dataset: {},
      get id(){ return this._id; }, set id(v){ this._id = v; byId[v] = el; },
      classList: { add: (...a) => a.forEach(c => cls.add(c)), remove: (...a) => a.forEach(c => cls.delete(c)), contains: c => cls.has(c),
        toggle: (c, on) => { const v = on === undefined ? !cls.has(c) : !!on; v ? cls.add(c) : cls.delete(c); return v; } },
      set className(v){ cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => cls.add(c)); }, get className(){ return [...cls].join(' '); },
      get isConnected(){ return !!el.parentElement; },
      get innerHTML(){ return el._html; },
      set innerHTML(v){ el._html = String(v); el.children.forEach(c => { c.parentElement = null; }); el.children = []; for(const m of el._html.matchAll(/id="([^"]+)"/g)){ const c = mk('div'); c.id = m[1]; el.appendChild(c); } },
      appendChild(c){ c.parentElement = el; el.children.push(c); return c; },
      remove(){ if(el.parentElement) el.parentElement.children = el.parentElement.children.filter(x => x !== el); el.parentElement = null; if(byId[el._id] === el) delete byId[el._id]; },
      addEventListener(t, fn){ (L[t] = L[t] || []).push(fn); },
      fire(t, ev){ (L[t] || []).forEach(fn => fn(Object.assign({ preventDefault(){}, stopPropagation(){}, button: 0, clientX: 0, clientY: 0 }, ev || {}))); },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 580 }),
      querySelector: (q) => {
        if(q[0] === '#') return byId[q.slice(1)] || null;
        let hit = null; const c = q.slice(1);
        const walk = (n) => n.children.forEach(x => { if(!hit && x.classList.contains(c)) hit = x; if(!hit) walk(x); });
        if(q[0] === '.') walk(el);
        return hit;
      },
    };
    return el;
  };
  const win = mk('div'); win.id = 'myHomeWin';
  const room = mk('div'); room.id = 'mhRoomPreview';
  const tab = mk('div'); tab.className = 'mh-tab';
  class FakeImage { constructor(){ this.naturalWidth = 100; this.naturalHeight = 100; imgs.push(this); } set src(v){ this._src = v; } get src(){ return this._src; } }
  /* 가짜 서버 선물함 — 치움 · ⭐ · 지우기 · 봤음이 값을 바꾼다 */
  const srv = {
    items: o.items || [{ id: 'g1', senderName: '철수', imageUrl: 'https://x.example/g1.png', message: '안녕', starred: false, hidden: false, sentAt: 100 },
      { id: 'g2', senderName: '영희', imageUrl: 'https://x.example/g2.png', message: '', starred: true, hidden: false, sentAt: 300 },
      { id: 'g3', senderName: '민수', imageUrl: 'https://x.example/g3.png', message: '', starred: false, hidden: true, sentAt: 200 }],
    unseen: 2,
  };
  const visibleOf = { f1: [{ id: 'h1', imageUrl: 'https://x.example/h1.png', message: '' }] };
  const slotsOf = { me: [{ slot: 0, imageUrl: 'https://x.example/m1.png', enabled: true }, { slot: 1, imageUrl: 'https://x.example/m2.png', enabled: false }], f1: [{ slot: 0, imageUrl: 'https://x.example/f.png', enabled: true }] };
  const rec = (name, fn) => async (...a) => { log.push(('api ' + name + ' ' + a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')).trimEnd()); return fn(...a); };
  const ctx = {
    console: { log(){}, warn(){}, error(){} }, Math: Object.assign(Object.create(Math), { random: () => 0.25 }), JSON, String, Number, Array, Object, Set, Promise, Date: class extends Date { static now(){ return 1000; } }, Error,
    document: { getElementById: (id) => byId[id] || null, createElement: mk, head: mk('head'), querySelector: (q) => (q === '.mh-tab[data-tab="friend"]' ? tab : null), querySelectorAll: () => [] },
    Image: FakeImage,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { log.push('ls ' + k + ' ' + v); store.set(k, String(v)); } },
    requestAnimationFrame: () => 1, cancelAnimationFrame(){}, setTimeout: () => 0, clearTimeout(){},
    addEventListener(){}, removeEventListener(){},
  };
  ctx.window = ctx;
  ctx.TwSafeHtml = loadSafe();
  ctx.TwPersonName = globalThis.TwPersonName;
  ctx.TwImgRetry = loadRetry(ctx.TwSafeHtml);
  /* 말랑이 칸 — 진짜 상태 주인(mallang-store.js) 위에 가짜 서버 경로 */
  const GL = loadMod(SRC.GIFT), AE = loadMod(SRC.AE);
  const giftApi = {
    fetchMine: rec('fetchMine', async () => ({ slots: slotsOf.me.map(x => Object.assign({}, x)), version: 1 })),
    fetchOf: rec('fetchOf', async (u) => ({ slots: (slotsOf[u] || []).map(x => Object.assign({}, x)), version: 1 })),
    uploadImage: rec('uploadImage', async () => 'https://x.example/new.png'),
    saveMallangs: rec('saveMallangs', async (v, sl) => ({ slots: sl.map((x, i) => ({ slot: i, imageUrl: x.imageUrl, enabled: x.enabled })), version: v + 1 })),
    reset(){},
  };
  const mallangStore = loadMod(SRC.STORE).createMallangStore({ api: giftApi, giftLib: GL, errs: AE, apiErrors: { notify: (e) => log.push('common ' + (e && e.code)) },
    notifyError: (c) => log.push('error ' + c), toast: (m) => log.push('toast ' + m) });
  const boxApi = {
    fetchBox: rec('fetchBox', async () => { if(o.holdBox) await o.holdBox.p; return { items: srv.items.map(x => Object.assign({}, x)), unseenCount: srv.unseen, starCount: srv.items.filter(x => x.starred).length, boxKeep: 30, starMax: 20 }; }),
    markSeen: rec('markSeen', async () => { srv.unseen = 0; }),
    star: rec('star', async (id, on) => { srv.items.find(x => x.id === id).starred = on; }),
    hide: rec('hide', async (id, on) => { if(o.hideFails) throw Object.assign(new Error('x'), { status: 503, code: 'X', kind: 'unavailable' }); srv.items.find(x => x.id === id).hidden = on; }),
    remove: rec('remove', async (id) => { srv.items = srv.items.filter(x => x.id !== id); }),
    fetchSentToday: rec('fetchSentToday', async () => ({ count: 3, dailyMax: 10 })),
    send: rec('send', async () => ({ giftId: 'x', sentToday: 4, dailyMax: 10 })),
    fetchVisible: rec('fetchVisible', async (u) => ({ items: visibleOf[u] || [], visibleCount: (visibleOf[u] || []).length, recipientCap: 30 })),
    reset(){},
  };
  const giftBox = loadMod(SRC.BOX).createGiftBox({ api: boxApi, giftLib: GL, errs: AE, apiErrors: { notify: (e) => log.push('common ' + (e && e.code)) },
    notifyError: (c) => log.push('error ' + c), toast: (m) => log.push('toast ' + m), rtOn: () => () => {}, requestIds: { idFor: (k) => k, settle(){} } });
  const deps = {
    toast: (m) => log.push('toast ' + m),
    getMyUserId: () => 'me',
    premiumOn: () => !!o.premium,
    premiumBlocked: (locked) => { if(o.unknown){ log.push('told 확인 중'); return 'unknown'; } if(locked) locked(); return 'locked'; },
    mallangStore,
    giftBox,
    mallangLayer: { on: () => true, set(){}, onChange: () => () => {} },   // 🧸 말랑이 보이기 — 숨기기는 sim-mallang-hide
  };
  if(o.windowPremium !== undefined) ctx._premiumOn = () => o.windowPremium;
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'mallang.js' });
  const m = ctx.TwMallang.createMallang(deps);
  const loadAll = () => { imgs.splice(0).forEach(im => im.onload && im.onload()); };
  const guys = () => (byId.mlLayer ? byId.mlLayer.children.filter(c => c.className === 'ml-guy').length : 0);
  const state = (what) => log.push('state ' + what + ' 폴더=' + (byId.mlFolder ? 'O' : 'X') + ' 말랑이=' + guys()
    + ' 배지=' + ((tab.children.find(c => c.className === 'ml-giftbadge') || {}).textContent || '-') + ' 선물창=' + (byId.mlGift ? 'O' : 'X'));
  return { ctx, m, log, byId, store, loadAll, guys, state, giftBox, srv };
}

/* 같은 순서로 불러 본다 — 마이홈 열기 → 선물 치우기 → 다시 부르기 → ⭐ 풀고 지우기 → 서브탭(봤음) → 새 선물(신호) → 남의 집 → 내 집 → 닫기 → 보내기 창 → 계정 놓음 */
async function drive(src, o){
  const e = mkEnv(src, o);
  const { m, log, giftBox } = e;
  await m.onOpen('me', false); await flush(); e.loadAll(); e.state('내 집 열기');
  const live = e.byId.mlLayer.children.filter(c => c.className === 'ml-guy');
  if(live[0]) live[0].fire('contextmenu');   // 첫 선물(g1) 우클릭 = 선물함으로 치움
  await flush(); e.state('치움');
  log.push('unhide ' + await giftBox.show('g1')); e.loadAll();   // 선물함에서 다시 부르기 — 서버가 «나옴» 으로 받으면 선물함이 목록에 올리고 화면이 띄운다
  log.push('again ' + await giftBox.show('g1'));
  log.push('onScreen ' + giftBox.onScreen().map(x => x.id).join());
  await flush(); e.state('다시 부름');
  log.push('remove ' + await giftBox.remove('g2'));
  log.push('star ' + await giftBox.star('g2', false));
  log.push('remove ' + await giftBox.remove('g2'));   // 지우면 목록에서 빠지며 화면의 말랑이도 걷힌다
  e.state('지움');
  await giftBox.openTab(); e.state('봤음');
  e.srv.items.push({ id: 'g4', senderName: '새친구', imageUrl: 'https://x.example/g4.png', message: '', starred: false, hidden: false, sentAt: 400 }); e.srv.unseen = 1;
  await giftBox.pull(false); await flush(); e.loadAll(); e.state('새 선물');
  await m.applyVisit(true, 'f1'); await flush(); e.loadAll(); e.state('남의 집');
  if(e.byId.mlFolder) e.byId.mlFolder.fire('contextmenu');
  await m.applyVisit(false, 'me'); await flush(); e.loadAll(); e.state('내 집으로');
  m.onClose(); e.state('닫기');
  await m.openGift('f1', '친구'); await flush(); e.state('보내기 창');
  m.reset(); e.state('계정 놓음');
  return { log, e };
}

/* 부른 순서 · 값 — 말랑이 칸(fetchMine · fetchOf)과 선물(fetchBox · hide · star · remove · markSeen · fetchVisible · fetchSentToday)은 서버 경로. 동작이 바뀌면 여기가 어긋난다 */
const GOLDEN = [
  'api fetchMine',
  'api fetchBox',
  'state 내 집 열기 폴더=O 말랑이=2 배지=🎁2 선물창=X',
  'api hide g1 true',
  'toast 🎁 선물함으로 돌아갔어요 (선물함에서 다시 부를 수 있어요)',
  'state 치움 폴더=O 말랑이=1 배지=🎁2 선물창=X',
  'api hide g1 false',
  'unhide ok',
  'again already',
  'onScreen g1,g2',
  'state 다시 부름 폴더=O 말랑이=2 배지=🎁2 선물창=X',
  'toast 즐겨찾기한 선물은 지울 수 없어요. ⭐ 를 먼저 풀어 주세요',
  'remove starred',
  'api star g2 false',
  'star ok',
  'api remove g2',
  'remove ok',
  'state 지움 폴더=O 말랑이=1 배지=🎁2 선물창=X',
  'api fetchBox',
  'api markSeen',
  'state 봤음 폴더=O 말랑이=1 배지=- 선물창=X',
  'api fetchBox',
  'state 새 선물 폴더=O 말랑이=2 배지=🎁1 선물창=X',
  'api fetchOf f1',
  'api fetchVisible f1',
  'state 남의 집 폴더=O 말랑이=1 배지=🎁1 선물창=X',
  'toast 관람 중에는 이미지를 등록할 수 없어요',
  'state 내 집으로 폴더=O 말랑이=2 배지=🎁1 선물창=X',
  'state 닫기 폴더=O 말랑이=0 배지=🎁1 선물창=X',
  'api fetchSentToday',
  'api fetchVisible f1',
  'state 보내기 창 폴더=O 말랑이=0 배지=🎁1 선물창=O',
  'state 계정 놓음 폴더=O 말랑이=0 배지=- 선물창=X',
].join('\n');

(async () => {
  say('── 1. 만들 때');
  {
    const w = {};
    new Function('window', 'module', SRC.ML)(w, undefined);
    chk(Object.keys(w).join() === 'TwMallang' && typeof w.TwMallang.createMallang === 'function', '싣기만 하면 window.TwMallang 하나뿐(window._mallang* 고리 없음)');
    const e = mkEnv(SRC.ML, { premium: true });
    chk(e.log.length === 0 && e.store.size === 0 && !e.byId.mlLayer && !e.byId.mlFolder, '만들 때 DOM · 서버 · 저장소 · 토스트를 안 건드린다');
    chk(JSON.stringify(Object.keys(e.m)) === JSON.stringify(EXPORTS), '내놓는 이름 — ' + EXPORTS.join(' · '));
  }

  say('── 2. 실제로 돌린다');
  const NEW = await drive(SRC.ML, { premium: true });
  const L = NEW.log;
  const has = (s) => L.includes(s);
  chk(L[0] === 'api fetchMine' && L[1] === 'api fetchBox', '내 집 열기 — 내 칸 · 내 선물함을 서버 경로로 읽는다(옛 봤음 시각 읽기 없음)');
  chk(has('state 내 집 열기 폴더=O 말랑이=2 배지=🎁2 선물창=X'), '  폴더 보임 · 치우지 않은 선물 둘이 뜸(g3 는 서버가 치움) · 배지 🎁2 는 서버 unseenCount');
  chk(has('api hide g1 true') && has('toast 🎁 선물함으로 돌아갔어요 (선물함에서 다시 부를 수 있어요)') && has('state 치움 폴더=O 말랑이=1 배지=🎁2 선물창=X'),
    '나온 선물 우클릭 — 서버에 치움 · 서버 답 뒤에 안내 · 한 마리 줄어듦(이 PC 에 적지 않음)');
  chk(has('unhide ok') && has('again already') && has('onScreen g1,g2') && has('state 다시 부름 폴더=O 말랑이=2 배지=🎁2 선물창=X'),
    '다시 부르기 — 서버가 «나옴» 으로 받으면 선물함 목록에 오르고 화면이 띄움 · 두 번째는 «이미 나와 있음»');
  chk(has('remove starred') && has('api remove g2') && has('remove ok') && has('state 지움 폴더=O 말랑이=1 배지=🎁2 선물창=X'),
    '지우기 — ⭐ 는 요청 없이 막고 · 아니면 서버에서 지우고 선물함이 목록에서 빼며 화면에서도 걷힘');
  chk(has('api markSeen') && has('state 봤음 폴더=O 말랑이=1 배지=- 선물창=X'), '서브탭 — 받기 뒤 봤음(시각 없이) · 배지 지움');
  chk(has('state 새 선물 폴더=O 말랑이=2 배지=🎁1 선물창=X'), '내 집이 열려 있는 동안 선물함을 다시 받으면 전에 없던 새 선물이 바로 뜸 · 배지가 따라 바뀜(Q1 가)');
  chk(has('api fetchOf f1') && has('api fetchVisible f1') && has('state 남의 집 폴더=O 말랑이=1 배지=🎁1 선물창=X') && has('toast 관람 중에는 이미지를 등록할 수 없어요'),
    '남의 집 — 그 집 그림 · 그 집에 나온 선물 · 폴더(그 집에 그림이 있음) · 등록 창은 막음');
  chk(has('state 닫기 폴더=O 말랑이=0 배지=🎁1 선물창=X'), '닫기 — 말랑이 전부 치움');
  chk(L.filter(l => l === 'api fetchMine').length === 1 && L.filter(l => l === 'api fetchBox').length === 3, '내 칸 · 내 선물함은 이미 받았으면 다시 받지 않는다 — 내 집으로 돌아오기 · 보내기 창 열기는 요청 0(선물함은 열기 · 서브탭 · 신호 때만)');
  chk(has('api fetchSentToday') && has('api fetchVisible f1') && has('state 보내기 창 폴더=O 말랑이=0 배지=🎁1 선물창=O'), '보내기 창 — 받아 둔 내 그림 · 오늘 보낸 수 · 그 집 선물 수(서버 경로)로 창을 연다');
  chk(has('state 계정 놓음 폴더=O 말랑이=0 배지=- 선물창=X'), '계정을 놓으면(reset) 말랑이 · 열린 창 · 배지를 걷음');
  const GOLD = goldOf(L);
  chk(GOLD === GOLDEN, '★ 부른 순서 · 값 전체가 옮기기 전과 같은 줄이다(' + L.length + '줄)' + (GOLD === GOLDEN ? '' : ' — 처음 어긋난 줄: ' + firstDiff(GOLD, GOLDEN)));
  chk(!L.some(l => /^ls tw\.mallang\./.test(l)), '말랑이 칸을 이 PC 에 적지 않는다(옛 로컬 백업 걷음)');

  say('── 3. 프리미엄은 deps 로');
  {
    const no = await drive(SRC.ML, { premium: false, windowPremium: true });
    chk(no.log.includes('state 내 집 열기 폴더=X 말랑이=2 배지=🎁2 선물창=X'), 'deps premiumOn 이 거짓이면 내 집 폴더 숨김(window._premiumOn 이 참이어도)');
    chk(no.log.includes('toast 👑 말랑이 선물은 라이선스 보유자 전용이에요') && no.log.includes('state 보내기 창 폴더=X 말랑이=0 배지=🎁1 선물창=X') && !no.log.includes('api fetchSentToday'),
      '  보내기 창도 안내만 · 서버 요청 없음');
    const yes = await drive(SRC.ML, { premium: true, windowPremium: false });
    chk(yes.log.includes('state 내 집 열기 폴더=O 말랑이=2 배지=🎁2 선물창=X'), 'deps premiumOn 이 참이면 보임(window._premiumOn 이 거짓이어도)');
    chk(!/function hasLicense\(\)\{[^\n]*catch/.test(SRC.ML), '  ★ 판정이 던져도 «아님» 으로 삼키지 않는다(catch → false 없음 — CLAUDE.md «모르는 값»)');
    const unk = await drive(SRC.ML, { premium: false, unknown: true });
    chk(unk.log.includes('told 확인 중') && !unk.log.includes('toast 👑 말랑이 선물은 라이선스 보유자 전용이에요') && !unk.log.includes('api fetchSentToday'), '  ★ 라이선스를 모르면 보내기 창이 «전용이에요» 대신 «확인 중» · 서버 요청 없음');
    const unkBroke = await drive(SRC.ML.replace("premiumBlocked(() => toast('👑 말랑이 선물은 라이선스 보유자 전용이에요'));", "toast('👑 말랑이 선물은 라이선스 보유자 전용이에요');"), { premium: false, unknown: true });
    chk(!unkBroke.log.includes('told 확인 중'), '  mutation test — «모름» 갈래를 빼면 모르는 사람에게 «전용이에요»(빨강)');
  }

  say('── 4-2. 👁 미리보기 — 받아 둔 내 칸 · 선물함(남의 집 경로로 나를 묻지 않음)');
  {
    const pv = async (src) => {
      const e = mkEnv(src, { premium: true });
      await e.m.onOpen('me', false); await flush(); e.loadAll();
      const n = e.log.length;
      await e.m.applyVisit(true, 'me'); await flush(); e.loadAll();
      const inPv = e.log.slice(n);
      const owners = e.byId.mlLayer.children.filter(c => c.className === 'ml-guy' && c.dataset.gid).map(c => c.dataset.gid + (c.dataset.own === '1' ? '*' : '')).sort().join();
      const n2 = e.log.length;
      await e.m.applyVisit(false, 'me'); await flush(); e.loadAll();
      return { inPv, owners, back: e.log.slice(n2), folder: !!e.byId.mlFolder };
    };
    const r = await pv(SRC.ML);
    chk(!r.inPv.some(l => /^api /.test(l)) && r.folder, '미리보기 켜기 — 요청 0(fetchOf · fetchVisible 없음) · 폴더는 내 칸으로 판정');
    chk(r.owners === 'g1,g2', '  방문자에게 보이는 내 선물(치우지 않은 것)만 · 방문자처럼 치울 수 없다(내 것 표시 없음)');
    chk(!r.back.some(l => /^api /.test(l)), '미리보기 끄기 — 요청 0(내 칸 · 선물함 이미 받음)');
    const old = await pv(SRC.ML.replace("const own = owner === myId();", "const own = !visiting;"));
    chk(old.inPv.some(l => l === 'api fetchOf me'), '  mutation test — 미리보기에 남의 집 경로로 나를 받으면 빨강');
  }

  say('── 5. mutation test');
  {
    const brk = async (name, src, o) => { const r = await drive(src, o || { premium: true }); return goldOf(r.log) !== GOLDEN; };
    {
      const c = await drive(SRC.ML, { premium: true, hideFails: true });
      chk(c.log.includes('state 치움 폴더=O 말랑이=2 배지=🎁2 선물창=X') && c.log.includes('error E-GIFT-05') && !c.log.includes('toast 🎁 선물함으로 돌아갔어요 (선물함에서 다시 부를 수 있어요)'), '치움이 서버에서 실패하면 E-GIFT-05 · 안내 없음 · 일을 지우면 그 말랑이가 목록에 돌아와 다시 뜬다(손으로 다시 띄우지 않는다)');
    }
    chk(await brk('걷기', SRC.ML.replace("if(c.dataset && c.dataset.own === '1' && !ids.has(c.dataset.gid)){ try{ c.remove(); }catch(_){} }", '')), '목록에서 빠진 선물의 말랑이를 안 걷으면(remove extras) 빨강');
    {
      const many = [];
      for(let i = 0; i < 31; i++) many.push({ id: 'm' + i, senderName: 'x', imageUrl: 'https://x.example/m' + i + '.png', message: '', starred: false, hidden: false, sentAt: 1000 + i });
      many.push({ id: 'h0', senderName: 'x', imageUrl: 'https://x.example/h0.png', message: '', starred: false, hidden: true, sentAt: 1 });
      const full = async (src) => {
        const e = mkEnv(src, { premium: true, items: many.map(x => Object.assign({}, x)) });
        await e.m.onOpen('me', false); await flush(); e.loadAll();
        const n0 = e.guys();
        const n = e.log.length;
        const r = await e.giftBox.show('h0');
        const noReq = !e.log.slice(n).some(l => l.startsWith('api hide'));
        const c0 = e.byId.mlLayer.children[0]; if(c0) c0.fire('contextmenu');
        await flush(); e.loadAll();
        const spawned = e.byId.mlLayer.children.some(c => c.dataset.gid === 'm30');
        return { n0, r, noReq, spawned, n1: e.guys() };
      };
      const f = await full(SRC.ML);
      chk(f.n0 === 30 && f.r === 'full' && f.noReq, '화면이 가득(30)이면 선물이 31개여도 30마리 · 치운 선물을 눌러도 full · 서버 요청 0');
      chk(f.spawned && f.n1 === 30, '  한 마리를 치우면 자리가 나 «나와야 함» 이던 31번째가 바로 뜬다(늦게 뜸)');
      const sv = SRC.ML.replace("    for(const it of want){\n      if(liveFull()) break;", "    for(const it of want){\n      if(true) break;");
      chk(sv !== SRC.ML && !(await full(sv)).spawned, '  mutation test — 빠진 것을 띄우지 않으면 빨강');
    }
    {
      const late = async (src) => {
        let go; const holdBox = { p: new Promise(r => { go = r; }) };
        const e = mkEnv(src, { premium: true, holdBox });
        const open = e.m.onOpen('me', false); await flush();   // 선물함 답을 기다리는 중
        e.m.onClose(); go(); await open; await flush(); e.loadAll();
        return e.guys();
      };
      chk(await late(SRC.ML) === 0, '선물함 답을 기다리는 중 마이홈을 닫으면 늦게 온 답은 아무것도 안 띄운다');
      chk(await late(SRC.ML.replace('    giftBox.leaveHome();   // 🎁 마이홈이', '    // 🎁 마이홈이')) !== 0, '  mutation test — 닫을 때 마이홈 밖으로 알리지 않으면 늦은 답이 닫은 뒤에 뜬다(빨강)');
    }
    chk(await brk('새 선물 띄우기', SRC.ML.replace("    syncBadge();\n    syncGifts();", "    syncBadge();")), '선물함이 바뀌어도 화면을 안 맞추면(새 선물 · 치움 · 지우기) 빨강');
    {
      const r = await drive(SRC.ML.replace('function hasLicense(){ return !!premiumOn(); }', 'function hasLicense(){ return !!window._premiumOn(); }'), { premium: false, windowPremium: true });
      chk(!r.log.includes('state 내 집 열기 폴더=X 말랑이=2 배지=🎁2 선물창=X'), '전역 window._premiumOn 을 다시 읽으면 빨강');
    }
    {
      let threw = false;
      try{ const e = mkEnv(SRC.ML.replace('    openGift,                      // 🎁 보내기 창', '    // 🎁 보내기 창'), {}); threw = JSON.stringify(Object.keys(e.m)) !== JSON.stringify(EXPORTS); }catch(_){ threw = true; }
      chk(threw, '내놓는 이름이 빠지면 빨강');
    }
  }

  say((fail ? '✗' : '✓') + ' 통과 ' + pass + ' · 실패 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(err => { say('  ✗ 실행 오류 — ' + (err && err.stack || err)); process.exit(1); });

function todayStr(){ const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
/* 날짜가 들어간 줄은 «오늘» 로 바꿔 견준다 */
function goldOf(log){ return log.map(l => l.split(todayStr()).join('<오늘>')).join('\n'); }
function firstDiff(a, b){ const x = a.split('\n'), y = b.split('\n'); for(let i = 0; i < Math.max(x.length, y.length); i++) if(x[i] !== y[i]) return (i + 1) + '번째 «' + (x[i] || '없음') + '» ≠ «' + (y[i] || '없음') + '»'; return ''; }

/* 4절 판정 — quiet 면 결과만 돌려준다(mutation test) */
