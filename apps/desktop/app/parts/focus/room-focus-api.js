/* room-focus-api.js — 📊 시크릿룸 #집중 서버 provider(api) (검사 sim-chat-focus.js)
   책임: 방 집중 기록 읽기 GET /v2/rooms/{방}/focus · 내 «이 방 기록에 올리기» 켜고 끄기 PUT …/focus/me { optedIn } · 내 기록 지우기 DELETE …/focus/me.
     서버 모양 { today, optedIn, rows:[{ userCode, name, todaySec, weekSec, totalSec }] } 을 화면 모양으로 맞추는 곳은 여기뿐이다.
   ⚠️ 쌓기(POST …/focus/accruals)는 여기에 없다 — 내 집중 쌓기와 한 요청이라 focus-api.js(accrue 의 room)가 맡는다(같은 초를 두 길로 보내지 않게).
   켬 표시의 주인은 서버다 — 이 PC 에 두지 않는다. 옛 PC 칸 tw.roomFocus.{내 id}.{방} 은 chat-focus.js migrateOptIn 이 한 번 서버로 옮기고 지운다.
   실패: 던지지 않고 { ok:false, code, reason?, common?, err }. 번역은 공통 장치 TwApiErrors.translate(err, ERRORS) — 기능 표(REASONS)면 reason(사람이 읽는 말),
     공통 code 면 common:true(화면이 TwApiErrors.store.notify), 그 밖(닿지 못함 · 모르는 code)은 둘 다 없이(화면이 그 자리 번호).
   신원: 늘 토큰의 «나» — 경로의 방 코드는 데이터 주소일 뿐이다(방에 있나는 서버가 본다).
   deps: authed(TwApi.authed) · errs(TwApiErrors — translate · COMMON) · warn(...a)
   classic script(window.TwRoomFocusApi) — app.js 보다 먼저 싣는다. app.js 가 createRoomFocusApi(deps) 를 chat-focus.js provider 로 넘긴다. */
(function(){
'use strict';

const enc = encodeURIComponent;
const PATHS = Object.freeze({
  board: (room) => '/v2/rooms/' + enc(room) + '/focus',
  me: (room) => '/v2/rooms/' + enc(room) + '/focus/me',
});
const REASONS = Object.freeze({
  CHAT_NOT_IN_ROOM: '방에 들어와 있을 때만 바꿀 수 있어요',
  CHAT_NOT_SECRET_ROOM: '시크릿룸에서만 쓸 수 있어요',
  LICENSE_SECRET_ROOM_NOT_FOUND: '끝난 시크릿룸이에요',
});
const ERRORS = Object.freeze(Object.fromEntries(Object.keys(REASONS).map((k) => [k, Object.freeze({ action: 'notice', notice: null })])));
const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const nat = (v) => (typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : undefined);

/** 서버 기록판 → { today, optedIn, rows:[{ id, name, today, week, total }] }. 봉투 모양이 틀리면 null · 모양이 틀린 줄은 뺀다 */
function boardOf(d){
  if(!isObj(d) || typeof d.today !== 'string' || typeof d.optedIn !== 'boolean' || !Array.isArray(d.rows)) return null;
  const rows = [];
  for(const r of d.rows){
    if(!isObj(r) || typeof r.userCode !== 'string' || !r.userCode) continue;
    const today = nat(r.todaySec), week = nat(r.weekSec), total = nat(r.totalSec);
    if(today === undefined || week === undefined || total === undefined) continue;
    rows.push({ id: r.userCode, name: typeof r.name === 'string' ? r.name : null, today, week, total });
  }
  return { today: d.today, optedIn: d.optedIn, rows };
}
/** 실패 하나 → { ok:false, code, reason?, common?, err }. errs = TwApiErrors(translate · COMMON) */
function failOf(e, errs){
  const t = errs.translate(e, ERRORS);
  const r = { ok: false, code: t.code, err: e };
  if(own(REASONS, t.code)) r.reason = REASONS[t.code];
  else if(own(errs.COMMON, t.code)) r.common = true;
  return r;
}

/** @param {{ authed: { get: Function, put: Function, del: Function }, errs: { translate: Function, COMMON: object }, warn: (...a: any[]) => void }} deps */
function createRoomFocusApi(deps){
  const authed = deps.authed;
  const errs = deps.errs;
  const warn = deps.warn;
  const fail = (what, e) => { warn('[집중 기록] ' + what + ' 실패', (e && (e.code || e.message)) || e); return failOf(e, errs); };

  /** 기록판 한 번 — { ok:true, board } | { ok:false, … } */
  async function board(room){
    if(!room) return { ok: false, code: '' };
    try{
      const b = boardOf(await authed.get(PATHS.board(room), { auth: true }));
      if(!b) return fail('읽기', Object.assign(new Error('응답 모양이 달라요'), { code: 'SHAPE' }));
      return { ok: true, board: b };
    }catch(e){ return fail('읽기', e); }
  }
  /** 켜기 · 끄기 — { ok:true, optedIn } */
  async function setOptedIn(room, on){
    if(!room) return { ok: false, code: '' };
    try{
      const d = await authed.put(PATHS.me(room), { optedIn: on === true });
      if(!isObj(d) || typeof d.optedIn !== 'boolean') return fail('켜고 끄기', Object.assign(new Error('응답 모양이 달라요'), { code: 'SHAPE' }));
      return { ok: true, optedIn: d.optedIn };
    }catch(e){ return fail('켜고 끄기', e); }
  }
  async function removeMine(room){
    if(!room) return { ok: false, code: '' };
    try{ await authed.del(PATHS.me(room)); return { ok: true }; }
    catch(e){ return fail('지우기', e); }
  }
  return { board, setOptedIn, removeMine };
}

const api = Object.freeze({ PATHS, REASONS, ERRORS, boardOf, failOf, createRoomFocusApi });
if(typeof window !== 'undefined') window.TwRoomFocusApi = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
