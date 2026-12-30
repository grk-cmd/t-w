/* seat-layout.js — 🪑 좌석 줄 배치 — 책상 폭을 재서 좌석마다 자리(targetX)를 잡고 줄 가운데 · 폭을 카메라에 넘긴다
   책임: 좌석 줄 자리 계산 하나 — 평준화 반영 → 맨 오른쪽 · 왼쪽 고정 → 이동 오프셋 다시 검사 → 책상(작거나 없으면 · 🚫 «책상 없음» 이면 캐릭터 몸 + 여유)과 책상 사이 여백을 일정하게 targetX → 줄 가운데 · 폭을 캐시하고 카메라 모듈에 넘김.
   받는 deps: seats(값) · _rideBottom(ride-chain.js) · syncSeatEqualize · renderSeatTabs · clampDeskPan · seatDeskHalfWidth · measureCharBox(함수) · roomSeatMode · deskPanX/Y · SPACING · MULTIPLAYER_SPACING · seatCameraMod(읽는 함수) · setDeskPanX/Y · setCachedRowCenter/Span(쓰는 함수).
   내보내는 것: layoutAndNotify() — app.js 의 layoutSeats() 가 부른다(layoutSeatRow() 뒤에 onLaidOut 알림) · onLaidOut(fn) — 배치 뒤 할 일 걸기 · layoutSeatRow() — 계산만 · seatHalfWidth(s) — 좌석 반폭(같은 규칙 · 평준화 가두기가 받는다) · slotIndexAt(x, seat) — 책상 끌기가 그 좌석을 넣을 번호(칸마다 설 자리를 셈해 x 에서 가장 가까운 칸).
   ⚠️ app.js 에 같은 이름의 얇은 layoutSeats() 를 남겨 둔다 — 모든 부르는 곳 · 다른 모듈 deps 가 그 이름을 본다. 데스크탑 창 크기 맞춤은 onLaidOut 에 건다.
   app.js «🪑 좌석 배치(layoutSeats) · 카메라 · 도트 텍스처 필터» 구역의 layoutSeats 본문을 그대로 옮겼다(구역 떼기 C · w1). 동작은 옮기기 전과 같다.
   ★ 아래 본문은 app.js 에 있던 글 그대로다(들여쓰기도 · 함수 이름만 layoutSeats → layoutSeatRow · 옛 이야기형 주석은 «왜 · 함정» 으로 줄임). 바뀐 코드 줄은 6줄 — rideBenchMod._rideBottom 을 _rideBottom(ride-chain.js 를 deps 로 — 올라타기 모듈과 순환을 안 만들게)으로 부르고,
     MULTIPLAYER_SPACING · SPACING · deskPanX · deskPanY · roomSeatMode · seatCameraMod 를 이름() 으로 읽는다(모듈을 만드는 줄보다 뒤에 선언되거나 app.js 가 다시 대입하는 값이라 읽는 함수로 받는다). 대입은 setCachedRowCenter · setCachedRowSpan · setDeskPanX · setDeskPanY(…).
     받을 이름 · 바꿀 자리는 파서(typescript)로 골랐다 — 주석 · 글자 · 속성 이름은 그대로.
   ★ app.js 함수 4개는 화살표로 받는다(나중에 선언된 함수도 부를 때 찾는다).
   ★ 밖에서 부르는 이름: layoutAndNotify · onLaidOut · seatHalfWidth · slotIndexAt — app.js 는 seatLayoutMod.이름 으로 부른다.
   ⚠️ document · window · firebaseAPI · localStorage 등 브라우저 · 다른 모듈 전역은 예전처럼 전역 이름으로 쓴다(app.js 앞에 싣는 classic script).
   ⚠️ 전역 이름은 TwSeatLayout — 크로미움 내장 전역과 겹치지 않게 Tw 접두사(#103).
   검사: checks/sim-seat-layout.js */
