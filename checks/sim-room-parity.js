/*
 * 방에 싣는 칸 ↔ 방 포트 짝 맞추기 — presence.js 가 방에 싣는 칸 · 부르는 provider 메서드가 room-rt.js 와 어긋나지 않는지.
 * 서버는 모르는 칸이 하나라도 있으면 patch 를 통째로 거절하고, room-rt.js 는 MEMBER_FIELDS 밖의 칸을 조용히 거른다 —
 * 칸을 새로 실으면서 MEMBER_FIELDS(와 서버 통신 규약 3장)를 안 늘리면 그 칸이 남에게 안 보인다.
 * 실제로 돌린다: presence.js 를 가짜 deps 위에서 만들고 입장 · 상태 바꾸기 · 채팅 · poke · 나가기를 한 바퀴 돌려, 가짜 provider 가 받은 것을 본다.
 * 1. 입장(provider.join) · 평소(provider.update) 칸 ⊆ MEMBER_FIELDS ∪ {def, chat, chatTab} · userId · lic · name · level 은 싣지 않는다(서버가 채운다 · 실으면 badRequest · pv 4)
 * 2. presence 가 부른 provider 메서드 ⊆ 방 포트 provider 메서드(진짜 room-rt.js 로 만들어 본다)
 * 3. mutation test
 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, f.split('/').pop()]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const NET = read('room/room-rt.js'), PRES = read('room/presence.js');
if (!NET || !PRES) { say('  ? 원본 못 찾음 · room-rt.js · presence.js'); process.exit(2); }

const R = (() => { const m = { exports: {} }; new Function('module', 'window', NET)(m, undefined); return m.exports; })();
const FIELDS = new Set(R.MEMBER_FIELDS || []);
const ALLOWED = new Set([...FIELDS, 'def', 'chat', 'chatTab']);
const hub = { onMessage(){}, onState(){}, send: () => false, request: () => Promise.resolve(null), state: () => 'off', isReady: () => false, userCode: () => null };
const PORT = R.createRoomRt({ hub, STATE: { READY: 'ready', OFF: 'off', SESSION_LOST: 'sessionLost', UPDATE: 'update', AUTH_FAILED: 'authFailed' }, noticeMs: 60000 }).makeProvider({}, null);

/* presence 를 만들고 한 바퀴 돌린다 · 가짜 provider 는 읽힌 이름(가드로 감싼 «provider.x && provider.x()» 의 x 까지)과 실은 칸을 적는다 */
const SKIP_KEYS = new Set(['then', 'toJSON', 'constructor', 'valueOf', 'toString']);
async function exercise(src) {
  const log = { joins: [], updates: [], called: new Set() };
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const me = { isMe: true };
  const real = {
    join: (room, payload, onFriends) => { log.joins.push(payload); onFriends({}); return Promise.resolve({ ok: true, others: 0, meta: null, serverNow: 5000 }); },
    update: (p) => { log.updates.push(p); }, poke: () => {}, pokeSelf: () => {}, leave: () => {},
  };
  const provider = new Proxy(real, { get: (t, k) => { if (typeof k === 'string') log.called.add(k); return t[k]; } });
  const deps = {
    toast: () => {}, triggerPet: () => {},
    USER_STATUSES: { meal: 1, gaming: 1, away: 1, custom: 1, busy: 1 },
    presenceAccountStore: { get: (k) => ls.getItem(k), set: (k, v) => { ls.setItem(k, v); return true; }, remove: (k) => { ls.removeItem(k); return true; } },
    chatUiMod: { _chatTabOut: () => null },
    floatersMod: { _myPetLocalAt: () => -1e9, MY_PET_ECHO_MS: 800, FLOATER_BURST: 0, spawnFloater: () => {} },
    iDeskMod: { DANCE_MOVES: [{ style: 'sway', dur: 6000 }] },
    roomSyncMod: { _autoExitCancel: () => {}, _autoExitWarn: () => {}, AUTO_EXIT_AFTER_AWAY_MS: 6 * 3600e3, AUTO_EXIT_WARN_MS: 60e3, _srvNow: () => 5000, POKE_SKEW_MS: 60000, _pokeFresh: () => true, ensureRoomFaceUrls: async () => {} },
    seats: [me],
    tricksMod: { _myFlyCoolUntil: () => 0, applyRemoteFly: () => {}, applyRemoteBonk: () => {} },
    awayPicMod: () => ({ _awayUrlOk: (u) => typeof u === 'string' && u.startsWith('https://ok/'), awayImgUrl: () => '', _awaySzOk: (n) => n === 60 || n === 80 || n === 100, awayImgSz: () => 80, AWAY_PIC_SCREEN_PX: () => 80 }),
    customStatusConf: () => null,
    expBarMod: () => ({ myExpCells: () => 3 }),
    focusLevelMod: () => ({ getFocusLevel: () => 7, myStarOut: () => ({ cyc: 0, clv: 7, starC: '' }), _mobileOn: () => false, _mobileRoomLabel: () => null }),
    focusShareMod: () => ({ _focusShowConf: () => null, _focusShowMarkSent: () => {} }),
    lastAnyInput: () => 0,
    roomEntryMod: () => ({ _mockRoomAllowed: () => false, makeMockProvider: () => null }),
  };
  const win = { companion: { getIdleSeconds: async () => 0 } };
  const api = new Function('window', 'localStorage', 'setTimeout', 'clearTimeout', 'performance', 'companion', 'module',
    src + '\nreturn window.TwPresence;')(win, ls, () => 0, () => {}, { now: () => 1000 }, win.companion, undefined);
  const P = api.createPresence(deps).Presence;
  win.setUserStatus = (v) => P.setUserStatus(v);
  await P.start('ROOM1', { d: 1 }, () => {}, { provider });
  P.setState('focus'); P.setUserStatus('meal'); P.setCustomStatus({ emo: '🙂', text: '가' }); P.setFocusShow({ emo: '🕒', text: '1:00' });
  P.setAwayImg('https://ok/a.webp'); P.setAwaySz(100); P.setNoise('pencil'); P.setLevel(8);
  P.broadcastRide(); P.broadcastNow && P.broadcastNow();
  P.updateDef({ d: 2 }); await new Promise((r) => setTimeout(r, 0));
  P.sendChat('안녕', false); P.sendChat('탭', false, null, null, 'T1');
  P.poke('f1', 'pet'); P.pokeSelf('pet');
  await P.stop();
  const keys = (ps) => [...new Set(ps.flatMap((p) => Object.keys(p || {})))];
  return { joinKeys: keys(log.joins), updKeys: keys(log.updates), called: [...log.called].filter((k) => !SKIP_KEYS.has(k)), joins: log.joins.length, updates: log.updates.length };
}

