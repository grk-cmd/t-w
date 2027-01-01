/*
 * 로비의 [친구 목록] 검사 — 모듈을 그대로 불러 돌린다(가짜 DOM · 진짜 friends-sub.js).
 * 1. 순수(고르기 · 순서 · 무엇을 그릴지)  2. 화면(열기 · 줄 · 누르기 · 실패 · 다시 시도 · 닫히는 길)  3. mutation test
 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const need = (f) => { try{ return fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'); }catch(_){ say('  ? 원본 못 찾음 — ' + f); process.exit(2); } };
const SRC = need('lobby-friends-ui.js'), FS_SRC = need('friends-sub.js'), INBOX_SRC = need('myhome-inbox.js'), HTML = need('desk-companion-prototype.html');
const SH = (() => { const w = {}; new Function('window', 'module', need('safe-html.js'))(w, undefined); return w.TwSafeHtml; })();
const load = (src) => { const w = {}; new Function('window', 'TwSafeHtml', src)(w, SH); return w.TwLobbyFriendsUi; };
const TIER = (doc) => { const w = {}; new Function('window', 'module', 'document', need('lv-tier.js'))(w, undefined, doc); return w.TwLvTier.createLvTier({ starFromRemote: (f) => (f.cyc >= 1 ? { cyc: f.cyc, lv: f.clv, color: '#abc' } : null), lvStarStr: (n) => '★' + n }); };   // 배지는 진짜 모듈
const FS = (() => { const w = {}; new Function('window', 'module', 'console', FS_SRC)(w, undefined, { warn(){}, log(){} }); return w.TwFriendsSub; })();

/* 방 판단은 앱이 넘기는 진짜 함수 둘을 그대로 쓴다 */
const fnOf = (name) => { const m = INBOX_SRC.match(new RegExp('function ' + name + '\\(f\\)\\{[\\s\\S]*?\\n\\}')); if(!m){ say('  ? 못 찾음 — ' + name); process.exit(2); } return new Function('return ' + m[0])(); };
const tagOf = fnOf('_friendRoomTag'), inRoomOf = fnOf('_friendInRoom');
const RULES = { inRoom: inRoomOf, tagOf, nameOf: (f) => String(f.name || '이름 없음') };

const IDS = { a: {}, b: {}, c: {}, d: {}, e: {}, f: {} };
const NAMES = { a: { name: '하늘', level: 12, avatar: 'https://example.test/a.png' }, b: { name: '가람', level: null }, c: { name: '나비<b>', level: 3, avatar: 'javascript:alert(1)' }, d: { name: '바다', level: 5 }, e: { name: '다솜', level: 7 }, f: { name: '라온', level: 999, cyc: 1, clv: 5 } };
const PRESENCE = {
  a: { online: true, room: 'PLAY-MFEG', inRoom: true, locked: false },
  b: { online: true, room: null, inRoom: true, locked: false },          // 시크릿룸 — 코드가 안 온다
  c: { online: true, room: 'PLAY-9XRA', inRoom: true, locked: true },
  d: { online: true, room: null, inRoom: false, locked: false },         // 온라인 · 방에 없음
  e: { online: false, room: null, inRoom: false, locked: false },
  f: { online: true, room: 'SCRT-ABCD', inRoom: true, locked: true },    // 시크릿룸 코드가 실려 와도 보이면 안 된다
};

function mkDom(){
  const byId = {};
  const node = (tag, id) => {
    const n = { tag, id, children: [], hidden: false, className: '', attrs: {}, style: { setProperty(k, v){ this[k] = v; }, removeProperty(k){ delete this[k]; } }, listeners: {}, scrollTop: 0, _text: '',
      get textContent(){ return this._text + this.children.map((c) => c.textContent).join(''); },
      set textContent(v){ this._text = String(v); this.children = []; },
      set innerHTML(_v){ throw new Error('innerHTML 을 쓰면 안 된다'); },
      appendChild(c){ this.children.push(c); return c; },
      setAttribute(k, v){ this.attrs[k] = v; },
      addEventListener(t, f){ (this.listeners[t] = this.listeners[t] || []).push(f); },
      all(cls){ const out = []; (function walk(x){ for(const c of x.children){ if((' ' + c.className + ' ').includes(' ' + cls + ' ')) out.push(c); walk(c); } })(this); return out; },
    };
    return n;
  };
  const doc = { popup: null, getElementById: (id) => byId[id] || (byId[id] = node('div', id)), createElement: (t) => node(t), createTextNode: (s) => { const n = node('#text'); n.textContent = s; return n; }, querySelector: (s) => (s === '.app-popup-ov' ? doc.popup : null) };
  doc.getElementById('lobbyFriendsWin').hidden = true;
  return doc;
}
const flush = async () => { for(let i = 0; i < 12; i++) await Promise.resolve(); };

