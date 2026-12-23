/* sim-chip-drag.js — 📌 따로 둔 메뉴 끌기(parts/status/chip-drag.js)를 가짜 창 · 문서에서 실제로 돌려 본다
   실행: node checks/run.js sim-chip-drag
   ・1절 따로 두기가 아니면 · 오른쪽 단추 · 묶음 밖(열린 메뉴)이면 안 끈다
   ・2절 문턱 — 덜 움직이고 놓으면 보통 클릭(click 을 먹지 않음 · 자리 그대로)
   ・3절 끌기 — 칩이 바로 따라온다 · 끄는 동안 기억만 · 놓으면 저장 · 뒤따르는 click 한 번만 먹는다 · active()
   ・4절 화면 밖으로 끌면 안쪽에 · 뒤 창에서 놓아 mouseup 이 안 와도 다음 mousemove(buttons 0)로 끝낸다
   ・5절 배선(html · smoke) · 6절 mutation test */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for(const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, f.split('/').pop()]) if(fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const SRC = read('status/chip-drag.js');
const SIDE = read('shared/chip-side.js');
if(!SRC || !SIDE){ say('  ? 원본 못 찾음'); process.exit(2); }
const load = (src, name) => { const w = {}; new Function('window', 'module', src)(w, undefined); return w[name]; };

/* 가짜 세상 — 창 1000×800 · 칩은 (100, 200) 60×26 · 묶음 안 단추 btn · 묶음 밖(열린 메뉴) menu */
function world(src, opts){
  const o = opts || {};
  const L = load(SIDE, 'TwChipSide');
  const m = { [L.KEY]: 'under' }; if(o.free !== false) m[L.FREE_KEY] = '1';
  m[L.POS_KEY] = JSON.stringify({ x: 0.1, y: 0.25 });
  const store = { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  const side = L.createChipSide({ storage: store });
  const chip = { style: {}, getBoundingClientRect: () => ({ left: 100, top: 200, width: 60, height: 26 }) };
  const btn = { id: 'btn' }, menu = { id: 'menu' };
  const group = { contains: (t) => t === btn };
  const doc = { getElementById: (id) => id === 'myStatusChip' ? chip : id === 'myChipGroup' ? group : null };
  const ls = {};
  const win = { innerWidth: 1000, innerHeight: 800, addEventListener: (t, f) => { (ls[t] = ls[t] || []).push(f); } };
  const api = load(src, 'TwChipDrag').createChipDrag({ chipSide: side, doc, win });
  const fire = (t, e) => { const ev = Object.assign({ button: 0, buttons: 1, eaten: false, prevented: false, stopPropagation(){ this.eaten = true; }, preventDefault(){ this.prevented = true; } }, e); (ls[t] || []).forEach((f) => f(ev)); return ev; };
  return { L, side, store, chip, btn, menu, fire, api };
}

function judge(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const run = (w, fn) => fn();

  /* 1절 */
  {
    const w = world(src, { free: false });
    run(w, () => { w.fire('mousedown', { target: w.btn, clientX: 110, clientY: 210 }); w.fire('mousemove', { clientX: 300, clientY: 400 }); w.fire('mouseup', {}); });
    t(w.chip.style.left === undefined && !w.api.active() && w.fire('click', {}).eaten === false, '따로 두기가 아니면 안 끈다 · click 도 그대로');
  }
  {
    const w = world(src);
    run(w, () => { w.fire('mousedown', { target: w.btn, button: 2, clientX: 110, clientY: 210 }); w.fire('mousemove', { clientX: 300, clientY: 400, buttons: 2 }); });
    t(w.chip.style.left === undefined, '오른쪽 단추(회사원 모드 숨김 손짓)로는 안 끈다');
  }
  {
    const w = world(src);
    run(w, () => { w.fire('mousedown', { target: w.menu, clientX: 110, clientY: 210 }); w.fire('mousemove', { clientX: 300, clientY: 400 }); });
    t(w.chip.style.left === undefined, '묶음 밖(열린 ▾ 메뉴 · 이모티콘 상자)은 안 끈다');
  }
  /* 1-2 · 묶음 안 그림 끌기(💬 아이콘 img) — 따로 두기에선 막고, 아니면 그대로 */
  {
    const w = world(src), off = world(src, { free: false });
    t(w.fire('dragstart', { target: w.btn }).prevented === true, '따로 두기 · 묶음 안 그림 끌기는 막는다(mousemove 가 끊기지 않게)');
    t(w.fire('dragstart', { target: w.menu }).prevented === false && off.fire('dragstart', { target: off.btn }).prevented === false, '묶음 밖 · 따로 두기가 아니면 그림 끌기를 건드리지 않는다');
  }
  /* 2절 */
  {
    const w = world(src), D = w.L.DRAG_MIN;
    let click;
    run(w, () => { w.fire('mousedown', { target: w.btn, clientX: 110, clientY: 210 }); w.fire('mousemove', { clientX: 110 + D - 1, clientY: 210 }); w.fire('mouseup', {}); click = w.fire('click', {}); });
    t(w.chip.style.left === undefined && !w.api.active(), '문턱보다 덜 움직이면 안 옮긴다 — ' + (D - 1) + 'px');
    t(click.eaten === false && w.side.freePos().x === 0.1, '덜 움직이고 놓으면 보통 클릭 · 둔 자리 그대로');
  }
  /* 3절 */
  {
    const w = world(src);
    let saved0, during, act, click1, click2;
    run(w, () => {
      w.fire('mousedown', { target: w.btn, clientX: 110, clientY: 210 });
      w.fire('mousemove', { clientX: 310, clientY: 410 });
      during = { left: w.chip.style.left, top: w.chip.style.top, pos: w.side.freePos() };
      saved0 = w.store.m[w.L.POS_KEY]; act = w.api.active();
      w.fire('mouseup', {});
      click1 = w.fire('click', {});
      click2 = w.fire('click', {});   // 바로 이어 온 둘째 클릭(더블클릭)
     
    });
    t(during.left === '300px' && during.top === '400px', '끄는 동안 칩이 바로 따라온다 — ' + during.left + ' ' + during.top);
    t(during.pos.x === 0.3 && during.pos.y === 0.5 && JSON.parse(saved0).x === 0.1, '끄는 동안은 기억만(저장은 놓을 때)');
    t(act === true && !w.api.active(), '끄는 동안만 active()');
    t(JSON.parse(w.store.m[w.L.POS_KEY]).x === 0.3, '놓으면 저장');
    t(click1.eaten === true && click2.eaten === false, '끌고 놓은 뒤 click 한 번만 먹는다');
  }
  /* 4절 */
  {
    const w = world(src), E = w.L.EDGE;
    run(w, () => { w.fire('mousedown', { target: w.btn, clientX: 110, clientY: 210 }); w.fire('mousemove', { clientX: 5000, clientY: -900 }); });
    t(w.chip.style.left === (1000 - 60 - E) + 'px' && w.chip.style.top === E + 'px', '화면 밖으로 끌어도 안쪽에 — ' + w.chip.style.left + ' ' + w.chip.style.top);
    let eatenLater;
    run(w, () => { w.fire('mousemove', { clientX: 600, clientY: 600, buttons: 0 }); w.fire('mousedown', { target: w.menu, clientX: 600, clientY: 600 }); eatenLater = w.fire('click', {}).eaten; });
    t(!w.api.active() && JSON.parse(w.store.m[w.L.POS_KEY]).y === E / 800, 'mouseup 이 안 와도 다음 mousemove(buttons 0)로 끝내고 저장');
    t(eatenLater === false, '뒤 창에서 놓았으면 다음 진짜 클릭은 먹지 않는다');
    t(w.chip.style.left === (1000 - 60 - E) + 'px', '놓은 뒤 움직임은 따라오지 않는다');
  }
  return r;
}

say('── 1 ~ 4절');
judge(SRC).forEach(([ok, msg]) => chk(ok, msg));

say('── 5절 배선');
{
  const html = read('desk-companion-prototype.html') || '';
  const smoke = read('smoke.js') || read('../checks/smoke.js') || '';
  const at = (f) => html.indexOf('parts/' + f);
  chk(at('status/chip-drag.js') > 0 && at('status/chip-drag.js') < at('app.js'), 'html 이 app.js 보다 먼저 싣는다');
  chk(!smoke || /PRELOAD\.push\('chip-drag\.js'\)/.test(smoke), 'smoke 가 미리 싣는다' + (smoke ? '' : ' (smoke.js 를 못 찾아 건너뜀)'));
}

say('── 6절 mutation test');
{
  const muts = [
    ['따로 두기를 안 봄', SRC.replace('if(e.button !== 0 || !chipSide.free()) return;', 'if(e.button !== 0) return;')],
    ['오른쪽 단추도 끔', SRC.replace('if(e.button !== 0 || !chipSide.free()) return;', 'if(!chipSide.free()) return;')],
    ['묶음 밖도 끔', SRC.replace('if(!group || !group.contains(e.target)) return;', '')],
    ['문턱 없음', SRC.replace('if(!press.moved && !chipSide.dragStarted(dx, dy)) return;', '')],
    ['끄는 동안 저장', SRC.replace('chipSide.setFreePos(chipSide.toRatio(f.left, f.top, vw, vh), false);', 'chipSide.setFreePos(chipSide.toRatio(f.left, f.top, vw, vh));')],
    ['칩을 바로 안 옮김', SRC.replace("if(chip){ chip.style.left = f.left + 'px'; chip.style.top = f.top + 'px'; }", '')],
    ['화면 안으로 안 당김', SRC.replace('const f = chipSide.placeFree({ pos: raw, chipW: press.w, chipH: press.h, viewW: vw, viewH: vh });', "const f = { left: press.left + dx, top: press.top + dy };")],
    ['click 을 안 먹음', SRC.replace('      eatClick = true;\n', '')],
    ['click 을 계속 먹음', SRC.replace('    eatClick = false;\n    e.stopPropagation();', '    e.stopPropagation();')],
    ['뒤 창에서 놓으면 안 끝냄', SRC.replace("if(e.buttons === 0){ end(); return; }", '')],
    ['남은 click 표시를 안 지움', SRC.replace('    eatClick = false;   // 뒤 창에서', '    // 뒤 창에서')],
    ['그림 끌기를 안 막음', SRC.replace('if(group && group.contains(e.target)) e.preventDefault();', '')],
    ['그림 끌기를 늘 막음', SRC.replace("  function onDragStart(e){\n    if(!chipSide.free()) return;", "  function onDragStart(e){")],
    ['active 가 늘 거짓', SRC.replace('return { active: () => !!(press && press.moved) };', 'return { active: () => false };')],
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
