/* myhome-store.js — 🏠 마이홈 상태 주인 — 내 홈(페이지) · 보고 있는 집 (검사 sim-myhome-store.js)
   책임: 내 마이홈 페이지의 «원본은 서버» — 앱은 받아서 보여 주고, 고친 것을 «할 일 목록(pending)» 으로 모아 보낸다(PATCH · 디자인은 PUT design · 같은 판 page.version).
     화면은 값을 직접 고치지 않는다 — setField · setFields · setAvatar · addSticker · editSticker · removeSticker · moveSticker · setDesign · resetBg 를 부른다.
     내놓는 page() 는 얼려 둔 값이라 화면이 고치려 해도 아무 일이 없다(고치려면 위 동작 함수).
   상태 모델(왜 이렇게): 고친 페이지 사본 + dirty · base · rev 를 두면 다시 받을 때마다 «내 사본과 받은 판을 어떻게 섞나» 규칙이 는다. 그래서 사본을 두지 않는다.
     server = 서버가 준(또는 저장이 성공해 서버가 받은 것으로 친) 마지막 페이지 · 받기 · 저장 성공만 바꾼다.
     pending = 아직 안 보낸 고침 — 글 칸 · 스티커 동작(add · edit · remove · move) · 디자인 · 지우기 표시. page() = server 에 pending(보내는 중인 묶음 포함)을 얹은 값 + 사진 미리보기 — emit 마다 새로 만들어 얼린다.
   한 줄(lane): 받기 · 저장은 한 줄(tail)에 차례로 선다 — 겹치지 않으니 서버 판(version)이 한 갈래다. 올리기(사진 · 스티커 · 배경)는 줄 밖에서 돌고 주소만 돌려주며, 고침은 올리기가 «끝난 때» 만든다.
   바탕화면(D2-3): 페이지와 판이 따로다(desktopVersion) — pending.desktop 에 바꾼 칸만 모았다가 디자인 PUT 다음 · 페이지 PATCH 앞에서 PUT desktop 통째 한 번. 409 · 실패 · 거절은 디자인과 같은 규칙(409 는 받은 값 + 알림 · 거절은 버리고 같은 묶음 PATCH 는 감).
   저장: pending 을 batch 로 옮기고(pending 은 비운다) server 에 batch 를 얹은 값에서 요청 본문을 만든다 — server 와 같은 칸은 싣지 않고 바뀐 게 없으면 요청 0. 디자인(PUT design) 먼저 · 그다음 페이지 PATCH 한 번. 성공하면 server 가 그 값이 된다(서버가 글을 씻어도 다시 보내지 않는다).
     서버가 거절한 값(api-client 가 «그 밖의 4xx» 로 가른 것과 403 — 408 · 429 · 409 · 길 없음 404 제외)은 되돌리지 않는다 — 다시 보내도 같은 답이라 다음 고침까지 막기 때문. 거절 code 가 가리키는 칸만 버리고(INVALID_BGM → BGM · TEXT_TOO_LONG → 글 칸 · 그림 주소 · 링크 → 그림 · 스티커) 같은 묶음의 나머지는 한 번 더 보낸다(모르는 code 면 묶음 통째). 디자인 PUT 이 거절돼도 같은 묶음의 PATCH 는 따로 보내고 결과는 'failed'. 그 자리 번호(또는 안내)를 알린다.
     그 밖의 실패(망 · 5xx · 로그인): batch 를 pending 에 되돌려 합치고 그 자리 번호를 한 번(이어지는 실패는 한 번 · 성공하면 풂). 혼자 다시 보내지 않는다 — 다음 고침 · save() · 창 닫기 올리기(flush) · 앱 끄기 · API 복귀(health.onRecover)가 한 번.
   409 CONCURRENT_UPDATE(디자인 PUT 이든 페이지 PATCH 든): 고치기를 잠그고 다시 받는다. 내 고침 가운데 글 칸(소개 · 게시글 · 제목)만 새 판에 얹어 한 번 더 보낸다(Q1) — 스티커 · 사진 · 배경 · BGM · 디자인은 받은 값(P6) + «다른 기기에서 바꾼 내용을 받아왔어요».
     그 «한 번» 은 pending 의 rebased 표시로 센다 — 얹은 글이 저장되거나 버려지면 표시도 같이 사라진다. 그 저장이 또 409 면 글도 버린다(받은 값 + 알림).
     다시 받는 사이(adoptSeq 가 오른 사이) 끝난 올리기는 그림을 쓰지 않고 'conflict' 로 돌려준다 — 받은 스티커 · 사진을 밀지 않게. 다시 받기가 실패하면 고치기는 잠긴 채 글 칸은 남고, [다시 시도] 받기가 풀고 남은 글을 한 번 보낸다.
   그림: 고르면 줄인 뒤 올려 주소만 저장에 싣는다(upload). 같은 칸에 올리는 중 또 고르면 busy · 올리기가 실패하면 그 칸은 예전 값 · 다른 칸 저장은 그대로 간다. 사진은 고르자마자 미리보기로만 그리고(저장 본문에 안 실림) 주소가 오면 고침으로 만든다.
   보고 있는 집: 내 집이면 내 홈을 가리키고(사본 없음), 남의 집이면 그 집 페이지를 받는다. 집을 옮길 때마다 gen 이 올라 늦게 온 앞 집 답은 버린다.
   계정을 놓으면(reset) gen 이 올라 늦게 온 답은 모두 버린다 — 줄의 모든 일이 await 뒤마다 gen 을 다시 보고 'stale' 로 끝난다.
   deps: api — createMyHomeApi 가 돌려준 것(myhome-api.js — fetchMine · fetchOf · patchPage · putDesign · putPreset · applyPreset · uploadImage · reset)
         lib — TwMyHomeApi(failOf · KIND · LIMITS) · errs — TwApiErrors · apiErrors — TwApiErrors.store(공통 code 번호 알림)
         notifyError — TwErrorCodes.notify · toast(msg) · previewOn() — 👁 방문자 시점 미리보기 중인가 · rules — TwMyHomeStickerRules(순서 규칙) · health — TwApi.health(API 복귀 알림)
   내보냄: createMyHomeStore(deps) → {
     mine() → { load, page, pageVersion, desktop, desktopVersion, saving, uploading } · page() — 지금 화면에 그릴 페이지(구경 중이면 그 집 것) · canEdit() — 고칠 수 있는가 · avatar() — 내 사진
     view() → { owner, load, page, desktop, name } · viewing() — 구경 중인 코드(없으면 null) · viewName() · setViewName(n) · onChange(fn) → 해제 함수
     pullMine({ site }?) → Promise<boolean>(받은 뒤 ready 인가 — site: 'load'(E-MH-20 · 기본) | 'quiet'(번호 없음)) · ensureMine(opts) — ready 면 요청 없이 true
     openView(code, nameHint?) → Promise<'ok'|'missing'|'failed'|'stale'> · closeView()
     setField(칸, 값) · setFields({칸:값…}) · setAvatar(그림) · addSticker(그림, { link, x, y, w, h, size }) · editSticker(sid, 바꿀 칸) · editStickers({sid:바꿀 칸}) · removeSticker(sid) · moveSticker(sid, 방향)
       · setDesign({ theme, presets, presetCur, bg? }) · resetBg()
       · savePreset(i, 칸) · applyPreset(i) → Promise<'ok'|'failed'|'conflict'|'stale'|'locked'|'busy'> — 👑 프리셋 한 칸 저장(PUT …/presets/{i} 뒤 다시 받기 · E-MH-28) · 적용(POST …/apply · 응답 페이지가 server · E-MH-29) · setDesktop({ bg?, hideFolders?, folderPos? })(바탕화면 — 바꾼 칸만 넘긴다 · 자기 판 desktopVersion 으로 PUT desktop 통째 · 실패 E-MH-25) · desktop() — 지금 그릴 바탕화면 · upload(칸 이름, 그림) → Promise<'ok'|'failed'|'conflict'|'stale'|'locked'|'busy'|'full'|'uploadFailed'|'gone'|'invalid'>('invalid' = setDesign 에 data: 그림)(upload 는 { status, url? })
     save() — 못 보낸 고침을 한 번 보낸다 · flush() → Promise — 줄이 빌 때까지 기다리고 못 올린 고침이 있으면 한 번 올린다(로그아웃 올리기 · 앱 끄기) · reset() — 계정을 놓을 때
     LOAD · MSG · STICKER_MAX
   }
   ⚠️ 서버 상한(스티커 5)은 TwMyHomeApi.LIMITS 하나를 쓴다. 스티커 w · h 는 정수(서버 Int) · 저장 때 늘 판(version)을 싣는다.
   ⚠️ 받은 판이 없으면(모양이 틀린 답) 받기 실패로 본다 — 판 없이 쓰지 않는다. */
