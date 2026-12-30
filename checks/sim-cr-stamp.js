/* sim-cr-stamp.js — 🖼 생성기 이미지 도장(creator/stamp.js) 동작
   실행:  node sim-cr-stamp.js   (러너 스테이징 또는 저장소 루트에서)
   ★ 왜 이 검사가 있는가 — 도장은 «격자 · 빗금 자국» · «턱이 덜 찍힘» · «밖으로 나가 손잡이를 못 누름» 제보를 여러 번 고친 곳이다.
     app.js 에서 모듈로 옮겼으니(C 구역 떼기 w4) 켜기 · 불러오기 · 초기화 · 찍기(진짜 래스터) · 손잡이를 가짜 DOM 위에서 돌려 고정한다.
   ・1절: 모드 — 켜기(지우개 끄기 · 버튼 · 패널 · 띄운 그림 자리 · 커서) · 끄기 · clearStampState(그림 · 배치는 남김)
   ・2절: 불러오기 · 초기화 — 그림 아님 무시 · 처음 배치(짧은 변 × 0.4 · 가운데 · 회전 0) · 만진 뒤(dirty)면 비율만 · (true) 는 위치까지
   ・3절: 찍기 — 얼굴 위 픽셀만 칠함 · 되돌리기 한 칸 · 감은눈 표시 · 90% 밖이면 안 찍음 · 20% 넘게 밖이면 알림 · 대칭(치우치면 거울 · 가운데면 생략) ·
     투명한 둘레는 비율에 안 셈 · 진단 기록 한 줄 · 안내 · 기록 숫자(59% · 348 / 841 · 41%) · 감아 칠함 수
   ・6절: stampCoverage(순수) — 보이는 점만 셈 · 알파 경계 7/8 · 다 투명하면 0 · 상자 반 칸 둘레 · 한쪽만 보이는 그림 · 가로 · 세로로 긴 그림 · 칸 안 어디든
   ・4절: 손잡이 — 끌기 이동 · Shift 가운데 맞춤 · 회전 Shift 15° · 모서리 최소 20 · dirty
   ・5절: 입구 전제 · 7절: mutation test */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => process.stdout.write(s + '\n');
console.log = () => {};   // 모듈이 남기는 진단 로그([도장] 얼굴 밖 격자점 …)는 판정과 무관 — 출력만 줄인다
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, f.split('/').pop()]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const MOD = read('creator/stamp.js'), PROJ = read('shared/stamp-project.js');
if (!MOD || !PROJ) { say('  ? 원본 못 찾음 — stamp.js'); process.exit(2); }
const projWin = {}; new Function('window', 'module', PROJ)(projWin, undefined);   // 칠하는 계산은 진짜(shared/stamp-project.js)
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const SZ = 64;   // 그림 층 한 변(작게 — 래스터를 빨리)

function el(id, extra) {
  const L = {};
  return Object.assign({ id, style: {}, src: '', value: '', classList: { s: new Set(), toggle(c, on) { on ? this.s.add(c) : this.s.delete(c); }, remove(c) { this.s.delete(c); }, contains(c) { return this.s.has(c); } },
    addEventListener(t, f) { (L[t] = L[t] || []).push(f); }, fire(t, e) { (L[t] || []).forEach((f) => f(Object.assign({ preventDefault() {}, stopPropagation() {}, pointerId: 1 }, e))); },
    setPointerCapture() {}, click() { this.fire('click', {}); } }, extra || {});
}
/* 그림 층 · 오프스크린 캔버스 — 쓴 픽셀을 그대로 들고 있다 */
function canvas2d(w, h) {
  const c = { width: w, height: h };
  const ctx = { imageSmoothingEnabled: false, imageSmoothingQuality: '', globalCompositeOperation: 'source-over', _img: null, draws: [],
    drawImage(src) { this.draws.push(src); if (src && src.srcData) this._src = src.srcData; },
    getImageData(x, y, W, H) { return { data: this._src ? this._src(W, H) : new Uint8ClampedArray(W * H * 4) }; },
    createImageData(W, H) { return { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) }; },
    putImageData(img) { this._img = img; }, save() {}, restore() {}, translate() {}, scale() {} };
  c.getContext = () => ctx; c.ctx = ctx;
  return c;
}
class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } clone() { return new V3(this.x, this.y, this.z); } distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); } }

