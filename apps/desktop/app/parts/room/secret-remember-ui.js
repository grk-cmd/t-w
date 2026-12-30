/* secret-remember-ui.js — 🔑 [⚙ 방 설정] 안 «들어온 사람이 코드를 기억» 줄(내 시크릿룸 안 · 방장만 · 자동 저장) — B-1129-5.
   방 설정 칸(room-info-ui.js)의 열림 · 닫힘 알림(onPanel)을 받아 줄을 읽고 그린다. 같은 칸이 방 창(ri) · F1 방 연결 탭(fsRi) 두 곳에 있다.
   내 시크릿룸인가는 로비 · 방 입장과 같은 한 곳(room-lobby-provider.js mySecretRoom)으로 가른다 — 코드가 지금 방과 같을 때만 줄이 보인다.
   값의 주인은 서버(secret-remember.js) — 못 읽으면 «불러오지 못했어요 · 다시 시도»(켬 / 끔을 짐작해 그리지 않는다) · 저장 실패는 E-ROOM-16 으로 알리고 서버 값으로 되돌린다.
   끄면 서버가 기억한 사람을 모두 지운다(다시 켜면 빈 목록부터) — 칸 아래 안내 글이 말한다.
   «친구» 표시 · [친구 아닌 사람 모두 체크] 는 서버가 준 줄마다의 friend 값으로(앱은 손님 userCode 를 받지 않는다).
   기억한 사람 목록 · 지우기는 줄 옆 [⚙ 관리] 가 여는 창(#secretRemOverlay) 하나에 있다 — 두 칸이 같이 쓰고, 연 칸이 닫히면 같이 닫힌다. 모두 지우기는 한 번 확인한다.
   이름은 남이 정한 값이라 textContent 로만 넣는다.
   classic script(window.TwSecretRememberUi) — app.js 가 방 입장 모듈 뒤(최근 방 바로 앞)에서 createSecretRememberUi(deps) · 밖에서 부르는 이름은 reload(시크릿룸 코드가 바뀌어 목록이 비었을 때). 검사: checks/sim-secret-remember.js */
