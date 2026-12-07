/* sim-seat-refit.js — 🪑 파츠 구성이 바뀐 뒤 좌석 다시 맞추기 한 벌(room/seat-refit.js — refitSeatAfterParts)
   실행:  node sim-seat-refit.js   (러너 스테이징 또는 저장소 루트에서)
   ★ 왜 이 검사가 있는가 — «파츠가 바뀌었다 → 장착 끝 기다리기 → fitModel → layoutSeats → 올라탄 사람 높이» 가 길마다 따로 쓰여 있어서
     어떤 길은 거부를 안 받고(.then 에 catch 없음 · await 에 try 없음) 어떤 길은 올라탄 사람 높이를 안 쟀다. 한 함수로 묶고 길마다 그 함수를 부르게 고정한다.
   ・1절: 순서 — 기다리기 → (같은 좌석인지) → fitModel → layoutSeats(원할 때만) → 올라탄 사람 높이 · 장착이 실패해도 다시 맞춘다 · 모델 없음 · 낡은 좌석
   (2절 «길마다 이 함수를 부른다» 글자 찾기와 3절의 떼는 길 · deps 글자 찾기는 #1221 에서 걷었다)
   ・3절: 파츠 떼기 — 다음 프레임에 한 번(같은 프레임 여러 번 → 한 번) · 실행 화면 좌석만 · 진짜 app.js 떼기 함수가 부른다
     [제보] 칠판(rideTop)을 낀 사람 위에 동물이 탄 채 칠판을 빼면, 남의 화면에서 동물이 재실행 전까지 떠 있었다 — 떼는 길에 높이 다시 재기가 없었다.
   ・4절: mutation test */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, path.basename(f)]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const SRC = {
  MOD: read('room/seat-refit.js'), PE: read('character/part-equip.js'),   // 파츠 떼기 · 대조는 app.js 분리 T6 에서 part-equip.js 로 옮겼다
};
if (Object.values(SRC).some(v => !v)) { say('  ? 원본 못 찾음 — seat-refit.js · part-equip.js'); process.exit(2); }

function build(mod, seats) {
  const log = [], frames = [];
  const win = {};
  const warn = console.warn; console.warn = () => log.push('warn');
  try { new Function('window', 'module', mod)(win, undefined); } finally { console.warn = warn; }
  const m = win.TwSeatRefit.createSeatRefit({
    fitModel: (s) => log.push('fit:' + s.n),
    layoutSeats: () => log.push('layout'),
    requestFrame: (fn) => frames.push(fn),
    seats: seats || [],
  });
  m.onRefitted((s) => log.push('ride:' + s.n));   // app.js 가 거는 올라탄 사람 높이 다시 재기 자리
  const frame = async () => { const f = frames.splice(0); f.forEach(fn => fn()); await new Promise(r => setTimeout(r, 0)); };
  return { m, log, frames, frame };
}
/* app.js 의 떼기 두 함수 + _refitAfterUnequip 를 그대로 꺼내 가짜 좌석에서 돌린다 */
const grabFn = (src, name) => { const i = src.indexOf('function ' + name + '('); if (i < 0) return ''; let k = src.indexOf('{', i), d = 0;
  for (; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); } return ''; };
async function quiet(fn) { const w = console.warn; const out = []; console.warn = () => out.push(1); try { return [await fn(), out.length]; } finally { console.warn = w; } }

