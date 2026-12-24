/* ═══ 🎀 sim-part-moved-cat.js — 입은 뒤에 카탈로그 카테고리가 바뀐 파츠 ═══════════════════════════════
   [왜] def 에는 예전 카테고리(모자)로 남고 카탈로그는 새 카테고리(머리)라, 붙이는 쪽만 «없다» 고 보아 화면에 안 나왔다.
        붙이기만 고치면 꾸미기 창 카드가 «안 입음» 이고 누르면 두 겹으로 입는다 — 찾기 · 표시 · 벗기를 진짜 코드로 같이 본다.
   ・1절: partRecFor(파츠 정보) · wornCatOf(입고 있는 카테고리) — premium-assets.js
   ・2절: toggleEquip — 새 카테고리 카드를 눌러 예전 카테고리에서 벗는다 → 다시 누르면 새 카테고리로 입는다(wardrobe.js)
   ・3절: mutation test
   [실행] node checks/run.js sim-part-moved-cat */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (n) => { for(const p of [n, 'parts/character/' + n, 'app/parts/character/' + n]) if(fs.existsSync(p)) return fs.readFileSync(p, 'utf8'); say('  ? 원본 못 찾음 — ' + n); process.exit(2); };
const PA = read('premium-assets.js'), WD = read('wardrobe.js');

function anything(){
  const P = new Proxy(function(){}, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true });
  return P;
}
function premium(src){
  const any = anything(), win = {};
  new Function('window', 'module', 'document', src)(win, undefined, any);
  return win.TwPremiumAssets.createPremiumAssets(new Proxy({}, { get: () => any }));
}
const PARTS = () => [
  { id: 'moved', cat: 'hair' }, { id: 'cap', cat: 'hat' }, { id: 'wig', cat: 'hair' },
  { id: 'gm', cat: 'hair', gacha: true, stackable: true }, { id: 'dup', cat: 'hair', n: 1 }, { id: 'dup', cat: 'hat', n: 2 },
];

function lookup(src){
  const m = premium(src); m.setSavedParts(PARTS());
  const def = { equippedParts: { hat: [{ id: 'moved' }, { id: 'both' }], hair: { id: 'both' }, cape: { 0: { id: 'map1' }, 1: { id: 'map2' } } } };
  return [
    [m.partRecFor(def, 'hat', 'cap').cat === 'hat', '카테고리가 같으면 그 파츠'],
    [m.partRecFor(def, 'hat', 'dup').n === 2, '같은 id 가 둘이면 카테고리까지 같은 것을 먼저'],
    [!!m.partRecFor(def, 'hat', 'moved') && m.partRecFor(def, 'hat', 'moved').cat === 'hair', '★ 카테고리가 바뀐 파츠도 id 로 찾는다'],
    [m.partRecFor({ equippedParts: { hat: { id: 'moved' }, hair: { id: 'moved' } } }, 'hat', 'moved') === null, '★ 새 카테고리에도 입고 있으면 예전 카테고리 항목은 null(두 겹으로 붙지 않게)'],
    [m.partRecFor(def, 'hat', 'nope') === null, '없는 파츠는 null'],
    [m.wornCatOf(def, 'moved', 'hair') === 'hat', '★ 입고 있는 카테고리 — 예전 카테고리에서 찾는다'],
    [m.wornCatOf(def, 'both', 'hair') === 'hair', '  양쪽에 있으면 파츠의 카테고리를 먼저'],
    [m.wornCatOf(def, 'map2', 'hat') === 'cape', '  숫자키 맵 안의 항목도 찾는다'],
    [m.wornCatOf(def, 'nope', 'hat') === null && m.wornCatOf(null, 'cap', 'hat') === null && m.wornCatOf({}, 'cap', 'hat') === null, '  안 입었거나 def 가 비었으면 null'],
  ];
}

