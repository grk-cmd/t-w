/* ═══ 💾 sim-slot-save.js — 💾 슬롯 저장 · 복원(localStorage) 모듈 구조 (2026-10-14 신설 · 앱 FSD 43번) ═══════════════
   app.js 의 슬롯 저장 구역 본문 을 parts/character/slot-save.js 로 옮겼다(글자 그대로 · 바뀐 줄 4 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(슬롯 저장 검사들).
   여기서는 모듈 모양을 본다(app.js 연결 · html 순서 글자 찾기는 #1221 에서 걷었다).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(LS_KEY · _relinkSeatsToSlots · loadSlots · saveSlots · slotToObj · 알림 on* · slotsReplaced)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · slot-save.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = read('app.js'), HTML = read('desk-companion-prototype.html');
if(!SRC || !HTML){ say('  ? 원본 못 찾음 — app.js · desk-companion-prototype.html'); process.exit(2); }
const MOD = ["slot-save.js","parts/character/slot-save.js","app/parts/character/slot-save.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — slot-save.js'); process.exit(2); }

const FN_DEPS = ["_isBlankDraw","charDef","loadImg","newCanvas","toast","withHeldAssets"];
const VAL_DEPS = ["CHAR_SLOT_MAX","_blinkEverDrawn","_faceEverDrawn","seats","slots"];
const GET_DEPS = ["_blankFaceConfirmed"];
const SET_DEPS = ["_blankFaceConfirmed"];
const EXPORTS = ["_relinkSeatsToSlots","applySlotObjs","lastOut","pullForward","onLoaded","onSaved","onSeatRelinked","onSlotsReplaced","saveSlots","slotToObj","slotsReplaced"];

/* 아무 이름 · 아무 부름이나 받아 주는 가짜 — 만들 때 하는 일(버튼 연결 · 저장값 읽기)이 던지지 않는지만 본다.
   then 도 받는다 — 만들 때 부르는 서버 요청(.then 잇기)이 던지지 않게(풀리지는 않는다) */