function judge(x, port = PORT) {
  const r = []; const t = (ok, m) => r.push([!!ok, m]);
  const bad = (ks) => ks.filter((k) => !ALLOWED.has(k));
  t(FIELDS.size >= 10, 'room-rt.js MEMBER_FIELDS 를 받음(' + FIELDS.size + ')');
  t(x.joins === 1 && x.joinKeys.length >= 10 && x.joinKeys.includes('def') && !bad(x.joinKeys).length, '입장(provider.join) 칸 ' + x.joinKeys.length + '개가 다 서버 멤버 칸 ∪ {def}' + (bad(x.joinKeys).length ? ' · 밖: ' + bad(x.joinKeys).join(', ') : ''));
  t(x.updates >= 10 && x.updKeys.length >= 10 && !bad(x.updKeys).length, '평소(provider.update) 칸 ' + x.updKeys.length + '개 · 상태 · 그림 · 소음 · 레벨 · def · 채팅까지 다 서버 멤버 칸 ∪ {def, chat, chatTab}' + (bad(x.updKeys).length ? ' · 밖: ' + bad(x.updKeys).join(', ') : ''));
  t(['cyc', 'clv', 'starC'].every((k) => x.updKeys.includes(k) && x.joinKeys.includes(k)), '  ↳ 펼치기(...myStarOut())의 칸까지 실린다');
  t(!FIELDS.has('name') && !FIELDS.has('level') && ![...x.joinKeys, ...x.updKeys].some((k) => ['name', 'level', 'userId', 'lic'].includes(k)), '★ 이름 · 레벨 · userId · lic 는 멤버 칸 · 입장 · 평소 payload 어디에도 없다(서버가 채운다)');
  const missing = x.called.filter((k) => !(k in port));
  t(x.called.length >= 5 && !missing.length, 'presence 가 읽은 provider 이름 ' + x.called.join(' · ') + ' 를 방 포트 provider 가 다 가진다' + (missing.length ? ' · 없음: ' + missing.join(', ') : ''));
  return r;
}

(async () => {
  const x = await exercise(PRES);
  const rows = judge(x);
  rows.forEach(([ok, m], i) => { if (i === 0) say('── 1. 방에 싣는 칸 ⊆ 서버 멤버 칸'); if (i === 5) say('── 2. 부르는 provider 메서드 ⊆ 방 포트'); chk(ok, m); });

  say('── 3. mutation test · 하나라도 못 잡으면 빨강');
  const breaks = [
    ['평소 payload 에 모르는 칸을 더함', (s) => s.replace('function _basePayload(){ const _st=_statusOut(); return {state:myState,', 'function _basePayload(){ const _st=_statusOut(); return {zzz:1, state:myState,')],
    ['포트에 없는 메서드를 가드로 감싸 새로 부름(provider && provider.wave && provider.wave(t))', (s) => s.replace('function pokeSelf(type){ if(provider&&provider.pokeSelf) provider.pokeSelf(type); }', 'function pokeSelf(type){ if(provider&&provider.pokeSelf) provider.pokeSelf(type); if(provider&&provider.wave) provider.wave(type); }')],
    ['입장 payload 에 이름을 다시 실음', (s) => s.replace('provider.join(room, {def:myDef,', 'provider.join(room, {name:"x", def:myDef,')],
  ];
  for (const [name, f] of breaks) {
    const m = f(PRES);
    let red = false;
    if (m !== PRES) {
      try { red = judge(await exercise(m)).some(([ok]) => !ok); } catch (_) { red = true; }
    }
    chk(m !== PRES && red, name + (m !== PRES ? '' : ' · 바꿀 글을 못 찾음'));
  }
  { const port = Object.assign({}, PORT); delete port.pokeSelf;
    chk(judge(x, Object.assign({}, PORT)).every(([ok]) => ok), '  (방 포트를 그대로 베낀 것은 초록 · 아래 빨강이 베끼기 탓이 아니다)');
    chk(judge(x, port).some(([ok]) => !ok), '방 포트에서 pokeSelf 를 빼면(presence 는 부른다) 빨강'); }
  say(fail ? `\n✗ 실패 ${fail}건` : `\n전부 통과 ✅ (${pass}건)`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { chk(false, '던짐 · ' + (e && e.stack || e)); process.exit(1); });
