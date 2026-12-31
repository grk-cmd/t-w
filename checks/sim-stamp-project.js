/* sim-stamp-project.js — 이미지 도장을 3D 면에 찍는 계산(shared/stamp-project.js) — node checks/run.js stamp-project
   ★ 왜 이 검사가 있는가 — 도장을 화면 격자로 칠하던 때, UV 섬이 갈라지는 자리의 칸을 버려 얼굴 안에 빈 줄이 남았다(B-1224-5).
     사람 · 동물 생성기가 같은 계산을 쓰는지, 보이는 면이 빈칸 없이 제자리에 칠해지는지 본다.
   ・1절: 보이는 면 — 섬이 갈라져도 빈칸 0 · 제자리 · 원근 · 회전 · 뒷면 · 가림 · 거울 배율 · 둘레 1px
   ・2절: 안 보이는 둘레 — 격자 · 감아 채우기는 한 메시만 · 두 칸 추정 · 이음새 버림 수
   ・3절: 배선 — 두 생성기가 같이 쓴다 · html · smoke 순서
   ・4절: mutation test */
'use strict';
const fs = require('fs');
const path = require('path');
const read = (f) => { try{ return fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n'); }catch(_){ return null; } };
const SRC = read('stamp-project.js'), HTML = read('desk-companion-prototype.html'), SMOKE = read('smoke.js'), CR = read('stamp.js'), AN = read('animal.js');
if(!SRC || !HTML || !SMOKE || !CR || !AN){ console.log('✗ 원본을 못 찾음 — node checks/run.js stamp-project 로 돌린다'); process.exit(2); }
let fail = 0;
const chk = (ok, msg) => { console.log((ok ? '  ✓ ' : '  ✗ ') + msg); if(!ok) fail++; };
const load = (src) => { const m = { exports: {} }; new Function('module', 'window', src)(m, {}); return m.exports; };

const SZ = 64, W = 200, H = 200;
const I4 = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
/* 직교 — 월드 x · y −1~1 이 화면 전체. 원근 — 세로 90°, 카메라는 원점에서 −z 를 본다 */
const PERSP = [1,0,0,0, 0,1,0,0, 0,0,-1.02,-1, 0,0,-0.2,0];
/* 색으로 자리를 아는 그림: R = u, G = v (0~255) · 불투명 */
const src = (() => { const n = 64, data = new Uint8ClampedArray(n * n * 4); for(let y = 0; y < n; y++) for(let x = 0; x < n; x++){ const k = (y * n + x) * 4; data[k] = (x + 0.5) * 4; data[k + 1] = (y + 0.5) * 4; data[k + 3] = 255; } return { data, w: n, h: n }; })();
/* 네모 하나 — 월드 모서리 넷(왼위 · 오위 · 왼아 · 오아)과 UV 상자 [u0, v0, u1, v1]. 앞면이 카메라 쪽 */
const quad = (c, uv, o) => { const [a, b, d, e] = c, U = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[0], uv[3]], [uv[2], uv[3]]], idx = (o && o.back) ? [0, 1, 2, 1, 3, 2] : [0, 2, 1, 1, 2, 3];
  return Object.assign({ pos: [].concat(a, b, d, e), uv: { getX: (i) => U[i][0], getY: (i) => U[i][1] }, index: { count: 6, getX: (i) => idx[i] }, paint: true, both: false, flip: false }, o); };
const flat = (x0, x1, z, uv, o) => quad([[x0, 1, z], [x1, 1, z], [x0, -1, z], [x1, -1, z]], uv, o);
const FULL = { cx: 100, cy: 100, w: 200, h: 200, rot: 0 };
const vis = (P, meshes, o) => { const dst = new Uint8ClampedArray(SZ * SZ * 4); const n = P.paintVisible(Object.assign({ dst, size: SZ, place: FULL, src, view: I4, proj: I4, W, H, meshes }, o)); return { n, at: (x, y) => Array.from(dst.slice((y * SZ + x) * 4, (y * SZ + x) * 4 + 4)) }; };
const near = (a, b, e) => Math.abs(a - b) <= e;
const allIn = (r, x0, x1, y0, y1, f) => { for(let y = y0; y < y1; y++) for(let x = x0; x < x1; x++) if(!f(r.at(x, y), x, y)) return false; return true; };

