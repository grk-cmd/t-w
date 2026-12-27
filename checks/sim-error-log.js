/* ═══ 🧯 sim-error-log.js — 오류 기록 파일(tw-error.log · error-log.js · error-report.js · 배선) ═══════════════
   [왜] 오류가 진단 기록에 섞이거나(에러코드 알림) 아예 안 남아(화면의 잡히지 않은 오류 · console.error) 제보로 받을 길이 없었다.
   ・1절: main 쪽 error-log.js — 한 줄 모양 · 홈 폴더 ~ · 줄바꿈 한 줄로 · 길이 상한 · 몰아치면 거르고 «n번 더» · 시간이 지나면 다시 · 14일 · 2MB 정리 · 쓰기 실패 삼킴
   ・2절: 화면 쪽 error-report.js — 잡히지 않은 오류 · 처리 안 된 Promise · console.error / warn(원래 출력은 그대로) · 에러코드 알림은 다시 안 보냄 · 같은 줄 10초 · 보내다 난 오류로 되돌아 들어오지 않음
   ・3절: main 은 uncaughtExceptionMonitor 로 적기만 한다 · IPC 는 메인 창이 보낸 오류만 · 렌더러가 보낼 수 있는 종류(ERROR · WARN · CODE)만 받는다 · 3-2절: 설치 목록(package.json files)
   ・4절: mutation test
   [실행] 러너 스테이징(평평한 폴더) 또는 checks/ 에서. */
'use strict';
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const pick = (names) => names.map((f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } }).find(Boolean) || null;
const DESK = path.join('..', 'apps', 'desktop');
const LOG = pick(['error-log.js', path.join(DESK, 'error-log.js')]);
const REP = pick(['error-report.js', 'shared/error-report.js', 'parts/shared/error-report.js', path.join(DESK, 'app/parts/shared/error-report.js')]);
const MAIN = pick(['main.js', path.join(DESK, 'main.js')]);
const PKG = pick(['package.json', path.join(DESK, 'package.json')]);
for(const [n, v] of [['error-log.js', LOG], ['error-report.js', REP], ['main.js', MAIN], ['package.json', PKG]]){
  if(!v){ say('  ? 원본 못 찾음 — ' + n); process.exit(2); }
}
const HM = pick(['home-mask.js', path.join(DESK, 'home-mask.js')]);
if(!HM){ say('  ? 원본 못 찾음 — home-mask.js'); process.exit(2); }
const loadPlain = (src) => { const m = { exports: {} }; new Function('module', 'require', src)(m, require); return m.exports; };
let HMOD = loadPlain(HM);
const req = (m) => (m === './home-mask' ? HMOD : require(m));   // 모듈이 부르는 이웃 파일 — mutation test 에서 바꿔 끼운다
const load = (src) => { const m = { exports: {} }; new Function('module', 'require', src)(m, req); return m.exports; };

