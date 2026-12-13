/* ═══ 🧬 sim-closet-snapshot.js — 옷장 표시 전용 스냅샷(character/closet-snapshot.js) ═══════════════
   가짜 계정 칸(계정 코드마다 따로) · 가짜 그림 받기 · 가짜 옷장 상태 위에서 모듈을 굴린다. 옷장과 같이 굴리는 «서버에 안 쓴다» 는 sim-closet.js 8-2절.
   ・1절: 순수 pack · unpack — 왕복 · def 없는 칸은 비움 · 깨진 글 · 모양 틀림 · 칸 수 틀림은 던짐 · 빈 글은 null
   ・2절: 만들 때 읽기 · 쓰기 0 · 받는 deps 이름이 정한 것뿐(slots · 저장 · 서버 경로를 받지 않는다)
   ・3절: show · paint · sync — 지금 칸을 받아 그림 · 서버 캐릭터 칸은 안 건드림 · failed 면 내림 · ready 일 때만 적음 · 없음 · 그 칸 비었음 · 깨짐(경고 · 진단 한 번) · 그림 못 받음 · 세션이 끝난 뒤 늦은 답 · 받는 사이 옷장이 옴 · 칸이 바뀜
   ・4절: displayAt — idle · loading 만 · ready · failed 를 보면 이번 세션엔 다시 안 보임 · 다른 칸 null · reset 뒤 null · 다른 계정 칸
   ・5절: remember — 같은 글은 다시 안 씀 · 못 쓰면 옛 스냅샷을 지우고 한 번 알림
   ・6절: mutation test
   [실행] node checks/run.js sim-closet-snapshot */
'use strict';
const path = require('path');
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const FILE = [__dirname, process.cwd()].flatMap(d => ['closet-snapshot.js', 'parts/character/closet-snapshot.js', 'app/parts/character/closet-snapshot.js', 'apps/desktop/app/parts/character/closet-snapshot.js']
  .map(p => path.join(d, p))).find(p => fs.existsSync(p));
if(!FILE){ say('  ? 원본 못 찾음 — closet-snapshot.js'); process.exit(2); }
const SRC = fs.readFileSync(FILE, 'utf8');
const flush = () => new Promise(r => setImmediate(r));

function load(src, warns, doc){
  const c = { window: {}, document: doc, JSON, Object, Array, Number, String, Error, Promise, Set, console: { warn: (...a) => warns.push(a.map(String).join(' ')), log(){} } };
  vm.createContext(c); vm.runInContext(src, c);
  return c.window.TwClosetSnapshot;
}
const DEFS = { a: { skin: 'a', faceUrl: 'f-a' }, b: { skin: 'b', faceUrl: 'f-b' } };
/* 가짜 한 벌 — store.code 를 바꾸면 다른 계정 칸 */
function rig(src, o){
  o = o || {};
  const env = { warns: [], notes: [], renders: 0, drawn: [], els: {}, filled: new Set(), srv: null, decodes: [], state: o.state || 'loading', cur: o.cur || 0, cells: o.cells || new Map(), writeFail: false, reads: 0, writes: 0, removes: 0, decodeHold: null, decodeFail: false };
  const S = load(src, env.warns, { getElementById: (id) => (env.els[id] = env.els[id] || { style: {} }) });
  env.S = S;
  env.store = { code: o.code || 'u1',
    get: (k) => { env.reads++; return env.cells.has(env.store.code + k) ? env.cells.get(env.store.code + k) : null; },
    setQuiet: (k, v) => { env.writes++; if(env.writeFail) return false; env.cells.set(env.store.code + k, String(v)); return true; },
    remove: (k) => { env.removes++; env.cells.delete(env.store.code + k); return true; } };
  env.seen = new Set();
  const raw = { accountStore: env.store, decode: async (def) => { env.decodes.push(def.skin); if(env.decodeHold) await env.decodeHold; if(env.decodeFail) throw new Error('그림 못 받음'); return Object.assign({ decoded: true }, def); },
    closetState: () => env.state, serverSlots: () => (env.state === 'ready' ? env.srv : null), curSlot: () => env.cur, slotFilled: (i) => env.filled.has(i),
    launcherPrevMod: () => ({ setLauncherChar: (d) => { env.drawn.push(d); env.renders++; } }), CHAR_SLOT_MAX: 5, note: (l) => env.notes.push(l) };
  const deps = new Proxy(raw, { get: (t, k) => { env.seen.add(k); return t[k]; } });
  env.mod = S.createClosetSnapshot(deps);
  env.seed = (ids, defs) => env.cells.set(env.store.code + S.KEY, S.pack(ids || ['a', 'b', null, null, null], defs || DEFS, 5));
  return env;
}

