/* catalog-admin-api.js — 🛠️ 앱 관리자 카탈로그 쓰기 서버 경로 provider (검사 sim-catalog-admin-api.js)
   책임: 파츠 · 책상 · 소품 등록 · 고치기 · 단종 · 진열 순서 · 카테고리 · 레벨 해금을 서버 /v2/admin/catalog/* 로 쓰는 요청 모양 한 곳.
     앱 칸(rec) → 서버 본문 바꾸기도 여기뿐이다(서버 → 앱 쪽은 character/catalog-api.js). 화면은 모른다 — 실패는 던진다(ApiError).
   관리자 판정 · 상한(카테고리당 진열 수 · 파일 크기 · 모양) · 값 거르기는 서버가 한다. 앱이 미리 거절하지 않고 서버 오류를 번호로 보인다.
   고치기에 싣는 version 은 마지막으로 받은 서버 한 벌(catalog.current())에서 읽는다 — 다르면 서버가 409(CONCURRENT_UPDATE)로 거절한다.
   쓰기가 끝나면 한 벌을 한 번 다시 받는다(catalog.load() — 서버는 «카탈로그 바뀜» 알림을 보내지 않는다 · 다른 앱은 꾸미기 창 · 생성기 · 뽑기 창을 열 때 다시 묻는다).
   진열 상태: 새로 만든 물건은 초안(DRAFT — 사용자에게 안 보임)으로 쓰고, 고치기는 서버 줄의 지금 상태를 그대로 되돌려 보낸다. 초안은 publish 로 골라 공개(ACTIVE)한다.
   deps: authed — 로그인 통로(TwApi.authed) · imageBytes — data: 그림 풀기(TwImageBytes — f.thumbDataUrl → 올릴 바이트) · catalog — { current() 마지막 서버 한 벌, load() 다시 받기 }(catalog-api.js) ·
         adminApi — 실패 갈래(failOf · notifyFail — admin-api.js) · apiErrors — 서버 오류 → 번호(TwApiErrors.store) · notifyError — 번호 알림(TwErrorCodes.notify) · toast
   내보냄: createCatalogAdminApi(deps) → {
     savePart(id, f, { create, quiet }) · saveDesk(id, f, { create, quiet }) · saveDeskProp(id, f, { create, quiet }) → Promise<void> — quiet 이면 쓴 뒤 다시 받지 않는다(여럿을 이어 쓸 때 — 끝에서 reload)
       f = 앱 칸 — 파일은 glb · thumbPng(Uint8Array) · thumbDataUrl(구운 data:image/png 글 — 올린 뒤 해시를 싣는다) 또는 modelHash · thumbHash(안 바꾸면 그대로). create 가 아니면 지금 version 으로 고친다.
     listDrafts() → Promise<[{ kind, id, name, icon, version }]> — 초안 목록(GET /v2/admin/catalog?state=DRAFT — 파츠 · 책상 · 소품만 · 늘 새로) ·
     publish(items) → Promise<[{ kind, id, ok, code? }]> — 고른 초안 공개(일괄 PUBLISH · 줄마다 결과 · 하나라도 되면 한 벌 다시 받기) ·
     publishOrReport(items) → Promise<[안 된 줄] | null> — 공개하고 실패는 알린다(요청째 실패면 null · 줄 실패는 code 마다 한 번)
     archive(kind, id) — kind: part · desk · deskProp. 단종(진열에서 내림 · 행은 남음) · saveShelf(scope, ids) — 진열 순서 전체 · saveShelfOrReport(scope, ids) → Promise<bool> — 쓰고 실패는 알린다(true 면 서버가 받았다)
     createCategory(code, { group, label, icon, bone }) · renameCategory(code, { label, icon }) · resetCategory(code) · deleteCategory(code)
     saveUnlock(kind, key, level, label) · unlockOf(kind, key) → { level, label, version } | null
     partFieldsOf(rec, 바꿀 칸) — 서버 줄(rec)을 savePart 의 칸으로(순수 함수와 같은 것) · reload() — 서버 한 벌 다시 받기 · notifyLocalOnly() — 서버에 없는(이 PC 에만 있는) 파츠를 고치려 할 때 E-ADM-12
     reportFail(err, site) → Promise<갈래> — 실패 알림 한 벌(판이 달라졌으면 다시 받고 «받아왔어요»). 그 밖 실패는 site(item · shelf · category · config · draftList · publish)의 번호로. 파일 올리기 실패(err.stage 'asset')는 E-ADM-06
   }
     순수: SITE_NOTICE · PATHS · LISTING_STATE · PART_FIELDS · DESK_FIELDS · PROP_FIELDS · partFieldsOf · partBody · deskBody · propBody · accessOf
   검사: checks/sim-catalog-admin-api.js */
