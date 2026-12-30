/* sim-lecture-focus.js — 🎧 강의 듣는 동안 포커스 기록(focus/lecture-focus.js · lecture-match.js · lecture-store.js)
   실행:  node checks/run.js sim-lecture-focus
   ・1절: 창 제목 규칙 · 저장 · 듣는 중 판정(30초 · 1시간 · 5분 경계)
   ・2절: 화면 — 가짜 DOM 으로 실제 모듈을 돌린다(칸 · 등록 창 · 묻는 창 · 실패)
   ・3절: main.js 판정 · 잇기(html · app.js · preload · 창 클릭 통과)
   ・4절: mutation test
   소리 읽기는 sim-lecture-sound.js · 쌓기는 sim-window-mode.js 가 본다. */
'use strict';
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, path.basename(f), 'parts/' + f, 'app/' + f, 'app/parts/' + f, 'apps/desktop/' + f, 'apps/desktop/app/' + f, 'apps/desktop/app/parts/' + f, 'checks/' + f]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const SRC = {};
for (const f of ['focus/lecture-focus.js', 'lecture-match.js', 'lecture-store.js', 'main.js', 'preload.js', 'app.js', 'desk-companion-prototype.html', 'smoke.js', 'launcher/desktop-run.js', 'launcher/settings-panel.js']) {
  SRC[f] = read(f);
  if (SRC[f] == null) { say('  ? 원본 못 찾음 — ' + f); process.exit(2); }
}
const LF = SRC['focus/lecture-focus.js'], LM = SRC['lecture-match.js'], LS = SRC['lecture-store.js'], MAIN = SRC['main.js'];
const loadWin = (src, name) => { const w = {}; new Function('window', 'module', src)(w, undefined); return w[name]; };
const loadMod = (src) => { const m = { exports: {} }; new Function('module', 'require', src)(m, require); return m.exports; };
const flush = async () => { for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r)); };
const Z = '\u200b';

/* ── 1. 규칙 · 저장 · 판정 */
function judgeMatch(src) {
  const f = {};
  try {
    const M = loadMod(src);
    f.title = M.siteTitle('스프링 입문 - 인프런 - Chrome') === '스프링 입문 - 인프런' && M.siteTitle('수학 1강 - 개인 - Microsoft' + Z + ' Edge') === '수학 1강'
      && M.siteTitle('수학 1강 - EBSi - Microsoft Edge') === '수학 1강 - EBSi' && M.siteTitle('A 및 페이지 2개 더 - 회사 - Microsoft' + Z + ' Edge') === 'A' && M.siteTitle('강의 - Whale') === '강의';
    f.tail = !M.hasWord('받은편지함 - Google Chrome', 'chrome') && M.hasWord('Chrome 확장 만들기 - 인프런 - Chrome', 'chrome');
    f.fold = M.hasWord('REACT  기초 | Udemy - Chrome', 'react 기초') && M.hasWord('한글 강의'.normalize('NFD') + ' - Chrome', '한글 강의');
    f.word = M.cleanWord('  가 ') === '' && M.cleanWord('가나') === '가나' && M.cleanWord('가'.repeat(40)).length === 40 && M.cleanWord('가'.repeat(41)) === '' && !M.hasWord('아무 제목', '');
    const list = [{ key: 'win:chrome.exe', word: '인프런' }, { key: 'win:msedge.exe', word: 'EBSi' }];
    f.match = M.matchLecture(list, 'win:chrome.exe', '1강 - 인프런 - Chrome') === list[0] && M.matchLecture(list, 'win:msedge.exe', '1강 - 인프런 - Chrome') === null
      && M.matchLecture(list, null, '인프런') === null && M.matchLecture(list, 'win:chrome.exe', '') === null;
    f.guess = M.guessWord('스프링 입문 | 학습 페이지 - 인프런 - Chrome') === '인프런' && M.guessWord('') === '' && M.guessWord('가'.repeat(60)).length === 40
      && M.programLabel('CHROME.exe') === 'Chrome' && M.programLabel('potplayer.exe') === 'potplayer';
    const T = '1강 - 인프런 - Chrome';
    f.check = M.checkWord(T, ' 인프런 ').word === '인프런' && M.checkWord(T, '인').reason === 'word' && M.checkWord(T, '유데미').reason === 'title' && M.checkWord(undefined, '인프런').reason === 'title' && M.checkWord(T).reason === 'word';
    f.row = JSON.stringify(M.windowRow({ name: 'chrome.exe', path: 'p', title: T, pid: 3 })) === JSON.stringify({ name: 'chrome.exe', path: 'p', title: T, site: '1강 - 인프런', label: 'Chrome', word: '인프런' });
  } catch (e) { f.err = e.message; }
  return f;
}
const mkFs = (init) => { const F = { data: init, writes: 0, deny: false };
  F.readFileSync = () => { if (F.data === undefined) { const e = new Error('없음'); e.code = 'ENOENT'; throw e; } return F.data; };
  F.writeFileSync = (p, d) => { if (F.deny) throw new Error('EACCES'); F.writes++; F.data = d; }; return F; };
