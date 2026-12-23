/* ═══ 🔢 sim-room-code-len.js — 방 코드 입장은 4자리 본문만 (room/room-entry.js) ═══════════════
   [무엇을 지키나] 규칙 rooms/$room 이 XXXX-XXXX 모양만 받는다. 코드 칸에 1~3자(또는 5자)를 넣고 Enter 를 누르면
     예전엔 startRoom('WORK-AB') 로 가서 쓰기가 전부 조용히 거절된 채 «연결됐어요» 만 뜨는 빈 방에 들어갔다.
   ・1절: doJoinRoom · doJoinSecretRoom 을 떼어 실제로 돌린다 — 4자리 · 접두어 붙여넣기 · 별표 시크릿 · 빈 칸(랜덤)은 그대로,
          1~3자 · 5자는 안내만 하고 방에 안 간다 · 로비 모달 칸(randomOnEmpty: false)은 빈 칸이면 안내만(랜덤은 [빠른시작])
   ・1-1절: 입장 중 막기 — 로비 카드(joinRoom) · 코드 칸 · 시크릿룸 칸 · 랜덤 참여가 깃발 하나를 같이 본다 · 막힌 누름은 안내 토스트 · 던져도 풀린다
   ・1-2절: 로비 모달 칸 연결 · 배선 글을 가짜 문서 위에서 돌려 [입장] · Enter 가 randomOnEmpty: false 를 넘기는지(F1 칸은 그대로)
   ・2절: mutation test · 길이 검사 · 막기 · 배선을 빼면 빨강
   [실행] node checks/run.js sim-room-code-len */
'use strict';
const fs = require('fs');
const path = require('path');
function findUp(name){
  const stack = ['.'];
  while(stack.length){
    const d = stack.shift();
    const f = path.join(d, name);
    if(fs.existsSync(f)) return f;
    for(const e of fs.readdirSync(d, { withFileTypes: true })) if(e.isDirectory() && e.name !== 'node_modules' && !e.name.startsWith('.')) stack.push(path.join(d, e.name));
  }
  return null;
}
const f = findUp('room-entry.js');
const MOD = f ? fs.readFileSync(f, 'utf8') : '';
process.exitCode = 1;   // 끝까지 못 가고 조용히 끝나면(기다림이 안 풀림 등) 초록으로 읽히지 않게 — 맨 끝에서만 0

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
function grabFn(src, head){
  const i = src.indexOf(head);
  if(i < 0) return null;
  let k = src.indexOf('{', i + head.length - 1), d = 0;
  for(; k < src.length; k++){ if(src[k] === '{') d++; else if(src[k] === '}' && --d === 0) return src.slice(i, k + 1); }
  return null;
}
const grabLine = (src, head) => { const i = src.indexOf(head); return i < 0 ? null : src.slice(i, src.indexOf('\n', i)); };

