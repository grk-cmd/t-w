/* chat-notice-api.js — 📢 시크릿룸 공지 서버 provider(api · realtime) (검사 sim-chat-notice.js)
   책임: 공지 목록 GET /v2/rooms/{방}/notices · 쓰기 POST { text, requestId } · 고치기 · 고정 PATCH …/{id} { text? , pinned? } · 지우기 DELETE …/{id}.
     서버 모양 { notices: [{ id, text, pinned, createdAt }] } 을 화면 모양 [{ id, text, pin, ts(ms) }] 으로 맞추는 곳은 여기뿐이다.
   받기: subscribe(room, cb) 가 한 번 GET 하고, realtime 알림 roomNotices(subject = 방 코드) · 오래 끊겼다 붙음(resync) 때 다시 GET 한다.
     내가 쓴 뒤에도 그 방 구독을 다시 GET 한다(방장이 좌석에 없으면 알림이 안 온다).
     ⚠️ GET 은 한 구독에 한 번에 하나 — 받는 중에 다시 받기가 오면 표시만 하고 지금 답을 버린 뒤 한 번 더 GET 한다(api-client 가 같은 경로의 GET 을 합쳐 쓰기 전 스냅샷을 돌려주지 않게).
     cb(목록) · 읽기 실패면 cb(null) 을 한 번 부르고 그 구독은 끝난다(알림도 뗀다) — 다음 subscribe 가 다시 건다(chat-notice.js start).
   고정: 서버가 PATCH pinned:true 때 다른 고정을 먼저 푼다 — 앱이 다른 공지를 따로 풀지 않는다.
   쓰기 실패: 던지지 않고 { ok:false, code, reason?, common?, err }. 번역은 공통 장치 TwApiErrors.translate(err, ERRORS) — 기능 표(ERRORS)에 있으면 reason(사람이 읽는 말),
     공통 code(로그인 · 너무 잦음 · 잘못된 요청 등)면 common:true(화면이 TwApiErrors.store.notify 로 공통 번호), 그 밖(닿지 못함 · 모르는 code)은 둘 다 없이(화면이 E-CHAT-06).
   requestId: 쓰기(POST)는 «방 + 글» 마다 한 번호 — 서버에 닿지 못해(unavailable) 다시 보내면 같은 번호(두 번 안 올라감) · 서버가 답했으면 놓는다.
   신원: 늘 토큰의 «나» — 경로의 방 코드는 데이터 주소일 뿐이다(방장 · 방에 있나는 서버가 본다).
   deps: authed(TwApi.authed) · rtOn(kind, fn) → 해제(TwRtHub.store.on) · pending()(TwRequestId.createPending) · errs(TwApiErrors — translate · COMMON) · warn(...a)
   classic script(window.TwChatNoticeApi) — app.js 보다 먼저 싣는다. app.js 가 createChatNoticeApi(deps) 를 chat-notice.js provider 로 넘긴다. */
