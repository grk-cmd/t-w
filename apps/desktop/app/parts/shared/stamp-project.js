/* stamp-project.js — 🖼 이미지 도장을 3D 면에 찍는 계산(사람 생성기 creator/stamp.js · 동물 생성기 character/animal.js 가 같이 쓴다) (검사 sim-stamp-project.js)
   책임: 화면에 띄운 도장 사각형을 메시의 텍스처 픽셀로 옮긴다. 두 길로 나눈다.
     ・보이는 면(paintVisible) — 텍스처 픽셀마다 그 자리의 3D 점 → 화면 → 도장 그림의 어디인지 거꾸로 구해 칠한다.
     ・안 보이는 둘레(gridHits · paintHidden) — 턱 밑 감아 칠하기 · 가장자리 두 칸. 화면에 안 나오는 곳이라 격자를 이웃에서 이어 붙인다.
   ⚠️ 보이는 면을 격자로 칠하지 말 것 — UV 섬이 갈라지는 자리(앞면 ↔ 옆면)에 걸친 칸은 그릴 수 없어 버리게 되고, 얼굴 안에 빈 줄이 남는다(B-1224-5). 격자를 늘려도 줄이 얇아질 뿐이다.
   순수 classic script(window.TwStampProject) — DOM · THREE 전역을 쓰지 않는다. 쓰는 모듈 · app.js 보다 먼저 싣는다. */
