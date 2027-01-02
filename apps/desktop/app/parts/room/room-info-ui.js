/* room-info-ui.js — 🏷️ 방 안 정보 칸의 방 제목 줄 · [⚙ 방 설정](현재 방장만 — 제목 · 공개 · 🙋 방장만 초대 · 🔒 비밀번호 바꾸기 · 자동 저장).
   같은 칸이 두 곳에 있다 — 방 창(#inviteActive · 칸 id 머리 ri) · F1 설정 › 방 연결 탭(#fsInviteActive · 칸 id 머리 fsRi).
   두 곳은 같은 meta 를 그리고, 한쪽에서 저장하면 meta 가 돌아와 다른 쪽도 다시 그린다(paint).
   제목은 meta.title — 비었거나 금칙어에 걸리면 «방장 닉네임 님의 방» 기본값으로 그린다(규칙은 room-settings.js displayTitle 한 곳).
   방장이 바뀌면(승계) 새 방장에게 버튼이 보이고 옛 방장의 열린 칸은 닫힌다 — 들어감 · 나감 · meta 가 바뀔 때 room-entry 가 paint() 를 부른다.
   저장은 [저장] 단추 없이 바로 — 제목은 Enter · 칸을 벗어날 때(Esc 는 되돌림) · 공개 · 방장만 초대는 누르면 · 비밀번호는 넷째 숫자를 치면 · 해제는 확인창에서.
   🙋 방장만 초대: 투게더룸 · 시크릿룸에만 줄이 보인다(규칙 · 글 · 서버 스위치는 invite-perm.js ruleOn · 서버가 받기 전엔 줄째 없다).
     저장되면 «✓ 저장됐어요»(CSS 로 잠깐 보였다 사라짐) · 실패하면 칸을 서버 값으로 되돌린다(까닭 있는 거절은 칸 아래 글 · 그 밖은 E-ROOM-04).
   비밀번호와 공개는 하나만 — 비밀번호를 걸면 공개를 끄고(한 번에 보낸다), 걸린 방의 공개를 켜면 확인창을 거쳐 비밀번호를 해제하고 공개한다.
   🔒 비밀번호(#962): 서버는 비밀번호를 내려보내지 않는다 — meta.locked 만 보고 «걸려 있음 / 없음» 을 그린다. 시크릿룸은 줄째 없다.
     거는 판정(지금 방장 · 라이선스)은 서버가 한다(forbidden) — 화면은 라이선스가 없다고 확인된 사람에게 단추를 흐리게 · 모르면 누를 때 «확인 중».
   🔑 내 시크릿룸이면 «들어온 사람이 코드를 기억» 줄이 더 있다 — secret-remember-ui.js 가 그린다. 여기는 칸을 열고 닫을 때 onPanel 알림만 낸다
     (app.js 가 건다 — 이 모듈이 그 모듈을 몰라야 순환이 안 생긴다).
   맨 아래 안내(방이 닫히는 때 · 자동 퇴장)는 room-settings.js roomNotes — 시크릿룸에는 없다.
   classic script(window.TwRoomInfoUi) — app.js 가 방 입장 모듈보다 먼저 createRoomInfoUi(deps) · 부르는 곳은 roomInfoUi.paint().
   검사: checks/sim-room-info-ui.js */
