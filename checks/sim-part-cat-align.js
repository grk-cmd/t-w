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
const PA = read('character/premium-assets.js'), APP = read('app.js'), CODE = read('character/char-code.js');
if(!PA || !APP || !CODE){ say('  ? 원본 못 찾음'); process.exit(2); }

const PARTS = () => [
  { id: 'mv', cat: 'hair' }, { id: 'wig', cat: 'hair' }, { id: 'pin', cat: 'hair', stackable: true }, { id: 'cap', cat: 'hat' },
  { id: 'mvPin', cat: 'hair', stackable: true, gacha: true },
  { id: 'shirt', cat: 'top' }, { id: 'pants', cat: 'bottom' }, { id: 'dress', cat: 'onepiece' }, { id: 'coat', cat: 'cape', hides: ['__none__'] },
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
const xf = (n) => ({ scale: n, pos: [n, 0, 0], rot: [0, 0, 0], color: { a: '#123456' } });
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
  a = align(src, { hat: E('bag', 7) }); const bx = a.def.equippedParts.wing && a.def.equippedParts.wing.xf;
  t(bx && bx.scale === 2 && bx.pos[0] === 1 && bx.color.a === '#123456', '★ 붙는 본이 다르면 등록된 기본 자리로 두고 색만 가져간다');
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
  return r;
}
say('── 1 · 2. 상태별 결과 · 어느 캐릭터를');
judge(PA).forEach(([ok, msg]) => chk(ok, msg));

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
  ['본이 달라도 자리를 그대로', "(from && from.bone===info.bone)", 'true'],
  ['새 카테고리를 몰라도 옮김', "if(!info) return;", "if(!rec) return;"],
  ['남의 좌석까지 고침', "seats.filter(s=>s && !s.remote)", 'seats.filter(s=>s)'],
  ['열린 초안을 빠뜨림', "extraDefs || []", '[]'],
  ['예전 카테고리에 남김', "      removeEntryFromCat(def, cat, id);\n      if(!clash)", "      if(!clash)"],
].forEach(([name, a, b]) => {
  const src = PA.replace(a, () => b);
  let red; try{ red = judge(src).some(([ok]) => !ok); }catch(_){ red = true; }
  chk(src !== PA && red, name);
});
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