(function(){

const EXTRA_MAX = 2;        // 가장자리 밖으로 추정해 채울 칸 수(방향당) — 늘리면 텍스처 가장자리에 값이 뭉쳐 띠 자국이 생긴다
const UV_EDGE_MAX = 0.15;   // 추정한 점이 낀 삼각형의 UV 거리 상한
const SEAM_CAP = 0.35, SEAM_MUL = 3, SEAM_BASE = 0.03;   // 3D 자리를 아는 점끼리의 UV 거리 상한 = min(CAP, 3D 거리 × UV 배율 × MUL + BASE)
const DEPTH_SCALE = 2;      // 가림 판정 깊이 그림의 배율(화면 픽셀당)
const DEPTH_BIAS = 0.004;   // 가림 판정 여유 — 메시 크기에 대한 비율
const EDGE_PX = 1;          // UV 섬 둘레로 더 칠하는 폭(텍스처 픽셀) — 화면에서 이웃 픽셀과 섞일 때 빈 테두리가 비치지 않게

/** @typedef {{ cx: number, cy: number, w: number, h: number, rot: number }} StampPlace  화면 픽셀 · 라디안 */
/** @typedef {{ data: ArrayLike<number>, w: number, h: number }} StampImage  RGBA 바이트 */
/** 격자점이 맞힌 자리. p: 3D 점(추정한 점엔 없음) · m: 메시 · seen: 화면에서 바로 맞힘 · other: 이 그림판에 칠하지 않는 메시
 *  @typedef {{ x: number, y: number, p?: any, m?: any, seen?: boolean, other?: boolean, wrap?: boolean }} StampHit */
/** @typedef {{ pos: ArrayLike<number>, uv: { getX(i: number): number, getY(i: number): number }, index: { count: number, getX(i: number): number } | null,
 *   paint: boolean, both: boolean, flip: boolean }} StampMesh  pos: 월드 좌표 xyz · paint: 칠할 메시(아니면 가리기만) · both: 양면 재질 · flip: 거울 배율 */

/* 이웃에서 바깥으로 추정해 채운다 — 행 · 열마다 양 끝에서 같은 메시의 두 점으로 이어 나간다. 0~1 을 벗어나거나 다른 메시에 닿으면 멈춘다 */
function extrapolate(arr, N){
  const W = N + 1;
  const line = (at) => {
    const ks = []; for(let n = 0; n <= N; n++) ks.push(at(n));
    for(const row of [ks, ks.slice().reverse()]){
      const usable = (n) => arr[row[n]] && !arr[row[n]].other;
      let a = 0; while(a <= N && !usable(a)) a++;
      let b = a + 1; while(b <= N && !usable(b)) b++;
      if(b > N) continue;
      const u1 = arr[row[a]], u2 = arr[row[b]];
      if(u1.m !== u2.m) continue;
      const dx = (u2.x - u1.x) / (b - a), dy = (u2.y - u1.y) / (b - a);
      for(let n = a - 1; n >= 0 && n >= a - EXTRA_MAX; n--){
        const x = u1.x + dx * (n - a), y = u1.y + dy * (n - a);
        if(arr[row[n]] || x < 0 || x > 1 || y < 0 || y > 1) break;
        arr[row[n]] = { x, y, m: u1.m };
      }
    }
  };
  for(let j = 0; j <= N; j++) line((i) => j * W + i);
  for(let i = 0; i <= N; i++) line((j) => j * W + i);
}

/** 도장 사각형을 (N+1)² 격자로 쏘아 맞힌 자리. cast 는 화면 점 → StampHit | null, wrap 은 wrapMesh 의 빗나간 칸(missed)을 감아 채우고 수를 돌려준다(wrapMesh 가 없으면 안 부른다).
 *  @param {{ N: number, place: StampPlace, cast: (x: number, y: number) => StampHit | null, wrapMesh: any, wrap: (hits: (StampHit|null)[], N: number, missed: boolean[]) => number }} o */
function gridHits(o){
  const { N, place } = o, cs = Math.cos(place.rot), sn = Math.sin(place.rot), hits = [], missed = [];
  for(let j = 0; j <= N; j++) for(let i = 0; i <= N; i++){
    const lx = (i / N - 0.5) * place.w, ly = (j / N - 0.5) * place.h;
    const h = o.cast(place.cx + lx * cs - ly * sn, place.cy + lx * sn + ly * cs);
    hits.push(h ? Object.assign(h, { seen: true }) : null); missed.push(!h);
  }
  /* 감아 채우기는 한 메시 안에서만 — 다른 메시에 맞은 점에서 이어 가면 다른 UV 가 된다 */
  let wrapN = 0;
  if(o.wrapMesh){
    const own = hits.map((h) => (h && h.m === o.wrapMesh ? h : null));
    wrapN = o.wrap(own, N, missed);
    own.forEach((h, k) => { if(h && !hits[k]) hits[k] = Object.assign(h, { m: o.wrapMesh }); });
  }
  extrapolate(hits, N);
  return { hits, wrapN };
}

/** 좌우로 뒤집은 그림 @param {StampImage} src @returns {StampImage} */
function mirrorImage(src){
  const data = new Uint8ClampedArray(src.w * src.h * 4);
  for(let y = 0; y < src.h; y++) for(let x = 0; x < src.w; x++) for(let k = 0; k < 4; k++) data[(y * src.w + x) * 4 + k] = src.data[(y * src.w + src.w - 1 - x) * 4 + k];
  return { data, w: src.w, h: src.h };
}

/* 이중선형 — 범위 밖은 가장자리로. u · v 는 그림 픽셀 */
function sample(src, u, v, dst, o){
  const x = Math.min(src.w - 1, Math.max(0, u - 0.5)), y = Math.min(src.h - 1, Math.max(0, v - 0.5));
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(src.w - 1, x0 + 1), y1 = Math.min(src.h - 1, y0 + 1), fx = x - x0, fy = y - y0;
  const a = (y0 * src.w + x0) * 4, b = (y0 * src.w + x1) * 4, c = (y1 * src.w + x0) * 4, d = (y1 * src.w + x1) * 4, S = src.data;
  for(let k = 0; k < 4; k++) dst[o + k] = (S[a + k] * (1 - fx) + S[b + k] * fx) * (1 - fy) + (S[c + k] * (1 - fx) + S[d + k] * fx) * fy;
}

/* 삼각형 안 픽셀(가운데 기준)마다 fn(x, y, 무게 셋, 안쪽인가). grow: 둘레로 더 도는 폭(px).
   clip + drawImage 로 그리지 않는다 — 경계의 안티앨리어싱이 이웃과 겹쳐 빗금 자국이 된다. */
function eachPixel(ax, ay, bx, by, cx, cy, W, H, grow, fn){
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if(Math.abs(area) < 1e-6) return;
  const inv = 1 / area, aa = Math.abs(area);
  /* 무게 1 = 맞은편 변까지의 높이(넓이 / 변 길이) — 폭 grow 를 변마다의 무게로 바꾼다 */
  const e0 = grow * Math.hypot(cx - bx, cy - by) / aa, e1 = grow * Math.hypot(cx - ax, cy - ay) / aa, e2 = grow * Math.hypot(bx - ax, by - ay) / aa;
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - grow)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx) + grow));
  const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - grow)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy) + grow));
  for(let y = y0; y <= y1; y++) for(let x = x0; x <= x1; x++){
    const px = x + 0.5, py = y + 0.5;
    const w1 = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) * inv, w2 = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) * inv, w0 = 1 - w1 - w2;
    if(w0 < -e0 || w1 < -e1 || w2 < -e2) continue;
    fn(x, y, w0, w1, w2, w0 >= -1e-9 && w1 >= -1e-9 && w2 >= -1e-9);
  }
}

