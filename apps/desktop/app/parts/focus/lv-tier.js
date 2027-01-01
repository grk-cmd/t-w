/* lv-tier.js — 🏅 레벨 티어 — 경계값 · 배지 · 바 색
   app.js «🏅 레벨 티어 — 경계값 · 배지 · 바 색» 구역 본문을 그대로 옮긴 모듈이다(앱 FSD 48번 — docs/APP_FSD_MAP.md).
   동작은 옮기기 전과 같다.
   ★ 아래 본문은 app.js 에 있던 글 그대로다(들여쓰기도). 바뀐 줄은 0줄 —
     바꾼 이름 없음.
     받을 이름 · 바꿀 자리는 파서(typescript)로 골랐다 — 주석 · 글자 · 속성 이름은 그대로.
   ★ app.js 함수 0개는 화살표로 받는다(나중에 선언된 함수도 부를 때 찾는다).
   ★ 밖에서 부르는 이름: lvBadgeParts · fillLvBadge · lvBadgeEl(레벨 배지 — 레벨을 적는 목록은 모두 이것으로 그린다) · lvStarStr(회차 별 글자) · lvTierNum(채팅 이름 색) · _starPaint · npStarFill · lvBadgeClass · lvBarClass · lvStarBadgeClass · lvStarBarClass — app.js 는 lvTierMod.이름 으로 부른다.
   ⚠️ document · window · firebaseAPI · localStorage 등 브라우저 · 다른 모듈 전역은 예전처럼 전역 이름으로 쓴다(app.js 앞에 싣는 classic script).
   ⚠️ 전역 이름은 TwLvTier — 크로미움 내장 전역과 겹치지 않게 Tw 접두사(#103).
   검사: checks/sim-lv-tier.js */
