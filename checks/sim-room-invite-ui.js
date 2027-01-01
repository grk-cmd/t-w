/* ═══ 🙋 sim-room-invite-ui.js — 투게더룸 친구 초대 · 방 초대 받기 모듈 (2026-10-13 신설 · 앱 FSD 10번) ═══════════════
   app.js 의 «🙋 투게더룸 친구 초대» 구역(친구 고르기 창 · 초대 보내기 · 방 초대 받기 팝업)을 parts/room/room-invite-ui.js 로 옮겼다.
   동작은 그대로여야 한다 — 여기서는 «옮긴 것» 을 가짜 DOM 위에서 통째로 굴린다.
   ・1절: 만들 때 — 싣기만 하면 window.TwRoomInviteUi 뿐 · 만들면 버튼 둘 · ✕ · 바깥 누름 · 끌기 · resize 연결 · 초대 수신 구독 ·
           방 초대 포트(room-invite-rt.js)를 바로 듣는다 · 창 DOM 이 없어도 수신은 건다
   ・2절: 친구 고르기 창 — 방 없으면 안 열림(안내) · 친구 없음 안내 · 지금 온라인인 친구만 이름순 · 접속 상태 모름 / 못 받음 / 없음 가르기 · 사진(data:image · http 만) · 🏠 · 10줄 넘으면 스크롤 · 닫기
   ・3절: 초대 보내기 — 보낸 값 · 완료 · 실패 · 연결 없음 · 🏠 다른 방 친구는 첫 클릭은 알리기만
   ・4절: 창 끌기 — 손떨림(3px 미만)은 무시 · 화면 안으로 가둠 · ✕ 위는 끌기 아님 · 더블클릭 가운데로 · 다시 열면 가둠
   ・5절: 받기 — 오래됨은 앱이 PC 시계로 가르지 않음(서버가 10분 보관) · 가장 최근 하나 · 수락이면 나간 뒤 그 방으로 · 거절 · 자동 거절 없음(10분 뒤 창만 닫힘 — 초대 지움 · 이동 안 함) · 떠 있는 동안 새 초대 안 띄움 ·
           가장 최근 초대를 🔔 일정 알림 줄로(팝업이 떠 있을 때도) ·
           작업표시줄 깜빡임은 팝업과 수명을 같이 · done 은 한 번만
   ・6절: app.js 배선 · 계정이 바뀌면 받기를 놓고 비우는 시작 줄
   ・8절: 🙅 이 사람 초대 안 받기 — 기능이 꺼지면 글자 없음 · 누르면 그 사람을 막고 거절처럼 닫힘(초대 지움) · 실패면 E-ROOM-18(상한은 서버 문구만) · 팝업 그대로 · 막는 동안 수락 / 거절 잠김 · 닫힌 창엔 늦은 안내 없음
   ・10절: 창 닫기 — Esc · 런처 방 창 제목줄의 끌기 영역이 ✕ 클릭을 가져가지 않음(html 차례 · no-drag)
   ・7절: 🙋 방장만 초대 — 막히면 두 버튼 흐림 · 아래 한 줄 · «모름» 은 안 잠금 · 방이 바뀌면 다시 그림 · 그새 막히면 열린 창을 닫음 · 서버 거절 안내
   [실행] room-invite-ui.js · app.js · desk-companion-prototype.html 이 있는 폴더에서. */
'use strict';
globalThis.TwPersonName = require([__dirname, process.cwd()].flatMap(d => ['person-name.js', 'parts/shared/person-name.js', 'app/parts/shared/person-name.js'].map(p => require('path').join(d, p))).find(p => require('fs').existsSync(p)));   // 🏷️ 모듈이 부르는 이름 그리기(이름 없음 → «이름 없음») — 진짜 파일
globalThis.TwSafeHtml = require([__dirname, process.cwd()].flatMap(d => ['safe-html.js', 'parts/shared/safe-html.js', 'app/parts/shared/safe-html.js'].map(p => require('path').join(d, p))).find(p => require('fs').existsSync(p)));   // 🛡️ 모듈이 부르는 공용 씻기 — 진짜 파일
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0, done = false;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const need = ['lv-tier.js', 'room-invite-ui.js', 'app.js', 'desk-companion-prototype.html', 'net-ready.js', 'invite-perm.js', 'lobby-friends-ui.js', 'friend-groups.js'];   // net-ready.js — 🛰 네트워크 준비 기다리기(모듈이 TwNetReady.whenNetReady 를 부른다)
const SRC = {};
for(const f of need){ SRC[f] = read(f); if(SRC[f] == null){ say('  ? 원본 못 찾음 — ' + f); process.exit(2); } }
const APP = _joinRenderer(SRC['app.js']), HTML = SRC['desk-companion-prototype.html'], MOD = SRC['room-invite-ui.js'];

/* DOM 칸 — style · 이벤트 · 자식은 진짜. 팝업 상자의 [data-a] 는 innerHTML 을 넣은 뒤 querySelector 로 찾는다. */
function mkEl(tag, id, env){
  const L = {}, q = {};
  const el = {
    tagName: String(tag || 'div').toUpperCase(), id: id || '', style: { setProperty(k, v){ this[k] = v; }, removeProperty(k){ delete this[k]; } }, title: '', disabled: false, onclick: null, className: '',
    children: [], parentElement: null, _text: '', _html: '', draggable: true, src: '',
    get textContent(){ return this._text + this.children.map(c => c.textContent).join(''); },
    set textContent(v){ this._text = String(v); this.children = []; },
    get innerHTML(){ return this._html; },
    set innerHTML(v){ this._html = String(v); this.children = []; this._text = ''; for(const k in q) delete q[k]; },
    appendChild(c){ c.parentElement = el; el.children.push(c); return c; },
    remove(){ if(el.parentElement){ const p = el.parentElement; p.children = p.children.filter(c => c !== el); el.parentElement = null; } },
    addEventListener(t, fn, o){ (L[t] = L[t] || []).push({ fn, once: !!(o && o.once) }); }, _L: L,
    fire(t, ev){ (L[t] || []).slice().forEach(h => { if(h.once) L[t] = L[t].filter(x => x !== h); h.fn(Object.assign({ preventDefault(){}, target: el, button: 0 }, ev || {})); }); },
    querySelector(sel){ const m = /^\[data-a="(\w+)"\]$/.exec(sel); if(!m || el._html.indexOf('data-a="' + m[1] + '"') < 0) return null; return q[m[1]] || (q[m[1]] = mkEl('div', '', env)); },
    closest: (sel) => (sel === '.mh-x' && el.className === 'mh-x' ? el : null),
    get offsetWidth(){ return env && el.id === 'roomInvitePickWin' ? env.winW : 0; },
    get offsetHeight(){ return env && el.id === 'roomInvitePickWin' && env.els.roomInvitePickOverlay.style.display !== 'none' ? env.winH : 0; },
    getBoundingClientRect: () => ({ left: env ? env.winX : 0, top: env ? env.winY : 0, width: 320, height: 200 }),
  };
  return el;
}

