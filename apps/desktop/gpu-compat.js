/* gpu-compat.js — 🖥️ 호환 그리기 방식(OpenGL) · main.js 가 쓴다
   [왜] 일부 PC 에서는 기본 그리기 방식(ANGLE D3D11)일 때 투명한 창의 빈 곳이 검게 나와 화면 전체가 까맣고 캐릭터만 보인다.
     앱은 제대로 그리고 있다고 여겨 스스로 알아챌 수 없다 — 사용자가 설정 › 디스플레이에서 켠다.
   ★ 그리기 방식은 GPU 프로세스가 뜨기 전(app ready 전)에만 정할 수 있다 — 그래서 설정 파일을 loadSettings 보다 먼저 이 모듈이 읽는다.
     바꾸면 다음 실행부터 적용된다(화면은 «다시 켜야 적용돼요» + [지금 다시 켜기]).
   ★ 사람이 바로가기에 --use-angle 을 직접 붙였으면 그 값을 덮지 않는다(그 사람의 시험이 먼저다).
   ⚠️ 설정 파일이 없거나 깨졌으면 꺼짐 — 이 PC 에서 사람이 고르는 표시 설정의 처음 값이다.
   ⚠️ 윈도우에서만 쓴다(ANGLE D3D11 이 기본인 곳) — 다른 OS 는 스위치를 붙이지 않고 화면도 칸을 숨긴다(supported).
   createGpuCompat({ platform, readFile, file, hasSwitch, switchValue, appendSwitch }) → { boot(), state(), setSaved(on), saved(), bootLine() }
   검사: checks/sim-gpu-compat.js */
'use strict';

const KEY = 'gpuCompatGl';   // tw-settings.json 의 필드 — true 일 때만 켬
const SWITCH = 'use-angle';
const VALUE = 'gl';

function readSaved(readFile, file){
  try{ return JSON.parse(String(readFile(file, 'utf8')))[KEY] === true; }catch(_){ return false; }
}

function createGpuCompat(o){
  const supported = o.platform === 'win32';
  let saved = false;            // 설정 파일의 값(다음 실행에 쓸 것) — 토글이 바꾼다
  let applied = false;          // 이번 실행을 이 설정으로 켰는가(우리가 스위치를 붙였나)
  let fromShortcut = '';        // 사람이 바로가기에 붙인 --use-angle 값(있으면)
  let booted = false;

  /* app ready 전에 한 번 — 저장값을 읽고, 켜져 있고 바로가기 값이 없으면 스위치를 붙인다 */
  function boot(){
    if(booted) return;
    booted = true;
    if(!supported) return;
    saved = readSaved(o.readFile, o.file);
    if(o.hasSwitch(SWITCH)){ fromShortcut = String(o.switchValue(SWITCH) || '(값 없음)'); return; }
    if(!saved) return;
    o.appendSwitch(SWITCH, VALUE);
    applied = true;
  }
  /* 화면에 보일 상태 — on: 저장값 · active: 이번 실행이 OpenGL 로 그리는가 · restart: 저장값과 이번 실행이 다르다 */
  function state(){
    const active = fromShortcut ? fromShortcut === VALUE : applied;
    return { supported, on: saved, active, restart: !fromShortcut && saved !== applied, shortcut: fromShortcut };
  }
  function setSaved(on){ if(supported) saved = on === true; return state(); }
  function bootLine(){
    if(!supported) return '[GPU] 호환 그리기 방식: 이 OS 는 쓰지 않음';
    if(fromShortcut) return '[GPU] 호환 그리기 방식: 바로가기 스위치 use-angle=' + fromShortcut + ' 를 그대로 씀(설정 ' + (saved ? '켜짐' : '꺼짐') + ')';
    return '[GPU] 호환 그리기 방식: ' + (applied ? '켜짐 → use-angle=gl' : '꺼짐(기본 방식)');
  }
  return { boot, state, setSaved, saved: () => saved, bootLine };
}

module.exports = { createGpuCompat, readSaved, KEY, SWITCH, VALUE };
