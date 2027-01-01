/* ═══ 💬 sim-chat-request-flow.js — 대화 요청 흐름(표준 채팅 구조 · 0.14.7 A 묶음) ═══════════════
   [왜] 0.14.6 은 💬 뱃지 구독을 창을 열면 끊고 닫으면 다시 걸어 닫을 때마다 최근 30줄을 GET 했고, 열 때마다 다른 탭 30줄 · 내 이모티콘 ·
     (시크릿룸) 기록 · 공지를 다시 GET 했다. 실패한 «?» 는 창을 열고 닫아야 풀렸고, realtime 이 끊겼다 붙으면 그동안의 줄이 빠진 채였다.
   [지금] 입장 때 탭마다 한 번 받고 그 뒤는 realtime 줄로만 센다 · 창을 다시 열어도 묻지 않는다 · 실패는 «?» 로 두고 다음 사건(창 열기 · 탭 바꾸기 ·
     다시 붙음)에 한 번 · 다시 붙으면 마지막 시각 뒤만(설계 docs 14장 A1~A7).
   진짜 chat-ui.js · chat-history.js · chat-rt.js · chat-tabs.js · room-rt.js 탭 이름 한 벌을 잇고, 서버만 가짜(연결 hub · API — GET 을 센다)로 돌린다.
   ・1절: 한 사람 한 번(공용 투게더룸 · 탭 셋 · 창 열고 닫기 5번 · 사이마다 남의 줄) — 요청 수 · 뱃지 · 탭 숫자
   ・2절: realtime 다시 붙음 — 안 읽은 수는 탭마다 한 번 · 기록은 열린 탭만 그 뒤(since) · 닫힌 탭은 다음에 열 때
   ・3절: api 다운 — 입장 «?» · 타이머로 다시 묻지 않음 · 창 열기에 못 받은 탭만 한 번 · 기록 실패 알림은 방 · 탭마다 한 번([다시 시도]는 다시)
   ・4절: 내 이모티콘 — 계정마다 한 번 · 실패하면 ↻ 누를 때만 · 계정이 바뀌면 다시
   ・5절: 시크릿룸 — 기록을 창마다 다시 받지 않음 · 공지 구독을 창을 닫아도 둔다
   ・5-4~: 시크릿룸 코드가 바뀜 — 표식을 옮기면 새 코드에서도 지난 대화가 그려진다
   ・6절: mutation test — 고친 줄을 되돌리면 빨강
   [실행] 러너 스테이징(파일이 한 폴더) 또는 저장소 루트에서. */
'use strict';
globalThis.TwPersonName = require([__dirname, process.cwd()].flatMap(d => ['person-name.js', 'parts/shared/person-name.js', 'app/parts/shared/person-name.js'].map(p => require('path').join(d, p))).find(p => require('fs').existsSync(p)));
const fs = require('fs');
const SAFE = require([__dirname, process.cwd()].flatMap(d => ['safe-html.js', 'parts/shared/safe-html.js', 'app/parts/shared/safe-html.js'].map(p => require('path').join(d, p))).find(p => fs.existsSync(p)));
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const pick = (n, dir) => [n, 'parts/' + dir + '/' + n, 'app/parts/' + dir + '/' + n, 'apps/desktop/app/parts/' + dir + '/' + n].map(read).find(Boolean);
const SRC0 = { UI: pick('chat-ui.js', 'chat'), HIST: pick('chat-history.js', 'chat'), CR: pick('chat-rt.js', 'chat'), TABS: pick('chat-tabs.js', 'chat'), RT: pick('room-rt.js', 'room') };
for(const k of Object.keys(SRC0)) if(!SRC0[k]){ say('  ? 원본 못 찾음 — ' + k); process.exit(2); }

const loadCls = (src) => { const m = { exports: {} }; new Function('module', 'window', src)(m, undefined); return m.exports; };
const loadHist = (src) => new Function(src.replace(/^export (function|const) /mg, '$1 ') + '\nreturn { createChatHistory, CHAT_CURSOR_MARGIN_MS };')();
const tick = async () => { for(let i = 0; i < 6; i++){ for(let j = 0; j < 20; j++) await Promise.resolve(); await new Promise((r) => setImmediate(r)); } };

