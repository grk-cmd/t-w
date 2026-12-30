/* sim-lecture-sound.js — 🔊 강의 소리 확인(sound-wasapi.js · sound-worker.js · sysinput soundOf)
   실행:  node checks/run.js sim-lecture-sound
   ・1절: 가짜 COM 메모리 위에서 read() 를 돌린다 — 맞는 vtable 번호 · 인자로 부르는가 · 받은 인터페이스를 모두 놓는가 · 소리 크기 경계 · 전체 실패는 null · 하나만 실패하면 나머지는 읽고 complete 거짓 · 기록 한 번
   ・2절: 일꾼 · sysinput-win.js soundOf(기다리지 않음 · 고장 · 오래된 답) · 맥은 없음 · 설치본 파일 목록
   ・3절: mutation test
   ⚠️ 진짜 Windows 소리는 여기서 못 본다 — 실기기 확인 몫이다. */
'use strict';
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const chk = (ok, msg) => { ok ? pass++ : fail++; console.log('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, path.join('apps', 'desktop', f)]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const SRC = { w: read('sound-wasapi.js'), k: read('sound-worker.js'), win: read('sysinput-win.js'), mac: read('sysinput-mac.js'), pkg: read('package.json') };
for (const k in SRC) if (!SRC[k]) { console.log('  ? 원본 못 찾음 — ' + k); process.exit(2); }
const loadW = (src) => { const m = { exports: {} }; new Function('module', 'require', 'Buffer', src)(m, require, Buffer); return m.exports; };

/* 가짜 COM — 인터페이스마다 주소 하나 · 첫 칸이 vtable · 헤더 순서대로 채운다. 틀린 번호를 부르면 wrong 에 남는다 */
const HR = (n) => n | 0;
const IID = { meter: 'C02216F6', ctl2: 'BFB7FF88', mgr2: '77AA99A0', en: 'A95664D2', clsid: 'BCDE0395' };
const isId = (b, h) => b.readUInt32LE(0).toString(16).toUpperCase().padStart(8, '0') === h;
function fakeKoffi(sessions, o) {
  o = o || {};
  const mem = new Map(), fns = new Map(), live = new Set(), wrong = []; let next = 0x1000;
  const alloc = (n) => { const a = next; next += n * 8; return a; };
  function obj(kind, slots) {
    const self = alloc(1), vt = alloc(20);
    mem.set(self, vt);
    for (let i = 0; i < 20; i++) {
      const f = alloc(1); mem.set(vt + i * 8, f);
      fns.set(f, slots[i] || ((...a) => { wrong.push(kind + '[' + i + ']'); return HR(0x80004001); }));
    }
    fns.set(mem.get(vt + 16), () => { if (!live.delete(self)) wrong.push('두 번 놓음 ' + kind); return 0; });
    live.add(self);
    return self;
  }
  const give = (out, v) => { out[0] = v; return 0; };
  const session = (s) => obj('control', {
    0: (me, id, out) => isId(id, IID.meter) ? give(out, obj('meter', { 3: (m, p) => s.bad ? HR(0x88890004) : give(p, s.peak) }))
      : isId(id, IID.ctl2) ? give(out, obj('ctl2', { 14: (m, p) => give(p, s.pid) })) : HR(0x80004002),
  });
  const device = (list) => obj('device', { 3: (me, id, ctx, prm, out) => {
    if (o.badDevice === true || o.badDevice === sessions.indexOf(list)) return HR(0x88890004);
    if (!isId(id, IID.mgr2) || ctx !== 23 || prm !== null) return HR(0x80070057);
    return give(out, obj('mgr', { 5: (m, p) => give(p, obj('sessions', { 3: (x, n) => give(n, list.length), 4: (x, i, p2) => give(p2, session(list[i])) })) }));
  } });
  const dll = {
    CoInitializeEx: () => o.initHr || 0,
    CoCreateInstance: (cls, outer, ctx, id, out) => {
      if (o.createHr) return HR(o.createHr);
      if (!isId(cls, IID.clsid) || !isId(id, IID.en)) return HR(0x80040154);
      return give(out, obj('enumerator', { 3: (me, flow, mask, p) => flow === 0 && mask === 1
        ? give(p, obj('devices', { 3: (x, n) => give(n, sessions.length), 4: (x, i, p2) => give(p2, device(sessions[i])) })) : HR(0x80070057) }));
    },
    OpenProcess: (acc, inh, pid) => (acc === 0x1000 && pid !== 99) ? pid : 0,
    CloseHandle: (h) => { o.closed = (o.closed || 0) + 1; return 1; },
    QueryFullProcessImageNameW: (h, f, buf, n) => { const s = 'C:\\Program Files\\' + sessions.flat().find(x => x.pid === h).exe; buf.write(s, 'utf16le'); n[0] = s.length; return 1; },
  };
  return {
    wrong, live,
    sizeof: () => o.ptr || 8,
    proto: (sig) => ({ sig }),
    load: (name) => { if (o.noDll) throw new Error('no dll'); return { func: (sig) => dll[/(\w+)\(/.exec(sig)[1]] }; },
    decode: (addr, type) => type === 'uintptr_t' ? mem.get(Number(addr)) : fns.get(Number(addr)),
  };
}
const DEV = [[{ pid: 1, peak: 0.4, exe: 'Chrome.EXE' }, { pid: 2, peak: 0, exe: 'quiet.exe' }, { pid: 3, peak: 0.001, exe: 'edge-of.exe' }, { pid: 4, peak: 0.00099, exe: 'hiss.exe' }],
  [{ pid: 5, peak: 1, exe: 'whale.exe' }, { pid: 1, peak: 0.2, exe: 'Chrome.EXE' }, { pid: 99, peak: 1, exe: 'locked.exe' }, { pid: 0, peak: 1, exe: 'system' }]];
function run(src, sessions, o) {
  const logs = [], k = fakeKoffi(sessions, o);
  const r = loadW(src).createSoundReader({ requireKoffi: () => k, log: (m) => logs.push(m) });
  const a = r.read(), b = r.read();
  return { usable: r.usable(), names: a && a.names, complete: a && a.complete, nul: a === null, again: b, logs, wrong: k.wrong, live: k.live.size };
}
function judge(src) {
  const f = {};
  try {
    const a = run(src, DEV);
    f.names = JSON.stringify(a.names) === JSON.stringify(['chrome.exe', 'edge-of.exe', 'whale.exe']) && a.complete === true;
    f.slots = a.wrong.length === 0;
    f.freed = a.live === 0;
    const n = run(src, []); f.none = JSON.stringify(n.names) === '[]' && n.complete === true;
    const b = run(src, DEV, { badDevice: 0 });
    f.part = JSON.stringify(b.names) === '["whale.exe","chrome.exe"]' && b.complete === false && b.logs.length === 1 && b.live === 0;
    const all = run(src, DEV, { badDevice: true });
    f.bad = JSON.stringify(all.names) === '[]' && all.complete === false && all.again.complete === false && all.logs.length === 1 && all.live === 0;
    const s = run(src, [[{ pid: 6, bad: true, exe: 'x.exe' }, DEV[0][0]]]);
    f.sess = JSON.stringify(s.names) === '["chrome.exe"]' && s.complete === false && s.live === 0;
    const c = run(src, DEV, { createHr: 0x80040154 });
    f.create = c.nul && c.again === null && c.logs.length === 1;
    const O = { badDevice: 0 }, logs = [], R = loadW(src).createSoundReader({ requireKoffi: () => fakeKoffi(DEV, O), log: (m) => logs.push(m) });
    R.read(); O.badDevice = undefined; const good = R.read().complete; O.badDevice = 0; R.read(); f.relog = good === true && logs.length === 2;
    f.off = !run(src, DEV, { noDll: true }).usable && !run(src, DEV, { ptr: 4 }).usable && !run(src, DEV, { initHr: -1 }).usable && run(src, DEV, { initHr: 0x80010106 | 0 }).usable;
  } catch (e) { f.err = e.message; }
  return f;
}
console.log('── 1. 소리 읽기(가짜 COM)');
const J = judge(SRC.w);
chk(J.names, '모든 장치에서 소리 나는 프로그램만 · 소문자 이름 · 경계 0.001 은 소리 · 그 아래는 무음 · pid 0 · 못 여는 프로세스는 뺀다' + (J.err ? ' — ' + J.err : ''));
chk(J.slots, '틀린 vtable 번호를 부르지 않는다');
chk(J.freed, '받은 인터페이스를 모두 한 번씩 놓는다');
chk(J.none, '출력 장치가 없으면 빈 목록(실패가 아니다)');
chk(J.part, '★ 장치 하나가 실패해도 다른 장치의 소리는 읽는다 · complete 거짓 · 기록 한 번 · 다 놓는다');
chk(J.sess, '★ 세션 하나가 실패해도 같은 장치의 나머지를 읽는다');
chk(J.bad, '모두 실패면 이름 없음 · complete 거짓(무음으로 보지 않게)');
chk(J.create, '장치 목록을 못 얻으면 null');
chk(J.relog, '다시 다 읽힌 뒤의 새 실패는 다시 적는다');
chk(J.off, 'DLL 없음 · 32비트 · CoInitializeEx 실패면 못 씀 · 이미 다른 방식으로 켜진 COM 은 쓴다');
const G = loadW(SRC.w);
chk(G.guid('C02216F6-8C67-4B5B-9D00-D008E73E0064').toString('hex') === 'f61622c0678c5b4b9d00d008e73e0064', 'GUID 바이트 순서');

console.log('── 2. 일꾼 · sysinput soundOf · 설치본');
function worker(reader) {
  const sent = [], h = {};
  new Function('require', SRC.k)((n) => n === 'worker_threads' ? { parentPort: { postMessage: (m) => sent.push(m), on: (e, f) => { h[e] = f; } } } : { createSoundReader: () => reader });
  return { sent, h };
}
let w = worker({ usable: () => true, read: () => ({ names: ['a.exe'], complete: true }) });
chk(w.sent.length === 0, '일꾼은 스스로 읽지 않는다');
w.h.message({ read: true }); w.h.message({});
chk(JSON.stringify(w.sent) === '[{"sound":{"names":["a.exe"],"complete":true}}]', '물을 때만 한 번 읽어 답한다');
w = worker({ usable: () => false, read: () => null });
chk(JSON.stringify(w.sent) === '[{"off":true}]' && !w.h.message, '못 쓰면 off 를 알리고 받지 않는다');

/* soundOf 구역만 떼어 가짜 Worker · 시계로 돌린다 */
const part = (src) => { const i = src.indexOf("const SOUND_WORKER_NAME"), j = src.indexOf('module.exports = {', i); return src.slice(i, j); };
function sys(src, o) {
  o = o || {}; const S = { now: 1e6, posted: 0, logs: [], made: 0, h: {} };
  class Worker { constructor(f) { S.made++; S.file = f; if (o.throws) throw new Error('x'); } on(e, f) { S.h[e] = f; } postMessage() { S.posted++; } unref() { S.unref = true; } }
  S.soundOf = new Function('require', '_unpackedFile', '_log', 'Date', part(src) + ';return soundOf;')(() => ({ Worker }), (n) => 'U/' + n, (m) => S.logs.push(m), { now: () => S.now });
  S.reply = (names, partial) => S.h.message({ sound: names && { names, complete: !partial } });
  return S;
}
function judgeSys(src) {
  const f = {};
  try {
    let s = sys(src);
    f.first = s.soundOf('Chrome.exe') === 'wait' && s.posted === 1 && s.soundOf('Chrome.exe') === 'wait' && s.posted === 1 && s.unref === true && s.file === 'U/sound-worker.js';
    s.reply(['chrome.exe']);
    f.on = s.soundOf('Chrome.exe') === 'on' && s.soundOf('whale.exe') === 'off' && s.posted === 2;
    s.now += 3001;
    f.stale = s.soundOf('chrome.exe') === 'wait';
    s = sys(src); s.soundOf('a'); let last = '';
    for (let i = 0; i < 20; i++) { s.reply(null); s.now += 500; last = s.soundOf('a'); }
    f.edge = last === 'wait'; s.reply(null); s.now += 500; f.fail = s.soundOf('a') === 'fail';
    s.reply(['a']); f.back = s.soundOf('a') === 'on';
    s = sys(src); s.soundOf('a'); s.reply(null); s.now += 3600e3;
    f.fresh = s.soundOf('a') === 'wait';
    s = sys(src); s.soundOf('a'); s.reply(['a'], true);
    f.partOn = s.soundOf('a') === 'on' && s.soundOf('b') === 'wait';
    s = sys(src); s.soundOf('b'); last = '';
    for (let i = 0; i < 21; i++) { s.reply([], true); s.now += 500; last = s.soundOf('b'); if (i === 18) f.partWait = last === 'wait'; }
    f.partFail = last === 'fail'; s.reply(['b'], true); f.partBack = s.soundOf('b') === 'on'; s.reply([], true); f.partReset = s.soundOf('b') === 'wait';
    s = sys(src, { throws: true });
    f.throws = s.soundOf('a') === 'fail' && s.soundOf('a') === 'fail' && s.made === 1 && s.logs.length === 1;
    s = sys(src); s.soundOf('a'); s.h.exit(1);
    f.dead = s.soundOf('a') === 'fail' && s.made === 1 && s.logs.length === 1;
  } catch (e) { f.err = e.message; }
  return f;
}
const Y = judgeSys(SRC.win);
chk(Y.first, '첫 물음은 wait · 답이 오기 전에는 또 부탁하지 않는다 · 풀린 폴더의 일꾼 · 종료를 붙잡지 않는다' + (Y.err ? ' — ' + Y.err : ''));
chk(Y.on, '답이 오면 on · off(대소문자 무시)');
chk(Y.stale, '3초 넘은 답은 지금 소리로 보지 않는다');
chk(Y.edge && Y.fail && Y.back, '읽기 실패가 10초까지는 wait · 넘으면 fail · 다시 읽히면 on');
chk(Y.fresh, '오래 안 묻다가 다시 물으면 고장 시계를 새로 센다');
chk(Y.partOn, '★ 못 읽은 장치가 있어도 소리가 보이면 on · 안 보이면 off 가 아니라 wait');
chk(Y.partWait && Y.partFail && Y.partBack && Y.partReset, '  그대로 10초 넘으면 fail · 소리가 보이면 바로 on · 시계도 새로');
chk(Y.throws && Y.dead, '일꾼을 못 띄우거나 죽으면 fail · 다시 띄우지 않고 기록 한 번');
chk(/soundOf, soundSupported: true/.test(SRC.win) && /soundOf, soundSupported: false/.test(SRC.mac), 'win · mac 이 같은 이름을 내보내고 맥은 지원 안 함');
const pk = JSON.parse(SRC.pkg).build;
chk(['sound-wasapi.js', 'sound-worker.js'].every(f => pk.files.includes(f) && pk.asarUnpack.includes(f)) && ['lecture-store.js', 'lecture-match.js'].every(f => pk.files.includes(f)), '★ 설치본 — 일꾼 파일은 build.files · asarUnpack 에, 저장 · 규칙 파일은 build.files 에');

console.log('── 3. mutation test');
const mut = (name, src, a, b, j, key) => { const s = src.replace(a, b); const r = j(s); chk(s !== src && !r[key], name); };
mut('pid 를 다른 번호로', SRC.w, 'GetProcessId: 14', 'GetProcessId: 13', judge, 'names');
mut('세션 목록을 다른 번호로', SRC.w, 'GetSessionEnumerator: 5', 'GetSessionEnumerator: 4', judge, 'slots');
mut('놓지 않음', SRC.w, 'finally{ method(self, VT.Release, lib.release)(self); }', 'finally{}', judge, 'freed');
mut('무음 기준 없음', SRC.w, 'if(!(peak >= SOUND_MIN_PEAK)) return;', '', judge, 'names');
mut('장치 하나 실패로 모두 버림', SRC.w, "attempt(() => using(call(col, VT.CollectionItem, lib.getItem, 'DeviceItem', [i]), (dev) => deviceOf(dev, names)))", "using(call(col, VT.CollectionItem, lib.getItem, 'DeviceItem', [i]), (dev) => deviceOf(dev, names))", judge, 'part');
mut('못 읽은 장치를 숨김', SRC.w, 'complete = false;', '', judge, 'part');
mut('못 읽은 장치가 있는데 무음으로 봄', SRC.win, '(fresh && _snd.complete)', 'fresh', judgeSys, 'partOn');
mut('답을 기다리지 않고 또 부탁', SRC.win, 'if(!_sndAsking){', 'if(true){', judgeSys, 'first');
mut('오래된 답을 그대로 씀', SRC.win, '!!_snd && now - _sndAt <= SOUND_STALE_MS', '!!_snd', judgeSys, 'stale');
mut('고장을 wait 로 숨김', SRC.win, "? 'fail' : 'wait'", "? 'wait' : 'wait'", judgeSys, 'fail');
console.log((fail ? '✗' : '✓') + ' sim-lecture-sound: 통과 ' + pass + ' · 실패 ' + fail);
process.exit(fail ? 1 : 0);
