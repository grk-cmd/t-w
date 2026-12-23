/* sim-room-rt.js — 🛰 방 포트(room/room-rt.js) 검사 — 진짜 연결 공통부(realtime-link.js) · 진짜 rt-hub.js · 가짜 웹소켓 · 가짜 시계로 그대로 돌린다
   ・1절: 입장 — join.me 에 userId · lic · name · level 없음 · 받은 patch 의 name:null · 탭 s1 → S1 · create 그대로 · welcome → 친구 객체(userId = userCode · 탭 · 말풍선 자리) · meta 탭 키
   ・2절: 연결 전 입장 — 붙으면 그때 join · 연결이 꺼져 있으면 바로 'off' · 안 붙으면 시간 초과
   ・3절: 보내기 — 바뀐 칸만 · 집중 상태 1초에 한 번 · def 따로 · 탭 말풍선 tab:'S1' · 받은 patch 의 탭은 앱 id
   ・4절: 찌르기 — 방 전원 찌르기 all · 나 찌르기 · 끊긴 동안 들고 있다가 다시 붙으면 보냄(15초 넘은 것은 버림)
   ・5절: 끊김 — 다시 붙으면 resume · resumed 면 전체 다시 · RECONNECT_NOTICE_MS(60초) 알림 · 돌아오면 거둠 · 90초 포기(onLost unreachable)
   ・5-2절: API 장애(방 서버는 살아 있음) — 4005 · readyTimeout 으로 못 붙는 동안은 90초에 놓지 않음(2분 · 10분) · 까닭이 바뀌면 예전처럼 놓음 ·
          다시 붙은 뒤 입장이 unavailable 이면 방 안에 둔 채 흩어 늘리며 다시(5~10 · 10~20초 …) · 다른 거절은 놓음 · 첫 입장의 unavailable 은 예전대로 · 계정 바꾸기(stop)면 놓음 · 시크릿룸도 같게
   ・5-3절: 알림 시간 넘긴 끊김 → READY → 입장 unavailable → 다시 입장 → welcome — welcome 전엔 re:false 없음 · welcome 에서 한 번 ·
          진짜 rt-status-ui 를 앱과 같은 차례(room-rt 가 먼저 hub.onState 구독)로 묶어 띠가 welcome 까지 한 번도 안 걷히고 «다시 연결됐어요» 는 welcome 때 한 번
   ・6절: 서버 판정 — 정원 거절 · resumeFailed → 전체 join · meta 기다리기(된 · 거절 · 이미 그 값) · music stale · 밀려남 · 관리자 종료 · 해산
   ・7절: 방 밖 · random(rid) · peek · 못 물으면 null · TwRoomRt.store(html 차례 글자 대조는 걷었다 · smoke 가 html 차례대로 싣는다)
   ・8절: mutation test */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0, quiet = false, qfail = 0;
