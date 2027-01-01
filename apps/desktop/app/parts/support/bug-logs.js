/* bug-logs.js — 🩺 버그 제보 진단 기록 — 동의한 제보의 기록을 이 PC 에 보관하고, 운영자가 요청하면 자동으로 보낸다 (검사 sim-bug-logs.js)
   [왜] 진단 기록은 반나절이면 새 내용으로 바뀐다. 제보를 올린 순간의 것을 이 PC 에만 두었다가(보관 · 싸기는 main 의 log-keep.js) 요청받았을 때만 올린다.
   ★ 보내는 조건은 서버 글의 canLog(요청이 열림) · logsConsent(동의) 둘 다 true — 올리기 직전에 받은 글로만 정한다. 모르면(null) 보내지도 지우지도 않는다.
   ★ 확인하는 때 — 앱을 켤 때(보관 중인 글마다 한 번 · 많아야 5) · realtime 이 오래 끊겼다 붙을 때 · 답변 알림이 온 글 · 그 글을 열 때(받은 글을 그대로 씀). 타이머로 묻지 않는다.
   ★ 보관본을 지우는 때 — 보냄 · 동의를 거둠(다른 PC 포함) · 해결 · 지워진 글 · 30일(main).
   ★ 모든 일은 한 줄로(tail) — 두 신호가 겹쳐도 두 번 보내지 않고, [그만두기] 는 보내는 중이면 끝난 뒤에 서버에서 지운다.
   ★ 자동으로 하는 일의 실패는 진단 기록에 적고(note) 다음 신호 때 다시 본다 — 같은 자리에서 다시 보내지 않는다(예외 하나: 답글 간격에 걸리면 REPLY_GAP_MS 뒤 한 번). 보관 실패는 사용자에게 알린다(keepFailed).
   ⚠️ 계정이 바뀌면(reset) epoch 로 앞 계정의 일을 멈춘다. 올리기 · 답글은 그 글을 읽은 로그인 주인으로만 간다(bug-api.js expectOwner).
   classic script — bug-board.js · bug-api.js 다음 · app.js 보다 먼저 싣는다(window.TwBugLogs). */
