/* playlist-like.js — 👍 플레이리스트 «노래가 좋아요» 의 규칙(순수 — DOM · 서버 없음) (검사 sim-playlist-like.js)
   [왜] 받는 사람(주인)에게만 숫자가 보이고 — 누르는 사람에게는 안 보인다 — 누른 사람은 그 플레이리스트(프리셋 하나)에 평생 한 번만 누른다(사용자 결정).
     «한 번» 은 서버가 계정 기준으로 지킨다 — 서버 읽기 · 쓰기는 playlist-like-api.js.
   ⚠️ 프리셋 번호는 주인의 프리셋 «자리» 다(이름 · 곡을 바꿔도 수는 그 자리에 남는다).
   내보냄: window.TwPlaylistLike = { PRESETS, presetKey, view }. app.js 보다 먼저 싣는 classic script. */
(function(){
const PRESETS = 3;      // 플레이리스트 프리셋 수 — playlist.js PL_SETS · 서버 setNo(0~2)와 같다

/* 프리셋 번호 → 칸 이름('0'~'2'). 범위 밖 · 숫자 아님은 null */
function presetKey(idx){
  if(idx === null || idx === undefined || idx === '') return null;   // Number(null) 은 0 이라 1번 프리셋으로 읽힌다
  const n = Number(idx);
  return (Number.isInteger(n) && n >= 0 && n < PRESETS) ? String(n) : null;
}

/* 화면 모양 — 무엇을 보일지만 정한다(DOM 없음).
   ctx = { ro(남의 목록을 보는 중), ownerId, myId, setIdx }, st = { loaded, failed, count, mine, busy }
   → { mode: 'none' | 'count' | 'react', count(내 것일 때만), label, disabled, locked } — 남의 것에는 수를 싣지 않는다(주인만 본다) */
function view(ctx, st){
  const c = ctx || {}, s = st || {};
  const key = presetKey(c.setIdx);
  if(!c.ownerId || !c.myId || key === null) return { mode: 'none' };
  const count = (s.loaded && !s.failed) ? Math.max(0, Number(s.count) || 0) : null;
  if(!c.ro || c.ownerId === c.myId) return { mode: 'count', count };
  const locked = !!s.mine;
  return { mode: 'react', locked,
    label: locked ? '보냈어요 👍' : '노래가 좋아요 👍',
    disabled: locked || !!s.busy || !s.loaded || !!s.failed };
}

const api = Object.freeze({ PRESETS, presetKey, view });
if(typeof window !== 'undefined') window.TwPlaylistLike = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
