/* bgm-user-agent.js — 🎵 유튜브 창(플레이리스트 · 마이홈 음악 · 같이 듣기)이 알리는 브라우저 정보(User-Agent) · main.js 가 쓴다
   [왜] 고정한 옛 버전 문구(Windows · Chrome/131)를 쓰면 엔진이 함께 알리는 값(navigator.userAgentData · navigator.platform — 진짜 버전 · 진짜 OS)과 어긋난다.
     유튜브는 어긋난 브라우저에 영상을 1분쯤에서 끊는 것으로 보인다(«문제가 발생했습니다» → 플레이리스트는 다음 곡으로 넘어가고 마이홈 음악은 멈춘다).
   ★ 엔진 이름 · 버전 · OS 는 Electron 이 준 기본값 그대로 쓴다 — 버전 숫자를 여기 적지 않는다(Electron 을 올리면 같이 오른다).
   ⚠️ 앱 이름 · Electron 토큰은 뺀다 — 들어 있으면 유튜브가 재생을 거절한 적이 있다(Error 153).
   검사: checks/sim-bgm-user-agent.js */
'use strict';

const PARTS = /^(Mozilla\/5\.0 \([^)]+\) AppleWebKit\/[\d.]+ \(KHTML, like Gecko\))(?: .*)? (Chrome\/[\d.]+)(?: .*)? (Safari\/[\d.]+)$/;

/** @param {string} defaultUa Electron 의 기본 User-Agent
 *  @returns {string} 앱 이름 · Electron 토큰을 뺀 값. 모양을 모르면 받은 그대로(짐작해 만들지 않는다) */
function bgmUserAgent(defaultUa){
  const m = PARTS.exec(String(defaultUa));
  return m ? m[1] + ' ' + m[2] + ' ' + m[3] : String(defaultUa);
}

module.exports = { bgmUserAgent };
