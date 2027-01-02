/*
 * 방 안 정보 칸 — 제목 줄 · [⚙ 방 설정](방장만 · 제목 · 공개 · 🔒 비밀번호 · 자동 저장) 검사 — 모듈을 그대로 불러 돌린다(가짜 DOM).
 * 1. room-settings.js 의 보일 제목(displayTitle) · 공개 안내  2. room-info-ui.js 그리기(방 밖 · 방장 / 손님 · 금칙어 · 글로만 · 방 창과 F1 탭 두 곳)
 * 3. 자동 저장(제목 Enter · 벗어남 · Esc 되돌림 · 금칙어 · 공개 · 시크릿룸 · 실패 되돌림 · 차례 · 그새 방장이 바뀜)
 * 3-2. 🔒 비밀번호(걸기 · 변경 · 해제 확인 · 라이선스 없음 · 모름 · 거절 · 공개와 하나만)  3-3. 🙋 방장만 초대(투게더룸만 · 처음 값 · 켜고 끄기 · 실패 되돌림)  4. room-state 판정 · 로비 카드  5. mutation test
 * (배선 글자 절은 #1221 3단계에서 걷었다 · 싣는 순서 · 만드는 줄은 smoke.js · 이름 실종은 sim-global-names 가 본다)
 * 설계: docs/ROOM_LOBBY.md 5.1 · 5.2
 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const need = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ say('  ? 원본 못 찾음 — ' + f); process.exit(2); } };
const BW_SRC = need('banned-words.js'), RS_SRC = need('room-settings.js'), UI_SRC = need('room-info-ui.js');
const M_SRC = need('room-lobby-model.js'), PW_SRC = need('room-pw.js'), PINS_SRC = need('pw-pins.js'), IP_SRC = need('invite-perm.js');
const classic = (src, name, extra) => { const w = Object.assign({}, extra || {}); new Function('window', src)(w); return w[name]; };
const BW = classic(BW_SRC, 'TwBannedWords');
const RS = classic(RS_SRC, 'TwRoomSettings');
const IP = classic(IP_SRC, 'TwInvitePerm');
const tick = () => new Promise((r) => setTimeout(r, 0));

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

/* 가짜 DOM — 이 칸이 쓰는 만큼만. innerHTML 을 쓰면 던진다(남이 쓴 제목은 글로만). 두 칸(ri · fsRi)이 다 있다 */
const HIDDEN0 = /^(ri|fsRi)(Box|Edit|Panel|PwEntry|PwConfirm|OpenConfirm|PwOff|PwLic)$/;
function mkDom(){
  const els = {};
  const doc = { activeElement: null };
  const mkEl = (id) => {
    const L = {};
    const e = { id, hidden: HIDDEN0.test(id), disabled: false, checked: false, value: '', textContent: '', title: '', offsetWidth: 1,
      focused: 0, focus(){ this.focused++; doc.activeElement = this; },
      blur(){ if(doc.activeElement === this) doc.activeElement = null; if(this.onblur) this.onblur(); },
      addEventListener(t, f){ (L[t] = L[t] || []).push(f); }, fire(t, ev){ (L[t] || []).forEach((f) => f(Object.assign({ preventDefault(){}, stopPropagation(){} }, ev || {}))); },
      get innerHTML(){ throw new Error('innerHTML 금지'); }, set innerHTML(v){ throw new Error('innerHTML 금지'); },
      classList: { _s: new Set(), add(c){ this._s.add(c); }, remove(c){ this._s.delete(c); }, toggle(c, on){ on ? this._s.add(c) : this._s.delete(c); }, contains(c){ return this._s.has(c); } } };
    return e;
  };
  const el = (id) => els[id] || (els[id] = mkEl(id));
  const pins = { ri: [0, 1, 2, 3].map((i) => el('riPin' + i)), fsRi: [0, 1, 2, 3].map((i) => el('fsRiPin' + i)) };
  doc.getElementById = el;
  doc.querySelectorAll = (sel) => { const m = /^#(ri|fsRi)PwPins \.room-pw-pin$/.exec(sel); return m ? pins[m[1]] : []; };
  return { doc, el, pins };
}
const PW = classic(PW_SRC, 'TwRoomPw');
const PINS = classic(PINS_SRC, 'TwPwPins', { TwRoomPw: PW });

function mkUi(o, src){
  const { doc, el, pins } = mkDom();
  global.document = doc;
  const st = Object.assign({ me: 'u1', code: 'COZY-AB12', meta: { host: 'u1', title: '마감방', hostName: '도토리', open: true }, banned: [], lic: true, known: true, channel: 2, feature: true,
    save: async () => ({ ok: true }) }, o || {});
  const log = { saves: [], errors: [], asked: 0, rem: [] };
  const premFns = [];
  const UI = classic(src || UI_SRC, 'TwRoomInfoUi');
  const ui = UI.createRoomInfoUi({
    roomSettings: RS, bannedWords: BW, roomPw: PW, pwPins: PINS, rcStore: () => ({ bannedWords: () => st.banned }),
    isHost: () => !!(st.meta && st.me && st.meta.host === st.me), isSecretRoom: () => /^SCRT-/.test(st.code || ''), roomCode: () => st.code, meta: () => st.meta,
    invitePerm: IP, serverFeatures: { on: (n) => { if(n !== 'inviteHostOnly') throw new Error('모르는 기능 ' + n); return st.feature; } }, channel: () => st.channel,   // 서버 기능 표(가짜 — 켬 / 끔) · 채널
    isLicensed: () => st.lic, premiumKnown: () => st.known, premiumBlocked: () => { log.asked++; return 'unknown'; },
    onPremiumChanged: (fn) => { premFns.push(fn); },
    saveInfo: async (room, info) => { log.saves.push([room, info]); return st.save(room, info); },
    notifyError: (c) => log.errors.push(c),
  });
  ui.onPanel((p, open) => log.rem.push((open ? 'open:' : 'close:') + p));
  /* 서버가 바뀐 meta 를 돌려준 것처럼 — 저장이 성공하면 meta 를 고쳐 paint(room-entry 가 meta 때 부르는 것과 같다) */
  const echo = (info) => { st.meta = Object.assign({}, st.meta, info.title !== undefined ? { title: info.title } : {}, info.open !== undefined ? { open: info.open } : {}, info.inviteAll !== undefined ? { inviteAll: info.inviteAll } : {},
    'pw' in info ? { locked: info.pw !== null } : {}); if('pw' in info && info.pw === null) delete st.meta.locked; ui.paint(); };
  const typePw = (v, p) => { const list = pins[p || 'ri']; [...v].forEach((d, i) => { list[i].value = d; list[i].fire('input'); }); };
  const premChanged = () => premFns.forEach((f) => f());   // account-state.js _setPremium 이 돌리는 알림
  return { ui, el, st, log, echo, pins, typePw, doc, premChanged };
}
const settle = async () => { for(let i = 0; i < 5; i++) await tick(); };

(async () => {
  say('── 1. room-settings.js — 보일 제목 · 공개 안내');
  {
    const d = (t, hn, b) => RS.displayTitle(t, hn, b, b ? BW : undefined);
    chk(d('마감방', '도토리').text === '마감방' && !d('마감방', '도토리').isDefault, '제목이 있으면 그 제목');
    chk(d('', '도토리').text === '도토리 님의 방' && d('', '도토리').isDefault && d('  ', ' 도토리 ').text === '도토리 님의 방', '  빈 제목(공백만 포함) → «닉네임 님의 방»');
    chk(d(undefined, '').text === '이름 없는 방' && d(null, null).isDefault, '  닉네임도 없으면 «이름 없는 방»');
    chk(d('바보방', '도토리', ['바보']).text === '도토리 님의 방' && d('바보방', '도토리', ['바보']).isDefault, '★ 금칙어에 걸린 제목은 기본값으로(방 안은 _meta 를 그대로 받으니 여기서 거른다)');
    chk(d('바보방', '도토리').text === '바보방', '  목록을 안 주면 거르지 않는다(로비 목록은 realtime 서버가 이미 거름)');
    chk(typeof RS.OPEN_HINT.on === 'string' && typeof RS.OPEN_HINT.off === 'string' && Object.isFrozen(RS.OPEN_HINT), '«방 목록에 공개» 안내 한 벌');
  }

  say('── 2. 그리기');
  let t = mkUi();
  t.ui.paint();
  chk(!t.el('riBox').hidden && t.el('riTitle').textContent === '마감방' && !t.el('riTitle').classList.contains('dim') && !t.el('riEdit').hidden, '방장 — 제목 줄 · [⚙ 방 설정] 이 보인다');
  chk(!t.el('fsRiBox').hidden && t.el('fsRiTitle').textContent === '마감방' && !t.el('fsRiEdit').hidden, '★ F1 방 연결 탭에도 같은 줄 · 같은 버튼(지금 방장만)');
  t = mkUi({ me: 'u2' }); t.ui.paint();
  chk(!t.el('riBox').hidden && t.el('riEdit').hidden && t.el('fsRiEdit').hidden, '★ 손님 — 제목만 보이고 [방 설정] 은 두 곳 모두 숨는다');
  t = mkUi({ me: null }); t.ui.paint();
  chk(t.el('riEdit').hidden, '  내 코드를 모르면 방장으로 안 본다');
  t = mkUi({ code: null }); t.ui.paint();
  chk(t.el('riBox').hidden && t.el('fsRiBox').hidden, '방 밖이면 줄째 숨는다');
  t = mkUi({ meta: null }); t.ui.paint();
  chk(t.el('riBox').hidden, '  meta 를 아직 못 받았으면 숨는다');
  t = mkUi({ meta: { host: 'u1', title: '', hostName: '도토리' } }); t.ui.paint();
  chk(t.el('riTitle').textContent === '도토리 님의 방' && t.el('riTitle').classList.contains('dim'), '  빈 제목은 기본값 · 흐리게');
  t = mkUi({ meta: { host: 'u1', title: '바보들의 방', hostName: '도토리' }, banned: ['바보'] }); t.ui.paint();
  chk(t.el('riTitle').textContent === '도토리 님의 방', '★ 금칙어 제목은 방 안에서도 기본값으로');
  t = mkUi({ meta: { host: 'u2', title: '<img src=x onerror=alert(1)>', hostName: '' } }); t.ui.paint();
  chk(t.el('riTitle').textContent === '<img src=x onerror=alert(1)>', '★ 남이 쓴 제목은 글로만(innerHTML 을 쓰면 가짜 DOM 이 던진다)');

  say('── 3. 자동 저장');
  t = mkUi(); t.ui.paint();
  t.el('riEdit').onclick();
  chk(!t.el('riPanel').hidden && t.el('riTitleIn').value === '마감방' && t.el('riOpen').checked && !t.el('riOpenRow').hidden && t.el('riTitleCount').textContent === '3/20', '[방 설정] → 지금 제목 · 공개로 칸이 열린다');
  chk(t.el('riOpenHint').textContent === RS.OPEN_HINT.on, '  공개 안내는 방 만들기 창과 같은 글');
  chk(t.doc.activeElement === t.el('riTitleIn'), '  열면 제목 칸에 초점');
  t.el('riTitleIn').value = '  새 제목  ';
  t.el('riTitleIn').onkeydown({ key: 'Enter', preventDefault(){}, stopPropagation(){} });
  await settle();
  chk(t.log.saves.length === 1 && t.log.saves[0][0] === 'COZY-AB12' && JSON.stringify(t.log.saves[0][1]) === '{"title":"새 제목"}' && !t.el('riPanel').hidden, '★ 제목 Enter → 그 칸만 바로 저장(앞뒤 공백 걷음) · 칸은 열린 채');
  chk(t.el('riSaved').classList.contains('show'), '★ 저장되면 «✓ 저장됐어요»');
  t.echo(t.log.saves[0][1]);
  t.el('riTitleIn').focus(); t.el('riTitleIn').blur(); await settle();
  chk(t.log.saves.length === 1, '  바뀐 게 없으면 벗어나도 보내지 않는다');
  t.el('riTitleIn').focus(); t.el('riTitleIn').value = '딴 제목'; t.el('riTitleIn').blur(); await settle();
  chk(t.log.saves.length === 2 && t.log.saves[1][1].title === '딴 제목', '★ 칸을 벗어나면(blur) 저장');
  t.el('riTitleIn').focus(); t.el('riTitleIn').value = '치다 만 제목';
  let esc = { key: 'Escape', stopped: false, preventDefault(){}, stopPropagation(){ this.stopped = true; } };
  t.el('riTitleIn').onkeydown(esc);
  chk(t.el('riTitleIn').value === t.st.meta.title && esc.stopped && !t.el('riPanel').hidden, '★ Esc → 서버 값으로 되돌림 · 창은 안 닫힘(Esc 를 위로 안 넘김)');
  t.el('riTitleIn').blur(); await settle();
  chk(t.log.saves.length === 2, '  되돌린 뒤 벗어나도 보내지 않는다');
  t = mkUi({ banned: ['바보'] }); t.ui.paint(); t.el('riEdit').onclick();
  t.el('riTitleIn').value = '바보방'; t.el('riTitleIn').blur(); await settle();
  chk(t.log.saves.length === 0 && t.el('riTitleErr').textContent === RS.TITLE_ERROR_TEXT.banned && t.el('riTitleIn').value === '바보방', '★ 금칙어 — 저장하지 않고 빨간 글 · 친 글은 둔다(고치게)');
  t.el('riTitleIn').oninput();
  chk(t.el('riTitleErr').textContent === '', '  고치기 시작하면 문구가 지워진다');
  t.el('riTitleIn').value = 'ㄱ'.repeat(21); t.el('riTitleIn').blur(); await settle();
  chk(t.log.saves.length === 0 && t.el('riTitleErr').textContent === RS.TITLE_ERROR_TEXT.long, '  21자는 «20자까지»');
  t = mkUi(); t.ui.paint(); t.el('riEdit').onclick();
  t.el('riOpen').checked = false; t.el('riOpen').onchange(); await settle();
  chk(t.log.saves.length === 1 && JSON.stringify(t.log.saves[0][1]) === '{"open":false}' && t.el('riOpenHint').textContent === RS.OPEN_HINT.off, '★ 공개를 누르면 바로 저장(그 칸만) · 안내도 바뀐다');
  t = mkUi({ code: 'SCRT-AB12' }); t.ui.paint(); t.el('riEdit').onclick();
  t.el('riOpen').onchange(); await settle();
  chk(t.el('riOpenRow').hidden && t.el('riPwRow').hidden && t.log.saves.length === 0, '★ 시크릿룸 — 공개 · 비밀번호 줄이 없고 공개는 쓰지 않는다');
  t = mkUi({ save: async () => ({ ok: false }) }); t.ui.paint(); t.el('riEdit').onclick();
  t.el('riOpen').checked = false; t.el('riOpen').onchange(); await settle();
  chk(t.log.errors.join() === 'E-ROOM-04' && t.el('riOpen').checked === true && !t.el('riPanel').hidden && !t.el('riSaved').classList.contains('show'), '★ 저장 실패 → E-ROOM-04 · 칸을 서버 값으로 되돌린다(공개 다시 켬)');
  t = mkUi({ save: async () => { throw new Error('net'); } }); t.ui.paint(); t.el('riEdit').onclick();
  t.el('riTitleIn').value = '새'; t.el('riTitleIn').blur(); await settle();
  chk(t.log.errors.join() === 'E-ROOM-04' && t.el('riTitleIn').value === '마감방', '  던져도 같은 길(제목도 서버 값으로)');
  t = mkUi({ save: async () => ({ ok: false, code: 'title' }) }); t.ui.paint(); t.el('riEdit').onclick();
  t.el('riTitleIn').value = '서버금칙'; t.el('riTitleIn').blur(); await settle();
  chk(!t.log.errors.length && t.el('riTitleErr').textContent === RS.TITLE_ERROR_TEXT.banned && t.el('riTitleIn').value === '서버금칙', '★ 방 서버 금칙어 거절 → 칸 아래 글 · 오류 번호 아님 · 친 글은 둔다');
  t = mkUi({ save: async () => ({ ok: false, code: 'forbidden' }) }); t.ui.paint(); t.el('riEdit').onclick();
  t.el('riOpen').checked = false; t.el('riOpen').onchange(); await settle();
  chk(!t.log.errors.length && t.el('riTitleErr').textContent === '지금 방장만 바꿀 수 있어요' && t.el('riOpen').checked === true, '★ forbidden → «지금 방장만 바꿀 수 있어요» · 칸은 서버 값으로');
  let release = [];
  t = mkUi({ save: () => new Promise((r) => { release.push(() => r({ ok: true })); }) }); t.ui.paint(); t.el('riEdit').onclick();
  t.el('riOpen').checked = false; t.el('riOpen').onchange();
  t.el('riOpen').checked = true; t.el('riOpen').onchange();
  await settle();
  chk(t.log.saves.length === 1, '★ 저장은 한 줄로 — 앞 답을 받기 전엔 다음을 안 보낸다');
  release.shift()(); await settle();
  chk(t.log.saves.length === 2 && t.log.saves[1][1].open === true, '  앞 답이 오면 다음 것을 보낸다(마지막 값이 서버에 남는다)');
  release.shift()(); await settle();
  t = mkUi(); t.ui.paint(); t.el('riEdit').onclick();
  t.st.meta = { host: 'u2', title: '마감방', hostName: '말랑' }; t.ui.paint();
  chk(t.el('riPanel').hidden && t.el('riEdit').hidden, '★ 그새 방장이 넘어가면(승계) 열린 칸이 닫히고 버튼이 사라진다');
  t = mkUi(); t.ui.paint(); t.el('riEdit').onclick();
  t.st.meta = { host: 'u2', title: '마감방' };
  t.el('riOpen').onchange(); await settle();
  chk(t.log.saves.length === 0, '  다시 그리기 전에 바꿔도 방장이 아니면 쓰지 않는다');
  t = mkUi({ me: 'u2' }); t.ui.paint(); t.el('riEdit').onclick();
  chk(t.el('riPanel').hidden, '  손님은 버튼을 눌러도(숨김을 우회해도) 칸이 안 열린다');
  t = mkUi(); t.ui.paint(); t.el('riEdit').onclick(); t.el('riEdit').onclick();
  chk(t.el('riPanel').hidden, '  [방 설정] 을 다시 누르면 닫힌다');
  t = mkUi(); t.ui.paint(); t.el('riEdit').onclick(); t.el('fsRiEdit').onclick();
  t.el('fsRiOpen').checked = false; t.el('fsRiOpen').onchange(); await settle(); t.echo(t.log.saves[0][1]);
  chk(t.el('riOpen').checked === false && t.el('riOpenHint').textContent === RS.OPEN_HINT.off, '★ F1 탭에서 바꾸면 방 창 칸도 같이 바뀐다(meta 가 돌아와 다시 그림)');
  t.el('riTitleIn').focus(); t.el('riTitleIn').value = '치는 중';
  t.st.meta = Object.assign({}, t.st.meta, { title: '딴 데서 바꿈' }); t.ui.paint();
  chk(t.el('riTitleIn').value === '치는 중' && t.el('fsRiTitleIn').value === '딴 데서 바꿈', '  지금 치고 있는 제목 칸은 덮지 않는다(다른 칸은 새 값)');

  say('── 3-2. 🔒 비밀번호');
  t = mkUi(); t.ui.paint(); t.el('riEdit').onclick();
  chk(!t.el('riPwRow').hidden && t.el('riPwState').textContent === '없음' && t.el('riPwSet').textContent === '걸기' && t.el('riPwOff').hidden && t.el('riPwEntry').hidden && t.el('riPwLic').hidden,
    '안 걸린 방 — «없음 [걸기]» · [해제] 없음 · 네 칸 숨김');
  chk(t.el('riPwHint').textContent === '변경하면 지금 방에 있는 사람만 다시 묻지 않아요', '  안내 «변경하면 지금 방에 있는 사람만 다시 묻지 않아요»');
  t.el('riPwSet').onclick();
  chk(!t.el('riPwEntry').hidden && t.doc.activeElement === t.pins.ri[0] && t.el('riPwHint').textContent === '숫자 4자리를 넣으면 바로 저장돼요 · 방 목록 공개는 꺼져요', '★ [걸기] → 네 칸이 열리고 첫 칸에 초점');
  t.typePw('123'); await settle();
  chk(t.log.saves.length === 0, '  세 자리까지는 보내지 않는다');
  t.typePw('1234'); await settle();
  chk(t.log.saves.length === 1 && JSON.stringify(t.log.saves[0][1]) === '{"pw":"1234","open":false}', '★ 넷째 숫자를 치면 바로 저장 — 공개도 한 번에 끈다');
  chk(t.el('riPwEntry').hidden && t.pins.ri.every((p) => p.value === '') && t.el('riSaved').classList.contains('show'), '★ 저장되면 칸을 닫고 숫자를 비운다 · «✓ 저장됐어요»');
  t.el('fsRiEdit').onclick();   // F1 탭 칸도 열어 둔다
  t.echo(t.log.saves[0][1]);
  chk(t.el('riPwState').textContent === '걸려 있음' && t.el('riPwSet').textContent === '변경' && !t.el('riPwOff').hidden && t.el('fsRiPwState').textContent === '걸려 있음', '★ meta.locked → «걸려 있음 [변경][해제]» · F1 탭도');
  t.el('riPwOff').onclick();
  chk(!t.el('riPwConfirm').hidden && t.log.saves.length === 1, '★ [해제] → 확인창부터(바로 풀지 않는다)');
  t.el('riPwConfirmNo').onclick();
  chk(t.el('riPwConfirm').hidden && t.log.saves.length === 1, '  확인창 [취소] → 그대로');
  t.el('riPwOff').onclick(); t.el('riPwConfirmYes').onclick(); await settle();
  chk(t.log.saves.length === 2 && JSON.stringify(t.log.saves[1][1]) === '{"pw":null}' && t.el('riPwConfirm').hidden, '★ 확인창 [해제] → pw:null');
  t.echo(t.log.saves[1][1]);
  chk(t.el('riPwState').textContent === '없음' && t.el('riPwOff').hidden, '  풀리면 «없음 [걸기]»');
  t = mkUi({ meta: { host: 'u1', title: '', open: true, locked: true } }); t.ui.paint(); t.el('riEdit').onclick();
  t.el('riPwSet').onclick(); t.typePw('9999'); await settle();
  chk(t.log.saves.length === 1 && t.log.saves[0][1].pw === '9999', '★ [변경] — 이미 걸려 있어도 새 숫자를 보낸다');
  { let done; t = mkUi({ save: () => new Promise((r) => { done = r; }) }); t.ui.paint(); t.el('riEdit').onclick();
    t.el('riPwSet').onclick(); t.typePw('5678'); await settle();
    const busy = t.pins.ri.every((p) => p.disabled === true) && t.log.saves.length === 1;
    done({ ok: true }); await settle();
    chk(busy && t.pins.ri.every((p) => p.disabled === false), '★ 보내는 동안 네 칸을 잠근다(더 쳐서 두 번 보내지 않게) · 답이 오면 푼다'); }
  t = mkUi({ lic: false }); t.ui.paint(); t.el('riEdit').onclick();
  chk(t.el('riPwSet').disabled && t.el('riPwOff').disabled && !t.el('riPwLic').hidden && t.el('riPwLic').textContent === '👑 프리미엄 라이선스가 있어야 걸거나 변경할 수 있어요', '★ 라이선스가 없다고 확인됨 — 단추가 흐리고 «👑 프리미엄 라이선스가 있어야 걸거나 변경할 수 있어요»');
  t = mkUi({ lic: false, known: false }); t.ui.paint(); t.el('riEdit').onclick();
  chk(!t.el('riPwSet').disabled && t.el('riPwLic').hidden, '★ 라이선스를 모르면 잠그지 않는다');
  t.el('riPwSet').onclick();
  chk(t.log.asked === 1 && t.el('riPwEntry').hidden, '  모를 때 누르면 «확인 중» 만 · 칸은 안 열린다');
  t.st.known = true; t.premChanged();
  chk(t.el('riPwSet').disabled && !t.el('riPwLic').hidden && t.el('riPwEntry').hidden, '★ 칸을 연 뒤 «아님» 으로 확인되면(프리미엄 알림) 열린 칸을 흐림 · 안내 글로 다시 그린다');
  chk(t.el('fsRiPanel').hidden && t.el('fsRiPwLic').hidden, '  닫힌 칸(F1 탭)은 건드리지 않는다 — 열 때 그린다');
  t.st.lic = true; t.premChanged();
  chk(!t.el('riPwSet').disabled && !t.el('riPwOff').disabled && t.el('riPwLic').hidden, '★ 열린 채 «아님 → 있음» 으로 바뀌면 단추가 다시 살아난다');
  t = mkUi({ save: async () => ({ ok: false, code: 'forbidden' }) }); t.ui.paint(); t.el('riEdit').onclick();
  t.el('riPwSet').onclick(); t.typePw('1234'); await settle();
  chk(!t.log.errors.length && /라이선스/.test(t.el('riPwErr').textContent) && t.el('riTitleErr').textContent === '' && t.pins.ri.every((p) => p.value === ''), '★ 거절(forbidden) → 비밀번호 줄 아래 글 · 숫자는 비운다');
  t = mkUi({ save: async () => ({ ok: false }) }); t.ui.paint(); t.el('riEdit').onclick();
  t.el('riPwSet').onclick(); t.typePw('1234'); await settle();
  chk(t.log.errors.join() === 'E-ROOM-04' && t.el('riPwState').textContent === '없음', '  그 밖의 실패 → E-ROOM-04 · 서버 값 그대로');
  t = mkUi(); t.ui.paint(); t.el('riEdit').onclick(); t.el('riPwSet').onclick(); t.typePw('12');
  t.el('riEdit').onclick();
  chk(t.el('riPwEntry').hidden && t.pins.ri.every((p) => p.value === ''), '  칸을 닫으면 치다 만 숫자도 비운다');
  delete global.document;

  /* 비밀번호와 공개는 하나만 */
  {
    const LOCKED = () => ({ host: 'u1', title: '마감방', hostName: '도토리', open: false, locked: true });
    const turnOn = async (u, p) => { u.el((p || 'ri') + 'Open').checked = true; u.el((p || 'ri') + 'Open').onchange(); await settle(); };
    const eitherCase = async (src) => {
      const out = {};
      const mkL = (o) => { const u = mkUi(Object.assign({ meta: LOCKED() }, o), src); u.ui.paint(); u.el('riEdit').onclick(); return u; };
      const asking = (u, p) => !u.el((p || 'ri') + 'OpenConfirm').hidden;
      const back = (u) => !asking(u) && u.el('riOpen').checked === false && u.el('riOpenHint').textContent === RS.OPEN_HINT.offPw;
      let u = mkL();
      out.hint = u.el('riOpenHint').textContent === RS.OPEN_HINT.offPw;
      u.el('riPwSet').onclick();
      out.hint = out.hint && u.el('riPwHint').textContent === '숫자 4자리를 넣으면 바로 저장돼요';   // 이미 꺼진 공개를 «꺼져요» 라 하지 않는다
      await turnOn(u);
      out.asks = asking(u) && u.log.saves.length === 0 && u.el('riOpen').checked && u.el('riOpenHint').textContent === RS.OPEN_HINT.choose && u.el('riPwEntry').hidden;
      u.ui.paint();
      out.repaint = asking(u) && u.el('riOpen').checked === true;
      u.el('riOpenConfirmNo').onclick();
      out.no = back(u) && u.log.saves.length === 0;
      await turnOn(u); u.el('riOpen').checked = false; u.el('riOpen').onchange(); await settle();
      out.untick = back(u) && u.log.saves.length === 0;
      await turnOn(u); u.el('riPwOff').onclick();
      out.oneBox = back(u) && !u.el('riPwConfirm').hidden;
      await turnOn(u);
      out.oneBox = out.oneBox && asking(u) && u.el('riPwConfirm').hidden;
      u.el('riOpenConfirmYes').onclick(); await settle();
      out.yes = u.log.saves.length === 1 && JSON.stringify(u.log.saves[0][1]) === '{"open":true,"pw":null}' && !asking(u);
      u.echo(u.log.saves[0][1]);
      out.yes = out.yes && u.el('riOpen').checked && u.el('riPwState').textContent === '없음' && u.el('riOpenHint').textContent === RS.OPEN_HINT.on;
      u = mkL(); await turnOn(u); u.st.meta = Object.assign(LOCKED(), { locked: false }); u.ui.paint();
      out.gone = !asking(u) && u.el('riOpen').checked === false;
      u = mkL(); await turnOn(u); u.el('riEdit').onclick(); u.el('riEdit').onclick();
      out.gone = out.gone && back(u);
      u = mkL({ save: async () => ({ ok: false, code: 'forbidden' }) }); await turnOn(u); u.el('riOpenConfirmYes').onclick(); await settle();
      out.refused = back(u) && /라이선스/.test(u.el('riPwErr').textContent) && !u.log.errors.length;
      u = mkL({ save: async () => ({ ok: false }) }); await turnOn(u); u.el('riOpenConfirmYes').onclick(); await settle();
      out.refused = out.refused && back(u) && u.log.errors.join() === 'E-ROOM-04';
      u = mkL({ lic: false }); await turnOn(u);
      out.noLic = back(u) && u.log.saves.length === 0 && u.el('riPwErr').textContent === '비밀번호가 걸린 방은 공개할 수 없어요';
      u = mkL({ lic: false, known: false }); await turnOn(u);
      out.unknown = back(u) && u.log.saves.length === 0 && u.log.asked === 1;
      u = mkL(); await turnOn(u); u.st.lic = false; u.premChanged();
      out.licLost = back(u);
      /* 비밀번호를 거는 저장이 가는 중에 공개를 켬 — 둘 다 켜지면 안 된다 */
      let done = null;
      u = mkUi({ meta: Object.assign(LOCKED(), { locked: false }), save: () => new Promise((r) => { done = r; }) }, src); u.ui.paint(); u.el('riEdit').onclick();
      u.el('riPwSet').onclick(); u.typePw('1234'); await settle();
      u.el('riOpen').checked = true; u.el('riOpen').onchange();
      u.st.meta = LOCKED(); done({ ok: true }); await settle();
      out.race = u.log.saves.length === 1 && asking(u);
      /* 이미 둘 다 켜진 방 — 몰래 고치지 않는다 */
      u = mkL({ meta: Object.assign(LOCKED(), { open: true }) });
      out.both = u.el('riOpen').checked && !asking(u) && u.log.saves.length === 0 && u.el('riOpenHint').textContent === RS.OPEN_HINT.onPw;
      return out;
    };
    const WHAT = {
      hint: '걸린 방 — «같이 켤 수 없어요» 안내 · 공개가 꺼져 있으면 네 칸 안내에 «공개는 꺼져요» 가 없다',
      asks: '★ 걸린 방의 공개를 켜면 저장하지 않고 «공개로 바꿀까요» 부터', repaint: '  묻는 동안 meta 가 다시 와도 확인창 · 체크가 그대로',
      no: '★ [취소] → 공개 끔 그대로 · 보내지 않는다', untick: '  묻는 중에 체크를 풀어도 [취소] 와 같다', oneBox: '  해제 확인창과 공개 확인창은 하나만 뜬다',
      yes: '★ [공개로 바꾸기] → 공개 켬 · 비밀번호 해제를 한 번에 보낸다', gone: '  묻는 사이 비밀번호가 풀렸거나 칸을 닫으면 확인창을 거둔다',
      refused: '★ 거절 · 실패 → 공개를 도로 끄고 알린다', noLic: '★ 라이선스가 없어 못 푸는 방장 — 공개를 되돌리고 까닭 글', unknown: '  라이선스를 모르면 «확인 중» 만',
      licLost: '  묻는 사이 라이선스가 없어지면 확인창을 거둔다', race: '★ 비밀번호를 거는 저장이 가는 중에 공개를 켜도 둘 다 켜지지 않는다(답을 보고 묻는다)', both: '★ 이미 둘 다 켜진 방은 있는 그대로 그린다',
    };
    const r = await eitherCase();
    for(const k of Object.keys(WHAT)) chk(r[k] === true, WHAT[k]);
    const EITHER_BREAKS = [
      ["    if(isLocked(meta())){ askOpen(v); return; }\n", "", 'asks', '★ 묻지 않고 둘 다 켬'],
      ["send({ open: true, pw: null })", "send({ open: true })", 'yes', '★ 공개로 바꿔도 비밀번호가 남음'],
      ["    await saving;   // 비밀번호를 거는", "    // 비밀번호를 거는", 'race', '★ 앞 저장을 안 기다림'],
      ["m.open === true || !v.el('OpenConfirm').hidden;", "m.open === true;", 'repaint', '묻는 중에 체크가 꺼짐'],
      ["  if(!isLocked(m) || m.open === true) v.el('OpenConfirm').hidden = true;", "", 'gone', '풀린 뒤에도 확인창이 남음'],
      ["  if(noLicense()){ back(); showPwError(v, PW_TEXT.openLocked); return; }\n", "", 'noLic', '못 푸는 까닭을 안 알림'],
      ["  if(!licensedOrAsk()){ back(); return; }\n", "", 'unknown', '★ 모르는 라이선스로 확인창이 뜸'],
      ["closePwEntry(v); closeOpenConfirm(v); }", "closePwEntry(v); }", 'licLost', '라이선스가 없어져도 확인창이 남음'],
      ["  if(!v.el('Open').checked && !v.el('OpenConfirm').hidden){ closeOpenConfirm(v); return; }", "", 'untick', '묻는 중에 풀면 확인창이 남음'],
      ["v.el('Open').checked ? PW_TEXT.enterOpen : PW_TEXT.enter", "PW_TEXT.enterOpen", 'hint', '꺼진 공개를 «꺼져요» 라 함'],
    ];
    const missed = [];
    for(const [from, to, key, what] of EITHER_BREAKS){
      if(UI_SRC.indexOf(from) < 0){ missed.push('글 못 찾음: ' + what); continue; }
      let rr; try{ rr = await eitherCase(UI_SRC.split(from).join(to)); }catch(_){ rr = {}; }
      if(rr[key]) missed.push(what);
    }
    chk(!missed.length, 'mutation test ' + EITHER_BREAKS.length + '가지를 다 잡는다' + (missed.length ? ' — 못 잡음: ' + missed.join(' · ') : ''));
    delete global.document;
  }

  say('── 3-3. 🙋 방장만 초대');
  t = mkUi(); t.ui.paint(); t.el('riEdit').onclick();
  chk(!t.el('riInviteRow').hidden && t.el('riInviteLbl').textContent === IP.TEXT.hostOnly && t.el('fsRiInviteLbl').textContent === IP.TEXT.hostOnly, '투게더룸 — [방 설정]에 «방장만 친구를 초대할 수 있어요» 줄(두 곳 · 글은 invite-perm.js)');
  chk(t.el('riInviteHost').checked === true, '★ 처음 값은 켬(meta 에 칸이 없으면 방장만)');
  t.el('riInviteHost').checked = false; t.el('riInviteHost').onchange(); await settle();
  chk(t.log.saves.length === 1 && JSON.stringify(t.log.saves[0][1]) === '{"inviteAll":true}' && t.el('riSaved').classList.contains('show'), '★ 끄면 누르는 즉시 inviteAll:true 하나만 저장 · «✓ 저장됐어요»');
  t.echo(t.log.saves[0][1]);
  chk(t.el('riInviteHost').checked === false, '  서버가 돌려준 meta(inviteAll:true)대로 꺼진 채');
  t.el('riInviteHost').checked = true; t.el('riInviteHost').onchange(); await settle();
  chk(t.log.saves.length === 2 && t.log.saves[1][1].inviteAll === false, '  다시 켜면 inviteAll:false');
  t = mkUi({ code: 'SCRT-AB12' }); t.ui.paint(); t.el('riEdit').onclick();
  chk(!t.el('riInviteRow').hidden && t.el('riOpenRow').hidden, '★ 시크릿룸에도 보인다(공개 줄은 없음)');
  t = mkUi({ channel: 1 }); t.ui.paint(); t.el('riEdit').onclick(); t.el('riInviteHost').onchange(); await settle();
  chk(t.el('riInviteRow').hidden && t.log.saves.length === 0, '★ 워킹룸 — 줄이 없고 보내지 않는다(누구나 초대 그대로)');
  t = mkUi({ feature: false }); t.ui.paint(); t.el('riEdit').onclick(); t.el('riInviteHost').onchange(); await settle();
  chk(t.el('riInviteRow').hidden && t.log.saves.length === 0, '★ 서버가 아직 안 받음(기능 표 꺼짐) — 줄이 없고 보내지 않는다');
  t = mkUi({ save: async () => ({ ok: false }) }); t.ui.paint(); t.el('riEdit').onclick();
  t.el('riInviteHost').checked = false; t.el('riInviteHost').onchange(); await settle();
  chk(t.el('riInviteHost').checked === true && t.log.errors.join() === 'E-ROOM-04', '  실패 — 서버 값(켬)으로 되돌리고 E-ROOM-04');
  t = mkUi({ save: async () => ({ ok: false, code: 'forbidden' }) }); t.ui.paint(); t.el('riEdit').onclick();
  t.el('riInviteHost').checked = false; t.el('riInviteHost').onchange(); await settle();
  chk(t.el('riInviteHost').checked === true && t.el('riTitleErr').textContent === '지금 방장만 바꿀 수 있어요' && !t.log.errors.length, '  그새 방장이 바뀜(forbidden) — 되돌리고 칸 아래 글');
  delete global.document;

  say('── 3-4. 🔑 칸 열림 · 닫힘 알림(onPanel) · 저장 표시');
  {
    const u = mkUi({ code: 'SCRT-AB12' }); u.ui.paint();
    u.el('fsRiEdit').onclick();
    chk(u.log.rem.includes('open:fsRi') && !u.log.rem.includes('open:ri'), '★ [방 설정] 을 열면 그 칸 머리로 코드 기억 줄에 알린다(다른 칸은 아님)');
    u.log.rem.length = 0; u.el('fsRiEdit').onclick();
    chk(u.log.rem.join() === 'close:fsRi', '  다시 누르면(닫힘) 닫힘을 알린다');
    u.el('riEdit').onclick(); u.log.rem.length = 0; u.st.meta = Object.assign({}, u.st.meta, { host: 'u2' }); u.ui.paint();
    chk(u.log.rem.includes('close:ri'), '★ 그새 방장이 넘어가 칸이 닫히면 코드 기억 줄도 닫힌다');
    u.ui.flashSavedOf('fsRi');
    chk(u.el('fsRiSaved').classList.contains('show') && !u.el('riSaved').classList.contains('show'), '  flashSavedOf — 그 칸에만 «✓ 저장됐어요»');
  }

  say('── 3-4. 맨 아래 안내 — 방이 닫히는 때 · 자동 퇴장');
  t = mkUi(); t.ui.paint(); t.el('riEdit').onclick();
  chk(!t.el('riNotes').hidden && /라이선스.*방이 닫혀요/.test(t.el('riNoteDisband').textContent) && /6시간/.test(t.el('riNoteAway').textContent), '투게더룸 — 방이 닫히는 때 · 6시간 자동 퇴장 둘 다');
  t = mkUi({ channel: 1 }); t.ui.paint(); t.el('fsRiEdit').onclick();
  chk(!t.el('fsRiNotes').hidden && t.el('fsRiNoteDisband').textContent === '' && /6시간/.test(t.el('fsRiNoteAway').textContent), '★ 워킹룸 — 자동 퇴장만(누구나 이어받아 닫히지 않는다) · F1 탭에도');
  t = mkUi({ code: 'SCRT-AB12' }); t.ui.paint(); t.el('riEdit').onclick();
  chk(t.el('riNotes').hidden && t.el('riNoteAway').textContent === '', '★ 시크릿룸 — 해산도 자동 퇴장도 없어 안내가 없다');
  chk(RS.roomNotes(undefined, false).away === '' && RS.roomNotes(1, false).away.includes((RS.AUTO_EXIT_AFTER_AWAY_MS / 3600000) + '시간'), '  채널을 모르면 안내 없음 · 시간은 내보내는 기준값 그대로');

  say('── 4. 방장 · 시크릿룸 판정 · 로비 카드 제목');
  {
    const RSt = classic(need('room-state.js'), 'TwRoomState');
    chk(RSt.isHost({ host: 'u1' }, 'u1') && !RSt.isHost({ host: 'u1' }, 'u2') && !RSt.isHost({ host: 'u1' }, null) && !RSt.isHost(null, 'u1') && !RSt.isHost({}, undefined),
      'room-state.js 방장 판정 — 내 코드를 모르거나 meta 가 없으면 아니다');
    chk(RSt.isSecretCode('SCRT-AB12') && !RSt.isSecretCode('COZY-AB12') && !RSt.isSecretCode(null) && !RSt.isSecretCode('xSCRT-1'), '  시크릿룸 코드 판정');
    chk(RSt.isLicensed(true, false) && RSt.isLicensed(false, true) && !RSt.isLicensed(false, false) && !RSt.isLicensed(undefined, undefined) && !RSt.isLicensed(1, 'yes'),
      '★ 방 라이선스 = 프리미엄이거나 관리자(참 값만 — 방 입장 · 방 설정 칸이 같은 한 곳)');
    const RSt2 = classic(need('room-state.js').replace("isLicensed(premium, admin){ return premium === true || admin === true; }", "isLicensed(premium, admin){ return premium === true; }"), 'TwRoomState');
    chk(!RSt2.isLicensed(false, true), '  mutation test — 관리자를 빼면 위 줄이 빨강');
  }
  {
    const M = classic(M_SRC, 'TwRoomLobbyModel', { TwRoomSettings: RS });
    const c = M.cardOf('WORK-AA11', { t: '', n: 1, hn: '도토리' }, 10);
    chk(c.title === RS.displayTitle('', '도토리').text && c.titleIsDefault, '로비 카드 제목도 같은 규칙(room-settings displayTitle)');
  }

  say('── 5. mutation test');
  {
    const BREAKS = [
      ["    v.el('Edit').hidden = !host;", "    v.el('Edit').hidden = false;", async (u) => { u = mkUi({ me: 'u2' }, u); u.ui.paint(); return !u.el('riEdit').hidden; }, '손님에게 버튼이 보임'],
      ["  if(r.title === ((typeof m.title === 'string') ? m.title.trim() : '')) return;   // 바뀐 게 없다", "", async (src) => { const u = mkUi(null, src); u.ui.paint(); u.el('riEdit').onclick(); u.el('riTitleIn').blur(); await settle(); return u.log.saves.length > 0; }, '바뀐 게 없어도 보냄'],
      ["  if(!r.ok){ showError(v, roomSettings.TITLE_ERROR_TEXT[r.reason]); return; }", "", async (src) => { const u = mkUi({ banned: ['바보'] }, src); u.ui.paint(); u.el('riEdit').onclick(); u.el('riTitleIn').value = '바보'; u.el('riTitleIn').blur(); await settle(); return u.log.saves.length > 0; }, '★ 금칙어 제목도 보냄'],
      ["  if(isSecretRoom()) return;\n", "", async (src) => { const u = mkUi({ code: 'SCRT-AB12' }, src); u.ui.paint(); u.el('riEdit').onclick(); u.el('riOpen').onchange(); await settle(); return u.log.saves.length > 0; }, '★ 시크릿룸에 공개를 씀'],
      ["  if(m) fillForm(v, m);   // 실패 — 서버 값으로 되돌린다", "", async (src) => { const u = mkUi({ save: async () => ({ ok: false }) }, src); u.ui.paint(); u.el('riEdit').onclick(); u.el('riOpen').checked = false; u.el('riOpen').onchange(); await settle(); return u.el('riOpen').checked === false; }, '★ 실패해도 칸이 안 돌아감'],
      ["  const p = saving.then(run, run);", "  const p = run();", async (src) => { const rel = []; const u = mkUi({ save: () => new Promise((r) => rel.push(r)) }, src); u.ui.paint(); u.el('riEdit').onclick(); u.el('riOpen').onchange(); u.el('riOpen').onchange(); await settle(); return u.log.saves.length > 1; }, '★ 저장이 겹쳐 나감(차례 없음)'],
      ["    onChange: (val) => { if(roomPw.isPw(val)) savePw(v, val); },", "    onChange: (val) => { savePw(v, val); },", async (src) => { const u = mkUi(null, src); u.ui.paint(); u.el('riEdit').onclick(); u.el('riPwSet').onclick(); u.typePw('1'); await settle(); return u.log.saves.length > 0; }, '★ 덜 찬 비밀번호를 보냄'],
      ["  v.el('PwRow').hidden = isSecretRoom();", "  v.el('PwRow').hidden = false;", async (src) => { const u = mkUi({ code: 'SCRT-AB12' }, src); u.ui.paint(); u.el('riEdit').onclick(); return !u.el('riPwRow').hidden; }, '★ 시크릿룸에 비밀번호 줄'],
      ["  v.el('PwConfirm').hidden = false;", "  clearPw(v);", async (src) => { const u = mkUi({ meta: { host: 'u1', locked: true } }, src); u.ui.paint(); u.el('riEdit').onclick(); u.el('riPwOff').onclick(); await settle(); return u.log.saves.length > 0; }, '★ 확인 없이 해제'],
      ["function noLicense(){ return !isLicensed() && premiumKnown(); }", "function noLicense(){ return !isLicensed(); }", async (src) => { const u = mkUi({ lic: false, known: false }, src); u.ui.paint(); u.el('riEdit').onclick(); return u.el('riPwSet').disabled; }, '★ 모르는 라이선스에 잠금'],
      ["  v.pins.setDisabled(true);\n", "", async (src) => { let done; const u = mkUi({ save: () => new Promise((r) => { done = r; }) }, src); u.ui.paint(); u.el('riEdit').onclick(); u.el('riPwSet').onclick(); u.typePw('5678'); await settle(); const ok = u.pins.ri.every((p) => p.disabled === true); done({ ok: true }); await settle(); return !ok; }, '보내는 동안 칸을 안 잠금'],
      ["function noLicense(){ return !isLicensed() && premiumKnown(); }", "function noLicense(){ return false; }", async (src) => { const u = mkUi({ lic: false }, src); u.ui.paint(); u.el('riEdit').onclick(); return !u.el('riPwSet').disabled; }, '라이선스 없어도 단추가 살아 있음'],
      ["  for(const v of views) if(!v.el('Panel').hidden) paintPw(v, m);", "", async (src) => { const u = mkUi({ lic: false, known: true }, src); u.ui.paint(); u.el('riEdit').onclick(); u.st.lic = true; u.premChanged(); return u.el('riPwSet').disabled; }, '★ 열린 칸이 «아님 → 있음» 을 못 받아 단추가 흐린 채 남음'],
      ["  for(const v of views) if(!v.el('Panel').hidden) paintPw(v, m);", "  for(const v of views) paintPw(v, m);", async (src) => { const u = mkUi({ lic: false, known: false }, src); u.ui.paint(); u.el('riEdit').onclick(); u.st.known = true; u.premChanged(); return !u.el('fsRiPwLic').hidden; }, '닫힌 칸까지 다시 그림'],
      ["  if(isLicensed()) return true;", "  return true;", async (src) => { const u = mkUi({ lic: false, known: false }, src); u.ui.paint(); u.el('riEdit').onclick(); u.el('riPwSet').onclick(); return !u.el('riPwEntry').hidden; }, '모를 때도 칸이 열림'],
      ["  closePwEntry(v);\n  afterSave", "  afterSave", async (src) => { const u = mkUi(null, src); u.ui.paint(); u.el('riEdit').onclick(); u.el('riPwSet').onclick(); u.typePw('1234'); await settle(); return u.pins.ri.some((p) => p.value !== ''); }, '★ 보낸 뒤 숫자가 칸에 남음'],
      ["  if(document.activeElement !== v.el('TitleIn')) v.el('TitleIn').value", "  v.el('TitleIn').value", async (src) => { const u = mkUi(null, src); u.ui.paint(); u.el('riEdit').onclick(); u.el('riTitleIn').focus(); u.el('riTitleIn').value = '치는 중'; u.ui.paint(); return u.el('riTitleIn').value !== '치는 중'; }, '치는 중인 제목을 덮음'],
      ["  if(!inviteRuleOn()) return;\n  const res = await send({ inviteAll", "  const res = await send({ inviteAll", async (src) => { const u = mkUi({ channel: 1 }, src); u.ui.paint(); u.el('riEdit').onclick(); u.el('riInviteHost').onchange(); await settle(); return u.log.saves.length > 0; }, '★ 워킹룸에서도 초대 권한을 씀'],
      ["const inviteRuleOn = () => invitePerm.ruleOn(serverFeatures, channel());", "const inviteRuleOn = () => invitePerm.applies(channel());", async (src) => { const u = mkUi({ feature: false }, src); u.ui.paint(); u.el('riEdit').onclick(); u.el('riInviteHost').onchange(); await settle(); return !u.el('riInviteRow').hidden || u.log.saves.length > 0; }, '★ 서버 기능 표를 안 봄(서버가 안 받는데 줄 · 저장)'],
      ["  v.el('InviteRow').hidden = !inviteRuleOn();", "  v.el('InviteRow').hidden = false;", async (src) => { const u = mkUi({ feature: false }, src); u.ui.paint(); u.el('riEdit').onclick(); return !u.el('riInviteRow').hidden; }, '★ 서버가 안 받는데 줄이 보임'],
      ["roomSettings.roomNotes(channel(), isSecretRoom())", "roomSettings.roomNotes(channel(), false)", async (src) => { const u = mkUi({ code: 'SCRT-AB12' }, src); u.ui.paint(); u.el('riEdit').onclick(); return !u.el('riNotes').hidden; }, '★ 시크릿룸에 틀린 안내가 보임'],
      ["  paintNotes(v);\n", "", async (src) => { const u = mkUi(null, src); u.ui.paint(); u.el('riEdit').onclick(); return !u.el('riNoteAway').textContent; }, '안내를 안 그림'],
      ["  v.el('InviteHost').checked = invitePerm.hostOnly(m);", "  v.el('InviteHost').checked = m.inviteAll === true;", async (src) => { const u = mkUi(null, src); u.ui.paint(); u.el('riEdit').onclick(); return u.el('riInviteHost').checked !== true; }, '★ 처음 값이 꺼짐으로 보임'],
      ["send({ inviteAll: !v.el('InviteHost').checked })", "send({ inviteAll: v.el('InviteHost').checked })", async (src) => { const u = mkUi(null, src); u.ui.paint(); u.el('riEdit').onclick(); u.el('riInviteHost').checked = false; u.el('riInviteHost').onchange(); await settle(); return !(u.log.saves[0] && u.log.saves[0][1].inviteAll === true); }, '★ 뜻이 거꾸로 저장됨'],
      ["    if(!v.el('Panel').hidden) fillForm(v, m);   // 다른 곳(다른 칸 · 서버)에서 바뀐 값", "", async (src) => { const u = mkUi(null, src); u.ui.paint(); u.el('riEdit').onclick(); u.st.meta = Object.assign({}, u.st.meta, { open: false }); u.ui.paint(); return u.el('riOpen').checked === true; }, '★ 다른 곳에서 바뀐 값이 안 보임(두 곳이 어긋남)'],
      ["  panelFns.forEach((f) => f(v.p, true));\n", "", async (src) => { const u = mkUi({ code: 'SCRT-AB12' }, src); u.ui.paint(); u.el('riEdit').onclick(); return !u.log.rem.includes('open:ri'); }, '★ 열어도 코드 기억 줄을 안 읽음'],
      ["  panelFns.forEach((f) => f(v.p, false));", "", async (src) => { const u = mkUi(null, src); u.ui.paint(); u.el('riEdit').onclick(); u.el('riEdit').onclick(); return !u.log.rem.includes('close:ri'); }, '닫아도 코드 기억 줄이 안 닫힘'],
    ];
    const missed = [];
    for(const [from, to, broken, what] of BREAKS){
      if(UI_SRC.indexOf(from) < 0){ missed.push('글 못 찾음: ' + what); continue; }
      let r; try{ r = await broken(UI_SRC.split(from).join(to)); }catch(_){ r = true; }
      if(!r) missed.push(what);
    }
    chk(!missed.length, 'mutation test ' + BREAKS.length + '가지를 다 잡는다' + (missed.length ? ' — 못 잡음: ' + missed.join(' · ') : ''));
    const noBan = classic(RS_SRC.replace('if(title && !(bw && banned && bw.hasBannedWord(title, banned)))', 'if(title)'), 'TwRoomSettings');
    chk(noBan.displayTitle('바보방', '도토리', ['바보'], BW).text === '바보방', '금칙어 거르기를 빼면 1절 «금칙어 제목은 기본값» 이 빨강');
    delete global.document;
  }

  say('');
  say('통과 ' + pass + ' · 실패 ' + fail);
  process.exit(fail ? 1 : 0);
})();
