/* ═══ 🙈 sim-seat-hide.js — 워킹룸 캐릭터 숨기기 (2026-09-23 · handoff-2026-09-21-features §5) ═══════════════════════
   [무엇을 지키나] 워킹룸(채널 1)에서 상대 캐릭터 우클릭 → «🙈 숨기기» / 숨긴 좌석은 «🙉 다시 보이기».
     내 화면에서만 · 그 방에 있는 동안만 · 서버·규칙·localStorage 무관.
   ・4절: 판정. _seatHidden · _hitsSkipHidden 을 떼어 와 돌림(메뉴 · 기억 · 클릭 경로 · 프레임 루프의 글자 찾기 절은 #1221 에서 걷었다).
   [실행] app.js 가 있는 폴더에서. */
'use strict';
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
const SRC = _joinRenderer(fs.readFileSync('app.js', 'utf8'));

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const grabFn = (name, from) => { const S = from || SRC; const i = S.indexOf('function ' + name + '('); if(i < 0) return ''; let k = S.indexOf('{', i), d = 0; for(; k < S.length; k++){ if(S[k] === '{') d++; else if(S[k] === '}' && --d === 0) return S.slice(i, k + 1); } return ''; };
say('── 4. 적용 · 판정');
{
  const fns = grabFn('_seatHidden') + '\n' + grabFn('_hitsSkipHidden');
  const env = { window: { _activeChannel: 1 } };
  const T = new Function('window', 'seatFromObject', 'const _hiddenSeatIds = new Set(); const _reportHiddenUids = new Set();\n' + fns + '\nreturn { set: _hiddenSeatIds, rset: _reportHiddenUids, hid: _seatHidden, skip: _hitsSkipHidden };')(env.window, (o) => o.seat || null);
  const A = { remote: true, friendId: 'mA' }, B = { remote: true, friendId: 'mB' }, ME = { isMe: true, friendId: 'mA' };
  T.set.add('mA');
  chk(T.hid(A) && !T.hid(B) && !T.hid(ME) && !T.hid(null), '숨긴 원격 좌석만 참 · 내 좌석 · 없음은 거짓');
  env.window._activeChannel = 2; chk(!T.hid(A), '투게더룸(채널 2)에서는 효력 없음');
  env.window._activeChannel = 1;
  const hits = [{ object: { seat: A } }, { object: { seat: B } }, { object: {} }];
  const out = T.skip(hits);
  chk(out.length === 2 && out[0].object.seat === B, '숨긴 좌석 히트만 빠지고 뒤에 있는 것이 잡힌다');
  T.set.clear(); chk(T.skip(hits) === hits, '숨긴 것이 없으면 그대로 돌려준다');
  /* 🚩 신고로 숨김(개정 60) — 계정(friendUserId) 기준 · 채널 무관 */
  const C = { remote: true, friendId: 'mC', friendUserId: 'uC' };
  T.rset.add('uC');
  env.window._activeChannel = 2; chk(T.hid(C) && !T.hid(B), '신고로 숨긴 사람은 투게더룸에서도 숨는다(계정 기준)');
  chk(T.skip([{ object: { seat: C } }]).length === 0, '신고로 숨긴 사람도 클릭에서 빠진다');
  chk(!T.hid({ isMe: true, friendUserId: 'uC' }), '내 좌석은 신고 목록과 무관');
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