function judgeStore(src) {
  const f = {};
  try {
    const { createLectureStore } = loadMod(src), logs = [], log = (m) => logs.push(m);
    const rec = (w) => ({ key: 'win:chrome.exe', name: 'chrome.exe', word: w, title: '비밀 제목' });
    let F = mkFs(), s = createLectureStore({ fs: F, file: 'x', log });
    f.add = s.add(rec('인프런')).ok && s.list().length === 1 && !F.data.includes('비밀 제목') && createLectureStore({ fs: F, file: 'x', log }).list()[0].word === '인프런';
    f.same = s.add(rec('인프런')).reason === 'same' && s.add({ key: '', name: 'a', word: '가나' }).reason === 'bad';
    for (let i = 0; i < 2; i++) s.add(rec('강의' + i));
    f.full = s.list().length === 3 && s.add(rec('넷째')).reason === 'full';
    F.deny = true; f.write = s.remove(0).reason === 'write' && s.list().length === 3 && s.list()[0].word === '인프런'; F.deny = false;
    f.remove = s.remove(0).ok && s.list()[0].word === '강의0' && s.remove(2).reason === 'bad' && s.remove('0').reason === 'bad';
    F = mkFs('[{"word":비밀강의}]'); s = createLectureStore({ fs: F, file: 'x', log });
    f.blocked = s.blocked() && s.add(rec('인프런')).reason === 'blocked' && s.remove(0).reason === 'blocked' && F.writes === 0;
    f.log = !logs.some(m => /인프런|강의0|비밀/.test(m));
  } catch (e) { f.err = e.message; }
  return f;
}
const MIN = 60000, H = 60 * MIN;
function judgeListen(src) {
  const f = {};
  try {
    const { createListen } = loadWin(src, 'TwLectureFocus');
    const on = { word: 'A', sound: 'on' }, off = { word: 'A', sound: 'off' };
    const at = (L, lec, now, lastInput, figure) => L.step(lec, { now, lastInput: lastInput === undefined ? now : lastInput, figure: !!figure });
    let L = createListen(0);
    f.start = at(L, off, 0) === 'quiet' && at(L, { word: 'A', sound: 'wait' }, 1) === 'quiet' && at(L, on, 2) === 'on' && at(L, null, 3) === 'none';
    L = createListen(0); at(L, on, 0);
    f.quiet = at(L, off, 30000) === 'on' && at(L, off, 30001) === 'quiet' && at(L, on, 40000) === 'on';
    L = createListen(0); at(L, on, 0);
    f.other = at(L, { word: 'B', sound: 'off' }, 1000) === 'quiet';
    L = createListen(0); at(L, on, 0); at(L, null, 500);
    f.left = at(L, off, 1000) === 'quiet';
    f.fig = at(createListen(0), on, 0, 0, true) === 'figure' && at(createListen(0), { word: 'A', sound: 'fail' }, 0) === 'fail';
    L = createListen(0);
    f.ask = at(L, on, H - 1, -1e9) === 'on' && at(L, on, H, -1e9) === 'ask' && at(L, on, H + 5 * MIN - 1, -1e9) === 'ask' && at(L, on, H + 5 * MIN, -1e9) === 'held';
    f.held = at(L, on, H + 6 * MIN) === 'held' && at(L, null, H + 7 * MIN) === 'held';
    L.answer(H + 8 * MIN);
    f.answer = at(L, on, H + 8 * MIN + 1, -1e9) === 'on' && at(L, on, 2 * H + 8 * MIN, -1e9) === 'ask';
    /* 60~65분 사이에 쉬는 시간이 끼어도 묻지 않고 멈추지 않는다 */
    L = createListen(0); let seen = [];
    for (let t = 0; t <= 72 * MIN; t += 500) { const s = at(L, t < 55 * MIN || t >= 66 * MIN ? on : off, t, 0); if (seen[seen.length - 1]?.[0] !== s) seen.push([s, t / MIN]); }
    f.rest = JSON.stringify(seen.map(x => x[0])) === '["on","quiet","ask","held"]' && seen[2][1] === 66 && seen[3][1] === 71;
    L = createListen(0); at(L, on, H, 0); at(L, null, H + MIN, 0); at(L, off, H + 2 * MIN, 0);
    f.cont = at(L, on, H + 5 * MIN - 1, 0) === 'ask' && at(L, on, H + 5 * MIN, 0) === 'held';
    L = createListen(0); at(L, on, H, 0); at(L, null, H + MIN, H + MIN);
    f.again = at(L, on, 2 * H + 2 * MIN, H + MIN) === 'ask';
    L = createListen(0); at(L, on, H, -1e9);
    f.input = at(L, on, H + 1000, H + 900) === 'on';
  } catch (e) { f.err = e.message; }
  return f;
}

