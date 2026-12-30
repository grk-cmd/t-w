/* sim-recent-rooms.js — 🕘 최근 들어간 방(room/recent-rooms.js · recent-rooms-ui.js)
   [무엇을 지키나] 방에 연결되면 이 PC 에 최근 방 3개를 남기고, 로비 코드 칸을 비운 채 누르면 펼쳐서 바로 들어간다.
     계정마다 따로 저장해 한 PC 를 둘이 써도 앞 사람의 방 코드(시크릿룸 포함)가 안 보인다.
   ・1절: 순수 함수 — 방 코드 모양은 room-entry 의 진짜 isRoomCode · add(맨 앞 · 같은 방 올림 · 3개 · 틀린 코드) · parse(망가진 글 · 틀린 줄 · 중복 · 상한) · agoText 경계값
   ・2절: 저장 — 계정마다 다른 키 · 로그인 전엔 기록 · 목록 없음 · 저장소가 막혀도 안 던짐
   ・3절: 화면 — 진짜 UI 를 가짜 DOM 에서 돌린다(빈 칸이면 펼침 · 글자 치면 접힘 · 줄 누르면 입장 · 목록 없으면 숨김 · ESC · 제목은 글로만)
   ・2-2절: 🔑 코드 기억 열쇠 — 시크릿룸에 들어오면 서버 열쇠 id 를 그 줄에 붙인다(공개 방은 묻지 않음 · 못 받으면 E-ROOM-14 · 계정이 바뀌면 안 붙임) · dropKey
   ・3-3절: 🔑 줄 — 묻지 않고 서버 코드로 들어감 · 지워졌으면 key 를 버리고 «지워졌어요» 로 묻기 · 실패는 E-ROOM-15
   ・3-2절: 기록하는 제목 — app.js 연결 줄을 진짜 room-settings · banned-words 로 돌림(금칙어면 «○○ 님의 방»)
   ・(4절 걷음) 연결 글자 대조(room-entry 알림 자리 · app.js 가 기록 · UI 를 거는 줄 · html 순서 · 칸 위치)와 그 mutation test. 싣는 순서 · 만드는 줄은 smoke 가 html 차례대로 실어 app.js 를 돌려 본다.
   ・5절: mutation test
   [실행] node checks/run.js sim-recent-rooms */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, path.basename(f)]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const SRC = { mod: read('room/recent-rooms.js'), ago: read('shared/ago-text.js'), ui: read('room/recent-rooms-ui.js'), entry: read('room/room-entry.js'), app: read('app.js'),
  settings: read('room/room-settings.js'), state: read('room/room-state.js'), banned: read('shared/banned-words.js') };
for (const k of Object.keys(SRC)) if (SRC[k] == null) { say('  ? 원본 못 찾음 — ' + k); process.exit(2); }

const loadMod = (src) => { const m = { exports: {} }; new Function('window', 'module', src)(undefined, m); return m.exports; };
const loadUi = (src) => { const w = {}; new Function('window', src)(w); return w.TwRecentRoomsUi; };
/* 방 코드 모양 판정 — room-entry 의 진짜 isRoomCode(정본 ROOM_CODE_RE · ROOM_CODE_BODY_RE 와 함께)를 떼어 돌린다 */
function grabFn(src, head){
  const i = src.indexOf(head); if (i < 0) return null;
  let k = src.indexOf('{', i + head.length - 1), d = 0;
  for (; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); }
  return null;
}
const grabLine = (src, head) => { const i = src.indexOf(head); return i < 0 ? null : src.slice(i, src.indexOf('\n', i)); };
/* 시크릿룸 코드인가 — room-state.js 의 진짜 공용 판정 */
function loadIsSecret(state){ const w = {}; new Function('window', state)(w); return w.TwRoomState.isSecretCode; }
function loadSecretCode(entry){
  const parts = [grabLine(entry, 'const ROOM_CODE_BODY_RE ='), grabFn(entry, 'function _secretBodyOf(typed){'), grabFn(entry, 'function secretCodeFrom(typed){')];
  if (parts.some(x => !x)) throw new Error('room-entry.js 에서 _secretBodyOf · secretCodeFrom 을 못 찾음');
  return new Function(parts.join('\n') + '\nreturn secretCodeFrom;')();
}
function loadIsCode(entry){
  const parts = [grabLine(entry, 'const ROOM_CODE_RE ='), grabLine(entry, 'const ROOM_CODE_BODY_RE ='), grabFn(entry, 'function isRoomCode(code){')];
  if (parts.some(x => !x)) throw new Error('room-entry.js 에서 ROOM_CODE_RE · ROOM_CODE_BODY_RE · isRoomCode 를 못 찾음');
  return new Function(parts.join('\n') + '\nreturn isRoomCode;')();
}

