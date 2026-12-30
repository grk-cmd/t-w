/* ═══ 🛰 sim-room-entry.js — 🚪 방 입장 · 나가기 · 승계 · 해산 · 방 만들기 · 랜덤 참여 모듈(room/room-entry.js — 앱 FSD 33번 · 0.13 방 포트 하나) ═══════════════
   모듈 모양 · 입장 흐름(가짜 방 포트 · 가짜 Presence 위에서 실제로 굴린다)을 본다.
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(CHANNEL_NAMES · ROOM_PREFIX · _mockRoomAllowed · _srFmtDate · doLeaveRoom · makeMockProvider · refreshInviteUI · startRoom · syncFriendSeats · onRoomChanged · onRoomJoined · onRoomReconnecting · isRoomCode · joinRoom · doCreateRoomInChannel · _myRoomLicensed)
   ・(옛 2절 app.js 연결 · html 순서 글자 검사는 걷었다 · #1221 3단계 · smoke.js · sim-global-names · sim-dep-cycles 가 본다)
   ・3절: mutation test · 모듈을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] app.js · desk-companion-prototype.html · room-entry.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
globalThis.TwPersonName = require([__dirname, process.cwd()].flatMap(d => ['person-name.js', 'parts/shared/person-name.js', 'app/parts/shared/person-name.js'].map(p => require('path').join(d, p))).find(p => require('fs').existsSync(p)));   // 🏷️ 모듈이 부르는 이름 그리기(이름 없음 → «이름 없음») — 진짜 파일
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const SRC = read('app.js'), HTML = read('desk-companion-prototype.html');
if(!SRC || !HTML){ say('  ? 원본 못 찾음 — app.js · desk-companion-prototype.html'); process.exit(2); }
const MOD = ["room-entry.js","parts/room/room-entry.js","app/parts/room/room-entry.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — room-entry.js'); process.exit(2); }
/* 🛰 네트워크 준비 기다리기(shared/net-ready.js — 모듈이 TwNetReady.whenNetReady 를 부른다) — 가짜 window 위에 진짜 파일을 먼저 싣는다 */
const NET = ["net-ready.js","parts/shared/net-ready.js","app/parts/shared/net-ready.js"].map(read).find(Boolean);
if(!NET){ say('  ? 원본 못 찾음 — net-ready.js'); process.exit(2); }
/* 🪑 줄 배치 규칙(room/seat-sync-diff.js — 모듈이 만들 때 TwSeatSyncDiff 를 받는다) — 같은 방법으로 먼저 싣는다 */
const SSD = ["seat-sync-diff.js","parts/room/seat-sync-diff.js","app/parts/room/seat-sync-diff.js"].map(read).find(Boolean);
if(!SSD){ say('  ? 원본 못 찾음 — seat-sync-diff.js'); process.exit(2); }
const NET_PRE = NET + '\nvar TwNetReady = window.TwNetReady;\n' + SSD + '\nvar TwSeatSyncDiff = window.TwSeatSyncDiff;\n';

const FN_DEPS = ["_chatNotifyIncoming","_clearHiddenSeats","_demojiNotifyIncoming","_pokeFresh","_rcStore","_refreshChatMembers","applyCharToSeat","applyEquippedPartsToSeat","createSeat","deserializeDefFromNetwork","layoutSeats","maxPeople","myCode","myExpCells","mySecretRoom","paintRoomInfo","pruneSeatPartsAgainstDef","refitSeatAfterParts","removeSeatLabels","renderSeatTabs","retryDefAfter","serializeDefForNetwork","showChatBubble","spawnFloater","toast","triggerPet","updateMyStatusChipPosition"];
const VAL_DEPS = ["listen","roomEntryAccountStore","FLOATER_BURST","Presence","chatUiMod","rideBenchMod","roomRt","roomSettings","roomState","scene","seats","settingsMod","slots","tricksMod","twNav","runCost","roomPw","roomPwUi"];
const GET_DEPS = ["EXP_CELLS","awayPicMod","curSlot","focusLevelMod","isAdmin","isPremium","officeMode","myCode"];
const SET_DEPS = [];
const EXPORTS = ["doCreateRoomInChannel","_myRoomLicensed","CHANNEL_NAMES","ROOM_PREFIX","_mockRoomAllowed","_srFmtDate","doLeaveRoom","switchSecretRoom","dropFilledCode","makeMockProvider","refreshInviteUI","startRoom","syncFriendSeats","onRoomChanged","onRoomJoined","onRoomReconnecting","isRoomCode","secretCodeFrom","joinRoom","joinRoomWith"];

/* 아무 이름 · 아무 부름이나 받아 주는 가짜 — 만들 때 하는 일(버튼 연결 · 저장값 읽기)이 던지지 않는지만 본다.
   then 도 받는다 — 만들 때 부르는 서버 요청(.then 잇기)이 던지지 않게(풀리지는 않는다) */
function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? (() => P) : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true });
  return P;
}
function build(src, o){
  o = o || {};
  const any = anything();
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  SET_DEPS.forEach(n => { deps['set' + n.replace(/^_+/, '').replace(/^./, c => c.toUpperCase())] = () => {}; });
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  if(o.firebaseAPI) win.firebaseAPI = o.firebaseAPI;   // 모듈은 window.firebaseAPI 로 부른다
  if(o.companion) win.companion = o.companion;
  if(o.deps) Object.assign(deps, o.deps);
  if(o.win) Object.assign(win, o.win);
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module',
    NET_PRE + src + '\nreturn window.TwRoomEntry;')(win, o.document || any, ls, any, o.firebaseAPI || any, o.companion || any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  return api.createRoomEntry(deps);
}

function judgeAll(mod, app, html){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let out = null, err = null;
  try{ out = build(mod); }catch(e){ err = e; }
  t(!err && out && typeof out === 'object', '만들 때 던지지 않는다' + (err ? ' — ' + String(err.message || err).slice(0, 80) : ''));
  t(out && EXPORTS.every(n => n in out) && Object.keys(out).length === EXPORTS.length, '내놓는 이름 ' + EXPORTS.length + '개' + (EXPORTS.length ? ' — ' + EXPORTS.join(' · ') : ''));
  return r;
}

