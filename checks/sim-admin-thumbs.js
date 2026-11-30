/* ═══ 🖼️ sim-admin-thumbs.js — 🖼️ 관리자 콘솔 모듈 구조 (2026-10-16 신설 · 구역 떼기 C · w2) ═══════════════
   app.js 의 관리자 콘솔 썸네일 다시 굽기 본문 을 parts/admin/admin-thumbs.js 로 옮겼다(D11-4 — 올리기는 서버 카탈로그 쓰기 catalogAdmin). 4절이 동작을 본다(관리자 아님 · 없는 것만 · force · 서버에 쓰기 · 끝난 뒤 한 번 다시 받기 · 다시 그리기).
   여기서는 모듈 모양을 본다(만들어 보기 · 내놓는 이름).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(없음)
   ・4절: 동작 — 순수 판정 · 가짜 객체로 입력 → 출력 · 경계값(옮기기 전 app.js 글로도 같은 판정이 돈다)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] admin-thumbs.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["admin-thumbs.js","parts/admin/admin-thumbs.js","app/parts/admin/admin-thumbs.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — admin-thumbs.js'); process.exit(2); }

const CAA = ["catalog-admin-api.js","parts/admin/catalog-admin-api.js","app/parts/admin/catalog-admin-api.js"].map(read).find(Boolean);   // 서버 쓰기 길 — 올리는 본문 모양은 실제 모듈로 본다
if(!CAA){ say('  ? 원본 못 찾음 — catalog-admin-api.js'); process.exit(2); }
const FN_DEPS = ["toast"];
const VAL_DEPS = ["catalogAdmin","partSceneMod","premiumMod","wardrobeMod"];
const GET_DEPS = ["gachaMod","isAdmin"];
const SET_DEPS = [];
const EXPORTS = [];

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
    src + '\nreturn window.TwAdminThumbs;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined, class { observe(){} disconnect(){} }, class { observe(){} disconnect(){} });
  return api.createAdminThumbs(deps);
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
  ['전역 이름 안 걺', m => m.replace('window.TwAdminThumbs = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createAdminThumbs(deps){', 'function createAdminThumbs(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}

/* ── 4. 동작 — 가짜 굽기 · 올리기 위에서 콘솔 다시 굽기(옮기기 전 app.js 글로도 같은 판정이 돈다) */
say('── 4. 동작 — generateAllPartThumbnails');
{
  const load = (admin, parts, failIds) => {
    const log = { saved: [], calls: [], toasts: [], baked: [], parts };
    const gen = async (rec) => { log.baked.push(rec.id); if((failIds || []).includes(rec.id)) return null; if(rec.id === 'boom') throw new Error('x'); return 'data:image/png;base64,QUJD'; };
    const raw = {
      premiumMod: { savedParts: () => log.parts },
      wardrobeMod: { renderWardrobe: () => log.calls.push('wardrobe') },
      toast: (m) => log.toasts.push(m),
      isAdmin: admin,
      gachaMod: { renderGachaInv: () => log.calls.push('gacha') },
    };
    const win = {};
    const cons = { warn: () => {}, log: () => {} };
    const caa = (() => { const m = { exports: {} }; new Function('window', 'module', CAA)({}, m); return m.exports; })();
    log.catalogAdmin = { partFieldsOf: caa.partFieldsOf, savePart: async (id, f, opt) => { log.saved.push([id, f, opt]); }, reload: async () => { log.calls.push('reload'); } };
    new Function('window', 'module', 'console', MOD)(win, undefined, cons);
    win.TwAdminThumbs.createAdminThumbs(Object.assign({}, raw, { catalogAdmin: log.catalogAdmin, isAdmin: () => admin, gachaMod: () => raw.gachaMod, partSceneMod: { generatePartThumbnail: gen } }));
    log.run = (f) => win.generateAllPartThumbnails(f);
    log.win = win;
    return log;
  };
  const P = () => [{ id: 'a', fromCatalog: true, gacha: true }, { id: 'b', fromCatalog: true, thumbnail: 'old' }, { id: 'c', fromCatalog: true, thumbUrl: 'http://x' }, { id: 'd' }];
  (async () => {
    let L = load(false, P());
    chk(typeof L.win.generateAllPartThumbnails === 'function', 'window.generateAllPartThumbnails 를 건다(F12 콘솔용)');
    await L.run();
    chk(!L.baked.length && !L.saved.length && !L.calls.length && !L.toasts.length, '관리자가 아니면 아무것도 안 한다');
    L = load(true, P()); await L.run();
    chk(L.baked.join() === 'a' && L.saved.length === 1 && L.saved[0][0] === 'a' && L.saved[0][1].gacha === true && L.saved[0][2].quiet === true && L.saved[0][1].thumbDataUrl === 'data:image/png;base64,QUJD',
      '관리자 — 썸네일 · thumbUrl 둘 다 없는 카탈로그 파츠만 굽고 서버 카탈로그에 쓴다(구운 그림 data:image/png 글 · 나머지 칸은 서버 줄 그대로 — gacha 유지)');
    chk(L.calls.join() === 'reload,wardrobe,gacha' && L.toasts.join() === '썸네일 생성 완료: 1개', '  끝나면 서버 한 벌을 한 번 다시 받고 · 꾸미기 창 · 보관함 다시 그리기 · «썸네일 생성 완료: N개»');
    L = load(true, P()); await L.run(true);
    chk(L.baked.join() === 'a,b,c' && L.saved.length === 3 && L.calls.filter(x => x === 'reload').length === 1, 'force — 있는 것도 다시 굽고 쓴다(로컬 전용 파츠 d 는 제외) · 여럿을 써도 다시 받기는 한 번');
    L = load(true, [{ id: 'a', fromCatalog: true }, { id: 'boom', fromCatalog: true }, { id: 'n', fromCatalog: true }], ['n']); await L.run();
    chk(L.saved.map(p => p[0]).join() === 'a' && L.toasts.join() === '썸네일 생성 완료: 1개' && L.calls.length === 3, '굽기 실패(null) · 던짐은 건너뛰고 끝까지 간다(성공 수만 알린다)');
    L = load(true, []); await L.run();
    chk(L.toasts.join() === '썸네일 생성 완료: 0개' && L.calls.length === 3, '경계 — 대상 0개여도 다시 그리고 «0개»');
    say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
    process.exit(fail ? 1 : 0);
  })().catch(e => { chk(false, '4절 던짐 — ' + (e && e.stack || e)); say(`\n✗ 통과 ${pass} · 실패 ${fail}`); process.exit(1); });
  return;
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
