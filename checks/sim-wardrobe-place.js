/* 📐 sim-wardrobe-place.js — 꾸미기 창 · 미리보기 창 자리(wardrobe-place.js) — node checks/run.js wardrobe-place
   ・1절: 기억 없음 → 두 창을 묶어 가운데 · 미리보기는 꾸미기 창 왼쪽에 붙음 · 같은 높이
   ・2절: 기억한 자리 · 화면 밖이면 안으로 · 좁은 화면 · 이상한 저장값
   ・방금 입은 파츠 구도(partFrame) — 진짜 원근 계산으로 되비춰 다 들어오는지 · 이미 보이면 안 건드리는지
   ・3절: mutation test — 가운데 계산 · 붙이기 · 화면 안 당기기를 하나씩 깨면 빨강 */

const fs = require('fs');
const path = require('path');

const SRC_PATH = path.join(__dirname, 'wardrobe-place.js');
if(!fs.existsSync(SRC_PATH)){ console.log('✗ wardrobe-place.js 를 못 찾음 — node checks/run.js wardrobe-place 로 돌릴 것'); process.exit(2); }
const SRC = fs.readFileSync(SRC_PATH, 'utf8');

let fail = 0;
const chk = (ok, msg) => { console.log((ok ? '  ✓ ' : '  ✗ ') + msg); if(!ok) fail++; };
const load = (src) => { const m = { exports: {} }; new Function('module', 'window', src)(m, undefined); return m.exports; };

const P = { w: 360, h: 520 }, V = { w: 320, h: 420 };
const base = () => ({ vw: 1920, vh: 1080, panel: P, preview: V, saved: null });

/* 경우마다 [이름, 입력, 판정] — mutation test에서 같은 표를 다시 돈다 */
const CASES = [
  ['기억 없음 → 묶음 가운데(왼쪽 여백 = 오른쪽 여백)', base(), (r) => { const L = r.preview.x, R = 1920 - (r.panel.x + P.w); return Math.abs(L - R) <= 1; }],
  ['  세로도 가운데(큰 창 기준)', base(), (r) => r.panel.y === Math.round((1080 - 520) / 2)],
  ['  미리보기는 꾸미기 창 왼쪽에 8px 띄워 붙고 같은 높이', base(), (r) => r.preview.x === r.panel.x - 8 - V.w && r.preview.y === r.panel.y],
  ['기억한 자리 그대로', { ...base(), saved: { x: 900, y: 100 } }, (r) => r.panel.x === 900 && r.panel.y === 100 && r.preview.x === 900 - 8 - 320],
  ['기억이 오른쪽 화면 밖 → 안으로', { ...base(), saved: { x: 5000, y: 100 } }, (r) => r.panel.x === 1920 - 360 - 8],
  ['기억이 왼쪽으로 너무 감 → 미리보기까지 화면 안', { ...base(), saved: { x: 0, y: 100 } }, (r) => r.preview.x === 8 && r.panel.x === 8 + 320 + 8],
  ['기억이 아래 화면 밖 → 안으로', { ...base(), saved: { x: 900, y: 5000 } }, (r) => r.panel.y === 1080 - 520 - 8],
  ['기억이 위 화면 밖 → 안으로', { ...base(), saved: { x: 900, y: -300 } }, (r) => r.panel.y === 8],
  ['좁은 화면(500px) → 꾸미기 창이 화면 안 · 미리보기도 화면 안(겹침)', { vw: 500, vh: 700, panel: P, preview: V, saved: null }, (r) => r.panel.x >= 8 && r.panel.x + 360 <= 500 - 8 && r.preview.x === 8],
  ['이상한 저장값(NaN) → 가운데로', { ...base(), saved: { x: NaN, y: 1 } }, (r) => { const L = r.preview.x, R = 1920 - (r.panel.x + P.w); return Math.abs(L - R) <= 1; }],
];
const runAll = (api) => CASES.map(([name, inp, ok]) => { let r = null; try{ r = api.placeGroup(inp); }catch(_){} return [name, !!r && ok(r), r]; });

console.log('=== 1 · 2. 자리 ===');
const api = load(SRC);
runAll(api).forEach(([name, ok, r]) => chk(ok, name + (ok ? '' : ' (받은 값: ' + JSON.stringify(r) + ')')));
chk(api.isPos({ x: 1, y: 2 }) && !api.isPos(null) && !api.isPos({ x: 1 }) && !api.isPos({ x: Infinity, y: 0 }), 'isPos — 유한한 x · y 둘 다 있을 때만');