/* 입장 함수들을 진짜 글로 싣는다 — startRoom · 랜덤 참여는 가짜(기다리게 할 수 있음) */
function loadJoin(src, startRoom, o){
  o = o || {};
  const parts = [grabLine(src, 'const ROOM_CODE_BODY_RE ='), grabLine(src, 'let _joiningRoom = false;'), grabLine(src, 'const JOINING_MSG ='), grabFn(src, 'function _joinBusy(){'), grabFn(src, 'async function _whileJoining(fn){'), grabLine(src, 'function joinRoom(code){'), grabLine(src, 'function joinRoomWith(getCode){'),
    grabFn(src, 'async function doJoinRandomRoom(){'),
    grabFn(src, 'async function doJoinRoom(codeInputEl, opts){'), grabFn(src, 'function _secretBodyOf(typed){'), grabFn(src, 'function secretCodeFrom(typed){'), grabFn(src, 'async function doJoinSecretRoom(codeInputEl){')];
  if(parts.some(p => !p)) throw new Error('room-entry.js 에서 ROOM_CODE_BODY_RE · _joiningRoom · JOINING_MSG · _joinBusy · _whileJoining · joinRoom · joinRoomWith · doJoinRandomRoom · doJoinRoom · _secretBodyOf · secretCodeFrom · doJoinSecretRoom 을 못 찾음');
  const out = { room: null, rooms: [], toasts: [], random: 0 };
  /* 랜덤 참여는 진짜 doJoinRandomRoom — 후보 찾기(방 포트 random)만 가짜 */
  const fns = new Function('toast', 'startRoom', '_resolveRoomCode', '_randomRooms', 'TwErrorCodes', '_myRoomPrefix',
    parts.join('\n') + '\nreturn { doJoinRoom, doJoinSecretRoom, joinRoom, joinRoomWith, secretCodeFrom };')(
    (m) => out.toasts.push(m), (code) => { out.room = code; out.rooms.push(code); return startRoom ? startRoom(code) : undefined; },
    (body, pre) => pre + body, async () => { out.random++; return ['WORK-RR77']; }, { notify(){} }, () => 'WORK-');
  return { fns, out };
}
/* 코드 칸에 v 를 넣고 입장 — 간 방(없으면 null) · 안내 · 랜덤 참여 횟수 */
async function join(src, fnName, v, opts){
  const { fns, out } = loadJoin(src);
  await fns[fnName]({ value: v, dataset: {} }, opts);
  return out;
}
/* 입장 중 막기 — 연결을 기다리는 동안(startRoom 이 안 끝남) 다른 길로 또 눌러 본다 */
async function guard(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let release = null;
  const pending = () => new Promise((res) => { release = res; });
  const { fns, out } = loadJoin(src, pending);
  const tick = () => new Promise((res) => setImmediate(res));
  /* 막히지 않으면 가짜 startRoom 이 영영 안 끝난다 — 기다림에 시간 제한(안 그러면 할 일이 없어진 node 가 조용히 끝난다) */
  const settle = (p) => Promise.race([p, new Promise((res) => setTimeout(res, 20))]);
  const p1 = fns.joinRoom('WORK-AA11'); await tick();
  await settle(fns.joinRoom('WORK-BB22'));
  await settle(fns.doJoinRoom({ value: 'CC33', dataset: {} }, { randomOnEmpty: false }));
  await settle(fns.doJoinSecretRoom({ value: 'DD44', dataset: {} }));
  t(out.rooms.join() === 'WORK-AA11', '★ 로비 카드(joinRoom)로 연결을 기다리는 사이 — 카드 · 코드 칸 [입장] · 시크릿룸 칸을 또 눌러도 안 겹친다');
  const BUSY = '방에 들어가는 중이에요. 잠시만 기다려 주세요';
  t(out.toasts.length === 3 && out.toasts.every((m) => m === BUSY), '★ 막힌 누름마다 «방에 들어가는 중이에요» 안내(세 번 눌러 세 번)');
  release(); await settle(p1);
  await (async () => { const p = fns.doJoinRoom({ value: 'CC33', dataset: {} }, { randomOnEmpty: false }); await tick(); await settle(fns.joinRoom('WORK-EE55')); release(); await settle(p); })();
  t(out.rooms.join() === 'WORK-AA11,WORK-CC33' && out.toasts.length === 4, '  연결이 끝나면 다시 누를 수 있고(안내 없음) · 코드 칸으로 기다리는 사이 카드도 막힌다(안내 한 번)');
  await (async () => { const p = fns.doJoinRoom({ value: '', dataset: {} }); await tick(); await tick(); await settle(fns.joinRoom('WORK-FF66')); release(); await settle(p); })();
  t(out.random === 1 && out.rooms.join() === 'WORK-AA11,WORK-CC33,WORK-RR77', '★ 랜덤 참여(진짜 doJoinRandomRoom)로 연결을 기다리는 사이도 막힌다');
  /* 코드를 받아 와 들어가는 입장(최근 방 🔑) — 받는 동안도 막는다 */
  {
    const { fns: f3, out: o3 } = loadJoin(src);
    let give = null, asked = 0;
    const get = () => { asked++; return new Promise((res) => { give = res; }); };
    const p = f3.joinRoomWith(get); await tick();
    await settle(f3.joinRoom('WORK-GG77')); await settle(f3.joinRoomWith(get));
    t(!o3.rooms.length && o3.toasts.length === 2 && asked === 1, '★ 코드를 받는 동안(joinRoomWith) 다른 방을 눌러도 안 들어간다 · 안내 · 또 받지 않는다');
    give('SCRT-HH88'); await settle(p);
    t(o3.rooms.join() === 'SCRT-HH88', '  코드가 오면 그 방 하나로만 들어간다');
    await settle(f3.joinRoomWith(async () => null)); await settle(f3.joinRoom('WORK-JJ99'));
    t(o3.rooms.join() === 'SCRT-HH88,WORK-JJ99', '  코드가 null 이면 들어가지 않고 깃발도 풀린다');
  }
  let threw = false;
  const { fns: f2, out: o2 } = loadJoin(src, () => { throw new Error('입장 실패'); });
  try{ await f2.joinRoom('WORK-AA11'); }catch(_){ threw = true; }
  await f2.joinRoom('WORK-BB22').catch(() => {});
  t(threw && o2.rooms.join() === 'WORK-AA11,WORK-BB22', '  입장이 던져도 깃발이 풀린다(다음 입장이 막히지 않는다)');
  return r;
}
async function judge(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  try{
    const ok4 = await join(src, 'doJoinRoom', 'ab2c');
    t(ok4.room === 'WORK-AB2C' && !ok4.toasts.length, '4자리 — 그 방으로');
    const pre = await join(src, 'doJoinRoom', 'PLAY-AB2C');
    t(pre.room === 'PLAY-AB2C', '  접두어까지 붙여 넣으면 그 방으로');
    const sec = await join(src, 'doJoinRoom', 'AB2C*');
    t(sec.room === 'SCRT-AB2C', '  별표 — 시크릿룸으로');
    const empty = await join(src, 'doJoinRoom', '  ');
    t(empty.random === 1 && empty.room === 'WORK-RR77', '  빈 칸 — 랜덤 참여로 사람 있는 후보 방에(예전과 같음 · F1 멀티모드 탭)');
    const lobbyEmpty = await join(src, 'doJoinRoom', '  ', { randomOnEmpty: false });
    t(lobbyEmpty.random === 0 && lobbyEmpty.room === null && lobbyEmpty.toasts.join() === '방 코드를 입력하세요', '★ 로비 모달 칸 · 빈 칸 — 랜덤 참여 안 하고 «방 코드를 입력하세요»');
    const lobby4 = await join(src, 'doJoinRoom', 'ab2c', { randomOnEmpty: false });
    t(lobby4.room === 'WORK-AB2C', '  로비 모달 칸 · 4자리 — 그 방으로(코드 입장은 같다)');
    const lobbyShort = await join(src, 'doJoinRoom', 'AB', { randomOnEmpty: false });
    t(lobbyShort.room === null && lobbyShort.toasts.join() === '방 코드는 4자리예요', '  로비 모달 칸 · 2자 — 같은 길이 안내');
    for(const v of ['A', 'AB', 'AB2', 'AB2CD']){
      const o = await join(src, 'doJoinRoom', v);
      t(o.room === null && o.toasts.join() === '방 코드는 4자리예요', '★ «' + v + '» — 방에 안 가고 «방 코드는 4자리예요»');
    }
    const shortSec = await join(src, 'doJoinRoom', 'AB*');
    t(shortSec.room === null && shortSec.toasts.length === 1, '★ 짧은 코드 + 별표 — 시크릿룸으로도 안 간다');
    const s4 = await join(src, 'doJoinSecretRoom', 'ab2c');
    const s3 = await join(src, 'doJoinSecretRoom', 'ab2');
    t(s4.room === 'SCRT-AB2C' && s3.room === null && s3.toasts.join() === '시크릿룸 코드는 4자리예요', '  시크릿룸 칸 — 4자리만(같은 규칙)');
    /* 접두어는 한 번만 뗀다 — 다듬은 글을 다시 다듬으면 «SCRT + 4자리» 가 4자리 코드로 들어가 버린다 */
    for(const v of ['SCRT-SCRTAB2C', 'SCRTSCRTAB2C', 'S.C.R.T.AB2C']){
      const o2 = await join(src, 'doJoinSecretRoom', v);
      t(o2.room === null && o2.toasts.join() === '시크릿룸 코드는 4자리예요', '★ 시크릿룸 칸 «' + v + '» — 안 들어가고 «4자리예요»(접두어를 두 번 떼지 않는다)');
    }
    /* 시크릿룸 칸이 들어가는 코드 = secretCodeFrom(같은 글) — 최근 방 입력 창과 한 규칙 */
    { const sc = loadJoin(src).fns.secretCodeFrom; let same = true; const seen = [];
      for(const v of ['ab2c', 'AB2C*', 'SCRT-AB2C', 'SCRTAB2C', 'SCRT', 'SCRT*', 'AB 2C', 'A!B@2#C', '', '*', 'AB2', 'AB2CD', 'SCRT-SCRTAB2C', 'SCRT-']){
        const o3 = await join(src, 'doJoinSecretRoom', v);
        if(o3.room !== sc(v)){ same = false; seen.push(v + '→' + o3.room + '/' + sc(v)); }
      }
      t(same, '★ 시크릿룸 칸이 들어가는 코드 = secretCodeFrom(같은 글) — 입력 14가지' + (seen.length ? ' — ' + seen.join(' · ') : '')); }
  }catch(e){ t(false, '돌려 보다 던짐 — ' + String(e.message || e).slice(0, 100)); }
  return r;
}

