/* sim-silent-catch.js — 🤫 다른 모듈에서 받은 함수를 부르고 오류를 그냥 버리는 catch 가 늘지 않는가
   실행:  node sim-silent-catch.js   (러너 스테이징 또는 저장소 루트에서)
   [기준선 다시 쓰기] 저장소 루트에서 `node checks/sim-silent-catch.js --write-baseline` → checks/silent-catch-baseline.json
   ★ 왜 — `try{ closetMod().resetCloset(); }catch(_){}` 가 deps 가 빠진 TypeError 를 몇 주 동안 숨겼다(#1317 · #1319).
     CLAUDE.md «우회하지 않는다 — 원인을 고친다»: 실패는 TwErrorCodes.notify · 진단 기록 · 빨개지는 sim 으로 드러낸다.
     지금 있는 곳은 기준선(파일별 개수)으로 두고 **새로 생기는 곳만** 막는다. 고쳐서 줄었으면 같은 PR 에서 --write-baseline 으로 내린다(합계가 늘면 쓰기를 거절).
   ・센다: 오류를 버리는 catch 중 try 본문이 «deps 에서 받은 이름» 을 부르는 것.
     오류를 버리는 catch = 문장이 없거나(주석만 있어도) 빈 문장(;) · 값 없는 return · 상수 return(null · false · true · 숫자(-1 포함) · 글 · undefined · void 0 · {} · [])만 있는 것
     — `catch(_){ return false; }` 는 CLAUDE.md «모르는 값을 그럴듯한 값으로 바꾸지 않는다» 가 짚은 모양이다.
     deps 에서 받은 이름 = 그 파일의 `const x = deps.y`(`|| 기본` 포함) · `const { a } = deps` · `deps.y(…)` 를 바로 부르기.
     localStorage · JSON · DOM 만 감싼 catch 는 세지 않는다(저장소가 막힌 PC · 깨진 글을 위한 것 — 다른 모듈의 고장을 숨기지 않는다).
     deps 로 받은 저장소(`deps.storage` · `deps.localStorage` · `deps.sessionStorage`)도 같은 까닭으로 세지 않는다.
   ・1절: 파일 · 기준선 · 2절: 파일마다 기준선 이하 · 줄었으면 내린다 · 3절: 가짜 입력으로 mutation test */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };

/* 러너는 저장소 밖 임시 폴더에서 돌린다 — 저장소의 node_modules 를 찾아간다(sim-dep-cycles 와 같다) */
let ts;
for (const d of [__dirname, path.join(__dirname, '..'), process.env.INIT_CWD, process.env.PWD, process.cwd()].filter(Boolean)) {
  try { ts = require(require.resolve('typescript', { paths: [d] })); break; } catch (_) {}
}
if (!ts) {
  if (process.env.CI) { say('  ✗ typescript 를 못 찾음 — checks.yml 의 설치 줄을 확인'); process.exit(1); }
  say('  ? 원본 못 찾음 — typescript(npm install 로 깔린다)'); process.exit(2);
}
const BASE = ['.', 'app', path.join('apps', 'desktop', 'app')].map(d => path.resolve(d)).find(d => fs.existsSync(path.join(d, 'desk-companion-prototype.html')) && fs.existsSync(path.join(d, 'parts')));
if (!BASE) { say('  ? 원본 못 찾음 — desk-companion-prototype.html 과 parts/ 폴더'); process.exit(2); }
const BASE_FILE = path.join(__dirname, 'silent-catch-baseline.json');
const STORAGE_KEYS = new Set(['storage', 'localStorage', 'sessionStorage']);   // deps 로 받은 Web Storage — 막힌 PC 를 위한 catch 라 세지 않는다