function mkEnv(opt, mod){
  opt = opt || {};
  const env = {
    errs: [], esc: [], resets: 0, toasts: [], sent: [], cleared: [], left: [], started: [], flashes: [], subs: [], now: 1e12, timers: [], docL: {}, winL: {}, notes: [], outs: [],
    friends: opt.friends === undefined ? {} : opt.friends, notice: opt.notice === undefined ? null : opt.notice, pres: opt.pres || 'live', room: opt.room === undefined ? 'ROOM1' : opt.room, active: opt.active !== false,
    sendFail: false, sendCode: 'x', sendHold: false, can: 'yes', feature: true, recv: false, blocked: [], blockThrows: false, roomFns: [], release: null, opens: [], closes: [], onUpdate: null, winW: 320, winH: 200, winX: 100, winY: 100,
  };
  const els = {};
  const ids = ['roomInvitePickOverlay', 'roomInvitePickList', 'roomInvitePickClose', 'roomInvitePickHead', 'roomInvitePickWin', 'inviteFriendBtn', 'fsInviteFriendBtn', 'inviteHostOnly', 'fsInviteHostOnly'];
  if(!opt.noDom) ids.forEach(id => { els[id] = mkEl('div', id, env); });
  if(els.roomInvitePickClose) els.roomInvitePickClose.className = 'mh-x';
  const body = mkEl('body', 'body', env);
  /* 가짜 방 초대 포트(room-invite-rt.js 모양 — send · onInvites · clear) */
  const port = {
    send: async (to) => { if(env.sendFail) return { ok: false, code: env.sendCode }; if(env.sendHold) await new Promise(r => { env.release = r; }); env.sent.push([to]); return { ok: true }; },
    onInvites: (cb) => { const sub = { id: 'ME', cb, off: false }; env.subs.push(sub); return () => { sub.off = true; }; },
    reset: () => { env.resets++; },
    clear: (from) => { env.cleared.push(['ME', from]); },
  };
  const ctx = {
    Math, JSON, String, Number, Array, Object, Boolean, parseInt, Error, Promise,
    Date: { now: () => env.now },
    console: { warn(){}, log(){} },
    innerWidth: 800, innerHeight: 600,
    document: {
      body,
      getElementById: (id) => els[id] || null,
      createElement: (t) => mkEl(t, '', env),
      createTextNode: (s) => { const n = mkEl('#text', '', env); n.textContent = s; return n; },
      addEventListener: (t, fn) => { (env.docL[t] = env.docL[t] || []).push(fn); },
      removeEventListener: (t, fn) => { env.docL[t] = (env.docL[t] || []).filter(f => f !== fn); },
    },
    setInterval: (fn) => { env.timers.push(fn); return env.timers.length; },
    clearInterval: (h) => { env.timers[h - 1] = null; },
    setTimeout: (fn, ms) => { env.outs.push({ fn, ms }); return env.outs.length; },
    clearTimeout: (h) => { if(env.outs[h - 1]) env.outs[h - 1] = null; },
    addEventListener: (t, fn, o) => { (env.winL[t] = env.winL[t] || []).push({ fn, once: !!(o && o.once) }); },
    companion: { flashFrame: (on) => env.flashes.push(on) },
    TwErrorCodes: { notify: (c, e) => env.errs.push(c) },
  };
  ctx.window = ctx;
  ctx.TwSafeHtml = globalThis.TwSafeHtml; ctx.TwPersonName = globalThis.TwPersonName; vm.createContext(ctx);
  vm.runInContext(SRC['net-ready.js'], ctx, { filename: 'net-ready.js' });
  vm.runInContext(SRC['invite-perm.js'], ctx, { filename: 'invite-perm.js' });
  vm.runInContext(SRC['lobby-friends-ui.js'], ctx, { filename: 'lobby-friends-ui.js' });   // 접속 상태 판단(viewOf) — 진짜 파일
  vm.runInContext(SRC['friend-groups.js'], ctx, { filename: 'friend-groups.js' });   // 즐겨찾기 판정 — 진짜 파일
  vm.runInContext(SRC['lv-tier.js'], ctx, { filename: 'lv-tier.js' });   // 레벨 배지 — 진짜 파일
  vm.runInContext(mod || MOD, ctx, { filename: 'room-invite-ui.js' });
  env.ctx = ctx; env.els = els;
  env.mk = () => { env.api = ctx.TwRoomInviteUi.createRoomInviteUi({
    toast: (m) => env.toasts.push(m), escRegisterWindow: (w) => env.esc.push(w),
    escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    invites: port,
    startRoom: async (c) => { env.started.push(c); if(env.startHold) await new Promise((r) => { env.startDone = r; }); if(env.startThrows) throw new Error('start'); return env.startRet; },
    doLeaveRoom: async (o) => { env.left.push(o); if(env.leaveThrows) throw new Error('leave'); env.active = false; },
    friendInRoom: (f) => !!f.room,
    friendLvBadgeEl: ctx.TwLvTier.createLvTier({ starFromRemote: (f) => (f.cyc >= 1 ? { cyc: f.cyc, lv: f.clv, color: '#abc' } : null), lvStarStr: (n) => '★' + n }).friendLvBadgeEl,
    myHomeFriends: () => env.friends,
    friendsNotice: () => env.notice,
    onlineView: (n) => ctx.TwLobbyFriendsUi.viewOf(Object.assign({ listStatus: 'ready', listLoading: env.notice !== null, presence: env.pres }, n)),
    friendsRetry: () => { env.retries = (env.retries || 0) + 1; },
    friendsOpen: (key, fn) => { env.opens.push(key); env.onUpdate = fn; },
    friendsClose: (key) => { env.closes.push(key); env.onUpdate = null; },
    presence: { active: () => env.active, roomCode: () => env.room },
    inviteNotice: { note: (id, inv) => { env.notes.push(id + ':' + (inv && inv.roomCode)); return true; } },
    friendGroups: ctx.TwFriendGroups, invitePerm: ctx.TwInvitePerm, onRoomChanged: (fn) => { env.roomFns.push(fn); },
    serverFeatures: { on: (n) => { if(n === 'receivePrefs') return env.recv; if(n !== 'inviteHostOnly') throw new Error('모르는 기능 ' + n); return env.feature; } },
    blockInviter: async (code) => { if(env.blockHold) await new Promise((r) => { env.releaseBlock = r; }); if(env.blockFull){ const er = new Error('안 받는 사람은 100명까지예요'); er.code = 'RECEIVE_BLOCK_FULL'; throw er; } if(env.blockThrows) throw new Error('block'); env.blocked.push(code); },
    roomInvite: () => ({ yes: { channel: 2, meta: { host: 'ME' }, isHost: true }, no: { channel: 2, meta: { host: 'H' }, isHost: false }, unknown: { channel: 2, meta: null, isHost: false }, work: { channel: 1, meta: { host: 'H' }, isHost: false } })[env.can],   // 지금 방 모양 — 판정은 진짜 invite-perm.js
  });
    if(!opt.noStart) env.api.startReceive(env.sess());   // 계정 확인 뒤 app-boot 가 한 번 부르는 시작(만들 때는 구독이 없다)
    return env.api; };
  /* 가짜 세션(shared/session.js 모양) — on(해제 함수) · onReset(훅) · dispose(해제 → 훅, 나중 것부터) */
  env.sess = () => { const unsubs = [], resets = []; return { unsubs, resets, on: (u) => { unsubs.push(u); return u; }, onReset: (fn) => { resets.push(fn); },
    dispose(){ unsubs.slice().reverse().forEach(u => u()); resets.slice().reverse().forEach(f => f()); } }; };
  env.fireWin = (t) => { (env.winL[t] || []).slice().forEach(h => { if(h.once) env.winL[t] = env.winL[t].filter(x => x !== h); h.fn({}); }); };
  env.fireDoc = (t, ev) => { (env.docL[t] || []).slice().forEach(fn => fn(ev)); };
  env.open = () => els.inviteFriendBtn.fire('click');
  env.rows = () => els.roomInvitePickList.children;
  env.btnOf = (i) => env.rows()[i].children[2];
  env.nameOf = (i) => env.rows()[i].children[1]._text;
  env.btnBy = (nm) => env.rows().find(r => r.children[1]?._text === nm)?.children[2];
  env.tick = () => env.timers.forEach(fn => fn && fn());
  env.popup = () => body.children[body.children.length - 1];
  return env;
}
const flush = () => new Promise(r => setImmediate(r));

