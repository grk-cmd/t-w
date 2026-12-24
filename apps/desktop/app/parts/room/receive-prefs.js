/* receive-prefs.js — 🙅 방 초대 · 친구 요청 안 받기(B-1129-7): 받기 설정 · 안 받는 사람 — API endpoint 호출 · 답 모양 · 지금 값 한 벌.
   주인은 API+DB(계정) — 이 PC 에 저장하지 않는다. 막는 일도 서버가 한다(앱이 받은 초대를 따로 거르지 않는다).
   받기를 통째로 끄면 보낸 사람이 안다(ROOM_INVITE_OFF · SOCIAL_REQUEST_OFF · 명함 acceptsRoomInvites · acceptsFriendRequests). 한 사람만 막은 것은 보낸 사람에게 보이지 않는다.
   [endpoint] GET /v2/me/receive-prefs · PATCH /v2/me/receive-prefs { roomInvites?, friendRequests? } ·
     POST /v2/me/receive-prefs/blocked-inviters { userCode } · POST /v2/me/receive-prefs/blocked-inviters/remove { userCode } — 넷 다 같은 답
     (상대 코드는 주소가 아니라 본문에 — 주소는 서버 · 프록시 로그에 남는다)
     { roomInvites, friendRequests, blockedInviters:[{ userCode, name, at }] }(서버 작업 요청 #1385).
   [지금 값] load: 'idle' | 'loading' | 'ready' | 'failed' — 받기 전 · 못 받음은 «모름» 이다(켬 · 끔 · 빈 목록으로 대신하지 않는다).
     쓰기가 성공하면 서버 답으로 바꾼다 · 실패하면 던지고 지금 값은 그대로(화면이 서버 값으로 되돌린다).
   [차례] 불러오는 사이 쓰기(막기 · 다시 받기 · 켬 / 끔)가 먼저 끝나면 늦게 온 불러오기 답은 버린다(wseq).
   [세션] 계정이 바뀌면 reset — 앞 계정 값을 버리고 'idle' 로(gen 으로 늦게 온 앞 계정 답을 버린다).
   classic script(window.TwReceivePrefs) — app.js 가 createReceivePrefs(deps). 검사: checks/sim-receive-prefs.js */