/** 앱과 같은 배선 — friends-sub 는 진짜, 서버 쪽만 가짜 */
async function mk(src, o){
  o = o || {};
  const doc = mkDom(), $ = (id) => doc.getElementById(id);
  const E = { doc, $, friends: {}, asked: [], inRoom: false, roomFns: [], esc: null, watching: 0, retries: 0, pres: null, sub: null };
  const fsub = FS.createFriendsSub({
    subscribe: (_id, ok, err) => { E.sub = { ok, err }; if(!o.holdList) ok(o.ids || IDS); return () => {}; },
    fetchOnce: async () => ({}), listFriends: async () => NAMES, readFriend: async () => null, setFavorite: async () => true,
    watchPresence: (_id, _ids, onChange, onStatus) => { E.watching++; E.pres = { onChange, onStatus }; onStatus('waiting'); return () => { E.watching--; }; },
    readPresence: async () => ({}), retryPresence: () => { E.retries++; return true; }, watchProfile: () => () => {}, readProfile: async () => null,
    current: () => E.friends, setFriends: (v) => { E.friends = v; }, getMyUserId: () => 'ME', toast(){}, notifyError(){},
    setTimer: () => 0, clearTimer(){}, onUnload(){},
  });
  fsub.start('ME', (f) => { E.friends = f; }, () => {});
  await flush();
  E.ui = load(src).createLobbyFriendsUi({ document: doc, friends: () => E.friends, friendsSub: fsub, friendInRoom: inRoomOf, friendRoomTag: tagOf,
    shownName: (n) => String(n || '이름 없음'), friendLvBadgeEl: TIER(doc).friendLvBadgeEl, askVisit: (fid) => E.asked.push(fid),
    inRoom: () => E.inRoom, onRoomChanged: (fn) => E.roomFns.push(fn), escRegisterWindow: (w) => { E.esc = w; } });
  E.text = () => $('lobbyFriendsList').textContent;
  E.live = () => { E.pres.onChange(PRESENCE); E.pres.onStatus('live'); };
  E.click = (id) => { const n = $(id); if(n.onclick) n.onclick(); for(const f of n.listeners.click || []) f(); };
  return E;
}

