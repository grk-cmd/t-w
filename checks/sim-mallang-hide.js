/* sim-mallang-hide.js — 마이홈 말랑이 숨기기(mallang.js · 제목줄 #mhMallangHideBtn · 설정 › 디스플레이 «마이홈 말랑이»)
   실행:  node checks/run.js sim-mallang-hide
   ★ 왜 이 검사가 있는가 — 숨기기는 다시 누를 때까지 이어진다(B-1130-2). 값의 주인은 이 PC 설정 하나(shared/device-toggle.js · tw.mhMallangLayer)라
     집을 옮기거나 마이홈 · 앱을 다시 열어도 숨긴 채여야 하고, 제목줄 버튼과 설정이 늘 같은 값이어야 한다.
     숨긴 동안 움직임 계산이 계속 돌거나, 버튼이 말랑이 없이 떠 있으면(보일 때) 안 된다.
   ・1절: mallang.js 를 가짜 DOM 에서 진짜 device-toggle.js 와 실제로 돌린다 — 누르면 가리고 이 PC 에 적음 · 숨긴 동안 멈춤 · 다시 누르면 보이고 움직임 ·
          닫았다 열어도 · 다른 집으로 가도 · 앱을 다시 켜도(같은 저장소로 새로 만듦) 숨긴 채 · 설정에서 바꾸면 화면 · 버튼이 따라옴 · 숨겨 두면 말랑이가 없어도 «보이기» 버튼
   ・2절: mutation test — 규칙 줄을 망가뜨리면 1절이 빨강인가
   ・3절: 배선, 제목줄 끌기가 이 버튼을 잡지 않음(버튼 자리 글자 찾기는 #1221 에서 걷었다) */