function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? undefined : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true });
  return P;
}
function el(){
  const o = { value: '', textContent: '', innerHTML: '', style: {}, scrollTop: 0, scrollHeight: 0, clientHeight: 0, title: '', _cls: new Set(),
    getClientRects: () => [], getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }),
    focus(){}, addEventListener(){}, querySelectorAll: () => [], querySelector: () => null };
  o.classList = { add: (c) => o._cls.add(c), remove: (c) => o._cls.delete(c), contains: (c) => o._cls.has(c), toggle: (c, on) => { (on === undefined ? !o._cls.has(c) : on) ? o._cls.add(c) : o._cls.delete(c); } };
  const any = anything();
  return new Proxy(o, { get: (t, k) => (k in t ? t[k] : any), set: (t, k, v) => { t[k] = v; return true; } });
}
function memStore(){
  const msgs = new Map(), tabs = new Map();
  const k = (r, t, id) => r + '\u0001' + t + '\u0001' + id;
  return {
    async load(r, t){ return [...msgs.entries()].filter(([key]) => key.startsWith(r + '\u0001' + t + '\u0001')).map(([, v]) => Object.assign({}, v)); },
    async put(r, t, list){ list.forEach(x => msgs.set(k(r, t, x.id), Object.assign({}, x))); },
    async del(r, t, ids){ ids.forEach(id => msgs.delete(k(r, t, id))); },
    async wipeTab(){}, async wipeRoom(){}, async wipeAll(){}, async count(){ return msgs.size; },
    async getTabs(){ return {}; }, async setTab(){},
  };
}

