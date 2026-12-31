/* sim-nav.js — 🧭 창 열기 통로(nav.js) — 아래 기능이 «설정 창 · 마이홈 열어 줘 · 방에서 나가 줘» 를 부탁하는 한 곳
   실행:  node sim-nav.js   (러너 스테이징 또는 저장소 루트에서)
   ★ 왜 이 검사가 있는가 — 통로는 이름으로 부탁하므로 코드만 보면 «누가 이 창을 여나» 가 안 보이고, 이름을 잘못 쓰거나
     거는 곳을 빠뜨려도 조용히 아무 일도 안 한다(nav.js 주석). 그래서 이름마다 거는 곳 · 부르는 곳을 여기서 센다.
   ・1절: 통로 — 걸고 부르면 그 함수 · 인자 · 돌려준 값 그대로 · 안 걸린 이름은 아무 일도 안 함
   ・2절: 이름마다 거는 곳이 정확히 한 곳(정해진 파일) · 부르는 곳은 아는 이름만 · 글자 이름으로 부르지 않음 · 표
   (3절 HTML 순서 · app.js 연결 글자 찾기는 #1221 에서 걷었다, sim-firebase-left 4절 · smoke 가 본다)
   ・4절: mutation test */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, path.basename(f)]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const MOD = read('shared/nav.js'), HTML = read('desk-companion-prototype.html'), APP = read('app.js');
if (!MOD || !HTML || !APP) { say('  ? 원본 못 찾음 — nav.js · desk-companion-prototype.html · app.js'); process.exit(2); }
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1 ');
/* 이름 → 거는 파일(nav.js 주석과 같다) */
const OWNER = { FRIEND_HOME: 'myhome/myhome-visit.js', PROGRAM_SETTINGS: 'launcher/program-settings.js', MY_HOME: 'myhome/myhome-ui.js', LEAVE_ROOM: 'room/room-entry.js', ASSET_IMPORT: 'creator/asset-import.js', ROOM_LOBBY: 'room/room-lobby-ui.js', ADMIN_EXIT: 'admin/admin-mode.js', ACCOUNT_ENTERED: 'launcher/app-boot.js', WARDROBE_ALBUM: 'character/wardrobe-panel.js', FRIEND_VISIT: 'room/friend-visit.js', MY_HOME_CLOSE: 'myhome/myhome-ui.js', HELP: 'myhome/help-tab.js', XMAS: 'xmas/xmas-window.js' };

