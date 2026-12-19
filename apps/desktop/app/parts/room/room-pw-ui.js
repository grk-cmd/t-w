/* room-pw-ui.js — 🔒 잠긴 방 비밀번호 창(#roomPwOverlay — 숫자 네 칸 · 틀림 · 막힘)
   방 입장(room-entry.js startRoom)이 서버 거절(pwRequired · pwWrong)을 받을 때마다 ask 를 부른다.
   창은 입장이 끝날 때까지 떠 있다 — 틀리면 닫지 않고 칸을 비워 다시 받는다(close 는 부르는 쪽이 입장을 끝낼 때).
   ★ 밖에서 부르는 이름: ask(code, view, owner) → 넣은 4자리 | null(취소 · 닫기 · 다른 입장이 창을 가져감) · close(owner) — room-entry 가 deps roomPwUi 로 부른다.
   ★ 창은 하나라 주인(owner — 입장 하나의 표)을 둔다. close(owner) 는 지금 주인일 때만 닫는다 — 겹친 입장이 남의 창을 닫지 않게.
   ⚠️ 넣은 숫자는 이 창 밖에 두지 않는다(저장 · 기록 금지) — 보내고 바로 칸을 비운다.
   검사: checks/sim-room-pw.js */
(function(){

/**
 * @param {{
 *   roomPw: typeof window.TwRoomPw,
 * }} deps
 */
function createRoomPwUi(deps){
const roomPw = deps.roomPw;
const $ = (id) => document.getElementById(id);
const pins = () => Array.from(document.querySelectorAll('#roomPwPins .room-pw-pin'));
let pending = null;   // 지금 답을 기다리는 ask 의 resolve — 하나뿐
let owner = null;     // 지금 창을 띄운 입장의 표

function value(){ return pins().map((p) => p.value).join(''); }
function clearPins(){ pins().forEach((p) => { p.value = ''; }); }
function paintOk(view){ $('roomPwOk').disabled = !view.canEnter || !roomPw.isPw(value()); }
function finish(v){
  const r = pending; pending = null;
  clearPins();
  if(r) r(v);
}

/* 창을 띄우거나(처음) 고쳐 그린다(틀림 · 막힘). 다음 답 하나를 돌려준다. */
function ask(code, view, who){
  if(pending) finish(null);   // 앞 질문이 남았으면 취소로 끝낸다(겹쳐 기다리지 않게)
  owner = who;
  $('roomPwCode').textContent = code || '';
  const msg = $('roomPwMsg');
  msg.textContent = view.text;
  msg.classList.toggle('err', view.kind !== 'ask');
  clearPins();
  pins().forEach((p) => { p.disabled = !view.canEnter; });
  $('roomPwOk').hidden = !view.canEnter;
  $('roomPwCancel').textContent = view.canEnter ? '취소' : '닫기';
  $('roomPwOverlay').classList.add('on');
  $('roomPwOverlay').dataset.kind = view.kind;
  paintOk(view);
  const first = pins()[0];
  if(view.canEnter && first) setTimeout(() => first.focus(), 0);
  return new Promise((res) => { pending = res; });
}
function closeNow(){
  if(pending) finish(null);
  owner = null;
  $('roomPwOverlay').classList.remove('on');
}
function close(who){
  if(who !== owner) return;   // 겹친 다른 입장이 이미 창을 가져갔다
  closeNow();
}

function curView(){ return { canEnter: $('roomPwOverlay').dataset.kind !== 'locked' }; }
function submit(){
  const v = value();
  if(!pending || !curView().canEnter || !roomPw.isPw(v)) return;
  pins().forEach((p) => { p.disabled = true; });   // 서버 답이 올 때까지 — 다음 ask 가 다시 연다
  $('roomPwOk').disabled = true;
  finish(v);
}

function bind(){
  const list = pins();
  list.forEach((p, i) => {
    p.addEventListener('input', () => {
      const d = roomPw.digitsOnly(p.value);
      if(d.length > 1){   // 붙여넣기 · 빠른 입력 — 이 칸부터 차례로 채운다
        for(let k = 0; k < d.length && i + k < list.length; k++) list[i + k].value = d[k];
        const next = list[Math.min(i + d.length, list.length - 1)];
        if(next) next.focus();
      }else{
        p.value = d;
        if(d && list[i + 1]) list[i + 1].focus();
      }
      paintOk(curView());
    });
    p.addEventListener('keydown', (e) => {
      if(e.key === 'Backspace' && !p.value && list[i - 1]){ e.preventDefault(); list[i - 1].value = ''; list[i - 1].focus(); paintOk(curView()); }
      else if(e.key === 'Enter'){ e.stopPropagation(); submit(); }
    });
  });
  $('roomPwOk').addEventListener('click', submit);
  $('roomPwCancel').addEventListener('click', closeNow);
  $('roomPwClose').addEventListener('click', closeNow);
  /* Esc 는 창이 떠 있으면 어디에 초점이 있든 이 창만 닫는다 — 막힘이면 칸이 꺼져 칸의 keydown 이 안 온다.
     window 캡처라 ESC 스택(win-stack.js · document 캡처)보다 먼저 받아 아래 창(로비 등)이 같이 닫히지 않는다.
     ESC 스택에 걸지 않는 까닭: 방 입장 모듈 → 이 창 → win-stack 순환이 생긴다(sim-dep-cycles) */
  window.addEventListener('keydown', (e) => {
    if(e.key !== 'Escape' || !$('roomPwOverlay').classList.contains('on')) return;
    e.preventDefault(); e.stopPropagation();
    closeNow();
  }, true);
}
bind();

return { ask, close };
}

window.TwRoomPwUi = { createRoomPwUi };
})();
