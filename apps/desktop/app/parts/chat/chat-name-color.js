/* chat-name-color.js — 채팅창 이름 색(대화창 [설정] › 이름 색 ▶). 내 화면에서만 바뀌고 이 PC 에 저장한다.
   고르기: me(나만 강조 — 처음 값 · CSS .cm-name.me 그대로) · level(이름표의 레벨 색) · each(사람마다 정해진 색).
   deps: myCode() · lvTierNum(레벨) → 티어 | null
   내놓는 것: mode() · setMode(고르기) · applyMenu()(✓ 표시) · paint(칸, 줄들, 좌석들) · seatsChanged()(좌석이 바뀌었을 때 색만 다시) · setMine(레벨, 별)(내 진척이 바뀔 때 app.js 가 알려 줌). 좌석 · 레벨 모듈을 deps 로 받으면 순환이 된다
   레벨은 대화 줄에 없다 — 지금 방 좌석에서만 안다. 방을 나간 사람 · 못 받은 레벨은 «모름» 이라 색을 칠하지 않는다(티어 1 로 치지 않는다).
   대화 바탕은 테마와 상관없이 흰색이라, 여기 색은 모두 흰 바탕 대비 4.5 이상이다.
   검사: checks/sim-chat-name-color.js */
(function(){

const NAME_COLOR_KEY = 'tw.chatNameColor';
const NAME_COLOR_MODES = Object.freeze(['me', 'level', 'each']);
const NAME_COLOR_DEFAULT = 'me';
const MIN_CONTRAST = 4.5;

/* 티어 번호 → 글자색. 이름표 배지와 같은 계열을 흰 바탕에서 읽히게 진하게 했다(7티어부터는 여러 색이 흐르는 배지라 대표색 하나). */
const TIER_INK = Object.freeze({
  1: '#7a4e26', 2: '#5f6a7a', 3: '#8a6400', 4: '#2467b0', 5: '#c0392b', 6: '#7440b8',
  7: '#5b62c4', 8: '#0b7680', 9: '#c2257c', 10: '#3543c4', 11: '#6b4e00', 12: '#2b3550',
});
/* 사람마다 다른 색 — 순서를 바꾸면 모두의 색이 바뀐다 */
const EACH_INK = Object.freeze([
  '#a33b12', '#0f6e56', '#8a3fa8', '#9a5b00', '#1f6fb2', '#b0307e',
  '#4b6b00', '#5a4fcf', '#b3261e', '#00707c', '#7a4e26', '#4a5a78',
]);

function luminance(hex){
  const f = (i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(1) + 0.7152 * f(3) + 0.0722 * f(5);
}
function contrastOnWhite(hex){ return 1.05 / (luminance(hex) + 0.05); }
/* 회차 별 색은 어두운 이름표용이라 밝다 — 색조는 두고 흰 바탕에서 읽힐 때까지만 어둡게 */
function readableOnWhite(hex){
  let out = hex;
  for(let k = 95; contrastOnWhite(out) < MIN_CONTRAST; k -= 5){
    out = '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k / 100).toString(16).padStart(2, '0')).join('');
  }
  return out;
}
function eachInk(uid){
  if(!uid) return '';
  let h = 2166136261;                                  // FNV-1a — 같은 코드는 언제나 같은 색
  for(let i = 0; i < uid.length; i++) h = Math.imul(h ^ uid.charCodeAt(i), 16777619) >>> 0;
  return EACH_INK[h % EACH_INK.length];
}

function createChatNameColor(deps){
  const myCode = deps.myCode;
  const lvTierNum = deps.lvTierNum;
  let shownBox = null, shownRows = [], seats = [];
  let myLevel = null, myStar = null;                   // null = 아직 모름 · 회차 아님

  function mode(){
    const v = localStorage.getItem(NAME_COLOR_KEY);
    return NAME_COLOR_MODES.includes(v) ? v : NAME_COLOR_DEFAULT;
  }
  function levelInk(uid, mine){
    const seat = mine ? null : seats.find((s) => s.remote && s.friendUserId === uid);
    if(!mine && !seat) return '';
    const star = mine ? myStar : seat.friendStar;
    if(star) return readableOnWhite(star.color);
    const tier = lvTierNum(mine ? myLevel : seat.friendLevel);
    return tier == null ? '' : TIER_INK[tier];
  }
  /* '' = 칠하지 않음(CSS 기본 — 남은 검정 · 나는 강조색) */
  function inkOf(uid){
    const m = mode();
    if(!uid || m === 'me') return '';
    const mine = uid === myCode();
    if(m === 'level') return levelInk(uid, mine);
    return mine ? '' : eachInk(uid);
  }
  function repaint(){
    if(!shownBox) return;
    const inks = new Map();
    shownBox.querySelectorAll('.cm-row[data-i]').forEach((row) => {
      const line = shownRows[+row.dataset.i];
      const name = row.querySelector('.cm-name');
      if(!line || !name) return;
      if(!inks.has(line.uid)) inks.set(line.uid, inkOf(line.uid));
      name.style.color = inks.get(line.uid);
    });
  }
  function paint(box, rows, roomSeats){ shownBox = box; shownRows = rows; seats = roomSeats; repaint(); }
  function seatsChanged(){ if(mode() === 'level') repaint(); }
  function setMine(level, star){
    if(level === myLevel && (star && star.color) === (myStar && myStar.color)) return;
    myLevel = level; myStar = star;
    seatsChanged();
  }
  function applyMenu(){
    const m = mode();
    document.querySelectorAll('.chat-nc-item').forEach((it) => { it.querySelector('.chk').textContent = it.dataset.nc === m ? '✓' : ''; });
  }
  function setMode(m){
    if(!NAME_COLOR_MODES.includes(m)) return;
    localStorage.setItem(NAME_COLOR_KEY, m);
    applyMenu();
    repaint();
  }
  return { mode, setMode, applyMenu, paint, seatsChanged, setMine };
}

const api = { createChatNameColor, eachInk, readableOnWhite, contrastOnWhite, TIER_INK, EACH_INK, NAME_COLOR_KEY };
if(typeof window !== 'undefined') window.TwChatNameColor = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
