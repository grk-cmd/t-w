/* invite-perm.js — 🙋 방 초대 권한 규칙 한 곳(순수 함수 · DOM · 서버 통신 없음) · 검사 checks/sim-invite-perm.js
   [규칙] 투게더룸(시크릿룸 포함 · 채널 2)은 처음엔 방장만 친구를 초대한다. 방장이 [⚙ 방 설정]에서 «방장만» 을 끄면
     방 meta.inviteAll = true 가 되어 누구나 초대한다(칸이 없거나 false = 방장만). 워킹룸(채널 1)은 이 규칙 밖 — 늘 누구나.
   ★ 막는 판정은 realtime 방 서버가 한다(방장이 아닌 사람의 roomInvite 를 ROOM_INVITE_HOST_ONLY 로 거절 — 서버 운영 설정 room.inviteHostOnly 가
     켜진 뒤부터 · 그 전에는 0.14 앱의 초대가 막히지 않는다). 이 파일은 화면을 그릴 때만 쓴다.
   ★ 방 meta 를 아직 못 받았으면 «모름»(unknown) — 단추를 잠그지 않는다(서버가 판정 · 짐작으로 잠그지 않는다).
   ★ 스위치는 이 파일이 기능 표(shared/server-features.js inviteHostOnly)에 직접 묻는다(features 를 받음) — 부르는 쪽이 켬 / 끔을 따로 조합하지 않게.
   classic script(window.TwInvitePerm) — room-info-ui.js · room-invite-ui.js · app.js 보다 먼저 싣는다. */
(function(){
'use strict';

const TOGETHER_CHANNEL = 2;     // window._activeChannel — 2 투게더룸(시크릿룸 포함 · room-state.js)
const FIELD = 'inviteAll';      // 방 meta 칸 — true 면 누구나 · 없거나 false 면 방장만
const FEATURE = 'inviteHostOnly';   // 서버 기능 표(shared/server-features.js) 이름
const TEXT = Object.freeze({
  hostOnly: '방장만 친구를 초대할 수 있어요',     // [⚙ 방 설정] 체크 칸
  blocked: '이 방은 방장만 초대할 수 있어요',      // 방장 아닌 사람의 [🙋 친구 초대하기] 아래 한 줄 · 서버 거절 안내
});

/** 이 채널의 방이 «방장만 초대» 규칙을 쓰는가 */
function applies(channel){ return channel === TOGETHER_CHANNEL; }

/** 이 방에서 «방장만 초대» 규칙이 돌아가나 — 서버가 받음(기능 표) · 투게더룸
 *  @param {{ on(name: string): boolean }} features TwServerFeatures  @param {unknown} channel */
function ruleOn(features, channel){ return features.on(FEATURE) && applies(channel); }

/** 방 meta 가 «방장만» 인가 — 칸이 없으면 방장만(처음 값) */
function hostOnly(meta){ return !(meta && meta[FIELD] === true); }

/** 지금 나는 친구를 초대할 수 있나 — 'yes' | 'no' | 'unknown'(meta 를 아직 못 받음 · 잠그지 않는다)
 *  @param {{ features: { on(name: string): boolean }, channel: unknown, meta: object|null, isHost: boolean }} o */
function canInvite(o){
  if(!ruleOn(o.features, o.channel)) return 'yes';
  if(!o.meta) return 'unknown';
  if(o.isHost) return 'yes';
  return hostOnly(o.meta) ? 'no' : 'yes';
}

const api = Object.freeze({ FIELD, FEATURE, TEXT, applies, ruleOn, hostOnly, canInvite });
if(typeof window !== 'undefined') window.TwInvitePerm = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
