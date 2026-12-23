/* sim-chat-notice.js — 📢 시크릿룸 공지(#공지 탭 · 고정 한 줄) — chat/chat-notice.js · chat-notice-api.js(서버 provider) · 연결
   [무엇을 지키나] 시크릿룸 방장이 #공지 탭에서 공지를 쓰고 · 고치고 · 지우고 · 하나를 📌 고정하면, 모든 채팅 탭 위에 한 줄로 뜬다.
     공지는 채팅 말풍선 · 기록으로 안 나가고, 방장만 쓰며, 남이 쓴 글이라 HTML 로 안 읽힌다.
   ・1절: 순수 규칙 — list(정렬 · 잘못된 줄) · pinnedOf · cleanText(경계 300) · timeText
   ・2절: 화면 조각 — 글은 escHtml 을 거친다 · 방장에게만 단추 · 고치는 줄 · 지울지 묻는 줄 · 빈 안내
   ・3절: 컨트롤러(진짜 모듈 · 가짜 DOM · 진짜 room-state) — 시크릿룸 아니면 없음 · 구독 · 열기 · 쓰기(채팅으로 안 나감) · 참여자는 못 씀 · 고치기 · 지우기 · 고정 · 고정 줄
   ・4절: 서버 provider(진짜 chat-notice-api.js · 가짜 api 통로 · 가짜 realtime) — 요청 모양(경로 · 메서드 · 본문) · 서버 모양 → 화면 모양 ·
     realtime roomNotices(그 방만 · resync) · 늦은 답 버림 · 실패 → null 뒤 구독 끝 · 오류 code → 안내 말 · requestId(닿지 못했을 때만 같은 번호)
   ・5절: 연결 — html · smoke · app.js(서버 provider) · server-features(켜짐) · rt-hub 알림 종류 · 서버 endpoint 목록 · 채팅 모듈 · 에러 번호
   ・6절: mutation test
   [실행] node checks/run.js sim-chat-notice */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, 'apps/desktop/app/parts/' + f, 'apps/desktop/app/' + f, path.basename(f)]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const SRC = {
  mod: read('chat/chat-notice.js'), net: read('chat/chat-notice-api.js'), safe: read('shared/safe-html.js'), state: read('room/room-state.js'),
  chatui: read('chat/chat-ui.js'), lock: read('chat/chat-lock.js'), app: read('app.js'), html: read('desk-companion-prototype.html'),
  fi: read('firebase-init.js'), codes: read('shared/error-codes.js'), feat: read('shared/server-features.js'), hub: read('realtime/rt-hub.js'),
  smoke: read('smoke.js'), routes: (() => { for (const c of ['server-routes.json', 'checks/server-routes.json', path.join(__dirname, 'server-routes.json')]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; })(),
  reqid: read('shared/request-id.js'), errs: read('shared/api-errors.js'),
};
for (const k of Object.keys(SRC)) if (SRC[k] == null) { say('  ? 원본 못 찾음 — ' + k); process.exit(2); }

const loadWin = (src, win) => { new Function('window', 'module', src)(win, undefined); return win; };
const SH = loadWin(SRC.safe, {}).TwSafeHtml;
const RS = loadWin(SRC.state, { _roomMetaCache: null }).TwRoomState;
const tick = () => new Promise((res) => setImmediate(res));

/* 가짜 DOM — 컨트롤러가 쓰는 것만 */
function mkEl(){
  const cls = new Set();
  const el = { innerHTML: '', textContent: '', title: '', value: '', _l: {}, focused: 0, style: { setProperty(){} },
    classList: { toggle(c, on){ (on === undefined ? !cls.has(c) : on) ? cls.add(c) : cls.delete(c); }, contains: (c) => cls.has(c) },
    addEventListener(t, fn){ (el._l[t] = el._l[t] || []).push(fn); }, querySelector: () => el._q || null, focus(){ el.focused++; }, select(){} };
  return el;
}
function mkDoc(){ const els = {}; ['chatNotices', 'chatPin', 'chatWindow', 'chatInput'].forEach((id) => { els[id] = mkEl(); }); return { els, getElementById: (id) => els[id] || null }; }

function mkCtl(src, o){
  o = o || {};
  const doc = mkDoc(), calls = [], toasts = [], errors = [], changes = { n: 0 };
  const win = { _roomMetaCache: o.meta === undefined ? { host: 'ME' } : o.meta };
  let cb = null, unsubs = 0, subs = 0;
  const provider = {
    subscribe: (room, f) => { subs++; calls.push(['sub', room]); cb = f; return () => { unsubs++; }; },
    add: async (room, t) => { calls.push(['add', room, t]); return o.addRes || { ok: true, id: 'n1' }; },
    edit: async (room, id, t) => { calls.push(['edit', room, id, t]); return o.fail ? { ok: false } : { ok: true }; },
    remove: async (room, id) => { calls.push(['remove', room, id]); return o.fail ? { ok: false } : { ok: true }; },
    pin: async (room, id, on) => { calls.push(['pin', room, id, on]); return o.fail ? { ok: false } : { ok: true }; },
  };
  const M = loadWin(src, win).TwChatNotice;
  const cur = { room: o.room === undefined ? 'SCRT-AB12' : o.room };
  const c = M.createChatNotice({ document: doc, escHtml: SH.text, toast: (m) => toasts.push(m), getMyUserId: () => 'ME', roomCode: () => cur.room, roomState: RS, provider, notifyError: (code) => errors.push(code), apiErrors: { notify: (e) => errors.push('COMMON:' + (e && e.code)) }, enabled: () => true });
  c.onChange(() => { changes.n++; });
  return { c, M, doc, calls, toasts, errors, changes, push: (raw) => cb(raw === null ? null : toItems(raw)), setRoom: (r) => { cur.room = r; }, calls2: calls, counts: () => ({ subs, unsubs }), win };
}
const NOW = new Date(2026, 10, 13, 9, 5).getTime();
/* 보기 쉬운 표 { id: { text, ts, pin? } } → provider 가 주는 목록 [{ id, text, ts, pin }] */
const toItems = (o) => Object.keys(o).map((id) => ({ id, text: o[id].text, ts: o[id].ts, pin: o[id].pin === true }));
const RAW = { n1: { text: '첫 공지', ts: 100 }, n2: { text: '둘째 <b>공지</b>', ts: 300 }, n3: { text: '셋째', ts: 200, pin: true } };

async function judge(src, extra){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  try {
    const M = loadWin(src, {}).TwChatNotice;
    /* 1절 */
    const L = M.list([{ id: 'a', text: '가', ts: 10 }, { id: 'b', text: '나', ts: 30 }, { id: 'c', text: '다', ts: 20, pin: true }, { text: '아이디 없음', ts: 99 }, { id: 'd', ts: 5 }, { id: 'e', text: '   ', ts: 5 }, { id: 'f', text: 'z'.repeat(400), ts: 1 }, null, 'x']);
    t(L.map((x) => x.id).join() === 'c,b,a,f', 'list — 고정이 맨 위 · 새 글이 먼저 · id 없는 줄 · 글 없는 줄 · 빈 글 · 줄이 아닌 값은 버린다');
    t(L[3].text.length === 300, '  300자를 넘는 글은 잘라 읽는다');
    t(M.list(null).length === 0 && M.list('x').length === 0 && M.list({ n1: { text: 'a', ts: 1 } }).length === 0 && M.list([]).length === 0, '  null · 글자 · 옛 자리 표(객체) → 빈 목록');
    t(M.pinnedOf(M.list([{ id: 'a', text: 'a', ts: 5, pin: true }, { id: 'b', text: 'b', ts: 9, pin: true }])).id === 'b' && M.pinnedOf(M.list([{ id: 'a', text: 'a', ts: 5 }])) === null && M.pinnedOf([]) === null, 'pinnedOf — 둘 이상이면 가장 새 것 · 없으면 null');
    t(M.cleanText('').err && M.cleanText('   \n ').err && M.cleanText(null).err, 'cleanText — 빈 글 · 공백뿐 · null 은 안내');
    t(M.cleanText(' 가\n 나   다 ').text === '가 나 다', '  줄바꿈 · 연속 공백은 한 칸 · 앞뒤 공백 뗌');
    t(M.cleanText('a'.repeat(300)).text.length === 300 && M.cleanText('a'.repeat(301)).err, '  경계 — 300자는 되고 301자는 안내');
    t(M.timeText(NOW) === '11.13 09:05' && M.timeText(0) === '' && M.timeText(NaN) === '', 'timeText — 11.13 09:05 · 없으면 빈 글');

    /* 2절 */
    const esc = SH.text;
    const h1 = M.listHtml(M.list([{ id: 'n1', text: '<img src=x onerror=alert(1)>', ts: 5 }]), { host: true, editId: null, delId: null }, esc);
    t(!/<img/.test(h1) && /&lt;img/.test(h1), '화면 조각 — 남이 쓴 글은 HTML 로 안 읽힌다(escHtml)');
    const hh = M.listHtml(M.list(toItems(RAW)), { host: true, editId: null, delId: null }, esc), hg = M.listHtml(M.list(toItems(RAW)), { host: false, editId: null, delId: null }, esc);
    t(/data-act="pin"/.test(hh) && /data-act="edit"/.test(hh) && /data-act="del"/.test(hh) && !/data-act=/.test(hg), '  방장에게만 📌 · ✎ · 🗑 단추 — 참여자는 읽기만');
    t(/class="cn-item pin"/.test(hh) && (hh.match(/cn-pinmark/g) || []).length === 1, '  고정한 공지에만 📌 표시');
    const he = M.listHtml(M.list(toItems(RAW)), { host: true, editId: 'n2', delId: null }, esc);
    t(/class="cn-edit-in"[^>]*value="둘째 &lt;b&gt;공지&lt;\/b&gt;"/.test(he) && /data-act="save"/.test(he), '  고치는 줄 — 입력칸에 글(escape) · [저장] [취소]');
    const hd = M.listHtml(M.list(toItems(RAW)), { host: true, editId: null, delId: 'n1' }, esc);
    t(/삭제할까요/.test(hd) && /data-act="delok"/.test(hd), '  지울지 묻는 줄 — [삭제] [취소] 가 그 칸 안에');
    t(/아직 공지가 없어요/.test(M.listHtml([], { host: false }, esc)) && /Enter/.test(M.listHtml([], { host: true }, esc)) && !/Enter/.test(M.listHtml([], { host: false }, esc)), '  빈 안내 — 방장에게만 «쓰는 법»');

    /* 3절 */
    let k = mkCtl(src, { room: 'WORK-AB12' });
    k.c.start();
    t(!k.c.available() && k.counts().subs === 0 && !k.doc.els.chatWindow.classList.contains('notice-mode'), '컨트롤러 — 시크릿룸이 아니면 구독도 탭도 없다');
    k.c.open();
    t(!k.c.isActive(), '  열려 해도 안 열린다');
    k = mkCtl(src);
    k.c.start(); k.push(RAW);
    t(k.c.available() && k.counts().subs === 1 && k.c.count() === 3 && k.changes.n >= 1, '시크릿룸 — 구독하고 공지 3개를 받는다(탭 줄 다시 그리기 알림)');
    t(k.doc.els.chatPin.classList.contains('on') && /셋째/.test(k.doc.els.chatPin.innerHTML), '  고정한 공지가 위 한 줄에 뜬다');
    k.c.open();
    t(k.c.isActive() && k.doc.els.chatWindow.classList.contains('notice-mode') && /첫 공지/.test(k.doc.els.chatNotices.innerHTML) && !k.doc.els.chatPin.classList.contains('on'), '  #공지 탭을 열면 목록이 보이고 위 줄은 숨는다');
    t(/방장|Enter/.test(k.c.hint()) && /Enter/.test(k.c.hint()), '  입력칸 안내문 — 방장은 «공지 쓰기»');
    const inp = mkEl(); inp.value = ' 오늘 \n 8시  모임 ';
    t(k.c.submit(inp) === true && inp.value === '', '쓰기 — 공지로 처리하고(채팅으로 안 나감) 입력칸을 비운다');
    await tick();
    t(JSON.stringify(k.calls.filter((x) => x[0] === 'add')) === JSON.stringify([['add', 'SCRT-AB12', '오늘 8시 모임']]), '  다듬은 글을 서버에 올린다');
    const inp2 = mkEl(); inp2.value = '   ';
    t(k.c.submit(inp2) === true && k.calls.filter((x) => x[0] === 'add').length === 1, '  빈 글은 올리지 않고 그래도 채팅으로도 안 나간다');
    const kf = mkCtl(src, { addRes: { ok: false, reason: '공지는 20개까지예요' } });
    kf.c.start(); kf.c.open();
    const inp3 = mkEl(); inp3.value = '넘침';
    kf.c.submit(inp3); await tick(); await tick();
    t(inp3.value === '넘침' && kf.toasts.join() === '공지는 20개까지예요' && kf.errors.length === 0, '  꽉 찼으면 친 글을 돌려주고 안내(에러 번호 없이)');
    const kn = mkCtl(src, { addRes: { ok: false } });
    kn.c.start(); kn.c.open();
    const inp4 = mkEl(); inp4.value = '실패'; kn.c.submit(inp4); await tick(); await tick();
    t(inp4.value === '실패' && kn.errors.join() === 'E-CHAT-06', '  못 올리면 친 글을 돌려주고 E-CHAT-06');
    /* 고치기 · 지우기 · 고정 */
    k.calls.length = 0;
    k.c.act('pin', 'n1'); await tick();
    t(JSON.stringify(k.calls) === JSON.stringify([['pin', 'SCRT-AB12', 'n1', true]]), '고정 — n1 하나만 고정해 달라고 한다(옛 고정은 서버가 푼다)');
    k.calls.length = 0; k.c.act('pin', 'n3'); await tick();
    t(JSON.stringify(k.calls) === JSON.stringify([['pin', 'SCRT-AB12', 'n3', false]]), '  고정한 것을 다시 누르면 푼다');
    k.c.act('edit', 'n2');
    t(/cn-edit-in/.test(k.doc.els.chatNotices.innerHTML), '고치기 — 그 칸이 입력칸으로');
    k.doc.els.chatNotices._q = { value: '  고친   글 ', focus(){}, select(){} };
    k.calls.length = 0; k.c.act('save', 'n2'); await tick();
    t(JSON.stringify(k.calls) === JSON.stringify([['edit', 'SCRT-AB12', 'n2', '고친 글']]), '  [저장] — 다듬은 글로 고친다');
    k.c.act('del', 'n1');
    t(/삭제할까요/.test(k.doc.els.chatNotices.innerHTML) && k.calls.filter((x) => x[0] === 'remove').length === 0, '지우기 — 바로 안 지우고 그 칸에서 한 번 묻는다');
    k.c.act('cancel', 'n1');
    t(!/삭제할까요/.test(k.doc.els.chatNotices.innerHTML), '  [취소] 하면 돌아간다');
    k.c.act('del', 'n1'); k.calls.length = 0; k.c.act('delok', 'n1'); await tick();
    t(JSON.stringify(k.calls) === JSON.stringify([['remove', 'SCRT-AB12', 'n1']]), '  [삭제] — 지운다');
    /* 참여자 */
    const kg = mkCtl(src, { meta: { host: 'SOMEONE' } });
    kg.c.start(); kg.push(RAW); kg.c.open();
    t(!/data-act=/.test(kg.doc.els.chatNotices.innerHTML), '참여자 — 목록에 단추가 없다');
    const ig = mkEl(); ig.value = '몰래 씀';
    t(kg.c.submit(ig) === true && kg.toasts.join() === '방장만 공지를 쓸 수 있어요' && kg.calls.filter((x) => x[0] === 'add').length === 0 && ig.value === '몰래 씀', '  쓰기는 안내만 · 서버에 안 올린다 · 친 글은 그대로');
    kg.c.act('pin', 'n1'); kg.c.act('del', 'n1'); kg.c.act('edit', 'n1'); await tick();
    t(kg.calls.filter((x) => x[0] !== 'sub').length === 0, '  고정 · 지우기 · 고치기를 직접 불러도 서버에 안 간다');
    /* 닫기 · 멈추기 */
    k.c.close();
    t(!k.c.isActive() && !k.doc.els.chatWindow.classList.contains('notice-mode') && k.doc.els.chatPin.classList.contains('on'), '닫기 — 다시 채팅 모습 · 고정 줄이 돌아온다');
    const before = k.counts().unsubs; k.c.stop();
    t(k.counts().unsubs === before + 1 && k.c.count() === 0 && !k.doc.els.chatPin.classList.contains('on'), '멈추기 — 구독 해제 · 목록 비움 · 위 줄 숨김');
    const kr = mkCtl(src); kr.c.start(); kr.push(RAW); kr.c.open(); kr.push(null);
    t(kr.c.count() === 3 && /최신 공지를 불러오지 못했어요/.test(kr.doc.els.chatNotices.innerHTML) && /첫 공지/.test(kr.doc.els.chatNotices.innerHTML), '다시 받기에 실패해도 지난번 서버 공지는 두고 «최신 공지를 불러오지 못했어요» 를 위에 보인다(조용히 굳지 않는다)');
    { const s0 = kr.counts().subs; const iw = mkEl(); iw.value = '실패 뒤 새 공지'; kr.c.submit(iw); await tick(); await tick();
      t(kr.counts().subs === s0 + 1, '  읽기 실패로 구독이 끊긴 뒤 내 쓰기가 되면 구독을 다시 건다(쓴 공지가 화면에 나오게)'); }
    { const kw = mkCtl(src); kw.c.start(); kw.push(RAW); kw.c.open(); const iw2 = mkEl(); iw2.value = '닫기 전 쓴 글'; kw.c.submit(iw2); kw.c.stop(); await tick(); await tick();
      t(kw.counts().subs === 1, '  쓰는 중에 채팅창을 닫았으면(stop) 답이 와도 구독을 다시 걸지 않는다'); }
    { const ke2 = mkCtl(src); ke2.c.start(); ke2.push(RAW); ke2.c.open(); ke2.push(null);
      ke2.c.act('edit', 'n1'); ke2.doc.els.chatNotices._q = { value: '고침', focus(){}, select(){} }; ke2.c.act('save', 'n1'); await tick(); await tick();
      const a1 = ke2.counts().subs; ke2.push(null);
      ke2.c.act('del', 'n2'); ke2.c.act('delok', 'n2'); await tick(); await tick();
      t(a1 === 2 && ke2.counts().subs === 3, '  고치기 · 지우기가 된 뒤에도 끊긴 구독을 다시 건다'); }
    const ke = mkCtl(src); ke.c.start(); ke.c.open(); ke.push(null);
    t(/불러오지 못했어요/.test(ke.doc.els.chatNotices.innerHTML) && !/아직 공지가 없어요/.test(ke.doc.els.chatNotices.innerHTML), '읽기 실패는 «공지 없음» 이 아니라 «불러오지 못했어요» 로 그린다');
    ke.c.start(); await tick();
    t(ke.counts().subs === 2, '  끊긴 구독은 다음 start() 에서 다시 건다');
    { const kh = mkCtl(src); kh.c.start(); kh.push(RAW); const pe = kh.doc.els.chatPin;
      t(pe.classList.contains('on'), '고정 줄이 떠 있다');
      pe._l.click[0]({ stopPropagation(){} });
      t(!pe.classList.contains('on') && !kh.c.isActive(), '고정 줄을 누르면 숨는다(#공지 탭은 열리지 않는다)');
      kh.push(RAW); t(!pe.classList.contains('on'), '  같은 공지가 다시 와도 숨은 채로 있다');
      kh.push({ n3: { text: '셋째', ts: 200, pin: true, }, n1: { text: '첫 공지', ts: 100 } }); t(!pe.classList.contains('on'), '  다른 공지가 오더라도 고정된 그 공지가 같으면 숨은 채');
      kh.push({ n3: { text: '셋째 고침', ts: 200, pin: true } }); t(pe.classList.contains('on'), '  고쳐진 공지 · 새로 고정한 공지는 다시 뜬다');
      const ks0 = kh.counts().subs, ku0 = kh.counts().unsubs;
      pe._l.click[0]({ stopPropagation(){} });
      kh.c.closeView(); kh.c.start(); t(kh.doc.els.chatPin.classList.contains('on'), '  숨긴 고정 줄은 채팅창을 닫았다 열면 다시 뜬다');
      t(kh.counts().subs === ks0 && kh.counts().unsubs === ku0, '  ★ 채팅창을 닫았다 열어도 공지 구독은 그대로 — 다시 받지 않는다(방에 있는 동안 하나)'); }
    { const kl = mkCtl(src); kl.c.start(); kl.c.open(); const h = () => kl.doc.els.chatNotices.innerHTML;
      t(/불러오는 중/.test(h()) && !/아직 공지가 없어요/.test(h()), '첫 응답 전에는 «불러오는 중» — «공지 없음» 으로 그리지 않는다(방장 안내도 안 나온다)');
      kl.push(null); kl.c.start();
      t(/불러오는 중/.test(h()) && !/아직 공지가 없어요/.test(h()), '  읽기 실패 뒤 다시 걸어도 응답 전에는 «없음» 으로 안 바뀐다');
      kl.push({}); t(/아직 공지가 없어요/.test(h()), '  응답이 오면(빈 목록) «아직 공지가 없어요»'); }
    { const kd2 = mkCtl(src); const box = kd2.doc.els.chatNotices; let cur = null;
      Object.defineProperty(box, 'innerHTML', { set(v){ cur = mkEl(); cur.value = '서버 글'; }, get(){ return ''; } });
      box.querySelector = () => cur;
      kd2.c.start(); kd2.push(RAW); kd2.c.open(); kd2.c.act('edit', 'n1'); cur.value = 'n1 에서 친 글';
      kd2.c.act('edit', 'n2');
      t(cur.value === '서버 글', '고치던 공지를 두고 다른 공지의 ✎ 를 누르면 친 글이 따라가지 않는다');
      cur.value = '취소할 글'; kd2.c.act('cancel', 'n2'); kd2.c.act('edit', 'n2');
      t(cur.value === '서버 글', '취소했다 다시 열면 서버 글이 들어간다'); }
    { const kf = mkCtl(src, { fail: true }); kf.c.start(); kf.push(RAW); kf.c.open(); kf.c.act('edit', 'n1');
      const ie = mkEl(); ie.value = '고침'; kf.doc.els.chatNotices.querySelector = () => ie;
      kf.c.act('save', 'n1'); await tick(); await tick();
      t(kf.errors.join() === 'E-CHAT-06', '고치기가 서버에서 실패하면 E-CHAT-06 을 띄운다');
      kf.c.act('pin', 'n1'); await tick(); await tick();
      t(kf.errors.length === 2, '  고정이 실패해도 E-CHAT-06');
      kf.c.act('del', 'n1'); kf.c.act('delok', 'n1'); await tick(); await tick();
      t(kf.errors.length === 3, '  지우기가 실패해도 E-CHAT-06'); }
    { const kd = mkCtl(src); const box = kd.doc.els.chatNotices; let cur = null;
      Object.defineProperty(box, 'innerHTML', { set(v){ cur = mkEl(); cur.value = '서버 글'; }, get(){ return ''; } });
      box.querySelector = () => cur;
      kd.c.start(); kd.push(RAW); kd.c.open(); kd.c.act('edit', 'n1');
      t(cur && cur.value === '서버 글', '고치기를 열면 서버 글이 칸에 들어간다');
      cur.value = '고치던 글'; kd.push(RAW);
      t(cur.value === '고치던 글', '고치는 중에 다시 그려져도 친 글을 서버 글로 되돌리지 않는다'); }
    /* 탭 · 방 · 창 상태 — 닫기 · 방이 바뀜 · 시크릿룸을 벗어남 */
    { const ks = mkCtl(src); ks.c.start(); ks.push(RAW); ks.c.open(); const n0 = ks.changes.n;
      ks.c.close(); t(!ks.c.isActive() && !ks.doc.els.chatWindow.classList.contains('notice-mode') && ks.changes.n > n0, '#공지 탭을 닫으면 보기에서 나오고 탭 줄 다시 그리기를 알린다');
      ks.c.open(); ks.c.closeView(); ks.c.start(); t(!ks.c.isActive() && !ks.doc.els.chatWindow.classList.contains('notice-mode') && ks.counts().subs === 1, '창을 닫았다 다시 열면 #공지 보기가 남지 않는다(구독은 하나 그대로)'); }
    { const kb = mkCtl(src); kb.c.start(); kb.push(RAW); kb.c.start();
      t(kb.counts().subs === 1 && kb.counts().unsubs === 0, '같은 방이면 다시 start() 해도 구독이 겹치지 않는다');
      kb.setRoom('SCRT-ZZ99'); kb.c.start();
      t(kb.counts().unsubs === 1 && kb.counts().subs === 2 && kb.calls2.filter((x) => x[0] === 'sub').pop()[1] === 'SCRT-ZZ99', '방이 바뀌면 옛 방 구독을 풀고 새 방을 건다');
      kb.setRoom('WORK-AB12'); kb.c.start();
      t(kb.counts().unsubs === 2 && kb.counts().subs === 2 && !kb.c.available() && kb.c.count() === 0, '시크릿룸을 벗어나면 구독을 풀고 다시 걸지 않는다'); }
    ke.push({}); t(/아직 공지가 없어요/.test(ke.doc.els.chatNotices.innerHTML), '  다시 받으면 정상(빈 목록은 «아직 공지가 없어요»)');
    /* 4절 — 서버 provider */
    if (extra) (await judgeApi(extra.net, extra.reqid, extra.errs)).forEach(([ok, m]) => t(ok, m));
    { const kc = mkCtl(src, { addRes: { ok: false, code: 'TOO_MANY_REQUESTS', common: true, err: { code: 'TOO_MANY_REQUESTS' } } }); kc.c.start(); kc.c.open();
      const ic = mkEl(); ic.value = '잦음'; kc.c.submit(ic); await tick(); await tick();
      t(kc.errors.join() === 'COMMON:TOO_MANY_REQUESTS' && kc.toasts.length === 0 && ic.value === '잦음', '  공통 code(너무 잦음 등)는 공통 번호(TwApiErrors.store.notify) · E-CHAT-06 이 아니다'); }
  } catch (err) {
    t(false, '돌리다 오류 — ' + (err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : err));
  }
  return r;
}

/* 4절 — chat-notice-api.js 를 가짜 api 통로 · 가짜 realtime 으로 돌린다 */
async function judgeApi(netSrc, reqSrc, errsSrc){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const N = loadWin(netSrc, {}).TwChatNoticeApi;
  const RQ = loadWin(reqSrc, { crypto: require('crypto').webcrypto }).TwRequestId;
  const ERRS = (() => { const m = { exports: {} }; new Function('window', 'module', errsSrc)(undefined, m); return m.exports; })();
  const failOf = (e) => N.failOf(e, ERRS);
  const err = (code, kind) => Object.assign(new Error(code), { code, kind: kind || 'request' });
  function mk(o){
    o = o || {};
    const log = [], rt = [], warns = [];
    const q = [];   // GET 답을 손으로 풀기 위한 줄
    const answer = (v) => (typeof v === 'function' ? v() : v);
    const authed = {
      get: (p, opt) => { log.push(['GET', p, opt && opt.auth]); return new Promise((res, rej) => { q.push({ res, rej }); if (!o.manual) { const v = o.list === undefined ? { notices: [] } : o.list; v instanceof Error ? rej(v) : res(answer(v)); } }); },
      post: async (p, b) => { log.push(['POST', p, b]); if (o.post instanceof Error) throw o.post; return o.post || { id: 'u-1', text: b.text, pinned: false, createdAt: '2026-11-30T00:00:00Z' }; },
      patch: async (p, b) => { log.push(['PATCH', p, b]); if (o.patch instanceof Error) throw o.patch; return { id: 'x', text: 't', pinned: !!b.pinned, createdAt: '2026-11-30T00:00:00Z' }; },
      del: async (p) => { log.push(['DELETE', p]); if (o.del instanceof Error) throw o.del; return null; },
    };
    const rtOn = (kind, fn) => { const e = { kind, fn, on: true }; rt.push(e); return () => { e.on = false; }; };
    const api = N.createChatNoticeApi({ authed, rtOn, pending: () => RQ.createPending(), errs: ERRS, warn: (...a) => warns.push(a.join(' ')) });
    const fire = (n) => rt.filter((e) => e.on).forEach((e) => e.fn(Object.assign({ kind: e.kind, subject: null, section: null, resync: false }, n)));
    return { api, log, rt, warns, q, fire };
  }
  const ROOM = 'SCRT-AB12';
  const SERVER = { notices: [
    { id: '0193a000-0000-7000-8000-000000000001', text: '고정 공지', pinned: true, createdAt: '2026-11-29T01:00:00Z' },
    { id: '0193a000-0000-7000-8000-000000000002', text: '새 공지', pinned: false, createdAt: '2026-11-30T01:00:00Z' },
    { id: 7, text: 'id 가 숫자', pinned: false, createdAt: '2026-11-30T01:00:00Z' },
    { id: 'x', text: '고정 모름', createdAt: '2026-11-30T01:00:00Z' },
    { id: 'y', text: '시각 모름', pinned: false, createdAt: 'nope' },
  ] };
  /* 순수 */
  const it = N.itemsOf(SERVER);
  t(it.length === 2 && it[0].id === SERVER.notices[0].id && it[0].pin === true && it[0].ts === Date.parse('2026-11-29T01:00:00Z') && it[1].pin === false && !('pinned' in it[0]), 'itemsOf — 서버 { id, text, pinned, createdAt } → 화면 { id, text, pin, ts(ms) } · 모양이 틀린 줄(id 숫자 · pinned 없음 · 시각 못 읽음)은 뺀다');
  t(N.itemsOf({ notices: [] }).length === 0 && N.itemsOf(null) === null && N.itemsOf({}) === null && N.itemsOf({ notices: {} }) === null && N.itemsOf([]) === null, '  빈 목록은 [](공지 없음) · 봉투 모양이 틀리면 null(못 읽음)');
  t(failOf(err('CHAT_NOTICE_FULL')).reason === '공지는 20개까지예요' && failOf(err('CHAT_HOST_ONLY', 'auth')).reason === '방장만 공지를 쓸 수 있어요' && failOf(err('CHAT_NOTICE_NOT_FOUND')).reason && failOf(err('CHAT_NOT_SECRET_ROOM')).reason && failOf(err('LICENSE_SECRET_ROOM_NOT_FOUND')).reason && Object.keys(N.REASONS).length === 5, 'failOf — 서버 쓰기 규칙 거절 다섯(꽉 참 · 방장 아님 · 없음 · 시크릿룸 아님 · 끝난 방)은 사람이 읽는 말(기능 표 · TwApiErrors.translate)');
  t(!('reason' in failOf(err('CHAT_NOT_IN_ROOM'))) && !('common' in failOf(err('CHAT_NOT_IN_ROOM'))), '  CHAT_NOT_IN_ROOM 은 쓰기에서 안 나온다(방장은 방 밖에서도 쓴다) · 나오면 그 밖(E-CHAT-06)');
  t(['AUTH_REQUIRED', 'TOO_MANY_REQUESTS', 'INVALID_REQUEST', 'ACCESS_DENIED'].every((c) => failOf(err(c)).common === true && !('reason' in failOf(err(c)))), '  공통 code(로그인 · 너무 잦음 · 잘못된 요청 · 권한)는 common — 화면이 공통 번호로(E-NET-*)');
  t(!('reason' in failOf(err('BACKOFF', 'unavailable'))) && !('common' in failOf(err('BACKOFF', 'unavailable'))) && !('common' in failOf(null)) && failOf(err('X')).ok === false && !('common' in failOf(err('X'))), '  그 밖(닿지 못함 · 모름)은 말 · 공통 둘 다 없이(화면이 E-CHAT-06)');
  t(Object.values(N.REASONS).every((m) => !/[—–]/.test(m)), '  안내 말에 줄표가 없다');
  /* 받기 */
  { const k = mk({ list: SERVER }); const got = [];
    const off = k.api.subscribe(ROOM, (v) => got.push(v)); await tick();
    t(JSON.stringify(k.log[0]) === JSON.stringify(['GET', '/v2/rooms/SCRT-AB12/notices', true]) && got.length === 1 && got[0].length === 2, 'subscribe — 로그인 GET /v2/rooms/{방}/notices 한 번 · 화면 모양 목록으로 알린다');
    t(k.rt.length === 1 && k.rt[0].kind === 'roomNotices', '  realtime 알림 roomNotices 를 건다');
    k.fire({ subject: 'SCRT-ZZ99' }); await tick();
    t(k.log.length === 1, '  다른 방의 알림에는 다시 받지 않는다');
    k.fire({ subject: ROOM }); await tick();
    t(k.log.length === 2 && got.length === 2, '  그 방 알림(subject = 방 코드)이면 다시 GET');
    k.fire({ resync: true }); await tick();
    t(k.log.length === 3, '  오래 끊겼다 붙으면(resync) 다시 GET');
    off(); k.fire({ subject: ROOM }); await tick();
    t(k.log.length === 3 && !k.rt[0].on, '  해제하면 알림을 떼고 더 받지 않는다'); }
  { const k = mk({ list: { notices: [] } }); const got = []; k.api.subscribe(ROOM, (v) => got.push(v)); await tick();
    t(got.length === 1 && Array.isArray(got[0]) && got[0].length === 0, '  빈 목록은 [](null 이 아니다 · 공지 없음 ≠ 못 읽음)'); }
  { const k = mk({ list: err('CHAT_NOT_IN_ROOM') }); const got = []; k.api.subscribe(ROOM, (v) => got.push(v)); await tick();
    k.fire({ subject: ROOM }); await tick();
    t(got.length === 1 && got[0] === null && k.log.length === 1 && !k.rt[0].on && k.warns.length === 1, '읽기 실패 — null 한 번 · 그 구독은 끝(알림을 떼서 몰래 다시 받지 않는다) · console.warn'); }
  { const k = mk({ list: { nope: 1 } }); const got = []; k.api.subscribe(ROOM, (v) => got.push(v)); await tick();
    t(got.length === 1 && got[0] === null && !k.rt[0].on, '  응답 모양이 틀려도 null 뒤 끝'); }
  { const k = mk({ manual: true }); const got = []; k.api.subscribe(ROOM, (v) => got.push(v));
    k.fire({ subject: ROOM });
    t(k.q.length === 1, '받는 중에 다시 받기가 오면 GET 을 겹쳐 보내지 않는다(api-client 가 앞 GET 에 합쳐 옛 스냅샷을 주지 않게)');
    k.q[0].res({ notices: [{ id: 'old', text: '먼저 요청', pinned: false, createdAt: '2026-11-30T00:00:00Z' }] }); await tick();
    t(got.length === 0 && k.q.length === 2, '  앞 GET 의 답은 버리고 끝난 뒤 한 번 더 GET');
    k.q[1].res({ notices: [{ id: 'new', text: '나중 요청', pinned: false, createdAt: '2026-11-30T00:00:00Z' }] }); await tick();
    t(got.length === 1 && got[0][0].id === 'new', '  뒤 GET 의 답만 알린다');
    const k4 = mk({ manual: true }); const got4 = []; k4.api.subscribe(ROOM, (v) => got4.push(v)); k4.fire({ subject: ROOM });
    k4.q[0].rej(err('DB_BUSY', 'unavailable')); await tick();
    t(got4.length === 0 && k4.q.length === 2 && k4.rt[0].on, '  받는 중에 다시 받기가 왔으면 앞 GET 이 실패해도 끝내지 않고 한 번 더 받는다');
    const k3 = mk({ manual: true }); const got3 = []; k3.api.subscribe(ROOM, (v) => got3.push(v));
    const pAdd = k3.api.add(ROOM, '받는 중에 씀'); await pAdd; await tick();
    k3.q[0].res({ notices: [] }); await tick();
    t(got3.length === 0 && k3.q.length === 2, '  받는 중에 내가 쓰면 그 GET 이 끝난 뒤 다시 받는다(쓴 공지가 빠진 목록으로 끝나지 않게)');
    const k2 = mk({ manual: true }); const got2 = []; const off2 = k2.api.subscribe(ROOM, (v) => got2.push(v)); off2();
    k2.q[0].res({ notices: [] }); await tick();
    t(got2.length === 0, '  해제한 뒤 온 답은 알리지 않는다'); }
  t(typeof mk().api.subscribe('', () => {}) === 'function' && mk().log.length === 0, '  방 코드가 없으면 요청 0');
  /* 쓰기 */
  { const k = mk(); k.api.subscribe(ROOM, () => {}); await tick(); const n0 = k.log.length;
    const a = await k.api.add(ROOM, '오늘 8시');
    const post = k.log.find((x) => x[0] === 'POST');
    t(a.ok === true && a.id === 'u-1' && post[1] === '/v2/rooms/SCRT-AB12/notices' && post[2].text === '오늘 8시' && /^[A-Za-z0-9_-]{8,64}$/.test(post[2].requestId) && Object.keys(post[2]).sort().join() === 'requestId,text', '쓰기 — POST …/notices { text, requestId }(requestId 는 서버 규칙 모양) · 다른 칸 없음');
    await tick();
    t(k.log.filter((x) => x[0] === 'GET').length === n0 + 1, '  쓴 뒤 그 방 구독을 다시 GET(방장이 좌석에 없어도 맞는다)');
    await k.api.add(ROOM, '오늘 8시');
    const posts = k.log.filter((x) => x[0] === 'POST');
    t(posts[1][2].requestId !== posts[0][2].requestId, '  서버가 받은 뒤 같은 글을 또 쓰면 새 번호(새 공지)');
    k.log.length = 0;
    t((await k.api.edit(ROOM, 'id-1', '고친 글')).ok && JSON.stringify(k.log[0]) === JSON.stringify(['PATCH', '/v2/rooms/SCRT-AB12/notices/id-1', { text: '고친 글' }]), '고치기 — PATCH …/notices/{id} { text } 만');
    k.log.length = 0;
    t((await k.api.pin(ROOM, 'id-1', true)).ok && JSON.stringify(k.log[0]) === JSON.stringify(['PATCH', '/v2/rooms/SCRT-AB12/notices/id-1', { pinned: true }]), '고정 — PATCH { pinned: true } 하나(다른 공지를 따로 풀지 않는다)');
    k.log.length = 0; await k.api.pin(ROOM, 'id-1', false);
    t(JSON.stringify(k.log[0][2]) === JSON.stringify({ pinned: false }), '  풀기 — { pinned: false }');
    k.log.length = 0;
    t((await k.api.remove(ROOM, 'id-1')).ok && JSON.stringify(k.log[0]) === JSON.stringify(['DELETE', '/v2/rooms/SCRT-AB12/notices/id-1']), '지우기 — DELETE …/notices/{id}');
    k.log.length = 0;
    await k.api.edit(ROOM, 'a/b?c', 'x');
    t(k.log[0][1] === '/v2/rooms/SCRT-AB12/notices/a%2Fb%3Fc', '  경로의 id 는 인코딩한다');
    t(!(await k.api.add('', 'x')).ok && !(await k.api.edit(ROOM, '', 'x')).ok && !(await k.api.remove('', 'id')).ok && !(await k.api.pin(ROOM, '', true)).ok && k.log.filter((x) => x[0] !== 'GET').length === 1, '  방 코드 · 공지 id 가 없으면 요청 0'); }
  { const k = mk({ post: err('CHAT_NOTICE_FULL') }); const r1 = await k.api.add(ROOM, '넘침');
    t(r1.ok === false && r1.code === 'CHAT_NOTICE_FULL' && r1.reason === '공지는 20개까지예요' && r1.err, '쓰기 실패 — 던지지 않고 { ok:false, code, reason, err }');
    const r2 = await k.api.add(ROOM, '넘침'); const ps = k.log.filter((x) => x[0] === 'POST');
    t(ps[0][2].requestId !== ps[1][2].requestId, '  서버가 답한 거절 뒤에는 번호를 놓는다(다음은 새 요청)'); }
  { const k = mk({ post: err('BACKOFF', 'unavailable') }); const r1 = await k.api.add(ROOM, '다시');
    await k.api.add(ROOM, '다시'); await k.api.add(ROOM, '다른 글'); const ps = k.log.filter((x) => x[0] === 'POST');
    t(r1.ok === false && !r1.reason && ps[0][2].requestId === ps[1][2].requestId && ps[2][2].requestId !== ps[0][2].requestId, '  닿지 못했으면 같은 글을 다시 보낼 때 같은 번호(서버가 처음 결과를 돌려줘 두 번 안 올라간다) · 다른 글은 새 번호');
    await k.api.add('SCRT-ZZ99', '다시'); const ps2 = k.log.filter((x) => x[0] === 'POST');
    t(ps2[3][1] === '/v2/rooms/SCRT-ZZ99/notices' && ps2[3][2].requestId !== ps[0][2].requestId, '  다른 방의 같은 글은 다른 번호(번호는 방 + 글마다)'); }
  { const k = mk({ patch: err('CHAT_NOTICE_NOT_FOUND'), del: err('CHAT_HOST_ONLY') }); k.api.subscribe(ROOM, () => {}); await tick(); const g0 = k.log.filter((x) => x[0] === 'GET').length;
    const e1 = await k.api.edit(ROOM, 'gone', 'x'); await tick();
    t(e1.ok === false && e1.reason && k.log.filter((x) => x[0] === 'GET').length === g0 + 1, '  이미 지워진 공지(CHAT_NOTICE_NOT_FOUND)면 안내하고 목록을 다시 받는다');
    const e2 = await k.api.remove(ROOM, 'id'); await tick();
    t(e2.ok === false && e2.reason === '방장만 공지를 쓸 수 있어요' && k.log.filter((x) => x[0] === 'GET').length === g0 + 1, '  방장 아님 — 안내만(목록은 그대로)'); }
  return r;
}

function wire(S){
  const out = [];
  const w = (ok, msg) => out.push([!!ok, msg]);
  w(/chatNotice: true,/.test(S.feat), 'server-features — chatNotice 가 켜져 있다(서버 v0.3.6 이 받는다)');
  w(!/TwChatNoticeNet|firebaseAPI\.chatNotice/.test(S.fi + S.app), 'Firebase 공지 통로(TwChatNoticeNet · firebaseAPI.chatNotice)가 없다');
  const km = /const KINDS = Object\.freeze\((\[[^\]]*\])\);/.exec(S.hub);
  const KINDS = km ? JSON.parse(km[1].replace(/'/g, '"')) : [];
  w(KINDS.indexOf('roomNotices') >= 0 && KINDS.indexOf('friends') >= 0, 'rt-hub — 알림 종류 표에 roomNotices 가 있다(없으면 on() 이 던진다)');
  const RT = JSON.parse(S.routes).routes;
  w(['GET /v2/rooms/{code}/notices', 'POST /v2/rooms/{code}/notices', 'PATCH /v2/rooms/{code}/notices/{id}', 'DELETE /v2/rooms/{code}/notices/{id}'].every((x) => RT.indexOf(x) >= 0), '서버 endpoint 목록(server-routes.json)에 공지 넷이 있다(RoomNoticeController v0.3.6)');
  const H = S.html;
  const iNet = H.indexOf('<script src="parts/chat/chat-notice-api.js"'), iMod = H.indexOf('<script src="parts/chat/chat-notice.js"'), iUi = H.indexOf('<script src="parts/chat/chat-ui.js"'), iApp = H.indexOf('<script src="parts/app.js"'), iRq = H.indexOf('<script src="parts/shared/request-id.js"'), iHub = H.indexOf('<script src="parts/realtime/rt-hub.js"');
  w(iNet > 0 && iMod > 0 && iMod < iUi && iUi < iApp && iNet < iApp && iRq < iApp && iHub < iApp && H.indexOf('chat-notice-net.js') < 0, 'html — 서버 provider · 공지 모듈이 chat-ui · app.js 보다 먼저 실린다 · 옛 Firebase 통로는 없다');
  w(/PRELOAD\.push\('chat-notice-api\.js'\);/.test(S.smoke) && !/chat-notice-net/.test(S.smoke), '  smoke 가 서버 provider 를 미리 싣는다');
  w(/id="chatPin"/.test(H) && /id="chatNotices"/.test(H) && /<div class="chat-msgbox" id="chatMsgBox">\s*<div class="chat-pin" id="chatPin"><\/div>\s*<div class="chat-messages" id="chatMessages"><\/div>\s*<\/div>/.test(H) && H.indexOf('id="chatTabs"') < H.indexOf('id="chatMsgBox"') && H.indexOf('id="chatMsgBox"') < H.indexOf('id="chatNotices"'), '  고정 줄은 대화 흰 칸(.chat-msgbox) 안 맨 위 · #공지 본문은 그 칸 옆(창의 직계)');
  w(/\.chat-pin\{display:none;position:absolute;top:\d+px;left:\d+px;right:\d+px;/.test(H) && /\.chat-msgbox:has\(\.chat-pin\.on\) \.chat-messages\{padding-top:\d+px;\}/.test(H), '  고정 줄은 흰 칸 맨 위에 떠 있고(글이 스크롤돼도 그 자리) 켜지면 대화 칸이 그만큼 내려선다');
  w(/#chatWindow\.notice-mode \.chat-msgbox,[\s\S]*?\.chat-memberbar,[\s\S]*?\.chat-toolbar,[\s\S]*?\.chat-flyrow,[\s\S]*?\.chat-pin\{display:none !important;\}/.test(H) && /\.chat-pin:hover \.cp-text\.long\{[^}]*animation:cp-flow/.test(H), '  #공지 탭에서는 대화 · 인원 줄 · 도구 줄을 숨긴다 · 긴 고정 글은 올리면 흐른다');
  const A = S.app;
  w(/const chatNoticeMod = TwChatNotice\.createChatNotice\(\{[\s\S]*?roomState: TwRoomState[\s\S]*?apiErrors: TwApiErrors\.store,[\s\S]*?provider: TwChatNoticeApi\.createChatNoticeApi\(\{ authed: TwApi\.authed, rtOn: \(kind, fn\)=>TwRtHub\.store\.on\(kind, fn\), pending: \(\)=>TwRequestId\.createPending\(\), errs: TwApiErrors, warn: [^\n]*\n\}\);[\s\S]*?const chatUiMod = TwChatUi\.createChatUi\(\{\n  chatNotice: chatNoticeMod,/.test(A), 'app.js — 공지 모듈을 채팅 모듈보다 먼저 만들어 값으로 넘긴다 · provider 는 서버(chat-notice-api.js · realtime 알림 · 요청 번호 — #1098)');
  const C = S.chatui;
  w(/chatNotice\.onChange\(\(\) => \{ _chatTabsRender\(\); _chatOffRefreshUI\(\); \}\)/.test(C) && /if\(chatNotice\.submit\(inp\)\) return;/.test(C) && /chatNotice\.start\(\);/.test(C) && /chatNotice\.closeView\(\);/.test(C) && !/chatNotice\.stop\(\)/.test(C) && /if\(t\.dataset\.tab === 'notice'\)\{ if\(chatFocus\.isActive\(\)\) chatFocus\.close\(\); chatNotice\.open\(\); return; \}/.test(C), '채팅 모듈 — 알림 걸기 · Enter 가 공지면 채팅 전송 건너뜀 · 방에 있는 동안 구독(창을 닫으면 보기만 접음) · 탭 누르기');
  w(/if\(chatNotice\.isActive\(\)\) chatNotice\.close\(\);\s*\/\/ 다른 탭을 누르면 공지 · 집중 보기에서 나온다/.test(C) && /_chatTabMenu\(id\)\{[\s\S]*?if\(id === 'notice' \|\| id === 'focus'\) return;/.test(C), '  다른 탭을 누르면 공지 보기에서 나온다 · #공지 는 우클릭 메뉴가 없다');
  w(/chatUiMod\._chatViewHint\(\) \|\| \(off \?/.test(S.lock), '채팅 잠금 — #공지 탭이면 입력칸 안내문을 공지 쓰기로');
  w(!/chat-ui|chat-lock|Presence|firebaseAPI/.test(S.mod.replace(/\/\*[\s\S]*?\*\//g, '')), '공지 모듈은 채팅 · 잠금 모듈 · Presence · firebaseAPI 를 직접 부르지 않는다(한쪽으로만 — 순환 방지 · provider 로만)');
  w(/'E-CHAT-06': \{ msg: '[^']+', where: 'chat\/chat-notice\.js/.test(S.codes), '에러 번호 E-CHAT-06 이 표에 있다');

  return out;
}

(async () => {
  say('── 1 ~ 4. 규칙 · 화면 조각 · 컨트롤러 · 서버 읽기 쓰기 (진짜 모듈을 돌린다)');
  (await judge(SRC.mod, SRC)).forEach(([ok, m]) => chk(ok, m));

  say('── 5. 연결');
  wire(SRC).forEach(([ok, m]) => chk(ok, m));

  say('── 6. mutation test');
  const BREAKS = [
    ['mod', "let p = (available() && !active) ? pinnedOf(items) : null;", "let p = pinnedOf(items);", '#공지 탭에서도 고정 줄이 겹쳐 보임'],
    ['mod', "if(!isHost()){ toast('방장만 공지를 쓸 수 있어요'); return true; }", '', '참여자도 공지를 쓸 수 있음'],
    ['mod', "const t = String(raw == null ? '' : raw).replace(/\\s+/g, ' ').trim();", "const t = String(raw == null ? '' : raw).trim();", '줄바꿈 · 연속 공백을 안 정리'],
    ['mod', "    active = false; editId = null; delId = null; hiddenSig = null;\n    paint();", "    editId = null; delId = null; hiddenSig = null;\n    paint();", '창을 닫아도 #공지 보기가 남음'],
    ['mod', "    active = false; editId = null; delId = null; hiddenSig = null;\n    paint();", "    active = false; editId = null; delId = null;\n    paint();", '창을 닫았다 열어도 숨긴 고정 줄이 안 돌아옴'],
    ['mod', "if(!available()){ if(unsub || active || items.length) stop(); return; }", "if(!available()) return;", '시크릿룸을 벗어나도 구독이 남음'],
    ['mod', "if(unsub && subRoom === room) { paint(); return; }", "if(unsub) { paint(); return; }", '방이 바뀌어도 옛 방을 계속 구독'],
    ['mod', "active = false; editId = null; delId = null;\n    paint(); changed();", "active = false; editId = null; delId = null;\n    paint();", '탭을 닫아도 탭 줄을 안 다시 그림'],
    ['mod', "hiddenSig = pinSig(p); paintPin();", "paintPin();", '고정 줄을 눌러도 안 숨음'],
    ['mod', "if(p && pinSig(p) === hiddenSig) p = null;", "", '다시 그릴 때 숨김이 풀림'],
    ['mod', "if(keep !== null) inp.value = keep;", "", '다시 그릴 때 고치던 글이 사라짐'],
    ['mod', "(editId && editShown === editId)", "editId", '다른 공지를 고칠 때 앞서 친 글이 따라감'],
    ['mod', "if(!(r && r.ok)){ failed(r); return; }\n    editId = null; paint();", "editId = null; paint();", '고치기 실패를 알리지 않고 칸을 닫음'],
    ['mod', "if(!(r && r.ok)) failed(r);\n    else afterWrite();\n  }\n\n  /* 단추", "afterWrite();\n  }\n\n  /* 단추", '고정 실패를 알리지 않음'],
    ['mod', "loading: !loaded && !loadFailed", "loading: false", '응답 전에 «공지 없음» 으로 그림'],
    ['mod', "if(t.length > TEXT_MAX) return", "if(t.length > TEXT_MAX + 1) return", '300자 경계가 하나 넘어감'],
    ['mod', "return out.sort((a, b) => (b.pin - a.pin) || (b.ts - a.ts) || (a.id < b.id ? -1 : 1));", "return out.sort((a, b) => (b.ts - a.ts) || (a.id < b.id ? -1 : 1));", '고정한 공지가 맨 위로 안 감'],
    ['mod', "'<div class=\"cn-text\">' + (it.pin ? '<span class=\"cn-pinmark\">📌</span> ' : '') + escHtml(it.text) + '</div>'", "'<div class=\"cn-text\">' + (it.pin ? '<span class=\"cn-pinmark\">📌</span> ' : '') + it.text + '</div>'", '공지 글을 escape 없이 화면에 넣음'],
    ['mod', "    else if(name === 'del') askDelete(id);\n", "    else if(name === 'del') doDelete(id);\n", '지우기가 묻지 않고 바로 지움'],
    ['mod', "    inp.value = '';\n    provider.add(", "    provider.add(", '올린 뒤에도 입력칸이 안 비워짐'],
    ['mod', "if(!(r && r.ok)){ if(!inp.value) inp.value = raw; failed(r); }", "if(!(r && r.ok)){ failed(r); }", '못 올렸는데 친 글을 안 돌려줌'],
    ['mod', "loadFailed = true; loaded = false; unsub = null; paint();", "items = list(raw); paint();", '읽기 실패를 «공지 없음» 으로 그림'],
    ['mod', "loadFailed = true; loaded = false; unsub = null; paint();", "loadFailed = true; loaded = false; paint();", '끊긴 구독을 다시 걸지 않음'],
    ['net', "if(n && (n.resync || n.subject === room)) load();", "if(n) load();", '다른 방의 공지 알림에도 다시 GET'],
    ['net', "if(n && (n.resync || n.subject === room)) load();", "if(n && n.subject === room) load();", '오래 끊겼다 붙어도(resync) 다시 받지 않음'],
    ['net', "if(inflight){ again = true; return; }", "", '받는 중에 GET 을 겹쳐 보냄(옛 스냅샷에 합쳐짐)'],
    ['net', "if(!live || rerun()) return;\n        const items", "if(!live) return;\n        const items", '받는 중에 온 다시 받기를 잃음(낡은 답으로 끝남)'],
    ['net', "const key = room + '\\n' + text;", "const key = text;", '다른 방의 같은 글이 같은 번호'],
    ['mod', "      else afterWrite();\n    })", "    })", '읽기 실패 뒤 쓴 공지가 화면에 안 나옴(구독을 다시 안 건다)'],
    ['mod', "if(loadFailed && !unsub) start();", "if(!unsub) start();", '닫힌 채팅창에서 쓰기 답이 오면 구독을 다시 검'],
    ['mod', "editId = null; paint(); afterWrite();", "editId = null; paint();", '고치기 뒤 끊긴 구독을 안 건다'],
    ['mod', "toast('🗑 공지를 지웠어요'); afterWrite();", "toast('🗑 공지를 지웠어요');", '지우기 뒤 끊긴 구독을 안 건다'],
    ['net', "inflight = false;\n        if(!live || rerun()) return;\n        warn(", "inflight = false;\n        if(!live) return;\n        warn(", '받는 중 다시 받기가 왔는데 앞 GET 실패로 구독을 끝냄'],
    ['mod', "  if(st.failed) return '<div class=\"cn-empty cn-stale\">", "  if(false) return '<div class=\"cn-empty cn-stale\">", '다시 받기 실패를 알리지 않고 옛 목록이 굳음'],
    ['net', "end(); cb(null);\n      });", "cb(null);\n      });", '읽기 실패 뒤에도 알림이 남아 몰래 다시 받음'],
    ['net', "if(!isObj(d) || !Array.isArray(d.notices)) return null;", "if(!isObj(d) || !Array.isArray(d.notices)) return [];", '못 읽은 응답을 «공지 없음» 으로'],
    ['net', "out.push({ id: n.id, text: n.text, pin: n.pinned, ts });", "out.push({ id: n.id, text: n.text, pin: !!n.pin, ts });", '서버 pinned 를 안 읽음(고정 줄이 안 뜸)'],
    ['net', "authed.post(PATHS.list(room), { text, requestId })", "authed.post(PATHS.list(room), { text })", '쓰기에 requestId 를 안 실음'],
    ['net', "if(r.ok || !(r.err && r.err.kind === 'unavailable')) ids.settle(key);", "ids.settle(key);", '닿지 못해 다시 보낼 때 새 번호(두 번 올라감)'],
    ['net', "if(r.ok || !(r.err && r.err.kind === 'unavailable')) ids.settle(key);", "", '서버가 받은 뒤에도 같은 번호(다음 공지가 안 올라감)'],
    ['net', "authed.patch(PATHS.one(room, id), { pinned: on === true })", "authed.patch(PATHS.one(room, id), { pin: on === true })", '고정 본문 이름이 서버와 다름'],
    ['net', "      refresh(room);\n      return { ok: true, data };", "      return { ok: true, data };", '쓴 뒤 목록을 다시 받지 않음'],
    ['net', "  CHAT_HOST_ONLY: '방장만 공지를 쓸 수 있어요',\n", "", '방장 아님 거절을 번호로만'],
    ['net', "  else if(own(errs.COMMON, t.code)) r.common = true;\n", "", '공통 code 를 E-CHAT-06 으로 뭉침'],
    ['mod', "    else if(r && r.common) apiErrors.notify(r.err, {});\n", "", '화면이 공통 code 를 공통 번호로 안 냄'],
    ['mod', "else notifyError('E-CHAT-06', r && r.err);", "else toast('공지를 저장하지 못했어요');", '닿지 못한 실패를 번호 없이 토스트로'],
  ].filter((b) => b[3]);
  for (const [k, from, to, why] of BREAKS) {
    if (SRC[k].indexOf(from) < 0) { chk(false, '깨 볼 글을 못 찾음 — ' + why); continue; }
    const s2 = Object.assign({}, SRC, { [k]: SRC[k].replace(from, to) });
    let rows;
    try { rows = await judge(s2.mod, s2); } catch (e) { rows = [[false, String(e)]]; }
    chk(rows.some(([ok]) => !ok), why + ' → 빨강');
  }
  const WB = [
    ['feat', 'chatNotice: true,', 'chatNotice: false,', '공지 탭을 끈 채로 둠'],
    ['hub', "'friendSchedule', 'roomNotices']", "'friendSchedule']", 'rt-hub 가 roomNotices 를 모름(알림 걸기가 던짐)'],
    ['routes', '"PATCH /v2/rooms/{code}/notices/{id}",\n', '', '서버 endpoint 목록에 공지 고치기가 없음'],
    ['html', '<script src="parts/chat/chat-notice-api.js"></script>', '', 'html 이 서버 provider 를 안 실음'],
    ['html', '<div class="chat-pin" id="chatPin"></div>', '', '고정 줄 자리가 없음'],
    ['html', '.chat-msgbox:has(.chat-pin.on) .chat-messages{padding-top:34px;}', '', '고정 줄이 첫 대화를 가림'],
    ['chatui', 'if(chatNotice.submit(inp)) return;', '', 'Enter 가 공지를 채팅으로 보냄'],
    ['app', '  chatNotice: chatNoticeMod,\n', '', '채팅 모듈이 공지 모듈을 못 받음'],
    ['lock', "chatUiMod._chatViewHint() || (off ?", "(off ?", '#공지 탭에서 입력칸 안내문이 채팅 문구'],
    ['mod', "const isHost = () =>", "const isHost = () => true; const _unused = () =>", '공지 모듈이 방장 판정을 건너뜀(연결 판정)'],
  ];
  for (const [k, from, to, why] of WB) {
    if (SRC[k].indexOf(from) < 0) { chk(false, '깨 볼 글을 못 찾음 — ' + why); continue; }
    const s2 = Object.assign({}, SRC, { [k]: SRC[k].replace(from, to) });
    let rows;
    try { rows = k === 'mod' ? await judge(s2.mod, s2) : wire(s2); } catch (e) { rows = [[false, String(e)]]; }
    chk(rows.some(([ok]) => !ok), why + ' → 빨강');
  }
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
