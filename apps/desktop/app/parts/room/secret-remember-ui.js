/* secret-remember-ui.js — 🔑 [⚙ 방 설정] 안 «들어온 사람이 코드를 기억» 줄(내 시크릿룸 안 · 방장만 · 자동 저장) — B-1129-5.
   방 설정 칸(room-info-ui.js)의 열림 · 닫힘 알림(onPanel)을 받아 줄을 읽고 그린다. 같은 칸이 방 창(ri) · F1 방 연결 탭(fsRi) 두 곳에 있다.
   내 시크릿룸인가는 로비 · 방 입장과 같은 한 곳(room-lobby-provider.js mySecretRoom)으로 가른다 — 코드가 지금 방과 같을 때만 줄이 보인다.
   값의 주인은 서버(secret-remember.js) — 못 읽으면 «불러오지 못했어요 · 다시 시도»(켬 / 끔을 짐작해 그리지 않는다) · 저장 실패는 E-ROOM-16 으로 알리고 서버 값으로 되돌린다.
   끄면 서버가 기억한 사람을 모두 지운다(다시 켜면 빈 목록부터) — 칸 아래 안내 글이 말한다.
   «친구» 표시 · [친구 아닌 사람 모두 체크] 는 친구 목록을 받았을 때만(모르면 표시 없음 · 단추 흐림).
   이름은 남이 정한 값이라 textContent 로만 넣는다.
   classic script(window.TwSecretRememberUi) — app.js 가 방 입장 모듈 뒤(최근 방 바로 앞)에서 createSecretRememberUi(deps) · 밖에서 부르는 이름 없음. 검사: checks/sim-secret-remember.js */