async function judge(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  /* 1 */
  const S = load(src, []);
  const txt = S.pack(['a', 'b', 'gone', null, null], DEFS, 5);
  const back = S.unpack(txt, 5);
  t(S.KEY === 'tw.closetSnap' && back && JSON.stringify(back.slots) === JSON.stringify(['a', 'b', null, null, null]) && back.defs.a.faceUrl === 'f-a' && !back.defs.gone, 'pack · unpack 왕복 — def 가 없는 칸(gone)은 비운다 · 키는 tw.closetSnap');
  t(S.unpack(null, 5) === null && S.unpack('', 5) === null, '  빈 글 · 없음은 null(스냅샷 없음)');
  const throws = (s) => { try{ S.unpack(s, 5); return false; }catch(_){ return true; } };
  t(throws('{bad') && throws('null') && throws(JSON.stringify({ v: 2, slots: [null, null, null, null, null], defs: {} })) && throws(JSON.stringify({ v: 1, slots: [null], defs: {} }))
    && throws(JSON.stringify({ v: 1, slots: ['a', null, null, null, null], defs: {} })) && throws(JSON.stringify({ v: 1, slots: [1, null, null, null, null], defs: { 1: {} } })),
    '  깨진 글 · 판 틀림 · 칸 수 틀림 · def 없는 칸 · 글자가 아닌 id 는 던진다(모름을 «빈 옷장» 으로 바꾸지 않는다)');
  /* 2 */
  let e = rig(src);
  t(e.reads === 0 && e.writes === 0 && e.renders === 0 && e.decodes.length === 0, '만들 때 계정 칸 읽기 · 쓰기 · 그리기 · 그림 받기 0');
  const allowed = ['accountStore', 'decode', 'closetState', 'serverSlots', 'curSlot', 'slotFilled', 'launcherPrevMod', 'CHAR_SLOT_MAX', 'note'];
  t([...e.seen].every(k => allowed.includes(k)), '★ 받는 deps 는 ' + allowed.join(' · ') + ' 뿐 — slots 배열 · 저장 · 서버 쓰기를 받지 않는다(스냅샷이 저장 · 서버로 갈 길이 없다) — 받은 것: ' + [...e.seen].join(','));
  /* 3 */
  e = rig(src); e.seed();
  let v = await e.mod.show();
  t(v === 'shown' && e.decodes.join() === 'a' && e.renders === 1 && e.mod.displayAt(0) && e.mod.displayAt(0).decoded && e.mod.displayAt(0).skin === 'a', 'show — 지금 칸(0) 하나만 그림을 받아 미리보기에 그린다(setLauncherChar 한 번)');
  t(e.els.lcEmpty.style.display === 'none' && e.els.lcPreview.style.display === 'block', '  «불러오는 중» 칸을 가리고 미리보기를 보인다');
  e.drawn.length = 0; e.mod.paint();
  t(e.drawn.length === 1 && e.drawn[0].skin === 'a', 'paint — 런처를 다시 그린 뒤에도 그 칸이 비어 있으면 다시 그린다(renderLauncher 뒤)');
  e.filled.add(0); e.drawn.length = 0; e.mod.paint();
  t(e.drawn.length === 0, '  ★ 서버 캐릭터가 앉은 칸이면 손대지 않는다(서버가 이긴다)');
  e.filled.delete(0); e.cur = 1; e.mod.paint(); e.cur = 0;
  t(e.drawn.length === 0, '  다른 칸을 보고 있으면 그리지 않는다');
  e.state = 'failed'; e.drawn.length = 0; e.mod.sync();
  t(e.drawn.length === 1 && e.drawn[0] === null && e.els.lcEmpty.style.display === 'flex' && e.els.lcPreview.style.display === 'none' && e.writes === 0,
    "★ sync — 옷장이 'failed' 가 되면 스냅샷을 내리고 빈 칸(«못 불러왔어요 · 다시 시도»)을 보인다 · 적지 않는다");
  e = rig(src); e.seed(); await e.mod.show(); e.filled.add(0); e.state = 'ready'; e.srv = { ids: ['a', null, null, null, null], defs: { a: DEFS.a } }; e.drawn.length = 0; e.mod.sync();
  t(e.drawn.length === 0 && e.writes === 1 && e.mod.displayAt(0) === null, "  'ready' 면 서버 캐릭터가 앉은 칸은 건드리지 않고(런처가 이미 그림) 서버와 맞춘 칸을 적는다");
  e = rig(src); e.srv = { ids: ['a', null, null, null, null], defs: { a: DEFS.a } }; e.mod.sync(); e.state = 'failed'; e.mod.sync(); e.state = 'idle'; e.mod.sync();
  t(e.writes === 0, "  'ready' 가 아니면(loading · failed · idle — serverSlots null) 적지 않는다");
  e = rig(src, { cur: 1 }); e.seed();
  v = await e.mod.show();
  t(v === 'shown' && e.decodes.join() === 'b' && e.mod.displayAt(1).skin === 'b' && e.mod.displayAt(0) === null, '  지금 칸이 1 이면 1 만 받는다 · 다른 칸은 null');
  e = rig(src);
  v = await e.mod.show();
  t(v === 'none' && e.renders === 0 && e.warns.length === 0 && e.notes.length === 0, '  스냅샷이 없으면 오늘과 같다(none · 그리기 0 · 경고 0)');
  e = rig(src, { cur: 3 }); e.seed();
  t(await e.mod.show() === 'none' && e.decodes.length === 0, '  지금 칸이 스냅샷에서 비었으면 none · 그림 받기 0');
  e = rig(src); e.cells.set('u1' + S.KEY, '{bad');
  v = await e.mod.show(); const v2 = await e.mod.show();
  t(v === 'corrupt' && v2 === 'corrupt' && e.warns.length === 1 && e.notes.length === 1 && /깨졌/.test(e.notes[0]) && e.renders === 0 && e.mod.displayAt(0) === null,
    '★ 깨진 스냅샷은 쓰지 않고 경고 · 진단 한 줄을 한 번만 — ' + e.notes.join(' | '));
  e = rig(src); e.seed(); e.decodeFail = true;
  v = await e.mod.show();
  t(v === 'failed' && e.renders === 0 && e.mod.displayAt(0) === null && e.notes.length === 1 && /그림/.test(e.notes[0]), '  그림을 못 받으면 그리지 않고 진단 한 줄(오늘처럼 «불러오는 중»)');
  e = rig(src); e.seed(); let rel; e.decodeHold = new Promise(x => { rel = x; });
  let p = e.mod.show(); await flush(); e.mod.reset(); rel(); v = await p;
  t(v === 'late' && e.renders === 0 && e.mod.displayAt(0) === null, '★ 그림을 받는 사이 세션이 끝나면(reset) 늦은 답을 버린다 — 다음 계정 화면에 안 그린다');
  e = rig(src); e.seed(); e.decodeHold = new Promise(x => { rel = x; });
  p = e.mod.show(); await flush(); e.state = 'ready'; rel(); v = await p;
  t(v === 'late' && e.renders === 0 && e.mod.displayAt(0) === null, '  받는 사이 옷장이 오면(ready) 그리지 않는다(서버가 이긴다)');
  e = rig(src); e.seed(); e.decodeHold = new Promise(x => { rel = x; });
  p = e.mod.show(); await flush(); e.cur = 1; rel(); v = await p;
  t(v === 'late' && e.renders === 0, '  받는 사이 사용자가 칸을 넘기면 그리지 않는다');
  /* 4 */
  e = rig(src, { state: 'idle' }); e.seed(); await e.mod.show();
  const idleOk = !!e.mod.displayAt(0); e.state = 'loading'; const loadOk = !!e.mod.displayAt(0); e.state = 'ready'; const readyNull = e.mod.displayAt(0) === null; e.state = 'loading';
  t(idleOk && loadOk && readyNull && e.mod.displayAt(0) === null, "displayAt — idle · loading 에만 · 'ready' 를 한 번 보면 이번 세션엔 다시 안 보인다(다시 받는 중에도)");
  e = rig(src); e.seed(); await e.mod.show(); e.state = 'failed';
  const failNull = e.mod.displayAt(0) === null; e.state = 'loading';
  t(failNull && e.mod.displayAt(0) === null, "  'failed' 면 보이지 않는다 — «못 불러왔어요 · 다시 시도» 를 가리지 않는다 · [다시 시도] 중에도 «불러오는 중»");
  e = rig(src); e.seed(); await e.mod.show(); e.mod.reset();
  t(e.mod.displayAt(0) === null, '  세션이 끝나면(reset) 보이던 캐릭터를 버린다');
  e.store.code = 'u2';
  t(await e.mod.show() === 'none' && e.mod.displayAt(0) === null, '★ 다른 계정(u2) 칸에는 u1 의 스냅샷이 없다 — 앞 계정 캐릭터를 안 보인다');
  /* 5 */
  e = rig(src, { state: 'ready' });
  e.mod.remember(['a', null, null, null, null], DEFS); e.mod.remember(['a', null, null, null, null], DEFS);
  t(e.writes === 1 && S.unpack(e.cells.get('u1' + S.KEY), 5).slots[0] === 'a', 'remember — 계정 칸에 적고 같은 글이면 다시 쓰지 않는다');
  e.mod.remember(['b', 'a', null, null, null], DEFS);
  t(e.writes === 2 && S.unpack(e.cells.get('u1' + S.KEY), 5).slots[0] === 'b', '  바뀌면 다시 적는다');
  e.mod.reset(); e.mod.remember(['b', 'a', null, null, null], DEFS);
  t(e.writes === 3, '  reset 뒤엔 같은 글이어도 다시 적는다(다음 계정 칸)');
  e.writeFail = true; e.mod.remember(['a', 'b', null, null, null], DEFS); e.mod.remember(['b', null, null, null, null], DEFS);
  t(!e.cells.has('u1' + S.KEY) && e.removes === 2 && e.notes.filter(l => /적지 못/.test(l)).length === 1, '★ 계정 칸에 못 적으면 옛 스냅샷을 지운다(옛 옷장이 안 보이게) · 진단은 한 번');
  return r;
}

