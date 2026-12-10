/* ═══ 🌙 sim-noise.js — 백색소음 (2026-09-23 · 개정 64 신설 · handoff-2026-09-23-noise §4) ═══════════════════
   [무엇을 지키나] 진짜 noise.js · noise-sounds.js 를 스텁 위에서 돌린다.
   ・2절: 합성 규칙(«합치기» 확정), 1명 50 · 2명 70 · 3명+ 90 · 내 소리 100 · 회사원 무음 ·
          체크를 끄면 내 소리만 · 멈춤/잠 자세는 무음 · 모르는 종류는 버림.
   ・3절: 좌석 읽기 — focus 만 · 숨긴 사람 제외 · 자리추가 판(findMySeat) · 회사원 모드.
   ・5절: 소리 자료, 셋 다 WebM/Opus · 자료 파일 크기 상한.
   (1절 마크업 · 4절 전파 · 재생 상수 글자 찾기는 #1221 에서 걷었다)
   [실행] node checks/run.js sim-noise */
'use strict';
const fs = require('fs'), vm = require('vm');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const NZ = read('noise.js'), SND = read('noise-sounds.js');
if(!NZ || !SND){ say('  ? 원본 못 찾음, noise.js · noise-sounds.js'); process.exit(2); }

/* ── 실제 noise.js 를 돌린다(스텁 위) ── */
const env = { office:false, hidden:new Set(), states:new Map(), now:1000, sent:[], store:{}, intervals:0, listeners:[] };
function mkSeat(o){ return Object.assign({ remote:true }, o); }
const ctx = {
  console, Math, JSON, Object, Array, String, Number, parseInt, Promise, Uint8Array, atob:(s)=>Buffer.from(s, 'base64').toString('binary'),
  performance:{ now:()=>env.now },
  localStorage:{ getItem:(k)=> (k in env.store) ? env.store[k] : null, setItem:(k, v)=>{ env.store[k] = String(v); } },
  setInterval:()=>{ env.intervals++; return 1; },
  document:{ readyState:'complete', getElementById:()=>null, addEventListener(){}, activeElement:null },
  seats:[], findMySeat:()=> ctx.seats.find(s=>s.isMe) || null,
  seatState:(s)=> env.states.get(s) || 'idle',
  hiddenSeatsMod:{ _seatHidden:(s)=> env.hidden.has(s) },   // 🙈 hidden-seats.js 가 내놓는 이름(app.js 의 hiddenSeatsMod)
  Presence:{ setNoise:(k)=>env.sent.push(k) },
};
ctx.officeModeMod = { officeMode: ()=>env.office };   // 회사원 모드 깃발은 launcher/office-mode.js 가 갖는다(noise.js 는 deps 로 받는다)
ctx.window = ctx;
ctx.window.addEventListener = (ev)=>env.listeners.push(ev);
vm.createContext(ctx);
vm.runInContext(SND, ctx, { filename:'noise-sounds.js' });
vm.runInContext(NZ, ctx, { filename:'noise.js' });
ctx.TwNoise.createNoise({ officeModeMod: ctx.officeModeMod, seats: ctx.seats, findMySeat: (...a)=>ctx.findMySeat(...a), seatState: (...a)=>ctx.seatState(...a), hiddenSeatsMod: ctx.hiddenSeatsMod, Presence: ctx.Presence });   // app.js 끝의 만드는 줄과 같다(M23)
const N = ctx.TW_NOISE;

say('── 2. 합성 규칙 («합치기»)');
{
  chk(!!(N && N.mix && N._gather && N.kind && N.setKind), 'window.TW_NOISE — kind · setKind · mix · _gather');
  const o = (k, n, f = true) => Array.from({ length:n }, () => ({ kind:k, focus:f }));
  const M = (others, mine, extra) => N.mix(Object.assign({ office:false, withOthers:true, others, mine: mine || { kind:'', focus:false } }, extra || {}));
  let r = M(o('pencil', 1)); chk(r.pencil === 0.5, '1명 → 50%');
  r = M(o('pencil', 2)); chk(r.pencil === 0.7, '2명 → 70%');
  r = M(o('pencil', 3)); chk(r.pencil === 0.9, '3명 → 90%');
  r = M(o('pencil', 7)); chk(r.pencil === 0.9, '7명이어도 90%(한 벌만 · 볼륨만)');
  r = M(o('pencil', 1), { kind:'pencil', focus:true }); chk(r.pencil === 1 && Object.keys(r).length === 1, '내 소리 = 같은 벌을 100% 로(따로 한 벌을 더 틀지 않는다)');
  r = M(o('keyboard', 2), { kind:'pencil', focus:true }); chk(r.pencil === 1 && r.keyboard === 0.7, '내 연필 100 · 남의 키보드 2명 70');
  r = M([].concat(o('pencil', 2), o('keyboard', 1), o('page', 1))); chk(Object.keys(r).length === 3, '종류 셋 → 셋 다(상한 3겹 안)');
  r = M(o('pencil', 2, false)); chk(Object.keys(r).length === 0, '멈춤 자세(focus 아님)인 사람은 안 들린다');
  r = M(o('pencil', 2), { kind:'keyboard', focus:false }); chk(r.pencil === 0.7 && !r.keyboard, '내가 멈추면 내 소리만 빠진다');
  r = M(o('pencil', 2), { kind:'keyboard', focus:true }, { withOthers:false }); chk(r.keyboard === 1 && !r.pencil, '체크를 끄면 내 소리만');
  r = M(o('pencil', 3), { kind:'pencil', focus:true }, { office:true }); chk(Object.keys(r).length === 0, '🏢 회사원 모드 → 내 것도 남의 것도 무음');
  r = M([{ kind:'drum', focus:true }, { kind:'', focus:true }, { kind:null, focus:true }]); chk(Object.keys(r).length === 0, '모르는 종류 · 빈 값은 버린다');
}

