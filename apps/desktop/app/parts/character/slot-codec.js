/* slot-codec.js — 🧬 캐릭터 한 칸 ↔ 서버 def 바꾸기 (검사 sim-slot-codec.js)
   책임: 화면이 들고 있는 캐릭터 저장 모양(그림은 dataURL · GLB 는 base64)을 서버 def(그림 · GLB 는 우리 Storage 주소)로, 그 반대로 바꾼다.
     올리는 그림은 «종류_내용해시» 이름이라 같은 그림은 같은 파일(다시 올리지 않음)이고, 올린 주소는 이 PC 의 올리기 캐시(tw.slotGlbUrls · 얼굴은 room-sync)에 기억한다.
     이 캐시는 «이 PC 와 서버를 맞추는 사본» 이 아니라 올리기 중복 막기용이다 — 지워져도 다시 올릴 뿐 값은 서버가 원본이다.
   어디서 왔나: slot-sync.js(0.12 의 기기 간 동기화)에서 변환 부분만 떼었다 — 맞추기 · 충돌 · 백업 · 연동 화면은 서버 원본으로 걷었다. 본문은 그대로.
   deps: glbUploadCache(shared/upload-cache.js) · _quickHash · _storageFaceUrlOne · slotToObj · uploadGlb(key, b64) → { ok, url } (내 Storage 폴더에 올리기 — 폴더는 firebase-init 이 로그인 세션에서 읽는다) ·
         storageBucket() — 이 앱의 Storage 버킷(firebase-config.js) · storageFolder() — 서버가 준 내 Storage 폴더 | null(모름) · diagNote(line) — 진단 기록 한 줄
   내보냄: createSlotCodec(deps) → { FETCH_POOL · SLOT_IMG_FIELDS · SLOT_JSON_MAX · SLOT_GLB_CACHE_KEY · _slotGlbCacheLoad · _slotGlbCacheSave · _slotToServerObj · _slotFromServerObj · _ownDefUrls }
     순수(TwSlotCodec 위): userFileOf(url) · refOf(url, me) · foreignRefs(def, me) — «이 주소가 내 Storage 경로인가» 한 곳
   ⚠️ 서버 def 크기 상한은 150000자(SLOT_JSON_MAX) — 부르는 쪽(closet.js)이 JSON 길이로 먼저 본다.
   ⚠️ 서버는 def 의 Storage 주소를 «users/{내 코드}/» 와 «users/{내 storageFolder}/» 만 받는다(AVATAR_DEF_INVALID · NOT_OWN_PATH — 남의 파일을 지우지 않게). 불러온 캐릭터 코드 · 예전 코드의
     그림은 남의 경로라, 올리기 직전(_ownDefUrls)에 받아서 내 폴더로 다시 올린다. 못 옮기면 던진다(PIC_REHOST) — 지우거나 빼고 보내지 않는다.
   classic script — window.TwSlotCodec. 전역 fetch · localStorage · atob/btoa 를 쓴다. */
