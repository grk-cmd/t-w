/* friends-sub.js — 👥 내 친구 목록 한 벌 — 상태(불러오는 중 · 못 불러옴 · 받음) · 다시 걸기 · 판정용 한 번 읽기 · 목록 열기/닫기
   책임: 친구 목록 구독(포트 friends/friends-port.js 의 watchList — 추가 · 삭제)을 «동시에 하나만» 건다. 실패하면 목록을 열 때(친구 탭 · 워킹룸 초대 목록)만 다시 건다 — 타이머 재시도는 없다.
     이름 · 레벨 · 소개 · 사진은 켤 때 한 번 + 목록을 열 때 포트의 listFriends(서버 먼저)로 받아 목록에 얹는다.
     그중 이름 · 레벨 · 회차(프로필)는 목록이 열려 있는 동안 접속 상태와 같이 듣는다(watchProfile — 같은 조건 · 같은 수명). 소개 · 사진은 열 때 한 번뿐.
     그 사이 새로 생긴 친구(구독에 늘어난 id)는 그 친구만 readFriend(서버 먼저)로 한 번 받는다 — 실행마다 친구당 한 번 · 실패면 자리표시('...') 그대로.
     접속 상태(온라인 · 방)는 realtime 듣기 하나(서버가 바뀐 친구만 알림), 프로필은 친구별 구독 — 둘 다 목록이 하나라도 열려 있는 동안만 듣고 닫으면 푼다(마지막 값은 남는다).
     사용자가 누른 한 번 읽기(refreshPresence)가 실패하면 오류 번호(E-FR-05)로 한 번 알린다 — 이어지는 동안 되풀이하지 않고, 받으면 다시 알릴 수 있게 되돌린다.
     연결이 멈춘 화면은 끊김 정책(rt-hub · 끊김 띠) 몫이라 듣기 상태로 오류를 띄우지 않는다. 혼자 다시 받지 않는다(연결이 다시 붙으면 듣기가 스스로 다시 걸린다).
     서버가 친구 목록을 못 받아 듣기를 거절하면(failed) live 로 두지 않고 — 목록을 다시 열 때(사용자 동작) · 다시 붙을 때만 다시 묻는다.
     목록이 닫혀 있을 때 친구 이름이 필요한 곳(마이홈 구경)은 refreshProfile(fid) 로 그 친구 프로필만 한 번 새로 읽는다.
     닫혀 있을 때 접속 상태가 필요한 곳(놀러 가기 · 파도타기 친구 고르기)은 refreshPresence(ids) 로 그 친구들만 한 번(요청 하나) 읽는다.
     친구 추가 · 수락 판정은 friendsForCheck() 로 — 받았으면 지금 목록, 아니면 이 모듈 한 곳에서만 한 번 읽는다(진행 중이면 모두가 같은 Promise).
     화면은 notice() 하나로 같은 문구 · 같은 상태를 읽는다.
     ⭐ 즐겨찾기는 목록 칸(구독 값)의 favorite 이 주인이다 — setFavorite 이 서버에 쓰고, 서버가 돌려준 값을 그 칸에 얹는다
       (서버는 내 즐겨찾기를 바꿔도 friends 알림을 보내지 않는다 · 다른 PC 는 다음 목록 받기 때 본다). 실패는 E-FR-08.
   deps: subscribe(myId, onChange, onError) → 해제 함수 · fetchOnce(myId) → Promise<{친구id:{addedAt}}>(판정용) ·
         listFriends(myId) → Promise<{친구id: 친구}>(이름 · 레벨 · 소개 · 사진) · readFriend(fid) → Promise<친구 | null>(새 친구 한 명) ·
         setFavorite(fid, favorite) → Promise<boolean>(⭐ 서버가 저장한 값 · 못 하면 던짐) ·
         watchPresence(myId, ids, onChange, onStatus('waiting' | 'live' | 'failed')) → 해제 함수 · readPresence(ids) → Promise<{친구id: 접속 상태}>(못 받으면 던짐) · retryPresence() → bool(듣기가 못 받음이면 한 번 다시) · watchProfile(myId, ids, onChange) → 해제 함수 · readProfile(fid) → Promise<프로필> · current() → 지금 목록 ·
         setFriends(v) · getMyUserId() · toast(msg) · notifyError — 오류 번호로 알리는 함수(TwErrorCodes.notify) · setTimer(fn, ms) → id · clearTimer(id) · onUnload(fn)(앱 종료 · 로그아웃 뒤 재시작 때 정리)
   내보냄: start(myId, onFriends, onStatus) · stop() · status() · presenceStatus()(PRES) · notice() · retryIfFailed() · friendsForCheck({ quiet? }) ·
         open(key, onUpdate, onStatus?)(목록을 열 때 — 다시 걸기 · 이름 받기 · 접속 상태 듣기 · 열려 있는 동안 바뀌면 onUpdate) · close(key) ·
         refreshPresence(ids) → Promise(듣고 있지 않은 친구만 한 번 읽기) · refreshProfile(fid) → Promise<bool>(친구면 이름 · 레벨을 새로 — 듣는 중이면 그대로 true) ·
         setFavorite(fid, on) → Promise<bool>(⭐ 켜고 끄기 — 저장했으면 true · 친구가 아님 · 보내는 중 · 실패면 false)
     순수: noticeFor(status) · friendOf(entry, card, pres) · mergeFriends(ids, details, presence) · NOTICE · STATUS · PRES · SUB_WAIT_MS (TwFriendsSub 위)
   ⚠️ 구독이 연결 시도 중이면 따로 읽지 않고 그 결과를 SUB_WAIT_MS 까지 기다린다 — 같은 경로를 두 번 읽지 않게.
   ⚠️ 한 번 읽은 값은 그 판정에만 쓴다(받음으로 치지 않는다 · 따로 캐시 안 함). 그 사이 구독 값이 왔으면 구독 값이 이긴다.
   ⚠️ 받은 목록이 비어 있으면 READY 다(«친구 없음»). 아직 못 받았거나 못 받은 것과 섞지 않는다.
   ⚠️ 듣는 동안 받은 프로필(_live)은 늦게 끝난 목록 받기 · 한 명 받기보다 이긴다 — 목록 받기 쪽 값은 서버 사본 · 10분 기억이라 더 옛것일 수 있다.
   검사: checks/sim-friends-sub.js */
