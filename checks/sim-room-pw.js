/*
 * 🔒 잠긴 방 입장 — 비밀번호 규칙(room-pw.js) · 비밀번호 창(room-pw-ui.js)을 그대로 불러 돌린다(가짜 DOM).
 * 1. 거절 → 창 모양(물음 · 틀림 · 막힘 두 가지 · 모르는 막힘 · 경계값)  2. 숫자 확인  3. 창(네 칸 · 붙여넣기 · 되돌리기 · Enter · Esc · 막힘 · 겹친 질문)
 * 네 칸 입력 규칙은 pw-pins.js(방 만들기 · 방 설정도 같은 것).
 * 4. mutation test. 입장 흐름(다시 입장 · 창 닫기)은 sim-room-entry.js, 방 포트(join.pw · 거절 칸)는 sim-room-rt.js 가 본다.
 * 설계: #962 설계 시트 · 방 비밀번호 화면 시안 1번
 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0, quiet = false, qfail = 0;
const say = (s) => { if(!quiet) console.log(s); };
const chk = (ok, msg) => { if(quiet){ if(!ok) qfail++; return; } ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const need = (names) => { for(const f of names){ try{ return fs.readFileSync(f, 'utf8'); }catch(_){} } console.log('  ? 원본 못 찾음 — ' + names[0]); process.exit(2); };
const SRC0 = {
  PW: need(['room-pw.js', 'parts/room/room-pw.js', 'app/parts/room/room-pw.js']),
  UI: need(['room-pw-ui.js', 'parts/room/room-pw-ui.js', 'app/parts/room/room-pw-ui.js']),
  PINS: need(['pw-pins.js', 'parts/room/pw-pins.js', 'app/parts/room/pw-pins.js']),
  RUN: need(['desktop-run.js', 'parts/launcher/desktop-run.js', 'app/parts/launcher/desktop-run.js']),
  KEYS: need(['fn-keys.js', 'parts/launcher/fn-keys.js', 'app/parts/launcher/fn-keys.js']),
};
/* 목록 상수(문자열)를 그대로 꺼내 선택자 하나하나로 나눈다 */
const selList = (src, name) => { const m = new RegExp('const ' + name + " = '([^']*)'").exec(src); return m ? m[1].split(',').map((x) => x.trim()) : null; };
const classic = (src, name, w) => { w = w || {}; new Function('window', src)(w); return w[name]; };
/* 가짜 window — 창이 거는 keydown(캡처)만 받아 둔다 · key 를 쏘면 막혔는지(stopPropagation)를 돌려준다 */
const mkWin = () => { const L = []; return { addEventListener(t, f, cap){ if(t === 'keydown') L.push({ f, cap: !!cap }); }, _L: L,
  key(k){ const ev = { key: k, stopped: false, prevented: false, preventDefault(){ this.prevented = true; }, stopPropagation(){ this.stopped = true; } }; L.forEach((h) => h.f(ev)); return ev; } }; };
const tick = () => new Promise((r) => setTimeout(r, 5));
/* 약속을 잠깐만 기다린다 — 망가뜨린 판에서 영영 안 풀려도 node 가 조용히 빠지지 않게 */
const within = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r('__hang'), 50))]);
process.exitCode = 1;

/* 가짜 DOM — 창이 쓰는 만큼만 */
function mkDom(){
  const els = {};
  const mkEl = (id) => {
    const L = {};
    return { id, hidden: false, disabled: false, value: '', textContent: '', focused: 0, dataset: {},
      focus(){ this.focused++; dom.active = this; },
      addEventListener(t, f){ (L[t] = L[t] || []).push(f); },
      fire(t, ev){ (L[t] || []).forEach((f) => f(Object.assign({ preventDefault(){}, stopPropagation(){} }, ev || {}))); },
      classList: { _s: new Set(), add(c){ this._s.add(c); }, remove(c){ this._s.delete(c); }, toggle(c, on){ on ? this._s.add(c) : this._s.delete(c); }, contains(c){ return this._s.has(c); } } };
  };
  const pins = [0, 1, 2, 3].map((i) => mkEl('pin' + i));
  const dom = { active: null, pins,
    getElementById: (id) => els[id] || (els[id] = mkEl(id)),
    querySelectorAll: (sel) => (sel === '#roomPwPins .room-pw-pin' ? pins : []) };
  return dom;
}
function mkUi(S){
  const dom = mkDom();
  global.document = dom;
  const PW = classic(S.PW, 'TwRoomPw');
  const win = mkWin();
  const PINS = classic(S.PINS, 'TwPwPins', { TwRoomPw: PW });   // 네 칸 입력 규칙(pw-pins.js) — 방 만들기 · 방 설정과 같은 한 벌
  const ui = classic(S.UI, 'TwRoomPwUi', win).createRoomPwUi({ roomPw: PW, pwPins: PINS });
  return { ui, dom, el: dom.getElementById, PW, win };
}
const type = (dom, i, v) => { dom.pins[i].value = v; dom.pins[i].fire('input'); };

