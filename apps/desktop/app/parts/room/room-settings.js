/* room-settings.js — 🏷️ 방 설정 규칙(제목 · 보일 제목 · 최대 인원 · 방장 닉네임) 한 곳 — 순수 함수 · DOM · firebase 없음.
   방 만들기 창(room-create-ui.js) · 방 안 [방 설정](room-info-ui.js) · 로비 카드(room-lobby-model.js) · 입장 정원 검사(room-entry.js) · 들어간 뒤 자기 퇴장(firebase-init.js)이 같은 판정을 부른다.
   범위는 규칙(rooms/$room/_meta)과 같아야 한다 — sim-room-settings 가 견준다.
   classic script(window.TwRoomSettings) — html 에서 app.js · firebase-init.js 보다 먼저. 금칙어 판정은 shared/banned-words.js(TwBannedWords). */
(function(){

const TITLE_MAX = 20;
const HOST_NAME_MAX = 20;
const ROOM_MAX_MIN = 2;
const ROOM_MAX_MAX = 50;
const AUTO_EXIT_AFTER_AWAY_MS = 6 * 60 * 60 * 1000;   // 자동 자리비움 진입 후 이만큼 지나면 퇴장 — 내보내기(room-sync.js)와 [방 설정] 안내가 같은 값을 본다
/** «방 목록에 공개» 칸 아래 안내 — 방 만들기 창 · 방 안 [방 설정] 이 같은 글(고르기는 openHint) · Pw 는 비밀번호를 건 방 */
const OPEN_HINT = Object.freeze({
  on: '누구나 방 목록에서 보고 들어올 수 있어요',
  off: '방 목록에 안 보여요 · 방 코드를 아는 사람만 들어와요',
  onPw: '방 목록에 🔒 로 보여요 · 비밀번호를 아는 사람만 들어와요',   // 이미 둘 다 켜진 방(하나만 고르게 하기 전에 만든 방)에서만
  offPw: '방 목록에 안 보여요 · 비밀번호와 공개는 같이 켤 수 없어요',
  choose: '비밀번호와 공개는 같이 켤 수 없어요',   // 걸린 방을 공개로 바꿀지 묻는 동안
});
/** @param {boolean} open 목록에 공개  @param {boolean} hasPw 비밀번호가 걸렸나(만들기 창은 체크 · 방 안은 meta.locked) */
function openHint(open, hasPw){ return hasPw ? (open ? OPEN_HINT.onPw : OPEN_HINT.offPw) : (open ? OPEN_HINT.on : OPEN_HINT.off); }

/** [방 설정] 아래 «방이 닫히거나 나가지는 때» 안내 — { disband, away } · 해당 없는 줄은 ''. 채널을 모르면 둘 다 ''.
 *  투게더룸: 방장이 나갈 때 이어받을 라이선스 보유자가 없으면 서버가 해산한다 · 워킹룸은 누구나 이어받는다. 시크릿룸은 해산도 자동 퇴장도 없다.
 *  @param {unknown} channel window._activeChannel(1 워킹룸 · 2 투게더룸)  @param {boolean} secret 시크릿룸 */
function roomNotes(channel, secret){
  if(secret || (channel !== 1 && channel !== 2)) return { disband: '', away: '' };
  return {
    disband: channel === 2 ? '방장이 나갈 때 라이선스가 있는 사람이 방에 없으면 방이 닫혀요' : '',
    away: '자동 자리비움 상태로 ' + (AUTO_EXIT_AFTER_AWAY_MS / 3600000) + '시간이 지나면 방에서 자동으로 나가요',
  };
}

/** 방 제목 확인 — { ok:true, title } · { ok:false, reason:'long'|'banned' }. 빈 제목은 통과(title:'') — 목록이 «○○ 님의 방» 으로 그린다.
 *  @param {unknown} raw 입력칸 값  @param {string[]} banned TwBannedWords.cleanBannedList 를 거친 목록
 *  @param {{ hasBannedWord(text:string, list:string[]):boolean }} bw TwBannedWords */
function checkTitle(raw, banned, bw){
  const title = (typeof raw === 'string') ? raw.trim() : '';
  if(!title) return { ok: true, title: '' };
  if(title.length > TITLE_MAX) return { ok: false, reason: 'long' };
  if(bw.hasBannedWord(title, banned)) return { ok: false, reason: 'banned' };
  return { ok: true, title };
}
const TITLE_ERROR_TEXT = Object.freeze({
  long: '방 제목은 ' + TITLE_MAX + '자까지예요',
  banned: '방 제목에 쓸 수 없는 말이 있어요',
});

/** 화면에 보일 방 제목 — { text, isDefault }. 제목이 있고 금칙어에 안 걸리면 그 제목 · 아니면 «닉네임 님의 방» · 닉네임도 없으면 «이름 없는 방».
 *  banned · bw 를 주면 금칙어를 거른다(로비 목록은 realtime 서버가 이미 걸렀다 — 방 안은 _meta 를 그대로 받으니 여기서 거른다).
 *  @param {unknown} t 제목  @param {unknown} hn 방장 닉네임  @param {string[]} [banned]  @param {{ hasBannedWord(text:string, list:string[]):boolean }} [bw] */
function displayTitle(t, hn, banned, bw){
  const title = (typeof t === 'string') ? t.trim() : '';
  if(title && !(bw && banned && bw.hasBannedWord(title, banned))) return { text: title, isDefault: false };
  const name = (typeof hn === 'string') ? hn.trim() : '';
  return { text: name ? name + ' 님의 방' : '이름 없는 방', isDefault: true };
}

/** 방 만들기 창의 최대 인원 — 2 ~ 정원(cap) 안의 정수로. 숫자가 아니면 정원.
 *  정원을 모르면(cap == null — 원격 설정을 못 받음) 짐작하지 않는다: 2 ~ 50 안의 정수면 그대로(정원 판정은 서버) · 아니면 null(칸을 싣지 않아 서버 기본값). */
function clampMax(v, cap){
  if(cap == null){ const k = Math.floor(Number(v)); return (Number.isFinite(k) && k >= ROOM_MAX_MIN && k <= ROOM_MAX_MAX) ? k : null; }
  const hi = Math.max(ROOM_MAX_MIN, Math.min(ROOM_MAX_MAX, Math.floor(Number(cap)) || ROOM_MAX_MIN));
  const n = Math.floor(Number(v));
  if(!Number.isFinite(n)) return hi;
  return Math.max(ROOM_MAX_MIN, Math.min(hi, n));
}

/** 이 방에 들어갈 수 있는 사람 수 — 방 최대 인원(_meta.max)과 정원(원격 설정) 중 작은 쪽. max 가 없거나 범위 밖이면 정원.
 *  정원을 모르면(cap == null) 방 최대 인원 그대로 · 그것도 없으면 null(«모름» — 0 · 10 으로 짐작하지 않는다). */
function roomCap(meta, cap){
  const m = meta && meta.max;
  const mOk = Number.isInteger(m) && m >= ROOM_MAX_MIN && m <= ROOM_MAX_MAX;
  if(cap == null) return mOk ? m : null;
  if(mOk) return Math.min(m, cap);
  return cap;
}

/** _meta.hostName 에 적을 닉네임 — 앞뒤 공백을 걷고 20자까지. 비면 null(칸을 쓰지 않는다). */
function hostNameOf(name){
  const s = (typeof name === 'string') ? name.trim().slice(0, HOST_NAME_MAX) : '';
  return s || null;
}

/** 방 서버 join 의 create — { channel, open, title?, max?, music?, pw? }. 방 만들기 창이 고른 값(extra = room-entry _pendingExtra)에서
 *  빈 제목 · 범위 밖 최대 인원 · 꺼진 같이 듣기 · 없는 비밀번호는 칸째 뺀다(서버는 모르는 칸 · 틀린 모양을 통째로 거절한다). hostName 은 서버가 정한다 — 싣지 않는다.
 *  🔒 pw 는 방을 만들 때 바로 잠그려고 싣는다(들어간 뒤 따로 걸면 그 사이 안 잠긴 방으로 로비 · 랜덤에 보인다). 4자리 확인은 넣는 쪽(room-entry roomPw.isPw) · 서버(badRequest).
 *  @param {string} channel  @param {boolean} open  @param {{ title?: string|null, max?: number, music?: boolean, pw?: string|null }|null} extra */
function serverCreateOf(channel, open, extra){
  const out = { channel, open: !!open };
  const e = extra || {};
  const title = (typeof e.title === 'string') ? e.title.trim() : '';
  if(title && title.length <= TITLE_MAX) out.title = title;
  if(Number.isInteger(e.max) && e.max >= ROOM_MAX_MIN && e.max <= ROOM_MAX_MAX) out.max = e.max;
  if(e.music === true) out.music = true;
  if(typeof e.pw === 'string' && e.pw) out.pw = e.pw;
  return out;
}

/** 방 서버 join 에 실을 create — 만들기면 고른 값(serverCreateOf) · 시크릿룸을 주인이 열면 { channel: togetherroom, music }
 *  (서버는 시크릿룸 create 에서 music 만 본다) · 그 밖은 null(create 없이 들어가기).
 *  @param {boolean} creating  @param {string} channel  @param {boolean} open  @param {object|null} extra
 *  @param {{ music: boolean }|undefined} secretOpen room-entry _secretOpenFields 결과 */
const SECRET_ROOM_CHANNEL = 'togetherroom';   // 시크릿룸 채널 — room-channel.js CHANNEL.TOGETHER 와 같은 값(그 파일은 ES 모듈이라 여기서 못 부른다)
function serverJoinCreate(creating, channel, open, extra, secretOpen){
  if(creating) return serverCreateOf(channel, open, extra);
  return secretOpen ? { channel: SECRET_ROOM_CHANNEL, music: !!secretOpen.music } : null;
}

window.TwRoomSettings = { TITLE_MAX, HOST_NAME_MAX, ROOM_MAX_MIN, ROOM_MAX_MAX, AUTO_EXIT_AFTER_AWAY_MS, TITLE_ERROR_TEXT, OPEN_HINT, openHint, roomNotes,
  checkTitle, displayTitle, clampMax, roomCap, hostNameOf, serverCreateOf, serverJoinCreate };

})();
