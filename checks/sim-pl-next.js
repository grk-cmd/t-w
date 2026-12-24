/* sim-pl-next.js — ⏭ 플레이리스트 '다음 곡' 규약 검사
   실행:  node checks/run.js sim-pl-next

   ★ 왜 이 검사가 있는가 — 다음 곡으로 가는 길이 **둘**이 되었다.
     ① 자동 진행(_plNext) — 곡이 끝나면 main 이 신호를 보낸다
     ② 사람이 누른 ⏭ (_plSkipNext)
     둘은 딱 한 곳만 달라야 한다: **'한 곡 반복'을 ②는 무시한다.**
     자동이면 같은 곡을 다시 여는 게 맞지만, 손으로 ⏭ 를 눌렀는데 같은 곡이 처음부터
     다시 시작하면 "버튼이 고장났다"로 읽힌다.
     그 하나 말고 다른 곳이 갈라지면(예: 반복 끔인데 ② 만 처음으로 돌아간다) 반복 스위치의 뜻이
     버튼마다 달라진다 — 이 검사가 막는 것이 그것이다.

   ★ 두 번째로 지키는 것: **실패 연속 카운터를 어느 쪽이 지우는가.**
     자동 진행은 못 트는 곡을 셋고(_plErrStreak) 바로 다음 곡을 부른다. 그 셈을
     _plSkipNext 안에서 0 으로 지우면 못 트는 곡만 있는 목록에서 **무한 루프**가 된다.
     그래서 지우는 것은 사람이 누른 경로(버튼 핸들러)뿐이다.

   ★ (§1 소스 대조 걷음) 버튼 자리 · 클래스 · aria 글자 대조는 걷었다. ⏭ 버튼이 실패 수를 지우는지 · 멈추면 꺼지는지는
     sim-playlist.js 4절이 버튼을 눌러 본다. 여기는 두 함수를 나란히 돌리는 §2 만 남는다.

   ⚠ 실제 재생은 여기서 못 본다(유튜브 자식창은 main.js 쪽이다). 여기서 지키는 것은 분기 규약뿐이다. */
