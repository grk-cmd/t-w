/* ═══ 🔫 sim-fly-roulette.js — 러시안룰렛 (2026-09-23 · handoff-2026-09-21-features §1) ═══════════════════════
   [무엇을 지키나] 상태칩 ▼ 메뉴 💃 아래 🔫. 누른 사람만 주사위 둘 · 하나라도 1이면 **본인이** 날아간다(11/36).
   ・2절: 떼어 올 함수가 있다.
   ・3절: 떼어 와 돌림 — 회사원 모드 토스트·무반응 · 1 없음 = 안 날아감 · 1 있음 = pokeSelf 한 번 · 워킹룸 기록 없음 ·
          투게더룸 기록 한 줄 · 혼자 = applyRemoteFly 직접 · 쉬는 중 · 연타.
   ・4절: 투게더룸 🎲 도 룰렛 (2026-09-23 요청) — 1이면 같은 한 곳(_selfFlyAfterDice)으로 날아감 · 굴리기는 안 막음 ·
          못 나는 때(회사원 · 쉬는 중 · canFly)는 주사위만 · 기록 문장은 날든 안 날든 원래 🎲 문장 그대로(«날아갔어요» 꼬리 없음 · 2026-09-23 요청).
   [실행] app.js 가 있는 폴더에서. */
'use strict';
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
const SRC  = _joinRenderer(fs.readFileSync('app.js', 'utf8'));

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const grabFn = (name) => { const i = SRC.indexOf('function ' + name + '('); if(i < 0) return ''; let k = SRC.indexOf('{', i), d = 0; for(; k < SRC.length; k++){ if(SRC[k] === '{') d++; else if(SRC[k] === '}' && --d === 0) return SRC.slice(i, k + 1); } return ''; };

say('── 2. 떼어 올 함수');
const FN = grabFn('_rollRoulette');
const FLY = grabFn('_selfFlyAfterDice'), READY = grabFn('_selfFlyReady'), DICE = grabFn('_rollDice');
chk(!!FN && !!FLY && !!READY && !!DICE, '_rollRoulette · _selfFlyAfterDice · _selfFlyReady · _rollDice 가 있다');