async function judge(S){
  const PW = classic(S.PW, 'TwRoomPw');
  say('── 0. 바탕화면 실행 화면');
  const hit = selList(S.RUN, 'UI_HIT_SEL'), keys = selList(S.KEYS, 'OPEN_MODAL_SEL');
  chk(!!hit && hit.includes('#roomPwModal') && !hit.includes('#roomPwOverlay'), '★ 창 상자(#roomPwModal)가 클릭 받는 목록(UI_HIT_SEL)에 있다 — 화면 전체를 덮는 겉판은 넣지 않는다(뒤로 클릭이 새지도 막히지도 않게)');
  chk(!!keys && keys.includes('#roomPwOverlay.on'), '  창이 떠 있으면 함수키 단축키가 다른 창을 열지 않는다(OPEN_MODAL_SEL)');
  say('── 1. 거절 → 창 모양');
  const at = new Date(2026, 11, 19, 21, 40).getTime();
  const v1 = PW.viewOf({ ok: false, code: 'pwRequired' });
  chk(v1 && v1.kind === 'ask' && v1.canEnter === true && v1.text === '방장이 정한 숫자 4자리를 넣어 주세요', 'pwRequired → 물음(네 자리를 넣어 주세요)');
  const v2 = PW.viewOf({ ok: false, code: 'pwWrong', left: 3 });
  chk(v2 && v2.kind === 'wrong' && v2.canEnter && v2.text === '비밀번호가 틀렸어요 (남은 3번)', 'pwWrong left 3 → «틀렸어요 (남은 3번)» · 다시 넣을 수 있음');
  const v2b = PW.viewOf({ ok: false, code: 'pwWrong', left: 1 });
  chk(v2b && v2b.kind === 'wrong' && /남은 1번/.test(v2b.text), '  남은 1번(막히기 직전)도 틀림');
  const v3 = PW.viewOf({ ok: false, code: 'pwWrong' });
  chk(v3 && v3.kind === 'wrong' && v3.text === '비밀번호가 틀렸어요', '  남은 횟수를 모르면 숫자를 적지 않는다');
  const v4 = PW.viewOf({ ok: false, code: 'pwWrong', left: 0, until: at, lock: 'user' });
  chk(v4 && v4.kind === 'locked' && v4.lock === 'user' && !v4.canEnter && v4.text === '너무 여러 번 틀렸어요. 21:40 뒤에 다시 해 주세요', '★ 나만 막힘 → «너무 여러 번 틀렸어요. 21:40 뒤에»');
  const v5 = PW.viewOf({ ok: false, code: 'pwWrong', left: 0, until: at, lock: 'room' });
  chk(v5 && v5.kind === 'locked' && v5.lock === 'room' && v5.text === '지금 이 방은 비밀번호 입장을 잠시 막았어요. 21:40 뒤에 다시 해 주세요', '★ 방 전체 막힘 → 다른 문구(안 틀린 사람에게 «틀렸어요» 를 보이지 않는다)');
  const v6 = PW.viewOf({ ok: false, code: 'pwWrong', left: 0, until: at });
  chk(v6 && v6.kind === 'locked' && v6.lock === null && /^지금은 비밀번호로 들어갈 수 없어요\. 21:40/.test(v6.text), '  막힘 종류를 모르면 어느 쪽인지 짐작하지 않는 문구');
  const v7 = PW.viewOf({ ok: false, code: 'pwWrong', left: 0, lock: 'room' });
  chk(v7 && v7.kind === 'locked' && /잠시 뒤에 다시 해 주세요$/.test(v7.text), '  끝 시각을 모르면 시각을 적지 않는다');
  const v8 = PW.viewOf({ ok: false, code: 'pwWrong', lock: 'user', until: at });
  chk(v8 && v8.kind === 'locked', '  lock 이 오면 left 가 없어도 막힘');
  const v9 = PW.viewOf({ ok: false, code: 'pwWrong', left: 2, lock: 'zzz' });
  chk(v9 && v9.kind === 'wrong', '  모르는 lock 값은 버린다');
  chk(PW.viewOf({ ok: false, code: 'full' }) === null && PW.viewOf({ ok: true }) === null && PW.viewOf(null) === null, '비밀번호 거절이 아니면 null(정원 · 성공 · 없음)');
  chk(PW.clockText(new Date(2026, 0, 1, 7, 5).getTime()) === '07:05', '시각은 두 자리씩(07:05)');

  say('── 2. 숫자 확인');
  chk(PW.isPw('0427') && PW.isPw('0000') && PW.isPw('9999'), '네 자리 숫자는 통과(0으로 시작해도)');
  chk(!PW.isPw('042') && !PW.isPw('04271') && !PW.isPw('04a7') && !PW.isPw('') && !PW.isPw(427) && !PW.isPw(null), '세 자리 · 다섯 자리 · 글자 · 빈 값 · 숫자형 · null 은 거절');
  chk(PW.digitsOnly(' 0-4 2 7 9') === '0427' && PW.digitsOnly(null) === '' && PW.digitsOnly('ab') === '', '칸에 친 글은 숫자만 · 앞에서 네 자리');

  say('── 3. 비밀번호 창');
  {
    const { ui, dom, el, win } = mkUi(S);
    const p = ui.ask('PLAY-4821', PW.viewOf({ code: 'pwRequired' }));
    await tick();
    chk(el('roomPwOverlay').classList.contains('on') && el('roomPwCode').textContent === 'PLAY-4821' && !el('roomPwMsg').classList.contains('err'), '창을 띄운다 · 방 코드 · 물음은 빨간 글이 아님');
    chk(el('roomPwOk').disabled === true && dom.pins[0].focused >= 1, '  처음엔 [들어가기]가 잠기고 첫 칸에 커서');
    type(dom, 0, '0'); type(dom, 1, '4'); type(dom, 2, '2');
    chk(el('roomPwOk').disabled === true && dom.active === dom.pins[3], '  세 자리까지는 잠김 · 다음 칸으로 넘어간다');
    type(dom, 3, '7');
    chk(el('roomPwOk').disabled === false, '  네 자리를 다 넣으면 [들어가기]가 풀린다');
    el('roomPwOk').fire('click');
    const got = await within(p);
    chk(got === '0427' && dom.pins.every((x) => x.value === ''), '[들어가기] → 넣은 네 자리를 돌려주고 칸을 비운다');
    chk(el('roomPwOverlay').classList.contains('on'), '  답을 기다리는 동안 창은 떠 있다(틀리면 같은 창에서)');
    chk(el('roomPwMsg').textContent === '확인하는 중…' && el('roomPwCancel').disabled === true && el('roomPwOverlay').classList.contains('checking'), '★ 보낸 뒤 «확인하는 중…» · [취소] 꺼짐');
    el('roomPwCancel').fire('click'); el('roomPwClose').fire('click'); win.key('Escape');
    chk(el('roomPwOverlay').classList.contains('on'), '  ★ 서버 답까지는 취소 · ✕ · Esc 로 안 닫힌다(보낸 뒤 취소는 지킬 수 없다)');
    const p2 = ui.ask('PLAY-4821', PW.viewOf({ code: 'pwWrong', left: 3 }));
    chk(el('roomPwMsg').classList.contains('err') && /남은 3번/.test(el('roomPwMsg').textContent) && dom.pins.every((x) => !x.disabled), '틀림 → 빨간 글 · 칸이 다시 열린다');
    chk(el('roomPwCancel').disabled === false && !el('roomPwOverlay').classList.contains('checking'), '  서버 답이 오면 [취소]가 다시 켜진다');
    type(dom, 0, '1234');
    chk(dom.pins.map((x) => x.value).join('') === '1234', '  한 칸에 붙여넣으면 네 칸에 차례로');
    dom.pins[3].fire('keydown', { key: 'Enter' });
    chk(await within(p2) === '1234', '  Enter 로도 보낸다');
    const p3 = ui.ask('PLAY-4821', PW.viewOf({ code: 'pwWrong', left: 2 }));
    type(dom, 0, '5'); type(dom, 1, 'x');
    chk(dom.pins[1].value === '', '  숫자가 아닌 글은 칸에 남지 않는다');
    dom.pins[1].fire('keydown', { key: 'Backspace' });
    chk(dom.pins[0].value === '' && dom.active === dom.pins[0], '  빈 칸에서 지우기 → 앞 칸을 지우고 앞 칸으로');
    dom.pins[0].fire('keydown', { key: 'Enter' });
    await tick();
    let settled = false; p3.then(() => { settled = true; }); await tick();
    chk(!settled, '  네 자리가 안 찼으면 Enter 를 눌러도 보내지 않는다');
    const e1 = win.key('Escape');
    chk(await within(p3) === null && !el('roomPwOverlay').classList.contains('on'), 'Esc → 취소(null) · 창을 닫는다');
    chk(win._L.length === 1 && win._L[0].cap && e1.stopped && e1.prevented, '  ★ window 캡처에서 받아 막는다(ESC 스택 · 아래 창이 같이 닫히지 않게)');
    const e0 = win.key('Escape');
    chk(!e0.stopped && !e0.prevented, '  창이 닫혀 있으면 Esc 를 건드리지 않는다(다른 창 몫)');
    const p4 = ui.ask('PLAY-4821', PW.viewOf({ code: 'pwWrong', left: 0, lock: 'room', until: at }));
    chk(dom.pins.every((x) => x.disabled) && el('roomPwOk').hidden === true && el('roomPwCancel').textContent === '닫기' && /이 방은 비밀번호 입장을/.test(el('roomPwMsg').textContent), '막힘 → 칸을 잠그고 [들어가기]를 숨긴다 · 버튼은 [닫기]');
    type(dom, 0, '1'); type(dom, 1, '2'); type(dom, 2, '3'); type(dom, 3, '4'); el('roomPwOk').fire('click');
    let s4 = false; p4.then(() => { s4 = true; }); await tick();
    chk(!s4, '  막힘에서는 (칸을 건드려도) 보내지 않는다');
    el('roomPwCancel').fire('click');
    chk(await within(p4) === null, '  [닫기] → null');
    const p4b = ui.ask('PLAY-4821', PW.viewOf({ code: 'pwWrong', left: 0, lock: 'user', until: at }));
    win.key('Escape');
    chk(await within(p4b) === null && !el('roomPwOverlay').classList.contains('on'), '★ 막힘(칸이 꺼져 초점 없음)에서도 Esc → null · 창 닫힘');
    const oA = {}, oB = {};
    const p5 = ui.ask('A', PW.viewOf({ code: 'pwRequired' }), oA);
    const p6 = ui.ask('B', PW.viewOf({ code: 'pwRequired' }), oB);
    chk(await within(p5) === null && el('roomPwCode').textContent === 'B', '앞 질문이 남은 채 다시 물으면 앞 것은 취소로 끝낸다(겹쳐 기다리지 않음)');
    ui.close(oA);
    let s6 = false; p6.then(() => { s6 = true; }); await tick();
    chk(!s6 && el('roomPwOverlay').classList.contains('on') && el('roomPwCode').textContent === 'B', '★ 창을 빼앗긴 입장(A)이 close 해도 지금 창(B)은 그대로');
    ui.close(oB);
    chk(await within(p6) === null && !el('roomPwOverlay').classList.contains('on'), 'close(지금 주인) → 기다리던 질문은 null · 창을 닫는다');
    const oC = {}, oD = {};
    const p7 = ui.ask('C', PW.viewOf({ code: 'pwRequired' }), oC);
    ui.takeOver(oC);
    let s7 = false; p7.then(() => { s7 = true; }); await tick();
    chk(!s7 && el('roomPwOverlay').classList.contains('on'), '  자기 표로 takeOver 하면 아무 일 없음');
    ui.takeOver(oD);
    chk(await within(p7) === null && !el('roomPwOverlay').classList.contains('on'), '★ 새 입장이 시작되면(takeOver) 남의 창은 null 로 끝나고 닫힌다');
    const p8 = ui.ask('C', PW.viewOf({ code: 'pwWrong', left: 2 }), oC);
    chk(await within(p8) === null && !el('roomPwOverlay').classList.contains('on'), '  ★ 빼앗긴 입장이 다시 물어도 창을 안 띄우고 바로 null');
  }
}