'use strict';
const fs = require('fs');
/* 🎵 플레이리스트는 parts/status/playlist.js 로 옮겼다(앱 FSD 16번) — 렌더러 쪽 한 벌 = app.js + 그 파일.
   ⚠️ 그 파일이 없으면 «못 찾음» 으로 멈춘다 — app.js 만 보고 빨개지거나 초록인 척하지 않게. */
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const PL = read('playlist.js');
if (!PL) { console.log('  ? 원본 못 찾음 — playlist.js'); process.exit(2); }
const SRC  = fs.readFileSync('app.js', 'utf8') + '\n' + PL;
const say = console.log;
let fail = 0;
const chk = (c, m) => { say((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };

function cut(name){
  const i = SRC.indexOf('function ' + name + '(');
  if (i < 0) throw new Error(name + ' 를 못 찾음');
  let d = 0;
  for (let k = SRC.indexOf('{', i); k < SRC.length; k++){
    if (SRC[k] === '{') d++;
    else if (SRC[k] === '}'){ d--; if (d === 0) return SRC.slice(i, k + 1); }
  }
  throw new Error(name + ' 의 끝을 못 찾음');
}

say('=== ⏭ 플레이리스트 다음 곡 규약 검사 ===');
say('');

const auto = cut('_plNext'), manual = cut('_plSkipNext');

say('');

/* ── §2. 런타임 ──────────────────────────────────────────────────── */
say('· §2 런타임 — 떼어낸 두 함수를 나란히 돌린다');

/* 두 함수와 셔플 뽑기를 그대로 떼어내고, 바깥 상태만 흉내 낸다.
   _plPlayFrom·_plStop 은 '무엇을 시켰는가'만 기록한다 — 실제 재생은 main 쪽이다. */
function run(state){
  const log = [];
  const env = {
    _plNow: state.now, _plOn: state.on, _plKind: state.kind,
    _plShufBag: [], PL_KIND_ONE: 1, PL_KIND_SHUF: 2,
    /* ⚠️ 이름이 셋 바뀌었다. app.js 에 프리셋(세트) 기능이 들어오면서:
         _plItems    → _plNowItems  (보고 있는 프리셋의 목록을 돌려준다)
         _plPlayFrom → _plPlayNow   (★ 아래 §1 참고 — 이 교체가 곧 규약이다)
         (신규)      → _plAdoptCurSet (프리셋 갈아타기. true 면 거기서 끝난다)
       이 목록이 낡아 있던 동안 이 검사는 ReferenceError 로 죽어 있었다.
       app.js 쪽에서 이름이 바뀌면 여기도 같이 바꿔야 한다. */
    _plNowItems: () => state.items,
    _plPlayNow: n => log.push('play:' + n),
    _plAdoptCurSet: () => !!state.adopt,
    _plStop: () => log.push('stop'),
    toast: () => {},
  };
  const fn = new Function(
    '_plNowItems', '_plPlayNow', '_plAdoptCurSet', '_plStop', 'toast', 'PL_KIND_ONE', 'PL_KIND_SHUF',
    '_plNow', '_plOn', '_plKind', '_plShufBag', '_plNowGone',
    cut('_plShufPick') + '\n' + auto + '\n' + manual + '\n;return {_plNext, _plSkipNext};'
  )(env._plNowItems, env._plPlayNow, env._plAdoptCurSet, env._plStop, env.toast, 1, 2,
    env._plNow, env._plOn, env._plKind, env._plShufBag, state.gone || null);
  fn[state.via]();
  return log.join(',');
}
const items3 = ['a', 'b', 'c'];

// (ㄱ) 반복 끔 — 가운데 곡
chk(run({items:items3, now:0, on:false, kind:0, via:'_plNext'})     === 'play:1', '반복 끔 · 자동: 다음 칸');
chk(run({items:items3, now:0, on:false, kind:0, via:'_plSkipNext'}) === 'play:1', '반복 끔 · ⏭ : 같다');

// (ㄴ) 반복 끔 — 마지막 곡. **양쪽 다 멈춘다**(여기가 갈리면 스위치의 뜻이 달라진다)
chk(run({items:items3, now:2, on:false, kind:0, via:'_plNext'})     === 'stop', '반복 끔 · 자동: 마지막에서 정지');
chk(run({items:items3, now:2, on:false, kind:0, via:'_plSkipNext'}) === 'stop',
    '★ 반복 끔 · ⏭ : **똑같이 정지** — 손으로 눌러도 처음으로 돌아가지 않는다');

// (ㄷ) 목록 반복 — 마지막 곡에서 처음으로
chk(run({items:items3, now:2, on:true, kind:0, via:'_plNext'})     === 'play:0', '목록 반복 · 자동: 처음으로');
chk(run({items:items3, now:2, on:true, kind:0, via:'_plSkipNext'}) === 'play:0', '목록 반복 · ⏭ : 같다');

// (ㄹ) 한 곡 반복 — **여기가 유일하게 갈리는 자리**
chk(run({items:items3, now:1, on:true, kind:1, via:'_plNext'})     === 'play:1',
    '한 곡 반복 · 자동: 같은 곡을 다시 연다 (예전 그대로)');
chk(run({items:items3, now:1, on:true, kind:1, via:'_plSkipNext'}) === 'play:2',
    '★ 한 곡 반복 · ⏭ : **다음 곡으로 간다** — 이 한 줄이 이 작업의 요지');

/* (ㄹ-2) 🆕 _plPlayNow 여야 한다 — 이름만 바뀐 게 아니라 **규약이다.**
   ★ 다른 프리셋을 열어 둔 채 한 곡 반복이 돌면, _plPlayFrom 은 '그 목록의 같은 번호',
     즉 엉뚱한 곡을 연다. 보고 있는 목록 기준으로 여는 _plPlayNow 여야 한다.
     위 run() 의 가짜 환경에는 _plPlayNow 만 있다. _plPlayFrom 으로 되돌아가면 부르는 순간 던져 빨강이 된다. */
/* (ㄹ-3) 🆕 프리셋 갈아타기는 **_plSkipNext 첫 줄**에서만 일어난다.
   ★ 지금 곡은 이미 끝났고 여기서부터가 '다음 곡'이라, 새 프리셋이 효력을 갖는 유일한 자리다.
     true 를 돌려주면 그 자리에서 끝나야 한다 — 이어서 다음 칸까지 열면 프리셋을 갈아탄 뒤
     첫 곡이 아니라 두 번째 곡이 나온다. */
chk(run({items:items3, now:0, on:false, kind:0, via:'_plSkipNext', adopt:true}) === '',
    '★ 프리셋을 갈아탔으면 거기서 끝난다 — 다음 칸을 추가로 열지 않는다');
chk(run({items:items3, now:0, on:true, kind:1, via:'_plNext', adopt:true}) === 'play:0',
    '★ 한 곡 반복은 갈아타지 않는다 — 프리셋을 바꿔 뒀어도 이 곡을 되풀이한다');

// (ㅁ) 셔플 — 지금 곡은 다시 안 뽑는다
{
  const r = run({items:items3, now:1, on:true, kind:2, via:'_plSkipNext'});
  chk(r === 'play:0' || r === 'play:2', '셔플 · ⏭ : 지금 곡(1)이 아닌 칸을 뽑는다 (' + r + ')');
}

// (ㅂ) 멈춘 상태·빈 목록 — 아무것도 안 한다(버튼은 비활성이지만 단축키·경로가 늘 수 있다)
chk(run({items:items3, now:-1, on:true, kind:0, via:'_plSkipNext'}) === '', '멈춘 상태면 아무것도 안 한다');
chk(run({items:[],      now:0,  on:true, kind:0, via:'_plSkipNext'}) === '', '빈 목록이면 아무것도 안 한다');

// (ㅅ) 곡이 하나뿐 — 목록 반복이면 그 곡을 다시, 끔이면 정지
chk(run({items:['a'], now:0, on:true,  kind:0, via:'_plSkipNext'}) === 'play:0', '곡이 하나 · 목록 반복: 다시 연다');
/* 듣던 곡을 지웠다 — now 는 «다음에 틀 자리» */
const G = { id: 'x' };
for(const via of ['_plNext', '_plSkipNext']){
  chk(run({items:items3, now:1, on:false, kind:0, gone:G, via}) === 'play:1', '지운 곡 · ' + via + ': 그 자리에 올라온 곡');
  chk(run({items:items3, now:1, on:true,  kind:1, gone:G, via}) === 'play:1', '지운 곡 · 한 곡 반복 · ' + via + ': 되풀이할 곡이 없어 다음 곡');
  chk(run({items:items3, now:3, on:true,  kind:0, gone:G, via}) === 'play:0', '지운 곡이 마지막 · 목록 반복 · ' + via + ': 처음으로');
  chk(run({items:items3, now:3, on:false, kind:0, gone:G, via}) === 'stop',   '지운 곡이 마지막 · 반복 끔 · ' + via + ': 정지');
  for(const kind of [0, 1, 2]) chk(run({items:[], now:0, on:true, kind, gone:G, via}) === 'stop', '지워서 목록이 비었음 · 반복 ' + kind + ' · ' + via + ': 정지');
  chk(run({items:['a'], now:0, on:true, kind:2, gone:G, via}) === 'play:0', '지운 곡 · 셔플 · 남은 한 곡 · ' + via + ': 그 곡');
}
chk(run({items:['a'], now:0, on:false, kind:0, via:'_plSkipNext'}) === 'stop',   '곡이 하나 · 반복 끔: 정지');

say('');
if (fail){ say('문제 ' + fail + '건'); process.exit(1); }
say('전부 통과 ✅ — 자동과 ⏭ 는 한 곡 반복 하나에서만 갈린다');
process.exit(0);