(function(){
'use strict';

const enc = encodeURIComponent;
const BASE = '/v2/admin/catalog';
const PATHS = Object.freeze({
  assets: BASE + '/assets',
  part: (id) => BASE + '/parts/' + enc(id),
  desk: (id) => BASE + '/desks/' + enc(id),
  deskProp: (id) => BASE + '/desk-props/' + enc(id),
  bulk: BASE + '/listings/bulk',
  drafts: BASE + '?state=DRAFT',
  shelf: (scope) => BASE + '/shelves/' + enc(scope),
  category: (code) => BASE + '/categories/' + enc(code),
  categoryReset: (code) => BASE + '/categories/' + enc(code) + '/reset',
  unlock: (kind, key) => BASE + '/unlocks/' + enc(kind) + '/' + enc(key),
});
/* 서버 PUT 본문이 받는 칸 — 서버 CatalogRequest 의 PART_FIELDS · DESK_FIELDS · PROP_FIELDS 와 같다(모르는 칸을 보내면 400) */
const PART_FIELDS = Object.freeze(['version', 'name', 'icon', 'category', 'model', 'thumb', 'glow', 'multi', 'standalone', 'stackable', 'rideTop', 'noColor', 'animMode', 'charType', 'defaultTransform', 'hides', 'listing']);
const DESK_FIELDS = Object.freeze(['version', 'name', 'icon', 'model', 'thumb', 'play', 'listing']);
const PROP_FIELDS = Object.freeze(DESK_FIELDS.concat(['attachTo', 'defaultSize']));
const GLB = 'model/gltf-binary', PNG = 'image/png';
const HASH_RE = /^[0-9a-f]{64}$/;
const KIND_LIST = Object.freeze({ part: ['parts', 'partId'], desk: ['desks', 'deskId'], deskProp: ['deskProps', 'deskPropId'] });
/* 진열 상태 — 서버 ListingState 이름 */
const LISTING_STATE = Object.freeze({ DRAFT: 'DRAFT', ACTIVE: 'ACTIVE' });

/* 갈래 표에도 공통 표에도 없는 실패 — 쓰던 자리의 번호(error-codes.js). 번호는 글자 그대로 써야 검사가 찾는다 */
const SITE_NOTICE = Object.freeze({
  asset: (notifyError, e) => notifyError('E-ADM-06', e),
  item: (notifyError, e) => notifyError('E-ADM-08', e),
  shelf: (notifyError, e) => notifyError('E-ADM-09', e),
  category: (notifyError, e) => notifyError('E-ADM-10', e),
  config: (notifyError, e) => notifyError('E-ADM-11', e),
  draftList: (notifyError, e) => notifyError('E-ADM-33', e),
  publish: (notifyError, e) => notifyError('E-ADM-34', e),
});

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const shapeError = () => Object.assign(new Error('응답 모양이 달라요'), { code: 'SHAPE' });
/* 앱이 만든 «서버 한 벌에 그 줄이 없다» · «아직 한 벌을 못 받았다» — 서버가 아니라 앱의 상태라 통로 오류와 같은 모양(code)으로 던진다 */
const missing = (code, what) => Object.assign(new Error(what), { code, kind: 'request' });

/* 이 물건을 쓸 수 있는 사람 — 입력(licenseOnly)이 지금 서버 값(existing)과 같은 뜻이면 서버 값을 그대로 돌려준다(앱이 모르는 종류 · 숨김 표시를 잃지 않게) */
function accessOf(licenseOnly, existing){
  const premium = !!(isObj(existing) && existing.kind === 'entitlement');
  if(isObj(existing) && (licenseOnly === undefined || licenseOnly === premium)) return existing;
  return licenseOnly ? { kind: 'entitlement', key: 'premium', display: 'show' } : { kind: 'everyone' };
}
/* 진열 — state 는 부르는 쪽이 정한다(만들기 DRAFT · 고치기는 서버 줄의 지금 상태). 모르면 짐작하지 않고 던진다. 얻는 법은 파츠만 가챠 */
function listingOf(f, state){
  if(typeof state !== 'string' || !state) throw shapeError();
  return {
    state,
    access: accessOf(f.licenseOnly, f.listingAccess),
    acquisition: f.gacha ? { kind: 'GACHA', season: f.season ? String(f.season).toUpperCase() : 'ALWAYS' } : { kind: 'GIVEN' },
  };
}
/* 서버 한 벌에서 온 파츠 줄(rec — catalog-api.js)을 savePart 의 칸으로 — 안 바꾸는 칸을 그대로 되돌려 보낸다 */
function partFieldsOf(rec, over){
  return Object.assign({
    name: rec.name, icon: rec.icon, category: rec.cat, modelHash: rec.modelHash, thumbHash: rec.thumbHash,
    glow: rec.glow, multi: rec.multi, standalone: rec.standalone, stackable: rec.stackable, rideTop: rec.rideTop, noColor: rec.noColor,
    animMode: rec.animMode, charType: rec.charType, defaultXf: rec.defaultXf, hides: rec.hides, gacha: rec.gacha, season: rec.season,
    listingAccess: rec.listingAccess,
  }, over || {});
}
function partBody(f, state){
  const b = {
    name: f.name, icon: f.icon || '', category: f.category, model: f.modelHash,
    glow: !!f.glow, multi: !!f.multi, standalone: !!f.standalone, stackable: !!f.stackable, rideTop: !!f.rideTop,
    animMode: f.animMode === 'active' ? 'active' : 'always', charType: f.charType === 'commission' ? 'commission' : 'default',
    hides: Array.isArray(f.hides) ? f.hides.slice() : [], listing: listingOf(f, state),
  };
  if(f.thumbHash) b.thumb = f.thumbHash;
  if(typeof f.noColor === 'boolean') b.noColor = f.noColor;   // 판정 못 했으면 칸을 빼 서버 기본(false)을 따른다
  const x = f.defaultXf;
  if(isObj(x) && typeof x.scale === 'number' && Array.isArray(x.pos) && Array.isArray(x.rot)) b.defaultTransform = { scale: x.scale, pos: x.pos.slice(0, 3), rot: x.rot.slice(0, 3) };
  return b;
}
/* 책상 · 소품 공통 — 재생 방식. autoPlay 는 playMode 에서 나온다(서버가 어긋나면 400) */
function playOf(f){ return { playMode: f.playMode || 'click', autoPlay: f.playMode === 'auto', glow: !!f.glow }; }
function deskBody(f, state){
  const b = { name: f.name, icon: f.icon || '', model: f.modelHash, play: playOf(f), listing: listingOf(Object.assign({}, f, { gacha: false }), state) };
  if(f.thumbHash) b.thumb = f.thumbHash;
  return b;
}
function propBody(f, state){
  const b = deskBody(f, state);
  b.attachTo = f.attachTo || 'desk';
  b.defaultSize = f.defaultSize;
  return b;
}

function createCatalogAdminApi(deps){
  const authed = deps.authed;
  const catalog = deps.catalog;

  const raw = () => {
    const d = catalog.current();
    if(!isObj(d)) throw missing('CATALOG_NOT_LOADED', '카탈로그를 아직 못 받았어요');
    return d;
  };
  /* 고칠 줄 — 한 벌에 그 줄이 없으면(다른 곳에서 지움) 서버를 부르지 않고 «없는 물건» 으로 끝낸다 */
  function rowIn(list, key, id){
    const row = (raw()[list] || []).find((r) => isObj(r) && r[key] === id);
    if(!row || typeof row.version !== 'number') throw missing('CATALOG_ITEM_NOT_FOUND', '카탈로그에 없는 물건이에요');
    return row;
  }
  const versionIn = (list, key, id) => rowIn(list, key, id).version;
  /* 고치기는 서버 줄의 지금 진열 상태를 그대로 보낸다(초안을 고쳐도 초안 · 진열 중이면 진열 중) — 줄에 상태가 없으면 짐작하지 않고 던진다 */
  function stateOf(row){
    const s = isObj(row.listing) ? row.listing.state : null;
    if(typeof s !== 'string' || !s) throw shapeError();
    return s;
  }
  const done = async (d, opt) => { if(!(opt && opt.quiet)) await catalog.load(); return d; };

  /* 화면이 구운 data:image/png 글 → 올릴 바이트. 풀 수 없으면 올리지 않고 던진다(깨진 그림을 조용히 빼지 않는다) */
  function pngBytesOf(dataUrl){
    const img = deps.imageBytes.parseDataUrl(dataUrl);
    if(!img) throw Object.assign(new Error('썸네일 그림을 풀 수 없어요'), { code: 'SHAPE', stage: 'asset' });
    return img.bytes;
  }
  /* 파일 한 벌 올리기 → 해시. 내용이 같으면 서버가 같은 해시를 돌려준다 */
  async function upload(bytes, type){
    try{
      const d = await authed.post(PATHS.assets, bytes, { rawType: type });
      if(!isObj(d) || !HASH_RE.test(d.hash || '')) throw shapeError();
      return d.hash;
    }catch(e){ if(isObj(e) || e instanceof Error) e.stage = 'asset'; throw e; }
  }
  /* 파일 · 썸네일을 올리고(바뀐 것만) 본문에 해시를 싣는다 — 하나라도 올리지 못하면 물건은 쓰지 않는다 */
  async function withFiles(f){
    const modelHash = f.glb ? await upload(f.glb, GLB) : f.modelHash;
    const thumbPng = f.thumbPng || (f.thumbDataUrl ? pngBytesOf(f.thumbDataUrl) : null);
    const thumbHash = thumbPng ? await upload(thumbPng, PNG) : f.thumbHash;
    return Object.assign({}, f, { modelHash, thumbHash });
  }
  function put(path, body, version){
    return authed.put(path, version == null ? body : Object.assign({ version }, body));
  }

  /* 물건 한 건 쓰기 — 만들기는 version 없이 초안(DRAFT)으로 · 고치기는 지금 version 과 지금 진열 상태로 */
  async function saveItem(kind, body, id, f, opt){
    const g = await withFiles(f);
    const row = (opt && opt.create) ? null : rowIn(KIND_LIST[kind][0], KIND_LIST[kind][1], id);
    const state = row ? stateOf(row) : LISTING_STATE.DRAFT;
    await done(await put(PATHS[kind](id), body(g, state), row ? row.version : null), opt);
  }
  const savePart = (id, f, opt) => saveItem('part', partBody, id, f, opt);
  const saveDesk = (id, f, opt) => saveItem('desk', deskBody, id, f, opt);
  const saveDeskProp = (id, f, opt) => saveItem('deskProp', propBody, id, f, opt);

  /* 초안 목록 — 관리자 목록(늘 no-store)을 초안만 거른다. 앱이 다루는 파츠 · 책상 · 소품만(그림 상품은 웹 관리자). 한 줄이 깨졌으면 그 줄만 뺀다 */
  async function listDrafts(){
    const d = await authed.get(PATHS.drafts, { auth: true });   // 관리자 읽기는 auth:true 일 때만 토큰을 싣는다(admin-api.js adminGet 과 같다)
    if(!isObj(d)) throw shapeError();
    const out = [];
    for(const kind of Object.keys(KIND_LIST)){
      const [list, key] = KIND_LIST[kind];
      if(!Array.isArray(d[list])) throw shapeError();
      d[list].forEach((r) => {
        if(isObj(r) && typeof r[key] === 'string' && r[key] && typeof r.version === 'number' && typeof r.name === 'string' && typeof r.icon === 'string'){
          out.push({ kind, id: r[key], name: r.name, icon: r.icon, version: r.version });
        }
      });
    }
    return out;
  }
  /* 고른 초안 공개 — 일괄 PUBLISH(물건마다 따로 · 줄마다 ok · 안 되면 code). 하나라도 됐으면 한 벌을 다시 받는다 */
  async function publish(items){
    if(!items.length) return [];
    const d = await authed.post(PATHS.bulk, { action: 'PUBLISH', items: items.map((it) => ({ kind: it.kind, id: it.id, version: it.version })) });
    if(!Array.isArray(d) || d.length !== items.length || !d.every((r) => isObj(r) && (r.ok === true || (r.ok === false && typeof r.code === 'string' && r.code)))) throw shapeError();
    if(d.some((r) => r.ok)) await done();
    return d;
  }

  /* 단종 — 물건 하나를 일괄 단종 길(줄마다 ok · code)로. 줄이 ok 가 아니면 그 code 로 던진다 */
  async function archive(kind, id){
    const map = KIND_LIST[kind];
    if(!map) throw missing('INVALID_REQUEST', '모르는 물건 종류예요');
    const version = versionIn(map[0], map[1], id);
    const d = await authed.post(PATHS.bulk, { action: 'ARCHIVE', items: [{ kind, id, version }] });
    if(!Array.isArray(d) || d.length !== 1 || !isObj(d[0])) throw shapeError();
    if(d[0].ok !== true) throw missing(String(d[0].code || 'INVALID_REQUEST'), '단종하지 못했어요');
    await done();
  }

  /* 진열 순서 — scope: CATEGORY:{코드} · DESK · DESK_PROP. 순서 전체를 보낸다(진열대 줄이 아직 없는 범위는 version 0 — 서버 계약) */
  async function saveShelf(scope, ids){
    const row = (raw().shelves || []).find((s) => isObj(s) && s.scope === scope);
    await done(await authed.put(PATHS.shelf(scope), { version: row ? row.version : 0, order: ids.slice() }));
  }

  async function createCategory(code, c){
    await done(await authed.put(PATHS.category(code), { group: String(c.group).toUpperCase(), label: c.label, icon: c.icon, bone: c.bone }));
  }
  async function renameCategory(code, c){
    await done(await authed.put(PATHS.category(code), { version: versionIn('categories', 'code', code), label: c.label, icon: c.icon }));
  }
  async function resetCategory(code){
    await done(await authed.post(PATHS.categoryReset(code) + '?version=' + enc(versionIn('categories', 'code', code))));
  }
  async function deleteCategory(code){
    await done(await authed.del(PATHS.category(code) + '?version=' + enc(versionIn('categories', 'code', code))));
  }

  const unlockRow = (kind, key) => (raw().unlocks || []).find((u) => isObj(u) && u.kind === kind && u.key === key) || null;
  function unlockOf(kind, key){
    const u = unlockRow(kind, key);
    return u ? { level: u.level, label: u.label, version: u.version } : null;
  }
  /* 해금 레벨 — 줄이 있으면 고치기(version) · 없으면 만들기(서버 PUT 은 version 이 없으면 만든다) */
  async function saveUnlock(kind, key, level, label){
    const u = unlockRow(kind, key);
    await done(await put(PATHS.unlock(kind, key), { level, label }, u ? u.version : null));
  }

  /* 실패 알림 한 벌 — 이 기능 표(admin-api.js ERRORS) · 공통 표는 번호로, 판이 달라졌으면 다시 받고 알린다, 그 밖은 siteCode(파일 올리기 실패는 E-ADM-06) */
  async function reportFail(err, site){
    const notice = (err && err.stage === 'asset') ? SITE_NOTICE.asset : SITE_NOTICE[site];
    const kind = deps.adminApi.notifyFail(err, deps.apiErrors, () => notice(deps.notifyError, err));
    if(kind === 'refetch'){ await catalog.load(); deps.toast('다른 곳에서 바꾼 내용을 받아왔어요'); }
    return kind;
  }

  /* 진열 순서 저장 + 실패 알림 — 서버가 받았으면 true. 아니면 번호로 알리고 false(부르는 쪽은 화면 순서를 바꾸지 않는다) */
  async function saveShelfOrReport(scope, ids){
    try{ await saveShelf(scope, ids); return true; }
    catch(e){ await reportFail(e, 'shelf'); return false; }
  }
  /* 공개 + 실패 알림 — 요청째 실패(옛 서버의 404 · 400 포함)는 번호로 알리고 null. 줄 실패는 그 code 로(같은 code 는 한 번) 알리고 안 된 줄을 돌려준다 */
  async function publishOrReport(items){
    let rows;
    try{ rows = await publish(items); }
    catch(e){ await reportFail(e, 'publish'); return null; }
    const bad = rows.filter((r) => !r.ok), seen = new Set();
    for(const r of bad){
      if(seen.has(r.code)) continue;
      seen.add(r.code);
      await reportFail(missing(r.code, '공개하지 못했어요'), 'publish');
    }
    return bad;
  }
  /* 이 PC 에만 있는 파츠(코드로 추가 — 서버 카탈로그에 없다)를 앱 관리자가 고치려 할 때 — 서버를 부르지 않고 번호로 알린다 */
  const notifyLocalOnly = () => deps.notifyError('E-ADM-12', null);
  const reload = () => catalog.load();

  return { reload, partFieldsOf, notifyLocalOnly, saveShelfOrReport, savePart, saveDesk, saveDeskProp, listDrafts, publish, publishOrReport, archive, saveShelf, createCategory, renameCategory, resetCategory, deleteCategory, saveUnlock, unlockOf, reportFail };
}

const api = { createCatalogAdminApi, SITE_NOTICE, PATHS, LISTING_STATE, PART_FIELDS, DESK_FIELDS, PROP_FIELDS, partFieldsOf, partBody, deskBody, propBody, accessOf };
if(typeof window !== 'undefined') window.TwCatalogAdminApi = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