(function(){
'use strict';

const LOAD = Object.freeze({ IDLE: 'idle', LOADING: 'loading', READY: 'ready', FAILED: 'failed' });
const MSG = Object.freeze({
  merged: '다른 기기에서 바꾼 내용을 받아왔어요',
  loading: '불러오는 중이에요',
  uploading: '그림을 올리는 중이에요',
  applying: '프리셋으로 바꾸는 중이에요',
});
const GUIDE_MSG = Object.freeze({
  MYHOME_STICKER_FULL: '스티커는 최대 5개까지만 붙일 수 있어요',
  MYHOME_BOOKSHELF_FULL: '책장이 가득 찼어요',
  MYHOME_INVALID_BGM: '유튜브 링크를 인식하지 못했어요',
});
const TEXT_FIELDS = Object.freeze(['bio', 'post', 'postTitle']);
const FIELD_KEYS = Object.freeze(['avatar', 'bio', 'postTitle', 'post', 'bgm', 'bg']);   // PATCH 본문 칸 차례(스티커 · 지우기는 따로)
const SETTABLE = Object.freeze(['bio', 'postTitle', 'post', 'bgm', 'bg']);   // 화면이 setField 로 바꾸는 칸(사진 · 스티커는 전용 동작)
const STICKER_KEYS = Object.freeze(['x', 'y', 'w', 'h', 'size', 'rot', 'locked', 'link', 'anim', 'animSpeed']);

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && isFinite(v);
const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
const cnt = (v) => typeof v === 'number' && isFinite(v) && v >= 0 && Math.floor(v) === v;
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const J = (v) => JSON.stringify(v === undefined ? null : v);   // 값 견주기(없음 = null)
function deepFreeze(o){
  if(o && typeof o === 'object' && !Object.isFrozen(o)){ Object.freeze(o); for(const k of Object.keys(o)) deepFreeze(o[k]); }
  return o;
}
const frozen = (v) => deepFreeze(clone(v));
const emptyPage = () => ({ avatar: null, bio: '', postTitle: '', post: '', bgm: null, bg: null, stickers: {}, theme: null, themePresets: null, themePresetCur: null });
const emptyDesktop = () => ({ bg: null, hideFolders: false, folderPos: {} });
const emptyServer = () => ({ page: emptyPage(), version: undefined, desktop: emptyDesktop(), desktopVersion: undefined });
/* 못 보낸 고침 한 묶음 — fields {bio, post, postTitle, bgm, bg, avatar, clearTheme} · stickerOps [{t:'add',sid,s}|{t:'edit',sid,patch}|{t:'remove',sid}|{t:'move',sid,dir}]
   · design {theme, presets, presetCur, bg?}|null · rebased(409 뒤 새 판에 한 번 얹은 묶음인가) */
const emptyOps = () => ({ fields: {}, stickerOps: [], design: null, desktop: null, rebased: false });   // desktop: 바탕화면에서 바꾼 칸만 { bg?, hideFolders?, folderPos? }|null
const isEmptyOps = (o) => !Object.keys(o.fields).length && !o.stickerOps.length && !o.design && !o.desktop;
const keepKey = (k) => TEXT_FIELDS.indexOf(k) >= 0;   // 409 뒤 새 판에 얹는 칸(Q1)
const R = (status, follow) => ({ status, follow: follow || null });   // 저장 일의 결과 — follow: 409 뒤 이어서 서는 저장

/** 뒤에 온 것이 이긴다 — 칸은 뒤 값 · 스티커 동작은 이어 붙임 · 디자인은 뒤 것 · rebased 는 하나라도 있으면 */
function mergeOps(a, b){
  const fields = Object.assign({}, a.fields, b.fields);
  let design = b.design ? clone(b.design) : (a.design ? clone(a.design) : null);
  if(b.design && !own(b.design, 'bg') && a.design && own(a.design, 'bg') && !own(b.fields, 'bg')) design.bg = clone(a.design.bg);
  if(b.design && own(b.design, 'bg') && !own(b.fields, 'bg')) delete fields.bg;   // 나중 디자인의 바깥 배경이 앞 칸 고침을 이긴다
  if(b.design && b.design.theme && !own(b.fields, 'clearTheme')) delete fields.clearTheme;   // 나중 디자인이 테마를 새로 정했다
  const desktop = (a.desktop || b.desktop) ? Object.assign({}, clone(a.desktop), clone(b.desktop)) : null;   // 바탕화면 칸은 뒤 값이 이긴다
  return { fields: clone(fields), stickerOps: clone(a.stickerOps).concat(clone(b.stickerOps)), design, desktop, rebased: !!(a.rebased || b.rebased) && Object.keys(fields).some(keepKey) };   // 얹은 글이 하나도 없으면 표시도 없다
}
/** 409 뒤 새 판에 얹을 것 — 글 칸만(rebased 표시를 달아) */
function textOnlyOps(all){
  const o = emptyOps();
  for(const k of Object.keys(all.fields)) if(keepKey(k)) o.fields[k] = clone(all.fields[k]);
  o.rebased = Object.keys(o.fields).length > 0;
  return o;
}
const nonText = (o) => o.stickerOps.length > 0 || !!o.design || !!o.desktop || Object.keys(o.fields).some((k) => !keepKey(k));

/** @param {{
 *   api: { fetchMine: Function, fetchOf: Function, patchPage: Function, putDesign: Function, putPreset: Function, applyPreset: Function, putDesktop: Function, uploadImage: Function, reset: Function },
 *   lib: { failOf: Function, KIND: Record<string, string>, ERRORS: object, LIMITS: { STICKERS: number } },
 *   errs: object, apiErrors: { notify: Function }, notifyError: (code: string, err?: any) => boolean, toast: (msg: string) => void,
 *   previewOn: () => boolean, rules: { nextZ: Function, move: Function },
 * }} deps */
function createMyHomeStore(deps){
  const api = deps.api;
  const lib = deps.lib;
  const errs = deps.errs;
  const apiErrors = deps.apiErrors;
  const notifyError = deps.notifyError;
  const toast = deps.toast;
  const previewOn = deps.previewOn;
  const rules = deps.rules;
  const health = deps.health;   // API 복귀 알림(shared/api-health.js · TwApi.health) — 못 보낸 고침을 한 번 보낸다
  if(!health) throw new Error('[마이홈] health 가 필요해요');   // 없으면 복귀 때 보내기가 소리 없이 빠진다
  const KIND = lib.KIND;
  const STICKER_MAX = lib.LIMITS.STICKERS;

  const subs = [];
  let gen = 0;          // reset 마다 오른다 — 앞 계정의 늦은 답이 새 계정 상태를 고치지 않게
  let adoptSeq = 0;     // 409 마다 오른다 — 올리는 사이 서버 판이 바뀌었는가
  let toastSeq = -1;    // 이 번호의 409 알림을 이미 띄웠는가
  let load = LOAD.IDLE;
  let server = emptyServer();   // 서버가 준(또는 받아들인) 마지막 값 — 받기 · 저장 성공만 바꾼다
  let deskView = frozen(server.desktop);
  let pending = emptyOps();     // 아직 안 보낸 고침
  let inflight = null;          // 보내는 중인 묶음(batch) — 화면엔 보이고 server 엔 아직 없다
  let failing = false;          // 저장 실패가 이어지는 중 — 번호는 처음 한 번만
  const busy = new Set();       // 올리는 중인 칸
  const preview = {};           // { avatar? } — 고르자마자 미리 그린 사진(저장에 안 실음)
  let tail = Promise.resolve(); // 받기 · 저장이 서는 한 줄
  let queued = null;            // 줄에 섰지만 아직 안 시작한 저장
  let pullP = null, saveActive = false;
  let applying = false;   // 👑 프리셋 적용을 누른 때부터 답이 올 때까지 — 고치기를 잠근다(그사이 고친 디자인이 적용한 테마를 덮지 않게 · 사용자 결정)
  const viewSt = { owner: null, load: LOAD.IDLE, page: null, desktop: null, name: null, gen: 0 };
  let mineView = null;

  function emit(){
    render();
    for(const fn of subs.slice()){ try{ fn(); }catch(err){ console.warn('[마이홈] 받는 쪽 처리 실패', err); } }
  }
  const failOf = (e) => lib.failOf(e, errs);

  /* 그 자리 번호 — 부르는 곳마다 하나(번호는 글자 그대로 — sim-error-codes 가 찾는다). quiet 는 덤으로 읽는 값이라 번호 없음 */
  const SITE = Object.freeze({
    load: (e) => notifyError('E-MH-20', e),     // 내 홈 받기(열기 · 다시 시도)
    view: (e) => notifyError('E-MH-21', e),     // 친구 홈 구경
    save: (e) => notifyError('E-MH-22', e),     // 페이지 PATCH
    design: (e) => notifyError('E-MH-23', e),   // PUT design
    desktop: (e) => notifyError('E-MH-25', e),  // PUT desktop
    upload: (e) => notifyError('E-MH-24', e),   // 그림 올리기
    preset: (e) => notifyError('E-MH-28', e),   // 프리셋 한 칸 저장(PUT …/presets/{i})
    presetApply: (e) => notifyError('E-MH-29', e),   // 프리셋 적용(POST …/presets/{i}/apply)
    quiet: () => true,
  });
  /* 실패 하나를 알린다 — 계정이 바뀌는 중(stale)은 조용히 · 공통 code 는 공통 번호 · 그 밖은 그 자리 번호 */
  function report(e, site){
    const f = failOf(e);
    if(f.kind === KIND.STALE) return f;
    if(f.kind === KIND.GUIDE){ toast(GUIDE_MSG[f.code] || GUIDE_MSG.MYHOME_STICKER_FULL); return f; }   // 안내(번호 없음 · 지금 앱 문구)
    if(f.kind === KIND.COMMON) apiErrors.notify(e, lib.ERRORS);
    else SITE[site](e);
    return f;
  }
  function toastMerged(){ if(toastSeq !== adoptSeq){ toastSeq = adoptSeq; toast(MSG.merged); } }

  /* ── 고침 얹기 — page 에 ops 를 얹은 새 값(page 는 건드리지 않는다) ── */
  function normSticker(o){
    const s = Object.assign({}, o);
    if('w' in s) s.w = Math.max(1, Math.min(400, Math.round(Number(s.w) || 1)));
    if('h' in s) s.h = Math.max(1, Math.min(32767, Math.round(Number(s.h) || 1)));
    if('size' in s && fin(s.size)) s.size = Math.max(0.3, Math.min(8, s.size));
    for(const k of ['x', 'y', 'rot', 'z']) if(k in s && !fin(s[k])) delete s[k];
    if('link' in s && !s.link) delete s.link;
    for(const k of ['anim', 'animSpeed']) if(k in s && !s[k]) delete s[k];
    if('locked' in s && s.locked !== true) delete s.locked;
    return s;
  }
  function apply(page, ops){
    const p = clone(page);
    const d = ops.design;
    if(d){
      p.theme = clone(d.theme); p.themePresets = clone(d.presets); p.themePresetCur = d.presetCur;
      if(own(d, 'bg')) p.bg = clone(d.bg);
    }
    const f = ops.fields || {};
    for(const k of FIELD_KEYS) if(own(f, k)) p[k] = clone(f[k]);
    if(f.clearTheme) p.theme = null;
    const sops = ops.stickerOps || [];
    if(sops.length){
      const list = isObj(p.stickers) ? p.stickers : {};
      for(const op of sops){
        if(op.t === 'add'){
          if(own(list, op.sid) || Object.keys(list).length >= STICKER_MAX) continue;
          list[op.sid] = clone(op.s);
        }else if(!own(list, op.sid)){
          continue;   // 다시 받은 뒤 없어진 스티커 — 건너뜀
        }else if(op.t === 'edit'){
          const next = Object.assign({}, list[op.sid]);
          for(const k of STICKER_KEYS) if(own(op.patch, k)) next[k] = op.patch[k];
          list[op.sid] = normSticker(next);
        }else if(op.t === 'remove'){
          delete list[op.sid];
        }else if(op.t === 'move'){
          rules.move(list, op.sid, op.dir);
        }
      }
      p.stickers = list;
    }
    return p;
  }
  /* 화면에 그릴 내 홈 = server + (보내는 중 묶음 + pending) + 사진 미리보기 — emit 마다 새로 만들어 얼린다 */
  function render(){
    const p = apply(server.page, inflight ? mergeOps(inflight, pending) : pending);
    if(preview.avatar) p.avatar = preview.avatar;
    mineView = deepFreeze(p);
    deskView = deepFreeze(applyDesktop(server.desktop, (inflight ? mergeOps(inflight, pending) : pending).desktop));
  }
  function setServer(got){
    server = { page: clone(got.page), version: got.pageVersion, desktop: clone(got.desktop), desktopVersion: got.desktopVersion };
    deskView = frozen(server.desktop);
  }
  /* 바탕화면 — server.desktop 에 바꾼 칸을 얹은 새 값 · PUT 본문(통째 · 바뀐 게 없으면 null) */
  function applyDesktop(desk, d){
    const o = clone(desk);
    if(d) for(const k of ['bg', 'hideFolders', 'folderPos']) if(own(d, k)) o[k] = clone(d[k]);
    return o;
  }
  function desktopBody(desk, d){
    if(!d) return null;
    const next = applyDesktop(desk, d);
    return J(next) !== J(desk) ? next : null;
  }

  /* 디자인 PUT 본문 — server 와 다른 게 없으면 null(바깥 배경은 바뀌었을 때만 싣는다) */
  function designBody(page, d){
    const b = { theme: d.theme, presets: d.presets, presetCur: d.presetCur };
    let diff = J(d.theme) !== J(page.theme) || J(d.presets) !== J(page.themePresets) || J(d.presetCur) !== J(page.themePresetCur);
    if(own(d, 'bg') && J(d.bg) !== J(page.bg)){ b.bg = d.bg; diff = true; }
    return diff ? b : null;
  }
  /* 페이지 PATCH 본문 — page(server)에 ops 를 얹은 값에서 server 와 다른 칸만. 바뀐 게 없으면 null */
  function patchBody(page, ops){
    const next = apply(page, { fields: ops.fields, stickerOps: ops.stickerOps, design: null });
    const f = {};
    for(const k of FIELD_KEYS) if(own(ops.fields, k) && J(next[k]) !== J(page[k])) f[k] = next[k];
    if(ops.stickerOps.length && J(next.stickers) !== J(page.stickers)) f.stickers = next.stickers;
    if(ops.fields.clearTheme && page.theme != null) f.clearTheme = true;
    return Object.keys(f).length ? f : null;
  }
  /* 지금 server 에 보낼 게 있는가 */
  function hasWork(ops){
    if(isEmptyOps(ops)) return false;
    if(ops.desktop && desktopBody(server.desktop, ops.desktop)) return true;
    const d = ops.design ? designBody(server.page, ops.design) : null;
    const mid = ops.design ? apply(server.page, { fields: {}, stickerOps: [], design: ops.design }) : server.page;
    return !!(d || patchBody(mid, ops));
  }

  /* ── 한 줄 — 받기 · 저장은 차례로 ── */
  function lane(job){
    const p = tail.then(job, job);
    tail = p;
    return p;
  }

  /* ── 내 홈 받기 ── */
  function pullMine(opts){
    const site = (opts && opts.site) || 'load';
    if(load === LOAD.READY && !isEmptyOps(pending)) return Promise.resolve(true);   // 고친 게 서버보다 새것이다 — 줄에 세우지 않는다
    return pull(site, false);
  }
  function ensureMine(opts){ return load === LOAD.READY ? Promise.resolve(true) : pull((opts && opts.site) || 'load', true); }
  function pull(site, soft){
    if(pullP) return pullP;
    const g = gen;
    const p = lane(async () => {
      try{ return await pullJob(site, soft, g); }
      catch(err){ console.warn('[마이홈] 받기 중 뜻밖의 오류', err); return false; }
      finally{ if(pullP === p) pullP = null; }
    });
    pullP = p;
    return p;
  }
  async function fetchChecked(){
    const got = await api.fetchMine();
    if(!got || !cnt(got.pageVersion)){ throw Object.assign(new Error('응답 모양이 달라요'), { code: 'SHAPE' }); }   // 판 없이는 쓰지 않는다
    return got;
  }
  async function pullJob(site, soft, g){
    if(g !== gen) return false;
    if(soft && load === LOAD.READY) return true;   // 앞 일이 이미 받아 두었다
    load = LOAD.LOADING;
    emit();
    let got;
    try{ got = await fetchChecked(); }
    catch(e){
      if(g !== gen) return false;
      load = LOAD.FAILED;
      report(e, site);
      emit();
      return false;
    }
    if(g !== gen) return false;
    setServer(got);   // 못 보낸 고침(pending)은 그대로 — 새 판 위에 다시 얹혀 보인다
    if(!hasWork(pending)) pending = emptyOps();   // 새 판과 같아진 글은 남기지 않는다(rebased 표시도 함께)
    load = LOAD.READY;
    emit();
    if(hasWork(pending)) kickRaw();   // 받기가 실패했던 사이 남은 글 · 받는 사이 끝난 올리기
    return true;
  }

  /* ── 보고 있는 집 ── */
  async function openView(code, nameHint){
    const vg = ++viewSt.gen;
    const g = gen;
    let got;
    try{ got = await api.fetchOf(code); }
    catch(e){
      if(g !== gen || vg !== viewSt.gen) return 'stale';
      const f = failOf(e);
      if(f.kind === KIND.MISSING){ toast(f.message || '그 사용자를 찾을 수 없어요'); return 'missing'; }   // 서버 문구 안내(번호 없음)
      report(e, 'view');
      return 'failed';
    }
    if(g !== gen || vg !== viewSt.gen) return 'stale';
    viewSt.owner = code; viewSt.load = LOAD.READY; viewSt.page = frozen(got.page); viewSt.desktop = frozen(got.desktop);
    viewSt.name = (typeof nameHint === 'string' && nameHint.trim()) ? nameHint.trim() : null;
    emit();
    return 'ok';
  }
  function closeView(){
    viewSt.gen++;
    const was = viewSt.owner;
    viewSt.owner = null; viewSt.load = LOAD.IDLE; viewSt.page = null; viewSt.desktop = null; viewSt.name = null;
    if(was) emit();
  }


  /* ── 고치기 ── 받은 뒤에만 · 구경 중 · 미리보기 중엔 안 한다(판단은 여기 한 곳) */
  const canEdit = () => load === LOAD.READY && !viewSt.owner && !previewOn() && !applying;
  function guard(){
    if(applying){ toast(MSG.applying); return 'locked'; }
    if(viewSt.owner || previewOn()) return 'locked';
    if(load === LOAD.LOADING){ toast(MSG.loading); return 'locked'; }
    if(load !== LOAD.READY) return 'locked';
    return null;
  }
  const locked = () => Promise.resolve('locked');

  function setFields(map){
    if(guard()) return locked();
    const patch = {};
    for(const k of Object.keys(map || {})){
      if(SETTABLE.indexOf(k) < 0) continue;
      let v = map[k];
      if(keepKey(k)) v = typeof v === 'string' ? v : '';
      if(k === 'bgm') v = isObj(v) ? { url: String(v.url || ''), title: String(v.title || '') } : null;
      if(k === 'bg') v = isObj(v) && (v.img || v.color) ? (v.img ? { img: String(v.img) } : { color: String(v.color) }) : null;
      if(k === 'bg' && v && v.img && /^data:/i.test(v.img)) continue;   // 그림은 올린 뒤 주소로만(upload)
      if(!own(pending.fields, k) && J(mineView[k]) === J(v)) continue;   // 안 고친 칸은 넘기지 않는다 — 409 뒤 다른 기기가 바꾼 칸을 옛 값으로 덮지 않게
      patch[k] = v;
    }
    if(!Object.keys(patch).length) return kick();   // 바뀐 칸이 없어도 못 올린 고침이 있으면 한 번 보낸다
    Object.assign(pending.fields, patch);
    if(own(patch, 'bg') && pending.design) delete pending.design.bg;   // 나중 고침이 이긴다
    emit();
    return kick();
  }
  const setField = (k, v) => setFields({ [k]: v });

  /* ── 그림 올리기 — 줄 밖에서 돌고 주소만 돌려준다. 같은 칸에 올리는 중 또 고르면 busy · 다시 받는 사이 끝나면 conflict ── */
  async function upload(key, dataUrl){
    const r = guard(); if(r) return { status: r };
    if(busy.has(key)){ toast(MSG.uploading); return { status: 'busy' }; }
    busy.add(key); emit();
    const g = gen, seq = adoptSeq;
    let url;
    try{ url = await api.uploadImage(dataUrl); }
    catch(e){
      if(g !== gen) return { status: 'stale' };
      busy.delete(key);
      report(e, 'upload');
      emit();
      return { status: 'uploadFailed' };
    }
    if(g !== gen) return { status: 'stale' };
    busy.delete(key);
    if(seq !== adoptSeq){ toastMerged(); emit(); return { status: 'conflict' }; }   // 올리는 사이 서버 판이 바뀌었다 — 그림은 쓰지 않는다
    emit();
    return { status: 'ok', url };
  }

  async function setAvatar(dataUrl){
    const r = guard(); if(r) return r;
    if(busy.has('avatar')){ toast(MSG.uploading); return 'busy'; }
    const g = gen;
    preview.avatar = dataUrl;   // 고르자마자 미리 그린다(저장에는 싣지 않는다 — 올린 주소만)
    emit();
    const got = await upload('avatar', dataUrl);
    if(g !== gen) return got.status;
    delete preview.avatar;
    if(got.status !== 'ok'){ emit(); return got.status; }   // 예전 사진으로 되돌아간다
    pending.fields.avatar = got.url;
    emit();
    return kick();
  }

  /* ── 스티커 — 화면 {sid: {img, link, x, y, w, h, size, rot, z, locked, anim, animSpeed}} ── */
  const stickersNow = () => clone(mineView.stickers) || {};
  function pushOp(op){
    pending.stickerOps.push(op);
    emit();
    return kick();
  }
  async function addSticker(dataUrl, opts){
    const r = guard(); if(r) return { status: r };
    if(Object.keys(mineView.stickers).length >= STICKER_MAX) return { status: 'full' };
    const o = opts || {};
    const g = gen;
    const got = await upload('sticker', dataUrl);
    if(got.status !== 'ok') return { status: got.status };
    if(g !== gen) return { status: 'stale' };
    const list = stickersNow();
    if(Object.keys(list).length >= STICKER_MAX) return { status: 'full' };   // 올리는 사이 다른 스티커가 붙어 가득 찼다 — 올린 그림은 쓰지 않고 남는다
    let sid = 's' + Date.now().toString(36);
    while(own(list, sid)) sid += 'x';
    const s = normSticker({ img: got.url, link: o.link, x: o.x, y: o.y, w: o.w, h: o.h, size: fin(o.size) ? o.size : 1, z: rules.nextZ(list) });
    const status = await pushOp({ t: 'add', sid, s });   // 고침은 올리기가 끝난 지금 만든다
    return { status, sid };
  }
  /* 올리기 · 다른 동작 뒤에는 sid 로 다시 찾는다 — 없으면 버림 */
  function editStickers(map){
    const r = guard(); if(r) return locked();
    const list = stickersNow();
    let n = 0;
    for(const sid of Object.keys(map || {})){
      if(!own(list, sid)) continue;
      const patch = {};
      for(const k of STICKER_KEYS) if(own(map[sid] || {}, k)) patch[k] = map[sid][k];
      pending.stickerOps.push({ t: 'edit', sid, patch });
      n++;
    }
    if(!n) return Promise.resolve('gone');
    emit();
    return kick();
  }
  const editSticker = (sid, patch) => editStickers({ [sid]: patch });
  function removeSticker(sid){
    const r = guard(); if(r) return locked();
    if(!own(stickersNow(), sid)) return Promise.resolve('gone');
    return pushOp({ t: 'remove', sid });
  }
  function moveSticker(sid, dir){
    const r = guard(); if(r) return locked();
    if(!rules.move(stickersNow(), sid, dir)) return Promise.resolve('gone');
    return pushOp({ t: 'move', sid, dir });
  }

  /* ── 디자인 · 배경 ── */
  function setDesign(d){
    const r = guard(); if(r) return locked();
    const o = d || {};
    const now = mineView;
    const rawTheme = own(o, 'theme') ? o.theme : now.theme;   // 안 넘긴 열쇠는 지금 값 — 프리셋을 모르고 지우지 않게
    const theme = isObj(rawTheme) && Object.keys(rawTheme).length ? clone(rawTheme) : null;
    const snap = { theme, presets: Array.isArray(o.presets) ? clone(o.presets) : clone(now.themePresets), presetCur: cnt(o.presetCur) ? o.presetCur : now.themePresetCur };
    const hasBg = own(o, 'bg');
    if(hasBg){
      const bg = isObj(o.bg) && (o.bg.img || o.bg.color) ? clone(o.bg) : null;
      if(bg && bg.img && /^data:/i.test(bg.img)) return Promise.resolve('invalid');   // 그림은 올린 뒤 주소로만
      snap.bg = bg;
    }else if(pending.design && own(pending.design, 'bg')){
      snap.bg = pending.design.bg;   // 앞서 고른 바깥 배경은 아직 안 보냈다 — 이어 간다
    }
    pending.design = snap;
    if(hasBg) delete pending.fields.bg;
    if(theme) delete pending.fields.clearTheme;   // 디자인으로 테마를 새로 정했다 — 지우기는 필요 없다
    emit();
    return kick();
  }
  /* 배경 메뉴 [초기화] — 배경 · 남은 테마를 지운다(프리미엄이 끝난 사람도 · 프리셋은 건드리지 않는다) */
  function resetBg(){
    const r = guard(); if(r) return locked();
    pending.fields.bg = null;
    pending.fields.clearTheme = true;
    if(pending.design){ delete pending.design.bg; pending.design.theme = null; }   // 프리셋 · 고른 칸의 못 보낸 고침은 남는다
    emit();
    return kick();
  }

  /* 바탕화면 — 배경(색 · 그림 주소) · 폴더 숨기기 · 폴더 자리. 바꾼 칸만 넘긴다(통째 PUT 은 저장 때 만든다) · 그림은 upload 로 올린 주소만 */
  function setDesktop(d){
    const r = guard(); if(r) return locked();
    const o = d || {};
    const patch = {};
    if(own(o, 'bg')){
      const bg = isObj(o.bg) && (o.bg.img || o.bg.color) ? (o.bg.img ? { img: String(o.bg.img) } : { color: String(o.bg.color) }) : null;
      if(bg && bg.img && /^data:/i.test(bg.img)) return Promise.resolve('invalid');   // 그림은 올린 뒤 주소로만(upload)
      patch.bg = bg;
    }
    if(own(o, 'hideFolders')) patch.hideFolders = o.hideFolders === true;
    if(own(o, 'folderPos')){
      const pos = {};
      if(isObj(o.folderPos)) for(const id of Object.keys(o.folderPos)){ const p = o.folderPos[id]; if(isObj(p) && fin(p.x) && fin(p.y)) pos[id] = { x: p.x, y: p.y }; }
      patch.folderPos = pos;
    }
    for(const k of Object.keys(patch)) if(!(pending.desktop && own(pending.desktop, k)) && J(deskView[k]) === J(patch[k])) delete patch[k];   // 안 바뀐 칸은 넘기지 않는다
    if(!Object.keys(patch).length) return kick();
    pending.desktop = Object.assign(pending.desktop || {}, patch);
    emit();
    return kick();
  }

  /* ── 저장 — 한 줄에 서서 한 번에 하나 ── */
  function kickRaw(){
    if(queued) return queued;
    const g = gen;
    const p = lane(() => { if(queued === p) queued = null; return saveJob(g); });
    queued = p;
    return p;
  }
  /* 409 뒤 이어서 선 저장까지 기다린 끝 결과 */
  async function settle(r){
    if(r.follow){
      const s = await settle(await r.follow);
      return s === 'stale' || s === 'failed' ? s : r.status;
    }
    return r.status;
  }
  const kick = () => kickRaw().then(settle);

  async function saveJob(g){
    if(g !== gen) return R('stale');
    if(load !== LOAD.READY) return R('locked');
    if(isEmptyOps(pending)) return R('ok');
    saveActive = true;
    try{ return await runSave(g); }
    catch(err){
      console.warn('[마이홈] 저장 중 뜻밖의 오류', err);
      if(g === gen && inflight){ pending = mergeOps(inflight, pending); inflight = null; }
      return R('failed');
    }
    finally{ if(g === gen){ saveActive = false; emit(); } }
  }
  async function runSave(g){
    const batch = inflight = pending;
    pending = emptyOps();
    emit();
    /* 1) 디자인 PUT — 바뀐 게 있을 때만 */
    let rejectedDesign = false;
    if(batch.design){
      const body = designBody(server.page, batch.design);
      if(body){
        let v;
        try{ v = await api.putDesign(server.version, body); }
        catch(e){
          if(g !== gen) return R('stale');
          if(!isRejected(e)) return failSave(e, 'design', batch, g);
          report(e, 'design');   // 서버가 거절한 디자인은 버린다 — 같은 거절을 되풀이하지 않고 같은 묶음의 PATCH 는 따로 보낸다
          rejectedDesign = true;
        }
        if(g !== gen) return R('stale');
        if(!rejectedDesign){
          server.page = apply(server.page, { fields: {}, stickerOps: [], design: batch.design });
          server.version = v;
          failing = false;
        }
      }
      batch.design = null;   // 보냈거나 바뀐 게 없다 — 다시 보내지 않는다
    }
    /* 1-2) 바탕화면 PUT(통째 · 자기 판 desktopVersion) — 바뀐 게 있을 때만 */
    let rejectedDesktop = false;
    if(batch.desktop){
      const body = desktopBody(server.desktop, batch.desktop);
      if(body){
        let v;
        try{ v = await api.putDesktop(server.desktopVersion, body); }
        catch(e){
          if(g !== gen) return R('stale');
          if(!isRejected(e)) return failSave(e, 'desktop', batch, g);
          report(e, 'desktop');   // 서버가 거절한 바탕화면은 버린다 — 같은 거절을 되풀이하지 않고 같은 묶음의 PATCH 는 따로 보낸다
          rejectedDesktop = true;
        }
        if(g !== gen) return R('stale');
        if(!rejectedDesktop){
          server.desktop = body;
          server.desktopVersion = v;
          failing = false;
        }
      }
      batch.desktop = null;
    }
    /* 2) 페이지 PATCH 한 번 — server 에 batch 를 얹은 값에서 만든 본문(화면 값 · 사진 미리보기는 안 쓴다) */
    const body = patchBody(server.page, batch);
    if(body){
      let v;
      try{ v = await api.patchPage(server.version, body); }
      catch(e){
        if(g !== gen) return R('stale');
        if(!isRejected(e)) return failSave(e, 'save', batch, g);
        report(e, 'save');
        pending = mergeOps(withoutRejected(batch, failOf(e).code), pending);   // 거절된 칸만 버린다 — 나머지는 되돌려 한 번 더 보낸다
        inflight = null;
        const again = hasWork(pending) ? kickRaw() : null;
        emit();
        return R('failed', again);
      }
      if(g !== gen) return R('stale');
      server.page = apply(server.page, { fields: batch.fields, stickerOps: batch.stickerOps, design: null });
      server.version = v;
      failing = false;
    }
    inflight = null;
    return R(rejectedDesign || rejectedDesktop ? 'failed' : 'ok');
  }
  /* 서버가 «이 값은 안 된다» 고 답함(400 대 · 로그인 · 시간 초과 · 몰림 제외) — 다시 보내도 같은 답이라 되돌리지 않는다 */
  function isRejected(e){
    const st = e && e.status;
    const k = failOf(e).kind;
    if(k === KIND.CONFLICT || k === KIND.STALE) return false;   // 409 · 주인 바뀜은 따로 다룬다
    if(typeof st !== 'number') return false;
    if(e.kind === 'request') return st >= 400 && st < 500 && st !== 408 && st !== 429;   // api-client 가 «그 밖의 4xx» 로 가른 것
    return e.kind === 'auth' && st === 403;   // 권한 없음(프리미엄 아님 등) — 길 없음 404 · 닿지 못함 · 5xx 는 되돌린다
  }
  /* 거절된 code 가 가리키는 칸만 뺀 묶음 — 모르는 code 거나 뺄 칸이 없으면 묶음을 통째로 버린다(같은 거절을 되풀이하지 않게) */
  const REJECT_COLS = Object.freeze({
    MYHOME_INVALID_BGM: ['bgm'], MYHOME_TEXT_TOO_LONG: TEXT_FIELDS,
    MYHOME_INVALID_IMAGE_URL: ['avatar', 'bg', '#stickers'], MYHOME_INVALID_IMAGE: ['avatar', 'bg', '#stickers'], MYHOME_INVALID_LINK: ['#stickers'],
  });
  function withoutRejected(batch, code){
    const cols = REJECT_COLS[code];
    const rest = emptyOps();
    if(!cols) return emptyOps();
    let dropped = false;
    for(const k of Object.keys(batch.fields)){
      if(cols.indexOf(k) >= 0) dropped = true; else rest.fields[k] = batch.fields[k];
    }
    if(cols.indexOf('#stickers') >= 0 && batch.stickerOps.length) dropped = true; else rest.stickerOps = batch.stickerOps;
    rest.rebased = batch.rebased && Object.keys(rest.fields).some(keepKey);
    return dropped ? rest : emptyOps();
  }
  function failSave(e, site, batch, g){
    if(g !== gen) return R('stale');
    const f = failOf(e);
    if(f.kind === KIND.CONFLICT) return conflict(batch, g);
    pending = mergeOps(batch, pending);   // 못 보낸 고침을 되돌려 다음에 한꺼번에 보낸다
    inflight = null;
    if(f.kind === KIND.STALE){ emit(); return R('stale'); }
    if(!failing) report(e, site);
    failing = true;
    emit();
    return R('failed');
  }
  /* 409 — 고치기를 잠그고 서버 것을 받는다. 글 칸만 새 판에 한 번 얹고(rebased) 나머지는 받은 값. 얹은 글의 저장이 또 409 면 글도 버린다 */
  async function conflict(batch, g){
    const all = mergeOps(batch, pending);
    inflight = null;
    adoptSeq++;
    pending = all.rebased ? emptyOps() : textOnlyOps(all);
    const dropped = all.rebased ? !isEmptyOps(all) : nonText(all);
    load = LOAD.LOADING;
    emit();
    let got;
    try{ got = await fetchChecked(); }
    catch(e){
      if(g !== gen) return R('stale');
      load = LOAD.FAILED;   // 고치기는 잠긴 채 · 글 칸은 남는다 — [다시 시도] 가 받고 남은 글을 한 번 보낸다
      report(e, 'load');
      emit();
      return R('failed');
    }
    if(g !== gen) return R('stale');
    setServer(got);
    load = LOAD.READY;
    failing = false;
    if(dropped) toastMerged();
    const follow = hasWork(pending) ? kickRaw() : null;
    if(!follow) pending = emptyOps();   // 새 판과 같아진 글 — 남기지 않는다(rebased 표시도 함께)
    emit();
    return R('conflict', follow);
  }

  /* ── 👑 프리셋 한 칸 저장 · 적용 — 서버가 칸 하나를 받거나 한 번에 적용한다(디자인 PUT 과 페이지 PATCH 를 나눠 보내지 않는다) ──
     못 보낸 고침을 먼저 보내고 같은 줄에 선다. 409 는 저장과 같은 규칙(받은 값 + 알림) · 그 밖의 실패는 그 자리 번호 한 번(다시 보내지 않는다 — 사람이 다시 누른다). */
  function presetRun(lock, job){
    const r = guard(); if(r) return locked();
    if(busy.size){ toast(MSG.uploading); return Promise.resolve('busy'); }   // 올리는 중인 그림은 아직 주소가 없다
    const g = gen;
    if(lock){ applying = true; emit(); }
    if(hasWork(pending)) kickRaw();   // 줄에서 이 일보다 앞에 선다
    const unlock = () => { if(lock && g === gen){ applying = false; emit(); } };
    return lane(() => (g !== gen ? R('stale') : load !== LOAD.READY ? R('locked') : job(g))).then(settle)
      .then((st) => { unlock(); return st; }, (e) => { unlock(); throw e; });
  }
  function presetFail(e, site, g){
    if(g !== gen) return R('stale');
    if(failOf(e).kind === KIND.CONFLICT){   // 누른 동작이 버려졌다 — 못 보낸 고침이 없어도 «받아왔어요» 를 알린다(사람이 다시 누른다)
      return conflict(emptyOps(), g).then((r) => { if(g === gen && r.status === 'conflict') toastMerged(); return r; });
    }
    report(e, site);
    return R('failed');
  }
  /* 칸 하나 저장 — 응답은 판뿐이라 다시 받아 서버가 씻은 칸을 쓴다(안 그러면 다음 디자인 PUT 이 다른 칸으로 보여 몫을 지운다) */
  function savePreset(i, preset){
    return presetRun(false, async (g) => {
      let v;
      try{ v = await api.putPreset(server.version, i, preset); }
      catch(e){ return presetFail(e, 'preset', g); }
      if(g !== gen) return R('stale');
      server.version = v;
      let got;
      try{ got = await fetchChecked(); }
      catch(e){
        if(g !== gen) return R('stale');
        load = LOAD.FAILED;   // 판이 바뀐 줄은 알지만 값은 모른다 — 고치기를 잠그고 [다시 시도] 받기를 기다린다
        report(e, 'load');
        emit();
        return R('failed');
      }
      if(g !== gen) return R('stale');
      setServer(got);
      if(pending.design && Array.isArray(pending.design.presets) && got.page.themePresets) pending.design.presets[i] = clone(got.page.themePresets[i]);   // 기다리던 디자인이 이 칸을 옛 값으로 덮지 않게
      emit();
      return R('ok');
    });
  }
  /* 칸 적용 — 응답이 바뀐 내 페이지다. 앞 저장이 실패해 고침이 남았으면 적용하지 않는다(적용 뒤 그 고침이 떨어진 그림을 다시 보내면 400) */
  function applyPreset(i){
    const p = presetRun(true, async (g) => {
      if(hasWork(pending)){ SITE.presetApply(); return R('failed'); }   // 앞 저장 실패는 E-MH-22 로 알렸다 — 적용도 안 됐음을 따로 알린다
      pending = emptyOps();   // 남은 것은 server 와 같은 고침뿐(누른 뒤로는 고치기가 잠겨 새 고침이 없다)
      let got;
      try{ got = await api.applyPreset(server.version, i); }
      catch(e){ return presetFail(e, 'presetApply', g); }
      if(g !== gen) return R('stale');
      server.page = clone(got.page);
      server.version = got.version;
      emit();
      return R('ok');
    });
    return p;
  }

  /* 로그아웃 올리기 · 앱 끄기 — 줄이 빌 때까지 기다리고, 못 올린 고침이 있으면 한 번 올린다 */
  async function flush(){
    for(let t = null; t !== tail;){ t = tail; try{ await t; }catch(_){} }
    if(load === LOAD.READY && hasWork(pending)){ failing = false; try{ await kick(); }catch(_){} }
  }

  function reset(){
    gen++;
    viewSt.gen++;
    adoptSeq++;
    load = LOAD.IDLE; server = emptyServer(); deskView = frozen(server.desktop);
    pending = emptyOps(); inflight = null; failing = false;
    busy.clear(); delete preview.avatar; applying = false;
    tail = Promise.resolve(); queued = null; pullP = null; saveActive = false;
    viewSt.owner = null; viewSt.load = LOAD.IDLE; viewSt.page = null; viewSt.desktop = null; viewSt.name = null;
    try{ api.reset(); }catch(_){}
    emit();
  }

  /* API 복귀(0~10초 흩은 뒤) — 받은 채 못 보낸 고침이 있으면 줄에 서서 한 번 보낸다. 또 실패하면 고침은 pending 에 남고 번호는 다시 안 띄운다(failing) — 다음 고침 · 창 닫기 · 끄기를 기다린다 */
  health.onRecover(() => { if(load === LOAD.READY && hasWork(pending)) kick(); });

  render();
  return {
    mine: () => ({ load, page: mineView, pageVersion: server.version, desktop: deskView, desktopVersion: server.desktopVersion, saving: saveActive || !!queued, uploading: busy.size > 0 }),
    page: () => (viewSt.owner && viewSt.page ? viewSt.page : mineView),
    desktop: () => (viewSt.owner && viewSt.desktop ? viewSt.desktop : deskView),
    canEdit,
    avatar: () => (load === LOAD.READY ? mineView.avatar : null),
    view: () => ({ owner: viewSt.owner, load: viewSt.load, page: viewSt.page, desktop: viewSt.desktop, name: viewSt.name }),
    viewing: () => viewSt.owner,
    viewName: () => viewSt.name,
    setViewName: (n) => { if(viewSt.owner){ viewSt.name = (typeof n === 'string' && n.trim()) ? n.trim() : null; } },
    onChange: (fn) => { subs.push(fn); return () => { const i = subs.indexOf(fn); if(i >= 0) subs.splice(i, 1); }; },
    pullMine, ensureMine, openView, closeView,
    setField, setFields, setAvatar, addSticker, editSticker, editStickers, removeSticker, moveSticker, setDesign, resetBg, setDesktop, upload, savePreset, applyPreset,
    save: kick, flush, reset,
    LOAD, MSG, STICKER_MAX,
  };
}

const api = { createMyHomeStore, LOAD, MSG };
if(typeof window !== 'undefined') window.TwMyHomeStore = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
