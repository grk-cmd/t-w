/* sim-mobile-reject.js — 📱 거절된 폰 신호 알림(focus/mobile-reject.js)
   실행:  node checks/run.js sim-mobile-reject
   1. 보일 것 — 까닭 넷 · 모르는 까닭 · 서버 시각 모름
   2. 읽기 — 꺼짐이면 요청 0 · 못 읽음 · [다시 확인] · 늦은 답 · 받아들여진 신호
   3. 화면 칸 · app.js 연결 줄을 실제로 실행 · 도움말에 같은 까닭 문구
   4. mutation test */
'use strict';
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const need = (...c) => { for(const f of c){ try{ return fs.readFileSync(f, 'utf8'); }catch(_){} } say('  ? 원본 못 찾음 — ' + c[0]); process.exit(2); };
const SRC = need('mobile-reject.js'), APP = need('app.js'), HTML = need('desk-companion-prototype.html'), RECENT = need('recent-rooms.js');
const HELP = need(path.join('hosting', 'help', 'link.html'), path.join(__dirname, 'hosting', 'help', 'link.html'), path.join(__dirname, '..', 'firebase', 'hosting', 'help', 'link.html'));
const classic = (src, name) => { const w = {}; new Function('window', 'module', src)(w, undefined); return w[name]; };
const agoText = classic(RECENT, 'TwRecentRooms').agoText;
const IDS = ['fsMobRej', 'fsMobRejTitle', 'fsMobRejWhat', 'fsMobRejFix', 'fsMobRejAgain', 'fsMobRejFail', 'fsMobRejRetry'];
const tick = async () => { for(let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };
const NOW = 5e12, MIN = 60000;
const REJ = (reason, ago) => ({ linked: true, lastReject: { at: NOW - (ago === undefined ? 3 : ago) * MIN, reason: reason || 'CONTENT_TYPE' } });

function mk(src, o){
  const env = Object.assign({ on: true, now: NOW, ans: REJ(), calls: [], notes: [] }, o || {});
  const els = {}; IDS.forEach((id) => { els[id] = { hidden: true, textContent: '', disabled: false, onclick: null }; });
  const m = classic(src, 'TwMobileReject').createMobileReject({
    api: { fetchMobileLink: async (u) => { env.calls.push(u); if(env.gate) await env.gate; if(env.ans instanceof Error) throw env.ans; return env.ans; } },
    enabled: () => env.on, el: (id) => els[id], now: () => env.now, agoText, notifyError: (c) => env.notes.push(c),
  });
  const box = () => (els.fsMobRej.hidden ? null : [els.fsMobRejTitle, els.fsMobRejWhat, els.fsMobRejFix].map((e) => e.textContent).join('|'));
  return { m, env, els, box };
}

async function judge(src){
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  try{
    const want = { CONTENT_TYPE: '본문 종류가 JSON 이 아니에요.', BODY_NOT_JSON: '본문이 JSON 모양이 아니에요.', ON_NOT_BOOLEAN: 'on 값이 참 · 거짓이 아니에요.', APP_TOO_LONG: '앱 이름이 40자를 넘어요.' };
    for(const k in want){
      const w = mk(src, { ans: REJ(k) }); await w.m.load('u1');
      const p = (w.box() || '').split('|');
      t(p[0] === '최근 신호가 거절됐어요 (3분 전)' && p[1] === want[k] && p[2].length > 5, k + ' → «' + want[k] + '» 와 고칠 것');
    }
    let w = mk(src, { ans: REJ('toString') }); await w.m.load('u1');
    t(w.box() === '최근 신호가 거절됐어요 (3분 전)||', '★ 모르는 까닭이면 거절 사실만(까닭을 짐작하지 않는다)');
    w = mk(src, { now: null }); await w.m.load('u1');
    t((w.box() || '').startsWith('최근 신호가 거절됐어요|'), '★ 서버 시각을 모르면 시간 말을 뺀다');
    w = mk(src); await w.m.load('u1'); w.env.now += 5 * MIN; w.m.render();
    t(w.box().includes('(8분 전)'), '  다시 그리면 시간이 흐른다');

    w = mk(src, { on: false }); await w.m.load('u1');
    t(w.env.calls.length === 0 && w.box() === null && w.els.fsMobRejFail.hidden, '★ 꺼져 있으면 요청 0 · 아무것도 안 보인다');
    w = mk(src); await w.m.load(null); t(w.env.calls.length === 0, '  내 코드가 없으면 요청 0');
    w = mk(src, { ans: { linked: true, lastReject: null } }); await w.m.load('u1');
    t(w.box() === null && w.els.fsMobRejFail.hidden, '거절이 없으면 아무것도 안 보인다');
    w = mk(src, { ans: Object.assign(REJ(), { linked: false }) }); await w.m.load('u1'); t(w.box() === null, '  서버에 연결이 없으면 안 보인다');

    w = mk(src, { ans: new Error('x') }); await w.m.load('u1');
    t(w.box() === null && w.els.fsMobRejFail.hidden === false && w.env.notes.join() === 'E-FOCUS-14', '★ 못 읽으면 «불러오지 못했어요» · E-FOCUS-14 한 번');
    w.env.ans = REJ(); w.els.fsMobRejRetry.onclick(); await tick();
    t(w.box() !== null && w.els.fsMobRejFail.hidden && w.env.calls.join() === 'u1,u1', '  [다시 확인] 으로 다시 읽는다');
    w.env.ans = { linked: true, lastReject: null }; w.els.fsMobRejAgain.onclick(); await tick();
    t(w.box() === null, '  알림의 [다시 확인] — 고쳐졌으면 사라진다');

    let open; const gated = (o) => { const x = mk(src, o); x.env.gate = new Promise((res) => { open = res; }); return x; };
    w = gated(); w.m.load('u1'); w.m.load('u1'); w.els.fsMobRejAgain.onclick();
    t(w.env.calls.length === 1 && w.els.fsMobRejAgain.disabled === true, '  읽는 중에는 버튼이 잠기고 요청은 하나');
    open(); await tick(); t(w.els.fsMobRejAgain.disabled === false, '  끝나면 풀린다');
    w = gated(); w.m.load('u1'); w.m.clear(); open(); await tick();
    t(w.box() === null && w.els.fsMobRejAgain.disabled === false, '★ 읽는 중 계정 · 키가 바뀌면 늦은 답을 버린다');
    w = gated({ ans: new Error('x') }); w.m.load('u1'); w.m.clear(); open(); await tick();
    t(w.env.notes.length === 0 && w.els.fsMobRejFail.hidden, '  늦은 실패도 버린다');

    w = mk(src); await w.m.load('u1'); w.m.signal(NOW - 4 * MIN);
    t(w.box() !== null, '거절보다 앞선 신호로는 안 사라진다');
    w.m.signal(NOW - MIN); t(w.box() === null, '★ 그 뒤 신호가 받아들여지면 바로 사라진다');
    w = gated(); w.m.load('u1'); w.m.signal(NOW - MIN); open(); await tick();
    t(w.box() === null, '★ 읽는 중에 받아들여진 신호가 오면 그 앞의 거절은 보이지 않는다');
    w = mk(src); w.m.signal(NOW); w.m.clear(); await w.m.load('u2'); t(w.box() !== null, '  앞 계정의 신호 시각은 다음 계정에 남지 않는다');
  }catch(e){ t(false, '던짐 — ' + (e && e.stack || e)); }
  return r;
}

(async () => {
  say('── 1 · 2. 보일 것 · 읽기');
  for(const [ok, msg] of await judge(SRC)) chk(ok, msg);

  say('── 3. 연결');
  for(const id of IDS) chk(HTML.split('id="' + id + '"').length === 2, '화면 칸 #' + id + ' 하나');
  chk(HTML.indexOf('focus/mobile-reject.js') > 0 && HTML.indexOf('focus/mobile-reject.js') < HTML.indexOf('<script src="parts/app.js'), 'app.js 보다 먼저 싣는다');
  const line = (/^const mobileRejectMod = .*$/m.exec(APP) || [''])[0], tab = (/^settingsMod\.onTabShown\(\(tab\)=>.*mobileTabShown.*$/m.exec(APP) || [''])[0];
  const els = {}, calls = [], fns = [];
  const mod = new Function('TwMobileReject', 'focusApiMod', 'TwServerFeatures', 'document', 'TwRtHub', 'TwRecentRooms', 'TwErrorCodes', line + '\nreturn mobileRejectMod;')(
    classic(SRC, 'TwMobileReject'), { fetchMobileLink: async (u) => { calls.push(u); return REJ(); } }, { on: (n) => n === 'mobileReject' },
    { getElementById: (id) => (els[id] = els[id] || { hidden: true }) }, { store: { serverNow: () => NOW } }, { agoText }, { notify(){} });
  new Function('settingsMod', 'focusLevelMod', tab)({ onTabShown: (f) => fns.push(f) }, { mobileTabShown: () => mod.load('u1') });
  fns.forEach((f) => f('char')); await tick();
  chk(calls.length === 0, '다른 탭을 열면 묻지 않는다');
  fns.forEach((f) => f('focus')); await tick();
  chk(calls.join() === 'u1' && els.fsMobRej.hidden === false && els.fsMobRejTitle.textContent.includes('3분 전'), '★ app.js 의 줄 그대로 — 포커싱 탭을 열면 읽어서 보인다');
  const T = classic(SRC, 'TwMobileReject').TEXTS;
  const ios = HELP.split('가 보일 때</summary>')[1] || '', cut = ios.indexOf('<div data-os="and"');
  for(const k in T){ const s = '<b>' + T[k][0].replace(/\.$/, '') + '</b>'; chk(cut > 0 && ios.slice(0, cut).includes(s) && ios.slice(cut).includes(s), '도움말 — iPhone · 안드로이드 둘 다 «' + T[k][0] + '»'); }

  say('── 4. mutation test');
  const MUT = [
    ['꺼져도 요청', '!uid || !enabled()', '!uid'],
    ['모르는 까닭을 첫 까닭으로', ": ['', '']", ': TEXTS.CONTENT_TYPE'],
    ['시각 모름을 0 으로', "now === null ? ''", "now === undefined ? ''"],
    ['못 읽음을 숨김', 'st.failed = true;', 'st.failed = false;'],
    ['실패를 알리지 않음', "notifyError('E-FOCUS-14', e);", ''],
    ['늦은 답을 받음', "clear(){\n    gen++;", 'clear(){\n   '],
    ['받아들여진 신호를 무시', 'if(st.reject && st.reject.at <= at)', 'if(false)'],
    ['읽는 중 신호를 무시', 'r && r.at > acceptedAt', 'r'],
    ['겹친 요청', ' || (st.busy && st.uid === uid)', ''],
    ['앞 계정 신호가 남음', 'gen++; acceptedAt = 0;', 'gen++;'],
    ['연결 없음을 무시', 'd.linked ? d.lastReject : null', 'd.lastReject'],
  ];
  for(const [name, a, b] of MUT){
    const bad = SRC.replace(a, b);
    chk(bad !== SRC && (await judge(bad)).some(([ok]) => !ok), name + ' → 빨강');
  }
  say('\n결과: ' + pass + ' 통과 · ' + fail + ' 실패');
  process.exit(fail ? 1 : 0);
})();