function uvFar(p, q, uvScale){
  const d = Math.hypot(p.x - q.x, p.y - q.y);
  return d > (p.p && q.p ? Math.min(SEAM_CAP, p.p.distanceTo(q.p) * uvScale * SEAM_MUL + SEAM_BASE) : UV_EDGE_MAX);
}

/** 안 보이는 둘레만 격자로 칠한다 — 세 점이 다 «보임» 인 삼각형은 paintVisible 몫이라 건너뛴다. 이음새에 걸쳐 버린 삼각형 수를 돌려준다.
 *  @param {{ dst: Uint8ClampedArray, size: number, hits: (StampHit|null)[], N: number, src: StampImage, uvScale: (m: any) => number }} o */
function paintHidden(o){
  const { dst, size, hits, N, src } = o, W = N + 1; let dropped = 0;
  const tri = (ks) => {
    const h = ks.map((k) => hits[k]);
    if(h.some((q) => !q || q.other) || h.every((q) => q.seen)) return;
    const s = h[0].m === h[1].m && h[1].m === h[2].m ? o.uvScale(h[0].m) : null;
    if(s === null || uvFar(h[0], h[1], s) || uvFar(h[1], h[2], s) || uvFar(h[0], h[2], s)){ dropped++; return; }
    const u = ks.map((k) => (k % W) / N * src.w), v = ks.map((k) => Math.floor(k / W) / N * src.h);
    eachPixel(h[0].x * size, h[0].y * size, h[1].x * size, h[1].y * size, h[2].x * size, h[2].y * size, size, size, 0.5,
      (x, y, w0, w1, w2) => sample(src, w0 * u[0] + w1 * u[1] + w2 * u[2], w0 * v[0] + w1 * v[1] + w2 * v[2], dst, (y * size + x) * 4));
  };
  for(let j = 0; j < N; j++) for(let i = 0; i < N; i++){ const k = j * W + i; tri([k, k + 1, k + W]); tri([k + 1, k + W, k + W + 1]); }
  return dropped;
}

/* 월드 좌표 → 화면. 원근 · 직교 카메라가 같은 식 */
function makeCamera(view, proj, W, H){
  return (x, y, z) => {
    const vx = view[0] * x + view[4] * y + view[8] * z + view[12], vy = view[1] * x + view[5] * y + view[9] * z + view[13], vz = view[2] * x + view[6] * y + view[10] * z + view[14];
    const w = proj[3] * vx + proj[7] * vy + proj[11] * vz + proj[15];
    return { x: ((proj[0] * vx + proj[4] * vy + proj[8] * vz + proj[12]) / w + 1) / 2 * W, y: (1 - (proj[1] * vx + proj[5] * vy + proj[9] * vz + proj[13]) / w) / 2 * H, dist: -vz, w };
  };
}

/** 화면에 보이는 면을 텍스처 픽셀마다 칠한다. 칠한 픽셀 수(투명한 그림 포함)를 돌려준다.
 *  @param {{ dst: Uint8ClampedArray, size: number, place: StampPlace, src: StampImage, view: ArrayLike<number>, proj: ArrayLike<number>, W: number, H: number, meshes: StampMesh[] }} o */
