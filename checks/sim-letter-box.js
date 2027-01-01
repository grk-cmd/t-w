/* sim-letter-box.js — 🎄 알림함 «받은 편지» 칸(myhome/letter-box.js) · 우편함이 이 칸을 부르는 때
   실행:  node checks/run.js sim-letter-box
   ★ 진짜 letter-box.js · xmas-rules.js · xmas-api.js 를 가짜 화면 · 가짜 서버로 돌린다.
   ・1절: 요청 — 들어올 때 한 번 · 못 받았으면 다시 · 이벤트가 끝난 뒤에도 GET /v2/me/xmas 하나
   ・2절: 그리기 — 한 통은 바로 · 여러 통은 봉투 · 추천곡 · 읽음 · 남이 쓴 글은 textContent
   ・3절: 없음과 못 받음 · 오류 번호는 사용자가 고른 때만
   ・4절: 세션이 끝나면 앞 계정의 편지를 버린다(늦은 답도)
   ・5절: mutation test */
'use strict';
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'apps/desktop/app/parts/' + f, path.basename(f)]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const SRC = { box: read('myhome/letter-box.js'), rules: read('xmas/xmas-rules.js'), api: read('xmas/xmas-api.js') };
for (const k of Object.keys(SRC)) if (!SRC[k]) { say('  ? 원본 못 찾음 — ' + k); process.exit(2); }
const lm = (src) => { const m = { exports: {} }; new Function('window', 'module', src)(undefined, m); return m.exports; };
const R = lm(SRC.rules);
const settle = () => new Promise(r => setImmediate(r));
const IDS = ['mhLtrState', 'mhLtrStateText', 'mhLtrRetry', 'mhLtrBody', 'mhLtrCnt', 'mhLtrEnvs', 'mhLtrOpened', 'mhLtrText', 'mhLtrSongRow', 'mhLtrSong', 'mhLtrBack'];

function world(o){
  const mkEl = () => { let text = ''; const el = { children: [], hidden: false, className: '', onclick: null, appendChild(c){ el.children.push(c); return c; },
    get textContent(){ return text; }, set textContent(v){ text = String(v); el.children = []; }, set innerHTML(v){ text = 'HTML'; } }; return el; };
  const els = {}; IDS.forEach(i => { els[i] = mkEl(); });
  const S = { els, reqs: [], songs: [], errs: [], reads: 0, changes: 0, store: {}, me: 'authMe00001', resets: [], hold: null, received: o.received || {}, fail: null, active: true };
  const authed = { get: async (p, opt) => { S.reqs.push(p); if (S.hold) await S.hold; if (S.fail) throw S.fail; if (opt.onOwner) opt.onOwner('u1'); return { received: S.received, letters: {}, returned: {}, ornament: null }; } };
  const api = lm(SRC.api).createXmasApi({ authed, rules: R, myCode: () => S.me, storageBucket: () => 'b', fetch: async () => { throw new Error('부르지 않는다'); }, warn(){} });
  const marks = R.createReadMarks({ storage: { getItem: (k) => (k in S.store ? S.store[k] : null), setItem: (k, v) => { S.store[k] = v; } }, me: () => S.me });
  marks.onAdd(() => { S.reads++; });
  const box = lm(o.src || SRC.box).createLetterBox({
    doc: { getElementById: (i) => els[i], createElement: mkEl },
    fetchLetters: () => api.received(), gotOf: R.gotOf,
    readMarks: marks,
    songBar: () => { let song = null; return { set: (s) => { song = s; S.songs.push(s ? s.id : null); }, get: () => song }; },
    notifyError: (c) => S.errs.push(c) });
  box.setOnChange(() => { S.changes++; if (S.active) box.render(); });
  box.start({ onReset: (fn) => S.resets.push(fn) });
  return { S, els, box };
}
const L1 = { text: '<b>메리</b> 크리스마스', song: { id: 'abcdefghijk', title: '노래' } }, L2 = { text: '둘째 편지' };

