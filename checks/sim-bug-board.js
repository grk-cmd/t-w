/* sim-bug-board.js — 🐞 버그제보 게시판 검사(화면)
   실행:  node sim-bug-board.js   (bug-board.js · bug-api.js · bug-board-ui.js · app.js 와 같은 폴더에서)

   ★ 왜 이 검사가 있는가 — 0.13 에서 게시판의 원본은 서버(/v2/bugs*)다. 화면은 provider(bug-api.js — 검사 sim-bug-api.js)가 준 칸만 보고,
     실패는 갈래 · 번호로, 늦게 온 답은 버리고, 같은 쓰기를 두 번 보내지 않아야 한다. 화면을 몇 개 눌러 봐서는 «늦은 답 덮어씀» · «연타 두 번 올라감» 이 안 잡힌다.
     (컷오버 전 Firebase 규칙 bugBoard/* 를 보던 §1 은 컷오버가 끝나 #1221 에서 걷었다)

   ★ 무엇을 보는가
     §2 bug-board.js 를 실제로 돌린다 — 입력 확인 · 공개 범위 버튼 조건 · 분류 · 상태가 서버 이름과 같다 · 안내 문구가 갈래 표를 다 덮는다
     §3 연결 — html 순서 · app.js 가 만들고 bugBadge 로 시작 · Firebase 경로(bugBoard) 걷음 · 우편함에서 글 열기
     §4 화면을 가짜 DOM · 가짜 provider 로 굴린다 — 로그인 전 · 시작(배지 한 번 · 타이머 0) · 목록 상태(받음 · 빈 · 못 받음 · 공지 실패) · 필터 gen ·
        글(없음 · 비공개 · 못 받음 · 봤음) · 글 gen · 글쓰기(남은 수 · 연타 · 429 안내 · 그 밖 번호) · 답글 · 👍(서버가 돌려준 수로) · 공개 범위 · reset · 새 답변 우편 · 관리자 표시
     §5 창이 안 늘어난다 — 버그제보 페이지 높이 고정(440px) · 목록은 #bbRows 안에서 스크롤 · [이전]/[다음] 은 안 줄어든다
     §4 끝 — 관리자 [답변 등록](본 시각 · 겹침 · 쓴 글 보존 · 번호) · 오픈카톡 기본 링크 폼(열 때 판 · 저장 · 겹침 · E-BUG-21 · 22)
     §6 상세 화면의 바깥 주소 열기(openDetailLink) — 다시 거르기 · 오픈카톡만
     §7 mutation test */
