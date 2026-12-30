/* ago-text.js — 🕘 «얼마나 됐나» 글(방금 · n분 전 · n시간 전 · n일 전) — 최근 방 목록 · 거절된 폰 신호 알림이 같이 쓴다.
   순수 classic script(window.TwAgoText) — app.js 보다 먼저 싣는다. 검사: checks/sim-recent-rooms.js */
(function(){
'use strict';
function agoText(ms){
  const m = Math.floor(Math.max(0, ms) / 60000);
  if(m < 1) return '방금';
  if(m < 60) return m + '분 전';
  const h = Math.floor(m / 60);
  if(h < 24) return h + '시간 전';
  return Math.floor(h / 24) + '일 전';
}
const api = Object.freeze({ agoText });
if(typeof window !== 'undefined') window.TwAgoText = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
