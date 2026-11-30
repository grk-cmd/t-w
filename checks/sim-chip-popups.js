/* ═══ 🗂️ sim-chip-popups.js — 🗂️ 상태칩 팝업 «한 번에 하나» 모듈 구조 (2026-10-16 신설 · 구역 떼기 C · w1) ═══════════════
   app.js 의 칩 팝업 닫기 본문 을 parts/status/chip-popups.js 로 옮겼다(글자 그대로 · 바뀐 줄 1 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(4절 — 가짜 DOM 으로 닫기 규칙).
   여기서는 모듈 모양을 본다(만들어 보기 · 내놓는 이름).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(_CHIP_POPUPS · _closeChipPopups)
   ・4절: 동작 — 순수 판정 · 가짜 객체로 입력 → 출력 · 경계값(옮기기 전 app.js 글로도 같은 판정이 돈다)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] chip-popups.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = read('app.js');
if(!SRC){ say('  ? 원본 못 찾음 — app.js'); process.exit(2); }
const MOD = ["chip-popups.js","parts/status/chip-popups.js","app/parts/status/chip-popups.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — chip-popups.js'); process.exit(2); }

const FN_DEPS = [];
const VAL_DEPS = [];
const GET_DEPS = ["userStatus"];
const SET_DEPS = [];
const EXPORTS = ["_CHIP_POPUPS","_closeChipPopups"];

/* 아무 이름 · 아무 부름이나 받아 주는 가짜 — 만들 때 하는 일(버튼 연결 · 저장값 읽기)이 던지지 않는지만 본다.
   then 도 받는다 — 만들 때 부르는 서버 요청(.then 잇기)이 던지지 않게(풀리지는 않는다) */
function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? (() => P) : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true });
  return P;
}
function build(src){
  const any = anything();
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  SET_DEPS.forEach(n => { deps['set' + n.replace(/^_+/, '').replace(/^./, c => c.toUpperCase())] = () => {}; });
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module', 'MutationObserver', 'ResizeObserver',
    src + '\nreturn window.TwChipPopups;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, class { observe(){} disconnect(){} }, class { observe(){} disconnect(){} });
  return api.createChipPopups(deps);
}

function judgeAll(mod){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let out = null, err = null;
  try{ out = build(mod); }catch(e){ err = e; }
  t(!err && out && typeof out === 'object', '만들 때 던지지 않는다' + (err ? ' — ' + String(err.message || err).slice(0, 80) : ''));
  t(out && EXPORTS.every(n => n in out) && Object.keys(out).length === EXPORTS.length, '내놓는 이름 ' + EXPORTS.length + '개' + (EXPORTS.length ? ' — ' + EXPORTS.join(' · ') : ''));
  return r;
}

say('── 1. 만들 때');
judgeAll(MOD).forEach(([ok, msg]) => chk(ok, msg));
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwChipPopups = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createChipPopups(deps){', 'function createChipPopups(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
/* ── 4. 동작 — 가짜 DOM 으로 «팝업은 한 번에 하나» 닫기 규칙(옮기기 전 app.js 글로도 같은 판정) */
say('── 4. 동작 — 칩 팝업 닫기');
{
  function mk(us){
    const ids = {};
    const el = (id) => { const e = { id, style: {}, cls: new Set(['on']) }; e.classList = { add: (c) => e.cls.add(c), remove: (c) => e.cls.delete(c) }; return e; };
    const doc = { getElementById: (id) => (id === 'myDemojiBox' || id === 'myDemojiBtn') ? null : (ids[id] = ids[id] || el(id)) };
    let close;
    if(typeof MOD === 'string' && MOD){
      const win = {}; new Function('window', 'module', 'document', MOD)(win, undefined, doc);
      const m = win.TwChipPopups.createChipPopups({ userStatus: () => us });
      close = m._closeChipPopups;
    } else {
      const a = SRC.indexOf('/* 상태칩 팝업들은 한 번에 하나만'), b = SRC.indexOf('\n}\n', SRC.indexOf('function _closeChipPopups(')) + 3;
      close = new Function('document', 'userStatus', SRC.slice(a, b) + '\nreturn _closeChipPopups;')(doc, us);
    }
    return { close, ids };
  }
  let T = mk(null); T.close('myChatBox');
  chk(!T.ids.myStatusMenu && !T.ids.myStatusChipBtn.cls.has('on') && T.ids.myChipMore.cls.has('hidden') && T.ids.bellWin.cls.has('hidden') && T.ids.bellWin.style.display === 'none', '열려는 것 말고 모두 닫는다 · 버튼 on 끔 · 알림 창은 display none 까지 · ▾ 메뉴 안 상태 목록은 따로 안 건드린다(메뉴째 닫힌다)');
  chk(!T.ids.myChatBox || !T.ids.myChatBox.cls.has('hidden'), '  열려는 팝업(exceptId)은 건드리지 않는다');
  chk(!T.ids.myPlaylistBox && !T.ids.listenBox && !T.ids.myPlBtn, '  플레이리스트 · 🎧 같이 듣기 창(keep)은 force 가 아니면 안 닫는다');
  T = mk(null); T.close(null, true);
  chk(T.ids.myPlaylistBox.cls.has('hidden') && T.ids.listenBox.cls.has('hidden') && !T.ids.myPlBtn.cls.has('on'), '  force(회사원 모드 숨김)면 창까지 전부 — 같이 듣기 창도');
  T = mk('custom'); T.close(null);
  chk(T.ids.myCustomStatusBtn.cls.has('on'), '지금 커스텀 상태면 커스텀 버튼 ● 는 다시 켠다');
  T = mk('meal'); T.close(null);
  chk(!T.ids.myCustomStatusBtn.cls.has('on'), '  다른 상태면 끈 채로');
  let threw = null; try{ mk(null).close('x'); }catch(e){ threw = e; } chk(!threw, '없는 요소(이모티콘 팔레트)는 건너뛴다');
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