const say = (s) => { if(!quiet) console.log(s); };
const chk = (ok, msg) => { if(quiet){ if(!ok) qfail++; return; } ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const pick = (names) => names.map(read).find((v) => v != null);
const at = (f, dir) => [f, 'parts/' + dir + '/' + f, 'app/parts/' + dir + '/' + f];
const SRC0 = {
  RT: pick(at('room-rt.js', 'room')),
  HUB: pick(at('rt-hub.js', 'realtime')),
  LINK: pick(at('realtime-link.js', 'realtime')),
  UI: pick(at('rt-status-ui.js', 'realtime')),   // 5-3절 — 방 안 «다시 연결 중» 띠를 진짜 구독 차례(room-rt 먼저)로 묶어 본다
};
for(const k of Object.keys(SRC0)) if(!SRC0[k]){ console.log('  ? 원본 못 찾음 — ' + k); process.exit(2); }
const loadLink = (src) => {
  const names = [...src.matchAll(/^export (?:const|function|async function) (\w+)/gm)].map((m) => m[1]);
  return new Function('Buffer', src.replace(/^export (const|function|async function) /gm, '$1 ') + '\nreturn {' + names.join(',') + '};')(Buffer);
};
const loadCls = (src) => { const m = { exports: {} }; new Function('module', 'window', src)(m, undefined); return m.exports; };

const tick = async () => { for(let i = 0; i < 20; i++) await Promise.resolve(); await new Promise((r) => setImmediate(r)); };
function mkClock(){
  const c = { t: 1_800_000_000_000, q: [], id: 0 };
  c.setTimeout = (f, ms) => { const h = { id: ++c.id, at: c.t + Math.max(0, ms | 0), f }; c.q.push(h); return h; };
  c.clearTimeout = (h) => { const i = c.q.indexOf(h); if(i >= 0) c.q.splice(i, 1); };
  c.setInterval = () => ({ iv: true });
  c.clearInterval = () => {};
  c.advance = async (ms) => {
    const end = c.t + ms;
    for(;;){
      await tick();
      c.q.sort((a, b) => a.at - b.at || a.id - b.id);
      const h = c.q[0];
      if(!h || h.at > end) break;
      c.t = h.at; c.q.shift(); h.f();
    }
    c.t = end;
    await tick();
  };
  return c;
}
function mkWS(){
  const socks = [];
  class FakeWS {
    constructor(url){ this.url = url; this.sent = []; this.closed = false; socks.push(this); }
    send(s){ if(this.closed) throw new Error('closed'); this.sent.push(JSON.parse(s)); }
    close(code){ if(this.closed) return; this.closed = true; if(this.onclose) this.onclose({ code: (typeof code === 'number') ? code : 1000 }); }
    kill(code, reason){ this.closed = true; if(this.onclose) this.onclose({ code, reason: reason || '' }); }
    open(){ if(this.onopen) this.onopen(); }
    /* 서버는 join · meta 의 답 · 오류에 요청의 rid 를 그대로 돌려준다 — 시험이 rid 를 안 적은 welcome · join 오류 · meta 오류에는 마지막 요청의 rid 를 채운다(rid: null 이면 일부러 뺀다) */
    msg(m){
      m = Object.assign({}, m);
      if(m.rid === null) delete m.rid;
      else if(!('rid' in m)){
        const src = (m.t === 'welcome' || (m.t === 'error' && m.ref === 'join')) ? this.lastOf('join') : (m.t === 'error' && m.ref === 'meta') ? this.lastOf('meta') : null;
        if(src && src.rid !== undefined) m.rid = src.rid;
      }
      if(this.onmessage) this.onmessage({ data: JSON.stringify(m) });
    }
    all(t){ return this.sent.filter((x) => x.t === t); }
    lastOf(t){ const a = this.all(t); return a[a.length - 1]; }
  }
  return { FakeWS, socks };
}

function mk(S){
  const L = loadLink(S.LINK), H = loadCls(S.HUB), R = loadCls(S.RT);
  const clock = mkClock();
  const { FakeWS, socks } = mkWS();
  const hub = H.createRtHub({
    createLink: L.createRealtimeLink, WebSocket: FakeWS, url: () => 'wss://realtime.together-working.com',
    getToken: async () => 'tok', getVersion: async () => '0.13.0', deviceId: () => 'dev-0001', newSession: () => 'sess01',
    now: () => clock.t, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, random: () => 0.5, log: { warn(){} },
  });
  const rt = R.createRoomRt({ hub, STATE: H.STATE, isDeviceOff: H.isDeviceOff, noticeMs: H.RECONNECT_NOTICE_MS, timing: () => null, random: () => 0.5,
    now: () => clock.t, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, setInterval: clock.setInterval, clearInterval: clock.clearInterval, log: { warn(){} } });
  return { H, R, hub, rt, clock, socks, last: () => socks[socks.length - 1] };
}
async function readyOn(e, code){
  await tick();
  const ws = e.last();
  ws.open(); await tick();
  ws.msg({ t: 'ready', pv: 2, now: e.clock.t, userCode: code || 'u1' });
  await tick();
  return ws;
}
/* 기다리는 약속 — 가짜 시계를 조금씩 돌려 시간 초과도 끝나게(망가뜨린 판이 영영 안 끝나 node 가 조용히 빠지지 않게) */
async function settle(p, clock){
  let done = false, val;
  p.then((v) => { done = true; val = v; }, () => { done = true; });
  for(let i = 0; i < 40 && !done; i++) await clock.advance(500);
  return done ? val : '__hang';
}
const ME = { def: { skin: 1 }, name: '나', state: 'focus', level: 3, userId: 'oldUid', lic: true, tab: 's1', awaySz: 0 };
const MEMBERS = { m2: { userCode: 'u2', name: '친구', state: 'idle', level: 5, tab: 'S2', def: { skin: 2 }, chat: { text: '안녕', ts: 5, tab: 'S1' } } };
const META = { channel: 'togetherroom', host: 'u2', open: false, chatOff: false, secret: false, tabs: { S1: { name: '공부', ts: 10 }, S2: { name: '영화', ts: 20 } }, since: 1 };
const hooksLog = () => { const L = []; return { L, h: {
  onMeta: (m) => L.push('meta'), onDisband: () => L.push('disband'), onReplaced: () => L.push('replaced'),
  onLost: (c) => L.push('lost:' + c), onReconnecting: (on) => L.push('re:' + on), onJoined: (r) => L.push('joined:' + r), onLeft: (r) => L.push('left:' + r),
} }; };
/* 붙은 연결에서 입장까지 — { e, p, ws, res, friends, hl } */
async function joined(S, o){
  const e = mk(S);
  e.hub.start();
  const ws = await readyOn(e, 'u1');
  const hl = hooksLog();
  const p = e.rt.makeProvider(hl.h, { create: (o && o.create) || null });
  let friends = null;
  const pre = p.serverNow();   // welcome 전 — 시계를 아직 모른다
  const jp = p.join('PLAY-AB12', Object.assign({}, ME), (f) => { friends = f; }, (pk) => { hl.L.push('poked:' + pk.type); });
  await tick();
  const wt = e.clock.t;
  ws.msg({ t: 'welcome', room: 'PLAY-AB12', memberId: 'm1', resume: 'R1', resumed: false, members: MEMBERS, meta: META, music: null, musicSeq: -1, now: e.clock.t + 500 });
  const res = await settle(jp, e.clock);
  await tick();
  return { e, p, ws, res, hl, pre, wt, get friends(){ return friends; } };
}

async function judge(S){
  say('── 1. 입장');
  try{
    const J = await joined(S, { create: { channel: 'togetherroom', open: true, title: '방' } });
    const jm = J.ws.all('join')[0];
    chk(jm && jm.room === 'PLAY-AB12' && jm.me && !('userId' in jm.me) && !('lic' in jm.me) && jm.me.tab === 'S1' && !('name' in jm.me) && !('level' in jm.me) && jm.me.def && jm.me.def.skin === 1,
      '★ join.me — userId · lic · name · level 없음(서버가 채운다 · pv 4) · 탭 s1 → S1 · def 실음');
    chk(jm && jm.create && jm.create.channel === 'togetherroom' && jm.create.title === '방', '  ↳ create 그대로');
    chk(J.res && J.res.ok === true && J.res.memberId === 'm1' && J.res.others === 1 && J.res.meta && J.res.meta.tabs.s1 && J.res.meta.tabs.s1.name === '공부' && !J.res.meta.tabs.S1,
      'welcome → { ok, memberId, others, meta } · meta.tabs 키는 앱 id(s1)');
    const f = J.friends && J.friends.m2;
    chk(f && f.userId === 'u2' && f.userCode === 'u2' && f.tab === 's2' && f.chatTab && f.chatTab.tab === 's1' && f.chatTab.text === '안녕' && !('chat' in f),
      '  ↳ 친구 객체 — userId = userCode · 탭 s2 · 탭 말풍선은 chatTab(s1)');
    chk(J.hl.L.indexOf('joined:PLAY-AB12') >= 0 && J.e.rt.roomCode() === 'PLAY-AB12' && J.e.rt.myCode() === 'u1', '  ↳ onJoined · roomCode · myCode(ready.userCode)');
    chk(Math.abs(J.p.serverNow() - (J.e.clock.t + 500)) <= 1, '  ↳ welcome.now 로 서버 시계를 맞춘다');
    chk(J.pre === null, '★ welcome 전에는 serverNow() 가 null — 기기 시계(0 보정)로 대신하지 않는다');
    chk(J.res && typeof J.res.serverNow === 'number' && Math.abs(J.res.serverNow - (J.wt + 500)) <= 1, '  ↳ 입장 결과에 들어온 순간의 서버 시각(serverNow)을 싣는다(presence 의 «들어오기 전 알림» 기준)');
  }catch(err){ chk(false, '1절 던짐 — ' + err.message); }

  say('── 2. 연결 전 입장');
  try{
    const e = mk(S);
    const p0 = e.rt.makeProvider({}, null);
    const r0 = await settle(p0.join('WORK-AB12', Object.assign({}, ME), () => {}), e.clock);
    chk(r0 && r0.ok === false && r0.code === 'off' && e.socks.length === 0, '연결이 꺼져 있으면(로그인 전) 바로 { ok:false, code:off }');
    e.hub.start();
    const p = e.rt.makeProvider({}, null);
    const jp = p.join('WORK-AB12', Object.assign({}, ME), () => {});
    await tick();
    chk(e.last().all('join').length === 0, '  ↳ 붙는 중에는 join 을 안 보낸다');
    const ws = await readyOn(e);
    chk(ws.all('join').length === 1, '  ↳ ready 가 오면 그때 join');
    ws.msg({ t: 'welcome', room: 'WORK-AB12', memberId: 'm9', resume: 'R', resumed: false, members: {}, meta: Object.assign({}, META, { channel: 'workingroom' }), music: null, musicSeq: -1, now: e.clock.t });
    const r = await settle(jp, e.clock);
    chk(r && r.ok === true, '  ↳ welcome 으로 끝남');
    const e2 = mk(S);
    e2.hub.start();
    const p2 = e2.rt.makeProvider({}, null);
    let r2 = null; p2.join('WORK-AB12', Object.assign({}, ME), () => {}).then((x) => { r2 = x; });
    await e2.clock.advance(e2.R.TIMING_DEFAULTS.joinWaitMs + 100);
    chk(r2 && r2.ok === false && r2.code === 'timeout', '  ↳ 끝내 안 붙으면 joinWaitMs 뒤 timeout');
  }catch(err){ chk(false, '2절 던짐 — ' + err.message); }

  say('── 3. 보내기');
  try{
    const J = await joined(S);
    const { p, ws, e } = J;
    p.update({ state: 'focus', level: 3, name: '나', tab: 's1', awaySz: 0 });
    chk(ws.all('patch').length === 0, '안 바뀐 칸은 안 보낸다');
    p.update({ state: 'idle', tab: 's2' });
    const pt = ws.lastOf('patch');
    chk(pt && pt.state === 'idle' && pt.tab === 'S2' && !('level' in pt), '바뀐 칸만 · 탭은 S2');
    p.update({ state: 'sleep' });
    chk(ws.all('patch').length === 1, '  ↳ 집중 상태는 1초에 한 번');
    await e.clock.advance(1000);
    chk(ws.all('patch').length === 2 && ws.lastOf('patch').state === 'sleep', '  ↳ 1초 뒤 마지막 값');
    p.update({ tab: null });
    chk(ws.lastOf('patch').tab === null, '  ↳ #일반은 tab:null(칸을 비움)');
    p.update({ def: { skin: 7 } });
    chk(ws.lastOf('def') && ws.lastOf('def').def.skin === 7, 'def 는 따로');
    p.update({ chatTab: { tab: 's1', text: '안녕', ts: 1 } });
    const cm = ws.lastOf('chat');
    chk(cm && cm.text === '안녕' && cm.tab === 'S1' && !('ts' in cm), '탭 말풍선 → chat{ tab:S1 } · ts 는 서버가');
    p.update({ chat: { text: '일반', fly: true } });
    chk(ws.lastOf('chat').text === '일반' && !('tab' in ws.lastOf('chat')) && ws.lastOf('chat').fly === true, '  ↳ #일반 말풍선은 tab 없음');
    ws.msg({ t: 'patch', memberId: 'm2', tab: 'S1', state: 'focus' });
    await tick();
    chk(J.friends.m2.tab === 's1' && J.friends.m2.state === 'focus', '받은 patch 의 탭은 앱 id');
    p.update({ name: '새이름', level: 9, state: 'focus' });
    await e.clock.advance(1000);
    chk(ws.all('patch').every((x) => !('name' in x) && !('level' in x)), '★ 보내는 patch 에 name · level 이 없다(앱이 실어도 거른다 · 서버 badRequest)');
    ws.msg({ t: 'patch', memberId: 'm2', name: null, level: 12 });
    await tick();
    chk(J.friends.m2.name === null && J.friends.m2.level === 12, '★ 서버가 보낸 patch{ name:null, level } — 이름 없음(null)을 그대로 · 레벨도 서버 값');
  }catch(err){ chk(false, '3절 던짐 — ' + err.message); }

  say('── 4. 찌르기');
  try{
    const J = await joined(S);
    const { p, ws, e } = J;
    p.poke('m2', 'pet');
    p.poke('m2', 'dance:wave');
    p.pokeSelf('bonk:1');
    const pk = ws.all('poke');
    chk(pk.length === 3 && pk[0].all === true && !('all' in pk[1]) && pk[2].to === 'm1', '방 전원 찌르기 all · 나머지는 대상만 · 나 찌르기 to = 내 자리');
    ws.msg({ t: 'poked', from: 'm2', to: 'm1', type: 'pet', ts: 9 });
    await tick();
    chk(J.hl.L.indexOf('poked:pet') >= 0, '  ↳ 내게 온 찌르기 → onPoked');
    ws.kill(1006); await tick();
    p.pokeSelf('dizzy');
    p.update({ chat: { text: '끊긴 동안' } });
    await e.clock.advance(1000);
    const ws2 = await readyOn(e);
    const rj = ws2.all('join')[0];
    chk(rj && rj.resume === 'R1' && !rj.me, '다시 붙으면 resume 으로');
    ws2.msg({ t: 'welcome', room: 'PLAY-AB12', memberId: 'm1b', resume: 'R2', resumed: true, members: MEMBERS, meta: META, music: null, musicSeq: -1, now: e.clock.t });
    await tick();
    const held = ws2.all('poke');
    chk(held.length === 1 && held[0].to === 'm1b' && ws2.all('chat').length === 1, '  ↳ 들고 있던 찌르기 · 말풍선을 보낸다(나 찌르기는 새 자리로)');
    chk(ws2.all('patch').length === 1 && ws2.all('def').length === 1, '  ↳ resumed — 지금 상태 전체 · def 를 한 번 다시');
  }catch(err){ chk(false, '4절 던짐 — ' + err.message); }

  say('── 5. 끊김');
  try{
    const J = await joined(S);
    const { ws, e, hl } = J;
    ws.kill(1006); await tick();
    const NOTICE = e.H.RECONNECT_NOTICE_MS;
    chk(NOTICE === 60000, 'rt-hub RECONNECT_NOTICE_MS 60초(방 안 · 런처 띠 같은 값 한 곳 · 서버 배포 끊김이 안 보이게)');
    await e.clock.advance(NOTICE - 1000);
    chk(hl.L.indexOf('re:true') < 0, 'RECONNECT_NOTICE_MS 전엔 조용히(서버 배포 끊김)');
    await e.clock.advance(1500);
    chk(hl.L.indexOf('re:true') >= 0, 'RECONNECT_NOTICE_MS 넘게 못 돌아오면 «다시 연결 중» 알림');
    let ws2 = null;
    for(let i = 0; i < 10 && !ws2; i++){ await e.clock.advance(1000); if(e.socks.length > 1 && !e.last().closed) ws2 = e.last(); }
    ws2 = await readyOn(e);
    chk(hl.L.indexOf('re:false') < 0 && ws2.all('join')[0] && ws2.all('join')[0].resume === 'R1', '  ↳ 연결이 돌아오면(READY) resume · «다시 연결 중» 은 아직 남김(입장 답 전)');
    ws2.msg({ t: 'welcome', room: 'PLAY-AB12', memberId: 'm1', resume: 'R1', resumed: true, members: MEMBERS, meta: META, music: null, musicSeq: -1, now: e.clock.t });
    await tick();
    chk(hl.L.filter((x) => x === 're:false').length === 1, '  ↳ welcome 에서 거둔다(re:false 한 번)');
    const J2 = await joined(S);
    J2.ws.kill(1006); await tick();
    // 다시 붙지 못하게 — 소켓을 계속 끊는다
    for(let i = 0; i < 120; i++){ await J2.e.clock.advance(1000); const w = J2.e.last(); if(w && !w.closed) w.kill(1006); }
    chk(J2.hl.L.indexOf('lost:unreachable') >= 0 && J2.e.rt.inRoom() === false, '90초 못 돌아오면 포기(onLost unreachable) · 방 밖');
    /* 🔒 놓지 않는 방(hooks.keepOnUnreachable — 시크릿룸): 오래 끊겨도 방 안 · 다시 붙으면 resume → 자리가 없으면 전체 입장 */
    const keepRun = async (SS) => {
      const e3 = mk(SS); e3.hub.start();
      const w3 = await readyOn(e3, 'u1');
      const h3 = hooksLog(); const asked = [];
      h3.h.keepOnUnreachable = (room) => { asked.push(room); return room === 'SCRT-AB12'; };
      const p3 = e3.rt.makeProvider(h3.h, { create: null });
      const jp3 = p3.join('SCRT-AB12', Object.assign({}, ME), () => {}, () => {});
      await tick();
      w3.msg({ t: 'welcome', room: 'SCRT-AB12', memberId: 'm1', resume: 'R1', resumed: false, members: MEMBERS, meta: Object.assign({}, META, { secret: true }), music: null, musicSeq: -1, now: e3.clock.t });
      await settle(jp3, e3.clock);
      w3.kill(1006); await tick();
      for(let i = 0; i < 200; i++){ await e3.clock.advance(1000); const w = e3.last(); if(w && !w.closed) w.kill(1006); }
      const r = { kept: e3.rt.inRoom() === true && h3.L.indexOf('lost:unreachable') < 0, asked: asked.length >= 1 && asked.every(c => c === 'SCRT-AB12') };
      /* 연결이 돌아온다 — resume 을 보내고, 서버가 자리를 이미 뺐으면(resumeFailed) 전체 입장 */
      let wb = null;
      for(let i = 0; i < 40 && !wb; i++){ await e3.clock.advance(1000); const w = e3.last(); if(w && !w.closed) wb = w; }
      wb = await readyOn(e3);
      const j1 = wb.all('join')[0];
      r.resume = !!j1 && j1.resume === 'R1' && j1.room === 'SCRT-AB12';
      wb.msg({ t: 'error', ref: 'join', code: 'resumeFailed', rid: j1 && j1.rid }); await tick();
      const j2 = wb.all('join')[1];
      r.full = !!j2 && j2.resume === undefined && !!j2.me;
      wb.msg({ t: 'error', ref: 'join', code: 'full', rid: j2 && j2.rid }); await tick();
      r.refused = h3.L.indexOf('lost:full') >= 0 && e3.rt.inRoom() === false;
      return r;
    };
    const K = await keepRun(S);
    chk(K.kept && K.asked, '★ 놓지 않는 방(시크릿룸)은 200초 끊겨도 방 안 — onLost 없음 · 판단은 hooks.keepOnUnreachable(방 코드)');
    chk(K.resume && K.full, '  ↳ 돌아오면 resume → 자리가 없으면(resumeFailed) 전체 입장으로 다시 들어간다');
    chk(K.refused, '  ↳ 그 입장이 거절되면(정원) 그때 방을 놓는다(onLost full)');
    /* 보통 방(secret 아님)은 hook 이 있어도 놓는다 · mutation test — 예외 줄을 빼면 시크릿룸도 놓는다 */
    const noKeep = S.RT.replace("        if(keepsOnUnreachable(P)) return;\n", '');
    const KM = noKeep !== S.RT ? await keepRun(Object.assign({}, S, { RT: noKeep })) : null;
    chk(!!KM && KM.kept === false, '  mutation test — 예외 줄을 빼면 시크릿룸도 90초에 놓는다 → 빨강');
    /* 연결이 멈추는 닫힘(점검 4006) · 이 PC 연결이 끊김(4004)은 시크릿룸이어도 바로 놓는다 — 예외는 «다시 붙는 중» 의 90초 포기에만 */
    const stopRun = async (SS, code, pre) => {
      const e4 = mk(SS); e4.hub.start();
      const w4 = await readyOn(e4, 'u1');
      const h4 = hooksLog(); h4.h.keepOnUnreachable = () => true;
      const p4 = e4.rt.makeProvider(h4.h, { create: null });
      const jp4 = p4.join('SCRT-AB12', Object.assign({}, ME), () => {}, () => {});
      await tick();
      w4.msg({ t: 'welcome', room: 'SCRT-AB12', memberId: 'm1', resume: 'R1', resumed: false, members: MEMBERS, meta: META, music: null, musicSeq: -1, now: e4.clock.t });
      await settle(jp4, e4.clock);
      if(pre) w4.msg(pre);
      w4.kill(code); await tick();
      return { L: h4.L, inRoom: e4.rt.inRoom() };
    };
    const SM = await stopRun(S, 4006), SD = await stopRun(S, 4004, { t: 'sessionLost' });
    chk(SM.L.indexOf('lost:maintenance') >= 0 && SM.inRoom === false && SD.L.indexOf('lost:sessionLost') >= 0 && SD.inRoom === false,
      '★ 놓지 않는 방이어도 연결이 멈추면(점검) · 이 PC 연결이 끊기면 바로 놓는다');
    /* room-entry.js 가 거는 판단 — 앱 공용 시크릿룸 판정(room-state.js isSecretCode) 한 곳을 부른다(자리비움 자동 퇴장 예외와 같은 근거) */
    const ENTRY = pick(at('room-entry.js', 'room')) || '', RSTATE = pick(at('room-state.js', 'room')) || '';
    const hk = (ENTRY.match(/\n    keepOnUnreachable: (\(room\)=>[^\n]*),\n/) || [])[1];
    let keepFn = null;
    try{ const w = {}; new Function('window', RSTATE)(w); keepFn = hk ? new Function('roomState', 'return (' + hk + ');')(w.TwRoomState) : null; }catch(_){}
    chk(!!keepFn && keepFn('SCRT-AB12') === true && keepFn('PLAY-AB12') === false && keepFn('WORK-AB12') === false && keepFn(null) === false && /roomState\.isSecretCode\(room\)/.test(hk || ''),
      '★ room-entry — 시크릿룸만 놓지 않는다(공용 판정 isSecretCode) · 보통 방 · 방 코드 없음은 예전처럼 90초에 놓는다');
  }catch(err){ chk(false, '5절 던짐 — ' + err.message); }

  say('── 5-2. API 장애 — 방 서버는 살아 있음');
  try{
    /* 새로 열리는 소켓을 code 로 끊으며 ms 동안 — API 가 토큰을 확인하지 못하는 동안(4005) · 네트워크 끊김(1006) */
    const refuse = async (e, ms, code) => { for(let i = 0; i < ms / 1000; i++){ await e.clock.advance(1000); const w = e.last(); if(w && !w.closed) w.kill(code); } };
    const nextOpen = async (e) => { const n0 = e.socks.length; for(let i = 0; i < 200 && (e.socks.length <= n0 || e.last().closed); i++) await e.clock.advance(1000); return readyOn(e); };
    const joinsOf = (w) => w.all('join');
    const run = async (downMs) => {
      const J = await joined(S);
      J.ws.kill(4005); await tick();
      await refuse(J.e, downMs, 4005);
      const r = { kept: J.e.rt.inRoom() === true && !J.hl.L.some((x) => x.indexOf('lost:') === 0) };
      const w = await nextOpen(J.e);
      const j1 = joinsOf(w)[0];
      r.resume = !!j1 && j1.resume === 'R1';
      w.msg({ t: 'welcome', room: 'PLAY-AB12', memberId: 'm1', resume: 'R1', resumed: true, members: MEMBERS, meta: META, music: null, musicSeq: -1, now: J.e.clock.t });
      await tick();
      r.back = J.e.rt.inRoom() === true && J.hl.L.indexOf('re:false') >= 0;
      return r;
    };
    const A2 = await run(120 * 1000), A10 = await run(600 * 1000);
    chk(A2.kept && A10.kept, '★ API 가 2분 · 10분 내려가 4005 로만 못 붙는 동안은 90초에 방을 놓지 않는다(onLost 없음 · 방 안)');
    chk(A2.resume && A2.back && A10.resume && A10.back, '  ↳ API 가 돌아와 붙으면 resume 으로 다시 들어가고 «다시 연결 중» 을 거둔다');
    { /* hello 뒤 ready 가 안 옴(readyTimeout — rt-hub 가 4005 와 같게 본다)도 놓지 않는다 */
      const J = await joined(S);
      J.ws.kill(4005); await tick();
      for(let i = 0; i < 200; i++){ await J.e.clock.advance(1000); const w = J.e.last(); if(w && !w.closed && !w.opened){ w.opened = true; w.open(); } }
      chk(J.e.rt.inRoom() === true && !J.hl.L.some((x) => x.indexOf('lost:') === 0), '  ↳ ready 기다림 시간 초과(readyTimeout)로 못 붙는 동안도 놓지 않는다');
    }
    { /* 까닭이 바뀜 — 처음 4005 뒤 네트워크 끊김(1006)만 이어지면 예전처럼 90초에 놓는다 */
      const J = await joined(S);
      J.ws.kill(4005); await tick();
      await refuse(J.e, 200 * 1000, 1006);
      chk(J.hl.L.indexOf('lost:unreachable') >= 0 && J.e.rt.inRoom() === false, '★ 못 붙는 까닭이 API 가 아니면(1006) 예전처럼 놓는다(onLost unreachable)');
    }
    { /* 다시 붙은 뒤 입장이 unavailable → 방 안에 둔 채 흩어 늘리며 다시 → ok */
      const J = await joined(S);
      J.ws.kill(1006); await tick();
      const w = await nextOpen(J.e);
      const n1 = joinsOf(w).length;
      w.msg({ t: 'error', ref: 'join', code: 'unavailable', rid: joinsOf(w)[n1 - 1].rid }); await tick();
      chk(J.e.rt.inRoom() === true && !J.hl.L.some((x) => x.indexOf('lost:') === 0), '★ 다시 붙은 뒤 입장(resume)이 unavailable → 방을 놓지 않는다(방 화면 그대로)');
      const reAt = J.hl.L.lastIndexOf('re:true');
      chk(reAt >= 0 && J.hl.L.lastIndexOf('re:false') < reAt, '★ unavailable 뒤 «다시 연결 중» 을 띄운다(re:true — 입장 전이라 내 칸이 남에게 안 간다)');
      J.p.update({ state: 'idle' }); await tick();
      chk(!w.all('patch').length, '  ↳ 기다리는 동안 바뀐 칸은 안 보낸다(입장 전 — welcome 뒤 보낸다)');
      await J.e.clock.advance(7400); w.msg({ t: 'pong' });
      const early = joinsOf(w).length === n1;
      await J.e.clock.advance(200);
      const j2 = joinsOf(w)[n1];
      chk(early && !!j2 && j2.resume === 'R1', '  ↳ 흩은 시간 뒤 다시 입장(첫 번째 5~10초 · 여기선 7.5초) · resume 그대로');
      w.msg({ t: 'error', ref: 'join', code: 'unavailable', rid: j2 && j2.rid }); await tick();
      await J.e.clock.advance(14800); w.msg({ t: 'pong' });
      const early2 = joinsOf(w).length === n1 + 1;
      await J.e.clock.advance(300);
      const j3 = joinsOf(w)[n1 + 1];
      chk(early2 && !!j3, '  ↳ 또 unavailable 이면 더 길게(두 번째 10~20초 · 여기선 15초)');
      w.msg({ t: 'welcome', room: 'PLAY-AB12', memberId: 'm1', resume: 'R2', resumed: true, members: MEMBERS, meta: META, music: null, musicSeq: -1, now: J.e.clock.t, rid: j3 && j3.rid });
      await tick();
      chk(J.e.rt.inRoom() === true && J.p._state.awaitingWelcome === false && J.p._state.rejoinTries === 0 && w.all('patch').length >= 1,
        '  ↳ 그다음 ok(welcome)면 그대로 방 안 · 다시 입장 횟수를 놓는다 · 기다린 칸을 보낸다');
      chk(J.hl.L.lastIndexOf('re:false') > J.hl.L.lastIndexOf('re:true'), '  ↳ welcome 이면 «다시 연결 중» 을 거둔다(re:false)');
      chk(loadCls(S.RT).rejoinDelayMs(0, 0) === 5000 && loadCls(S.RT).rejoinDelayMs(0, 0.999) < 10000 && loadCls(S.RT).rejoinDelayMs(9, 0) === 30000 && loadCls(S.RT).rejoinDelayMs(9, 0.999) < 60000,
        '  ↳ rejoinDelayMs — 첫 번째 5~10초 · 끝은 30~60초에서 멈춤');
      /* unavailable 이 아닌 거절은 예전대로 놓는다 */
      J.ws2 = w;
      w.kill(1006); await tick();
      const w2 = await nextOpen(J.e);
      w2.msg({ t: 'error', ref: 'join', code: 'full', rid: joinsOf(w2)[0].rid }); await tick();
      chk(J.hl.L.indexOf('lost:full') >= 0 && J.e.rt.inRoom() === false, '  ↳ 다시 입장이 다른 까닭(full)으로 거절되면 예전처럼 놓는다');
    }
    { /* 첫 입장의 unavailable 은 예전대로 — { ok:false, code:'unavailable' }(E-ROOM-08) */
      const e = mk(S); e.hub.start(); const w = await readyOn(e);
      const p = e.rt.makeProvider({}, null);
      const jp = p.join('WORK-AB12', Object.assign({}, ME), () => {}); await tick();
      w.msg({ t: 'error', ref: 'join', code: 'unavailable' });
      const r = await settle(jp, e.clock);
      chk(r && r.ok === false && r.code === 'unavailable' && e.rt.inRoom() === false, '첫 입장이 unavailable 이면 예전대로 실패로 돌려준다(방 밖)');
    }
    { /* 계정 바꾸기(stop) — API 기다림 중 · 다시 입장 기다림 중 어느 쪽이든 놓고 더 보내지 않는다 */
      const J = await joined(S);
      J.ws.kill(4005); await tick();
      await refuse(J.e, 100 * 1000, 4005);
      J.e.hub.stop(); await tick();
      chk(J.hl.L.indexOf('lost:off') >= 0 && J.e.rt.inRoom() === false, '★ API 기다림 중 계정 바꾸기(stop) → 방을 놓는다(lost off)');
      const K = await joined(S);
      K.ws.kill(1006); await tick();
      const w = await nextOpen(K.e);
      w.msg({ t: 'error', ref: 'join', code: 'unavailable', rid: joinsOf(w)[0].rid }); await tick();
      K.e.hub.stop(); await tick();
      const n = K.e.socks.reduce((a, x) => a + x.all('join').length, 0);
      await K.e.clock.advance(60 * 1000);
      chk(K.hl.L.indexOf('lost:off') >= 0 && K.e.socks.reduce((a, x) => a + x.all('join').length, 0) === n, '  ↳ 다시 입장 기다림 중 계정 바꾸기 → 놓고 더 입장하지 않는다');
    }
    { /* 시크릿룸도 같다 — 원래 놓지 않는 방 · 다시 입장 unavailable 에도 다시 묻는다 */
      const e = mk(S); e.hub.start(); const w0 = await readyOn(e, 'u1');
      const h = hooksLog(); h.h.keepOnUnreachable = () => true;
      const p = e.rt.makeProvider(h.h, { create: null });
      const jp = p.join('SCRT-AB12', Object.assign({}, ME), () => {}, () => {}); await tick();
      w0.msg({ t: 'welcome', room: 'SCRT-AB12', memberId: 'm1', resume: 'R1', resumed: false, members: MEMBERS, meta: Object.assign({}, META, { secret: true }), music: null, musicSeq: -1, now: e.clock.t });
      await settle(jp, e.clock);
      w0.kill(4005); await tick();
      await refuse(e, 300 * 1000, 4005);
      const w = await nextOpen(e);
      w.msg({ t: 'error', ref: 'join', code: 'unavailable', rid: joinsOf(w)[0].rid }); await tick();
      await e.clock.advance(8000);
      chk(e.rt.inRoom() === true && !h.L.some((x) => x.indexOf('lost:') === 0) && joinsOf(w).length === 2, '시크릿룸 — API 기다림 · 다시 입장 unavailable 모두 방 안 · 다시 묻는다');
    }
  }catch(err){ chk(false, '5-2절 던짐 — ' + err.message); }

  say('── 5-3. 알림 뒤 READY → unavailable → welcome — «다시 연결 중» 은 welcome 까지');
  try{
    const J = await joined(S);
    const U = loadCls(S.UI);
    /* 앱 차례 — room-rt(store)가 먼저 hub.onState 를 걸고, rt-status-ui 는 app.js 에서 뒤에 만든다. room-entry 처럼 hooks 를 띠 · 토스트에 잇는다 */
    const seq = [];
    const band = { shown: null, show(v){ this.shown = v; seq.push('show:' + v.text); }, hide(){ if(this.shown) seq.push('hide'); this.shown = null; } };
    const ui = U.createRtStatusUi({ rt: J.e.hub, inRoom: () => J.e.rt.inRoom(), band, notifyError: () => {}, toLogin: () => {}, withdrawing: () => false,
      forceUpdate: () => {}, maintenance: () => {}, noticeMs: J.e.H.RECONNECT_NOTICE_MS, setTimeout: J.e.clock.setTimeout, clearTimeout: J.e.clock.clearTimeout });
    const L = J.hl.L;
    const reOn = J.hl.h.onReconnecting, leftOn = J.hl.h.onLeft;
    J.hl.h.onReconnecting = (on) => { reOn(on); ui.roomReconnecting(on); if(!on) seq.push('toast:다시 연결됐어요'); };
    J.hl.h.onLeft = (r) => { leftOn(r); ui.roomReconnecting(false); };
    J.ws.kill(1006); await tick();
    const NOTICE = J.e.H.RECONNECT_NOTICE_MS;
    for(let i = 0; i < (NOTICE + 5000) / 1000; i++){ await J.e.clock.advance(1000); const w = J.e.last(); if(w && !w.closed) w.kill(1006); }
    chk(L.indexOf('re:true') >= 0 && band.shown && band.shown.text === '서버에 다시 연결하는 중…', '알림 시간 넘긴 끊김 → re:true · 띠 «서버에 다시 연결하는 중…»');
    const n0 = J.e.socks.length;
    for(let i = 0; i < 200 && (J.e.socks.length <= n0 || J.e.last().closed); i++) await J.e.clock.advance(1000);
    const w = await readyOn(J.e);
    const at0 = seq.length;
    chk(L.indexOf('re:false') < 0 && !!band.shown && seq.slice(at0).indexOf('hide') < 0, '★ 연결이 붙어도(READY) 입장 답 전엔 re:false 없음 · 띠 그대로');
    w.msg({ t: 'error', ref: 'join', code: 'unavailable' }); await tick();
    await J.e.clock.advance(8000); w.msg({ t: 'pong' }); await tick();
    chk(L.indexOf('re:false') < 0 && !!band.shown && w.all('join').length === 2, '★ 입장 unavailable → 흩은 뒤 다시 입장 · 그동안도 re:false 없음 · 띠 그대로');
    w.msg({ t: 'welcome', room: 'PLAY-AB12', memberId: 'm1', resume: 'R2', resumed: true, members: MEMBERS, meta: META, music: null, musicSeq: -1, now: J.e.clock.t });
    await tick();
    const after = seq.slice(seq.indexOf('show:서버에 다시 연결하는 중…'));
    chk(L.filter((x) => x === 're:false').length === 1 && band.shown === null, '★ welcome 에서 re:false 한 번 · 띠 걷힘');
    chk(after.filter((x) => x === 'hide').length === 1 && after.filter((x) => x.indexOf('toast:') === 0).length === 1 && after.indexOf('hide') === after.length - 2,
      '★ 띠가 welcome 까지 한 번도 안 걷히고 «다시 연결됐어요» 토스트는 welcome 때 한 번(깜빡임 · 거짓 토스트 없음) — ' + after.join(' → '));
    /* 방을 놓으면(다시 입장 기다리다 나가기) — re:false 없이 onLeft 로 띠만 걷는다 */
    const K = await joined(S);
    const seq2 = [];
    const band2 = { shown: null, show(v){ this.shown = v; }, hide(){ this.shown = null; } };
    const ui2 = U.createRtStatusUi({ rt: K.e.hub, inRoom: () => K.e.rt.inRoom(), band: band2, notifyError: () => {}, toLogin: () => {}, withdrawing: () => false,
      forceUpdate: () => {}, maintenance: () => {}, noticeMs: K.e.H.RECONNECT_NOTICE_MS, setTimeout: K.e.clock.setTimeout, clearTimeout: K.e.clock.clearTimeout });
    const r2 = K.hl.h.onReconnecting, l2 = K.hl.h.onLeft;
    K.hl.h.onReconnecting = (on) => { r2(on); ui2.roomReconnecting(on); if(!on) seq2.push('toast'); };
    K.hl.h.onLeft = (r) => { l2(r); ui2.roomReconnecting(false); };
    K.ws.kill(1006); await tick();
    const n1 = K.e.socks.length;
    for(let i = 0; i < 200 && (K.e.socks.length <= n1 || K.e.last().closed); i++) await K.e.clock.advance(1000);
    const w2 = await readyOn(K.e);
    w2.msg({ t: 'error', ref: 'join', code: 'unavailable' }); await tick();
    chk(!!band2.shown, '다시 입장 기다림(unavailable) → 띠');
    await settle(Promise.resolve(K.p.leave && K.p.leave()), K.e.clock);
    chk(band2.shown === null && !seq2.length && K.hl.L.indexOf('left:PLAY-AB12') >= 0, '  ↳ 그 사이 나가면 onLeft 로 띠만 걷는다(«다시 연결됐어요» 없음)');
  }catch(err){ chk(false, '5-3절 던짐 — ' + err.message); }

  say('── 6. 서버 판정');
  try{
    const e = mk(S);
    e.hub.start();
    const ws = await readyOn(e);
    const p = e.rt.makeProvider({}, null);
    const jp = p.join('WORK-AB12', Object.assign({}, ME), () => {});
    await tick();
    ws.msg({ t: 'error', code: 'full', ref: 'join' });
    const r = await settle(jp, e.clock);
    chk(r && r.ok === false && r.code === 'full' && e.rt.inRoom() === false, '정원 거절 → { ok:false, code:full } · 방 밖');
    {
      /* 🔒 잠긴 방 — 비밀번호 거절의 남은 횟수 · 막힘 끝 · 막힘 종류를 그대로 넘기고, 다음 입장은 pw 를 싣는다 */
      const ep = mk(S); ep.hub.start(); const wsp = await readyOn(ep);
      const pp = ep.rt.makeProvider({}, null); const jpp = pp.join('PLAY-AB12', Object.assign({}, ME), () => {}); await tick();
      chk(!('pw' in wsp.lastOf('join')), '🔒 비밀번호를 받기 전 입장에는 pw 를 싣지 않는다');
      wsp.msg({ t: 'error', ref: 'join', code: 'pwWrong', left: 0, until: 1234, lock: 'room', rid: wsp.lastOf('join').rid });
      const rp = await settle(jpp, ep.clock);
      chk(rp && rp.ok === false && rp.code === 'pwWrong' && rp.left === 0 && rp.until === 1234 && rp.lock === 'room', '🔒 pwWrong 의 left · until · lock 을 입장 결과로 넘긴다');
      const pp2 = ep.rt.makeProvider({}, { pw: '0427' }); pp2.join('PLAY-AB12', Object.assign({}, ME), () => {}); await tick();
      chk(wsp.lastOf('join').pw === '0427', '🔒 opts.pw 로 만든 입장은 join.pw 를 싣는다');
    }
    {
      /* ★ welcome · join 오류도 rid 로만 — 지금 입장 요청이 아닌 rid 의 것은 버린다(앞 요청의 늦은 답) */
      const e3 = mk(S); e3.hub.start(); const ws3 = await readyOn(e3);
      const p3 = e3.rt.makeProvider({}, null); const jp3 = p3.join('WORK-AB12', Object.assign({}, ME), () => {}); await tick();
      const jr = ws3.lastOf('join').rid;
      chk(typeof jr === 'string' && /^[A-Za-z0-9_.:-]{1,16}$/.test(jr), '★ join 은 rid(영숫자 1~16자)를 싣는다');
      ws3.msg({ t: 'welcome', rid: null, room: 'WORK-AB12', memberId: 'x', resume: 'R', resumed: false, members: {}, meta: META, music: null, musicSeq: -1, now: e3.clock.t });
      ws3.msg({ t: 'welcome', rid: 'old1', room: 'WORK-AB12', memberId: 'x', resume: 'R', resumed: false, members: {}, meta: META, music: null, musicSeq: -1, now: e3.clock.t });
      ws3.msg({ t: 'error', code: 'full', ref: 'join', rid: null }); ws3.msg({ t: 'error', code: 'full', ref: 'join', rid: 'old1' });
      let d3 = false; jp3.then(() => { d3 = true; }); await tick();
      chk(!d3 && e3.rt.inRoom(), '  ↳ rid 없는 · 낡은 rid 의 welcome · join 오류는 입장 대기를 끝내지 않는다');
      ws3.msg({ t: 'welcome', rid: jr, room: 'WORK-AB12', memberId: 'm9', resume: 'R', resumed: false, members: {}, meta: META, music: null, musicSeq: -1, now: e3.clock.t });
      const r3 = await settle(jp3, e3.clock);
      chk(r3 && r3.ok === true && r3.memberId === 'm9', '  ↳ 맞는 rid 의 welcome 이 오면 입장');
    }
    const J = await joined(S);
    J.ws.kill(1006); await tick(); await J.e.clock.advance(1000);
    const w2 = await readyOn(J.e);
    w2.msg({ t: 'error', code: 'resumeFailed', ref: 'join' });
    await tick();
    const rj = w2.all('join');
    chk(rj.length === 2 && rj[0].resume === 'R1' && rj[1].me && !rj[1].resume, 'resumeFailed → me 를 실어 전체 join');
    w2.msg({ t: 'welcome', room: 'PLAY-AB12', memberId: 'm1', resume: 'R3', resumed: false, members: MEMBERS, meta: META, music: null, musicSeq: 4, now: J.e.clock.t });
    await tick();
    const mp = J.p.setMeta({ tabs: { s1: { name: '새이름' } }, title: '제목' });
    await tick();
    const mm = w2.lastOf('meta');
    chk(mm && mm.tabs && mm.tabs.S1 && mm.tabs.S1.name === '새이름' && !mm.tabs.s1 && mm.title === '제목', 'setMeta → meta{ tabs:{ S1 } · title }');
    w2.msg({ t: 'meta', rid: w2.lastOf('meta').rid, meta: Object.assign({}, META, { title: '제목', tabs: { S1: { name: '새이름', ts: 10 }, S2: META.tabs.S2 } }) });
    const mr = await settle(mp, J.e.clock);
    chk(mr && mr.ok === true, '  ↳ 바뀐 meta 가 오면 ok');
    const same = await settle(J.p.setMeta({ title: '제목' }), J.e.clock);
    chk(same.ok === true && w2.all('meta').length === 1, '  ↳ 이미 그 값이면 보내지 않고 ok');
    const fp = J.p.setMeta({ open: true });
    await tick();
    w2.msg({ t: 'error', code: 'forbidden', ref: 'meta' });
    const fr = await settle(fp, J.e.clock);
    chk(fr && fr.ok === false && fr.code === 'forbidden', '  ↳ 거절은 { ok:false, code }');
    {   /* 🔒 비밀번호(#962) — meta 에 돌아오지 않으니(locked 만) «이미 그 값» 을 볼 수 없다 · 늘 보낸다 */
      const n0 = w2.all('meta').length;
      const pp = J.p.setMeta({ pw: '0420' }); await tick();
      const pm = w2.lastOf('meta');
      chk(w2.all('meta').length === n0 + 1 && pm.pw === '0420' && !('title' in pm), '★ setMeta({ pw }) → meta{ pw } 만');
      w2.msg({ t: 'meta', rid: pm.rid, meta: Object.assign({}, META, { title: '제목', locked: true }) });
      const pr = await settle(pp, J.e.clock);
      chk(pr && pr.ok === true, '  ↳ 바뀐 meta(locked) 가 오면 ok');
      const pp2 = J.p.setMeta({ pw: '0420' }); await tick();
      chk(w2.all('meta').length === n0 + 2 && w2.lastOf('meta').pw === '0420', '★ 같은 비밀번호로 다시 바꿔도 보낸다(이미 그 값인지 앱은 모른다)');
      w2.msg({ t: 'meta', rid: w2.lastOf('meta').rid, meta: Object.assign({}, META, { title: '제목', locked: true }) }); await settle(pp2, J.e.clock);
      const pn = J.p.setMeta({ pw: null }); await tick();
      chk(w2.all('meta').length === n0 + 3 && w2.lastOf('meta').pw === null, '★ setMeta({ pw: null }) → 풀기(pw: null 을 싣는다)');
      w2.msg({ t: 'error', code: 'forbidden', ref: 'meta', rid: w2.lastOf('meta').rid }); await settle(pn, J.e.clock);
      const bad = await settle(J.p.setMeta({ pw: 1234 }), J.e.clock);
      chk(bad.ok === false && bad.code === 'notReady' && w2.all('meta').length === n0 + 3, '  숫자(문자열 아님)는 안 싣는다 — 실을 칸이 없으면 notReady');
    }
    {   /* 🙋 방장만 초대(invite-perm.js) — inviteAll 참 / 거짓만 싣는다 · 칸 없음 = false */
      const n0 = w2.all('meta').length;
      const ip = J.p.setMeta({ inviteAll: true }); await tick();
      const im = w2.lastOf('meta');
      chk(w2.all('meta').length === n0 + 1 && im.inviteAll === true && !('title' in im), '★ setMeta({ inviteAll: true }) → meta{ inviteAll } 만');
      w2.msg({ t: 'meta', rid: im.rid, meta: Object.assign({}, META, { title: '제목', inviteAll: true }) });
      const ir = await settle(ip, J.e.clock);
      chk(ir && ir.ok === true, '  ↳ 바뀐 meta(inviteAll) 가 오면 ok');
      const bad = await settle(J.p.setMeta({ inviteAll: 'yes' }), J.e.clock);
      chk(bad.ok === false && bad.code === 'notReady' && w2.all('meta').length === n0 + 1, '  참 / 거짓이 아니면 안 싣는다');
    }
    /* ★ 답 · 오류는 rid 로만 짝짓는다 — rid 없는 meta(방 전원에게 가는 사본)는 상태만 바꾸고 내 요청을 끝내지 않는다 · 낡은 rid 는 버린다 */
    {
      const w0 = console.warn; let warns = 0; J.e.warns = J.e.warns || 0;
      const mp2 = J.p.setMeta({ title: '둘째' }); await tick();
      const rid2 = w2.lastOf('meta').rid;
      w2.msg({ t: 'meta', rid: null, meta: Object.assign({}, META, { title: '둘째' }) });
      let done2 = false; mp2.then(() => { done2 = true; }); await tick();
      chk(!done2 && typeof rid2 === 'string' && /^[A-Za-z0-9_.:-]{1,16}$/.test(rid2), '★ meta 요청은 rid(영숫자 1~16자)를 싣고, rid 없는 meta 사본은 요청을 끝내지 않는다(내용이 같아도)');
      w2.msg({ t: 'error', code: 'forbidden', ref: 'meta', rid: null }); await tick();
      w2.msg({ t: 'error', code: 'forbidden', ref: 'meta', rid: 'zzz' }); await tick();
      chk(!done2, '  ↳ rid 없는 · 모르는 rid 의 meta 오류는 낡은 것 — 버린다(첫 대기자에게 붙이지 않는다)');
      w2.msg({ t: 'meta', rid: rid2, meta: Object.assign({}, META, { title: '둘째' }) });
      const r2 = await settle(mp2, J.e.clock);
      chk(r2 && r2.ok === true, '  ↳ 맞는 rid 의 meta 사본이 오면 그 요청이 ok');
      const mpA = J.p.setMeta({ title: 'AAA' }); await tick(); const ridA = w2.lastOf('meta').rid;
      const mpB = J.p.setMeta({ title: 'BBB' }); await tick(); const ridB = w2.lastOf('meta').rid;
      w2.msg({ t: 'error', code: 'forbidden', ref: 'meta', rid: ridB });
      const rB = await settle(mpB, J.e.clock);
      let aDone = false; mpA.then(() => { aDone = true; }); await tick();
      chk(rB.ok === false && rB.code === 'forbidden' && !aDone && ridA !== ridB, '★ 두 요청이 동시에 있어도 오류는 그 rid 의 요청만 실패시킨다(모든 대기자를 실패시키지 않는다)');
    }
    const sp = J.p.sendMusic({ id: 'abcdefghijk', title: '곡', paused: false, seq: 3 }, 12);
    await tick();
    w2.msg({ t: 'error', code: 'stale', ref: 'music' });
    const sr = await settle(sp, J.e.clock);
    chk(sr && sr.ok === false && sr.code === 'stale' && J.p.lastMusicSeq() === 4, 'music stale 거절 · lastMusicSeq = welcome.musicSeq');
    w2.msg({ t: 'left', memberId: 'm1', reason: 'closed' });
    await tick();
    chk(J.hl.L.indexOf('lost:closed') >= 0, '관리자 종료(left closed) → onLost closed');
    const K = await joined(S);
    K.ws.msg({ t: 'left', memberId: 'm1', reason: 'replaced' });
    await tick();
    chk(K.hl.L.indexOf('replaced') >= 0 && !K.e.rt.inRoom(), '내 자리 replaced → onReplaced');
    const D = await joined(S);
    D.ws.msg({ t: 'disband', reason: 'noLicensedHost' });
    await tick();
    chk(D.hl.L.indexOf('disband') >= 0 && !D.e.rt.inRoom(), '해산 → onDisband');
    const X = await joined(S);
    X.ws.msg({ t: 'sessionLost' }); X.ws.kill(4004);
    await tick();
    chk(X.hl.L.indexOf('lost:sessionLost') >= 0 && X.hl.L.indexOf('replaced') < 0 && !X.e.rt.inRoom(), '★ 이 PC 연결이 끊김(4004) → onLost(sessionLost) — 방 자리 «다른 PC 가 이 방에 들어옴» 알림(onReplaced)과 다르다');
    const XR = await joined(S);
    XR.ws.msg({ t: 'sessionLost' }); XR.ws.kill(4004, 'deviceRemoved');
    await tick();
    chk(XR.hl.L.indexOf('lost:sessionLost') >= 0 && XR.hl.L.indexOf('replaced') < 0 && !XR.e.rt.inRoom(), '  이 PC 가 지워짐(4004 deviceRemoved)도 같다 — 방에서만 놓고 안내는 로그인 흐름 몫');
    /* D2 — 연결이 멈추는 닫힘은 «다시 연결 중» 으로 90초 기다리지 않고 바로 방을 놓는다(04-realtime-disconnect 정책 표) */
    for(const [code, why] of [[4006, 'maintenance'], [4007, 'accountGone'], [4003, 'version']]){
      const Z = await joined(S);
      Z.ws.kill(code);
      await tick();
      chk(Z.hl.L.indexOf('lost:' + why) >= 0 && !Z.e.rt.inRoom(), '★ D2 — 닫힘 ' + code + ' → 방을 바로 놓음(onLost ' + why + ')');
    }
    const Y = await joined(S);
    Y.ws.msg({ t: 'error', code: 'CHAT_OFF', ref: 'chatSay', requestId: 'abcdefgh' });
    await tick();
    chk(Y.e.rt.inRoom() && Y.hl.L.indexOf('lost:CHAT_OFF') < 0, '대화 · 사진 오류(ref chatSay)는 방 포트가 받지 않는다');
  }catch(err){ chk(false, '6절 던짐 — ' + err.message); }

  say('── 7. 방 밖');
  try{
    const e = mk(S);
    e.hub.start();
    const ws = await readyOn(e);
    const rp = e.rt.random(12, 'togetherroom');
    await tick();
    const q = ws.lastOf('random');
    chk(q && q.limit === 12 && q.channel === 'togetherroom' && typeof q.rid === 'string', 'random{ limit · channel · rid }');
    ws.msg({ t: 'random', rooms: ['PLAY-AAAA', 3, 'PLAY-BBBB'], rid: q && q.rid });
    const rs = await settle(rp, e.clock);
    chk(Array.isArray(rs) && rs.join() === 'PLAY-AAAA,PLAY-BBBB', '  ↳ 글자만 남긴 목록');
    const pp = e.rt.peek('SCRT-AB12');
    await tick();
    const pq = ws.lastOf('peek');
    ws.msg({ t: 'peek', room: 'SCRT-AB12', exists: true, count: 3, channel: 'togetherroom', secret: true, rid: pq && pq.rid });
    const pv = await settle(pp, e.clock);
    chk(pv && pv.exists === true && pv.count === 3 && pv.channel === 'togetherroom' && pv.secret === true, 'peek → { exists, count, channel, secret }');
    const e2 = mk(S);
    const nr = await settle(e2.rt.random(5), e2.clock);
    const np = await settle(e2.rt.peek('WORK-AB12'), e2.clock);
    chk(nr === null && np === null, '  ↳ 못 물으면 null(빈 목록과 다르게)');
    const R = loadCls(S.RT);
    chk(R.tabToWire('s1') === 'S1' && R.tabToWire('general') === null && R.tabFromWire('S2') === 's2' && R.tabFromWire('GENERAL') === null && R.historyTabOf('general') === 'GENERAL' && R.historyTabOf('s2') === 'S2',
      '탭 바꾸기 한 곳 — s1 ↔ S1 · #일반은 칸 없음 / 기록은 GENERAL');
    chk(R.metaMatches({}, { inviteAll: false }) && R.metaMatches({ inviteAll: false }, { inviteAll: false }) && R.metaMatches({ inviteAll: true }, { inviteAll: true }) && !R.metaMatches({}, { inviteAll: true }) && !R.metaMatches({ inviteAll: true }, { inviteAll: false }),
      '★ meta 에 inviteAll 칸이 없으면 false(방장만)와 같다 — 서버가 칸을 빼고 돌려줘도 끄기 요청이 시간 초과로 끝나지 않게');
    chk(R.MEMBER_FIELDS.indexOf('lic') < 0 && R.MEMBER_FIELDS.indexOf('userId') < 0, '  ↳ 멤버 칸에 lic · userId 없음');
  }catch(err){ chk(false, '7절 던짐 — ' + err.message); }
}

(async () => {
await judge(SRC0);

say('── 8. mutation test');
const BREAKS = [
  ['RT', "        if(fields && (fields.pw === null || typeof fields.pw === 'string')) want.pw = fields.pw;", "        if(fields && typeof fields.pw === 'string') want.pw = fields.pw;", '★ 비밀번호 풀기(null)를 안 보냄'],
  ['RT', "    if(k === 'inviteAll') return (meta.inviteAll === true) === want.inviteAll;", "", '★ inviteAll 칸 없음을 false 로 안 봄(끄기가 시간 초과)'],
  ['RT', "        if(fields && typeof fields.inviteAll === 'boolean') want.inviteAll = fields.inviteAll;", "", '🙋 방장만 초대를 안 보냄'],
  ['RT', "    out[k] = (k === 'tab') ? tabToWire(o[k]) : o[k];", "    out[k] = o[k];", '탭을 앱 id 그대로 보냄(서버 badRequest)'],
  ['RT', "  if(typeof v.userCode === 'string') v.userId = v.userCode;", "", '친구 객체에 userId 없음(올라타기 · 벤치가 사람을 못 찾음)'],
  ['RT', "const MEMBER_FIELDS = Object.freeze(['state',", "const MEMBER_FIELDS = Object.freeze(['lic', 'state',", 'lic 를 실음(서버 badRequest)'],
  ['RT', "const MEMBER_FIELDS = Object.freeze(['state',", "const MEMBER_FIELDS = Object.freeze(['name', 'state',", '이름을 다시 실음(pv 4 — 서버 badRequest)'],
  ['RT', "const MEMBER_FIELDS = Object.freeze(['state',", "const MEMBER_FIELDS = Object.freeze(['level', 'state',", '레벨을 다시 실음(pv 4 — 서버 badRequest)'],
  ['RT', "        if(P.joined) sendJoin(P, !P.resume);   // 다시 붙음 — resume 먼저", "        if(P.joined) sendJoin(P, true);", '다시 붙을 때 resume 없이(남에게 나갔다 들어온 것처럼 보임)'],
  ['RT', "      if(m.code === 'resumeFailed'){ sendJoin(P, true); return; }", "", 'resumeFailed 뒤 다시 안 들어감'],
  ['RT', "        lost(P, 'unreachable');", "", '오래 끊겨도 포기 안 함'],
  ['RT', "        if(waitingOnApi()){ downSince = now(); scheduleDown(P); return; }\n", "", 'API 장애(4005)로 못 붙어도 90초에 방을 놓음(예전)'],
  ['RT', "      if(m.code === 'unavailable' && P.joined && P.inRoom && !P.leaving){ scheduleRejoin(P); return; }\n", "", '다시 입장 unavailable 에 방을 놓음(예전)'],
  ['RT', "  return Math.round(REJOIN_BACKOFF_MS[Math.min(n, REJOIN_BACKOFF_MS.length - 1)] * (1 + r));", "  return 0;", '다시 입장을 흩지 않고 바로(API 몰림)'],
  ['RT', "  return Math.round(REJOIN_BACKOFF_MS[Math.min(n, REJOIN_BACKOFF_MS.length - 1)] * (1 + r));", "  return Math.round(REJOIN_BACKOFF_MS[0] * (1 + r));", '다시 입장 기다림이 늘지 않음'],
  ['RT', "        P.rejoinTries = 0;\n", "", '입장 ok 뒤에도 다시 입장 횟수가 남음'],
  ['RT', "      if(P && P.inRoom && P.joined && !P.leaving) clearDownTimers();\n      else clearDown(P, true);", "      clearDown(P, true);", '연결이 붙는 순간(입장 답 전) «다시 연결 중» 을 걷음 — 거짓 «다시 연결됐어요» · 깜빡임(예전)'],
  ['RT', "        if(P.noticed && ready_()) clearDown(P, true);   // 다시 입장 기다림이 띄운 «다시 연결 중» 을 거둔다\n", "", 'welcome 뒤에도 «다시 연결 중» 이 남음'],
  ['RT', "    if(!P.noticed && P.hooks.onReconnecting){\n      P.noticed = true;\n      try{ P.hooks.onReconnecting(true); }catch(_){}\n    }\n", "", '다시 입장 기다림에 «다시 연결 중» 이 없음(칸이 안 가는데 보통 방처럼 보임)'],
  ['RT', "      if(k === 'state' && now() - P.lastStateAt < STATE_MIN_GAP_MS){ scheduleState(P); continue; }", "", '집중 상태를 매번 보냄'],
  ['RT', "    if(isRoomWidePoke(type)) msg.all = true;", "", '방 전원 찌르기가 대상에게만'],
  ['RT', "          if(m.reason === 'replaced'){", "          if(false){", '같은 계정이 자리를 가져가도 모름'],
  ['RT', "    if(id && src[w] && typeof src[w].name === 'string') tabs[id] = { name: src[w].name, ts: Number(src[w].ts) || 0 };", "    tabs[w] = src[w];", 'meta 탭 키를 서버 이름 그대로(앱 탭 목록이 빔)'],
  ['RT', "          }else if(m.reason === 'closed'){", "          }else if(false){", '관리자 종료를 모름'],
  ['RT', "serverNow(){ return P.clockOff === null ? null : now() + P.clockOff; },", "serverNow(){ return now() + (P.clockOff || 0); },", '시계를 못 맞췄는데 기기 시계를 내놓음'],
  ['RT', "meta: P.meta, serverNow: P.clockOff === null ? null : now() + P.clockOff }", "meta: P.meta }", '입장 결과에 서버 시각이 빠짐'],
  ['RT', "      if(P.pw) msg.pw = P.pw;", "", '🔒 비밀번호를 받아도 join 에 안 실음'],
  ['RT', "      if(m.lock !== undefined) r.lock = m.lock;", "", '🔒 막힘 종류(나만 · 방 전체)를 버림'],
  ['RT', "finishJoin(P, joinRefusal(m)); return; }", "finishJoin(P, { ok: false, code: m.code }); return; }", '🔒 비밀번호 거절의 남은 횟수 · 막힘 끝을 버림'],
];
const caught = [];
for(const [where, from, to, what] of BREAKS){
  if(SRC0[where].indexOf(from) < 0){ chk(false, '깨 볼 글을 못 찾음 — ' + what); continue; }
  const S = Object.assign({}, SRC0); S[where] = S[where].split(from).join(to);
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
