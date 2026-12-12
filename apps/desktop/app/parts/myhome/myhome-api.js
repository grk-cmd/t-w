/* myhome-api.js — 🏠 마이홈 api provider (검사 sim-myhome-api.js)
   책임: 내 마이홈 읽기(GET /v2/me/myhome — 페이지 + 바탕화면) · 남의 마이홈(GET /v2/myhomes/{userCode}) · 내 책장(GET /v2/me/myhome/bookshelf) · 남의 공개 책(GET /v2/myhomes/{userCode}/bookshelf) ·
     페이지 칸 저장(PATCH /v2/me/myhome) · 디자인 저장(PUT …/design) · 프리셋 한 칸 저장 · 적용(PUT · POST …/presets/{i}) · 바탕화면 저장(PUT …/desktop) · 책장 저장(PUT …/bookshelf) · 그림 올리기(Storage 내 폴더에 바로 — shared/own-image.js `myhome`).
     서버 모양(스티커 목록 · image · 프리셋 withImage · 책 width/titleColor/public/image/addedAt ISO)을 화면 모양(스티커 {sid:…} · img · img:true · w/tcolor/pub/img/at ms)으로 맞추는 곳은 여기뿐이다.
   신원: 늘 토큰의 «나» — 본문에 내 코드 · 이름 · 시각을 싣지 않는다. 경로의 코드는 구경하는 집(데이터 주소)일 뿐.
   deps: authed — 로그인 API 통로(TwApi.authed — get(path, { auth, onOwner }) · post · put · patch(…, { expectOwner, rawType }) → Promise<data>)
         ownImage — TwOwnImage(shared/own-image.js — upload(kind, img, { expectOwner }) → 다운로드 주소 · 그림을 Storage 내 폴더에 바로)
         imageBytes — TwImageBytes(shared/image-bytes.js)
         warn(...a)(진단 로그)
   내보냄: createMyHomeApi(deps) → {
     fetchMine() → { page, pageVersion, desktop, desktopVersion } — 빈 홈도 빈 값으로(던지지 않음). 못 읽으면 던진다. 내 홈 읽기만 토큰 주인을 기억한다.
     fetchOf(userCode) → { page(프리셋 없음), desktop } — 주인 기억을 안 바꾼다.
     fetchBookshelf() → { books, version } · fetchBookshelfOf(userCode) → { books }(공개한 책만)
     patchPage(version, fields) → Promise<version> — fields 에 있는 칸만 싣는다(지우기는 null · stickers 는 {sid:…} 통째 → 그리는 순서 목록 · clearTheme:true 는 theme:null)
     putDesign(version, { theme, presets, presetCur, bg? }) → Promise<version> — bg 열쇠가 있을 때만 싣는다 · 프리셋의 페이지 몫은 싣지 않는다
     putPreset(version, i, preset) → Promise<version> — 프리셋 한 칸(PUT …/presets/{i} · 몫 page 는 있을 때만)
     applyPreset(version, i) → Promise<{ page, version }> — 칸을 서버가 한 번에 적용(POST …/presets/{i}/apply · 테마 · 바깥 배경 · 고른 칸 · 몫이 있으면 사진 · 스티커)
     putDesktop(version, { bg, hideFolders, folderPos }) → Promise<version> — 통째
     putBookshelf(version, books) → Promise<{ books, version }> — 통째(순서 = 목록 순서)
     uploadImage(dataUrl) → Promise<url> — png · webp · jpeg · 8MB 이하. 아니면 요청 없이 IMAGE_UPLOAD 로 던진다.
     reset() — 읽은 토큰 주인 기억을 비운다
   }
     순수: homeOf · pageOf · stickersOf · stickersBody · presetsOf · presetsBody · desktopOf · desktopBody · booksOf · booksBody · failOf · ERRORS · KIND · PATHS · LIMITS (TwMyHomeApi 위)
   ⚠️ 쓰기는 «읽은 토큰의 주인» 과 묶는다(expectOwner) — 읽은 적이 없으면 NOT_RECEIVED 로 요청 0. 계정이 바뀌면 OWNER_CHANGED(요청 0).
   ⚠️ 저장 본문 어디에도 data: 그림을 싣지 않는다 — 있으면 요청 없이 IMAGE_UPLOAD. 먼저 uploadImage 로 올려 받은 주소만 싣는다.
   ⚠️ 409 CONCURRENT_UPDATE 에 여기서 다시 받아 한 번 더 보내지 않는다 — 판(version)은 상태 주인이 들고 넘긴다.
   검사: checks/sim-myhome-api.js */
