/* sim-installer-mode.js — 윈도우 설치 파일이 이미 깔린 방식(모든 사용자 / 나만)을 따른다 (apps/desktop/scripts/installer.nsh)
   ・NSIS 컴파일러 없이 — 매크로를 작은 해석기로 실제로 돌려, 깔린 상태 → 어느 쪽에 까는가를 본다(컴파일은 release.yml 이 -WX 로 한다)
   ・1절: 고르는 화면(customInit → customInstallMode)  2절: 관리자 허용  3절: 자동 시작 옮기기  4절: 설치 설정  5절: mutation test
   [실행] 저장소 루트에서 node checks/run.js sim-installer-mode */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = [__dirname, path.join(__dirname, '..', 'apps', 'desktop')].find((d) => fs.existsSync(path.join(d, 'package.json')));
const read = (rel) => {
  const f = path.join(ROOT, rel);
  if(!fs.existsSync(f)){ console.log('  ? 원본 못 찾음 — ' + rel); process.exit(2); }
  return fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
};
const NSH = read('scripts/installer.nsh');
const PKG = JSON.parse(read('package.json'));

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { if(ok){ pass++; say('  ✓ ' + msg); } else { fail++; say('  ✗ ' + msg); } };

const EXE = 'Together Working.exe';
const PF = 'C:\\Program Files\\Together Working';
const LA = 'C:\\Users\\u\\AppData\\Local\\Programs\\Together Working';
const RUN = 'Software\\Microsoft\\Windows\\CurrentVersion\\Run|electron.app.Together Working';
const QUIT = { quit: true };

