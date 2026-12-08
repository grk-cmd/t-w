/* sim-storage-legacy-private.js — 옛 계정 원본 파일(legacy/legacy-users-v1.json.gz)은 Storage 규칙 어디에도 걸리지 않는다
   실행:  node checks/run.js sim-storage-legacy-private
   [왜] 친구코드로만 쓰던 옛 계정의 백업 조각을 서버(api)가 가입 때 읽는다. 앱 · 봇 · 누구도 규칙으로 읽으면 안 되고
     관리자 키(규칙을 건너뜀)로만 읽혀야 한다. Storage 규칙은 맞는 match 가 없으면 거부하므로 «legacy/ 를 덮는 match 가 없다» 가 곧 비공개다.
   [무엇을 본다] 1절: storage.rules · storage-lock.rules 의 match 경로(중첩 포함)를 정규식으로 바꿔 그 객체 경로에 맞는 것이 없다.
     2절: mutation test — 버킷 전체 와일드카드 · legacy 블록을 더한 규칙은 빨강이 된다. */
'use strict';
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
const chk = (ok, msg) => { ok ? pass++ : fail++; console.log('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, path.join(__dirname, f), path.join(__dirname, '..', 'firebase', f)]) { try { return fs.readFileSync(c, 'utf8'); } catch (_) {} } return null; };

const OBJECT = 'legacy/legacy-users-v1.json.gz';
const FILES = ['storage.rules', 'storage-lock.rules'];

/* match 블록을 중괄호 깊이로 따라가 전체 경로를 만든다. 버킷 블록(/b/{bucket}/o) 아래 경로만 객체 경로다 */
function matchPaths(src) {
  const text = src.replace(/\/\/[^\n]*/g, '');
  const stack = [];
  const out = [];
  const re = /match\s+(\/[^\s{]*(?:\{[^}]*\}[^\s{]*)*)\s*\{|\{|\}/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[1] !== undefined) {
      const full = (stack.length ? stack[stack.length - 1] || '' : '') + m[1];
      stack.push(full);
      out.push(full);
    } else if (m[0] === '{') stack.push(stack.length ? stack[stack.length - 1] : '');
    else stack.pop();
  }
  const root = '/b/{bucket}/o';
  return out.filter((p) => p.startsWith(root + '/')).map((p) => p.slice(root.length + 1));
}

const toRegex = (p) => new RegExp('^' + p.split('/').map((seg) => {
  if (/^\{[A-Za-z_]+=\*\*\}$/.test(seg)) return '(?:.*)';
  return seg.replace(/\{[A-Za-z_]+\}/g, '[^/]+').replace(/[.]/g, '\\.');
}).join('/').replace(/\/\(\?:\.\*\)/g, '(?:/.*)?') + '$');

const covering = (src) => matchPaths(src).filter((p) => toRegex(p).test(OBJECT));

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
const inject = (block) => base.replace(/match\s+\/b\/\{bucket\}\/o\s*\{/, (s) => s + '\n    ' + block + '\n');
chk(covering(inject('match /{allPaths=**} { allow read: if true; }')).length > 0, '버킷 전체 와일드카드를 더하면 빨강');
chk(covering(inject('match /legacy/{file} { allow get: if true; }')).length > 0, 'legacy/{file} 블록을 더하면 빨강');
chk(covering(inject('match /legacy/{allPaths=**} { allow get: if request.auth != null; }')).length > 0, 'legacy/{allPaths=**} 블록을 더하면 빨강');
chk(covering(inject('match /catalog2/{allPaths=**} { allow get: if true; }')).length === 0, '다른 경로 블록은 걸리지 않는다');

console.log(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