/* 가짜 DOM — 쓰는 것만 */
function mkDoc(){
  const els = {};
  const mk = (tag) => {
    const L = {};
    const e = { tag, children: [], hidden: false, value: '', className: '', title: '', type: '', _text: '',
      appendChild(c){ this.children.push(c); return c; },
      addEventListener(t, fn){ (L[t] = L[t] || []).push(fn); },
      fire(t, ev){ (L[t] || []).forEach(fn => fn(Object.assign({ preventDefault(){ ev && (ev._pd = true); }, stopPropagation(){ ev && (ev._sp = true); } }, ev || {}))); },
      get textContent(){ return this._text + this.children.map(c => c.textContent).join(''); },
      set textContent(v){ this._text = String(v); this.children = []; },
      set innerHTML(v){ throw new Error('innerHTML 금지'); },
    };
    return e;
  };
  els.inviteCode = mk('input'); els.lobbyRecent = mk('div');
  return { els, getElementById: (id) => els[id] || null, createElement: mk };
}
const rows = (box) => box.children.filter(c => c.className === 'lb-recent-row');

const MIN = 60000, HOUR = 60 * MIN;
async function judge(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  try {
    const M = loadMod(src.mod);
    const agoText = loadMod(src.ago).agoText;
    const isC = loadIsCode(src.entry);
    t(isC('WORK-AB2C') && isC('PLAY-1234') && isC('COZY-ZZ99') && isC('SCRT-AB2C') && !isC('ABCD-1234') && !isC('SCRT-AB') && !isC('work-ab2c') && !isC(null) && !isC('WORK-AB2C*'), 'isRoomCode(room-entry) — 공개 방 · 시크릿룸만 · 모르는 접두어 · 짧음 · 소문자 · null · 별표는 아님');
    const isS = loadIsSecret(src.state);
    const add = (l, c, ti, at) => M.add(l, c, ti, at, isC, isS), parse = (raw) => M.parse(raw, isC, isS);
    /* 1절 */
    let L = add([], 'WORK-AB2C', '조용한 방', 100);
    L = add(L, 'PLAY-K3MM', '수다방', 200);
    t(L.map(x => x.code).join() === 'PLAY-K3MM,WORK-AB2C', 'add — 새 방이 맨 앞');
    L = add(L, 'WORK-AB2C', '조용한 방 2', 300);
    t(L.map(x => x.code).join() === 'WORK-AB2C,PLAY-K3MM' && L[0].title === '조용한 방 2' && L[0].at === 300, '  같은 방은 한 줄로 · 맨 앞으로 · 제목과 시각은 새 것');
    L = add(add(L, 'COZY-1111', '', 400), 'SCRT-2222', '비밀', 500);
    t(L.length === 3 && L.map(x => x.code).join() === 'SCRT-****,COZY-1111,WORK-AB2C' && !/2222/.test(JSON.stringify(L)), '★ 최대 3개 — 가장 오래된 것이 빠진다 · 시크릿룸은 «SCRT-****» 로만 남는다(진짜 코드는 적지 않는다)');
    {
      let S2 = add(add([], 'SCRT-2222', '비밀', 1), 'SCRT-3333', '다른 비밀', 2);
      t(S2.length === 2 && S2.every(x => x.code === M.SECRET_MASK), '  시크릿룸 둘(제목이 다름)은 두 줄');
      S2 = add(S2, 'SCRT-9999', '비밀', 3);
      t(S2.length === 2 && S2[0].title === '비밀' && S2[0].at === 3, '  제목이 같은 시크릿룸 줄은 한 줄로 · 맨 앞으로');
      const old = parse(JSON.stringify([{ code: 'SCRT-QQQ2', title: '옛 줄', at: 9 }, { code: 'SCRT-****', title: '가린 줄', at: 8 }, { code: 'WORK-AB2C', title: 'a', at: 7 }]));
      t(old.map(x => x.code).join() === 'SCRT-****,SCRT-****,WORK-AB2C' && !/QQQ2/.test(JSON.stringify(old)), '★ parse — 옛 판이 남긴 진짜 시크릿룸 코드는 가린 줄로 바꾼다 · 가린 줄은 그대로 읽는다');
      const sc = loadSecretCode(src.entry);
      t(sc('ab2c') === 'SCRT-AB2C' && sc(' AB2C* ') === 'SCRT-AB2C' && sc('SCRT-AB2C') === 'SCRT-AB2C' && sc('SCRTAB2C') === 'SCRT-AB2C' && sc('SCRT') === 'SCRT-SCRT' && sc('AB 2C') === 'SCRT-AB2C',
        'secretCodeFrom(room-entry — 시크릿룸 칸과 같은 한 규칙) — 4자리 · 끝 별표 · 접두어째 · 붙여 쓴 접두어 · 본문이 SCRT 인 코드 · 섞인 공백');
      t(sc('') === null && sc('AB2') === null && sc('AB2CD') === null && sc(null) === null && sc('****') === null && sc('SCRT-AB') === null, '  빈 글 · 3자리 · 5자리 · null · 별표뿐 · 접두어 + 2자리 → null');
    }
    t(add(L, 'WORK-AB', 'x', 1).map(x => x.code).join() === L.map(x => x.code).join() && add(L, null, 'x', 1).length === 3 && add(L, 'work-ab2c', 'x', 1)[0].code === 'SCRT-****', '  틀린 코드(짧음 · null · 소문자)는 안 넣는다');
    t(add([], 'WORK-AB2C', ' ' + '가'.repeat(50) + ' ', 1)[0].title === '가'.repeat(40) && add([], 'WORK-AB2C', null, 1)[0].title === '', '  제목은 다듬어 40자까지 · 없으면 빈 글');
    t(parse('') .length === 0 && parse('{망가짐').length === 0 && parse('{"a":1}').length === 0 && parse('null').length === 0, 'parse — 빈 글 · 망가진 글 · 배열 아님 → 빈 목록');
    const raw = JSON.stringify([{ code: 'WORK-AB2C', title: 'a', at: 5 }, { code: 'bad' , at: 5 }, { code: 'WORK-AB2C', title: 'dup', at: 4 }, { code: 'PLAY-1234', at: 0 }, { code: 'PLAY-5678', title: 7, at: 3 }, { code: 'COZY-9999', at: 2 }, { code: 'SCRT-0000', at: 1 }, { code: 'ABCD-1111', at: 9 }]);
    const P = parse(raw);
    t(P.map(x => x.code).join() === 'WORK-AB2C,PLAY-5678,COZY-9999' && P[1].title === '', '  틀린 줄 · 중복 · 시각 0 은 버리고 · 제목이 글이 아니면 빈 글 · 3개까지');
    t(agoText(0) === '방금' && agoText(59999) === '방금' && agoText(MIN) === '1분 전' && agoText(59 * MIN) === '59분 전' && agoText(HOUR) === '1시간 전' && agoText(23 * HOUR + 59 * MIN) === '23시간 전' && agoText(24 * HOUR) === '1일 전' && agoText(-5) === '방금', 'agoText — 경계값(1분 · 1시간 · 1일 · 음수)');

    /* 2절 */
    const store = new Map();
    let uid = 'U1', clock = 1000;
    const S = { getItem: (k) => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, v) };
    const NOKEY = { learnKey: async () => { throw new Error('부르면 안 됨'); }, notifyError: () => { throw new Error('부르면 안 됨'); } };
    const R = M.createRecentRooms(Object.assign({ storage: S, getMyUserId: () => uid, now: () => clock, isRoomCode: isC, isSecretCode: isS }, NOKEY));
    R.record('WORK-AB2C', '조용한 방');
    t(store.has('tw.recentRooms.U1') && R.list()[0].code === 'WORK-AB2C' && R.list()[0].at === 1000, '저장 — tw.recentRooms.<내 id> 에');
    uid = 'U2';
    t(R.list().length === 0, '★ 다른 계정이면 앞 사람 목록이 안 보인다');
    R.record('PLAY-K3MM', 'b');
    uid = 'U1';
    t(R.list().map(x => x.code).join() === 'WORK-AB2C', '  계정마다 따로 쌓인다');
    uid = null; const before = store.size;
    R.record('COZY-1111', 'x');
    t(R.list().length === 0 && store.size === before, '  로그인 전 — 기록도 목록도 없음');
    uid = 'U1';
    const Rbad = M.createRecentRooms({ storage: { getItem(){ throw new Error('막힘'); }, setItem(){ throw new Error('막힘'); } }, getMyUserId: () => 'U1', now: () => 1, isRoomCode: isC, isSecretCode: isS, ...NOKEY });
    let threw = false; try { Rbad.record('WORK-AB2C', 'x'); Rbad.list(); } catch (_) { threw = true; }
    t(!threw && Rbad.list().length === 0, '  저장소가 막혀도 던지지 않는다(입장은 그대로)');
    {
      const st2 = new Map([['tw.recentRooms.U9', JSON.stringify([{ code: 'SCRT-QQQ2', title: '옛 줄', at: 5 }, { code: 'WORK-AB2C', title: 'a', at: 4 }])]]);
      let writes = 0;
      const R9 = M.createRecentRooms({ storage: { getItem: (k) => st2.get(k) || null, setItem: (k, v) => { writes++; st2.set(k, v); } }, getMyUserId: () => 'U9', now: () => 10, isRoomCode: isC, isSecretCode: isS, ...NOKEY });
      const got = R9.list();
      t(got[0].code === M.SECRET_MASK && !/QQQ2/.test(st2.get('tw.recentRooms.U9')) && writes === 1, '★ 옛 판이 남긴 진짜 시크릿룸 코드 — 읽을 때 이 PC 저장본에서도 지운다(한 번)');
      R9.list();
      t(writes === 1, '  이미 가린 저장본은 다시 쓰지 않는다');
      R9.record('WORK-AB2C', '제목에 "SCRT-AB2C" 가 든 방'); const wN = writes; R9.list(); R9.list();
      t(writes === wN, '  제목에 SCRT- 글자가 들어 있어도 읽을 때 다시 쓰지 않는다(코드 칸만 본다)');
      R9.record('SCRT-ZZ99', '새 비밀');
      t(!/ZZ99/.test(st2.get('tw.recentRooms.U9')) && R9.list()[0].title === '새 비밀', '★ 시크릿룸에 들어가도 저장본에 코드가 안 남는다');
    }

    /* 2-2절 — 🔑 열쇠 */
    {
      const K = 'k_AB-12';
      t(add([], 'SCRT-2222', '비밀', 1)[0].key === undefined && M.add([], 'SCRT-2222', '비밀', 1, isC, isS, K)[0].key === K, 'add — 열쇠를 주면 시크릿룸 줄에 붙는다 · 안 주면 없다');
      t(M.add([], 'WORK-AB2C', 'a', 1, isC, isS, K)[0].key === undefined && M.add([], 'SCRT-2222', 'a', 1, isC, isS, '')[0].key === undefined && M.add([], 'SCRT-2222', 'a', 1, isC, isS, 7)[0].key === undefined, '  공개 방 줄 · 빈 열쇠 · 글이 아닌 열쇠는 붙이지 않는다(모양은 secret-remember.js 한 곳이 본다)');
      t(add(M.add([], 'SCRT-2222', '비밀', 1, isC, isS, K), 'SCRT-2222', '비밀', 2)[0].key === undefined, '  다시 들어간 줄은 앞 열쇠를 이어 받지 않는다(이번에 서버가 준 것만)');
      const pk = parse(JSON.stringify([{ code: 'SCRT-****', title: 'a', at: 3, key: K }, { code: 'WORK-AB2C', title: 'b', at: 2, key: K }, { code: 'SCRT-****', title: 'c', at: 1, key: 5 }]));
      t(pk[0].key === K && pk[1].key === undefined && pk[2].key === undefined, 'parse — 열쇠는 가린 줄에 글일 때만 읽는다');
      const st3 = new Map(); let u3 = 'U3', c3 = 50; const learned = [], errs = []; let learnAns = K, hold = null;
      const R3 = M.createRecentRooms({ storage: { getItem: (k) => st3.get(k) || null, setItem: (k, v) => st3.set(k, v) }, getMyUserId: () => u3, now: () => c3, isRoomCode: isC, isSecretCode: isS,
        learnKey: (code) => { learned.push(code); if (hold) return hold; if (learnAns instanceof Error) return Promise.reject(learnAns); return Promise.resolve(learnAns); },
        notifyError: (code) => errs.push(code) });
      await R3.recordJoined('WORK-AB2C', '공개');
      t(learned.length === 0 && R3.list()[0].code === 'WORK-AB2C', '★ recordJoined — 공개 방은 서버에 열쇠를 묻지 않는다');
      c3 = 60; await R3.recordJoined('SCRT-AB2C', '비밀');
      t(learned.join() === 'SCRT-AB2C' && R3.list()[0].key === K && !/AB2C/.test(st3.get('tw.recentRooms.U3').replace('WORK-AB2C', '')), '★ 시크릿룸 — 서버가 준 열쇠를 그 줄에 붙인다 · 코드는 여전히 안 남는다');
      learnAns = null; c3 = 70; await R3.recordJoined('SCRT-AB2C', '비밀');
      t(R3.list()[0].key === undefined && R3.list()[0].at === 70, '  기억 안 해 줌(null) — 줄은 열쇠 없이');
      learnAns = new Error('down'); c3 = 80; await R3.recordJoined('SCRT-ZZ11', '다른 비밀');
      t(errs.join() === 'E-ROOM-14' && R3.list()[0].title === '다른 비밀' && R3.list()[0].key === undefined, '★ 열쇠를 못 받음 — E-ROOM-14 · 줄은 열쇠 없이 남는다');
      learnAns = K; let rel; hold = new Promise((r) => { rel = r; }); c3 = 90;
      const pend = R3.recordJoined('SCRT-QQ22', '셋째');
      t(R3.list()[0].title === '셋째', '  서버 답을 기다리지 않고 바로 적는다(들어간 차례대로)');
      st3.set('tw.recentRooms.U4', JSON.stringify([{ code: 'SCRT-****', title: '셋째', at: 90 }]));   // 다음 계정에도 같은 모양의 줄이 있어도
      u3 = 'U4'; rel(K); await pend; u3 = 'U3'; hold = null;
      t(R3.list()[0].key === undefined && !/k_AB/.test(st3.get('tw.recentRooms.U4')), '★ 답을 기다리는 사이 계정이 바뀜 — 어느 계정에도 열쇠를 붙이지 않는다');
      c3 = 100; await R3.recordJoined('SCRT-QQ22', '셋째');
      t(R3.list()[0].key === K, '  (다시) 열쇠가 붙음');
      /* 시크릿룸 줄은 코드가 다 «SCRT-****» — 열쇠는 이번 입장 줄에만 */
      {
        const st5 = new Map([['tw.recentRooms.U5', JSON.stringify([{ code: 'SCRT-****', title: '옛 비밀', at: 10 }])]]); let h5 = null, c5 = 20;
        const R5 = M.createRecentRooms({ storage: { getItem: (k) => st5.get(k) || null, setItem: (k, v) => st5.set(k, v) }, getMyUserId: () => 'U5', now: () => c5, isRoomCode: isC, isSecretCode: isS,
          learnKey: () => (h5 ? new Promise((r) => h5.push(r)) : Promise.resolve('KA')), notifyError: () => {} });
        await R5.recordJoined('SCRT-AA11', '새 비밀');
        const l5 = R5.list();
        t(l5[0].title === '새 비밀' && l5[0].key === 'KA' && l5[1].title === '옛 비밀' && l5[1].key === undefined, '★ 시크릿룸 줄이 여럿 — 열쇠는 이번에 들어간 줄에만(다른 시크릿룸 줄로 남의 방에 들어가지 않게)');
        h5 = []; c5 = 30; const p5 = R5.recordJoined('SCRT-BB22', '늦는 비밀');
        c5 = 31; R5.record('SCRT-CC33', '끼어듦1'); c5 = 32; R5.record('SCRT-DD44', '끼어듦2'); c5 = 33; R5.record('SCRT-EE55', '끼어듦3');
        h5[0]('KB'); await p5;
        t(R5.list().every((r) => r.key === undefined) && R5.list().length === 3 && !/늦는/.test(st5.get('tw.recentRooms.U5')), '★ 답을 기다리는 사이 그 줄이 밀려남 — 늦은 열쇠를 어느 줄에도 붙이지 않는다');
      }
      R3.dropKey(K);
      t(R3.list()[0].key === undefined && R3.list()[0].title === '셋째' && R3.list().length === 3, '★ dropKey — 그 줄은 남기고 열쇠만 버린다');
    }

    /* 3절 */
    const U = loadUi(src.ui);
    const doc = mkDoc(), joined = []; let joining = false, overtaken = false;   // overtaken: 받는 사이 다른 입장이 시작됨 · joining: room-entry 의 «입장 중» 깃발(진짜 막기는 sim-room-code-len)
    let list = [{ code: 'WORK-AB2C', title: '<b>조용</b>', at: 1000 - 2 * HOUR }, { code: M.SECRET_MASK, title: '비밀방', at: 1000 }];
    const asks = []; let answer = null;
    const dropped = [], uiErrs = [], opened = []; let openAns = null;
    U.createRecentRoomsUi({ document: doc, recent: { list: () => list, dropKey: (k) => dropped.push(k) }, agoText: agoText, now: () => 1000, joinRoom: (c) => { if (!joining) joined.push(c); },
      joinRoomWith: async (get) => { if (joining) return false; joining = true; try { const c = await get(); if (overtaken) return false; if (c) joined.push(c); return true; } finally { joining = false; } },
      secretMask: M.SECRET_MASK, secretCodeFrom: loadSecretCode(src.entry), askCode: async (o) => { asks.push(o); return answer; },
      openKey: (k) => { opened.push(k); return openAns instanceof Error ? Promise.reject(openAns) : Promise.resolve(openAns); }, notifyError: (c) => uiErrs.push(c) });
    const inp = doc.els.inviteCode, box = doc.els.lobbyRecent;
    inp.fire('focus');
    t(!box.hidden && rows(box).length === 2 && /최근 들어간 방/.test(box.textContent), '칸을 누르면(빈 칸) 최근 방이 펼쳐진다');
    const r0 = rows(box)[0];
    t(r0.textContent === 'WORK-AB2C<b>조용</b>2시간 전' && r0.children[1]._text === '<b>조용</b>', '  줄 = 코드 · 제목(글 그대로 — HTML 로 안 읽힘) · 얼마 전');
    const md = {}; r0.fire('mousedown', md);
    t(md._pd === true, '  줄을 누르는 동안 칸이 포커스를 안 잃게(먼저 닫히지 않게)');
    rows(box)[0].fire('click');
    t(joined.join() === 'WORK-AB2C' && box.hidden && asks.length === 0, '★ 줄을 누르면 그 방으로 들어가고 접힌다(공개 방은 묻지 않는다)');
    inp.fire('focus');
    const rs = rows(box)[1];
    t(rs.children[0]._text === 'SCRT-****' && !/[A-Z0-9]{4}/.test(String(rs.title).replace('SCRT-', '')), '★ 시크릿룸 줄 — 코드는 «SCRT-****» · 마우스를 올린 글에도 코드가 없다');
    answer = null; rs.fire('click'); await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    t(asks.length === 1 && joined.length === 1 && box.hidden, '★ 시크릿룸 줄을 누르면 바로 들어가지 않고 코드를 묻는다 · 취소하면 안 들어간다');
    t(asks[0].validate('') !== null && asks[0].validate('AB2') !== null && asks[0].validate('ab2c') === null && asks[0].validate('AB2C*') === null, '  입력 창 — 4자리가 아니면 창 안에서 다시 묻는다 · «ab2c» · «AB2C*» 는 통과');
    inp.fire('focus'); answer = 'ab2c*'; rows(box)[1].fire('click'); await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    t(joined.join() === 'WORK-AB2C,SCRT-AB2C', '★ 코드를 넣으면 그 코드의 시크릿룸으로 들어간다(맞는지는 서버가 가른다)');
    inp.fire('focus'); inp.value = 'AB'; inp.fire('input');
    t(box.hidden, '  글자를 치면 접힌다');
    inp.value = ''; inp.fire('input');
    t(!box.hidden, '  다 지우면 다시 펼친다');
    const esc = { key: 'Escape' }; inp.fire('keydown', esc);
    t(box.hidden && esc._sp === true, '  ESC — 목록만 접고 모달까지 안 닫히게');
    inp.fire('focus'); inp.fire('blur');
    t(box.hidden, '  칸을 떠나면 접힌다');
    list = []; inp.fire('focus');
    t(box.hidden && rows(box).length === 0, '  최근 방이 없으면 안 펼친다');
    /* 3-3절 — 🔑 줄 */
    const tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
    list = [{ code: M.SECRET_MASK, title: '새벽 작업실', at: 1000, key: 'k1' }, { code: M.SECRET_MASK, title: '비밀방', at: 900 }];
    joined.length = 0; asks.length = 0;
    inp.fire('focus');
    t(rows(box)[0].children[0]._text === '🔑 SCRT-****' && rows(box)[1].children[0]._text === 'SCRT-****', '★ 🔑 — 기억된 시크릿룸 줄에만 열쇠가 보인다');
    openAns = 'SCRT-AB2C'; rows(box)[0].fire('click'); await tick();
    t(opened.join() === 'k1' && joined.join() === 'SCRT-AB2C' && asks.length === 0, '★ 🔑 줄을 누르면 코드를 묻지 않고 서버가 준 코드로 들어간다');
    inp.fire('focus'); openAns = null; answer = null; rows(box)[0].fire('click'); await tick();
    t(dropped.join() === 'k1' && asks.length === 1 && /지워졌어요/.test(asks[0].message) && joined.length === 1, '★ 기억이 지워짐 — 열쇠를 버리고 «지워졌어요» 로 코드를 묻는다');
    inp.fire('focus'); answer = 'zz99'; rows(box)[0].fire('click'); await tick();
    t(joined.join() === 'SCRT-AB2C,SCRT-ZZ99' && dropped.length === 2, '★ «지워졌어요» 창에 넣은 코드로 들어간다(창은 «입장 중» 이 풀린 뒤에 뜬다)');
    joined.length = 1; dropped.length = 1; asks.length = 1; opened.length = 2;
    joining = true; inp.fire('focus'); rows(box)[0].fire('click'); await tick(); joining = false;
    t(opened.length === 2 && dropped.length === 1 && asks.length === 1 && joined.length === 1, '★ 다른 방에 들어가는 중이면 🔑 를 눌러도 코드를 받지 · 버리지 · 묻지 않는다');
    overtaken = true; inp.fire('focus'); openAns = null; rows(box)[0].fire('click'); await tick(); overtaken = false;
    t(dropped.length === 2 && asks.length === 1, '  지워짐을 받는 사이 다른 방에 들어갔으면 — 열쇠만 버리고 코드를 묻지 않는다');
    dropped.length = 1; opened.length = 2;
    inp.fire('focus'); openAns = new Error('down'); rows(box)[0].fire('click'); await tick();
    t(uiErrs.join() === 'E-ROOM-15' && asks.length === 1 && joined.length === 1 && dropped.length === 1, '★ 코드를 못 받음 — E-ROOM-15 · 묻지도 버리지도 않는다(다시 누르면 된다)');
    inp.fire('focus'); answer = null; rows(box)[1].fire('click'); await tick();
    t(asks.length === 2 && asks[1].message === '이 시크릿룸의 코드 4자리를 입력해 주세요' && opened.length === 3, '  열쇠 없는 시크릿룸 줄은 예전처럼 묻는다');
  } catch (err) {
    t(false, '돌리다 오류 — ' + (err && err.message || err));
  }
  return r;
}

