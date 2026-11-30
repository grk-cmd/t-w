/* ═══ 🐾 sim-animal-edit-route.js — 동물 캐릭터 편집 순서: 모양 → 책상 → 좌석 (2026-10-09 신설) ═══════
   예전: 동물을 [캐릭터 수정] 하면 사람 생성기가 열리고 1~4단계가 막혀 «동물의 얼굴·표정은 동물 생성기에서…»
         토스트와 함께 책상(5)으로 튀었다. [이전] 을 눌러야 동물 생성기가 나왔다 — 순서가 거꾸로였다.
   ・1절: animal-edit-route.js 판정 표 — 동물 → 동물 생성기 먼저 · 동물 생성기에서 넘어오면 책상 ·
          책상에서 [이전] → 동물 생성기 · 사람 그대로 · 커미션 그대로(토스트 · 책상)
   ・2절: app.js 의 gotoStep 머리를 떼어 실제로 돌린다 — 동물 1~4 → 동물 생성기(토스트 없음) · 커미션 토스트 ·
          모듈이 없을 때(검사가 app.js 만 평가)도 예전처럼 책상
   ・4절: 동물 생성기 위 «책상 세팅» · «좌석 세팅» 판정 표: 5 · 6단계 · 저장 자리를 못 정하는 새 동물(빈 칸 없음)은 흐리게 · 툴팁
   (3절 배선 · 4절 animal.js 글자 줄은 #1221 에서 걷었다)
   [실행] app.js · animal-edit-route.js 가 있는 폴더에서. */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const APP = _joinRenderer(read('app.js') || ''), MOD = read('animal-edit-route.js');
if(!read('app.js') || !MOD){ say('  ? 원본 못 찾음: ' + [[read('app.js'), 'app.js'], [MOD, 'animal-edit-route.js']].filter(x => !x[0]).map(x => x[1]).join(' ')); process.exit(2); }
const grab = (src, name) => { const i = src.indexOf('function ' + name + '('); if(i < 0) return ''; let k = src.indexOf('{', i), d = 0;
  for(; k < src.length; k++){ if(src[k] === '{') d++; else if(src[k] === '}' && --d === 0) return src.slice(i, k + 1); } return ''; };

const R = require(path.resolve('animal-edit-route.js'));
const HUMAN = { face: {} }, ANIMAL = { animal: true }, COMM = { isCommission: true };

say('── 1. 판정 표');
chk(R.entryRoute(ANIMAL, { kind: 'slot', edit: true, slot: 0 }) === 'animal', '런처 [캐릭터 수정] — 동물은 동물 생성기부터');
chk(R.entryRoute(ANIMAL, { kind: 'seat', seat: {} }) === 'animal', '좌석 [캐릭터 편집] — 동물은 동물 생성기부터');
chk(R.entryRoute(ANIMAL, { kind: 'slot', edit: true, slot: 0, fromAnimal: true }) === 'desk', '동물 생성기 마지막 [다음] → 책상(5)');
chk(R.entryRoute(ANIMAL, { kind: 'seat', seat: {}, fromAnimal: true }) === 'desk', '좌석 편집도 동물 생성기 다음은 책상');
chk(R.entryRoute(HUMAN, { kind: 'slot', edit: true, slot: 0 }) === 'paint', '사람 — 예전처럼 1단계부터');
chk(R.entryRoute(null, { kind: 'slot', edit: false }) === 'paint', '새로 만들기(원본 없음) — 1단계부터');
chk(R.entryRoute(COMM, { kind: 'slot', edit: true, slot: 0 }) === 'desk', '커미션 — 예전처럼 책상부터');
chk(R.prevRoute(ANIMAL, 5).animal === true, '동물 책상(5)에서 [이전] → 동물 생성기');
chk(R.prevRoute(ANIMAL, 6).step === 5 && !R.prevRoute(ANIMAL, 6).animal, '동물 좌석(6)에서 [이전] → 책상(5)');
chk([1, 2, 3, 4].every(n => R.stepRoute(ANIMAL, n).animal === true && !R.stepRoute(ANIMAL, n).toast), '동물 1~4단계 → 동물 생성기 · 토스트 없음');
chk([5, 6].every(n => R.stepRoute(ANIMAL, n).step === n), '동물 5 · 6 — 그대로');
chk([1, 2, 3, 4, 5, 6].every(n => R.stepRoute(HUMAN, n).step === n && !R.stepRoute(HUMAN, n).toast && !R.stepRoute(HUMAN, n).animal), '사람 1~6 — 그대로');
chk([1, 2, 3, 4].every(n => R.stepRoute(COMM, n).step === 5 && R.stepRoute(COMM, n).toast === '커미션 캐릭터는 수정할 수 없어요.'), '커미션 1~4 → 책상(5) · «커미션 캐릭터는 수정할 수 없어요.»');
chk(R.prevRoute(COMM, 5).step === 5 && !!R.prevRoute(COMM, 5).toast, '커미션 책상에서 [이전] — 예전처럼 토스트 · 책상에 머문다');
chk(R.prevRoute(HUMAN, 1).step === 1, '사람 1단계 [이전] — 1 아래로 안 간다');