/* 한 판 — 진짜 모듈 넷 + 가짜 서버(hub · API) */
function world(S, o){
  o = o || {};
  const R = loadCls(S.RT), C = loadCls(S.CR), HM = loadHist(S.HIST);
  const fns = {}, stateFns = [];
  const hub = { onMessage(t, fn){ (fns[t] = fns[t] || []).push(fn); }, onState(fn){ stateFns.push(fn); }, send(){ return true; }, isReady: () => true };
  const emit = (m) => (fns[m.t] || []).forEach((f) => f(m));
  const gets = [];
  const srv = { down: !!o.down, emojiDown: !!o.emojiDown, lines: { GENERAL: [], S1: [], S2: [] } };
  let seq = 0;
  const wireLine = (tab, ts, who) => ({ id: 'L' + String(++seq).padStart(4, '0'), tab, kind: 'TEXT', userCode: who || 'u-other', name: '친구', text: '안녕', ts: new Date(ts).toISOString() });
  ['GENERAL', 'S1', 'S2'].forEach((t, i) => { for(let n = 0; n < 3; n++) srv.lines[t].push(wireLine(t, 1000000 + i * 10 + n)); });
  const api = {
    get: async (path) => {
      gets.push(path);
      if(path.indexOf('/v2/me/emojis') === 0){ if(srv.emojiDown) throw Object.assign(new Error('down'), { kind: 'unavailable' }); return { slots: [] }; }
      if(srv.down) throw Object.assign(new Error('down'), { kind: 'unavailable' });
      const q = new URLSearchParams(path.split('?')[1] || '');
      const tab = q.get('tab'), lim = Number(q.get('limit')), since = q.get('since') ? Date.parse(q.get('since')) : null;
      let ls = (srv.lines[tab] || []).filter((l) => since === null || Date.parse(l.ts) >= since);
      if(since === null) ls = ls.slice(Math.max(0, ls.length - lim));
      return { lines: ls.slice(0, lim), hasMore: false };
    },
    put: async () => null, del: async () => null,
  };
  let room = o.room || 'PLAY-AB12';
  const chatRt = C.createChatRt({ hub, api, roomCode: () => room, historyTabOf: R.historyTabOf, tabFromWire: R.tabFromWire, newRequestId: () => 'req', log: { warn(){} } });
  const H = HM.createChatHistory({ store: memStore(), channel: () => 'togetherroom', subscribeSince: chatRt.subscribeSince, clearLog: chatRt.clear, setTimeout: (f) => { Promise.resolve().then(f); return 1; } });
  /* 서버가 새 줄을 퍼뜨린다(저장도 — 다음 GET 에 보인다) */
  let clock = 2000000;
  const say_ = (tab, who) => { const l = wireLine(tab, clock += 1000, who); srv.lines[tab].push(l); emit({ t: 'chatLine', line: l }); return l; };
  const lineWhileDown = (tab) => { const l = wireLine(tab, clock += 1000); srv.lines[tab].push(l); return l; };   // 끊긴 동안 — 퍼뜨림을 못 받음
  const lose = () => stateFns.forEach((f) => f('retrying'));
  const back = () => { stateFns.forEach((f) => f('ready')); emit({ t: 'welcome', room }); };
  const reconnect = () => { stateFns.forEach((f) => f('retrying')); stateFns.forEach((f) => f('ready')); emit({ t: 'welcome', room, resumed: true }); };

  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const els = {};
  const doc = new Proxy({}, { get: (t, k) => k === 'getElementById' ? ((id) => (els[id] || (els[id] = el()))) : anything() });
  const win = { _activeChannel: 2, _roomMetaCache: { tabs: { s1: { name: '잡담', ts: 1 }, s2: { name: '공부', ts: 2 } } } };
  const tabsApi = new Function('window', 'module', S.TABS + '\nreturn window.ChatTabs;')(win, undefined);
  win.ChatTabs = tabsApi;
  let cache = [], logUnsub = null, me = 'u-me';
  const notice = { starts: 0, stops: 0, closeViews: 0 };
  const errs = [];
  const painted = [];   // 이름 색 칠하기에 넘긴 줄들
  globalThis.TwErrorCodes = { notify: (c) => errs.push(c) };
  const any = anything();
  const presence = { roomCode: () => room, active: () => false, sendChat(){}, serverProvider: () => null };
  const deps = new Proxy({
    chatAccountStore: { get: (k) => ls.getItem(me + ':' + k), set: (k, v) => { ls.setItem(me + ':' + k, v); return true; }, remove: (k) => { ls.removeItem(me + ':' + k); return true; } },
    Presence: () => presence, _chatRoomCode: () => room, _chatOffOn: () => false, _parseDanceCmdChain: () => null,
    chatNameColor: { paint: (box, rows) => { painted.push(rows); } }, officeMode: () => false, findMySeat: () => null, getMyUserId: () => me, myCode: () => me, chatNet: chatRt, chatHistory: () => H, getDisplayName: () => '나', toast(){},
    _chatEsc: (s) => String(s), escHtml: (s) => String(s),
    _chatLogCache: () => cache, setChatLogCache: (v) => { cache = v; }, _chatLogUnsub: () => logUnsub, setChatLogUnsub: (v) => { logUnsub = v; },
    CHAT_WIN_POS_KEY: () => 'tw.chatWinPos', bringWinToFront(){}, demojiCatalog: { DIR: '', LIST: [], BY_ID: {}, BY_CMD: {} },
    chatNotice: { onChange(){}, isActive: () => false, available: () => false, submit: () => false, start(){ notice.starts++; }, stop(){ notice.stops++; }, closeView(){ notice.closeViews++; }, count: () => 0, open(){}, close(){}, hint: () => '' },
    chatFocus: { onChange(){}, isActive: () => false, available: () => false, submit: () => false, start(){}, stop(){}, open(){}, close(){}, hint: () => '' },
    seats: [], isAdmin: () => false,
  }, { get: (t, k) => (k in t ? t[k] : (() => any)) });
  const ui = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'ChatTabs', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'TwSafeHtml', 'module',
    S.UI + '\nreturn window.TwChatUi;')(win, doc, ls, any, any, tabsApi, any, () => 0, () => 0, () => {}, () => {}, () => 0, SAFE, undefined).createChatUi(deps);
  const frame = () => ui._syncChatBadgeSub(true);   // 매 프레임 칩 갱신
  const chats = () => gets.filter((p) => p.indexOf('/chats?') > 0);
  const emojis = () => gets.filter((p) => p.indexOf('/v2/me/emojis') === 0);
  const badge = () => (els.myChatBadge && els.myChatBadge.classList.contains('on')) ? els.myChatBadge.textContent : '';
  const tabUnread = (id) => { const h = String(els.chatTabs ? els.chatTabs.innerHTML : ''); const m = new RegExp('data-tab="' + id + '"[^]*?</span></span>').exec(h); if(!m) return null; const u = /ct-unread[^>]*>([^<]*)</.exec(m[0]); return u ? u[1] : ''; };
  const open = async () => { ui.openChatWindow(); await tick(); };
  const close = async () => { ui.closeChatWindow(); await tick(); frame(); };
  return { painted, ui, srv, gets, chats, emojis, badge, tabUnread, frame, open, close, say: say_, lineWhileDown, reconnect, lose, back, errs, notice, els, cache: () => cache,
    setMe: (v) => { me = v; }, setRoom: (v) => { room = v; }, H, M: HM };
}

