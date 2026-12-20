/* chip-side.js — 실행 화면 캐릭터 메뉴 버튼 묶음(#myStatusChip) 자리 규칙 (검사 sim-chip-side.js)
   고르는 값(이 PC 설정):
   · tw.chipSide 모양 — auto(처음 값) · under(가로메뉴 · 이름표 아래) · right · left(세로메뉴 · 캐릭터 오른쪽 · 왼쪽에 세로로 쌓음).
     auto 는 이름표 아래에 들어갈 자리가 없을 때(작업표시줄 근처)만 세로(오른쪽)로 바꾼다.
   · tw.chipFree 따로 두기('1') — 켜면 메뉴가 캐릭터를 따라가지 않고 tw.chipFreePos(창 크기에 대한 비율 {x, y})에 머문다.
     모양(가로 · 세로)은 그대로 쓰고, auto 와는 같이 켜지 않는다(따로 두기를 켜면 auto 는 가로가 된다).
   설정 창의 단추 넷(자동 · 가로메뉴 · 세로메뉴 · 따로 두기)이 누르는 규칙은 press 한 곳(pick).
   설정 창 · 칩 배치 · 칩 끌기가 같이 읽어서 맨 아래(shared)에 둔다 — 상태칩 모듈에 두면 «설정 창 → 상태칩» 순환이 된다.
   ⚠️ auto 의 되돌아오기는 HYST 만큼 늦춘다. 같은 경계로 오가면 캐릭터가 숨 쉴 때마다 아래 · 오른쪽을 번갈아 깜빡인다.
   classic script(window.TwChipSide) — 읽는 모듈 · app.js 보다 먼저 싣는다. */
