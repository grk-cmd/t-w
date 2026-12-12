/* sim-popup-place.js — 😊 칩 팝업 자리 규칙(parts/status/popup-place.js)을 실제로 돌려 본다 (B-1211-2)
   실행: node checks/run.js sim-popup-place
   ・1절 겹침 넓이 — 맞닿기는 0 · 안에 든 것 · 일부
   ・2절 자리 — 화면 아래(작업표시줄 근처)에서 열어도 ▾ 버튼 · 레벨 바 · 이름표를 안 덮는다 · 오른쪽 끝 · 세로 묶음(오른쪽 자리) ·
           화면 위 끝 · 작은 창(깨끗한 자리가 없으면 가장 덜 덮는 곳) · 숨은 사각형 · 왼쪽 먼저 · 늘 화면 안
   ・3절 mutation test
   (상태칩이 묶음 · 레벨 바 · 이름표를 넘기는지는 sim-status-chip 이 팔레트 자리 함수를 돌려 본다) */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for(const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, f.split('/').pop()]) if(fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const SRC = read('status/popup-place.js');
if(!SRC){ say('  ? 원본 못 찾음 — popup-place.js'); process.exit(2); }
const load = (src) => { const w = {}; new Function('window', 'module', src)(w, undefined); return w.TwPopupPlace; };
const R = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h });

/* 실행 화면 모양(1000×800) — 캐릭터가 작업표시줄 바로 위: 레벨 바 → Lv/닉네임 이름표 → [😊 | ▾] 묶음. 팔레트 200×212(5칸 · 최대 높이 200) */
const VIEW = { w: 1000, h: 800 }, SIZE = { w: 200, h: 212 };
const bottomScene = (dx) => {
  const x = dx || 0;
  const exp = R(460 + x, 720, 80, 6), np = R(440 + x, 728, 120, 18), group = R(470 + x, 752, 60, 26), btn = R(470 + x, 752, 30, 26);
  return { exp, np, group, btn, avoid: [group, exp, np] };
};
const inView = (p, size, view, E) => p.left >= E && p.top >= E && p.left + size.w <= view.w - E && p.top + size.h <= view.h - E;
const hits = (P, p, size, rects) => rects.reduce((s, r) => s + P.overlapArea(R(p.left, p.top, size.w, size.h), r), 0);

