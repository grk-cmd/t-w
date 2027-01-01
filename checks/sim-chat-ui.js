/* ═══ 💬 sim-chat-ui.js — 💬 채팅 모듈 구조 (2026-10-14 신설 · 앱 FSD 24번) ═══════════════
   app.js 의 💬 채팅 다섯 구역 본문 을 parts/chat/chat-ui.js 로 옮겼다(글자 그대로 · 바뀐 줄 37 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(채팅 검사들).
   여기서는 모듈 모양을 본다(만들어 보기 · 내놓는 이름).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(DEMOJI_BY_CMD · DEMOJI_BY_ID · DEMOJI_DIR · DEMOJI_LIST · EMOJI_SLOTS · FLY_COLOR_LEVEL · _bindChatCopy · _bindChatTabs · _chatViewHint · _chatClearNow · _chatClearUndo · _chatFlyColor · setChatFlyColor · _chatFlyOn · setChatFlyOn · _chatFlyRefreshUI · _chatFlySize · setChatFlySize · _chatIsMinimized · _chatMyTabId · _chatTabName · _chatTabOut · _chatTabResolve · _chatTabsOnMeta · _chatTabsRender · _chatWindowIsOpen · _deleteEmoji · _emojiCache · _flyLaneFreeAt · setFlyLaneFreeAt · _flySizeOk · _onEmojiFilePicked · _onEmojiSlotClick · _renderChatLog · _saveChatLog · _saveChatWinPos · _sendChatWindowMsg · _setChatMinimized · _syncChatBadgeSub · _toggleEmojiPanel · closeChatWindow · moveRoomMarks · openChatWindow · sendMyChat · showFlyText)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   ・4절: 채팅 글 그리기(_renderChatText) — 공용 linkify 로 주소 칸 · 마커(이모티콘 · 기본 이모티콘 · 주사위)는 그대로 · 받은 \u0000 로 토큰 흉내 못 냄 · mutation test
   [실행] chat-ui.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["chat-ui.js","parts/chat/chat-ui.js","app/parts/chat/chat-ui.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — chat-ui.js'); process.exit(2); }

const FN_DEPS = ["ensureMyHome","_chatDelClose","_chatEsc","_chatIsHost","_chatOffOn","_chatOffRefreshUI","_chatRoomCode","_diceSvg","_officeDemojiHtml","_parseDanceCmdChain","_refreshChatMembers","_seatLabelName","asyncPrompt","bringWinToFront","escHtml","findMySeat","getDisplayName","getMyUserId","isDanceUnlocked","unlockGate","lockedToast","showChatBubble","startMyDance","toast"];
const VAL_DEPS = ["chatNameColor","chatFocus","chatNotice","chatAccountStore","chatNet","demojiCatalog","seats","twNav"];
const GET_DEPS = ["chatHistory","myCode","CHAT_WIN_POS_KEY","Presence","_chatLogCache","_chatLogUnsub","_danceCmdCooldownAt","myhomeAvatar","focusLevelMod","isAdmin","officeMode"];
const SET_DEPS = ["_chatLogCache","_chatLogUnsub","setDanceCmdCooldownAt"];
const EXPORTS = ["DEMOJI_BY_CMD","DEMOJI_BY_ID","DEMOJI_DIR","DEMOJI_LIST","EMOJI_SLOTS","FLY_COLOR_LEVEL","_bindChatCopy","_bindChatTabs","_chatViewHint","_chatClearNow","_chatClearUndo","_chatFlyColor","setChatFlyColor","_chatFlyOn","setChatFlyOn","_chatFlyRefreshUI","_chatFlySize","setChatFlySize","_chatIsMinimized","_chatMyTabId","_chatTabName","_chatTabOut","_chatTabResolve","_chatTabsOnMeta","_chatTabsRender","_chatWindowIsOpen","_deleteEmoji","_emojiCache","_flyLaneFreeAt","setFlyLaneFreeAt","_flySizeOk","_onEmojiFilePicked","_onEmojiSlotClick","_renderChatLog","_saveChatLog","_saveChatWinPos","_sendChatWindowMsg","_setChatMinimized","_syncChatBadgeSub","_toggleEmojiPanel","closeChatWindow","moveRoomMarks","openChatWindow","sendMyChat","showFlyText"];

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
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'module',
    src + '\nreturn window.TwChatUi;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, undefined);
  return api.createChatUi(deps);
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
  ['전역 이름 안 걺', m => m.replace('window.TwChatUi = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createChatUi(deps){', 'function createChatUi(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}
say('── 4. 채팅 글 그리기(_renderChatText)');
const SAFE = require([__dirname, process.cwd()].flatMap(d => ['safe-html.js', 'parts/shared/safe-html.js', 'app/parts/shared/safe-html.js'].map(p => require('path').join(d, p))).find(p => fs.existsSync(p)));
function renderOf(src){
  const m = /function _renderChatText\(rawText\)\{[\s\S]*?\n\}/.exec(src);
  if(!m) return null;
  return new Function('TwSafeHtml', '_chatEsc', 'DEMOJI_BY_ID', 'DEMOJI_DIR', '_diceSvg', m[0] + '\nreturn _renderChatText;')(
    SAFE, (s) => SAFE.text(s), { d01: { w: 20, h: 20, file: 'a.png', cmd: '하이' } }, 'emoji/', (n) => '<svg data-n="' + n + '"></svg>');
}
{
  const R = renderOf(MOD);
  chk(!!R, '_renderChatText 를 모듈 글에서 떼어 왔다');
  if(R){
    chk(R('봐 https://a.io/x?y=1&z=2.') === '봐 ' + SAFE.linkify('https://a.io/x?y=1&z=2.'), '★ 주소 칸은 공용 linkify 와 한 벌 — 끝 마침표는 주소 밖');
    chk(R('<b>"x"</b>') === '&lt;b&gt;&quot;x&quot;&lt;/b&gt;', '  나머지 글은 씻는다');
    chk(R('[emoji:https://i.io/a.png?x=1&y=2]https://b.io') === '<img class="cm-emoji" src="https://i.io/a.png?x=1&amp;y=2" alt="이모티콘">' + SAFE.linkify('https://b.io'),
      '  이모티콘 마커는 그림 · 바로 붙은 주소도 따로 칸(토큰이 주소에 안 먹힘)');
    chk(R('[emoji:javascript:alert(1)]') === '[emoji:javascript:alert(1)]' && !/"onerror/.test(R('[emoji:https://i.io/"onerror="x]')), '  이모티콘 주소는 http(s) 그림만 · 따옴표로 속성을 못 깬다');
    chk(R('[demoji:d01] [dice:3]') === '<img class="cm-emoji" style="width:20px;height:20px" src="emoji/a.png" alt="하이"> <svg data-n="3"></svg>', '  기본 이모티콘 · 주사위 마커는 그대로');
    chk(R('a\u00000\u0000b [dice:2]') === 'a0b <svg data-n="2"></svg>', '★ 받은 글의 \\u0000 은 지운다 — 토큰을 흉내 내 다른 마커 HTML 을 못 끼운다');
    chk(R('') === '' && R(null) === '' && R(undefined) === '', '  빈 값');
    const B1 = renderOf(MOD.replace("let t=String(rawText == null ? '' : rawText).replace(/\\u0000/g, '');", "let t=String(rawText == null ? '' : rawText);"));
    chk(B1 && B1('a\u00000\u0000b [dice:2]') !== 'a0b <svg data-n="2"></svg>', 'mutation test — \\u0000 을 안 지우면 토큰 흉내가 통한다(위 ★ 가 빨강)');
    const B2 = renderOf(MOD.replace('t=TwSafeHtml.linkify(t);', 't=TwSafeHtml.text(t);'));
    chk(B2 && B2('봐 https://a.io/x?y=1&z=2.') !== R('봐 https://a.io/x?y=1&z=2.'), 'mutation test — 공용 linkify 를 안 부르면 주소 칸이 없다(위 ★ 가 빨강)');
  }
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
