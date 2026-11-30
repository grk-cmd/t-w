/* ═══ 🍎 sim-mac-0923.js, 2026-09-23 Mac 제보 (개정 67 신설) ═══════════════════════════
   ・3절: 🧪 가짜 방 금지, 개발 표식 tw.mockRoom=1 일 때만 가짜 방(provider 없이 부르면 막히는 것은 sim-presence)
   ・5절: 🐢 성능, 설정(런처) 화면에서 숨은 3D 를 안 그린다(픽셀 비율 상한은 sim-frame-budget)
   ・6절: 🖌️ 펜 앱 — mac 은 표시 이름으로 판정(main.js _isPenApp)
   (1 · 2 · 4절 글자 찾기는 #1221 에서 걷었다, 조합 중 Enter 는 sim-chat-window · sim-key-input 이 돌려 본다)
   [실행] node checks/run.js sim-mac-0923 */
'use strict';
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = _joinRenderer(read('app.js')), MAIN = read('main.js');
if(!SRC || !MAIN){ say('  ? 원본 못 찾음, app.js · main.js'); process.exit(2); }
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
const CODE = strip(SRC);
const grab = (src, name) => { const i = src.indexOf('function ' + name + '('); if(i < 0) return ''; let k = src.indexOf('{', i), d = 0;
  for(; k < src.length; k++){ if(src[k] === '{') d++; else if(src[k] === '}' && --d === 0) return src.slice(i, k + 1); } return ''; };

(async ()=>{
say('── 3. 🧪 가짜 방');
{
  /* provider 없이 부르면 들어가지 않는 것은 sim-presence 가 실제로 돌려 본다 */
  const A = new Function('localStorage', grab(SRC, '_mockRoomAllowed') + ' return _mockRoomAllowed;');
  chk(A({ getItem:()=>null })() === false && A({ getItem:()=>'1' })() === true, '가짜 방은 tw.mockRoom=1 일 때만');
}
say('── 5. 🐢 성능');
{
  /* 픽셀 비율 상한(frame-budget.js)은 sim-frame-budget 이 실제로 돌려 본다 */
  const gate = require('./sim-renderer-src.js').frameDrawGate(CODE);
  chk(gate.ok, '설정 화면(#scene 숨김)에서는 메인 3D 를 안 그린다(회사원 모드 숨김도 — 그리기 조건을 실제로 돌려 봄 · mutation test 는 sim-frame-budget)' + (gate.bad ? ' — ' + gate.bad.slice(0, 120) : ''));
}
say('── 6. 🖌️ 펜 앱(main.js)');
{
  const re = (MAIN.match(/const PEN_APPS_MAC_RE = (\/[^\n]+\/i);/) || [])[1];
  const mk = (plat) => new Function('PEN_APPS', 'sysinput', 'process', 'const PEN_APPS_MAC_RE = ' + re + ';' + grab(MAIN, '_isPenApp') + ' return _isPenApp;')(new Set(['clipstudiopaint.exe']), { displayNameOf:(p)=>String(p).split('/').filter(x=>/\.app$/.test(x)).pop()?.replace(/\.app$/, '') || '' }, { platform:plat });
  const mac = mk('darwin'), win = mk('win32');
  chk(!!re, 'mac 이름 목록이 있다');
  chk(mac('jp.co.celsys.clipstudiopaint', '/Applications/CLIP STUDIO 1.5/CLIP STUDIO PAINT.app/Contents/MacOS/CLIP STUDIO PAINT') === true, 'mac — CLIP STUDIO PAINT.app 은 펜 앱');
  chk(mac('com.adobe.photoshop', '/Applications/Adobe Photoshop 2026/Adobe Photoshop 2026.app/Contents/MacOS/Adobe Photoshop 2026') === true, 'mac — Photoshop');
  chk(mac('com.google.chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome') === false, 'mac — Chrome 은 아님');
  chk(win('clipstudiopaint.exe', 'C:\\x\\CLIPStudioPaint.exe') === true && win('chrome.exe', 'C:\\x\\chrome.exe') === false, 'Windows 는 예전 exe 목록 그대로');
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
})();
