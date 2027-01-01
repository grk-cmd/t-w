/* ═══ 👗 sim-outfit-api.js — 내 옷장 api provider(character/outfit-api.js) ═══
   ・1절: 목록 — 경로 · 모양이 틀리면 통째로 못 받은 것 ・2절: 쓰기 — 본문 · version · 주인 묶기 · 실패는 그대로 던짐
   ・3절: mutation test
   [실행] 저장소 루트에서 node checks/run.js sim-outfit-api */
'use strict';
const path = require('path'), fs = require('fs');
let pass = 0, fail = 0;
const chk = (ok, msg) => { ok ? pass++ : fail++; console.log('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const FILE = [__dirname, process.cwd()].flatMap(d => ['', 'parts/character/', 'app/parts/character/', 'apps/desktop/app/parts/character/'].map(p => path.join(d, p, 'outfit-api.js'))).find(p => fs.existsSync(p));
if(!FILE){ console.log('  ? 원본 못 찾음 — outfit-api.js'); process.exit(2); }
const SRC = fs.readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');
const load = (s) => { const m = { exports: {} }; new Function('module', 'window', s)(m, undefined); return m.exports; };
const IT = { id: 'a/1', name: '회사옷', parts: { hat: [{ id: 'h', xf: { scale: 1 } }] }, thumbUrl: null, version: 3 };
const LIST = { items: [IT], max: 3, premiumMax: 12 };

function mk(src, reply){
  const calls = [], verb = (k, body) => async (p, a, b) => { const o = body ? b : a; calls.push({ k, p, body: body ? a : null, o }); if(o.onOwner) o.onOwner('나'); return reply ? reply(k) : k === 'get' ? LIST : IT; };
  let n = 0;
  return { calls, api: load(src).createOutfitApi({ authed: { get: verb('get'), post: verb('post', true), patch: verb('patch', true), del: verb('del') }, newRequestId: () => 'r' + (++n) }) };
}
const thrown = async (p) => { try{ await p(); return null; }catch(e){ return e; } };

async function judge(src){
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  let m = mk(src), e = await thrown(() => m.api.create({ name: 'x', parts: IT.parts, thumbUrl: null }));
  t(e && !m.calls.length, '받기 전에는 쓰지 않는다(요청 0)');
  const l = await m.api.load();
  t(m.calls[0].k === 'get' && m.calls[0].p === '/v2/me/outfits' && m.calls[0].o.auth === true && JSON.stringify(l) === JSON.stringify(LIST), '목록 — 받은 그대로(version · 상한 포함)');
  for(const [name, d] of [['목록이 없음', { max: 3, premiumMax: 12 }], ['상한이 없음', { items: [], premiumMax: 12 }], ['상한이 0', { items: [], max: 0, premiumMax: 12 }], ['프리미엄 상한이 없음', { items: [], max: 3 }], ['빈 응답', null],
    ...[['version 이 없는 옷', { version: undefined }], ['id 가 없는 옷', { id: '' }], ['parts 가 배열이 아닌 옷', { parts: { hat: { id: 'h' } } }], ['빈 카테고리', { parts: { hat: [] } }]].map(([x, o]) => [x, { items: [IT, Object.assign({}, IT, o)], max: 3, premiumMax: 12 }])]){
    e = await thrown(() => mk(src, () => d).api.load()); t(e && e.code === 'BAD_SHAPE', name + ' → 못 받은 것으로 던진다');
  }
  const empty = await mk(src, () => ({ items: [], max: 3, premiumMax: 12 })).api.load(); t(empty.items.length === 0, '빈 옷장은 실패가 아니다');
  /* 쓰기 */
  await m.api.create({ name: '옷 1', parts: IT.parts, thumbUrl: 'https://i/t.png' }); await m.api.create({ name: '옷 2', parts: IT.parts, thumbUrl: null });
  const c = m.calls.slice(1);
  t(c[0].k === 'post' && c[0].p === '/v2/me/outfits' && Object.keys(c[0].body).sort().join() === 'name,parts,requestId,thumbUrl' && c[0].body.requestId !== c[1].body.requestId, '등록 — 본문 네 칸 · 등록마다 새 requestId');
  await m.api.update(IT, { name: '파티' }); await m.api.update(IT, { parts: IT.parts, thumbUrl: null }); await m.api.remove(IT);
  t(m.calls[3].k === 'patch' && m.calls[3].p === '/v2/me/outfits/a%2F1' && JSON.stringify(m.calls[3].body) === '{"name":"파티","version":3}', '이름만 바꿀 때는 name · version 만');
  t(Object.keys(m.calls[4].body).sort().join() === 'parts,thumbUrl,version' && m.calls[4].body.thumbUrl === null, '교체 — parts · thumbUrl(null 이면 그림 지움) · version');
  t(m.calls[5].k === 'del' && m.calls[5].p === '/v2/me/outfits/a%2F1?version=3', '지우기 — version 은 주소에');
  t(m.calls.slice(1).every(x => x.o.auth === true && x.o.expectOwner === '나'), '쓰기는 모두 읽은 토큰의 주인과 묶는다');
  const conflict = Object.assign(new Error('x'), { code: 'CONCURRENT_UPDATE' });
  m = mk(src, (k) => { if(k === 'get') return LIST; throw conflict; }); await m.api.load();
  t(await thrown(() => m.api.update(IT, { name: 'x' })) === conflict && await thrown(() => m.api.remove(IT)) === conflict && m.calls.length === 3, '서버가 거절하면 그대로 던지고 다시 보내지 않는다');
  m = mk(src, (k) => k === 'get' ? LIST : {}); await m.api.load(); e = await thrown(() => m.api.create({ name: 'x', parts: IT.parts, thumbUrl: null }));
  t(e && e.code === 'BAD_SHAPE', '등록 응답 모양이 틀리면 던진다');
  return r;
}
(async () => {
  console.log('── 1~2. 통로'); (await judge(SRC)).forEach(x => chk(...x));
  console.log('── 3. mutation test');
  for(const [name, a, b] of [
    ['읽기 전에도 씀', 'if(!owner) throw', 'if(false) throw'],
    ['틀린 줄만 뺌', 'return items.every(Boolean) ? { items,', 'return true ? { items: items.filter(Boolean),'],
    ['version 을 안 봄', 'if(!Number.isInteger(r.version) || r.version < 0) return null;', ''],
    ['고치기에 version 을 안 실음', ', { version: item.version })', ')'],
    ['지우기에 version 을 안 실음', " + '?version=' + item.version", ''],
    ['주인과 안 묶음', ', expectOwner: owner', ''],
    ['상한을 안 봄', '!isCount(d.max) || ', ''],
  ]){
    const m = SRC.replace(a, () => b); let hit = m !== SRC;
    if(hit){ try{ hit = (await judge(m)).some(x => !x[0]); }catch(_){ hit = true; } }
    chk(hit, name + ' → 빨강' + (m === SRC ? ' (바꿀 글을 못 찾음)' : ''));
  }
  console.log('\n통과 ' + pass + ' · 실패 ' + fail); process.exit(fail ? 1 : 0);
})();