/* ── NSIS 해석기 — installer.nsh 가 쓰는 명령만 안다. 모르는 줄은 던진다(조용히 건너뛰면 검사가 비어 버린다) ── */
function load(src){
  const defs = {}, macros = {};
  let cur = null;
  for(const raw of src.split('\n')){
    const l = raw.trim();
    if(!l || l[0] === ';') continue;
    let m;
    if((m = /^!macro (\w+)$/.exec(l))){ cur = macros[m[1]] = []; continue; }
    if(l === '!macroend'){ cur = null; continue; }
    if(cur){ cur.push(l); continue; }
    if((m = /^!define (\w+) "(.*)"$/.exec(l))){ defs[m[1]] = m[2]; continue; }
    throw new Error('모르는 줄: ' + l);
  }
  return { defs, macros };
}
const words = (s) => (s.match(/'[^']*'|"[^"]*"|`[^`]*`|\S+/g) || []).map((w) => /^['"`]/.test(w) ? w.slice(1, -1) : w);

/* w: { v(변수) · flags · files · admin · uac[[$0,$1,$2]…] · buttons['retry'|'cancel'…] · reg · uninstaller } */
function exec(src, name, w){
  const { defs, macros } = load(src);
  const D = { ...defs, APP_EXECUTABLE_FILENAME: EXE, PRODUCT_NAME: 'Together Working', SW_HIDE: '0' };
  const v = w.v;
  const val = (t) => t.replace(/\$\{(\w+)\}/g, (_, k) => { if(!(k in D)) throw new Error('모르는 define ' + k); return D[k]; })
    .replace(/\$\\r|\$\\n/g, ' ').replace(/\$(\w+)/g, (_, k) => { if(!(k in v)) throw new Error('모르는 변수 $' + k); return v[k]; });
  const cond = (text) => {
    let m;
    if((m = /^\$\{Cmd\} `MessageBox (\S+) "(.*)" IDCANCEL`$/.exec(text))){ w.log.push('box'); w.box = val(m[2]); if(!w.buttons.length) throw new Error('물음이 끝나지 않음'); return w.buttons.shift() === 'cancel'; }
    if((m = /^\$\{FileExists\} "(.*)"$/.exec(text))) return w.files.includes(val(m[1]));
    if(text === '${isForAllUsers}') return w.flags.includes('allusers');
    if(text === '${isForCurrentUser}') return w.flags.includes('currentuser');
    if(text === '${UAC_IsAdmin}') return w.admin;
    const [a, op, b] = words(text);
    const x = val(a), y = val(b);
    if(op === '==') return x.toLowerCase() === y.toLowerCase();
    if(op === '!=') return x.toLowerCase() !== y.toLowerCase();
    if(op === '=') return Number(x) === Number(y);
    if(op === '<>') return Number(x) !== Number(y);
    throw new Error('모르는 비교 ' + text);
  };
  const run = (lines) => {
    let i = 0;
    /* 블록 하나 — go 가 false 면 줄만 넘긴다. 끝 낱말을 돌려준다 */
    const block = (go, ends) => {
      while(i < lines.length){
        const l = lines[i];
        const head = l.split(/\s+/)[0];
        if(ends.includes(head)) return head;
        i++;
        let m;
        if(head === '${If}' || head === '${IfNot}'){
          let done = false, end;
          let c = readCond(l, go);
          for(;;){
            end = block(go && c && !done, ['${ElseIf}', '${Else}', '${EndIf}']);
            if(go && c) done = true;
            const at = lines[i++];
            if(end === '${EndIf}') break;
            c = end === '${Else}' ? true : readCond(at, go && !done);
          }
        }
        else if(head === '${Do}'){
          const start = i;
          do { i = start; block(go, ['${Loop}']); } while(go);
          i++;
        }
        else if(head === '!ifndef'){ block(go && !w.uninstaller, ['!endif']); i++; }
        else if(!go) continue;
        else if(l === 'Quit') throw QUIT;
        else if(l.startsWith('ShowWindow ')) w.log.push('hide');
        else if(l === '!insertmacro UAC_RunElevated'){ w.log.push('uac'); const r = w.uac.shift(); if(!r) throw new Error('허용 창을 더 물음'); [v[0], v[1], v[2]] = r.map(String); }
        else if(l === '!insertmacro setInstallModePerUser') v.installMode = 'CurrentUser';
        else if((m = /^!insertmacro (\w+)$/.exec(l)) && macros[m[1]]) run(macros[m[1]]);
        else if((m = /^StrCpy \$(\w+) "(.*)"$/.exec(l))) v[m[1]] = val(m[2]);
        else if((m = /^ReadRegStr \$(\w+) HKCU "(.*?)" "(.*?)"$/.exec(l))) v[m[1]] = w.reg[val(m[2]) + '|' + val(m[3])] || '';
        else if((m = /^WriteRegStr HKCU "(.*?)" "(.*?)" '(.*)'$/.exec(l))) w.reg[val(m[1]) + '|' + val(m[2])] = val(m[3]);
        else throw new Error('모르는 줄: ' + l);
      }
      return null;
    };
    const readCond = (l, go) => {
      const one = (s) => { const m = /^\$\{(?:If|ElseIf|AndIf|IfNot|AndIfNot)\} (.*)$/.exec(s); const not = /Not\}/.test(s.split(' ')[0]); return go ? cond(m[1]) !== not : false; };
      let c = one(l);
      while(/^\$\{AndIf(Not)?\}/.test(lines[i] || '')){ const s = lines[i++]; if(c) c = one(s); }
      return c;
    };
    block(true, []);
  };
  try { run(macros[name]); } catch(e){ if(e !== QUIT) throw e; w.log.push('quit'); }
}

/* 깔린 상태 → 어느 쪽에 까는가. all · me: 'ok'(앱 있음) · 'ghost'(등록만 남음) · null
   w.v 의 처음 값은 electron-builder multiUser.nsh · assistedInstaller.nsh initMultiUser 가 채우는 것과 같다 */
