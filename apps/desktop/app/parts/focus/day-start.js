/* day-start.js — 🌅 하루 시작 시각(설정 › 포커싱 탭 [⚙️ 관리] 가 여는 창) · 하루가 끝나는 시각 문구 (검사 sim-day-start.js)
   책임: 내 하루 시작 시각을 서버에서 읽어 [−] 시각 [+] · [바꾸기] 로 고르게 하고, 바꾸기 전에 한 번 묻는다.
     범위 · 쿨다운 날 수 · 다음에 바꿀 수 있는 때 · 적용 전 시각은 모두 서버 값이다(GET · PUT /v2/me/focus/day-start — focus-api.js).
     하루 경계를 앱이 셈하지 않는다 — 바꾼 시각은 서버가 다음 날부터 «오늘»(dayEndsAt · endHour)에 반영한다.
   서버 기능 표 `dayStart` 가 꺼져 있으면 [⚙️ 관리] 를 숨기고 요청하지 않는다 · 문구는 지금 서버 시각(오전 6시) 그대로.
   deps(createDayStart):
     api — { fetchDayStart(uid) → Promise<한 벌>(못 읽으면 던짐), saveDayStart(uid, hour) → Promise<{ status, dayStart?, err? }> }(focus-api.js)
     me() — 지금 로그인한 내 코드(없으면 null) · enabled() — 서버 기능 표 `dayStart`
     el(id) — 화면 칸 · now() — ms · toast(글) · notifyError — TwErrorCodes.notify
   내놓는 것: tabShown()(app.js 가 설정 창 탭 알림 settingsMod.onTabShown 에 건다 — 버튼을 그리고 열려 있던 창을 닫는다 · 읽기는 창을 열 때) · escWindow(app.js 가 ESC 스택 winStackMod.escRegisterWindow 에 건다) · render() · state()(검사용) — 순수: hourText(h) · endText(today, on) · viewOf(st, now)
   ⚠️ 늦은 답은 버린다(gen) — 읽는 중에 바꾸기를 눌렀거나 계정이 바뀌었으면 앞 답이 새 상태를 덮지 않게.
   ⚠️ 쿨다운 거절(FOCUS_DAY_START_COOLDOWN)은 고장이 아니라 안내 — 서버 문구를 번호 없이 보이고 다시 읽는다. */
