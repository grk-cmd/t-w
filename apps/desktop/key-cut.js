/* key-cut.js — ⌨️ «이 프로그램에서만 키보드가 안 잡힌다» 판정(순수 계산 · main.js 가 쓴다)
   이번 실행에 키가 들어왔던 PC 는 main.js _kbBlindTick 이 기록만 남긴다 — 마우스 센서 떨림도 «설명 안 되는 입력» 으로
   세어져, 잘 쓰는 사람에게 안내창이 뜨지 않게. 여기는 떨림으로는 채우기 어려운 조건을 다 채운 때만 알린다:
   등록한 프로그램이 앞 · 그림 앱 아님 · 그 프로그램에서 키가 한 번도 안 옴 · 훅을 다시 걸었는데도 그대로 · 사람이 자리에 있음.
   ⚠️ 알리는 때는 그 프로그램을 벗어난 뒤다 — 게임 도중에 창을 띄우면 전체화면이 내려간다.
   검사: checks/sim-key-cut.js */
'use strict';

const CUT_TICKS = 120;            // 500ms 표본 — 누적 60초(main.js KB_BLIND_TICKS 와 같은 길이)
const PRESENT_MS = 30 * 1000;     // 마지막 클릭 · 휠 · 커서 이동이 이 안이면 자리에 있다고 본다 — CUT_TICKS(60초)보다 짧아야 한 번 자리를 비운 것으로 다 차지 않는다
const SETTLE_MS = 1500;           // 앞 창이 바뀐 직후의 키는 옮겨 온 단축키(Alt+Tab)라 그 프로그램의 키로 치지 않는다

/** @returns {{ tick: (s: { now: number, front: string, name: string, registered: boolean, pen: boolean, keys: number, blind: boolean, rearmed: boolean, humanAt: number }) => string|null }}
 *  tick 은 활성 창 폴링(500ms)마다 — 알릴 때면 키가 안 잡히던 프로그램 이름을, 아니면 null 을 준다(실행당 한 번). */
function createKeyCutWatch(){
  const typed = new Set();   // 키가 들어온 적이 있는 프로그램
  let front = '', frontAt = 0, count = 0, pending = null, done = false;
  function tick(s){
    if(done) return null;
    if(s.front !== front){ front = s.front; frontAt = s.now; count = 0; }
    if(pending){
      if(!front || front === pending.front) return null;
      done = true;
      return pending.name;
    }
    if(s.keys > 0){
      count = 0;
      if(s.now - frontAt >= SETTLE_MS) typed.add(front);
      return null;
    }
    if(!front || !s.registered || s.pen || !s.rearmed || !s.blind || typed.has(front)) return null;
    if(s.now - s.humanAt > PRESENT_MS) return null;
    if(++count >= CUT_TICKS) pending = { front, name: s.name };
    return null;
  }
  return { tick };
}

module.exports = { createKeyCutWatch };
