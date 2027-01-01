/* outfit-api.js — 👗 내 옷장(저장한 옷) api provider (검사 sim-outfit-api.js)
   책임: 저장한 옷을 받고(GET /v2/me/outfits) · 등록(POST) · 고치기(PATCH …/{id}) · 지우기(DELETE …/{id}?version=). 원본은 서버 — 이 PC 에 사본을 두지 않는다.
     몇 벌까지인지(max — 이 PC 에서 지금 적용되는 상한)와 프리미엄이면 몇 벌인지(premiumMax)도 서버가 준다.
   신원: 토큰이 정한 나뿐이다. 쓰기는 마지막으로 읽은 토큰 주인과 묶는다(expectOwner). 이 기기 머리(X-Device-Id)는 authed 가 싣는다.
   deps: authed(TwApi.authed) · newRequestId()
   내보냄: createOutfitApi(deps) → { load() → { items, max, premiumMax } · create({ name, parts, thumbUrl }) → item · update(item, { name } | { parts, thumbUrl }) → item · remove(item) }
     item = { id, name, parts, thumbUrl|null, version } · 순수 itemOf · listOf · PATHS
   고치기 · 지우기는 받은 옷의 version 을 싣는다 — 다른 PC 에서 먼저 바뀌었으면 409 CONCURRENT_UPDATE(다시 받을지는 화면이 정한다).
   ⚠️ 실패하면 던진다. 한 줄이라도 모양이 틀리면 목록 전체를 못 받은 것으로 본다 — 그 줄을 빼면 옷이 사라진 것처럼 보인다. */
(function(){
'use strict';

const BASE = '/v2/me/outfits';
const PATHS = Object.freeze({ list: BASE, one: (id) => BASE + '/' + encodeURIComponent(id) });
const LOAD_TIMEOUT_MS = 8000;
const WRITE_TIMEOUT_MS = 15000;   // 옷 한 벌은 캐릭터 한 개만큼 클 수 있다(closet-api.js 와 같은 값)

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isCount = (v) => Number.isInteger(v) && v > 0;

function partsOk(p){
  return isObj(p) && Object.keys(p).every(cat => Array.isArray(p[cat]) && p[cat].length > 0 && p[cat].every(e => isObj(e) && typeof e.id === 'string' && !!e.id));
}
function itemOf(r){
  if(!isObj(r) || typeof r.id !== 'string' || !r.id || typeof r.name !== 'string' || !partsOk(r.parts)) return null;
  if(!Number.isInteger(r.version) || r.version < 0) return null;
  return { id: r.id, name: r.name, parts: r.parts, thumbUrl: (typeof r.thumbUrl === 'string' && r.thumbUrl) ? r.thumbUrl : null, version: r.version };
}
function listOf(d){
  if(!isObj(d) || !Array.isArray(d.items) || !isCount(d.max) || !isCount(d.premiumMax)) return null;
  const items = d.items.map(itemOf);
  return items.every(Boolean) ? { items, max: d.max, premiumMax: d.premiumMax } : null;
}

/** @param {{ authed: { get: Function, post: Function, patch: Function, del: Function }, newRequestId: () => string }} deps */
function createOutfitApi(deps){
  const authed = deps.authed;
  const newRequestId = deps.newRequestId;
  let owner = null;   // 마지막으로 읽은 토큰의 주인

  const bad = (what) => Object.assign(new Error('옷장 응답 모양이 달라요 — ' + what), { kind: 'request', code: 'BAD_SHAPE' });
  function writeOpts(){
    if(!owner) throw Object.assign(new Error('옷장을 받기 전에는 보내지 않아요'), { kind: 'auth', code: 'OWNER_CHANGED' });
    return { auth: true, timeoutMs: WRITE_TIMEOUT_MS, expectOwner: owner };
  }
  const need = (d, what) => { const it = itemOf(d); if(!it) throw bad(what); return it; };

  async function load(){
    const l = listOf(await authed.get(PATHS.list, { auth: true, timeoutMs: LOAD_TIMEOUT_MS, onOwner: (who) => { owner = who; } }));
    if(!l) throw bad('목록');
    return l;
  }
  async function create(o){ return need(await authed.post(PATHS.list, { requestId: newRequestId(), name: o.name, parts: o.parts, thumbUrl: o.thumbUrl }, writeOpts()), '등록'); }
  async function update(item, patch){ return need(await authed.patch(PATHS.one(item.id), Object.assign({}, patch, { version: item.version }), writeOpts()), '고치기'); }
  async function remove(item){ await authed.del(PATHS.one(item.id) + '?version=' + item.version, writeOpts()); }

  return { load, create, update, remove };
}

const api = { createOutfitApi, itemOf, listOf, PATHS };
if(typeof window !== 'undefined') window.TwOutfitApi = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
