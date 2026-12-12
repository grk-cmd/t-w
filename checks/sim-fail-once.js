/* 🔁 sim-fail-once.js — 자산마다 한 번 알리기(shared/fail-once.js) — node checks/run.js fail-once
   ★ 왜 이 검사가 있는가 — 좌석 책상 · 코드 아이템 · 런처 미리보기 · 꾸미기 미리보기 커미션 몸이 «자산마다 한 번 알리고 풀리면 지움» 을
     네 벌 따로 들고 있어서, 같은 깨진 아이템이 좌석과 런처에서 두 번 떴다. 한 모듈 · app.js 의 인스턴스 하나로 모았다.
   ・1절: 실제 호출 — 처음 실패 알림 · 같은 열쇠는 다시 안 알림 · ok 뒤 다시 알림 · 열쇠마다 따로 · 빈 열쇠 · 만들 때 빈 deps
   ・2절: glbKey — 같은 글은 같은 열쇠 · 길이 · 끝 글자가 다르면 다른 열쇠 · 빈 값은 던짐
   ・3절: 배선 — html · smoke PRELOAD 가 app.js 보다 먼저 · app.js 가 E-CHAR-30 인스턴스 하나를 네 모듈에 넘김 · 네 모듈에 Set 사본이 없음
   ・4절: mutation test — 규칙 · 배선을 하나씩 깨면 빨강 */
'use strict';
const fs = require('fs');
const path = require('path');

const read = (f) => { try{ return fs.readFileSync(path.join(__dirname, f), 'utf8'); }catch(_){ return null; } };
const SRC = read('fail-once.js'), APP = read('app.js'), HTML = read('desk-companion-prototype.html'), SMOKE = read('smoke.js');
const USERS = ['desk-visual.js', 'char-apply.js', 'launcher-preview.js', 'wardrobe.js'].map((f) => [f, read(f)]);
if(!SRC || !APP || !HTML || !SMOKE || USERS.some(([, s]) => !s)){ console.log('✗ fail-once.js · app.js · html · smoke.js · 쓰는 모듈 넷을 못 찾음 — node checks/run.js fail-once 로 돌릴 것'); process.exit(2); }

let fail = 0;
const chk = (ok, msg) => { console.log((ok ? '  ✓ ' : '  ✗ ') + msg); if(!ok) fail++; };
const load = (src) => { const m = { exports: {} }, win = {}; new Function('module', 'window', src)(m, win); return { api: m.exports, win }; };
const throws = (fn) => { try{ fn(); return false; }catch(_){ return true; } };

function ruleRows(src){
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  let api;
  try{ api = load(src).api; }catch(e){ t(false, '실을 때 던짐 — ' + e.message); return r; }
  const notes = [];
  const fo = api.createFailOnce({ code: 'E-X-01', notify: (c, e) => notes.push(c + ':' + (e && e.message)) });
  t(fo.fail('a', new Error('1')) === true && notes.join() === 'E-X-01:1', '★ 처음 실패 — 번호를 알리고 true');
  t(fo.fail('a', new Error('2')) === false && notes.length === 1, '★ 같은 열쇠가 또 실패 — 다시 안 알리고 false');
  fo.fail('b', new Error('3'));
  t(notes.length === 2 && notes[1] === 'E-X-01:3', '  다른 열쇠는 따로 알린다');
  fo.ok('b');
  t(fo.fail('a', new Error('4')) === false && notes.length === 2, '  다른 열쇠가 풀려도 a 의 표시는 남는다');
  fo.ok('a');
  t(fo.fail('a', new Error('5')) === true && notes.length === 3, '★ 풀린(ok) 뒤 또 실패하면 다시 알린다');
  fo.ok('never');
  t(notes.length === 3, '  실패한 적 없는 열쇠의 ok 는 아무 일 없음');
  const other = api.createFailOnce({ code: 'E-X-02', notify: (c) => notes.push(c) });
  other.fail('a');
  t(notes[3] === 'E-X-02', '  인스턴스마다 표시가 따로(다른 번호는 다른 인스턴스)');
  t(throws(() => fo.fail('', 1)) && throws(() => fo.fail(undefined, 1)) && throws(() => fo.ok(null)), '  빈 열쇠는 던진다(조용히 넘어가지 않음)');
  t(throws(() => api.createFailOnce({ notify(){} })) && throws(() => api.createFailOnce({ code: 'E-X-01' })) && throws(() => api.createFailOnce()), '  만들 때 code · notify 가 없으면 던진다');
  t(fo.glbKey === api.glbKey, '  인스턴스의 glbKey 는 모듈의 것 그대로(사본 아님)');
  const g = 'A'.repeat(100) + 'tailX';
  t(api.glbKey(g) === api.glbKey(g.slice(0)) && api.glbKey(g) !== api.glbKey(g.slice(0, -1) + 'Y'), '★ glbKey — 같은 글은 같은 열쇠 · 길이가 같아도 끝 글자가 다르면 다른 열쇠');
  t(api.glbKey('x'.repeat(70) + 'T') !== api.glbKey('x'.repeat(71) + 'T') && /^glb:/.test(api.glbKey('abc')), '  끝 64글자가 같아도 길이가 다르면 다른 열쇠 · glb: 로 시작(item: · rec: 와 안 겹침)');
  t(api.glbKey('x'.repeat(5000)).length < 80, '  큰 GLB 를 통째로 들고 있지 않는다(열쇠 길이 상한)');
  t(throws(() => api.glbKey('')) && throws(() => api.glbKey(null)) && throws(() => api.glbKey(3)), '  빈 GLB · 문자열 아님은 던진다');
  return r;
}

