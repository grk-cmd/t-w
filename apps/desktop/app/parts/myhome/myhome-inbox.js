/* myhome-inbox.js — 📩 수령함 · 💝 선물함 · 👥 마이홈 친구 목록(Ctrl+F 검색)
   app.js 의 세 구역(«📩 수령함 상태 · 안 읽은 수 · 친구 탭 배지» 의 함수 · «👥 마이홈 친구 목록 · Ctrl+F 검색» ·
   «📩 수령함 · 💝 선물함 그리기»)과 sanitize 구역 사이에 끼어 있던 친구 방 표시 둘(_friendRoomTag · _friendInRoom)을
   그대로 옮긴 모듈이다(앱 FSD 15번 — docs/APP_FSD_MAP.md). 동작은 옮기기 전과 같다.

   ★ 아래 본문은 app.js 에 있던 글 그대로다 — 들여쓰기도 바꾸지 않았다(옮기기 전 줄과 견주어 볼 수 있게). 구역 머리 주석 둘은
     app.js 에 남겼다(구역 번호가 밀리지 않게 — 그 아래에 연결 · 옮긴 곳 안내만 있다).
     바뀐 것은 열네 줄뿐이다 — 모두 app.js 가 다시 대입하는 let 을 읽는 함수로 읽는다.
       · _myInbox → 우편 한 벌(mailFeed.items()) · _inboxBroadcast → 공지 한 판(noticeFeed.broadcasts())   (서버 원본 — 0.13)
       · _myHomeFriends → _myHomeFriends()                             (친구 목록 구독이 다시 대입)
       · isAdmin → isAdmin()                                           (로그인할 때 다시 대입 · 만드는 줄보다 뒤에 선언 — 값이면 TDZ)
     우편 · 소식의 원본은 서버다(0.13) — 받아 들고 있는 한 벌(mail-feed.js · notice-feed.js)을 deps 로 받아 읽고 누른다. 예전 let 사본(_myInbox · _inboxBroadcast)은 없다.
     로그아웃 지움 목록이 같이 쓰는 INBOX_BC_READ_KEY(소식 읽음 — 이 PC)는 app.js 에 남겼다.
   ★ 이 모듈의 상태는 _mhSelectedFriend · _friendFilter · _inboxFilter · _inboxOpenId 넷이다. 밖(🏠 마이홈 창 버튼 연결)에서
     쓰던 셋은 setInboxFilter · setInboxOpenId · setFriendFilter 로 쓴다.
   ★ 밖으로 내놓는 이름은 createMyHomeInbox 의 반환값이다 — app.js 의 부르는 곳(마이홈 열기의 구독 · 마이홈 창 버튼 연결 ·
     공지 팝업 · 스케줄러 · 친구 관리 · 방 초대 · 친구 방 놀러 가기 연결)은 inboxMod.이름 으로 부른다. 전부 만드는 줄보다 늦게 돈다.
   ★ createMyHomeInbox 는 app.js 의 원래 자리(«👥 마이홈 친구 목록 · Ctrl+F 검색» 머리 아래 · 🏠 놀러 가기 연결 바로 뒤)에서 부른다.
   ★ 함수는 app.js 가 화살표로 넘긴다. 본문의 typeof 가드(typeof openFriendHomeView · typeof toast ·
     typeof _inboxTimeStr)는 예전처럼 늘 통과한다.
   ★ 값으로 받는 것 — INBOX_BC_READ_KEY · FRIEND_MAX(상수) · mhScheduler(만드는 줄보다 앞에서 만들어지는 const) ·
     friendVisit(🏠 친구 방 놀러 가기 — 예전 자리 그대로 만드는 줄 바로 앞 · 모듈이 없으면 null).
   ⚠️ firebaseAPI · companion · document · window · navigator · confirm · localStorage · queueMicrotask 는 예전처럼 전역 이름으로 쓴다
     (이 파일은 app.js 앞에 싣는 classic script).
   ⚠️ 전역 이름은 TwMyHomeInbox — 크로미움 내장 전역과 겹치는 이름(Scheduler 같은)을 쓰면 typeof 가드가 늘 통과한다(#103).
   ★ 우편함 탭은 왼쪽 세로 메뉴 📩 우편(카드) · 📢 소식(종류 고르기 · 제목 목록 · 오른쪽 본문) · 🎄 받은 편지(letter-box.js — 받은 사람만) 세 칸이다(📘 도움말은 따로 탭 — help-tab.js).
     어느 우편이 어느 칸에 드는지 · 순서 · 안 읽은 수 · 처음 보일 칸은 inbox-sections.js 한 곳에서 정한다(여기서 다시 쓰지 않는다).
   검사: checks/sim-myhome-inbox.js — 수령함 합치기 · 안 읽은 수 · 배지 · 공용 공지 읽음 · 칸(우편 카드 · 소식 목록 · 본문 · 고정 · 펼침 · 읽음 · 삭제 · 📌) ·
         링크 · 키 복사 · 선물함(격자 · ⭐ · 다시 불러오기 · 삭제 확인) · 친구 목록(정렬 · 검색 · 방 표시 · 선택 · 삭제) · app.js 배선 · html 순서. */