/* 가짜 파일 — 읽기 · 쓰기 · 덧붙이기 · 크기 · 이름 바꾸기(reads = 통째로 읽은 횟수) */
function fakeFs(opt){
  const files = {};
  const io = { files, reads: 0, writeFail: false, unlinkFail: false,
    existsSync: (f) => f in files,
    statSync: (f) => ({ size: Buffer.byteLength(files[f] || '') }),
    unlinkSync: (f) => { if(io.unlinkFail) throw new Error('EBUSY'); delete files[f]; },
    readFileSync: (f) => { io.reads++; if(!(f in files)) throw new Error('ENOENT'); return files[f]; },
    writeFileSync: (f, s) => { if(io.writeFail){ files[f] = s.slice(0, s.length >> 1); throw new Error('ENOSPC'); } files[f] = s; },
    renameSync: (a, b) => { files[b] = files[a]; delete files[a]; },
    appendFileSync: (f, s) => { if(opt && opt.fail) throw new Error('EACCES'); files[f] = (files[f] || '') + s; },
  };
  return io;
}
const HOME = 'C:\\Users\\홍길동';
function behaveLog(src){
  const M = load(src), r = {};
  let t = Date.UTC(2026, 10, 10, 1, 2, 3);
  const F = fakeFs(), f = path.join('/ud', M.FILE);
  const L = M.createErrorLog({ fs: F, path, dir: () => '/ud', version: '0.13.0', home: HOME, now: () => t });
  const e = new Error('boom'); e.stack = 'Error: boom ' + HOME + '\\x.js\n  at a (b.js:1)';
  L.write('ERROR', '렌더러 app.js:10', e);
  const line = (F.files[f] || '').split('\n')[0];
  r.shape = /^\[2026-11-10T01:02:03\.000Z\] \[앱 0\.13\.0\] \[ERROR\] 렌더러 app\.js:10 · Error: boom ~\\x\.js ⏎ at a \(b\.js:1\)$/.test(line);
  r.home = !line.includes('홍길동');
  L.write('BOGUS', 'x', 'y'); r.kind = /\[ERROR\] x · y/.test(F.files[f]);
  L.write('WARN', 'w', 'x'.repeat(5000)); r.max = F.files[f].split('\n').every((l) => l.length < M.MSG_MAX + 120);
  for(let i = 0; i < 10; i++) L.write('WARN', 'spam', '같은 경고');
  r.storm = (F.files[f].match(/같은 경고/g) || []).length === M.REPEAT_MAX;
  t += M.REPEAT_WINDOW_MS + 1; L.write('WARN', 'spam', '같은 경고');
  r.more = /같은 경고 \(같은 오류 7번 더 — 적지 않음\)/.test(F.files[f]);
  const F3 = fakeFs(), f3 = path.join('/ud', M.FILE); let t3 = 0;
  const L3 = M.createErrorLog({ fs: F3, path, dir: '/ud', version: '1', now: () => t3 });
  for(let i = 0; i < M.MINUTE_MAX + 10; i++) L3.write('WARN', 'x', '좌표 ' + i);   // 매번 글이 다른 경고
  const n3 = F3.files[f3].split('\n').filter(Boolean).length;
  t3 += 61000; L3.write('WARN', 'x', '다음');
  r.minute = n3 === M.MINUTE_MAX && /다음 \(1분 상한으로 10줄 건너뜀\)$/.test(F3.files[f3].trim());
  const L2 = M.createErrorLog({ fs: fakeFs({ fail: true }), path, dir: '/ud', version: '1', now: () => 0 });
  try{ r.swallow = L2.write('ERROR', 'a', 'b') === false; }catch(_){ r.swallow = false; }
  return r;
}
/* 오래된 줄 정리 — 14일 · 2MB */
function behaveKeep(src){
  const M = load(src), r = {}, DAY = 86400000, T0 = Date.UTC(2026, 11, 20);
  const f = path.join('/ud', M.FILE), ln = (at, s) => '[' + new Date(at).toISOString() + '] [앱 1] [WARN] x · ' + s;
  const mk = (cur, old) => {
    const F = fakeFs(), c = { t: T0 };
    if(cur != null) F.files[f] = cur;
    if(old != null) F.files[f + '.1'] = old;
    return { F, c, L: M.createErrorLog({ fs: F, path, dir: '/ud', version: '1', now: () => c.t }), body: () => F.files[f].split('\n').filter(Boolean) };
  };
  r.limit = M.KEEP_MS === 14 * DAY && M.MAX_BYTES === 2 * 1024 * 1024;
  /* 날짜 경계 — 딱 14일은 남고 1ms 더 지난 줄은 지운다 */
  const a = mk([ln(T0 - 14 * DAY - 1, '지남'), ln(T0 - 14 * DAY, '경계'), ln(T0 - DAY, '어제')].join('\n') + '\n');
  a.L.write('ERROR', 'a', '새 줄');
  r.days = a.body().length === 3 && /경계/.test(a.body()[0]) && /어제/.test(a.body()[1]) && /새 줄/.test(a.body()[2]);
  /* 옛 판의 .1 은 앞에 이어 붙이고 지운다 */
  const b = mk(ln(T0 - DAY, '둘째') + '\n', ln(T0 - 2 * DAY, '첫째') + '\n' + ln(T0 - 30 * DAY, '아주 옛') + '\n');
  b.L.write('ERROR', 'a', '셋째');
  r.old = !(f + '.1' in b.F.files) && b.body().map((l) => l.split(' · ')[1]).join() === '첫째,둘째,셋째';
  /* 합친 뒤 .1 지우기만 실패 — 다음 정리(앱을 다시 켠 것 포함)에서 같은 줄이 또 붙지 않는다 */
  const g = mk(ln(T0 - DAY, '둘째') + '\n', ln(T0 - 2 * DAY, '첫째') + '\n'); g.F.unlinkFail = true;
  g.L.write('ERROR', 'a', '셋째'); g.F.unlinkFail = false;
  M.createErrorLog({ fs: g.F, path, dir: '/ud', version: '1', now: () => T0 + 1000 }).write('ERROR', 'a', '넷째');
  r.twice = !(f + '.1' in g.F.files) && g.body().map((l) => l.split(' · ')[1]).join() === '첫째,둘째,셋째,넷째';
  /* 켜고 처음 적을 때 한 번 · 하루가 지나면 다시(며칠 켜 둔 PC) */
  const n1 = b.F.reads; b.c.t += DAY - 1; b.L.write('ERROR', 'a', '넷째'); const n2 = b.F.reads;
  b.c.t += 14 * DAY; b.L.write('ERROR', 'a', '다섯째');
  r.daily = n1 === n2 && b.F.reads > n2 && b.body().map((l) => l.split(' · ')[1]).join() === '넷째,다섯째';
  /* 크기 — 한글(3바이트)로 상한을 넘기면 오래된 줄부터, 줄이 잘리지 않게. 줄인 뒤 바로 다시 정리하지 않는다 */
  const big = []; for(let i = 0; Buffer.byteLength('가'.repeat(200)) * i <= M.MAX_BYTES; i++) big.push(ln(T0 - DAY + i, i + '번 ' + '가'.repeat(200)));
  const c = mk(null); c.L.write('ERROR', 'a', '켬'); c.F.files[f] = big.join('\n') + '\n';
  c.c.t += 1000; c.L.write('ERROR', 'a', '마지막');
  const cs = Buffer.byteLength(c.F.files[f]), cb = c.body(), rd = c.F.reads;
  for(let i = 0; i < 20; i++){ c.c.t += 1000; c.L.write('ERROR', 'a', '그다음 ' + i + ' ' + '가'.repeat(300)); }
  r.size = cs <= M.TRIM_BYTES + 200 && cs > M.TRIM_BYTES - 2000 && /마지막/.test(cb[cb.length - 1]) && cb[cb.length - 2] === big[big.length - 1] && cb.every((l) => l.startsWith('[2026-'));
  r.once = c.F.reads === rd;
  /* 정리에 실패해도 적기는 되고 원래 줄은 그대로 · 10분 뒤에야 다시 해 본다 */
  const d = mk(ln(T0 - 20 * DAY, '지남') + '\n'); d.F.writeFail = true;
  const w1 = d.L.write('ERROR', 'a', '하나'), k1 = d.body().length, q1 = d.F.reads;
  d.c.t += M.PRUNE_RETRY_MS - 1; d.L.write('ERROR', 'a', '둘'); const q2 = d.F.reads;
  d.F.writeFail = false; d.c.t += 1; d.L.write('ERROR', 'a', '셋');
  r.fail = w1 === true && k1 === 2 && q1 === q2 && d.body().map((l) => l.split(' · ')[1]).join() === '하나,둘,셋';
  /* 시각을 못 읽는 줄은 앞줄을 따른다 */
  const e = mk([ln(T0 - 20 * DAY, '지남'), '지난 줄에 딸린 글', ln(T0 - DAY, '어제'), '어제 줄에 딸린 글'].join('\n') + '\n');
  e.L.write('ERROR', 'a', '새 줄');
  r.follow = e.body().length === 3 && e.body()[1] === '어제 줄에 딸린 글';
  return r;
}
/* 진짜 파일로 한 번 — 임시 파일이 남지 않고 .1 이 합쳐진다 */
function realKeep(src){
  const M = load(src), dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'tw-errlog-')), f = path.join(dir, M.FILE);
  try{
    const now = Date.now(), ln = (at, s) => '[' + new Date(at).toISOString() + '] [앱 1] [WARN] x · ' + s + '\n';
    fs.writeFileSync(f + '.1', ln(now - 40 * 86400000, '지남') + ln(now - 3 * 86400000, '사흘 전'));
    fs.writeFileSync(f, ln(now - 86400000, '어제'));
    M.createErrorLog({ fs, path, dir, version: '1' }).write('ERROR', 'a', '지금');
    return fs.readdirSync(dir).join() === M.FILE && fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => l.split(' · ')[1]).join() === '사흘 전,어제,지금';
  }finally{ fs.rmSync(dir, { recursive: true, force: true }); }
}
/* 가짜 창 — addEventListener · console */
function fakeWin(){
  const ev = {}, out = [];
  const con = { error: (...a) => out.push(['error', a]), warn: (...a) => out.push(['warn', a]), log(){} };
  return { ev, out, console: con, addEventListener: (k, f) => { ev[k] = f; } };
}
function behaveRep(src){
  const M = load(src), r = {};
  let t = 0; const sent = [];
  const w = fakeWin();
  r.installed = M.install(w, (p) => sent.push(p), () => t) === true && M.install(w, () => {}) === false;
  w.ev.error({ filename: 'file:///C:/app/parts/app.js', lineno: 12, error: new TypeError('x is undefined') });
  r.err = sent[0] && sent[0].kind === 'ERROR' && sent[0].src === 'app.js:12' && /TypeError: x is undefined/.test(sent[0].msg);
  w.ev.unhandledrejection({ reason: new Error('거절') });
  r.rej = sent[1] && sent[1].src === '처리 안 된 Promise' && /거절/.test(sent[1].msg);
  w.console.error('[파츠] 실패', { a: 1 });
  r.con = sent[2] && sent[2].kind === 'ERROR' && sent[2].src === 'console.error' && sent[2].msg === '[파츠] 실패 {"a":1}' && w.out.length === 1;
  w.console.warn('[오류] E-FR-01', 'x');
  r.code = sent.length === 3 && w.out.length === 2;                 // 에러코드 알림이 찍는 경고는 다시 안 보낸다(원래 출력은 된다)
  w.console.warn('매 프레임 경고'); w.console.warn('매 프레임 경고');
  const n1 = sent.length; t += M.SAME_MS + 1; w.console.warn('매 프레임 경고');
  r.same = n1 === 4 && sent.length === 5;
  const w2 = fakeWin(); let calls = 0;
  M.install(w2, () => { calls++; w2.console.error('보내다 난 오류'); }, () => 0);
  w2.console.error('처음');
  r.loop = calls === 1;
  return r;
}

