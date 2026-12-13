#!/usr/bin/env node
/* sim-keysof-twin.js — 🔑 판정 키 통로가 **두 벌인데 한 벌처럼 구는가**
 *
 *   [왜 이 파일이 따로 생겼는가]
 *     handoff-platform-split.md §4-b 마지막 경고가 이렇게 적혀 있다 —
 *       «`keysOf` 는 두 벌이다. main.js 와 app.js. 한쪽만 고치면 안 된다.
 *         sim-sysinput.js 6절이 두 벌의 우선순위가 같은지 대조한다.»
 *     ★ **앞 문장은 맞고 뒷 문장은 틀렸다.** sim-sysinput.js 에는 `app.js` 라는 문자열이
 *       한 건도 없다. app.js 를 옆에 두든 치우든 결과가 60·0 으로 똑같다 — 6절은 main.js
 *       쪽 통로만 본다. 즉 §4-b 가 "제일 부서지기 쉽다"고 지목한 바로 그 자리를
 *       **지키는 것이 하나도 없었다.** (2026-09-14 실측)
 *     ⇒ sim-sysinput.js 6절에 끼워 넣지 않고 이름을 따로 뗀 이유: 그 파일은 지금 같은
 *       이름으로 65·0 / 58·1 / 60·0 세 숫자가 돌아다니는 상태다. 판본을 하나 더 만들면
 *       "어느 초록이 진짜인가"를 또 못 가린다. 이름이 다르면 그 문제가 안 생긴다.
 *
 *   [무엇을 지키는가 — 할 수 있는 것과 없는 것]
 *     ✓ 같은 입력에 같은 답을 내는가 · 두 벌 모두 우선순위 keys → key → exe → name · 승격은 'win:' 고정 · 소문자 (5절, 실제로 돌린다)
 *     ✓ focus-apps 로더가 key 없는 옛 저장물에 'win:' 키를 채운다 (6절, loadFocusApps 를 가짜 fs 로 돌린다)
 *     ✓ 옛 직접 비교(.name === exeName)가 안 되살아났는가 (7절)
 *     ✗ 렌더러가 실제로 어떤 cfg 를 들고 오는지 — 정적으로는 못 본다. 실기기 몫이다.
 *
 *   실행: node sim-keysof-twin.js            (main.js · app.js 와 같은 폴더에서)
 *        node sim-keysof-twin.js --selftest  (검사가 헛도는지 스스로 확인 — 아래 참고)
 *   종료 코드: 0=통과 · 1=실패 · 2=검사못함(심볼 개명·이동)
 *
 *   ⚠️ **--selftest 를 반드시 한 번은 돌릴 것.** handoff-platform-split.md §3 에
 *     «주석과 정의가 우연히 붙어 있어서 맞았을 뿐, 호출부는 한 번도 본 적이 없다» 는
 *     기록이 있다. 이 파일도 같은 방식으로 헛돌 수 있다. selftest 는 변이 9종을 주입해
 *     **전부 실패로 잡히는지** 확인한다.
 */
'use strict';
const fs   = require('fs');
const path = require('path');

/* 개명되면 여기 맨 앞에 추가할 것 — 못 찾는 것은 실패가 아니라 '검사못함'이다. */
const MAIN_FN_NAMES = ['keysOf'];
const APP_FN_NAMES  = ['_chalKeysOf'];

let fail = 0, unknown = 0, pass = 0;
let QUIET = false;
const say = (m) => { if(!QUIET) console.log(m); };
const ok  = (m) => { pass++;    say('  ✓ ' + m); };
const bad = (m) => { fail++;    say('  ✗ ' + m); };
/* 못 찾은 것을 거짓으로 세면 "개명했더니 검사가 실패했다"와 "규칙이 깨졌다"가 뒤섞인다. */
const huh = (m) => { unknown++; say('  ? ' + m); };
const chk = (cond, m) => (cond ? ok(m) : bad(m));

const HERE = __dirname;
function read(f){
  try{ return fs.readFileSync(path.join(HERE, f), 'utf8'); }catch(_){ return null; }
}