(function(){

const PATH = '/v2/me/receive-prefs';
const BLOCK_PATH = '/v2/me/receive-prefs/blocked-inviters';
const UNBLOCK_PATH = '/v2/me/receive-prefs/blocked-inviters/remove';
const TIMEOUT_MS = 5000;

const msOf = (v) => {
  const t = (typeof v === 'string') ? Date.parse(v) : NaN;
  return isFinite(t) ? t : null;
};

/** 서버 답 → { roomInvites, friendRequests, blocked:[{ userCode, name, at }] }(최근 먼저) · 모양이 틀리면 null(던질 거리).
    줄 하나라도 틀리면(코드 없음 · 같은 사람 두 번 · 이름이 글자 | null 아님 · 시각 못 읽음) 통째로 null — 고쳐 읽지 않고 «못 불러옴» 으로 드러낸다.
    이름 null 은 이름 없는 사람(그릴 때 TwPersonName). 긴 이름은 화면이 말줄임으로 자른다. */
function prefsOf(d){
  if(!d || typeof d !== 'object') return null;
  if(typeof d.roomInvites !== 'boolean' || typeof d.friendRequests !== 'boolean' || !Array.isArray(d.blockedInviters)) return null;
  const blocked = [];
  for(const b of d.blockedInviters){
    if(!b || typeof b.userCode !== 'string' || !b.userCode) return null;
    if(blocked.some((x) => x.userCode === b.userCode)) return null;
    if(b.name !== null && typeof b.name !== 'string') return null;
    const at = msOf(b.at);
    if(at === null) return null;
    blocked.push({ userCode: b.userCode, name: b.name || '', at });
  }
  blocked.sort((a, b) => b.at - a.at);
  return { roomInvites: d.roomInvites, friendRequests: d.friendRequests, blocked };
}

function shapeError(what){ return new Error('receive-prefs: ' + what + ' 답 모양이 달라요'); }

/**
 * @param {{
 *   api: { get(path: string, opts: object): Promise<any>, patch(path: string, body: object, opts: object): Promise<any>,
 *          post(path: string, body: object, opts: object): Promise<any> },   // 로그인 API 통로(TwApi.authed) — 실패는 ApiError 로 던진다
 *   isUserCode: (code: unknown) => boolean,   // 친구 코드 모양(shared/account-store.js validCode — 한 곳)
 * }} deps
 */
function createReceivePrefs(deps){
  const api = deps.api;
  const isUserCode = deps.isUserCode;
  const opts = { auth: true, timeoutMs: TIMEOUT_MS };

  let st = { load: 'idle', prefs: null };
  let gen = 0;
  let wseq = 0;   // 성공한 쓰기 차례 — 그 전에 시작한 불러오기 답은 더 옛 값이라 버린다
  const fns = [];
  const emit = () => { for(const fn of fns.slice()){ try{ fn(st); }catch(e){ console.warn('[receive-prefs] 듣는 쪽이 던짐', e); } } };
  const set = (next) => { st = next; emit(); };

  /** 서버 답을 지금 값으로 — 그새 계정이 바뀌었으면(gen) 버린다 */
  function take(g, d, what, w){
    const p = prefsOf(d);
    if(!p) throw shapeError(what);
    if(g !== gen) return p;
    if(w === undefined) wseq++;   // 쓰기
    else if(w !== wseq) return p;   // 불러오는 사이 쓰기가 먼저 끝남 — 지금 값이 더 새것
    set({ load: 'ready', prefs: p });
    return p;
  }

  /** 불러오기 — 이미 받았거나 받는 중이면 그대로. 실패는 'failed' 로 두고 던지지 않는다(화면이 «다시 시도» 를 그린다). */
  async function load(force){
    if(!force && (st.load === 'ready' || st.load === 'loading')) return;
    const g = gen, w = wseq;
    set({ load: 'loading', prefs: st.prefs });
    try{ take(g, await api.get(PATH, opts), 'load', w); }
    catch(e){ if(g === gen && w === wseq) set({ load: 'failed', prefs: null }); console.warn('[receive-prefs] 불러오기 실패', e); }
  }

  /** 방 초대 받기 · 친구 요청 받기 켬 / 끔 — patch 는 { roomInvites?, friendRequests? } */
  async function setPrefs(patch){
    const body = {};
    for(const k of ['roomInvites', 'friendRequests']){
      if(patch && Object.prototype.hasOwnProperty.call(patch, k)){
        if(typeof patch[k] !== 'boolean') throw new Error('receive-prefs: ' + k + ' 는 참 / 거짓');
        body[k] = patch[k];
      }
    }
    if(!Object.keys(body).length) throw new Error('receive-prefs: 바꿀 칸이 없어요');
    const g = gen;
    return take(g, await api.patch(PATH, body, opts), 'setPrefs');
  }

  function targetOf(code){
    if(!isUserCode(code)) throw new Error('receive-prefs: 친구 코드가 아니에요');
    return { userCode: code };
  }

  /** 이 사람 초대 안 받기 */
  async function block(code){
    const body = targetOf(code);
    const g = gen;
    return take(g, await api.post(BLOCK_PATH, body, opts), 'block');
  }

  /** 다시 받기 */
  async function unblock(code){
    const body = targetOf(code);
    const g = gen;
    return take(g, await api.post(UNBLOCK_PATH, body, opts), 'unblock');
  }

  /** 계정이 바뀜 — 앞 계정 값을 버린다 */
  function reset(){ gen++; set({ load: 'idle', prefs: null }); }

  /** 지금 값이 바뀔 때마다 — 끊는 함수 */
  function onChange(fn){
    fns.push(fn);
    return () => { const i = fns.indexOf(fn); if(i >= 0) fns.splice(i, 1); };
  }

  return { load, setPrefs, block, unblock, reset, onChange, state: () => st };
}

const api = Object.freeze({ PATH, BLOCK_PATH, UNBLOCK_PATH, prefsOf, createReceivePrefs });
if(typeof window !== 'undefined') window.TwReceivePrefs = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;

})();