/* 꾸미기 창의 toggleEquip 을 떼어 진짜 착용 목록 함수 위에서 돌린다 — 3D 붙이기 · 떼기는 기록만 */
async function toggle(pa, wd){
  const a = wd.indexOf('async function toggleEquip('), b = wd.indexOf('\nreturn {', a);
  const m = premium(pa); m.setSavedParts(PARTS());
  const run = async (eq, clicks, adj) => {
    const def = { equippedParts: eq }, log = [];
    const seat = { charDef: def, equippedPartObjs: { hat: 'W-hat' } };
    const env = {
      ensureWdDraft: () => def, toast: () => {}, ensureWdPreview: () => {}, wdPreviewBase: seat, refreshWdPreviewChar: async () => {},
      savedParts: m.savedParts, gachaMod: () => ({ isGachaPart: m.isGachaPart }), renderWardrobe: () => {}, applyClothVisibility: () => {}, _sweepOrphanPartWrappers: () => {},
      unequipStackablePart: (s, c, id) => log.push('뗌:' + c + ':' + id), _invalidatePendingEquip: (s, c) => log.push('무효:' + c), _disposeWrapperFromSeat: (s, w) => log.push('지움:' + w),
      equipPartOnSeat: async (s, c, rec) => log.push('붙임:' + c + ':' + rec.id),
    };
    env.activeWdAdj = adj || null;
    ['entriesForCat', 'partEntryId', 'partEntryXf', 'removeEntryFromCat', 'findEntryById', 'addEntryToCat', 'defaultPartXf', 'wornCatOf'].forEach(n => { env[n] = m[n]; });
    const fn = new Function(...Object.keys(env), wd.slice(a, b) + '\nreturn toggleEquip;')(...Object.values(env));
    const snaps = [];
    for(const [c, id] of clicks){ await fn(c, id); if(adj) log.push('조정:' + adj.cat); snaps.push(Object.keys(def.equippedParts).map(k => k + '=' + m.catEquippedIds(def, k).join('+')).sort().join(' ')); }
    return { snaps, log };
  };
  const x = await run({ hat: { id: 'moved', xf: {} } }, [['hair', 'moved'], ['hair', 'moved']]);
  const y = await run({ hat: [{ id: 'cap', xf: {} }, { id: 'gm', xf: {} }] }, [['hair', 'gm']]);
  const z = await run({ hat: { id: 'cap', xf: {} } }, [['hair', 'wig'], ['hat', 'cap']]);
  const n = await run({ hat: { id: 'moved', xf: {} } }, [['hat', null]]);
  const d = await run({ hat: { id: 'moved', xf: {} }, hair: { id: 'moved', xf: {} } }, [['hair', 'moved']]);
  const adjs = (r) => r.log.filter(v => v.startsWith('조정:')).join();
  const j = await run({ hat: [{ id: 'cap', xf: {} }, { id: 'gm', xf: {} }] }, [['hair', 'gm'], ['hair', 'gm']], { cat: 'hat', id: 'gm' });
  const k = await run({ hat: { id: 'cap', xf: {} } }, [['hair', 'wig']], { cat: 'hat', id: 'cap' });
  return [
    [x.snaps[0] === '' && x.log.includes('지움:W-hat'), '★ 새 카테고리 카드를 누르면 예전 카테고리에서 벗는다(' + (x.snaps[0] || '없음') + ')'],
    [x.snaps[1] === 'hair=moved' && x.log.includes('붙임:hair:moved'), '  다시 누르면 새 카테고리로 입는다'],
    [y.snaps[0] === 'hat=cap' && y.log.join() === '뗌:hat:gm', '★ 겹쳐 입는 가챠 파츠도 그것만 벗는다(같이 쓴 모자는 그대로)'],
    [z.snaps[0] === 'hair=wig hat=cap' && z.snaps[1] === 'hair=wig', '  카테고리가 맞는 파츠는 예전과 같다'],
    [adjs(j) === '조정:hair,조정:hair' && j.snaps[1] === 'hair=gm hat=cap', '★ 조정을 연 채 벗고 다시 입으면 조정 대상도 새 카테고리로(같이 쓴 모자를 고치지 않게)'],
    [d.snaps[0] === '', '★ 두 곳에 저장된 파츠는 한 번 눌러 모두 벗는다'],
    [adjs(k) === '조정:hat', '  조정 중인 것과 다른 파츠를 누르면 조정 대상은 그대로'],
    [n.snaps[0] === '', '  예전 카테고리의 [안 함] 으로도 벗는다'],
  ];
}

(async () => {
  say('── 1. 파츠 정보 · 입고 있는 카테고리'); lookup(PA).forEach(([ok, m]) => chk(ok, m));
  say('── 2. 꾸미기 창에서 벗고 다시 입기'); (await toggle(PA, WD)).forEach(([ok, m]) => chk(ok, m));
  say('── 3. mutation test');
  const red = async (f) => { try{ return (await f()).some(([ok]) => !ok); }catch(_){ return true; } };
  for(const [name, from, to] of [
    ['id 로 다시 찾지 않음', 'const moved = savedParts.find(p=>p.id===id) || null;', 'const moved = null;'],
    ['카테고리를 안 보고 id 로만 찾음', '  if(rec) return rec;\n', ''],
    ['두 곳에 저장된 파츠를 두 번 붙임', '(moved && findEntryById(def, moved.cat, id)) ? null : moved', 'moved'],
    ['다른 카테고리를 안 봄', '.find(c=>findEntryById(def, c, id)) || null;', '.find(()=>false) || null;'],
    ['파츠의 카테고리를 먼저 안 봄', '  if(findEntryById(def, cat, id)) return cat;\n', ''],
  ]){ const s = PA.replace(from, to); chk(s !== PA && await red(async () => lookup(s)), name + (s === PA ? ' — 바꿀 글을 못 찾음' : '')); }
  const w = WD.replace('.filter(c=>findEntryById(def, c, id));', '.filter(c=>c===cat && findEntryById(def, c, id));');
  chk(w !== WD && await red(() => toggle(PA, w)), '누른 카드의 카테고리로만 벗기(두 겹으로 입던 모양)');
  const w2 = WD.replace("    if(activeWdAdj && activeWdAdj.id === id) activeWdAdj.cat = wornCatOf(def, id, cat) || cat;\n", '');
  chk(w2 !== WD && await red(() => toggle(PA, w2)), '벗고 다시 입어도 조정 대상이 예전 카테고리로 남음');
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
