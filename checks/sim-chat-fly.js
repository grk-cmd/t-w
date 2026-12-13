/* sim-chat-fly.js — 🌊 채팅 「날리기」(흐르는 자막) 검사
   실행:  node checks/run.js sim-chat-fly

   ★ 왜 이 검사가 있는가: 남이 보낸 날리기 줄(색 · 크기 · 글)이 그대로 화면에 꽂히지 않는지,
     받는 쪽이 레벨을 다시 보는지, 8명이 동시에 날려도 줄이 안 겹치는지를 묶는다.
     (클릭 통과인 #flyLayer · .fly 의 pointer-events · 화이트리스트는 sim-fly-click-through 가 본다.)

   ★ 무엇을 보는가
     §2 수신     : 레벨을 **받는 쪽에서** 다시 본다(보내는 쪽 체크만 믿으면 값을 조작해 색을 쓴다)
     §5 레인·상한: _flyPickLane 을 떼어 돌린다(8명이 동시에 날리면 8레인) · 레인 높이 ↔ CSS 글자 크기 대조
     §6 받은 값 거르기: _flyColorOk · _flySizeOk 를 떼어 돌린다(표에 있는 값만 · 레벨 문턱) · mutation test ·
                        이스케이프가 마커 변환보다 먼저 */
'use strict';
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
const SRC  = _joinRenderer(fs.readFileSync('app.js', 'utf8'));
const HTML = fs.readFileSync('desk-companion-prototype.html', 'utf8');
const say = console.log;
let fail = 0;
const chk = (c, m) => { say((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };

say('=== 🌊 채팅 날리기 (흐르는 자막) ===');
say('');

/* ── §2. 수신 ─────────────────────────────────────────────────────── */
say('· §2 수신: 레벨');
const recv = (SRC.match(/const chat=friends\[id\]\.chat;[\s\S]*?\n    \}/) || [''])[0];
chk(recv.length > 0, '수신 분기를 찾았다');
chk(/friends\[id\]\.level/.test(recv) && /FLY_COLOR_LEVEL/.test(recv),
    '★ 레벨을 **받는 쪽에서** 다시 본다 (보내는 쪽 체크만 믿으면 값을 조작해 색을 쓴다)');

say('');

const flyCss = (HTML.match(/\n  \.fly\{[^}]*\}/) || [''])[0];
const showFly = (SRC.match(/function showFlyText\(seat, text, color, size\)[\s\S]*?\n\}/) || [''])[0];
chk(showFly.length > 0, 'showFlyText 를 찾았다');

/* ── §5. 레인과 동시 상한 ─────────────────────────────────────────── */
say('· §5 레인 배정');


