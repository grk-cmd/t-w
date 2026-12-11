/* popup-place.js — 칩 팝업을 «피할 사각형» 을 덮지 않는 자리에 놓는 규칙(순수 함수 · DOM 없음 · 검사 sim-popup-place.js)
   지금은 😊 이모티콘 팔레트만 쓴다 — 버튼 옆에 붙이면 같은 묶음의 ▾ 상태 버튼을 덮고, 화면 아래로 넘쳐 밀어 올리면
   머리 위 레벨 바 · Lv/닉네임 이름표를 덮었다(B-1211-2).
   후보를 차례로 넣어 본다: 버튼 옆(고른 쪽) → 피할 묶음 바깥 옆 → 반대쪽 옆 → 반대쪽 바깥 → 묶음 위 → 묶음 아래.
   하나도 깨끗하지 않으면(작은 창 등) 가장 덜 덮는 후보. 모든 후보는 화면 안으로 당긴 뒤 잰다.
   classic script(window.TwPopupPlace) — status-chip.js · app.js 보다 먼저 싣는다. */
(function(){
'use strict';

const EDGE = 8;   // 화면 끝과 띄우는 거리(px) — _positionCascade · chip-side.js 와 같은 값
const GAP = 2;    // 기준과 팝업 사이(px) — _positionCascade 와 같은 값

const _clamp = (v, lo, hi) => (hi < lo ? lo : Math.max(lo, Math.min(hi, v)));
const _real = (r) => !!r && r.right > r.left && r.bottom > r.top;

/** 두 사각형이 겹치는 넓이(px²) — 맞닿기만 하면 0 */
function overlapArea(a, b){
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

/** 팝업 자리 고르기.
 *  @param {{ anchor: {left:number,top:number,right:number,bottom:number},
 *            avoid: Array<{left:number,top:number,right:number,bottom:number}>,
 *            size: { w: number, h: number }, view: { w: number, h: number }, prefer: 'right'|'left' }} a
 *    anchor — 팝업을 연 버튼(이것도 덮지 않는다) · avoid — 덮지 말 사각형(크기 0 은 숨은 것이라 뺀다)
 *  @returns {{ left: number, top: number, at: string, overlap: number }} at — 고른 후보 이름 · overlap — 덮는 넓이(0 이면 깨끗) */
function placeAvoiding(a){
  const anc = a.anchor, w = a.size.w, h = a.size.h, vw = a.view.w, vh = a.view.h;
  const avoid = [anc].concat(a.avoid || []).filter(_real);
  const u = avoid.reduce((m, r) => ({ left: Math.min(m.left, r.left), top: Math.min(m.top, r.top), right: Math.max(m.right, r.right), bottom: Math.max(m.bottom, r.bottom) }), { left: anc.left, top: anc.top, right: anc.right, bottom: anc.bottom });
  // 옆 자리 세로 — 버튼 위 끝에 맞추고, 화면 아래로 넘치면 버튼 아래 끝에 맞춰 위로 펼친다
  const sideTop = anc.top + h > vh - EDGE ? anc.bottom - h : anc.top;
  const right = [['right', anc.right + GAP, sideTop], ['right-out', u.right + GAP, sideTop]];
  const left = [['left', anc.left - GAP - w, sideTop], ['left-out', u.left - GAP - w, sideTop]];
  const cands = (a.prefer === 'left' ? left.concat(right) : right.concat(left)).concat([
    ['above', anc.left, u.top - GAP - h],
    ['below', anc.left, u.bottom + GAP],
  ]);
  let best = null;
  for(const [at, x, y] of cands){
    const l = _clamp(x, EDGE, vw - w - EDGE), t = _clamp(y, EDGE, vh - h - EDGE);
    const box = { left: l, top: t, right: l + w, bottom: t + h };
    const overlap = avoid.reduce((s, r) => s + overlapArea(box, r), 0);
    if(overlap === 0) return { left: l, top: t, at, overlap };
    if(!best || overlap < best.overlap) best = { left: l, top: t, at, overlap };
  }
  return best;
}

const api = Object.freeze({ EDGE, GAP, overlapArea, placeAvoiding });
if(typeof window !== 'undefined') window.TwPopupPlace = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