/* 카드 사진 — 몸 상자의 여덟 꼭짓점을 카메라로 비춰 잘라 낸 카드 안에 있는지 */
const SNAPS = [['보통 몸', { x: 0.6, y: 1.2, z: 0.4 }, 640, 670], ['날개로 넓은 몸', { x: 2.4, y: 1.2, z: 0.6 }, 640, 670], ['두꺼운 몸', { x: 0.8, y: 1, z: 1.4 }, 640, 670], ['좁은 화면', { x: 0.6, y: 1.2, z: 0.4 }, 300, 700]];
function snapOk(api, size, w, h){
  const card = { w: 120, h: 150 }, f = api.snapFrame({ size, fov: 32, view: { w, h }, card }), t = Math.tan(16 * Math.PI / 180), c = f.crop;
  if(Math.abs(c.w / c.h - 0.8) > 1e-6 || c.x < -1e-6 || c.y < -1e-6 || c.w > w + 1e-6 || c.h > h + 1e-6) return null;
  let far = 0;
  for(const sx of [-1, 1]) for(const sy of [-1, 1]) for(const sz of [-1, 1]){
    const d = f.dist - sz * size.z / 2, px = w / 2 + (sx * size.x / 2) / (d * t) * h / 2, py = h / 2 - (sy * size.y / 2) / (d * t) * h / 2;
    far = Math.max(far, Math.abs(px - w / 2) / (c.w / 2), Math.abs(py - h / 2) / (c.h / 2));
  }
  return far;   // 1 이하면 다 들어옴 · 너무 작으면 점처럼 보임
}
const snapAll = (api) => SNAPS.map(([name, size, w, h]) => { const r = snapOk(api, size, w, h); return [name, r !== null && r <= 0.9 && r >= 0.8, r]; });
snapAll(api).forEach(([name, ok, r]) => chk(ok, '카드 사진 — ' + name + ': 머리부터 발까지 여백을 두고 들어온다 (' + r + ')'));

/* 방금 입은 파츠 — 기본 구도(키 1.45 · 거리 1.5배)에서 상자 꼭짓점을 카메라로 비춰 본다. 상자는 보는 지점 기준 월드 좌표 */
const corners = (b, pitch, lift) => { const c = Math.cos(pitch), s = Math.sin(pitch), out = []; for(const x of b.x) for(const y0 of b.y) for(const z of b.z){ const y = y0 - lift; out.push({ r: x, u: y * c - z * s, d: y * s + z * c }); } return out; };
const T16 = Math.tan(16 * Math.PI / 180), DIST = 2.2;
const reach = (b, dist, aspect, pitch, lift) => Math.max(...corners(b, pitch, lift).map((p) => Math.max(Math.abs(p.u), Math.abs(p.r) / aspect) / ((dist - p.d) * T16)));   // 1 이하면 다 보인다
const HAT = { x: [-0.3, 0.3], y: [0.1, 0.5], z: [-0.3, 0.3] }, BEARD = { x: [-0.25, 0.25], y: [-0.65, -0.4], z: [0.1, 0.35] }, PANTS = { x: [-0.2, 0.2], y: [-0.95, -0.7], z: [-0.15, 0.15] };
const WIDE = { x: [0.3, 1.1], y: [-0.5, 0.3], z: [-0.3, 0.3] }, TALL = { x: [-0.2, 0.2], y: [0.5, 1.1], z: [-0.2, 0.2] }, FAR = { x: [-0.2, 0.2], y: [-9, -8.6], z: [-0.2, 0.2] };
const frame = (api, b, o) => { const a = Object.assign({ dist: DIST, maxDist: DIST * 3, fov: 32, aspect: 0.8, pitch: 0 }, o); return api.partFrame(Object.assign(a, { pts: corners(b, a.pitch, 0) })); };
const shown = (b, o = {}) => (api) => { const f = frame(api, b, o); return !!f && reach(b, f.dist, o.aspect || 0.8, o.pitch || 0, f.lift) <= 1; };
const FRAMES = [
  ['이미 다 보이는 모자 → 구도를 안 건드린다', (api) => frame(api, HAT) === null],
  ['얼굴 아래로 잘린 수염 → 다 들어온다', shown(BEARD)],
  ['하의 → 다 들어온다', shown(PANTS)],
  ['  보이던 위쪽은 그대로 보인다', (api) => { const f = frame(api, PANTS); return Math.abs(f.lift + f.dist * T16 - DIST * T16) < 1e-6; }],
  ['  점처럼 작아지지 않는다(거리 두 배 안)', (api) => frame(api, PANTS).dist < DIST * 2],
  ['옆으로 벗어난 책상 위 파츠 → 다 들어온다', shown(WIDE)],
  ['  좁은 미리보기 칸에서도', shown(WIDE, { aspect: 0.5, maxDist: DIST * 9 })],
  ['위로 벗어난 파츠 → 다 들어온다', shown(TALL)],
  ['내려다보는 각도에서도 하의가 다 들어온다', shown(PANTS, { pitch: 0.5 })],
  ['  많이 내려다봐 이미 다 보이면 그대로', (api) => frame(api, PANTS, { pitch: 0.8 }) === null],
  ['올려다보는 각도에서도 하의가 다 들어온다', shown(PANTS, { pitch: -0.5 })],
  ['너무 먼 파츠 → 거리 상한을 안 넘고 파츠를 비춘다', (api) => { const f = frame(api, FAR); return f.dist === DIST * 3 && reach(FAR, f.dist, 0.8, 0, f.lift) <= 1; }],
  ['잰 점이 없으면 안 건드린다', (api) => api.partFrame({ pts: [], dist: 2, maxDist: 6, fov: 32, aspect: 1, pitch: 0 }) === null],
];
const frameAll = (api) => FRAMES.map(([name, ok]) => { try{ return [name, ok(api)]; }catch(_){ return [name, false]; } });
frameAll(api).forEach(([name, ok]) => chk(ok, '입은 파츠 — ' + name));