(function(){

function createLvTier(deps){

const LV_TIERS = [[20,1],[40,2],[60,3],[80,4],[100,5],[130,6],
                  [200,7],[300,8],[400,9],[600,10],[998,11],[Infinity,12]];
/* 레벨 → 티어 번호. 모르는 레벨(null · 1 아래 · 숫자 아님)은 null — 1티어로 치지 않는다(색 없는 중립 · 부르는 쪽이 클래스를 비운다) */
function lvTierNum(lv){
  const n = parseInt(lv, 10);
  if(!(n >= 1)) return null;
  for(let i = 0; i < LV_TIERS.length; i++) if(n <= LV_TIERS[i][0]) return LV_TIERS[i][1];
  return LV_TIERS[LV_TIERS.length - 1][1];
}
/* 배지(.mh-flv)에 붙일 클래스 덩어리 — 'mh-flv' 는 뺀 나머지. */
function lvBadgeClass(lv){
  const t = lvTierNum(lv);
  if(t == null) return '';
  const n = parseInt(lv, 10);
  return 't' + t + (n >= 81 ? ' shine' : '') + (t >= 7 ? ' lvx' : '');
}
/* 경험치 바(.seat-exp)에 붙일 클래스 덩어리 — 배지와 **같은 표**를 읽으므로 색이 어긋날 수 없다. */
function lvBarClass(lv){
  const t = lvTierNum(lv);
  if(t == null) return '';   // 남의 레벨을 모름(칸 수만 앎) — 티어 색 없이
  return 't' + t + (t >= 7 ? ' lvx' : '') + (t >= 8 ? ' lvglow' : '');
}
/* 🌟 회차(999시간을 한 바퀴 채운 뒤) — 티어 자리에 lv-star 가 들어간다 (CHECKS 개정 70).
   ★ 표식은 그대로 둘뿐이다(lvx 흐름 · lvglow 바 발광). 회차 전용 표식을 새로 만들지 않는다.
   ★ 배지에는 shine 을 안 붙인다 — 번쩍임은 이름표 별에서만(목록에 여러 줄이 서는 자리 · handoff §3 «두 자리가 뒤집힌다»).
   ★ star = { cyc: 회차, lv: 이번 바퀴 레벨, color: 팔레트 색 } | null. 만드는 곳은 myFocusShow(나) · starFromRemote(남) 둘뿐. */
function lvStarBadgeClass(){ return 'lv-star lvx'; }
function lvStarBarClass(){ return 'lv-star lvx lvglow'; }
/* --pre-c 칠하기 — 회차면 얹고 아니면 걷는다(요소를 재활용하므로 걷는 쪽이 꼭 필요하다).
   ⚠️ 좌석의 이름표와 바는 #seatLabelsLayer 의 **형제**라 좌석마다 공통 조상 요소가 없다(레이어는 전 좌석 공용).
     그래서 «색 하나를 두 곳에 칠하지 않는다» 는 원칙을 «값 하나(star.color)를 이 함수 하나로 칠한다» 로 지킨다. */
function _starPaint(el, star){
  if(!el) return;
  if(star && star.color) el.style.setProperty('--pre-c', star.color);
  else el.style.removeProperty('--pre-c');
}

/* 회차 → 별 문자열. ☆ = 1회 · ★ = 2회(반 칸 둘이 한 칸). 1:☆ 2:★ 3:☆★ 4:★★ …
   ☆ 는 홀수일 때만 맨 앞에 하나 — 앞머리만 보면 홀짝이 읽힌다. 6글자를 넘으면(13회차부터) «★×13» 으로 접는다
   (안 접으면 이름표가 옆 캐릭터와 겹친다). 0 이하는 빈 문자열. */
function lvStarStr(n){
  n = Math.max(0, Math.floor(Number(n) || 0));
  if(!n) return '';
  const s = '\u2606'.repeat(n % 2) + '\u2605'.repeat(Math.floor(n / 2));
  return s.length > 6 ? '\u2605\u00d7' + n : s;
}
/* 레벨 배지에 적을 것 — 회차면 별 + 이번 바퀴 레벨(누적 레벨은 999 에서 멈춘다), 아니면 Lv + 레벨.
   레벨을 모르면(없음 · 0 · 글자) null — 배지를 그리지 않는다(Lv.1 로 오해되지 않게). */
function lvBadgeParts(lv, star){
  if(star) return { cls: 'mh-flv ' + lvStarBadgeClass(), preCls: 'pre', pre: lvStarStr(star.cyc), num: star.lv, color: star.color };
  const n = parseInt(lv, 10);
  if(!(n >= 1)) return null;
  return { cls: 'mh-flv ' + lvBadgeClass(n), preCls: 'lvp', pre: 'Lv', num: n, color: null };
}
function fillLvBadge(el, lv, star){
  if(!el) return;
  const p = lvBadgeParts(lv, star);
  el.textContent = '';
  el.className = p ? p.cls : '';
  _starPaint(el, star);
  if(!p) return;
  const pre = document.createElement('i');
  pre.className = p.preCls;
  pre.textContent = p.pre;
  el.appendChild(pre);
  el.appendChild(document.createTextNode(String(p.num)));
}
/* 새 배지 요소 — 레벨을 모르면 null. star 는 부르는 쪽이 넘긴다(이 파일이 focus-level.js 를 부르면 모듈 순환이 생긴다) */
function lvBadgeEl(lv, star){
  if(!lvBadgeParts(lv, star)) return null;
  const el = document.createElement('span');
  fillLvBadge(el, lv, star);
  return el;
}

/* 이름표 회차 별 칸 채우기 — 좌석 이름표 · [내 정보] 미리보기가 같이 부른다.
   반짝임을 다시 칠하기 없이 움직이려고 같은 별 글자를 겹으로 그린다(CSS .np-star 머리말). 겹은 data-s(::before 글자)와
   빈 창 하나(.np-sw)라 글(textContent)은 별 문자열 그대로다. */
function npStarFill(el, str){
  if(!el) return;
  const s = String(str == null ? '' : str);
  el.textContent = s;
  el.setAttribute('data-s', s);
  const sw = document.createElement('span');
  sw.className = 'np-sw';
  sw.setAttribute('data-s', s);
  sw.setAttribute('aria-hidden', 'true');
  el.appendChild(sw);
}

return {
  lvBadgeParts,
  fillLvBadge,
  lvBadgeEl,
  lvStarStr,
  lvTierNum,
  _starPaint,
  npStarFill,
  lvBadgeClass,
  lvBarClass,
  lvStarBadgeClass,
  lvStarBarClass,
};
}

const api = { createLvTier };
if(typeof window !== 'undefined') window.TwLvTier = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
