/* friend-groups.js — 👥 마이홈 친구 목록의 묶음 나누기 규칙(순수 — DOM · 서버 없음) (검사 sim-friend-groups.js)
   [왜] 즐겨찾기한 친구는 «⭐ 즐겨찾기» 묶음으로 맨 위에 따로 둔다 — 접속 상태가 바뀌어도 늘 같은 자리에 있게(사용자 결정 12-10).
     나머지는 예전처럼 온라인 · 오프라인. 묶음 안은 이름 차례.
   ★ favorite 이 참일 때만 즐겨찾기다 — 모름(필드 없음)은 즐겨찾기가 아닌 쪽에 둔다(목록을 못 그리게 막지 않는다).
   내보냄: window.TwFriendGroups = { LABEL, groupsOf }
     groupsOf(ids, get) → [{ key: 'fav' | 'on' | 'off', label, ids }] — 늘 세 묶음 · 이 차례. get(id) → 친구 칸 { name, online, favorite? }
   myhome-inbox.js · app.js 보다 먼저 싣는 classic script. */
(function(){
'use strict';

const LABEL = Object.freeze({ fav: '⭐ 즐겨찾기', on: '온라인', off: '오프라인' });

function groupsOf(ids, get){
  const list = Array.isArray(ids) ? ids.slice() : [];
  const nameOf = (id) => String((get(id) || {}).name || '');
  list.sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const fav = [], on = [], off = [];
  for(const id of list){
    const f = get(id) || {};
    if(f.favorite === true) fav.push(id);
    else if(f.online) on.push(id);
    else off.push(id);
  }
  return [
    { key: 'fav', label: LABEL.fav, ids: fav },
    { key: 'on', label: LABEL.on, ids: on },
    { key: 'off', label: LABEL.off, ids: off },
  ];
}

const api = Object.freeze({ LABEL, groupsOf });
if(typeof window !== 'undefined') window.TwFriendGroups = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