/* ── 2. 화면 */
function mkNode(tag) {
  const cls = new Set();
  return { tag, hidden: false, disabled: false, value: '', className: '', textContent: '', title: '', kids: [], attrs: {},
    classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) },
    append(...k) { this.kids.push(...k); }, replaceChildren(...k) { this.kids = k; }, setAttribute(k, v) { this.attrs[k] = v; } };
}
const IDS = ['fsLec', 'fsLecHint', 'fsLecFail', 'fsLecSt', 'fsLecMain', 'fsLecSub', 'fsLecList', 'fsLecAdd', 'fsLecPick', 'fsLecPickClose', 'fsLecNote', 'fsLecWins', 'fsLecWord', 'fsLecErr', 'fsLecSave', 'fsLecCancel', 'lecAsk', 'lecAskMain', 'lecAskSub', 'lecAskOk', 'lecAskHint', 'lecAskClose', 'focusSettingsPanel'];
function ui(src, o) {
  o = o || {};
  const E = { els: {}, t: 0, toasts: [], errs: [], list: [], supported: true, ok: true, adds: [], removes: [], winList: { ok: true, list: [{ name: 'chrome.exe', path: 'C:\\c.exe', title: '1강 - 인프런 - Chrome', site: '1강 - 인프런', label: 'Chrome', word: '인프런' }, { name: 'whale.exe', path: '', title: '메일 - Whale', site: '메일', label: 'Whale', word: '메일' }] } };
  for (const id of IDS) E.els[id] = mkNode('div');
  E.els.lecAsk.hidden = true; E.els.focusSettingsPanel.classList.add('on');
  const c = {
    getLectures: async () => { if (E.reject) throw new Error('ipc'); return ({ supported: E.supported, ok: E.ok, list: E.list.slice() }); },
    listLectureWindows: async () => E.winList,
    addLecture: async (r) => { E.adds.push(r); if (E.addAns) return E.addAns; E.list.push({ label: 'Chrome', word: r.word }); return { ok: true }; },
    removeLecture: async (i) => { E.removes.push(i); if (E.rmAns) return E.rmAns; E.list.splice(i, 1); return { ok: true }; },
  };
  E.mod = loadWin(src, 'TwLectureFocus').createLectureFocus({ companion: () => o.none ? undefined : c, el: (i) => { if (!E.els[i]) throw new Error('없는 칸 ' + i); return E.els[i]; }, doc: { createElement: mkNode }, now: () => E.t, toast: (m) => E.toasts.push(m), notifyError: (k) => E.errs.push(k) });
  E.step = (sound, lastInput) => E.mod.step(sound && { word: '인프런', sound }, { lastInput: lastInput === undefined ? E.t : lastInput, figure: false });
  return E;
}
async function judgeUi(src) {
  const f = {};
  try {
    let E = ui(src), X = E.els;
    await E.mod.tabShown();
    f.empty = !X.fsLec.hidden && X.fsLecSt.hidden && !X.fsLecHint.hidden && X.fsLecFail.hidden;
    X.fsLecAdd.onclick(); await flush();
    f.open = X.fsLecPick.classList.contains('on') && X.fsLecWins.kids.length === 2 && X.fsLecSave.disabled && X.fsLecWins.kids[0].kids[0].textContent === '1강 - 인프런' && X.fsLecWins.kids[0].kids[1].textContent === 'Chrome';
    X.fsLecSave.onclick(); await flush(); f.none = E.adds.length === 0;
    X.fsLecWins.kids[0].onclick();
    f.pick = X.fsLecWord.value === '인프런' && !X.fsLecSave.disabled && / on$/.test(X.fsLecWins.kids[0].className);
    X.fsLecWord.value = '유데미'; E.addAns = { ok: false, reason: 'title' }; X.fsLecSave.onclick(); await flush();
    f.wrong = E.adds.length === 1 && E.adds[0].title === '1강 - 인프런 - Chrome' && /제목에 없는 말/.test(X.fsLecErr.textContent);
    E.addAns = { ok: false, reason: 'word' }; X.fsLecSave.onclick(); await flush(); f.short = !E.errs.length && /2자에서 40자/.test(X.fsLecErr.textContent);
    X.fsLecWord.value = '인프런'; E.addAns = { ok: false, reason: 'same' }; X.fsLecSave.onclick(); await flush();
    f.same = X.fsLecErr.textContent === '이미 등록한 강의예요' && X.fsLecPick.classList.contains('on') && !E.errs.length;
    E.addAns = { ok: false, reason: 'write' }; X.fsLecSave.onclick(); await flush(); f.saveFail = E.errs.join() === 'E-FOCUS-17';
    E.addAns = null; X.fsLecSave.onclick(); X.fsLecSave.onclick(); await flush();
    f.save = E.adds.length === 5 && JSON.stringify(E.adds[4]) === JSON.stringify({ name: 'chrome.exe', path: 'C:\\c.exe', title: '1강 - 인프런 - Chrome', word: '인프런' }) && X.fsLecList.kids[0]?.kids[1].textContent === 'Chrome' && !X.fsLecPick.classList.contains('on') && E.toasts.length === 1
      && X.fsLecList.kids.length === 1 && !X.fsLecSt.hidden && X.fsLecHint.hidden && X.fsLecMain.textContent === '강의 창이 앞에 없어요';
    f.live = E.step('on') === true && E.mod.on() && X.fsLecMain.textContent === '강의 듣는 중' && X.fsLecSub.textContent === '인프런 · 기록이 쌓이고 있어요' && / use$/.test(X.fsLecSt.className);
    E.t = 5000; const a = E.mod.on(); E.t = 5001; f.fresh = a && !E.mod.on();
    E.t = 40000; f.quiet = E.step('off') === false && X.fsLecMain.textContent === '강의 멈춤' && !E.mod.on();
    E.t = 3700e3; f.ask = E.step('on', 0) === true && !X.lecAsk.hidden && X.lecAskMain.textContent === '아직 듣고 있나요?' && !X.lecAskHint.hidden && X.lecAskOk.textContent === '듣고 있어요';
    X.lecAskOk.onclick(); f.ok = X.lecAsk.hidden && E.step('on', 0) === true && X.lecAsk.hidden;
    E.t += 60 * MIN; E.step('on', 0); E.t += 5 * MIN; E.step('on', 0);
    f.held = !E.mod.on() && !X.lecAsk.hidden && X.lecAskMain.textContent === '기록을 잠시 멈췄어요' && X.lecAskHint.hidden && X.lecAskOk.textContent === '이어서 듣기' && E.step(null) === false && !X.lecAsk.hidden;
    X.lecAskClose.onclick(); f.resume = X.lecAsk.hidden && !E.mod.on() && E.step('on', 0) === true;
    E.step('fail'); E.step('on'); E.step('fail'); f.sndFail = E.errs.filter(c => c === 'E-FOCUS-15').length === 1;
    E.errs.length = 0; E.rmAns = { ok: false, reason: 'write' }; X.fsLecList.kids[0].kids[2].onclick(); await flush(); f.rmFail = E.errs.join() === 'E-FOCUS-17' && X.fsLecList.kids.length === 1;
    E.rmAns = null; X.fsLecList.kids[0].kids[2].onclick(); await flush(); f.rm = E.removes.join() === '0,0' && X.fsLecList.kids.length === 0 && X.fsLecSt.hidden;

    E = ui(src); X = E.els; E.winList = { ok: false, message: 'x' }; X.fsLecAdd.onclick(); await flush();
    f.winFail = E.errs.join() === 'E-FOCUS-18' && /불러오지 못했어요/.test(X.fsLecNote.textContent);
    const esc = E.mod.escWindow; const e1 = esc.isOpen(); X.focusSettingsPanel.classList.remove('on'); const e2 = esc.isOpen(); X.focusSettingsPanel.classList.add('on'); await E.mod.tabShown(); f.esc = e1 && !e2 && !esc.isOpen();
    X.fsLecAdd.onclick(); E.winList = { ok: true, list: [] }; X.fsLecAdd.onclick(); await flush(); f.winNone = /열린 창이 없어요/.test(X.fsLecNote.textContent);
    E = ui(src); E.ok = false; await E.mod.tabShown(); f.readFail = E.errs.join() === 'E-FOCUS-16' && !E.els.fsLecFail.hidden && E.els.fsLecAdd.disabled && E.els.fsLecSt.hidden;
    E.reject = true; await E.mod.tabShown(); f.reject = E.errs.length === 2;
    E = ui(src); E.supported = false; await E.mod.tabShown(); f.mac = E.els.fsLec.hidden && !E.errs.length;
    E = ui(src, { none: true }); await E.mod.tabShown(); f.web = !E.errs.length;
  } catch (e) { f.err = e.stack; }
  return f;
}