/* ── 함수 본문 뽑기 ────────────────────────────────────────────────────────
   ⚠️ 단순 중괄호 세기는 문자열·주석 안의 `{` 에 걸린다. 지금 두 함수에는 그런 게 없지만
     나중에 생겼을 때 조용히 엉뚱한 데서 끊기면 이 파일 전체가 거짓 초록이 된다.
     그래서 처음부터 주석과 따옴표를 건너뛰며 센다. */
function extractFn(src, names){
  for(const name of names){
    const re = new RegExp('function\\s+' + name.replace(/[$]/g,'\\$') + '\\s*\\(', 'g');
    const m = re.exec(src);
    if(!m) continue;
    let i = src.indexOf('{', m.index);
    if(i < 0) continue;
    let depth = 0, j = i;
    for(; j < src.length; j++){
      const c = src[j], c2 = src[j+1];
      if(c === '/' && c2 === '/'){ j = src.indexOf('\n', j); if(j < 0) j = src.length; continue; }
      if(c === '/' && c2 === '*'){ j = src.indexOf('*/', j + 2); if(j < 0) j = src.length; else j += 1; continue; }
      if(c === '"' || c === "'" || c === '`'){
        const q = c;
        for(j++; j < src.length; j++){ if(src[j] === '\\'){ j++; continue; } if(src[j] === q) break; }
        continue;
      }
      if(c === '{') depth++;
      else if(c === '}'){ depth--; if(depth === 0) break; }
    }
    if(depth !== 0) continue;
    return { name, text: src.slice(m.index, j + 1) };
  }
  return null;
}

/* ── 주석 걷기 ─────────────────────────────────────────────────────────────
   ★ **이게 왜 필요한가.** handoff-platform-split.md §3 이 적어 둔 사고와 같은 종류다 —
     sim-overlay-gap.js 가 «주석 포함 원문»에서 찾는 바람에 호출부를 한 번도 못 보고 있었다.
     여기서도 똑같이 걸렸다: main.js 787행 주석에 «여기서 `f.name === exeName` 로 되돌리면
     mac 에서 조용히 전부 미등록이 된다» 는 **경고문**이 있어서, 7절의 우회로 검사가
     그 경고문을 우회로로 세고 빨개졌다(2026-09-14 실측).
   ⇒ 코드를 보는 절(6·7)은 `code`(주석 제거), 근거가 남아 있는지 보는 절(8)은 `src`(원문).
     **어느 절이 어느 쪽을 보는지 헷갈리면 이 파일이 헛돌기 시작한다.**
   ⚠️ 정규식으로 지우면 문자열 안의 `https://` 가 주석으로 잘린다. 그래서 따옴표를 추적한다.
     정규식 리터럴 안의 `//` 까지는 안 본다 — 지금 두 파일에는 없고, 생기면 이 줄을 고칠 것. */
function stripComments(src){
  let out = '', i = 0;
  while(i < src.length){
    const c = src[i], c2 = src[i+1];
    if(c === '/' && c2 === '/'){ const n = src.indexOf('\n', i); i = n < 0 ? src.length : n; continue; }
    if(c === '/' && c2 === '*'){ const n = src.indexOf('*/', i + 2); i = n < 0 ? src.length : n + 2; out += ' '; continue; }
    if(c === '"' || c === "'" || c === '`'){
      const q = c; out += c; i++;
      while(i < src.length){ if(src[i] === '\\'){ out += src.slice(i, i+2); i += 2; continue; } out += src[i]; if(src[i] === q){ i++; break; } i++; }
      continue;
    }
    out += c; i++;
  }
  return out;
}

/* 뽑은 본문을 실제로 부를 수 있게 만든다(5절). 문법이 깨졌으면 null. */
function toCallable(text){
  try{ return new Function('return (' + text + ');')(); }catch(_){ return null; }
}


/* ── 5절 입력표 ────────────────────────────────────────────────────────────
   실제 파이프라인에서 나올 수 있는 모양 + §4-b 가 "앞으로도 계속 생긴다"고 적은 옛 모양.
   ★ 마지막 넷은 **되살리기([자동]·arcWd/arcWe)가 만드는 key 없는 cfg** 갈래다 —
     핸드오프가 "고장이 아니다"라고 못 박은 자리라 반드시 양쪽이 같은 답을 내야 한다. */