console.log('\n=== 3. mutation test ===');
const BREAKS = [
  ['가운데 계산을 왼쪽 끝으로', 'else { x = (o.vw - total) / 2 + vw + GAP;', 'else { x = 0;'],
  ['미리보기를 안 붙이고 0 에', 'const px = Math.max(MARGIN, x - GAP - vw);', 'const px = 0;'],
  ['화면 안으로 안 당김', 'x = clamp(x, minX, Math.max(minX, o.vw - pw - MARGIN));', ''],
];
BREAKS.forEach(([name, from, to]) => {
  const broken = SRC.replace(from, to);
  if(broken === SRC){ chk(false, '  ' + name + ' — 바꿀 줄을 못 찾음(코드가 바뀌었다)'); return; }
  const allOk = runAll(load(broken)).every(([, ok]) => ok);
  chk(!allOk, '  ' + name + ' → 빨강');
});

[['넓이를 안 봄', 'o.size.x * o.card.h / o.card.w, ', ''], ['두께를 안 봄', ' + o.size.z / 2;', ';'], ['잘리는 만큼을 안 봄', ' * (o.view.h / h)', '']].forEach(([name, from, to]) => {
  const broken = SRC.replace(from, to);
  chk(broken !== SRC && snapAll(load(broken)).some(([, ok]) => !ok), '  카드 사진 — ' + name + ' → 빨강');
});

[['이미 보여도 움직임', "if(!o.pts.length || fits(s)) return null;", 'if(!o.pts.length) return null;\n  return { dist, lift };'], ['아래로 안 넓힘', 'Math.min(-h, s.lo - pad)', '-h'], ['위로 안 넓힘', 'Math.max(h, s.hi + pad)', 'h'], ['옆을 안 봄', 'side: side / o.aspect', 'side: 0'], ['칸 비율을 안 봄', 'side: side / o.aspect', 'side'],
  ['보던 위쪽을 놓침', 'const top = Math.max(h, s.hi + pad)', 'const top = s.hi + pad'], ['거리 상한을 안 지킴', 'dist = Math.min(want, o.maxDist);', 'dist = want;'], ['멀면 파츠를 안 비춤', 'over ? (s.lo + s.hi) / 2 : ', ''], ['각도를 안 봄', 'const t = Math.tan(o.fov * Math.PI / 360), cp = Math.cos(o.pitch), sp = Math.sin(o.pitch);', 'const t = Math.tan(o.fov * Math.PI / 360), cp = -1, sp = 0;']].forEach(([name, from, to]) => {
  const broken = SRC.replace(from, () => to);
  chk(broken !== SRC && frameAll(load(broken)).some(([, ok]) => !ok), '  입은 파츠 — ' + name + ' → 빨강');
});

if(fail){ console.log('✗ 실패 ' + fail + '건'); process.exit(1); }
console.log('전부 통과 ✅');
