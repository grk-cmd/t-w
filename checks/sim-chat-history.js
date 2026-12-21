/* sim-chat-history.js — 💬 대화 기록(서버 3일 · 이 PC 저장 · 커서 이어 받기) — chat-history.js · firebase-init 연결 · app.js 배선 · 처리방침
   실행:  node sim-chat-history.js   (러너 스테이징 또는 저장소 루트에서)
   ★ 왜 이 검사가 있는가 — 기록을 «지우는» 길이 여럿이라(방장 지우기 · 채널 삭제 · 직접 나감 · 서버 3일) 하나만 어긋나도
     «재부팅하면 대화가 사라졌다» 또는 «지운 대화가 다시 보인다» 가 된다. 지우면 안 되는 길(서버 3일 · 튕김)과 지워야 하는 길을 가짜 저장소로 굴린다.
   ・1절: 순수 함수 — 순서(ts 먼저) · 합치기(나중 것이 이김) · 지우기 표시 · 커서 · 채널 · 저장하는 방
   ・2절: 기록 열기 — 첫 받기 전엔 안 그림(입장 컷) · 저장 → 다시 열면 저장분 먼저 + 그 뒤만 · 지우기 표시 · 투게더룸은 저장 안 함 · 채널 정리 · 방 지우기 · 채널마다 최근 300줄
     2-2: 공용 투게더룸 메모리 — 방 · 탭마다 한 번만 받기 · 닫힌 동안 온 줄 · 나가면 버림 · 실패 뒤 다시 열면 받기 · 2-3: mutation test
   ・3절: 연결 · 배선 — firebase-init(ts 커서 · 지운 줄은 안 넘김) · app.js(직접 나갈 때만 지움) · 설정 버튼
   ・4절: 처리방침 문구 · 앱의 보관 값(3일 · 300줄)
   (옛 Functions chat-expire.js · 규칙 config/chatKeepDays 를 보던 4절 줄은 #1221 에서 걷었다. 0.13 은 서버가 지운다) */
'use strict';
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const find = (...c) => { for (const f of c) for (const d of ['', 'parts/', 'app/parts/', 'app/', 'hosting/', 'hosting/help/']) if (fs.existsSync(d + f)) return d + f; return null; };
const read = (...c) => { const f = find(...c); return f ? fs.readFileSync(f, 'utf8') : null; };
const MOD = read('chat-history.js'), FI = read('firebase-init.js'), APP = _joinRenderer(read('app.js')), HTML = read('desk-companion-prototype.html');
const PRIV = read('privacy.html');
if (!MOD || !FI || !APP || !HTML || !PRIV) {
  say('  ? 원본 못 찾음 — chat-history.js · firebase-init.js · app.js · desk-companion-prototype.html · privacy.html');
  process.exit(2);
}
const load = (src) => new Function(src.replace(/^export (function|const) /mg, '$1 ') +
  '\nreturn { CHAT_SERVER_KEEP_MS, CHAT_CURSOR_MARGIN_MS, CHAT_FIRST_LIMIT, CHAT_KEEP_MAX, CLEAR_SYS, CLEAR_MARK, chatOrder, mergeMsgs, applyClear, capList, sinceOf, keepsLocal, tabsToDrop, createChatHistory };')();
const M = load(MOD);

say('§1 순수 함수');
const m = (id, ts, o) => Object.assign({ id, ts, name: 'a', text: id }, o || {});
chk(JSON.stringify([m('k2', 100), m('k1', 200)].sort(M.chatOrder).map(x => x.id)) === '["k2","k1"]', '순서는 서버 ts 먼저(키는 보낸 사람 시계라 믿지 않는다)');
chk(JSON.stringify([m('b', 5), m('a', 5)].sort(M.chatOrder).map(x => x.id)) === '["a","b"]', 'ts 가 같으면 id 로 — 늘 결말이 있다');
const mg = M.mergeMsgs([m('a', 1), m('b', 2)], [m('b', 9), m('c', 3)]);
chk(mg.map(x => x.id).join() === 'a,c,b' && mg.find(x => x.id === 'b').ts === 9, '합치기 — 같은 id 는 나중 것(ts 확정값)이 이기고 겹치지 않는다');
const cl = M.applyClear([m('a', 1), m('b', 2), m('x', 3, { sys: 'clr' }), m('c', 4)]);
chk(cl.list.map(x => x.id).join() === 'x,c' && cl.dropped.join() === 'a,b', '★ 지우기 표시 줄보다 앞은 버리고 표시 줄 · 그 뒤는 남긴다');
chk(M.applyClear([m('a', 1)]).dropped.length === 0, '표시 줄이 없으면 그대로');
chk(M.sinceOf([]) === null && M.sinceOf([m('a', 10000000), m('b', 20000000)]) === 20000000 - M.CHAT_CURSOR_MARGIN_MS, '커서 = 가장 늦은 ts − 여유(같은 ts · 늦게 확정된 줄) · 저장 없으면 null(처음 받기)');
chk(M.keepsLocal('WORK-AB12', 'workingroom') && M.keepsLocal('SCRT-AB12', 'togetherroom') && !M.keepsLocal('PLAY-AB12', 'togetherroom') && !M.keepsLocal(null, 'workingroom'),
  '★ 이 PC 저장 — 워킹룸 · 시크릿룸은 저장 · 공용 투게더룸은 안 함');
