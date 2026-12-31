/* sim-run-rect.js — 🖥️ 실행 창 자리(run-rect.js) · 🧪 --tw-run-band 시험 스위치
   실행:  node checks/run.js sim-run-rect
   ★ 왜 이 검사가 있는가 — 실행 진입 · 모니터 바꾸기 · 표시 설정 바뀜 세 길이 같은 사각형을 써야 한다.
     시험 스위치는 «CPU 가 창 넓이에 따라 주는가» 를 재는 것이라, 스위치가 없을 때는 «작업영역 − 틈» 과 한 픽셀도 달라지면 안 된다.
     틈은 위에 있어야 한다 — 아래에 두면 작업표시줄 바로 위에서 캐릭터가 잘린다(B-1226-5).
   ・1절: parseBand — 없음 · 이상한 값 · 경계(0 · 1 · 하한) / runRect — 스위치 없음은 틈만큼 위에서 내려옴 · 아래 끝은 늘 작업영역 아래 끝
   ・2절: mutation test
   ・(옛 2절 걷음) main.js 연결 글자 대조 · _runRectOf 줄 모양 · 부르는 수를 박아 둔 것이라 지웠다. */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const find = (...c) => c.find(f => fs.existsSync(f));
const MODF = find('run-rect.js', 'app/parts/launcher/run-rect.js');
if (!MODF) { say('  ? 원본 못 찾음 · run-rect.js'); process.exit(2); }
const MOD = fs.readFileSync(MODF, 'utf8');
const load = (src) => { const m = { exports: {} }; new Function('module', 'exports', src)(m, m.exports); return m.exports; };

function judge(src){
  const r = {};
  try {
    const R = load(src);
    const P = (a) => R.parseBand(['electron', '.', ...a]);
    r.parse = P([]) === 1 && P(['--tw-run-band=0.4']) === 0.4 && P(['--tw-run-band=abc']) === 1 && P(['--tw-run-band=']) === 1
      && P(['--tw-run-band=0']) === 1 && P(['--tw-run-band=-1']) === 1 && P(['--tw-run-band=1']) === 1 && P(['--tw-run-band=2']) === 1
      && P(['--tw-run-band=0.1']) === R.BAND_MIN && P(['--tw-run-band=0.25']) === 0.25 && P(['--other=0.4']) === 1
      && R.parseBand(undefined) === 1 && R.parseBand([null, 5]) === 1;
    const WA = { x: 2560, y: 71, width: 1920, height: 1040 };
    const full = R.runRect(WA, 1028, 1);
    r.same = JSON.stringify(full) === JSON.stringify({ x: 2560, y: 83, width: 1920, height: 1028 }) && full.y + full.height === WA.y + WA.height;   // 틈 12 는 위
    r.noGap = JSON.stringify(R.runRect(WA, 1040, 1)) === JSON.stringify(WA);   // 틈 0(맥 기본값) — 작업영역 그대로
    r.small = R.runRect({ x: 0, y: 40, width: 800, height: 50 }, 100, 1).y === 40;   // 최소 높이 100 이 작업영역보다 커도 위로 안 넘친다
    const b = R.runRect(WA, 1028, 0.4);
    r.band = b.x === 2560 && b.width === 1920 && b.height === 411 && b.y + b.height === 71 + 1040;    // 아래 끝은 그대로 · 위만 내려온다
    const t = R.runRect({ x: 0, y: 0, width: 800, height: 100 }, 100, R.BAND_MIN);
    r.tiny = t.height === 25 && t.y === 75 && Number.isInteger(t.y) && Number.isInteger(t.height);
    r.switchName = R.BAND_SWITCH === 'tw-run-band';
  } catch (e) { r.err = e && e.message; }
  return r;
}

say('── 1. 규칙(실제로 돌린다)');
const R = judge(MOD);
if (R.err) chk(false, '돌리다 멈춤 — ' + R.err);
chk(R.parse, 'parseBand — 없음 · 숫자 아님 · 0 이하 · 1 이상은 1(전체) · 하한 아래는 BAND_MIN · 다른 스위치는 무시');
chk(R.same, 'runRect — 틈은 맨 위 · 아래 끝은 작업영역 아래 끝(작업표시줄 바로 위)');
chk(R.noGap, '  틈 0 이면 작업영역 그대로(맥)');
chk(R.small, '  작업영역이 아주 낮아도 위로 넘치지 않는다');
chk(R.band, '  0.4 띠 — 너비 · x 그대로 · 아래 끝 그대로 · 높이 40%');
chk(R.tiny, '  하한 띠도 정수 픽셀');
chk(R.switchName, '스위치 이름 tw-run-band');

say('── 2. mutation test');
{
  const broke = (from, to) => { const m = MOD.replace(from, to); return m === MOD ? null : judge(m); };
  const b1 = broke('const full = Math.round(overlayHeight);', 'const full = Math.round(overlayHeight) - 1;');
  chk(b1 && !b1.same, '스위치가 없을 때 높이가 1px 라도 다르면 빨강');
  const b2 = broke("y: workArea.y + Math.max(0, workArea.height - h)", "y: workArea.y");
  chk(b2 && !b2.band && !b2.same, '창을 위에 붙이면(틈이 작업표시줄 위로 감) 빨강');
  const b5 = broke("Math.max(0, workArea.height - h)", "(workArea.height - h)");
  chk(b5 && !b5.small, '위로 넘침을 안 막으면 빨강');
  const b3 = broke("if(!Number.isFinite(v) || v <= 0 || v >= 1) return 1;", "if(!Number.isFinite(v)) return 1;");
  chk(b3 && !b3.parse, '0 · 1 이상 값을 띠로 받으면 빨강');
  const b4 = broke('return Math.max(BAND_MIN, v);', 'return v;');
  chk(b4 && !b4.parse, '하한을 빼면 빨강');
}

say('');
say((fail ? '✗' : '✓') + ' 통과 ' + pass + ' · 실패 ' + fail);
process.exit(fail ? 1 : 0);
