/* sim-invite-perm.js — 🙋 방 초대 권한 규칙(room/invite-perm.js) 검사 — 모듈을 그대로 불러 돌린다.
   실행:  node checks/run.js sim-invite-perm
   ・1절: 규칙 — 투게더룸(채널 2)만 · 처음 값은 방장만 · inviteAll:true 면 누구나 · 방장은 늘 · meta 모름은 'unknown' · 기능 표가 꺼지면 늘 'yes'
   ・2절: 모양 — 글 두 줄 · 바꿀 수 없음 · 칸 이름
   ・3절: 진짜 기능 표(shared/server-features.js)와 묶어 — 켜져 있으니 손님은 막힌다 · 표를 끄면 누구나
   ・4절: mutation test */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
let SRC, SF_SRC;
try{ SRC = fs.readFileSync('invite-perm.js', 'utf8'); SF_SRC = fs.readFileSync('server-features.js', 'utf8'); }catch(_){ say('  ? 원본 못 찾음 — invite-perm.js · server-features.js'); process.exit(2); }
const SF = (() => { const w = {}; new Function('window', 'module', SF_SRC)(w, undefined); return w.TwServerFeatures; })();
/* 가짜 기능 표 — inviteHostOnly 만 안다(다른 이름을 물으면 진짜 표처럼 던진다) */
const feat = (on) => ({ on: (n) => { if(n !== 'inviteHostOnly') throw new Error('모르는 기능 ' + n); return on; } });
const load = (src) => { const w = {}; new Function('window', 'module', src)(w, undefined); return w.TwInvitePerm; };

function judge(P){
  const r = {};
  const c = (o) => { const x = Object.assign({ enabled: true, channel: 2, meta: { host: 'h' }, isHost: false }, o); x.features = feat(x.enabled); delete x.enabled; return P.canInvite(x); };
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
  r.ruleOn = P.ruleOn(feat(true), 2) && !P.ruleOn(feat(false), 2) && !P.ruleOn(feat(true), 1);
  r.real = P.canInvite({ features: SF, channel: 2, meta: { host: 'h' }, isHost: false }) === 'no' && P.ruleOn(SF, 2);   // 진짜 표(켜짐)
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
chk(R.ruleOn, '★ ruleOn — 기능 표 켬 · 채널 2 일 때만(방 설정 줄이 이것을 본다)');

say('── 2. 모양');
chk(P.FIELD === 'inviteAll' && Object.isFrozen(P) && Object.isFrozen(P.TEXT), '칸 이름 inviteAll · 바꿀 수 없다');
chk(P.TEXT.hostOnly === '방장만 친구를 초대할 수 있어요' && P.TEXT.blocked === '이 방은 방장만 초대할 수 있어요', '  글 두 줄(방 설정 칸 · 막힌 버튼 아래) — 사용자와 정한 문구');
chk(!/[—–]/.test(P.TEXT.hostOnly + P.TEXT.blocked), '  화면 글에 줄표 없음');

say('── 3. 진짜 기능 표와 묶어');
const realGuest = P.canInvite({ features: SF, channel: 2, meta: { host: 'h' }, isHost: false });
chk(SF.on('inviteHostOnly') === true && realGuest === 'no' && P.ruleOn(SF, 2), '★ 진짜 표는 inviteHostOnly 켜짐 — 투게더룸 손님은 막히고 방 설정 줄이 있다');
const SF_OFF = (() => { const w = {}; new Function('window', 'module', SF_SRC.replace('inviteHostOnly: true,', 'inviteHostOnly: false,'))(w, undefined); return w.TwServerFeatures; })();
chk(P.canInvite({ features: SF_OFF, channel: 2, meta: { host: 'h' }, isHost: false }) === 'yes' && !P.ruleOn(SF_OFF, 2), '  표를 끄면 누구나 — 스위치가 이 표 한 곳에 걸려 있다');

say('── 4. mutation test');
chk(ok(R), '원본은 모두 통과(아니면 아래가 무엇이든 «잡았다» 로 센다)');
const BREAKS = [
  ["function ruleOn(features, channel){ return features.on(FEATURE) && applies(channel); }", "function ruleOn(features, channel){ return applies(channel); }", '★ 기능 표가 꺼져도 막음'],
  ["function ruleOn(features, channel){ return features.on(FEATURE) && applies(channel); }", "function ruleOn(features, channel){ return features.on(FEATURE); }", '워킹룸도 막음'],
  ["  if(!ruleOn(o.features, o.channel)) return 'yes';", "  if(!applies(o.channel)) return 'yes';", '★ 초대 판정이 기능 표를 안 봄'],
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