chk(M.tabsToDrop({ s1: 10, s2: 20 }, { s1: { ts: 10 } }).join() === 's2' && M.tabsToDrop({ s1: 10 }, { s1: { ts: 11 } }).join() === 's1',
  '채널 정리 — 지운 채널 · 같은 자리(s1)에 새로 만든 채널은 저장을 비운다');
chk(M.CLEAR_MARK.sys === M.CLEAR_SYS && M.CLEAR_MARK.name.length <= 20 && M.CLEAR_MARK.text.length > 0, '지우기 표시 줄 — 옛 앱엔 평범한 한 줄(이름 · 글이 규칙 안)');

say('§2 기록 열기 (가짜 저장소 · 가짜 서버)');
function memStore(){
  const msgs = new Map(), tabs = new Map();
  const k = (r, t, id) => r + '\u0001' + t + '\u0001' + id;
  return {
    msgs, tabs,
    async load(r, t){ return [...msgs.entries()].filter(([key]) => key.startsWith(r + '\u0001' + t + '\u0001')).map(([, v]) => Object.assign({}, v)); },
    async put(r, t, list){ list.forEach(x => msgs.set(k(r, t, x.id), Object.assign({}, x))); },
    async del(r, t, ids){ ids.forEach(id => msgs.delete(k(r, t, id))); },
    async wipeTab(r, t){ for (const key of [...msgs.keys()]) if (key.startsWith(r + '\u0001' + t + '\u0001')) msgs.delete(key); tabs.delete(r + '\u0001' + t); },
    async wipeRoom(r){ for (const key of [...msgs.keys()]) if (key.startsWith(r + '\u0001')) msgs.delete(key); for (const key of [...tabs.keys()]) if (key.startsWith(r + '\u0001')) tabs.delete(key); },
    async wipeAll(){ msgs.clear(); tabs.clear(); },
    async count(){ return msgs.size; },
    async getTabs(r){ const o = {}; for (const [key, v] of tabs) if (key.startsWith(r + '\u0001')) o[key.split('\u0001')[1]] = v; return o; },
    async setTab(r, t, ts){ tabs.set(r + '\u0001' + t, ts); },
  };
}
const tick = () => new Promise(r => setImmediate(r));
async function run(){
  const store = memStore();
  let chan = 'workingroom', subs = [], sent = [];
  const H = M.createChatHistory({
    store, channel: () => chan,
    subscribeSince: (room, tab, since, onMsg, onReady, onFail) => { const s = { room, tab, since, onMsg, onReady, onFail, off: false }; subs.push(s); return () => { s.off = true; }; },
    clearLog: async (room, tab) => { sent.push({ room, tab }); return { ok: true }; },
    setTimeout: (f) => { Promise.resolve().then(f); return 1; },
  });
  let got = [];
  let close = H.open('WORK-AB12', 'general', l => got.push(l.map(x => x.id).join()));
  await tick();
  chk(subs.length === 1 && subs[0].since === null && got.length === 0, '★ 저장이 없으면 since=null(마지막 줄들) · 서버 첫 받기 전엔 안 그린다(빈 목록 → 입장 컷 오판 방지)');
  subs[0].onMsg(m('a', 1000)); subs[0].onMsg(m('b', 2000)); subs[0].onReady();
  await tick(); await tick();
  chk(got[got.length - 1] === 'a,b', '첫 받기가 끝나면 한 번에 그린다');
  chk(store.msgs.size === 2, '워킹룸은 이 PC 에 저장');
  subs[0].onMsg(m('b', 2500));   // ts 확정(child_changed)
  await tick(); await tick();
  chk(store.msgs.size === 2 && [...store.msgs.values()].find(x => x.id === 'b').ts === 2500, 'ts 가 확정되면 같은 줄을 고쳐 쓴다(겹치지 않음)');
  close();
  chk(!subs[0].off, '★ 닫아도 구독은 방에 있는 동안 둔다(이 PC 에 저장하는 방도 — 다시 열 때마다 받지 않는다)');
  got = [];
  close = H.open('WORK-AB12', 'general', l => got.push(l.map(x => x.id).join()));
  chk(got[0] === 'a,b' && subs.length === 1, '★ 다시 열면 요청 없이 메모리에서 바로 그린다');
  close();
  H.dropMemory();   // 방을 나감(튕김 포함) — 다시 들어오면 저장분 + 그 뒤만
  chk(subs[0].off, '방을 나가면(dropMemory) 구독을 끊는다');
  // 다시 들어와 열기 — 서버에선 a 가 3일 지나 지워졌다고 치자(구독은 지운 줄을 안 넘긴다)
  got = [];
  close = H.open('WORK-AB12', 'general', l => got.push(l.map(x => x.id).join()));
  await tick(); await tick();
  chk(got[0] === 'a,b', '★ 다시 열면 저장분을 먼저 그린다 — 서버에서 3일이 지나 지워진 줄도 남아 있다');
  chk(subs[1].since === 2500 - M.CHAT_CURSOR_MARGIN_MS || subs[1].since === 0, '그 뒤만 이어 받는다(커서 = 저장된 마지막 ts − 여유)');
  subs[1].onMsg(m('b', 2500)); subs[1].onMsg(m('c', 3000)); subs[1].onReady();
  await tick(); await tick();
  chk(got[got.length - 1] === 'a,b,c' && store.msgs.size === 3, '여유 구간에서 다시 온 줄은 겹치지 않고 새 줄만 붙는다');
  // 방장 지우기
  const r = await H.clear('WORK-AB12', 'general');
  chk(r.ok && sent.length === 1 && sent[0].room === 'WORK-AB12' && sent[0].tab === 'general', '방장 [지우기] — 서버에 지우기만 부탁한다(표시 줄은 서버가 방 전원에 보낸다)');
  subs[1].onMsg({ id: 'z', ts: 4000, name: '알림', text: '🗑', sys: 'clr' });
  await tick(); await tick();
  chk(got[got.length - 1] === 'z' && store.msgs.size === 1, '★ 표시 줄을 받으면 그 앞을 화면 · 저장에서 모두 지운다(꺼져 있던 사람은 다음 접속 때 같은 길)');
  close();
  // 지난 기록을 못 받음 — 빈 대화로 끝내지 않는다(D5)
  {
    const fails = []; let lst = [];
    const cl = H.open('WORK-FA11', 'general', l => { lst = l; }, () => fails.push(1));
    await tick();
    const sf = subs[subs.length - 1];
    sf.onFail(new Error('down')); await tick(); await tick();
    chk(fails.length === 1 && lst.length === 0, '★ 서버 지난 기록을 못 받으면 onFail 을 부른다 — 받음(onReady)으로 그리지 않는다');
    cl();
  }
  // 투게더룸
  chan = 'togetherroom';
  got = [];
  H.open('PLAY-CD34', 'general', l => got.push(l.map(x => x.id).join()));
  await tick();
  const sp = subs[subs.length - 1];
  sp.onMsg(m('p', 1)); sp.onReady();
  await tick(); await tick();
  chk(got[got.length - 1] === 'p' && ![...store.msgs.keys()].some(k => k.startsWith('PLAY-CD34')), '★ 공용 투게더룸 — 화면엔 보이지만 이 PC 엔 저장 안 함');
  await H.wipeRoom('PLAY-CD34');
  chan = 'togetherroom';
  H.open('SCRT-EF56', 's1', () => {});
  await tick();
  const ss = subs[subs.length - 1];
  ss.onMsg(m('s', 1)); ss.onReady();
  await tick(); await tick();
  chk([...store.msgs.keys()].some(k => k.startsWith('SCRT-EF56\u0001s1')), '시크릿룸은 채널이 togetherroom 이어도 저장(코드 SCRT-)');
  // 채널 정리
  await H.syncTabs('SCRT-EF56', { s1: { name: 'a', ts: 10 } });
  chk(store.tabs.get('SCRT-EF56\u0001s1') === 10 && [...store.msgs.keys()].some(k => k.startsWith('SCRT-EF56\u0001s1')), '채널을 적어 둔다(아직 지우지 않음)');
  await H.syncTabs('SCRT-EF56', {});
  chk(![...store.msgs.keys()].some(k => k.startsWith('SCRT-EF56\u0001s1')), '★ 채널이 지워지면 그 채널 저장을 비운다');
  // 방 지우기 · 전부 지우기
  await store.put('WORK-AB12', 'general', [m('q', 1)]); await store.put('WORK-ZZ99', 'general', [m('w', 1)]);
  await H.wipeRoom('WORK-AB12');
  chk(![...store.msgs.keys()].some(k => k.startsWith('WORK-AB12')) && [...store.msgs.keys()].some(k => k.startsWith('WORK-ZZ99')), '방 지우기는 그 방만');
  chk(await H.count() === 1, '저장된 줄 수(설정 › 지우기 첫 누름)');
  await H.wipeAll();
  chk(await H.count() === 0, '전부 지우기(설정 · 계정 놓기)');
  // 채널마다 최근 CHAT_KEEP_MAX 줄 — 화면 · 이 PC 저장 둘 다
  let last = null;
  chan = 'workingroom';
  H.open('WORK-BIG1', 'general', l => { last = l; });
  await tick();
  const sb = subs[subs.length - 1];
  for (let i = 0; i < M.CHAT_KEEP_MAX + 5; i++) sb.onMsg(m('m' + String(i).padStart(5, '0'), 1000 + i));
  sb.onReady();
  await tick(); await tick();
  chk(M.CHAT_KEEP_MAX === 300 && last && last.length === M.CHAT_KEEP_MAX && last[0].id === 'm00005' && store.msgs.size === M.CHAT_KEEP_MAX,
    '★ 채널마다 최근 ' + M.CHAT_KEEP_MAX + '줄 — 화면도 이 PC 저장도, 넘으면 옛 줄부터 지운다');
  // 예전 앱이 상한 없이 쌓아 둔 저장 — 열면 최근 줄만 남기고 저장에서도 지운다
  store.msgs.clear();
  await store.put('WORK-OLD1', 'general', Array.from({ length: M.CHAT_KEEP_MAX + 20 }, (_, i) => m('o' + String(i).padStart(5, '0'), 2000 + i)));
  let last2 = null;
  H.open('WORK-OLD1', 'general', l => { last2 = l; });
  await tick(); await tick();
  chk(last2 && last2.length === M.CHAT_KEEP_MAX && last2[0].id === 'o00020' && store.msgs.size === M.CHAT_KEEP_MAX, '★ 예전에 상한 없이 쌓인 저장도 열 때 최근 ' + M.CHAT_KEEP_MAX + '줄로 줄인다');
  const cl = M.capList([m('a', 1), m('b', 2)]);
  chk(cl.list.length === 2 && cl.dropped.length === 0, '  상한 안이면 그대로');
}

