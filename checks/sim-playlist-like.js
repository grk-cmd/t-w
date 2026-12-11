/* sim-playlist-like.js — 👍 플레이리스트 «노래가 좋아요»(playlist-like.js · playlist-like-api.js · playlist-like-ui.js)
   실행:  node checks/run.js sim-playlist-like
   ★ 왜 이 검사가 있는가 — 받는 사람에게는 숫자만 · 누른 사람은 프리셋 하나에 평생 한 번(사용자 결정 2026-11-13).
     «한 번» 은 서버(#1100)가 계정 기준으로 지킨다 — 여기서는 앱이 서버 계약대로 보내고 · 받은 답을 화면 모양으로 옳게 바꾸는지를 가짜 서버로 돌려 본다.
   ・1절: 화면 모양(view) · 프리셋 번호 — 입력 → 출력 · 경계(범위 밖 · 내 것 · 못 읽음 · 누르는 중)
   ・2절: 서버 provider — 경로 · 본문(userCode · setNo) · 내 수는 GET /v2/me/playlist 의 likes · 남의 것은 POST /v2/playlists/query 의 likedByMe(수 없음)
          · 409 ALREADY → already · 400 SELF → self · 그 밖 → fail · 범위 밖 · 내 것은 요청 0 · 모양이 틀리면 못 읽음(0 · false 로 바꾸지 않음)
   ・3절: 서랍 화면 — 수만 · 열고 닫기(Esc · 바깥) · 보냈어요로 잠김 · 같은 프리셋은 다시 안 읽음 · 닫힌 창은 안 읽음 · 실패 안내
   ・4절: mutation test */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (...c) => { for (const f of c) for (const p of [f, 'app/parts/' + f, path.join('apps', 'desktop', 'app', 'parts', f), path.basename(f)]) if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8'); return null; };
const SRC = { mod: read('status/playlist-like.js'), api: read('status/playlist-like-api.js'), ui: read('status/playlist-like-ui.js'), ws: read('shared/win-stack.js') };
for (const [k, v] of Object.entries(SRC)) if (!v) { say('  ? 원본 못 찾음 — ' + k); process.exit(2); }
const load = (src, name) => { const win = {}; new Function('window', 'module', 'document', src)(win, undefined, globalThis.document); return win[name]; };

/* ── 가짜 서버 — #1100 계약만큼(계정 기준 한 번 · 내 것 거절 · 범위 밖 404 · 수는 주인만 · likedByMe 는 남의 목록에만) */
const apiErr = (status, code) => Object.assign(new Error(code), { status, code });
function makeServer(){
  const S = { likes: {}, by: new Set(), calls: [], down: false };
  S.authedFor = (me) => ({
    get: async (p, o) => {
      S.calls.push(['GET', p, null, o]);
      if (S.down) throw apiErr(503, 'UNAVAILABLE');
      if (p !== '/v2/me/playlist') throw apiErr(404, 'NOT_FOUND');
      return { version: 1, listed: true, sets: [], likes: (S.likes[me] || [0, 0, 0]).slice() };
    },
    post: async (p, b) => {
      S.calls.push(['POST', p, JSON.parse(JSON.stringify(b))]);
      if (S.down) throw apiErr(503, 'UNAVAILABLE');
      if (p === '/v2/playlists/query') return { userCode: b.userCode, sets: [], likedByMe: [0, 1, 2].map(i => S.by.has(b.userCode + '/' + i + '/' + me)) };
      if (p !== '/v2/playlists/likes') throw apiErr(404, 'NOT_FOUND');
      if (!(Number.isInteger(b.setNo) && b.setNo >= 0 && b.setNo < 3)) throw apiErr(404, 'PLAYLIST_SET_NOT_FOUND');
      if (b.userCode === me) throw apiErr(400, 'PLAYLIST_LIKE_SELF');
      const k = b.userCode + '/' + b.setNo + '/' + me;
      if (S.by.has(k)) throw apiErr(409, 'PLAYLIST_LIKE_ALREADY');
      S.by.add(k); (S.likes[b.userCode] = S.likes[b.userCode] || [0, 0, 0])[b.setNo]++;
      return null;   // 204
    },
  });
  return S;
}
const O = 'uOOOOOOOO0', A = 'uAAAAAAAA1', B = 'uBBBBBBBB2';

/* ── 가짜 DOM(서랍 화면에 필요한 만큼) */
function mkDom(){
  const listeners = [];
  const el = (id) => ({ id, style: {}, textContent: '', title: '', disabled: false, _cls: new Set(), _ev: {}, offsetWidth: 150,
    classList: { add(c){ this._o._cls.add(c); }, remove(c){ this._o._cls.delete(c); }, contains(c){ return this._o._cls.has(c); }, toggle(c, on){ (on === undefined ? !this._o._cls.has(c) : on) ? this._o._cls.add(c) : this._o._cls.delete(c); } },
    addEventListener(t, f){ this._ev[t] = f; }, contains(x){ return x === this; }, getBoundingClientRect: () => ({ left: 100, right: 336, top: 100, bottom: 400 }) });
  const ids = ['myPlLikeRow', 'myPlLikeCnt', 'myPlReact', 'myPlLikeBtn', 'myPlLikeDrawerCnt', 'myPlLikeDrawer', 'myPlaylistBox'];
  const byId = {}; ids.forEach(i => { byId[i] = el(i); byId[i].classList._o = byId[i]; });
  const doc = { getElementById: (i) => byId[i] || null,
    addEventListener: (t, f) => listeners.push([t, f]), removeEventListener: (t, f) => { const i = listeners.findIndex(x => x[0] === t && x[1] === f); if (i >= 0) listeners.splice(i, 1); },
    /* «#id.클래스» 꼴만 알아듣는다 — win-stack 의 양보 목록(ESC_YIELD_SEL)이 쓰는 모양 */
    querySelector: (sel) => { for (const one of String(sel).split(',')) { const m = /^\s*#([\w-]+)((?:\.[\w-]+)*)\s*$/.exec(one); if (!m) continue; const n = byId[m[1]]; if (n && m[2].split('.').filter(Boolean).every(c => n._cls.has(c))) return n; } return null; },
    fire: (t, e) => { const ev = Object.assign({ defaultPrevented: false, stopPropagation(){}, preventDefault(){ ev.defaultPrevented = true; } }, e); listeners.filter(x => x[0] === t).slice().forEach(x => x[1](ev)); } };
  const click = (i) => byId[i]._ev.click({ stopPropagation(){} });
  return { byId, doc, click, listeners };
}
const flush = () => new Promise(r => setImmediate(r));

async function judge(src){
  const r = {};
  try {
    const L = load(src.mod, 'TwPlaylistLike');
    const P = load(src.api, 'TwPlaylistLikeApi');
    const warns = [];
    const mk = (S, me) => P.createPlaylistLikeApi({ authed: S.authedFor(me), presetKey: L.presetKey, presets: L.PRESETS, warn: (...a) => warns.push(a.join(' ')) });
    /* 1절 */
    const v = L.view;
    r.key = L.presetKey(0) === '0' && L.presetKey('2') === '2' && L.presetKey(3) === null && L.presetKey(-1) === null && L.presetKey(1.5) === null && L.presetKey(null) === null && L.presetKey(undefined) === null;
    const OC = { ro: true, ownerId: O, myId: A, setIdx: 1 };
    r.view = v(null, null).mode === 'none' && v({ ro: true, ownerId: 'x', myId: 'y', setIdx: 5 }, {}).mode === 'none' && v({ ro: true, ownerId: '', myId: 'y', setIdx: 0 }, {}).mode === 'none'
      && v({ ro: false, ownerId: A, myId: A, setIdx: 0 }, { loaded: true, count: 4 }).mode === 'count'
      && v({ ro: false, ownerId: A, myId: A, setIdx: 0 }, { loaded: true, count: 4 }).count === 4
      && v({ ro: true, ownerId: A, myId: A, setIdx: 0 }, { loaded: true }).mode === 'count'
      && v(OC, { loaded: true, count: 2 }).mode === 'react' && v(OC, { loaded: true, count: 2 }).disabled === false && v(OC, { loaded: true, count: 2 }).label === '노래가 좋아요 👍'
      && !('count' in v(OC, { loaded: true, count: 2 }))   // 남의 것에는 수를 싣지 않는다(주인만 본다)
      && v(OC, { loaded: true, mine: true }).disabled === true && v(OC, { loaded: true, mine: true }).label === '보냈어요 👍'
      && v(OC, { loaded: false }).disabled === true && v(OC, { loaded: true, failed: true }).disabled === true
      && v(OC, { loaded: true, busy: true }).disabled === true && v({ ro: false, ownerId: A, myId: A, setIdx: 0 }, { loaded: true, count: -3 }).count === 0
      && v({ ro: false, ownerId: A, myId: A, setIdx: 0 }, { loaded: true, failed: true }).count === null;
    /* 2절 — 서버 provider */
    const S = makeServer();
    const pa = mk(S, A), pb = mk(S, B), po = mk(S, O);
    const r1 = await pa.like(O, 1, A);
    const c1 = S.calls[S.calls.length - 1];
    r.like = r1.ok === true && !('count' in r1) && c1[0] === 'POST' && c1[1] === '/v2/playlists/likes' && JSON.stringify(c1[2]) === '{"userCode":"uOOOOOOOO0","setNo":1}' && S.likes[O][1] === 1;
    const r2 = await pa.like(O, '1', A);
    r.once = r2.ok === false && r2.reason === 'already' && S.likes[O][1] === 1;
    const rB = await pb.like(O, 1, B), rOther = await pa.like(O, 0, A);
    r.perPreset = rB.ok && rOther.ok && S.likes[O][1] === 2 && S.likes[O][0] === 1;
    const n0 = S.calls.length;
    r.self = (await po.like(O, 1, O)).reason === 'self' && (await pa.like(O, 7, A)).reason === 'fail' && (await pa.like('', 0, A)).reason === 'fail' && S.calls.length === n0;   // 내 것 · 범위 밖 · 주인 없음은 요청 0
    const mineR = await po.read(O, 1, O), cm = S.calls[S.calls.length - 1];
    const otherR = await pa.read(O, 1, A), co = S.calls[S.calls.length - 1];
    const notR = await pa.read(O, 2, A);
    r.readBack = JSON.stringify(mineR) === '{"count":2,"mine":false}' && cm[0] === 'GET' && cm[1] === '/v2/me/playlist' && cm[3] && cm[3].auth === true
      && JSON.stringify(otherR) === '{"count":null,"mine":true}' && co[0] === 'POST' && co[1] === '/v2/playlists/query' && JSON.stringify(co[2]) === '{"userCode":"uOOOOOOOO0"}'
      && JSON.stringify(notR) === '{"count":null,"mine":false}';   // 남의 것은 수를 싣지 않는다
    /* 서버가 SELF 로 답해도 self(앱이 친구 코드를 몰라 내 것을 못 가렸을 때) */
    const pz = P.createPlaylistLikeApi({ authed: { post: async () => { throw apiErr(400, 'PLAYLIST_LIKE_SELF'); }, get: async () => ({}) }, presetKey: L.presetKey, presets: L.PRESETS, warn: () => {} });
    r.selfServer = (await pz.like(O, 0, A)).reason === 'self';
    const pf = P.createPlaylistLikeApi({ authed: { post: async () => { throw apiErr(403, 'PLAYLIST_FRIENDS_ONLY'); }, get: async () => ({}) }, presetKey: L.presetKey, presets: L.PRESETS, warn: () => {} });
    r.friendsOnly = (await pf.like(O, 0, A)).reason === 'fail';   // 친구 공개만 · 🔒 — 서버가 거절 → 실패 안내(E-SYS-04)
    /* 실패 · 모양이 틀림 — 못 읽음(null)이지 0 · false 가 아니다 */
    S.down = true; const nw = warns.length;
    r.fail = (await pa.read(O, 0, A)) === null && (await po.read(O, 0, O)) === null && (await pa.like(B, 0, A)).reason === 'fail' && warns.length === nw + 3;
    S.down = false;
    const shapeApi = (d) => P.createPlaylistLikeApi({ authed: { get: async () => d, post: async () => d }, presetKey: L.presetKey, presets: L.PRESETS, warn: () => {} });
    r.shape = (await shapeApi({ likes: [1] }).read(O, 2, O)) === null && (await shapeApi({}).read(O, 0, O)) === null && (await shapeApi({ likes: [-1, 0, 0] }).read(O, 0, O)) === null
      && (await shapeApi({ likedByMe: [1, 0, 0] }).read(O, 0, A)) === null && (await shapeApi({}).read(O, 0, A)) === null && (await shapeApi(null).read(O, 0, A)) === null
      && (await pa.read(O, 9, A)) === null && (await pa.read(O, 0, '')) === null;
    /* 세 프리셋 수 한 번에 — [프리셋 ▼] 목록용. 같은 GET 한 번 · 셋 다 옳을 때만 */
    S.likes[O] = [12, 3, 0];
    const nc = S.calls.length;
    const cs = await po.readCounts(O), cc = S.calls[S.calls.length - 1];
    r.counts = JSON.stringify(cs) === '[12,3,0]' && S.calls.length === nc + 1 && cc[0] === 'GET' && cc[1] === '/v2/me/playlist' && cc[3] && cc[3].auth === true
      && (await po.readCounts('')) === null && S.calls.length === nc + 1;   // 내 코드가 없으면 요청 0
    r.countsShape = (await shapeApi({ likes: [1, 2] }).readCounts(O)) === null && (await shapeApi({ likes: [1, -1, 0] }).readCounts(O)) === null
      && (await shapeApi({ likes: [1, 1.5, 0] }).readCounts(O)) === null && (await shapeApi({}).readCounts(O)) === null && (await shapeApi(null).readCounts(O)) === null
      && JSON.stringify(await shapeApi({ likes: [0, 0, 0, 9] }).readCounts(O)) === '[0,0,0]';
    S.down = true; const nw2 = warns.length;
    r.countsFail = (await po.readCounts(O)) === null && warns.length === nw2 + 1;
    S.down = false;
    /* 3절 — 서랍 화면 */
    const D = mkDom(); globalThis.document = D.doc; globalThis.window = { innerWidth: 1920 };
    /* ⎋ 앱과 같은 순서 — win-stack(document 캡처 · 먼저 등록)을 먼저 만들고 플레이리스트 창을 올린다 */
    globalThis.MutationObserver = class { observe(){} };
    const WS = load(src.ws, 'TwWinStack').createWinStack({});
    let winClosed = 0;
    WS.escRegisterWindow({ key: 'playlist', el: D.byId.myPlaylistBox, isOpen: () => true, close: () => { winClosed++; } });
    const U = load(src.ui, 'TwPlaylistLikeUi');
    const S3 = makeServer(); const errs = [];
    const reads = () => S3.calls.filter(c => c[1] !== '/v2/playlists/likes').length;
    const net3 = mk(S3, A);
    await mk(S3, B).like(O, 1, B);
    const ui = U.createPlaylistLikeUi({ likeRules: L, net: () => net3, getMyUserId: () => A, notifyError: (c, e) => errs.push(c), enabled: () => true });
    const $ = D.byId;
    ui.render(null);
    r.closedNoRead = reads() === 0 && $.myPlLikeRow.style.display === 'none';
    ui.render({ ro: false, ownerId: A, setIdx: 0 }); await flush(); await flush();
    r.mine = $.myPlLikeRow.style.display === '' && $.myPlLikeCnt.style.display === '' && $.myPlLikeCnt.textContent === '👍 0' && $.myPlReact.style.display === 'none';
    const rd = reads(); ui.render({ ro: true, ownerId: O, setIdx: 1 }); await flush(); await flush();
    r.other = $.myPlReact.style.display === '' && $.myPlLikeCnt.style.display === 'none' && reads() === rd + 1;   // 읽기 한 번(수는 안 받는다)
    const rd2 = reads(); ui.render({ ro: true, ownerId: O, setIdx: 1 }); ui.render({ ro: true, ownerId: O, setIdx: 1 }); await flush();
    r.noReread = reads() === rd2;
    D.click('myPlReact');
    r.open = $.myPlLikeDrawer.classList.contains('on') && $.myPlLikeBtn.textContent === '노래가 좋아요 👍' && !$.myPlLikeBtn.disabled && $.myPlLikeDrawerCnt.textContent === '' && !/\d/.test($.myPlLikeBtn.textContent);
    D.doc.fire('keydown', { key: 'Escape' });
    const escClosed = !$.myPlLikeDrawer.classList.contains('on');
    D.click('myPlReact'); D.doc.fire('mousedown', { target: {} });
    const outClosed = !$.myPlLikeDrawer.classList.contains('on');
    D.click('myPlReact'); D.doc.fire('mousedown', { target: $.myPlLikeDrawer });
    r.escYield = escClosed && winClosed === 0;   // 서랍만 닫히고 창은 남는다
    r.close = escClosed && outClosed && $.myPlLikeDrawer.classList.contains('on') && D.listeners.filter(x => x[1].name === 'onKey' || x[1].name === 'onDown').length === 2;
    D.click('myPlLikeBtn'); await flush(); await flush(); await flush(); await flush();
    r.sent = $.myPlLikeBtn.textContent === '보냈어요 👍' && $.myPlLikeBtn.disabled && $.myPlLikeDrawerCnt.textContent === '' && S3.likes[O][1] === 2 && S3.by.has(O + '/1/' + A);
    ui.render({ ro: true, ownerId: B, setIdx: 0 });
    r.switchCloses = !$.myPlLikeDrawer.classList.contains('on') && D.listeners.filter(x => x[1].name === 'onKey' || x[1].name === 'onDown').length === 0;
    D.doc.fire('keydown', { key: 'Escape', target: {} });
    r.escYield = r.escYield && winClosed === 1;   // 서랍이 닫혀 있으면 Esc 는 예전처럼 창을 닫는다
    await flush(); await flush();
    /* 이미 누른 프리셋을 다시 열면 처음부터 «보냈어요» */
    ui.render({ ro: true, ownerId: O, setIdx: 1 }); await flush(); await flush();
    r.reopenLocked = $.myPlLikeBtn.textContent === '보냈어요 👍' && $.myPlLikeBtn.disabled;
    const bad = U.createPlaylistLikeUi({ likeRules: L, net: () => ({ read: async () => ({ count: 0, mine: false }), like: async () => ({ ok: false, reason: 'fail' }) }), getMyUserId: () => A, notifyError: (c) => errs.push(c), enabled: () => true });
    bad.render({ ro: true, ownerId: O, setIdx: 0 }); await flush(); await flush();
    D.click('myPlLikeBtn'); await flush(); await flush();
    r.err = errs.join() === 'E-SYS-04';
    const gone = U.createPlaylistLikeUi({ likeRules: L, net: () => ({ read: async () => null, like: async () => ({ ok: true }) }), getMyUserId: () => A, notifyError: () => {}, enabled: () => true });
    gone.render({ ro: false, ownerId: A, setIdx: 0 }); await flush(); await flush();
    r.failRow = $.myPlLikeRow.style.display === 'none';   // 내 수를 못 읽으면 줄을 숨긴다(0 으로 그리지 않는다)
    /* readCounts — 켜짐이면 ok · 못 읽음은 fail · 기능 꺼짐 · 내 코드 없음은 off(읽지 않는다) */
    const S4 = makeServer(); S4.likes[A] = [4, 0, 7];
    const mkUi = (en, me, net) => U.createPlaylistLikeUi({ likeRules: L, net: () => net || mk(S4, A), getMyUserId: () => me, notifyError: () => {}, enabled: () => en });
    const ok4 = await mkUi(true, A).readCounts();
    const n4 = S4.calls.length;
    const off1 = await mkUi(false, A).readCounts(), off2 = await mkUi(true, '').readCounts();
    const f4 = await mkUi(true, A, { readCounts: async () => null }).readCounts();
    const t4 = await mkUi(true, A, { readCounts: async () => { throw new Error('x'); } }).readCounts();
    r.uiCounts = JSON.stringify(ok4) === '{"mode":"ok","counts":[4,0,7]}' && JSON.stringify(off1) === '{"mode":"off"}' && JSON.stringify(off2) === '{"mode":"off"}'
      && S4.calls.length === n4 && JSON.stringify(f4) === '{"mode":"fail"}' && JSON.stringify(t4) === '{"mode":"fail"}';
  } catch (e) { r.err0 = e && (e.stack || e.message); }
  return r;
}

(async () => {
  say('── 1 ~ 3. 화면 모양 · 서버 provider · 서랍 (진짜 모듈을 가짜 서버에 돌린다)');
  const R = await judge(SRC);
  if (R.err0) chk(false, '돌리다 멈춤 — ' + String(R.err0).split('\n').slice(0, 3).join(' | '));
  chk(R.key, 'presetKey — 0~2 만 · 범위 밖 · 소수 · 빈 값은 null');
  chk(R.view, 'view — 내 것은 수만 · 남의 것은 반응(수 없음 — 주인만 본다) · 보냈으면 잠김 · 못 읽음 · 누르는 중엔 못 누름 · 음수는 0');
  chk(R.like, '누르기 — POST /v2/playlists/likes { userCode, setNo } 한 번 · 서버 수 +1');
  chk(R.once, '  두 번째는 서버 409 → «이미» — 수는 그대로(평생 한 번)');
  chk(R.perPreset, '  다른 사람은 같은 프리셋에 · 나는 다른 프리셋에 또 누를 수 있다');
  chk(R.self, '  내 것 · 범위 밖 · 주인 없음은 요청 0(self · fail)');
  chk(R.selfServer, '  서버가 400 PLAYLIST_LIKE_SELF 로 답해도 self');
  chk(R.friendsOnly, '  서버가 403 PLAYLIST_FRIENDS_ONLY 로 거절하면 fail(실패 안내)');
  chk(R.readBack, '  읽기 — 주인은 GET /v2/me/playlist 의 likes · 남은 POST /v2/playlists/query 의 likedByMe(수 없음)');
  chk(R.fail, '  서버 오류는 던지지 않고 null · fail · 진단 로그');
  chk(R.shape, '  likes · likedByMe 가 없거나 모양이 틀리면 못 읽음(null) — 0 · false 로 바꾸지 않는다');
  chk(R.counts, '  세 프리셋 수 — GET /v2/me/playlist 한 번의 likes 셋 · 내 코드가 없으면 요청 0');
  chk(R.countsShape, '  셋 중 하나라도 모양이 틀리면 못 읽음(null) — 한 칸만 0 으로 채우지 않는다 · 넷째 칸부터는 버린다');
  chk(R.countsFail, '  서버 오류는 null · 진단 로그');
  chk(R.closedNoRead, '서랍 — 창이 닫혀 있으면(null) 읽지 않고 줄을 숨긴다');
  chk(R.mine, '  내 목록 — 👍 수만 · [💬 반응] 없음');
  chk(R.other, '  남의 목록 — [💬 반응] · 읽기 한 번');
  chk(R.noReread, '  같은 사람 · 같은 프리셋을 다시 그려도 다시 읽지 않는다');
  chk(R.open, '  [💬 반응] → 서랍: 노래가 좋아요 👍 · 숫자는 안 그린다(주인만 본다)');
  chk(R.close, '  Esc · 바깥 누르기로 닫힘 · 서랍 안 누르기는 안 닫힘');
  chk(R.escYield, '  ⎋ 서랍이 열려 있으면 Esc 는 서랍만 닫는다(win-stack 이 양보 · 창은 남음) · 닫혀 있으면 창을 닫는다');
  chk(R.sent, '  누르면 «보냈어요 👍» 로 잠김 · 서버 수 +1(화면엔 안 그림)');
  chk(R.switchCloses, '  다른 사람 목록으로 넘어가면 서랍이 닫히고 듣기도 걷는다');
  chk(R.reopenLocked, '  이미 누른 프리셋을 다시 열면 처음부터 «보냈어요 👍»(likedByMe)');
  chk(R.err, '  보내기 실패는 E-SYS-04');
  chk(R.failRow, '  내 수를 못 읽으면 줄을 숨긴다(0 으로 그리지 않는다 — 실패 ≠ 없음)');
  chk(R.uiCounts, '  readCounts — ok(세 수) · 기능 꺼짐 · 내 코드 없음은 off(요청 0) · 못 읽음 · 던짐은 fail');

  say('── 4. mutation test');
  const brk = async (label, patch, pick) => {
    const s = Object.assign({}, SRC, patch);
    const same = Object.keys(patch).every(k => patch[k] === SRC[k]);
    const x = await judge(s);
    chk(!same && !pick(x), label + ' → 빨강' + (same ? ' (바꿀 글을 못 찾음)' : ''));
  };
  await brk('프리셋 번호에서 빈 값 거르기를 빼면', { mod: SRC.mod.replace("  if(idx === null || idx === undefined || idx === '') return null;", '') }, x => x.key);
  await brk('409 ALREADY 를 fail 로 읽으면', { api: SRC.api.replace("if(e && e.code === ALREADY_CODE) return { ok: false, reason: 'already' };", '') }, x => x.once);
  await brk('내 것을 앱에서 안 거르면(요청이 나간다)', { api: SRC.api.replace("if(owner === me) return { ok: false, reason: 'self' };", '') }, x => x.self);
  await brk('읽기에서 내 코드 없음 거르기를 빼면', { api: SRC.api.replace('    if(!owner || !me || key === null) return null;', '    if(!owner || key === null) return null;') }, x => x.shape);
  await brk('setNo 를 글자로 보내면', { api: SRC.api.replace('setNo: Number(key)', 'setNo: key') }, x => x.like);
  await brk('남의 것 읽기를 옛 경로(GET /v2/playlists/{코드})로 하면', { api: SRC.api.replace("query: '/v2/playlists/query',", "query: '/v2/playlists/' + 'x',") }, x => x.readBack);
  await brk('likes 가 없을 때 0 으로 그리면', { api: SRC.api.replace("if(!isObj(d) || !Array.isArray(d.likes)) return undefined;", "if(!isObj(d) || !Array.isArray(d.likes)) return 0;") }, x => x.shape);
  await brk('likedByMe 가 없을 때 false 로 읽으면', { api: SRC.api.replace("return typeof b === 'boolean' ? b : undefined;", 'return !!b;') }, x => x.shape);
  await brk('남의 것 읽기에 수를 실으면', { api: SRC.api.replace('return { count: null, mine };', 'return { count: 0, mine };') }, x => x.readBack);
  await brk('같은 프리셋을 그릴 때마다 다시 읽으면', { ui: SRC.ui.replace("if(k !== key){ key = k; if(open) close(); if(k) load(next); else seq++; }", "key = k; if(k) load(next); else seq++;") }, x => x.noReread);
  await brk('win-stack 양보 목록에서 서랍 줄을 빼면', { ws: SRC.ws.replace("  '#myPlLikeDrawer.on',", '') }, x => x.escYield);
  await brk('서랍에 수를 다시 그리면', { ui: SRC.ui.replace("if(dc) dc.textContent = (v.mode === 'react' && st.loaded && st.failed) ? '반응을 불러오지 못했어요' : '';", "if(dc) dc.textContent = '지금까지 👍 ' + st.count;") }, x => x.open && x.sent);
  await brk('남의 것 view 에 수를 다시 실으면', { mod: SRC.mod.replace("return { mode: 'react', locked,", "return { mode: 'react', count, locked,") }, x => x.view);
  await brk('Esc 를 안 들으면', { ui: SRC.ui.replace("function onKey(e){ if(open && e.key === 'Escape'){ e.stopPropagation(); close(); } }", 'function onKey(){}') }, x => x.close);
  await brk('세 수 중 틀린 칸을 0 으로 채우면', { api: SRC.api.replace("return out.every(isCount) ? out : undefined;", 'return out.map((n) => Number(n) > 0 ? Math.floor(Number(n)) : 0);') }, x => x.countsShape);
  await brk('기능이 꺼져도 세 수를 읽으면', { ui: SRC.ui.replace("if(!enabled() || !me) return { mode: 'off' };", "if(!me) return { mode: 'off' };") }, x => x.uiCounts);
  await brk('세 수를 못 읽었을 때 off 로 숨기면', { ui: SRC.ui.replace("return counts ? { mode: 'ok', counts } : { mode: 'fail' };", "return counts ? { mode: 'ok', counts } : { mode: 'off' };") }, x => x.uiCounts);
  await brk('못 읽음을 0 으로 그리면', { mod: SRC.mod.replace('const count = (s.loaded && !s.failed) ? Math.max(0, Number(s.count) || 0) : null;', 'const count = Math.max(0, Number(s.count) || 0);') }, x => x.failRow);

  say('');
  say((fail ? '✗' : '✓') + ' 통과 ' + pass + ' · 실패 ' + fail);
  process.exit(fail ? 1 : 0);
})();
