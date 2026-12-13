/*
 * 앱 버전(ver)을 presence 에 싣는가 — 웹 관리자가 사용자마다 버전을 본다.
 * 1. app-version.js 를 그대로 불러 돌린다 — 정상 · companion 없음 · 실패 · 이상한 값
 * 2. firebase-init.js — 판을 realtime 연결에 잇는다 · presence 쓰기는 없다
 * 4. accountSnap ver — 0.13 앱은 accountSnap 에 쓰지 않는다
 * (옛 0.12 규칙 presence/ver · licenseRequests ver · accountSnap ver 를 굴리던 3절 · 4절 규칙 줄은 #1221 에서 걷었다)
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const need = (...names) => { for(const n of names){ const s = read(n); if(s != null) return s; } say('  ? 원본 못 찾음 — ' + names[0]); process.exit(2); };
const AV = need('app-version.js', 'parts/shared/app-version.js', 'app/parts/shared/app-version.js');
const FI = need('firebase-init.js', 'parts/firebase-init.js', 'app/parts/firebase-init.js');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
const CODE = strip(FI);
const RB = need('rt-bind.js', 'parts/realtime/rt-bind.js', 'app/parts/realtime/rt-bind.js');
const RBC = strip(RB);
const mod = new Function(AV.replace(/^export (function|const) /mg, '$1 ') + '\nreturn { createAppVersion, sharedAppVersion, cleanAppVer, APP_VER_MAX };')();

(async () => {
  say('── 1. app-version.js');
  {
    const { createAppVersion, cleanAppVer, APP_VER_MAX } = mod;
    chk(APP_VER_MAX === 20, '길이 상한 20 — 서버 hello 와 같다');
    chk(cleanAppVer('0.10.3') === '0.10.3' && cleanAppVer('0.10.3-beta.1') === '0.10.3-beta.1', '버전 모양 문자열은 그대로');
    chk([null, undefined, 3, '', 'x'.repeat(21), '0.1 <b>', {}].every(v => cleanAppVer(v) === null), '  ↳ 문자열이 아니거나 · 빈칸 · 21자 · 이상한 글자는 null');
    const a = createAppVersion({ getVersion: async () => '0.10.3' });
    chk(await a.ready === '0.10.3', '★ 받은 뒤 ready = 버전');
    const b = createAppVersion({ getVersion: () => null });
    chk(await b.ready === null, '★ companion 없음(웹 · 검사): ready 는 null');
    const c = createAppVersion({ getVersion: () => { throw new Error('x'); } });
    const d = createAppVersion({ getVersion: () => Promise.reject(new Error('ipc')) });
    chk(await c.ready === null && await d.ready === null, '  ↳ 던지거나 · 거부돼도 앱이 안 깨진다(null)');
    const e = createAppVersion({ getVersion: async () => 'x'.repeat(40) });
    chk(await e.ready === null, '  ↳ 서버가 거절할 값(21자 이상)은 처음부터 안 싣는다(null)');
    chk(!/withVer|APP_VER_UNKNOWN|onReady/.test(AV), '  ↳ presence 용 withVer · «모름» 값 · onReady 는 없다(걷음)');
  }

  say('── 2. rt-bind.js — 이 판을 realtime 연결에 잇는다(Firebase presence 쓰기는 걷었다)');
  {
    chk(/import \{ sharedAppVersion \} from "\.\.\/shared\/app-version\.js";/.test(RBC), 'rt-bind.js 가 app-version.js 의 한 벌(sharedAppVersion)을 받는다');
    chk(/\(win\.companion && win\.companion\.getAppVersion\) \? win\.companion\.getAppVersion\(\) : null/.test(AV),
      '★ companion 이 없으면 getAppVersion 을 부르지 않는다');
    {
      let n = 0; const w = { companion: { getAppVersion: async () => { n++; return '0.13.0'; } } };
      const a = mod.sharedAppVersion(w), b = mod.sharedAppVersion(w);
      chk(a === b && await a.ready === '0.13.0' && n === 1, '★ 둘이 받아도 같은 한 벌 · 버전 IPC 는 한 번');
    }
    chk(/getVersion: \(\) => appVer\.ready/.test(RBC) && /sharedAppVersion\(window\)/.test(RBC) && !/createAppVersion/.test(CODE) && !/_createMyPresence|createMyPresence|onDisconnect\(/.test(CODE), '★ realtime 연결의 hello 가 한 벌(sharedAppVersion)의 판을 싣는다 · firebase-init 에는 presence 쓰기 · onDisconnect · 버전 읽기가 없다');
  }

  say('── 4. accountSnap ver (부팅마다 쓰는 계정 요약)');
  {
    /* 0.13 — 앱은 accountSnap 을 쓰지 않는다(계정 사본을 걷었다 · 서버가 원본). 규칙 칸은 옛 앱 몫으로 남아 있어 아래만 본다. */
    chk(!/setAccountSnapshot|_acctSnapClean/.test(FI.replace(/\/\*[\s\S]*?\*\//g, '')), '0.13 앱은 accountSnap 에 쓰지 않는다(setAccountSnapshot 걷음)');

  }

  say(`\n판정: 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
