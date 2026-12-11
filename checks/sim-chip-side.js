/* sim-chip-side.js — 캐릭터 메뉴 버튼 자리 규칙(parts/shared/chip-side.js)을 실제로 돌려 본다
   실행: node checks/run.js sim-chip-side
   ・1절 고른 값 — 처음 값 auto · 저장된 값 · 모르는 값은 처음 값 · 고르면 저장 · 모르는 값은 던짐 · 바뀔 때만 알림
   ・2절 auto 판정 — 아래 자리가 창 끝을 넘을 때만 오른쪽 · 돌아올 땐 여유(HYST) · under/right 는 늘 그대로
   ・3절 오른쪽 자리 — 몸 오른쪽 · 화면 오른쪽 끝이면 몸 왼쪽 · 세로 가운데 · 화면 안으로
   ・4절 배선 — 상태칩 · 설정 창이 같은 값을 읽는다(app.js · html)
   ・5절 mutation test */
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
  const K = L.KEY;
  const mk = (st) => L.createChipSide({ storage: st });
  t(K === 'tw.chipSide', '저장 키는 tw.chipSide');
  t(mk(mkStore({})).mode() === 'auto', '처음 값은 auto');
  t(mk(mkStore({ [K]: 'right' })).mode() === 'right' && mk(mkStore({ [K]: 'under' })).mode() === 'under', '저장된 값을 읽는다');
  t(mk(mkStore({ [K]: 'left' })).mode() === 'auto', '모르는 저장값은 처음 값');
  const bad = { getItem(){ throw new Error('x'); }, setItem(){ throw new Error('x'); } };
  let b = null; try{ b = mk(bad); b.set('right'); }catch(_){ b = null; }
  t(b && b.mode() === 'right', '저장소가 던져도 서지 않는다(이 실행 동안은 고른 값)');
  const st = mkStore({}); const a = mk(st); const seen = [];
  const off = a.onChange((v) => seen.push(v));
  a.set('right'); a.set('right'); a.set('under');
  t(st.m[K] === 'under' && a.mode() === 'under', '고르면 저장한다');
  t(seen.join() === 'right,under', '바뀔 때만 알린다 — ' + seen.join());
  off(); a.set('auto');
  t(seen.length === 2, '뗀 뒤엔 알리지 않는다');
  let threw = false; try{ a.set('left'); }catch(_){ threw = true; }
  t(threw && a.mode() === 'auto', '모르는 자리는 던진다(조용히 저장하지 않음)');

  const W = L.wantRight, lim = 700, H = L.HYST;
  t(W({ mode: 'auto', underBottom: lim - 1, limit: lim, wasRight: false }) === false, 'auto · 아래 자리가 들어가면 아래');
  t(W({ mode: 'auto', underBottom: lim, limit: lim, wasRight: false }) === false, 'auto · 딱 맞으면 아래(경계값)');
  t(W({ mode: 'auto', underBottom: lim + 1, limit: lim, wasRight: false }) === true, 'auto · 창 끝을 넘으면 오른쪽');
  t(W({ mode: 'auto', underBottom: lim - H + 1, limit: lim, wasRight: true }) === true, 'auto · 오른쪽에서 막 들어갈 만큼은 아직 오른쪽(깜빡임 막기)');
  t(W({ mode: 'auto', underBottom: lim - H, limit: lim, wasRight: true }) === false, 'auto · 여유가 생기면 아래로 돌아온다');
  t(H > 0, '되돌아오기 여유가 있다 — ' + H);
  t(W({ mode: 'under', underBottom: lim + 500, limit: lim, wasRight: true }) === false, 'under · 늘 아래');
  t(W({ mode: 'right', underBottom: 0, limit: lim, wasRight: false }) === true, 'right · 늘 오른쪽');

  const P = L.placeSide, E = L.EDGE;
  const base = { bodyLeft: 400, bodyRight: 460, centerY: 300, chipW: 30, chipH: 50, viewW: 1000, viewH: 800, gap: 6 };
  const p1 = P(base);
  t(p1.left === 466 && p1.top === 275 && !p1.flipped, '몸 오른쪽 · 세로 가운데 — ' + JSON.stringify(p1));
  const p2 = P(Object.assign({}, base, { bodyLeft: 940, bodyRight: 990 }));
  t(p2.flipped && p2.left === 940 - 6 - 30, '화면 오른쪽 끝이면 몸 왼쪽으로 — ' + JSON.stringify(p2));
  const p3 = P(Object.assign({}, base, { centerY: 790 }));
  t(p3.top === 800 - 50 - E, '아래로 넘치면 화면 안으로 — ' + p3.top);
  const p4 = P(Object.assign({}, base, { centerY: 0, bodyLeft: -100, bodyRight: -90, viewW: 120 }));
  t(p4.top === E && p4.left >= E, '위 · 왼쪽으로 넘쳐도 화면 안 — ' + JSON.stringify(p4));
  return r;
}

