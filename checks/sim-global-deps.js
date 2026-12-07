/* ═══ 🧩 sim-global-deps.js — app.js 전역을 deps 로 받는 화면 모듈 둘(앱 FSD · M23 — 동물 · 소음) ═══════════════
   [왜] animal.js · noise.js 는 app.js 다음 <script> 로 실려 app.js 맨 위 이름(toast · isAdmin · seats …)을 그냥 불렀다.
        (마이홈 바탕화면은 myhome-desktop-boot.js, 버그 제보 게시판은 app.js 의 bugBoardUi 가 만든다 — 이 검사 밖)
        app.js 에서 그 이름을 옮기면 «조용히 안 됨» 이 된다(R7). 지금은 createXxx(deps) 로 받는다.
        sim-global-names 는 «이름이 어딘가 있나» 만 봐서 deps 를 빼먹고도 app.js 전역이 있으면 통과한다 — 이 검사가 그 구멍을 막는다.
   ・1절: 모듈 안에서 app.js 맨 위 이름을 deps 없이 부르는 곳 0(파서로 범위를 따라간다) · mutation test
   html 차례 · app.js 가 만드는 줄은 smoke.js 가 html 대로 싣고 app.js 를 돌려 본다.
   [실행] 러너 스테이징 또는 저장소 루트에서(typescript 필요 — sim-global-names 와 같다). */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for(const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, f.split('/').pop()]) if(fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
let ts;
for (const d of [__dirname, path.join(__dirname, '..'), process.env.INIT_CWD, process.env.PWD, process.cwd()].filter(Boolean)) {
  try { ts = require(require.resolve('typescript', { paths: [d] })); break; } catch (_) {}
}
if(!ts){ if(process.env.CI){ say('  ✗ typescript 를 못 찾음'); process.exit(1); } say('  ? typescript 없음 — 건너뜀'); process.exit(2); }

const APP = read('app.js');
const MODS = [
  { file: 'status/noise.js', glob: 'TwNoise', create: 'createNoise' },
  { file: 'character/animal.js', glob: 'TwAnimal', create: 'createAnimal' },
];
const SRC = {}; MODS.forEach(m => { SRC[m.file] = read(m.file); });
if(!APP || MODS.some(m => !SRC[m.file])){ say('  ? 원본 못 찾음'); process.exit(2); }

/* app.js 맨 위에 선언된 이름 */
function topNames(src){
  const sf = ts.createSourceFile('app.js', src, ts.ScriptTarget.Latest, true), top = new Set();
  const bind = (x) => { if(ts.isIdentifier(x)) top.add(x.text); else if(x.elements) x.elements.forEach(e => e.name && bind(e.name)); };
  sf.statements.forEach(s => {
    if((ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s)) && s.name) top.add(s.name.text);
    if(ts.isVariableStatement(s)) s.declarationList.declarations.forEach(d => bind(d.name));
  });
  return top;
}
/* 이름마다 «어느 범위의 것인가» 를 타입 검사기로 따라가, 파일 안 어디에도 선언이 없어 바깥(app.js 맨 위)으로 가는 이름만 모은다 —
   다른 함수의 지역 선언 때문에 가려지지 않는다. 가상 파일 하나만 읽고(noLib · noResolve) 선언이 안 잡히면 바깥으로 본다. */
function freeTop(src, top){
  const FN = 'm.js', sf = ts.createSourceFile(FN, src, ts.ScriptTarget.Latest, true);
  const opts = { allowJs: true, noLib: true, noResolve: true, target: ts.ScriptTarget.Latest };
  const host = { getSourceFile: (f) => (f === FN ? sf : undefined), getDefaultLibFileName: () => 'lib.d.ts', writeFile(){}, getCurrentDirectory: () => '/', getDirectories: () => [], fileExists: (f) => f === FN, readFile: () => '', getCanonicalFileName: (f) => f, useCaseSensitiveFileNames: () => true, getNewLine: () => '\n' };
  const checker = ts.createProgram([FN], opts, host).getTypeChecker(), used = {};
  (function walk(n){
    if(ts.isIdentifier(n) && top.has(n.text)){
      const p = n.parent;
      const prop = (ts.isPropertyAccessExpression(p) && p.name === n) || (ts.isPropertyAssignment(p) && p.name === n) || (ts.isMethodDeclaration(p) && p.name === n) || ts.isPropertySignature(p) || (ts.isBindingElement(p) && p.propertyName === n);
      if(!prop){
        const sym = ts.isShorthandPropertyAssignment(p) ? checker.getShorthandAssignmentValueSymbol(p) : checker.getSymbolAtLocation(n);
        if(!sym) used[n.text] = (used[n.text] || 0) + 1;
      }
    }
    ts.forEachChild(n, walk);
  })(sf);
  return Object.keys(used);
}
const TOP = topNames(APP);

console.log('§1 app.js 맨 위 이름을 deps 없이 부르는 곳');
for(const m of MODS){
  const bare = freeTop(SRC[m.file], TOP);
  chk(!bare.length, m.file + ' — deps 없이 부르는 app.js 이름 0' + (bare.length ? ' (' + bare.join(' · ') + ')' : ''));
}
{
  const m = MODS[1], broke = SRC[m.file].replace('const toast = deps.toast;', '');   // animal.js
  chk(broke !== SRC[m.file] && freeTop(broke, TOP).includes('toast'), 'mutation test: deps 로 받는 줄을 빼면 빨강');
}

{
  /* mutation test 둘째: 한 함수의 지역 선언이 다른 함수의 «deps 없이 부름» 을 가리지 못한다 */
  const demo = 'function a(){ let toast = 0; return toast; }\nfunction b(){ return toast("x"); }\nfunction c({ toast }){ return toast; }\nfunction d(){ return { toast }; }';
  const got = freeTop(demo, new Set(['toast']));
  chk(got.includes('toast'), 'mutation test: 다른 함수에 같은 이름 지역이 있어도 deps 없이 부른 곳은 잡는다');
  chk(freeTop('function a(){ let toast = 0; return toast; }', new Set(['toast'])).length === 0, '  지역 선언만 있으면 0');
}

say('');
say((fail ? '✗' : '✓') + ' 통과 ' + pass + ' · 실패 ' + fail);
process.exit(fail ? 1 : 0);
