/* secret-remember.js — 🔑 시크릿룸 코드 기억(B-1129-5): 들어온 사람이 다음부터 코드 없이 들어가게 — API endpoint 호출 · 답 모양.
   주인은 API+DB(시크릿룸 기록에 «기억 켬» 깃발 · 기억한 사람 목록) — 이 PC 는 진짜 코드를 저장하지 않는다(#1070 그대로).
   [손님] 남의 시크릿룸에 들어가면 POST /v2/me/secret-keys { code } → { remembered, key? }. key 는 코드가 아닌 서버의 열쇠 id —
     최근 방 줄(recent-rooms.js)에 남겨 🔑 를 그리고, 누르면 POST /v2/me/secret-keys/open { key } → { code } 로 그 코드를 받아 들어간다(열쇠는 경로에 넣지 않는다 — 접속 로그에 남는다).
     방장이 기억을 지웠거나 껐거나 코드가 바뀌었으면 404(SECRET_KEY_GONE) → «지워짐»(null) — 줄의 key 를 버리고 코드를 묻는다.
   [방장] GET /v2/me/secret-room/remembered → { remember, members:[{ id, name, at, friend }] } · PATCH /v2/me/secret-room { remember }
     (끄면 서버가 목록을 모두 지운다) · POST /v2/me/secret-room/remembered/forget { ids } 또는 { all: true }
     id 는 서버가 만든 기억 한 줄의 id(손님 userCode 가 아니다) · friend 는 서버가 정한 «방장의 친구인가». → 새 { remember, members }.
   실패는 던진다(화면이 «불러오지 못했어요» · 오류 번호로) — 빈 목록 · «기억 안 함» 으로 바꾸지 않는다.
   classic script(window.TwSecretRemember) — app.js 가 createSecretRemember(deps). 검사: checks/sim-secret-remember.js */
(function(){

const KEYS_PATH = '/v2/me/secret-keys';
const OPEN_PATH = '/v2/me/secret-keys/open';
const OWNER_PATH = '/v2/me/secret-room';
const MEMBERS_PATH = '/v2/me/secret-room/remembered';
const FORGET_PATH = '/v2/me/secret-room/remembered/forget';
const GONE_CODE = 'SECRET_KEY_GONE';
const TIMEOUT_MS = 5000;
const KEY_RE = /^[A-Za-z0-9_-]{1,64}$/;   // 열쇠 id 모양 — 이 한 곳(최근 방 줄은 모양을 보지 않고 open 이 거른다)
const NAME_MAX = 40;

const isKey = (k) => typeof k === 'string' && KEY_RE.test(k);

const msOf = (v) => {
  if(typeof v === 'number' && isFinite(v)) return v;
  const t = (typeof v === 'string') ? Date.parse(v) : NaN;
  return isFinite(t) ? t : null;
};

/** POST secret-keys 답 → { remembered, key|null } · 모양이 틀리면 null(던질 거리) */
function learnOf(d){
  if(!d || typeof d !== 'object' || typeof d.remembered !== 'boolean') return null;
  if(!d.remembered) return { remembered: false, key: null };
  return isKey(d.key) ? { remembered: true, key: d.key } : null;
}

/** POST secret-keys/open 답 → 코드 · 모양이 틀리면 null. isSecretRoomCode 는 방 코드 판정 한 곳(room-entry isRoomCode + room-state isSecretCode) */
function codeOf(d, isSecretRoomCode){ return (d && typeof d === 'object' && isSecretRoomCode(d.code)) ? d.code : null; }

/** 방장 목록 답 → { remember, members:[{ id, name, at, friend }] }(최근 순) · 모양이 틀리면 null. 이상한 줄은 버린다. */
function membersOf(d){
  if(!d || typeof d !== 'object' || typeof d.remember !== 'boolean' || !Array.isArray(d.members)) return null;
  const members = [];
  for(const m of d.members){
    if(!m || typeof m.id !== 'string' || !m.id || typeof m.friend !== 'boolean') continue;
    if(members.some((x) => x.id === m.id)) continue;
    members.push({ id: m.id, name: (typeof m.name === 'string') ? m.name.slice(0, NAME_MAX) : '', at: msOf(m.at), friend: m.friend });
  }
  members.sort((a, b) => (b.at || 0) - (a.at || 0));
  return { remember: d.remember, members };
}

function shapeError(what){ return new Error('secret-remember: ' + what + ' 답 모양이 달라요'); }

/**
 * @param {{
 *   isRoomCode: (code: unknown) => boolean,     // 방 코드 모양(room-entry.js — 한 곳)
 *   isSecretCode: (code: unknown) => boolean,   // 시크릿룸 코드인가(room-state.js — 한 곳)
 *   api: { get(path: string, opts: object): Promise<any>, post(path: string, body: object, opts: object): Promise<any>, patch(path: string, body: object, opts: object): Promise<any> },   // 로그인 API 통로(TwApi.authed) — 실패는 ApiError 로 던진다
 * }} deps
 */
function createSecretRemember(deps){
  const api = deps.api;
  const isRoomCode = deps.isRoomCode;
  const isSecretCode = deps.isSecretCode;
  const isSecretRoomCode = (c) => isRoomCode(c) && isSecretCode(c);
  const opts = { auth: true, timeoutMs: TIMEOUT_MS };

  /** 남의 시크릿룸에 들어온 뒤 — 기억해 줬으면 { remembered:true, key } · 아니면 { remembered:false, key:null } */
  async function learn(code){
    if(!isSecretRoomCode(code)) throw new Error('secret-remember: 시크릿룸 코드가 아니에요');
    const r = learnOf(await api.post(KEYS_PATH, { code }, opts));
    if(!r) throw shapeError('learn');
    return r;
  }

  /** 🔑 줄을 눌렀다 — 코드 · 지워졌으면 null. 그 밖의 실패는 던진다. */
  async function open(key){
    if(!isKey(key)) return null;
    let d;
    try{ d = await api.post(OPEN_PATH, { key }, opts); }
    catch(e){ if(e && e.status === 404 && e.code === GONE_CODE) return null; throw e; }
    const code = codeOf(d, isSecretRoomCode);
    if(!code) throw shapeError('open');
    return code;
  }

  async function members(){
    const r = membersOf(await api.get(MEMBERS_PATH, opts));
    if(!r) throw shapeError('members');
    return r;
  }

  /** 기억 켜기 · 끄기(끄면 서버가 목록을 모두 지운다) → 새 { remember, members } */
  async function setRemember(on){
    const r = membersOf(await api.patch(OWNER_PATH, { remember: on === true }, opts));
    if(!r) throw shapeError('setRemember');
    return r;
  }

  /** 고른 사람 지우기(ids) · 'all' 이면 모두 → 새 { remember, members } */
  async function forget(who){
    const body = (who === 'all') ? { all: true } : { ids: Array.isArray(who) ? who.filter((x) => typeof x === 'string' && x) : [] };
    if(body.ids && !body.ids.length) throw new Error('secret-remember: 지울 사람이 없어요');
    const r = membersOf(await api.post(FORGET_PATH, body, opts));
    if(!r) throw shapeError('forget');
    return r;
  }

  return { learn, open, members, setRemember, forget };
}

window.TwSecretRemember = Object.freeze({ KEYS_PATH, OPEN_PATH, OWNER_PATH, MEMBERS_PATH, FORGET_PATH, GONE_CODE, isKey, learnOf, codeOf, membersOf, createSecretRemember });

})();
