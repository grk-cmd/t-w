/* outfit-api.js — 👗 내 옷장(저장한 옷) api provider (검사 sim-outfit-api.js)
   책임: 저장한 옷을 받고(GET /v2/me/outfits) · 등록(POST) · 고치기(PATCH …/{id}) · 지우기(DELETE …/{id}). 원본은 서버 — 이 PC 에 사본을 두지 않는다.
     몇 벌까지인지(max)와 프리미엄이면 몇 벌인지(premiumMax)도 서버가 준다 — 앱에 3 · 12 를 박지 않는다.
   신원: 토큰이 정한 나뿐이다. 쓰기는 마지막으로 읽은 토큰 주인과 묶는다(expectOwner).
   deps: authed(TwApi.authed) · newRequestId()
   내보냄: createOutfitApi(deps) → { load() → { items, max, premiumMax } · create({ name, parts, thumbUrl }) → item · update(id, { name?, parts?, thumbUrl? }) → item · remove(id) }
     item = { id, name, parts, thumbUrl|null } · 순수 itemOf · listOf · NAME_MAX · FULL_CODE
   ⚠️ 실패하면 던진다. 한 줄이라도 모양이 틀리면 목록 전체를 못 받은 것으로 본다 — 그 줄을 빼면 옷이 사라진 것처럼 보인다.
   서버 경로는 아직 없다(server-features.js outfits: false). */
(function(){
'use strict';

const BASE = '/v2/me/outfits';
const PATHS = Object.freeze({ list: BASE, one: (id) => BASE + '/' + encodeURIComponent(id) });
const NAME_MAX = 12;
const FULL_CODE = 'OUTFIT_FULL';   // 서버가 정한 벌 수를 넘음
const LOAD_TIMEOUT_MS = 8000;
const WRITE_TIMEOUT_MS = 10000;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isCount = (v) => Number.isInteger(v) && v > 0;

function partsOk(p){
  return isObj(p) && Object.keys(p).every(cat => Array.isArray(p[cat]) && p[cat].length > 0 && p[cat].every(e => isObj(e) && typeof e.id === 'string' && !!e.id));
}
function itemOf(r){
  if(!isObj(r) || typeof r.id !== 'string' || !r.id || typeof r.name !== 'string' || !partsOk(r.parts)) return null;
  return { id: r.id, name: r.name, parts: r.parts, thumbUrl: (typeof r.thumbUrl === 'string' && r.thumbUrl) ? r.thumbUrl : null };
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
  async function update(id, patch){ return need(await authed.patch(PATHS.one(id), patch, writeOpts()), '고치기'); }
  async function remove(id){ await authed.del(PATHS.one(id), writeOpts()); }

  return { load, create, update, remove };
}

const api = { createOutfitApi, itemOf, listOf, PATHS, NAME_MAX, FULL_CODE, LOAD_TIMEOUT_MS, WRITE_TIMEOUT_MS };
if(typeof window !== 'undefined') window.TwOutfitApi = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