function paintVisible(o){
  const { dst, size, place, src, W, H } = o, toScreen = makeCamera(o.view, o.proj, W, H);
  const zw = Math.ceil(W * DEPTH_SCALE), zh = Math.ceil(H * DEPTH_SCALE), depth = new Float32Array(zw * zh).fill(Infinity);
  const tris = []; let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for(const m of o.meshes){
    const n = m.pos.length / 3, P = [];
    for(let i = 0; i < n; i++){
      const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2];
      P.push(Object.assign(toScreen(x, y, z), { wx: x, wy: y, wz: z }));
      lo = [Math.min(lo[0], x), Math.min(lo[1], y), Math.min(lo[2], z)]; hi = [Math.max(hi[0], x), Math.max(hi[1], y), Math.max(hi[2], z)];
    }
    const cnt = m.index ? m.index.count : n;
    for(let t = 0; t + 2 < cnt; t += 3){
      const q = [t, t + 1, t + 2].map((i) => (m.index ? m.index.getX(i) : i)), [a, b, c] = q.map((i) => P[i]);
      if(!(a.w > 1e-6 && b.w > 1e-6 && c.w > 1e-6)) continue;   // 카메라 뒤
      const front = ((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y) < 0) !== m.flip;   // 화면은 y 가 아래로라 앞면이 음수
      if(!front && !m.both) continue;
      /* 1/w 는 화면에서 직선으로 변한다 — 원근에서도 깊이가 맞는다 */
      eachPixel(a.x * DEPTH_SCALE, a.y * DEPTH_SCALE, b.x * DEPTH_SCALE, b.y * DEPTH_SCALE, c.x * DEPTH_SCALE, c.y * DEPTH_SCALE, zw, zh, 0, (x, y, w0, w1, w2) => {
        const k = y * zw + x, d = (w0 * a.dist / a.w + w1 * b.dist / b.w + w2 * c.dist / c.w) / (w0 / a.w + w1 / b.w + w2 / c.w);
        if(d < depth[k]) depth[k] = d;
      });
      if(front && m.paint) tris.push({ a, b, c, uv: q.map((i) => [m.uv.getX(i) * size, m.uv.getY(i) * size]) });
    }
  }
  const bias = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * DEPTH_BIAS;
  /* 둘레 3×3 가운데 가장 먼 깊이와 견준다 — 비스듬한 면이 깊이 그림의 픽셀 크기 때문에 스스로를 가리지 않게 */
  const hidden = (s) => {
    const cx = Math.floor(s.x * DEPTH_SCALE), cy = Math.floor(s.y * DEPTH_SCALE); let far = -Infinity;
    for(let y = Math.max(0, cy - 1); y <= Math.min(zh - 1, cy + 1); y++) for(let x = Math.max(0, cx - 1); x <= Math.min(zw - 1, cx + 1); x++) far = Math.max(far, depth[y * zw + x]);
    return s.dist > far + bias;
  };
  const cs = Math.cos(place.rot), sn = Math.sin(place.rot), done = new Uint8Array(size * size); let painted = 0;
  for(const { a, b, c, uv } of tris){
    eachPixel(uv[0][0], uv[0][1], uv[1][0], uv[1][1], uv[2][0], uv[2][1], size, size, EDGE_PX, (x, y, w0, w1, w2, inside) => {
      const k = y * size + x;
      if(done[k] && !inside) return;   // 둘레로 번진 값이 이웃 삼각형의 제 값을 덮지 않게
      const s = toScreen(w0 * a.wx + w1 * b.wx + w2 * c.wx, w0 * a.wy + w1 * b.wy + w2 * c.wy, w0 * a.wz + w1 * b.wz + w2 * c.wz);
      const dx = s.x - place.cx, dy = s.y - place.cy, u = (dx * cs + dy * sn) / place.w + 0.5, v = (dy * cs - dx * sn) / place.h + 0.5;
      if(!(u >= 0 && u <= 1 && v >= 0 && v <= 1) || s.x < 0 || s.x > W || s.y < 0 || s.y > H || hidden(s)) return;
      sample(src, u * src.w, v * src.h, dst, k * 4);
      if(!done[k]){ done[k] = 1; painted++; }
    });
  }
  return painted;
}

const api = Object.freeze({ gridHits, mirrorImage, paintHidden, paintVisible });
if(typeof window !== 'undefined') window.TwStampProject = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