function setup(o){
  const src = o.src || NSH, flags = o.flags || [];
  let hasAll = o.all ? '1' : '0', hasMe = o.me ? '1' : '0';
  if(flags.includes('allusers')){ hasAll = '1'; hasMe = '0'; }
  if(flags.includes('currentuser')){ hasAll = '0'; hasMe = '1'; }
  const w = {
    v: { hasPerMachineInstallation: hasAll, hasPerUserInstallation: hasMe, perMachineInstallationFolder: o.all ? PF : '', perUserInstallationFolder: o.me ? LA : '',
      installMode: hasAll === '1' && hasMe === '0' ? 'all' : 'CurrentUser', isForceMachineInstall: '0', isForceCurrentInstall: '0', LANGUAGE: String(o.lang || 1042), HWNDPARENT: '1', INSTDIR: PF, 0: '', 1: '', 2: '', 3: '' },
    flags, files: [o.all === 'ok' && PF + '\\' + EXE, o.me === 'ok' && LA + '\\' + EXE].filter(Boolean),
    admin: o.admin !== false, uac: (o.uac || []).slice(), buttons: (o.buttons || []).slice(), reg: { ...o.reg }, log: [], uninstaller: !!o.uninstaller,
  };
  if(!o.uninstaller) exec(src, 'customInit', w);
  w.silentAll = w.v.hasPerMachineInstallation === '1';   // installer.nsi 의 조용한 설치가 보는 값
  exec(src, 'customInstallMode', w);
  w.to = w.v.isForceMachineInstall === '1' ? '모두' : w.v.isForceCurrentInstall === '1' ? '나만' : '묻기';
  return w;
}
const to = (o) => setup(o).to;

say('── 1. 깔린 방식을 따른다');
chk(to({}) === '묻기', '처음 설치 — 지금처럼 고른다');
chk(to({ me: 'ok' }) === '나만', '★ 나만 판만 있으면 — 묻지 않고 나만');
chk(to({ all: 'ok' }) === '모두', '★ 모든 사용자 판만 있으면 — 묻지 않고 모든 사용자');
chk(to({ all: 'ok', me: 'ok' }) === '모두', '★ 두 벌이면 — 모든 사용자 쪽에(나만 판은 electron-builder 가 지운다)');
chk(setup({ all: 'ok', me: 'ok' }).silentAll, '  앱을 끌 때 조용히 설치해도 같은 쪽');
chk(to({ all: 'ghost' }) === '묻기' && setup({ all: 'ghost' }).v.installMode === 'CurrentUser', '등록만 남고 앱이 없으면 «없음» — 고르는 화면 · 관리자 허용을 묻지 않는다');
chk(to({ all: 'ghost', me: 'ok' }) === '나만' && !setup({ all: 'ghost', me: 'ok' }).silentAll, '  모든 사용자 쪽이 껍데기면 나만');
chk(to({ all: 'ok', me: 'ghost' }) === '모두' && to({ me: 'ghost' }) === '묻기', '  나만 쪽이 껍데기여도 같은 규칙');
chk(to({ flags: ['allusers'] }) === '모두' && to({ flags: ['currentuser'], all: 'ok' }) === '나만', '  명령줄 /allusers · /currentuser 로 고른 쪽은 그대로');
chk(to({ all: 'ok', me: 'ok', uninstaller: true }) === '묻기', '★ 제거 프로그램에는 끼어들지 않는다 — 어느 판을 지울지는 사용자가 고른다');

say('── 2. 관리자 허용');
{
  const BOTH = { all: 'ok', me: 'ok', admin: false };
  const ok = setup({ ...BOTH, uac: [[0, 1, 0]] });
  chk(ok.log.join() === 'hide,uac,quit', '허용하면 — 관리자 쪽 설치가 이어받고 이 창은 끝난다 [' + ok.log.join(' → ') + ']');
  const again = setup({ ...BOTH, uac: [[1223, 0, 0], [0, 1, 0]], buttons: ['retry'] });
  chk(again.log.join() === 'hide,uac,box,uac,quit' && /관리자 허용/.test(again.box), '★ [아니요] 를 누르면 까닭을 보여 주고, [다시 시도] 면 다시 묻는다');
  const no = setup({ ...BOTH, uac: [[1223, 0, 0]], buttons: ['cancel'] });
  chk(no.log.join() === 'hide,uac,box,quit', '  [취소] 면 설치하지 않고 끝난다');
  const wrong = setup({ ...BOTH, uac: [[0, 1, 0x666666]], buttons: ['cancel'] });
  chk(wrong.log.includes('box'), '  관리자가 아닌 계정으로 허용하면 까닭을 보여 준다');
  chk(/administrator/.test(setup({ ...BOTH, lang: 1033, uac: [[1223, 0, 0]], buttons: ['cancel'] }).box), '  한국어가 아닌 윈도우는 영어');
  chk(setup({ all: 'ok' }).log.length === 0 && setup({ me: 'ok', admin: false }).log.length === 0, '이미 관리자거나 나만 판만 있으면 허용을 묻지 않는다');
}

