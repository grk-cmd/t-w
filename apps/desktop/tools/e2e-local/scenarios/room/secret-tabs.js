// 시크릿룸 채팅창의 #공지 탭 — 방장(a)이 쓰고 · 고정하고 · 고치고 · 지운다 · 참여자(b)는 다시 열지 않고 받아 보고 · 쓰지 못한다
// 서버: GET · POST /v2/rooms/{방}/notices · PATCH · DELETE …/{id} · realtime notify kind 'roomNotices'(app/parts/chat/chat-notice-api.js)
// 요청 본문(POST 의 requestId · PATCH 의 pinned)은 창의 요청 기록(Playwright request 이벤트)으로 본다 — route-main 의 net.txt 는 본문을 남기지 않는다.
// 이어서 #집중 탭 — 참여자(b)가 «이 방 기록에 올리기» 를 켜고(PUT …/focus/me) · 기록판을 읽고(GET …/focus · 60초마다) · 방 안에서 쌓은 초가
// POST /v2/rooms/{방}/focus/accruals 로만 가는지(같은 동안 /v2/me/focus/accruals 없음) · 내 기록 지우기(DELETE …/focus/me).
// 진짜 «집중» 판정은 OS 의 앞 창 감지라 시험이 만들 수 없다 — social/focus-level.js 처럼 그 다음 단계(focusProgressMod.addSeconds)부터 몬다.
'use strict';
const kit = require('./_kit.js');
const { API_HOST } = require('../../lib.js');

// 창이 보낸 API 요청을 모은다(method · path · 요청 본문) — 앱 코드는 그대로 두고 창 밖(CDP)에서 듣는다.
// ⚠️ 시험이 u.api 로 부르는 요청(창 안 fetch)도 섞인다 — 판정 구간과 시험 자신의 요청이 겹치지 않게 단계를 짠다.
const API_PREFIX = 'https://' + API_HOST;
function spy(u){
  const log = [];
  u.w.on('request', (r) => {
    const url = r.url();
    if(!url.startsWith(API_PREFIX + '/v2/')) return;
    const m = [null, url.slice(API_PREFIX.length).split('?')[0]];
    let body = null;
    try { body = r.postData() ? JSON.parse(r.postData()) : null; } catch(_){ body = r.postData(); }
    log.push({ method: r.method(), path: m[1], body, at: Date.now() });
  });
  return log;
}
const reqsOf = (log, method, re, from = 0) => log.filter((x) => x.at >= from && x.method === method && re.test(x.path));
const noticeReqs = (log, code, method, from = 0) => log.filter((x) => x.at >= from && x.method === method && x.path.startsWith('/v2/rooms/' + encodeURIComponent(code) + '/notices'));