function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? (() => P) : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true });
  return P;
}
function build(src){
  const any = anything();
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  SET_DEPS.forEach(n => { deps['set' + n.replace(/^_+/, '').replace(/^./, c => c.toUpperCase())] = () => {}; });
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module',
    src + '\nreturn window.TwSlotSave;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  return api.createSlotSave(deps);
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

const rows = judgeAll(MOD, SRC, HTML);
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); chk(ok, msg); });
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwSlotSave = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createSlotSave(deps){', 'function createSlotSave(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm, fa, fh] of breaks){
  const m2 = fm ? fm(MOD) : MOD, a2 = fa ? fa(SRC) : SRC, h2 = fh ? fh(HTML) : HTML;
  const changed = m2 !== MOD || a2 !== SRC || h2 !== HTML;
  let rows2; try{ rows2 = judgeAll(m2, a2, h2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}

/* ── 4. 동작 — 서버에서 받아 앉히기 · 저장 모양 · 빈 그림 방어 · 당기기 ── */
say('── 4. 동작 — 실제로 돌린다');
const vm = require('vm');
function mkWorld(srcMod){
  const w = { slots: [null, null, null, null, null], fe: [false, false, false, false, false], be: [false, false, false, false, false], toasts: [], saved: [], loaded: 0, replaced: 0, confirmed: false, relinked: [], seats: [] };
  const cv = () => { const c = { src: null, blank: true, getContext: () => ({ drawImage(img){ c.src = img.src; c.blank = false; } }), toDataURL: () => c.src || 'data:image/png;base64,BLANK' }; return c; };
  const deps = { CHAR_SLOT_MAX: 5, _blankFaceConfirmed: () => w.confirmed, _blinkEverDrawn: w.be, _faceEverDrawn: w.fe, _isBlankDraw: (c) => !c || c.blank,
    charDef: (skin, f, b, top, bot) => ({ skin, face: f, blink: b, top, bot }), loadImg: async (u) => { if(u === 'data:bad') throw new Error('깨짐'); return { src: u }; }, newCanvas: cv,
    seats: w.seats, slots: w.slots, toast: (m) => w.toasts.push(m), setBlankFaceConfirmed: (v) => { w.confirmed = v; },
    withHeldAssets: (o, d) => (d && d.heldDesk && !o.deskCatalogId ? Object.assign({}, o, { deskCatalogId: d.heldDesk }) : o) };
  const ctx = { window: {}, console: { warn(){}, log(){} }, JSON, Object, Array, Promise, Error, Set };
  vm.createContext(ctx); vm.runInContext(srcMod, ctx);
  w.M = ctx.window.TwSlotSave.createSlotSave(deps);
  w.M.onSaved((out, changed) => w.saved.push({ out, changed }));
  w.M.onLoaded(() => { w.loaded++; });
  w.M.onSlotsReplaced(() => { w.replaced++; });
  w.M.onSeatRelinked((o, c) => w.relinked.push([o, c]));
  return w;
}
const FACE = (t) => 'data:image/png;base64,' + t;
const OBJ = (skin, f, b) => ({ skin, top: 1, bot: 2, face: FACE(f), blink: FACE(b) });
async function behave(srcMod){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let w = mkWorld(srcMod);
  t(JSON.stringify(w.M.lastOut()) === '[null,null,null,null,null]', '처음에는 직전 저장 모양이 비어 있다(이 PC 에서 읽어 오지 않는다)');
  await w.M.applySlotObjs([OBJ(1, 'F0', 'B0'), null, OBJ(3, 'F2', 'B2'), null, null]);
  t(w.slots[0].skin === 1 && w.slots[0].face.src === FACE('F0') && w.slots[1] === null && w.slots[2].skin === 3 && w.loaded === 1, '받아 앉히기 — 칸마다 캐릭터를 만든다(그림은 각각 복원) · 끝나면 onLoaded');
  t(w.fe[0] === true && w.fe[1] === false && w.be[2] === true, '  빈 그림 방어의 기억을 심는다(그림이 있었다)');
  t(w.M.lastOut()[0].skin === 1 && w.M.lastOut()[2].skin === 3 && w.M.lastOut()[1] === null, '  받은 모습이 «직전 저장» — 되받아 저장해도 달라짐이 아니다');
  w.M.saveSlots(); w.M.saveSlots();
  t(w.saved.length === 2 && w.saved[1].changed === false, '저장했는데 내용이 같으면 changed=false(서버에 쓰지 않는다)');
  w.slots[0].top = 9; w.M.saveSlots();
  t(w.saved[2].changed === true && w.saved[2].out[0].top === 9 && w.M.lastOut()[0].top === 9, '  고치면 changed=true · 직전 저장 모양이 새로 바뀐다');
  /* 라이선스 없는 PC 가 화면에서만 접은 책상 — 저장 모양은 withHeldAssets 가 되돌린 것(접기가 공용 캐릭터를 덮지 않게) */
  w.slots[0].deskCatalogId = null; w.slots[0].heldDesk = 'desk_gaming'; w.M.saveSlots();
  t(w.saved[3].out[0].deskCatalogId === 'desk_gaming', '★ 저장은 withHeldAssets 를 거친다 — 화면에서 접은 책상이 저장 모양에선 그대로');
  delete w.slots[0].heldDesk; w.slots[0].deskCatalogId = 'desk_gaming'; w.M.saveSlots();
  t(w.saved[4].changed === false, '  접기 전과 저장 모양이 같아 «달라짐» 이 아니다(서버에 쓰지 않는다)');
  w.saved.splice(3, 2);
  /* 빈 그림 방어 */
  w.slots[0].face.src = null; w.slots[0].face.blank = true;
  w.M.saveSlots();
  t(w.saved[3].out[0].face === FACE('F0') && w.toasts.some(x => /저장을 막았어요/.test(x)), '실행 중에 얼굴 캔버스가 비면 그 필드만 직전 저장 값으로 되돌리고 알린다(서버에 빈 그림이 굳지 않는다)');
  w.confirmed = true; w.M.saveSlots();
  t(w.saved[4].out[0].face === FACE('BLANK') || w.saved[4].out[0].face === 'data:image/png;base64,BLANK', '  사용자가 «비운 채 저장» 을 확인한 한 번은 통과한다');
  w.M.saveSlots();
  t(w.confirmed === false, '  그 허가는 한 번만 쓰인다(바로 소비)');
  /* 이미지 복원 실패 칸 */
  w = mkWorld(srcMod);
  const brokenObj = { skin: 4, top: 1, bot: 2, face: 'data:bad', blink: FACE('B') };
  await w.M.applySlotObjs([brokenObj, null, null, null, null]);
  t(w.slots[0] && w.slots[0]._imgBroken && w.slots[0]._imgBroken.join() === '얼굴' && w.toasts.some(x => /못 불러온 캐릭터/.test(x)), '그림 복원에 실패한 칸 — 칸은 살리고 _imgBroken 표식 · 알림');
  w.M.saveSlots();
  t(w.saved[0].out[0] === brokenObj, '  그 칸은 저장에서 제외하고 받은 모습을 그대로(같은 객체로) 둔다 — 빈 그림으로 다시 만들어 덮지 않는다');
  /* 일부 칸만 */
  w = mkWorld(srcMod);
  await w.M.applySlotObjs([OBJ(1, 'F0', 'B0'), OBJ(2, 'F1', 'B1'), null, null, null]);
  const keep = w.slots[0];
  await w.M.applySlotObjs([OBJ(7, 'X', 'Y'), OBJ(8, 'F9', 'B9'), OBJ(5, 'F2', 'B2'), null, null], new Set([2]));
  t(w.slots[0] === keep && w.slots[1].skin === 2 && w.slots[2].skin === 5 && w.M.lastOut()[0].skin === 1 && w.M.lastOut()[2].skin === 5, '칸을 골라 앉히면 나머지 칸의 캐릭터 객체는 그대로(좌석이 붙들고 있다) · 직전 저장 모양도 그 칸만');
  await w.M.applySlotObjs([null, null, null, null, null], new Set([1]));
  t(w.slots[1] === null && w.M.lastOut()[1] === null && w.slots[0] === keep, '  빈 칸으로 받으면 그 칸만 비운다');
  /* 당기기 */
  w = mkWorld(srcMod);
  await w.M.applySlotObjs([OBJ(1, 'F0', 'B0'), OBJ(2, 'F1', 'B1'), OBJ(3, 'F2', 'B2'), null, null]);
  w.M.saveSlots();   // 받은 모양을 저장 모양으로 한 번 굳힌다(실제로는 받은 모양이 이미 저장 모양이다)
  w.M.pullForward(0);
  t(w.slots[0].skin === 2 && w.slots[1].skin === 3 && w.slots[2] === null && w.M.lastOut()[0].skin === 2 && w.M.lastOut()[2] === null && w.fe[1] === true && w.fe[2] === false,
      '당기기 — 칸 · 직전 저장 모양 · 그림 기억을 같이 앞으로(뒤 칸은 비운다)');
  w.M.saveSlots();
  t(w.saved[1].changed === false, '  당긴 뒤 저장은 달라짐이 아니다(서버가 같은 규칙으로 당겼다)');
  /* 화면 캐릭터와 직전 저장 모양은 객체를 나눠 갖지 않는다 */
  w = mkWorld(srcMod);
  const NEST = () => ({ equippedParts: { hat: [{ id: 'a', xf: { scale: 1 } }, { id: 'b' }, { id: 'c' }] }, partXfMemory: { 'hat:z': { scale: 2 } }, deskItems: { cup: true } });
  const got = Object.assign(OBJ(1, 'F0', 'B0'), NEST()), kept = () => { const l = w.M.lastOut()[0]; return JSON.stringify({ equippedParts: l.equippedParts, partXfMemory: l.partXfMemory, deskItems: l.deskItems }); };
  await w.M.applySlotObjs([got, null, null, null, null]);
  const EDITS = [['목록에서 뺌', d => d.equippedParts.hat.splice(2, 1)], ['자리를 고침', d => { d.equippedParts.hat[0].xf.scale = 9; }], ['자리 기억을 더함', d => { d.partXfMemory['hat:c'] = {}; }],
    ['책상 아이템을 뺌', d => { delete d.deskItems.cup; }], ['카테고리를 비움', d => { delete d.equippedParts.hat; }]];
  t(w.slots[0].equippedParts !== got.equippedParts && kept() === JSON.stringify(NEST()), '받아 앉힌 화면 캐릭터는 받은 객체의 사본이다');
  w.slots[0].face.src = FACE('F0'); w.M.saveSlots(); w.saved.length = 0;
  EDITS.forEach(([name, edit], i) => {
    const before = kept(); edit(w.slots[0]);
    const still = kept() === before; w.M.saveSlots();
    t(still && w.saved[i].changed === true && kept() !== before, '★ ' + name + ' — 화면만 바뀌고, 다음 저장이 «달라짐» 으로 알린다');
  });
  w.M.saveSlots(); t(w.saved[EDITS.length].changed === false, '  고친 것이 없으면 여전히 changed=false');
  w = mkWorld(srcMod); await w.M.applySlotObjs([Object.assign(OBJ(1, 'F0', 'B0'), NEST()), null, null, null, null]);
  w.slots[0].equippedParts.hat.pop();
  t(w.M.lastOut()[0].equippedParts.hat.length === 3, '★ 받아 앉힌 직후에 고쳐도 직전 저장 모양은 받은 그대로');
  w = mkWorld(srcMod); await w.M.applySlotObjs([OBJ(1, 'F0', 'B0'), OBJ(2, 'F1', 'B1'), OBJ(3, 'F2', 'B2'), null, null]); w.M.saveSlots(); w.M.pullForward(0);
  /* 동물 귀 «움직임 멈추기» — 켠 동물만 저장 모양에 남고, 안 켠 캐릭터의 저장 모양에는 이름도 안 생긴다 */
  const earOf = async (extra) => { const e = mkWorld(srcMod); await e.M.applySlotObjs([Object.assign(OBJ(1, 'F0', 'B0'), extra), null, null, null, null]); return [e.slots[0], e.M.slotToObj(e.slots[0])]; };
  const [earOnD, earOnO] = await earOf({ animal: true, animalEarStill: true });
  t(earOnD.animalEarStill === true && earOnO.animalEarStill === true, '★ 귀 «움직임 멈추기» — 받아 앉히고 다시 저장해도 남는다');
  const offs = [await earOf({ animal: true }), await earOf({ animal: true, animalEarStill: false }), await earOf({ animal: true, animalEarStill: 'x' }), await earOf({ animalEarStill: true })];
  t(offs.every(([d, o]) => !('animalEarStill' in d) && !('animalEarStill' in o)), '  안 켠 동물 · 참이 아닌 값 · 사람은 값을 싣지 않는다');
  /* 알림 */
  w.M.slotsReplaced();
  t(w.replaced === 1, 'slotsReplaced — 거는 쪽(캐릭터 탭 다시 그리기)에 알린다');
  return r;
}
(async () => {
  (await behave(MOD)).forEach(([ok, msg]) => chk(ok, msg));
  say('── 5. mutation test (동작)');
  const bb = [
    ['고른 칸만 앉히기를 뺌', "if(which && !which.has(i)) continue;", ''],
    ['직전 저장 모양을 안 갈아 끼움', "if(_str !== null) _lastOut = _detach(out);", ''],
    ['저장할 때 객체를 나눠 가짐', '_lastOut = _detach(out);', '_lastOut = out;'],
    ['받아 앉힐 때 객체를 나눠 가짐', '_detach(arr[i])', 'arr[i]'],
    ['배열은 나눠 가짐', 'return v.map(_detach);', 'return v;'],
    ['빈 그림 방어를 뺌', "if(p && typeof p[key]==='string'){ o[key]=p[key]; _rescued.push((i+1)+'번 '+what); }", ''],
    ['_imgBroken 제외를 뺌', "if(d && d._imgBroken && prev && prev[i] !== undefined){", "if(false){"],
    ['귀 «움직임 멈추기» 를 저장에서 빠뜨림', "...(d.animalEarStill===true?{animalEarStill:true}:{}),", ''],
    ['귀 «움직임 멈추기» 를 되살리지 않음', "if(o.animalEarStill===true) _d.animalEarStill=true;", ''],
    ['당길 때 직전 저장 모양을 안 당김', "slots[k]=slots[k+1]; _lastOut[k]=_lastOut[k+1];", "slots[k]=slots[k+1];"],
    ['저장이 접은 모양을 그대로 씀(라이선스 없는 PC 가 공용 캐릭터를 덮음)', "    try{ o = withHeldAssets(slotToObj(d), d); }", "    try{ o = slotToObj(d); }"],
  ];
  for(const [name, a, b] of bb){
    const m2 = MOD.replace(a, b);
    let rows2 = []; if(m2 !== MOD){ try{ rows2 = await behave(m2); }catch(_){ rows2 = [[false, '던짐']]; } }
    chk(m2 !== MOD && rows2.some(([ok]) => !ok), name + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
  }
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
