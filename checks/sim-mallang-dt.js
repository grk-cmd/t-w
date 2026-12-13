/* sim-mallang-dt.js — 마이홈 말랑이 움직임이 모니터 주사율과 상관없이 같은 빠르기인가(mallang.js · B-1211-1)
   실행:  node checks/run.js sim-mallang-dt
   ★ 왜 이 검사가 있는가 — 말랑이는 rAF 한 번에 고정 값(WALK · GRAV · 쉬는 프레임 · 벽 오르기)만큼 움직였다.
     144Hz 모니터에서는 60Hz 의 2.4배로 빨리 걷고 · 빨리 오르고 · 짧게 쉰다. 지금은 60fps 한 칸(STEP_MS)씩 지난 시간만큼 돈다.
   ・1절: mallang.js 를 가짜 DOM 에서 실제로 돌린다 — rAF 에 시각을 넣어 60Hz · 144Hz · 30Hz 로 같은 시간을 돌리고
          걷는 자리 · 벽 오르기 시간 · 쉬는 시간이 같은지, 60Hz 는 예전(rAF 한 번 = 한 칸)과 프레임마다 똑같은지,
          오래 멈췄다 돌아온 rAF 는 따라잡지 않는지 본다
   ・2절: mutation test — 시계 줄을 망가뜨리면 1절이 빨강인가 */
'use strict';
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/parts/myhome/' + f, 'app/parts/shared/' + f, 'apps/desktop/app/parts/myhome/' + f, 'apps/desktop/app/parts/shared/' + f]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const MOD = read('mallang.js');
const SRC = { store: read('mallang-store.js'), gift: read('gift-api.js'), box: read('gift-box.js'), ae: read('api-errors.js'), safe: read('safe-html.js'), retry: read('img-retry.js') };
if (!MOD || Object.values(SRC).some(v => !v)) { say('  ? 원본 못 찾음 — mallang.js · mallang-store.js · gift-api.js · gift-box.js · api-errors.js · safe-html.js · img-retry.js'); process.exit(2); }

const loadMod = (src) => { const m = { exports: {} }; new Function('window', 'module', src)(undefined, m); return m.exports; };
const SAFE = loadMod(SRC.safe);
globalThis.TwSafeHtml = SAFE;   // img-retry.js 는 node 쪽 전역에서 TwSafeHtml 을 찾는다
const RETRY = loadMod(SRC.retry);

function mkStore(){
  const api = { fetchMine: async () => ({ slots: [], version: 1 }), fetchOf: async () => ({ slots: [], version: 1 }), uploadImage: async () => '', saveMallangs: async (v, sl) => ({ slots: sl, version: v + 1 }), reset(){} };
  return loadMod(SRC.store).createMallangStore({ api, giftLib: loadMod(SRC.gift), errs: loadMod(SRC.ae), apiErrors: { notify(){} }, notifyError(){}, toast(){} });
}
/* 선물 하나가 화면에 나오는 집 — 말랑이 한 마리를 띄우는 가장 짧은 길 */
function mkBox(){
  const row = { id: 'g1', senderName: '친구', imageUrl: 'https://x.example/a.png', message: '', starred: false, hidden: false, sentAt: 1 };
  const api = {
    fetchBox: async () => ({ items: [row], unseenCount: 0, starCount: 0, boxKeep: 30, starMax: 20 }),
    fetchVisible: async () => ({ items: [], visibleCount: 0, recipientCap: 30 }),
    fetchSentToday: async () => ({ count: 0, dailyMax: 10 }), send: async () => ({}), markSeen: async () => {}, star: async () => {}, hide: async () => {}, remove: async () => {}, reset(){},
  };
  return loadMod(SRC.box).createGiftBox({ api, giftLib: loadMod(SRC.gift), errs: loadMod(SRC.ae), apiErrors: { notify(){} }, notifyError(){}, toast(){}, rtOn: () => () => {}, requestIds: { idFor: (k) => k, settle(){} } });
}