say('── 3. 떼어 와 돌림');
function run(o){
  const log = { toast: [], bubble: [], chat: [], chatLog: [], pokeSelf: [], remoteFly: [], errs: [] };
  const timers = [];
  const rnd = (o.rolls || [0.5, 0.5]).slice();
  const M = Object.create(Math); M.random = () => rnd.length ? rnd.shift() : 0.5;
  const me = { isMe: true };
  const env = {
    officeMode: !!o.office, window: { _activeChannel: o.ch == null ? 1 : o.ch, firebaseAPI: { sendChatLog: (room, m) => log.chatLog.push(m.text) } },
    toast: (t) => log.toast.push(t), findMySeat: () => me,
    showChatBubble: (s, t) => log.bubble.push(t),
    getMyUserId: () => 'u1',
    firebaseAPI: { sendChatLog: (room, m) => log.chatLog.push(m.text) },
    Presence: { active: () => !!o.room, roomCode: () => o.room ? 'R1' : null, sendChat: (t) => log.chat.push(t), pokeSelf: (t) => log.pokeSelf.push(t) },
    _chatMyTabId: () => 'general',   // 대화창 지금 보는 탭 — 앱 코드가 typeof 가드 없이 바로 부른다
    getUserName: () => ('name' in o ? o.name : '민수'), _flyChatLog: (t) => log.chatLog.push(t),
    TwErrorCodes: { notify: (c) => log.errs.push(c) },
    chatNet: { sendGame: (room, g) => o.rejectGame ? Promise.reject(new Error('net')) : log.chatLog.push(g.dice ? '나님이 주사위 [dice:' + g.dice[0] + '][dice:' + g.dice[1] + '] 가 나왔습니다.' : JSON.stringify(g)) },   // 서버가 만드는 문장 모양을 흉내 낸다
    canFly: () => o.cantFly ? { ok: false, why: '이미 날아가는 중이에요' } : { ok: true },
    flySeed: () => 42, applyRemoteFly: (s, v) => log.remoteFly.push(v),
    setTimeout: (f) => timers.push(f), Date: { now: () => o.now || 100000 }, Math: M,
    _myFlyCoolUntil: o.cool || 0, _rouletteAt: o.last || 0, ROULETTE_COOL_MS: 3000, ROULETTE_FLY_DELAY_MS: 700,
    /* 🎟️ 하루 횟수는 아래 7절이 따로 본다 — 여기서는 늘 남아 있는 것으로(앱 코드가 typeof 가드 없이 바로 부른다) */
    _dailyPlayTake: () => ({ ok: true, left: 5 }), DAILY_PLAY_MAX: 6,
  };
  const keys = Object.keys(env);
  new Function(...keys, READY + '\n' + FLY + '\n' + (o.fn || FN) + '\n' + (o.call || '_rollRoulette') + '();')(...keys.map(k => env[k]));
  timers.forEach(f => f());
  return log;
}
{
  let r = run({ office: true, room: true, rolls: [0, 0] });
  chk(r.toast.length === 1 && /회사원/.test(r.toast[0]) && !r.bubble.length && !r.pokeSelf.length && !r.chat.length, '회사원 모드: 토스트 하나 · 굴리지도 날리지도 않음');
  r = run({ room: true, ch: 1, rolls: [0.5, 0.9] });            // 4 · 6
  chk(r.bubble[0] === '[dice:4][dice:6]' && r.chat[0] === '[dice:4][dice:6]', '말풍선 + 방 전송(워킹룸 포함)');
  chk(!r.pokeSelf.length && !r.remoteFly.length, '1 없음 → 안 날아감');
  chk(!r.chatLog.length, '워킹룸(채널 1) → 대화 기록 없음');
  r = run({ room: true, ch: 1, rolls: [0.5, 0.01] });           // 4 · 1
  chk(r.pokeSelf.length === 1 && r.pokeSelf[0] === 'fly:42' && !r.remoteFly.length, '1 있음 → pokeSelf(\'fly:시드\') 한 번 · 로컬 직접 재생 없음');
  r = run({ room: true, ch: 2, rolls: [0.01, 0.01] });          // 1 · 1
  chk(r.chatLog.length === 1 && /님이 룰렛/.test(r.chatLog[0]) && !/날아갔|살아남/.test(r.chatLog[0]), '투게더룸 → 기록 한 줄(«님이» · 결과 꼬리 없음)');
  r = run({ room: true, ch: 2, rolls: [0.5, 0.5], name: '' });
  chk(r.chatLog.length === 1 && /^룰렛을 돌려 /.test(r.chatLog[0]) && !/나님|이름 없음/.test(r.chatLog[0]), '★ 이름이 없으면 주어 없이 «룰렛을 돌려 …» — 서버 대화 기록에 placeholder 를 싣지 않는다');
  r = run({ room: true, ch: 2, rolls: [0.5, 0.5] });
  chk(r.chatLog.length === 1 && !/날아갔|살아남/.test(r.chatLog[0]), '투게더룸 · 1 없음도 같은 모양 한 줄');
  r = run({ room: false, ch: 0, rolls: [0.01, 0.5] });
  chk(r.remoteFly.length === 1 && r.remoteFly[0] === '42' && !r.pokeSelf.length && !r.chat.length, '혼자 → applyRemoteFly 직접(방송 없음)');
  r = run({ room: true, cool: 150000, rolls: [0, 0] });
  chk(!r.bubble.length && !r.pokeSelf.length && /쉬는/.test(r.toast[0] || ''), '쉬는 시간 → 안내만');
  r = run({ room: true, last: 99000, rolls: [0, 0] });
  chk(!r.bubble.length && r.toast.length === 1, '3초 연타 → 안내만');
  r = run({ room: true, cantFly: true, rolls: [0, 0] });
  chk(!r.bubble.length && r.toast[0] === '이미 날아가는 중이에요', '못 나는 상태 → canFly 사유');
}