say('── 2. gotoStep 머리를 실제로 돌린다');
const gs = grab(APP, 'gotoStep');
/* 모듈로 옮긴 글을 되살리면 «crStep = n;» 으로 띄어 쓴다 — 두 모양을 다 찾는다 */
const head = gs.slice(0, gs.search(/crStep ?= ?n;/));
chk(head.length > 0, 'gotoStep 머리를 떼어 왔다');
const mk = (route, def) => {
  const log = { toast: [], reopen: [] };
  const fn = new Function('_editRoute', 'currentCreatorDef', 'toast', 'reopenAnimalFromCreator', 'isDeskSeatOnly', 'isCommissionEditing',
    head.replace(/^function gotoStep\(n\)\{/, 'return function(n){') + ' return n; };');
  const run = fn(route, def, (m) => log.toast.push(m), (t) => { log.reopen.push(t); return true; },
    () => !!(def && (def.animal || def.isCommission)), () => !!(def && def.isCommission));
  return { run, log };
};
{ const { run, log } = mk(R, ANIMAL); const r = run(4);
  chk(r === undefined && log.reopen.length === 1 && log.reopen[0] === 'blink' && !log.toast.length, '동물 4 → 동물 생성기(감은눈 탭) · 토스트 없음 · 단계 안 바꿈'); }
{ const { run, log } = mk(R, ANIMAL); chk(run(5) === 5 && !log.reopen.length && !log.toast.length, '동물 5 → 책상 그대로'); }
{ const { run, log } = mk(R, HUMAN); chk(run(2) === 2 && !log.reopen.length && !log.toast.length, '사람 2 → 2'); }
{ const { run, log } = mk(R, COMM); chk(run(3) === 5 && log.toast[0] === '커미션 캐릭터는 수정할 수 없어요.' && !log.reopen.length, '커미션 3 → 5 · 토스트'); }
{ const { run, log } = mk(null, ANIMAL); chk(run(4) === 5 && !log.reopen.length && !log.toast.length, '모듈 없음 — 동물은 예전처럼 책상(5)'); }
{ const { run, log } = mk(null, COMM); chk(run(1) === 5 && log.toast[0] === '커미션 캐릭터는 수정할 수 없어요.', '모듈 없음 — 커미션 토스트 그대로'); }

say('── 4. 동물 생성기 위 «책상 세팅» · «좌석 세팅»');
chk(R.deskStep({ fromAnimal: true }) === 5 && R.deskStep({ fromAnimal: true, startStep: 6 }) === 6 && R.deskStep(null) === 5, 'deskStep — 좌석 세팅으로 왔으면 6 · 아니면 책상 5');
const S = R.animalStageState;
chk(S({ editSrc: ANIMAL }, 'desk').enabled && S({ editSrc: ANIMAL }, 'desk').step === 5, '재편집 «책상 세팅» → 5');
chk(S({ editSrc: ANIMAL }, 'seat').enabled && S({ editSrc: ANIMAL }, 'seat').step === 6, '재편집 «좌석 세팅» → 6');
chk(S({ editSeat: {} }, 'seat').step === 6, '좌석 편집 — 누를 수 있다');
chk(S({ targetSlot: 2 }, 'desk').enabled, '새 동물 · 런처 [＋] 칸이 정해져 있으면 누를 수 있다');
chk(S({ targetSlot: 0 }, 'desk').enabled, '…0번 칸도(0 은 거짓값)');
chk(S({ targetSlot: null, hasEmptySlot: true }, 'desk').enabled, '새 동물 · 빈 칸이 있으면 누를 수 있다');
{ const st = S({ targetSlot: null, hasEmptySlot: false }, 'seat');
  chk(!st.enabled && st.title === R.NO_SLOT_MSG && /빈 자리가 없어요/.test(st.title), '새 동물 · 빈 칸 없음 — 흐리게 · 이유를 툴팁에'); }

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
