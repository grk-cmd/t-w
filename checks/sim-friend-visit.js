/* sim-friend-visit.js — 🏠 친구 방에 놀러 가기 (friend-visit.js · app.js 배선 · html)
   실행:  node sim-friend-visit.js   (러너 스테이징 또는 저장소 루트에서)
   ★ 왜 이 검사가 있는가 — 누르기 한 번에 지금 방에서 나가 다른 방으로 옮겨진다. 묻지 않고 가거나, 같은 방인데 나갔다 들어오거나,
     창을 띄운 사이 친구가 떠난 옛 코드로 가면 안 된다. 시크릿룸은 코드가 안 보이니 누를 칸도 없어야 한다.
   ・1절: 판정 · 창 — 가짜 DOM 위에서 실제로 돌린다(묻기 · 같은 방 · 코드 없음 · 취소 · 놀러 가기 · 그 사이 나감 · 나가고 이동)
   ・2절: html 순서(friend-visit.js 를 app.js 앞에 · 없으면 조용히 꺼진다) */
'use strict';
globalThis.TwPersonName = require([__dirname, process.cwd()].flatMap(d => ['person-name.js', 'parts/shared/person-name.js', 'app/parts/shared/person-name.js'].map(p => require('path').join(d, p))).find(p => require('fs').existsSync(p)));   // 🏷️ 모듈이 부르는 이름 그리기(이름 없음 → «이름 없음») — 진짜 파일
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
/* 📩 수령함 · 💝 선물함 · 👥 마이홈 친구 목록은 parts/myhome/myhome-inbox.js 로 옮겼다(앱 FSD 15번) — 렌더러 쪽 한 벌 = app.js + 그 파일.
   ⚠️ 그 파일이 없으면 «못 찾음» 으로 멈춘다 — app.js 만 보고 빨개지거나 초록인 척하지 않게. */
const MOD = read('friend-visit.js'), HTML = read('desk-companion-prototype.html');
if (!MOD || !HTML) { say('  ? 원본 못 찾음 — friend-visit.js · desk-companion-prototype.html'); process.exit(2); }

say('── 1. 판정 · 창 (실행)');
const win = {};
new Function('window', 'module', MOD)(win, undefined);
const V = win.TwFriendVisit;
chk(!!V && typeof V.createFriendVisit === 'function', '싣기만 하면 window.TwFriendVisit');
chk(V.decide('', 'WORK-AAAA') === 'none' && V.decide('PLAY-MFEG', 'PLAY-MFEG') === 'same' && V.decide('PLAY-MFEG', null) === 'ask' && V.decide('PLAY-MFEG', 'WORK-AB12') === 'ask',
  '판정 — 코드 없음 · 같은 방 · 방 밖 · 다른 방');

/* 가짜 DOM — 창 하나를 만들고 버튼을 누를 수 있을 만큼만 */
function mkEl(){
  const el = { style:{}, attrs:{}, children:[], className:'', innerHTML:'', removed:false, onclick:null, _keys:[],
    setAttribute(k, v){ this.attrs[k] = v; }, appendChild(c){ this.children.push(c); },
    remove(){ this.removed = true; }, addEventListener(t, f){ if(t === 'keydown') this._keys.push(f); },
    focus(){ env.focused = this; } };
  el.querySelector = (q) => { const k = (q.match(/data-a="(\w+)"/) || [])[1]; if(!k) return null; el._btn = el._btn || {}; return el._btn[k] = el._btn[k] || Object.assign(mkEl(), { k }); };
  return el;
}
const env = { notes:[], leaveThrows:false, toasts:[], started:[], left:0, focused:null, body:mkEl(), friend:null, my:null, inRoom:false, refreshed:[], onRefresh:null };
const document = { createElement: () => mkEl(), body: env.body };
const esc = (s) => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const tag = (f) => (f && f.room && String(f.room).indexOf('SCRT-') !== 0) ? String(f.room) : '';
const NAVF = {}; const navStub = { NAV: { FRIEND_VISIT: 'friendVisit' }, on: (k, fn) => { NAVF[k] = fn; } };
const FV = V.createFriendVisit({ document, escHtml: esc, toast: (m) => env.toasts.push(m), twNav: navStub, notifyError: (c) => env.notes.push(c),
  getFriend: () => env.friend, refreshFriend: async (fid) => { env.refreshed.push(fid); if(env.onRefresh) env.onRefresh(); }, roomTagOf: tag, friendInRoom: (f) => !!(f && f.inRoom), isSecretCode: (c) => !!c && String(c).indexOf('SCRT-') === 0, myRoom: () => env.my, inRoom: () => env.inRoom,
  leaveRoom: async () => { env.left++; if(env.leaveThrows) throw new Error('leave'); env.inRoom = false; env.my = null; }, startRoom: (c) => env.started.push(c),
  channelName: (c) => /^PLAY-/.test(c) ? '투게더룸' : /^WORK-/.test(c) ? '워킹룸' : '' });