/* 사용자 이름 가리기 — 화면 쪽 스택(빗금 반대 · 한글 퍼센트) · 대소문자 · 맥 · 리눅스 */
function behaveMask(hmSrc){
  const { maskHome } = loadPlain(hmSrc), r = {};
  const enc = encodeURI('홍길동');
  const lines = [
    maskHome('at file:///C:/Users/' + enc + '/AppData/Local/Programs/together-working/resources/app.asar/app/parts/app.js:12:3', HOME),
    maskHome('at C:\\Users\\홍길동\\AppData\\x.js', HOME),
    maskHome('c:\\users\\홍길동\\appdata', HOME),
    maskHome('file:///C:/Users/john/AppData/x.js', 'C:\\Users\\john'),
    maskHome('file:///Users/%EA%B9%80/Library/x.js', '/Users/김'),
    maskHome('/home/kim/.config/x', '/home/kim'),
    maskHome('C:/Users/other/x — 다른 사람 폴더', HOME),
  ];
  r.none = lines.every((l) => !/홍길동|john|kim|김|other/i.test(l) && !l.includes(enc) && !l.includes('%EA%B9%80'));
  r.keep = /app\.asar\/app\/parts\/app\.js:12:3$/.test(lines[0]) && /~/.test(lines[0]);
  r.empty = maskHome(null, '') === '' && maskHome('그냥 글', '') === '그냥 글';
  /* 사용자 폴더가 아닌 경로는 그대로 — Firebase 경고의 /users/<uid> · 주소 안의 /home · /users */
  const keep = ['set at /users/AbC123uid/profile failed: permission_denied', 'https://together-working.com/home/page', 'GET https://api.github.com/users/grk-cmd failed'];
  r.notPath = keep.every((l) => maskHome(l, HOME) === l);
  /* 내 홈 글자 바꾸기만 막을 수 있는 길 — 이름에 빈칸(폴더 칸 모양은 빈칸에서 끊긴다) */
  const SP = 'C:\\Users\\홍 길동';
  const sp = [
    maskHome('at C:\\Users\\홍 길동\\x.js', SP),
    maskHome('file:///C:/Users/' + encodeURI('홍 길동') + '/x.js', SP),
    maskHome('c:\\users\\홍 길동\\x', SP),
    maskHome('{"p":"C:\\\\Users\\\\홍 길동\\\\a"}', SP),
  ];
  r.space = sp.every((l) => !l.includes('길동') && !l.includes(encodeURI('길동')));
  r.unc = maskHome('\\\\server\\Users\\kim\\x', '') === '~\\x';
  r.otherLower = !/other/.test(maskHome('c:\\users\\other\\x', HOME));
  r.prefix = maskHome('C:\\Users\\홍길동2\\x', HOME) === '~\\x';
  r.fileMac = maskHome('file:///Users/%EA%B9%80/x', '') === 'file://~/x';   // file: 의 «e:» 를 드라이브로 보지 않는다
  return r;
}

