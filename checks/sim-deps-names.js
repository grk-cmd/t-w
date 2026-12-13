/* sim-deps-names.js — 🔌 app.js · 모듈이 모듈에 넘기는 deps 이름과 모듈이 받는 이름이 맞는가
   실행:  node sim-deps-names.js   (러너 스테이징 또는 저장소 루트에서)
   ★ 왜 이 검사가 있는가 — 모듈은 `const x = deps.y;` 로 받고 app.js 는 `TwX.createX({ y: … })` 로 넘긴다.
     app.js 에서 한 줄이 빠지거나 이름이 어긋나면 모듈 안 `x` 가 undefined 가 되어 부르는 순간 TypeError 가 난다.
     모듈 sim 은 가짜 deps 로 만들고 smoke 는 그 길을 다 타지 않아서 아무도 못 잡았다.
   ・짝 찾기(typescript 파서): html 이 싣는 모든 파일(app.js · 모듈)의 `X.createY({ … })` 부름 ↔ `function createY(deps)` 를 가진 파일.
     부르는 쪽 모양(TwX · window.TwX · deps.treeMod)은 묻지 않고 공장 이름으로 짝짓는다 — 모듈 안에서 짝이 없는 이름(D.createWindow 등)은 우리 공장이 아니라 넘어간다.
     ⚠️ 전제: 공장 이름(createX)은 html 이 싣는 파일 전체에서 하나 — 남의 함수가 같은 이름이면 거짓 빨강이 난다(그땐 이름을 바꾼다).
     모듈이 받는 이름 = 공장 본문의 `deps.이름` · `const { a, b: c } = deps`. 넘기는 이름 = 객체 리터럴의 속성 이름.
   ・deps 를 통째로 넘기거나(`f(deps)`) 이름을 글자로 고르는(`deps[k]`) 모듈 · 펼침(`...x`)으로 넘기는 부름은 짝을 셀 수 없어 건너뛴다(이름을 찍는다).
   ・1절: 짝을 다 찾았다 · 2절: 모듈이 받는데 부르는 쪽이 안 넘기는 이름 0 · 넘기는데 모듈이 안 받는 이름 0 · 3절: mutation test */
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
const BASE = ['.', 'app', path.join('apps', 'desktop', 'app')].map(d => path.resolve(d)).find(d => fs.existsSync(path.join(d, 'desk-companion-prototype.html')) && fs.existsSync(path.join(d, 'parts', 'app.js')));
if (!BASE) { say('  ? 원본 못 찾음 — desk-companion-prototype.html 과 parts/app.js'); process.exit(2); }
const HTML = fs.readFileSync(path.join(BASE, 'desk-companion-prototype.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
/* html 이 싣는 스크립트 전부(parts/ 밖 vendor 사본 — char-core 등 — 도 공장을 내놓는다). 이름은 parts/ 안이면 parts/ 를 뗀 옛 모양 */
const ORDER = [...HTML.matchAll(/<script\b[^>]*\bsrc="([^"]+\.js)"/g)].map(m => m[1]).filter(r => !/^[a-z]+:/i.test(r) && fs.existsSync(path.join(BASE, r))).map(r => r.startsWith('parts/') ? r.slice('parts/'.length) : '../' + r);

const parse = (rel, text) => ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const propName = (n) => n && (ts.isIdentifier(n) || ts.isStringLiteral(n) || ts.isPrivateIdentifier(n)) ? n.text : null;

/* `deps.x || 기본값` · `deps.x ?? 기본값` · `typeof deps.x` · `deps.x ? … : …` · `if(deps.x)` — 안 넘겨도 되는 이름(설계된 기본값) */
function optionalRead(pa) {
  let n = pa; while (n.parent && ts.isParenthesizedExpression(n.parent)) n = n.parent;
  const p = n.parent;
  if (!p) return false;
  if (ts.isTypeOfExpression(p)) return true;
  if (ts.isBinaryExpression(p) && p.left === n && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(p.operatorToken.kind)) return true;
  if (ts.isConditionalExpression(p) && p.condition === n) return true;
  if (ts.isIfStatement(p) && p.expression === n) return true;
  return false;
}

/* 모듈 파일 → { createX: { rel, names:Set(꼭 넘겨야 하는 이름), all:Set(받는 이름 전부), opaque, plain } }
   plain — deps 를 안 받는 공장(인자 없음 · 다른 모양) · 짝 대기에서 뺀다
   내놓는 객체에서 createX 가 다른 함수로 감싸여 있으면(`createX: (o) => createX({ 기본, ...o })`) 짝을 셀 수 없다 */
function factoriesOf(rel, text) {
  const sf = parse(rel, text);
  const out = {};
  const wrapped = new Set();
  (function w(n) {
    if (ts.isPropertyAssignment(n) && /^create[A-Z]/.test(propName(n.name) || '') && !(ts.isIdentifier(n.initializer) && n.initializer.text === propName(n.name))) wrapped.add(propName(n.name));
    ts.forEachChild(n, w);
  })(sf);
  (function walk(n) {
    if (ts.isFunctionDeclaration(n) && n.name && /^create[A-Z]/.test(n.name.text) && !(n.parameters.length === 1 && ts.isIdentifier(n.parameters[0].name) && n.parameters[0].name.text === 'deps')) {
      if (!out[n.name.text]) out[n.name.text] = { rel, plain: true };
    }
    if (ts.isFunctionDeclaration(n) && n.name && /^create[A-Z]/.test(n.name.text) && n.parameters.length === 1 && ts.isIdentifier(n.parameters[0].name) && n.parameters[0].name.text === 'deps' && n.body) {
      const names = new Set(), all = new Set(), opt = new Set(); let opaque = wrapped.has(n.name.text) ? '내놓을 때 다른 함수로 감쌈' : null;
      (function g(x) {
        if (ts.isIdentifier(x) && x.text === 'deps' && x !== n.parameters[0].name) {
          const p = x.parent;
          if (ts.isPropertyAccessExpression(p) && p.expression === x) { all.add(p.name.text); (optionalRead(p) ? opt : names).add(p.name.text); }
          else if (ts.isVariableDeclaration(p) && p.initializer === x && ts.isObjectBindingPattern(p.name)) {
            for (const e of p.name.elements) { if (e.dotDotDotToken) { opaque = opaque || '…rest = deps'; continue; } const k = e.propertyName ? propName(e.propertyName) : propName(e.name); if (k) { all.add(k); if (!e.initializer) names.add(k); } else opaque = opaque || '{ [k] } = deps'; }
          } else if (ts.isElementAccessExpression(p) && p.expression === x) opaque = opaque || 'deps[…]';
          else opaque = opaque || ('deps 를 통째로 씀 (' + rel + ':' + (sf.getLineAndCharacterOfPosition(x.getStart(sf)).line + 1) + ')');
        }
        ts.forEachChild(x, g);
      })(n.body);
      for (const k of opt) names.delete(k);   // 한 곳에서라도 기본값을 두고 읽으면 안 넘겨도 되는 이름(typeof deps.x === 'number' ? deps.x : 기본)
      out[n.name.text] = { rel, names, all, opaque };
    }
    ts.forEachChild(n, walk);
  })(sf);
  return out;
}

/* 파일 하나 → [{ rel, fn, glob, line, names:Set, opaque, bare }] — app.js 만이 아니라 모듈이 다른 모듈을 만드는 부름도 같은 규칙으로 본다.
   부르는 쪽 모양은 묻지 않는다(TwX. · window.TwX. · deps.treeMod. · 이름만 `createLoadState({…})` — deps 로 받은 공장이든 같은 파일의 기본 인스턴스든) — 짝은 공장 이름으로 찾는다 */
const holderName = (e) => ts.isIdentifier(e) ? e.text
  : (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === 'window') ? e.name.text
  : ts.isPropertyAccessExpression(e) ? e.getText() : null;
function callsOf(rel, text) {
  const sf = parse(rel, text);
  const out = [];
  (function walk(n) {
    const viaHolder = ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && /^create[A-Z]/.test(n.expression.name.text) && holderName(n.expression.expression);
    const bare = ts.isCallExpression(n) && ts.isIdentifier(n.expression) && /^create[A-Z]/.test(n.expression.text);
    if (viaHolder || bare) {
      const arg = n.arguments[0]; const line = sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
      const names = new Set(); let opaque = null;
      if (n.arguments.length === 0) { /* 빈 deps */ }
      else if (!arg || !ts.isObjectLiteralExpression(arg)) opaque = '객체 리터럴이 아님';
      else for (const p of arg.properties) {
        if (ts.isSpreadAssignment(p)) { opaque = opaque || '…펼침'; continue; }
        const k = propName(p.name); if (k) names.add(k); else opaque = opaque || '[계산한 이름]';
      }
      out.push(bare ? { rel, fn: n.expression.text, glob: '(이름만)', line, names, opaque, bare: true }
                    : { rel, fn: n.expression.name.text, glob: holderName(n.expression.expression), line, names, opaque });
    }
    ts.forEachChild(n, walk);
  })(sf);
  return out;
}

function judge(files) {   // files: [[rel, text]]
  const fac = {}; const dup = [];
  for (const [r, t] of files) if (r !== 'app.js') for (const [k, v] of Object.entries(factoriesOf(r, t))) { if (fac[k]) { if (fac[k].plain && v.plain) continue; dup.push(k + ' (' + fac[k].rel + ' · ' + r + ')'); } fac[k] = v; }
  const calls = files.flatMap(([r, t]) => callsOf(r, t));
  const missing = [], unused = [], skipped = [], unmatched = []; let plain = 0; const judged = [], judgedMod = [], plainObj = [];
  for (const c of calls) {
    const f = fac[c.fn];
    const at = c.rel + ':' + c.line + ' ' + c.glob + '.' + c.fn;
    if (c.bare && !f) continue;   // 이름만 부름은 공장 표에 있을 때만 — deps 로 받은 공장 · 같은 파일 안 기본 인스턴스(rt-hub.js 의 createRtHub({…}) 등) 둘 다
    if (!f) { if (c.rel === 'app.js' && /^Tw[A-Z]/.test(c.glob)) unmatched.push(at); continue; }   // Tw 가 아닌 것(three · document 등)은 우리 공장이 아니면 넘어간다 · 모듈 안의 이름은 지역 변수일 수 있어 짝이 없으면 넘어간다
    judged.push(c.glob); if (c.rel !== 'app.js') judgedMod.push(c.rel);
    if (f.plain) { plain++; if (c.names.size) plainObj.push(at + ' — ' + f.rel + ' 의 공장은 deps 를 안 받는데 이름을 넘김'); continue; }
    if (f.opaque || c.opaque) { skipped.push(c.fn + ' — ' + (f.opaque || c.opaque)); continue; }
    for (const k of f.names) if (!c.names.has(k)) missing.push(f.rel + ' 가 받는 deps.' + k + ' — ' + at + ' 가 안 넘김');
    for (const k of c.names) if (!f.all.has(k)) unused.push(at + ' 가 넘기는 ' + k + ' — ' + f.rel + ' 가 안 받음');
  }
  return { calls: calls.filter(c => c.rel === 'app.js').length, modCalls: judgedMod.length, judgedMod, factories: Object.keys(fac).length, plain, plainObj, judged, dup, missing, unused, skipped, unmatched };
}

const FILES = ORDER.map(r => [r, fs.readFileSync(path.join(BASE, 'parts', r), 'utf8')]);
const R = judge(FILES);
const show = (a) => a.length ? ' — ' + a.length + '건:\n      ' + a.slice(0, 80).join('\n      ') : '';

say('── 1. 짝 찾기');
chk(R.calls >= 100 && R.factories >= 100, 'app.js 가 모듈을 만드는 부름 ' + R.calls + '개 · html 이 싣는 공장 ' + R.factories + '개를 읽었다');
chk(R.unmatched.length === 0, 'app.js 가 부르는 공장은 모두 html 이 싣는 파일에 있다' + show(R.unmatched));
chk(R.dup.length === 0, '같은 이름의 공장이 두 파일에 없다' + show(R.dup));
chk(['MhScheduler', 'SeatSlot'].every(g => R.judged.includes(g)), 'Tw 로 시작하지 않는 공장 이름(MhScheduler · SeatSlot)도 짝 대기에 들어갔다');
chk(R.plainObj.length === 0, 'deps 를 안 받는 공장(인자 이름이 deps 가 아님)에 이름을 넘기는 부름 0 — 그런 모양이면 이 검사가 못 본다' + show(R.plainObj));
say('  · 모듈이 다른 모듈을 만드는 부름 ' + R.modCalls + '번도 같은 규칙으로 봤다: ' + [...new Set(R.judgedMod)].join(' · '));
say('  · deps 를 안 받는 공장(인자 없음 · 다른 모양) ' + R.plain + '번 — 짝 대기에서 뺌');
if (R.skipped.length) say('  · 짝을 셀 수 없어 건너뜀: ' + [...new Set(R.skipped)].join(' · '));

say('── 2. 이름이 맞는가');
chk(R.missing.length === 0, '모듈이 기본값 없이 받는데 부르는 쪽(app.js · 모듈)이 안 넘기는 deps 0(빠지면 그 이름을 부르는 순간 TypeError)' + show(R.missing));
chk(R.unused.length === 0, '부르는 쪽이 넘기는데 모듈이 안 받는 deps 0(이름이 어긋났거나 안 쓰는 줄 — 기본값이 있는 이름도 받는 것으로 친다)' + show(R.unused));

say('── 3. mutation test');
{
  const appText = FILES.find(([r]) => r === 'app.js')[1];
  const sf = parse('app.js', appText);
  /* 진짜 app.js 의 첫 «이름 하나 이상을 넘기는» 공장 부름에서 속성 하나를 지워 본다 */
  let target = null;
  (function walk(n) {
    if (target) return;
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && /^create[A-Z]/.test(n.expression.name.text) && n.arguments[0] && ts.isObjectLiteralExpression(n.arguments[0]) && n.arguments[0].properties.length >= 2 && !n.arguments[0].properties.some(ts.isSpreadAssignment)) {
      const p = n.arguments[0].properties[0];
      target = { fn: n.expression.name.text, name: propName(p.name), start: p.getFullStart(), end: n.arguments[0].properties[1].getFullStart() };
    }
    ts.forEachChild(n, walk);
  })(sf);
  const swap = (fn) => FILES.map(([r, t]) => [r, r === 'app.js' ? fn(t) : t]);
  const Rm = target ? judge(swap(t => t.slice(0, target.start) + t.slice(target.end))) : null;
  chk(!!Rm && Rm.missing.some(m => m.includes('deps.' + target.name + ' ') && m.includes(target.fn)), 'app.js 에서 넘기는 줄 하나(' + (target ? target.fn + ' 의 ' + target.name : '?') + ')를 빼면 «안 넘김» 으로 잡는다');
  const Ru = target ? judge(swap(t => t.slice(0, target.start) + ' __probeExtra: 1,' + t.slice(target.start))) : null;
  chk(!!Ru && Ru.unused.some(m => m.includes('__probeExtra') && m.includes(target.fn)), '  모듈이 안 받는 이름을 넘기면 «안 받음» 으로 잡는다');
  const modRel = target ? Object.entries(FILES).map(([, f]) => f).find(([r, t]) => r !== 'app.js' && factoriesOf(r, t)[target.fn]) : null;
  const Rr = modRel ? judge(FILES.map(([r, t]) => [r, r === modRel[0] ? t.replace(/function (create[A-Z]\w*)\(deps\)\s*\{/, (m, name) => name === target.fn ? m + '\nconst __probeNeed = deps.__probeNeed;' : m) : t])) : null;
  chk(!!Rr && Rr.missing.some(m => m.includes('deps.__probeNeed')), '  모듈이 새 이름을 받는데 app.js 가 안 넘기면 잡는다(' + (modRel ? modRel[0] : '?') + ')');
  {
    const re = /^  myHomeFriends: .*\n/m, at = appText.search(/\.createScheduler\(\{/);
    const Rs = at >= 0 && re.test(appText.slice(at)) ? judge(swap(t => t.slice(0, at) + t.slice(at).replace(re, ''))) : null;
    chk(!!Rs && Rs.missing.some(m => m.includes('createScheduler') && m.includes('myHomeFriends')), '  Tw 가 아닌 MhScheduler.createScheduler 에서 myHomeFriends 를 빼도 잡는다');
  }
  {
    const RH = 'realtime/rt-hub.js', at = ((FILES.find(([r]) => r === RH) || [])[1] || '').search(/= createRtHub\(\{/);
    const src = (FILES.find(([r]) => r === RH) || [])[1] || '', re = /^ *url: .*\n/m;
    const Rh = at >= 0 && re.test(src.slice(at)) ? judge(FILES.map(([r, t]) => [r, r === RH ? t.slice(0, at) + t.slice(at).replace(re, '') : t])) : null;
    chk(!!Rh && Rh.missing.some(m => m.includes('deps.url') && m.includes(RH) && m.includes('createRtHub')), '  같은 파일의 기본 인스턴스(rt-hub.js 의 createRtHub({…}))에서 url 을 빼도 잡는다');
  }
  {
    const FP = 'focus/focus-progress.js', re = /^    fetch: .*\n/m;
    const src = (FILES.find(([r]) => r === FP) || [])[1] || '';
    const Rf = re.test(src) ? judge(FILES.map(([r, t]) => [r, r === FP ? t.replace(re, '') : t])) : null;
    chk(!!Rf && Rf.missing.some(m => m.includes('deps.fetch') && m.includes(FP) && m.includes('createLoadState')), '  deps 로 받은 공장을 이름만으로 부를 때(focus-progress.js 의 createLoadState)도 fetch 를 빼면 잡는다');
  }
  {
    const PK = 'purikura/purikura-ui.js', re = /^  save: \(k, v\)=>_lsSet\(k, v\),\n/m;
    const src = (FILES.find(([r]) => r === PK) || [])[1] || '';
    const Rp = re.test(src) ? judge(FILES.map(([r, t]) => [r, r === PK ? t.replace(re, '') : t])) : null;
    chk(!!Rp && Rp.missing.some(m => m.includes('deps.save') && m.includes(PK) && m.includes('createWinBgm')), '  모듈이 만드는 부름(purikura-ui.js 의 TwWinBgm.createWinBgm)에서 save 를 빼도 잡는다');
    chk(R.judgedMod.includes(PK) && R.judgedMod.includes('xmas/xmas-window.js'), '  모듈 안 부름(TwWinBgm · deps.letterMod 처럼 부르는 쪽 모양이 달라도)이 짝 대기에 들었다');
  }
  /* 판 브랜치를 합치다 실제로 빠졌던 두 줄(로그아웃 옷장 · 버그 제보 임시저장) — 다른 sim 은 가짜 deps 라 못 잡았다 */
  for (const [fn, line] of [['createAccount', /^  closetMod: \(\)=>closetMod,.*\n/m], ['createBugBoardUi', /^  getMyUserId: \(\.\.\.a\)=>getMyUserId\(\.\.\.a\),.*\n/m]]) {
    const start = appText.search(new RegExp('\\.' + fn + '\\(\\{'));
    const cut = start < 0 ? null : appText.slice(start).match(line);
    const Rx = cut ? judge(swap(t => t.slice(0, start) + t.slice(start).replace(line, ''))) : null;
    chk(!!Rx && Rx.missing.some(m => m.includes(fn)), '  ' + fn + ' 에서 ' + (fn === 'createAccount' ? 'closetMod' : 'getMyUserId') + ' 를 빼면 잡는다');
  }
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
