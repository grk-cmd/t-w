/* sim-rt-status-ui.js — 🛰 realtime 끊김 화면(realtime/rt-status-ui.js) 검사 — 가짜 연결 · 띠 · 시계로 상태마다 돌리고, 진짜 rt-hub 위에서도 한 번
   ・1절: 상태 → 할 일 — 다시 연결 중 띠(방 밖 · RECONNECT_NOTICE_MS · 한 번 붙은 뒤에만 · 붙으면 사라짐) · authFailed E-RT-01 → 로그인 · accountGone E-RT-02 → 로그인(탈퇴 중엔 없음) ·
          update → 강제 업데이트 창 · maintenance → 점검 창(다시 시도 = claim 없이 start) · closed E-RT-03 + [다시 연결] · sessionLost 는 아무것도 안 함
   ・1-2절: 방 안 «다시 연결 중»(roomReconnecting — room-entry ← room-rt onReconnecting) — 다시 붙을 때까지 띠 · 연결이 붙어도 방 입장 전이면 남김 ·
          방을 놓을 때 연결이 아직 retrying 이면 방 밖 띠로 남김 · [다시 연결] 띠(closed · 점검)를 덮지도 걷지도 않음 · off 면 걷음(오너 결정 12-22)
   ・2절: 진짜 rt-hub · realtime-link 위에서 — 서버가 4999 로 닫으면 띠 · 4001 두 번이면 로그인 · 1006 이 RECONNECT_NOTICE_MS 넘으면 띠
   ・3절: 띠 화면 — 글은 textContent · 단추는 있을 때만
   ・4절: 클릭 통과 목록 #rtBand(app.js 가 만드는 줄 · html 차례의 글자 대조는 걷었다 · smoke 가 html 차례대로 싣는다)
   ・5절: mutation test */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0, quiet = false, qfail = 0;
