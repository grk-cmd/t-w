/* sim-ci-check-skip.js — 🚦 release-start ② 검사 건너뛰기(scripts/ci-check-skip.sh) · 앱 검사가 볼 파일 판단(scripts/ci-app-changed.sh)
   실행:  node sim-ci-check-skip.js   (러너 스테이징 또는 저장소 루트에서 · bash · git 이 있어야 한다)
   ★ 왜 이 검사가 있는가 — 문서만 바뀐 커밋은 checks.yml 이 «npm run check» 를 Skipped 로 둬 main 머리에 통과 기록이 없다.
     release-start 는 가장 가까운 통과 조상을 찾아, 그 뒤가 앱 검사가 안 보는 파일만일 때만 건너뛴다.
     건너뛰면 안 되는 때(코드가 섞임 · 조회 실패 · 기록 없음)에 건너뛰면 검사 안 한 판이 나간다.
   ・1절: ci-app-changed.sh 판정 — 문서만 · 코드 섞임 · .github · 검사가 읽는 문서 · 관리자 · 홈페이지
   ・2절: ci-check-skip.sh — 임시 git 저장소 + 가짜 gh 로 머리 통과 · 문서만 · 코드 섞임 · 앱 코드 옮김 · 조회 실패 · 기록 없음 · 20 커밋 넘음
   ・3절: mutation test — 바뀐 파일을 안 봄 · 조회 실패를 «기록 없음» 으로 · --no-renames 빼기 · 검사가 읽는 문서를 빼먹음
   ⚠️ 이 파일에는 .md 이름을 따옴표로 쓰지 않는다 — ci-app-changed.sh 가 checks/*.js 에서 따옴표 붙은 문서 이름을 찾으므로
     여기 쓰면 그 문서가 «검사가 읽는 문서» 가 된다. 문서 이름은 백틱으로만 쓴다. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, execSync } = require('child_process');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, path.join(__dirname, f), path.join(__dirname, '..', f)]) { try { return fs.readFileSync(c, 'utf8'); } catch (_) {} } return null; };
const APP_SRC = read('scripts/ci-app-changed.sh');
const SKIP_SRC = read('scripts/ci-check-skip.sh');
if (!APP_SRC || !SKIP_SRC) { say('  ? 원본 못 찾음 — scripts/ci-app-changed.sh · scripts/ci-check-skip.sh'); process.exit(2); }
try { execSync('bash --version && git --version', { stdio: 'ignore' }); } catch (_) { say('  ? bash · git 이 없다 — 돌리지 못함'); process.exit(2); }

const rm = (d) => { try { fs.rmSync(d, { recursive: true, force: true }); } catch (_) {} };
const Q = String.fromCharCode(39);   // 작은따옴표 — 가짜 검사 파일 안에서만 쓴다

/* 저장소 모양 — scripts/ 두 스크립트 · checks/ 가짜 검사(문서 둘을 따옴표로 읽는다) */
function layout(d, appSrc, skipSrc) {
  fs.mkdirSync(path.join(d, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(d, 'checks'), { recursive: true });
  fs.writeFileSync(path.join(d, 'scripts', 'ci-app-changed.sh'), appSrc);
  fs.writeFileSync(path.join(d, 'scripts', 'ci-check-skip.sh'), skipSrc);
  fs.writeFileSync(path.join(d, 'checks', 'sim-fake.js'),
    `read(${Q}${`docs/READ_BY_CHECK.md`}${Q}); read("${`BASE_ONLY.md`}");\n`);
}

/* ── 1절 판정 표 ── */
function appTable(appSrc) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-appchg-'));
  layout(d, appSrc, SKIP_SRC);
  const run = (files) => {
    const r = spawnSync('bash', ['scripts/ci-app-changed.sh'], { cwd: d, input: files.join('\n') + '\n', encoding: 'utf8' });
    return r.status === 0 ? r.stdout.trim() : 'ERR';
  };
  const rows = [
    ['릴리즈 노트만', [`docs/release-notes/0.14.7.md`], 'false'],
    ['문서 + 앱 코드', [`docs/release-notes/0.14.7.md`, `apps/desktop/app/parts/app.js`], 'true'],
    ['관리자 · 홈페이지만', [`apps/admin/src/a.ts`, `apps/web/index.html`], 'false'],
    ['.github 바뀜', [`.github/workflows/checks.yml`], 'true'],
    ['.github 안 문서', [`.github/pull_request_template.md`], 'true'],
    ['checks/ 안 문서', [`checks/CHECKS.md`], 'true'],
    ['디자인 시스템 문서', [`docs/design-system/a.md`], 'true'],
    ['검사가 경로로 읽는 문서', [`docs/READ_BY_CHECK.md`], 'true'],
    ['검사가 이름으로 읽는 문서', [`some/dir/BASE_ONLY.md`], 'true'],
    ['안 읽는 루트 문서', [`README.md`], 'false'],
    ['빈 목록', [], 'false'],
  ];
  const out = rows.map(([name, files, want]) => ({ name, want, got: run(files) }));
  rm(d);
  return out;
}