(async () => {
  await judge(SRC0);
  say('── 4. mutation test');
  const BREAKS = [
    ['PW', "  if(left === 0 || lock){", "  if(left === 0){", '막힘 종류가 와도 left 가 없으면 틀림으로 봄'],
    ['PW', "const head = lock === 'user' ? TEXT.lockUser : lock === 'room' ? TEXT.lockRoom : TEXT.lockUnknown;", "const head = TEXT.lockUser;", '막힘 문구를 하나로(방 전체 막힘에도 «틀렸어요»)'],
    ['PW', "    const tail = Number.isFinite(r.until) ? TEXT.retryAt(clockText(r.until)) : TEXT.retryLater;", "    const tail = TEXT.retryAt(clockText(r.until || Date.now()));", '끝 시각을 모르면 지금 시각으로 짐작'],
    ['PW', "text: left == null ? TEXT.wrong : (TEXT.wrong + ' (남은 ' + left + '번)')", "text: TEXT.wrong + ' (남은 ' + (left || 5) + '번)'", '남은 횟수를 모르면 5번으로 짐작'],
    ['PW', "const PW_RE = /^[0-9]{4}$/;", "const PW_RE = /^[0-9]{3,4}$/;", '세 자리도 통과'],
    ['UI', "function paintOk(view){ $('roomPwOk').disabled = !view.canEnter || !roomPw.isPw(value()); }", "function paintOk(view){ $('roomPwOk').disabled = false; }", '네 자리가 안 차도 [들어가기]가 풀림'],
    ['UI', "  if(!pending || !curView().canEnter || !roomPw.isPw(v)) return;", "  if(!pending) return;", '막힘 · 덜 찬 칸도 보냄'],
    ['UI', "  clearPins();\n  if(r) r(v);", "  if(r) r(v);", '보낸 뒤 칸에 숫자가 남음'],
    ['UI', "  if(pending) finish(null);   // 앞 질문이", "  // 앞 질문이", '겹친 질문을 안 끝냄'],
    ['PINS', "        if(d && list[i + 1]) list[i + 1].focus();", "", '다음 칸으로 안 넘어감'],
    ['UI', "  if(who !== owner) return;", "", '주인을 안 보고 닫음(겹친 입장이 남의 창을 닫음)'],
    ['RUN', "#codeModal, #roomPwModal, ", "#codeModal, ", '실행 화면에서 창이 안 눌림(클릭이 뒤로 샘)'],
    ['RUN', "#codeModal, #roomPwModal, ", "#codeModal, #roomPwModal, #roomPwOverlay, ", '겉판까지 넣어 화면 전체가 막힘'],
    ['KEYS', "#roomPwOverlay.on, ", "", '창이 떠 있어도 함수키가 다른 창을 엶'],
    ['UI', "function userClose(){ if(!checking) closeNow(); }", "function userClose(){ closeNow(); }", '보낸 뒤에도 취소가 먹음'],
    ['UI', "  if(who && dropped.has(who)) return Promise.resolve(null);\n", "", '빼앗긴 입장이 창을 다시 띄움'],
    ['UI', "  dropped.add(owner);\n  closeNow();", "", '새 입장이 남의 창을 안 닫음'],
    ['UI', "  window.addEventListener('keydown', (e) => {", "  ((e) => {", 'Esc 를 창에서 안 받음(막힘에서 Esc 가 안 먹음)'],
    ['UI', "    e.preventDefault(); e.stopPropagation();\n    userClose();", "    userClose();", 'Esc 를 막지 않음(아래 창도 같이 닫힘)'],
    ['UI', "    if(e.key !== 'Escape' || !$('roomPwOverlay').classList.contains('on')) return;", "    if(e.key !== 'Escape') return;", '닫힌 창이 Esc 를 가로챔'],
  ];
  const caught = [];
  for(const [where, from, to, what] of BREAKS){
    if(SRC0[where].indexOf(from) < 0){ chk(false, '깨 볼 글을 못 찾음 — ' + what); continue; }
    const S = Object.assign({}, SRC0); S[where] = SRC0[where].split(from).join(to);
    quiet = true; qfail = 0;
    try{ await judge(S); }catch(_){ qfail++; }
    quiet = false;
    caught.push([what, qfail]);
  }
  const missed = caught.filter(([, k]) => k === 0).map(([w]) => w);
  chk(caught.length === BREAKS.length && !missed.length, 'mutation test ' + BREAKS.length + '가지를 다 잡는다' + (missed.length ? ' — 못 잡음: ' + missed.join(' · ') : ''));
  console.log(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