say('── 3. 좌석 읽기');
{
  const me = { isMe:true, remote:false }, a = mkSeat({ remoteNoise:'pencil' }), b = mkSeat({ remoteNoise:'pencil' }), c = mkSeat({ remoteNoise:'keyboard' }), d = mkSeat({ remoteNoise:null });
  ctx.seats.push(me, a, b, c, d);
  [me, a, b, c, d].forEach(s=>env.states.set(s, 'focus'));
  N.setKind('page');
  chk(N.kind() === 'page' && env.store['tw.noise.kind'] === 'page' && env.sent[env.sent.length - 1] === 'page', '고르면 저장(tw.noise.kind) · 방에 알림(Presence.setNoise)');
  let r = N.mix(N._gather(env.now)); chk(r.page === 1 && r.pencil === 0.7 && r.keyboard === 0.5, '내 책장 100 · 연필 2명 70 · 키보드 1명 50');
  env.states.set(a, 'idle'); r = N.mix(N._gather(env.now)); chk(r.pencil === 0.5, '한 명이 멈춤 자세 → 1명 비율로');
  ['sleep', 'dance', 'pet'].forEach(st=>{ env.states.set(me, st); });
  r = N.mix(N._gather(env.now)); chk(!r.page, '내가 focus 가 아니면(잠·춤·쓰다듬기) 내 소리 없음');
  env.states.set(me, 'focus'); env.states.set(a, 'focus');
  env.hidden.add(b); r = N.mix(N._gather(env.now)); chk(r.pencil === 0.5, '🙈 숨긴 사람의 소리는 안 듣는다'); env.hidden.clear();
  env.office = true; r = N.mix(N._gather(env.now)); chk(Object.keys(r).length === 0, '회사원 모드 깃발(officeModeMod.officeMode())을 읽는다'); env.office = false;
  me.isMe = false; ctx.findMySeat = ()=> me; r = N.mix(N._gather(env.now)); chk(r.page === 1, '내 좌석은 findMySeat 기준(자리추가 판)'); me.isMe = true;
  N.setKind('bogus'); chk(N.kind() === '' && env.sent[env.sent.length - 1] === '', '모르는 값으로 고르면 끄기로');
  chk(env.intervals === 1, '틱 하나(setInterval 한 번)');
  chk(env.listeners.includes('pointerdown') && env.listeners.includes('keydown'), '첫 제스처에서 오디오를 만든다(pointerdown · keydown)');
}

say('── 5. 소리 자료 · 재생 상수');
{
  const S = ctx.TW_NOISE_SOUNDS || {};
  ['pencil', 'keyboard', 'page'].forEach(k=>{
    const m = /^data:audio\/webm;base64,([A-Za-z0-9+/=]+)$/.exec(S[k] || '');
    const b = m ? Buffer.from(m[1], 'base64') : null;
    chk(!!b && b.length > 20000 && b.readUInt32BE(0) === 0x1A45DFA3 && b.includes(Buffer.from('OpusHead')), k + ' — WebM/Opus (' + (b ? Math.round(b.length / 1024) : 0) + 'KB)');
  });
  chk(SND.length < 700 * 1024, '자료 파일 700KB 미만(' + Math.round(SND.length / 1024) + 'KB)');
}

say('── 6. 오디오 장치 상태(audioState — 소리 진단 줄이 읽는다)');
{
  /* 새 판에서 돌린다 — 첫 제스처 전에는 장치가 없고(null), 제스처 뒤에는 AudioContext 상태를 그대로 돌려준다 */
  const run = (src) => {
    const hs = {};
    const node = () => ({ gain:{ value:0, setTargetAtTime(){} }, threshold:{}, knee:{}, ratio:{}, attack:{}, release:{}, connect(){} });
    class AC { constructor(){ this.state = 'suspended'; this.destination = {}; this.currentTime = 0; }
      createGain(){ return node(); } createDynamicsCompressor(){ return node(); }
      resume(){ this.state = 'running'; return Promise.resolve(); } decodeAudioData(){ return Promise.resolve({}); } }
    const c = Object.assign({}, ctx, { setInterval:()=>1, AudioContext:AC, TW_NOISE_SOUNDS:{} });
    c.window = c;
    c.addEventListener = (ev, fn)=>{ hs[ev] = fn; };
    vm.createContext(c);
    vm.runInContext(src, c, { filename:'noise.js' });
    const mod = c.TwNoise.createNoise({ officeModeMod: c.officeModeMod, seats: [], findMySeat: ()=>null, seatState: ()=>'idle', hiddenSeatsMod: c.hiddenSeatsMod, Presence: c.Presence });
    const r = { api: !!(mod && typeof mod.audioState === 'function') };
    if(!r.api) return r;
    r.before = mod.audioState();
    hs.pointerdown();
    r.after = mod.audioState();
    return r;
  };
  const r = run(NZ);
  chk(r.api && r.before === null, 'createNoise 가 audioState 를 내놓는다 · 첫 제스처 전에는 장치가 없어 null');
  chk(r.after === 'running', '  제스처 뒤에는 AudioContext 상태를 그대로(만들고 깨움 → running)');
  const broken = run(NZ.replace('  return { audioState: ()=> ctx ? ctx.state : null };\n', ''));
  chk(!broken.api, 'mutation test — audioState 를 안 돌려주면 6절이 빨강');
}

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