/* catch 가 오류를 버리기만 하나 — 문장 없음 · ; · return · return 상수 */
function swallows(block) {
  return block.statements.every(st => ts.isEmptyStatement(st) || (ts.isReturnStatement(st) && (!st.expression
    || [ts.SyntaxKind.NullKeyword, ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NumericLiteral, ts.SyntaxKind.StringLiteral, ts.SyntaxKind.NoSubstitutionTemplateLiteral].includes(st.expression.kind)
    || (ts.isIdentifier(st.expression) && st.expression.text === 'undefined')
    || (ts.isVoidExpression(st.expression) && ts.isNumericLiteral(st.expression.expression))
    || (ts.isPrefixUnaryExpression(st.expression) && ts.isNumericLiteral(st.expression.operand))
    || ((ts.isObjectLiteralExpression(st.expression) || ts.isArrayLiteralExpression(st.expression)) && (st.expression.properties || st.expression.elements).length === 0))));
}
/* 안에서 만든 함수가 바로 불리나 — (()=>x())() · [..].forEach(()=>x()) 같은 것. 그 밖(이벤트 처리기 등)은 나중에 불려 이 catch 가 감싸지 않는다 */
const NOW_CB = new Set(['forEach', 'map', 'filter', 'some', 'every', 'find', 'findIndex', 'reduce', 'flatMap', 'sort']);
function runsNow(fn) {
  let p = fn.parent; while (p && ts.isParenthesizedExpression(p)) { fn = p; p = p.parent; }
  if (!p || !ts.isCallExpression(p)) return false;
  if (p.expression === fn) return true;
  return p.arguments.includes(fn) && ts.isPropertyAccessExpression(p.expression) && NOW_CB.has(p.expression.name.text);
}
/* 파일 하나 → [{ line, calls }] — deps 에서 받은 이름을 부르고 오류를 버리는 catch */
function silentOf(rel, text) {
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const fromDeps = new Set();
  (function w(n) {
    if (ts.isVariableDeclaration(n) && n.initializer) {
      let i = n.initializer;
      while (ts.isBinaryExpression(i)) i = i.left;   // deps.x || 기본 · deps.x ?? 기본
      if (ts.isPropertyAccessExpression(i) && ts.isIdentifier(i.expression) && i.expression.text === 'deps' && ts.isIdentifier(n.name) && !STORAGE_KEYS.has(i.name.text)) fromDeps.add(n.name.text);
      if (ts.isObjectBindingPattern(n.name) && ts.isIdentifier(n.initializer) && n.initializer.text === 'deps') for (const e of n.name.elements) if (ts.isIdentifier(e.name) && !STORAGE_KEYS.has(e.propertyName ? e.propertyName.getText(sf) : e.name.text)) fromDeps.add(e.name.text);
    }
    ts.forEachChild(n, w);
  })(sf);
  const out = [];
  (function walk(n) {
    if (ts.isTryStatement(n) && n.catchClause && swallows(n.catchClause.block)) {
      const calls = new Set();
      (function g(x) {
        if (ts.isCallExpression(x)) {
          let e = x.expression;
          while (ts.isPropertyAccessExpression(e) || ts.isCallExpression(e) || ts.isElementAccessExpression(e)) e = e.expression;
          const viaDepsStorage = ts.isIdentifier(e) && e.text === 'deps' && ts.isPropertyAccessExpression(x.expression) && ts.isPropertyAccessExpression(x.expression.expression) && x.expression.expression.expression === e && STORAGE_KEYS.has(x.expression.expression.name.text);
          if (ts.isIdentifier(e) && (e.text === 'deps' || fromDeps.has(e.text)) && !viaDepsStorage) calls.add(e.text);
        }
        if (!ts.isFunctionLike(x) || runsNow(x)) ts.forEachChild(x, g);   // 안에서 만드는 함수는 바로 불릴 때만 이 catch 가 감싼다
      })(n.tryBlock);
      if (calls.size) out.push({ line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, calls: [...calls] });
    }
    ts.forEachChild(n, walk);
  })(sf);
  return out;
}

