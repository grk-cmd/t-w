/*
 * 방 설정(제목 · 최대 인원 · 방장 닉네임 · 공개)과 방 만들기 창 검사 — 모듈을 그대로 불러 돌린다.
 * 1. banned-words.js 판정(두 길로 실림)  2. room-settings.js(순수)
 * 4. room-create-ui.js(가짜 DOM)  5. room-entry doCreateRoomInChannel  6. firebase-init 쓰기(setRoomChannel · claimHostIfVacant · claimEmptyRoom)
 * 4-2. 방 만들기 창 🔒 비밀번호 걸기 줄(라이선스 · 모름 · 덜 참 · 다시 열기)
 * 7. remote-config bannedWords  8. mutation test
 * (옛 0.12 규칙 config/bannedWords · rooms/$room/_meta 와 상한을 견주던 줄 · 3절은 #1221 에서 걷었다)
 * 설계: docs/ROOM_LOBBY.md 1 · 2.1 · 5.2
 */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const need = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ say('  ? 원본 못 찾음 — ' + f); process.exit(2); } };
const BW_APP = need('banned-words.js');
const RS_SRC = need('room-settings.js'), UI_SRC = need('room-create-ui.js'), RE_SRC = need('room-entry.js'), FI = need('firebase-init.js');
const PW_SRC = need('room-pw.js'), PINS_SRC = need('pw-pins.js');   // 🔒 비밀번호 걸기 줄 — 4자리 규칙 · 네 칸 입력
const RCM = require(path.resolve('remote-config.js'));

function takeFn(src, head){
  const i = src.indexOf(head);
  if(i < 0) return null;
  let d = 0, j = src.indexOf('{', i);
  for(; j < src.length; j++){
    if(src[j] === '{') d++;
    else if(src[j] === '}'){ d--; if(d === 0) return src.slice(i, j + 1); }
  }
  return null;
}
const classic = (src, name) => { const w = {}; new Function('window', src)(w); return w[name]; };
const BW = classic(BW_APP, 'TwBannedWords');
const RS = classic(RS_SRC, 'TwRoomSettings');

