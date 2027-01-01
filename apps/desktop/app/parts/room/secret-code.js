/* secret-code.js — 🎲 시크릿룸 방장이 코드를 바꾸기: 읽기 · 바꾸기 · 답 모양 · «지금 내 시크릿룸 안인가» 판정.
   주인은 API+DB — 새 코드 뽑기 · 한 달에 한 번 · 기억한 사람 지우기 · 이용 기간은 모두 서버가 정한다.
   GET · POST /v2/me/secret-room/code — 둘 다 답은 { code, expiresAt, canChange, nextAt, remembered }. POST 본문은 { requestId, from }.
     from 은 화면에 보이던 코드 — 다른 PC 에서 이미 바꿨으면 409 STALE. nextAt 은 서버가 센 날이다(앱은 한 달을 세지 않는다).
   바꾸면 서버가 방을 닫는다 — 나갔다가 새 코드로 다시 들어가기는 방 입장 모듈(room-entry.js switchSecretRoom)이 하고, 둘은 secret-room-setup.js 가 잇는다.
   classic script(window.TwSecretCode) — app.js 가 방 입장 모듈 뒤에서 createSecretCode(deps). 검사: checks/sim-secret-code.js */
(function(){

const CODE_PATH = '/v2/me/secret-room/code';
const TIMEOUT_MS = 10000;   // 바꾸기는 서버가 대화 · 공지 · 집중 기록까지 옮긴 뒤 답한다
const NOT_FOUND = 'LICENSE_SECRET_ROOM_NOT_FOUND';
const STALE = 'LICENSE_SECRET_ROOM_CODE_STALE';
const TOO_SOON = 'LICENSE_SECRET_ROOM_CODE_TOO_SOON';

const msOf = (v) => { const t = (typeof v === 'string') ? Date.parse(v) : NaN; return isFinite(t) ? t : null; };

/** 답 → { code, expiresAt(ms | null 영구), canChange, nextAt(ms), remembered } · 모양이 틀리면 null(던질 거리) */
function stateOf(d, isSecretRoomCode){
  if(!d || typeof d !== 'object' || !isSecretRoomCode(d.code) || typeof d.canChange !== 'boolean') return null;
  const nextAt = msOf(d.nextAt), expiresAt = (d.expiresAt === null) ? null : msOf(d.expiresAt);
  if(nextAt === null || (d.expiresAt !== null && expiresAt === null)) return null;
  if(!Number.isInteger(d.remembered) || d.remembered < 0) return null;
  return { code: d.code, expiresAt, canChange: d.canChange, nextAt, remembered: d.remembered };
}

/**
 * @param {{
 *   api: { get(path: string, opts: object): Promise<any>, post(path: string, body: object, opts: object): Promise<any> },   // 로그인 API 통로(TwApi.authed) — 실패는 ApiError 로 던진다
 *   requestIds: { idFor(key: string): string, settle(key: string): void },   // 같은 바꾸기를 다시 보낼 때 같은 번호(request-id.js createPending)
 *   isSecretRoomCode: (code: unknown) => boolean,   // 서버가 준 시크릿룸 코드의 모양(room-lobby-provider.js — 한 곳)
 *   roomCode: () => string|null,                 // 지금 방 · 방 밖이면 null
 *   mySecretRoom: () => Promise<{ code: string }|null>,   // 읽기 실패는 던진다(room-lobby-provider.js)
 * }} deps
 */
function createSecretCode(deps){
  const { api, requestIds, isSecretRoomCode, roomCode, mySecretRoom } = deps;
  const opts = { auth: true, timeoutMs: TIMEOUT_MS };

  function parse(d){
    const s = stateOf(d, isSecretRoomCode);
    if(!s) throw new Error('secret-code: 답 모양이 달라요');
    return s;
  }

  /** 지금 코드 · 바꿀 수 있는지 — 시크릿룸이 없거나 끝났으면 null. 그 밖의 실패는 던진다. */
  async function read(){
    let d;
    try{ d = await api.get(CODE_PATH, opts); }
    catch(e){ if(e && e.status === 404 && e.code === NOT_FOUND) return null; throw e; }
    return parse(d);
  }

  /** 새 코드로 바꾼다 → 새 상태. 실패는 던진다 — 답을 못 받았으면 번호를 남겨, 다시 누를 때 서버가 처음 결과를 돌려준다. */
  async function change(from){
    const key = 'secret-code:' + from;
    let d;
    try{ d = await api.post(CODE_PATH, { requestId: requestIds.idFor(key), from }, opts); }
    catch(e){ if(e && e.kind === 'request') requestIds.settle(key); throw e; }
    const s = parse(d);
    if(s.code === from) throw new Error('secret-code: 새 코드가 옛 코드와 같아요');
    requestIds.settle(key);
    return s;
  }

  /** 지금 내 시크릿룸 안인가. 읽기 실패는 던진다. */
  async function mineHere(){
    const room = roomCode();
    if(!isSecretRoomCode(room)) return false;
    const s = await mySecretRoom();
    return !!s && s.code === room;
  }

  return { read, change, mineHere };
}

window.TwSecretCode = Object.freeze({ CODE_PATH, NOT_FOUND, STALE, TOO_SOON, stateOf, createSecretCode });

})();