/* ── 2절 임시 저장소 + 가짜 gh ──
   가짜 gh: runs?head_sha=X → $FAKE/run-X 내용(실행 번호) · $FAKE/fail-X 있으면 실패 · runs/R/jobs → $FAKE/job-R 내용(결론) */
const FAKE_GH = `#!/usr/bin/env bash
u="$2"
case "$u" in
  *head_sha=*) s=\${u#*head_sha=}; s=\${s%%&*}
    [ -e "$FAKE/fail-$s" ] && exit 1
    [ -e "$FAKE/run-$s" ] && cat "$FAKE/run-$s"; exit 0 ;;
  */jobs) r=\${u%/jobs}; r=\${r##*/}
    [ -e "$FAKE/job-$r" ] && cat "$FAKE/job-$r"; exit 0 ;;
esac
exit 1
`;
function repo(appSrc, skipSrc) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-ckskip-'));
  const fake = path.join(d, '.fake'); fs.mkdirSync(fake);
  const bin = path.join(d, '.bin'); fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'gh'), FAKE_GH, { mode: 0o755 });
  fs.writeFileSync(path.join(d, '.gitignore'), '.fake/\n.bin/\n');
  layout(d, appSrc, skipSrc);
  const g = (c) => execSync(c, { cwd: d, encoding: 'utf8' }).trim();
  g('git init -q'); g('git config user.name t'); g('git config user.email t@t'); g('git config commit.gpgsign false');
  const commit = (file, body) => {
    fs.mkdirSync(path.dirname(path.join(d, file)), { recursive: true });
    fs.appendFileSync(path.join(d, file), body + '\n');
    g('git add -A'); g('git commit -q -m c'); return g('git rev-parse HEAD');
  };
  let n = 0;
  const pass = (sha) => { n++; fs.writeFileSync(path.join(fake, 'run-' + sha), String(1000 + n)); fs.writeFileSync(path.join(fake, 'job-' + (1000 + n)), 'success'); return 1000 + n; };
  const skipped = (sha) => { n++; fs.writeFileSync(path.join(fake, 'run-' + sha), String(1000 + n)); fs.writeFileSync(path.join(fake, 'job-' + (1000 + n)), 'skipped'); };
  const broken = (sha) => fs.writeFileSync(path.join(fake, 'fail-' + sha), '');
  const run = () => {
    const r = spawnSync('bash', ['scripts/ci-check-skip.sh', 'o/r'], { cwd: d, encoding: 'utf8',
      env: Object.assign({}, process.env, { FAKE: fake, PATH: bin + path.delimiter + process.env.PATH }) });
    return { code: r.status, out: (r.stdout || '').trim() };
  };
  return { d, commit, pass, skipped, broken, run };
}

