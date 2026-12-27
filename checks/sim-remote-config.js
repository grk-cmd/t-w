/* ═══ ⚙️ sim-remote-config.js — 원격 설정(GET /v2/config 하나 — 방 상한 · 정원 · 연결 시간 · 최소 버전 · 금칙어 · 초대 게이트 · 제보 · 박수 · 선물) ═══════════════
   [왜] 운영 값을 앱 릴리스 없이 바꾸려고. 0.13 은 서버가 원본 — 앱은 GET /v2/config 하나만 읽는다(Firebase config 칸은 안 읽음).
   1. remote-config.js 실행 — 기본값 · 범위 밖 · 타입이 다른 값 무시 · 서버 묶음 모양 풀기 · 바뀔 때만 알림 · ready 시간 초과
   2. 읽는 차례 — API → 저장값(최소 버전 제외 · 옛 모양 저장값 무시) → 기본값 · ETag 304 · 다시 읽기 · 창이 다시 보일 때는 30분 넘었을 때만 · realtime 알림 config · firebase-init 배선
   (옛 0.12 규칙 config 칸을 보던 3절은 #1221 에서 걷었다. 0.13 은 서버가 원본이다)
   4. app.js 배선 — 박힌 상수 없음 · 사용처가 설정값 · 부팅 스위치는 첫 답을 기다림 · 화면 숫자 다시 그리기
   5. 입장 거절 문구 — 서버가 판정한 channelFull · full 의 숫자가 설정값(만들기 · 빈 방 · 시크릿룸)
   6. html — 스크립트 순서 · 기본 표시 · CSP
   7. mutation test
   [실행] 러너 스테이징(평평한 폴더) 또는 checks/ 에서. */
'use strict';
const { joinRenderer: _joinRenderer } = require('./sim-renderer-src.js');   // 앱 FSD 로 옮긴 모듈을 «옮기기 전 app.js 글» 로 되살려 읽는다
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const DIRS = ['.', 'parts', 'app', path.join('app', 'parts'), '..', path.join('..', 'app'), path.join('..', 'app', 'parts')];
const read = (f) => { for(const d of DIRS){ try{ return fs.readFileSync(path.join(d, f), 'utf8'); }catch(_){} } return null; };
const where = (f) => { for(const d of DIRS){ const p = path.join(d, f); if(fs.existsSync(p)) return p; } return null; };
const RC = read('remote-config.js'), APP = _joinRenderer(read('app.js')), FI = read('firebase-init.js'),
  HTML = read('desk-companion-prototype.html'), LSRC = read('load-state.js');   // 복귀 다시 묻기 규칙(createRecoverOnce) 한 벌
for(const [n, v] of [['remote-config.js', RC], ['app.js', APP], ['firebase-init.js', FI], ['desk-companion-prototype.html', HTML], ['load-state.js', LSRC]]){
  if(!v){ say('  ? 원본 못 찾음 — ' + n); process.exit(2); }
}
const LS = (() => { const m = { exports: {} }; new Function('module', 'window', LSRC)(m, undefined); return m.exports; })();
function takeFn(src, head){
  const i = src.indexOf(head);
  if(i < 0) return null;
  let d = 0, j = src.indexOf('{', i);
  for(; j < src.length; j++){
    const c = src[j];
    if(c === '{') d++;
    else if(c === '}'){ d--; if(d === 0) return src.slice(i, j + 1); }
  }
  return null;
}
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
const RCM = require(path.resolve(where('remote-config.js')));