/* 가짜 DOM — id 로 찾고 · 붙이고 · class · style 만 진짜. 창은 800×580 */
function mkEnv(src, rnd){
  const byId = {}, imgs = [], rafs = [];
  const mk = (tag) => {
    const cls = new Set();
    const el = {
      tagName: String(tag).toUpperCase(), style: {}, children: [], parentElement: null, _id: '', textContent: '', title: '', innerHTML: '', dataset: {},
      get isConnected(){ return !!el.parentElement; }, get firstChild(){ return el.children[0] || null; },
      get id(){ return this._id; }, set id(v){ this._id = v; byId[v] = el; },
      classList: { add: (...a) => a.forEach(c => cls.add(c)), remove: (...a) => a.forEach(c => cls.delete(c)), contains: c => cls.has(c),
        toggle: (c, on) => { const v = on === undefined ? !cls.has(c) : !!on; v ? cls.add(c) : cls.delete(c); return v; } },
      set className(v){ cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => cls.add(c)); }, get className(){ return [...cls].join(' '); },
      appendChild(c){ c.parentElement = el; el.children.push(c); return c; },
      remove(){ if (el.parentElement) el.parentElement.children = el.parentElement.children.filter(x => x !== el); el.parentElement = null; },
      addEventListener(){},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 580 }),
      querySelector: () => null,
    };
    return el;
  };
  const win = mk('div'); win.id = 'myHomeWin';
  class FakeImage { constructor(){ this.naturalWidth = 100; this.naturalHeight = 100; this.style = {}; imgs.push(this); } set src(v){ this._src = v; } get src(){ return this._src; } }
  const ctx = {
    console: { log(){}, warn(){} }, Math: Object.assign(Object.create(Math), { random: () => rnd.v }), JSON, String, Number, Array, Object, Set, Promise, Date, Error,
    document: { getElementById: (id) => byId[id] || null, createElement: mk, head: mk('head'), querySelector: () => null, querySelectorAll: () => [] },
    Image: FakeImage, localStorage: { getItem: () => null, setItem(){} },
    requestAnimationFrame: (fn) => { rafs.push(fn); return rafs.length; }, cancelAnimationFrame(){},
    setTimeout: () => 0, clearTimeout(){}, TwSafeHtml: SAFE, TwImgRetry: RETRY,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'mallang.js' });
  const m = ctx.TwMallang.createMallang({ toast(){}, getMyUserId: () => 'me', premiumOn: () => false, premiumBlocked: () => '', mallangStore: mkStore(), giftBox: mkBox(), mallangLayer: { on: () => true, set(){}, onChange: () => () => {} } });   // 🧸 보이기 설정(B-1130-2) — 숨기기는 sim-mallang-hide
  const guy = () => byId.mlLayer.children[0];
  const pos = () => { const g = guy(); const mm = /translate\(([-\d.e]+)px,([-\d.e]+)px\)/.exec(g.style.transform || ''); return { x: +mm[1], y: +mm[2], climb: /rotate/.test((g.firstChild.style || {}).transform || '') }; };
  return { m, rafs, pos, loadAll: () => imgs.splice(0).forEach(im => im.onload && im.onload()) };
}
const flush = () => new Promise(r => setImmediate(r));

/* 한 마리를 띄워 놓고 hz 로 ms 동안 돌린다. 프레임마다 (시각 → 자리)를 적는다.
   rnd(t) 로 그 시각의 Math.random 값을 정한다 · jitter 는 프레임 간격 흔들림 · gapAt 에서 gapMs 만큼 rAF 가 멈춘다 */
async function run(src, hz, ms, rnd, o){
  o = o || {};
  const r = { v: rnd(0) };
  const e = mkEnv(src, r);
  await e.m.onOpen('me', false); await flush(); e.loadAll();
  const period = 1000 / hz, out = [];
  let t = 1000, k = 0, gapDone = false;
  while (t - 1000 <= ms) {
    const fn = e.rafs.pop(); e.rafs.length = 0;
    if (!fn) break;
    r.v = rnd(t - 1000);
    fn(o.noTime ? undefined : t);
    out.push(Object.assign({ t: t - 1000 }, e.pos()));
    k++;
    t += period + (o.jitter ? ((k % 2) ? o.jitter : -o.jitter) : 0);
    if (o.gapAt != null && !gapDone && t - 1000 >= o.gapAt) { t += o.gapMs; gapDone = true; }
  }
  return out;
}
const at = (tr, ms) => tr.filter(p => p.t <= ms).slice(-1)[0];
/* 처음으로 cond 가 참이 된 시각 · 그 뒤 거짓이 된 시각 */
const span = (tr, cond) => { const a = tr.find(cond); if (!a) return null; const b = tr.find(p => p.t > a.t && !cond(p)); return b ? b.t - a.t : null; };