// 실제로 돌려 본다 — 8명이 동시에 날리면 8레인으로 흩어져야 한다
{
  const lanesN = Number((SRC.match(/const FLY_LANES\s*=\s*(\d+)/) || [0, 0])[1]);
  const gapN   = Number((SRC.match(/const FLY_LANE_GAP\s*=\s*(\d+)/) || [0, 0])[1]);
  const pick   = (SRC.match(/function _flyPickLane\([\s\S]*?\n\}/) || [''])[0];
  /* 무작위가 들어갔으므로 **여러 번** 돌린다. 한 번만 보면 운으로 통과할 수 있다.
     지키는 것은 두 가지다: ① 같은 순간이면 레인이 안 겹친다(빈 칸 중에서만 고른다)
     ② 순서가 늘 같지 않다(무작위가 실제로 걸려 있다 — 계단처럼 내려가지 않는다). */
  let allDistinct = true, orders = new Set(), err = '';
  try{
    for(let r = 0; r < 40; r++){
      const sandbox = { FLY_LANES: lanesN, FLY_LANE_GAP: gapN, _flyLaneFreeAt: [] };
      const fn = new Function('S', 'with(S){ ' + pick
        + ' const got=[]; const t=1000;'
        + ' for(let i=0;i<FLY_LANES;i++) got.push(_flyPickLane(t));'
        + ' S.__got = got; }');
      fn(sandbox);
      if(new Set(sandbox.__got).size !== lanesN) allDistinct = false;
      orders.add(sandbox.__got.join(','));
    }
  }catch(e){ allDistinct = false; err = ' — ' + e.message; }
  chk(allDistinct, '★ 같은 순간에 ' + lanesN + '명이 날리면 ' + lanesN
        + '레인으로 흩어진다 (빈 칸 중에서만 고른다)' + err);
  chk(orders.size > 1, '★ 배정 순서가 매번 다르다 [40회에 ' + orders.size
        + '가지] — 순서대로 돌리면 글자가 계단처럼 내려가는 게 눈에 보인다');
}
// 흔들림은 레인 높이보다 훨씬 작아야 한다 — 크면 옆 레인을 침범해 두 줄이 겹친다
{
  const jit  = Number((SRC.match(/const FLY_JITTER_PX\s*=\s*(\d+)/) || [0, 0])[1]);
  const lane = Number((SRC.match(/const FLY_LANE_PX\s*=\s*(\d+)/)   || [0, 0])[1]);
  chk(jit > 0 && lane > 0 && jit * 2 < lane / 2,
      '★ 레인 안 흔들림(±' + jit + 'px)이 레인 높이(' + lane
      + 'px)를 침범하지 않는다 — 크게 잡으면 두 줄이 겹쳐 둘 다 못 읽는다');
  const lanesN = Number((SRC.match(/const FLY_LANES\s*=\s*(\d+)/) || [0, 0])[1]);
  const band   = Number((SRC.match(/const FLY_BAND_PX\s*=\s*(\d+)/) || [0, 0])[1]);
  chk(lanesN * lane <= band,
      '★ 레인 ' + lanesN + '칸 × ' + lane + 'px 가 띠(' + band
      + 'px) 안에 들어간다 — 넘치면 아래쪽 레인이 잘려 안 보인다');

  /* ★ 두 파일이 어긋나는 자리다 — 글자 크기는 **HTML 의 CSS**, 레인 높이는 **app.js 의 상수**.
     한쪽만 키우면 그 순간 조용히 줄이 겹친다. 여기서 맞대어 본다.
     (sim-win-layers 가 창 층을 두 파일에서 맞대어 보는 것과 같은 이유다.) */
  /* 크기가 3단이 되면서 재야 할 것이 «가장 큰 단» 으로 바뀌었다 —
     한 화면에 대·중·소가 섞여 흐르므로, 칸은 제일 큰 것을 담아야 한다.
     그래서 .fly 계열의 font-size 를 **전부 모아 최대값**을 쓴다(대만 보지 않는다). */
  const fonts = [];
  const baseF = (flyCss.match(/font:\s*\d+\s+(\d+)px/) || [])[1];
  if(baseF) fonts.push(Number(baseF));
  let m, reSz = /\.fly\.sz-\w\{font-size:(\d+)px/g;
  while((m = reSz.exec(HTML))) fonts.push(Number(m[1]));
  const fpx = fonts.length ? Math.max.apply(null, fonts) : 0;

  const strokes = [];
  let m2, reSt = /--fly-stroke:(\d+)px/g;
  while((m2 = reSt.exec(HTML))) strokes.push(Number(m2[1]));
  const strokePx = strokes.length ? Math.max.apply(null, strokes) : 0;

  const need = Math.ceil(fpx * 1.2) + strokePx * 2 + jit * 2;
  chk(fpx > 0 && strokePx > 0 && lane >= need,
      '★ 레인 높이(' + lane + 'px)가 **가장 큰 단**(' + fpx + 'px × 1.2 + 테두리 '
      + strokePx + 'px×2 + 흔들림 ' + jit + 'px×2 = ' + need
      + 'px)을 담는다 — 큰 단만 키우고 레인을 그대로 두면 줄이 겹친다 [단: '
      + fonts.sort((a,b)=>b-a).join('/') + 'px]');

  /* 작은 단은 테두리도 같이 줄어야 한다 — 27px 에 맞춘 4px 을 16px 글자에 그대로 쓰면
     선이 글자를 먹어 한글 획이 붙는다. «글자가 작을수록 테두리도 얇다» 만 본다. */
  {
    const pairs = [];
    const bs = (flyCss.match(/--fly-stroke:(\d+)px/) || [])[1];
    if(baseF && bs) pairs.push([Number(baseF), Number(bs)]);
    let m3, rePair = /\.fly\.sz-\w\{font-size:(\d+)px;--fly-stroke:(\d+)px/g;
    while((m3 = rePair.exec(HTML))) pairs.push([Number(m3[1]), Number(m3[2])]);
    pairs.sort((a, b) => a[0] - b[0]);
    let mono = pairs.length >= 2;
    for(let i = 1; i < pairs.length; i++){ if(pairs[i][1] < pairs[i-1][1]) mono = false; }
    chk(mono, '★ 글자가 작을수록 테두리도 얇다 [' 
        + pairs.map(p=>p[0]+'px/'+p[1]+'px').join(' · ')
        + '] — 큰 글자용 굵기를 작은 글자에 그대로 쓰면 획이 붙는다');
  }
}

say('');

/* ── §6. 받은 값 거르기 ───────────────────────────────────────────── */
say('· §6 받은 값 거르기: 색 · 크기 · 이스케이프');
chk(/_chatEsc[\s\S]{0,200}_officeDemojiHtml/.test(showFly),
    '★ 이스케이프가 **먼저**, 마커 변환이 나중이다 (뒤집으면 <img> 가 글자로 나온다)');
/* 색 · 크기: 남이 보낸 문자열을 그대로 style · class 에 꽂지 않는다. 원본 함수와 표를 떼어 돌린다 */
const grab = (re) => (SRC.match(re) || [''])[0];
const PARTS = {
  colors: grab(/const FLY_COLORS\s*=\s*\[[^\]]*\];/), sizes: grab(/const FLY_SIZES\s*=\s*\[[^\]]*\];/), level: grab(/const FLY_COLOR_LEVEL\s*=\s*\d+;/),
  colorOk: grab(/function _flyColorOk\([\s\S]*?\n\}/), sizeOk: grab(/function _flySizeOk\([\s\S]*?\n\}/),
};
const loadOk = (P) => new Function(P.colors + P.sizes + P.level + P.colorOk + P.sizeOk + '\nreturn { colorOk: _flyColorOk, sizeOk: _flySizeOk };')();
const judgeOk = (P) => { try{
  const F = loadOk(P);
  return F.colorOk('#FF4D9B', 200) === '#FF4D9B' && F.colorOk('rainbow', 999) === 'rainbow'
    && F.colorOk('#FF4D9B', 199) === '' && F.colorOk('red;background:url(x)', 999) === '' && F.colorOk('', 999) === '' && F.colorOk(null, 999) === ''
    && F.sizeOk('m') === 'm' && F.sizeOk('s') === 's' && F.sizeOk(undefined) === 'l' && F.sizeOk('x" onload="y') === 'l';
}catch(_){ return false; } };
chk(Object.values(PARTS).every(Boolean), '색 표 · 크기 표 · 해금 레벨 · 거르는 함수 둘을 찾았다');
chk(judgeOk(PARTS), '★ 받은 색은 표에 있고 레벨 200 이상일 때만 · 크기는 표에 없으면 기본(대): 받은 문자열을 그대로 style · class 에 안 꽂는다');
const brk = (k, from, to) => { const o = Object.assign({}, PARTS); o[k] = o[k].replace(from, to); return o[k] === PARTS[k] ? null : o; };
const M1 = brk('colorOk', "FLY_COLORS.indexOf(String(color)) >= 0 ? String(color) : ''", 'String(color)');
const M2 = brk('colorOk', "if((level|0) < FLY_COLOR_LEVEL) return '';", '');
const M3 = brk('sizeOk', "FLY_SIZES.indexOf(v) >= 0 ? v : 'l'", 'v');
chk(!!M1 && !judgeOk(M1) && !!M2 && !judgeOk(M2) && !!M3 && !judgeOk(M3), '  mutation test: 색 표 확인 · 레벨 문턱 · 크기 표 확인 중 하나라도 빼면 빨강');

say('');
if (fail){ say('문제 ' + fail + '건'); process.exit(1); }
say('전부 통과 ✅: 받은 날리기 값을 거르고 · 레벨은 받는 쪽이 보고 · 레인이 안 겹친다');
process.exit(0);
