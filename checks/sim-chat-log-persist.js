/* sim-chat-log-persist.js — 💬 방이 비어도 대화 기록이 남는가
   실행:  node sim-chat-log-persist.js   (app.js · desk-companion-prototype.html 과 같은 폴더에서)

   ★ 왜 이 검사가 있는가 — 제보: **"재부팅하면 모두가 처음으로 돌아간다."**
     정체는 입장 컷(app.js `tw_chat_join:`)이 아니라 **서버 기록이 지워지고 있던 것**이었다.
     `rooms/{방}/chatLog` 를 지우는 자리가 둘이었고, 둘 다 "살아있는 멤버가 없으면"이 조건이라
     다 같이 앱을 껐다 켜는 순간(= 아무도 안 남은 순간) 기록이 통째로 날아갔다:
       ① 입장 첫 스냅샷 청소 — **재부팅 직후 첫 사람**이 정확히 여기를 지난다
       ② 마지막 퇴장 청소 — `_finalCleanup`

   ★ 이 검사가 지키는 것 — (§1~§3 은 0.13 에서 걷었다: 앱이 Firebase 방에 들어가지 않아 청소 자리 자체가 없다 · 방은 realtime 서버)
     §4 '처음 입장한 사람은 이전 기록을 못 본다'는 규칙이 이 PC 저장소(계정 칸)에 남아 있다
       : 입장 컷 함수(_noteChatJoin · _chatSinceJoin)를 원본 그대로 떼어 가짜 저장소 위에서 돌린다 · mutation test */
'use strict';
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
const SRC  = _joinRenderer(fs.readFileSync('app.js', 'utf8'));
const say = console.log;
let fail = 0;
const chk = (c, m) => { say((c ? '  \u2713 ' : '  \u2717 ') + m); if (!c) fail++; };

say('=== 방이 비어도 대화 기록이 남는가 ===');
say('');

/* ── §4. '처음 입장'은 이제 여기가 유일한 담당 ──────────────────── */
say("· §4 '처음 입장한 사람은 이전 기록을 못 본다' — 담당이 옮겨졌다");

/* 원본 그대로 떼어 돌린다: 저장소는 가짜 계정 칸(Map) · 읽음 마커는 표로 준다 */
function cutFn(src, name){
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) return '';
  let d = 0;
  for (let k = src.indexOf('{', i); k < src.length; k++){
    if (src[k] === '{') d++;
    else if (src[k] === '}'){ d--; if (d === 0) return src.slice(i, k + 1); }
  }
  return '';
}
const PIECES = () => [(SRC.match(/const CHAT_JOIN_KEY_PREFIX = '[^']*';/) || [''])[0],
  ...['_chatJoinKeyOf', '_chatJoinCut', '_noteChatJoin', '_chatSinceJoin', '_chatMsgKey', '_chatClearRoom'].map((n) => cutFn(SRC, n))];
function world(pieces, readMarkers){
  const store = new Map();
  const chatAccountStore = { get: (k) => (store.has(k) ? store.get(k) : null), set: (k, v) => { store.set(k, v); } };
  const W = { room: null };
  const api = new Function('chatAccountStore', '_loadChatReadMarker', 'W',
    'let _chatReadRoom = null;\n' + pieces.join('\n') + '\nreturn { note: _noteChatJoin, cut: _chatJoinCut, since: (room, list) => { _chatReadRoom = room; return _chatSinceJoin(list); } };')(
    chatAccountStore, (room) => !!(readMarkers && readMarkers[room]), W);
  return { api, store };
}
const ids = (list) => list.map((m) => m.id).join(',');
function judge(pieces){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  try{
    const { api } = world(pieces, { old: true });
    const L1 = [{ id: 'a' }, { id: 'b' }];
    t(api.cut('r1') === null && ids(api.since('r1', L1)) === 'a,b', '아직 안 들어와 본 방(null)은 아무것도 안 가린다');
    api.note('r1', L1);
    t(api.cut('r1') === 'b' && ids(api.since('r1', [{ id: 'a' }, { id: 'b' }, { id: 'c' }])) === 'c', '★ 처음 입장한 사람은 이전 기록을 못 본다: 입장 때 마지막 키를 찍고 그 뒤만 그린다');
    api.note('r1', [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'z' }]);
    t(api.cut('r1') === 'b', '★ 이미 들어와 본 방이면 컷을 **다시 안 찍는다** (다시 찍으면 재부팅마다 과거가 잘린다)');
    api.note('r2', []);
    t(api.cut('r2') === '' && ids(api.since('r2', [{ id: 'q' }])) === 'q', "빈 방에 처음 들어오면 '': null(아직 안 들어와 봄)과 구분하고 아무것도 안 가린다");
    api.note('r2', [{ id: 'q' }]);
    t(api.cut('r2') === '', "  '' 로 찍힌 방도 들어와 본 방이다: 다음 입장에 다시 찍지 않는다");
    api.note('old', [{ id: 'm' }]);
    t(api.cut('old') === '', '읽음 마커가 있는 방(옛 이용자)은 컷을 \'\' 로: 예전 대화를 그대로 본다');
  }catch(e){ t(false, '돌리다 던짐: ' + (e && e.message)); }
  return r;
}
const P0 = PIECES();
chk(P0.every(Boolean), '입장 컷 상수 · 함수 여섯을 찾았다');
judge(P0).forEach(([ok, msg]) => chk(ok, msg));
const MUT = [
  ['들어와 본 방도 다시 찍음', '_noteChatJoin', "  if(_chatJoinCut(room) !== null) return;   // 들어와 본 적 있는 방\n", ''],
  ['빈 방(\'\')을 안 들어와 봄으로 봄', '_noteChatJoin', "if(_chatJoinCut(room) !== null) return;", "if(_chatJoinCut(room)) return;"],
  ['컷보다 뒤만 그리지 않음', '_chatSinceJoin', "return (list||[]).filter(m => _chatMsgKey(m) > cut);", "return list || [];"],
];
for (const [name, fn, from, to] of MUT){
  const i = ['', '_chatJoinKeyOf', '_chatJoinCut', '_noteChatJoin', '_chatSinceJoin', '_chatMsgKey', '_chatClearRoom'].indexOf(fn);
  const P = P0.slice(); P[i] = P[i].replace(from, to);
  chk(P[i] !== P0[i] && judge(P).some(([ok]) => !ok), '  mutation test: ' + name + ' → 빨강' + (P[i] === P0[i] ? ' (바꿀 글을 못 찾음)' : ''));
}

say('');
if (fail){ say('문제 ' + fail + '건'); process.exit(1); }
say('전부 통과 \u2705 — 방이 비어도 기록이 남고, 처음 온 사람에게는 여전히 안 보인다');
process.exit(0);
