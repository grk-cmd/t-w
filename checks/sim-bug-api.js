/* ═══ 🐞 sim-bug-api.js — 버그제보 게시판 provider (0.13 앱 묶음 D9-3) ═══
   [왜] 버그제보 탭이 Firebase 대신 서버 공개 API(/v2/bugs* · /v2/me/bugs*)를 쓴다. 서버 모양(대문자 이름 · ISO 시각 · author)을
     화면 모양(소문자 열쇠 · ms · anon)으로 맞추는 곳 · 본문을 만드는 곳 · 실패 갈래를 정하는 곳이 provider 하나라 실제로 불러서 판정한다.
   ・1절: 목록 — 경로(filter · limit · cursor) · 줄 맞춤(공개 범위 · 분류 · 상태 · 내 글 · 안 본 답변 · 익명 · 글쓴이 답글) · 빈 목록 ≠ 못 읽음 · 모양 틀림 던짐 · 공지
   ・2절: 글 — 댓글 차례 · 글쓴이 답글의 공개 범위 · 판(version) · 모양 틀림 던짐
   ・3절: 쓰기 — 새 글 본문(내 이름 · 코드 없음 · 공지는 켤 때만) · 요청 번호(닿지 못함 → 같은 번호 · 서버 답 → 새 번호) · 답글 · 공개 범위 · 👍(응답 수 · 모양 틀림 던짐) · 봤음 · 남은 수
   ・4절: 배지 수 — 받으면 기억 · reset 뒤 null · reset 전에 보낸 받기의 늦은 답은 버림
   ・4-2절: 관리자 — 답변(본 시각 · 요청 번호 · 입력 거름) · 오픈카톡 기본 링크 받기 · 저장(판 · 안내 글 그대로)
   ・4-3절: 📎 답글 사진 — 답변 askImages(켤 때만) · 글 canAttach · 답글 사진 칸 맞춤(주소 · 수 · 지움) · 답글 본문 images(있을 때만) · uploadImage(읽은 주인 · JPG 2MB · 요청 전 거름)
   ・5절: 오류 갈래(failOf — 진짜 api-errors.js 의 translate 로)
   ・6절: mutation test
   [실행] 러너 스테이징(평면)에서. */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0, quiet = false, qfail = 0;
const say = (s) => { if(!quiet) console.log(s); };
const chk = (ok, msg) => { if(quiet){ if(!ok) qfail++; return; } ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const pick = (names) => names.map(read).find(Boolean);
const SRC0 = {
  API: pick(['bug-api.js', 'parts/support/bug-api.js', 'app/parts/support/bug-api.js', 'apps/desktop/app/parts/support/bug-api.js']),
  AE: pick(['api-errors.js', 'parts/shared/api-errors.js', 'app/parts/shared/api-errors.js', 'apps/desktop/app/parts/shared/api-errors.js']),
  RID: pick(['request-id.js', 'parts/shared/request-id.js', 'app/parts/shared/request-id.js', 'apps/desktop/app/parts/shared/request-id.js']),
  IB: pick(['image-bytes.js', 'parts/shared/image-bytes.js', 'app/parts/shared/image-bytes.js', 'apps/desktop/app/parts/shared/image-bytes.js']),
  BB: pick(['bug-board.js', 'parts/support/bug-board.js', 'app/parts/support/bug-board.js', 'apps/desktop/app/parts/support/bug-board.js']),
};
for(const k of Object.keys(SRC0)) if(!SRC0[k]){ console.log('  ? 원본 못 찾음 — ' + k); process.exit(2); }
const loadMod = (src) => { const mod = { exports: {} }; new Function('module', 'window', src)(mod, undefined); return mod.exports; };
const ERRS = loadMod(SRC0.AE);
const RID = loadMod(SRC0.RID);
const IB = loadMod(SRC0.IB);
const BB = loadMod(SRC0.BB);

const apiErr = (status, code) => Object.assign(new Error(code || String(status)), { status, code: code || '', kind: status >= 500 ? 'unavailable' : (status === 401 || status === 403) ? 'auth' : 'request' });
const offline = () => Object.assign(new Error('닿지 못함'), { status: 0, code: '', kind: 'unavailable' });
const author = (o) => Object.assign({ userCode: 'U1', name: '에이', anonymous: false }, o || {});
const summary = (n, o) => Object.assign({ number: n, visibility: 'PUBLIC', category: 'BUG', title: '제목' + n, status: 'NEW', notice: false, byAdmin: false,
  author: author(), mine: false, likeCount: 2, answerCount: 1, createdAt: '2026-11-10T01:02:03Z', lastAnswerAt: null, lastAuthorReplyAt: null, unseen: false }, o || {});
const detailRes = (o) => Object.assign({ number: 'B-1110-1', visibility: 'PUBLIC', category: 'UI', title: '제목', body: '본문', env: 'v0.13 · Windows', status: 'CHECKING',
  notice: false, byAdmin: false, author: author(), mine: true, canReply: true, likeCount: 3, liked: false, doneAt: null,
  lastAnswerAt: '2026-11-10T02:00:00Z', lastAuthorReplyAt: null, createdAt: '2026-11-10T01:00:00Z', version: 4, comments: [] }, o || {});

/* 가짜 authed — 부른 것을 적고, 길마다 정한 답을 낸다(함수면 불러서 · Error 면 던짐 · Promise 면 그대로) */
function fake(routes){
  const log = [];
  const run = async (method, path, body, opts) => {
    log.push({ method, path, body, opts });
    const key = method + ' ' + path.split('?')[0];
    if(!(key in routes)) throw apiErr(404, 'NOT_FOUND');
    const r = routes[key];
    const v = typeof r === 'function' ? r(body, path, opts) : r;
    if(v instanceof Error) throw v;
    if(opts && opts.onOwner) opts.onOwner(routes.owner || 'uid-1');   // api-client 처럼 — 이 응답에 쓴 토큰의 주인
    return v;
  };
  return { log, get: (p, o) => run('GET', p, undefined, o), post: (p, b, o) => run('POST', p, b, o), put: (p, b, o) => run('PUT', p, b, o),
    patch: (p, b, o) => run('PATCH', p, b, o) };
}
const mk = (src, routes) => {
  const authed = fake(routes || {});
  let n = 0;
  const ups = [];   // 📎 ownImage.upload 에 넘긴 것
  const ownImage = { upload: async (kind, img, o) => { ups.push({ kind, img, o }); if(routes && routes.uploadFail) throw routes.uploadFail; return 'https://img.example/' + ups.length + '.jpg'; } };
  const m = loadMod(src).createBugApi({ authed, errs: ERRS, pending: () => RID.createPending({ newId: () => 'req-id-' + (++n) + '-xxxx' }), imageBytes: IB, ownImage, lib: BB });
  return { m, authed, ups };
};
/* 📎 data: JPG — 바이트 n 개(앞 두 바이트는 JPG 머리) */
const jpg = (n) => { const b = Buffer.alloc(n, 7); b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; return 'data:image/jpeg;base64,' + b.toString('base64'); };
const png = (n) => { const b = Buffer.alloc(n, 7); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b); return 'data:image/png;base64,' + b.toString('base64'); };
const throws = async (fn) => { try{ await fn(); return null; }catch(e){ return e || {}; } };

