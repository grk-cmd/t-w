/* ═══ sim-gacha-prune-sync.js — 🎰 미보유 가챠 파츠 벗기기와 옷장 저장 · PC 두 대 ═══
   [왜] 옛 보유분으로 벗기면 다른 PC 에서 방금 뽑아 입은 파츠를 벗겨 서버까지 덮었고, 직전 저장 모양까지 같이 고쳐 «안 바뀜» 으로 보여
     저장이 밀린 사이 다른 PC 의 새 모습을 옛것으로 덮었다.
   진짜 gacha · premium-assets · slot-save · closet 을 가짜 서버(캐릭터 하나 · 보유분)에 이어 돌린다.
   ・1절: 정말 없는 파츠 · 2절: 다른 PC 에서 뽑아 입은 파츠 · 3절: 요청 수 · 4절: mutation test
   [실행] node checks/run.js sim-gacha-prune-sync */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for(const c of [f, 'parts/' + f, 'app/parts/' + f, 'apps/desktop/app/parts/' + f, f.split('/').pop()]) if(fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const GA = read('character/gacha.js'), AL = read('character/gacha-album.js'), PG = read('shared/paging.js');
const PA = read('character/premium-assets.js'), SS = read('character/slot-save.js'), CL = read('character/closet.js');
if(!GA || !AL || !PG || !PA || !SS || !CL){ say('  ? 원본 못 찾음'); process.exit(2); }

const win = {};
const loadMod = (text, name) => { new Function('window', 'module', 'console', 'document', 'TwGachaAlbum', 'TwPaging', text)(win, undefined, { warn(){}, log(){} }, { getElementById: () => null }, win.TwGachaAlbum, win.TwPaging); return win[name]; };
loadMod(PG, 'TwPaging'); loadMod(AL, 'TwGachaAlbum');
const lax = (o) => new Proxy(o, { get: (x, k) => k in x ? x[k] : (() => {}) });
const copy = (o) => JSON.parse(JSON.stringify(o));
const flush = async () => { for(let i = 0; i < 40; i++) await new Promise(f => setImmediate(f)); };
const PARTS = [{ id: 'bath', cat: 'hat', gacha: true, stackable: true }, { id: 'duck', cat: 'hat', gacha: true, stackable: true }, { id: 'cap', cat: 'hat' }, { id: 'pin', cat: 'hat', stackable: true }];
const E = (id) => ({ id, xf: { scale: 1 } });
const server = (hat, owned) => ({ v: 1, owned, def: { skin: 1, face: 'data:F', blink: 'data:F', equippedParts: hat ? { hat } : {}, partXfMemory: {} }, loads: 0, fail: false, hold: null });

function makePc(srv, src, save){
  const slots = [null, null, null, null, null], timers = [], toasts = [];
  const pm = loadMod(PA, 'TwPremiumAssets').createPremiumAssets(lax({ seats: [], slots: () => slots, cBase: () => null, findMySeat: () => null }));
  const canvas = { toDataURL: () => 'data:F', getContext: () => ({ drawImage(){} }) };
  const ss = loadMod(save || SS, 'TwSlotSave').createSlotSave(lax({ CHAR_SLOT_MAX: 5, _blankFaceConfirmed: () => false, _blinkEverDrawn: [], _faceEverDrawn: [], _isBlankDraw: () => false, seats: [], slots,
    charDef: (skin, face, blink, top, bot) => ({ skin, face, blink, top, bot }), loadImg: async () => ({}), newCanvas: () => canvas, withHeldAssets: (o) => o }));
  srv.def = copy(ss.slotToObj(srv.def));   // 서버에도 앱이 올린 모양 그대로 있다
  const gm = loadMod(src, 'TwGacha').createGacha(lax({ catEquippedIds: pm.catEquippedIds, removeEntryFromCat: pm.removeEntryFromCat, isGachaPart: pm.isGachaPart, savedParts: () => pm.savedParts(),
    isAdmin: () => false, seats: [], slots, wdDraftDef: () => null, saveSlots: () => ss.saveSlots(), toast: (m) => toasts.push(m), getMyUserId: () => 'me',
    gachaApi: {
      load: async () => { srv.loads++; const owned = copy(srv.owned); if(srv.hold) await srv.hold; if(srv.fail) throw { kind: 'unavailable' }; return { owned, unlocked: {}, earned: 0, bonus: 0, left: 1, season: 'winter' }; },
      draw: async () => { srv.owned.duck = 1; return { ok: true, out: [], state: { owned: copy(srv.owned), unlocked: {}, earned: 0, bonus: 0, left: 0, season: 'winter' } }; },
    } }));
  ss.onLoaded(() => gm.pruneUnownedGachaParts());
  const snap = () => copy({ slots: ['a', null, null, null, null], avatars: [{ avatarId: 'a', place: 'SLOT', slot: 0, version: srv.v, updatedAt: 1 }], defs: { a: srv.def } });
  const cl = loadMod(CL, 'TwCloset').createCloset(lax({ CHAR_SLOT_MAX: 5, health: { onRecover: () => () => {} }, creatorOpen: () => false, curSlot: () => 0,
    closetApi: { load: async () => snap(), failOf: () => ({ items: [] }), reset(){}, update: async (id, base, d) => { srv.v++; srv.def = copy(d); return { avatarId: 'a', version: srv.v }; } },
    codec: { SLOT_JSON_MAX: 1e6, _slotGlbCacheLoad: () => ({}), _slotGlbCacheSave(){}, _slotToServerObj: async (u, o) => copy(o), _slotFromServerObj: async (d) => copy(d) },
    roomFaceCache: { load: () => ({}), save(){} }, slots, slotSave: ss, getMyUserId: () => 'me', myId: () => 'me' }));
  cl.useSession({ setTimeout: (f) => { timers.push(f); return timers.length; }, clearTimeout(){}, on: (u) => u, onReset(){} });
  return { slots, toasts, gm, cl,
    catalog(){ pm.setSavedParts(copy(PARTS)); gm.pruneUnownedGachaParts(); },
    async pull(){ await cl.pullCloset(); await flush(); },
    async save(){ timers.splice(0).forEach(f => f()); await flush(); },        // 예약된 저장(3초)
    async quit(){ const p = cl.flushUnsaved(); if(p) await p; await flush(); } };
}
const worn = (def) => [].concat((def.equippedParts || {}).hat || []).map(e => e.id).join('+');

async function judge(src, save){
  const r = []; const t = (ok, msg) => r.push([!!ok, msg]);
  /* 1. 정말 없는 파츠 */
  for(const [what, hat, left] of [['하나만 입음', E('bath'), ''], ['다른 파츠와 같이', [E('cap'), E('bath'), E('duck')], 'cap'], ['둘 넘게 남음', [E('cap'), E('bath'), E('pin')], 'cap+pin']]){
    const srv = server(hat, {}), b = makePc(srv, src, save);
    await b.gm.pullGacha(); await b.pull(); b.catalog(); await flush();
    t(worn(b.slots[0]) === left && b.toasts.length === 1, '1 ★ ' + what + ' — 벗기고 한 번 알린다');
    await b.save();
    t(worn(srv.def) === left && b.cl.unsavedCount() === 0, '1 ★ ' + what + ' — 벗긴 모습이 예약된 저장으로 올라간다');
    srv.v++; srv.def.skin = 99; await b.pull(); await b.quit();
    t(b.slots[0].skin === 99 && srv.def.skin === 99, '1 ★ ' + what + ' — 그 뒤 다른 PC 에서 꾸민 모습을 받고, 끌 때 옛 모습으로 덮지 않는다');
  }
  /* 2. 다른 PC 에서 뽑아 입음 */
  const ready = async () => { const srv = server(null, {}), b = makePc(srv, src, save); b.catalog(); await b.gm.pullGacha(); await b.pull(); return { srv, b }; };
  const wearElsewhere = (srv) => { srv.owned = { bath: 1 }; srv.def.equippedParts = { hat: E('bath') }; srv.v++; };
  const kept = async (srv, b) => { await flush(); await b.save(); await b.quit(); return worn(b.slots[0]) === 'bath' && worn(srv.def) === 'bath' && !b.toasts.length; };
  { const { srv, b } = await ready(); wearElsewhere(srv); await b.pull();
    t(await kept(srv, b), '2 ★ 옷장이 보유분보다 먼저 와도 벗기지 않는다'); }
  { const { srv, b } = await ready(); wearElsewhere(srv); srv.fail = true; await b.pull();
    t(await kept(srv, b), '2 ★ 보유분을 못 받으면 벗기지 않는다'); }
  { const { srv, b } = await ready(); let go; srv.hold = new Promise(f => { go = f; });
    const p = b.gm.pullGacha(); await flush();                                  // 옛 보유분을 받는 중에
    wearElsewhere(srv); await b.pull(); srv.hold = null; go(); await p;
    t(await kept(srv, b), '2 ★ 받는 중에 옷장이 바뀌면 그 답으로 벗기지 않고 새로 받는다'); }
  { const srv = server(E('bath'), { bath: 1 }), b = makePc(srv, src, save); srv.owned = {}; let go; srv.hold = new Promise(f => { go = f; });
    const p = b.gm.pullGacha(); await flush(); await b.pull(); b.catalog(); srv.owned = { bath: 1 }; srv.hold = null; go(); await p;
    t(await kept(srv, b), '2 ★ 켤 때 처음 받는 중이어도 같다'); }
  { const srv = server(null, {}), b = makePc(srv, src, save); b.catalog(); await b.gm.pullGacha(); await b.pull(); let go; srv.hold = new Promise(f => { go = f; });
    srv.def.equippedParts = { hat: E('bath') }; srv.v++; await b.pull(); await b.gm.draw(1); srv.hold = null; go(); await flush();
    t(worn(b.slots[0]) === '' && b.toasts.length === 1, '2 확인하는 사이 뽑기를 해서 답을 버렸으면 다시 받아 끝낸다'); }
  /* 3. 요청 수 */
  { const srv = server(E('bath'), { bath: 1 }), b = makePc(srv, src, save);
    b.catalog(); await b.gm.pullGacha(); await b.pull(); b.catalog(); await flush();
    t(srv.loads === 1, '3 ★ 벗길 것이 없으면 더 받지 않는다'); }
  { const srv = server(E('bath'), {}), b = makePc(srv, src, save);
    b.catalog(); await b.gm.pullGacha(); await b.pull(); b.catalog(); await flush();
    t(srv.loads === 2 && worn(b.slots[0]) === '', '3 ★ 벗길 것이 있으면 한 번만 더 받는다'); }
  return r;
}
(async () => {
  say('── 1 ~ 3');
  (await judge(GA)).forEach(([ok, msg]) => chk(ok, msg));
  say('── 4. mutation test');
  for(const [name, a, b] of [
    ['갖고 있던 보유분으로 바로 벗김', '  if(_wearsUnownedGacha()) pullGacha(false);\n', '  _stripUnownedGachaParts();\n'],
    ['벗길 것이 없어도 받음', '  if(_wearsUnownedGacha()) pullGacha(false);\n', '  pullGacha(false);\n'],
    ['받는 사이 바뀐 착용을 안 봄', "res === 'ready' && wornSeq === _wornSeq", "res === 'ready'"],
    ['옛 답이면 다시 받지 않음', '      if(_wearsUnownedGacha()) _gachaPullAgain = true;', '     '],
  ]){
    const src = GA.replace(a, () => b);
    if(src === GA){ chk(false, name + ' — 바꿀 글을 못 찾음'); continue; }
    let red; try{ red = (await judge(src)).some(([ok]) => !ok); }catch(_){ red = true; }
    chk(red, name);
  }
  const shared = SS.replace('_detach(arr[i])', 'arr[i]');
  chk(shared !== SS && (await judge(GA, shared)).some(([ok]) => !ok), '화면 캐릭터와 직전 저장 모양이 객체를 나눠 가짐(slot-save.js)');
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { say('  ✗ 검사가 던졌다: ' + (e && e.stack || e)); process.exit(1); });