(function(){

const SUB_WAIT_MS = 3000;   // 판정이 연결 시도 중인 구독을 기다리는 상한 — 넘으면 그때 한 번 읽는다
const PRES = { IDLE: 'idle', LIVE: 'live', WAITING: 'waiting', FAILED: 'failed' };   // 접속 상태 듣기 — 값은 friends-presence-rt.js 의 LIVE · WAITING · FAILED
const STATUS = { IDLE: 'idle', LOADING: 'loading', ERROR: 'error', READY: 'ready' };
const NOTICE = {
  loading: '친구 목록을 불러오는 중이에요',
  error: '친구 목록을 불러오지 못했어요.\n잠시 후 다시 시도할게요',   // 두 문장 사이 줄바꿈 — 그리는 쪽은 white-space:pre-line(마이홈 친구 탭 · 초대 목록)
  checkFail: '친구 목록을 불러오지 못했어요.\n잠시 후 다시 눌러 주세요',   // 토스트 — 줄바꿈은 toast 의 pre-line(fix/toast-newline)이 그린다
};

/* 친구 한 명 = 목록 칸(entry — addedAt) 위에 이름 · 사진(card) · 접속 상태(pres)를 얹는다. 값이 undefined 인 칸은 덮지 않는다
   (null 은 덮는다 — level null = 배지 숨김). 아직 아무것도 없으면 예전 자리표시와 같다(이름 '...' · 오프라인). */
const FRIEND_BLANK = Object.freeze({ name: '...', online: false, lastSeen: 0 });
function friendOf(entry, card, pres){
  const out = Object.assign({}, FRIEND_BLANK, entry || {});
  for(const src of [card, pres]){
    if(!src) continue;
    for(const k of Object.keys(src)) if(src[k] !== undefined) out[k] = src[k];
  }
  return out;
}
/* 목록(ids — 구독이 준 { 친구id: 칸 })에 있는 친구만. 받은 이름 목록에만 있는 id(서버 사본이 늦음)는 버린다. */
function mergeFriends(ids, details, presence){
  const out = {};
  for(const fid of Object.keys(ids || {})) out[fid] = friendOf(ids[fid], details && details[fid], presence && presence[fid]);
  return out;
}

/* 받기 전(IDLE · LOADING)은 «불러오는 중», 못 받았으면 «못 불러옴», 받았으면 null(목록을 그린다). */
function noticeFor(status){
  if(status === STATUS.READY) return null;
  return status === STATUS.ERROR ? NOTICE.error : NOTICE.loading;
}

function createFriendsSub(deps){
const subscribe = deps.subscribe;
const fetchOnce = deps.fetchOnce;
const listFriends = deps.listFriends;
const readFriend = deps.readFriend;
const setFavoriteNet = deps.setFavorite;
const watchPresence = deps.watchPresence;
const readPresence = deps.readPresence;
const retryPresence = deps.retryPresence;
const watchProfile = deps.watchProfile;
const readProfile = deps.readProfile;
const current = deps.current;
const setFriends = deps.setFriends;
const getMyUserId = deps.getMyUserId;
const toast = deps.toast;
const notifyError = deps.notifyError;
const setTimer = deps.setTimer;
const clearTimer = deps.clearTimer;
const onUnload = deps.onUnload;
let _status = STATUS.IDLE;
let _myId = null, _onFriends = null, _onStatus = null;
let _unsub = null;     // 지금 걸린 구독의 해제 함수(하나뿐)
let _gen = 0;          // 구독마다 올린다 — 풀었거나 새로 건 구독의 늦은 소식은 버린다
let _okSeq = 0;        // 구독 값이 올 때마다 올린다 — 늦게 끝난 한 번 읽기가 구독 값을 덮지 않게
let _waiters = [];     // 연결 시도 중인 구독의 결과를 기다리는 판정들
let _check = null;     // 진행 중인 판정(하나뿐 — 부르는 곳 모두가 같이 기다린다)
let _checkLoud = false;   // 그 판정을 기다리는 쪽 중 토스트를 바라는 쪽이 있나(quiet 아닌 쪽이 하나라도 있으면 실패 토스트 한 번)
let _fetching = false, _retryAfterFetch = false;
let _ids = {};         // 구독이 준 목록 { 친구id: 칸 } — 누가 친구인지는 이것만 본다
let _details = {};     // listFriends 로 받은 이름 · 레벨 · 소개 · 사진 { 친구id: 칸 }
let _detailsP = null;  // 진행 중인 이름 받기(하나뿐)
let _detailsTried = false;   // 이름 받기를 한 번이라도 끝냈나(성공이든 실패든) — 첫 받기 동안만 «불러오는 중»
let _run = 0;          // start · stop 마다 올린다 — 지난 실행의 늦은 이름 받기는 버린다
let _gotIds = false;   // 이번 실행에서 구독 값을 한 번이라도 받았나 — 그 뒤에 늘어난 id 만 «새 친구»
let _asked = {};       // 이번 실행에서 한 명 받기를 이미 물은 친구 { 친구id: true } — 진행 중 · 실패도 다시 안 묻는다(다음 목록 받기가 채운다)
let _open = {};        // 열려 있는 목록 { key: onUpdate | null }
let _openStatus = {};  // 그중 목록 상태(불러오는 중 · 못 불러옴)도 듣는 목록 { key: onStatus }
let _presence = {};    // 접속 상태 { 친구id: { online, lastSeen, room, inRoom, locked } } — 닫은 뒤에도 마지막 값은 남는다
let _live = {};        // 듣는 동안 받은 프로필 { 친구id: { name, level, cyc, clv, starC } } — 닫으면 비운다(값은 _details 에 남는다)
let _presOff = null;   // 지금 걸린 실시간 듣기(접속 상태 · 프로필)의 해제 함수(하나뿐 — 친구 n명을 한 벌로)
let _presState = PRES.IDLE;   // 접속 상태 듣기 상태 — 닫으면 IDLE
let _presFailShown = false;   // 접속 상태 못 받음을 이미 알렸나 — 받으면 되돌린다(이어지는 실패는 한 번만)
let _presKey = '';     // 그 듣기가 보는 친구 id(정렬해 이은 글) — 같으면 다시 걸지 않는다
let _favBusy = {};     // ⭐ 보내는 중인 친구 { 친구id: true } — 답이 오기 전 또 누르면 무시(켜고 끄기가 엇갈려 도착하지 않게)

function _setStatus(s){
  if(_status === s) return;
  _status = s;
  try{ if(_onStatus) _onStatus(s); }catch(e){ console.warn('[친구 목록] 상태 그리기 실패', e); }
  for(const k of Object.keys(_openStatus)){
    try{ _openStatus[k](); }catch(e){ console.warn('[친구 목록] 열린 목록 상태 그리기 실패', k, e); }
  }
}
function _wake(){ const w = _waiters; _waiters = []; w.forEach(fn => fn()); }
function _detach(){
  const u = _unsub; _unsub = null;
  if(u){ try{ u(); }catch(_){} }
}
/* 지금 목록을 그리는 쪽에 넘긴다 — 받은 뒤에만(받기 전에 넘기면 판정용으로 한 번 읽은 목록을 빈 값으로 덮는다). */
function _emit(){
  if(_status !== STATUS.READY) return;
  if(_onFriends) _onFriends(mergeFriends(_ids, _details, _presence));
  for(const k of Object.keys(_open)){
    const fn = _open[k];
    if(fn){ try{ fn(); }catch(e){ console.warn('[친구 목록] 열린 목록 다시 그리기 실패', k, e); } }
  }
}
function _ok(gen, friends){
  if(gen !== _gen) return;
  _okSeq++;
  const prev = _gotIds ? _ids : null;
  _ids = friends || {};
  _gotIds = true;
  _status = STATUS.READY;   // 그리기 전에 바꾼다 — onFriends 가 그리는 화면이 notice() 를 읽는다
  _emit();
  _wake();
  _syncPresence();   // 목록이 열려 있으면 늘어난 · 줄어든 친구에 맞춰 다시 듣는다
  if(prev) _loadNew(Object.keys(_ids).filter(fid=>!(fid in prev)));
}
/* 새로 생긴 친구(지난 구독 값에 없던 id) 중 이름을 아직 모르는 친구만 한 명씩 받는다.
   첫 구독 값은 새 친구로 치지 않는다 — 첫 목록 받기가 실패했을 때 친구 n명을 한 명씩 묻지 않게. 첫 목록 받기 중이면 그것이 채운다. */
function _loadNew(added){
  if(!_detailsTried || !_myId) return;
  const run = _run;
  for(const fid of added){
    if(_details[fid] || _asked[fid]) continue;
    _asked[fid] = true;
    Promise.resolve()
      .then(()=>readFriend(fid))
      .then(v=>{ if(run !== _run || !v) return; _details[fid] = Object.assign({}, v, _live[fid]); _emit(); },
            e=>{ if(run === _run) console.warn('[친구 목록] 새 친구 이름 · 사진을 못 받음 — 자리표시 그대로', fid, e); });
  }
}
/* 한 번 읽기 실패를 알린다 — 이어지는 동안 한 번. 받으면(LIVE · 읽기 성공) 다시 알릴 수 있게 되돌린다. */
function _presFailed(err){
  if(_presFailShown) return;
  _presFailShown = true;
  try{ notifyError('E-FR-05', err); }catch(e){ console.warn('[친구 목록] 접속 상태 오류 알림 실패', e); }
}
function _presOk(){ _presFailShown = false; }
function _setPresState(s){
  if(_presState === s) return;
  _presState = s;
  if(s === PRES.LIVE) _presOk();
  _emit();
}
function _stopPresence(){
  const u = _presOff; _presOff = null; _presKey = ''; _live = {}; _presState = PRES.IDLE;
  if(u){ try{ u(); }catch(_){} }
}
/* 프로필 받음 — 이름 · 레벨 · 회차만 덮는다(소개 · 사진은 그대로). */
function _applyProfile(p){
  for(const fid of Object.keys(p || {})){
    if(!p[fid]) continue;
    _details[fid] = Object.assign({}, _details[fid], p[fid]);
  }
}
/* 실시간 듣기(접속 상태 · 프로필) — 목록이 하나라도 열려 있고 받은 뒤일 때만. 친구가 같으면 그대로 · 바뀌면 풀고 다시 · 아니면 푼다. */
function _syncPresence(){
  const want = (Object.keys(_open).length && _status === STATUS.READY && _myId) ? Object.keys(_ids).sort().join(',') : '';
  if(want && want === _presKey && _presOff) return;
  _stopPresence();
  if(!want) return;
  const run = _run;
  _presKey = want;
  const ids = want.split(','), offs = [];
  try{
    offs.push(watchPresence(_myId, ids,
      p=>{ if(run !== _run || _presKey !== want) return; Object.assign(_presence, p); _emit(); },
      s=>{ if(run !== _run || _presKey !== want) return; _setPresState(s); }));
  }
  catch(e){ console.warn('[친구 목록] 접속 상태 듣기 실패', e); }
  try{ offs.push(watchProfile(_myId, ids, p=>{ if(run !== _run || _presKey !== want) return; Object.assign(_live, p); _applyProfile(p); _emit(); })); }
  catch(e){ console.warn('[친구 목록] 프로필 듣기 실패', e); }
  _presOff = ()=>{ for(const off of offs){ if(off){ try{ off(); }catch(_){} } } };
}
/* 다시 받은 목록에 없는 지금 친구(서버 사본이 늦음)는 알던 이름을 남긴다 — 한 명 받기로 채운 새 친구가 '...' 로 돌아가지 않게. */
function _keepKnown(next){
  const out = Object.assign({}, next);
  for(const fid of Object.keys(_ids)) if(!out[fid] && _details[fid]) out[fid] = _details[fid];
  return out;
}
/* 이름 · 레벨 · 소개 · 사진 받기 — 포트가 서버 먼저 · 못 받으면 옛 경로. 진행 중이면 그것을 같이 기다린다. 실패해도 목록은 그대로 그린다. */
function _loadDetails(){
  if(_detailsP) return _detailsP;
  if(!_myId) return Promise.resolve();
  const run = _run, myId = _myId;
  _detailsP = Promise.resolve()
    .then(()=>listFriends(myId))
    .then(v=>{ if(run === _run){ _details = _keepKnown(v || {}); _applyProfile(_live); } },
          e=>{ if(run === _run) console.warn('[친구 목록] 이름 · 사진을 못 받음 — 받은 목록 그대로', e); })
    .then(()=>{
      if(run !== _run) return;
      _detailsP = null; _detailsTried = true;
      _emit();
    });
  return _detailsP;
}
function _fail(gen, err){
  if(gen !== _gen) return;
  _gen++;   // 이 구독은 끝 — subscribe 가 돌아오기 전에 실패를 알려도 돌려받은 해제 함수를 부른다(_attach)
  _detach();
  console.warn('[친구 목록] 구독 실패 — 목록을 열면 다시 걸어요', err);
  _setStatus(STATUS.ERROR);
  _wake();
  _syncPresence();
}
function _attach(){
  _detach();
  const gen = ++_gen;
  let u = null;
  try{ u = subscribe(_myId, f=>_ok(gen, f), e=>_fail(gen, e)); }
  catch(e){ _fail(gen, e); }
  if(gen === _gen) _unsub = u;
  else if(u){ try{ u(); }catch(_){} }
}

function start(myId, onFriends, onStatus){
  stop();
  _myId = myId; _onFriends = onFriends || null; _onStatus = onStatus || null;
  /* 내 코드가 없으면(로그인 전 · 처음 쓰는 PC) 구독 · 읽기 · 다시 걸기 없이 «친구 없음» — users/null/friends 는 규칙이 거부해 «못 불러옴» 이 된다.
     코드가 생기면 마이홈 시작(start)이 그때 건다. */
  if(!myId){ _myId = null; _setStatus(STATUS.READY); return; }
  _setStatus(STATUS.LOADING);
  _attach();
  _loadDetails();   // 켤 때 한 번 — 다른 곳(파도타기 · 마이홈 구경 · 스케줄러)도 이름을 쓴다
}
function stop(){
  _gen++; _run++;
  _detach();
  _stopPresence();
  _status = STATUS.IDLE;
  _ids = {}; _details = {}; _detailsP = null; _detailsTried = false; _presence = {}; _live = {}; _asked = {}; _gotIds = false; _presFailShown = false; _favBusy = {};
  _wake();
}
/* 목록을 열 때 부른다. 못 불러온 상태일 때만 다시 건다 — 받았거나 · 거는 중이면 아무것도 안 한다.
   한 번 읽기가 진행 중이면 그게 끝난 뒤에 건다(같은 경로를 동시에 두 번 읽지 않게). */
function retryIfFailed(){
  if(_status !== STATUS.ERROR || !_myId) return false;
  if(_fetching){ _retryAfterFetch = true; return false; }
  _setStatus(STATUS.LOADING);
  _attach();
  return true;
}
function _waitSub(){
  return new Promise(res=>{
    let t = null;
    const done = ()=>{ if(t != null){ clearTimer(t); t = null; } _waiters = _waiters.filter(f => f !== done); res(); };
    _waiters.push(done);
    t = setTimer(done, SUB_WAIT_MS);
  });
}
async function _fetch(){
  const id = _myId || getMyUserId();
  if(!id) return null;   // 계정을 모른다 — 빈 목록(«친구 없음»)으로 치지 않는다(부르는 쪽은 null 이면 아무것도 안 보낸다)
  const seq = _okSeq;
  _fetching = true;
  try{
    const ids = await fetchOnce(id);
    if(_okSeq !== seq || _status === STATUS.READY) return current() || {};   // 그 사이 구독 값이 왔다 — 구독 값이 이긴다
    const cur = current() || {}, out = {};
    Object.keys(ids || {}).forEach(fid=>{
      out[fid] = cur[fid] || friendOf(ids[fid], _details[fid]);
    });
    setFriends(out);
    return out;
  }catch(e){
    console.warn('[친구 목록] 판정용 읽기 실패', e);
    if(_checkLoud) toast(NOTICE.checkFail);   // 기다리는 쪽이 모두 quiet(상태를 스스로 그리는 곳)면 토스트 없이
    return null;
  }finally{
    _fetching = false;
    if(_retryAfterFetch){ _retryAfterFetch = false; retryIfFailed(); }
  }
}
/* 친구 추가 · 수락 판정에 쓸 목록 → Promise<목록 | null(못 읽음 — 토스트는 여기서 한 번)>.
   받았으면 지금 목록 그대로. 아니면 구독을 SUB_WAIT_MS 까지 기다리고, 그래도 없으면 한 번 읽는다. */
function friendsForCheck(opts){
  const loud = !(opts && opts.quiet);   // quiet — 못 읽음을 부르는 쪽이 화면으로 보인다(마이홈 [친구 신청] «다시 확인» 단추) · 토스트 없이
  if(_status === STATUS.READY) return Promise.resolve(current() || {});
  if(_check){ if(loud) _checkLoud = true; return _check; }
  _checkLoud = loud;
  _check = (async ()=>{
    if(_status === STATUS.LOADING){
      await _waitSub();
      if(_status === STATUS.READY) return current() || {};
    }
    return _fetch();
  })();
  const mine = _check;
  mine.then(()=>{ if(_check === mine){ _check = null; _checkLoud = false; } });
  return mine;
}
/* 목록을 열 때(친구 탭 · 워킹룸 초대 목록) — 못 불러왔으면 다시 걸고, 이름 · 사진을 다시 받는다(서버부터).
   onUpdate 는 열려 있는 동안 목록이 바뀌면 부른다(다시 그리기). 같은 key 로 또 열면 onUpdate 만 바꾼다(다시 받지 않음).
   onStatus(선택)는 목록 상태가 바뀌면 부른다 — onUpdate 는 받은 뒤에만 불려서 «못 불러옴» 을 모른다. */
function open(key, onUpdate, onStatus){
  const first = !(key in _open);
  _open[key] = onUpdate || null;
  if(onStatus) _openStatus[key] = onStatus; else delete _openStatus[key];
  if(!_myId) return;
  retryIfFailed();
  if(first) _loadDetails();
  _syncPresence();
  if(_presState === PRES.FAILED) retryPresence();   // 서버가 친구 목록을 못 받아 거절한 듣기 — 다시 열 때 한 번 다시 묻는다
}
function close(key){ delete _open[key]; delete _openStatus[key]; _syncPresence(); }
/* 듣고 있지 않은 친구의 접속 상태만 한 번 읽어 얹는다(놀러 가기 · 파도타기 친구 고르기) — 요청 하나(100명 넘으면 나눠서). 못 받으면 지난 값 그대로 + 오류 번호 한 번. */
function refreshPresence(ids){
  const watching = _presKey ? _presKey.split(',') : [];
  const need = (ids || []).filter(fid=>fid && watching.indexOf(fid) < 0);
  if(!need.length) return Promise.resolve();
  const run = _run;
  return Promise.resolve()
    .then(()=>readPresence(need))
    .then(p=>{
      if(run !== _run) return;
      _presOk();
      for(const fid of Object.keys(p || {})) if(p[fid]) _presence[fid] = p[fid];
      _emit();
    }, e=>{ if(run !== _run) return; console.warn('[친구 목록] 접속 상태 한 번 읽기 실패', e); _presFailed(e); _emit(); });
}
/* 친구 한 명의 이름 · 레벨을 새로(마이홈 구경 — 목록이 닫혀 있어도 옛 이름으로 굳지 않게) → Promise<true(친구 · 값 최신) | false(친구 아님 · 못 읽음)>.
   듣는 중이면 이미 최신이라 읽지 않는다. 받으면 목록에 얹고 다시 그린다(onFriends → 지금 목록). */
function refreshProfile(fid){
  if(!fid || !_myId || !(fid in _ids)) return Promise.resolve(false);
  if(_presKey && _presKey.split(',').indexOf(fid) >= 0) return Promise.resolve(true);
  const run = _run;
  return Promise.resolve()
    .then(()=>readProfile(fid))
    .then(p=>{
      if(run !== _run || !p) return false;
      _applyProfile({ [fid]: p });
      _emit();
      return true;
    }, e=>{ console.warn('[친구 목록] 친구 프로필 새로 읽기 실패', fid, e); return false; });
}
/* ⭐ 즐겨찾기 켜고 끄기 — 서버에 쓰고 서버가 돌려준 값을 목록 칸에 얹는다. 계정이 바뀌는 틈(OWNER_CHANGED · 받기 전)은 조용히 버린다. */
const FAV_STALE = ['OWNER_CHANGED', 'NOT_RECEIVED'];
function setFavorite(fid, on){
  if(!fid || !_myId || !(fid in _ids) || _favBusy[fid]) return Promise.resolve(false);
  const run = _run;
  _favBusy[fid] = true;
  return Promise.resolve()
    .then(()=>setFavoriteNet(fid, !!on))
    .then(v=>{
      if(run !== _run) return false;
      delete _favBusy[fid];
      if(!(fid in _ids)) return false;   // 그새 친구가 끊겼다
      _ids = Object.assign({}, _ids, { [fid]: Object.assign({}, _ids[fid], { favorite: v }) });
      _emit();
      return true;
    }, e=>{
      if(run !== _run) return false;
      delete _favBusy[fid];
      if(!(e && FAV_STALE.indexOf(e.code) >= 0)) notifyError('E-FR-08', e);
      return false;
    });
}
function status(){ return _status; }
/* 접속 상태 듣기가 어디까지 왔나(PRES) — «방에 있는 친구가 없음» 과 «아직 못 받음» 을 가를 때 */
function presenceStatus(){ return _presState; }
/* 받은 뒤라도 첫 이름 받기가 끝나기 전에는 «불러오는 중» — 이름 없는 목록('...')을 잠깐 보여 주지 않게. */
function notice(){
  if(_status === STATUS.READY && _detailsP && !_detailsTried) return NOTICE.loading;
  return noticeFor(_status);
}

onUnload(stop);

return {
  start,
  stop,
  status,
  presenceStatus,
  notice,
  retryIfFailed,
  friendsForCheck,
  open,
  close,
  refreshPresence,
  refreshProfile,
  setFavorite,
};
}

const api = { createFriendsSub, noticeFor, friendOf, mergeFriends, NOTICE, STATUS, PRES, SUB_WAIT_MS };
if(typeof window !== 'undefined') window.TwFriendsSub = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