async function judge(S){
  const lib = loadMod(S.API);
  say('── 1. 목록');
  {
    const { m, authed } = mk(S.API, { 'GET /v2/bugs': (b, path) => /filter=notices/.test(path)
      ? { items: [summary('B-1101-1', { notice: true, byAdmin: true })], nextCursor: null }
      : { items: [
        summary('B-1110-2', { mine: true, unseen: true, visibility: 'PRIVATE', author: author({ anonymous: true, name: '익명', userCode: null }), category: 'SUGGEST', status: 'REVIEW',
          lastAnswerAt: '2026-11-10T03:00:00Z', lastAuthorReplyAt: '2026-11-10T04:00:00Z' }),
        summary('B-1110-1'), summary('B-1110-3', { mine: true, postedAnonymously: true }), summary('B-1110-4', { mine: true, postedAnonymously: false }),
      ], nextCursor: 'CUR/1' } });
    const r = await m.list('all', null, 8);
    chk(authed.log[0].method === 'GET' && authed.log[0].path === '/v2/bugs?filter=all&limit=8' && authed.log[0].opts && authed.log[0].opts.auth === true,
      '첫 쪽 — GET /v2/bugs?filter=all&limit=8 (로그인 통로 · 커서 없음)');
    const a = r.items[0], b = r.items[1];
    chk(a.number === 'B-1110-2' && a.vis === 'prv' && a.cat === 'suggest' && a.status === 'review' && a.mine === true && a.unseen === true && a.anon === true,
      '줄 맞춤 — PRIVATE → prv · SUGGEST → suggest · REVIEW → review · 내 글 · 안 본 답변 · 익명');
    chk(a.authorReplied === true && b.authorReplied === false && b.answeredAt === 0 && a.answeredAt === Date.parse('2026-11-10T03:00:00Z'),
      '  글쓴이 답글이 운영자 마지막 답변보다 뒤면 authorReplied · 답변 없음은 answeredAt 0');
    chk(b.vis === 'pub' && b.cat === 'bug' && b.status === 'new' && b.mine === false && b.likeN === 2 && b.ansN === 1 && b.name === '에이' && b.createdAt === Date.parse('2026-11-10T01:02:03Z'),
      '  공개 글 — 이름 · 👍 수 · 답변 수 · 시각(ms)');
    chk(b.anon === false && r.items[2].anon === true && r.items[3].anon === false, '★ 익명으로 올린 글은 본인 · 관리자에게 실명이 와도 anon(postedAnonymously)');
    chk(r.next === 'CUR/1', '  다음 쪽 커서는 서버 것 그대로');
    await m.list('mine', 'CUR/1', 8);
    chk(authed.log[1].path === '/v2/bugs?filter=mine&limit=8&cursor=CUR%2F1', '다음 쪽 — cursor 를 붙이고 인코딩한다');
    const notes = await m.notices();
    chk(authed.log[2].path === '/v2/bugs?filter=notices' && notes.length === 1 && notes[0].notice === true && notes[0].byAdmin === true, '공지 — filter=notices 한 번 · 공지 줄');
    const bad = await throws(() => m.list('zzz', null, 8));
    chk(!!bad && bad.code === 'INVALID' && authed.log.length === 3, '모르는 필터는 요청 없이 던진다');
  }
  {
    const { m } = mk(S.API, { 'GET /v2/bugs': { items: [], nextCursor: null } });
    const r = await m.list('open', null, 8);
    chk(Array.isArray(r.items) && r.items.length === 0 && r.next === null, '빈 목록 → { items: [], next: null }');
    const down = mk(S.API, { 'GET /v2/bugs': offline() });
    const e = await throws(() => down.m.list('all', null, 8));
    chk(!!e && e.kind === 'unavailable', '못 받음 → 던진다(빈 목록으로 돌리지 않는다 — 실패 ≠ 없음)');
    const shape = mk(S.API, { 'GET /v2/bugs': { nope: 1 } });
    const e2 = await throws(() => shape.m.list('all', null, 8));
    const row = mk(S.API, { 'GET /v2/bugs': { items: [{ number: 'B-1', visibility: 'SECRET', author: author() }], nextCursor: null } });
    const e3 = await throws(() => row.m.list('all', null, 8));
    chk(!!e2 && e2.code === 'SHAPE' && !!e3 && e3.code === 'SHAPE', '모양이 틀리면(items 없음 · 모르는 공개 범위) SHAPE 로 던진다');
  }

  say('── 2. 글');
  {
    const { m, authed } = mk(S.API, { 'GET /v2/bugs/B-1110-1': detailRes({ visibility: 'PRIVATE', comments: [
      { id: 'c2', kind: 'AUTHOR_REPLY', text: '아직이요', kakaoLink: null, visibility: null, statusAfter: 'UNFIXED', createdAt: '2026-11-10T05:00:00Z', updatedAt: '2026-11-10T05:00:00Z' },
      { id: 'c1', kind: 'ADMIN_ANSWER', text: '확인할게요', kakaoLink: 'https://open.kakao.com/o/abc', visibility: 'PRIVATE', statusAfter: 'CHECKING', createdAt: '2026-11-10T02:00:00Z', updatedAt: '2026-11-10T02:00:00Z' },
    ] }) });
    const p = await m.detail('B-1110-1');
    chk(authed.log[0].path === '/v2/bugs/B-1110-1' && p.number === 'B-1110-1' && p.vis === 'prv' && p.cat === 'ui' && p.status === 'checking' && p.version === 4,
      'GET /v2/bugs/{number} → 글(공개 범위 · 분류 · 상태 · 판)');
    chk(p.body === '본문' && p.env === 'v0.13 · Windows' && p.canReply === true && p.mine === true && p.likeN === 3 && p.liked === false && p.answeredAt === Date.parse('2026-11-10T02:00:00Z'),
      '  본문 · 환경 · 답글 칸 · 내 글 · 👍 · 마지막 답변 시각');
    chk(p.comments.map(c => c.id).join() === 'c1,c2' && p.comments[0].byAuthor === false && p.comments[0].kakao === 'https://open.kakao.com/o/abc' && p.comments[0].vis === 'prv',
      '  댓글은 시간순 · 운영자 답변의 오픈카톡 · 공개 범위');
    chk(p.comments[1].byAuthor === true && p.comments[1].vis === 'prv' && p.comments[1].st === 'unfixed', '  글쓴이 답글 — 공개 범위는 글을 따른다 · 고른 상태(소문자)');
    const nov = mk(S.API, { 'GET /v2/bugs/B-1': detailRes({ number: 'B-1', version: undefined }) });
    const e = await throws(() => nov.m.detail('B-1'));
    const nk = mk(S.API, { 'GET /v2/bugs/B-1': detailRes({ number: 'B-1', comments: [{ id: 'x', kind: 'WHAT' }] }) });
    const e2 = await throws(() => nk.m.detail('B-1'));
    chk(!!e && e.code === 'SHAPE' && !!e2 && e2.code === 'SHAPE', '판이 없거나 모르는 댓글 종류면 SHAPE 로 던진다');
  }

  say('── 3. 쓰기');
  {
    let mode = 'ok';
    const { m, authed } = mk(S.API, {
      'POST /v2/bugs': () => mode === 'off' ? offline() : mode === 'limit' ? apiErr(429, 'BUG_DAILY_LIMIT') : { number: 'B-1113-3' },
    });
    const r = await m.write({ vis: 'prv', cat: 'myhome', title: '  제목 ', body: ' 본문  ', env: 'v1 · macOS' });
    const b = authed.log[0].body;
    chk(r.number === 'B-1113-3' && authed.log[0].path === '/v2/bugs', 'POST /v2/bugs → { number }');
    chk(b.visibility === 'PRIVATE' && b.category === 'MYHOME' && b.title === '제목' && b.body === '본문' && b.env === 'v1 · macOS' && !('notice' in b),
      '  본문 — 서버 이름(PRIVATE · MYHOME) · 앞뒤 공백 걷음 · 공지는 켤 때만');
    chk(['name', 'code', 'authUid', 'nick', 'userCode'].every(k => !(k in b)) && Object.keys(b).sort().join() === 'body,category,env,requestId,title,visibility',
      '  내 이름 · 코드 · uid 를 싣지 않는다(글쓴이는 서버가 토큰에서 정한다)');
    await m.write({ vis: 'pub', cat: 'etc', title: 't', body: 'b', notice: true });
    chk(authed.log[1].body.notice === true && !('env' in authed.log[1].body), '공지 글은 notice: true 를 싣는다 · 환경이 없으면 env field 없음');
    const id1 = authed.log[0].body.requestId, id2 = authed.log[1].body.requestId;
    mode = 'off';
    await throws(() => m.write({ vis: 'pub', cat: 'bug', title: 't', body: 'b' }));
    await throws(() => m.write({ vis: 'pub', cat: 'bug', title: 't', body: 'b' }));
    const id3 = authed.log[2].body.requestId, id4 = authed.log[3].body.requestId;
    mode = 'limit';
    await throws(() => m.write({ vis: 'pub', cat: 'bug', title: 't', body: 'b' }));
    await throws(() => m.write({ vis: 'pub', cat: 'bug', title: 't', body: 'b' }));
    const id5 = authed.log[4].body.requestId, id6 = authed.log[5].body.requestId;
    chk(id1 !== id2 && id3 === id4 && id5 === id3 && id6 !== id5 && [id1, id2, id3, id6].every(x => /^[A-Za-z0-9_-]{8,64}$/.test(x)),
      '요청 번호 — 성공 뒤 새 번호 · 닿지 못하면 같은 번호(두 번 안 올라감) · 서버가 거절하면 그다음은 새 번호');
    const bad = await throws(() => m.write({ vis: 'secret', cat: 'bug', title: 't', body: 'b' }));
    chk(!!bad && bad.code === 'INVALID' && authed.log.length === 6, '모르는 공개 범위는 요청 없이 던진다');
    mode = 'ok';
    await m.write({ vis: 'pub', cat: 'bug', title: 't', body: 'b', anon: true });
    await m.write({ vis: 'pub', cat: 'bug', title: 't', body: 'b', anon: false });
    chk(authed.log[6].body.anonymous === true && !('anonymous' in authed.log[7].body), '★ 공개 글 익명 — anon: true 일 때만 anonymous: true(아니면 칸 없음 · 지금과 같음)');
    const n0 = authed.log.length;
    const a1 = await throws(() => m.write({ vis: 'prv', cat: 'bug', title: 't', body: 'b', anon: true }));
    const a2 = await throws(() => m.write({ vis: 'pub', cat: 'bug', title: 't', body: 'b', anon: true, notice: true }));
    chk(!!a1 && a1.code === 'INVALID' && !!a2 && a2.code === 'INVALID' && authed.log.length === n0, '  비공개 · 공지에 익명은 요청 없이 던진다(서버도 거절)');
  }
  {
    const { m, authed } = mk(S.API, {
      'POST /v2/bugs/B-1/replies': null, 'PATCH /v2/bugs/B-1/visibility': { visibility: 'PRIVATE', version: 5 },
      'PUT /v2/bugs/B-1/like': { likeCount: 7, liked: true }, 'PUT /v2/me/bugs/B-1/seen': null, 'GET /v2/me/bugs/quota': { dailyMax: 5, usedToday: 2 },
    });
    await m.reply('B-1', { text: ' 더 알려요 ', status: 'unfixed' });
    const rb = authed.log[0].body;
    chk(authed.log[0].path === '/v2/bugs/B-1/replies' && rb.text === '더 알려요' && rb.status === 'UNFIXED' && /^req-id-/.test(rb.requestId) && Object.keys(rb).length === 3,
      '답글 — { requestId, text, status(대문자) } 만');
    const noSt = await throws(() => m.reply('B-1', { text: 'x', status: '' }));
    chk(!!noSt && noSt.code === 'INVALID' && authed.log.length === 1, '  상태가 없으면 요청 없이 던진다(서버가 상태를 꼭 받는다)');
    const v = await m.setVis('B-1', 4, 'prv');
    chk(authed.log[1].method === 'PATCH' && JSON.stringify(authed.log[1].body) === '{"version":4,"visibility":"PRIVATE"}' && v.vis === 'prv' && v.version === 5,
      '공개 범위 — PATCH /v2/bugs/{number}/visibility { version, visibility } → { vis, version }');
    const lk = await m.like('B-1'); await m.seen('B-1');
    chk(authed.log[2].method === 'PUT' && authed.log[2].path === '/v2/bugs/B-1/like' && authed.log[3].method === 'PUT' && authed.log[3].path === '/v2/me/bugs/B-1/seen',
      '👍 PUT /v2/bugs/{number}/like · 봤음 PUT /v2/me/bugs/{number}/seen');
    chk(!!lk && lk.likeN === 7 && lk.liked === true && Object.keys(lk).length === 2,
      '  👍 응답 수로 그린다 — { likeCount, liked } → { likeN, liked }(본 수 + 1 이 아니라 서버의 수)');
    const zero = mk(S.API, { 'PUT /v2/bugs/B-2/like': { likeCount: 0, liked: false } });
    const z = await zero.m.like('B-2');
    chk(z.likeN === 0 && z.liked === false, '  경계 — 수 0 · liked false 도 그대로 받는다');
    for(const [why, d] of [['응답 없음', null], ['수가 글자', { likeCount: '3', liked: true }], ['음수', { likeCount: -1, liked: true }],
      ['소수', { likeCount: 1.5, liked: true }], ['liked 없음', { likeCount: 3 }]]){
      const bad = mk(S.API, { 'PUT /v2/bugs/B-3/like': d });
      const e = await throws(() => bad.m.like('B-3'));
      chk(!!e && e.code === 'SHAPE', '  👍 응답 모양이 틀리면 던진다 — ' + why);
    }
    const q = await m.quota();
    chk(q.dailyMax === 5 && q.usedToday === 2, '남은 수 — GET /v2/me/bugs/quota → { dailyMax, usedToday }');
    const adm = mk(S.API, { 'GET /v2/me/bugs/quota': { dailyMax: null, usedToday: 9 } });
    chk((await adm.m.quota()).dailyMax === null, '  관리자는 dailyMax null(상한 없음)');
  }

  say('── 4. 배지 수');
  {
    let hold = null, val = 3;
    const { m } = mk(S.API, { 'GET /v2/me/bugs/unseen-count': () => hold ? hold.p : val });
    chk(m.badgeCount() === null, '받기 전엔 null(모름)');
    chk(await m.refreshBadge() === 3 && m.badgeCount() === 3, '받으면 기억한다');
    m.reset();
    chk(m.badgeCount() === null, 'reset → null');
    let res; hold = { p: new Promise(r => { res = r; }) };
    const late = m.refreshBadge();
    m.reset();
    res(7); await late;
    chk(m.badgeCount() === null, 'reset 전에 보낸 받기가 늦게 와도 새 계정 수를 덮지 않는다');
    hold = null; val = 'x';
    const e = await throws(() => m.refreshBadge());
    chk(!!e && e.code === 'SHAPE' && m.badgeCount() === null, '수가 아니면 던지고 기억은 그대로');
  }

  say('── 4-2. 관리자 — 답변 · 오픈카톡 기본 링크');
  {
    const { m, authed } = mk(S.API, { 'POST /v2/admin/bugs/B-1/answers': null });
    const lastIso = '2026-11-10T02:00:00Z';
    await m.answer('B-1', { seenLastAnswerAt: lastIso, text: ' 확인했어요 ', status: 'fixed', vis: 'prv', kakaoLink: ' https://open.kakao.com/o/abc ' });
    const b = authed.log[0].body;
    chk(authed.log[0].method === 'POST' && authed.log[0].path === '/v2/admin/bugs/B-1/answers' && b.text === '확인했어요' && b.status === 'FIXED' && b.visibility === 'PRIVATE'
      && b.seenLastAnswerAt === lastIso && b.kakaoLink === 'https://open.kakao.com/o/abc' && /^req-id-/.test(b.requestId) && Object.keys(b).length === 6,
      '답변 — POST /v2/admin/bugs/{number}/answers { requestId, seenLastAnswerAt(받은 글자 그대로), text, status, visibility, kakaoLink }');
    await m.answer('B-1', { seenLastAnswerAt: null, text: 'x', status: 'checking', vis: 'pub' });
    const b2 = authed.log[1].body;
    chk(b2.seenLastAnswerAt === null && !('kakaoLink' in b2) && !('name' in b2) && !('code' in b2) && !('authUid' in b2), '  답변이 아직 없던 글 — seenLastAnswerAt null · 링크 없으면 칸을 싣지 않는다 · 내 이름 · 코드 없음');
    for(const [why, a] of [['빈 글', { seenLastAnswerAt: null, text: '  ', status: 'new', vis: 'pub' }], ['상태 없음', { seenLastAnswerAt: null, text: 'x', status: '', vis: 'pub' }],
      ['모르는 공개 범위', { seenLastAnswerAt: null, text: 'x', status: 'new', vis: 'secret' }], ['빈 글자 시각', { seenLastAnswerAt: '', text: 'x', status: 'new', vis: 'pub' }]]){
      const n0 = authed.log.length, e = await throws(() => m.answer('B-1', a));
      chk(!!e && e.code === 'INVALID' && authed.log.length === n0, '  ' + why + ' — 요청 없이 던진다');
    }
    const lost = mk(S.API, { 'POST /v2/admin/bugs/B-2/answers': () => offline() });
    await throws(() => lost.m.answer('B-2', { seenLastAnswerAt: null, text: 'x', status: 'new', vis: 'pub' }));
    await throws(() => lost.m.answer('B-2', { seenLastAnswerAt: null, text: 'x', status: 'new', vis: 'pub' }));
    chk(lost.authed.log[0].body.requestId === lost.authed.log[1].body.requestId, '  닿지 못해 다시 누르면 같은 요청 번호');
    const conf = mk(S.API, { 'POST /v2/admin/bugs/B-3/answers': () => apiErr(409, 'BUG_ANSWER_CONFLICT') });
    await throws(() => conf.m.answer('B-3', { seenLastAnswerAt: null, text: 'x', status: 'new', vis: 'pub' }));
    await throws(() => conf.m.answer('B-3', { seenLastAnswerAt: null, text: 'x', status: 'new', vis: 'pub' }));
    chk(conf.authed.log[0].body.requestId !== conf.authed.log[1].body.requestId, '  서버가 거절했으면 다음엔 새 요청 번호');
    chk(lib.KIND.CONFLICT === m.failOf(apiErr(409, 'BUG_ANSWER_CONFLICT')).kind && lib.KIND.GUIDE === m.failOf(apiErr(400, 'BUG_PRIVATE_ANSWER_ONLY')).kind, '  겹침(BUG_ANSWER_CONFLICT)은 겹침 갈래 · 비공개 글의 공개 답변은 안내 갈래');
    const pd = lib.postOf(detailRes());
    chk(pd.lastAnswerIso === '2026-11-10T02:00:00Z' && lib.postOf(detailRes({ lastAnswerAt: null })).lastAnswerIso === null, '  글 받기 — 마지막 운영자 답변 시각을 서버 글자 그대로 기억(없으면 null)');
  }
  {
    const row = (o) => Object.assign({ key: 'bug.report', value: { notice: '안내', link: 'https://open.kakao.com/o/a' }, default: { notice: '기본', link: '' }, version: 3, updatedBy: null, updatedAt: null, appliesOn: 'now' }, o || {});
    const { m, authed } = mk(S.API, {
      'GET /v2/admin/config': [{ key: 'room.limits', value: {}, version: 1 }, row()],
      'PUT /v2/admin/config/bug.report': (b) => row({ value: b.value, version: b.version + 1 }),
    });
    const c = await m.reportConfig();
    chk(authed.log[0].path === '/v2/admin/config' && c.version === 3 && c.notice === '안내' && c.link === 'https://open.kakao.com/o/a' && Object.keys(c).length === 3, '링크 받기 — GET /v2/admin/config 에서 bug.report 줄 → { version, notice, link }');
    const s2 = await m.saveReportLink(c, ' https://open.kakao.com/o/new ');
    chk(authed.log[1].method === 'PUT' && authed.log[1].path === '/v2/admin/config/bug.report' && JSON.stringify(authed.log[1].body) === '{"version":3,"value":{"notice":"안내","link":"https://open.kakao.com/o/new"}}'
      && s2.version === 4 && s2.link === 'https://open.kakao.com/o/new', '저장 — PUT /v2/admin/config/bug.report { version, value:{ notice(받은 그대로), link } } → 새 판');
    const cleared = await m.saveReportLink(c, '');
    chk(authed.log[2].body.value.link === '' && cleared.link === '', '  링크 비우기도 저장(서버가 허용)');
    for(const [why, cfg, l] of [['판 없음', { notice: '안내', link: '' }, ''], ['안내 글 없음', { version: 1, notice: '', link: '' }, '']]){
      const n0 = authed.log.length, e = await throws(() => m.saveReportLink(cfg, l));
      chk(!!e && e.code === 'INVALID' && authed.log.length === n0, '  ' + why + ' — 요청 없이 던진다');
    }
    const dflt = mk(S.API, { 'GET /v2/admin/config': [row({ value: null })] });
    chk((await dflt.m.reportConfig()).notice === '기본', '  값이 비었으면 기본값 칸을 쓴다');
    for(const [why, d] of [['목록이 아님', { a: 1 }], ['bug.report 줄 없음', [{ key: 'x', version: 1 }]], ['판 없음', [row({ version: 'a' })]], ['안내 글 없음', [row({ value: { link: '' } })]]]){
      const bad = mk(S.API, { 'GET /v2/admin/config': d });
      const e = await throws(() => bad.m.reportConfig());
      chk(!!e && e.code === 'SHAPE', '  받은 모양이 틀리면 던진다(빈 값으로 돌리지 않는다) — ' + why);
    }
    const conf = mk(S.API, { 'PUT /v2/admin/config/bug.report': () => apiErr(409, 'CONCURRENT_UPDATE') });
    const e = await throws(() => conf.m.saveReportLink(c, ''));
    chk(!!e && conf.m.failOf(e).kind === lib.KIND.CONFLICT, '  판이 다르면(409 CONCURRENT_UPDATE) 겹침 갈래');
  }

  say('── 4-3. 📎 답글 사진');
  {
    const lib = loadMod(S.API);
    chk(!('IMAGES_MAX' in lib) && !('BUG_IMG_MAX' in BB) && BB.BUG_IMG_OUT_MAX === 2 * 1024 * 1024,
      '장 수는 앱에 박지 않는다(서버 imagesMax) · 파일 상한 2MB 는 bug-board.js 한 곳(provider 는 deps.lib 로 읽는다)');
    const { m, authed, ups } = mk(S.API, {
      owner: 'uid-A',
      'GET /v2/bugs/B-1': detailRes({ number: 'B-1', canAttachImages: true, imagesMax: 3, comments: [
        { id: 'a1', kind: 'ADMIN_ANSWER', text: '사진 주세요', visibility: 'PUBLIC', askImages: true, createdAt: '2026-11-10T03:00:00Z' },
        { id: 'r1', kind: 'AUTHOR_REPLY', text: '여기요', images: [{ url: 'https://img.example/x.jpg' }, { url: 'https://img.example/y.jpg' }], imageCount: 2, createdAt: '2026-11-10T04:00:00Z' },
        { id: 'r2', kind: 'AUTHOR_REPLY', text: '남에겐', images: [], imageCount: 3, createdAt: '2026-11-10T05:00:00Z' },
        { id: 'r3', kind: 'AUTHOR_REPLY', text: '지움', images: [], imageCount: 0, imagesExpired: true, createdAt: '2026-11-10T06:00:00Z' },
        { id: 'r4', kind: 'AUTHOR_REPLY', text: '옛 서버', createdAt: '2026-11-10T07:00:00Z' },
      ] }),
      'POST /v2/bugs/B-1/replies': null,
      'POST /v2/admin/bugs/B-1/answers': null,
    });
    const early = await throws(() => m.uploadImage('B-1', jpg(100)));
    chk(!!early && early.code === 'NOT_RECEIVED' && ups.length === 0, 'uploadImage — 글을 읽기 전엔 요청 없이 NOT_RECEIVED');
    const p = await m.detail('B-1');
    const c = (id) => p.comments.find(x => x.id === id);
    chk(p.canAttach === true && p.imageMax === 3 && c('a1').askImages === true && c('r1').askImages === false, '글 canAttachImages → canAttach · 서버가 준 장 수 imagesMax → imageMax · 답변 askImages');
    chk(c('r1').images.join() === 'https://img.example/x.jpg,https://img.example/y.jpg' && c('r1').imageN === 2 && c('r1').imagesGone === false,
      '  글쓴이 · 운영자 — 사진 주소 차례대로 · 수');
    chk(c('r2').images.length === 0 && c('r2').imageN === 3 && c('r3').imagesGone === true && c('r3').imageN === 0 && c('r4').images.length === 0 && c('r4').imageN === 0,
      '  남 — 주소 없이 수만 · 지운 사진 표시 · 칸이 없으면(옛 서버) 사진 없음');
    const noAttach = mk(S.API, { 'GET /v2/bugs/B-2': detailRes({ number: 'B-2' }) });
    const na = await noAttach.m.detail('B-2');
    chk(na.canAttach === false && na.imageMax === null, '  canAttachImages 가 없으면 false · 장 수 null(모르면 열지 않는다)');
    for(const [mx, why] of [[undefined, '없음'], [0, '0'], [2.5, '소수'], ['4', '글자']]){
      const b = mk(S.API, { 'GET /v2/bugs/B-6': detailRes({ number: 'B-6', canAttachImages: true, imagesMax: mx }) });
      const e = await throws(() => b.m.detail('B-6'));
      chk(!!e && e.code === 'SHAPE', '  붙일 수 있다는데 장 수가 ' + why + ' → 던진다(모르는 상한으로 칸을 열지 않는다)');
    }
    for(const [bad, why] of [[[{ url: '' }], '빈 주소'], [['https://x'], '주소만(모양 틀림)'], [{ url: 'https://x' }, '배열이 아님']]){
      const b = mk(S.API, { 'GET /v2/bugs/B-3': detailRes({ number: 'B-3', comments: [{ id: 'r', kind: 'AUTHOR_REPLY', text: 't', images: bad }] }) });
      const e = await throws(() => b.m.detail('B-3'));
      chk(!!e && e.code === 'SHAPE', '  사진 칸 모양이 틀리면 던진다 — ' + why);
    }
    const lessN = mk(S.API, { 'GET /v2/bugs/B-4': detailRes({ number: 'B-4', comments: [{ id: 'r', kind: 'AUTHOR_REPLY', text: 't', images: [{ url: 'https://x/1' }, { url: 'https://x/2' }], imageCount: 1 }] }) });
    chk(!!(await throws(() => lessN.m.detail('B-4'))), '  수(imageCount)가 받은 주소보다 작으면 던진다');

    const u = await m.uploadImage('B-1', jpg(1000));
    chk(u === 'https://img.example/1.jpg' && ups.length === 1 && ups[0].kind === 'bug' && ups[0].img.type === 'image/jpeg' && ups[0].o.expectOwner === 'uid-A',
      'uploadImage — own-image bug 로 · 글을 읽을 때의 주인으로만(expectOwner)');
    const big = await throws(() => m.uploadImage('B-1', jpg(2 * 1024 * 1024 + 1)));
    const edge = await m.uploadImage('B-1', jpg(2 * 1024 * 1024));
    const pngE = await throws(() => m.uploadImage('B-1', png(100)));
    chk(!!big && big.code === 'IMAGE_UPLOAD' && !!edge && !!pngE && pngE.code === 'IMAGE_UPLOAD' && ups.length === 2, '  2MB 까지 · 넘으면 · PNG 면 요청 없이 IMAGE_UPLOAD');
    const failing = mk(S.API, { 'GET /v2/bugs/B-5': detailRes({ number: 'B-5' }), uploadFail: Object.assign(new Error('x'), { code: 'IMAGE_UPLOAD' }) });
    await failing.m.detail('B-5');
    const ue = await throws(() => failing.m.uploadImage('B-5', jpg(10)));
    chk(!!ue && ue.code === 'IMAGE_UPLOAD' && failing.m.failOf(ue).kind === lib.KIND.SITE && failing.m.failOf(Object.assign(new Error('o'), { code: 'OWNER_CHANGED' })).kind === lib.KIND.SITE,
      '  올리기 실패 · 계정 바뀜은 그 자리 번호 갈래(«닿지 못함» 공통 알림이 아니다)');
    m.reset();
    const afterReset = await throws(() => m.uploadImage('B-1', jpg(10)));
    chk(!!afterReset && afterReset.code === 'NOT_RECEIVED', '  reset 뒤엔 앞 계정이 읽은 글로 올리지 않는다');
    await m.detail('B-1');

    await m.reply('B-1', { text: '사진', status: 'unfixed', images: ['https://img.example/1.jpg', 'https://img.example/2.jpg'] });
    await m.reply('B-1', { text: '그냥', status: 'unfixed' });
    await m.reply('B-1', { text: '빈 목록', status: 'unfixed', images: [] });
    const rb = authed.log.filter(l => l.method === 'POST' && /replies$/.test(l.path)).map(l => l.body);
    chk(rb[0].images.join() === 'https://img.example/1.jpg,https://img.example/2.jpg' && !('images' in rb[1]) && !('images' in rb[2]),
      '답글 본문 — 사진은 있을 때만 싣는다(없으면 예전 본문 그대로)');
    const n0 = authed.log.length;
    const r4 = await throws(() => m.reply('B-1', { text: 't', status: 'unfixed', images: [1, 2, 3, 4].map(i => 'https://x/' + i) }));
    const rEmpty = await throws(() => m.reply('B-1', { text: 't', status: 'unfixed', images: [''] }));
    chk(!!r4 && r4.code === 'INVALID' && !!rEmpty && authed.log.length === n0, '  서버가 준 장 수(3)를 넘는 넷 · 빈 주소는 요청 없이 INVALID');
    const noA = mk(S.API, { 'GET /v2/bugs/B-2': detailRes({ number: 'B-2' }), 'POST /v2/bugs/B-2/replies': null });
    const rNo = await throws(() => noA.m.reply('B-2', { text: 't', status: 'unfixed', images: ['https://x/1'] }));
    await noA.m.detail('B-2');
    const rNo2 = await throws(() => noA.m.reply('B-2', { text: 't', status: 'unfixed', images: ['https://x/1'] }));
    chk(!!rNo && !!rNo2 && rNo2.code === 'INVALID' && noA.authed.log.filter(l => l.method === 'POST').length === 0, '  글을 안 읽었거나 · 붙일 수 없는 글이면 사진 답글은 요청 없이 INVALID');

    await m.answer('B-1', { seenLastAnswerAt: null, text: '사진 주세요', status: 'checking', vis: 'pub', askImages: true });
    await m.answer('B-1', { seenLastAnswerAt: null, text: '그냥', status: 'checking', vis: 'pub', askImages: false });
    const ab = authed.log.filter(l => l.method === 'POST' && /answers$/.test(l.path)).map(l => l.body);
    chk(ab[0].askImages === true && !('askImages' in ab[1]), '관리자 답변 — 사진 요청은 켤 때만 싣는다');
    const G = m.failOf(apiErr(409, 'BUG_IMAGES_NOT_ASKED')).kind, I = m.failOf(apiErr(400, 'BUG_IMAGE_INVALID')).kind;
    chk(G === lib.KIND.GUIDE && I === lib.KIND.SITE && typeof BB.GUIDE_TEXT.BUG_IMAGES_NOT_ASKED === 'string', '  사진 요청 없음 → 안내(문구는 bug-board.js) · 주소 거절 → 그 자리 번호');
  }

  say('── 4-4. 🩺 진단 기록');
  {
    const bytes = new Uint8Array([0x1f, 0x8b, 1]);
    const F = '2026-12-26T01:00:00.000Z', T = '2026-12-27T01:00:00.000Z', pk = { kind: 'diag', bytes, coversFrom: F, coversTo: T };
    const mkL = (o, more) => mk(S.API, Object.assign({ owner: 'uid-A', 'GET /v2/bugs/B-1': detailRes(Object.assign({ number: 'B-1' }, o)),
      'POST /v2/bugs/B-1/logs': { logId: 'L1', kind: 'diag', size: 3 }, 'POST /v2/bugs/B-1/replies': null, 'PATCH /v2/bugs/B-1/logs-consent': null, 'POST /v2/admin/bugs/B-1/answers': null, 'POST /v2/bugs': { number: 'B-9' } }, more || {}));
    const { m, authed } = mkL({ canAttachLogs: true, logMaxBytes: 524288, logsConsent: true, comments: [
      { id: 'a1', kind: 'ADMIN_ANSWER', text: '기록 주세요', visibility: 'PUBLIC', askLogs: true, createdAt: '2026-12-27T03:00:00Z' },
      { id: 'r1', kind: 'AUTHOR_REPLY', text: '여기요', logs: [{ logId: 'L0', kind: 'error', size: 2048, coversFrom: F, coversTo: T, createdAt: T }], createdAt: '2026-12-27T04:00:00Z' }] });
    const early = await throws(() => m.uploadLog('B-1', pk));
    chk(!!early && early.code === 'NOT_RECEIVED' && authed.log.length === 0, 'uploadLog — 글을 읽기 전엔 요청 없이 NOT_RECEIVED');
    const p = await m.detail('B-1');
    chk(p.canLog === true && p.logMax === 524288 && p.logsConsent === true && p.comments[0].askLogs === true && p.comments[1].askLogs === false, '글 canAttachLogs → canLog · logMaxBytes → logMax · logsConsent · 답변 askLogs');
    chk(JSON.stringify(p.comments[1].logs) === JSON.stringify([{ id: 'L0', kind: 'error', size: 2048, from: Date.parse(F), to: Date.parse(T) }]) && p.comments[0].logs.length === 0, '  붙은 기록 — 번호 · 종류 · 크기 · 기간(운영자에게만 온다 · 없으면 [])');
    const q = await mkL({}).m.detail('B-1');
    chk(q.canLog === false && q.logMax === null && q.logsConsent === null, '★ 칸이 없으면 못 붙임 · 동의는 null(모름 — 거절로 바꾸지 않는다)');
    chk((await throws(() => mkL({ canAttachLogs: true }).m.detail('B-1')) || {}).code === 'SHAPE' && (await throws(() => mkL({ comments: [{ id: 'r', kind: 'AUTHOR_REPLY', logs: [{ kind: 'diag' }], createdAt: T }] }).m.detail('B-1')) || {}).code === 'SHAPE',
      '  붙일 수 있는데 상한이 없음 · 기록 줄 모양이 틀림 → SHAPE');
    const id = await m.uploadLog('B-1', pk), up = authed.log[authed.log.length - 1];
    chk(id === 'L1' && up.path === '/v2/bugs/B-1/logs?kind=diag&coversFrom=' + encodeURIComponent(F) + '&coversTo=' + encodeURIComponent(T) && up.body === bytes && up.opts.rawType === 'application/gzip' && up.opts.expectOwner === 'uid-A',
      '★ 올리기 — 바이트 그대로(gzip) · 종류 · 기간은 query · 그 글을 읽은 로그인 주인으로만');
    const n0 = authed.log.length;
    let bad = 0; for(const x of [{ kind: 'etc' }, { bytes: new Uint8Array(0) }, { coversFrom: '' }, { coversTo: '어제' }]) if((await throws(() => m.uploadLog('B-1', Object.assign({}, pk, x))) || {}).code === 'INVALID') bad++;
    chk(bad === 4 && authed.log.length === n0, '  모르는 종류 · 빈 파일 · 기간 없음 → 요청 0');
    await m.sendLogs('B-1', { text: '(자동) 보냄', logIds: ['L1', 'L2'] });
    const s1 = authed.log[authed.log.length - 1];
    chk(s1.path === '/v2/bugs/B-1/replies' && Object.keys(s1.body).sort().join() === 'logIds,requestId,text' && s1.body.logIds.join() === 'L1,L2' && s1.opts.expectOwner === 'uid-A', '★ 자동 답글 — 기록 번호만 · 상태는 싣지 않는다(글 상태 그대로)');
    chk((await throws(() => m.sendLogs('B-1', { text: 'x', logIds: [] })) || {}).code === 'INVALID' && (await throws(() => m.sendLogs('B-1', { text: 'x', logIds: ['1', '2', '3'] })) || {}).code === 'INVALID', '  기록 없는 자동 답글 · 셋 이상은 요청 0');
    await m.revokeLogs('B-1'); const rv = authed.log[authed.log.length - 1];
    chk(rv.method === 'PATCH' && rv.path === '/v2/bugs/B-1/logs-consent' && JSON.stringify(rv.body) === '{"logsConsent":false}' && rv.opts.expectOwner === 'uid-A', '★ 동의 거두기 — 끄기만 · 그 글을 읽은 로그인 주인으로만');
    { const z = mkL({}); chk((await throws(() => z.m.revokeLogs('B-1')) || {}).code === 'NOT_RECEIVED' && z.authed.log.length === 0, '  글을 읽기 전엔 거두기 요청 0'); }
    chk(m.isTooSoon({ status: 429, code: 'BUG_REPLY_TOO_SOON' }) && !m.isTooSoon({ status: 400, code: 'BUG_LOGS_NOT_ASKED' }) && !m.isTooSoon(offline()), '  답글 간격 거절만 isTooSoon');
    /* 닿지 못한 자동 답글의 번호를 손으로 쓴 답글이 이어 쓰면 서버가 앞 결과를 돌려줘 답글이 사라진다 */
    let off = true;
    const K = mkL({ canAttachLogs: true, logMaxBytes: 9, logsConsent: true }, { 'POST /v2/bugs/B-1/replies': () => { if(off) throw offline(); return null; } });
    await K.m.detail('B-1');
    await throws(() => K.m.sendLogs('B-1', { text: 'a', logIds: ['L1'] })); off = false;
    await K.m.reply('B-1', { text: '손으로', status: 'unfixed' });
    const ids = K.authed.log.filter((x) => /replies$/.test(x.path)).map((x) => x.body.requestId);
    chk(ids.length === 2 && ids[0] !== ids[1], '★ 자동 답글과 손으로 쓴 답글은 요청 번호가 다르다');
    await m.reply('B-1', { text: '붙임', status: 'unfixed', logIds: ['L1'] });
    const r1 = authed.log[authed.log.length - 1].body; await m.reply('B-1', { text: '글만', status: 'unfixed' });
    chk(r1.logIds.join() === 'L1' && r1.status === 'UNFIXED' && !('logIds' in authed.log[authed.log.length - 1].body), '  손으로 붙인 답글 — logIds 는 있을 때만');
    const ans = { text: 't', status: 'checking', vis: 'pub', seenLastAnswerAt: null };
    await m.answer('B-1', Object.assign({ askLogs: true }, ans)); const a1 = authed.log[authed.log.length - 1].body; await m.answer('B-1', Object.assign({ askLogs: false }, ans));
    chk(a1.askLogs === true && !('askLogs' in authed.log[authed.log.length - 1].body), '  관리자 기록 요청 — 켤 때만');
    const w = { vis: 'pub', cat: 'bug', title: 't', body: 'b' }, W = async (o) => { await m.write(Object.assign({}, w, o)); return authed.log[authed.log.length - 1].body; };
    chk((await W({ logsConsent: true })).logsConsent === true && (await W({ logsConsent: false })).logsConsent === false && !('logsConsent' in (await W({}))), '★ 새 글 — 고른 동의 그대로(끔도 싣는다) · 칸이 없었으면 싣지 않는다');
  }

  say('── 5. 오류 갈래');
  {
    const { m } = mk(S.API, {});
    const K = lib.KIND;
    const cases = [
      [apiErr(429, 'BUG_DAILY_LIMIT'), K.GUIDE], [apiErr(429, 'BUG_REPLY_TOO_SOON'), K.GUIDE], [apiErr(409, 'BUG_VIS_LOCKED'), K.GUIDE],
      [apiErr(404, 'BUG_NOT_FOUND'), K.MISSING], [apiErr(403, 'BUG_PRIVATE'), K.PRIVATE], [apiErr(409, 'CONCURRENT_UPDATE'), K.CONFLICT],
      [apiErr(401, 'AUTH_REQUIRED'), K.COMMON], [offline(), K.COMMON], [apiErr(400, 'BUG_INVALID'), K.SITE], [Object.assign(new Error('x'), { code: 'SHAPE' }), K.SITE],
    ];
    chk(cases.every(([e, k]) => m.failOf(e).kind === k), '안내 · 없는 글 · 비공개 · 겹침 · 공통 · 닿지 못함 · 그 밖 — ' + cases.map(([e]) => m.failOf(e).kind).join(' · '));
    chk(JSON.stringify(m.KIND) === JSON.stringify(lib.KIND) && JSON.stringify(Object.keys(m.ERRORS)) === JSON.stringify(Object.keys(lib.ERRORS)), '인스턴스가 갈래 · 기능 표를 같이 내놓는다(화면이 전역을 다시 읽지 않게)');
  }
}