/* 세계: 미리보기 200×200. 얼굴은 화면 [faceL, faceR] 가로 범위 — 그 안이면 uv = 화면/200(같은 비율), 3D 점은 화면/100 */
function world(src, o = {}) {
  const log = { toasts: [], hist: 0, blits: 0, drops: 0, listeners: {}, notes: [] };
  const ids = ['stampOverlay', 'stampOverlayImg', 'stampBtn', 'stampPanel', 'stampApply', 'stampCancel', 'stampReset', 'stampThumb'];
  const E = {}; ids.forEach((i) => { E[i] = el(i); });
  E.creatorPreview = el('creatorPreview', { offsetLeft: 10, offsetTop: 20, getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }) });
  const handles = {}; ['tl', 'tr', 'bl', 'br', 'rot', 'reset'].forEach((k) => { handles[k] = el('h-' + k); });
  E.stampOverlay.querySelector = (q) => handles[q.replace('.stamp-h-', '')] || null;
  (o.drop || []).forEach((k) => { delete E[k]; });
  const created = [];
  const doc = { getElementById: (i) => E[i] || null, createElement: () => { const c = canvas2d(0, 0); created.push(c); return c; } };
  const layer = canvas2d(SZ, SZ);
  const faceL = o.faceL === undefined ? 0 : o.faceL, faceR = o.faceR === undefined ? 200 : o.faceR;
  let ndc = null;
  const paintStrokeMod = { _pndc: { x: 0, y: 0 }, _pray: { ray: { origin: new V3(0, 0, 5), direction: new V3(0, 0, -1) }, setFromCamera(n) { ndc = { x: n.x, y: n.y }; } } };
  const face = {};
  /* 같은 얼굴의 메시 — 화면 점 넷을 3D 로(화면/100). seamAt 이면 두 조각이고 오른쪽 조각의 UV 가 0.25 건너뛴다 */
  const faceMesh = (paint) => {
    const pos = [], uv = [], idx = [], add = (x0, x1, du) => { const b = uv.length; [[x0, 0], [x1, 0], [x0, 200], [x1, 200]].forEach(([x, y]) => { pos.push(x / 100, y / 100, 0); uv.push([x / 200 + du, y / 200]); }); idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); };
    if (faceL < faceR) { if (o.seamAt === undefined) add(faceL, faceR, 0); else { add(faceL, o.seamAt, 0); add(o.seamAt, faceR, 0.25); } }
    return { pos, uv: { getX: (i) => uv[i][0], getY: (i) => uv[i][1] }, index: { count: idx.length, getX: (i) => idx[i] }, paint, both: false, flip: false };
  };
  const partPaintMod = {
    _picIntersect: (ray, ms) => { if (ms[0] !== face || !ndc) return null; const sx = (ndc.x + 1) * 100, sy = (1 - ndc.y) * 100; if (sx < faceL || sx > faceR) return null;
      return { uv: { x: sx / 200 + (o.seamAt !== undefined && sx > o.seamAt ? 0.25 : 0), y: sy / 200 }, point: new V3(sx / 100, sy / 100, 0) }; },   // seamAt: 그 오른쪽은 UV 가 0.25 건너뛴다(이음새)
    _stampMesh: (m, paint) => faceMesh(paint), _stampWrapCenter: () => null, _stampWrapFill: () => o.wrapN || 0, _wdPicUvScale: () => 1,   // wrapN: 감아 칠한 수를 그대로 돌려준다(진단 기록 시험)
  };
  const st = { stampMode: false, stampImg: null, stampDirty: !!o.dirty, stampPlace: { cx: 0, cy: 0, w: 120, h: 120, rot: 0, aspect: 1 },
    cBase: o.noBase ? null : { face }, cCam: { matrixWorldInverse: { elements: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1] }, projectionMatrix: { elements: [1,0,0,0, 0,-1,0,0, 0,0,1,0, -1,1,0,1] } }, symmetry: !!o.symmetry, crStep: o.step || 2, blinkEdited: false };
  /* 도장 그림 — 8×8 빨강(알파 255 · o.alpha(x, y) 가 있으면 그 알파) */
  const img = { naturalWidth: 8, naturalHeight: o.imgH || 8, srcData: (W, H) => { const d = new Uint8ClampedArray(W * H * 4); for (let k = 0; k < d.length; k += 4) { const q = k / 4; d[k] = 255; d[k + 3] = o.alpha ? o.alpha(q % W, Math.floor(q / W)) : 255; } return d; } };
  class FR { readAsDataURL(f) { this.onload({ target: { result: 'data:' + f.name } }); } }
  class Img { set src(v) { this._s = v; this.naturalWidth = o.loadW || 100; this.naturalHeight = o.loadH || 50; this.onload(); } get src() { return this._s; } }
  const winL = (t, f) => { (log.listeners[t] = log.listeners[t] || []).push(f); };
  const T = new Function('window', 'document', 'FileReader', 'Image', 'addEventListener', 'module', 'TwStampProject', src + '\nreturn window.TwCrStamp;')({}, doc, FR, Img, winL, undefined, projWin.TwStampProject);
  const out = T.createCrStamp({
    CANVAS_SZ: SZ, crState: st, paintStrokeMod, partPaintMod,
    _crDropEraser: () => { log.drops++; }, actC: () => layer, blit: () => { log.blits++; }, isDrawStep: () => o.drawStep !== false,
    pushHistory: () => { log.hist++; }, toast: (m) => log.toasts.push(m), diagNote: (m) => log.notes.push(m),
  });
  const px = (x, y) => { const off = created.find((c) => c.ctx._img); if (!off || !layer.ctx.draws.includes(off)) return null; const d = off.ctx._img.data, k = (y * SZ + x) * 4; return [d[k], d[k + 3]]; };
  const win = (t, e) => (log.listeners[t] || []).forEach((f) => f(Object.assign({ shiftKey: false }, e)));
  return { out, log, st, E, handles, img, layer, px, win, created, T };
}