(function(){

function createSeatLayout(deps){
const MULTIPLAYER_SPACING = deps.MULTIPLAYER_SPACING;   // 읽는 함수
const SPACING = deps.SPACING;   // 읽는 함수
const _rideBottom = deps._rideBottom;
const clampDeskPan = deps.clampDeskPan;
const deskPanX = deps.deskPanX;   // 읽는 함수
const deskPanY = deps.deskPanY;   // 읽는 함수
const renderSeatTabs = deps.renderSeatTabs;
const roomSeatMode = deps.roomSeatMode;   // 읽는 함수
const seatCameraMod = deps.seatCameraMod;   // 읽는 함수
const seatDeskHalfWidth = deps.seatDeskHalfWidth;
const seats = deps.seats;
const syncSeatEqualize = deps.syncSeatEqualize;
const setCachedRowCenter = deps.setCachedRowCenter;   // 쓰는 함수
const setCachedRowSpan = deps.setCachedRowSpan;   // 쓰는 함수
const setDeskPanX = deps.setDeskPanX;   // 쓰는 함수
const setDeskPanY = deps.setDeskPanY;   // 쓰는 함수
const measureCharBox = deps.measureCharBox;   // 캐릭터 몸 박스(파츠 제외 · 월드 좌표) — character/char-measure.js
const ROW_SPAN_MIN = 1.2;   // 카메라 줌용 줄 폭 하한 — 혼자일 때도 이만큼은 비춘다
/* 🧍 자리 반폭 = 책상 반폭과 «캐릭터 몸 반폭 + 여유» 중 넓은 쪽 — 책상이 작거나 없는 좌석의 캐릭터가 옆 책상과 겹치지 않게.
   책상 있는 좌석은 책상이 더 넓어 지금과 같다. 여유는 기본 책상 반폭(0.85)보다 훨씬 작게 — 살짝만 띄운다. */
const BODY_ROOM = 0.15;
/* 몸 폭은 앉은 자세(rig 가로 0 · 기울기 0)로 잰다 — 날아가기 · 끌기 · 흔들기는 rig 만 옮기고 돌려서,
   그 자세로 재면 몸 폭이 날아간 거리만큼 커져 카메라가 멀어지고 모두 작아진다(B-1104-9). 재고 바로 되돌린다(그리기 전이라 화면엔 안 보인다). */
function measureAtRest(s){
  const rig = s.rig;
  if(!rig) return measureCharBox(s.gltfRoot);
  const px = rig.position.x, rz = rig.rotation.z;
  rig.position.x = 0; rig.rotation.z = 0; rig.updateMatrixWorld(true);
  try{ return measureCharBox(s.gltfRoot); }
  finally{ rig.position.x = px; rig.rotation.z = rz; rig.updateMatrixWorld(true); }
}
function seatBodyHalfWidth(s){
  if(!s || !s.gltfRoot) return 0;
  const b = measureAtRest(s);
  if(!b || b.isEmpty()) return 0;
  const cx = s.group ? s.group.position.x : 0;
  return Math.max(Math.abs(b.max.x - cx), Math.abs(b.min.x - cx));
}
function seatRoomHalf(deskHalf, bodyHalf){ return Math.max(deskHalf, bodyHalf > 0 ? bodyHalf + BODY_ROOM : 0); }
/* 🚫 «책상 없음» 좌석(desk.userData.noDesk — desk-visual.js hideDeskBody)은 책상 폭을 안 센다 — 잴 몸체가 없으면 seatDeskHalfWidth 가
   기본 책상 폭(0.85)을 돌려줘서 동물 몸보다 훨씬 넓은 빈자리가 생긴다. 몸을 아직 못 쟀으면 옛 값 그대로. */
function seatDeskHalf(s, forZoom, bodyHalf){
  if(bodyHalf > 0 && s && s.desk && s.desk.userData && s.desk.userData.noDesk) return 0;
  return seatDeskHalfWidth(s, forZoom);
}
/* 좌석 하나가 차지하는 반폭 — 줄 배치와 같은 규칙(책상 · 책상 없음 · 몸 폭). 평준화 가두기(character/seat-eq-clamp.js)가 같은 자리를 보게 deps 로 받는다.
   몸 반폭은 마지막 줄 배치에서 잰 값을 쓴다(가두기는 500ms 마다 돈다 — 그때마다 몸을 다시 재지 않게) · 아직 안 쟀으면 지금 잰다. 줌 상한은 안 건다. */
const _bodyHalfMemo = new WeakMap();
function seatHalfWidth(s){
  const body = _bodyHalfMemo.has(s) ? _bodyHalfMemo.get(s) : seatBodyHalfWidth(s);
  return seatRoomHalf(seatDeskHalf(s, false, body), body);
}
/* 줄 배치 규칙 한 벌 — layoutSeatRow(실제 자리)와 slotIndexAt(끌기 — 넣으면 설 자리)가 같이 쓴다.
   ⚠️ 두 곳이 따로 셈하면 한쪽만 고쳤을 때 끌기가 두 칸을 오가며 떨린다.
   반폭은 [0번 자리 · 1번부터] 두 값 — 옛 map 이 번호를 forZoom 으로 넘겨 1번부터 줌 상한이 걸리는 지금 동작 그대로(sim-seat-layout 4절). */
const _halfMemo = new WeakMap();   // 마지막 줄 배치에서 잰 반폭 — 끌기 중 pointermove 마다 책상을 다시 재지 않게
function measureRowHalf(s, body){
  return [seatRoomHalf(seatDeskHalf(s, false, body), body), seatRoomHalf(seatDeskHalf(s, true, body), body)];
}
function rowHalf(s, i){
  let v = _halfMemo.get(s);
  if(!v){ v = measureRowHalf(s, _bodyHalfMemo.has(s) ? _bodyHalfMemo.get(s) : seatBodyHalfWidth(s)); _halfMemo.set(s, v); }
  return v[i ? 1 : 0];
}
function rowSpacing(){ return seats.some(s=>s.remote) ? MULTIPLAYER_SPACING() : SPACING(); }   // 실제 친구가 있으면(멀티모드) 그쪽 간격
/* row 순서대로 좌석 x — 0번(맨 오른쪽)이 0, 다음은 «앞 자리 − (앞 반폭 + 간격 + 내 반폭)». 올라탄 좌석은 자리가 없어 건너뛴다(Map 에 없음).
   «맨 왼쪽 고정» 이면 맨 왼쪽 자리가 0 — 고정한 자리의 x 가 바뀌면 사람이 오갈 때마다 내가 옆으로 미끄러져 보인다. */
function rowTargets(row, spacing){
  const out = new Map();
  let prevX = 0, prevH = 0, first = true;
  row.forEach((s, i)=>{
    if(s.ridingOn) return;
    const h = rowHalf(s, i);
    const tx = first ? 0 : prevX - (prevH + spacing + h);
    out.set(s, tx); first = false; prevX = tx; prevH = h;
  });
  if(TwSeatPin.activeMode(roomSeatMode(), row) === TwSeatPin.LEFT) out.forEach((x, s)=>out.set(s, x - prevX));
  return out;
}
/* 책상을 끌어 자리 바꾸기 — 끄는 좌석을 seats 몇 번에 넣을지(빼고 다시 넣는 splice 번호).
   끄는 좌석을 뺀 나머지 순서는 끄는 동안 그대로라, 칸 k 마다 «k 번에 넣으면 설 자리» 를 rowTargets 로 내고 x 에서 가장 가까운 칸을 고른다
   — 답이 x 로만 정해져 왔다갔다하지 않는다.
   ⚠️ 지금 targetX 중 가장 가까운 것을 고르면 안 된다: 폭이 다른 책상이 섞이면 옮길 때마다 다른 자리들도 움직여 두 칸을 끝없이 오간다.
   ⚠️ 간격으로 나누면 안 된다: 한 칸 너비는 책상마다 다르고 간격은 음수도 된다(나누면 끄는 방향이 뒤집힌다). */
function slotIndexAt(x, dragSeat){
  if(!dragSeat || seats.indexOf(dragSeat) < 0) return 0;
  const rest = seats.filter(s=>s!==dragSeat);
  const spacing = rowSpacing();
  let best = 0, bestD = Infinity;
  for(let k = 0; k <= rest.length; k++){
    const at = rowTargets(rest.slice(0, k).concat([dragSeat], rest.slice(k)), spacing).get(dragSeat);
    if(at === undefined) continue;
    const d = Math.abs(at - x);
    if(d < bestD){ bestD = d; best = k; }
  }
  return best;
}
function layoutSeatRow(){
  /* 🪑 좌석 간격·카메라 줌은 바로 아래에서 **책상 폭을 실측**한다. 평준화로 책상이 커지거나
     작아졌다면 그 전에 반영돼 있어야 간격이 한 박자 늦지 않는다. 바뀐 좌석이 없으면 숫자 비교뿐이다. */
  syncSeatEqualize();
  // 🪑 고정이면 방에서 나를 0번(맨 오른쪽) · 마지막 번호(맨 왼쪽)로 — 다른 사람이 들어온 뒤에도(seat-pin.js)
  if(window.TwSeatPin && TwSeatPin.pinFirst(seats, roomSeatMode())) renderSeatTabs();
  // ★ 인원이 바뀔 때마다 이동 오프셋을 안전 범위로 다시 당긴다 — 구석에 걸어 둔 채 인원이 늘면 화면 밖으로 밀린다.
  { const _c = clampDeskPan(deskPanX(), deskPanY()); setDeskPanX(_c.x); setDeskPanY(_c.y); }
  // ★ SPACING · MULTIPLAYER_SPACING 은 «책상과 책상 사이 여백» — 책상 반폭을 실측해 크기가 달라도 여백이 일정하다.
  /* 🐾 남의 머리에 올라탄 좌석(탑 사슬 전체)은 자리 계산에서 뺀다 — 숨긴 책상이 기본 폭 0.85 로 빈자리를 잡지 않게.
     실제 위치는 _positionRideSeat 이 매 프레임 덮어쓴다.
     ⚠️ seats 배열의 순서 · 내용은 건드리지 않는다(좌석 탭 · 슬롯 드래그가 인덱스를 쓴다). 카메라 줌도 같은 placed 목록을 본다. */
  seats.forEach(s=>{
    const body = seatBodyHalfWidth(s);
    _bodyHalfMemo.set(s, body); _halfMemo.set(s, measureRowHalf(s, body));   // 배치마다 새로 잰다 — 끌기 · 가두기는 이 값을 다시 쓴다
  });
  const placed = seats.filter(s=>!s.ridingOn);
  const tx = rowTargets(seats, rowSpacing());
  placed.forEach(s=>{ s.targetX = tx.get(s); });
  /* 올라탄 좌석에는 자기 탑 바닥의 자리를 그대로 물려준다 — 옛 값이 남으면
     _positionRideSeat 의 UI 앵커(host.targetX 를 읽는다)가 엉뚱한 자리를 가리킨다. */
  seats.forEach(s=>{ if(s.ridingOn){ const b=_rideBottom(s); s.targetX = (b && b.targetX) || 0; } });
  const xs = placed.map(s=>s.targetX);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const rowCenter = (minX+maxX)/2;
  const leftIdx = xs.indexOf(minX), rightIdx = xs.indexOf(maxX);
  const halfWidthsForZoom = placed.map(s=>rowHalf(s, 1));   // 카메라 줌은 상한선 적용된 값 사용(유난히 큰 책상 하나가 전체를 과하게 줌아웃시키지 않게)
  const rowSpan = Math.max(ROW_SPAN_MIN, (maxX-minX) + halfWidthsForZoom[leftIdx] + halfWidthsForZoom[rightIdx]);   // 카메라 줌 계산용 전체 폭(책상 폭까지 포함)
  setCachedRowCenter(rowCenter); setCachedRowSpan(rowSpan);   // 다음번 updateCameraOnly()가 재사용할 수 있게 캐시
  seatCameraMod().applyCameraAndCanvas(rowCenter, rowSpan, rowPin(placed, minX, maxX));
}
/* 고정이면 카메라에 줄 양 끝(고정한 자리 x = 0 기준 · 책상 폭까지) — far 늘어나는 쪽 · near 고정한 쪽. 고정이 아니면 null(줄 가운데를 본다) */
function rowPin(placed, minX, maxX){
  const mode = TwSeatPin.activeMode(roomSeatMode(), seats);
  if(mode === TwSeatPin.ROW) return null;
  const leftEnd = minX - rowHalf(placed[placed.length - 1], 0), rightEnd = maxX + rowHalf(placed[0], 0);
  return mode === TwSeatPin.RIGHT ? { mode, far: leftEnd, near: rightEnd } : { mode, far: rightEnd, near: leftEnd };
}

/* 좌석을 배치한 뒤 위층이 할 일(데스크탑 창 크기 맞춤 등)은 알림으로 건다 — 옛 «layoutSeats 를 감싸 다시 대입» 을 갚는다(F4).
   layoutSeatRow 가 일찍 끝나도 알림은 부른 횟수만큼 간다(옛 감싸개와 같다). 거는 차례대로 부른다. */
const laidOutFns = [];
function onLaidOut(fn){ laidOutFns.push(fn); }
function layoutAndNotify(){ layoutSeatRow(); laidOutFns.forEach(fn=>fn()); }

return {
  layoutSeatRow,
  layoutAndNotify,
  onLaidOut,
  seatHalfWidth,
  slotIndexAt,
};
}

const api = { createSeatLayout };
if(typeof window !== 'undefined') window.TwSeatLayout = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
