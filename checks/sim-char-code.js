/* ═══ 📦 sim-char-code.js — 📦 캐릭터 복제 코드 모듈 구조 (2026-10-14 신설 · 앱 FSD 38번) ═══════════════
   app.js 의 복제 코드 구역 본문 을 parts/character/char-code.js 로 옮겼다(글자 그대로 · 바뀐 줄 7 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(복제 코드 검사들).
   여기서는 모듈 모양을 본다(만들어 보기 · 내놓는 이름).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(downloadBlob · importCloneCode · loadEncryptedGlbAsSeat · openCodeModal)
   ・2절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   ・3절: 비밀번호 걸기 · 공개 코드 — 가짜 DOM 으로 진짜 모듈을 굴린다. 만들기 창(처음 꺼짐 · 비움 · 치면 켜짐 · 끄면 비움 · 켜면 칸에 초점 ·
          꺼짐 + 빈 칸 → 공개 코드 + 안내 줄 · 켜짐 + 비밀번호 → DCC1 · 켜짐 + 빈 칸 → 만들지 않고 빨간 칸 · 치면 풀림 · 공개 코드 실패 E-CHAR-32 아님 E-CHAR-33)
          · 불러오기 창(공개 코드면 비밀번호 칸 숨김 · 비밀번호 없이 불러오기 · DCC1 은 비밀번호 요구 · DCP1 파일도 받음 · invalid → E-CHAR-32) · exportModeOf 표 · mutation test
   [실행] char-code.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["char-code.js","parts/character/char-code.js","app/parts/character/char-code.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — char-code.js'); process.exit(2); }

const FN_DEPS = ["applyCharToSeat","closeGearMenu","createSeat","decryptCode","encodePublic","encryptCode","isCloneCode","isPublicCode","layoutSeats","loadCharGLB","lockedToast","notifyError","renderLauncher","renderSeatTabs","saveCurSlot","saveSlots","selectSeat","toast"];
const VAL_DEPS = ["CHAR_SLOT_MAX","overheadMod","premiumMod","scene","seats","slots"];
const GET_DEPS = ["curSlot","focusLevelMod","gachaMod","isAdmin","isPremium"];
const SET_DEPS = ["curSlot"];
const EXPORTS = ["downloadBlob","importCloneCode","loadEncryptedGlbAsSeat","openCodeModal"];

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
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module',
    src + '\nreturn window.TwCharCode;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  return api.createCharCode(deps);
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

/* 코드 불러오기 입구 — 서버가 프리미엄을 확인해 주기 전(모름)에는 불러오지 않는다(아래의 «프리미엄 아님 → 파츠 지움 · 저장» 이 되돌릴 수 없어서). 진짜 함수를 불러 본다 */
async function entryRows(mod){
  const run = async (known) => {
    const any = anything();
    const log = { decrypt: 0, saved: 0, toasts: [] };
    const deps = {};
    FN_DEPS.forEach(n => { deps[n] = () => any; });
    VAL_DEPS.forEach(n => { deps[n] = any; });
    GET_DEPS.forEach(n => { deps[n] = () => any; });
    deps.decryptCode = async () => { log.decrypt++; return null; };
    deps.saveSlots = () => { log.saved++; };
    deps.toast = (m) => log.toasts.push(m);
    deps.isPremium = () => false;
    deps.premiumBlocked = (locked) => { if(!known){ log.toasts.push('라이선스 확인 중이에요 — 잠시 뒤 다시 눌러 주세요'); return 'unknown'; } if(locked) locked(); return 'locked'; };   // account-state.js premiumBlocked 흉내(글은 그쪽 한 곳)
    const win = { crypto: { subtle: {} } };   // 가짜 프록시가 아닌 평범한 객체 — 없는 이름을 «then 이 있는 것» 으로 돌려주면 await 가 영영 끝나지 않는다
    const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module', 'crypto',
      mod + '\nreturn window.TwCharCode;')(win, any, { getItem: () => null, setItem(){}, removeItem(){} }, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, { subtle: {} });
    const r = await api.createCharCode(deps).importCloneCode('DCC1.x', 'pw', null);
    return { r, log };
  };
  const u = await run(false), k = await run(true);
  return [
    [u.r === false && u.log.decrypt === 0 && u.log.saved === 0 && u.log.toasts.length === 1 && /라이선스 확인 중/.test(u.log.toasts[0]), '★ 프리미엄 «모름» → 불러오지 않는다(코드 풀기 0 · 저장 0) · «라이선스 확인 중이에요 — 잠시 뒤 다시 눌러 주세요»'],
    [k.log.decrypt === 1 && !k.log.toasts.some((m) => /라이선스 확인 중/.test(m)), '확인된 뒤 → 기존 동작대로 코드를 푼다(안내 없음)'],
  ];
}

