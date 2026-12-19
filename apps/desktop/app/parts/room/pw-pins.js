/* pw-pins.js — 🔢 방 비밀번호 숫자 네 칸 입력(한 칸에 한 숫자 · 다음 칸으로 넘김 · 붙여넣기 · ← 지우기 · Enter)
   입장 비밀번호 창(room-pw-ui.js) · 방 만들기 창(room-create-ui.js) · 방 설정(room-info-ui.js)이 같은 칸 규칙을 쓴다 — 칸마다 다시 쓰지 않는다.
   ★ 밖에서 부르는 이름: attach(list, { onChange, onEnter }) → { value(), clear(), focus(), setDisabled(on) }
     onChange(값) — 칸이 바뀔 때마다(넷 다 찼는지는 부르는 쪽이 roomPw.isPw 로 본다) · onEnter() — Enter.
   ⚠️ 넣은 숫자는 칸 밖에 두지 않는다(저장 · 기록 금지) — 부르는 쪽이 보내고 바로 clear(). 만들기 창은 고른 값을 join 이 끝날 때까지만 room-entry `_pendingExtra` 에 두고 비운다.
   classic script(window.TwPwPins) — room-pw.js 뒤 · 쓰는 모듈 · app.js 보다 먼저. 검사: checks/sim-room-pw.js */
(function(){

const digitsOnly = window.TwRoomPw.digitsOnly;   // 숫자만 남기기는 비밀번호 규칙 한 곳(room-pw.js)

/**
 * @param {Array<{ value: string, disabled: boolean, focus(): void, addEventListener(t: string, fn: (e: any) => void): void }>} list 칸 넷(차례대로)
 * @param {{ onChange?: (v: string) => void, onEnter?: () => void }} [o]
 */
function attach(list, o){
  const onChange = (o && o.onChange) || (() => {});
  const onEnter = (o && o.onEnter) || (() => {});
  const value = () => list.map((p) => p.value).join('');
  list.forEach((p, i) => {
    p.addEventListener('input', () => {
      const d = digitsOnly(p.value);
      if(d.length > 1){   // 붙여넣기 · 빠른 입력 — 이 칸부터 차례로 채운다
        for(let k = 0; k < d.length && i + k < list.length; k++) list[i + k].value = d[k];
        const next = list[Math.min(i + d.length, list.length - 1)];
        if(next) next.focus();
      }else{
        p.value = d;
        if(d && list[i + 1]) list[i + 1].focus();
      }
      onChange(value());
    });
    p.addEventListener('keydown', (e) => {
      if(e.key === 'Backspace' && !p.value && list[i - 1]){ e.preventDefault(); list[i - 1].value = ''; list[i - 1].focus(); onChange(value()); }
      else if(e.key === 'Enter'){ e.stopPropagation(); onEnter(); }
    });
  });
  return {
    value,
    clear(){ list.forEach((p) => { p.value = ''; }); },
    focus(){ if(list[0]) list[0].focus(); },
    setDisabled(on){ list.forEach((p) => { p.disabled = !!on; }); },
  };
}

window.TwPwPins = { attach };
})();
