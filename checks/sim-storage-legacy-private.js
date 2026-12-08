/* sim-storage-legacy-private.js — 옛 계정 원본 파일(legacy/legacy-users-v1.json.gz)은 Storage 규칙 어디에도 걸리지 않는다
   실행:  node checks/run.js sim-storage-legacy-private
   [왜] 친구코드로만 쓰던 옛 계정의 백업 조각을 서버(api)가 가입 때 읽는다. 앱 · 봇 · 누구도 규칙으로 읽으면 안 되고
     관리자 키(규칙을 건너뜀)로만 읽혀야 한다. Storage 규칙은 맞는 match 가 없으면 거부하므로 «legacy/ 를 덮는 match 가 없다» 가 곧 비공개다.
   [무엇을 본다] 1절: storage.rules · storage-lock.rules 의 match 경로를 서비스 맨 위부터 이어(중첩 · 버킷 블록 이름 무관) 정규식으로 바꿔
     b/<아무 버킷>/o/legacy/legacy-users-v1.json.gz 에 맞는 것이 없다. 버킷 블록 모양(/b/<한 구간>/o) 밖의 match 와 못 읽는 중괄호는 빨강으로 본다.
     2절: mutation test — 와일드카드(숫자 섞인 이름 포함) · legacy 블록 · 다른 이름의 버킷 블록 · 서비스 맨 위 와일드카드를 더한 규칙은 두 파일 모두 빨강. */
'use strict';
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
const chk = (ok, msg) => { ok ? pass++ : fail++; console.log('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, path.join(__dirname, f), path.join(__dirname, '..', 'firebase', f)]) { try { return fs.readFileSync(c, 'utf8'); } catch (_) {} } return null; };

const OBJECT = 'legacy/legacy-users-v1.json.gz';
const FILES = ['storage.rules', 'storage-lock.rules'];

/* match 블록을 중괄호 깊이로 따라가 서비스 맨 위부터의 전체 경로를 만든다(버킷 블록 이름 · 깊이와 상관없이) */
function matchPaths(src) {
  const text = src.replace(/\/\/[^\n]*/g, '');
  const stack = [];
  const out = [];
  const re = /match\s+(\/[^\s{]*(?:\{[^}]*\}[^\s{]*)*)\s*\{|\{|\}/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[1] !== undefined) {
      const full = (stack.length ? stack[stack.length - 1] : '') + m[1];
      stack.push(full);
      out.push(full);
    } else if (m[0] === '{') stack.push(stack.length ? stack[stack.length - 1] : '');
    else stack.pop();
  }
  return out;
}

const NAME = '[A-Za-z_][A-Za-z0-9_]*';
const WILD_ALL = new RegExp('^\\{' + NAME + '=\\*\\*\\}$');
const WILD_ONE = new RegExp('\\{' + NAME + '\\}', 'g');
const esc = (t) => t.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
/* 경로 하나 → 정규식. {x=**} 는 0개 이상 구간, {x} 는 한 구간. 모르는 모양의 중괄호가 남으면 null(보수적으로 빨강) */
function toRegex(p) {
  const segs = p.split('/').filter(Boolean);
  let body = '';
  for (const seg of segs) {
    if (WILD_ALL.test(seg)) { body += '(?:/.*)?'; continue; }
    const part = esc(seg.replace(WILD_ONE, '\u0000')).replace(/\u0000/g, '[^/]+');
    if (/[{}]/.test(part)) return null;
    body += '/' + part;
  }
  return new RegExp('^' + body + '$');
}

/* 버킷 블록 모양(/b/<한 구간>/o) — 밖에 있는 match 는 객체 경로를 알 수 없으니 빨강으로 본다 */
const ROOT = new RegExp('^/b/(?:\\{' + NAME + '\\}|[^/{}]+)/o(?:/|$)');
const TARGET = '/b/any-bucket/o/' + OBJECT;
const covering = (src) => matchPaths(src).filter((p) => {
  if (p === '/b/{bucket}/o' || /^\/b\/(?:\{[^}]*\}|[^/{}]+)\/o$/.test(p)) return false;
  if (!ROOT.test(p)) return true;
  const rx = toRegex(p);
  return rx === null || rx.test(TARGET);
});

console.log('── 1. 규칙이 ' + OBJECT + ' 을 덮지 않는다');
for (const f of FILES) {
  const src = read(f);
  if (!src) { console.log('  ? 원본 못 찾음 — ' + f); process.exit(2); }
  const paths = matchPaths(src);
  chk(paths.length > 0, f + ' — match 경로를 읽었다(' + paths.length + '개)');
  const hit = covering(src);
  chk(hit.length === 0, f + ' — 덮는 match 없음' + (hit.length ? ' (' + hit.join(' · ') + ')' : ''));
}

console.log('── 2. mutation test');
const base = read('storage.rules');
const lock = read('storage-lock.rules');
const inject = (src, block) => src.replace(/match\s+\/b\/\{bucket\}\/o\s*\{/, (x) => x + '\n    ' + block + '\n');
const red = (src, msg) => {
  let hit;
  try { hit = covering(src).length > 0; } catch (e) { chk(false, msg + ' (예외 ' + e.message + ')'); return; }
  chk(hit, msg);
};
red(inject(base, 'match /{allPaths=**} { allow read: if true; }'), '버킷 전체 와일드카드를 더하면 빨강');
red(inject(base, 'match /legacy/{file} { allow get: if true; }'), 'legacy/{file} 블록을 더하면 빨강');
red(inject(base, 'match /legacy/{file2} { allow get: if true; }'), '숫자 섞인 이름 legacy/{file2} 도 빨강');
red(inject(base, 'match /legacy/{allPaths=**} { allow get: if request.auth != null; }'), 'legacy/{allPaths=**} 블록을 더하면 빨강');
red(inject(base, 'match /{p1=**} { allow get: if true; }'), '숫자 섞인 이름 {p1=**} 도 예외 없이 빨강');
red(base.replace(/service firebase\.storage\s*\{/, (x) => x + '\n  match /b/{b}/o {\n    match /legacy/{f} { allow get: if true; }\n  }\n'), '다른 이름의 버킷 블록 /b/{b}/o 안 legacy 도 빨강');
red(base.replace(/service firebase\.storage\s*\{/, (x) => x + '\n  match /{path=**} { allow read: if true; }\n'), '서비스 맨 위 /{path=**} 도 빨강');
red(base.replace(/service firebase\.storage\s*\{/, (x) => x + '\n  match /other/{x} { allow read: if true; }\n'), '버킷 블록 밖 match 는 보수적으로 빨강');
red(inject(lock, 'match /legacy/{file2} { allow read: if true; }'), 'storage-lock.rules 에 legacy/{file2} 를 더해도 빨강');
red(inject(lock, 'match /{path0=**} { allow read: if true; }'), 'storage-lock.rules 에 {path0=**} 를 더해도 빨강');
chk(covering(inject(base, 'match /catalog2/{allPaths=**} { allow get: if true; }')).length === 0, '다른 경로 블록은 걸리지 않는다');

console.log(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