(function(){
'use strict';

const REPLY_GAP_MS = 11000;   // 서버는 답글을 10초 안에 이어 보내면 거절한다 — 켤 때 여러 글을 잇달아 보내면 걸린다

/** @param {{
 *   api: { KIND: object, detail: (number: string) => Promise<any>, failOf: (e: any) => { kind: string }, uploadLog: Function, sendLogs: Function,
 *     revokeLogs: (number: string) => Promise<any>, isTooSoon: (e: any) => boolean },   // bug-api.js
 *   store: (op: string, a: object) => Promise<any>,                 // 이 PC 의 보관함(companion.bugLogs — main log-keep.js)
 *   lib: { BUG_RESOLVED: readonly string[], BUG_LOG_TEXT: object },  // bug-board.js
 *   toast: (msg: string) => void, keepFailed: (e: any) => void, note: (msg: string) => void,
 *   wait: (ms: number) => Promise<void>,
 * }} deps */
function createBugLogs(deps){
  const api = deps.api, wait = deps.wait, store = deps.store, lib = deps.lib;
  const toast = deps.toast, keepFailed = deps.keepFailed, note = deps.note;
  let me = null;            // 시작한 계정(null = 시작 전 · reset 뒤)
  let kept = new Set();     // 이 PC 에 보관본이 있는 내 글 번호
  let epoch = 0;
  let tail = Promise.resolve();
  let sentFn = null;

  const why = (e) => String((e && (e.code || e.message)) || e);
  /* 한 줄로 — 앞 일이 끝난 뒤에. 그사이 계정이 바뀌었으면 하지 않는다. 던진 것은 부른 쪽이 받고, 줄은 이어진다 */
  function queue(fn){
    const at = epoch;
    const run = tail.then(() => (at === epoch ? fn(() => at === epoch) : undefined));
    tail = run.catch(() => {});
    return run;
  }
  const quiet = (what, p) => p.catch((e) => note('[제보 기록] ' + what + ' 실패 · ' + why(e)));

  async function relist(live){
    const rows = await store('list', { owner: me });
    if(live()) kept = new Set(rows.map((r) => r.number));
  }
  async function forget(number, live){
    await store('drop', { owner: me, number });
    if(live()) kept.delete(number);
  }
  async function settleNow(number, post, live){
    if(!kept.has(number)) return;
    if(!post.mine || post.logsConsent === false || lib.BUG_RESOLVED.indexOf(post.status) >= 0){ await forget(number, live); return; }
    if(!(post.canLog && post.logsConsent === true)) return;
    const packs = await store('pack', { owner: me, number, maxBytes: post.logMax });
    if(!live()) return;
    if(!packs.length){ note('[제보 기록] 보낼 줄이 없어 보관본을 지움 · ' + number); await forget(number, live); return; }
    const logIds = [];
    for(const p of packs){
      logIds.push(await api.uploadLog(number, p));
      if(!live()) return;
    }
    const reply = () => api.sendLogs(number, { text: lib.BUG_LOG_TEXT.autoReply, logIds });
    try{ await reply(); }
    catch(e){
      if(!live() || !api.isTooSoon(e)) throw e;
      await wait(REPLY_GAP_MS);
      if(!live()) return;
      await reply();
    }
    if(!live()) return;
    await forget(number, live);
    if(!live()) return;
    toast(lib.BUG_LOG_TEXT.sent);
    if(sentFn) sentFn(number);
  }
  async function checkNow(number, live){
    if(!kept.has(number)) return;
    let post;
    try{ post = await api.detail(number); }
    catch(e){
      const kind = api.failOf(e).kind;
      if(live() && (kind === api.KIND.MISSING || kind === api.KIND.PRIVATE)){ await forget(number, live); return; }   // 지워졌거나 내 글이 아니다
      throw e;
    }
    if(live()) await settleNow(number, post, live);
  }

  const checkOne = (number) => quiet('확인 ' + number, queue((live) => checkNow(number, live)));
  const checkAll = () => Promise.all([...kept].map(checkOne));
  /* 이미 받은 글로 — 글을 열 때(요청을 더 하지 않는다) */
  const settle = (number, post) => quiet('보내기 ' + number, queue((live) => settleNow(number, post, live)));
  /* 동의하고 올린 직후 — 지금 기록을 보관한다. 던지지 않는다 */
  function keepFor(number){
    return queue(async (live) => { if(await store('keep', { owner: me, number })) await relist(live); }).catch(keepFailed);
  }
  /* [그만두기] — 서버가 먼저(이미 보낸 것도 지운다), 되면 보관본. 실패는 던진다 */
  function revoke(number){
    return queue(async (live) => { await api.revokeLogs(number); if(live()) await forget(number, live); });
  }
  async function start(owner){
    me = owner;
    await quiet('보관본 읽기', queue(relist));
    return checkAll();
  }
  function reset(){ epoch++; me = null; kept = new Set(); }

  return { start, reset, keepFor, checkOne, checkAll, settle, revoke, has: (number) => kept.has(number), onSent: (fn) => { sentFn = fn; } };
}

/* app.js 가 게시판에 넘길 둘({ bugLogs, bugLogUi })을 만든다 */
/** @param {{ bugApi: object, ui: { createBugLogUi: Function }, lib: object, features: { on: Function },
 *   companion: () => { bugLogs: Function, diagNote: Function }, safeHtml: object, toast: Function, notifyError: Function }} d */
function wireBugLogs(d){
  const store = (op, a) => d.companion().bugLogs(op, a);
  return {
    bugLogs: createBugLogs({ api: d.bugApi, wait: (ms) => new Promise((r) => setTimeout(r, ms)), store, lib: d.lib, toast: d.toast,
      keepFailed: (e) => d.notifyError('E-BUG-12', e), note: (m) => d.companion().diagNote(m) }),
    bugLogUi: d.ui.createBugLogUi({ lib: d.lib, safeHtml: d.safeHtml, enabled: () => d.features.on('bugLogs'),
      packText: (text, maxBytes) => store('packText', { text, maxBytes }), warn: (...a) => console.warn(...a) }),
  };
}

const out = { createBugLogs, wireBugLogs };
if(typeof window !== 'undefined') window.TwBugLogs = out;
if(typeof module !== 'undefined' && module.exports) module.exports = out;
})();
