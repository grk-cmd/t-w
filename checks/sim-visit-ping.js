/*
 * 앱 방문 기록 검사. 앱 visit-ping.js 를 그대로 불러 돌린다.
 * 5. 앱 모듈(한 번 · 늦게 · 실패 삼킴)  6. 앱 연결: 0.13 은 서버 POST /v2/metrics/visits(user-api.js visit) · 옛 Functions 호출 없음
 * (옛 Functions visitPing(functions/visit-ping.js) · 규칙 metrics 를 보던 1~4절은 #1221 에서 걷었다. 서버가 센다)
 */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const need = (...names) => { for(const n of names){ const s = read(n); if(s != null) return s; } say('  ? 원본 못 찾음 — ' + names[0]); process.exit(2); };
const AVP = need('visit-ping.js', 'parts/shared/visit-ping.js', 'app/parts/shared/visit-ping.js');
const FI = need('firebase-init.js', 'parts/firebase-init.js', 'app/parts/firebase-init.js');
const HTML = need('desk-companion-prototype.html', 'app/desk-companion-prototype.html');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
const app = new Function('module', 'window', AVP + '\nreturn module.exports;')({ exports: {} }, undefined);
const APPJS = need('app.js', 'parts/app.js', 'app/parts/app.js');

(async () => {
  say('── 5. 앱 모듈 (visit-ping.js)');
  {
    const { createVisitPing, VISIT_PING_DELAY_MS, VISIT_PING_FLAG } = app;
    const mkWin = () => { const w = { timers: [], setTimeout: (fn, ms) => { w.timers.push({ fn, ms }); return 1; } }; return w; };
    const flush = () => new Promise(r => setTimeout(r, 0));
    chk(VISIT_PING_DELAY_MS >= 5000 && VISIT_PING_DELAY_MS <= 15000, '기본 대기 ' + VISIT_PING_DELAY_MS / 1000 + '초 — 부팅이 붐비는 때를 피한다');

    let w = mkWin(), calls = [];
    const p = createVisitPing({ callPing: async () => { calls.push(1); }, win: w });
    chk(p.start() === true && calls.length === 0 && w.timers.length === 1 && w.timers[0].ms === VISIT_PING_DELAY_MS, '★ start 즉시 부르지 않고 대기 뒤에');
    w.timers[0].fn(); await flush(); await flush();
    chk(calls.length === 1, '  ↳ 대기 뒤 한 번');
    chk(p.start() === false && w.timers.length === 1, '★ 두 번째 start 는 아무것도 안 한다');
    const p2 = createVisitPing({ callPing: async () => { calls.push(2); }, win: w });
    chk(p2.start() === false && w.timers.length === 1 && w[VISIT_PING_FLAG] === true, '  ↳ 새로 만든 것도 창 표시를 보고 그만둔다');
    w = mkWin();
    createVisitPing({ callPing: async () => {}, win: w, delayMs: 5 }).start();
    chk(w.timers[0].ms === 5, 'delayMs 를 바꿔 끼울 수 있다');

    let threw = 0, n = 0;
    const onErr = () => { threw++; };
    process.on('unhandledRejection', onErr);
    for (const bad of [
      { callPing: async () => { n++; throw new Error('unavailable'); } },
      { callPing: () => { n++; throw new Error('sync'); } },
    ]){
      w = mkWin();
      createVisitPing(Object.assign({ win: w }, bad)).start();
      w.timers[0].fn();
    }
    await flush(); await flush(); await flush();
    process.removeListener('unhandledRejection', onErr);
    chk(threw === 0 && n === 2, '★ 서버 실패 · 동기 예외 — 전부 삼킨다(앱에 아무 영향 없음)');
    chk(!/setInterval|retry|for\s*\(|while\s*\(/.test(strip(AVP)), '다시 시도하지 않는다 — 반복 · 주기 호출 없음');
    chk(!/from\s+["']https:|firebase/i.test(strip(AVP).replace(/firebase-init/g, '')), 'Firebase 를 직접 불러오지 않는다 — 부르는 방법은 deps 로 받는다');
  }

  say('── 6. 앱 연결 — 서버 방문 기록(0.13)');
  {
    chk(!/createVisitPing|visitPing|firebase-functions/.test(strip(FI)), 'firebase-init 은 방문 기록을 모른다(옛 Functions visitPing 호출 걷음)');
    const ms = APPJS.match(/TwVisitPing\.createVisitPing\(\{([^\n]*)\}\)\.start\(\);/g) || [];
    chk(ms.length === 1 && /callPing: \(\)=>userApiMod\.visit\(\)/.test(ms[0]), 'app.js 가 한 곳에서 만들고 바로 start — 계정 provider 의 visit(POST /v2/metrics/visits)');
    chk(APPJS.indexOf('const userApiMod = ') >= 0 && APPJS.indexOf('const userApiMod = ') < APPJS.indexOf('TwVisitPing.createVisitPing('), '  ↳ 계정 provider 를 만든 뒤');
    const iV = HTML.indexOf('<script src="parts/shared/visit-ping.js"></script>'), iA = HTML.indexOf('<script src="parts/app.js"></script>');
    chk(iV > 0 && iA > iV, 'html — visit-ping.js 를 app.js 보다 먼저');
  }

  say(`\n${pass} · ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { say('  ✗ 검사가 던졌다: ' + (e && e.stack || e)); process.exit(1); });