const CASES = [
  /* 왼쪽 절반은 텍스처 왼쪽 0~25px, 오른쪽 절반은 떨어진 섬 38~64px */
  ['섬이 갈라진 면 — 두 섬 모두 빈칸 0 · 화면에서 이어지는 자리의 색', (P) => { const r = vis(P, [flat(-1, 0, 0, [0, 0, 25 / 64, 1]), flat(0, 1, 0, [38 / 64, 0, 1, 1])]);
    return allIn(r, 0, 25, 0, 64, (p, x, y) => p[3] === 255 && near(p[0], (x + 0.5) / 25 * 128, 4) && near(p[1], (y + 0.5) * 4, 4)) && allIn(r, 38, 64, 0, 64, (p, x) => p[3] === 255 && near(p[0], 128 + (x - 38 + 0.5) / 26 * 128, 4)); }],
  ['섬 둘레는 1px 까지만 번진다', (P) => { const r = vis(P, [flat(-0.5, 0.5, 0, [20 / 64, 20 / 64, 40 / 64, 40 / 64])]); return r.at(20, 30)[3] === 255 && r.at(19, 30)[3] === 255 && r.at(17, 30)[3] === 0 && r.at(42, 30)[3] === 0; }],
  ['맞닿은 두 섬 — 번진 값이 이웃의 제 값을 덮지 않는다', (P) => { const L = flat(-1, 0, 0, [0, 0, 0.5, 1]), R = flat(0.5, 1, 0, [0.5, 0, 1, 1]);
    return [[L, R], [R, L]].every((ms) => { const r = vis(P, ms); return near(r.at(31, 30)[0], 126, 5) && near(r.at(32, 30)[0], 193, 5); }); }],
  ['도장 밖은 안 칠하고 칠한 수를 돌려준다', (P) => { const r = vis(P, [flat(-1, 1, 0, [0, 0, 1, 1])], { place: { cx: 100, cy: 100, w: 100, h: 100, rot: 0 } }); return r.n === 32 * 32 && r.at(16, 16)[3] === 255 && r.at(15, 16)[3] === 0 && r.at(48, 30)[3] === 0; }],
  ['회전 — 90° 돌리면 그림의 왼쪽이 화면 위로', (P) => { const r = vis(P, [flat(-1, 1, 0, [0, 0, 1, 1])], { place: { cx: 100, cy: 100, w: 200, h: 200, rot: Math.PI / 2 } }); return near(r.at(10, 50)[0], 202, 4) && near(r.at(10, 50)[1], 214, 4); }],
  ['뒷면은(양면 재질이어도) 안 칠한다 · 거울 배율(flip)이면 앞뒤가 바뀐다', (P) => vis(P, [flat(-1, 1, 0, [0, 0, 1, 1], { back: true, both: true })]).n === 0 && vis(P, [flat(-1, 1, 0, [0, 0, 1, 1], { back: true })]).n === 0 && vis(P, [flat(-1, 1, 0, [0, 0, 1, 1], { back: true, flip: true })]).n === SZ * SZ && vis(P, [flat(-1, 1, 0, [0, 0, 1, 1], { flip: true })]).n === 0],
  ['가림 — 앞의 다른 메시(귀)가 덮은 곳은 안 칠하고, 그 메시도 안 칠한다', (P) => { const r = vis(P, [flat(-1, 1, -1, [0, 0, 1, 1]), flat(-1, 0, 0, [0.6, 0, 0.9, 1], { paint: false })]); return r.at(10, 30)[3] === 0 && r.at(50, 30)[3] === 255 && near(r.at(50, 30)[0], 202, 4); }],
  ['가림 — 뒤에 있는 면은 앞면을 안 가린다 · 양면 재질은 뒷면도 가린다', (P) => { const back = (both) => [flat(-1, 1, -1, [0, 0, 1, 1]), flat(-1, 1, 0, [0, 0, 1, 1], { paint: false, back: true, both })];
    return vis(P, [flat(-1, 1, 0, [0, 0, 1, 1]), flat(-1, 1, -1, [0, 0, 1, 1], { paint: false })]).n === SZ * SZ && vis(P, back(false)).n === SZ * SZ && vis(P, back(true)).n === 0; }],
  ['원근 · 비스듬한 면 — 자리가 맞고 스스로를 안 가린다', (P) => { const r = vis(P, [quad([[-1, 0.8, -2], [1, 0.8, -6], [-1, -0.8, -2], [1, -0.8, -6]], [0, 0, 1, 1])], { proj: PERSP });
    return r.n === SZ * SZ && allIn(r, 2, 62, 2, 62, (p, x, y) => { const s = (x + 0.5) / 64, z = 2 + 4 * s, X = -1 + 2 * s, Y = 0.8 - 1.6 * (y + 0.5) / 64; return near(p[0], (X / z + 1) * 128, 5) && near(p[1], (1 - Y / z) * 128, 5); }); }],
  ['카메라 뒤의 면은 안 칠한다', (P) => vis(P, [flat(-1, 1, 2, [0, 0, 1, 1]), flat(-1, 1, 2, [0, 0, 1, 1], { back: true })], { proj: PERSP }).n === 0],
  ['거울 그림 — 좌우만 뒤집힌다', (P) => { const m = P.mirrorImage(src); return m.w === 64 && m.data[0] === src.data[63 * 4] && m.data[(5 * 64 + 2) * 4 + 1] === src.data[(5 * 64 + 61) * 4 + 1] && m.data[3] === 255; }],

  ['격자 — 회전한 자리로 쏘고 맞힌 점은 «보임»', (P) => { const pts = []; const g = P.gridHits({ N: 2, place: { cx: 50, cy: 60, w: 20, h: 40, rot: Math.PI / 2 }, wrapMesh: null, wrap: () => 9, cast: (x, y) => { pts.push([Math.round(x), Math.round(y)]); return { x: 0.5, y: 0.5, m: 1 }; } });
    return pts.length === 9 && pts[0].join() === '70,50' && pts[2].join() === '70,70' && pts[8].join() === '30,70' && g.hits.every((h) => h.seen) && g.wrapN === 0; }],
  ['감아 채우기 — 그 메시에 맞은 점만 넘기고, 채운 점은 «보임» 이 아니다', (P) => { let got = null; const g = P.gridHits({ N: 2, place: FULL, wrapMesh: 'face', cast: (x, y) => (y < 50 ? { x: 0.5, y: 0.5, m: 'face' } : y < 150 ? { x: 0.1, y: 0.1, m: 'body' } : null),
      wrap: (own, N, missed) => { got = own.map((h) => !!h).join() + '|' + missed.join(); own[7] = { x: 0.6, y: 0.6 }; return 1; } });
    return got === 'true,true,true,false,false,false,false,false,false|false,false,false,false,false,false,true,true,true' && g.wrapN === 1 && g.hits[7].m === 'face' && !g.hits[7].seen && g.hits[4].m === 'body'; }],
  ['가장자리 추정 — 두 칸까지 · 0~1 밖과 다른 그림판 메시는 안 채운다', (P) => { const g = (f, N) => P.gridHits({ N: N || 6, place: FULL, wrapMesh: null, wrap: () => 0, cast: f }).hits, i = (x) => Math.round(x / 200 * 6);
    const a = g((x) => (i(x) >= 4 ? { x: 0.1 * i(x), y: 0.5, m: 1 } : null)), b = g((x) => (i(x) >= 4 ? { x: 0.3 * (i(x) - 4), y: 0.5, m: 1 } : null)), c = g((x) => (i(x) >= 4 ? { x: 0.5, y: 0.5, m: 1, other: true } : null)), d = g((x) => (i(x) >= 4 ? { x: 0.5, y: 0.5, m: i(x) } : null));
    return Math.abs(a[3].x - 0.3) < 1e-9 && a[2] && !a[2].seen && !a[1] && !b[3] && !c[3] && !d[3]; }],
  ['둘레 칠하기 — 다 «보임» 인 칸은 건너뛰고, 나머지만 칠한다 · 이음새 · 다른 메시는 버리고 센다', (P) => {
    const p = (x, y) => ({ x, y, distanceTo: (q) => Math.hypot(x - q.x, y - q.y) }), h = (x, y, o) => Object.assign({ x, y, p: p(x, y), m: 1, seen: true }, o);
    const go = (hits) => { const dst = new Uint8ClampedArray(SZ * SZ * 4); const n = P.paintHidden({ dst, size: SZ, hits, N: 1, src, uvScale: () => 1 }); return { n, a: dst[(20 * SZ + 20) * 4 + 3], b: dst[(26 * SZ + 26) * 4 + 3] }; };
    const A = h(0.25, 0.25), B = h(0.48, 0.25), C = h(0.25, 0.48), D = h(0.48, 0.48);
    const r1 = go([A, B, C, D]), r2 = go([A, B, C, h(0.48, 0.48, { seen: false })]), r3 = go([A, B, C, h(0.95, 0.95, { seen: false })]), r4 = go([A, B, C, h(0.48, 0.48, { seen: false, m: 2 })]), r5 = go([A, B, C, { x: 0.48, y: 0.48, other: true, m: 3 }]), r6 = go([A, B, C, { x: 0.45, y: 0.45, m: 1 }]), r7 = go([A, B, C, null]);
    return r1.n === 0 && !r1.a && !r1.b && r2.n === 0 && !r2.a && r2.b === 255 && r3.n === 1 && !r3.b && r4.n === 1 && !r4.b && r5.n === 0 && !r5.b && r6.n === 1 && r7.n === 0; }],
];
console.log('── 1 · 2. 실제 호출');
const API = load(SRC);
for(const [what, f] of CASES) chk(f(API), what);

