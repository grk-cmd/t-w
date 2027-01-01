/* ═══ 🩺 sim-bug-logs.js — 버그 제보 진단 기록 — 보관한 것을 요청받으면 자동으로(support/bug-logs.js) · 파일 고르기(support/bug-log-ui.js) ═══
   [왜] 개인정보라 «동의하고 · 요청받은» 글에만 보내야 한다. 두 신호가 겹치거나 계정이 바뀌는 사이에 두 번 · 남의 글로 가면 안 된다.
   ・1절 보내는 조건 · 지우는 조건(모르면 아무것도 안 함) ・2절 겹침 · 실패 · 계정 바뀜 ・3절 그만두기 · 보관 ・4절 파일 고르기 ・5절 연결 ・6절 mutation test
   게시판에 끼운 모습은 sim-bug-board.js · 보관함(main)은 sim-log-keep.js. [실행] 러너 스테이징(평면)에서. */
'use strict';
const fs = require('fs'), vm = require('vm');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f, d) => [f, 'parts/' + d + '/' + f, 'app/parts/' + d + '/' + f, 'apps/desktop/app/parts/' + d + '/' + f, 'apps/desktop/app/' + f, 'apps/desktop/app/parts/' + f].filter((p) => fs.existsSync(p)).map((p) => fs.readFileSync(p, 'utf8'))[0];
const SRC = { L: read('bug-logs.js', 'support'), U: read('bug-log-ui.js', 'support'), B: read('bug-board.js', 'support'), S: read('safe-html.js', 'shared'), F: read('server-features.js', 'shared'), H: read('desk-companion-prototype.html', ''), A: read('app.js', '') };
for(const k of Object.keys(SRC)) if(!SRC[k]){ say('  ? 원본 못 찾음 — ' + k); process.exit(2); }
const load = (src) => { const m = { exports: {} }; new Function('module', 'window', src)(m, undefined); return m.exports; };
const lib = load(SRC.B), SH = load(SRC.S), SF = load(SRC.F);
const flush = async (n = 30) => { for(let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
const defer = () => { let res, rej; const p = new Promise((a, b) => { res = a; rej = b; }); return { p, res, rej }; };
const post = (o) => Object.assign({ mine: true, status: 'checking', canLog: true, logMax: 500, logsConsent: true }, o || {});

const soon = () => Object.assign(new Error('10초'), { k: 'soon' });
function boot(src, o){
  const X = Object.assign({ disk: { A: ['B-1'] }, post: post(), log: [], toasts: [], notes: [], failed: [], sent: [], clock: 1e9, lastReply: 0 }, o || {});
  const step = async (k, a, v) => { X.log.push([k].concat(a)); if(X.wait && X.wait[k]) await X.wait[k]; if(X.err && X.err[k]) throw X.err[k]; return v; };
  const store = async (op, a) => { await step(op, [a.owner, a.number]); const d = X.disk[a.owner] || (X.disk[a.owner] = []);
    if(op === 'list') return d.map((number) => ({ number, at: 1 }));
    if(op === 'drop'){ X.disk[a.owner] = d.filter((n) => n !== a.number); return undefined; }
    if(op === 'keep'){ if(X.noLogs) return false; d.unshift(a.number); X.disk[a.owner] = d.slice(0, 5); return true; }
    if(op === 'pack'){ X.max = a.maxBytes; return X.empty ? [] : [{ kind: 'diag', bytes: [1] }, { kind: 'error', bytes: [2] }]; }
    throw new Error('모르는 일 ' + op); };
  const api = { KIND: { MISSING: 'missing', PRIVATE: 'private' }, failOf: (e) => ({ kind: e.k || 'common' }),
    detail: (n) => step('detail', [n]).then(() => X.post), uploadLog: (n, p) => step('up', [n, p.kind], 'id-' + p.kind),
    revokeLogs: (n) => step('revoke', [n]), isTooSoon: (e) => e.k === 'soon',
    sendLogs: (n, a) => step('send', [n, a.text, a.logIds.join()]).then(() => {
      if(X.clock - X.lastReply < 10000) throw soon();   // 서버의 답글 간격
      X.lastReply = X.clock; if(!X.open) X.post = Object.assign({}, X.post, { canLog: false }); }) };
  const L = load(src).createBugLogs({ api, wait: (ms) => step('wait', [ms]).then(() => { X.clock += ms; }), store, lib, toast: (m) => X.toasts.push(m), keepFailed: (e) => X.failed.push(e), note: (m) => X.notes.push(m) });
  L.onSent((n) => X.sent.push(n));
  const n = (k) => X.log.filter((c) => c[0] === k).length;
  return { L, X, n };
}
async function run(src){
  const r = {};
  { const { L, X, n } = boot(src); await L.start('A'); await flush();
    r.send = n('detail') === 1 && X.max === 500 && X.log.filter((c) => c[0] === 'up').map((c) => c[2]).join() === 'diag,error'
      && JSON.stringify(X.log.find((c) => c[0] === 'send')) === JSON.stringify(['send', 'B-1', '(자동) 운영자가 요청해서 진단 기록을 보냈습니다.', 'id-diag,id-error'])
      && X.disk.A.length === 0 && !L.has('B-1') && X.toasts.join() === '버그제보에 진단 기록을 보냈어요' && X.sent.join() === 'B-1';
    await L.checkOne('B-1'); await L.checkAll(); r.quiet = n('detail') === 1; }
  { const got = [];
    for(const o of [{ canLog: false }, { logsConsent: null }]){ const { L, X, n } = boot(src, { post: post(o) }); await L.start('A'); got.push(n('up') === 0 && n('send') === 0 && n('drop') === 0 && X.disk.A.length === 1); }
    r.hold = got.every(Boolean); }
  { const got = [];
    for(const o of [{ logsConsent: false }, { status: 'fixed' }, { status: 'norepro' }, { mine: false }]){ const { L, X, n } = boot(src, { post: post(o) }); await L.start('A'); got.push(n('up') === 0 && n('send') === 0 && X.disk.A.length === 0 && X.toasts.length === 0); }
    for(const k of ['missing', 'private']){ const { L, X } = boot(src, { err: { detail: { k } } }); await L.start('A'); got.push(X.disk.A.length === 0); }
    r.drop = got.every(Boolean); }
  { const { L, X } = boot(src, { empty: true }); await L.start('A'); r.empty = X.disk.A.length === 0 && !X.log.some((c) => c[0] === 'send') && X.notes.length === 1; }
  { const { L, n } = boot(src, { disk: {} }); await L.start('A'); await L.checkOne('B-1'); await L.settle('B-1', post()); r.none = n('detail') === 0 && n('up') === 0; }
  /* 겹침 — 글을 여는 신호와 알림이 함께 */
  { const { L, X, n } = boot(src, { post: post({ canLog: false }) }); await L.start('A'); X.post = post(); const stale = post();
    await Promise.all([L.settle('B-1', stale), L.checkOne('B-1'), L.settle('B-1', stale)]); r.once = n('send') === 1 && n('up') === 2; }
  { const got = [];
    for(const k of ['detail', 'up', 'send', 'pack']){ const { L, X, n } = boot(src, { err: { [k]: new Error('안 됨') } }); await L.start('A'); await flush();
      const before = X.log.length; await flush(); const ok = X.disk.A.length === 1 && X.notes.length === 1 && X.toasts.length === 0 && X.log.length === before && n(k) === 1; X.err = null; await L.checkAll(); got.push(ok && n('send') === (k === 'send' ? 2 : 1)); }
    r.fail = got.every(Boolean); }
  /* 답글 간격 — 켤 때 세 글을 잇달아 · 기다려도 걸리면 한 번만 더 · 기다리는 사이 계정이 바뀜 */
  { const a = boot(src, { disk: { A: ['B-3', 'B-2', 'B-1'] }, open: true }); await a.L.start('A'); await flush();
    const b = boot(src, { err: { send: soon() } }); await b.L.start('A'); await flush();
    const w = defer(), c = boot(src, { err: { send: soon() }, wait: { wait: w.p }, disk: { A: ['B-1'], B: [] } }); c.L.start('A'); await flush(); c.L.reset(); c.L.start('B'); w.res(); await flush();
    r.soon = a.X.sent.join() === 'B-3,B-2,B-1' && a.X.disk.A.length === 0 && a.n('wait') === 2 && a.X.notes.length === 0
      && b.n('send') === 2 && b.n('wait') === 1 && b.X.disk.A.length === 1 && b.X.notes.length === 1 && c.n('send') === 1 && c.n('drop') === 0; }
  { const got = [];
    for(const k of ['detail', 'pack', 'up']){ const w = defer(); const { L, X, n } = boot(src, { wait: { [k]: w.p }, disk: { A: ['B-1'], B: [] } }); L.start('A'); await flush(); L.reset(); L.start('B'); w.res(); await flush();
      got.push(n('send') === 0 && n('drop') === 0 && n('up') === (k === 'up' ? 1 : 0) && X.toasts.length === 0 && !L.has('B-1')); }
    r.epoch = got.every(Boolean); }
  { const { L, X, n } = boot(src, { post: post({ canLog: false }) }); await L.start('A'); await L.revoke('B-1');
    const ok = n('revoke') === 1 && X.disk.A.length === 0 && !L.has('B-1');
    const Y = boot(src, { post: post({ canLog: false }), err: { revoke: new Error('x') } }); await Y.L.start('A'); let threw = false; try{ await Y.L.revoke('B-1'); }catch(_){ threw = true; }
    const w = defer(), Z = boot(src, { wait: { up: w.p } }); Z.L.start('A'); await flush(); const rv = Z.L.revoke('B-1'); await flush(); const held = Z.n('revoke') === 0; w.res(); await rv;
    r.revoke = ok && threw && Y.X.disk.A.length === 1 && held && Z.X.log.map((c) => c[0]).indexOf('revoke') > Z.X.log.map((c) => c[0]).indexOf('send'); }
  { const { L, X } = boot(src, { disk: { A: ['B-5', 'B-4', 'B-3', 'B-2', 'B-1'] }, post: post({ canLog: false }) }); await L.start('A'); await L.keepFor('B-6');
    const Y = boot(src, { disk: {}, err: { keep: new Error('디스크') } }); await Y.L.start('A'); await Y.L.keepFor('B-6');
    const Z = boot(src, { disk: {}, noLogs: true }); await Z.L.start('A'); await Z.L.keepFor('B-6');
    r.keep = L.has('B-6') && !L.has('B-1') && Y.X.failed.length === 1 && !Y.L.has('B-6') && !Z.L.has('B-6') && Z.X.failed.length === 0; }
  return r;
}
/* 파일 고르기 — 필요한 만큼의 DOM */
function mkUi(src, pack){
  const mk = (tag) => ({ tag, kids: [], _L: {}, textContent_: '', className: '', disabled: false, checked: false, value: '', files: [], classList: { add(){}, remove(){}, contains: () => false }, setAttribute(){},
    get textContent(){ return this.textContent_ + this.kids.map((k) => k.textContent).join(''); }, set textContent(v){ this.textContent_ = v; this.kids = []; },
    appendChild(k){ this.kids.push(k); }, append(...a){ this.kids.push(...a); }, addEventListener(t, f){ this._L[t] = f; }, click(){ if(this._L.click) this._L.click(); }, focus(){} });
  const ctx = { document: { createElement: mk, getElementById: () => null }, navigator: { userAgent: 'Mac OS X' }, console }; ctx.window = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
  return { U: ctx.TwBugLogUi.createBugLogUi({ lib, safeHtml: SH, enabled: () => true, packText: pack, warn(){} }), mk };
}
const file = (name, text) => ({ name, size: text.length, slice: (a) => ({ text: async () => text.slice(a) }) });
async function runUi(src){
  const r = {}, seen = [];
  const { U, mk } = mkUi(src, async (t, max) => { seen.push([t.length, max]); if(t === 'bad') return null; return { bytes: [t.length], coversFrom: 'a', coversTo: 'b' }; });
  const root = mk('div'), err = mk('div'), p = U.picker(root, err, 77), input = root.kids[2];
  const pickF = async (...f) => { input.files = f; input._L.change(); const b = p.busy(); await flush(); return b; };
  await pickF(file('사진.png', 'x')); const wrong = p.count() === 0 && /만 붙일 수 있어요/.test(err.textContent) && seen.length === 0;
  await pickF(file('tw-error.log', 'bad')); const badF = p.count() === 0 && /찾지 못했어요/.test(err.textContent);
  const was = await pickF(file('tw-mouse-diag_3.log', 'one'), file('tw-error.log', 'two2'));
  r.pick = wrong && badF && was === true && p.busy() === false && p.count() === 2 && err.textContent === '' && seen.every((x) => x[1] === 77);
  await pickF(file('tw-mouse-diag.log.1', 'again')); r.swap = p.count() === 2 && /tw-mouse-diag\.log\.1/.test(root.textContent) && !/diag_3/.test(root.textContent);
  await pickF(file('tw-mouse-diag.log', 'z'.repeat(5 * 1024 * 1024))); r.tail = seen[seen.length - 1][0] === 4 * 1024 * 1024;
  let n = 0; const sendF = async (it) => { n++; if(n === 2) throw new Error('끊김'); return 'L-' + it.kind; };
  let threw = false; try{ await p.upload(sendF); }catch(_){ threw = true; }
  const ids = await p.upload(sendF); r.upload = threw && n === 3 && ids.slice().sort().join() === 'L-diag,L-error';
  root.kids[1].kids[1].kids[0]._L.click(); r.remove = p.count() === 1;
  r.place = /~\/Library\/Application Support\/Together Working/.test(root.textContent);
  r.can = [[true, true], [true, false], [true, null], [false, true]].map(([k, c]) => !!U.canPick(post({ logsConsent: c }), k)).join() === 'false,true,true,true';
  const h = U.logsHtml([{ id: 'x', kind: 'diag', size: 10, from: 1, to: 2 }], () => '<b>'); r.html = !/<b>/.test(h) && /&lt;b&gt;/.test(h) && /1KB 미만/.test(h) && U.logsHtml([], () => '') === '';
  return r;
}
(async () => {
  const r = await run(SRC.L), u = await runUi(SRC.U);
  say('── 1. 보내는 조건');
  chk(r.send, '★ 요청이 열리고 동의한 글 — 서버 상한에 맞춰 싸고 · 둘 다 올리고 · 자동 답글 하나 · 보관본 지움 · 토스트');
  chk(r.hold, '★ 요청이 없거나 동의를 모르면(null) 보내지도 지우지도 않는다');
  chk(r.drop, '★ 동의를 거둠 · 해결(수정 완료 · 재현 안 됨) · 내 글이 아님 · 지워진 글 → 보내지 않고 보관본을 지운다');
  chk(r.empty, '  보낼 줄이 없으면 답글을 달지 않고 지운다');
  chk(r.none && r.quiet, '★ 보관본이 없는 글은 요청 0');
  say('── 2. 겹침 · 실패 · 계정 바뀜');
  chk(r.once, '★ 신호 셋이 겹쳐도 한 번만 보낸다');
  chk(r.fail, '★ 받기 · 싸기 · 올리기 · 답글 실패 — 보관본은 그대로 · 진단 기록에 한 줄 · 스스로 다시 하지 않고 다음 신호 때 보낸다');
  chk(r.soon, '★ 답글 간격(10초)에 걸리면 잠시 뒤 한 번만 더 — 켤 때 세 글이 모두 간다 · 또 걸리면 다음 신호로 · 그새 계정이 바뀌면 안 보낸다');
  chk(r.epoch, '★ 중간에 계정이 바뀌면 멈춘다 — 답글 0 · 앞 계정 보관본을 건드리지 않는다');
  say('── 3. 그만두기 · 보관');
  chk(r.revoke, '★ 그만두기 — 서버가 되면 보관본을 지운다 · 실패하면 던지고 그대로 · 보내는 중이면 끝난 뒤에 거둔다');
  chk(r.keep, '  보관 — 밀려난 글은 «보관 중» 이 아니다 · 실패는 알린다 · 기록이 없으면 조용히');
  say('── 4. 파일 고르기');
  chk(u.pick, '★ 두 기록 파일만(이름으로 종류를 정함) · 서버 상한으로 싼다 · 못 읽으면 까닭');
  chk(u.swap, '  같은 종류를 다시 고르면 바꾼다');
  chk(u.tail, '  큰 파일은 끝부분만 읽는다');
  chk(u.upload, '★ 끊긴 뒤 다시 누르면 남은 것만 올린다');
  chk(u.remove && u.place, '  × 로 뺀다 · 맥은 맥 경로');
  chk(u.can, '★ 자동으로 보낼 글(보관본 + 동의)에서만 고르기 칸을 숨긴다 — 다른 PC 에서 거둔 글은 붙일 수 있다');
  chk(u.html, '★ 받은 기록 줄은 씻어 그린다');
  say('── 5. 연결');
  const idx = (f) => SRC.H.indexOf('<script src="parts/' + f + '"></script>');
  chk(idx('support/bug-logs.js') > idx('support/bug-api.js') && idx('support/bug-log-ui.js') > idx('support/bug-board.js') && idx('support/bug-board-ui.js') > idx('support/bug-log-ui.js') && idx('app.js') > idx('support/bug-board-ui.js'), 'html 차례');
  chk(/const bugLogMods = TwBugLogs\.wireBugLogs\(\{ bugApi: bugApiMod, ui: TwBugLogUi, lib: TwBugBoard, features: TwServerFeatures, companion: \(\)=>window\.companion,/.test(SRC.A) && /bugApi: bugApiMod, bugLogs: bugLogMods\.bugLogs, bugLogUi: bugLogMods\.bugLogUi,/.test(SRC.A), 'app.js 가 게시판에 넘긴다');
  { const got = [], w = load(SRC.L).wireBugLogs({ bugApi: { KIND: {}, revokeLogs: async (n) => { got.push(['revoke', n]); } }, ui: { createBugLogUi: (d) => d }, lib, features: SF, companion: () => ({ bugLogs: async (op, a) => { got.push([op, a.owner || a.maxBytes]); return []; }, diagNote(){} }), safeHtml: SH, toast(){}, notifyError(){} });
    await w.bugLogs.start('A'); await w.bugLogUi.packText('t', 9); await w.bugLogs.revoke('B-1');
    chk(JSON.stringify(got) === '[["list","A"],["packText",9],["revoke","B-1"],["drop","A"]]', '★ 보관함 통로 · 동의 거두기는 서버가 먼저, 그다음 보관본'); }
  const text = SRC.H.slice(SRC.H.indexOf('id="bbWLogsBox"'), SRC.H.indexOf('id="bbWLogsAt"')).replace(/<[^>]+>/g, '');
  chk(['개인정보 수집 및 이용 동의 (투게더워킹 오류·진단 기록)', 'PC에 기록된 투게더워킹 진단 기록을 운영자가 요청하면 자동으로 전달됩니다.', '・ 수집 항목: 클릭 · 화면 상태, 투게더워킹 사용 기록, 사용 중인 프로그램 이름', '・ 이용 목적: 정확한 오류 진단을 위함', '・ 보유 기간: 해결 시 즉시 폐기',
    '동의하지 않아도 제보 가능 합니다. 다만 원인을 찾지 못할 시 수동으로 파일을 찾아 보내주셔야 합니다.'].every((t) => text.includes(t)), '★ 동의 문구는 정해진 글 그대로');
  say('── 6. mutation test');
  const M = [
    ['동의를 안 봄', 'if(!(post.canLog && post.logsConsent === true)) return;', 'if(!post.canLog) return;', 'hold'],
    ['요청을 안 봄', 'if(!(post.canLog && post.logsConsent === true)) return;', 'if(post.logsConsent !== true) return;', 'hold'],
    ['모르는 동의를 거절로', 'post.logsConsent === false ||', 'post.logsConsent !== true ||', 'hold'],
    ['해결된 글을 안 지움', ' || lib.BUG_RESOLVED.indexOf(post.status) >= 0', '', 'drop'],
    ['한 줄로 안 세움', 'const run = tail.then(() => (at === epoch ? fn(() => at === epoch) : undefined));', 'const run = Promise.resolve().then(() => fn(() => at === epoch));', 'once'],
    ['올린 뒤 계정을 안 봄', "logIds.push(await api.uploadLog(number, p));\n      if(!live()) return;", 'logIds.push(await api.uploadLog(number, p));', 'epoch'],
    ['보낸 뒤 안 지움', "    if(!live()) return;\n    await forget(number, live);\n    if(!live()) return;\n    toast(", '    toast(', 'send'],
    ['거두기 실패를 삼킴', 'await api.revokeLogs(number);', 'try{ await api.revokeLogs(number); }catch(_){}', 'revoke'],
    ['간격에 걸려도 다시 안 보냄', 'if(!live() || !api.isTooSoon(e)) throw e;', 'throw e;', 'soon'],
    ['아무 실패나 다시 보냄', 'if(!live() || !api.isTooSoon(e)) throw e;', '', 'fail'],
    ['덜 기다림', 'const REPLY_GAP_MS = 11000;', 'const REPLY_GAP_MS = 9000;', 'soon'],
    ['기다린 뒤 계정을 안 봄', "await wait(REPLY_GAP_MS);\n      if(!live()) return;", 'await wait(REPLY_GAP_MS);', 'soon'],
    ['보관 뒤 목록을 다시 안 읽음', 'await relist(live); })', 'kept.add(number); })', 'keep'],
  ];
  const red = await Promise.all(M.map(async ([, a, b, k]) => { if(SRC.L.split(a).length !== 2) return false; try{ return !(await run(SRC.L.replace(a, () => b)))[k]; }catch(_){ return true; } }));
  M.forEach((m, i) => chk(red[i], m[0] + ' → 빨강'));
  for(const [name, a, b, k] of [['거둔 글에서도 고르기 칸을 숨김', '!(kept && post.logsConsent === true)', '!kept', 'can'], ['올린 것을 기억 안 함', 'if(!it.id) it.id = await send(it);', 'it.id = await send(it);', 'upload'], ['줄을 안 씻음', 'esc(T.row(l, fmt))', 'T.row(l, fmt)', 'html'], ['아무 파일이나 받음', 'if(!kind){ errEl.textContent = T.wrongFile; continue; }', '', 'pick']])
    chk(SRC.U.split(a).length === 2 && !(await runUi(SRC.U.replace(a, () => b)))[k], name + ' → 빨강');
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
