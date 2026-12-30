/* sim-animal-new.js — 🐾 새 동물 만들기(parts/character/animal.js startNewAnimal)를 오려 내 가짜 화면으로 돌려 본다
   실행: node checks/run.js sim-animal-new
   ・1절 종족 선택 창을 닫고 연다 — 인간 카드처럼. 남겨 두면 창 쌓기가 올린 선택 창(83~)이 동물 만들기 창(56)을 덮는다(B-1119-5)
   ・2절 신규 컨텍스트 — 편집 대상(_editSrcDef · _editSeat)을 비우고 [＋]가 정한 칸을 받는다 · 칸이 숫자가 아니면 null
   (3절 카드의 두 길 글자 줄은 #1221 에서 걷었다)
   ・4절 mutation test
   ・5절 신규 상태 초기화(_resetAnimalState) — 앱을 켜고 처음 열 때(창이 아직 없음)도 끝까지 돌아 «고치던 칸» 표시(creatorMode)를 지운다 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const P = ['animal.js', 'parts/character/animal.js', 'app/parts/character/animal.js'].find(p => fs.existsSync(p));
if (!P) { say('  ? 원본 못 찾음 — animal.js'); process.exit(2); }
const SRC = fs.readFileSync(P, 'utf8');

/* 이름으로 함수 한 개를 오려 낸다(중괄호 짝) */
function cutFn(src, name){
  const m = new RegExp('function\\s+' + name + '\\s*\\(').exec(src);
  if (!m) return null;
  const open = src.indexOf('{', m.index);
  let d = 0;
  for (let j = open; j < src.length; j++){
    if (src[j] === '{') d++;
    else if (src[j] === '}' && --d === 0) return src.slice(m.index, j + 1);
  }
  return null;
}

/** 오려 낸 startNewAnimal 을 가짜 화면 · 가짜 모듈 상태로 돌린다 */
function world(code, opts){
  const o = opts || {};
  const log = [];
  const cls = new Set(['on']);
  const race = o.noRace ? null : { classList: { remove: (c) => { cls.delete(c); log.push('race-off'); }, contains: (c) => cls.has(c) } };
  const document = { getElementById: (id) => (id === 'raceOverlay' ? race : null) };
  const window = { __twRaceTargetSlot: o.slot };
  const reset = () => log.push('reset');
  const openPreview = () => log.push('open:' + (race ? (cls.has('on') ? 'race-on' : 'race-off') : 'no-race'));
  const mod = new Function('document', 'window', '_resetAnimalState', 'openPreview',
    "let _editSrcDef = 'old-def', _editSeat = 'old-seat', _targetSlot = 'old-slot';\n" + code +
    '\nreturn { run: startNewAnimal, state: () => ({ _editSrcDef, _editSeat, _targetSlot }) };')(document, window, reset, openPreview);
  mod.run();
  return { log, state: mod.state(), raceOn: () => cls.has('on') };
}

const FN = cutFn(SRC, 'startNewAnimal');
say('── 1절 종족 선택 창');
if (!FN){ chk(false, 'animal.js 에 startNewAnimal 이 없다'); }
else {
  const w = world(FN, { slot: 2 });
  chk(!w.raceOn(), '종족 선택 창을 닫는다(인간 카드처럼)');
  chk(w.log.join() === 'race-off,reset,open:race-off', '  ↳ 닫은 뒤에 초기화 · 동물 만들기 창을 연다 — ' + w.log.join(' · '));
  const n = world(FN, { noRace: true, slot: 0 });
  chk(n.log.join() === 'reset,open:no-race', '선택 창이 없는 화면(다른 길로 열림)에서도 연다');

  say('── 2절 신규 컨텍스트');
  chk(w.state._editSrcDef === null && w.state._editSeat === null, '편집 대상을 비운다(엉뚱한 칸 · 좌석에 덮어쓰지 않게)');
  chk(w.state._targetSlot === 2 && n.state._targetSlot === 0, '[＋]가 정한 칸을 받는다(0번 칸 포함)');
  chk(world(FN, { slot: '3' }).state._targetSlot === null && world(FN, {}).state._targetSlot === null, '칸이 숫자가 아니거나 없으면 null(추측하지 않음)');
}

say('── 4절 mutation test');
if (FN){
  const broken = FN.replace(/\n[^\n]*raceOverlay[^\n]*/, '');
  chk(broken !== FN && world(broken, { slot: 1 }).raceOn(), 'mutation test — 선택 창 닫는 줄을 빼면 창이 남는다(1절이 잡는 모양)');
}

