/* ═══ 🩹 sim-fix-1008b.js · 10-08 개선 묶음: 친구창 방 코드 (2026-10-08 신설) ═══════
   ・1절: 마이홈 친구창 방 코드는 남이 정한 방 코드를 escHtml 로 씻어 넣는다(mh-fpill-code 로 감싼 그 자리)
   [실행] app.js · myhome-inbox.js 가 있는 폴더에서. */
'use strict';
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
/* 📩 수령함 · 💝 선물함 · 👥 마이홈 친구 목록은 parts/myhome/myhome-inbox.js 로 옮겼다(앱 FSD 15번) — 렌더러 쪽 한 벌 = app.js + 그 파일.
   ⚠️ 그 파일이 없으면 «못 찾음» 으로 멈춘다 — app.js 만 보고 빨개지거나 초록인 척하지 않게. */
const APP0 = _joinRenderer(read('app.js')), MI = read('myhome-inbox.js');
if(!APP0 || !MI){ say('  ? 원본 못 찾음 — ' + (!APP0 ? 'app.js ' : '') + (!MI ? 'myhome-inbox.js' : '')); process.exit(2); }
const APP = APP0 + '\n' + MI;
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"])\/\/[^\n]*/g, '$1 ');
const A = strip(APP);

say('── 1. 친구창 방 코드');
chk(/<span class="mh-fpill-code'\+\(friendVisit\?' go" title="클릭하면 놀러 가요':''\)\+'">'\+\(f\.locked\?'🔒 ':''\)\+escHtml\(roomTag\)\+'<\/span>/.test(A), '방 코드를 mh-fpill-code 로 감싼다 · escHtml 은 그대로 · 🔒 는 고정 글자로 앞에 (🏠 놀러 가기 go 표시는 sim-friend-visit)');

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