(async () => {
say('── 1. banned-words.js — 금칙어 판정');
{
  const BWN = require(path.resolve('banned-words.js'));
  chk(typeof BWN.hasBannedWord === 'function' && typeof BW.hasBannedWord === 'function', '  require(검사) · classic script(앱 window.TwBannedWords) 두 길로 실린다');
  chk(BW.normalizeWord(' 나 쁜.말1! ') === '나쁜말', '공백 · 기호 · 숫자를 빼고 맞춘다 — 끼워서 피해 가지 못하게');
  chk(BW.normalizeWord('BAD Word') === 'badword', '  영문은 소문자로');
  chk(BW.normalizeWord('ＢＡＤ') === 'bad', '  전각 글자도 같은 글자로(NFKC)');
  chk(BW.normalizeWord(null) === '' && BW.normalizeWord(undefined) === '', '  없음 → 빈 글');
  const L = BW.cleanBannedList(['나쁜말', ' 나 쁜 말 ', '', 3, null, 'Bad']);
  chk(JSON.stringify(L) === '["나쁜말","bad"]', '목록: 맞춘 뒤 겹침 · 빈 낱말 · 문자열 아닌 값은 버린다');
  chk(JSON.stringify(BW.cleanBannedList({ 0: '욕', 1: '욕설' })) === '["욕","욕설"]', '  규칙에 저장된 {0:…} 모양도 받는다');
  chk(BW.cleanBannedList(null).length === 0 && BW.cleanBannedList('욕').length === 0, '  없음 · 문자열 하나는 빈 목록(목록이 아니다)');
  chk(BW.cleanBannedList(Array.from({ length: BW.BANNED_MAX + 50 }, (_, i) => '가' + 'ㄱ'.repeat(i % 5) + i)).length <= BW.BANNED_MAX, '  상한(BANNED_MAX)까지만');
  chk(BW.hasBannedWord('오늘 나.쁜.말 하는 방', L) === true, '★ 기호를 끼운 금칙어도 잡는다');
  chk(BW.hasBannedWord('B a d 방', L) === true, '  대소문자 · 띄어쓰기 섞어도 잡는다');
  chk(BW.hasBannedWord('조용히 그림만 그려요', L) === false, '  금칙어 없으면 통과');
  chk(BW.hasBannedWord('나쁜말', []) === false && BW.hasBannedWord('', L) === false, '  목록이 비었거나 제목이 비면 걸지 않는다');
  chk(BW.hasBannedWord('나.쁜 말1', L) === BWN.hasBannedWord('나.쁜 말1', BWN.cleanBannedList(['나쁜말'])), '  두 길의 판정이 같다');
}

say('── 2. room-settings.js — 순수 규칙');
{
  const L = BW.cleanBannedList(['나쁜말']);
  const ok = RS.checkTitle('  조용히 그림만  ', L, BW);
  chk(ok.ok && ok.title === '조용히 그림만', '제목: 앞뒤 공백 걷고 통과');
  chk(JSON.stringify(RS.checkTitle('   ', L, BW)) === '{"ok":true,"title":""}' && RS.checkTitle(undefined, L, BW).title === '', '★ 빈 제목은 통과(title:\'\') — 목록이 «○○ 님의 방» 으로 그린다');
  chk(RS.checkTitle('가'.repeat(20), L, BW).ok && RS.checkTitle('가'.repeat(21), L, BW).reason === 'long', '  20자 통과 · 21자 long');
  chk(RS.checkTitle('나 쁜.말 하는 방', L, BW).reason === 'banned', '★ 금칙어(기호 · 띄어쓰기 끼움)는 banned');
  chk(RS.checkTitle('나쁜말', [], BW).ok, '  목록이 비면 거르지 않는다');
  chk(!!RS.TITLE_ERROR_TEXT.long && !!RS.TITLE_ERROR_TEXT.banned, '  거절 이유마다 문구가 있다');
  chk(RS.clampMax(5, 10) === 5 && RS.clampMax(1, 10) === 2 && RS.clampMax(11, 10) === 10, '최대 인원: 2 ~ 정원 안으로');
  chk(RS.clampMax('x', 10) === 10 && RS.clampMax(undefined, 7) === 7, '  숫자가 아니면 정원');
  chk(RS.clampMax(60, 99) === 50 && RS.clampMax(5, 1) === 2, '  정원이 범위 밖이어도 2 ~ 50 안');
  chk(RS.clampMax(3.7, 10) === 3, '  소수는 내림');
  chk(RS.roomCap({ max: 4 }, 10) === 4 && RS.roomCap({ max: 20 }, 10) === 10, '★ 방 정원 = 방 최대 인원과 원격 정원 중 작은 쪽');
  chk(RS.roomCap(null, 10) === 10 && RS.roomCap({}, 10) === 10 && RS.roomCap({ max: 1 }, 10) === 10 && RS.roomCap({ max: 2.5 }, 10) === 10, '  max 가 없거나 범위 밖(옛 방 · 잘못 쓴 값)이면 정원');
  chk(RS.roomCap({ max: 2 }, 10) === 2 && RS.roomCap({ max: 50 }, 60) === 50, '  경계 2 · 50');
  chk(RS.roomCap({ max: 4 }, null) === 4 && RS.roomCap({}, null) === null && RS.roomCap(null, null) === null && RS.roomCap({ max: 1 }, null) === null, '★ 정원을 모르면(null) 방 최대 인원 그대로 · 그것도 없으면 null(0 · 10 으로 짐작하지 않는다)');
  chk(RS.clampMax(5, null) === 5 && RS.clampMax(50, null) === 50 && RS.clampMax(51, null) === null && RS.clampMax(1, null) === null && RS.clampMax(undefined, null) === null && RS.clampMax('x', null) === null && RS.clampMax(3.7, null) === 3,
    '★ 정원을 모르면 최대 인원은 2 ~ 50 안의 정수만 그대로 · 아니면 null(칸을 싣지 않아 서버 기본값 — 2 로 줄이지 않는다)');
  chk(RS.hostNameOf('  새벽작업러 ') === '새벽작업러' && RS.hostNameOf('가'.repeat(25)).length === 20, '방장 닉네임: 공백 걷고 20자까지');
  chk(RS.hostNameOf('') === null && RS.hostNameOf('   ') === null && RS.hostNameOf(null) === null, '  비면 null(칸을 쓰지 않는다)');
}

say('── 4. room-create-ui.js — 가짜 DOM');
{
  function mk(o){
    o = o || {};
    const els = {};
    const el = (id) => els[id] || (els[id] = { id, hidden: id === 'roomCreatePanel', disabled: false, checked: false, value: '', textContent: '', focus(){}, listeners: {},
      classList: { s: new Set(), toggle(c, on){ on ? this.s.add(c) : this.s.delete(c); }, contains(c){ return this.s.has(c); } },
      addEventListener(t, f){ this.listeners[t] = f; } });
    const pins = [0, 1, 2, 3].map((i) => el('pin' + i));
    global.document = { getElementById: el, querySelectorAll: (sel) => (sel === '#rcPwPins .room-pw-pin' ? pins : []) };
    global.window = {};
    new Function('window', PW_SRC)(global.window);
    new Function('window', PINS_SRC)(global.window);
    new Function('window', o.src || UI_SRC)(global.window);
    const made = [];
    let lic = !!o.licensed, cap = o.cap === undefined ? (o.capNull ? null : 10) : o.cap, answered = !!o.answered, unknownLic = !!o.unknownLic, told = 0, refreshes = 0, release = null;
    const changeFns = [], readyQ = [], premFns = [];
    const ui = global.window.TwRoomCreateUi.createRoomCreateUi({
      roomSettings: RS, bannedWords: BW, roomPw: global.window.TwRoomPw, pwPins: global.window.TwPwPins,
      rcStore: () => ({ bannedWords: () => o.banned || [], answered: () => answered, ready: (w, ms) => new Promise((res) => { readyQ.push(res); }), refresh: () => { refreshes++; return new Promise((res) => { release = res; }); }, onChange: (fn) => { changeFns.push(fn); } }),
      maxPeople: () => (cap === undefined ? 10 : cap), isLicensed: () => lic, listenEnabled: o.listen !== false, onCreate: (ch, s) => made.push([ch, s]),
      premiumBlocked: (locked) => { if(unknownLic){ told++; return 'unknown'; } if(locked) locked(); return 'locked'; }, premiumKnown: () => !unknownLic,
      onPremiumChanged: (fn) => { premFns.push(fn); },
    });
    return { ui, el, made, pins, type: (v) => { [...v].forEach((d, i) => { pins[i].value = d; pins[i].listeners.input(); }); }, setLic: (v) => { lic = v; }, setCap: (v) => { cap = v; changeFns.forEach((f) => f({}, 'roomMaxPeople')); }, setAnswered: (v) => { answered = v; },
      setUnknownLic: (v) => { unknownLic = v; }, premChanged: () => premFns.forEach((f) => f()), firstAnswer: () => { answered = true; readyQ.splice(0).forEach((f) => f()); },   /* 첫 답이 왔다(실패 — 값은 그대로라 onChange 없음) */ told: () => told, refreshes: () => refreshes, release: () => release && release() };
  }
  let t = mk({ cap: 8 });
  t.ui.open('workingroom');
  chk(!t.el('roomCreatePanel').hidden && t.el('lobbyMain').hidden, '로비 [방 만들기] → 창이 열리고 로비(아래 줄 코드 칸 포함)는 숨는다');
  chk(t.el('rcMax').textContent === '8명' && t.el('rcOpen').checked === true && t.el('rcMusic').checked === false && t.el('rcChWorking').classList.contains('on'), '  처음 값: 최대 인원 = 정원 · 공개 켬 · 같이 듣기 끔 · 워킹룸');
  chk(t.el('rcChTogether').disabled === true, '  라이선스가 없으면 투게더룸 버튼은 막혀 있다');
  t.el('rcMaxUp').onclick();
  chk(t.el('rcMax').textContent === '8명' && t.el('rcMaxUp').disabled, '  정원에서 + 는 더 안 오른다');
  for(let i = 0; i < 10; i++) t.el('rcMaxDown').onclick();
  chk(t.el('rcMax').textContent === '2명' && t.el('rcMaxDown').disabled, '  2명 아래로 안 내려간다');
  t.el('rcTitle').value = '  공부방  ';
  t.el('rcOpen').checked = false;
  t.el('rcCreate').onclick();
  chk(t.made.length === 1 && t.made[0][0] === 'workingroom' && JSON.stringify(t.made[0][1]) === '{"title":"공부방","max":2,"open":false,"music":false}', '★ [방 만들기] → onCreate(채널, { 제목 · 최대 인원 · 공개 · 같이 듣기 })');
  t.ui.open('workingroom');
  chk(t.el('rcMusic').checked === false && t.el('rcMusicRow').hidden !== true, '  다시 열면 같이 듣기는 꺼진 채 · 칸은 늘 보인다(0.13 — 방은 서버 하나라 같이 듣기를 받는다)');
  t.el('rcMusic').checked = true;
  t.el('rcCreate').onclick();
  chk(t.made.length === 2 && t.made[1][1].music === true, '★ 같이 듣기를 켜면 music:true 로 넘긴다');
  {
    /* 🎧 같이 듣기 스위치가 꺼져 있을 때(listen-model.js ENABLED = false — 지금) */
    const off = mk({ cap: 8, listen: false });
    off.ui.open('workingroom');
    chk(off.el('rcMusicRow').hidden === true, '★ 스위치 끔 — «같이 듣기 방» 칸을 숨긴다');
    off.el('rcTitle').value = '공부방'; off.el('rcMusic').checked = true;   // 숨은 칸이 어떻게든 켜져 있어도
    off.el('rcCreate').onclick();
    chk(off.made.length === 1 && off.made[0][1].music === false, '★ 스위치 끔 — music:false 로만 넘긴다(숨은 칸이 켜져 있어도)');
    chk(/listenEnabled: TwListenModel\.ENABLED,/.test(need('app.js')), '  app.js 가 스위치(TwListenModel.ENABLED)를 방 만들기 창에 넘긴다(박아 둔 true 가 아니다)');
  }
  t.made.length = 1;
  chk(t.el('roomCreatePanel').hidden && !t.el('lobbyMain').hidden, '  만들고 나면 창을 닫고 로비로');

  t = mk({ banned: ['나쁜말'] });
  t.ui.open('workingroom');
  t.el('rcTitle').value = '나 쁜 말';
  t.el('rcCreate').onclick();
  chk(t.made.length === 0 && t.el('rcTitleErr').textContent === RS.TITLE_ERROR_TEXT.banned && !t.el('roomCreatePanel').hidden, '★ 금칙어 제목은 만들지 않고 칸 아래에 문구 — 창은 그대로');
  t.el('rcTitle').oninput();
  chk(t.el('rcTitleErr').textContent === '', '  다시 고치기 시작하면 문구를 지운다');

  t = mk();
  t.ui.open('togetherroom');
  chk(t.el('rcChWorking').classList.contains('on') && !t.el('rcChTogether').classList.contains('on'), '★ 라이선스 없이 투게더룸으로 열면 워킹룸으로 연다(투게더룸 버튼은 막힘)');
  t.ui.close();
  t.setLic(true);
  t.ui.open('togetherroom');
  chk(!t.el('roomCreatePanel').hidden && t.el('rcChTogether').classList.contains('on'), '  보유자는 투게더룸으로 열린다');
  t.el('rcCreate').onclick();
  chk(t.made[0][0] === 'togetherroom' && t.made[0][1].open === true && t.made[0][1].title === '', '  투게더룸도 공개를 고를 수 있다 · 빈 제목은 \'\'');
  t.ui.open('workingroom');
  t.el('inviteClose').listeners.click();
  chk(t.el('roomCreatePanel').hidden && !t.el('lobbyMain').hidden, '  모달을 닫으면 다음엔 로비부터');

  /* ★ 정원을 모르면(원격 설정 못 받음) — «최대 10명» 으로 짐작하지 않는다(CLAUDE.md «모르는 값») */
  async function capUnknown(src){
    const out = {};
    let u = mk({ src, capNull: true });
    u.ui.open('workingroom');
    out.loading = u.el('rcMax').textContent === '' && /불러오는 중/.test(u.el('rcMaxHint').textContent) && u.el('rcCreate').disabled === true && u.el('rcMaxUp').disabled && u.el('rcMaxDown').disabled && u.el('rcMaxRetry').hidden === true;
    u.el('rcTitle').value = '공부방'; u.el('rcCreate').onclick(); u.el('rcTitle').onkeydown({ key: 'Enter', preventDefault(){} });
    out.noCreate = u.made.length === 0;
    u.setCap(8);
    out.arrive = u.el('rcMax').textContent === '8명' && u.el('rcCreate').disabled === false && /8명까지/.test(u.el('rcMaxHint').textContent);
    /* 첫 받기 실패 — 새 창(가짜 DOM 이 바뀌므로 위 창 판정 뒤에) */
    { const f = mk({ src, capNull: true }); f.ui.open('workingroom'); f.firstAnswer(); await new Promise((r) => setImmediate(r));
      out.firstFail = /불러오지 못했어요/.test(f.el('rcMaxHint').textContent) && f.el('rcMaxRetry').hidden === false; }
    u = mk({ src, capNull: true, answered: true });
    u.ui.open('workingroom');
    out.failed = /불러오지 못했어요/.test(u.el('rcMaxHint').textContent) && u.el('rcMaxRetry').hidden === false && u.el('rcCreate').disabled === true;
    u.el('rcMaxRetry').onclick();
    out.retry = u.refreshes() === 1 && /불러오는 중/.test(u.el('rcMaxHint').textContent);
    u.release(); await new Promise((r) => setImmediate(r));
    out.retryEnd = /불러오지 못했어요/.test(u.el('rcMaxHint').textContent);
    u = mk({ src, unknownLic: true });
    u.ui.open('workingroom');
    out.lic = u.el('rcChTogether').disabled === false;
    u.el('rcChTogether').onclick();
    out.lic = out.lic && u.told() === 1 && u.el('rcChWorking').classList.contains('on');
    return out;
  }
  const cu = await capUnknown();
  chk(cu.loading && cu.noCreate, '★ 정원을 모르면 «정원을 불러오는 중» · 인원 칸 비움 · + − [방 만들기] 꺼짐 · Enter 로도 안 만든다');
  chk(cu.firstFail, '★ 창을 연 채 첫 받기가 실패하면(저장값도 없음 — 값이 안 바뀌어 onChange 없음) 첫 답(ready) 때 «불러오지 못했어요 [다시 시도]» 로 다시 그린다');
  chk(cu.arrive, '  창을 연 채 정원이 오면(onChange) 처음 값 = 정원으로 다시 그린다');
  chk(cu.failed && cu.retry && cu.retryEnd, '★ 첫 답이 왔는데도 모르면 «정원을 불러오지 못했어요 · [다시 시도]» — 누르면 한 번 다시 묻고(그 동안 «불러오는 중»)');
  chk(cu.lic, '★ 라이선스를 모르면 투게더룸 버튼을 잠그지 않고 누르면 «확인 중» 안내(채널은 그대로)');
  const CU_BREAKS = [
    ["  if(cap == null){ paintCapUnknown(); return; }", "", 'loading', '★ 모르는 정원을 따로 안 그림(옛 모양 — «undefined명»)'],
    ["  if(cap == null || max == null) return;   // 정원을 모른다", "  if(false) return;   // 정원을 모른다", 'noCreate', '모르는 정원으로도 만듦'],
    ["  const failed = !retrying && rcStore().answered();", "  const failed = false;", 'failed', '못 받음을 «불러오는 중» 으로 뭉갬'],
    ["  if(max == null && !rcStore().answered()) rcStore().ready(null, CAP_WAIT_MS)", "  if(false) rcStore().ready(null, CAP_WAIT_MS)", 'firstFail', '★ 첫 받기 실패를 기다리지 않음(«불러오는 중» 에 머묾)'],
    ["rcStore().onChange((c, key) => { if(key === 'roomMaxPeople' && !$('roomCreatePanel').hidden) paint(); });", "", 'arrive', '정원이 와도 다시 안 그림'],
    ["$('rcChTogether').disabled = !isLicensed() && premiumKnown();", "$('rcChTogether').disabled = !isLicensed();", 'lic', '★ 모르는 라이선스에 투게더룸을 잠금(옛 모양)'],
  ];
  const cuMissed = [];
  for(const [from, to, key, what] of CU_BREAKS){
    if(UI_SRC.indexOf(from) < 0){ cuMissed.push('글 못 찾음: ' + what); continue; }
    let rr; try{ rr = await capUnknown(UI_SRC.split(from).join(to)); }catch(_){ rr = {}; }
    if(rr[key]) cuMissed.push(what);
  }
  chk(!cuMissed.length, 'mutation test ' + CU_BREAKS.length + '가지를 다 잡는다' + (cuMissed.length ? ' — 못 잡음: ' + cuMissed.join(' · ') : ''));

  say('── 4-2. 방 만들기 창 — 🔒 비밀번호 걸기');
  /* 시안: «방 목록에 공개» 아래 줄 · 체크하면 숫자 네 칸(보이는 칸) · 라이선스 없으면 흐리게 + 안내 · 모르면 체크할 때 «확인 중» */
  async function pwCase(src){
    const out = {};
    let u = mk({ src, licensed: true });
    u.ui.open('workingroom');
    out.closed = u.el('rcPw').checked === false && u.el('rcPwEntry').hidden === true && u.el('rcPw').disabled === false;
    u.el('rcPw').checked = true; u.el('rcPw').onchange();
    out.opens = u.el('rcPwEntry').hidden === false && u.el('rcPwHint').textContent === '숫자 4자리 · 방이 빌 때까지 유지돼요';
    u.type('12');
    u.el('rcCreate').onclick();
    out.needFour = u.made.length === 0 && u.el('rcPwErr').textContent === '비밀번호 숫자 4자리를 넣어 주세요' && !u.el('roomCreatePanel').hidden;
    u.type('1234');
    out.errClears = u.el('rcPwErr').textContent === '';
    u.el('rcCreate').onclick();
    out.sends = u.made.length === 1 && u.made[0][1].pw === '1234';
    out.wipes = u.pins.every((p) => p.value === '');
    u.ui.open('workingroom');
    out.reopen = u.el('rcPw').checked === false && u.el('rcPwEntry').hidden === true;
    u.el('rcCreate').onclick();
    out.noPw = u.made.length === 2 && !('pw' in u.made[1][1]);
    u = mk({ src, licensed: false });
    u.ui.open('workingroom');
    out.dim = u.el('rcPw').disabled === true && u.el('rcPwHint').textContent === '👑 프리미엄 라이선스가 있어야 걸 수 있어요';
    u.el('rcPw').checked = true; u.type('1234'); u.el('rcTitle').oninput();   // 막힌 칸이 어떻게든 켜져도
    u.el('rcCreate').onclick();
    out.dimNoPw = u.made.length === 1 && !('pw' in u.made[0][1]);
    u = mk({ src, unknownLic: true });
    u.ui.open('workingroom');
    out.unknown = u.el('rcPw').disabled === false;
    u.el('rcPw').checked = true; u.el('rcPw').onchange();
    out.unknown = out.unknown && u.told() === 1 && u.el('rcPw').checked === false && u.el('rcPwEntry').hidden === true;
    u.setUnknownLic(false); u.premChanged();   // 창을 연 채 «아님» 으로 확인됨
    out.lateNo = u.el('rcPw').disabled === true && u.el('rcChTogether').disabled === true && u.el('rcPwHint').textContent === '👑 프리미엄 라이선스가 있어야 걸 수 있어요';
    u.setLic(true); u.premChanged();   // 열린 채 «있음» 으로 바뀜
    out.lateYes = u.el('rcPw').disabled === false && u.el('rcChTogether').disabled === false;
    return out;
  }
  /* 비밀번호와 공개는 하나만 — 비밀번호를 체크하면 공개가 꺼지고(풀면 전 값으로), 공개를 켜면 비밀번호가 풀린다 */
  async function openCase(src){
    const out = {};
    const mkOpen = (o) => { const u = mk(Object.assign({ src, licensed: true }, o)); u.ui.open('workingroom'); return u; };
    const set = (u, id, v) => { u.el(id).checked = v; u.el(id).onchange(); };
    const isOpen = (u) => u.el('rcOpen').checked, hint = (u) => u.el('rcOpenHint').textContent;
    let u = mkOpen();
    set(u, 'rcPw', true);
    out.hides = isOpen(u) === false && hint(u) === RS.OPEN_HINT.offPw;
    u.type('1234'); u.el('rcTitle').oninput(); u.el('rcCreate').onclick();
    out.sendsHidden = u.made.length === 1 && u.made[0][1].open === false && u.made[0][1].pw === '1234';
    u.ui.open('workingroom');
    out.reopen = isOpen(u) === true && hint(u) === RS.OPEN_HINT.on;
    set(u, 'rcPw', true);
    out.reopenHides = isOpen(u) === false;
    set(u, 'rcPw', false);
    out.restores = isOpen(u) === true && hint(u) === RS.OPEN_HINT.on;
    u = mkOpen();
    set(u, 'rcOpen', false); set(u, 'rcPw', true); set(u, 'rcPw', false);
    out.keepsOff = isOpen(u) === false;
    set(u, 'rcPw', true); u.ui.close(); u.ui.open('workingroom');   // 공개를 끈 채 체크하고 닫았다 — 앞 창의 «끔» 이 다음 창에 남으면 안 된다
    out.reopen = out.reopen && isOpen(u) === true;
    u = mkOpen();
    const pwHint = (x) => x.el('rcPwHint').textContent, SWAP = '공개를 켜서 비밀번호는 꺼졌어요 · 둘은 같이 켤 수 없어요';
    set(u, 'rcPw', true); u.el('rcTitle').oninput();   // 다시 그려도 비밀번호는 켜진 채
    out.stays = u.el('rcPw').checked === true;
    u.type('1234'); set(u, 'rcOpen', true); u.el('rcTitle').oninput();
    out.swaps = isOpen(u) === true && hint(u) === RS.OPEN_HINT.on && u.el('rcPw').checked === false && u.el('rcPwEntry').hidden === true && u.pins.every((p) => p.value === '');
    out.tells = pwHint(u) === SWAP;
    set(u, 'rcOpen', false);
    out.tells = out.tells && pwHint(u) === '';   // 공개를 도로 끄면 까닭 글도 없다
    set(u, 'rcPw', true); set(u, 'rcOpen', true); u.el('rcCreate').onclick();
    out.swaps = out.swaps && u.made[0][1].open === true && !('pw' in u.made[0][1]);
    u.ui.open('workingroom');
    out.fresh = pwHint(u) === '';
    u = mkOpen();
    set(u, 'rcPw', true); set(u, 'rcOpen', true); set(u, 'rcOpen', false); set(u, 'rcPw', false);
    out.userOff = isOpen(u) === false;
    u = mkOpen();
    set(u, 'rcOpen', false); set(u, 'rcPw', true); set(u, 'rcOpen', true);   // 꺼 두었던 공개를 켰다 — 체크하기 전 값(끔)으로 되돌리면 안 된다
    out.userOff = out.userOff && isOpen(u) === true && u.el('rcPw').checked === false;
    u = mkOpen();
    set(u, 'rcPw', true); u.setLic(false); u.premChanged();   // 창을 연 채 라이선스가 없어져 체크가 풀림
    out.licLost = u.el('rcPw').checked === false && isOpen(u) === true && hint(u) === RS.OPEN_HINT.on;
    u = mkOpen({ licensed: false, unknownLic: true });
    set(u, 'rcPw', true);   // «확인 중» 이라 체크가 안 됨
    out.unknownKeeps = isOpen(u) === true;
    return out;
  }
  const oc = await openCase();
  chk(oc.hides && oc.sendsHidden, '★ 비밀번호를 체크하면 «방 목록에 공개» 가 꺼지고 안내가 바뀐다 · 그대로 만들면 open:false');
  chk(oc.swaps && oc.stays, '★ 비밀번호를 건 채 공개를 켜면 비밀번호가 풀리고 넣은 숫자를 지운다 · 만들면 open:true 에 pw 없음');
  chk(oc.tells && oc.fresh, '★ 왜 꺼졌는지 칸 아래에 알린다 · 공개를 도로 끄거나 창을 다시 열면 글이 없다');
  chk(oc.restores && oc.keepsOff, '★ 체크를 풀면 체크하기 전 값(켬 · 끔)으로 돌아간다');
  chk(oc.userOff, '  비밀번호를 켠 뒤 공개를 직접 골랐으면 체크를 풀어도 고른 대로');
  chk(oc.licLost && oc.unknownKeeps, '  라이선스가 없어져 체크가 풀려도 돌아간다 · «확인 중» 이면 공개를 안 건드린다');
  chk(oc.reopen && oc.reopenHides, '  다시 열면 공개 켬 · 다시 체크하면 또 꺼진다');
  const OPEN_BREAKS = [
    ["openBeforePw = $('rcOpen').checked; $('rcOpen').checked = false; return;", "openBeforePw = $('rcOpen').checked; return;", 'hides', '★ 비밀번호를 켜도 공개가 남음'],
    ["  if(pwOffByOpen) $('rcPw').checked = false;\n", "", 'swaps', '★ 비밀번호와 공개가 같이 켜짐'],
    ["(pwOffByOpen ? PW_TEXT.offByOpen : '')", "''", 'tells', '★ 왜 꺼졌는지 안 알림'],
    ["  pwOffByOpen = false;\n  pins", "  pins", 'fresh', '다시 연 창에 앞 까닭 글이 남음'],
    ["  if(openBeforePw !== null) $('rcOpen').checked = openBeforePw;\n", "", 'restores', '★ 체크를 풀어도 안 돌아옴'],
    ["  if(openBeforePw !== null) $('rcOpen').checked = openBeforePw;", "  $('rcOpen').checked = true;", 'keepsOff', '★ 꺼 둔 공개가 켜짐'],
    ["() => {\n  openBeforePw = null;\n", "() => {\n", 'userOff', '직접 고른 공개를 덮어씀'],
    ["  pwOn = false;\n  openBeforePw = null;\n", "", 'reopen', '★ 다시 열 때 앞 상태가 남음'],
    ["  paint();\n  if($('rcPw').checked) pins.focus();", "  paintPw();\n  if($('rcPw').checked) pins.focus();", 'hides', '안내 글이 안 바뀜'],
  ];
  const opMissed = [];
  for(const [from, to, key, what] of OPEN_BREAKS){
    if(UI_SRC.indexOf(from) < 0){ opMissed.push('글 못 찾음: ' + what); continue; }
    let rr; try{ rr = await openCase(UI_SRC.split(from).join(to)); }catch(_){ rr = {}; }
    if(rr[key]) opMissed.push(what);
  }
  chk(!opMissed.length, 'mutation test ' + OPEN_BREAKS.length + '가지를 다 잡는다' + (opMissed.length ? ' — 못 잡음: ' + opMissed.join(' · ') : ''));
  const pc = await pwCase();
  chk(pc.closed, '처음엔 꺼진 채 · 네 칸 숨김');
  chk(pc.opens, '★ 체크하면 네 칸이 열리고 «숫자 4자리 · 방이 빌 때까지 유지돼요»');
  chk(pc.needFour, '★ 네 자리가 안 차면 만들지 않고 칸 아래 «숫자 4자리를 넣어 주세요»');
  chk(pc.errClears, '  다시 치면 문구를 지운다');
  chk(pc.sends && pc.wipes, '★ 네 자리 → onCreate 설정에 pw · 창을 닫으며 칸을 비운다(숫자를 남기지 않는다)');
  chk(pc.reopen && pc.noPw, '  다시 열면 꺼진 채 · 끄고 만들면 pw 칸이 없다');
  chk(pc.dim && pc.dimNoPw, '★ 라이선스가 없다고 확인됨 — 칸이 흐리고 «👑 프리미엄 라이선스가 있어야 걸 수 있어요» · 켜져 있어도 pw 를 싣지 않는다');
  chk(pc.unknown, '★ 라이선스를 모르면 칸을 잠그지 않고 체크할 때 «확인 중» 안내(체크는 풀린다)');
  chk(pc.lateNo && pc.lateYes, '★ 창을 연 뒤 라이선스가 확인되거나 바뀌면(프리미엄 알림) 흐림 · 방 종류 단추를 다시 그린다');
  const PW_BREAKS = [
    ["    if(!roomPw.isPw(pw)){ $('rcPwErr').textContent = PW_TEXT.need; pins.focus(); return; }", "", 'needFour', '★ 덜 찬 비밀번호로도 만듦'],
    ["    settings.pw = pw;", "", 'sends', '★ 고른 비밀번호를 안 넘김'],
    ["function close(){ setShown(false); pins.clear(); }", "function close(){ setShown(false); }", 'wipes', '★ 닫아도 칸에 숫자가 남음'],
    ["  $('rcPw').checked = false;   // 비밀번호는 늘 꺼진 채로 연다", "  // 비밀번호는 늘 꺼진 채로 연다", 'reopen', '다시 열면 앞 체크가 남음'],
    ["  const dim = !isLicensed() && premiumKnown();\n  if(dim){ $('rcPw').checked = false; }", "  const dim = !isLicensed() && premiumKnown();", 'dimNoPw', '★ 라이선스 없는 사람의 켜진 칸으로 pw 를 실음'],
    ["  const dim = !isLicensed() && premiumKnown();", "  const dim = !isLicensed();", 'unknown', '★ 모르는 라이선스에 칸을 잠금'],
    ["  if($('rcPw').checked && !isLicensed()){ $('rcPw').checked = false; premiumBlocked(); }", "", 'unknown', '모르는 라이선스로 체크가 그대로 켜짐'],
    ["  $('rcPwEntry').hidden = !on;", "  $('rcPwEntry').hidden = true;", 'opens', '체크해도 칸이 안 열림'],
    ["onPremiumChanged(() => { if(!$('roomCreatePanel').hidden) paint(); });", "", 'lateNo', '★ 연 뒤 라이선스가 바뀌어도 다시 안 그림'],
  ];
  const pwMissed = [];
  for(const [from, to, key, what] of PW_BREAKS){
    if(UI_SRC.indexOf(from) < 0){ pwMissed.push('글 못 찾음: ' + what); continue; }
    let rr; try{ rr = await pwCase(UI_SRC.split(from).join(to)); }catch(_){ rr = {}; }
    if(rr[key]) pwMissed.push(what);
  }
  chk(!pwMissed.length, 'mutation test ' + PW_BREAKS.length + '가지를 다 잡는다' + (pwMissed.length ? ' — 못 잡음: ' + pwMissed.join(' · ') : ''));
  delete global.document; delete global.window;
}

say('── 5. room-entry — doCreateRoomInChannel 이 고른 값을 싣는다');
{
  const fn = takeFn(RE_SRC, 'async function _createRoomInChannel(');   // doCreateRoomInChannel 은 두 번 누름 막기(_whileJoining)로 이 본문을 부른다
  chk(!!fn && /let _pendingExtra = null;/.test(RE_SRC), '만들기 함수 · 고른 값 칸이 있다');
  const run = (o) => {
    const win = {};
    const log = { started: [] };
    const PW = (() => { const w = {}; new Function('window', PW_SRC)(w); return w.TwRoomPw; })();
    const f = new Function('window', 'genRoomCode', 'startRoom', 'roomSettings', 'maxPeople', 'roomPw',
      'let _pendingExtra = null;\n' + fn + '\nreturn { go: _createRoomInChannel, extra: () => _pendingExtra };')(
      win, (ch) => (ch === 'togetherroom' ? 'PLAY-' : 'WORK-') + 'AB12', (c) => log.started.push(c), RS, () => (o.cap === undefined ? 10 : o.cap), PW);
    f.go(o.ch, o.settings);
    return { win, log, extra: f.extra() };
  };
  let r = run({ ch: 'togetherroom', settings: { title: '수다', max: 4, open: true, music: true } });
  chk(r.win._pendingRoomChannel === 'togetherroom' && r.win._pendingRoomOpen === true && r.log.started[0] === 'PLAY-AB12', '★ 투게더룸도 공개(open)를 싣는다');
  chk(JSON.stringify(r.extra) === '{"max":4,"title":"수다","music":true,"pw":null}', '★ 고른 값 { 최대 인원 · 제목 · 같이 듣기 · 비밀번호(없으면 null) } — 방장 닉네임은 서버가 정한다');
  chk(run({ ch: 'workingroom', settings: { title: '', open: true, pw: '0042' } }).extra.pw === '0042', '★ 🔒 고른 비밀번호를 싣는다(join create 로 간다)');
  chk(run({ ch: 'workingroom', settings: { title: '', open: true, pw: '42' } }).extra.pw === null && run({ ch: 'workingroom', settings: { title: '', open: true, pw: 1234 } }).extra.pw === null, '  4자리 숫자 문자열이 아니면 싣지 않는다');
  r = run({ ch: 'workingroom', settings: { title: '', max: 99, open: false }, cap: 6 });
  chk(JSON.stringify(r.extra) === '{"max":6,"title":null,"music":false,"pw":null}' && r.win._pendingRoomOpen === false, '  빈 제목은 null · 최대 인원은 정원 안으로');
  chk(!/getRoomCount|roomLimitOf\(channel\)/.test(fn), '  방 개수를 앱이 세지 않는다(상한은 서버 channelFull)');
  r = run({ ch: 'workingroom', settings: { title: '', open: true }, cap: null });
  const r2 = run({ ch: 'workingroom', settings: { title: '', max: 30, open: true }, cap: null });
  chk(r.extra.max === null && r2.extra.max === 30, '★ 정원을 모르면 최대 인원을 짐작하지 않는다 — 고른 값이 없으면 null(서버 기본값) · 있으면 그대로(정원 판정은 서버)');
  chk(!/chRandOpen/.test(RE_SRC), '  옛 «랜덤 참여 허용» 토글을 읽지 않는다(창의 «방 목록에 공개» 로)');
}

say('── 5-2. 방 서버 만들기 칸(serverCreateOf) · room-entry 가 싣는다');
{
  const c = RS.serverCreateOf('togetherroom', true, { title: ' 수다 ', max: 4, hostName: '말랑', music: true });
  chk(JSON.stringify(c) === '{"channel":"togetherroom","open":true,"title":"수다","max":4,"music":true}', '★ 제목(앞뒤 공백 걷음) · 최대 인원 · 같이 듣기 · 공개 — 방장 이름은 안 싣는다(서버가 정함) (' + JSON.stringify(c) + ')');
  chk(RS.serverCreateOf('workingroom', true, { pw: '1234' }).pw === '1234', '★ 🔒 비밀번호는 join create 에 싣는다(만들 때 바로 잠근다)');
  chk(!('pw' in RS.serverCreateOf('workingroom', true, { pw: null })) && !('pw' in RS.serverCreateOf('workingroom', true, { pw: '' })) && !('pw' in RS.serverCreateOf('workingroom', true, {})), '  비밀번호가 없으면 칸째 뺀다');
  chk(JSON.stringify(RS.serverCreateOf('workingroom', false, { title: null, max: 6, hostName: null, music: false })) === '{"channel":"workingroom","open":false,"max":6}', '  빈 제목 · 꺼진 같이 듣기는 칸째 뺀다(서버는 틀린 모양을 통째로 거절)');
  chk(!('max' in RS.serverCreateOf('workingroom', true, { max: 1 })) && !('max' in RS.serverCreateOf('workingroom', true, { max: 51 })) && RS.serverCreateOf('workingroom', true, { max: 2 }).max === 2
    && RS.serverCreateOf('workingroom', true, { max: 50 }).max === 50 && !('max' in RS.serverCreateOf('workingroom', true, { max: 4.5 })), '  최대 인원 경계 2 · 50 · 범위 밖 · 소수는 뺀다');
  chk(!('title' in RS.serverCreateOf('workingroom', true, { title: 'x'.repeat(21) })) && RS.serverCreateOf('workingroom', true, { title: 'x'.repeat(20) }).title.length === 20, '  제목 20자까지 · 21자는 뺀다');
  chk(JSON.stringify(RS.serverCreateOf('workingroom', 1, null)) === '{"channel":"workingroom","open":true}', '  고른 값이 없으면(옛 경로) 채널 · 공개만');
  // 어느 create 를 실을지 — 만들기 갈래 · 시크릿룸 갈래 · 그 밖
  const ex = { title: '수다', max: 4, hostName: '말랑', music: true };
  chk(JSON.stringify(RS.serverJoinCreate(true, 'workingroom', true, ex, { music: false })) === JSON.stringify(RS.serverCreateOf('workingroom', true, ex)),
    '★ 만들기면 고른 값(serverCreateOf) — 시크릿룸 표시가 있어도 만들기가 이긴다');
  chk(JSON.stringify(RS.serverJoinCreate(false, null, false, null, { music: true })) === '{"channel":"togetherroom","music":true}'
    && JSON.stringify(RS.serverJoinCreate(false, null, false, null, { music: false })) === '{"channel":"togetherroom","music":false}', '★ 시크릿룸을 주인이 열면 { channel: togetherroom, music } — 같이 듣기를 끈 것도 싣는다(지난 값이 남지 않게)');
  chk(RS.serverJoinCreate(false, 'workingroom', true, ex, undefined) === null, '  그 밖(코드로 들어가기 · 손님 · 인원 모름)은 null — create 없이');
  const rc = takeFn(RE_SRC, 'async function startRoom(');
  chk(/const create = roomSettings\.serverJoinCreate\(creating, window\._pendingRoomChannel, !!window\._pendingRoomOpen, _pendingExtra, srOpen\);/.test(rc), '  room-entry startRoom 이 이 한 함수로 고른다');
  // 들어간 뒤 비우기 — 함수를 떼어 실제로 굴린다
  const clr = (RE_SRC.match(/function _clearPendingCreate\(\)\{[^\n]*\}/) || [''])[0];
  const runClear = (src) => { const w = { _pendingRoomChannel: 'workingroom', _pendingRoomOpen: true }; const ex2 = new Function('window', 'let _pendingExtra = { title: 1 };\n' + src + '\n_clearPendingCreate(); return _pendingExtra;')(w); return { w, ex2 }; };
  const cr = runClear(clr);
  chk(clr && cr.w._pendingRoomChannel === null && cr.w._pendingRoomOpen === false && cr.ex2 === null, '★ 들어간 뒤 만들기 표시 셋(채널 · 공개 · 고른 값)을 비운다 — 다음 입장이 지난 제목 · 인원을 물려받지 않게');
  chk(/refreshInviteUI\(\); toast\([^\n]*'방에 연결됐어요: '[^\n]*\);\n  _clearPendingCreate\(\);/.test(rc) && /if\(why\) toast\(why\); else TwErrorCodes\.notify\('E-ROOM-08', r && r\.code\);\n    _clearPendingCreate\(\);/.test(rc), '  들어간 뒤 · 거절된 뒤 둘 다 그것을 부른다');
  chk(/if\(code === 'title'\) return roomSettings\.TITLE_ERROR_TEXT\.banned;/.test(RE_SRC), '  서버가 금칙어로 거절하면 «방 제목에 쓸 수 없는 말이 있어요»');
}

say('── 6. firebase-init — 방 설정 쓰기가 없다(0.13 — 서버 meta · 승계 · 방장 닉네임은 서버)');
{
  chk(!/setRoomChannel|claimHostIfVacant|claimEmptyRoom|setRoomInfo/.test(FI), 'firebase-init 에 _meta 쓰기(채널 · 승계 · 빈 방 선점 · 방 정보)가 없다');
}

say('── 7. remote-config — 금칙어 원문');
{
  const st = RCM.createRemoteConfig();
  chk(JSON.stringify(st.bannedWords()) === '[]', '처음엔 빈 목록');
  st.set('bannedWords', ['나쁜말', '', 3, '가'.repeat(21), '욕']);
  chk(JSON.stringify(st.bannedWords()) === '["나쁜말","욕"]', '  글자 칸만 · 20자까지(규칙과 같다)');
  st.apply({ room: { bannedWords: ['가', '나'] } }, false);
  chk(JSON.stringify(st.bannedWords()) === '["가","나"]' && RCM.KEYS.includes('bannedWords'), '  서버 /v2/config 의 room.bannedWords 를 받는다');
  chk(RCM.BANNED_WORD_LEN_MAX === 20, '  길이 상한 20');
  chk(RCM.BANNED_WORDS_MAX === BW.BANNED_MAX, '★ 줄 수 상한이 판정(BANNED_MAX)과 같다 — 넘는 낱말을 받아 놓고 판정에서 버리지 않게');
}

say('── 8. mutation test');
{
  const broken = classic(RS_SRC.replace('  if(mOk) return Math.min(m, cap);\n', ''), 'TwRoomSettings');
  chk(broken.roomCap({ max: 4 }, 10) === 10, '방 최대 인원을 안 보면 2절 «작은 쪽» 이 빨강이 된다');
  const capGuess = classic(RS_SRC.replace('  if(cap == null) return mOk ? m : null;\n', ''), 'TwRoomSettings');
  chk(capGuess.roomCap({ max: 4 }, null) !== 4, '★ 모르는 정원 갈래를 빼면(Math.min(m, null) = 0) 2절 «정원을 모르면» 이 빨강');
  const clampGuess = classic(RS_SRC.replace(/  if\(cap == null\)\{ const k = [^\n]*\n/, ''), 'TwRoomSettings');
  chk(clampGuess.clampMax(undefined, null) !== null, '★ 모르는 정원에 최대 인원을 짐작하면(2) 2절이 빨강');
  const noBan = classic(RS_SRC.replace("if(bw.hasBannedWord(title, banned)) return { ok: false, reason: 'banned' };", ''), 'TwRoomSettings');
  chk(noBan.checkTitle('나쁜말', ['나쁜말'], BW).ok === true, '금칙어 확인을 빼면 2절 «banned» 가 빨강이 된다');
  const noStrip = classic(BW_APP.replace(".replace(/[^\\p{L}]/gu, '')", ''), 'TwBannedWords');
  chk(noStrip.hasBannedWord('나.쁜 말', noStrip.cleanBannedList(['나쁜말'])) === false, '글자만 남기기를 빼면 1절 «기호를 끼운 금칙어도 잡는다» 가 빨강이 된다');
  const noRange = classic(RS_SRC.replace('if(Number.isInteger(e.max) && e.max >= ROOM_MAX_MIN && e.max <= ROOM_MAX_MAX) out.max = e.max;', 'if(e.max != null) out.max = e.max;'), 'TwRoomSettings');
  chk('max' in noRange.serverCreateOf('workingroom', true, { max: 99 }), '최대 인원 범위 거르기를 빼면 5-2절 «범위 밖은 뺀다» 가 빨강이 된다');
  const noSecret = classic(RS_SRC.replace("return secretOpen ? { channel: SECRET_ROOM_CHANNEL, music: !!secretOpen.music } : null;", 'return null;'), 'TwRoomSettings');
  chk(noSecret.serverJoinCreate(false, null, false, null, { music: true }) === null, '시크릿룸 갈래를 빼면 5-2절 «주인이 열면» 이 빨강이 된다');
  const noExtraClear = (RE_SRC.match(/function _clearPendingCreate\(\)\{[^\n]*\}/) || [''])[0].replace(' _pendingExtra = null;', '');
  const nb = new Function('window', 'let _pendingExtra = { title: 1 };\n' + noExtraClear + '\n_clearPendingCreate(); return _pendingExtra;')({});
  chk(nb !== null, '고른 값 비우기를 빼면 5-2절 «비운다» 가 빨강이 된다');
}

say('');
say('통과 ' + pass + ' · 실패 ' + fail);
process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
