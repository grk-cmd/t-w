/* secret-code-ui.js — 🎲 [⚙ 방 설정] 안 «방 코드» 줄(내 시크릿룸 안 · 방장만): 지금 코드 · [코드 바꾸기] · 확인 창 · 다시 바꿀 수 있는 날.
   방 설정 칸(room-info-ui.js)의 열림 · 닫힘 알림(onPanel)을 받아 줄을 읽고 그린다. 같은 칸이 방 창(ri) · F1 방 연결 탭(fsRi) 두 곳에 있고 상태는 하나다.
   값은 모두 서버가 준 것(secret-code.js) — 못 읽으면 «불러오지 못했어요 · 다시 시도»(바꿀 수 있는지 짐작하지 않는다) · 바꾸기 실패는 E-ROOM-19.
   classic script(window.TwSecretCodeUi) — app.js 가 코드 기억 줄 뒤에서 createSecretCodeUi(deps). 검사: checks/sim-secret-code.js */
(function(){

const VIEWS = Object.freeze(['ri', 'fsRi']);   // 칸 id 머리 — room-info-ui.js VIEWS 와 같다
const TEXT = Object.freeze({
  loading: '불러오는 중…',
  failed: '불러오지 못했어요',
  next: (day) => '지금 바꾸면 ' + day + ' 부터 다시 바꿀 수 있어요.',
  again: (day) => day + ' 부터 다시 바꿀 수 있어요.',
  stale: '다른 PC 에서 이미 바꿨어요.',
  oldCode: '지금 코드로는 더 이상 들어올 수 없어요.',
  forget: (n) => ['코드를 기억한 ', n + '명', '이 모두 지워져요. 다시 초대하거나 새 코드를 알려 주세요.'],   // 가운데는 굵게
  forgetNone: '다시 부를 사람에게 새 코드를 알려 주세요.',
  stay: '지금 방에 있는 사람은 나갈 때까지 있을 수 있어요.',
  term: (day) => '이용 기간은 그대로예요' + (day ? ' (' + day + ' 까지)' : '') + '.',
  auto: '새 코드는 자동으로 정해져요.',
  want: ' 원하는 코드를 쓰고 싶다면 이용 기간이 끝난 뒤 새로 후원하면서 정해 주세요.',
});

/** ms → «YYYY.MM.DD»(이 PC 시간대) */
function dayText(ms){
  const d = new Date(ms), p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate());
}

/** 확인 창 글 → { lines: 목록 줄들(글 | [앞, 굵게, 뒤]), want: ★ 줄 } — 끝나는 날이 없는 방엔 «기간이 끝난 뒤» 를 적지 않는다 */
function confirmText(s){
  return {
    lines: [TEXT.oldCode, s.remembered ? TEXT.forget(s.remembered) : TEXT.forgetNone, TEXT.stay,
      TEXT.term(s.expiresAt === null ? '' : dayText(s.expiresAt)), TEXT.again(dayText(s.nextAt))],
    want: TEXT.auto + (s.expiresAt === null ? '' : TEXT.want),
  };
}

/**
 * @param {{
 *   secretCode: { read(): Promise<object|null>, change(from: string): Promise<object>, mineHere(): Promise<object|null> },   // secret-code.js
 *   codes: { STALE: string, TOO_SOON: string, NOT_FOUND: string },
 *   enabled: () => boolean,                               // 서버 기능 표 secretCodeChange — 꺼져 있으면 줄째 없다
 *   onPanel: (fn: (prefix: string, open: boolean) => void) => void,   // room-info-ui.js
 *   onChanged: (from: string, to: string) => void,        // 바뀐 뒤(다른 PC 에서 바꾼 것을 알았을 때도) — 보이는 코드 · 기억한 사람 · 이 PC 대화 저장
 *   copyCode: () => void,                                 // «연결된 방 · 복사» 와 같은 복사(room-entry.js)
 *   notifyError: (code: string, err?: unknown) => void,
 * }} deps
 */
function createSecretCodeUi(deps){
const { secretCode, codes, enabled, onPanel, onChanged, copyCode, notifyError } = deps;
if(!enabled()) return;

const $ = (id) => document.getElementById(id);
const views = VIEWS.map((p) => ({ p, el: (k) => $(p + 'Code' + k), open: false }));
const REST = Object.freeze({ status: 'idle', data: null, ask: false, busy: false, done: false, why: '' });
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
    [].concat(line).forEach((s, i) => { const part = document.createElement(i === 1 ? 'b' : 'span'); part.textContent = s; li.appendChild(part); });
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
  v.el('Copy').hidden = !st.done;
  v.el('Btn').hidden = !d;
  v.el('Btn').disabled = !d || !d.canChange || st.ask;
  v.el('Done').hidden = !st.done;
  const day = d && !st.ask ? (d.canChange ? TEXT.next : TEXT.again)(dayText(d.nextAt)) : '';
  v.el('Hint').textContent = (st.why && day) ? st.why + ' ' + day : day;
  paintConfirm(v);
}
function set(patch){ st = Object.assign({}, st, patch); views.forEach(paintView); }

/* staleFrom — 다른 PC 가 먼저 바꿔 거절된 코드(없으면 보통 읽기) */
async function load(staleFrom){
  const g = ++gen;
  st = REST;
  set({ status: 'loading' });
  let next;
  try{
    await changing;
    const mine = (g === gen) ? await secretCode.mineHere() : null;
    if(g !== gen) return;
    const data = mine ? await secretCode.read() : null;   // 내 시크릿룸이 아니거나 그새 끝났다 — 줄째 없음
    next = data ? { status: 'ready', data, why: staleFrom ? TEXT.stale : '' } : { status: 'idle' };
  }catch(e){
    console.warn('[방] 시크릿룸 코드 상태를 읽지 못했어요', e);
    next = { status: 'failed' };
  }
  if(g !== gen) return;
  set(next);
  if(staleFrom && next.data && next.data.code !== staleFrom) onChanged(staleFrom, next.data.code);
}

function change(){
  if(!st.ask || st.busy) return;
  const g = gen, from = st.data.code;
  set({ busy: true });
  const run = async () => {
    let data;
    try{ data = await secretCode.change(from); }
    catch(e){
      const known = !!e && (e.code === codes.STALE || e.code === codes.TOO_SOON || e.code === codes.NOT_FOUND);   // 서버 상태가 화면과 다르다 — 다시 읽으면 까닭(날짜)이 보인다
      if(!known) notifyError('E-ROOM-19', e);
      return { known, stale: known && e.code === codes.STALE };
    }
    onChanged(from, data.code);
    return { data };
  };
  const p = run();
  changing = p.then(() => {});
  p.then((r) => {
    if(g !== gen) return;
    if(r.data) set({ data: r.data, ask: false, busy: false, done: true, why: '' });
    else if(r.known) load(r.stale ? from : '');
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
  v.el('Btn').onclick = () => { if(st.status === 'ready' && st.data.canChange) set({ ask: true, done: false, why: '' }); };
  v.el('No').onclick = () => { if(!st.busy) set({ ask: false }); };
  v.el('Yes').onclick = change;
  v.el('Copy').onclick = () => { copyCode(); };
  v.el('Retry').onclick = () => { load(); };
}
}

window.TwSecretCodeUi = Object.freeze({ dayText, confirmText, createSecretCodeUi });

})();
