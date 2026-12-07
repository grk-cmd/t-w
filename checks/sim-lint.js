/* sim-lint.js — 🧹 «우리 안티패턴 금지» 린트(apps/desktop/eslint.config.js)가 실제로 막는가
   실행:  node checks/sim-lint.js   (러너 · 저장소 루트 어디서든)
   ★ 왜 — 새로 생기는 안티패턴은 린트로 막고, 있던 것은 기준선(apps/desktop/eslint-suppressions.json)으로 얼린다.
     규칙 · 기준선을 더하는 법은 docs/LINT.md.
   ・1절: 저장소 앱 폴더를 ESLint(CLI 그대로)로 돌려 — 기준선 밖 위반 0 · 기준선에 낡은 줄 없음(줄었으면 prune) ·
          기준선이 가리키는 파일이 다 있음 · 대상 파일(main.js · app/parts/app.js)을 정말 읽었음.
   ・2절: mutation test — 규칙마다 나쁜 예는 그 규칙 이름으로 빨강 · 좋은 예는 통과(ESLint Node API lintText).
   ・3절: 기준선 ratchet — 임시 폴더에서 «기준선 1개 + 같은 위반 1개 더» 는 빨강 · «하나 지움» 은 낡은 줄로 빨강 ·
          메인 ↔ 렌더러 경계를 넘는 파일을 넣으면 빨강(mutation test).
   ⚠️ 러너는 검사를 저장소 밖 임시 폴더(스테이징)에서 돌리고 NODE_PATH 로 저장소 node_modules 를 넘긴다.
     스테이징엔 앱 · 검사 · 루트 파일이 한 층에 섞여 있어 린트 대상을 그대로 못 쓴다 — 그래서 저장소 앱 폴더를
     NODE_PATH(…/node_modules 의 위)에서 찾아 그곳을 돌린다.
   ⚠️ eslint 가 안 깔렸으면(루트 npm install 전) 로컬은 «원본 없음» 으로 물러나고, CI 에서는 빨강(설치 줄이 빠지면 검사가 조용히 꺼지지 않게). */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };

const CONFIG = 'eslint.config.js';
const SUPPRESS = 'eslint-suppressions.json';
const RULES = ['tw/no-timer', 'tw/no-firebase-api', 'tw/ls-key-prefix', 'tw/no-main-require-renderer', 'tw/no-renderer-import-main',
  'tw/no-firebase-data', 'tw/no-placeholder-store', 'tw/policy-constant'];

/* ── 찾기 ─────────────────────────────────────────────────────────────── */
const nodePaths = (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean);
const desktopCandidates = [
  path.resolve('apps', 'desktop'),
  path.resolve(__dirname, '..', 'apps', 'desktop'),
  ...nodePaths.map((p) => path.join(path.dirname(p), 'apps', 'desktop')),
];
const DESKTOP = desktopCandidates.find((d) => fs.existsSync(path.join(d, CONFIG)) && fs.existsSync(path.join(d, 'app', 'parts')));
if (!DESKTOP) { say('  ? 원본 못 찾음 — apps/desktop/eslint.config.js'); process.exit(2); }

let eslintMod = null, ESLINT_BIN = null;
for (const from of [DESKTOP, __dirname, process.cwd()]) {
  try {
    eslintMod = require(require.resolve('eslint', { paths: [from] }));
    ESLINT_BIN = path.join(path.dirname(require.resolve('eslint/package.json', { paths: [from] })), 'bin', 'eslint.js');
    break;
  } catch (_) { /* 다음 자리 */ }
}
if (!eslintMod) {
  if (process.env.CI) { say('  ✗ eslint 를 못 찾음 — checks.yml 의 설치 줄을 확인'); process.exit(1); }
  say("  ? 원본 못 찾음 — Cannot find module 'eslint' (저장소 루트에서 npm install)"); process.exit(2);
}
const NODE_MODULES = path.resolve(path.dirname(ESLINT_BIN), '..', '..');

const runCli = (cwd, args) => spawnSync(process.execPath, [ESLINT_BIN, ...args], {
  cwd, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024,   // json 출력은 억제된 파일의 원문까지 싣는다(app.js 등)
  env: Object.assign({}, process.env, { NODE_PATH: [NODE_MODULES, process.env.NODE_PATH].filter(Boolean).join(path.delimiter) }),
});
const parseJson = (s) => { try { return JSON.parse(s); } catch (_) { return null; } };

