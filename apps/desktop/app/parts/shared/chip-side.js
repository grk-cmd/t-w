/* chip-side.js — 실행 화면 캐릭터 메뉴 버튼 묶음(#myStatusChip) 자리 규칙 (검사 sim-chip-side.js)
   고르는 값(이 PC 설정 · tw.chipSide): auto(처음 값) · under(이름표 아래) · right(캐릭터 오른쪽 · 세로로 쌓음).
   auto 는 이름표 아래에 들어갈 자리가 없을 때(작업표시줄 근처)만 오른쪽으로 바꾼다.
   설정 창과 칩 배치가 같이 읽어서 맨 아래(shared)에 둔다 — 상태칩 모듈에 두면 «설정 창 → 상태칩» 순환이 된다.
   ⚠️ auto 의 되돌아오기는 HYST 만큼 늦춘다. 같은 경계로 오가면 캐릭터가 숨 쉴 때마다 아래 · 오른쪽을 번갈아 깜빡인다.
   classic script(window.TwChipSide) — 읽는 모듈 · app.js 보다 먼저 싣는다. */
(function(){
'use strict';

const KEY = 'tw.chipSide';
const MODES = Object.freeze(['auto', 'under', 'right']);
const DEFAULT_MODE = 'auto';
const EDGE = 8;    // 화면 끝과 띄우는 거리(px) — 이름표 아래 자리의 clamp 와 같은 값
const HYST = 16;   // auto 에서 오른쪽 → 아래로 돌아올 때 더 필요한 여유(px)

/** auto 판정 — 이름표 아래에 놓으면 칩 아래 끝이 limit(창 아래 끝 - EDGE)을 넘나.
 *  @param {{ mode: string, underBottom: number, limit: number, wasRight: boolean }} a
 *  @returns {boolean} 오른쪽에 둘까 */
function wantRight(a){
  if(a.mode === 'right') return true;
  if(a.mode !== 'auto') return false;
  if(a.wasRight) return a.underBottom > a.limit - HYST;
  return a.underBottom > a.limit;
}

/** 오른쪽 자리 — 몸 오른쪽에 붙이고, 화면 오른쪽 끝을 넘으면 몸 왼쪽으로 넘긴다. 세로는 기준 y 가운데.
 *  @param {{ bodyLeft: number, bodyRight: number, centerY: number, chipW: number, chipH: number, viewW: number, viewH: number, gap: number }} a
 *  @returns {{ left: number, top: number, flipped: boolean }} */
function placeSide(a){
  let left = a.bodyRight + a.gap;
  let flipped = false;
  if(left + a.chipW > a.viewW - EDGE){ left = a.bodyLeft - a.gap - a.chipW; flipped = true; }
  left = Math.max(EDGE, Math.min(a.viewW - a.chipW - EDGE, left));
  const top = Math.max(EDGE, Math.min(a.viewH - a.chipH - EDGE, a.centerY - a.chipH / 2));
  return { left, top, flipped };
}

/** 고른 값 하나(저장 · 알림). 저장소에 모르는 값이 있으면 처음 값(PC 설정의 처음 값).
 *  @param {{ storage: { getItem: Function, setItem: Function } | null }} deps */
function createChipSide(deps){
  const storage = deps.storage;
  const fns = [];
  let mode = DEFAULT_MODE;
  try{ const v = storage ? storage.getItem(KEY) : null; if(MODES.includes(v)) mode = v; }catch(_){ mode = DEFAULT_MODE; }

  function set(v){
    if(!MODES.includes(v)) throw new Error('[chip-side] 모르는 자리 — ' + v);
    if(v === mode) return;
    mode = v;
    try{ if(storage) storage.setItem(KEY, mode); }catch(_){}
    fns.slice().forEach(fn => fn(mode));
  }
  /** 바뀌면 부른다(새 값) — 돌려주는 함수로 뗀다 */
  function onChange(fn){
    fns.push(fn);
    return () => { const i = fns.indexOf(fn); if(i >= 0) fns.splice(i, 1); };
  }
  return { mode: () => mode, set, onChange, wantRight, placeSide, EDGE };
}

const api = Object.freeze({ KEY, MODES, DEFAULT_MODE, EDGE, HYST, wantRight, placeSide, createChipSide });
if(typeof window !== 'undefined') window.TwChipSide = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