(function(){

function createMyHomeInbox(deps){
const escHtml = deps.escHtml;
const toast = deps.toast;
const getMyUserId = deps.getMyUserId;
const twNav = deps.twNav;                            // 🧭 창 열기 통로(nav.js) — 🎄 편지 알림이 크리스마스 창을 연다
const giftSave = deps.giftSave;                     // 💾 선물 그림 저장(gift-save.js) — 우클릭 [저장]
// 📩 수령함 — app.js 의 let(구독이 다시 대입)과 저장 키
const mailFeed = deps.mailFeed;                      // 📩 내 우편 한 벌 — 받는 중 · 못 받음 · 읽음 · 지우기(mail-feed.js)
const letterBox = deps.letterBox;                    // 🎄 받은 편지 칸(letter-box.js) — 받기 · 그리기 · 추천곡
const noticeFeed = deps.noticeFeed;                  // 📢 공지 한 판 — 소식 · 관리자 올리기 · 고정 · 내리기(notice-feed.js)
const _myInbox = () => mailFeed.items();             // 개인 우편 { id: {tag, title, body, ts, read, bugId?} } — 원본은 서버
const _inboxBroadcast = () => noticeFeed.broadcasts();   // 공용 소식 { id: {tag, title, body, ts, pinned, version} } — 읽음만 이 PC(INBOX_BC_READ_KEY)
const INBOX_BC_READ_KEY = deps.INBOX_BC_READ_KEY;    // 공용 공지 읽음 id 집합(로컬) — 로그아웃 지움 목록이 같이 쓴다
const isAdmin = deps.isAdmin;                        // 읽는 함수 — app.js 의 let(로그인할 때 다시 대입 · 이 줄보다 뒤에 선언)
const mhScheduler = deps.mhScheduler;                // 🔔 벨 뱃지 — 만드는 줄보다 앞에서 만들어지는 const
const mhHooks = TwMyHomeHooks;                       // 🪝 마이홈 고리판(myhome-hooks.js) — 테마 다시 칠하기는 편집 묶음이 건다
const inboxSec = TwInboxSections;                    // 📩 우편함 칸 나누기 규칙(inbox-sections.js — 순수 함수)
// 👥 친구 목록
const _myHomeFriends = deps.myHomeFriends;           // 읽는 함수 — 친구 목록 캐시(구독마다 다시 대입)
const _friendsNotice = deps.friendsNotice;           // 읽는 함수 — 친구 목록을 아직 못 받았으면 안내 문구, 받았으면 null(friends-sub.js)
const FRIEND_MAX = deps.FRIEND_MAX;                  // 👥 친구 상한(상수)
const friendVisit = deps.friendVisit;                // 🏠 친구 방 놀러 가기(friend-visit.js — 없으면 null)
const _mhStripHtml = deps.mhStripHtml;               // 소개글 한 줄 요약 — 태그를 걷어낸 글자(sanitize 구역)
const starFromRemote = deps.starFromRemote;          // 🌟 회차 친구 배지
const lvStarBadgeClass = deps.lvStarBadgeClass;
const lvStarStr = deps.lvStarStr;
const lvBadgeClass = deps.lvBadgeClass;              // 🏅 레벨 배지 구간
const openFriendHomeView = deps.openFriendHomeView;  // 아바타 클릭 → 친구 마이홈 관람
const renderMhProfileRail = deps.renderMhProfileRail;   // (제거된 프로필 레일 — 빈 함수)
const mallangMod = deps.mallangMod;                        // 🧸 말랑이(mallang.js) — 선물 보내기 창
const giftBox = deps.giftBox;                              // 🎁 선물 상태 주인(gift-box.js) — 선물함 값 · ⭐ · 치움 · 지우기
const removeFriend = deps.removeFriend;                // 👥 친구 끊기(friends-port — 서버면 서버 경로 · 아니면 옛 경로)
const setFavorite = deps.setFavorite;                  // ⭐ 즐겨찾기 켜고 끄기(friends-sub.js — 서버에 쓰고 목록을 다시 그린다 · 실패는 E-FR-08)
const friendGroups = TwFriendGroups;                   // 👥 묶음 나누기 규칙(friend-groups.js — 순수 함수)
let _mhSelectedFriend = null;   // (구 DM 자리) 지금은 사용하지 않지만 다른 곳에서 참조할 수 있어 유지
function _inboxBcReadSet(){ try{ return new Set(JSON.parse(localStorage.getItem(INBOX_BC_READ_KEY)||'[]')); }catch(e){ return new Set(); } }
function _inboxBcMarkRead(id){ try{ const s=_inboxBcReadSet(); s.add(id); localStorage.setItem(INBOX_BC_READ_KEY, JSON.stringify([...s])); }catch(e){} }
function _inboxBcMarkAllRead(){ try{ const s=_inboxBcReadSet(); Object.keys(_inboxBroadcast()||{}).forEach(id=>s.add(id)); localStorage.setItem(INBOX_BC_READ_KEY, JSON.stringify([...s])); }catch(e){} }
// 개인 inbox + 공용 공지를 합친 목록 (렌더·카운트 공용). 공용 공지의 read는 로컬 집합으로 판정.
function _inboxMerged(){
  const out = {};
  const bcRead = _inboxBcReadSet();
  Object.keys(_myInbox()||{}).forEach(id=>{ out[id] = Object.assign({ _src:'personal' }, _myInbox()[id]); });
  Object.keys(_inboxBroadcast()||{}).forEach(id=>{
    out[id] = Object.assign({ _src:'broadcast', read: bcRead.has(id) }, _inboxBroadcast()[id]);
  });
  return out;
}
// 📩 안 읽은 메시지 개수 — 벨 뱃지/버튼 표시에 사용 (개인 + 공용 공지)
function _inboxUnreadCount(){
  return inboxSec.unread(_inboxMerged(), mailFeed.unread()).total;
}
/* 📩 우편함 탭에 안 읽은 보상이 있으면 배지 표시.
   ⚠️ 예전엔 이 배지가 **친구 탭**에 붙어 있었다 — 수령함이 친구 탭 오른쪽 칸에 얹혀 있었기 때문이다.
     수령함이 우편함 탭으로 나가면서 배지도 같이 옮겼다. 안 옮기면 "친구 탭에 빨간 점이 떠서
     눌렀는데 아무것도 없다"가 된다(수령함이 그 탭에 더 이상 없으므로). */
function _refreshFriendTabBadge(){
  const tab = document.querySelector('.mh-tab[data-tab="mail"]');
  if(!tab) return;
  const n = _inboxUnreadCount();   // 우편 + 소식 — 왼쪽 메뉴 수의 합계
  let badge = tab.querySelector('.mh-tab-badge');
  if(n > 0){
    if(!badge){ badge=document.createElement('span'); badge.className='mh-tab-badge'; tab.appendChild(badge); }
    badge.textContent = n > 9 ? '9+' : String(n);
    badge.style.display='inline-block';
  } else if(badge){
    badge.style.display='none';
  }
}
let _inboxSec = 'mail';         // 왼쪽 세로 메뉴: 'mail' | 'news' | 'xmas' — 탭에 들어올 때 inboxEnter 가 고른다
let _inboxFilter = 'all';       // 📢 소식 종류: 'all' | 'notice' | 'update'
let _inboxOpenId = null;        // 📩 우편 칸에서 펼친 카드 id
let _newsOpenId = null;         // 📢 소식 칸에서 고른 글 id
/* 칸 고르기 — 🎄 받은 편지는 고를 때 봉투부터 다시 보인다 */
function _setInboxSec(v){ _inboxSec = v; if(v === 'xmas') letterBox.select(); }
/* 우편함 탭에 들어올 때 — 안 읽은 우편이 있으면 우편, 없으면 소식부터(펼침은 접는다) */
function _inboxEnter(){
  _inboxSec = inboxSec.firstSec(_inboxMerged(), mailFeed.unread());
  _inboxOpenId = null;
}
/* 📩 알림함이 눈앞에 나타날 때(탭 누르기 · 알림함 탭이 켜진 채 창 열기) — 닫힌 동안 실패한(error) 피드는 manual 로 한 번 다시 받는다(manual 이라 못 받으면 오류 번호가 뜬다).
   이미 받는 중(켤 때 · 새 알림으로 받는 중)이면 부르지 않는다(받는 중에 또 부르면 끝난 뒤 한 번 더 나간다). 칸 고르기(_inboxEnter)와 별개. */
function retryIfFailed(){
  for(const feed of [mailFeed, noticeFeed]){
    if(feed.status() === feed.STATUS.ERROR && !feed.busy()) feed.refresh({ manual: true });
  }
  letterBox.enter();   // 🎄 받은 편지 — 처음이거나 못 받았을 때만 읽는다
}
/* 🔒 친구 목록에 보여줄 방 표시 — 시크릿룸이면 빈 문자열(= 표시 없음).
   presence 의 room 값은 친구라면 누구나 읽으므로, 시크릿룸 코드는 애초에 올리지 않는다
   (firebase-init `_syncPresenceRoom`). 여기는 그 이전 판에서 이미 올라간 값을 위한 그물이다.
   ⚠️ 'SCRT- 로 시작하면 숨긴다'는 판정을 여기 말고 다른 곳에 복사하지 말 것 — 배지·🏠·나중에
     생길 '친구 따라가기' 버튼이 각자 판단하면 그중 하나가 반드시 새 코드를 흘린다. */
function _friendRoomTag(f){
  const r = (f && f.room) ? String(f.room) : '';
  if(!r || r.indexOf('SCRT-') === 0) return '';
  return r;
}
/* 🏠 이 친구가 지금 방에 있는가 — **코드와는 다른 질문이다.**
   시크릿룸에 있는 친구는 코드가 안 올라오므로 _friendRoomTag 는 빈 값이지만, presence 의
   inRoom 은 true 다. 즉 "방에 있다"는 보이고 "어느 방인지"는 안 보인다.
   ⚠️ 🏠 를 f.room 으로 판정하지 말 것 — 그러면 시크릿룸에 있는 친구만 조용히 🏠 가 빠져서,
     오히려 "🏠 없는 온라인 친구 = 시크릿룸"이라는 반대 방향 단서가 된다.
   ★ 옛 판으로 접속한 친구는 inRoom 이 없다 — 그때는 코드 유무로 떨어진다(하위호환). */
function _friendInRoom(f){
  if(!f || !f.online) return false;
  if(f.inRoom !== undefined) return !!f.inRoom;
  return !!f.room;
}
/* ── 🔍 Ctrl+F 친구 검색 ────────────────────────────────────────────────
   순수 클라이언트 필터다 — 서버·규칙과 무관하고, 이미 구독으로 받아둔 _myHomeFriends 만 본다.
   🔍 버튼은 만들지 않는다. 헤더 오른쪽의 'Ctrl+F 검색'은 **글자 힌트**이지 클릭 대상이 아니다. */
let _friendFilter = '';

/* 검색어와 겹치는 부분만 노랗게.
   ★ **원문에서 자리를 찾고, 잘라낸 세 조각을 각각 이스케이프한다.** 새어 나가는 조각이 없다.
   ⚠️ 예전엔 "먼저 이스케이프하고 그 위에서 찾기"였다. 그때는 헬퍼가 `&`·`<` 둘만 막았으므로
     엔티티가 짧아 잘 드러나지 않았는데, 다섯 문자를 다 막는 `escHtml` 로 바꾸면
     `&amp;`·`&quot;`·`&#39;` 가 늘어나 **찾은 자리가 엔티티 한가운데일 수 있다.**
     그러면 `a&<span>amp</span>;b` 처럼 엔티티가 쪼개져 이름이 깨져 보인다
     (마크업이 새는 건 아니지만 글자가 틀린다). 그래서 순서를 뒤집었다.
   ⚠️ 되돌리지 말 것 — "이스케이프를 먼저 해야 안전하다"는 직관은 **조각을 안 씻을 때만** 맞다.
     여기는 세 조각 전부 `escHtml` 을 지나므로 안전은 그대로다. */
function _mhHl(name, q){
  const s = String(name == null ? '' : name);
  if(!q) return escHtml(s);
  const qs = String(q);
  const i = s.toLowerCase().indexOf(qs.toLowerCase());
  if(i < 0) return escHtml(s);
  return escHtml(s.slice(0, i))
       + '<span class="mh-hl">' + escHtml(s.slice(i, i + qs.length)) + '</span>'
       + escHtml(s.slice(i + qs.length));
}

function _mhUpdateFriendHit(q, n){
  const hit = document.getElementById('mhFriendHit');
  if(!hit) return;
  hit.classList.toggle('on', !!q);
  if(q) hit.textContent = n + '명 찾음 · Esc 로 닫기';
}

/* 검색줄 열고 닫기. 닫으면 검색어도 비운다 — 접힌 채로 필터만 남아 있으면
   "친구가 갑자기 사라졌다"가 된다. */
function _mhFriendSearchToggle(on){
  const row  = document.getElementById('mhFriendSearch');
  const inp  = document.getElementById('mhFriendSearchInput');
  const hint = document.getElementById('mhFriendHint');
  if(!row) return;
  const isOn = row.classList.contains('on');
  if(!!on === isOn) return;                       // 같은 상태면 아무 일도 하지 않는다
  row.classList.toggle('on', !!on);
  if(hint) hint.style.display = on ? 'none' : ''; // 열려 있는 동안엔 같은 말을 두 군데서 하지 않는다
  if(on){ if(inp){ inp.focus(); inp.select(); } return; }
  if(inp) inp.value = '';
  _friendFilter = '';
  renderMyHomeFriendList();
}

function renderMyHomeFriendList(){
  // 👑 테마 재적용 — 이 함수가 목록 DOM을 새로 만들기 때문에, 렌더가 끝난 직후 친구 이름 글씨색 등을 다시 칠함
  queueMicrotask(()=>{ mhHooks.call(mhHooks.HOOK.APPLY_THEME); });
  const list=document.getElementById('mhFriendList');
  if(!list) return;
  const ids=Object.keys(_myHomeFriends());
  // A안 헤더에 (n/상한) 표시 — 하단 문구는 제거됨.
  //   ⚠️ 숫자를 여기 다시 박지 말 것 — 상한은 FRIEND_MAX 한 곳에서만 나온다.
  //     예전엔 50 이 박혀 있어서, 추가·수락 쪽 상한을 올려도 이 표기만 옛 숫자로 남았다.
  /* 👥 아직 못 받았거나(불러오는 중) 못 받았으면(다시 거는 중) «친구 없음» 과 따로 알린다 — 빈 목록으로 그리면 없는 줄 안다. */
  const _notice = _friendsNotice();
  const headCnt = document.getElementById('mhFriendHeadCount');
  if(headCnt) headCnt.textContent = '('+(_notice ? '-' : ids.length)+'/'+FRIEND_MAX+')';
  if(_notice){
    _mhUpdateFriendHit('', 0);
    list.innerHTML='<div class="mh-fempty" style="white-space:pre-line;">'+escHtml(_notice)+'</div>';   // 안내 두 문장 사이 줄바꿈(friends-sub NOTICE)
    renderMhChat();
    return;
  }
  if(_mhSelectedFriend && !_myHomeFriends()[_mhSelectedFriend]) _mhSelectedFriend=null;   // 삭제된 친구가 선택돼 있으면 해제
  if(!ids.length){
    _mhUpdateFriendHit('', 0);
    list.innerHTML='<div class="mh-fempty">아직 친구가 없어요.<br>아래 [+ 친구 추가]로<br>친구 코드를 입력해보세요.</div>';
    renderMhChat();
    return;
  }
  /* 🔍 검색 필터. 헤더의 (n/상한) 은 **전체 수**를 계속 보여준다 —
     검색 중이라고 친구가 줄어든 것처럼 보이면 안 된다. */
  const _q = (_friendFilter || '').trim().toLowerCase();
  const shown = _q ? ids.filter(id => (_myHomeFriends()[id].name || '').toLowerCase().indexOf(_q) >= 0) : ids;
  _mhUpdateFriendHit(_q, shown.length);
  if(_q && !shown.length){
    list.innerHTML='<div class="mh-fempty">찾는 이름이 없어요.<br><small>Esc 로 검색을 닫아요</small></div>';
    renderMhChat();
    return;
  }
  /* 🏅 레벨 배지 — 구간·표식 클래스는 lvBadgeClass() 한 곳에서 나온다.
     ⚠️ 여기에 경계값을 다시 적지 말 것. 예전에는 같은 삼항 사슬이 이 자리와 _plFillLv,
       경험치 바 세 군데에 복사돼 있어서 한 곳만 고치면 색이 어긋났다. */
  const _lvBadge = (lv, f)=>{
    /* 🌟 회차 친구 — 흰 별 + 이번 바퀴 레벨 · 몸통은 그 사람이 고른 색(개정 70).
       ★ 색은 starFromRemote 가 **팔레트 안의 값으로만** 돌려준다. 그래도 속성값이라 escHtml 을 한 겹 더 건다(audit 검사 19). */
    const st = starFromRemote(f);
    if(st) return '<span class="mh-flv ' + escHtml(lvStarBadgeClass()) + '" style="--pre-c:' + escHtml(st.color) + '"><i class="pre">' + escHtml(lvStarStr(st.cyc)) + '</i>' + escHtml(st.lv) + '</span>';
    // 레벨을 모르는 친구(없음 · 0 · 글자 — 구버전 접속 상태 등)는 배지를 표시하지 않는다 — Lv.1로 오해되지 않게.
    const n = parseInt(lv,10);
    if(!(n >= 1)) return '';
    /* ★ 접두사를 <i class="lvp"> 로 분리한다 — 숫자만 Consolas(등폭)로 찍고 'Lv' 는 본문 폰트로
       두어서, 3/8 을 갈라내면서도 배지 폭은 예전과 같게 유지한다(.mh-flv 주석 참고).
       마침표도 뺐다 — 등폭에서 점 하나가 숫자 한 칸을 통째로 먹는다. */
    return '<span class="mh-flv '+escHtml(lvBadgeClass(n))+'"><i class="lvp">Lv</i>'+escHtml(n)+'</span>';
  };
  list.innerHTML='';
  // ⭐ 즐겨찾기 · 온라인 · 오프라인 묶음(friend-groups.js) — 묶음마다 «이름 · N»
  const addGroup=(label, arr)=>{
    if(!arr.length) return;
    const head=document.createElement('div'); head.className='mh-fgroup'; head.textContent=label+' · '+arr.length;
    list.appendChild(head);
    arr.forEach(fid=>{
      const f=_myHomeFriends()[fid];
      const row=document.createElement('div');
      row.className='mh-frow'+(f.online?'':' off')+(fid===_mhSelectedFriend?' sel':'');
      // 소개글은 리치텍스트라 <b>/<i>/<span style> 등이 섞여 있음 → 태그를 걷어내고 글자만 씀
      const bioText = _mhStripHtml(f.bio);
      const sub = bioText ? bioText : (f.online?'온라인':'오프라인');   // 이름 아래 한 줄
      /* 🔒 시크릿룸에 있는 친구는 방 표시를 아예 안 한다 — 코드도, 🏠 도.
         [두 겹인 이유] 올리는 쪽(firebase-init `_syncPresenceRoom`)이 이미 SCRT- 를 null 로
           바꿔 올린다. 여기는 그 이전 판으로 접속해 있던 사람의 presence 에 코드가 남아 있는
           경우를 위한 것이다(방을 옮기거나 오프라인이 되기 전까지 그 값이 그대로 산다).
         ★ 판정을 한 군데(_friendRoomTag)로 모은다 — 배지와 🏠 가 따로 판단하면 한쪽만 고쳐진다. */
      const roomTag = _friendRoomTag(f);
      const inRoom  = _friendInRoom(f);   // 🏠 — 시크릿룸이어도 붙는다(코드만 안 붙는다)
      /* 🔒 f.locked — 그 방에 비밀번호(#962 · 서버가 방 코드를 보일 때만 싣는다). 코드 앞 표시만 — 놀러 가기는 같은 코드로 들어가 비밀번호 창을 받는다 */
      const pill = fid===_mhSelectedFriend
        ? `<span class="mh-fpill">${f.online ? ('온라인'+(roomTag?' · <span class="mh-fpill-code'+(friendVisit?' go" title="클릭하면 놀러 가요':'')+'">'+(f.locked?'🔒 ':'')+escHtml(roomTag)+'</span>':'')) : '오프라인'}</span>` : '';
      /* 🛡️ 아바타 칸은 **속성에 보간을 쓰지 않는다.** `title` 은 남이 정한 닉네임이고
           `src` 는 남의 `users/$fid/home/avatar`(20만 자까지 허용되는 문자열)다. 둘 다
           예전엔 `title="…${…}…"` · `src="${…}"` 로 문자열에 박혀 있었는데, 그때 쓰던 헬퍼
           (`_mhEsc`, 지금은 없다)는 `"` 를 안 막고 `src` 는 이스케이프가 아예 없어서
           **속성을 빠져나와 `on*` 이벤트를 새로 붙일 수 있었다.** 아래에서 프로퍼티 대입으로 넣는다.
         ⚠️ 헬퍼가 `escHtml` 로 세져도 **이 자리를 보간으로 되돌리지 말 것.** 이스케이프는 한 번
           빠뜨리면 끝이고, 프로퍼티 대입은 빠뜨릴 것이 없다 — 검사 19 가 이 모양을 지킨다. */
      row.innerHTML = `<span class="mh-fdot ${f.online?'on':'off'}"></span>
        <span class="mh-favatar" style="cursor:pointer;"></span>
        <span class="mh-fmain">
          <span class="mh-fname">${_mhHl(TwPersonName.shown(f.name), _q)}${_lvBadge(f.level, f)}${inRoom?' 🏠':''}</span>
          <span class="mh-fsub">${escHtml(sub)}</span>
        </span>${pill}
        ${typeof f.favorite === 'boolean' ? `<span class="mh-ffav${f.favorite ? ' on' : ''}" title="${f.favorite ? '즐겨찾기 빼기' : '즐겨찾기'}">${f.favorite ? '⭐' : '☆'}</span>` : ''}
        <span class="mh-fremove" title="친구 삭제">✕</span>`;
      // 마이홈2-B: 아바타 클릭 → 그 친구의 마이홈으로 진입 (읽기 전용)
      const avatarEl=row.querySelector('.mh-favatar');
      if(avatarEl){
        avatarEl.title = '클릭 = ' + TwPersonName.shown(f.name) + ' 마이홈 관람';   // 프로퍼티 = 마크업 경로가 아니다
        /* 아바타 이미지도 만들어 붙인다. 스킴은 한 번 본다 — 지금 저장은 `pickImage` 가 만드는
           `data:image/…` 이고 Storage URL(http(s))도 있을 수 있다. 그 둘만 통과시킨다.
           (`<img src>` 는 `javascript:` 를 실행하지 않지만, 통과 목록을 좁혀 두면 나중에
            아바타 저장 경로가 바뀌어도 이 자리가 먼저 막는다) */
        const fSrc = TwSafeHtml.safeUrl(f.avatar, 'image');   // 친구 프로필 사진 — 허용된 그림 주소만
        if(fSrc){
          const im = document.createElement('img');
          im.draggable = false;
          im.src = fSrc;
          avatarEl.appendChild(im);
        }
        avatarEl.addEventListener('click', e=>{
          e.stopPropagation();
          openFriendHomeView(fid);
        });
      }
      const visitEl = row.querySelector('.mh-fpill-code.go');   // 🏠 방 코드 누르기 → 놀러 가기 창
      if(visitEl) visitEl.addEventListener('click', e=>{ e.stopPropagation(); friendVisit.ask(fid); });
      /* ⭐ 즐겨찾기 — favorite 을 모르면(서버가 안 실음) 단추를 안 그린다 */
      const favEl = row.querySelector('.mh-ffav');
      if(favEl) favEl.addEventListener('click', e=>{ e.stopPropagation(); setFavorite(fid, !f.favorite); });
      row.querySelector('.mh-fremove').onclick=async (e)=>{
        e.stopPropagation();
        if(!confirm('이 친구를 목록에서 삭제할까요?')){ window.focus(); return; } window.focus();
        try{
          await removeFriend(getMyUserId(), fid);
          if(_mhSelectedFriend===fid){
            _mhSelectedFriend=null;
            renderMhChat();
          }
        }catch(e){ toast('삭제 실패'); }
      };
      row.addEventListener('click', ()=>{
        _mhSelectedFriend=fid;
        renderMyHomeFriendList();
      });
      // 🎁 우클릭 → 말랑이 선물 보내기 창
      row.addEventListener('contextmenu', e=>{
        e.preventDefault(); e.stopPropagation();
        mallangMod.openGift(fid, f.name);
      });
      row.title = (row.title ? row.title + ' · ' : '') + '우클릭: 말랑이 선물';
      list.appendChild(row);
    });
  };
  for(const g of friendGroups.groupsOf(shown, id=>_myHomeFriends()[id])) addGroup(g.label, g.ids);
  renderMhChat();
}
/* 📩 수령함 렌더 — 태그 필터 + 목록. 클릭하면 본문이 펼쳐지고 자동으로 읽음 처리.
   구 DM 대화 패널(mhChatInline) 자리를 그대로 씀. renderMhChat 이름은 여러 곳에서 호출하므로 유지. */
function renderMhChat(){ renderInbox(); renderMhProfileRail(); }

/* 📩 태그 표시 이름. ⚠️ 데이터의 태그 키는 여전히 'reward' 다 — 바꾸면 이미 발송된 우편이
   전부 [공지]로 떨어진다(폴백이 notice 다). 보이는 글자만 [보상] → [우편] 으로 바꿨다.
   [왜] 보상 말고도 시스템이 개인에게 보내는 우편(제재 안내 등)이 이 태그로 온다. */
function _inboxTagLabel(tag){
  return tag==='update' ? '🆕 업데이트' : tag==='reward' ? '📩 우편' : tag==='bug' ? '🛠️ 버그제보' : '📢 공지';
}
function _inboxTimeStr(ts){
  if(!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if(sameDay){
    const h = d.getHours(), mm = String(d.getMinutes()).padStart(2,'0');
    const ampm = h<12 ? '오전' : '오후';
    const h12 = h===0 ? 12 : (h>12 ? h-12 : h);
    return ampm + ' ' + h12 + ':' + mm;
  }
  return `${d.getFullYear()-2000}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

/* 🔗 본문 속 URL을 클릭 가능한 링크로 바꾼다(공지·업데이트·보상 등).
   ★ 먼저 HTML을 이스케이프한 뒤 링크만 되살린다 — 순서가 반대면 본문에 태그를 넣어
     원하는 걸 심을 수 있다(XSS). 주소는 http/https만 인정한다.
   클릭하면 companion.openBrowser로 시스템 기본 브라우저(크롬·웨일 등)에서 열린다. */
function _linkifyText(text){
  /* 주소 칸은 공용 linkify(채팅 · 버그 제보와 한 벌). 라이선스 키 칸은 주소가 아닌 조각에만 — 주소 속 글자에 끼면 data-url 이 깨진다 */
  return TwSafeHtml.linkify(text, seg => escHtml(seg).replace(/\b([A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4})\b/g,
    k => '<span class="lic-key" data-key="'+k+'" title="클릭하면 복사돼요">'+k+'</span>'));
}
/* 링크 클릭을 한 곳에서 처리 — 본문이 다시 그려져도 계속 동작하도록 위임 방식. */
function _bindExtLinks(root){
  if(!root || root._extLinkBound) return;
  root._extLinkBound = true;
  root.addEventListener('click', async e=>{
    // 라이선스 키 클릭 → 클립보드 복사
    const keyEl = e.target && e.target.closest ? e.target.closest('.lic-key') : null;
    if(keyEl && keyEl.dataset.key){
      e.preventDefault(); e.stopPropagation();
      const key = keyEl.dataset.key;
      try{
        if(navigator.clipboard && navigator.clipboard.writeText){ await navigator.clipboard.writeText(key); }
        else { const ta=document.createElement('textarea'); ta.value=key; document.body.appendChild(ta); ta.select(); const ok=document.execCommand('copy'); document.body.removeChild(ta); if(!ok) throw new Error('copy'); }
        toast('라이선스 키를 복사했어요');
      }catch(_){ toast('복사 실패: 직접 선택해 복사해 주세요'); }
      return;
    }
    const a = e.target && e.target.closest ? e.target.closest('.ext-link') : null;
    const url = a ? TwSafeHtml.safeUrl(a.dataset.url, 'link') : '';   // 화면에 그린 값 — 열기 전에 한 번 더
    if(!url) return;
    e.preventDefault();
    e.stopPropagation();   // 알림 항목이 접히거나 창이 닫히지 않게
    try{ if(window.companion && companion.openBrowser) companion.openBrowser(url); }catch(_){}
  });
}
/* 💝 선물함 — 받은 말랑이 선물 목록. 원본은 서버(gift-box.js) — 여기는 그 값을 그리고 누름을 동작 함수(star · hide · remove)로 넘긴다.
   ⚠️ 배지 확인 처리(giftBox.openTab 의 봤음)는 **선물함 서브탭을 눌렀을 때**만 — 탭을 스치기만 해도 선물을 본 것으로 처리되면 안 되기 때문이다(myhome-ui.js).
   값이 바뀌면(받기 · 신호 · ⭐ · 지우기) giftBox.onChange 가 다시 그린다 — 선물함 서브탭이 눈앞일 때만. */
/* 🎁 선물함 탭 줄의 «받은 선물 · 보낸 선물»(#mhGiftSub — 선물함 탭일 때만 CSS 가 보인다). 고른 쪽은 마이홈 창을 닫아도 남는다(다음에 열면 그 쪽) */
let _giftSub = 'got';
let _sentGen = 0;   // «보낸 선물» 을 열 때마다 오른다 — 늦게 온 답이 다음 열기를 덮지 않게
/* 선물함의 그 쪽(got · sent)이 지금 눈앞인가 — 마이홈 친구 탭 · 선물함 서브탭 · 고른 쪽이 다 맞아야 한다.
   늦게 온 답 · 받은 선물 바뀜이 다른 서브탭(받은 요청 · 보낸 요청)이 쓰는 같은 칸(#mhFmList)을 덮지 않게 이것 하나로 본다 */
function _giftShowing(sub){
  const tab = document.querySelector('.mh-tab.on'), fm = document.querySelector('#mhFmTabs .mh-ibx-tab.on');
  return !!tab && tab.dataset.tab === 'friend' && !!fm && fm.dataset.fm === 'gift' && _giftSub === sub;
}
function _giftSubBar(listEl){
  document.querySelectorAll('#mhGiftSub [data-gs]').forEach(b=>{
    b.classList.toggle('on', b.dataset.gs === _giftSub);
    b.onclick = (e)=>{ e.stopPropagation(); _giftSub = b.dataset.gs; renderGiftBox(listEl); };
  });
}
function renderGiftBox(listEl){
  if(!listEl) return;
  _giftSubBar(listEl);
  _sentGen++;
  if(_giftSub === 'sent'){ if(_giftShowing('sent')) _sentPaint(listEl); return; }   // 친구 탭이 안 보이면(다른 탭으로 마이홈을 열 때) 받지 않는다 — 친구 탭에 들어오면 다시 그린다
  const b = giftBox.box();
  if(b.load === giftBox.LOAD.IDLE) giftBox.pull(false);   // 아직 한 번도 못 받았다 — 받는 중으로 바뀌며 다시 그린다(번호 없음)
  _giftBoxPaint(listEl, b);
}
function _giftBoxPaint(listEl, b){
  if(b.load !== giftBox.LOAD.READY){
    const failedLoad = b.load === giftBox.LOAD.FAILED;
    listEl.innerHTML = '<div class="mh-ibx-empty">'+(failedLoad ? '못 불러왔어요 <button type="button" class="gift-retry">다시 시도</button>' : '불러오는 중…')+'</div>';
    listEl.oncontextmenu = null;
    listEl.onclick = failedLoad ? (ev)=>{ if(ev.target && ev.target.closest && ev.target.closest('.gift-retry')) giftBox.openTab(); } : null;
    _giftStat('');
    return;
  }
  const items = giftBox.order(b.items);
  if(!items.length){
    listEl.innerHTML = '<div class="mh-ibx-empty">💝 아직 받은 선물이 없어요<br><small>친구가 보낸 말랑이가 여기에 표시돼요</small></div>';
    listEl.onclick = null; listEl.oncontextmenu = null;
    _giftStat('');
    return;
  }
  /* 🛡️ 선물의 senderName · message · imageUrl 은 **친구가 정한 문자열**이고 속성값 안으로 들어간다(`data-*` · `title` · `img src`) — 공용 escHtml · safeUrl 만 쓴다. */
  /* 🎁 6×5 격자 — 30칸이 서버 보관 한도(boxKeep)와 맞는다. 칸이 작아 글자를 넣을 자리가 없으므로 보낸 사람 · 메시지 · 시각은 title(마우스를 올리면 뜨는 설명)에 담는다.
     순서는 gift-box order() — ⭐ 아닌 것의 가장 오래된 것이 늘 마지막 칸이라, 꽉 찼을 때 그 칸이 곧 서버 자동 정리의 다음 대상이다(설명에 적는다). */
  const full = items.length >= b.boxKeep;
  const cells = items.map((g, i)=>{
    const when = _inboxTimeStr(g.sentAt);
    const star = g.starred === true;
    const next = full && !star && i === items.length - 1;
    const who = TwPersonName.shown(g.senderName) + ' 님이 선물했어요';
    const tip = who + (g.message ? ('\n“'+g.message+'”') : '') + (when ? ('\n'+when) : '')
              + '\n' + (g.hidden ? '클릭하면 마이홈에 다시 불러와요' : '마이홈에 나와 있어요')
              + (next ? '\n새 선물이 오면 이 선물이 먼저 지워져요' : '');
    return '<div class="gift-cell gift-item'+(g.hidden?' out':'')+(star?' star':'')+(giftBox.isBusy(g.id)?' busy':'')+'" data-gid="'+escHtml(g.id)+'" title="'+escHtml(tip)+'">'+
           '<img src="'+escHtml(TwSafeHtml.safeUrl(g.imageUrl, 'image'))+'" alt="" draggable="false">'+
           '<span class="gift-star" title="'+(star?'즐겨찾기 풀기':'즐겨찾기')+'">'+(star?'⭐':'☆')+'</span></div>';
  });
  // 남은 칸은 빈 칸으로 채워 격자 모양을 유지
  for(let i=items.length;i<b.boxKeep;i++) cells.push('<div class="gift-cell empty"></div>');
  listEl.innerHTML = '<div class="gift-grid">'+cells.join('')+'</div>';
  listEl.querySelectorAll('.gift-item img').forEach(im=>TwImgRetry.retryOnError(im));   // 못 받은 응답이 캐시에 남아 빈칸이 되지 않게
  _giftStat('⭐ '+b.starCount+'/'+b.starMax+' · 보관 '+items.length+'/'+b.boxKeep);
  // ★ 선물함 항목 클릭 → 마이홈에 다시 소환. innerHTML로 만든 목록이라 위임 방식으로 한 번만 건다.
  listEl.onclick = (ev)=>{
    const it = ev.target && ev.target.closest ? ev.target.closest('.gift-item') : null;
    if(!it || !it.dataset.gid) return;
    const k = it.dataset.gid;
    /* ⭐ 칸 클릭(다시 불러오기)으로 번지면 안 된다 — 여기서 끊는다. */
    if(ev.target.closest('.gift-star')){
      ev.stopPropagation();
      const cur = giftBox.get(k);
      if(cur) giftBox.star(k, cur.starred !== true);   // 안내 · 번호는 gift-box 가 띄운다
      return;
    }
    _giftRespawn(k);
  };
  // 우클릭 → [저장] [삭제] [취소]. ⭐ 는 삭제를 막아 [저장] [취소] 만. 확인은 창 안 확인창으로 — confirm() 금지(audit 검사 4).
  listEl.oncontextmenu = (ev)=>{
    const it = ev.target && ev.target.closest ? ev.target.closest('.gift-item') : null;
    if(!it || !it.dataset.gid) return;
    ev.preventDefault(); ev.stopPropagation();
    const k = it.dataset.gid, g = giftBox.get(k); if(!g) return;
    const saveBtn = { label:'저장', run: ()=>giftSave.save({ imgUrl: g.imageUrl, fromName: g.senderName, ts: g.sentAt }) };
    if(g.starred === true){
      _mhAsk('선물 저장', '즐겨찾기한 선물이에요. 내 컴퓨터에 저장할 수 있어요.\n삭제하려면 ⭐를 먼저 풀어 주세요.', [saveBtn, { label:'취소' }]);
      return;
    }
    _mhAsk('선물 저장 · 삭제',
      TwPersonName.shown(g.senderName)+' 님의 선물을 저장하거나 삭제할 수 있어요.\n삭제하면 되돌릴 수 없어요. 마이홈에 나와 있으면 같이 사라져요.',
      [saveBtn,
       { label:'삭제', danger:true, run: async ()=>{
          const r = await giftBox.remove(k);   // 실패 번호 · 안내는 gift-box 가 띄운다
          if(r === 'ok') toast('🗑 선물을 삭제했어요');   // 화면의 말랑이는 선물함이 목록에서 빼며 걷는다
        } },
       { label:'취소' }]);
  };
}
/* 칸 클릭 — 다시 부르기. 무엇이 화면에 뜨는지는 선물함(gift-box show)이 정한다 — 여기는 답에 맞는 안내만 띄운다(실패 번호 · 안내는 gift-box 가 띄웠다) */
async function _giftRespawn(k){
  const r = await giftBox.show(k);
  if(r === 'ok') toast('🎁 마이홈에 다시 불러왔어요');
  else if(r === 'already') toast('이미 마이홈에 나와 있어요');
  else if(r === 'full') toast('말랑이가 너무 많아요. 몇 마리 치우고 다시 시도해 주세요');
}
/* 🎁 보낸 선물 — 최근 30개(그림 · 받은 친구 · 보낸 때 · 메시지). 원본은 서버(GET /v2/me/gifts/sent) — 열 때마다 받는다.
   그림은 보낸 때 내 칸의 원본 — 칸을 바꿔 지워졌으면 빈 그림으로 그린다. 받은 친구 이름은 서버가 붙인 지금 이름(탈퇴면 «알 수 없음»).
   🛡️ 이름 · 메시지 · 그림 주소는 남이 정한 문자열 — escHtml · safeUrl 만 쓴다. */
async function _sentPaint(listEl){
  const my = _sentGen;
  listEl.onclick = null; listEl.oncontextmenu = null;
  _giftStat('');
  listEl.innerHTML = '<div class="mh-ibx-empty">불러오는 중…</div>';
  const r = await giftBox.fetchSent();
  if(my !== _sentGen || !_giftShowing('sent')) return;   // 그사이 다른 서브탭 · 탭으로 갔다 — 같은 칸을 덮지 않는다
  if(!r.ok){
    listEl.innerHTML = '<div class="mh-ibx-empty">못 불러왔어요 <button type="button" class="gift-retry">다시 시도</button></div>';
    listEl.onclick = (ev)=>{ if(ev.target && ev.target.closest && ev.target.closest('.gift-retry')) renderGiftBox(listEl); };
    return;
  }
  if(!r.items.length){ listEl.innerHTML = '<div class="mh-ibx-empty">🎁 아직 보낸 선물이 없어요<br><small>0.14.0 부터 보낸 말랑이가 여기에 남아요</small></div>'; return; }
  _giftStat('최근 '+r.items.length+'개');
  listEl.innerHTML = '<div class="gift-sent">'+r.items.map(s=>{
    const pic = TwSafeHtml.safeUrl(s.imageUrl, 'image');
    return '<div class="gs-row">'+(pic ? '<img src="'+escHtml(pic)+'" alt="" draggable="false">' : '<span class="gs-noimg"></span>')+
      '<span class="gs-mid"><b>'+escHtml(TwPersonName.shown(s.recipientName))+'</b><span>'+escHtml(_inboxTimeStr(s.sentAt))+(s.message ? ' · 💬 '+escHtml(s.message) : '')+'</span></span></div>';
  }).join('')+'</div>';
  listEl.querySelectorAll('.gs-row img').forEach(im=>TwImgRetry.retryOnError(im, ()=>{   // 원본이 지워졌다 — 빈 그림으로
    const empty = document.createElement('span'); empty.className = 'gs-noimg';
    if(im.parentNode) im.parentNode.replaceChild(empty, im);
  }));
}
/* 서브탭 줄 오른쪽의 「⭐ n/20 · 보관 m/30」. 다른 서브탭으로 가면 renderFriendManage 가 비운다. */
function _giftStat(text){
  const el = document.getElementById('mhGiftStat');
  if(el) el.textContent = text;
}
giftBox.onChange(()=>{   // 선물함 서브탭이 눈앞일 때만 다시 그린다(같은 칸 #mhFmList 를 다른 서브탭도 쓴다)
  if(!_giftShowing('got')) return;
  const el = document.getElementById('mhFmList');
  if(el) _giftBoxPaint(el, giftBox.box());
});
/* 마이홈 창 안 확인창 — btns: [{label, danger?, run?}]. 아무 버튼이나 누르면 닫힌다.
   ⚠️ #myHomeWin 의 자식으로 붙인다. body 로 빼면 run 모드에서 클릭이 뒤로 뚫린다(.mh-color-pop 사고). */
function _mhAsk(title, text, btns){
  const win = document.getElementById('myHomeWin'); if(!win) return;
  const old = document.getElementById('mhAskOv'); if(old) old.remove();
  const ov = document.createElement('div');
  ov.id = 'mhAskOv'; ov.className = 'mh-ask-ov';
  ov.innerHTML = '<div class="mh-ask-win"><div class="ma-head">'+escHtml(title)+'</div>'+
    '<div class="ma-body">'+escHtml(text)+'</div><div class="ma-foot">'+
    btns.map((b,i)=>'<button type="button" data-i="'+i+'"'+(b.danger?' class="danger"':'')+'>'+escHtml(b.label)+'</button>').join('')+
    '</div></div>';
  const close = ()=>{ try{ ov.remove(); }catch(_){} };
  ov.addEventListener('mousedown', e=>e.stopPropagation());
  ov.addEventListener('contextmenu', e=>{ e.preventDefault(); e.stopPropagation(); });
  ov.addEventListener('click', e=>{
    e.stopPropagation();
    if(e.target === ov){ close(); return; }
    const bt = e.target.closest && e.target.closest('button[data-i]'); if(!bt) return;
    const b = btns[+bt.dataset.i]; close();
    if(b && typeof b.run === 'function') b.run();
  });
  win.appendChild(ov);
}
/* 📩 우편함 한 통 — 읽음 표시(개인 = 서버 · 공용 공지 = 이 PC) · 🔔 벨 갱신. 이미 읽은 것은 다시 안 보낸다. */
function _inboxMarkRead(id, m){
  if(m.read) return;
  if(m._src === 'broadcast'){ _inboxBcMarkRead(id); }
  else mailFeed.markRead(id);   // 서버가 됐다 하면 화면이 읽음으로 바뀐다(실패는 오류 번호)
  mhScheduler.refreshBellBadge();
}
/* × 지우기 — 공용 공지는 관리자면 모두에게서, 일반 사용자는 이 PC 에서 읽음으로만 */
async function _inboxDelete(id, m){
  if(m._src === 'broadcast'){
    if(isAdmin()) await noticeFeed.remove(id);
    else { _inboxBcMarkRead(id); renderInbox(); mhScheduler.refreshBellBadge(); }
    return;
  }
  await mailFeed.remove(id);
}
/* 📌 관리자 전용 고정 토글 — 공용 공지(broadcast)에만. 누르면 pinned 를 켜고 끄고 다시 정렬한다. */
function _inboxPinBtn(id, m){
  if(!(isAdmin() && noticeFeed.confirmed() && m._src === 'broadcast')) return null;   // 저장본을 보여 주는 동안은 고치지 않는다
  const pinBtn = document.createElement('span');
  pinBtn.className = 'mh-ibx-pinbtn' + (m.pinned ? ' on' : '');
  pinBtn.textContent = '📌';
  pinBtn.title = m.pinned ? '고정 해제' : '상단 고정';
  pinBtn.onclick = async (e)=>{
    e.stopPropagation();
    const next = !m.pinned;
    if(await noticeFeed.togglePin(id)) toast(next ? '📌 상단에 고정했어요' : '고정을 해제했어요');   // 실패는 오류 번호로 알렸다
  };
  return pinBtn;
}
function _inboxXBtn(id, m){
  const x = document.createElement('span'); x.className='mh-ibx-x'; x.textContent='×'; x.title='삭제';
  x.onclick = async (e)=>{ e.stopPropagation(); await _inboxDelete(id, m); };
  return x;
}
function _inboxBodyEl(cls, m){
  const body = document.createElement('div'); body.className = cls;
  body.innerHTML = _linkifyText(m.body || '(내용 없음)');   // 본문 속 주소를 클릭 가능하게
  _bindExtLinks(body);
  return body;
}
const _INBOX_ICON = { reward:'🎁', bug:'🛠️', update:'🆕', notice:'📢', xmas:'🎄' };
const _INBOX_CAT_NAME = { notice:'공지', update:'업데이트', reward:'우편', bug:'버그제보 답변', xmas:'크리스마스 편지' };

/* 📩 우편함 — 왼쪽 세로 메뉴(📩 우편 · 📢 소식 · 🎄 받은 편지)와 고른 칸을 그린다. 칸 나누기 · 순서 · 안 읽은 수는 inbox-sections.js. */
function renderInbox(){
  const bodyEl = document.getElementById('mhInboxBody');
  if(!bodyEl) return;
  _inboxSec = inboxSec.normSec(_inboxSec);
  _inboxFilter = inboxSec.normCat(_inboxFilter);   // 옛 필터 값('reward' · 'gift')이 남아 있으면 목록이 통째로 빈다
  const merged = _inboxMerged();
  const un = inboxSec.unread(merged, mailFeed.unread());

  document.querySelectorAll('#mhInboxRail .mh-ibx-sec').forEach(b=>{
    b.classList.toggle('on', b.dataset.sec === _inboxSec);
    if(b.dataset.sec === 'xmas') b.hidden = !(letterBox.hasTab() || _inboxSec === 'xmas');   // 편지를 받은 사람에게만(보고 있는 동안은 숨기지 않는다)
    const nEl = b.querySelector('.mh-ibx-secn'); if(!nEl) return;
    const n = un[b.dataset.sec] || 0;
    nEl.textContent = n > 9 ? '9+' : String(n);
    nEl.style.display = n > 0 ? '' : 'none';
  });
  inboxSec.SECS.forEach(sec=>{
    const pane = document.getElementById('mhInboxPane-' + sec);
    if(pane) pane.classList.toggle('on', sec === _inboxSec);
  });

  if(_inboxSec === 'xmas'){ letterBox.render(); return; }
  letterBox.leave();   // 다른 칸이면 추천곡을 멈춘다
  if(_inboxSec === 'mail') _renderInboxMail(merged);
  else _renderInboxNews(merged, un);
}

/* 받는 중 · 못 받음 안내 — 받기 전에는 «없다» 로 그리지 않는다(빈 우편 ≠ 못 받음). 안내를 그렸으면 true.
   한 번도 못 받았을 때만 «불러오지 못했어요» + 다시 시도를 그린다. 한 번 받은 뒤의 실패는 앞서 받은 목록을 그대로 보여 준다 —
   알림함이 닫힌 동안의 실패는 번호도 안 떴으니, 나타날 때(retryIfFailed — 탭 누르기 · 창 열기) manual 로 한 번 다시 받아 번호가 뜨게 한다. 받기를 시작하지 않은(idle) 기기는 «없음» 으로 그린다. */
function _pendingNotice(el, feed, label){
  const st = feed.status();
  if(feed.ready() || (st !== 'loading' && st !== 'error')) return false;
  el.innerHTML = '';
  const box = document.createElement('div'); box.className = 'mh-ibx-empty';
  if(st === 'error'){
    box.textContent = label + '을 불러오지 못했어요';
    const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'mh-ibx-go'; retry.textContent = '다시 시도';
    retry.onclick = ()=>{ feed.refresh({ manual: true }); };
    box.appendChild(document.createElement('br')); box.appendChild(retry);
  } else box.textContent = label + '을 불러오는 중…';
  el.appendChild(box);
  return true;
}

/* 📩 우편 칸 — 카드(아이콘 · 제목 · 종류 · 시각 · 보기). 누르면 본문을 펼치고 읽음. 🛠️ 답변은 버그제보 글로 간다. */
function _renderInboxMail(merged){
  const listEl = document.getElementById('mhInboxList');
  if(!listEl) return;
  if(_pendingNotice(listEl, mailFeed, '우편')) return;
  const ids = inboxSec.mailIds(merged);
  if(!ids.length){
    listEl.innerHTML = '<div class="mh-ibx-empty">받은 우편이 없어요</div>';
    return;
  }
  listEl.innerHTML = '';
  ids.forEach(id=>{
    const m = merged[id];
    const tag = inboxSec.tagOf(m);
    const isOpen = _inboxOpenId === id;
    const card = document.createElement('div');
    card.className = 'mh-ibx-card' + (m.read ? ' read' : ' unread') + (isOpen ? ' open' : '') + (m.pinned ? ' pinned' : '');

    const row = document.createElement('div'); row.className = 'mh-ibx-crow';
    const ic = document.createElement('span'); ic.className = 'mh-ibx-ic'; ic.textContent = _INBOX_ICON[tag];
    const main = document.createElement('div'); main.className = 'mh-ibx-cmain';
    const title = document.createElement('div'); title.className = 'mh-ibx-title';
    title.textContent = (m.pinned ? '📌 ' : '') + (m.title || '(제목 없음)');
    const sub = document.createElement('div'); sub.className = 'mh-ibx-sub';
    sub.textContent = _INBOX_CAT_NAME[tag] + (m.ts ? ' · ' + _inboxTimeStr(m.ts) : '');
    main.appendChild(title); main.appendChild(sub);
    const go = document.createElement('button'); go.type = 'button'; go.className = 'mh-ibx-go';
    go.textContent = ((tag === 'bug' && m.bugId) || tag === 'xmas') ? '가기' : (isOpen ? '접기' : '보기');   // 누르면 카드 누르기로 올라간다
    row.appendChild(ic); row.appendChild(main); row.appendChild(go);
    const pinBtn = _inboxPinBtn(id, m); if(pinBtn) row.appendChild(pinBtn);
    row.appendChild(_inboxXBtn(id, m));

    card.appendChild(row);
    card.appendChild(_inboxBodyEl('mh-ibx-body', m));
    card.onclick = ()=>{
      _inboxOpenId = isOpen ? null : id;
      if(_inboxOpenId === id) _inboxMarkRead(id, m);   // 펼치는 순간 읽음
      // 🛠️ 답변 알림 — 펼치는 대신 버그제보 탭의 그 글로 간다(bug-board-ui.js)
      if(m.tag === 'bug' && m.bugId){
        _inboxOpenId = null; window._bugBoardOpen(m.bugId); return;
      }
      if(m.kind === 'XMAS_LETTER'){ _inboxOpenId = null; _setInboxSec('xmas'); renderInbox(); return; }   // 🎄 편지 도착 — 왼쪽 «받은 편지» 칸으로
      // 🎄 편지 반송 — 마이홈을 닫고 크리스마스 편지 창으로(일회성 · 크리스마스 창과 함께 걷는다)
      if(tag === 'xmas'){
        _inboxOpenId = null; twNav.go(twNav.NAV.MY_HOME_CLOSE, ()=>twNav.go(twNav.NAV.XMAS, 'letter')); return;
      }
      renderInbox();
    };
    listEl.appendChild(card);
  });
}
/* 🗑 읽은 우편 지우기 — 내 읽은 우편을 서버가 한 번에 지운다(모두에게 보낸 우편은 서버 한 벌이라 해당 없음). 확인창을 거친다. */
function _inboxClearRead(){
  if(!getMyUserId() || mailFeed.clearing()) return;
  const n = Object.values(mailFeed.items()).filter(m => m.read).length;   // 확인창에 보일 수 — 지우는 건 서버
  if(!n){ toast('지울 읽은 우편이 없어요'); return; }
  _mhAsk('읽은 우편 지우기', `읽은 우편 ${n}통을 지울까요? 지운 우편은 되돌릴 수 없어요.`, [
    { label:'지우기', danger:true, run: async ()=>{
      const btn = document.getElementById('mhInboxClearRead');
      if(btn) btn.disabled = true;
      try{
        const deleted = await mailFeed.removeRead();   // 못 지웠으면 null(오류 번호로 알렸다)
        if(deleted === null) return;
        if(_inboxOpenId && !(_inboxOpenId in mailFeed.items())) _inboxOpenId = null;
        toast(deleted > 0 ? `읽은 우편 ${deleted}통을 지웠어요` : '지울 읽은 우편이 없어요');
      }finally{
        if(btn) btn.disabled = false;
      }
    } },
    { label:'취소' },
  ]);
}

/* 📢 소식 칸 — 가운데 제목 목록(위에서 종류 고르기 · 📌 고정은 늘 위) + 오른쪽 본문. 고르면 읽음. */
function _renderInboxNews(merged, un){
  document.querySelectorAll('#mhInboxTabs .mh-ibx-tab').forEach(t=>{
    t.classList.toggle('on', t.dataset.tag === _inboxFilter);
    t.classList.toggle('new', (un[t.dataset.tag] || 0) > 0);   // 공지 · 업데이트에 새 글이 있으면 빨간 점('all' 은 un 에 없다)
  });
  const listEl = document.getElementById('mhNewsList');
  const viewEl = document.getElementById('mhNewsView');
  if(!listEl || !viewEl) return;
  if(_pendingNotice(listEl, noticeFeed, '소식')){ viewEl.innerHTML = ''; return; }
  const ids = inboxSec.newsIds(merged, _inboxFilter);
  if(_newsOpenId && ids.indexOf(_newsOpenId) < 0) _newsOpenId = null;   // 지워졌거나 · 종류를 바꿔 목록에서 빠졌으면 본문도 비운다

  if(!ids.length){
    listEl.innerHTML = '<div class="mh-ibx-empty">소식이 없어요</div>';
  } else {
    listEl.innerHTML = '';
    ids.forEach(id=>{
      const m = merged[id];
      const tag = inboxSec.tagOf(m);
      const it = document.createElement('div');
      it.className = 'mh-news-item' + (m.read ? ' read' : ' unread') + (_newsOpenId === id ? ' sel' : '') + (m.pinned ? ' pinned' : '');
      const head = document.createElement('div'); head.className = 'mh-news-head';
      const mark = document.createElement('span'); mark.className = m.pinned ? 'mh-ibx-pin' : 'mh-news-dot';
      mark.textContent = m.pinned ? '📌' : '';
      const cat = document.createElement('span'); cat.className = 'mh-news-cat ' + tag; cat.textContent = _INBOX_CAT_NAME[tag];
      const title = document.createElement('span'); title.className = 'mh-news-title'; title.textContent = m.title || '(제목 없음)';
      head.appendChild(mark); head.appendChild(cat); head.appendChild(title);
      const date = document.createElement('div'); date.className = 'mh-news-date'; date.textContent = _inboxTimeStr(m.ts);
      it.appendChild(head); it.appendChild(date);
      it.onclick = ()=>{
        _newsOpenId = id;
        _inboxMarkRead(id, m);
        renderInbox();
      };
      listEl.appendChild(it);
    });
  }

  if(!_newsOpenId){
    viewEl.innerHTML = ids.length ? '<div class="mh-ibx-empty">왼쪽 목록에서 글을 골라 주세요</div>' : '';
    return;
  }
  const m = merged[_newsOpenId], id = _newsOpenId, tag = inboxSec.tagOf(m);
  viewEl.innerHTML = '';
  const banner = document.createElement('div'); banner.className = 'mh-news-banner ' + tag; banner.textContent = m.title || '(제목 없음)';
  const vt = document.createElement('div'); vt.className = 'mh-news-vtitle'; vt.textContent = m.title || '(제목 없음)';
  const meta = document.createElement('div'); meta.className = 'mh-news-meta';
  const metaTxt = document.createElement('span'); metaTxt.textContent = _INBOX_CAT_NAME[tag] + (m.ts ? ' · ' + _inboxTimeStr(m.ts) : '') + (m.pinned ? ' · 📌 고정' : '');
  meta.appendChild(metaTxt);
  const pinBtn = _inboxPinBtn(id, m); if(pinBtn) meta.appendChild(pinBtn);
  if(isAdmin() && noticeFeed.confirmed()){
    const del = document.createElement('span'); del.className = 'mh-news-del'; del.textContent = '🗑 모두에게서 지우기';
    del.onclick = (e)=>{
      e.stopPropagation();
      _mhAsk('소식 지우기', '이 소식을 모든 사용자에게서 지울까요?', [
        { label:'지우기', danger:true, run: async ()=>{ _newsOpenId = null; await _inboxDelete(id, m); } },
        { label:'취소' },
      ]);
    };
    meta.appendChild(del);
  }
  viewEl.appendChild(banner); viewEl.appendChild(vt); viewEl.appendChild(meta);
  viewEl.appendChild(_inboxBodyEl('mh-news-body', m));
}

/* 🔔 [모두 읽음] — 소식은 이 PC 에 읽음으로, 우편은 서버에. 우편을 아직 못 받았으면 서버 쪽은 건드리지 않는다 */
async function markAllRead(){
  _inboxBcMarkAllRead();
  mhScheduler.refreshBellBadge();
  renderInbox();
  if(mailFeed.status() !== 'ready'){ toast('우편을 아직 불러오지 못했어요. 불러온 뒤에 다시 눌러 주세요'); return; }
  if(await mailFeed.markAllRead()) toast('모두 읽음 처리했어요');   // 실패는 오류 번호로 알렸다
}
/* 📢 관리자 소식 올리기 — 서버가 받으면 true(실패는 오류 번호로 알렸다) */
const sendBroadcast = (o)=>noticeFeed.sendBroadcast(o);

letterBox.setOnChange(renderInbox);   // 🎄 받은 편지를 받거나 못 받으면 다시 그린다
return {
  renderMyHomeFriendList,                          // 👥 친구 목록 그리기 — 친구 구독 · 마이홈 열기 · 검색 입력
  friendSearchToggle: _mhFriendSearchToggle,       // 🔍 검색줄 열고 닫기 — Ctrl+F · Esc · ✕ · 탭 바꾸기 · 마이홈 닫기
  setFriendFilter: (v)=>{ _friendFilter = v; },    // 🔍 검색어 — 검색 입력
  friendRoomTag: _friendRoomTag,                   // 🔒 친구 방 코드(시크릿룸은 빈 값) — 친구 방 놀러 가기 연결
  friendInRoom: _friendInRoom,                     // 🏠 친구가 방에 있는가 — 방 초대 고르기 창
  renderInbox,                                     // 📩 우편함 그리기 — 수령함 · 공지 구독 · 우편함 탭 · 왼쪽 메뉴 · 종류 · 모두 읽음
  retryIfFailed,                                   // 📩 닫힌 동안 못 받은 피드를 다시 받는다 — 우편함 탭 누르기 · 마이홈 열기
  inboxEnter: _inboxEnter,                         // 📩 우편함 탭에 들어올 때 처음 보일 칸 고르기 — 마이홈 탭 바꾸기
  setInboxSec: _setInboxSec,                       // 📩 왼쪽 세로 메뉴 — 우편 · 소식 · 받은 편지
  inboxLeave: ()=>letterBox.leave(),               // 🎄 우편함을 벗어날 때 추천곡 멈춤 — 다른 탭 · 마이홈 닫기
  setInboxFilter: (v)=>{ _inboxFilter = v; },      // 📢 소식 종류 — 소식 목록 위 줄
  setInboxOpenId: (v)=>{ _inboxOpenId = v; },      // 📩 펼친 우편 — 칸 · 종류 바꾸면 비운다
  markAllRead,                                     // 📩 모두 읽음 — [모두 읽음] 버튼
  sendBroadcast,                                   // 📢 관리자 소식 올리기 — 우편함 작성 창
  inboxClearRead: _inboxClearRead,                 // 🗑 읽은 우편 지우기 — 우편 칸 아래 버튼
  inboxTagLabel: _inboxTagLabel,                   // 📩 태그 이름 — 새 우편 토스트 · 관리자 공지 보내기 확인
  inboxTimeStr: _inboxTimeStr,                     // 📩 시각 글자 — 친구 관리(요청 · 보낸 요청)
  inboxUnreadCount: _inboxUnreadCount,             // 📩 안 읽은 수 — 🔔 벨 뱃지(스케줄러)
  refreshFriendTabBadge: _refreshFriendTabBadge,   // 📩 우편함 탭 보상 배지 — 마이홈 열기 · 스케줄러
  linkifyText: _linkifyText,                       // 🔗 본문 주소 · 라이선스 키 — 업데이트 공지 팝업
  bindExtLinks: _bindExtLinks,                     // 🔗 링크 · 키 누르기(위임) — 업데이트 공지 팝업
  renderGiftBox,                                   // 💝 선물함 — 친구 관리 선물함 서브탭
  giftStat: _giftStat,                             // 💝 「⭐ n/20 · 보관 m/30」 — 친구 관리(다른 서브탭이면 비움)
  // 검사용
  inboxMerged: _inboxMerged,
  mhHl: _mhHl,
  mhAsk: _mhAsk,
  state: ()=>({ selectedFriend: _mhSelectedFriend, friendFilter: _friendFilter, inboxSec: _inboxSec, inboxFilter: _inboxFilter, inboxOpenId: _inboxOpenId, newsOpenId: _newsOpenId }),
};
}

const api = { createMyHomeInbox };
if(typeof window !== 'undefined') window.TwMyHomeInbox = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