const CASES = [
  null, undefined, {},
  { keys: ['win:chrome.exe', 'mac:Google Chrome'] },
  { keys: [] },
  { keys: ['', 'win:a.exe', null] },
  { keys: ['win:a.exe'], key: 'win:b.exe', exe: 'c.exe', name: 'd.exe' },
  { key: 'win:chrome.exe' },
  { key: 'win:a.exe', exe: 'b.exe' },
  { key: '' },
  { exe: 'notepad.exe' },
  { exe: 'Notepad.EXE' },
  { exe: 'a.exe', name: 'b.exe' },
  { exe: '' },
  { exe: 123 },
  { name: 'whale.exe' },
  { name: 'WHALE.EXE' },
  { name: '' },
  { title: '제목만 있다' },
];

function sameAnswer(f, g){
  for(const c of CASES){
    let a, b;
    try{ a = JSON.stringify(f(c)); }catch(e){ a = 'THROW:' + e.message; }
    try{ b = JSON.stringify(g(c)); }catch(e){ b = 'THROW:' + e.message; }
    if(a !== b) return { same:false, input:JSON.stringify(c), a, b };
  }
  return { same:true };
}

/* ═══════════════════════════════════════════════════════════════════════════
   본 검사 — selftest 가 같은 함수를 다시 부르므로 입력을 인자로 받는다.
   ═══════════════════════════════════════════════════════════════════════════ */