say('── 5절 신규 상태 초기화');
const RESET = cutFn(SRC, '_resetAnimalState'), MARK = cutFn(SRC, 'markFaceBtns'), STILL = cutFn(SRC, '_setEarStill');
/** 오려 낸 _resetAnimalState 를 돌린다 — overlay 가 null 이면 «처음 열기» */
function reset(code, overlay){
  const mode = { kind: 'slot', edit: true, slot: 3 };
  const warns = [];
  const console = { warn: (...a) => warns.push(a.join(' ')) };
  const r = new Function('console', 'overlay', 'mode',
    "let curFace = 2, curEarL = 'e', curEarR = 'e', earAdjSide = 'R', _blinkTouched = true, earStill = true; const scl = { x: 2, y: 2, all: 2 }, earAdj = {};\n" +
    'const _earAdjNew = () => ({}), pFaceC = null, pBlinkC = null, pEar = {}, P_SZ = 1, model = null, _clearPaintHistory = () => {};\n' +
    // creatorMode 는 판마다 모양이 다르다 — 읽는 함수(deps) 또는 app.js 의 공용 값. 원본이 쓰는 모양을 그대로 준다
    (/creatorMode\(\)/.test(code) ? 'const creatorMode = () => mode;\n' : 'const creatorMode = mode;\n') + MARK + '\n' + STILL + '\n' + code + '\n_resetAnimalState(); return { curFace, earStill };')(console, overlay, mode);
  return { mode, warns, curFace: r.curFace, earStill: r.earStill };
}
if (!RESET || !MARK || !STILL){ chk(false, 'animal.js 에 _resetAnimalState · markFaceBtns · _setEarStill 이 없다'); }
else {
  const first = reset(RESET, null);
  chk(!first.warns.length && first.mode.edit === false && first.mode.slot === null, '처음 열기(창 없음) — 경고 없이 «고치던 칸» 표시를 지운다(새 동물이 그 칸을 덮어쓰지 않게)');
  chk(first.curFace === 0, '  ↳ 얼굴 · 귀 · 크기도 처음 값으로');
  chk(first.earStill === false, '  ↳ 귀 «움직임 멈추기» 도 끈다(앞 동물에서 켠 값이 새 동물에 남지 않게)');
  const btns = [{ on: null }, { on: null }], stillBox = { checked: true };
  const ov = { querySelector: (q) => (q === '#anpEarStill' ? stillBox : null), querySelectorAll: () => btns.map(b => ({ classList: { toggle: (c, v) => { b.on = v; } } })) };
  const again = reset(RESET, ov);
  chk(again.mode.edit === false && btns[0].on === true && btns[1].on === false, '다시 열기(창 있음) — 얼굴 단추 표시까지');
  chk(again.earStill === false && stillBox.checked === false, '  ↳ «움직임 멈추기» 체크 표시도 지운다');
  const noStill = RESET.replace('_setEarStill(false);', '');
  chk(noStill !== RESET && reset(noStill, null).earStill === true, 'mutation test — 멈추기를 안 끄면 앞 동물 값이 남는다(위가 잡는 모양)');
  const broken = RESET.replace('if(overlay) markFaceBtns();', 'markFaceBtns();');
  const b = reset(broken, null);
  chk(broken !== RESET && b.mode.edit === true && b.warns.length === 1, 'mutation test — 창이 없을 때도 단추를 고치면 던져서 표시가 남는다(위가 잡는 모양)');
}

say('── 잠금 안내 — 서버 레벨을 못 받았으면 «현재 Lv» 를 뺀다');
const LOCK = cutFn(SRC, '_lockMsg');
if (!LOCK){ chk(false, 'animal.js 에 _lockMsg 가 없다'); }
else {
  const msg = (src, s) => new Function(src + '\nreturn _lockMsg;')()(50, s);
  chk(msg(LOCK, 206) === '🔒 동물 캐릭터는 Lv.50 달성 보상이에요 (현재 Lv.206)' && msg(LOCK, 0) === '🔒 동물 캐릭터는 Lv.50 달성 보상이에요 (현재 Lv.0)', '받았으면 «(현재 Lv.N)» 을 붙인다(0 도 숫자)');
  chk(msg(LOCK, null) === '🔒 동물 캐릭터는 Lv.50 달성 보상이에요' && msg(LOCK, undefined) === '🔒 동물 캐릭터는 Lv.50 달성 보상이에요', '못 받았으면(null) «현재 Lv» 를 뺀다 — 레벨 1 을 그리지 않는다(B-1126-1)');
  const brk = LOCK.replace("(shown != null ? ' (현재 Lv.'+shown+')' : '')", "' (현재 Lv.'+(shown||1)+')'");
  chk(brk !== LOCK && msg(brk, null) !== '🔒 동물 캐릭터는 Lv.50 달성 보상이에요', 'mutation test — 못 받았을 때도 Lv 를 적으면 위가 빨강');
}

say(`\n${fail ? '✗' : '✓'} ${pass} 통과 · ${fail} 실패`);
process.exit(fail ? 1 : 0);