function load(mod) { const win = {}; new Function('window', 'module', mod)(win, undefined); return win.TwNav; }
function judge(mod, files) {
  const r = {};
  try {
    const N = load(mod);
    r.names = Object.keys(N.NAV).sort().join() === Object.keys(OWNER).sort().join() && Object.isFrozen(N.NAV);
    let got = null; N.on(N.NAV.MY_HOME, (...a) => { got = a; return 'ret'; });
    r.go = N.go(N.NAV.MY_HOME, 1, 'b') === 'ret' && got && got.join() === '1,b';
    const w0 = console.warn, warns = []; console.warn = (...a) => warns.push(a.join(' '));
    try { r.unset = N.go(N.NAV.LEAVE_ROOM) === undefined && N.go('없는이름') === undefined; N.go('없는이름'); N.go('없는이름', 1); }
    finally { console.warn = w0; }
    r.warn = warns.length === 2 && /LEAVE_ROOM|leaveRoom/.test(warns[0]) && /없는이름/.test(warns[1]);   // 이름마다 한 번 — 같은 이름을 또 불러도 조용
  } catch (e) { r.err = String(e && e.message || e); }
  const NAVN = (() => { try { return Object.keys(load(mod).NAV); } catch (_) { return []; } })();
  r.table = {}; r.unknown = []; r.literal = [];
  for (const n of NAVN) r.table[n] = { on: [], go: [] };
  for (const [f, t0] of files) {
    if (f === 'shared/nav.js') continue;
    const t = strip(t0);
    for (const m of t.matchAll(/\btwNav\.(on|go)\(\s*twNav\.NAV\.([A-Z_]+)/g)) { if (!r.table[m[2]]) r.unknown.push(f + ' ' + m[2]); else r.table[m[2]][m[1]].push(f); }
    for (const m of t.matchAll(/\btwNav\.(on|go)\(\s*(?!twNav\.NAV\.)/g)) r.literal.push(f + ' ' + m[1]);
  }
  r.badOwner = NAVN.filter(n => !(r.table[n].on.length === 1 && r.table[n].on[0] === OWNER[n]));
  r.noCaller = NAVN.filter(n => !r.table[n].go.length);
  return r;
}

const ORDER = [...HTML.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<script\b[^>]*\bsrc="parts\/([^"]+\.js)"/g)].map(m => m[1]);
const FILES = ORDER.map(f => [f, f === 'app.js' ? APP : read(f)]).filter(([, t]) => t);
const R = judge(MOD, FILES);

say('── 1. 통로');
chk(!R.err && R.names, '이름표(설정 창 열기 · 닫기 · 마이홈 · 방 나가기 · 코드로 추가 · 방 목록 · 꾸미기 «도감» 탭 · 친구 방 · 친구 마이홈 · 마이홈 닫기 · 도움말 · 크리스마스) · 바꿀 수 없는 표' + (R.err ? ' — ' + R.err : ''));
chk(R.go, '건 함수를 그 인자로 부르고 돌려준 값을 그대로 돌려준다');
chk(R.unset, '안 걸린 이름 · 모르는 이름은 아무 일도 안 한다(예전 «typeof 함수면 부른다» 와 같다)');
chk(R.warn, '  ↳ 대신 콘솔에 이름마다 한 번 경고를 남긴다(던지지는 않음)');

say('── 2. 거는 곳 · 부르는 곳');
chk(!R.badOwner.length, '이름마다 거는 곳은 정해진 한 파일' + (R.badOwner.length ? ' — 어긋남: ' + R.badOwner.map(n => n + '(' + R.table[n].on.join(' · ') + ')').join(', ') : ''));
chk(!R.noCaller.length, '이름마다 부르는 곳이 있다(안 쓰는 이름을 남기지 않는다)' + (R.noCaller.length ? ' — ' + R.noCaller.join(' · ') : ''));
chk(!R.unknown.length && !R.literal.length, '부르는 곳은 twNav.NAV.이름 으로만(모르는 이름 · 글자 이름 없음)' + (R.unknown.concat(R.literal).length ? ' — ' + R.unknown.concat(R.literal).join(' · ') : ''));
for (const n of Object.keys(R.table)) say('     ' + n + ' — 거는 곳 ' + R.table[n].on.join(' · ') + ' / 부르는 곳 ' + (R.table[n].go.join(' · ') || '(없음)'));

say('── 4. mutation test');
const twice = FILES.map(([f, t]) => [f, f === 'myhome/scheduler.js' ? t + '\ntwNav.on(twNav.NAV.MY_HOME, ()=>{});\n' : t]);
chk(judge(MOD, twice).badOwner.includes('MY_HOME'), '다른 파일이 같은 이름을 또 걸면 빨강');
const unk = FILES.map(([f, t]) => [f, f === 'myhome/scheduler.js' ? t + '\ntwNav.go(twNav.NAV.MY_HOMEE);\n' : t]);
chk(judge(MOD, unk).unknown.length > 0, '모르는 이름으로 부르면 빨강');
const lit = FILES.map(([f, t]) => [f, f === 'myhome/scheduler.js' ? t + "\ntwNav.go('myHome');\n" : t]);
chk(judge(MOD, lit).literal.length > 0, '글자 이름으로 부르면 빨강');
chk(!judge(MOD.replace('  if(fn) return fn(...a);\n  if(!_warned.has(name)){', '  return _fns[name](...a);\n  if(!_warned.has(name)){'), FILES).unset, '안 걸린 이름에서 던지게 바꾸면 빨강');
chk(!judge(MOD.replace("console.warn('[nav] 걸린 곳이 없는 이름 — ' + name);", ''), FILES).warn, '경고를 안 남기면 빨강');
chk(!judge(MOD.replace('if(!_warned.has(name)){ _warned.add(name); ', 'if(true){ '), FILES).warn, '같은 이름에 경고를 매번 남기면 빨강');

say('\n' + (fail ? '✗ 통과 ' + pass + ' · 실패 ' + fail : '전부 통과 ✅ ' + pass + ' — 창 열기는 nav.js 통로 한 곳'));
process.exit(fail ? 1 : 0);
