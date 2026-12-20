/* sim-chip-side.js — 캐릭터 메뉴 버튼 자리 규칙(parts/shared/chip-side.js)을 실제로 돌려 본다
   실행: node checks/run.js sim-chip-side
   ・1절 고른 값 — 처음 값 auto · 저장된 값 · 모르는 값은 처음 값 · 따로 두기 · 둔 자리 읽기 · 저장소가 던져도 섬
   ・2절 단추 넷(pick · press) — 자동 · 가로메뉴 · 세로메뉴(한 번 더 → 오른쪽 ↔ 왼쪽) · 따로 두기(가로 · 세로와 같이 · 자동이면 가로로)
   ・3절 세로 판정 — auto 는 아래 자리가 창 끝을 넘을 때만 · 돌아올 땐 여유(HYST) · under 는 늘 가로 · right · left 는 늘 세로
   ・4절 세로 자리 — 오른쪽 · 왼쪽 · 화면 끝이면 반대쪽 · 세로 가운데 · 화면 안으로
   ・5절 따로 둔 자리 — 비율 → 좌표 · 화면 밖이면 안으로 · 좌표 → 비율 · 끌기 문턱
   ・6절 배선 — 상태칩 · 설정 창 · 끌기가 같은 값을 읽는다(app.js · html · 기기 키 목록) · 칩 자리에 넣는 값은 sim-status-chip 4절이 돌려 본다
   ・7절 mutation test */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for(const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, f.split('/').pop()]) if(fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const SRC = read('shared/chip-side.js');
if(!SRC){ say('  ? 원본 못 찾음'); process.exit(2); }
const load = (src) => { const w = {}; new Function('window', 'module', src)(w, undefined); return w.TwChipSide; };
const mkStore = (init) => { const m = Object.assign({}, init); return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };

function judge(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const L = load(src);
  const K = L.KEY, FK = L.FREE_KEY, PK = L.POS_KEY;
  const mk = (st) => L.createChipSide({ storage: st });
  t(K === 'tw.chipSide' && FK === 'tw.chipFree' && PK === 'tw.chipFreePos', '저장 키 셋 — ' + [K, FK, PK].join(' '));
  const a0 = mk(mkStore({}));
  t(a0.mode() === 'auto' && a0.free() === false && a0.freePos() === null, '처음 값은 auto · 따로 두기 끔 · 둔 자리 없음');
  t(['under', 'right', 'left'].every((m) => mk(mkStore({ [K]: m })).mode() === m), '저장된 모양을 읽는다(under · right · left)');
  t(mk(mkStore({ [K]: 'top' })).mode() === 'auto', '모르는 저장값은 처음 값');
  const f1 = mk(mkStore({ [K]: 'right', [FK]: '1', [PK]: '{"x":0.2,"y":0.3}' }));
  t(f1.free() && f1.freePos().x === 0.2 && f1.freePos().y === 0.3, '따로 두기 · 둔 자리를 읽는다');
  t(mk(mkStore({ [K]: 'auto', [FK]: '1' })).free() === false, '저장값이 auto + 따로 두기면 따로 두기는 끈 것으로(같이 켜지지 않음)');
  t(mk(mkStore({ [K]: 'under', [FK]: '1', [PK]: '{"x":"a"}' })).freePos() === null && mk(mkStore({ [K]: 'under', [PK]: '{깨짐' })).freePos() === null, '깨진 둔 자리는 없음(null)');
  const bad = { getItem(){ throw new Error('x'); }, setItem(){ throw new Error('x'); } };
  let b = null; try{ b = mk(bad); b.press('v'); b.press('free'); b.setFreePos({ x: 0.1, y: 0.1 }); }catch(_){ b = null; }
  t(b && b.mode() === 'right' && b.free() && b.freePos().x === 0.1, '저장소가 던져도 서지 않는다(이 실행 동안은 고른 값)');

  /* 2절 — 단추 넷 */
  const P = L.pick;
  const eq = (s, m, f) => s.mode === m && s.free === f;
  t(eq(P({ mode: 'right', free: true }, 'auto'), 'auto', false), '자동 · 따로 두기도 끈다');
  t(eq(P({ mode: 'auto', free: false }, 'h'), 'under', false) && eq(P({ mode: 'left', free: true }, 'h'), 'under', true), '가로메뉴 · 따로 두기는 그대로');
  t(eq(P({ mode: 'auto', free: false }, 'v'), 'right', false) && eq(P({ mode: 'under', free: true }, 'v'), 'right', true), '세로메뉴 · 처음 누르면 오른쪽 · 따로 두기는 그대로');
  t(eq(P({ mode: 'right', free: false }, 'v'), 'left', false) && eq(P({ mode: 'left', free: false }, 'v'), 'right', false), '세로메뉴 · 한 번 더 누르면 오른쪽 ↔ 왼쪽');
  t(eq(P({ mode: 'under', free: false }, 'free'), 'under', true) && eq(P({ mode: 'left', free: false }, 'free'), 'left', true), '따로 두기 · 가로 · 세로 모양 그대로 켠다');
  t(eq(P({ mode: 'auto', free: false }, 'free'), 'under', true), '따로 두기 · 자동이면 가로로 켠다');
  t(eq(P({ mode: 'right', free: true }, 'free'), 'right', false), '따로 두기 · 다시 누르면 끈다(모양 그대로)');
  let threw = false; try{ P({ mode: 'auto', free: false }, 'x'); }catch(_){ threw = true; }
  t(threw, '모르는 단추는 던진다');
  const st = mkStore({}); const a = mk(st);
  a.press('v'); a.press('free');
  t(st.m[K] === 'right' && st.m[FK] === '1' && a.mode() === 'right' && a.free(), 'press 는 고른 값을 바꾸고 저장한다');
  a.press('auto');
  t(st.m[K] === 'auto' && st.m[FK] === '0' && !a.free(), 'press 자동 · 따로 두기 끈 것도 저장');
  a.setFreePos({ x: 0.4, y: 0.6 }, false);
  t(a.freePos().x === 0.4 && !(PK in st.m), '끄는 동안(save=false)은 기억만 · 저장 안 함');
  a.setFreePos({ x: 0.4, y: 0.6 });
  t(JSON.parse(st.m[PK]).y === 0.6, '놓으면 저장');
  a.setFreePos(null);
  t(a.freePos() === null && st.m[PK] === 'null', '«처음 자리로» 는 둔 자리를 지운다');
  let threw2 = false; try{ a.setFreePos({ x: NaN, y: 1 }); }catch(_){ threw2 = true; }
  t(threw2, '모르는 자리 값은 던진다(조용히 저장하지 않음)');

  /* 3절 — 세로 판정 */
  const W = L.wantVertical, lim = 700, H = L.HYST;
  t(W({ mode: 'auto', underBottom: lim - 1, limit: lim, wasVertical: false }) === false, 'auto · 아래 자리가 들어가면 가로');
  t(W({ mode: 'auto', underBottom: lim, limit: lim, wasVertical: false }) === false, 'auto · 딱 맞으면 가로(경계값)');
  t(W({ mode: 'auto', underBottom: lim + 1, limit: lim, wasVertical: false }) === true, 'auto · 창 끝을 넘으면 세로');
  t(W({ mode: 'auto', underBottom: lim - H + 1, limit: lim, wasVertical: true }) === true, 'auto · 세로에서 막 들어갈 만큼은 아직 세로(깜빡임 막기)');
  t(W({ mode: 'auto', underBottom: lim - H, limit: lim, wasVertical: true }) === false, 'auto · 여유가 생기면 가로로 돌아온다');
  t(H > 0, '되돌아오기 여유가 있다 — ' + H);
  t(W({ mode: 'under', underBottom: lim + 500, limit: lim, wasVertical: true }) === false, 'under · 늘 가로');
  t(W({ mode: 'right', underBottom: 0, limit: lim, wasVertical: false }) === true && W({ mode: 'left', underBottom: 0, limit: lim, wasVertical: false }) === true, 'right · left · 늘 세로');

  /* 4절 — 세로 자리 */
  const S = L.placeSide, E = L.EDGE;
  const base = { prefer: 'right', bodyLeft: 400, bodyRight: 460, centerY: 300, chipW: 30, chipH: 50, viewW: 1000, viewH: 800, gap: 6 };
  const o = (x) => Object.assign({}, base, x);
  const p1 = S(base);
  t(p1.left === 466 && p1.top === 275 && !p1.flipped, '오른쪽 · 몸 오른쪽 · 세로 가운데 — ' + JSON.stringify(p1));
  const p2 = S(o({ bodyLeft: 940, bodyRight: 990 }));
  t(p2.flipped && p2.left === 940 - 6 - 30, '오른쪽 · 화면 오른쪽 끝이면 몸 왼쪽으로 — ' + JSON.stringify(p2));
  const p5 = S(o({ prefer: 'left' }));
  t(p5.left === 400 - 6 - 30 && p5.top === 275 && !p5.flipped, '왼쪽 · 몸 왼쪽 · 세로 가운데 — ' + JSON.stringify(p5));
  const p6 = S(o({ prefer: 'left', bodyLeft: 20, bodyRight: 60 }));
  t(p6.flipped && p6.left === 66, '왼쪽 · 화면 왼쪽 끝이면 몸 오른쪽으로 — ' + JSON.stringify(p6));
  const p7 = S(o({ prefer: 'left', bodyLeft: E + 6 + 30, bodyRight: 100 }));
  t(!p7.flipped && p7.left === E, '왼쪽 · 딱 들어가면 그대로(경계값) — ' + JSON.stringify(p7));
  const p3 = S(o({ centerY: 790 }));
  t(p3.top === 800 - 50 - E, '아래로 넘치면 화면 안으로 — ' + p3.top);
  const p4 = S(o({ centerY: 0, bodyLeft: -100, bodyRight: -90, viewW: 120 }));
  t(p4.top === E && p4.left >= E, '위 · 왼쪽으로 넘쳐도 화면 안 — ' + JSON.stringify(p4));

  /* 4-2절 — ▾ 메뉴가 펼칠 쪽 */
  const M = L.menuSide;
  t(M({ chipRight: 400, centerX: 430 }) === 'left' && M({ chipRight: 440, centerX: 430 }) === 'right', '메뉴 묶음이 캐릭터 가운데보다 왼쪽이면 왼쪽 · 걸치거나 오른쪽이면 오른쪽');
  t(M({ chipRight: 430, centerX: 430 }) === 'left' && M({ chipRight: 430.01, centerX: 430 }) === 'right', '경계 — 오른쪽 끝이 가운데와 같으면 왼쪽, 넘으면 오른쪽');

  /* 5절 — 따로 둔 자리 */
  const F = L.placeFree;
  const q1 = F({ pos: { x: 0.5, y: 0.25 }, chipW: 60, chipH: 26, viewW: 1000, viewH: 800 });
  t(q1.left === 500 && q1.top === 200, '비율 → 좌표 — ' + JSON.stringify(q1));
  const q2 = F({ pos: { x: 3, y: -2 }, chipW: 60, chipH: 26, viewW: 1000, viewH: 800 });
  t(q2.left === 1000 - 60 - E && q2.top === E, '화면 밖이면 안쪽으로 — ' + JSON.stringify(q2));
  const q3 = F({ pos: { x: 0, y: 1 }, chipW: 60, chipH: 26, viewW: 1000, viewH: 800 });
  t(q3.left === E && q3.top === 800 - 26 - E, '끝(0 · 1)도 EDGE 만큼 띄운다 — ' + JSON.stringify(q3));
  const rt = L.toRatio(250, 200, 1000, 800);
  t(rt.x === 0.25 && rt.y === 0.25, '좌표 → 비율');
  t(L.toRatio(1, 1, 0, 800) === null && L.toRatio(1, 1, 1000, 0) === null, '창 크기 0 이면 모름(null)');
  const D = L.DRAG_MIN;
  t(D >= 8, '끌기 문턱이 있다 — ' + D + 'px');
  t(!L.dragStarted(D - 1, 0) && L.dragStarted(D, 0) && L.dragStarted(0, -D) && !L.dragStarted(D * 0.7, D * 0.7 - 1), '끌기 문턱 — 덜 움직이면 클릭 · 문턱부터 끌기(대각선 포함)');
  return r;
}

say('── 1 ~ 5절');
judge(SRC).forEach(([ok, msg]) => chk(ok, msg));

say('── 6절 배선');
{
  const app = read('app.js') || '';
  const chip = read('status/status-chip.js') || '';
  const sp = read('launcher/settings-panel.js') || '';
  const html = read('desk-companion-prototype.html') || '';
  const store = read('shared/account-store.js') || '';
  const made = (app.match(/TwChipSide\.createChipSide\(/g) || []).length;
  chk(made === 1, 'app.js 가 고른 값을 한 번만 만든다 — ' + made);
  chk((app.match(/chipSide: chipSideMod/g) || []).length === 3, '상태칩 · 설정 창 · 끌기에 같은 것을 넘긴다');
  chk(/drag: \(\)=>seatPointerMod\.drag\(\) \|\| chipDragMod\.active\(\)/.test(app), '메뉴를 끄는 동안도 desktop-run 끌기 표시에 들어간다');
  chk(/chipSide\.wantVertical\(\{ mode: chipSide\.mode\(\)/.test(chip) && /chipSide\.placeSide\(/.test(chip) && /chipSide\.placeFree\(/.test(chip), '상태칩 배치가 규칙을 부른다');
  chk(/chipSide\.press\(b\.dataset\.pick\)/.test(sp), '설정 창 단추가 press 로 바꾼다');
  chk(/resetAllWinPositions\(\)\{[\s\S]{0,400}chipSide\.setFreePos\(null\)/.test(sp), '창 위치 초기화가 따로 둔 메뉴도 되돌린다');
  const picks = ((html.match(/id="fsChipSide"[\s\S]*?<\/span>\s*<\/div>/) || [''])[0].match(/data-pick="(\w+)"/g) || []).map(x => x.slice(11, -1));
  chk(picks.join() === load(SRC).BUTTONS.join(), '설정 단추 넷이 BUTTONS 와 같다 — ' + picks.join(' '));
  const at = (f) => html.indexOf('parts/' + f);
  chk(at('shared/chip-side.js') > 0 && at('shared/chip-side.js') < at('app.js') && at('status/chip-drag.js') > 0 && at('status/chip-drag.js') < at('app.js'), 'html 이 chip-side · chip-drag 를 app.js 보다 먼저 싣는다');
  chk(['tw.chipSide', 'tw.chipFree', 'tw.chipFreePos'].every((k) => store.includes("'" + k + "'")), '저장 키 셋이 기기 칸 목록에 있다');
}

say('── 7절 mutation test');
{
  const muts = [
    ['처음 값 right', SRC.replace("const DEFAULT_MODE = 'auto';", "const DEFAULT_MODE = 'right';")],
    ['되돌아오기 여유 없음', SRC.replace('if(a.wasVertical) return a.underBottom > a.limit - HYST;', '')],
    ['경계 >=', SRC.replace('  return a.underBottom > a.limit;', '  return a.underBottom >= a.limit;')],
    ['under 도 auto 처럼', SRC.replace("if(a.mode !== 'auto') return false;", '')],
    ['left 는 세로 아님', SRC.replace("if(a.mode === 'right' || a.mode === 'left') return true;", "if(a.mode === 'right') return true;")],
    ['왼쪽으로 안 넘김', SRC.replace('if(left + a.chipW > a.viewW - EDGE){ left = leftOf; flipped = true; }', '')],
    ['왼쪽 끝에서 안 넘김', SRC.replace('if(left < EDGE){ left = rightOf; flipped = true; }', '')],
    ['왼쪽을 안 봄', SRC.replace("if(a.prefer === 'left'){", 'if(false){')],
    ['세로 가운데 아님', SRC.replace('a.centerY - a.chipH / 2', 'a.centerY')],
    ['세로 두 번 눌러도 오른쪽', SRC.replace("if(btn === 'v') return { mode: s.mode === 'right' ? 'left' : 'right', free: s.free };", "if(btn === 'v') return { mode: 'right', free: s.free };")],
    ['가로가 따로 두기를 끔', SRC.replace("if(btn === 'h') return { mode: 'under', free: s.free };", "if(btn === 'h') return { mode: 'under', free: false };")],
    ['자동이 따로 두기를 남김', SRC.replace("if(btn === 'auto') return { mode: 'auto', free: false };", "if(btn === 'auto') return { mode: 'auto', free: s.free };")],
    ['자동 + 따로 두기 허용', SRC.replace("{ mode: s.mode === 'auto' ? 'under' : s.mode, free: true }", '{ mode: s.mode, free: true }')],
    ['저장된 auto + 따로 두기를 믿음', SRC.replace("let free = read(FREE_KEY) === '1' && mode !== 'auto';", "let free = read(FREE_KEY) === '1';")],
    ['화면 밖 자리를 안 당김', SRC.replace('const left = Math.max(EDGE, Math.min(a.viewW - a.chipW - EDGE, a.pos.x * a.viewW));', 'const left = a.pos.x * a.viewW;')],
    ['펼칠 쪽 경계 <', SRC.replace('return a.chipRight <= a.centerX ? ', 'return a.chipRight < a.centerX ? ')],
    ['펼칠 쪽 늘 오른쪽', SRC.replace("return a.chipRight <= a.centerX ? 'left' : 'right';", "return 'right';")],
    ['끌기 문턱 없음', SRC.replace('function dragStarted(dx, dy){ return Math.hypot(dx, dy) >= DRAG_MIN; }', 'function dragStarted(){ return true; }')],
    ['끄는 동안도 저장', SRC.replace("if(save !== false) write(POS_KEY", "write(POS_KEY")],
    ['모양 저장 안 함', SRC.replace('if(n.mode !== mode){ mode = n.mode; write(KEY, mode); }', 'if(n.mode !== mode){ mode = n.mode; }')],
    ['따로 두기 저장 안 함', SRC.replace("write(FREE_KEY, free ? '1' : '0');", '')],
    ['모르는 단추 받음', SRC.replace("throw new Error('[chip-side] 모르는 단추 · ' + btn);", "return s;")],
    ['깨진 둔 자리 받음', SRC.replace('return !!p && typeof p === \'object\' && Number.isFinite(p.x) && Number.isFinite(p.y);', 'return !!p;')],
  ];
  for(const [name, m] of muts){
    let red = false;
    try{ red = judge(m).some(([ok]) => !ok); }catch(_){ red = true; }
    chk(m !== SRC && red, name + ' → 빨강' + (m === SRC ? ' — 바꿀 글을 못 찾음' : ''));
  }
}

say(`\n${fail ? '✗' : '✓'} ${pass} 통과 · ${fail} 실패`);
console.log(pass + ' · ' + fail);
process.exit(fail ? 1 : 0);
