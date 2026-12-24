/* ═══ 🎀 sim-part-cat-align.js — 카탈로그에서 카테고리가 바뀐 파츠를 def 에서 옮기기(premium-assets.js alignPartCats) ═══
   [왜] def 는 예전 카테고리 · 카탈로그는 새 카테고리면 장착은 «없다», 정리는 «있다» 로 갈려 화면에 안 나왔다. def 가 들어올 때 한 번 옮긴다.
   ・1절: 상태별 결과(혼자 · 다른 파츠를 고름 · 두 곳 · 옷 겹침 · 본이 다름 · 모름) · 2절: 어느 캐릭터를 맞추나 · 3절: 부르는 자리 · 4절: mutation test
   [실행] 러너 스테이징 또는 저장소 루트에서. */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for(const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, 'apps/desktop/app/parts/' + f, f.split('/').pop()]) if(fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const SS = read('character/slot-save.js'), CL = read('character/closet.js');
const PA = read('character/premium-assets.js'), APP = read('app.js'), CODE = read('character/char-code.js');
if(!PA || !APP || !CODE || !SS || !CL){ say('  ? 원본 못 찾음'); process.exit(2); }

const PARTS = () => [
  { id: 'mv', cat: 'hair' }, { id: 'wig', cat: 'hair' }, { id: 'pin', cat: 'hair', stackable: true }, { id: 'cap', cat: 'hat' },
  { id: 'mvPin', cat: 'hair', stackable: true, gacha: true },
  { id: 'shirt', cat: 'top' }, { id: 'pants', cat: 'bottom' }, { id: 'dress', cat: 'onepiece' }, { id: 'coat', cat: 'cape', hides: ['__none__'] }, { id: 'cloak', cat: 'cape' },
  { id: 'bag', cat: 'wing', defaultXf: { scale: 2, pos: [1, 1, 1] } }, { id: 'odd', cat: 'unknownCat' },
];
function make(src, o){
  o = o || {};
  const win = {}, warns = [], sent = [], saved = [];
  const deps = new Proxy({
    seats: o.seats || [], slots: () => o.slots || [], cBase: () => o.cBase || null, findMySeat: () => (o.seats || []).find(s => s.isMe) || null,
    Presence: () => ({ active: () => !!o.room, updateDef: (d) => sent.push(d) }), savedDesks: () => [], savedItems: () => [],
  }, { get: (t, k) => k in t ? t[k] : (() => { saved.push(k); }) });
  const c = { warn: (m) => warns.push(m), log(){} };
  new Function('window', 'module', 'console', src)(win, undefined, c);
  const m = win.TwPremiumAssets.createPremiumAssets(deps);
  if(!o.noCats){ m.setCustomPartCats([{ cat: 'hair', label: '머리', group: 'head' }]); m.rebuildPartCats(); }
  m.setSavedParts(o.parts || PARTS());
  return { m, warns, sent };
}
const xf = (n) => ({ scale: n, pos: [n, 0, 0], rot: [0, 0, 0], color: { a: '#123456' }, pic: 'https://x/pic.png' });
const E = (id, n) => ({ id, xf: xf(n || 1) });
const show = (def) => Object.keys(def.equippedParts).sort().map(c => c + '=' + [].concat(def.equippedParts[c]).map(e => e.id || e).join('+')).join(' ');
const align = (src, eq, o) => { const def = { equippedParts: eq }; const w = make(src, Object.assign({ slots: [def] }, o)); const n = w.m.alignPartCats(); return { def, n, w, s: show(def) }; };

function judge(src){
  const r = []; const t = (ok, msg) => r.push([!!ok, msg]);
  let a = align(src, { hat: E('mv', 3) });
  t(a.s === 'hair=mv' && a.def.equippedParts.hair.xf.scale === 3, '★ 그 파츠만 입었으면 새 카테고리로 — 맞춰 둔 자리 · 크기 그대로');
  t(a.n === 1 && a.w.warns.length === 1 && a.w.warns[0].includes('mv hat→hair'), '  옮긴 것을 한 줄로 남긴다');
  t(a.w.m.alignPartCats() === 0 && a.w.warns.length === 1, '  한 번 더 불러도 아무 일 없다');
  t(align(src, { hat: E('mv'), hair: E('wig') }).s === 'hair=wig', '★ 그 뒤 다른 머리를 골랐으면 지금 보이는 머리만 — 안 보이던 파츠는 뺀다');
  a = align(src, { hat: E('mv', 3), hair: E('mv', 5) });
  t(a.s === 'hair=mv' && a.def.equippedParts.hair.xf.scale === 5, '★ 두 곳에 저장됐으면 새 카테고리 것 하나만');
  t(align(src, { hat: [E('cap'), E('mv')] }).s === 'hair=mv hat=cap', '  같은 카테고리의 다른 파츠는 그대로');
  t(align(src, { hat: E('mv'), hair: E('pin') }).s === 'hair=pin+mv', '  겹쳐 입는 파츠만 있으면 같이 입는다');
  t(align(src, { hat: E('mvPin'), hair: E('wig') }).s === 'hair=wig+mvPin', '  옮길 것이 겹쳐 입는 파츠면 빼지 않는다');
  a = align(src, { hat: E('mvPin'), hair: E('mvPin') });
  t(a.s === 'hair=mvPin' && /뺌: mvPin hat→hair/.test(a.w.warns[0]), '  겹쳐 입는 파츠가 두 곳에 있어도 하나만 · 기록에는 «뺌» 으로');
  t(align(src, { hat: { 0: E('cap'), 1: E('mv') } }).s === 'hair=mv hat=cap', '  숫자 키 맵으로 저장된 목록도');
  t(align(src, { hat: E('dress'), top: E('shirt') }).s === 'top=shirt', '★ 부위가 겹치는 옷이 이미 보이면 옮기지 않고 뺀다(장착이 보이던 옷을 벗기지 않게)');
  t(align(src, { hat: E('dress'), cape: E('coat') }).s === 'cape=coat onepiece=dress', '  안 겹치는 겉옷은 같이');
  t(align(src, { hat: E('dress'), cape: E('cloak') }).s === 'cape=cloak onepiece=dress', '  차지하는 부위를 안 적은 옛 겉옷도 안 겹친다');
  a = align(src, { hat: E('bag', 7) }); const bx = a.def.equippedParts.wing && a.def.equippedParts.wing.xf;
  t(bx && bx.scale === 2 && bx.pos[0] === 1 && bx.color.a === '#123456' && bx.pic === 'https://x/pic.png', '★ 붙는 본이 다르면 등록된 기본 자리로 두고 색 · 그린 그림은 가져간다');
  a = align(src, { hat: E('mv', 3), hair: E('wig') });
  t(a.def.partXfMemory['hair:mv'].scale === 3, '  뺀 파츠의 자리 · 크기 · 색은 기억한다(다시 입으면 그대로)');
  t(align(src, { hat: E('nope') }).s === 'hat=nope' && align(src, { hat: E('odd') }).s === 'hat=odd', '★ 파츠나 새 카테고리 정보를 모르면 손대지 않는다');
  t(align(src, { hat: E('mv') }, { parts: [] }).s === 'hat=mv' && align(src, { hat: E('mv') }, { noCats: true }).s === 'hat=mv', '  카탈로그 · 카테고리가 오기 전에도');
  t(align(src, { hat: E('cap'), hair: [E('wig'), E('pin')] }).n === 0, '  카테고리가 맞는 파츠는 그대로');
  /* 어느 캐릭터를 */
  const D = () => ({ equippedParts: { hat: E('mv') } });
  const mine = D(), remote = D(), slot = D(), cr = D(), draft = D();
  const w = make(src, { seats: [{ isMe: true, charDef: mine }, { remote: true, charDef: remote }], slots: [mine, null, slot], cBase: { charDef: cr }, room: true });
  const n = w.m.alignPartCats([draft, null]);
  t([mine, slot, cr, draft].every(d => show(d) === 'hair=mv') && n === 4, '★ 내 좌석 · 슬롯 · 생성기 · 열린 꾸미기 초안을 한 번씩');
  t(show(remote) === 'hat=mv', '★ 남의 좌석은 손대지 않는다');
  t(w.sent.length === 1 && w.sent[0] === mine, '  방에 있으면 내 캐릭터를 한 번 다시 보낸다');
  const w2 = make(src, { seats: [{ isMe: true, charDef: { equippedParts: { hat: E('cap') } } }], slots: [D()], room: true });
  t(w2.m.alignPartCats() === 1 && w2.sent.length === 0, '  다른 칸만 바뀌었으면 보내지 않는다');
  return r;
}
/* 저장 — 진짜 slot-save · closet 을 가짜 서버(PC 두 대가 같이 쓰는 캐릭터 하나)에 이어 본다 */
async function judgeSave(src){
  const r = []; const t = (ok, msg) => r.push([!!ok, msg]);
  const loadMod = (text, name) => { const w = {}; new Function('window', 'module', 'console', text)(w, undefined, { warn(){}, log(){} }); return w[name]; };
  const lax = (o) => new Proxy(o, { get: (x, k) => k in x ? x[k] : (() => {}) });
  const copy = (o) => JSON.parse(JSON.stringify(o));
  const flush = async () => { for(let i = 0; i < 30; i++) await new Promise(f => setImmediate(f)); };
  const CASES = [];
  for(const catalogFirst of [true, false]){
    CASES.push([catalogFirst, '', { hat: E('mv', 3) }, 'hair=mv'], [catalogFirst, ' · 겹쳐서 뺄 때', { hat: E('mv', 3), hair: E('wig') }, 'hair=wig']);
  }
  for(const [catalogFirst, what, worn, want] of CASES){
    const name = (catalogFirst ? '카탈로그가 먼저' : '옷장이 먼저') + what;
    const slots = [null, null, null, null, null], timers = [], ups = [];
    const pm = loadMod(src, 'TwPremiumAssets').createPremiumAssets(lax({ seats: [], slots: () => slots, cBase: () => null, findMySeat: () => null }));
    const cv = (s) => ({ s, toDataURL: () => 'data:' + s, getContext: () => ({ drawImage(){} }) });
    const ss = loadMod(SS, 'TwSlotSave').createSlotSave(lax({ CHAR_SLOT_MAX: 5, _blankFaceConfirmed: () => false, _blinkEverDrawn: [], _faceEverDrawn: [], _isBlankDraw: () => false, seats: [], slots,
      charDef: (skin, face, blink, top, bot) => ({ skin, face, blink, top, bot }), loadImg: async () => ({}), newCanvas: () => cv('F'), withHeldAssets: (o) => o }));
    ss.onLoaded(() => pm.alignPartCats());
    const srv = { v: 1, def: { skin: 1, face: 'data:F', blink: 'data:F', equippedParts: worn, partXfMemory: {} } };
    const snap = () => copy({ slots: ['a', null, null, null, null], avatars: [{ avatarId: 'a', place: 'SLOT', slot: 0, version: srv.v, updatedAt: 1 }], defs: { a: srv.def } });
    const cl = loadMod(CL, 'TwCloset').createCloset(lax({ CHAR_SLOT_MAX: 5, health: { onRecover: () => () => {} }, creatorOpen: () => false, curSlot: () => 0,
      closetApi: { load: async () => snap(), failOf: () => ({ items: [] }), reset(){}, update: async (id, base, d) => { ups.push(base); srv.v++; srv.def = copy(d); return snap(); } },
      codec: { SLOT_JSON_MAX: 1e6, _slotGlbCacheLoad: () => ({}), _slotGlbCacheSave(){}, _slotToServerObj: async (u, o) => copy(o), _slotFromServerObj: async (d) => copy(d) },
      roomFaceCache: { load: () => ({}), save(){} }, slots, slotSave: ss, getMyUserId: () => 'me', myId: () => 'me' }));
    cl.useSession({ setTimeout: (f) => { timers.push(f); return timers.length; }, clearTimeout(){}, on: (u) => u, onReset(){} });
    const catalog = () => { pm.setCustomPartCats([{ cat: 'hair', label: '머리', group: 'head' }]); pm.rebuildPartCats(); pm.setSavedParts(PARTS()); pm.alignPartCats(); };
    if(catalogFirst){ catalog(); await cl.pullCloset(); } else { await cl.pullCloset(); catalog(); }
    await flush();
    t(show(slots[0]) === want && timers.length === 0 && cl.unsavedCount() === 0, '★ ' + name + ' — 화면만 맞추고 저장을 예약하지도 «못 올린 고침» 으로 남기지도 않는다');
    srv.v = 2; srv.def.skin = 99;
    await cl.pullCloset(); await flush();
    const out = cl.flushUnsaved(); if(out) await out;
    t(slots[0].skin === 99 && srv.def.skin === 99 && ups.length === 0 && show(slots[0]) === want, '★ ' + name + ' — 다른 PC 에서 고친 캐릭터를 받고, 끌 때 옛 모습으로 덮지 않는다');
    let changed = null; ss.onSaved((o, c) => { changed = c; }); ss.saveSlots();
    t(changed === true && ss.lastOut()[0].equippedParts.hair && !ss.lastOut()[0].equippedParts.hat, '  ' + name + ' — 다음에 저장할 때 새 카테고리로 실린다');
  }
  return r;
}
(async () => {
say('── 1 · 2. 상태별 결과 · 어느 캐릭터를');
judge(PA).forEach(([ok, msg]) => chk(ok, msg));

say('── 2-2. 저장 · PC 두 대');
(await judgeSave(PA)).forEach(([ok, msg]) => chk(ok, msg));

say('── 3. 부르는 자리');
const loadedLine = /slotSaveMod\.onLoaded\((\(\)=>\{[^\n]*alignPartCats[^\n]*\})\);/.exec(APP);
const calls = []; if(loadedLine) new Function('premiumMod', 'return ' + loadedLine[1])({ alignPartCats: () => calls.push('align'), pruneUnownedLicenseAssets: () => calls.push('license') })();
chk(calls.join() === 'align,license', '옷장을 받아 앉힌 뒤(onLoaded) 맞춘다');
chk(CODE.indexOf('premiumMod.alignPartCats();') > CODE.indexOf('slots[target]=def') && CODE.indexOf('premiumMod.alignPartCats();') < CODE.indexOf('saveSlots();saveCurSlot();'), '캐릭터 코드로 불러오면 저장하기 전에 맞춘다(카탈로그 도착은 sim-catalog-sync)');

say('── 4. mutation test');
[
  ['두 곳에 있던 것을 «옮김» 으로 적음', "!!findEntryById(def, rec.cat, id)", 'false'],
  ['보이던 머리와 겹침', "|| (!rec.stackable && worn(rec.cat).some(r=>!r.stackable))", ''],
  ['겹쳐 입는 파츠까지 자리를 다툼', "worn(rec.cat).some(r=>!r.stackable)", 'worn(rec.cat).length'],
  ['보이던 옷과 겹침', "(info.group==='cloth' && ", '(false && '],
  ['옛 겉옷도 자기 부위를 차지한다고 봄', "cat==='cape' ? []", "cat==='cape' ? ['top']"],
  ['본이 달라도 자리를 그대로', "(from && from.bone===info.bone)", 'true'],
  ['새 카테고리를 몰라도 옮김', "return rec && partCatInfo(rec.cat) ? rec : null;", "return rec;"],
  ['남의 좌석까지 고침', "seats.filter(s=>s && !s.remote)", 'seats.filter(s=>s)'],
  ['열린 초안을 빠뜨림', "extraDefs || []", '[]'],
  ['예전 카테고리에 남김', "      removeEntryFromCat(def, cat, id);\n      const from", "      const from"],
].forEach(([name, a, b]) => {
  const src = PA.replace(a, () => b);
  if(src === PA) return chk(false, name + ' — 바꿀 글을 못 찾음');
  let red; try{ red = judge(src).some(([ok]) => !ok); }catch(_){ red = true; }
  chk(red, name);
});
{
  const inPlace = PA.replace('  def.equippedParts = JSON.parse(JSON.stringify(def.equippedParts));\n', '');
  chk(inPlace !== PA && (await judgeSave(inPlace)).some(([ok]) => !ok), '사본을 안 만들어 직전 저장 모양까지 바뀜');
  const memInPlace = PA.replace('def.partXfMemory = JSON.parse(JSON.stringify(def.partXfMemory || {}));', 'def.partXfMemory = def.partXfMemory || {};');
  chk(memInPlace !== PA && (await judgeSave(memInPlace)).some(([ok]) => !ok), '자리 기억의 사본을 안 만들어 직전 저장 모양까지 바뀜');
  const noPic = PA.replace("Object.assign({}, partEntryXf(entry), { scale, pos, rot })", '{ scale, pos, rot, color: partEntryXf(entry).color }');
  chk(noPic !== PA && judge(noPic).some(([ok]) => !ok), '그린 그림을 잃음');
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
})().catch(e => { say('  ✗ 검사가 던졌다: ' + (e && e.stack || e)); process.exit(1); });