async function judgeAll(S){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);

  /* 1절 — 한 사람 한 번(설계 7장 가정) */
  {
    const w = world(S);
    w.frame(); await tick(); w.frame();
    t(w.chats().length === 3 && w.chats().every((p) => p.indexOf('limit=30') > 0), '1-1 입장 — 탭마다 최근 30줄 한 번(#일반 · S1 · S2 = GET 3)' + ' — 지금 ' + w.chats().length);
    t(w.badge() === '', '1-2 처음 들어온 방은 다 읽음(뱃지 없음)');
    w.say('GENERAL');
    t(w.badge() === '1', '1-3 창이 닫힌 동안 남의 줄 — 뱃지 +1(realtime 줄로 셈 · 다시 받지 않음)' + ' — ' + w.badge());
    const g0 = w.gets.length;
    for(let i = 0; i < 5; i++){
      await w.open(); w.frame();
    t(w.painted.length > 0 && w.painted[w.painted.length - 1].length > 0 && w.painted[w.painted.length - 1].every((m) => 'uid' in m), '1-3b 대화를 그릴 때마다 그 줄들로 이름 색을 칠한다(chat-name-color.js)');
      if(i === 0) t(w.badge() === '' && w.cache().length > 0, '1-4 창을 열면 뱃지 0 · 지금 탭 기록을 그린다');
      w.say('GENERAL'); await tick();   // 창이 열린 채 온 줄(기록 화면에 그려진 뒤 닫는다)
      await w.close();
      w.say('GENERAL');
    }
    const used = w.gets.slice(g0);
    t(used.length === 2 && w.emojis().length === 1 && used.filter((p) => p.indexOf('tab=GENERAL') > 0).length === 1,
      '1-5 ★ 창 열고 닫기 5번 — 요청 2(이모티콘 1 · #일반 기록 1). 닫을 때 뱃지 GET · 열 때 다른 탭 GET 없음' + ' — 지금 ' + used.length + ' [' + used.map((p) => p.split('?')[0].split('/').pop() + (p.indexOf('tab=') > 0 ? ':' + /tab=(\w+)/.exec(p)[1] : '')).join(' ') + ']');
    t(w.gets.length === 5, '1-6 ★ 한 사람 한 번 앱 → api 5(0.14.6 은 22)' + ' — 지금 ' + w.gets.length);
    t(w.badge() === '1', '1-7 닫은 뒤 온 남의 줄 하나만 뱃지(닫을 때 그때까지를 읽음으로 · 메모리에서 셈)' + ' — ' + w.badge());
    await w.open();
    w.say('S1');
    t(w.tabUnread('s1') === '1' && w.tabUnread('general') === '', '1-8 창이 열린 채 다른 탭(S1)에 남의 줄 — 그 탭 숫자 +1 · 보는 탭은 0' + ' — s1 ' + w.tabUnread('s1'));
    const g1 = w.gets.length;
    w.say('GENERAL', 'u-me');
    t(w.gets.length === g1, '1-9 내가 보내도 요청 없음');
    await w.close();
  }
  /* 2절 — realtime 다시 붙음 */
  {
    const w = world(S);
    w.frame(); await tick();
    await w.open(); await w.close();
    const g0 = w.gets.length;
    w.lineWhileDown('GENERAL'); w.lineWhileDown('S1');
    w.reconnect(); await tick();
    const after = w.gets.slice(g0);
    t(after.length === 3 && after.every((p) => p.indexOf('limit=30') > 0 && p.indexOf('since=') < 0), '2-1 ★ 다시 붙으면 안 읽은 수는 탭마다 한 번(30줄) · 닫힌 창의 기록은 지금 받지 않는다' + ' — ' + after.length);
    t(w.badge() === '1', '2-2 ★ 끊긴 동안 온 #일반 줄도 뱃지에 든다' + ' — ' + w.badge());
    const g1 = w.gets.length;
    await w.open();
    const reopen = w.gets.slice(g1).filter((p) => p.indexOf('/chats?') > 0);
    t(reopen.length === 1 && reopen[0].indexOf('since=') > 0 && reopen[0].indexOf('tab=GENERAL') > 0, '2-3 ★ 다시 열면 «낡은» 탭만 마지막 시각 뒤(since)를 받는다 — 처음부터 아님' + ' — ' + reopen.join(' '));
    t(w.cache().length === 4, '2-4 끊긴 동안의 줄이 기록에 들어온다' + ' — ' + w.cache().length);
    const g2 = w.gets.length;
    w.lineWhileDown('GENERAL');
    w.reconnect(); await tick();
    const openRe = w.gets.slice(g2).filter((p) => p.indexOf('since=') > 0);
    t(openRe.length === 1 && w.cache().length === 5, '2-5 ★ 창이 열린 채 다시 붙으면 보고 있는 탭 기록을 그 자리에서 since 로 받는다');
    await w.close();
  }
  /* 3절 — api 다운 */
  {
    const w = world(S, { down: true });
    w.frame(); await tick(); w.frame(); await tick(); w.frame();
    t(w.badge() === '?' && w.chats().length === 3, '3-1 입장 때 못 받으면 «?»(0 아님) · 탭마다 한 번만');
    for(let i = 0; i < 5; i++){ w.frame(); await tick(); }
    t(w.chats().length === 3, '3-2 ★ 시간으로 다시 묻지 않는다(프레임이 돌아도 그대로)');
    t(w.errs.filter((c) => c === 'E-CHAT-02').length === 1, '3-3 안 읽은 수 실패 알림은 방마다 한 번' + ' — ' + w.errs.join(','));
    w.srv.down = false;
    const g0 = w.chats().length;
    await w.open();
    const ask = w.chats().slice(g0);
    t(ask.filter((p) => p.indexOf('limit=30') > 0).length === 3 && ask.filter((p) => p.indexOf('limit=100') > 0).length === 1, '3-4 ★ 다음 사건(창 열기)에 못 받은 탭만 한 번 다시 + 기록' + ' — ' + ask.length);
    await w.close();
    t(w.badge() === '', '3-5 다시 받으면 숫자로(여기선 다 읽음)');
    const g1 = w.chats().length;
    await w.open(); await w.close();
    t(w.chats().length === g1, '3-6 다 받은 뒤에는 열어도 다시 묻지 않는다');
    // 기록 실패 — 방 · 탭마다 한 번 알리고, 다음에 열 때 다시 묻는다
    const v = world(S);
    v.frame(); await tick();
    v.srv.down = true;
    const e0 = v.errs.length;
    await v.open();
    t(v.errs.slice(e0).filter((c) => c === 'E-CHAT-02').length === 1 && /data-hist-retry/.test(String(v.els.chatMessages.innerHTML)), '3-7 기록을 못 받으면 «못 불러왔어요 + [다시 시도]» + E-CHAT-02');
    await v.close();
    const h0 = v.chats().length;
    await v.open();
    t(v.chats().length === h0 + 1, '3-8 실패한 기록은 다음에 열 때 다시 묻는다');
    t(v.errs.slice(e0).filter((c) => c === 'E-CHAT-02').length === 1, '3-9 ★ 같은 방 · 탭이면 다시 실패해도 알림은 한 번');
    v.ui._chatRetryHistory ? v.ui._chatRetryHistory() : null;
    await v.close();
    // 방을 나갔다 다시 들어오면 — 기록 실패 알림은 한 번 머무는 동안 한 번이라 다시 알린다
    v.setRoom(null); v.ui._syncChatBadgeSub(false);
    v.srv.down = false; v.setRoom('PLAY-AB12'); v.frame(); await tick();
    v.srv.down = true;
    const e1 = v.errs.length;
    await v.open();
    t(v.errs.slice(e1).filter((c) => c === 'E-CHAT-02').length === 1, '3-10 방을 나갔다 다시 들어오면 기록 실패를 다시 한 번 알린다');
    await v.close();
    // 끊긴 채 방을 나갔다 나중에 같은 방에 들어옴 — 첫 welcome 은 다시 붙음이 아니다(탭마다 30줄 한 번만)
    const u = world(S);
    u.frame(); await tick();
    u.lose(); u.setRoom(null); u.ui._syncChatBadgeSub(false);
    const n0 = u.chats().length;
    u.setRoom('PLAY-AB12'); u.frame(); u.back(); await tick();
    t(u.chats().length === n0 + 3, '3-11 ★ 끊긴 채 나갔다 같은 방에 다시 들어와도 안 읽은 수는 탭마다 한 번(다시 붙음으로 또 받지 않음) — ' + (u.chats().length - n0));
  }
  /* 4절 — 내 이모티콘 */
  {
    const w = world(S, { emojiDown: true });
    w.frame(); await tick();
    await w.open();
    t(w.emojis().length === 1 && w.errs.filter((c) => c === 'E-CHAT-04').length === 1, '4-1 처음 창을 열 때 받고, 못 받으면 E-CHAT-04 한 번');
    await w.close(); await w.open(); await w.close(); await w.open();
    t(w.emojis().length === 1 && w.errs.filter((c) => c === 'E-CHAT-04').length === 1, '4-2 ★ 못 받았어도 창을 다시 열 때 저절로 묻지 않는다(↻ 누를 때만)');
    w.srv.emojiDown = false;
    w.ui._onEmojiSlotClick(0); await tick();
    t(w.emojis().length === 2, '4-3 ↻(칸 누름)이면 다시 받는다');
    await w.close(); await w.open();
    t(w.emojis().length === 2, '4-4 받은 뒤에는 다시 묻지 않는다');
    await w.close();
    w.setMe('u-other-account');
    await w.open();
    t(w.emojis().length === 3, '4-5 계정이 바뀌면 그 계정 것을 한 번 받는다');
    await w.close();
  }
  /* 5절 — 시크릿룸 */
  {
    const w = world(S, { room: 'SCRT-AB12' });
    w.frame(); await tick();
    for(let i = 0; i < 3; i++){ await w.open(); w.say('GENERAL'); await w.close(); }
    t(w.chats().filter((p) => p.indexOf('limit=100') > 0 || p.indexOf('since=') > 0).length === 1, '5-1 ★ 시크릿룸도 기록은 방에 있는 동안 한 번(창을 열 때마다 GET 하지 않음)');
    t(w.notice.stops === 0 && w.notice.closeViews === 3, '5-2 ★ 창을 닫아도 공지 구독은 끊지 않는다(보기만 접음)');
    w.setRoom(null); w.ui._syncChatBadgeSub(false);
    t(w.notice.starts >= 2, '5-3 방을 나가면 공지 모듈에 알린다(시크릿룸이 아니면 구독을 끊는다)');
  }
  {
    const OLD = 'SCRT-AB12', NEW = 'SCRT-CD34';
    const drawn = (w) => { w.ui._renderChatLog(w.cache()); return (w.painted[w.painted.length - 1] || []).length; };
    /* 옛 코드 방에서 대화하고 새 코드로 다시 들어간다 — 서버는 #일반 줄을 새 코드로 준다 */
    const go = async (empty, move) => {
      const w = world(S, { room: OLD });
      if(empty) w.srv.lines.GENERAL.splice(0);
      w.frame(); await tick(); await w.open();
      for(let i = 0; i < 4; i++) w.say('GENERAL');
      await tick(); const before = drawn(w); await w.close(); w.say('GENERAL');   // 창을 닫은 뒤 한 줄 — 안 읽음
      w.H.dropMemory(); w.setRoom(null); w.ui._syncChatBadgeSub(false);
      if(move) w.ui.moveRoomMarks(OLD, NEW);
      w.setRoom(NEW); w.frame(); await tick(); const badge = w.badge(); await w.open();
      const after = drawn(w); w.setRoom(OLD);
      return { before, after, badge };
    };
    let a = await go(true, true);
    t(a.before === 4 && a.after === 5, '5-4 ★ 빈 방부터 쓴 방장 — 코드를 바꿔도 지난 대화가 그대로 그려진다 — ' + a.before + ' → ' + a.after);
    t(a.badge === '1', '5-5 읽던 자리도 이어진다 — 안 읽은 한 줄만 센다 — ' + a.badge);
    a = await go(false, true);
    t(a.before === 4 && a.after === 5, '5-6 대화가 있던 방에 들어온 사람 — 입장 전 줄은 계속 가리고 그 뒤는 그린다 — ' + a.before + ' → ' + a.after);
    a = await go(true, false);
    t(a.after === 0, '5-7 표식을 안 옮기면 가려진다(이 검사가 볼 수 있는가)');
    {
      const q = world(S, { room: OLD }); q.srv.lines.GENERAL.splice(0); q.frame(); await tick();
      q.H.dropMemory(); q.setRoom(null); q.ui._syncChatBadgeSub(false); q.ui.moveRoomMarks(OLD, NEW);
      q.lineWhileDown('GENERAL'); q.setRoom(NEW); q.frame(); await tick(); await q.open();
      t(drawn(q) === 1, '5-8 대화가 없던 방(안 가림 표식만 있음) — 바꾼 직후 다시 붙기 전에 온 줄도 보인다');
    }
    const w = world(S, { room: OLD }); w.ui.moveRoomMarks('SCRT-NONE', NEW); w.setRoom(NEW); w.frame(); await tick(); await w.open();
    t(drawn(w) === 0, '5-9 옮길 표식이 없으면 새 방 그대로(입장 전 대화를 가린다)');
  }
  return r;
}

