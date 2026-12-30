/* ═══ ⏱ sim-focus-api.js — 포커스 · 달성표 · 폰 연결 api provider (0.13 앱 묶음 D5-1) ═══
   [왜] 포커스 누적 · 달성표 · 폰 키가 Firebase 대신 우리 서버(/v2/me/focus*)를 쓴다. 서버 모양을 화면 모양으로 맞추는 곳이 provider 하나라 실제로 불러서 판정한다.
   ・1절: 읽기 — 진척 · 달성표 경로 · 모양 맞춤(날 경계 ms) · 모양 틀림은 던짐 · 이번 주(current) · PREMIUM_REQUIRED 는 던져서 갈래로
   ・2절: 쓰기 — 경로 · 메서드 · 본문 · 읽은 토큰의 주인과 묶음(읽은 적 없으면 요청 0) · 서버 거절은 failed + err · 상한 밖 deltaSec 는 요청 0 · 갈래(failOf)
   ・3절: 오류 번호 표
   ・4절: mutation test
   [실행] 러너 스테이징(평면)에서. */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0, quiet = false, qfail = 0;
const say = (s) => { if(!quiet) console.log(s); };
const chk = (ok, msg) => { if(quiet){ if(!ok) qfail++; return; } ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const pick = (names) => names.map(read).find(Boolean);
const SRC0 = {
  API: pick(['focus-api.js', 'parts/focus/focus-api.js', 'app/parts/focus/focus-api.js']),
  EC: pick(['error-codes.js', 'parts/shared/error-codes.js', 'app/parts/shared/error-codes.js']),
};
for(const k of Object.keys(SRC0)) if(!SRC0[k]){ console.log('  ? 원본 못 찾음 — ' + k); process.exit(2); }
const load = (src) => { const w = {}; new Function('window', 'module', src)(w, undefined); return w.TwFocusApi; };

const apiErr = (status, code) => Object.assign(new Error(code || String(status)), { status, code: code || '', kind: status >= 500 ? 'unavailable' : 'request' });
const TODAY = { day: '2026-11-14', isoWeek: '2026-W46', dayEndsAt: '2026-11-14T21:00:00Z' };
const prog = (o) => Object.assign({ totalSec: 7200, level: 2, cycle: 0, cycleLevel: 2, starColor: 'gold', today: TODAY }, o || {});
const DS = (o) => Object.assign({ hour: 6, minHour: 0, maxHour: 8, cooldownDays: 7, nextHour: null, nextFrom: null, changeableAt: null }, o || {});
const chal = (o) => Object.assign({
  isoWeek: '2026-W46', version: 3, weekdayGoal: { kind: 'TIME', hours: 2 }, weekendGoal: null, pendingGoal: null, pendingPhase: null, pendingFrom: null,
  autoNext: true, autoNextWeekend: false, skippedWeekday: false, skippedWeekend: false, weekdayStartedOn: '2026-11-10', weekendStartedOn: null,
  days: [{ date: '2026-11-10', done: true }], uncountedDays: ['2026-11-11'], rewards: [{ slot: 'WEEKDAY_EARLY', amount: 1 }], claimable: [{ slot: 'WEEKDAY_EARLY', amount: 1 }], today: TODAY,
}, o || {});

function fake(routes, who){
  const log = [];
  const run = async (method, path, body, opts) => {
    log.push({ method, path, body, opts });
    const key = method + ' ' + path;
    if(!(key in routes)) throw apiErr(404, 'NOT_FOUND');
    const r = routes[key];
    const v = typeof r === 'function' ? r(body) : r;
    if(v instanceof Error) throw v;
    if(method === 'GET' && opts && opts.onOwner) opts.onOwner(who || 'ME01');
    return v;
  };
  return { log, get: (p, o) => run('GET', p, undefined, o), put: (p, b, o) => run('PUT', p, b, o), patch: (p, b, o) => run('PATCH', p, b, o), post: (p, b, o) => run('POST', p, b, o), del: (p, o) => run('DELETE', p, undefined, o) };
}
const mk = (src, routes, who) => {
  const authed = fake(routes, who), warns = [];
  const m = load(src).createFocusApi({ authed, warn: (...a) => warns.push(a.join(' ')) });
  return { m, authed, warns };
};
const W = '/v2/me/focus/challenges/2026-W46';
const ROUTES = () => ({
  'GET /v2/me/focus': prog(), 'POST /v2/me/focus/accruals': prog({ totalSec: 7800, acceptedSec: 600 }), 'PATCH /v2/me/focus': (b) => prog({ starColor: b.starColor }),
  ['GET ' + W]: chal(), 'GET /v2/me/focus/challenges/current': chal({ todayFocusSec: 1200 }),
  'POST /v2/me/focus/challenges/today/accruals': chal({ version: 6, todayFocusSec: 1800, acceptedSec: 540 }), ['PUT ' + W]: chal({ version: 4 }), 'POST /v2/me/focus/challenges/today': chal({ version: 5 }),
  ['POST ' + W + '/rewards/WEEKDAY_EARLY']: { amount: 1 }, 'POST /v2/me/focus/mobile-link': { key: 'KEY123' }, 'DELETE /v2/me/focus/mobile-link': null,
  'GET /v2/me/focus/day-start': DS(), 'PUT /v2/me/focus/day-start': (b) => DS({ nextHour: b.hour, nextFrom: '2026-11-15', changeableAt: '2026-11-21T21:00:00Z' }),
});

async function judge(S){
  const LIB = S.API;
  say('── 1. 읽기');
  {
    const { m, authed } = mk(LIB, ROUTES());
    const p = await m.fetchProgress('ME01');
    chk(authed.log[0].path === '/v2/me/focus' && authed.log[0].method === 'GET' && authed.log[0].opts.auth === true, '진척 — GET /v2/me/focus · 로그인 통로로');
    chk(p.totalSec === 7200 && p.level === 2 && p.cycle === 0 && p.cycleLevel === 2 && p.starColor === 'gold', '  누적 · 레벨 · 회차 · 회차 안 레벨 · 별 색 — 서버 값 그대로');
    chk(p.today.day === '2026-11-14' && p.today.isoWeek === '2026-W46' && p.today.dayEndsAt === Date.parse('2026-11-14T21:00:00Z'), '  서버 «오늘» — 날 · 주 · 경계(ms · 한국 06:00 = 21:00Z)');
    chk(p.today.endHour === null, '  끝나는 시각(endHour)을 서버가 안 주면 null(모름) — «오늘» 은 그대로 쓴다');
    for(const [name, eh, want] of [['7', 7, 7], ['0', 0, 0], ['23', 23, 23], ['24', 24, null], ['-1', -1, null], ['6.5', 6.5, null], ['글자', '7', null]]){
      const e = mk(LIB, { 'GET /v2/me/focus': prog({ today: Object.assign({}, TODAY, { endHour: eh }) }) });
      const q = await e.m.fetchProgress('ME01');
      chk(q.today.endHour === want, '  endHour ' + name + ' → ' + want);
    }
    for(const [name, bad] of [['null', null], ['totalSec 음수', prog({ totalSec: -1 })], ['level 글자', prog({ level: 'x' })], ['today 없음', prog({ today: undefined })], ['경계 시각 틀림', prog({ today: Object.assign({}, TODAY, { dayEndsAt: 'x' }) })], ['starColor 없음', prog({ starColor: undefined })]]){
      const b = mk(LIB, { 'GET /v2/me/focus': bad });
      let t = null; try{ await b.m.fetchProgress('ME01'); }catch(x){ t = x; }
      chk(t && t.code === 'SHAPE', '모양이 틀리면(' + name + ') 던진다');
    }
    let t1 = null; try{ await m.fetchProgress(''); }catch(x){ t1 = x; }
    chk(t1 && t1.code === 'NO_USER', '내 코드가 없으면 요청 없이 던진다');
    const down = mk(LIB, { 'GET /v2/me/focus': apiErr(503, 'X') });
    let t2 = null; try{ await down.m.fetchProgress('ME01'); }catch(x){ t2 = x; }
    chk(t2 && t2.status === 503, '못 읽으면 던진다(빈 진척으로 숨기지 않는다)');
    authed.log.length = 0;
    const c = await m.fetchChallenge('ME01', '2026-W46');
    chk(authed.log[0].path === W && c.version === 3 && c.weekdayGoal.kind === 'TIME' && c.weekendGoal === null && c.autoNext === true && c.days.length === 1 && c.days[0].done === true, '달성표 — GET …/challenges/{주} · 판 · 목표(없으면 null) · 날');
    chk(c.uncountedDays[0] === '2026-11-11' && c.claimable[0].slot === 'WEEKDAY_EARLY' && c.rewards[0].amount === 1 && c.weekdayStartedOn === '2026-11-10' && c.today.dayEndsAt > 0, '  안 센 날 · 받을 칸 · 보상 · 시작일 · 서버 오늘');
    authed.log.length = 0;
    await m.fetchChallenge('ME01');
    chk(authed.log[0].path === '/v2/me/focus/challenges/current', '  주를 안 주면 이번 주(current)');
    for(const [name, bad] of [['version 없음', chal({ version: undefined })], ['days 없음', chal({ days: null })], ['claimable 없음', chal({ claimable: undefined })], ['today 없음', chal({ today: null })]]){
      const b = mk(LIB, { ['GET ' + W]: bad });
      let t = null; try{ await b.m.fetchChallenge('ME01', '2026-W46'); }catch(x){ t = x; }
      chk(t && t.code === 'SHAPE', '  모양이 틀리면(' + name + ') 던진다');
    }
    const lock = mk(LIB, { ['GET ' + W]: apiErr(403, 'PREMIUM_REQUIRED') });
    let t3 = null; try{ await lock.m.fetchChallenge('ME01', '2026-W46'); }catch(x){ t3 = x; }
    chk(t3 && load(LIB).failOf(t3).kind === 'premium', '프리미엄이 아니면 던지고 갈래는 premium(실패 번호가 아니라 잠긴 화면)');
  }
  say('── 2. 쓰기');
  {
    const { m, authed } = mk(LIB, ROUTES());
    chk((await m.accrue('ME01', 600)).status === 'stale' && (await m.markToday('ME01')).status === 'stale' && (await m.issueMobileKey('ME01')).status === 'stale' && authed.log.length === 0, '읽은 적 없으면 쓰기는 요청 0 · stale');
    await m.fetchProgress('ME01'); authed.log.length = 0;
    const a = await m.accrue('ME01', 600);
    const g = authed.log[0];
    chk(a.status === 'ok' && a.progress.totalSec === 7800 && a.acceptedSec === 600 && g.method === 'POST' && g.path === '/v2/me/focus/accruals' && JSON.stringify(g.body) === JSON.stringify({ deltaSec: 600 }) && g.opts.expectOwner === 'ME01', '올리기 — POST …/accruals { deltaSec } 만 · 읽은 주인에 묶음');
    const noAcc = mk(LIB, Object.assign(ROUTES(), { 'POST /v2/me/focus/accruals': prog() }));
    await noAcc.m.fetchProgress('ME01');
    chk((await noAcc.m.accrue('ME01', 60)).err.code === 'SHAPE', 'acceptedSec 없는 답은 failed · SHAPE');
    const acc2 = mk(LIB, Object.assign(ROUTES(), { 'POST /v2/me/focus/accruals': Object.assign(prog(), { acceptedSec: 500 }) }));
    await acc2.m.fetchProgress('ME01');
    chk((await acc2.m.accrue('ME01', 600)).acceptedSec === 500, '  받아 준 몫(acceptedSec)을 그대로 돌려준다');
    authed.log.length = 0;
    for(const d of [0, -5, 604801, 1.5, NaN, '60', undefined]){
      const r = await m.accrue('ME01', d);
      chk(r.status === 'failed' && r.err.code === 'FOCUS_INVALID_DELTA', '  deltaSec ' + String(d) + ' 는 요청 없이 failed');
    }
    chk(authed.log.length === 0 && (await m.accrue('ME01', 1)).status === 'ok' && (await m.accrue('ME01', 604800)).status === 'ok', '  경계 1 · 604800 은 보낸다');
    /* 시크릿룸 안 — 방 endpoint 한 곳(#1099) */
    const RP = '/v2/rooms/SCRT-AB12/focus/accruals';
    const rm = mk(LIB, Object.assign(ROUTES(), { ['POST ' + RP]: Object.assign(prog({ totalSec: 7800 }), { acceptedSec: 600, roomAcceptedSec: 0 }) }));
    await rm.m.fetchProgress('ME01'); rm.authed.log.length = 0;
    const ra = await rm.m.accrue('ME01', 600, 'SCRT-AB12');
    const rg = rm.authed.log;
    chk(ra.status === 'ok' && rg.length === 1 && rg[0].method === 'POST' && rg[0].path === RP && JSON.stringify(rg[0].body) === JSON.stringify({ deltaSec: 600 }) && rg[0].opts.expectOwner === 'ME01', '방 안 — POST /v2/rooms/{방}/focus/accruals { deltaSec } 한 번만(/v2/me 로는 안 보낸다) · 읽은 주인에 묶음');
    chk(ra.progress.totalSec === 7800 && ra.acceptedSec === 600 && ra.roomAcceptedSec === 0, '  답은 진척과 같은 모양 + roomAcceptedSec(켜지 않았으면 0 — 0 도 값이다)');
    const rn = mk(LIB, Object.assign(ROUTES(), { ['POST ' + RP]: Object.assign(prog(), { acceptedSec: 600 }) }));
    await rn.m.fetchProgress('ME01');
    chk((await rn.m.accrue('ME01', 600, 'SCRT-AB12')).err.code === 'SHAPE', '  방 답에 roomAcceptedSec 가 없으면 failed · SHAPE');
    const re = mk(LIB, Object.assign(ROUTES(), { ['POST /v2/rooms/A%2FB/focus/accruals']: Object.assign(prog(), { acceptedSec: 1, roomAcceptedSec: 1 }) }));
    await re.m.fetchProgress('ME01');
    chk((await re.m.accrue('ME01', 1, 'A/B')).status === 'ok', '  경로의 방 코드는 인코딩한다');
    const rnull = mk(LIB, ROUTES()); await rnull.m.fetchProgress('ME01'); rnull.authed.log.length = 0;
    await rnull.m.accrue('ME01', 60, null);
    chk(rnull.authed.log[0].path === '/v2/me/focus/accruals', '  방이 null 이면 /v2/me');
    authed.log.length = 0;
    const s = await m.setStarColor('ME01', 'blue');
    chk(s.status === 'ok' && s.progress.starColor === 'blue' && authed.log[0].method === 'PATCH' && authed.log[0].path === '/v2/me/focus' && JSON.stringify(authed.log[0].body) === JSON.stringify({ starColor: 'blue' }), '별 색 — PATCH /v2/me/focus { starColor }');
    authed.log.length = 0;
    const k = await m.issueMobileKey('ME01');
    chk(k.status === 'ok' && k.key === 'KEY123' && authed.log[0].method === 'POST' && authed.log[0].path === '/v2/me/focus/mobile-link' && authed.log[0].opts.expectOwner === 'ME01', '폰 키 만들기 — POST …/mobile-link → 키');
    authed.log.length = 0;
    const u = await m.unlinkMobile('ME01');
    chk(u.status === 'ok' && authed.log[0].method === 'DELETE' && authed.log[0].path === '/v2/me/focus/mobile-link', '폰 연결 끊기 — DELETE …/mobile-link');
    chk((await m.markToday('ME01')).status === 'stale', '달성표를 읽기 전 오늘 달성은 보내지 않는다(달성표 주인은 따로 읽는다)');
    await m.fetchChallenge('ME01', '2026-W46'); authed.log.length = 0;
    const body = { version: 3, weekdayGoal: { kind: 'TIME', hours: 3 }, weekendGoal: null, pendingGoal: null, pendingPhase: null, autoNext: true, autoNextWeekend: false, skippedWeekday: false, skippedWeekend: false };
    const sv = await m.saveChallenge('ME01', '2026-W46', body);
    chk(sv.status === 'ok' && sv.challenge.version === 4 && authed.log[0].method === 'PUT' && authed.log[0].path === W && authed.log[0].body === body && authed.log[0].opts.expectOwner === 'ME01', '달성표 저장 — PUT …/{주} 한 벌 · 답의 한 벌');
    authed.log.length = 0;
    const td = await m.markToday('ME01');
    chk(td.status === 'ok' && td.challenge.version === 5 && authed.log[0].method === 'POST' && authed.log[0].path === '/v2/me/focus/challenges/today' && authed.log[0].body === undefined, '오늘 달성 — POST …/challenges/today · 본문 없음(오늘 판정 · 양은 서버)');
    authed.log.length = 0;
    const rw = await m.claimReward('ME01', '2026-W46', 'WEEKDAY_EARLY');
    chk(rw.status === 'ok' && rw.amount === 1 && authed.log[0].path === W + '/rewards/WEEKDAY_EARLY' && authed.log[0].body === undefined, '보상 칸 — POST …/{주}/rewards/{칸} → { amount } · 본문 없음(양을 앱이 보내지 않는다)');
    const eb = load(LIB).editBody(7, chal({ pendingGoal: { kind: 'TIME', hours: 1 }, pendingPhase: 'WEEKDAY' }));
    chk(eb.version === 7 && !('days' in eb) && !('rewards' in eb) && !('today' in eb) && !('weekdayStartedOn' in eb) && !('pendingFrom' in eb) && eb.pendingPhase === 'WEEKDAY' && eb.autoNext === true && eb.weekdayGoal.hours === 2, '한 벌 본문 — 고치는 칸만(기록 · 보상 · 시작일은 서버가 정함)');
    chk(load(LIB).editBody(1, chal()).pendingPhase === null, '  다음 날 목표가 없으면 단계도 null');
    const multi = { kind: 'FOCUS', hours: 3, app: 'win:a.exe', label: 'a', apps: [{ key: 'win:a.exe', label: 'a' }, { key: 'mobile:*', label: '폰·태블릿' }], all: true };
    const rd = load(LIB).challengeOf(chal({ weekdayGoal: multi, pendingGoal: Object.assign({}, multi, { all: undefined }), pendingPhase: 'WEEKDAY' }));
    chk(JSON.stringify(rd.weekdayGoal) === JSON.stringify(multi), '🎯 집중 목표의 apps · all 은 읽을 때 그대로 둔다(서버 v0.3.6 모양)');
    const ebm = load(LIB).editBody(8, rd);
    chk(JSON.stringify(ebm.weekdayGoal) === JSON.stringify(multi) && ebm.pendingGoal.apps.length === 2, '  PUT 본문도 apps · all 을 그대로 싣는다(자동 · 포기처럼 다른 칸만 고쳐도 서버의 apps · all 이 지워지지 않는다)');
    const old = load(LIB).editBody(9, load(LIB).challengeOf(chal({ weekdayGoal: { kind: 'FOCUS', hours: 2, app: 'win:a.exe', label: 'a' } })));
    chk(JSON.stringify(old.weekdayGoal) === JSON.stringify({ kind: 'FOCUS', hours: 2, app: 'win:a.exe', label: 'a' }), '  옛 모양(앱 하나)은 칸을 더하지 않고 그대로');

    {
      const C = load(LIB).challengeOf;
      chk(C(chal({ todayFocusSec: 3600 })).todayFocusSec === 3600 && C(chal({ todayFocusSec: 0 })).todayFocusSec === 0, '🎯 오늘 초(todayFocusSec · 모든 PC 합)를 읽는다 · 0 은 0(서버가 아는 «쌓은 것 없음»)');
      chk(C(chal({ todayFocusSec: null })).todayFocusSec === null && C(chal()).todayFocusSec === null && C(chal({ todayFocusSec: 'x' })).todayFocusSec === null && C(chal({ todayFocusSec: -5 })).todayFocusSec === null, '  다른 주(null) · 칸 없음 · 모양 틀림은 null(모름) — 0 으로 바꾸지 않는다');
      const a = mk(LIB, ROUTES());
      chk((await a.m.accrueToday('ME01', 600, '2026-11-14')).status === 'stale' && a.authed.log.length === 0, '오늘 초 올리기 — 달성표를 읽기 전엔 요청 0 · stale');
      const cur = await a.m.fetchChallenge('ME01');
      chk(cur.todayFocusSec === 1200, '  이번 주 받기 답의 오늘 초');
      a.authed.log.length = 0;
      const ac = await a.m.accrueToday('ME01', 600, '2026-11-14');
      const lg = a.authed.log[0] || {};
      chk(ac.status === 'ok' && ac.acceptedSec === 540 && ac.challenge.todayFocusSec === 1800 && ac.challenge.version === 6 && lg.method === 'POST' && lg.path === '/v2/me/focus/challenges/today/accruals' && JSON.stringify(lg.body) === JSON.stringify({ deltaSec: 600, day: '2026-11-14' }) && lg.opts.expectOwner === 'ME01',
        '★ POST …/challenges/today/accruals { deltaSec, day } → 달성표 한 벌 + acceptedSec · 읽은 주인과 묶음');
      a.authed.log.length = 0;
      const bad = [await a.m.accrueToday('ME01', 0, 'd'), await a.m.accrueToday('ME01', 86401, 'd'), await a.m.accrueToday('ME01', 1.5, 'd')];
      chk(bad.every((x) => x.status === 'failed' && x.err.code === 'FOCUS_INVALID_DELTA') && a.authed.log.length === 0, '  1 ~ 86400 정수가 아니면 요청 없이 failed(FOCUS_INVALID_DELTA)');
      chk((await a.m.accrueToday('ME01', 86400, 'd')).status === 'ok', '  86400(하루)은 보낸다');
      const sh = mk(LIB, Object.assign(ROUTES(), { 'POST /v2/me/focus/challenges/today/accruals': chal({ version: 6 }) }));
      await sh.m.fetchChallenge('ME01');
      chk((await sh.m.accrueToday('ME01', 60, 'd')).status === 'failed', '  답에 acceptedSec 가 없으면 failed(모양)');
    }

    const sc = mk(LIB, Object.assign(ROUTES(), { 'POST /v2/me/focus/challenges/today': apiErr(409, 'FOCUS_CHALLENGE_NOT_STARTED'), ['POST ' + W + '/rewards/WEEKDAY_EARLY']: apiErr(409, 'FOCUS_REWARD_NOT_YET'), ['PUT ' + W]: apiErr(409, 'CONCURRENT_UPDATE') }));
    await sc.m.fetchChallenge('ME01', '2026-W46');
    const F = load(LIB).failOf;
    const t = await sc.m.markToday('ME01'), r = await sc.m.claimReward('ME01', '2026-W46', 'WEEKDAY_EARLY'), p = await sc.m.saveChallenge('ME01', '2026-W46', body);
    chk(t.status === 'failed' && F(t.err).kind === 'notStarted' && F(r.err).kind === 'notYet' && F(p.err).kind === 'conflict' && sc.warns.length === 3, '서버 거절은 던지지 않고 failed + err · 갈래(notStarted · notYet · conflict) · 진단 기록');
    chk(F({ code: 'FOCUS_REWARD_NOTHING' }).kind === 'nothing' && F({ code: 'FOCUS_CHALLENGE_SKIPPED' }).kind === 'skipped' && F({ code: 'PREMIUM_REQUIRED' }).kind === 'premium' && F({ code: 'OWNER_CHANGED' }).kind === 'stale' && F({ status: 503 }).kind === 'site' && F(null).kind === 'site', '  갈래 표 — 그 밖은 site(그 자리의 번호)');

    const ow = mk(LIB, ROUTES());
    await ow.m.fetchProgress('ME01');
    ow.authed.post = async () => { throw Object.assign(new Error('x'), { code: 'OWNER_CHANGED', kind: 'auth' }); };
    chk((await ow.m.accrue('ME01', 60)).status === 'stale' && (await ow.m.accrue('ME01', 60)).status === 'stale' && ow.warns.length === 0, '쓰기 직전 주인이 바뀌면 stale · 기억을 버려 다시 읽기 전엔 안 보낸다 · 실패로 알리지 않는다');
    ow.m.reset();
    chk((await mk(LIB, ROUTES()).m.setStarColor('ME01', 'x')).status === 'stale', 'reset 뒤에는 읽기 전까지 쓰지 않는다');
  }
  say('── 2-2. 폰 연결 상태');
  {
    const P = 'GET /v2/me/focus/mobile-link', AT = '2026-12-30T03:00:00Z';
    const get = async (d) => { const b = mk(LIB, { [P]: d }); try{ return { v: await b.m.fetchMobileLink('ME01'), log: b.authed.log }; }catch(e){ return { e }; } };
    const a = await get({ linked: true, lastReject: { at: AT, reason: 'CONTENT_TYPE' } });
    chk(a.v && a.log[0].opts.auth === true && a.v.linked === true && a.v.lastReject.at === Date.parse(AT) && a.v.lastReject.reason === 'CONTENT_TYPE', P + ' — 시각은 ms');
    const n = await get({ linked: true, lastReject: null });
    chk(n.v && n.v.lastReject === null, '  거절 없음은 null');
    for(const [name, bad] of [['linked 없음', { lastReject: null }], ['lastReject 칸 없음', { linked: true }], ['시각 틀림', { linked: true, lastReject: { at: 'x', reason: 'A' } }], ['까닭 없음', { linked: true, lastReject: { at: AT } }], ['null', null]])
      chk(((await get(bad)).e || {}).code === 'SHAPE', '  모양이 틀리면(' + name + ') 던진다 — 거절 없음으로 치지 않는다');
  }
  say('── 2-1. 하루 시작 시각');
  {
    const { m, authed } = mk(LIB, ROUTES());
    chk((await m.saveDayStart('ME01', 7)).status === 'stale' && authed.log.length === 0, '읽기 전에는 바꾸기를 보내지 않는다(stale · 요청 0)');
    const v = await m.fetchDayStart('ME01');
    chk(authed.log[0].method === 'GET' && authed.log[0].path === '/v2/me/focus/day-start' && authed.log[0].opts.auth === true, 'GET /v2/me/focus/day-start · 로그인 통로로');
    chk(v.hour === 6 && v.minHour === 0 && v.maxHour === 8 && v.cooldownDays === 7 && v.nextHour === null && v.nextFrom === null && v.changeableAt === null, '  범위 · 쿨다운 날 수 · 적용 전 없음 — 서버 값 그대로');
    const r = await m.saveDayStart('ME01', 7);
    const g = authed.log[1];
    chk(g.method === 'PUT' && g.path === '/v2/me/focus/day-start' && JSON.stringify(g.body) === JSON.stringify({ hour: 7 }) && g.opts.expectOwner === 'ME01', 'PUT { hour } 만 · 읽은 주인에 묶음');
    chk(r.status === 'ok' && r.dayStart.nextHour === 7 && r.dayStart.nextFrom === '2026-11-15' && r.dayStart.changeableAt === Date.parse('2026-11-21T21:00:00Z'), '  답 — 적용 전 시각 · 날 · 다음에 바꿀 때(ms)');
    for(const [name, bad] of [['hour 없음', DS({ hour: undefined })], ['hour 24', DS({ hour: 24 })], ['min > max', DS({ minHour: 9 })], ['cooldownDays 없음', DS({ cooldownDays: undefined })], ['cooldownDays 소수', DS({ cooldownDays: 1.5 })],
      ['nextHour 만', DS({ nextHour: 7 })], ['nextFrom 만', DS({ nextFrom: '2026-11-15' })], ['changeableAt 틀림', DS({ changeableAt: 'x' })], ['null', null]]){
      const b = mk(LIB, { 'GET /v2/me/focus/day-start': bad });
      let t = null; try{ await b.m.fetchDayStart('ME01'); }catch(x){ t = x; }
      chk(t && t.code === 'SHAPE', '  모양이 틀리면(' + name + ') 던진다');
    }
    const cd = mk(LIB, Object.assign(ROUTES(), { 'PUT /v2/me/focus/day-start': apiErr(409, 'FOCUS_DAY_START_COOLDOWN') }));
    await cd.m.fetchDayStart('ME01');
    const rc = await cd.m.saveDayStart('ME01', 7);
    chk(rc.status === 'failed' && rc.err.code === 'FOCUS_DAY_START_COOLDOWN', '쿨다운 거절은 failed + err(코드 그대로)');
    const bad = mk(LIB, Object.assign(ROUTES(), { 'PUT /v2/me/focus/day-start': { hour: 'x' } }));
    await bad.m.fetchDayStart('ME01');
    const rb = await bad.m.saveDayStart('ME01', 7);
    chk(rb.status === 'failed' && rb.err.code === 'SHAPE', '바꾼 답 모양이 틀리면 failed(SHAPE)');
    const pr = mk(LIB, ROUTES());
    await pr.m.fetchProgress('ME01');
    chk((await pr.m.saveDayStart('ME01', 7)).status === 'stale', '진척을 읽은 것으로는 하루 시작을 바꾸지 않는다(주인 기억이 따로)');
  }
  say('── 3. 오류 번호');
  {
    const mod = { exports: {} }; new Function('window', 'module', S.EC)(undefined, mod);
    chk(['01', '02', '03', '04', '05', '06', '07', '08', '09'].every((n) => mod.exports.CODES['E-FOCUS-' + n]), '오류 번호 E-FOCUS-01~09 가 표에 있다');
  }
}

async function runAll(){
  const S = SRC0;
  await judge(S);
  say('── 4. mutation test');
  const breaks = [
    ['진척 경로 틀림', S.API.replace("progress: BASE,", "progress: BASE + '/x',"), '/v2/me/focus'],
    ['올리기 경로 틀림', S.API.replace("'/accruals'", "'/accrual'"), 'accruals'],
    ['날 경계를 글자로 둠', S.API.replace("return { day, isoWeek, dayEndsAt: end, endHour:", "return { day, isoWeek, dayEndsAt: t.dayEndsAt, endHour:"), '경계(ms)'],
    ['쓰기가 주인을 안 묶음', S.API.replace("const data = await send({ expectOwner: owners.get(key) });", "const data = await send({});"), '읽은 주인'],
    ['읽기 전에도 보냄', S.API.replace("if(!uid || !owners.has(key)) return { status: 'stale' };", "if(!uid) return { status: 'stale' };"), '요청 0'],
    ['상한을 안 봄', S.API.replace("deltaSec > LIMITS.DELTA_MAX", "false"), '604800'],
    ['받아 준 몫을 안 돌려줌', S.API.replace("acceptedSec: accepted", "acceptedSec: deltaSec"), 'acceptedSec'],
    ['방 안에서도 /v2/me 로 보냄', S.API.replace("const path = room ? PATHS.roomAccruals(room) : PATHS.accruals;", "const path = PATHS.accruals;"), '방 endpoint'],
    ['방 경로 틀림', S.API.replace("'/focus/accruals'", "'/focus/accrual'"), '방 endpoint'],
    ['방 답 모양을 안 봄', S.API.replace("return roomAccepted === undefined ? failed(shapeError()) :", "return false ? failed(shapeError()) :"), 'roomAcceptedSec'],
    ['오늘 달성에 본문을 실음', S.API.replace("authed.post(PATHS.today, undefined, o)", "authed.post(PATHS.today, { done: true }, o)"), '본문 없음'],
    ['보상에 양을 실음', S.API.replace("authed.post(PATHS.reward(isoWeek, slot), undefined, o)", "authed.post(PATHS.reward(isoWeek, slot), { amount: 9 }, o)"), '양을 앱이 보내지'],
    ['보상 경로 틀림', S.API.replace("'/rewards/'", "'/reward/'"), 'rewards'],
    ['저장 메서드 틀림', S.API.replace("authed.put(PATHS.challenge(isoWeek)", "authed.post(PATHS.challenge(isoWeek)"), 'PUT'],
    ['프리미엄 갈래를 지움', S.API.replace("PREMIUM_REQUIRED: KIND.PREMIUM,", ""), 'premium'],
    ['모양 틀림을 통과시킴', S.API.replace("version === undefined || !today || !rewards", "version === undefined || !rewards"), '모양'],
    ['목표를 옛 칸만 남겨 읽음', S.API.replace("const goal = (g) => isObj(g) && typeof g.kind === 'string' ? g : null;", "const goal = (g) => isObj(g) && typeof g.kind === 'string' ? { kind: g.kind, hours: g.hours, app: g.app, label: g.label } : null;"), 'apps · all'],
    ['오늘 초 경로 틀림', S.API.replace("BASE + '/challenges/today/accruals'", "BASE + '/challenges/today/accrual'"), 'today/accruals'],
    ['오늘 초에 day 를 안 실음', S.API.replace("{ deltaSec, day }, o)", "{ deltaSec }, o)"), 'day'],
    ['오늘 초 하루 상한을 안 봄', S.API.replace("deltaSec > LIMITS.TODAY_DELTA_MAX", "false"), '86400'],
    ['모르는 오늘 초를 0 으로', S.API.replace("nat(d.todayFocusSec) === undefined ? null :", "nat(d.todayFocusSec) === undefined ? 0 :"), 'null'],
    ['받은 몫이 없어도 통과', S.API.replace("return (c && accepted !== undefined) ?", "return c ?"), 'acceptedSec'],
    ['endHour 를 안 읽음', S.API.replace("endHour: endHour === undefined ? null : endHour", "endHour: null"), 'endHour'],
    ['endHour 범위를 안 봄', S.API.replace("(Number.isInteger(v) && v >= 0 && v <= 23)", "(typeof v === 'number')"), '0~23'],
    ['하루 시작 경로 틀림', S.API.replace("BASE + '/day-start'", "BASE + '/daystart'"), 'day-start'],
    ['하루 시작을 PATCH 로', S.API.replace("authed.put(PATHS.dayStart, { hour }, o)", "authed.patch(PATHS.dayStart, { hour }, o)"), 'PUT'],
    ['쿨다운 날 수를 안 봄', S.API.replace("|| cooldownDays === undefined || !Number.isInteger(d.cooldownDays)", ""), 'cooldownDays'],
    ['적용 전 한쪽만 와도 통과', S.API.replace("|| (!pending && d.nextFrom != null)", ""), '둘 다'],
    ['하루 시작 답 모양을 안 봄', S.API.replace("return v ? { status: 'ok', dayStart: v } : failed(shapeError());", "return { status: 'ok', dayStart: v };"), 'SHAPE'],
    ['서버가 정할 칸을 본문에 실음', S.API.replace("    version,\n    weekdayGoal: g(o.weekdayGoal)", "    version, days: o.days,\n    weekdayGoal: g(o.weekdayGoal)"), '고치는 칸만'],
  ];
  for(const [name, src, what] of breaks){
    if(src === S.API){ chk(false, name + ' — 바꿀 글을 못 찾음'); continue; }
    quiet = true; qfail = 0;
    try{ await judge(Object.assign({}, S, { API: src })); }catch(_){ qfail++; }
    quiet = false;
    chk(qfail > 0, name + ' → 빨강(' + what + ')');
  }
  say('\n통과 ' + pass + ' · 실패 ' + fail);
  process.exit(fail ? 1 : 0);
}
runAll();