function judge(files) {   // files: [[rel, text]]
  const counts = {}, hits = [];
  for (const [r, t] of files) {
    const s = silentOf(r, t);
    if (s.length) { counts[r] = s.length; for (const h of s) hits.push([r, h.line, h.calls.join(' · ')]); }
  }
  return { counts, hits, total: Object.values(counts).reduce((a, b) => a + b, 0) };
}
function compare(now, base) {
  const up = [], down = [];
  for (const f of new Set([...Object.keys(now), ...Object.keys(base)])) {
    const a = now[f] || 0, b = base[f] || 0;
    if (a > b) up.push(f + ' ' + b + '→' + a); else if (a < b) down.push(f + ' ' + b + '→' + a);
  }
  return { up, down };
}

function walk(dir, rel, out) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (d.isDirectory()) { if (d.name !== 'vendor' && d.name !== 'node_modules') walk(path.join(dir, d.name), rel + d.name + '/', out); }
    else if (d.name.endsWith('.js')) out.push([rel + d.name, fs.readFileSync(path.join(dir, d.name), 'utf8')]);
  }
  return out;
}
const FILES = walk(path.join(BASE, 'parts'), '', []).sort((a, b) => a[0] < b[0] ? -1 : 1);
const R = judge(FILES);
let base = null;
try { base = JSON.parse(fs.readFileSync(BASE_FILE, 'utf8')); } catch (_) {}

if (process.argv.includes('--write-baseline')) {
  if (base && R.total > base.total) { say('  ✗ 합계가 기준선보다 많다(' + base.total + '→' + R.total + ') — 새로 오류를 버리는 catch 는 오류를 드러내게(TwErrorCodes.notify · 진단 기록) 바꾼다. 기준선은 안 썼다'); process.exit(1); }
  const counts = {}; for (const f of Object.keys(R.counts).sort()) counts[f] = R.counts[f];
  fs.writeFileSync(BASE_FILE, JSON.stringify({
    note: 'sim-silent-catch.js 기준선 — 파일별 «deps 에서 받은 이름을 부르고 오류를 버리는 catch» 개수. 줄기만 한다: 고쳤으면 같은 PR 에서 --write-baseline 으로 내리고, 새로 넣지 말 것(실패는 TwErrorCodes.notify · 진단 기록으로).',
    total: R.total, counts,
  }, null, 1) + '\n');
  say('  ✓ 기준선을 썼다 — ' + R.total + '곳 · 파일 ' + Object.keys(counts).length + '개 → ' + BASE_FILE);
  process.exit(0);
}

say('── 1. 파일 · 기준선');
chk(FILES.length >= 150 && FILES.some(([f]) => f.startsWith('account/')), 'parts/ 아래 .js ' + FILES.length + '개를 읽었다(vendor/ 빼고)');
chk(!!base && typeof base.total === 'number' && !!base.counts, '기준선 파일을 읽었다 — ' + path.basename(BASE_FILE));

say('── 2. 오류를 버리는 catch 가 늘지 않았다 (지금 ' + R.total + '곳' + (base ? ' · 기준선 ' + base.total : '') + ')');
if (base) {
  const c = compare(R.counts, base.counts);
  const where = (f) => R.hits.filter(h => h[0] === f.split(' ')[0]).map(h => ':' + h[1] + ' ' + h[2]).join(', ');
  chk(!c.up.length, '파일마다 기준선 이하' + (c.up.length ? ' — ' + c.up.map(f => f + ' (' + where(f) + ')').join(' · ') + ' — 실패를 버리지 말고 TwErrorCodes.notify · 진단 기록으로 드러낸다(CLAUDE.md «우회하지 않는다»)' : ''));
  chk(!c.down.length, '기준선보다 준 파일 0' + (c.down.length ? ' — 줄었어요. 같은 PR 에서 기준선을 내려 주세요: node checks/sim-silent-catch.js --write-baseline (' + c.down.join(' · ') + ')' : ''));
}