(function(){
'use strict';

const enc = encodeURIComponent;
const PATHS = Object.freeze({
  list: (room) => '/v2/rooms/' + enc(room) + '/notices',
  one: (room, id) => '/v2/rooms/' + enc(room) + '/notices/' + enc(id),
});
const RT_KIND = 'roomNotices';
const MAX_PER_ROOM = 20;   // 서버 RoomNotice.MAX_PER_ROOM 과 같다(넘으면 CHAT_NOTICE_FULL)
/* 서버가 쓰기(SecretRoomAccess.hostRoom · RoomNoticeService)에서 규칙으로 거절한 code → 사람이 읽는 말. TwApiErrors.translate 에 넘기는 기능 표(공통보다 먼저 본다) */
const REASONS = Object.freeze({
  CHAT_NOTICE_FULL: '공지는 ' + MAX_PER_ROOM + '개까지예요',
  CHAT_HOST_ONLY: '방장만 공지를 쓸 수 있어요',
  CHAT_NOTICE_NOT_FOUND: '이미 지워진 공지예요',
  CHAT_NOT_SECRET_ROOM: '시크릿룸에서만 공지를 쓸 수 있어요',
  LICENSE_SECRET_ROOM_NOT_FOUND: '끝난 시크릿룸이에요',
});
const ERRORS = Object.freeze(Object.fromEntries(Object.keys(REASONS).map((k) => [k, Object.freeze({ action: 'notice', notice: null })])));

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** 서버 목록 → [{ id, text, pin, ts }]. 봉투 모양이 틀리면 null · 모양이 틀린 줄은 뺀다 */
function itemsOf(d){
  if(!isObj(d) || !Array.isArray(d.notices)) return null;
  const out = [];
  for(const n of d.notices){
    if(!isObj(n) || typeof n.id !== 'string' || !n.id || typeof n.text !== 'string' || typeof n.pinned !== 'boolean') continue;
    const ts = Date.parse(n.createdAt);
    if(!isFinite(ts)) continue;
    out.push({ id: n.id, text: n.text, pin: n.pinned, ts });
  }
  return out;
}
const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
/** 실패 하나 → { ok:false, code, reason?, common?, err }. errs = TwApiErrors(translate · COMMON) */
function failOf(e, errs){
  const t = errs.translate(e, ERRORS);
  const r = { ok: false, code: t.code, err: e };
  if(own(REASONS, t.code)) r.reason = REASONS[t.code];
  else if(own(errs.COMMON, t.code)) r.common = true;
  return r;
}

/**
 * @param {{
 *   authed: { get: Function, post: Function, patch: Function, del: Function },
 *   rtOn: (kind: string, fn: (n: { subject: string|null, resync: boolean }) => void) => () => void,
 *   pending: () => { idFor: (key: string) => string, settle: (key: string) => void },
 *   errs: { translate: Function, COMMON: object },
 *   warn: (...a: any[]) => void,
 * }} deps
 */
function createChatNoticeApi(deps){
  const authed = deps.authed;
  const rtOn = deps.rtOn;
  const warn = deps.warn;
  const errs = deps.errs;
  const ids = deps.pending();
  const loaders = new Map();   // 방 → 그 방 구독들의 «다시 받기» 함수(Set)

  function refresh(room){ const s = loaders.get(room); if(s) s.forEach((fn) => fn()); }

  /** 목록 구독 — cb(목록) · 실패면 cb(null) 뒤 끝. 돌려주는 함수가 해제 */
  function subscribe(room, cb){
    if(!room) return () => {};
    let live = true, offRt = null, inflight = false, again = false;
    const end = () => {
      if(!live) return;
      live = false;
      if(offRt){ offRt(); offRt = null; }
      const s = loaders.get(room); if(s){ s.delete(load); if(!s.size) loaders.delete(room); }
    };
    /* 받는 중에 또 받으라면 지금 답은 낡았을 수 있다 — 버리고 한 번 더(true 를 돌려주면 그 답은 쓰지 않는다) */
    const rerun = () => { if(!again) return false; again = false; load(); return true; };
    function load(){
      if(!live) return;
      if(inflight){ again = true; return; }
      inflight = true;
      authed.get(PATHS.list(room), { auth: true }).then((d) => {
        inflight = false;
        if(!live || rerun()) return;
        const items = itemsOf(d);
        if(!items){ warn('[공지] 목록 모양이 달라요'); end(); cb(null); return; }
        cb(items);
      }, (e) => {
        inflight = false;
        if(!live || rerun()) return;
        warn('[공지] 목록 읽기 실패', (e && (e.code || e.message)) || e);
        end(); cb(null);
      });
    }
    if(!loaders.has(room)) loaders.set(room, new Set());
    loaders.get(room).add(load);
    offRt = rtOn(RT_KIND, (n) => { if(n && (n.resync || n.subject === room)) load(); });
    load();
    return end;
  }

  /* 쓰기 한 번 — 성공하면 그 방 구독을 다시 받는다 */
  async function write(room, what, send){
    try{
      const data = await send();
      refresh(room);
      return { ok: true, data };
    }catch(e){
      warn('[공지] ' + what + ' 실패', (e && (e.code || e.message)) || e);
      const r = failOf(e, errs);
      if(r.code === 'CHAT_NOTICE_NOT_FOUND') refresh(room);   // 다른 곳에서 이미 지웠다 — 목록을 맞춘다
      return r;
    }
  }

  async function add(room, text){
    if(!room) return { ok: false, code: '' };
    const key = room + '\n' + text;
    const requestId = ids.idFor(key);
    const r = await write(room, '쓰기', () => authed.post(PATHS.list(room), { text, requestId }));
    if(r.ok || !(r.err && r.err.kind === 'unavailable')) ids.settle(key);   // 닿지 못했을 때만 같은 번호를 남긴다
    if(!r.ok) return r;
    return { ok: true, id: isObj(r.data) && typeof r.data.id === 'string' ? r.data.id : null };
  }
  function edit(room, id, text){
    if(!room || !id) return Promise.resolve({ ok: false, code: '' });
    return write(room, '고치기', () => authed.patch(PATHS.one(room, id), { text })).then(okOnly);
  }
  function remove(room, id){
    if(!room || !id) return Promise.resolve({ ok: false, code: '' });
    return write(room, '지우기', () => authed.del(PATHS.one(room, id))).then(okOnly);
  }
  function pin(room, id, on){
    if(!room || !id) return Promise.resolve({ ok: false, code: '' });
    return write(room, '고정', () => authed.patch(PATHS.one(room, id), { pinned: on === true })).then(okOnly);
  }
  const okOnly = (r) => (r.ok ? { ok: true } : r);

  return { subscribe, add, edit, remove, pin };
}

const api = Object.freeze({ PATHS, RT_KIND, MAX_PER_ROOM, REASONS, ERRORS, itemsOf, failOf, createChatNoticeApi });
if(typeof window !== 'undefined') window.TwChatNoticeApi = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