function run(mainSrc, appSrc){
  /* code = 주석 제거(6·7절이 본다). 위 stripComments 주석 참고. */
  const mainCode = stripComments(mainSrc);
  const appCode  = stripComments(appSrc);

  const mainFn = extractFn(mainSrc, MAIN_FN_NAMES);
  const appFn  = extractFn(appSrc,  APP_FN_NAMES);

  say('');
  say('── 1. 두 벌이 제자리에 있는가');
  if(!mainFn){ huh('main.js 에서 ' + MAIN_FN_NAMES.join(' / ') + ' 을 못 찾음 — 개명했다면 MAIN_FN_NAMES 맨 앞에 추가할 것'); }
  else ok('main.js 의 ' + mainFn.name + ' 을 찾았다');
  if(!appFn){ huh('app.js 에서 ' + APP_FN_NAMES.join(' / ') + ' 을 못 찾음 — 개명했다면 APP_FN_NAMES 맨 앞에 추가할 것'); }
  else ok('app.js 의 ' + appFn.name + ' 을 찾았다');

  if(!mainFn || !appFn){
    say('  ? 한쪽을 못 찾아 5절을 건너뜀: 이 상태에서는 "두 벌이 같다"를 말할 수 없다');
    unknown++;
  } else {
    say('');
    say('── 5. ★ 같은 입력에 같은 답을 내는가 (실제로 돌린다)');
    const fM = toCallable(mainFn.text), fA = toCallable(appFn.text);
    if(!fM || !fA){
      huh('본문을 함수로 만들 수 없다 — 뽑기가 엉뚱한 데서 끊겼거나 문법이 깨졌다');
    } else {
      const r = sameAnswer(fM, fA);
      chk(r.same, '★ 입력 ' + CASES.length + '종 전부 일치'
        + (r.same ? '' : ' — 어긋난 입력 ' + r.input + ' : main=' + r.a + ' / app=' + r.b));
      /* 둘이 사이좋게 같이 틀린 경우를 잡는다. 두 벌 모두에 같은 기대값을 건다. */
      const J = (f, x) => { try{ return JSON.stringify(f(x)); }catch(e){ return 'THROW:' + e.message; } };
      for(const [label, f] of [['main.js', fM], ['app.js', fA]]){
        chk(J(f, { keys:['x'], key:'y', exe:'z', name:'w' }) === '["x"]' && J(f, { key:'y', exe:'z', name:'w' }) === '["y"]' && J(f, { exe:'z', name:'w' }) === '["win:z"]',
          '  ' + label + ' 우선순위 keys → key → exe → name');
        chk(J(f, { exe:'Z.EXE', name:'w' }) === '["win:z.exe"]',
          '★ ' + label + ' 옛 달성조건(cfg.exe)이 win: 로 승격된다(소문자) · 플랫폼 변수 · mac: 을 쓰지 않는다');
        chk(J(f, { name:'W.EXE' }) === '["win:w.exe"]',
          '★ ' + label + ' 옛 focus-apps.json(name)이 win: 로 승격된다(소문자)');
        chk(J(f, null) === '[]' && J(f, {}) === '[]',
          '  ' + label + ' 빈 입력은 빈 배열 · 던지지 않는다(판정이 통째로 멎는다)');
      }
    }
  }

  say('');
  say('── 6. focus-apps 로더 승격 (loadFocusApps 를 가짜 fs 로 돌린다)');
  /* 여기서 안 채우면 등록해 둔 사람 전원이 재등록 전까지 새 축을 못 받는다(§0-①과 같은 사고) */
  {
    const fns = ['emptyFocusApps', 'loadFocusApps'].map((n) => extractFn(mainSrc, [n]));
    const slots = (mainCode.match(/const FOCUS_APP_SLOTS = \d+;/) || [''])[0];
    if(fns.some((x) => !x) || !slots) huh('main.js 에서 loadFocusApps · emptyFocusApps · FOCUS_APP_SLOTS 를 못 찾음');
    else {
      const load = (raw) => new Function('fs', 'FOCUS_APPS_FILE', slots + '\n' + fns.map((x) => x.text).join('\n') + '\nreturn loadFocusApps();')({ readFileSync: () => raw }, '/f');
      let out = null; try{ out = load(JSON.stringify([{ name: 'Chrome.EXE' }, null, { name: 'a.exe', key: 'mac:A' }, { name: 'b.exe', keys: ['x'] }])); }catch(_){}
      chk(!!out && out.length === 8 && out[0].key === 'win:chrome.exe' && out[2].key === 'mac:A' && out[3].key === undefined && out[1] === null,
        '★ key 없는 옛 저장물에 win: 키를 채운다(소문자) · 이미 key · keys 가 있으면 그대로 · 8칸으로 맞춤');
    }
  }

  say('');
  say('── 7. 옛 직접 비교 금지');
  /* 옛 모양: `f.name === exeName`. 되살아나면 mac 에서 조용히 전부 미등록이 된다. */
  const bypass = /\.(name|key)\s*===\s*\w*[eE]xe\w*/;
  chk(!bypass.test(mainCode), '★ main.js 에 .name/.key 직접 비교가 없다 — 되돌리면 mac 에서 조용히 전부 미등록이 된다');
  chk(!bypass.test(appCode),  '★ app.js 에 .name/.key 직접 비교가 없다');

  return { pass, fail, unknown };
}

/* ═══════════════════════════════════════════════════════════════════════════
   --selftest — 이 검사가 헛도는지 스스로 본다 (handoff-platform-split.md §3)
   변이를 주입한 사본으로 run() 을 다시 돌려 **빨개지는지** 확인한다.
   빨개지지 않는 변이가 하나라도 있으면 그 항목은 아무것도 안 지키고 있는 것이다.
   ═══════════════════════════════════════════════════════════════════════════ */