say('── 3. 자동 시작');
const q = (dir) => '"' + dir + '\\' + EXE + '"';
function autorun(o){
  const w = setup({ all: 'ok', me: 'ok', reg: o.now ? { [RUN]: o.now } : {}, src: o.src });
  w.v.installMode = o.mode || 'all';
  exec(o.src || NSH, 'customInstall', w);
  return w.reg[RUN];
}
chk(autorun({ now: q(LA) }) === q(PF), '★ 지운 나만 판을 가리키던 자동 시작 — 남은 판으로 옮긴다');
chk(autorun({ now: q(PF) }) === q(PF), '  이미 모든 사용자 판이면 그대로');
chk(autorun({}) === undefined, '★ 자동 시작을 안 켰으면 새로 만들지 않는다');
chk(autorun({ now: '"C:\\other.exe"' }) === '"C:\\other.exe"' && autorun({ now: q(LA), mode: 'CurrentUser' }) === q(LA), '  다른 자리 · 나만 설치는 건드리지 않는다');

say('── 4. 설치 설정');
chk(PKG.build.nsis.include === 'scripts/installer.nsh', '★ 설치 파일에 이 규칙이 들어간다(package.json nsis.include) — 빠지면 예전처럼 매번 묻는다');
chk(PKG.build.nsis.oneClick === false && !PKG.build.nsis.perMachine, '고르는 화면이 있는 설치 방식이다(이 규칙의 바탕)');
chk(PKG.build.productName === 'Together Working', '자동 시작 값 이름의 바탕(productName)');

say('── 5. mutation test');
{
  const mut = (a, b) => { if(NSH.split(a).length !== 2) throw new Error('원문이 하나가 아님: ' + a); return NSH.replace(a, b); };
  chk(to({ all: 'ok', me: 'ok', src: mut('StrCpy $isForceMachineInstall "1"', 'StrCpy $isForceCurrentInstall "1"') }) !== '모두', '두 벌일 때 나만 쪽으로 바꾸면 1절이 빨강');
  chk(to({ me: 'ok', src: mut('      StrCpy $isForceCurrentInstall "1"\n', '') }) === '묻기', '나만 갈래를 지우면 1절이 빨강');
  chk(to({ all: 'ghost', src: mut('    StrCpy $hasPerMachineInstallation "0"\n', '') }) === '모두', '앱 파일 확인을 지우면 1절이 빨강');
  chk(to({ all: 'ok', me: 'ok', uninstaller: true, src: mut('!ifndef BUILD_UNINSTALLER', '!ifndef TW_NONE').replace('!ifndef TW_NONE', '').replace(/\n {2}!endif/, '') }) === '모두', '제거 프로그램 구분을 지우면 1절이 빨강');
  chk(!setup({ all: 'ok', admin: false, uac: [[0, 1, 0x666666]], src: mut('    ${AndIf} $2 <> 0x666666\n', '') }).log.includes('box'), '관리자 아닌 계정 확인을 지우면 2절이 빨강');
  chk(autorun({ now: q(LA), src: mut('\'"$INSTDIR\\${APP_EXECUTABLE_FILENAME}"\'', '\'"$perUserInstallationFolder\\${APP_EXECUTABLE_FILENAME}"\'') }) === q(LA), '자동 시작 옮기기를 지우면 3절이 빨강');
}

say('');
say((fail ? '✗' : '✓') + ' 통과 ' + pass + ' · 실패 ' + fail);
process.exit(fail ? 1 : 0);