async function judge(src, quiet){
  const res = [];
  const t = (ok, msg) => { res.push([!!ok, msg]); if(!quiet) chk(!!ok, msg); };
  const M = load(src);

  if(!quiet) say('── 1. 순수');
  const all = {}; for(const k of Object.keys(IDS)) all[k] = Object.assign({}, NAMES[k], PRESENCE[k]);
  const rows = M.rowsOf(all, RULES);
  t(rows.map((r) => r.fid).join() === 'c,a,b,f', '★ 방에 있는 친구만 · 갈 수 있는 친구 먼저 · 이름순');
  t(rows.filter((r) => !r.code).map((r) => r.fid + r.locked).join() === 'bfalse,ffalse', '★ 시크릿룸은 코드가 없고 잠금 표시도 없다');
  t(M.rowsOf(null, RULES).length === 0 && M.rowsOf({}, RULES).length === 0, '친구가 없으면 빈 목록');
  const v = (o) => M.viewOf(Object.assign({ listStatus: 'ready', listLoading: false, presence: 'live', friendCount: 3, rowCount: 0 }, o));
  t(v({}) === 'empty' && v({ rowCount: 1 }) === 'list', '접속 상태를 받음 — 없음 · 목록');
  t(v({ presence: 'waiting' }) === 'loading' && v({ presence: 'waiting', rowCount: 2 }) === 'list', '★ 접속 상태를 기다리는 중은 «없음» 이 아니다');
  t(v({ presence: 'failed', rowCount: 2 }) === 'failed' && v({ presence: 'idle' }) === 'failed', '★ 접속 상태를 못 받으면 못 불러옴');
  t(v({ listStatus: 'error', listLoading: true }) === 'failed' && v({ listLoading: true }) === 'loading', '목록을 못 받음 · 받는 중');
  t(v({ friendCount: 0, presence: 'idle' }) === 'empty', '친구가 0명이면 접속 상태를 안 들어도 «없음»');

  if(!quiet) say('── 2. 화면');
  let E = await mk(src);
  t(E.watching === 0, '열기 전에는 접속 상태를 듣지 않는다');
  E.click('lobbyFriends'); await flush();
  t(!E.$('lobbyFriendsWin').hidden && E.watching === 1 && E.text() === M.TEXT.loading, '★ 버튼을 누르면 열리고 그때부터 듣는다 · 받기 전은 «불러오는 중»');
  E.live();
  const go = E.$('lobbyFriendsList').all('lb-fr-go');
  t(go.map((b) => b.textContent).join('|') === '🔒 PLAY-9XRA ›|PLAY-MFEG ›', '★ 비밀번호 방은 🔒 코드 · 아니면 코드만');
  t(E.$('lobbyFriendsList').all('lb-fr-on').length === 2 && E.$('lobbyFriendsList').all('lb-fr-on').every((n) => n.textContent === '온라인' && !n.onclick) && !E.text().includes('SCRT'), '★ 시크릿룸은 «온라인» 글자뿐 — 코드가 없고 누를 수 없다');
  t(E.$('lobbyFriendsTitle').textContent === '친구 목록 · 4명' && E.text().includes('나비<b>') && E.text().includes('하늘Lv12') && E.text().includes('가람온라인'), '제목에 인원 · 이름은 글로만 · 모르는 레벨은 안 적음');
  {
    const b = E.$('lobbyFriendsList').all('mh-flv')[2];
    t(b.textContent === '★15' && b.style['--pre-c'] === '#abc' && !E.text().includes('999'), '★ 회차 친구는 별 + 이번 바퀴 레벨 · 고른 색(누적 999 아님)');
  }
  {
    const ava = E.$('lobbyFriendsList').all('lb-fr-ava');
    t(ava[0].children.length === 0 && ava[0].textContent === '🙂' && ava[1].children.length === 1 && ava[1].children[0].src === 'https://example.test/a.png', '★ 사진은 허용된 그림 주소만 · 아니면 🙂');
  }
  go[0].onclick();
  t(E.asked.join() === 'c', '★ 코드를 누르면 그 친구에게 놀러 가기');
  E.$('lobbyFriendsList').scrollTop = 40;
  E.pres.onChange({ a: { online: false, room: null, inRoom: false, locked: false } });
  t(!E.text().includes('하늘') && E.$('lobbyFriendsList').scrollTop === 40, '열려 있는 동안 친구가 나가면 목록에서 빠진다 · 스크롤 자리 유지');
  E.pres.onStatus('failed');
  t(E.text().startsWith(M.TEXT.failed) && E.$('lobbyFriendsTitle').textContent === '친구 목록', '★ 접속 상태를 못 받으면 «불러오지 못했어요»');
  E.$('lobbyFriendsList').all('lc-btn')[0].onclick(); await flush();
  E.live();
  t(E.watching === 1 && E.$('lobbyFriendsList').all('lb-fr-row').length === 4, '★ [다시 시도] — 듣기를 하나만 다시 걸고 목록이 나온다');

  E.doc.popup = {}; const escWhilePopup = E.esc.isOpen(); E.doc.popup = null;
  t(!escWhilePopup && E.esc.isOpen(), '놀러 가기 창이 떠 있으면 ESC 는 그 창의 것');
  for(const [name, act] of [['✕', () => E.click('lobbyFriendsClose')], ['같은 버튼', () => E.click('lobbyFriends')], ['방 찾기 창 닫기', () => E.click('inviteClose')], ['방 만들기', () => E.click('lobbyCreate')], ['ESC', () => E.esc.close()],
    ['방 입장', () => { E.inRoom = true; E.roomFns.forEach((f) => f()); }]]){
    E.inRoom = false;
    if(E.$('lobbyFriendsWin').hidden) E.ui.open();
    act();
    t(E.$('lobbyFriendsWin').hidden && E.watching === 0, '★ 닫힘 · 듣기 끝 — ' + name);
  }
  E.inRoom = true; E.ui.open();
  t(E.$('lobbyFriendsWin').hidden && E.watching === 0, '방 안에서는 열리지 않는다');
  E.inRoom = false; E.ui.open(); E.roomFns.forEach((f) => f());
  t(!E.$('lobbyFriendsWin').hidden, '방 밖에서 온 방 바뀜 알림에는 안 닫힌다');

  E = await mk(src, { holdList: true });
  E.ui.open();
  t(E.text() === M.TEXT.loading, '친구 목록을 받는 중');
  E.sub.err(new Error('x'));
  t(E.text().startsWith(M.TEXT.failed), '★ 열린 채 친구 목록 받기가 실패하면 «불러오지 못했어요» 로 바뀐다');
  E.$('lobbyFriendsList').all('lc-btn')[0].onclick();
  t(E.text() === M.TEXT.loading, '  [다시 시도] 는 다시 받는다');
  E.sub.ok(IDS); await flush(); E.live();
  t(E.$('lobbyFriendsList').all('lb-fr-row').length === 4, '  받으면 목록');

  E = await mk(src); E.ui.open(); await flush(); E.pres.onStatus('live');
  t(E.text() === M.TEXT.empty, '방에 있는 친구가 없으면 «지금 방에 있는 친구가 없어요»');
  return res;
}