'use strict';
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/parts/myhome/' + f, 'app/' + f]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const MOD = read('mallang.js'), UI = read('myhome-ui.js'), DT_SRC = read('shared/device-toggle.js') || read('device-toggle.js');
if (!MOD || !UI || !DT_SRC) { say('  ? 원본 못 찾음, mallang.js · myhome-ui.js · device-toggle.js'); process.exit(2); }
const DT = (() => { const w = {}; new Function('window', 'module', DT_SRC)(w, undefined); return w.TwDeviceToggle; })();
const LAYER_KEY = 'tw.mhMallangLayer';
const mkStorage = () => { const m = {}; return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
const STORE_SRC = { store: read('mallang-store.js'), gift: read('gift-api.js'), box: read('gift-box.js'), ae: read('api-errors.js') || read('shared/api-errors.js') };
if (!STORE_SRC.store || !STORE_SRC.gift || !STORE_SRC.box || !STORE_SRC.ae) { say('  ? 원본 못 찾음 — mallang-store.js · gift-api.js · api-errors.js'); process.exit(2); }

/* 🧸 말랑이 칸 상태 주인 — 진짜 mallang-store.js 위에 가짜 서버 경로(slotsOf: 집 코드 → 칸 · 내 집은 'me') */
const loadMod = (src) => { const m = { exports: {} }; new Function('window', 'module', src)(undefined, m); return m.exports; };
function mkStore(slotsOf){
  const copy = (who) => ({ slots: (slotsOf[who] || []).map((x, i) => ({ slot: i, imageUrl: x, enabled: true })), version: 1 });
  const api = { fetchMine: async () => copy('me'), fetchOf: async (u) => copy(u), uploadImage: async () => 'https://x.example/n.png', saveMallangs: async (v, sl) => ({ slots: sl, version: v + 1 }), reset(){} };
  return loadMod(STORE_SRC.store).createMallangStore({ api, giftLib: loadMod(STORE_SRC.gift), errs: loadMod(STORE_SRC.ae), apiErrors: { notify(){} }, notifyError(){}, toast(){} });
}

/* 🎁 선물 상태 주인 — 진짜 gift-box.js 위에 가짜 서버 경로(내 선물함 = gifts.home1 · 그 집 선물 = gifts[집 코드]) */
function mkBox(gifts){
  const row = (k, g) => ({ id: k, senderName: '친구', imageUrl: g.imgUrl, message: '', starred: false, hidden: false, sentAt: 1 });
  const api = {
    fetchBox: async () => ({ items: Object.keys(gifts.home1 || {}).map((k) => row(k, gifts.home1[k])), unseenCount: 0, starCount: 0, boxKeep: 30, starMax: 20 }),
    fetchVisible: async (u) => ({ items: Object.keys(gifts[u] || {}).map((k) => ({ id: k, imageUrl: gifts[u][k].imgUrl, message: '' })), visibleCount: Object.keys(gifts[u] || {}).length, recipientCap: 30 }),
    fetchSentToday: async () => ({ count: 0, dailyMax: 10 }), send: async () => ({ giftId: 'x', sentToday: 1, dailyMax: 10 }), markSeen: async () => {}, star: async () => {}, hide: async () => {}, remove: async () => {}, reset(){},
  };
  return loadMod(STORE_SRC.box).createGiftBox({ api, giftLib: loadMod(STORE_SRC.gift), errs: loadMod(STORE_SRC.ae), apiErrors: { notify(){} }, notifyError(){}, toast(){}, rtOn: () => () => {}, requestIds: { idFor: (k) => k, settle(){} } });
}

/* 가짜 DOM — id 로 찾고 · 붙이고 · class · style · 이벤트만 진짜 */
function mkEnv(src, storage){
  const byId = {}, imgs = [], rafs = [];
  const mk = (tag) => {
    const cls = new Set(), L = {};
    const el = {
      tagName: String(tag).toUpperCase(), style: {}, children: [], parentElement: null, _id: '', textContent: '', title: '', innerHTML: '', dataset: {},
      get isConnected(){ return !!el.parentElement; },
      get id(){ return this._id; }, set id(v){ this._id = v; byId[v] = el; },
      classList: { add: (...a) => a.forEach(c => cls.add(c)), remove: (...a) => a.forEach(c => cls.delete(c)), contains: c => cls.has(c),
        toggle: (c, on) => { const v = on === undefined ? !cls.has(c) : !!on; v ? cls.add(c) : cls.delete(c); return v; } },
      set className(v){ cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => cls.add(c)); }, get className(){ return [...cls].join(' '); },
      appendChild(c){ c.parentElement = el; el.children.push(c); return c; },
      remove(){ if (el.parentElement) el.parentElement.children = el.parentElement.children.filter(x => x !== el); el.parentElement = null; },
      addEventListener(t, fn){ (L[t] = L[t] || []).push(fn); }, fire(t){ (L[t] || []).forEach(fn => fn({ preventDefault(){}, stopPropagation(){} })); },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 580 }),
      querySelector: () => null,
    };
    return el;
  };
  const win = mk('div'); win.id = 'myHomeWin';
  const room = mk('div'); room.id = 'mhRoomPreview';
  const btn = mk('span'); btn.id = 'mhMallangHideBtn'; btn.style.display = 'none';
  class FakeImage { constructor(){ this.naturalWidth = 100; this.naturalHeight = 100; imgs.push(this); } set src(v){ this._src = v; } get src(){ return this._src; } }
  const gifts = { home1: { g1: { imgUrl: 'https://x.example/a.png' }, g2: { imgUrl: 'https://x.example/b.png' } }, empty: {} };
  const giftBox = mkBox(gifts);
  const ctx = {
    console: { log(){}, warn(){} }, Math, JSON, String, Number, Array, Object, Set, Promise, Date, Error,
    document: { getElementById: (id) => byId[id] || null, createElement: mk, head: mk('head'), querySelector: () => null, querySelectorAll: () => [] },
    Image: FakeImage, localStorage: { getItem: () => null, setItem(){} },
    requestAnimationFrame: (fn) => { rafs.push(fn); return rafs.length; }, cancelAnimationFrame(){},
    setTimeout: () => 0, clearTimeout(){},
    toast(){}, getMyUserId: () => 'me',
  };
  ctx.window = ctx;
  ctx.TwSafeHtml = require([__dirname, process.cwd()].flatMap(d => ['safe-html.js', 'parts/shared/safe-html.js', 'app/parts/shared/safe-html.js'].map(p => require('path').join(d, p))).find(p => fs.existsSync(p)));   // 🛡️ 공용 씻기 — 진짜 파일
  ctx.TwImgRetry = require([__dirname, process.cwd()].flatMap(d => ['img-retry.js', 'parts/shared/img-retry.js', 'app/parts/shared/img-retry.js'].map(p => require('path').join(d, p))).find(p => require('fs').existsSync(p)));   // 🖼 말랑이 그림 한 번 더 받기 — 진짜 파일
  globalThis.TwSafeHtml = ctx.TwSafeHtml;   // img-retry.js 는 node 쪽 전역에서 TwSafeHtml 을 찾는다
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'mallang.js' });
  const layerToggle = DT.createDeviceToggle({ storage, key: LAYER_KEY });   // 🧸 app.js 와 같이 — 설정 창도 이 값 하나를 바꾼다
  const m = ctx.TwMallang.createMallang({ toast: ctx.toast, getMyUserId: ctx.getMyUserId, premiumOn: () => false, mallangStore: mkStore({}), giftBox, mallangLayer: layerToggle });
  const loadAll = () => { imgs.splice(0).forEach(im => im.onload && im.onload()); };
  const layer = () => byId.mlLayer;
  return { ctx, m, btn, layer, loadAll, rafs, layerToggle };
}
const flush = () => new Promise(r => setImmediate(r));