(function(){

const VIEWS = Object.freeze(['ri', 'fsRi']);   // 칸 id 머리 — 방 창 · F1 방 연결 탭

/**
 * @param {{
 *   roomSettings: typeof window.TwRoomSettings,
 *   bannedWords: typeof window.TwBannedWords,
 *   roomPw: typeof window.TwRoomPw,
 *   pwPins: typeof window.TwPwPins,
 *   rcStore: () => { bannedWords(): string[] },
 *   isHost: () => boolean,
 *   isSecretRoom: () => boolean,
 *   invitePerm: typeof window.TwInvitePerm,
 *   serverFeatures: typeof window.TwServerFeatures,
 *   channel: () => unknown,
 *   isLicensed: () => boolean,
 *   premiumKnown: () => boolean,
 *   premiumBlocked: () => unknown,
 *   onPremiumChanged: (fn: () => void) => void,
 *   roomCode: () => string|null,
 *   meta: () => { host?: string, title?: string, hostName?: string, open?: boolean, locked?: boolean }|null,
 *   saveInfo: (room: string, info: { title?: string, open?: boolean, inviteAll?: boolean, pw?: string|null }) => Promise<{ ok: boolean, code?: string }>,
 *   notifyError: (code: string, err?: unknown) => void,
 * }} deps
 */
function createRoomInfoUi(deps){
const roomSettings = deps.roomSettings;
const bannedWords = deps.bannedWords;
const roomPw = deps.roomPw;
const pwPins = deps.pwPins;
const rcStore = deps.rcStore;
const isHost = deps.isHost;               // 방장 · 시크릿룸 판정은 채팅 잠금과 같은 한 곳(room-state.js TwRoomState)
const isSecretRoom = deps.isSecretRoom;
const invitePerm = deps.invitePerm;       // 🙋 방장만 초대 규칙 · 글(invite-perm.js)
const serverFeatures = deps.serverFeatures;   // 서버 기능 표 — 서버가 받기 전엔 줄째 없다(invite-perm.js ruleOn)
const channel = deps.channel;             // window._activeChannel — 2 투게더룸(시크릿룸 포함)
const inviteRuleOn = () => invitePerm.ruleOn(serverFeatures, channel());
const isLicensed = deps.isLicensed;       // 라이선스(프리미엄 · 관리자) — 방 입장 모듈 _myRoomLicensed 와 같은 판정
const premiumKnown = deps.premiumKnown;   // 서버가 프리미엄을 확인해 줬나(아니면 «아님» 이 아니라 «모름»)
const premiumBlocked = deps.premiumBlocked;   // 모를 때 누르면 «라이선스 확인 중» 안내(account-state.js)
const onPremiumChanged = deps.onPremiumChanged;   // «프리미엄이 바뀌었다» 알림(account-state.js) — 열린 칸의 흐림을 다시 그린다
const roomCode = deps.roomCode;
const meta = deps.meta;
const saveInfo = deps.saveInfo;
const notifyError = deps.notifyError;

/* 칸이 열림 · 닫힘 알림 — (칸 머리, 열렸나) */
const panelFns = [];
function onPanel(fn){ panelFns.push(fn); }

const $ = (id) => document.getElementById(id);
/* 방 서버가 거절한 까닭 → 칸 아래 글(사용자가 고칠 입력 · 바뀐 방장이라 오류 번호가 아니다). 그 밖의 실패는 E-ROOM-04. */
const SERVER_REFUSED_TEXT = Object.freeze({
  title: roomSettings.TITLE_ERROR_TEXT.banned,
  forbidden: '지금 방장만 바꿀 수 있어요',
});
const PW_TEXT = Object.freeze({
  on: '걸려 있음',
  off: '없음',
  set: '걸기',
  change: '변경',
  hint: '변경하면 지금 방에 있는 사람만 다시 묻지 않아요',
  enter: '숫자 4자리를 넣으면 바로 저장돼요',
  enterOpen: '숫자 4자리를 넣으면 바로 저장돼요 · 방 목록 공개는 꺼져요',
  openLocked: '비밀번호가 걸린 방은 공개할 수 없어요',
  noLicense: '👑 프리미엄 라이선스가 있어야 걸거나 변경할 수 있어요',
  forbidden: '지금 방장이고 👑 프리미엄 라이선스가 있어야 바꿀 수 있어요',
});

function banned(){ return bannedWords.cleanBannedList(rcStore().bannedWords()); }

/* 칸 하나(방 창 · F1 탭) — id 머리 p 로 칸을 찾는다. 두 칸은 html 에 늘 있다(없으면 el() 이 던져 smoke · sim 에서 드러난다). */
function makeView(p){
  const v = { p, el: (k) => $(p + k), pins: null };
  v.el('InviteLbl').textContent = invitePerm.TEXT.hostOnly;
  v.pins = pwPins.attach(Array.from(document.querySelectorAll('#' + p + 'PwPins .room-pw-pin')), {
    onChange: (val) => { if(roomPw.isPw(val)) savePw(v, val); },
  });
  return v;
}
const views = VIEWS.map(makeView);

let saving = Promise.resolve();   // 저장은 한 줄로 — 빨리 두 번 바꾸면 차례대로(앞 답을 받고 다음을 보낸다)

function showError(v, text){ v.el('TitleErr').textContent = text || ''; }
function showPwError(v, text){ v.el('PwErr').textContent = text || ''; }
function flashSaved(v){
  const s = v.el('Saved');
  s.classList.remove('show');
  void s.offsetWidth;   // 같은 클래스를 다시 붙여도 CSS 애니메이션이 처음부터 돌게
  s.classList.add('show');
}
function isLocked(m){ return !!(m && m.locked === true); }
function paintCount(v){
  const m = meta();
  v.el('TitleCount').textContent = v.el('TitleIn').value.trim().length + '/' + roomSettings.TITLE_MAX;
  v.el('OpenHint').textContent = v.el('OpenConfirm').hidden ? roomSettings.openHint(v.el('Open').checked, isLocked(m)) : roomSettings.OPEN_HINT.choose;
}
/* 라이선스가 없다고 확인됨 — 단추를 흐리게(모르면 잠그지 않는다 · 누를 때 «확인 중») */
function noLicense(){ return !isLicensed() && premiumKnown(); }
function paintPw(v, m){
  const locked = isLocked(m);
  v.el('PwRow').hidden = isSecretRoom();
  v.el('PwState').textContent = locked ? PW_TEXT.on : PW_TEXT.off;
  v.el('PwState').classList.toggle('on', locked);
  v.el('PwSet').textContent = locked ? PW_TEXT.change : PW_TEXT.set;
  v.el('PwOff').hidden = !locked;
  const dim = noLicense();
  v.el('PwSet').disabled = dim;
  v.el('PwOff').disabled = dim;
  v.el('PwLic').hidden = !dim;
  v.el('PwLic').textContent = dim ? PW_TEXT.noLicense : '';
  if(dim || !locked) v.el('PwConfirm').hidden = true;
  if(dim){ closePwEntry(v); closeOpenConfirm(v); }
}
/* «공개로 바꿀까요?» 를 거둔다 — 바꾸지 않았으니 공개 칸은 서버 값으로 */
function closeOpenConfirm(v){
  if(v.el('OpenConfirm').hidden) return;
  v.el('OpenConfirm').hidden = true;
  const m = meta();
  v.el('Open').checked = !!(m && m.open === true);
  paintCount(v);
}
/* 칸을 서버 값으로 다시 채운다 — 열 때 · 저장 실패 · 다른 곳에서 바뀜. 지금 치고 있는 제목 칸(초점)은 건드리지 않는다. */
function fillForm(v, m){
  if(document.activeElement !== v.el('TitleIn')) v.el('TitleIn').value = (typeof m.title === 'string') ? m.title : '';
  if(!isLocked(m) || m.open === true) v.el('OpenConfirm').hidden = true;   // 묻는 사이 다른 칸에서 풀었거나 공개했다
  v.el('Open').checked = m.open === true || !v.el('OpenConfirm').hidden;   // 묻는 동안은 켜 둔 채
  v.el('OpenRow').hidden = isSecretRoom();
  v.el('InviteRow').hidden = !inviteRuleOn();
  v.el('InviteHost').checked = invitePerm.hostOnly(m);
  paintCount(v);
  paintPw(v, m);
  paintNotes(v);
}
function paintNotes(v){
  const n = roomSettings.roomNotes(channel(), isSecretRoom());
  v.el('NoteDisband').textContent = n.disband;
  v.el('NoteAway').textContent = n.away;
  v.el('Notes').hidden = !n.disband && !n.away;
}
function closePwEntry(v){
  v.el('PwEntry').hidden = true;
  v.el('PwHint').textContent = PW_TEXT.hint;
  v.pins.clear();
}
function close(v){
  v.el('Panel').hidden = true;
  panelFns.forEach((f) => f(v.p, false));
  showError(v, '');
  showPwError(v, '');
  closePwEntry(v);
  v.el('PwConfirm').hidden = true;
  v.el('OpenConfirm').hidden = true;
}

/** 방 안 정보 칸 다시 그리기 — 들어감 · 나감 · meta 가 바뀔 때. 방 밖 · meta 를 아직 못 받았으면 줄째 숨긴다. */
function paint(){
  const code = roomCode(), m = meta();
  const show = !!code && !!m;
  const host = show && isHost();
  const dt = show ? roomSettings.displayTitle(m.title, m.hostName, banned(), bannedWords) : null;
  for(const v of views){
    v.el('Box').hidden = !show;
    if(!show){ close(v); continue; }
    const t = v.el('Title');
    t.textContent = dt.text;
    t.title = dt.text;
    t.classList.toggle('dim', dt.isDefault);
    v.el('Edit').hidden = !host;
    if(!host){ close(v); continue; }   // 그새 방장이 넘어갔으면 열린 칸을 닫는다
    if(!v.el('Panel').hidden) fillForm(v, m);   // 다른 곳(다른 칸 · 서버)에서 바뀐 값
  }
}

function open(v){
  const code = roomCode(), m = meta();
  if(!code || !m || !isHost()) return;
  showError(v, '');
  showPwError(v, '');
  closePwEntry(v);
  v.el('OpenConfirm').hidden = true;
  v.el('Panel').hidden = false;
  v.el('TitleIn').value = (typeof m.title === 'string') ? m.title : '';
  fillForm(v, m);
  panelFns.forEach((f) => f(v.p, true));
  v.el('TitleIn').focus();
}

/* 보내기 한 번 — 결과 { ok } | { ok:false, why(칸 아래 글) } | { ok:false }(E-ROOM-04 를 이미 띄움). 방장이 아니게 됐으면 칸을 닫는다. */
function send(info){
  const run = async () => {
    const code = roomCode();
    if(!code || !meta() || !isHost()){ paint(); return { ok: false, gone: true }; }
    let res = null;
    try{ res = await saveInfo(code, info); }catch(e){ res = null; }
    if(res && res.ok) return { ok: true };
    const why = res && SERVER_REFUSED_TEXT[res.code];
    if(why) return { ok: false, code: res.code, why };
    notifyError('E-ROOM-04');
    return { ok: false };
  };
  const p = saving.then(run, run);
  saving = p.catch(() => {});
  return p;
}
function afterSave(v, r, onRefusedText){
  const m = meta();
  if(r.ok){ flashSaved(v); return; }
  if(m) fillForm(v, m);   // 실패 — 서버 값으로 되돌린다
  if(r.why) onRefusedText(r);
}

async function saveTitle(v){
  const m = meta();
  if(!m) return;
  const raw = v.el('TitleIn').value;
  const r = roomSettings.checkTitle(raw, banned(), bannedWords);
  if(!r.ok){ showError(v, roomSettings.TITLE_ERROR_TEXT[r.reason]); return; }   // 저장하지 않고 칸에 글을 남겨 고치게
  showError(v, '');
  if(r.title === ((typeof m.title === 'string') ? m.title.trim() : '')) return;   // 바뀐 게 없다
  const res = await send({ title: r.title });
  afterSave(v, res, (x) => { showError(v, x.why); if(x.code === 'title'){ v.el('TitleIn').value = raw; paintCount(v); } });   // 금칙어 거절은 친 글을 두고 고치게
}
async function saveOpen(v){
  if(!v.el('Open').checked && !v.el('OpenConfirm').hidden){ closeOpenConfirm(v); return; }   // 묻는 중에 다시 끔 — 바뀐 게 없다
  paintCount(v);
  if(isSecretRoom()) return;
  if(v.el('Open').checked){
    await saving;   // 비밀번호를 거는 저장이 가고 있으면 그 답(locked)을 보고 정한다
    if(!v.el('Open').checked) return;
    if(isLocked(meta())){ askOpen(v); return; }
  }
  const res = await send({ open: v.el('Open').checked });
  afterSave(v, res, (x) => showError(v, x.why));
}
/* 비밀번호가 걸린 방의 공개를 켬 — 비밀번호가 풀리니 먼저 묻는다(풀 수 없는 사람이면 공개를 되돌린다) */
function askOpen(v){
  const back = () => { fillForm(v, meta()); };
  showPwError(v, '');
  if(noLicense()){ back(); showPwError(v, PW_TEXT.openLocked); return; }
  if(!licensedOrAsk()){ back(); return; }
  closePwEntry(v);
  v.el('PwConfirm').hidden = true;
  v.el('OpenConfirm').hidden = false;
  paintCount(v);
}
async function openAndClearPw(v){
  v.el('OpenConfirm').hidden = true;
  showPwError(v, '');
  const res = await send({ open: true, pw: null });
  afterSave(v, res, (x) => showPwError(v, x.code === 'forbidden' ? PW_TEXT.forbidden : x.why));
}
async function saveInvite(v){
  if(!inviteRuleOn()) return;
  const res = await send({ inviteAll: !v.el('InviteHost').checked });
  afterSave(v, res, (x) => showError(v, x.why));
}
async function savePw(v, val){
  showPwError(v, '');
  v.pins.setDisabled(true);
  const res = await send({ pw: val, open: false });
  v.pins.setDisabled(false);
  closePwEntry(v);
  afterSave(v, res, (x) => showPwError(v, x.code === 'forbidden' ? PW_TEXT.forbidden : x.why));
}
async function clearPw(v){
  v.el('PwConfirm').hidden = true;
  showPwError(v, '');
  const res = await send({ pw: null });
  afterSave(v, res, (x) => showPwError(v, x.code === 'forbidden' ? PW_TEXT.forbidden : x.why));
}
/* [걸기] · [변경] · [해제] 앞 — 라이선스가 확인되지 않았으면 «확인 중» 만(«아님» 이면 단추가 이미 흐려 눌리지 않는다) */
function licensedOrAsk(){
  if(isLicensed()) return true;
  premiumBlocked();
  return false;
}
/* 칸을 연 뒤 라이선스가 확인되거나 바뀌면 열린 칸의 비밀번호 줄을 다시 그린다 */
onPremiumChanged(() => {
  const m = meta();
  if(!m) return;
  for(const v of views) if(!v.el('Panel').hidden) paintPw(v, m);
});

for(const v of views){
  v.el('Edit').onclick = () => { if(v.el('Panel').hidden) open(v); else close(v); };
  v.el('Open').onchange = () => { saveOpen(v); };
  v.el('InviteHost').onchange = () => { saveInvite(v); };
  v.el('TitleIn').oninput = () => { showError(v, ''); paintCount(v); };
  v.el('TitleIn').onkeydown = (e) => {
    if(e.key === 'Enter'){ e.preventDefault(); v.el('TitleIn').blur(); }   // 저장은 blur 한 곳에서(두 번 보내지 않게)
    else if(e.key === 'Escape'){   // 되돌림 — 창은 닫지 않는다
      e.preventDefault(); e.stopPropagation();
      const m = meta();
      v.el('TitleIn').value = (m && typeof m.title === 'string') ? m.title : '';
      showError(v, ''); paintCount(v);
    }
  };
  v.el('TitleIn').onblur = () => { saveTitle(v); };
  v.el('PwSet').onclick = () => {
    if(!licensedOrAsk()) return;
    closeOpenConfirm(v);
    v.el('PwConfirm').hidden = true;
    showPwError(v, '');
    if(!v.el('PwEntry').hidden){ closePwEntry(v); return; }   // 다시 누르면 접는다
    v.el('PwEntry').hidden = false;
    v.el('PwHint').textContent = v.el('Open').checked ? PW_TEXT.enterOpen : PW_TEXT.enter;
    v.pins.clear();
    v.pins.focus();
  };
  v.el('PwOff').onclick = () => {
    if(!licensedOrAsk()) return;
    closeOpenConfirm(v);
    closePwEntry(v);
    showPwError(v, '');
    v.el('PwConfirm').hidden = false;
  };
  v.el('PwConfirmNo').onclick = () => { v.el('PwConfirm').hidden = true; };
  v.el('PwConfirmYes').onclick = () => { clearPw(v); };
  v.el('OpenConfirmNo').onclick = () => { closeOpenConfirm(v); };
  v.el('OpenConfirmYes').onclick = () => { openAndClearPw(v); };
}

/** «✓ 저장됐어요» — 칸 머리로(🔑 코드 기억 줄도 같은 표시를 쓴다) */
function flashSavedOf(p){ const v = views.find((x) => x.p === p); if(v) flashSaved(v); }

return { paint, flashSavedOf, onPanel };
}

window.TwRoomInfoUi = { createRoomInfoUi };

})();