/* ── 3. main.js 판정 */
function judgeMain(src) {
  const f = {};
  try {
    const i = src.indexOf('let _lectures = null;'), j = src.indexOf('\n}\n', src.indexOf('function _lectureState(')) + 3;
    const env = { asked: [], list: [{ key: 'win:chrome.exe', word: '인프런' }, { key: 'win:whale.exe', word: 'EBSi' }], sup: true };
    const run = new Function('sysinput', 'LectureMatch', 'SELF_EXE', 'store', src.slice(i, j) + '\n_lectures = store; return _lectureState;')(
      { get soundSupported() { return env.sup; }, soundOf: (n) => { env.asked.push(n); return 'on'; } }, loadMod(LM), 'TW.exe', { list: () => env.list });
    f.hit = JSON.stringify(run('Chrome.exe', 'win:chrome.exe', '1강 - 인프런 - Chrome')) === '{"word":"인프런","sound":"on"}' && env.asked.join() === 'Chrome.exe';
    f.self = run('TW.exe', 'win:tw.exe', 'Together Working')?.word === '인프런' && env.asked[1] === 'Chrome.exe';
    f.gone = run('notepad.exe', 'win:notepad.exe', '인프런') === null && run('TW.exe', 'win:tw.exe', '') === null && env.asked.length === 2;
    run('Chrome.exe', 'win:chrome.exe', '인프런'); env.list = env.list.slice(1); f.removed = run('TW.exe', 'win:tw.exe', '') === null;
    env.sup = false; env.list = [{ key: 'win:chrome.exe', word: '인프런' }]; f.mac = run('Chrome.exe', 'win:chrome.exe', '인프런') === null;
  } catch (e) { f.err = e.message; }
  return f;
}