function behave(src) {
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let w = null, err = null;
  try { w = world(src); } catch (e) { err = e; }
  const NAMES = ['bindStampOverlay', 'cancelStamp', 'clearStampState', 'commitStamp', 'loadStampFromFile', 'resetStampPlacement', 'setStampMode'];
  t(!err && w && Object.keys(w.out).sort().join() === NAMES.join(), '만들 때 던지지 않고 내놓는 이름 일곱' + (err ? ' — ' + String(err.message || err).slice(0, 80) : ''));
  if (!w) return r;

  w.st.stampImg = w.img; w.st.stampPlace = { cx: 100, cy: 80, w: 40, h: 30, rot: 0.5, aspect: 1 };
  w.out.setStampMode(true);
  const ov = w.E.stampOverlay.style;
  t(w.st.stampMode && w.log.drops === 1 && w.E.stampBtn.classList.contains('on') && w.E.stampPanel.style.display === 'flex' && w.E.stampApply.style.display === 'inline-block' && w.E.stampReset.style.display === 'inline-block'
    && w.E.creatorPreview.style.cursor === 'crosshair', '켜기 — 지우개 끄기 · 버튼 on · 패널 · (그림이 있으면) 찍기 · 취소 · 초기화 버튼 · 커서 crosshair');
  t(ov.display === 'block' && ov.left === (10 + 100 - 20) + 'px' && ov.top === (20 + 80 - 15) + 'px' && ov.width === '40px' && ov.height === '30px' && ov.transform === 'rotate(0.5rad)', '띄운 그림 — 캔버스 오프셋 + 배치(가운데 기준) · 크기 · 회전');
  w.out.cancelStamp();
  t(!w.st.stampMode && !w.E.stampBtn.classList.contains('on') && w.E.stampPanel.style.display === 'none' && ov.display === 'none', '끄기(cancelStamp) — 모드 · 버튼 · 패널 · 띄운 그림 끔');
  w.out.setStampMode(true); w.out.clearStampState();
  t(!w.st.stampMode && w.E.stampApply.style.display === 'none' && w.E.stampOverlay.style.display === 'none' && w.st.stampImg === w.img && w.st.stampPlace.w === 40, 'clearStampState — 화면은 닫고 그림 · 배치는 남긴다(다음 캐릭터에서 다시 쓰게)');
  const w0 = world(src, { drawStep: false }); w0.out.setStampMode(true);
  t(w0.E.creatorPreview.style.cursor === 'default', '그리기 단계가 아니면 커서 default');

  w = world(src);
  w.out.loadStampFromFile({ type: 'text/plain', name: 'a.txt' });
  t(!w.st.stampImg && !w.st.stampMode, '그림이 아닌 파일은 무시');
  w.out.loadStampFromFile({ type: 'image/png', name: 'a.png' });
  let p = w.st.stampPlace;
  t(w.st.stampImg && near(p.aspect, 2) && near(p.w, 80) && near(p.h, 40) && p.cx === 100 && p.cy === 100 && p.rot === 0 && w.st.stampMode && w.E.stampOverlayImg.src === 'data:a.png' && w.E.stampThumb.style.display === 'inline-block',
    '처음 불러오기 — 짧은 변 × 0.4 너비 · 비율대로 높이 · 가운데 · 회전 0 · 모드 켬 · 미리보기 그림');
  w = world(src, { dirty: true }); w.st.stampPlace = { cx: 30, cy: 40, w: 50, h: 60, rot: 1, aspect: 1 };
  w.out.loadStampFromFile({ type: 'image/png', name: 'b.png' });
  p = w.st.stampPlace;
  t(p.cx === 30 && p.w === 50 && p.rot === 1 && near(p.aspect, 2), '크기 · 회전을 만진 뒤(dirty)면 그림만 바꾸고 배치는 그대로(비율만 새로)');
  w.st.stampImg = { naturalWidth: 100, naturalHeight: 25 };
  w.out.resetStampPlacement();
  p = w.st.stampPlace;
  t(near(p.w, 80) && near(p.h, 20) && p.rot === 0 && p.cx === 30 && !w.st.stampDirty, '초기화(↺) — 크기 · 회전만 처음대로 · 위치는 그대로 · dirty 풀기');
  w.out.resetStampPlacement(true);
  t(w.st.stampPlace.cx === 100 && w.st.stampPlace.cy === 100, '초기화(true · 패널 버튼) — 위치까지 가운데로');

  /* 찍기 — 화면 (80~120, 80~120) 정사각형 = uv 0.4~0.6 = 그림 층 25.6~38.4 px */
  const stamp = (o2, place) => { const x = world(src, o2); x.st.stampImg = x.img; x.st.stampPlace = Object.assign({ cx: 100, cy: 100, w: 40, h: 40, rot: 0, aspect: 1 }, place || {}); x.out.commitStamp(); return x; };
  w = stamp({ step: 3 });
  const inP = w.px(32, 32), outP = w.px(5, 5);
  t(inP && inP[0] === 255 && inP[1] === 255 && outP && outP[1] === 0, '찍기 — 도장 자리 픽셀은 그림 색 · 알파 그대로, 밖은 그대로(투명)');
  t(w.log.hist === 1 && w.log.blits === 1 && w.st.blinkEdited && w.layer.ctx.draws.length === 1 && w.layer.ctx.globalCompositeOperation === 'source-over', '되돌리기 한 칸 · 그림 층에 한 번 얹기 · 화면 갱신 · 감은눈(3단계)이면 표시');
  t(w.px(24, 32)[1] === 0 && w.px(40, 32)[1] === 0, '가장자리 바깥(도장 자리 밖 1~2px)은 칠하지 않는다');
  w = stamp({ faceL: 300 });
  t(w.log.toasts[0] === '도장이 캐릭터 밖에 있어요. 얼굴 위로 옮겨주세요' && !w.layer.ctx.draws.length && w.log.blits === 0, '격자점 90% 넘게 얼굴 밖 — 안 찍고 알린다');
  w = stamp({ faceL: 100 });
  t(/^도장 일부가 얼굴을 벗어나 잘렸어요 \(\d+%만 찍힘\)$/.test(w.log.toasts[0] || '') && w.px(36, 32)[1] === 255 && w.px(28, 32)[1] === 0, '20% 넘게 밖 — 찍고 «n%만 찍힘» 알림 · 얼굴 위만 칠함');
  t(/^\[도장\] 보이는 점 841 · 얼굴 밖\(뒷면 포함\) \d+ \(\d+%\) · 감아 칠함 0 · 보이는 면에 칠한 점 \d+ · 둘레에서 버린 삼각형 0\(대칭 포함\) · 찍음$/.test(w.log.notes[0] || '') && w.log.notes.length === 1, '찍으면 진단 기록 한 줄 — 보이는 점 · 얼굴 밖 · 감아 칠함 · 이음새로 버린 삼각형');
  /* 숫자 고정 — 얼굴이 화면 100 부터면 격자 열 0~13(화면 80~98.6)이 빗나가고, 바깥 메우기가 12 · 13 열을 채워 0~11 열 × 29 줄 = 348 / 841 이 밖(41%) · 찍힘 59% */
  w = stamp({ faceL: 100 });
  t(w.log.toasts[0] === '도장 일부가 얼굴을 벗어나 잘렸어요 (59%만 찍힘)' && /^\[도장\] 보이는 점 841 · 얼굴 밖\(뒷면 포함\) 348 \(41%\) · /.test(w.log.notes[0] || ''), '숫자 — 안내는 찍힌 몫(59%) · 기록은 밖 몫(348 / 841 · 41%) · 바깥 메우기 뒤에 센다');
  w = stamp({ wrapN: 5 });
  t(/ · 감아 칠함 5 · /.test(w.log.notes[0] || ''), '진단 기록의 «감아 칠함» 은 감아 칠하기가 돌려준 수 그대로');
  w = stamp({ seamAt: 100 });
  t([27, 30, 31, 48, 50, 53].every((x) => w.px(x, 32)[1] === 255) && w.px(40, 32)[1] === 0 && !w.log.toasts.length, 'UV 섬이 갈라진 자리(앞면 ↔ 옆면)에 걸쳐도 두 섬 모두 빈칸 없이 — B-1224-5');
  /* 둘레 2px 이 투명한 그림(가운데 4×4 만 보임) — 보이는 곳은 화면 약 89~111. 얼굴이 88~112 면 상자는 밖에 걸쳐도 보이는 그림은 다 얼굴 위 */
  const ring = (x, y) => (x >= 2 && x <= 5 && y >= 2 && y <= 5 ? 255 : 0);
  w = stamp({ faceL: 88, faceR: 112, alpha: ring });
  t(!w.log.toasts.length && w.log.hist === 1 && /얼굴 밖\(뒷면 포함\) 0 \(0%\)/.test(w.log.notes[0] || ''), '투명한 둘레가 얼굴 밖에 걸쳐도 — 보이는 그림이 다 얼굴 위면 «n%만 찍힘» 을 안 띄운다');
  w = stamp({ faceL: 100, faceR: 112, alpha: ring });
  t(/^도장 일부가 얼굴을 벗어나 잘렸어요 \(\d+%만 찍힘\)$/.test(w.log.toasts[0] || ''), '보이는 그림의 절반이 얼굴 밖이면 — 그대로 알린다');
  w = stamp({ faceL: 300 });
  t(/ · 안 찍음$/.test(w.log.notes[0] || '') && w.log.notes.length === 1, '안 찍을 때도 진단 기록 한 줄(«안 찍음»)');
  w = stamp({ symmetry: true }, { cx: 60 });
  t(w.px(19, 32)[1] === 255 && w.px(45, 32)[1] === 255 && w.st.stampPlace.cx === 60 && w.st.stampImg === w.img, '대칭 — 한쪽으로 치우치면 거울 자리에도 · 끝나면 배치 · 그림 되돌림');
  w = stamp({ symmetry: true }, { cx: 110 });
  t(w.px(32, 32)[1] === 255 && w.px(24, 32)[1] === 0, '대칭 — 가운데 근처(반너비 안)면 거울을 생략(반전 이중상 방지)');   // 24px = 거울 자리에만 드는 칸
  w = stamp({ noBase: true });
  const w5 = world(src); w5.out.commitStamp();
  t(!w.log.hist && !w5.log.hist, '그림 · 캐릭터 얼굴이 없으면 찍지 않는다');

  w = world(src); w.st.stampPlace = { cx: 100, cy: 100, w: 40, h: 40, rot: 0, aspect: 2 };
  w.out.bindStampOverlay();
  w.E.stampOverlayImg.fire('pointerdown', { clientX: 100, clientY: 100 }); w.win('pointermove', { clientX: 130, clientY: 90 }); w.win('pointerup', {});
  t(w.st.stampPlace.cx === 130 && w.st.stampPlace.cy === 90 && !w.st.stampDirty, '끌기 — 그만큼 옮긴다(옮기기는 dirty 아님)');
  w.E.stampOverlayImg.fire('pointerdown', { clientX: 130, clientY: 90 }); w.win('pointermove', { clientX: 150, clientY: 70, shiftKey: true }); w.win('pointerup', {});
  t(w.st.stampPlace.cx === 100 && w.st.stampPlace.cy === 70, 'Shift 끌기 — 가로 가운데에 붙이고 세로만 따라간다');
  w.handles.rot.fire('pointerdown', { clientX: 140, clientY: 70 }); w.win('pointermove', { clientX: 100 + 40 * Math.cos(0.3), clientY: 70 + 40 * Math.sin(0.3), shiftKey: true }); w.win('pointerup', {});
  t(near(w.st.stampPlace.rot, 15 * Math.PI / 180) && w.st.stampDirty, '회전 — Shift 면 15° 단위로 · dirty');
  w.st.stampPlace = { cx: 100, cy: 100, w: 40, h: 40, rot: 0, aspect: 2 };
  w.handles.br.fire('pointerdown', { clientX: 120, clientY: 120 }); w.win('pointermove', { clientX: 85, clientY: 85 }); w.win('pointerup', {});
  t(w.st.stampPlace.w === 20 && w.st.stampPlace.h === 20 && w.st.stampPlace.cx === 90 && w.st.stampPlace.cy === 90, '모서리 — 맞은편 모서리를 고정하고 크기 · 가운데를 다시 · 최소 20');
  w.handles.br.fire('pointerdown', { clientX: 100, clientY: 100 }); w.win('pointermove', { clientX: 160, clientY: 100, shiftKey: true }); w.win('pointerup', {});
  t(near(w.st.stampPlace.w / w.st.stampPlace.h, 2), '모서리 Shift — 처음 비율(aspect) 유지');
  w.handles.reset.fire('click', {});
  t(w.st.stampPlace.rot === 0 || !w.st.stampImg, '↺ 손잡이 — 초기화를 부른다(그림이 없으면 아무 일 없음)');

  /* 입구 전제 */
  let threw = false;
  try {
    const a = world(src, { drop: ['creatorPreview'] }); a.st.stampImg = a.img; a.out.loadStampFromFile({ type: 'image/png', name: 'c.png' }); a.out.resetStampPlacement(true); a.out.commitStamp(); a.out.bindStampOverlay();
    const b = world(src, { drop: ['stampOverlayImg'] }); b.out.loadStampFromFile({ type: 'image/png', name: 'c.png' }); b.out.bindStampOverlay();
    t(!a.log.hist && !a.st.stampMode && !Object.keys(a.log.listeners).length && !b.st.stampImg && !Object.keys(b.log.listeners).length, '입구 전제 — 미리보기 캔버스 · 띄운 그림이 없으면 불러오기 · 초기화 · 찍기 · 손잡이 모두 아무것도 안 한다');
  } catch (e) { threw = true; }
  if (threw) t(false, '입구 전제 — 미리보기 캔버스 · 띄운 그림이 없을 때 던졌다');

  /* stampCoverage — 격자 N=2(점 9개) · 그림 4×4 */
  const cov = w.T.stampCoverage;
  const src4 = (f) => { const d = new Uint8ClampedArray(64); for (let q = 0; q < 16; q++) d[q * 4 + 3] = f(q % 4, Math.floor(q / 4)); return d; };
  const all = Array(9).fill({ x: 0 }), none = Array(9).fill(null);
  const c1 = cov(all, 2, src4(() => 255), 4, 4), c2 = cov(none, 2, src4(() => 255), 4, 4);
  t(c1.visible === 9 && c1.missed === 0 && c1.ratio === 0 && c2.missed === 9 && c2.ratio === 1, '다 보이는 그림 — 점 9개 모두 셈 · 다 맞으면 0 · 다 빗나가면 1');
  const c3 = cov(none, 2, src4(() => 0), 4, 4);
  t(c3.visible === 0 && c3.missed === 0 && c3.ratio === 0, '다 투명한 그림 — 셀 점이 없으면 0(0 으로 나누지 않음)');
  const c4 = cov(none, 2, src4((x, y) => (x === 0 && y === 0 ? 8 : 7)), 4, 4), c5 = cov(none, 2, src4(() => 7), 4, 4);
  t(c4.visible === 1 && c5.visible === 0, '알파 경계 — 8 이면 보임 · 7 이면 안 보임 · 왼쪽 위 픽셀은 왼쪽 위 점 하나만 맡는다');
  const hitsMid = none.slice(); hitsMid[4] = { x: 0 };
  const c6 = cov(hitsMid, 2, src4((x, y) => (x >= 1 && x <= 2 && y >= 1 && y <= 2 ? 255 : 0)), 4, 4);
  t(c6.visible === 1 && c6.missed === 0, '가운데 2×2 만 보이면 가운데 점 하나만 «보임» — 점마다 둘레 반 칸 사각형만 맡는다(모서리 점은 모서리 픽셀만)');
  const srcWH = (W, H, f) => { const d = new Uint8ClampedArray(W * H * 4); for (let q = 0; q < W * H; q++) d[q * 4 + 3] = f(q % W, Math.floor(q / W)); return d; };
  const only = (ks) => { const h = none.slice(); ks.forEach((k) => { h[k] = { x: 0 }; }); return h; };
  const rightCol = src4((x) => (x === 3 ? 255 : 0));
  const c7 = cov(only([2, 5, 8]), 2, rightCol, 4, 4), c8 = cov(only([6, 7, 8]), 2, rightCol, 4, 4);
  t(c7.visible === 3 && c7.missed === 0 && c8.missed === 2, '한쪽만 보이는 그림 — 오른쪽 열 점(2 · 5 · 8)만 맞히면 0 · 아래 줄 점(6 · 7 · 8)만 맞히면 2(가로 · 세로 칸 번호)');
  const c9 = cov(none, 2, srcWH(8, 2, (x, y) => (y === 1 ? 255 : 0)), 8, 2), c10 = cov(none, 2, srcWH(2, 8, (x) => (x === 1 ? 255 : 0)), 2, 8);
  t(c9.visible === 6 && c10.visible === 6, '가로로 긴 그림(8×2 아래 줄) · 세로로 긴 그림(2×8 오른쪽 열) — 가로 · 세로를 각자의 길이로 나눈다');
  const c11 = cov(none, 2, src4((x, y) => (x === 2 && y === 2 ? 255 : 0)), 4, 4);
  t(c11.visible === 1, '칸 안 어디든 보이는 픽셀이 하나라도 있으면 «보임» — 가운데 점 칸의 오른쪽 아래 픽셀 하나만 보여도 센다');
  return r;
}