say('── 1 · 2 · 3절');
judge(SRC).forEach(([ok, msg]) => chk(ok, msg));

say('── 4절 배선');
{
  const app = read('app.js') || '';
  const chip = read('status/status-chip.js') || '';
  const sp = read('launcher/settings-panel.js') || '';
  const html = read('desk-companion-prototype.html') || '';
  const store = read('shared/account-store.js') || '';
  const made = (app.match(/TwChipSide\.createChipSide\(/g) || []).length;
  chk(made === 1, 'app.js 가 고른 값을 한 번만 만든다 — ' + made);
  chk(/chipSide: chipSideMod,\n[\s\S]{0,40}?/.test(app) && (app.match(/chipSide: chipSideMod/g) || []).length === 2, '상태칩 · 설정 창에 같은 것을 넘긴다');
  chk(/chipSide\.wantRight\(\{ mode: chipSide\.mode\(\)/.test(chip) && /chipSide\.placeSide\(/.test(chip), '상태칩 배치가 규칙을 부른다');
  chk(/chipSide\.set\(b\.dataset\.side\)/.test(sp), '설정 창 단추가 고른 값을 바꾼다');
  const sides = (html.match(/id="fsChipSide"[\s\S]*?<\/span>\s*<\/div>/) || [''])[0].match(/data-side="(\w+)"/g) || [];
  chk(sides.map(x => x.slice(11, -1)).join() === load(SRC).MODES.join(), '설정 단추 셋이 MODES 와 같다 — ' + sides.join(' '));
  chk(html.indexOf('parts/shared/chip-side.js') > 0 && html.indexOf('parts/shared/chip-side.js') < html.indexOf('parts/app.js'), 'html 이 app.js 보다 먼저 싣는다');
  chk(/'tw\.chipSide'/.test(store), '저장 키가 기기 칸 목록에 있다');
}

say('── 5절 mutation test');
{
  const muts = [
    ['처음 값 right', SRC.replace("const DEFAULT_MODE = 'auto';", "const DEFAULT_MODE = 'right';")],
    ['되돌아오기 여유 없음', SRC.replace('if(a.wasRight) return a.underBottom > a.limit - HYST;', '')],
    ['경계 >=', SRC.replace('  return a.underBottom > a.limit;', '  return a.underBottom >= a.limit;')],
    ['under 도 auto 처럼', SRC.replace("if(a.mode !== 'auto') return false;", '')],
    ['왼쪽으로 안 넘김', SRC.replace('left = a.bodyLeft - a.gap - a.chipW; flipped = true;', 'flipped = true;')],
    ['세로 가운데 아님', SRC.replace('a.centerY - a.chipH / 2', 'a.centerY')],
    ['저장 안 함', SRC.replace('try{ if(storage) storage.setItem(KEY, mode); }catch(_){}', '')],
    ['모르는 값 받음', SRC.replace("if(!MODES.includes(v)) throw new Error('[chip-side] 모르는 자리 — ' + v);", '')],
    ['같은 값에도 알림', SRC.replace('    if(v === mode) return;\n', '')],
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