function skipTable(appSrc, skipSrc) {
  const rows = [];
  const add = (name, wantSkip, r, extra) => rows.push({ name, want: wantSkip, got: r.code === 0, out: r.out, extra: extra ? extra(r.out) : true });
  // 가: 코드 커밋 A 통과 → 문서(Skipped) → 문서(기록 없음 · 머리)
  { const R = repo(appSrc, skipSrc);
    const A = R.commit('apps/desktop/app/a.js', 'x'); const rid = R.pass(A);
    R.skipped(R.commit(`docs/release-notes/0.14.7.md`, 'a')); R.commit(`docs/release-notes/0.14.7.md`, 'b');
    add('통과 조상 뒤 문서만 → 건너뜀', true, R.run(),
      (o) => o.includes(A.slice(0, 7) + ' 검사 통과 · 그 뒤는 문서만 → 건너뜀') && o.includes('/actions/runs/' + rid));
    rm(R.d); }
  // 나: 머리 자신이 통과
  { const R = repo(appSrc, skipSrc);
    R.commit(`docs/x.md`, 'a'); const H = R.commit('apps/desktop/app/a.js', 'x'); R.pass(H);
    add('머리 통과 → 건너뜀', true, R.run(), (o) => o.includes('이 커밋(' + H.slice(0, 7) + ')')); rm(R.d); }
  // 다: 통과 조상 뒤 문서 + 코드 섞임
  { const R = repo(appSrc, skipSrc);
    R.pass(R.commit('apps/desktop/app/a.js', 'x'));
    R.commit(`docs/release-notes/0.14.7.md`, 'a'); R.commit('apps/desktop/app/b.js', 'y');
    add('통과 조상 뒤 코드 섞임 → 돌림', false, R.run()); rm(R.d); }
  // 라: 통과 조상 뒤 .github 바뀜
  { const R = repo(appSrc, skipSrc);
    R.pass(R.commit('apps/desktop/app/a.js', 'x')); R.commit('.github/workflows/w.yml', 'a');
    add('통과 조상 뒤 .github → 돌림', false, R.run()); rm(R.d); }
  // 라-2: 통과 조상 뒤 앱 코드를 건너뛰는 폴더로 옮김(이름 바꾸기 — 옛 경로도 봐야 한다)
  { const R = repo(appSrc, skipSrc);
    R.pass(R.commit('apps/desktop/app/a.js', 'x'.repeat(200)));
    fs.mkdirSync(path.join(R.d, 'apps', 'web'), { recursive: true });
    execSync('git mv apps/desktop/app/a.js apps/web/a.js && git commit -q -m mv', { cwd: R.d });
    add('통과 조상 뒤 앱 코드를 apps/web/ 로 옮김 → 돌림', false, R.run()); rm(R.d); }
  // 마: 머리 조회 실패(조상은 통과)
  { const R = repo(appSrc, skipSrc);
    R.pass(R.commit('apps/desktop/app/a.js', 'x')); R.broken(R.commit(`docs/x.md`, 'a'));
    add('조회 실패 → 돌림', false, R.run()); rm(R.d); }
  // 바: 통과 기록 없음(Skipped · 기록 없음뿐)
  { const R = repo(appSrc, skipSrc);
    R.skipped(R.commit('apps/desktop/app/a.js', 'x')); R.commit(`docs/x.md`, 'a');
    add('통과 기록 없음 → 돌림', false, R.run()); rm(R.d); }
  // 사: 통과 조상이 20 커밋 밖
  { const R = repo(appSrc, skipSrc);
    R.pass(R.commit('apps/desktop/app/a.js', 'x'));
    for (let i = 0; i < 20; i++) R.commit(`docs/x.md`, String(i));
    add('20 커밋 밖 → 돌림', false, R.run()); rm(R.d); }
  return rows;
}

const okApp = (rows) => rows.every((r) => r.got === r.want);
const okSkip = (rows) => rows.every((r) => r.got === r.want && r.extra);

say('── 1절: ci-app-changed.sh 판정');
const t1 = appTable(APP_SRC);
for (const r of t1) chk(r.got === r.want, `${r.name} → ${r.got}` + (r.got === r.want ? '' : ` (기대 ${r.want})`));

say('── 2절: ci-check-skip.sh');
const t2 = skipTable(APP_SRC, SKIP_SRC);
for (const r of t2) chk(r.got === r.want && r.extra, `${r.name} → ${r.got ? '건너뜀' : '돌림'}` + (r.got === r.want && r.extra ? '' : ` · 출력: ${r.out}`));

say('── 3절: mutation test — 깨진 판을 위 표가 잡는가');
const mut = (src, from, to) => { if (!src.includes(from)) return null; return src.split(from).join(to); };
const M = [
  ['바뀐 파일을 안 봄(통과 조상만 있으면 건너뜀)', 'skip', mut(SKIP_SRC, 'if [ "$APP" = false ]', 'if true')],
  ['조회 실패를 «기록 없음» 으로', 'skip', mut(SKIP_SRC, '[ "$rc" = 2 ] && {', '[ "$rc" = 9 ] && {')],
  ['--no-renames 빼기', 'skip', mut(SKIP_SRC, 'git diff --no-renames --name-only', 'git diff --name-only')],
  ['Skipped job 을 통과로', 'skip', mut(SKIP_SRC, '[ "$job" = success ] || return 1', 'true')],
  ['검사가 읽는 문서를 빼먹음', 'app', mut(APP_SRC, 'if ! grep -qsF', 'if ! false')],
  ['.github 를 안 봄', 'app', mut(APP_SRC, '.github/*)', '.nothing/*)')],
];
for (const [name, kind, src] of M) {
  if (!src) { chk(false, `${name} — 바꿀 줄을 못 찾음(원본이 바뀌었으면 이 표도 고칠 것)`); continue; }
  const caught = kind === 'skip' ? !okSkip(skipTable(APP_SRC, src)) : !okApp(appTable(src));
  chk(caught, `${name} → ${caught ? '잡힘' : '못 잡음'}`);
}

say(`\n  ${pass} 통과 · ${fail} 실패`);
process.exit(fail ? 1 : 0);