say('── 0. 사용자 이름 가리기(home-mask.js — error-log · update-diag 공용)');
const h = behaveMask(HM);
chk(h.none, '★ 화면 쪽 스택(file:/// · 빗금 반대 · 한글 퍼센트) · 대소문자 · 맥 · 리눅스 · 다른 사용자 폴더 — 이름이 안 남는다');
chk(h.keep, '  이름 뒤 경로(파일 · 줄)는 남긴다');
chk(h.empty, '  빈 값 · 홈 없음');
chk(h.notPath, '★ 사용자 폴더가 아닌 경로는 그대로 — Firebase /users/<uid> 경고 · 주소 안의 /home · /users(«어느 경로가 막혔나» 를 남긴다)');
chk(h.fileMac, '  file:/// 맥 경로 — «file:» 를 드라이브 글자로 안 본다');
chk(h.space, '★ 이름에 빈칸이 있는 내 홈 — 원래 · file:/// 퍼센트 · 소문자 · JSON 두 겹 모양 모두 이름이 안 남는다');
chk(h.unc && h.otherLower, '  네트워크 경로(\\\\서버\\Users\\이름) · 다른 사용자의 소문자 경로도 가린다');
chk(h.prefix, '  이름 앞부분이 같은 다른 폴더(홍길동2)는 내 홈으로 잘리지 않고 폴더째 가린다');

