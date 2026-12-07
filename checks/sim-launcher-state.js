/* sim-launcher-state.js — 🧭 런처 공용 상태(launcher-state.js — 앱 모드 · 마이홈이 런처 위에 열려 있나)
   실행:  node sim-launcher-state.js   (러너 스테이징 또는 저장소 루트에서)
   ★ 왜 이 검사가 있는가 — 두 값은 바꾸는 모듈(app-mode.js · window-mode.js)이 들고 있었다. 달성표 · 마이홈 모듈이 그 모듈을 바라보고,
     그 모듈도 달성표 · 마이홈을 불러 순환이 됐다(sim-dep-cycles). 주인을 맨 아래 이 파일로 내렸으니 다시 위로 올라가지 않게 지킨다.
   ・1절: 처음 값 · 쓰고 읽기 · 만들 때마다 따로
   싣는 순서 · 만드는 줄(TDZ)은 smoke.js 가 html 차례대로 싣고 app.js 를 돌려 보고, 옛 주인으로 돌아가는 순환은 sim-dep-cycles 가 막는다.
   ・2절: mutation test */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, path.basename(f)]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const MOD = read('launcher/launcher-state.js');
if (!MOD) { say('  ? 원본 못 찾음: launcher-state.js'); process.exit(2); }
function judge(mod) {
  const r = {};
  try {
    const win = {};
    new Function('window', 'module', mod)(win, undefined);
    const a = win.TwLauncherState.createLauncherState(), b = win.TwLauncherState.createLauncherState();
    r.init = a.appMode() === 'run' && a.myHomeOpen() === false;
    a.setAppMode('editseat'); a.setMyHomeOpen(true);
    r.write = a.appMode() === 'editseat' && a.myHomeOpen() === true;
    a.setAppMode('run'); a.setMyHomeOpen(false);
    r.back = a.appMode() === 'run' && a.myHomeOpen() === false;
    b.setAppMode('editseat');
    r.apart = a.appMode() === 'run' && b.appMode() === 'editseat';
    r.keys = Object.keys(a).sort().join(',') === 'appMode,myHomeOpen,setAppMode,setMyHomeOpen';
  } catch (e) { r.err = String(e && e.message || e); }
  return r;
}

const R = judge(MOD);

say('── 1. 처음 값 · 쓰고 읽기');
chk(!R.err && R.init, '처음엔 앱 모드 run · 마이홈 닫힘' + (R.err ? ' — ' + R.err : ''));
chk(R.write && R.back, '쓰는 함수로 바꾼 값을 읽는 함수가 그대로 돌려준다(되돌리기 포함)');
chk(R.apart, '만들 때마다 따로 든다(검사 · 다시 만들기가 서로 안 섞임)');
chk(R.keys, '내놓는 이름은 넷뿐 — appMode · setAppMode · myHomeOpen · setMyHomeOpen');

say('── 2. mutation test');
chk(!judge(MOD.replace('setAppMode: (v)=>{ appMode = v; },', 'setAppMode: (v)=>{},')).write, '앱 모드 쓰기를 빼면 빨강');
chk(!judge(MOD.replace('setMyHomeOpen: (v)=>{ myHomeOpen = v; },', 'setMyHomeOpen: (v)=>{},')).write, '마이홈 열림 쓰기를 빼면 빨강');
chk(!judge(MOD.replace("let appMode = 'run';", "let appMode = 'editseat';")).init, '처음 값을 바꾸면 빨강');
say('\n' + (fail ? '✗ 통과 ' + pass + ' · 실패 ' + fail : '전부 통과 ✅ ' + pass + ''));
process.exit(fail ? 1 : 0);
