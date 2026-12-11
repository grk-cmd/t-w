/* playlist-like-api.js — 👍 플레이리스트 «노래가 좋아요» 서버 provider (검사 sim-playlist-like.js)
   책임: 화면(playlist-like-ui.js)이 부르는 net 모양 { read, like } 를 서버 경로로 잇는다. 무엇을 보일지는 playlist-like.js(view).
     · 내 것: GET /v2/me/playlist 의 likes[n0, n1, n2] 에서 그 프리셋의 받은 수(수는 주인만 받는다).
       [프리셋 ▼] 고르기 목록은 같은 응답에서 세 수를 한 번에(readCounts).
     · 남의 것: POST /v2/playlists/query { userCode } 의 likedByMe[bool×3] 에서 «내가 눌렀나»(수는 실려 오지 않는다).
     · 누르기: POST /v2/playlists/likes { userCode, setNo } → 204. 한 계정 · 한 프리셋 · 한 번은 서버가 지킨다(409 PLAYLIST_LIKE_ALREADY).
   신원은 로그인 토큰 — 본문의 userCode 는 «누구의 목록인가» 라는 데이터 주소일 뿐이다.
   ⚠️ 프리셋 번호는 주인의 프리셋 «자리»(0~2)다. 범위 밖이면 요청 0.
   deps: authed(TwApi.authed — get · post) · presetKey(TwPlaylistLike.presetKey) · presets(TwPlaylistLike.PRESETS — 프리셋 수의 정본) · warn(...a)(진단 로그).
   내보냄: window.TwPlaylistLikeApi = { createPlaylistLikeApi, PATHS, likesOf, likedOf, countsOf } — createPlaylistLikeApi(deps) → {
     read(owner, idx, me) → { count(내 것만 · 남의 것은 null), mine } | null(못 읽음 — 화면이 «불러오지 못했어요» · 수는 안 그림)
     like(owner, idx, me) → { ok, reason?: 'self' | 'already' | 'fail' } — 던지지 않는다
     readCounts(me) → [n0, n1, n2](내 세 프리셋의 받은 수) | null(못 읽음 — 0 으로 바꾸지 않는다)
   }
   app.js 보다 먼저 싣는 classic script. */
(function(){
'use strict';

const PATHS = Object.freeze({
  mine: '/v2/me/playlist',
  query: '/v2/playlists/query',
  likes: '/v2/playlists/likes',
});
const ALREADY_CODE = 'PLAYLIST_LIKE_ALREADY';
const SELF_CODE = 'PLAYLIST_LIKE_SELF';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/* 내 목록 data → 그 프리셋의 받은 수. 모양이 틀리면 undefined(못 읽음 — 0 으로 바꾸지 않는다) */
const isCount = (n) => typeof n === 'number' && Number.isInteger(n) && n >= 0;
function likesOf(d, key){
  if(!isObj(d) || !Array.isArray(d.likes)) return undefined;
  const n = d.likes[Number(key)];
  return isCount(n) ? n : undefined;
}
/* 내 목록 data → 프리셋 presets 개의 받은 수. 하나라도 모양이 틀리면 undefined(한 칸만 0 으로 채우지 않는다) */
function countsOf(d, presets){
  if(!isObj(d) || !Array.isArray(d.likes) || !(presets > 0) || d.likes.length < presets) return undefined;
  const out = d.likes.slice(0, presets);
  return out.every(isCount) ? out : undefined;
}
/* 남의 목록 data → 그 프리셋에 내가 눌렀나. 모양이 틀리면 undefined */
function likedOf(d, key){
  if(!isObj(d) || !Array.isArray(d.likedByMe)) return undefined;
  const b = d.likedByMe[Number(key)];
  return typeof b === 'boolean' ? b : undefined;
}

function createPlaylistLikeApi(deps){
  const authed = deps.authed;
  const presetKey = deps.presetKey;
  const presets = deps.presets;
  const warn = deps.warn;

  async function read(owner, idx, me){
    const key = presetKey(idx);
    if(!owner || !me || key === null) return null;
    try{
      if(owner === me){
        const count = likesOf(await authed.get(PATHS.mine, { auth: true }), key);
        if(count === undefined){ warn('[플레이리스트 👍] 내 목록에 likes 가 없어요'); return null; }
        return { count, mine: false };
      }
      const mine = likedOf(await authed.post(PATHS.query, { userCode: owner }), key);
      if(mine === undefined){ warn('[플레이리스트 👍] 남의 목록에 likedByMe 가 없어요'); return null; }
      return { count: null, mine };
    }catch(e){
      warn('[플레이리스트 👍] 읽기 실패', (e && (e.code || e.message)) || e);
      return null;
    }
  }

  async function like(owner, idx, me){
    const key = presetKey(idx);
    if(!owner || !me || key === null) return { ok: false, reason: 'fail' };
    if(owner === me) return { ok: false, reason: 'self' };
    try{
      await authed.post(PATHS.likes, { userCode: owner, setNo: Number(key) });
      return { ok: true };
    }catch(e){
      if(e && e.code === ALREADY_CODE) return { ok: false, reason: 'already' };
      if(e && e.code === SELF_CODE) return { ok: false, reason: 'self' };
      warn('[플레이리스트 👍] 보내기 실패', (e && (e.code || e.message)) || e);
      return { ok: false, reason: 'fail' };
    }
  }

  async function readCounts(me){
    if(!me) return null;
    try{
      const counts = countsOf(await authed.get(PATHS.mine, { auth: true }), presets);
      if(counts === undefined){ warn('[플레이리스트 👍] 내 목록에 세 프리셋 likes 가 없어요'); return null; }
      return counts;
    }catch(e){
      warn('[플레이리스트 👍] 세 프리셋 수 읽기 실패', (e && (e.code || e.message)) || e);
      return null;
    }
  }

  return { read, like, readCounts };
}

const api = Object.freeze({ createPlaylistLikeApi, PATHS, likesOf, likedOf, countsOf });
if(typeof window !== 'undefined') window.TwPlaylistLikeApi = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