(function(){

const VIEWS = Object.freeze(['ri', 'fsRi']);   // 칸 id 머리 — room-info-ui.js VIEWS 와 같다
const TEXT = Object.freeze({
  loading: '불러오는 중…',
  failed: '불러오지 못했어요',
  count: (n) => '기억한 사람 (' + n + ')',
  empty: '아직 기억한 사람이 없어요',
  picked: (n) => n + '명 골랐어요',
  friend: '친구',
  confirmAll: (n) => '기억한 ' + n + '명을 모두 지울까요? 다음에 코드를 다시 넣어야 해요.',
});

/** 날짜 → «MM-DD»(모르면 빈 글) */
function mmdd(ms){
  if(typeof ms !== 'number' || !isFinite(ms)) return '';
  const d = new Date(ms);
  return String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/** 친구 아닌 사람들의 id */
function strangersOf(members){
  return members.filter((m) => !m.friend).map((m) => m.id);
}

/**
 * @param {{
 *   remember: { members(): Promise<{ remember: boolean, members: { id: string, name: string, at: number|null, friend: boolean }[] }>,
 *               setRemember(on: boolean): Promise<{ remember: boolean, members: object[] }>,
 *               forget(who: string[]|'all'): Promise<{ remember: boolean, members: object[] }> },
 *   mySecretRoom: () => Promise<{ code: string }|null>,   // 읽기 실패는 던진다(room-lobby-provider.js)
 *   roomCode: () => string|null,
 *   isSecretCode: (code: unknown) => boolean,             // 시크릿룸 코드인가(room-state.js — 한 곳)
 *   onPanel: (fn: (prefix: string, open: boolean) => void) => void,   // [⚙ 방 설정] 칸 열림 · 닫힘 알림(room-info-ui.js)
 *   flashSaved: (prefix: string) => void,                 // «✓ 저장됐어요»(room-info-ui.js)
 *   attachDragScroll: (el: HTMLElement) => void,          // 스크롤바를 숨긴 목록을 끌어 움직이기(shared/drag-scroll.js)
 *   notifyError: (code: string, err?: unknown) => void,
 * }} deps
 */
function createSecretRememberUi(deps){
const remember = deps.remember;
const mySecretRoom = deps.mySecretRoom;
const roomCode = deps.roomCode;
const isSecretCode = deps.isSecretCode;
const onPanel = deps.onPanel;
const flashSaved = deps.flashSaved;
const attachDragScroll = deps.attachDragScroll;
const notifyError = deps.notifyError;

const $ = (id) => document.getElementById(id);

/* 상태는 두 칸과 관리 창이 같이 쓴다 — 서버 값 하나. */
let st = { status: 'idle', data: null };   // status: idle · loading · ready · failed
let gen = 0;                               // 닫거나 다시 열면 앞 읽기의 답을 버린다
let saving = Promise.resolve();            // 저장은 한 줄로
const views = VIEWS.map((p) => ({ p, el: (k) => $(p + k), open: false }));
const viewOf = (p) => views.find((v) => v.p === p);
let owner = null;            // 관리 창을 연 칸 — null 이면 창이 닫혀 있다
const picked = new Set();    // 관리 창에서 고른 사람 id

function paintView(v){
  const row = v.el('RemRow');
  if(!v.open || st.status === 'idle'){ row.hidden = true; return; }
  row.hidden = false;
  const ready = st.status === 'ready';
  const d = ready ? st.data : null;
  v.el('RemOn').checked = !!(d && d.remember);
  v.el('RemOn').disabled = !ready;   // 모르면 켬 / 끔을 바꾸게 하지 않는다
  v.el('RemState').hidden = ready;
  v.el('RemState').textContent = st.status === 'loading' ? TEXT.loading : (st.status === 'failed' ? TEXT.failed : '');
  v.el('RemRetry').hidden = st.status !== 'failed';
  v.el('RemManage').hidden = !(d && d.remember);
}
function paintManage(){
  if(!owner) return;
  const d = st.status === 'ready' ? st.data : null;
  if(!d || !d.remember){ closeManage(); return; }   // 껐거나 다시 읽는 중 — 보일 목록이 없다
  for(const id of Array.from(picked)) if(!d.members.some((m) => m.id === id)) picked.delete(id);
  $('secretRemCount').textContent = TEXT.count(d.members.length);
  $('secretRemPickStrangers').disabled = !strangersOf(d.members).length;
  const rows = $('secretRemRows');
  const top = rows.scrollTop;   // 다시 그려도 보던 자리 그대로
  rows.textContent = '';
  if(!d.members.length){
    const e = document.createElement('div'); e.className = 'ri-rem-empty'; e.textContent = TEXT.empty;
    rows.appendChild(e);
  }
  for(const m of d.members){
    const lab = document.createElement('label'); lab.className = 'ri-rem-item';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = picked.has(m.id);
    cb.onchange = () => { if(cb.checked) picked.add(m.id); else picked.delete(m.id); paintPicked(); };
    const name = document.createElement('span'); name.className = 'ri-rem-name'; name.textContent = TwPersonName.shown(m.name);
    lab.appendChild(cb); lab.appendChild(name);
    if(m.friend){
      const tag = document.createElement('span'); tag.className = 'ri-rem-friend'; tag.textContent = TEXT.friend;
      lab.appendChild(tag);
    }
    const at = document.createElement('span'); at.className = 'ri-rem-at'; at.textContent = mmdd(m.at);
    lab.appendChild(at);
    rows.appendChild(lab);
  }
  rows.scrollTop = top;
  $('secretRemForgetAll').disabled = !d.members.length;
  if(!d.members.length) $('secretRemConfirm').hidden = true;
  $('secretRemConfirmText').textContent = TEXT.confirmAll(d.members.length);
  paintPicked();
}
function paintPicked(){
  $('secretRemPicked').textContent = TEXT.picked(picked.size);
  $('secretRemForgetSel').disabled = !picked.size;
}
function paintAll(){ for(const v of views) paintView(v); paintManage(); }

function openManage(v){
  if(st.status !== 'ready' || !st.data.remember) return;
  owner = v;
  picked.clear();
  $('secretRemConfirm').hidden = true;
  $('secretRemOverlay').classList.add('on');
  paintManage();
  $('secretRemRows').scrollTop = 0;
}
function closeManage(){
  owner = null;
  picked.clear();
  $('secretRemConfirm').hidden = true;
  $('secretRemOverlay').classList.remove('on');
}

async function load(){
  const g = ++gen;
  if(!isSecretCode(roomCode())){ st = { status: 'idle', data: null }; paintAll(); return; }   // 시크릿룸이 아니면 줄째 없다(묻지도 않는다)
  st = { status: 'loading', data: null };
  paintAll();
  let next;
  try{
    await saving;   // 가고 있는 저장이 끝난 뒤 읽는다 — 먼저 읽으면 저장 전 값이 남는다(저장 답은 gen 이 달라 버린다)
    if(g !== gen) return;
    const mine = await mySecretRoom();
    if(g !== gen) return;
    if(!mine || mine.code !== roomCode()){ st = { status: 'idle', data: null }; paintAll(); return; }   // 내 시크릿룸이 아니다 — 줄째 없음
    next = { status: 'ready', data: await remember.members() };
  }catch(e){
    console.warn('[방] 코드 기억 목록을 읽지 못했어요', e);
    next = { status: 'failed', data: null };
  }
  if(g !== gen) return;
  st = next;
  paintAll();
}

/** 방 설정 칸이 열렸다 — 내 시크릿룸이면 목록을 읽는다(열 때마다 새로) */
function open(p){
  const v = viewOf(p);
  if(!v) return;
  v.open = true;
  load();
}
/** 방 설정 칸이 닫혔다 */
function close(p){
  const v = viewOf(p);
  if(!v) return;
  v.open = false;
  if(owner === v) closeManage();
  paintView(v);
  if(!views.some((x) => x.open)){ gen++; st = { status: 'idle', data: null }; }
}

/* 저장 한 번 — 답으로 상태를 바꾼다. 실패는 E-ROOM-16 · 서버 값(앞 상태)으로 다시 그린다.
   누를 수 있나 · 어느 읽기에서 눌렀나는 누른 때에 정한다 — 줄을 서 있는 사이 칸을 닫아도 누른 저장은 보낸다. */
function save(v, run){
  if(st.status !== 'ready') return saving;
  const g = gen;
  const go = async () => {
    let d;
    try{ d = await run(); }
    catch(e){ notifyError('E-ROOM-16', e); paintAll(); return; }
    if(g !== gen) return;
    st = { status: 'ready', data: d };
    paintAll();   // 고른 사람 가운데 지워진 사람은 그리면서 빠진다
    flashSaved(v.p);
  };
  const p = saving.then(go, go);
  saving = p.catch(() => {});
  return p;
}

onPanel((p, isOpen) => { if(isOpen) open(p); else close(p); });

for(const v of views){
  v.el('RemOn').onchange = () => { const on = v.el('RemOn').checked; save(v, () => remember.setRemember(on)); };
  v.el('RemRetry').onclick = () => { load(); };
  v.el('RemManage').onclick = () => { openManage(v); };
}
$('secretRemPickStrangers').onclick = () => {
  if(!owner) return;   // 창이 떠 있으면 상태는 늘 ready 다(paintManage)
  for(const id of strangersOf(st.data.members)) picked.add(id);
  paintManage();
};
$('secretRemForgetSel').onclick = () => { const ids = Array.from(picked); if(owner && ids.length) save(owner, () => remember.forget(ids)); };
$('secretRemForgetAll').onclick = () => { $('secretRemConfirm').hidden = false; };
$('secretRemConfirmNo').onclick = () => { $('secretRemConfirm').hidden = true; };
$('secretRemConfirmYes').onclick = () => { $('secretRemConfirm').hidden = true; if(owner) save(owner, () => remember.forget('all')); };
$('secretRemClose').onclick = closeManage;
/** 서버가 목록을 바꿨다 — 열린 칸이 있으면 다시 읽는다 */
function reload(){ if(views.some((v) => v.open)) load(); }
attachDragScroll($('secretRemRows'));
/* Esc 는 이 창만(확인 줄이 떠 있으면 그것부터) 닫는다 — window 캡처라 ESC 스택(win-stack.js)보다 먼저 받아 아래 방 창 · 설정 창이 같이 닫히지 않는다(room-pw-ui.js 와 같다) */
window.addEventListener('keydown', (e) => {
  if(e.key !== 'Escape' || !owner) return;
  e.preventDefault(); e.stopPropagation();
  if(!$('secretRemConfirm').hidden) $('secretRemConfirm').hidden = true; else closeManage();
}, true);

return { reload };
}

window.TwSecretRememberUi = { mmdd, strangersOf, createSecretRememberUi };

})();
