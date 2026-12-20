/* web-login-api.js — 🌐 웹 로그인 provider — 홈페이지 로그인 티켓 · 내 웹 로그인 목록 · 끊기(/v2/me/web-*) (검사 sim-web-login.js)
   책임: 티켓 만들기(POST /v2/me/web-login-tickets) · 웹 로그인 목록(GET /v2/me/web-sessions) · 하나 끊기(DELETE …/{id}) · 전부 끊기(DELETE …).
     서버 모양을 화면이 쓰는 모양으로 맞추는 곳은 여기뿐이다(시각은 ms). 홈페이지 로그인 주소(loginUrlOf)도 여기 한 곳.
   신원: 늘 토큰의 «나» — 세션 id 는 서버가 만든 무작위 id(데이터 주소)이고, 내 것인지는 서버가 본다.
   deps: authed — 로그인 API 통로(TwApi.authed — get(path, { auth }) · post(path, body) · del(path) → Promise<data>)
   내보냄: createWebLoginApi(deps) → {
     issueTicket() → Promise<string> — 한 번 쓰는 티켓. 못 만들면 던진다(ApiError · 모양이 틀리면 code SHAPE)
     listSessions() → Promise<[{ id, deviceLabel, createdAt, lastUsedAt, expiresAt }]> — 시각은 ms. 못 읽으면 던진다(빈 목록으로 바꾸지 않는다)
     revoke(id) → Promise<'ok' | 'gone'> — 'gone' = 서버에 이미 없음(USER_WEB_SESSION_NOT_FOUND). 그 밖의 실패는 던진다
     revokeAll() → Promise<void> — 못 하면 던진다
   }
     순수: sessionsOf · loginUrlOf · PATHS · LOGIN_URL (TwWebLoginApi 위)
   ⚠️ 티켓은 주소의 # 뒤에만 싣는다(loginUrlOf) — # 뒤는 브라우저가 서버로 보내지 않아 앞단 · 서버 접근 기록에 남지 않는다. 티켓을 로그 · 오류 기록에 넘기지 않는다.
   classic script — api-client.js 다음 · web-login.js · app.js 보다 먼저 싣는다(window.TwWebLoginApi). app.js 가 로그인 통로를 넘겨 만든다. */
(function(){
'use strict';

const enc = encodeURIComponent;
const PATHS = Object.freeze({
  tickets: '/v2/me/web-login-tickets',
  sessions: '/v2/me/web-sessions',
  session: (id) => '/v2/me/web-sessions/' + enc(id),
});
const LOGIN_URL = 'https://together-working.com/login';
const GONE_CODE = 'USER_WEB_SESSION_NOT_FOUND';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' && v) ? v : undefined;
const ms = (v) => { const t = typeof v === 'string' ? Date.parse(v) : NaN; return isFinite(t) ? t : undefined; };
const shapeError = () => Object.assign(new Error('응답 모양이 달라요'), { code: 'SHAPE' });

/* 서버 웹 로그인 목록 → 화면 목록. 목록 칸이 없으면 undefined(모름) · 모양이 틀린 줄만 뺀다 */
function sessionsOf(d){
  if(!isObj(d) || !Array.isArray(d.sessions)) return undefined;
  const out = [];
  for(const s of d.sessions){
    if(!isObj(s)) continue;
    const id = str(s.id), deviceLabel = str(s.deviceLabel), createdAt = ms(s.createdAt), lastUsedAt = ms(s.lastUsedAt), expiresAt = ms(s.expiresAt);
    if(!id || !deviceLabel || createdAt === undefined || lastUsedAt === undefined || expiresAt === undefined) continue;
    out.push({ id, deviceLabel, createdAt, lastUsedAt, expiresAt });
  }
  return out;
}

/* 티켓 → 홈페이지 로그인 주소. 티켓은 # 뒤(쿼리에 싣지 않는다) */
function loginUrlOf(ticket){
  if(!str(ticket)) return null;
  return LOGIN_URL + '#t=' + enc(ticket);
}

/** @param {{ authed: { get: Function, post: Function, del: Function } }} deps
 *   authed 는 로그인 API 통로(TwApi.authed — get(path, { auth: true }) · post(path, body) · del(path) → Promise<data> · 실패는 ApiError) */
function createWebLoginApi(deps){
  const authed = deps.authed;

  async function issueTicket(){
    const d = await authed.post(PATHS.tickets, {});
    const t = isObj(d) ? str(d.ticket) : undefined;
    if(!t) throw shapeError();
    return t;
  }

  async function listSessions(){
    const d = await authed.get(PATHS.sessions, { auth: true });
    const list = sessionsOf(d);
    if(!list) throw shapeError();
    return list;
  }

  async function revoke(id){
    if(!str(id)) throw shapeError();
    try{ await authed.del(PATHS.session(id)); return 'ok'; }
    catch(e){ if(e && e.code === GONE_CODE) return 'gone'; throw e; }
  }

  async function revokeAll(){ await authed.del(PATHS.sessions); }

  return { issueTicket, listSessions, revoke, revokeAll };
}

const api = { createWebLoginApi, sessionsOf, loginUrlOf, PATHS, LOGIN_URL };
if(typeof window !== 'undefined') window.TwWebLoginApi = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
