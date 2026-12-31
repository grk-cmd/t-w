/* sim-bug-help.js — 📘 버그 제보를 올리기 전 도움말 안내(support/bug-help.js)
   실행:  node checks/run.js sim-bug-help
   ★ 왜 — 진짜 버그를 적는데 엉뚱한 도움말이 뜨면 방해만 되고, 도움말을 못 받았다고 제보가 막히면 안 된다.
   ・1절 제목 → 안내 — 실제 검색표 · 앱에 싣는 찾기 규칙으로   ・2절 받기 — 한 번만 · 실패 · 모양   ・3절 연결   ・4절 mutation test
   (창 · 탭 옮기기 흐름은 sim-bug-board.js §4 · 앱 사본이 최신인가는 sim-help-search.js 1절) */
'use strict';
const fs = require('fs');
let fail = 0, pass = 0;
const chk = (ok, msg) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/' + f, 'app/parts/' + f, 'app/parts/support/' + f]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const SRC = read('bug-help.js'), RULE = read('vendor/help-search/help-search.js'), HTML = read('desk-companion-prototype.html'), APP = read('app.js'), IX_SRC = read('hosting/help/search.json'), FB = read('firebase.json');
if (!SRC || !RULE || !HTML || !APP || !IX_SRC || !FB) { console.log('  ? 원본 못 찾음 — bug-help.js · vendor/help-search · HTML · app.js · hosting/help/search.json · firebase.json'); process.exit(2); }
const loadMod = (s) => { const m = { exports: {} }; new Function('module', 'window', s)(m, undefined); return m.exports; };
const IX = JSON.parse(IX_SRC);

function make(src, o) {
  o = o || {};
  const env = { gets: 0, notes: [], opened: [] };
  env.mod = loadMod(src).createBugHelp({ search: loadMod(RULE), isMac: () => !!o.mac, openAt: (p, a) => env.opened.push(p + '#' + a), note: (l) => env.notes.push(l),
    fetchIndex: async (signal) => { env.gets++; env.signal = signal; return o.get ? o.get(env.gets) : IX; } });
  return env;
}
/* 제목 → 나와야 하는 FAQ 제목의 한 토막 */
const HIT = [['포커스 기록이 안 돼요', '포커스 기록이 어느 순간부터'], ['레벨이 안 올라요', '레벨은 어떻게'], ['태블릿 연결이 자꾸 풀려요', '연결이 풀려요'],
  ['영상 볼 때 캐릭터 주변이 까매요', '검게 보여요'], ['경험치바가 사라졌어요', '경험치 바가 안 보여요'], ['노래 추가가 안돼요', '노래 추가하는 법'], ['라이선스 등록이 안됩니다', '라이선스 등록하는 법']];
/* 고쳐야 하는 버그 — 안내가 뜨면 안 된다. 알려진 오답: «친구 목록이 비어 보여요» 는 «친구가 있는 방» FAQ 가 뜬다(표에 넣지 않음) */
const MISS = ['플레이리스트 다음 곡으로 안 넘어가요', '광고 버튼이 다른 버튼을 가려요', '색칠한 도장이 사라졌어요', '뽑은 파츠가 없어졌어요', '복사했다고 뜨는데 복사가 안 돼요', '동물 귀가 계속 움직여요',
  '말풍선이 화면 밖으로 잘려요', '레벨이 갑자기 1이 됐어요', '방에서 튕겼어요', '마이홈 스티커가 저장이 안돼요', '밝기가 너무 어두워요', '클릭이 안 먹혀요 게임 위에서', '안 돼요', 'ㅠㅠ'];