/* 판정 — mutation test 가 같은 판정을 다시 굴린다. 실패한 줄 이름을 돌려준다. */
const NAMES = ['걷기 — 60 · 144 · 30Hz 로 같은 시간 돌리면 같은 자리', '걷기 — 144Hz 가 60Hz 보다 빨리 가지 않는다(10초 동안 지나간 거리)', '벽 오르기 — 매달린 시간 · 오른 높이가 같다',
  '쉬기 — 멈춰 있는 시간이 같다', '60Hz — 예전(rAF 한 번 = 한 칸)과 프레임마다 같은 자리', '60Hz — rAF 간격이 흔들려도 예전과 같은 자리', '5초 멈췄다 돌아온 rAF 는 따라잡지 않는다(한 칸만)',
  '처음 프레임 · 시각 없는 부름도 한 칸'];
async function judge(src){
  const bad = [];
  const t = (ok, name) => { if (!ok) bad.push(name); };
  try {
    // 걷기 — rnd 0.9: 쉬지 않고(0.9 ≥ REST_CHANCE) 오른쪽으로 걷다 벽에서 돌아선다(0.9 ≥ 오르기 확률)
    const walk = {};
    for (const hz of [60, 144, 30]) walk[hz] = await run(src, hz, 10000, () => 0.9);
    let same = true;
    for (let s = 1000; s <= 10000; s += 1000) for (const hz of [144, 30]) if (Math.abs(at(walk[hz], s).x - at(walk[60], s).x) > 1.5 || Math.abs(at(walk[hz], s).y - at(walk[60], s).y) > 1.5) same = false;
    t(same, NAMES[0]);
    const dist = (tr) => tr.reduce((a, p, i) => a + (i ? Math.abs(p.x - tr[i - 1].x) : 0), 0);
    t(dist(walk[144]) <= dist(walk[60]) + 1.5 && dist(walk[60]) > 100, NAMES[1]);

    // 벽 오르기 — rnd 0.1: 왼쪽으로 걷다 왼쪽 벽에서 오른다(0.1 < 0.35) · 261칸(약 4.35초) 매달린다
    const climb = {};
    for (const hz of [60, 144, 30]) climb[hz] = await run(src, hz, 9000, () => 0.1);
    const cl = (tr) => ({ ms: span(tr, p => p.climb), up: (() => { const c = tr.filter(p => p.climb); return c.length ? c[0].y - c[c.length - 1].y : 0; })() });
    const c60 = cl(climb[60]);
    t(c60.ms > 4000 && [144, 30].every(hz => { const c = cl(climb[hz]); return c.ms != null && Math.abs(c.ms - c60.ms) <= 40 && Math.abs(c.up - c60.up) <= 2; }), NAMES[2]);

    // 쉬기 — 2초에 쉬기 시작(rnd 0.001 → 60칸) 그 뒤는 0.9 로 걷는다 · 멈춘 시간이 약 1초로 같다
    const restR = (ms) => (ms >= 2000 && ms < 2040) ? 0.001 : 0.9;
    const still = (tr) => { let best = 0, run0 = null; for (let i = 1; i < tr.length; i++) { if (tr[i].t < 1500) continue; if (tr[i].x === tr[i - 1].x && tr[i].y === tr[i - 1].y) { if (run0 == null) run0 = tr[i - 1].t; best = Math.max(best, tr[i].t - run0); } else run0 = null; } return best; };
    const rest = {};
    for (const hz of [60, 144, 30]) rest[hz] = still(await run(src, hz, 5000, restR));
    t(rest[60] >= 900 && rest[60] <= 1100 && Math.abs(rest[144] - rest[60]) <= 40 && Math.abs(rest[30] - rest[60]) <= 40, NAMES[3]);

    // 60Hz — 예전 모양(시계 없이 rAF 한 번에 한 칸)과 프레임마다 같다
    const OLD = src.replace('const n = stepsFor(now);', 'const n = 1;');
    const mixR = (ms) => [0.9, 0.1, 0.001, 0.6, 0.3][Math.floor(ms / 997) % 5];
    const a = await run(src, 60, 8000, mixR), b = await run(OLD, 60, 8000, mixR);
    t(OLD !== src && a.length === b.length && a.every((p, i) => p.x === b[i].x && p.y === b[i].y && p.climb === b[i].climb), NAMES[4]);
    const aj = await run(src, 60, 8000, mixR, { jitter: 1.5 });
    t(aj.length === b.length && aj.every((p, i) => p.x === b[i].x && p.y === b[i].y), NAMES[5]);

    // 오래 멈춤 — 3초에 5초 동안 rAF 가 안 온다 · 돌아온 첫 프레임은 한 칸(0.5px)만 간다
    const g = await run(src, 60, 10000, () => 0.9, { gapAt: 3000, gapMs: 5000 });
    const gi = g.findIndex(p => p.t >= 8000);
    t(gi > 0 && Math.abs(g[gi].x - g[gi - 1].x) <= 0.5 + 1e-9, NAMES[6]);

    // 시각이 없거나(옛 부름) 처음이면 한 칸 — 멈춰 서지 않는다
    const nt = await run(src, 60, 3000, () => 0.9, { noTime: true });
    t(nt.length > 10 && nt[nt.length - 1].x !== nt[0].x && nt.every((p, i) => !i || Math.abs(p.x - nt[i - 1].x) <= 0.5 + 1e-9 || p.y !== nt[i - 1].y), NAMES[7]);
  } catch (err) { bad.push('던짐 — ' + (err && err.stack)); }
  return bad;
}