/* §2-2 공용 투게더룸 메모리 — 방 · 탭마다 한 번만 받고, 닫힌 동안 온 줄도 들고, 방을 나가면 버린다.
   결과를 { 이름: 참 } 으로 돌려준다 — 같은 시나리오를 일부러 깬 모듈(mutants)에도 굴려 빨강이 나는지 본다. */
function dropAll(H){ H.dropMemory(); }
async function memScenario(Mod){
  const out = {};
  const store = memStore();
  let chan = 'togetherroom';
  const subs = [];
  const H = Mod.createChatHistory({
    store, channel: () => chan,
    subscribeSince: (room, tab, since, onMsg, onReady, onFail) => { const s = { room, tab, since, onMsg, onReady, onFail, off: false }; subs.push(s); return () => { s.off = true; }; },
    clearLog: async () => ({ ok: true }),
    setTimeout: (f) => { Promise.resolve().then(f); return 1; },
  });
  const R = 'PLAY-MM01';
  let got = [];
  let close = H.open(R, 'general', l => got.push(l.map(x => x.id).join()));
  await tick();
  const g = subs[0];
  g.onMsg(m('a', 1000)); g.onMsg(m('b', 2000)); g.onReady();
  await tick(); await tick();
  out.firstFetch = subs.length === 1 && g.since === null && got[got.length - 1] === 'a,b';
  close();
  out.subAliveAfterClose = !g.off;
  g.onMsg(m('c', 3000));   // 대화창이 닫힌 동안 온 줄
  await tick(); await tick();
  got = [];
  close = H.open(R, 'general', l => got.push(l.map(x => x.id).join()));
  out.reopenImmediate = got[0] === 'a,b,c';   // 기다리지 않고 바로(같은 호출 안에서) 그린다 — 닫힌 동안 온 c 도
  await tick(); await tick();
  out.reopenNoRequest = subs.length === 1;
  g.onMsg(m('d', 4000)); await tick(); await tick();
  out.liveWhileOpen = got[got.length - 1] === 'a,b,c,d';
  close();
  out.notStored = ![...store.msgs.keys()].some(k => k.startsWith(R));
  // 탭 바꾸기 — 탭마다 한 번
  close = H.open(R, 's1', () => {});
  await tick();
  out.tabOwnFetch = subs.length === 2 && subs[1].tab === 's1';
  subs[1].onMsg(m('s', 1)); subs[1].onReady(); await tick(); await tick();
  close();
  got = [];
  close = H.open(R, 'general', l => got.push(l.map(x => x.id).join()));
  const backNow = got[0];
  await tick(); await tick();
  out.tabBackNoRequest = subs.length === 2 && backNow === 'a,b,c,d';
  // 방장 지우기 표시 줄 — 메모리 목록에서도 앞을 버린다
  g.onMsg({ id: 'z', ts: 5000, name: '알림', text: '🗑', sys: 'clr' }); await tick(); await tick();
  out.clearApplies = got[got.length - 1] === 'z';
  close();
  // 채널 삭제 — 그 탭 메모리를 버리고, 다시 열면 다시 받는다
  await H.syncTabs(R, { s1: { name: 'x', ts: 10 } });
  out.tabKeptWhileListed = !subs[1].off;
  await H.syncTabs(R, {});
  out.tabDeleteDrops = subs[1].off && !g.off;
  H.open(R, 's1', () => {})(); await tick();
  out.tabDeleteRefetch = subs.length === 3 && subs[2].tab === 's1';
  // 방을 나감 — 메모리를 버리고, 다시 들어오면 한 번 다시 받는다
  H.dropMemory();
  out.leaveUnsubs = g.off && subs[2].off;
  got = [];
  H.open(R, 'general', l => got.push(l.map(x => x.id).join()));
  await tick();
  out.leaveRefetch = subs.length === 4 && subs[3].since === null && got.length === 0;
  subs[3].onReady(); await tick(); await tick();
  // 다른 방에 들어감 — 앞 방 메모리는 버린다
  H.open('PLAY-OT02', 'general', () => {}); await tick();
  out.otherRoomDrops = subs[3].off && subs.length === 5;
  // 첫 받기 실패 — «못 불러옴» 을 알리고, 저절로 다시 받지 않으며, 다음에 열 때 다시 받는다
  const fails = [];
  H.open('PLAY-FA03', 'general', () => {}, () => fails.push(1)); await tick();
  const sf = subs[subs.length - 1], before = subs.length;
  sf.onFail(); await tick(); await tick();
  out.failNotifies = fails.length === 1 && sf.off && subs.length === before;
  H.open('PLAY-FA03', 'general', () => {}, () => fails.push(1)); await tick();
  out.failRefetchOnOpen = subs.length === before + 1 && subs[subs.length - 1].since === null;
  // 상한 — 메모리도 채널마다 최근 CHAT_KEEP_MAX 줄
  let last = null;
  H.open('PLAY-BIG4', 'general', l => { last = l; }); await tick();
  const sb = subs[subs.length - 1];
  for (let i = 0; i < Mod.CHAT_KEEP_MAX + 5; i++) sb.onMsg(m('m' + String(i).padStart(5, '0'), 1000 + i));
  sb.onReady(); await tick(); await tick();
  out.memCap = last && last.length === Mod.CHAT_KEEP_MAX && last[0].id === 'm00005';
  // 시크릿룸(이 PC 에 저장하는 방)도 방에 있는 동안 메모리 — 닫아도 구독을 두고 다시 열면 묻지 않는다
  const cs = H.open('SCRT-PS05', 'general', () => {}); await tick(); await tick();
  const sp = subs[subs.length - 1];
  sp.onMsg(m('p1', 100000)); sp.onReady(); await tick(); await tick();
  cs();
  out.persistedKeepsSub = sp.room === 'SCRT-PS05' && !sp.off;
  const n0 = subs.length;
  const pgot = [];
  H.open('SCRT-PS05', 'general', l => pgot.push(l.map(x => x.id).join())); await tick();
  out.persistedReopenNoRequest = subs.length === n0 && pgot[0] === 'p1';
  out.persistedStored = [...store.msgs.keys()].some(k => k.startsWith('SCRT-PS05\u0001general'));
  // 다시 붙음 — 보고 있는 탭은 지금 마지막 시각 뒤만 · 닫힌 탭은 «낡음» 으로 두었다 다음에 열 때
  H.open('SCRT-PS05', 's1', () => {})(); await tick(); await tick();
  const s1 = subs[subs.length - 1];
  s1.onMsg(m('q1', 200000)); s1.onReady(); await tick(); await tick();
  const n1 = subs.length;
  H.reconnected('PLAY-NO99');
  out.reconnectOtherRoomIgnored = subs.length === n1;
  H.reconnected('SCRT-PS05');
  const rg = subs[subs.length - 1];
  out.reconnectOpenTab = subs.length === n1 + 1 && rg.tab === 'general' && rg.since === 100000 - Mod.CHAT_CURSOR_MARGIN_MS && sp.off;
  rg.onMsg(m('p1', 100000)); rg.onMsg(m('p2', 300000)); rg.onReady(); await tick(); await tick();
  out.reconnectMerges = pgot[pgot.length - 1] === 'p1,p2';
  out.reconnectClosedTabWaits = subs.length === n1 + 1 && !s1.off;
  // 닫힌 탭 구독은 살아 있다 — 다시 붙은 뒤 60초 넘게 지나 새 줄이 와도, 열 때는 다시 붙을 때의 시각 뒤부터(끊긴 동안 줄을 받으려고)
  s1.onMsg(m('q9', 500000)); await tick(); await tick();
  H.open('SCRT-PS05', 's1', () => {}); await tick();
  const rs = subs[subs.length - 1];
  out.staleRefetchOnOpen = subs.length === n1 + 2 && rs.tab === 's1' && s1.off;
  out.staleKeepsGap = rs.since === 200000 - Mod.CHAT_CURSOR_MARGIN_MS;
  H.open('SCRT-PS05', 's1', () => {}); await tick();
  out.staleOnce = subs.length === n1 + 2;
  // 다시 받기 실패 — «못 불러옴» 을 알리고 탭을 버린다(다음에 열 때 다시)
  const rf = [];
  H.open('SCRT-PS05', 'general', () => {}, () => rf.push(1));
  H.reconnected('SCRT-PS05');
  const rgf = subs.filter(x => x.tab === 'general').pop();
  rgf.onFail(); await tick();
  out.reconnectFailNotifies = rf.length >= 1 && rgf.off;
  dropAll(H);
  const newest = () => subs[subs.length - 1];
  const stored = (room, id) => store.msgs.has(room + '\u0001general\u0001' + id);
  const ticks = async () => { await tick(); await tick(); };
  // 닫힌 시크릿룸 탭 → 다시 붙음 → 새 줄 → 방을 나감 → 다시 열기 — 저장에 구멍이 없어 끊기기 전 마지막 시각 뒤부터 받는다
  H.open('SCRT-GP06', 'general', () => {})(); await ticks();
  const ga = newest(); ga.onMsg(m('a6', 100000)); ga.onReady(); await ticks();
  H.reconnected('SCRT-GP06');
  ga.onMsg(m('c6', 400000)); await ticks();
  out.gapNotStored = stored('SCRT-GP06', 'a6') && !stored('SCRT-GP06', 'c6');
  H.dropMemory();
  H.open('SCRT-GP06', 'general', () => {}); await ticks();
  out.gapRefetchAfterLeave = newest().room === 'SCRT-GP06' && newest().since === 100000 - Mod.CHAT_CURSOR_MARGIN_MS;
  dropAll(H);
  // 열린 시크릿룸 탭 → 다시 붙음 → 새 줄 → 다시 받기 실패 — 새 줄은 저장하지 않았고 다시 열면 구멍부터
  H.open('SCRT-GP09', 'general', () => {}); await ticks();
  const ha = newest(); ha.onMsg(m('a9', 100000)); ha.onReady(); await ticks();
  H.reconnected('SCRT-GP09');
  const hb = newest(); hb.onMsg(m('c9', 400000)); await ticks();
  out.heldWhileGap = stored('SCRT-GP09', 'a9') && !stored('SCRT-GP09', 'c9');
  hb.onFail(); await ticks();
  H.open('SCRT-GP09', 'general', () => {}); await ticks();
  out.failKeepsGap = newest().since === 100000 - Mod.CHAT_CURSOR_MARGIN_MS;
  newest().onMsg(m('b9', 200000)); newest().onMsg(m('c9', 400000)); newest().onReady(); await ticks();
  out.gapFilledStored = stored('SCRT-GP09', 'b9') && stored('SCRT-GP09', 'c9');
  dropAll(H);
  // 열린 탭 → 다시 붙음(GET 붙잡음) → 새 줄 → 또 다시 붙음 — 두 번째 받기도 끊기기 전 마지막 시각 뒤부터(b 를 건너뛰지 않음)
  let olist = [];
  H.open('PLAY-GP07', 'general', l => { olist = l.map(x => x.id); }); await ticks();
  const oa = newest(); oa.onMsg(m('a7', 100000)); oa.onReady(); await ticks();
  H.reconnected('PLAY-GP07');
  const ob = newest(); ob.onMsg(m('c7', 400000)); await ticks();
  H.reconnected('PLAY-GP07');
  const oc = newest();
  out.overlapKeepsGap = ob.off && oc !== ob && oc.since === 100000 - Mod.CHAT_CURSOR_MARGIN_MS;
  oc.onMsg(m('b7', 200000)); oc.onReady(); await ticks();
  out.overlapFills = olist.join() === 'a7,b7,c7';
  dropAll(H);
  // 첫 받기 중에 창을 닫고 다시 붙음 — 건너뛰지 않고 다시 받는다
  H.open('PLAY-GP08', 'general', () => {})(); await ticks();
  const fa = newest();
  H.reconnected('PLAY-GP08');
  out.reconnectDuringFirstFetch = fa.off && newest() !== fa && newest().room === 'PLAY-GP08' && newest().since === null;
  dropAll(H);
  chan = 'workingroom';
  return out;
}
const MEM_LABEL = {
  firstFetch: '방에 들어와 처음 열면 한 번 받는다(since=null)', subAliveAfterClose: '★ 대화창을 닫아도 구독은 열어 둔다(닫힌 동안 온 줄을 받으려고)',
  reopenNoRequest: '★ 다시 열면 서버에 묻지 않는다', reopenImmediate: '★ 다시 열면 메모리를 바로 그린다 — 닫힌 동안 온 줄까지',
  liveWhileOpen: '연 뒤 새 줄도 그대로 붙는다', notStored: '이 PC 에는 여전히 저장하지 않는다',
  tabOwnFetch: '다른 탭은 그 탭에서 처음 한 번 받는다', tabBackNoRequest: '★ 앞 탭으로 돌아오면 묻지 않고 바로 그린다',
  clearApplies: '방장 지우기 표시 줄 — 메모리에서도 그 앞을 버린다', tabKeptWhileListed: '채널이 남아 있으면 메모리를 둔다',
  tabDeleteDrops: '★ 채널이 지워지면 그 탭 메모리만 버린다', tabDeleteRefetch: '지운 자리 탭을 다시 열면 다시 받는다',
  leaveUnsubs: '★ 방을 나가면(dropMemory) 구독을 모두 끊는다', leaveRefetch: '★ 다시 들어오면 처음 한 번 다시 받는다(받기 전엔 안 그림)',
  otherRoomDrops: '다른 방을 열면 앞 방 메모리를 버린다', failNotifies: '★ 첫 받기 실패 — onFail 한 번 · 구독을 끊고 저절로 다시 받지 않는다',
  failRefetchOnOpen: '★ 실패한 뒤 다시 열면 다시 받는다(받은 것으로 치지 않았다)', memCap: '메모리도 채널마다 최근 ' + M.CHAT_KEEP_MAX + '줄',
  persistedKeepsSub: '★ 시크릿룸(이 PC 저장)도 닫아도 구독을 둔다', persistedReopenNoRequest: '★ 시크릿룸도 다시 열면 묻지 않고 메모리를 바로 그린다',
  persistedStored: '시크릿룸은 받은 줄을 이 PC 에도 저장한다(껐다 켤 때)',
  reconnectOtherRoomIgnored: '다른 방의 다시 붙음은 건드리지 않는다', reconnectOpenTab: '★ 다시 붙으면 보고 있는 탭은 마지막 시각 뒤만 다시 받는다(처음부터 아님)',
  reconnectMerges: '다시 받은 줄은 겹치지 않고 붙는다', reconnectClosedTabWaits: '★ 닫힌 탭은 다시 붙어도 지금 받지 않는다(낡음 표시만)',
  staleRefetchOnOpen: '★ 낡은 탭은 다음에 열 때 마지막 시각 뒤만 받는다', staleOnce: '낡음은 한 번 받으면 풀린다',
  gapNotStored: '★ 시크릿룸 — 다시 붙은 뒤 gap 을 채우기 전 온 줄은 저장하지 않는다(저장에 구멍이 안 생김)',
  gapRefetchAfterLeave: '★ 닫힌 시크릿룸 탭 → 다시 붙음 → 새 줄 → 방을 나감 → 다시 열기 — 끊기기 전 마지막 시각 뒤부터 받는다',
  heldWhileGap: '열린 시크릿룸 탭도 gap 을 채우기 전 새 줄은 저장하지 않는다',
  failKeepsGap: '★ 다시 받기가 실패해 탭을 버려도 다시 열면 구멍부터 받는다',
  gapFilledStored: 'gap 을 채우면 그동안 둔 줄까지 저장한다',
  overlapKeepsGap: '★ 다시 받는 중(GET 붙잡음) 새 줄 → 또 다시 붙음 — 끊기기 전 마지막 시각 뒤부터 다시 받는다',
  overlapFills: '그 받기가 끝나면 끊긴 동안 줄(b)까지 다 있다',
  reconnectDuringFirstFetch: '★ 첫 받기 중에 다시 붙으면 건너뛰지 않고 다시 받는다',
  staleKeepsGap: '★ 닫힌 탭 → 다시 붙음 → 60초 넘게 뒤 새 줄 → 다시 열기 — 다시 붙을 때의 시각 뒤부터 받는다(끊긴 동안 줄이 빠지지 않음)',
  reconnectFailNotifies: '다시 받기가 실패하면 «못 불러옴» 을 알리고 탭을 버린다',
};
async function runMemory(){
  say('§2-2 공용 투게더룸 메모리 기록');
  const r = await memScenario(M);
  for (const k of Object.keys(MEM_LABEL)) chk(r[k] === true, MEM_LABEL[k]);
  say('§2-3 mutation test — 아래를 되돌리면 §2-2 가 빨강이어야 한다');
  const mutants = [
    ['열 때마다 받으면(예전)', ['    return openMemory(room, tab, onList, onFail);\n  }', '    dropTab(tab); return openMemory(room, tab, onList, onFail);\n  }'], ['reopenNoRequest', 'persistedReopenNoRequest']],
    ['다시 붙어도 안 받으면', ['if(box.views.size || box.fetching) follow(room, tab, box);', 'if(box.views.size || box.fetching){}'], ['reconnectOpenTab']],
    ['다시 붙으면 처음부터 받으면', ['const since = earlier(box.gap, sinceOf(box.list));', 'const since = null;'], ['reconnectOpenTab']],
    ['닫힌 탭도 다시 붙을 때 바로 받으면', ['      else box.gap = earlier(box.gap, sinceOf(box.list));', '      else follow(room, tab, box);'], ['reconnectClosedTabWaits']],
    ['낡은 탭을 열 때 안 받으면', ['if(box && box.gap !== undefined && !box.fetching && !box.loading) follow(room, tab, box);', ''], ['staleRefetchOnOpen']],
    ['since 를 list 로만 재면(끊긴 동안 줄이 빠짐)', ['const since = earlier(box.gap, sinceOf(box.list));', 'const since = sinceOf(box.list);'], ['staleKeepsGap', 'overlapKeepsGap']],
    ['gap 을 채우기 전 줄도 저장하면', ['          if(box.gap !== undefined) box.held.push(...kept);\n          else if(kept.length) store.put(room, tab, kept);', '          if(kept.length) store.put(room, tab, kept);'], ['gapNotStored', 'gapRefetchAfterLeave', 'heldWhileGap', 'failKeepsGap']],
    ['채운 뒤 둔 줄을 저장하지 않으면', ['        if(box.persist && kept.length) store.put(room, tab, kept);', ''], ['gapFilledStored']],
    ['받는 중인 닫힌 탭은 다시 붙음을 건너뛰면', ['if(box.views.size || box.fetching) follow(room, tab, box);', 'if(box.views.size) follow(room, tab, box);'], ['reconnectDuringFirstFetch']],
    ['닫을 때 구독도 끊으면', ['return () => { box.views.delete(view); };', 'return () => { box.views.delete(view); dropTab(tab); };'], ['subAliveAfterClose', 'reopenNoRequest']],
    ['방을 나갈 때 안 버리면', ['for(const t of Array.from(mem.keys())) dropTab(t);\n    memRoom = null; memTabs = {};', ''], ['leaveUnsubs', 'leaveRefetch']],
    ['실패를 받은 것으로 치면', ['if(box.list.length && !box.ready) views.forEach(v => v.onList(box.list));\n        dropTab(tab);', 'if(box.list.length && !box.ready) views.forEach(v => v.onList(box.list));'], ['failRefetchOnOpen']],
    ['채널 삭제에 메모리를 안 버리면', ['drop.forEach(dropTab);', ''], ['tabDeleteDrops', 'tabDeleteRefetch']],
  ];
  for (const [name, [from, to], must] of mutants) {
    if (MOD.indexOf(from) < 0) { chk(false, 'mutation test — 원본에서 바꿀 글을 못 찾음: ' + name); continue; }
    let mr = {};
    try { mr = await memScenario(load(MOD.replace(from, to))); } catch (_) { mr = {}; }
    chk(must.every(k => mr[k] !== true), 'mutation test — ' + name + ' → ' + must.join(' · ') + ' 빨강');
  }
}