const say = (s) => { if(!quiet) console.log(s); };
const chk = (ok, msg) => { if(quiet){ if(!ok) qfail++; return; } ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const pick = (names) => names.map(read).find((v) => v != null);
const at = (f, dir) => [f, 'parts/' + dir + '/' + f, 'app/parts/' + dir + '/' + f];
const SRC0 = {
  UI: pick(at('rt-status-ui.js', 'realtime')),
  HUB: pick(at('rt-hub.js', 'realtime')),
  LINK: pick(at('realtime-link.js', 'realtime')),
  DR: pick(at('desktop-run.js', 'launcher')),
};
for(const k of Object.keys(SRC0)) if(!SRC0[k]){ console.log('  ? 원본 못 찾음 — ' + k); process.exit(2); }
const loadMod = (src) => { const m = { exports: {} }; new Function('module', 'window', src)(m, undefined); return m.exports; };
const loadLink = (src) => {
  const names = [...src.matchAll(/^export (?:const|function|async function) (\w+)/gm)].map((m) => m[1]);
  return new Function('Buffer', src.replace(/^export (const|function|async function) /gm, '$1 ') + '\nreturn {' + names.join(',') + '};')(Buffer);
};
const tick = async () => { for(let i = 0; i < 20; i++) await Promise.resolve(); await new Promise((r) => setImmediate(r)); };
function mkClock(){
  const c = { t: 1_800_000_000_000, q: [], id: 0 };
  c.setTimeout = (f, ms) => { const h = { id: ++c.id, at: c.t + Math.max(0, ms | 0), f }; c.q.push(h); return h; };
  c.clearTimeout = (h) => { const i = c.q.indexOf(h); if(i >= 0) c.q.splice(i, 1); };
  c.advance = async (ms) => {
    const end = c.t + ms;
    for(;;){
      await tick();
      c.q.sort((a, b) => a.at - b.at || a.id - b.id);
      const h = c.q[0];
      if(!h || h.at > end) break;
      c.t = h.at; c.q.shift(); h.f();
    }
    c.t = end; await tick();
  };
  return c;
}
/* 가짜 연결(상태만) · 띠 · 기록 */
let NOTICE = 0;   // rt-hub RECONNECT_NOTICE_MS — judge 가 진짜 rt-hub 에서 읽어 넣는다(숫자를 여기 따로 적지 않는다)
function rig(U, o){
  o = o || {};
  const clock = mkClock(), log = [];
  let fn = null, st = 'off', press = null;
  const band = { shown: null, show(v, p){ this.shown = v; press = p; log.push('band:' + v.text + (v.button ? '[' + v.button + ']' : '')); }, hide(){ this.shown = null; } };
  const state = { inRoom: !!o.inRoom, withdrawing: !!o.withdrawing };
  const rt = { onState: (f) => { fn = f; return () => { fn = null; }; }, state: () => st, start: (x) => log.push('start:' + JSON.stringify(x)) };
  const ui = U.createRtStatusUi({
    rt, inRoom: () => state.inRoom, band,
    notifyError: (c) => log.push('err:' + c), toLogin: () => log.push('toLogin'), withdrawing: () => state.withdrawing,
    forceUpdate: () => log.push('update'), maintenance: (retry, dismiss) => { log.push('maint'); state.retry = retry; state.dismiss = dismiss; },
    noticeMs: NOTICE, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
  });
  const set = (s) => { st = s; if(fn) fn(s); };
  return { ui, clock, log, band, state, set, press: () => press(), has: (x) => log.includes(x) };
}

async function judge(S){
  let U;
  try{ U = loadMod(S.UI); NOTICE = loadMod(S.HUB).RECONNECT_NOTICE_MS; }catch(e){ chk(false, '싣다 던짐 — ' + e.message); return; }
  chk(NOTICE === 60000, 'rt-hub RECONNECT_NOTICE_MS 60초 — 방 안 알림과 같은 값 한 곳');

  say('── 1. 상태 → 할 일');
  {
    const r = rig(U);
    r.set('connecting'); r.set('ready'); r.set('retrying');
    await r.clock.advance(NOTICE - 1);
    chk(r.band.shown === null, '다시 붙는 중 — RECONNECT_NOTICE_MS 전엔 띠 없음(짧은 끊김엔 아무것도 안 보임)');
    await r.clock.advance(1);
    chk(r.band.shown && r.band.shown.text === '서버에 다시 연결하는 중…' && !r.band.shown.button, '  ↳ RECONNECT_NOTICE_MS 넘으면 방 밖에서 띠 «서버에 다시 연결하는 중…»(단추 없음)');
    r.set('ready');
    chk(r.band.shown === null, '  ↳ 붙으면 사라진다');
    r.set('retrying'); await r.clock.advance(5000); r.set('ready'); await r.clock.advance(NOTICE + 5000);
    chk(r.band.shown === null, '  ↳ RECONNECT_NOTICE_MS 안에 붙으면 띠가 안 뜬다(타이머를 지운다)');
    r.set('retrying'); await r.clock.advance(5000); r.set('ready'); await r.clock.advance(5000); r.set('retrying');
    await r.clock.advance(NOTICE - 1000);
    chk(r.band.shown === null, '  ↳ 붙었다 다시 끊기면 RECONNECT_NOTICE_MS 를 처음부터 센다(앞 끊김의 타이머가 남지 않음)');
    await r.clock.advance(1000);
    chk(!!r.band.shown, '  ↳ 새로 RECONNECT_NOTICE_MS 가 지나면 띠');
    r.set('ready');
    const room = rig(U, { inRoom: true });
    room.set('ready'); room.set('retrying'); await room.clock.advance(NOTICE + 5000);
    chk(room.band.shown === null, '  ↳ 방 안이면 띠 없음(방 화면이 «다시 연결 중» 을 보인다)');
    const boot = rig(U);
    boot.set('connecting'); boot.set('retrying'); await boot.clock.advance(NOTICE + 5000);
    chk(boot.band.shown === null, '  ↳ 한 번도 붙지 못한 켜는 중엔 띠 없음(서버에 닿지 못한 화면 몫)');
    const offr = rig(U);
    offr.set('ready'); offr.set('off'); offr.set('retrying'); await offr.clock.advance(NOTICE + 5000);
    chk(offr.band.shown === null, '  ↳ 끈(off) 뒤엔 «붙은 적 있음» 을 지운다');

    const a = rig(U);
    a.set('ready'); a.set('authFailed'); a.set('authFailed');
    chk(a.log.join() === 'err:E-RT-01,toLogin', 'authFailed — E-RT-01 «로그인이 풀렸어요» → 로그인 화면 · 한 번만 — ' + a.log.join());
    const g = rig(U);
    g.set('ready'); g.set('accountGone');
    chk(g.log.join() === 'err:E-RT-02,toLogin', 'accountGone — E-RT-02 «계정이 이 기기에서 로그아웃됐어요» → 로그아웃 처리 · 로그인 화면');
    const w = rig(U, { withdrawing: true });
    w.set('ready'); w.set('accountGone');
    chk(w.log.length === 0, '  ↳ 탈퇴 흐름이 도는 중이면 따로 안내하지 않는다(그 흐름이 로그아웃 · 다시 켜기를 한다)');
    const u = rig(U);
    u.set('ready'); u.set('update');
    chk(u.log.join() === 'update', 'update(4003) — 업데이트 강제 창');
    const m = rig(U);
    m.set('ready'); m.set('maintenance');
    chk(m.log.join() === 'maint' && typeof m.state.retry === 'function', 'maintenance(4006) — 점검 창');
    m.state.retry();
    chk(m.log.join() === 'maint,start:{"claim":false}', '  ↳ 점검 창의 다시 시도 · 해제 = claim 없이 다시 붙기(남을 밀지 않음)');
    m.log.length = 0; m.state.dismiss();
    chk(m.log.join() === 'band:서버 점검 중이에요[다시 연결]', '★ 점검 창을 «확인» 으로 닫으면 띠 «서버 점검 중이에요» + [다시 연결] — ' + m.log.join());
    const c = rig(U);
    c.set('ready'); c.set('closed');
    chk(c.log.join() === 'err:E-RT-03,band:서버 연결이 끊겼어요[다시 연결]', 'closed(모르는 4000번대) — E-RT-03 · 띠 «서버 연결이 끊겼어요» + [다시 연결] — ' + c.log.join());
    await c.clock.advance(60000);
    chk(!c.log.some((x) => x.startsWith('start')), '  ↳ 저절로 다시 붙지 않는다(자동 재시도 없음)');
    c.press();
    chk(c.band.shown === null && c.has('start:{"claim":false}'), '  ↳ [다시 연결] — 띠를 닫고 claim 없이 다시 붙기');
    c.set('connecting'); c.set('ready');
    chk(c.band.shown === null, '  ↳ 붙으면 띠 없음');
    const sl = rig(U);
    sl.set('ready'); sl.set('sessionLost'); await sl.clock.advance(20000);
    chk(sl.log.length === 0 && sl.band.shown === null, 'sessionLost — 여기선 아무것도 안 한다(밀려난 기기 화면은 로그인 흐름 몫)');
    const rb = rig(U);
    rb.set('ready'); rb.set('retrying'); await rb.clock.advance(NOTICE + 1000); rb.set('closed');
    chk(rb.band.shown && rb.band.shown.button === '다시 연결', '  ↳ «다시 연결 중» 띠가 떠 있다가 멈추면 [다시 연결] 띠로 바뀐다');
  }

  say('── 1-2. 방 안 «다시 연결 중»(오너 결정 12-22 — 다시 붙을 때까지 계속 보이게)');
  {
    const RT = '서버에 다시 연결하는 중…';
    const isRt = (r) => !!(r.band.shown && r.band.shown.text === RT && !r.band.shown.button);
    const rr = (r, on) => { if(typeof r.ui.roomReconnecting === 'function') r.ui.roomReconnecting(on); };
    chk(typeof rig(U).ui.roomReconnecting === 'function', 'createRtStatusUi 가 roomReconnecting(on) 을 내놓는다(room-entry 가 부른다)');
    const a = rig(U, { inRoom: true });
    a.set('ready'); a.set('retrying'); await a.clock.advance(NOTICE); rr(a, true);
    chk(isRt(a), '★ 방 안 — 방 포트가 «다시 연결 중» 이면 띠 «서버에 다시 연결하는 중…»(단추 없음)');
    await a.clock.advance(10 * 60000);
    chk(isRt(a), '  ↳ 오래 이어져도 띠가 남는다(토스트처럼 사라지지 않음)');
    a.set('ready');   // 실제 차례 — room-rt 가 먼저 구독하지만 READY 에선 false 를 안 부른다(welcome 에서 부른다 · sim-room-rt 5-3절)
    chk(isRt(a), '★ 연결이 붙어도 방 입장 전(다시 입장 기다림 · API 기다림)이면 띠를 남긴다');
    rr(a, false);
    chk(a.band.shown === null, '  ↳ 방에 다시 붙으면(onReconnecting false) 띠를 걷는다');
    const j = rig(U, { inRoom: true });
    j.set('ready'); rr(j, true);
    chk(isRt(j), '  ↳ 연결은 붙어 있는데 다시 입장을 기다리는 중(scheduleRejoin)에도 띠');
    j.state.inRoom = false; rr(j, false);
    chk(j.band.shown === null, '  ↳ 그 사이 방을 놓으면(나가기 · 방 잃음 — onLeft) 띠를 걷는다');
    const c = rig(U, { inRoom: true });
    c.set('ready'); c.set('retrying'); await c.clock.advance(NOTICE); rr(c, true);
    c.state.inRoom = false; rr(c, false);
    chk(isRt(c), '★ 방을 놓았는데 연결이 아직 retrying 이면 띠를 그대로(방 밖 «다시 연결 중» 으로 이어짐)');
    c.set('ready');
    chk(c.band.shown === null, '  ↳ 그 뒤 붙으면 걷는다');
    const k = rig(U, { inRoom: true });
    k.set('ready'); k.set('retrying'); await k.clock.advance(NOTICE); rr(k, true); k.set('closed');
    chk(k.band.shown && k.band.shown.text === '서버 연결이 끊겼어요' && k.band.shown.button === '다시 연결', '★ 방 띠가 떠 있다가 멈추면(closed) [다시 연결] 띠로 바뀐다');
    rr(k, false);
    chk(k.band.shown && k.band.shown.button === '다시 연결', '  ↳ 방을 놓아도(onLeft) [다시 연결] 띠는 걷지 않는다');
    rr(k, true);
    chk(k.band.shown && k.band.shown.button === '다시 연결', '  ↳ 방 «다시 연결 중» 이 [다시 연결] 띠를 덮지 않는다');
    const m = rig(U, { inRoom: true });
    m.set('ready'); m.set('retrying'); await m.clock.advance(NOTICE); rr(m, true); m.set('maintenance');
    m.state.inRoom = false; rr(m, false);
    chk(m.has('maint') && m.band.shown === null, '  ↳ 점검(maintenance) — 점검 창 · 방을 놓으면 방 띠는 걷는다');
    m.state.dismiss();
    chk(m.band.shown && m.band.shown.text === '서버 점검 중이에요', '  ↳ 점검 창을 닫으면 «서버 점검 중이에요» [다시 연결](예전 그대로)');
    const o = rig(U, { inRoom: true });
    o.set('ready'); o.set('retrying'); await o.clock.advance(NOTICE); rr(o, true); o.set('off');
    chk(o.band.shown === null, '★ 로그아웃 · 계정 바꿈(off) — 방 띠를 걷는다(방 포트의 알림을 기다리지 않음)');
    o.set('connecting'); o.set('ready');
    chk(o.band.shown === null, '  ↳ 다시 켜도 방 띠가 되살아나지 않는다');
    const out = rig(U);
    out.set('ready'); out.set('retrying'); await out.clock.advance(NOTICE + 1000); rr(out, false);
    chk(isRt(out), '  ↳ 방 밖 띠는 roomReconnecting(false) 가 걷지 않는다(방 띠만 걷음)');
  }

  say('── 2. 진짜 rt-hub 위에서');
  {
    const L = loadLink(S.LINK), H = loadMod(S.HUB);
    const mk = () => {
      const clock = mkClock(), socks = [], log = [];
      class FakeWS {
        constructor(){ this.sent = []; this.closed = false; socks.push(this); }
        send(s){ if(this.closed) throw new Error('closed'); this.sent.push(JSON.parse(s)); }
        close(){ if(this.closed) return; this.closed = true; if(this.onclose) this.onclose({ code: 1000 }); }
        kill(code){ this.closed = true; if(this.onclose) this.onclose({ code }); }
        open(){ if(this.onopen) this.onopen(); }
        msg(m){ if(this.onmessage) this.onmessage({ data: JSON.stringify(m) }); }
      }
      const hub = H.createRtHub({ createLink: L.createRealtimeLink, WebSocket: FakeWS, url: () => 'wss://x', getToken: async () => 't', getVersion: async () => '0.13.0',
        deviceId: () => 'd', newSession: () => 's', now: () => clock.t, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, random: () => 0.5, log: { warn(){} } });
      const band = { shown: null, press: null, show(v, p){ this.shown = v; this.press = p; }, hide(){ this.shown = null; } };
      U.createRtStatusUi({ rt: hub, inRoom: () => false, band, notifyError: (c) => log.push('err:' + c), toLogin: () => log.push('toLogin'), withdrawing: () => false,
        forceUpdate: () => log.push('update'), maintenance: () => log.push('maint'), noticeMs: H.RECONNECT_NOTICE_MS, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout });
      const ready = async () => { await tick(); const w = socks[socks.length - 1]; w.open(); await tick(); w.msg({ t: 'ready', pv: 4, now: 0, userCode: 'u', graceMs: 20000 }); await tick(); return w; };
      return { hub, clock, socks, log, band, ready };
    };
    const e = mk(); e.hub.start(); const w = await e.ready();
    w.kill(4999); await tick();
    chk(e.band.shown && e.band.shown.button === '다시 연결' && e.log.join() === 'err:E-RT-03', '서버가 4999 로 닫음 → 띠 [다시 연결] · E-RT-03');
    e.band.press(); await e.ready();
    chk(e.hub.isReady() && e.band.shown === null && e.socks.length === 2, '  ↳ [다시 연결] 로 붙고 띠는 사라진다');
    const a = mk(); a.hub.start(); const aw = await a.ready();
    aw.kill(4001); await tick(); await a.clock.advance(1000); await tick();
    a.socks[a.socks.length - 1].open(); await tick(); a.socks[a.socks.length - 1].kill(4001); await tick();
    chk(a.log.join() === 'err:E-RT-01,toLogin', '4001 두 번 → E-RT-01 · 로그인 화면 — ' + a.log.join());
    const n = mk(); n.hub.start(); const nw = await n.ready();
    nw.kill(1006); await tick();
    await n.clock.advance(NOTICE + 1000);
    chk(n.band.shown && n.band.shown.text === '서버에 다시 연결하는 중…', '1006 이 RECONNECT_NOTICE_MS 넘게 이어지면 «다시 연결하는 중» 띠');
    const p = mk(); p.hub.start(); const pw = await p.ready();
    pw.kill(4003); await tick();
    chk(p.log.join() === 'update', '4003 → 업데이트 강제 창');
  }

  say('── 3. 띠 화면');
  {
    const mkEl = (tag) => ({ tag, style: {}, children: [], textContent: '', attrs: {}, appendChild(c){ this.children.push(c); }, setAttribute(k, v){ this.attrs[k] = v; } });
    const body = mkEl('body');
    const doc = { createElement: mkEl, body };
    const d = U.createRtBandDom(doc);
    let pressed = 0;
    d.show({ text: '<b>서버</b>', button: null }, () => { pressed++; });
    const b = body.children[0];
    chk(b && b.id === U.BAND_ID && b.children[0].textContent === '<b>서버</b>' && b.children[1].style.display === 'none' && b.style.display === 'flex',
      '띠 — 글은 textContent · 단추가 없으면 숨김 · id ' + U.BAND_ID);
    d.show({ text: '끊김', button: '다시 연결' }, () => { pressed++; });
    b.children[1].onclick();
    chk(body.children.length === 1 && b.children[1].textContent === '다시 연결' && b.children[1].style.display === '' && pressed === 1, '  ↳ 단추 글 · 누르면 부른다 · 띠는 하나만 만든다');
    d.hide();
    chk(b.style.display === 'none', '  ↳ hide');
  }

  say('── 4. 배선');
  {
    const hit = (S.DR.match(/const UI_HIT_SEL = '([^']*)'/) || [])[1] || '';
    chk(hit.split(',').map((x) => x.trim()).includes('#' + U.BAND_ID), '클릭 통과 목록(UI_HIT_SEL)에 #' + U.BAND_ID + ' — 투명 창에서도 [다시 연결] 을 누른다');
  }
}

(async () => {
await judge(SRC0);

say('── 5. mutation test');
const BREAKS = [
  ['UI', "        if(rt.state() === S.RETRYING && !deps.inRoom()) showRetrying(", "        if(rt.state() === S.RETRYING) showRetrying(", '방 안에서도 띠'],
  ['UI', "      if(bandTimer || !sawReady) return;", "      if(bandTimer) return;", '켜는 중에도 «다시 연결» 띠'],
  ['UI', "[S.OFF]: () => { sawReady = false; roomDown = false; clearBand(); }", "[S.OFF]: () => { roomDown = false; clearBand(); }", '끈(off) 뒤에도 «붙은 적 있음» 이 남아 띠'],
  ['UI', "[S.OFF]: () => { sawReady = false; roomDown = false; clearBand(); }", "[S.OFF]: () => { sawReady = false; clearBand(); }", '로그아웃(off) 뒤에도 방 띠가 남음'],
  ['UI', "    if(roomDown){ if(bandKind !== 'room') showRetrying('room'); return; }\n", "", '연결이 붙으면 방 입장 전이어도 방 띠를 걷음(옛 코드처럼 사라짐)'],
  ['UI', "    if(roomDown){ if(bandKind !== 'stopped') showRetrying('room'); return; }", "    if(roomDown){ return; }", '방 안 «다시 연결 중» 띠를 안 띄움(옛 코드 — 토스트만)'],
  ['UI', "    if(roomDown){ if(bandKind !== 'stopped') showRetrying('room'); return; }", "    if(roomDown){ showRetrying('room'); return; }", '방 띠가 [다시 연결] 띠를 덮음'],
  ['UI', "    if(bandKind !== 'room') return;\n", "", '방을 놓으면 [다시 연결] · 방 밖 띠까지 걷음'],
  ['UI', "    if(sawReady && rt.state() === S.RETRYING){ bandKind = 'retrying'; return; }\n", "", '방을 놓았는데 아직 끊겨 있어도 띠가 사라짐'],
  ['UI', "      }, noticeMs);", "      }, 1000);", '짧은 끊김에도 띠(noticeMs 를 안 씀)'],
  ['UI', "    [S.READY]: () => { sawReady = true; clearBand(); },", "    [S.READY]: () => { sawReady = true; },", '붙어도 띠가 남음'],
  ['UI', "    if(bandTimer){ deps.clearTimeout(bandTimer); bandTimer = null; }\n", "", '붙어도 띠 타이머가 남아 띠'],
  ['UI', "if(beginSignOut()){ notifyError('E-RT-01'); deps.toLogin(); }", "if(beginSignOut()){ deps.toLogin(); }", '로그인 풀림에 번호 없음'],
  ['UI', "if(beginSignOut()){ notifyError('E-RT-01'); deps.toLogin(); }", "if(beginSignOut()){ notifyError('E-RT-01'); }", '로그인 풀림인데 로그인 화면으로 안 감'],
  ['UI', "    if(signingOut) return false;\n", "", '로그인 화면 보내기를 두 번'],
  ['UI', "if(!deps.withdrawing() && beginSignOut())", "if(beginSignOut())", '탈퇴 중에도 «로그아웃됐어요»'],
  ['UI', "{ notifyError('E-RT-02'); deps.toLogin(); }", "{ notifyError('E-RT-02'); }", '계정 로그아웃인데 로그인 화면으로 안 감'],
  ['UI', "    [S.UPDATE]: () => { clearBand(); deps.forceUpdate(); },", "    [S.UPDATE]: () => { clearBand(); },", '4003 에 업데이트 창 없음'],
  ['UI', "deps.maintenance(() => rt.start({ claim: false }), showMaintBand);", "deps.maintenance(() => rt.start({ claim: true }), showMaintBand);", '점검 뒤 다시 붙기가 claim(남을 밈)'],
  ['UI', "deps.maintenance(() => rt.start({ claim: false }), showMaintBand);", "rt.start({ claim: false });", '점검이면 창 없이 바로 다시 붙음'],
  ['UI', "deps.maintenance(() => rt.start({ claim: false }), showMaintBand);", "deps.maintenance(() => rt.start({ claim: false }));", '점검 창을 닫으면 [다시 연결] 띠가 없음'],
  ['UI', "      notifyError('E-RT-03');\n", "", '모르는 닫힘에 번호 없음'],
  ['UI', "      showBand('stopped', { text: TEXT.CLOSED, button: TEXT.RECONNECT }, reconnect);", "      reconnect();", '모르는 닫힘에 저절로 다시 붙음'],
  ['UI', "  const reconnect = () => { bandKind = null; band.hide(); rt.start({ claim: false }); };", "  const reconnect = () => { bandKind = null; band.hide(); };", '[다시 연결] 이 안 붙음'],
  ['UI', "      els.text.textContent = v.text;", "      els.text.innerHTML = v.text;", '띠 글을 HTML 로'],
  ['DR', "#rtBand, ", "", '클릭 통과 목록에 띠 없음'],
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