/* 등록 처리기 — 확인을 거친 말만 저장하고, 키는 경로에서 만든다 */
async function judgeAdd(src) {
  const f = {};
  try {
    const i = src.indexOf("ipcMain.handle('companion:addLecture'"), j = src.indexOf('\n  });', i) + 6;
    let h = null; const added = [];
    new Function('ipcMain', 'LectureMatch', 'focusKeyOf', 'sysinput', '_lectures', src.slice(i, j))({ handle: (n, fn) => { h = fn; } }, loadMod(LM), (n) => 'win:' + n.toLowerCase(), { procNameOf: (p) => p.split('\\').pop(), displayNameOf: (p) => p.split('\\').pop() }, { add: (r) => { added.push(r); return { ok: true }; } });
    f.miss = h(null, { name: 'x', path: '', title: '메일', word: '인프런' }).reason === 'title' && h(null, null).reason === 'word' && added.length === 0;
    f.saved = h(null, { name: '가짜.exe', path: 'C:\\Chrome.exe', title: '1강 - 인프런', word: ' 인프런 ' }).ok && JSON.stringify(added[0]) === JSON.stringify({ key: 'win:chrome.exe', name: 'Chrome.exe', word: '인프런' });
  } catch (e) { f.err = e.message; }
  return f;
}

