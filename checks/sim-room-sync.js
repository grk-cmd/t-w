/* ═══ 📦 sim-room-sync.js — 📦 방으로 보내는 def(직렬화 · 얼굴 URL · 델타 전송 · Firebase provider) · 🛰 poke 신선도 · 🚪 자리비움 자동 퇴장 · 🛰 서버 모듈 감시견 모듈 구조 (2026-10-14 신설 · 앱 FSD 35번) ═══════════════
   app.js 의 방 def 전송 · poke · 자동 퇴장 · 감시견 네 구역 본문 을 parts/room/room-sync.js 로 옮겼다(글자 그대로 · 바뀐 줄 5 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(방 통신 검사들).
   여기서는 모듈 모양을 본다. (app.js 연결 글자 절은 #1221 3단계에서 걷었다 · 이름 실종은 sim-global-names · 싣는 순서 · 만드는 줄은 smoke.js 가 본다)
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(AUTO_EXIT_AFTER_AWAY_MS · AUTO_EXIT_WARN_MS · POKE_SKEW_MS · _autoExitCancel · _autoExitWarn · _defSizeNames · _loadImgCors · _pokeFresh · _quickHash · _roomFaceCacheLoad · _roomFaceCacheSave · _srvNow · _storageFaceUrlOne · defWireForSize · deserializeDefFromNetwork · ensureRoomFaceUrls · retryDefAfter · serializeDefForNetwork)
   ・2-2절: 서버 시각 · 모르면 null · 2-3절: 자리비움 자동 퇴장 안내(시크릿룸 뺌)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] room-sync.js · net-ready.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["room-sync.js","parts/room/room-sync.js","app/parts/room/room-sync.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — room-sync.js'); process.exit(2); }
/* 🛰 네트워크 준비 기다리기(shared/net-ready.js — 모듈이 TwNetReady.whenNetReady 를 부른다) — 가짜 window 위에 진짜 파일을 먼저 싣는다 */
const NET = ["net-ready.js","parts/shared/net-ready.js","app/parts/shared/net-ready.js"].map(read).find(Boolean);
if(!NET){ say('  ? 원본 못 찾음 — net-ready.js'); process.exit(2); }
const NET_PRE = NET + '\nvar TwNetReady = window.TwNetReady;\n';

const FN_DEPS = ["_autoAwayResetClock","_chatIsSecretRoom","getMyUserId","loadImg","newCanvas","toast","notifyError","diagNote"];
const VAL_DEPS = ["faceUploadCache","twNav","autoExitAfterAwayMs"];
const GET_DEPS = ["DESK_LICENSE_HOLD","ITEM_LICENSE_HOLD","Presence","savedDesks"];
const SET_DEPS = [];
const EXPORTS = ["AUTO_EXIT_AFTER_AWAY_MS","AUTO_EXIT_WARN_MS","POKE_SKEW_MS","_autoExitCancel","_autoExitWarn","_defSizeNames","_loadImgCors","_pokeFresh","_quickHash","_roomFaceCacheLoad","_roomFaceCacheSave","_srvNow","_storageFaceUrlOne","defWireForSize","deserializeDefFromNetwork","ensureRoomFaceUrls","retryDefAfter","serializeDefForNetwork"];

/* 아무 이름 · 아무 부름이나 받아 주는 가짜 — 만들 때 하는 일(버튼 연결 · 저장값 읽기)이 던지지 않는지만 본다.
   then 도 받는다 — 만들 때 부르는 서버 요청(.then 잇기)이 던지지 않게(풀리지는 않는다) */
function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? (() => P) : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true });
  return P;
}
function build(src, over, doc, fb){
  const any = anything();
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  SET_DEPS.forEach(n => { deps['set' + n.replace(/^_+/, '').replace(/^./, c => c.toUpperCase())] = () => {}; });
  Object.assign(deps, over || {});
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module',
    NET_PRE + src + '\nreturn window.TwRoomSync;')(win, doc || any, ls, any, fb || any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  return api.createRoomSync(deps);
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

const rows = judgeAll(MOD);
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); chk(ok, msg); });
say('── 2-2. 서버 시각 — 모르면 null · 기기 시계로 대신하지 않는다');
const clockOf = (src, sp) => build(src, { Presence: () => ({ serverProvider: () => sp }) });
const pokeRows = (src) => {
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const w0 = console.warn; let warns = 0; console.warn = () => { warns++; };
  try{
    const outside = clockOf(src, null);
    t(outside._srvNow() === null && outside._pokeFresh(Date.now()) === false && warns === 1, '★ 방 밖 · 시계 모름 — _srvNow() null · 알림 ts 는 기기 시계와 견주지 않고 버린다(console.warn)');
    const inRoom = clockOf(src, { serverNow: () => 100000 });
    t(inRoom._srvNow() === 100000 && inRoom._pokeFresh(90000) === true && inRoom._pokeFresh(60000) === false && inRoom._pokeFresh(160001) === false && inRoom._pokeFresh(0) === true, '  방 안 — 서버 시각으로 견준다(30초 안 · 앞서도 60초까지) · ts 없는 값은 그대로 받는다');
    const unsynced = clockOf(src, { serverNow: () => null });
    t(unsynced._srvNow() === null && unsynced._pokeFresh(1) === false, '  방 안이지만 시계를 아직 못 맞췄으면 null · 버린다');
  }catch(e){ t(false, '던짐 — ' + String(e && e.message || e).slice(0, 100)); }
  console.warn = w0;
  return r;
};
pokeRows(MOD).forEach(([ok, msg]) => chk(ok, msg));
{
  const broke = MOD.replace('return sp ? sp.serverNow() : null;', 'return sp ? sp.serverNow() : Date.now();');
  chk(broke !== MOD && pokeRows(broke).some(([ok]) => !ok), 'mutation test: 방 밖에서 기기 시계로 되돌리면 2-2절이 빨강');
}