say('── 3. 가짜 입력으로 mutation test');
{
  const one = (src) => judge([['x/a.js', 'function createA(deps){\n' + src + '\n}']]).total;
  chk(one("const closetMod = deps.closetMod;\ntry{ closetMod().resetCloset(); }catch(_){}") === 1, 'deps 에서 받은 함수를 부르고 버리면 센다(#1319 의 모양)');
  chk(one("const toast = deps.toast || (()=>{});\ntry{ toast('x'); }catch(_){ /* 무시 */ }") === 1, '  `|| 기본` 으로 받은 것 · 주석만 있는 catch 도 센다');
  chk(one("const { save } = deps;\ntry{ save(); }catch{}") === 1, '  구조 분해로 받은 것 · 바인딩 없는 catch 도 센다');
  chk(one("try{ deps.onDone(); }catch(_){}") === 1, '  deps.이름() 을 바로 불러도 센다');
  chk(one("const load = deps.load;\ntry{ return load(); }catch(_){ return null; }\ntry{ load(); }catch(_){ ; }\ntry{ load(); }catch(_){ return false; }") === 3, '  catch 가 return null · ; · return false 만 해도 센다(오류를 버리는 것은 같다)');
  chk(one("const load = deps.load;\ntry{ load(); }catch(_){ return -1; }\ntry{ load(); }catch(_){ return {}; }\ntry{ load(); }catch(_){ return []; }\ntry{ load(); }catch(_){ return void 0; }") === 4, '  catch 가 return -1 · {} · [] · void 0 만 해도 센다');
  chk(one("const load = deps.load;\ntry{ load(); }catch(e){ return void notify('E-X-01', e); }") === 0, '  catch 가 return void 알림(e) 이면 안 센다(오류를 드러낸다)');
  chk(one("const load = deps.load;\ntry{ load(); }catch(_){ return [1]; }") === 0, '  catch 가 내용 있는 배열을 돌려주면 안 센다');
  chk(one("const load = deps.load;\ntry{ load(); }catch(e){ return e.code; }") === 0, '  catch 가 오류를 쓰면 안 센다');
  chk(one("const save = deps.save;\ntry{ (() => save())(); }catch(_){}\ntry{ [1].forEach(() => save()); }catch(_){}") === 2, '  try 안에서 바로 불리는 함수(IIFE · forEach)는 센다');
  chk(one("try{ localStorage.setItem('k', JSON.stringify(v)); }catch(_){}") === 0, 'localStorage · JSON 만 감싼 것은 안 센다');
  chk(one("const storage = deps.storage;\nconst st = deps.storage || null;\ntry{ storage.setItem('k', '1'); }catch(_){}\ntry{ st.removeItem('k'); }catch(_){}\ntry{ deps.storage.getItem('k'); }catch(_){}") === 0, '  deps 로 받은 저장소(deps.storage)만 감싼 것도 안 센다');
  chk(one("const save = deps.save;\ntry{ save(); }catch(e){ notifyError('E-X-01', e); }") === 0, 'catch 에서 알리면 안 센다');
  chk(one("const save = deps.save;\ntry{ el.onclick = () => save(); }catch(_){}") === 0, 'try 안에서 만들기만 한 함수(나중에 불림)는 안 센다');
  chk(one("const save = deps.save;\nfunction f(){ save(); }\ntry{ f(); }catch(_){}") === 0, '  deps 이름이 아닌 지역 함수는 안 센다(한 단계만 본다)');
  const AC = 'account/account.js', acc = (FILES.find(([r]) => r === AC) || [])[1] || '';
  const at = acc.search(/^function _wipeAccountLocal\(\)\{\n/m);
  const Ra = at >= 0 ? judge(FILES.map(([r, t]) => [r, r === AC ? t.slice(0, at) + t.slice(at).replace('{\n', '{\n  try{ gachaMod().resetMemory(); }catch(_){}\n') : t])) : null;
  chk(!!Ra && (Ra.counts[AC] || 0) === (R.counts[AC] || 0) + 1, '진짜 account.js 의 _wipeAccountLocal 에 #1319 전 모양 한 줄을 다시 넣으면 그 파일 수가 는다');
  chk(compare({ 'a.js': 2 }, { 'a.js': 1 }).up.length === 1 && compare({ 'b.js': 1 }, {}).up.length === 1, '기준선보다 늘거나 새 파일에 생기면 빨강');
  chk(compare({ 'a.js': 1 }, { 'a.js': 2 }).down.length === 1, '줄면 기준선을 내리라고 빨강');
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
