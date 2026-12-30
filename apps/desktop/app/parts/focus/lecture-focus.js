/* lecture-focus.js — 🎧 강의 듣는 동안 포커스 기록(설정 › 포커싱 «강의» · «아직 듣고 있나요?» 창) (검사 sim-lecture-focus.js)
   책임: 등록한 강의 창이 앞이고 소리가 나는 동안 입력이 없어도 «집중 중» 으로 볼지 정한다. 1시간 동안 손을 안 대면 묻고, 답이 없으면 멈춘다.
     앞 창 · 소리는 main 이 500ms 마다 activeAppState.lecture 로 보낸다: null(강의 창이 앞이 아님) 또는 { word, sound: 'on'|'off'|'wait'|'fail' }.
     투게더워킹 창이 앞이면 main 이 직전 강의를 그대로 보낸다(설정 창 · 이 창을 눌러도 끊기지 않게).
   deps(createLectureFocus):
     companion() — preload 다리(없으면 undefined · 창 제목 규칙은 main 의 lecture-match.js) · el(id) · doc — document
     now() — performance.now 와 같은 시계(step 의 lastInput 과 견준다) · toast(글) · notifyError — TwErrorCodes.notify
   내놓는 것: step(lec, { lastInput, figure }) → 지금 듣는 중인가(launcher/window-mode.js 가 앞 창 소식마다 부른다) · on() — 듣는 중인가(좌석 자세 · 자동 자리비움이 읽는다)
     tabShown() · escWindow — app.js 가 설정 탭 알림 · ESC 스택에 건다 · 순수: createListen()
   ⚠️ on() 은 소식이 FRESH_MS 넘게 끊기면 거짓 — main 이 앞 창을 못 읽으면 소식이 안 온다. 그대로 참이면 자리를 떠도 자리비움이 안 된다.
   ⚠️ 창 제목은 이 PC 안에서만 견준다 — 서버 · 진단 기록에 넣지 않는다. */