(async () => {
  console.warn = () => {};
  let rows; try{ rows = await judgeAll(SRC0); }catch(e){ rows = [[false, '돌리다 던짐 — ' + String(e && e.stack || e).slice(0, 300)]]; }
  rows.forEach(([ok, msg], i) => { if(i === 0) say('── 1~5. 실제로 돌려 보기'); chk(ok, msg); });
  say('── 6. mutation test — 하나라도 못 잡으면 빨강');
  const breaks = [
    ['창을 열면 안 읽은 수 구독을 끊음(예전)', 'UI', "  _setChatBadge(0);      // 💬 뱃지는 창이 닫혀 있을 때만", "  _chatUnreadStop(); _chatUnreadKey = 'x'; _setChatBadge(0);"],
    ['창을 닫을 때 안 읽은 수를 다시 받음(예전)', 'UI', "  _chatUnreadPaint();     // 💬 뱃지 — 방금 읽음으로 적은 표시로", "  _chatUnreadStop();     // 💬 뱃지 — 방금 읽음으로 적은 표시로"],
    ['실패 뒤 창 열기에 다시 묻지 않음', 'UI', "  _chatUnreadRetry();    // 못 받은 탭이 있으면 이 사건에 한 번 다시", ""],
    ['다시 붙어도 안 읽은 수를 안 받음', 'UI', "  ChatTabs.list(_chatTabMeta()).forEach(t => _chatUnreadSub(room, t));\n}", "}"],
    ['다시 붙어도 기록을 안 받음', 'UI', "  try{ chatHistory().reconnected(room); }", "  try{ }"],
    ['이모티콘을 창마다 받음(예전)', 'UI', "  if(_emojiFor === me){ _renderEmojiPanel(); return; }", ""],
    ['기록 실패를 열 때마다 알림', 'UI', "const loud = byUser === true || !_chatHistNotified.has(key);", "const loud = true;"],
    ['창을 닫으면 공지 구독을 끊음(예전)', 'UI', "  chatNotice.closeView(); // 📢", "  chatNotice.stop(); // 📢"],
    ['시크릿룸 기록을 열 때마다 받음(예전)', 'HIST', "    return openMemory(room, tab, onList, onFail);\n  }", "    dropTab(tab); return openMemory(room, tab, onList, onFail);\n  }"],
    ['코드가 바뀔 때 «안 가림»(빈 글) 표식을 버림', 'UI', "  if(join !== null){", "  if(join){"],
    ['입장 표식을 안 옮김', 'UI', "  if(join !== null){", "  if(false){"],
    ['읽음 표식을 안 옮김', 'UI', "  if(read !== null){", "  if(false){"],
    ['방에 다시 들어와도 기록 실패 알림 기억', 'UI', "    _chatHistNotified.clear();   // 방에 들어옴", "    // 방에 들어옴"],
    ['방을 나가도 끊긴 방 기억', 'UI', "      chatNet.leftRoom();   // 끊긴 채", "      // 끊긴 채"],
    ['다시 붙음을 알리지 않음', 'CR', "    for(const fn of reconnectFns.slice()){ try{ fn(was); }", "    for(const fn of [].slice()){ try{ fn(was); }"],
  ];
  for(const [name, where, from, to] of breaks){
    if(SRC0[where].indexOf(from) < 0){ chk(false, 'mutation test «' + name + '» — 바꿀 줄을 못 찾음'); continue; }
    const S = Object.assign({}, SRC0); S[where] = SRC0[where].split(from).join(to);
    let bad = 0;
    try{ bad = (await judgeAll(S)).filter(([ok]) => !ok).length; }catch(_){ bad = 1; }
    chk(bad > 0, 'mutation test «' + name + '» → 빨강 ' + bad + '건');
  }
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