async function runAll(){
  const S = Object.assign({}, SRC0);
  await judge(S);
  say('── 6. mutation test — 하나라도 못 잡으면 빨강');
  const breaks = [
    ['익명을 비공개 · 공지에도 실음', S.API.replace("    if(p.vis !== 'pub' || p.notice === true) throw invalid('익명은 공개 제보에만');\n", ''), '규칙 밖 요청'],
    ['본인 · 관리자의 익명 글을 실명으로', S.API.replace(' || s.postedAnonymously === true', ''), '이름이 보임'],
    ['익명을 안 실음', S.API.replace('    body.anonymous = true;\n', ''), '체크해도 이름이 보임'],
    ['줄 맞춤에서 mine 을 뺌', S.API.replace("mine: s.mine === true,", 'mine: false,'), '«내 글» 표시'],
    ['못 받음을 빈 목록으로 돌림', S.API.replace("return pageOf(await get(PATHS.list + queryOf({ filter, limit: n, cursor: nonEmpty(cursor) ? cursor : null })));",
      "try{ return pageOf(await get(PATHS.list + queryOf({ filter, limit: n, cursor: nonEmpty(cursor) ? cursor : null }))); }catch(_){ return { items: [], next: null }; }"), '실패 ≠ 없음'],
    ['닿지 못해도 번호를 끝냄', S.API.replace('if(e && e.status) ids.settle(key);', 'ids.settle(key);'), '두 번 올라감'],
    ['배지 epoch 를 안 봄', S.API.replace('if(at === epoch) badge = n;', 'badge = n;'), '늦은 답이 새 계정 수를 덮음'],
    ['👍 응답을 안 보고 본 수 + 1', S.API.replace("return { likeN: d.likeCount, liked: d.liked };", "return { likeN: 1, liked: true };"), '서버 수로 그림'],
    ['👍 응답 모양을 안 봄', S.API.replace("if(!isObj(d) || !cnt(d.likeCount) || typeof d.liked !== 'boolean') throw shapeError('공감 수');", ''), '모양 틀림 던짐'],
    ['답변에 본 시각을 안 실음', S.API.replace("seenLastAnswerAt: a.seenLastAnswerAt == null ? null : a.seenLastAnswerAt,", ''), '겹침을 서버가 못 가림'],
    ['링크 저장에 판을 안 실음', S.API.replace('{ version: cfg.version, value: { notice: cfg.notice, link: l } }', '{ value: { notice: cfg.notice, link: l } }'), '두 관리자가 덮어씀'],
    ['📎 사진을 읽은 주인 없이 올림', S.API.replace("ownImage.upload('bug', img, { expectOwner: owners.get(number).who })", "ownImage.upload('bug', img, {})"), '계정이 바뀌어도 올라감'],
    ['📎 글을 안 읽어도 올림', S.API.replace("if(!nonEmpty(number) || !owners.has(number)) throw codeError(NOT_READ_CODE, '글을 받기 전에는 사진", "if(!nonEmpty(number)) throw codeError(NOT_READ_CODE, '글을 받기 전에는 사진"), '읽기 전 올리기'],
    ['📎 reset 이 주인 기억을 안 비움', S.API.replace(' owners.clear(); },', ' },'), '앞 계정 글로 올림'],
    ['📎 서버 장 수를 안 봄', S.API.replace('images.length <= seen.max', 'true'), '서버 상한을 넘는 사진'],
    ['📎 장 수 없이도 칸을 엶', S.API.replace("if(canAttach && !(cnt(d.imagesMax) && d.imagesMax >= 1)) throw shapeError('사진 장 수');", ''), '모르는 상한'],
    ['📎 PNG 도 받음', S.API.replace("const IMAGE_TYPES = Object.freeze(['image/jpeg']);", "const IMAGE_TYPES = Object.freeze(['image/jpeg', 'image/png']);"), 'Storage 규칙이 거절할 것을 올림'],
    ['📎 사진 없는 답글에도 images 를 실음', S.API.replace('if(images.length) body.images = images.slice();', 'body.images = images.slice();'), '옛 본문이 바뀜'],
    ['📎 사진 요청을 늘 실음', S.API.replace('if(a.askImages === true) body.askImages = true;', 'body.askImages = a.askImages === true;'), '꺼도 칸이 감'],
    ['📎 올리기 실패를 공통 갈래로', S.API.replace('[IMAGE_UPLOAD_CODE]: row(KIND.SITE), ', ''), '«닿지 못함» 으로 잘못 알림'],
    ['📎 canAttach 를 늘 참', S.API.replace('const canAttach = d.canAttachImages === true;', 'const canAttach = true;'), '모르는데 칸을 엶'],
    ['🩺 모르는 동의를 거절로', S.API.replace("typeof d.logsConsent === 'boolean' ? d.logsConsent : null", 'd.logsConsent === true'), '보관본을 지움'],
    ['🩺 상한 없이도 붙이게 함', S.API.replace("  if(canLog && !(cnt(d.logMaxBytes) && d.logMaxBytes >= 1)) throw shapeError('기록 크기 상한');\n", ''), '모르는 상한'],
    ['🩺 기록을 주인 없이 올림', S.API.replace('{ rawType: LOG_TYPE, expectOwner: owners.get(number).who }', '{ rawType: LOG_TYPE }'), '계정이 바뀌어도 올라감'],
    ['🩺 자동 답글이 손 답글과 같은 번호', S.API.replace('await once(logsKey(number)', 'await once(replyKey(number)'), '다음 답글이 사라짐'],
    ['🩺 기간을 안 실음', S.API.replace('queryOf({ kind: p.kind, coversFrom: p.coversFrom, coversTo: p.coversTo })', 'queryOf({ kind: p.kind })'), '서버가 400'],
    ['🩺 거두기를 읽은 주인에 안 묶음', S.API.replace('{ logsConsent: false }, { expectOwner: owners.get(number).who }', '{ logsConsent: false }, {}'), '다른 계정으로 감'],
    ['🩺 끈 동의를 안 실음', S.API.replace("if(typeof p.logsConsent === 'boolean') body", 'if(p.logsConsent) body'), '고른 값이 안 감'],
    ['새 글에 내 코드를 실음', S.API.replace('const body = { requestId,', "const body = { code: 'ME', requestId,"), '신원은 토큰에서만'],
  ];
  for(const [name, src, what] of breaks){
    if(src === S.API){ chk(false, name + ' — 바꿀 글을 못 찾음'); continue; }
    quiet = true; qfail = 0;
    try{ await judge(Object.assign({}, S, { API: src })); }catch(_){ qfail++; }
    quiet = false;
    chk(qfail > 0, name + ' → 빨강(' + what + ')');
  }
  say('\n통과 ' + pass + ' · 실패 ' + fail);
  if(!fail) say('전부 통과');
  process.exit(fail ? 1 : 0);
}
runAll();