/* 1절 판정 — mutation test 가 같은 판정을 다시 굴린다. 실패한 줄 이름을 돌려준다. */
const NAMES = ['말랑이가 뜨면 버튼이 보인다', '처음엔 보인다', '누르면 판을 가리고 «보이기» 로 · 이 PC 에 적는다(0)', '숨긴 동안은 움직임을 멈춘다(다음 프레임을 안 건다)',
  '다시 누르면 보이고 다시 움직인다 · 이 PC 에 적는다(1)', '숨긴 채 닫았다 다시 열어도 숨긴 채', '숨긴 채 다른 집으로 가도 숨긴 채', '앱을 다시 켜도 숨긴 채 · 움직임도 멈춘 채',
  '설정에서 켜고 끄면 화면 · 제목줄 버튼이 따라온다(같은 값)', '말랑이가 없고 보이는 중이면 버튼이 없다', '숨겨 두었으면 말랑이가 없어도 «보이기» 버튼(다시 켤 길)'];
async function judge(src){
  const bad = [];
  const t = (ok, name) => { if (!ok) bad.push(name); };
  const shownHidden = (e) => e.layer().classList.contains('ml-hidden') && e.btn.textContent === '말랑이 보이기' && e.btn.style.display === 'inline';
  const shownOpen = (e) => !e.layer().classList.contains('ml-hidden') && e.btn.textContent === '말랑이 숨기기';
  try {
    const st = mkStorage();
    const e = mkEnv(src, st);
    await e.m.onOpen('home1', false); await flush(); e.loadAll();
    t(e.btn.style.display === 'inline' && e.btn.textContent === '말랑이 숨기기', NAMES[0]);
    t(!e.layer().classList.contains('ml-hidden'), NAMES[1]);
    const r0 = e.rafs.length;
    e.btn.fire('click');
    t(shownHidden(e) && st.m[LAYER_KEY] === '0' && e.layerToggle.on() === false, NAMES[2]);
    e.rafs.slice(r0).concat(e.rafs.slice(-1)).forEach(fn => { try { fn(); } catch (_) {} });
    const r1 = e.rafs.length; e.rafs.slice(-1)[0] && e.rafs.slice(-1)[0]();
    t(e.rafs.length === r1, NAMES[3]);
    e.btn.fire('click');
    t(shownOpen(e) && e.rafs.length === r1 + 1 && st.m[LAYER_KEY] === '1', NAMES[4]);
    e.btn.fire('click');
    e.m.onClose();
    await e.m.onOpen('home1', false); await flush(); e.loadAll();
    t(shownHidden(e), NAMES[5]);
    await e.m.applyVisit(true, 'home1'); await flush(); e.loadAll();
    t(shownHidden(e), NAMES[6]);
    const again = mkEnv(src, st);   // 앱을 다시 켬 — 같은 이 PC 저장소로 새로 만든다
    await again.m.onOpen('home1', false); await flush(); again.loadAll();
    const ra = again.rafs.length; again.rafs.slice(-1)[0] && again.rafs.slice(-1)[0]();
    t(shownHidden(again) && again.rafs.length === ra, NAMES[7]);
    again.layerToggle.set(true);   // 설정 › 디스플레이 «마이홈 말랑이» 가 하는 일
    const okOn = shownOpen(again) && again.rafs.length === ra + 1;
    again.layerToggle.set(false);
    t(okOn && shownHidden(again), NAMES[8]);
    const e2 = mkEnv(src, mkStorage());
    await e2.m.onOpen('empty', true); await flush(); e2.loadAll();
    t(e2.btn.style.display === 'none', NAMES[9]);
    e2.layerToggle.set(false);
    t(e2.btn.style.display === 'inline' && e2.btn.textContent === '말랑이 보이기', NAMES[10]);
  } catch (err) { bad.push('던짐 — ' + (err && err.message)); }
  return bad;
}