(function(){

/* 얼굴 계열 필드 ↔ Storage 키. 방 입장(ensureRoomFaceUrls)과 **같은 키**여야 같은 파일이 된다. */
const SLOT_IMG_FIELDS = [
  ['face','face'], ['blink','blink'],
  ['animalBody','aBody'], ['animalEarPaintL','aEarL'], ['animalEarPaintR','aEarR'],
  ['animalEarBlinkL','aEarLB'], ['animalEarBlinkR','aEarRB'], ['animalBlink','aBlink'],
];

/* ── 내 Storage 경로 판단(순수) ── */
const STORAGE_HOST = 'firebasestorage.googleapis.com';
const STORAGE_PATH_RE = /^\/v0\/b\/([^/]+)\/o\/([^/]+)$/;
const USER_PATH_RE = /^users\/([^/]+)\/(.+)$/;
const URL_MAX = 2000;
/* 다시 올릴 때의 이름 머리(«머리_내용해시») — 처음 올리던 자리와 같은 머리라 같은 그림이면 같은 파일이 된다. 표에 없는 칸은 그림 'pic' · GLB 'glb' */
const REHOST_KEY = Object.freeze(Object.assign({ thumbUrl: 'thumb', commGlbUrl: 'comm', deskGlbUrl: 'desk', glbUrl: 'item' },
  ...SLOT_IMG_FIELDS.map(([f, k]) => ({ [f + 'Url']: k }))));

/* Storage 다운로드 URL → { bucket, owner, name, media } — 우리 Storage 의 users/{코드}/ 파일이 아니면 null(판단 대상이 아님) */
function userFileOf(v){
  if(typeof v !== 'string' || v.length > URL_MAX || !/^https:\/\//i.test(v)) return null;
  let u; try{ u = new URL(v); }catch(_){ return null; }
  if(u.hostname !== STORAGE_HOST || u.port || u.username || u.password) return null;
  const m = STORAGE_PATH_RE.exec(u.pathname); if(!m) return null;
  let p; try{ p = decodeURIComponent(m[2]); }catch(_){ return null; }
  const o = USER_PATH_RE.exec(p); if(!o) return null;
  return { bucket: m[1], owner: o[1], name: o[2], media: u.searchParams.get('alt') === 'media' };
}
/* me = { code: 내 코드(로그인 때 서버가 준 값), folder: 내 storageFolder | null(모름), bucket: 이 앱 버킷 } — 서버는 두 폴더를 다 내 것으로 받는다(0.13 · 0.14 앱 호환) →
   null(users/ 파일 아님 — 손대지 않음) · 'mine' · 'foreign'(내 버킷의 남의 경로 — 받아서 다시 올릴 수 있음) · 'blocked'(다른 버킷 · 받기 주소가 아님 — 받지 않는다) */
function refOf(v, me){
  const f = userFileOf(v); if(!f) return null;
  if(f.bucket !== me.bucket) return 'blocked';
  if(f.owner === me.code || (me.folder && f.owner === me.folder)) return 'mine';
  return f.media ? 'foreign' : 'blocked';
}
/* def 안의 남의 경로 주소 전부 → [{ at:[키…], field:'a.b', url, state, kind:'img'|'glb', key }]. 내 코드 · 버킷을 모르면 null(모름 — 가리지 않는다) */
function foreignRefs(def, me){
  if(!me || typeof me.code !== 'string' || !me.code || typeof me.bucket !== 'string' || !me.bucket) return null;
  const out = [];
  const walk = (v, at) => {
    if(typeof v === 'string'){
      const st = refOf(v, me);
      if(st !== 'foreign' && st !== 'blocked') return;
      const last = String(at[at.length - 1]);
      const kind = /\.glb$/i.test(userFileOf(v).name) ? 'glb' : 'img';
      out.push({ at: at.slice(), field: at.join('.'), url: v, state: st, kind, key: REHOST_KEY[last] || (kind === 'glb' ? 'glb' : 'pic') });
      return;
    }
    if(!v || typeof v !== 'object') return;
    if(Array.isArray(v)){ v.forEach((x, i) => walk(x, at.concat([i]))); return; }
    for(const k of Object.keys(v)) walk(v[k], at.concat([k]));
  };
  walk(def, []);
  return out;
}
const rehostErr = (msg, fields, cause) => Object.assign(new Error(msg), { code: 'PIC_REHOST', fields, cause });

function createSlotCodec(deps){
const glbUploadCache = deps.glbUploadCache;   // 업로드 캐시 상한 규칙(shared/upload-cache.js)
const _quickHash = deps._quickHash;
const _storageFaceUrlOne = deps._storageFaceUrlOne;
const slotToObj = deps.slotToObj;
const uploadGlb = deps.uploadGlb;
const storageBucket = deps.storageBucket;
const storageFolder = deps.storageFolder;
const diagNote = deps.diagNote;
const SLOT_GLB_CACHE_KEY = 'tw.slotGlbUrls';
const SLOT_JSON_MAX = 150000;                // 서버 def 상한(글자 수) — 서버 규격과 같은 값
const FETCH_TIMEOUT_MS = 20000;              // 그림 · GLB 내려받기 — 이만큼 한 바이트도 안 오면 끊는다(옷장 서버 일은 한 줄이라 멈춘 받기가 쓰기 · 옮기기를 묶지 않게 · 느리게라도 오는 큰 GLB 는 끊지 않는다)
const FETCH_POOL = 4;                        // 한꺼번에 받는 수 — 다 같이 받으면 느린 망에서 모두가 같이 시간 상한에 걸려 어느 칸도 못 받는다
/* 받기 줄 — FETCH_POOL 개까지만 동시에, 나머지는 부른 차례대로 기다린다(먼저 부른 칸이 먼저). 시간 상한은 차례가 와서 받기 시작할 때부터 잰다 */
let poolActive = 0;
const poolWait = [];
function pooled(job){
  return new Promise((resolve, reject) => {
    const go = () => {
      poolActive++;
      Promise.resolve().then(job).then(resolve, reject).finally(() => { poolActive--; const next = poolWait.shift(); if(next) next(); });
    };
    if(poolActive < FETCH_POOL) go(); else poolWait.push(go);
  });
}
/* ── GLB 한 덩이 → Storage URL. 얼굴과 같은 «종류_내용해시» 이름 + localStorage 캐시. ── */
function _slotGlbCacheLoad(){
  let st = {}; try{ st = JSON.parse(localStorage.getItem(SLOT_GLB_CACHE_KEY) || '{}'); }catch(_){}
  if(!st || typeof st !== 'object') st = {};
  return glbUploadCache.trim(st, glbUploadCache.GLB_CACHE_MAX);   // 상한 규칙은 shared/upload-cache.js 한 곳
}
/* 저장 직전에 지금 저장본과 합친다 — 슬롯 올리기 · 보관함이 각자 사본을 들고 있다가 앞의 것을 지우던 길. */
function _slotGlbCacheSave(st){
  try{
    let cur = {}; try{ cur = JSON.parse(localStorage.getItem(SLOT_GLB_CACHE_KEY) || '{}'); }catch(_){}
    const out = glbUploadCache.trim(glbUploadCache.merge(cur, st), glbUploadCache.GLB_CACHE_MAX);
    localStorage.setItem(SLOT_GLB_CACHE_KEY, JSON.stringify(out));
  }catch(_){}
}
async function _storageGlbUrlOne(uid, st, key, b64){
  if(typeof b64 !== 'string' || !b64) return null;
  const h = _quickHash(b64);
  const ck = key + ':' + h;
  if(st[ck]){ glbUploadCache.touch(st, ck); return st[ck]; }
  const r = await glbUploadCache.once('glb/' + uid + '/' + ck, ()=>uploadGlb(key + '_' + h, b64));
  if(r && r.ok){ st[ck] = r.url; return r.url; }
  return null;
}
/* 받기 줄에서 한 파일 — 바이트가 FETCH_TIMEOUT_MS 동안 하나도 안 오면 끊는다(전체 시간이 아니라 멈춤을 잰다). @return { buf, type } */
function _fetchBytes(url){
  return pooled(async () => {
    const ctl = new AbortController();
    /* 다음 바이트를 FETCH_TIMEOUT_MS 기다리는 약속 — 그동안 안 오면 끊는다(받기마다 새로 건다) */
    const stall = () => { const sg = AbortSignal.timeout(FETCH_TIMEOUT_MS); const p = new Promise((_, rej) => sg.addEventListener('abort', () => rej(new Error('받기가 멈춤')), { once: true })); p.catch(() => {}); return p; };
    const step = (p) => Promise.race([p, stall()]).catch((e) => { ctl.abort(); throw e; });
    const res = await step(fetch(url, { signal: ctl.signal }));
    if(!res.ok) throw new Error('HTTP ' + res.status);
    let type = '';
    try{ type = (res.headers && res.headers.get && res.headers.get('content-type')) || ''; }catch(_){}
    if(!res.body) return { buf: new Uint8Array(await step(res.arrayBuffer())), type };   // 본문 흐름이 없는 답(빈 본문 · 검사용 가짜)
    const rd = res.body.getReader(), parts = [];
    let n = 0;
    for(;;){
      const { done, value } = await step(rd.read());
      if(done) break;
      parts.push(value); n += value.length;
    }
    const buf = new Uint8Array(n);
    let o = 0; for(const p of parts){ buf.set(p, o); o += p.length; }
    return { buf, type };
  });
}
/* URL → base64 (GLB 되받기). Storage 는 CORS 허용이라 fetch 가 통한다(말랑이 선물이 같은 길). */
async function _fetchB64(url){
  const { buf } = await _fetchBytes(url);
  let s = '';
  for(let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(s);
}
/* URL → PNG dataURL(얼굴 되받기). 방 얼굴과 같은 CORS 로더 — crossOrigin 없이 그리면 캔버스가 오염된다. */
/* URL → dataURL. **바이트를 그대로 옮긴다 — 캔버스를 거치지 않는다.**
   ⚠️ [2026-09-18 · 제보 3-7 (다)] 예전엔 `_roomFaceUrlToCanvas` 로 한 번 그렸다가 다시 뽑았다.
     그 자리가 512 로 고정돼 있어서 512 가 아닌 텍스처가 잘리거나 구석에 몰린 채 **로컬에 저장**됐다.
     받아오는 길에서 그림이 바뀌면 안 된다 — 서버에 있는 것을 그대로 가져오는 게 이 함수의 일이다.
   ★ 다시 인코딩하지 않으니 화질이 안 깎이고 더 빠르다(GLB 를 가져오는 `_fetchB64` 와 같은 방식).
   ⚠️ 실패는 예전처럼 **던진다** — `_slotFromServerObj` 가 그걸 보고 이번 채택을 접는다. */
async function _fetchImgDataUrl(url){
  let { buf, type } = await _fetchBytes(url);
  type = /^image\//.test(type) ? type.split(';')[0].trim() : 'image/png';
  let s = '';
  for(let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return 'data:' + type + ';base64,' + btoa(s);
}
/* def 안의 남의 경로 주소를 내 경로로 다시 올린 사본 — 없으면 def 그대로. 하나라도 못 옮기면 PIC_REHOST 로 던진다.
   «원본 주소 → 새 주소» 는 올리기 캐시(src:원본해시 — 그림은 faceSt · GLB 는 glbSt)에 둔다: 화면 칸은 원본 주소를 그대로 들고 있어 저장마다 다시 만나기 때문.
   캐시 값도 지금 내 경로일 때만 쓴다(코드가 바뀐 계정의 캐시가 옛 코드 주소를 들고 있을 수 있다). 올리기는 캐시 없이(빈 st) — 얼굴 캐시의 옛 코드 주소를 받지 않게. */
async function _ownDefUrls(uid, def, faceSt, glbSt){
  const me = { code: uid, folder: storageFolder(), bucket: storageBucket() };
  const refs = foreignRefs(def, me);
  if(!refs) throw rehostErr('내 코드나 저장소를 몰라 그림 주소를 가리지 못했어요', []);
  if(!refs.length) return def;
  const fields = refs.map(r => r.field);
  const fail = (msg, cause) => {
    diagNote('[옷장] 남의 경로 그림을 내 경로로 못 옮김 — ' + refs.length + '개 (' + fields.join(', ') + ')');
    return rehostErr(msg, fields, cause);
  };
  if(refs.some(r => r.state === 'blocked')) throw fail('받을 수 없는 그림 주소가 있어요');
  const out = JSON.parse(JSON.stringify(def));
  let sent = 0;
  for(const r of refs){
    const st = r.kind === 'glb' ? glbSt : faceSt;
    const ck = 'src:' + _quickHash(r.url);
    let url = st[ck];
    if(url && refOf(url, me) === 'mine') glbUploadCache.touch(st, ck);
    else{
      let err = null;
      try{
        url = r.kind === 'glb' ? await _storageGlbUrlOne(uid, {}, r.key, await _fetchB64(r.url))
                               : await _storageFaceUrlOne(uid, {}, r.key, await _fetchImgDataUrl(r.url));
      }catch(e){ url = null; err = e; }
      if(!url || refOf(url, me) !== 'mine') throw fail('그림을 내 경로로 옮기지 못했어요', err);
      st[ck] = url;
      sent++;
    }
    let o = out;
    for(let i = 0; i < r.at.length - 1; i++) o = o[r.at[i]];
    o[r.at[r.at.length - 1]] = url;
  }
  if(sent) diagNote('[옷장] 남의 경로 그림을 내 경로로 옮김 — ' + sent + '개 올림 · ' + refs.length + '칸 (' + fields.join(', ') + ')');
  return out;
}
/* 로컬 저장본 한 칸(dataURL·base64 포함) → 서버용(URL 만). 하나라도 못 올리면 null — 얼굴 없는
   캐릭터를 올려 다른 기기에서 «피부색만 보임»을 만드는 것보다 이번 push 를 접는 쪽이 낫다.
   남의 경로 주소를 내 경로로 못 옮기면 던진다(PIC_REHOST — _ownDefUrls). */
async function _slotToServerObj(uid, o, faceSt, glbSt){
  if(!o) return null;
  const out = Object.assign({}, o);
  delete out.thumb; delete out._imgBroken; delete out.thumbUrl;
  /* 🖼️ 섬네일(개정 37) — 보관함은 서버 표현만 들고 있어서 슬롯 섬네일을 그리려면 URL 이 있어야 한다.
     얼굴과 달리 **못 올려도 push 를 접지 않는다**(없어도 캐릭터는 멀쩡하다 · 보관함은 얼굴로 대신 그린다).
     새로 찍은 섬네일(dataURL)이 있으면 그것을, 없으면 받아 둔 URL 을 그대로 싣는다. */
  if(typeof o.thumb === 'string' && o.thumb.startsWith('data:')){
    let tu = null; try{ tu = await _storageFaceUrlOne(uid, faceSt, 'thumb', o.thumb); }catch(_){ tu = null; }
    if(tu) out.thumbUrl = tu;
    else if(typeof o.thumbUrl === 'string' && /^https?:\/\//i.test(o.thumbUrl)) out.thumbUrl = o.thumbUrl;
  } else if(typeof o.thumbUrl === 'string' && /^https?:\/\//i.test(o.thumbUrl)) out.thumbUrl = o.thumbUrl;
  for(const [field, key] of SLOT_IMG_FIELDS){
    const v = o[field];
    delete out[field];
    if(typeof v !== 'string' || !v) continue;
    if(!v.startsWith('data:')){ out[field + 'Url'] = v; continue; }   // 이미 URL 인 값은 그대로
    const url = await _storageFaceUrlOne(uid, faceSt, key, v);
    if(!url) return null;
    out[field + 'Url'] = url;
  }
  if(typeof o.commGlb === 'string' && o.commGlb){
    delete out.commGlb;
    const url = await _storageGlbUrlOne(uid, glbSt, 'comm', o.commGlb);
    if(!url) return null;
    out.commGlbUrl = url;
  }
  if(typeof o.deskGlb === 'string' && o.deskGlb){
    delete out.deskGlb;
    const url = await _storageGlbUrlOne(uid, glbSt, 'desk', o.deskGlb);
    if(!url) return null;
    out.deskGlbUrl = url;
  }
  if(o.customItems && typeof o.customItems === 'object'){
    const ci = {};
    for(const id in o.customItems){
      const it = o.customItems[id]; if(!it) continue;
      const rec = Object.assign({}, it);
      if(typeof it.glb === 'string' && it.glb){
        delete rec.glb;
        const url = await _storageGlbUrlOne(uid, glbSt, 'item', it.glb);
        if(!url) return null;
        rec.glbUrl = url;
      }
      ci[id] = rec;
    }
    out.customItems = ci;
  }
  /* 파츠 그림(xf.pic)에 dataURL 이 남아 있으면 뺀다 — 방 전송(serializeDefForNetwork)과 같은 안전망.
     그림은 이 기기 화면엔 그대로 있고, 다음 저장에서 업로드가 되면 URL 로 실린다. */
  if(out.equippedParts){
    try{
      const eq = JSON.parse(JSON.stringify(out.equippedParts));
      const walk = v => {
        if(!v || typeof v !== 'object') return;
        if(Array.isArray(v)){ v.forEach(walk); return; }
        if(typeof v.pic === 'string' && v.pic.startsWith('data:')) delete v.pic;
        for(const k in v) walk(v[k]);
      };
      walk(eq); out.equippedParts = eq;
    }catch(_){}
  }
  // 👂 귀 그림도 같다 — 올리기 전 dataURL 이면 빼고(방 전송 serializeDefForNetwork 와 같은 규칙), 다음 저장에서 URL 로 실린다
  ['earPicL','earPicR'].forEach(k=>{ if(typeof out[k]==='string' && out[k].startsWith('data:')) delete out[k]; });
  return _ownDefUrls(uid, out, faceSt, glbSt);
}
/* 서버용 한 칸 → 로컬 저장본(dataURL·base64). loadSlots 가 읽는 모양 그대로 — 그래서 loadSlots 는
   서버 형식을 몰라도 된다. 얼굴·감은눈은 필수라 못 받으면 던진다(호출부가 이번 적용을 접는다).
   그림 · GLB 는 한꺼번에 부른다(Promise.all · 실제 받기는 받기 줄 FETCH_POOL 개씩) — 하나라도 못 받으면 이 칸 전체가 던진다(반쯤 받은 칸을 앉히지 않는다). */
async function _slotFromServerObj(so){
  if(!so) return null;
  const out = Object.assign({}, so);
  const jobs = [];
  for(const [field] of SLOT_IMG_FIELDS){
    const u = so[field + 'Url'];
    delete out[field + 'Url'];
    if(typeof u !== 'string' || !u) continue;
    jobs.push(_fetchImgDataUrl(u).then(v => { out[field] = v; }));
  }
  if(typeof so.commGlbUrl === 'string'){ delete out.commGlbUrl; jobs.push(_fetchB64(so.commGlbUrl).then(v => { out.commGlb = v; })); }
  if(typeof so.deskGlbUrl === 'string'){ delete out.deskGlbUrl; jobs.push(_fetchB64(so.deskGlbUrl).then(v => { out.deskGlb = v; })); }
  if(so.customItems && typeof so.customItems === 'object'){
    const ci = {};
    for(const id in so.customItems){
      const it = so.customItems[id]; if(!it) continue;
      const rec = Object.assign({}, it);
      if(typeof it.glbUrl === 'string'){ delete rec.glbUrl; jobs.push(_fetchB64(it.glbUrl).then(v => { rec.glb = v; })); }
      ci[id] = rec;
    }
    out.customItems = ci;
  }
  await Promise.all(jobs);
  if(typeof out.face !== 'string' || typeof out.blink !== 'string') throw new Error('얼굴·감은눈 URL 이 없음');
  out.thumb = null;
  /* slotToObj 를 한 번 지나 **saveSlots 와 같은 키 순서**로 만든다 — 다음 saveSlots 의 문자열 비교가
     «안 바뀜»으로 떨어져야 받은 것을 도로 올리지 않는다. */
  return slotToObj(out);
}

return {
  FETCH_POOL,
  SLOT_GLB_CACHE_KEY,
  SLOT_IMG_FIELDS,
  SLOT_JSON_MAX,
  _slotFromServerObj,
  _slotGlbCacheLoad,
  _slotGlbCacheSave,
  _slotToServerObj,
  _ownDefUrls,
};
}

const api = { createSlotCodec, userFileOf, refOf, foreignRefs, SLOT_IMG_FIELDS };
if(typeof window !== 'undefined') window.TwSlotCodec = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