(function(){
'use strict';

const enc = encodeURIComponent;
const PATHS = Object.freeze({
  mine: '/v2/me/myhome',
  of: (userCode) => '/v2/myhomes/' + enc(userCode),
  design: '/v2/me/myhome/design',
  desktop: '/v2/me/myhome/desktop',
  bookshelf: '/v2/me/myhome/bookshelf',
  bookshelfOf: (userCode) => '/v2/myhomes/' + enc(userCode) + '/bookshelf',
  preset: (i) => '/v2/me/myhome/presets/' + i,
  presetApply: (i) => '/v2/me/myhome/presets/' + i + '/apply',
});
/* 서버 상한과 같은 값 — 업무 상한(스티커 5 · 책 50)은 앱이 먼저 막고, 옛 홈은 그대로 보낸다 */
const LIMITS = Object.freeze({ STICKERS: 5, BOOKS: 50, PRESETS: 3, FOLDERS: 12, IMAGE_BYTES: 8 * 1024 * 1024 });
const IMAGE_TYPES = Object.freeze(['image/png', 'image/webp', 'image/jpeg']);
const NOT_RECEIVED_CODE = 'NOT_RECEIVED';
const IMAGE_UPLOAD_CODE = 'IMAGE_UPLOAD';
const CONCURRENT_CODE = 'CONCURRENT_UPDATE';

/* 서버 코드 → 화면이 할 일의 갈래(TwApiErrors.translate 에 넘기는 기능 표 — 공통 표보다 먼저 본다).
   guide = 안내(앱 문구 · 번호 없음) · missing = 그 사람이 없음(번호 없음) · site = 그 자리의 E-MH 번호 · stale = 조용히 버림
   (PREMIUM_REQUIRED 는 공통 E-NET-03 · 409 는 conflict) */
const KIND = Object.freeze({ GUIDE: 'guide', MISSING: 'missing', SITE: 'site', STALE: 'stale', CONFLICT: 'conflict', COMMON: 'common' });
const row = (kind) => Object.freeze({ action: kind, notice: null });
const ERRORS = Object.freeze({
  MYHOME_STICKER_FULL: row(KIND.GUIDE), MYHOME_BOOKSHELF_FULL: row(KIND.GUIDE), MYHOME_INVALID_BGM: row(KIND.GUIDE),
  USER_NOT_FOUND: row(KIND.MISSING),
  MYHOME_TEXT_TOO_LONG: row(KIND.SITE), MYHOME_INVALID_IMAGE_URL: row(KIND.SITE), MYHOME_INVALID_LINK: row(KIND.SITE),
  MYHOME_INVALID_THEME: row(KIND.SITE), MYHOME_INVALID_FOLDER_POS: row(KIND.SITE), MYHOME_INVALID_IMAGE: row(KIND.SITE),
  MYHOME_PRESET_EMPTY: row(KIND.SITE),
  INVALID_REQUEST: row(KIND.SITE), IMAGE_UPLOAD: row(KIND.SITE), SHAPE: row(KIND.SITE),
  OWNER_CHANGED: row(KIND.STALE), NOT_RECEIVED: row(KIND.STALE),
});

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
const str = (v) => (typeof v === 'string' ? v : '');
const nonEmpty = (v) => typeof v === 'string' && v.length > 0;
const fin = (v) => typeof v === 'number' && isFinite(v);
const cnt = (v) => typeof v === 'number' && isFinite(v) && v >= 0 && Math.floor(v) === v;
const shapeError = () => Object.assign(new Error('응답 모양이 달라요'), { code: 'SHAPE' });
const codeError = (code, message) => Object.assign(new Error(message || code), { code });
const msOf = (iso) => { const t = Date.parse(iso); return isFinite(t) ? t : 0; };
const hasData = (body) => JSON.stringify(body).indexOf('"data:') >= 0;

/* 실패 하나 → { kind, code, message }. 기능 표 → 그 갈래 · 409 → conflict · 공통 code → common · 그 밖(닿지 못함 · 모르는 code) → site */
function failOf(err, errs){
  const t = errs.translate(err, ERRORS);
  let kind;
  if(own(ERRORS, t.code)) kind = t.action;
  else if(t.code === CONCURRENT_CODE) kind = KIND.CONFLICT;
  else if(own(errs.COMMON, t.code)) kind = KIND.COMMON;
  else kind = KIND.SITE;
  return { kind, code: t.code, message: str(err && err.message) };
}

/* 서버 배경 { color } | { img } | null → 화면 같은 모양. 둘 다 없으면 null */
function bgOf(b){
  if(!isObj(b)) return null;
  if(nonEmpty(b.img)) return { img: b.img };
  if(nonEmpty(b.color)) return { color: b.color };
  return null;
}
/* 화면 배경 → 서버 본문 배경(없으면 null). 바탕화면의 http:// 그림은 https:// 로 바꿔 보낸다(서버는 https 만) */
function bgBody(b, desktop){
  if(!isObj(b)) return null;
  if(nonEmpty(b.img)) return { img: desktop ? b.img.replace(/^http:\/\//i, 'https://') : b.img };
  if(nonEmpty(b.color)) return { color: b.color };
  return null;
}

/* 서버 스티커 목록 → 화면 { sid: { img, link?, x?, … } }(목록 차례 = 그리는 순서). 깨진 줄은 뺀다 */
function stickersOf(list){
  const out = {};
  if(!Array.isArray(list)) return out;
  for(const s of list){
    if(!isObj(s) || !nonEmpty(s.id) || !nonEmpty(s.image)) continue;
    const o = { img: s.image };
    if(nonEmpty(s.link)) o.link = s.link;
    for(const k of ['x', 'y', 'w', 'h', 'size', 'rot', 'z']) if(fin(s[k])) o[k] = s[k];
    if(s.locked === true) o.locked = true;
    if(nonEmpty(s.anim)) o.anim = s.anim;
    if(nonEmpty(s.animSpeed)) o.animSpeed = s.animSpeed;
    out[s.id] = o;
  }
  return out;
}
/* 그리는 순서(뒤 → 앞) — z 가 없으면 키 차례 자리를 z 로 친다(myhome-sticker-rules.orderedIds 와 같은 규칙) */
function stickerOrder(map){
  const ids = Object.keys(map || {});
  const zOf = (id, i) => { const z = map[id] && map[id].z; return fin(z) ? z : i - ids.length; };
  return ids.map((id, i) => ({ id, i, z: zOf(id, i) })).sort((a, b) => (a.z - b.z) || (a.i - b.i)).map((o) => o.id);
}
/* 화면 스티커 → 서버 본문 목록(그리는 순서) — 칸이 없는 값은 싣지 않는다 · z 는 받은 값 그대로 */
function stickersBody(map){
  const out = [];
  for(const id of stickerOrder(map)){
    const s = map[id];
    if(!isObj(s)) continue;
    const o = { id, image: str(s.img) };
    if(nonEmpty(s.link)) o.link = s.link;
    for(const k of ['x', 'y', 'w', 'h', 'size', 'rot', 'z']) if(fin(s[k])) o[k] = s[k];
    o.locked = s.locked === true;
    if(nonEmpty(s.anim)) o.anim = s.anim;
    if(nonEmpty(s.animSpeed)) o.animSpeed = s.animSpeed;
    out.push(o);
  }
  return out;
}

/* 서버 프리셋 [{ name, theme, bg, withImage, page? } | null] → 화면 늘 3칸 [{ name, theme, bg, img?, page? } | null]
   page = 칸에 담은 페이지 몫 { avatar: 주소|null, stickers: {sid:…} } — 없으면 «색 · 그림만» 칸 */
function presetsOf(list){
  const out = new Array(LIMITS.PRESETS).fill(null);
  if(!Array.isArray(list)) return out;
  for(let i = 0; i < LIMITS.PRESETS; i++){
    const p = list[i];
    if(!isObj(p)) continue;
    out[i] = { name: str(p.name), theme: isObj(p.theme) ? Object.assign({}, p.theme) : {}, bg: bgOf(p.bg) };
    if(p.withImage === true) out[i].img = true;
    if(isObj(p.page) && Array.isArray(p.page.stickers)) out[i].page = { avatar: nonEmpty(p.page.avatar) ? p.page.avatar : null, stickers: stickersOf(p.page.stickers) };
  }
  return out;
}
/* 화면 프리셋 → 서버 본문 늘 3칸(빈 칸 null) — 페이지 몫(page)은 싣지 않는다: 디자인 PUT 은 몫을 모르고, 칸 디자인이 같으면 서버가 몫을 남긴다 */
function presetsBody(list){
  const out = [];
  for(let i = 0; i < LIMITS.PRESETS; i++){
    const p = Array.isArray(list) || isObj(list) ? list[i] : null;
    if(!isObj(p)){ out.push(null); continue; }
    out.push({ name: str(p.name), theme: isObj(p.theme) ? Object.assign({}, p.theme) : {}, bg: bgBody(p.bg, false), withImage: p.img === true });
  }
  return out;
}

/* 서버 페이지 → 화면 페이지. 모양이 틀리면 undefined. 남의 홈은 프리셋 · 판이 없다 */
function pageOf(p){
  if(!isObj(p) || !Array.isArray(p.stickers)) return undefined;
  const bgm = isObj(p.bgm) && nonEmpty(p.bgm.url) ? { url: p.bgm.url, title: str(p.bgm.title) } : null;
  const hasPresets = Array.isArray(p.presets);
  return {
    avatar: nonEmpty(p.avatar) ? p.avatar : null,
    bio: str(p.bio), postTitle: str(p.postTitle), post: str(p.post),
    bgm, bg: bgOf(p.bg), stickers: stickersOf(p.stickers),
    theme: isObj(p.theme) && Object.keys(p.theme).length ? Object.assign({}, p.theme) : null,
    themePresets: hasPresets ? presetsOf(p.presets) : null,
    themePresetCur: cnt(p.presetCur) ? p.presetCur : null,
  };
}

/* 서버 바탕화면 → 화면 { bg, hideFolders, folderPos }. 모양이 틀리면 undefined */
function desktopOf(d){
  if(!isObj(d) || typeof d.hideFolders !== 'boolean' || !isObj(d.folderPos)) return undefined;
  const folderPos = {};
  for(const id of Object.keys(d.folderPos)){
    const p = d.folderPos[id];
    if(isObj(p) && fin(p.x) && fin(p.y)) folderPos[id] = { x: p.x, y: p.y };
  }
  return { bg: bgOf(d.bg), hideFolders: d.hideFolders, folderPos };
}
/* 화면 바탕화면 → 서버 본문(통째) */
function desktopBody(version, d){
  const o = d || {};
  const folderPos = {};
  const pos = isObj(o.folderPos) ? o.folderPos : {};
  for(const id of Object.keys(pos)) if(isObj(pos[id]) && fin(pos[id].x) && fin(pos[id].y)) folderPos[id] = { x: pos[id].x, y: pos[id].y };
  return { version, bg: bgBody(o.bg, true), hideFolders: o.hideFolders === true, folderPos };
}

/* 서버 홈 → { page, pageVersion?, desktop, desktopVersion? }. 모양이 틀리면 undefined */
function homeOf(d){
  if(!isObj(d)) return undefined;
  const page = pageOf(d.page), desktop = desktopOf(d.desktop);
  if(!page || !desktop) return undefined;
  const out = { page, desktop };
  if(cnt(d.page.version)) out.pageVersion = d.page.version;
  if(isObj(d.desktop) && cnt(d.desktop.version)) out.desktopVersion = d.desktop.version;
  return out;
}

/* 서버 책 한 권 → 화면 책. 깨졌으면 undefined */
function bookOf(b){
  if(!isObj(b) || !nonEmpty(b.id)) return undefined;
  const o = {
    id: b.id, url: str(b.url), title: str(b.title),
    w: b.width === 'thick' ? 'thick' : 'thin', h: b.height === 'long' ? 'long' : 'short',
    color: str(b.color), tcolor: str(b.titleColor), hideTitle: b.hideTitle === true, pub: b.public === true, at: msOf(b.addedAt),
  };
  if(nonEmpty(b.image)) o.img = b.image;
  return o;
}
/* 서버 책 목록 → 화면 책 배열(서버 차례 = 꽂힌 차례). 모양이 틀리면 undefined */
function booksOf(list){
  if(!Array.isArray(list)) return undefined;
  const out = [];
  for(const b of list){ const o = bookOf(b); if(o) out.push(o); }
  return out;
}
/* 화면 책 → 서버 본문 목록(배열 차례 = 순서). 새 책(at 없음)은 addedAt 을 싣지 않는다 — 서버가 지금 시각을 넣는다 */
function booksBody(books){
  const out = [];
  for(const b of books || []){
    if(!isObj(b)) continue;
    const o = { id: str(b.id), title: str(b.title), width: b.w === 'thick' ? 'thick' : 'thin', height: b.h === 'long' ? 'long' : 'short',
      hideTitle: b.hideTitle === true, public: b.pub === true };
    /* 색이 없는 옛 책은 칸을 싣지 않는다 — 서버가 기본 색을 넣는다("" 는 색 모양이 아니라 400) */
    if(nonEmpty(b.color)) o.color = b.color;
    if(nonEmpty(b.tcolor)) o.titleColor = b.tcolor;
    if(nonEmpty(b.url)) o.url = b.url;
    if(nonEmpty(b.img)) o.image = b.img;
    if(fin(b.at) && b.at > 0) o.addedAt = new Date(b.at).toISOString();
    out.push(o);
  }
  return out;
}

/* 페이지 PATCH 본문 — fields 에 열쇠가 있는 칸만. 지우기는 null */
function patchBody(version, fields){
  const f = fields || {};
  const body = { version };
  for(const k of ['avatar', 'bio', 'postTitle', 'post']) if(own(f, k)) body[k] = f[k] === null ? null : str(f[k]);
  if(own(f, 'bgm')) body.bgm = isObj(f.bgm) ? { url: str(f.bgm.url), title: str(f.bgm.title) } : null;
  if(own(f, 'bg')) body.bg = bgBody(f.bg, false);
  if(own(f, 'stickers')) body.stickers = stickersBody(f.stickers);
  if(f.clearTheme === true) body.theme = null;
  return body;
}
/* 프리셋 한 칸 PUT 본문 — 페이지 몫은 있을 때만(없으면 서버가 그 칸의 몫을 지운다) */
function presetBody(version, p){
  const o = p || {};
  const body = { version, name: str(o.name), theme: isObj(o.theme) ? Object.assign({}, o.theme) : {}, bg: bgBody(o.bg, false), withImage: o.img === true };
  if(isObj(o.page)) body.page = { avatar: nonEmpty(o.page.avatar) ? o.page.avatar : null, stickers: stickersBody(isObj(o.page.stickers) ? o.page.stickers : {}) };
  return body;
}
/* 프리셋 칸 번호 — 0 ~ PRESETS-1 의 정수만(아니면 요청 0) */
function slotOf(i){
  if(!cnt(i) || i >= LIMITS.PRESETS) throw codeError('INVALID_REQUEST', '프리셋 칸 번호가 틀렸어요');
  return i;
}
/* 디자인 PUT 본문 — 테마 · 프리셋 늘 3칸 · 고른 칸. 바깥 배경은 열쇠가 있을 때만 */
function designBody(version, d){
  const o = d || {};
  const body = { version, theme: isObj(o.theme) ? Object.assign({}, o.theme) : {}, presets: presetsBody(o.presets), presetCur: cnt(o.presetCur) ? o.presetCur : 0 };
  if(own(o, 'bg')) body.bg = bgBody(o.bg, false);
  return body;
}

function createMyHomeApi(deps){
  const authed = deps.authed;
  const imageBytes = deps.imageBytes;
  const ownImage = deps.ownImage;   // TwOwnImage — Storage 내 폴더에 바로 올리기(shared/own-image.js)
  const warn = deps.warn;
  let owner;          // 마지막으로 내 홈을 읽을 때 쓴 토큰의 주인(undefined = 읽은 적 없음)
  let epoch = 0;      // reset 마다 오른다 — reset 전에 시작한 읽기가 늦게 끝나도 주인 기억을 되살리지 않게

  async function readMine(path){
    let who;
    const at = epoch;
    const d = await authed.get(path, { auth: true, onOwner: (w) => { who = w; } });
    if(at === epoch) owner = who;
    return d;
  }
  /* 쓰기 한 번 — 읽은 적 없으면 요청 0 · data: 그림이 실렸으면 요청 0 */
  async function write(what, body, send){
    if(owner === undefined) throw codeError(NOT_RECEIVED_CODE, '받기 전에는 쓰지 않아요');
    if(hasData(body)) throw codeError(IMAGE_UPLOAD_CODE, '그림을 먼저 올려야 해요');
    try{ return await send({ expectOwner: owner }); }
    catch(e){
      if(e && e.code === 'OWNER_CHANGED') owner = undefined;
      else warn('[마이홈] ' + what + ' 실패', (e && (e.code || e.message)) || e);
      throw e;
    }
  }
  const need = (v) => { if(!v) throw shapeError(); return v; };
  const needCode = (c) => { if(!nonEmpty(c)) throw codeError('NO_USER', '사용자 코드 없음'); return c; };
  const versionOf = (d) => { if(!isObj(d) || !cnt(d.version)) throw shapeError(); return d.version; };

  async function uploadImage(dataUrl){
    const img = imageBytes.inspect(dataUrl, { types: IMAGE_TYPES, maxBytes: LIMITS.IMAGE_BYTES });
    if(!img.ok) throw codeError(IMAGE_UPLOAD_CODE, '그림을 올리지 못했어요');
    return write('그림 올리기', {}, (o) => ownImage.upload('myhome', img, o));
  }

  return {
    fetchMine: async () => need(homeOf(await readMine(PATHS.mine))),
    fetchOf: async (userCode) => need(homeOf(await authed.get(PATHS.of(needCode(userCode)), { auth: true }))),
    fetchBookshelf: async () => {
      const d = await readMine(PATHS.bookshelf);
      const books = isObj(d) ? booksOf(d.books) : undefined;
      if(!books || !cnt(d.version)) throw shapeError();
      return { books, version: d.version };
    },
    fetchBookshelfOf: async (userCode) => {
      const d = await authed.get(PATHS.bookshelfOf(needCode(userCode)), { auth: true });
      return { books: need(isObj(d) ? booksOf(d.books) : undefined) };
    },
    patchPage: async (version, fields) => { const b = patchBody(version, fields); return versionOf(await write('페이지 저장', b, (o) => authed.patch(PATHS.mine, b, o))); },
    putDesign: async (version, d) => { const b = designBody(version, d); return versionOf(await write('디자인 저장', b, (o) => authed.put(PATHS.design, b, o))); },
    putPreset: async (version, i, p) => { const b = presetBody(version, p); return versionOf(await write('프리셋 저장', b, (o) => authed.put(PATHS.preset(slotOf(i)), b, o))); },
    applyPreset: async (version, i) => {
      const b = { version };
      const d = await write('프리셋 적용', b, (o) => authed.post(PATHS.presetApply(slotOf(i)), b, o));
      const page = pageOf(d);
      if(!page || !page.themePresets || !cnt(d.version)) throw shapeError();   // 프리셋이 빠진 답을 받으면 다음 디자인 저장이 세 칸을 비운다
      return { page, version: d.version };
    },
    putDesktop: async (version, d) => { const b = desktopBody(version, d); return versionOf(await write('바탕화면 저장', b, (o) => authed.put(PATHS.desktop, b, o))); },
    putBookshelf: async (version, books) => {
      const b = { version, books: booksBody(books) };
      const d = await write('책장 저장', b, (o) => authed.put(PATHS.bookshelf, b, o));
      const out = isObj(d) ? booksOf(d.books) : undefined;
      if(!out || !cnt(d.version)) throw shapeError();
      return { books: out, version: d.version };
    },
    uploadImage,
    reset: () => { epoch++; owner = undefined; },
  };
}

const api = { createMyHomeApi, homeOf, pageOf, stickersOf, stickersBody, presetsOf, presetsBody, desktopOf, desktopBody, booksOf, booksBody, failOf, ERRORS, KIND, PATHS, LIMITS };
if(typeof window !== 'undefined') window.TwMyHomeApi = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