run().then(runMemory).then(() => {
  say('§3 연결 · 배선');
  chk(/import \{ createChatHistory, createIdbChatStore \} from "\.\/(?:(?:\.\.\/)?[\w-]+\/)?chat-history\.js"/.test(FI),
    'firebase-init 은 chat-history.js 를 연결만');
  chk(/subscribeSince: \(room, tab, since, onMsg, onReady, onFail\) => window\.TwChatRt\.store\.subscribeSince\(room, tab, since, onMsg, onReady, onFail\)/.test(FI) && /clearLog: \(room, tab\) => window\.TwChatRt\.store\.clear\(room, tab\)/.test(FI) && !/sendLog:/.test(FI),
    '★ 이어 받기 · 방장 지우기는 대화 포트(chat-rt.js — 시각 since · 서버 표시 줄) · 표시 줄을 앱이 따로 쓰지 않는다');
  chk(/indexedDB/.test(FI) && /firebaseConfig\.databaseURL/.test(FI), '저장 DB 이름에 DB 주소 — 운영 · dev 가 섞이지 않는다');
  chk(/bindSettings\(document/.test(FI) && /id="progChatHistWipe"/.test(HTML), '설정 › 시스템 [이 PC 에 저장된 대화 지우기]');
  const leave = (APP.match(/async function doLeaveRoom\(opt\)\{[\s\S]*?_clearHiddenSeats\(\);/) || [''])[0];
  chk(/const chatHist = window\.firebaseAPI && firebaseAPI\.chatHistory;\s*if\(chatHist\)\{\s*chatHist\.dropMemory\(\);/.test(leave), '★ 방을 나가면(튕김 포함) 공용 투게더룸 메모리 기록을 늘 버린다');
  chk(/session\.onReset\(\(\)=>\{ TwChatRt\.store\.reset\(\); firebaseAPI\.chatHistory\.dropMemory\(\);/.test(APP), '★ 계정이 바뀌면(대화 포트 reset 이 구독을 비움) 메모리 기록도 버린다');
  chk(/opt && opt\.wipeChat === true/.test(leave) && /wipeRoom\(_leftRoom\)/.test(leave), '★ 방 나가기는 opt.wipeChat === true 일 때만 그 방 저장을 지운다(클릭 이벤트가 opt 로 와도 안 지움)');
  chk(/inviteLeave'\)\.onclick=\(\)=>doLeaveRoom\(\{ wipeChat: true \}\)/.test(APP) && /fsInviteLeaveBtn\.onclick=\(\)=>doLeaveRoom\(\{ wipeChat: true \}\)/.test(APP),
    '[나가기] 버튼 둘 — 지운다');
  chk(/_roomDisbanding = false; \}\);/.test(APP) && /doLeaveRoom\(\{ wipeChat: true \}\)\)\.catch\(\(\)=>\{\}\)\.then\(\(\)=>\{ window\._roomDisbanding/.test(APP), '방 해산 — 지운다');
  chk(/^twNav\.on\(twNav\.NAV\.LEAVE_ROOM, doLeaveRoom\);/m.test(APP), '  창 열기 통로의 방 나가기는 doLeaveRoom 그대로(부탁할 때 인자를 안 넘기면 기록을 안 지운다)');
  const noWipe = [/function _onDeviceSessionLost\(kind\)\{[\s\S]{0,400}?twNav\.go\(twNav\.NAV\.LEAVE_ROOM\)\)/,   /* 창 열기 통로로 나간다 — 걸린 함수가 인자 없는 doLeaveRoom(모듈 순환 끊기 6) */
    /TwErrorCodes\.notify\('E-ROOM-10', code\); \}\s*Promise\.resolve\(doLeaveRoom\(\)\)/];
  chk(noWipe.every(re => re.test(APP)), '★ 튕김(다른 기기 로그인 · 서버 끊김 · 관리자 종료)은 안 지운다 — 다시 들어오면 이어진다');
  chk(/chatHistory\(\)\.open\(room, tab, _onList, histFail\)/.test(APP) && /const histFail = \(e\)=>\{\s*if\(_chatReadRoom !== key\) return;/.test(APP) && !/chatNet\.subscribeLog\(room, _onList/.test(APP) && /firebaseAPI\.chatHistory\.clear\(room, (?:chatUiMod\(\)\.)?_chatMyTabId\(\)\)/.test(APP) && /chatHistory(?:\(\))?\.syncTabs\(room, _chatTabMeta\(\)\)/.test(APP) && /chatHistory\.wipeAll\(\)/.test(APP),
    'app.js 배선 — 열기 · 방장 지우기 · 채널 정리 · 계정 놓기');
  /* 규칙 chatLog · _chatTab 색인은 0.13 앱이 안 쓴다(대화는 API · realtime) — 규칙을 걷는 묶음이 같이 걷는다 */

  say('§4 처리방침 · 보관 값');
  chk(M.CHAT_SERVER_KEEP_MS === 3 * 24 * 3600 * 1000 && M.CHAT_KEEP_MAX === 300, '앱 보관 값 — 서버 3일 · 이 PC 채널마다 300줄');
  chk(/3일/.test(PRIV) && /이 PC|이용자 PC/.test(PRIV) && /대화 기록/.test(PRIV), '처리방침 — 서버 3일 · PC 저장 · 지우는 법');
  say('\n' + (fail ? '✗ 통과 ' + pass + ' · 실패 ' + fail : '전부 통과 ✅ ' + pass + ' — 대화는 서버 3일 · 이 PC 에 채널마다 최근 300줄 남고, 지울 때만 지운다'));
  process.exit(fail ? 1 : 0);
}).catch(e => { say('  ✗ 검사가 던졌다: ' + (e && e.stack || e)); process.exit(1); });
