/* lobby-friends-ui.js — 👥 방 찾기 · 만들기 창의 [친구 목록] — 지금 방에 있는 친구만 보여 주고, 방 코드를 누르면 놀러 가기 창을 연다.
   목록 · 접속 상태는 friends-sub.js 한 벌을 같이 쓴다 — 창이 열려 있는 동안만 듣고 닫으면 푼다.
   방에 있는지 · 보여 줄 코드는 myhome-inbox.js 의 판단(friendInRoom · friendRoomTag)을 deps 로 받는다 — 시크릿룸은 코드가 빈 값이라 «온라인» 만 보인다.
   이동 · 같은 방 · 방을 나감 확인은 friend-visit.js 의 ask 가 한다.
   글은 textContent 로만 넣는다 — 이름은 남이 정한 값이다.
   classic script(window.TwLobbyFriendsUi) — app.js 가 방 목록 로비 뒤에서 createLobbyFriendsUi(deps).
   검사: checks/sim-lobby-friends-ui.js */
(function(){

const SUB_KEY = 'lobby';   // friends-sub 의 «열려 있는 목록» 이름
const TEXT = Object.freeze({
  title: '친구 목록',
  loading: '불러오는 중이에요',
  failed: '친구 목록을 불러오지 못했어요',
  retry: '다시 시도',
  empty: '지금 방에 있는 친구가 없어요',
  hint: '방 코드를 누르면 놀러 갈 수 있어요',
  secret: '온라인',
});

/** 방에 있는 친구만 — 놀러 갈 수 있는 친구(코드가 보임) 먼저, 그 안에서 이름순 */
function rowsOf(friends, rules){
  return Object.keys(friends || {})
    .filter((fid) => rules.inRoom(friends[fid]))
    .map((fid) => {
      const f = friends[fid];
      const code = rules.tagOf(f);
      return { fid, name: rules.nameOf(f), friend: f, avatar: f.avatar, code, locked: !!code && f.locked === true };
    })
    .sort((a, b) => (!a.code - !b.code) || a.name.localeCompare(b.name, 'ko'));
}

/** 무엇을 그릴지 — 'list' | 'empty' | 'loading' | 'failed'. 접속 상태를 아직 못 받았으면 «친구가 없음» 이 아니다 */
function viewOf(s){
  if(s.listStatus === 'error') return 'failed';
  if(s.listLoading) return 'loading';
  if(!s.friendCount) return 'empty';
  if(s.presence === 'live') return s.rowCount ? 'list' : 'empty';
  if(s.presence === 'waiting') return s.rowCount ? 'list' : 'loading';   // 다시 연결하는 동안은 마지막으로 받은 목록
  return 'failed';
}

/**
 * @param {{
 *   document: Document,
 *   friends: () => Record<string, any>,
 *   friendsSub: { open(key: string, onUpdate: () => void, onStatus: () => void): void, close(key: string): void, status(): string, notice(): string|null, presenceStatus(): string },
 *   friendInRoom: (f: any) => boolean,
 *   friendRoomTag: (f: any) => string,
 *   shownName: (name: any) => string,
 *   friendLvBadgeEl: (f: any) => (HTMLElement | null),
 *   askVisit: (fid: string) => void,
 *   inRoom: () => boolean,
 *   onRoomChanged: (fn: () => void) => void,
 *   escRegisterWindow: (w: { key: string, el: Element, isOpen: () => boolean, close: () => void }) => void,
 * }} deps
 */
function createLobbyFriendsUi(deps){
const doc = deps.document;
const friends = deps.friends;   // 읽는 함수 — app.js 가 다시 대입하는 let
const friendsSub = deps.friendsSub;
const rules = { inRoom: deps.friendInRoom, tagOf: deps.friendRoomTag, nameOf: (f) => deps.shownName(f.name) };
const askVisit = deps.askVisit;
const friendLvBadgeEl = deps.friendLvBadgeEl;   // focus/lv-tier.js
const inRoom = deps.inRoom;

const $ = (id) => doc.getElementById(id);
const win = $('lobbyFriendsWin');
const list = $('lobbyFriendsList');

function el(tag, cls, text){
  const e = doc.createElement(tag);
  if(cls) e.className = cls;
  if(text != null) e.textContent = text;
  return e;
}

function rowEl(r){
  const row = el('div', 'lb-fr-row');
  const ava = el('span', 'lb-fr-ava');
  const src = TwSafeHtml.safeUrl(r.avatar, 'image');   // 친구가 정한 값 — 허용된 그림 주소만
  if(src){
    const im = el('img');
    im.alt = '';
    im.draggable = false;
    im.src = src;
    ava.appendChild(im);
  }else ava.textContent = '🙂';
  row.appendChild(ava);
  const name = el('span', 'lb-fr-name', r.name);
  name.title = r.name;
  row.appendChild(name);
  const lvBadge = friendLvBadgeEl(r.friend);   // 레벨을 모르면 null
  if(lvBadge) row.appendChild(lvBadge);
  row.appendChild(el('span', 'lb-grow'));
  if(!r.code){ row.appendChild(el('span', 'lb-fr-on', TEXT.secret)); return row; }
  const go = el('button', 'lb-fr-go', (r.locked ? '🔒 ' : '') + r.code + ' ›');
  go.type = 'button';
  go.title = r.locked ? '비밀번호가 있는 방이에요. 누르면 놀러 가요' : '누르면 놀러 가요';
  go.onclick = () => askVisit(r.fid);
  row.appendChild(go);
  return row;
}

function paint(){
  if(win.hidden) return;
  const all = friends() || {};
  const rows = rowsOf(all, rules);
  const view = viewOf({ listStatus: friendsSub.status(), listLoading: friendsSub.notice() !== null, presence: friendsSub.presenceStatus(),
    friendCount: Object.keys(all).length, rowCount: rows.length });
  $('lobbyFriendsTitle').textContent = TEXT.title + (view === 'list' ? ' · ' + rows.length + '명' : '');
  $('lobbyFriendsHint').textContent = view === 'list' ? TEXT.hint : '';
  const top = list.scrollTop;
  list.textContent = '';
  if(view === 'list'){
    for(const r of rows) list.appendChild(rowEl(r));
    list.scrollTop = top;   // 열려 있는 동안 친구가 들고 나도 보던 자리를 지킨다
    return;
  }
  const box = el('div', 'lb-state-box');
  box.appendChild(el('span', view === 'failed' ? 'lb-err' : '', TEXT[view]));
  if(view === 'failed'){
    const again = el('button', 'lc-btn ghost', TEXT.retry);
    again.type = 'button';
    again.onclick = refresh;
    box.appendChild(again);
  }
  list.appendChild(box);
}

function open(){
  if(inRoom()) return;
  win.hidden = false;
  $('lobbyFriends').setAttribute('aria-expanded', 'true');
  friendsSub.open(SUB_KEY, paint, paint);
  paint();
}
function close(){
  if(win.hidden) return;
  win.hidden = true;
  $('lobbyFriends').setAttribute('aria-expanded', 'false');
  friendsSub.close(SUB_KEY);
}
/* 닫았다 다시 걸면 이름 · 접속 상태를 새로 받는다(못 받은 듣기도 이때 다시 묻는다) */
function refresh(){
  friendsSub.close(SUB_KEY);
  friendsSub.open(SUB_KEY, paint, paint);
  paint();
}

$('lobbyFriends').onclick = () => { if(win.hidden) open(); else close(); };
$('lobbyFriendsClose').onclick = close;
$('lobbyFriendsRefresh').onclick = refresh;
/* 로비가 안 보이게 되는 길 — 창 닫기 · 방 만들기 · 방 입장. 하나라도 빠지면 안 보이는 창이 접속 상태를 계속 듣는다 */
for(const id of ['inviteClose', 'lobbyCreate']) $(id).addEventListener('click', close);
deps.onRoomChanged(() => { if(inRoom()) close(); });
/* 놀러 가기 창이 떠 있으면 ESC 는 그 창의 것이다 */
deps.escRegisterWindow({ key: 'lobbyFriends', el: win, isOpen: () => !win.hidden && !doc.querySelector('.app-popup-ov'), close });

return { open, close };
}

window.TwLobbyFriendsUi = { createLobbyFriendsUi, rowsOf, viewOf, TEXT };

})();