(async () => {
  await judge(SRC, false);

  say('── 3. html');
  const at = (s) => HTML.indexOf(s);
  chk(at('id="lobbyQuick"') > 0 && at('id="lobbyQuick"') < at('id="lobbyFriends"') && at('id="lobbyFriends"') < at('id="inviteCode"'), '[친구 목록] 은 [빠른시작] 바로 아래');
  chk(at('id="lobbyMain"') < at('id="lobbyFriendsWin"') && at('id="lobbyFriendsWin"') < at('id="roomCreatePanel"'), '창은 로비 안(방 만들기 화면에서 같이 숨는다)');
  chk(at('parts/room/lobby-friends-ui.js') > 0 && at('parts/room/lobby-friends-ui.js') < at('src="parts/app.js"'), 'app.js 보다 먼저 싣는다');

  say('── 4. mutation test');
  const MUT = [
    ['    .filter((fid) => rules.inRoom(friends[fid]))\n', '', '방에 없는 친구도 보임'],
    ["(!a.code - !b.code) || ", '', '갈 수 있는 친구가 먼저가 아님'],
    ["locked: !!code && f.locked === true", 'locked: false', '🔒 가 안 붙음'],
    ["  if(!r.code){ row.appendChild(el('span', 'lb-fr-on', TEXT.secret)); return row; }\n", '', '시크릿룸에 누를 버튼이 생김'],
    ["return s.rowCount ? 'list' : 'loading';", "return s.rowCount ? 'list' : 'empty';", '받기 전을 «없음» 으로 그림'],
    ["  return 'failed';\n}", "  return 'empty';\n}", '못 받음을 «없음» 으로 그림'],
    ['  friendsSub.close(SUB_KEY);\n}\n/* 닫았다', '}\n/* 닫았다', '닫아도 계속 들음'],
    ["['inviteClose', 'lobbyCreate']", "['inviteClose']", '방 만들기로 가도 계속 들음'],
    ["['inviteClose', 'lobbyCreate']", "['lobbyCreate']", '방 찾기 창을 닫아도 계속 들음'],
    ['deps.onRoomChanged(() => { if(inRoom()) close(); });\n', '', '방에 들어가도 계속 들음'],
    ['if(inRoom()) close();', 'close();', '방 밖 알림에도 닫힘'],
    ['  if(inRoom()) return;\n', '', '방 안에서도 열림'],
    [" && !doc.querySelector('.app-popup-ov')", '', 'ESC 가 놀러 가기 창 대신 목록을 닫음'],
    ["  friendsSub.open(SUB_KEY, paint, paint);\n  paint();\n}\nfunction close", "  friendsSub.open(SUB_KEY, paint);\n  paint();\n}\nfunction close", '목록 받기 실패를 못 그림'],
    ["TwSafeHtml.safeUrl(r.avatar, 'image')", 'r.avatar', '사진 주소를 안 거름'],
    ['askVisit(r.fid)', 'askVisit(r.name)', '다른 값으로 놀러 가기'],
    ['    list.scrollTop = top;', '    list.scrollTop = 0;', '바뀔 때마다 맨 위로'],
  ];
  for(const [a, b, why] of MUT){
    const src = SRC.replace(a, () => b);
    if(src === SRC){ chk(false, '바꿀 자리를 못 찾음 — ' + why); continue; }
    let red = false;
    try{ red = (await judge(src, true)).some((r) => !r[0]); }catch(_){ red = true; }
    chk(red, why + ' → 빨강');
  }
  say('');
  say('통과 ' + pass + ' · 실패 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
