/* chat-notice-api.js — 📢 시크릿룸 공지 서버 provider(api · realtime) (검사 sim-chat-notice.js)
   책임: 공지 목록 GET /v2/rooms/{방}/notices · 쓰기 POST { text, requestId } · 고치기 · 고정 PATCH …/{id} { text? , pinned? } · 지우기 DELETE …/{id}.
     서버 모양 { notices: [{ id, text, pinned, createdAt }] } 을 화면 모양 [{ id, text, pin, ts(ms) }] 으로 맞추는 곳은 여기뿐이다.
   받기: subscribe(room, cb) 가 한 번 GET 하고, realtime 알림 roomNotices(subject = 방 코드) · 오래 끊겼다 붙음(resync) 때 다시 GET 한다.
     내가 쓴 뒤에도 그 방 구독을 다시 GET 한다(방장이 좌석에 없으면 알림이 안 온다 · 같은 경로를 동시에 부르면 api-client 가 요청 하나로 합친다).
     cb(목록) · 읽기 실패면 cb(null) 을 한 번 부르고 그 구독은 끝난다(알림도 뗀다) — 다음 subscribe 가 다시 건다(chat-notice.js start).
   고정: 서버가 PATCH pinned:true 때 다른 고정을 먼저 푼다 — 앱이 다른 공지를 따로 풀지 않는다.
   쓰기 실패: 던지지 않고 { ok:false, code, reason?, err }. reason 은 규칙으로 거절된 경우의 사람이 읽는 말(REASONS) · 그 밖은 reason 없이(화면이 E-CHAT-06).
   requestId: 쓰기(POST)는 «방 + 글» 마다 한 번호 — 서버에 닿지 못해(unavailable) 다시 보내면 같은 번호(두 번 안 올라감) · 서버가 답했으면 놓는다.
   신원: 늘 토큰의 «나» — 경로의 방 코드는 데이터 주소일 뿐이다(방장 · 방에 있나는 서버가 본다).
   deps: authed(TwApi.authed) · rtOn(kind, fn) → 해제(TwRtHub.store.on) · pending()(TwRequestId.createPending) · warn(...a)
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
/* 서버가 규칙으로 거절한 code → 사람이 읽는 말. 표에 없는 code · 닿지 못함은 reason 없이(E-CHAT-06) */
const REASONS = Object.freeze({
  CHAT_NOTICE_FULL: '공지는 ' + MAX_PER_ROOM + '개까지예요',
  CHAT_HOST_ONLY: '방장만 공지를 쓸 수 있어요',
  CHAT_NOTICE_NOT_FOUND: '이미 지워진 공지예요',
  CHAT_NOT_SECRET_ROOM: '시크릿룸에서만 공지를 쓸 수 있어요',
  LICENSE_SECRET_ROOM_NOT_FOUND: '끝난 시크릿룸이에요',
  CHAT_NOT_IN_ROOM: '방에 들어와 있을 때만 공지를 쓸 수 있어요',
});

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
/** 실패 하나 → { ok:false, code, reason?, err } */
function failOf(e){
  const code = (e && typeof e.code === 'string') ? e.code : '';
  const r = { ok: false, code, err: e };
  if(Object.prototype.hasOwnProperty.call(REASONS, code)) r.reason = REASONS[code];
  return r;
}

/**
 * @param {{
 *   authed: { get: Function, post: Function, patch: Function, del: Function },
 *   rtOn: (kind: string, fn: (n: { subject: string|null, resync: boolean }) => void) => () => void,
 *   pending: () => { idFor: (key: string) => string, settle: (key: string) => void },
 *   warn: (...a: any[]) => void,
 * }} deps
 */
function createChatNoticeApi(deps){
  const authed = deps.authed;
  const rtOn = deps.rtOn;
  const warn = deps.warn;
  const ids = deps.pending();
  const loaders = new Map();   // 방 → 그 방 구독들의 «다시 받기» 함수(Set)

  function refresh(room){ const s = loaders.get(room); if(s) s.forEach((fn) => fn()); }

  /** 목록 구독 — cb(목록) · 실패면 cb(null) 뒤 끝. 돌려주는 함수가 해제 */
  function subscribe(room, cb){
    if(!room) return () => {};
    let live = true, seq = 0, offRt = null;
    const end = () => {
      if(!live) return;
      live = false;
      if(offRt){ offRt(); offRt = null; }
      const s = loaders.get(room); if(s){ s.delete(load); if(!s.size) loaders.delete(room); }
    };
    function load(){
      if(!live) return;
      const my = ++seq;
      authed.get(PATHS.list(room), { auth: true }).then((d) => {
        if(!live || my !== seq) return;
        const items = itemsOf(d);
        if(!items){ warn('[공지] 목록 모양이 달라요'); end(); cb(null); return; }
        cb(items);
      }, (e) => {
        if(!live || my !== seq) return;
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
      const r = failOf(e);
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

const api = Object.freeze({ PATHS, RT_KIND, MAX_PER_ROOM, REASONS, itemsOf, failOf, createChatNoticeApi });
if(typeof window !== 'undefined') window.TwChatNoticeApi = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