async function judge(src) {
  const r = {};
  try {
    const seat = { n: 'a', gltfRoot: {} };
    let b = build(src.MOD);
    const wait = new Promise(res => setTimeout(() => { b.log.push('equipped'); res(); }, 5));
    r.ret = (await b.m.refitSeatAfterParts(seat, { wait, layout: true })) === true;
    r.order = b.log.join(',') === 'equipped,fit:a,layout,ride:a';
    b = build(src.MOD); await b.m.refitSeatAfterParts(seat, {}); r.noLayout = b.log.join(',') === 'fit:a,ride:a';
    b = build(src.MOD); const [ok, warns] = await quiet(() => b.m.refitSeatAfterParts(seat, { wait: Promise.reject(new Error('glb')), layout: true }));
    r.rejectStill = ok === true && warns === 1 && b.log.join(',') === 'fit:a,layout,ride:a';
    b = build(src.MOD); r.stale = (await b.m.refitSeatAfterParts(seat, { isCurrent: () => false, layout: true })) === false && b.log.length === 0;
    b = build(src.MOD); r.noModel = (await b.m.refitSeatAfterParts({ n: 'x', gltfRoot: null }, { layout: true })) === false && b.log.length === 0;
    b = build(src.MOD); r.noSeat = (await b.m.refitSeatAfterParts(null)) === false && b.log.length === 0;
    /* fitModel 이 던져도 올라탄 사람 높이는 잰다(예전 길도 각자 try 로 감쌌다) */
    const win = {}; new Function('window', 'module', src.MOD)(win, undefined);
    const lg = [];
    const m2 = win.TwSeatRefit.createSeatRefit({ fitModel: () => { throw new Error('x'); }, layoutSeats: () => lg.push('layout') });
    m2.onRefitted(() => { throw new Error('y'); });   // 거는 쪽이 던져도 다음 할 일은 돈다
    m2.onRefitted(() => lg.push('ride'));
    await m2.refitSeatAfterParts(seat, { layout: true }); r.fitThrows = lg.join(',') === 'ride';
    /* 남의 머리에 탄 좌석이면 그 대상 위 높이도 다시 잰다 */
    b = build(src.MOD); await b.m.refitSeatAfterParts({ n: 'r', gltfRoot: {}, ridingOn: { n: 'h' } }); r.riding = b.log.join(',') === 'fit:r,ride:r,ride:h';
    /* 3절 — 떼기는 다음 프레임에 한 번 */
    const A = { n: 'A', gltfRoot: {} }, B = { n: 'B', gltfRoot: {} }, P = { n: 'P', gltfRoot: {} };
    const list = [A, B];
    b = build(src.MOD, list);
    b.m.requestRefit(A); b.m.requestRefit(A); b.m.requestRefit(B); b.m.requestRefit(A);
    r.oneFrame = b.frames.length === 1 && b.log.length === 0;   // 부른 자리에서는 바로 안 잰다(기본 메쉬가 돌아온 뒤)
    await b.frame(); r.once = b.log.join(',') === 'fit:A,ride:A,fit:B,ride:B';
    b.m.requestRefit(A); r.again = b.frames.length === 1; await b.frame(); r.againRun = b.log.join(',') === 'fit:A,ride:A,fit:B,ride:B,fit:A,ride:A';
    b = build(src.MOD, list); b.m.requestRefit(P); b.m.requestRefit(null); r.onlySeats = b.frames.length === 0; await b.frame(); r.onlySeatsRun = b.log.length === 0;
    b = build(src.MOD, list); b.m.requestRefit(A); await b.m.refitSeatAfterParts(A); await b.frame(); r.dropPending = b.log.join(',') === 'fit:A,ride:A';
    const list2 = [A]; b = build(src.MOD, list2); b.m.requestRefit(A); list2.length = 0; await b.frame(); r.leftSeat = b.log.length === 0;
    /* 진짜 app.js 떼기 함수 */
    const body = ['_refitAfterUnequip', 'unequipPartFromSeat', 'unequipStackablePart'].map(n => grabFn(src.PE, n)).join('\n');
    const U = new Function('env', 'const asked = []; const seatRefitMod = { requestRefit: (s) => asked.push(s.n) };'
      + 'const _invalidatePendingEquip = () => {}, _disposeWrapperFromSeat = () => {}, _sweepOrphanPartWrappers = () => {};\n'
      + body + '\nreturn { unequipPartFromSeat, unequipStackablePart, asked };');
    let u = U(); const S1 = { n: 's1', stackedPartObjs: { hat: { board: {} } } };
    u.unequipStackablePart(S1, 'hat', 'board'); r.uStack = u.asked.join() === 's1';
    u = U(); u.unequipStackablePart({ n: 's2', stackedPartObjs: {} }, 'hat', 'board'); u.unequipPartFromSeat({ n: 's3' }, 'hat'); r.uNone = u.asked.length === 0;
    u = U(); u.unequipPartFromSeat({ n: 's4', equippedPartObjs: { hat: {} } }, 'hat'); u.unequipPartFromSeat({ n: 's5', stackedPartObjs: { hat: { a: {} } } }, 'hat'); u.unequipPartFromSeat({ n: 's6', stackedPartObjs: { hat: { a: {} } } }, 'hat', false);
    r.uPart = u.asked.join() === 's4,s5';   // 겹쳐 단 파츠를 두고 바꾸는 교체(false)는 뗀 것이 없으면 안 부른다
    const U2 = new Function('const seatRefitMod = undefined;' + grabFn(src.PE, '_refitAfterUnequip') + '\nreturn _refitAfterUnequip;');
    try { U2()({ n: 'x' }); r.uSafe = true; } catch (_) { r.uSafe = false; }
  } catch (e) { r.err = String(e && e.message || e); }
  return r;
}

