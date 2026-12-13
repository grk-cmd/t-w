/* sim-admin-csp.js: 웹 관리자 Hosting CSP(firebase.json `/admin/**`)가 관리자 API 주소를 막지 않는가
   실행:  node checks/run.js sim-admin-csp
   ★ 왜: 웹 관리자가 부르는 API 주소(apps/admin/src/shared/api/api.ts PROD_API_BASE_URL)가 connect-src 에 없으면
     브라우저가 요청을 막고, 웹 관리자가 API 대신 RTDB 통째 읽기로 넘어간다(2026-10-13 실제로 그랬다).
     예전에는 sim-account-delete 8절(옛 Functions 절)이 이 줄을 같이 봤다. 그 절을 걷으며(#1221) 이 검사로 옮겼다.
   ・1절: 진짜 firebase.json: hosting main 의 `/admin/**` CSP connect-src 에 관리자 API 주소가 있다
   ・2절: mutation test: 사본 firebase.json 에서 그 주소를 빼거나 CSP 줄을 빼면 빨강 */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const CFG = ['firebase.json', path.join('firebase', 'firebase.json'), path.join(__dirname, '..', 'firebase', 'firebase.json')].find((p) => fs.existsSync(p));
if (!CFG) { say('  ? 원본 못 찾음 — firebase.json'); process.exit(2); }
const SRC = fs.readFileSync(CFG, 'utf8');

/* apps/admin/src/shared/api/api.ts PROD_API_BASE_URL 와 같아야 한다(러너 스테이징에는 apps/admin 이 없어 글로 적어 둔다 · 저장소에서 돌면 맞대 본다) */
const API_BASE = 'https://api.together-working.com';
const ADMIN_API = [path.join('apps', 'admin', 'src', 'shared', 'api', 'api.ts'), path.join(__dirname, '..', 'apps', 'admin', 'src', 'shared', 'api', 'api.ts')].find((p) => fs.existsSync(p));

const cspOf = (text) => {
  try {
    const hs = [].concat(JSON.parse(text).hosting);
    const main = hs.find((x) => x.target === 'main') || hs[0];
    const h = (main.headers || []).find((x) => x.source === '/admin/**');
    return ((h && h.headers || []).find((x) => x.key === 'Content-Security-Policy') || {}).value || '';
  } catch (_) { return ''; }
};
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const allows = (text) => new RegExp('connect-src[^;]*' + esc(API_BASE) + '(\\s|;|$)').test(cspOf(text));

say('── 1. firebase.json /admin/** CSP');
chk(cspOf(SRC).length > 0, 'hosting main 에 /admin/** Content-Security-Policy 가 있다');
chk(allows(SRC), '★ connect-src 에 관리자 API 주소(' + API_BASE + '). 없으면 브라우저가 막아 API 대신 늘 폴백한다');
if (ADMIN_API) {
  const m = fs.readFileSync(ADMIN_API, 'utf8').match(/PROD_API_BASE_URL = '([^']+)'/);
  chk(!!m && m[1] === API_BASE, '  ↳ 웹 관리자 PROD_API_BASE_URL 과 같은 주소(' + (m ? m[1] : '못 찾음') + ')');
} else {
  say('  · 웹 관리자 폴더가 없는 자리(러너): PROD_API_BASE_URL 맞대기는 저장소에서 돈다');
}

say('── 2. mutation test');
{
  const noApi = SRC.split(' ' + API_BASE).join('');
  chk(noApi !== SRC && !allows(noApi), '사본에서 관리자 API 주소를 빼면 빨강');
  const j = JSON.parse(SRC);
  for (const hs of [].concat(j.hosting)) for (const h of (hs.headers || [])) if (h.source === '/admin/**') h.headers = h.headers.filter((x) => x.key !== 'Content-Security-Policy');
  chk(!allows(JSON.stringify(j)), '사본에서 /admin/** CSP 줄을 빼면 빨강');
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
