/* ═══ 👗 sim-outfit.js — 옷 한 벌 규칙(character/outfit.js) ═══
   ・1절: 벗기 · 갈아입기 · 견주기 — 책상 위 아이템 · 모르는 카테고리는 그대로 · 맞춘 값 기억 · 못 입는 파츠 돌려줌
   ・2절: mutation test
   [실행] 저장소 루트에서 node checks/run.js sim-outfit */
'use strict';
const path = require('path'), fs = require('fs');
let pass = 0, fail = 0;
const chk = (ok, msg) => { ok ? pass++ : fail++; console.log('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const src = (n) => {
  const f = [__dirname, process.cwd()].flatMap(d => [n, 'parts/character/' + n, 'app/parts/character/' + n, 'apps/desktop/app/parts/character/' + n].map(p => path.join(d, p))).find(p => fs.existsSync(p));
  if(!f){ console.log('  ? 원본 못 찾음 — ' + n); process.exit(2); }
  return fs.readFileSync(f, 'utf8');
};
const load = (s) => { const m = { exports: {} }; new Function('module', 'window', s)(m, undefined); return m.exports; };
const RULE = src('outfit.js');

const list = (def, cat) => { const e = def.equippedParts[cat]; return Array.isArray(e) ? e : [e]; };
const INFO = { hat: { bone: 'head' }, top: { bone: 'spine' }, deskitem: { bone: 'desk' } };
const mkRules = (s) => load(s).createOutfit({ entriesForCat: list, partEntryId: e => (e && typeof e === 'object') ? e.id : e, partEntryXf: e => (e && e.xf) || { scale: 1 }, isDeskPartCat: i => i.bone === 'desk', partCatInfo: c => INFO[c] });
const mkDef = () => ({ equippedParts: { hat: [{ id: 'h1', xf: { scale: 2, color: { a: '#fff' } } }, { id: 'h2', xf: { scale: 1 }, instances: [{ scale: 3 }] }], top: { id: 't1', xf: { scale: 1 } }, deskitem: { id: 'd1' }, mystery: { id: 'm1' } } });

function rules(s){
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  const R = mkRules(s), def = mkDef(), before = R.partsOf(def);
  t(Object.keys(before).join() === 'hat,top' && R.countOf(before) === 3, '담는 것은 옷뿐 — 책상 위 아이템 · 모르는 카테고리는 뺀다');
  before.hat[0].xf.scale = 9; t(def.equippedParts.hat[0].xf.scale === 2, '담은 옷은 사본 — 고쳐도 입은 옷이 안 바뀐다');
  const off = R.takeOff(def);
  t(Object.keys(def.equippedParts).join() === 'deskitem,mystery', '전체 탈의 — 옷만 벗고 나머지는 그대로');
  t(def.partXfMemory['hat:h1'].scale === 2, '벗은 파츠의 맞춘 값을 기억한다');
  t(R.countOf(R.takeOff(def)) === 0 && R.countOf(R.partsOf({})) === 0, '벗을 것이 없으면 0');
  const left = R.putOn(def, off, () => true);
  t(!left.length && R.same(R.partsOf(def), off) && def.equippedParts.hat[1].instances[0].scale === 3, '다시 입으면 처음과 같다(여러 개 붙인 파츠까지)');
  t(!Array.isArray(def.equippedParts.top), '한 개면 배열로 싸지 않는다(원래 모양)');
  off.hat[0].xf.scale = 7; t(def.equippedParts.hat[0].xf.scale === 2, '입은 옷은 저장본과 객체를 나눠 갖지 않는다');
  const d2 = { equippedParts: { top: { id: 'old' } } }, l2 = R.putOn(d2, { hat: [{ id: 'h1' }, { id: 'h2' }], top: [{ id: 't1' }] }, id => id === 'h2');
  t(l2.join() === 'h1,t1' && d2.equippedParts.hat.id === 'h2' && !d2.equippedParts.top, '못 입는 파츠는 빼고 id 를 돌려준다 · 입던 옷은 남지 않는다');
  const src = { hat: [{ id: 'h1', xf: { scale: 2 } }, { id: 'h2' }], top: [{ id: 't1' }] }, k = R.keep(src, id => id === 'h1');
  k.parts.hat[0].xf.scale = 9;
  t(Object.keys(k.parts).join() === 'hat' && k.parts.hat.length === 1 && k.left.join() === 'h2,t1' && src.hat.length === 2 && src.hat[0].xf.scale === 2, '쓸 수 있는 파츠만 남긴다 — 빈 카테고리는 없앤다 · 사본이라 원본은 그대로');
  t(R.same({ hat: [{ id: 'a', xf: { scale: 1, color: {} } }, { id: 'b' }] }, { hat: [{ id: 'b', xf: { rot: [0, 0, 0] } }, { id: 'a', xf: { pos: [0, 0, 0] } }] }), '차례 · 안 적힌 기본값이 달라도 같은 옷');
  t(!R.same({ hat: [{ id: 'a' }] }, { hat: [{ id: 'a', xf: { scale: 2 } }] })
    && !R.same({ hat: [{ id: 'a', xf: { color: { x: '#000' } } }] }, { hat: [{ id: 'a', xf: { color: { x: '#fff' } } }] })
    && !R.same({ hat: [{ id: 'a' }] }, {}), '크기 · 색 · 파츠가 다르면 다른 옷');
  return r;
}
(async () => {
  console.log('── 1. 규칙'); rules(RULE).forEach(x => chk(...x));
  console.log('── 2. mutation test');
  const red = async (name, fn, s, a, b) => {
    const m = s.replace(a, b); let hit = m !== s;
    if(hit){ try{ hit = (await fn(m)).some(x => !x[0]); }catch(_){ hit = true; } }
    chk(hit, name + ' → 빨강' + (m === s ? ' (바꿀 글을 못 찾음)' : ''));
  };
  await red('책상 위 아이템도 벗김', rules, RULE, ' && !isDeskPartCat(partCatInfo(cat))', '');
  await red('모르는 카테고리도 벗김', rules, RULE, 'partCatInfo(cat) && !isDeskPartCat(partCatInfo(cat))', "cat !== 'deskitem'");
  await red('맞춘 값을 안 남김', rules, RULE, "def.partXfMemory[cat + ':' + e.id] = clone(partEntryXf(e));", '');
  await red('입던 옷을 안 벗고 입힘', rules, RULE, /takeOff\(def\);\r?\n    def\.equippedParts/, 'def.equippedParts');
  await red('저장본을 그대로 입힘', rules, RULE, 'return false; }).map(clone)', 'return false; })');
  await red('기본값을 안 채우고 견줌', rules, RULE, 'norm(Object.assign({ scale: 1, pos: [0, 0, 0], rot: [0, 0, 0] }, xf))', 'norm(xf || {})');
  console.log('\n통과 ' + pass + ' · 실패 ' + fail); process.exit(fail ? 1 : 0);
})();
