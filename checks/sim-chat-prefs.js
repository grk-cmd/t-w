/* ═══ 💬 sim-chat-prefs.js — 🗑 대화 기록 삭제(방장) · 💬 채팅창 투명도 · 글자 크기 · 🔔 채팅 알림음(상태 · 저장 · 메뉴) 모듈 구조 (2026-10-14 신설 · 앱 FSD 41번) ═══════════════
   app.js 의 대화 기록 삭제 · 채팅창 투명도 · 알림음 세 구역 본문 을 parts/chat/chat-prefs.js 로 옮겼다(글자 그대로 · 바뀐 줄 9 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(채팅 검사들).
   여기서는 모듈 모양을 본다(만들어 보기 · 내놓는 이름).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(_applyChatFontSize · _applyChatOpacity · _applyChatSfxUI · _chatDelClose · _chatDelOpen · _chatDelRefreshUI · _chatDelRun · _chatNotifyIncoming · _chatOffToggleClick · _chatSfxOfficeLock · _chatSfxOn · _chatSfxPreview · _clampChatOpacity · _refreshChatMembers · _setChatFontSize · _setChatOpacity · _setChatSfxId · _setChatSfxOn)
   ・2절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] chat-prefs.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["chat-prefs.js","parts/chat/chat-prefs.js","app/parts/chat/chat-prefs.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — chat-prefs.js'); process.exit(2); }

const FN_DEPS = ["_chatEsc","_chatIsHost","_chatIsSecretRoom","_chatOffOn","_chatOffRefreshUI","_chatRoomCode","getDisplayName","myCode","toast"];
const VAL_DEPS = ["chatNameColor","CHAT_SFX_DEFAULT_ID","CHAT_SFX_DEFAULT_ON","CHAT_SFX_GAP_MS","CHAT_SFX_ID_KEY","CHAT_SFX_LIST","CHAT_SFX_ON_KEY","_chatSfxPools","seats"];
const GET_DEPS = ["Presence","_chatLogCache","chatUiMod","officeMode"];
const SET_DEPS = [];
const EXPORTS = ["_applyChatFontSize","_applyChatOpacity","_applyChatSfxUI","_chatDelClose","_chatDelOpen","_chatDelRefreshUI","_chatDelRun","_chatNotifyIncoming","_chatOffToggleClick","_demojiNotifyIncoming","_demojiSfxOn","_chatSfxOfficeLock","_chatSfxOn","_chatSfxPreview","_clampChatOpacity","_refreshChatMembers","_setChatFontSize","_setChatOpacity","_setChatSfxId","_setChatSfxOn","_setDemojiSfxOn"];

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
    src + '\nreturn window.TwChatPrefs;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, () => {}, () => {}, undefined);
  return api.createChatPrefs(deps);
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
say('── 2. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwChatPrefs = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createChatPrefs(deps){', 'function createChatPrefs(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
