/* secret-code-ui.js — 🎲 [⚙ 방 설정] 안 «방 코드» 줄(내 시크릿룸 안 · 방장만): 지금 코드 · [코드 바꾸기] · 확인 창 · 다시 바꿀 수 있는 날. 바꾸면 방에서 나와 이 칸은 닫힌다.
   방 설정 칸(room-info-ui.js)의 열림 · 닫힘 알림(onPanel)을 받아 줄을 읽고 그린다. 같은 칸이 방 창(ri) · F1 방 연결 탭(fsRi) 두 곳에 있고 상태는 하나다.
   값은 모두 서버가 준 것(secret-code.js) — 못 읽으면 «불러오지 못했어요 · 다시 시도»(바꿀 수 있는지 짐작하지 않는다) · 바꾸기 실패는 E-ROOM-19.
   classic script(window.TwSecretCodeUi) — app.js 가 코드 기억 줄 뒤에서 createSecretCodeUi(deps). 검사: checks/sim-secret-code.js */
(function(){

const VIEWS = Object.freeze(['ri', 'fsRi']);   // 칸 id 머리 — room-info-ui.js VIEWS 와 같다
const TEXT = Object.freeze({
  loading: '불러오는 중…',
  failed: '불러오지 못했어요',
  next: (day) => '지금 바꾸면 ' + day + ' 부터 다시 바꿀 수 있어요.',
  againTail: ' 부터 다시 바꿀 수 있어요.',
  stale: '다른 PC 에서 이미 바꿨어요.',
  oldCode: '지금 코드로는 더 이상 들어올 수 없어요.',
  close: [{ b: '방에 있는 사람이 모두 나가게 돼요.', warn: true }, ' 나는 새 코드로 다시 들어가요.'],
  chat: ['방장이 만든 채널의 대화는 ', { b: '지워져요.' }, ' #일반 대화와 공지는 그대로예요.'],
  forget: (n) => ['코드를 기억한 ', { b: n + '명' }, '이 모두 지워져요. 다시 초대하거나 새 코드를 알려 주세요.'],
  forgetNone: '다시 부를 사람에게 새 코드를 알려 주세요.',
  term: (day) => day ? ['이용 기간은 그대로예요 (', { b: day }, ' 까지).'] : '이용 기간은 그대로예요.',
  auto: '새 코드는 자동 지정입니다.',
  want: '\n원하는 코드를 사용하려면 이용 기간이 끝난 뒤 새로 후원하면서 정해 주세요.',
});

/** ms → «YYYY.MM.DD»(이 PC 시간대) */
function dayText(ms){
  const d = new Date(ms), p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate());
}

/** 확인 창 글 → { lines: 목록 줄들(글 | 조각들 — { b: 굵게, warn: 붉게 }), want: ★ 줄 } — 끝나는 날이 없는 방엔 «기간이 끝난 뒤» 를 적지 않는다 */
function confirmText(s){
  return {
    lines: [TEXT.oldCode, TEXT.close, TEXT.chat, s.remembered ? TEXT.forget(s.remembered) : TEXT.forgetNone,
      TEXT.term(s.expiresAt === null ? '' : dayText(s.expiresAt)), [{ b: dayText(s.nextAt) }, TEXT.againTail]],
    want: TEXT.auto + (s.expiresAt === null ? '' : TEXT.want),
  };
}

/**
 * @param {{
 *   read: () => Promise<object|null>, mineHere: () => Promise<boolean>,   // secret-code.js
 *   changeCode: (from: string) => Promise<void>,          // 바꾸고 새 코드로 다시 들어가기까지(secret-room-setup.js) — 바꾸지 못하면 던진다
 *   codes: { STALE: string, TOO_SOON: string, NOT_FOUND: string },
 *   enabled: () => boolean,                               // 서버 기능 표 secretCodeChange — 꺼져 있으면 줄째 없다
 *   onPanel: (fn: (prefix: string, open: boolean) => void) => void,   // room-info-ui.js
 *   notifyError: (code: string, err?: unknown) => void,
 * }} deps
 */
function createSecretCodeUi(deps){
const { read, mineHere, changeCode, codes, enabled, onPanel, notifyError } = deps;
if(!enabled()) return;

const $ = (id) => document.getElementById(id);
const views = VIEWS.map((p) => ({ p, el: (k) => $(p + 'Code' + k), open: false }));
const REST = Object.freeze({ status: 'idle', data: null, ask: false, busy: false, why: '' });
let st = REST;                      // status: idle · loading · ready · failed
let gen = 0;                        // 닫거나 다시 열면 앞 읽기의 답을 버린다
let changing = Promise.resolve();   // 가고 있는 바꾸기 — 끝난 뒤 읽는다

function paintConfirm(v){
  v.el('Confirm').hidden = !st.ask;
  if(!st.ask) return;
  const t = confirmText(st.data), list = v.el('List');
  list.textContent = '';
  for(const line of t.lines){
    const li = document.createElement('li');
    [].concat(line).forEach((s) => {
      const part = document.createElement(s.b ? 'b' : 'span');
      part.textContent = s.b || s;
      if(s.warn) part.className = 'ri-code-warn';
      li.appendChild(part);
    });
    list.appendChild(li);
  }
  v.el('Want').textContent = t.want;
  v.el('No').disabled = st.busy;
  v.el('Yes').disabled = st.busy;
}
function paintView(v){
  const row = v.el('Row');
  row.hidden = !v.open || st.status === 'idle';
  if(row.hidden) return;
  const d = st.status === 'ready' ? st.data : null;
  v.el('Now').textContent = d ? d.code : (st.status === 'loading' ? TEXT.loading : TEXT.failed);
  v.el('Now').classList.toggle('on', !!d);
  v.el('Retry').hidden = st.status !== 'failed';
  v.el('Btn').hidden = !d;
  v.el('Btn').disabled = !d || !d.canChange || st.ask;
  const day = d && !st.ask ? (d.canChange ? TEXT.next(dayText(d.nextAt)) : dayText(d.nextAt) + TEXT.againTail) : '';
  v.el('Hint').textContent = (st.why && day) ? st.why + ' ' + day : day;
  paintConfirm(v);
}
function set(patch){ st = Object.assign({}, st, patch); views.forEach(paintView); }

/* stale — 다른 PC 가 먼저 바꿔 거절됐다(까닭을 같이 보인다) */
async function load(stale){
  const g = ++gen;
  st = REST;
  set({ status: 'loading' });
  let next;
  try{
    await changing;
    const mine = (g === gen) ? await mineHere() : false;
    if(g !== gen) return;
    const data = mine ? await read() : null;   // 내 시크릿룸이 아니거나 그새 끝났다 — 줄째 없음
    next = data ? { status: 'ready', data, why: stale ? TEXT.stale : '' } : { status: 'idle' };
  }catch(e){
    console.warn('[방] 시크릿룸 코드 상태를 읽지 못했어요', e);
    next = { status: 'failed' };
  }
  if(g === gen) set(next);
}

function change(){
  if(!st.ask || st.busy) return;
  const g = gen, from = st.data.code;
  set({ busy: true });
  const run = async () => {
    try{ await changeCode(from); return { ok: true }; }
    catch(e){
      const known = !!e && (e.code === codes.STALE || e.code === codes.TOO_SOON || e.code === codes.NOT_FOUND);   // 서버 상태가 화면과 다르다 — 다시 읽으면 까닭(날짜)이 보인다
      if(!known) notifyError('E-ROOM-19', e);
      return { known, stale: known && e.code === codes.STALE };
    }
  };
  const p = run();
  changing = p.then(() => {});
  p.then((r) => {
    if(g !== gen) return;
    if(r.ok || r.known) load(r.stale);   // 바꿨으면 방에서 나오며 이 칸이 닫혀 여기까지 오지 않는다 — 열려 있으면 서버 값을 다시 읽는다
    else set({ busy: false });   // 확인 창을 둔 채 — 다시 누르면 같은 요청 번호로 간다
  });
}

onPanel((p, isOpen) => {
  const v = views.find((x) => x.p === p);
  if(isOpen){ v.open = true; load(); return; }
  if(!v.open) return;
  v.open = false;
  if(!views.some((x) => x.open)){ gen++; st = REST; }
  paintView(v);
});
for(const v of views){
  v.el('Btn').onclick = () => { if(st.status === 'ready' && st.data.canChange) set({ ask: true, why: '' }); };
  v.el('No').onclick = () => { if(!st.busy) set({ ask: false }); };
  v.el('Yes').onclick = change;
  v.el('Retry').onclick = () => { load(); };
}
}

window.TwSecretCodeUi = Object.freeze({ dayText, confirmText, createSecretCodeUi });

})();