/* 3절 — 가짜 DOM(쓰는 칸만) 위에서 진짜 모듈 */
function fakeDoc(){
  const els = {};
  const mk = (id) => {
    const ev = {}, cls = new Set();
    const e = { id, value: '', checked: false, disabled: false, placeholder: '비밀번호 입력', style: {}, files: [], focused: 0,
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on) => { on ? cls.add(c) : cls.delete(c); } },
      addEventListener: (t, f) => { (ev[t] = ev[t] || []).push(f); }, fire: (t, x) => (ev[t] || []).forEach((f) => f(x || { target: e })),
      focus(){ e.focused++; }, click(){ if(e.onclick) e.onclick(); }, select(){}, remove(){}, appendChild(){} };
    return e;
  };
  const document = { getElementById: (id) => els[id] || (els[id] = mk(id)), createElement: () => mk(''), body: mk('body') };
  return { document, els };
}
const settle3 = () => new Promise((r) => setTimeout(r, 0));
async function codeRows(mod){
  const D = fakeDoc(); const el = (id) => D.document.getElementById(id);
  const log = { pub: 0, enc: [], errs: [], toasts: [], dec: [] };
  let decResult = null;
  const any = anything();
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  Object.assign(deps, {
    slots: [{ skin: 1 }, null], curSlot: () => 0, setCurSlot: () => {}, CHAR_SLOT_MAX: 2, isPremium: () => true, isAdmin: () => false, premiumBlocked: () => 'locked',
    premiumMod: { alignPartCats(){}, pruneUnownedLicenseAssets(){}, entriesForCat: () => [], savedParts: () => [] }, saveSlots(){}, saveCurSlot(){}, renderLauncher(){}, closeGearMenu(){},
    encodePublic: async () => { log.pub++; if(log.failPub) throw new Error('x'); return 'DCP1.PUB'; },
    encryptCode: async (d, p) => { log.enc.push(p); return 'DCC1.ENC'; },
    decryptCode: async (c, p) => { log.dec.push([c, p]); if(decResult instanceof Error) throw decResult; return decResult; },
    isPublicCode: (c) => /^DCP1\./.test(c), isCloneCode: (c) => /^(DCC1|DCP1)\./.test(c),
    notifyError: (c) => log.errs.push(c), toast: (m) => log.toasts.push(m),
  });
  let reader = null;
  class FileReader { readAsText(){ reader = this; } }
  const win = { crypto: { subtle: {} } };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module', 'crypto', 'FileReader', 'console',
    mod + '\nreturn window.TwCharCode;')(win, D.document, { getItem: () => null, setItem(){}, removeItem(){} }, {}, any, any, setTimeout, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, { subtle: {} }, FileReader, { log(){}, warn(){} });
  const cc = api.createCharCode(deps);
  const R = []; const t = (ok, msg) => R.push([!!ok, msg]);
  /* 만들기 창 */
  el('exportPass').value = 'old'; el('exportLock').checked = true;
  el('lcExport').onclick();
  t(el('exportLock').checked === false && el('exportPass').value === '' && el('exportNote').style.display === 'none', '만들기 창 — 열면 «비밀번호 걸기» 꺼짐 · 비밀번호 빈 칸 · 안내 줄 숨김');
  await el('exportGen').onclick();
  t(log.pub === 1 && log.enc.length === 0 && el('exportText').value === 'DCP1.PUB' && el('exportNote').style.display === '', '  ↳ 꺼짐 + 빈 칸 → 공개 코드 · «공개 코드예요…» 안내 줄');
  el('exportPass').value = 'pw'; el('exportPass').fire('input');
  t(el('exportLock').checked === true, '  ↳ 비밀번호를 치면 «비밀번호 걸기» 가 저절로 켜진다');
  await el('exportGen').onclick();
  t(log.enc.join() === 'pw' && el('exportText').value === 'DCC1.ENC' && el('exportNote').style.display === 'none', '  ↳ 켜짐 + 비밀번호 → 지금처럼 DCC1 · 안내 줄 숨김');
  el('exportLock').checked = false; el('exportLock').fire('change');
  t(el('exportPass').value === '', '  ↳ 끄면 비밀번호를 비운다');
  const f0 = el('exportPass').focused; el('exportLock').checked = true; el('exportLock').fire('change');
  t(el('exportPass').focused === f0 + 1, '  ↳ 켜면 비밀번호 칸에 초점');
  const before = [log.pub, log.enc.length];
  await el('exportGen').onclick();
  t(log.pub === before[0] && log.enc.length === before[1] && el('exportPass').classList.contains('need') && el('exportPass').placeholder === '비밀번호를 입력해 주세요', '  ↳ 켜짐 + 빈 칸 → 만들지 않고 칸 안에 빨간 «비밀번호를 입력해 주세요»');
  el('exportPass').value = 'a'; el('exportPass').fire('input');
  t(!el('exportPass').classList.contains('need') && el('exportPass').placeholder === '비밀번호 입력', '  ↳ 치면 빨간 표시가 풀린다');
  el('exportLock').checked = false; el('exportLock').fire('change'); log.failPub = true;
  await el('exportGen').onclick();
  t(log.errs.join() === 'E-CHAR-33', '  ↳ 공개 코드를 못 만들면 E-CHAR-33');
  /* 불러오기 창 */
  cc.openCodeModal();
  t(el('codePass').style.display === '' && el('codePass').disabled === false, '불러오기 창 — 처음엔 비밀번호 칸이 보인다');
  el('codeText').value = 'DCP1.abc'; el('codeText').fire('input');
  t(el('codePass').style.display === 'none' && el('codePass').disabled === true, '  ↳ 공개 코드를 붙여 넣으면 비밀번호 칸을 숨긴다');
  decResult = { skin: 1 };
  await el('codeOk').onclick(); await settle3();
  t(log.dec.length === 1 && log.dec[0][0] === 'DCP1.abc' && log.dec[0][1] === '' && !log.toasts.includes('암호를 입력해 주세요'), '  ↳ 비밀번호 없이 불러온다');
  el('codeText').value = 'DCC1.abc'; el('codeText').fire('input'); el('codePass').value = '';
  await el('codeOk').onclick();
  t(el('codePass').style.display === '' && log.dec.length === 1 && log.toasts.includes('암호를 입력해 주세요'), '  ↳ DCC1 이면 칸이 다시 보이고 비밀번호가 비면 그대로 안내');
  el('codeFileInput').fire('change', { target: { files: [{ name: 'a.txt', size: 9 }], value: '' } });
  reader.result = 'DCP1.file'; reader.onload();
  t(log.toasts[log.toasts.length - 1] === '파일을 불러왔어요' && el('codePass').style.display === 'none', '  ↳ DCP1 파일도 복제 코드로 받는다 · 비밀번호 칸 숨김');
  decResult = new Error('invalid');
  t(await cc.importCloneCode('DCP1.bad', '', null) === false && log.errs.includes('E-CHAR-32'), '  ↳ 코어 검사에 걸린 코드(invalid) → E-CHAR-32 · 칸에 앉히지 않는다');
  /* 표 */
  const M = api.exportModeOf;
  t(M(false, '') === 'public' && M(true, 'p') === 'locked' && M(true, '') === 'needPass' && M(false, 'p') === 'locked', 'exportModeOf — 꺼짐+빈 칸 공개 · 비밀번호 있으면 DCC1 · 켜짐+빈 칸 만들지 않음');
  return R;
}