(async () => {
  say('── 1. 코드 칸에 넣어 본다');
  (await judge(MOD)).forEach(([ok, msg]) => chk(ok, msg));
  say('── 1-1. 입장 중 막기 — 깃발 한 곳(진짜 _whileJoining · joinRoom · doJoinRoom)');
  try{ (await guard(MOD)).forEach(([ok, msg]) => chk(ok, msg)); }catch(e){ chk(false, '돌려 보다 던짐 — ' + String(e.message || e).slice(0, 100)); }
  say('── 1-2. 로비 모달 칸 연결 · 진짜 배선 글을 가짜 문서 위에서 돌린다');
  /* room-entry.js 의 «const INVITE_JOIN_OPTS» 부터 두 코드 칸 정리기 연결 줄까지 떼어, 누름 · Enter 가 doJoinRoom 에 무엇을 넘기는지 본다 */
  const wireRun = (src) => {
    const A = src.indexOf('const INVITE_JOIN_OPTS'), endLine = "_setupRoomCodeInput(document.getElementById('fsInviteCode'));";
    const B = src.indexOf(endLine, A);
    if(A < 0 || B < 0) return null;
    const body = src.slice(A, B + endLine.length);
    const els = {};
    const mk = (id) => els[id] || (els[id] = { id, value: '', dataset: {}, style: {}, onclick: null, _L: {},
      addEventListener(t, fn){ (this._L[t] = this._L[t] || []).push(fn); }, closest: () => null, focus(){}, classList: { add(){} } });
    const calls = [];
    new Function('document', 'doJoinRoom', 'doJoinSecretRoom', 'doLeaveRoom', 'doHopRandomRoom', 'doCopyRoomCode', 'refreshInviteUI', '_myRoomPrefix', 'ROOM_PREFIX', 'Event', body)(
      { getElementById: mk }, (el, opts) => calls.push([el && el.id, opts]), () => {}, () => {}, () => {}, () => {}, () => {}, () => 'WORK-', { workingroom: 'WORK-', togetherroom: 'PLAY-' }, function(){});
    const enter = (id) => (els[id]._L.keydown || []).forEach(fn => fn({ key: 'Enter', preventDefault(){} }));
    const take = (f) => { calls.length = 0; f(); return calls.slice(); };
    return {
      click: take(() => els.inviteJoin.onclick()),
      enter: take(() => enter('inviteCode')),
      fsEnter: take(() => enter('fsInviteCode')),
      fsClick: take(() => els.fsInviteJoin.onclick()),
    };
  };
  const noRandom = (c) => c.length === 1 && c[0][0] === 'inviteCode' && !!c[0][1] && c[0][1].randomOnEmpty === false;
  const wire = (src) => {
    const w = wireRun(src);
    if(!w) return [[false, 'room-entry · 배선 글(INVITE_JOIN_OPTS … 코드 칸 정리기 연결)을 못 찾음']];
    return [
      [noRandom(w.click), '로비 모달 [입장] 단추 → doJoinRoom(inviteCode, randomOnEmpty: false)'],
      [noRandom(w.enter), '  로비 모달 칸 Enter 도 같은 설정으로'],
      [w.fsEnter.length === 1 && w.fsEnter[0][0] === 'fsInviteCode' && !(w.fsEnter[0][1] && w.fsEnter[0][1].randomOnEmpty === false)
        && w.fsClick.length === 1 && w.fsClick[0][0] === 'fsInviteCode' && !w.fsClick[0][1], '  F1 멀티모드 탭 칸(Enter · 단추)은 그대로(빈 칸 = 랜덤)'],
    ];
  };
  wire(MOD).forEach(([ok, msg]) => chk(ok, msg));
  say('── 2. mutation test');
  const breaks = [
    ['일반 칸 길이 검사 없음', "  if(!ROOM_CODE_BODY_RE.test(c)){ toast('방 코드는 4자리예요'); return; }\n", ''],
    ['로비 모달 칸도 빈 칸이면 랜덤 참여', "if(!c && !(opts && opts.randomOnEmpty === false))", 'if(!c)'],
    ['본문 규칙이 4자리가 아님', 'const ROOM_CODE_BODY_RE = /^[A-Z0-9]{4}$/;', 'const ROOM_CODE_BODY_RE = /^[A-Z0-9]{1,5}$/;'],
  ];
  for(const [name, a, b] of breaks){
    const m2 = MOD.replace(a, b);
    const rows = m2 !== MOD ? await judge(m2) : [];
    chk(m2 !== MOD && rows.some(([ok]) => !ok), name + (m2 !== MOD ? '' : ' — 바꿀 글을 못 찾음'));
  }
  const wb = [
    ['[입장] 단추가 설정을 안 넘김', MOD.replace("doJoinRoom(document.getElementById('inviteCode'), INVITE_JOIN_OPTS)", "doJoinRoom(document.getElementById('inviteCode'))")],
    ['Enter 가 설정을 안 넘김', MOD.replace('doJoinRoom(inputEl, joinOpts)', 'doJoinRoom(inputEl)')],
    ['로비 칸 정리기에 설정을 안 넘김', MOD.replace("_setupRoomCodeInput(document.getElementById('inviteCode'), INVITE_JOIN_OPTS);", "_setupRoomCodeInput(document.getElementById('inviteCode'));")],
    ['F1 칸도 로비 설정을 씀', MOD.replace("_setupRoomCodeInput(document.getElementById('fsInviteCode'));", "_setupRoomCodeInput(document.getElementById('fsInviteCode'), INVITE_JOIN_OPTS);")],
  ];
  for(const [name, a, b] of [
    ['_whileJoining 이 깃발을 안 봄', '  if(_joinBusy()) return;\n  _joiningRoom = true;\n  try{ await fn(); }', '  _joiningRoom = true;\n  try{ await fn(); }'],
    ['깃발을 finally 로 안 풂', 'try{ await fn(); }finally{ _joiningRoom = false; }', 'await fn(); _joiningRoom = false;'],
    ['코드 칸이 막기 밖에서 startRoom', "await _whileJoining(() => startRoom(_resolveRoomCode(c, _explicit || _myRoomPrefix())));", "startRoom(_resolveRoomCode(c, _explicit || _myRoomPrefix()));"],
    ['막힌 누름에 안내가 없음', '  toast(JOINING_MSG);\n', ''],
    ['joinRoom 이 막기를 안 거침', 'function joinRoom(code){ return _whileJoining(() => startRoom(code)); }', 'function joinRoom(code){ return startRoom(code); }'],
    ['코드를 막기 밖에서 받음', 'return _whileJoining(async () => { const code = await getCode(); if(code) await startRoom(code); });', 'return getCode().then((code) => (code ? joinRoom(code) : undefined));'],
    ['코드가 null 이어도 들어감', 'if(code) await startRoom(code); }', 'await startRoom(code); }'],
    ['랜덤 참여가 연결을 안 기다림', '  await startRoom(cands[0]);', '  startRoom(cands[0]);'],
  ]){
    const m2 = MOD.replace(a, b);
    let rows = [];
    if(m2 !== MOD){ try{ rows = await guard(m2); }catch(_){ rows = [[false, 'x']]; } }
    chk(m2 !== MOD && rows.some(([ok]) => !ok), name + (m2 !== MOD ? ' → 빨강' : ' — 바꿀 글을 못 찾음'));
  }
  for(const [name, m2] of wb){
    let rows; try{ rows = wire(m2); }catch(_){ rows = [[false, 'x']]; }
    chk(m2 !== MOD && rows.some(([ok]) => !ok), name + (m2 !== MOD ? ' → 빨강' : ' · 바꿀 글을 못 찾음'));
  }
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
