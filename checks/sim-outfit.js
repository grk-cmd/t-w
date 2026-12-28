/* ═══ 👗 sim-outfit.js — 옷 한 벌 규칙(character/outfit.js) · 서버 경로(outfit-api.js) ═══
   ・1절: 벗기 · 갈아입기 · 견주기 — 책상 위 아이템 · 모르는 카테고리는 그대로 · 맞춘 값 기억 · 못 입는 파츠 돌려줌
   ・2절: 서버 경로 — 요청 모양 · 읽은 주인과 묶음 · 틀린 응답은 던짐
   ・3절: mutation test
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
const RULE = src('outfit.js'), API = src('outfit-api.js');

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
  t(R.same({ hat: [{ id: 'a', xf: { scale: 1, color: {} } }, { id: 'b' }] }, { hat: [{ id: 'b', xf: { rot: [0, 0, 0] } }, { id: 'a', xf: { pos: [0, 0, 0] } }] }), '차례 · 안 적힌 기본값이 달라도 같은 옷');
  t(!R.same({ hat: [{ id: 'a' }] }, { hat: [{ id: 'a', xf: { scale: 2 } }] })
    && !R.same({ hat: [{ id: 'a', xf: { color: { x: '#000' } } }] }, { hat: [{ id: 'a', xf: { color: { x: '#fff' } } }] })
    && !R.same({ hat: [{ id: 'a' }] }, {}), '크기 · 색 · 파츠가 다르면 다른 옷');
  return r;
}
async function api(s){
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  const A = load(s), calls = [], IT = { id: 'o/1', name: '옷 1', parts: { hat: [{ id: 'h' }] }, thumbUrl: '' };
  let reply = () => ({ items: [IT], max: 3, premiumMax: 12 });
  const f = k => async (p, b, o) => { if(k === 'get' || k === 'del') o = b; calls.push({ k, p, b, o }); const v = reply(k); if(o.onOwner) o.onOwner('uA'); return v; };
  const mk = () => A.createOutfitApi({ authed: { get: f('get'), post: f('post'), patch: f('patch'), del: f('del') }, newRequestId: () => 'rid' });
  const err = async p => { try{ await p; return null; }catch(e){ return e.code; } };
  const a = mk();
  t(await err(a.create({})) === 'OWNER_CHANGED' && !calls.length, '읽기 전에는 보내지 않는다');
  const l = await a.load();
  t(l.max === 3 && l.premiumMax === 12 && l.items[0].thumbUrl === null && calls[0].p === '/v2/me/outfits', '목록 · 벌 수는 서버 값');
  reply = k => k === 'del' ? null : IT;
  await a.create({ name: '옷 1', parts: IT.parts, thumbUrl: null }); await a.update('o/1', { name: '새' }); await a.remove('o/1');
  const w = calls.slice(1);
  t(w.map(c => c.k + ' ' + c.p).join() === 'post /v2/me/outfits,patch /v2/me/outfits/o%2F1,del /v2/me/outfits/o%2F1', '등록 · 고치기 · 지우기 경로');
  t(w[0].b.requestId === 'rid' && w.every(c => c.o.expectOwner === 'uA'), '등록은 요청 번호 · 쓰기는 읽은 주인과 묶음');
  for(const bad of [null, { items: [], max: 0, premiumMax: 12 }, { items: [], max: 3 }, { items: [IT, { id: 'x' }], max: 3, premiumMax: 12 }, { items: [Object.assign({}, IT, { parts: { hat: [] } })], max: 3, premiumMax: 12 }]){
    reply = () => bad; t(await err(mk().load()) === 'BAD_SHAPE', '틀린 목록은 던진다 — ' + JSON.stringify(bad).slice(0, 50));
  }
  reply = () => ({}); t(await err(a.create({})) === 'BAD_SHAPE', '틀린 등록 답도 던진다');
  return r;
}
(async () => {
  console.log('── 1. 규칙'); rules(RULE).forEach(x => chk(...x));
  console.log('── 2. 서버 경로'); (await api(API)).forEach(x => chk(...x));
  console.log('── 3. mutation test');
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
  await red('주인과 안 묶음', api, API, 'expectOwner: owner', 'x: 1');
  await red('틀린 줄을 빼고 보여 줌', api, API, 'return items.every(Boolean) ? { items,', 'return true ? { items: items.filter(Boolean),');
  await red('id 를 그대로 주소에 넣음', api, API, 'encodeURIComponent(id)', 'id');
  console.log('\n통과 ' + pass + ' · 실패 ' + fail); process.exit(fail ? 1 : 0);
})();