console.log('── 3. 배선');
const before = (s, a, b) => s.indexOf(a) >= 0 && s.indexOf(a) < s.indexOf(b);
for(const n of ['character/animal.js', 'creator/stamp.js', 'app.js']) chk(before(HTML, '"parts/shared/stamp-project.js"', '"parts/' + n + '"'), 'html — ' + n + ' 보다 먼저');
chk(/PRELOAD\.push\('stamp-project\.js'\)/.test(SMOKE), 'smoke PRELOAD');
for(const [n, s] of [['사람', CR], ['동물', AN]]) chk(['gridHits', 'paintHidden', 'paintVisible'].every((k) => s.includes('TwStampProject.' + k + '(')) && s.indexOf('TwStampProject.paintHidden(') < s.indexOf('TwStampProject.paintVisible(') && !/function (drawTri|sampleSrc|extrapolateUVs)/.test(s), n + ' 생성기 — 공용 계산을 쓰고(둘레 먼저 · 보이는 면 나중) 제 래스터를 따로 두지 않는다');
chk(/_canvasForMesh\(o\)\.draw===draw/.test(AN) && /_stampMesh\(o, paints\.has\(o\)\)/.test(AN), '동물 — 그림판이 다른 메시(귀)는 가리기만 한다');

console.log('── 4. mutation test');
const BREAKS = [
  ['if(!front && !m.both) continue;', '', '뒷면도 앞을 가림'],
  ['if(front && m.paint)', 'if(m.paint)', '뒷면까지 칠함'],
  [' !== m.flip', '', '거울 배율을 안 봄'],
  ['|| hidden(s)) return;', ') return;', '가려진 곳까지 칠함'],
  ['s.dist > far + bias', 's.dist > far - bias', '스스로를 가림'],
  ['if(done[k] && !inside) return;', '', '번진 값이 이웃을 덮음'],
  ['const EDGE_PX = 1;', 'const EDGE_PX = 4;', '너무 번짐'],
  ['u = (dx * cs + dy * sn)', 'u = (dx * cs - dy * sn)', '회전 방향'],
  ['+ 1) / 2 * W, y:', '+ 1) / 2 * W + 6, y:', '6px 밀림'],
  ['if(!(a.w > 1e-6 && b.w > 1e-6 && c.w > 1e-6)) continue;', '', '카메라 뒤를 칠함'],
  ['if(h.some((q) => !q || q.other) || h.every((q) => q.seen)) return;', 'if(h.some((q) => !q || q.other)) return;', '보이는 칸도 격자로 칠함'],
  ['{ dropped++; return; }', 'return;', '버린 수를 안 셈'],
  ['h[0].m === h[1].m && h[1].m === h[2].m ?', 'true ?', '다른 메시끼리 이음'],
  ['const EXTRA_MAX = 2;', 'const EXTRA_MAX = 6;', '추정을 끝까지'],
  ['if(u1.m !== u2.m) continue;', '', '다른 메시끼리 추정'],
  ['h.m === o.wrapMesh ? h : null', 'true ? h : null', '다른 메시에서 감아 감'],
  ['src.w - 1 - x) * 4', 'x) * 4', '거울이 안 뒤집힘'],
];
for(const [a, b, what] of BREAKS){
  if(SRC.split(a).length !== 2){ chk(false, '고칠 자리를 못 찾음 — ' + what); continue; }
  const P = load(SRC.replace(a, () => b));
  chk(CASES.some(([, f]) => { try{ return !f(P); }catch(_){ return true; } }), what + ' → 빨강');
}
console.log(fail ? '✗ 빨강 ' + fail : '✓ 빨강 0');
process.exit(fail ? 1 : 0);
