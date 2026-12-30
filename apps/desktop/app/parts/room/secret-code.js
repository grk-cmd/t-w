/* secret-code.js — 🎲 시크릿룸 방장이 코드를 바꾸기: API endpoint 호출 · 답 모양 · «방 안에서 보이는 내 코드» 판정.
   주인은 API+DB — 새 코드 뽑기 · 한 달에 한 번 · 기억한 사람 지우기 · 이용 기간은 모두 서버가 정한다(서버 작업 요청 #1475).
   GET /v2/me/secret-room/code · POST 같은 경로 { requestId, from } → { code, expiresAt, canChange, nextAt, remembered }
     from 은 화면에 보이던 코드 — 다른 PC 에서 이미 바꿨으면 409 SECRET_CODE_STALE. nextAt 은 서버가 센 날이다(앱은 한 달을 세지 않는다).
   [방 안의 코드] 앉아 있는 사람은 들어올 때 쓴 코드를 나갈 때까지 쓴다 — Presence.roomCode() 는 바꾼 뒤에도 옛 코드 그대로다(대화 · 공지 · 집중 주소).
     방장에게 보이고 복사되는 코드만 shown() 이 새 코드로 준다. 내 시크릿룸 안인지도 코드가 아니라 «시크릿룸의 방장» 으로 본다(시크릿룸 방장은 주인으로 고정).
   classic script(window.TwSecretCode) — app.js 가 방 입장 모듈 뒤에서 createSecretCode(deps). 검사: checks/sim-secret-code.js */
(function(){

const PATH = '/v2/me/secret-room/code';
const NOT_FOUND = 'SECRET_ROOM_NOT_FOUND';
const STALE = 'SECRET_CODE_STALE';
const TOO_SOON = 'SECRET_CODE_TOO_SOON';
const TIMEOUT_MS = 5000;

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
 *   api: { get(path: string, opts: object): Promise<any>, post(path: string, body: object, opts: object): Promise<any> },   // TwApi.authed — 실패는 ApiError 로 던진다
 *   requestIds: { idFor(key: string): string, settle(key: string): void },   // 같은 바꾸기를 다시 보낼 때 같은 번호(request-id.js createPending)
 *   enabled: () => boolean,                      // 서버 기능 표 secretCodeChange
 *   isSecretRoomCode: (code: unknown) => boolean,   // 서버가 준 시크릿룸 코드의 모양(room-lobby-provider.js — 한 곳)
 *   isSecretCode: (code: unknown) => boolean,    // 시크릿룸 코드인가(room-state.js — 한 곳)
 *   roomCode: () => string|null,                 // 지금 방 — 들어올 때 쓴 코드
 *   isHost: () => boolean,
 *   mySecretRoom: () => Promise<{ code: string }|null>,   // 읽기 실패는 던진다(room-lobby-provider.js)
 * }} deps
 */
function createSecretCode(deps){
  const { api, requestIds, enabled, isSecretRoomCode, isSecretCode, roomCode, isHost, mySecretRoom } = deps;
  const opts = { auth: true, timeoutMs: TIMEOUT_MS };
  let moved = null;   // { room: 앉아 있는 방의 옛 코드, to: 새 코드 } — 서버 답으로 안 것만

  /** 앉아 있는 내 시크릿룸의 코드가 바뀐 것을 알았을 때(이 PC 에서 바꿈 · 읽어 보니 다른 PC 에서 바뀜) — fn(알던 코드, 새 코드). 위층(app.js)이 건다 */
  const movedFns = [];
  function onMoved(fn){ movedFns.push(fn); }

  function parse(d){
    const s = stateOf(d, isSecretRoomCode);
    if(!s) throw new Error('secret-code: 답 모양이 달라요');
    return s;
  }

  const seatedRoom = () => { const room = roomCode(); return (isSecretCode(room) && isHost()) ? room : null; };
  /* 서버가 준 지금 코드를 앉아 있는 방에 맞춘다 — 알던 코드와 다를 때만 한 번 알린다 */
  function note(room, code){
    if(!room) return;
    const known = movedTo(room) || room;
    if(code === known) return;
    moved = { room, to: code };
    movedFns.forEach((f) => f(known, code));
  }

  /** 지금 코드 · 바꿀 수 있는지 — 시크릿룸이 없거나 끝났으면 null. 그 밖의 실패는 던진다. */
  async function read(){
    const room = seatedRoom();
    let d;
    try{ d = await api.get(PATH, opts); }
    catch(e){ if(e && e.status === 404 && e.code === NOT_FOUND) return null; throw e; }
    const s = parse(d);
    note(room, s.code);
    return s;
  }

  /** 새 코드로 바꾼다 → 새 상태. 실패는 던진다 — 답을 못 받았으면 번호를 남겨, 다시 누를 때 서버가 처음 결과를 돌려준다. */
  async function change(from){
    const key = 'secret-code:' + from, room = seatedRoom();
    let d;
    try{ d = await api.post(PATH, { requestId: requestIds.idFor(key), from }, opts); }
    catch(e){ if(e && e.kind === 'request') requestIds.settle(key); throw e; }
    const s = parse(d);
    if(s.code === from) throw new Error('secret-code: 새 코드가 옛 코드와 같아요');
    requestIds.settle(key);
    note(room, s.code);
    return s;
  }

  /** 이 방을 앉은 채 코드가 바뀌었으면 그 새 코드 · 아니면 null */
  function movedTo(room){ return (moved && moved.room === room) ? moved.to : null; }

  /** 지금 내 시크릿룸 안인가 → { code: 앉아 있는 방 코드 } | null. 읽기 실패는 던진다. */
  async function mineHere(){
    const room = roomCode();
    if(!isSecretCode(room)) return null;
    const s = await mySecretRoom();
    if(!s) return null;
    return (s.code === room || (enabled() && isHost())) ? { code: room } : null;
  }

  /** 방 안에서 보이고 복사될 코드 — 내 시크릿룸이면 지금 코드 · 그 밖은 들어온 코드. 읽기 실패는 던진다(옛 코드를 새 코드인 척하지 않는다). */
  async function shown(){
    const room = roomCode();
    if(!enabled() || !isSecretCode(room) || !isHost()) return room;
    const to = movedTo(room);
    if(to) return to;
    const s = await mySecretRoom();
    return s ? s.code : room;
  }

  /** 방 창이 그려질 때마다 — 들어온 코드와 다르면 show(새 코드) · 확인하지 못하면 show(null). 이미 아는 새 코드는 바로 고친다(옛 코드가 스치지 않게). */
  function paintShown(show){
    const room = roomCode();
    if(!room) return;
    const to = movedTo(room);
    if(to){ show(to); return; }
    const here = (code) => { if(roomCode() === room && code !== room) show(code); };
    shown().then(here, (e) => { console.warn('[방] 지금 방 코드를 확인하지 못했어요', e); here(null); });
  }

  return { read, change, movedTo, mineHere, shown, paintShown, onMoved };
}

window.TwSecretCode = Object.freeze({ PATH, NOT_FOUND, STALE, TOO_SOON, stateOf, createSecretCode });

})();