(function(){

const VIEWS = Object.freeze(['ri', 'fsRi']);   // 칸 id 머리 — room-info-ui.js VIEWS 와 같다
const TEXT = Object.freeze({
  loading: '불러오는 중…',
  failed: '불러오지 못했어요',
  count: (n) => '기억한 사람 (' + n + ')',
  empty: '아직 기억한 사람이 없어요',
  picked: (n) => n + '명 골랐어요',
  friend: '친구',
});

/** 날짜 → «MM-DD»(모르면 빈 글) */
function mmdd(ms){
  if(typeof ms !== 'number' || !isFinite(ms)) return '';
  const d = new Date(ms);
  return String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/** 친구 아닌 사람들의 id — 친구 목록을 모르면 null */
function strangersOf(members, friends){
  if(!friends) return null;
  return members.filter((m) => !Object.prototype.hasOwnProperty.call(friends, m.userId)).map((m) => m.userId);
}

/**
 * @param {{
 *   remember: { members(): Promise<{ remember: boolean, members: { userId: string, name: string, at: number|null }[] }>,
 *               setRemember(on: boolean): Promise<{ remember: boolean, members: object[] }>,
 *               forget(who: string[]|'all'): Promise<{ remember: boolean, members: object[] }> },
 *   mySecretRoom: () => Promise<{ code: string }|null>,   // 읽기 실패는 던진다(room-lobby-provider.js)
 *   roomCode: () => string|null,
 *   isSecretCode: (code: unknown) => boolean,             // 시크릿룸 코드인가(room-state.js — 한 곳)
 *   onPanel: (fn: (prefix: string, open: boolean) => void) => void,   // [⚙ 방 설정] 칸 열림 · 닫힘 알림(room-info-ui.js)
 *   friends: () => Record<string, unknown>|null,          // 못 받았으면 null(모름)
 *   flashSaved: (prefix: string) => void,                 // «✓ 저장됐어요»(room-info-ui.js)
 *   notifyError: (code: string, err?: unknown) => void,
 * }} deps
 */
function createSecretRememberUi(deps){
const remember = deps.remember;
const mySecretRoom = deps.mySecretRoom;
const roomCode = deps.roomCode;
const isSecretCode = deps.isSecretCode;
const onPanel = deps.onPanel;
const friends = deps.friends;
const flashSaved = deps.flashSaved;
const notifyError = deps.notifyError;

const $ = (id) => document.getElementById(id);

/* 상태는 두 칸이 같이 쓴다 — 서버 값 하나. 고른 사람은 칸마다. */
let st = { status: 'idle', data: null };   // status: idle · loading · ready · failed
let gen = 0;                               // 닫거나 다시 열면 앞 읽기의 답을 버린다
let saving = Promise.resolve();            // 저장은 한 줄로
const views = VIEWS.map((p) => ({ p, el: (k) => $(p + k), open: false, picked: new Set() }));
const viewOf = (p) => views.find((v) => v.p === p);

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
  const list = v.el('RemList');
  list.hidden = !(d && d.remember);
  if(list.hidden) return;
  for(const id of Array.from(v.picked)) if(!d.members.some((m) => m.userId === id)) v.picked.delete(id);
  const fr = friends();
  v.el('RemCount').textContent = TEXT.count(d.members.length);
  const strangers = strangersOf(d.members, fr);
  v.el('RemPickStrangers').disabled = !strangers || !strangers.length;
  const rows = v.el('RemRows');
  rows.textContent = '';
  if(!d.members.length){
    const e = document.createElement('div'); e.className = 'ri-rem-empty'; e.textContent = TEXT.empty;
    rows.appendChild(e);
  }
  for(const m of d.members){
    const lab = document.createElement('label'); lab.className = 'ri-rem-item';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = v.picked.has(m.userId);
    cb.onchange = () => { if(cb.checked) v.picked.add(m.userId); else v.picked.delete(m.userId); paintPicked(v); };
    const name = document.createElement('span'); name.className = 'ri-rem-name'; name.textContent = m.name;
    lab.appendChild(cb); lab.appendChild(name);
    if(fr && Object.prototype.hasOwnProperty.call(fr, m.userId)){
      const tag = document.createElement('span'); tag.className = 'ri-rem-friend'; tag.textContent = TEXT.friend;
      lab.appendChild(tag);
    }
    const at = document.createElement('span'); at.className = 'ri-rem-at'; at.textContent = mmdd(m.at);
    lab.appendChild(at);
    rows.appendChild(lab);
  }
  v.el('RemForgetAll').disabled = !d.members.length;
  paintPicked(v);
}
function paintPicked(v){
  v.el('RemPicked').textContent = TEXT.picked(v.picked.size);
  v.el('RemForgetSel').disabled = !v.picked.size;
}
function paintAll(){ for(const v of views) paintView(v); }

async function load(){
  const g = ++gen;
  if(!isSecretCode(roomCode())){ st = { status: 'idle', data: null }; paintAll(); return; }   // 시크릿룸이 아니면 줄째 없다(묻지도 않는다)
  st = { status: 'loading', data: null };
  paintAll();
  let next;
  try{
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
  v.picked.clear();
  load();
}
/** 방 설정 칸이 닫혔다 */
function close(p){
  const v = viewOf(p);
  if(!v) return;
  v.open = false;
  v.picked.clear();
  paintView(v);
  if(!views.some((x) => x.open)){ gen++; st = { status: 'idle', data: null }; }
}

/* 저장 한 번 — 답으로 상태를 바꾼다. 실패는 E-ROOM-16 · 서버 값(앞 상태)으로 다시 그린다. */
function save(v, run){
  const go = async () => {
    if(st.status !== 'ready') return;
    const g = gen;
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
  v.el('RemPickStrangers').onclick = () => {
    const ids = st.status === 'ready' ? strangersOf(st.data.members, friends()) : null;
    if(!ids) return;
    for(const id of ids) v.picked.add(id);
    paintView(v);
  };
  v.el('RemForgetSel').onclick = () => { const ids = Array.from(v.picked); if(ids.length) save(v, () => remember.forget(ids)); };
  v.el('RemForgetAll').onclick = () => { save(v, () => remember.forget('all')); };
}

}

window.TwSecretRememberUi = { mmdd, strangersOf, createSecretRememberUi };

})();