(async () => {
  say('── 1~5. closet-snapshot 을 실제로 돌려 본다');
  (await judge(SRC)).forEach(([ok, msg]) => chk(ok, msg));
  say('── 6. mutation test — 빨강이 나야 한다');
  const breaks = [
    ['옷장 상태를 안 봄(받은 뒤에도 스냅샷)', (m) => m.replace("  if(!shown || !live() || shown.i !== i) return null;", "  if(!shown || shown.i !== i) return null;")],
    ["'failed' 에도 보임", (m) => m.replace("const SHOW_STATES = Object.freeze(['idle', 'loading']);", "const SHOW_STATES = Object.freeze(['idle', 'loading', 'failed']);")],
    ['끝나도 그린 것을 안 버림', (m) => m.replace('  shown = null;\n  return false;', '  return false;')],
    ['늦은 답을 안 버림', (m) => m.replace("  if(g !== gen || !live() || curSlot() !== i) return 'late';", "  if(!live() || curSlot() !== i) return 'late';")],
    ['failed 에 안 내림', (m) => m.replace('  if(shown && !live()) unpaint();\n', '')],
    ['서버 캐릭터 칸에도 그림', (m) => m.replace('  const i = curSlot();\n  if(slotFilled(i)) return;', '  const i = curSlot();')],
    ['ready 가 아닐 때도 적음', (m) => m.replace('  if(s) remember(s.ids, s.defs);', '  remember((s || { ids: [] }).ids, (s || { defs: {} }).defs);')],
    ['reset 이 안 비움', (m) => m.replace('function reset(){ gen++; shown = null; lastText = null; }', 'function reset(){ gen++; lastText = null; }')],
    ['깨진 글을 조용히 넘김', (m) => m.replace("  catch(e){ warnOnce('read', '저장본이 깨졌어요', e); return 'corrupt'; }", "  catch(e){ return 'corrupt'; }")],
    ['모양을 안 봄', (m) => m.replace("    if(typeof id !== 'string' || !o.defs[id] || typeof o.defs[id] !== 'object') throw new Error('스냅샷 칸이 틀림');", '')],
    ['못 적어도 옛 스냅샷을 둠', (m) => m.replace('  accountStore.remove(KEY);   // 옛 옷장이 다음에 보이지 않게', '')],
    ['같은 글도 매번 씀', (m) => m.replace('  if(text === lastText) return;\n', '')],
    ['모든 칸 그림을 받음', (m) => m.replace("  const i = curSlot();\n  const id = snap.slots[i];", "  for(const x of snap.slots) if(x) decode(snap.defs[x]).catch(() => {});\n  const i = curSlot();\n  const id = snap.slots[i];")],
    ['slots 를 받음', (m) => m.replace('const note = deps.note;', 'const note = deps.note;\nconst slots = deps.slots;')],
  ];
  for(const [name, fm] of breaks){
    const m2 = fm(SRC);
    if(m2 === SRC){ chk(false, name + ' — 바꿀 글을 못 찾음'); continue; }
    let red = false;
    try{ red = (await judge(m2)).some(([ok]) => !ok); }catch(_){ red = true; }
    chk(red, name);
  }
  say('');
  say(fail ? ('✗ ' + fail + '건 어긋남 · 통과 ' + pass) : ('✅ 전부 통과 ' + pass));
  console.log(pass + ' · ' + fail);
  process.exit(fail ? 1 : 0);
})();