(async () => {
say('── 1. mallang.js 실제로 돌리기 (가짜 DOM · 60 · 144 · 30Hz)');
const bad = await judge(MOD);
NAMES.forEach(n => chk(!bad.includes(n), n));
chk(!bad.some(n => /^던짐/.test(n)), '던지지 않는다' + (bad.find(n => /^던짐/.test(n)) ? ' — ' + bad.find(n => /^던짐/.test(n)) : ''));

say('── 2. mutation test — 시계 줄을 망가뜨리면 1절이 빨강인가');
const BREAKS = [
  ['rAF 한 번 = 한 칸(예전 버그)', 'const n = stepsFor(now);', 'const n = 1;'],
  ['오래 멈춰도 몰아서 따라잡음', 'dt > PAUSE_MS){', 'dt > 60000){'],
  ['흔들림 여유 없음(60Hz 에서 0칸 · 2칸)', 'while(_clockAcc >= STEP_MS - STEP_SLACK_MS)', 'while(_clockAcc >= STEP_MS)'],
  ['칸 길이를 144Hz 로', 'const STEP_MS = 1000 / 60;', 'const STEP_MS = 1000 / 144;'],
  ['처음 프레임은 0칸', 'const dt = (_clockT == null) ? Infinity : now - _clockT;', 'const dt = (_clockT == null) ? 0 : now - _clockT;'],
];
for (const [name, a, b] of BREAKS) {
  if (!MOD.includes(a)) { chk(false, 'mutation test «' + name + '» — 바꿀 글을 못 찾음(mallang.js 가 바뀌었으면 이 표도)'); continue; }
  chk((await judge(MOD.replace(a, b))).length > 0, 'mutation test «' + name + '» → 빨강');
}

say('');
say(fail ? ('✗ ' + fail + '건 어긋남 · 통과 ' + pass) : ('✅ 전부 통과 ' + pass + ' — 말랑이는 모니터와 상관없이 같은 빠르기로 움직인다'));
process.exit(fail ? 1 : 0);
})();
