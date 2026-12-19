/* room-pw.js — 🔒 잠긴 방 입장 규칙(순수 — DOM · 서버 없음)
   방 서버의 입장 거절(pwRequired · pwWrong)을 비밀번호 창 모양({ kind, text, canEnter })으로 바꾸고, 넣은 숫자를 확인한다.
   비밀번호 확인 · 틀린 횟수 · 막힘은 서버가 판정한다 — 여기서는 받은 값을 글로 바꾸기만 한다(모르는 칸은 숫자를 짐작하지 않는다).
   설계: #962 설계 시트 · 시안(방 비밀번호 화면 시안 1번). 검사: checks/sim-room-pw.js */
(function(){

const PW_LEN = 4;   // 비밀번호 숫자 4자리(서버 · 방 만들기 창과 같은 계약)
const PW_RE = /^[0-9]{4}$/;
const PW_CODES = Object.freeze(['pwRequired', 'pwWrong']);
/* 막힘 두 경우 — user: 내가 정해진 횟수를 틀림 · room: 여러 사람이 합쳐 틀려 방 전체가 막힘(방장 초대로는 들어온다) */
const LOCKS = Object.freeze(['user', 'room']);
const TEXT = Object.freeze({
  ask: '방장이 정한 숫자 4자리를 넣어 주세요',
  wrong: '비밀번호가 틀렸어요',
  lockUser: '너무 여러 번 틀렸어요.',
  lockRoom: '지금 이 방은 비밀번호 입장을 잠시 막았어요.',
  lockUnknown: '지금은 비밀번호로 들어갈 수 없어요.',   // 서버가 막힘 종류를 안 실었다(옛 서버) — 어느 쪽인지 짐작하지 않는다
  retryAt: (hhmm) => hhmm + ' 뒤에 다시 해 주세요',
  retryLater: '잠시 뒤에 다시 해 주세요',
  checking: '확인하는 중…',   // 보낸 뒤 서버 답까지 — 이 동안은 취소 · 닫기를 막는다
});

function isPwCode(code){ return PW_CODES.indexOf(code) >= 0; }
function isPw(s){ return typeof s === 'string' && PW_RE.test(s); }
/* 칸에 친 글 → 숫자만 · 앞에서 4자리까지 */
function digitsOnly(s){ return String(s == null ? '' : s).replace(/[^0-9]/g, '').slice(0, PW_LEN); }
function pad2(n){ return (n < 10 ? '0' : '') + n; }
/* 서버가 준 막힘 끝 시각(ms) → 이 PC 시간대의 «HH:MM» */
function clockText(ms){ const d = new Date(ms); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }

/* 입장 결과 → 창 모양. 비밀번호 거절이 아니면 null.
   r: { code, left?, until?, lock? } — left 남은 횟수 · until 막힘 끝(ms) · lock 'user' | 'room' */
function viewOf(r){
  if(!r || !isPwCode(r.code)) return null;
  if(r.code === 'pwRequired') return { kind: 'ask', text: TEXT.ask, canEnter: true };
  const left = (Number.isInteger(r.left) && r.left >= 0) ? r.left : null;
  const lock = LOCKS.indexOf(r.lock) >= 0 ? r.lock : null;
  if(left === 0 || lock){
    const head = lock === 'user' ? TEXT.lockUser : lock === 'room' ? TEXT.lockRoom : TEXT.lockUnknown;
    const tail = Number.isFinite(r.until) ? TEXT.retryAt(clockText(r.until)) : TEXT.retryLater;
    return { kind: 'locked', lock, text: head + ' ' + tail, canEnter: false };
  }
  return { kind: 'wrong', text: left == null ? TEXT.wrong : (TEXT.wrong + ' (남은 ' + left + '번)'), canEnter: true };
}

window.TwRoomPw = Object.freeze({ PW_LEN, TEXT, isPwCode, isPw, digitsOnly, clockText, viewOf });
})();
