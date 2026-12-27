/* ═══ 🩺 sim-log-keep.js — 버그 제보 때의 기록 보관 · 싸기(log-keep.js · main IPC) ═══
   [왜] 제보자가 동의하면 올린 순간의 기록을 이 PC 에 두었다가 운영자가 요청할 때만 보낸다. 남의 계정 것을 보내거나 · 사용자 이름이 새거나 ·
     서버 상한을 넘겨 거절당하면 안 된다. 진짜 임시 폴더 · 진짜 zlib 로 굴린다.
   ・1절 보관 — 이름 가리기 · .1 이어 붙이기 · 계정마다 따로 · 최근 5건 · 30일 · 쓰다 만 폴더
   ・2절 싸기 — 압축 상한 · 최근 줄이 남음 · 기간(coversFrom · coversTo) · 직접 고른 파일
   ・3절 배선 — 설치 목록 · main IPC · preload    ・4절 mutation test
   [실행] 러너 스테이징(평평한 폴더) 또는 checks/ 에서. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const pick = (names) => names.map((f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } }).find(Boolean) || null;
const DESK = path.join('..', 'apps', 'desktop');
const src = {};
for(const f of ['log-keep.js', 'home-mask.js', 'main.js', 'preload.js', 'package.json']){
  src[f] = pick([f, path.join(DESK, f)]);
  if(!src[f]){ say('  ? 원본 못 찾음 — ' + f); process.exit(2); }
}
const loadWith = (code, req) => { const m = { exports: {} }; new Function('module', 'require', code)(m, req); return m.exports; };
const HM = loadWith(src['home-mask.js'], require);
const load = (code) => loadWith(code, (n) => (n === './home-mask' ? HM : require(n)));

const HOME = 'C:\\Users\\홍길동', T0 = Date.UTC(2026, 11, 27, 12), DAY = 86400000;
const ln = (at, s) => '[' + new Date(at).toISOString() + '] ' + s + '\n';
const un = (b) => zlib.gunzipSync(b).toString('utf8');
const threw = async (f) => { try{ await f(); return false; }catch(_){ return true; } };

async function run(code){
  const M = load(code), r = {};
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-logkeep-'));
  try{
    let t = T0;
    const K = M.createLogKeep({ fs: fs.promises, zlib, path, dir: () => dir, home: HOME, now: () => t });
    const D = path.join(dir, 'tw-mouse-diag.log'), E = path.join(dir, 'tw-error.log'), MAX = 512 * 1024;
    r.none = await K.keep('ME1', 'B-1227-9') === false && (await K.list('ME1')).length === 0;
    fs.writeFileSync(D + '.1', ln(T0 - 9000, '돌리기 전 ' + HOME + '\\a.exe'));
    fs.writeFileSync(D, ln(T0 - 5000, '돌린 뒤') + ln(T0 - 1000, '올리기 직전'));
    fs.writeFileSync(E, ln(T0 - 3 * DAY, '[ERROR] 사흘 전 file:///C:/Users/' + encodeURI('홍길동') + '/x.js'));
    const kept = await K.keep('ME1', 'B-1227-1');
    fs.writeFileSync(D, ln(T0 + 9000, '나중 줄'));   // 올린 뒤에 바뀌어도 보관본은 그대로
    t = T0 + DAY;
    const p = await K.pack('ME1', 'B-1227-1', MAX);
    const diag = p.find((x) => x.kind === 'diag'), err = p.find((x) => x.kind === 'error');
    r.keep = kept === true && p.length === 2 && /돌리기 전/.test(un(diag.bytes)) && /올리기 직전/.test(un(diag.bytes)) && !/나중 줄/.test(un(diag.bytes));
    r.mask = p.every((x) => !un(x.bytes).includes('홍길동') && !un(x.bytes).includes(encodeURI('홍길동')))
      && !fs.readdirSync(path.join(dir, M.ROOT), { recursive: true }).some((f) => String(f).endsWith('.gz') && un(fs.readFileSync(path.join(dir, M.ROOT, String(f)))).includes('홍길동'));
    r.covers = diag.coversFrom === new Date(T0 - 9000).toISOString() && diag.coversTo === new Date(T0 - 1000).toISOString() && err.coversFrom === err.coversTo;
    r.owner = (await K.pack('ME2', 'B-1227-1', MAX)).length === 0 && (await K.list('ME2')).length === 0;
    r.path = await threw(() => K.keep('../x', 'B-1')) && await threw(() => K.keep('ME1', '../../x')) && await threw(() => K.drop('ME1', 'a/b')) && await threw(() => K.list(''));
    /* 최근 5건 · 30일 · 쓰다 만 폴더 */
    for(let i = 2; i <= 7; i++){ t += 1000; await K.keep('ME1', 'B-1227-' + i); }
    fs.mkdirSync(path.join(dir, M.ROOT, 'ME1', 'tmp_123'), { recursive: true });
    const five = (await K.list('ME1')).map((x) => x.number).join();
    r.five = five === 'B-1227-7,B-1227-6,B-1227-5,B-1227-4,B-1227-3' && fs.readdirSync(path.join(dir, M.ROOT, 'ME1')).length === 5;
    await K.drop('ME1', 'B-1227-5');
    r.drop = (await K.list('ME1')).length === 4 && (await K.pack('ME1', 'B-1227-5', MAX)).length === 0;
    const last = t; await K.keep('ME2', 'B-1227-1'); t = last + 30 * DAY; const edge = (await K.list('ME1')).length; t += 1;
    r.days = edge === 1 && (await K.list('ME1')).length === 0 && fs.readdirSync(path.join(dir, M.ROOT, 'ME1')).length === 0;
    r.others = fs.readdirSync(path.join(dir, M.ROOT, 'ME2')).length === 0;
    /* 압축이 잘 안 되는 글로 상한을 넘긴다 */
    t = T0; let big = '', x = 7;
    for(let i = 0; Buffer.byteLength(big) < 1200 * 1024; i++){ let s = ''; for(let j = 0; j < 60; j++){ x = (x * 48271) % 2147483647; s += String.fromCharCode(0xAC00 + x % 11000); } big += ln(T0 - 1e7 + i, i + ' ' + s); }
    const small = 100 * 1024, q = await K.packText(big, small), body = un(q.bytes), lines = big.trimEnd().split('\n'), got = body.trimEnd().split('\n');
    r.fit = q.bytes.length <= small && q.bytes.length > small * 0.5 && got[got.length - 1] === lines[lines.length - 1] && lines.includes(got[0]);
    r.fitCovers = q.coversFrom === /\[(.*?)\]/.exec(got[0])[1] && q.coversTo === /\[(.*?)\]/.exec(got[got.length - 1])[1];
    r.text = !un((await K.packText(ln(T0, HOME + '\\a'), small)).bytes).includes('홍길동') && await K.packText('시각이 없는 글\n', small) === null && await K.packText('', small) === null;
    const c = await K.packText(ln(T0 + 5000, '시계를 되돌리기 전') + ln(T0 - 5000, '되돌린 뒤'), small);
    r.clock = c.coversFrom === new Date(T0 - 5000).toISOString() && c.coversTo === new Date(T0).toISOString();
    const raw = un((await K.packText(ln(T0 - 9, '맨 처음') + ('[' + new Date(T0).toISOString() + '] ' + 'a'.repeat(1000) + '\n').repeat(3000), MAX)).bytes);
    r.raw = Buffer.byteLength(raw) <= 2 * 1024 * 1024 && !/맨 처음/.test(raw);
  }finally{ fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}