(async () => {
  /* ── 1절: 저장소 ───────────────────────────────────────────────────── */
  say('1절 — 저장소(' + path.relative(process.cwd(), DESKTOP) + ') 린트');
  const r = runCli(DESKTOP, ['.', '-f', 'json']);
  const results = parseJson(r.stdout);
  chk(Array.isArray(results), 'ESLint 가 끝까지 돌았다' + (Array.isArray(results) ? '' : ' — ' + (r.stderr || r.stdout).trim().split('\n').slice(0, 3).join(' / ')));
  if (Array.isArray(results)) {
    const msgs = results.flatMap((f) => f.messages.map((m) => Object.assign({ file: path.relative(DESKTOP, f.filePath) }, m)));
    for (const m of msgs.slice(0, 20)) say('      ' + m.file + ':' + m.line + ' ' + (m.ruleId || '읽기 오류') + ' — ' + m.message);
    chk(msgs.length === 0, '기준선 밖 위반 0' + (msgs.length ? ` — ${msgs.length}건(고치거나, 까닭이 있으면 PR «왜» 에 적고 npm run lint:baseline)` : ''));
    const linted = new Set(results.map((f) => path.relative(DESKTOP, f.filePath).split(path.sep).join('/')));
    chk(linted.has('main.js') && linted.has('app/parts/app.js') && linted.has('app/parts/firebase-init.js'),
      `대상 파일을 정말 읽었다(main.js · app/parts/app.js · firebase-init.js · 모두 ${linted.size}개)`);
  }
  const stale = /suppressions left that do not occur anymore/.test(r.stderr);
  chk(!stale, '기준선에 낡은 줄 없음' + (stale ? ' — 고쳐서 줄었다. npm run lint:prune 로 기준선을 내릴 것' : ''));
  const sup = parseJson(fs.readFileSync(path.join(DESKTOP, SUPPRESS), 'utf8')) || {};
  const gone = Object.keys(sup).filter((f) => !fs.existsSync(path.join(DESKTOP, f)));
  chk(gone.length === 0, '기준선이 가리키는 파일이 다 있다' + (gone.length ? ' — 없는 파일: ' + gone.join(' · ') + '(npm run lint:prune 은 못 지운다 — 손으로 그 칸을 지울 것)' : ''));
  const unknown = Object.values(sup).flatMap((rules) => Object.keys(rules)).filter((id) => !RULES.includes(id));
  chk(unknown.length === 0, '기준선의 규칙 이름이 다 이 검사가 아는 것' + (unknown.length ? ' — ' + [...new Set(unknown)].join(' · ') : ''));
  const total = {};
  for (const rules of Object.values(sup)) for (const [id, v] of Object.entries(rules)) total[id] = (total[id] || 0) + v.count;
  say('      기준선: ' + RULES.map((id) => `${id} ${total[id] || 0}`).join(' · '));

  /* ── 2절: mutation test ──────────────────────────────────────────────────── */
  say('2절 — mutation test(규칙마다 나쁜 예 빨강 · 좋은 예 통과)');
  const eslint = new eslintMod.ESLint({ cwd: DESKTOP, overrideConfigFile: path.join(DESKTOP, CONFIG) });
  const R = 'app/parts/room/zz-sim-lint.js';
  const MAIN = 'main.js';
  const ESM_R = 'app/parts/realtime/rt-bind.js';   // ES 모듈로 읽는 렌더러 파일(import 구문)
  const cases = [
    ['tw/no-timer', R, 'setTimeout(()=>go(), 0);', true],
    ['tw/no-timer', R, 'window.setTimeout(go, 50);', true],
    ['tw/no-timer', R, 'requestAnimationFrame(()=>layout());', true],
    ['tw/no-timer', R, 'globalThis.requestAnimationFrame(f);', true],
    ['tw/no-timer', R, "onReady(()=>go()); clearTimeout(t); timer.setTimeout(1);", false],
    ['tw/no-timer', MAIN, 'setTimeout(()=>go(), 0);', false],
    ['tw/no-firebase-api', R, 'firebaseAPI.saveMyHome(uid, d);', true],
    ['tw/no-firebase-api', R, 'if(window.firebaseAPI) go();', true],
    ['tw/no-firebase-api', R, 'const api = deps.myhomeApi; api.save(d); const o = { firebaseAPI: 1 }; x.firebaseAPI;', false],
    ['tw/no-firebase-api', 'app/parts/shared/net-ready.js', 'const api = window.firebaseAPI; firebaseAPI.x();', false],
    ['tw/no-firebase-api', 'app/parts/firebase-init.js', 'window.firebaseAPI = {}; export const a = 1;', false],
    ['tw/ls-key-prefix', R, "localStorage.setItem('chatPos', v);", true],
    ['tw/ls-key-prefix', R, "window.localStorage.getItem('tw_chat_pos');", true],
    ['tw/ls-key-prefix', R, 'localStorage.removeItem(`seat.${id}`);', true],
    ['tw/ls-key-prefix', R, "localStorage.getItem('tw.chat.pos'); localStorage.setItem(KEY, v); localStorage.getItem(`tw.seat.${id}`); store.setItem('x', 1);", false],
    ['tw/no-main-require-renderer', MAIN, "const X = require('./app/parts/shared/help-site');", true],
    ['tw/no-main-require-renderer', 'overlay-win.js', "require('../desktop/app/parts/x');", true],
    ['tw/no-main-require-renderer', MAIN, "const o = require('./overlay-win'); const e = require('electron'); const p = require('path').join(__dirname, 'app');", false],
    ['tw/no-main-require-renderer', R, "require('./app/parts/x');", false],
    ['tw/no-main-require-renderer', MAIN, "import('./app/parts/x.js');", true],
    ['tw/no-main-require-renderer', 'preload.js', "const h = require('./app/parts/shared/help-site.js');", true],
    ['tw/no-renderer-import-main', R, "const fs = require('fs');", true],
    ['tw/no-renderer-import-main', R, "const { ipcRenderer } = require('electron');", true],
    ['tw/no-renderer-import-main', R, "import('node:path').then(go);", true],
    ['tw/no-renderer-import-main', R, "import('../../../main.js');", true],
    ['tw/no-renderer-import-main', ESM_R, "import { x } from '../../../preload.js';", true],
    ['tw/no-renderer-import-main', ESM_R, "export * from '../../../overlay-win.js';", true],
    ['tw/no-renderer-import-main', ESM_R, "import { a } from './realtime-link.js'; import { b } from '../shared/app-version.js'; import { c } from 'https://www.gstatic.com/x.js';", false],
    ['tw/no-renderer-import-main', R, "if(typeof module !== 'undefined') module.exports = api; window.companion.send('x');", false],
    ['tw/no-renderer-import-main', MAIN, "const fs = require('fs');", false],
    ['tw/no-main-require-renderer', MAIN, "const A = require('./app');", true],
    ['tw/no-renderer-import-main', R, "const fs = window.require('fs');", true],
    ['tw/no-renderer-import-main', R, "import('@electron/remote');", true],
    ['tw/no-firebase-data', ESM_R, "import * as db from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js'; db.set(db.ref(x, 'a'), 1);", true],
    ['tw/no-firebase-data', ESM_R, "export { ref } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';", true],
    ['tw/no-firebase-data', R, "import('https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js');", true],
    ['tw/no-placeholder-store', R, "_lsSet('tw.userName', getDisplayName());", true],
    ['tw/no-placeholder-store', R, "hub.request({ t: 'x', name: TwPersonName.shown(n) });", true],
    ['tw/no-placeholder-store', R, "rt.emit('name', TwPersonName.shown(n)); api.updateProfile({ name: getDisplayName() });", true],
    ['tw/no-firebase-data', ESM_R, "import { ref, onValue } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js'; onValue(ref(db, 'a'), f);", true],
    ['tw/no-firebase-data', ESM_R, "import { getStorage } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js';", true],
    ['tw/no-firebase-data', ESM_R, "import { getAuth } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'; getAuth(); api.get('/me');", false],
    ['tw/no-placeholder-store', R, "localStorage.setItem('tw.userName', TwPersonName.shown(n));", true],
    ['tw/no-placeholder-store', R, "api.saveProfile(uid, { name: getDisplayName() });", true],
    ['tw/no-placeholder-store', R, "net.sendInvite(uid, TwPersonName.NO_NAME);", true],
    ['tw/no-placeholder-store', R, "postName('이름 없음');", true],
    ['tw/no-placeholder-store', R, "el.textContent = TwPersonName.shown(n); el.setAttribute('title', getDisplayName()); api.saveProfile(uid, { name: getUserName() });", false],
  ];
  for (const [rule, file, code, bad] of cases) {
    const [res] = await eslint.lintText(code, { filePath: path.join(DESKTOP, file) });
    const hit = res.messages.filter((m) => m.ruleId === rule);
    const broken = res.messages.filter((m) => m.fatal);
    const ok = !broken.length && (bad ? hit.length > 0 && hit.every((m) => /—/.test(m.message)) : hit.length === 0);
    chk(ok, `${bad ? '빨강' : '통과'} ${rule} · ${file} · ${code.slice(0, 48)}` + (broken.length ? ' — 읽기 오류 ' + broken[0].message : ''));
  }

  /* 정책 상수 — 허용 목록(policy-constants.allow)에 없는 정책 이름 상수는 빨강 · 화면 숫자 · 3D 폴더 · 목록에 있는 것은 통과 */
  const PC = 'tw/policy-constant';
  const pcCases = [
    [R, 'const DAILY_MAX = 7;', true],
    [R, 'function f(){ const HOLD_MS = 3 * 60 * 1000; return HOLD_MS; }', true],
    [R, '// 하루 상한\nconst SEND_N = 5;', true],
    [R, 'const MIN_APP_VERSION = -1;', true],
    [R, 'const BAN_DURATION_DAYS = 3; const COOLDOWN_H = 2;', true],
    [R, "const FADE_MS = 300; const ICON_SIZE = 24; const limit = 5; let RETRY_MAX = 3; const NAME_MAX = '12'; const LIMITS = { a: 1 };", false],
    ['app/parts/character/zz-sim-lint.js', 'const DAILY_MAX = 7;', false],
    ['app/parts/room/presence.js', 'const AUTO_AWAY_MS = 1;', false],
  ];
  for (const [file, code, bad] of pcCases) {
    const [res] = await eslint.lintText(code, { filePath: path.join(DESKTOP, file) });
    const hit = res.messages.filter((m) => m.ruleId === PC);
    const broken = res.messages.filter((m) => m.fatal);
    chk(!broken.length && (bad ? hit.length > 0 : hit.length === 0), `${bad ? '빨강' : '통과'} ${PC} · ${file} · ${code.slice(0, 48).replace(/\n/g, ' ')}` + (broken.length ? ' (읽기 오류 ' + broken[0].message + ')' : ''));
  }

  /* 허용 목록 — 칸 · 분류 · 까닭 · 낡은 줄. 목록을 무시하고({ all: true }) 지금 코드의 정책 상수를 모두 모아 견준다 */
  say('2-2절 — 정책 상수 허용 목록(policy-constants.allow)');
  const allowText = fs.readFileSync(path.join(DESKTOP, 'policy-constants.allow'), 'utf8');
  const entries = [];
  const badAllow = [];
  allowText.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const cols = line.split('|').map((c) => c.trim());
    if (cols.length !== 3 || cols.some((c) => !c)) { badAllow.push(`${i + 1}줄 칸이 셋이 아님`); return; }
    const [name, kind, reason] = cols;
    if (!['a', 'b', 'c'].includes(kind)) badAllow.push(`${i + 1}줄 분류 ${kind}`);
    if (kind === 'a' && !/`[a-z]+\.[A-Za-z]+(\.[A-Za-z]+)?`/.test(reason)) badAllow.push(`${i + 1}줄 (a) 인데 설정 키(\`키\`)가 없음`);
    if (kind === 'b' && !/이전 대상 #\d+/.test(reason)) badAllow.push(`${i + 1}줄 (b) 인데 «이전 대상 #이슈» 가 없음`);
    entries.push(name);
  });
  const dup = entries.filter((n, i) => entries.indexOf(n) !== i);
  chk(badAllow.length === 0, '목록 줄 모양(이름 | a·b·c | 까닭 · a 는 `키` · b 는 이슈)' + (badAllow.length ? ': ' + badAllow.slice(0, 5).join(' · ') : ''));
  chk(dup.length === 0, '같은 이름이 두 번 없음' + (dup.length ? ': ' + dup.join(' · ') : ''));
  const all = new eslintMod.ESLint({ cwd: DESKTOP, overrideConfigFile: path.join(DESKTOP, CONFIG), overrideConfig: { rules: { [PC]: ['error', { all: true }] } } });
  const found = new Set();
  for (const f of await all.lintFiles(['app/parts/**/*.js'])) {
    for (const m of f.messages) if (m.ruleId === PC) { const k = /\(([^)]+)\)/.exec(m.message); if (k) found.add(k[1]); }
  }
  const staleAllow = entries.filter((n) => !found.has(n));
  const pcBaseline = Object.entries(sup).filter(([, rules]) => rules[PC]).map(([f]) => f);
  chk(pcBaseline.length === 0, `${PC} 는 기준선(${SUPPRESS})에 올리지 않는다(까닭은 허용 목록에)` + (pcBaseline.length ? ': ' + pcBaseline.join(' · ') : ''));
  chk(found.size > 100, `정책 상수 후보를 정말 모았다(${found.size}개)`);
  chk(staleAllow.length === 0, '목록에 낡은 줄 없음' + (staleAllow.length ? ': ' + staleAllow.slice(0, 5).join(' · ') + '(옮겼거나 지웠으면 그 줄을 지울 것)' : ''));

  /* ── 3절: 기준선 ratchet ──────────────────────────────────────────────── */
  say('3절 — 기준선 ratchet(임시 폴더)');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-sim-lint-'));
  try {
    fs.copyFileSync(path.join(DESKTOP, CONFIG), path.join(tmp, CONFIG));
    const f = path.join(tmp, 'app', 'parts', 'room', 'a.js');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(path.join(tmp, SUPPRESS), JSON.stringify({ 'app/parts/room/a.js': { 'tw/no-timer': { count: 1 } } }));
    const step = (code) => { fs.writeFileSync(f, code); return runCli(tmp, ['.']); };
    const same = step('setTimeout(go, 1);\n');
    chk(same.status === 0, '기준선만큼(1개)은 통과' + (same.status ? ' — ' + (same.stdout + same.stderr).trim().split('\n').slice(-2).join(' / ') : ''));
    const more = step('setTimeout(go, 1);\nsetTimeout(go, 2);\n');
    chk(more.status === 1 && /tw\/no-timer/.test(more.stdout), '하나 더 생기면 빨강');
    const other = step('firebaseAPI.x();\n');
    chk(other.status !== 0 && /tw\/no-firebase-api/.test(other.stdout), '타이머를 지우고 다른 금지를 넣어도 빨강(규칙 이름이 따로)');
    const fewer = step('go();\n');
    chk(fewer.status === 2 && /do not occur anymore/.test(fewer.stderr), '줄면 낡은 줄로 빨강(prune 하라고)');

    /* 경계 mutation test — 기준선이 빈 폴더에 경계를 넘는 파일을 하나씩 넣으면 빨강, 빼면 통과 */
    fs.writeFileSync(f, 'go();\n');
    fs.writeFileSync(path.join(tmp, SUPPRESS), '{}');
    const clean = runCli(tmp, ['.']);
    chk(clean.status === 0, '경계: 넘는 파일이 없으면 통과' + (clean.status ? ' — ' + (clean.stdout + clean.stderr).trim().split('\n').slice(-2).join(' / ') : ''));
    const mainBad = path.join(tmp, 'zz-main.js');
    fs.writeFileSync(mainBad, "const X = require('./app/parts/room/a.js');\n");
    const m2r = runCli(tmp, ['.']);
    chk(m2r.status === 1 && /tw\/no-main-require-renderer/.test(m2r.stdout), '경계: 메인 파일이 app/ 를 require 하면 빨강');
    fs.rmSync(mainBad);
    fs.writeFileSync(f, "const X = require('../../../zz-main.js');\n");
    const r2m = runCli(tmp, ['.']);
    chk(r2m.status === 1 && /tw\/no-renderer-import-main/.test(r2m.stdout), '경계: 렌더러 파일이 메인 쪽 파일을 require 하면 빨강');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  say(`통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { say('  ✗ 검사가 던졌다 — ' + (e && e.stack || e)); say(`통과 ${pass} · 실패 ${fail + 1}`); process.exit(1); });