(async () => {
say('── 1. mallang.js 실제로 돌리기 (가짜 DOM)');
const bad = await judge(MOD);
NAMES.forEach(n => chk(!bad.includes(n), n));
chk(!bad.some(n => /^던짐/.test(n)), '던지지 않는다' + (bad.find(n => /^던짐/.test(n)) ? ' — ' + bad.find(n => /^던짐/.test(n)) : ''));
chk(/#mlLayer\.ml-hidden\{visibility:hidden;\}/.test(MOD), '  css — 숨기면 말랑이 · 하트 · 말풍선을 통째로 가린다(누를 수도 없다)');

say('── 2. mutation test — 규칙 줄을 망가뜨리면 1절이 빨강인가');
const BREAKS = [
  ['닫으면 다시 보임(예전 «잠깐» 숨기기)', "if(layer) layer.innerHTML='';\n    syncHideBtn();", "if(layer) layer.innerHTML='';\n    hidden = false;\n    syncHideBtn();"],
  ['저장된 값을 안 따름(처음엔 늘 보임)', 'let hidden = !mallangLayer.on();', 'let hidden = false;'],
  ['제목줄 버튼이 설정 값을 안 바꿈', 'function setHidden(on){ mallangLayer.set(!on); }', 'function setHidden(on){ hidden = !!on; syncHideBtn(); }'],
  ['설정이 바뀌어도 화면을 안 맞춤', '    hidden = !on;\n', ''],
  ['뜰 때 버튼을 안 고침', '      if(!rafId) rafId = requestAnimationFrame(tick);\n      syncHideBtn();', '      if(!rafId) rafId = requestAnimationFrame(tick);'],
  ['숨겨도 계속 움직임', 'if(!win || hidden){ rafId=null; return; }', 'if(!win){ rafId=null; return; }'],
  ['다시 보여도 안 깨움', 'if(!hidden && live.length && !rafId) rafId = requestAnimationFrame(tick);', ''],
  ['말랑이 없어도 버튼', "(hidden || liveCount() > 0) ? 'inline' : 'none'", "'inline'"],
];
for (const [name, a, b] of BREAKS) {
  if (!MOD.includes(a)) { chk(false, 'mutation test «' + name + '» — 바꿀 글을 못 찾음(mallang.js 가 바뀌었으면 이 표도)'); continue; }
  chk((await judge(MOD.replace(a, b))).length > 0, 'mutation test «' + name + '» → 빨강');
}

say('── 3. 배선, 제목줄 끌기가 이 버튼을 잡지 않는다(창 끌기 칸 · sim-mh-title-nodrag 와 짝)');
chk(/closest\('[^']*#mhMallangHideBtn[^']*'\)\) return;/.test(UI), '  제목줄 끌기가 이 버튼을 잡지 않는다(myhome-ui.js)');

say('');
say(fail ? ('✗ ' + fail + '건 어긋남 · 통과 ' + pass) : ('✅ 전부 통과 ' + pass + ' — 말랑이 숨기기는 다시 누를 때까지 이어진다'));
process.exit(fail ? 1 : 0);
})();