(async () => {
  const all = (r, map) => { for (const k in map) chk(r[k] === true, map[k] + (r.err ? ' — ' + String(r.err).slice(0, 200) : '')); };
  say('── 1. 규칙 · 저장 · 판정');
  all(judgeMatch(LM), { title: '브라우저 이름 · 엣지 프로필 꼬리를 뗀다(프로필이 없으면 사이트 이름은 남긴다)', tail: '★ 브라우저 이름은 강의로 걸리지 않는다', fold: '대소문자 · 겹친 공백 · 한글 조합 방식 무시', word: '등록할 말 2~40자', match: '프로그램과 말이 둘 다 맞아야', guess: '미리 넣는 말 · 프로그램 이름', check: '등록할 말 — 글자 수 · 그 창 제목에 있는가', row: '등록 창 목록 한 줄' });
  all(judgeStore(LS), { add: '저장하고 다시 읽는다 · 창 제목은 저장하지 않는다', same: '같은 등록 · 빈 값 거절', full: '3개까지', write: '저장 실패면 목록을 되돌린다', remove: '해제 · 없는 번호 거절', blocked: '★ 파일이 깨졌으면 덮어쓰지 않는다', log: '★ 기록에 등록한 말이 없다' });
  all(judgeListen(LF), { start: '소리가 난 적 있어야 듣는 중', quiet: '조용한 구간 30초까지 · 30.001초부터 멈춤 · 다시 나면 바로', other: '다른 강의로 바뀌면 조용한 구간을 잇지 않는다', left: '  다른 창에 갔다 와도', fig: '피규어 모드 · 소리 고장은 안 쌓음', ask: '★ 1시간에 묻고(묻는 동안 쌓임) 5분 뒤 멈춘다', held: '멈춘 뒤에는 입력 · 창 바꿈으로 풀리지 않는다', answer: '[이어서 듣기] 뒤 1시간을 새로 센다', rest: '★ 쉬는 시간이 끼어도 묻고 나서 5분 뒤에 멈춘다', cont: '묻는 중에 소리 · 창이 끊겨도 5분을 이어 센다', again: '물은 뒤 손을 댔으면 다음에 새로 묻는다', input: '묻는 중에 손을 대면 이어진다' });
  say('── 2. 화면');
  all(await judgeUi(LF), { empty: '등록 전 — 안내만', open: '등록 창 — 열린 창 목록 · 고르기 전에는 등록 막힘', none: '  안 고르고 누르면 요청 없음', pick: '고르면 알아볼 말을 미리 넣는다', wrong: '제목에 없는 말 — 창 안에서 알림', short: '글자 수 — 창 안에서 알림', same: '이미 등록한 강의 — 창 안에서 알림', saveFail: '저장 실패 E-FOCUS-17', save: '등록 — 두 번 눌러도 한 번 · 창 닫힘 · 줄이 생김', live: '듣는 중 표시', fresh: '★ 소식이 5초 끊기면 듣는 중이 아니다', quiet: '강의 멈춤 표시', ask: '묻는 창', ok: '[듣고 있어요]', held: '멈춤 창 — 다른 창에 가도 남는다', resume: '[✕]도 이어서 듣기 — 다음 소식부터 쌓인다', sndFail: '소리 고장 알림은 한 번', rmFail: '해제 실패면 줄이 남는다', rm: '해제', winFail: '창 목록 실패 E-FOCUS-18', esc: 'ESC — 설정 창이 닫히면 가로채지 않는다 · 탭을 다시 열면 닫힘', winNone: '열린 창 없음 ≠ 실패', readFail: '못 불러옴 E-FOCUS-16 · 등록 막힘(빈 목록으로 안 보임)', reject: '  읽기 요청이 실패해도 알린다', mac: '지원 안 하는 PC 는 칸을 숨긴다', web: '앱 밖에서는 아무 일 없음' });
  say('── 3. main.js · 잇기');
  all(judgeMain(MAIN), { hit: '앞 창이 강의면 말 · 소리만 보낸다(제목은 안 보냄)', self: '★ 투게더워킹 창이 앞이면 직전 강의를 잇고 그 프로그램의 소리를 본다', gone: '다른 창으로 가면 놓는다 · 강의가 아니면 소리를 묻지 않는다', removed: '등록을 해제하면 바로 놓는다', mac: '소리를 못 읽는 PC 는 늘 null' });
  all(await judgeAdd(MAIN), { miss: '등록 — 못 쓰는 말은 저장하지 않는다', saved: '  키는 렌더러가 준 이름이 아니라 경로에서 만든다' });
  const HTML = SRC['desk-companion-prototype.html'], APP = SRC['app.js'];
  chk(IDS.every(id => HTML.split('id="' + id + '"').length === 2), 'html — 쓰는 칸이 모두 하나씩 있다');
  const at = (s) => HTML.indexOf('src="' + s + '"') + HTML.indexOf('src="parts/' + s + '"') + 1;
  chk(at('focus/lecture-focus.js') > 0 && at('app.js') > at('focus/lecture-focus.js'), 'html — app.js 보다 먼저 싣는다');
  chk(/<div class="fs-mob" id="fsLec" hidden>/.test(HTML) && /<div id="lecAsk"[^>]* hidden>/.test(HTML), 'html — 처음엔 숨김(맥에서 잠깐 보이지 않게)');
  chk(SRC['smoke.js'].includes("'lecture-focus.js'"), 'smoke PRELOAD');
  chk(['getLectures', 'listLectureWindows', 'addLecture', 'removeLecture'].every(n => SRC['preload.js'].includes("invoke('companion:" + n + "'") && MAIN.includes("ipcMain.handle('companion:" + n + "'")), 'preload ↔ main 채널 이름이 같다');
  chk(/const UI_HIT_SEL = '[^']*#lecAsk,/.test(SRC['launcher/desktop-run.js']) && /'#lecAsk'/.test(SRC['launcher/settings-panel.js']), '묻는 창은 눌리고, 눌러도 설정 창이 안 닫힌다');
  chk(/onTabShown\(\(\)=>lectureMod\.tabShown\(\)\)/.test(APP) && /escRegisterWindow\(lectureMod\.escWindow\)/.test(APP), 'app.js — 탭 · ESC');
  say('── 4. mutation test');
  const mut = async (name, src, a, b, j, key) => { const s = src.replace(a, b); const r = s === src ? null : await j(s); chk(!!r && r[key] !== true, name + ' → 빨강'); };
  await mut('엣지에서 아무 토막이나 뗌', LM, '(개인|회사|Personal|Work|프로필 \\d+|Profile \\d+)', '[^-]+', judgeMatch, 'title');
  await mut('브라우저 이름을 안 뗌', LM, 't.replace(BROWSER_TAIL, \'\')', 't', judgeMatch, 'tail');
  await mut('프로그램을 안 견줌', LM, 'r.key === key && ', '', judgeMatch, 'match');
  await mut('깨진 파일을 빈 목록으로', LS, 'bad = true;', '', judgeStore, 'blocked');
  await mut('읽기 오류 글을 그대로 적음', LS, 'err.code || err.name', 'err.message', judgeStore, 'log');
  await mut('기록에 말을 적음', LS, "items.length + '개'", "items.map(r => r.word)", judgeStore, 'log');
  await mut('조용한 구간 없음', LF, '> QUIET_MS', '> 0', judgeListen, 'quiet');
  await mut('강의가 바뀌어도 이음', LF, ' soundAt = null; }', ' }', judgeListen, 'other');
  await mut('묻지 않음', LF, "if(idle < ASK_MS){ askedAt = null; return 'on'; }", "return 'on';", judgeListen, 'ask');
  await mut('5분을 마지막 입력부터 셈', LF, 'o.now - askedAt < ANSWER_MS', 'idle < ASK_MS + ANSWER_MS', judgeListen, 'rest');
  await mut('물은 때를 안 비움', LF, ' || Math.max(o.lastInput, answeredAt) > askedAt', '', judgeListen, 'again');
  await mut('멈춤이 안 남음', LF, 'held = true;\n', '\n', judgeListen, 'held');
  await mut('끊긴 소식을 그대로 믿음', LF, ' && now() - steppedAt <= FRESH_MS', '', judgeUi, 'fresh');
  await mut('제목에 없는 말도 등록', LM, 'return hasWord(title, w) ?', 'return true ?', judgeMatch, 'check');
  await mut('두 번 눌러 두 번 등록', LF, 'if(busy || picked < 0) return;', 'if(picked < 0) return;', judgeUi, 'save');
  await mut('못 불러온 것을 빈 목록으로', LF, "el('fsLecAdd').disabled = !r.ok;", '', judgeUi, 'readFail');
  await mut('투게더워킹 창을 누르면 끊김', MAIN, 'if(exeName !== SELF_EXE){\n    const rec', 'if(true){\n    const rec', judgeMain, 'self');
  await mut('해제한 강의가 남음', MAIN, ' || !_lectures.list().includes(_frontLecture.rec)', '', judgeMain, 'removed');
  say('\n' + (fail ? '✗' : '✓') + ' 통과 ' + pass + ' · 실패 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { say('  ✗ 예외 — ' + (e && e.stack || e)); process.exit(1); });