say('── 1. main 쪽 error-log.js');
const a = behaveLog(LOG);
chk(a.shape, '★ 한 줄 모양 — [시각] [앱 판] [종류] 출처 · 내용 (줄바꿈은 ⏎)');
chk(a.home, '★ 홈 폴더(사용자 이름)를 ~ 로');
chk(a.kind, '  모르는 종류는 ERROR');
chk(a.max, '  한 줄 길이 상한');
chk(a.storm, '★ 같은 오류가 몰아치면 10분 안에 3번까지만');
chk(a.more, '  10분이 지나 다시 적을 때 «같은 오류 n번 더» 를 붙인다');
chk(a.swallow, '  쓰기 실패는 삼킨다(앱이 멈추지 않게)');
chk(a.minute, '★ 매번 글이 다른 경고가 몰아쳐도 1분에 120줄까지 · 다음에 «n줄 건너뜀»');

say('── 1-2. 오래된 줄 정리(14일 · 2MB)');
const kp = behaveKeep(LOG);
chk(kp.limit, '  보관 기간 14일 · 상한 2MB');
chk(kp.days, '★ 최근 14일 줄은 남고 지난 줄은 지운다(경계 1ms)');
chk(kp.old, '★ 옛 판이 남긴 .1 을 시간 차례로 이어 붙이고 지운다');
chk(kp.twice, '★ .1 지우기만 실패해도 다음 정리에서 같은 줄이 두 번 붙지 않는다');
chk(kp.daily, '  켜고 처음 적을 때 한 번 · 켜 둔 채 하루가 지나면 다시 정리');
chk(kp.size, '★ 2MB 를 넘으면 오래된 줄부터 · 줄이 중간에 잘리지 않고 최근 줄이 남는다');
chk(kp.once, '  줄인 뒤 이어지는 스무 줄에서 다시 정리하지 않는다');
chk(kp.fail, '★ 정리에 실패해도 적기는 된다 · 원래 줄은 그대로 · 10분 뒤 다시');
chk(kp.follow, '  시각을 못 읽는 줄은 앞줄을 따른다');
chk(realKeep(LOG), '  진짜 파일 — .1 · 임시 파일이 남지 않는다');