(async () => {
say('── 1. 만들 때');
judgeAll(MOD).forEach(([ok, msg]) => chk(ok, msg));
say('── 2-2. 코드 불러오기 입구 — 확인 전에는 불러오지 않는다');
(await entryRows(MOD)).forEach(([ok, msg]) => chk(ok, msg));
say('── 2. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwCharCode = api;', ''), null, null],
  ['모름에도 불러옴', m => m.replace("if(!isPremium() && premiumBlocked() === 'unknown') return false;", "if(false) return false;"), null, null],
  ['만들 때 던짐', m => m.replace('function createCharCode(deps){', 'function createCharCode(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2).concat(m2 !== MOD ? await entryRows(m2) : []); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say('── 3. 비밀번호 걸기 · 공개 코드');
const ok3 = (rows) => rows.every(([ok]) => ok);
(await codeRows(MOD)).forEach(([ok, msg]) => chk(ok, msg));
for(const [name, from, to] of [
  ['치면 칸이 안 켜짐', "if(_exEl('exportPass').value) _exEl('exportLock').checked = true;", ''],
  ['끄면 비밀번호를 안 비움', "_exEl('exportPass').value = ''; setPassNeed(false);   // 끄면", 'setPassNeed(false);   // 끄면'],
  ['켜고 비었는데 만듦', "if(mode === EXPORT_MODE.NEED_PASS){ setPassNeed(true); _exEl('exportPass').focus(); return; }", ''],
  ['공개 코드를 비밀번호 코드로', "mode === EXPORT_MODE.PUBLIC ? await encodePublic(exportDef) : await encryptCode(exportDef,p)", 'await encryptCode(exportDef,p)'],
  ['공개 코드인데 비밀번호를 요구', "if(!p && !isPublicCode(v)){toast('암호를 입력해 주세요');return;}", "if(!p){toast('암호를 입력해 주세요');return;}"],
  ['공개 코드인데 비밀번호 칸을 보임', "pe.style.display = pub ? 'none' : '';", "pe.style.display = '';"],
  ['DCP1 파일을 형식 아님으로', "if(!isCloneCode(_txt)) toast(", "if(!/^DCC1\\./.test(_txt)) toast("],
  ['invalid 를 번호 없이', "if(_m === 'invalid') notifyError('E-CHAR-32', _codeErr);", "if(_m === 'invalid') toast('x');"],
]){
  const m2 = MOD.replace(from, to);
  let rows2; try{ rows2 = await codeRows(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(m2 !== MOD && !ok3(rows2), '  mutation test: ' + name + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
})().catch((e) => { say('  ✗ 검사가 던졌다: ' + (e && e.stack || e)); process.exit(1); });