const MUTATIONS = [
  ['app 쪽 우선순위 뒤바꿈 (key 를 keys 앞으로)', 'app',
    (s) => s.replace(/if\(Array\.isArray\(rec\.keys\)\) return rec\.keys\.filter\(Boolean\);\s*\n(\s*)if\(rec\.key\)(\s*)return \[rec\.key\];/,
      'if(rec.key) return [rec.key];\n$1if(Array.isArray(rec.keys))$2return rec.keys.filter(Boolean);')],
  ['app 쪽 접두사를 KEY_PLATFORM 변수로', 'app',
    (s) => s.replace(/'win:' \+ String\(rec\.exe\)/, "KEY_PLATFORM + String(rec.exe)")],
  ['app 쪽 접두사를 mac: 으로', 'app',
    (s) => s.replace(/'win:' \+ String\(rec\.name\)/, "'mac:' + String(rec.name)")],
  ['app 쪽 toLowerCase 한 개 제거', 'app',
    (s) => s.replace(/String\(rec\.exe\)\.toLowerCase\(\)/, 'String(rec.exe)')],
  ['app 쪽 filter(Boolean) 제거', 'app',
    (s) => s.replace(/rec\.keys\.filter\(Boolean\)/, 'rec.keys')],
  ['app 쪽 name 갈래 삭제 (옛 focus-apps 승격이 죽는다)', 'app',
    (s) => s.replace(/if\(rec\.name\)\s*return \['win:' \+ String\(rec\.name\)\.toLowerCase\(\)\];/, '')],
  ['main 쪽 exe 갈래 삭제 (옛 달성조건이 죽는다)', 'main',
    (s) => s.replace(/if\(rec\.exe\)\s*return \['win:' \+ String\(rec\.exe\)\.toLowerCase\(\)\];/, '')],
  ['main 쪽 로더 승격 제거', 'main',
    (s) => s.replace(/a\.key = 'win:' \+ String\(a\.name\)\.toLowerCase\(\);/, '')],
  ['app 쪽에 옛 직접 비교 부활 (f.name === exeName)', 'app',
    (s) => s.replace(/function _chalKeysOf\(rec\)\{/, 'function _chalBypass(f, exeName){ return f.name === exeName; }\nfunction _chalKeysOf(rec){')],
];

function selftest(mainSrc, appSrc){
  console.log('── selftest: 변이 ' + MUTATIONS.length + '종을 주입해 전부 잡히는지 본다');
  let missed = 0, applied = 0;
  for(const [label, which, mut] of MUTATIONS){
    const m2 = which === 'main' ? mut(mainSrc) : mainSrc;
    const a2 = which === 'app'  ? mut(appSrc)  : appSrc;
    if(m2 === mainSrc && a2 === appSrc){
      console.log('  ? 변이가 적용되지 않았다 — 대상 문자열이 바뀐 듯: ' + label);
      missed++; continue;
    }
    applied++;
    pass = fail = unknown = 0; QUIET = true;
    run(m2, a2);
    QUIET = false;
    if(fail > 0) console.log('  ✓ 잡힘 (실패 ' + fail + ') — ' + label);
    else { console.log('  ✗ **못 잡음** — ' + label + '  ← 이 항목은 아무것도 안 지키고 있다'); missed++; }
  }
  console.log('');
  console.log('selftest: 주입 ' + applied + ' · 못 잡음 ' + missed);
  return missed === 0 ? 0 : 1;
}

/* ═══ 진입 ═══ */
const mainSrc = read('main.js');
/* 👑 달성표(_chalKeysOf · 근거 주석)는 weekly-challenge.js 로 옮겼다(앱 FSD 2번) — 렌더러 쪽 한 벌 = app.js + 그 파일.
   ⚠️ 그 파일이 없으면 «못 찾음» 으로 멈춘다 — app.js 만 보고 «? 못 찾음» 으로 초록인 척하지 않게. */
const wcSrc   = read('weekly-challenge.js');
const appSrc  = (read('app.js') != null && wcSrc != null) ? read('app.js') + '\n' + wcSrc : null;
if(mainSrc == null || appSrc == null){
  console.log('✗ main.js / app.js / weekly-challenge.js 를 같은 폴더에서 못 찾음');
  process.exit(2);
}

console.log('🔑 sim-keysof-twin — 판정 키 통로 두 벌 대조 (handoff-platform-split.md §4-b)');

if(process.argv.includes('--selftest')){
  process.exit(selftest(mainSrc, appSrc));
}

run(mainSrc, appSrc);
console.log('');
console.log('통과 ' + pass + ' · 실패 ' + fail + ' · 검사못함 ' + unknown);
if(fail) console.log('  ✗ 는 두 벌이 어긋났거나 §4-b 의 못이 빠진 것이다.');
if(unknown) console.log('  ? 는 심볼이 개명·이동됐다는 뜻이다. 고쳤다면 이 파일도 같이 고칠 것.');
if(!fail && !unknown) console.log('  ✓ 전부 통과');
process.exit(fail ? 1 : (unknown ? 2 : 0));
