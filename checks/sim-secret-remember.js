/*
 * 🔑 시크릿룸 코드 기억(B-1129-5) 검사 — room/secret-remember.js(API endpoint 호출 · 답 모양) · room/secret-remember-ui.js([⚙ 방 설정] 안 줄)를 그대로 불러 돌린다.
 * 1. 답 모양(learnOf · codeOf · membersOf — 틀린 모양 · 경계값)
 * 2. API endpoint(가짜 api) — 손님 열쇠 받기 · 열쇠로 코드 받기(404 SECRET_KEY_GONE 만 «지워짐» · 그 밖은 던짐) · 방장 목록 · 켬 / 끔 · 지우기
 * 3. 화면(가짜 DOM) — 내 시크릿룸일 때만 · 불러오는 중 · 못 읽음 + 다시 시도 · 켬 / 끔 저장 · 친구 표시 · 관리 창(열고 닫기 · Esc) · 친구 아닌 사람 체크 · 선택 / 모두 지우기(확인) · 실패 되돌림 · 이름은 글로만
 * 4. mutation test
 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const need = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ say('  ? 원본 못 찾음 — ' + f); process.exit(2); } };
const SRC = { mod: need('secret-remember.js'), ui: need('secret-remember-ui.js'), entry: need('room-entry.js'), state: need('room-state.js'), run: need('desktop-run.js'), keys: need('fn-keys.js') };
const classic = (src, name) => { const w = {}; new Function('window', src)(w); return w[name]; };
/* 방 코드 판정 — room-entry 의 진짜 isRoomCode · room-state 의 진짜 isSecretCode(한 곳) */
function grabFn(src, head){
  const i = src.indexOf(head); if(i < 0) return null;
  let k = src.indexOf('{', i + head.length - 1), d = 0;
  for(; k < src.length; k++){ if(src[k] === '{') d++; else if(src[k] === '}' && --d === 0) return src.slice(i, k + 1); }
  return null;
}
const grabLine = (src, head) => { const i = src.indexOf(head); return i < 0 ? null : src.slice(i, src.indexOf('\n', i)); };
const isRoomCode = new Function([grabLine(SRC.entry, 'const ROOM_CODE_RE ='), grabLine(SRC.entry, 'const ROOM_CODE_BODY_RE ='), grabFn(SRC.entry, 'function isRoomCode(code){')].join('\n') + '\nreturn isRoomCode;')();
const isSecretCode = classic(SRC.state, 'TwRoomState').isSecretCode;
const CODES = { isRoomCode, isSecretCode };
global.TwPersonName = classic(need('person-name.js'), 'TwPersonName');   // 이름 없음 표시 — 진짜 한 곳
const settle = async () => { for(let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };

/* 화면 처리기 · 비동기 그리기 안에서 던진 것 — 검사가 죽지 않고 빨강으로 세게 */
let stray = 0;
const warns = [];
console.warn = (...a) => warns.push(a.map(String).join(' '));   // 화면이 남기는 경고는 모아 둔다(결과 줄과 섞이지 않게)
process.on('unhandledRejection', () => { stray++; });
const apiErr = (status, code) => Object.assign(new Error('api'), { status, code });

/* 가짜 api — 부른 것을 적고, endpoint 마다 정한 답(함수면 불러서) */
function mkApi(answers){
  const calls = [];
  const go = (method) => (path, body, opts) => {
    if(method === 'GET'){ opts = body; body = undefined; }
    calls.push({ method, path, body, opts });
    const a = answers[method + ' ' + path];
    if(a === undefined) return Promise.reject(new Error('정하지 않은 endpoint ' + method + ' ' + path));
    try{ const v = (typeof a === 'function') ? a(body) : a; return (v instanceof Error) ? Promise.reject(v) : Promise.resolve(v); }
    catch(e){ return Promise.reject(e); }
  };
  return { api: { get: go('GET'), post: go('POST'), patch: go('PATCH') }, calls };
}

/* 가짜 DOM — 이 줄이 쓰는 만큼. innerHTML 을 쓰면 던진다 */
const HIDDEN0 = /(RemRow|RemManage|RemRetry|RemConfirm)$/;
function mkDom(){
  const els = {};
  const mk = (tag, id) => {
    const e = { tag, id, hidden: !!(id && HIDDEN0.test(id)), disabled: false, checked: false, type: '', className: '', children: [], _text: '', scrollTop: 0,
      classList: { _s: new Set(), add(c){ this._s.add(c); }, remove(c){ this._s.delete(c); }, contains(c){ return this._s.has(c); } },
      appendChild(c){ this.children.push(c); return c; },
      get textContent(){ return this._text + this.children.map((c) => c.textContent).join(''); },
      set textContent(v){ this._text = String(v); this.children = []; this.scrollTop = 0; },
      get innerHTML(){ throw new Error('innerHTML 금지'); }, set innerHTML(v){ throw new Error('innerHTML 금지'); } };
    return e;
  };
  const el = (id) => els[id] || (els[id] = mk('div', id));
  global.document = { getElementById: el, createElement: (t) => mk(t) };
  return el;
}
const items = (el) => el('secretRemRows').children.filter((c) => c.className === 'ri-rem-item');
const itemCb = (it) => it.children[0];

const MEM = (n) => ({ remember: true, members: Array.from({ length: n }, (_, i) => ({ id: 'u' + i, name: '이름' + i, at: Date.UTC(2026, 11, 1 + i, 3), friend: i === 1 })) });

let curUi = null;   // judgeUi 가 돌리는 원본(mutation test 때 바꾼 글)
function mkUi(o){
  const el = mkDom();
  const st = Object.assign({ mine: { code: 'SCRT-AB12' }, code: 'SCRT-AB12', data: MEM(3) }, o || {});
  const log = { errors: [], flashed: [], set: [], forget: [], members: 0, mine: 0 };
  const remember = {
    members: async () => { log.members++; if(st.membersErr) throw st.membersErr; if(st.hold) return new Promise((res) => st.hold.push(res)); return st.data; },
    setRemember: async (on) => { log.set.push(on); if(st.saveHold) await new Promise((res) => st.saveHold.push(res)); if(st.saveErr) throw st.saveErr; st.data = on ? { remember: true, members: st.data.members } : { remember: false, members: [] }; return st.data; },
    forget: async (who) => { log.forget.push(who); if(st.saveErr) throw st.saveErr; st.data = { remember: true, members: who === 'all' ? [] : st.data.members.filter((m) => !who.includes(m.id)) }; return st.data; },
  };
  const keys = [], drags = [];
  const win = { addEventListener: (t, f, cap) => { if(t === 'keydown' && cap === true) keys.push(f); } };
  new Function('window', curUi || SRC.ui)(win);
  const UI = win.TwSecretRememberUi;
  const panelFns = [];
  UI.createSecretRememberUi({
    remember, roomCode: () => st.code, isSecretCode, onPanel: (fn) => panelFns.push(fn),
    mySecretRoom: async () => { log.mine++; if(st.mineErr) throw st.mineErr; return st.mine; },
    flashSaved: (p) => log.flashed.push(p), notifyError: (c) => log.errors.push(c), attachDragScroll: (e) => drags.push(e.id),
  });
  /* [⚙ 방 설정] 칸이 열림 · 닫힘을 알리는 것처럼(room-info-ui.js onPanel) */
  const ui = { open: (p) => panelFns.forEach((f) => f(p, true)), close: (p) => panelFns.forEach((f) => f(p, false)) };
  /* [⚙ 관리] · 창이 떠 있나 · Esc(위로 안 넘겼나) */
  const manage = (p) => el((p || 'ri') + 'RemManage').onclick();
  const shown = () => el('secretRemOverlay').classList.contains('on');
  const esc = (key) => { const e = { key: key || 'Escape', stopped: false, preventDefault(){}, stopPropagation(){ this.stopped = true; } }; keys.forEach((f) => f(e)); return e.stopped; };
  return { ui, el, st, log, drags, manage, shown, esc };
}

async function judgeMod(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  try{
    const M = classic(src, 'TwSecretRemember');
    /* 1 */
    t(M.learnOf({ remembered: true, key: 'k_1-A' }).key === 'k_1-A' && M.learnOf({ remembered: false }).key === null && M.learnOf({ remembered: false, key: 'k' }).key === null,
      'learnOf — 기억함 + 열쇠 · 기억 안 함(열쇠가 와도 버림)');
    t(M.learnOf({ remembered: true }) === null && M.learnOf({ remembered: true, key: '<x>' }) === null && M.learnOf({ remembered: 'yes' }) === null && M.learnOf(null) === null && M.learnOf({ remembered: true, key: 'a'.repeat(65) }) === null,
      '  기억한다면서 열쇠가 없음 · 틀린 열쇠 · 글 깃발 · null · 65자 → null(던질 거리)');
    t(M.isKey('a'.repeat(64)) && !M.isKey('') && !M.isKey(null) && !M.isKey('a/b'), 'isKey — 64자까지 · 빈 글 · null · 빗금은 아님(주소에 넣는다)');
    const isSR = (c) => isRoomCode(c) && isSecretCode(c);
    t(M.codeOf({ code: 'SCRT-AB12' }, isSR) === 'SCRT-AB12' && M.codeOf({ code: 'WORK-AB12' }, isSR) === null && M.codeOf({ code: 'SCRT-ab12' }, isSR) === null && M.codeOf({}, isSR) === null && M.codeOf(null, isSR) === null, 'codeOf — 시크릿룸 코드만(방 코드 판정 한 곳)');
    const mo = M.membersOf({ remember: true, members: [{ id: 'a', name: '가', at: 1, friend: true }, { id: 'b', name: 7, at: '2026-12-02T00:00:00Z', friend: false }, { id: '', name: 'x', friend: false }, null, { id: 'a', name: '중복', at: 9, friend: false }, { id: 'c', name: '나'.repeat(50), friend: false }, { id: 'd', name: 'd', at: 5 }, { userId: 'e', name: 'e', friend: false }] });
    t(mo && mo.members.map((m) => m.id).join() === 'b,a,c' && mo.members[0].name === '' && mo.members[2].name.length === 40 && mo.members[2].at === null && mo.members[1].friend === true && mo.members[0].friend === false,
      'membersOf — 최근 순 · 빈 id · null · 중복 · friend 없는 줄 · id 없는 줄은 버림 · 이름이 글이 아니면 빈 글 · 40자 · 날짜 글도 읽음 · friend 그대로');
    t(M.membersOf({ members: [] }) === null && M.membersOf({ remember: true }) === null && M.membersOf(null) === null && M.membersOf({ remember: false, members: [] }).remember === false,
      '  깃발 없음 · 목록 없음 · null → null(«기억 안 함» 으로 치지 않는다)');
    /* 2 */
    let a = mkApi({ 'POST /v2/me/secret-keys': (b) => (b.code === 'SCRT-AB12' ? { remembered: true, key: 'K1' } : { remembered: false }) });
    let S = M.createSecretRemember({ api: a.api, ...CODES });
    t((await S.learn('SCRT-AB12')).key === 'K1' && a.calls[0].body.code === 'SCRT-AB12' && a.calls[0].opts.auth === true, '★ learn — 코드를 보내고 열쇠를 받는다(로그인 통로)');
    let threw = null; try{ await S.learn('WORK-AB12'); }catch(e){ threw = e; }
    t(threw && a.calls.length === 1, '  시크릿룸 코드가 아니면 보내지 않고 던진다');
    a = mkApi({ 'POST /v2/me/secret-keys': { remembered: true } }); S = M.createSecretRemember({ api: a.api, ...CODES });
    threw = null; try{ await S.learn('SCRT-AB12'); }catch(e){ threw = e; }
    t(!!threw, '  모양이 틀린 답은 던진다(🔑 를 짐작해 붙이지 않는다)');
    a = mkApi({ 'POST /v2/me/secret-keys/open': (b) => (b.key === 'K1' ? { code: 'SCRT-ZZ99' } : null) });
    S = M.createSecretRemember({ api: a.api, ...CODES });
    t(await S.open('K1') === 'SCRT-ZZ99' && a.calls[0].path === '/v2/me/secret-keys/open' && a.calls[0].body.key === 'K1' && a.calls[0].opts.auth === true, '★ open — 열쇠는 본문으로(경로에 넣지 않음) 보내고 코드를 받는다');
    t(await S.open('K+1') === null && a.calls.length === 1, '  모양이 틀린 열쇠는 묻지 않고 null');
    a = mkApi({ 'POST /v2/me/secret-keys/open': apiErr(404, 'SECRET_KEY_GONE') }); S = M.createSecretRemember({ api: a.api, ...CODES });
    t(await S.open('K1') === null, '★ 404 SECRET_KEY_GONE → «지워짐»(null)');
    for(const [e, what] of [[apiErr(404, 'NOT_FOUND'), '다른 404(없는 route)'], [apiErr(500, ''), '서버 오류'], [apiErr(401, 'AUTH_REQUIRED'), '로그인']]){
      a = mkApi({ 'POST /v2/me/secret-keys/open': e }); S = M.createSecretRemember({ api: a.api, ...CODES });
      threw = null; try{ await S.open('K1'); }catch(x){ threw = x; }
      t(threw === e, '  ' + what + ' 는 «지워짐» 이 아니라 던진다');
    }
    a = mkApi({ 'POST /v2/me/secret-keys/open': { code: 'nope' } }); S = M.createSecretRemember({ api: a.api, ...CODES });
    threw = null; try{ await S.open('K1'); }catch(x){ threw = x; }
    t(!!threw, '  코드 모양이 틀린 답은 던진다');
    a = mkApi({ 'GET /v2/me/secret-room/remembered': MEM(2), 'PATCH /v2/me/secret-room': (b) => ({ remember: b.remember, members: [] }),
      'POST /v2/me/secret-room/remembered/forget': (b) => ({ remember: true, members: b.all ? [] : [{ id: 'z', name: 'z', friend: false }] }) });
    S = M.createSecretRemember({ api: a.api, ...CODES });
    t((await S.members()).members.length === 2, '방장 목록 읽기');
    const off = await S.setRemember(false);
    t(a.calls[1].method === 'PATCH' && a.calls[1].body.remember === false && off.remember === false, '★ 켬 / 끔 — PATCH { remember }');
    await S.setRemember('yes');
    t(a.calls[2].body.remember === false, '  참 값만 켬');
    await S.forget(['u1', '', 3, 'u2']);
    t(JSON.stringify(a.calls[3].body) === '{"ids":["u1","u2"]}', '★ 선택 지우기 — 글 id 만 보낸다');
    await S.forget('all');
    t(JSON.stringify(a.calls[4].body) === '{"all":true}', '★ 모두 지우기 — { all: true }');
    threw = null; try{ await S.forget([]); }catch(x){ threw = x; }
    t(!!threw && a.calls.length === 5, '  지울 사람이 없으면 보내지 않는다');
    a = mkApi({ 'GET /v2/me/secret-room/remembered': { members: [] } }); S = M.createSecretRemember({ api: a.api, ...CODES });
    threw = null; try{ await S.members(); }catch(x){ threw = x; }
    t(!!threw, '  목록 답 모양이 틀리면 던진다(빈 목록으로 치지 않는다)');
  }catch(err){ t(false, '돌리다 오류 — ' + (err && err.message || err)); }
  return r;
}

async function judgeUi(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  curUi = src;
  const stray0 = stray;
  try{
    const U = classic(src, 'TwSecretRememberUi');
    t(U.mmdd(Date.UTC(2026, 0, 5, 3)) === '01-05' && U.mmdd(null) === '' && U.mmdd(NaN) === '', 'mmdd — 두 자리씩 · 모르면 빈 글');
    t(U.strangersOf([{ id: 'a', friend: true }, { id: 'b', friend: false }]).join() === 'b' && U.strangersOf([{ id: 'a', friend: true }]).length === 0, 'strangersOf — 서버 friend 가 거짓인 사람만');

    let u = mkUi({ code: 'WORK-AB12', mineErr: new Error('down') });
    u.ui.open('ri');
    t(u.el('riRemRow').hidden, '★ 시크릿룸이 아닌 방 — 열자마자도 줄이 안 보인다(«불러오는 중» 깜빡임 없음)');
    await settle();
    t(u.el('riRemRow').hidden && u.log.mine === 0 && u.log.members === 0, '  내 시크릿룸을 묻지도 않는다 · 읽기 실패도 안 보인다');

    u = mkUi({ mine: null });
    u.ui.open('ri'); await settle();
    t(u.el('riRemRow').hidden && u.log.members === 0, '★ 내 시크릿룸이 아니면(없음) 줄째 없고 목록을 묻지 않는다');
    u = mkUi({ mine: { code: 'SCRT-ZZ99' } }); u.ui.open('ri'); await settle();
    t(u.el('riRemRow').hidden && u.log.members === 0, '  다른 시크릿룸(내 것이 아님)도 줄째 없다');

    u = mkUi();
    u.ui.open('ri');
    t(!u.el('riRemRow').hidden && u.el('riRemState').textContent === '불러오는 중…' && u.el('riRemOn').disabled, '★ 읽는 동안 «불러오는 중…» · 켬 / 끔은 못 누른다');
    await settle();
    t(u.el('riRemOn').checked && !u.el('riRemOn').disabled && u.el('riRemState').hidden && !u.el('riRemManage').hidden && !u.shown(), '★ 읽음 — 켬 · 옆에 [⚙ 관리] · 창은 저절로 안 뜬다');
    u.manage();
    t(u.shown() && u.el('secretRemCount').textContent === '기억한 사람 (3)' && u.el('secretRemConfirm').hidden && u.drags.join() === 'secretRemRows', '★ [⚙ 관리] → 관리 창 · «기억한 사람 (3)» · 목록은 끌어서도 움직인다');
    const it = items(u.el);
    t(it.length === 3 && it[1].textContent === '이름1친구12-02' && it[0].textContent === '이름012-01', '  줄 = 이름 · 친구 표시(친구만) · MM-DD');
    t(u.el('fsRiRemRow').hidden, '  다른 칸(F1)은 열지 않았으면 안 보인다');

    /* 친구 아닌 사람 모두 체크 → 선택 지우기 */
    u.el('secretRemPickStrangers').onclick();
    t(items(u.el).map((x) => itemCb(x).checked).join() === 'true,false,true' && u.el('secretRemPicked').textContent === '2명 골랐어요' && !u.el('secretRemForgetSel').disabled, '★ [친구 아닌 사람 모두 체크] — 친구 빼고 체크 · «2명 골랐어요»');
    u.el('secretRemForgetSel').onclick(); await settle();
    t(JSON.stringify(u.log.forget[0]) === '["u0","u2"]' && items(u.el).length === 1 && u.log.flashed.join() === 'ri' && u.el('secretRemPicked').textContent === '0명 골랐어요' && u.el('secretRemForgetSel').disabled,
      '★ [선택 지우기] — 고른 사람만 보내고 서버 답으로 다시 그림 · ✓ 저장됐어요 · 고름은 비움');
    u.el('secretRemForgetAll').onclick(); await settle();
    t(!u.el('secretRemConfirm').hidden && u.log.forget.length === 1 && u.el('secretRemConfirmText').textContent === '기억한 1명을 모두 지울까요? 다음에 코드를 다시 넣어야 해요.', '★ [모두 지우기] → 몇 명인지 묻고 아직 안 지운다');
    u.el('secretRemConfirmNo').onclick(); await settle();
    t(u.el('secretRemConfirm').hidden && u.log.forget.length === 1 && u.shown(), '  [취소] → 그대로');
    u.el('secretRemForgetAll').onclick(); u.el('secretRemConfirmYes').onclick(); await settle();
    t(u.el('secretRemConfirm').hidden && u.log.forget[1] === 'all' && items(u.el).length === 0 && /아직 기억한 사람이 없어요/.test(u.el('secretRemRows').textContent) && u.el('secretRemForgetAll').disabled, '★ 확인하면 모두 지운다 — 빈 목록 안내 · 단추 흐림');

    /* 끄기 · 켜기 */
    u = mkUi(); u.ui.open('ri'); await settle(); u.manage();
    u.el('riRemOn').checked = false; u.el('riRemOn').onchange(); await settle();
    t(u.log.set.join() === 'false' && u.el('riRemManage').hidden && !u.shown() && !u.el('riRemOn').checked, '★ 끄기 — PATCH 끔 · [⚙ 관리] 와 떠 있던 창이 사라진다(서버가 모두 지움)');
    u.el('riRemOn').checked = true; u.el('riRemOn').onchange(); await settle();
    u.manage();
    t(u.log.set.join() === 'false,true' && !u.el('riRemManage').hidden && u.el('secretRemCount').textContent === '기억한 사람 (0)', '  다시 켜면 빈 목록부터');

    /* 저장 실패 */
    u = mkUi(); u.ui.open('ri'); await settle();
    u.manage();
    u.st.saveErr = new Error('down');
    u.el('riRemOn').checked = false; u.el('riRemOn').onchange(); await settle();
    t(u.log.errors.join() === 'E-ROOM-16' && u.el('riRemOn').checked && items(u.el).length === 3 && !u.log.flashed.length, '★ 저장 실패 — E-ROOM-16 · 칸은 서버 값(켬)으로 되돌린다');

    /* 못 읽음 · 다시 시도 */
    u = mkUi({ membersErr: new Error('down') }); u.ui.open('ri'); await settle();
    t(warns.some((w) => /코드 기억 목록을 읽지 못했어요/.test(w)), '  못 읽음은 경고로도 남긴다');
    t(u.el('riRemState').textContent === '불러오지 못했어요' && !u.el('riRemRetry').hidden && u.el('riRemOn').disabled && !u.el('riRemOn').checked && u.el('riRemManage').hidden,
      '★ 목록을 못 읽음 — «불러오지 못했어요» · [다시 시도] · 켬 / 끔을 짐작해 그리지 않고 못 누른다');
    u.st.membersErr = null; u.el('riRemRetry').onclick(); await settle(); u.manage();
    t(u.el('riRemOn').checked && u.el('riRemRetry').hidden && items(u.el).length === 3, '  [다시 시도] 로 읽힌다');
    u = mkUi({ mineErr: new Error('down') }); u.ui.open('ri'); await settle();
    t(!u.el('riRemRow').hidden && u.el('riRemState').textContent === '불러오지 못했어요' && u.log.members === 0, '  내 시크릿룸인지 못 읽어도 «불러오지 못했어요»(없는 것으로 치지 않는다)');

    /* 친구 표시 · 친구 아닌 사람 고르기 — 서버 friend 값 */
    u = mkUi(); u.ui.open('ri'); await settle(); u.manage();
    const tagged = items(u.el).map((it) => it.children.some((c) => c.className === 'ri-rem-friend'));
    t(tagged.filter(Boolean).length === 1 && tagged[items(u.el).findIndex((it) => it.children[1]._text === '이름1')], '★ friend 가 참인 줄에만 «친구» 표시');
    u.el('secretRemPickStrangers').onclick();
    t(u.el('secretRemPicked').textContent === '2명 골랐어요', '★ [친구 아닌 사람 모두 체크] — friend 가 거짓인 둘');
    u = mkUi({ data: { remember: true, members: [{ id: 'f', name: 'f', at: 1, friend: true }] } }); u.ui.open('ri'); await settle(); u.manage();
    t(u.el('secretRemPickStrangers').disabled, '  모두 친구면 단추 흐림');

    /* 닫기 — 늦게 온 답은 버린다 */
    u = mkUi(); u.ui.open('ri'); u.ui.close('ri'); await settle();
    t(u.el('riRemRow').hidden, '★ 읽는 중에 닫으면 늦게 온 답을 그리지 않는다');

    /* 닫았다 다시 열기 — 앞 읽기가 늦게 와도 새 답을 덮지 않는다 */
    u = mkUi({ hold: [] });
    u.ui.open('ri'); await settle(); u.ui.close('ri'); u.ui.open('ri'); await settle();
    u.st.hold[1](MEM(3)); await settle(); u.st.hold[0](MEM(1)); await settle(); u.manage();
    t(u.st.hold.length === 2 && items(u.el).length === 3, '★ 닫았다 다시 열었을 때 앞 읽기의 늦은 답이 새 답을 덮지 않는다');

    /* 두 칸 */
    u = mkUi(); u.ui.open('ri'); u.ui.open('fsRi'); await settle();
    u.el('fsRiRemOn').checked = false; u.el('fsRiRemOn').onchange(); await settle();
    t(u.el('riRemManage').hidden && u.el('fsRiRemManage').hidden && u.log.flashed.join() === 'fsRi', '  두 칸이 열려 있으면 한쪽에서 바꾼 값이 다른 쪽에도 · 저장 표시는 바꾼 칸에');

    /* 이름은 글로만 */
    u = mkUi({ data: { remember: true, members: [{ id: 'x', name: '<img src=x onerror=alert(1)>', at: null, friend: false }] } }); u.ui.open('ri'); await settle(); u.manage();
    t(items(u.el)[0].children[1]._text === '<img src=x onerror=alert(1)>', '★ 남이 정한 이름은 글로만(innerHTML 을 쓰면 가짜 DOM 이 던진다)');

    /* 이름 없는 사람 */
    u = mkUi({ data: { remember: true, members: [{ id: 'n', name: '', at: null, friend: false }, { id: 'b', name: '  ', at: null, friend: false }] } }); u.ui.open('ri'); await settle(); u.manage();
    t(items(u.el).every((x) => x.children[1]._text === '이름 없음'), '★ 이름이 없으면(빈 글 · 공백뿐) «이름 없음» — 누구를 지우는지 빈칸으로 두지 않는다');

    /* 저장 중에 닫았다 열기 */
    u = mkUi({ saveHold: [] }); u.ui.open('ri'); await settle();
    u.el('riRemOn').checked = false; u.el('riRemOn').onchange(); await settle();
    u.ui.close('ri'); u.ui.open('ri'); await settle();
    t(u.log.members === 1 && u.el('riRemState').textContent === '불러오는 중…', '★ 저장이 가는 중에 닫았다 열면 — 저장이 끝날 때까지 읽지 않는다');
    u.st.saveHold.shift()(); await settle();
    t(u.log.members === 2 && !u.el('riRemOn').checked && u.el('riRemManage').hidden, '  끝나면 새로 읽어 저장된 값(끔)을 보인다');

    /* 줄 서 있는 저장 — 칸을 닫아도 보낸다 */
    u = mkUi({ saveHold: [] }); u.ui.open('ri'); await settle(); u.manage();
    u.el('riRemOn').checked = true; u.el('riRemOn').onchange(); u.el('secretRemForgetAll').onclick(); u.el('secretRemConfirmYes').onclick(); await settle();
    u.ui.close('ri'); u.st.saveHold.shift()(); await settle();
    t(u.log.forget.join() === 'all', '★ 앞 저장을 기다리던 [모두 지우기] 는 칸을 닫아도 보낸다');

    /* 닫은 뒤 늦게 온 저장 답 */
    u = mkUi({ saveHold: [] }); u.ui.open('ri'); await settle();
    u.el('riRemOn').checked = false; u.el('riRemOn').onchange(); await settle();
    u.ui.close('ri'); u.st.saveHold.shift()(); await settle();
    t(u.el('riRemRow').hidden && !u.log.flashed.length, '  닫은 뒤 온 저장 답은 그리지 않는다(«✓ 저장됐어요» 도 없음)');

    /* 체크 하나 */
    u = mkUi(); u.ui.open('ri'); await settle(); u.manage();
    const cb = itemCb(items(u.el)[1]); cb.checked = true; cb.onchange();
    t(u.el('secretRemPicked').textContent === '1명 골랐어요' && !u.el('secretRemForgetSel').disabled, '  하나 체크 → «1명 골랐어요»');

    /* 관리 창 닫기 — ✕ · Esc · 연 칸이 닫힘 */
    u.el('secretRemClose').onclick(); u.manage();
    t(u.shown() && u.el('secretRemPicked').textContent === '0명 골랐어요' && items(u.el).every((x) => !itemCb(x).checked), '★ ✕ 로 닫았다 다시 열면 고른 것이 비어 있다');
    u.el('secretRemForgetAll').onclick();
    t(u.esc() && u.el('secretRemConfirm').hidden && u.shown(), '★ Esc — 확인 줄이 떠 있으면 그것만 거둔다');
    t(u.esc() && !u.shown(), '  한 번 더 누르면 관리 창만 닫는다(아래 방 창으로 안 넘긴다)');
    t(!u.esc() && (u.manage(), !u.esc('a')) && u.shown(), '  창이 닫혀 있거나 다른 글쇠면 가로채지 않는다');
    u.ui.open('fsRi'); await settle(); u.manage('ri'); u.ui.close('fsRi');
    t(u.shown(), '  다른 칸이 닫혀도 연 칸이 열려 있으면 창은 그대로');
    u.ui.close('ri');
    t(!u.shown(), '★ 방 설정 칸이 닫히면(나감 · 방장이 바뀜) 관리 창도 닫힌다');
    u = mkUi(); u.ui.open('fsRi'); await settle(); u.manage('fsRi'); u.el('secretRemPickStrangers').onclick(); u.el('secretRemForgetSel').onclick(); await settle();
    t(u.log.flashed.join() === 'fsRi', '  저장 표시는 창을 연 칸에');
    u = mkUi({ data: MEM(30) }); u.ui.open('ri'); await settle(); u.manage(); u.el('secretRemRows').scrollTop = 120; u.el('secretRemPickStrangers').onclick();
    t(u.el('secretRemRows').scrollTop === 120, '★ 다시 그려도 보던 자리 그대로(맨 위로 튀지 않는다)');
    u.manage();
    t(u.el('secretRemRows').scrollTop === 0, '  새로 열면 맨 위부터');
  }catch(err){ t(false, '돌리다 오류 — ' + (err && err.message || err)); }
  await settle();
  if(stray !== stray0) t(false, '화면 처리기 안에서 던짐 ' + (stray - stray0) + '번');
  delete global.document;
  return r;
}

(async () => {
  say('── 1 ~ 2. 답 모양 · API endpoint');
  (await judgeMod(SRC.mod)).forEach(([ok, m]) => chk(ok, m));
  say('── 3. 화면');
  (await judgeUi(SRC.ui)).forEach(([ok, m]) => chk(ok, m));

  {
    const hit = (/const UI_HIT_SEL = '([^']*)'/.exec(SRC.run) || [])[1] || '', keys = (/const OPEN_MODAL_SEL = '([^']*)'/.exec(SRC.keys) || [])[1] || '';
    chk(hit.split(', ').includes('#secretRemModal') && !hit.includes('#secretRemOverlay'), '★ 관리 창 상자가 클릭 받는 목록(UI_HIT_SEL)에 있다 — 화면을 덮는 겉판은 넣지 않는다');
    chk(keys.split(', ').includes('#secretRemOverlay.on'), '  창이 떠 있으면 함수키가 다른 창을 열지 않는다(OPEN_MODAL_SEL)');
  }

  say('── 4. mutation test');
  const BREAKS = [
    ['mod', "catch(e){ if(e && e.status === 404 && e.code === GONE_CODE) return null; throw e; }", "catch(e){ return null; }", '어떤 실패든 «지워짐» 으로 침'],
    ['mod', "if(!d.remembered) return { remembered: false, key: null };", "if(!d.remembered) return { remembered: false, key: d.key || null };", '기억 안 함인데 열쇠를 씀'],
    ['mod', "if(!d || typeof d !== 'object' || typeof d.remember !== 'boolean' || !Array.isArray(d.members)) return null;", "if(!d) return null;", '목록 답 모양을 안 봄'],
    ['mod', "    if(members.some((x) => x.id === m.id)) continue;\n", '', '같은 사람이 두 줄'],
    ['mod', " || typeof m.friend !== 'boolean') continue;", ") continue;", 'friend 없는 줄을 받음'],
    ['mod', "api.post(OPEN_PATH, { key }, opts)", "api.get(KEYS_PATH + '/' + key, opts)", '열쇠를 경로에 넣음'],
    ['mod', "{ remember: on === true }", "{ remember: !!on }", '참 값이 아닌 것도 켬'],
    ['ui', "if(!mine || mine.code !== roomCode()){", "if(!mine){", '남의 시크릿룸에서도 줄이 보임'],
    ['ui', "  if(!isSecretCode(roomCode())){ st = { status: 'idle', data: null }; paintAll(); return; }", "", '시크릿룸이 아닌 방에서도 줄이 깜빡이고 실패가 남음'],
    ['mod', "    if(!isSecretRoomCode(code)) throw", "    if(false) throw", '시크릿룸이 아닌 코드도 보냄'],
    ['ui', "  v.el('RemOn').disabled = !ready;", "  v.el('RemOn').disabled = false;", '모를 때 켬 / 끔을 누를 수 있음'],
    ['ui', "catch(e){ notifyError('E-ROOM-16', e); paintAll(); return; }", "catch(e){ return; }", '저장 실패를 안 알리고 안 되돌림'],
    ['ui', "  if(g !== gen) return;\n  st = next;", "  st = next;", '닫은 뒤 늦게 온 답을 그림'],
    ['ui', "  return members.filter((m) => !m.friend).map((m) => m.id);", "  return members.map((m) => m.id);", '친구까지 «친구 아님» 으로 고름'],
    ['ui', "    if(m.friend){", "    if(true){", '모두에게 친구 표시'],
    ['ui', "name.textContent = TwPersonName.shown(m.name);", "name.innerHTML = TwPersonName.shown(m.name);", '이름을 HTML 로 넣음'],
    ['ui', "name.textContent = TwPersonName.shown(m.name);", "name.textContent = m.name;", '이름 없는 사람이 빈칸'],
    ['ui', "    await saving;", "", '저장이 끝나기 전에 읽음'],
    ['ui', "    if(g !== gen) return;\n    st = { status: 'ready', data: d };", "    st = { status: 'ready', data: d };", '닫은 뒤 온 저장 답을 그림'],
    ['ui', "  const go = async () => {\n", "  const go = async () => {\n    if(st.status !== 'ready') return;\n", '줄 서 있던 저장을 조용히 버림'],
    ['ui', "  for(const id of Array.from(picked)) if(!d.members.some((m) => m.id === id)) picked.delete(id);\n", "", '지운 뒤에도 고름이 남음'],
    ['ui', "$('secretRemForgetAll').onclick = () => { $('secretRemConfirm').hidden = false; };", "$('secretRemForgetAll').onclick = () => { save(owner, () => remember.forget('all')); };", '★ 확인 없이 모두 지움'],
    ['ui', "  if(!d || !d.remember){ closeManage(); return; }", "  if(!d || !d.remember) return;", '★ 끈 뒤에도 관리 창이 남음'],
    ['ui', "  if(owner === v) closeManage();\n", "", '★ 방을 나가도 관리 창이 남음'],
    ['ui', "  if(owner === v) closeManage();\n", "  closeManage();\n", '다른 칸이 닫혀도 창이 닫힘'],
    ['ui', "  e.preventDefault(); e.stopPropagation();\n", "", '★ Esc 가 아래 방 창까지 닫음'],
    ['ui', "if(e.key !== 'Escape' || !owner) return;", "if(e.key !== 'Escape') return;", '닫힌 창이 Esc 를 가로챔'],
    ['ui', "  rows.scrollTop = top;\n", "", '체크할 때마다 목록이 맨 위로 튐'],
    ['ui', "  v.el('RemRetry').hidden = st.status !== 'failed';", "  v.el('RemRetry').hidden = true;", '[다시 시도] 가 없음'],
    ['ui', "  v.el('RemManage').hidden = !(d && d.remember);", "  v.el('RemManage').hidden = !d;", '끈 뒤에도 [⚙ 관리] 가 보임'],
  ];
  const missed = [];
  let counted = 0;
  for(const [k, from, to, what] of BREAKS){
    if(SRC[k].indexOf(from) < 0){ missed.push('글 못 찾음: ' + what); continue; }
    counted++;
    const s2 = SRC[k].split(from).join(to);
    const res = k === 'mod' ? await judgeMod(s2) : await judgeUi(s2);
    if(!res.some(([ok]) => !ok)) missed.push(what);
  }
  chk(!missed.length, 'mutation test ' + counted + '가지를 다 잡는다' + (missed.length ? ' — 못 잡음: ' + missed.join(' · ') : ''));

  say('');
  say('통과 ' + pass + ' · 실패 ' + fail);
  process.exit(fail ? 1 : 0);
})();
