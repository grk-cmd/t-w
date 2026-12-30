/* sim-color-box.js — 색 상자(shared/color-box.js) — node checks/run.js color-box
   ★ 왜 이 검사가 있는가 — 앱 창은 «항상 위» 라 <input type="color"> 의 별도 창이 뒤로 깔렸다(B-1214-10).
     디자인 창 · 글자색 팝업이 앱 화면 안의 색 상자를 쓰는지, 상자가 고른 자리의 색을 그대로 내는지 본다.
   ・1절: 색 계산 — 왕복 · 경계(검정 · 하양 · 색조 0/360 · 틀린 글)
   ・2절: 가짜 문서에서 끌기 — 누름 · 움직임 · 밖으로 나감 · 손 뗌 · 색조 막대 · set
   ・3절: 배선 — 받은 문서에만 그린다 · html · smoke 순서 · 팝업에 color 입력이 없다
   ・4절: mutation test */
'use strict';
const fs = require('fs');
const path = require('path');
const read = (f) => { try{ return fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n'); }catch(_){ return null; } };
const SRC = read('color-box.js'), HTML = read('desk-companion-prototype.html'), SMOKE = read('smoke.js');
const WD = read('wardrobe.js'), ED = read('myhome-edit.js');
if(!SRC || !HTML || !SMOKE || !WD || !ED){ console.log('✗ 원본을 못 찾음 — node checks/run.js color-box 로 돌린다'); process.exit(2); }

let fail = 0;
const chk = (ok, msg) => { console.log((ok ? '  ✓ ' : '  ✗ ') + msg); if(!ok) fail++; };
const load = (src) => { const m = { exports: {} }; new Function('module', 'window', src)(m, {}); return m.exports; };

function mkDoc(){
  const made = [];
  const el = (tag) => { const L = {}; const e = { tag, style: {}, children: [], className: '', value: '',
    appendChild(c){ e.children.push(c); return c; }, addEventListener(t, f){ (L[t] = L[t] || []).push(f); },
    fire(t, ev){ (L[t] || []).forEach(f => f(ev || {})); }, setPointerCapture(id){ e.cap = id; },
    getBoundingClientRect: () => ({ left: 50, top: 20, width: 140, height: 100 }),
    getContext: () => ({ fillRect(){ e.draws = (e.draws || 0) + 1; }, createLinearGradient: () => ({ addColorStop(){} }) }) };
    made.push(e); return e; };
  return { made, createElement: el };
}
function open(P, hex, keepFocus){
  const doc = mkDoc(), picks = [], dones = [];
  const box = P.createColorBox({ doc, hex, onPick: c => picks.push(c), onDone: c => dones.push(c), keepFocus });
  return { doc, picks, dones, box, canvas: box.sv.children[0], cursor: box.sv.children[1] };
}
const at = (x, y) => ({ clientX: 50 + x, clientY: 20 + y, pointerId: 7 });
const last = (a) => a[a.length - 1];

const CASES = [
  ['색 왕복 — 어떤 색이든 되돌리면 같은 색', (P) => {
    for(const c of ['#000000', '#ffffff', '#888888', '#c0392b', '#27ae60', '#1e3fa0', '#8e44ad', '#ff0001', '#010203', '#f1c40f', '#00ffff']){ const q = P.hexToHsv(c); if(P.hsvToHex(q.h, q.s, q.v) !== c) return false; }
    return true; }],
  ['색조 360 은 0 과 같은 빨강 · 틀린 글은 하양', (P) => P.hsvToHex(360, 1, 1) === '#ff0000' && P.hsvToHex(0, 1, 1) === '#ff0000' && P.hexToHsv('zz').v === 1 && P.hexToHsv(undefined).s === 0],
  ['처음 표식 — 지금 색 자리', (P) => { const o = open(P, '#ff0000'); return o.cursor.style.left === '140px' && o.cursor.style.top === '0px' && Number(o.box.hue.value) === 0; }],
  ['누르면 그 자리 색 · 표식도 그 자리', (P) => { const o = open(P, '#ff0000'); o.canvas.fire('pointerdown', at(70, 50)); return last(o.picks) === '#804040' && o.cursor.style.left === '70px' && o.cursor.style.top === '50px' && o.canvas.cap === 7; }],
  ['상자 밖으로 끌면 끝 색에 멈춘다', (P) => { const o = open(P, '#00ff00'); o.canvas.fire('pointerdown', at(70, 50)); o.canvas.fire('pointermove', at(900, -50)); const a = last(o.picks), edge = o.cursor.style.left; o.canvas.fire('pointermove', at(-9, 900)); return a === '#00ff00' && edge === '140px' && o.cursor.style.left === '0px' && last(o.picks) === '#000000'; }],
  ['안 누르고 지나가면 아무 일 없음', (P) => { const o = open(P, '#ff0000'); o.canvas.fire('pointermove', at(70, 50)); return o.picks.length === 0; }],
  ['끄는 동안 onDone 없음 · 손을 떼면 한 번 · 뗀 뒤엔 안 따라온다', (P) => { const o = open(P, '#ff0000'); o.canvas.fire('pointerdown', at(70, 50)); o.canvas.fire('pointermove', at(140, 0)); const mid = o.dones.length;
    o.canvas.fire('pointerup'); const n = o.picks.length; o.canvas.fire('pointermove', at(10, 10)); return mid === 0 && o.dones.join() === '#ff0000' && o.picks.length === n; }],
  ['색조 막대 — 채도 · 명도는 두고 색조만', (P) => { const o = open(P, '#ff0000'); const d = o.canvas.draws; o.box.hue.value = '240'; o.box.hue.fire('input'); const k = o.dones.length; o.box.hue.fire('change'); return last(o.picks) === '#0000ff' && o.canvas.draws > d && k === 0 && o.dones.join() === '#0000ff'; }],
  ['set — 표식 · 막대만 옮기고 고른 것으로 치지 않는다', (P) => { const o = open(P, '#ff0000'); o.box.set('#00ff00'); return Number(o.box.hue.value) === 120 && o.cursor.style.left === '140px' && o.picks.length === 0; }],
  ['keepFocus — 막대를 직접 끈다: 양 끝 · 밖 · 손 뗌 한 번 · 뗀 뒤 안 따라옴 · 기본 동작 막음', (P) => { const o = open(P, '#ff0000', true), hu = o.box.hue; let pd = 0; hu.fire('mousedown', { preventDefault(){ pd++; } }); o.canvas.fire('mousedown', { preventDefault(){ pd++; } });
    hu.fire('pointermove', at(70, 5)); const idle = o.picks.length; hu.fire('pointerdown', at(5, 5)); const a = last(o.picks); hu.fire('pointermove', at(70, 5)); const b = last(o.picks), v = Number(hu.value);
    hu.fire('pointermove', at(999, 5)); const c = Number(hu.value), k = o.dones.length; hu.fire('pointerup'); const n = o.picks.length; hu.fire('pointermove', at(20, 5));
    return pd === 2 && idle === 0 && a === '#ff0000' && b === '#00ffff' && v === 180 && c === 360 && k === 0 && o.dones.length === 1 && o.picks.length === n; }],
  ['keepFocus 를 안 주면 막대는 브라우저 기본 끌기 그대로(꾸미기)', (P) => { const o = open(P, '#ff0000'); let pd = 0; o.box.hue.fire('mousedown', { preventDefault(){ pd++; } }); o.box.hue.fire('pointerdown', at(70, 5)); return pd === 0 && o.picks.length === 0; }],
  ['받은 문서로만 만든다(디자인 창은 자식 창 문서)', (P) => open(P, '#ff0000').doc.made.length === 4],
];
console.log('── 1 · 2. 실제 호출');
const API = load(SRC);
for(const [what, f] of CASES) chk(f(API), what);

console.log('── 3. 배선');
const before = (s, a, b) => s.indexOf(a) >= 0 && s.indexOf(a) < s.indexOf(b);
const popup = (s) => s.slice(s.indexOf('function _mhOpenColorPopup'), s.indexOf('window._mhOpenColorPopup ='));
const WIRE = [
  ['html — 꾸미기 · app.js 보다 먼저', () => before(HTML, '"parts/shared/color-box.js"', '"parts/character/wardrobe.js"') && before(HTML, '"parts/shared/color-box.js"', '"parts/app.js"')],
  ['smoke PRELOAD — 꾸미기보다 먼저', () => before(SMOKE, "PRELOAD.push('color-box.js')", "PRELOAD.push('wardrobe.js')")],
  ['두 화면이 같은 상자를 쓴다', () => /TwColorBox\.createColorBox/.test(popup(ED)) && /TwColorBox\.createColorBox/.test(WD)],
  ['색 팝업에 <input type="color"> 가 없다(창이 뒤로 깔린다)', () => !/<input type="color"/.test(popup(ED).replace(/\/\/.*$/gm, ''))],
];
for(const [what, f] of WIRE) chk(f(), what);

console.log('── 4. mutation test');
const BREAKS = [
  ['v=1-y/SV_H', 'v=y/SV_H', '위아래가 뒤집힘'],
  ['if(dragging) pickFromEvent(e)', 'pickFromEvent(e)', '안 눌러도 따라옴'],
  ["dragging=false; onDone", 'onDone', '손을 떼도 계속 따라옴'],
  ['Math.max(0,Math.min(SV_W,e.clientX-rect.left))', '(e.clientX-rect.left)', '밖으로 나가면 색이 깨짐'],
  ["draw(); onPick(hsvToHex(h,s,v)); });\n  hue.addEventListener('change'", "onPick(hsvToHex(h,s,v)); });\n  hue.addEventListener('change'", '색조를 바꿔도 상자 색이 그대로'],
  ['if(h<0) h+=360;', '', '음수 색조'],
  ['if(opts.keepFocus){', '{', '꾸미기 막대까지 직접 끌기'],
  ['if(hueDragging) hueFromEvent(e)', 'hueFromEvent(e)', '막대가 안 눌러도 따라옴'],
];
for(const [a, b, what] of BREAKS){
  if(SRC.split(a).length !== 2){ chk(false, '고칠 자리를 못 찾음 — ' + what); continue; }
  const P = load(SRC.replace(a, () => b));
  chk(CASES.some(([, f]) => { try{ return !f(P); }catch(_){ return true; } }), what + ' → 빨강');
}
console.log(fail ? '✗ 빨강 ' + fail : '✓ 빨강 0');
process.exit(fail ? 1 : 0);