(function(){
'use strict';

const KEY = 'tw.chipSide';
const FREE_KEY = 'tw.chipFree';
const POS_KEY = 'tw.chipFreePos';
const MODES = Object.freeze(['auto', 'under', 'right', 'left']);
const BUTTONS = Object.freeze(['auto', 'h', 'v', 'free']);
const DEFAULT_MODE = 'auto';
const EDGE = 8;       // 화면 끝과 띄우는 거리(px) — 이름표 아래 자리의 clamp 와 같은 값
const HYST = 16;      // auto 에서 오른쪽 → 아래로 돌아올 때 더 필요한 여유(px)
const DRAG_MIN = 12;  // 따로 두기에서 이만큼(px) 끌어야 옮긴다 — 누르다 살짝 밀린 것은 클릭으로 둔다

/** 세로로 둘까 — right · left 는 늘, auto 는 이름표 아래에 놓으면 칩 아래 끝이 limit(창 아래 끝 - EDGE)을 넘을 때.
 *  @param {{ mode: string, underBottom: number, limit: number, wasVertical: boolean }} a
 *  @returns {boolean} */
function wantVertical(a){
  if(a.mode === 'right' || a.mode === 'left') return true;
  if(a.mode !== 'auto') return false;
  if(a.wasVertical) return a.underBottom > a.limit - HYST;
  return a.underBottom > a.limit;
}

/** 세로 자리 — prefer 쪽(오른쪽 · 왼쪽) 몸 옆에 붙이고, 그쪽 화면 끝을 넘으면 반대쪽으로 넘긴다. 세로는 기준 y 가운데.
 *  @param {{ prefer: 'right'|'left', bodyLeft: number, bodyRight: number, centerY: number, chipW: number, chipH: number, viewW: number, viewH: number, gap: number }} a
 *  @returns {{ left: number, top: number, flipped: boolean }} */
function placeSide(a){
  const rightOf = a.bodyRight + a.gap;
  const leftOf = a.bodyLeft - a.gap - a.chipW;
  let left, flipped = false;
  if(a.prefer === 'left'){
    left = leftOf;
    if(left < EDGE){ left = rightOf; flipped = true; }
  } else {
    left = rightOf;
    if(left + a.chipW > a.viewW - EDGE){ left = leftOf; flipped = true; }
  }
  left = Math.max(EDGE, Math.min(a.viewW - a.chipW - EDGE, left));
  const top = Math.max(EDGE, Math.min(a.viewH - a.chipH - EDGE, a.centerY - a.chipH / 2));
  return { left, top, flipped };
}

/** ▾ 메뉴 · 메뉴가 연 창이 펼칠 쪽 — 메뉴 묶음이 캐릭터 가운데보다 통째로 왼쪽에 있으면 왼쪽(캐릭터 반대편), 아니면 오른쪽.
 *  가로메뉴는 캐릭터 가운데에 걸쳐 늘 오른쪽이다 — 숨쉬기로 가운데가 흔들려도 쪽이 바뀌지 않게 «통째로» 로 본다.
 *  @param {{ chipRight: number, centerX: number }} a
 *  @returns {'left'|'right'} */
function menuSide(a){
  return a.chipRight <= a.centerX ? 'left' : 'right';
}

/** 따로 둔 자리(비율) → 화면 좌표. 모니터가 바뀌어 화면 밖이면 안쪽으로 당겨 보인다(저장값은 그대로).
 *  @param {{ pos: { x: number, y: number }, chipW: number, chipH: number, viewW: number, viewH: number }} a
 *  @returns {{ left: number, top: number }} */
function placeFree(a){
  const left = Math.max(EDGE, Math.min(a.viewW - a.chipW - EDGE, a.pos.x * a.viewW));
  const top = Math.max(EDGE, Math.min(a.viewH - a.chipH - EDGE, a.pos.y * a.viewH));
  return { left, top };
}

/** 화면 좌표 → 저장할 비율. 창 크기가 0 이면 모른다(null).
 *  @returns {{ x: number, y: number } | null} */
function toRatio(left, top, viewW, viewH){
  if(!(viewW > 0) || !(viewH > 0)) return null;
  return { x: left / viewW, y: top / viewH };
}

/** 끌기로 볼까 — 누른 곳에서 DRAG_MIN 이상 움직였나. */
function dragStarted(dx, dy){ return Math.hypot(dx, dy) >= DRAG_MIN; }

/** 설정 단추 하나를 눌렀을 때의 다음 값(순수 함수).
 *  auto — 자동(따로 두기 끔) · h — 가로메뉴 · v — 세로메뉴(이미 세로면 오른쪽 ↔ 왼쪽) · free — 따로 두기 켜고 끔(auto 면 가로로).
 *  @param {{ mode: string, free: boolean }} s
 *  @param {string} btn
 *  @returns {{ mode: string, free: boolean }} */
function pick(s, btn){
  if(btn === 'auto') return { mode: 'auto', free: false };
  if(btn === 'h') return { mode: 'under', free: s.free };
  if(btn === 'v') return { mode: s.mode === 'right' ? 'left' : 'right', free: s.free };
  if(btn === 'free') return s.free ? { mode: s.mode, free: false } : { mode: s.mode === 'auto' ? 'under' : s.mode, free: true };
  throw new Error('[chip-side] 모르는 단추 · ' + btn);
}

function validPos(p){
  return !!p && typeof p === 'object' && Number.isFinite(p.x) && Number.isFinite(p.y);
}

/** 고른 값(저장). 읽는 쪽(상태칩)은 프레임마다 mode() · free() · freePos() 를 읽어 알림이 없다.
 *  저장소에 모르는 값이 있으면 처음 값(PC 설정의 처음 값).
 *  @param {{ storage: { getItem: Function, setItem: Function, removeItem?: Function } | null }} deps */
function createChipSide(deps){
  const storage = deps.storage;
  const read = (k) => { try{ return storage ? storage.getItem(k) : null; }catch(_){ return null; } };
  const write = (k, v) => { try{ if(storage) storage.setItem(k, v); }catch(_){} };
  let mode = DEFAULT_MODE;
  { const v = read(KEY); if(MODES.includes(v)) mode = v; }
  let free = read(FREE_KEY) === '1' && mode !== 'auto';
  let pos = null;
  try{ const p = JSON.parse(read(POS_KEY) || 'null'); if(validPos(p)) pos = { x: p.x, y: p.y }; }catch(_){ pos = null; }

  function apply(n){
    if(!MODES.includes(n.mode)) throw new Error('[chip-side] 모르는 자리 · ' + n.mode);
    if(n.mode === 'auto' && n.free) throw new Error('[chip-side] 자동은 따로 두기와 같이 켜지 않는다');
    if(n.mode !== mode){ mode = n.mode; write(KEY, mode); }
    if(n.free !== free){ free = n.free; write(FREE_KEY, free ? '1' : '0'); }
  }
  /** 따로 둔 자리 — 끄는 동안은 기억만(save=false), 놓을 때 저장. null 은 «처음 자리로»(다음 프레임에 캐릭터 곁 자리에 다시 고정). */
  function setFreePos(p, save){
    if(p !== null && !validPos(p)) throw new Error('[chip-side] 모르는 자리 값');
    pos = p ? { x: p.x, y: p.y } : null;
    if(save !== false) write(POS_KEY, pos ? JSON.stringify(pos) : 'null');
  }
  return {
    mode: () => mode,
    free: () => free,
    freePos: () => pos,
    press: (btn) => apply(pick({ mode, free }, btn)),
    setFreePos,
    wantVertical, placeSide, placeFree, menuSide, toRatio, dragStarted, EDGE,
  };
}

const api = Object.freeze({ KEY, FREE_KEY, POS_KEY, MODES, BUTTONS, DEFAULT_MODE, EDGE, HYST, DRAG_MIN,
  wantVertical, placeSide, placeFree, menuSide, toRatio, dragStarted, pick, createChipSide });
if(typeof window !== 'undefined') window.TwChipSide = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
