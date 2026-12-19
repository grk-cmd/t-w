/* sim-invite-perm.js — 🙋 방 초대 권한 규칙(room/invite-perm.js) 검사 — 모듈을 그대로 불러 돌린다.
   실행:  node checks/run.js sim-invite-perm
   ・1절: 규칙 — 투게더룸(채널 2)만 · 처음 값은 방장만 · inviteAll:true 면 누구나 · 방장은 늘 · meta 모름은 'unknown' · 기능 표가 꺼지면 늘 'yes'
   ・2절: 모양 — 글 두 줄 · 바꿀 수 없음 · 칸 이름
   ・3절: mutation test */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
let SRC;
try{ SRC = fs.readFileSync('invite-perm.js', 'utf8'); }catch(_){ say('  ? 원본 못 찾음 — invite-perm.js'); process.exit(2); }
const load = (src) => { const w = {}; new Function('window', 'module', src)(w, undefined); return w.TwInvitePerm; };

function judge(P){
  const r = {};
  const c = (o) => P.canInvite(Object.assign({ enabled: true, channel: 2, meta: { host: 'h' }, isHost: false }, o));
  r.guestDefault = c({}) === 'no';
  r.guestFalse = c({ meta: { host: 'h', inviteAll: false } }) === 'no';
  r.guestAll = c({ meta: { host: 'h', inviteAll: true } }) === 'yes';
  r.guestTruthy = c({ meta: { host: 'h', inviteAll: 'true' } }) === 'no';
  r.host = c({ isHost: true }) === 'yes';
  r.unknown = c({ meta: null }) === 'unknown' && c({ meta: null, isHost: true }) === 'unknown';
  r.working = c({ channel: 1 }) === 'yes' && c({ channel: 1, meta: null }) === 'yes';
  r.otherCh = c({ channel: 3 }) === 'yes' && c({ channel: undefined }) === 'yes' && c({ channel: '2' }) === 'yes';
  r.off = c({ enabled: false }) === 'yes' && c({ enabled: false, meta: null }) === 'yes';
  r.hostOnly = P.hostOnly(null) && P.hostOnly({}) && P.hostOnly({ inviteAll: false }) && !P.hostOnly({ inviteAll: true });
  r.applies = P.applies(2) && !P.applies(1) && !P.applies(null);
  return r;
}
const ok = (r) => Object.values(r).every(Boolean);

say('── 1. 규칙');
const P = load(SRC);
const R = judge(P);
chk(R.guestDefault, '★ 투게더룸 · 방장 아님 · meta 에 칸 없음 → 초대 못 함(처음 값은 방장만)');
chk(R.guestFalse, '  inviteAll:false 도 방장만');
chk(R.guestAll, '★ inviteAll:true → 누구나');
chk(R.guestTruthy, '  참(true)만 누구나 — 글자 «true» 같은 값은 방장만');
chk(R.host, '★ 방장은 늘 초대할 수 있다');
chk(R.unknown, '★ meta 를 아직 못 받음 → unknown(잠그지 않게 — 방장인지도 모른다)');
chk(R.working, '★ 워킹룸(채널 1)은 규칙 밖 — 늘 누구나');
chk(R.otherCh, '  채널 2 가 아니면(숫자 2 만) 규칙 밖');
chk(R.off, '★ 서버가 아직 안 받음(기능 표 꺼짐) → 지금처럼 누구나');
chk(R.hostOnly, '  hostOnly — 칸 없음 · false · null 은 방장만');
chk(R.applies, '  applies — 채널 2 만');

say('── 2. 모양');
chk(P.FIELD === 'inviteAll' && Object.isFrozen(P) && Object.isFrozen(P.TEXT), '칸 이름 inviteAll · 바꿀 수 없다');
chk(P.TEXT.hostOnly === '방장만 친구를 초대할 수 있어요' && P.TEXT.blocked === '이 방은 방장만 초대할 수 있어요', '  글 두 줄(방 설정 칸 · 막힌 버튼 아래) — 사용자와 정한 문구');
chk(!/[—–]/.test(P.TEXT.hostOnly + P.TEXT.blocked), '  화면 글에 줄표 없음');

say('── 3. mutation test');
const BREAKS = [
  ["  if(!o.enabled || !applies(o.channel)) return 'yes';", "  if(!applies(o.channel)) return 'yes';", '기능 표가 꺼져도 막음'],
  ["  if(!o.enabled || !applies(o.channel)) return 'yes';", "  if(!o.enabled) return 'yes';", '워킹룸도 막음'],
  ["  if(!o.meta) return 'unknown';", "  if(!o.meta) return 'no';", '★ 모름을 «못 함» 으로(짐작해 잠금)'],
  ["  if(o.isHost) return 'yes';", "", '방장도 막음'],
  ["function hostOnly(meta){ return !(meta && meta[FIELD] === true); }", "function hostOnly(meta){ return !!(meta && meta[FIELD] === false); }", '★ 처음 값이 누구나'],
  ["function applies(channel){ return channel === TOGETHER_CHANNEL; }", "function applies(channel){ return channel == TOGETHER_CHANNEL; }", '글자 «2» 도 투게더룸으로'],
];
const missed = [];
for(const [from, to, what] of BREAKS){
  if(SRC.indexOf(from) < 0){ missed.push('글 못 찾음: ' + what); continue; }
  let r; try{ r = ok(judge(load(SRC.split(from).join(to)))); }catch(_){ r = false; }
  if(r) missed.push(what);
}
chk(!missed.length, 'mutation test ' + BREAKS.length + '가지를 다 잡는다' + (missed.length ? ' — 못 잡음: ' + missed.join(' · ') : ''));

say('');
say('통과 ' + pass + ' · 실패 ' + fail);
process.exit(fail ? 1 : 0);