/* 방 창(refreshInviteUI)이 부르는 firebaseAPI 이름들 · 내 시크릿룸 판정(deps.mySecretRoom)을 물은 횟수 */
function callsWith(src, uid){
  const any = anything(), calls = [];
  const fa = new Proxy({}, { get: (t, k) => new Proxy(function(){}, { apply: () => { calls.push(String(k)); return any; }, get: () => any }) });   // chatHistory.bindChannel 같은 칸도 받는다
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  SET_DEPS.forEach(n => { deps['set' + n.replace(/^_+/, '').replace(/^./, c => c.toUpperCase())] = () => {}; });
  deps.myCode = () => uid;
  let asked = 0;
  deps.mySecretRoom = () => { asked++; return Promise.resolve(null); };
  const win = new Proxy({ firebaseAPI: fa }, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const ls = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module',
    NET_PRE + src + '\nreturn window.TwRoomEntry;')(win, any, ls, any, fa, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  try{ api.createRoomEntry(deps).refreshInviteUI(); }catch(_){}
  return { calls, asked };
}
/* 🪑 남이 내 벤치에 앉음 · 🐾 내 머리에 올라탐 — 남이 보낸 seatedOn.host · ridingOn(userCode)을 «내 코드»(방 서버의 myCode)와 견줘 내 좌석에 잇는다 */
function benchRide(src, mine){
  const any = anything(), calls = [];
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  deps.maxPeople = () => 10;
  deps.myCode = () => mine;
  deps.runCost = { timed: (n, f) => f };   // 좌석 맞춤 시간 재기(runCost) — 시험에서는 그대로 부른다
  const me = { isMe: true, bench: {}, group: {} };
  const other = { remote: true, friendId: 'f1', friendUserId: 'uB', group: {} };
  deps.seats = [me, other];
  deps.rideBenchMod = { mountBench: (s, h, slot) => { calls.push('bench:' + (h === me ? 'me' : 'x') + ':' + slot); }, unmountBench(){ calls.push('unbench'); },
    mountRide: (s, t) => { calls.push('ride:' + (t === me ? 'me' : 'x')); }, unmountRide(){}, _rideIsAbove: () => false, restoreInteractionDesk(){} };
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'ChatTabs' ? undefined : any, set: (t, k, v) => { t[k] = v; return true; } });
  const ls = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'console',
    NET_PRE + src + '\nreturn window.TwRoomEntry;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, { warn(){}, log(){} });
  api.createRoomEntry(deps).syncFriendSeats({ f1: { userId: 'uB', def: {}, seatedOn: { host: 'ME-CODE', slot: 1 }, ridingOn: 'ME-CODE' } });
  return calls.join();
}
const judgeBench = (src) => { try{ return benchRide(src, 'ME-CODE') === 'ride:me,bench:me:1' && benchRide(src, 'OTHER') === ''; }catch(_){ return false; } };
/* 내 시크릿룸은 provider(room-lobby-provider.js — 내 코드 없음 · 소유 · 만료 판정) 한 곳에 묻는다 — 방 창이 따로 읽지 않는다 */
/* 모달이 열린 채 방을 나오면 로비에 한 번 알린다(NAV.ROOM_LOBBY) — 방 안 → 밖으로 바뀐 순간만 */
function leaveSignals(src){
  const any = anything(), went = [];
  let inRoom = true;
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  deps.mySecretRoom = () => Promise.resolve(null);
  deps.Presence = new Proxy({}, { get: (t, k) => k === 'active' ? () => inRoom : any });
  deps.twNav = { NAV: { ROOM_LOBBY: 'roomLobby', LEAVE_ROOM: 'leaveRoom' }, on: () => {}, go: (n) => { went.push(n); } };
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const ls = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  // 갈아타기 중 깃발을 시험에서만 바꾸려고 내놓는 이름에 하나 더한다(모듈 원본은 그대로)
  const src2 = src.replace('return {\n  doCreateRoomInChannel,', 'return {\n  __setHop: (v)=>{ _hoppingRoom = v; },\n  doCreateRoomInChannel,');
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module',
    NET_PRE + src2 + '\nreturn window.TwRoomEntry;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  const m = api.createRoomEntry(deps);
  const n = () => went.filter(x => x === 'roomLobby').length;
  const step = (room, hop) => { inRoom = room; if(hop !== undefined) m.__setHop(hop); m.refreshInviteUI(); return n(); };
  const plain = [step(false), step(true), step(true), step(false), step(false)].join();
  // 갈아타기 성공: 안 → (갈아타는 중 밖) → 새 방 안 → finally(안) — 알림 없음
  went.length = 0; step(true, false);
  const hopOk = [step(false, true), step(true, true), step(true, false)].join();
  // 갈아타기 실패: 안 → (갈아타는 중 밖) → finally(밖) — 그때 한 번
  went.length = 0; step(true, false);
  const hopFail = [step(false, true), step(false, false)].join();
  return plain + '|' + hopOk + '|' + hopFail;
}
const judgeLeave = (src) => { try{ return leaveSignals(src).split('|')[0] === '0,0,0,1,1'; }catch(_){ return false; } };
const judgeHop = (src) => { try{ const r = leaveSignals(src).split('|'); return r[1] === '0,0,0' && r[2] === '0,1'; }catch(_){ return false; } };
const judgeSecret = (src) => { const r = callsWith(src, 'ME'); return !r.calls.includes('getMySecretRoom') && !r.calls.includes('getSecretRoomPub') && r.asked === 1; };