(async () => {
const sec = async (t, fn) => { say(t); try{ await fn(); }catch(e){ chk(false, '예외 — ' + (e && e.stack || e).toString().split('\n').slice(0, 2).join(' / ')); } };

await sec('── 1. 만들 때', () => {
  const e = mkEnv();
  chk(Object.keys(e.ctx.TwRoomInviteUi).join() === 'createRoomInviteUi' && typeof e.ctx.TwRoomInviteUi.createRoomInviteUi === 'function', '싣기만 하면 window.TwRoomInviteUi(createRoomInviteUi) 하나뿐');
  chk(!e.subs.length && !e.els.inviteFriendBtn._L.click, '  싣기만 해서는 구독도 버튼 연결도 안 한다');
  const q = mkEnv({ noStart: true }); q.mk();
  chk(!q.subs.length && !(q.winL['firebase-ready'] || []).length && q.els.inviteFriendBtn._L.click.length === 1, '만들기만 하면 구독 0 · firebase-ready 기다림 0 · 버튼 연결은 있다');
  let threwNoSess = false; try{ q.api.startReceive(); }catch(_){ threwNoSess = true; }
  chk(threwNoSess && q.subs.length === 0, '★ 세션 없이 startReceive 를 부르면 던진다 — 세션은 선택이 아니다(구독도 안 건다)');
  const s1 = q.sess(); q.api.startReceive(s1);
  chk(q.subs.length === 1 && q.subs[0].id === 'ME' && s1.unsubs.length === 1 && s1.resets.length === 1, '  startReceive — 내 초대함 구독 · 끊기는 session.on · 비우기는 session.onReset 에 맡긴다');
  {
    /* 계정이 바뀌어 다시 로그인해도 받기가 겹쳐 걸리지 않는다(D4) — 앞 세션이 dispose 되며 앞 듣기를 끊고 새 세션이 새로 건다 */
    s1.dispose();
    chk(q.subs[0].off === true && q.resets === 1, '★ session.dispose → 듣기 끊기(session.on) · 받은 초대 비우기(invites.reset)');
    const s2 = q.sess(); q.api.startReceive(s2);
    chk(q.subs.length === 2 && q.subs[1].off === false && q.subs.filter(x => !x.off).length === 1, '★ 다시 로그인하면 새 세션이 새로 건다 — 살아 있는 듣기는 늘 하나(스스로 앞 것을 끊지 않는다)');
    s2.dispose();
    const s3 = q.sess(); q.api.startReceive(s3);
    s3.dispose();
    /* mutation test — 구독을 세션에 맡기지 않으면(session.on 을 빼면) dispose 뒤에도 듣기가 남아 빨강 · 세션 없음을 조용히 넘기면 빨강 */
    const bad1 = mkEnv({ noStart: true }, MOD.replace('session.on(invites.onInvites(', '(invites.onInvites(')); bad1.mk();
    const sb = bad1.sess(); bad1.api.startReceive(sb); sb.dispose();
    chk(MOD.includes('session.on(invites.onInvites(') && bad1.subs[0].off !== true, '  mutation test: session.on 을 빼면 «dispose → 듣기 끊김» 이 빨강');
    const bad2 = mkEnv({ noStart: true }, MOD.replace("if(!session) throw new Error('[room-invite] startReceive 에 세션이 없어요');", 'if(!session) return;')); bad2.mk();
    let t2 = false; try{ bad2.api.startReceive(); }catch(_){ t2 = true; }
    chk(!t2, '  mutation test: 세션 없이도 조용히 넘기게 하면 «세션 없으면 던진다» 가 빨강');
  }
  const api = e.mk();
  chk(Object.keys(api).join() === 'startReceive,stopReceive,showPopup,busy' && api.busy() === false, '반환값은 시작 · 놓기 둘과 검사용 둘(startReceive · stopReceive · showPopup · busy)');
  chk(e.els.inviteFriendBtn._L.click.length === 1 && e.els.fsInviteFriendBtn._L.click.length === 1, '[🙋 친구 초대하기] 버튼 둘(런처 · 실행 화면)을 건다');
  chk(e.els.roomInvitePickClose._L.click.length === 1 && e.els.roomInvitePickOverlay._L.mousedown.length === 1, '  ✕ · 바깥 누름(닫기)');
  chk(e.els.roomInvitePickHead._L.pointerdown.length === 1 && e.els.roomInvitePickHead._L.dblclick.length === 1 && (e.winL.resize || []).length === 1, '  타이틀바 끌기 · 더블클릭 · 창 크기 바뀜');
  chk(e.subs.length === 1, '만들 때 방 초대 포트를 듣는다(받은 초대는 realtime 연결 하나로 온다)');
  const d = mkEnv({ noDom: true });
  let ok = true; try{ d.mk(); }catch(_){ ok = false; }
  chk(ok && d.subs.length === 1 && !(d.winL.resize || []).length, '고르기 창 DOM 이 없으면 창 연결은 건너뛰고 초대 받기는 건다');
});

await sec('── 2. 친구 고르기 창', () => {
  const e = mkEnv({ room: null }); e.mk();
  e.els.roomInvitePickOverlay.style.display = 'none';
  e.open();
  chk(e.toasts.pop() === '먼저 방에 연결해 주세요' && e.els.roomInvitePickOverlay.style.display === 'none', '방에 없으면 안 열고 안내');
  const z = mkEnv({ active: false }); z.mk(); z.open();
  chk(z.toasts.pop() === '먼저 방에 연결해 주세요', '  Presence 가 꺼져 있어도 같다');
  const f = mkEnv({ friends: {} }); f.mk(); f.open();
  chk(/아직 친구가 없어요/.test(f.els.roomInvitePickList.innerHTML) && f.els.roomInvitePickList.style.maxHeight === '' && f.els.roomInvitePickOverlay.style.display === 'flex', '친구가 없으면 안내 · 창은 열린다');
  /* 친구 목록을 아직 못 받았거나 못 받았으면 «친구 없음» 이 아니라 마이홈 친구 탭과 같은 안내(friends-sub.js notice) */
  const ld = mkEnv({ friends: {}, notice: '친구 목록을 불러오는 중이에요' }); ld.mk(); ld.open();
  chk(ld.retries === 1, '초대 목록을 열면 friends-sub 에 «못 불러왔으면 다시 걸기» 를 한 번 부탁한다');
  chk(ld.els.roomInvitePickList.textContent === '친구 목록을 불러오는 중이에요' && !/아직 친구가 없어요/.test(ld.els.roomInvitePickList.innerHTML) && ld.els.roomInvitePickOverlay.style.display === 'flex', '불러오는 중 — 안내만 · «친구 없음» 아님 · 창은 열린다');
  const er = mkEnv({ friends: { a: { name: '옛친구', online: true } }, notice: '친구 목록을 불러오지 못했어요.\n잠시 후 다시 시도할게요' }); er.mk(); er.open();
  chk(er.rows().length === 1 && er.els.roomInvitePickList.textContent === '친구 목록을 불러오지 못했어요.\n잠시 후 다시 시도할게요' && /white-space:pre-line/.test(er.rows()[0].style.cssText), '못 불러옴 — 안내 한 칸만(옛 목록으로 초대 줄을 만들지 않는다) · 두 문장 사이 줄바꿈(pre-line)');
  const xs = mkEnv({ friends: {}, notice: '<b>x</b>' }); xs.mk(); xs.open();
  chk(!/<b>/.test(xs.els.roomInvitePickList.innerHTML) && xs.els.roomInvitePickList.textContent === '<b>x</b>', '  안내는 글자로(textContent) 넣는다');
  const g = mkEnv({ friends: {
    a: { name: '다람', online: false }, b: { name: '가나', online: true, avatar: 'data:image/png;base64,AA', level: 3 },
    c: { name: '나비', online: true, avatar: 'javascript:alert(1)', room: 'R2' }, d: { name: '가람', online: false }, h: { name: '하늘', online: true, avatar: 'https://x/y.png' },
  } });
  g.mk(); g.open();
  chk(g.rows().length === 3 && [0, 1, 2].map(g.nameOf).join() === '가나,나비,하늘', '★ 지금 온라인인 친구만 · 이름순(오프라인 다람 · 가람은 없음)');
  {
    const FV = { a: { name: '가나', online: true, favorite: false }, b: { name: '하늘', online: true, favorite: true }, c: { name: '나비', online: true }, d: { name: '다람', online: false, favorite: true }, f: { name: '바다', online: true, favorite: true } };
    const order = (m) => { const v = mkEnv({ friends: FV }, m); v.mk(); v.open(); return v.rows().map((_, i) => v.nameOf(i)).join(); };
    chk(order() === '바다,하늘,가나,나비', '★ 즐겨찾기가 먼저 · 그 안은 이름순 · 즐겨찾기여도 오프라인은 없음 · 모름은 즐겨찾기 아님');
    const m = MOD.replace('(favs.has(b) - favs.has(a)) || ', '');
    chk(m !== MOD && order(m) === '가나,나비,바다,하늘', '  mutation test — 이름순으로만 놓으면 빨강');
  }
  const ava = (i) => g.rows()[i].children[0].children[0];
  chk(ava(0).children[0] && ava(0).children[0].src === 'data:image/png;base64,AA' && ava(0).children[0].draggable === false, '사진 — data:image 는 img 프로퍼티로');
  chk(!ava(1).children.length && ava(1)._text === '🙂', '  javascript: 같은 스킴은 버리고 🙂');
  chk(ava(2).children[0] && ava(2).children[0].src === 'https://x/y.png', '  http(s) 도 통과');
  const dot = (i) => g.rows()[i].children[0].children[1].style.cssText;
  chk([0, 1, 2].every(i => /#49c96d/.test(dot(i))), '  온라인 점');
  const meta = (i) => g.rows()[i].children[1].children[0];
  chk(meta(1)._text === '🏠' && meta(1).title === '지금 다른 방에 있어요' && !meta(0)._text && !meta(0).title, '🏠 다른 방에 있는 친구(_friendInRoom)');
  const badges = (v, i) => v.rows()[i].children[1].children.filter(c => /^mh-flv /.test(c.className));
  chk(badges(g, 0).length === 1 && badges(g, 0)[0].textContent === 'Lv3' && !badges(g, 1).length && !badges(g, 2).length, '레벨 배지 · 레벨을 모르면 배지 없음(Lv1 아님)');
  {
    const star = (m) => { const v = mkEnv({ friends: { a: { name: '회귀', online: true, level: 999, cyc: 1, clv: 5 } } }, m); v.mk(); v.open(); const b = badges(v, 0)[0]; return !!b && b.textContent === '★15' && b.style['--pre-c'] === '#abc'; };
    chk(star(), '★ 회차 친구는 별 + 이번 바퀴 레벨 · 고른 색(누적 999 아님)');
    const m = MOD.replace('friendLvBadgeEl(f);', 'friendLvBadgeEl({ level: f.level });');
    chk(m !== MOD && !star(m), '  mutation test — 누적 레벨만 넘기면 빨강');
  }
  chk(g.els.roomInvitePickList.style.maxHeight === '', '10줄 이하면 높이 제한 없음');
  /* 접속 상태는 창을 연 뒤에 온다 — 모름을 «온라인 친구 없음» 으로 그리지 않는다 */
  const off = { a: { name: '가나', online: false }, b: { name: '나비', online: false } };
  const txt = (x) => x.els.roomInvitePickList.textContent;
  const w = mkEnv({ friends: off, pres: 'waiting' }); w.mk(); w.open();
  chk(txt(w) === '친구의 접속 상태를 확인하는 중이에요', '★ 접속 상태를 기다리는 중 — «확인하는 중»(«없어요» 아님)');
  w.pres = 'live'; w.onUpdate();
  chk(txt(w) === '지금 온라인인 친구가 없어요' && w.els.roomInvitePickList.style.maxHeight === '', '  받았는데 모두 오프라인 — «지금 온라인인 친구가 없어요»');
  w.friends = { a: { name: '가나', online: true }, b: off.b }; w.onUpdate();
  chk(w.rows().length === 1 && w.nameOf(0) === '가나', '  열어 둔 사이 온라인이 되면 나온다');
  w.friends = off; w.onUpdate();
  chk(txt(w) === '지금 온라인인 친구가 없어요', '  오프라인이 되면 빠진다');
  w.pres = 'failed'; w.onUpdate();
  chk(txt(w) === '친구의 접속 상태를 확인하지 못했어요다시 시도' && w.rows()[1].className === 'lc-btn ghost', '★ 못 받음 — 안내 · [다시 시도]');
  { const k = mkEnv({ friends: { a: { name: '가나', online: true } }, pres: 'failed' }); k.mk(); k.open();
    chk(/^친구의 접속 상태를 확인하지 못했어요/.test(txt(k)), '  온라인으로 알던 친구가 있어도 못 받았으면 안내'); }
  const o0 = w.opens.length, c0 = w.closes.length; w.pres = 'waiting'; w.rows()[1].onclick();
  chk(w.closes.length === c0 + 1 && w.opens.length === o0 + 1 && typeof w.onUpdate === 'function' && txt(w) === '친구의 접속 상태를 확인하는 중이에요', '  누르면 닫았다 다시 걸어 새로 묻는다');
  for(const [from, to, why, bad] of [
    ['ids.filter(id=>friends[id].online)', 'ids.filter(id=>friends[id])', '오프라인 친구도 보임', (x) => x.rows().length === 2],
    ['_notice(ONLINE_NOTICE[view], ', "_notice(ONLINE_NOTICE.empty, ", '모름을 «없어요» 로 그림', (x) => txt(x) === '지금 온라인인 친구가 없어요'],
  ]){
    const m = MOD.replace(from, to), x = mkEnv({ friends: off, pres: bad.toString().includes('rows') ? 'live' : 'waiting' }, m); x.mk(); x.open();
    chk(m !== MOD && bad(x), '  mutation test — ' + why + ' → 빨강');
  }
  const many = {}; for(let i = 0; i < 11; i++) many['f' + i] = { name: 'n' + String(i).padStart(2, '0'), online: true };
  const h = mkEnv({ friends: many }); h.mk(); h.open();
  chk(h.rows().length === 11 && h.els.roomInvitePickList.style.maxHeight === '410px', '11줄이면 10줄(41px × 10)까지만 보이고 스크롤');
  h.friends = {}; h.open();
  chk(h.els.roomInvitePickList.style.maxHeight === '' && !h.rows().length, '  다시 열 때 친구 목록을 새로 읽는다(읽는 함수)');
  h.els.roomInvitePickClose.fire('click');
  chk(h.els.roomInvitePickOverlay.style.display === 'none', '✕ 로 닫는다');
  h.open(); h.els.roomInvitePickOverlay.fire('mousedown', { target: h.els.roomInvitePickWin });
  chk(h.els.roomInvitePickOverlay.style.display === 'flex', '  창 안을 누르면 안 닫힌다');
  h.els.roomInvitePickOverlay.fire('mousedown', { target: h.els.roomInvitePickOverlay });
  chk(h.els.roomInvitePickOverlay.style.display === 'none', '  바깥(덮개)을 누르면 닫힌다');
  h.els.fsInviteFriendBtn.fire('click');
  chk(h.els.roomInvitePickOverlay.style.display === 'flex', '실행 화면 버튼도 같은 창을 연다');
});

await sec('── 3. 초대 보내기', async () => {
  const e = mkEnv({ friends: { a: { name: '가나', online: true }, b: { name: '나비', online: true, room: 'R2' }, c: { online: true } } }); e.mk(); e.open();
  chk([0, 1, 2].map(e.nameOf).join() === '이름 없음,가나,나비', '★ 이름 없는 친구는 그릴 때 «이름 없음» · 이름순 맨 앞(빈 이름으로 정렬)');
  const b0 = e.btnBy('가나');
  chk(b0.textContent === '초대' && b0.className === 'lc-btn', '줄마다 [초대] 버튼');
  b0.onclick();
  chk(b0.disabled === true && b0.textContent === '...', '  누르면 잠그고 ...');
  await flush();
  chk(JSON.stringify(e.sent[0]) === JSON.stringify(['a']) && e.toasts.pop() === '가나 님에게 초대를 보냈어요' && b0.textContent === '완료', '보낸 값(받는 사람만 — 방 코드 · 이름은 서버가 채운다) · 안내 · 완료');
  const b1 = e.btnBy('나비');
  b1.onclick();
  chk(e.sent.length === 1 && b1.textContent === '그래도' && e.toasts.pop() === '나비 님은 현재 다른 방에 입장 중입니다' && b1.title === '한 번 더 누르면 초대를 보냅니다', '🏠 다른 방 친구 — 첫 클릭은 보내지 않고 알리기만');
  b1.onclick(); await flush();
  chk(e.sent.length === 2 && e.sent[1][0] === 'b' && b1.textContent === '완료', '  한 번 더 누르면 보낸다');
  e.sendFail = true;
  const b2 = e.btnBy('이름 없음'); b2.onclick(); await flush();
  chk(e.errs.pop() === 'E-ROOM-09' && b2.disabled === false && b2.textContent === '초대', '실패하면 오류 번호(E-ROOM-09) · 버튼을 되살린다');
  e.sendFail = false;
  b2.onclick(); await flush();
  chk(e.toasts.pop() === '이름 없음 님에게 초대를 보냈어요', '  ★ 이름 없는 친구는 그릴 때 «이름 없음»(«친구» placeholder 없음)');
});

await sec('── 3-2. 열려 있는 동안 목록이 바뀌면 다시 그린다(이름 · 사진 도착) · 닫으면 그만', async () => {
  const e = mkEnv({ friends: { a: { name: '...', online: true }, b: { name: '나비', online: true, room: 'R2' }, c: { name: '다람', online: true } } }); e.mk(); e.open();
  chk(e.opens.join() === 'invite' && typeof e.onUpdate === 'function', '열 때 friends-sub 에 «초대 목록 열림» (key invite · 다시 그리기 함수)');
  e.btnBy('다람').onclick(); await flush();
  e.btnBy('나비').onclick();
  e.friends = { a: { name: '가나', online: true }, b: e.friends.b, c: e.friends.c };
  e.els.roomInvitePickList.scrollTop = 40;
  e.onUpdate();
  chk(e.rows().length === 3 && e.nameOf(0) === '가나', '  바뀌면 다시 그린다 — 새 이름 · 온라인 순서');
  chk(e.btnBy('다람').textContent === '완료' && e.btnBy('다람').disabled === true, '  보낸 친구는 다시 그려도 «완료»');
  chk(e.btnBy('나비').textContent === '그래도', '  한 번 알린 친구는 다시 그려도 «그래도»(한 번 더 누르면 보냄)');
  chk(e.els.roomInvitePickList.scrollTop === 40, '  보던 자리(스크롤) 그대로');
  e.sendHold = true;
  e.btnBy('가나').onclick();
  e.onUpdate();
  chk(e.btnBy('가나').textContent === '...' && e.btnBy('가나').disabled === true, '  보내는 중에 다시 그려도 «...»(두 번 보내지 않게)');
  e.sendHold = false; if(e.release) e.release(); await flush();
  chk(e.btnBy('가나').textContent === '완료', '  보내기가 끝나면 다시 그린 줄도 «완료»');
  e.els.roomInvitePickClose.fire('click');
  chk(e.closes.join() === 'invite' && e.onUpdate === null, '닫으면 friends-sub 에 «초대 목록 닫힘»');
  e.open(); e.els.roomInvitePickOverlay.fire('mousedown', { target: e.els.roomInvitePickOverlay });
  chk(e.closes.length === 2, '  바깥을 눌러 닫아도 같다');
  e.open();
  chk(e.btnBy('다람').textContent === '초대', '다시 열면 처음부터(보낸 표시는 그 한 번 연 동안만 — 예전과 같다)');
});

await sec('── 4. 창 끌기', () => {
  const e = mkEnv({ friends: { a: { name: '가나' } } }); e.mk(); e.open();
  const head = e.els.roomInvitePickHead, win = e.els.roomInvitePickWin;
  head.fire('pointerdown', { button: 2, clientX: 110, clientY: 105 });
  chk(!(e.docL.pointermove || []).length, '왼쪽 버튼만');
  head.fire('pointerdown', { target: e.els.roomInvitePickClose, clientX: 110, clientY: 105 });
  chk(!(e.docL.pointermove || []).length, '✕ 위에서 시작한 것은 끌기가 아니다');
  head.fire('pointerdown', { clientX: 110, clientY: 105 });
  e.fireDoc('pointermove', { clientX: 111, clientY: 106 });
  chk(!win.style.position, '  손떨림(3px 미만)은 클릭으로 둔다');
  e.fireDoc('pointermove', { clientX: 210, clientY: 205 });
  chk(win.style.position === 'fixed' && win.style.left === '200px' && win.style.top === '200px', '잡은 지점을 유지하며 옮긴다(fixed + left/top)');
  e.fireDoc('pointermove', { clientX: 5000, clientY: -500 });
  chk(win.style.left === '480px' && win.style.top === '0px', '  화면 밖으로 못 나간다(800 - 320 · 0)');
  e.fireDoc('pointerup', {});
  chk(!(e.docL.pointermove || []).length && !(e.docL.pointerup || []).length && !(e.docL.pointercancel || []).length, '놓으면 리스너를 뗀다');
  e.ctx.innerWidth = 600; e.fireWin('resize');
  chk(win.style.left === '280px', '창 크기가 바뀌면 다시 가둔다');
  e.els.roomInvitePickOverlay.style.display = 'none'; e.ctx.innerWidth = 400; e.fireWin('resize');
  chk(win.style.left === '280px', '  닫혀 있으면 건드리지 않는다');
  e.open();
  chk(win.style.left === '80px', '  다시 열 때 가둔다');
  /* 아래 끝으로 옮긴 창(높이 200) — 열린 채 길어짐 · 다시 짧아짐 · 닫고 길어진 채 다시 열기 */
  const moved = (mod) => { const g = mkEnv({ friends: {} }, mod); g.mk(); g.open();
    const top = () => parseInt(g.els.roomInvitePickWin.style.top, 10), H = g.ctx.innerHeight, set = (h, fr) => { g.winH = h; g.friends = fr; };
    g.els.roomInvitePickHead.fire('pointerdown', { clientX: 110, clientY: 105 }); g.fireDoc('pointermove', { clientX: 110, clientY: 105 + H - 200 - 100 }); g.fireDoc('pointerup', {});
    const on = { a: { name: '가나', online: true } }, y0 = top();
    set(300, on); g.onUpdate(); const longer = top() === H - 300;
    set(200, {}); g.onUpdate(); const back = top() === y0 && y0 === H - 200;
    g.els.roomInvitePickClose.fire('click'); set(300, on); g.open();
    return { longer, back, reopen: top() === H - 300 }; };
  const mv = moved();
  chk(mv.longer, '★ 아래로 옮겨 둔 채 열려 있는 동안 목록이 길어져도 화면 안으로 가둔다');
  chk(mv.back, '  다시 짧아지면 원래 옮겨 둔 자리로 돌아온다');
  chk(mv.reopen, '★ 닫은 사이 길어진 채 다시 열어도 화면 안에 있다');
  for(const [from, to, key, nm] of [
    ['    if(_pickPos) _pickApplyPos();   // 온라인', '    // 온라인', 'longer', '다시 그린 뒤 안 가두면'],
    ["    win.style.top  = y + 'px';", "    win.style.top  = y + 'px'; _pickPos = { x, y };", 'back', '가둔 자리를 고른 자리로 덮어쓰면'],
    [/(    pickOv\.style\.display = 'flex';[^\n]*\n)(    _renderPick\(\);\n)/, '$2$1', 'reopen', '보이게 하기 전에 그리면(높이를 못 잼)'],
  ]){ const m = MOD.replace(from, to); chk(m !== MOD && moved(m)[key] === false, '  mutation test: ' + nm + ' 빨강'); }
  head.fire('dblclick', { target: e.els.roomInvitePickClose });
  chk(win.style.position === 'fixed', '✕ 더블클릭은 가운데로 돌리지 않는다');
  head.fire('dblclick', {});
  chk(win.style.position === '' && win.style.left === '' && win.style.top === '', '타이틀바 더블클릭 — 가운데로');
  win.style.left = 'x'; e.open();
  chk(win.style.left === 'x', '  가운데로 돌린 뒤엔 열 때 건드리지 않는다');
});

await sec('── 5. 방 초대 받기', async () => {
  const e = mkEnv({ active: true }); e.mk();
  const cb = e.subs[0].cb;
  cb(null); cb({});
  chk(e.ctx.document.body.children.length === 0 && !e.api.busy(), '빈 초대함이면 아무것도 안 뜬다');
  {
    /* R5 — 앱은 PC 시계로 «오래된 초대» 를 가르지 않는다(보낸 쪽 시계가 어긋나면 방금 온 초대를 버린다). 오래된 것은 서버가 10분 보관 뒤 안 보낸다. */
    const o = mkEnv({ active: true }); o.mk();
    o.subs[0].cb({ old: { ts: o.now - 11 * 60 * 1000, fromName: '옛', roomCode: 'OLD' } });
    await flush();
    chk(o.ctx.document.body.children.length === 1 && o.api.busy() && o.cleared.length === 0, '★ ts 가 11분 전이어도 앱은 버리지 않는다(서버가 10분 보관 · PC 시계로 가르지 않는다)');
  }
  {
    /* 이름 없는 보낸 사람 — 서버가 fromName 을 빈 글로 준다 · 그릴 때 «이름 없음» */
    const o = mkEnv({ active: true }); o.mk();
    o.subs[0].cb({ n: { ts: o.now, fromName: '', roomCode: 'RN' } });
    await flush();
    chk(/<b>이름 없음<\/b> 님이 함께하자고/.test(o.popup().children[0].innerHTML), '★ 이름 없는 사람의 초대 — 그릴 때 «이름 없음»(«친구» placeholder 없음)');
  }
  cb({ x: { ts: e.now - 9 * 60 * 1000, fromName: '<b>가</b>', roomCode: 'RX' }, y: { ts: e.now - 1000, fromName: '나비', roomCode: 'RY' } });
  const ov = e.popup();
  chk(e.ctx.document.body.children.length === 1 && ov.className === 'app-popup-ov' && e.api.busy(), '팝업 하나 · app-popup-ov · busy');
  const box = ov.children[0];
  chk(/<b>나비<\/b> 님이 함께하자고/.test(box.innerHTML), '가장 최근 초대(나비)를 띄운다');
  chk(e.notes.join() === 'y:RY', '  ★ 가장 최근 초대만 일정 알림 줄로(쌓지 않는다)');
  chk(/pointer-events:none/.test(ov.style.cssText) && /^pointer-events:auto;/.test(box.style.cssText), '  껍데기는 클릭 통과 · 상자만 받는다');
  chk(JSON.stringify(e.flashes) === '[true]', '  작업표시줄 깜빡임 켬');
  chk(!box.querySelector('[data-a="left"]') && !/자동으로 거절/.test(box.innerHTML), '  ★ 자동 거절 안내 · 남은 시간 줄이 없다');
  cb({ z: { ts: e.now, fromName: '또', roomCode: 'RZ' } });
  chk(e.ctx.document.body.children.length === 1, '떠 있는 동안 새 초대는 안 띄운다');
  chk(e.notes.join() === 'y:RY,z:RZ', '  ★ 그래도 일정 알림 줄은 새 초대로 바뀐다');
  box.querySelector('[data-a="ok"]').onclick();
  await flush(); await flush();
  chk(e.ctx.document.body.children.length === 0 && JSON.stringify(e.flashes) === '[true,false]', '수락 — 팝업 닫고 깜빡임 끔');
  chk(JSON.stringify(e.cleared) === JSON.stringify([['ME', 'y']]) && JSON.stringify(e.left) === JSON.stringify([{ wipeChat: true }]) && JSON.stringify(e.started) === '["RY"]' && !e.api.busy(),
    '  초대 지움 → 방에 있으면 대화 지우고 나감 → 그 방으로 · busy 풀림');
  box.querySelector('[data-a="ok"]').onclick(); await flush();
  chk(e.started.length === 1 && JSON.stringify(e.flashes) === '[true,false]', '  done 은 한 번만');
  // 거절
  e.cleared = [];
  e.subs[0].cb({ y: { ts: e.now, fromName: '나비', roomCode: 'RY' } });
  e.popup().children[0].querySelector('[data-a="no"]').onclick();
  await flush(); await flush();
  chk(JSON.stringify(e.cleared) === JSON.stringify([['ME', 'y']]) && e.started.length === 1 && e.left.length === 1 && !e.api.busy(), '거절 — 초대만 지우고 이동 안 함');
  // 방에 없으면 나가지 않고 이동
  e.active = false;
  e.subs[0].cb({ y: { ts: e.now, fromName: '나비', roomCode: 'RQ' } });
  e.popup().children[0].querySelector('[data-a="ok"]').onclick();
  await flush(); await flush();
  chk(e.left.length === 1 && e.started[1] === 'RQ', '방에 없으면 나가지 않고 바로 그 방으로');
  /* 나가기가 던지면 — 번호(E-ROOM-11) 한 번 · 새 방에 들어가지 않는다 · 초대는 남겨 다시 누를 수 있게 · busy 풀림 */
  {
    const runLeaveFail = async (mod) => {
      const q = mkEnv({}, mod); q.mk(); q.active = true; q.leaveThrows = true;
      q.subs[0].cb({ y: { ts: q.now, fromName: '나비', roomCode: 'RL' } });
      q.popup().children[0].querySelector('[data-a="ok"]').onclick();
      await flush(); await flush();
      return q;
    };
    const okLeaveFail = (q) => q.errs.join() === 'E-ROOM-11' && q.left.length === 1 && q.started.length === 0 && q.cleared.length === 0 && !q.api.busy() && q.ctx.document.body.children.length === 0;
    const q = await runLeaveFail();
    chk(okLeaveFail(q), '★ 수락 뒤 나가기가 던지면 — E-ROOM-11 한 번 · 그 방에 들어가지 않음 · 초대는 지우지 않음 · 팝업 닫힘 · busy 풀림');
    q.subs[0].cb({ y: { ts: q.now, fromName: '나비', roomCode: 'RL' } });
    chk(q.ctx.document.body.children.length === 1 && q.api.busy(), '  남은 초대가 다시 오면 팝업이 다시 뜬다(다시 누를 수 있음)');
    for(const [nm, m] of [
      ['나가기 실패를 삼킴', MOD.replace("catch(e){ TwErrorCodes.notify('E-ROOM-11', e); _roomInviteBusy = false; return; }", 'catch(_){}')],
      ['멈추지 않고 입장', MOD.replace("TwErrorCodes.notify('E-ROOM-11', e); _roomInviteBusy = false; return; }", "TwErrorCodes.notify('E-ROOM-11', e); }")],
      ['멈출 때 busy 를 안 풂', MOD.replace("TwErrorCodes.notify('E-ROOM-11', e); _roomInviteBusy = false; return; }", "TwErrorCodes.notify('E-ROOM-11', e); return; }")],
    ]){ let bad; try{ bad = !okLeaveFail(await runLeaveFail(m)); }catch(_){ bad = true; } chk(m !== MOD && bad, '  mutation test — ' + nm + ' → 빨강'); }
  }
  /* 🔒 초대는 입장이 끝난 뒤에 지운다(방장 초대가 남아야 서버가 비밀번호를 묻지 않는다) · 입장이 던지면 E-ROOM-08 · busy 풀림 · 초대는 남김 */
  {
    const runStart = async (mod, throws, ret) => {
      const q = mkEnv({}, mod); q.mk(); q.active = false; q.startHold = true; q.startThrows = !!throws; q.startRet = ret;
      q.subs[0].cb({ y: { ts: q.now, fromName: '나비', roomCode: 'RP' } });
      q.popup().children[0].querySelector('[data-a="ok"]').onclick();
      await flush(); await flush();
      const mid = { cleared: q.cleared.length, busy: q.api.busy(), started: q.started.length };
      if(q.startDone) q.startDone();
      await flush(); await flush();
      return { q, mid };
    };
    const okOrder = ({ q, mid }) => mid.started === 1 && mid.cleared === 0 && mid.busy === true && JSON.stringify(q.cleared) === JSON.stringify([['ME', 'y']]) && !q.api.busy() && q.errs.length === 0;
    const okThrow = ({ q }) => q.errs.join() === 'E-ROOM-08' && q.cleared.length === 0 && !q.api.busy();
    chk(okOrder(await runStart()), '★ 수락 — 입장이 끝나기 전엔 초대를 안 지우고 busy · 끝난 뒤에 지움');
    chk(okThrow(await runStart(undefined, true)), '★ 입장이 던지면 — E-ROOM-08 한 번 · busy 풀림 · 초대는 남김');
    const okPwCancel = ({ q }) => q.errs.length === 0 && q.cleared.length === 0 && !q.api.busy();
    chk(okPwCancel(await runStart(undefined, false, { pwCancelled: true })), '★ 비밀번호 창에서 취소하면 — 초대는 남김(다시 누를 수 있게) · 오류 번호 없음 · busy 풀림');
    for(const [nm, m, ok, th] of [
      ['입장을 기다리지 않음', MOD.replace('try{ res = await startRoom(inv.roomCode); }', 'try{ res = startRoom(inv.roomCode); }'), okOrder, false],
      ['입장 실패를 번호 없이 넘김', MOD.replace("catch(e){ TwErrorCodes.notify('E-ROOM-08', e); _roomInviteBusy = false; return; }", "catch(e){ _roomInviteBusy = false; return; }"), okThrow, true],
      ['입장 실패에 busy 를 안 풂', MOD.replace("catch(e){ TwErrorCodes.notify('E-ROOM-08', e); _roomInviteBusy = false; return; }", "catch(e){ TwErrorCodes.notify('E-ROOM-08', e); return; }"), okThrow, true],
      ['비밀번호 취소에도 초대를 지움', MOD.replace("        if(res && res.pwCancelled){ _roomInviteBusy = false; return; }\n", ""), okPwCancel, 'pw'],
    ]){ let bad; try{ bad = !ok(await runStart(m, th === 'pw' ? false : th, th === 'pw' ? { pwCancelled: true } : undefined)); }catch(_){ bad = true; } chk(m !== MOD && bad, '  mutation test — ' + nm + ' → 빨강'); }
  }
  // 10분 — 거절하지 않고 창만 닫는다
  e.toasts = []; e.flashes = []; e.outs = [];
  e.subs[0].cb({ y: { ts: e.now, fromName: '나비', roomCode: 'RT' } });
  const out = e.outs.filter(Boolean).pop();
  chk(!!out && out.ms === 10 * 60 * 1000, '★ 팝업은 3분에 거절하지 않는다 — 10분 뒤 창만 닫는 타이머 하나');
  e.tick(); await flush();
  chk(e.ctx.document.body.children.length === 1 && e.api.busy(), '  1초 · 몇 분이 지나도 그대로(자동 거절 없음)');
  out.fn(); await flush(); await flush();
  chk(e.ctx.document.body.children.length === 0 && e.toasts.pop() === '🙋 초대 창을 닫았어요. 🔔 일정 알림에서 다시 볼 수 있어요' && e.started.length === 2 && !e.api.busy() && JSON.stringify(e.flashes) === '[true,false]',
    '★ 10분이 지나면 창만 닫고 안내 — 방으로 가지 않는다 · 깜빡임 끔');
  chk(JSON.stringify(e.cleared.slice(-1)) === JSON.stringify([['ME', 'y']]), '  초대는 지운다(다시 팝업으로 안 뜬다 — 줄에서 다시 연다)');
  e.subs[0].cb({ y: { ts: e.now + 5, fromName: '나비', roomCode: 'RT' } });
  const k2 = e.outs.length - 1; e.popup().children[0].querySelector('[data-a="no"]').onclick(); await flush();
  chk(k2 >= 0 && e.outs[k2] === null, '  버튼으로 닫으면 10분 타이머를 치운다');
  { /* 🔔 줄 — 처리하고 지운 뒤 남은 옛 초대로 되돌리지 않는다 · 보낸 쪽 시계가 틀려도 새로 온 초대면 바뀐다 */
    const q = mkEnv({ active: false }); q.mk(); const qc = q.subs[0].cb;
    qc({ a: { ts: q.now, fromName: '가', roomCode: 'RA' }, b: { ts: q.now - 5000, fromName: '나', roomCode: 'RB' } });
    q.popup().children[0].querySelector('[data-a="no"]').onclick(); await flush(); await flush();
    qc({ b: { ts: q.now - 5000, fromName: '나', roomCode: 'RB' } });
    chk(q.notes.join() === 'a:RA', '★ 새 초대를 처리하고 지운 뒤 남은 옛 초대(이미 본 것)로 줄을 되돌리지 않는다');
    q.popup().children[0].querySelector('[data-a="no"]').onclick(); await flush(); await flush();
    qc({ s: { ts: q.now + 86400000, fromName: '시계', roomCode: 'RS' } });
    qc({ s: { ts: q.now + 86400000, fromName: '시계', roomCode: 'RS' }, t: { ts: q.now, fromName: '바름', roomCode: 'RT' } });
    chk(q.notes.slice(-2).join() === 's:RS,t:RT', '★ 시계가 하루 빠른 친구 초대 뒤에도 새로 온 초대(t)로 줄이 바뀐다 — 보낸 시각끼리는 새로 온 것 안에서만 견준다');
    const qb = mkEnv({ active: false }, MOD.replace(/const fresh = ids\.filter\([^\n]*\n/, 'const fresh = ids.slice();\n')); qb.mk(); const qbc = qb.subs[0].cb;
    qbc({ a: { ts: qb.now, fromName: '가', roomCode: 'RA' }, b: { ts: qb.now - 5000, fromName: '나', roomCode: 'RB' } });
    qb.popup().children[0].querySelector('[data-a="no"]').onclick(); await flush(); await flush();
    qbc({ b: { ts: qb.now - 5000, fromName: '나', roomCode: 'RB' } });
    chk(qb.notes.join() === 'a:RA,b:RB', '  mutation test — 본 초대를 안 거르면 남은 옛 초대로 줄이 되돌아가 빨강');
  }
  const r = mkEnv(); r.mk();
  let shown = null; r.api.showPopup('<i>', 'RC', 'uFROM00001', v => { shown = v; });
  chk(/&lt;i&gt;/.test(r.popup().children[0].innerHTML) && r.flashes[0] === true, '보낸 사람 이름은 escHtml 로 씻는다');
  r.popup().children[0].querySelector('[data-a="no"]').onclick();
  chk(shown === false, '  showPopup 직접 — 거절은 false');
});

await sec('── 6. app.js 배선', () => {
  /* 정의 위치 · deps 모양 · 원래 자리 · 옛 이름 · 빈 껍데기 같은 글자 고정은 걷었다(#1221 3단계) · 모듈 동작은 1~5절이 돌려 본다 */
  chk(/roomInvite: \(code, me, session\)=>\{\s*roomInviteUi\.startReceive\(session\);/.test(APP) && /session\.onReset\(\(\)=>\{ TwChatRt\.store\.reset\(\); firebaseAPI\.chatHistory\.dropMemory\(\); firebaseAPI\.chatHistory\.setAccount\(null\); roomLobbyProvider\.reset\(\); if\(_pkSession\) _pkSession\.reset\(\); \}\)/.test(APP) && /session\.on\(TwRtHub\.store\.on\('license', \(\)=>roomLobbyProvider\.reset\(\)\)\)/.test(APP),
    '★ app.js 시작 — 로그인 세션을 받아 받기를 걸고, 계정이 바뀌면 대화(포트 · 메모리 기록) · 방 목록 · 사진 세션을 비운다 · license 알림이면 내 시크릿룸을 다시 읽게 한다');
  /* onlineView 는 app.js 의 진짜 식을 꺼내 돌린다 — 친구 접속 상태(friends-sub)가 그대로 전해지는가 */
  const wire = (app) => { const x = /onlineView: (\(n\)=>TwLobbyFriendsUi\.viewOf\(Object\.assign\(\{.*?\}, n\)\)),/.exec(app); if(!x) return null;
    return ['live', 'waiting', 'failed'].map(p => new Function('TwLobbyFriendsUi', 'friendsSubMod', 'return ' + x[1])(
      { viewOf: (v) => [v.listStatus, v.listLoading, v.presence, v.friendCount, v.rowCount].join() },
      { status: () => 'ready', notice: () => null, presenceStatus: () => p })({ friendCount: 2, rowCount: 1 })).join('|'); };
  const APPJS = read('app.js'), WANT = 'ready,false,live,2,1|ready,false,waiting,2,1|ready,false,failed,2,1';
  chk(wire(APPJS) === WANT, '★ onlineView — 목록 상태 · 접속 상태 · 사람 수를 그대로 넘긴다');
  chk(wire(APPJS.replace("presence: friendsSubMod.presenceStatus() }, n)),", "presence: 'live' }, n)),")) !== WANT, '  mutation test: 접속 상태를 «받음» 으로 고정하면 빨강');
});

await sec('── 7. 🙋 방장만 초대', async () => {
  const TEXT = (() => { const w = {}; new Function('window', SRC['invite-perm.js'])(w); return w.TwInvitePerm.TEXT; })();
  const both = (e, dis) => e.els.inviteFriendBtn.disabled === dis && e.els.fsInviteFriendBtn.disabled === dis;
  const hint = (e, on) => [e.els.inviteHostOnly, e.els.fsInviteHostOnly].every(h => h.hidden === !on && h.textContent === (on ? TEXT.blocked : ''));
  const a = mkEnv(); a.mk();
  chk(both(a, false) && hint(a, false) && a.roomFns.length === 1, '초대할 수 있으면 두 버튼 그대로 · 한 줄 없음 · 방이 바뀔 때 다시 그리게 건다');
  const b = mkEnv(); b.can = 'no'; b.mk();
  chk(both(b, true) && hint(b, true), '★ 막힌 방 — 방 창 · F1 두 버튼 흐림 · 아래에 «' + TEXT.blocked + '»');
  const c = mkEnv(); c.can = 'unknown'; c.mk();
  chk(both(c, false) && hint(c, false), '★ 모름(meta 를 아직 못 받음) — 잠그지 않는다(서버가 판정)');
  const w = mkEnv(); w.can = 'work'; w.mk();
  chk(both(w, false) && hint(w, false), '★ 워킹룸 — 방장이 아니어도 그대로');
  const f = mkEnv(); f.can = 'no'; f.feature = false; f.mk();
  chk(both(f, false) && hint(f, false), '★ 서버가 아직 안 받음(기능 표 꺼짐) — 막힌 방 모양이어도 지금처럼 누구나');
  a.open();
  chk(a.els.roomInvitePickOverlay.style.display === 'flex', '  (친구 고르기 창을 연 채로)');
  a.can = 'no'; a.roomFns.forEach(f => f());
  chk(both(a, true) && hint(a, true) && a.els.roomInvitePickOverlay.style.display === 'none' && a.closes.includes('invite'), '★ 그새 방장이 «방장만» 을 켬 — 흐리고 열린 창을 닫는다');
  a.can = 'yes'; a.roomFns.forEach(f => f());
  chk(both(a, false) && hint(a, false), '  다시 풀리면 버튼 · 한 줄이 돌아온다');
  const d = mkEnv({ friends: { f1: { name: '도토리', online: true } } }); d.mk(); d.open();
  d.sendFail = true; d.sendCode = 'ROOM_INVITE_HOST_ONLY'; d.btnOf(0).onclick(); await flush(); await flush();
  chk(d.toasts.includes(TEXT.blocked) && !d.errs.length, '★ 서버가 «방장만» 으로 거절 — 같은 글로 안내(오류 번호 아님)');
  const BREAKS = [
    ["const blocked = canInvite() === 'no';", "const blocked = canInvite() !== 'yes';", async (m) => { const e = mkEnv(null, m); e.can = 'unknown'; e.mk(); return both(e, false); }, '모름에 잠금'],
    ["  onRoomChanged(paintInvitePerm);\n", "", async (m) => { const e = mkEnv(null, m); e.mk(); e.can = 'no'; e.roomFns.forEach(f => f()); return both(e, true); }, '방이 바뀌어도 안 다시 그림'],
    ["Object.assign({ features: serverFeatures }, roomInvite())", "Object.assign({ features: { on: () => true } }, roomInvite())", async (m) => { const e = mkEnv(null, m); e.can = 'no'; e.feature = false; e.mk(); return both(e, false); }, '★ 서버 기능 표를 안 봄'],
    ["    if(blocked && _pick) closePick();\n", "", async (m) => { const e = mkEnv(null, m); e.mk(); e.open(); e.can = 'no'; e.roomFns.forEach(f => f()); return e.els.roomInvitePickOverlay.style.display === 'none'; }, '막혀도 창이 열린 채'],
    ["  ROOM_INVITE_HOST_ONLY: invitePerm.TEXT.blocked,", "", async (m) => { const e = mkEnv({ friends: { f1: { name: '도토리', online: true } } }, m); e.mk(); e.open(); e.sendFail = true; e.sendCode = 'ROOM_INVITE_HOST_ONLY'; e.btnOf(0).onclick(); await flush(); await flush(); return e.toasts.includes(TEXT.blocked) && !e.errs.length; }, '서버 거절이 오류 번호로'],
  ];
  for(const [from, to, ok, nm] of BREAKS){
    const m = MOD.split(from).join(to);
    let bad; try{ bad = !(await ok(m)); }catch(_){ bad = true; }
    chk(m !== MOD && bad, '  mutation test — ' + nm + ' → 빨강');
  }
});

say('');
await sec('── 8. 🙅 이 사람 초대 안 받기', async () => {
  const off = mkEnv(); off.mk();
  off.subs[0].cb({ uA0000001: { ts: off.now, fromName: '가', roomCode: 'RA' } });
  chk(off.popup().children[0].innerHTML.indexOf('data-a="block"') < 0, '기능이 꺼져 있으면(receivePrefs) 팝업에 «초대 안 받기» 글자가 없다 — 지금 화면 그대로');
  const e = mkEnv(); e.recv = true; e.mk();
  e.subs[0].cb({ uA0000001: { ts: e.now, fromName: '가<b>', roomCode: 'RA' } });
  const box = e.popup().children[0];
  chk(box.innerHTML.indexOf('data-a="block"') >= 0 && box.innerHTML.indexOf('이 사람 초대 안 받기') >= 0, '켜져 있으면 팝업 맨 아래에 «이 사람 초대 안 받기»');
  const b = box.querySelector('[data-a="block"]');
  e.blockThrows = true;
  await b.onclick(); await flush();
  chk(e.errs.join() === 'E-ROOM-18' && e.cleared.length === 0 && e.api.busy() === true && b.disabled === false, '실패면 E-ROOM-18 · 팝업 그대로 · 초대 안 지움 · 다시 누를 수 있다');
  e.blockThrows = false; e.blockFull = true; e.errs.length = 0;
  await b.onclick(); await flush();
  chk(!e.errs.length && e.toasts.includes('안 받는 사람은 100명까지예요') && e.cleared.length === 0 && b.disabled === false, '★ 상한에 닿음(RECEIVE_BLOCK_FULL) — 오류 번호 없이 서버 문구 · 팝업 그대로');
  const fm = mkEnv(null, MOD.replace("if(e && e.code === 'RECEIVE_BLOCK_FULL' && e.message) toast(e.message);\n      else ", '')); fm.recv = true; fm.blockFull = true; fm.mk();
  fm.subs[0].cb({ uA0000001: { ts: fm.now, fromName: '가', roomCode: 'RA' } });
  await fm.popup().children[0].querySelector('[data-a="block"]').onclick(); await flush();
  chk(MOD.includes("e.code === 'RECEIVE_BLOCK_FULL'") && fm.errs.join() === 'E-ROOM-18', '  mutation test: 상한 갈래를 빼면 오류 번호로 떠 빨강');
  e.blockFull = false;
  const p = b.onclick(); const again = b.onclick();
  await p; await again; await flush(); await flush();
  chk(e.blocked.join() === 'uA0000001', '보낸 사람 userCode 로 막는다 — 겹쳐 눌러도 한 번');
  chk(e.cleared.length === 1 && e.cleared[0][1] === 'uA0000001' && e.started.length === 0 && e.api.busy() === false, '막으면 거절처럼 닫힌다 — 초대 지움 · 이동 안 함');
  chk(e.toasts.some(t => t.indexOf('가&lt;b&gt;') < 0 && t.indexOf('다시 받을 수 있어요') >= 0), '안내 — 다시 받는 곳(설정 › 방 연결)');
  /* 막는 동안 — [수락] · [거절] 잠김 · 그새 창이 닫히면 늦은 안내 없음 */
  const h = mkEnv(); h.recv = true; h.blockHold = true; h.mk();
  h.subs[0].cb({ uA0000001: { ts: h.now, fromName: '나', roomCode: 'RA' } });
  const hb = h.popup().children[0];
  const hp = hb.querySelector('[data-a="block"]').onclick();
  hb.querySelector('[data-a="ok"]').onclick(); hb.querySelector('[data-a="no"]').onclick(); await flush();
  chk(hb.querySelector('[data-a="ok"]').disabled === true && h.started.length === 0 && h.cleared.length === 0, '★ 막는 동안 [수락] · [거절] 이 잠긴다 — 눌러도 방에 들지 않는다');
  h.releaseBlock(); await hp; await flush();
  chk(h.cleared.length === 1 && h.toasts.some(t => t.indexOf('다시 받을 수 있어요') >= 0), '  막기가 끝나면 거절처럼 닫히고 안내');
  const k = mkEnv(); k.recv = true; k.blockHold = true; k.mk();
  k.subs[0].cb({ uA0000001: { ts: k.now, fromName: '나', roomCode: 'RA' } });
  const kp = k.popup().children[0].querySelector('[data-a="block"]').onclick(); await flush();
  k.api.stopReceive(); k.releaseBlock(); await kp; await flush();
  chk(!k.toasts.some(t => t.indexOf('다시 받을 수 있어요') >= 0), '★ 막는 사이 창이 닫힘(로그아웃) — 늦은 «안 받아요» 안내를 띄우지 않는다');
  const km = mkEnv(null, MOD.replace("    if(finished) return;   // 그새 창이 닫힘", "    // 뺌")); km.recv = true; km.blockHold = true; km.mk();
  km.subs[0].cb({ uA0000001: { ts: km.now, fromName: '나', roomCode: 'RA' } });
  const kmp = km.popup().children[0].querySelector('[data-a="block"]').onclick(); await flush();
  km.api.stopReceive(); km.releaseBlock(); await kmp; await flush();
  chk(MOD.includes("    if(finished) return;   // 그새 창이 닫힘") && km.toasts.some(t => t.indexOf('다시 받을 수 있어요') >= 0), '  mutation test: 닫힘을 안 보면 늦은 안내가 떠 빨강');
  const lm = mkEnv(null, MOD.replace("okBtn.onclick = ()=>{ if(!okBtn.disabled) done(true); };", "okBtn.onclick = ()=>done(true);")); lm.recv = true; lm.blockHold = true; lm.mk();
  lm.subs[0].cb({ uA0000001: { ts: lm.now, fromName: '나', roomCode: 'RA' } });
  const lb = lm.popup().children[0]; const lp = lb.querySelector('[data-a="block"]').onclick();
  lb.querySelector('[data-a="ok"]').onclick(); await flush(); lm.releaseBlock(); await lp; await flush();
  chk(MOD.includes("if(!okBtn.disabled) done(true);") && lm.started.length + lm.api.busy() > 0, '  mutation test: [수락] 을 안 잠그면 막는 중에 방에 들어 빨강');
  /* mutation test — 막은 뒤 팝업을 닫지 않으면(done 빼기) 초대가 남아 빨강 */
  const m = mkEnv(null, MOD.replace("    done(false);   // 거절과 같은 길", "    // done 뺌")); m.recv = true; m.mk();
  m.subs[0].cb({ uA0000001: { ts: m.now, fromName: '가', roomCode: 'RA' } });
  await m.popup().children[0].querySelector('[data-a="block"]').onclick(); await flush();
  chk(MOD.includes("    done(false);   // 거절과 같은 길") && m.cleared.length === 0, '  mutation test: 막은 뒤 닫지 않으면 «초대 지움» 이 빨강');
});

await sec('── 9. 받기를 꺼 둔 친구', async () => {
  const FR = () => ({ f1: { name: '가', online: true, acceptsRoomInvites: false }, f2: { name: '나', online: true, acceptsRoomInvites: true }, f3: { name: '다', online: true } });
  const run = async (mod) => {
    const r = {}, e = mkEnv({ friends: FR() }, mod); e.mk(); e.open();
    r.gone = !e.btnBy('가') && e.rows().length === 2;
    r.open = [e.btnBy('나'), e.btnBy('다')].every(b => b && !b.disabled && b.textContent === '초대');
    /* 명함이 옛 값이라 눌렀는데 서버가 거절 — 안내 · 오류 번호 없음 · 다시 그려도 잠김 */
    e.sendFail = true; e.sendCode = 'ROOM_INVITE_OFF';
    e.btnBy('나')?.onclick(); await flush(); await flush();
    r.refused = !e.btnBy('나') && e.toasts.join() === '상대가 지금 방 초대를 받지 않아요' && e.errs.length === 0;
    e.onUpdate(); r.kept = !e.btnBy('나') && e.btnBy('다')?.disabled === false;
    e.friends = { f1: e.friends.f1, f2: e.friends.f2, f4: { name: '라', online: false } }; e.onUpdate();
    r.none = e.rows().length === 1 && e.rows()[0].textContent === '지금 초대할 수 있는 친구가 없어요';
    e.friends = { f4: e.friends.f4 }; e.onUpdate(); r.offline = e.rows()[0].textContent === '지금 온라인인 친구가 없어요'; e.friends = FR();
    /* 창을 다시 열면 명함 값으로 */
    e.els.roomInvitePickClose.fire('click'); e.open(); r.reopened = e.btnBy('나')?.disabled === false;
    return r;
  };
  const R = await run();
  chk(R.gone, '★ 받기를 끈 친구(false) — 목록에서 뺀다');
  chk(R.none && R.offline, '  온라인인 친구가 모두 껐으면 «지금 초대할 수 있는 친구가 없어요» · 온라인이 아예 없으면 «지금 온라인인 친구가 없어요»');
  chk(R.open, '★ 받는 친구 · 모르는 친구(필드 없음)는 그대로 보이고 누를 수 있다');
  chk(R.refused, '보냈더니 ROOM_INVITE_OFF — 오류 번호 없이 안내하고 그 친구를 뺀다');
  chk(R.kept, '  목록이 다시 그려져도 빠진 채 · 다른 친구는 그대로');
  chk(R.reopened, '  창을 다시 열면 명함 값으로 다시 본다');
  for(const [from, to, key, nm] of [
    ['friends[id].acceptsRoomInvites !== false', 'friends[id].acceptsRoomInvites', 'open', '모름을 안 받음으로 치면'],
    ['friends[id].acceptsRoomInvites !== false &&', '', 'gone', '명함 값을 안 보면'],
    ["  [INVITE_OFF_CODE]: '상대가 지금 방 초대를 받지 않아요',\n", '', 'refused', '안내 문구가 없으면(오류 번호로 뜸)'],
    [' st.off.add(fid);', ' ;', 'kept', '거절을 기억하지 않으면'],
  ]){ const m = MOD.replace(from, to); chk(m !== MOD && !(await run(m))[key], '  mutation test: ' + nm + ' 빨강'); }
  /* «이 사람 초대 안 받기» → 진짜 초대 포트가 서버에 roomInviteClear 를 보낸다(서버는 받아 둔 초대를 지우지 않는다) */
  const RT = { exports: {} }; new Function('window', 'module', read('room-invite-rt.js'))({ TwRtHub: { store: { onMessage(){} } } }, RT);
  const out = [], rt = RT.exports.createRoomInviteRt({ hub: { onMessage(){}, send: (m) => out.push(m), request: async () => null, isReady: () => true } });
  const e = mkEnv(); e.recv = true; e.mk(); e.subs[0].cb({ uA0000001: { ts: e.now, fromName: '가', roomCode: 'RA' } });
  await e.popup().children[0].querySelector('[data-a="block"]').onclick(); await flush();
  e.cleared.forEach(c => rt.clear(c[1]));
  chk(JSON.stringify(out) === JSON.stringify([{ t: 'roomInviteClear', from: 'uA0000001' }]), '★ 막으면 roomInviteClear { from } 를 한 번 보낸다');
});

await sec('── 10. 창 닫기 — Esc · 뒤 창의 끌기 영역', async () => {
  const esc = (mod) => {
    const e = mkEnv({ friends: { f1: { name: '가', online: true } } }, mod); e.mk();
    const w = e.esc[0]; if(!w || e.esc.length !== 1) return false;
    const before = w.isOpen(); e.open(); const opened = w.isOpen(); w.close();
    return w.el === e.els.roomInvitePickOverlay && !before && opened && !w.isOpen() && e.closes.join() === 'invite';
  };
  chk(esc(), '★ Esc 스택에 한 번 태운다 — 열렸을 때만 열림 · 닫으면 ✕ 와 같은 닫기(친구 목록 놓기)');
  const noEsc = MOD.replace("  escRegisterWindow({ key: 'roomInvitePick'", "  void ({ key: 'roomInvitePick'");
  chk(noEsc !== MOD && !esc(noEsc), '  mutation test: 태우지 않으면 빨강');
  /* 끌기 영역은 z-index 가 아니라 html 차례로 쌓인다 — 뒤에 오는 no-drag 만 앞의 drag 를 덮는다 */
  const clickable = (html) => {
    const css = (sel) => { const m = new RegExp('^\\s*' + sel.replace(/[.#]/g, '\\$&') + '\\{([^}]*)\\}', 'm').exec(html); return m ? m[1] : ''; };
    const at = (id) => html.indexOf('<div id="' + id + '"');
    const over = ['launcher', 'inviteOverlay'].every((id) => at(id) > 0 && at('roomInvitePickOverlay') > at(id));
    return /-webkit-app-region:drag/.test(css('body.desktop.config #inviteModal h2')) && /-webkit-app-region:no-drag/.test(css('#roomInvitePickWin')) && over;
  };
  chk(clickable(HTML), '★ 친구 초대 창은 no-drag 이고 런처 · 방 창보다 html 뒤에 있다 — 방 창 제목줄과 겹쳐도 ✕ 가 눌린다');
  const noRule = HTML.replace('#roomInvitePickWin{-webkit-app-region:no-drag;}', '');
  chk(noRule !== HTML && !clickable(noRule), '  mutation test: no-drag 를 빼면 빨강');
  const a = HTML.indexOf('<div id="roomInvitePickOverlay"'), b = HTML.indexOf('<div id="secretRemOverlay"'), i = HTML.indexOf('<div id="inviteOverlay"');
  chk(a > i && b > a && !clickable(HTML.slice(0, i) + HTML.slice(a, b) + HTML.slice(i, a) + HTML.slice(b)), '  mutation test: 방 창 앞으로 옮기면 빨강');
});

say(fail ? ('✗ ' + fail + '건 어긋남 · 통과 ' + pass) : ('✅ 전부 통과 ' + pass));
console.log(pass + ' · ' + fail);
done = true;
process.exit(fail ? 1 : 0);
})();
/* 기다리던 약속이 영영 안 풀려 이벤트 고리가 비면 node 는 0 으로 조용히 끝난다 — 판정 줄 없이 끝나면 빨강 */
process.on('exit', () => { if(!done){ console.log('  ✗ 끝까지 못 돌았다 — 기다리던 응답이 오지 않았다\n' + pass + ' · ' + (fail + 1)); process.exitCode = 1; } });