(async () => {
  const R = await judge(SRC);
  say('── 1. 순서');
  chk(!R.err && R.ret && R.order, '장착이 끝난 뒤 fitModel → layoutSeats → 올라탄 사람 높이 순서로 한 번씩' + (R.err ? ' — ' + R.err : ''));
  chk(R.noLayout, 'layout 을 안 주면 layoutSeats 는 안 부른다(꾸미기 저장 · 관리자 다시 등록 길과 같게)');
  chk(R.rejectStill, '★ 장착이 실패(거부)해도 경고 한 줄 남기고 다시 맞춘다 — 예전엔 거부되면 그 자리 그대로 남았다');
  chk(R.stale, '기다리는 사이 그 좌석의 캐릭터가 바뀌었으면(isCurrent 거짓) 아무것도 안 한다 — 낡은 좌석에 뒤늦게 발사 금지');
  chk(R.noModel && R.noSeat, '좌석 · 모델이 없으면 맨 앞에서 돌아간다');
  chk(R.fitThrows, 'fitModel 이 던져도 올라탄 사람 높이는 잰다(layoutSeats 는 같은 try 라 건너뜀 — 예전 줄과 같다) · 건 할 일 하나가 던져도 다음 것은 돈다');

  chk(R.riding, '남의 머리에 탄 좌석을 다시 맞추면 그 대상(ridingOn) 위 높이도 다시 잰다 — 판단은 이 모듈 한 곳');

  say('── 3. 파츠 떼기 — 다음 프레임에 한 번');
  chk(R.oneFrame && R.once, '★ 같은 프레임에 여러 번 떼도 프레임 하나 · 좌석마다 한 번(fitModel → 높이 다시 재기) · 부른 자리에서는 바로 안 잰다');
  chk(R.again && R.againRun, '  다음 프레임에 또 떼면 또 한 번');
  chk(R.onlySeats && R.onlySeatsRun && R.leftSeat, '  실행 화면 좌석만 — 미리보기 좌석 · 그 사이 나간 좌석은 안 맞춘다');
  chk(R.dropPending, '  그 프레임 전에 장착 뒤 다시 맞추기가 돌았으면 프레임 몫은 건너뛴다(두 번 안 잰다)');
  chk(R.uStack && R.uNone && R.uPart, '★ 진짜 app.js 떼기 함수 — 무언가 뗐을 때만 다시 맞추기를 부탁한다(겹쳐 단 파츠 · 일반 파츠 · 카테고리 통째)');
  chk(R.uSafe, '  다시 맞추기 모듈이 아직 없을 때 떼도 떼기는 끝난다');

  say('── 4. mutation test');
  const BREAK = [
    ['순서가 바뀜(올라탄 사람 높이를 fitModel 앞에서)', { MOD: SRC.MOD.replace("  try{ fitModel(seat); if(o.layout) layoutSeats(); }catch(_){}\n  _notifyRefitted(seat);", "  _notifyRefitted(seat);\n  try{ fitModel(seat); if(o.layout) layoutSeats(); }catch(_){}") }, 'order'],
    ['거부를 안 받음', { MOD: SRC.MOD.replace(/try\{ await o\.wait; \}catch\(e\)\{[^}]*\}/, 'await o.wait;') }, 'rejectStill'],
    ['낡은 좌석 확인 빠짐', { MOD: SRC.MOD.replace('if(o.isCurrent && !o.isCurrent()) return false;', '') }, 'stale'],
    ['올라탄 사람 높이 알림 빠짐', { MOD: SRC.MOD.replace('  try{ fitModel(seat); if(o.layout) layoutSeats(); }catch(_){}\n  _notifyRefitted(seat);', '  try{ fitModel(seat); if(o.layout) layoutSeats(); }catch(_){}') }, 'order'],
    ['탄 대상 높이 다시 재기 빠짐', { MOD: SRC.MOD.replace('  if(seat.ridingOn) _notifyRefitted(seat.ridingOn);\n', '') }, 'riding'],
    ['같은 프레임 여러 번 → 여러 번', { MOD: SRC.MOD.replace('  if(_frameAsked) return;\n', '') }, 'oneFrame'],
    ['떼자마자 바로 잼(다음 프레임 아님)', { MOD: SRC.MOD.replace('  requestFrame(_runPending);', '  _runPending();') }, 'oneFrame'],
    ['미리보기 좌석도 맞춤', { MOD: SRC.MOD.replace("  if(!seat || !seats.includes(seat)) return;", "  if(!seat) return;").replace("  list.forEach(seat => { if(seats.includes(seat)) refitSeatAfterParts(seat); });", "  list.forEach(seat => refitSeatAfterParts(seat));") }, 'onlySeats'],
    ['겹쳐 단 파츠를 떼도 안 부름', { PE: SRC.PE.replace('  _sweepOrphanPartWrappers(seat);\n  _refitAfterUnequip(seat);\n}', '  _sweepOrphanPartWrappers(seat);\n}') }, 'uStack'],
    ['카테고리를 떼도 안 부름', { PE: SRC.PE.replace('  if(removed) _refitAfterUnequip(seat);\n', '') }, 'uPart'],
    ['모듈이 없을 때 떼기가 던짐', { PE: SRC.PE.replace('  try{ seatRefitMod.requestRefit(seat); }catch(_){}', '  seatRefitMod.requestRefit(seat);') }, 'uSafe'],
  ];
  for (const [name, patch, key] of BREAK) {
    const src = Object.assign({}, SRC, patch);
    const changed = Object.keys(patch).every(k => patch[k] !== SRC[k]);
    const r = await judge(src);
    chk(changed && !r[key], name + ' → 빨강');
  }
  say('\n' + (fail ? '✗' : '✓') + ' sim-seat-refit: ' + pass + ' 통과 · ' + fail + ' 실패');
  process.exit(fail ? 1 : 0);
})();
