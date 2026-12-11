/* seat-pin.js — 🪑 방에서 내 자리 «맨 오른쪽 · 맨 왼쪽 고정» (설정 › 캐릭터 «방에서 내 자리» · 검사 sim-seat-pin.js)
   ・줄 안에 함께(row · 기본) — 예전 그대로. 책상을 끌어 나를 포함해 누구든 자리를 바꿀 수 있다.
   ・맨 오른쪽 고정(right) — 방(다른 사람이 있을 때)에서 나는 늘 seats 0번(줄 맨 오른쪽).
   ・맨 왼쪽 고정(left) — 같은 조건에서 나는 늘 seats 마지막 번호(줄 맨 왼쪽).
     고정이면 내 책상은 끌어도 안 옮겨지고, 남의 책상은 내 자리로 못 들어온다.
   [왜 배열을 옮기나] layoutSeats 는 seats 순서대로 0번을 맨 오른쪽에 놓고, 책상 끌기도 같은 순서로 자리를 계산한다.
     자리 계산에서만 나를 옮기면 끌기 자리와 화면 자리가 어긋난다 — 그래서 배열에서 고정 자리로 옮기고, 끌기가 그 자리를 지킨다.
   ⚠️ 카메라 · 크기는 건드리지 않는다(되돌린 #58 의 자동 맞춤 · 휠 · 띠는 넣지 않음). 내 화면에서만 — 서버에 안 쓴다. */
(function(){
'use strict';

const MODE_KEY = 'tw.roomSeatMode';
const ROW = 'row', RIGHT = 'right', LEFT = 'left';
/* 버튼을 누를 때마다 도는 차례 · 버튼 글 */
const ORDER = [ROW, RIGHT, LEFT];
const LABELS = { [ROW]: '줄 안에 함께', [RIGHT]: '맨 오른쪽 고정', [LEFT]: '맨 왼쪽 고정' };

const norm = (v) => (ORDER.indexOf(v) >= 0 ? v : ROW);
function loadMode(ls){ try{ return norm(ls.getItem(MODE_KEY)); }catch(_){ return ROW; } }
function saveMode(ls, mode){ try{ ls.setItem(MODE_KEY, norm(mode)); }catch(_){} }
/* 지금 고정이 걸리는가 — 고정 모드이고 방에 다른 사람이 있을 때만(혼자 · 자리 추가만 있으면 예전 그대로) */
function pinned(mode, seats){ return (mode === RIGHT || mode === LEFT) && (seats || []).some(s => s && s.remote); }
/* 고정 자리 번호 — 오른쪽은 0번, 왼쪽은 마지막 번호 */
const pinIndex = (mode, seats) => (mode === LEFT ? seats.length - 1 : 0);
/* 고를 때 · 다른 사람이 들어왔을 때 — 내가 고정 자리에 없으면 옮긴다(나머지 순서는 그대로). 옮겼으면 true(부르는 쪽이 좌석 탭을 다시 그린다). */
function pinFirst(seats, mode){
  if(!pinned(mode, seats)) return false;
  const i = seats.findIndex(s => s && s.isMe);
  const at = pinIndex(mode, seats);
  if(i < 0 || i === at) return false;
  const me = seats.splice(i, 1)[0];
  if(mode === LEFT) seats.push(me); else seats.unshift(me);
  return true;
}
/* 책상 끌기로 정한 새 자리(idx — 끄는 책상을 뺀 뒤 넣을 번호)를 고정에 맞춘다 — 내 책상은 제자리, 남의 책상은 내 자리 바로 안쪽 */
function dragIndex(idx, seat, seats, mode){
  if(!pinned(mode, seats)) return idx;
  if(seat && seat.isMe) return seats.indexOf(seat);
  const at = pinIndex(mode, seats);
  if(idx !== at) return idx;
  return mode === LEFT ? at - 1 : 1;
}
const label = (mode) => LABELS[norm(mode)];
const next = (mode) => ORDER[(ORDER.indexOf(norm(mode)) + 1) % ORDER.length];
/* 버튼을 «켜짐» 색으로 — 고정이 하나라도 골라져 있으면 */
const isPinMode = (mode) => norm(mode) !== ROW;

const api = { MODE_KEY, ROW, RIGHT, LEFT, loadMode, saveMode, pinned, pinFirst, dragIndex, label, next, isPinMode };
if(typeof window !== 'undefined') window.TwSeatPin = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