kit.scenario(__filename, async (t) => {
  const a = await t.user('a');
  const b = await t.user('b');
  await t.step('a: 관리자로', () => a.makeAdmin());
  const sr = await t.step('a: 시크릿룸 발급(관리자 API · 주인 a)', async () => {
    const r = await a.api('POST', '/v2/admin/secret-rooms', { requestId: 'e2e-' + Date.now(), ownerUserCode: a.code, name: 'e2e 공지방', months: 1 });
    t.eq('발급 응답 ' + JSON.stringify(r.body).slice(0, 200), r.status, 200);
    return r.body.data;
  });
  const code = sr.code, body = code.slice(5);
  t.note('시크릿룸 ' + code);
  await t.step('a: 다시 켜서 «내 시크릿룸» 을 읽음', async () => {
    await a.relaunch();
    await t.until('내 시크릿룸', async () => { const r = await a.api('GET', '/v2/me/secret-room'); return r.status === 200 && r.body.data && r.body.data.code === code; });
  });
  const aLog = spy(a), bLog = spy(b);
  await t.step('a: 로비 «내 시크릿룸» → 들어가기(방장)', async () => {
    await a.openLobby();
    await t.until('내 시크릿룸 줄', () => a.shown('#lobbySecret'), 15000);
    await a.w.click('#lobbySecretJoin');
    await t.until('a 가 시크릿룸에', async () => { const r = await a.room(); return r.code === code && !!r.meta; }, 30000);
    await a.closeLobby();
    t.eq('방장', (await a.room()).host, a.code);
  });
  await t.step('b: «' + body + '*» → 시크릿룸에 손님으로', async () => {
    await b.joinRoom(body + '*', code);
    await t.until('a 쪽 친구 1', async () => Object.keys((await a.room()).friends).length === 1);
  });

  const items = (u) => u.eval(() => [...document.querySelectorAll('#chatNotices .cn-item')].map((e) => ({
    id: e.dataset.id, text: e.querySelector('.cn-text') ? e.querySelector('.cn-text').textContent.trim() : '',
    pin: e.classList.contains('pin'), buttons: [...e.querySelectorAll('button[data-act]')].map((x) => x.dataset.act),
  })));
  const pinLine = (u) => u.eval(() => { const e = document.getElementById('chatPin'); return { on: e.classList.contains('on'), text: e.textContent.trim() }; });
  const openNoticeTab = async (u) => {
    await t.until(`${u.label}: #공지 탭이 보임`, () => u.shown('#chatTabs .ct-notice'), 15000);
    await u.w.click('#chatTabs .ct-notice');
    await t.until(`${u.label}: 공지 보기`, () => u.eval(() => document.getElementById('chatWindow').classList.contains('notice-mode')), 5000);
  };
  const openGeneralTab = async (u) => {
    await u.w.click('#chatTabs .ct-tab[data-tab="general"]');
    await t.until(`${u.label}: 공지 보기에서 나옴`, () => u.eval(() => !document.getElementById('chatWindow').classList.contains('notice-mode')), 5000);
  };

  await t.step('둘 다 대화창 → #공지 탭 · 처음엔 공지 없음 · 목록 GET', async () => {
    for(const u of [a, b]){
      await u.openChat();
      await openNoticeTab(u);
      await t.until(`${u.label}: «아직 공지가 없어요»`, async () => /아직 공지가 없어요/.test(await u.text('#chatNotices')), 15000);
      t.ok(`${u.label}: GET 목록을 불렀다`, noticeReqs(u === a ? aLog : bLog, code, 'GET').length >= 1);
    }
    t.ok('a 입력칸 안내 «공지 쓰기»', /공지 쓰기/.test(await a.eval(() => document.getElementById('chatInput').placeholder)));
    t.ok('b 입력칸 안내 «방장만»', /방장만 공지를 쓸 수 있어요/.test(await b.eval(() => document.getElementById('chatInput').placeholder)));
  });

  const n1 = 'e2e 공지 ' + Date.now();
  let nid = null, tPost = 0;
  await t.step('a: 입력칸에 쓰고 Enter → a 목록에 · POST 본문에 requestId', async () => {
    const t0 = tPost = Date.now();
    await a.say(n1);
    await t.until('a 목록에 공지', async () => (await items(a)).some((x) => x.text === n1), 15000);
    const posts = noticeReqs(aLog, code, 'POST', t0);
    t.eq('POST 한 번', posts.length, 1);
    t.eq('POST 글', posts[0].body && posts[0].body.text, n1);
    t.ok('POST requestId ' + JSON.stringify(posts[0].body), posts[0].body && typeof posts[0].body.requestId === 'string' && posts[0].body.requestId.length > 0);
    t.eq('a 입력칸 비워짐', await a.eval(() => document.getElementById('chatInput').value), '');
    t.ok('대화창 말풍선에 안 나옴', !(await a.chatText()).includes(n1));
    const it = (await items(a)).find((x) => x.text === n1);
    nid = it.id;
    t.eq('a 단추(방장)', it.buttons, ['pin', 'edit', 'del']);
    const r = await a.api('GET', '/v2/rooms/' + code + '/notices');
    t.ok('서버 목록에 ' + JSON.stringify(r.body).slice(0, 200), r.status === 200 && r.body.data.notices.some((x) => x.id === nid && x.text === n1 && x.pinned === false));
  });
  await t.step('b: 다시 열지 않고 받음(roomNotices 알림 → GET)', async () => {
    const t0 = tPost;
    await t.until('b 목록에 공지', async () => (await items(b)).some((x) => x.text === n1), 15000);
    const gets = noticeReqs(bLog, code, 'GET', t0);
    t.ok('b 가 a 의 POST 뒤 GET 을 다시 불렀다', gets.length >= 1);
    t.note('b 의 POST 뒤 GET ' + gets.length + '번 · a POST 본문 ' + JSON.stringify(noticeReqs(aLog, code, 'POST')[0].body));
    t.eq('b 탭 줄 개수', await b.text('#chatTabs .ct-notice .ct-n'), '1');
  });
  await t.step('b(참여자): 단추 없음 · Enter 하면 토스트 · POST 안 감', async () => {
    const it = (await items(b)).find((x) => x.text === n1);
    t.eq('b 단추', it.buttons, []);
    const t0 = Date.now();
    await b.say('b 가 쓴 공지');
    await b.toastSeen(/방장만 공지를 쓸 수 있어요/, 5000);
    await kit.wait(1500);
    t.eq('b POST 없음', noticeReqs(bLog, code, 'POST', t0).length, 0);
    t.ok('b 글은 공지에도 채팅에도 없음', !(await items(a)).some((x) => x.text === 'b 가 쓴 공지') && !(await a.chatText()).includes('b 가 쓴 공지'));
    await b.eval(() => { document.getElementById('chatInput').value = ''; });
  });
  await t.step('a: 📌 고정 → PATCH {pinned:true} · b 는 다른 탭에서 고정 줄', async () => {
    await openGeneralTab(b);
    t.eq('b 고정 줄 처음엔 없음', (await pinLine(b)).on, false);
    const t0 = Date.now();
    await a.w.click(`#chatNotices .cn-item[data-id="${nid}"] button[data-act="pin"]`);
    await t.until('a 목록에 📌', async () => (await items(a)).some((x) => x.id === nid && x.pin), 15000);
    const ps = noticeReqs(aLog, code, 'PATCH', t0);
    t.eq('PATCH 본문', ps.map((x) => x.body), [{ pinned: true }]);
    t.ok('PATCH path ' + ps[0].path, ps[0].path.endsWith('/notices/' + nid));
    await t.until('b 고정 줄', async () => { const p = await pinLine(b); return p.on && p.text.includes(n1); }, 15000);
    t.eq('a 는 #공지 탭이라 고정 줄 숨김', (await pinLine(a)).on, false);
  });
  const n2 = n1 + ' (고침)';
  await t.step('a: ✎ 고치기 → PATCH {text} · b 고정 줄 글도 바뀜', async () => {
    const t0 = Date.now();
    await a.w.click(`#chatNotices .cn-item[data-id="${nid}"] button[data-act="edit"]`);
    await a.w.locator('#chatNotices .cn-edit-in').waitFor({ state: 'visible', timeout: 5000 });
    await a.w.fill('#chatNotices .cn-edit-in', n2);
    await a.w.press('#chatNotices .cn-edit-in', 'Enter');
    await t.until('a 목록 글 바뀜', async () => (await items(a)).some((x) => x.id === nid && x.text.replace(/^📌\s*/, '') === n2), 15000);
    const ps = noticeReqs(aLog, code, 'PATCH', t0);
    t.eq('PATCH 본문', ps.map((x) => x.body), [{ text: n2 }]);
    await t.until('b 고정 줄 글 바뀜', async () => { const p = await pinLine(b); return p.on && p.text.includes(n2); }, 15000);
    t.ok('a 고정 유지', (await items(a)).find((x) => x.id === nid).pin);
  });
  await t.step('a: 🗑 지우기(묻기 → 삭제) → DELETE · b 고정 줄 사라짐 · 목록 비어짐', async () => {
    const t0 = Date.now();
    await a.w.click(`#chatNotices .cn-item[data-id="${nid}"] button[data-act="del"]`);
    await a.w.locator(`#chatNotices .cn-item.deleting button[data-act="delok"]`).waitFor({ state: 'visible', timeout: 5000 });
    t.eq('묻는 동안 DELETE 안 감', noticeReqs(aLog, code, 'DELETE', t0).length, 0);
    await a.w.click(`#chatNotices .cn-item.deleting button[data-act="delok"]`);
    await a.toastSeen(/공지를 지웠어요/, 10000);
    await t.until('a 목록 비어짐', async () => /아직 공지가 없어요/.test(await a.text('#chatNotices')), 15000);
    const ds = noticeReqs(aLog, code, 'DELETE', t0);
    t.eq('DELETE 한 번', ds.length, 1);
    t.ok('DELETE path ' + ds[0].path, ds[0].path.endsWith('/notices/' + nid));
    await t.until('b 고정 줄 사라짐', async () => !(await pinLine(b)).on, 15000);
    await openNoticeTab(b);
    await t.until('b 목록 비어짐', async () => /아직 공지가 없어요/.test(await b.text('#chatNotices')), 15000);
    const r = await a.api('GET', '/v2/rooms/' + code + '/notices');
    t.eq('서버 목록 비어짐', r.status === 200 && r.body.data.notices.length, 0);
  });
  await t.step('b: 서버도 참여자 쓰기를 막음(CHAT_HOST_ONLY)', async () => {
    const r = await b.api('POST', '/v2/rooms/' + code + '/notices', { text: 'b 직접', requestId: 'e2e-b-' + Date.now() });
    t.ok('거절 ' + r.status + ' ' + JSON.stringify(r.body).slice(0, 200), r.status === 403 && /CHAT_HOST_ONLY/.test(JSON.stringify(r.body)));
  });
  /* ── #집중 ── */
  const focusRe = new RegExp('^/v2/rooms/' + code + '/focus');
  const roomAccRe = new RegExp('^/v2/rooms/' + code + '/focus/accruals$');
  const meAccRe = /^\/v2\/me\/focus\/accruals$/;
  const fview = (u) => u.eval(() => {
    const box = document.getElementById('chatFocus');
    const cb = box && box.querySelector('input[data-act="toggle"]');
    return { mode: document.getElementById('chatWindow').classList.contains('focus-mode'), text: box ? box.textContent.replace(/\s+/g, ' ').trim() : '',
      cb: cb ? { checked: cb.checked, disabled: cb.disabled } : null,
      rows: box ? [...box.querySelectorAll('.cf-row')].map((r) => ({ me: r.classList.contains('me'), name: r.querySelector('.cf-name').textContent, val: r.querySelector('.cf-val').textContent })) : [] };
  });
  const boardApi = async (u) => { const r = await u.api('GET', '/v2/rooms/' + code + '/focus'); t.eq('기록판 GET ' + JSON.stringify(r.body).slice(0, 200), r.status, 200); return r.body.data; };
  await t.step('b: #집중 탭 → 기록판 GET · 처음엔 꺼짐', async () => {
    const t0 = Date.now();
    await t.until('b: #집중 탭이 보임', () => b.shown('#chatTabs .ct-focus'), 15000);
    await b.w.click('#chatTabs .ct-focus');
    await t.until('b: 집중 보기 · 켬 표시를 받음', async () => { const v = await fview(b); return v.mode && v.cb && !v.cb.disabled; }, 15000);
    t.ok('b GET …/focus', reqsOf(bLog, 'GET', new RegExp('^/v2/rooms/' + code + '/focus$'), t0).length >= 1);
    t.eq('처음 켬 표시', (await fview(b)).cb.checked, false);
    t.ok('b 입력칸 안내 «집중 기록 보기»', /집중 기록 보기/.test(await b.eval(() => document.getElementById('chatInput').placeholder)));
  });
  await t.step('b: «이 방 기록에 올리기» 켬 → PUT {optedIn:true}', async () => {
    const t0 = Date.now();
    await b.w.check('#chatFocus input[data-act="toggle"]');
    await t.until('b: 켜짐(서버 답)', async () => { const v = await fview(b); return v.cb && v.cb.checked && !v.cb.disabled; }, 15000);
    const ps = reqsOf(bLog, 'PUT', new RegExp('^/v2/rooms/' + code + '/focus/me$'), t0);
    t.eq('PUT 본문', ps.map((x) => x.body), [{ optedIn: true }]);
    t.eq('서버 optedIn', (await boardApi(b)).optedIn, true);
  });
  let tAcc = 0, tRead = 0;
  await t.step('b: 방 밖 몫을 먼저 비움(쌓기 기준점)', async () => {
    await b.eval(() => focusProgressMod.flushPending());
    await kit.wait(1000);
    t.eq('b 못 올린 초', await b.eval(() => focusProgressMod.unsentSec()), 0);
    tAcc = Date.now();
  });
  await t.step('b: 시크릿룸 안에서 70초 쌓음 → POST /v2/rooms/{방}/focus/accruals 만 · /v2/me/focus/accruals 없음', async () => {
    await b.eval(() => { focusProgressMod.addSeconds(40); focusProgressMod.addSeconds(30); });
    await t.until('방 accruals POST 200', () => b.A.reqs.some((r) => r === 'POST /v2/rooms/' + code + '/focus/accruals 200') && reqsOf(bLog, 'POST', roomAccRe, tAcc).length >= 1, 15000);
    await b.eval(() => focusProgressMod.flushPending());
    await kit.wait(1500);
    const room = reqsOf(bLog, 'POST', roomAccRe, tAcc), me = reqsOf(bLog, 'POST', meAccRe, tAcc);
    t.note('방 accruals 본문 ' + JSON.stringify(room.map((x) => x.body)) + ' · /v2/me accruals ' + me.length + '번');
    t.eq('방 accruals 로 보낸 초의 합', room.reduce((n, x) => n + ((x.body && x.body.deltaSec) || 0), 0), 70);
    t.eq('같은 동안 /v2/me/focus/accruals', me.length, 0);
    t.eq('b 못 올린 초', await b.eval(() => focusProgressMod.unsentSec()), 0);
    const bd = await boardApi(b);
    const mine = bd.rows.find((r) => r.userCode === b.code);
    t.ok('기록판에 b 몫 ' + JSON.stringify(bd.rows), !!mine && mine.todaySec >= 60 && mine.totalSec >= 60);
    tRead = Date.now();   // 이 뒤의 다시 읽기가 내 줄을 그린다(탭은 연 때부터 60초마다 읽는다 · 앞 단계들이 길면 이미 읽었을 수 있다)
  });
  await t.step('b: 탭이 60초마다 다시 읽어 내 줄을 그림', async () => {
    const t0 = tRead;
    await t.until('b 화면 기록판에 내 줄', async () => (await fview(b)).rows.some((r) => r.me), 75000, 1000);
    t.ok('다시 읽은 GET', reqsOf(bLog, 'GET', new RegExp('^/v2/rooms/' + code + '/focus$'), t0).length >= 1);
    t.note('b 화면 ' + JSON.stringify((await fview(b)).rows));
  });
  await t.step('b: #집중 에서 Enter → 토스트 · 채팅 안 감', async () => {
    await b.say('집중탭 글');
    await b.toastSeen(/#집중 에서는 글을 쓸 수 없어요/, 5000);
    await kit.wait(1500);
    t.ok('a 대화창에 없음', !(await a.chatText()).includes('집중탭 글'));
    await b.eval(() => { document.getElementById('chatInput').value = ''; });
  });
  await t.step('b: 내 기록 지우기(묻기 → 지우기) → DELETE …/focus/me · 기록판에서 빠짐', async () => {
    const t0 = Date.now();
    await b.w.click('#chatFocus button[data-act="wipe"]');
    await b.w.locator('#chatFocus button[data-act="wipeok"]').waitFor({ state: 'visible', timeout: 5000 });
    t.eq('묻는 동안 DELETE 안 감', reqsOf(bLog, 'DELETE', focusRe, t0).length, 0);
    await b.w.click('#chatFocus button[data-act="wipeok"]');
    await b.toastSeen(/내 집중 기록을 지웠어요/, 10000);
    const ds = reqsOf(bLog, 'DELETE', new RegExp('^/v2/rooms/' + code + '/focus/me$'), t0);
    t.eq('DELETE 한 번', ds.length, 1);
    await t.until('b 화면에서 내 줄 빠짐', async () => !(await fview(b)).rows.some((r) => r.me), 15000);
    const bd = await boardApi(b);
    const mine = bd.rows.find((r) => r.userCode === b.code);
    t.ok('서버 기록판에 b 몫 없음 ' + JSON.stringify(bd.rows), !mine || (mine.totalSec === 0 && mine.todaySec === 0));
  });
  await t.step('b: 방 밖 몫은 다시 들어온 순간 /v2/me 로 먼저 · 그 뒤 방 몫만 방 endpoint 로', async () => {
    await b.eval(() => focusProgressMod.addSeconds(10));   // 방 안 10초(60초 칸 밑) — 나갈 때 따로 보내지 않는지 본다
    const tOut = Date.now();
    await b.leaveRoom();
    await b.eval(() => focusProgressMod.addSeconds(20));
    await kit.wait(1000);
    const t0 = Date.now();
    t.eq('나갈 때 · 방 밖 20초 모두 아직 안 보냄', reqsOf(bLog, 'POST', /\/focus\/accruals$/, tOut).length, 0);
    await b.joinRoom(body + '*', code);
    await b.eval(() => focusProgressMod.addSeconds(1));
    await t.until('들어온 순간 /v2/me accruals', () => reqsOf(bLog, 'POST', meAccRe, t0).length >= 1, 15000);
    t.eq('그때 방 accruals 없음', reqsOf(bLog, 'POST', roomAccRe, t0).length, 0);
    t.eq('/v2/me 로 간 것은 방 밖에서 쌓은 20초만', reqsOf(bLog, 'POST', meAccRe, t0).map((x) => x.body), [{ deltaSec: 20 }]);
    await kit.wait(1500);
    const t1 = Date.now();
    await b.eval(() => focusProgressMod.addSeconds(60));
    await t.until('방 몫 60초 → 방 accruals', () => reqsOf(bLog, 'POST', roomAccRe, t1).length >= 1, 15000);
    t.eq('그 뒤 /v2/me accruals 없음', reqsOf(bLog, 'POST', meAccRe, t1).length, 0);
    t.eq('방으로 간 것은 방 몫(나가기 전 10 + 들어온 뒤 1 + 60초)', reqsOf(bLog, 'POST', roomAccRe, t1).map((x) => x.body), [{ deltaSec: 71 }]);
  });
});