say('── 2. 화면 쪽 error-report.js');
const b = behaveRep(REP);
chk(b.installed, '  창 하나에 한 번만 건다');
chk(b.err, '★ 잡히지 않은 오류 — 파일:줄 · 스택');
chk(b.rej, '★ 처리 안 된 Promise 거절');
chk(b.con, '★ console.error — 원래 출력은 그대로 · 인자는 한 줄로');
chk(b.code, '  에러코드 알림이 찍는 console.warn(«[오류] E-…») 은 다시 보내지 않는다');
chk(b.same, '  같은 줄은 10초 안에 한 번만 보낸다');
chk(b.loop, '  보내다 난 오류가 되돌아 들어오지 않는다');

say('── 3. main 오류 기록 · IPC');
const mainOk = (m) => /const _errorLog = createErrorLog\(\{ fs, path, dir: \(\) => app\.getPath\('userData'\), version: app\.getVersion\(\), home: require\('os'\)\.homedir\(\) \}\);/.test(m)
  && /process\.on\('uncaughtExceptionMonitor', \(err, origin\) => \{ _errorLog\.write\('CRASH', 'main ' \+ origin, err\); \}\);/.test(m)
  && !/process\.on\('uncaughtException',/.test(m);
chk(mainOk(MAIN), "★ main — 오류 기록을 만들고 uncaughtExceptionMonitor 로 적기만 한다(원래 처리는 그대로 · uncaughtException 을 새로 안 건다)");
const ipcOk = (m) => /const RENDERER_ERROR_KINDS = \['ERROR', 'WARN', 'CODE'\];/.test(m)
  && /ipcMain\.on\('companion:errorLog', \(e, p\) => \{\n\s*if\(!mainWindow \|\| mainWindow\.isDestroyed\(\) \|\| e\.sender !== mainWindow\.webContents\) return;\n\s*if\(!p \|\| typeof p !== 'object' \|\| !RENDERER_ERROR_KINDS\.includes\(p\.kind\)\) return;/.test(m);
chk(ipcOk(MAIN), '★ IPC — 메인 창이 보낸 것만 · 렌더러가 보낼 수 있는 종류(ERROR · WARN · CODE)만(CRASH 는 main 만)');
say('── 3-2. 설치 목록');
chk(/"error-log\.js"/.test(PKG) && /"home-mask\.js"/.test(PKG), '설치 목록(package.json files)에 error-log.js · home-mask.js — 빠지면 설치본이 켜지지 않는다');

say('── 4. mutation test');
chk(!behaveLog(LOG.replace('s = maskHome(s, home);', '')).home, '홈 가리기를 빼면 위 1절 «~» 가 빨강');
chk(!behaveMask(HM.replace("  for(const f of forms(home)) out = out.replace(new RegExp(esc(f) + AFTER, 'gi'), '~');\n", '').replace("return out.replace(WIN_USER_RE, '~').replace(POSIX_USER_RE, '~');", 'return out;')).none, '퍼센트 · 빗금 모양 가리기를 빼면 위 0절 ★ 가 빨강');
chk(!behaveMask(HM.replace("  for(const f of forms(home)) out = out.replace(new RegExp(esc(f) + AFTER, 'gi'), '~');\n", '')).space, '내 홈 글자 바꾸기만 빼면 위 «빈칸 이름» 이 빨강');
chk(!behaveMask(HM.replace("'(?:' + DRIVE + '|' + UNC + ')", "'(?:' + DRIVE + ')")).unc, '네트워크 경로 갈래를 빼면 위 0절이 빨강');
chk(!behaveMask(HM.replace("+ SEG, 'gi');", "+ SEG, 'g');")).otherLower, 'Windows 모양을 대소문자 그대로 보면 위 0절이 빨강');
chk(!behaveMask(HM.replace("new RegExp(esc(f) + AFTER, 'gi')", "new RegExp(esc(f), 'gi')")).prefix, '홈 글자 뒤 경계를 빼면 위 «홍길동2» 가 빨강');
chk(!behaveMask(HM.replace("'(?<![\\\\w.\\\\-])/(?:Users|home)/' + SEG, 'g'", "'/(?:Users|home)/' + SEG, 'gi'")).notPath, '맥 · 리눅스 모양을 대소문자 무시 · 앞 글자 조건 없이 보면 위 0절 «그대로» 가 빨강');
chk(!behaveLog(LOG.replace('if(r.n >= REPEAT_MAX){ r.skipped++; return false; }', '')).storm, '몰아칠 때 거르기를 빼면 위 1절 «3번까지만» 이 빨강');
chk(!behaveKeep(LOG.replace('t - at <= KEEP_MS', 'true')).days, '날짜로 안 지우면 위 1-2절 «14일» 이 빨강');
chk(!behaveKeep(LOG.replace("(last && !cur.includes(last) ? before + '\\n' : '') + cur", 'cur')).old, '옛 .1 을 안 읽으면 위 1-2절이 빨강');
chk(!behaveKeep(LOG.replace('last && !cur.includes(last)', 'last')).twice, '이미 합쳤는지 안 보면 위 1-2절 «두 번» 이 빨강');
chk(!behaveKeep(LOG.replace('nextDay = t + DAY_MS;', 'nextDay = Infinity;')).daily, '켤 때만 정리하면 위 1-2절 «하루» 가 빨강');
chk(!behaveKeep(LOG.replace('> MAX_BYTES ? TRIM_BYTES : MAX_BYTES', '> MAX_BYTES ? MAX_BYTES : MAX_BYTES')).once, '상한에 딱 맞춰 줄이면 위 1-2절이 빨강');
chk(!behaveKeep(LOG.replace("fs.writeFileSync(tmp, next, 'utf8'); fs.renameSync(tmp, f);", "fs.writeFileSync(f, next, 'utf8');")).fail, '임시 파일 없이 바로 쓰면(쓰다 실패하면 반만 남음) 위 1-2절이 빨강');
chk(!behaveKeep(LOG.replace('if(t < retryAt) return;', '')).fail, '실패 뒤 쉬지 않으면 위 1-2절이 빨강');
chk(!behaveRep(REP.replace("if(typeof args[0] === 'string' && args[0].indexOf(CODE_PREFIX) === 0) return;", '')).code, '에러코드 경고 건너뛰기를 빼면 위 2절이 빨강');
chk(!behaveRep(REP.replace('if(busy) return;', '')).loop, '되돌아 들어오기 막기를 빼면 위 2절이 빨강');
chk(!mainOk(MAIN.replace("process.on('uncaughtExceptionMonitor'", "process.on('uncaughtException'")), 'uncaughtException 을 걸면(원래 오류 창이 사라짐) 위 3절 ★ 가 빨강');
chk(!ipcOk(MAIN.replace("const RENDERER_ERROR_KINDS = ['ERROR', 'WARN', 'CODE'];", "const RENDERER_ERROR_KINDS = ['ERROR', 'WARN', 'CODE', 'CRASH'];")), '렌더러가 CRASH 를 보낼 수 있게 하면 위 3절이 빨강');

say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