(function(){
'use strict';

const QUIET_MS = 30 * 1000;          // 강의 중 조용한 구간 — 이만큼은 듣는 중으로 본다
const ASK_MS = 60 * 60 * 1000;       // 손을 안 댄 지 이만큼이면 묻는다
const ANSWER_MS = 5 * 60 * 1000;     // 물은 뒤 답을 기다리는 시간
const FRESH_MS = 5 * 1000;           // 앞 창 소식이 끊긴 것으로 보는 시간(소식은 500ms 마다)

/* 듣는 중 판정 — state: 'none'(강의 창이 앞이 아님) · 'on' · 'ask'(듣는 중 · 묻는 중) · 'quiet'(소리 없음) · 'fail'(소리를 못 읽음) · 'held'(답이 없어 멈춤) · 'figure'(피규어 모드) */
function createListen(startedAt){
  let soundAt = null, word = null, answeredAt = startedAt, held = false;
  let askedAt = null;   // 처음 물은 때 — 묻는 중에 소리가 끊기거나 창이 바뀌어도 이어 센다(새로 세면 영상이 이어지는 재생목록이 끝없이 쌓인다)
  function step(lec, o){
    if(!lec || lec.word !== word){ word = lec ? lec.word : null; soundAt = null; }   // 다른 강의로 바뀌면 앞 강의의 조용한 구간을 잇지 않는다
    if(held) return 'held';
    if(!lec) return 'none';
    if(o.figure) return 'figure';
    if(lec.sound === 'fail') return 'fail';
    if(lec.sound === 'on') soundAt = o.now;
    if(soundAt === null || o.now - soundAt > QUIET_MS) return 'quiet';
    const idle = o.now - Math.max(o.lastInput, answeredAt);
    if(idle < ASK_MS){ askedAt = null; return 'on'; }
    if(askedAt === null || Math.max(o.lastInput, answeredAt) > askedAt) askedAt = o.now;
    if(o.now - askedAt < ANSWER_MS) return 'ask';
    held = true;
    return 'held';
  }
  return { step, answer: (now) => { answeredAt = now; askedAt = null; held = false; } };
}
const counts = (s) => s === 'on' || s === 'ask';

/* 상태 칸 — { cls(fs-mob-st 의 점 색), main, sub } */
function statusOf(state, word){
  if(counts(state)) return { cls: 'use', main: '강의 듣는 중', sub: word + ' · 기록이 쌓이고 있어요' };
  if(state === 'quiet') return { cls: 'rest', main: '강의 멈춤', sub: '다시 재생하면 이어서 쌓여요' };
  if(state === 'held') return { cls: 'rest', main: '기록 멈춤', sub: '[이어서 듣기]를 누르면 다시 쌓여요' };
  if(state === 'figure') return { cls: 'off', main: '피규어 모드라 쌓이지 않아요', sub: '' };
  if(state === 'fail') return { cls: 'off', main: '소리를 확인하지 못해서 쌓이지 않아요', sub: '투게더워킹을 껐다가 다시 켜 주세요' };
  return { cls: 'off', main: '강의 창이 앞에 없어요', sub: '강의 창을 맨 앞에 두면 쌓여요' };
}

const ADD_FAIL = Object.freeze({ word: '강의를 알아볼 말을 2자에서 40자로 적어 주세요', title: '고른 창의 제목에 없는 말이에요. 제목에 보이는 말로 적어 주세요', same: '이미 등록한 강의예요', full: '강의는 3개까지 등록할 수 있어요' });

function createLectureFocus(deps){
  const companion = deps.companion;
  const el = deps.el;
  const doc = deps.doc;
  const now = deps.now;
  const toast = deps.toast;
  const notifyError = deps.notifyError;

  const listen = createListen(now());
  let state = 'none', word = '', steppedAt = null, failTold = false;
  let items = null;               // 등록한 강의 — null = 아직 안 받음
  let wins = [], picked = -1, busy = false, listGen = 0;

  function step(lec, o){
    const t = now();
    steppedAt = t;
    const next = listen.step(lec, { now: t, lastInput: o.lastInput, figure: o.figure });
    if(lec) word = lec.word;
    if(next === 'fail' && !failTold){ failTold = true; notifyError('E-FOCUS-15', new Error('sound')); }
    if(next !== state){ state = next; render(); }
    return counts(state);
  }
  const on = () => counts(state) && now() - steppedAt <= FRESH_MS;

  /* «아직 듣고 있나요?» · «기록을 잠시 멈췄어요» — 어느 단추든 답이다 */
  function answer(){
    listen.answer(now());
    state = state === 'held' ? 'none' : 'on';   // 다음 소식(500ms 안)이 바로잡는다
    render();
  }

  function render(){
    el('lecAsk').hidden = state !== 'ask' && state !== 'held';
    const held = state === 'held';
    el('lecAskMain').textContent = held ? '기록을 잠시 멈췄어요' : '아직 듣고 있나요?';
    el('lecAskSub').textContent = held ? '멈춘 뒤의 시간은 쌓이지 않았어요.' : '1시간 동안 움직임이 없었어요.\n5분 안에 누르지 않으면 기록을 잠시 멈춰요.';
    el('lecAskOk').textContent = held ? '이어서 듣기' : '듣고 있어요';
    el('lecAskHint').hidden = held;

    const has = !!items && items.length > 0;
    el('fsLecHint').hidden = has;
    el('fsLecSt').hidden = !has;
    const s = statusOf(state, word);
    el('fsLecSt').className = 'fs-mob-st ' + s.cls;
    el('fsLecMain').textContent = s.main;
    el('fsLecSub').textContent = s.sub;
  }

  function row(text, small, onX){
    const d = doc.createElement('div'); d.className = 'fs-lec-row';
    const b = doc.createElement('span'); b.className = 'fs-lec-word'; b.textContent = text; b.title = text;
    const n = doc.createElement('small'); n.textContent = small;
    const x = doc.createElement('button'); x.type = 'button'; x.className = 'fs-lec-x'; x.textContent = '×'; x.title = '등록 해제'; x.setAttribute('aria-label', text + ' 등록 해제');
    x.onclick = onX;
    d.append(b, n, x);
    return d;
  }
  function renderList(){
    el('fsLecList').replaceChildren(...(items || []).map((r, i) => row(r.word, r.label, () => remove(i))));
    render();
  }

  async function refresh(){
    const c = companion();
    if(!c) return;
    const g = ++listGen;
    let r;
    try{ r = await c.getLectures(); }
    catch(e){ notifyError('E-FOCUS-16', e); return; }
    if(g !== listGen) return;
    el('fsLec').hidden = !r.supported;
    if(!r.supported) return;
    if(!r.ok) notifyError('E-FOCUS-16', new Error('read'));
    items = r.ok ? r.list : null;
    el('fsLecFail').hidden = r.ok;
    el('fsLecAdd').disabled = !r.ok;
    renderList();
  }

  async function remove(i){
    if(busy) return;
    busy = true;
    try{
      const r = await companion().removeLecture(i);
      if(!r.ok) notifyError('E-FOCUS-17', new Error(r.reason));
    }catch(e){ notifyError('E-FOCUS-17', e); }
    finally{ busy = false; }
    refresh();
  }

  const box = el('fsLecPick');
  function pick(i){
    picked = i;
    el('fsLecWord').value = wins[i].word;
    el('fsLecErr').textContent = '';
    renderWins();
  }
  function renderWins(){
    el('fsLecWins').replaceChildren(...wins.map((w, i) => {
      const b = doc.createElement('button'); b.type = 'button'; b.className = 'fs-lec-win' + (i === picked ? ' on' : ''); b.setAttribute('aria-pressed', String(i === picked));
      const t = doc.createElement('span'); t.textContent = w.site; t.title = w.title;
      const s = doc.createElement('small'); s.textContent = w.label;
      b.append(t, s);
      b.onclick = () => pick(i);
      return b;
    }));
    el('fsLecSave').disabled = picked < 0;
  }
  async function open(){
    wins = []; picked = -1;
    el('fsLecWord').value = ''; el('fsLecErr').textContent = '';
    el('fsLecNote').textContent = '열린 창을 찾는 중이에요';
    renderWins();
    box.classList.add('on');
    let r;
    try{ r = await companion().listLectureWindows(); }
    catch(e){ r = { ok: false, message: String(e && e.message || e) }; }
    if(!isOpen()) return;
    if(!r.ok){ el('fsLecNote').textContent = '열린 창을 불러오지 못했어요. 닫고 다시 눌러 주세요'; notifyError('E-FOCUS-18', new Error(r.message || 'enum')); return; }
    wins = r.list;
    el('fsLecNote').textContent = wins.length ? '' : '열린 창이 없어요. 강의를 먼저 열어 주세요';
    renderWins();
  }
  const isOpen = () => box.classList.contains('on');
  function close(){ box.classList.remove('on'); }

  async function save(){
    if(busy || picked < 0) return;
    const w = wins[picked];
    busy = true;
    let r;
    try{ r = await companion().addLecture({ name: w.name, path: w.path, title: w.title, word: el('fsLecWord').value }); }
    catch(e){ r = { ok: false, reason: String(e && e.message || e) }; }
    finally{ busy = false; }
    if(!r.ok){
      if(ADD_FAIL[r.reason]) el('fsLecErr').textContent = ADD_FAIL[r.reason];
      else notifyError('E-FOCUS-17', new Error(r.reason));
      return;
    }
    close();
    toast('강의를 등록했어요');
    refresh();
  }

  el('fsLecAdd').onclick = () => open();
  el('fsLecPickClose').onclick = () => close();
  el('fsLecCancel').onclick = () => close();
  el('fsLecSave').onclick = () => save();
  el('lecAskOk').onclick = () => answer();
  el('lecAskClose').onclick = () => answer();
  /* 설정 창이 닫히면 안에 있는 이 창도 안 보인다 — 그때 ESC 를 가로채지 않게 설정 창까지 본다 */
  const escWindow = { key: 'fsLecPick', el: box, isOpen: () => isOpen() && el('focusSettingsPanel').classList.contains('on'), close };
  function tabShown(){ close(); return refresh(); }

  return { step, on, tabShown, escWindow };
}

const api = { createLectureFocus, createListen, statusOf, counts, QUIET_MS, ASK_MS, ANSWER_MS, FRESH_MS };
if(typeof window !== 'undefined') window.TwLectureFocus = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