async function judge(src) {
  const r = {};
  const win = make(src), mac = make(src, { mac: true });
  const got = []; for (const [t] of HIT) got.push(await win.mod.find(t));
  r.hit = got.every((h, i) => h && h.title.includes(HIT[i][1]) && h.text.length > 0 && IX.faq.some((f) => f.t === h.text && f.p === h.page && f.a === h.anchor));
  r.tag = got.every((h) => h && !/^\[/.test(h.title));
  const miss = []; for (const t of MISS) miss.push(await win.mod.find(t));
  r.miss = miss.every((h) => h === null);
  const T = '맥에서 타이핑해도 캐릭터가 안 움직여요', m = await mac.mod.find(T), w = await win.mod.find(T);
  r.os = !!m && /^맥에서 타이핑/.test(m.title) && !(w && /^맥/.test(w.title)) && await mac.mod.find('영상 볼 때 캐릭터 주변이 까매요') === null;
  r.once = win.gets === 1 && win.signal instanceof AbortSignal && win.notes.length === 0;
  win.mod.open(got[0]); r.open = win.opened.join() === got[0].page + '#' + got[0].anchor;
  const flaky = make(src, { get: (n) => { if (n === 1) throw new Error('HTTP 503'); return IX; } });
  let threw = false, a, b; try { a = await flaky.mod.find(HIT[0][0]); b = await flaky.mod.find(HIT[0][0]); } catch (_) { threw = true; }
  r.fail = !threw && a === null && !!b && flaky.gets === 2 && flaky.notes.length === 1 && /HTTP 503/.test(flaky.notes[0]);
  r.private = !flaky.notes.join().includes(HIT[0][0]);
  const bad = [null, {}, Object.assign({}, IX, { faq: [] }), Object.assign({}, IX, { faq: [{ h: '제목만' }] }), Object.assign({}, IX, { words: null })];
  r.shape = true;
  for (const d of bad) { const e = make(src, { get: () => d }); let v = 1; try { v = await e.mod.find(HIT[0][0]); } catch (_) {} r.shape = r.shape && v === null && e.notes.length === 1; }
  return r;
}

(async () => {
  const g = await judge(SRC);
  console.log('── 1. 제목 → 안내');
  chk(g.hit, '★ 도움말에 답이 있는 제목 ' + HIT.length + '개 — 맞는 FAQ 의 답 · 자리가 나온다');
  chk(g.miss, '★ 진짜 버그 제목 ' + MISS.length + '개 — 안내가 안 나온다');
  chk(g.tag, '  제목 앞 꼬리표([공통] 등)는 뗀다');
  chk(g.os, '★ 다른 OS 의 답은 안 나온다 — [mac] 은 맥에서만 · [Windows] 는 윈도우에서만');
  console.log('── 2. 받기');
  chk(g.once, '검색표는 앱을 켠 동안 한 번만 받는다 · 기다리는 시간 상한(signal)을 넘긴다');
  chk(g.fail, '★ 못 받으면 던지지 않고 null + 진단 기록 한 줄 · 다음 [등록] 때 다시 받는다');
  chk(g.private, '  진단 기록에 제보 제목을 적지 않는다');
  chk(g.shape, '  모양이 틀린 검색표도 null + 진단 기록');
  chk(g.open, '[도움말에서 자세히 보기] — 그 편 · 그 자리로 연다');
  console.log('── 3. 연결');
  const at = (s) => HTML.indexOf('<script src="' + s + '"');
  chk(at('vendor/help-search/help-search.js') > 0 && at('vendor/help-search/help-search.js') < at('parts/support/bug-help.js') && at('parts/support/bug-help.js') < at('parts/support/bug-board-ui.js'), 'html — 찾기 규칙 → bug-help.js → bug-board-ui.js 차례로 싣는다');
  chk(/bugHelp: TwBugHelp\.wireBugHelp\(\{ twNav: twNav \}\)/.test(APP), 'app.js — 창 열기 통로를 넘긴다');
  {
    const seen = [], notes = [], went = [], w = { TwHelpSearch: loadMod(RULE), TwHelpSite: { SEARCH_URL: 'https://help.example/search.json' }, companion: { diagNote: (l) => notes.push(l) } };
    const run = async (res) => { new Function('window', 'module', 'fetch', 'navigator', SRC)(w, undefined, async (u, o) => { seen.push([u, o]); return res; }, { userAgent: 'Windows NT 10.0' });
      const h = w.TwBugHelp.wireBugHelp({ twNav: { NAV: { HELP: 'help' }, go: (...a) => went.push(a.join()) } }), hit = await h.find(HIT[0][0]); if (hit) h.open(hit); return hit; };
    const ok = await run({ ok: true, json: async () => IX }), no = await run({ ok: false, status: 404 });
    chk(!!ok && went.join('|') === ['help', ok.page, ok.anchor].join() && no === null && notes.length === 1 && /404/.test(notes[0]) && seen.every(([u, o]) => u === w.TwHelpSite.SEARCH_URL && o.credentials === 'omit' && !!o.signal && !o.body), '실제 배선 — 도움말 사이트에서 받고(제목은 안 실음) · HTTP 실패는 진단 기록 · 자세히 보기는 통로로');
  }
  const help = JSON.parse(FB).hosting.find((h) => h.target === 'help');
  const cors = help.headers.find((h) => h.source === '/search.json');
  chk(!!cors && cors.headers.some((h) => h.key === 'Access-Control-Allow-Origin' && h.value === '*'), '★ Hosting — /search.json 을 앱(file://)이 받을 수 있게 연다(이 헤더가 없으면 안내가 영영 안 뜬다)');
  {
    const SITE = read('help-site.js'), at = (src) => { const S = loadMod(src); return IX.faq.filter((f) => f.a && !S.pageUrl(f.p, 'default', f.a).endsWith('#' + f.a)).map((f) => f.p + '#' + f.a); };
    const lost = at(SITE), old = SITE.replace(/const ANCHOR_RE = [^;]+;/, 'const ANCHOR_RE = /^[a-z][0-9]{1,3}$/;');
    chk(lost.length === 0 && IX.faq.some((f) => /-/.test(f.a)), '★ 실제 검색표의 모든 FAQ 자리가 주소에 남는다(작은 소제목 s1-1 포함)' + (lost.length ? ' — 잃음: ' + lost.join(' · ') : ''));
    chk(old !== SITE && at(old).length > 0, '  mutation test — 소제목 번호 한 층만 받으면 자리를 잃는다');
  }
  console.log('── 4. mutation test — 하나라도 못 잡으면 빨강');
  const mut = async (name, from, to, key) => { const s = SRC.replace(from, to); chk(s !== SRC && (await judge(s).then((x) => !x[key], () => true)), name); };
  await mut('«확실함» 점수를 낮춤', 'const HELP_MIN = 3;', 'const HELP_MIN = 0.5;', 'miss');
  await mut('«확실함» 점수를 너무 높임', 'const HELP_MIN = 3;', 'const HELP_MIN = 7;', 'hit');
  await mut('OS 를 안 가림', '!== other)', '!== null)', 'os');
  await mut('매번 다시 받음', 'if(!prep) prep', 'prep', 'once');
  await mut('실패를 던짐', "      return null;\n    }\n  }", "      throw e;\n    }\n  }", 'fail');
  await mut('실패를 안 적음', "note('[제보]", "void ('[제보]", 'fail');
  await mut('모양을 안 봄', "|| !d.faq.length\n", '\n', 'shape');
  console.log((fail ? '✗ ' : '✓ ') + '통과 ' + pass + ' · 실패 ' + fail);
  process.exit(fail ? 1 : 0);
})();
