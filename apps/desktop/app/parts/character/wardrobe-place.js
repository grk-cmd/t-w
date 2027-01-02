/* wardrobe-place.js — 🎨 꾸미기 창 · 👀 미리보기 창의 자리 규칙 · 옷장 카드 사진 구도 · 방금 입은 파츠가 보이는 구도(순수 함수 · DOM · 저장 없음)
   두 창은 한 몸이다 — 미리보기는 늘 꾸미기 창 왼쪽에 붙고, 자리 기억은 꾸미기 창 왼쪽 위 하나뿐이다.
   처음(기억 없음)에는 두 창을 묶어 화면 가운데에 둔다. 화면이 좁아 둘이 다 안 들어가면 꾸미기 창을 먼저 살리고
   미리보기는 화면 안으로만 당긴다(겹쳐도 둘 다 보이게).
   검사: checks/sim-wardrobe-place.js */
(function(){

const GAP = 8;      // 두 창 사이
const MARGIN = 8;   // 화면 가장자리

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** 저장된 자리로 쓸 수 있는 값인가 — {x, y} 둘 다 유한한 수 */
function isPos(s){ return !!s && Number.isFinite(s.x) && Number.isFinite(s.y); }

/**
 * 두 창 자리.
 * @param {{vw:number, vh:number, panel:{w:number,h:number}, preview:{w:number,h:number}, saved?:{x:number,y:number}|null}} o
 * @returns {{panel:{x:number,y:number}, preview:{x:number,y:number}}}
 */
function placeGroup(o){
  const pw = o.panel.w, ph = o.panel.h, vw = o.preview.w, vh2 = o.preview.h;
  const total = vw + GAP + pw;
  const tallest = Math.max(ph, vh2);
  let x, y;
  if(isPos(o.saved)){ x = o.saved.x; y = o.saved.y; }
  else { x = (o.vw - total) / 2 + vw + GAP; y = (o.vh - tallest) / 2; }
  /* 둘이 다 들어가면 묶음째 화면 안으로 · 아니면 꾸미기 창만 화면 안으로 */
  const minX = (o.vw >= total + MARGIN * 2) ? MARGIN + vw + GAP : MARGIN;
  x = clamp(x, minX, Math.max(minX, o.vw - pw - MARGIN));
  y = clamp(y, MARGIN, Math.max(MARGIN, o.vh - tallest - MARGIN));
  const px = Math.max(MARGIN, x - GAP - vw);
  return { panel: { x: Math.round(x), y: Math.round(y) }, preview: { x: Math.round(px), y: Math.round(y) } };
}

/**
 * 👗 옷장 카드 사진 구도 — 정면에서 몸 전체(머리 ~ 발)가 카드 안에 들어오는 카메라 거리와 잘라 낼 자리.
 * 미리보기 창의 기본 구도는 상반신 쪽으로 당겨져 있어 그대로 찍으면 다리가 잘린다.
 * @param {{size:{x:number,y:number,z:number}, fov:number, view:{w:number,h:number}, card:{w:number,h:number}}} o  size = 보이는 몸의 크기 · fov = 세로 화각(도)
 * @returns {{dist:number, crop:{x:number,y:number,w:number,h:number}}}  dist = 몸 가운데까지
 */
const SNAP_FILL = 0.86;   // 카드에서 몸이 차지하는 비율 — 런처 미리보기와 같다
function snapFrame(o){
  const k = Math.min(o.view.w / o.card.w, o.view.h / o.card.h), w = o.card.w * k, h = o.card.h * k;
  const need = Math.max(o.size.y, o.size.x * o.card.h / o.card.w, 0.2) / SNAP_FILL;   // 카드 세로에 담을 길이
  const dist = need * (o.view.h / h) / (2 * Math.tan(o.fov * Math.PI / 360)) + o.size.z / 2;   // 가까운 앞면 기준
  return { dist, crop: { x: (o.view.w - w) / 2, y: (o.view.h - h) / 2, w, h } };
}

/**
 * 👀 방금 입은 파츠가 미리보기에 다 들어오는 구도 — 이미 다 보이면 null(사용자가 맞춘 구도를 안 건드린다).
 * 보이던 세로 범위는 남기고 파츠 쪽으로 넓힌다. 거리 상한에 걸리면 파츠를 가운데에 둔다. 각도(pitch)는 안 바꾼다.
 * 꼭짓점은 카메라가 보는 지점 기준 { r: 오른쪽, u: 위, d: 카메라 쪽 } — 모두 카메라 축.
 * @param {{pts:{r:number,u:number,d:number}[], dist:number, maxDist:number, fov:number, aspect:number, pitch:number}} o  dist = 보는 지점까지 · fov = 세로 화각(도)
 * @returns {{dist:number, lift:number}|null}  lift = 보는 지점을 올릴 월드 높이(음수 = 아래)
 */
const PART_PAD = 1.06;   // 파츠 둘레 여백
function partFrame(o){
  const t = Math.tan(o.fov * Math.PI / 360), cp = Math.cos(o.pitch), sp = Math.sin(o.pitch);
  let dist = o.dist, lift = 0;
  /* 파츠가 보는 지점의 평면에서 차지하는 범위 — 카메라에 가까운 점일수록 크게 보인다 */
  const span = () => {
    let lo = Infinity, hi = -Infinity, side = 0;
    o.pts.forEach(p => {
      const k = dist / Math.max(dist - (p.d - lift * sp), dist * 0.05), u = (p.u - lift * cp) * k;
      lo = Math.min(lo, u); hi = Math.max(hi, u); side = Math.max(side, Math.abs(p.r) * k);
    });
    return { lo, hi, side: side / o.aspect };
  };
  const fits = (s) => { const h = dist * t; return s.lo >= -h && s.hi <= h && s.side <= h; };
  let s = span();
  if(!o.pts.length || fits(s)) return null;
  for(let i = 0; i < 12 && !fits(s); i++){   // 물러나면 원근이 달라져 몇 번 다시 잰다
    const h = dist * t, pad = (s.hi - s.lo) * (PART_PAD - 1);
    const top = Math.max(h, s.hi + pad), bottom = Math.min(-h, s.lo - pad);
    const want = Math.max((top - bottom) / 2, s.side * PART_PAD) / t;
    const over = want > o.maxDist;
    lift += (over ? (s.lo + s.hi) / 2 : (top + bottom) / 2) / cp;
    dist = Math.min(want, o.maxDist);
    if(over) break;
    s = span();
  }
  return { dist, lift };
}

const api = { GAP, MARGIN, isPos, placeGroup, snapFrame, partFrame };
if(typeof window !== 'undefined') window.TwWardrobePlace = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