const ipcOk = (m) => {
  const a = m.indexOf("ipcMain.handle('companion:bugLogs'"), b = m.slice(a, a + 600);
  return a > 0 && /e\.sender !== mainWindow\.webContents\) throw/.test(b) && /hasOwnProperty\.call\(LOG_KEEP_OPS, op\)/.test(b);
};
const broke = async (a, b, key) => {
  const code = src['log-keep.js'];
  if(code.split(a).length !== 2) return false;
  let r; try{ r = await run(code.replace(a, () => b)); }catch(_){ return true; }
  return !r[key];
};
(async () => {
  const r = await run(src['log-keep.js']);
  say('── 1. 보관');
  chk(r.keep, '★ 올린 순간의 기록 — 막 돌려 쓴 .1 까지 앞에 붙이고, 그 뒤에 바뀐 파일은 섞이지 않는다');
  chk(r.mask, '★ PC 사용자 이름은 보관하기 전에 가린다(원래 모양 · file:/// 퍼센트)');
  chk(r.owner, '★ 다른 계정으로는 보이지도 싸지도 않는다');
  chk(r.path, '★ 경로 글자가 섞인 코드 · 번호는 던진다');
  chk(r.none, '  기록 파일이 없으면 false · 남는 폴더 없음');
  chk(r.five, '  최근 5건만 · 쓰다 만 폴더는 지운다');
  chk(r.drop, '  지우면 그 글 것만 사라진다');
  chk(r.days, '  30일까지(경계 1ms)');
  chk(r.others, '★ 로그인하지 않은 다른 계정의 지난 보관본도 지운다');
  say('── 2. 싸기');
  chk(r.fit, '★ 압축한 크기가 상한 안 · 오래된 줄부터 잘라 마지막 줄이 남는다 · 줄이 중간에 잘리지 않는다');
  chk(r.covers && r.fitCovers, '★ 기간은 자른 뒤 남은 줄의 처음 · 마지막 시각');
  chk(r.text, '  직접 고른 파일 — 이름을 가리고, 시각이 있는 줄이 없으면 null');
  chk(r.clock, '  PC 시계를 되돌렸어도 처음 ≤ 끝 ≤ 지금');
  chk(r.raw, '  푼 크기 2MB 까지');
  say('── 3. 배선');
  chk(/"log-keep\.js"/.test(src['package.json']), '★ 설치 목록(package.json files) — 빠지면 설치본이 켜지지 않는다');
  chk(ipcOk(src['main.js']), '★ main IPC — 메인 창이 보낸 것만 · 표에 있는 일만');
  chk(/bugLogs\(op, a\) \{\n\s*return ipcRenderer\.invoke\('companion:bugLogs', String\(op\), a\);/.test(src['preload.js']), '  preload 통로');
  say('── 4. mutation test');
  const cases = [
    ['const t = maskHome(tailLines(text, RAW_MAX), o.home);', 'const t = tailLines(text, RAW_MAX);', 'mask', '보관 때 이름을 안 가림'],
    ['fit(maskHome(tailLines(String(text), RAW_MAX), o.home), maxBytes)', 'fit(String(text), maxBytes)', 'text', '고른 파일의 이름을 안 가림'],
    ["path.join(o.dir(), ROOT, owner)", "path.join(o.dir(), ROOT, 'x')", 'owner', '계정마다 나누지 않음'],
    ["['tw-mouse-diag.log.1', 'tw-mouse-diag.log']", "['tw-mouse-diag.log']", 'keep', '.1 을 안 붙임'],
    ['bytes.length <= maxBytes', 'true', 'fit', '상한을 안 봄'],
    ['.slice(0, KEEP_MAX)', '', 'five', '5건 상한을 뺌'],
    ['now() - x.at <= KEEP_MS', 'true', 'days', '30일을 안 봄'],
    ['if(x !== owner && OWNER_RE.test(x)) await entries(x);', ';', 'others', '다른 계정 것을 청소하지 않음'],
    ['new Date(Math.min(to, now))', 'new Date(to)', 'clock', '미래 시각을 그대로 둠'],
  ];
  const got = await Promise.all(cases.map(([a, b, k]) => broke(a, b, k)));
  cases.forEach((c, i) => chk(got[i], c[3] + ' → 빨강'));
  chk(!ipcOk(src['main.js'].replace("throw new Error('메인 창만 부를 수 있어요');", 'return null;')), 'IPC 가 다른 창을 막지 않음 → 빨강');
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