const lastBox = () => { const ov = env.body.children[env.body.children.length - 1]; return ov && ov.children[0]; };
const tick = () => new Promise(r => setTimeout(r, 0));

(async () => {
  env.friend = { name:'도굴<꾼>', room:'PLAY-MFEG' };
  FV.ask('f1');
  let ov = env.body.children[0], box = lastBox();
  chk(!!box && ov.className === 'app-popup-ov' && /pointer-events:none/.test(ov.style.cssText) && /pointer-events:auto/.test(box.style.cssText),
    '★ 창 — app-popup-ov 껍데기는 클릭 통과(none) · 상자만 받는다(초대 창과 같은 배관)');
  chk(/님이 있는 룸에 놀러 갈까요\?/.test(box.innerHTML) && /도굴&#60;꾼&#62;/.test(box.innerHTML) && /PLAY-MFEG/.test(box.innerHTML) && /투게더룸/.test(box.innerHTML),
    '★ 문구 «○○ 님이 있는 룸에 놀러 갈까요?» · 이름은 이스케이프 · 코드 · 채널 이름');
  chk(!/나가고 이동해요/.test(box.innerHTML), '  방 밖이면 «나가고 이동» 줄 없음');
  chk(env.focused && env.focused.k === 'no', '★ 기본 포커스는 [취소] — Enter 한 번에 방이 바뀌지 않게');
  chk(env.started.length === 0, '★ 묻기만 하고 아직 안 간다');
  box._btn.no.onclick();
  chk(ov.removed && env.started.length === 0, '[취소] — 창만 닫고 안 간다');

  FV.ask('f1'); ov = env.body.children[env.body.children.length - 1]; box = lastBox();
  box._keys.forEach(f => f({ key:'Escape', preventDefault(){}, stopPropagation(){} }));
  chk(ov.removed && env.started.length === 0, 'Esc — 취소와 같다');

  FV.ask('f1'); box = lastBox(); box._btn.ok.onclick(); await tick();
  chk(env.started.join() === 'PLAY-MFEG' && env.left === 0, '★ [놀러 가기] — 방 밖이면 바로 그 코드로 들어간다');

  env.started = []; env.my = 'WORK-AB12'; env.inRoom = true;
  FV.ask('f1'); box = lastBox();
  chk(/WORK-AB12/.test(box.innerHTML) && /나가고 이동해요/.test(box.innerHTML), '★ 다른 방에 있으면 «지금 있는 방(…)에서 나가고 이동해요»');
  box._btn.ok.onclick(); await tick();
  chk(env.left === 1 && env.started.join() === 'PLAY-MFEG' && env.notes.length === 0, '★ 나간 뒤(doLeaveRoom) 들어간다 — 초대 수락과 같은 순서');
  env.started = []; env.left = 0; env.my = 'WORK-AB12'; env.inRoom = true; env.leaveThrows = true;
  FV.ask('f1'); box = lastBox(); box._btn.ok.onclick(); await tick(); await tick();
  chk(env.notes.join() === 'E-ROOM-11' && env.started.length === 0 && env.body.children[env.body.children.length - 1].removed, '★ 나가기가 던지면 — E-ROOM-11 을 한 번 띄우고 새 방에 들어가지 않는다(확인창은 닫힘 · 다시 누르면 됨)');
  env.leaveThrows = false; env.notes = []; env.left = 0;
  FV.ask('f1'); box = lastBox(); box._btn.ok.onclick(); await tick(); await tick();
  chk(env.left === 1 && env.started.join() === 'PLAY-MFEG' && env.notes.length === 0, '  다시 누르면(이번엔 나가짐) 그 방으로 간다');
  env.started = [];
  { /* mutation test — 멈추지 않고 입장하면 위 ★ 가 빨강 */
    const w4 = {}; new Function('window', 'module', MOD.replace("catch(e){ deps.notifyError('E-ROOM-11', e); return; }", "catch(e){ deps.notifyError('E-ROOM-11', e); }"))(w4, undefined);
    const st4 = [];
    const F4 = w4.TwFriendVisit.createFriendVisit({ document, escHtml: esc, toast: () => {}, twNav: { NAV: {}, on(){} }, notifyError: () => {}, getFriend: () => ({ name:'x', room:'PLAY-MFEG' }),
      refreshFriend: async () => {}, roomTagOf: tag, friendInRoom: () => true, isSecretCode: () => false, myRoom: () => 'WORK-AB12', inRoom: () => true, leaveRoom: async () => { throw new Error('leave'); }, startRoom: (c) => st4.push(c), channelName: () => '' });
    F4.ask('f1'); lastBox()._btn.ok.onclick(); await tick(); await tick();
    chk(st4.length === 1 && MOD.includes("catch(e){ deps.notifyError('E-ROOM-11', e); return; }"), '  mutation test — 멈추지 않고 입장하면 그 방으로 들어가서 위 ★ 가 빨강');
  }
  env.leaveThrows = false; env.notes = []; env.my = null; env.inRoom = false;
  { /* mutation test — 나가기 실패를 다시 삼키면 번호가 안 뜬다 */
    const w3 = {}; new Function('window', 'module', MOD.replace("catch(e){ deps.notifyError('E-ROOM-11', e); return; }", 'catch(_){}'))(w3, undefined);
    const n3 = [];
    const F3 = w3.TwFriendVisit.createFriendVisit({ document, escHtml: esc, toast: () => {}, twNav: { NAV: {}, on(){} }, notifyError: (c) => n3.push(c), getFriend: () => ({ name:'x', room:'PLAY-MFEG' }),
      refreshFriend: async () => {}, roomTagOf: tag, friendInRoom: () => true, isSecretCode: () => false, myRoom: () => 'WORK-AB12', inRoom: () => true, leaveRoom: async () => { throw new Error('leave'); }, startRoom: () => {}, channelName: () => '' });
    F3.ask('f1'); lastBox()._btn.ok.onclick(); await tick(); await tick();
    chk(n3.length === 0, '  mutation test — 나가기 실패를 삼키면 번호가 안 떠서 위 ★ 가 빨강');
  }

  env.started = []; env.left = 0; env.my = 'PLAY-MFEG'; env.inRoom = true; env.toasts = [];
  const n0 = env.body.children.length; FV.ask('f1');
  chk(env.body.children.length === n0 && /이미 .* 같은 방/.test(env.toasts[0] || '') && env.started.length === 0, '★ 같은 방이면 창 없이 알림만');

  env.my = null; env.inRoom = false; env.toasts = [];
  FV.ask('f1'); box = lastBox();
  env.friend = { name:'도굴꾼', room:'WORK-ZZZZ' };   // 창을 띄운 사이 다른 방으로 옮겼다
  box._btn.ok.onclick(); await tick();
  chk(env.started.length === 0 && /방을 나갔어요/.test(env.toasts[0] || ''), '★ 창을 띄운 사이 친구가 옮기거나 나갔으면 — 옛 코드로 안 가고 알림만');

  env.started = []; env.toasts = []; env.refreshed = [];
  env.friend = { name:'도굴꾼', room:'PLAY-MFEG' };
  FV.ask('f1'); box = lastBox();
  env.onRefresh = () => { env.friend = { name:'도굴꾼', room:null }; };   // 목록이 닫혀 있어 몰랐는데 — 누를 때 읽어 보니 나갔다
  box._btn.ok.onclick(); await tick();
  chk(env.refreshed.join() === 'f1' && env.started.length === 0 && /방을 나갔어요/.test(env.toasts[0] || ''), '★ [놀러 가기] 를 누를 때 그 친구의 접속 상태만 한 번 읽고 판정한다(목록이 닫혀 있으면 안 듣고 있다)');
  env.onRefresh = () => { throw new Error('offline'); }; env.toasts = [];
  env.friend = { name:'도굴꾼', room:'PLAY-MFEG' };
  FV.ask('f1'); box = lastBox(); box._btn.ok.onclick(); await tick();
  chk(env.started.join() === 'PLAY-MFEG', '  읽기가 실패하면 지난 값으로 간다');
  env.onRefresh = null; env.started = [];

  env.friend = { name:'비밀', room:'SCRT-ABCD' }; env.toasts = [];
  const n1 = env.body.children.length; FV.ask('f1');
  chk(env.body.children.length === n1 && env.started.length === 0, '시크릿룸 코드는 묻지도 가지도 않는다');

  /* 🔔 받은 초대 줄에서 열 때 — ask(fid, { code, name }) */
  env.friend = { name:'비밀', room:null, inRoom:true }; env.toasts = []; env.started = [];
  FV.ask('f1', { code:'SCRT-ABCD', name:'비밀' }); box = lastBox();
  chk(!!box && /SCRT-ABCD/.test(box.innerHTML) && env.toasts.length === 0, '★ 시크릿룸 초대 줄 — 친구가 방에 있으면 초대에 실린 코드로 묻는다(«방을 나갔어요» 로 잘못 읽지 않게)');
  box._btn.ok.onclick(); await tick();
  chk(env.started.join() === 'SCRT-ABCD', '  [놀러 가기] — 그 시크릿룸으로');
  env.friend = { name:'비밀', room:null, inRoom:false }; env.toasts = []; env.started = [];
  const n2 = env.body.children.length; FV.ask('f1', { code:'SCRT-ABCD', name:'비밀' });
  chk(env.body.children.length === n2 && /방을 나갔어요/.test(env.toasts[0] || ''), '  친구가 방에 없으면 «방을 나갔어요»');
  env.friend = { name:'바뀜', room:'PLAY-MFEG', inRoom:true }; env.started = [];
  FV.ask('f1', { code:'PLAY-OLD1', name:'바뀜' }); box = lastBox();
  chk(/PLAY-MFEG/.test(box.innerHTML) && !/PLAY-OLD1/.test(box.innerHTML), '  보이는 코드가 있으면 초대의 옛 코드가 아니라 지금 방으로');
  box._btn.no.onclick();
  env.friend = null; env.toasts = [];
  const n3 = env.body.children.length; FV.ask('f9', { code:'PLAY-MFEG', name:'모르는<이>' });
  chk(env.body.children.length === n3 && env.toasts[0] === '모르는<이> 님은 친구 목록에 없어요', '★ 친구가 아니면(목록에 없음) 그렇게 알린다 — «친구 님이 방을 나갔어요» 대신');
  /* 🧭 창 열기 통로로 부탁받으면 — 그 친구 접속 상태를 먼저 읽고 묻는다 */
  env.friend = { name:'통로', room:null, inRoom:false }; env.toasts = []; env.refreshed = [];
  env.onRefresh = () => { env.friend = { name:'통로', room:'PLAY-NAV1', inRoom:true }; };
  await NAVF.friendVisit('f7', { code:'PLAY-OLD9', name:'통로' }); box = lastBox();
  chk(typeof NAVF.friendVisit === 'function' && env.refreshed.join() === 'f7' && /PLAY-NAV1/.test(box.innerHTML), '★ 🔔 초대 줄(창 열기 통로 FRIEND_VISIT) — 접속 상태를 먼저 한 번 읽고 지금 방으로 묻는다');
  box._btn.no.onclick(); env.onRefresh = null;
  { /* mutation test — 시크릿룸 초대 코드를 안 쓰면 «방을 나갔어요» */
    const w2 = {}; new Function('window', 'module', MOD.replace(/    return \(deps\.isSecretCode\(ic\)[^\n]*\n/, "    return '';\n"))(w2, undefined);
    const env2 = { toasts: [] };
    const F2 = w2.TwFriendVisit.createFriendVisit({ document, escHtml: esc, toast: (m) => env2.toasts.push(m), twNav: { NAV: {}, on(){} }, getFriend: () => ({ name:'비밀', room:null, inRoom:true }),
      refreshFriend: async () => {}, roomTagOf: tag, friendInRoom: (f) => !!(f && f.inRoom), isSecretCode: (c) => !!c && String(c).indexOf('SCRT-') === 0, myRoom: () => null, inRoom: () => false, leaveRoom: async () => {}, startRoom: () => {}, channelName: () => '' });
    F2.ask('f1', { code:'SCRT-ABCD', name:'비밀' });
    chk(/방을 나갔어요/.test(env2.toasts[0] || ''), '  mutation test — 시크릿룸 초대 코드를 안 쓰면 «방을 나갔어요» 로 빨강');
  }

  say('── 2. html');
  const iMod = HTML.indexOf('parts/room/friend-visit.js'), iApp = HTML.indexOf('parts/app.js"');
  chk(iMod > 0 && iApp > iMod, 'friend-visit.js 를 app.js 보다 먼저 싣는다');

  say('\n' + (fail ? '✗ 통과 ' + pass + ' · 실패 ' + fail : '전부 통과 ✅ ' + pass + ' — 묻고 가고, 같은 방 · 떠난 방은 안 간다'));
  process.exit(fail ? 1 : 0);
})();