async function judge(src){
  const r = {};
  try {
    /* 1절 */
    let w = world({ src, received: { 1: L1 } });
    r.startQuiet = w.S.reqs.length === 0 && !w.box.hasTab();
    w.box.enter(); w.box.enter(); await settle();
    r.once = w.S.reqs.join() === '/v2/me/xmas';
    w.box.enter(); await settle();
    r.noRepeat = w.S.reqs.length === 1 && w.box.hasTab();
    { const v = world({ src }); v.box.enter(); v.box.select(); await settle(); r.overlap = v.S.reqs.length === 1; }
    /* 2절 */
    r.one = !w.els.mhLtrBody.hidden && w.els.mhLtrState.hidden && !w.els.mhLtrOpened.hidden && w.els.mhLtrEnvs.hidden && w.els.mhLtrBack.hidden
      && w.els.mhLtrText.textContent === L1.text && w.els.mhLtrCnt.textContent === '1통';
    r.song = !w.els.mhLtrSongRow.hidden && w.S.songs.slice(-1)[0] === 'abcdefghijk';
    r.read = w.S.store['tw.xmasGotRead.authMe00001'] === '1' && w.S.reads === 1;
    w.box.render(); r.readOnce = w.S.reads === 1;
    w.box.leave(); r.leave = w.S.songs.slice(-2).join() === ',abcdefghijk';
    w = world({ src, received: { 1: L1, 2: L2 } });
    w.box.enter(); await settle();
    const envs = () => w.els.mhLtrEnvs.children, label = (i) => envs()[i].children[1].textContent;
    r.many = envs().length === 2 && w.els.mhLtrOpened.hidden && !w.els.mhLtrEnvs.hidden && label(0) === '1번째 편지' && w.S.reads === 0 && w.S.songs.slice(-1)[0] === null;
    envs()[1].onclick();
    r.pick = w.els.mhLtrText.textContent === L2.text && !w.els.mhLtrBack.hidden && w.els.mhLtrSongRow.hidden && w.els.mhLtrEnvs.hidden;
    w.els.mhLtrBack.onclick();
    r.back = envs().length === 2 && label(0) === '1번째 편지' && label(1) === '2번째 편지 · 읽음';
    envs()[0].onclick(); w.box.select(); w.box.render(); await settle();
    r.select = !w.els.mhLtrEnvs.hidden && w.S.reqs.length === 1;
    /* 3절 */
    w = world({ src }); w.box.enter(); await settle();
    r.none = !w.box.hasTab() && w.els.mhLtrStateText.textContent === '받은 편지가 없어요' && w.els.mhLtrRetry.hidden && w.els.mhLtrBody.hidden;
    w.S.received = { 1: L2 }; w.box.select(); await settle();
    r.late = w.box.hasTab() && w.els.mhLtrText.textContent === L2.text;
    w = world({ src }); w.S.fail = new Error('네트워크'); w.box.enter();
    r.loading = w.els.mhLtrStateText.textContent === '편지를 불러오는 중…' && w.els.mhLtrRetry.hidden;
    await settle();
    r.failed = w.box.hasTab() && w.els.mhLtrStateText.textContent === '편지를 불러오지 못했어요' && !w.els.mhLtrRetry.hidden && w.S.errs.length === 0;
    w.els.mhLtrRetry.onclick(); await settle();
    r.manual = w.S.errs.join() === 'E-MH-31';
    w.S.fail = null; w.S.received = { 1: L1 }; w.box.enter(); await settle();
    r.recover = w.els.mhLtrText.textContent === L1.text && w.els.mhLtrState.hidden && w.S.reqs.length === 3;
    /* 4절 */
    w.S.active = false; w.S.resets.forEach(f => f());
    r.reset = !w.box.hasTab() && w.els.mhLtrText.textContent === '' && w.S.songs.slice(-1)[0] === null;
    let go; w.S.hold = new Promise(x => { go = x; }); w.box.enter(); w.S.resets.forEach(f => f()); go(); await settle(); await settle();
    r.stale = !w.box.hasTab();
    w.S.hold = null; w.S.me = 'authMe00002'; w.S.received = {}; w.box.enter(); await settle();
    r.nextUser = !w.box.hasTab() && w.S.reqs.length === 5;
  } catch (e) { r.threw = false; r.err = e.message; }
  return r;
}
const MSG = {
  startQuiet: '세션을 시작할 때는 요청 0 · 메뉴에 안 보인다', once: '알림함에 들어올 때 요청 하나(GET /v2/me/xmas — 트리 날짜는 안 읽는다) · 두 번 들어와도 하나', overlap: '받는 중에 칸을 골라도 요청은 하나', noRepeat: '받은 뒤엔 다시 묻지 않는다 · 메뉴에 보인다',
  one: '한 통이면 바로 편지 · 글은 친 그대로', song: '추천곡 바에 곡을 건다', read: '보면 읽음(이 PC) · 빨간 점 다시 보기 한 번', readOnce: '다시 그려도 읽음 알림은 한 번', leave: '벗어나면 추천곡을 멈추고 곡은 다시 걸어 둔다',
  many: '여러 통이면 봉투부터 · 아직 읽음 아님', pick: '봉투를 누르면 그 편지 · 추천곡이 없으면 바를 숨긴다', back: '[다른 편지] 로 봉투로 · 읽은 것만 «읽음»', select: '칸을 다시 고르면 봉투부터 · 요청은 없다',
  none: '받은 편지가 없으면 메뉴에 안 보인다', late: '빈 답을 받아 둔 뒤 칸을 고르면 다시 받는다', loading: '받는 동안 «불러오는 중»(없다고 하지 않는다)', failed: '못 받으면 메뉴에 남고 «다시 시도» · 고르지 않았으면 오류 번호 없음', manual: '[다시 시도] 가 실패하면 E-MH-31', recover: '다음에 들어올 때 다시 받는다',
  reset: '세션이 끝나면 편지를 버리고 곡을 멈춘다', stale: '늦게 온 앞 계정 답은 버린다', nextUser: '다음 계정은 새로 받는다',
};
const MUT = [
  ['못 받음을 없음으로', "letters.length > 0 || status === 'error'", 'letters.length > 0', 'failed'],
  ['들어올 때마다 요청', "if (status === 'idle' || status === 'error') load(false);", 'load(false);', 'noRepeat'],
  ['겹친 요청', "if (status === 'loading') return;", '', 'overlap'],
  ['늦은 답 안 버림', 'if (my !== gen) return;', '', 'stale'],
  ['여러 통도 바로 열기', 'letters.length === 1 ? letters[0]', 'letters.length ? letters[0]', 'many'],
  ['읽음 알림 되풀이', '!readMarks.get().has(g.n)', 'true', 'readOnce'],
  ['실패를 늘 알림', 'if (manual) notifyError', 'notifyError', 'failed'],
  ['남이 쓴 글을 HTML 로', "$('mhLtrText').textContent = g ?", "$('mhLtrText').innerHTML = g ?", 'one'],
  ['벗어나도 곡을 안 멈춤', 'bar.set(null); bar.set(song);', '', 'leave'],
  ['세션이 끝나도 화면에 글이 남음', 'openedN = null; render(); onChange();', 'openedN = null; onChange();', 'reset'],
  ['고를 때 다시 안 받음', 'if (!letters.length) load(true);', '', 'late'],
];
(async () => {
  say('── 1~4절 요청 · 그리기 · 없음과 못 받음 · 세션');
  const r = await judge(SRC.box);
  if (r.err) chk(false, '돌다가 멈춤 — ' + r.err);
  for (const k of Object.keys(MSG)) chk(r[k] === true, MSG[k]);
  say('── 5절 mutation test');
  for (const [name, a, b, key] of MUT){
    const src = SRC.box.replace(a, () => b);
    if (src === SRC.box){ chk(false, name + ' — 바꿀 자리를 못 찾음'); continue; }
    chk((await judge(src))[key] !== true, name + ' → 빨강');
  }
  say('\n결과: 통과 ' + pass + ' · 실패 ' + fail);
  process.exit(fail ? 1 : 0);
})();