'use strict';
globalThis.TwPersonName = require([__dirname, process.cwd()].flatMap(d => ['person-name.js', 'parts/shared/person-name.js', 'app/parts/shared/person-name.js'].map(p => require('path').join(d, p))).find(p => require('fs').existsSync(p)));   // 🏷️ 모듈이 부르는 이름 그리기(이름 없음 → «이름 없음») — 진짜 파일
const fs = require('fs');
const vm = require('vm');
const say = console.log;
let fail = 0, quiet = false, qfail = 0;
const chk = (ok, msg) => { if (quiet) { if (!ok) qfail++; return; } if (!ok) fail++; say((ok ? '  ✓ ' : '  ✗ ') + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, 'parts/support/' + f, 'parts/shared/' + f, 'parts/account/' + f]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const BLU = read('bug-log-ui.js'); if (!BLU) { console.log('  ? 원본 못 찾음 — bug-log-ui.js'); process.exit(2); }
const BB = read('bug-board.js'), UI = read('bug-board-ui.js'), BAPI = read('bug-api.js');
const AE = read('api-errors.js'), SHS = read('safe-html.js');
/* 📩 수령함은 parts/myhome/myhome-inbox.js — 우편함에서 글 열기를 거기서 본다 */
const MI = read('myhome-inbox.js'); if (!MI) { console.log('  ? 원본 못 찾음 — myhome-inbox.js'); process.exit(2); }
const FB = read('firebase-init.js'), APP = read('app.js') + '\n' + MI, HTML = read('desk-companion-prototype.html'), BOOT = read('app-boot.js');
if (!BB || !UI || !BAPI || !AE || !SHS || !FB || !APP || !HTML || !BOOT) { say('  ? 원본 못 찾음 — bug-board.js · bug-api.js · bug-board-ui.js · api-errors.js · safe-html.js · firebase-init.js · app.js · app-boot.js · HTML'); process.exit(2); }
const loadMod = (src) => { const mod = { exports: {} }; new Function('module', 'window', src)(mod, undefined); return mod.exports; };
const M = loadMod(BB), BLIB = loadMod(BAPI), ERRS = loadMod(AE), SH = loadMod(SHS);

say('§2 bug-board.js (실행)');
chk(M.checkPost({ vis: 'pub', cat: 'bug', title: '', body: 'x' }) === '제목을 적어 주세요' && !!M.checkPost({ vis: 'pub', cat: 'zzz', title: 't', body: 'x' })
  && !!M.checkPost({ vis: 'prv', cat: 'bug', title: 't', body: 'x', notice: true }) && !!M.checkPost({ vis: 'pub', cat: 'bug', title: 'x'.repeat(61), body: 'x' })
  && !!M.checkPost({ vis: 'pub', cat: 'bug', title: 't', body: 'x'.repeat(2001) }) && M.checkPost({ vis: 'pub', cat: 'bug', title: 'x'.repeat(60), body: 'x'.repeat(2000) }) === null,
  '입력 확인 — 빈 제목 · 없는 분류 · 비공개 공지 · 61자 · 2001자 거부, 상한(60 · 2000)은 통과');
chk(M.canChangeVis({ mine: true, notice: false, comments: [] }) && !M.canChangeVis({ mine: true, notice: false, comments: [{}] })
  && !M.canChangeVis({ mine: false, notice: false, comments: [] }) && !M.canChangeVis({ mine: true, notice: true, comments: [] }) && !M.canChangeVis(null),
  '공개 범위 버튼 — 내 글 · 공지 아님 · 운영자 답변 · 내 답글이 하나도 없을 때만(서버와 같은 조건)');
/* 서버 분류 · 상태 이름(GET /v2/bugs 응답 값)의 소문자가 화면 열쇠다 — 하나라도 어긋나면 그 분류 · 상태 글이 «기타» · «접수» 로 보인다 */
const SERVER_CATS = ['BUG', 'UI', 'ROOM', 'CHAT', 'MYHOME', 'SUGGEST', 'ETC'], SERVER_ST = ['NEW', 'CHECKING', 'REVIEW', 'FIXED', 'NOREPRO', 'UNFIXED'];
chk(M.BUG_CATS.map(c => c[0].toUpperCase()).join() === SERVER_CATS.join() && M.BUG_CATS.find(c => c[0] === 'suggest')[1] === '건의', '분류 일곱 — 서버 이름과 같다 · «건의» 그대로');
chk(Object.keys(M.BUG_STATUS).map(k => k.toUpperCase()).sort().join() === SERVER_ST.slice().sort().join() && M.BUG_STATUS.review === '검토중', '상태 여섯 — 서버 이름과 같다 · «검토중» 그대로');
chk(M.BUG_AUTHOR_STATUS.map(x => x[0]).join('|') === 'checking|unfixed|fixed' && M.BUG_AUTHOR_STATUS.find(x => x[0] === 'fixed')[1] === '해결 완료', '글쓴이 버튼 — 확인 중 · 해결 안 됨 · 해결 완료(서버가 글쓴이에게 받는 셋)');
chk(M.BUG_PAGE === 8 && M.BUG_PAGE <= BLIB.LIMIT_MAX, '한 쪽 8개(지금 화면 그대로 · 서버 limit 상한 안)');
{
  const guideCodes = Object.keys(BLIB.ERRORS).filter(k => BLIB.ERRORS[k].action === BLIB.KIND.GUIDE || BLIB.ERRORS[k].action === BLIB.KIND.PRIVATE);
  const miss = guideCodes.filter(k => !M.GUIDE_TEXT[k]);
  chk(guideCodes.length >= 9 && !miss.length, '안내 갈래 code 마다 문구가 있다(' + guideCodes.length + '개)' + (miss.length ? ' — 빠짐 ' + miss.join(' · ') : ''));
}
chk(M.KAKAO_RE.test('https://open.kakao.com/o/x') && !M.KAKAO_RE.test('http://open.kakao.com/o/x') && !M.KAKAO_RE.test('https://open.kakao.com.evil.io/'), '오픈카톡 링크 판정');

say('§3 연결');
{
  const idx = (f) => HTML.indexOf('<script src="parts/' + f + '"></script>');
  const iB = idx('support/bug-board.js'), iA = idx('support/bug-api.js'), iU = idx('support/bug-board-ui.js'), iApp = idx('app.js');
  const iAc = idx('shared/api-client.js'), iRid = idx('shared/request-id.js'), iNr = idx('shared/net-ready.js');
  chk(iB > 0 && iA > iB && iU > iA && iApp > iU && iAc > 0 && iAc < iA && iRid > 0 && iRid < iA && iNr > 0 && iNr < iU,
    'html — api-client · request-id → bug-board.js → bug-api.js → bug-board-ui.js(net-ready 뒤) → app.js');
  chk(!/bugBoard\s*:|createBugBoard|support\/bug-board\.js/.test(FB) && !/firebaseAPI\.bugBoard/.test(APP + UI), 'Firebase 경로 걷음 — firebase-init 에 bugBoard 연결 없음 · 부르는 곳 0');
  chk(/const bugBoardUi = TwBugBoardUi\.createBugBoardUi\(\{/.test(APP) && /const bugApiMod = TwBugApi\.createBugApi\(\{ authed: TwApi\.authed, errs: TwApiErrors, pending: \(\)=>TwRequestId\.createPending\(\), imageBytes: TwImageBytes, ownImage: ownImageMod, lib: TwBugBoard \}\)/.test(APP),
    'app.js 가 게시판을 만든다 — provider 는 로그인 통로 · 공통 표 · 요청 번호 기억 · 📎 사진 판정 · 내 폴더 올리기');
  chk(/bugBadge: \(code, me, session\)=>\{ session\.onReset\(\(\)=>bugBoardUi\.reset\(\)\); return bugBoardUi\.start\(\); \}/.test(APP) && /\['mhInit', PHASE\.LATER\],[^\n]*\n\s*\['bugBadge', PHASE\.LATER\],/.test(BOOT), '시작은 app-boot STEPS 의 bugBadge(mhInit 다음 · 첫 화면 뒤 LATER) 한 곳');
  chk(/bugBoardReset: \(\.\.\.a\)=>bugBoardUi\.reset\(\.\.\.a\)/.test(APP), '계정을 놓을 때 reset(account.js 가 부른다)');
  chk(/m\.tag === 'bug' && m\.bugId\)\{\s*_inboxOpenId = null; window\._bugBoardOpen\(m\.bugId\)/.test(APP), '우편함에서 누르면 그 글을 연다');
  const noC = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  const board = UI.slice(0, UI.indexOf('/* ↓ app.js 에서 옮긴'));
  chk(!/\b(alert|confirm|prompt)\(/.test(noC(board)) && !/typeof\s+isAdmin/.test(board), 'alert · confirm · prompt 없음 · typeof isAdmin 가드 없음(deps 로 받는다)');
  chk(!/innerHTML[^;]*\+\s*(it|d|a|cur)\.(title|body|text|name|env|kakao)\b/.test(board), '사용자 문자열은 esc() · linked() 를 거쳐 innerHTML 에 들어간다');
  chk(/class="bb-row locked"/.test(board) && !/class="bb-row locked" data-id/.test(board) && /\.bb-row\.locked\{[^}]*cursor:not-allowed/.test(HTML), '남의 비공개 행은 data-id 가 없어 누를 수 없다 (not-allowed)');
}
say('§5 창이 안 늘어난다 (CSS)');
{
  const rule = (sel) => {
    const re = new RegExp('(^|\\n)\\s*' + sel.replace(/[.*+?^${}()|[\]\\#]/g, '\\$&') + '\\{([^}]*)\\}');
    const m = HTML.match(re); return m ? m[2].replace(/\s+/g, '') : '';
  };
  const pg = rule('#mhPageBugreport'), rows = rule('#bbRows'), lv = rule('#bbListView'), board = rule('#bbBoard'), pager = rule('.bb-pager');
  const fr = (HTML.match(/#mhPageFriend\.on\{[^}]*height:(\d+)px/) || [])[1];
  chk(/(^|;)height:440px/.test(pg) && /overflow-y:auto/.test(pg) && fr === '440',
    '§5 버그제보 페이지 높이는 440px 로 고정(친구 탭과 같음) — min-height 만 두면 목록만큼 창이 늘어난다');
  chk(/height:100%/.test(board) && /display:flex/.test(lv) && /flex-direction:column/.test(lv) && /height:100%/.test(lv),
    '§5 목록 화면은 페이지 높이를 채우는 세로 flex');
  chk(/overflow-y:auto/.test(rows) && /flex:11(0|0px)/.test(rows), '§5 #bbRows 가 남은 높이를 받고 그 안에서 스크롤한다');
  chk(/flex-shrink:0/.test(pager) && /flex-shrink:0/.test(rule('.bb-bar')), '§5 [이전]/[다음] · 위 단추 줄은 줄어들지 않는다(늘 보인다)');
  chk(/#bbDetailView, #bbWriteView\{height:100%;overflow-y:auto;/.test(HTML), '§5 상세 · 글쓰기도 칸 안에서 스크롤 — 덮는 창(비슷한 제보 · 저장할까요? · 진단 기록)이 밀려 잘리지 않는다');
  chk(/box\.scrollTop = 0/.test(UI), '§5 쪽을 넘기면 목록 스크롤을 맨 위로');
}

/* ── §4 화면 굴리기 — 가짜 DOM(필요한 만큼) · 가짜 provider(진짜 failOf · 진짜 api-errors) ── */
const flush = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };
const apiErr = (status, code) => Object.assign(new Error(code), { status, code, kind: status >= 500 ? 'unavailable' : (status === 401 || status === 403) ? 'auth' : 'request' });
const defer = () => { let res, rej; const p = new Promise((a, b) => { res = a; rej = b; }); return { p, res, rej }; };
const row = (n, o) => Object.assign({ number: n, vis: 'pub', cat: 'bug', title: '제목' + n, status: 'new', notice: false, byAdmin: false, anon: false, name: '에이',
  mine: false, likeN: 0, ansN: 0, createdAt: 1, answeredAt: 0, authorReplied: false, unseen: false }, o || {});
const post = (n, o) => Object.assign(row(n), { body: '본문' + n, env: null, canReply: false, liked: false, version: 1, comments: [], likeN: 3, lastAnswerIso: null }, o || {});
function mkEl(id) {
  const cls = new Set();
  return { id, style: { display: '' }, dataset: {}, innerHTML: '', textContent: '', value: '', disabled: false, checked: false, options: [], scrollTop: 0, className: '',
    classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, f) => { const on = f === undefined ? !cls.has(c) : !!f; on ? cls.add(c) : cls.delete(c); return on; } },
    _L: {}, addEventListener(t, fn) { (this._L[t] || (this._L[t] = [])).push(fn); }, focus() {}, querySelector() { return null; }, appendChild() {}, offsetParent: {}, parentNode: { gone: 0, remove() { this.gone++; } } };
}
function boot(src) {
  const env = { admin: false, timers: 0, toasts: [], codes: [], common: [], rt: [], feat: false, pickN: 0, pickBusy: false, keys: [] };
  const els = {}; const el = (id) => els[id] || (els[id] = mkEl(id));
  /* 글을 그릴 때만 생기는 칸 — 상세 화면 마크업에 그 id 가 있을 때만 찾힌다(📎 고르기 칸 · 사진 요청 칸) */
  const DYN = { bbLogAtt: 'id="bbLogAtt"', bbALogs: 'id="bbALogs"', bbAtt: 'id="bbAtt"', bbAAsk: 'id="bbAAsk"' };
  const find = (id) => (DYN[id] && !(els.bbDetailView && els.bbDetailView.innerHTML.includes(DYN[id]))) ? null : el(id);
  const flts = ['all', 'mine', 'open'].map(f => { const b = mkEl('flt-' + f); b.dataset.f = f; return b; });
  const tab = mkEl('tab'); tab.kids = [];
  tab.querySelector = (s) => tab.kids.find(c => c.className === 'mh-tab-badge') || null;
  tab.appendChild = (c) => tab.kids.push(c);
  tab.click = () => { tab.classList.add('on'); (tab._L.click || []).forEach(f => f()); };
  el('bbDetailView').querySelector = (s) => s === '.bb-rst.on' ? { dataset: { st: 'unfixed' } } : null;
  const radios = ['pub', 'prv'].map(v => { const r = mkEl('vis-' + v); r.value = v; r.checked = v === 'pub'; return r; });
  env.pickVis = (v) => { radios.forEach(r => { r.checked = r.value === v; }); radios.find(r => r.value === v)._L.change.forEach(f => f()); };
  const document = {
    readyState: 'complete', addEventListener(t, fn) { if (t === 'keydown') env.keys.push(fn); }, getElementById: find, createElement: () => mkEl('new'),
    querySelector: (s) => s === '#myHomeTabs .mh-tab[data-tab="bugreport"]' ? tab : s === 'input[name="bbWVis"]:checked' ? (radios.find(r => r.checked) || null) : null,
    querySelectorAll: (s) => s === '#bbListView .bb-flt' ? flts : s === 'input[name="bbWVis"]' ? radios : [],
  };
  const ctx = { document, console: { warn() {}, log() {} }, navigator: { userAgent: 'Windows' }, TwNetReady: { whenNetReady() {} },
    setTimeout: () => { env.timers++; return 0; }, setInterval: () => { env.timers++; return 0; },
    Math, JSON, String, Number, Array, Object, Promise, Map, Set, Date, Boolean, Error, RegExp };
  ctx.window = ctx;
  ctx.TwPersonName = globalThis.TwPersonName;
  /* 마이홈 고리판(myhome-hooks.js 와 같은 모양) — 📝 임시저장이 LEAVE_GUARD 를 건다 */
  const hooks = { HOOK: { LEAVE_GUARD: 'leaveGuard' }, _h: {}, on(n, f) { this._h[n] = f; }, has(n) { return !!this._h[n]; }, call(n, ...a) { return this._h[n](...a); } };
  ctx.TwMyHomeHooks = hooks; env.hooks = hooks;
  const ls = {}; ctx.localStorage = { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } };
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'bug-board-ui.js' });
  const calls = [], impl = {};
  const n = (k) => calls.filter(c => c[0] === k).length;
  const api = { KIND: BLIB.KIND, ERRORS: BLIB.ERRORS, failOf: (e) => BLIB.failOf(e, ERRS), badge: null, resets: 0,
    badgeCount: () => api.badge, reset: () => { api.resets++; api.badge = null; },
    refreshBadge: () => { calls.push(['badge']); return Promise.resolve(impl.badge ? impl.badge() : 2).then(v => { api.badge = v; return v; }); } };
  const DEF = { uploadImage: undefined, uploadLog: 'L1', list: { items: [], next: null }, notices: [], detail: post('B-1'), write: { number: 'B-9' }, reply: undefined, answer: undefined, reportConfig: { version: 3, notice: '안내', link: 'https://open.kakao.com/o/a' }, saveReportLink: { version: 4, notice: '안내', link: 'https://open.kakao.com/o/new' }, setVis: { vis: 'prv', version: 2 }, like: { likeN: 9, liked: true }, seen: undefined, quota: { dailyMax: 5, usedToday: 0 } };
  for (const k of Object.keys(DEF)) api[k] = (...a) => { calls.push([k, ...a]); return Promise.resolve().then(() => impl[k] ? impl[k](...a) : DEF[k]); };
  impl.uploadImage = (n, d) => 'https://img.example/' + n + '/' + d;
  /* 📎 bug-images.js 자리 — 고르기 칸은 env.pickN 장을 든 것처럼 · 올리기는 받은 send 를 차례로 부른다 */
  const imgs = { pickers: [], opened: [], closed: 0 };
  const bugImages = {
    picker: (root, errEl, max) => { const p = { root, errEl, max, count: () => env.pickN, busy: () => env.pickBusy,
      async upload(send, onStep) { const out = []; for (let i = 0; i < env.pickN; i++) { onStep(i + 1, env.pickN); out.push(await send('d' + i)); } return out; } };
      imgs.pickers.push(p); return p; },
    thumbsHtml: (cid, urls) => '<i class="thumbs" data-cid="' + cid + '">' + urls.length + '</i>',
    openViewer: (urls, i) => imgs.opened.push([urls, i]), closeViewer: () => { imgs.closed++; }, viewerOpen: () => false,
  };
  env.imgs = imgs;
  const serverFeatures = { on: (name) => { if (name === 'bugAnon') return !!env.anonFeat; if (name === 'bugLogs') return !!env.logFeat; if (name === 'bugStatusBoard') return !!env.boardFeat; if (name !== 'bugImages') throw new Error('모르는 기능 ' + name); return env.feat; } };
  /* 🩺 화면 조각은 진짜(bug-log-ui.js) — 고르기 칸만 env.logN 개 든 것처럼 · 보관함은 부른 것을 적는다 */
  vm.runInContext(BLU, ctx, { filename: 'bug-log-ui.js' });
  const logUi = ctx.TwBugLogUi.createBugLogUi({ lib: M, safeHtml: SH, enabled: () => !!env.logFeat, packText: async () => null, warn() {} });
  env.logPickers = []; env.kept = new Set(); env.logCalls = [];
  const bugLogUi = Object.assign({}, logUi, { picker: (root, errEl, max) => { const p = { max, count: () => env.logN || 0, busy: () => !!env.logBusy, async upload(send) { const o = []; for (let i = 0; i < env.logN; i++) o.push(await send({ kind: 'diag' })); return o; } }; env.logPickers.push(p); return p; } });
  const lc = (k, r) => async (...a) => { env.logCalls.push([k, ...a]); if (env.logImpl && env.logImpl[k]) return env.logImpl[k](...a); return r; };
  const bugLogs = { start: lc('start'), reset: () => { env.logCalls.push(['reset']); }, keepFor: lc('keepFor'), checkOne: lc('checkOne'), checkAll: lc('checkAll'), settle: lc('settle'), revoke: lc('revoke'),
    has: (x) => env.kept.has(x), onSent: (fn) => { env.sent = fn; } };
  /* 📋 현황판 창 자리 — 받기는 env.board() · 연 것 · 닫은 수만 적는다(창은 sim-bug-status-board.js) */
  env.boardLoads = 0; env.boardShown = [];
  const statusBoard = { load: async () => { env.boardLoads++; return env.board(); }, show: (items, write) => { env.boardShown.push({ items, write }); env.boardOpen = true; }, hide: () => { env.boardOpen = false; }, isOpen: () => !!env.boardOpen };
  /* 📘 도움말 찾기 자리 — 찾은 제목 · 연 것만 적는다(찾기는 sim-bug-help.js). 열면 도움말 탭으로 옮긴다 */
  env.helpAsked = []; env.helpOpened = [];
  const bugHelp = { find: async (t) => { env.helpAsked.push(t); return env.help ? env.help() : null; }, open: (h) => { env.helpOpened.push(h); env.leaveAsked = env.hooks.call('leaveGuard', () => {}); if (!env.leaveAsked) el('mhPageBugreport').classList.remove('on'); } };
  const ui = ctx.TwBugBoardUi.createBugBoardUi({ bugApi: api, lib: M, apiErrors: { notify: (e) => env.common.push(e.code) }, notifyError: (c) => { env.codes.push(c); return true; },
    toast: (m) => env.toasts.push(m), escHtml: (s) => SH.text(s), safeHtml: SH, isAdmin: () => env.admin, bugReportLink: () => env.link || '', rtOn: (k, fn) => { env.rt.push([k, fn]); return () => {}; }, getMyUserId: () => env.me === undefined ? 'uA' : env.me,
    serverFeatures, bugImages, bugLogs, bugLogUi, bugHelp, statusBoard });
  const clickAct = (act, ds, text) => { const b = mkEl('btn'); b.dataset = Object.assign({ act }, ds || {}); b.textContent = text || ''; els.bbDetailView._L.click[0]({ target: { closest: (s) => s === '[data-act]' ? b : null } }); return b; };
  const clickRow = (id) => els.bbRows._L.click[0]({ target: { closest: (s) => s === '.bb-row[data-id]' ? { dataset: { id } } : null } });
  return { env, el, ui, api, impl, calls, n, ctx, flts, tab, clickAct, clickRow };
}

const star = '<span class="bb-star" title="내가 쓴 글">★</span>';
async function judgeUi(src) {
  if (!quiet) say('§4 화면 굴리기');
  {
    const b = boot(src);
    b.tab.click(); await flush();
    chk(/로그인 뒤에 볼 수 있어요/.test(b.el('bbRows').innerHTML) && b.n('list') === 0 && b.n('badge') === 0, '로그인 전(시작 전) — «로그인 뒤에 볼 수 있어요» · 요청 0');
    b.el('bbWriteBtn')._L.click[0](); await flush();
    chk(b.env.toasts.includes('로그인 뒤에 쓸 수 있어요') && b.n('quota') === 0, '  글쓰기도 «로그인 뒤에» · 요청 0');
    await b.ui.start(); await flush();
    chk(b.n('badge') === 1 && b.env.rt.length === 1 && b.env.rt[0][0] === 'notification' && b.tab.kids[0] && b.tab.kids[0].textContent === '2' && b.el('bbMineDot').classList.contains('on'),
      '시작(bugBadge) — 배지 한 번 받아 탭 · 내 글 점에 그림 · realtime 알림 하나 건다');
    b.env.rt[0][1]({ kind: 'notification', resync: false }); await flush();
    const before = b.n('badge');
    b.env.rt[0][1]({ kind: 'notification', resync: true }); await flush();
    chk(before === 1 && b.n('badge') === 2, '  realtime 이 오래 끊겼다 붙으면(resync) 한 번 더 받는다 · 그냥 알림은 안 받는다(우편 쪽이 부른다)');
    b.impl.badge = () => 0; await b.ui.refreshBadge();
    chk(b.tab.kids[0].style.display === 'none' && !b.el('bbMineDot').classList.contains('on'), '  0 이면 배지 · 점이 안 보인다');
    chk(b.env.timers === 0, '타이머 0 — 배지를 되풀이해서 받지 않는다(부팅 setTimeout 걷음)');
  }
  {
    const b = boot(src); await b.ui.start();
    b.impl.list = (f) => ({ items: [row('B-1', { mine: true, unseen: true }), row('B-2', { vis: 'prv', anon: true, title: '남의 비밀' })], next: 'c1' });
    b.impl.notices = () => [row('N-1', { notice: true, byAdmin: true, title: '공지글' })];
    b.tab.click(); await flush();
    const h = b.el('bbRows').innerHTML;
    chk(h.indexOf('공지글') >= 0 && h.indexOf('공지글') < h.indexOf('제목B-1') && /새 답변/.test(h) && b.calls.find(c => c[0] === 'list').slice(1).join() === 'all,,8',
      '전체 1쪽 — 공지(따로 받음)가 위 · 내 글의 «새 답변» · list(all, 커서 없음, 8)');
    chk(/class="bb-row locked"[^>]*>[\s\S]*남의 비밀[\s\S]*익명/.test(h) && !/data-id="B-2"/.test(h), '  남의 비공개 글 — 제목 · «익명» 만 · 누를 수 없음');
    const line = (n) => h.slice(h.indexOf('data-id="' + n + '"')).split('<div class="bb-who">')[0];
    chk(/<div class="bb-st"><span class="bb-chip[^>]*>[^<]*<\/span><span class="bb-new">새 답변<\/span><\/div>/.test(line('B-1')) && h.split('새 답변').length === 2, '★ «새 답변» 은 상태 표시 바로 아래 · 안 본 답변이 있는 내 글에만');
    chk(line('B-1').includes('<div class="bb-title mine">') && line('B-1').includes('제목B-1</span>' + star) && h.split('bb-star').length === 2 && !line('N-1').includes('bb-title mine'), '★ 내 글만 굵은 제목 · 제목 끝 별(칸 밖이라 긴 제목에도 남는다)');
    chk(b.el('bbNext').disabled === false && b.el('bbPrev').disabled === true && b.el('bbPageNo').textContent === '1', '  다음 쪽 있음 → [다음] 켜짐 · 1쪽이라 [이전] 꺼짐');
    b.el('bbNext')._L.click[0](); await flush();
    chk(b.calls.filter(c => c[0] === 'list').pop()[2] === 'c1' && b.n('notices') === 1 && b.el('bbPageNo').textContent === '2', '  [다음] — 서버 커서로 · 2쪽엔 공지를 다시 받지 않는다');
    b.impl.notices = () => { throw apiErr(503, 'X'); };
    b.el('bbPrev')._L.click[0](); await flush();
    chk(/제목B-1/.test(b.el('bbRows').innerHTML) && b.env.codes.length === 0 && b.env.common.length === 0, '공지 받기 실패 — 목록은 그대로 · 번호 없음(목록이 주인)');
  }
  {
    const b = boot(src); await b.ui.start();
    b.impl.list = () => { throw apiErr(400, 'BUG_INVALID'); };
    b.tab.click(); await flush();
    chk(/목록을 불러오지 못했어요/.test(b.el('bbRows').innerHTML) && /data-act="retry"/.test(b.el('bbRows').innerHTML) && b.env.codes.join() === 'E-BUG-01' && b.el('bbNext').disabled,
      '못 받음 — «목록을 불러오지 못했어요 [다시 시도]» + E-BUG-01 한 번 · [다음] 꺼짐');
    b.impl.list = () => ({ items: [], next: null });
    b.el('bbRows')._L.click[0]({ target: { closest: (s) => s === '[data-act="retry"]' ? {} : null } }); await flush();
    chk(/아직 제보가 없어요/.test(b.el('bbRows').innerHTML), '  [다시 시도] → 다시 받기 · 빈 목록은 «아직 제보가 없어요»(못 받음과 다른 화면)');
    b.flts[1]._L.click[0](); await flush();
    chk(/아직 쓴 제보가 없어요/.test(b.el('bbRows').innerHTML) && b.flts[1].classList.contains('on'), '  내 글 빈 목록 — «아직 쓴 제보가 없어요»');
    b.impl.list = () => { throw apiErr(401, 'AUTH_REQUIRED'); };
    b.flts[0]._L.click[0](); await flush();
    chk(b.env.common.join() === 'AUTH_REQUIRED' && b.env.codes.join() === 'E-BUG-01', '  공통 code(로그인 풀림)는 공통 번호로 · E-BUG-01 은 더 안 낸다');
  }
  {
    const b = boot(src); await b.ui.start();
    const slow = defer();
    b.impl.list = (f) => f === 'all' ? slow.p : { items: [row('M-1', { mine: true })], next: null };
    b.tab.click(); await flush();
    b.flts[1]._L.click[0](); await flush();
    slow.res({ items: [row('A-1')], next: 'zz' }); await flush();
    chk(/제목M-1/.test(b.el('bbRows').innerHTML) && !/제목A-1/.test(b.el('bbRows').innerHTML) && b.el('bbNext').disabled, '필터 gen — 늦게 온 옛 필터(전체) 답은 버린다(내 글 화면 · [다음] 그대로)');
  }
  {
    const b = boot(src); await b.ui.start();
    const cases = [[apiErr(404, 'BUG_NOT_FOUND'), /지워졌거나 없는 제보예요/], [apiErr(403, 'BUG_PRIVATE'), /비공개 제보예요/]];
    for (const [e, re] of cases) { b.impl.detail = () => { throw e; }; b.clickRow('B-1'); await flush(); chk(re.test(b.el('bbDetailView').innerHTML) && b.env.codes.length === 0, '글 열기 ' + e.code + ' — ' + re.source + ' · 번호 없음'); }
    b.impl.detail = () => { throw apiErr(400, 'BUG_INVALID'); };
    b.clickRow('B-1'); await flush();
    chk(/제보를 불러오지 못했어요/.test(b.el('bbDetailView').innerHTML) && /data-act="reload"/.test(b.el('bbDetailView').innerHTML) && b.env.codes.join() === 'E-BUG-02', '  그 밖 — «못 불러왔어요 [다시 시도]» + E-BUG-02');
    b.impl.detail = (n) => post(n, { mine: true, answeredAt: 5, canReply: true });
    b.clickAct('reload'); await flush();
    chk(b.n('seen') === 1 && b.calls.find(c => c[0] === 'seen')[1] === 'B-1' && b.n('badge') === 2 && /본문B-1/.test(b.el('bbDetailView').innerHTML), '  [다시 시도] → 받음 · 답변 달린 내 글이면 봤음 한 번 → 배지 다시 받기');
    b.impl.detail = (n) => post(n, { mine: false, answeredAt: 5 });
    b.clickRow('B-2'); await flush();
    chk(b.n('seen') === 1, '  남의 글은 봤음을 보내지 않는다');
    const slow = defer();
    b.impl.detail = (n) => n === 'B-5' ? slow.p : post(n);
    b.clickRow('B-5'); b.clickRow('B-6'); await flush();
    slow.res(post('B-5')); await flush();
    chk(/본문B-6/.test(b.el('bbDetailView').innerHTML) && !/본문B-5/.test(b.el('bbDetailView').innerHTML), '글 gen — 늦게 온 앞 글(B-5) 답은 버린다');
    b.impl.detail = (n) => post(n, { mine: true, canReply: true });
    b.clickRow('B-7'); await flush();
    const dc = b.n('detail');
    b.ctx._bugBoardRefreshBadge('B-8'); await flush();
    const other = b.n('detail');
    b.ctx._bugBoardRefreshBadge('B-7'); await flush();
    chk(other === dc && b.n('detail') === dc + 1, '새 답변 우편 — 배지 다시 받기 · 보고 있는 그 글이면 글도 다시 받는다(다른 글이면 안 받음)');
  }
  {
    const b = boot(src); await b.ui.start();
    b.impl.quota = () => ({ dailyMax: 5, usedToday: 5 });
    b.el('bbWriteBtn')._L.click[0](); await flush();
    chk(b.el('bbWSubmit').disabled === true && /5건 모두 썼어요/.test(b.el('bbWErr').textContent), '글쓰기 — 다 썼으면 [등록] 꺼짐 · 안내');
    b.impl.quota = () => ({ dailyMax: 5, usedToday: 2 });
    b.el('bbWriteBtn')._L.click[0](); await flush();
    chk(b.el('bbWSubmit').disabled === false && b.el('bbWSubmit').textContent === '등록 (오늘 3건 남음)', '  «등록 (오늘 3건 남음)»');
    b.impl.quota = () => { throw apiErr(400, 'BUG_INVALID'); };
    b.el('bbWriteBtn')._L.click[0](); await flush();
    chk(b.env.codes.join() === 'E-BUG-07' && b.el('bbWSubmit').disabled === false && b.el('bbWSubmit').textContent === '등록', '  남은 수 못 받음 — E-BUG-07 · [등록] 은 켜 둔다');
    b.env.admin = true; const q0 = b.n('quota');
    b.el('bbWriteBtn')._L.click[0](); await flush();
    chk(b.n('quota') === q0, '  관리자는 남은 수를 묻지 않는다(상한 없음)');
    b.env.admin = false; b.env.codes.length = 0;
    b.el('bbWTitle').value = ''; b.el('bbWBody').value = 'b'; b.el('bbWCat').value = 'bug'; b.el('bbWEnv').checked = false;
    const submit = () => b.el('bbWSubmit')._L.click[0]({ currentTarget: b.el('bbWSubmit') });
    await submit();
    chk(b.n('write') === 0 && b.el('bbWErr').textContent === '제목을 적어 주세요', '[등록] 입력 확인에 걸리면 요청 0');
    b.el('bbWTitle').value = 't';
    const slow = defer(); b.impl.write = () => slow.p;
    submit(); submit(); await flush();
    chk(b.n('write') === 1 && b.calls.find(c => c[0] === 'write')[1].cat === 'bug', '[등록] 연타 — 보내는 동안 한 번만');
    slow.res({ number: 'B-1113-1' }); await flush();
    chk(b.env.toasts.includes('🐞 제보를 등록했어요') && b.calls.filter(c => c[0] === 'detail').pop()[1] === 'B-1113-1', '  성공 — 토스트 · 그 글을 연다');
    /* 성공하면 글을 연다(글쓰기 칸이 닫힘) — 다시 글쓰기를 열어 같은 글로 보낸다. 🔎 비슷한 제보 찾기는 글쓰기 칸이 떠 있을 때만 이어 간다 */
    delete b.impl.quota; b.el('bbWriteBtn')._L.click[0](); await flush(); b.env.codes.length = 0;   // 위에서 남은 수를 못 받게 한 것은 되돌린다
    b.el('bbWriteView').style.display = ''; b.el('bbWTitle').value = 't'; b.el('bbWBody').value = 'b'; b.el('bbWCat').value = 'bug'; b.el('bbWEnv').checked = false;
    b.impl.write = () => { throw apiErr(429, 'BUG_DAILY_LIMIT'); };
    await submit(); await flush(20);   // 🔎 비슷한 제보 찾기(목록 두 쪽)를 거쳐 보낸다 — 기다림이 몇 번 더 있다
    chk(b.el('bbWErr').textContent === M.GUIDE_TEXT.BUG_DAILY_LIMIT && b.env.codes.length === 0 && b.el('bbWTitle').value === 't', '  429 하루 상한 — 안내 문구(번호 없음) · 입력 그대로');
    b.impl.write = () => { throw apiErr(400, 'BUG_INVALID'); };
    await submit(); await flush(20);
    chk(b.env.codes.join() === 'E-BUG-03' && b.el('bbWSubmit').disabled === false, '  그 밖 — E-BUG-03 한 번 · [등록] 다시 켬');
  }
  {
    /* 📘 올리기 전 도움말 안내 */
    const H = { title: '연결이 풀려요 <b>', text: '답 <i>', page: '5-7', anchor: 's4' };
    const mk = async () => { const b = boot(src); await b.ui.start(); b.el('mhPageBugreport').classList.add('on'); b.el('bbWriteBtn')._L.click[0](); await flush();
      b.el('bbWTitle').value = '레벨이 안 올라가요'; b.el('bbWBody').value = '본문'; b.el('bbWCat').value = 'bug'; b.env.help = () => H;
      b.submit = async () => { b.el('bbWSubmit')._L.click[0]({ currentTarget: b.el('bbWSubmit') }); await flush(20); }; b.on = () => b.el('bbSimilar').classList.contains('on'); return b; };
    let b = await mk(); await b.submit();
    chk(b.on() && b.n('write') === 0 && b.el('bbHelp').hidden === false && b.el('bbHelpT').textContent === H.title && b.el('bbHelpA').textContent === H.text && b.el('bbHelpT').innerHTML === '' && b.el('bbHelpA').innerHTML === ''
      && b.el('bbSimSub').hidden === true && b.el('bbSimHint').hidden === true && /도움말/.test(b.el('bbSimHead').textContent), '★ 📘 맞는 도움말이 있으면 올리기 전에 답을 보인다(글자로만) · 비슷한 제보 줄은 숨김');
    b.el('bbSimGo')._L.click[0](); await flush(20);
    chk(b.n('write') === 1 && b.env.helpAsked.length === 1, '  [해결 안 됐어요. 제보하기] → 다시 찾지 않고 바로 올린다');
    b = await mk(); b.impl.list = () => ({ items: [row('B-1', { title: '레벨이 안 올라가요' })], next: null }); await b.submit();
    chk(b.on() && b.el('bbHelp').hidden === false && b.el('bbSimSub').hidden === false && b.el('bbSimHint').hidden === false && /data-id="B-1"/.test(b.el('bbSimRows').innerHTML), '★ 📘 비슷한 제보도 있으면 한 창에 같이');
    b = await mk(); b.env.help = null; b.impl.list = () => ({ items: [row('B-1', { title: '레벨이 안 올라가요' })], next: null }); await b.submit();
    chk(b.on() && b.el('bbHelp').hidden === true && b.el('bbSimSub').hidden === true && b.el('bbSimHead').textContent === '🐞 비슷한 제보가 이미 있어요' && b.el('bbSimGo').textContent === '그래도 제보하기', '  비슷한 제보만 있으면 예전 창 그대로');
    b = await mk(); b.env.help = null; await b.submit();
    chk(!b.on() && b.n('write') === 1, '  둘 다 없으면 창 없이 올린다');
    b = await mk(); b.env.admin = true; b.el('bbWNotice').checked = true; await b.submit();
    chk(b.env.helpAsked.length === 0 && b.n('write') === 1, '  공지는 찾지 않고 올린다');
    b = await mk(); await b.submit(); b.el('bbHelpGo')._L.click[0]();
    const gone = b.env.helpOpened[0] === H && b.env.leaveAsked === false && !b.on();
    b.el('mhPageBugreport').classList.add('on'); const lists = b.n('list'); b.tab.click(); await flush();
    chk(gone && b.el('bbWriteView').style.display !== 'none' && b.el('bbWTitle').value === '레벨이 안 올라가요' && b.n('list') === lists && !b.el('bbLeave').classList.contains('on'), '★ 📘 [도움말에서 자세히 보기] — «저장할까요?» 를 묻지 않고 옮기고, 돌아오면 쓰던 글 그대로');
    b.tab.click(); await flush();
    chk(b.el('bbLeave').classList.contains('on') && b.env.hooks.call('leaveGuard', () => {}) === true, '  돌아온 뒤로는 예전처럼 묻는다(한 번만 그냥 돌아온다)');
    b = await mk(); await b.submit(); b.el('bbHelpGo')._L.click[0](); b.ui.reset(); await b.ui.start(); b.tab.click(); await flush();
    chk(b.el('bbWriteView').style.display === 'none', '  그사이 계정을 놓았으면 쓰던 글로 돌아가지 않는다');
    b = await mk(); { const d = defer(); b.env.help = () => d.p; await b.submit(); b.el('bbWCancel')._L.click[0](); d.res(H); await flush(20); }
    chk(!b.on() && b.n('write') === 0, '  찾는 동안 취소를 눌렀으면 늦게 온 도움말을 띄우지도 올리지도 않는다');
  }
  {
    /* 🩺 진단 기록 — 동의 · 보관 · 자동 보내기 신호 · 파일 붙이기 · 운영자 요청 */
    const b = boot(src); const C = (k) => b.env.logCalls.filter(c => c[0] === k);
    const openW = async () => { b.el('bbWriteBtn')._L.click[0](); await flush(); b.el('bbWTitle').value = '기록 제목'; b.el('bbWBody').value = 'b'; b.el('bbWCat').value = 'bug'; b.el('bbWEnv').checked = false; };
    const send = async () => { await b.el('bbWSubmit')._L.click[0]({ currentTarget: b.el('bbWSubmit') }); await flush(20); return b.calls.filter(c => c[0] === 'write').pop()[1]; };
    const box = () => b.el('bbDetailView').innerHTML, open = async (o) => { b.impl.detail = () => post('B-1', o); b.ctx._bugBoardOpen('B-1'); await flush(); };
    const flip = (v) => { b.el('bbWLogs').checked = v; b.el('bbWLogs')._L.change[0](); };
    const ask = { id: 'a1', byAuthor: false, text: 'q', vis: 'pub', at: 1, images: [], logs: [], askLogs: true };
    const full = { mine: true, canReply: true, canLog: true, logMax: 77, logsConsent: true, comments: [ask] };
    await b.ui.start(); await openW(); const p0 = await send(); await open(full); b.ctx._bugBoardRefreshBadge('B-1'); b.env.rt[0][1]({ resync: true }); await flush();
    chk(b.el('bbWLogsBox').hidden === true && !('logsConsent' in p0) && b.env.logCalls.length === 0 && !/진단 기록|bbLogAtt|logsOff/.test(box()), '★ 기능 표가 꺼져 있으면(bugLogs) 칸 · 줄 · 보관 · 확인이 하나도 없다 — 지금 화면 그대로');
    b.env.logFeat = true; b.env.logCalls.length = 0; await b.ui.start(); await openW();
    chk(C('start').length === 1 && C('start')[0][1] === 'uA' && b.el('bbWLogsBox').hidden === false && b.el('bbWLogs').checked === true && /%APPDATA%\\Together Working \(tw-mouse-diag\.log · tw-error\.log\)/.test(b.el('bbWLogsAt').textContent), '켜지면 시작 때 보관본 확인 · 글쓰기에 동의 칸(처음 값 켬 · 파일 위치)');
    chk((await send()).logsConsent === true && C('keepFor').length === 1 && C('keepFor')[0][1] === 'B-9', '★ 동의하고 올리면 그 글 번호로 바로 보관한다');
    await openW(); flip(false);
    chk(b.el('bbWLogs').checked === true && b.el('bbLogsAsk').classList.contains('on'), '★ «오류 · 멈춤» 에서 끄면 한 번 더 묻는다 — 고를 때까지 켜 둔다');
    b.el('bbLogsKeep')._L.click[0](); chk(b.el('bbWLogs').checked === true && !b.el('bbLogsAsk').classList.contains('on'), '  [유지] 는 켠 채로 닫는다');
    flip(false); b.el('bbLogsOff')._L.click[0]();
    chk((await send()).logsConsent === false && C('keepFor').length === 1, '★ [끄기] 뒤 올리면 동의 안 함으로 싣고 보관하지 않는다');
    await openW(); b.el('bbWCat').value = 'suggest'; flip(false);
    chk(b.el('bbWLogs').checked === false && !b.el('bbLogsAsk').classList.contains('on'), '  다른 분류에서는 묻지 않고 꺼진다');
    b.impl.write = () => { throw apiErr(500, 'X'); }; await openW(); await send(); chk(C('keepFor').length === 1, '  제보가 안 올라갔으면 보관하지 않는다'); delete b.impl.write;
    b.env.admin = true; await openW(); b.el('bbWNotice').checked = true; b.el('bbWNotice')._L.change.forEach(f => f({ target: b.el('bbWNotice') }));
    chk(b.el('bbWLogsBox').hidden === true && !('logsConsent' in (await send())), '  공지에는 동의 칸이 없고 싣지도 않는다'); b.env.admin = false;
    b.env.kept.add('B-1'); b.env.logPickers.length = 0; await open(full);
    chk(/운영자가 요청하면 진단 기록을 자동으로 보냅니다\./.test(box()) && /data-act="logsOff"/.test(box()) && !b.env.logPickers.length && C('settle').length && C('settle').pop()[2].canLog === true, '★ 보관본이 있는 내 글 — 받은 글로 바로 보내기를 부르고 · 파일 고르기 칸은 없다');
    b.el('bbRText').value = ''; const dn = b.n('detail'); b.env.sent('B-2'); await flush(); const same = b.n('detail') === dn; b.env.sent('B-1'); await flush();
    const reopened = b.n('detail') === dn + 1; b.el('bbRText').value = '쓰던 답글'; b.env.sent('B-1'); await flush();
    chk(same && reopened && b.n('detail') === dn + 1, '★ 자동으로 보낸 뒤 보고 있는 글만 다시 받는다 · 답글을 쓰던 중이면 그대로 둔다');
    b.el('bbRText').value = ''; b.env.kept.clear(); await open(full); b.env.logN = 1; const dn2 = b.n('detail'); b.env.sent('B-1'); await flush();
    chk(b.n('detail') === dn2, '★ 파일만 고른 답글도 쓰던 답글 — 글을 다시 그려 고른 것을 지우지 않는다'); b.env.logN = 0;
    b.env.feat = true; await open(Object.assign({}, full, { canAttach: true, imageMax: 2 })); b.env.pickN = 1; const dnP = b.n('detail'); b.env.sent('B-1'); await flush();
    chk(b.n('detail') === dnP, '★ 사진만 고른 답글도 마찬가지'); b.env.pickN = 0; b.env.feat = false; b.env.kept.add('B-1'); await open(full); b.env.toasts.length = 0; b.el('bbRText').value = '쓰던 답글'; const dn3 = b.n('detail');
    const x = b.clickAct('logsOff'); await flush();
    chk(C('revoke').length === 1 && C('revoke')[0][1] === 'B-1' && b.env.toasts.includes('진단 기록 보내기를 그만뒀어요') && x.parentNode.gone === 1 && b.n('detail') === dn3, '[그만두기] — 거두고 그 줄을 걷는다(쓰던 답글은 그대로)');
    b.env.logImpl = { revoke: () => { throw apiErr(400, 'X'); } }; b.env.codes.length = 0; const y = b.clickAct('logsOff'); await flush();
    chk(b.env.codes.join() === 'E-BUG-11' && y.disabled === false, '  실패하면 E-BUG-11 · 다시 누를 수 있다'); b.env.logImpl = null;
    b.env.kept.clear(); await open(Object.assign({}, full, { status: 'fixed' })); const doneBox = box(); await open(Object.assign({}, full, { mine: false, canReply: false, canLog: false, logsConsent: null })); 
    chk(!/logsOff/.test(doneBox) && !/logsOff|bbLogAtt/.test(box()) && /운영자가 진단 기록을 요청했어요<\/div>/.test(box()), '  해결된 글 · 남의 글에는 동의 줄이 없다 · 남에게는 «요청했어요» 까지만');
    await open(full); b.env.logN = 1;
    chk(/진단 기록 보내기에 동의한 제보예요\./.test(box()) && /아래 답글에 파일을 붙일 수 있어요/.test(box()) && b.env.logPickers.pop().max === 77, '★ 이 PC 에 보관본이 없으면 파일 고르기 칸(서버 상한)');
    b.el('bbRText').value = '붙임'; b.env.codes.length = 0; b.calls.length = 0; b.impl.uploadLog = () => { throw apiErr(400, 'BUG_LOG_INVALID'); }; b.clickAct('reply', {}, '답글 등록'); await flush(12);
    chk(b.n('uploadLog') === 1 && b.n('reply') === 0 && b.env.codes.join() === 'E-BUG-10', '★ 기록을 못 올리면 답글을 보내지 않는다 · E-BUG-10'); delete b.impl.uploadLog;
    b.clickAct('reply', {}, '답글 등록'); await flush(12);
    chk(b.calls.find(c => c[0] === 'reply')[2].logIds.join() === 'L1', '  올렸으면 번호를 답글에 싣는다'); b.env.logN = 0;
    b.env.admin = true;
    await open({ logsConsent: true, comments: [Object.assign({}, ask, { byAuthor: true, askLogs: false, logs: [{ id: 'L', kind: 'error', size: 2048, from: 1, to: 2 }] })] }); const A1 = box();
    await open({ logsConsent: false }); const A2 = box(); await open({ logsConsent: null }); const A3 = box();
    chk(/진단 기록: 동의함/.test(A1) && /글쓴이 앱이 켜지면 자동으로 와요/.test(A1) && /오류 기록 2KB · /.test(A1) && /웹 관리자에서 받을 수 있어요/.test(A1) && /진단 기록: 동의 안 함/.test(A2) && /다음 답글에 붙일 수 있어요/.test(A2) && !/동의함|동의 안 함/.test(A3) && /id="bbALogs"/.test(A3),
      '★ 운영자 — 동의 표시와 요청 칸 · 받은 기록의 종류 · 크기 · 모르면 동의 표시를 꾸미지 않는다');
    b.el('bbAText').value = '주세요'; b.el('bbAStatus').value = 'checking'; b.el('bbAAsk').checked = false; b.el('bbALogs').checked = true; b.clickAct('answer'); await flush();
    chk(b.calls.filter(c => c[0] === 'answer').pop()[2].askLogs === true, '  체크하면 답변에 기록 요청을 싣는다');
    b.env.logCalls.length = 0; b.ctx._bugBoardRefreshBadge('B-7'); b.env.rt[0][1]({ resync: true }); await flush(); b.ui.reset();
    chk(C('checkOne').length === 1 && C('checkOne')[0][1] === 'B-7' && C('checkAll').length === 1 && C('reset').length === 1, '★ 답변 알림이 온 글 · 다시 붙었을 때 확인 · 계정을 놓으면 비운다');
  }
  {
    const b = boot(src); await b.ui.start();
    b.impl.detail = () => post('B-1', { mine: true, anon: true, name: '실명이' }); b.ctx._bugBoardOpen('B-1'); await flush(); const m1 = b.el('bbDetailView').innerHTML;
    b.impl.detail = () => post('B-1', { anon: true, name: '실명이' }); b.env.admin = true; b.ctx._bugBoardOpen('B-1'); await flush(); const m2 = b.el('bbDetailView').innerHTML; b.env.admin = false;
    chk(m1.includes('제목B-1' + star) && /<span>익명 · /.test(m1) && !m1.includes('실명이') && !m2.includes('bb-star') && m2.includes('익명 · ') && !m2.includes('실명이'), '★ 익명으로 올린 글 — 본인에게도 관리자에게도 «익명» · 별은 본인에게만');
  }
  {
    /* 글을 열자마자 목록으로 — 목록 답이 «봤음» 보다 먼저 온 때 */
    const b = boot(src), w = defer(); await b.ui.start();
    b.impl.list = () => ({ items: [row('B-1', { mine: true, unseen: true }), row('B-5', { mine: true, unseen: true })], next: null });
    b.impl.detail = () => post('B-1', { mine: true, answeredAt: 5 }); b.impl.seen = () => w.p;
    b.ctx._bugBoardOpen('B-1'); await flush(); b.clickAct('back'); await flush();
    const n0 = b.el('bbRows').innerHTML.split('새 답변').length - 1; w.res(); await flush(); const h1 = b.el('bbRows').innerHTML;
    chk(n0 === 2 && h1.split('새 답변').length === 2 && h1.indexOf('새 답변') > h1.indexOf('data-id="B-5"'), '★ 본 글의 «새 답변» 은 서버에 적힌 순간 목록에서 지운다 · 다른 글 것은 그대로');
  }
  {
    /* 목록을 받는 중에 «봤음» 이 끝난 때 — 옛 목록을 그리지 않고, 앞서 만들어진 답의 «새 답변» 도 붙이지 않는다 */
    const b = boot(src), w = defer(), l = defer(), mineRows = () => ({ items: [row('B-1', { mine: true, unseen: true }), row('B-5', { mine: true, unseen: true })], next: null }); await b.ui.start();
    b.impl.list = mineRows; b.tab.click(); await flush();
    b.impl.detail = () => post('B-1', { mine: true, answeredAt: 5 }); b.impl.seen = () => w.p;
    b.ctx._bugBoardOpen('B-1'); await flush(); b.impl.list = () => l.p; b.clickAct('back'); await flush();
    w.res(); await flush(); const mid = b.el('bbRows').innerHTML; l.res(mineRows()); await flush(); const end = b.el('bbRows').innerHTML;
    chk(/불러오는 중/.test(mid) && !/data-id=/.test(mid), '★ 목록을 받는 중에 봤음이 끝나도 «불러오는 중…» 그대로 · 앞 목록을 그리지 않는다');
    chk(end.split('새 답변').length === 2 && end.indexOf('새 답변') > end.indexOf('data-id="B-5"'), '★ 봤음보다 먼저 만들어진 목록 답이 늦게 와도 본 글에는 붙지 않는다');
    b.impl.list = mineRows; b.tab.click(); await flush();
    chk(b.el('bbRows').innerHTML.split('새 답변').length === 3, '  그 뒤 새로 받은 목록의 새 답변은 다시 보인다');
  }
  {
    /* 📋 [제보하기] → 현황판이 먼저 */
    const mk = async () => { const b = boot(src); await b.ui.start(); b.env.boardFeat = true; b.el('bbWriteView').style.display = 'none'; b.write = async () => { b.el('bbWriteBtn')._L.click[0](); await flush(); }; b.wrote = () => b.el('bbWriteView').style.display !== 'none'; return b; };
    let b = await mk(); b.env.boardFeat = false; b.env.board = () => [{}]; await b.write();
    chk(b.env.boardLoads === 0 && b.wrote(), '★ 📋 기능 표가 꺼져 있으면(bugStatusBoard) 요청 없이 바로 글쓰기 — 지금 그대로');
    b = await mk(); b.env.board = () => [{ id: 'a' }]; await b.write();
    chk(b.env.boardShown.length === 1 && !b.wrote() && b.n('quota') === 0 && b.el('bbWriteBtn').disabled === false, '★ 📋 올라간 것이 있으면 글쓰기보다 현황판이 먼저');
    const esc = () => { const ev = { key: 'Escape', defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }; b.env.keys.forEach(f => f(ev)); return ev.defaultPrevented; };
    const first = esc(), closed = !b.env.boardOpen, second = esc();
    chk(first && closed && !second && !b.wrote(), '  Esc — 현황판만 닫고, 닫힌 뒤 Esc 는 건드리지 않는다(마이홈 닫기로)');
    await b.write();
    b.env.boardShown[1].write(); await flush();
    chk(b.wrote() && !b.env.boardOpen, '  [여기 없어요. 제보하기] → 글쓰기');
    b = await mk(); b.env.board = () => []; await b.write();
    chk(b.env.boardShown.length === 0 && b.wrote() && b.env.codes.length === 0, '★ 📋 비어 있으면 창 없이 바로 글쓰기');
    b = await mk(); b.env.board = () => { throw Object.assign(new Error('x'), { code: 'SHAPE' }); }; await b.write();
    chk(b.env.codes.join() === 'E-BUG-13' && b.wrote() && b.el('bbWriteBtn').disabled === false, '★ 📋 못 받으면 E-BUG-13 을 알리고 글쓰기(제보를 막지 않는다)');
    b = await mk(); let d = defer(); b.env.board = () => d.p; await b.write();
    const waiting = b.el('bbWriteBtn').disabled;
    b.clickRow('B-1'); await flush(); d.res([{ id: 'a' }]); await flush();
    chk(waiting && b.env.boardShown.length === 0 && b.el('bbWriteBtn').disabled === false, '  받는 동안 단추를 끄고, 그새 글을 열었으면 늦게 온 현황판을 버린다');
    b = await mk(); d = defer(); b.env.board = () => d.p; await b.write();
    b.el('bbListView').offsetParent = null; d.rej(new Error('x')); await flush();
    chk(!b.wrote() && b.env.codes.length === 0 && b.env.common.length === 0 && b.el('bbWriteBtn').disabled === false, '  받는 동안 탭 · 마이홈을 닫았으면 알림도 글쓰기도 없다');
    b = await mk(); d = defer(); b.env.board = () => d.p; await b.write(); b.ui.reset(); d.res([{ id: 'a' }]); await flush();
    chk(b.env.boardShown.length === 0, '  계정을 놓은 뒤 온 답은 버린다');
  }
  {
    /* 🙈 공개 제보 익명 — 서버가 받고(bugAnon) · 공개 · 공지 아님일 때만 체크가 보이고, 고른 것만 싣는다 */
    const b = boot(src); await b.ui.start();
    const openW = async () => { b.el('bbWriteBtn')._L.click[0](); await flush(); b.el('bbWTitle').value = '익명 제목'; b.el('bbWBody').value = 'b'; b.el('bbWCat').value = 'bug'; b.el('bbWEnv').checked = false; };
    const send = async () => { await b.el('bbWSubmit')._L.click[0]({ currentTarget: b.el('bbWSubmit') }); await flush(20); return b.calls.filter(c => c[0] === 'write').pop(); };
    await openW();
    chk(b.el('bbWAnonRow').hidden === true, '★ 서버 기능 표가 꺼져 있으면(bugAnon) 익명 체크가 안 보인다 — 지금 화면 그대로');
    b.el('bbWAnon').checked = true;   // 숨은 체크가 켜져 있어도
    const w0 = await send();
    chk(!!w0 && !('anon' in w0[1]), '  꺼진 동안은 숨은 체크가 켜져 있어도 싣지 않는다');
    b.env.anonFeat = true; await openW();
    chk(b.el('bbWAnonRow').hidden === false && b.el('bbWAnon').checked === false, '켜지면 공개 글에 체크가 보이고 처음 값은 끔');
    const w1 = await send();
    chk(!!w1 && !('anon' in w1[1]), '  체크 안 하면 지금처럼 이름이 보이는 글(anon 없음)');
    await openW(); b.el('bbWAnon').checked = true;
    const w2 = await send();
    chk(!!w2 && w2[1].anon === true && w2[1].vis === 'pub', '★ 체크하면 공개 글에 anon: true');
    await openW(); b.el('bbWAnon').checked = true; b.env.pickVis('prv');
    chk(b.el('bbWAnonRow').hidden === true && b.el('bbWAnon').checked === false, '★ 비공개를 고르면 체크가 숨고 꺼진다(비공개는 원래 «익명»)');
    b.env.pickVis('pub');
    chk(b.el('bbWAnonRow').hidden === false && b.el('bbWAnon').checked === false, '  다시 공개로 — 체크는 끈 채로 다시 보인다');
    b.env.admin = true; await openW(); b.el('bbWAnon').checked = true; b.el('bbWNotice').checked = true; b.el('bbWNotice')._L.change.forEach(f => f({ target: b.el('bbWNotice') }));
    const w3 = await send();
    chk(b.el('bbWAnonRow').hidden === true && !!w3 && !('anon' in w3[1]) && w3[1].notice === true, '  공지를 고르면 체크가 숨고 싣지 않는다(공지는 운영진 글)');
    b.env.admin = false;
  }
  {
    const b = boot(src); await b.ui.start();
    b.impl.detail = (n) => post(n, { mine: true, canReply: true, version: 7 });
    b.clickRow('B-1'); await flush();
    const h = b.el('bbDetailView').innerHTML;
    chk(/답글 달기/.test(h) && /data-act="vis" data-vis="prv">/.test(h) && /data-act="like"/.test(h), '내 글 — 답글 칸 · 공개 범위 버튼(답변 없으면 켜짐) · 👍');
    b.el('bbRText').value = '';
    b.clickAct('reply'); await flush();
    chk(b.n('reply') === 0 && b.el('bbRErr').textContent === '답글을 적어 주세요', '[답글] 빈 글이면 요청 0');
    b.el('bbRText').value = ' 아직 그래요 ';
    const slow = defer(); b.impl.reply = () => slow.p;
    b.clickAct('reply'); b.clickAct('reply'); await flush();
    const rc = b.calls.find(c => c[0] === 'reply');
    chk(b.n('reply') === 1 && rc[1] === 'B-1' && rc[2].text === '아직 그래요' && rc[2].status === 'unfixed', '[답글] 연타 한 번 · 고른 상태(기본 «해결 안 됨»)와 함께');
    const d0 = b.n('detail'); slow.res(); await flush();
    chk(b.env.toasts.includes('답글을 등록했어요') && b.n('detail') === d0 + 1, '  성공 — 글 다시 받기');
    b.impl.reply = () => { throw apiErr(429, 'BUG_REPLY_TOO_SOON'); };
    b.el('bbRText').value = 'x'; b.clickAct('reply'); await flush();
    chk(b.el('bbRErr').textContent === '잠시 뒤에 다시 등록해 주세요' && b.env.codes.length === 0, '  10초 간격 — 안내(번호 없음)');
    b.impl.reply = () => { throw apiErr(400, 'BUG_INVALID'); };
    b.clickAct('reply'); await flush();
    chk(b.env.codes.join() === 'E-BUG-04', '  그 밖 — E-BUG-04');
    b.env.codes.length = 0;
    b.impl.like = () => { throw apiErr(400, 'BUG_INVALID'); };
    let lb = b.clickAct('like'); await flush();
    chk(b.env.codes.join() === 'E-BUG-05' && lb.disabled === false, '👍 실패 — E-BUG-05 · 버튼 다시 켬 · 다시 보내지 않음(' + b.n('like') + '번)');
    b.impl.like = undefined;
    lb = b.clickAct('like'); await flush();
    chk(b.n('like') === 2 && lb.textContent === '👍 나도 겪었어요 9' && lb.classList.contains('on') && lb.disabled === true,
      '  성공 — 눌린 모양 · 서버가 돌려준 수(본 수 3 + 1 이 아니라 9)');
    b.env.codes.length = 0;
    { const x = b.el('bbDetailView').innerHTML, head = x.slice(x.indexOf('bb-dhead'), x.indexOf('bb-dmeta'));
      chk(/class="bb-dtitle">[^<]*(<span class="bb-star"[^>]*>★<\/span>)?<\/span><button class="bb-btn bb-vis"[^>]*data-act="vis"[^>]*>[^<]*<\/button><\/div>/.test(head) && x.split('data-act="vis"').length === 2 && x.indexOf('bb-vis-note') < x.indexOf('bb-body'), '공개 범위 버튼은 제목 줄 오른쪽 끝에 하나 · 안내는 바로 아래'); }
    b.impl.setVis = () => { throw apiErr(409, 'BUG_VIS_LOCKED'); };
    b.clickAct('vis', { vis: 'prv' }); await flush();
    chk(b.calls.find(c => c[0] === 'setVis').slice(1).join() === 'B-1,7,prv' && b.el('bbVErr').textContent === M.BUG_VIS_LOCKED && b.env.codes.length === 0,
      '공개 범위 — setVis(번호, 받은 판, prv) · 답변이 그새 달림(BUG_VIS_LOCKED) → 안내');
    const d1 = b.n('detail');
    b.impl.setVis = () => { throw apiErr(409, 'CONCURRENT_UPDATE'); };
    b.clickAct('vis', { vis: 'prv' }); await flush();
    chk(b.n('detail') === d1 + 1 && b.env.codes.length === 0 && b.env.common.length === 0, '  그사이 글이 바뀜(CONCURRENT_UPDATE) → 번호 없이 글 다시 받기');
    b.impl.setVis = () => { throw apiErr(400, 'BUG_INVALID'); };
    b.clickAct('vis', { vis: 'prv' }); await flush();
    chk(b.env.codes.join() === 'E-BUG-06', '  그 밖 — E-BUG-06');
    b.impl.setVis = undefined;
    b.clickAct('vis', { vis: 'prv' }); await flush();
    chk(b.env.toasts.includes('비공개로 바꿨어요'), '  성공 — 토스트 · 글 다시 받기');
    b.impl.detail = (n) => post(n, { mine: true, canReply: true, comments: [{ id: 'c1', byAuthor: false, text: '답', kakao: null, vis: 'pub', st: '', at: 2 }] });
    b.clickRow('B-1'); await flush();
    chk(/data-act="vis" data-vis="prv" disabled>/.test(b.el('bbDetailView').innerHTML) && /운영자 답변이나 내 답글이 달린 글은/.test(b.el('bbDetailView').innerHTML), '  답변이 달린 글은 버튼을 흐리게 · 까닭');
  }
  /* 📎 답글 사진 — 서버 기능 표(bugImages)가 꺼지면 아무것도 안 그리고 안 싣는다 · 켜지면 사진 먼저 올리고 그 주소를 답글에 */
  {
    const IMG = M.BUG_IMG_TEXT;
    const ask = { id: 'a1', byAuthor: false, text: '사진 주세요', kakao: null, vis: 'pub', st: '', at: 2, askImages: true, images: [], imageN: 0, imagesGone: false };
    const rep = (o) => Object.assign({ id: 'c2', byAuthor: true, text: '여기요', kakao: null, vis: 'pub', st: 'unfixed', at: 3, askImages: false, images: [], imageN: 0, imagesGone: false }, o);
    const mineAsked = (n) => post(n, { mine: true, canReply: true, canAttach: true, imageMax: 3, comments: [ask, rep({ images: ['https://img.example/a.jpg', 'https://img.example/b.jpg'], imageN: 2 })] });
    {
      const b = boot(src); await b.ui.start();
      b.impl.detail = mineAsked; b.env.pickN = 2;
      b.clickRow('B-1'); await flush();
      const h = b.el('bbDetailView').innerHTML;
      chk(!/id="bbAtt"/.test(h) && !/bb-ask-note/.test(h) && !/class="thumbs"/.test(h) && b.env.imgs.pickers.length === 0,
        '📎 기능 꺼짐(bugImages false) — 고르기 칸 · 요청 표시 · 사진 줄 모두 안 그림');
      b.el('bbRText').value = '답글'; b.clickAct('reply'); await flush();
      const rc = b.calls.find(c => c[0] === 'reply');
      chk(b.n('uploadImage') === 0 && !!rc && Array.isArray(rc[2].images) && rc[2].images.length === 0, '  [답글] 사진 올리기 0 · 답글의 사진 없음');
      b.env.admin = true; b.clickRow('B-1'); await flush();
      chk(!/id="bbAAsk"/.test(b.el('bbDetailView').innerHTML), '  관리자 답변 칸에 «사진 첨부 요청» 없음');
      b.el('bbAText').value = '답'; b.clickAct('answer'); await flush();
      const ac = b.calls.find(c => c[0] === 'answer');
      chk(!!ac && ac[2].askImages === false, '  답변에 사진 요청을 싣지 않음');
    }
    {
      const b = boot(src); b.env.feat = true; await b.ui.start();
      b.impl.detail = mineAsked; b.env.pickN = 2;
      b.clickRow('B-1'); await flush();
      const h = b.el('bbDetailView').innerHTML;
      chk(/id="bbAtt"/.test(h) && h.includes(IMG.askedMine(3)) && /class="thumbs" data-cid="c2">2</.test(h) && b.env.imgs.pickers.length === 1 && b.env.imgs.pickers[0].root === b.el('bbAtt') && b.env.imgs.pickers[0].max === 3,
        '📎 기능 켜짐 · 내 글 · canAttach — 고르기 칸을 만들고 · 요청 표시(내 글 문구) · 내 답글 사진 줄');
      b.el('bbRText').value = '사진 붙여요';
      b.env.pickBusy = true; b.clickAct('reply'); await flush();
      chk(b.el('bbRErr').textContent === IMG.wait && b.n('uploadImage') === 0 && b.n('reply') === 0, '  줄이는 중이면 «잠시 뒤에» · 요청 0');
      b.env.pickBusy = false;
      const btn = b.clickAct('reply', null, '답글 등록'); await flush();
      const ups = b.calls.filter(c => c[0] === 'uploadImage'), rc = b.calls.find(c => c[0] === 'reply');
      const iUp = b.calls.findIndex(c => c[0] === 'uploadImage'), iRe = b.calls.findIndex(c => c[0] === 'reply');
      chk(ups.length === 2 && ups.every(c => c[1] === 'B-1') && !!rc && iUp < iRe && rc[2].images.join() === 'https://img.example/B-1/d0,https://img.example/B-1/d1',
        '  [답글] 사진 두 장을 그 글 번호로 먼저 올리고 · 받은 주소를 차례대로 답글에');
      const b2 = boot(src); b2.env.feat = true; await b2.ui.start();
      b2.impl.detail = mineAsked; b2.env.pickN = 1;
      b2.clickRow('B-1'); await flush();
      b2.impl.uploadImage = () => { throw Object.assign(new Error('x'), { code: 'IMAGE_UPLOAD' }); };
      b2.el('bbRText').value = '사진'; const bt = b2.clickAct('reply', null, '답글 등록'); await flush();
      chk(b2.env.codes.join() === 'E-BUG-09' && b2.n('reply') === 0 && bt.disabled === false && bt.textContent === '답글 등록', '  사진을 못 올림 — E-BUG-09 · 답글은 안 보냄 · 버튼 되살림');
      b2.impl.uploadImage = undefined; b2.impl.reply = () => { throw apiErr(409, 'BUG_IMAGES_NOT_ASKED'); };
      b2.clickAct('reply'); await flush();
      chk(b2.el('bbRErr').textContent === M.GUIDE_TEXT.BUG_IMAGES_NOT_ASKED && b2.env.codes.join() === 'E-BUG-09', '  서버가 «요청 없음» 으로 거절 — 안내 문구(번호 없음)');
      b2.impl.reply = () => { throw apiErr(400, 'BUG_IMAGE_INVALID'); };
      b2.clickAct('reply'); await flush();
      chk(b2.env.codes.join() === 'E-BUG-09,E-BUG-04', '  서버가 사진 주소를 거절 — E-BUG-04');
      b.clickAct('img', { cid: 'c2', i: '1' });
      chk(b.env.imgs.opened.length === 1 && b.env.imgs.opened[0][0].join() === 'https://img.example/a.jpg,https://img.example/b.jpg' && b.env.imgs.opened[0][1] === 1,
        '  작은 그림을 누르면 그 답글의 주소 · 번호로 크게 보기');
      const c0 = b.env.imgs.closed; b.clickAct('back'); await flush();
      chk(b.env.imgs.closed > c0, '  목록으로 가면 크게 보기를 닫는다');
    }
    {
      const b = boot(src); b.env.feat = true; await b.ui.start();
      b.impl.detail = (n) => post(n, { mine: true, canReply: true, canAttach: false, comments: [ask] });
      b.clickRow('B-1'); await flush();
      chk(!/id="bbAtt"/.test(b.el('bbDetailView').innerHTML) && b.el('bbDetailView').innerHTML.includes(IMG.asked) && !b.el('bbDetailView').innerHTML.includes('아래 답글에'),
        '📎 canAttach 아님(이미 사진 답글을 달았음 등) — 고르기 칸 없음 · 요청 표시는 일반 문구');
      b.el('bbRText').value = '답글'; b.clickAct('reply'); await flush();
      chk(b.n('uploadImage') === 0 && b.calls.find(c => c[0] === 'reply')[2].images.length === 0, '  [답글] 사진 없이');
      b.impl.detail = (n) => post(n, { comments: [ask, rep({ id: 'c3', imageN: 3 }), rep({ id: 'c4', imageN: 2, imagesGone: true })] });
      b.clickRow('B-2'); await flush();
      const h = b.el('bbDetailView').innerHTML;
      chk(h.includes(IMG.hidden(3)) && h.includes(IMG.expired) && !/class="thumbs"/.test(h), '  남의 글 — 주소 없이 수만 오면 «🔒 사진 3장» · 지운 사진은 «보관 기간이 지나»');
    }
    {
      const b = boot(src); b.env.feat = true; b.env.admin = true; await b.ui.start();
      b.impl.detail = (n) => post(n, { lastAnswerIso: '2026-12-01T00:00:00Z' });
      b.clickRow('B-1'); await flush();
      chk(/id="bbAAsk"/.test(b.el('bbDetailView').innerHTML), '📎 관리자 답변 칸 — «사진 첨부 요청» 칸');
      b.el('bbAText').value = '사진 주세요'; b.el('bbAAsk').checked = true; b.clickAct('answer'); await flush();
      chk(b.calls.find(c => c[0] === 'answer')[2].askImages === true, '  체크하고 등록 — askImages true');
      b.clickRow('B-1'); await flush();
      b.el('bbAText').value = '그냥 답'; b.el('bbAAsk').checked = false; b.clickAct('answer'); await flush();
      chk(b.calls.filter(c => c[0] === 'answer')[1][2].askImages === false, '  안 체크 — askImages false');
    }
  }
  {
    const b = boot(src); await b.ui.start();
    const slow = defer(); b.impl.list = () => slow.p;
    b.tab.click(); await flush();
    b.el('bbWriteBtn')._L.click[0](); await flush();
    chk(b.el('bbWriteView').style.display === '', '  (글쓰기 열림)');
    b.ui.reset();
    slow.res({ items: [row('X-1')], next: null }); await flush();
    chk(b.api.resets === 1 && !/제목X-1/.test(b.el('bbRows').innerHTML) && /로그인 뒤에 볼 수 있어요/.test(b.el('bbRows').innerHTML) && b.el('bbWriteView').style.display === 'none',
      'reset — provider reset · 늦게 온 목록 답 버림 · 글쓰기 닫힘');
    chk(!b.tab.kids.length || b.tab.kids[0].style.display === 'none', '  배지 안 보임');
    b.tab.click(); await flush();
    chk(b.n('list') === 1, '  reset 뒤엔(다음 시작 전) 받지 않는다');
  }
  {
    const b = boot(src); b.env.admin = true; await b.ui.start();
    b.impl.list = () => ({ items: [row('B-3', { vis: 'prv', anon: true, authorReplied: true })], next: null });
    b.tab.click(); await flush();
    chk(/data-id="B-3"/.test(b.el('bbRows').innerHTML) && /✍ 글쓴이 답글/.test(b.el('bbRows').innerHTML), '관리자 — 비공개 글도 누를 수 있고 «✍ 글쓴이 답글» 표시');
    b.impl.detail = (n) => post(n);
    b.clickRow('B-3'); await flush();
    chk(/class="bb-no">B-3</.test(b.el('bbDetailView').innerHTML) && /답변 달기 \(관리자\)/.test(b.el('bbDetailView').innerHTML), '  글 번호 · 답변 칸(관리자)');
  }
  {
    /* 관리자 [답변 등록] — 본 마지막 답변 시각을 실어 보낸다 · 겹치면 글 다시 받고 쓴 글은 칸에 둔다 */
    const b = boot(src); b.env.admin = true; await b.ui.start();
    b.impl.detail = (n) => post(n, { lastAnswerIso: '2026-11-10T02:00:00Z' });
    b.clickRow('B-3'); await flush();
    b.el('bbAText').value = '  '; b.el('bbAStatus').value = 'fixed';
    b.clickAct('answer'); await flush();
    chk(b.n('answer') === 0 && b.el('bbAErr').textContent === '답변을 적어 주세요', '관리자 [답변 등록] — 빈 글이면 요청 0');
    b.el('bbAText').value = ' 고쳤어요 ';
    const slow = defer(); b.impl.answer = () => slow.p;
    b.clickAct('answer'); b.clickAct('answer'); await flush();
    const ac = b.calls.find(c => c[0] === 'answer');
    chk(b.n('answer') === 1 && ac[1] === 'B-3' && JSON.stringify(ac[2]) === JSON.stringify({ seenLastAnswerAt: '2026-11-10T02:00:00Z', text: '고쳤어요', status: 'fixed', kakaoLink: '', vis: 'pub', askImages: false, askLogs: false }),
      '  연타 한 번 · answer(번호, { 글을 열 때 받은 시각 · 글 · 상태 · 링크 없음 · 공개 })');
    const d0 = b.n('detail'); slow.res(); await flush();
    chk(b.env.toasts.includes('답변을 등록했어요') && b.n('detail') === d0 + 1 && b.env.codes.length === 0, '  성공 — 토스트 · 글 다시 받기 · 알림은 서버 몫(앱이 우편을 쓰지 않는다)');
    b.env.toasts.length = 0;
    b.el('bbAText').value = '내가 쓴 답';
    b.impl.answer = () => { throw apiErr(409, 'BUG_ANSWER_CONFLICT'); };
    b.impl.detail = (n) => { b.el('bbAText').value = ''; return post(n, { lastAnswerIso: '2026-11-10T03:00:00Z' }); };   // 다시 그리면 칸이 비는 것을 흉내
    const d1 = b.n('detail');
    b.clickAct('answer'); await flush();
    chk(b.env.toasts.join() === M.ANSWER_CONFLICT_TEXT && b.n('detail') === d1 + 1 && b.el('bbAText').value === '내가 쓴 답' && b.env.codes.length === 0 && b.env.common.length === 0,
      '  다른 관리자가 먼저 답함(409) — 번호 없이 안내 · 글 다시 받기 · 쓴 글은 칸에 그대로');
    b.impl.answer = () => { throw apiErr(400, 'BUG_PRIVATE_ANSWER_ONLY'); };
    b.clickAct('answer'); await flush();
    chk(b.el('bbAErr').textContent === M.GUIDE_TEXT.BUG_PRIVATE_ANSWER_ONLY && b.env.codes.length === 0, '  비공개 글의 공개 답변(400) — 안내(번호 없음)');
    b.impl.answer = () => { throw apiErr(400, 'BUG_INVALID'); };
    b.clickAct('answer'); await flush();
    chk(b.env.codes.join() === 'E-BUG-20' && b.el('bbAText').value === '내가 쓴 답', '  그 밖 — E-BUG-20 · 쓴 글 그대로');
    b.impl.answer = () => { throw apiErr(401, 'AUTH_REQUIRED'); };
    b.env.codes.length = 0; b.clickAct('answer'); await flush();
    chk(b.env.common.join() === 'AUTH_REQUIRED' && b.env.codes.length === 0, '  공통 code(로그인 풀림)는 공통 번호로');
    b.impl.answer = undefined; b.el('bbAKakao').value = 'http://evil.example/'; b.el('bbAKk').classList.add('on');
    const a0 = b.n('answer'); b.clickAct('answer'); await flush();
    chk(b.n('answer') === a0 && b.el('bbAErr').textContent === M.KAKAO_LINK_RULE, '  오픈카톡 주소가 아니면 요청 0 · 안내');
    b.el('bbAKakao').value = 'https://open.kakao.com/o/x'; b.clickAct('answer'); await flush();
    chk(b.calls.filter(c => c[0] === 'answer').pop()[2].kakaoLink === 'https://open.kakao.com/o/x', '  링크 칸이 켜져 있으면 링크를 같이 보낸다');
    b.impl.detail = (n) => post(n, { vis: 'prv' }); b.clickRow('B-4'); await flush();
    b.el('bbAText').value = '비공개 답'; b.el('bbAKk').classList.remove('on'); b.clickAct('answer'); await flush();
    chk(b.calls.filter(c => c[0] === 'answer').pop()[2].vis === 'prv', '  비공개 글은 늘 비공개 답변으로 보낸다');
    b.env.link = 'https://open.kakao.com/o/default'; b.el('bbAKakao').value = '';
    b.clickAct('kakao'); await flush();
    chk(b.el('bbAKakao').value === 'https://open.kakao.com/o/default' && b.n('reportConfig') === 0, '  [💬 오픈카톡] — 원격 설정의 기본 주소로 칸 채움(요청 0)');
    b.env.admin = false; const a1 = b.n('answer'); b.clickAct('answer'); await flush();
    chk(b.n('answer') === a1, '  관리자가 아니면(화면 깃발) 보내지 않는다');
  }
  {
    /* 관리자 오픈카톡 기본 링크 폼 — 열 때 받고(판) · 저장 때 그 판 · 그사이 바뀌면 다시 받아 칸 채움 */
    const b = boot(src); await b.ui.start();
    const form = b.el('mhBugEditForm'), input = b.el('mhBugLinkInput'), msg = b.el('mhBugEditMsg');
    const open = async () => { b.el('mhBugEditBtn')._L.click[0](); await flush(); };
    const save = async () => { b.el('mhBugSaveBtn')._L.click[0](); await flush(); };
    form.style.display = 'none';
    await open();
    chk(b.n('reportConfig') === 0 && form.style.display === 'none', '링크 폼 — 관리자가 아니면 열지 않고 요청 0');
    b.env.admin = true; await open();
    chk(b.n('reportConfig') === 1 && form.style.display === 'block' && input.value === 'https://open.kakao.com/o/a', '  관리자 — 열 때 설정을 받아 칸에 지금 링크');
    input.value = 'http://evil.example/'; await save();
    chk(b.n('saveReportLink') === 0 && msg.textContent === M.KAKAO_LINK_RULE, '  오픈카톡 주소가 아니면 저장 요청 0');
    input.value = ' https://open.kakao.com/o/new '; await save();
    const sc = b.calls.find(c => c[0] === 'saveReportLink');
    chk(sc[1].version === 3 && sc[1].notice === '안내' && sc[2] === 'https://open.kakao.com/o/new' && form.style.display === 'none' && b.env.toasts.includes('오픈카톡 기본 링크를 저장했어요'),
      '  저장 — 열 때 받은 판 · 안내 글을 그대로 넘긴다 · 토스트 · 폼 닫음');
    await open();
    b.impl.saveReportLink = () => { throw apiErr(409, 'CONCURRENT_UPDATE'); };
    b.impl.reportConfig = () => ({ version: 9, notice: '새 안내', link: 'https://open.kakao.com/o/other' });
    input.value = 'https://open.kakao.com/o/mine'; b.env.codes.length = 0; await save();
    chk(input.value === 'https://open.kakao.com/o/other' && msg.textContent === M.CONFIG_CONFLICT_TEXT && form.style.display === 'block' && b.env.codes.length === 0 && b.env.common.length === 0,
      '  그사이 다른 곳에서 바꿈(409) — 다시 받아 칸 채움 · «다른 곳에서 바꾼 내용을 받아왔어요» · 번호 없음');
    b.impl.saveReportLink = () => { throw apiErr(400, 'OPS_INVALID_VALUE'); };
    input.value = 'https://open.kakao.com/o/z'; await save();
    chk(b.env.codes.join() === 'E-BUG-22' && b.el('mhBugSaveBtn').disabled === false, '  그 밖 — E-BUG-22 · [저장] 다시 켬');
    form.style.display = 'none'; b.impl.reportConfig = () => { throw apiErr(400, 'BUG_INVALID'); }; b.env.codes.length = 0;
    await open();
    chk(b.env.codes.join() === 'E-BUG-21' && form.style.display === 'none', '  설정 받기 실패 — E-BUG-21 · 폼은 열지 않는다');
    b.impl.reportConfig = undefined; await open();
    chk(form.style.display === 'block', '  (다시 엶)');
    b.ui.reset();
    chk(form.style.display === 'none', '  reset — 폼을 닫는다');
  }
}

say('§6-2 비슷한 제보 · 📝 임시저장 (bug-board.js 를 실제로 돌린다)');
{
  const W = M.titleWords, Sim = M.titleSimilarity;
  chk(W('레벨이 안 올라가요').join() === '레벨,올라가' && W('키보드 입력이 안돼요').join() === '키보드,입력' && W('라이선스 문의').join() === '라이선스',
    '제목 낱말 — 조사 · 말끝 · 흔한 말(문의 · 안돼요)을 뗀다');
  chk(W('').length === 0 && W(null).length === 0 && W('오류 버그 문제').length === 0 && W('!!! ???').length === 0, '  빈 제목 · 흔한 말뿐 · 기호뿐 → 낱말 없음');
  chk(Sim('레벨이 안 올라가요', '레벨이 안올라요') >= M.BUG_SIMILAR_MIN && Sim('맥에서 키보드 인식 안됨', '키보드 인식 오류') >= M.BUG_SIMILAR_MIN
    && Sim('좌석 간격이 넓어요', '여전히 좌석 간격이 넓습니다') >= M.BUG_SIMILAR_MIN, '★ 띄어쓰기 · 말끝 · 앞뒤 말이 달라도 같은 문제는 비슷함');
  chk(Sim('레벨이 안 올라가요', '플레이리스트 재생이 안 돼요') < M.BUG_SIMILAR_MIN && Sim('라이선스 문의', '') === 0 && Sim('', '') === 0, '  다른 문제 · 빈 제목은 비슷하지 않다');
  const items = [
    { id: 'a', ts: 5, title: '레벨이 안올라요' }, { id: 'b', ts: 9, title: '레벨이 안 올라요' }, { id: 'c', ts: 7, title: '레벨이 안 오르는 것 같아요' },
    { id: 'd', ts: 8, title: '레벨이 안 올라요', notice: true }, { id: 'e', ts: 6, title: '플레이리스트 재생이 안 돼요' }, { id: 'f', ts: 4, title: '레벨 안 올라요' },
    { id: 'i', ts: 1, title: '레벨이 안 올라가요 ㅠ' }, { id: 'b', ts: 9, title: '레벨이 안 올라요' }, { id: 'g', ts: 3, title: '' }, { id: 'h', ts: 2 }, null,
  ];
  const got = M.similarPosts('레벨이 안 올라가요', items).map(it => it.id);
  chk(M.BUG_SIMILAR_MAX === 3 && got.length === 3 && !got.includes('d') && !got.includes('e') && new Set(got).size === 3, '★ 고르기 — 많아야 3줄 · 공지 · 다른 문제 · 제목 없는 글은 빼고 · 같은 글은 한 번만(' + got.join() + ')');
  chk(M.similarPosts('레벨이 안 올라가요', items, 1).length === 1 && M.similarPosts('', items).length === 0 && M.similarPosts('레벨', null).length === 0, '  상한 1 · 빈 제목 · 받은 글 없음');
  chk(M.BUG_SIMILAR_FETCH >= 1 && M.BUG_SIMILAR_FETCH <= 20, '  비교할 글 수는 서버 목록 limit 상한(20) 안');
  /* mutation test — 규칙을 망가뜨린 모듈로 다시 고르면 위 판정이 깨지는가 */
  const mut = (from, to) => (BB.includes(from) ? loadMod(BB.replace(from, to)) : null);
  const red = (X) => {
    if (!X) return false;   // 바꿔 칠 글을 못 찾음 — 조용히 «통과» 하지 않게 빨강
    const g = X.similarPosts('레벨이 안 올라가요', items).map(it => it.id);
    const g2 = X.similarPosts('플레이리스트 재생 문제', items).map(it => it.id);
    return g.length !== 3 || g.includes('d') || g.includes('e') || new Set(g).size !== 3 || g2.join() !== 'e' || X.titleWords('키보드 입력이 안돼요').join() !== '키보드,입력' || X.titleWords('맥 키보드 입력 오류').join() !== '키보드,입력';
  };
  chk(!red(M), '  (mutation test 기준) 지금 규칙은 통과');
  chk(red(mut('it.id && !it.notice && typeof', 'it.id && typeof')), 'mutation: 공지를 안 빼면 빨강');
  chk(red(mut('.slice(0, lim).map(x => x.it)', '.map(x => x.it)')), 'mutation: 3줄 상한을 빼면 빨강');
  chk(red(mut('!seen.has(it.id) && seen.add(it.id)', 'true')), 'mutation: 같은 글을 두 번 넣으면 빨강');
  chk(red(mut('w.length >= 2 && !SIM_STOP.has(w)', 'w.length >= 2')), 'mutation: 흔한 말을 안 떼면 빨강');

  chk(M.BUG_DRAFT_KEY === 'tw.bugDrafts' && M.BUG_DRAFT_MAX === 3, '📝 이 PC 저장 키 tw. 접두사 · 최대 3개');
  const one = (id, ts, t, b) => ({ id, ts, cat: 'bug', title: t, body: b || '', vis: 'pub' });
  const raw = JSON.stringify({ owner: 'CA', items: [one('a', 1, '처음'), one('b', 3, '셋째'), one('c', 2, '', '본문만'), one('d', 4, '', ' '), one('e', 5, '다섯'), { id: 'f' }, null] });
  const R = M.draftsRead(raw, 'CA');
  chk(R.length === 3 && R.map(d => d.id).join() === 'e,b,c', '★ 읽기 — 빈 글 · 모양 틀린 줄은 버리고 · 최근 것부터 · 많아야 3개(' + R.map(d => d.id).join() + ')');
  chk(M.draftsRead(raw, 'CB').length === 0 && M.draftsRead(raw, '').length === 0, '★ 다른 계정(주인 코드가 다름) · 주인 모름이면 빈 것 — 앞 사람 글이 안 보인다');
  chk(M.draftsRead('{깨짐', 'CA').length === 0 && M.draftsRead(null, 'CA').length === 0 && M.draftsRead('[]', 'CA').length === 0, '  깨진 저장본 · 없음 → 빈 것(던지지 않음)');
  const big = M.draftsRead(JSON.stringify({ owner: 'CA', items: [one('x', 1, '가'.repeat(99), '나'.repeat(3000))] }), 'CA')[0];
  chk(big.title.length === M.BUG_TITLE_MAX && big.body.length === M.BUG_BODY_MAX, '  제목 · 본문은 상한까지만 남긴다');
  let L = [];
  const e0 = M.draftsSave(L, { title: ' ', body: '' }, 1, 'n0');
  chk(e0.ok === false && e0.reason === 'empty', '저장 — 빈 글은 저장하지 않는다');
  for (const [t, ts, id] of [['하나', 10, 'n1'], ['둘', 20, 'n2'], ['셋', 30, 'n3']]) L = M.draftsSave(L, { title: t, body: '', vis: t === '하나' ? 'prv' : 'pub' }, ts, id).list;
  chk(L.length === 3 && L[0].id === 'n3' && L.find(d => d.id === 'n1').vis === 'prv', '  새 글 셋 — 최근 것부터 · 공개 범위도 남긴다');
  const full = M.draftsSave(L, { title: '넷', body: '' }, 40, 'n4');
  chk(full.ok === false && full.reason === 'full', '★ 3개가 찼으면 새 글은 저장하지 않는다');
  const r1 = M.draftsSave(L, { id: 'n1', title: '하나 고침', body: '본문' }, 50, 'n5');
  chk(r1.ok && r1.id === 'n1' && r1.list.length === 3 && r1.list[0].id === 'n1', '★ 불러온 글을 다시 저장하면 그 칸을 덮는다(3개가 차 있어도 · 맨 위로)');
  L = M.draftsRemove(r1.list, 'n2');
  chk(L.length === 2 && !L.some(d => d.id === 'n2') && M.draftsRemove(L, 'zz').length === 2, '  지우기 — 그 글만 · 없는 id 는 그대로');
  const back = M.draftsRead(M.draftsWrite(L, 'CA'), 'CA');
  chk(back.length === 2 && back[0].id === 'n1' && back[0].body === '본문', '  저장본으로 쓰고 다시 읽으면 같다');
  const ld = { cat: 'bug', title: '제목', body: '본문', vis: 'pub' };
  chk(M.draftDirty({ title: '', body: ' ' }, null) === false && M.draftDirty({ title: '제목', body: '' }, null) === true
    && M.draftDirty(Object.assign({}, ld), ld) === false && M.draftDirty(Object.assign({}, ld, { vis: 'prv' }), ld) === true,
    '★ «쓰던 글» — 비었으면 아님 · 새 글이면 맞음 · 불러온 그대로면 아님 · 고쳤으면 맞음');
  const redD = (X) => {
    if (!X) return false;
    let l = []; for (const t of ['1', '2', '3']) l = X.draftsSave(l, { title: t }, Number(t), 'k' + t).list;
    return X.draftsRead(raw, 'CB').length !== 0 || X.draftsSave(l, { title: '4' }, 4, 'k4').ok !== false || X.draftDirty(Object.assign({}, ld), ld) !== false;
  };
  const an = M.draftsRead(JSON.stringify({ owner: 'CA', items: [Object.assign(one('p', 1, '공개 익명'), { anon: true }), Object.assign(one('q', 2, '비공개'), { vis: 'prv', anon: true }), one('r', 3, '보통')] }), 'CA');
  chk(an.find(d => d.id === 'p').anon === true && an.find(d => d.id === 'q').anon === false && an.find(d => d.id === 'r').anon === false,
    '★ 임시저장에 익명 체크도 남긴다(다시 불러와도 이름이 보이는 채로 올라가지 않게) · 비공개 · 옛 저장본은 끔');
  chk(M.draftDirty(Object.assign({}, ld, { anon: true }), Object.assign({}, ld, { anon: false })) === true && M.draftDirty(Object.assign({}, ld, { anon: false }), Object.assign({}, ld, { anon: false })) === false,
    '  익명 체크만 바꿔도 «쓰던 글»');
  chk(!redD(M), '  (mutation test 기준) 지금 규칙은 통과');
  const redA = (X) => !X || X.draftsRead(JSON.stringify({ owner: 'CA', items: [Object.assign(one('p', 1, 'x'), { anon: true })] }), 'CA')[0].anon !== true
    || X.draftDirty(Object.assign({}, ld, { anon: true }), Object.assign({}, ld, { anon: false })) !== true;
  chk(!redA(M) && redA(mut(", anon: d.vis !== 'prv' && d.anon === true });", ' });')), 'mutation: 임시저장이 익명을 안 남기면 빨강');
  chk(redD(mut('|| !owner || v.owner !== owner ', '')), 'mutation: 주인 코드를 안 보면(앞 사람 글이 보임) 빨강');
  chk(redD(mut('if(i < 0 && cur.length >= BUG_DRAFT_MAX) return', 'if(false) return')), 'mutation: 3개 상한을 빼면 빨강');
  chk(redD(mut('  if(!loaded) return true;\n', '  return true;\n')), 'mutation: 불러온 그대로도 «쓰던 글» 로 보면 빨강');

  /* 화면 배선 — 글 위치로 본다(화면 흐름은 §4 가짜 DOM 이 돌린다) */
  const fnSrc = (name) => (UI.match(new RegExp('function ' + name + '\\([^)]*\\)\\{[\\s\\S]*?\\n  \\}')) || [''])[0];
  const sw = fnSrc('submitWrite');
  chk(/if\(!notice && !skipSimilar\)\{/.test(sw) && sw.indexOf('similarTo(p.title)') > sw.indexOf('lib.checkPost(p)') && sw.indexOf('similarTo(p.title)') < sw.indexOf('bugApi.write(p)'),
    '★ [등록] — 입력 확인 뒤 · 올리기 전에 비슷한 제보를 찾는다(공지 · [그래도 제보하기] 는 건너뜀)');
  chk(/return \[\]; \}\)/.test(sw) && /if\(help \|\| sim\.length\)\{ showBefore\(p\.title\.trim\(\), help, sim\); return; \}/.test(sw) && sw.indexOf('if(!writing() || seq !== writeSeq) return;') < sw.indexOf('if(help || sim.length)'),
    '  못 받으면 창 없이 올리고 · 찾는 동안 떠났으면 버리고 · 있으면 창을 띄우고 멈춘다');
  chk(/bugApi\.list\(f, null, lib\.BUG_SIMILAR_FETCH\)/.test(fnSrc('similarTo')) && /lib\.similarPosts\(title, items\)/.test(fnSrc('similarTo')), '  비교할 글은 서버 목록(미해결 · 전체) 한 쪽씩 — 규칙은 bug-board.js');
  chk(/notifyError\('E-BUG-08', e\)/.test(fnSrc('draftsStore')) && /lib\.draftsRead\(raw, draftOwner\(\)\)/.test(fnSrc('draftsLoad')), '  임시저장 읽기는 계정 코드로 거름 · 쓰기 실패는 E-BUG-08');
  chk(/if\(loaded\)\{ draftsStore\(lib\.draftsRemove\(draftsLoad\(\), loaded\.id\)\); loaded = null; \}/.test(sw) && sw.indexOf('lib.draftsRemove') > sw.indexOf('bugApi.write(p)'),
    '  등록에 성공하면 불러온 임시글을 지운다(실패면 남김)');
  chk(/mhHooks\.on\(mhHooks\.HOOK\.LEAVE_GUARD/.test(UI) && /function askLeave\(lead, next, btns\)\{\n\s*if\(!dirty\(\)\)\{ next\(\); return; \}/.test(UI), '★ 마이홈을 닫거나 탭을 옮길 때 쓰던 글이 있으면 묻는다 · 없으면 바로');
  chk(/'tw\.bugDrafts',/.test(read('account.js') || ''), '  계정을 놓으면 임시저장도 지운다(ACCOUNT_LOCAL_KEYS)');
  chk(/id="bbDrafts"/.test(HTML) && /id="bbWDraft"/.test(HTML) && /id="bbLeave"/.test(HTML) && /id="bbSimilar"/.test(HTML), 'html — 임시저장 목록 · [임시저장] · «저장할까요?» · «비슷한 제보» 칸');
}

say('§6 바깥 주소 열기');
{
  /* 누르기 처리(openDetailLink)를 꺼내 실제로 부른다 — 가짜 companion · 진짜 safe-html */
  const grab = (src, name) => { const i = src.indexOf('function ' + name + '('); if (i < 0) return null; let k = src.indexOf('{', i), d = 0; for (; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); } return null; };
  const runLink = (uiSrc, target, hasCompanion = true) => {
    const fn = grab(uiSrc, 'openDetailLink'); if (!fn) return null;
    const opened = [];
    const win = hasCompanion ? { companion: { openBrowser: (u) => opened.push(u) } } : {};
    const f = new Function('window', 'companion', 'lib', 'safeHtml', fn + '\nreturn openDetailLink;')(win, win.companion, M, SH);
    let handled, threw = false;
    try { handled = f({ target: target }); } catch (_) { threw = true; }
    return { opened, handled, threw };
  };
  const tgt = (sel, ds) => ({ closest: (q) => (q === sel ? { dataset: ds } : null) });
  const link = (u) => tgt('.ext-link[data-url]', { url: u });
  const ok = runLink(UI, link('https://x.example/a?b=1&c=2'));
  chk(!!ok && ok.handled && ok.opened.join() === 'https://x.example/a?b=1&c=2', '주소 칸을 누르면 그 주소를 기본 브라우저(openBrowser)로 한 번 — 처리했다고 돌려준다');
  const bad = ['javascript:alert(1)', '', 'https://x.example/' + 'a'.repeat(2049), '//evil.example/x'].map(u => runLink(UI, link(u)));
  chk(bad.every(r => r && r.handled && r.opened.length === 0), '  javascript: · 빈 값 · 상한 넘음 · 스킴 없는 주소는 열지 않는다(다시 거름)');
  const kk = runLink(UI, tgt('[data-kakao]', { kakao: 'https://open.kakao.com/o/abc' })), kkBad = runLink(UI, tgt('[data-kakao]', { kakao: 'https://evil.example' }));
  chk(!!kk && kk.opened.join() === 'https://open.kakao.com/o/abc' && kkBad.opened.length === 0, '  오픈카톡 버튼은 오픈카톡 주소만');
  const none = runLink(UI, { closest: () => null }), noComp = runLink(UI, link('https://x.example/a'), false);
  chk(!!none && none.handled === false && !!noComp && !noComp.threw && noComp.handled, '  다른 곳을 누르면 false(버튼 처리로) · companion 이 없어도 던지지 않는다');
  const broke = runLink(UI.replace("const url = safeHtml.safeUrl(ln.dataset.url, 'link');", 'const url = ln.dataset.url;'), link('javascript:alert(1)'));
  chk(!!broke && broke.opened.length === 1, '  mutation test — 다시 거르기를 빼면 javascript: 가 열린다 → 위 판정이 빨강');
  chk(/\$\('bbDetailView'\)\.addEventListener\('click', \(e\) => \{\n\s*if\(openDetailLink\(e\)\) return;/.test(UI), '  상세 화면 누르기가 이 처리를 먼저 거친다');
  chk(/const linked = \(s\) => safeHtml\.linkify\(s\);/.test(UI) && /'<div class="bb-body">' \+ linked\(d\.body\)/.test(UI) && (UI.match(/<div class="bb-ans-t">' \+ linked\(a\.text\)/g) || []).length === 2,
    '본문 · 운영자 답변 · 글쓴이 답글의 주소는 linkify 로 누를 수 있는 칸이 된다');
}
chk(/\.ext-link\{[^}]*cursor:pointer/.test(HTML), '  주소 칸 모양(.ext-link — 밑줄 · 손가락)은 공용 스타일');

(async () => {
  await judgeUi(UI);
  say('§7 mutation test — 하나라도 못 잡으면 빨강');
  const breaks = [
    ['목록 gen 비교를 뺌', UI.replace('if(g !== listGen) return;   // 그사이', 'if(false) return;   // 그사이'), '늦은 옛 필터 답이 덮음'],
    ['글 gen 비교를 뺌', UI.replace('if(g !== postGen) return;   // 그사이', 'if(false) return;   // 그사이'), '늦은 앞 글 답이 덮음'],
    ['[등록] busy 를 뺌', UI.replace("    if(busy) return;\n    const err = $('bbWErr');", "    const err = $('bbWErr');"), '연타 두 번'],
    ['시작에 배지 타이머를 넣음', UI.replace('    return refreshBadge();\n  }', '    setTimeout(refreshBadge, 5000);\n    return refreshBadge();\n  }'), '자동 되풀이'],
    ['목록 실패 번호를 뺌', UI.replace("      report(e, 'list');\n", ''), '못 받음이 조용함'],
    ['👍 를 본 수 + 1 로 그림', UI.replace("btn.textContent = '👍 나도 겪었어요 ' + r.likeN;", "btn.textContent = '👍 나도 겪었어요 ' + (Number(cur.post.likeN || 0) + 1);"), '서버 수를 안 봄'],
    ['답변에 본 시각을 안 실음', UI.replace('seenLastAnswerAt: post.lastAnswerIso', 'seenLastAnswerAt: null'), '겹침을 서버가 못 가림'],
    ['겹친 뒤 쓴 글을 안 되살림', UI.replace("          $('bbAText').value = text;\n", ''), '쓴 글이 사라짐'],
    ['답변 busy 를 뺌', UI.replace('    if(busy || !cur || !cur.post || !admin()) return;\n    const number = cur.number, post', '    if(!cur || !cur.post || !admin()) return;\n    const number = cur.number, post'), '연타 두 번'],
    ['답변 쓰기가 관리자 깃발을 안 봄', UI.replace('!cur.post || !admin()) return;\n    const number = cur.number, post', '!cur.post) return;\n    const number = cur.number, post'), '일반 사용자 화면이 보냄'],
    ['링크 저장에 열 때 받은 판을 안 넘김', UI.replace('bugApi.saveReportLink(linkCfg, link)', 'bugApi.saveReportLink({ version: 0, notice: linkCfg.notice }, link)'), '두 관리자가 덮어씀'],
    ['링크 폼 reset 이 안 닫음', UI.replace("{ const f = $('mhBugEditForm'); if(f) f.style.display = 'none'; }", ''), '다른 계정에 폼이 남음'],
    ['reset 이 provider 를 안 비움', UI.replace('    bugApi.reset(); bugLogs.reset();\n', '    bugLogs.reset();\n'), '앞 계정 배지 · 번호가 남음'],
    ['📘 도움말로 옮길 때도 물음', UI.replace('if(peeking || !pg', 'if(!pg'), '도움말을 보려면 저장부터 해야 함'],
    ['📘 돌아오면 목록으로', UI.replace('    if(keepWrite && writing()){ keepWrite = false; refreshBadge(); return; }', '    '), '쓰던 글이 안 보임'],
    ['📘 돌아온 표시를 안 지움', UI.replace('if(keepWrite && writing()){ keepWrite = false; ', 'if(keepWrite && writing()){ '), '다시 눌러도 안 물음'],
    ['📘 도움말만 있으면 안 띄움', UI.replace('if(help || sim.length)', 'if(sim.length)'), '도움말이 안 보임'],
    ['📋 기능 표를 안 봄', UI.replace("if(!ready || !serverFeatures.on('bugStatusBoard'))", 'if(!ready)'), '서버가 받기 전에 요청'],
    ['📋 비어도 창을 띄움', UI.replace('if(items.length) statusBoard.show(items, openWrite); else openWrite();', 'statusBoard.show(items, openWrite);'), '빈 현황판'],
    ['📋 못 받으면 글쓰기를 막음', UI.replace("report(e, 'board'); openWrite();", "report(e, 'board');"), '제보를 못 함'],
    ['📋 Esc 를 안 받음', UI.replace("      else if(statusBoard.isOpen()){ e.preventDefault(); statusBoard.hide(); }\n", ''), '현황판에서 Esc 가 아무것도 안 닫음'],
    ['📋 늦은 답을 안 버림', UI.replace('if(g !== boardGen) return false; ', ''), '글을 보는 중에 창이 뜸'],
    ['🙈 익명 기능 표를 안 봄', UI.replace("const anonOn = () => serverFeatures.on('bugAnon');", 'const anonOn = () => true;'), '서버가 받기 전에 체크가 보임'],
    ['🙈 숨긴 체크를 안 끔', UI.replace("    if(!on) $('bbWAnon').checked = false;\n", ''), '비공개로 바꿔도 체크가 남음'],
    ['🙈 숨은 체크도 실음', UI.replace("const anonPicked = () => anonShown() && $('bbWAnon').checked;", "const anonPicked = () => $('bbWAnon').checked;"), '꺼진 동안 숨은 체크가 실림'],
    ['🙈 체크를 안 실음', UI.replace('    if(anonPicked()) p.anon = true;\n', ''), '체크해도 이름이 보임'],
    ['🩺 기능 표를 안 물음', UI.replace("const logsOn = () => serverFeatures.on('bugLogs');", 'const logsOn = () => true;'), '꺼져도 확인 요청'],
    ['🩺 동의를 안 실음', UI.replace('    if(agreed !== null) p.logsConsent = agreed;\n', ''), '고른 값이 안 감'],
    ['🩺 올리기 전에 보관', UI.replace('      r = await bugApi.write(p);\n      if(p.logsConsent && at === epoch) await bugLogs.keepFor(r.number);', "      if(p.logsConsent) await bugLogs.keepFor('B-9');\n      r = await bugApi.write(p);"), '안 올라간 글의 보관본'],
    ['🩺 쓰던 답글을 지움', UI.replace('const replying = () => {', 'const replying = () => { return false;'), '답글이 사라짐'],
    ['받는 동안 앞 목록을 남김', UI.replace('nextCursor = null; rows = [];', 'nextCursor = null;'), '다른 필터에 옛 줄이 보임'],
    ['받는 중에 본 글을 잊음', UI.replace('      seenWhile.add(number);\n', ''), '새 답변이 다시 붙음'],
    ['본 글을 계속 기억', UI.replace('seen = seenWhile = new Set();', 'seen = seenWhile;'), '진짜 새 답변이 숨음'],
    ['봤음 뒤 목록을 안 고침', UI.replace("if(old.length) $('bbRows').innerHTML = rows.map(rowHtml).join('');", ''), '본 글에 표시가 남음'],
    ['남의 글에도 별', UI.replace("(d.mine ? MINE_STAR : '')", 'MINE_STAR'), '내 글을 구분 못 함'],
    ['목록의 내 글에 별이 없음', UI.replace("(it.mine ? MINE_STAR : '')", "''"), '익명 글 사이에서 못 찾음'],
    ['📎 고른 사진을 안 셈', UI.replace(' || (pick && pick.count())', ''), '고른 사진이 사라짐'],
    ['🩺 고른 파일을 안 셈', UI.replace(' || (logPick && logPick.count())', ''), '고른 파일이 사라짐'],
    ['🩺 기록 실패 뒤에도 답글을 보냄', UI.replace("        if(cur && cur.number === number) report(e, 'logs', err);\n        return;", "        if(cur && cur.number === number) report(e, 'logs', err);"), '기록 없는 답글'],
    ['🩺 알림이 와도 확인 안 함', UI.replace('    if(number && ready && logsOn()) bugLogs.checkOne(number);\n', ''), '다음에 켤 때까지 안 감'],
    ['📎 기능 표를 안 묻고 켬', UI.replace("const imagesOn = () => serverFeatures.on('bugImages');", 'const imagesOn = () => true;'), '서버가 받기 전에 칸이 열림'],
    ['📎 고르기 칸이 기능 표를 안 봄', UI.replace('((imagesOn() && it.canAttach) ?', '(it.canAttach ?'), '꺼져도 고르기 칸'],
    ['📎 사진 요청을 늘 켬', UI.replace('askImages: ask, askLogs };', 'askImages: true, askLogs };'), '체크 안 해도 요청'],
    ['📎 사진을 안 올리고 답글', UI.replace('    if(p && p.count()){', '    if(false){'), '사진이 안 실림'],
    ['📎 사진 실패를 답글 번호로', UI.replace("report(e, 'image', err);", "report(e, 'reply', err);"), 'E-BUG-09 대신 04'],
    ['📎 사진 실패 뒤에도 답글을 보냄', UI.replace("        if(cur && cur.number === number) report(e, 'image', err);\n        return;", "        if(cur && cur.number === number) report(e, 'image', err);"), '사진 없는 답글이 올라감'],
    ['📎 화면을 바꿔도 크게 보기를 안 닫음', UI.replace(' bugImages.closeViewer();   // 화면을', '   // 화면을'), '사진이 목록 위에 남음'],
  ];
  for (const [name, src, what] of breaks) {
    if (src === UI) { chk(false, name + ' — 바꿀 글을 못 찾음'); continue; }
    quiet = true; qfail = 0;
    try { await judgeUi(src); } catch (_) { qfail++; }
    quiet = false;
    chk(qfail > 0, name + ' → 빨강(' + what + ')');
  }
  say('');
  say(fail ? '문제 ' + fail + '건' : '전부 통과 ✅ — 버그제보 게시판은 서버 경로로 받고 쓰며, 늦은 답 · 연타 · 실패를 화면이 갈래대로 다룬다');
  process.exit(fail ? 1 : 0);
})();