function judge(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const P = load(src);
  const E = P.EDGE;
  t(P.overlapArea(R(0, 0, 10, 10), R(10, 0, 10, 10)) === 0 && P.overlapArea(R(0, 0, 10, 10), R(0, 10, 10, 10)) === 0, '겹침 — 맞닿기만 하면 0');
  t(P.overlapArea(R(0, 0, 10, 10), R(5, 5, 10, 10)) === 25 && P.overlapArea(R(0, 0, 10, 10), R(2, 2, 3, 3)) === 9, '겹침 — 일부 25 · 안에 든 것 9');

  const s = bottomScene();
  const p = P.placeAvoiding({ anchor: s.btn, avoid: s.avoid, size: SIZE, view: VIEW, prefer: 'right' });
  t(p && p.overlap === 0 && hits(P, p, SIZE, [s.btn, s.group, s.exp, s.np]) === 0, '★ 화면 아래에서 열어도 😊 버튼 · ▾ 묶음 · 레벨 바 · 이름표를 안 덮는다 — ' + JSON.stringify(p));
  t(p && inView(p, SIZE, VIEW, E), '  화면 안(끝에서 EDGE 띄움)');
  t(p && p.at === 'right-out' && p.left === s.np.right + P.GAP, '  묶음 바깥 오른쪽에 붙는다(이름표가 묶음보다 넓으면 이름표 끝 + GAP)');
  t(p && p.top + SIZE.h === s.btn.bottom, '★ 아래로 넘치면 버튼 아래 끝에 맞춰 위로 펼친다');

  /* 옛 자리(버튼 오른쪽 · 위 끝은 화면 아래 - 높이 - 8)는 ▾ 와 이름표를 덮었다 — 장면이 버그를 재현하는지 */
  const old = { left: s.btn.right + 2, top: VIEW.h - SIZE.h - 8 };
  t(hits(P, old, SIZE, [s.group]) > 0 && hits(P, old, SIZE, [s.np]) > 0, '  (장면 확인) 옛 자리는 ▾ 묶음 · 이름표를 덮는다');

  const sr = bottomScene(400);   // 오른쪽 끝 — 오른쪽엔 자리가 없다
  const p2 = P.placeAvoiding({ anchor: sr.btn, avoid: sr.avoid, size: SIZE, view: VIEW, prefer: 'right' });
  t(p2 && p2.overlap === 0 && p2.left + SIZE.w <= sr.np.left && inView(p2, SIZE, VIEW, E), '★ 화면 오른쪽 끝이면 묶음 왼쪽 바깥 — ' + JSON.stringify(p2));

  /* 📍 오른쪽 자리(세로 묶음) — 이름표는 몸 아래 왼쪽, 묶음은 몸 오른쪽에 세로. 버튼 바로 옆이 비어 예전처럼 버튼 옆 */
  const vg = R(560, 360, 28, 78), vb = R(560, 360, 28, 26), vnp = R(440, 420, 100, 18);
  const p3 = P.placeAvoiding({ anchor: vb, avoid: [vg, vnp], size: SIZE, view: VIEW, prefer: 'right' });
  t(p3 && p3.at === 'right' && p3.left === vb.right + P.GAP && p3.top === vb.top && p3.overlap === 0, '세로 묶음 · 공간 넉넉 — 예전처럼 버튼 오른쪽 · 위 끝 나란히');

  const narrow = { w: 600, h: 800 };
  const p4 = P.placeAvoiding({ anchor: R(250, 34, 30, 26), avoid: [R(250, 34, 60, 26), R(220, 10, 120, 18), R(240, 2, 80, 6)], size: { w: 300, h: 212 }, view: narrow, prefer: 'right' });
  t(p4 && p4.at === 'below' && p4.overlap === 0 && inView(p4, { w: 300, h: 212 }, narrow, E), '좁은 창 · 화면 위 끝 — 옆 · 위가 안 되면 묶음 아래 — ' + JSON.stringify(p4));

  const tiny = { w: 300, h: 260 };
  const st = { btn: R(20, 50, 30, 26), group: R(20, 50, 60, 26), np: R(-20, 26, 120, 18) };
  const p5 = P.placeAvoiding({ anchor: st.btn, avoid: [st.group, st.np], size: SIZE, view: tiny, prefer: 'right' });
  const all5 = ['right', 'right-out', 'left', 'left-out', 'above', 'below'];
  t(p5 && p5.overlap > 0 && all5.includes(p5.at) && inView(p5, SIZE, tiny, E), '★ 작은 창(깨끗한 자리 없음) — 덮더라도 화면 안 — ' + JSON.stringify(p5));
  // 가장 덜 덮는지: 모든 후보 위치를 직접 재서 최솟값과 같은지
  const cand = [[st.btn.right + 2, st.btn.bottom - SIZE.h], [st.np.right + 2, st.btn.bottom - SIZE.h], [st.btn.left - 2 - SIZE.w, st.btn.bottom - SIZE.h], [st.np.left - 2 - SIZE.w, st.btn.bottom - SIZE.h], [st.btn.left, st.np.top - 2 - SIZE.h], [st.btn.left, st.group.bottom + 2]]
    .map(([x, y]) => ({ left: Math.max(E, Math.min(tiny.w - SIZE.w - E, x)), top: Math.max(E, Math.min(tiny.h - SIZE.h - E, y)) }))
    .map((q) => hits(P, q, SIZE, [st.btn, st.group, st.np]));
  t(p5 && p5.overlap === Math.min(...cand) && Math.max(...cand) > Math.min(...cand), '  덮는 넓이가 후보 중 가장 작다(' + (p5 && p5.overlap) + ' · 후보 ' + cand.join(',') + ')');

  const hid = P.placeAvoiding({ anchor: R(100, 100, 30, 26), avoid: [R(0, 0, 0, 0), null, R(130, 100, 0, 26)], size: SIZE, view: VIEW, prefer: 'right' });
  t(hid && hid.at === 'right' && hid.left === 132 && hid.top === 100, '숨은(크기 0) · 빈 사각형은 피하지 않는다 — 버튼 오른쪽');
  const pl = P.placeAvoiding({ anchor: R(500, 100, 30, 26), avoid: [], size: SIZE, view: VIEW, prefer: 'left' });
  t(pl && pl.at === 'left' && pl.left === 500 - 2 - SIZE.w, '왼쪽을 고르면 왼쪽 먼저');
  return r;
}
say('── 1 · 2. 겹침 · 자리');
judge(SRC).forEach(([ok, msg]) => chk(ok, msg));

say('── 3. mutation test');
const MUTS = [
  ['피할 사각형을 안 봄', "const avoid = [anc].concat(a.avoid || []).filter(_real);", "const avoid = [anc];"],
  ['버튼 아래 끝 맞추기 없음', "anc.top + h > vh - EDGE ? anc.bottom - h : anc.top", "anc.top"],
  ['화면 안으로 안 당김', "const l = _clamp(x, EDGE, vw - w - EDGE), t = _clamp(y, EDGE, vh - h - EDGE);", "const l = x, t = y;"],
  ['바깥 옆 후보 없음', "['right-out', u.right + GAP, sideTop]", "['right-out', anc.right + GAP, sideTop]"],
  ['위 · 아래 후보 없음', "['below', anc.left, u.bottom + GAP],", ""],
  ['가장 덜 덮는 것 대신 첫 후보', "if(!best || overlap < best.overlap)", "if(!best)"],
  ['맞닿기도 겹침', "return w > 0 && h > 0 ? w * h : 0;", "return w >= 0 && h >= 0 ? Math.max(1, w * h) : 0;"],
  ['고른 쪽을 안 봄', "a.prefer === 'left' ? left.concat(right) : right.concat(left)", "right.concat(left)"],
];
for(const [name, from, to] of MUTS){
  if(SRC.indexOf(from) < 0){ chk(false, '변이 자리 못 찾음 — ' + name); continue; }
  let red = false;
  try{ red = judge(SRC.replace(from, to)).some(([ok]) => !ok); }catch(_){ red = true; }
  chk(red, '빨강 — ' + name);
}
say('\n' + (fail ? '✗ 통과 ' + pass + ' · 실패 ' + fail : '전부 통과 ✅ ' + pass + ' — 이모티콘 팔레트가 버튼 · 레벨 · 이름표를 안 덮는다'));
process.exit(fail ? 1 : 0);
