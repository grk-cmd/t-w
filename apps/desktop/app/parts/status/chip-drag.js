/* chip-drag.js — 📌 따로 두기에서 캐릭터 메뉴 버튼 묶음(#myChipGroup)을 끌어 옮기기 (검사 sim-chip-drag.js)
   규칙(끌기 문턱 · 비율 · 화면 안으로)은 shared/chip-side.js — 여기는 마우스 처리만.
   · 따로 두기일 때만, 왼쪽 단추로 묶음 아무 곳을 눌러 DRAG_MIN 이상 끌어야 옮긴다. 덜 움직이고 놓으면 보통 클릭이다.
   · 옮긴 뒤 따라오는 click 한 번은 먹는다(끌고 놓은 단추가 메뉴를 열지 않게). 그 표시는 다음 mousedown 에서 버린다.
   · 끄는 동안은 자리를 기억만 하고 놓을 때 저장한다. 묶음 안 그림 끌기(dragstart)는 막는다(그림이 끌리면 mousemove 가 끊긴다).
   ⚠️ 클릭 통과 창이라 빨리 끌면 커서가 잠깐 칩 밖으로 나가 mouseup 이 뒤 창으로 샐 수 있다 —
      다음 mousemove 의 buttons 가 0 이면 놓은 것으로 끝낸다. 끄는 동안은 active() 가 desktop-run 의 끌기 표시로 들어가 통과로 바꾸지 않는다.
   deps: chipSide(shared/chip-side.js 의 createChipSide) · doc · win(innerWidth · innerHeight · addEventListener)
   내놓는 것: active()(desktop-run 의 끌기 표시 · 창 위치 초기화는 설정 창이 chipSide.setFreePos(null) 로 한다)
   classic script(window.TwChipDrag) — app.js 보다 먼저 싣는다. */
(function(){
'use strict';

/** @param {{ chipSide: any, doc: Document, win: Window }} deps */
function createChipDrag(deps){
  const chipSide = deps.chipSide;
  const doc = deps.doc;
  const win = deps.win;
  let press = null;     // { x, y, left, top, moved } — 눌러서 아직 놓지 않음
  let eatClick = false;

  function end(){
    if(press && press.moved){
      const p = chipSide.freePos();
      if(p) chipSide.setFreePos(p, true);
      eatClick = true;
    }
    press = null;
  }

  function onDown(e){
    eatClick = false;   // 뒤 창에서 놓아 click 이 안 왔으면 남은 표시를 다음 누르기에서 버린다(진짜 클릭은 늘 mousedown 이 먼저)
    if(e.button !== 0 || !chipSide.free()) return;
    const group = doc.getElementById('myChipGroup');
    if(!group || !group.contains(e.target)) return;   // 열린 메뉴 · 이모티콘 상자 안은 끌지 않는다
    const chip = doc.getElementById('myStatusChip');
    if(!chip) return;
    const r = chip.getBoundingClientRect();
    press = { x: e.clientX, y: e.clientY, left: r.left, top: r.top, w: r.width, h: r.height, moved: false };
  }

  function onMove(e){
    if(!press) return;
    if(e.buttons === 0){ end(); return; }
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if(!press.moved && !chipSide.dragStarted(dx, dy)) return;
    press.moved = true;
    const vw = win.innerWidth, vh = win.innerHeight;
    const raw = chipSide.toRatio(press.left + dx, press.top + dy, vw, vh);
    if(!raw) return;
    const f = chipSide.placeFree({ pos: raw, chipW: press.w, chipH: press.h, viewW: vw, viewH: vh });
    chipSide.setFreePos(chipSide.toRatio(f.left, f.top, vw, vh), false);
    const chip = doc.getElementById('myStatusChip');
    if(chip){ chip.style.left = f.left + 'px'; chip.style.top = f.top + 'px'; }   // 다음 프레임을 기다리지 않는다 — 커서가 칩 위에 남아야 클릭을 받는다
  }

  /* 묶음 안 그림(💬 아이콘 img)을 누르면 크로미움이 몇 px 안에 그림 끌기를 시작해 mousemove 가 끊긴다 — 따로 두기에선 막는다 */
  function onDragStart(e){
    if(!chipSide.free()) return;
    const group = doc.getElementById('myChipGroup');
    if(group && group.contains(e.target)) e.preventDefault();
  }

  function onClick(e){
    if(!eatClick) return;
    eatClick = false;
    e.stopPropagation(); e.preventDefault();
  }

  win.addEventListener('mousedown', onDown, true);
  win.addEventListener('mousemove', onMove, true);
  win.addEventListener('mouseup', () => { if(press) end(); }, true);
  win.addEventListener('click', onClick, true);
  win.addEventListener('dragstart', onDragStart, true);

  return { active: () => !!(press && press.moved) };
}

const api = Object.freeze({ createChipDrag });
if(typeof window !== 'undefined') window.TwChipDrag = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