const B = behave(MOD);
B.forEach(([ok, msg], i) => { const s = { 0: '── 1. 모드', 6: '── 2. 불러오기 · 초기화', 11: '── 3. 찍기', 24: '── 4. 손잡이', 30: '── 5. 입구 전제', 31: '── 6. stampCoverage(순수)' }; if (s[i]) say(s[i]); chk(ok, msg); });
say('── 7. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['처음 너비 0.4 → 0.5', (m) => m.replace('const STAMP_FIRST_W = 0.4;', 'const STAMP_FIRST_W = 0.5;'), null, null],
  ['dirty 무시', (m) => m.replace('    if(!crState.stampDirty){', '    if(true){'), null, null],
  ['초기화가 위치도 옮김', (m) => m.replace('  if(alsoPos){ crState.stampPlace.cx = r.width/2; crState.stampPlace.cy = r.height/2; }', '  { crState.stampPlace.cx = r.width/2; crState.stampPlace.cy = r.height/2; }'), null, null],
  ['clearStampState 가 그림을 지움', (m) => m.replace('function clearStampState(){\n  crState.stampMode=false;', 'function clearStampState(){\n  crState.stampMode=false; crState.stampImg=null;'), null, null],
  ['90% 밖이어도 찍음', (m) => m.replace('STAMP_SKIP_RATIO = 0.9,', 'STAMP_SKIP_RATIO = 9,'), null, null],
  ['되돌리기 안 남김', (m) => m.replace('  pushHistory();\n  const imgW', '  const imgW'), null, null],
  ['대칭 생략 조건 없앰', (m) => m.replace('if(crState.symmetry && Math.abs(place.cx - W/2) >= place.w*0.5){', 'if(crState.symmetry){'), null, null],
  ['회전 스냅 15° → 10°', (m) => m.replace('const STAMP_ROT_SNAP_DEG = 15;', 'const STAMP_ROT_SNAP_DEG = 10;'), null, null],
  ['모서리 최소 20 → 10', (m) => m.replace('const STAMP_MIN_PX = 20;', 'const STAMP_MIN_PX = 10;'), null, null],
  ['입구 전제 없앰(찍기)', (m) => m.replace("  if(!document.getElementById('creatorPreview')) return;   // 입구 전제 — 미리보기 캔버스\n  const cv=document.getElementById('creatorPreview'), r=cv.getBoundingClientRect();\n  const face", "  const cv=document.getElementById('creatorPreview'), r=cv.getBoundingClientRect();\n  const face"), null, null],
  ['투명한 점도 셈', (m) => m.replace('      if(!seen) continue;\n', ''), null, null],
  ['알파 경계 8 → 1', (m) => m.replace('const STAMP_ALPHA_MIN = 8;', 'const STAMP_ALPHA_MIN = 1;'), null, null],
  ['맡는 둘레 반 칸 → 0', (m) => m.replace(/\(([ij]) - 0\.5\)/g, '($1)').replace(/\(([ij]) \+ 0\.5\)/g, '($1 + 1)'), null, null],
  ['가로 · 세로 칸 번호 뒤바꿈', (m) => m.replace('if(!hits[j * (N + 1) + i]) missed++;', 'if(!hits[i * (N + 1) + j]) missed++;'), null, null],
  ['세로 둘레를 가로 길이로', (m) => m.replace('Math.floor((j - 0.5) / N * imgH)), y1 = Math.min(imgH, Math.ceil((j + 0.5) / N * imgH))', 'Math.floor((j - 0.5) / N * imgW)), y1 = Math.min(imgH, Math.ceil((j + 0.5) / N * imgW))'), null, null],
  ['줄마다 첫 픽셀만 봄', (m) => m.replace('{ if(src[(y * imgW + x) * 4 + 3] >= STAMP_ALPHA_MIN){ seen = true; break; } }', '{ if(src[(y * imgW + x) * 4 + 3] >= STAMP_ALPHA_MIN){ seen = true; } break; }'), null, null],
  ['안내 숫자를 밖 몫으로', (m) => m.replace('Math.round((1-cov.ratio)*100)', 'Math.round(cov.ratio*100)'), null, null],
  ['기록 % 를 밖 수로', (m) => m.replace("' (' + Math.round(cov.ratio*100) + '%)", "' (' + cov.missed + '%)"), null, null],
  ['감아 칠함 수를 0 으로', (m) => m.replace("감아 칠함 ' + grid.wrapN", "감아 칠함 ' + 0"), null, null],
  ['다 투명하면 ratio 1', (m) => m.replace('ratio: visible ? missed / visible : 0', 'ratio: visible ? missed / visible : 1'), null, null],
  ['진단 기록 안 남김', (m) => m.replace("  _note('보이는 면에 칠한 점 ' + painted + ' · 둘레에서 버린 삼각형 ' + seamDrop + '(대칭 포함) · 찍음');\n", ''), null, null],
  ['보이는 면을 안 칠함', (m) => m.replace('_stampMesh(face, true)', '_stampMesh(face, false)'), null, null],
  ['거울 그림을 거울 자리에 안 찍음', (m) => m.replace('place:q.place, src:q.src, view', 'place, src:q.src, view'), null, null],
  ['만들 때 던짐', (m) => m.replace('function createCrStamp(deps){', 'function createCrStamp(deps){ throw new Error("mutation");'), null, null],
];
for (const [name, fm] of breaks) {
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows; try { rows = behave(m2); } catch (_) { rows = [[false, '던짐']]; }
  chk(changed && rows.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say('\n' + (fail ? '✗ 통과 ' + pass + ' · 실패 ' + fail : '전부 통과 ✅ ' + pass + ' — 이미지 도장은 creator/stamp.js 에서'));
process.exit(fail ? 1 : 0);