(function(){
'use strict';

const COOLDOWN_CODE = 'FOCUS_DAY_START_COOLDOWN';

/* 시각 글 — 0 은 «0시»(«자정» 은 오늘 밤인지 다음 날 밤인지 헷갈린다), 1~11 오전 · 12 낮 · 13~23 오후. 끝 글자는 늘 «시» */
function hourText(h){
  if(!Number.isInteger(h) || h < 0 || h > 23) return null;
  if(h === 0) return '0시';
  if(h < 12) return '오전 ' + h + '시';
  if(h === 12) return '낮 12시';
  return '오후 ' + (h - 12) + '시';
}

/* 오늘이 끝나는 시각 글 — 기능이 꺼져 있으면 지금 서버 시각(모두 오전 6시) · 켜져 있으면 서버 «오늘» 의 endHour · 모르면 null(쓰는 쪽이 시각 없는 문구로) */
function endText(today, on){
  if(!on) return '오전 6시';
  return today && today.endHour != null ? hourText(today.endHour) : null;
}

/* '2026-12-21' → '12월 21일' — 날 글자를 그대로 읽을 뿐 날짜 셈은 하지 않는다 */
function dayText(day){
  const m = /^\d{4}-(\d{1,2})-(\d{1,2})$/.exec(String(day || ''));
  return m ? (+m[1]) + '월 ' + (+m[2]) + '일' : null;
}
/* 다음에 바꿀 수 있는 때 — 하루 시작 시각과 같은 한국 시각으로 읽는다(PC 시간대와 섞이지 않게) */
const KST = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
function whenText(ms){
  const p = {};
  for(const x of KST.formatToParts(new Date(ms))) p[x.type] = +x.value;
  return p.month + '월 ' + p.day + '일 ' + hourText(p.hour) + (p.minute ? ' ' + p.minute + '분' : '');
}

/* 화면 한 벌 — st = { load: 'idle'|'loading'|'ready'|'failed', v, draft, busy, asking } */
function viewOf(st, now){
  const off = { minusOff: true, plusOff: true, applyOff: true, retry: false, ask: null };
  if(st.load !== 'ready' || !st.v) return Object.assign(off, { val: st.load === 'failed' ? '불러오지 못했어요' : '불러오는 중', note: '', retry: st.load === 'failed' });
  const v = st.v, target = v.nextHour !== null ? v.nextHour : v.hour;
  const locked = v.changeableAt !== null && now < v.changeableAt;
  const d = locked ? target : st.draft;
  const notes = [];
  if(v.nextHour !== null) notes.push((dayText(v.nextFrom) || '다음 날') + '부터 ' + hourText(v.nextHour) + '에 하루가 시작돼요.');
  if(locked) notes.push(whenText(v.changeableAt) + '부터 다시 바꿀 수 있어요.');
  else notes.push('바꾸면 다음 날부터 적용돼요. 바꾼 뒤 ' + v.cooldownDays + '일 동안은 다시 못 바꿔요.');
  return {
    val: hourText(d),
    minusOff: st.busy || locked || d <= v.minHour,
    plusOff: st.busy || locked || d >= v.maxHour,
    applyOff: st.busy || locked || d === target || d < v.minHour || d > v.maxHour,   // 범위 밖(서버가 범위를 줄인 뒤 옛 값)은 보내지 않는다
    retry: false,
    note: notes.join(' '),
    ask: st.asking && !locked ? hourText(d) + '로 바꿀까요? 다음 날부터 적용되고 ' + v.cooldownDays + '일 동안 다시 못 바꿔요.' : null,
  };
}

function createDayStart(deps){
  const api = deps.api;
  const me = deps.me;
  const enabled = deps.enabled;
  const el = deps.el;
  const now = deps.now;
  const toast = deps.toast;
  const notifyError = deps.notifyError;

  const st = { load: 'idle', v: null, uid: null, draft: null, busy: false, asking: false };
  let gen = 0;   // 읽기 · 바꾸기를 시작할 때마다 올린다 — 앞선 답은 버린다

  function take(v, uid){
    st.v = v; st.uid = uid; st.load = 'ready';
    st.draft = v.nextHour !== null ? v.nextHour : v.hour;
  }

  async function load(){
    const uid = me();
    if(!uid || !enabled()) return;
    const g = ++gen;
    st.load = 'loading'; st.v = null; st.asking = false;
    render();
    try{
      const v = await api.fetchDayStart(uid);
      if(g !== gen || me() !== uid) return;
      take(v, uid);
    }catch(e){
      if(g !== gen || me() !== uid) return;
      st.load = 'failed';
      notifyError('E-FOCUS-12', e);
    }
    render();
  }

  function step(dir){
    const v = viewOf(st, now());
    if(dir < 0 ? v.minusOff : v.plusOff) return;
    st.draft += dir; st.asking = false;
    render();
  }

  async function save(){
    const uid = me();
    if(!uid || st.busy || st.uid !== uid || viewOf(st, now()).applyOff) return;
    const g = ++gen, hour = st.draft;
    st.busy = true; st.asking = false;
    render();
    const r = await api.saveDayStart(uid, hour);
    st.busy = false;   // 답을 버리더라도 보내는 중 표시는 내린다(계정이 바뀐 뒤 탭을 열면 다시 읽게)
    if(g !== gen || me() !== uid) return;
    if(r.status === 'ok'){ take(r.dayStart, uid); toast('하루 시작 시각을 ' + hourText(hour) + '로 바꿨어요. 다음 날부터 적용돼요'); render(); return; }
    if(r.status === 'failed' && r.err && r.err.code === COOLDOWN_CODE && r.err.message) toast(r.err.message);
    else if(r.status === 'failed') notifyError('E-FOCUS-13', r.err);
    load();   // stale(계정이 바뀌는 중) · 거절 모두 서버 상태를 다시 읽어 맞춘다
  }

  function render(){
    el('fsDayManage').hidden = !enabled();
    if(!enabled()) return;
    const mine = st.uid === me() ? st : { load: st.load === 'ready' ? 'idle' : st.load };
    const v = viewOf(mine, now());
    el('fsDayVal').textContent = v.val;
    el('fsDayMinus').disabled = v.minusOff;
    el('fsDayPlus').disabled = v.plusOff;
    el('fsDayApply').disabled = v.applyOff;
    el('fsDayNote').textContent = v.note;
    el('fsDayRetry').hidden = !v.retry;
    el('fsDayAsk').hidden = !v.ask;
    el('fsDayAskText').textContent = v.ask || '';
  }

  const box = el('fsDay');
  /* 열 때마다 새로 읽는다(보내는 중이면 그리기만 · 답이 새 상태를 덮지 않게) */
  function open(){
    if(!enabled()) return;
    box.classList.add('on');
    if(st.busy) render(); else load();
  }
  function close(){ st.asking = false; box.classList.remove('on'); render(); }
  el('fsDayManage').onclick = () => open();
  el('fsDayClose').onclick = () => close();
  el('fsDayMinus').onclick = () => step(-1);
  el('fsDayPlus').onclick = () => step(1);
  el('fsDayApply').onclick = () => { if(!viewOf(st, now()).applyOff){ st.asking = true; render(); } };
  el('fsDayYes').onclick = () => save();
  el('fsDayNo').onclick = () => { st.asking = false; render(); };
  el('fsDayRetry').onclick = () => load();
  /* 설정 창이 닫히면 안에 있는 이 창도 안 보인다 — 그때 ESC 를 가로채지 않게 설정 창까지 본다 */
  const escWindow = { key: 'fsDay', el: box, isOpen: () => box.classList.contains('on') && el('focusSettingsPanel').classList.contains('on'), close };
  /* 설정 창을 열거나 탭을 바꿀 때 — 버튼을 그리고, 열려 있던 창은 닫는다 */
  function tabShown(){ close(); }

  return { tabShown, escWindow, render, state: () => st };
}

const api = { createDayStart, hourText, endText, viewOf, COOLDOWN_CODE };
if(typeof window !== 'undefined') window.TwDayStart = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