say('── 4. 투게더룸 🎲 도 룰렛');
{
  const D = (o) => { const w = Object.assign({ fn: DICE, call: '_rollDice', ch: 2, room: true }, o); return run(w); };
  let r = D({ rolls: [0.01, 0.5] });
  chk(r.bubble[0] === '[dice:1][dice:4]' && r.pokeSelf.length === 1 && r.pokeSelf[0] === 'fly:42', '1 있음 → 주사위 + pokeSelf 한 번');
  chk(r.chatLog.length === 1 && /님이 주사위 \[dice:1\]\[dice:4\] 가 나왔습니다\.$/.test(r.chatLog[0]), '기록: 원래 🎲 문장 그대로(«날아갔어요» 꼬리 없음)');
  r = D({ rolls: [0.5, 0.9] });
  chk(!r.pokeSelf.length && r.chatLog.length === 1 && !/날아갔어요/.test(r.chatLog[0]), '1 없음 → 원래 🎲 그대로');
  r = D({ office: true, rolls: [0.01, 0.01] });
  chk(r.bubble.length === 1 && !r.pokeSelf.length && !r.toast.length && !/날아갔어요/.test(r.chatLog[0] || ''), '회사원 모드 → 주사위만 · 조용히 안 날아감');
  r = D({ cool: 150000, rolls: [0.01, 0.01] });
  chk(r.bubble.length === 1 && !r.pokeSelf.length && !/날아갔어요/.test(r.chatLog[0] || ''), '쉬는 중 → 주사위만');
  r = D({ cantFly: true, rolls: [0.01, 0.01] });
  chk(r.bubble.length === 1 && !r.pokeSelf.length, 'canFly 불가 → 주사위만');
  r = D({ ch: 1, rolls: [0.01, 0.01] });
  chk(!r.bubble.length && !r.pokeSelf.length, '투게더룸이 아니면 🎲 자체가 안 돈다(기존 게이트 그대로)');
}

say('── 5. 🎟️ 하루 6번 — 룰렛 · 🎲 각각 (개정 76)');
{
  const TAKE = grabFn('_dailyPlayTake'), DAY = grabFn('_dailyPlayDay');
  chk(!!TAKE && !!DAY && /const DAILY_PLAY_MAX = 6;/.test(SRC), '_dailyPlayTake · 상수 6');
  const mk = (store, ymd) => {
    const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
    const D = function(){ return { getFullYear: () => ymd[0], getMonth: () => ymd[1] - 1, getDate: () => ymd[2] }; };
    return new Function('localStorage', 'Date', 'const DAILY_PLAY_MAX = 6;\n' + DAY + '\n' + TAKE + '\nreturn _dailyPlayTake;')(ls, D);
  };
  const st = {};
  let take = mk(st, [2026, 10, 2]), got = [];
  for(let i = 0; i < 7; i++) got.push(take('roulette'));
  chk(got.slice(0, 6).every(q => q.ok) && got[5].left === 0 && !got[6].ok, '룰렛: 6번까지 되고 7번째 막힘 · 6번째 left 0');
  chk(take('dice').ok, '🎲 는 따로 센다(룰렛을 다 써도 굴린다)');
  take = mk(st, [2026, 10, 3]);
  chk(take('roulette').ok, '날짜가 바뀌면 다시 6번');
  const bad = { getItem(){ throw new Error('x'); }, setItem(){ throw new Error('x'); } };
  const t2 = new Function('localStorage', 'Date', 'const DAILY_PLAY_MAX = 6;\n' + DAY + '\n' + TAKE + '\nreturn _dailyPlayTake;')(bad, Date);
  chk(t2('dice').ok, '저장이 안 되는 환경이면 막지 않는다');
}

say('── 8. 🎲 기록을 못 보내면 번호로 알린다(삼키지 않는다)');
(async () => {
  const go = async (o) => { const r = run(Object.assign({ fn: DICE, call: '_rollDice', ch: 2, room: true, rolls: [0.5, 0.9] }, o)); for(let i = 0; i < 6; i++) await Promise.resolve(); return r; };
  const r = await go({ rejectGame: true });
  chk(r.errs.join() === 'E-CHAT-01', '★ 기록(sendGame)이 거절되면 E-CHAT-01 로 알린다');
  chk((await go({})).errs.length === 0, '  보내졌으면 조용');
  const bad = DICE;   // mutation test 는 소스 교체 — 거절을 다시 삼키게
  const swallowed = DICE.split(".catch(e=>{ TwErrorCodes.notify('E-CHAT-01', e); })").join(".then(null, ()=>{})");
  const rb = swallowed === bad ? null : run({ fn: swallowed, call: '_rollDice', ch: 2, room: true, rolls: [0.5, 0.9], rejectGame: true });
  for(let i = 0; i < 6; i++) await Promise.resolve();
  chk(rb && rb.errs.length === 0, 'mutation test: 거절을 다시 삼키게 하면 8절이 빨강');
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