say('── 2-3. 자리비움 자동 퇴장 안내 — 시크릿룸은 방장 · 손님 모두 뺀다');
/* 가짜 화면으로 _autoExitWarn 을 실제로 부른다 — 안내창을 붙였는지(body.appendChild)로 판정 */
const warnCase = (src, o) => {
  let shown = 0;
  const el = () => ({ style: {}, appendChild(){}, querySelector: () => ({}), remove(){} });
  const doc = { createElement: el, body: { appendChild(){ shown++; } }, getElementById: () => null };
  const m = build(src, { Presence: () => ({ active: () => o.inRoom !== false }), _chatIsSecretRoom: o.secret }, doc);
  m._autoExitWarn();
  return shown;
};
const exitRows = (src) => {
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  try{
    t(warnCase(src, { secret: () => false }) === 1, '투게더룸 · 워킹룸 — 6시간 뒤 안내창이 뜬다(지금 동작 그대로)');
    t(warnCase(src, { secret: () => true }) === 0, '★ 시크릿룸 — 방장이든 손님이든 안내창이 안 뜬다(자동 퇴장 없음)');
    t(warnCase(src, { secret: () => false, inRoom: false }) === 0, '방 밖이면 안 뜬다');
    t(warnCase(src, { secret: () => { throw new Error('x'); } }) === 1, '시크릿룸 판정이 던지면 예외로 보지 않는다(보통 방처럼 안내)');
  }catch(e){ t(false, '던짐 — ' + String(e && e.message || e).slice(0, 100)); }
  return r;
};
exitRows(MOD).forEach(([ok, msg]) => chk(ok, msg));
{
  const m1 = MOD.replace('try{ return !!_chatIsSecretRoom(); }', 'try{ return false; }');
  const m2 = MOD.replace('try{ return !!_chatIsSecretRoom(); }', 'try{ return true; }');
  const m3 = MOD.replace('if(!_autoExitInRoom() || _autoExitExempt()) return;', 'if(!_autoExitInRoom()) return;');
  chk(m1 !== MOD && exitRows(m1).some(([ok]) => !ok), 'mutation test: 예외를 없애면(시크릿룸도 튕김) 빨강');
  chk(m2 !== MOD && exitRows(m2).some(([ok]) => !ok), 'mutation test: 모든 방을 예외로 하면(보통 방도 안 튕김) 빨강');
  chk(m3 !== MOD && exitRows(m3).some(([ok]) => !ok), 'mutation test: 안내에서 예외 판정을 빼면 빨강');
}

say('── 2-4. 얼굴 그림 올리기가 던지면 — E-ROOM-12 를 한 번(다시 올라갈 때까지 또 안 띄운다)');
const faceUpRows = async (src) => {
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  try{
    const notes = [];
    let failing = true, n = 0;
    const fb = { uploadRoomFace: async () => { if(failing) throw new Error('net'); n++; return { ok: true, url: 'https://x/' + n }; } };
    const cache = { trim: (st) => st, merge: (a, b) => Object.assign({}, a, b), touch(){}, once: (k, run) => run(), FACE_CACHE_MAX: 99 };
    const m = build(src, { getMyUserId: () => 'U1', faceUploadCache: cache, notifyError: (c) => notes.push(c) }, null, fb);
    const def = (tag) => ({ face: 'data:image/png;base64,F' + tag, blink: 'data:image/png;base64,B' + tag });
    const d1 = def('1'); const back = await m.ensureRoomFaceUrls(d1);
    await m.ensureRoomFaceUrls(def('2'));
    t(back === d1 && notes.join() === 'E-ROOM-12', '★ 올리기가 던지면 E-ROOM-12 한 번 · 입장은 그대로(def 를 돌려준다) · 이어지는 실패엔 또 안 띄운다');
    failing = false;
    const d3 = def('3'); await m.ensureRoomFaceUrls(d3);
    t(notes.length === 1 && /^https:/.test(d3._faceUrl || ''), '  다시 올라가면 조용히 · 주소를 싣는다');
    failing = true;
    await m.ensureRoomFaceUrls(def('4'));
    t(notes.join() === 'E-ROOM-12,E-ROOM-12', '  올라간 뒤 다시 실패하면 한 번 더 알린다');
  }catch(e){ t(false, '던짐 — ' + String(e && e.message || e).slice(0, 100)); }
  return r;
};
(async () => {
(await faceUpRows(MOD)).forEach(([ok, msg]) => chk(ok, msg));
for(const [name, a, b] of [
  ['올리기 실패를 삼킴', "    if(!_faceUpFailing){ _faceUpFailing = true; notifyError('E-ROOM-12', e); }\n", ''],
  ['실패마다 띄움', "    if(!_faceUpFailing){ _faceUpFailing = true; notifyError('E-ROOM-12', e); }", "    notifyError('E-ROOM-12', e);"],
  ['올라가도 한 번 표시를 안 풂', "    _faceUpFailing = false;\n  }catch(e){", "  }catch(e){"],
]){
  const m2 = MOD.replace(a, b);
  let rows2; try{ rows2 = await faceUpRows(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(m2 !== MOD && rows2.some(([ok]) => !ok), 'mutation test: ' + name + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
}

say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwRoomSync = api;', '')],
  ['만들 때 던짐', m => m.replace('function createRoomSync(deps){', 'function createRoomSync(deps){ throw new Error("mutation");')],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
})();