const rows = judgeAll(MOD, SRC, HTML);
rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1. 만들 때'); chk(ok, msg); });
/* 🪟 방 안 화면 — 모달 폭을 좁히는 표시(#inviteModal.in-room)와 맨 아래 [닫기] 를 가짜 DOM 위에서 굴린다 */
function inRoomWindow(src){
  const any = anything();
  let inRoom = false;
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  deps.mySecretRoom = () => Promise.resolve(null);
  deps.Presence = new Proxy({}, { get: (t, k) => k === 'active' ? () => inRoom : k === 'roomCode' ? () => 'SCRT-AB12' : any });
  const els = {};
  const elOf = (id) => els[id] || (els[id] = new Proxy({ id, style: {}, cls: new Set(), clicks: 0,
    classList: { toggle(c, on){ on ? els[id].cls.add(c) : els[id].cls.delete(c); }, add(c){ els[id].cls.add(c); }, remove(c){ els[id].cls.delete(c); }, contains(c){ return els[id].cls.has(c); } },
    click(){ this.clicks++; if(typeof this.onclick === 'function') this.onclick(); } }, { get: (t, k) => (k in t ? t[k] : any), set: (t, k, v) => { t[k] = v; return true; } }));
  const doc = new Proxy({ getElementById: elOf }, { get: (t, k) => (k in t ? t[k] : any) });
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const ls = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module',
    NET_PRE + src + '\nreturn window.TwRoomEntry;')(win, doc, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  const m = api.createRoomEntry(deps);
  const modal = elOf('inviteModal'), ov = elOf('inviteOverlay');
  const at = (room) => { inRoom = room; m.refreshInviteUI(); return modal.cls.has('in-room'); };
  const out = [at(false), at(true), at(false)].join();
  inRoom = true; m.refreshInviteUI(); const lbl = [elOf('inviteRoomLbl').textContent, elOf('fsInviteRoomLbl').textContent];
  const box = elOf('fsInviteSecretCode'); box.value = 'AB12'; m.dropFilledCode('SCRT-AB12'); lbl.push('[' + box.value + ']'); box.value = 'QQ11'; m.dropFilledCode('SCRT-AB12'); lbl.push(box.value);
  ov.cls.add('on');
  elOf('inviteCloseBtn').onclick();
  return out + '|' + (ov.cls.has('on') ? 'open' : 'closed') + '|' + elOf('inviteClose').clicks + '|' + lbl.join();
}
{
  let got = '';
  try{ got = inRoomWindow(MOD); }catch(e){ got = 'threw ' + String(e && e.message || e).slice(0, 80); }
  say('── 2-1. 방 안 화면 — 좁은 창 · [닫기]');
  chk(got.split('|')[0] === 'false,true,false', '★ 방 안이면 모달에 in-room 표시(좁은 폭) · 방 밖(로비)이면 뗀다 — ' + got);
  chk(got.split('|')[1] === 'closed' && got.split('|')[2] === '1', '★ 맨 아래 [닫기] 는 제목줄 ✕ 와 같은 한 길로 모달을 닫는다');
  chk(got.split('|')[3] === 'SCRT-AB12,SCRT-AB12,[],QQ11', '★ «연결된 방» 두 곳에 들어온 코드 · 코드 칸의 옛 코드만 비운다');
  let b1 = ''; try{ b1 = inRoomWindow(MOD.replace("document.getElementById('inviteModal').classList.toggle('in-room', on);", '')); }catch(_){ b1 = 'threw'; }
  chk(b1.split('|')[0] !== 'false,true,false', '  표시 줄을 빼면 위 판정이 빨강');
}
say('── 2-2. 내 시크릿룸 — 판정 한 곳');
chk(judgeBench(MOD), '★ 남이 내 벤치에 앉음 · 내 머리에 올라탐 — 남이 보낸 host · ridingOn 을 내 코드(myCode)와 견줘 내 좌석에 잇는다 · 내 코드가 아니면 잇지 않는다');
chk(judgeSecret(MOD), 'F1 시크릿룸 칸은 provider 의 mySecretRoom 에 한 번 묻는다 · firebaseAPI 를 직접 읽지 않는다');
chk(judgeLeave(MOD), '★ 방 안 → 밖으로 바뀐 순간에만 로비에 알린다(NAV.ROOM_LOBBY) — 처음 · 계속 밖 · 계속 안은 안 알림');
chk(judgeHop(MOD), '★ 방 갈아타기 — 새 방에 들어가면 알림 0 · 실패해 밖에 남으면 그때 한 번');
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
{
  const m2 = MOD.replace('Promise.resolve(mySecretRoom()).then(', "firebaseAPI.getMySecretRoom(getMyUserId()); Promise.resolve(mySecretRoom()).then(");
  chk(m2 !== MOD && !judgeSecret(m2), '방 창이 시크릿룸을 따로 읽으면 — 판정 한 곳이 빨강');
  const m3 = MOD.replace('const left = !_hoppingRoom && _wasInRoom && !on;', 'const left = !on;');
  chk(m3 !== MOD && !judgeLeave(m3), '나온 순간이 아니라 밖일 때마다 알리면 — 로비 알림 판정이 빨강');
  const m4 = MOD.replace('const left = !_hoppingRoom && _wasInRoom && !on;', 'const left = _wasInRoom && !on;').replace('if(!_hoppingRoom) _wasInRoom = on;', '_wasInRoom = on;');
  chk(m4 !== MOD && !judgeHop(m4), '갈아타는 중을 안 거르면 — 갈아타기 판정이 빨강');
}
/* 입장 흐름 — 가짜 방 포트(roomRt) · 가짜 Presence 위에서 startRoom · 만들기 · 랜덤을 실제로 굴린다 */
const RS = (() => { const src = ["room-settings.js","parts/room/room-settings.js","app/parts/room/room-settings.js"].map(read).find(Boolean); const w = {}; new Function('window', src)(w); return w.TwRoomSettings; })();
/* 🎧 같이 듣기 스위치 한 벌(listen-model.js) — 지금 원본은 꺼져 있다(LM_OFF). 켠 글(LM_ON)로도 굴려 다시 켰을 때의 흐름을 같이 지킨다 */
const LM_SRC = ["listen-model.js","parts/room/listen-model.js","app/parts/room/listen-model.js"].map(read).find(Boolean);
const lmOf = (src) => { const w = {}; new Function('window', src)(w); return w.TwListenModel; };
const LM_OFF = lmOf(LM_SRC), LM_ON = lmOf(LM_SRC.replace('const ENABLED = false;', 'const ENABLED = true;'));
/* 🔒 잠긴 방 입장 규칙(room-pw.js — 진짜 파일) */
const RPW = (() => { const src = ["room-pw.js","parts/room/room-pw.js","app/parts/room/room-pw.js"].map(read).find(Boolean); const w = {}; new Function('window', src)(w); return w.TwRoomPw; })();
const RST = (() => { const src = ["room-state.js","parts/room/room-state.js","app/parts/room/room-state.js"].map(read).find(Boolean); const w = {}; new Function('window', src)(w); return w.TwRoomState; })();
async function flow(src, o){
  const any = anything();
  const log = { starts: [], toasts: [], stops: 0, peeks: [], errs: [], band: [], hooks: null, asks: [], closes: 0, askTok: [], closeTok: [], takeTok: [], rets: [] };
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  let active = false;
  const results = (o.results || []).slice();
  deps.Presence = new Proxy({
    start: async (code, def, cb, opts) => { if(o.throwAt === log.starts.length) throw new Error('start'); log.starts.push({ code, create: opts && opts.provider && opts.provider.create, pw: opts && opts.provider && opts.provider.pw }); const r = results.shift() || { ok: true, others: 1, meta: { channel: 'workingroom' } }; active = !!r.ok; return r; },
    stop: async () => { log.stops++; active = false; },
    active: () => active, roomCode: () => null,
    serverProvider: () => (o.sp ? o.sp(log) : o.srvNow === undefined ? any : { serverNow: () => o.srvNow }),
  }, { get: (t, k) => (k in t ? t[k] : any) });
  deps.roomRt = { makeProvider: (h, po) => { log.hooks = h; return { create: (po && po.create) || null, pw: (po && po.pw) || null }; }, peek: async (c) => { log.peeks.push(c); return o.peek === undefined ? { exists: false, count: 0 } : o.peek; },
    random: async () => (o.random === undefined ? [] : o.random), isReady: () => true, myCode: () => 'u1' };
  deps.mySecretRoom = async () => { if(o.mySecretFail) throw new Error('secret-room read failed'); return o.mySecret || null; };
  deps.toast = (m) => { log.toasts.push(m); };
  const answers = (o.pwAnswers || []).slice();
  deps.roomPw = RPW;
  deps.roomState = RST;   // 🧭 방장 · 시크릿룸 · 라이선스 판정(room-state.js — 진짜 파일)
  deps.roomPwUi = { ask: async (code, view, tok) => { log.asks.push(view.kind + (view.lock ? ':' + view.lock : '')); log.askTok.push(tok); return answers.length ? answers.shift() : null; }, close: (tok) => { log.closes++; log.closeTok.push(tok); }, takeOver: (tok) => { log.takeTok.push(tok); } };
  deps.slots = [{ skin: 1 }]; deps.curSlot = () => 0;
  deps.roomSettings = RS;
  deps.listen = o.listen || LM_OFF;
  deps.maxPeople = () => 10;
  deps.isPremium = () => !!o.premium; deps.isAdmin = () => false;
  deps._rcStore = () => ({ refresh: async () => {}, minRoomVer: () => null, maxPeople: () => 10, roomLimitOf: () => 500, onChange: () => {} });
  const win = new Proxy({ companion: undefined, _deviceSessionLost: false, _pendingRoomChannel: null, _pendingRoomOpen: false }, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.TwErrorCodes = { notify: (c) => log.errs.push(c) };
  const ls = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'addEventListener', 'removeEventListener', 'module',
    NET_PRE + src + '\nreturn window.TwRoomEntry;')(win, any, ls, any, any, undefined, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  const m = api.createRoomEntry(deps);
  if(m.onRoomReconnecting) m.onRoomReconnecting((on) => { log.band.push(on); });
  await o.run(m);
  for(let k = 0; k < 10; k++) await Promise.resolve();
  return { log, win };
}
const flowRows = async (src) => {
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  try{
    let f = await flow(src, { run: (m) => m.startRoom('WORK-AB12') });
    t(f.log.starts.length === 1 && f.log.starts[0].create === null && f.log.toasts.includes('방에 연결됐어요: WORK-AB12'), '코드로 들어가기 — create 없이 · 들어가면 «연결됐어요»');
    f = await flow(src, { results: [{ ok: false, code: 'channelFull' }], run: (m) => m.startRoom('WORK-AB12') });
    t(/워킹룸이 지금 꽉 찼어요/.test(f.log.toasts.join()) && f.win._pendingRoomChannel === null, '서버 channelFull → 꽉 찼다는 안내 · 만들기 표시를 지운다');
    f = await flow(src, { results: [{ ok: false, code: 'timeout' }], run: (m) => m.startRoom('WORK-AB12') });
    t(f.log.errs.includes('E-ROOM-08') && !f.log.toasts.some(m => /연결하지 못했어요/.test(m)), '못 붙음(timeout 등) → 오류 번호 E-ROOM-08(문구 토스트 아님 — D8)');
    f = await flow(src, { results: [{ ok: true, others: 0, meta: { channel: 'togetherroom' } }, { ok: true, others: 0, meta: { channel: 'togetherroom' } }], run: (m) => m.startRoom('WORK-AB12') });
    t(f.log.stops === 1 && f.log.starts.map(x => x.code).join() === 'WORK-AB12,PLAY-AB12', '★ 빈 방이 투게더룸으로 열렸는데 접두어가 WORK- 면 PLAY- 로 옮겨 연다(한 번만)');
    t(!f.log.toasts.some(x => /라이선스가 없어/.test(x)) && f.log.toasts[f.log.toasts.length - 1] === '방에 연결됐어요: PLAY-AB12', '  WORK- → PLAY- 로 옮길 때는 라이선스 안내를 띄우지 않는다(보통 «연결됐어요»)');
    f = await flow(src, { results: [{ ok: true, others: 0, meta: { channel: 'workingroom' } }, { ok: true, others: 0, meta: { channel: 'workingroom' } }], run: (m) => m.startRoom('PLAY-AB12') });
    t(f.log.stops === 1 && f.log.starts.map(x => x.code).join() === 'PLAY-AB12,WORK-AB12' && f.log.toasts[f.log.toasts.length - 1] === '라이선스가 없어 워킹룸으로 열었어요: WORK-AB12' && !f.log.toasts.some(x => /방에 연결됐어요/.test(x)), '★ 미보유자가 빈 PLAY- 를 열어 서버가 워킹룸으로 열면 WORK- 로 옮기고, 들어간 뒤 «라이선스가 없어 워킹룸으로 열었어요» 가 마지막 안내(#1258)');
    f = await flow(src, { results: [{ ok: true, others: 0, meta: { channel: 'workingroom' } }, { ok: false, code: 'channelFull' }], run: (m) => m.startRoom('PLAY-AB12') });
    t(!f.log.toasts.some(x => /라이선스가 없어/.test(x)) && /워킹룸이 지금 꽉 찼어요/.test(f.log.toasts.join()), '  옮긴 방에 못 들어가면 라이선스 안내는 없고 실패만 알린다');
    f = await flow(src, { results: [{ ok: true, others: 0, meta: { channel: 'workingroom' } }, { ok: true, others: 2, meta: { channel: 'workingroom' } }], run: (m) => m.startRoom('PLAY-AB12') });
    t(f.log.toasts[f.log.toasts.length - 1] === '방에 연결됐어요: WORK-AB12', '  옮긴 WORK- 에 이미 사람이 있으면(새로 연 것이 아님) 보통 «연결됐어요»');
    f = await flow(src, { results: [{ ok: true, others: 0, meta: { channel: 'workingroom' } }, { ok: true, others: 0, meta: { channel: 'workingroom' } }], run: (m) => m.startRoom('COZY-AB12') });
    t(f.log.starts.map(x => x.code).join() === 'COZY-AB12,WORK-AB12' && !f.log.toasts.some(x => /라이선스가 없어/.test(x)) && f.log.toasts[f.log.toasts.length - 1] === '방에 연결됐어요: WORK-AB12', '  옛 COZY- 빈 방은 자격대로 옮기고 라이선스 안내는 없다');
    f = await flow(src, { results: [{ ok: true, others: 0, meta: { channel: 'workingroom' } }], run: (m) => m.startRoom('WORK-AB12') });
    t(f.log.stops === 0 && f.log.starts.map(x => x.code).join() === 'WORK-AB12', '★ 빈 WORK- 를 서버가 워킹룸으로 열면 옮기지 않는다(적은 접두어 그대로)');
    /* 🎧 스위치 끔(지금) — 옛 판 앱이 만든 같이 듣기 방은 들어온 답의 meta 로 보고 바로 나온다 */
    { const w0 = console.warn; console.warn = () => {};
      f = await flow(src, { results: [{ ok: true, others: 2, meta: { channel: 'workingroom', music: true } }], run: (m) => m.startRoom('WORK-AB12') }); console.warn = w0; }
    t(f.log.starts.length === 1 && f.log.stops === 1 && f.log.toasts.includes(LM_OFF.BLOCKED_TEXT) && !f.log.toasts.some(x => /방에 연결됐어요/.test(x)) && f.win._roomMetaCache === null,
      '★ 스위치 끔 — 같이 듣기 방이면 바로 나오고(stop 1 · meta 사본 비움) 안내 · «연결됐어요» 는 안 띄운다');
    f = await flow(src, { results: [{ ok: true, others: 2, meta: { channel: 'workingroom', music: false } }], run: (m) => m.startRoom('WORK-AB12') });
    t(f.log.stops === 0 && f.log.toasts.includes('방에 연결됐어요: WORK-AB12'), '  스위치 끔 — 보통 방은 그대로 들어간다');
    f = await flow(src, { listen: LM_ON, results: [{ ok: true, others: 2, meta: { channel: 'workingroom', music: true } }], run: (m) => m.startRoom('WORK-AB12') });
    t(f.log.stops === 0 && f.log.toasts.includes('방에 연결됐어요: WORK-AB12'), '  스위치 켬 — 같이 듣기 방에도 들어간다(다시 켰을 때)');
    f = await flow(src, { listen: LM_ON, run: (m) => m.doCreateRoomInChannel('togetherroom', { title: '수다', max: 4, open: true, music: true }) });
    const c = f.log.starts[0] && f.log.starts[0].create;
    t(f.log.starts.length === 1 && /^PLAY-[A-Z0-9]{4}$/.test(f.log.starts[0].code) && JSON.stringify(c) === '{"channel":"togetherroom","open":true,"title":"수다","max":4,"music":true}', '★ 만들기 → PLAY- 코드 · join.create 에 고른 값');
    t(f.win._pendingRoomChannel === null && f.win._pendingRoomOpen === false, '  들어간 뒤 만들기 표시를 비운다');
    /* 🔒 만들기 창이 고른 비밀번호 — join create 에 실어 만들 때 바로 잠근다 · 들어온 meta 에 locked 가 없으면 E-ROOM-13 */
    const spOk = (lg) => ({ setMeta: async (x) => { (lg.metas = lg.metas || []).push(x); return { ok: true }; } });
    const lockedNew = [{ ok: true, others: 0, meta: { channel: 'workingroom', locked: true } }];
    f = await flow(src, { sp: spOk, results: lockedNew, run: (m) => m.doCreateRoomInChannel('workingroom', { title: '', open: true, pw: '0420' }) });
    t(f.log.starts.length === 1 && f.log.starts[0].create && f.log.starts[0].create.pw === '0420' && f.log.starts[0].pw === null && !f.log.metas && !f.log.errs.length,
      '★ 🔒 만들기 + 비밀번호 → join.create.pw 에 싣는다(입장 pw 아님 · 들어간 뒤 meta 로 따로 걸지 않는다)');
    f = await flow(src, { sp: spOk, run: (m) => m.doCreateRoomInChannel('workingroom', { title: '', open: true }) });
    t(!('pw' in (f.log.starts[0].create || {})) && !f.log.errs.length, '  비밀번호를 안 고르면 create 에 pw 가 없다');
    f = await flow(src, { sp: spOk, results: [{ ok: true, others: 0, meta: { channel: 'workingroom' } }], run: (m) => m.doCreateRoomInChannel('workingroom', { title: '', open: true, pw: '0420' }) });
    t(f.log.errs.join() === 'E-ROOM-13' && f.log.toasts.some((x) => /방에 연결됐어요/.test(x)) && !f.log.metas, '★ 들어온 meta 에 locked 가 없으면(서버가 안 걸었다) E-ROOM-13 — 방에는 들어가 있다(방 설정에서 다시 건다)');
    f = await flow(src, { sp: spOk, results: [{ ok: true, others: 2, meta: { channel: 'workingroom' } }], run: (m) => m.doCreateRoomInChannel('workingroom', { title: '', open: true, pw: '0420' }) });
    t(!f.log.errs.length, '  코드가 겹쳐 남의 방에 들어갔으면(others) 알리지 않는다 — create 가 안 쓰였다');
    f = await flow(src, { sp: spOk, results: [{ ok: false, code: 'channelFull' }], run: (m) => m.doCreateRoomInChannel('workingroom', { title: '', open: true, pw: '0420' }) });
    t(!f.log.errs.includes('E-ROOM-13'), '  못 들어갔으면 E-ROOM-13 이 아니다');
    f = await flow(src, { mySecret: { code: 'SCRT-AB12', name: 'x', expiresAt: null }, run: (m) => m.startRoom('SCRT-AB12') });
    t(f.log.peeks.length === 0 && JSON.stringify(f.log.starts[0].create) === '{"channel":"togetherroom","music":false}', '★ R2 — 내 시크릿룸이면 방 인원을 묻지(peek) 않고 주인이 create { togetherroom · music } 를 늘 싣는다');
    f = await flow(src, { mySecret: { code: 'SCRT-AB12' }, peek: { exists: true, count: 2 }, run: (m) => m.startRoom('SCRT-AB12') });
    t(f.log.peeks.length === 0 && JSON.stringify(f.log.starts[0].create) === '{"channel":"togetherroom","music":false}', '  이미 사람이 있어도 같다 — 서버가 방이 있으면 create 를 안 본다(듣던 곡은 지워지지 않는다)');
    f = await flow(src, { mySecret: { code: 'SCRT-ZZZZ' }, run: (m) => m.startRoom('SCRT-AB12') });
    t(f.log.peeks.length === 0 && f.log.starts[0].create === null, '  남의 시크릿룸이면 들여다보지 않고 create 없이(입장 판정은 서버)');
    f = await flow(src, { results: [{ ok: false, code: 'secretClosed' }], run: (m) => m.startRoom('SCRT-AB12') });
    t(f.log.toasts.includes('없는 시크릿룸이거나 이용 기간이 끝났어요'), '  서버 secretClosed → 안내');
    /* ★ 내 방인지 읽다 실패 — «내 방 아님» 으로 바꿔 손님으로 들어가지 않고, 오류 번호를 알리고 입장을 멈춘다 */
    { const w0 = console.warn; let warned = 0; console.warn = () => { warned++; };
      f = await flow(src, { mySecretFail: true, run: (m) => m.startRoom('SCRT-AB12') }); console.warn = w0;
      t(f.log.starts.length === 0 && f.log.errs.join() === 'E-ROOM-08' && warned >= 1, '★ 내 시크릿룸 읽기가 실패하면 입장을 멈춘다(start 0) · E-ROOM-08 · console.warn — 손님으로 들어가지 않는다'); }
    f = await flow(src, { mySecretFail: true, run: (m) => m.switchSecretRoom(async () => ({ code: 'SCRT-ZZ99', expiresAt: null }), async () => {}) });
    t(f.log.errs.length === 0 && f.log.starts.length === 1 && f.log.starts[0].code === 'SCRT-ZZ99' && JSON.stringify(f.log.starts[0].create) === '{"channel":"togetherroom","music":false}', '★ 시크릿룸 코드를 바꾼 뒤엔 내 시크릿룸을 다시 읽지 않고 주인으로 들어간다(license 알림이 읽기를 버려도)');
    f = await flow(src, { mySecret: null, run: (m) => m.startRoom('SCRT-AB12') });
    t(f.log.starts.length === 1 && f.log.errs.length === 0, '  진짜 «내 방 없음»(null)은 그대로 손님으로 들어간다(입장 판정은 서버)');
    /* 🔒 잠긴 방 — 서버가 물으면 창에서 받아 pw 를 실어 다시 들어간다 · 창은 입장이 끝날 때 닫는다 */
    f = await flow(src, { results: [{ ok: false, code: 'pwRequired' }, { ok: true, others: 2, meta: { channel: 'togetherroom' } }], pwAnswers: ['0427'], run: (m) => m.startRoom('PLAY-AB12') });
    t(f.log.starts.length === 2 && f.log.starts[0].pw === null && f.log.starts[1].pw === '0427' && f.log.asks.join() === 'ask' && f.log.closes >= 1 && f.log.toasts.includes('방에 연결됐어요: PLAY-AB12'), '🔒 pwRequired → 창 → 넣은 4자리를 실어 다시 입장 · 들어가면 창을 닫는다');
    f = await flow(src, { results: [{ ok: false, code: 'pwRequired' }, { ok: false, code: 'pwWrong', left: 2 }, { ok: true, others: 2, meta: { channel: 'togetherroom' } }], pwAnswers: ['1111', '0427'], run: (m) => m.startRoom('PLAY-AB12') });
    t(f.log.starts.length === 3 && f.log.starts[2].pw === '0427' && f.log.asks.join() === 'ask,wrong', '  틀리면 같은 창에서 다시 받는다(틀림 모양)');
    f = await flow(src, { results: [{ ok: false, code: 'pwRequired' }, { ok: false, code: 'pwWrong', left: 0, until: 0, lock: 'room' }], pwAnswers: ['1111', null], run: (m) => m.startRoom('PLAY-AB12') });
    t(f.log.starts.length === 2 && f.log.asks.join() === 'ask,locked:room' && f.log.errs.length === 0 && f.log.toasts.length === 0 && f.log.closes >= 1, '  방 전체 막힘 → 막힘 모양 · 닫으면 안내 · 오류 번호 없이 멈춘다');
    f = await flow(src, { results: [{ ok: false, code: 'pwRequired' }], pwAnswers: [null], run: (m) => m.startRoom('PLAY-AB12') });
    t(f.log.starts.length === 1 && f.log.errs.length === 0 && f.log.toasts.length === 0 && f.log.closes >= 1, '  취소하면 다시 들어가지 않는다(오류 번호 없음)');
    f = await flow(src, { results: [{ ok: false, code: 'pwRequired' }, { ok: false, code: 'full' }], pwAnswers: ['0427'], run: (m) => m.startRoom('PLAY-AB12') });
    t(f.log.starts.length === 2 && f.log.closes >= 1 && /가득 찼어요/.test(f.log.toasts.join()), '  맞았는데 꽉 찼으면 창을 닫고 «가득 찼어요» 안내');
    const g = await flow(src, { results: [{ ok: false, code: 'pwRequired' }, { ok: false, code: 'pwRequired' }], pwAnswers: [null, null], run: async (m) => { await m.startRoom('PLAY-AB12'); await m.startRoom('PLAY-CD34'); } });
    const [ta, tb] = g.log.askTok;
    t(ta && tb && ta !== tb && g.log.closeTok.length === 2 && g.log.closeTok[0] === ta && g.log.closeTok[1] === tb, '  ★ 입장마다 창 주인 표가 따로 · 닫을 땐 자기 표로(겹친 입장이 남의 창을 닫지 않게)');
    let threw = false;
    const h = await flow(src, { results: [{ ok: false, code: 'pwRequired' }], pwAnswers: ['0427'], throwAt: 1, run: (m) => m.startRoom('PLAY-AB12').catch(() => { threw = true; }) });
    t(threw && h.log.closeTok.length === 1 && h.log.closeTok[0] === h.log.askTok[0], '  다시 입장이 던져도 창을 닫는다(칸이 꺼진 채 남지 않게)');
    t(g.log.takeTok.length === 2 && g.log.takeTok[0] === ta && g.log.takeTok[1] === tb, '  ★ 입장이 시작되면 자기 표로 창을 가져간다(떠 있던 남의 창은 닫히고 그 입장은 멈춤)');
    /* 코드를 받는 사이 초대 수락 · 놀러 가기(깃발을 안 거치는 startRoom)가 시작됨 */
    let cur = null;
    const late = await flow(src, { run: async (m) => { let give; const p = m.joinRoomWith(() => new Promise((res) => { give = res; })); await m.startRoom('PLAY-IN22'); give('SCRT-AB12'); cur = await p; } });
    t(late.log.starts.map(x => x.code).join() === 'PLAY-IN22' && late.log.stops === 0 && cur === false, '★ 🔑 코드를 받는 사이 다른 방에 들어갔으면 늦게 온 코드를 버린다(그 방에 남는다)');
    const alone = await flow(src, { run: async (m) => { cur = await m.joinRoomWith(async () => 'SCRT-AB12'); } });
    t(alone.log.starts.map(x => x.code).join() === 'SCRT-AB12' && cur === true, '  겹친 입장이 없으면 받은 코드로 들어간다');
    let rets = [];
    await flow(src, { results: [{ ok: false, code: 'pwRequired' }, { ok: true, others: 2, meta: { channel: 'togetherroom' } }], pwAnswers: [null], run: async (m) => { rets = [await m.startRoom('PLAY-AB12'), await m.startRoom('PLAY-AB12')]; } });
    t(rets[0] && rets[0].pwCancelled === true && rets[1] === undefined, '  ★ 비밀번호 창에서 멈추면 { pwCancelled } 를 돌려준다(초대 수락이 초대를 남김) · 들어가면 없음');
    /* 🛰 방 안 «다시 연결 중» — 켜진 동안 띠(rt-status-ui roomReconnecting)를 계속 둔다 · 다시 붙으면 걷고 토스트 · 방을 놓으면 걷기만(오너 결정 12-22) */
    {
    f = await flow(src, { run: async (m) => { await m.startRoom('WORK-AB12'); } });
    const h = f.log.hooks || {}, n0 = f.log.toasts.length;
    if(h.onReconnecting) h.onReconnecting(true);
    t(f.log.band.join() === 'true' && f.log.toasts.length === n0, '★ 방 안 다시 연결 중(onReconnecting true) → 띠 켬(roomReconnecting true) · 몇 초 뒤 사라지는 토스트가 아니다');
    if(h.onReconnecting) h.onReconnecting(false);
    t(f.log.band.join() === 'true,false' && f.log.toasts[f.log.toasts.length - 1] === '서버에 다시 연결됐어요', '  다시 붙음(false) → 띠 걷고 토스트 «서버에 다시 연결됐어요»');
    if(h.onReconnecting) h.onReconnecting(true);
    const n1 = f.log.toasts.length;
    if(h.onLeft) h.onLeft('WORK-AB12');
    t(f.log.band.join() === 'true,false,true,false' && f.log.toasts.length === n1, '★ 방을 놓음(나가기 · 방 잃음 · 로그아웃 — onLeft) → 띠를 걷는다 · «다시 연결됐어요» 는 안 띄운다');
    }
  }catch(e){ t(false, '흐름이 던짐 — ' + String(e && e.message || e).slice(0, 120)); }
  return r;
};
/* 랜덤 참여 — doJoinRandomRoom 을 떼어 굴린다(못 물음 null · 없음 [] · 있음) */
const randomRows = async (src) => {
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const a = src.indexOf('async function doJoinRandomRoom(){'), b = src.indexOf('\n}\n', a) + 2;
  const run = async (list) => {
    const log = { toasts: [], starts: [], errs: [] };
    const f = new Function('_randomRooms', 'toast', 'startRoom', 'TwErrorCodes', src.slice(a, b) + '\nreturn doJoinRandomRoom;')(
      async () => list, (m) => log.toasts.push(m), (c) => log.starts.push(c), { notify: (c) => log.errs.push(c) });
    await f();
    return log;
  };
  const n = await run(null), e = await run([]), y = await run(['WORK-AAAA', 'WORK-BBBB']);
  t(a > 0 && n.errs.join() === 'E-ROOM-01' && !n.starts.length, '랜덤 참여 — 못 물으면 E-ROOM-01(빈 목록과 다르게)');
  t(e.toasts.length === 1 && /참여할 수 있는 방이 없어요/.test(e.toasts[0]) && !e.starts.length, '  없으면 «방을 만들어 보세요»');
  t(y.starts.join() === 'WORK-AAAA', '  있으면 서버가 고른 첫 방으로(따로 정원을 확인하지 않는다)');
  return r;
};
globalThis.__rsCheck = (async () => {
  const F = await flowRows(MOD);
  say('── 4. 입장 흐름(가짜 방 포트)');
  F.forEach(([ok, msg]) => chk(ok, msg));
  (await randomRows(MOD)).forEach(([ok, msg]) => chk(ok, msg));
  const broke = await flowRows(MOD.replace("    if(m && (m[1] + '-') !== want){", "    if(false){"));
  chk(broke.some(([ok]) => !ok), 'mutation test: 빈 방 접두어 옮기기를 빼면 입장 흐름이 빨강');
  const brokeT = await flowRows(MOD.replace("? PLAY_TO_WORK_MSG : undefined", "? undefined : undefined"));
  chk(brokeT.some(([ok]) => !ok), 'mutation test: PLAY- → WORK- 안내를 빼면 입장 흐름이 빨강');
  const brokeT2 = await flowRows(MOD.replace("      await startRoom(want + m[2], (m[1]", "      if(m[1] === 'PLAY') toast(PLAY_TO_WORK_MSG);\n      await startRoom(want + m[2], (m[1]").replace("(movedNotice && !r.others) ? (movedNotice + ': ' + code) : ", ""));
  chk(brokeT2.some(([ok]) => !ok), 'mutation test: 안내를 들어가기 전에 띄우면(«연결됐어요» 가 덮음) 입장 흐름이 빨강');
  const brokeT3 = await flowRows(MOD.replace("(m[1] + '-' === ROOM_PREFIX.togetherroom && want === ROOM_PREFIX.workingroom)", "(want === ROOM_PREFIX.workingroom)"));
  chk(brokeT3.some(([ok]) => !ok), 'mutation test: PLAY- 에서 왔는지 안 보면(옛 COZY- 에도 라이선스 안내) 입장 흐름이 빨강');
  const brokeL = await flowRows(MOD.replace('  if(listen.isBlockedRoom(r.meta)){', '  if(false){'));
  chk(brokeL.some(([ok]) => !ok), '같이 듣기 방 막기를 빼면 — 흐름 판정이 빨강');
  const brokePw = await flowRows(MOD.replace("makeRoomProvider(create, pw) });", "makeRoomProvider(create) });"));
  chk(brokePw.some(([ok]) => !ok), 'mutation test: 🔒 넣은 비밀번호를 다시 입장에 안 실으면 입장 흐름이 빨강');
  const brokePw2 = await flowRows(MOD.replace("    if(!pwView) break;", "    break;"));
  chk(brokePw2.some(([ok]) => !ok), 'mutation test: 🔒 비밀번호 거절을 창 없이 실패로 끝내면 입장 흐름이 빨강');
  const brokePw3 = await flowRows(MOD.replace("  }finally{ roomPwUi.close(pwTurn); }", "  }finally{}"));
  chk(brokePw3.some(([ok]) => !ok), 'mutation test: 🔒 들어간 뒤 창을 안 닫으면 입장 흐름이 빨강');
  const brokePw4 = await flowRows(MOD.replace("  }finally{ roomPwUi.close(pwTurn); }", "  }finally{ roomPwUi.close(); }"));
  chk(brokePw4.some(([ok]) => !ok), 'mutation test: 🔒 주인 표 없이 창을 닫으면(남의 창도 닫힘) 입장 흐름이 빨강');
  const brokePw5 = await flowRows(MOD.replace("  const pwTurn = {};", "  const pwTurn = window;"));
  const brokePw6 = await flowRows(MOD.replace("  roomPwUi.takeOver(pwTurn);\n", ""));
  chk(brokePw6.some(([ok]) => !ok), 'mutation test: 🔒 새 입장이 창을 안 가져가면 입장 흐름이 빨강');
  for(const [from, to, what] of [
    ["  if(createPw && !r.others && !(r.meta && r.meta.locked === true)) TwErrorCodes.notify('E-ROOM-13', 'notLocked');", "", '안 잠긴 채 만들어진 것을 안 알린다'],
    ["  if(createPw && !r.others && !(r.meta && r.meta.locked === true))", "  if(createPw && !(r.meta && r.meta.locked === true))", '남의 방에 들어간 때도 E-ROOM-13'],
    [", pw: (settings && roomPw.isPw(settings.pw)) ? settings.pw : null };", " };", '고른 비밀번호를 안 싣는다'],
  ]){
    const m = MOD.indexOf(from) >= 0 ? await flowRows(MOD.split(from).join(to)) : null;
    chk(!!m && m.some(([ok]) => !ok), 'mutation test: 🔒 ' + what + ' → 입장 흐름이 빨강' + (m ? '' : ' (글 못 찾음)'));
  }
  for(const [from, to, what] of [['if(code && current) await', 'if(code) await', '늦게 온 코드로도 들어감'], ['  _joinSeq += 1;\n', '', '입장이 차례 번호를 안 올림']]){
    const m = MOD.indexOf(from) >= 0 ? await flowRows(MOD.replace(from, to)) : null;
    chk(!!m && m.some(([ok]) => !ok), 'mutation test — ' + what + ' → 빨강');
  }
  const brokePw7 = await flowRows(MOD.replace("return { pwCancelled: true }; }", "return; }"));
  chk(brokePw7.some(([ok]) => !ok), 'mutation test: 🔒 창에서 멈춘 것을 안 알리면 입장 흐름이 빨강');
  chk(brokePw5.some(([ok]) => !ok), 'mutation test: 🔒 입장마다 표를 새로 안 만들면 입장 흐름이 빨강');
  const brokeS = await flowRows(MOD.replace("startRoom(to, undefined, next)", "startRoom(to)"));
  chk(brokeS.some(x => !x[0]), '코드를 바꾼 뒤 내 시크릿룸을 다시 읽으면 — 재입장 판정이 빨강');
  const broke2 = await flowRows(MOD.replace("srOpen = _secretOpenFields(true);", "srOpen = undefined;"));
  chk(broke2.some(([ok]) => !ok), 'mutation test: 시크릿룸 «주인이 연다» 를 빼면 입장 흐름이 빨강');
  const broke3 = await flowRows(MOD.replace("  const s = await mySecretRoom();\n  return (s && s.code === code) ? s : null;", "  let s = null;\n  try{ s = await mySecretRoom(); }catch(_){ s = null; }\n  return (s && s.code === code) ? s : null;"));
  chk(broke3.some(([ok]) => !ok), 'mutation test: 읽기 실패를 «내 방 아님» 으로 삼키면 입장 흐름이 빨강');
  const brokeB = await flowRows(MOD.replace("onReconnecting: (on)=>{ roomReconnecting(on); if(!on) toast('서버에 다시 연결됐어요'); },", "onReconnecting: (on)=>{ toast(on ? '📡 서버 연결이 끊겨 다시 연결하는 중이에요…' : '서버에 다시 연결됐어요'); },"));
  chk(MOD.includes("roomReconnecting(on); if(!on)") && brokeB.some(([ok]) => !ok), 'mutation test: 옛 코드(방 안 다시 연결 중을 토스트로만)로 되돌리면 입장 흐름이 빨강');
  const brokeB2 = await flowRows(MOD.replace("    onLeft: ()=>{ roomReconnecting(false); },\n", ""));
  chk(MOD.includes("    onLeft: ()=>{ roomReconnecting(false); },\n") && brokeB2.some(([ok]) => !ok), 'mutation test: 방을 놓을 때 띠를 안 걷으면 입장 흐름이 빨강');
})();
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwRoomEntry = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createRoomEntry(deps){', 'function createRoomEntry(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm, fa, fh] of breaks){
  const m2 = fm ? fm(MOD) : MOD, a2 = fa ? fa(SRC) : SRC, h2 = fh ? fh(HTML) : HTML;
  const changed = m2 !== MOD || a2 !== SRC || h2 !== HTML;
  let rows2; try{ rows2 = judgeAll(m2, a2, h2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say('── 5. 방 만들기 두 번 — 입장이 끝날 때까지 방을 더 만들지 않는다(0.12.3 · 0.13 은 방 만들기 창 → doCreateRoomInChannel)');
/* 방 만들기 창이 부르는 doCreateRoomInChannel 만 진짜 · 만들기 횟수는 «최대 인원 맞추기»(만들 때마다 한 번)로 센다 ·
   입장(startRoom)은 서버 join 을 150ms 기다린 뒤 실패로 끝난다(가짜 Presence.start — 그 사이가 «입장 중») */
function cardRig(src, o){
  o = o || {};
  let asked = 0, threw = false;
  const companion = {};
  const rc = new Proxy({}, { get: (t, k) => k in t ? t[k] : anything() });
  const Presence = { start: () => new Promise(r => setTimeout(() => r({ ok: false, code: 'timeout' }), 150)), active: () => false, serverProvider: () => null };
  /* o.throwOnce 면 첫 만들기 도중(최대 인원 맞추기) 한 번 던진다 */
  const roomSettings = { clampMax: () => { asked++; if(o.throwOnce && !threw){ threw = true; throw new Error('mutation'); } return 10; }, serverJoinCreate: () => null };
  const api = build(src, { companion, win: { _deviceSessionLost: false }, deps: { _rcStore: () => rc, roomSettings, Presence, roomPw: RPW } });   // 🔒 진짜 규칙 — 아무 값이나 받는 가짜면 «비밀번호 거절» 로 읽혀 끝없이 다시 묻는다
  const settings = { title: '', max: 10, open: false, music: false };
  return { card: { onclick: () => api.doCreateRoomInChannel('workingroom', settings) }, asked: () => asked };
}
const wait = (ms) => new Promise(r => setTimeout(r, ms));
async function scenario(src){
  const out = {};
  let r = cardRig(src);
  await Promise.all([r.card.onclick(), r.card.onclick()]);            // ① 빨리 두 번
  out.double = r.asked();
  await r.card.onclick(); out.after = r.asked();                      // ② 끝난 뒤 다시
  r = cardRig(src);
  const p1 = r.card.onclick(); await wait(90);                        // ③ 입장(150ms)이 도는 중에 누름
  const p2 = r.card.onclick(); await Promise.all([p1, p2]);
  out.during = r.asked();
  r = cardRig(src, { throwOnce: true });
  await r.card.onclick().catch(() => {});                             // ④ 도중에 던짐 → 다음 누름은 다시 된다
  await r.card.onclick().catch(() => {});
  out.afterThrow = r.asked();
  return out;
}
/* mutation test — 바꿀 글을 못 찾으면 «못 찾음» 으로 따로 알린다(진짜 실패와 섞이지 않게) */
async function breakWith(label, from, to, judge){
  const src = MOD.replace(from, to);
  if(src === MOD){ chk(false, '  mutation test — ' + label + ': 바꿀 글을 못 찾음(검사를 고칠 것)'); return; }
  const b = await scenario(src);
  chk(!!b && judge(b), '  mutation test — ' + label + ' → 빨강');
}
process.exitCode = 1;   // 아래가 끝까지 못 돌고 멈추면(기다림이 안 풀림) 초록으로 새지 않게
const _watch = setTimeout(() => { say('  ✗ 5절이 10초 안에 안 끝남 — 기다림이 풀리지 않는다'); process.exit(1); }, 10000);
globalThis.__rsCheck.then(async () => {
  const r = await scenario(MOD);
  chk(!!r, '방 만들기를 부를 수 있다');
  chk(!!r && r.double === 1, '① 빨리 두 번 누르면 만들기는 한 번' + (r ? ' (만들기 ' + r.double + '번)' : ''));
  chk(!!r && r.after === 2, '② 앞 입장이 끝난 뒤 누르면 다시 만든다');
  chk(!!r && r.during === 1, '③ 입장이 도는 중에 눌러도 방을 더 만들지 않는다');
  chk(!!r && r.afterThrow === 2, '④ 도중에 던져도 가드가 풀려 다음 누름은 다시 된다');
  await breakWith('가드를 뺌', 'return _whileJoining(() => _createRoomInChannel(channel, settings));', 'return _createRoomInChannel(channel, settings);', b => b.double === 2);
  await breakWith('입장을 안 기다림(await 뺌)', '  await startRoom(genRoomCode(channel));', '  startRoom(genRoomCode(channel));', b => b.during === 2);
  await breakWith('성공했을 때만 풂(finally 뺌)', '  try{ await fn(); }finally{ _joiningRoom = false; }', '  await fn(); _joiningRoom = false;', b => b.afterThrow === 1);
  clearTimeout(_watch);
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
});