(async () => {
  const memStore = (init) => { const m = Object.assign({}, init || {}); return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
  /* GET /v2/config 의 data — 서버가 앱에 주는 묶음 모양 */
  const DATA = { room: { limits: { workingroom: 600, togetherroom: 400 }, maxPeople: 12, timing: { joinWaitMs: 20000, clientGiveUpMs: 1000 }, minVersion: '0.13.1', bannedWords: ['나쁜말'] },
    app: { minVersion: '0.13.0', notifyVersion: '0.15.1' }, user: { inviteGate: false }, bug: { dailyMax: 9 }, guestbook: { clapDailyMax: 7 }, gift: { dailySendMax: 3 } };
  const okRes = (data, status, hdr) => ({ ok: (status || 200) < 300, status: status || 200, headers: { get: (k) => (hdr || {})[k] || null }, json: async () => ({ success: true, data }) });
  const mkFetch = (fn) => { const calls = []; const f = async (url, init) => { calls.push({ url, init }); return fn(url, init, calls.length); }; f.calls = calls; return f; };
  const API = require(path.resolve(where('api-client.js')));
  const mkApi = (f) => API.createApiClient({ baseUrl: 'https://api.together-working.com', fetch: f, backoffMs: 0 });
  /* 켜고 gapMs 뒤 창이 다시 보이면(visibilitychange · 창 focus) GET 이 몇 번 더 나가나 — 켤 때 한 번은 뺀다 */
  const visRun = async (M, gapMs, kind) => {
    let t = 1000; const ev = {};
    const doc = { visibilityState: 'hidden', addEventListener: (k, fn) => { ev[k] = fn; } };
    const win = { localStorage: memStore(), document: doc, addEventListener: (k, fn) => { ev['win:' + k] = fn; } };
    const f = mkFetch(() => okRes(DATA));
    const s = M.createRemoteConfig();
    await s.start({ api: mkApi(f), win, now: () => t });
    t += gapMs; doc.visibilityState = 'visible';
    const fire = ev[kind || 'visibilitychange']; if(fire) fire();
    await new Promise((res) => setTimeout(res, 10));
    return f.calls.length - 1;
  };
  const quiet = async (fn) => { const w = console.warn; console.warn = () => {}; try{ return await fn(); }finally{ console.warn = w; } };

  say('── 1. remote-config.js — 기본값 · 범위 · 타입 · 묶음 모양');
  {
    const D = RCM.DEFAULTS;
    chk(D.roomLimits.workingroom === null && D.roomLimits.togetherroom === null && !('ROOM_LIMIT_DEFAULT' in RCM) && D.roomMaxPeople === null && D.inviteGate === true && D.bugDailyMax === null && D.clapDailyMax === null && D.giftDailySendMax === null,
      '★ 기본값 — 서버가 판정하는 값(방 상한 · 정원 · 제보 · 박수 · 선물 하루 상한)은 null(«모름» — 500 · 10 · 5 로 짐작하지 않는다) · 초대 게이트는 켜짐(설계된 게이트 — 모르면 막는 쪽)');
    chk(D.minVersion.app === null && D.minVersion.room === null && JSON.stringify(D.roomServerTiming) === '{"joinWaitMs":10000,"clientGiveUpMs":90000}', '  ↳ 최소 버전 없음(막지 않음) · 연결 시간 10초 · 90초');
    chk(Object.isFrozen(D) && Object.isFrozen(D.roomLimits) && Object.isFrozen(D.minVersion), '  ↳ 기본값은 얼려 둔다(실수로 바뀌지 않게)');
    const s = RCM.createRemoteConfig();
    chk(s.roomLimitOf('workingroom') === null && s.maxPeople() === null && s.inviteGate() === true && !('existingSignup' in s) && s.minAppVer() === null && s.minRoomVer() === null && s.bugDailyMax() === null
      && s.clapDailyMax() === null && s.giftDailySendMax() === null && JSON.stringify(s.bannedWords()) === '[]', '설정이 하나도 없으면(아직 못 받음) — 서버 판정 값은 null · 앱 쪽 값은 기본값');
    s.set('roomLimits', { workingroom: 300 });
    chk(s.roomLimitOf('???') === 300 && s.roomLimitOf('togetherroom') === null, '  ↳ 모르는 채널은 워킹룸 상한 · 다른 채널 상한을 모르면 null(워킹룸 값으로 대신하지 않는다)');
    s.set('roomLimits', null);
    chk(!('roomServer' in s) && !('sources' in s) && !('dataRoutes' in s) && !('friendsApi' in s) && !('myServer' in s) && !('serverAddr' in s) && !('FALLBACK_PATHS' in RCM),
      '★ 0.13 서버에 없는 칸(방 서버 · 기능 스위치 · 범용 통로 · 친구 스위치 · 허용 목록 · Firebase 칸 목록)은 없다');
    const L = RCM.cleanRoomLimits;
    chk(JSON.stringify(L({ workingroom: 500, togetherroom: 1 })) === '{"workingroom":500,"togetherroom":1}' && L({ workingroom: 10000 }).workingroom === 10000, '방 상한 1~10000 정수는 그대로');
    chk([0, -1, 10001, 2.5, '400', NaN, Infinity, null, true].every((v) => L({ workingroom: v }).workingroom === null), '  ↳ 범위 밖 · 소수 · 문자열 · NaN · 무한 · null · 불리언 → null(모름)');
    chk(L({ workingroom: 400 }).togetherroom === null && L(null).workingroom === null && L('x').workingroom === null && L([1]).workingroom === null, '  ↳ 한 칸만 있으면 나머지는 null · 객체가 아니면 둘 다 null');
    const P = RCM.cleanMaxPeople;
    chk(P(2) === 2 && P(50) === 50 && [1, 0, 51, 9.5, '12', null, undefined, false].every((v) => P(v) === null), '정원 2~50 정수만(나머지 null — 10 으로 짐작하지 않는다)');
    const F = RCM.cleanFlag;
    chk(F(false, true) === false && F('false', true) === true && F(0, true) === true && F(null, true) === true, '스위치는 불리언만 — "false" · 0 · null 은 기본값(true)');
    chk(RCM.cleanBugDailyMax(1) === 1 && RCM.cleanBugDailyMax(100) === 100 && [0, 101, 2.5, '7', null].every((v) => RCM.cleanBugDailyMax(v) === null), '제보 하루 상한 1~100 정수만(나머지 null)');
    chk(RCM.cleanClapDailyMax(1) === 1 && RCM.cleanClapDailyMax(100) === 100 && [0, 101, 1.5].every((v) => RCM.cleanClapDailyMax(v) === null)
      && RCM.cleanGiftDailySendMax(100) === 100 && [0, 101, '3'].every((v) => RCM.cleanGiftDailySendMax(v) === null), '박수 · 선물 하루 상한 1~100 정수만(나머지 null)');
    const V = RCM.cleanMinVersion;
    chk(JSON.stringify(V({ app: ' 0.11.4 ', room: 7 })) === '{"app":"0.11.4","room":null}' && V({ app: 'x'.repeat(21) }).app === null && V(null).app === null && V({ app: '' }).app === null,
      '최소 버전 — 20자까지 글자만(숫자 · 빈 글자 · 너무 긴 값 · 없음 → 없음)');
    chk(RCM.cleanNotifyVersion('0.15.1') === '0.15.1' && RCM.cleanNotifyVersion('10.0.12') === '10.0.12'
      && [undefined, null, '', 'v0.15.1', '0.15', '0.15.1-beta.1', ' 0.15.1', '1.2.3.4', 15, '1'.repeat(19) + '.1.1'].every((v) => RCM.cleanNotifyVersion(v) === null),
      '알릴 버전 — x.y.z 글자만 · 그 밖(v 붙음 · 두 마디 · 꼬리 · 공백 · 네 마디 · 숫자 · 20자 넘음 · 없음)은 null(모름)');
    chk(JSON.stringify(RCM.cleanBannedWords(['나쁜말', '', 3, '가'.repeat(21), '욕'])) === '["나쁜말","욕"]' && JSON.stringify(RCM.cleanBannedWords({ 0: '가' })) === '[]', '금칙어 — 글자 칸만 · 20자까지 · 배열만(서버는 배열로 준다)');
    const f = RCM.fieldsOf(DATA);
    chk(JSON.stringify(f.roomLimits) === JSON.stringify(DATA.room.limits) && f.roomMaxPeople === 12 && f.inviteGate === false && f.bugDailyMax === 9 && f.clapDailyMax === 7 && f.giftDailySendMax === 3
      && f.minVersion.app === '0.13.0' && f.minVersion.room === '0.13.1' && f.roomServerTiming.joinWaitMs === 20000 && f.bannedWords[0] === '나쁜말' && f.notifyVersion === '0.15.1', '★ 서버 묶음 모양 풀기 — room · app · user · bug · guestbook · gift 를 칸마다');
    chk(JSON.stringify(RCM.fieldsOf(null).minVersion) === '{}' && RCM.fieldsOf({ room: 3 }).roomLimits === undefined, '  ↳ 묶음이 없거나 객체가 아니면 그 칸은 없음(기본값으로)');

    const BR = RCM.cleanBugReport;
    chk(JSON.stringify(BR({ notice: '안내', link: 'https://open.kakao.com/o/a' })) === '{"notice":"안내","link":"https://open.kakao.com/o/a"}'
      && JSON.stringify(BR(null)) === '{"notice":"","link":""}' && BR({ notice: 3, link: 5 }).notice === '' && BR({ notice: 3, link: 5 }).link === '' && RCM.fieldsOf({ room: {}, bug: { report: { link: 'x' } } }).bugReport.link === 'x',
      '제보 안내 글 · 오픈카톡 기본 링크 — 글자 칸만(모양 판정은 쓰는 쪽 KAKAO_RE 한 곳) · bug.report 에서 풀기');
    const br = RCM.createRemoteConfig(); br.apply({ room: {}, bug: { report: { notice: 'n', link: 'https://open.kakao.com/o/q' } } }, false);
    chk(br.bugReportLink() === 'https://open.kakao.com/o/q' && RCM.createRemoteConfig().bugReportLink() === '', '  ↳ 받으면 bugReportLink() · 못 받았으면 빈 글자');

    const seen = [];
    s.onChange((c, k) => seen.push(k));
    chk(s.set('roomLimits', { workingroom: 500, togetherroom: 400 }) === true && s.roomLimitOf('togetherroom') === 400 && seen.join() === 'roomLimits', '값을 받으면 바로 반영 · 알림 한 번');
    chk(s.set('roomLimits', { workingroom: 500, togetherroom: 400 }) === false && seen.length === 1, '  ↳ 같은 값이면 알리지 않는다');
    s.set('roomLimits', null);
    chk(s.roomLimitOf('workingroom') === null && seen.length === 2, '  ↳ 칸이 없어지면(null) «모름» 으로 돌아간다');
    s.set('roomMaxPeople', 99);
    chk(s.maxPeople() === null && seen.length === 2, '  ↳ 범위 밖 값은 무시(모름 그대로 · 알림 없음)');
    chk(s.set('nope', 1) === false && !('nope' in s.get()), '  ↳ 모르는 칸은 받지 않는다');
    s.apply(DATA, false);
    chk(s.maxPeople() === 12 && s.inviteGate() === false && s.minAppVer() === '0.13.0' && s.minRoomVer() === '0.13.1' && s.bugDailyMax() === 9 && s.clapDailyMax() === 7 && s.giftDailySendMax() === 3
      && JSON.stringify(s.roomServerTiming()) === '{"joinWaitMs":20000,"clientGiveUpMs":90000}', 'API 응답 한 벌 — 칸마다 반영(연결 시간은 범위 밖 칸만 기본값)');
    chk(seen.includes('roomMaxPeople'), '  ↳ 정원이 바뀌면 roomMaxPeople 이름으로 알린다(화면 «최대 N명» 이 듣는 이름 그대로)');
    const bad = RCM.createRemoteConfig();
    bad.onChange(() => { throw new Error('boom'); });
    let ok = true; await quiet(() => { try{ bad.set('roomMaxPeople', 5); }catch(_){ ok = false; } });
    chk(ok && bad.maxPeople() === 5, '  ↳ 반영하는 쪽이 터져도 값은 들어간다');
    const r = RCM.createRemoteConfig();
    const t0 = Date.now();
    const v = await r.ready(['inviteGate'], 80);
    chk(Date.now() - t0 >= 70 && v.inviteGate === true, 'ready — 답이 없으면 시간 초과 뒤 지금 값(기본값)으로 간다');
    chk(s.notifyAppVer() === '0.15.1' && RCM.createRemoteConfig().notifyAppVer() === null && seen.includes('notifyVersion'), '알릴 버전 — 받으면 notifyAppVer() · notifyVersion 이름으로 알린다 · 못 받았으면 null');
    chk(RCM.store && typeof RCM.store.start === 'function', '앱 한 벌(store)이 있다');
  }

  say('── 2. 읽는 차례 — API → 저장값 → 기본값 · ETag · 다시 읽기 · 알림 · 배선');
  {
    const BASE = 'https://api.together-working.com';
    chk(RCM.CONFIG_PATH === '/v2/config' && /^tw\./.test(RCM.CACHE_KEY) && RCM.CACHE_VERSION === 2, '경로 /v2/config · 저장 키 tw. 접두사 · 저장 모양 2판');
    chk(RCM.STALE_MS === 30 * 60 * 1000 && API.TIMEOUT_MS <= 3000 && !('REFRESH_MS' in RCM), '창이 다시 보일 때 30분 넘었으면 다시 읽기 · API 3초 이하 · 주기 다시 읽기 없음');
    { const oi = globalThis.setInterval; let n = 0; globalThis.setInterval = (...a) => { n++; return oi(...a); };
      try{ const sx = RCM.createRemoteConfig(); await sx.start({ api: mkApi(mkFetch(() => okRes(DATA))), win: { localStorage: memStore() } }); }finally{ globalThis.setInterval = oi; }
      chk(n === 0, '★ 켤 때 주기 타이머를 걸지 않는다(바뀌면 서버가 config 알림)'); }

    // ① 정상
    let st = memStore();
    let f = mkFetch(() => okRes(DATA));
    let s = RCM.createRemoteConfig();
    await s.start({ api: mkApi(f), win: { localStorage: st } });
    chk(f.calls.length === 1 && f.calls[0].url === BASE + '/v2/config' && !f.calls[0].init.headers.Authorization && f.calls[0].init.credentials === 'omit', '★ 켤 때 GET /v2/config 한 번 — 로그인 없이(토큰 · 쿠키 없음)');
    chk(s.roomLimitOf('workingroom') === 600 && s.maxPeople() === 12 && s.inviteGate() === false && s.minAppVer() === '0.13.0' && s.bugDailyMax() === 9 && s.answered() && s.source() === 'api', '  ↳ 받은 값 반영 · 첫 답 표시 · 출처 api');
    const saved = JSON.parse(st.m['tw.remoteConfig'] || 'null');
    chk(saved && saved.v === 2 && saved.data && saved.data.room.maxPeople === 12, '  ↳ 받은 묶음을 이 PC 에 저장(2판)');

    // ② 못 받음 → 저장값 → 기본값
    const down = mkFetch(() => { throw new TypeError('Failed to fetch'); });
    s = RCM.createRemoteConfig();
    await quiet(() => s.start({ api: mkApi(down), win: { localStorage: memStore({ 'tw.remoteConfig': JSON.stringify({ v: 2, at: 1, data: DATA }) }) } }));
    chk(s.roomLimitOf('workingroom') === 600 && s.maxPeople() === 12 && s.inviteGate() === false && s.bugDailyMax() === 9 && s.answered() && s.source() === 'cache',
      '★ API 를 못 받으면 저장값(방 상한 · 정원 · 스위치 · 제보 상한)');
    chk(s.minAppVer() === null && s.minRoomVer() === null, '★ 최소 버전은 저장값을 쓰지 않는다(못 받으면 막지 않는다)');
    chk(s.notifyAppVer() === null, '★ 알릴 버전도 저장값을 쓰지 않는다(지난 실행의 알림으로 다시 묻지 않는다)');
    s = RCM.createRemoteConfig();
    await quiet(() => s.start({ api: mkApi(down), win: { localStorage: memStore({ 'tw.remoteConfig': JSON.stringify({ data: { roomMaxPeople: 30, roomLimits: { workingroom: 9 } } }) }) } }));
    chk(s.maxPeople() === null && s.roomLimitOf('workingroom') === null && s.source() === 'default', '  ↳ 옛 판(평평한 칸 · 판 표시 없음)이 남긴 저장값은 읽지 않는다');
    s = RCM.createRemoteConfig();
    await quiet(() => s.start({ api: mkApi(down), win: { localStorage: memStore() } }));
    chk(s.roomLimitOf('workingroom') === null && s.maxPeople() === null && s.inviteGate() === true && s.bugDailyMax() === null && s.answered() && s.source() === 'default',
      '★ 처음 실행 · 못 받음 → 서버 판정 값은 null(모름) · 초대 게이트는 켜짐');
    s = RCM.createRemoteConfig();
    await s.start({ api: null, win: { localStorage: memStore() } });
    chk(s.answered() && s.source() === 'default', '  ↳ API 통로가 없으면 묻지 않고 기본값(답은 받은 것으로)');
    // ③ 봉투 · 모양 · 시간 초과
    const bads = [
      async () => ({ ok: true, status: 200, json: async () => ({ success: false, code: 'X' }) }),
      async () => ({ ok: false, status: 503, json: async () => ({}) }),
      async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('html'); } }),
      async () => ({ ok: true, status: 200, json: async () => ({ success: true }) }),
      async () => ({ ok: true, status: 200, json: async () => ({ success: true, data: { version: 1, config: { roomMaxPeople: 30 } } }) }),
      async () => ({ ok: false, status: 503, json: async () => ({ success: false, code: 'SERVER_ADMIN_ONLY' }) }),
    ];
    let allOk = true;
    for(const fn of bads){
      const s2 = RCM.createRemoteConfig();
      await quiet(() => s2.start({ api: mkApi(mkFetch(fn)), win: { localStorage: memStore() } }));
      if(s2.maxPeople() !== null || !s2.answered() || s2.source() !== 'default') allOk = false;
    }
    chk(allOk, '실패 봉투 · 5xx · 봉투 아닌 응답 · data 없음 · 옛 모양(config 칸) · 점검(503) → 못 받음으로(정원 모름 · 답은 받음)');
    const hang = RCM.createRemoteConfig();
    const t0 = Date.now();
    const w0 = console.warn; console.warn = () => {};
    hang.start({ api: mkApi(() => new Promise(() => {})), win: { localStorage: memStore() } });
    const v = await hang.ready(null, 300);
    chk(Date.now() - t0 < 1000 && v.roomMaxPeople === null && !hang.answered(), '★ API 가 멈춰도(답 없음) 부팅 대기는 ready 시간 상한까지만 — 지금 값(정원 모름)으로 간다');
    await new Promise((res) => setTimeout(res, API.TIMEOUT_MS + 200));
    console.warn = w0;
    chk(hang.answered(), '  ↳ 멈춘 요청도 API 시간 제한(api-client TIMEOUT_MS) 뒤 끊고 «못 받음» 으로 끝낸다');

    // ④ ETag · 다시 읽기 · refresh({ maxAgeMs: STALE_MS })
    let t = 1000;
    f = mkFetch((url, init) => (init.headers['If-None-Match'] === '"c1"' ? { ok: false, status: 304, headers: { get: () => null }, json: async () => { throw new Error('본문 없음'); } } : okRes(DATA, 200, { ETag: '"c1"' })));
    s = RCM.createRemoteConfig();
    await s.start({ api: mkApi(f), win: { localStorage: memStore() }, now: () => t });
    await s.refresh({ maxAgeMs: RCM.STALE_MS });
    chk(f.calls.length === 1, 'refresh({ maxAgeMs }) — 30분 안이면 다시 묻지 않는다');
    t += RCM.STALE_MS + 1;
    await s.refresh({ maxAgeMs: RCM.STALE_MS });
    chk(f.calls.length === 2 && f.calls[1].init.headers['If-None-Match'] === '"c1"' && s.maxPeople() === 12 && s.source() === 'api', '★ 30분이 지났으면 한 번 더 — 같은 값이면 ETag 304(본문 없이) · 값 그대로');
    const ff = mkFetch(() => { throw new Error('down'); });
    const s3 = RCM.createRemoteConfig();
    await quiet(() => s3.start({ api: mkApi(ff), win: { localStorage: memStore() }, now: () => t }));
    await quiet(() => s3.refresh({ maxAgeMs: RCM.STALE_MS }));
    chk(ff.calls.length === 1, '  ↳ API 가 멈췄을 때도 30분 안에는 다시 기다리지 않는다(창을 오갈 때마다 시간 초과를 겪지 않게)');
    // ④-2 창이 다시 보일 때 — 30분 안이면 안 읽고 넘었으면 한 번(바뀌면 서버가 config 알림 — 이건 안전망)
    chk(await visRun(RCM, 29 * 60 * 1000) === 0 && await visRun(RCM, 29 * 60 * 1000, 'win:focus') === 0, '★ 켜고 29분 뒤 창이 다시 보여도(visibilitychange · 창 focus) GET 0');
    chk(await visRun(RCM, 30 * 60 * 1000 + 1) === 1 && await visRun(RCM, 30 * 60 * 1000 + 1, 'win:focus') === 1, '★ 30분이 넘은 뒤 창이 다시 보이면 GET 한 번');

    // ⑤ realtime 알림 config
    const hooks = {};
    const rt = { on: (kind, fn) => { hooks[kind] = fn; return () => {}; } };
    let n = 0;
    const fn = mkFetch(() => { n++; return okRes(Object.assign({}, DATA, { room: Object.assign({}, DATA.room, { maxPeople: 10 + n }) })); });
    s = RCM.createRemoteConfig();
    await s.start({ api: mkApi(fn), win: { localStorage: memStore() }, now: () => t, rt });
    chk(typeof hooks.config === 'function' && Object.keys(hooks).join() === 'config', 'realtime 알림 — config 하나만 건다');
    await hooks.config({ kind: 'config', resync: false });
    await new Promise((res) => setTimeout(res, 0)); await s.refresh({ maxAgeMs: RCM.STALE_MS });
    chk(fn.calls.length === 2 && s.maxPeople() === 12, '★ 알림이 오면 30분 안이어도 바로 다시 묻는다(서버가 바꿨다)');

    // ⑤-2 storage 를 안 주면 win.localStorage 를 쓴다(app.js 가 안 준다)
    {
      const st2 = memStore(); const wmem = { localStorage: st2 };
      const sd = RCM.createRemoteConfig();
      await quiet(() => sd.start({ api: mkApi(mkFetch(() => okRes(DATA))), win: wmem }));
      chk(!!st2.getItem('tw.remoteConfig'), 'storage 를 안 주면 win.localStorage 에 마지막 값을 적는다');
    }
    // ⑤-3 localStorage 를 못 읽으면 조용히 넘기지 않고 경고한다(저장값 없이 진행)
    {
      let warned = 0; const ow = console.warn; console.warn = () => { warned++; };
      const sb = RCM.createRemoteConfig();
      try{ await sb.start({ api: mkApi(mkFetch(() => okRes(DATA))), win: { get localStorage(){ throw new Error('blocked'); } } }); }finally{ console.warn = ow; }
      chk(warned >= 1 && sb.maxPeople() === 12, '못 읽는 localStorage 는 경고로 드러내고 받은 값은 그대로 쓴다');
    }
    // ⑥ firebase-init 배선
    const fi = strip(FI);
    chk(/TwRemoteConfig\.store\.start\(\{ api: TwApi\.client, win: window, rt: TwRtHub\.store, health: TwApi\.health, createRecoverOnce: TwLoadState\.createRecoverOnce \}\)/.test(strip(APP)) && !/TwRemoteConfig|_rc\b/.test(fi),
      'app.js 가 store.start 로 앱 공통 API 통로(TwApi.client) · realtime 알림(TwRtHub.store) · API 복귀 알림(TwApi.health) · 복귀 다시 묻기 규칙(TwLoadState.createRecoverOnce)을 잇는다 · firebase-init.js 는 원격 설정을 모른다');
    chk(!/fallbackRead/.test(fi) && !/store\.watch/.test(fi) && !/'config\/(?!maintenance)/.test(fi) && !/ref\(db, 'config'\)/.test(fi), '  ↳ Firebase config 비상 읽기 · 구독 · 박힌 경로 없음(점검 칸만 — maintenance-gate.js)');
    chk(!/createAppVersionGate|MIN_APP_VER_WAIT_MS/.test(fi), '  ↳ 앱 최소 버전 판정은 firebase-init 에 없다 — 켜는 흐름(shared/update-flow.js)이 원격 설정 첫 답으로 한다(sim-update-flow.js)');
    chk(!/getMinRoomVer/.test(fi) && !/_ensureRoomVersionOk|ROOM_VER_MAX_AGE_MS|minRoomVer\(\)/.test(strip(APP)),
      '  ↳ 방 입장 최소 버전 — 앱이 입장 때 원격 설정을 다시 받아 따로 판정하지 않는다(서버가 join 을 version 으로 거절 — R1)');
    chk(!/window\.MAX_PEOPLE/.test(fi) && !/_capturedMeta/.test(fi), '  ↳ firebase-init 에 정원 판정이 없다(정원 · 자기 퇴장은 서버 — window.MAX_PEOPLE 안 씀)');
    chk(!/^\s*import\s/m.test(RC) && !/gstatic|getDatabase|require\(|fallbackRead/.test(strip(RC)), 'remote-config.js 는 Firebase 를 모른다(import · 비상 읽기 없음)');
  }

  say('── 4. app.js 배선');
  {
    const a = strip(APP);
    chk(!/\bconst ROOM_LIMITS\b|\bROOM_LIMITS\b/.test(a) && !/\bMAX_ROOMS\b/.test(a), '박힌 방 상한(ROOM_LIMITS · MAX_ROOMS) 없음');
    chk(!/\bMAX_PEOPLE\b/.test(a) && !/window\.MAX_PEOPLE/.test(a), '박힌 정원(MAX_PEOPLE) 없음 — maxPeople()');
    chk(!/INVITE_GATE_ENABLED|EXISTING_SIGNUP_ENABLED/.test(a), '박힌 가입 스위치 없음 — inviteGateOn()');
    chk(/function _rcStore\(\)\{ return \(typeof window !== 'undefined' && window\.TwRemoteConfig && window\.TwRemoteConfig\.store\) \|\| null; \}/.test(a), '설정은 window.TwRemoteConfig.store 한 벌');
    chk(/function roomLimitOf\(channel\)\{ return _rcStore\(\)\.roomLimitOf\(channel\); \}/.test(a) && !/roomLimitOf\(channel\) : \d/.test(a) &&
      /function maxPeople\(\)\{ const s = _rcStore\(\); return s \? s\.maxPeople\(\) : null; \}/.test(a) &&
      /function inviteGateOn\(\)\{ const s = _rcStore\(\); return s \? s\.inviteGate\(\) : true; \}/.test(a), '  ↳ 정원은 store 가 없으면 null(모름 — 10 이 아니다) · 초대 게이트는 켜짐(설계된 게이트) · 방 상한은 remote-config.js 한 곳(따로 박힌 숫자 없음)');
    const cfm = takeFn(a, 'function _channelFullMsg(');
    chk(cfm && /const limit = roomLimitOf\(channel\)/.test(cfm), '꽉 찼을 때 문구 — 설정 상한(판정은 서버 channelFull)');
    const counts = a.match(/\$\{roomLimitOf\('(workingroom|togetherroom)'\)\}/g) || [];
    chk(counts.length === 0, '방 개수 «n / 상한» 표시는 없다 — 채널 카드는 방 목록 로비로 바뀌었다(상한은 만들기 · 빈 방 열기 검사만) (' + counts.length + ')');
    const jm = takeFn(a, 'function _roomJoinMessage(');
    chk(jm && /const ch = window\._pendingRoomChannel \|\| /.test(jm) && /return _channelFullMsg\(ch\);/.test(jm), '서버 channelFull 문구 — 설정 상한 · 만들기면 그 채널 · 빈 방이면 내 자격의 채널');
    chk((a.match(/maxPeople\(\)/g) || []).length >= 8, '정원 사용처 전부 maxPeople() (' + (a.match(/maxPeople\(\)/g) || []).length + ')');
    const ig = takeFn(a, '(function initInviteGate(');
    chk(ig && /await _s\.ready\(\['inviteGate'\], REMOTE_FLAGS_WAIT_MS\)/.test(ig) && ig.indexOf('_s.ready(') < ig.indexOf('checkInviteGate()') && /const REMOTE_FLAGS_WAIT_MS = 3000;/.test(a),
      '부팅 스위치 — 첫 답을 최대 3초 기다린 뒤 초대 게이트(못 받으면 기본값 true)');
    chk(/if\(!inviteGateOn\(\)\)\{/.test(a) && !/existingSignupOn/.test(a), '  ↳ 게이트가 스위치 함수를 본다(기존 사용자 가입 강제 I 는 0.13 에서 걷음 — 로그인 없이 쓰는 길 없음)');

    // 화면 숫자 다시 그리기 — 가짜 DOM(«최대 N명» 자리)
    const spans = [{ textContent: '10' }, { textContent: '10' }];
    const doc = { getElementById: () => null, querySelectorAll: (q) => (q === '[data-tw-max-people]' ? spans : []) };
    const st = RCM.createRemoteConfig();
    const src = [takeFn(a, 'function maxPeople('), takeFn(a, 'function _paintMaxPeople('), 'return { _paintMaxPeople };'].join('\n');
    const U = Function('document', '_rcStore', src)(doc, () => st);
    U._paintMaxPeople();
    chk(spans.every((x) => x.textContent === ''), '★ 정원을 모르면 «(최대 N명)» 자리를 비운다(«최대 10명» 으로 짐작하지 않는다)');
    st.set('roomMaxPeople', 12);
    U._paintMaxPeople();
    chk(spans.every((x) => x.textContent === '(최대 12명)'), '설정이 바뀌면 «(최대 N명)» 자리만 바뀐다(읽기 없음)');
    chk(/s\.onChange\(\(c, key\)=>\{ if\(key === 'roomMaxPeople'\) _paintMaxPeople\(\); \}\);/.test(a), '  ↳ onChange 에 묶여 있다');
  }

  say('── 5. 입장 거절 문구 — 설정 상한(판정은 서버 · 0.13)');
  {
    const a = strip(APP);
    const need = ['function _roomJoinMessage(', 'function _channelFullMsg(', 'function roomLimitOf(', 'function maxPeople(', 'function _myRoomLicensed('];
    const miss = need.filter((h) => !takeFn(a, h));
    chk(miss.length === 0, '함수들이 있다' + (miss.length ? ' — 없음: ' + miss.join(', ') : ''));
    if(miss.length) return finish();
    const RS = (() => { const w = {}; Function('window', read('room-settings.js'))(w); return w.TwRoomSettings; })();
    const RST = (() => { const w = {}; Function('window', read('room-state.js'))(w); return w.TwRoomState; })();   // _myRoomLicensed 가 부르는 라이선스 판정 한 곳
    const SRC = [
      "const CHANNEL_NAMES = { workingroom: '워킹룸', togetherroom: '투게더룸' };",
      "const ROOM_JOIN_BUSY_MSG = '서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요';",
      "const ROOM_LOST_MSG = { version: 'VER' };",
      ...need.map((h) => takeFn(a, h)),
      'return _roomJoinMessage;',
    ].join('\n');
    const mk = (o) => {
      const st = RCM.createRemoteConfig();
      if(o.limits) st.set('roomLimits', o.limits);
      if(o.max) st.set('roomMaxPeople', o.max);
      return Function('window', '_rcStore', 'isPremium', 'isAdmin', 'roomSettings', 'roomState', SRC)({ _pendingRoomChannel: o.pending || null }, () => st, !!o.premium, false, RS, RST);   // 옮기기 전 글에서 isPremium · isAdmin 은 app.js 의 값(let)이다
    };
    chk(/투게더룸이 지금 꽉 찼어요\(77\/77\)/.test(mk({ premium: true, limits: { workingroom: 300, togetherroom: 77 } })('channelFull', false)), '★ channelFull — 빈 방(만들기 아님)이면 내 자격의 채널 · 설정 상한');
    chk(/워킹룸이 지금 꽉 찼어요\(20\/20\)/.test(mk({ pending: 'workingroom', premium: true, limits: { workingroom: 20, togetherroom: 300 } })('channelFull', false)), '  ↳ 만들기면 고른 채널');
    chk(/최대 12명/.test(mk({ max: 12 })('full', false)) && /방장 자리 제외 최대 11명/.test(mk({ max: 12 })('full', true)), '  ↳ 정원 문구도 설정값(시크릿룸은 방장 자리 빼고)');
    chk(mk({})('full', false) === '이 방은 이미 가득 찼어요' && mk({})('full', true) === '이 방은 손님 자리가 다 찼어요', '★ 정원을 모르면 숫자 없이(«최대 10명» · «null명» 이 아니다 — 판정은 서버가 했다)');
    chk(/^투게더룸이 지금 꽉 찼어요\. /.test(mk({ premium: true })('channelFull', false)), '★ 방 상한을 모르면 숫자 없이(«(500/500)» · «(null/null)» 이 아니다)');
    chk(mk({})('weird', false) === null && mk({})('version', false) === 'VER', '  ↳ 판정이 아닌 코드는 null(부르는 쪽이 E-ROOM-08) · version 은 업데이트 안내');
  }

  say('── 6. html — 순서 · 기본 표시 · CSP');
  {
    const iRc = HTML.indexOf('<script src="parts/shared/remote-config.js"></script>'), iApp = HTML.indexOf('<script src="parts/app.js"></script>');
    const iApi = HTML.indexOf('<script src="parts/shared/api-client.js"></script>');
    chk(iRc > 0 && iApp > iRc && iApi > 0 && iApi < iRc, 'api-client.js → remote-config.js → app.js 차례로 싣는다(firebase-init.js 는 module 이라 그 뒤에 돈다)');
    chk(!/id="chCountWorking"/.test(HTML) && !/— \/ 250/.test(HTML), '채널 카드의 «n / 상한» 칸은 방 목록 로비로 바뀌어 없다(그리는 쪽은 칸이 없으면 건너뛴다 — 위 가짜 칸 시험)');
    chk((HTML.match(/<span data-tw-max-people><\/span>/g) || []).length === 2 && !/최대 10명|data-tw-max-people>\d/.test(HTML), '«(최대 N명)» 두 곳이 설정을 따라가는 빈 자리 — html 에 정원 숫자를 박지 않는다(채널 카드 두 곳은 로비로 바뀌어 없다)');
    const csp = [...HTML.matchAll(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/g)].map((m) => m[1]);
    const conn = csp.map((c) => (/connect-src ([^;]+);/.exec(c) || [])[1] || '');
    const has = (c, pre, dom) => new RegExp('(^| )' + pre + ':\\/\\/\\*\\.' + dom.replace(/\./g, '\\.') + '( |$)').test(c);
    chk(csp.length === 2 && conn.every((c) => has(c, 'wss', 'together-working.com') && has(c, 'https', 'together-working.com') && !/duckdns/.test(c)),
      'CSP 두 줄 — wss · https://*.together-working.com 만(옛 임시 도메인 duckdns 는 뺌 — E-6)');
    chk(/^https:\/\/[a-z0-9-]+\.together-working\.com$/.test(require(path.resolve(where('api-client.js'))).API_BASE_PROD), '  ↳ API 주소(api-client.js API_BASE_PROD)도 새 https 와일드카드 안(CSP 를 따로 열지 않음)');
    chk(conn.every((c) => !/rooms(-dev)?\.togetherworking/.test(c) && !/\bws:\/\/\*|wss:\/\/\*\.duckdns|\*\.duckdns\.org|https?:\/\/\*( |$)|\*\.com( |$)|\*-working/.test(c)), '  ↳ 다른 도메인은 그대로 막는다(duckdns 전체 · .com 전체 · ws 와일드카드 없음)');
  }
  say('── 7. mutation test');
  {
    const loadRc = (src) => { const m = { exports: {} }; new Function('module', 'window', 'console', src)(m, undefined, { warn(){} }); return m.exports; };
    async function probe(src){
      let bad = 0;
      const ok = (c) => { if(!c) bad++; };
      let M; try{ M = loadRc(src); }catch(_){ return 99; }
      try{
        const s1 = M.createRemoteConfig();
        await s1.start({ api: mkApi(mkFetch(() => okRes(DATA))), win: { localStorage: memStore() } });        ok(s1.maxPeople() === 12 && s1.minAppVer() === '0.13.0' && s1.minRoomVer() === '0.13.1' && s1.clapDailyMax() === 7 && s1.giftDailySendMax() === 3 && s1.inviteGate() === false && s1.notifyAppVer() === '0.15.1');
        const s2 = M.createRemoteConfig();
        await s2.start({ api: mkApi(mkFetch(() => { throw new TypeError('x'); })), win: { localStorage: memStore({ 'tw.remoteConfig': JSON.stringify({ v: 2, at: 1, data: DATA }) }) } });        ok(s2.maxPeople() === 12 && s2.minAppVer() === null && s2.notifyAppVer() === null);
        const s3 = M.createRemoteConfig();
        await s3.start({ api: mkApi(mkFetch(() => { throw new TypeError('x'); })), win: { localStorage: memStore({ 'tw.remoteConfig': JSON.stringify({ data: { room: { maxPeople: 30 } } }) }) } });        ok(s3.maxPeople() === null && s3.roomLimitOf('workingroom') === null && s3.bugDailyMax() === null && s3.clapDailyMax() === null && s3.giftDailySendMax() === null && s3.inviteGate() === true);
        const s4 = M.createRemoteConfig();
        await s4.start({ api: mkApi(mkFetch(() => okRes({ config: { roomMaxPeople: 30 } }))), win: { localStorage: memStore() } });        ok(s4.source() === 'default');
        const hooks = {}; let n = 0;
        const s5 = M.createRemoteConfig();
        await s5.start({ api: mkApi(mkFetch(() => { n++; return okRes(DATA); })), win: { localStorage: memStore() }, rt: { on: (k, fn) => { hooks[k] = fn; } } });        if(hooks.config) await hooks.config({}); await new Promise((r) => setTimeout(r, 0));
        ok(n === 2);
        /* 관리자가 알릴 버전을 바꿈 → realtime config 알림 → 다시 읽어 notifyVersion 이름으로 알린다 */
        { const h = {}; let cur = DATA; const keys = [];
          const s10 = M.createRemoteConfig();
          await s10.start({ api: mkApi(mkFetch(() => okRes(cur))), win: { localStorage: memStore() }, rt: { on: (k, fn) => { h[k] = fn; } } });
          s10.onChange((c, k) => keys.push(k));
          cur = Object.assign({}, DATA, { app: { minVersion: '0.13.0', notifyVersion: '0.15.2' } });
          if(h.config) await h.config({}); await new Promise((r) => setTimeout(r, 0));
          ok(s10.notifyAppVer() === '0.15.2' && keys.join() === 'notifyVersion'); }
        ok(await visRun(M, 29 * 60 * 1000) === 0 && await visRun(M, 30 * 60 * 1000 + 1) === 1);   // 창이 다시 보일 때 — 30분
        ok(M.cleanTiming({ joinWaitMs: 2999 }).joinWaitMs === 10000 && M.cleanClapDailyMax(101) === null);
        ok(M.cleanNotifyVersion('v0.15.1') === null && M.cleanNotifyVersion('0.15.1') === '0.15.1' && M.createRemoteConfig().notifyAppVer() === null);
        ok(M.createRemoteConfig().roomLimitOf('togetherroom') === null && M.cleanRoomLimits({ workingroom: 0 }).workingroom === null && M.cleanMaxPeople(51) === null);
        { const s7 = M.createRemoteConfig(); s7.set('roomLimits', { workingroom: 300 }); ok(s7.roomLimitOf('togetherroom') === null && s7.roomLimitOf('???') === 300); }
        /* API 복귀 — 이번 실행에 받은 적이 없으면 한 번 묻는다 · 받은 뒤엔 묻지 않는다 */
        let rec = null, m = 0; const failing = { on: true };
        const s6 = M.createRemoteConfig();
        await s6.start({ api: mkApi(mkFetch(() => { m++; if(failing.on) throw new TypeError('x'); return okRes(DATA); })), win: { localStorage: memStore() }, health: { onRecover: (fn) => { rec = fn; } }, createRecoverOnce: LS.createRecoverOnce });
        ok(typeof rec === 'function' && s6.maxPeople() === null && m === 1);
        failing.on = false; if(rec) rec(); await new Promise((res) => setTimeout(res, 0)); await new Promise((res) => setTimeout(res, 0));
        ok(m === 2 && s6.maxPeople() === 12 && s6.source() === 'api');
        if(rec) rec(); await new Promise((res) => setTimeout(res, 0));
        ok(m === 2);
        /* 실패 한 묶음에 한 번 — 복귀로 묻다 또 실패하면(서버는 닿지만 설정만 실패) 다음 복귀엔 다시 묻지 않는다 · 다른 받기가 실패하면 다시 연다 */
        let rec8 = null, m8 = 0;
        const s8 = M.createRemoteConfig();
        const t0 = () => new Promise((res) => setTimeout(res, 0));
        await s8.start({ api: mkApi(mkFetch(() => { m8++; throw new TypeError('x'); })), win: { localStorage: memStore() }, health: { onRecover: (fn) => { rec8 = fn; } }, createRecoverOnce: LS.createRecoverOnce });
        if(rec8) rec8(); await t0(); await t0();
        ok(m8 === 2);
        if(rec8) rec8(); await t0(); await t0();
        ok(m8 === 2);
        await s8.refresh(); if(rec8) rec8(); await t0(); await t0();
        ok(m8 === 4);
        /* 실패 뒤 다른 길(창 포커스 · 알림)로 받았으면 복귀가 와도 묻지 않는다 */
        let rec9 = null, m9 = 0; const failing9 = { on: true };
        const s9 = M.createRemoteConfig();
        await s9.start({ api: mkApi(mkFetch(() => { m9++; if(failing9.on) throw new TypeError('x'); return okRes(DATA); })), win: { localStorage: memStore() }, health: { onRecover: (fn) => { rec9 = fn; } }, createRecoverOnce: LS.createRecoverOnce });
        failing9.on = false; await s9.refresh();
        if(rec9) rec9(); await t0(); await t0();
        ok(m9 === 2 && s9.source() === 'api');
        /* health 를 주고 규칙 부품을 안 주면 시작에서 던진다(복귀 다시 묻기가 소리 없이 빠지지 않게) */
        { let threw = false; try{ M.createRemoteConfig().start({ api: mkApi(mkFetch(() => okRes(DATA))), win: { localStorage: memStore() }, health: { onRecover: () => {} } }); }catch(_){ threw = true; } ok(threw); }
      }catch(_){ bad++; }
      return bad;
    }
    chk((await probe(RC)) === 0, '원본은 핵심 동작을 다 지킨다');
    const BREAKS = [
      ["    for(const k of KEYS){ if(fromCache && FRESH_ONLY.indexOf(k) >= 0) continue; set(k, f[k]); }", "    for(const k of KEYS){ set(k, f[k]); }", '저장값의 최소 버전으로 막음'],
      ["const FRESH_ONLY = Object.freeze(['minVersion', 'notifyVersion']);", "const FRESH_ONLY = Object.freeze(['minVersion']);", '저장값의 알릴 버전으로 다시 물음'],
      ["notifyVersion: pick(d.app, 'notifyVersion'),", "notifyVersion: pick(d.app, 'minVersion'),", '알릴 버전을 최소 버전 칸에서 읽음'],
      ["/^\\d+\\.\\d+\\.\\d+$/.test(raw)", "raw.length > 0", '알릴 버전 모양을 안 봄'],
      ["  notifyVersion: null,             // 관리자가 알린 새 판", "  notifyVersion: '0.0.0',             // 관리자가 알린 새 판", '모르는 알릴 버전을 지어냄'],
      ["      if(!isObj(c) || c.v !== CACHE_VERSION || !looksLikeConfig(c.data)) return false;", "      if(!isObj(c)) return false;", '옛 모양 저장값을 읽음'],
      ["        if(!looksLikeConfig(data)) throw new Error('설정 모양이 아님');", "", '엉뚱한 응답을 받은 값으로 봄'],
      ["    if(opts.rt) opts.rt.on('config', () => { refresh(); });", "", 'realtime 알림을 안 들음'],
      ["    if(opts.rt) opts.rt.on('config', () => { refresh(); });", "    if(opts.rt) opts.rt.on('config', () => { refresh({ maxAgeMs: STALE_MS }); });", '알림이 와도 30분 안이면 안 물음'],
      ["const STALE_MS = 30 * 60 * 1000;", "const STALE_MS = 60 * 1000;", '★ 창이 다시 보일 때 1분 넘었으면 또 읽음(옛 모양 — 창을 오갈 때마다 GET)'],
      ["if(w.document.visibilityState === 'visible') again();", "", '창이 다시 보여도 안 읽음(알림을 놓치면 끝까지 옛 값)'],
      ["    minVersion: { app: pick(d.app, 'minVersion'), room: pick(room, 'minVersion') },", "    minVersion: { app: pick(room, 'minVersion'), room: pick(room, 'minVersion') },", '앱 최소 버전을 방 칸에서 읽음'],
      ["    clapDailyMax: pick(d.guestbook, 'clapDailyMax'), giftDailySendMax: pick(d.gift, 'dailySendMax'),", "    clapDailyMax: pick(d.guestbook, 'dailyMax'), giftDailySendMax: pick(d.gift, 'dailyMax'),", '박수 · 선물 칸 이름이 틀림'],
      ["    inviteGate: pick(d.user, 'inviteGate'),", "    inviteGate: pick(d, 'inviteGate'),", '초대 게이트를 엉뚱한 자리에서 읽음'],
      ["const CLAP_DAILY_MIN = 1, CLAP_DAILY_MAX = 100;", "const CLAP_DAILY_MIN = 1, CLAP_DAILY_MAX = 1000;", '박수 상한 범위가 서버와 다름'],
      ["  joinWaitMs: Object.freeze([3000, 60000, 10000]),", "  joinWaitMs: Object.freeze([0, 60000, 10000]),", '입장 대기 범위가 서버와 다름'],
      ["  roomMaxPeople: null,             // 정원", "  roomMaxPeople: 10,             // 정원", '★ 모르는 정원을 10 으로(옛 모양)'],
      ["  roomLimits: Object.freeze({ workingroom: null, togetherroom: null }),", "  roomLimits: Object.freeze({ workingroom: 500, togetherroom: 500 }),", '★ 모르는 방 상한을 500 으로(옛 모양)'],
      ["  bugDailyMax: null,", "  bugDailyMax: 5,", '모르는 제보 상한을 5 로'],
      ["  clapDailyMax: null,", "  clapDailyMax: 5,", '모르는 박수 상한을 5 로'],
      ["  giftDailySendMax: null,", "  giftDailySendMax: 10,", '모르는 선물 상한을 10 으로'],
      ["    roomLimitOf: (ch) => (CHANNELS.indexOf(ch) >= 0 ? cur.roomLimits[ch] : cur.roomLimits.workingroom),", "    roomLimitOf: (ch) => cur.roomLimits[ch] || cur.roomLimits.workingroom,", '모르는 채널 상한을 워킹룸 값으로 대신함'],
      ["    if(recover) recover.bind();\n", "", '★ API 복귀 때 다시 안 물음(못 받은 채 남음)'],
      ["canRecover: () => src !== 'api',", "canRecover: () => true,", 'API 복귀마다 받은 뒤에도 또 물음'],
      ["if(recover) recover.failed(byRecover ? 'recover' : 'refresh');", "if(recover) recover.failed('refresh');", '★ 복귀로 묻다 실패해도 복귀마다 또 물음(실패 한 묶음에 한 번이 아님)'],
      ["if(recover) recover.failed(byRecover ? 'recover' : 'refresh');", "", '실패해도 복귀 다시 묻기를 안 엶(못 받은 채 남음)'],
    ];
    const missed = [];
    for(const [from, to, what] of BREAKS){
      if(RC.indexOf(from) < 0){ missed.push('글 못 찾음: ' + what); continue; }
      if((await probe(RC.split(from).join(to))) === 0) missed.push(what);
    }
    chk(!missed.length, 'mutation test ' + BREAKS.length + '가지를 다 잡는다' + (missed.length ? ' — 못 잡음: ' + missed.join(' · ') : ''));
  }
  finish();
})().catch((e) => { fail++; say('  ✗ 예외: ' + (e && e.stack || e)); finish(); });

function finish(){
  say('\n' + pass + ' · ' + fail);
  process.exit(fail ? 1 : 0);
}