function wireRows(src, app, html, smoke, users){
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  const hi = html.indexOf('parts/shared/fail-once.js'), ha = html.indexOf('parts/app.js');
  t(hi > 0 && ha > hi, 'html 이 fail-once.js 를 app.js 보다 먼저 싣는다');
  const si = smoke.indexOf("PRELOAD.push('fail-once.js')"), sa = smoke.indexOf("PRELOAD.push('app.js')");
  t(si > 0 && (sa < 0 || sa > si), 'smoke PRELOAD 에 fail-once.js');
  const made = app.match(/TwFailOnce\.createFailOnce\(\{ code: 'E-CHAR-30'/g) || [];
  t(made.length === 1, '★ app.js 가 E-CHAR-30 인스턴스를 하나만 만든다');
  const passed = (app.match(/glbFailOnce: glbFailOnce/g) || []).length;
  t(passed === 4, 'app.js 가 같은 인스턴스를 네 모듈에 넘긴다(' + passed + ')');
  for(const [f, s] of users){
    t(/const glbFailOnce = deps\.glbFailOnce;/.test(s) && !/new Set\(\)[^\n]*\n?[^\n]*E-CHAR-30/.test(s) && !/notify(Error)?\('E-CHAR-30'/.test(s), f + ' — deps 의 인스턴스를 쓰고 E-CHAR-30 을 직접 띄우지 않는다');
  }
  const U = Object.fromEntries(users);
  t(U['char-apply.js'].includes("glbFailOnce.fail('item:'+id, e)") && U['launcher-preview.js'].includes("glbFailOnce.fail('item:'+id, e)"), '★ 좌석(char-apply)과 런처 미리보기의 아이템 열쇠가 같다(item:id) — 같은 깨진 아이템이면 한 번');
  t(U['desk-visual.js'].includes('glbFailOnce.glbKey(plan.glb)') && U['launcher-preview.js'].includes('glbFailOnce.glbKey(def.deskGlb)'), '  옛 deskGlb 책상 열쇠도 좌석과 런처가 같다(glbKey)');
  return r;
}

console.log('── 1 · 2. 규칙 · glbKey');
ruleRows(SRC).forEach(([ok, m]) => chk(ok, m));
console.log('── 3. 배선');
wireRows(SRC, APP, HTML, SMOKE, USERS).forEach(([ok, m]) => chk(ok, m));

console.log('── 4. mutation test');
const R = (fn) => { try{ return ruleRows(fn(SRC)).some(([ok]) => !ok); }catch(_){ return true; } };
const W = (fa, fu) => wireRows(SRC, fa ? fa(APP) : APP, HTML, SMOKE, fu ? USERS.map(([f, s]) => [f, fu(f, s)]) : USERS).some(([ok]) => !ok);
for(const [nm, fn] of [
  ['같은 열쇠도 또 알림', (s) => s.replace('    if(failed.has(key)) return false;\n', '')],
  ['ok 가 표시를 안 지움', (s) => s.replace('failed.delete(key);', '')],
  ['ok 가 전부 지움', (s) => s.replace('failed.delete(key);', 'failed.clear();')],
  ['알리지 않음', (s) => s.replace('    notify(code, err);\n', '')],
  ['빈 열쇠를 받아 줌', (s) => s.replace("if(typeof key !== 'string' || !key) throw", 'if(false) throw')],
  ['glbKey 가 끝 글자를 안 봄', (s) => s.replace("+ ':' + b64.slice(-64)", '')],
  ['glbKey 가 길이를 안 봄', (s) => s.replace("'glb:' + b64.length + ':'", "'glb:'")],
  ['인스턴스 표시를 모듈에 하나로', (s) => s.replace('  const failed = new Set();\n', '').replace('(function(){\n', '(function(){\nconst failed = new Set();\n')],
]) chk(R(fn), 'mutation test: ' + nm + ' → 빨강');
chk(W((a) => a.replace("glbFailOnce: glbFailOnce,", "glbFailOnce: TwFailOnce.createFailOnce({ code: 'E-CHAR-30', notify: (...a)=>TwErrorCodes.notify(...a) }),")), 'mutation test: 한 모듈에 인스턴스를 따로 만들어 넘김 → 빨강');
chk(W(null, (f, s) => f === 'char-apply.js' ? s.replace("glbFailOnce.fail('item:'+id, e);", "notifyError('E-CHAR-30', e);") : s), 'mutation test: 한 모듈이 E-CHAR-30 을 직접 띄움 → 빨강');
chk(W(null, (f, s) => f === 'launcher-preview.js' ? s.split("'item:'+id").join("'lc-item:'+id") : s), 'mutation test: 런처 아이템 열쇠가 좌석과 다름 → 빨강');
chk(W(null, (f, s) => f === 'desk-visual.js' ? s.replace('glbFailOnce.glbKey(plan.glb)', "'legacy:'+plan.glb.length") : s), 'mutation test: 좌석 옛 책상 열쇠가 런처와 다름 → 빨강');
chk(W(null, null) === false, '  (깨지 않은 배선은 초록)');

console.log(`\n${fail ? '✗' : '✓'} 실패 ${fail}`);
process.exit(fail ? 1 : 0);