(async () => {
say('── 1 ~ 3. 규칙 · 저장 · 화면 (진짜 모듈을 돌린다)');
(await judge(SRC)).forEach(([ok, m]) => chk(ok, m));

say('── 3-2. 기록하는 제목 (app.js 의 진짜 연결 줄을 진짜 room-settings · banned-words 로 돌린다)');
function recordedTitle(s, meta, bannedList){
  const i = s.app.indexOf('roomEntryMod.onRoomJoined(');
  if (i < 0) throw new Error('app.js 에서 onRoomJoined 연결을 못 찾음');
  const line = s.app.slice(i, s.app.indexOf(';', s.app.indexOf('.text))', i)) + 1);
  const w = {}; new Function('window', s.settings)(w);
  const bw = {}; new Function('window', 'module', s.banned)(bw, undefined);
  let cb = null; const got = [];
  new Function('roomEntryMod', 'recentRooms', 'TwRoomSettings', 'TwBannedWords', 'acctStateMod', line)(
    { onRoomJoined: (fn) => { cb = fn; } }, { recordJoined: (c, t) => got.push([c, t]) }, w.TwRoomSettings, bw.TwBannedWords,
    { _rcStore: () => ({ bannedWords: () => bannedList }) });
  cb('WORK-AB2C', meta);
  return got[0] && got[0][1];
}
function titleJudge(s){
  const r = [];
  try {
    r.push([recordedTitle(s, { title: '조용한 방', hostName: '꿀곰' }, ['나쁜말']) === '조용한 방', '제목 그대로']);
    r.push([recordedTitle(s, { title: '나쁜말 방', hostName: '꿀곰' }, ['나쁜말']) === '꿀곰 님의 방', '★ 금칙어 제목 → «방장 님의 방»(방 안 제목 칸과 같다)']);
    r.push([recordedTitle(s, { title: '', hostName: '꿀곰' }, []) === '꿀곰 님의 방' && recordedTitle(s, null, []) === '이름 없는 방', '  제목 없음 · meta 없음 → 기본 제목']);
  } catch (err) { r.push([false, '돌리다 오류 — ' + (err && err.message || err)]); }
  return r;
}
titleJudge(SRC).forEach(([ok, m]) => chk(ok, m));

say('── 5. mutation test');
const BREAKS = [
  ['mod', ".concat(list.filter((r) => !sameRow(r, row)))", '.concat(list)', '같은 방이 두 줄로 쌓임'],
  ['mod', "const row = rowOf(isSecret(code) ? SECRET_MASK : code, t, at, key);", "const row = rowOf(code, t, at, key);", '시크릿룸 코드를 그대로 적음'],
  ['mod', "const row = rowOf(isSecret(r.code) ? SECRET_MASK : r.code,", "const row = rowOf(r.code,", '옛 저장본의 시크릿룸 코드를 안 가림'],
  ['mod', "if(code === SECRET_MASK && typeof key === 'string' && key) row.key = key;", "if(key) row.key = key;", '공개 방 · 글이 아닌 것에도 열쇠를 붙임'],
  ['mod', "if(!isRoomCode(code) || !isSecretCode(code)) return;\n    let key;", "let key;", '공개 방도 서버에 열쇠를 물음'],
  ['mod', "catch(e){ notifyError('E-ROOM-14', e); return; }", "catch(e){ return; }", '열쇠를 못 받아도 안 알림'],
  ['mod', "if(!key || keyOf() !== k) return;", "if(!key) return;", '계정이 바뀐 뒤에도 열쇠를 붙임'],
  ['mod', "(r.code === row.code && r.title === row.title && r.at === at) ? rowOf(", "(r.code === row.code) ? rowOf(", '다른 시크릿룸 줄에도 열쇠를 붙임'],
  ['mod', "(r.code === row.code && r.title === row.title && r.at === at) ? rowOf(", "(r.code === row.code && r.at <= at) ? rowOf(", '밀려난 뒤 늦은 열쇠를 다른 줄에 붙임'],
  ['mod', "save(k, rows.map((r) => (r.key === key ? rowOf(r.code, r.title, r.at) : r)));", "save(k, rows.filter((r) => r.key !== key));", 'dropKey 가 줄째 지움'],
  ['ui', "else if(r.key) joinKey(r.key);", "", '🔑 줄도 코드를 물음'],
  ['ui', "(r.key ? '🔑 ' : '') + r.code", "r.code", '🔑 를 안 그림'],
  ['ui', "recent.dropKey(key);\n", "", '지워진 열쇠를 안 버림'],
  ['ui', "if(current) await joinSecret(ASK.gone);", "await joinSecret(ASK.gone);", '다른 방에 들어갔는데도 코드를 물음'],
  ['ui', "    if(!gone) return;\n", "", '막혔거나 못 받았는데도 열쇠를 버리고 물음'],
  ['ui', "await joinSecret(ASK.gone);", "await joinSecret();", '지워졌다는 말 없이 물음'],
  ['ui', "catch(e){ notifyError('E-ROOM-15', e); return null; }", "catch(e){ return null; }", '코드를 못 받아도 안 알림'],
  ['mod', "if(hasRealSecret(raw, isSecretCode)){ try{ storage.setItem(k, JSON.stringify(rows)); }catch(_){} }", '', '옛 저장본의 시크릿룸 코드를 이 PC 에서 안 지움'],
  ['ui', "else joinSecret();\n", "else joinRoom(r.code);\n", '시크릿룸 줄을 코드를 묻지 않고 들어감'],
  ['ui', "validate: (v) => (secretCodeFrom(v) ? null : ASK.bad) }", "validate: () => null }", '입력 창이 틀린 모양을 안 거름'],
  ['entry', "if(c.length > 4) c = c.replace(/^SCRT-?/, '');", "c = c.replace(/^SCRT-?/, '');", '본문이 SCRT 인 코드를 접두어로 오인'],
  ['mod', '.slice(0, MAX);\n}', ';\n}', '3개를 넘게 쌓음'],
  ['mod', "return id ? KEY_PREFIX + id : null;", "return KEY_PREFIX + 'all';", '계정 구분 없이 한 키'],
  ['mod', "if(!isCode(code)) return list.slice();", "if(typeof code !== 'string') return list.slice();", '틀린 코드도 넣음'],
  ['mod', "if(!r || !(r.code === SECRET_MASK || isCode(r.code))) continue;", "if(!r) continue;", '저장본의 틀린 코드를 안 거름'],
  ['entry', "return ROOM_CODE_RE.test(code) || (code.startsWith('SCRT-') && ROOM_CODE_BODY_RE.test(code.slice(5)));", "return ROOM_CODE_RE.test(code);", '시크릿룸 코드를 안 받음'],
  ['ui', "const rows = input.value.trim() ? [] : recent.list();", 'const rows = recent.list();', '글자를 쳐도 안 접힘'],
  ['ui', "if(r.code !== secretMask) joinRoom(r.code);", "if(r.code !== secretMask) {}", '줄을 눌러도 안 들어감'],
  ['ui', "title.textContent = r.title;", "title._text = ''; title.textContent = '';", '제목을 안 그림'],
  ['ui', "b.addEventListener('mousedown', (e) => e.preventDefault());", '', '누르는 동안 먼저 닫힘'],
];
for (const [k, from, to, why] of BREAKS) {
  if (SRC[k].indexOf(from) < 0) { chk(false, '깨 볼 글을 못 찾음 — ' + why); continue; }
  const s2 = Object.assign({}, SRC, { [k]: SRC[k].replace(from, to) });
  chk((await judge(s2)).some(([ok]) => !ok), why + ' → 빨강');
}
{
  const from = ", TwBannedWords.cleanBannedList(acctStateMod._rcStore().bannedWords()), TwBannedWords).text));";
  const s2 = Object.assign({}, SRC, { app: SRC.app.replace(from, ').text));') });
  chk(s2.app !== SRC.app && titleJudge(s2).some(([ok]) => !ok), '기록 제목이 금칙어를 안 거름 → 3-2절 빨강');
}
say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
})();
